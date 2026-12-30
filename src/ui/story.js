// Decides how a match is told: which touches are acted out in 2D, and what the commentator says about the others.
import { LEN, GOAL } from '../engine/match.js';
import { sayLines, sideName, fill, tr } from './i18n.js';
const any = a => a[Math.floor(Math.random() * a.length)], maybe = p => Math.random() < p;
export const AHEAD = 7; // touches the engine plays ahead in Highlights, to see a chance coming

/** Play one touch and note everything needed to show it later. Shoot-outs come back as one frame for each attempt. */
export function touch(m) {
  m.rec = true; const at = [m.bx, m.by], L0 = m.lines(), n = m.ev.length, h0 = m.h, t0 = m.poss, before = m.save(), r = m.step(); if (!r) return [];
  const evs = m.ev.slice(n), so = evs.filter(e => e.so), f = { from: at, to: [m.bx, m.by], h0, t0, h: m.h, t: m.poss, L0, L1: m.lines(), half: before.half, ...r, more: !m.done, evs: evs.filter(e => !e.so), after: m.save() };
  return [...so.map(e => {
    const { t, u, g, ok } = e.so, x = GOAL - 5.4 / LEN, L = L0.map((T, i) => ({ pull: false, L: i !== t || T.L.some(z => z[0] === u) ? T.L : [...T.L.slice(0, -1), [u, T.L[T.L.length - 1][1]]] }));
    return { so: true, half: before.half, kind: 'shot', h0: u, h: u, t0: t, t, from: [.5, .5], to: [.5, .5], L0: L, evs: [e], after: before, shot: { u, g, how: 'pen', xg: .36, res: ok ? 'goal' : maybe(.8) ? 'save' : 'miss', from: [t ? 1 - x : x, .5], to: [t ? 1 - GOAL : GOAL, .5 + any([-1, 1]) * (.012 + Math.random() * .022)] } };
  }), f];
}
/** Worth showing in Highlights? */
export const isKey = f => !!f.so || (!!f.shot && (['goal', 'post'].includes(f.shot.res) || ['pen', 'dfh', 'empty'].includes(f.shot.how) || f.shot.xg > (f.shot.res === 'save' ? .11 : .17))) || f.evs.some(e => e.k === 'red' || e.k === 'blue');
/** If a highlight starts with the first of these touches, how many follow it; otherwise -1. After a shot that stays out it runs on, to show who gets the ball. */
export function highlight(fs) {
  const j = fs.findIndex(isKey); if (j < 0) return -1; const t = fs[j].t0; let s = j; if (fs[j].so) return j ? -1 : 0;
  while (s > 0 && j - s < 4 && fs[s - 1].t0 === t && !fs[s - 1].shot && !['whistle', 'stop', 'clock'].includes(fs[s - 1].kind)) s--;
  if (j - s < 2 && s > 0 && !fs[s - 1].shot && fs[s - 1].kind !== 'whistle') s--; // the moment the ball was won
  if (s) return -1; let n = j; if (fs[j].shot && fs[j].shot.res !== 'goal') while (n < j + 2 && fs[n + 1] && !fs[n + 1].so && !['whistle', 'stop', 'clock'].includes(fs[n + 1].kind)) n++;
  return n;
}

export const SAY = {
  back: ['{T} keep it at the back.', '{h0} plays it square to {h}.', '{h} has time on the ball.', '{T} build patiently from behind their goal line.', '{h0} goes short to {h}.', 'No way through yet. {h0} turns back and finds {h}.', '{h} slows things down.'],
  mid: ['{h0} finds {h} on the halfway line.', '{h} looks up for a pass.', '{T} are moving the ball well.', '{h} glides through midfield.', '{h0} and {h} exchange passes.', '{h} picks up speed.', '{O} hold their shape and wait.'],
  flank: ['{h} has it by the boards on the {w}.', '{h0} spreads it to {h} on the {w}.', '{T} come up the {w} with {h}.', '{h} shields the ball against the boards.'],
  att: ['{T} circle around the area. {h} has it.', '{h} looks for an opening.', 'Good spell for {T}. {h} is on the ball.', '{h} takes it at the edge of the area.', '{T} push {O} back towards their goal.', '{h0} threads it through to {h}.', '{h} fakes the shot and keeps it.', 'Quick passing by {T}, {O} are chasing.'],
  behind: ['{h} takes it behind the goal.', '{h0} finds {h} behind the net.', '{h} goes round the back and looks for a team-mate in front.'],
  pp: ['{T} make the extra skater count. {h} has it.', '{O} are a player short and defend in a triangle.', '{T} pass it around the box and wait for the gap.', '{h} has space on the power play.'],
  long: ['{h0} hits it long for {h}.', '{h0} switches play to {h}.', '{h0} uses the boards to reach {h}.', '{h0} picks out {h} from distance.'],
  dribble: ['{h0} skips past {d}.', '{h0} takes on {d} and gets by.', 'Lovely stick work from {h0}.', '{h0} turns away from {d}.', '{h0} leaves {d} behind.'],
  tackle: ['{d} takes the ball off {h0}.', 'Great tackle by {d} on {h0}.', '{h0} tries to go past {d}, who gets a stick in.', '{d} stands up to {h0} and comes away with it.'],
  cut: ['{d} reads the pass and cuts it out.', 'Poor ball from {h0}. {d} intercepts.', '{d} steps in and wins it back for {T}.', '{h0} gives it away to {d}.'],
  brk: ['{T} break! {h} is away…', 'Quick counter-attack, {h} races up the rink…', '{d} wins it and sends {h} clear…', '{O} are caught up the rink. {h} goes…'],
  foul: ['{d} brings down {v}. Foul number {n} by {O}.', 'Foul by {d} on {v}. That is {n} for {O}.', '{v} is hooked by {d}. {O} are on {n} team fouls.', 'Stick foul by {d}. Free hit to {T}.'],
  shot: ['{u} shoots…', '{u} makes room and shoots…', '{u} lets fly…', '{u} goes for goal…', 'A quick shot from {u}…'], far: ['{u} tries from distance…', '{u} hits it from {n} metres…', 'A long shot by {u}…'], close: ['{u} is free in front of goal…', '{h0} finds {u} at the far post…', 'What a chance for {u}…'],
  one: ['{u} is through, one against one…', '{u} only has the goalkeeper to beat…'], wrap: ['{u} comes round from behind the goal…', '{u} tries to tuck it in at the near post…'], empty: ['The goal is empty! {u} aims for it…', '{u} shoots at the open net…'],
  pen: ['{u} stands over the penalty. The referee gives the sign…', '{u} against the goalkeeper from the penalty spot…'], dfh: ['Direct free hit. {u} sets off…', '{u} against the goalkeeper, one on one…', '{u} takes the direct free hit…'],
  block: ['{O} throw a body in the way.', 'Blocked in front of the goal.', 'It hits a skate and stays out.'], wide: ['It flies wide and comes back off the boards.', 'Wide. {h} is first to the rebound.', 'Past the post.'], stop: ['The goalkeeper gets a pad to it.', 'Saved, and {h} has the ball.', 'Straight at the goalkeeper.'],
};
/** The commentator. Remembers recent lines so as not to repeat them. */
export class Voice {
  constructor(m) { this.m = m; this.used = []; this.gap = 0; this.want = 3; this.brief = false; } // brief: say less, between highlights
  line(key, f, x = {}) {
    const nm = u => (u ? this.m.nm(u) : ''), t = ['cut', 'tackle', 'brk', 'foul'].includes(key) ? f.t : f.t0, y = f.t0 ? 1 - f.to[1] : f.to[1];
    const v = { h: nm(f.h), h0: nm(f.h0), d: nm(f.d), v: nm(f.v || f.h0), T: tr(this.m.T[t].name), O: tr(this.m.T[1 - t].name), w: sideName(y > .5 ? 'right' : 'left'), ...x };
    const all = (sayLines() || SAY)[key]; let s = all.filter(z => !this.used.includes(z)); if (!s.length) s = all; s = any(s); this.used.push(s); if (this.used.length > 30) this.used.shift();
    s = fill(s, v); return { t, txt: s[0].toUpperCase() + s.slice(1), k: 'say' };
  }
  /** What to say about a touch: [{t, txt, k, e, r, d}]. `r` marks the line that gives the result away; `d` is how long it stays. */
  say(f) {
    const out = [], ev = (e, d, r) => out.push({ t: e.t, txt: e.txt, k: e.k, e, d, r }), put = (key, d, x, r) => { const l = this.line(key, f, x); out.push({ ...l, d, r }); return l; }, s = f.shot, evs = f.evs.slice(), big = { goal: 3.2, red: 2.8, blue: 2.4, half: 2, full: 2 };
    if (s) {
      const res = evs.length && ['goal', 'save', 'miss', 'post', 'pen'].includes(evs[evs.length - 1].k) ? evs.pop() : null, x = { u: this.m.nm(s.u), n: Math.round(Math.hypot((s.to[0] - s.from[0]) * 40, (s.from[1] - .5) * 20)) }; for (const e of evs) ev(e, big[e.k] || 1.5);
      if (s.how === 'shot' && s.xg < .1) { if (!res && maybe(.8)) return out; if (res) { ev(res, 1.3, true); this.gap = 0; return out; } }
      put(s.how === 'shot' ? (s.brk ? 'one' : x.n > 9 ? 'far' : s.xg > .16 && x.u !== this.m.nm(f.h0) ? 'close' : 'shot') : s.how, s.how === 'pen' || s.how === 'dfh' ? 2 : 1.1, x); out[out.length - 1].k = 'tense';
      if (res) ev(res, big[res.k] || 1.7, true); else put({ block: 'block', miss: 'wide' }[s.res] || 'stop', 1.2, x, true); this.gap = 0; return out;
    }
    const k = f.kind, few = this.brief ? .3 : .6; for (const e of evs) ev(e, big[e.k] || 1.4);
    if (['whistle', 'stop', 'clock'].includes(k)) return out;
    if (k === 'foul') { if (!evs.some(e => 'yellowredblue'.includes(e.k)) && f.d && (!this.brief || maybe(.5))) put('foul', 1.4, { n: f.after.T[1 - f.t].fouls }); }
    else if (k === 'long' && f.t !== f.t0) { put('brk', 1.2); out[out.length - 1].k = 'tense'; }
    else if (k === 'dribble' || k === 'tackle' ? maybe(few * .6) : k === 'cut' || k === 'long' ? maybe(few * .35) : ++this.gap >= this.want) {
      const p = f.t0 ? 1 - f.to[0] : f.to[0], more = f.L0 && f.L0[f.t0].L.length - f.L0[1 - f.t0].L.length > 0;
      if (SAY[k]) put(k, 1.3); else if (f.h !== f.h0) put(p > GOAL - .01 ? 'behind' : more && p > .55 ? 'pp' : p < .36 ? 'back' : Math.abs(f.to[1] - .5) > .33 ? 'flank' : p < .58 ? 'mid' : 'att', 1.3);
    }
    if (out.length) { this.gap = 0; this.want = (this.brief ? 9 : 5) + Math.floor(Math.random() * 8); }
    return out;
  }
}

/** Runs a match touch by touch. mode: '2d' everything on the rink, 'key' only highlights, 'txt' commentary alone. */
export class Show {
  constructor(m, mode, view, on) {
    m.rec = true; this.m = m; this.mode = mode; this.view = view; this.on = on; // on: {line(l, minute), goal(event)}
    this.q = []; this.cur = null; this.how = 'txt'; this.left = 0; this.seen = m.save(); this.voice = new Voice(m); this.words = []; this.wait = 0; this.n = 0; this.ball = [.5, .5];
  }
  /** Is the rink on screen now? */
  get rink() { return this.mode === '2d' || (this.mode === 'key' && this.how === '2d'); }
  /** During a shoot-out nothing can be changed any more. */
  get locked() { return !!(this.cur && this.cur.so) || this.q.some(f => f.so) && (!this.q.length || this.q[0].so); }
  tick(dt) {
    if (this.cur) {
      if (this.how === '2d') { const v = this.view; v.update(dt); if (v.reveal) this.reveal(); if (v.done) { this.reveal(); this.cur = null; } return; }
      for (this.wait -= dt; this.wait <= 0;) { const l = this.words.shift(); if (!l) { this.reveal(); this.cur = null; return; } this.post(l); this.wait += l.d; if (l.r) this.reveal(); } return;
    }
    if (!this.q.length) this.pass();
    if (!this.q.length && (this.m.pause || this.m.done)) return this.m.pause || 'done';
    while (this.q.length < (this.mode === 'key' ? AHEAD : 1) && !this.m.pause && !this.m.done) { const f = touch(this.m); if (!f.length) break; this.q.push(...f); }
    if (this.q.length) this.begin();
  }
  /** At half-time the match goes on by itself if `through` is set. Before extra time it always stops. */
  pass() { const go = this.through && this.m.pause === 'half'; if (go) this.m.resume(); return go; }
  begin() {
    if (this.mode === 'key' && this.left <= 0) this.left = highlight(this.q) + 1;
    const f = this.cur = this.q.shift(), was = this.how; this.shown = false; this.how = this.mode === '2d' || (this.mode === 'key' && this.left > 0) ? '2d' : 'txt'; if (this.left > 0) this.left--;
    if (this.how === '2d') { if (was !== '2d' && (this.n || this.mode === 'key')) this.view.cut(f); this.aim(); this.view.play(f); } else { this.voice.brief = this.mode === 'key'; this.words = this.voice.say(f); this.wait = this.words.length ? 0 : .05; this.ball = f.to; }
    this.n++;
  }
  /** How near the camera is: close in Highlights, and in the full match if `near` is set. */
  aim() { if (this.rink) this.view.zoom = this.mode === 'key' || this.near ? 1.35 : 1; }
  post(l) { this.on.line(l, this.cur.after.sec); }
  /** The touch being shown has reached its outcome: the score, clock and statistics may now say so. */
  reveal() {
    if (this.shown) return; this.shown = true; const f = this.cur; this.seen = f.after; this.ball = f.to;
    if (this.how === '2d') for (const e of f.evs) this.on.line({ t: e.t, txt: e.txt, k: e.k, e }, f.after.sec);
    const g = f.evs.find(e => e.k === 'goal'); if (g) this.on.goal(g);
  }
  setMode(m) {
    if (m === this.mode) return; this.mode = m; this.left = 0; this.aim();
    if (m === 'txt' && this.cur && this.how === '2d') { this.how = 'txt'; this.words = this.shown ? [] : this.voice.say(this.cur); this.wait = 0; }
  }
  /** Bring the engine back to what has been shown, so that a change of team counts from here. A highlight under way is played out. */
  hold() {
    if (this.mode === 'key' && this.how === '2d' && this.left > 0 && this.q.length) this.q.length = Math.min(this.q.length, this.left); else { this.q = []; this.left = 0; }
    const f = this.q[this.q.length - 1] || this.cur; this.m.load(f ? f.after : this.seen); this.held = this.m.ev.length;
  }
  /** Go on after `hold`; adds what the manager changed to the commentary. */
  release() {
    const f = this.q[this.q.length - 1] || this.cur, s = this.m.save(), fresh = this.m.ev.slice(this.held ?? s.ev); this.held = undefined; if (f) f.after = s; if (!f || (f === this.cur && this.shown)) this.seen = s;
    if (f) { f.L1 = this.m.lines(); if (f === this.cur && this.view.next) this.view.next = f.L1; } if (!this.cur || this.shown) this.view.lines(this.m.lines()); for (const e of fresh) this.on.line({ t: e.t, txt: e.txt, k: e.k, e }, s.sec);
  }
  /** Straight to the next stop: half-time, extra time or the end. */
  skip() {
    for (const f of [...(this.cur && !this.shown ? [this.cur] : []), ...this.q]) { this.cur = f; this.shown = false; for (const e of f.evs) this.on.line({ t: e.t, txt: e.txt, k: e.k, e }, f.after.sec); this.shown = true; }
    this.q = []; this.cur = null; this.left = 0; this.how = 'txt'; let n = this.m.ev.length; while (!this.m.done && (!this.m.pause || this.pass())) this.m.step(); this.seen = this.m.save(); this.ball = [this.m.bx, this.m.by];
    for (; n < this.m.ev.length; n++) { const e = this.m.ev[n]; this.on.line({ t: e.t, txt: e.txt, k: e.k, e }, this.m.sec); }
  }
}
