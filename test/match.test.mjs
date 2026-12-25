// The match engine: rules and realistic numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../src/engine/world.js';
import { Match } from '../src/engine/match.js';

const G = W.newGame(4);
const make = (a, b, opt) => new Match([W.side(G, a), W.side(G, b)], opt), play = (a, b, opt) => make(a, b, opt).run();
test('the vice-captain takes over when the captain is sent off or injured, not when resting', () => {
  let n = 0; for (let i = 0; i < 6; i++) {
    const m = make('POR', 'SLB'), [a, b] = m.T[0].cp, u = x => m.all(0).find(z => z.p.i === x); if (!u(a) || !u(b)) continue; n++; assert.equal(m.captain(0), a);
    if (i % 2 === 0 && u(a).k > 0) { m.sub(0, u(a), m.T[0].B.find(z => z.p.p !== 'GK')); assert.equal(m.captain(0), a); }
    if (i % 2 && u(a).k >= 0) m.injure(0, u(a)); else { const was = m.captain(0); u(a).out = 'red'; m.armband(0, was); }
    assert.equal(m.captain(0), b); assert.equal(m.ev[m.ev.length - 1].k, 'cap'); m.run(); assert.equal(m.ev.filter(e => e.k === 'red' || e.k === 'inj' || e.k === 'cap').length > 0, true);
  } assert.ok(n);
});
test('a match ends with consistent numbers', () => {
  for (let i = 0; i < 40; i++) {
    const m = play('POR', 'SLB'); assert.equal(m.goals.length, m.score[0] + m.score[1]);
    for (const t of [0, 1]) {
      const T = m.T[t]; assert.equal(m.all(t).reduce((s, u) => s + u.g, 0), m.score[t]);
      assert.ok(T.st.on <= T.st.sh && T.st.ok <= T.st.pa && T.st.penG <= T.st.pen && T.st.dfhG <= T.st.dfh);
      assert.ok(T.L.length <= 5 && T.L.length >= 3); assert.ok(m.all(t).length <= 10);
    }
  }
});
test('nobody is on the rink twice, and a suspended team plays short', () => {
  let short = 0;
  for (let i = 0; i < 12; i++) {
    const m = make('POR', 'OCB');
    while (!m.done) {
      if (m.pause) m.resume(); m.step();
      for (const t of [0, 1]) { const T = m.T[t], n = T.short.length ? 4 : 5; /* a second suspension waits for the first to end (article 31) */ if (T.short.length) short++; assert.ok(T.L.length <= 5); if (!m.done) assert.equal(T.L.length, n, `${T.L.length} skaters with ${T.short.length} suspensions`); assert.equal(new Set(m.all(t).map(u => u.p.i)).size, m.all(t).length); for (const u of T.L) assert.ok(!u.red && !(u.box > m.sec), 'a suspended player is on the rink'); }
    }
  }
  assert.ok(short > 20, 'suspensions do happen');
});
test('the tenth team foul and every fifth after it give a direct free hit', () => {
  let n = 0; for (let i = 0; i < 60; i++) { const m = play('SCP', 'UDO'); for (const t of [0, 1]) { const f = m.T[t].fouls; if (f >= 10) { n++; assert.ok(m.T[1 - t].st.dfh >= 1 + Math.floor((f - 10) / 5), `${f} fouls, ${m.T[1 - t].st.dfh} free hits`); } } } assert.ok(n > 5);
});
test('the stronger side usually wins and scoring is realistic', () => {
  let w = 0, l = 0, g = 0; const N = 250;
  for (let i = 0; i < N; i++) { const m = play('POR', 'OEI'); g += m.score[0] + m.score[1]; m.score[0] > m.score[1] ? w++ : m.score[0] < m.score[1] && l++; }
  assert.ok(w / N > .68, `wins ${w / N}`); assert.ok(l / N < .18, `losses ${l / N}`); assert.ok(g / N > 4.8 && g / N < 8.8, `goals ${g / N}`);
});
test('a knockout match always has a winner', () => {
  let et = 0, pn = 0; for (let i = 0; i < 60; i++) { const m = play('BAR', 'POR', { neutral: 1, knockout: 1 }); if (m.half > 2) et++; if (m.pens) { pn++; assert.notEqual(m.pens[0], m.pens[1]); assert.equal(m.score[0], m.score[1]); } else assert.notEqual(m.score[0], m.score[1]); } assert.ok(et && pn);
});
test('the manager can substitute, swap and call time-outs', () => {
  const m = make('POR', 'SLB'), T = m.T[0]; for (let i = 0; i < 60; i++) m.step();
  assert.ok(m.timeout(0) && m.timeout(0) && !m.timeout(0), 'two time-outs a half');
  const on = T.L.find(u => u.p.p !== 'GK'), off = T.B.find(u => u.p.p !== 'GK' && m.fit(u)); m.sub(0, on, off, true); assert.ok(T.L.includes(off) && T.B.includes(on));
  const [a, b] = T.L.filter(u => u.k > 0), k = [a.k, b.k]; m.swap(0, a, b); assert.deepEqual([b.k, a.k], k); m.run(); assert.ok(m.done);
});
test('the goalkeeper can make way for an extra skater, but only in the last five minutes', () => {
  let n = 0;
  for (let i = 0; i < 20; i++) {
    const m = make('POR', 'SLB'), T = m.T[0]; assert.equal(m.setPull(0, true), false); while (!m.canPull()) { if (m.pause) m.resume(); m.step(); }
    if (T.short.length || T.pull) continue; n++; assert.ok(m.sec >= 2700); assert.ok(m.setPull(0, true)); assert.ok(!T.L.some(u => u.p.p === 'GK')); assert.equal(T.L.length, 5); m.setPull(0, false); assert.ok(T.L.some(u => u.p.p === 'GK')); m.run();
  }
  assert.ok(n > 8);
});
