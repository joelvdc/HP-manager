// Saving, job offers and several years (scores drawn at random to keep it quick).
import test from 'node:test';
import assert from 'node:assert/strict';
import { R } from '../src/engine/util.js';
import * as W from '../src/engine/world.js';
import * as M from '../src/engine/market.js';
import { save, load } from '../src/ui/store.js';

const box = {}; globalThis.localStorage = { getItem: k => box[k] ?? null, setItem: (k, v) => { box[k] = String(v); } };
const day = G => { for (const f of W.todays(G)) W.commit(G, f, W.simOne(G, f)); W.endOfDay(G); W.nextDay(G); M.marketDay(G); };
const rush = G => { let n = 0; while (!W.seasonOver(G)) { for (const f of W.todays(G)) W.quick(G, f); W.endOfDay(G); W.nextDay(G); assert.ok(++n < 420, 'season never ends'); } };

test('saving and loading continues the career', () => {
  const G = W.newGame(2); W.takeJob(G, 'SCP', 'Test'); for (let i = 0; i < 40; i++) day(G);
  assert.ok(save(G)); const H = load(); assert.ok(H); assert.equal(H.me, 'SCP'); assert.equal(H.d, G.d); assert.equal(H.F.length, G.F.length); const s = R.s; day(H); assert.notEqual(R.s, s); assert.equal(H.d, G.d + 1);
});
test('a sacked manager always gets other clubs to choose from', () => {
  const G = W.newGame(6); for (const lg of Object.keys(W.LG)) for (const c of W.topClubs(G, lg).filter(c => !c.par)) { const j = W.jobOffers(G, c.id); assert.ok(j.length >= 2, `${c.n} ${j}`); assert.ok(!j.includes(c.id)); }
});
test('five years fit the calendar', () => {
  const G = W.newGame(4); W.takeJob(G, 'TUR', 'Test');
  for (let s = 0; s < 5; s++) {
    rush(G); const by = {}; for (const f of G.F) for (const id of [f.h, f.a]) (by[id] ||= []).push(f.d); for (const id in by) assert.equal(new Set(by[id]).size, by[id].length, `${id} plays twice on one day in ${G.y}`);
    for (const k of ['cl', 'ws', 'wt', 'cc', 'pt.c', 'es.c', 'it.c', 'fr.c', 'pt.p', 'es.p', 'it.p']) assert.ok(G.cups[k] && G.cups[k].win, `${k} ${G.y}`);
    for (const id in W.EU) for (const f of G.F.filter(f => f.k === id)) assert.ok(G.C[f.h] && G.C[f.a]);
    const r = W.rollover(G); if (r.sacked) W.takeJob(G, W.jobOffers(G, G.me)[0]);
  }
  assert.equal(G.y, 2031);
});
test('play-off series stop as soon as one side has won enough', () => {
  const G = W.newGame(12); W.takeJob(G, 'POR', 'Test'); rush(G);
  for (const k of ['pt.p', 'es.p', 'it.p']) { const S = {}; for (const f of G.F.filter(f => f.k === k)) (S[f.r + '-' + f.sr] ||= []).push(f); for (const s of Object.values(S)) { const w = {}; for (const f of s) { const x = W.winner(G, f); w[x] = (w[x] || 0) + 1; } const m = Math.max(...Object.values(w)), n = W.serOf(k)[s[0].r - 1].n; assert.equal(m, Math.ceil(n / 2), `${k} best of ${n}`); assert.ok(s.length <= n); } }
});
test('taking charge of the U19s adds their matches, and everything can be delegated', () => {
  const G = W.newGame(8); W.takeJob(G, 'POR', 'Test'); const n = G.F.filter(f => W.mySide(G, f)).length; G.ctl.j = 1; assert.ok(G.F.filter(f => W.mySide(G, f)).length > n + 10); G.ctl.a = G.ctl.j = 0; assert.equal(W.myMatch(G), undefined); assert.ok(W.nextMatch(G)); for (let i = 0; i < 30; i++) day(G);
  assert.ok(G.F.some(f => f.s && (f.h === 'POR' || f.a === 'POR')));
});
test('a direct red card brings a ban, a third blue card in a match does not', () => {
  const G = W.newGame(3); W.takeJob(G, 'POR', 'Test'); const f = G.F.find(x => x.k === 'pt' && x.h === 'POR'), m = W.makeMatch(G, f); m.run();
  const all = m.all(0), [a, b, c] = all.filter(u => u.sec && u.p.p !== 'GK'); for (const u of all) { u.red = u.bc = u.inj = 0; u.p.s = u.p.y = 0; }
  a.red = 1; a.bc = 3; b.red = 2; c.p.y = 2; c.red = 1; c.bc = 3; G.inbox = []; W.commit(G, f, m);
  assert.equal(G.P[a.p.i].s, 0, 'third blue card'); assert.equal(G.P[b.p.i].s, 2, 'direct red card'); assert.equal(G.P[c.p.i].s, 1, 'too many blue cards over the season');
  assert.equal(G.inbox.filter(n => /suspended/.test(n.t)).length, 2);
});
test('captains: chosen, replaced when they leave, and kept in an old save', () => {
  const G = W.newGame(6); W.takeJob(G, 'POR', 'Test'); assert.equal(G.C.POR.cp, undefined); const [a, b, c] = W.captains(G, 'POR'), pa = G.P[a]; day(G); assert.deepEqual(G.C.POR.cp, [a, b]); // as after loading a save without captains
  assert.ok(W.topClubs(G).every(x => x.cp && x.cp.every(i => G.P[i].c === x.id)));
  pa.m = 70; assert.equal(W.setCaptain(G, c, 1), null); assert.deepEqual(G.C.POR.cp, [a, c]); assert.equal(pa.m, 70);
  assert.equal(W.setCaptain(G, c, 0), pa); assert.deepEqual(G.C.POR.cp, [c, a]); assert.equal(pa.m, 65); assert.equal(W.setCaptain(G, c, 0), null);
  W.setCaptain(G, b, 0); assert.deepEqual(G.C.POR.cp, [b, a]); M.move(G, G.P[b], 'SLB', 100, 200, 3); assert.equal(W.captains(G, 'POR')[0], a); day(G); assert.equal(G.C.POR.cp[0], a); assert.ok(G.inbox.some(n => /new captain/.test(n.t)));
  pa.b = G.y - 33; pa.m = 80; assert.ok(W.steady(G, 'POR') > .9); pa.b = G.y - 19; assert.equal(W.steady(G, 'POR'), 0);
});
test('contracts, transfers and releases keep squads and money right', () => {
  const G = W.newGame(8); W.takeJob(G, 'POR', 'Test'); const p = W.squad(G, 'OEI')[3], b = W.me(G).bal; M.move(G, p, 'POR', 5000, 200, 3); assert.equal(p.c, 'POR'); assert.equal(Math.round(W.me(G).bal), Math.round(b - 5000)); const pay = M.payoff(G, p); assert.ok(pay > 0); M.release(G, p); assert.equal(p.c, 0); assert.equal(Math.round(W.me(G).bal), Math.round(b - 5000 - pay)); assert.ok(W.freeAgents(G).includes(p));
});
