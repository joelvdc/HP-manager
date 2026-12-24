// Plays whole seasons without a UI and prints league-level sanity numbers. Usage: node tools/sim/season.mjs <seasons> <club> <seed>
import { fmtDate } from '../../src/engine/util.js';
import * as W from '../../src/engine/world.js';
import * as M from '../../src/engine/market.js';
const [, , N = '1', club = 'POR', seed = '5'] = process.argv;
const G = W.newGame(+seed); W.takeJob(G, club, 'Test');
for (let s = 0; s < +N; s++) {
  const st = {}, t0 = Date.now(); let days = 0;
  while (!W.seasonOver(G)) {
    for (const f of W.todays(G)) { const my = W.mySide(G, f); if (my) W.autoPick(G, my); const m = W.simOne(G, f); W.commit(G, f, m); const x = st[f.k] ||= [0, 0, 0, 0]; x[0]++; x[1] += m.score[0] + m.score[1]; if (m.score[0] > m.score[1]) x[2]++; if (m.score[0] === m.score[1]) x[3]++; }
    W.endOfDay(G); W.nextDay(G); M.marketDay(G); if (++days > 400) throw new Error('season never ends: ' + JSON.stringify(G.F.filter(f => !f.s)) + Object.keys(G.cups).filter(k => !G.cups[k].win));
  }
  const ps = Object.values(G.P), avg = lg => { let x = 0, k = 0; for (const q of W.topClubs(G, lg)) for (const p of W.squad(G, q.id).slice().sort((a, b) => b.o - a.o).slice(0, 8)) { x += p.o; k++; } return (x / k).toFixed(1); };
  console.log(`\n== ${G.y} end ${fmtDate(G.d)} players ${ps.length} avgtop8 ${Object.keys(W.LG).map(avg)} ${Date.now() - t0}ms save ${(JSON.stringify(G).length / 1e6).toFixed(2)}MB`);
  console.log('goals/H%/D%', Object.entries(st).map(([k, x]) => `${k}:${x[0]}m ${(x[1] / x[0]).toFixed(2)} ${Math.round(x[2] / x[0] * 100)}/${Math.round(x[3] / x[0] * 100)}`).join(' '));
  for (const lg in W.LG) for (const z of lg === 'pt2' ? ['N', 'S'] : [0]) { const t = W.table(G, lg, z), c = G.cups[lg + '.p']; console.log(lg, z || '', t.slice(0, 6).map(r => r.id + ':' + r.pts).join(' '), '...', t.slice(-3).map(r => r.id + ':' + r.pts).join(' '), '| champ', c ? c.win : t[0].id, 'cup', G.cups[lg + '.c'] ? G.cups[lg + '.c'].win : '-'); }
  const sc = ps.sort((a, b) => b.S[1] - a.S[1]).slice(0, 5).map(p => `${p.n} ${p.c} ${p.S[1]}g/${p.S[0]} ${(p.S[3] / p.S[0]).toFixed(2)}`); console.log(Object.keys(G.cups).filter(k => !k.endsWith('.c') && !k.endsWith('.p')).map(k => `${k}=${G.cups[k].win}`).join(' '), '| scorers', sc.join(', '));
  console.log('goal', G.goal.t, 'bal', G.C[G.me].bal, 'conf', G.conf.toFixed(0), JSON.stringify(G.fin), 'inj', ps.filter(p => p.j).length, 'top', ps.sort((a, b) => b.o - a.o).slice(0, 4).map(p => p.n + ' ' + p.o.toFixed(0)).join(', '));
  // Nobody may play twice in a day; two days running only at tournament weekends.
  const by = {}; for (const f of G.F) for (const id of [f.h, f.a]) (by[id] ||= []).push(f); let twice = 0, close = []; for (const id in by) { by[id].sort((a, b) => a.d - b.d); by[id].forEach((f, i) => { const p = by[id][i - 1]; if (!p) return; if (p.d === f.d) twice++; else if (f.d - p.d < 2 && !(f.n && p.n)) close.push(`${id} ${p.k}/${f.k} ${fmtDate(f.d)}`); }); } console.log('twice', twice, 'close', close.length, close.slice(0, 6).join('; '), 'last', ['pt', 'es', 'it', 'fr', 'pt.p', 'es.p', 'it.p', 'cl'].map(k => k + ' ' + fmtDate(Math.max(...G.F.filter(f => f.k === k).map(f => f.d)))).join(', '));
  const r = W.rollover(G); if (r.sacked) { console.log('SACKED', r.sacked); W.takeJob(G, W.jobOffers(G, G.me)[0]); }
}
