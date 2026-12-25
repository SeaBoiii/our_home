// The empty flat for the builder, made from the traced plan: every wall face
// knows which room it belongs to, so rooms and single walls can be painted.
import { baseWalls, baseFloors, buildShell } from '../design/plan.js';
import { Spec, mx, mz, H } from '../design/core.js';

export { H };
export const ZONES = [
  ['living', 'Living and dining'], ['kitchen', 'Kitchen'], ['master', 'Main bedroom'], ['bed2', 'Bedroom 2'], ['bed3', 'Bedroom 3'],
  ['bath1', 'Master bath'], ['bath2', 'Common bath'], ['foyer', 'Entrance'], ['yard', 'Service yard'], ['shelter', 'Shelter'],
];
// What each wall is, read from how thick HDB's brochure draws it. Concrete columns
// and structural walls are 28 to 56 cm on that plan; light partitions are 8 to 13 cm.
//   part: a light partition, may come down with a permit.  rc: reinforced concrete.
//   out: an outside wall.  wet: a bathroom wall.  safe: the household shelter.
const PART = { p12: 'the main bedroom and bedroom 2', p23: 'bedroom 2 and bedroom 3', b3E: 'bedroom 3 and the living room', b3S: 'bedroom 3 and the corridor', b2S: 'bedroom 2 and the corridor', pKY1: 'the kitchen and the yard', pKY2: 'the kitchen and the yard, by the sink' };
const RC = { cNW: 'Main bedroom corner', mW: 'Main bedroom side wall', colT: 'Column outside bedroom 2', cNE: 'Bedroom 3 corner', cNE2: 'Bedroom 3 side wall', lvN2: 'Living room corner', fin: 'Outside fin', bW: 'Master bath side wall', colK: 'Column by the fridge', kN: 'Kitchen column', kS: 'Kitchen end wall', kE1: 'Kitchen side wall', kE2: 'Kitchen side wall', ent1: 'Column by the front door' };
const WET = { bMid: 'Wall between the bathrooms', bN: 'Bathroom wall', mS: 'Main bedroom back wall', mS1: 'Main bedroom back wall' };
export const SEAL = { dB2r: 'Bedroom 2 door', dB3r: 'Bedroom 3 door', dKY: 'Yard door' }; // doorways in partitions, so they can be closed up
export function wallKind(id, shelter) {
  const k = id.replace(/~.*/, '');
  if (PART[k]) return { kind: 'part', name: `Wall between ${PART[k]}` };
  if (SEAL[k]) return { kind: 'door', name: SEAL[k] };
  if (shelter || /^(sh|dSh)/.test(k)) return { kind: 'safe', name: 'Household shelter' };
  if (RC[k]) return { kind: 'rc', name: RC[k] };
  if (WET[k] || k === 'dB1' || k === 'dB2') return { kind: 'wet', name: WET[k] ?? 'Bathroom door' };
  if (k === 'dM') return { kind: 'fixed', name: 'Main bedroom door' };
  if (k === 'dMain') return { kind: 'out', name: 'Front door' };
  if (/^(w[MBLS]|t[AB]|lv|bS|mSx)/.test(k)) return { kind: 'out', name: /^w/.test(k) ? 'Window' : 'Outside wall' };
  if (/^md/.test(k)) return { kind: 'fixed', name: 'Door frame' };
  return { kind: 'new', name: /^n\d/.test(k) ? 'Your false wall' : 'Wall added by the design' };
}
// The wall a piece of wall belongs to: the lintel over an opening is p12~, the door in your own wall n1d.
export const ownerOf = (id) => id.replace(/~.*$/, '').replace(/^(n\d+)d$/, '$1');
export const NEW_WALL = 0.09; // 63 mm hollow block, the most HDB allows upstairs, plus plaster on both sides
export const HALF = 1.05, LEAF = 1; // a half-height wall; the widest opening one door leaf can fill
export const DOORS = [['dMain', 'Front door'], ['dM', 'Main bedroom'], ['dB2r', 'Bedroom 2'], ['dB3r', 'Bedroom 3'], ['dB1', 'Master bath'], ['dB2', 'Common bath'], ['dKY', 'Yard'], ['dSh', 'Shelter']];

// The rooms of the flat in hand: the plan as built, or a design with its own walls.
let floors = [];
export let areas = [];
const lay = (list) => { floors = list.map((f) => ({ ...f, zone: f.room })); areas = floors.map((f) => ({ zone: f.zone, r: [mx(f.r[0]), mz(f.r[1]), mx(f.r[2]), mz(f.r[3])] })); };
lay(baseFloors());
const at = (px, py) => floors.find(({ r }) => px > r[0] && px < r[2] && py > r[1] && py < r[3]);
const toPx = (x, z) => [x / 0.0112 + 345, z / 0.0112 + 380];
export const zoneAt = (x, z) => at(...toPx(x, z))?.zone ?? null;
export const centre = (zone) => { // the middle of the biggest rectangle of a room
  const a = areas.filter((f) => f.zone === zone).sort((p, q) => (q.r[2] - q.r[0]) * (q.r[3] - q.r[1]) - (p.r[2] - p.r[0]) * (p.r[3] - p.r[1]))[0].r;
  return [(a[0] + a[2]) / 2, (a[1] + a[3]) / 2];
};

// Removing b2S or b3S leaves its door standing on its own, so that goes too; a wall gap keeps the floor whole.
const GOES_WITH = { b2S: ['dB2r'], b3S: ['dB3r'], pKY1: ['dKY'] };

const px = 0.0112, long = (r) => r[2] - r[0] > r[3] - r[1];
// Partitions HDB builds that a design has taken down for good, so they can be put back.
const lacking = (own) => baseWalls().filter((w) => {
  if (!PART[w.id] || own.some((o) => o.id === w.id)) return false;
  const [a, b, c, d] = w.r, covered = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9].filter((k) => { const x = long(w.r) ? a + (c - a) * k : (a + c) / 2, y = long(w.r) ? (b + d) / 2 : b + (d - b) * k; return own.some((o) => x > o.r[0] && x < o.r[2] && y > o.r[1] && y < o.r[3]); });
  return covered.length < 3;
});
const between = (w, p, q, more) => ({ ...w, r: long(w.r) ? [p, w.r[1], q, w.r[3]] : [w.r[0], p, w.r[2], q], ...more });
// One opening in a wall. c: { at: metres from its start to the middle, wide, kind: open | door (a doorway) | leaf (with a door in it) | glass, flip }
function cutIn(w, c) {
  if (!c || w.t !== 'full') return [w];
  const [lo, hi] = long(w.r) ? [w.r[0], w.r[2]] : [w.r[1], w.r[3]], m = lo + c.at / px, half = (c.kind === 'leaf' ? Math.min(c.wide, LEAF) : c.wide) / px / 2, a = Math.max(lo, m - half), b = Math.min(hi, m + half);
  const hole = { open: { t: 'open', sill: 0, head: H }, door: { t: 'open', sill: 0, head: 2.1 }, leaf: { t: 'door', head: 2.1, leaf: { hinge: long(w.r) ? 'L' : 'T', into: long(w.r) ? (c.flip ? 'N' : 'S') : c.flip ? 'W' : 'E', open: 80 } }, glass: { t: 'win', sill: 0, head: 2.4 } }[c.kind];
  return [...(a - lo > 1 ? [between(w, lo, a)] : []), between(w, a, b, { id: `${w.id}~`, ...hole }), ...(hi - b > 1 ? [between(w, b, hi)] : [])];
}
// A wall somebody drew. a: { id, x0, z0, x1, z1, kind: solid | glass | door, half, at, flip }
function falseWall(a) {
  const flat = Math.abs(a.x1 - a.x0) >= Math.abs(a.z1 - a.z0), t = NEW_WALL / px / 2, P = (v, o) => v / px + o;
  const r = flat ? [P(Math.min(a.x0, a.x1), 345), P(a.z0, 380) - t, P(Math.max(a.x0, a.x1), 345), P(a.z0, 380) + t] : [P(a.x0, 345) - t, P(Math.min(a.z0, a.z1), 380), P(a.x0, 345) + t, P(Math.max(a.z0, a.z1), 380)];
  const w = { id: a.id, r, t: 'full', drawn: true };
  if (a.kind === 'glass') return [{ ...w, t: 'win', sill: a.half ? 0.9 : 0, head: 2.4 }];
  if (a.kind !== 'door') return [a.half ? { ...w, h: HALF } : w];
  const [lo, hi] = flat ? [r[0], r[2]] : [r[1], r[3]], wide = Math.min(0.95 / px, hi - lo), m = lo + wide / 2 + (hi - lo - wide) * (a.at ?? 0.5), p = m - wide / 2, q = m + wide / 2;
  const leaf = { hinge: flat ? 'L' : 'T', into: flat ? (a.flip ? 'N' : 'S') : a.flip ? 'W' : 'E', open: 80 };
  return [...(p - lo > 1 ? [between(w, lo, p)] : []), between(w, p, q, { id: `${a.id}d`, t: 'door', head: 2.1, leaf }), ...(hi - q > 1 ? [between(w, q, hi)] : [])];
}

export function makeFlat({ gone = [], back = [], shut = [], sealed = [], cuts = {}, adds = [], walls: ownWalls, floors: ownFloors } = {}) {
  lay(ownFloors ?? baseFloors());
  const out = new Set(gone.flatMap((id) => [id, ...(GOES_WITH[id] ?? [])]));
  const lack = ownWalls ? lacking(ownWalls) : [], again = new Set(lack.filter((w) => back.includes(w.id)).flatMap((w) => [w.id, ...(GOES_WITH[w.id] ?? [])]));
  const all = [...(ownWalls ?? baseWalls()), ...(again.size ? baseWalls().filter((w) => again.has(w.id) && !ownWalls.some((o) => o.id === w.id)) : [])].map((w) => ({ ...w })), lost = all.filter((w) => out.has(w.id));
  const walls = [...all.filter((w) => !out.has(w.id)).flatMap((w) => (sealed.includes(w.id) ? [{ ...w, t: 'full', leaf: undefined }] : cutIn(w, cuts[w.id]))), ...adds.flatMap(falseWall)];
  for (const w of walls) if (w.leaf) w.leaf = { ...w.leaf, open: shut.includes(w.id) ? 0 : w.id === 'dMain' || w.id === 'dSh' ? (shut.includes('!' + w.id) ? 80 : 0) : w.leaf.open };
  const quads = [], blocks = [], rects = [];
  // spans of a wall piece that are solid, from floor to ceiling
  const spans = (w) => (w.t === 'full' ? [[0, w.h ?? H]] : [[0, w.sill ?? 0], [w.head, H]]).filter(([a, b]) => b - a > 0.01);
  const inWall = (px, py, y0, y1) => walls.some((w) => px > w.r[0] && px < w.r[2] && py > w.r[1] && py < w.r[3] && spans(w).some(([a, b]) => a <= y0 + 0.01 && b >= y1 - 0.01));
  for (const w of walls) {
    const [a, b, c, d] = w.r, X = [mx(a), mx(c)], Z = [mz(b), mz(d)];
    for (const [y0, y1] of spans(w)) {
      blocks.push({ p: [(X[0] + X[1]) / 2, (y0 + y1) / 2 + (y1 === H ? 0.1 : -0.05), (Z[0] + Z[1]) / 2], h: [(X[1] - X[0]) / 2, (y1 - y0) / 2 + (y1 === H ? 0.1 : 0.05), (Z[1] - Z[0]) / 2], wall: w.id });
      for (const side of ['N', 'S', 'W', 'E']) {
        const flat = side === 'N' || side === 'S', line = { N: b, S: d, W: a, E: c }[side], s = side === 'N' || side === 'W' ? -1 : 1, lo = flat ? a : b, hi = flat ? c : d;
        const look = (t) => { const p = flat ? [t, line + s * 3] : [line + s * 3, t]; const f = at(...p); return f ? f.zone : inWall(...p, y0, y1) ? null : 'out'; };
        let from = lo, zone = look(lo + 0.5), end = false;
        for (let t = lo; !end; ) { // a drawn wall need not be a whole number of pixels long
          t = Math.min(t + 1, hi); end = t > hi - 0.02;
          const z = end ? undefined : look(Math.min(t + 0.5, hi - 0.01));
          if (z === zone && !end) continue;
          if (zone) quads.push({ kind: zone === 'out' ? 'out' : 'wall', zone, wall: w.id, own: ownerOf(w.id), side, n: flat ? [0, 0, s] : [s, 0, 0], y0, y1, a: flat ? [mx(from), mz(line)] : [mx(line), mz(from)], b: flat ? [mx(t), mz(line)] : [mx(line), mz(t)] });
          from = t; zone = z;
        }
      }
    }
    // the reveals of windows and door heads
    if (w.t !== 'full' && w.head < H - 0.01) quads.push({ kind: 'head', zone: 'trim', wall: w.id, n: [0, -1, 0], y: w.head, r: [X[0], Z[0], X[1], Z[1]] });
    if (w.sill > 0 || w.h) quads.push({ kind: 'sill', zone: 'trim', wall: w.id, n: [0, 1, 0], y: w.h ?? w.sill, r: [X[0], Z[0], X[1], Z[1]] });
    rects.push({ id: w.id, t: w.t, r: [X[0], Z[0], X[1], Z[1]], h: w.h ?? H, sill: w.sill ?? 0, bare: w.t === 'open' && w.head > H - 0.01, ...wallKind(w.id, w.shelter) });
  }
  // floors, ceilings, and the strips under doors and where walls came down
  const gaps = [...walls.filter((w) => (w.t === 'door' || w.t === 'open' || w.id.endsWith('~')) && !w.drawn), ...lost];
  const near = (r) => { for (const [px, py] of [[(r[0] + r[2]) / 2, r[3] + 4], [(r[0] + r[2]) / 2, r[1] - 4], [r[0] - 4, (r[1] + r[3]) / 2], [r[2] + 4, (r[1] + r[3]) / 2]]) { const f = at(px, py); if (f && !/bath|yard|shelter/.test(f.zone)) return f.zone; } return 'living'; };
  const ground = [...floors.map((f) => ({ zone: f.zone, r: f.r })), ...gaps.map((w) => ({ zone: near(w.r), r: w.r, strip: true }))];
  for (const f of ground) {
    const r = [mx(f.r[0]), mz(f.r[1]), mx(f.r[2]), mz(f.r[3])];
    quads.push({ kind: 'floor', zone: f.zone, n: [0, 1, 0], y: 0, r });
    if (!f.strip || lost.some((w) => w.r === f.r)) quads.push({ kind: 'ceil', zone: f.zone, n: [0, -1, 0], y: H, r });
    blocks.push({ p: [(r[0] + r[2]) / 2, -0.05, (r[1] + r[3]) / 2], h: [(r[2] - r[0]) / 2, 0.05, (r[3] - r[1]) / 2], floor: f.zone });
    blocks.push({ p: [(r[0] + r[2]) / 2, H + 0.05, (r[1] + r[3]) / 2], h: [(r[2] - r[0]) / 2, 0.05, (r[3] - r[1]) / 2], ceil: true });
  }
  // frames, glass, doors, skirting: borrowed from the designs' own shell
  const S = new Spec(), T = (n) => ({ mat: n });
  buildShell(S, walls, floors, { wall: '-', shelter: '-', ceil: '-', exterior: '-', floors: { default: '-' }, sill: '-', glass: 'glass', frame: 'frame', door: 'door', doorFrame: 'door', mainDoor: 'front', steel: 'door', handle: 'handle' });
  const bits = S.items.filter((i) => i.k === 'box' && i.m !== '-' && i.m !== 'ext_unit' && i.p[1] < 2.6 && !(i.p[0] < 5.8 && i.p[2] > 6.7) && !(i.p[2] > 8.05 && i.p[0] > 9.2)).map((i) => ({ p: i.p, q: i.q, s: i.s, m: i.m, L: i.L }));
  void T;
  const windows = walls.filter((w) => w.t === 'win').map((w) => {
    const [a, b, c, d] = w.r, wide = c - a > d - b, x = (mx(a) + mx(c)) / 2, z = (mz(b) + mz(d)) / 2;
    const n = wide ? [0, 0, b < 700 ? -1 : 1] : [-1, 0, 0];
    return { id: w.id, p: [x, (w.sill + w.head) / 2, z], n, w: wide ? mx(c) - mx(a) : mz(d) - mz(b), h: w.head - w.sill, sill: w.sill, head: w.head, inside: wide ? [x, n[2] < 0 ? mz(d) : mz(b)] : [mx(c), z],
      inner: !!(wide ? at((a + c) / 2, b - 4) && at((a + c) / 2, d + 4) : at(a - 4, (b + d) / 2) && at(c + 4, (b + d) / 2)) }; // glass between two rooms
  });
  // the partitions that may come down, standing or not
  const seen = (w, more) => ({ ...wallKind(w.id, w.shelter), id: w.id, r: [mx(w.r[0]), mz(w.r[1]), mx(w.r[2]), mz(w.r[3])], ...more });
  const may = [...all.map((w) => seen(w, { out: out.has(w.id), back: again.has(w.id) })), ...lack.filter((w) => !again.has(w.id)).map((w) => seen(w, { out: true, by: 'design' }))].filter((w) => w.kind === 'part' || w.kind === 'new');
  const doors = walls.filter((w) => w.leaf).map((w) => ({ id: w.id, r: [mx(w.r[0]), mz(w.r[1]), mx(w.r[2]), mz(w.r[3])], leaf: w.leaf }));
  // what stops you walking, and where you may
  const colliders = S.colliders.map((c) => [...c]);
  const nav = { colliders, floors, gaps: gaps.map((w) => w.r) };
  return { quads, blocks, bits, windows, doors, rects, nav, walls, may };
}
