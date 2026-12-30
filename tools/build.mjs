// Bundles the game into one self-contained index.html for the Android app (and any browser).
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const js = (await build({ entryPoints: [join(root, 'src/ui/app.js')], bundle: true, minify: true, format: 'iife', target: 'chrome70', charset: 'utf8', write: false })).outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const css = (await build({ entryPoints: [join(root, 'src/ui/style.css')], minify: true, target: 'chrome70', write: false })).outputFiles[0].text;
/** Text can be made larger (Settings): sizes count with --t. Big figures, and the names on a rink where there is no room, keep theirs. */
const scaled = css.replace(/([^{}]*)\{([^{}]*)\}/g, (x, who, what) => (/\.(sl|fc) (em|small)|\.fc b/.test(who) ? x : `${who}{${what.replace(/(font(?:-size)?:(?:\d+ )?)([\d.]+)px/g, (y, a, n) => (+n > 30 ? y : `${a}calc(${n}px*var(--t))`))}}`));
const RANGE = { latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2212', 'latin-ext': 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1E00-1E9F,U+1EF2-1EFF' };
let faces = '';
for (const [fam, pkg, ws] of [['Barlow', 'barlow', [400, 500, 600]], ['Barlow Condensed', 'barlow-condensed', [500, 600, 700]]])
  for (const w of ws) for (const s in RANGE) {
    const b = readFileSync(join(root, `node_modules/@fontsource/${pkg}/files/${pkg}-${s}-${w}-normal.woff2`)).toString('base64');
    faces += `@font-face{font-family:"${fam}";font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${b}) format("woff2");unicode-range:${RANGE[s]}}`;
  }
// The font's licence asks for its text to come with every copy.
const ofl = readFileSync(join(root, 'node_modules/@fontsource/barlow/LICENSE'), 'utf8').replace(/^.*\n/, 'Barlow and Barlow Condensed: Copyright 2017 The Barlow Project Authors (https://github.com/jpt/barlow)\n').replace(/</g, '&lt;');
const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Hóquei Manager 26/27</title><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>${faces}${scaled}</style></head><body><div id="app"></div><template id="ofl">${ofl}</template><script>${js}</script></body></html>`;
for (const d of ['dist', 'android/app/src/main/assets']) { mkdirSync(join(root, d), { recursive: true }); writeFileSync(join(root, d, 'index.html'), html); }
console.log(`index.html ${(html.length / 1024).toFixed(0)} KB`);
