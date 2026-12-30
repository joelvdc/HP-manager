// Match simulation, one touch of the ball at a time. The 2D view acts out what `step` returns.
// Rules: 2 x 25 minutes of stopped clock, 45 seconds per attack, rolling substitutions, a direct free hit for the
// 10th team foul and every 5th after it, two minutes a man short for a blue card and four for a red one
// (or until a goal is conceded), extra time of 2 x 5 minutes and then penalties.
import { rnd, rf, ri, clamp, pick, wpick } from './util.js';
import { FORMS } from './tactics.js';
import { fam, ovrAt, SKA, SHO, PAS, DRI, DEF, STA, SET, GKP } from './player.js';

export const LEN = 40, WID = 20, GOAL = .925; // metres; the goal line lies three metres in front of the end boards
const ENDS = [1500, 3000, 3300, 3600];
export const shortName = n => { const p = n.split(' '); return p.length > 1 ? p.slice(1).join(' ') : n; };
const BLUE = 120, RED = 240, SHOTCLOCK = 45;
const MOMENT = ['sec', 'half', 'done', 'pause', 'pens', 'poss', 'firstKick', 'bx', 'by', 'clk', 'brk', 'pre', 'preT', 'h', 'nd', 'free', 'lm', 'lastEv'];
/** Who wears the armband: the first of the team's captains, in order, who is in the match squad and neither sent off nor injured. A captain on the bench keeps it. */
export const wearer = (cp, units) => cp.find(i => units.some(u => u.p.i === i && !u.out && !u.inj));
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export class Match {
  /** sides: [{id,name,tac,xi:[player],bench:[player],ai}] (home first) */
  constructor(sides, opt = {}) {
    this.opt = opt; // {neutral, knockout, agg:[h,a]}
    this.sec = 0; this.half = 1; this.done = false; this.pause = null; this.phase = rnd() * 9;
    this.T = sides.map(s => ({
      id: s.id, name: s.name, cp: s.cp || [], nos: s.nos || {}, tac: { rot: 1, ...s.tac }, ai: s.ai, talk: s.talk || 0, boost: 0, L: s.xi.map((p, k) => this.unit(p, k)), B: s.bench.map(p => this.unit(p, -1)),
      short: [], fouls: 0, pull: false, to: 2, lr: 0,
      st: { sh: 0, on: 0, xg: 0, pos: 0, pa: 0, ok: 0, fo: 0, pen: 0, penG: 0, dfh: 0, dfhG: 0, bl: 0, ye: 0, re: 0, pp: 0, ppG: 0 },
    }));
    const seen = new Set(); this.twins = new Set(); for (const u of [...this.all(0), ...this.all(1)]) { const n = shortName(u.p.n); (seen.has(n) ? this.twins : seen).add(n); }
    this.score = [0, 0]; this.pens = null; this.ev = []; this.goals = [];
    this.poss = rnd() < .5 ? 0 : 1; this.firstKick = this.poss; this.kick(this.poss);
    this.log('info', -1, 'The match begins');
  }
  /** One player for the whole match, on the rink or on the bench. e: energy right now; f: condition he brought. */
  unit(p, k) { return { p, k, x: 0, y: 0, f: p.f, e: 100, r: 6.4, g: 0, a: 0, yc: 0, bc: 0, sec: 0, out: null, box: 0, lock: 0 }; }
  /** The name used in the commentary: a surname, with an initial when somebody else in this match has the same one. */
  nm(u) { const n = shortName(u.p.n); return this.twins.has(n) && n !== u.p.n ? `${u.p.n[0]}. ${n}` : n; }
  all(t) { return [...this.T[t].L, ...this.T[t].B]; }
  captain(t) { return wearer(this.T[t].cp, this.all(t)); }
  /** Say who takes over if the captain has just had to leave the match; the sending-off or the injury stays the event of this touch. */
  armband(t, was) { const i = this.captain(t), e = this.lastEv; if (i === undefined || i === was) return; this.log('cap', t, `${this.nm(this.all(t).find(u => u.p.i === i))} takes over as captain`, { u: i }); this.lastEv = e; }
  get min() { return Math.floor(this.sec / 60) + 1; }
  get clock() { return mmss(Math.min(this.sec, ENDS[this.half - 1])); }
  log(k, t, txt, extra) { const e = { m: `${Math.min(this.min, ENDS[this.half - 1] / 60)}'`, k, t, txt, s: this.score.slice(), ...extra }; this.ev.push(e); this.lastEv = e; return e; }

  slot(t, u) { return u.k === 0 && this.T[t].pull ? ['FW', .78, .5] : FORMS[this.T[t].tac.form][u.k] || ['MF', .5, .5]; }
  /** Skaters on the rink, a fifth one for a pulled goalkeeper included. */
  men(t) { return this.T[t].L.length - (this.T[t].pull ? 0 : 1); }
  isShort(t) { return this.T[t].short.length > 0; }
  /** Effective attribute, after position, tiredness, morale, home support and team talk. */
  eff(t, u, i) {
    const T = this.T[t], pos = this.slot(t, u)[0];
    let v = u.p.a[i] * fam(u.p.p, pos) * (.84 + .16 * Math.sqrt(clamp(u.f, 5, 100) / 100)) * (.88 + .12 * Math.sqrt(clamp(u.e, 0, 100) / 100)) * (.965 + u.p.m * .0005);
    if (!this.opt.neutral && t === 0) v += 2.1;
    return v + T.talk + (this.sec < T.boost ? 1.5 : 0);
  }
  keeper(t) { return this.T[t].pull ? null : this.T[t].L.find(u => u.k === 0) || null; }
  skaters(t) { return this.T[t].L.filter(u => u.k !== 0 || this.T[t].pull); }

  // --- positions -----------------------------------------------------------
  place() {
    const w = this.sec / 7 + this.phase;
    for (let t = 0; t < 2; t++) {
      const T = this.T[t], has = this.poss === t, bp = t ? 1 - this.bx : this.bx, by = t ? 1 - this.by : this.by, press = T.tac.press, ment = T.tac.ment - 2;
      for (const u of T.L) {
        const [pos, sx, sy] = this.slot(t, u); let x, y;
        if (pos === 'GK') { x = .083 + (has ? 0 : clamp(bp - .08, 0, .5) * .03); y = .5 + (by - .5) * .1; }
        else if (has) { // build up from the back, then spread around the opponent's area
          const k = clamp((bp - .3) / .28, 0, 1), ax = pos === 'DF' ? .6 : pos === 'MF' ? .73 : .87, ay = pos === 'FW' && Math.abs(sy - .5) < .1 ? .5 + Math.sin(w * .8) * .22 : .5 + (sy - .5) * 1.12;
          x = sx - .06 + (ax - sx + .06) * k + ment * .012; y = sy + (ay - sy) * k;
          x += Math.cos(w + u.k * 1.9) * .035 * k; y += Math.sin(w * 1.3 + u.k * 2.4) * .09;
          if (bp < .3) x = Math.min(x, bp + .42);
        } else { // a box in front of the goal, stretched up the rink when pressing
          const k = clamp((.62 - bp) / .3, 0, 1), dx = .15 + (sx - .28) * .42 + press * .018, up = sx + (press - 1) * .1 + (bp - .75) * .25;
          x = up + (dx - up) * k + ment * .012; y = sy + (by - sy) * (.22 + press * .08);
          if (k > .5) y = .5 + (y - .5) * .72;
          if (this.brk > 0 && this.poss !== t && sx > .4) x = Math.max(x, clamp(bp + .1, .2, .7));
        }
        u.j = u.j ? [u.j[0] * .75 + rf(-.01, .01), u.j[1] * .75 + rf(-.02, .02)] : [0, 0];
        x = clamp(x + u.j[0], .04, .965); y = clamp(y + u.j[1], .06, .94);
        u.x = t ? 1 - x : x; u.y = t ? 1 - y : y;
      }
    }
  }
  kick(t) { // restart from the centre spot
    this.poss = t; this.bx = .5; this.by = .5; this.clk = 0; this.brk = 0; this.pre = null; this.place();
    this.h = this.near(t, .5, .5) || this.T[t].L[0]; this.toBall();
  }
  toBall() { this.h.x = this.bx; this.h.y = this.by; }
  give(t, u) { if (this.poss !== t) { this.clk = 0; this.pre = null; this.brk = 0; } this.poss = t; this.h = u; this.bx = u.x; this.by = u.y; }
  near(t, x, y, skipGK = true, not = null) {
    let b = null, bd = 99;
    for (const u of this.T[t].L) {
      if (u === not || (skipGK && u.k === 0 && !this.T[t].pull)) continue;
      const d = Math.hypot((u.x - x) * LEN, (u.y - y) * WID); if (d < bd) { b = u; bd = d; }
    }
    this.nd = bd; return b;
  }

  // --- clock ---------------------------------------------------------------
  /** Advance one touch of the ball. Returns what happened, for the 2D view. */
  step() {
    if (this.done || this.pause) return null;
    this.lastEv = null; this.x = {};
    const d = rf(2.4, 4.8); this.sec += d; this.clk += d; this.T[this.poss].st.pos += d;
    for (let t = 0; t < 2; t++) {
      const T = this.T[t];
      for (const u of T.L) { const g = u.k === 0 && !T.pull; u.sec += d; u.e = Math.max(0, u.e - d / 60 * (g ? .4 : 7.2 - (u.p.a[STA] - 70) * .06 + (T.tac.press - 1) * 1.2)); u.f = Math.max(8, u.f - d / 60 * (g ? .12 : .34 - (u.p.a[STA] - 70) * .003 + (T.tac.press - 1) * .05)); }
      for (const u of T.B) u.e = Math.min(100, u.e + d / 60 * 8);
      if (T.short.length && this.sec >= T.short[0].end) this.fullAgain(t);
    }
    if (this.sec >= ENDS[this.half - 1]) return this.whistle();
    if (this.clk > SHOTCLOCK) { const t = this.poss, h0 = this.h, from = [this.bx, this.by], L0 = this.lines(); this.give(1 - t, this.near(1 - t, this.bx, this.by)); this.log('info', t, `${this.T[t].name} run out of time: 45 seconds without a shot`); this.place(); this.toBall(); return { from, to: [this.bx, this.by], kind: 'clock', ev: this.lastEv, h0, t0: t, h: this.h, t: this.poss, L0, L1: L0 }; }
    this.aiThink(); for (let t = 0; t < 2; t++) this.rotate(t);
    const from = [this.bx, this.by], h0 = this.h, t0 = this.poss, L0 = this.lines(), res = this.act() || {};
    this.place(); this.toBall();
    return { from, to: [this.bx, this.by], kind: res.kind || 'pass', ev: this.lastEv, shot: res.shot, h0, t0, h: this.h, t: this.poss, L0, L1: this.lines(), ...this.x };
  }
  /** Who is on the rink and in which place, for the 2D view. Only kept when a view asks for it. */
  lines() { return this.rec ? this.T.map(T => ({ pull: T.pull, L: T.L.map(u => [u, u.k]) })) : null; }
  /** A copy of this moment. `load` returns to it, so that a view can look ahead without committing the match to it. */
  save() {
    const s = { clock: this.clock, score: this.score.slice(), ev: this.ev.length, goals: this.goals.length }; for (const k of MOMENT) s[k] = this[k];
    s.T = this.T.map(T => ({ ...T, tac: { ...T.tac }, L: T.L.slice(), B: T.B.slice(), short: T.short.map(x => ({ ...x })), st: { ...T.st }, units: [...T.L, ...T.B].map(u => [u, { ...u }]) }));
    return s;
  }
  load(s) {
    for (const k of MOMENT) this[k] = s[k]; this.score = s.score.slice(); this.ev.length = s.ev; this.goals.length = s.goals;
    s.T.forEach((c, t) => { const T = this.T[t], { units, ...o } = c; for (const k in T) if (!(k in o)) delete T[k]; Object.assign(T, o, { tac: { ...c.tac }, L: c.L.slice(), B: c.B.slice(), short: c.short.map(x => ({ ...x })), st: { ...c.st } }); for (const [u, v] of units) { for (const k in u) if (!(k in v)) delete u[k]; Object.assign(u, v); } });
  }
  whistle() {
    this.sec = ENDS[this.half - 1];
    const rest = n => { for (let t = 0; t < 2; t++) { this.T[t].to = 2; for (const u of this.all(t)) u.e = Math.min(100, u.e + n); } };
    if (this.half === 1) { this.log('half', -1, `Half-time: ${this.scoreline()}`); this.half = 2; rest(45); this.pause = 'half'; this.kick(1 - this.firstKick); return { kind: 'whistle', ev: this.lastEv }; }
    const ag = this.opt.agg || [0, 0], lvl = this.score[0] + ag[0] === this.score[1] + ag[1];
    if (this.half === 2 && this.opt.knockout && lvl) { this.log('half', -1, 'Level after 50 minutes. Extra time: two halves of five minutes'); for (let t = 0; t < 2; t++) this.setPull(t, false); this.half = 3; rest(20); this.pause = 'extra'; this.kick(this.firstKick); return { kind: 'whistle', ev: this.lastEv }; }
    if (this.half === 3) { this.half = 4; rest(10); this.kick(1 - this.firstKick); return { kind: 'whistle', ev: this.log('info', -1, 'Second half of extra time') }; }
    if (this.half === 4 && lvl) this.shootout();
    this.log('full', -1, `Full-time: ${this.scoreline()}`);
    this.finish(); return { kind: 'whistle', ev: this.lastEv };
  }
  scoreline() { return `${this.T[0].name} ${this.score[0]}–${this.score[1]} ${this.T[1].name}`; }
  /** Chance of beating the goalkeeper one against one. */
  oneOnOne(t, u, g, base) { const sk = u.p.a[SET] * .55 + u.p.a[SHO] * .45; return clamp(base + (sk + 5 - (g ? g.p.a[GKP] : 20)) * .007, base * .4, .85); }
  shootout() {
    for (let t = 0; t < 2; t++) this.setPull(t, false);
    const pen = [0, 0], can = t => this.all(t).filter(u => !u.out && u.box <= this.sec && u.p.p !== 'GK'), order = [0, 1].map(t => can(t).sort((a, b) => b.p.a[SET] + b.p.a[SHO] - a.p.a[SET] - a.p.a[SHO]));
    const kick = (t, n) => { const u = order[t][n % order[t].length], g = this.keeper(1 - t), ok = rnd() < this.oneOnOne(t, u, g, .36); if (ok) pen[t]++; this.log(ok ? 'pen' : 'miss', t, `Shoot-out: ${this.nm(u)} ${ok ? 'scores' : 'is denied'} (${pen[0]}–${pen[1]})`, { so: { t, u, g, ok } }); };
    for (let n = 0; n < 5; n++) for (let t = 0; t < 2; t++) {
      const left = [5 - n - (t > 0 ? 1 : 0), 5 - n];
      if (pen[0] > pen[1] + left[1] || pen[1] > pen[0] + left[0]) break;
      kick(t, n);
    }
    for (let n = 5; pen[0] === pen[1]; n++) { kick(0, n); kick(1, n); }
    this.pens = pen;
  }
  finish() {
    this.done = true;
    const w = Math.sign(this.score[0] - this.score[1]);
    for (let t = 0; t < 2; t++) for (const u of this.all(t)) if (u.sec) u.r = clamp(u.r + (t ? -w : w) * .25 + (this.score[1 - t] < 2 && (u.p.p === 'GK' || u.p.p === 'DF') ? .3 : 0), 3, 10);
  }

  // --- the ball ------------------------------------------------------------
  act() {
    const t = this.poss, o = 1 - t, T = this.T[t], O = this.T[o], h = this.h, tac = T.tac;
    const prog = t ? 1 - this.bx : this.bx, cy = Math.abs(this.by - .5), gk = h.k === 0 && !T.pull;
    const def = this.near(o, this.bx, this.by), press = clamp(1 - this.nd / 4.5, 0, 1) * (.8 + O.tac.press * .2);
    const adv = this.men(t) - this.men(o); // a man more on the power play or with the goalkeeper pulled
    if (rnd() < .00016 + (h.e < 25 ? .0002 : 0)) this.injure(t, h);
    if (this.h !== h) return { kind: 'stop' };
    if (this.brk > 0) this.brk--;

    // Open goal: the other side has taken its goalkeeper off.
    if (O.pull && !gk && prog > .25 && rnd() < (prog > .5 ? .8 : .3)) return this.shoot(h, (GOAL - Math.min(prog, .88)) * LEN, 1, press, 'empty');
    // Shoot?
    const dx = (GOAL - prog) * LEN, dy = cy * WID, dist = Math.hypot(dx, dy);
    if (prog > .56 && !gk) {
      if (dx <= .3) { if (rnd() < .16) return this.shoot(h, 1.6, .16, press, 'wrap'); } // behind the goal
      else {
        const ang = clamp(Math.atan2(1.7 * dx, dx * dx + dy * dy - .72) / .5, .1, 1);
        let p = dist < 4 ? .42 : dist < 7 ? .24 : dist < 10 ? .15 : dist < 14 ? .07 : .015;
        p *= [1, .72, 1.3, 1, 1.05][tac.style] * (tac.style === 4 && dist > 7 ? 1.9 : 1) * (this.clk > 34 ? 3 : 1) * (this.brk > 0 ? 2.6 : 1) * { FW: .72, MF: 1.25, DF: 1.45, GK: 1 }[this.slot(t, h)[0]] / (1 + .3 * h.g); // whoever is scoring gets marked more tightly
        if (rnd() < p) return this.shoot(h, dist, ang, press, 'shot');
      }
    }
    // Take a man on
    this.x.d = def;
    if (prog > .3 && def && !gk && rnd() < clamp(.13 + (this.eff(t, h, DRI) - 74) * .006, .05, .3)) {
      const p = clamp(.6 + adv * .06 + (this.eff(t, h, DRI) * .6 + this.eff(t, h, SKA) * .4 - this.eff(o, def, DEF)) / 72, .25, .88);
      if (rnd() < p) {
        h.r += .02; this.free = h; const nx = clamp(prog + rf(.04, .12), 0, .885);
        this.bx = t ? 1 - nx : nx; this.by = clamp(this.by + rf(-.14, .14) + (.5 - this.by) * .25, .08, .92); return { kind: 'dribble' };
      }
      return this.lose(def, true);
    }
    // Pass
    T.st.pa++;
    const opts = [];
    for (const u of T.L) {
      if (u === h) continue; const keeper = u.k === 0 && !T.pull; if (keeper && prog > .3) continue;
      const g = (u.x - h.x) * (t ? -1 : 1), ds = Math.hypot(g, (u.y - h.y) * .5); this.near(o, u.x, u.y);
      const open = clamp(this.nd / 4, .2, 1.4), fwd = prog < .5 ? 3.4 : 1.1;
      opts.push([u, g, ds, open, Math.exp(-((ds - .2) ** 2) / .06) * Math.exp(g * fwd) * open * (keeper ? .25 : 1)]);
    }
    if (!opts.length) return this.lose(def);
    const [u, g, ds, open] = wpick(opts, z => z[4]), tp = t ? 1 - u.x : u.x, mark = this.near(o, u.x, u.y);
    const p = .955 - ds * .12 - Math.max(0, g) * .08 - (1 - Math.min(1, open)) * .08 - press * .05 - (tp > .6 ? .05 : 0) + adv * .025 + (this.brk > 0 ? .02 : 0)
      + (this.eff(t, h, PAS) - 75) * .0034 - ((mark ? this.eff(o, mark, DEF) : 60) - 75) * .0031 + [0, .018, -.02, .004, 0][tac.style] - (O.tac.press - 1) * .016 - (O.tac.ment < 2 && tp > .6 ? (2 - O.tac.ment) * .008 : 0);
    if (rnd() < clamp(p, .3, .99)) {
      T.st.ok++; h.r += .002; this.pre = h; this.preT = this.sec; this.h = u; this.bx = u.x; this.by = u.y;
      return { kind: ds > .35 ? 'long' : 'pass' };
    }
    h.r -= .015; return this.lose(mark || def);
  }
  /** Possession lost to defender d, unless he fouls. */
  lose(d, tackle) {
    const o = this.poss, t = 1 - o; if (!d) d = this.near(t, this.bx, this.by) || this.T[t].L[0];
    if (rnd() < (tackle ? .39 : .108) + (this.T[t].tac.press - 1) * .03) return this.foul(t, d);
    this.x.d = d; this.x.tackle = !!tackle; d.r += tackle ? .06 : .035; const x = tackle ? this.bx : d.x, y = tackle ? this.by : d.y;
    this.give(t, d); this.bx = x; this.by = y;
    // A quick break when the others are caught up the rink
    const T = this.T[t], O = this.T[o], prog = t ? 1 - x : x;
    if (prog < .6 && rnd() < .13 + (T.tac.style === 3 ? .1 : T.tac.style === 2 ? .04 : 0) + (O.tac.ment - 2) * .035 + (O.tac.press - 1) * .015 + (this.eff(t, d, SKA) - 76) * .0025) {
      const u = wpick(this.skaters(t), z => Math.exp((this.eff(t, z, SKA) - 76) * .06) * (this.slot(t, z)[0] === 'FW' ? 1.3 : 1)) || d, nx = rf(.66, .8);
      if (u !== d) { this.pre = d; this.preT = this.sec + 3; } this.h = u; this.bx = t ? 1 - nx : nx; this.by = clamp(.5 + rf(-.22, .22), .1, .9); this.brk = 2; this.free = u;
      return { kind: 'long' };
    }
    return { kind: tackle ? 'tackle' : 'cut' };
  }
  foul(t, d) {
    const o = 1 - t, v = this.h, T = this.T[t], prog = o ? 1 - this.bx : this.bx, cy = Math.abs(this.by - .5) * WID; d.r -= .05; T.st.fo++; Object.assign(this.x, { d, v, foul: 1 });
    const area = prog > GOAL - .135 && prog < GOAL && cy < 4.5, r = rnd(), red = r < .004, blue = !red && r < .09;
    if (red || blue) {
      this.x.card = red || d.bc >= 2 ? 'red' : 'blue';
      this.poss = o; this.h = v; const third = blue && d.bc >= 2, rd = red || third; d.bc++; d.r -= rd ? 1.4 : .5; if (blue) T.st.bl++; if (rd) T.st.re++;
      this.log(rd ? 'red' : 'blue', t, rd ? `${third ? 'Third blue card' : 'Red card'}! ${this.nm(d)} is sent off and ${T.name} play four minutes a man short` : `Blue card: ${this.nm(d)} sits out two minutes after bringing down ${this.nm(v)}`, { u: d.p.i });
      const cap = this.captain(t); if (rd) d.red = red ? 2 : 1; this.suspend(t, d, rd); this.armband(t, cap);
      return this.setPiece(o, area ? 'pen' : 'dfh');
    }
    if (rnd() < .1) { d.yc++; T.st.ye++; if (d.yc === 2) { this.x.card = 'blue'; d.yc = 0; d.bc++; T.st.bl++; d.r -= .4; this.log('blue', t, `Second warning for ${this.nm(d)}: blue card, two minutes out`, { u: d.p.i }); this.poss = o; this.h = v; this.suspend(t, d, false); return this.setPiece(o, area ? 'pen' : 'dfh'); } this.log('yellow', t, `${this.nm(d)} is warned for a foul on ${this.nm(v)}`, { u: d.p.i }); }
    if (area && rnd() < .42) { this.log('info', o, `Penalty to ${this.T[o].name}!`); return this.setPiece(o, 'pen'); }
    T.fouls++;
    if (T.fouls >= 10 && T.fouls % 5 === 0) { this.log('info', o, `Foul number ${T.fouls} by ${T.name}: direct free hit!`); return this.setPiece(o, 'dfh'); }
    if (T.fouls % 5 === 4 && T.fouls > 8) this.log('info', t, `${T.name} have ${T.fouls} team fouls. The next one costs a direct free hit`);
    const n = this.T[o].L.includes(v) ? v : this.near(o, this.bx, this.by); this.poss = o; this.h = n; this.pre = null; this.clk = Math.min(this.clk, 25);
    return { kind: 'foul' };
  }
  /** Penalty from 5.4 metres or direct free hit from 7.4 metres. */
  setPiece(t, how) {
    const o = 1 - t, T = this.T[t], pool = this.skaters(t).filter(u => u.p.p !== 'GK'), k = (pool.length ? pool : T.L).slice().sort((a, b) => b.p.a[SET] + b.p.a[SHO] - a.p.a[SET] - a.p.a[SHO])[rnd() < .72 ? 0 : 1] || T.L[0], dist = how === 'pen' ? 5.4 : 7.4;
    this.poss = t; this.h = k; this.pre = null; this.clk = 0; this.brk = 0; const x = GOAL - dist / LEN; this.bx = t ? 1 - x : x; this.by = .5; T.st[how]++;
    return this.shoot(k, dist, 1, 0, how);
  }
  shoot(u, dist, ang, press, how) {
    const t = this.poss, o = 1 - t, T = this.T[t], O = this.T[o], g = this.keeper(o); T.st.sh++;
    if (!g && how !== 'pen' && how !== 'dfh') how = 'empty';
    const spot = how === 'pen' || how === 'dfh', adv = this.men(t) - this.men(o), free = this.free === u, brk = this.brk > 0; this.free = null;
    let xg, p;
    if (how === 'empty') { xg = clamp(.85 - dist * .022, .15, .9) * (1 - press * .35); p = xg; }
    else if (spot) { xg = how === 'pen' ? .37 : .26; p = g ? this.oneOnOne(t, u, g, xg) : .9; }
    else {
      xg = .204 * (this.opt.open || 1) * Math.exp(-dist / 5.4) * (.3 + ang * .95) * (1 - press * .4) * (free ? 1.3 : 1) * (this.brk > 0 ? 1.65 : 1) * (1 + clamp(adv, -1, 1) * (adv > 0 ? 1 : .35)) * (this.pre && this.sec - this.preT < 6 ? 1.18 : 1) * (1 + (O.tac.ment - 2) * .045) * [1, 1.05, .97, .97, 1][T.tac.style] * (1 + (T.tac.ment - 2) * .045) * (O.tac.press === 0 ? (dist > 7 ? 1.12 : .9) : 1) + .008;
      xg = clamp(xg, .01, .6); p = g ? clamp(xg * Math.exp((this.eff(t, u, SHO) - 77) * .024) * Math.exp((79 - this.eff(o, g, GKP)) * .037), .004, .8) : .9;
    }
    T.st.xg += xg;
    const from = [this.bx, this.by], goalX = t ? 1 - GOAL : GOAL, shot = (kind, y, x = goalX) => ({ kind: 'shot', shot: { from, to: [x, y], res: kind, how, u, g, xg, brk } });
    const mate = !spot && this.pre && this.pre !== u && T.L.includes(this.pre) && this.sec - this.preT < 12 ? this.pre : null, nm = this.nm(u); if (mate) mate.r += .03;
    if (rnd() < p) {
      const pp = adv > 0 && O.short.length > 0; T.st.on++; this.score[t]++; u.g++; u.r += .75; if (g) g.r -= .13; if (mate) { mate.a++; mate.r += .4; }
      if (spot) T.st[how + 'G']++; else if (pp) T.st.ppG++;
      const txt = { pen: 'from the penalty spot', dfh: 'from the direct free hit', empty: 'into the empty net', wrap: 'on the wraparound' }[how] || (this.brk > 0 ? 'on the counter-attack' : dist > 9 ? 'with a shot from distance' : pick(['with a low shot', 'at the far post', 'with a first-time finish', 'from close range', 'high into the net']));
      this.goals.push({ m: `${this.min}'`, t, n: u.p.n, i: u.p.i, how: how === 'pen' || how === 'dfh' ? how : pp ? 'pp' : '' });
      this.log('goal', t, `GOAL! ${u.p.n} scores ${txt}${mate ? `, set up by ${this.nm(mate)}` : ''}${pp && !spot ? ' on the power play' : ''}`, { u: u.p.i, g: this.goals[this.goals.length - 1] });
      if (O.short.length) this.fullAgain(o, true);
      const y = .5 + rf(-.035, .035); this.kick(o); return shot('goal', y);
    }
    const r = rnd(); this.brk = 0;
    const loose = (mine, near, held = 0) => { // who gets the rebound: the boards keep the ball in play, and a goalkeeper can only now and then smother it
      if (rnd() < mine) { const z = spot && rnd() < .65 ? u : near ? wpick(this.skaters(t), q => (this.slot(t, q)[0] === 'FW' ? 1.8 : 1)) : this.near(t, t ? .15 : .85, rnd()) || u; const x = near ? rf(.8, .885) : rf(.72, .96), y = near ? .5 + rf(-.17, .17) : pick([.12, .88]); this.poss = t; this.h = z; this.clk = 0; this.pre = null; this.bx = t ? 1 - x : x; this.by = y; if (near) this.free = z; } else { const z = g && rnd() < held ? g : this.near(o, t ? .15 : .85, rf(.25, .75)) || g || this.T[o].L[0]; this.give(o, z); if (spot && z !== g) { const x = rf(.6, .76); this.bx = t ? 1 - x : x; this.by = .5 + rf(-.3, .3); } }
    };
    if (spot) { if (g) g.r += .22; if (r < .72) { T.st.on++; this.log('save', t, `${g ? this.nm(g) : 'The defence'} stops the ${how === 'pen' ? 'penalty' : 'direct free hit'} by ${nm}`); loose(.35, true, .08); return shot('save', .5 + rf(-.035, .035)); } this.log('miss', t, `${nm} misses the ${how === 'pen' ? 'penalty' : 'direct free hit'}`); loose(.3, false); return shot('miss', .5 + pick([-1, 1]) * rf(.06, .14)); }
    if (how === 'empty') { this.log('miss', t, `${nm} misses the empty net!`); loose(.15, false); return shot('miss', .5 + pick([-1, 1]) * rf(.06, .14)); }
    if (r < .5) { T.st.on++; g.r += .045 + xg * .35; if (xg > .1 || rnd() < .35) this.log('save', t, pick([`${this.nm(g)} saves from ${nm}`, `${nm} forces a save from ${this.nm(g)}`, `${this.nm(g)} gets a pad to ${nm}'s shot`])); loose(.3, rnd() < .55, .1); return shot('save', .5 + rf(-.04, .04)); }
    if (r < .7) { loose(.34, false); return shot('block', .5 + rf(-.1, .1)); }
    if (r < .745) { u.r += .04; this.log('post', t, `${nm} hits the post!`); loose(.35, true); return shot('post', .5 + pick([-.045, .045])); }
    u.r -= .02; if (xg > .16) this.log('miss', t, `Big chance missed by ${nm}!`); loose(.42, false); return shot('miss', .5 + pick([-1, 1]) * rf(.07, .3), t ? .01 : .99);
  }

  // --- a man short ---------------------------------------------------------
  suspend(t, u, red) {
    const T = this.T[t]; u.box = this.sec + BLUE; if (red) u.out = 'red'; let k = u.k, back = null;
    T.L = T.L.filter(x => x !== u); T.B.push(u); u.k = -1;
    if (k === 0 && !T.pull) { // the reserve goalkeeper comes in and an outfield player makes way
      const g = T.B.find(x => x !== u && x.p.p === 'GK' && this.fit(x)), v = T.L.filter(x => x.k).sort((a, b) => a.p.o - b.p.o)[0];
      if (g) this.enter(t, g, 0, u); if (v && !T.short.length) { k = v.k; back = v; if (g) { T.L = T.L.filter(x => x !== v); T.B.push(v); v.k = -1; } else { v.k = 0; } } else if (g) return this.queue(t, red);
    } else if (k === 0) { T.pull = false; const g = this.bestSub(t, 0); if (g) this.enter(t, g, 0, u); const v = T.L.filter(x => x.k).sort((a, b) => a.p.o - b.p.o)[0]; k = v ? v.k : 1; if (v && !T.short.length) { T.L = T.L.filter(x => x !== v); T.B.push(v); v.k = -1; back = v; } }
    if (T.short.length) { const s = this.bestSub(t, k); if (s) this.enter(t, s, k, u); return this.queue(t, red); }
    T.short.push({ end: this.sec + (red ? RED : BLUE), k, back, len: red ? RED : BLUE }); this.T[1 - t].st.pp++; if (this.pre === u) this.pre = null;
  }
  /** A second suspension starts when the first one ends. */
  queue(t, red) { this.T[t].short.push({ end: 0, len: red ? RED : BLUE }); }
  fullAgain(t, conceded) {
    const T = this.T[t], s = T.short.shift(), n = T.short[0];
    if (n) { n.end = this.sec + n.len; n.k = s.k; n.back = s.back; this.T[1 - t].st.pp++; return; }
    if (T.L.length >= 5) return;
    const u = s.back && T.B.includes(s.back) && this.fit(s.back) ? s.back : this.bestSub(t, s.k); if (u) this.enter(t, u, s.k);
    if (!conceded) this.log('info', t, `${T.name} are back to full strength`);
  }
  fit(u) { return !u.out && !u.inj && u.box <= this.sec; }
  /** Bring bench unit u onto the rink at slot k, standing where `old` was. */
  enter(t, u, k, old) { const T = this.T[t]; T.B = T.B.filter(x => x !== u); T.L.push(u); T.L.sort((a, b) => a.k - b.k); u.k = k; T.L.sort((a, b) => a.k - b.k); if (old) { u.x = old.x; u.y = old.y; } else { u.x = t ? .55 : .45; u.y = .97; } }

  // --- changes -------------------------------------------------------------
  worth(t, u, k) { const pos = k === 0 && !this.T[t].pull ? 'GK' : k === 0 ? 'FW' : FORMS[this.T[t].tac.form][k][0]; return ovrAt(u.p, pos) * (.8 + .2 * Math.sqrt(clamp(u.f, 5, 100) / 100)); }
  bestSub(t, k) {
    const gk = k === 0 && !this.T[t].pull;
    return this.T[t].B.filter(u => this.fit(u) && (gk || u.p.p !== 'GK')).sort((a, b) => this.worth(t, b, k) + b.e * .05 - this.worth(t, a, k) - a.e * .05)[0];
  }
  canSub(t, u) { return this.fit(u); }
  /** Swap a player on the rink with one from the bench. As in the real game there is no limit. */
  sub(t, u, b, manual) {
    const T = this.T[t]; if (!T.L.includes(u) || !T.B.includes(b) || !this.fit(b)) return false;
    const k = u.k; T.L = T.L.filter(x => x !== u); T.B.push(u); u.k = -1; this.enter(t, b, k, u);
    if (this.h === u) this.h = b; if (this.pre === u) this.pre = null; if (this.free === u) this.free = null;
    if (manual) { u.lock = b.lock = this.sec + 240; this.log('sub', t, `${T.name}: ${this.nm(b)} on for ${this.nm(u)}`); }
    return true;
  }
  /** Two players on the rink trade positions. */
  swap(t, a, b) { const k = a.k; a.k = b.k; b.k = k; this.T[t].L.sort((x, y) => x.k - y.k); }
  /** Who is where, so that `undo` can put everybody back while the match is stopped. */
  lineup(t) { const T = this.T[t]; return { form: T.tac.form, L: T.L.slice(), B: T.B.slice(), pull: T.pull, at: this.all(t).map(u => [u, u.k, u.lock, u.x, u.y]), h: this.h, pre: this.pre, free: this.free, ev: this.ev.length, lastEv: this.lastEv }; }
  moved(t, s) { return this.T[t].pull !== s.pull || this.T[t].tac.form !== s.form || s.at.some(([u, k]) => u.k !== k); }
  /** Take back the changes of players and formation since `s`. Other tactics and a time-out stay. */
  undo(t, s) {
    const T = this.T[t]; T.L = s.L.slice(); T.B = s.B.slice(); T.pull = s.pull; T.tac.form = s.form; for (const [u, k, lock, x, y] of s.at) Object.assign(u, { k, lock, x, y });
    this.h = s.h; this.pre = s.pre; this.free = s.free; const keep = this.ev.splice(s.ev).filter(e => e.to); this.ev.push(...keep); this.lastEv = keep[keep.length - 1] || s.lastEv;
  }
  /** A new formation: the skaters on the rink share out its places so that each suits them best. */
  reform(t, form) {
    const T = this.T[t], us = T.L.filter(u => u.k > 0), ks = us.map(u => u.k), fit = (u, k) => ovrAt(u.p, FORMS[form][k][0]) + (u.k === k ? .01 : 0); T.tac.form = form; let best = null, bv = -1;
    const go = (i, left, v, got) => { if (i === us.length) { if (v > bv) { bv = v; best = got; } return; } for (const k of left) go(i + 1, left.filter(x => x !== k), v + fit(us[i], k), [...got, k]); };
    go(0, ks, 0, []); us.forEach((u, i) => { u.k = best[i]; }); T.L.sort((a, b) => a.k - b.k);
  }
  /** Keep legs fresh: change players when someone on the bench would now do better. */
  rotate(t, now) {
    const T = this.T[t]; if (!T.ai && T.tac.rot === 3 && !now) return; if (this.sec < T.lr + 22 && !now) return; T.lr = this.sec;
    const tired = [.17, .3, .46, .3][T.ai ? 1 : T.tac.rot], now_ = (u, k) => this.worth(t, u, k) - (100 - u.e) * tired;
    let best = null, gain = 2.5;
    for (const u of T.L) { if (u.k === 0 || u.lock > this.sec || u === this.h) continue; for (const b of T.B) { if (!this.fit(b) || b.p.p === 'GK' || b.lock > this.sec || b.e < 55) continue; const d = now_(b, u.k) - now_(u, u.k); if (d > gain) { gain = d; best = [u, b]; } } }
    if (best) this.sub(t, ...best);
  }
  /** The rules allow an extra skater only in the last five minutes, or the last minute of extra time. */
  canPull() { return (this.half === 2 && ENDS[1] - this.sec <= 300) || (this.half === 4 && ENDS[3] - this.sec <= 60); }
  /** Take the goalkeeper off for a fifth skater, or bring one back. */
  setPull(t, on) {
    const T = this.T[t]; if (T.pull === on || (on && !this.canPull())) return false; const u = T.L.find(x => x.k === 0); if (!u) { T.pull = false; return false; }
    if (on) { const b = this.T[t].B.filter(x => this.fit(x) && x.p.p !== 'GK').sort((a, c) => ovrAt(c.p, 'FW') + c.e * .05 - ovrAt(a.p, 'FW') - a.e * .05)[0]; if (!b) return false; T.pull = true; this.sub(t, u, b); this.log('info', t, `${T.name} take off their goalkeeper for a fifth skater`); return true; }
    T.pull = false; const g = T.B.filter(x => this.fit(x) && x.p.p === 'GK').sort((a, c) => c.sec - a.sec || c.p.o - a.p.o)[0]; if (g) { this.sub(t, u, g); this.log('info', t, `The goalkeeper is back for ${T.name}`); } return true;
  }
  /** One minute to breathe and listen: two in each half, none in extra time. */
  timeout(t) { const T = this.T[t]; if (T.to < 1 || this.half > 2) return false; T.to--; for (let i = 0; i < 2; i++) for (const u of this.T[i].L) u.e = Math.min(100, u.e + 14); T.boost = this.sec + 180; this.log('info', t, `Time-out for ${T.name}`, { to: 1 }); return true; }
  injure(t, u) {
    const cap = this.captain(t);
    u.inj = Math.max(2, Math.round(Math.exp(rf(.9, 4.1)))); u.f *= .7; const s = this.bestSub(t, u.k);
    this.log('inj', t, `${u.p.n} is hurt and leaves the rink`, { u: u.p.i }); if (s) this.sub(t, u, s); else u.stay = true; this.armband(t, cap);
  }
  aiThink() {
    const m = Math.floor(this.sec / 20); if (m === this.lm) return; this.lm = m;
    for (let t = 0; t < 2; t++) {
      const T = this.T[t]; if (!T.ai) continue;
      const ag = this.opt.agg || [0, 0], lead = this.score[t] + ag[t] - this.score[1 - t] - ag[1 - t], left = ENDS[this.half - 1] - this.sec, late = this.half === 2 || this.half === 4, base = T.b0 ??= T.tac.ment;
      if (late && this.half === 2) T.tac.ment = left < 300 ? (lead < 0 ? 4 : lead === 1 ? 1 : base) : left < 780 ? (lead < 0 ? 3 : lead > 2 ? 1 : base) : base;
      if (late && this.half === 2 && left < 600) T.tac.press = lead < 0 ? 2 : lead > 0 ? 0 : 1;
      const want = late && lead < 0 && lead >= -2 && left < 100 && !T.short.length; if (want !== T.pull) this.setPull(t, want);
      if (this.half < 3 && T.to && left < 700 && lead === -1 && rnd() < .04) this.timeout(t);
    }
  }
  resume() { this.pause = null; }
  /** Play to the end without a view. */
  run() { let n = 0; while (!this.done && n++ < 9000) { if (this.pause) this.resume(); this.step(); } return this; }
}
void ri;
