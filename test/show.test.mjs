// The 2D match and the commentary: they may only tell what the engine decided.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../src/engine/world.js';
import { Match } from '../src/engine/match.js';
import { MatchView } from '../src/ui/matchview.js';
import { Show, touch } from '../src/ui/story.js';

const G = W.newGame(4), make = (a, b, opt) => new Match([W.side(G, a), W.side(G, b)], opt);
const state = m => JSON.stringify([m.score, m.sec, m.half, m.pause, m.done, m.poss, m.bx, m.by, m.pens, m.ev.length, m.goals.length, m.T.map(T => [T.L.map(u => [u.p.i, u.k]), T.B.map(u => u.p.i), T.short.map(s => [s.end, s.k]), T.fouls, T.pull, T.to, T.st, T.tac]), [0, 1].map(t => m.all(t).map(u => [u.p.i, u.k, u.f, u.e, u.r, u.g, u.a, u.box, u.bc, u.red, u.inj]).sort((a, b) => a[0] - b[0]))]);
/** Play a match on the rink; `each` is called after every moment. */
function show(m, mode, each = () => {}) {
  const said = [], goals = [], v = new MatchView(m, ['#0000ff', '#ff0000']), s = new Show(m, mode, v, { line: l => said.push(l), goal: e => goals.push(e) });
  for (let i = 0; i < 2e5; i++) { const r = s.tick(.05); if (r === 'done') return { s, v, said, goals }; if (r) { s.hold(); m.resume(); s.release(); } each(s, v); }
  assert.fail('the match never ends');
}
test('a saved moment comes back exactly, whatever happened since', () => {
  for (let i = 0; i < 12; i++) {
    const m = make('POR', 'OCB', { knockout: 1 }); m.rec = true; for (let n = 0; n < 60 + i * 60 && !m.done; n++) { if (m.pause) m.resume(); m.step(); }
    const s = m.save(), before = state(m); for (let n = 0; n < 150 && !m.done; n++) { if (m.pause) m.resume(); m.step(); } m.load(s); assert.equal(state(m), before); m.run(); m.load(s); assert.equal(state(m), before);
  }
});
for (const mode of ['2d', 'key', 'txt']) test(`every goal is told once and the figures stay on the rink (${mode})`, () => {
  for (let i = 0; i < 3; i++) {
    const m = make('POR', i ? 'SLB' : 'UDO', i === 2 ? { knockout: 1 } : {}); m.T[0].ai = i === 1; let last = 0;
    const { s, said, goals } = show(m, mode, (s, v) => {
      assert.ok(s.seen.sec >= last, 'the clock never runs back'); last = s.seen.sec; if (!s.rink) return;
      for (const t of [0, 1]) { const T = v.team(t); assert.ok(T.length >= 3 && T.length <= 5); assert.equal(new Set(T).size, T.length); for (const a of T) assert.ok(a.x >= 0 && a.x <= 40 && a.y >= 0 && a.y <= 20, `${a.x} ${a.y}`); }
      assert.ok(Number.isFinite(v.b.x + v.b.y + v.b.z));
    });
    assert.equal(goals.length, m.goals.length); assert.deepEqual(s.seen.score, m.score); assert.equal(said.filter(l => l.k === 'goal').length, m.goals.length); assert.ok(said.every(l => l.txt && !/undefined|\{/.test(l.txt)));
  }
});
test('the teams change ends at half-time and go back for extra time', () => {
  const seen = {}, m = make('POR', 'BAR', { neutral: 1, knockout: 1 }); show(m, '2d', (s, v) => { if (s.cur && !v.reveal && s.cur.kind !== 'whistle' && s.cur.half) (seen[s.cur.half] ??= new Set()).add(v.flip); });
  for (const h in seen) assert.deepEqual([...seen[h]], [h % 2 === 0], `half ${h}`); assert.ok(seen[1] && seen[2]);
});
test('play goes on after a shot that stays out', () => {
  let n = 0, still = 0, px = 0, py = 0, w = null;
  for (let i = 0; i < 6; i++) { const m = make('POR', 'BAR'); show(m, '2d', (s, v) => {
    const f = s.cur, h = f && f.shot; if (h && !f.so && h.res !== 'goal' && v.reveal && (!w || w.f !== f)) { w = { f, t: 0 }; n++; if (h.res !== 'save') assert.notEqual(f.h.p.p, 'GK', 'the goalkeeper does not pick up a ball that missed the goal'); }
    if (w && (w.t += .05) < 3 && !v.dead && Math.hypot(v.b.x - px, v.b.y - py) < .05) still += .05; px = v.b.x; py = v.b.y;
  }); }
  assert.ok(n > 200); assert.ok(still / n < .3, `the ball lies still for ${still / n} s after a shot`);
});
test('changes made while the view is ahead count from the moment shown', () => {
  for (const mode of ['2d', 'key', 'txt']) {
    const m = make('POR', 'SLB'), v = new MatchView(m, ['#0000ff', '#ff0000']), said = [], s = new Show(m, mode, v, { line: l => said.push(l), goal() {} }); m.T[0].tac.rot = 3; let n = 0;
    for (let i = 0; i < 40000 && n < 12; i++) {
      const r = s.tick(.05); if (r === 'done') break; if (r) { s.hold(); m.resume(); s.release(); continue; } if (i % 900) continue;
      s.hold(); assert.ok(m.sec - s.seen.sec < 40, `${m.sec - s.seen.sec} seconds ahead`); const T = m.T[0], on = T.L.find(u => u.k > 0), off = T.B.find(u => u.p.p !== 'GK' && m.fit(u)); if (on && off) { m.sub(0, on, off, true); n++; } s.release(); assert.ok(!off || said.some(l => l.k === 'sub'));
    }
    assert.ok(n > 5); m.run();
  }
});
test('a shoot-out is shown attempt by attempt', () => {
  let n = 0; for (let i = 0; i < 80 && n < 3; i++) { const m = make('BAR', 'POR', { neutral: 1, knockout: 1 }); let f = []; while (!m.done) { if (m.pause) m.resume(); f = touch(m); } if (!m.pens) continue; n++; const so = f.filter(x => x.so); assert.ok(so.length >= 6 && f.length === so.length + 1); assert.equal(so.filter(x => x.shot.res === 'goal' && !x.t).length, m.pens[0]); assert.ok(so.every(x => x.L0[x.t].L.some(([u]) => u === x.h0))); } assert.ok(n);
});
test('players with the same surname are told apart', () => { const m = make('POR', 'SLB'), a = m.T[0].L[1], b = m.T[1].L[1]; assert.equal(m.nm({ p: { n: 'Solo' } }), 'Solo'); m.twins.add(a.p.n.split(' ').slice(1).join(' ')); assert.match(m.nm(a), /^\p{L}\. /u); assert.ok(b); });
