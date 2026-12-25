// Writes every piece of the builder's catalogue as a scene of its own to
// build/pieces.json, and the finishes to build/finishes.json.
// The six designs come apart into pieces too: see presets.mjs. How each design is
// put back together goes to build/sets.json.
//   node tools/pieces.mjs
import { writeFileSync } from 'node:fs';
import { Spec } from '../design/core.js';
import { titanicMats } from '../design/titanic.js';
import { PIECES, FINISHES, FIXED, CATS } from '../design/catalogue.js';
import { takeApart } from './presets.mjs';

const out = new URL('../build/', import.meta.url), pieces = {}, seen = new Set(), fixed = { ...FIXED };
const T = new Spec(); titanicMats(T); Object.assign(fixed, T.mats);
for (const p of PIECES) {
  if (seen.has(p.id)) throw new Error('two pieces called ' + p.id);
  seen.add(p.id);
  const S = new Spec();
  p.build(S);
  for (const [k, v] of Object.entries(p.mats ?? {})) fixed[k] = v;
  const used = [...new Set(S.items.map((i) => i.m))].filter((m) => m !== '__own');
  for (const m of used) if (!(m.startsWith('$') ? p.slots[m] : fixed[m])) throw new Error(`${p.id}: no material ${m}`);
  for (const [k, [, g, f]] of Object.entries(p.slots)) if (!FINISHES[g]?.some((x) => x[0] === f)) throw new Error(`${p.id}: no finish ${g}/${f} for ${k}`);
  const { build, mats, ...info } = p;
  pieces[p.id] = { ...info, items: S.items, lights: S.lights, colliders: S.colliders };
}
const own = Object.keys(pieces).length, { pieces: more, sets, mats } = await takeApart();
Object.assign(pieces, more);
writeFileSync(new URL('sets.json', out), JSON.stringify({ sets, mats }));
writeFileSync(new URL('pieces.json', out), JSON.stringify({ cats: CATS, pieces }));
writeFileSync(new URL('finishes.json', out), JSON.stringify({ groups: FINISHES, fixed }));
console.log(own, 'pieces and', Object.keys(more).length, 'from the designs,', Object.values(FINISHES).flat().length, 'finishes,', Object.keys(fixed).length, 'fixed materials');
