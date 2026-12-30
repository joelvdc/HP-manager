// Acts a Match out on a canvas. The engine decides what happens, one touch at a time; here ten skaters with speed,
// momentum and a role move about so that it does. Nothing in this file can change a result.
import { tr } from './i18n.js';
import { FORMS } from '../engine/tactics.js';
const { hypot, min, max, sin, cos, atan2, random, PI, sign, abs } = Math;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, k) => a + (b - a) * k, rnd = (a, b) => a + random() * (b - a), gap = (a, b) => hypot(a.x - b.x, a.y - b.y);
const GL = 37, C = 10, POST = .85, SKA = 0; // goal line, middle of the goal, half its width; distances in metres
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
/** Would a straight line between two points run through a goal cage? */
const caged = (a, b) => [0, 1].some(e => { const x0 = e ? GL : L - GL - .95, x1 = x0 + .95; for (let i = 1; i < 12; i++) { const x = lerp(a.x, b.x, i / 12), y = lerp(a.y, b.y, i / 12); if (x > x0 && x < x1 && abs(y - C) < POST + .1) return true; } return false; });
/** Keep a point inside the boards, round corners included. */
const inside = (p, r = .5) => { p.x = clamp(p.x, r, L - r); p.y = clamp(p.y, r, W - r); const cx = p.x < 3 ? 3 : p.x > L - 3 ? L - 3 : p.x, cy = p.y < 3 ? 3 : p.y > W - 3 ? W - 3 : p.y, d = hypot(p.x - cx, p.y - cy); if (cx !== p.x && cy !== p.y && d > 3 - r) { p.x = cx + (p.x - cx) / d * (3 - r); p.y = cy + (p.y - cy) / d * (3 - r); } return p; };
/** The teams change ends, and benches, for the second half and again for the second half of extra time. */
export const turned = half => half % 2 === 0;

export class MatchView {
  constructor(m, cols) {
    this.m = m; m.rec = true; this.flip = turned(m.half); this.cols = cols; this.A = new Map(); this.gone = new Set(); this.b = { x: L / 2, y: C, z: 0 }; this.own = this.look = null; this.t = m.poss; this.clock = 0; this.P = []; this.force = new Map();
    this.cam = { x: L / 2, y: C, z: 1 }; this.zoom = 1; this.sp = null; this.nextThink = this.nextRun = 0; this.sign = ''; this.fade = 0; this.net = 0; this.brk = this.hot = this.rush = 0;
    this.held = 0; this.last = null; this.below = this.low = false; this.shown = []; this.names = 'own'; this.big = false;
    this.lines(m.lines(), true); this.kickoff(m.h);
  }
  /** The engine lets the home team attack towards x = 40 all match long; after a change of ends the rink is drawn the other way round. Both benches stay on the timekeepers' side. */
  gate(t) { return { x: t ? 24 : 16, y: this.flip ? .4 : W - .4 }; }
  attach(cv) { this.cv = cv; this.g = cv.getContext('2d'); this.bg = null; this.resize(); }
  resize() {
    const r = this.cv.getBoundingClientRect(), d = min(window.devicePixelRatio || 1, 2.5); if (!r.width) return; this.d = d;
    this.cv.width = max(1, Math.round(r.width * d)); this.cv.height = max(1, Math.round(r.height * d));
    this.s = min(this.cv.width / (L + PAD * 2), this.cv.height / (W + PAD * 2));
    this.ox = (this.cv.width - L * this.s) / 2; this.oy = (this.cv.height - W * this.s) / 2; this.bg = this.rink(1.4);
  }
  rink(q) {
    const c = document.createElement('canvas'); c.width = this.cv.width * q; c.height = this.cv.height * q;
    const g = c.getContext('2d'), s = this.s * q, X = v => this.ox * q + v * s, Y = v => this.oy * q + v * s;
    const board = (o, r) => { const x = X(-o), y = Y(-o), w = (L + 2 * o) * s, h = (W + 2 * o) * s; r *= s; g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    g.fillStyle = '#10161a'; g.fillRect(0, 0, c.width, c.height);
    board(.55, 3.4); g.fillStyle = '#f3f5f6'; g.fill(); board(.12, 3.05); g.fillStyle = '#1b2a38'; g.fill();
    g.save(); board(0, 3); g.clip(); g.fillStyle = FLOOR; g.fillRect(X(0), Y(0), L * s, W * s);
    for (let i = 0; i < 40; i++) { g.fillStyle = ['rgba(120,72,20,.10)', 'rgba(255,240,210,.10)', 'rgba(120,72,20,.04)'][(i * 7) % 3]; g.fillRect(X(0), Y(i * .5), L * s, .5 * s); }
    g.strokeStyle = LINE; g.fillStyle = LINE; g.lineWidth = max(1, s * .12);
    const arc = (x, y, r, a = 0, b = 7) => { g.beginPath(); g.arc(X(x), Y(y), r * s, a, b); g.stroke(); }, dot = (x, y) => { g.beginPath(); g.arc(X(x), Y(y), s * .16, 0, 7); g.fill(); };
    g.beginPath(); g.moveTo(X(20), Y(0)); g.lineTo(X(20), Y(W)); g.stroke(); arc(20, 10, 3); dot(20, 10);
    for (const e of [0, 1]) {
      const f = x => e ? L - x : x, x0 = min(f(3), f(8.4)); g.fillStyle = 'rgba(31,78,140,.13)'; g.fillRect(X(x0), Y(5.5), 5.4 * s, 9 * s); g.strokeRect(X(x0), Y(5.5), 5.4 * s, 9 * s); g.fillStyle = LINE; dot(f(8.4), 10); dot(f(10.4), 10);
      arc(f(3), 10, 1.5, e ? PI / 2 : -PI / 2, e ? PI * 1.5 : PI / 2); // goalkeeper's area
      g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(X(min(f(3), f(2.08))), Y(9.15), .92 * s, 1.7 * s); g.save(); g.strokeStyle = '#d5262c'; g.lineWidth = max(1.5, s * .2); g.beginPath(); g.moveTo(X(f(3)), Y(9.15)); g.lineTo(X(f(2.2)), Y(9.3)); g.lineTo(X(f(2.2)), Y(10.7)); g.lineTo(X(f(3)), Y(10.85)); g.stroke(); g.restore();
    }
    g.restore(); return c;
  }

  // ---------------------------------------------------------------- players
  /** Set who is on the rink. Whoever leaves skates to the bench, whoever comes on starts there. */
  lines(S, cut) {
    if (!S) return; this.side = S; const on = new Set();
    S.forEach((T, t) => T.L.forEach(([u, k]) => {
      on.add(u); let a = this.A.get(u); const g = this.gate(t);
      if (!a) { a = { u, t, x: g.x, y: g.y, vx: 0, vy: 0, tx: 0, ty: 0, go: 0, face: -PI / 2, leg: random() * 6, ph: random() * 9, stun: 0, down: 0, run: null, mark: null }; this.A.set(u, a); }
      if (this.gone.delete(a)) a.run = null; a.k = k; a.net = k === 0 && !T.pull; a.sl = k === 0 && T.pull ? ['FW', .78, .5] : FORMS[this.m.T[t].tac.form][k] || ['MF', .5, .5];
    }));
    for (const [u, a] of this.A) if (!on.has(u)) { if (cut) this.A.delete(u); else this.gone.add(a); }
    if (cut) this.gone.clear();
  }
  who(u) { return (u && this.A.get(u)) || null; }
  team(t) { return this.side[t].L.map(([u]) => this.A.get(u)); }
  gk(t) { return this.team(t).find(a => a.net) || null; }
  top(a) { return (5.6 + a.u.p.a[SKA] * .032) * (a.net ? .75 : 1); }
  near(t, p, not) { let b = null, d = 1e9; for (const a of this.team(t)) if (!a.net && a !== not && !a.down) { const g = gap(a, p); if (g < d) { d = g; b = a; } } return b; }
  /** Switch between the rink and a team's own view, where it always attacks towards x = 40. */
  mir(t, x, y) { return t ? { x: L - x, y: W - y } : { x, y }; }

  /** Where a skater belongs when nothing special is going on. */
  base(a, has, bp, by) {
    const [pos, sx, sy] = a.sl, T = this.m.T[a.t].tac, w = this.clock * .55 + a.ph; let x, y;
    if (has) {
      const k = clamp((bp - .3) / .28, 0, 1), ax = pos === 'DF' ? .6 : pos === 'MF' ? .73 : .86, ay = pos === 'FW' && abs(sy - .5) < .1 ? .5 + sin(w) * .22 : .5 + (sy - .5) * 1.12;
      x = lerp(sx - .04, ax, k) + (T.ment - 2) * .012 + cos(w * 1.3) * .035 * k; y = lerp(sy, ay, k) + sin(w * 1.7) * .08; if (bp < .3) x = min(x, bp + .42);
    } else {
      const k = clamp((.62 - bp) / .3, 0, 1), up = sx + (T.press - 1) * .1 + (bp - .75) * .25; x = lerp(up, .15 + (sx - .28) * .42 + T.press * .018, k) + (T.ment - 2) * .012;
      y = sy + (by - sy) * (.22 + T.press * .08); if (k > .5) y = .5 + (y - .5) * .72;
    }
    return { x: clamp(x, .04, .965) * L, y: clamp(y, .06, .94) * W };
  }
  /** The goalkeeper stays between the ball and the goal, out a little to close the angle. */
  keep(bo, has) {
    const gx = L - GL, dx = bo.x - gx, dy = bo.y - C, d = max(.5, hypot(dx, dy)); if (has && d > 9) return { x: gx + 1.6, y: C + dy * .05 };
    if (dx < .4) return { x: gx + .35, y: C + sign(dy) * min(.62, abs(dy)) }; const o = clamp(d * .16, .5, 1.25); return { x: gx + max(.4, dx / d * o), y: C + clamp(dy / d * o * 1.1, -.8, .8) };
  }
  think() {
    const b = this.b;
    for (const t of [0, 1]) {
      const bo = this.mir(t, b.x, b.y), bp = clamp(bo.x / L, 0, 1), by = clamp(bo.y / W, 0, 1), has = this.t === t, me = this.team(t), out = me.filter(a => !a.net), foes = this.team(1 - t).filter(a => !a.net).map(a => ({ a, ...this.mir(t, a.x, a.y) }));
      const set = (a, p, go = 0) => { const q = this.mir(t, p.x, p.y); a.tx = q.x; a.ty = q.y; a.go = go; }, g = me.find(a => a.net);
      if (this.sp) { this.setPiece(t, out, g, set); continue; }
      if (g) set(g, this.keep(bo, has), 1);
      if (this.rush > this.clock && !this.own) { for (const p of out) { const h = this.mir(t, p.x, p.y); set(p, { x: lerp(h.x, bo.x, .8), y: clamp(C + (h.y - C) * 1.3, 2, W - 2) }, 2); } continue; } // the penalty is taken: everybody races in
      if (has) this.attack(t, out, foes, bo, bp, by, set); else this.defend(t, out, foes, bo, bp, by, set);
    }
  }
  attack(t, me, foes, bo, bp, by, set) {
    this.runs(t, me, bo, bp); const more = me.length > foes.length && bp > .5;
    // A man more: spread out wide around the box and keep the ball moving.
    const wide = more ? this.share(me, [[24, C], [30.5, 3.4], [30.5, 16.6], [36, C + (by > .5 ? -2.6 : 2.6)], [27, 7]], t) : null;
    for (const a of me) {
      if (a.run && this.clock < a.run.until) { set(a, a.run, 2); continue; } a.run = null;
      const w = wide ? wide.get(a) : this.base(a, true, bp, by), h = this.mir(t, a.x, a.y);
      if (a !== this.own) {
        let q = null, qd = 3; for (const p of foes) { const d = hypot(p.x - h.x, p.y - h.y); if (d < qd) { q = p; qd = d; } } if (q) { const d = max(.4, qd); w.x += (h.x - q.x) / d * (3 - qd) * .6; w.y += (h.y - q.y) / d * (3 - qd) * .9; } // lose the marker
        const d = hypot(h.x - bo.x, h.y - bo.y); if (d < 3.6 && d > .1) { w.x += (h.x - bo.x) / d * 1.6; w.y += (h.y - bo.y) / d * 2.2; } // give the one on the ball room
      }
      set(a, w, max(this.brk, this.rush) > this.clock ? 2 : 0);
    }
  }
  /** Give every skater one of the spots, each spot to whoever is nearest. */
  share(me, spots, t) {
    const pairs = [], r = new Map(), used = new Set(); for (const a of me) { const h = this.mir(t, a.x, a.y); spots.slice(0, me.length).forEach((s, i) => pairs.push([hypot(h.x - s[0], h.y - s[1]) - (a.spot === i ? 1.5 : 0), a, i])); }
    pairs.sort((p, q) => p[0] - q[0]); for (const [, a, i] of pairs) if (!r.has(a) && !used.has(i)) { used.add(i); a.spot = i; r.set(a, { x: spots[i][0] + sin(this.clock * .7 + a.ph) * .7, y: spots[i][1] + cos(this.clock * .9 + a.ph) * .8 }); } return r;
  }
  defend(t, me, foes, bo, bp, by, set) {
    const T = this.m.T[t].tac, gx = L - GL, close = me.filter(a => !a.stun && !a.down).sort((p, q) => gap(p, this.b) - gap(q, this.b))[0], press = d => { const dx = gx - bo.x, dy = C - bo.y, n = max(.5, hypot(dx, dy)); return { x: bo.x + dx / n * d, y: bo.y + dy / n * d }; };
    if (me.length < foes.length && bp < .62) { // a man short: a tight triangle in front of the goal
      const s = (by - .5) * 5, tri = this.share(me, me.length > 2 ? [[10.2, C + s * .9], [5.8, C - 1.9 + s * .55], [5.8, C + 1.9 + s * .55], [8, C]] : [[8.4, C + s], [5.4, C + s * .3]], t);
      for (const a of me) set(a, a === close && hypot(bo.x - gx, bo.y - C) < 10 && !this.dead ? lerpP(tri.get(a), press(1.8), .6) : tri.get(a), 1); return;
    }
    const taken = new Set(), man = T.press > 0 && (T.press === 2 || bp < .62), hunt = this.hot > this.clock || bp < [.42, .62, 1][T.press], pr = [];
    for (const a of me) for (const f of foes) if (f.a !== this.own) { const w = this.mir(t, a.x, a.y); pr.push([hypot(f.x - w.x, f.y - w.y) - (a.mark === f.a ? 2.5 : 0), a, f]); }
    pr.sort((p, q) => p[0] - q[0]); const m = new Map(); for (const [, a, f] of pr) if (a !== close && !m.has(a) && !taken.has(f.a)) { taken.add(f.a); m.set(a, f); a.mark = f.a; }
    for (const a of me) {
      const w = this.base(a, false, bp, by), f = m.get(a);
      if (a === close && hunt && !this.dead) { set(a, press(bp < .3 ? 1.5 : 1.9), 2); continue; }
      if (f && bp < .75) { const dx = gx - f.x, dy = C - f.y, n = max(.6, hypot(dx, dy)), k = man ? .85 : .4; w.x = lerp(w.x, f.x + dx / n * 1.4, k); w.y = lerp(w.y, f.y + dy / n * 1.4 + (bo.y - f.y) * .06, k); } // goal side of the opponent
      w.x = max(w.x, gx + .9); set(a, w, this.rush > this.clock || this.mir(t, a.x, a.y).x > w.x + 4 ? 2 : 0); // race back when caught up the rink
    }
  }
  /** Every second or so somebody without the ball makes a move: across the goal, round the back, out to shoot. */
  runs(t, me, bo, bp) {
    if (this.clock < this.nextRun || this.dead) return; this.nextRun = this.clock + rnd(.45, 1); const c = me.filter(a => a !== this.own && !a.run && !this.force.has(a) && !a.down); if (!c.length) return;
    const a = c[Math.floor(random() * c.length)], h = this.mir(t, a.x, a.y), up = h.y > C ? 1 : -1, z = random(), pos = a.sl[0], go = (x, y, s) => { a.run = { x: clamp(x, 1, 39), y: clamp(y, 1, 19), until: this.clock + s }; };
    if (bp < .45) { if (pos !== 'DF' || z < .25) go(h.x + rnd(6, 11), h.y + rnd(-5, 5), 1.3); return; }
    if (pos === 'DF' && z < .6) go(rnd(22, 27), C - up * rnd(1, 5), 1.3);
    else if (z < .32) go(35.6, C - up * rnd(1.4, 2.6), 1.3); // across the goal to the far post
    else if (z < .52) go(38.6, C - up * rnd(0, 2.4), 1.7); // round the back
    else if (z < .76) go(rnd(25, 29), C + up * rnd(2, 6.5), 1.3); // out for a shot
    else go(rnd(31, 36), C + up * rnd(6, 8.2), 1.2);
  }
  setPiece(t, out, g, set) {
    const sp = this.sp, att = sp.t === t, sway = a => sin(this.clock * 1.6 + a.ph * 3) * .35;
    if (sp.kind === 'kick') { if (g) set(g, { x: 3.7, y: C }, 1); for (const a of out) if (a.u !== sp.u) set(a, { x: min(a.sl[1] * .66, .44) * L, y: a.sl[2] * W + sway(a) }, 1); return; }
    if (g) set(g, att ? { x: 4.6, y: C } : { x: 3.35, y: C + sway(g) * .3 }, 1); // one against one: everybody else waits in the other half
    out.filter(a => a.u !== sp.u).forEach((a, i) => set(a, att ? { x: 17.6 - i * 1.1, y: 3.6 + i * 4.1 + sway(a) } : { x: 22.4 + i * 1.1, y: 14.8 - i * 3.6 + sway(a) }, 2));
  }

  // ---------------------------------------------------------------- acting out one touch
  /** Put everybody straight into place, as after a cut in a television replay. */
  place() { this.force.clear(); this.brk = 0; this.A.forEach(a => { a.run = a.mark = null; a.stun = a.down = 0; a.dive = null; }); this.think(); for (const t of [0, 1]) for (const a of this.team(t)) { const p = inside({ x: a.tx + rnd(-.4, .4), y: a.ty + rnd(-.4, .4) }); a.x = p.x; a.y = p.y; a.vx = a.vy = 0; a.face = t ? PI : 0; } this.fade = 1; }
  kickoff(h) { const a = this.who(h) || this.team(this.m.poss)[1]; this.t = a.t; this.P = []; this.sign = ''; this.look = null; this.b = { x: L / 2, y: C, z: 0 }; this.dead = true; this.own = a; this.sp = { kind: 'kick', t: a.t, u: a.u }; this.place(); a.x = L / 2 - (a.t ? -.6 : .6); a.y = C; a.face = a.t ? PI : 0; this.force.set(a, { x: a.x, y: a.y }); this.cam.x = L / 2; this.cam.y = C; }
  /** Start a highlight in the middle of play. */
  cut(f) {
    this.flip = turned(f.half);
    this.lines(f.L0, true); this.sp = null; this.dead = false; this.flying = false; this.P = []; this.sign = ''; this.look = null; if (f.from[0] === .5 && f.from[1] === .5) return this.kickoff(f.h0);
    this.t = f.t0; this.b = { x: f.from[0] * L, y: f.from[1] * W, z: 0 }; const a = this.own = this.who(f.h0); this.place(); if (a) { a.x = this.b.x; a.y = this.b.y; } this.cam.x = this.b.x; this.cam.y = this.b.y;
  }
  get done() { return !this.P.length; }
  add(...p) { this.P.push(...p); }
  /** Send the ball somewhere. r skates to meet it there. */
  fly(to, { r, v = 15, h = 0, then } = {}) {
    let a, q; return { d: 1, r, on: p => { const b = this.b; q = typeof to === 'function' ? to() : to; a = { ...b }; if (caged(a, q)) h = max(h, 1.6); p.d = max(.1, gap(a, q) / v); this.own = null; this.flying = true; if (r) this.force.set(r, { x: q.x, y: q.y, by: this.clock + p.d }); },
      tick: k => { const b = this.b, e = 1 - (1 - k) ** 1.25; b.x = lerp(a.x, q.x, e); b.y = lerp(a.y, q.y, e); b.z = a.z * (1 - k) + sin(PI * k) * h; }, off: () => { this.flying = false; if (r) { this.force.delete(r); this.own = r; this.t = r.t; } if (then) then(); } };
  }
  /** Where a team-mate can meet the ball: the engine's spot, or as near to it as they get in the time. */
  meet(r, e, time) { const d = gap(r, e), m = max(1.2, this.top(r) * time * .8), k = d > m ? m / d : 1; return inside({ x: lerp(r.x, e.x, k), y: lerp(r.y, e.y, k) }, .7); }
  /** A loose ball: it comes off the boards or the pads while r races to it, and they meet on the way. */
  chase(r, e, v, h) {
    const q = {}, w = { d: 0 }, go = this.fly(q, { r, v, h }), on = go.on; go.before = () => { let t = .3; for (let i = 0; i < 8; i++) { Object.assign(q, this.meet(r, e, t)); t = lerp(t, max(.25, gap(this.b, q) / v), .6); } w.d = t; }; go.on = p => { on(p); p.d = max(p.d, w.d); this.force.set(r, { x: q.x, y: q.y, by: this.clock + p.d }); }; return go;
  }
  /** Skate with the ball, away from the nearest opponent. */
  carry(o, d, to, sp) {
    return { d, on: () => { if (!to) { const s = o.t ? -1 : 1, q = this.near(1 - o.t, o), tight = q && gap(o, q) < 2.6, side = q ? sign(o.y - q.y) || 1 : 1, far = this.top(o) * d * .6, deep = o.t ? o.x < 9 : o.x > L - 9; to = inside({ x: o.x + s * far * (deep ? .15 : tight ? .35 : .9), y: o.y + (tight ? side * far * .8 : rnd(-.6, .6) * far) }, .8); } this.own = o; this.t = o.t; this.force.set(o, { x: to.x, y: to.y, sp: sp || this.top(o) * .8 }); }, tick: () => gap(o, to) < .5, off: () => this.force.delete(o) };
  }
  /** A pass from the one on the ball to r, now and then off the boards. */
  pass(o, r, e, c, v) {
    const q = {}, wall = o.y < C === e.y < C && abs(e.y - C) > 4 && random() < .3, far = gap(o, e), time = c + far / v, y = e.y < C ? .15 : W - .15;
    const go = { ...this.carry(o, c), before: () => { Object.assign(q, this.meet(r, e, time)); this.force.set(r, { x: q.x, y: q.y, by: this.clock + time }); } }; if (!wall) return [go, this.fly(q, { r, v })];
    return [go, this.fly(() => { const b = this.b, d0 = abs(b.y - y), d1 = abs(q.y - y); return { x: clamp(b.x + (q.x - b.x) * d0 / max(.1, d0 + d1), 3, L - 3), y }; }, { v }), this.fly(q, { r, v: v * .85 })];
  }
  play(f) {
    this.flip = turned(f.half); const L0 = f.L0; this.lines(L0); this.next = f.L1; const e = inside({ x: f.to[0] * L, y: f.to[1] * W }, .6), o = this.who(f.h0), r = this.who(f.h) || o, k = f.kind; this.P = []; this.sign = ''; this.reveal = false; this.look = null; this.brk = 0;
    if (f.so) return this.duel1(f); const fresh = this.sp; this.dead = false;
    if (k === 'whistle') { this.add({ d: .9, on: () => { this.dead = true; this.sign = f.more ? '' : 'Full-time'; } }, { d: .3, on: () => { this.reveal = true; if (f.more) { this.flip = turned(f.after.half); this.lines(f.L1, true); this.kickoff(f.h); } } }); return; }
    this.sp = null; this.force.clear(); if (!o) return this.add({ d: .2 });
    if (f.evs && f.evs.some(z => z.to)) this.add({ d: 1.5, on: () => { this.dead = true; this.sign = 'Time-out'; }, off: () => { this.dead = false; this.sign = ''; } });
    if (this.own !== o) this.add(this.fly(() => ({ x: o.x, y: o.y }), { r: o, v: 13 }));
    if (f.shot) return this.shoot(f, o, r, e);
    if (k === 'pass' || (k === 'long' && f.t0 === f.t)) this.add(...this.pass(o, r, e, fresh ? .1 : rnd(.1, .48), rnd(13, 16) + (k === 'long' ? 3 : 0)));
    else if (k === 'dribble') {
      const q = this.who(f.d), m = min(1, 9 / max(1, gap(o, e))), to = { x: lerp(o.x, e.x, m), y: lerp(o.y, e.y, m) }, s = random() < .5 ? 1 : -1;
      if (q && gap(q, o) > 1.6) this.add({ d: .55, on: () => { this.force.set(q, { x: o.x + (o.t ? -1 : 1), y: o.y, sp: this.top(q) }); this.force.set(o, { x: o.x + (o.t ? -2 : 2), y: o.y, sp: 4 }); }, tick: () => gap(q, o) < 1.5 });
      this.add(this.carry(o, .32, { x: lerp(o.x, to.x, .35), y: clamp(lerp(o.y, to.y, .35) + s * 1.5, 1, W - 1) }), { d: .01, on: () => { if (q) { q.stun = .8; this.force.delete(q); } } }, this.carry(o, .8, to, this.top(o)));
    } else if (k === 'tackle' || k === 'cut' || k === 'long') {
      const d = this.who(f.d) || r; if (f.tackle) this.add(this.duel(o, d), { d: .18, on: () => { o.stun = .7; this.own = d; this.t = d.t; } }); else this.add(...this.steal(o, d, k === 'long' ? { x: d.x, y: d.y } : e));
      if (k === 'long') { // a quick break
        const go = { d: 1.5, on: () => { this.sign = ''; this.brk = this.clock + 3; this.own = d; this.t = d.t; this.force.set(d, { x: d.x + (d.t ? -5 : 5), y: d.y, sp: this.top(d) * .8 }); if (r !== d) this.force.set(r, { x: e.x, y: e.y, sp: this.top(r) * 1.15 }); }, tick: () => (r === d ? true : gap(r, e) < 3.5), off: () => this.force.delete(d) };
        this.add(go, r === d ? this.carry(d, 2, e, this.top(d) * 1.1) : this.fly(() => this.meet(r, e, .7), { r, v: 18 }));
      } else if (f.tackle) this.add(this.carry(r, .25));
    } else if (k === 'clock') this.add(this.carry(o, .4), { d: 1.1, on: () => { this.dead = this.reveal = true; this.sign = '45 seconds are up'; this.own = null; this.t = r.t; } }, this.restart(r));
    else if (k === 'foul') { const d = this.who(f.d), v = this.who(f.v) || o; this.add(...(d ? [this.duel(v, d)] : []), { d: .8, on: () => { v.down = 1; this.own = null; this.dead = true; this.sign = 'Foul'; this.reveal = true; this.t = r.t; if (d) d.stun = .8; } }, this.restart(r)); }
    else if (k === 'stop') this.add({ d: 1.2, on: () => { o.down = 9; this.own = null; this.dead = true; this.sign = 'Injury'; } }, { d: .1, on: () => { this.reveal = true; } }, { d: .5 }, this.restart(r));
    else this.add(this.carry(o, .4, e));
  }
  /** The pass is read: d steps into its path. */
  steal(o, d, e) { const q = {}, c = rnd(.15, .4), time = c + gap(o, e) / 14; return [{ ...this.carry(o, c), before: () => { Object.assign(q, this.meet(d, e, time)); this.force.set(d, { x: q.x, y: q.y, by: this.clock + time }); } }, this.fly(q, { r: d, v: 14 })]; }
  /** Two players go for the ball. */
  duel(o, d) { return { d: .9, on: () => { this.own = o; this.t = o.t; this.force.set(o, { x: o.x + (o.t ? -3 : 3), y: o.y + rnd(-2, 2), sp: 3.6 }); }, tick: () => { this.force.set(d, { x: o.x + (o.t ? -.5 : .5), y: o.y, sp: this.top(d) * 1.15 }); return gap(o, d) < 1.45; }, off: () => { this.force.delete(o); this.force.delete(d); } }; }
  restart(r) { let q; return { d: 1.3, on: () => { this.dead = true; this.t = r.t; q = inside({ x: this.b.x, y: this.b.y }, .7); this.force.set(r, { ...q, sp: 7 }); }, tick: () => gap(r, q) < .6, off: () => { this.force.delete(r); this.own = r; this.dead = false; this.sign = ''; } }; }

  /** The goalkeeper goes for a shot that takes T seconds to y. */
  dive(g, gx, dir, y, T, late) { this.force.set(g, { x: gx - dir * .55, y, by: this.clock + T * (late ? 1.3 : .9), max: 9 }); g.dive = { a: y > g.y ? 1 : -1, until: this.clock + T + .45, from: this.clock + T * .35 }; }
  shoot(f, o, r, e) {
    const s = f.shot, u = this.who(s.u) || o, t = u.t, dir = t ? -1 : 1, gx = t ? L - GL : GL, spot = s.how === 'pen' || s.how === 'dfh', from = { x: s.from[0] * L, y: s.from[1] * W };
    if (spot) {
      const d = this.who(f.d), v = this.who(f.v);
      if (f.foul && d && v) this.add(this.duel(v, d), { d: f.card ? 1.4 : .9, on: () => { v.down = 1; d.stun = 1; this.own = null; this.dead = true; this.sign = f.card === 'red' ? 'Red card' : f.card === 'blue' ? 'Blue card' : 'Foul'; this.card = f.card && { a: d, c: f.card, until: this.clock + 1.6 }; if (f.card) this.off = d; } });
      this.stage(u, s.how, from);
    } else if (s.how === 'wrap') { const y = u.y > C || (abs(u.y - C) < .4 && random() < .5) ? 1 : -1; this.add(this.carry(u, .9, { x: gx + dir * 1.5, y: C + y * .9 }), this.carry(u, .5, { x: gx + dir * .6, y: C + y * 1.75 }, 5)); }
    else this.add({ d: 1.1, on: () => { this.own = u; this.t = t; this.force.set(u, { x: from.x, y: from.y, sp: this.top(u) }); }, tick: () => gap(u, from) < .9, off: () => this.force.delete(u) });
    this.strike(f, u, r, e, spot);
  }
  /** Everybody clears the way for a penalty or a direct free hit. */
  stage(u, how, from) {
    const dir = u.t ? -1 : 1; this.add({ d: 2.6, on: () => { this.force.clear(); this.t = u.t; this.own = null; this.dead = true; if (this.off) { const d = this.off; this.side = this.side.map((T, i) => (i === d.t ? { ...T, L: T.L.filter(([x]) => x !== d.u) } : T)); this.gone.add(this.off); this.off = null; } u.down = 0; this.sign = how === 'pen' ? 'Penalty' : 'Direct free hit'; this.sp = { kind: how, t: u.t, u: u.u }; this.b = { ...from, z: 0 }; this.force.set(u, { x: from.x - dir * 1.9, y: C, sp: 7 }); }, tick: k => k > .75 && gap(u, { x: from.x - dir * 1.9, y: C }) < .5 }, { d: .45, on: () => { this.sign = ''; this.force.set(u, { x: from.x - dir * .75, y: C, sp: 5 }); }, tick: () => gap(u, from) < 1 });
    if (how === 'dfh' && random() < .6) { const s = random() < .5 ? 1 : -1; this.add(this.carry(u, .5, { x: from.x + dir * 2, y: C + s * 1.1 }, 5.5), this.carry(u, .6, { x: from.x + dir * 4, y: C - s * 1 }, 5.5)); } // takes the goalkeeper on
  }
  strike(f, u, r, e, spot) {
    const s = f.shot, t = u.t, dir = t ? -1 : 1, gx = t ? L - GL : GL, y = s.to[1] * W, res = s.res, g = this.gk(1 - t), v = s.how === 'wrap' ? 10 : spot ? 23 : rnd(22, 27), clear = () => { this.sp = null; this.dead = false; this.force.clear(); }; let end;
    const loose = (sp, h = 0) => (r === g && g ? [{ d: .1, on: clear }, this.fly(() => ({ x: g.x + dir * -.5, y: g.y }), { r: g, v: 9 }), { d: .1 }] : [{ d: .01, on: () => { clear(); this.t = r.t; this.hot = this.clock + 2.5; } }, this.chase(r, e, sp, h)]);
    if (res === 'block') { this.add(this.fly(() => { const b = this.b, q = { x: b.x + dir * min(2.6, abs(gx - b.x) * .5), y: b.y + (y - b.y) * .4 }, d = this.near(1 - t, q); if (d) this.force.set(d, { ...q, by: this.clock + .14 }); return q; }, { v }), { d: .01, on: () => { this.reveal = true; } }, ...loose(8, .5)); return; }
    if (res === 'goal') end = { x: gx + dir * .62, y }; else if (res === 'save') end = { x: gx - dir * .75, y }; else if (res === 'post') end = { x: gx, y: C + sign(y - C) * POST }; else end = { x: dir > 0 ? L - .15 : .15, y: spot || s.how === 'empty' ? y + sign(y - C) * rnd(.6, 2) : clamp(y, 3.4, W - 3.4) };
    this.add({ d: .1, on: () => { this.own = u; u.swing = this.clock; if (spot && !f.so) { this.sp = null; this.dead = false; this.rush = this.clock + 3; } } }, { d: .01, on: () => { if (!g) return; const T = gap(this.b, end) / v; this.dive(g, gx, dir, res === 'save' ? y : res === 'goal' ? (random() < .3 ? C - (y - C) : lerp(g.y, y, .5)) : clamp(lerp(g.y, y, .7), C - 1, C + 1), T, res === 'goal'); } }, this.fly(end, { v, h: res === 'miss' ? .5 : rnd(0, .5) }), { d: .01, on: () => { this.reveal = true; } });
    if (res === 'goal') {
      this.add({ d: 2.5, on: () => { this.dead = true; this.net = .5; this.force.clear(); const c = { x: gx - dir * rnd(3, 7), y: random() < .5 ? 2 : W - 2 }; this.force.set(u, { ...c, sp: 6.5 }); this.team(t).filter(a => a !== u && !a.net).forEach((a, i) => this.force.set(a, { x: c.x - dir * (1 + (i % 2) * .9), y: c.y + (c.y < C ? 1 : -1) * (.6 + i * .6), sp: 6.5, mob: 1 })); this.look = u; } });
      this.add({ d: .2, on: () => { this.look = null; if (!f.so) { this.lines(f.L1, true); this.kickoff(f.h); } } }); return;
    }
    if (f.so) return this.add({ d: .9, on: () => { this.dead = true; } });
    if (res === 'save') this.add(...loose(8, .3)); else if (res === 'post') this.add(...loose(11)); else this.add(...loose(11)); // off the pads, the post or the end boards
  }
  /** One attempt in a shoot-out. */
  duel1(f) { const u = this.who(f.h0); if (!u) return this.add({ d: .1 }); this.dead = true; this.own = null; const s = f.shot; this.stage(u, 'pen', { x: s.from[0] * L, y: s.from[1] * W }); this.strike(f, u, u, this.b, true); }

  // ---------------------------------------------------------------- time
  update(dt) { dt = min(dt, .4); while (dt > 0) { const d = min(dt, .03); dt -= d; this.step(d); } }
  step(dt) {
    this.clock += dt; const p = this.P[0], b = this.b;
    if (this.reveal && this.next) { if (this.side !== this.next) this.lines(this.next); this.next = null; }
    if (p) {
      if (p.e === undefined) { p.e = 0; if (p.before) p.before(); if (p.on) p.on(p); }
      p.e += dt; const stop = p.tick && p.tick(min(1, p.e / p.d)) === true; if (stop || p.e >= p.d) { if (this.P[0] === p) this.P.shift(); if (p.off) p.off(); }
    }
    if (this.clock >= this.nextThink) { this.nextThink = this.clock + .1; this.think(); }
    const on = [...this.team(0), ...this.team(1)], all = [...on, ...this.gone];
    for (const a of all) {
      if (a.down > 0) { a.down -= dt; a.vx *= .92; a.vy *= .92; continue; } a.stun = max(0, a.stun - dt);
      const off = this.gone.has(a), f = off ? { ...this.gate(a.t), sp: 6.5 } : this.force.get(a), top = this.top(a); let q = f || { x: a.tx, y: a.ty }; const dd = hypot(q.x - a.x, q.y - a.y); if (!a.net && caged(a, q)) q = { x: q.x > L / 2 ? GL + .6 : L - GL - .6, y: C + (abs(a.y - C) > .5 ? sign(a.y - C) : sign(q.y - C) || 1) * 1.7 }; // round the goal, not through it
      const d = hypot(q.x - a.x, q.y - a.y); let v = f ? (f.by ? min(f.max || top * 1.25, dd / max(.06, f.by - this.clock)) : min(f.sp || top, dd * 3.5)) : dd < .25 ? 0 : min(a.go === 2 ? top : a.go ? top * .8 : dd > 5 ? top * .85 : 4.6, dd * 1.7);
      if (a.stun) v *= .25; const ax = (d > .01 ? (q.x - a.x) / d * v : 0) - a.vx, ay = (d > .01 ? (q.y - a.y) / d * v : 0) - a.vy, n = hypot(ax, ay), lim = (f ? (f.max ? 60 : 22) : a.net ? 16 : 9) * dt, k = n > lim ? lim / n : 1; a.vx += ax * k; a.vy += ay * k; // wheels keep rolling
    }
    for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) { // nobody stands on anybody else
      const p1 = on[i], q1 = on[j], dx = q1.x - p1.x, dy = q1.y - p1.y, d = hypot(dx, dy), m = p1.t === q1.t ? 1.7 : 1.5; if (d < m && d > .01) { const k = (m - d) / d * .5 * min(1, dt * 9), f1 = this.force.get(p1), f2 = this.force.get(q1); if (!p1.net && (!f1 || f1.mob)) { p1.x -= dx * k; p1.y -= dy * k; } if (!q1.net && (!f2 || f2.mob)) { q1.x += dx * k; q1.y += dy * k; } }
    }
    for (const a of all) {
      a.x += a.vx * dt; a.y += a.vy * dt; inside(a, .42); const v = hypot(a.vx, a.vy), e = a.x > L / 2 ? GL : L - GL - .95; a.leg += v * dt;
      if (!a.net && a.x > e - .3 && a.x < e + 1.25 && abs(a.y - C) < 1.15) { if (a.x < e + .1 && a.x > L / 2 || a.x > e + .85 && a.x < L / 2) a.x = a.x > L / 2 ? e - .3 : e + 1.25; else a.y = C + (sign(a.y - C) || 1) * 1.15; } // the cage is solid
      const w = !a.net && v > 1.4 ? atan2(a.vy, a.vx) : atan2(b.y - a.y, b.x - a.x); let q = w - a.face; while (q > PI) q -= 2 * PI; while (q < -PI) q += 2 * PI; a.face += q * min(1, dt * (a.net ? 7 : 10));
    }
    for (const a of this.gone) if (gap(a, this.gate(a.t)) < .7) { this.gone.delete(a); this.A.delete(a.u); }
    if (this.own) { const a = this.own, s = this.stick(a), k = min(1, dt * 20); b.x = lerp(b.x, s.x, k); b.y = lerp(b.y, s.y, k); b.z *= .8; }
    const by1 = this.own || (!this.flying && on.filter(a => gap(a, b) < 1.6).sort((p1, q1) => gap(p1, b) - gap(q1, b))[0]); if (by1) this.last = by1; this.held = lerp(this.held, by1 ? 1 : 0, min(1, dt * 14));
    this.fade = max(0, this.fade - dt * 2.6); this.net = max(0, this.net - dt);
    const c = this.cam, z = this.zoom, k = min(1, dt * 2), w = this.look || b; c.z = lerp(c.z, z === 1 ? 1 : this.sp && this.sp.kind !== 'kick' ? z + .3 : z, k); c.x = lerp(c.x, w.x, k * 1.4); c.y = lerp(c.y, w.y, k * 1.4);
  }
  /** The end of a player's stick. With the ball it moves from side to side. */
  stick(a) { const sw = a.swing && this.clock - a.swing < .3 ? sin((this.clock - a.swing) / .3 * PI) * 1.1 : 0, f = a.face + (this.own === a && !a.net ? .25 + sin(a.leg * 1.5 + this.clock * 3) * .45 : .55) - sw, r = a.net ? .75 : 1.15; return { x: a.x + cos(f) * r, y: a.y + sin(f) * r, f }; }

  // ---------------------------------------------------------------- drawing
  draw() {
    if (!this.bg) { this.resize(); if (!this.bg) return; } const g = this.g, z = this.cam.z, cw = this.cv.width, ch = this.cv.height, s = this.s * z, b = this.b, U = x => (this.flip ? L - x : x), V = y => (this.flip ? W - y : y), turn = this.flip ? PI : 0;
    const dx = clamp(cw / 2 - z * (this.ox + U(this.cam.x) * this.s), cw - cw * z, 0), dy = clamp(ch / 2 - z * (this.oy + V(this.cam.y) * this.s), ch - ch * z, 0), X = x => dx + z * (this.ox + U(x) * this.s), Y = y => dy + z * (this.oy + V(y) * this.s), dpr = this.d;
    g.drawImage(this.bg, dx, dy, cw * z, ch * z); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineCap = g.lineJoin = 'round'; const R0 = max(this.s * lerp(1, z, .7) * .74, 7 * this.d), R = R0 * (this.big ? 1.16 : 1), size = max(R0 * 1.25, 11 * this.d) * (this.big ? 1.27 : 1), no = [];
    if (this.net) { g.fillStyle = `rgba(255,220,80,${this.net})`; const x = U(b.x) > L / 2 ? GL : L - GL - .92; g.fillRect(X(U(x)), Y(V(C - POST)), .92 * s, POST * 2 * s); }
    const all = [...this.team(0), ...this.team(1), ...this.gone].sort((p, q) => V(p.y) - V(q.y));
    for (const a of all) {
      const x = X(a.x), y = Y(a.y), c = a.net ? (a.t ? '#e8792b' : '#f7d038') : this.cols[a.t], v = hypot(a.vx, a.vy), flat = a.down > 0, dv = a.dive && this.clock > a.dive.from && this.clock < a.dive.until ? 1 : 0, S = this.stick(a), way = S.f + turn, R1 = R * (a.net ? 1.08 : 1);
      g.fillStyle = 'rgba(60,30,0,.28)'; g.beginPath(); g.ellipse(x + R * .25, y + R * .4, R * 1.05, R * .85, 0, 0, 7); g.fill();
      if (!flat) { const ex = X(S.x), ey = Y(S.y), q = way - 1.1; g.strokeStyle = '#2b1a0c'; g.lineWidth = s * .15; g.beginPath(); g.moveTo(x + cos(way) * R * .5, y + sin(way) * R * .5); g.lineTo(ex, ey); g.lineTo(ex + cos(q) * s * .4, ey + sin(q) * s * .4); g.stroke(); }
      g.save(); g.translate(x, y); g.rotate(a.face + turn);
      if (flat) { g.fillStyle = '#e3bd97'; g.beginPath(); g.arc(R * 1.35, 0, R * .4, 0, 7); g.fill(); g.fillStyle = '#1a1f24'; g.fillRect(-R * 1.8, -R * .5, R, R * .34); g.fillRect(-R * 1.8, R * .16, R, R * .34); g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, R * 1.2, R * .72, 0, 0, 7); g.fill(); }
      else {
        if (a.net) { const w = R1 * (dv ? 1.75 : 1.3); g.fillStyle = '#f4f4f2'; g.strokeStyle = '#20262b'; g.lineWidth = s * .07; for (const q of [-1, 1]) { g.beginPath(); g.rect(R1 * .2, q > 0 ? R1 * .06 : -w, R1 * .72, w - R1 * .06); g.fill(); g.stroke(); } } // leg pads
        else { const st = sin(a.leg * 2.1) * min(1, v / 4), push = abs(st) * R * .35; g.strokeStyle = '#11161a'; g.lineWidth = R * .36; for (const q of [-1, 1]) { const out = (q * st > 0 ? push : 0); g.beginPath(); g.moveTo(-R * .1 - out, q * (R * .55 + out)); g.lineTo(R * .72 - out, q * (R * .45 + out * .6)); g.stroke(); } } // skates push out in turn
        g.fillStyle = c; g.strokeStyle = a === this.own ? '#fff' : 'rgba(10,14,18,.6)'; g.lineWidth = s * (a === this.own ? .15 : .1); g.beginPath(); g.ellipse(0, 0, R1 * .84, R1 * 1.04, 0, 0, 7); g.fill(); g.stroke();
      }
      g.restore(); const t = this.m.T[a.t].nos[a.u.p.i]; if (t) no.push({ a, c, x, y, t });
    }
    this.apart(no, size, cw, ch);
    let sign = null; const put = []; // put: where words stand already
    if (this.sign) {
      const t = tr(this.sign), n = ch * .1, at = v => ch * (v ? .88 : .12); g.font = `600 ${n}px "Barlow Condensed",sans-serif`; const w = g.measureText(t).width / 2, full = v => no.filter(q => abs(q.x - cw / 2) < w + size * .6 && abs(q.y - at(v)) < (n + size) * .5).length;
      if (full(this.low) > full(!this.low)) this.low = !this.low; sign = [cw / 2, at(this.low), w, n]; put.push(sign); // at the top or at the bottom, wherever it hides no number
    }
    const h = this.own || (this.P[0] && this.P[0].r); if (h && !this.sign && this.names !== 'none') {
      const t = this.m.nm(h.u), n = max(R * 1.3, 11 * dpr), x = X(h.x), at = v => Y(h.y) + (v ? 1 : -1) * (R * 1.1 + n * .62); g.font = `600 ${n}px "Barlow Condensed",sans-serif`; const w = g.measureText(t).width / 2;
      const full = v => (at(v) < n * .6 || at(v) > ch - n * .6 ? 9 : 0) + no.filter(q => q.a !== h && abs(q.x - x) < w + size * .4 && abs(q.y - at(v)) < (n + size) * .42).length; if (full(this.below) > full(!this.below)) this.below = !this.below; // the name goes where it covers nobody's number
      this.label(t, x, at(this.below), n); put.push([x, at(this.below), w, n]);
    }
    if (this.names === 'all') { // the others in smaller letters, where they cover no number and no other word
      const n = 10 * dpr; g.font = `600 ${n}px "Barlow Condensed",sans-serif`;
      for (const a of all) if (a !== h || this.sign) {
        const t = this.m.nm(a.u), x = X(a.x), at = v => Y(a.y) + (v ? -1 : 1) * (R * 1.1 + n * .6); if (a.wn !== n) { a.wn = n; a.wide = g.measureText(t).width / 2; } const w = a.wide;
        const free = v => { const y = at(v); return x > w && x < cw - w && y > n * .6 && y < ch - n * .6 && !no.some(q => abs(q.x - x) < w + size * .45 && abs(q.y - y) < (n + size) * .42) && !put.some(q => abs(q[0] - x) < w + q[2] && abs(q[1] - y) < (n + q[3]) * .5); };
        if (!free(a.up)) { if (!free(!a.up)) continue; a.up = !a.up; } this.label(t, x, at(a.up), n); put.push([x, at(a.up), w, n]);
      }
    }
    const r = max(this.s * lerp(1, z, .6) * .24, 2.2 * dpr); let bx = X(b.x), by = Y(b.y) - b.z * s * .7; const sx = X(b.x) + b.z * s * .2, sy = Y(b.y) + r * .5 + b.z * s * .2;
    if (this.last && this.held > .02) { const x = X(this.last.x), y = Y(this.last.y), d = hypot(bx - x, by - y), far = R * (this.last.down > 0 ? 1.35 : 1.05) + r * .7, w = d > .5 ? atan2(by - y, bx - x) : this.last.face + turn; if (d < far) { const k = (far - d) * this.held; bx += cos(w) * k; by += sin(w) * k; } } // beside the player, not on the number
    if (!this.flying) for (let i = 0; i < 6; i++) for (const n of no) { const d = hypot(bx - n.x, by - n.y) || .01, far = size * .5 + r * .5; if (d < far) { bx = n.x + (bx - n.x) / d * far; by = n.y + (by - n.y) / d * far; } }
    g.fillStyle = 'rgba(60,30,0,.4)'; g.beginPath(); g.ellipse(sx, sy, r, r * .7, 0, 0, 7); g.fill();
    this.under = this.flying || no.some(n => hypot(bx - n.x, by - n.y) < size * .4); const ball = () => { g.fillStyle = '#0c0c0e'; g.beginPath(); g.arc(bx, by, r, 0, 7); g.fill(); g.lineWidth = max(1, r * .28); g.strokeStyle = '#fff'; g.stroke(); };
    if (this.under) ball(); // a ball on its way, or in a crowd, passes under the numbers
    g.font = `700 ${size}px "Barlow Condensed",sans-serif`; g.lineJoin = 'round'; g.lineWidth = size * .24;
    for (const n of no) { g.strokeStyle = n.c; g.strokeText(n.t, n.x, n.y); } for (const n of no) { g.fillStyle = ink(n.c); g.fillText(n.t, n.x, n.y); } // after all the players, so that nobody hides them
    if (!this.under) ball(); this.shown = no; this.ballAt = [bx, by];
    const card = this.card; if (card && this.clock < card.until) {
      const x = X(card.a.x), y = Y(card.a.y), w = R * 1.1, k = R * 1.6, at = [[0, -2.3], [0, 2.3], [1.9, 0], [-1.9, 0], [1.7, -1.9], [-1.7, -1.9]].map(([q, v]) => [x + q * R, y + v * R]), full = ([q, v]) => (q < w / 2 || q > cw - w / 2 || v < k / 2 || v > ch - k / 2 ? 9 : 0) + no.filter(n => abs(n.x - q) < (w + size) / 2 && abs(n.y - v) < (k + size * .8) / 2).length;
      const [q, v] = at.reduce((o, a) => (full(a) < full(o) ? a : o)); g.fillStyle = card.c === 'red' ? '#d5262c' : '#2a6fdb'; g.strokeStyle = '#fff'; g.lineWidth = s * .08; g.beginPath(); g.rect(q - w / 2, v - k / 2, w, k); g.fill(); g.stroke(); this.cardAt = [q, v, w, k];
    } else this.cardAt = null;
    if (sign) this.label(this.sign, sign[0], sign[1], sign[3]);
    if (this.fade) { g.fillStyle = `rgba(8,14,18,${this.fade * .8})`; g.fillRect(0, 0, cw, ch); }
  }
  /** Moves shirt numbers off each other where players stand close together, and into the picture at its edges. */
  apart(no, size, cw, ch) {
    const w = size * .98, h = size * .86; for (const n of no) n.y += size * .05;
    for (let k = 0; k < 12; k++) {
      for (let i = 0; i < no.length; i++) for (let j = i + 1; j < no.length; j++) { const p = no[i], q = no[j], dx = (q.x - p.x) / w, dy = (q.y - p.y) / h || .01, d = hypot(dx, dy); if (d < 1) { const m = (1 - d) / d * .5; p.x -= dx * m * w; q.x += dx * m * w; p.y -= dy * m * h; q.y += dy * m * h; } }
      for (const n of no) { if (n.x > -size && n.x < cw + size) n.x = clamp(n.x, w / 2, cw - w / 2); if (n.y > -size && n.y < ch + size) n.y = clamp(n.y, h / 2, ch - h / 2); }
    }
  }
  label(t, x, y, size) { const g = this.g; t = tr(t); g.font = `600 ${size}px "Barlow Condensed",sans-serif`; g.lineWidth = size * .24; g.lineJoin = 'round'; g.strokeStyle = 'rgba(255,248,235,.88)'; g.strokeText(t, x, y); g.fillStyle = '#14100a'; g.fillText(t, x, y); }
}
const lerpP = (a, b, k) => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) });
