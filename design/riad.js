// Moroccan and mid-century pieces: horseshoe arches, pierced lanterns, bobbin
// frames, lattice, low banquettes. Same conventions as kit.js: a piece stands
// with its back at z = 0, facing +z, centred on x.
import * as K from './kit.js';

const PI = Math.PI;

// Outline of an arched opening w wide, from the left foot of the curve over the
// top to the right foot. y counts from the springing line.
//   horseshoe: pointed, a little wider than the door below it
//   round: a plain half circle      lobed: scalloped edge, for a niche
export function archCurve(w, style = 'horseshoe', n = 16) {
  const a = w / 2, pts = [];
  if (style === 'round') {
    for (let i = 0; i <= n * 2; i++) { const t = PI * (1 - i / (n * 2)); pts.push([Math.cos(t) * a, Math.sin(t) * a]); }
    return pts;
  }
  const c = a * 0.16, R = (a + c) * 1.05, t0 = -Math.acos(1 / 1.05), t1 = Math.acos(c / R), yc = -R * Math.sin(t0);
  const right = [];
  for (let i = 0; i <= n; i++) { const t = t0 + ((t1 - t0) * i) / n; right.push([R * Math.cos(t) - c, yc + R * Math.sin(t)]); }
  const base = [...right.map(([x, y]) => [-x, y]), ...right.slice(0, -1).reverse()];
  if (style !== 'lobed') return base;
  // walk the pointed curve in equal steps and bulge every step outwards
  const L = [0];
  for (let i = 1; i < base.length; i++) L.push(L[i - 1] + Math.hypot(base[i][0] - base[i - 1][0], base[i][1] - base[i - 1][1]));
  const along = (s) => { let i = 1; while (i < L.length - 1 && L[i] < s) i++; const k = (s - L[i - 1]) / (L[i] - L[i - 1]); return [0, 1].map((j) => base[i - 1][j] + (base[i][j] - base[i - 1][j]) * k); };
  const lobes = 9, tot = L[L.length - 1];
  for (let l = 0; l < lobes; l++) {
    const p = along((tot * l) / lobes), q = along((tot * (l + 1)) / lobes), m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]) / 2, t = Math.atan2(p[1] - m[1], p[0] - m[0]);
    for (let i = l ? 1 : 0; i <= 8; i++) { const u = t - (PI * i) / 8; pts.push([m[0] + Math.cos(u) * d, m[1] + Math.sin(u) * d * 0.86]); }
  }
  return pts;
}
export const archTop = (w, style) => Math.max(...archCurve(w, style).map((p) => p[1]));

// A wall panel with an arched opening through it, t thick (z from 0 to t).
// A deep one (t of 0.4 or so) makes a niche. legs: what is left of it in the
// cutaway model, which is sliced below the curve.
export function archPanel(S, o) {
  const { w, h, ow, spring, m } = o, t = o.t ?? 0.1, y = o.y ?? 0, a = w / 2, b = ow / 2;
  const curve = archCurve(ow, o.style).map(([x, q]) => [x, q + spring]);
  const pts = [[-a, 0], [-a, h], [a, h], [a, 0], [b, 0], ...curve.reverse(), [-b, 0]];
  const item = S.ext([0, y, 0], pts.map(([p, q]) => [p, -q]), t, m, { rot: [PI / 2, 0, 0] });
  item.legs = [-1, 1].map((s) => ({ p: S.wp([s * (a + b) / 2, y + spring / 2, t / 2]), s: [a - b, spring, t], q: S.f.q }));
  if (o.col) for (const l of item.legs) S.addCollider({ k: 'box', ...l }, true);
  if (o.trim) archLine(S, { ow, spring: y + spring, foot: y, style: o.style, m: o.trim, r: o.trimR ?? 0.007, z: t });
}

// A thin rod following an arch: brass trim on its edge, or a strip of light behind it.
export function archLine(S, o) {
  const c = archCurve(o.ow, o.style, o.n ?? 16).map(([x, y]) => [x, y + o.spring, o.z]);
  const pts = o.foot === undefined ? c : [[-o.ow / 2, o.foot, o.z], ...c, [o.ow / 2, o.foot, o.z]];
  for (let i = 0; i < pts.length - 1; i++) if (Math.hypot(pts[i][0] - pts[i + 1][0], pts[i][1] - pts[i + 1][1]) > 1e-4) S.rod(pts[i], pts[i + 1], o.r, o.m, { seg: 8 });
}

// A flat arched shape: a painted arch, a mirror, a niche back.
export function archShape(S, o) {
  const c = archCurve(o.w, o.style);
  S.ext([0, 0, o.z ?? 0], [[-o.w / 2, o.y ?? 0], ...c.map(([x, y]) => [x, y + o.spring]), [o.w / 2, o.y ?? 0]].map(([a, b]) => [a, -b]), o.t ?? 0.012, o.m, { rot: [PI / 2, 0, 0] });
}

// Hollow brass ball pierced with rows of diamonds, so the light inside throws a pattern.
export function piercedShell(S, p, r, m, o = {}) {
  const cols = o.cols ?? 18, rows = o.rows ?? 9, sy = o.sy ?? 1, k = o.hole ?? 0.72, a0 = 0.34, v = [], f = [];
  const at = (i, j) => { const t = a0 + ((PI - 2 * a0) * j) / rows, a = ((i + (j % 2) * 0) / cols) * 2 * PI; return [Math.sin(t) * Math.sin(a) * r, Math.cos(t) * r * sy, Math.sin(t) * Math.cos(a) * r]; };
  for (let j = 0; j <= rows; j++) for (let i = 0; i < cols; i++) v.push(at(i, j));
  const id = (i, j) => j * cols + ((i + cols) % cols);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const c = [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)], b = v.length;
    for (const [di, dj] of [[0, -0.5], [0.5, 0], [0, 0.5], [-0.5, 0]]) v.push(at(i + 0.5 + di * k, j + 0.5 + dj * (k + 0.12)));
    for (let e = 0; e < 4; e++) { f.push([c[e], b + e, c[(e + 1) % 4]]); f.push([c[(e + 1) % 4], b + e, b + ((e + 1) % 4)]); }
  }
  S.mesh(p, v, f.map(([a, b, c]) => [a, b, c]), m, { round: true });
}

// Pierced lantern hung from the ceiling. drop: length of chain above it.
export function lantern(S, x, z, r, drop, o = {}) {
  const sy = o.sy ?? 1.12, top = o.top ?? 2.65, y = top - drop - r * sy - r * 0.5, m = o.m ?? 'brassHole';
  S.at(x, 0, z, 0, () => {
    S.lathe([0, top - 0.03, 0], [[0, 0], [0.035, 0], [0.05, 0.022], [0.05, 0.03], [0, 0.03]], 'brass', { seg: 24 });
    S.cyl([0, top - drop / 2, 0], 0.0035, drop, 'brass', { seg: 6 });
    piercedShell(S, [0, y, 0], r, m, { sy, cols: o.cols ?? (r > 0.15 ? 24 : 20), rows: o.rows ?? (r > 0.15 ? 13 : 11) });
    const e = r * Math.sin(0.34), t = r * sy * Math.cos(0.34);
    S.lathe([0, y + t - 0.004, 0], [[e * 1.06, 0], [e * 1.1, 0.012], [e * 0.72, r * 0.16], [e * 0.3, r * 0.34], [e * 0.36, r * 0.42], [e * 0.12, r * 0.52], [0, r * 0.54]], 'brass', { seg: 28 });
    S.lathe([0, y - t - r * 0.2, 0], [[0, 0], [e * 0.16, r * 0.02], [e * 0.24, r * 0.08], [e * 0.5, r * 0.14], [e * 1.08, r * 0.2 + 0.004]], 'brass', { seg: 28 });
    S.sph([0, y + r * 0.5, 0], r * 0.16, 'lamp'); // above the light, so it does not shade it
    S.rod([0, y + r * 0.6, 0], [0, y + r * sy, 0], 0.003, 'brass');
    S.light('point', [0, y, 0], { c: o.c ?? '#ffc890', i: o.i ?? 7, d: 5, night: true, sz: o.sz ?? 0.004 });
  });
  return y;
}

// Table or floor version of the same lantern.
export function tableLantern(S, x, y, z, r, o = {}) {
  S.at(x, y, z, 0, () => {
    S.lathe([0, 0, 0], [[0, 0], [r * 0.62, 0], [r * 0.6, 0.012], [r * 0.3, 0.03], [r * 0.36, r * 0.32]], 'brass', { seg: 28 });
    piercedShell(S, [0, r * 1.25, 0], r, o.m ?? 'brassHole', { cols: 16, rows: 9, sy: 1.05 });
    S.lathe([0, r * 2.2, 0], [[r * 0.36, 0], [r * 0.2, r * 0.18], [r * 0.08, r * 0.3], [0, r * 0.32]], 'brass', { seg: 24 });
    S.sph([0, r * 1.75, 0], r * 0.16, 'lamp');
    S.rod([0, r * 1.85, 0], [0, r * 2.25, 0], 0.003, 'brass');
    S.light('point', [0, r * 1.25, 0], { c: '#ffc890', i: o.i ?? 2.4, d: 3.5, night: true, sz: 0.006 });
  });
}

// Pleated paper or linen shade, open at both ends.
export function pleated(S, p, r0, r1, h, o = {}) {
  const n = o.n ?? 26, rows = 3, pts = [], amp = (o.amp ?? 0.1) * r1;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= n * 2; i++) {
    const a = (i / (n * 2)) * 2 * PI, r = r0 + ((r1 - r0) * j) / rows + (i % 2 ? amp : 0) * (0.4 + (0.6 * j) / rows);
    pts.push([Math.sin(a) * r, h * (1 - j / rows), Math.cos(a) * r]);
  }
  S.grid(p, pts, n * 2 + 1, o.m ?? 'shade');
}

export function pleatedPendant(S, x, z, o = {}) {
  const r = o.r ?? 0.17, h = o.h ?? 0.26, drop = o.drop ?? 0.7, y = 2.65 - drop - h;
  S.at(x, 0, z, 0, () => {
    S.cyl([0, 2.64, 0], 0.045, 0.02, 'brass', { seg: 24 });
    S.cyl([0, 2.65 - drop / 2, 0], 0.0035, drop, 'black', { seg: 6 });
    S.sph([0, y + h + 0.012, 0], 0.024, 'walnut');
    pleated(S, [0, y, 0], r * 0.28, r, h);
    S.sph([0, y + h * 0.42, 0], 0.035, 'lamp');
    S.light('point', [0, y + h * 0.36, 0], { c: '#ffd09a', i: o.i ?? 2.6, d: 4, night: true });
  });
}

// Turned beads in a row, from a to b.
function beads(S, a, b, r, m) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / (r * 1.8))), step = len / n, pts = [[0, 0]];
  for (let i = 0; i < n; i++) for (const [u, k] of [[0.02, 0.45], [0.2, 0.86], [0.5, 1], [0.8, 0.86], [0.98, 0.45]]) pts.push([r * k, (i + u) * step]);
  pts.push([0, len]);
  const flat = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]);
  S.lathe([a[0], a[1], a[2]], pts, m, { seg: 12, rot: flat ? [0, 0, -PI / 2] : [0, 0, 0] });
}

// Mirror or picture in a frame of turned walnut beads. y is the centre.
export function bobbinFrame(S, w, h, y, o = {}) {
  const r = o.r ?? 0.024, m = o.m ?? 'walnut', X = w / 2, Y = h / 2;
  S.bb(m, -X, y - Y, 0, X, y + Y, 0.018);
  if (o.art) S.panel([0, y, 0.0205], w - 0.012, h - 0.012, o.art);
  else S.bb('mirror', -X + 0.004, y - Y + 0.004, 0.018, X - 0.004, y + Y - 0.004, 0.021);
  for (const s of [-1, 1]) {
    beads(S, [s * X, y - Y - r, r + 0.006], [s * X, y + Y + r, r + 0.006], r, m);
    beads(S, [-X + r, y + s * Y, r + 0.006], [X - r, y + s * Y, r + 0.006], r, m);
  }
}

// Wooden lattice (mashrabiya) between two corners, with its frame.
export function lattice(S, x0, y0, x1, y1, o = {}) {
  const m = o.m ?? 'walnut', p = o.pitch ?? 0.075, t = o.t ?? 0.012, z = o.z ?? 0, b = o.bar ?? 0.011, fr = o.frame ?? 0.035;
  const X0 = x0 + fr, X1 = x1 - fr, Y0 = y0 + fr, Y1 = y1 - fr;
  if (o.back) S.bb(o.back, X0, Y0, z - 0.004, X1, Y1, z);
  for (const s of [1, -1]) for (let c = Math.ceil((s > 0 ? X0 + Y0 : Y0 - X1) / p) * p; c < (s > 0 ? X1 + Y1 : Y1 - X0); c += p) {
    // the line y = c - s * x, clipped to the panel
    const lo = Math.max(X0, s > 0 ? c - Y1 : Y0 - c), hi = Math.min(X1, s > 0 ? c - Y0 : Y1 - c);
    if (hi - lo < 0.012) continue;
    const xm = (lo + hi) / 2;
    S.box([xm, c - s * xm, z + t / 2 + (s > 0 ? 0 : 0.003)], [(hi - lo) * Math.SQRT2, b, t], m, { rot: [0, 0, -s * PI / 4] });
  }
  for (const x of [x0, x1 - fr]) S.bb(m, x, y0, z, x + fr, y1, z + t + 0.008);
  for (const y of [y0, y1 - fr]) S.bb(m, x0 + fr, y, z, x1 - fr, y + fr, z + t + 0.008);
}

// Low built-in seat along a wall, from x = 0 to len.
export function banquette(S, len, o = {}) {
  const d = o.d ?? 0.78, n = Math.max(1, Math.round(len / 0.95)), seat = o.seat ?? 'fabric', R = K.rng(o.seed ?? 4);
  S.bb(o.base ?? 'walnut', 0, 0, 0, len, 0.17, d - 0.05, { col: true });
  S.bb(o.base ?? 'walnut', -0.004, 0.17, 0, len + 0.004, 0.2, d - 0.03);
  for (let i = 0; i < n; i++) {
    const a = (len * i) / n, b = (len * (i + 1)) / n;
    S.bb(seat, a + 0.004, 0.2, 0.012, b - 0.004, 0.415, d, { soft: 0.032, seam: true });
    S.box([(a + b) / 2, 0.61, 0.13], [b - a - 0.02, 0.4, 0.17], (o.backs ?? [seat])[i % (o.backs ?? [seat]).length], { soft: 0.05, seam: true, rot: [-0.14, 0, 0] });
  }
  for (const [x, m, w] of o.pillows ?? []) K.throwPillow(S, x, 0.6, 0.335, m, { w: w ?? 0.44, lean: -0.24, ry: (R() - 0.5) * 0.4, rz: (R() - 0.5) * 0.14 });
}

// Beaten brass tray on folding walnut legs, with a tea set on it.
export function trayTable(S, o = {}) {
  const r = o.r ?? 0.4, h = o.h ?? 0.4;
  S.lathe([0, h, 0], [[0, 0], [r * 0.94, 0], [r, 0.03], [r + 0.006, 0.034], [r - 0.004, 0.036], [r * 0.93, 0.009], [0, 0.008]], 'brass', { seg: 56 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 2 * PI, b = a + 2.1;
    S.rod([Math.cos(a) * r * 0.68, 0, Math.sin(a) * r * 0.68], [Math.cos(b) * r * 0.66, h, Math.sin(b) * r * 0.66], 0.012, 'walnut', { seg: 10 });
  }
  S.addCollider({ k: 'cyl', p: S.wp([0, h / 2, 0]), r, h, q: [0, 0, 0, 1] }, true);
  if (o.tea !== false) tea(S, 0, h + 0.009, 0, r);
}

// Mint tea for two (and two more): tall pot, small glasses.
export function tea(S, x, y, z, r = 0.4) {
  S.at(x, y, z, 0.5, () => {
    S.lathe([0, 0, 0], [[0, 0], [0.045, 0], [0.05, 0.008], [0.036, 0.022], [0.062, 0.05], [0.068, 0.085], [0.05, 0.125], [0.03, 0.145], [0.034, 0.152], [0.026, 0.17], [0.008, 0.19], [0.012, 0.2], [0, 0.212]], 'brass', { seg: 32 });
    S.rod([0.058, 0.07, 0], [0.105, 0.1, 0], 0.0085, 'brass', { seg: 10 });
    S.rod([0.105, 0.1, 0], [0.128, 0.152, 0], 0.006, 'brass', { seg: 10 });
    S.tor([-0.07, 0.1, 0], 0.042, 0.005, 'brass', {});
    for (const [a, m] of [[0.9, 'glassTeal'], [1.9, 'glassAmber'], [2.8, 'glassTeal'], [4.1, 'glassAmber']]) {
      const gx = Math.cos(a) * r * 0.55, gz = Math.sin(a) * r * 0.55;
      S.lathe([gx, 0, gz], [[0, 0], [0.019, 0], [0.018, 0.035], [0.024, 0.075], [0.0225, 0.075], [0.0165, 0.036], [0.017, 0.006], [0, 0.005]], m, { seg: 20 });
      S.cyl([gx, 0.031, gz], 0.0165, 0.05, 'mintTea', { seg: 16 });
      S.tor([gx, 0.062, gz], 0.0222, 0.0012, 'brass', { rot: [PI / 2, 0, 0] });
    }
  });
}

// Stitched leather pouf with a star on top.
export function pouf(S, o = {}) {
  const r = o.r ?? 0.27, h = o.h ?? 0.34, m = o.m ?? 'tan', st = o.stitch ?? 'linen';
  S.lathe([0, 0, 0], [[0, 0], [r * 0.7, 0], [r * 0.9, 0.035], [r, h * 0.36], [r, h * 0.58], [r * 0.92, h * 0.84], [r * 0.7, h * 0.97], [r * 0.3, h], [0, h]], m, { seg: 40 });
  S.addCollider({ k: 'cyl', p: S.wp([0, h / 2, 0]), r, h, q: [0, 0, 0, 1] }, true);
  const star = [];
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 2 * PI, q = i % 2 ? r * 0.3 : r * 0.52; star.push([Math.cos(a) * q, Math.sin(a) * q]); }
  S.ext([0, h - 0.004, 0], star, 0.0065, st);
  S.tor([0, h * 0.47, 0], r * 1.002, 0.0035, st, { rot: [PI / 2, 0, 0] });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * PI + 0.2, c = Math.cos(a), s = Math.sin(a); S.rod([c * r * 0.935, h * 0.83, s * r * 0.935], [c * r * 0.62, h * 0.99, s * r * 0.62], 0.0028, st, { seg: 6 }); }
}

export function tagine(S, x, y, z, o = {}) {
  const r = o.r ?? 0.14, a = o.m ?? 'glazeTeal', b = o.dish ?? 'clay';
  S.lathe([x, y, z], [[0, 0], [r * 0.72, 0], [r * 0.98, 0.03], [r, 0.045], [r * 0.93, 0.05], [0, 0.05]], b, { seg: 40 });
  S.lathe([x, y + 0.046, z], [[r * 0.93, 0], [r * 0.9, 0.02], [r * 0.6, 0.07], [r * 0.32, 0.13], [r * 0.2, 0.17], [r * 0.24, 0.185], [r * 0.2, 0.205], [0, 0.212]], a, { seg: 40 });
}

// Three tiers of amber glass discs round a brass ring.
export function discChandelier(S, x, z, o = {}) {
  const k = o.k ?? 1, y = o.y ?? 2.0;
  S.at(x, 0, z, 0, () => {
    S.cyl([0, 2.64, 0], 0.06, 0.02, 'brass', { seg: 28 });
    S.cyl([0, (2.65 + y) / 2, 0], 0.005, 2.65 - y, 'brass', { seg: 8 });
    for (const [r, n, dy, s] of [[0.27, 15, 0, 0.056], [0.19, 11, -0.085, 0.054], [0.1, 6, -0.165, 0.052]]) {
      S.tor([0, y + dy * k + 0.05 * k, 0], r * k, 0.004, 'brass', { rot: [PI / 2, 0, 0] });
      for (let i = 0; i < n; i++) S.at(0, y + dy * k, 0, ((i + (n % 2) / 2) / n) * 2 * PI, () => S.cyl([0, 0, r * k], s * k, 0.008, 'amber', { rot: [PI / 2, 0, 0], seg: 28 }));
    }
    for (let i = 0; i < 3; i++) { const a = (i / 3) * 2 * PI; S.rod([0, y + 0.13 * k, 0], [Math.cos(a) * 0.27 * k, y + 0.05 * k, Math.sin(a) * 0.27 * k], 0.004, 'brass', { seg: 8 }); }
    for (let i = 0; i < 4; i++) { const a = (i / 4) * 2 * PI + 0.4; S.sph([Math.cos(a) * 0.11 * k, y - 0.01, Math.sin(a) * 0.11 * k], 0.02, 'lamp'); }
    S.light('point', [0, y - 0.05, 0], { c: '#ffb765', i: o.i ?? 5, d: 5, night: true });
  });
}

// Wall lights. Each sits at height y on the wall behind it.
export function globePair(S, x, y, o = {}) {
  S.box([x, y, 0.012], [0.07, 0.3, 0.024], 'brass', { soft: 0.008 });
  for (const s of [-1, 1]) { S.sph([x, y + s * 0.085, 0.07], 0.07, 'lamp', { sc: [1.1, 0.9, 0.7] }); S.tor([x, y + s * 0.085, 0.03], 0.05, 0.006, 'brass', {}); }
  if (o.light !== false) S.light('point', [x, y, 0.17], { c: '#ffd09a', i: o.i ?? 1.7, d: 3, night: true });
}
export function capiz(S, x, y, o = {}) {
  S.cyl([x, y, 0.012], 0.05, 0.024, 'brass', { rot: [PI / 2, 0, 0], seg: 24 });
  for (const [dx, dy, z] of [[-0.085, 0.06, 0.05], [0, 0.085, 0.045], [0.085, 0.06, 0.05], [-0.11, -0.005, 0.065], [0.11, -0.005, 0.065], [-0.045, 0.012, 0.085], [0.045, 0.012, 0.085], [-0.065, -0.065, 0.06], [0.065, -0.065, 0.06], [0, -0.085, 0.075]]) { S.cyl([x + dx, y + dy, z], 0.052, 0.006, 'capiz', { rot: [PI / 2 - 0.12, 0, 0], seg: 24 }); S.rod([x + dx * 0.3, y + dy * 0.3, 0.02], [x + dx, y + dy, z], 0.003, 'brass'); }
  S.light('point', [x, y, 0.16], { c: '#ffae6a', i: o.i ?? 1.1, d: 3, night: true });
}
export function tulip(S, x, y, o = {}) {
  S.lathe([x, y - 0.16, 0.07], [[0, 0], [0.008, 0.01], [0.014, 0.09], [0.03, 0.2], [0.062, 0.31], [0.058, 0.312], [0.026, 0.2], [0, 0.12]], 'brass', { seg: 32 });
  S.rod([x, y - 0.06, 0.07], [x, y - 0.06, 0], 0.007, 'brass', { seg: 8 });
  S.cyl([x, y - 0.06, 0.006], 0.03, 0.012, 'brass', { rot: [PI / 2, 0, 0], seg: 24 });
  S.light('point', [x, y + 0.2, 0.09], { c: '#ffd09a', i: o.i ?? 1.8, d: 3, night: true });
}

// Surface-mounted spot: a short can with a warm pool of light under it.
export function can(S, x, z, o = {}) {
  S.cyl([x, 2.6, z], 0.042, 0.1, o.m ?? 'white', { seg: 28 });
  S.cyl([x, 2.549, z], 0.034, 0.004, 'lamp', { seg: 24 });
  if (o.light !== false) S.light('spot', [x, 2.53, z], { t: [x + (o.dx ?? 0), 0, z + (o.dz ?? 0)], a: o.a ?? 0.62, i: o.i ?? 5, c: '#ffdcae', d: 5, night: true });
}

// Upholstered roll bent round the back of a seat: an arc of radius R about the
// vertical axis, reaching a radians to each side, h tall and t thick.
export function roll(S, o) {
  const nu = 20, nv = 28, pts = [], pw = (v) => Math.sign(v) * Math.abs(v) ** 0.72;
  for (let j = 0; j <= nv; j++) {
    const u = -1 + (2 * j) / nv, th = u * o.a, e = Math.min(1, (1 - Math.abs(u)) / 0.11), k = Math.sqrt(1 - (1 - e) ** 2);
    for (let i = 0; i <= nu; i++) {
      const f = (i / nu) * 2 * PI, r = o.R + pw(Math.cos(f)) * (o.t / 2) * k, y = o.y + pw(Math.sin(f)) * (o.h / 2) * k;
      pts.push([Math.sin(th) * r, y, (o.z ?? 0) - Math.cos(th) * r]);
    }
  }
  S.grid([0, 0, 0], pts, nu + 1, o.m, { uv: pts.map((_, i) => [(i % (nu + 1)) / nu * 1.4, Math.floor(i / (nu + 1)) / nv * 1.4]) });
}

// Dining chair with a fat curved back, on walnut stubs.
export function barrelChair(S, o = {}) {
  const f = o.fab ?? 'fabric2', m = o.m ?? 'walnut';
  for (const sx of [-1, 1]) {
    S.cyl([sx * 0.185, 0.2, 0.17], 0.026, 0.4, m, { seg: 18 });
    S.cyl([sx * 0.19, 0.33, -0.17], 0.026, 0.66, m, { seg: 18 });
  }
  S.box([0, 0.435, 0], [0.47, 0.1, 0.46], f, { soft: 0.04, seam: true, col: true });
  roll(S, { R: 0.235, a: 1.12, y: 0.735, z: 0.02, h: 0.2, t: 0.1, m: f });
}

export function bench(S, w, o = {}) {
  const m = o.m ?? 'walnut';
  for (const s of [-1, 1]) S.bb(m, s * (w / 2 - 0.1) - 0.03, 0, -0.16, s * (w / 2 - 0.1) + 0.03, 0.36, 0.16, { soft: 0.012 });
  S.bb(m, -w / 2 + 0.05, 0.34, -0.17, w / 2 - 0.05, 0.37, 0.17);
  S.bb(o.fab ?? 'fabric2', -w / 2, 0.37, -0.19, w / 2, 0.47, 0.19, { soft: 0.036, seam: true, col: true });
}

// Bookcase with glass doors and a light under every shelf.
export function vitrineCase(S, o = {}) {
  const w = o.w ?? 1.4, h = o.h ?? 2.3, d = o.d ?? 0.34, m = o.m ?? 'walnut', rows = 5, cols = o.cols ?? 3, base = 0.5, R = K.rng(o.seed ?? 12);
  S.bb(m, -w / 2, 0, 0, w / 2, base, d + 0.02, { col: true });
  for (let i = 0; i < cols; i++) { const a = -w / 2 + (w * i) / cols, b = a + w / cols; S.bb(m, a + 0.004, 0.02, d + 0.02, b - 0.004, base - 0.012, d + 0.036); S.sph([(a + b) / 2, base - 0.06, d + 0.045], 0.011, 'brass'); }
  S.bb(o.back ?? m, -w / 2, base, 0, w / 2, h, 0.012);
  for (const s of [-1, 1]) S.bb(m, s * w / 2, base, 0, s * (w / 2 - 0.03), h, d, { col: true });
  S.bb(m, -w / 2, h - 0.03, 0, w / 2, h, d);
  const sh = (h - base - 0.03) / (rows - 1);
  for (let r = 0; r < rows - 1; r++) {
    const y = base + sh * r;
    if (r) S.bb(m, -w / 2 + 0.03, y - 0.02, 0.012, w / 2 - 0.03, y, d - 0.03);
    const up = r === rows - 2 ? 0.022 : 0;
    S.bb('led', -w / 2 + 0.05, y + sh - 0.028 + up, d - 0.06, w / 2 - 0.05, y + sh - 0.02 + up, d - 0.048);
    for (let c = 0; c < cols; c++) {
      const a = -w / 2 + 0.05 + ((w - 0.1) * c) / cols, b = a + (w - 0.1) / cols - 0.03, k = (r * cols + c + (o.seed ?? 0)) % 4;
      if (k === 1) K.lego(S, (a + b) / 2, y, d * 0.45, ['lighthouse', 'boat', 'house', 'rocket'][(r + c) % 4], { ry: 0.35 });
      else if (k === 3) K.ornament(S, (a + b) / 2, y, d * 0.45, R, o.objects ?? ['ceramic'], sh - 0.08);
      else K.books(S, a, a + (b - a) * (0.6 + R() * 0.4), y, d - 0.08, R, ['book1', 'book2', 'book3', 'book4', 'book5']);
    }
  }
  for (let i = 0; i < cols; i++) {
    const a = -w / 2 + (w * i) / cols + 0.003, b = -w / 2 + (w * (i + 1)) / cols - 0.003, t = 0.04;
    for (const [p, q] of [[a, a + t], [b - t, b]]) S.bb(m, p, base, d, q, h, d + 0.022);
    for (const y of [base, h - t, base + (h - base) * 0.5 - t / 2]) S.bb(m, a + t, y, d, b - t, y + t, d + 0.022);
    S.bb('glassClear', a + t, base + t, d + 0.009, b - t, h - t, d + 0.013, { col: true });
  }
}

// Window seat with cat-sized arches in its front.
export function catBench(S, w, o = {}) {
  const m = o.m ?? 'walnut', d = o.d ?? 0.42, h = 0.36, n = o.bays ?? 3, bw = w / n;
  S.bb(m, -w / 2, h, 0, w / 2, h + 0.03, d, { col: true });
  S.bb(o.inside ?? 'walnutDark', -w / 2, 0, 0, w / 2, h, 0.015);
  for (let i = 0; i <= n; i++) S.bb(m, -w / 2 + bw * i - (i ? 0.01 : 0), 0, 0.015, -w / 2 + bw * i + (i === n ? 0 : 0.01), h, d - 0.02);
  for (let i = 0; i < n; i++) S.at(-w / 2 + bw * (i + 0.5), 0, d - 0.02, 0, () => archPanel(S, { w: bw, h, ow: 0.24, spring: 0.1, t: 0.02, m, trim: 'brass', trimR: 0.003 }));
  S.bb(o.pad ?? 'fabric', -w / 2 + 0.005, h + 0.03, 0.005, w / 2 - 0.005, h + 0.095, d + 0.004, { soft: 0.022, seam: true });
  S.addCollider({ k: 'box', p: S.wp([0, 0.2, d / 2]), s: [w, 0.45, d], q: S.f.q }, true);
}

// Tall urn with dry branches.
export function urn(S, x, y, z, o = {}) {
  const h = o.h ?? 0.5;
  S.asset('antique_ceramic_vase_01', [x, y, z], { h, spin: o.spin ?? 0.4, tint: o.m ?? 'clay' });
  if (o.branches !== false) K.sprig(S, x, y + h * 0.9, z, { h: o.bh ?? 0.75, seed: o.seed ?? 3, stems: 7, leaf: 'leafDry', back: o.back });
}

// Low, fat sofa with a channelled back that wraps into its arms. Same footprint
// as kit.lsofa: w along x, chaise on the +x end.
export function channelSofa(S, o = {}) {
  const w = o.w ?? 2.8, d = o.d ?? 0.98, cd = o.chaise ?? 1.6, m = o.m ?? 'caramelVelvet', cw = (w - 0.4) / 3, base = o.base ?? 'walnut';
  S.bb(base, -w / 2 + 0.08, 0, 0.08, w / 2 - 0.08, 0.07, d - 0.1);
  S.bb(m, -w / 2, 0.07, 0, w / 2, 0.29, d - 0.02, { soft: 0.05, col: true });
  for (let i = 0; i < 3; i++) S.bb(m, -w / 2 + 0.2 + cw * i + 0.003, 0.27, 0.2, -w / 2 + 0.2 + cw * (i + 1) - 0.003, 0.455, i === 2 && cd > d ? cd : d + 0.01, { soft: 0.05, seam: true });
  if (cd > d) {
    S.bb(base, w / 2 - 0.2 - cw + 0.06, 0, d - 0.1, w / 2 - 0.2, 0.07, cd - 0.1);
    S.bb(m, w / 2 - 0.2 - cw, 0.07, d - 0.06, w / 2 - 0.02, 0.29, cd - 0.02, { soft: 0.05, col: true });
  }
  const n = Math.round((w - 0.24) / 0.135);
  for (let i = 0; i < n; i++) { const p = (w - 0.24) / n; S.box([-w / 2 + 0.12 + p * (i + 0.5), 0.5, 0.13], [p - 0.002, 0.5, 0.2], m, { soft: 0.05, rot: [-0.1, 0, 0] }); }
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) S.box([s * (w / 2 - 0.09), 0.38 - i * 0.004, 0.2 + i * 0.15], [0.19, 0.36 - i * 0.01, 0.148], m, { soft: 0.05 });
  (o.pillows ?? []).forEach(([x, pm, pw], i) => K.throwPillow(S, x, 0.67, 0.4 + (i % 2) * 0.05, pm, { w: pw ?? 0.46, lean: -0.22, ry: (i % 2 ? -1 : 1) * 0.16, rz: (i % 2 ? 1 : -1) * 0.05 }));
}
