// Staff, separate training, the monthly report and scouting.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../src/engine/world.js';
import * as M from '../src/engine/market.js';
import * as S from '../src/engine/staff.js';
import { R } from '../src/engine/util.js';

const start = (id = 'POR', seed = 8) => { const G = W.newGame(seed); W.takeJob(G, id, 'Test'); return G; };
const days = (G, n) => { for (let i = 0; i < n; i++) { for (const f of W.todays(G)) W.quick(G, f); W.endOfDay(G); W.nextDay(G); } };
const all = (G, r) => { for (const k in S.ROLES) G.staff[k] = { n: 'Test', r, w: 1 }; };
const teams = G => W.clubTeams(G).map(x => x[1]);

test('a club starts with a full staff and pays them', () => {
  const G = start(); assert.ok(G.staff.as.n);
  for (const k in S.ROLES) { assert.ok(G.staff[k].r >= 1 && G.staff[k].r <= 20); assert.equal(G.cand[k].length, 3); }
  days(G, 7); assert.ok(Math.abs(G.fin.staff + S.staffBill(G)) <= 1);
});
test('hiring replaces the old employee for a pay-off, and an empty job is allowed', () => {
  const G = start(), x = G.cand.ph[2], pay = S.severance(G.staff.ph), b = W.me(G).bal; assert.ok(S.hire(G, 'ph', 2)); assert.equal(G.staff.ph, x); assert.equal(Math.round(W.me(G).bal), Math.round(b - pay)); assert.equal(G.cand.ph.length, 2);
  assert.ok(S.dismiss(G, 'ph')); assert.equal(G.staff.ph, null); assert.ok(S.injuryDays(G, 40) > 40); W.me(G).bal = 0; assert.ok(!S.hire(G, 'as', 0)); days(G, 35); for (const k in S.ROLES) assert.ok(S.effect(G, k));
});
test('better staff develop more, heal faster and bring better youngsters', () => {
  const run = (r, id = 'POR') => { const G = start(id); all(G, r); R.s = 5; const ps = teams(G).flatMap(id => W.squad(G, id)).filter(p => p.b > 2001), a = ps.reduce((s, p) => s + p.o, 0); for (let i = 0; i < 8; i++) W.develop(G); return { up: (ps.reduce((s, p) => s + p.o, 0) - a) / ps.length, G }; };
  const lo = run(2).up, mid = run(10).up, hi = run(18).up; assert.ok(lo < mid && mid < hi, `${lo} ${mid} ${hi}`); assert.ok(hi / lo < 2, 'staff help but do not decide everything');
  const G = start(); all(G, 18); assert.ok(S.injuryDays(G, 40) <= 32); assert.ok(S.recovery(G) > 1.1);
});
test('each team has its own training', () => {
  const G = start(), [a, b, j] = teams(G); G.C[b].inten = 2; G.C[j].inten = 0; for (const id of [a, b, j]) for (const p of W.squad(G, id)) { p.f = 40; p.j = 0; p.a[5] = 60; }
  G.F = []; W.nextDay(G); const f = id => W.squad(G, id)[0].f; assert.ok(f(b) < f(a) && f(a) < f(j), `${f(b)} ${f(a)} ${f(j)}`);
});
test('the monthly report lists every player and matches the real change', () => {
  const G = start(), before = {}; for (const id of teams(G)) for (const p of W.squad(G, id)) before[p.i] = p.o;
  days(G, 31 + 5); assert.ok(G.trep); assert.ok(G.inbox.some(n => n.k === 'rep')); assert.ok(G.trep.l.length > 18);
  for (const [i, d] of G.trep.l) if (before[i] && G.P[i]) assert.ok(Math.abs(G.P[i].o - before[i] - d) < .02, G.P[i].n);
  for (let i = 1; i < G.trep.l.length; i++) assert.ok(G.trep.l[i - 1][1] >= G.trep.l[i][1]);
});
test('ratings elsewhere are uncertain until a scout has been', () => {
  const G = start(), p = W.squad(G, 'BAR').slice().sort((a, b) => a.o - b.o)[2], q = W.squad(G, 'POR')[0];
  assert.equal(S.spread(G, q), 0); assert.ok(S.potential(G, W.squad(G, 'PORJ')[0])); const w = S.spread(G, p); assert.ok(w >= 2); assert.equal(S.potential(G, p), null);
  let ok = 0, n = 0; for (const k in G.P) { const x = G.P[k]; if (S.sees(G, x)) continue; const [a, b] = S.ratingRange(G, x); n++; assert.ok(x.o >= a - .51 && x.o <= b + .51, `${x.n} ${x.o} not in ${a}-${b}`); ok += b > a; } assert.ok(ok / n > .99);
  assert.ok(S.sendScout(G, { p: p.i })); assert.ok(!S.sendScout(G, { p: p.i }), 'not twice'); days(G, 14); assert.ok(S.scouted(G, p)); assert.ok(S.spread(G, p) < w); const t = S.potential(G, p); assert.ok(t && t[1] >= t[0]); assert.ok(G.inbox.some(n => n.k === 'sco' && n.data === p.i));
  const had = S.spread(G, p); S.ageReports(G); assert.ok(S.spread(G, p) >= had);
});
test('a scouting trip finds players the club can afford', () => {
  const G = start(); assert.ok(S.sendScout(G, { pos: 'FW', lg: '', ag: 24 })); days(G, 20); const l = G.sco.rs[0].l.map(i => G.P[i]); assert.ok(l.length); for (const p of l) { assert.equal(p.p, 'FW'); assert.ok(G.y - p.b <= 25); assert.ok(!W.own(G, p.c)); assert.ok(S.scouted(G, p)); assert.ok(M.asking(G, p) < W.me(G).bal * 1.6); }
});
test('a task can ask for position, age, nationality, league and price, and can repeat', () => {
  const G = start(); all(G, 15); W.me(G).bal = 200000; const base = { pos: 'DF', ag: 24, nt: '', lg: '', max: 0, pri: 0, rep: 1 }; assert.ok(S.sendScout(G, base)); assert.ok(S.sendScout(G, { ...base, pos: '', nt: 'ESP', rep: 0 })); assert.ok(S.sendScout(G, { ...base, pos: '', lg: 'pt', max: 40000, pri: 1, rep: 0 }));
  assert.equal(S.taskName(G, { ...base, nt: 'ESP' }), 'Defender, under 25, Spain'); days(G, 13);
  const ps = f => { const r = G.sco.rs.find(f); assert.ok(r && r.l.length); return r.l.map(i => G.P[i]); };
  for (const p of ps(r => r.ask.pos === 'DF')) { assert.equal(p.p, 'DF'); assert.ok(G.y - p.b < 25); } for (const p of ps(r => r.ask.nt)) assert.equal(p.nt, 'ESP'); for (const p of ps(r => r.ask.lg)) assert.equal(G.C[p.c].lg, 'pt');
  assert.equal(G.sco.jobs.length, 1, 'the standing task goes on'); const first = new Set(ps(r => r.ask.pos === 'DF').map(p => p.i)); days(G, 31); assert.ok(!G.sco.rs[0].l.some(i => first.has(i)), 'new names'); S.cancelJob(G, 0); assert.equal(G.sco.jobs.length, 0);
});
test('a former player is still known, and a new job brings a new staff', () => {
  const G = start(), p = W.squad(G, 'POR')[2]; W.takeJob(G, 'HCB'); assert.ok(S.scouted(G, p)); assert.equal(S.spread(G, p), 0); assert.equal(G.sco.jobs.length, 0);
});
