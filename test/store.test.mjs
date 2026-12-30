// The three slots, careers from older versions, and backup files.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { R } from '../src/engine/util.js';
import * as W from '../src/engine/world.js';
import * as M from '../src/engine/market.js';
import * as S from '../src/ui/store.js';
import { tr, setLang, missing } from '../src/ui/i18n.js';

const box = {}; let full = false;
globalThis.localStorage = { getItem: k => box[k] ?? null, setItem: (k, v) => { if (full) throw new Error('full'); box[k] = String(v); }, removeItem: k => { delete box[k]; } };
const clear = () => { full = false; for (const k in box) delete box[k]; };
const day = G => { for (const f of W.todays(G)) W.commit(G, f, W.simOne(G, f)); W.endOfDay(G); W.nextDay(G); M.marketDay(G); };
const career = (seed, club, name, days = 0) => { const G = W.newGame(seed); W.takeJob(G, club, name); while (days--) day(G); return G; };
const OLD = gunzipSync(readFileSync(new URL('./fixtures/career-1.0.0.json.gz', import.meta.url))).toString(); // written by version 1.0.0

test('three careers live side by side, and one can be deleted', () => {
  clear(); const a = career(5, 'POR', 'Ana', 3), b = career(6, 'BAR', 'B},"R":"x', 9);
  assert.deepEqual(S.SLOTS.map(S.glance), [null, null, null]); assert.ok(S.save(a, 1)); assert.ok(S.save(b, 3)); assert.deepEqual(Object.keys(box), ['hpm.save', 'hpm.save3']);
  assert.deepEqual(S.glance(1), { app: 'hoquei', v: W.SAVE, n: a.C.POR.n, col: a.C.POR.col, m: 'Ana', y: 2026, d: a.d }); assert.equal(S.glance(2), null); assert.equal(S.glance(3).m, 'B},"R":"x'); assert.equal(S.glance(3).d, b.d);
  assert.ok(box['hpm.save'].slice(0, 400).includes('"R":'), 'the summary stands at the start of the file'); assert.equal(S.load(2), null);
  assert.ok(S.wipe(1)); assert.equal(S.glance(1), null); assert.equal(S.load(3).me, 'BAR');
});
test('switching goes on with the right squads and the right random numbers', () => {
  clear(); const a = career(5, 'POR', 'Ana', 4); S.save(a, 1); const ra = R.s; const b = career(6, 'SLB', 'Rui', 11); S.save(b, 2); const rb = R.s;
  const alone = n => { const G = S.load(n); for (let i = 0; i < 12; i++) day(G); return JSON.stringify(G); }, x = alone(1), y = alone(2);
  const A = S.load(1); assert.equal(R.s, ra); const B = S.load(2); assert.equal(R.s, rb); // both open at once: the engine must not take one for the other
  for (const G of [A, B, A]) for (const p of W.squad(G, G.me)) assert.equal(G.P[p.i], p); assert.equal(W.me(A).n, a.C.POR.n); assert.equal(W.me(B).n, b.C.SLB.n);
  let sa = ra, sb = rb; for (let i = 0; i < 12; i++) { R.s = sa; day(A); sa = R.s; R.s = sb; day(B); sb = R.s; }
  assert.equal(JSON.stringify(A), x); assert.equal(JSON.stringify(B), y);
});
test('a career of version 1.0 stands in the first slot, gets a summary and is otherwise unchanged', () => {
  clear(); box['hpm.save'] = OLD; const s = R.s, c = S.glance(1), o = JSON.parse(OLD); assert.equal(c.m, 'Rui Lopes'); assert.equal(c.n, o.G.C.POR.n); assert.equal(c.d, o.G.d); assert.equal(R.s, s, 'looking at a slot changes nothing in the career being played');
  assert.match(box['hpm.save'], /^\{"I":\{"app":"hoquei"/); assert.equal(box['hpm.save'].replace(/^\{"I":\{.*?\},"R"/, '{"R"'), OLD); assert.deepEqual(S.glance(1), c);
  const G = W.migrate(S.load(1)); assert.equal(R.s, o.R); for (let i = 0; i < 10; i++) day(G); assert.equal(G.d, c.d + 10);
  clear(); box['hpm.save'] = OLD; full = true; assert.equal(S.glance(1).m, 'Rui Lopes', 'also when there is no room for the summary'); assert.equal(box['hpm.save'], OLD); assert.equal(S.backup(1, 'x.json'), false); full = false;
});
test('a slot that cannot be read is never shown as empty, and is left alone', () => {
  clear(); const G = career(7, 'POR', 'Ana'); S.save(G, 1); const good = box['hpm.save'];
  for (const [s, bad] of [['{"half', 1], [OLD.slice(0, 5000), 1], ['{}', 1], [' ', 1], ['{"R":1,"G":{"v":1}}', 1], [good.replace('"v":1', '"v":99'), 2], [JSON.stringify({ R: 1, G: { ...G, v: 99 } }), 2]]) { box['hpm.save2'] = s; assert.deepEqual(S.glance(2), { bad }, s.slice(0, 40)); assert.equal(box['hpm.save2'], s); }
  box['hpm.save2'] = good.slice(0, 90000); const r = R.s; assert.equal(S.load(2), null); assert.equal(R.s, r);
});
test('the previous save survives a failed one', () => { clear(); const G = career(7, 'POR', 'Ana'); for (const n of S.SLOTS) { S.save(G, n); const s = box['hpm.save' + (n > 1 ? n : '')]; full = true; assert.equal(S.save(career(8, 'SLB', 'X'), n), false); full = false; assert.equal(box['hpm.save' + (n > 1 ? n : '')], s); } });
test('a backup opens as the same career, also one from version 1.0', () => {
  clear(); const G = career(8, 'POR', 'Ana', 5); S.save(G, 1); const s = box['hpm.save'], o = S.parse(s); assert.equal(o.R, R.s); assert.deepEqual(o.G, S.load(1)); assert.ok(S.parse('\uFEFF' + s).G);
  box['hpm.save'] = OLD; S.glance(1); const v = S.parse(box['hpm.save']); assert.equal(v.G.mgr, 'Rui Lopes'); R.s = v.R; assert.ok(S.save(W.migrate(v.G), 2)); const n = S.load(2); assert.equal(n.inbox.shift().t, 'Shirt numbers'); delete n.no1; for (const k in n.C) { delete n.C[k].nos; delete n.C[k].nw; }
  const was = JSON.parse(OLD).G; was.nid = n.nid; assert.deepEqual(n, was, 'only the shirt numbers are new');
});
test('other files are refused, with the reason in both languages', () => {
  clear(); const G = career(9, 'POR', 'Ana', 2); S.save(G, 1); const s = box['hpm.save'], o = JSON.parse(s), but = f => { const x = JSON.parse(s); f(x); return JSON.stringify(x); };
  const no = (list, re) => { for (const x of list) { const { why } = S.parse(x); assert.match(why || 'accepted', re, String(x).slice(0, 60)); setLang('pt'); const miss = []; missing.on = t => miss.push(t); assert.notEqual(tr(why), why); assert.deepEqual(miss, []); missing.on = null; setLang('en'); } };
  no(['', 'hello', '[]', 'null', '3', '{}', '{"I":null}', '\u0089PNG\r\n', JSON.stringify({ R: 1, G }), but(x => { x.I.app = 'other'; })], /not a backup from Hóquei/);
  no([but(x => { x.I.app = 'remontada'; }), '{"I":{"app":"remontada","n":"FC Porto"'], /Remontada Manager/);
  no([but(x => { x.G.v = 99; }), but(x => { x.I.v = 2 + W.SAVE; })], /newer version/);
  no([s.slice(0, 200), s.slice(0, s.length / 2), s.slice(0, -1), but(x => { delete x.G; }), but(x => { delete x.R; }), but(x => { delete x.G.v; }), but(x => { x.G.me = 'NONE'; }), but(x => { delete x.G.C.SLB; }), but(x => { x.G.P = {}; }), but(x => { delete x.G.F; }), but(x => { x.G.C.POR.col = ['red"', '#fff']; })], /damaged or incomplete/);
  assert.deepEqual(S.parse(s).G, o.G);
});
