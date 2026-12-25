// Second half of packing: reorders and compresses the meshes with meshopt and
// writes models/d5.bin (gzipped) and models/d5.json for the walkthrough.
//   node tools/pack.mjs d5
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { MeshoptEncoder } from 'meshoptimizer';

await MeshoptEncoder.ready;
const root = new URL('../', import.meta.url);
for (const id of process.argv.slice(2)) {
  const raw = readFileSync(new URL(`build/bake/${id}.raw`, root));
  const data = JSON.parse(readFileSync(new URL(`build/bake/${id}.pack.json`, root)));
  const parts = [];
  let off = 0;
  const put = (a) => { const at = off; const pad = (4 - (a.length % 4)) % 4; parts.push(a, new Uint8Array(pad)); off += a.length + pad; return [at, a.length]; };
  for (const c of data.chunks) {
    const idx = new Uint32Array(raw.buffer.slice(raw.byteOffset + c.i, raw.byteOffset + c.i + c.ni * 4));
    const [remap, unique] = MeshoptEncoder.reorderMesh(idx, true, true);
    c.nv = unique;
    c.i = put(MeshoptEncoder.encodeGltfBuffer(new Uint8Array(idx.buffer), c.ni, 4, 'TRIANGLES'));
    c.s = c.s.map(([kind, stride, at]) => {
      const out = new Uint8Array(unique * stride);
      for (let v = 0; v < remap.length; v++) if (remap[v] !== 0xffffffff) out.set(raw.subarray(at + v * stride, at + (v + 1) * stride), remap[v] * stride);
      return [kind, stride, ...put(MeshoptEncoder.encodeGltfBuffer(out, unique, stride, 'ATTRIBUTES'))];
    });
  }
  const bin = new Uint8Array(off);
  let o = 0;
  for (const p of parts) { bin.set(p, o); o += p.length; }
  const gz = gzipSync(bin, { level: 9 });
  writeFileSync(new URL(`models/${id}.bin`, root), gz);
  data.bytes = gz.length;
  writeFileSync(new URL(`models/${id}.json`, root), JSON.stringify(data));
  console.log(id, 'mesh', (gz.length / 1e6).toFixed(2), 'MB, data', (JSON.stringify(data).length / 1e3).toFixed(0), 'KB');
}
