// Draws a Match on a canvas. All movement comes from the engine; this file only interpolates.
const L = 40, W = 20, PAD = 1.2, FLOOR = '#d9b27c', LINE = '#1f4e8c';
export const lum = h => { const n = parseInt(h.slice(1), 16), f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(n >> 16) + .7152 * f(n >> 8 & 255) + .0722 * f(n & 255); };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
export const ink = c => lum(c) > .3 ? '#0d1216' : '#ffffff';
const dist = (a, b) => { const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16); return Math.hypot((x >> 16) - (y >> 16), (x >> 8 & 255) - (y >> 8 & 255), (x & 255) - (y & 255)); };
/** Shirt colours for both sides, switching the visitors when they clash. */
export function kits(h, a) {
  const away = [a.col[0], a.col[1], '#f4f4f4', '#15181c', '#1f8f5f'].find(c => dist(c, h.col[0]) > 130 && dist(c, FLOOR) > 70) || '#f4f4f4';
  return [h.col[0], away];
}
const surname = n => { const p = n.split(' '); return p[p.length - 1]; };
export class MatchView {
  constructor(cv, m, cols) {
    this.cv = cv; this.m = m; this.cols = cols; this.g = cv.getContext('2d'); this.disp = new Map(); this.ball = { x: .5, y: .5, z: 0 };
    this.no = new Map(); for (let t = 0; t < 2; t++) { const a = m.all(t), gk = a.filter(u => u.p.p === 'GK'), sk = a.filter(u => u.p.p !== 'GK').sort((x, y) => x.p.i - y.p.i); gk.sort((x, y) => (y.k === 0) - (x.k === 0) || y.sec - x.sec).forEach((u, i) => this.no.set(u, i ? 10 : 1)); sk.forEach((u, i) => this.no.set(u, i + 2)); }
    this.resize(); this.snap();
  }
  resize() {
    const r = this.cv.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2.5);
    this.cv.width = Math.max(1, Math.round(r.width * d)); this.cv.height = Math.max(1, Math.round(r.height * d));
    this.s = Math.min(this.cv.width / (L + PAD * 2), this.cv.height / (W + PAD * 2));
    this.ox = (this.cv.width - L * this.s) / 2; this.oy = (this.cv.height - W * this.s) / 2; this.bg = this.rink();
  }
  X(x) { return this.ox + x * L * this.s; } Y(y) { return this.oy + y * W * this.s; }
  rink() {
    const c = document.createElement('canvas'); c.width = this.cv.width; c.height = this.cv.height;
    const g = c.getContext('2d'), s = this.s, X = v => this.ox + v * s, Y = v => this.oy + v * s;
    const board = (o, r) => { const x = X(-o), y = Y(-o), w = (L + 2 * o) * s, h = (W + 2 * o) * s; r *= s; g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    g.fillStyle = '#10161a'; g.fillRect(0, 0, c.width, c.height);
    board(.55, 3.4); g.fillStyle = '#f3f5f6'; g.fill(); board(.12, 3.05); g.fillStyle = '#1b2a38'; g.fill();
    g.save(); board(0, 3); g.clip(); g.fillStyle = FLOOR; g.fillRect(X(0), Y(0), L * s, W * s);
    for (let i = 0; i < 40; i++) { g.fillStyle = ['rgba(120,72,20,.10)', 'rgba(255,240,210,.10)', 'rgba(120,72,20,.04)'][(i * 7) % 3]; g.fillRect(X(0), Y(i * .5), L * s, .5 * s); }
    g.strokeStyle = LINE; g.fillStyle = LINE; g.lineWidth = Math.max(1, s * .12);
    const arc = (x, y, r, a = 0, b = 7) => { g.beginPath(); g.arc(X(x), Y(y), r * s, a, b); g.stroke(); }, dot = (x, y) => { g.beginPath(); g.arc(X(x), Y(y), s * .16, 0, 7); g.fill(); };
    g.beginPath(); g.moveTo(X(20), Y(0)); g.lineTo(X(20), Y(W)); g.stroke(); arc(20, 10, 3); dot(20, 10);
    for (const e of [0, 1]) {
      const f = x => e ? L - x : x, x0 = Math.min(f(3), f(8.4)); g.fillStyle = 'rgba(31,78,140,.13)'; g.fillRect(X(x0), Y(5.5), 5.4 * s, 9 * s); g.strokeRect(X(x0), Y(5.5), 5.4 * s, 9 * s); g.fillStyle = LINE; dot(f(8.4), 10); dot(f(10.4), 10);
      arc(f(3), 10, 1.5, e ? Math.PI / 2 : -Math.PI / 2, e ? Math.PI * 1.5 : Math.PI / 2); // goalkeeper's area
      g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(X(Math.min(f(3), f(2.08))), Y(9.15), .92 * s, 1.7 * s); g.save(); g.strokeStyle = '#d5262c'; g.lineWidth = Math.max(1.5, s * .2); g.beginPath(); g.moveTo(X(f(3)), Y(9.15)); g.lineTo(X(f(2.2)), Y(9.3)); g.lineTo(X(f(2.2)), Y(10.7)); g.lineTo(X(f(3)), Y(10.85)); g.stroke(); g.restore();
    }
    g.restore(); return c;
  }
  /** Remember the engine's current positions as movement targets. */
  snap() { this.tg = []; this.m.T.forEach((T, t) => T.L.forEach(u => { this.tg.push({ u, t, x: u.x, y: u.y, gk: u.k === 0 && !T.pull }); })); this.holder = this.m.h; }
  play(res, dur, now) {
    this.an = { t0: now, dur, from: { x: this.ball.x, y: this.ball.y }, to: res.to, kind: res.kind, shot: res.shot };
    if (res.shot) { const s = res.shot, moved = Math.hypot(s.from[0] - this.ball.x, s.from[1] - this.ball.y) > .03, spot = s.how === 'pen' || s.how === 'dfh'; this.an.split = moved ? .5 : 0; this.an.dur = Math.max(dur, 260) * (moved ? 1.8 : 1.1) * (spot ? 2 : 1); }
    else this.snap();
    return this.an.dur;
  }
  frame(now, dt) {
    const a = this.an, b = this.ball; let z = 0;
    if (a) {
      const p = Math.min(1, (now - a.t0) / a.dur), e = v => v < .5 ? 2 * v * v : 1 - (2 - 2 * v) ** 2 / 2;
      const seg = (f, to, v, h) => { b.x = f[0] + (to[0] - f[0]) * v; b.y = f[1] + (to[1] - f[1]) * v; z = Math.sin(Math.PI * v) * h; };
      const f = [a.from.x, a.from.y];
      if (a.shot) { if (p < a.split) seg(f, a.shot.from, e(p / a.split), 0); else seg(a.shot.from, a.shot.to, Math.min(1, (p - a.split) / (1 - a.split) * 1.35), .5); }
      else seg(f, a.to, Math.min(1, e(p) * 1.12), a.kind === 'long' ? .5 : 0);
      if (p >= 1) { if (a.shot) this.snap(); this.an = null; }
    }
    const k = 1 - Math.exp(-dt / 120), g = this.g, s = this.s, R = s * .82;
    g.drawImage(this.bg, 0, 0);
    const draw = this.tg.map(o => { let d = this.disp.get(o.u); if (!d) this.disp.set(o.u, d = { x: o.x, y: o.y }); d.x += (o.x - d.x) * k; d.y += (o.y - d.y) * k; return { ...o, d }; }).sort((p, q) => p.d.y - q.d.y);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineCap = 'round';
    for (const o of draw) {
      const x = this.X(o.d.x), y = this.Y(o.d.y), c = o.gk ? (o.t ? '#e8792b' : '#f7d038') : this.cols[o.t], an = Math.atan2(this.Y(b.y) - y, this.X(b.x) - x);
      g.fillStyle = 'rgba(60,30,0,.28)'; g.beginPath(); g.ellipse(x + R * .2, y + R * .4, R, R * .75, 0, 0, 7); g.fill();
      if (!o.gk) { const q = an + .5; g.strokeStyle = '#2b1a0c'; g.lineWidth = s * .2; g.beginPath(); g.moveTo(x + Math.cos(q) * R * .7, y + Math.sin(q) * R * .7); g.lineTo(x + Math.cos(q) * R * 1.75, y + Math.sin(q) * R * 1.75); g.lineTo(x + Math.cos(q - .28) * R * 1.95, y + Math.sin(q - .28) * R * 1.95); g.stroke(); }
      g.fillStyle = c; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); g.lineWidth = s * .14; g.strokeStyle = o.u === this.holder ? '#fff' : 'rgba(10,14,18,.65)'; g.stroke();
      g.fillStyle = ink(c); g.font = `700 ${R * 1.2}px "Barlow Condensed",sans-serif`; g.fillText(this.no.get(o.u) || '', x, y + R * .07);
    }
    const h = draw.find(o => o.u === this.holder);
    if (h && !(a && a.shot)) { const x = this.X(h.d.x), y = this.Y(h.d.y) - R * (h.d.y < .12 ? -1.9 : 1.9), n = surname(h.u.p.n); g.font = `600 ${Math.max(R * 1.25, 11 * Math.min(window.devicePixelRatio || 1, 2.5))}px "Barlow Condensed",sans-serif`; g.lineWidth = s * .28; g.lineJoin = 'round'; g.strokeStyle = 'rgba(255,248,235,.85)'; g.strokeText(n, x, y); g.fillStyle = '#14100a'; g.fillText(n, x, y); }
    const bx = this.X(b.x) + (a ? 0 : R * 1.1), by = this.Y(b.y) + (a ? 0 : R * .8), r = Math.max(s * .27, 2.5);
    g.fillStyle = 'rgba(60,30,0,.4)'; g.beginPath(); g.ellipse(bx, by + s * .15 + z * s * .4, r, r * .7, 0, 0, 7); g.fill();
    g.fillStyle = '#0c0c0e'; g.beginPath(); g.arc(bx, by - z * s * .8, r, 0, 7); g.fill(); g.lineWidth = Math.max(1, s * .07); g.strokeStyle = '#fff'; g.stroke();
  }
}
