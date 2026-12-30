// Transfers, contracts, loans from the bank and stadium work.
import { rnd, ri, rf, pick, clamp, wpick, money } from './util.js';
import { value, wageFor, age } from './player.js';
import { settleNumbers } from './numbers.js';
import { squad, me, news, ledger, dirty, windowOpen, topClubs, LG, own } from './world.js';
import { bestXI, FORMS } from './tactics.js';
import { remember } from './staff.js';

const round = v => Math.round(v / 100) * 100;
/** What the selling club wants. */
export function asking(G, p) {
  const v = value(p, G.y); if (!p.c) return 0;
  const s = squad(G, p.c).slice().sort((a, b) => b.o - a.o), r = s.indexOf(p), left = p.x - G.y - 1;
  const key = r < 2 ? .5 : r < 5 ? .28 : r < 8 ? .1 : -.08;
  return round(v * (1.08 + key) * (p.l ? .8 : 1) * (left <= 0 ? .55 : left === 1 ? .8 : 1) * (.97 + (p.i % 13) / 100));
}
export function bid(G, p, amt) {
  if (squad(G, p.c).length <= 9 || (p.p === 'GK' && squad(G, p.c).filter(x => x.p === 'GK').length < 2)) return { r: 'no', t: 'The club cannot spare anyone else.' };
  const a = asking(G, p); p.bk = (p.bk || 0) + 1;
  if (amt >= a) return { r: 'yes', a: amt };
  if (p.bk > 4) return { r: 'no', t: 'The club has ended negotiations.' };
  if (amt >= a * .75) return { r: 'counter', a: round(a * (amt > a * .9 ? .97 : 1)) };
  return { r: 'no', t: 'The offer is well below their valuation.' };
}
export function demand(G, p, club) {
  const c = G.C[club], m = Math.sqrt(LG[c.lg].mult / (p.c && G.C[p.c] ? LG[G.C[p.c].lg].mult : 1));
  return Math.round(Math.max(p.w * (p.c === club || own(G, p.c) ? 1 : 1.05), wageFor(p)) * clamp(m, .85, 1.25) * (p.c === club && p.m < 50 ? 1.2 : 1.04) / 5) * 5;
}
export function willJoin(G, p, club) {
  const c = G.C[club], from = G.C[p.c];
  if (p.o > c.rep + 5.5) return 'Wants to play at a higher level.';
  if (from && from.rep > c.rep + 5 && !p.l && p.S[0] > 5) return 'Is happy at a bigger club.';
  return '';
}
export function move(G, p, to, fee, wage, years) {
  const from = p.c; if (own(G, from)) remember(G, p); if (from) ledger(G, from, 'sales', fee); if (to) ledger(G, to, 'buys', -fee);
  p.c = to; p.l = 0; p.bk = 0; p.w = wage; p.x = G.y + years; p.m = 75; dirty(); settleNumbers(G);
  G.offers = G.offers.filter(o => o.p !== p.i);
  (G.deals ||= []).unshift([G.d, p.n, from, to, fee]); if (G.deals.length > 60) G.deals.length = 60;
}
export const payoff = (G, p) => Math.round(p.w * 52 * clamp(p.x - G.y - .5, .25, 3) * .5);
export function release(G, p) { const pay = payoff(G, p); ledger(G, G.me, 'wages', -pay); remember(G, p); p.c = 0; p.l = 0; dirty(); settleNumbers(G); return pay; }

function buyFor(G, c) { // one attempt by an AI club to strengthen its weakest position
  const s = squad(G, c.id), xi = bestXI(s, c.tac.form); let wk = 0, wo = 99;
  xi.forEach((i, k) => { const p = G.P[i], o = p ? p.o : 40; if (o < wo) { wo = o; wk = k; } });
  const pos = FORMS[c.tac.form][wk][0], cand = [];
  if (s.length > 12) return;
  for (const k in G.P) {
    const p = G.P[k]; if (p.p !== pos || p.c === c.id || own(G, p.c) || (p.c && G.C[p.c].lg === 'u19') || p.o < wo + 1 || p.o > c.rep + 3) continue;
    if (p.c && (squad(G, p.c).length < 11 || (p.p === 'GK' && squad(G, p.c).filter(x => x.p === 'GK').length < 3) || G.C[p.c].rep > c.rep + 3)) continue;
    if (asking(G, p) < c.bal * .6 && !(p.nb > G.d)) cand.push(p);
  }
  if (!cand.length) return;
  const p = wpick(cand, x => Math.exp((x.o - wo) * .25)), fee = asking(G, p), from = p.c;
  move(G, p, c.id, fee, wageFor(p), ri(2, 4)); p.nb = G.d + 250;
  if (from && G.me && (c.lg === G.C[G.me].lg || fee > 40000)) news(G, `${p.n} joins ${c.n}`, `${fee ? `A ${money(fee)} move` : 'A free transfer'} from ${G.C[from].n}.`, 'deal');
}
/** Daily market activity. Returns true if the player received an offer. */
/** One day of the market. Computer clubs keep their real 2026/27 squads until January 2027. Returns true when an offer came in. */
export function marketDay(G) {
  G.offers = G.offers.filter(o => o.x >= G.d && G.P[o.p] && own(G, G.P[o.p].c));
  if (!windowOpen(G.d)) { if (G.offers.length) G.offers = []; return false; }
  const all = topClubs(G).filter(c => c.id !== G.me && !c.par); if (G.y > 2026 || G.d > Date.UTC(2026, 11, 1) / 864e5) for (let i = 0; i < 2; i++) buyFor(G, pick(all));
  const mine = squad(G, G.me).concat(me(G).b ? squad(G, me(G).b) : []); if (squad(G, G.me).length < 9) return false;
  const listed = mine.filter(p => p.l).length;
  if (rnd() > .07 + Math.min(.3, listed * .09)) return false;
  const p = wpick(mine, x => (x.l ? 14 : 1) * Math.exp((x.o - 74) * .08) * (age(x, G.y) > 34 && !x.l ? .2 : 1) * (G.offers.some(o => o.p === x.i) ? 0 : 1)), v = value(p, G.y);
  const buyers = all.filter(c => c.rep > p.o - 4 && c.rep < p.o + 8 && c.bal * .8 > v && (c.rep > me(G).rep - 4 || p.l || p.o < me(G).rep - 5));
  if (!buyers.length) return false;
  const c = pick(buyers), fee = Math.min(c.bal, round(v * (p.l ? rf(.75, 1.1) : rf(.9, 1.45))));
  G.offers.push({ i: G.nid++, p: p.i, c: c.id, f: fee, x: G.d + 6 });
  news(G, `${c.n} want ${p.n}`, `They offer ${money(fee)}. Answer in the Transfers screen within six days.`, 'offer');
  return true;
}
export function answer(G, o, what, ask) {
  const p = G.P[o.p], c = G.C[o.c];
  if (what === 'yes') { G.offers = G.offers.filter(x => x !== o); move(G, p, c.id, o.f, wageFor(p), ri(2, 4)); p.nb = G.d + 250; news(G, `${p.n} sold to ${c.n}`, `Fee: ${money(o.f)}.`, 'deal'); return 'sold'; }
  if (what === 'no') { G.offers = G.offers.filter(x => x !== o); return 'gone'; }
  const lim = Math.min(c.bal, value(p, G.y) * (1.25 + (o.p % 7) * .06));
  if (ask <= Math.max(o.f, lim)) { o.f = ask; return 'agreed'; }
  if (rnd() < .5) { G.offers = G.offers.filter(x => x !== o); return 'walked'; }
  o.f = Math.max(o.f, round((o.f + lim) / 2)); return 'final';
}
export const maxLoan = c => Math.round(c.inc * 26);
export function takeLoan(G, amt) { const c = me(G); if (c.loan || amt > maxLoan(c)) return false; c.loan = c.loan0 = amt; ledger(G, G.me, 'loan', amt); return true; }
export const seatCost = c => Math.round(140 * (1 + c.cap / 6000)); // euros per seat
export function expand(G, n) { const c = me(G), cost = Math.round(n * seatCost(c)); if (c.build || c.bal < cost) return false; ledger(G, G.me, 'build', -cost); c.build = { n, d: G.d + 45 + Math.round(n / 8) }; return true; }
export const youthCost = c => Math.round(9000 * 1.7 ** c.yl / 500) * 500;
export function upgradeYouth(G) { const c = me(G), k = youthCost(c); if (c.yl >= 8 || c.bal < k) return false; ledger(G, G.me, 'build', -k); c.yl++; return true; }
