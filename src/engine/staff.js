// The manager's own staff, scouting of other clubs' players and the monthly training report.
// Staff skill runs from 1 to 20. Ten changes nothing; every point above or below helps or hurts a little.
import { CLUBS } from '../data.gen.js';
import { ri, rf, clamp, money } from './util.js';
import { randomName, age, GKP, SET, COUNTRY, POSNAME } from './player.js';
import { me, own, squad, news, ledger, clubTeams, countryOf, LG } from './world.js';
import { asking, willJoin } from './market.js';

export const ROLES = { as: 'Assistant manager', fc: 'Fitness coach', ph: 'Physio', sc: 'Chief scout', yh: 'Head of youth' };
const VACANT = 3; // nobody in the job: worse than any normal employee
const norm = c => clamp(Math.round(6 + (c.rep - 62) / 3), 4, 14); // what a club of this size normally has
const hash = (i, s) => (Math.imul((i | 0) * 31 + s * 7919 + 17, 2654435761) >>> 0) / 4294967296; // fixed for each player, so ranges do not jump about
export const skill = (G, k) => G.staff && G.staff[k] ? G.staff[k].r : VACANT;
export const staffWage = (k, r) => Math.round(26 * Math.exp(r * .135) * (k === 'as' ? 1.6 : 1) / 5) * 5;
/** Weekly cost of a normal staff for this club; its fixed income allows for it. */
export const usualStaff = c => Object.keys(ROLES).reduce((s, k) => s + staffWage(k, norm(c)), 0);
export const staffBill = G => Object.values(G.staff || {}).reduce((s, x) => s + (x ? x.w : 0), 0);
const REAL = {}; for (const l of Object.values(CLUBS)) for (const c of l) if (c.as) REAL[c.id] = { as: c.as };
const person = (G, k, r, n) => ({ n: n || randomName(countryOf(me(G))), r, w: staffWage(k, r) });

/** Staff, job market and scouting desk for a manager who has just arrived. The real names are those of season 2026/27. */
export function initStaff(G) {
  const c = me(G), real = REAL[c.id] || {}; G.staff = {};
  for (const k in ROLES) G.staff[k] = person(G, k, clamp(norm(c) + ri(-2, 2), 2, 17), real[k]);
  G.sco ||= { k: {} }; G.sco.jobs = []; G.sco.rs = []; G.trep = null; G.base = {}; setBase(G); seekers(G);
}
/** Three people looking for work in every role. The list is new every month. */
export function seekers(G) {
  const c = me(G); G.cand = {};
  for (const k in ROLES) G.cand[k] = [rf(-4, 0), rf(-1, 3), rf(1, 6)].map(x => person(G, k, clamp(Math.round(norm(c) + x), 1, 20)));
}
export const severance = x => Math.round(x.w * 12);
export function hire(G, k, i) {
  const x = G.cand[k][i], old = G.staff[k], pay = old ? severance(old) : 0; if (!x || me(G).bal < pay) return false;
  if (pay) ledger(G, G.me, 'staff', -pay); G.staff[k] = x; G.cand[k].splice(i, 1);
  if (k === 'sc') G.sco.jobs = G.sco.jobs.slice(0, slots(G)); return true;
}
export function dismiss(G, k) { const x = G.staff[k]; if (!x || me(G).bal < severance(x)) return false; ledger(G, G.me, 'staff', -severance(x)); G.staff[k] = null; if (k === 'sc') G.sco.jobs = []; return true; }

// ---------------------------------------------------------------- what the staff change
export const recovery = G => 1 + (skill(G, 'fc') - 10) * .02;
export const trainingRisk = G => .025 * (1 - (skill(G, 'fc') - 10) * .04);
export const injuryDays = (G, d) => Math.max(1, Math.round(d * (1 - (skill(G, 'ph') - 10) * .025)));
/** Extra growth for one of the manager's players: the assistant trains the first team, the head of youth the others. */
export const growth = (G, p) => p.c === G.me ? (skill(G, 'as') - 10) * .012 : (skill(G, 'yh') - 10) * .018;
export const assistantTalk = G => (skill(G, 'as') - 10) * .1;
export const intake = G => skill(G, 'yh') - 10;
const pct = x => `${Math.abs(Math.round(x * 100))}%`;
/** What the person in this role does for the club, in words. */
export function effect(G, k, r = skill(G, k)) {
  const d = r - 10, more = (x, a, b) => (Math.round(x * 100) ? `${pct(x)} ${x > 0 ? a : b}` : 'at the normal rate');
  if (k === 'as') return `First-team players develop ${more(d * .012, 'faster', 'slower')}. Teams left to your assistant play ${d > 2 ? 'better' : d < -2 ? 'worse' : 'at their usual level'}.`;
  if (k === 'fc') return `Players regain fitness ${more(d * .02, 'faster', 'slower')}. Injuries in hard training: ${d ? `${pct(d * .04)} ${d > 0 ? 'fewer' : 'more'}` : 'the normal number'}.`;
  if (k === 'ph') return d ? `Injuries last ${pct(d * .025)} ${d > 0 ? 'less' : 'longer'}.` : 'Injuries last the normal time.';
  if (k === 'yh') return `B team and U19 players develop ${more(d * .018, 'faster', 'slower')}. ${d > 2 ? 'Better' : d < -2 ? 'Weaker' : 'Normal'} youngsters arrive in July.`;
  return `${slotsFor(r)} scouting jobs at a time, about ${daysFor(r, 'p')} days for one player. Reports are ${errFor(r) < 1 ? 'exact' : errFor(r) < 3 ? 'accurate' : 'rough'}.`;
}

// ---------------------------------------------------------------- scouting
const slotsFor = r => 2 + Math.floor(r / 5), daysFor = (r, t) => Math.round((t === 'p' ? 12 : 17) - r * .4), errFor = r => Math.max(0, Math.round((18 - r) / 5)), potErr = r => clamp(Math.round(13 - r * .5), 3, 12);
export const slots = G => G.staff.sc ? slotsFor(G.staff.sc.r) : 0;
export const scoutDays = (G, t = 'p') => daysFor(skill(G, 'sc'), t);
/** Does the manager see this player's true ratings? Only those of the club. */
export const sees = (G, p) => own(G, p.c);
/** How many points wide the known range of a player's rating is. Zero means exact. */
export function spread(G, p) {
  if (sees(G, p)) return 0; const c = p.c && G.C[p.c], k = G.sco && G.sco.k[p.i];
  const w = clamp(9 - (c && c.lg === me(G).lg ? 3 : 0) - (p.o >= 87 ? 5 : p.o >= 83 ? 3 : p.o >= 79 ? 1 : 0), 2, 9); return k ? Math.min(k[0], w) : w;
}
const band = (v, w, u) => { const lo = Math.round(v) - Math.round(w * u); return [lo, lo + w]; };
export const ratingRange = (G, p) => band(p.o, spread(G, p), hash(p.i, 1));
export const attrRange = (G, p, a) => band(p.a[a], spread(G, p) && spread(G, p) + 2, hash(p.i, 10 + a));
/** The best guess: the middle of what is known. */
export const guess = (G, p) => { const [a, b] = ratingRange(G, p); return a === b ? p.o : (a + b) / 2; };
/** Range for how good a player can become, or null when nobody has looked. Never exact. */
export function potential(G, p) {
  if (age(p, G.y) >= 32) return null; const k = G.sco && G.sco.k[p.i], w = own(G, p.c) ? potErr(skill(G, p.c === G.me ? 'as' : 'yh')) : k ? k[1] : 0; if (!w) return null;
  const u = hash(p.i, 2), now = ratingRange(G, p)[0]; const lo = Math.max(now, Math.round(p.t - w * u)); return [lo, Math.max(lo, Math.min(97, Math.round(p.t + w * (1 - u))))];
}
/** Would a new report tell the club anything? */
export const worthScouting = (G, p) => { const k = G.sco.k[p.i], r = skill(G, 'sc'), old = age(p, G.y) >= 32; return !k ? spread(G, p) > 0 || !old : (spread(G, p) > 0 && errFor(r) < k[0]) || (!old && potErr(r) < k[1]); };
export const scouted = (G, p) => !!(G.sco && G.sco.k[p.i]);
export const scouting = (G, p) => G.sco.jobs.find(j => j.p === p.i);
/** Keep what the club knew about a player who leaves. */
export const remember = (G, p) => { if (G.sco) G.sco.k[p.i] = [0, 4]; };
export function sendScout(G, job) { // {p: player} or a task {pos, ag, nt, lg, max, pri, rep}; empty means any
  if (G.sco.jobs.length >= slots(G) || (job.p && G.sco.jobs.some(j => j.p === job.p))) return false;
  G.sco.jobs.push({ ...job, d: G.d + scoutDays(G, job.p ? 'p' : 'f') }); return true;
}
const learn = (G, p) => { const r = skill(G, 'sc'), k = G.sco.k[p.i]; G.sco.k[p.i] = [Math.min(errFor(r), k ? k[0] : 99), Math.min(potErr(r), k ? k[1] : 99)]; };
const says = (G, p) => { const [a, b] = ratingRange(G, p), t = potential(G, p); return `Rated ${a === b ? a : `${a} to ${b}`}${t ? `, could reach ${t[0] === t[1] ? t[0] : `${t[0]} to ${t[1]}`}` : ''}.`; };
/** Players that fit a scouting task, best first, as the scout judges them. */
function find(G, j) {
  const c = me(G), err = (20 - skill(G, 'sc')) * .25, cap = j.max === -1 ? 1e12 : j.max || Math.max(1000, c.bal), all = [], old = new Set(j.seen);
  for (const k in G.P) {
    const p = G.P[k], pc = p.c && G.C[p.c], a = age(p, G.y), room = j.pri === 1 ? 24 : a <= 21 ? 18 : 10;
    if (old.has(p.i) || own(G, p.c) || (pc && (pc.lg === 'u19')) || (j.pos && p.p !== j.pos) || (j.nt && p.nt !== j.nt) || (j.ag && a > j.ag) || (j.lg === 'free' ? p.c : j.lg && (!pc || pc.lg !== j.lg))) continue;
    if (p.o < c.rep - room || (!j.ag && a > 35) || willJoin(G, p, G.me) || asking(G, p) > cap) continue;
    all.push([p, (j.pri === 1 ? p.t : j.pri === 2 ? p.o : p.o + (a <= 23 ? (p.t - p.o) * .5 : 0)) + rf(-err, err)]);
  }
  return all.sort((a, b) => b[1] - a[1]).slice(0, 6).map(x => x[0]);
}
const REPEAT = 30; // days between two reports of a standing task
export function dayScout(G) {
  for (const j of G.sco.jobs.filter(j => j.d <= G.d)) {
    if (!j.rep) G.sco.jobs.splice(G.sco.jobs.indexOf(j), 1);
    if (j.p) { const p = G.P[j.p]; if (!p || own(G, p.c)) continue; learn(G, p); news(G, `Scout report: ${p.n}`, `${p.c ? G.C[p.c].n : 'Free agent'}. ${says(G, p)}`, 'sco', p.i); continue; }
    const l = find(G, j), { d, rep, seen, ...ask } = j; l.forEach(p => learn(G, p)); void d; void seen;
    if (rep) { j.d = G.d + REPEAT; (j.seen ||= []).push(...l.map(p => p.i)); }
    if (l.length || !rep) { G.sco.rs.unshift({ d: G.d, l: l.map(p => p.i), ask }); G.sco.rs.length = Math.min(G.sco.rs.length, 6); }
    if (l.length || !rep) news(G, `Scouting: ${taskName(G, j)}`, l.length ? `${l.length} ${l.length > 1 ? 'players' : 'player'} worth a look: ${l.slice(0, 3).map(p => p.n).join(', ')}${l.length > 3 ? ' and others' : ''}.` : 'Nobody who fits would join within the budget. Try a wider task.', 'sco');
  }
}
/** A task in words: "Forward, under 25, Argentina, OK Liga". */
export function taskName(G, j) {
  return [j.pos ? POSNAME[j.pos] : 'Any position', j.ag && `under ${j.ag + 1}`, j.nt && COUNTRY[j.nt], j.lg && (j.lg === 'free' ? 'free agents' : LG[j.lg] ? LG[j.lg].n : j.lg), j.max > 0 && `up to ${money(j.max)}`, j.pri === 1 ? 'for the future' : j.pri === 2 ? 'ready now' : ''].filter(Boolean).join(', ');
}
export const cancelJob = (G, i) => G.sco.jobs.splice(i, 1);
/** A year later, old reports are worth less. */
export function ageReports(G) { const k = G.sco.k; for (const i in k) { const x = k[i]; if (!G.P[i] || (x[0] += 2) > 7) delete k[i]; else x[1] = Math.min(12, x[1] + 2); } for (const r of G.sco.rs) r.l = r.l.filter(i => G.P[i]); }

// ---------------------------------------------------------------- monthly report
const mineAll = G => clubTeams(G).flatMap(([, id]) => squad(G, id));
export function setBase(G) { G.base = {}; for (const p of mineAll(G)) G.base[p.i] = p.o; }
export const snapshot = G => mineAll(G).map(p => [p, p.o, p.a.slice()]);
export function report(G, snap) {
  const l = snap.map(([p, o, a]) => {
    G.base[p.i] ??= o; let b = 0, bd = 0; p.a.forEach((v, i) => { if (i !== SET && (i === GKP) !== (p.p === 'GK')) return; if (Math.abs(v - a[i]) > Math.abs(bd)) { bd = v - a[i]; b = i; } });
    return [p.i, Math.round((p.o - o) * 100) / 100, b, Math.round(bd * 100) / 100];
  }).sort((a, b) => b[1] - a[1]);
  G.trep = { d: G.d - 1, l }; const n = x => G.P[x[0]].n, up = l.filter(x => x[1] >= .05).slice(0, 3), dn = l.filter(x => x[1] <= -.05).slice(-3).reverse();
  news(G, 'Monthly training report', `${up.length ? `Most improved: ${up.map(n).join(', ')}.` : 'Nobody improved much.'}${dn.length ? ` Losing ground: ${dn.map(n).join(', ')}.` : ''}`, 'rep');
}
