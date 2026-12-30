import { R, fmtDay, fmtDate, money, clamp } from '../engine/util.js';
import { wearer } from '../engine/match.js';
import * as W from '../engine/world.js';
import * as M from '../engine/market.js';
import * as Z from '../engine/staff.js';
import * as N from '../engine/numbers.js';
import { FORMS, FORMN, MENT, PRESS, STYLE, ROT, ON, bestXI, available, bestBench } from '../engine/tactics.js';
import { wageFor, ATTR, POS, POSNAME, COUNTRY, age, value, ovrAt, fam, GKP, SET } from '../engine/player.js';
import { MatchView, ink, kits, contrast, turned } from './matchview.js';
import { Show } from './story.js';
import { save, load, glance, wipe, backup, pick, outcome, waiting, picked, parse, SLOTS, pref } from './store.js';
import { SETTINGS, opt, speedOf } from './settings.js';
import { tr, setLang, getLang, watch, missing } from './i18n.js';

let G = null, scr = 'title', ui = {}, sheet = null, toastT = 0, live = null, slot = 1, cards = null; // cards: what is in the slots, until something changes there
const app = document.getElementById('app');
const $ = (s, e = app) => e.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const tick = () => new Promise(r => setTimeout(r, 0));

// ---------------------------------------------------------------- fragments
const bar = (c, x = '', t) => { const b = contrast(c.col[0], c.col[1]) > 4 ? c.col[1] : ink(c.col[0]); return `<span class="bar ${x}" style="--a:${c.col[0]};--b:${b};--e:${c.col[1]}">${esc(t || c.n)}</span>`; };
const PC = { GK: 'pG', DF: 'pD', MF: 'pM', FW: 'pF' };
const HOW = { pen: ' (penalty)', dfh: ' (direct free hit)', pp: ' (power play)' };
const pos = p => `<span class="pos ${PC[p]}">${p}</span>`;
const ovCls = o => (o >= 85 ? 'o5' : o >= 79 ? 'o4' : o >= 73 ? 'o3' : o >= 67 ? 'o2' : 'o1');
const ov = o => { o = Math.round(o); return `<span class="ov ${ovCls(o)}">${o}</span>`; };
/** A player's rating as the manager knows it: a number, or a range until he is scouted. */
const ovr = p => { const [a, b] = Z.ratingRange(G, p); return a === b ? ov(p.o) : `<span class="ov rg ${ovCls((a + b) / 2)}">${a}–${b}</span>`; };
const span = ([a, b]) => (a === b ? `${a}` : `${a} to ${b}`);
const plus = v => `<b class="num r ${v >= .05 ? 'good' : v <= -.05 ? 'bad' : 'mut'}" style="width:48px">${v >= .05 ? '+' : v <= -.05 ? '−' : ''}${Math.abs(v).toFixed(1)}</b>`;
const meter = (v, w = '') => `<div class="meter ${w}"><i class="${v < 50 ? 'l' : v < 75 ? 'm' : ''}" style="width:${clamp(v, 0, 100)}%"></i></div>`;
const status = p => (p.j ? `<span class="tag bad">Injured ${p.j}d</span>` : '') + (p.s ? `<span class="tag bad">Banned ${p.s}</span>` : '') + (p.l ? '<span class="tag warn">Listed</span>' : '') + (W.own(G, p.c) && p.x <= G.y + 1 && G.C[p.c].lg !== 'u19' ? '<span class="tag warn">Contract ending</span>' : '');
const form = a => `<span class="frm">${a.slice(-5).map(x => `<i class="${x}">${x}</i>`).join('')}</span>`;
const seg = (key, opts, cur) => `<div class="seg" role="tablist">${opts.map(([v, t]) => `<button role="tab" aria-selected="${v == cur}" class="${v == cur ? 'on' : ''}" data-a="set" data-k="${key}" data-v="${v}">${t}</button>`).join('')}</div>`;
const sel = (key, opts, cur, label) => `<label class="fld"><span>${label}</span><select data-ch="${key}">${opts.map(([v, t]) => `<option value="${v}"${v == cur ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
const avgR = p => p.S[0] ? (p.S[3] / p.S[0]).toFixed(2) : '–';
const sortPos = (a, b) => POS.indexOf(a.p) - POS.indexOf(b.p) || b.o - a.o;
const LGS = Object.keys(W.LG).sort((a, b) => (b.startsWith('pt') ? 1 : 0) - (a.startsWith('pt') ? 1 : 0)); // Portugal first
const short = id => (G.C[id].lg === 'u19' ? G.C[id].par + ' U19' : id);

const ICON = {
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', squad: '<path d="M6 3v9h7l5 2v3H4V8M6 12H4"/><circle cx="7" cy="19.5" r="1.7"/><circle cx="15" cy="19.5" r="1.7"/>', tactics: '<rect x="4" y="3" width="16" height="18" rx="5"/><path d="M4 12h16M9 6h6M9 18h6"/><circle cx="12" cy="12" r="2"/>',
  cal: '<rect x="4" y="5" width="16" height="15" rx="1.5"/><path d="M4 10h16M8 3v4M16 3v4M8 14h3M13 14h3M8 17h3"/>',
  market: '<path d="M4 8h14l-4-4M20 16H6l4 4"/>', comp: '<path d="M7 4h10v5a5 5 0 01-10 0zM7 6H4c0 4 1 5 3 5M17 6h3c0 4-1 5-3 5M12 14v4M8 20h8"/>', club: '<path d="M3 9c0-3 18-3 18 0v7c0 3-18 3-18 0zM3 9c0 3 18 3 18 0M8 11v7M16 11v7"/>',
};
/** Today's match, once its screen has been opened and until it is played: the way back stays in reach on every tab. */
const pending = () => (G && ui.md === G.d && W.myMatch(G)) || null;
function shell(body, tab) {
  const c = W.me(G), t = W.table(G, c.lg, c.z && c.lg === 'pt2' ? c.z : 0), rk = t.findIndex(r => r.id === c.id) + 1, un = G.offers.length;
  return `<header class="hd cal"><button class="hb${scr === 'cal' ? ' on' : ''}" data-a="go" data-v="cal" aria-label="Fixtures"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON.cal}</svg></button><h1 class="ell">${esc(c.n)}</h1><div class="sub num"><span>${fmtDate(G.d)}</span><span>${t[rk - 1] && t[rk - 1].p ? nth(rk) : 'Pre-season'}</span><b class="${c.bal < 0 ? 'bad' : ''}">${money(c.bal)}</b></div></header>
<main>${body}</main>${pending() ? '<div class="md"><button class="btn" data-a="mday">Back to match</button><button class="btn pri" data-a="mplay">Play match</button></div>' : ''}<nav>${[['home', 'Home'], ['squad', 'Squad'], ['tactics', 'Tactics'], ['market', 'Transfers'], ['comp', 'Tables'], ['club', 'Club']].map(([k, n]) => `<button class="${tab === k ? 'on' : ''}" data-a="go" data-v="${k}"${tab === k ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>${n}${k === 'market' && un ? `<span class="dot">${un}</span>` : ''}</button>`).join('')}</nav>`;
}
const nth = n => `${n}${['th', 'st', 'nd', 'rd'][n % 10 > 3 || (n > 10 && n < 14) ? 0 : n % 10]}`;
const isMe = id => W.mine(G, id) || W.own(G, id);
// Lines in the tables. green: places that mean something, red: from here on clubs go down.
const LINES = { pt: { g: [8], n: 'Green line: the top eight play for the title. Red line: relegation.' }, es: { g: [8], n: 'Green line: the top eight play for the title. Red line: relegation.' }, it: { g: [6, 10], n: 'The top six reach the quarter-finals and places 7 to 10 a preliminary round. Places 11 and 12 play off to stay up. Last place goes down.' }, fr: { g: [1, 3], n: 'No play-offs: first place is champion and enters the Champions League. The next two enter the WSE Cup. Red line: relegation.' }, pt2: { g: [1, 2], n: 'First place goes up. The second places of both zones play off for one more. B teams cannot go up. Red line: relegation.' }, cl: { g: [4], n: 'The top four reach the Final Eight. Places 5 to 12 play a two-legged play-in for the other four.' } };
function tableHtml(k, small, q) {
  const t = W.table(G, k, q), lg = W.LG[k], n = t.length; let rows = t.map((r, i) => [r, i]);
  const eur = (LINES[k] || { g: [] }).g, cut = k === 'it' ? n - 1 : lg && lg.down ? n - lg.down : -1;
  if (small) { const i = t.findIndex(r => r.id === G.me), a = clamp(i - 2, 0, n - 5); rows = rows.slice(a, a + 5); }
  return `<table><tr><th></th><th class="l">Club</th><th>P</th>${small ? '' : '<th>W</th><th>D</th><th>L</th>'}<th>GD</th><th>Pts</th></tr>${rows.map(([r, i]) => `<tr class="${isMe(r.id) ? 'me ' : ''}${!small && i === cut ? 'cut' : ''}${!small && i && eur.includes(i) ? 'eur' : ''}"><td class="mut">${i + 1}</td><td class="l fx"><button class="bar w" style="${barCss(G.C[r.id])};width:100%" data-a="clubinfo" data-v="${r.id}">${esc(G.C[r.id].n)}</button></td><td>${r.p}</td>${small ? '' : `<td>${r.w}</td><td>${r.d}</td><td>${r.l}</td>`}<td>${r.gf - r.ga > 0 ? '+' : ''}${r.gf - r.ga}</td><td><b>${r.pts}</b></td></tr>`).join('')}</table>`;
}
const barCss = c => `--a:${c.col[0]};--b:${contrast(c.col[0], c.col[1]) > 4 ? c.col[1] : ink(c.col[0])};--e:${c.col[1]}`;
function fxRow(f, showComp) {
  return `<button class="pl" data-a="fx" data-v="${f.i}"><span class="grow"><span class="sm mut">${fmtDay(f.d)}${showComp ? `, ${W.compName(f.k)}` : f.gm ? `, game ${f.gm}` : f.L ? `, leg ${f.L}` : ''}</span><span class="row" style="gap:6px;margin-top:3px"><span class="grow r">${bar(G.C[f.h])}</span><b class="num c" style="min-width:46px;font:700 calc(19px*var(--t)) var(--disp)">${f.s ? `${f.s[0]}–${f.s[1]}` : 'v'}</b><span class="grow">${bar(G.C[f.a])}</span></span>${f.p ? `<span class="sm mut c" style="display:block">${f.p[0]}–${f.p[1]} on penalties</span>` : ''}</span></button>`;
}
/** One match of a team's own fixture list; the score has that team first. */
function calRow(f, id, next) {
  const hm = f.h === id, a = hm ? 0 : 1, d = fmtDay(f.d), w = f.s && (Math.sign(f.s[a] - f.s[1 - a]) || (f.p ? Math.sign(f.p[a] - f.p[1 - a]) : 0)), x = w > 0 ? 'W' : w < 0 ? 'L' : 'D';
  return `<button class="pl${next ? ' nxt' : ''}" data-a="fx" data-v="${f.i}"><span class="num sm" style="width:46px;flex:none"><b style="display:block">${d.slice(4)}</b><span class="mut">${d.slice(0, 3)}</span></span><span class="grow">${bar(G.C[hm ? f.a : f.h])}<span class="sm mut" style="display:block;margin-top:3px">${W.compName(f.k)}, ${f.n ? 'neutral rink' : hm ? 'home' : 'away'}</span></span>${f.s ? `<b class="num" style="font:700 calc(19px*var(--t)) var(--disp)">${f.s[a]}–${f.s[1 - a]}</b><span class="frm"><i class="${x}">${x}</i></span>` : next ? '<span class="tag warn">Next</span>' : ''}</button>`;
}
const matchesOf = id => G.F.filter(f => f.h === id || f.a === id).sort((a, b) => a.d - b.d);
const CAP = ['Captain', 'Vice-captain'], armb = (k = 0) => `<i class="cap" role="img" aria-label="${CAP[k]}">${k ? 'VC' : 'C'}</i>`;
/** The captain's mark next to a name; the vice-captain's only in the manager's own teams. */
const capTag = p => { const k = p.c ? W.captains(G, p.c).indexOf(p.i) : -1; return k === 0 || (k === 1 && W.own(G, p.c)) ? ' ' + armb(k) : ''; };
const nr = v => (v ? `<b class="no num" role="img" aria-label="Number ${v}">${v}</b>` : '');
const plRow = (p, right, act = 'player', cls = '') => `<button class="pl ${cls}" data-a="${act}" data-v="${p.i}">${pos(p.p)}${nr(N.numberOf(G, p))}<span class="grow"><span class="nm" style="display:block">${esc(p.n)}${capTag(p)}</span><span class="sm mut">${age(p, G.y)} yrs, ${p.nt} ${status(p)}</span></span>${right}</button>`;

/** A career as the title screen shows it: club, manager, season and date. */
const whose = c => `${c.n ? bar(c) : '<b>Looking for a club</b>'}<span class="ell" translate="no">${esc(c.m)}</span><span class="sm mut">${c.y}/${String((c.y + 1) % 100).padStart(2, '0')}, ${fmtDate(c.d)}</span>`;
// ---------------------------------------------------------------- screens
const S = {
  title() {
    cards ||= SLOTS.map(glance); const last = +(pref('slot') ?? 1);
    const card = (c, n) => (!c ? `<div class="sv no"><button class="btn" data-a="new" data-v="${n}">New career</button><button class="btn" data-a="restore" data-v="${n}">Open a backup</button></div>`
      : c.bad ? `<div class="sv"><p class="grow sm">${c.bad === 2 ? 'This career needs a newer version of the game.' : 'This career cannot be read. The file is damaged.'}</p><button class="btn dng" data-a="wipe" data-v="${n}">Delete</button></div>`
        : `<div class="sv${n === last ? ' on' : ''}"><button class="go" data-a="cont" data-v="${n}"><span class="grow">${whose(c)}</span><b>Continue</b></button><button class="mo" data-a="slot" data-v="${n}" aria-label="Back up or delete">⋯</button></div>`);
    return `<div class="title"><h1 translate="no">Hóquei <br>Manager</h1><p>Hóquei em patins, season 2026/27</p>${cards.map((c, i) => card(c, i + 1)).join('')}<button class="btn" style="margin-top:14px" data-a="settings">Settings</button></div>`;
  },
  pick() {
    const lg = ui.lg || 'pt', cs = W.topClubs(G, lg).filter(c => !c.par).sort((a, b) => b.rep - a.rep), id = ui.pick || 'POR';
    return `<header class="hd"><h1>Choose your club</h1><div class="sub"><span>${W.LG[lg].n}, strongest first</span></div></header><main><label class="fld"><span>Your name</span><input id="mgr" maxlength="24" value="${esc(ui.name || '')}" placeholder="Manager" autocomplete="off"></label>
${seg('lg', LGS.map(k => [k, k === 'pt2' ? 'Portugal 2' : W.LG[k].c]), lg)}<div class="cg">${cs.map(c => `<button data-a="pickclub" data-v="${c.id}" class="${c.id === id ? 'sel' : ''}">${bar(c, 'w')}${ov(c.rep)}<span class="num mut r" style="width:66px">${money(c.bal)}</span></button>`).join('')}</div></main><div style="padding:10px 14px 14px"><button class="btn pri" data-a="start">Manage ${esc(G.C[id].n)}</button></div>`;
  },
  home() {
    const f = W.nextMatch(G), c = W.me(G), t = W.table(G, c.lg, W.groupOf(G, c.id)).find(r => r.id === c.id), box = G.inbox.slice(0, 5);
    const all = matchesOf(G.me), at = all.findIndex(x => !x.s), soonN = all[at], soon = at < 0 ? all.slice(-3) : all.slice(Math.max(0, at - 1), at + 3);
    const today = f && f.d === G.d;
    const mineF = f && W.mySide(G, f), others = W.clubTeams(G).slice(1).map(([k, id]) => teamPanel(id, k)).join('');
    const nxt = f ? `<section class="pan"><p class="sm mut">${W.compName(f.k)}, ${W.roundName(f)}<br>${fmtDay(f.d)}${today ? ' (today)' : `, in ${f.d - G.d} day${f.d - G.d > 1 ? 's' : ''}`}, ${f.n ? 'neutral rink' : esc(G.C[f.h].st)}${serTxt(f)}</p><div style="display:grid;gap:6px;margin:10px 0 12px">${bar(G.C[f.h], 'w big')}${bar(G.C[f.a], 'w big')}</div><button class="btn pri" data-a="next">${!mineF ? (today ? 'Let your assistant play it' : 'Continue to next match') : today ? 'Go to match' : 'Continue to next match'}</button><button class="btn" style="margin-top:8px" data-a="day">Advance one day</button></section>`
      : `<section class="pan"><h3>Season complete for ${esc(c.n)}</h3><button class="btn pri" data-a="next">Play out the season</button></section>`;
    return shell(`${nxt}<section class="pan"><div class="row"><h3 class="grow">Board confidence</h3>${t.form.length ? form(t.form) : ''}</div><div style="margin:9px 0 6px">${meter(G.conf, 'w')}</div><p class="sm mut">Target: ${G.goal.t.toLowerCase()}. ${G.conf > 75 ? 'The board is delighted.' : G.conf > 50 ? 'The board is satisfied.' : G.conf > 28 ? 'The board is getting nervous.' : 'Your job is at risk.'}</p></section>
<section class="pan"><h3>Fixtures</h3>${soon.map(x => calRow(x, G.me, x === soonN)).join('') || '<p class="mut">No matches arranged yet.</p>'}<button class="btn" data-a="go" data-v="cal" style="margin-top:9px">All fixtures and results</button></section>
<section class="pan"><h3>News</h3>${box.map(newsRow).join('') || '<p class="mut">Nothing yet.</p>'}<button class="btn" data-a="go" data-v="inbox" style="margin-top:9px">All news</button></section><section class="pan"><h3>${W.LG[c.lg].n}</h3>${tableHtml(c.lg, true, W.groupOf(G, c.id))}<button class="btn" data-a="cp" data-v="${c.lg}" style="margin-top:9px">Full table</button></section>${others}`, 'home');
  },
  cal() {
    const ts = W.clubTeams(G), cur = ts.find(x => x[0] === ui.cf) || ts[0], l = matchesOf(cur[1]), nx = l.find(f => !f.s), by = {};
    for (const f of l) (by[fmtDate(f.d).split(' ').slice(1).join(' ')] ||= []).push(f);
    return shell(`<h2 style="margin-bottom:10px">Fixtures</h2>${seg('cf', ts.map(([k]) => [k, TEAM[k]]), cur[0])}${Object.keys(by).map(m => `<section class="pan"><h3>${MONTH[m.slice(0, 3)]} ${m.slice(4)}</h3>${by[m].map(f => calRow(f, cur[1], f === nx)).join('')}</section>`).join('') || '<p class="mut">No matches arranged yet.</p>'}<p class="sm mut">Cup matches are added after each draw.</p>`, 'home');
  },
  inbox() { return shell(`<h2 style="margin-bottom:10px">News</h2><section class="pan">${G.inbox.map(newsRow).join('')}</section>`, 'home'); },
  squad() {
    const tms = W.clubTeams(G), tk = tms.some(x => x[0] === ui.sqt) ? ui.sqt : 'a', tid = tms.find(x => x[0] === tk)[1], by = ui.sq || 'pos', s = W.squad(G, tid).slice().sort(by === 'pos' ? sortPos : by === 'ovr' ? (a, b) => b.o - a.o : by === 'age' ? (a, b) => b.b - a.b : (a, b) => (b.S[0] ? b.S[3] / b.S[0] : 0) - (a.S[0] ? a.S[3] / a.S[0] : 0));
    const right = by === 'form' ? p => `<span class="num r sm" style="width:120px">${p.S[0]} apps, ${p.S[1]} g, ${p.S[2]} a<br><b>${avgR(p)}</b> rating</span>` : p => `<span class="num r" style="width:50px"><span class="sm mut">Fit ${Math.round(p.f)}</span>${meter(p.f)}</span>${ov(p.o)}`;
    const bt = seg('sqt', tms.map(([k]) => [k, TEAM[k]]), tk) + (tk === 'a' ? '' : teamPanel(tid, tk));
    return shell(`${bt}${seg('sq', [['pos', 'Position'], ['ovr', 'Rating'], ['age', 'Youngest'], ['form', 'Season stats']], by)}<button class="btn" style="margin-bottom:10px" data-a="nums" data-v="${tid}">${s.some(p => N.canNumber(G, p)) ? 'Shirt numbers: open for changes' : 'Shirt numbers'}</button><section class="pan">${s.map(p => plRow(p, right(p), 'player')).join('')}</section><p class="sm mut">${s.length} players. Weekly wages ${money(s.reduce((a, p) => a + p.w, 0))}. Tap a player for contracts and to move between teams.</p>`, 'squad');
  },
  tactics() {
    const c = team(); W.fixLineup(G, c.id); const T = c.tac, tms = W.myTeams(G);
    const bench = c.bn.map(i => G.P[i]).filter(Boolean), rest = W.squad(G, c.id).filter(p => !c.xi.includes(p.i) && !c.bn.includes(p.i)).sort(sortPos);
    const row = p => plRow(p, `<span style="width:44px">${meter(p.f)}</span>${ov(p.o)}`, 'swap', ui.sw === p.i ? 'sel' : '');
    const lab = id => TEAM[W.clubTeams(G).find(x => x[1] === id)[0]];
    return shell(`${tms.length > 1 ? seg('tm', tms.map(id => [id, lab(id)]), c.id) : ''}${W.mine(G, c.id) ? '' : '<p class="tag warn" style="display:block;margin-bottom:10px;padding:8px;white-space:normal">Your assistant picks this team. Change that under Club, Who runs which team.</p>'}<div class="two">${sel('form', Object.keys(FORMS).map(f => [f, FORMN[f]]), T.form, 'Formation')}${sel('ment', MENT.map((m, i) => [i, m]), T.ment, 'Mentality')}${sel('style', STYLE.map((m, i) => [i, m]), T.style, 'Style of play')}${sel('press', PRESS.map((m, i) => [i, m]), T.press, 'Defence')}</div>${sel('rot', ROT.map((m, i) => [i, m]), T.rot, 'Substitutions during the match')}
<p class="sm mut" style="margin-bottom:8px">${ui.sw ? 'Now tap the player to swap with.' : 'Drag a player onto another to swap them, or tap one and then the other.'}</p>${rinkHtml(FORMS[T.form].map(([k], i) => ({ p: G.P[c.xi[i]], k })), ui.sw, 'swap', T.form, '', W.captains(G, c.id)[0])}
<button class="btn" data-a="auto" style="margin-bottom:12px">Pick the best ten</button><section class="pan"><h3>Bench</h3><p class="sm mut">Hold a player, then drag them onto the rink.</p>${bench.map(row).join('')}</section><p class="sm mut" style="margin-bottom:12px">Two goalkeepers and eight skaters make a full match squad. Skaters come and go as often as you like, and tired legs recover on the bench.</p><section class="pan"><h3>Not in the ten</h3>${rest.map(row).join('') || '<p class="mut">Everyone is involved.</p>'}</section>`, 'tactics');
  },
  market() {
    const tab = ui.mk || 'find', open = W.windowOpen(G.d); let b = '';
    if (tab === 'find' || tab === 'free') {
      const q = (ui.q || '').toLowerCase(), all = tab === 'free' ? W.freeAgents(G) : Object.values(G.P).filter(p => p.c && !W.own(G, p.c));
      const max = { 0: 1e12, 1: 5e3, 2: 2e4, 3: 5e4, 4: W.me(G).bal }[ui.mx || 0];
      const r = all.filter(p => (!ui.mp || p.p === ui.mp) && (!ui.ml || (p.c && G.C[p.c].lg === ui.ml)) && (!q || p.n.toLowerCase().includes(q) || (p.c && G.C[p.c].n.toLowerCase().includes(q))) && (!ui.mg || age(p, G.y) <= +ui.mg) && (!ui.mn || p.nt === ui.mn) && (tab === 'free' || max > 1e11 || M.asking(G, p) <= max)).map(p => [Z.guess(G, p), p]).sort((a, b) => b[0] - a[0]).slice(0, 60).map(x => x[1]);
      b = `<label class="fld"><span>Player or club name</span><input data-ch="q" value="${esc(ui.q || '')}" autocomplete="off" enterkeyhint="search"></label><div class="two">${sel('mp', [['', 'Any position'], ...POS.map(p => [p, POSNAME[p]])], ui.mp || '', 'Position')}${sel('mg', [['', 'Any age'], [19, '19 or under'], [21, '21 or under'], [24, '24 or under'], [28, '28 or under']], ui.mg || '', 'Age')}${sel('mn', natOpts(), ui.mn || '', 'Nationality')}${tab === 'free' ? '' : sel('ml', [['', 'All leagues'], ...LGS.map(k => [k, W.LG[k].n]), ['eu', W.LG.eu.n]], ui.ml || '', 'League') + sel('mx', [[0, 'Any price'], [1, 'Up to €5K'], [2, 'Up to €20K'], [3, 'Up to €50K'], [4, 'What we can afford']], ui.mx || 0, 'Price')}</div>
<section class="pan">${r.map(p => `<button class="pl" data-a="player" data-v="${p.i}">${pos(p.p)}<span class="grow"><span class="nm" style="display:block">${esc(p.n)}</span><span class="sm mut">${age(p, G.y)} yrs, ${p.nt}, ${p.c ? esc(G.C[p.c].n) : 'free agent'}</span></span><span class="num r sm">${p.c ? money(M.asking(G, p)) : 'Free'}</span>${ovr(p)}</button>`).join('') || '<p class="mut">No players match. Widen the filters.</p>'}</section>${r.length === 60 ? '<p class="sm mut">Showing the best 60.</p>' : ''}`;
    } else if (tab === 'scout') b = scoutHtml();
    else if (tab === 'offers') b = `<section class="pan">${G.offers.map(o => { const p = G.P[o.p]; return `<div style="padding:8px 0;border-top:1px solid var(--line)"><div class="row">${pos(p.p)}<b class="grow">${esc(p.n)}</b>${ov(p.o)}</div><p style="margin:7px 0">${bar(G.C[o.c])} offer <b>${money(o.f)}</b>. <span class="mut">Value ${money(value(p, G.y))}, expires ${fmtDay(o.x)}.</span></p><div class="btns"><button class="btn" data-a="off" data-o="${o.i}" data-v="yes">Accept</button><button class="btn" data-a="offneg" data-o="${o.i}">Ask for more</button><button class="btn dng" data-a="off" data-o="${o.i}" data-v="no">Reject</button></div></div>`; }).join('') || '<p class="mut">No offers on the table. Put a player on the transfer list to attract buyers.</p>'}</section>`;
    else b = `<section class="pan">${(G.deals || []).map(([d, n, a, z, f]) => `<div class="kv"><span><b>${esc(n)}</b><br><span class="sm mut">${a ? esc(G.C[a].n) : 'Free agent'} to ${z ? esc(G.C[z].n) : 'released'}, ${fmtDay(d)}</span></span><b>${f ? money(f) : 'Free'}</b></div>`).join('') || '<p class="mut">No transfers yet.</p>'}</section>`;
    return shell(`${open ? '' : '<p class="tag warn" style="display:block;margin-bottom:10px;padding:8px;white-space:normal">The transfer window is closed. Only free agents can sign.</p>'}${seg('mk', [['find', 'Search'], ['free', 'Free agents'], ['scout', 'Scouting'], ['offers', `Offers${G.offers.length ? ` (${G.offers.length})` : ''}`], ['deals', 'Done deals']], tab)}${b}`, 'market');
  },
  comp() {
    const k = ui.cp, mineK = ownComps(); if (!k || !(W.LG[k] || G.cups[k])) return shell(compIndex(mineK), 'comp');
    const cup = !W.LG[k] && k !== 'cl', tab = cup && ui.ct !== 'stat' ? 'fix' : ['table', 'fix', 'stat'].includes(ui.ct) ? ui.ct : 'table'; let b;
    {
      const isLg = !!W.LG[k], hasT = isLg || k === 'cl', fs = G.F.filter(f => f.k === k), id = f => (f.t ? 't' : 'm') + f.r, rs = [...new Set(fs.slice().sort((a, b) => !!a.t - !!b.t || a.r - b.r).map(id))], open = fs.filter(f => !f.s).sort((a, b) => a.d - b.d)[0], cur = rs.includes(ui.rd) ? ui.rd : open ? id(open) : rs[rs.length - 1], now = fs.filter(f => id(f) === cur).sort((a, b) => a.d - b.d || (a.sr || 0) - (b.sr || 0));
      const fx = !rs.length ? '<section class="pan"><p class="mut">Not drawn yet.</p></section>' : `${sel('rd', rs.map(x => [x, x[0] === 't' ? fs.find(f => id(f) === x).t : `${k === 'cl' ? 'League phase, m' : 'M'}atchday ${x.slice(1)}`]), cur, 'Round')}${W.serOf(k) ? seriesHtml(now) : ''}${isLg && W.LG[k].up ? ['N', 'S'].sort((a, b) => (b === W.me(G).z) - (a === W.me(G).z)).map(z => `<section class="pan"><h3>${W.ZONE[z]} zone</h3>${now.filter(f => f.q === z).map(f => fxRow(f)).join('')}</section>`).join('') : `<section class="pan">${now.map(f => fxRow(f)).join('')}</section>`}`;
      const sc = () => { if (!isLg) return cupScorers(k); const ids = new Set(W.topClubs(G, k).map(c => c.id)), ps = Object.values(G.P).filter(p => ids.has(p.c) && p.S[0]); const L = (t, i) => `<section class="pan"><h3>${t}</h3>${ps.slice().sort((a, b) => b.S[i] - a.S[i]).slice(0, 10).map(p => `<button class="pl" data-a="player" data-v="${p.i}"><span class="grow"><span class="nm" style="display:block">${esc(p.n)}</span><span class="sm mut">${esc(G.C[p.c].n)}, ${p.S[0]} matches</span></span><b class="num">${p.S[i]}</b></button>`).join('') || '<p class="mut">No matches played yet.</p>'}</section>`; return `<p class="sm mut" style="margin-bottom:8px">All competitions</p>` + L('Goals', 1) + L('Assists', 2) + L('Blue cards', 5); };
      const tb = () => k === 'pt2' ? ['N', 'S'].sort((a, b) => (b === W.me(G).z) - (a === W.me(G).z)).map(z => `<section class="pan"><h3>${W.ZONE[z]} zone</h3>${tableHtml(k, false, z)}</section>`).join('') : `<section class="pan">${tableHtml(k)}</section>`;
      const po = isLg && G.cups[k + '.p'] && G.cups[k + '.p'].r ? `<button class="btn" data-a="cp" data-v="${k}.p">See the play-offs</button>` : '';
      b = (tab === 'table' ? (hasT ? `${po ? po + '<div style="height:12px"></div>' : ''}${tb()}<p class="sm mut">${(LINES[k] || { n: '' }).n}</p>` : fx) : tab === 'fix' ? fx : sc());
    }
    return shell(`<button class="btn bk" data-a="cp" data-v="">All competitions</button>${seg('cp', mineK.map(x => [x, W.compName(x)]), k)}<h2 style="margin-bottom:10px">${W.compName(k)}</h2>${seg('ct', [...(cup ? [] : [['table', 'Table']]), ['fix', 'Matches'], ['stat', 'Players']], tab)}${b}`, 'comp');
  },
  club() {
    const c = W.me(G), wb = W.wageBill(G, c), F = G.fin, lab = { spon: 'Sponsors and members', gate: 'Matchday income', prize: 'Prize money', sales: 'Players sold', wages: 'Wages', staff: 'Staff', buys: 'Players bought', build: 'Building work', loan: 'Bank loan' };
    const tk = ui.tk ?? c.tk, fill = (() => { const o = c.tk; c.tk = tk; const r = W.fillRate(c, 74); c.tk = o; return r; })();
    return shell(`<section class="pan"><h3>Who runs which team</h3>${W.clubTeams(G).map(([k]) => `<div class="kv"><span>${TEAM[k]}</span><b>${G.ctl[k] ? 'You' : 'Assistant'}</b></div>`).join('')}<button class="btn" data-a="go" data-v="duties" style="margin-top:8px">Change</button></section><section class="pan"><h3>Staff</h3>${Object.keys(Z.ROLES).map(k => `<div class="kv"><span>${Z.ROLES[k]}</span><b>${G.staff[k] ? `${esc(G.staff[k].n)}, ${G.staff[k].r}` : '<span class="bad">Nobody</span>'}</b></div>`).join('')}<button class="btn" data-a="go" data-v="staff" style="margin-top:8px">Hire and replace staff</button></section><section class="pan"><h3>Training</h3>${W.clubTeams(G).map(([k, id]) => `<div class="kv"><span>${TEAM[k]}</span><b>${W.FOCUS[G.C[id].focus]}, ${W.INTEN[G.C[id].inten].toLowerCase()}</b></div>`).join('')}<div class="btns"><button class="btn" data-a="train" data-v="plan">Set training</button><button class="btn" data-a="train" data-v="rep">Monthly report</button></div></section><section class="pan"><h3>Finances this season</h3>${Object.keys(lab).filter(k => F[k]).map(k => `<div class="kv"><span>${lab[k]}</span><b class="${F[k] < 0 ? 'bad' : 'good'}">${money(F[k])}</b></div>`).join('') || '<p class="mut">No movements yet.</p>'}<div class="kv"><span>Balance</span><b>${money(c.bal)}</b></div><div class="kv"><span class="mut">Fixed income per week</span><b>${money(c.inc)}</b></div><div class="kv"><span class="mut">Player wages per week</span><b>${money(wb)}</b></div><div class="kv"><span class="mut">Staff wages per week</span><b>${money(Z.staffBill(G))}</b></div></section>
<section class="pan"><h3>${esc(c.st)}</h3><div class="kv"><span>Capacity</span><b>${c.cap.toLocaleString('en')}</b></div><label class="fld" style="margin-top:8px"><span>Ticket price: <b class="num" id="tkv">€${tk}</b>, about <b class="num" id="tkf">${Math.round(fill * c.cap).toLocaleString('en')}</b> fans against a mid-strength opponent</span><input type="range" min="1" max="25" value="${tk}" id="tk"></label>${c.build ? `<p class="mut">Adding ${c.build.n.toLocaleString('en')} seats, ready ${fmtDate(c.build.d)}.</p>` : `<div class="btns">${[100, 300, 1000].map(n => `<button class="btn" data-a="expand" data-v="${n}" ${c.bal < n * M.seatCost(c) ? 'disabled' : ''}>+${n.toLocaleString('en')} seats<br><span class="sm mut">${money(n * M.seatCost(c))}</span></button>`).join('')}</div>`}</section>
<section class="pan"><h3>Academy</h3><div class="kv"><span>Level</span><b>${c.yl} of 8</b></div><p class="sm mut" style="margin-bottom:8px">Better academies bring stronger youngsters every July.</p><button class="btn" data-a="youth" ${c.yl >= 8 || c.bal < M.youthCost(c) ? 'disabled' : ''}>${c.yl >= 8 ? 'Fully developed' : `Upgrade for ${money(M.youthCost(c))}`}</button></section>
<section class="pan"><h3>Bank</h3>${c.loan ? `<p>Outstanding loan <b>${money(c.loan)}</b>. It is repaid weekly over two years.</p>` : `<p class="sm mut" style="margin-bottom:8px">Borrow now and repay weekly over two years, with interest.</p><button class="btn" data-a="loan">Borrow ${money(M.maxLoan(c))}</button>`}</section>
<section class="pan"><h3>${esc(G.mgr)}</h3><div class="kv"><span>Won, drawn, lost</span><b>${G.rec.join(' / ')}</b></div>${G.hist.slice().reverse().map(h => `<div class="kv"><span>${h[0]}/${(h[0] + 1) % 100} ${esc(G.C[h[1]].n)}</span><b>Finished ${nth(h[2])}, ${h[3]} pts${h[4].length ? `<br><span class="warn">${h[4].map(W.compName).join(', ')}</span>` : ''}</b></div>`).join('')}</section>
<button class="btn" data-a="settings">Settings</button><div class="btns"><button class="btn" data-a="save">Save</button><button class="btn dng" data-a="quit">Save and quit</button></div>`, 'club');
  },
  staff() {
    return shell(`<h2 style="margin-bottom:6px">Staff</h2><p class="sm mut" style="margin-bottom:12px">Skill runs from 1 to 20. A person with 10 does a normal job. New people look for work every month. Staff cost ${money(Z.staffBill(G))} a week.</p>${Object.keys(Z.ROLES).map(k => { const x = G.staff[k]; return `<section class="pan"><h3>${Z.ROLES[k]}</h3><div class="row"><b class="grow">${x ? esc(x.n) : 'Nobody in the job'}</b>${x ? `<span class="sm mut num">${money(x.w)}/wk</span><span class="ov ${skCls(x.r)}">${x.r}</span>` : ''}</div><p class="sm mut" style="margin:4px 0 10px">${Z.effect(G, k)}</p><div class="btns" style="margin-top:0"><button class="btn" data-a="cands" data-v="${k}">${x ? 'Find a replacement' : 'Hire someone'}</button>${x ? `<button class="btn dng" data-a="sack" data-v="${k}">Dismiss</button>` : ''}</div></section>`; }).join('')}`, 'club');
  },
  train() {
    const tab = ui.tr || 'plan', r = G.trep, tms = W.clubTeams(G); let b;
    if (tab === 'plan') b = `<p class="sm mut" style="margin-bottom:10px">Every team trains on its own plan, also when your assistant picks the line-up.</p>${tms.map(([k, id]) => `<section class="pan"><h3>${esc(G.C[id].n)}</h3><div class="two">${sel('focus.' + id, W.FOCUS.map((m, i) => [i, m]), G.C[id].focus, 'Focus')}${sel('inten.' + id, W.INTEN.map((m, i) => [i, m]), G.C[id].inten, 'Intensity')}</div><p class="sm mut">Average fitness ${Math.round(W.squad(G, id).reduce((s, p) => s + p.f, 0) / (W.squad(G, id).length || 1))}%, ${W.squad(G, id).filter(p => p.j).length} injured.</p></section>`).join('')}<p class="sm mut">Hard training develops players faster but slows recovery and causes injuries. Light training does the opposite. A focus adds a little to those attributes and suits players under 31.</p>`;
    else if (!r) b = '<section class="pan"><p class="mut">The first report arrives on the first day of next month.</p></section>';
    else {
      const tk = tms.some(x => x[0] === ui.trt) ? ui.trt : 'all', l = r.l.filter(x => G.P[x[0]] && W.own(G, G.P[x[0]].c) && (tk === 'all' || G.P[x[0]].c === tms.find(t => t[0] === tk)[1])), up = l.filter(x => x[1] >= .05), dn = l.filter(x => x[1] <= -.05).reverse();
      const row = x => { const p = G.P[x[0]], s = G.base[p.i] === undefined ? 0 : p.o - G.base[p.i]; return `<button class="pl" data-a="player" data-v="${p.i}">${pos(p.p)}<span class="grow"><span class="nm" style="display:block">${esc(p.n)}</span><span class="sm mut">${age(p, G.y)} yrs, ${TEAM[tms.find(t => t[1] === p.c)[0]]}${Math.abs(x[3]) >= .1 ? `, ${ATTR[x[2]].toLowerCase()} ${x[3] > 0 ? '+' : '−'}${Math.abs(x[3]).toFixed(1)}` : ''}</span></span>${plus(x[1])}${plus(s)}${ov(p.o)}</button>`; };
      const head = '<div class="row sm mut" style="gap:9px"><span class="grow"></span><span class="r" style="width:48px">Month</span><span class="r" style="width:48px">Season</span><span class="c" style="width:30px">Now</span></div>';
      b = `${seg('trt', [['all', 'All teams'], ...tms.map(([k]) => [k, TEAM[k]])], tk)}<p class="sm mut" style="margin-bottom:8px">Change in rating in the month to ${fmtDate(r.d)} and since July.</p><section class="pan"><h3>Improved (${up.length})</h3>${up.length ? head + up.map(row).join('') : '<p class="mut">Nobody this month.</p>'}</section><section class="pan"><h3>Declined (${dn.length})</h3>${dn.length ? head + dn.map(row).join('') : '<p class="mut">Nobody this month.</p>'}</section><p class="sm mut">${l.length - up.length - dn.length} players stayed at the same level.</p>`;
    }
    return shell(seg('tr', [['plan', 'Training'], ['rep', 'Monthly report']], tab) + b, 'club');
  },
  prematch() {
    ui.md = G.d; const f = W.myMatch(G), h = G.C[f.h], a = G.C[f.a], my = W.mySide(G, f), opp = f.h === my ? a : h, c = G.C[my], out = ui.out || [], t = opp.top !== false && opp.lg !== 'eu' && W.table(G, f.k === 'cl' && !f.t ? 'cl' : opp.lg, f.k === 'cl' && !f.t ? 0 : W.groupOf(G, opp.id)).find(r => r.id === opp.id);
    const os = W.side(G, opp.id), av = l => (l.reduce((s, p) => s + p.o, 0) / (l.length || 1)).toFixed(1), ag = W.aggregate(G, f), us = c.xi.map(i => G.P[i]).filter(Boolean), sr = serTxt(f), who = (cp, l) => wearer(cp, l.filter(Boolean).map(p => ({ p }))), cap = who(W.captains(G, my), [...c.xi, ...c.bn].map(i => G.P[i])), theirs = G.P[who(os.cp, [...os.xi, ...os.bench])], arm = p => (p.i === cap ? ' ' + armb() : '');
    return `<header class="hd"><h1>${W.compName(f.k)}</h1><div class="sub"><span>${W.roundName(f)}</span><span>${fmtDay(f.d)}</span></div></header><main><div style="display:grid;gap:6px;margin-bottom:12px">${bar(h, 'w big')}${bar(a, 'w big')}</div>${ag ? `<p style="margin-bottom:12px">From the first leg, ${esc(h.n)} have ${ag[0]} and ${esc(a.n)} have ${ag[1]}.</p>` : ''}${sr ? `<p style="margin-bottom:12px">${sr.slice(5)}.</p>` : ''}
<section class="pan"><div class="kv"><span>Venue</span><b>${f.n ? 'Neutral rink' : esc(h.st)}</b></div><div class="kv"><span>Your five, bench</span><b>${av(us)}, ${av(c.bn.map(i => G.P[i]).filter(p => p && p.p !== 'GK'))}</b></div><div class="kv"><span>Their five, bench</span><b>${av(os.xi)}, ${av(os.bench.filter(p => p.p !== 'GK'))}</b></div><div class="kv"><span>Their formation</span><b>${FORMN[os.tac.form]}</b></div>${opp.mgr ? `<div class="kv"><span>Their coach</span><b>${esc(opp.mgr)}</b></div>` : ''}${t && t.form.length ? `<div class="kv"><span>Their form</span>${form(t.form)}</div>` : ''}${theirs ? `<div class="kv"><span>Their captain</span><b>${esc(theirs.n)}</b></div>` : ''}<div class="kv"><span>Danger man</span><b>${esc(os.xi.filter(p => p.p !== 'GK').sort((a, b) => b.o - a.o)[0].n)}</b></div></section>
${out.length ? `<p class="tag warn" style="display:block;white-space:normal;padding:8px;margin-bottom:12px">Replaced because unavailable: ${out.map(esc).join(', ')}</p>` : ''}
<section class="pan"><h3>Your five (${FORMN[c.tac.form]}, ${MENT[c.tac.ment].toLowerCase()})</h3>${c.xi.map((i, k) => [G.P[i], FORMS[c.tac.form][k][0]]).filter(x => x[0]).map(([p, s]) => `<div class="pl">${pos(s)}<span class="grow nm">${esc(p.n)}${arm(p)}</span>${p.p !== s ? `<span class="tag warn">Plays ${p.p}</span>` : ''}<span style="width:44px">${meter(p.f)}</span>${ov(ovrAt(p, s))}</div>`).join('')}</section><section class="pan"><h3>Bench</h3>${c.bn.map(i => G.P[i]).filter(Boolean).map(p => `<div class="pl">${pos(p.p)}<span class="grow nm">${esc(p.n)}${arm(p)}</span><span style="width:44px">${meter(p.f)}</span>${ov(p.o)}</div>`).join('')}</section></main>
<div style="padding:10px 14px 14px"><button class="btn pri" data-a="play">Play match</button><div class="btns"><button class="btn" data-a="go" data-v="tactics">Change tactics</button><button class="btn" data-a="quick">Instant result</button></div></div>`;
  },
  full() {
    const { f, m, res } = ui.ft, t = f.a === W.mySide(G, f) ? 1 : 0, us = m.all(t).filter(u => u.sec).sort((a, b) => b.r - a.r), best = [...m.all(0), ...m.all(1)].sort((a, b) => b.r - a.r)[0];
    const r = Math.sign(m.score[t] - m.score[1 - t]) || (m.pens ? Math.sign(m.pens[t] - m.pens[1 - t]) : 0);
    return `${scoreHd(f, m.score, m.pens ? `pens ${m.pens[0]}–${m.pens[1]}` : 'Full-time')}<main><h2 style="margin-bottom:10px">${r > 0 ? 'A win' : r < 0 ? 'Defeat' : 'A draw'}</h2>${seg('fw', [['sum', 'Summary'], ['rat', 'Ratings'], ['oth', 'Other results']], ui.fw || 'sum')}
${(ui.fw || 'sum') === 'sum' ? `<section class="pan">${m.goals.map(g => `<div class="kv"><span>${g.m} ${esc(g.n)}${HOW[g.how] || ''}</span>${bar(G.C[g.t ? f.a : f.h], '', short(g.t ? f.a : f.h))}</div>`).join('') || '<p class="mut">No goals.</p>'}<div class="kv"><span>Player of the match</span><b>${esc(best.p.n)} (${best.r.toFixed(1)})</b></div>${f.at ? `<div class="kv"><span>Attendance</span><b>${f.at.toLocaleString('en')}</b></div>` : ''}</section><section class="pan">${statsHtml(m, f)}</section>` : ui.fw === 'rat' ? `<section class="pan">${us.map(u => `<div class="pl">${pos(u.p.p)}<span class="grow nm">${esc(u.p.n)}</span><span class="sm mut">${Math.round(u.sec / 60)} min ${u.g ? `${u.g} goal${u.g > 1 ? 's' : ''} ` : ''}${u.a ? `${u.a} assist${u.a > 1 ? 's' : ''}` : ''}</span><b class="num ${u.r >= 7.3 ? 'good' : u.r < 6 ? 'bad' : ''}">${u.r.toFixed(1)}</b></div>`).join('')}</section>`
      : `<section class="pan">${res.filter(x => x.f.k === f.k && x.f.q === f.q).map(x => fxRow(x.f)).join('') || '<p class="mut">No other matches in this competition today.</p>'}</section>${W.LG[f.k] || (f.k === 'cl' && !f.t) ? `<section class="pan"><h3>${f.q ? W.ZONE[f.q] + ' zone' : W.compName(f.k)}</h3>${tableHtml(f.k, false, f.q)}</section>` : W.serOf(f.k) ? seriesHtml(G.F.filter(x => x.k === f.k && x.r === f.r)) : ''}`}</main><div style="padding:10px 14px 14px"><button class="btn pri" data-a="done">Continue</button></div>`;
  },
  review() {
    const r = W.review(G), c = W.me(G), cs = [[W.LG[c.lg].n, r.champ], [W.compName(W.cupOf(G)), r.cup], [W.LG.u19.n, W.table(G, 'u19')[0].id], ...['cl', 'ws', 'wt', 'cc'].map(k => [W.compName(k), G.cups[k].win])];
    return `<header class="hd"><h1>Season ${G.y}/${(G.y + 1) % 100} review</h1><div class="sub"><span>${esc(c.n)}</span></div></header><main><h2 style="margin-bottom:12px">${r.title ? (r.z ? `Winners of the ${W.ZONE[r.z]} zone` : 'Champions!') : r.up ? 'Promoted!' : r.down ? 'Relegated' : `Finished ${nth(r.rk)}`}</h2><section class="pan"><div class="kv"><span>League table</span><b>${nth(r.tr)}, ${r.row.pts} points</b></div><div class="kv"><span>Goals</span><b>${r.row.gf} for, ${r.row.ga} against</b></div>${r.up ? `<div class="kv"><span>Next season</span><b class="good">${W.LG.pt.n}</b></div>` : ''}<div class="kv"><span>Board target</span><b class="${r.met ? 'good' : 'bad'}">${r.goal}: ${r.met ? 'met' : 'missed'}</b></div>${r.top ? `<div class="kv"><span>Top scorer</span><b>${esc(r.top.n)}, ${r.top.S[1]}</b></div><div class="kv"><span>Best player</span><b>${esc(r.best.n)}, ${avgR(r.best)}</b></div>` : ''}</section>
<section class="pan"><h3>Honours</h3>${cs.filter(x => x[1]).map(([n, id]) => `<div class="kv"><span>${n}</span>${bar(G.C[id])}</div>`).join('')}<div class="kv"><span>League's top scorer</span><b>${esc(r.scorer.n)}, ${r.scorer.S[1]}</b></div></section><section class="pan"><h3>${W.LG[c.lg].n}${r.z ? `, ${W.ZONE[r.z]} zone` : ''}</h3>${tableHtml(c.lg, false, r.z)}</section></main><div style="padding:10px 14px 14px"><button class="btn pri" data-a="roll">Start season ${G.y + 1}/${(G.y + 2) % 100}</button></div>`;
  },
  duties() {
    return `<header class="hd"><h1>Who runs which team?</h1><div class="sub"><span>${esc(W.me(G).n)}</span></div></header><main><p class="mut" style="margin-bottom:12px">Run a team yourself and you pick its line-up, tactics and matches. Your assistant does it for the teams you leave to them. You can change this at any time on the Club screen.</p>${W.clubTeams(G).map(dutyRow).join('')}</main><div style="padding:10px 14px 14px"><button class="btn pri" data-a="go" data-v="${ui.job ? 'home' : 'club'}">${ui.job ? 'Start' : 'Done'}</button></div>`;
  },
  jobs() {
    return `<header class="hd"><h1>You have left the club</h1></header><main><p style="margin-bottom:14px">${ui.why === 'down' ? 'Relegation cost you your job.' : 'The board lost patience with results and finances.'} These clubs want to talk to you.</p><div class="cg">${G.jobs.map(id => `<button data-a="job" data-v="${id}">${bar(G.C[id], 'w')}${ov(G.C[id].rep)}<span class="sm mut" style="width:90px">${W.LG[G.C[id].lg].n}</span></button>`).join('')}</div></main>`;
  },
  match() {
    return `<div id="mhd"></div><div class="cv" id="cvw"><canvas id="cv" aria-label="2D view of the match"></canvas><div class="bd" id="bd" aria-live="polite"><p></p><div class="zn"><i></i></div></div><div class="gl" id="gl"></div></div><div class="who num" id="who"></div><div style="padding:8px 14px 0">${seg('vw', [['2d', 'Full 2D'], ['key', 'Highlights'], ['txt', 'Commentary']], live.show.mode)}${seg('mt', [['com', 'Report'], ['pl', 'Players'], ['st', 'Stats'], ['ls', 'Live scores']], live.tab)}</div><main id="mb" style="padding-top:0"></main><div class="mft"><button class="btn" data-a="mpause">Pause, change team</button>${seg('spd', [[1, '1×'], [2, '2×'], [4, '4×']], speed(live))}<button class="btn" data-a="mskip">Skip</button></div>`;
  },
};
const skCls = r => (r >= 16 ? 'o5' : r >= 13 ? 'o4' : r >= 10 ? 'o3' : r >= 7 ? 'o2' : 'o1');
const scRow = p => { const t = Z.potential(G, p); return `<button class="pl" data-a="player" data-v="${p.i}">${pos(p.p)}<span class="grow"><span class="nm" style="display:block">${esc(p.n)}</span><span class="sm mut">${age(p, G.y)} yrs, ${p.c ? esc(G.C[p.c].n) : 'free agent'}${t ? `. Could reach ${span(t)}` : ''}</span></span><span class="num r sm">${p.c ? money(M.asking(G, p)) : 'Free'}</span>${ovr(p)}</button>`; };
const AGES = [['', 'Any age'], [18, 'Under 19'], [20, 'Under 21'], [22, 'Under 23'], [24, 'Under 25'], [26, 'Under 27'], [29, 'Under 30']];
const natOpts = () => [['', 'Any nationality'], ...[...new Set(Object.values(G.P).map(p => p.nt))].map(k => [k, COUNTRY[k]]).sort((a, b) => (b[0] === 'POR') - (a[0] === 'POR') || tr(a[1]).localeCompare(tr(b[1])))];
const daysTo = d => `${d - G.d} day${d - G.d === 1 ? '' : 's'}`;
function scoutHtml() {
  const n = Z.slots(G), js = G.sco.jobs, free = n - js.length, lgs = [['', 'Any league'], ...LGS.map(k => [k, W.LG[k].n]), ['eu', W.LG.eu.n], ['free', 'Free agents only']], known = Object.keys(G.sco.k).map(i => G.P[i]).filter(p => p && !W.own(G, p.c)).sort((a, b) => Z.guess(G, b) - Z.guess(G, a)).slice(0, 60);
  return `<section class="pan"><h3>${G.staff.sc ? esc(G.staff.sc.n) : 'No chief scout'}</h3><p class="sm mut">${G.staff.sc ? `Skill ${G.staff.sc.r}. ${Z.effect(G, 'sc')}` : 'Hire one on the Club screen, under Staff.'}</p></section>
${js.length ? `<section class="pan"><h3>Tasks under way (${js.length} of ${n})</h3>${js.map((j, i) => `<div class="pl"><span class="grow"><span class="nm" style="display:block">${j.p ? `Watch ${G.P[j.p] ? esc(G.P[j.p].n) : 'a player'}` : esc(Z.taskName(G, j))}</span><span class="sm mut">${j.seen ? 'Next report' : 'Report'} in ${daysTo(j.d)}${j.rep ? ', then every month' : ''}</span></span><button class="btn sq" data-a="untask" data-v="${i}" aria-label="Cancel this task">×</button></div>`).join('')}</section>` : ''}
<section class="pan"><h3>New task</h3><p class="sm mut" style="margin-bottom:8px">Say who you need. The scout names up to six players who would join you. The first report takes about ${Z.scoutDays(G, 'f')} days.</p><div class="two">${sel('spos', [['', 'Any position'], ...POS.map(p => [p, POSNAME[p]])], ui.spos || '', 'Position')}${sel('sag', AGES, ui.sag || '', 'Age')}${sel('snt', natOpts(), ui.snt || '', 'Nationality')}${sel('slg', lgs, ui.slg || '', 'Plays in')}${sel('smx', [[0, 'In our budget'], [3000, 'Up to €3K'], [10000, 'Up to €10K'], [25000, 'Up to €25K'], [50000, 'Up to €50K'], [100000, 'Up to €100K'], [-1, 'Any price']], ui.smx || 0, 'Price')}${sel('spr', [[0, 'Now and later'], [2, 'Ready now'], [1, 'For the future']], ui.spr || 0, 'Looking for')}</div>${sel('srp', [[0, 'One report'], [1, 'Keep looking, new names every month']], ui.srp || 0, 'Reports')}<button class="btn pri" data-a="trip" ${free > 0 ? '' : 'disabled'}>${free > 0 ? 'Give this task' : n ? 'All scouts are busy' : 'You have no scout'}</button></section>
${G.sco.rs.map(r => `<section class="pan rep"><h3>${esc(Z.taskName(G, r.ask))}</h3><p class="sm mut">Report of ${fmtDay(r.d)}</p>${r.l.map(i => G.P[i]).filter(p => p && !W.own(G, p.c)).map(scRow).join('') || '<p class="mut">Nobody suitable. Try a wider task.</p>'}</section>`).join('')}<section class="pan"><h3>Players you know</h3>${known.map(scRow).join('') || '<p class="mut">Nobody scouted yet. Give a task here, or open any player and send a scout.</p>'}</section>`;
}
const newsRow = n => `<button class="pl" data-a="news" data-v="${n.i}"><span class="grow"><span class="nm ${n.k === 'bad' || n.k === 'inj' ? 'bad' : n.k === 'win' ? 'good' : n.k === 'offer' ? 'warn' : ''}" style="display:block">${esc(n.t)}</span><span class="sm mut" style="display:block">${esc(n.b)}</span></span><span class="sm mut num">${fmtDay(n.d).slice(4)}</span></button>`;
const scoreHd = (f, s, clock) => { const T = (c, x) => `<div class="t" style="background:${c.col[0]};color:${contrast(c.col[0], c.col[1]) > 4 ? c.col[1] : ink(c.col[0])}">${esc(c.n)}</div>`; return `<div class="sb">${T(G.C[f.h])}<div class="sc">${s[0]}–${s[1]}<small>${clock}</small></div>${T(G.C[f.a])}</div>`; };
/** Where a play-off series stands, for a match that belongs to one. */
const serTxt = f => { const s = W.seriesScore(G, f); return s ? `<br/>Best of ${s.n}: ${esc(G.C[f.h].n)} ${s.w[0]}, ${esc(G.C[f.a].n)} ${s.w[1]}` : ''; };
/** Matches won in every series of a play-off round. */
function seriesHtml(fs) {
  const S = {}; for (const f of fs) { const s = S[f.sr] ||= { a: f.gm % 2 ? f.h : f.a, b: f.gm % 2 ? f.a : f.h, w: [0, 0] }; if (f.s) s.w[W.winner(G, f) === s.a ? 0 : 1]++; }
  return `<section class="pan"><h3>Matches won</h3>${Object.values(S).map(s => `<div class="row" style="gap:6px;padding:5px 0"><span class="grow r">${bar(G.C[s.a])}</span><b class="num c" style="min-width:46px;font:700 calc(19px*var(--t)) var(--disp)">${s.w[0]}–${s.w[1]}</b><span class="grow">${bar(G.C[s.b])}</span></div>`).join('')}</section>`;
}
const last = n => { const p = n.split(' '); return p.length > 2 && /^(di|de|da|do|dos|van)$/i.test(p[p.length - 2]) ? p.slice(-2).join(' ') : p[p.length - 1]; };
/** The rink with a shirt for each place. ps: [{p: player, k: position, u: unit in a match}] in the order of the formation. */
const rinkHtml = (ps, selI, act, fm = team().tac.form, cls = '', cap = 0) => `<div class="tp ${cls}">${FORMS[fm].map(([, x, y], i) => { const { p, k, u } = ps[i], pull = u && i === 0 && k !== 'GK', X = 50 + (pull ? -.3 : y - .5) * 88, Y = cls ? 98 - (pull ? .66 : x) * 122 : 97 - x * 128; return `<button class="sl ${k === 'GK' ? 'gk' : ''} ${p && p.p !== k ? 'off' : ''} ${p && selI === p.i ? 'sel' : ''}" style="left:${X}%;top:${Y}%" data-a="${act}" data-v="${p ? p.i : ''}" data-k="${i}" aria-label="${p ? `${esc(p.n)}, ${POSNAME[k]}${u ? `, energy ${Math.round(u.e)} percent, rating ${u.r.toFixed(1)}` : ''}` : 'Empty place'}"><span class="sh num">${p ? Math.round(ovrAt(p, k)) : '–'}</span>${p && p.i === cap ? armb() : ''}<em>${p ? `<i translate="no">${(u ? live.m.T[live.t].nos[p.i] : N.numberOf(G, p)) || ''}</i> ${esc(last(p.n))}` : cls ? 'A man short' : 'Empty'}</em>${u ? `<span class="en">${meter(u.e)}</span>` : ''}<small>${k}${u ? ` ${u.r.toFixed(1)}${u.bc ? `, ${u.bc} blue` : ''}` : ''}</small></button>`; }).join('')}</div>`;
function statsHtml(m, f) {
  const [a, b] = m.T.map(t => t.st), ps = a.pos + b.pos || 1, k = kits(G.C[f.h], G.C[f.a]);
  const L = (n, x, y, d = 0, tx, ty) => `<div class="st"><div class="kv"><b>${tx || x.toFixed(d)}</b><span class="mut">${n}</span><b>${ty || y.toFixed(d)}</b></div><div class="sp"><i style="flex:${x + .01};background:${k[0]};box-shadow:inset 0 0 0 1px #fff3"></i><i style="flex:${y + .01};background:${k[1]};box-shadow:inset 0 0 0 1px #fff3"></i></div></div>`;
  const of = (n, g, t) => L(n, a[g], b[g], 0, `${a[g]} of ${a[t]}`, `${b[g]} of ${b[t]}`);
  return L('Possession %', a.pos / ps * 100, b.pos / ps * 100) + L('Shots', a.sh, b.sh) + L('On target', a.on, b.on) + L('Expected goals', a.xg, b.xg, 1) + of('Penalties scored', 'penG', 'pen') + of('Direct free hits scored', 'dfhG', 'dfh') + of('Power plays with a goal', 'ppG', 'pp') + L('Pass accuracy %', a.pa ? a.ok / a.pa * 100 : 0, b.pa ? b.ok / b.pa * 100 : 0) + L('Team fouls', m.T[0].fouls, m.T[1].fouls) + L('Blue cards', a.bl, b.bl) + L('Red cards', a.re, b.re);
}

// ---------------------------------------------------------------- sheets
const noSel = p => { const v0 = N.numberOf(G, p); return `<select data-ch="no" data-p="${p.i}" aria-label="Shirt number of ${esc(p.n)}">${N.choices(G, p).filter(x => x.ok).map(x => `<option value="${x.v}"${x.v === v0 ? ' selected' : ''}>${x.v}${x.by && x.by !== p ? `: swap with ${esc(x.by.n)}` : ''}</option>`).join('')}</select>`; };
const noWhy = id => (N.preseason(G, id) ? 'You can change the numbers until the first match of the season.' : 'Players keep their number for the whole season. A few can still change until their next match: those with a list to choose from.');
/** The shirt number on a player's page. */
function noHtml(p) {
  const v = N.numberOf(G, p); if (!v) return ''; const can = N.canNumber(G, p), c = G.C[p.c].col;
  return `<section class="pan"><div class="row"><b class="shirt num" style="background:${c[0]};color:${ink(c[0])}">${v}</b><h3 class="grow">Shirt number</h3>${can ? noSel(p) : ''}</div>${W.own(G, p.c) ? `<p class="sm mut" style="margin-top:6px">${can ? (N.preseason(G, p.c) ? noWhy(p.c) : 'You can still change it until the next match this player plays.') : 'It stays the same for the whole season. Numbers change before the first match of a season.'}</p>` : ''}</section>`;
}
const SH = {
  nums(id) { const s = W.squad(G, id).slice().sort((a, b) => N.numberOf(G, a) - N.numberOf(G, b)), any = s.some(p => N.canNumber(G, p)); return `<h2>Shirt numbers</h2><div style="margin:8px 0">${bar(G.C[id])}</div><p class="sm mut" style="margin-bottom:10px">${any ? noWhy(id) : 'Players keep their number for the whole season. Numbers change before the first match of a season.'}</p><section class="pan">${s.map(p => `<div class="pl">${N.canNumber(G, p) ? noSel(p) : nr(N.numberOf(G, p))}${pos(p.p)}<span class="grow nm" translate="no">${esc(p.n)}</span></div>`).join('')}</section>`; },
  player(id) {
    const p = G.P[id]; if (!p) return '<p>There is no file on this player.</p>'; const mine = W.own(G, p.c), c = p.c && G.C[p.c], v = value(p, G.y);
    const rg = Z.spread(G, p), pt = Z.potential(G, p), job = Z.scouting(G, p), old = age(p, G.y) >= 32, u19 = p.c && G.C[p.c].lg === 'u19', cr = p.c ? W.captains(G, p.c).indexOf(id) : -1;
    const at = p.p === 'GK' ? [GKP, 0, 2, 5] : [0, 1, 2, 3, 4, 5, SET];
    return `<div class="row" style="margin-bottom:10px">${pos(p.p)}<h2 class="grow">${esc(p.n)}</h2>${ovr(p)}</div><div style="margin-bottom:10px">${c ? bar(c) : 'Free agent'} ${cr === 0 || (cr === 1 && mine) ? `<span class="tag">${CAP[cr]}</span>` : ''}${status(p)}</div>
${noHtml(p)}<section class="pan">${at.map(i => { const [x, y] = Z.attrRange(G, p, i); return `<div class="at${rg ? ' rg' : ''}"><span>${ATTR[i]}</span>${meter((x + y) / 2, 'w')}<b class="num r">${x === y ? x : `${x}–${Math.min(99, y)}`}</b></div>`; }).join('')}</section>${mine ? '' : `<section class="pan"><p class="sm mut">${!rg ? 'You know this player well.' : Z.scouted(G, p) ? 'Your scout has watched this player. The ranges show what is still uncertain.' : 'The ranges show how much is still unknown. A scout can narrow them and judge potential.'}</p>${job ? `<p style="margin-top:6px">A scout is watching. Report in ${job.d - G.d} day${job.d - G.d === 1 ? '' : 's'}.</p>` : !Z.worthScouting(G, p) ? '' : `<button class="btn" style="margin-top:8px" data-a="scout" data-v="${id}" ${Z.slots(G) > G.sco.jobs.length ? '' : 'disabled'}>${Z.slots(G) > G.sco.jobs.length ? `Send a scout (${Z.scoutDays(G)} days)` : G.staff.sc ? 'All scouts are busy' : 'You have no scout'}</button>`}</section>`}
<section class="pan"><div class="two sm"><div>Country <b>${esc(COUNTRY[p.nt])}</b></div><div>Plays as <b>${POSNAME[p.p].toLowerCase()}</b></div><div>Age <b>${age(p, G.y)}</b></div><div>Value <b>${money(v)}</b></div><div>Wage <b>${money(p.w)}/wk</b></div><div>Contract <b>${u19 ? 'academy' : p.c ? `July ${p.x}` : 'none'}</b></div><div>Fitness <b>${Math.round(p.f)}%</b></div><div>Morale <b>${p.m > 75 ? 'High' : p.m > 50 ? 'Fine' : 'Low'}</b></div><div style="grid-column:1/-1">Potential <b>${pt ? `${pt[1] - p.o < 1 ? 'at the top level now' : `could reach ${span(pt)}`}` : old ? 'at or past the peak' : 'unknown until scouted'}</b></div></div></section>
<section class="pan"><div class="kv"><span>This season</span><b>${p.S[0]} apps, ${p.S[1]} goals, ${p.S[2]} assists</b></div><div class="kv"><span>${p.p === 'GK' ? 'Clean sheets' : 'Blue cards'}</span><b>${p.p === 'GK' ? p.S[4] : p.S[5]}</b></div><div class="kv"><span>Average rating</span><b>${avgR(p)}</b></div>${(p.H || []).slice().reverse().map(h => `<div class="kv"><span class="mut">${h[0]}/${(h[0] + 1) % 100}</span><b>${h[2]} apps, ${h[3]} g, ${h[4]} a</b></div>`).join('')}</section>
${mine && cr ? `<div class="btns"><button class="btn" data-a="capt" data-v="${id}" data-t="0">Make captain</button>${cr === 1 ? '' : `<button class="btn" data-a="capt" data-v="${id}" data-t="1">Make vice-captain</button>`}</div><p class="sm mut" style="margin:6px 0 8px">Experienced players in good spirits make the best captains.</p>` : ''}${mine ? `<div class="btns">${u19 ? '' : `<button class="btn" data-a="renew" data-v="${id}">Renew contract</button>`}<button class="btn" data-a="list" data-v="${id}">${p.l ? 'Take off list' : 'Transfer-list'}</button></div><div class="btns">${W.clubTeams(G).filter(([k, t]) => t !== p.c && G.C[t].top !== false && age(p, G.y) <= MAXAGE[k]).map(([k]) => `<button class="btn" data-a="tmove" data-v="${id}" data-t="${k}">Move to ${k === 'a' ? 'first team' : TEAM[k]}</button>`).join('')}</div><button class="btn dng" style="margin-top:8px" data-a="release" data-v="${id}">Release (${money(M.payoff(G, p))})</button>` : p.c ? `<button class="btn pri" data-a="bid" data-v="${id}" ${W.windowOpen(G.d) ? '' : 'disabled'}>${W.windowOpen(G.d) ? `Make an offer (asking ${money(M.asking(G, p))})` : 'Transfer window closed'}</button>` : `<button class="btn pri" data-a="terms" data-v="${id}" data-f="0">Offer a contract</button>`}`;
  },
  bid(id, msg, amt) { const p = G.P[id], a = amt || M.asking(G, p); return `<h2>Offer for ${esc(p.n)}</h2><p class="mut" style="margin:8px 0 12px">${msg || `${esc(G.C[p.c].n)} are asking ${money(M.asking(G, p))}. You have ${money(W.me(G).bal)}.`}</p><label class="fld"><span>Your offer in euros</span><input type="number" inputmode="numeric" id="amt" min="0" value="${Math.round(a)}"></label><button class="btn pri" data-a="dobid" data-v="${id}">Send offer</button>`; },
  terms(id, fee, msg) { const p = G.P[id], d = M.demand(G, p, G.me), y = ui.yrs || 3; return `<h2>${W.own(G, p.c) ? 'New contract for' : 'Terms for'} ${esc(p.n)}</h2><p class="mut" style="margin:8px 0 12px">${msg || `${fee ? `Fee agreed: ${money(fee)}. ` : ''}The player wants about ${money(d)} a week and earns ${money(p.w)} now.`}</p><label class="fld"><span>Weekly wage in euros</span><input type="number" inputmode="numeric" step="5" id="wage" value="${d}"></label>${sel('yrs', [1, 2, 3, 4, 5].map(n => [n, `${n} year${n > 1 ? 's' : ''}`]), y, 'Length')}<button class="btn pri" data-a="sign" data-v="${id}" data-f="${fee}">Offer contract</button>`; },
  neg(oid) { const o = G.offers.find(x => x.i == oid), p = G.P[o.p]; return `<h2>Negotiate for ${esc(p.n)}</h2><p class="mut" style="margin:8px 0 12px">${esc(G.C[o.c].n)} offer ${money(o.f)}. If you ask for too much they may walk away.</p><label class="fld"><span>Your price in euros</span><input type="number" inputmode="numeric" id="ask" value="${Math.round(o.f * 1.2 / 100) * 100}"></label><button class="btn pri" data-a="doneg" data-o="${oid}">Send</button>`; },
  clubinfo(id) { const c = G.C[id], s = W.squad(G, id).slice().sort(sortPos); return `<div style="margin-bottom:10px">${bar(c, 'w big')}</div><p class="sm mut" style="margin-bottom:10px">${esc(c.st)}, ${c.cap.toLocaleString('en')} seats${c.mgr ? `. Coach: ${esc(c.mgr)}` : ''}</p><section class="pan">${s.map(p => plRow(p, `<span class="sm num mut">${money(value(p, G.y))}</span>${ovr(p)}`)).join('')}</section>`; },
  fx(id) { const f = G.F.find(x => x.i == id); return `<p class="sm mut">${W.compName(f.k)}, ${W.roundName(f)}, ${fmtDate(f.d)}</p><div style="margin:10px -14px">${scoreHd(f, f.s || ['', ''], f.s ? (f.p ? `pens ${f.p[0]}–${f.p[1]}` : 'Full-time') : 'Not played')}</div>${(f.g || []).map(g => `<div class="kv"><span>${g[0]} ${esc(g[2])}${HOW[g[3]] || ''}</span>${bar(G.C[g[1] ? f.a : f.h], '', short(g[1] ? f.a : f.h))}</div>`).join('')}<div class="btns"><button class="btn" data-a="clubinfo" data-v="${f.h}">${esc(G.C[f.h].n)} squad</button><button class="btn" data-a="clubinfo" data-v="${f.a}">${esc(G.C[f.a].n)} squad</button></div>`; },
  settings() {
    const row = ([k, t, c]) => `<div class="op"><p>${t}</p>${seg('o.' + k, c, opt(k))}</div>${k === 'vw' ? '<p class="sm mut op">Each part of a match has its own speed. In Highlights, the text between the clips has the commentary speed.</p>' : ''}`;
    return `<h2>Settings</h2><p class="sm mut" style="margin:6px 0 12px">They count for all careers on this phone.</p>${SETTINGS.map(([t, l]) => `<section class="pan"><h3>${t}</h3>${l.map(row).join('')}</section>`).join('')}${G && G.me && !live ? `<section class="pan"><h3>Career</h3><div class="btns" style="margin-top:0"><button class="btn" data-a="save">Save now</button><button class="btn" data-a="backup" data-v="${slot}">Back up to a file</button></div></section>` : ''}<button class="btn" data-a="about">About the game</button>`;
  },
  about() { return `<h2>About the game</h2><p style="margin:8px 0 18px">Clubs, squads and fixtures from hoqueipatins.pt, birth dates partly from Wikidata. Ratings, wages and most ages are the game's own estimates. Not connected with any club or federation.</p><h3>Font licence</h3><p class="mut" style="margin:6px 0 14px">The texts in this game use the free Barlow font. Its licence, in English:</p><p class="sm" translate="no" style="white-space:pre-line;overflow-wrap:anywhere">${document.getElementById('ofl').innerHTML}</p>`; },
  confirm(t, b, act, v, label, extra = '') { return `<h2>${t}</h2><p class="mut" style="margin:8px 0 14px">${b}</p><button class="btn dng" data-a="${act}" data-v="${v}" ${extra}>${label}</button>`; },
  team(why) { // in-match changes
    const m = live.m, t = live.t, T = m.T[t], tac = T.tac, u = m.all(t).find(x => x.p.i === live.sw), on = u && u.k >= 0;
    const ttl = why === 'half' ? 'Half-time' : why === 'extra' ? 'Extra time' : 'Paused', short = T.short.length;
    const nrg = x => `<span style="width:44px">${meter(x.e)}</span>`, tags = x => (x.out ? '<span class="tag bad">Sent off</span>' : x.inj ? '<span class="tag bad">Injured</span>' : x.box > m.sec ? `<span class="tag blue">${left(x.box - m.sec)}</span>` : '') + (x.bc ? ` <span class="tag blue">${x.bc} blue</span>` : '');
    return `<h2>${ttl}: ${esc(m.T[0].name)} ${live.show.seen.score.join('–')} ${esc(m.T[1].name)}</h2><p class="mut sm" style="margin:6px 0 10px">${u ? (on ? `Tap a bench player to replace ${esc(u.p.n)}, or another skater to swap positions.` : `Tap the player ${esc(u.p.n)} should replace.`) : 'Drag a bench player onto the rink, or tap one player and then the other. You can substitute as often as you like.'}${short ? ' You are a man short.' : ''}</p>
${why === 'half' && !live.talked ? `<section class="pan"><h3>Team talk</h3><div class="btns" style="margin-top:0"><button class="btn" data-a="talk" data-v="0">Praise</button><button class="btn" data-a="talk" data-v="1">Encourage</button><button class="btn" data-a="talk" data-v="2">Demand more</button></div></section>` : live.talked && why === 'half' ? `<p class="tag good" style="display:block;padding:8px;margin-bottom:10px;white-space:normal">${live.talked}</p>` : ''}
<div class="fh" style="margin:0 0 10px">${bar(G.C[t ? live.f.h : live.f.a])}<p class="sm">${planHtml(m.T[1 - t])}</p></div><h3 class="sm" style="margin-bottom:6px">Formation</h3><div class="seg">${Object.keys(FORMS).map(f => `<button data-a="mform" data-v="${f}" class="${f === tac.form ? 'on' : ''}" aria-pressed="${f === tac.form}">${f}</button>`).join('')}</div>
${rinkHtml(FORMS[tac.form].map(([k], i) => { const x = T.L.find(z => z.k === i); return { p: x && x.p, u: x, k: i === 0 && T.pull ? 'FW' : k }; }), live.sw, 'msel', tac.form, 'low', m.captain(t))}
<section class="pan"><div class="row"><h3 class="grow">Bench</h3><span class="sm mut">Energy, ability</span></div><p class="sm mut">Hold a player, then drag them onto the rink.</p>${T.B.slice().sort((a, b) => m.fit(b) - m.fit(a) || sortPos(a.p, b.p)).map(x => `<button class="pl ${live.sw === x.p.i ? 'sel' : ''}" data-a="msel" data-v="${x.p.i}" ${m.fit(x) ? '' : 'disabled style="opacity:.6"'}>${pos(x.p.p)}${nr(T.nos[x.p.i])}<span class="grow nm">${esc(x.p.n)} ${x.p.i === m.captain(t) ? armb() : ''} ${tags(x)}</span>${nrg(x)}${ov(on ? x.p.o * fam(x.p.p, m.slot(t, u)[0]) : x.p.o)}</button>`).join('')}</section>
<div class="two">${sel('m.ment', MENT.map((x, i) => [i, x]), tac.ment, 'Mentality')}${sel('m.press', PRESS.map((x, i) => [i, x]), tac.press, 'Defence')}${sel('m.style', STYLE.map((x, i) => [i, x]), tac.style, 'Style of play')}${sel('m.rot', ROT.map((x, i) => [i, x]), tac.rot, 'Substitutions')}</div>
<div class="btns" style="margin:0 0 12px"><button class="btn" data-a="mpull" ${T.pull || m.canPull() ? '' : 'disabled'}>${T.pull ? 'Bring the goalkeeper back' : m.canPull() ? 'Goalkeeper off, extra skater' : 'Extra skater: last 5 minutes only'}</button>${why === 'stop' && m.half < 3 ? `<button class="btn" data-a="mtime" ${T.to ? '' : 'disabled'}>Time-out (${T.to} left)</button>` : ''}</div><button class="btn" style="margin:0 0 12px" data-a="settings">Settings</button><div class="mres">${m.moved(t, live.was) ? '<button class="btn" data-a="mundo">Undo subs</button>' : ''}<button class="btn pri" data-a="mresume">${why === 'half' ? 'Start second half' : 'Resume match'}</button></div>`;
  },
};

/** The team shown on the tactics screen. */
const team = () => G.C[W.myTeams(G).includes(ui.tm) ? ui.tm : G.me];
const MAXAGE = { a: 99, b: 23, j: 19 };
const TEAM = { a: 'First team', b: 'B team', j: 'U19' };
const MONTH = { Jan: 'January', Feb: 'February', Mar: 'March', Apr: 'April', May: 'May', Jun: 'June', Jul: 'July', Aug: 'August', Sep: 'September', Oct: 'October', Nov: 'November', Dec: 'December' };
/** A league with its super cup, cup and play-offs. */
const withCups = lg => [lg, ...['p', 'c', 's', 'o'].map(x => `${lg}.${x}`)].filter(k => W.LG[k] || G.cups[k]);
/** The competitions of the manager's own teams, the first team's before the others. */
function ownComps() {
  const inIt = (k, id) => (G.C[id].top && G.C[id].lg === k) || G.F.some(f => f.k === k && (f.h === id || f.a === id)) || (G.cups[k] && ((G.cups[k].in || []).includes(id) || (G.cups[k].bye || []).includes(id)));
  const my = W.me(G).lg, all = [...LGS.flatMap(withCups), ...Object.keys(W.EU), 'u19'], out = [my, my + '.p', W.cupOf(G)].filter(k => W.LG[k] || G.cups[k]);
  for (const [, id] of W.clubTeams(G)) out.push(...all.filter(k => inIt(k, id)));
  return [...new Set(out)];
}
/** How a competition stands, in a few words: our place in it, otherwise the leader or the round being played. */
function compState(k) {
  const c = G.cups[k], fs = G.F.filter(f => f.k === k).sort((a, b) => a.d - b.d), nx = fs.find(f => !f.s); if (c && c.win) return G.C[c.win] ? `Winners: ${esc(G.C[c.win].n)}` : 'Finished';
  if (!fs.length) return /\.[po]$/.test(k) ? 'Starts after the league' : 'Not drawn yet';
  if (c && (k !== 'cl' || c.r)) return nx ? `${nx.t}, ${fmtDay(nx.d)}` : 'Finished';
  const own = W.clubTeams(G).find(x => G.C[x[1]].lg === k), t = W.table(G, k, own ? W.groupOf(G, own[1]) : k === 'pt2' ? 'N' : 0), i = t.findIndex(r => isMe(r.id)), r = t[Math.max(i, 0)]; if (!t.some(x => x.p)) return `Starts ${fmtDay(fs[0].d)}`;
  return i < 0 ? (k === 'pt2' ? 'Two zones' : `Leaders: ${esc(G.C[r.id].n)}, ${r.pts} pts`) : `${r.id === G.me ? '' : `${esc(G.C[r.id].n)}: `}${nth(i + 1)}, ${r.pts} pts`;
}
/** Every competition, the manager's own first, then the country's, the European ones and the other countries. */
function compIndex(own) {
  const done = new Set(own), my = W.LG[W.me(G).lg].c, land = c => LGS.filter(k => W.LG[k].c === c).flatMap(withCups);
  const block = (t, ks, pin) => { const l = ks.filter(k => pin || !done.has(k)); return l.length ? `<section class="pan${pin ? ' pin' : ''}"><h3>${t}</h3>${l.map(k => `<button class="pl" data-a="cp" data-v="${k}"><span class="grow"><span class="nm" style="display:block">${W.compName(k)}</span><span class="sm mut">${compState(k)}</span></span><span class="mut" aria-hidden="true">›</span></button>`).join('')}</section>` : ''; };
  return `<h2 style="margin-bottom:10px">Competitions</h2>${block('Your competitions', own, true)}${block(my, [...land(my), 'u19'])}${block('European competitions', Object.keys(W.EU))}${[...new Set(LGS.map(k => W.LG[k].c))].filter(c => c !== my).map(c => block(c, land(c))).join('')}`;
}
let flush = () => {}; // puts new texts in the chosen language
/** League position, last result and next match of one of the club's teams. */
function teamPanel(id, k) {
  const c = G.C[id], t = W.table(G, c.lg, W.groupOf(G, id)), i = t.findIndex(r => r.id === id), fs = G.F.filter(x => x.h === id || x.a === id).sort((x, y) => x.d - y.d), f = fs.find(x => !x.s), l = fs.filter(x => x.s).pop(), vs = x => `${esc(G.C[x.h === id ? x.a : x.h].n)} (${x.h === id ? 'home' : 'away'})`;
  return `<section class="pan"><h3>${esc(c.n)}</h3><div class="kv"><span>${W.LG[c.lg].n}</span><b>${i < 0 ? 'Not in a league this season' : t[i].p ? `Position ${i + 1}, ${t[i].pts} pts` : 'Not started'}</b></div>${l ? `<div class="kv"><span>Last match</span><b>${l.s[l.h === id ? 0 : 1]}–${l.s[l.h === id ? 1 : 0]} ${vs(l)}</b></div>` : ''}${f ? `<div class="kv"><span>Next match</span><b>${vs(f)}, ${fmtDay(f.d)}</b></div>` : ''}<div class="kv"><span>Run by</span><b>${G.ctl[k] ? 'You' : 'Your assistant'}</b></div></section>`;
}
const dutyRow = ([k, id]) => `<section class="pan"><h3>${esc(G.C[id].n)}</h3><p class="sm mut" style="margin-bottom:8px">${{ a: 'The team that decides whether you keep your job.', b: `${G.C[id].top ? `Plays in the ${W.LG[G.C[id].lg].n}` : 'In no league this season'}. For players up to 23.`, j: 'Plays in the U19 League. For players up to 19.' }[k]}</p><div class="seg" style="margin:0">${[[1, 'I run it'], [0, 'Assistant runs it']].map(([v, t]) => `<button data-a="duty" data-v="${k}${v}" class="${!!G.ctl[k] === !!v ? 'on' : ''}" aria-pressed="${!!G.ctl[k] === !!v}">${t}</button>`).join('')}</div></section>`;
function cupScorers(k) { const l = Object.entries(G.cups[k].sc || {}).sort((a, b) => b[1] - a[1]).slice(0, 20); return `<section class="pan"><h3>Goals in the ${W.compName(k)}</h3>${l.map(([x, n]) => { const [a, id] = x.split('|'); return `<div class="kv"><span><b>${esc(a)}</b><br><span class="sm mut">${G.C[id] ? esc(G.C[id].n) : ''}</span></span><b class="num">${n}</b></div>`; }).join('') || '<p class="mut">No goals yet.</p>'}</section>`; }

const left = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
// ---------------------------------------------------------------- render
const themeTeam = () => { if (scr === 'tactics') return team(); const f = scr === 'match' && live ? live.f : scr === 'full' && ui.ft ? ui.ft.f : scr === 'prematch' ? W.myMatch(G) : null; return G.C[(f && W.mySide(G, f)) || G.me]; };
function theme() { const c = G && (scr === 'pick' ? G.C[ui.pick || 'POR'] : G.me && themeTeam()) || { col: ['#0a4fb4', '#ffffff'] }; const a = c.col[0], light = contrast(a, '#0e1417') > 14; const bg = light ? c.col[1] === '#ffffff' ? a : a : a; document.documentElement.style.setProperty('--club', bg); document.documentElement.style.setProperty('--on', ink(bg)); }
/** The phone must not dim or lock while a match is playing; paused or elsewhere it may. */
let lit = false;
const awake = on => { if (on !== lit) { lit = on; if (window.AndroidScreen) AndroidScreen.awake(on); } };
function render(keep) {
  awake(scr === 'match' && !sheet && opt('lit') === 'on');
  const say = keep && $('.toast'); // a message stays when the same screen is drawn again
  const mn = $('main'), y = keep && mn ? mn.scrollTop : 0, shY = keep && $('.sheet') ? $('.sheet').scrollTop : 0; theme();
  app.innerHTML = S[scr]() + (sheet ? `<div class="ov2" data-a="${sheet.lock ? '' : 'close'}"><div class="sheet" role="dialog" aria-modal="true" data-a="none">${sheet.h()}${sheet.lock ? '' : '<button class="btn" data-a="close" style="margin-top:10px">Close</button>'}</div></div>` : '');
  if (y) $('main').scrollTop = y; if (shY && $('.sheet')) $('.sheet').scrollTop = shY;
  if (say) app.append(say); flush(); if (scr === 'match') mountMatch(); else if (!keep && scr === 'cal' && $('.nxt')) $('.nxt').scrollIntoView({ block: 'center' });
  for (const e of app.querySelectorAll('.seg .on')) { const b = e.parentNode; if (b.scrollWidth > b.clientWidth) b.scrollLeft = e.offsetLeft - b.offsetLeft - 40; }
}
const go = (s, x) => { scr = s; sheet = null; if (x) Object.assign(ui, x); render(); };
const open = (h, lock) => { sheet = { h, lock }; render(true); };
/** Opens a page on top of the one that is open; closing it leads back there. */
const over = h => { const b = sheet, y = b ? $('.sheet').scrollTop : 0; open(h); if (b) { b.y = y; sheet.back = b; $('.sheet').scrollTop = 0; } };
/** Puts the settings to work, also in the match under way. */
function apply() {
  document.documentElement.classList.toggle('big', opt('tx') === 'l');
  if (live) { live.sp = null; live.view.names = opt('nm'); live.view.big = opt('ns') === 'l'; live.show.near = opt('cam') === 'ball'; live.show.through = opt('ht') === 'go'; live.show.aim(); }
}
function toast(t) { clearTimeout(toastT); const o = $('.toast'); if (o) o.remove(); const d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = t; app.append(d); toastT = setTimeout(() => d.remove(), 2600); }
function busy(t) { let b = $('.busy'); if (!t) { if (b) b.remove(); return; } if (!b) { b = document.createElement('div'); b.className = 'busy'; app.append(b); } b.textContent = t; }
const doSave = () => { const ok = save(G, slot); cards = null; pref('slot', slot); if (!ok) setTimeout(() => toast('Could not save: storage is full')); return ok; }; // the message waits for the next screen to be drawn

// ---------------------------------------------------------------- time
let working = false, toastLater = '';
async function simDay(skip) { let n = 0; const out = []; for (const f of W.todays(G)) { if (f === skip || W.mySide(G, f)) continue; out.push({ f, m: W.simOne(G, f) }); if (++n % 3 === 0) await tick(); } return out; }
async function advance(oneDay) {
  if (working) return; working = true; busy('Playing on…');
  try {
    for (let i = 0; i < 120; i++) {
      const f = W.myMatch(G); if (f) { ui.tm = W.mySide(G, f); ui.out = W.ready(G, ui.tm); working = false; doSave(); return go('prematch'); }
      const top = G.inbox[0] && G.inbox[0].i, dele = W.todays(G).find(x => x.h === G.me || x.a === G.me); // an assistant's first-team match
      for (const { f, m } of await simDay()) W.commit(G, f, m);
      W.endOfDay(G);
      if (W.seasonOver(G)) { working = false; doSave(); return go('review'); }
      W.nextDay(G); const offer = M.marketDay(G);
      busy(fmtDay(G.d)); await tick();
      if (fired()) return;
      const fresh = G.inbox.filter(n => n.i > (top || 0)); if (dele) toastLater = `${G.C[dele.h].n} ${dele.s.join('–')} ${G.C[dele.a].n}`; if (oneDay || offer || dele || fresh.some(n => n.k === 'bad')) { if (offer) ui.mk = 'offers'; break; }
    }
    working = false; doSave(); go('home');
    if (toastLater) { toast(toastLater); toastLater = ''; }
    if (G.inbox[0] && G.inbox[0].k === 'offer' && G.inbox[0].d === G.d) toast(G.inbox[0].t);
  } finally { working = false; busy(''); }
}
function fired() {
  if (G.conf >= 8 || G.rec[0] + G.rec[1] + G.rec[2] < 6) return false;
  G.jobs = W.jobOffers(G, G.me); ui.why = 'board'; working = false; doSave(); go('jobs'); return true;
}

// ---------------------------------------------------------------- live match
async function startMatch(quick) {
  const f = W.myMatch(G); if (!f || working) return; working = true; busy('Teams are coming out…'); await tick();
  const res = await simDay(f), m = W.makeMatch(G, f); working = false;
  if (quick) { m.T.forEach(T => { if (T.tac.rot === 3) T.ai = true; }); m.run(); return endMatch(f, m, res); }
  const L = live = { f, m, res, t: f.a === W.mySide(G, f) ? 1 : 0, sp: null, tab: 'com', sw: 0, talked: '', log: [] };
  L.view = new MatchView(m, kits(G.C[f.h], G.C[f.a]));
  L.show = new Show(m, opt('vw'), L.view, {
    line(l, sec) { L.log.push({ ...l, m: l.e ? l.e.m : `${Math.floor(sec / 60) + 1}'` }); L.dirty = 1; },
    goal(e) { const o = $('#gl'); if (!o) return; o.innerHTML = `Goal!<small>${esc(e.g.n)} ${e.g.m}${HOW[e.g.how] || ''}</small>`; o.style.setProperty('--a', G.C[e.t ? f.a : f.h].col[0]); o.classList.add('on'); clearTimeout(L.gt); L.gt = setTimeout(() => o.classList.remove('on'), 3000 / speed(L) + 500); },
  });
  apply();
  L.log.push({ m: "1'", k: 'info', t: -1, txt: `The match begins at ${f.n ? 'a neutral arena' : G.C[f.h].st}` }); go('match');
}
function endMatch(f, m, res) {
  live = null; for (const x of res) W.commit(G, x.f, x.m); W.commit(G, f, m); if (!W.myMatch(G)) W.endOfDay(G); ui.ft = { f, m, res }; ui.fw = 'sum'; doSave(); go('full');
}
function mountMatch() {
  const L = live; if (!L) return; L.view.attach($('#cv')); L.hd = L.bd = L.who = ''; L.n = -1; L.dirty = 1; paint();
  if (!L.raf) { let last = performance.now(); const loop = now => { if (live !== L) return; L.raf = requestAnimationFrame(loop); const dt = Math.min(now - last, 100); last = now; frame(L, dt / 1000); }; L.raf = requestAnimationFrame(loop); }
}
const evMin = s => { const [a, b] = s.replace("'", '').split('+'); return +a + (b ? +b / 100 : 0); };
const own = l => l.k === 'say' || l.k === 'tense'; // the commentator's lines are written in the language itself
const PACE = { '2d': 1.5, key: 1, txt: 1 };
/** The speed of what is on now. The three are read once, and again after a change of the settings. */
const speed = L => { L.sp ||= { spt: +opt('spt'), spk: +opt('spk'), spf: +opt('spf') }; return L.sp[speedOf(L.show)]; };
function frame(L, dt) {
  const s = L.show; if (!sheet && !document.hidden) {
    const stop = s.tick(dt * speed(L) * PACE[s.mode]); paint();
    if (stop === 'done') { cancelAnimationFrame(L.raf); clearTimeout(L.gt); return endMatch(L.f, L.m, L.res); }
    if (stop) return stopMatch(stop);
  }
  if (s.rink) L.view.draw();
}
/** Stop for the manager: at half-time, before extra time, or because they asked. */
function stopMatch(why) { const L = live; L.show.hold(); L.sw = 0; L.why = why; L.was = L.m.lineup(L.t); if (why === 'half') L.talked = ''; open(() => SH.team(why), true); }
/** Team fouls, players short and a pulled goalkeeper, under the score. */
function hud(m) { // m: a saved moment
  const S = t => { const T = m.T[t], s = T.short[0], n = T.fouls, nx = n < 10 ? 10 : 5 * Math.floor(n / 5 + 1), warn = nx - n === 1; return `<span class="${warn ? 'warn' : ''}">Fouls <b>${n}</b></span>${s ? `<span class="tag blue">Man short ${left(Math.max(0, s.end - m.sec))}</span>` : ''}${T.pull ? '<span class="tag warn">No goalkeeper</span>' : ''}`; };
  return `<div class="hud num"><div>${S(0)}</div><div>${S(1)}</div></div>`;
}
const MARK = { goal: 'Goals', red: 'Red card', blue: 'Blue card', yellow: 'Warning', inj: 'Injured' };
/** Who has scored, been carded or got hurt, each team on its own side. It reads the report, so it never runs ahead of the match. */
function whoHtml(L) {
  const side = t => {
    const by = new Map(); for (const { e } of L.log) { if (!e || e.t !== t || !MARK[e.k]) continue; const i = e.g ? e.g.i : e.u, key = e.k + i; if (!by.has(key)) by.set(key, { k: e.k, i, ms: [] }); by.get(key).ms.push(e.m); }
    const l = [...by.values()], one = x => { const u = L.m.all(t).find(u => u.p.i === x.i); return `<span><i class="mk ${x.k}" role="img" aria-label="${MARK[x.k]}"></i><b translate="no">${esc(u ? L.m.nm(u) : G.P[x.i].n)}</b> ${x.ms.join(' ')}</span>`; };
    return `<div style="border-color:${G.C[t ? L.f.a : L.f.h].col[0]}">${[l.filter(x => x.k === 'goal'), l.filter(x => x.k !== 'goal')].filter(g => g.length).map(g => `<p>${g.map(one).join('')}</p>`).join('')}</div>`;
  };
  return side(0) + side(1);
}
/** How a team is set up, in a few words. */
const planHtml = T => [FORMN[T.tac.form], MENT[T.tac.ment], PRESS[T.tac.press]].map(x => `<span>${x}</span>`).join(' · ');
const ROW = { GK: 94, DF: 81, MF: 68.5, FW: 56 }; // evenly spread, so that nobody covers a name
/** The score of another match at the minute being shown. */
const scoreAt = (m, mi) => { const g = m.goals.filter(z => Math.floor(evMin(z.m)) <= mi + 1); return [g.filter(z => !z.t).length, g.filter(z => z.t).length, g[g.length - 1]]; };
/** The table as it stands this minute, and how many places everybody has moved since the match began. */
function liveTable(m, L, mi) {
  const k = L.f.k, q = W.groupOf(G, L.f.h), now = new Map(L.res.map(({ f, m: o }) => [f, scoreAt(o, mi)])); now.set(L.f, m.score);
  const t = W.table(G, k, q, 99, now), old = W.table(G, k, q), was = new Map(old.map((r, i) => [r.id, i])), lg = W.LG[k], cut = k === 'it' ? t.length - 1 : lg && lg.down ? t.length - lg.down : -1, eur = (LINES[k] || { g: [] }).g, start = !old.some(r => r.p);
  return `<section class="pan"><table><tr><th></th><th></th><th class="l">Club</th><th>P</th><th>GD</th><th>Pts</th></tr>${t.map((r, i) => { const d = start ? 0 : was.get(r.id) - i, gd = r.gf - r.ga; return `<tr class="${isMe(r.id) ? 'me ' : ''}${i === cut ? 'cut' : ''}${i && eur.includes(i) ? 'eur' : ''}"><td class="mut">${i + 1}</td><td class="mv ${d > 0 ? 'good' : 'bad'}">${d ? `${d > 0 ? '▲' : '▼'}${Math.abs(d)}` : ''}</td><td class="l fx">${bar(G.C[r.id], 'w')}</td><td>${r.p}</td><td>${gd > 0 ? '+' : ''}${gd}</td><td><b>${r.pts}</b></td></tr>`; }).join('')}</table></section>`;
}
/** Both teams in their formations on one rink, the manager's own at the bottom. An empty ring is somebody sitting out a suspension. */
function facingHtml(m, L) {
  const cols = kits(G.C[L.f.h], G.C[L.f.a]), side = t => {
    const T = m.T[t], on = new Map(T.units.filter(x => x[1].k >= 0).map(([o, u]) => [u.k, [o, u]]));
    return FORMS[T.tac.form].map(([ps, , y], k, F) => {
      const z = on.get(k), pull = k === 0 && T.pull; if (pull) y = F[4][2] === .5 ? .16 : .5; let X = 50 + (y - .5) * 84, Y = ROW[pull ? 'FW' : ps]; if (t !== L.t) { X = 100 - X; Y = 100 - Y; }
      if (!z) return `<div class="fc no" style="left:${X}%;top:${Y}%"><b></b></div>`;
      const c = k === 0 && !pull ? (t ? '#e8792b' : '#f7d038') : cols[t]; return `<div class="fc" style="left:${X}%;top:${Y}%"><b class="num" style="background:${c};color:${ink(c)}">${z[1].r.toFixed(1)}</b><em translate="no">${esc(L.m.nm(z[0]))}</em>${meter(z[1].e)}</div>`;
    }).join('');
  }, head = t => `<div class="fh">${bar(G.C[t ? L.f.a : L.f.h])}<p class="sm">${planHtml(m.T[t])}</p></div>`;
  return `<section class="pan">${head(1 - L.t)}<div class="face">${side(1 - L.t)}${side(L.t)}</div>${head(L.t)}</section>`;
}
/** Both teams as they stand at the moment shown, the manager's own first: who is on the rink, how tired and how good. */
function playersHtml(m, L) {
  const cap = L.m.T.map((T, t) => wearer(T.cp, m.T[t].units.map(x => x[1])));
  const row = T => ([, u]) => { const tag = u.out ? '<span class="tag bad">Sent off</span>' : u.inj ? '<span class="tag bad">Injured</span>' : u.box > m.sec ? `<span class="tag blue">${left(u.box - m.sec)}</span>` : ''; return `<div class="pl${u.k < 0 ? ' off' : ''}">${pos(u.p.p)}${nr(T.nos[u.p.i])}<span class="grow nm">${esc(u.p.n)}${cap.includes(u.p.i) ? ' ' + armb() : ''} ${tag}</span>${meter(u.e)}<span class="num r sm" style="width:36px">${Math.round(u.e)}%</span><b class="num r ${u.r >= 7.3 ? 'good' : u.r < 6 ? 'bad' : ''}" style="width:30px">${u.r.toFixed(1)}</b></div>`; };
  return facingHtml(m, L) + [L.t, 1 - L.t].map(t => { const us = m.T[t].units, on = us.filter(x => x[1].k >= 0).sort((a, b) => a[1].k - b[1].k), off = us.filter(x => x[1].k < 0).sort((a, b) => sortPos(a[1].p, b[1].p)); return `<section class="pan"><div class="row"><h3 class="grow">${esc(m.T[t].name)}</h3><span class="sm mut">Energy, rating</span></div>${on.map(row(L.m.T[t])).join('')}<h3 class="sm mut" style="margin:12px 0 4px">Bench</h3>${off.map(row(L.m.T[t])).join('')}</section>`; }).join('');
}
function paint() {
  const L = live; if (!L || !$('#mhd')) return; const s = L.show, m = s.seen, hd = scoreHd(L.f, m.score, `${m.half > 2 ? 'ET ' : ''}${m.clock}`) + hud(m); if (hd !== L.hd) $('#mhd').innerHTML = L.hd = hd;
  const now = String(speed(L)); for (const b of $('.mft .seg').children) { const on = b.dataset.v === now; if (b.classList.contains('on') !== on) { b.classList.toggle('on', on); b.setAttribute('aria-selected', on); } } // the lit button follows from text to clip and back
  const w = $('#cvw'), txt = !s.rink, col = t => (t >= 0 ? G.C[t ? L.f.a : L.f.h].col[0] : 'transparent'); w.classList.toggle('txt', txt); if (w.classList.contains('only') !== (s.mode === 'txt')) { w.classList.toggle('only', s.mode === 'txt'); L.view.bg = null; }
  if (txt) { const l = L.log[L.log.length - 1], bd = $('#bd'); if (l && l !== L.bd) { L.bd = l; bd.className = 'bd ' + l.k; bd.style.setProperty('--a', col(l.t)); const q = bd.firstChild; q.setAttribute('translate', own(l) ? 'no' : 'yes'); q.textContent = l.txt; q.style.animation = 'none'; void q.offsetWidth; q.style.animation = ''; } $('.zn i').style.left = `${(turned(m.half) ? 1 - s.ball[0] : s.ball[0]) * 100}%`; }
  if (!L.who || L.whoN !== L.log.length) { L.whoN = L.log.length; const h = whoHtml(L); if (h !== L.who) $('#who').innerHTML = L.who = h; }
  const b = $('#mb');
  if (L.tab === 'com') { if (L.dirty || L.n !== s.mode) { L.dirty = 0; L.n = s.mode; b.innerHTML = L.log.filter(e => s.mode !== '2d' || e.e || e.t < 0).slice(-60).reverse().map(e => `<div class="ev ${e.k}"><b>${e.m}</b><i style="background:${col(e.t)}"></i><span${own(e) ? ' translate="no"' : ''}>${esc(e.txt)}${e.k === 'goal' ? ` (${e.e.s[0]}–${e.e.s[1]})` : ''}</span></div>`).join(''); } }
  else if (L.tab === 'pl') { const n = `pl${Math.floor(m.sec / 5)}.${L.log.length}.${m.T.map(T => T.units.map(([, u]) => u.p.i + ':' + u.k) + planHtml(T)).join()}`; if (L.n !== n) { L.n = n; b.innerHTML = playersHtml(m, L); } }
  else { const mi = Math.floor(m.sec / 60); const lge = W.LG[L.f.k] || (L.f.k === 'cl' && !L.f.t), tb = lge && L.tab === 'ls' && pref('lt') === 'tb', n = `${mi}${L.tab}${tb}${m.score}`; if (L.n === n) return; L.n = n;
    b.innerHTML = L.tab === 'st' ? statsHtml(m, L.f) : (lge ? seg('lt', [['rs', 'Results'], ['tb', 'Table']], tb ? 'tb' : 'rs') : '') + (tb ? liveTable(m, L, mi) : L.res.filter(x => x.f.k === L.f.k).map(({ f, m: o }) => { const s = scoreAt(o, mi), l = s[2], by = t => (l && l.t === t ? `<span class="sm mut" style="display:block">${l.m} ${esc(l.n)}</span>` : ''); return `<div class="pl" style="align-items:flex-start"><span class="grow r">${bar(G.C[f.h])}${by(0)}</span><b class="num c" style="min-width:44px;font:700 calc(19px*var(--t)) var(--disp)">${s[0]}–${s[1]}</b><span class="grow">${bar(G.C[f.a])}${by(1)}</span></div>`; }).join('') || '<p class="mut">No other matches in this competition today.</p>'); }
}
function talk(k) {
  const m = live.m, T = m.T[live.t], d = m.score[live.t] - m.score[1 - live.t], good = k === 0 ? d > 0 : k === 1 ? d <= 0 : d < 0 || (d === 0 && G.C[live.t ? live.f.h : live.f.a].rep < G.C[live.t ? live.f.a : live.f.h].rep);
  const x = good ? .8 + Math.random() * 1.6 : -1.4 + Math.random() * 1.6; T.talk = x + (m.captain(live.t) === T.cp[0] ? .3 * W.steady(G, T.id) : 0); // it lands a little better with the captain there
  live.talked = x > 1.2 ? 'The players are fired up.' : x > .2 ? 'The players respond well.' : x > -.5 ? 'The talk has little effect.' : 'The players look flat after that.';
}

// ---------------------------------------------------------------- actions
/** Go to a career. Nothing chosen on the screens of another one counts here. */
function play(g, n) { G = g; slot = n; ui = {}; live = null; sheet = null; toastLater = ''; W.dirty(); }
const leave = () => { G = null; live = null; go('title'); window.onBackup(); };
/** A backup file was written or chosen. The app may have been closed and opened again while the player was choosing. */
window.onBackup = () => {
  const what = outcome(); if (what) toast({ saved: 'Backup saved', failed: 'The file could not be saved or read', large: 'This file is too large for a backup' }[what]);
  if (scr !== 'title' || working || !waiting()) return; // a chosen file waits until the title screen is there
  const s = picked(), o = parse(s); if (o.why) return toast(o.why);
  const free = SLOTS.filter(i => !glance(i)), want = +pref('into'), n = free.includes(want) ? want : free[0]; if (!n) return toast('Delete a career first to make room for the backup');
  let g; try { g = W.migrate(o.G); W.dirty(); W.nextMatch(g); W.captains(g, g.me); } catch (e) { return toast('This backup is damaged or incomplete'); }
  const r = R.s; R.s = o.R; const ok = save(g, n); R.s = r; cards = null; sheet = null; render(); toast(ok ? 'Backup opened. Tap Continue to play.' : 'Could not save: storage is full');
};
const A = {
  about() { over(() => SH.about()); }, settings() { over(() => SH.settings()); },
  none() {}, close() { const b = sheet && sheet.back; sheet = b || null; render(true); if (b) $('.sheet').scrollTop = b.y; },
  cont(v) { const g = load(+v); if (!g) { cards[v - 1] = { bad: 1 }; render(); return toast('That save could not be read'); } play(W.migrate(g), +v); pref('slot', v); if (G.jobs) return go('jobs'); go(W.seasonOver(G) ? 'review' : 'home'); },
  new(v) { working = true; app.insertAdjacentHTML('beforeend', '<div class="busy">Building squads…</div>'); setTimeout(() => { working = false; play(W.newGame((Date.now() ^ (Math.random() * 1e9)) | 0), +v); go('pick', { lg: 'pt', pick: 'POR' }); }, 30); },
  slot(v) { const c = cards[v - 1]; open(() => `<div class="car">${whose(c)}</div><p class="sm mut" style="margin:10px 0 12px">A backup is a file with the whole career. Keep it somewhere safe, or open it on another phone.</p><button class="btn pri" data-a="backup" data-v="${v}">Back up to a file</button><button class="btn dng" style="margin-top:10px" data-a="wipe" data-v="${v}">Delete this career</button>`); },
  backup(v) { if (G && !doSave()) return; cards ||= SLOTS.map(glance); const c = cards[v - 1]; if (!G) A.close(); if (!backup(+v, `Hoquei ${(c.n || c.m).replace(/[^\p{L}\p{N} -]/gu, '').trim()} ${tr(fmtDate(c.d))}.json`)) toast('Could not save: storage is full'); },
  wipe(v) { const c = cards[v - 1]; open(() => SH.confirm('Delete this career?', c.bad ? 'It cannot be undone.' : `<span class="car" style="display:block;color:var(--tx);margin-bottom:10px">${whose(c)}</span>It cannot be undone, unless you have a backup.`, 'dowipe', v, 'Delete')); },
  dowipe(v) { const ok = wipe(+v); if (ok && +(pref('slot') ?? 1) === +v) pref('slot', 0); cards = null; go('title'); toast(ok ? 'Career deleted' : 'The career could not be deleted'); },
  restore(v) { pref('into', v); pick(); },
  pickclub(v) { ui.name = $('#mgr').value; ui.pick = v; render(true); },
  start() { const n = ($('#mgr').value || '').trim() || 'Manager'; if (glance(slot)) return leave(); /* never replace a career */ W.takeJob(G, ui.pick || 'POR', n); doSave(); go('duties', { job: 1 }); },
  go(v) { ui.sw = 0; if (v === 'comp') ui.cp = ''; if (v !== 'duties') ui.job = 0; if (v === 'market' && ui.mk === 'offers' && !G.offers.length) ui.mk = 'find'; if (v === 'tactics' && scr !== 'prematch') { const f = pending(); ui.tm = f ? W.mySide(G, f) : W.myTeams(G)[0] || G.me; } go(v); },
  mday() { const f = pending(); if (!f) return go('home'); ui.sw = 0; ui.tm = W.mySide(G, f); ui.out = W.ready(G, ui.tm); doSave(); go('prematch'); },
  mplay() { A.mday(); if (scr === 'prematch' && !ui.out.length) startMatch(false); },
  set(v, e) { const k = e.dataset.k; if (k === 'lt') { pref(k, v); return paint(); } if (['spd', 'vw', 'mt'].includes(k)) { if (k === 'mt') { live.tab = v; live.n = -1; live.dirty = 1; } else if (k === 'spd') { pref(speedOf(live.show), v); live.sp = null; } else { pref(k, v); live.show.setMode(v); } for (const b of e.parentNode.children) { b.classList.toggle('on', b === e); b.setAttribute('aria-selected', b === e); } return paint(); } if (k.startsWith('o.')) { const o = k.slice(2); pref(o, v); if (o === 'lang') { setLang(v); document.documentElement.lang = v; } if (o === 'vw' && live) live.show.setMode(v); apply(); return render(true); } if (k === 'lg') ui.name = $('#mgr').value; if (k === 'cp') ui.rd = 0; ui[k] = v; render(); },
  train(v) { go('train', { tr: v }); },
  cands(v) { open(() => { const x = G.staff[v]; return `<h2>${Z.ROLES[v]}</h2><p class="sm mut" style="margin:6px 0 10px">${x ? `${esc(x.n)} has skill ${x.r}. Replacing them costs a pay-off of ${money(Z.severance(x))}.` : 'Nobody has the job now.'}</p>${G.cand[v].map((p, i) => `<section class="pan"><div class="row"><b class="grow">${esc(p.n)}</b><span class="sm mut num">${money(p.w)}/wk</span><span class="ov ${skCls(p.r)}">${p.r}</span></div><p class="sm mut" style="margin:4px 0 8px">${Z.effect(G, v, p.r)}</p><button class="btn" data-a="hire" data-v="${v}" data-n="${i}">Hire</button></section>`).join('') || '<p class="mut">Nobody else is looking for work this month.</p>'}`; }); },
  hire(v, e) { const n = G.cand[v][+e.dataset.n].n; if (!Z.hire(G, v, +e.dataset.n)) return toast('You cannot afford the pay-off'); sheet = null; doSave(); render(true); toast(`${n} joins your staff`); },
  sack(v) { const x = G.staff[v]; open(() => SH.confirm(`Dismiss ${esc(x.n)}?`, `The pay-off is ${money(Z.severance(x))}. An empty job is worse than a poor employee.`, 'dosack', v, 'Dismiss')); },
  dosack(v) { if (!Z.dismiss(G, v)) return toast('You cannot afford the pay-off'); sheet = null; doSave(); render(true); },
  scout(v) { if (!Z.sendScout(G, { p: +v })) return toast('All scouts are busy'); doSave(); render(true); toast(`Report in ${Z.scoutDays(G)} days`); },
  trip() { if (!Z.sendScout(G, { pos: ui.spos || '', ag: +ui.sag || 0, nt: ui.snt || '', lg: ui.slg || '', max: +ui.smx || 0, pri: +ui.spr || 0, rep: +ui.srp || 0 })) return toast('All scouts are busy'); doSave(); render(true); $('main').scrollTop = 0; toast(`First report in ${Z.scoutDays(G, 'f')} days`); },
  untask(v) { Z.cancelJob(G, +v); doSave(); render(true); toast('Task cancelled'); },
  next() { advance(false); }, day() { advance(true); },
  news(v) { const n = G.inbox.find(x => x.i == v); if (n.k === 'offer') return go('market', { mk: 'offers' }); if (n.k === 'rep') return go('train', { tr: 'rep' }); if (n.k === 'sco') return n.data && G.P[n.data] ? open(() => SH.player(n.data)) : (go('market', { mk: 'scout' }), $('.rep') && $('.rep').scrollIntoView()); if (n.k === 'inj' || n.t.includes('contract')) return go('squad'); },
  nums(v) { open(() => SH.nums(v)); }, player(v) { open(() => SH.player(+v)); }, clubinfo(v) { open(() => SH.clubinfo(v)); }, fx(v) { open(() => SH.fx(v)); },
  cp(v) { go('comp', { cp: v, rd: 0, ct: 'table' }); },
  duty(v) { const k = v[0], on = +v[1]; if (!!G.ctl[k] === !!on) return; G.ctl[k] = on; const id = W.clubTeams(G).find(x => x[0] === k)[1]; if (on && k !== 'a') W.autoPick(G, id); doSave(); render(true); },
  capt(v, e) { const k = +e.dataset.t, old = W.setCaptain(G, +v, k), n = G.P[v].n; doSave(); render(true); toast(k ? `${n} is the vice-captain now` : `${n} is the captain now.${old ? ` ${old.n} is not happy about losing the armband.` : ''}`); },
  tmove(v, e) {
    const p = G.P[v], k = e.dataset.t, to = W.clubTeams(G).find(x => x[0] === k)[1], min = p.c === G.me ? 9 : 8;
    if (W.squad(G, p.c).length <= min) return toast(`${G.C[p.c].n} need at least ${min} players`); if (k === 'a' && W.squad(G, to).length >= 16) return toast('Your squad is full (16 players)');
    const from = p.c; if (p.p === 'GK' && W.squad(G, from).filter(x => x.p === 'GK').length < 2) return toast(`${G.C[from].n} need a goalkeeper`); p.c = to; if (!p.w && k !== 'j') { p.w = wageFor(p); p.x = Math.max(p.x, G.y + 2); } W.dirty(); N.settleNumbers(G); for (const id of [from, to]) if (W.mine(G, id)) W.fixLineup(G, id); doSave(); render(true); toast(`${p.n} joins ${G.C[to].n}`);
  },
  swap(v, e) {
    const c = team(), id = +v; if (!ui.sw) { ui.sw = id; return render(true); } const a = ui.sw; ui.sw = 0; if (a === id) return render(true);
    const loc = i => c.xi.includes(i) ? [c.xi, c.xi.indexOf(i)] : c.bn.includes(i) ? [c.bn, c.bn.indexOf(i)] : null, la = loc(a), lb = loc(id);
    const bad = [a, id].find(i => { const o = i === a ? lb : la; return o && o[0] === c.xi && !available(G.P[i]); }); if (bad) { toast(`${G.P[bad].n} is not available`); return render(true); }
    const no = [[la, id], [lb, a]].find(([o, i]) => o && o[0] === c.xi && (o[1] === 0) !== (G.P[i].p === 'GK') && (o[1] || W.squad(G, c.id).some(p => p.p === 'GK' && available(p)))); if (no) { toast(no[0][1] ? 'A goalkeeper cannot play out' : 'Only a goalkeeper can go in goal'); return render(true); }
    if (la) la[0][la[1]] = id; if (lb) lb[0][lb[1]] = a; if (!la && !lb) toast('Neither player is in the ten'); void e; render(true);
  },
  auto() { W.autoPick(G, team().id); ui.sw = 0; render(true); toast('Best available ten picked'); },
  play() { startMatch(false); }, quick() { startMatch(true); },
  done() { ui.ft = null; if (W.myMatch(G)) { ui.tm = W.mySide(G, W.myMatch(G)); ui.out = W.ready(G, ui.tm); doSave(); return go('prematch'); } if (fired()) return; if (W.seasonOver(G)) return go('review'); const offer = (W.nextDay(G), M.marketDay(G)); doSave(); go('home'); if (offer) toast(G.inbox[0].t); },
  roll() { app.insertAdjacentHTML('beforeend', '<div class="busy">Summer break…</div>'); setTimeout(() => { const from = G.me, r = W.rollover(G); if (r.sacked) { G.jobs = W.jobOffers(G, from); ui.why = r.sacked; doSave(); return go('jobs'); } doSave(); go('home'); }, 30); },
  job(v) { W.takeJob(G, v); doSave(); go('duties', { job: 1 }); },
  bid(v) { open(() => SH.bid(+v)); },
  dobid(v) { const p = G.P[v], amt = Math.round(+$('#amt').value); if (!(amt > 0)) return toast('Enter an amount'); if (amt > W.me(G).bal) return toast('You cannot afford that'); const no = M.willJoin(G, p, G.me); if (no) return open(() => `<h2>${esc(p.n)} says no</h2><p class="mut" style="margin:8px 0">${no}</p>`); const r = M.bid(G, p, amt); if (r.r === 'yes') { ui.yrs = 3; return open(() => SH.terms(+v, amt)); } if (r.r === 'counter') return open(() => SH.bid(+v, `They want ${money(r.a)}.`, r.a)); open(() => `<h2>Offer rejected</h2><p class="mut" style="margin:8px 0">${r.t}</p>${/ended|spare/.test(r.t) ? '' : `<button class="btn" data-a="bid" data-v="${v}">Try again</button>`}`); },
  terms(v) { const no = M.willJoin(G, G.P[v], G.me); if (no) return open(() => `<h2>${esc(G.P[v].n)} says no</h2><p class="mut" style="margin:8px 0">${no}</p>`); ui.yrs = 3; open(() => SH.terms(+v, 0)); },
  renew(v) { ui.yrs = 3; open(() => SH.terms(+v, 0)); },
  sign(v, e) { const p = G.P[v], fee = +e.dataset.f, w = +$('#wage').value, d = M.demand(G, p, G.me), y = +(ui.yrs || 3); if (!(w > 0)) return toast('Enter a wage'); if (w < d * .96) return open(() => SH.terms(+v, fee, `The player turns down ${money(w)} a week and wants ${money(d)}.`)); if (W.own(G, p.c)) { p.w = w; p.x = G.y + y; p.m = Math.min(100, p.m + 8); sheet = null; doSave(); render(true); return toast(`${p.n} signs until July ${p.x}`); } if (W.squad(G, G.me).length >= 16) return toast('Your squad is full (16 players)'); M.move(G, p, G.me, fee, w, y); W.news(G, `${p.n} signs for ${W.me(G).n}`, `${fee ? money(fee) : 'Free transfer'}, contract until July ${p.x}.`, 'win'); sheet = null; doSave(); render(true); toast(`${p.n} is yours`); },
  list(v) { const p = G.P[v]; p.l = p.l ? 0 : 1; if (p.l) p.m = Math.max(20, p.m - 6); render(true); },
  release(v) { open(() => SH.confirm(`Release ${esc(G.P[v].n)}?`, 'The player leaves at once and you pay off half of the remaining contract.', 'dorelease', v, 'Release')); },
  dorelease(v) { if (W.squad(G, G.P[v].c).length <= (G.P[v].c === G.me ? 9 : 8)) return toast('Your squad would be too small'); const n = G.P[v].n; M.release(G, G.P[v]); sheet = null; doSave(); render(true); toast(`${n} has left the club`); },
  off(v, e) { const o = G.offers.find(x => x.i == e.dataset.o); if (v === 'yes' && G.P[o.p].c === G.me && W.squad(G, G.me).length <= 9) return toast('You need at least 9 players'); M.answer(G, o, v); doSave(); render(true); toast(v === 'yes' ? 'Player sold' : 'Offer rejected'); },
  offneg(v, e) { const o = e.dataset.o; open(() => SH.neg(o)); },
  doneg(v, e) { const o = G.offers.find(x => x.i == e.dataset.o), r = M.answer(G, o, 'ask', Math.round(+$('#ask').value)); sheet = null; doSave(); render(true); toast({ agreed: 'They agree to your price. Accept to complete the sale.', walked: 'They have walked away.', final: `Their final offer is ${money(o.f)}.` }[r]); },
  expand(v) { if (M.expand(G, +v)) { doSave(); render(true); toast('Building work has started'); } }, youth() { if (M.upgradeYouth(G)) { doSave(); render(true); toast('Academy upgraded'); } },
  loan() { if (M.takeLoan(G, M.maxLoan(W.me(G)))) { doSave(); render(true); toast('Loan paid into your account'); } },
  save() { if (doSave()) toast('Saved'); }, quit() { if (doSave()) leave(); },
  mpause() { if (live.show.locked) return toast('The shoot-out is under way'); stopMatch('stop'); },
  mskip() { live.show.skip(); paint(); },
  talk(v) { talk(+v); render(true); },
  msel(v) {
    const m = live.m, t = live.t, id = +v, all = m.all(t), a = all.find(u => u.p.i === live.sw), b = all.find(u => u.p.i === id); if (!a || !b || a === b) { live.sw = a === b ? 0 : id; return render(true); }
    const gk = x => x.p.p === 'GK', net = x => x.k === 0 && !m.T[t].pull; live.sw = 0;
    if (a.k >= 0 && b.k >= 0) net(a) || net(b) ? toast('The goalkeeper stays in goal') : m.swap(t, a, b); else if (a.k < 0 && b.k < 0) live.sw = id;
    else { const on = a.k >= 0 ? a : b, off = on === a ? b : a; if (gk(off) !== net(on)) toast(net(on) ? 'Only a goalkeeper can go in goal' : 'A goalkeeper cannot play out'); else m.sub(t, on, off, true); }
    render(true);
  },
  mpull() { const m = live.m, T = m.T[live.t]; m.setPull(live.t, !T.pull); live.sw = 0; render(true); },
  mform(v) { live.m.reform(live.t, v); live.sw = 0; render(true); },
  mundo() { live.m.undo(live.t, live.was); live.sw = 0; render(true); toast('Everyone is back where they were'); },
  mtime() { if (live.m.timeout(live.t)) { render(true); toast('Everyone catches their breath'); } },
  mresume() { sheet = null; if (live.why !== 'stop') live.m.resume(); live.show.release(); render(); },
};
app.addEventListener('click', e => { if (drag.block) { drag.block = 0; return; } const b = e.target.closest('[data-a]'); if (!b || b.disabled || working) return; const f = A[b.dataset.a]; if (f) f(b.dataset.v, b); });
// Drag and drop on the rink of the tactics screens. Shirts move at once; players in a list after a short press, so that the list still scrolls.
const drag = { block: 0, on: null }, DROP = ['swap', 'msel'], LIFT = 26; // the shirt floats this far above a finger
/** The player under the finger: near their shirt on the rink, or anywhere on their line in a list. */
function under(x, y, not) {
  const top = document.elementFromPoint(x, y), rink = top && top.closest('.tp');
  if (rink) return [...rink.querySelectorAll('.sl')].map(n => { const r = n.querySelector('.sh').getBoundingClientRect(); return [Math.hypot(r.x + r.width / 2 - x, r.y + r.height / 2 - y), n]; }).filter(([d, n]) => d < 42 && n !== not && n.dataset.v).sort((a, b) => a[0] - b[0]).map(z => z[1])[0];
  const n = top && top.closest('.pl[data-v]'); return n && n !== not && !n.disabled && DROP.includes(n.dataset.a) ? n : undefined;
}
function dragStart(d) {
  d.go = true; const p = G.P[d.el.dataset.v], g = d.gh = document.createElement('div'); g.className = `sl gh${p.p === 'GK' ? ' gk' : ''}`; g.innerHTML = `<span class="sh num">${Math.round(p.o)}</span><em>${esc(last(p.n))}</em>`;
  app.append(g); d.el.classList.add('from'); if (navigator.vibrate) try { navigator.vibrate(12); } catch (e) { void e; } dragMove(d);
}
function dragMove(d) {
  const r = app.getBoundingClientRect(), y = d.y - (d.touch ? LIFT : 0); d.gh.style.left = d.x - r.left + 'px'; d.gh.style.top = y - r.top + 'px';
  const o = under(d.x, y, d.el); if (o !== d.over) { if (d.over) d.over.classList.remove('to'); if (o) o.classList.add('to'); d.over = o; }
}
function dragEnd(d, drop) {
  clearTimeout(d.t); clearInterval(d.sc); drag.on = null; if (!d.go) return; d.gh.remove(); d.el.classList.remove('from'); if (d.over) d.over.classList.remove('to'); drag.block = 1; setTimeout(() => { drag.block = 0; }, 60); if (!drop || !d.over) return;
  const a = d.el.dataset, b = d.over.dataset; if (a.a === 'msel') { live.sw = +a.v; A.msel(b.v); if (live.sw) { live.sw = 0; render(true); } } else { ui.sw = +a.v; A.swap(b.v, d.over); }
}
app.addEventListener('pointerdown', e => {
  if (drag.on || (e.pointerType === 'mouse' && e.button)) return; const el = e.target.closest('.sl,.pl'), box = el && el.closest('.sheet,main'); if (!box || el.disabled || !el.dataset.v || !DROP.includes(el.dataset.a) || !box.querySelector('.tp')) return;
  const d = drag.on = { el, id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, touch: e.pointerType !== 'mouse', list: !el.classList.contains('sl') };
  if (d.list) d.t = setTimeout(() => { if (drag.on === d) dragStart(d); }, d.touch ? 280 : 120);
  d.sc = setInterval(() => { if (!d.go) return; const r = box.getBoundingClientRect(), v = Math.min(0, (d.y - r.top - 60) / 5) + Math.max(0, (d.y - r.bottom + 46) / 5); if (v) { box.scrollTop += clamp(v, -9, 9); dragMove(d); } }, 16); // near an edge the page moves along
});
window.addEventListener('pointermove', e => {
  const d = drag.on; if (!d || e.pointerId !== d.id) return; d.x = e.clientX; d.y = e.clientY; if (d.go) dragMove(d); else if (Math.hypot(d.x - d.x0, d.y - d.y0) > 9) { if (d.list) dragEnd(d); else dragStart(d); }
});
window.addEventListener('pointerup', e => { if (drag.on && e.pointerId === drag.on.id) dragEnd(drag.on, true); });
window.addEventListener('pointercancel', e => { if (drag.on && e.pointerId === drag.on.id) dragEnd(drag.on); });
document.addEventListener('touchmove', e => { if (drag.on && drag.on.go && e.cancelable) e.preventDefault(); }, { passive: false });
app.addEventListener('contextmenu', e => { if (e.target.closest('.sl,.pl')) e.preventDefault(); });
app.addEventListener('change', e => {
  const k = e.target.dataset.ch; let v = e.target.value; if (!k) { if (e.target.id === 'tk') { W.me(G).tk = +v; ui.tk = undefined; doSave(); render(true); } return; }
  const tq = k.match(/^(focus|inten)\.(.+)$/); if (tq) { G.C[tq[2]][tq[1]] = +v; doSave(); return render(true); }
  const c = G.me && team();
  if (k === 'form') { const ps = c.xi.map(i => G.P[i]).filter(Boolean); c.tac.form = v; const x = bestXI(ps, v); c.xi = x.map((i, n) => i || (ps[n] && ps[n].i) || 0); if (new Set(c.xi).size < ON) c.xi = bestXI(W.squad(G, c.id), v); c.bn = bestBench(W.squad(G, c.id), c.xi); }
  else if (['ment', 'press', 'style', 'rot'].includes(k)) c.tac[k] = +v;
  else if (k.startsWith('m.')) { const q = k.slice(2); live.m.T[live.t].tac[q] = +v; if (q === 'rot') G.C[W.mySide(G, live.f)].tac.rot = +v; }
  else if (k === 'no') { const p = G.P[e.target.dataset.p], q = N.setNumber(G, p, +v); if (q) { doSave(); toast(q === p ? `${p.n} wears number ${v}` : `${p.n} and ${q.n} swap numbers`); } }
  else { ui[k] = v; if (k === 'yrs') return; }
  render(true);
});
app.addEventListener('input', e => { if (e.target.id === 'tk') { const c = W.me(G), o = c.tk; c.tk = +e.target.value; $('#tkv').textContent = '€' + c.tk; $('#tkf').textContent = Math.round(W.fillRate(c, 74) * c.cap).toLocaleString('en'); c.tk = o; } });
window.addEventListener('resize', () => { if (live && scr === 'match') live.view.resize(); });
/** Android back button. Returns true when the game handled it. */
window.onAndroidBack = () => {
  if (working) return true; if (sheet) { if (!sheet.lock) A.close(); return true; }
  if (scr === 'title') return false; if (scr === 'pick') { leave(); return true; }
  if (scr === 'match') { A.mpause(); return true; } if (['full', 'review', 'jobs'].includes(scr) || (scr === 'duties' && ui.job)) return true;
  if (scr === 'home') { doSave(); return false; } if (scr === 'comp' && ui.cp) { A.cp(''); return true; } if (['duties', 'staff', 'train'].includes(scr)) go('club'); else if (scr !== 'prematch' && pending()) A.mday(); else go('home'); return true;
};
window.onAndroidPause = () => { if (G && G.me && scr !== 'match') doSave(); };
window.__hpm = { Z, missing, setLang, tr, get G() { return G; }, get live() { return live; }, get scr() { return scr; }, W, M, R };
setLang(pref('lang') || (/^pt/i.test(navigator.language) ? 'pt' : 'en')); document.documentElement.lang = getLang(); apply(); flush = watch(document.body); render(); window.onBackup();
