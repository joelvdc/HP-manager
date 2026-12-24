// Saves go to a private file through the Android bridge, or to localStorage in a browser.
import { R } from '../engine/util.js';
const KEY = 'hpm.save', A = typeof window !== 'undefined' && window.AndroidStore;
export function save(G) {
  const s = JSON.stringify({ R: R.s, G }, (k, v) => typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 100) / 100 : v);
  try { if (A) return A.save(s); localStorage.setItem(KEY, s); return true; } catch (e) { return false; }
}
export function load() {
  try { const s = A ? A.load() : localStorage.getItem(KEY); if (!s) return null; const o = JSON.parse(s); R.s = o.R; return o.G && o.G.v <= 1 ? o.G : null; } catch (e) { return null; }
}
export const pref = (k, v) => { try { if (v === undefined) return localStorage.getItem('hpm.' + k); localStorage.setItem('hpm.' + k, v); } catch (e) { return null; } };
