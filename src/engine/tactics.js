import { ovrAt } from './player.js';
import { clamp } from './util.js';
// Slot = [position, x, y]; x runs from own end board (0) to the opponent's (1), y from left (0) to right (1).
const GK = ['GK', .085, .5];
export const FORMS = {
  '1-2-1': [GK, ['DF', .29, .5], ['MF', .47, .8], ['MF', .47, .2], ['FW', .67, .5]],
  '2-2': [GK, ['DF', .31, .72], ['DF', .31, .28], ['FW', .63, .72], ['FW', .63, .28]],
  '2-1-1': [GK, ['DF', .3, .74], ['DF', .3, .26], ['MF', .49, .5], ['FW', .67, .5]],
  '1-1-2': [GK, ['DF', .28, .5], ['MF', .44, .5], ['FW', .64, .76], ['FW', .64, .24]],
};
export const FORMN = { '1-2-1': '1-2-1 diamond', '2-2': '2-2 square', '2-1-1': '2-1-1 cautious', '1-1-2': '1-1-2 attacking' };
export const MENT = ['Very defensive', 'Defensive', 'Balanced', 'Attacking', 'All-out attack'];
export const PRESS = ['Zone defence', 'Man to man', 'Full-rink press'];
export const STYLE = ['Mixed', 'Patient', 'Quick attack', 'Counter-attack', 'Long shots'];
export const ROT = ['Short bench', 'Normal', 'Keep everyone fresh', 'I make every change'];
export const defaultTactic = () => ({ form: '1-2-1', ment: 2, press: 1, style: 0, rot: 1 });
/** Five on the rink and five on the bench, two of the ten goalkeepers. */
export const ON = 5, BENCH = 5;

export const available = p => !p.j && !p.s;
export const matchValue = (p, pos) => ovrAt(p, pos) * (.72 + .28 * Math.sqrt(clamp(p.f, 10, 100) / 100)) * (.97 + p.m * .0005);

const values = () => { const m = new Map(); return (p, pos) => { let r = m.get(p); if (!r) m.set(p, r = {}); return r[pos] ??= matchValue(p, pos); }; };
/** Greedy best five: repeatedly take the strongest remaining (player, slot) pair. Returns player ids. */
export function bestXI(squad, form, val = values()) {
  const slots = FORMS[form], pool = squad.filter(available), xi = Array(ON).fill(0), used = new Set(), pairs = [];
  for (let s = 0; s < ON; s++) for (const p of pool) pairs.push([val(p, slots[s][0]), s, p]);
  pairs.sort((a, b) => b[0] - a[0]);
  for (const [, s, p] of pairs) if (!xi[s] && !used.has(p.i)) { xi[s] = p.i; used.add(p.i); }
  return xi;
}
/** The reserve goalkeeper and the four best others, with at most two of a kind. */
export function bestBench(squad, xi) {
  const v = p => p.o * (.7 + p.f * .003), rest = squad.filter(p => available(p) && !xi.includes(p.i)).sort((a, b) => v(b) - v(a));
  const out = [], n = { DF: 0, MF: 0, FW: 0 }, gk = rest.find(p => p.p === 'GK'); if (gk) out.push(gk.i);
  for (const p of rest) if (p.p !== 'GK' && out.length < BENCH && n[p.p] < 2) { out.push(p.i); n[p.p]++; }
  for (const p of rest) if (p.p !== 'GK' && out.length < BENCH && !out.includes(p.i)) out.push(p.i);
  return out;
}
/** AI choice of formation: whichever yields the strongest five, with a preference for the club's usual one. */
export function bestForm(squad, usual) {
  let best = usual, bv = -1; const val = values(), by = Object.fromEntries(squad.map(p => [p.i, p]));
  for (const f in FORMS) {
    const v = bestXI(squad, f, val).reduce((s, id, k) => s + (id ? val(by[id], FORMS[f][k][0]) : 0), 0) + (f === usual ? 3 : 0);
    if (v > bv) { bv = v; best = f; }
  }
  return best;
}
