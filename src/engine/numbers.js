// Shirt numbers. The rules allow 1 to 99, each number once in a team. In this game a player keeps theirs at the club for the whole
// season: they change before the team's first match, and a newcomer gets one on arrival. `club.nos` holds them: { player id: number }.
import { squad, clubs, mine, own, news } from './world.js';
import { age } from './player.js';

/** The numbers each position likes to wear, best first. */
const LIKES = { GK: [1, 10, 22, 12, 99, 31, 23, 61], DF: [4, 3, 5, 2, 6, 44, 15, 22], MF: [8, 6, 5, 7, 17, 18, 88, 66], FW: [9, 7, 11, 77, 19, 8, 10, 79] };
const ok = v => v >= 1 && v <= 99;
export const numberOf = (G, p, id = p.c) => (id && G.C[id] && G.C[id].nos && G.C[id].nos[p.i]) || 0;
/** Has this team not played yet this season? */
export const preseason = (G, id) => !G.F.some(f => f.s && (f.h === id || f.a === id));

/** Give everyone in a team a number of their own. `old`: numbers worn elsewhere, which newcomers keep when nobody has them here. */
export function settleTeam(G, id, old = {}, quiet) {
  const c = G.C[id], n = c.nos ||= {}, s = squad(G, id), had = Object.keys(n).length;
  if (had === s.length && s.every(p => n[p.i])) return;
  const here = new Set(s.map(p => String(p.i))), used = new Set(), left = [];
  for (const k in n) if (!here.has(k)) delete n[k];
  for (const p of s.slice().sort((a, b) => b.o - a.o || a.i - b.i)) if (ok(n[p.i]) && !used.has(n[p.i])) used.add(n[p.i]); else left.push(p);
  const late = !quiet && had && left.length && own(G, id) && !preseason(G, id);
  for (const p of left) {
    const kid = age(p, G.y) < 20 && had > 0; let v = [old[p.i], ...(kid ? [] : LIKES[p.p])].find(x => ok(x) && !used.has(x));
    for (let x = kid ? 40 : 14, k = 0; !v && k < 99; k++, x = x % 99 + 1) if (x > 1 && !used.has(x)) v = x; // youngsters start with a high number
    n[p.i] = v; used.add(v);
    if (late) { (c.nw ||= []).push(p.i); if (mine(G, id)) news(G, `${p.n} takes number ${v}`, 'You can choose another number on the player page until their first match.'); }
  }
}
/** After transfers, promotions and call-ups. */
export function settleNumbers(G, old = {}, quiet) {
  for (const c of clubs(G)) for (const k in c.nos) if (G.P[k] && G.P[k].c !== c.id) old[k] = c.nos[k];
  for (const c of clubs(G)) settleTeam(G, c.id, old, quiet);
}
/** A new season: at the other clubs, regulars take the good numbers that have come free. */
export function renumber(G) {
  settleNumbers(G);
  for (const c of clubs(G)) {
    delete c.nw; if (mine(G, c.id)) continue; const s = squad(G, c.id).slice().sort((a, b) => b.o - a.o).slice(0, 10), used = new Set(Object.values(c.nos));
    for (let v = 1; v < 12; v++) if (!used.has(v)) { const p = s.find(p => c.nos[p.i] > 11 && LIKES[p.p].slice(0, 3).includes(v) && (p.i + G.y) % 3); if (p) { c.nos[p.i] = v; used.add(v); } }
  }
}
/** May the manager give this player another number now? */
export const canNumber = (G, p) => own(G, p.c) && (preseason(G, p.c) || (G.C[p.c].nw || []).includes(p.i));
/** Every number the player could wear: { v, by: who has it now, ok }. Taking a teammate's means swapping, so the teammate must be free to change too. */
export function choices(G, p) {
  const by = new Map(squad(G, p.c).map(q => [numberOf(G, q), q])), out = [];
  for (let v = 1; v <= 99; v++) { const q = by.get(v); out.push({ v, by: q, ok: !q || q === p || canNumber(G, q) }); }
  return out;
}
/** Give a number. Returns the teammate the player swapped with, or the player, or null when it is not allowed. */
export function setNumber(G, p, v) {
  const x = canNumber(G, p) && choices(G, p)[v - 1]; if (!x || !x.ok) return null; const n = G.C[p.c].nos, q = x.by || p;
  if (q !== p) n[q.i] = n[p.i]; n[p.i] = v; return q;
}
/** Whoever has played for the team keeps their number for the season. */
export const wore = (c, ids) => { if (c.nw) { c.nw = c.nw.filter(i => !ids.has(i)); if (!c.nw.length) delete c.nw; } };
