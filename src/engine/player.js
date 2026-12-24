import { rnd, ri, rf, pick, gauss, clamp } from './util.js';
import { NATIONS } from '../data.gen.js';

export const POS = ['GK', 'DF', 'MF', 'FW'];
export const POSNAME = { GK: 'Goalkeeper', DF: 'Defender', MF: 'Midfielder', FW: 'Forward' };
export const ATTR = ['Skating', 'Shooting', 'Passing', 'Stickwork', 'Defending', 'Stamina', 'Set pieces', 'Goalkeeping'];
export const SKA = 0, SHO = 1, PAS = 2, DRI = 3, DEF = 4, STA = 5, SET = 6, GKP = 7, NA = 8;
// Importance of each attribute per position (sums to 1).
const W = {
  GK: [0, 0, 0, 0, 0, 0, 0, 1],
  DF: [.18, .08, .17, .07, .4, .1, 0, 0],
  MF: [.18, .16, .26, .16, .16, .08, 0, 0],
  FW: [.17, .36, .1, .25, .04, .08, 0, 0],
};
const PROFILE = {
  GK: [-22, -45, -20, -40, -40, -8, -40, 0],
  DF: [0, -8, 0, -5, 3, 1, -10, -60],
  MF: [1, -2, 3, 1, -3, 0, -5, -60],
  FW: [2, 3, -3, 2, -13, -2, -3, -60],
};
const NEAR = { 'DF-MF': .955, 'MF-FW': .955, 'DF-FW': .88 };
/** How well a player of position a does in position b. */
export const fam = (a, b) => a === b ? 1 : (a === 'GK' || b === 'GK') ? .35 : NEAR[a + '-' + b] || NEAR[b + '-' + a];
const raw = (at, pos) => { const w = W[pos]; let s = 0; for (let i = 0; i < NA; i++) s += at[i] * w[i]; return s; };
/** Ability of a player when fielded in `pos` (natural position gives the headline rating). */
export const ovrAt = (p, pos) => p.p === pos ? p.o : raw(p.a, pos) * fam(p.p, pos);

export function makeAttrs(pos, ovr) {
  const at = PROFILE[pos].map((o, i) => ovr + o + gauss() * (i === SET ? 6 : 3.5)), diff = ovr - raw(at, pos);
  for (let i = 0; i < NA; i++) at[i] = clamp(Math.round((at[i] + diff) * 10) / 10, 8, 99);
  return at;
}
export function bump(p, delta) {
  for (let i = 0; i < NA; i++) if (i !== GKP || p.p === 'GK') p.a[i] = clamp(p.a[i] + delta * rf(.6, 1.4), 8, 99);
  p.o = clamp(raw(p.a, p.p), 30, 97);
}
export const age = (p, year) => year - p.b;

/** Transfer value in euros. Rink hockey is a small market: a star is worth about as much as a flat. */
export function value(p, year) {
  const a = age(p, year);
  const f = a <= 20 ? 1.35 : a <= 23 ? 1.25 : a <= 27 ? 1.1 : a <= 29 ? 1 : a <= 31 ? .82 : a <= 32 ? .65 : a <= 33 ? .5 : a <= 34 ? .36 : a <= 35 ? .24 : .12;
  const eff = a < 24 ? p.o + Math.max(0, p.t - p.o) * .45 : p.o;
  return Math.max(200, Math.round(3600 * Math.exp((eff - 60) * .118) * f * (p.p === 'GK' ? .85 : 1) / 100) * 100);
}
/** Weekly wage in euros. */
export const wageFor = p => Math.max(20, Math.round(62 * Math.exp((p.o - 60) * .115) / 5) * 5);

const NAMES = {
  pt: ['João,Tiago,Miguel,Diogo,Rúben,André,Gonçalo,Francisco,Tomás,Rodrigo,Afonso,Martim,Duarte,Bernardo,Rafael,Pedro,Nuno,Vasco,Leandro,Fábio,Hugo,Simão,Salvador,Gustavo,Henrique', 'Silva,Santos,Ferreira,Pereira,Oliveira,Costa,Rodrigues,Martins,Sousa,Fernandes,Gonçalves,Gomes,Lopes,Marques,Alves,Almeida,Ribeiro,Pinto,Carvalho,Teixeira,Moreira,Correia,Mendes,Nunes,Vieira,Monteiro,Cardoso,Rocha,Neves,Coelho,Cruz,Cunha,Pires,Ramos,Reis,Simões,Antunes,Matos,Fonseca,Machado,Barbosa,Tavares,Lourenço,Pacheco'],
  es: ['Álvaro,Pablo,Diego,Hugo,Javier,Sergi,Adrià,Pol,Marc,Rubén,Iván,Jordi,Raúl,Carles,Mario,Óscar,Víctor,Gerard,Aleix,Roger,Gonzalo,Nicolás,Biel,Nil,Pau,Oriol,Xavi,Arnau,Martí,Joan', 'García,Fernández,González,Rodríguez,López,Martínez,Sánchez,Pérez,Gómez,Martín,Ruiz,Hernández,Díaz,Moreno,Romero,Navarro,Torres,Ramos,Gil,Serrano,Molina,Puig,Vila,Serra,Roca,Ferrer,Soler,Costa,Font,Riera,Bosch,Pujol,Casas,Vidal,Mas,Solé,Prat,Rovira,Camps,Ribas'],
  it: ['Lorenzo,Matteo,Francesco,Alessandro,Andrea,Leonardo,Riccardo,Tommaso,Davide,Federico,Gabriele,Simone,Marco,Luca,Giacomo,Filippo,Nicolò,Edoardo,Antonio,Samuele,Pietro,Giovanni,Daniele,Michele,Emanuele', 'Rossi,Russo,Ferrari,Bianchi,Romano,Colombo,Ricci,Marino,Greco,Bruno,Gallo,Conti,De Luca,Costa,Giordano,Mancini,Rizzo,Lombardi,Moretti,Barbieri,Fontana,Santoro,Mariani,Rinaldi,Caruso,Ferrara,Galli,Martini,Leone,Longo,Gentile,Martinelli,Vitale,Serra,Villa,Conte,Ferri,Bianco,Parisi'],
  fr: ['Lucas,Hugo,Théo,Enzo,Nathan,Mathis,Louis,Léo,Maxime,Antoine,Alexis,Romain,Baptiste,Clément,Corentin,Axel,Quentin,Adrien,Noah,Jules,Malo,Titouan', 'Martin,Bernard,Dubois,Thomas,Robert,Richard,Petit,Durand,Leroy,Moreau,Simon,Laurent,Lefebvre,Michel,Bertrand,Roux,Vincent,Fournier,Morel,Girard,Mercier,Dupont,Lambert,Bonnet,François,Le Gall,Hervé,Guillou,Rousseau,Blanchard'],
  de: ['Leon,Lukas,Finn,Jonas,Paul,Maximilian,Felix,Tim,Niklas,Jan,Moritz,Julian,Fabian,Tom,Luca,Philipp,Simon,David,Nico,Lennart', 'Müller,Schmidt,Schneider,Fischer,Weber,Meyer,Wagner,Becker,Schulz,Hoffmann,Koch,Bauer,Richter,Klein,Wolf,Schröder,Neumann,Zimmermann,Braun,Krüger,Hofmann,Lange,Keller,Graf,Brunner,Gerber,Wyss'],
  en: ['Jack,Harry,Oliver,George,Charlie,Jacob,Alfie,Freddie,Archie,Theo,Callum,Lewis,Ryan,Josh,Owen,Ethan,Ben,Sam,Luke', 'Smith,Jones,Taylor,Brown,Williams,Wilson,Johnson,Davies,Robinson,Wright,Thompson,Evans,Walker,White,Roberts,Green,Hall,Wood,Jackson,Clarke,Harrison,Scott,Cooper,King,Baker,Turner'],
  ar: ['Matías,Facundo,Lucas,Franco,Nahuel,Ezequiel,Martín,Santiago,Joaquín,Tomás,Ignacio,Bautista,Agustín,Nicolás,Juan,Maximiliano,Lautaro', 'González,Rodríguez,Fernández,López,Martínez,Gómez,Díaz,Álvarez,Romero,Sosa,Torres,Ruiz,Ramírez,Benítez,Acosta,Medina,Herrera,Suárez,Giménez,Páez,Videla,Quiroga,Zárate,Morales'],
  ang: ['Anderson,João,Pedro,Manuel,Edson,Nelson,Carlos,Mário,Gilson,Osvaldo', 'Silva,Santos,Domingos,António,Manuel,Mendes,Neto,Fernandes,Francisco,Cardoso'],
  nl: ['Daan,Sem,Lars,Thijs,Bram,Luuk,Jesse,Ruben', 'de Vries,Jansen,Bakker,Visser,Smit,Mulder,de Boer,Dekker'],
};
for (const k in NAMES) NAMES[k] = NAMES[k].map(s => s.split(','));
export const POOLOF = Object.fromEntries(NATIONS.map(n => [n.id, n.pool]));
export const COUNTRY = Object.fromEntries(NATIONS.map(n => [n.id, n.n]));
export const randomName = nt => { const l = NAMES[POOLOF[nt]]; return pick(l[0]) + ' ' + pick(l[1]); };

/** Create a player object. Short keys keep the save file small. S: apps, goals, assists, rating sum, clean sheets, blue cards. */
export function newPlayer(id, n, pos, ovr, ageNow, year, club, nt) {
  ovr = clamp(ovr, 35, 96);
  const room = ageNow <= 18 ? 13 : ageNow <= 20 ? 9 : ageNow <= 22 ? 6 : ageNow <= 24 ? 3.5 : ageNow <= 26 ? 1.5 : 0;
  const p = {
    i: id, n, p: pos, nt, b: year - ageNow, a: makeAttrs(pos, ovr), o: ovr,
    t: clamp(ovr + room * rf(.35, 1.25), ovr, 95), c: club, w: 0, x: year + ri(1, 3),
    f: ri(92, 100), m: ri(60, 80), j: 0, s: 0, y: 0, l: 0, S: [0, 0, 0, 0, 0, 0],
  };
  p.w = wageFor(p); void rnd;
  return p;
}
