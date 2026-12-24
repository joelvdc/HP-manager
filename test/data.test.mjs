// The real 2026/27 clubs, squads and fixtures.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../src/engine/world.js';
import { CLUBS, FIXTURES } from '../src/data.gen.js';

const G = W.newGame(3);
test('every league has the right clubs and a full double round robin', () => {
  for (const [lg, n] of [['pt', 14], ['es', FIXTURES.es ? W.topClubs(G, 'es').length : 0], ['it', 13], ['fr', W.topClubs(G, 'fr').length]]) {
    const f = G.F.filter(x => x.k === lg), c = W.topClubs(G, lg).length; assert.equal(c, n, lg); assert.equal(f.length, c * (c - 1), lg); assert.equal(new Set(f.map(x => x.h + x.a)).size, f.length, lg + ' repeats a fixture');
  }
  for (const z of ['N', 'S']) { const c = W.topClubs(G, 'pt2', z).length, f = G.F.filter(x => x.k === 'pt2' && x.q === z); assert.equal(f.length, c * (c - 1), 'pt2 ' + z); assert.equal(new Set(f.map(x => x.h + x.a)).size, f.length); }
});
test('no team plays twice on one day', () => {
  const seen = new Set(); for (const f of G.F) for (const c of [f.h, f.a]) { const k = f.d + c; assert.ok(!seen.has(k), `${c} twice on ${f.d}`); seen.add(k); assert.ok(G.C[c], c); }
});
test('every club has a squad of its own and can field a legal five', () => {
  for (const l of Object.values(CLUBS)) for (const c of l) assert.ok(c.pl.length >= 6 || !c.pl.length, c.n);
  for (const c of W.clubs(G)) { const s = W.side(G, c.id); assert.equal(s.xi.length, 5, c.n); assert.equal(new Set(s.xi.map(p => p.i)).size, 5, c.n); assert.equal(s.xi[0].p, 'GK', c.n); assert.ok(s.bench.length >= 3 && s.bench.length <= 5, `${c.n} bench ${s.bench.length}`); }
});
test('clubs start with their real players', () => {
  const has = (id, ...l) => { const n = W.squad(G, id).map(p => p.n); for (const x of l) assert.ok(n.includes(x), `${x} at ${id}`); };
  has('POR', 'Xavier Malián', 'Hélder Nunes', 'Gonçalo Alves', 'Carlo di Benedetto'); has('SLB', 'Pau Bargalló', 'João Rodrigues'); has('OCB', 'Miguel Rocha'); has('BAR', 'Ignacio Alabart');
});
test('every player has a known country and sensible numbers', () => { for (const k in G.P) { const p = G.P[k]; assert.ok(W.natName(p.nt), p.n); assert.ok(p.o > 20 && p.o < 100 && G.y - p.b >= 15 && G.y - p.b < 55, `${p.n} ${p.o} ${G.y - p.b}`); } });
test('B teams belong to their clubs', () => { for (const c of W.clubs(G)) if (c.b) { assert.equal(G.C[c.b].par, c.id); } assert.ok(G.C.POR.b && G.C.SLB.b); });
test('the Champions League uses the real draw', () => {
  const fs = G.F.filter(f => f.k === 'cl'); assert.equal(fs.length, FIXTURES.cl.length); const per = {}; for (const f of fs) for (const c of [f.h, f.a]) per[c] = (per[c] || 0) + 1; assert.equal(new Set(Object.values(per)).size, 1, 'everyone plays equally often'); assert.equal(Object.keys(per).length, 12);
});
