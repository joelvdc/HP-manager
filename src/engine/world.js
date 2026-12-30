// Game state, calendar and competitions. `G` is plain JSON so it can be saved as is.
import { CLUBS, POOL, FIXTURES, NATIONS } from '../data.gen.js';
import { R, rnd, ri, rf, pick, clamp, shuffle, day, dayIso, dow, dt, money } from './util.js';
import { settleNumbers, settleTeam, renumber, preseason, wore } from './numbers.js';
import { newPlayer, randomName, age, wageFor, bump, SKA, SHO, PAS, DRI, DEF, STA, SET, GKP } from './player.js';
import { FORMS, ON, BENCH, defaultTactic, bestXI, bestBench, bestForm, available } from './tactics.js';
import { Match } from './match.js';
import { initStaff, seekers, usualStaff, staffBill, recovery, trainingRisk, injuryDays, growth, assistantTalk, intake, dayScout, ageReports, setBase, snapshot, report, remember } from './staff.js';

// q: places in the Champions League, WSE Cup and WSE Trophy.
export const LG = {
  pt: { n: 'Campeonato Placard', c: 'Portugal', nt: 'POR', cup: 'Taça de Portugal', sup: 'Supertaça', down: 3, sub: 'pt2', po: 8, q: [4, 4, 1], mult: 1 },
  es: { n: 'OK Liga', c: 'Spain', nt: 'ESP', cup: 'Copa del Rey', sup: 'Supercopa', down: 3, po: 8, q: [4, 5, 0], mult: .9, open: .84 },
  it: { n: 'Serie A1', c: 'Italy', nt: 'ITA', cup: 'Coppa Italia', sup: 'Supercoppa', down: 2, po: 10, q: [2, 3, 0], mult: .85, open: 1.09 },
  fr: { n: 'N1 Élite', c: 'France', nt: 'FRA', cup: 'Coupe de France', sup: 'Supercoupe', down: 2, po: 0, q: [1, 2, 4], mult: .6, open: 1.22 },
  pt2: { n: 'II Divisão', c: 'Portugal', nt: 'POR', down: 3, up: 1, po: 0, q: [0, 0, 0], mult: .35 },
};
// Not leagues, so they stay out of loops over LG: other European clubs and the under-19 teams.
for (const [k, n, mult] of [['eu', 'Rest of Europe', .45], ['u19', 'U19 League', .2]]) Object.defineProperty(LG, k, { value: { n, c: n, mult, down: 0, po: 0, q: [0, 0, 0] }, enumerable: false });
export const TOP = ['pt', 'es', 'it', 'fr'];
export const EU = { cl: { n: 'WSE Champions League', pay: 1 }, ws: { n: 'WSE Cup', pay: .5 }, wt: { n: 'WSE Trophy', pay: .25 }, cc: { n: 'Continental Cup', pay: 1 } };
export const ZONE = { N: 'North', S: 'South' };

// Knockout rounds on the real calendar of 2026/27; later seasons use the same weeks. One date: a single match, two dates: two legs.
// n: neutral rink, ev: last day of a tournament weekend that starts with this round, rand: open draw.
const RD = {
  ws: [{ t: 'Round of 16', d: ['2026-12-12', '2027-01-23'] }, { t: 'Quarter-final', d: ['2027-02-13', '2027-03-06'] }, { t: 'Semi-final', d: ['2027-05-08'], n: 1, ev: 1 }, { t: 'Final', d: ['2027-05-09'], n: 1 }],
  wt: [{ t: 'Round of 16', d: ['2026-11-28', '2027-01-09'] }, { t: 'Quarter-final', d: ['2027-02-13', '2027-03-06'] }, { t: 'Semi-final', d: ['2027-04-03'], n: 1, ev: 1 }, { t: 'Final', d: ['2027-04-04'], n: 1 }],
  cl: [{ t: 'Play-in', d: ['2027-04-07', '2027-04-14'] }, { t: 'Quarter-final', d: ['2027-05-27'], n: 1, ev: 3 }, { t: 'Semi-final', d: ['2027-05-29'], n: 1 }, { t: 'Final', d: ['2027-05-30'], n: 1 }],
  cc: [{ t: 'Semi-final', d: ['2026-11-14'], n: 1, ev: 1 }, { t: 'Final', d: ['2026-11-15'], n: 1 }],
  'pt.c': [{ t: 'Round of 32', d: ['2026-12-19'], rand: 1 }, { t: 'Round of 16', d: ['2027-01-16'], rand: 1 }, { t: 'Quarter-final', d: ['2027-03-13'], rand: 1 }, { t: 'Semi-final', d: ['2027-06-05'], n: 1, ev: 1, rand: 1 }, { t: 'Final', d: ['2027-06-06'], n: 1 }],
  'es.c': [{ t: 'Quarter-final', d: ['2027-03-18'], n: 1, ev: 3 }, { t: 'Semi-final', d: ['2027-03-20'], n: 1 }, { t: 'Final', d: ['2027-03-21'], n: 1 }],
  'it.c': [{ t: 'Quarter-final', d: ['2027-01-26'] }, { t: 'Semi-final', d: ['2027-03-27'], n: 1, ev: 1 }, { t: 'Final', d: ['2027-03-28'], n: 1 }],
  'fr.c': [{ t: 'First round', d: ['2027-01-16'], rand: 1 }, { t: 'Quarter-final', d: ['2027-02-20'], rand: 1 }, { t: 'Semi-final', d: ['2027-05-15'], n: 1, ev: 1, rand: 1 }, { t: 'Final', d: ['2027-05-16'], n: 1 }],
  'pt.s': [{ t: 'Final', d: ['2026-10-10'], n: 1 }], 'es.s': [{ t: 'Final', d: ['2026-10-17'], n: 1 }], 'it.s': [{ t: 'Final', d: ['2026-10-10'], n: 1 }], 'fr.s': [{ t: 'Final', d: ['2026-10-10'], n: 1 }],
  'pt2.p': [{ t: 'Third place up', d: ['2027-05-29', '2027-06-05'] }],
};
// Play-offs in series of best of three or five.
const SER = {
  'pt.p': [{ t: 'Quarter-final', n: 3, d: '2027-06-02' }, { t: 'Semi-final', n: 5, d: '2027-06-16' }, { t: 'Final', n: 5, d: '2027-07-03' }],
  'es.p': [{ t: 'Quarter-final', n: 3, d: '2027-05-08' }, { t: 'Semi-final', n: 5, d: '2027-05-19' }, { t: 'Final', n: 5, d: '2027-06-05' }],
  'it.p': [{ t: 'Preliminary round', n: 3, d: '2027-04-21' }, { t: 'Quarter-final', n: 3, d: '2027-04-28' }, { t: 'Semi-final', n: 5, d: '2027-05-08' }, { t: 'Final', n: 5, d: '2027-05-19' }],
  'it.o': [{ t: 'Survival play-off', n: 3, d: '2027-04-24' }],
};
const lgOf = k => k.split('.')[0], tail = k => k.split('.')[1];
export const compName = k => k === 'pf' ? 'Friendly' : EU[k] ? EU[k].n : !tail(k) ? LG[k].n : { c: LG[lgOf(k)].cup, s: LG[lgOf(k)].sup, p: LG[lgOf(k)].n + ' play-offs', o: LG[lgOf(k)].n + ' play-out' }[tail(k)];
export const roundName = f => f.k === 'pf' ? 'Pre-season' : f.t ? f.t + (f.L ? `, leg ${f.L}` : '') + (f.gm ? `, game ${f.gm}` : '') : f.q ? `${ZONE[f.q]} zone, matchday ${f.r}` : f.k === 'cl' ? `League phase, matchday ${f.r}` : `Matchday ${f.r}`;
/** Is this a cup or play-off of the manager's country, or a European one? */
export const serOf = k => SER[k];

// ---------------------------------------------------------------- lookups
let idx = null, idxG = null;
export function dirty() { idx = null; }
export const clubs = G => Object.values(G.C);
export function squad(G, id) {
  if (!idx || idxG !== G) { idx = {}; idxG = G; for (const k in G.P) { const p = G.P[k]; (idx[p.c] ||= []).push(p); } }
  return idx[id] ||= [];
}
export const freeAgents = G => squad(G, 0);
export const topClubs = (G, lg, z) => clubs(G).filter(c => c.top && (!lg || c.lg === lg) && (!z || c.z === z));
export const me = G => G.C[G.me];
/** Is this one of the teams the player manages? */
export const mine = (G, id) => own(G, id) && !!G.ctl[teamKey(G, id)];
/** The club's teams: a = first team, b = B team, j = U19. G.ctl says which of them the player runs; an assistant runs the others. */
export const clubTeams = G => [['a', G.me], ['b', me(G).b], ['j', me(G).j]].filter(x => x[1]);
const teamKey = (G, id) => (clubTeams(G).find(x => x[1] === id) || [])[0];
export const myTeams = G => clubTeams(G).map(x => x[1]).filter(id => mine(G, id));
export const cupOf = G => me(G).lg.slice(0, 2) + '.c';
export const mySide = (G, f) => mine(G, f.h) ? f.h : mine(G, f.a) ? f.a : null;
/** Does this club id belong to the player's club, B team and U19 included? */
export const own = (G, id) => { if (!id || !G.me) return false; const c = me(G); return id === G.me || id === c.b || id === c.j; };
export const windowOpen = d => { const x = dt(d), m = x.getUTCMonth() + 1; return (m >= 7 && m <= 9) || (m === 10 && x.getUTCDate() <= 15) || m === 1; };
/** The league group (zone) a club plays in, or nothing. */
export const groupOf = (G, id) => G.C[id].lg === 'pt2' ? G.C[id].z : undefined;

export function news(G, t, b, k = 'info', data) {
  G.inbox.unshift({ i: G.nid++, d: G.d, t, b, k, data, r: 0 });
  if (G.inbox.length > 80) G.inbox.length = 80;
}
export function ledger(G, id, cat, amt) {
  let c = G.C[id]; if (c.par) { id = c.par; c = G.C[id]; } // a B team has no money of its own
  c.bal = Math.round(c.bal + amt);
  if (id === G.me) G.fin[cat] = Math.round((G.fin[cat] || 0) + amt);
}

// ---------------------------------------------------------------- new game
const DEPTH = { GK: 2, DF: 3, MF: 3, FW: 3 };
const ABROAD = 'ARG ARG ARG ARG ESP ESP POR POR ITA FRA CHI ANG MOZ COL BRA GER SUI'.split(' ');
const HOME = { pt: .85, es: .85, it: .65, fr: .7, pt2: .9, eu: .8, u19: .95 };
const SOUTH = new Set(['SLB', 'SCP', 'SCT', 'CAN', 'OEI']);
export const countryOf = c => c.ct || LG[c.lg].nt;
export const natName = id => NATIONS.find(x => x.id === id).n;
function invent(G, c, pos, o, a) { const nt = rnd() < HOME[c.lg] ? countryOf(c) : pick(ABROAD); return addPlayer(G, randomName(nt), pos, o, a, c.id, nt); }
export function addPlayer(G, n, pos, o, a, club, nt) { const p = newPlayer(G.nid++, n, pos, o, a, G.y, club, nt); G.P[p.i] = p; return p; }
/** Invent players until the squad has `size` of them and two goalkeepers. */
export function fill(G, c, size, lo, hi) {
  const cnt = {}; let n = 0;
  for (const p of squad(G, c.id)) { cnt[p.p] = (cnt[p.p] || 0) + 1; n++; }
  while (n < size || (cnt.GK || 0) < 2 || n - cnt.GK < 8) {
    const pos = (cnt.GK || 0) < 2 ? 'GK' : ['DF', 'MF', 'FW'].sort((a, b) => (cnt[a] || 0) - (cnt[b] || 0))[0];
    const o = c.rep - (cnt[pos] ? rf(lo, hi) : rf(0, lo + 1));
    invent(G, c, pos, o, c.lg === 'u19' ? ri(16, 18) : c.par ? ri(17, 21) : ri(18, 31)); cnt[pos] = (cnt[pos] || 0) + 1; n++;
  }
  dirty();
}
const newClub = (k, lg, top = true) => ({ id: k.id, n: k.n, lg, top, st: k.st, cap: k.cap, col: k.col, rep: k.rep, mgr: k.mgr || '', bal: 0, tac: { ...defaultTactic(), form: pick(['1-2-1', '1-2-1', '2-2', '2-1-1', '1-1-2']) }, xi: [], bn: [], yl: clamp(Math.round((k.rep - 58) / 6), 1, 5), tk: 0, inc: 0, focus: 0, inten: 1, build: null, loan: 0, ...(k.z || lg === 'pt' ? { z: k.z || (SOUTH.has(k.id) ? 'S' : 'N') } : {}), ...(k.ct ? { ct: k.ct } : {}) });
function addClub(G, k, lg) {
  const c = G.C[k.id] = newClub(k, lg);
  if (lg === 'pt2' && k.id.endsWith('B') && G.C[k.id.slice(0, -1)]) { c.par = k.id.slice(0, -1); G.C[c.par].b = c.id; c.yl = G.C[c.par].yl; }
  for (const [n, pos, o, a, nt, no] of k.pl || []) if (a + G.y - 2026 <= 42 || G.y === 2026) { const p = addPlayer(G, n, pos, o, a + G.y - 2026, k.id, nt); if (no) (c.nos ||= {})[p.i] = no; } // ages in the data are those of 2026
  dirty(); fill(G, c, k.pl && k.pl.length ? 10 : 11, k.pl && k.pl.length ? 5 : -2, k.pl && k.pl.length ? 10 : 5);
  return c;
}
/** The format of a saved career. Raise it when an older version of the game could not read a new save, and teach `migrate` the difference. */
export const SAVE = 1;
export function newGame(seed = Date.now()) {
  R.s = seed | 0;
  const G = { v: SAVE, no1: 1, d: day(2026, 9, 1), y: 2026, me: null, mgr: '', C: {}, P: {}, nid: 1, F: [], cups: {}, inbox: [], offers: [], hist: [], champs: [], fin: {}, balH: [], conf: 60, rec: [0, 0, 0], jobs: null };
  for (const lg in CLUBS) for (const k of CLUBS[lg]) addClub(G, k, lg);
  for (const c of clubs(G)) setFinances(G, c);
  dirty(); settleNumbers(G);
  for (const lg in FIXTURES) for (const [d, r, h, a] of FIXTURES[lg]) add(G, { d: dayIso(d), k: lg, r, h, a, ...(lg === 'pt2' ? { q: G.C[h].z } : {}) });
  // The real entries and draws of 2026/27. Two clubs in a row meet, the first one at home first.
  startCups(G, {
    cl: 'BAR CAL LIC IGU POR SLB SCP OCB HCB TRI BAS SCRA'.split(' '),
    ws: 'JPA UDO BIA SAR MON VOL VEN NOI ALO ADV CRO LLE QUE LOD ADS REU'.split(' '),
    wt: 'WIM DUS POI ROU WOL KLY'.split(' '), wtb: 'DIE NOY UTT SCT COU'.split(' '),
    cc: 'LLE BAR POR CAL'.split(' '), sup: { pt: ['SLB', 'SCP'] },
  });
  return G;
}
/** For saves and backups from older versions: brings them to the format of this one. */
export const migrate = G => { G.v = SAVE; dirty(); numbers(G); return G; };
/** Careers from before 1.11 have no shirt numbers. Real players get their real ones, at their old club or a new one. */
function numbers(G) {
  if (G.no1) return; G.no1 = 1; const real = {}, old = {};
  for (const lg in CLUBS) for (const k of CLUBS[lg]) for (const [n, , , a, , no] of k.pl || []) if (no) real[`${n}|${2026 - a}`] = [k.id, no];
  for (const k in G.P) { const p = G.P[k], r = real[`${p.n}|${p.b}`]; if (!r) continue; old[k] = r[1]; if (p.c === r[0]) (G.C[p.c].nos ||= {})[k] = r[1]; }
  settleNumbers(G, old, true);
  if (G.me) for (const [, id] of clubTeams(G)) if (!preseason(G, id)) G.C[id].nw = squad(G, id).map(p => p.i); // the manager may still choose
  if (G.me) news(G, 'Shirt numbers', 'Every player now has a number of their own. You can change the numbers of your team until each player plays their next match: go to Squad, then Shirt numbers.');
}
export function quick(G, f) { // a score without playing the match, for dates that have already passed
  const e = (G.C[f.h].rep - G.C[f.a].rep) * .03, go = x => { let n = 0, p = Math.exp(-x), s = p; const u = rnd(); while (u > s && n < 14) { n++; p *= x / n; s += p; } return n; };
  f.s = [go(3.6 * Math.exp(e)), go(3.2 * Math.exp(-e))]; const ag = aggregate(G, f) || [0, 0]; if (f.ko && f.s[0] + ag[0] === f.s[1] + ag[1]) f.p = rnd() < .5 ? [4, 3] : [3, 4];
}
/** Weekly wages, B team included. */
export const wageBill = (G, c) => squad(G, c.id).concat(c.b ? squad(G, c.b) : [], c.j ? squad(G, c.j) : []).reduce((s, p) => s + p.w, 0);
const wealth = c => 14000 * Math.exp((c.rep - 60) * .1) * (.4 + LG[c.lg].mult * .6);
export function setFinances(G, c) {
  const usual = 11 * wageFor({ o: c.rep - 2 }), wb = (wageBill(G, c) + usual) / 2 + (c.par ? 0 : usualStaff(c));
  c.tk = Math.max(2, Math.round(fair(c)));
  const gate = c.cap * fillRate(c, 74) * c.tk / 2.1 * .75;
  c.inc = Math.round(Math.max(wb * .6, wb * 1.04 - gate)); // sponsors, town hall and members
  if (!c.bal) c.bal = Math.round(wealth(c));
}
const fair = c => clamp((c.rep - 52) * .27, 2.5, 12) * (.6 + LG[c.lg].mult * .4);
/** Share of the arena that fills, from club strength, ticket price, arena size and opponent. */
export function fillRate(c, oppRep) {
  const demand = 330 * Math.exp((c.rep - 60) * .056) * (1 + (oppRep - 74) * .016) * (.75 + LG[c.lg].mult * .25);
  return clamp(demand * Math.exp(-(c.tk / fair(c) - 1) * 1.15) / c.cap, .05, 1);
}
const youthRep = c => clamp(44 + (c.rep - 62) * .45, 42, 56);
/** Under-19 teams for ten clubs of the country the player works in. They are replaced when the manager moves abroad. */
function makeYouth(G) {
  const m = me(G), land = m.lg.slice(0, 2); if (m.j) return;
  for (const c of clubs(G)) if (c.lg === 'u19') { for (const p of squad(G, c.id).slice()) delete G.P[p.i]; delete G.C[c.par].j; delete G.C[c.id]; }
  G.F = G.F.filter(f => f.k !== 'u19'); dirty();
  for (const c of [m, ...topClubs(G, land).filter(c => c !== m).sort((a, b) => b.rep - a.rep)].slice(0, 10)) {
    const j = G.C[c.id + 'J'] = newClub({ id: c.id + 'J', n: c.n + ' U19', st: 'Training rink', cap: 300, col: c.col, rep: youthRep(c), ct: countryOf(c) }, 'u19'); j.par = c.id; j.yl = c.yl; c.j = j.id;
    dirty(); fill(G, j, 11, 0, 8); for (const p of squad(G, j.id)) groom(p, c);
  }
  makeLeague(G, 'u19'); for (const f of G.F) if (f.k === 'u19' && f.d < G.d) quick(G, f);
}
/** Set an academy player's ceiling from the club's academy level, and a small wage. */
function groom(p, c) { p.t = clamp(p.o + rf(6, 19) + c.yl * rf(.5, 3), p.o, 93); p.w = 0; }
export function jobOffers(G, from) {
  const ok = topClubs(G).filter(c => c.id !== from && !c.par && LG.propertyIsEnumerable(c.lg)), all = ok.filter(c => c.rep < G.C[from].rep - 1).sort((a, b) => b.rep - a.rep);
  const near = all.filter(c => c.lg.slice(0, 2) === G.C[from].lg.slice(0, 2)).slice(0, 4), far = all.slice(0, 14);
  const out = new Set([...shuffle(near).slice(0, 2), ...shuffle(far).slice(0, 3)]);
  // A manager leaving one of the weakest clubs still finds work, at the bottom of the ladder.
  for (const c of ok.sort((a, b) => a.rep - b.rep)) { if (out.size >= 3) break; out.add(c); }
  return [...out].map(c => c.id);
}
export function takeJob(G, id, mgr) {
  G.ctl = { a: 1, b: 0, j: 0 };
  if (G.me && G.me !== id && G.C[G.me]) { G.C[G.me].mgr = ''; for (const [, t] of clubTeams(G)) for (const p of squad(G, t)) remember(G, p); }
  G.F = G.F.filter(f => f.k !== 'pf' || f.s);
  G.me = id; if (mgr) G.mgr = mgr; G.conf = 60; G.jobs = null; G.offers = []; G.inbox = []; G.fin = {}; G.balH = [[G.d, G.C[id].bal]];
  makeYouth(G); initStaff(G); const c = me(G); c.mgr = G.mgr; c.tac.form = bestForm(squad(G, id), c.tac.form); autoPick(G); friendlies(G); settleNumbers(G);
  G.goal = objective(G, c);
  news(G, `Welcome to ${c.n}`, `The board expects you to ${G.goal.t.toLowerCase()} this season. You have ${money(c.bal)} in the bank. Good luck, ${G.mgr}.`);
}
/** Three pre-season matches to get to know the team. They count for nothing. */
function friendlies(G) {
  const c = me(G), foes = shuffle(topClubs(G).filter(x => x !== c && !x.par && x.lg !== 'u19' && x.lg !== 'eu' && Math.abs(x.rep - c.rep) < 9)).sort((a, b) => (b.lg.slice(0, 2) === c.lg.slice(0, 2)) - (a.lg.slice(0, 2) === c.lg.slice(0, 2))).slice(0, 8);
  ['2026-09-12', '2026-09-19', '2026-09-26'].forEach((s, i) => { const d = cal(G, s), o = foes[i * 2]; if (o && d > G.d) add(G, { d, k: 'pf', r: i + 1, ...(i % 2 ? { h: o.id, a: c.id } : { h: c.id, a: o.id }) }); });
}
export function objective(G, c) {
  const l = topClubs(G, c.lg, groupOf(G, c.id)), r = l.sort((a, b) => b.rep - a.rep).findIndex(x => x.id === c.id) + 1, n = l.length, L = LG[c.lg], stay = { r: n - L.down, x: r, t: 'Avoid relegation' };
  if (L.up) return r <= 2 ? { r: 2, x: r, t: 'Finish in the top two' } : r <= 8 ? { r: 7, x: r, t: 'Finish in the top half' } : stay;
  if (!L.po) return r <= 2 ? { r: 1, x: r, t: 'Win the league' } : r <= 4 ? { r: 4, x: r, t: 'Finish in the top four' } : r <= 7 ? { r: 7, x: r, t: 'Finish in the top seven' } : stay;
  return r <= 2 ? { r: 2, x: r, t: 'Reach the championship final' } : r <= 5 ? { r: 4, x: r, t: 'Reach the semi-finals' } : r <= L.po ? { r: L.po, x: r, t: 'Reach the play-offs' } : stay;
}
/** A team's players in the order they would wear the armband: captain, vice-captain, then the others, experience and ability first. */
export function captains(G, id) {
  const s = squad(G, id), ids = new Set(s.map(p => p.i)), kept = (G.C[id].cp || []).filter(i => ids.has(i)), rank = p => p.o + Math.min(age(p, G.y), 33) * .6 - (p.p === 'GK' ? 3 : 0);
  return [...kept, ...s.filter(p => !kept.includes(p.i)).sort((a, b) => rank(b) - rank(a) || a.i - b.i).map(p => p.i)];
}
/** Make a player captain (k = 0) or vice-captain (k = 1). Whoever loses the captaincy takes it a little badly; that player is returned. */
export function setCaptain(G, i, k) {
  const c = G.C[G.P[i].c], [a, b] = captains(G, c.id); if (i === a) return null; if (k) { c.cp = [a, i]; return null; }
  c.cp = [i, i === b ? a : b]; const old = G.P[a]; old.m = clamp(old.m - 5, 15, 100); return old;
}
/** 0 to 1: how much the captain steadies the team. Experience and good spirits count. */
export function steady(G, id) { const p = G.P[captains(G, id)[0]]; return p ? clamp((age(p, G.y) - 20) / 12, 0, 1) * clamp((p.m - 30) / 45, 0, 1) : 0; }
/** Keep the captains of every team, and replace those who have left. */
function settleCaptains(G) {
  for (const id in G.C) {
    const c = G.C[id], n = captains(G, id).slice(0, 2), was = c.cp; if (!n.length || (was && was[0] === n[0] && was[1] === n[1])) continue; c.cp = n;
    if (was && was[0] !== n[0] && mine(G, id)) news(G, `${G.P[n[0]].n} is the new captain of ${c.n}`, 'The previous captain is no longer in this team.');
  }
}
export function autoPick(G, id = G.me) { const c = G.C[id], s = squad(G, id); c.xi = bestXI(s, c.tac.form); c.bn = bestBench(s, c.xi); }
/** Drop players who can no longer play and fill the gaps. Returns the names of those replaced. */
export function fixLineup(G, id = G.me) {
  const c = G.C[id], s = squad(G, id), ok = new Set(s.filter(available).map(p => p.i)), gone = [];
  if (c.xi.length !== ON) { autoPick(G, id); return gone; }
  c.bn = c.bn.filter(i => ok.has(i) && !c.xi.includes(i));
  c.xi.forEach((i, k) => {
    if (ok.has(i)) return;
    if (G.P[i]) gone.push(G.P[i].n);
    c.xi[k] = 0; const free = s.filter(p => ok.has(p.i) && !c.xi.includes(p.i)), best = bestXI(free, c.tac.form)[k] || (free[0] && free[0].i) || 0; c.xi[k] = best; c.bn = c.bn.filter(x => x !== best);
  });
  const gk = c.bn.some(i => G.P[i].p === 'GK'), b = bestBench(s, c.xi).filter(i => !c.bn.includes(i));
  if (!gk && b[0] && G.P[b[0]].p === 'GK') { if (c.bn.length >= BENCH) c.bn.pop(); c.bn.unshift(b.shift()); }
  for (const i of b) if (c.bn.length < BENCH && (G.P[i].p !== 'GK' || !c.bn.some(x => G.P[x].p === 'GK'))) c.bn.push(i);
  return gone;
}
/** Get a team ready for its next match. Returns the names of players who had to be replaced. */
export const ready = (G, id) => { callUp(G, id); return fixLineup(G, id); };
/** Every team needs a goalkeeper and at least six skaters. Youngsters step up when too many are out. */
function callUp(G, id) {
  const c = G.C[id], s = squad(G, id).filter(available), need = [];
  if (!s.some(p => p.p === 'GK')) need.push('GK');
  for (let n = s.filter(p => p.p !== 'GK').length; n < 6; n++) need.push(pick(['DF', 'MF', 'FW']));
  for (const pos of need) {
    const pool = [c.b, c.j].filter(Boolean).flatMap(t => squad(G, t)).filter(p => available(p) && (pos === 'GK') === (p.p === 'GK')).sort((a, b) => b.o - a.o);
    const p = pool[0] || invent(G, c, pos, c.rep - rf(12, 18), ri(17, 19)); p.c = id; if (!p.w && c.lg !== 'u19') p.w = wageFor(p); dirty();
    if (own(G, id)) news(G, `${p.n} called up`, `Too many players are missing, so this ${age(p, G.y)}-year-old joins ${c.n}.`);
  }
}

// ---------------------------------------------------------------- schedule
const shift = y => Math.round((day(y, 9, 1) - day(2026, 9, 1)) / 7) * 7;
/** A date of season 2026/27 moved to this season, on the same day of the week. */
const cal = (G, iso) => dayIso(iso) + shift(G.y);
export const add = (G, o) => { const f = { i: G.nid++, s: null, ...o }; G.F.push(f); return f; };
/** Is the club playing that day, or away at a tournament weekend? */
const busy = (G, id, d) => G.F.some(f => f.d === d && (f.h === id || f.a === id)) || Object.values(G.cups).some(c => c.res && !c.win && d >= c.res[0] - 1 && d <= c.res[1] + 1 && c.in.includes(id));
/** The free day closest to `want`, with a rest day on both sides if there is one. Never earlier than `min`. */
function slotDay(G, a, b, want, min = 0) {
  if (want < min) want = min;
  const ok = o => want + o >= min && !busy(G, a, want + o) && !busy(G, b, want + o), rest = o => [a, b].every(t => !busy(G, t, want + o - 1) && !busy(G, t, want + o + 1)), os = [0, 1, -1, 2, 3, -2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
  return want + (os.find(o => ok(o) && rest(o)) ?? os.find(ok) ?? 16);
}
/** A cup date can fall next to a league match. The league match then moves, as postponed matches do. */
function giveRest(G, ids, from, to) {
  const days = {}; for (const f of G.F) if (!f.s) for (const c of [f.h, f.a]) (days[c] ||= []).push(f.d);
  for (const f of G.F) if (!f.s && (LG[f.k] || f.k === 'pf') && f.k !== 'cl' && f.d >= from - 1 && f.d <= to + 1 && f.d > G.d && (ids.has(f.h) || ids.has(f.a))) {
    const free = d => d > G.d && [f.h, f.a].every(c => { if (ids.has(c) && d >= from - 1 && d <= to + 1) return false; const l = days[c].slice(); l.splice(l.indexOf(f.d), 1); return l.every(x => Math.abs(x - d) > 1) && !busy(G, c, d); });
    let d; for (let o = 1; o < 16 && !d; o++) d = [f.d + o, f.d - o].find(free);
    if (!d) continue; for (const c of [f.h, f.a]) days[c][days[c].indexOf(f.d)] = d; f.d = d;
  }
}
/** Move league matches that fall the day before or after a Champions League match. */
function spread(G) { for (const f of G.F.filter(f => f.k === 'cl')) giveRest(G, new Set([f.h, f.a]), f.d, f.d); }

/** Set up every cup of the season. E lists the clubs in each. */
function startCups(G, E) {
  G.cups = { cl: { r: 0, in: E.cl, win: null } };
  if (G.y > 2026) drawPhase(G, E.cl); spread(G);
  const open = (k, ids, o) => { G.cups[k] = { r: 1, in: ids, win: null, ...o }; drawRound(G, k); };
  for (const lg in E.sup) open(lg + '.s', E.sup[lg]);
  open('cc', E.cc); open('ws', E.ws); open('wt', E.wt, { bye: E.wtb });
  const best = (lg, n) => topClubs(G, lg).filter(c => !c.par).sort((a, b) => (b.id === G.me) - (a.id === G.me) || b.rep - a.rep).slice(0, n).map(c => c.id);
  open('pt.c', [...topClubs(G, 'pt').map(c => c.id), ...best('pt2', 18)]);
  const f = topClubs(G, 'fr').sort((a, b) => b.rep - a.rep).map(c => c.id); open('fr.c', f.slice(4), { bye: f.slice(0, 4) });
  for (const k of ['es.c', 'it.c', 'pt.p', 'es.p', 'it.p', 'it.o', 'pt2.p']) G.cups[k] = { r: 0, in: [], win: null }; // these wait for the league
}
/** Six rounds for twelve clubs, with as few matches between compatriots as possible. */
function drawPhase(G, ids) {
  let best = null, bs = 1e9;
  for (let x = 0; x < 200; x++) {
    const t = shuffle(ids.slice()), rs = []; let same = 0;
    for (let r = 0; r < 6; r++) { for (let i = 0; i < 6; i++) { const a = t[i], b = t[11 - i]; if (countryOf(G.C[a]) === countryOf(G.C[b])) same++; rs.push([r + 1, a, b]); } t.splice(1, 0, t.pop()); }
    if (same < bs) { bs = same; best = rs; }
  }
  const home = {}, ds = roundDays('cl', G);
  for (const [r, a, b] of best) { const [h, w] = (home[a] || 0) < (home[b] || 0) || ((home[a] || 0) === (home[b] || 0) && rnd() < .5) ? [a, b] : [b, a]; home[h] = (home[h] || 0) + 1; home[w] = (home[w] || 0) - 1; add(G, { d: ds[r - 1], k: 'cl', r, h, a: w }); }
}
function drawRound(G, k) {
  const c = G.cups[k], S = RD[k][c.r - 1]; if (S.rand) shuffle(c.in);
  const d = Math.max(cal(G, S.d[0]), G.d + (c.res ? 1 : 2)); if (S.ev) { c.res = [d, d + S.ev]; giveRest(G, new Set(c.in), ...c.res); }
  for (let i = 0; i < c.in.length; i += 2) {
    const [h, a] = [c.in[i], c.in[i + 1]], o = { k, r: c.r, t: S.t };
    if (S.d.length === 2) { const one = add(G, { ...o, d: slotDay(G, h, a, d, G.d + 1), h, a, L: 1 }); add(G, { ...o, d: slotDay(G, h, a, cal(G, S.d[1]), one.d + 3), h: a, a: h, L: 2, ko: 1 }); }
    else add(G, { ...o, d: S.n ? d : slotDay(G, h, a, d, G.d + 1), h, a, ko: 1, n: S.n ? 1 : 0 });
  }
  if (!S.ev) for (const f of G.F) if (f.k === k && f.r === c.r && !f.s) giveRest(G, new Set([f.h, f.a]), f.d, f.d);
}
/** Aggregate brought into a second leg, from the home side's point of view. */
export function aggregate(G, f) {
  if (f.L !== 2) return null;
  const g = G.F.find(x => x.k === f.k && x.r === f.r && x.L === 1 && x.h === f.a && x.a === f.h);
  return g && g.s ? [g.s[1], g.s[0]] : null;
}
export function winner(G, f) {
  const ag = aggregate(G, f) || [0, 0], h = f.s[0] + ag[0], a = f.s[1] + ag[1];
  return h > a ? f.h : a > h ? f.a : f.p && f.p[1] > f.p[0] ? f.a : f.h;
}
const loser = (G, f) => winner(G, f) === f.h ? f.a : f.h;
const allDone = (G, k, upto = 99) => !G.F.some(f => f.k === k && !f.t && f.r <= upto && !f.s);
const bracket = t => [t[0], t[7], t[3], t[4], t[1], t[6], t[2], t[5]]; // 1 v 8, 4 v 5, 2 v 7, 3 v 6

function progressCups(G) { for (let n = 0; n < 3; n++) for (const k in G.cups) if (!G.cups[k].win) (SER[k] ? progressSeries : progressCup)(G, k); }
function progressCup(G, k) {
  const c = G.cups[k];
  if (c.r === 0) { // waiting for a table
    if (k === 'cl') { if (!allDone(G, k)) return; const t = c.seed = table(G, k).map(r => r.id); c.in = [t[11], t[4], t[10], t[5], t[9], t[6], t[8], t[7]]; }
    else if (k === 'pt2.p') { if (!allDone(G, 'pt2')) return; c.in = ['N', 'S'].map(z => rising(G, z)[1]); if (rnd() < .5) c.in.reverse(); }
    else { if (!allDone(G, lgOf(k), 13)) return; c.in = bracket(table(G, lgOf(k), 0, 13).slice(0, 8).map(r => r.id)); }
    c.r = 1; drawRound(G, k); return note(G, k);
  }
  const fs = G.F.filter(f => f.k === k && f.t && f.r === c.r); if (!fs.length || fs.some(f => !f.s)) return;
  const ends = fs.filter(f => f.ko), w = ends.map(f => winner(G, f)), sup = tail(k) === 's';
  for (const id of w) ledger(G, id, 'prize', sup ? 2000 : EU[k] ? (4000 + c.r * 3500) * EU[k].pay : 900 * c.r * LG[lgOf(k)].mult);
  if (w.length === 1) {
    c.win = w[0]; c.ru = loser(G, ends[0]); if (k === 'pt2.p') return won(G, c.win, `${G.C[c.win].n} win promotion`, `They beat ${G.C[c.ru].n} over two legs.`);
    G.champs.push([G.y, k, c.win]); if (c.win === G.me) G.conf = clamp(G.conf + (sup ? 6 : 18), 0, 100);
    return won(G, c.win, `${G.C[c.win].n} win the ${compName(k)}`, `They beat ${G.C[c.ru].n} in the final.`);
  }
  if (k === 'cl' && c.r === 1) { const t = c.seed; c.in = [t[0], w[3], t[3], w[0], t[1], w[2], t[2], w[1]]; }
  else if (k === 'ws' && c.r === 2) c.in = [w[0], w[3], w[1], w[2]];
  else if (k === 'wt' && c.r === 1) { const b = c.bye; c.in = [w[0], b[0], w[1], b[1], w[2], b[2], b[3], b[4]]; }
  else c.in = c.r === 1 && c.bye ? [...w, ...c.bye] : w;
  c.r++; drawRound(G, k); note(G, k);
}
const won = (G, id, t, b) => news(G, t, b, id === G.me ? 'win' : 'info');
/** Play-offs: the next match of a series is added when the one before is over. */
function progressSeries(G, k) {
  const c = G.cups[k], lg = lgOf(k), out = tail(k) === 'o';
  if (c.r === 0) {
    if (!allDone(G, lg)) return; c.seed = table(G, lg).map(r => r.id); const t = c.seed; c.r = 1;
    c.in = out ? [t[10], t[11]] : k === 'it.p' ? [t[7], t[8], t[6], t[9]] : bracket(t); return startSeries(G, k);
  }
  const S = SER[k][c.r - 1]; let open = 0;
  c.ser.forEach((s, i) => { if (s.win) return; const fs = G.F.filter(f => f.k === k && f.r === c.r && f.sr === i), last = fs[fs.length - 1]; if (fs.some(f => !f.s)) { open++; return; }
    s.w = [0, 0]; for (const f of fs) s.w[winner(G, f) === s.a ? 0 : 1]++;
    if (Math.max(...s.w) > S.n / 2) s.win = s.w[0] > s.w[1] ? s.a : s.b; else { open++; nextGame(G, k, i, last.d + 3, last.d + 2); } });
  if (open) return;
  const w = c.ser.map(s => s.win), lost = c.ser.map(s => s.win === s.a ? s.b : s.a);
  if (out) { c.win = '-'; c.lose = lost[0]; return won(G, w[0], `${G.C[w[0]].n} stay up`, `${G.C[lost[0]].n} lose the survival play-off and go down.`); }
  for (const id of w) ledger(G, id, 'prize', 3000 * c.r * LG[lg].mult);
  if (w.length === 1) { c.win = w[0]; c.ru = lost[0]; G.champs.push([G.y, lg, c.win]); if (c.win === G.me) G.conf = clamp(G.conf + 25, 0, 100); return won(G, c.win, `${G.C[c.win].n} are champions`, `They win the ${LG[lg].n} final against ${G.C[c.ru].n}, ${Math.max(...c.ser[0].w)}–${Math.min(...c.ser[0].w)} in matches.`); }
  if (k === 'it.p' && c.r === 1) { const t = c.seed; c.in = [t[0], w[0], t[3], t[4], t[1], w[1], t[2], t[5]]; } else c.in = w;
  c.r++; startSeries(G, k);
}
function startSeries(G, k) {
  const c = G.cups[k], rk = id => c.seed.indexOf(id), S = SER[k][c.r - 1]; c.ser = [];
  for (let i = 0; i < c.in.length; i += 2) { const [a, b] = c.in.slice(i, i + 2).sort((x, y) => rk(x) - rk(y)); c.ser.push({ a, b, w: [0, 0] }); }
  c.ser.forEach((s, i) => nextGame(G, k, i, cal(G, S.d), G.d + 3));
  const s = c.ser.find(s => s.a === G.me || s.b === G.me); if (s) news(G, `${S.t}: ${G.C[s.a].n} v ${G.C[s.b].n}`, `${compName(k)}, best of ${S.n}. ${G.C[s.a].n} finished higher and start at home.`);
}
function nextGame(G, k, i, want, min) {
  const c = G.cups[k], s = c.ser[i], S = SER[k][c.r - 1], gm = s.w[0] + s.w[1] + 1, [h, a] = gm % 2 ? [s.a, s.b] : [s.b, s.a];
  add(G, { d: slotDay(G, h, a, want, min), k, r: c.r, t: S.t, sr: i, gm, h, a, ko: 1 });
}
/** Matches won so far in the series a play-off match belongs to, home side first. */
export function seriesScore(G, f) { const c = G.cups[f.k], s = c && c.ser && c.r === f.r && c.ser[f.sr]; return s && { n: SER[f.k][f.r - 1].n, w: s.a === f.h ? s.w : [s.w[1], s.w[0]] }; }
function note(G, k) {
  const f = G.F.find(f => f.k === k && f.t && f.r === G.cups[k].r && !f.s && (f.h === G.me || f.a === G.me));
  if (f) news(G, `${compName(k)} draw`, `${f.t}: ${G.C[f.h].n} v ${G.C[f.a].n}.`, 'info');
}
/** League table. Also used for the Champions League. q: zone, upto: last matchday that counts. */
/** The standings of a league. `now`: scores of matches still being played, by fixture, to be counted as they stand. */
export function table(G, k, q, upto = 99, now = null) {
  const T = {}, row = id => T[id] ||= { id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] };
  if (k === 'cl') { if (G.cups.cl.r === 0) G.cups.cl.in.forEach(row); } else topClubs(G, k, q).forEach(c => row(c.id));
  const fs = G.F.filter(f => f.k === k && !f.t && (!q || f.q === q) && f.r <= upto).sort((a, b) => a.d - b.d);
  for (const f of fs) {
    const h = row(f.h), a = row(f.a), s = f.s || (now && now.get(f)); if (!s) continue; const [x, y] = s;
    h.p++; a.p++; h.gf += x; h.ga += y; a.gf += y; a.ga += x;
    if (x > y) { h.w++; a.l++; h.pts += 3; h.form.push('W'); a.form.push('L'); } else if (y > x) { a.w++; h.l++; a.pts += 3; a.form.push('W'); h.form.push('L'); } else { h.d++; a.d++; h.pts++; a.pts++; h.form.push('D'); a.form.push('D'); }
  }
  return Object.values(T).sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf || (G.C[a.id].n < G.C[b.id].n ? -1 : 1));
}
export const rankOf = (G, id) => table(G, G.C[id].lg, groupOf(G, id)).findIndex(r => r.id === id) + 1;
/** Final order of a league: champion, beaten finalist, semi-finalists and so on, then by the table. */
export function finalRank(G, lg, z) {
  const t = table(G, lg, z).map(r => r.id), c = G.cups[lg + '.p']; if (!c || !SER[lg + '.p'] || !c.r) return t;
  const lvl = {}; for (const f of G.F) if (f.k === lg + '.p') for (const id of [f.h, f.a]) lvl[id] = Math.max(lvl[id] || 0, f.r); if (c.win) lvl[c.win] = 9;
  return t.map((id, i) => [id, i]).sort((a, b) => (lvl[b[0]] || 0) - (lvl[a[0]] || 0) || a[1] - b[1]).map(x => x[0]);
}

// ---------------------------------------------------------------- playing matches
export function side(G, id) {
  callUp(G, id); settleTeam(G, id); const c = G.C[id], s = squad(G, id), nos = c.nos;
  if (mine(G, id)) { fixLineup(G, id); return { id, name: c.n, nos, cp: captains(G, id), tac: c.tac, ai: false, xi: c.xi.map(i => G.P[i]).filter(Boolean), bench: c.bn.map(i => G.P[i]) }; }
  const t = { ...c.tac, form: bestForm(s, c.tac.form) }, by = Object.fromEntries(s.map(p => [p.i, p])), xi = bestXI(s, t.form);
  return { id, name: c.n, nos, cp: captains(G, id), tac: t, ai: true, talk: own(G, id) ? assistantTalk(G) : 0, xi: xi.map(i => by[i]).filter(Boolean), bench: bestBench(s, xi).map(i => by[i]) };
}
export function makeMatch(G, f) {
  const S = [side(G, f.h), side(G, f.a)], gap = G.C[f.h].rep - G.C[f.a].rep;
  if (S[0].ai) S[0].tac.ment = gap > 6 ? 3 : 2;
  if (S[1].ai) S[1].tac.ment = gap > 9 ? 1 : gap < -8 ? 3 : 2;
  return new Match(S, { neutral: !!f.n, knockout: !!f.ko, open: LG[lgOf(f.k)]?.open, agg: aggregate(G, f) });
}
export const todays = G => G.F.filter(f => f.d === G.d && !f.s);
export const myMatch = G => G.F.find(f => f.d === G.d && !f.s && mySide(G, f));
/** Next match of a team the player runs, or of the first team even if an assistant runs it. */
export const nextMatch = G => G.F.filter(f => !f.s && (mySide(G, f) || f.h === G.me || f.a === G.me)).sort((a, b) => a.d - b.d)[0];

export function commit(G, f, m) {
  f.s = m.score.slice(); if (m.pens) f.p = m.pens; const my = [f.h, f.a].find(x => own(G, x)), real = f.k !== 'pf';
  if (G.cups[f.k]) { const sc = G.cups[f.k].sc ||= {}; for (const g of m.goals) { const key = g.n + '|' + (g.t ? f.a : f.h); sc[key] = (sc[key] || 0) + 1; } }
  if (my) f.g = m.goals.map(g => [g.m, g.t, g.n, g.how]);
  for (let t = 0; t < 2; t++) {
    const id = t ? f.a : f.h, res = Math.sign(m.score[t] - m.score[1 - t]), in_ = new Set(), blow = res < 0 ? 2 - .8 * steady(G, id) : 2; // a good captain softens a defeat
    for (const u of m.all(t)) {
      const p = u.p; if (!G.P[p.i]) continue; if (!u.sec) continue; in_.add(p.i);
      p.f = Math.max(5, Math.round(u.f));
      if (u.inj) { p.j = own(G, id) ? injuryDays(G, u.inj) : u.inj; if (own(G, id)) news(G, `${p.n} injured`, `Expected to be out for about ${p.j} days.`, 'inj'); }
      if (!real) continue;
      p.S[0]++; p.S[1] += u.g; p.S[2] += u.a; p.S[3] += u.r; if (m.score[1 - t] === 0 && p.p === 'GK') p.S[4]++; p.S[5] += u.bc;
      p.m = clamp(p.m + res * blow + (u.r - 6.6) * 1.5, 15, 100);
      const was = p.y; p.y += u.bc;
      if (u.red === 2) { p.s = 2; if (id === G.me) news(G, `${p.n} suspended`, 'Sent off: out for two matches.', 'inj'); } // a red card for a third blue one ends with the match
      else if (Math.floor(p.y / 4) > Math.floor(was / 4)) { p.s = 1; if (id === G.me) news(G, `${p.n} suspended`, `${p.y} blue cards this season mean one match out.`, 'inj'); }
    }
    wore(G.C[id], in_);
    if (real) for (const p of squad(G, id)) if (!in_.has(p.i)) { if (p.s) p.s--; if (p.o > G.C[id].rep - 2) p.m = clamp(p.m - .6, 15, 100); }
    if (EU[f.k] && res >= 0) ledger(G, id, 'prize', (res ? 3500 : 1200) * EU[f.k].pay);
  }
  if (!f.n) {
    const c = G.C[f.h]; f.at = Math.round(c.cap * fillRate(c, G.C[f.a].rep) * rf(.92, 1) * (real ? 1 : .5) * (f.t && real ? 1.1 : 1)); f.at = Math.min(f.at, c.cap);
    if (f.h === G.me) ledger(G, f.h, 'gate', f.at * c.tk * .75); // a quarter goes on matchday costs
  } else f.at = Math.round(rf(1200, 3200));
  if (my && real) {
    const t = f.a === my ? 1 : 0, opp = G.C[t ? f.h : f.a], r = Math.sign(m.score[t] - m.score[1 - t]) || (m.pens && f.L !== 2 ? Math.sign(m.pens[t] - m.pens[1 - t]) * .5 : 0);
    const exp = clamp((G.C[my].rep - opp.rep) / 13 + (f.n ? 0 : t ? -.12 : .12), -1, 1), d = (r - exp) * 3.2 + (r > 0 ? .8 : 0), i = r > 0 ? 0 : r ? 2 : 1;
    if (my === G.me) {
      G.conf = clamp(G.conf + d, 0, 100); G.rec[i]++;
      if (!mine(G, my)) news(G, `${G.C[f.h].n} ${f.s[0]}–${f.s[1]} ${G.C[f.a].n}`, `${compName(f.k)}. Your assistant was in charge.`, i === 0 ? 'win' : 'info');
    }
  }
}
/** Simulate every other match today; returned matches are committed later so scores can be shown live. */
export function simOne(G, f) { return makeMatch(G, f).run(); }
export function endOfDay(G) { progressCups(G); }
/** Move to the next day. */
export function nextDay(G) {
  G.d++; const x = dt(G.d), mine = me(G);
  const fc = mine ? recovery(G) : 1, rec = id => [7, 5.6, 4.2][G.C[id].inten] * fc; // each of the manager's teams has its own training
  for (const k in G.P) {
    const p = G.P[k];
    if (p.j) { p.j--; if (!p.j) { p.f = 72; if (own(G, p.c)) news(G, `${p.n} is fit again`, 'Available for selection.', 'info'); } }
    else if (p.f < 100) p.f = Math.min(100, p.f + (own(G, p.c) ? rec(p.c) : 5.6) * (.75 + p.a[STA] * .0035));
    if (p.m > 72) p.m -= .15; else if (p.m < 62) p.m += .15;
  }
  if (x.getUTCDay() === 1 && mine) {
    const wb = wageBill(G, mine);
    ledger(G, G.me, 'spon', mine.inc); ledger(G, G.me, 'wages', -wb); ledger(G, G.me, 'staff', -staffBill(G));
    if (mine.loan) { ledger(G, G.me, 'loan', -mine.loan * .003); const pay = Math.min(mine.loan, mine.loan0 / 104); mine.loan -= pay; ledger(G, G.me, 'loan', -pay); if (mine.loan < 1) mine.loan = 0; }
    G.balH.push([G.d, mine.bal]); if (G.balH.length > 120) G.balH.shift();
    if (mine.bal < 0) { G.conf = clamp(G.conf - 1.5, 0, 100); if (!G.redWarn) { G.redWarn = 1; news(G, 'The club is in the red', 'The bank is worried. Sell players, raise income or take a loan before the board loses patience.', 'bad'); } } else G.redWarn = 0;
  }
  if (mine && mine.build && G.d >= mine.build.d) { mine.cap += mine.build.n; news(G, 'Arena work finished', `${mine.st} now holds ${mine.cap.toLocaleString('en')} people.`, 'win'); mine.build = null; }
  if (x.getUTCDate() === 1) { const was = mine && snapshot(G); develop(G); if (mine) { report(G, was); seekers(G); } }
  settleCaptains(G); settleNumbers(G);
  if (!mine) return;
  dayScout(G);
  const m = x.getUTCMonth() + 1, dd = x.getUTCDate();
  if (m === 1 && dd === 1) news(G, 'Winter transfer window open', 'You can buy and sell until 31 January.', 'deal');
  if ((m === 1 || m === 4) && dd === 2) { const e = squad(G, G.me).filter(p => p.x <= G.y + 1); if (e.length) news(G, `${e.length} contract${e.length > 1 ? 's' : ''} running out`, `These players leave for free this summer unless you renew: ${e.map(p => p.n).join(', ')}.`, 'bad'); }
  if ((m === 10 && dd === 16) || (m === 2 && dd === 1)) news(G, 'Transfer window closed', 'Free agents can still be signed.', 'info');
}

// ---------------------------------------------------------------- development
export const FOCUS = ['All-round', 'Attack', 'Defence', 'Physical', 'Passing', 'Set pieces'], INTEN = ['Light', 'Normal', 'Hard'];
const FA = [null, [SHO, DRI], [DEF, DEF], [SKA, STA], [PAS, PAS], [SET, SET]];
export function develop(G) {
  for (const k in G.P) {
    const p = G.P[k], a = age(p, G.y), mine = own(G, p.c), c = G.C[p.c];
    const play = c && c.lg === 'eu' ? .6 : clamp(p.S[0] / 18, 0, 1), coach = (c ? (c.yl - 3) * .06 : -.2) + (mine ? growth(G, p) : 0), it = mine ? [.85, 1, 1.18][c.inten] : 1;
    let d;
    if (a < 25) d = Math.max(0, p.t - p.o) * (a < 21 ? .034 : .03) * (.55 + play * .75 + coach) * it * rf(.4, 1.5);
    else if (a < 32) d = Math.max(0, p.t - p.o) * .02 * it + rf(-.05, .05);
    else d = -(p.p === 'GK' ? Math.max(0, a - 36) * .06 : (a - 31) * .045) * rf(.4, 1.6) / (mine ? it ** .5 : 1);
    if (d) bump(p, d);
    if (mine && FA[c.focus] && p.p !== 'GK' && a < 33) { for (const i of FA[c.focus]) p.a[i] = clamp(p.a[i] + .07 * it, 8, 95); bump(p, 0); }
    if (mine && c.inten === 2 && !p.j && rnd() < trainingRisk(G)) { p.j = injuryDays(G, ri(5, 20)); news(G, `${p.n} hurt in training`, `Out for about ${p.j} days. Hard training raises the injury risk.`, 'inj'); }
  }
}

// ---------------------------------------------------------------- end of season
export const seasonOver = G => G.F.every(f => f.s) && Object.values(G.cups).every(c => c.win);
/** Clubs of a zone that may go up, best first. A B team cannot join its own first team. */
const rising = (G, z) => table(G, 'pt2', z).map(r => r.id).filter(id => !G.C[id].par);
/** Who leaves each league at the end of the season. up: into the first division. */
export function ladder(G) {
  const last = (lg, n, z) => table(G, lg, z).slice(-n).map(r => r.id), po = G.cups['pt2.p'];
  const L = { pt: last('pt', 3), es: last('es', 3), it: [...last('it', 1), ...(G.cups['it.o'].lose ? [G.cups['it.o'].lose] : [])], fr: last('fr', 2), up: ['N', 'S'].map(z => rising(G, z)[0]).concat(po.win ? [po.win] : []), pt2: ['N', 'S'].flatMap(z => last('pt2', 3, z)) };
  for (const id of L.pt) { const b = G.C[id].b; if (b && G.C[b].top && !L.pt2.includes(b)) L.pt2.push(b); } // the B team makes way for its first team
  return L;
}
export function review(G) {
  const c = me(G), z = groupOf(G, c.id), t = table(G, c.lg, z), fr = finalRank(G, c.lg, z), rk = fr.indexOf(c.id) + 1, L = ladder(G);
  const s = squad(G, c.id).filter(p => p.S[0] > 4), by = f => s.slice().sort(f)[0];
  const sc = lg => { let b = null; for (const x of topClubs(G, lg, z)) for (const p of squad(G, x.id)) if (!b || p.S[1] > b.S[1]) b = p; return b; };
  const kids = [c.b && G.C[c.b].top && [G.C[c.b].lg, G.C[c.b].z], c.j && ['u19']].filter(k => k && own(G, table(G, ...k)[0].id)).map(k => k[0]); // first places of the B team and the U19s
  const cups = Object.keys(G.cups).filter(k => !SER[k] && k !== 'pt2.p' && G.cups[k].win === c.id);
  return { lg: c.lg, z, kids, rk, tr: t.findIndex(r => r.id === c.id) + 1, n: t.length, down: L[c.lg].includes(c.id), up: L.up.includes(c.id), met: rk <= G.goal.r || cups.includes('cl'), goal: G.goal.t, row: t.find(r => r.id === c.id), champ: fr[0], title: rk === 1, scorer: sc(c.lg), top: by((a, b) => b.S[1] - a.S[1]), best: by((a, b) => b.S[3] / b.S[0] - a.S[3] / a.S[0]), cups, cl: G.cups.cl.win, ws: G.cups.ws.win, wt: G.cups.wt.win, cup: G.cups[cupOf(G)].win };
}
/** Next season's European places and super cups, from the final order, the cup winners and the current holders. */
function qualify(G) {
  const E = { cl: [], ws: [], wt: [], sup: {} }, used = new Set(), take = (k, id) => { if (!used.has(id)) { used.add(id); E[k].push(id); } }, hold = G.cups.cl.win;
  for (const lg of TOP) {
    const t = finalRank(G, lg), [a, b, c] = LG[lg].q, w = G.cups[lg + '.c'].win, n = a + (G.C[hold].lg === lg ? 1 : 0), cup = w && G.C[w].lg === lg ? w : 0;
    if (G.C[hold].lg === lg) take('cl', hold);
    for (const id of t) if (E.cl.filter(x => G.C[x].lg === lg).length < n) take('cl', id);
    if (cup && b) take('ws', cup);
    for (const id of t) if (E.ws.filter(x => G.C[x].lg === lg).length < b) take('ws', id);
    for (const id of t) if (E.wt.filter(x => G.C[x].lg === lg).length < c) take('wt', id);
    E.sup[lg] = [t[0], w && w !== t[0] ? w : G.cups[lg + '.c'].ru && G.cups[lg + '.c'].ru !== t[0] ? G.cups[lg + '.c'].ru : t[1]];
  }
  const land = (l, n, k) => clubs(G).filter(c => c.lg === 'eu' && l.includes(c.ct) && !used.has(c.id)).map(c => [c.id, c.rep + rf(0, 5)]).sort((a, b) => b[1] - a[1]).slice(0, n).forEach(x => take(k, x[0]));
  const any = clubs(G).filter(c => c.lg !== 'eu' && c.top && !c.par && !used.has(c.id)).sort((a, b) => b.rep - a.rep); while (E.cl.length < 12) take('cl', any.shift().id); // only if a holder left the four leagues
  land(['SUI'], 1, 'ws'); land(['GER'], 1, 'ws'); land(['SUI', 'AUT'], 4, 'wt'); land(['GER'], 1, 'wt'); land(['ENG'], 1, 'wt');
  const mix = ids => { let best, bs = 99; for (let i = 0; i < 60; i++) { const t = shuffle(ids.slice()); let n = 0; for (let j = 0; j + 1 < t.length; j += 2) if (countryOf(G.C[t[j]]) === countryOf(G.C[t[j + 1]])) n++; if (n < bs) { bs = n; best = t; } } return best; };
  E.ws = mix(E.ws); const wt = E.wt.sort((a, b) => G.C[b].rep - G.C[a].rep); E.wtb = shuffle(wt.slice(0, 5)); E.wt = mix(wt.slice(5));
  const four = new Set([hold, G.cups.ws.ru, G.cups.cl.ru, G.cups.ws.win]); E.cc = [...four]; for (const id of E.cl) if (E.cc.length < 4 && !four.has(id)) E.cc.push(id);
  return E;
}
/** Move clubs up and down. Clubs that leave the playable leagues wait in the pool; unknown ones come in with invented squads. */
function moveClubs(G) {
  const L = ladder(G), put = (id, lg, top, dr) => { const c = G.C[id]; c.lg = lg; c.top = top; c.rep += dr; }, gone = new Set([...L.es, ...L.it, ...L.fr, ...L.pt2]);
  for (const lg of ['es', 'it', 'fr']) for (const id of L[lg]) put(id, lg, false, -1);
  for (const id of L.pt2) put(id, 'pt2', false, -.5); for (const id of L.up) put(id, 'pt', true, 1); for (const id of L.pt) put(id, 'pt2', true, -1.5);
  const comeUp = (lg, n, z) => {
    const src = POOL[lg.slice(0, 2)].filter(k => !G.C[k.id] && (!z || k.z === z)).map(k => ({ id: k.id, rep: k.rep, k }));
    for (const c of clubs(G)) if (!c.top && c.lg === lg && (!z || c.z === z) && !gone.has(c.id) && !(c.par && G.C[c.par].lg === 'pt2')) src.push({ id: c.id, rep: c.rep });
    src.map(x => [x, x.rep + rf(0, 5)]).sort((a, b) => b[1] - a[1]).slice(0, n).forEach(([x]) => { if (x.k) { addClub(G, { ...x.k, st: x.k.st || 'Municipal arena' }, lg); setFinances(G, G.C[x.id]); } G.C[x.id].top = true; if (own(G, x.id)) news(G, `${G.C[x.id].n} back in the ${LG[lg].n}`, 'They play there again next season.', 'win'); });
  };
  for (const lg of ['es', 'it', 'fr']) comeUp(lg, L[lg].length); for (const z of ['N', 'S']) comeUp('pt2', 14 - topClubs(G, 'pt2', z).length, z);
  for (const id of L.pt2) if (G.C[id].par === G.me) news(G, `${G.C[id].n} drop out of the II Divisão`, 'They play no league matches until they are back.', 'bad');
}
export function rollover(G) {
  const rv = review(G), my = me(G), E = qualify(G);
  G.hist.push([G.y, G.me, rv.rk, rv.row.pts, rv.cups.concat(rv.title ? [my.lg] : [], rv.kids)]);
  for (const lg in LG) for (const z of lg === 'pt2' ? ['N', 'S'] : [0]) {
    const t = finalRank(G, lg, z), m = LG[lg].mult; if (!LG[lg].po) G.champs.push([G.y, lg, t[0]]);
    t.forEach((id, i) => ledger(G, id, 'prize', Math.round(((t.length - i) / t.length * 18000 + (i ? 0 : 15000)) * m)));
    t.forEach((id, i) => { const c = G.C[id], best = squad(G, id).slice().sort((a, b) => b.o - a.o).slice(0, 8), av = best.reduce((s, p) => s + p.o, 0) / (best.length || 1); c.rep = clamp(c.rep * .8 + (av + 1) * .2 + (i === 0 ? .4 : i > t.length - 3 ? -.3 : 0), 58, 91); });
  }
  for (const c of clubs(G)) if (c.lg === 'eu' || !c.top) c.rep = clamp(c.rep + rf(-.7, .7), 58, 80);
  moveClubs(G);
  const prev = G.y; G.y++; G.d = Math.max(day(G.y, 8, 1), G.d + 1); dirty();
  // Contracts, ageing and retirement
  for (const k in G.P) {
    const p = G.P[k], a = age(p, G.y);
    if (own(G, p.c) && p.S[0]) (p.H ||= []).push([prev, p.c, p.S[0], p.S[1], p.S[2]]);
    p.S = [0, 0, 0, 0, 0, 0]; p.y = 0; p.s = 0; p.f = 100; p.j = Math.max(0, p.j - 25); p.l = 0;
    if ((a > 35 && rnd() < (a - 35) * .14 + (p.p === 'GK' ? -.18 : 0)) || a > 45 || (a > 31 && p.o < 57)) { if (own(G, p.c)) news(G, `${p.n} retires`, `Hanging up the skates at ${a}.`); delete G.P[k]; continue; }
    if (p.x <= G.y) {
      if (own(G, p.c) && p.c !== G.me && a <= 22) { p.x = G.y + 2; if (p.c !== me(G).j) p.w = wageFor(p); } // the club renews its B team and U19 youngsters
      else if (own(G, p.c)) { news(G, `${p.n} leaves on a free transfer`, 'The contract ran out.', 'bad'); remember(G, p); p.c = 0; }
      else if (p.c && rnd() < .82 && p.o > G.C[p.c].rep - 13) { p.x = G.y + ri(1, 3); p.w = G.C[p.c].lg === 'u19' ? 0 : wageFor(p); } else p.c = 0;
      if (!p.c) p.x = G.y;
    }
  }
  dirty(); restock(G); ageReports(G); setBase(G);
  G.F = []; for (const lg in LG) makeLeague(G, lg);
  makeLeague(G, 'u19'); startCups(G, E); friendlies(G); renumber(G);
  for (const c of clubs(G)) { if (c.lg === 'u19') continue; if (c.id !== G.me) c.bal = Math.round(c.bal * .5 + wealth(c) * .7); const b = c.bal, tk = c.tk; setFinances(G, c); c.bal = b; if (c.id === G.me) c.tk = tk; }
  G.fin = {}; G.offers = [];
  if (rv.down && !LG[rv.lg].sub) return { sacked: 'down' };
  G.conf = clamp(G.conf * .6 + 24 + (rv.met || rv.up ? 14 : -(rv.rk - G.goal.r) * 4) + rv.cups.length * 6, 0, 100);
  if (rv.down) G.conf = clamp(G.conf, 0, 45) + 10;
  if (G.conf < 18) return { sacked: 'board' };
  G.goal = objective(G, my); autoPick(G);
  news(G, `Season ${G.y}/${(G.y + 1) % 100} begins`, `${rv.up ? `Welcome to the ${LG.pt.n}! ` : ''}Board target: ${G.goal.t.toLowerCase()}. The transfer window is open until 15 October.`);
  return {};
}
function restock(G) {
  const room = c => c.lg === 'u19' ? 14 : c.par ? 14 : 13;
  for (const c of clubs(G)) {
    if (c.par) continue;
    const n = c.id === G.me ? 3 : c.j ? 2 : 1, to = G.C[c.j || c.b || c.id], yh = c.id === G.me ? intake(G) : 0;
    for (let i = 0; i < n; i++) { // youth intake; they start in the U19s or the B team where there is one
      const p = invent(G, c, pick(['GK', 'DF', 'DF', 'MF', 'MF', 'MF', 'FW', 'FW', 'FW']), clamp(c.rep - rf(17, 27) + c.yl * 1.2 + yh * .3, 42, 74), ri(16, 18)); p.c = to.id;
      groom(p, c); p.t = clamp(p.t + yh * .35, p.o, 93); if (!c.j) p.w = wageFor(p);
      if (c.id === G.me) news(G, `Academy: ${p.n} promoted`, `${article(age(p, G.y))} ${age(p, G.y)}-year-old ${WHO[p.p]} from ${natName(p.nt)} joins ${to === c ? 'the first-team squad' : to.n}.`);
    }
  }
  dirty();
  for (const c of clubs(G)) if (c.lg === 'u19') { // players who turn 20 leave the U19s
    const top = G.C[c.par], my = top.id === G.me; c.yl = top.yl; c.rep = youthRep(top);
    for (const p of squad(G, c.id).slice()) if (age(p, G.y) > 19 || (!my && p.o > top.rep - 8)) {
      if (my) remember(G, p); p.c = top.b && G.C[top.b].top ? top.b : p.o > top.rep - 17 || (top.b && my) ? top.id : 0; if (p.c) { p.w = wageFor(p); p.x = Math.max(p.x, G.y + 1); } else if (!my) delete G.P[p.i];
      if (my) news(G, p.c ? `${p.n} moves up to ${G.C[p.c].n}` : `${p.n} released`, 'Too old for the U19s now.');
    }
    dirty(); const ids = new Set(squad(G, c.id).map(p => p.i)); fill(G, c, 11, 0, 8); for (const p of squad(G, c.id)) if (!ids.has(p.i)) groom(p, top);
  }
  dirty();
  for (const c of clubs(G)) if (c.par && c.lg !== 'u19') { // B teams: the best move up at computer clubs, the oldest move on
    c.yl = G.C[c.par].yl; const my = c.par === G.me; if (!my) for (const p of squad(G, c.id).slice()) { if (p.o > G.C[c.par].rep - 7) p.c = c.par; else if (age(p, G.y) > 25) p.c = 0; }
    dirty(); const s = squad(G, c.id).slice().sort((a, b) => (my ? (age(b, G.y) > 21) - (age(a, G.y) > 21) : 0) || a.t - b.t);
    while (s.length > room(c) + (my ? 4 : 0)) { const p = s.shift(); p.c = 0; if (my) news(G, `${p.n} leaves ${c.n}`, 'The B team squad was too big, so the club let the player go.'); }
    dirty(); fill(G, c, 11, 0, 7);
  }
  dirty();
  const cs = clubs(G).filter(c => c.id !== G.me && !c.par), size = {}; for (const c of cs) size[c.id] = squad(G, c.id).length;
  for (const p of freeAgents(G).slice().sort((a, b) => b.o - a.o)) {
    const l = cs.filter(c => Math.abs(c.rep - p.o - 2) < 5 && size[c.id] < 12);
    if (l.length && rnd() < .75) { const c = pick(l); p.c = c.id; p.x = G.y + ri(1, 3); p.w = wageFor(p); size[c.id]++; } else if (p.o < 63 || age(p, G.y) > 35) delete G.P[p.i];
  }
  dirty();
  for (const c of clubs(G)) {
    if (c.par) continue; if (c.id === G.me) { const s = squad(G, c.id), g = s.filter(p => p.p === 'GK').length; if (s.length < 10 || g < 2 || s.length - g < 8) fill(G, c, 10, 6, 12); continue; }
    const s = squad(G, c.id).slice().sort((a, b) => (a.o + (a.t - a.o) * .5) - (b.o + (b.t - b.o) * .5)), gk = () => squad(G, c.id).filter(x => x.c === c.id && x.p === 'GK').length; let n = s.length;
    for (const p of s) if (n > 13 && (p.p !== 'GK' || gk() > 2)) { p.c = 0; n--; if (p.o < 63) delete G.P[p.i]; }
    dirty(); fill(G, c, 11, 1, 7);
  }
  dirty();
}
const article = n => (n === 11 || n === 18 ? 'An' : 'A');
export const WHO = { GK: 'goalkeeper', DF: 'defender', MF: 'midfielder', FW: 'forward' };
/** Matchday dates of a league, taken from its real calendar in 2026/27. */
const DAYS = {};
function roundDays(lg, G) {
  if (!DAYS[lg]) {
    if (lg === 'u19') { let d = dayIso('2026-11-08'); DAYS[lg] = []; while (DAYS[lg].length < 18) { if (![50, 57].includes(d - dayIso('2026-11-08') + 1)) DAYS[lg].push(d); d += 7; } }
    else { const n = {}; for (const [d, r] of FIXTURES[lg]) { const x = n[r] ||= {}; x[d] = (x[d] || 0) + 1; } DAYS[lg] = Object.values(n).map(x => dayIso(Object.keys(x).sort((a, b) => x[b] - x[a])[0])).sort((a, b) => a - b); }
  }
  return DAYS[lg].map(d => d + shift(G.y));
}
/** Double round robin on the league's usual calendar. */
function roundRobin(G, lg, ids, q) {
  const t = shuffle(ids.slice()); if (t.length % 2) t.push(null); const n = t.length, half = [], ds = roundDays(lg, G);
  for (let r = 0; r < n - 1; r++) { const m = []; for (let i = 0; i < n / 2; i++) { const a = t[i], b = t[n - 1 - i]; if (a && b) m.push((i ? i % 2 : r % 2) ? [a, b] : [b, a]); } half.push(m); t.splice(1, 0, t.pop()); }
  [...half, ...half.map(m => m.map(([a, b]) => [b, a]))].forEach((m, r, all) => { const d = ds[r], ok = dow(d) === 6 && r < all.length - 2 && (ds[r + 1] || 1e9) - d > 2; shuffle(m).forEach(([h, a], i) => add(G, { d: d + (ok && i > 4 ? 1 : 0), k: lg, r: r + 1, h, a, ...(q ? { q } : {}) })); });
}
function makeLeague(G, lg) { for (const z of lg === 'pt2' ? ['N', 'S'] : [undefined]) roundRobin(G, lg, topClubs(G, lg, z).map(c => c.id), z); }
void GKP; void FORMS;
