// The settings: what counts when nothing was chosen, and that each of them does what it says in a match without changing the result.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../src/engine/world.js';
import { Match } from '../src/engine/match.js';
import { R } from '../src/engine/util.js';
import { MatchView } from '../src/ui/matchview.js';
import { Show } from '../src/ui/story.js';
import { SETTINGS, opt, speedOf } from '../src/ui/settings.js';
import { tr, setLang, missing } from '../src/ui/i18n.js';

const box = {}; globalThis.localStorage = { getItem: k => box[k] ?? null, setItem: (k, v) => { box[k] = String(v); }, removeItem: k => { delete box[k]; } };
const phone = o => { for (const k in box) delete box[k]; for (const k in o) box['hpm.' + k] = o[k]; };
const ALL = SETTINGS.flatMap(g => g[1]), G = W.newGame(4), make = (a, b, o) => new Match([W.side(G, a), W.side(G, b)], o);
/** A canvas that only writes down the texts and the circles drawn on it. */
function canvas(w) {
  const log = [], g = new Proxy({ font: '' }, { get: (o, k) => k in o ? o[k] : k === 'fillText' ? (t, x, y) => log.push([String(t), x, y, parseFloat(o.font.split(' ')[1])]) : k === 'measureText' ? t => ({ width: String(t).length * parseFloat(o.font.split(' ')[1]) * .45 }) : k === 'log' ? log : () => {}, set: (o, k, v) => { o[k] = v; return true; } });
  return { width: 0, height: 0, getContext: () => g, getBoundingClientRect: () => ({ width: w, height: w * 22.4 / 42.4 }), log };
}
globalThis.document = { createElement: () => canvas(1) }; globalThis.window = { devicePixelRatio: 2 };

test('without a choice everything is as before, and nonsense counts as no choice', () => {
  phone({}); assert.deepEqual(ALL.map(s => opt(s[0])), ['key', '2', '2', '2', 'stop', 'own', 's', 'all', 'en', 's', 'on']);
  phone({ spd: '4' }); assert.deepEqual(['vw', 'spt', 'spk', 'spf'].map(opt), ['2d', '4', '4', '4']); phone({ spd: '1', vw: 'txt', spk: '4' }); assert.deepEqual(['vw', 'spt', 'spk', 'spf'].map(opt), ['txt', '1', '4', '1']);
  phone({ spd: '9' }); assert.deepEqual(['vw', 'spt'].map(opt), ['key', '2']);
  const usual = (phone({}), ALL.map(s => opt(s[0]))); for (const x of ['', 'x', 'null', '__proto__']) { phone(Object.fromEntries(ALL.map(s => [s[0], x]))); assert.deepEqual(ALL.map(s => opt(s[0])), usual, x); }
  for (const [k, , c] of ALL) for (const [v] of c) { phone({ [k]: v }); assert.equal(opt(k), v); }
});
test('every setting and choice reads well in Portuguese', () => {
  setLang('pt'); const miss = []; missing.on = t => miss.push(t); for (const [g, l] of SETTINGS) for (const x of [g, ...l.flatMap(([k, t, c]) => [t, ...(k === 'lang' ? [] : c.map(y => y[1]))])]) tr(x); missing.on = null; setLang('en'); assert.deepEqual(miss, []);
});
test('text, highlights and the full match each have their speed', () => {
  for (const [mode, want] of [['2d', ['spf']], ['txt', ['spt']], ['key', ['spk', 'spt']]]) {
    const m = make('POR', 'SLB'), v = new MatchView(m, ['#0000ff', '#ff0000']), s = new Show(m, mode, v, { line() {}, goal() {} }), seen = new Set(); for (let i = 0, r; i < 2e5 && r !== 'done'; i++) { r = s.tick(.1); if (r && r !== 'done') m.resume(); if (s.cur) { seen.add(speedOf(s)); if (mode === 'key') assert.equal(speedOf(s) === 'spk', s.how === '2d'); } } assert.deepEqual([...seen].sort(), want);
  }
});
test('playing on at half-time: only extra time stops the match, also after Skip', () => {
  let extra = 0, pens = 0;
  for (let i = 0; i < 40 && (extra < 4 || !pens); i++) for (const jump of [true, false]) {
    if (!jump && i > 2) continue; const m = make('POR', 'BAR', { neutral: 1, knockout: 1 }), v = new MatchView(m, ['#0000ff', '#ff0000']), stops = [], said = [], s = new Show(m, ['2d', 'key', 'txt'][i % 3], v, { line: l => said.push(l), goal() {} }); s.through = true;
    for (let n = 0; n < 3e5; n++) { if (jump && n % 200 === 100) s.skip(); const r = s.tick(.1); if (r === 'done') break; if (r) { stops.push(r); s.hold(); m.resume(); s.release(); } }
    assert.ok(m.done); assert.deepEqual(stops, m.half > 2 ? ['extra'] : []); assert.ok(said.some(l => /^Half-time/.test(l.txt))); assert.deepEqual(s.seen.score, m.score); assert.equal(said.filter(l => l.k === 'goal').length, m.goals.length); extra += m.half > 2; pens += !!m.pens;
  }
  assert.ok(extra && pens, `${extra} ${pens}`); const m = make('POR', 'SLB'), s = new Show(m, 'txt', new MatchView(m, ['#0000ff', '#ff0000']), { line() {}, goal() {} }); s.skip(); assert.equal(s.tick(.1), 'half', 'the usual choice still stops');
});
test('shirt numbers: all there, right and apart, whatever the settings', () => {
  for (const [w, names, big, near, mode] of [[320, 'own', false, false, '2d'], [360, 'all', true, false, '2d'], [412, 'none', true, true, '2d'], [320, 'all', false, false, 'key']]) {
    const m = make('POR', 'OCB'), v = new MatchView(m, ['#0a4fb4', '#ff0000']), s = new Show(m, mode, v, { line() {}, goal() {} }), cv = canvas(w), g = cv.getContext(), what = `${w} ${names} ${big} ${near} ${mode}`; v.attach(cv); v.names = names; v.big = big; s.near = near; let n = 0, words = 0, lying = 0, under = 0;
    for (let i = 0; i < 9e4; i++) {
      const r = s.tick(.05); if (r === 'done') break; if (r) { m.resume(); continue; } if (!s.rink || i % 9) continue; g.log.length = 0; v.draw(); n++;
      const on = [...v.team(0), ...v.team(1), ...v.gone], size = Math.max(11, 0) * v.d * (big ? 1.27 : 1), text = g.log.filter(x => !/^\d+$/.test(x[0]) && x[0] !== tr(v.sign)); assert.equal(v.shown.length, on.length, what); words += text.length; under += v.under && !v.flying; if (names === 'none') assert.equal(text.length, 0);
      v.shown.forEach((a, k) => {
        assert.equal(a.t, m.T[a.a.t].nos[a.a.u.p.i]); const d = g.log.find(x => x[0] === String(a.t) && x[1] === a.x && x[2] === a.y); assert.ok(d, what); assert.ok(d[3] >= size - .01, `${d[3]} px`); lying += a.a.down > 0;
        for (let j = 0; j < k; j++) { const b = v.shown[j]; assert.ok(Math.abs(a.x - b.x) > d[3] * .5 || Math.abs(a.y - b.y) > d[3] * .5, 'one number on another'); }
        assert.ok(v.under || Math.hypot(v.ballAt[0] - a.x, v.ballAt[1] - a.y) > d[3] * .3, 'the ball lies on a number');
      });
    }
    assert.ok(n > (mode === 'key' ? 100 : 400), what); assert.ok(lying, 'somebody goes down'); assert.ok(under < n * .02, `the ball is hidden ${under} times in ${n}`); assert.ok(names === 'none' || words / n > (names === 'all' ? 3 : .3), `${what}: ${words / n} names`);
  }
});
test('no setting of the rink changes a result', () => {
  const play = (names, big, near) => { R.s = 77; const m = make('POR', 'SLB'), v = new MatchView(m, ['#0000ff', '#ff0000']), s = new Show(m, '2d', v, { line() {}, goal() {} }), cv = canvas(360); v.attach(cv); v.names = names; v.big = big; s.near = near; for (let i = 0; i < 2e5; i++) { const r = s.tick(.1); if (r === 'done') break; if (r) m.resume(); if (i % 40 === 0) v.draw(); } return JSON.stringify([m.score, m.ev.length, R.s, m.all(0).map(u => u.r)]); };
  assert.equal(play('own', false, false), play('all', true, true));
});
