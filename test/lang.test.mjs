// Portuguese: every text the engine and the commentator write has a translation, and names are left alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../src/engine/world.js';
import * as M from '../src/engine/market.js';
import * as S from '../src/engine/staff.js';
import { Match } from '../src/engine/match.js';
import { PT, PT_SAY } from '../src/ui/pt.js';
import { SAY } from '../src/ui/story.js';
import { tr, setLang, missing } from '../src/ui/i18n.js';

const slots = s => [...new Set([...s.matchAll(/\{(\w+)/g)].map(m => m[1]))].sort().join();
const listen = names => { const out = new Set(); missing.on = s => { if (!names.has(s)) out.add(s); }; return out; };
const namesOf = G => new Set([...Object.values(G.C).flatMap(c => [c.n, c.s, c.ar, c.st]), ...Object.values(G.P).map(p => p.n)].filter(Boolean).flatMap(n => [n, ...n.split(', ')]));

test('the dictionary keeps every slot of a phrase', () => {
  for (const k in PT) for (const s of (PT[k].match(/\{(\w+)/g) || [])) assert.ok(k.includes(s + '}'), `${k}: ${s}}`);
  assert.deepEqual(Object.keys(PT_SAY).sort(), Object.keys(SAY).sort());
  for (const k in SAY) { const have = new Set(SAY[k].flatMap(s => slots(s).split(','))); for (const s of PT_SAY[k]) for (const x of slots(s).split(',')) assert.ok(have.has(x), `${k}: ${s}`); }
});
test('numbers, money, dates and articles', () => {
  setLang('pt');
  for (const [a, b] of [['€12.3K', '12,3 mil €'], ['€1.25M', '1,25 M€'], ['Sat 12 Dec', 'sáb, 12 dez'], ['3rd', '3.º'], ['1,250', '1 250'], ['FC Porto win the Taça de Portugal', 'FC Porto conquista a Taça de Portugal']]) assert.equal(tr(a), b.replace(/(?<=\d) (?=\d|mil|M?€)|(?<=mil) /g, '\u00a0')); // an amount stays on one line
  setLang('en'); assert.equal(tr('€12.3K'), '€12.3K');
});
test('two seasons of news and the events of many matches are all in Portuguese', () => {
  const G = W.newGame(4); W.takeJob(G, 'POR', 'Test'); setLang('pt'); const names = namesOf(G), miss = listen(names), seen = new Set();
  for (const n of names) if (n !== 'Training rink') assert.equal(tr(n), n.replace(/ U19$/, ' Sub-19'));
  const asks = [{ pos: 'GK', ag: 21 }, { p: 1 }, { pos: 'DF', lg: 'free' }, { pos: 'MF', nt: 'ARG', pri: 1 }, { pos: 'FW', lg: 'es', max: 50000, pri: 2 }, { ag: 25, max: -1 }]; let k = 0;
  const news = () => { for (const p of Object.values(G.P)) names.add(p.n); for (const m of G.inbox) { const k = m.t + m.b; if (seen.has(k)) continue; seen.add(k); if (process.env.SHOW) console.log(m.t, '|', m.b, '\n   ', tr(m.t), '|', tr(m.b || '')); tr(m.t); tr(m.b || ''); } };
  for (let y = 0; y < 2; y++) {
    for (let i = 0; !W.seasonOver(G) && i < 400; i++) { if (i % 9 === 0) { const j = asks[k++ % asks.length]; S.sendScout(G, j.p ? { p: Object.values(G.P).find(p => p.c === 'BAR').i } : { ...j }); } for (const f of W.todays(G)) { const r = W.simOne(G, f); W.commit(G, f, r); } W.endOfDay(G); W.nextDay(G); M.marketDay(G); news(); }
    if (W.rollover(G).sacked) W.takeJob(G, W.jobOffers(G, 'POR')[0]); news();
  }
  const sides = ['POR', 'SLB', 'BAR', 'TRI'], lines = new Set();
  for (let i = 0; i < 160; i++) { const m = new Match([W.side(G, sides[i % 4]), W.side(G, sides[(i + 1) % 4])], i % 2 ? { neutral: 1, knockout: 1 } : {}); m.T[0].ai = i % 3 === 0; m.run(); if (i % 5 === 0) m.timeout(0); for (const e of m.ev) lines.add(e.txt); }
  for (const l of lines) assert.notEqual(tr(l), l, l);
  assert.ok(lines.size > 500, `${lines.size} lines`); assert.ok(seen.size > 100, `${seen.size} news`); assert.deepEqual([...miss].slice(0, 40), []); missing.on = null; setLang('en');
});
