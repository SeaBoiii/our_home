// Furniture and joinery kit. Conventions:
//  - pieces that stand against a wall have their back at local z = 0 and their
//    front facing +z, centred on x (runs go from x = 0 to len);
//  - free-standing pieces are centred on the origin;
//  - y = 0 is the finished floor.
// Material names are passed in; every design defines the generic ones below.
import { mx } from './core.js';

export const FACE = { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 };

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- living ----------

export function sofa(S, o = {}) {
  const w = o.w ?? 2.2, d = o.d ?? 0.95, fab = o.m ?? 'fabric', cush = o.cush ?? fab, leg = o.leg ?? 'wood';
  const arm = o.noArms ? 0 : o.arm ?? 0.2, seatH = 0.45, backH = o.backH ?? 0.8, r = o.round ? 0.035 : 0.018;
  const n = o.n ?? (w > 2.0 ? 3 : 2), inner = w - 2 * arm;
  if (o.plinth) S.bb(o.plinth, -w / 2 + 0.06, 0, 0.06, w / 2 - 0.06, 0.1, d - 0.08);
  else for (const sx of [-1, 1]) for (const z of [0.09, d - 0.1]) S.cyl([sx * (w / 2 - 0.1), 0.05, z], 0.02, 0.1, leg, { rb: 0.014, seg: 12 });
  S.bb(fab, -w / 2, 0.09, 0, w / 2, 0.27, d - 0.02, { soft: 0.008, col: true });
  S.bb(fab, -w / 2 + arm * 0.9, 0.25, 0, w / 2 - arm * 0.9, backH - 0.07, 0.17, { soft: r });
  for (let i = 0; i < n; i++) {
    const x0 = -inner / 2 + (inner * i) / n + 0.004, x1 = -inner / 2 + (inner * (i + 1)) / n - 0.004;
    S.bb(cush, x0, 0.26, 0.16, x1, seatH, d + 0.01, { soft: 0.026, seam: true });
    S.box([(x0 + x1) / 2, (seatH + backH) / 2 + 0.03, 0.27], [x1 - x0 - 0.01, backH - seatH + 0.06, 0.2], cush, { soft: 0.045, seam: true, rot: [-0.16, 0, 0] });
  }
  if (arm) for (const sx of [-1, 1]) S.bb(fab, sx * w / 2 - (sx > 0 ? arm : 0), 0.09, 0, sx * w / 2 + (sx < 0 ? arm : 0), o.armH ?? 0.6, d, { soft: r });
  const pil = o.pillows ?? ['pillow', 'pillow2'];
  pil.forEach((pm, i) => {
    const sx = i % 2 ? 1 : -1, k = Math.floor(i / 2);
    throwPillow(S, sx * (inner / 2 - 0.25 - k * 0.3), 0.665, 0.465 + k * 0.075, pm, { ry: -sx * (0.17 + k * 0.11), rz: sx * 0.05, lean: -0.22, w: 0.46 - k * 0.05 });
  });
}

// L-shaped sofa: main run along x, chaise on the +x end coming forward.
export function lsofa(S, o = {}) {
  const w = o.w ?? 2.8, d = o.d ?? 0.95, cd = o.chaise ?? 1.6, arm = o.arm ?? 0.2, r = o.round ? 0.035 : 0.018;
  const fab = o.m ?? 'fabric', cush = o.cush ?? fab, cw = (w - 2 * arm) / 3;
  sofa(S, { ...o, w, d, n: 3 });
  S.bb(fab, w / 2 - arm - cw, 0.09, d - 0.03, w / 2, 0.27, cd - 0.02, { soft: 0.008, col: true });
  S.bb(cush, w / 2 - arm - cw + 0.004, 0.26, d + 0.012, w / 2 - arm - 0.004, 0.45, cd + 0.01, { soft: 0.026, seam: true });
  S.bb(fab, w / 2 - arm, 0.09, d - 0.03, w / 2, o.armH ?? 0.6, cd, { soft: r });
}

// Danish lounge chair: solid frame, loose seat and back cushions.
export function armchair(S, o = {}) {
  const fab = o.m ?? 'fabric2', leg = o.leg ?? 'wood', cush = o.cush && o.cush !== fab ? o.cush : fab;
  if (fab === 'rattan') return wickerChair(S, o);
  for (const sx of [-1, 1]) {
    S.rod([sx * 0.33, 0, 0.72], [sx * 0.33, 0.6, 0.66], 0.017, leg, { seg: 12 });
    S.rod([sx * 0.33, 0, 0.02], [sx * 0.33, 0.62, 0.1], 0.017, leg, { seg: 12 });
    S.box([sx * 0.33, 0.61, 0.38], [0.065, 0.026, 0.74], leg, { soft: 0.004, rot: [-0.04, 0, 0] });
    S.rod([sx * 0.33, 0.3, 0.7], [sx * 0.33, 0.24, 0.05], 0.013, leg, { seg: 10 });
  }
  for (const [y, z] of [[0.3, 0.68], [0.24, 0.08], [0.86, -0.06]]) S.rod([-0.33 + (y > 0.8 ? 0.06 : 0), y, z], [0.33 - (y > 0.8 ? 0.06 : 0), y, z], 0.015, leg, { seg: 10 });
  for (const sx of [-1, 1]) S.rod([sx * 0.27, 0.24, 0.1], [sx * 0.27, 0.88, -0.07], 0.014, leg, { seg: 10 });
  S.box([0, 0.36, 0.41], [0.6, 0.14, 0.64], cush, { soft: 0.03, seam: true, rot: [0.08, 0, 0], col: true });
  S.box([0, 0.66, 0.1], [0.6, 0.56, 0.15], cush, { soft: 0.04, seam: true, rot: [-0.24, 0, 0] });
  if (o.pillow) throwPillow(S, 0.02, 0.6, 0.28, o.pillow, { w: 0.4, ry: 0.15 });
}

// Deco tub chair: round back, for the ocean-liner lounge.
export function tubChair(S, o = {}) {
  const fab = o.m ?? 'fabric2';
  S.cyl([0, 0.2, 0.4], 0.38, 0.32, fab, { seg: 28 });
  S.cyl([0, 0.06, 0.4], 0.3, 0.12, o.leg ?? 'brass', { seg: 28 });
  S.cyl([0, 0.4, 0.42], 0.3, 0.1, o.cush ?? fab, { seg: 28 });
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (0.15 + (0.7 * i) / 8) + Math.PI;
    S.box([Math.cos(a) * 0.33, 0.58, 0.4 - Math.sin(a) * 0.33], [0.15, 0.42, 0.1], fab, { bev: 0.04, rot: [0, -a - Math.PI / 2, 0] });
  }
  S.addCollider({ k: 'cyl', p: S.wp([0, 0.3, 0.4]), r: 0.38, h: 0.6, q: [0, 0, 0, 1] }, true);
}

export function coffeeTable(S, o = {}) {
  const top = o.top ?? 'wood', leg = o.leg ?? top;
  if (o.round) {
    const r = o.r ?? 0.45;
    S.cyl([0, 0.38, 0], r, 0.04, top, { seg: 40 });
    if (o.tiered) S.cyl([0, 0.2, 0.0], r * 0.8, 0.03, top, { seg: 40 });
    S.cyl([0, 0.18, 0], r * 0.55, 0.36, leg, { seg: 32, rb: r * 0.65 });
    S.addCollider({ k: 'cyl', p: S.wp([0, 0.2, 0]), r, h: 0.4, q: [0, 0, 0, 1] }, true);
    return;
  }
  const w = o.w ?? 1.2, d = o.d ?? 0.6;
  S.bb(top, -w / 2, 0.36, -d / 2, w / 2, 0.4, d / 2, { bev: 0.01, col: true });
  if (o.block) S.bb(leg, -w / 2 + 0.08, 0, -d / 2 + 0.08, w / 2 - 0.08, 0.36, d / 2 - 0.08);
  else for (const sx of [-1, 1]) for (const sz of [-1, 1]) S.bb(leg, sx * (w / 2 - 0.06) - 0.02, 0, sz * (d / 2 - 0.06) - 0.02, sx * (w / 2 - 0.06) + 0.02, 0.36, sz * (d / 2 - 0.06) + 0.02);
  if (o.shelf) S.bb(leg, -w / 2 + 0.06, 0.1, -d / 2 + 0.06, w / 2 - 0.06, 0.12, d / 2 - 0.06);
}

export function sideTable(S, o = {}) {
  const m = o.m ?? 'wood', h = o.h ?? 0.52, r = o.r ?? 0.22;
  S.cyl([0, h - 0.015, 0], r, 0.03, m, { seg: 28 });
  S.cyl([0, (h - 0.03) / 2, 0], 0.025, h - 0.03, o.leg ?? m);
  S.cyl([0, 0.01, 0], r * 0.7, 0.02, o.leg ?? m, { seg: 24 });
}

export function rug(S, w, d, m, o = {}) {
  if (o.round) S.cyl([0, 0.006, 0], w / 2, 0.012, m, { seg: 48 });
  else S.bb(m, -w / 2, 0.001, -d / 2, w / 2, 0.012, d / 2);
  if (o.border) S.bb(o.border, -w / 2 + 0.08, 0.0125, -d / 2 + 0.08, w / 2 - 0.08, 0.0135, d / 2 - 0.08);
}

export function tv(S, o = {}) {
  const w = o.w ?? 1.45, h = w * 0.5625, y = o.y ?? 1.15;
  S.bb('black', -w / 2, y - h / 2, 0.02, w / 2, y + h / 2, 0.05);
  S.bb(o.screen ?? 'screen', -w / 2 + 0.01, y - h / 2 + 0.01, 0.0505, w / 2 - 0.01, y + h / 2 - 0.01, 0.052);
}

export function console_(S, o = {}) {
  const w = o.w ?? 2.0, d = o.d ?? 0.42, h = o.h ?? 0.45, y0 = o.float ? 0.22 : 0;
  const body = o.m ?? 'wood', fr = o.front ?? body;
  S.bb(body, -w / 2, y0, 0, w / 2, y0 + h, d, { col: true });
  const n = o.doors ?? 3;
  for (let i = 0; i < n; i++) {
    const x0 = -w / 2 + (w * i) / n + 0.006, x1 = -w / 2 + (w * (i + 1)) / n - 0.006;
    if (o.fluted) flutes(S, fr, x0, y0 + 0.02, d, x1, y0 + h - 0.02, 0.03);
    else S.bb(fr, x0, y0 + 0.01, d, x1, y0 + h - 0.01, d + 0.012);
    if (o.handle) S.bb(o.handle, (x0 + x1) / 2 - 0.1, y0 + h - 0.06, d + 0.012, (x0 + x1) / 2 + 0.1, y0 + h - 0.05, d + 0.03);
  }
  if (o.top) S.bb(o.top, -w / 2 - 0.01, y0 + h, -0.005, w / 2 + 0.01, y0 + h + 0.025, d + 0.03);
  if (o.led) S.bb(o.led, -w / 2 + 0.05, y0 - 0.006, d - 0.06, w / 2 - 0.05, y0, d - 0.04);
}

// Vertical flutes over a face at z = zf (facing +z).
export function flutes(S, m, x0, y0, zf, x1, y1, pitch = 0.035, depth = 0.016) {
  const n = Math.max(1, Math.round((x1 - x0) / pitch));
  const p = (x1 - x0) / n;
  S.bb(m, x0, y0, zf - 0.002, x1, y1, zf + depth * 0.3);
  for (let i = 0; i < n; i++) S.cyl([x0 + p * (i + 0.5), (y0 + y1) / 2, zf + depth * 0.3], p * 0.48, y1 - y0, m, { seg: 8, sc: [1, 1, 0.6] });
}

// Wall slats (timber battens) over [x0,x1] at z = 0 facing +z.
export function slats(S, m, x0, y0, x1, y1, o = {}) {
  const pitch = o.pitch ?? 0.06, w = o.w ?? 0.035, dep = o.d ?? 0.03;
  if (o.back) S.bb(o.back, x0, y0, 0, x1, y1, 0.01);
  for (let x = x0 + w / 2; x <= x1 - w / 2 + 1e-6; x += pitch) S.bb(m, x - w / 2, y0, 0.01, x + w / 2, y1, 0.01 + dep);
}

export function floorLamp(S, o = {}) {
  const sh = o.shade ?? 'shade', m = o.m ?? 'brass';
  S.cyl([0, 0.012, 0], 0.15, 0.024, m, { rb: 0.155, seg: 40 });
  S.cyl([0, 0.72, 0], 0.009, 1.42, m, { seg: 12 });
  S.cyl([0, 1.5, 0], 0.17, 0.28, sh, { rb: 0.22, seg: 44, open: true });
  S.sph([0, 1.48, 0], 0.035, 'lamp');
  if (o.light !== false) S.light('point', [0, 1.48, 0], { c: '#ffd9a8', i: o.i ?? 4, d: 4.5, night: true });
}

export function arcLamp(S, o = {}) {
  const m = o.m ?? 'brass';
  S.bb('stone', -0.15, 0, -0.15, 0.15, 0.06, 0.15);
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8, a = t * Math.PI * 0.75;
    pts.push([Math.sin(a) * 1.0, 0.06 + Math.sin(a + 0.6) * 1.55 + t * 0.25, 0]);
  }
  for (let i = 0; i < pts.length - 1; i++) S.rod(pts[i], pts[i + 1], 0.012, m);
  const e = pts[pts.length - 1];
  S.sph([e[0], e[1] - 0.12, 0], 0.18, o.shade ?? 'shade', { sc: [1, 0.6, 1] });
  S.light('point', [e[0], e[1] - 0.25, 0], { c: '#ffd9a0', i: o.i ?? 4, d: 4, night: true });
}

export function pendant(S, o = {}) {
  const drop = o.drop ?? 0.8, top = 2.65, y = top - drop, m = o.m ?? 'brass';
  S.cyl([0, top - 0.01, 0], 0.05, 0.02, m);
  S.cyl([0, top - drop / 2, 0], 0.004, drop, 'black', { seg: 4 });
  const shape = o.shape ?? 'dome', r = o.r ?? 0.22;
  if (shape === 'dome') {
    S.sph([0, y, 0], r, o.shade ?? m, { sc: [1, 0.55, 1] });
    S.cyl([0, y - r * 0.2, 0], r * 0.5, 0.01, 'lamp');
  } else if (shape === 'globe') S.sph([0, y - r, 0], r, o.shade ?? 'lamp');
  else if (shape === 'cyl') S.cyl([0, y - 0.15, 0], r, 0.3, o.shade ?? 'shade');
  else if (shape === 'linear') {
    S.bb(o.shade ?? m, -o.len / 2, y - 0.05, -0.04, o.len / 2, y, 0.04);
    S.bb('lamp', -o.len / 2 + 0.02, y - 0.052, -0.02, o.len / 2 - 0.02, y - 0.049, 0.02);
  }
  if (o.light !== false) S.light('point', [0, y - (shape === 'globe' ? r : 0.12), 0], { c: o.c ?? '#ffd6a0', i: o.i ?? 5, d: o.d ?? 5, night: !o.always });
}

export function downlights(S, pts, o = {}) {
  for (const [x, z] of pts) {
    S.cyl([x, 2.645, z], 0.045, 0.008, 'lamp', { seg: 16 });
    S.cyl([x, 2.648, z], 0.055, 0.004, o.ring ?? 'white', { seg: 16 });
  }
}

export function plant(S, o = {}) {
  const kind = o.kind ?? 'fig', h = o.h ?? 1.7, tall = kind === 'fig' || kind === 'palm';
  const ph = o.potH ?? (tall ? 0.36 : 0.26), pr = o.potR ?? (tall ? 0.19 : 0.16), pot = o.pot ?? 'pot';
  S.lathe([0, 0, 0], [[0, 0], [pr * 0.72, 0], [pr * 0.76, 0.01], [pr, ph - 0.01], [pr, ph], [pr - 0.014, ph], [pr - 0.02, ph - 0.05], [0, ph - 0.05]], pot, { seg: 36 });
  S.cyl([0, ph - 0.045, 0], pr - 0.018, 0.02, 'soil', { seg: 28 });
  S.addCollider({ k: 'cyl', p: S.wp([0, 0.2, 0]), r: pr, h: 0.4, q: [0, 0, 0, 1] }, true);
  const src = tall ? ['pachira_aquatica_01', (o.seed ?? 0) % 2 ? '_c' : '_d'] : kind === 'monstera' ? ['calathea_orbifolia_01', '*'] : ['anthurium_botany_01', '*'];
  S.asset(src[0], [0, ph - 0.05, 0], { nodes: src[1], h: h - ph + 0.05, spin: (o.seed ?? 0) * 1.7, w: tall ? 0 : (o.spread ?? 0.62) });
}

export function books(S, x0, x1, y, depth, R, palette, o = {}) {
  const pal = palette.filter((m) => !m.startsWith('lego'));
  const use = pal.length ? pal : ['book1', 'book3'];
  let x = x0, lean = 0;
  while (x < x1 - 0.03) {
    if (R() < (o.gap ?? 0.1)) { x += 0.05 + R() * 0.12; continue; }
    const m = use[Math.floor(R() * use.length)], t = 0.014 + R() * 0.028, h = 0.18 + R() * 0.09, d = Math.min(depth, 0.13 + R() * 0.07);
    if (R() < 0.09 && x + 0.24 < x1) {
      const n = 2 + Math.floor(R() * 3);
      let yy = y;
      for (let i = 0; i < n; i++) {
        const tt = 0.018 + R() * 0.02;
        S.box([x + 0.12, yy + tt / 2, 0.03 + depth / 2], [0.21 - R() * 0.03, tt, 0.15], use[Math.floor(R() * use.length)], { rot: [0, (R() - 0.5) * 0.2, 0] });
        yy += tt + 0.001;
      }
      x += 0.25;
      continue;
    }
    if (x + t > x1) break;
    lean = R() < 0.08 ? 0.12 : 0;
    S.box([x + t / 2 + lean * h * 0.5, y + h / 2, depth - d / 2], [t, h, d], m, lean ? { rot: [0, 0, -lean] } : {});
    S.bb('paper', x + 0.002, y + 0.004, depth - d - 0.0015, x + t - 0.002, y + h - 0.006, depth - d);
    x += t + 0.0015 + lean * h;
  }
}

export function shelving(S, o = {}) {
  const w = o.w ?? 1.2, h = o.h ?? 2.1, d = o.d ?? 0.32, m = o.m ?? 'wood', R = rng(o.seed ?? 3);
  const rows = o.rows ?? 5, pal = o.books ?? ['book1', 'book2', 'book3', 'book4', 'book5'], t = 0.022;
  const hasLego = [...pal, ...(o.objects ?? [])].some((k) => k.startsWith('lego')), kinds = Object.keys(LEGO);
  if (o.back) S.bb(o.back, -w / 2, 0, 0, w / 2, h, 0.012);
  S.bb(m, -w / 2, 0, 0, -w / 2 + t, h, d, { col: true });
  S.bb(m, w / 2 - t, 0, 0, w / 2, h, d, { col: true });
  const cols = o.cols ?? Math.max(1, Math.round(w / 0.9));
  for (let c = 1; c < cols; c++) S.bb(m, -w / 2 + (w * c) / cols - t / 2, t, 0.012, -w / 2 + (w * c) / cols + t / 2, h - t, d - 0.004);
  let li = o.seed ?? 0;
  for (let r = 0; r <= rows; r++) {
    const y = (h - t) * (r / rows);
    S.bb(m, -w / 2 + t, y, 0.012, w / 2 - t, y + t, d - 0.002);
    if (r < rows && o.fill !== false) for (let c = 0; c < cols; c++) {
      const a = -w / 2 + (w * c) / cols + 0.035, b = -w / 2 + (w * (c + 1)) / cols - 0.035, mid = (a + b) / 2, room = (h - t) / rows - t;
      const pick = R();
      if (r === 0 && pick < 0.6) { // a basket that fits its shelf: the first is three times as wide as it is high
        const low = pick < 0.3, h = Math.min(0.2, room - 0.04, (d - 0.02) * (low ? 0.396 : 0.95), (b - a) * (low ? 0.305 : 0.95));
        S.asset(low ? 'wicker_basket_01' : 'wicker_basket_02', [mid, y + t, d / 2], { h, spin: 0 }); continue;
      }
      if (hasLego && pick < 0.45) { lego(S, mid, y + t, d / 2, kinds[li++ % kinds.length], { ry: 0.3 + R() * 0.6, u: Math.min(0.019, (room - 0.06) / 11) }); continue; }
      if (pick < 0.3) { ornament(S, mid, y + t, d / 2, R, o.objects ?? ['ceramic'], room - 0.05); continue; }
      books(S, a, a + (b - a) * (0.55 + R() * 0.45), y + t, d - 0.03, R, pal);
    }
    if (o.led && r > 0) S.bb(o.led, -w / 2 + 0.03, y - 0.005, d - 0.05, w / 2 - 0.03, y, d - 0.038);
  }
}

export function ornament(S, x, y, z, R, mats, room = 0.32) {
  const m = mats[Math.floor(R() * mats.length)], k = Math.floor(R() * 5), kinds = Object.keys(LEGO);
  if (m.startsWith('lego')) return lego(S, x, y, z, kinds[Math.floor(R() * kinds.length)], { ry: 0.3 + R() * 0.5 });
  if (k < 3) vase(S, x, y, z, { n: k + 1, h: Math.min(room, 0.2 + R() * 0.1), spin: R() * 6 });
  else if (k === 3) smallPlant(S, x, y, z, { h: Math.min(room, 0.22), spin: R() * 6 });
  else S.asset('wooden_bowl_01', [x, y, z], { h: 0.075, spin: R() * 6 });
}

// Picture frame with art panel; tex comes from the material.
export function frame(S, w, h, art, o = {}) {
  const fm = o.frame ?? 'black', b = o.border ?? 0.025, mat = o.mat ?? 0.05;
  S.bb(fm, -w / 2, -h / 2, 0, w / 2, h / 2, 0.03);
  if (o.mount !== false) S.bb('paper', -w / 2 + b, -h / 2 + b, 0.03, w / 2 - b, h / 2 - b, 0.031);
  S.panel([0, 0, 0.032], w - 2 * (b + mat), h - 2 * (b + mat), art);
}

// Pleated curtains hung from a slim track; open: 0 closed, 1 fully stacked back.
export function curtains(S, w, o = {}) {
  const h = o.h ?? 2.55, m = o.m ?? 'sheer', open = o.open ?? 0;
  S.bb(o.track ?? 'white', -w / 2 - 0.04, h, 0.005, w / 2 + 0.04, h + 0.022, 0.05);
  for (const sx of [-1, 1]) {
    const cw = (w / 2) * (1 - open * 0.72);
    S.push({ k: 'curtain', p: [sx * (w / 2 - cw / 2), 0.012, 0.05], s: [cw, h - 0.012, 0.045 + open * 0.02], m, n: Math.max(4, Math.round((w / 2) / 0.115)) }, {});
  }
}

export function blind(S, w, h, m, o = {}) {
  const drop = o.drop ?? 0.6;
  S.bb(o.box ?? 'white', -w / 2, h - 0.05, 0.01, w / 2, h, 0.07);
  if (m === 'slatBlind') {
    const n = Math.round(drop / 0.042);
    for (let i = 0; i < n; i++) S.box([0, h - 0.07 - i * 0.042, 0.04], [w - 0.02, 0.003, 0.048], o.box ?? 'wood', { rot: [0.5, 0, 0] });
    S.bb(o.box ?? 'wood', -w / 2 + 0.01, h - 0.075 - n * 0.042, 0.018, w / 2 - 0.01, h - 0.058 - n * 0.042, 0.062);
    return;
  }
  S.bb(m, -w / 2 + 0.01, h - drop, 0.036, w / 2 - 0.01, h - 0.05, 0.04);
  S.bb(o.box ?? 'white', -w / 2 + 0.01, h - drop - 0.022, 0.028, w / 2 - 0.01, h - drop, 0.048);
}

export function ceilingFan(S, o = {}) {
  const m = o.m ?? 'white', bl = o.blade ?? m, R = o.r ?? 0.65, n = o.n ?? 3, y = 2.36;
  S.cyl([0, 2.63, 0], 0.055, 0.04, m, { rb: 0.045, seg: 28 });
  S.cyl([0, 2.52, 0], 0.012, 0.2, m, { seg: 12 });
  S.lathe([0, y - 0.05, 0], [[0, 0], [0.07, 0.002], [0.1, 0.03], [0.09, 0.08], [0.03, 0.11], [0, 0.11]], m, { seg: 36 });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.3;
    S.at(0, y, 0, a, () => S.box([R / 2 + 0.07, 0, 0], [R, 0.014, 0.125], bl, { soft: 0.002, rot: [0.16, 0, 0] }));
  }
  if (o.light) { S.cyl([0, y - 0.055, 0], 0.07, 0.012, 'lamp', { seg: 32 }); S.light('point', [0, y - 0.14, 0], { c: '#ffe6c4', i: o.li ?? 3, d: 4, night: true }); }
}

export function aircon(S, o = {}) {
  const w = o.w ?? 0.9, y = o.y ?? 2.25;
  S.bb('white', -w / 2, y, 0, w / 2, y + 0.3, 0.22, { bev: 0.02 });
  S.bb('vent', -w / 2 + 0.03, y + 0.01, 0.17, w / 2 - 0.03, y + 0.05, 0.225);
}

// ---------- bedroom ----------

export function bed(S, o = {}) {
  const w = o.w ?? 1.83, l = o.l ?? 2.05, fr = o.frame ?? 'fabric', hb = o.head ?? fr;
  const hbH = o.hbH ?? 1.15, hbW = o.hbW ?? w + 0.2, z0 = 0.11;
  if (o.headStyle === 'channel') {
    const n = Math.round(hbW / 0.18);
    for (let i = 0; i < n; i++) S.bb(hb, -hbW / 2 + (hbW * i) / n + 0.002, 0.22, 0, -hbW / 2 + (hbW * (i + 1)) / n - 0.002, hbH, 0.1, { soft: 0.022 });
  } else if (o.headStyle === 'wing') {
    for (let i = 0; i < 3; i++) S.bb(hb, -hbW / 2 + (hbW * i) / 3 + 0.003, 0.22, 0, -hbW / 2 + (hbW * (i + 1)) / 3 - 0.003, hbH, 0.1, { soft: 0.026 });
    for (const sx of [-1, 1]) S.bb(hb, sx * hbW / 2 - (sx > 0 ? 0 : 0.08), 0.22, 0, sx * hbW / 2 + (sx > 0 ? 0.08 : 0), hbH + 0.04, 0.3, { soft: 0.015 });
  } else S.bb(hb, -hbW / 2, 0.22, 0, hbW / 2, hbH, 0.06, { soft: hb.startsWith('fabric') ? 0.02 : 0.004 });
  if (o.plinth) S.bb(o.plinth, -w / 2 + 0.1, 0, z0 + 0.1, w / 2 - 0.1, 0.12, z0 + l - 0.12);
  else for (const sx of [-1, 1]) for (const z of [z0 + 0.12, z0 + l - 0.12]) S.cyl([sx * (w / 2 - 0.1), 0.06, z], 0.024, 0.12, o.leg ?? 'wood', { rb: 0.016, seg: 14 });
  S.bb(fr, -w / 2 - 0.05, 0.11, z0, w / 2 + 0.05, 0.31, z0 + l + 0.05, { soft: 0.01, col: true });
  S.bb(o.mattress ?? 'linen', -w / 2, 0.29, z0 + 0.01, w / 2, 0.55, z0 + l, { soft: 0.018, seam: true });
  // duvet falls over both sides and the foot, with a turned-back top edge
  S.bb(o.duvet ?? 'duvet', -w / 2 - 0.05, 0.3, z0 + 0.62, w / 2 + 0.05, 0.63, z0 + l + 0.06, { soft: 0.03, wr: 0.018 });
  S.bb(o.mattress ?? 'linen', -w / 2 - 0.045, 0.44, z0 + 0.5, w / 2 + 0.045, 0.664, z0 + 0.82, { soft: 0.022, wr: 0.012 });
  if (o.throw) S.bb(o.throw, -w / 2 - 0.085, 0.29, z0 + l - 0.62, w / 2 + 0.085, 0.668, z0 + l - 0.12, { soft: 0.02, wr: 0.012 });
  const pw = w > 1.2 ? 2 : 1, cw = w / pw;
  for (let i = 0; i < pw; i++) {
    const x = pw === 1 ? 0 : (i ? 1 : -1) * w / 4;
    S.box([x, 0.77, z0 + 0.14], [Math.min(0.72, cw - 0.08), 0.46, 0.17], o.pillow2 ?? 'linen', { soft: 0.06, pinch: true, rot: [-0.42, 0, 0] });
    S.box([x, 0.71, z0 + 0.33], [Math.min(0.68, cw - 0.12), 0.42, 0.16], o.pillow ?? 'linen', { soft: 0.06, pinch: true, rot: [-0.72, 0, (i ? -1 : 1) * 0.03] });
  }
  if (o.cushion) S.box([0.05, 0.76, z0 + 0.52], [0.52, 0.32, 0.15], o.cushion, { soft: 0.05, pinch: true, rot: [-0.5, 0.05, 0] });
}

export function bedside(S, o = {}) {
  const m = o.m ?? 'wood', w = o.w ?? 0.48, h = o.h ?? 0.5;
  if (o.float) S.bb(m, -w / 2, 0.25, 0, w / 2, h, 0.4);
  else S.bb(m, -w / 2, 0, 0, w / 2, h, 0.4, { col: true });
  S.bb(o.front ?? m, -w / 2 + 0.01, (o.float ? 0.26 : 0.02), 0.4, w / 2 - 0.01, h - 0.02, 0.41);
  if (o.handle) S.bb(o.handle, -0.06, h - 0.07, 0.41, 0.06, h - 0.06, 0.425);
  if (o.lamp !== false) tableLamp(S, 0, h, 0.2, o);
}

export function tableLamp(S, x, y, z, o = {}) {
  const b = o.lampBase ?? 'ceramic';
  S.lathe([x, y, z], [[0, 0], [0.055, 0], [0.075, 0.04], [0.07, 0.11], [0.03, 0.18], [0.012, 0.21], [0.01, 0.25], [0, 0.25]], b, { seg: 32 });
  S.cyl([x, y + 0.34, z], 0.11, 0.19, o.shade ?? 'shade', { rb: 0.145, seg: 40, open: true });
  S.sph([x, y + 0.33, z], 0.03, 'lamp');
  S.light('point', [x, y + 0.33, z], { c: '#ffd9a8', i: o.li ?? 1.6, d: 3, night: true });
}

export function wardrobe(S, o = {}) {
  const w = o.w ?? 2.0, h = o.h ?? 2.4, d = o.d ?? 0.6, m = o.m ?? 'wood', fr = o.front ?? m;
  S.bb(m, -w / 2, 0, 0, w / 2, h, d, { col: true });
  const n = o.doors ?? Math.max(2, Math.round(w / 0.5));
  for (let i = 0; i < n; i++) {
    const x0 = -w / 2 + (w * i) / n + 0.004, x1 = -w / 2 + (w * (i + 1)) / n - 0.004;
    if (o.fluted) flutes(S, fr, x0, 0.08, d, x1, h - 0.02, 0.04, 0.018);
    else if (o.glass && i % 2 === 0) {
      S.bb(fr, x0, 0.08, d, x1, h - 0.02, d + 0.012);
      S.bb(o.glass, x0 + 0.05, 0.3, d + 0.012, x1 - 0.05, h - 0.2, d + 0.016);
    } else S.bb(fr, x0, 0.08, d, x1, h - 0.02, d + 0.018);
    if (o.handle) {
      const hx = i % 2 ? x0 + 0.04 : x1 - 0.04;
      S.bb(o.handle, hx - 0.008, 0.9, d + 0.018, hx + 0.008, 1.3, d + 0.045);
    }
  }
  if (o.plinth !== false) S.bb('black', -w / 2 + 0.02, 0, d - 0.06, w / 2 - 0.02, 0.08, d - 0.04);
}

export function dresser(S, o = {}) {
  const w = o.w ?? 1.0, m = o.m ?? 'wood';
  S.bb(m, -w / 2, 0.3, 0, w / 2, 0.76, 0.45, { col: true });
  S.bb(o.front ?? m, -w / 2 + 0.01, 0.31, 0.45, w / 2 - 0.01, 0.75, 0.46);
  if (o.legs !== false) for (const sx of [-1, 1]) S.bb(o.leg ?? 'brass', sx * (w / 2 - 0.04) - 0.01, 0, 0.03, sx * (w / 2 - 0.04) + 0.01, 0.3, 0.42);
  if (o.mirror) {
    S.cyl([0, 1.35, 0.02], 0.35, 0.02, o.mirrorFrame ?? 'brass', { rot: [Math.PI / 2, 0, 0], seg: 40 });
    S.cyl([0, 1.35, 0.032], 0.33, 0.01, 'mirror', { rot: [Math.PI / 2, 0, 0], seg: 40 });
  }
  if (o.stool) { S.cyl([0, 0.22, 0.75], 0.2, 0.44, o.stool, { seg: 24 }); }
}

export function desk(S, o = {}) {
  const w = o.w ?? 1.4, d = o.d ?? 0.7, m = o.m ?? 'wood', leg = o.leg ?? 'black';
  S.bb(m, -w / 2, 0.71, 0, w / 2, 0.745, d, { col: true });
  for (const sx of [-1, 1]) S.bb(leg, sx * (w / 2 - 0.05) - 0.025, 0, 0.05, sx * (w / 2 - 0.05) + 0.025, 0.71, d - 0.05);
  if (o.drawers) S.bb(o.drawers, w / 2 - 0.45, 0.45, 0.03, w / 2 - 0.08, 0.7, d - 0.05);
  if (o.mat) S.bb(o.mat, -0.45, 0.745, d - 0.38, 0.45, 0.748, d - 0.05);
}

export function monitor(S, x, z, o = {}) {
  const w = o.w ?? 0.62, h = o.h ?? w * 0.42, y = 0.745;
  S.bb('black', x - 0.12, y, z, x + 0.12, y + 0.01, z + 0.18);
  S.bb('black', x - 0.02, y, z + 0.04, x + 0.02, y + 0.12 + h / 2, z + 0.07);
  if (o.curved) {
    const n = 7;
    for (let i = 0; i < n; i++) {
      const a = ((i - (n - 1) / 2) / n) * 0.5, seg = w / n;
      S.at(x, y + 0.12 + h / 2, z + 0.1, 0, () => {
        S.box([Math.sin(a) * w * 0.95, 0, -Math.cos(a) * 0.2 + 0.2], [seg + 0.004, h, 0.025], 'black', { rot: [0, -a, 0] });
        S.box([Math.sin(a) * w * 0.95 + Math.cos(a) * 0, 0, -Math.cos(a) * 0.2 + 0.2 + 0.013], [seg, h - 0.02, 0.002], o.screen ?? 'screen', { rot: [0, -a, 0] });
      });
    }
    return;
  }
  S.bb('black', x - w / 2, y + 0.12, z + 0.07, x + w / 2, y + 0.12 + h, z + 0.095);
  S.bb(o.screen ?? 'screen', x - w / 2 + 0.008, y + 0.128, z + 0.0955, x + w / 2 - 0.008, y + 0.112 + h, z + 0.097);
}

export function keyboard(S, x, z, o = {}) {
  S.bb(o.m ?? 'black', x - 0.2, 0.745, z, x + 0.2, 0.765, z + 0.13);
  S.bb(o.glow ?? 'rgb', x - 0.19, 0.765, z + 0.01, x + 0.19, 0.767, z + 0.12);
  S.bb(o.m ?? 'black', x + 0.3, 0.745, z + 0.02, x + 0.36, 0.77, z + 0.12, { bev: 0.01 });
}

export function pcTower(S, x, z, o = {}) {
  S.bb('black', x - 0.11, 0, z, x + 0.11, 0.48, z + 0.46, { col: true });
  S.bb('glassDark', x + 0.11, 0.03, z + 0.03, x + 0.113, 0.45, z + 0.43);
  S.bb(o.glow ?? 'rgb', x + 0.05, 0.08, z + 0.06, x + 0.1, 0.42, z + 0.07);
  S.cyl([x + 0.08, 0.3, z + 0.25], 0.06, 0.02, o.glow ?? 'rgb', { rot: [0, 0, Math.PI / 2] });
}

export function officeChair(S, o = {}) {
  const m = o.m ?? 'black', fab = o.fab ?? 'fabric3', acc = o.accent ?? fab;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3, x = Math.cos(a), z = Math.sin(a);
    S.rod([x * 0.03, 0.12, z * 0.03], [x * 0.3, 0.075, z * 0.3], 0.018, m, { seg: 10 });
    S.sph([x * 0.3, 0.03, z * 0.3], 0.03, m);
  }
  S.cyl([0, 0.27, 0], 0.022, 0.32, 'chrome', { seg: 18 });
  S.bb(m, -0.12, 0.41, -0.14, 0.12, 0.45, 0.14, { soft: 0.004 });
  S.bb(fab, -0.25, 0.44, -0.23, 0.25, 0.525, 0.26, { soft: 0.03 });
  S.rod([0, 0.44, -0.16], [0, 0.7, -0.3], 0.02, m, { seg: 10 });
  if (o.gaming) {
    S.box([0, 0.94, -0.29], [0.48, 0.78, 0.1], fab, { soft: 0.03, rot: [-0.16, 0, 0] });
    for (const sx of [-1, 1]) S.box([sx * 0.215, 0.92, -0.25], [0.07, 0.62, 0.11], acc, { soft: 0.02, rot: [-0.16, sx * -0.35, 0] });
    S.box([0, 1.22, -0.27], [0.26, 0.13, 0.08], acc, { soft: 0.03, pinch: true, rot: [-0.16, 0, 0] });
  } else {
    S.arc([0, 0.83, 0.23], 0.52, 0.5, 0.014, Math.PI, 0.44, fab);
    for (const yy of [0.585, 1.075]) S.arc([0, yy, 0.23], 0.522, 0.026, 0.026, Math.PI, 0.46, m);
    for (const s of [-1, 1]) S.arc([0, 0.83, 0.23], 0.524, 0.5, 0.026, Math.PI + s * 0.445, 0.02, m);
    S.arc([0, 1.17, 0.21], 0.5, 0.1, 0.03, Math.PI, 0.2, fab);
    S.box([0, 1.1, -0.309], [0.045, 0.19, 0.012], m, { soft: 0.004 }); // holds the headrest
  }
  for (const sx of [-1, 1]) {
    S.rod([sx * 0.2, 0.44, -0.02], [sx * 0.29, 0.62, -0.02], 0.014, m, { seg: 10 });
    S.bb(m, sx * 0.29 - 0.035, 0.62, -0.13, sx * 0.29 + 0.035, 0.645, 0.13, { soft: 0.008 });
  }
}

// ---------- dining ----------

export function diningTable(S, o = {}) {
  const top = o.top ?? 'wood', leg = o.leg ?? top;
  if (o.round) {
    const r = o.r ?? 0.6;
    S.cyl([0, 0.74, 0], r, 0.04, top, { seg: 48, col: true });
    S.cyl([0, 0.37, 0], 0.08, 0.7, leg, { seg: 20 });
    S.cyl([0, 0.02, 0], 0.3, 0.04, leg, { seg: 32 });
    return;
  }
  const w = o.w ?? 1.8, d = o.d ?? 0.9;
  S.bb(top, -w / 2, 0.72, -d / 2, w / 2, 0.76, d / 2, { bev: 0.008, col: true });
  if (o.pedestal) {
    for (const sx of [-1, 1]) S.bb(leg, sx * w * 0.28 - 0.06, 0, -d / 2 + 0.15, sx * w * 0.28 + 0.06, 0.72, d / 2 - 0.15);
  } else for (const sx of [-1, 1]) for (const sz of [-1, 1]) S.bb(leg, sx * (w / 2 - 0.08) - 0.025, 0, sz * (d / 2 - 0.08) - 0.025, sx * (w / 2 - 0.08) + 0.025, 0.72, sz * (d / 2 - 0.08) + 0.025);
}

export function chair(S, o = {}) {
  const m = o.m ?? 'wood', seat = o.seat ?? m, y = 0.45;
  for (const sx of [-1, 1]) {
    S.rod([sx * 0.22, 0, 0.21], [sx * 0.19, y - 0.02, 0.18], 0.0145, m, { seg: 12 });
    S.rod([sx * 0.21, 0, -0.25], [sx * 0.185, y, -0.19], 0.0145, m, { seg: 12 });
    S.rod([sx * 0.185, y - 0.02, -0.19], [sx * 0.2, 0.8, -0.26], 0.0135, m, { seg: 12 });
    S.rod([sx * 0.2, 0.36, 0.18], [sx * 0.19, 0.36, -0.2], 0.009, m, { seg: 8 });
  }
  S.bb(m, -0.2, y - 0.05, -0.2, 0.2, y - 0.012, 0.19, { soft: 0.002 });
  S.bb(seat, -0.23, y - 0.014, -0.21, 0.23, y + 0.035, 0.22, { soft: seat === m ? 0.004 : 0.02 });
  if (o.style === 'cane') {
    S.arc([0, 0.72, 0.27], 0.56, 0.2, 0.012, Math.PI, 0.37, o.cane ?? 'rattan');
    for (const yy of [0.61, 0.83]) S.arc([0, yy, 0.27], 0.565, 0.028, 0.024, Math.PI, 0.4, m);
  } else if (o.style === 'wishbone') {
    S.arc([0, 0.72, 0.0], 0.27, 0.03, 0.03, Math.PI, 1.45, m);
    S.bb(m, -0.022, y, -0.235, 0.022, 0.72, -0.222);
  } else if (o.style === 'deco') {
    // a low curved back, padded in channels
    for (let i = 0; i < 7; i++) { const a = Math.PI + (i - 3) * 0.24; S.box([Math.sin(a) * 0.27, 0.66, Math.cos(a) * 0.25], [0.074, 0.36, 0.055], seat, { soft: 0.022, rot: [0, a - Math.PI, 0] }); }
  } else S.arc([0, 0.73, 0.27], 0.56, 0.16, 0.018, Math.PI, 0.4, m);
}

export function stool(S, o = {}) {
  const h = o.h ?? 0.65, m = o.m ?? 'black';
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.785, x = Math.cos(a), z = Math.sin(a);
    S.rod([x * 0.12, h - 0.03, z * 0.12], [x * 0.2, 0, z * 0.2], 0.012, m, { seg: 10 });
  }
  S.tor([0, h * 0.34, 0], 0.172, 0.008, m, { rot: [Math.PI / 2, 0, 0] });
  S.cyl([0, h - 0.028, 0], 0.17, 0.02, m, { seg: 36 });
  S.cyl([0, h, 0], 0.175, 0.055, o.seat ?? 'fabric', { seg: 40, soft: 0.02 });
}

// ---------- kitchen ----------

// Base cabinet run from x = 0 to len, back at z = 0.
export function baseRun(S, len, o = {}) {
  const d = o.d ?? 0.6, body = o.body ?? 'cab', top = o.top ?? 'stone', n = Math.max(1, Math.round(len / 0.6));
  S.bb('black', 0.02, 0, 0.0, len - 0.02, 0.1, d - 0.06);
  S.bb(body, 0, 0.1, 0, len, 0.86, d - 0.02, { col: true });
  for (let i = 0; i < n; i++) {
    const x0 = (len * i) / n + 0.003, x1 = (len * (i + 1)) / n - 0.003;
    if (o.fluted) flutes(S, body, x0, 0.11, d - 0.02, x1, 0.85, 0.035, 0.012);
    else S.bb(o.front ?? body, x0, 0.11, d - 0.02, x1, 0.85, d);
    if (o.handle) S.bb(o.handle, x0 + 0.05, 0.8, d, x1 - 0.05, 0.81, d + 0.025);
  }
  S.bb(top, -0.005, 0.86, -0.005, len + 0.005, 0.9, d + 0.02);
  if (o.splash) S.bb(o.splash, 0, 0.9, 0, len, 1.5, 0.012);
}

export function wallRun(S, len, o = {}) {
  const d = o.d ?? 0.35, body = o.body ?? 'cab', y0 = o.y0 ?? 1.5, y1 = o.y1 ?? 2.3, n = Math.max(1, Math.round(len / 0.6));
  S.bb(body, 0, y0, 0, len, y1, d);
  for (let i = 0; i < n; i++) {
    const x0 = (len * i) / n + 0.003, x1 = (len * (i + 1)) / n - 0.003;
    if (o.glass && i % 3 === 1) {
      S.bb(o.front ?? body, x0, y0 + 0.005, d, x1, y1 - 0.005, d + 0.015);
      S.bb(o.glass, x0 + 0.04, y0 + 0.05, d + 0.015, x1 - 0.04, y1 - 0.05, d + 0.018);
    } else S.bb(o.front ?? body, x0, y0 + 0.005, d, x1, y1 - 0.005, d + 0.018);
  }
  if (o.led) S.bb(o.led, 0.02, y0 - 0.004, d - 0.06, len - 0.02, y0, d - 0.04);
}

export function hob(S, x, o = {}) {
  S.bb('glassDark', x - 0.3, 0.9, 0.06, x + 0.3, 0.906, 0.54);
  for (const [dx, dz, r] of [[-0.15, 0.18, 0.09], [0.15, 0.18, 0.07], [0, 0.4, 0.1]]) S.tor([x + dx, 0.907, dz], r, 0.004, 'vent', { rot: [Math.PI / 2, 0, 0] });
  if (o.hood !== false) {
    S.bb(o.hood ?? 'chrome', x - 0.45, 1.6, 0, x + 0.45, 1.68, 0.5);
    S.bb(o.hood ?? 'chrome', x - 0.15, 1.68, 0, x + 0.15, 2.4, 0.25);
  }
}

export function sink(S, x, o = {}) {
  S.bb('chrome', x - 0.4, 0.86, 0.1, x + 0.4, 0.903, 0.52);
  S.bb('steelDark', x - 0.37, 0.75, 0.13, x - 0.02, 0.904, 0.49);
  S.bb('steelDark', x + 0.02, 0.75, 0.13, x + 0.37, 0.904, 0.49);
  S.cyl([x, 1.08, 0.06], 0.015, 0.36, o.tap ?? 'chrome');
  S.rod([x, 1.26, 0.06], [x, 1.26, 0.25], 0.013, o.tap ?? 'chrome');
  S.rod([x, 1.26, 0.25], [x, 1.16, 0.27], 0.012, o.tap ?? 'chrome');
}

export function fridge(S, o = {}) {
  const w = o.w ?? 0.8, h = o.h ?? 1.85, m = o.m ?? 'steel';
  S.bb(m, -w / 2, 0, 0, w / 2, h, 0.7, { bev: 0.01, col: true });
  S.bb('black', -0.003, 0.02, 0.7, 0.003, h - 0.02, 0.705);
  for (const sx of [-1, 1]) S.bb(o.handle ?? 'chrome', sx * 0.05 - 0.01, 0.9, 0.705, sx * 0.05 + 0.01, 1.4, 0.74);
}

export function ovenTower(S, o = {}) {
  const w = o.w ?? 0.6, h = o.h ?? 2.3, body = o.body ?? 'cab';
  S.bb(body, -w / 2, 0, 0, w / 2, h, 0.6, { col: true });
  S.bb('glassDark', -w / 2 + 0.02, 0.85, 0.6, w / 2 - 0.02, 1.45, 0.615);
  S.bb('chrome', -w / 2 + 0.06, 1.38, 0.615, w / 2 - 0.06, 1.395, 0.64);
  S.bb('glassDark', -w / 2 + 0.02, 1.5, 0.6, w / 2 - 0.02, 1.86, 0.615);
}

// ---------- bathroom ----------

export function vanity(S, o = {}) {
  const w = o.w ?? 0.9, body = o.body ?? 'wood', top = o.top ?? 'stone', basins = o.basins ?? 1;
  S.bb(body, -w / 2, 0.35, 0, w / 2, 0.82, 0.5, { col: true });
  S.bb(top, -w / 2 - 0.01, 0.82, 0, w / 2 + 0.01, 0.85, 0.52);
  for (let i = 0; i < basins; i++) {
    const x = basins === 1 ? 0 : (i ? 1 : -1) * w / 4;
    S.cyl([x, 0.9, 0.27], 0.2, 0.1, 'ceramic', { rb: 0.16, seg: 32 });
    S.cyl([x, 0.951, 0.27], 0.17, 0.004, 'water', { seg: 32 });
    S.cyl([x, 1.0, 0.06], 0.012, 0.3, o.tap ?? 'chrome');
    S.rod([x, 1.14, 0.06], [x, 1.14, 0.17], 0.01, o.tap ?? 'chrome');
  }
  if (o.mirror !== false) {
    if (o.roundMirror) for (let i = 0; i < basins; i++) {
      const x = basins === 1 ? 0 : (i ? 1 : -1) * w / 4;
      S.cyl([x, 1.55, 0.015], 0.3, 0.03, o.mirrorFrame ?? 'brass', { rot: [Math.PI / 2, 0, 0], seg: 40 });
      S.cyl([x, 1.55, 0.031], 0.285, 0.004, 'mirror', { rot: [Math.PI / 2, 0, 0], seg: 40 });
    }
    else {
      S.bb(o.mirrorFrame ?? 'black', -w / 2, 1.15, 0.0, w / 2, 2.0, 0.02);
      S.bb('mirror', -w / 2 + 0.015, 1.165, 0.02, w / 2 - 0.015, 1.985, 0.022);
    }
    if (o.led) S.bb(o.led, -w / 2, 1.13, 0.0, w / 2, 1.145, 0.03);
  }
}

export function toilet(S) {
  S.bb('ceramic', -0.18, 0.4, 0, 0.18, 0.76, 0.17, { soft: 0.012 });
  S.bb('ceramic', -0.185, 0.76, -0.002, 0.185, 0.785, 0.178, { soft: 0.006 });
  S.lathe([0, 0, 0.36], [[0, 0], [0.13, 0], [0.12, 0.06], [0.125, 0.18], [0.185, 0.35], [0.19, 0.4], [0, 0.4]], 'ceramic', { seg: 40, sc: [1, 1, 1.3] });
  S.bb('ceramic', -0.12, 0, 0.03, 0.12, 0.39, 0.3, { soft: 0.01 });
  S.cyl([0, 0.415, 0.36], 0.188, 0.028, 'ceramic', { seg: 44, sc: [1, 1, 1.28], soft: 0.006 });
  S.cyl([0, 0.79, 0.09], 0.02, 0.008, 'chrome', { seg: 20 });
}

export function showerScreen(S, x0, z0, x1, z1, o = {}) {
  S.bb('glassClear', x0, 0.02, z0, x1, 2.0, z1);
  S.bb(o.frame ?? 'black', x0, 1.98, z0, x1, 2.0, z1);
}

// wall: plan pixel of the wall face the mixer sits on, side: which way the room is from it
export function rainShower(S, x, z, o = {}) {
  S.cyl([x, 2.0, z], 0.15, 0.015, o.m ?? 'chrome', { seg: 28 });
  S.rod([x, 2.0, z], [x, 2.655, z], 0.012, o.m ?? 'chrome'); // from the ceiling
  const f = mx(o.wall), s = o.side ?? 1, [a, b] = s > 0 ? [f, f + 0.065] : [f - 0.065, f];
  S.bb(o.m ?? 'chrome', a, 1.0, z - 0.04, b, 1.2, z + 0.04);
}

export function bathtub(S, o = {}) {
  const l = o.l ?? 1.6, w = o.w ?? 0.78, m = o.m ?? 'ceramic', r = w / 2, sx = l / w;
  S.lathe([0, 0, 0], [[0, 0], [r * 0.72, 0], [r * 0.86, 0.1], [r * 0.98, 0.5], [r, 0.57], [r * 0.985, 0.585], [r * 0.93, 0.575], [r * 0.88, 0.48], [r * 0.72, 0.16], [0, 0.14]], m, { seg: 64, sc: [sx, 1, 1] });
  S.cyl([0, 0.44, 0], r * 0.855, 0.004, 'water', { seg: 64, sc: [sx, 1, 1] });
  S.addCollider({ k: 'box', p: S.wp([0, 0.3, 0]), s: [l, 0.6, w], q: S.f.q }, true);
  S.cyl([l / 2 + 0.1, 0.5, 0], 0.014, 1.0, o.tap ?? 'chrome', { seg: 14 });
  S.rod([l / 2 + 0.1, 0.98, 0], [l / 2 - 0.08, 0.98, 0], 0.012, o.tap ?? 'chrome', { seg: 12 });
}

export function towelRail(S, o = {}) {
  for (const y of [0.9, 1.1, 1.3]) {
    S.rod([-0.25, y, 0.06], [0.25, y, 0.06], 0.01, o.m ?? 'chrome');
    for (const x of [-0.235, 0.235]) S.rod([x, y, 0], [x, y, 0.06], 0.007, o.m ?? 'chrome', { seg: 10 });
  }
  S.bb(o.towel ?? 'towel', -0.22, 0.75, 0.05, 0.22, 1.12, 0.08, { bev: 0.01 });
}

// ---------- utility ----------

export function washerStack(S, o = {}) {
  for (const [y0, y1] of [[0, 0.85], [0.86, 1.71]]) {
    S.bb(o.m ?? 'white', -0.3, y0, 0, 0.3, y1, 0.6, { bev: 0.01, col: true });
    S.cyl([0, (y0 + y1) / 2 - 0.05, 0.6], 0.2, 0.02, 'glassDark', { rot: [Math.PI / 2, 0, 0], seg: 32 });
    S.tor([0, (y0 + y1) / 2 - 0.05, 0.61], 0.2, 0.018, 'chrome', { rot: [0, 0, 0] });
  }
}

export function shoeCabinet(S, o = {}) {
  const w = o.w ?? 1.2, h = o.h ?? 1.0, d = o.d ?? 0.38, m = o.m ?? 'wood';
  S.bb(m, -w / 2, o.float ? 0.2 : 0, 0, w / 2, h, d, { col: true });
  const n = Math.round(w / 0.4);
  for (let i = 0; i < n; i++) {
    const x0 = -w / 2 + (w * i) / n + 0.004, x1 = -w / 2 + (w * (i + 1)) / n - 0.004;
    if (o.fluted) flutes(S, o.front ?? m, x0, (o.float ? 0.21 : 0.01), d, x1, h - 0.01, 0.03, 0.012);
    else if (o.cane) { S.bb(o.front ?? m, x0, (o.float ? 0.21 : 0.01), d, x1, h - 0.01, d + 0.01); S.bb(o.cane, x0 + 0.04, (o.float ? 0.25 : 0.05), d + 0.01, x1 - 0.04, h - 0.05, d + 0.013); }
    else S.bb(o.front ?? m, x0, (o.float ? 0.21 : 0.01), d, x1, h - 0.01, d + 0.015);
  }
  if (o.top) S.bb(o.top, -w / 2 - 0.01, h, -0.005, w / 2 + 0.01, h + 0.02, d + 0.02);
  if (o.led && o.float) S.light('rect', [0, 0.18, d / 2], { w: w - 0.1, h: d - 0.1, rot: [-Math.PI / 2, 0, 0], c: '#ffcf8a', i: 3, night: true });
}

// ---------- the people who live here ----------

// Cat tree with a sisal post, two platforms and a hammock bed.
export function catTree(S, o = {}) {
  const m = o.m ?? 'wood', sis = o.sisal ?? 'sisal', pad = o.pad ?? 'fabric3', h = o.h ?? 1.6;
  S.bb(m, -0.3, 0, -0.25, 0.3, 0.04, 0.25, { col: true });
  S.cyl([-0.12, h / 2, 0], 0.05, h, sis, { seg: 14 });
  S.cyl([0.16, h * 0.32, 0.06], 0.045, h * 0.62, sis, { seg: 14 });
  S.cyl([-0.05, h * 0.4, 0.05], 0.24, 0.03, m, { seg: 28 });
  S.cyl([-0.05, h * 0.425, 0.05], 0.22, 0.02, pad, { seg: 28 });
  S.cyl([0.12, h * 0.65, -0.05], 0.2, 0.03, m, { seg: 28 });
  S.cyl([-0.12, h + 0.02, 0], 0.26, 0.04, m, { seg: 28 });
  S.cyl([-0.12, h + 0.06, 0], 0.24, 0.07, pad, { seg: 28, rb: 0.2 });
  if (o.cat) cat(S, -0.12, h + 0.08, 0, o.cat, 0.6);
}

// Cats, asleep more often than not.
export function cat(S, x, y, z, m, ry = 0, o = {}) {
  S.at(x, y, z, ry, () => S.push({ k: 'cat', p: [0, 0, 0], s: [0.42, 0.2, 0.36], m, pose: o.pose ?? 'curl' }, {}));
}

export function catShelf(S, w, y, m, pad) {
  S.bb(m, -w / 2, y, 0, w / 2, y + 0.035, 0.3);
  if (pad) S.bb(pad, -w / 2 + 0.02, y + 0.035, 0.02, w / 2 - 0.02, y + 0.05, 0.28);
}

export function litterBox(S, o = {}) {
  S.bb(o.m ?? 'white', -0.3, 0, 0, 0.3, 0.45, 0.45, { bev: 0.05, col: true });
  S.cyl([0, 0.2, 0.45], 0.1, 0.01, 'black', { rot: [Math.PI / 2, 0, 0], seg: 20 });
}

// Prayer corner: folded sejadah on a low bench, a rolled spare, and a
// small qibla marker on the wall.
export function prayerCorner(S, o = {}) {
  const mat = o.mat ?? 'sejadah', m = o.m ?? 'wood';
  S.bb(mat, -0.35, 0.002, 0.1, 0.35, 0.014, 1.25);
  S.bb(o.trim ?? 'brass', -0.33, 0.014, 0.12, 0.33, 0.016, 0.18);
  S.bb(m, -0.45, 0, 0, 0.45, 0.42, 0.32);
  S.bb(o.front ?? m, -0.44, 0.01, 0.32, 0.44, 0.41, 0.33);
  S.cyl([0.25, 0.47, 0.16], 0.05, 0.4, o.roll ?? mat, { rot: [0, 0, Math.PI / 2] });
  S.bb('paper', -0.2, 0.42, 0.08, 0.05, 0.47, 0.26);
  S.cyl([0, 1.75, 0.01], 0.07, 0.015, o.trim ?? 'brass', { rot: [Math.PI / 2, 0, 0], seg: 24 });
}

// Wall strip of LED light (emissive) at height y from x0 to x1, z just off the wall.
export function ledStrip(S, x0, x1, y, m = 'led', z = 0.01) {
  S.bb(m, x0, y - 0.006, z, x1, y + 0.006, z + 0.012);
}

// Recessed ceiling cove: an emissive strip just under the ceiling edge.
export function cove(S, x0, z0, x1, z1, m = 'led', drop = 0.12) {
  const y = 2.65 - drop;
  S.bb('white', x0, y - 0.03, z0, x1, y, z1);
  S.bb(m, x0 + 0.03, y + 0.005, z0 + 0.03, x1 - 0.03, y + 0.012, z1 - 0.03);
}

// Scatter cushion with pinched corners, leaning back.
export function throwPillow(S, x, y, z, m, o = {}) {
  const w = o.w ?? 0.45;
  S.box([x, y, z], [w, w * (o.ar ?? 1), 0.17], m, { soft: 0.06, pinch: true, rot: [o.lean ?? -0.3, o.ry ?? 0, o.rz ?? 0] });
}

// Woven tub chair for the Palm Court.
export function wickerChair(S, o = {}) {
  const leg = o.leg ?? 'wood';
  for (const [x, z] of [[-0.24, 0.16], [0.24, 0.16], [-0.24, 0.62], [0.24, 0.62]]) S.cyl([x, 0.1, z], 0.018, 0.2, leg, { rb: 0.012, seg: 10 });
  S.cyl([0, 0.27, 0.4], 0.35, 0.16, 'rattan', { seg: 40, col: true });
  S.arc([0, 0.52, 0.4], 0.37, 0.5, 0.035, Math.PI, 1.9, 'rattan');
  S.tor([0, 0.77, 0.4], 0.37, 0.022, leg, { rot: [Math.PI / 2, 0, 0], arc: [Math.PI, 1.9] });
  S.cyl([0, 0.4, 0.42], 0.32, 0.12, o.cush ?? 'linen', { seg: 40, soft: 0.03 });
  if (o.pillow) throwPillow(S, 0, 0.6, 0.24, o.pillow, { w: 0.38 });
}

// Small potted plants for shelves and tables.
export function smallPlant(S, x, y, z, o = {}) {
  S.asset(o.src ?? 'potted_plant_04', [x, y, z], { h: o.h ?? 0.22, spin: o.spin ?? 0 });
}

export function vase(S, x, y, z, o = {}) {
  const n = o.n ?? 1;
  S.asset(`ceramic_vase_0${n}`, [x, y, z], { h: o.h ?? 0.26, spin: o.spin ?? 0, tint: o.m });
  if (o.branches) sprig(S, x, y + (o.h ?? 0.26) * 0.8, z, { h: (o.h ?? 0.26) * 1.5, seed: n, back: o.back });
}

// A few eucalyptus stems: thin curved twigs with round leaves.
export function sprig(S, x, y, z, o = {}) {
  const R = rng(o.seed ?? 5), h = o.h ?? 0.4, stems = o.stems ?? 6, D = o.back;
  // back: how far away the wall behind is; stems bend forward before they reach it
  const free = (p) => (!D || p[2] > -D * 0.4 ? p : [p[0], p[1], -D + D * 0.6 * Math.exp((p[2] + D * 0.4) / (D * 0.6))]);
  S.at(x, y, z, 0, () => {
    for (let i = 0; i < stems; i++) {
      const a = (i / stems) * Math.PI * 2 + R() * 0.8, H = h * (0.72 + R() * 0.38), out = H * (0.32 + R() * 0.3);
      const at = (t) => { const r = out * t ** 1.6; return [Math.cos(a) * r, H * (t - 0.12 * t * t), Math.sin(a) * r]; };
      for (let k = 0; k < 5; k++) S.rod(free(at(k / 5)), free(at((k + 1) / 5)), 0.0022 - k * 0.0002, o.twig ?? 'twig', { seg: 6 });
      for (let k = 0; k < 11; k++) {
        const t = 0.26 + k * 0.072, p = at(t), b = a + (k % 2 ? 1 : -1) * (1.1 + R() * 0.7), up = 0.15 + R() * 0.5, l = 0.036 * (1.15 - t * 0.55), w = l * 0.42;
        const d = [Math.cos(b) * Math.cos(up), Math.sin(up), Math.sin(b) * Math.cos(up)], s = [-Math.sin(b), 0, Math.cos(b)];
        const pts = [];
        for (const [u, g, dip] of [[0, 0.05, 0], [0.3, 0.85, 0.05], [0.65, 1, 0.08], [0.92, 0.6, 0.02], [1.04, 0.05, -0.04]])
          for (const q of [-1, 0, 1]) pts.push(free([0, 1, 2].map((c) => p[c] + d[c] * l * u + s[c] * w * g * q + (c === 1 ? l * (dip * Math.abs(q) - 0.05) : 0))));
        S.grid([0, 0, 0], pts, 3, o.leaf ?? 'leaf');
      }
    }
  });
}

// Brick-built models, drawn as voxels with studs wherever the top is open.
const LEGO = {
  lighthouse: [['bbbbb', 'bbbbb', 'bbbbb', 'bbbbb', 'bbbbb'], ['.....', '.www.', '.www.', '.www.', '.....'], ['.....', '.rrr.', '.rrr.', '.rrr.', '.....'], ['.....', '.www.', '.www.', '.www.', '.....'], ['.....', '.rrr.', '.rrr.', '.rrr.', '.....'], ['.....', '.www.', '.www.', '.www.', '.....'], ['.....', '..y..', '.yyy.', '..y..', '.....'], ['.....', '.....', '..r..', '.....', '.....']],
  boat: [['..bbbb..', '.bbbbbb.', '..bbbb..'], ['.wwwwww.', 'wwwwwwww', '.wwwwww.'], ['........', '...n....', '........'], ['........', '...nrr..', '........'], ['........', '...nrr..', '........'], ['........', '...nr...', '........'], ['........', '...n....', '........']],
  house: [['gggggg', 'gggggg', 'gggggg', 'gggggg'], ['.wwww.', '.w..w.', '.w..w.', '.wwww.'], ['.wwww.', '.w..w.', '.w..w.', '.wwww.'], ['rrrrrr', 'rrrrrr', 'rrrrrr', 'rrrrrr'], ['......', 'rrrrrr', 'rrrrrr', '......'], ['......', '....n.', '......', '......']],
  rocket: [['k...k', '.....', '..k..', '.....', 'k...k'], ['w...w', '.www.', '.www.', '.www.', 'w...w'], ['.....', '.www.', '.www.', '.www.', '.....'], ['.....', '.rrr.', '.rrr.', '.rrr.', '.....'], ['.....', '.www.', '.www.', '.www.', '.....'], ['.....', '.www.', '.www.', '.www.', '.....'], ['.....', '..r..', '.rrr.', '..r..', '.....'], ['.....', '.....', '..r..', '.....', '.....']],
};
export function lego(S, x, y, z, kind, o = {}) {
  const u = o.u ?? 0.016, hh = u * 1.2, L = LEGO[kind];
  const cols = { b: 'legoBlue', w: 'legoWhite', r: 'legoRed', y: 'legoYellow', g: 'legoGreen', n: 'legoBrown', k: 'legoBlack' };
  const D = L[0].length, W = L[0][0].length;
  S.at(x, y, z, o.ry ?? 0.3, () => L.forEach((layer, j) => layer.forEach((row, k) => [...row].forEach((c, i) => {
    if (c === '.') return;
    const px = (i - (W - 1) / 2) * u, pz = (k - (D - 1) / 2) * u;
    S.box([px, (j + 0.5) * hh, pz], [u * 0.985, hh * 0.985, u * 0.985], cols[c]);
    if ((L[j + 1]?.[k]?.[i] ?? '.') === '.') S.cyl([px, (j + 1) * hh + u * 0.1, pz], u * 0.31, u * 0.2, cols[c], { seg: 10 });
  }))));
}

// Shallow turned bowl, with or without limes in it.
export function bowl(S, x, y, z, o = {}) {
  const r = o.r ?? 0.14;
  S.lathe([x, y, z], [[0, 0.004], [r * 0.4, 0], [r * 0.5, 0.01], [r * 0.86, 0.045], [r, 0.085], [r - 0.006, 0.086], [r * 0.82, 0.05], [r * 0.45, 0.018], [0, 0.014]], o.m ?? 'ceramic', { seg: 40 });
  if (o.fruit) for (const [dx, dz, h] of [[-0.35, 0.1, 0.02], [0.3, 0.3, 0.02], [0.12, -0.38, 0.02], [0.02, 0.02, 0.055]]) S.asset('food_lime_01', [x + dx * r, y + h, z + dz * r], { h: 0.06, spin: dx * 9 });
}

// Pickleball paddle hung on a wall, facing +z.
export function paddle(S, x, y, z, m) {
  S.at(x, y, z, 0, () => {
    const p = [], w = 0.1, h0 = -0.05, h1 = 0.2, r = 0.05;
    for (const [cx, cy, a0] of [[w - r, h1 - r, 0], [-w + r, h1 - r, 90], [-w + r, h0 + r, 180], [w - r, h0 + r, 270]])
      for (let i = 0; i <= 6; i++) { const a = ((a0 + i * 15) * Math.PI) / 180; p.push([cx + Math.cos(a) * r, -(cy + Math.sin(a) * r)]); }
    S.ext([0, 0, 0], p, 0.013, m, { rot: [Math.PI / 2, 0, 0] });
    S.box([0, -0.105, 0.0065], [0.032, 0.13, 0.024], 'black', { soft: 0.01 });
  });
}

// Woven egg chair on a pole from the ceiling, open towards +z.
export function eggChair(S, o = {}) {
  const R = 0.5, y = 0.98, open = 1.08, m = o.m ?? 'rattan', top = o.top ?? 2.65;
  S.rod([0, top, 0], [0, y + R * 1.13, 0], 0.012, o.pole ?? 'brass', { seg: 12 });
  S.cyl([0, top - 0.015, 0], 0.07, 0.03, o.pole ?? 'brass', { seg: 24 });
  for (const [r, flip] of [[R, true], [R - 0.022, false]]) {
    const pts = [], nu = 41, nv = 17;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const t = open + ((Math.PI - open) * j) / (nv - 1), a = (i / (nu - 1)) * Math.PI * 2;
      pts.push([r * Math.sin(t) * Math.cos(a), y + r * 1.13 * Math.sin(t) * Math.sin(a), r * Math.cos(t)]);
    }
    const uv = pts.map((_, k) => [((k % nu) / (nu - 1)) * 12, (Math.floor(k / nu) / (nv - 1)) * 5]);
    S.grid([0, 0, 0], pts, nu, m, { flip, uv });
  }
  S.tor([0, y, (R - 0.011) * Math.cos(open)], (R - 0.011) * Math.sin(open), 0.02, o.rim ?? 'wood', { sc: [1, 1.13, 1] });
  S.box([0, y - 0.33, 0.02], [0.66, 0.17, 0.6], o.cush ?? 'fabric', { soft: 0.07, seam: true });
  S.box([0, y - 0.02, -0.24], [0.6, 0.46, 0.16], o.cush ?? 'fabric', { soft: 0.07, pinch: true, rot: [-0.25, 0, 0] });
  if (o.pillow) S.box([0.08, y - 0.1, -0.02], [0.36, 0.34, 0.13], o.pillow, { soft: 0.05, pinch: true, rot: [-0.35, 0.2, 0.08] });
}

// Racing seat with its wheel, facing +z.
export function raceSeat(S, o = {}) {
  const c = o.m ?? 'pillow', f = o.frame ?? 'black';
  for (const sx of [-1, 1]) {
    S.bb(f, sx * 0.27 - 0.025, 0.02, -0.35, sx * 0.27 + 0.025, 0.07, 0.95, { soft: 0.008 });
    S.rod([sx * 0.27, 0.05, 0.62], [sx * 0.135, 0.69, 0.68], 0.022, f, { seg: 14 });
    S.box([sx * 0.235, 0.36, 0.02], [0.1, 0.19, 0.5], c, { soft: 0.045, rot: [0, 0, sx * -0.18] });
    S.box([sx * 0.22, 0.78, -0.24], [0.1, 0.56, 0.2], c, { soft: 0.045, rot: [-0.3, sx * -0.35, 0] });
  }
  for (const z of [-0.3, 0.9]) S.bb(f, -0.3, 0.02, z - 0.025, 0.3, 0.07, z + 0.025, { soft: 0.008 });
  S.bb(f, -0.25, 0.07, -0.22, 0.25, 0.26, 0.22, { soft: 0.02, col: true });
  S.box([0, 0.33, 0.04], [0.42, 0.14, 0.5], c, { soft: 0.05, seam: true });
  S.box([0, 0.78, -0.27], [0.42, 0.8, 0.13], c, { soft: 0.055, seam: true, rot: [-0.3, 0, 0] });
  S.box([0, 1.12, -0.36], [0.28, 0.2, 0.12], c, { soft: 0.05, rot: [-0.3, 0, 0] });
  S.box([0, 0.72, 0.7], [0.3, 0.14, 0.2], f, { soft: 0.02 });
  S.rod([0, 0.74, 0.68], [0, 0.79, 0.478], 0.02, f, { seg: 14 });
  S.at(0, 0.79, 0.48, 0, () => {
    S.tor([0, 0, 0], 0.14, 0.016, f, { rot: [-0.35, 0, 0] });
    S.box([0, 0, 0], [0.25, 0.05, 0.014], 'chrome', { soft: 0.004, rot: [-0.35, 0, 0] });
    S.cyl([0, 0, 0.004], 0.042, 0.02, f, { rot: [Math.PI / 2 - 0.35, 0, 0], seg: 24 });
  });
  S.box([0, 0.17, 0.86], [0.36, 0.2, 0.03], 'chrome', { soft: 0.006, rot: [-0.5, 0, 0] });
}

// Round bed; the head is towards -x.
export function roundBed(S, o = {}) {
  const b = o.frame ?? 'fabric2';
  for (let i = 0; i < 13; i++) {
    const a = Math.PI / 2 + (i - 6) * 0.165;
    S.box([-Math.sin(a) * 1.2, 0.68, Math.cos(a) * 1.2], [0.205, 1.2, 0.13], b, { soft: 0.045, rot: [0, Math.PI - a, 0] });
  }
  S.cyl([0, 0.03, 0], 0.98, 0.06, 'black', { seg: 64 });
  S.cyl([0, 0.2, 0], 1.12, 0.28, b, { seg: 72, soft: 0.035, col: true });
  S.cyl([0, 0.42, 0], 1.03, 0.22, 'linen', { seg: 72, soft: 0.05 });
  S.cyl([0.07, 0.47, 0], 1.05, 0.2, o.duvet ?? 'duvet', { seg: 72, soft: 0.07 });
  S.at(0, 0, 0, Math.PI / 2, () => { // local z now points down the bed
    for (const x of [-0.37, 0.37]) {
      S.box([x, 0.75, -0.86], [0.66, 0.44, 0.17], o.pillow2 ?? 'linen', { soft: 0.06, pinch: true, rot: [-0.42, 0, 0] });
      S.box([x, 0.69, -0.66], [0.62, 0.4, 0.16], 'linen', { soft: 0.06, pinch: true, rot: [-0.75, 0, 0] });
    }
    S.box([0, 0.73, -0.45], [0.5, 0.3, 0.14], o.cushion ?? 'pillow', { soft: 0.05, pinch: true, rot: [-0.6, 0, 0] });
  });
}
