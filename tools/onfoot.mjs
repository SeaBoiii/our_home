// Can you walk from the front door to every room of every design? Quick, and
// worth knowing before an hour of baking.
//   node tools/export.mjs      first, for build/dN.json
//   node tools/onfoot.mjs
import { readFileSync } from 'node:fs';
import { Nav, toM } from '../js/nav.js';
import { DESIGNS } from '../js/designs.js';

const DOOR = toM(1296, 1010); // just inside the front door
let shut = 0;
for (const d of DESIGNS) {
  const { plan, colliders } = JSON.parse(readFileSync(new URL(`../build/${d.key}.json`, import.meta.url), 'utf8'));
  const boxes = colliders.map((c) => (Array.isArray(c) ? c : [c.p[0] - c.s[0] / 2, c.p[2] - c.s[2] / 2, c.p[0] + c.s[0] / 2, c.p[2] + c.s[2] / 2, c.p[1] + c.s[1] / 2, c.g ?? 0]));
  const nav = new Nav({ colliders: boxes, floors: plan.floors, gaps: plan.walls.filter((w) => w.t === 'door' || w.t === 'open').map((w) => w.r) });
  const from = nav.near(...DOOR, 1.2);
  const lost = d.rooms.filter((r) => { const to = nav.near(...toM(...(r.stand ?? r.from ?? r.pin)), 0.9); return !from || !to || !nav.route(...from, ...to); }).map((r) => r.name);
  shut += lost.length;
  console.log(`${d.name}: ${lost.length ? `no way to ${lost.join(', ')}` : 'every room can be reached'}`);
}
process.exitCode = shut ? 1 : 0;
