// Languages. The game writes English; another language is put on screen by translating every text as it appears.
// So the engine, the saves and the results know nothing of it, and old news changes language too. The phrases are in pt.js.
import { PT, PT_SAY, PT_SIDE, GENDER } from './pt.js';

export const LANGS = { pt: 'Português', en: 'English' };
let lang = 'en', memo = new Map();
export const getLang = () => lang;
export function setLang(l) { lang = LANGS[l] ? l : 'en'; memo = new Map(); }

const cap = s => s && s[0].toUpperCase() + s.slice(1);
/** Cut a text into sentences. A dot after a single letter is an initial, as in "J. Silva", unless the next words can only follow a B team. */
export function sentences(s) {
  const out = []; let a = 0;
  for (const m of s.matchAll(/[.!?…]+ (?=[\p{Lu}\d{+€]|(?:di|de|da|do|dos|van|von) \p{Lu})/gu)) if (!/(^|[\s(:])(\p{Lu}|Dr|Eng|Prof)$/u.test(s.slice(a, m.index)) || /^(Could|Rated|Value|They) /.test(s.slice(m.index + m[0].length))) { out.push(s.slice(a, m.index + m[0].length - 1)); a = m.index + m[0].length; }
  out.push(s.slice(a)); return out;
}

// A slot is written {n}, {p2} and so on; the letter says what fits in it. {n} number, {m} money, {p} player, {c} club, {q} somebody's own words; {k} and {x} are translated in turn.
const FIT = { n: '[−+-]?\\d[\\d.,]*', m: '-?€[\\d.,]+[KM]?', c: '[^,]+?', p: '[^,]+?' };
const exact = new Map(), rules = [];
function learn(en, pt) {
  const a = sentences(en), b = sentences(pt); if (a.length > 1 && (a.length === b.length || en.includes('{'))) { if (a.length !== b.length) throw new Error(`Sentences differ: ${en}`); return a.forEach((s, i) => learn(s, b[i])); }
  if (!en.includes('{')) return exact.set(en, pt);
  const keys = [], re = en.split(/(\{\w+\})/).map(t => { const k = t.match(/^\{(\w+)\}$/); if (!k) return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); keys.push(k[1]); return `(${FIT[k[1][0]] || '.+?'})`; }).join('');
  const lit = en.split(/\{\w+\}/); rules.push({ re: new RegExp(`^${re}$`), keys, pt, need: lit.reduce((x, y) => (y.length > x.length ? y : x), ''), w: lit.join('').length + keys.filter(k => 'nm'.includes(k[0])).length });
}
for (const k in PT) learn(k, PT[k]);
rules.sort((a, b) => b.w - a.w);

// {c:o} puts the article before a name, {c:do} "de" with the article, and so on; {x:cap} begins with a capital.
const ART = { o: ['o', 'a', 'os', 'as'], do: ['do', 'da', 'dos', 'das'], no: ['no', 'na', 'nos', 'nas'], ao: ['ao', 'à', 'aos', 'às'], pelo: ['pelo', 'pela', 'pelos', 'pelas'] };
function article(kind, name) { if (kind === 'cap') return cap(name); const l = kind.toLowerCase(), g = GENDER.find(([re]) => re.test(name)), w = ART[l][g ? g[1] : 0]; return `${kind === l ? w : cap(w)} ${name}`; }

/** Put values in the slots of a phrase. */
export const fill = (t, v) => t.replace(/\{(\w+)(?::(\w+))?\}/g, (_, k, a) => (a ? article(a, v[k]) : v[k]));
/** The commentator's lines in this language and the word for a side of the rink; nothing for English, which story.js has itself. */
export const sayLines = () => (lang === 'pt' ? PT_SAY : null), sideName = w => (lang === 'pt' ? PT_SIDE[w] : w);

const DAY = { Sun: 'dom', Mon: 'seg', Tue: 'ter', Wed: 'qua', Thu: 'qui', Fri: 'sex', Sat: 'sáb' }, MON = { Jan: 'jan', Feb: 'fev', Mar: 'mar', Apr: 'abr', May: 'mai', Jun: 'jun', Jul: 'jul', Aug: 'ago', Sep: 'set', Oct: 'out', Nov: 'nov', Dec: 'dez' };
const DATE = /^(?:(Sun|Mon|Tue|Wed|Thu|Fri|Sat) )?(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)( \d{4})?$/;
/** Numbers the Portuguese way: 1 250 and 6,5. */
const figures = s => s.replace(/(-?)€(\d[\d.,]*)([KM]?)/g, (_, g, n, u) => `${g}${n}${u === 'K' ? '\u00a0mil\u00a0€' : u === 'M' ? '\u00a0M€' : '\u00a0€'}`).replace(/\d[\d.,]*\d/g, n => n.replace(/,(?=\d{3}(\D|$))/g, '\u00a0').replace(/^(\d[\d\u00a0]*)\.(\d+)$/, '$1,$2'));

export const missing = { on: null }; // the tests listen here for texts without a translation
function phrase(s, deep) {
  if (exact.has(s)) return exact.get(s);
  const up = cap(s); if (up !== s && exact.has(up)) { const t = exact.get(up); return t[0].toLowerCase() + t.slice(1); }
  if (DAY[s]) return DAY[s];
  const nth = s.match(/^(\d+)(st|nd|rd|th)$/); if (nth) return `${nth[1]}.º`;
  const d = s.match(DATE); if (d) return `${d[1] ? DAY[d[1]] + ', ' : ''}${d[2]} ${MON[d[3]]}${d[4] || ''}`;
  if (!/\p{L}{2}/u.test(s)) return figures(s);
  for (const r of rules) {
    if (!s.includes(r.need)) continue; const m = s.match(r.re); if (!m) continue; const v = {};
    r.keys.forEach((k, i) => { const x = m[i + 1]; v[k] = k[0] === 'n' || k[0] === 'm' ? figures(x) : k[0] === 'c' ? x.replace(/ U19$/, ' Sub-19') : 'pq'.includes(k[0]) ? x : text(x); });
    return fill(r.pt, v);
  }
  const bits = s.split(', '); if (deep && bits.length > 1) return bits.map(b => phrase(b)).join(', ');
  if (missing.on) missing.on(s); return s;
}
/** A text in the chosen language. */
export function text(s) {
  if (lang === 'en' || !s) return s; const had = memo.get(s); if (had !== undefined) return had;
  const [, a, t, z] = s.match(/^(\s*)([\s\S]*?)(\s*)$/); const out = !t ? s : a + (exact.has(t) ? exact.get(t) : sentences(t).map(x => phrase(x, true)).join(' ')) + z;
  if (memo.size > 6000) memo.clear(); memo.set(s, out); return out;
}
export const tr = text;

/** Keeps a part of the page in the chosen language, whatever is put there. Returns a function that does so at once, for when text is about to be measured. */
export function watch(root) {
  const mine = new WeakMap(), ATT = ['aria-label', 'placeholder'];
  const node = n => { const s = n.data; if (mine.get(n) === s || (n.parentElement && n.parentElement.closest('[translate=no]'))) return; const t = text(s); mine.set(n, t); if (t !== s) n.data = t; };
  const el = e => { for (const a of ATT) if (e.hasAttribute(a) && !e.dataset.tr) { e.dataset.tr = 1; e.setAttribute(a, text(e.getAttribute(a))); } };
  const walk = n => { if (n.nodeType === 3) return node(n); if (n.nodeType !== 1) return; el(n); for (const c of n.childNodes) walk(c); };
  const take = l => { if (lang !== 'en') for (const m of l) if (m.type === 'characterData') node(m.target); else m.addedNodes.forEach(walk); };
  const o = new MutationObserver(take); o.observe(root, { childList: true, subtree: true, characterData: true }); return () => take(o.takeRecords());
}
