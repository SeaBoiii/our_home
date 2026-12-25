// Small pictures the builder takes of itself: its starting points (seen from
// above) and its light scenes (one living room, eight lights).
//   python tools/serve.py          in another window
//   node tools/builder_pictures.mjs [starts] [scenes]
// Needs Chrome, and a graphics card.
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const want = process.argv.slice(2), all = !want.length, out = new URL('../img/p/', import.meta.url);
const ROOM = { design: 'd6', x: 9.95, z: 5.0, yaw: -0.62, pitch: -0.07 }; // the living room, from the dining side
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
page.on('pageerror', (e) => console.error('page error:', e.message));
await page.goto((process.env.BASE ?? 'http://localhost:8765/') + '#build');
await page.waitForFunction(() => document.getElementById('build').api?.state?.());
const api = (f, ...a) => page.evaluate(([f, a]) => document.getElementById('build').api[f](...a), [f, a]);
const save = (name, url) => { writeFileSync(new URL(`${name}.webp`, out), Buffer.from(url.split(',')[1], 'base64')); console.log(name); };
const loaded = () => page.waitForFunction(() => { const s = document.getElementById('build').api.stage(); return [...s.items.values()].every((i) => i.root); }, null, { timeout: 60000 });
await page.evaluate(() => document.querySelector('.b-dlg').close());

if (all || want.includes('starts')) for (const id of ['empty', 'basics', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6']) {
  await api('begin', id); await loaded(); await page.waitForTimeout(600);
  await api('time', 9 * 60 + 40); await page.waitForTimeout(400);
  save(`start-${id}`, await api('shoot', 480, 336, 1, true));
}
if (all || want.includes('scenes')) {
  await api('begin', ROOM.design); await loaded();
  await api('view', 'walk'); await page.waitForTimeout(1200);
  await api('eye', { x: ROOM.x, z: ROOM.z, yaw: ROOM.yaw, pitch: ROOM.pitch });
  for (const id of ['morning', 'noon', 'golden', 'evening', 'bright', 'movie', 'quiet', 'moon']) {
    await api('scene', id); await page.waitForTimeout(300);
    save(`s-${id}`, await api('shoot', 640, 400, 1));
  }
}
await browser.close();
