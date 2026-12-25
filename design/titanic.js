// LEGO Icons 10294 Titanic: 1.35 m long, 16 cm wide, 44 cm tall.
// Modelled along local x with the bow at +x and the keel resting on the
// display stands; real-ship proportions scaled 1:200.
import { rng } from './kit.js';

// Half-breadth of the deck along the length.
const HALF = [
  [-0.675, 0], [-0.672, 0.026], [-0.664, 0.042], [-0.648, 0.055], [-0.62, 0.064], [-0.57, 0.069], [-0.5, 0.07],
  [0.3, 0.07], [0.4, 0.067], [0.48, 0.058], [0.55, 0.045], [0.61, 0.03], [0.65, 0.016], [0.675, 0],
];
const breadth = (x) => {
  for (let i = 1; i < HALF.length; i++) if (x <= HALF[i][0]) {
    const [a, b] = HALF[i - 1], [c, d] = HALF[i];
    return b + ((d - b) * (x - a)) / (c - a);
  }
  return 0;
};

function outline(scaleZ = 1, x0 = -1, x1 = 1) {
  const prof = HALF.filter(([x]) => x > x0 + 1e-6 && x < x1 - 1e-6).map(([x, b]) => [x, b * scaleZ]);
  if (x0 > -0.675) prof.unshift([x0, breadth(x0) * scaleZ]); else prof.unshift([-0.675, 0]);
  if (x1 < 0.675) prof.push([x1, breadth(x1) * scaleZ]); else prof.push([0.675, 0]);
  const back = prof.filter(([, b]) => b > 1e-6).reverse().map(([x, b]) => [x, -b]);
  return prof.concat(back);
}

export function titanicMats(S) {
  S.mat('t_red', { c: '#8a231a', r: 0.32 });
  S.mat('t_black', { c: '#17181a', r: 0.28 });
  S.mat('t_ports', { c: '#17181a', r: 0.28, tex: { k: 'portholes' }, emap: true, e: '#ffcf8a', ei: 0, ein: 0.9 });
  S.mat('t_white', { c: '#f4f2ec', r: 0.3 });
  S.mat('t_windows', { c: '#f4f2ec', r: 0.3, tex: { k: 'superwindows' } });
  S.mat('t_deck', { c: '#cda873', r: 0.45 });
  S.mat('t_buff', { c: '#d8923a', r: 0.3 });
  S.mat('t_gold', { c: '#e0b44a', r: 0.3, m: 0.5 });
  S.mat('t_mast', { c: '#a97a3f', r: 0.4 });
  S.mat('t_wire', { c: '#3a3630', r: 0.6 });
  S.mat('t_bronze', { c: '#b98a45', r: 0.28, m: 0.85 });
  S.mat('t_dark', { c: '#20262a', r: 0.25 });
  S.mat('t_glassy', { c: '#5d7f8c', r: 0.12 });
  S.mat('t_flag', { c: '#a31f22', r: 0.7 });
  S.mat('t_stand', { c: '#111214', r: 0.25 });
  S.mat('t_plate', { c: '#111214', r: 0.3, tex: { k: 'text', text: 'TITANIC', sub: 'R.M.S. · 1912 · LEGO 10294', fg: '#d9b472', bg: '#0d0d0f' } });
}

// The hull is lofted: each station along x is a rounded section from the keel
// up to y = top. from/to pick the band of heights to skin.
const TOP = 0.107;
function section(x, y) {
  const end = Math.min(1, Math.abs(x) / 0.675);
  const keel = x < -0.56 ? 0.07 * ((-0.56 - x) / 0.115) ** 1.5 : 0; // the counter stern lifts clear of the rudder
  const t = Math.max(0, Math.min(1, (y - keel) / (TOP - keel)));
  const bilge = 0.3 + 0.62 * end ** 5, n = 3.1 - 1.5 * end ** 4;
  const u = 1 - Math.min(1, t / bilge);
  const fine = 1 - 0.38 * end ** 7 * (1 - t); // slimmer at the waterline towards the ends
  return [Math.max(y, keel), breadth(x) * fine * Math.max(0, 1 - u ** n) ** (1 / n)];
}
const STATIONS = [...Array(47)].map((_, i) => { const a = -1 + (2 * i) / 46; return 0.675 * Math.sign(a) * Math.abs(a) ** 0.8; });

function skin(S, m, y0, y1, rows, { x0 = -0.675, x1 = 0.675, off = 0, both = false, uv = null } = {}) {
  const xs = [x0, ...STATIONS.filter((x) => x > x0 + 0.004 && x < x1 - 0.004), x1];
  const side = (sg) => {
    const pts = [], uvs = [];
    for (let r = 0; r <= rows; r++) for (const x of xs) {
      const y = y0 + ((y1 - y0) * r) / rows, [yy, z] = section(x, y);
      pts.push([x, yy, sg * (z + off)]);
      if (uv) uvs.push([(sg > 0 ? x - x0 : x1 - x) / (x1 - x0), r / rows]);
    }
    S.grid([0, 0, 0], pts, xs.length, m, { flip: sg < 0, uv: uv ? uvs : null });
  };
  if (both) { side(1); side(-1); return; }
  // port deck edge, round the keel, up to the other side in one piece
  const pts = [];
  for (let r = -rows; r <= rows; r++) for (const x of xs) {
    const [y, z] = section(x, y0 + ((y1 - y0) * Math.abs(r)) / rows);
    pts.push([x, y, r < 0 ? -z : z]);
  }
  S.grid([0, 0, 0], pts, xs.length, m, {});
}

const stud = (S, x, y, z, m) => S.cyl([x, y + 0.0009, z], 0.0024, 0.0018, m, { seg: 10 });

export function titanic(S, o = {}) {
  const lift = 0.055;
  // display stands and nameplate (the set's own stand)
  for (const x of [-0.33, 0.33]) {
    S.bb('t_stand', x - 0.05, 0, -0.07, x + 0.05, 0.012, 0.07);
    S.bb('t_stand', x - 0.012, 0.012, -0.03, x + 0.012, lift + 0.004, 0.03);
    S.bb('t_stand', x - 0.04, lift - 0.006, -0.036, x + 0.04, lift + 0.003, 0.036);
  }
  if (o.plate !== false) {
    S.bb('t_stand', -0.11, 0, 0.09, 0.11, 0.02, 0.15);
    S.box([0, 0.03, 0.125], [0.2, 0.05, 0.004], 't_plate', { rot: [-0.9, 0, 0] });
  }
  S.at(0, lift, 0, 0, () => {
    // red below the waterline, black above, one gold line at the deck edge
    skin(S, 't_red', 0, 0.05, 10);
    skin(S, 't_black', 0.05, 0.1035, 6, { both: true });
    skin(S, 't_gold', 0.1035, 0.1058, 1, { both: true, off: 0.0006 });
    skin(S, 't_black', 0.1058, 0.107, 1, { both: true });
    skin(S, 't_ports', 0.0635, 0.0995, 2, { both: true, off: 0.0007, x0: -0.6, x1: 0.56, uv: true });
    S.ext([0, 0.104, 0], outline(0.985), 0.0032, 't_deck');
    // rudder and three bronze propellers
    S.bb('t_red', -0.648, 0.006, -0.0025, -0.612, 0.066, 0.0025, { bev: 0.002 });
    S.bb('t_red', -0.622, 0.004, -0.003, -0.52, 0.012, 0.003);
    for (const [x, z, y] of [[-0.603, 0, 0.026], [-0.575, 0.034, 0.028], [-0.575, -0.034, 0.028]]) S.at(x, y, z, 0, () => {
      S.sph([0, 0, 0], 0.005, 't_bronze', { sc: [1.6, 1, 1] });
      const n = z ? 3 : 4;
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.4; S.sph([0, Math.cos(a) * 0.011, Math.sin(a) * 0.011], 0.0105, 't_bronze', { sc: [0.16, 1, 0.55], rot: [a, 0, 0] }); }
      if (z) S.rod([0.004, 0, 0], [0.06, 0.004, -Math.sign(z) * 0.004], 0.0035, 't_red', { seg: 10 });
    });

    // raised forecastle and poop, with bulwarks
    S.ext([0, 0.107, 0], outline(1, 0.4, 0.675), 0.015, 't_black');
    S.ext([0, 0.122, 0], outline(0.95, 0.4, 0.667), 0.0022, 't_deck');
    S.ext([0, 0.107, 0], outline(1, -0.675, -0.5), 0.015, 't_black');
    S.ext([0, 0.122, 0], outline(0.95, -0.668, -0.5), 0.0022, 't_deck');

    // superstructure: each storey a little shorter than the last, with a thin deck between
    const storey = (x0, x1, y0, y1, z) => {
      S.bb('t_windows', x0, y0, -z, x1, y1 - 0.0022, z);
      S.bb('t_white', x0 - 0.004, y1 - 0.0022, -z - 0.0028, x1 + 0.004, y1, z + 0.0028);
    };
    storey(-0.44, 0.362, 0.107, 0.1225, 0.0665);
    storey(-0.415, 0.348, 0.1225, 0.138, 0.0655);
    storey(-0.4, 0.335, 0.138, 0.1535, 0.0632);
    S.bb('t_deck', -0.402, 0.1535, -0.0652, 0.337, 0.1546, 0.0652);
    for (const x of [0.3655, -0.4445]) for (let i = 0; i < 7; i++) S.bb('t_dark', x - 0.0006, 0.1115, -0.05 + i * 0.0155, x + 0.0006, 0.118, -0.043 + i * 0.0155);
    // bridge with its wheelhouse and wing cabs
    storey(0.255, 0.325, 0.1546, 0.17, 0.04);
    S.bb('t_white', 0.306, 0.1546, -0.066, 0.322, 0.163, 0.066);
    for (const sz of [-1, 1]) { S.bb('t_white', 0.303, 0.1546, sz * 0.066 - 0.0075, 0.325, 0.172, sz * 0.066 + 0.0075, { bev: 0.001 }); S.bb('t_glassy', 0.3252, 0.1645, sz * 0.066 - 0.0055, 0.3256, 0.1695, sz * 0.066 + 0.0055); }
    S.bb('t_glassy', 0.3288, 0.1605, -0.03, 0.3292, 0.1665, 0.03);
    S.bb('t_white', 0.282, 0.17, -0.02, 0.312, 0.179, 0.02);
    S.bb('t_glassy', 0.312, 0.1725, -0.016, 0.3124, 0.177, 0.016);
    // deckhouses between the funnels, the grand staircase dome, and skylights
    storey(0.115, 0.252, 0.1546, 0.167, 0.032);
    storey(-0.05, 0.11, 0.1546, 0.1655, 0.03);
    storey(-0.21, -0.055, 0.1546, 0.1655, 0.03);
    storey(-0.352, -0.216, 0.1546, 0.1655, 0.028);
    S.sph([0.152, 0.167, 0], 0.013, 't_glassy', { sc: [1.25, 0.55, 1] });
    S.bb('t_glassy', -0.02, 0.1655, -0.011, 0.018, 0.169, 0.011, { bev: 0.002 });
    S.bb('t_glassy', -0.305, 0.1655, -0.01, -0.275, 0.169, 0.01, { bev: 0.002 });
    // aft docking house, well-deck hatches
    storey(-0.492, -0.455, 0.107, 0.1225, 0.045);
    S.bb('t_white', -0.605, 0.1242, -0.022, -0.55, 0.134, 0.022);
    S.bb('t_white', -0.592, 0.134, -0.04, -0.58, 0.1355, 0.04);
    for (const [x, w] of [[0.383, 0.016], [0.462, 0.022], [0.53, 0.014], [-0.535, 0.016]]) S.bb('t_mast', x - w / 2, x > 0.4 || x < -0.5 ? 0.1242 : 0.1072, -w * 0.7, x + w / 2, x > 0.4 || x < -0.5 ? 0.1282 : 0.1112, w * 0.7, { bev: 0.001 });

    // funnels: stacked from round bricks, buff with black tops, raked aft
    const fx = [0.21, 0.062, -0.086, -0.234], rake = 0.1;
    for (const x of fx) S.at(x, 0.1655, 0, 0, () => {
      const ring = (h0, h1, m, g = 0) => { const y = (h0 + h1) / 2; S.cyl([-Math.sin(rake) * y, Math.cos(rake) * y, 0], 0.0192 + g, h1 - h0, m, { seg: 28, sc: [1.22, 1, 0.94], rot: [0, 0, rake] }); };
      ring(-0.002, 0.004, 't_white', 0.002);
      for (let i = 0; i < 8; i++) ring(0.004 + i * 0.0104, 0.004 + (i + 1) * 0.0104 - 0.0007, 't_buff');
      ring(0.004, 0.0868, 't_mast', -0.0006);
      ring(0.0872, 0.1142, 't_black', 0.0001);
      ring(0.0868, 0.0884, 't_black', 0.0011);
      ring(0.1118, 0.1146, 't_black', 0.0011);
      ring(0.1144, 0.1149, 't_dark', -0.003);
      for (const s of [-1, 1]) { const dx = s * 0.0252; S.rod([dx, 0.003, 0], [dx - 0.0111, 0.112, 0], 0.0011, s > 0 ? 't_gold' : 't_wire', { seg: 8 }); }
    });

    // masts, crow's nest, rigging
    const fore = [0.47, 0.1242, 0], foreTop = [0.447, 0.36, 0], main = [-0.472, 0.1225, 0], mainTop = [-0.495, 0.34, 0];
    for (const [a, b] of [[fore, foreTop], [main, mainTop]]) {
      const mid = a.map((v, i) => v + (b[i] - v) * 0.6);
      S.rod(a, mid, 0.0034, 't_mast', { seg: 12 });
      S.rod(mid, b, 0.0021, 't_mast', { seg: 10 });
      S.sph(b, 0.0032, 't_gold');
    }
    S.cyl([0.4625, 0.214, 0], 0.0062, 0.0075, 't_white', { rb: 0.005, seg: 16 });
    S.rod(foreTop, mainTop, 0.0006, 't_wire');
    S.rod([0.449, 0.345, 0.004], [-0.4925, 0.325, 0.004], 0.0005, 't_wire');
    S.rod(foreTop, [0.668, 0.1245, 0], 0.0007, 't_wire');
    S.rod(mainTop, [-0.664, 0.1245, 0], 0.0007, 't_wire');
    for (const sz of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        S.rod([0.4555, 0.275, 0], [0.436 - i * 0.012, 0.1235, sz * (0.055 + i * 0.002)], 0.0005, 't_wire');
        S.rod([-0.487, 0.262, 0], [-0.456 + i * 0.012, 0.124, sz * 0.058], 0.0005, 't_wire');
      }
      for (const x of fx) for (const dx of [-0.045, 0.036]) S.rod([x - 0.01, 0.266, sz * 0.012], [x + dx, 0.156, sz * 0.056], 0.00045, 't_wire');
    }
    // ensign at the stern, the line's pennant at the main mast
    S.rod([-0.66, 0.124, 0], [-0.673, 0.165, 0], 0.0011, 't_white', { seg: 8 });
    S.bb('t_flag', -0.7, 0.148, -0.0004, -0.6715, 0.163, 0.0004);
    S.bb('t_flag', -0.518, 0.327, -0.0004, -0.4955, 0.336, 0.0004);

    // lifeboats hanging in their davits
    for (const sz of [-1, 1]) for (const x of [0.282, 0.236, 0.19, 0.144, -0.196, -0.242, -0.288, -0.334]) {
      const z = sz * 0.0585;
      S.sph([x, 0.1612, z], 0.0195, 't_white', { sc: [1, 0.33, 0.33] });
      S.sph([x, 0.1638, z], 0.0184, 't_deck', { sc: [1, 0.24, 0.3] });
      for (const dx of [-0.0155, 0.0155]) {
        S.rod([x + dx, 0.1546, sz * 0.0635], [x + dx, 0.17, sz * 0.0655], 0.0008, 't_white', { seg: 8 });
        S.rod([x + dx, 0.17, sz * 0.0655], [x + dx, 0.1735, z], 0.0008, 't_white', { seg: 8 });
        S.rod([x + dx, 0.1735, z], [x + dx * 0.8, 0.165, z], 0.0003, 't_wire');
      }
    }
    // cowl ventilators
    for (const [x, z] of [[0.16, 0.022], [0.108, 0.02], [0.012, 0.02], [-0.04, 0.021], [-0.135, 0.021], [-0.185, 0.02], [-0.33, 0.018]]) for (const sz of [-1, 1]) {
      S.cyl([x, 0.172, sz * z], 0.0024, 0.013, 't_white', { seg: 10 });
      S.sph([x + 0.0012, 0.1795, sz * z], 0.0042, 't_white', { sc: [0.8, 1, 1] });
      S.sph([x + 0.0036, 0.1797, sz * z], 0.0027, 't_dark', { sc: [0.5, 1, 1] });
    }
    // deck cranes, bollards, anchors
    for (const [x, y, d] of [[0.425, 0.1242, 1], [0.505, 0.1242, -1], [-0.45, 0.1225, -1], [-0.512, 0.1242, 1]]) for (const sz of [-1, 1]) {
      S.cyl([x, y + 0.006, sz * 0.026], 0.0024, 0.012, 't_white', { seg: 10 });
      S.rod([x, y + 0.011, sz * 0.026], [x + d * 0.026, y + 0.024, sz * 0.026], 0.0012, 't_white', { seg: 8 });
      S.rod([x + d * 0.026, y + 0.024, sz * 0.026], [x + d * 0.026, y + 0.013, sz * 0.026], 0.0003, 't_wire');
    }
    S.rod([0.632, 0.1242, 0], [0.64, 0.146, 0], 0.0014, 't_white', { seg: 8 });
    S.rod([0.64, 0.146, 0], [0.664, 0.137, 0], 0.0011, 't_white', { seg: 8 });
    for (const sz of [-1, 1]) {
      S.sph([0.6, 0.089, sz * (section(0.6, 0.089)[1] + 0.0004)], 0.0058, 't_gold', { sc: [0.55, 1, 0.3] });
      S.bb('t_gold', 0.594, 0.0835, sz * (section(0.6, 0.084)[1] + 0.001) - 0.001, 0.606, 0.0855, sz * (section(0.6, 0.084)[1] + 0.001) + 0.001);
    }
    // fine white rails, and the studs that say LEGO
    for (const sz of [-1, 1]) S.rod([-0.398, 0.1605, sz * 0.0648], [0.3, 0.1605, sz * 0.0648], 0.0004, 't_white');
    for (let x = 0.544; x < 0.64; x += 0.008) for (let z = 0; z < breadth(x) * 0.95 - 0.006; z += 0.008) for (const sz of z ? [-1, 1] : [1]) if (x < 0.618) stud(S, x, 0.1242, sz * z, 't_deck');
    for (let x = -0.64; x < -0.609; x += 0.008) for (let z = 0; z < breadth(x) * 0.95 - 0.005; z += 0.008) for (const sz of z ? [-1, 1] : [1]) stud(S, x, 0.1242, sz * z, 't_deck');
    for (const x of [0.372, 0.396]) for (let z = 0.02; z < 0.06; z += 0.008) for (const sz of [-1, 1]) stud(S, x, 0.1072, sz * z, 't_deck');
  });
}

// Museum vitrine around the ship. Local frame: centred on x, back at z = 0
// unless o.free, in which case it is centred. Base top at y = o.baseH.
export function vitrine(S, o = {}) {
  const L = o.L ?? 1.62, W = o.W ?? 0.42, Hc = o.H ?? 0.6, y0 = o.y0 ?? 0.95;
  const zc = o.free ? 0 : W / 2 + (o.inset ?? 0.04);
  const glass = o.glass ?? 'glassClear', fr = o.frame ?? 'brass';
  S.at(0, y0, zc, 0, () => {
    S.bb(o.deck ?? 'black', -L / 2, 0, -W / 2, L / 2, 0.03, W / 2);
    if (o.sea) S.bb(o.sea, -L / 2 + 0.02, 0.03, -W / 2 + 0.02, L / 2 - 0.02, 0.034, W / 2 - 0.02);
    S.at(0, 0.03, 0, 0, () => titanic(S, { plate: o.plate }));
    // glass box with fine metal edges
    const t = 0.004, e = 0.005;
    S.bb(glass, -L / 2 + e, 0.03, W / 2 - t, L / 2 - e, Hc, W / 2, { col: true });
    S.bb(glass, -L / 2 + e, 0.03, -W / 2, L / 2 - e, Hc, -W / 2 + t);
    S.bb(glass, -L / 2, 0.03, -W / 2 + e, -L / 2 + t, Hc, W / 2 - e);
    S.bb(glass, L / 2 - t, 0.03, -W / 2 + e, L / 2, Hc, W / 2 - e);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) S.bb(fr, sx * L / 2 - e, 0.037, sz * W / 2 - e, sx * L / 2 + e, Hc - 0.006, sz * W / 2 + e);
    for (const y of [0.032, Hc - 0.001]) for (const sz of [-1, 1]) S.bb(fr, -L / 2 - e, y - e, sz * W / 2 - e, L / 2 + e, y + e, sz * W / 2 + e);
    for (const y of [0.032, Hc - 0.001]) for (const sx of [-1, 1]) S.bb(fr, sx * L / 2 - e, y - e, -W / 2 + e, sx * L / 2 + e, y + e, W / 2 - e);
    if (o.lid !== false) {
      S.bb(o.lidMat ?? fr, -L / 2 - 0.01, Hc + 0.004, -W / 2 - 0.01, L / 2 + 0.01, Hc + 0.034, W / 2 + 0.01);
      S.bb('led', -L / 2 + 0.03, Hc - 0.003, -W / 2 + 0.05, L / 2 - 0.03, Hc - 0.001, W / 2 - 0.05);
    }
    S.light('rect', [0, Hc - 0.01, 0], { w: L - 0.1, h: W - 0.1, rot: [-Math.PI / 2, 0, 0], c: '#fff1d6', i: o.li ?? 5 });
  });
}

// Frosted acrylic iceberg sculpture. Seeded so every render matches.
export function iceberg(S, o = {}) {
  const R = rng(o.seed ?? 1912), m = o.m ?? 'ice', s = o.s ?? 1;
  for (let i = 0; i < 9; i++) {
    const h = (0.25 + R() * 0.5) * s, w = (0.12 + R() * 0.18) * s;
    const x = (R() - 0.5) * 0.35 * s, z = (R() - 0.5) * 0.25 * s;
    S.box([x, h / 2, z], [w, h, w * (0.7 + R() * 0.5)], m, { rot: [(R() - 0.5) * 0.3, R() * Math.PI, (R() - 0.5) * 0.3] });
  }
  S.box([0, 0.55 * s, 0], [0.14 * s, 0.35 * s, 0.12 * s], m, { rot: [0.2, 0.7, -0.15] });
}
