// Careers go to private files through the Android bridge, or to localStorage in a browser.
// There are three slots. The first is where the only career of older versions was.
import { R } from '../engine/util.js';
import { SAVE } from '../engine/world.js';
export const SLOTS = [1, 2, 3];
const APP = 'hoquei', LARGEST = 32 << 20, A = typeof window !== 'undefined' && window.AndroidStore;
const key = n => 'hpm.save' + (n > 1 ? n : ''), HEAD = /^\{"I":(\{.*?\}),"R":/;

/** What the title screen shows of a career. It stands first in the file, so that a slot can be shown without reading all of it. */
const info = G => { const c = G.C[G.me]; return { app: APP, v: G.v, n: G.jobs || !c ? '' : c.n, col: c ? c.col : ['#0a4fb4', '#ffffff'], m: G.mgr, y: G.y, d: G.d }; };
const text = G => JSON.stringify({ I: info(G), R: R.s, G }, (k, v) => typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 100) / 100 : v);
const read = n => (A ? A.load(n) : localStorage.getItem(key(n))) || '';
const write = (n, s) => { if (A) return A.save(n, s); localStorage.setItem(key(n), s); return true; };

/** Does this look like a career at all? */
const sound = G => !!G && G.v >= 1 && !!G.C && !!G.C[G.me] && !!G.P && Array.isArray(G.F);
export function save(G, n = 1) { try { return write(n, text(G)); } catch (e) { return false; } }
/** The career in a slot, or null. The random numbers go on where they were. */
export function load(n = 1) {
  try { const o = JSON.parse(read(n)); if (!sound(o.G) || o.G.v > SAVE) return null; R.s = o.R; return o.G; } catch (e) { return null; }
}
/** The career in a slot as `info`; null if the slot is empty; { bad: 1 } if something is there that cannot be read, { bad: 2 } if it needs a newer version. */
export function glance(n) {
  try {
    const s = A ? A.head(n) : read(n); if (!s) return null;
    const h = HEAD.exec(s); if (h) { const c = JSON.parse(h[1]); return c.v > SAVE ? { bad: 2 } : c.app === APP && c.col && c.d ? c : { bad: 1 }; }
    const old = read(n), o = JSON.parse(old); if (!sound(o.G)) return { bad: 1 }; if (o.G.v > SAVE) return { bad: 2 }; // saved by version 1.9 or older
    const c = info(o.G); try { write(n, `{"I":${JSON.stringify(c)},${old.trim().slice(1)}`); } catch (e) { void e; } return c;
  } catch (e) { return { bad: 1 }; }
}
export function wipe(n) { try { if (A) return A.remove(n); localStorage.removeItem(key(n)); return true; } catch (e) { return false; } }

// ---------------------------------------------------------------- backup files
let said = '', file = '';
const hear = (what, s = '') => { said = what; file = s; window.onBackup(); };
/** Sends the career in a slot to a file that the player chooses. False if the career has no summary and there is no room to add it. `window.onBackup` is called afterwards. */
export function backup(n, name) {
  if (!glance(n) || !HEAD.test(A ? A.head(n) : read(n))) return false;
  if (A) { A.backup(n, name); return true; }
  const a = document.createElement('a'), u = URL.createObjectURL(new Blob([read(n)], { type: 'application/json' })); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); hear('saved'); return true;
}
/** Lets the player choose a backup file. `window.onBackup` is called afterwards, and then `picked()` has its text. */
export function pick() {
  if (A) return A.pick();
  const i = document.createElement('input'); i.type = 'file'; i.onchange = async () => { const f = i.files[0]; if (f.size > LARGEST) return hear('large'); try { hear('', await f.text()); } catch (e) { hear('failed'); } }; i.click();
}
/** How the last backup went, once: 'saved', 'failed' or 'large'. */
export const outcome = () => { if (A) return A.outcome(); const s = said; said = ''; return s; };
/** Is there a chosen file that has not been taken yet? */
export const waiting = () => (A ? A.waiting() : !!file);
/** The text of the chosen file, once. */
export const picked = () => { if (A) return A.picked(); const s = file; file = ''; return s; };

/** Has a career all its parts, and do they fit together? */
export function whole(G) {
  if (!sound(G) || !(G.d > 0) || !(G.y > 2000) || ['C', 'P', 'cups', 'fin', 'ctl', 'staff'].some(k => !G[k] || typeof G[k] !== 'object') || ['F', 'inbox', 'offers', 'hist', 'rec'].some(k => !Array.isArray(G[k]))) return false;
  return Object.values(G.C).every(c => c && c.n && Array.isArray(c.col) && c.col.every(x => /^#[0-9a-f]{3,6}$/i.test(x)) && c.tac && Array.isArray(c.xi)) && Object.values(G.P).every(p => p && p.n && p.p && (!p.c || G.C[p.c])) && G.F.every(f => f && G.C[f.h] && G.C[f.a]) && Object.values(G.P).some(p => p.c === G.me);
}
/** The career in the text of a backup: { G, R }, or { why } if it cannot be used. */
export function parse(s) {
  s = String(s).replace(/^\uFEFF/, ''); const from = (/^\s*\{\s*"I"\s*:\s*\{\s*"app"\s*:\s*"(\w+)"/.exec(s) || [])[1]; let o; try { o = JSON.parse(s); } catch (e) { o = null; }
  const app = o && o.I ? o.I.app : from;
  if (app === 'remontada') return { why: 'This is a backup from Remontada Manager. Open it in that game.' };
  if (app !== APP) return { why: 'This file is not a backup from Hóquei Manager' };
  if (o && o.G && (o.G.v > SAVE || o.I.v > SAVE)) return { why: 'This backup is from a newer version. Update the game first.' };
  return o && Number.isFinite(o.R) && whole(o.G) ? { G: o.G, R: o.R } : { why: 'This backup is damaged or incomplete' };
}
export const pref = (k, v) => { try { if (v === undefined) return localStorage.getItem('hpm.' + k); localStorage.setItem('hpm.' + k, v); } catch (e) { return null; } };
