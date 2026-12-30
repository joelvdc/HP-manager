// Shirt numbers: real ones at the start, fixed during the season, always one player per number.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, takeJob, squad, clubs, nextDay, todays, makeMatch, commit, endOfDay, migrate, rollover, seasonOver, clubTeams } from '../src/engine/world.js';
import * as N from '../src/engine/numbers.js';
import { move, release } from '../src/engine/market.js';

const by = (G, n, c) => Object.values(G.P).find(p => p.n === n && (!c || p.c === c));
/** Everyone in a club has a number from 1 to 99, and no two teammates share one. */
function sound(G) {
  for (const c of clubs(G)) { const s = squad(G, c.id), v = s.map(p => N.numberOf(G, p)); assert.equal(new Set(v).size, s.length, `${c.n} has a number twice`); assert.ok(v.every(x => Number.isInteger(x) && x >= 1 && x <= 99), c.n); assert.equal(Object.keys(c.nos || {}).length, s.length, c.n); }
}
const day = G => { for (const f of todays(G)) commit(G, f, makeMatch(G, f).run()); endOfDay(G); nextDay(G); };

test('the season begins with the real numbers', () => {
  const G = newGame(5); takeJob(G, 'POR', 'x'); sound(G);
  for (const [n, v] of [['Xavier Malián', 1], ['Gonçalo Alves', 77], ['Hélder Nunes', 78], ['Carlo di Benedetto', 19]]) assert.equal(N.numberOf(G, by(G, n, 'POR')), v, n);
});

test('numbers change before the first match and then stay', () => {
  const G = newGame(6); takeJob(G, 'POR', 'x'); const a = by(G, 'Gonçalo Alves', 'POR'), b = by(G, 'Hélder Nunes', 'POR');
  assert.equal(N.setNumber(G, a, 78), b, 'they swap'); assert.equal(N.numberOf(G, b), 77); assert.equal(N.setNumber(G, b, 8), b); sound(G);
  for (const v of [0, 100, NaN]) assert.equal(N.setNumber(G, a, v), null); assert.equal(N.setNumber(G, squad(G, 'SLB')[0], 55), null, 'not my club');
  for (let i = 0; i < 60 && N.preseason(G, 'POR'); i++) day(G); assert.ok(!N.preseason(G, 'POR'));
  assert.equal(N.setNumber(G, a, 41), null); assert.equal(N.numberOf(G, a), 78); sound(G);
  // A signing gets a number at once, and may change it until the first match.
  const p = squad(G, 'BAR').find(p => p.p === 'FW'); move(G, p, 'POR', 0, 5, 2); const v = N.numberOf(G, p); assert.ok(v > 0); sound(G);
  assert.ok(G.inbox.some(n => n.t === `${p.n} takes number ${v}`)); assert.equal(N.setNumber(G, p, 78), null, 'taken by someone who may not change');
  assert.equal(N.setNumber(G, p, 88), p); N.wore(G.C.POR, new Set([p.i])); assert.equal(N.setNumber(G, p, 89), null); assert.equal(N.numberOf(G, p), 88);
  release(G, p); assert.equal(N.numberOf(G, p), 0); sound(G);
});

test('a whole season and the next one keep the numbers in order', () => {
  const G = newGame(7); takeJob(G, 'POR', 'x'); for (let i = 0; i < 400 && !seasonOver(G); i++) { day(G); if (i % 40 === 0) sound(G); }
  const was = Object.fromEntries(squad(G, 'POR').map(p => [p.i, N.numberOf(G, p)])); rollover(G); sound(G);
  for (const p of squad(G, 'POR')) if (was[p.i]) assert.equal(N.numberOf(G, p), was[p.i], `${p.n} keeps the number`);
  assert.ok(N.canNumber(G, squad(G, 'POR')[0]));
});

test('an older career gets the real numbers, and its manager may still choose', () => {
  let G = newGame(8); takeJob(G, 'POR', 'x'); for (let i = 0; i < 60 && N.preseason(G, 'POR'); i++) day(G);
  const i = by(G, 'Gonçalo Alves', 'POR').i, far = squad(G, 'SLB')[0]; move(G, far, 'REU', 0, 5, 2);
  delete G.no1; for (const k in G.C) { delete G.C[k].nos; delete G.C[k].nw; }
  G = migrate(JSON.parse(JSON.stringify(G))); sound(G); assert.equal(N.numberOf(G, G.P[i]), 77); assert.equal(G.inbox[0].t, 'Shirt numbers');
  for (const [, id] of clubTeams(G)) for (const p of squad(G, id)) assert.ok(N.canNumber(G, p));
  assert.equal(N.setNumber(G, G.P[i], 9) === null, false); const again = JSON.stringify(G); migrate(G); assert.equal(JSON.stringify(G), again, 'only once');
});

test('the players on the rink wear their own numbers', () => {
  const G = newGame(9); takeJob(G, 'POR', 'x'); const f = G.F.find(f => f.h === 'POR' && f.k === 'pt'), m = makeMatch(G, f);
  for (let t = 0; t < 2; t++) for (const u of m.all(t)) assert.equal(m.T[t].nos[u.p.i], N.numberOf(G, u.p));
});
