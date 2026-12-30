// The player's settings. They belong to the phone, not to a career: they are never in a save or a backup, and none of them can change a result.
// To add one: a line in SETTINGS, its Portuguese in pt.js, and `opt('key')` where it counts.
import { pref } from './store.js';
import { LANGS, getLang } from './i18n.js';

const SPEED = [['1', '1×'], ['2', '2×'], ['4', '4×']], SIZE = [['s', 'Normal'], ['l', 'Large']];
/** Up to version 1.10 one speed counted for everything. It stays the usual one until another is chosen. */
const was = () => (SPEED.some(([v]) => v === pref('spd')) ? pref('spd') : null), speed = () => was() || '2';
/** Every group with its settings: the key in `pref`, the title, the choices, and the usual one (a function where that depends on the phone). */
export const SETTINGS = [
  ['Match', [
    ['vw', 'View', [['2d', 'Full 2D'], ['key', 'Highlights'], ['txt', 'Commentary']], () => (was() ? '2d' : 'key')],
    ['spt', 'Commentary speed', SPEED, speed], ['spk', 'Highlights speed', SPEED, speed], ['spf', 'Full 2D speed', SPEED, speed],
    ['ht', 'At half-time', [['stop', 'Stop the match'], ['go', 'Play on']], 'stop'],
  ]],
  ['2D rink', [
    ['nm', 'Player names', [['own', 'On the ball'], ['all', 'Everyone'], ['none', 'Nobody']], 'own'],
    ['ns', 'Shirt numbers', SIZE, 's'],
    ['cam', 'Camera in Full 2D', [['all', 'Whole rink'], ['ball', 'Follow the ball']], 'all'],
  ]],
  ['Display', [
    ['lang', 'Language', Object.entries(LANGS), getLang],
    ['tx', 'Text size', SIZE, 's'],
    ['lit', 'Keep the screen on during matches', [['on', 'Yes'], ['off', 'No']], 'on'],
  ]],
];
const BY = new Map(SETTINGS.flatMap(g => g[1]).map(s => [s[0], s]));
/** What a setting stands at. Anything missing or unknown counts as the usual choice. */
export function opt(k) { const [, , c, usual] = BY.get(k), v = pref(k); return c.some(x => x[0] === v) ? v : typeof usual === 'function' ? usual() : usual; }
/** Which of the three speeds counts at this moment of a match: that of the text, of the highlights or of the full match in 2D. */
export const speedOf = show => (show.mode === '2d' ? 'spf' : show.rink ? 'spk' : 'spt');
