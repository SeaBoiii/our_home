// Draws the designs' artwork (prints, signs, star ceilings...) in a real
// browser and saves each unique picture to build/canvas/<key>.png.
//   node tools/canvas_export.mjs
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { extname } from 'node:path';
import { chromium } from 'playwright-core';
import { DESIGNS } from '../design/designs.js';
import { FINISHES, FIXED } from '../design/catalogue.js';

const root = new URL('../', import.meta.url);
const SCANNED = new Set(['grain', 'wood', 'herring', 'fabric', 'boucle', 'limewash', 'marble', 'travertine', 'tile', 'rattan']);
const jobs = new Map();
const extra = [...Object.values(FINISHES).flat().map((f) => f[2]), ...Object.values(FIXED)]; // the builder's finishes
for (const def of [...DESIGNS.flatMap((d) => Object.values(d.build().mats)), ...extra]) {
  if (!def.tex) continue;
  const tex = typeof def.tex === 'string' ? { k: def.tex } : def.tex;
  if (SCANNED.has(tex.k)) continue;
  const key = createHash('md5').update(JSON.stringify([tex, def.c ?? null])).digest('hex').slice(0, 10);
  jobs.set(key, { tex, c: def.c });
}
const types = { '.js': 'text/javascript', '.html': 'text/html' };
const server = createServer(async (q, r) => {
  if (q.url === '/') return r.setHeader('content-type', 'text/html').end('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;600&family=Instrument+Sans:wght@400;600&family=Instrument+Serif:ital@0;1&display=block"><p style="font-family:Instrument Serif">a<i>a</i><b style="font-family:Instrument Sans">a</b><b style="font-family:IBM Plex Mono">a</b>');
  try { r.setHeader('content-type', types[extname(q.url)] ?? 'text/plain').end(await readFile(new URL('.' + q.url, root))); } catch { r.writeHead(404).end(); }
}).listen(0);
await mkdir(new URL('build/canvas/', root), { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.evaluate(() => document.fonts.ready);
for (const [key, def] of jobs) {
  const url = await page.evaluate(async (d) => (await import('/design/textures.js')).makeCanvas(d)?.toDataURL('image/png'), def);
  if (!url) { console.warn('no recipe for', def.tex.k); continue; }
  await writeFile(new URL(`build/canvas/${key}.png`, root), Buffer.from(url.split(',')[1], 'base64'));
}
console.log(jobs.size, 'pictures');
await browser.close();
server.close();
