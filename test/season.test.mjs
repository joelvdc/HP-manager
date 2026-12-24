// One full season with every match played, the summer break and the start of the next one.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../src/engine/world.js';
import * as M from '../src/engine/market.js';

const day = G => { for (const f of W.todays(G)) W.commit(G, f, W.simOne(G, f)); W.endOfDay(G); W.nextDay(G); M.marketDay(G); };
test('a season finishes, awards every trophy and rolls over', () => {
  const G = W.newGame(9); W.takeJob(G, 'POR', 'Test');
  for (let n = 0; !W.seasonOver(G); n++) { assert.ok(n < 400, 'season never ends'); day(G); }
  for (const lg of Object.keys(W.LG)) for (const z of lg === 'pt2' ? ['N', 'S'] : [0]) { const t = W.table(G, lg, z); for (const r of t) assert.equal(r.w + r.d + r.l, 2 * (t.length - 1), r.id); }
  for (const k in G.cups) assert.ok(G.cups[k].win, k);
  const old = Object.fromEntries(Object.keys(W.LG).map(lg => [lg, W.topClubs(G, lg).map(c => c.id)])), rv = W.review(G); assert.ok(rv.rk >= 1 && rv.rk <= 14);
  assert.ok(rv.scorer.S[1] > 30 && rv.scorer.S[1] < 90, `top scorer ${rv.scorer.S[1]}`);
  const r = W.rollover(G); if (r.sacked) W.takeJob(G, W.jobOffers(G, 'POR')[0]); assert.equal(G.y, 2027);
  assert.ok(W.topClubs(G, 'pt').every(c => !c.par), 'a B team reached the top league');
  for (const lg of Object.keys(W.LG)) { const now = W.topClubs(G, lg).map(c => c.id); assert.equal(now.length, old[lg].length, lg); assert.ok(now.some(x => !old[lg].includes(x)), lg + ' has new clubs'); assert.ok(now.filter(x => old[lg].includes(x)).length >= now.length * .6, lg); }
  for (const c of W.clubs(G)) { const s = W.squad(G, c.id); assert.ok(s.length >= 7, `${c.n} has ${s.length}`); assert.ok(s.some(p => p.p === 'GK'), c.n); }
  for (let i = 0; i < 70; i++) day(G); assert.ok(G.F.some(f => f.s));
});
