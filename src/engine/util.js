// Seeded random numbers, dates and small helpers shared by the engine.
export const R = { s: 1 };
export function rnd() {
  R.s = (R.s + 0x6D2B79F5) | 0;
  let t = Math.imul(R.s ^ (R.s >>> 15), 1 | R.s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
export const rf = (a, b) => a + rnd() * (b - a);
export const pick = a => a[Math.floor(rnd() * a.length)];
export const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.73;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export function wpick(items, w) {
  let sum = 0;
  const ws = items.map(i => { const x = Math.max(0, w(i)); sum += x; return x; });
  if (!sum) return pick(items);
  let r = rnd() * sum;
  for (let i = 0; i < items.length; i++) if ((r -= ws[i]) <= 0) return items[i];
  return items[items.length - 1];
}
export function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// Days are plain integers (days since 1970-01-01 UTC).
export const day = (y, m, d) => Date.UTC(y, m - 1, d) / 864e5;
export const dayIso = s => Date.parse(s + 'T00:00:00Z') / 864e5;
export const dt = d => new Date(d * 864e5);
export const dow = d => dt(d).getUTCDay(); // 0 = Sunday
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const fmtDay = d => { const x = dt(d); return `${DOW[x.getUTCDay()]} ${x.getUTCDate()} ${MON[x.getUTCMonth()]}`; };
export const fmtDate = d => { const x = dt(d); return `${x.getUTCDate()} ${MON[x.getUTCMonth()]} ${x.getUTCFullYear()}`; };
// Money is stored in whole euros.
export function money(v) {
  const n = Math.abs(v), s = v < 0 ? '-' : '';
  if (n >= 1e6) return `${s}€${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e4) return `${s}€${(n / 1e3).toFixed(n >= 1e5 ? 0 : 1)}K`;
  return `${s}€${Math.round(n).toLocaleString('en')}`;
}
