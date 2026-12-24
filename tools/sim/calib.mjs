// Plays many single matches and prints averages, to compare with real results (see data/README.md).
import { R } from '../../src/engine/util.js';
import { newPlayer } from '../../src/engine/player.js';
import { bestXI, bestBench, defaultTactic } from '../../src/engine/tactics.js';
import { Match } from '../../src/engine/match.js';
R.s = 7; let id = 1;
const mk = (o, name, tac = {}) => { const s = [['GK', 1], ['GK', -5], ['DF', 2], ['DF', 0], ['DF', -3], ['MF', 2], ['MF', 1], ['MF', -2], ['FW', 3], ['FW', 1], ['FW', -1]].map(([p, d]) => newPlayer(id++, name + ' ' + p + id, p, o + d, 26, 2026, name, 'POR')); return { s, name, tac: { ...defaultTactic(), ...tac } }; };
const side = q => { const by = Object.fromEntries(q.s.map(p => [p.i, p])), xi = bestXI(q.s, q.tac.form); return { id: q.name, name: q.name, tac: q.tac, ai: q.ai ?? true, xi: xi.map(i => by[i]), bench: bestBench(q.s, xi).map(i => by[i]) }; };
export function play(a, b, n, opt) {
  const S = { gh: 0, ga: 0, w: 0, d: 0, l: 0 }, K = ['sh', 'on', 'xg', 'fo', 'pen', 'penG', 'dfh', 'dfhG', 'bl', 'ye', 're', 'pp', 'ppG', 'pa', 'ok'], st = [{}, {}]; let steps = 0, empty = 0; const mins = {};
  for (let i = 0; i < n; i++) { const m = new Match([side(a), side(b)], opt); m.run(); const [x, y] = m.score; S.gh += x; S.ga += y; S[x > y ? 'w' : x < y ? 'l' : 'd']++; for (let t = 0; t < 2; t++) for (const k of K) st[t][k] = (st[t][k] || 0) + m.T[t].st[k]; empty += m.ev.filter(e => /empty net$/.test(e.txt) && e.k === 'goal').length; for (const u of m.all(0)) (mins[u.p.p + Math.round(u.p.o)] ||= []).push(u.sec / 60); }
  const f = v => (v / n).toFixed(2); void steps;
  return { score: `${f(S.gh)}-${f(S.ga)}`, HDA: [S.w, S.d, S.l].map(v => Math.round(v / n * 100)).join('/'), home: K.map(k => `${k} ${f(st[0][k])}`).join(' '), away: K.slice(0, 13).map(k => `${k} ${f(st[1][k])}`).join(' '), empty: f(empty), mins: Object.entries(mins).map(([k, v]) => `${k}:${Math.round(v.reduce((a, b) => a + b) / v.length)}`).join(' ') };
}
if (process.argv[1].endsWith('calib.mjs')) {
  const N = +process.argv[2] || 300, A = mk(80, 'A');
  console.log('80 v 80', play(A, mk(80, 'B'), N));
  for (const o of [77, 74, 70, 66]) console.log('80 v', o, (({ score, HDA }) => score + ' ' + HDA)(play(A, mk(o, 'B'), N / 2)));
  for (const [k, vs] of [['style', [0, 1, 2, 3, 4]], ['ment', [0, 1, 3, 4]], ['press', [0, 2]], ['form', ['2-2', '2-1-1', '1-1-2']], ['rot', [0, 2, 3]]]) for (const v of vs) { const q = { ...A, tac: { ...defaultTactic(), [k]: v }, ai: false }; const r = play(q, mk(80, 'B'), N / 2, { neutral: true }); console.log(k, v, r.score, r.HDA); }
}
