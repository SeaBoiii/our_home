// Design 6: Harbour Riad. Mid-century walnut meets a Moroccan courtyard house,
// told with their own things: the ship berthed in a horseshoe arch, three star
// lanterns hung as the Summer Triangle, a majlis with its niche towards the
// qibla, and arches the cats can walk through. No walls move: every arch is
// plaster on a timber frame, built inside the openings that are already there.
import { Spec, mx, mz } from './core.js';
import { baseWalls, baseFloors, buildShell } from './plan.js';
import * as K from './kit.js';
import * as M from './riad.js';
import { titanicMats, vitrine } from './titanic.js';
import { mats, art, labels } from './common.js';
import { tileRoom } from './d1.js';
import { armMonitor, roundRect } from './d5.js';

const { FACE } = K, PI = Math.PI;
const A = (S, px, py, ry, fn, y = 0) => S.atPx(px, py, ry, fn, y);
const QIBLA = FACE.E - 0.4; // ~293 degrees, assuming the plan's top is north

// A coat of plaster on the walls of one room only: thin panels with gaps for its
// doors and windows. gaps: [side, from px, to px, bottom m, top m].
function dress(S, [x0, y0, x1, y1], m, gaps = [], t = 0.008) {
  for (const side of 'NSEW') {
    const flat = side === 'N' || side === 'S', line = { N: y0, S: y1, W: x0, E: x1 }[side], s = side === 'N' || side === 'W' ? t : -t;
    const put = (p, q, l, h) => {
      if (q - p < 1 || h - l < 0.01) return;
      if (flat) S.bb(m, mx(p), l, mz(line), mx(q), h, mz(line) + s); else S.bb(m, mx(line), l, mz(p), mx(line) + s, h, mz(q));
    };
    let cur = flat ? x0 : y0;
    for (const [, p, q, l, h] of gaps.filter((g) => g[0] === side).sort((u, v) => u[1] - v[1])) { put(cur, p, 0, 2.65); put(p, q, 0, l); put(p, q, h, 2.65); cur = q; }
    put(cur, flat ? x1 : y1, 0, 2.65);
  }
}

export function build() {
  const S = new Spec({ design: 'd6' });
  const walnut = '#56301f';
  mats(S, {
    wall: { c: '#eee2cd', r: 0.94, tex: { k: 'limewash', seed: 61 }, ts: 4 },
    ceil: { c: '#f1e8d8', r: 0.95 },
    shelter: { c: '#eee2cd', r: 0.94 },
    frame: { c: '#33241c', r: 0.45, m: 0.3 },
    door: { c: walnut, r: 0.45, tex: { k: 'grain', vertical: true }, ts: 1.0 },
    doorFrame: { c: walnut, r: 0.45, tex: { k: 'grain', vertical: true }, ts: 1.0 },
    mainDoor: { c: walnut, r: 0.45, tex: { k: 'grain', vertical: true }, ts: 1.2 },
    handle: { c: '#b8873f', r: 0.3, m: 1 },
    brass: { c: '#b8873f', r: 0.3, m: 1 },
    wood: { c: walnut, r: 0.45, tex: 'grain', ts: 1.0 },
    wood2: { c: '#3d2015', r: 0.45, tex: 'grain', ts: 1.0 },
    fabric: { c: '#e4d5ba', r: 0.97, tex: 'boucle', ts: 0.35 },
    fabric2: { c: '#7e5d40', r: 0.97, tex: 'boucle', ts: 0.3 },
    fabric3: { c: '#96603a', r: 0.95, tex: 'fabric', ts: 0.3 },
    pillow: { c: '#6d6a38', r: 0.95, tex: 'fabric', ts: 0.3 },
    pillow2: { c: '#e4d5ba', r: 0.97, tex: 'boucle', ts: 0.3 },
    linen: { c: '#f3e9d8', r: 0.95, tex: 'fabric', ts: 0.4 },
    duvet: { c: '#eaddc6', r: 0.95, tex: { k: 'stripes', n: 5, line: 5, cols: ['#eaddc6', '#4a3226'] }, ts: 0.42 },
    cab: { c: walnut, r: 0.42, tex: { k: 'grain', vertical: true }, ts: 1.0 },
    stone: { c: '#eadcc4', r: 0.3, tex: { k: 'marble', vein: 'rgba(150,115,80,0.35)', veins: 6 }, ts: 1.6 },
    shade: { c: '#e7cb98', r: 0.9, e: '#ffc478', ei: 0.05, ein: 0.7, ds: true },
    pot: { c: '#9c5636', r: 0.85 },
    leaf: { c: '#4d5f33', r: 0.55, ds: true },
    ceramic: { c: '#efe6d6', r: 0.25 },
    book1: { c: '#14505c', r: 0.8 },
    book2: { c: '#c48d3e', r: 0.7 },
    book3: { c: '#e4d5ba', r: 0.8 },
    book4: { c: '#6d6a38', r: 0.8 },
    book5: { c: '#96432a', r: 0.8 },
    sejadah: { c: '#14505c', r: 0.9, tex: { k: 'songket', bg: '#14505c', fg: '#dcbf92' }, ts: 0.5 },
    rattan: { c: '#b98a55', r: 0.8, tex: 'rattan', ts: 0.15 },
  });
  titanicMats(S);
  S.mat('walnut', { c: walnut, r: 0.42, tex: { k: 'grain', vertical: true }, ts: 0.9 });
  S.mat('walnutH', { c: walnut, r: 0.38, tex: { k: 'grain' }, ts: 1.0 });
  S.mat('walnutDark', { c: '#24140e', r: 0.7 });
  S.mat('tileCream', { c: '#d2c1a5', r: 0.4, tex: { k: 'travertine', c: '#d2c1a5', n: 2, grout: '#b5a283', seed: 6 }, ts: 1.5 });
  S.mat('parquetW', { c: '#7d5231', r: 0.5, tex: { k: 'herring' }, ts: 1.6 });
  S.mat('tileSage', { c: '#9ba48b', r: 0.35, tex: { k: 'tile', n: 6, m: 6, c: '#9ba48b', cols: ['#a1a992', '#929b81', '#acb39d'], grout: '#cbc3ab', zellige: true, vary: 0.06 }, ts: 0.9 });
  S.mat('terraTile', { c: '#8c4d34', r: 0.42, tex: { k: 'travertine', c: '#8c4d34', n: 2, grout: '#6d3a27', seed: 9 }, ts: 1.5 });
  S.mat('tealZellige', { c: '#11525f', r: 0.16, tex: { k: 'tile', n: 8, m: 8, c: '#11525f', cols: ['#0e4a57', '#15606d', '#0a3d49', '#1b6a73'], grout: '#c9b48f', zellige: true, vary: 0.12 }, ts: 0.64 });
  S.mat('brownZellige', { c: '#43251a', r: 0.18, tex: { k: 'tile', n: 8, m: 8, c: '#43251a', cols: ['#43251a', '#54301f', '#351b13'], grout: '#a07e5a', zellige: true, vary: 0.12 }, ts: 0.6 });
  S.mat('starTile', { c: '#e9dcc0', r: 0.22, tex: { k: 'zellij', n: 4 }, ts: 0.6 });
  S.mat('starSmall', { c: '#e9dcc0', r: 0.25, tex: { k: 'zellij', n: 4 }, ts: 0.4 });
  S.mat('starFloor', { c: '#e9dcc0', r: 0.4, tex: { k: 'zellij', n: 4 }, ts: 0.92 });
  S.mat('threshold', { c: '#e4d5ba', r: 0.4, tex: { k: 'stripes', vertical: true, n: 8, cols: ['#e4d5ba', '#a4512f'] }, ts: 0.56 });
  S.mat('oliveLime', { c: '#77704b', r: 0.95, tex: { k: 'limewash', seed: 12 }, ts: 2.6 });
  S.mat('clayLime', { c: '#9d664b', r: 0.95, tex: { k: 'limewash', seed: 13 }, ts: 2.6 });
  S.mat('tealLime', { c: '#2a4f54', r: 0.95, tex: { k: 'limewash', seed: 15 }, ts: 2.6 });
  S.mat('caramelVelvet', { c: '#93572d', r: 0.75, tex: 'fabric', ts: 0.4 });
  S.mat('rustVelvet', { c: '#833a25', r: 0.75, tex: 'fabric', ts: 0.4 });
  S.mat('oliveVelvet', { c: '#5a5830', r: 0.75, tex: 'fabric', ts: 0.4 });
  S.mat('tealVelvet', { c: '#15505b', r: 0.75, tex: 'fabric', ts: 0.4 });
  S.mat('blushVelvet', { c: '#c08274', r: 0.75, tex: 'fabric', ts: 0.4 });
  S.mat('tan', { c: '#96603a', r: 0.5 });
  S.mat('drape', { c: '#806c57', r: 0.95, tex: 'fabric', ts: 0.3 });
  S.mat('sheer', { c: '#f5ecdc', r: 1, o: 0.72, glass: true, ds: true });
  S.mat('kilimCloth', { c: '#e6d6b8', r: 0.97, tex: { k: 'kilim', n: 2 }, ts: 0.62 });
  S.mat('kilimRug', { c: '#e6d6b8', r: 1, tex: { k: 'kilim', n: 3, cols: ['#dfcba4', '#8c3f26', '#163a42', '#c48d3e'] } });
  S.mat('persianRug', { c: '#7c2f20', r: 1, tex: { k: 'persian', cols: ['#6b281c', '#132a33', '#cdb88f', '#a87733', '#575631', '#8a3c25'] } });
  S.mat('berberRug', { c: '#ece0c9', r: 1, tex: { k: 'berber' } });
  S.mat('rosso', { c: '#7a3324', r: 0.2, tex: { k: 'marble', veins: 7 }, ts: 1.3 });
  S.mat('amber', { c: '#c4701e', r: 0.07, o: 0.86, e: '#e38a2a', ei: 0.12, ein: 1.0 });
  S.mat('capiz', { c: '#a03c20', r: 0.35, e: '#cf5a22', ei: 0.12, ein: 1.0 });
  S.mat('brassHole', { c: '#b8873f', r: 0.34, m: 1, ds: true });
  S.mat('glassTeal', { c: '#2b8a8f', r: 0.05, o: 0.5 });
  S.mat('glassAmber', { c: '#c4701e', r: 0.05, o: 0.5 });
  S.mat('mintTea', { c: '#b98a2e', r: 0.15 });
  S.mat('glazeTeal', { c: '#1c6670', r: 0.16 });
  S.mat('clay', { c: '#9c5636', r: 0.75 });
  S.mat('leafDry', { c: '#a08a58', r: 0.8, ds: true });
  S.mat('halo', { c: '#ffe7c0', e: '#ffcf8c', ei: 0.7, ein: 1.8 });
  S.mat('robot', { c: '#2a2320', r: 0.3 });

  buildShell(S, baseWalls(), baseFloors(), {
    wall: 'wall', glass: 'glass', frame: 'frame', sill: 'stone', ceil: 'ceil', door: 'door', doorFrame: 'doorFrame',
    handle: 'handle', mainDoor: 'mainDoor', steel: 'door', shelter: 'shelter', exterior: 'exterior',
    floors: { default: 'tileCream', master: 'parquetW', masterLow: 'parquetW', bed2: 'parquetW', bed3: 'parquetW', bath1: 'tileSage', bath2: 'tileSage' },
  });

  // ---------------- foyer: walnut on both sides, an arched bench, a star underfoot ----------------
  A(S, 1360, 862, FACE.W, () => {
    S.bb('walnut', 0, 0, 0, 0.46, 2.45, 0.4, { col: true });
    S.bb('walnut', 0.46, 2.1, 0, 1.33, 2.45, 0.4);
    for (const x of [0.46, 1.31]) S.bb('walnut', x, 0, 0, x + 0.02, 2.1, 0.4);
    S.bb('walnutDark', 0.225, 0.02, 0.4, 0.231, 2.43, 0.401);
    S.at(1.775, 0, 0, 0, () => {
      S.bb('clayLime', -0.44, 0.4, 0.004, 0.44, 2.3, 0.02);
      M.archPanel(S, { w: 0.89, h: 2.45, ow: 0.72, spring: 1.4, t: 0.4, m: 'walnut', trim: 'brass', col: true });
      S.bb('walnut', -0.36, 0.1, 0.02, 0.36, 0.42, 0.39, { col: true });
      S.bb('kilimCloth', -0.35, 0.42, 0.03, 0.35, 0.485, 0.385, { soft: 0.02, seam: true });
      for (const x of [-0.2, 0, 0.2]) { S.sph([x, 1.52, 0.05], 0.014, 'brass'); S.rod([x, 1.52, 0.02], [x, 1.52, 0.05], 0.006, 'brass'); }
      S.light('point', [0, 1.78, 0.2], { c: '#ffca8c', i: 1.1, d: 2.5, night: true });
    });
  });
  S.box([mx(1375) - 0.034, 1.5, mz(942)], [0.004, 0.13, 0.19], 'paper'); // the shelter's notice stays visible
  A(S, 1206, 1002, FACE.E, () => {
    S.bb('walnut', -0.56, 0, 0, 0.56, 2.45, 0.03);
    S.at(-0.14, 0, 0.03, 0, () => M.bobbinFrame(S, 0.54, 1.5, 1.2, { r: 0.025 }));
  });
  M.pleatedPendant(S, mx(1229), mz(968), { r: 0.15, h: 0.27, drop: 0.85, i: 2.2 });
  M.urn(S, mx(1229), 0, mz(968), { h: 0.56, bh: 0.7, seed: 7 });
  S.bb('starFloor', mx(1246), 0, mz(956), mx(1322), 0.004, mz(1034));
  S.bb('threshold', mx(1240), 0, mz(1046), mx(1350), 0.005, mz(1064));
  M.can(S, mx(1285), mz(1000), { i: 3 });

  // ---------------- living: caramel velvet, olive plaster, the sea ----------------
  A(S, 1190, 609, FACE.E, () => {
    S.bb('oliveLime', -0.885, 0, 0, 0.885, 2.65, 0.012);
    S.bb('walnut', -0.7, 0.56, 0.012, 0.7, 1.96, 0.05);
    for (const s of [-1, 1]) S.bb('brownZellige', s * 0.885, 0.56, 0.012, s * 0.7, 1.96, 0.044);
    S.at(0, 0, 0.032, 0, () => K.tv(S, { w: 1.3, y: 1.3 }));
    S.at(0, 0, 0.044, 0, () => M.globePair(S, -0.793, 1.56));
    S.bb('walnutH', -0.885, 0.05, 0.012, 0.885, 0.42, 0.42, { col: true });
    S.bb('walnutDark', -0.86, 0, 0.03, 0.86, 0.05, 0.38);
    for (let i = 0; i < 4; i++) { const x = -0.885 + i * 0.4425; S.bb('walnut', x + 0.004, 0.06, 0.42, x + 0.4385, 0.405, 0.436); S.sph([x + (i % 2 ? 0.05 : 0.39), 0.34, 0.444], 0.01, 'brass'); }
    S.bb('black', -0.42, 0.42, 0.2, 0.42, 0.485, 0.3, { soft: 0.02 }); // soundbar
    M.tableLantern(S, 0.7, 0.42, 0.22, 0.1, { i: 4 });
    K.vase(S, -0.7, 0.42, 0.22, { n: 3, h: 0.22, m: 'clay' });
  });
  A(S, 1505, 690, FACE.W, () => {
    M.channelSofa(S, { w: 2.8, d: 1.0, chaise: 1.6, pillows: [[-0.98, 'rustVelvet'], [-0.62, 'kilimCloth'], [0.3, 'oliveVelvet'], [0.92, 'kilimCloth'], [1.0, 'tealVelvet', 0.36]].slice(0, 4) });
    S.bb('kilimCloth', 0.36, 0.2, 0.98, 1.236, 0.513, 1.4, { soft: 0.022, wr: 0.01 }); // a throw over the chaise
    M.bobbinFrame(S, 1.5, 1.0, 1.66, { r: 0.022, art: art(S, { k: 'tapestry' }, { r: 0.95 }) });
  });
  A(S, 1330, 690, PI / 2, () => K.rug(S, 3.0, 2.4, 'persianRug'));
  A(S, 1330, 690, 0, () => {
    S.cyl([0, 0.37, 0], 0.48, 0.045, 'walnutH', { seg: 56, sc: [0.8, 1, 1.35] });
    for (const s of [-1, 1]) S.lathe([0, 0.012, s * 0.33], [[0, 0], [0.16, 0], [0.12, 0.16], [0.15, 0.336], [0, 0.336]], 'walnut', { seg: 36 });
    S.addCollider({ k: 'box', p: S.wp([0, 0.2, 0]), s: [0.76, 0.4, 1.3], q: [0, 0, 0, 1] }, true);
    S.lathe([0, 0.3925, -0.18], [[0, 0], [0.2, 0], [0.225, 0.022], [0.22, 0.024], [0.196, 0.006], [0, 0.005]], 'brass', { seg: 48 });
    M.tea(S, 0, 0.398, -0.18, 0.24);
    S.box([0.03, 0.407, 0.34], [0.21, 0.028, 0.28], 'book1', { rot: [0, 0.25, 0] });
    S.box([0.02, 0.432, 0.33], [0.18, 0.022, 0.25], 'book2', { rot: [0, -0.1, 0] });
  });
  A(S, 1296, 602, 0.4, () => M.pouf(S, { m: 'tan' }));
  A(S, 1322, 762, 1.2, () => M.pouf(S, { m: 'rustVelvet', stitch: 'pillow2' }));
  // window seat: the sill is 45 cm up, so the cushion runs straight into the view
  A(S, 1328, 530, FACE.S, () => {
    M.catBench(S, 1.62, { pad: 'fabric' });
    K.cat(S, 0, 0.005, 0.25, 'cat2', -PI / 2, { pose: 'loaf' });
    K.cat(S, 0.46, 0.455, 0.2, 'cat3', 0.7);
    K.throwPillow(S, -0.62, 0.625, 0.14, 'kilimCloth', { w: 0.36, lean: -0.2 });
    K.curtains(S, 2.3, { m: 'drape', h: 2.45, open: 1, track: 'brass' });
    for (const s of [-1, 1]) S.push({ k: 'curtain', p: [s * 0.6, 0.47, 0.035], s: [0.44, 1.97, 0.05], m: 'sheer', n: 6 }, {});
  });
  A(S, 1467, 530, FACE.S, () => K.aircon(S, { y: 2.1, w: 0.78 }));
  A(S, 1480, 547, 0, () => K.plant(S, { kind: 'fig', h: 1.9, potR: 0.17, seed: 21 }));
  S.at(mx(1340), 0, mz(690), 0, () => K.ceilingFan(S, { m: 'brass', blade: 'walnutH', r: 0.65, light: true, li: 1.1 }));
  for (const [px, py] of [[1240, 575], [1240, 790], [1440, 600], [1440, 790]]) M.can(S, mx(px), mz(py), { i: 1.5 });

  // ---------------- the arch to the bedrooms, between two doors ----------------
  A(S, 905, 750, FACE.E, () => M.archPanel(S, { w: 1.12, h: 2.65, ow: 0.92, spring: 1.36, t: 0.146, m: 'clayLime', trim: 'brass', col: true }));

  // ---------------- the Titanic: berthed in a horseshoe arch ----------------
  A(S, 1097, 700, FACE.S, () => {
    const W = 1.74, w2 = W / 2;
    S.bb('walnut', -w2, 0, 0, w2, 0.8, 0.46, { col: true });
    S.bb('walnutDark', -w2 + 0.03, 0, 0.4, w2 - 0.03, 0.07, 0.462);
    for (let i = 0; i < 3; i++) M.lattice(S, -w2 + 0.01 + (i * (W - 0.02)) / 3 + 0.004, 0.09, -w2 + 0.01 + ((i + 1) * (W - 0.02)) / 3 - 0.004, 0.785, { z: 0.46, back: 'walnutDark', pitch: 0.07 });
    S.bb('rosso', -w2 - 0.01, 0.8, -0.005, w2 + 0.01, 0.83, 0.49);
    S.bb('tealZellige', -w2 + 0.01, 0.83, 0, w2 - 0.01, 2.5, 0.014);
    M.archPanel(S, { w: W, h: 1.72, y: 0.83, ow: 1.5, spring: 0.34, t: 0.46, m: 'wall', trim: 'brass', trimR: 0.009 });
    M.archLine(S, { ow: 1.46, spring: 1.17, m: 'halo', r: 0.005, z: 0.03 });
    vitrine(S, { L: 1.47, W: 0.37, H: 0.6, y0: 0.83, inset: 0.035, frame: 'brass', lidMat: 'brass', glass: 'glassClear', deck: 'walnutH', li: 3 });
    S.light('point', [0, 2.12, 0.3], { c: '#ffcf96', i: 1.3, d: 2.5, night: true, sz: 0.16 });
  });

  // ---------------- dining: three lanterns, placed like Vega, Deneb and Altair ----------------
  A(S, 1168, 870, 0, () => {
    S.ext([0, 0.715, 0], roundRect(0.9, 1.5, 0.22, 8), 0.045, 'walnutH');
    for (const s of [-1, 1]) S.lathe([0, 0, s * 0.46], [[0, 0], [0.17, 0], [0.165, 0.02], [0.095, 0.3], [0.115, 0.55], [0.2, 0.715], [0, 0.715]], 'walnut', { seg: 40, sc: [1.35, 1, 0.6] });
    S.addCollider({ k: 'box', p: S.wp([0, 0.4, 0]), s: [0.9, 0.8, 1.5], q: [0, 0, 0, 1] }, true);
    S.bb('kilimCloth', -0.17, 0.7605, -0.62, 0.17, 0.7635, 0.62);
    M.tagine(S, 0, 0.764, -0.05, { r: 0.15 });
    K.bowl(S, 0.02, 0.764, 0.36, { r: 0.12, m: 'clay', fruit: true });
  });
  for (const py of [839, 901]) A(S, 1114, py, FACE.E, () => M.barrelChair(S));
  A(S, 1219, 870, FACE.W, () => M.bench(S, 1.25));
  M.lantern(S, mx(1179), mz(833), 0.17, 0.42, { i: 13 });
  M.lantern(S, mx(1148), mz(865), 0.125, 0.3, { i: 7 });
  M.lantern(S, mx(1180), mz(908), 0.145, 0.62, { i: 9 });
  A(S, 945, 873, FACE.E, () => M.vitrineCase(S, { w: 1.5, h: 2.35, d: 0.32, cols: 3, objects: ['clay', 'glazeTeal', 'ceramic'] }));
  for (const [px, py] of [[1060, 748], [800, 750], [1262, 885]]) M.can(S, mx(px), mz(py), { i: 1.6 });

  // ---------------- kitchen: through the big arch ----------------
  A(S, 1095, 943, FACE.S, () => M.archPanel(S, { w: 1.904, h: 2.65, ow: 1.3, spring: 1.4, t: 0.14, m: 'wall', trim: 'brass', col: true }));
  A(S, 1180, 958, FACE.W, () => {
    S.at(0.375, 0, 0, 0, () => K.fridge(S, { w: 0.75, h: 2.05, m: 'walnut', handle: 'brass' }));
    S.bb('walnut', 0, 2.05, 0, 0.75, 2.45, 0.7);
    S.bb('walnut', 0.75, 0.16, 0, 1.35, 2.45, 0.6, { col: true });
    S.bb('black', 0.77, 0, 0, 1.33, 0.16, 0.04);
    S.bb('steelDark', 0.77, 0, 0.04, 1.33, 0.005, 0.58);
    S.cyl([1.05, 0.05, 0.3], 0.17, 0.09, 'robot', { seg: 32 });
    S.bb('glassDark', 0.78, 0.85, 0.6, 1.32, 1.45, 0.615);
    S.bb('brass', 0.82, 1.38, 0.615, 1.28, 1.392, 0.635);
    S.bb('glassDark', 0.78, 1.5, 0.6, 1.32, 1.86, 0.615);
    S.at(1.35, 0, 0, 0, () => {
      K.baseRun(S, 1.136, { body: 'walnut', front: 'walnut', top: 'stone', handle: 'brass', splash: 'starTile' });
      K.hob(S, 0.36, { hood: false });
      K.wallRun(S, 1.136, { body: 'walnut', front: 'walnut', y0: 1.5, y1: 2.45, led: 'led' });
      S.bb('steelDark', 0.06, 1.48, 0.05, 0.66, 1.5, 0.33);
    });
  });
  A(S, 1126, 1180, FACE.N, () => {
    K.baseRun(S, 1.28, { body: 'walnut', front: 'walnut', top: 'stone', handle: 'brass', splash: 'starTile' });
    K.sink(S, 0.75, { tap: 'brass' });
    S.bb('steelDark', 0.08, 0.9, 0.08, 0.36, 1.27, 0.4, { bev: 0.02 }); // coffee machine
    S.bb('walnutH', -0.02, 1.7, 0, 1.28, 1.735, 0.26);
    S.bb('led', 0.02, 1.694, 0.18, 1.26, 1.7, 0.22);
    M.tagine(S, 0.2, 1.735, 0.13, { r: 0.1 });
    M.tagine(S, 1.08, 1.735, 0.13, { r: 0.09, m: 'clay', dish: 'glazeTeal' });
    K.vase(S, 0.48, 1.735, 0.13, { n: 2, h: 0.18, m: 'clay' });
    for (let i = 0; i < 3; i++) S.cyl([0.66 + i * 0.12, 1.795, 0.13], 0.042, 0.12, ['ceramic', 'glazeTeal', 'ceramic'][i], { seg: 18 });
  });
  A(S, 1010, 1018, FACE.E, () => M.tulip(S, -0.2, 1.62));
  M.can(S, mx(1075), mz(1010), { i: 2.4 }); M.can(S, mx(1075), mz(1105), { i: 2.4 });
  S.light('point', [mx(1080), 2.3, mz(1060)], { c: '#ffdcae', i: 0.9, d: 4.5, night: true });

  // ---------------- service yard and shelter ----------------
  A(S, 1003, 1018, FACE.W, () => K.washerStack(S, { m: 'white' }));
  A(S, 1003, 1156, FACE.W, () => S.bb('walnut', -0.25, 0, 0, 0.25, 2.1, 0.45, { col: true }));
  A(S, 940, 1180, FACE.N, () => K.litterBox(S));
  A(S, 1500, 965, FACE.W, () => K.shelving(S, { w: 1.9, h: 2.2, d: 0.4, m: 'wood', rows: 4, fill: false }));

  // ---------------- corridor ----------------
  A(S, 780, 700, FACE.S, () => S.at(0, 0, 0, 0, () => M.bobbinFrame(S, 0.44, 0.44, 1.55, { r: 0.017, art: art(S, { k: 'monogram', bg: '#a4512f', sub: '21 · 08 · 2027' }) })));

  // ---------------- main bedroom ----------------
  A(S, 378, 561, FACE.E, () => {
    S.bb('walnut', -1.3, 0, 0, 1.3, 1.26, 0.032);
    for (const y of [0.95, 1.09]) S.bb('starSmall', -1.3, y, 0.032, 1.3, y + 0.1, 0.038);
    S.at(0, 0, 0.034, 0, () => K.bed(S, { w: 1.83, l: 2.05, frame: 'caramelVelvet', head: 'caramelVelvet', headStyle: 'channel', hbW: 1.98, hbH: 0.9, duvet: 'duvet', throw: 'kilimCloth', pillow: 'linen', pillow2: 'pillow2', cushion: 'rustVelvet', leg: 'walnut' }));
    S.at(0, 1.88, 0, 0, () => K.frame(S, 0.72, 0.9, art(S, { k: 'arches' }), { frame: 'walnut', mat: 0.05 }));
    for (const s of [-1, 1]) M.capiz(S, s * 0.78, 1.72);
    for (const s of [-1, 1]) S.bb('walnutH', s * 1.24 - 0.22, 0.46, 0.032, s * 1.24 + 0.22, 0.5, 0.42);
    M.tableLantern(S, 1.24, 0.5, 0.22, 0.088, { i: 3.5 });
    S.box([-1.24, 0.515, 0.22], [0.15, 0.03, 0.21], 'book1', { rot: [0, 0.2, 0] });
    K.vase(S, -1.3, 0.5, 0.14, { n: 4, h: 0.15, m: 'clay' });
  });
  A(S, 480, 562, 0, () => K.rug(S, 2.2, 2.75, 'berberRug'));
  A(S, 488, 800, FACE.N, () => K.wardrobe(S, { w: 2.36, h: 2.45, d: 0.6, m: 'walnut', front: 'walnut', doors: 4, handle: 'brass' }));
  A(S, 485, 416, FACE.S, () => { K.curtains(S, 1.9, { m: 'drape', h: 2.45, open: 0.7, track: 'brass' }); S.at(0, 0, 0.08, 0, () => K.curtains(S, 1.9, { m: 'sheer', h: 2.45, open: 0.3, track: 'brass' })); });
  A(S, 640, 520, FACE.W, () => K.aircon(S, { y: 2.15 }));
  S.at(mx(505), 0, mz(555), 0, () => K.ceilingFan(S, { m: 'brass', blade: 'walnutH', r: 0.6 }));
  S.light('point', [mx(505), 2.3, mz(555)], { c: '#ffcf98', i: 0.35, d: 4, night: true });
  A(S, 612, 612, 0, () => M.pouf(S, { m: 'tan' }));
  K.cat(S, mx(470), 0.62, mz(610), 'cat1', 2.2);

  // ---------------- bedroom 2: the majlis, for tea, guests and prayer ----------------
  dress(S, [648, 413, 906, 688], 'clayLime', [['N', 680, 812, 0.9, 2.25], ['S', 815, 906, 0, 2.1]]);
  A(S, 652, 414, FACE.S, () => M.banquette(S, 2.83, { seat: 'fabric', backs: ['rustVelvet', 'fabric', 'oliveVelvet'], pillows: [[0.32, 'kilimCloth'], [1.1, 'tealVelvet', 0.4], [1.72, 'kilimCloth'], [2.5, 'pillow2']] }));
  A(S, 905, 486, FACE.W, () => M.banquette(S, 1.3, { seat: 'fabric', backs: ['rustVelvet'], pillows: [[0.62, 'tealVelvet', 0.4], [1.0, 'kilimCloth']], seed: 8 }));
  A(S, 800, 562, 0, () => K.rug(S, 1.5, 1.7, 'kilimRug'));
  A(S, 805, 545, 0, () => M.trayTable(S, { r: 0.38, h: 0.4 }));
  A(S, 800, 612, 0.3, () => M.pouf(S, { m: 'tan' }));
  A(S, 649, 590, FACE.E, () => {
    // the niche: teal inside, one small lantern, lit from its own edge
    S.bb('tealZellige', -0.5, 0, 0.008, 0.5, 2.2, 0.02);
    M.archPanel(S, { w: 1.12, h: 2.3, ow: 0.8, spring: 1.12, t: 0.15, m: 'wall', style: 'lobed', trim: 'brass', trimR: 0.006 });
    for (const x of [-1, 1]) S.bb('starSmall', x * 0.53, 0.08, 0.15, x * 0.45, 2.26, 0.157); // a band of stars round it
    S.bb('starSmall', -0.45, 2.16, 0.15, 0.45, 2.26, 0.157);
    M.archLine(S, { ow: 0.74, spring: 1.12, style: 'lobed', m: 'halo', r: 0.004, z: 0.032 });
    M.lantern(S, 0, 0.085, 0.055, 0.12, { top: 1.8, i: 2, cols: 12, rows: 7, sz: 0.002 });
    // a small shelf beside it for the stand and the book on it
    S.bb('walnutH', -0.98, 1.1, 0.008, -0.62, 1.13, 0.24);
    for (const s of [-1, 1]) S.box([-0.8, 1.2, 0.12], [0.26, 0.012, 0.17], 'walnut', { rot: [0, 0, s * 0.62] });
    for (const s of [-1, 1]) S.box([-0.8 + s * 0.052, 1.246, 0.12], [0.125, 0.014, 0.16], 'paper', { rot: [0, 0, s * 0.62] });
  });
  S.at(mx(712), 0, mz(590), QIBLA, () => S.bb('sejadah', -0.35, 0.002, -0.59, 0.35, 0.014, 0.59));
  M.discChandelier(S, mx(800), mz(545), { y: 2.12, i: 1.9 });
  A(S, 746, 416, FACE.S, () => K.blind(S, 1.42, 2.27, 'linen', { drop: 0.5, box: 'walnutH' }));
  A(S, 649, 456, FACE.E, () => K.aircon(S, { y: 2.2, w: 0.76 }));
  A(S, 730, 687, FACE.N, () => S.at(0, 0, 0, 0, () => M.bobbinFrame(S, 0.6, 0.75, 1.55, { r: 0.02, art: art(S, { k: 'arches', seed: 5 }) })));

  // ---------------- bedroom 3: the Player Two den, sea-dark with amber light ----------------
  dress(S, [918, 413, 1180, 688], 'tealLime', [['N', 1012, 1148, 0.9, 2.25], ['S', 918, 1010, 0, 2.1]]);
  S.bb('tealLime', mx(1178) - 0.008, 0, mz(413), mx(1181), 2.65, mz(530));
  A(S, 1177.2, 520, FACE.W, () => {
    K.desk(S, { w: 2.24, d: 0.7, m: 'walnutH', leg: 'walnut' });
    for (const s of [-1, 1]) {
      S.bb(s < 0 ? 'tan' : 'blushVelvet', s * 0.56 - 0.4, 0.745, 0.36, s * 0.56 + 0.4, 0.748, 0.67);
      armMonitor(S, s * 0.56, 0.28, 0.72);
      K.keyboard(S, s * 0.56 - 0.06, 0.44, { glow: 'lamp' });
    }
    K.pcTower(S, 0, 0.12, { glow: 'lamp' });
    K.tableLamp(S, 0, 0.745, 0.2, { lampBase: 'glazeTeal', li: 1.5 });
    S.bb('walnutH', -1.1, 1.62, 0.008, 1.1, 1.655, 0.26);
    S.bb('led', -1.06, 1.614, 0.17, 1.06, 1.62, 0.21);
    const R = K.rng(41);
    K.books(S, -1.05, -0.3, 1.655, 0.22, R, ['book1', 'book2', 'book3', 'book4', 'book5']);
    K.lego(S, 0.02, 1.655, 0.13, 'boat', { ry: 0.3 });
    K.lego(S, 0.3, 1.655, 0.13, 'lighthouse', { ry: 0.5 });
    K.smallPlant(S, 0.62, 1.655, 0.13, { h: 0.26, spin: 1 });
    K.paddle(S, -0.13, 2.05, 0.01, 'tan'); K.paddle(S, 0.13, 2.05, 0.01, 'blushVelvet');
  });
  A(S, 1096, 470, FACE.E, () => K.officeChair(S, { gaming: true, fab: 'tan', accent: 'walnutDark' }));
  A(S, 1092, 570, FACE.E - 0.25, () => K.officeChair(S, { gaming: true, fab: 'blushVelvet', accent: 'rustVelvet' }));
  A(S, 919, 511, FACE.E, () => {
    // three lit arches for the collection
    S.bb('walnut', -0.93, 0, 0, 0.93, 0.72, 0.3, { col: true });
    for (let i = 0; i < 3; i++) M.lattice(S, -0.926 + i * 0.62, 0.05, -0.314 + i * 0.62, 0.7, { z: 0.3, back: 'walnutDark', pitch: 0.07 });
    S.bb('walnutH', -0.94, 0.72, 0, 0.94, 0.75, 0.32);
    S.bb('clayLime', -0.93, 0.75, 0.008, 0.93, 2.3, 0.02);
    for (let i = 0; i < 3; i++) S.at((i - 1) * 0.62, 0, 0, 0, () => {
      M.archPanel(S, { w: 0.62, h: 1.6, y: 0.75, ow: 0.48, spring: 0.86, t: 0.28, m: 'walnut', trim: 'brass', trimR: 0.005 });
      for (const y of [1.16, 1.58]) { S.bb('walnutH', -0.24, y, 0.02, 0.24, y + 0.022, 0.26); S.bb('led', -0.22, y - 0.006, 0.2, 0.22, y, 0.215); }
      const kinds = [['rocket', 'house', 'boat'], ['boat', 'lighthouse', 'rocket'], ['house', 'boat', 'lighthouse']][i];
      kinds.forEach((k, j) => K.lego(S, 0, [0.75, 1.182, 1.602][j], 0.14, k, { ry: 0.35, u: 0.0185 }));
    });
  });
  A(S, 1035, 565, 0, () => K.rug(S, 1.35, 1.9, 'persianRug'));
  M.pleatedPendant(S, mx(1035), mz(560), { r: 0.25, h: 0.28, drop: 0.32, i: 2.3 });
  A(S, 1080, 416, FACE.S, () => K.blind(S, 1.46, 2.27, 'linen', { drop: 0.55, box: 'walnutH' }));
  A(S, 1100, 687, FACE.N, () => {
    K.aircon(S, { y: 2.24, w: 0.78 });
    S.at(-0.32, 1.55, 0, 0, () => K.frame(S, 0.42, 0.52, art(S, { k: 'player2' }), { frame: 'walnut', mat: 0.03 }));
    S.at(0.24, 1.55, 0, 0, () => K.frame(S, 0.42, 0.52, art(S, { k: 'laps' }), { frame: 'walnut', mat: 0.03 }));
  });

  // ---------------- bathrooms: terracotta, brass, and one deep teal shower ----------------
  tileRoom(S, 'tealZellige', 'terraTile', 523, 812, 724, 965, { doors: [[600, 680]], wins: [[600, 668]], shower: 595 });
  A(S, 724, 862, FACE.W, () => {
    K.vanity(S, { w: 0.8, body: 'walnut', top: 'rosso', mirror: false, tap: 'brass' });
    S.at(0, 0, 0.008, 0, () => M.bobbinFrame(S, 0.62, 0.8, 1.56, { r: 0.022 }));
  });
  M.lantern(S, mx(690), mz(842), 0.1, 0.42, { i: 6 });
  A(S, 724, 925, FACE.W, () => K.toilet(S));
  K.showerScreen(S, mx(595), mz(860), mx(597), mz(965), { frame: 'brass' });
  K.rainShower(S, mx(555), mz(905), { m: 'brass', wall: 523 });
  A(S, 523, 860, FACE.E, () => K.towelRail(S, { m: 'brass' }));
  S.light('point', [mx(640), 2.3, mz(890)], { c: '#ffdcae', i: 0.45, d: 3, night: true });
  tileRoom(S, 'terraTile', 'terraTile', 734, 812, 895, 965, { doors: [[808, 895]], wins: [[745, 795]] });
  S.bb('brownZellige', mx(734), 0, mz(895), mx(800), 2.4, mz(965) - 0.009);
  A(S, 734, 860, FACE.E, () => {
    K.vanity(S, { w: 0.65, body: 'walnut', top: 'rosso', mirror: false, tap: 'brass' });
    S.at(0, 0, 0.008, 0, () => M.bobbinFrame(S, 0.5, 0.75, 1.55, { r: 0.02 }));
  });
  A(S, 852, 965, FACE.N, () => K.toilet(S));
  K.showerScreen(S, mx(734), mz(893), mx(800), mz(895), { frame: 'brass' });
  K.rainShower(S, mx(765), mz(935), { m: 'brass', wall: 734 });
  S.light('point', [mx(815), 2.3, mz(890)], { c: '#ffdcae', i: 1.5, d: 3, night: true });

  labels(S, [['Main bedroom', 500, 600], ['Majlis', 780, 560], ['Player Two den', 1050, 560], ['Living', 1340, 640], ['Dining', 1168, 870],
    ['Titanic', 1097, 725], ['Kitchen', 1095, 1080], ['Yard', 945, 1080], ['Bath', 620, 890], ['Bath', 815, 890], ['Shelter', 1445, 960], ['Foyer', 1285, 1010]]);
  return S.toJSON();
}
