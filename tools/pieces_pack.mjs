// Last step of the builder's furniture: compresses each piece to
// models/p/<id>.bin and writes what the page needs to know before a model is
// loaded. models/pieces.json is the catalogue; models/presets/<design>.json is
// a design as a preset: its own pieces, finishes, walls and where all of it
// stands. Pictures become img/p/<id>.webp.
//   node tools/pieces_pack.mjs
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { MeshoptEncoder } from 'meshoptimizer';
import { DESIGNS } from '../js/designs.js';

await MeshoptEncoder.ready;
const root = new URL('../', import.meta.url), at = (p) => new URL(p, root), json = (p) => JSON.parse(readFileSync(at(p), 'utf8'));
const { cats, pieces } = json('build/pieces.json'), { groups, fixed } = json('build/finishes.json'), { sets, mats: raw } = json('build/sets.json'), tone = json('build/tones.json'), mats = json('build/mats_pieces.json');
for (const d of Object.keys(sets)) for (const [k, v] of Object.entries(json(`build/mats_${d}.json`))) mats[`${d}:${k}`] = v;
for (const d of ['models/p/', 'models/presets/']) mkdirSync(at(d), { recursive: true });

const KEEP = ['c', 'r', 'm', 'e', 'o', 'ds', 'map', 'nor', 'ns', 'ts', 'emap', 'glass'];
const trim = (name, d) => { const o = Object.fromEntries(KEEP.filter((k) => d[k] !== undefined && d[k] !== null && d[k] !== false && d[k] !== 0).map((k) => [k, d[k]])); if (tone[name]) o.t = tone[name]; return o; };
const scanned = (m) => ({ map: m, r: /leaves|orbifolia|anthurium/.test(m) ? 0.55 : 0.6, ds: /leaves|orbifolia|anthurium/.test(m) || undefined, c: '#ffffff', t: tone[m] });

// Which finishes could replace a design's own material, if any.
function kindOf(id, rug) {
  const n = id.split(':')[1], d = raw[id] ?? {}, tex = typeof d.tex === 'string' ? d.tex : d.tex?.k;
  if (/^art_/.test(n)) return 'art';
  if (d.o < 1 || d.e || /^(t_|lego|cat|book|leaf|soil|bark|twig|screen|speaker|sejadah|towel)/.test(n)) return null;
  if (rug) return 'rug';
  if (['fabric', 'boucle', 'kilim'].includes(tex) || n === 'duvet' || /^(leather|tan)$/.test(n)) return 'cloth';
  if (tex === 'grain' || tex === 'wood' || /^(cab|green|navy|teal|midnight|tealLac|blushLac|ivoryCab|walnutDark)$/.test(n)) return 'wood';
  if (d.m >= 0.5 && n !== 'mirror') return 'metal';
  if (['marble', 'terrazzo', 'travertine', 'starTerrazzo'].includes(tex)) return 'stone';
  if (['limewash', 'tile', 'zellij', 'deco'].includes(tex) || n === 'navyWall') return 'wall';
  return null;
}
const LABEL = { cloth: 'Fabric', wood: 'Wood', metal: 'Metal', stone: 'Stone', wall: 'Plaster or tile', rug: 'Rug', art: 'Picture' }, LEAST = { cloth: 0.05, wood: 0.07, metal: 0.03, stone: 0.05, wall: 0.08, rug: 0.4, art: 0 };
function slotsOf(p, chunks) {
  const all = chunks.reduce((s, c) => s + c.area, 0), out = {}, n = {};
  for (const c of [...chunks].sort((a, b) => b.area - a.area)) {
    const g = c.m.includes(':') && kindOf(c.m, p.at === 'rug');
    if (!g || c.area / all < LEAST[g] || Object.keys(out).length >= 5) continue;
    const k = (n[g] = (n[g] ?? 0) + 1); if (k > 3) continue;
    out[c.m] = [k > 1 ? `${['Second', 'Third'][k - 2]} ${LABEL[g].toLowerCase()}` : LABEL[g], g, null];
  }
  return out;
}

// An arch is one flat shape with a hole in it. As a block it would be a solid wall,
// so for light and for walking it becomes two legs, two shoulders and a lintel.
const turnBy = ([x, y, z, w], [a, b, c]) => { const ix = w * a + y * c - z * b, iy = w * b + z * a - x * c, iz = w * c + x * b - y * a, iw = -x * a - y * b - z * c; return [ix * w - iw * x - iy * z + iz * y, iy * w - iw * y - iz * x + ix * z, iz * w - iw * z - ix * y + iy * x]; };
function openArches(items, boxes) {
  for (const i of items.filter((q) => q.legs)) {
    const v = i.pts.flatMap(([x, z]) => [0, i.h].map((h) => turnBy(i.q, [x, h, z]).map((c, k) => c + i.p[k]))), lo = [0, 1, 2].map((k) => Math.min(...v.map((q) => q[k]))), hi = [0, 1, 2].map((k) => Math.max(...v.map((q) => q[k])));
    const want = hi.map((h, k) => (h - lo[k]) / 2).sort((a, b) => a - b), at_ = boxes.findIndex((b) => b.c === i.m && [...b.h].sort((a, c) => a - c).every((h, k) => Math.abs(h - want[k]) < 0.02)); if (at_ < 0) continue;
    const legs = i.legs.map((l) => [l.p[0] - l.s[0] / 2, l.p[0] + l.s[0] / 2]).sort((a, b) => a[0] - b[0]), spring = i.legs[0].p[1] + i.legs[0].s[1] / 2, apex = Math.max(...v.filter((q) => q[0] > lo[0] + 0.02 && q[0] < hi[0] - 0.02 && q[1] < hi[1] - 0.01).map((q) => q[1])), gap = legs[1][0] - legs[0][1];
    const box = (x0, x1, y0, y1) => ({ p: [(x0 + x1) / 2, (y0 + y1) / 2, (lo[2] + hi[2]) / 2].map((c) => +c.toFixed(3)), h: [(x1 - x0) / 2, (y1 - y0) / 2, (hi[2] - lo[2]) / 2].map((c) => +c.toFixed(3)), c: i.m });
    boxes.splice(at_, 1, box(lo[0], legs[0][1], lo[1], apex), box(legs[1][0], hi[0], lo[1], apex), box(lo[0], hi[0], apex, hi[1]), box(legs[0][1], legs[0][1] + gap * 0.16, (spring + apex) / 2, apex), box(legs[1][0] - gap * 0.16, legs[1][0], (spring + apex) / 2, apex));
  }
}

const files = {}; // '' for the catalogue, else a design
let bytes = 0;
for (const [id, p] of Object.entries(pieces)) {
  if (!existsSync(at(`build/pieces/${id}.json`))) throw new Error('not built: ' + id);
  const file = (files[p.set ?? ''] ??= { pieces: {}, used: new Set(), stamp: createHash('sha1'), bytes: 0 });
  const info = json(`build/pieces/${id}.json`), bin0 = readFileSync(at(`build/pieces/${id}.raw`)), parts = [];
  let off = 0;
  const put = (a) => { const s = off, pad = (4 - (a.length % 4)) % 4; parts.push(a, new Uint8Array(pad)); off += a.length + pad; return [s, a.length]; };
  const chunks = info.chunks.map((c) => {
    const idx = new Uint32Array(bin0.buffer.slice(bin0.byteOffset + c.i, bin0.byteOffset + c.i + c.ni * 4)), [remap, n] = MeshoptEncoder.reorderMesh(idx, true, true), v = new Uint8Array(n * 16);
    for (let i = 0; i < remap.length; i++) if (remap[i] !== 0xffffffff) v.set(bin0.subarray(c.v + i * 16, c.v + (i + 1) * 16), remap[i] * 16);
    if (!c.m.startsWith('$')) file.used.add(c.m);
    return { m: c.m, nv: n, ni: c.ni, uvo: c.uvo, uvs: c.uvs, i: put(MeshoptEncoder.encodeGltfBuffer(new Uint8Array(idx.buffer), c.ni, 4, 'TRIANGLES')), v: put(MeshoptEncoder.encodeGltfBuffer(v, n, 16, 'ATTRIBUTES')) };
  });
  const scan = info.chunks.map((c) => c.m).filter((m) => m.startsWith('a_')).sort((x, y) => /leaves/.test(y) - /leaves/.test(x))[0];
  openArches(p.items, info.boxes);
  for (const b of info.boxes) { if (b.c === '__own') b.c = scan; if (!b.c.startsWith('$')) file.used.add(b.c); }
  const bin = new Uint8Array(off); let o = 0;
  for (const a of parts) { bin.set(a, o); o += a.length; }
  const gz = gzipSync(bin, { level: 9 });
  writeFileSync(at(`models/p/${id}.bin`), gz);
  bytes += gz.length; file.bytes += gz.length; file.stamp.update(bin);
  const { items, lights, colliders, lampList, ...about } = p;
  file.pieces[id] = { ...about, slots: p.set ? slotsOf(p, info.chunks) : p.slots, lo: info.lo, hi: info.hi, scale: info.scale, bytes: gz.length, chunks, boxes: info.boxes.map((b) => (b.m ? b : { p: b.p, h: b.h, c: b.c, ...(b.a !== 1 ? { a: b.a } : {}) })), lamps: lampList ?? info.lamps, col: info.col };
}

const facts = (used) => Object.fromEntries([...used].map((m) => [m, m.startsWith('a_') ? scanned(m) : trim(m, mats[m])]));
const swatches = {};
const write = (path, file, body) => { const v = file.stamp.update(JSON.stringify(body)).digest('hex').slice(0, 8), text = JSON.stringify({ v, ...body }); writeFileSync(at(path), text); return (gzipSync(text).length / 1e3).toFixed(0); }; // v busts the browser's copy when anything changes

const fin = Object.fromEntries(Object.entries(groups).map(([g, list]) => [g, Object.fromEntries(list.map(([id, name]) => [id, { name, ...trim(`${g}/${id}`, mats[`${g}/${id}`]) }]))]));
console.log('catalogue:', Object.keys(files[''].pieces).length, 'pieces,', (files[''].bytes / 1e6).toFixed(2), 'MB,', write('models/pieces.json', files[''], { cats, finishes: fin, fixed: facts(files[''].used), pieces: files[''].pieces }), 'KB of facts');

for (const [d, set] of Object.entries(sets)) {
  const about = DESIGNS.find((x) => x.key === d), file = files[d], named = Object.fromEntries(about.palette.map(([n, m]) => [`${d}:${m}`, n]));
  // paint and floors that only this design has, by name
  const own = { wall: {}, floor: {} }, say = (g, m, room) => { if (m) { file.used.add(m); own[g][m] ??= named[m] ?? (m.endsWith(':wall') ? 'Main wall colour' : `${room}, as designed`); } }, ROOM = { living: 'Living room', master: 'Main bedroom', bed2: 'Bedroom 2', bed3: 'Bedroom 3', bath1: 'Master bath', bath2: 'Common bath', kitchen: 'Kitchen', yard: 'Yard', shelter: 'Shelter', foyer: 'Entrance' };
  for (const [z, r] of Object.entries(set.rooms)) { say('wall', r.wall, ROOM[z]); say('floor', r.floor, `${ROOM[z]} floor`); if (r.ceil) file.used.add(r.ceil); }
  for (const m of Object.values(set.faces)) say('wall', m, 'Shower tile');
  for (const m of [set.door, set.front, set.frame, set.sill]) if (m) file.used.add(m);
  for (const m of [...Object.keys(own.wall), ...Object.keys(own.floor), set.door, ...Object.values(file.pieces).flatMap((p) => Object.keys(p.slots))]) swatches[m.replace(':', '-')] = m;
  const { order, ...rest } = set, body = { id: about.id, name: about.name, line: about.line, ...rest, own, fixed: facts(file.used), pieces: file.pieces };
  console.log(`${about.name}:`, order.length, 'pieces,', (file.bytes / 1e6).toFixed(2), 'MB,', write(`models/presets/${d}.json`, file, body), 'KB of facts');
}
writeFileSync(at('build/swatches.json'), JSON.stringify(swatches));
console.log('in all', (bytes / 1e6).toFixed(1), 'MB of models');
const extra = readdirSync(at('models/p/')).filter((f) => !pieces[f.slice(0, -4)]);
if (extra.length) console.log('no longer used:', ...extra);
execFileSync('python', ['tools/pieces_pictures.py'], { cwd: at('.'), stdio: 'inherit' });
