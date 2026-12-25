// Everything you can put in the builder: finishes and pieces. The tools turn
// this into models, pictures and js/pieces.js.
//
// A piece is drawn at the origin with its back at z = 0, facing +z. Materials
// $1 to $4 are the parts whose finish can be changed; the rest are fixed.
//   at: floor | rug | wall (y: height of its origin) | ceiling | top (stands on
//   other pieces) | window. top: height of its own surface, if things may stand
//   on it. lm: lumens of each lamp, lamp: how it shines.
import * as K from './kit.js';
import * as M from './riad.js';
import { titanic, vitrine } from './titanic.js';
import { roundRect, armMonitor, lantern as paperLantern } from './d5.js';
import { sunburstMirror, chandelier, shipWheel } from './d2.js';
import { catHouse } from './d4.js';

const PI = Math.PI;
const grain = (c, v = true) => ({ c, r: 0.5, tex: { k: 'grain', vertical: v }, ts: 1.0 });
const cloth = (c, k = 'fabric') => ({ c, r: 0.95, tex: k, ts: 0.35 });
const lime = (c, seed) => ({ c, r: 0.94, tex: { k: 'limewash', seed }, ts: 3 });

// ------------------------------------------------------------- finishes
// group: [id, name, material]. Velvets are named so the tools use the satin scan.
export const FINISHES = {
  cloth: [
    ['oat', 'Oat bouclé', cloth('#e6dccb', 'boucle')], ['cream', 'Cream linen', cloth('#efe6d6')], ['sand', 'Sand linen', cloth('#cbb798')], ['stone', 'Stone wool', cloth('#a7a399', 'boucle')],
    ['charcoal', 'Charcoal', cloth('#45484c')], ['cocoa', 'Cocoa bouclé', cloth('#7e5d40', 'boucle')], ['sage', 'Sage', cloth('#9aaa8c')], ['olive', 'Olive', cloth('#64623a')], ['forest', 'Forest velvet', cloth('#214a3c')],
    ['seaglass', 'Sea-glass', cloth('#8fb3ae')], ['teal', 'Teal velvet', cloth('#0f4a5c')], ['navy', 'Navy velvet', cloth('#1b3350')], ['blush', 'Blush velvet', cloth('#dba9a6')], ['rust', 'Rust velvet', cloth('#8d4229')],
    ['caramel', 'Caramel velvet', cloth('#99602f')], ['gold', 'Champagne gold', cloth('#d3ad6b')], ['tan', 'Tan leather', { c: '#a26a3f', r: 0.48 }], ['blackleather', 'Black leather', { c: '#26231f', r: 0.42 }],
    ['kilim', 'Kilim', { c: '#e6d6b8', r: 0.97, tex: { k: 'kilim', n: 2 }, ts: 0.62 }], ['stripe', 'Fine stripe', { c: '#eaddc6', r: 0.95, tex: { k: 'stripes', n: 5, line: 5, cols: ['#eaddc6', '#4a3226'] }, ts: 0.42 }],
  ],
  wood: [
    ['ash', 'Pale ash', grain('#dcc8a6')], ['oak', 'Natural oak', grain('#c9a57c')], ['teak', 'Teak', grain('#a5713d')], ['walnut', 'Walnut', grain('#6a4028')], ['mahogany', 'Dark walnut', grain('#47281b')], ['ebony', 'Black oak', { c: '#26221f', r: 0.5 }],
    ['white', 'Warm white', { c: '#f1ece2', r: 0.5 }], ['p-sage', 'Sage paint', { c: '#9aaa8c', r: 0.55 }], ['p-forest', 'Forest paint', { c: '#234a3d', r: 0.5 }], ['p-teal', 'Teal paint', { c: '#0d4455', r: 0.5 }], ['p-clay', 'Clay paint', { c: '#a96848', r: 0.55 }], ['p-blush', 'Blush paint', { c: '#e6b9b4', r: 0.5 }],
  ],
  metal: [['brass', 'Brass', { c: '#c09145', r: 0.3, m: 1 }], ['black', 'Black steel', { c: '#1b1c1e', r: 0.45, m: 0.4 }], ['chrome', 'Chrome', { c: '#d5d8da', r: 0.18, m: 1 }], ['copper', 'Copper', { c: '#b8714a', r: 0.3, m: 1 }], ['whitesteel', 'White steel', { c: '#efece5', r: 0.45 }]],
  stone: [
    ['marble', 'Cream marble', { c: '#efe8dc', r: 0.28, tex: { k: 'marble', veins: 6 }, ts: 1.6 }], ['quartz', 'White quartz', { c: '#f3f1ec', r: 0.25 }], ['travertine', 'Travertine', { c: '#dccbb0', r: 0.4, tex: { k: 'travertine', c: '#dccbb0', n: 1 }, ts: 1.4 }],
    ['terrazzo', 'Terrazzo', { c: '#ebe4d8', r: 0.35, tex: 'terrazzo', ts: 0.9 }], ['rosso', 'Red marble', { c: '#7a3324', r: 0.2, tex: { k: 'marble', veins: 7 }, ts: 1.3 }], ['black', 'Black stone', { c: '#1d1e20', r: 0.25 }],
  ],
  wall: [
    ['ivory', 'Warm ivory', lime('#f1eadf', 41)], ['white', 'Soft white', { c: '#f6f4ef', r: 0.93 }], ['sand', 'Sand limewash', lime('#e0d1b8', 9)], ['cream', 'Cream limewash', lime('#eee2cd', 61)], ['greige', 'Pebble', lime('#c9c0b2', 21)],
    ['sage', 'Sage', lime('#a9b59c', 22)], ['forest', 'Forest', lime('#2f5346', 23)], ['olive', 'Olive', lime('#77704b', 12)], ['clay', 'Clay plaster', lime('#a56b4e', 13)], ['terracotta', 'Terracotta', lime('#8c4d34', 24)],
    ['blush', 'Blush', lime('#e3c0b6', 25)], ['sky', 'Morning sky', lime('#b9cdd2', 26)], ['teal', 'Deep teal', lime('#1f5360', 15)], ['navy', 'Midnight', lime('#182c3c', 27)], ['charcoal', 'Charcoal', lime('#4a4a48', 28)],
    ['oakpanel', 'Oak panelling', { ...grain('#c9a57c'), ts: 0.9 }], ['walnutpanel', 'Walnut panelling', { ...grain('#5d3724'), ts: 0.9 }],
    ['fans', 'Deco fans', { c: '#0f2a35', r: 0.7, tex: { k: 'deco', bg: '#12394a', fg: '#c9a25a' }, ts: 0.9 }],
    ['whitetile', 'White zellige', { c: '#efece4', r: 0.2, tex: { k: 'tile', n: 8, m: 8, c: '#efece4', cols: ['#efece4', '#e6e2d8', '#f5f2ec'], grout: '#d8d2c6', zellige: true, vary: 0.05 }, ts: 0.8 }],
    ['sagetile', 'Sage zellige', { c: '#a9b59c', r: 0.22, tex: { k: 'tile', n: 8, m: 8, c: '#a9b59c', cols: ['#a9b59c', '#9aaa8c', '#b4bfa8'], grout: '#efe8dc', zellige: true, vary: 0.1 }, ts: 0.6 }],
    ['tealtile', 'Teal zellige', { c: '#11525f', r: 0.16, tex: { k: 'tile', n: 8, m: 8, c: '#11525f', cols: ['#0e4a57', '#15606d', '#0a3d49', '#1b6a73'], grout: '#c9b48f', zellige: true, vary: 0.12 }, ts: 0.64 }],
    ['startile', 'Star zellige', { c: '#e9dcc0', r: 0.22, tex: { k: 'zellij', n: 4 }, ts: 0.6 }],
  ],
  floor: [
    ['oak', 'Oak planks', { c: '#cdb08a', r: 0.55, tex: { k: 'wood', planks: 4 }, ts: 1.5 }], ['ash', 'Pale planks', { c: '#dccaab', r: 0.55, tex: { k: 'wood', planks: 3 }, ts: 1.5 }], ['walnut', 'Walnut planks', { c: '#7a5338', r: 0.5, tex: { k: 'wood', planks: 4 }, ts: 1.5 }],
    ['herringbone', 'Oak herringbone', { c: '#b98f5e', r: 0.5, tex: { k: 'herring' }, ts: 1.6 }], ['darkherring', 'Walnut herringbone', { c: '#7d5231', r: 0.5, tex: { k: 'herring' }, ts: 1.6 }],
    ['stone', 'Honed stone', { c: '#e6dacb', r: 0.4, tex: { k: 'travertine', c: '#e6dacb', n: 2, grout: '#d6c9b6' }, ts: 1.5 }], ['travertine', 'Travertine', { c: '#d2c1a5', r: 0.4, tex: { k: 'travertine', c: '#d2c1a5', n: 2, grout: '#b5a283' }, ts: 1.5 }],
    ['terrazzo', 'Terrazzo', { c: '#ebe4d8', r: 0.35, tex: 'terrazzo', ts: 1.2 }], ['checker', 'Checkered marble', { c: '#efe9de', r: 0.25, tex: { k: 'tile', n: 4, m: 4, c: '#efe9de', checker: '#3a4a4c', g: 2, grout: '#cfc9bd' }, ts: 1.6 }],
    ['concrete', 'Microcement', { c: '#bdb6aa', r: 0.6, tex: { k: 'limewash', seed: 31 }, ts: 3 }], ['sagetile', 'Sage tile', { c: '#9ba48b', r: 0.35, tex: { k: 'tile', n: 6, m: 6, c: '#9ba48b', cols: ['#a1a992', '#929b81', '#acb39d'], grout: '#cbc3ab', zellige: true, vary: 0.06 }, ts: 0.9 }],
    ['star', 'Star zellige', { c: '#e9dcc0', r: 0.4, tex: { k: 'zellij', n: 4 }, ts: 0.92 }],
  ],
  rug: [
    ['oat', 'Plain oat', { c: '#e6dccb', r: 1, tex: 'boucle', ts: 0.5 }], ['sage', 'Plain sage', { c: '#b6bfa6', r: 1, tex: 'boucle', ts: 0.5 }], ['persian', 'Persian', { c: '#7c2f20', r: 1, tex: { k: 'persian' } }], ['berber', 'Berber', { c: '#ece0c9', r: 1, tex: { k: 'berber' } }],
    ['kilim', 'Kilim', { c: '#e6d6b8', r: 1, tex: { k: 'kilim', n: 3, cols: ['#dfcba4', '#8c3f26', '#163a42', '#c48d3e'] } }], ['deco', 'Deco fans', { c: '#12394a', r: 1, tex: { k: 'deco', bg: '#0f4a5c', fg: '#d9b472' }, ts: 0.9 }], ['stripes', 'Champagne stripe', { c: '#efe6d6', r: 1, tex: { k: 'stripes', n: 8, cols: ['#efe6d6', '#e3cfa4'] }, ts: 1.0 }],
    ['songket', 'Songket', { c: '#6e2133', r: 0.95, tex: { k: 'songket', bg: '#6e2133', fg: '#d9b472' }, ts: 0.6 }],
  ],
  art: [
    ['sunset', 'Kallang sunset', { c: '#ffffff', r: 0.7, tex: { k: 'sunset' } }], ['triangle', 'Summer Triangle', { c: '#ffffff', r: 0.7, tex: { k: 'sky', print: true } }], ['shore', 'Shoreline', { c: '#ffffff', r: 0.7, tex: { k: 'shore' } }], ['blueprint', 'Titanic blueprint', { c: '#ffffff', r: 0.7, tex: { k: 'blueprint' } }],
    ['tapestry', 'Night crossing', { c: '#ffffff', r: 0.95, tex: { k: 'tapestry' } }], ['arches', 'Courtyard', { c: '#ffffff', r: 0.8, tex: { k: 'arches' } }], ['mountains', 'New Zealand', { c: '#ffffff', r: 0.7, tex: { k: 'mountains', seed: 31, sky: '#d9dcd6' } }], ['abstract', 'Abstract', { c: '#ffffff', r: 0.7, tex: { k: 'abstract', seed: 11, cols: ['#e2d3bc', '#9aaa8c', '#8fa9a8', '#c8a27a', '#efe6d6'], bg: '#f3ede3' } }],
    ['monogram', 'Monogram', { c: '#ffffff', r: 0.7, tex: { k: 'monogram' } }], ['player2', 'Player 2 ready', { c: '#ffffff', r: 0.7, tex: { k: 'player2' } }], ['laps', 'JB karting', { c: '#ffffff', r: 0.7, tex: { k: 'laps' } }],
  ],
  fur: [['cream', 'Cream', { c: '#e4dbcc', r: 1, tex: 'fur' }], ['grey', 'Grey tabby', { c: '#7d7874', r: 1, tex: 'fur' }], ['ginger', 'Ginger', { c: '#c08a55', r: 1, tex: 'fur' }]],
};

// Materials that never change.
export const FIXED = {
  black: { c: '#1a1b1d', r: 0.45 }, white: { c: '#f4f2ee', r: 0.5 }, brass: { c: '#c09145', r: 0.3, m: 1 }, brassHole: { c: '#c09145', r: 0.34, m: 1, ds: true }, chrome: { c: '#d5d8da', r: 0.18, m: 1 }, steelDark: { c: '#55595d', r: 0.35, m: 0.8 }, vent: { c: '#c9c9c9', r: 0.6 },
  ceramic: { c: '#f3efe8', r: 0.18 }, water: { c: '#b7d3dc', r: 0.05, o: 0.55 }, mirror: { c: '#e4eaee', r: 0.03, m: 1 }, paper: { c: '#f8f3ea', r: 0.9 }, soil: { c: '#3b2a1e', r: 1 }, twig: { c: '#6b5a44', r: 0.8 }, leaf: { c: '#5d7a4c', r: 0.55, ds: true }, leafDry: { c: '#a08a58', r: 0.8, ds: true },
  linen: cloth('#f6f1e8'), pillow2: cloth('#efe6d6', 'boucle'), rattan: { c: '#c2a070', r: 0.8, tex: 'rattan', ts: 0.15 }, sisal: { c: '#c8a97a', r: 1, tex: 'rattan', ts: 0.08 }, wood: grain('#c9a57c'), wood2: grain('#8a6544'), walnut: grain('#5a3423'), walnutH: grain('#5a3423', false), walnutDark: { c: '#24140e', r: 0.7 },
  fabric: cloth('#e6dccb', 'boucle'), fabric2: cloth('#9aaa8c'), fabric3: cloth('#d9cdb8', 'boucle'), shade: { c: '#f1e4cb', r: 0.9, e: '#ffd9a0', ds: true }, lamp: { c: '#fff6e5', e: '#ffe2b0' }, led: { c: '#ffe7c0', e: '#ffd99a' }, paperLantern: { c: '#f6efe2', r: 0.9, e: '#ffe1b8' }, paperRib: { c: '#e2d6c2', r: 0.9 },
  screen: { c: '#0a0c10', r: 0.14, e: '#1d2f45' }, rgb: { c: '#7a5cff', e: '#7a5cff' }, glassClear: { c: '#f2f8f8', o: 0.045, r: 0.02, glass: true }, glassDark: { c: '#0e1114', r: 0.12, m: 0.3 }, glassTeal: { c: '#2b8a8f', r: 0.05, o: 0.5 }, glassAmber: { c: '#c4701e', r: 0.05, o: 0.5 }, mintTea: { c: '#b98a2e', r: 0.15 },
  amber: { c: '#c4701e', r: 0.07, o: 0.86, e: '#e38a2a' }, capiz: { c: '#a8432a', r: 0.35, e: '#d2622d' }, glazeTeal: { c: '#1c6670', r: 0.16 }, clay: { c: '#9c5636', r: 0.75 }, stone: { c: '#efe8dc', r: 0.28, tex: { k: 'marble', veins: 6 }, ts: 1.6 }, tealZellige: FINISHES.wall.find((f) => f[0] === 'tealtile')[2],
  towel: cloth('#efe7da'), book1: { c: '#0f4a5c', r: 0.8 }, book2: { c: '#d3ad6b', r: 0.7 }, book3: { c: '#efe6d6', r: 0.8 }, book4: { c: '#6f8069', r: 0.8 }, book5: { c: '#8d4229', r: 0.8 }, halo: { c: '#ffe7c0', e: '#ffcf8c' },
  legoBlue: { c: '#1f5fa8', r: 0.25 }, legoWhite: { c: '#eceae4', r: 0.25 }, legoRed: { c: '#b32a1e', r: 0.25 }, legoYellow: { c: '#e8b52a', r: 0.25 }, legoGreen: { c: '#4d8a4a', r: 0.25 }, legoBrown: { c: '#6b4630', r: 0.25 }, legoBlack: { c: '#22242a', r: 0.25 },
  neonSign: { c: '#ffffff', r: 0.5, tex: { k: 'text', text: 'SIN  →  FOREVER', sub: 'AN2108 · 21.08.2027', fg: '#ffd27a', bg: '#04121b', size: 110 }, emap: true, e: '#ffffff' },
};

// ------------------------------------------------------------- pieces
export const CATS = [
  ['seats', 'Sofas and seats'], ['tables', 'Tables'], ['chairs', 'Chairs'], ['beds', 'Beds'], ['storage', 'Storage'], ['lights', 'Lights'], ['titanic', 'The Titanic'],
  ['decor', 'Decor'], ['walls', 'On the wall'], ['kitchen', 'Kitchen'], ['bath', 'Bath'], ['cats', 'Cats'], ['prayer', 'Prayer'],
];
const F = (name, first) => [name, 'cloth', first], W = (name, first) => [name, 'wood', first], B = (first = 'brass', name = 'Metal') => [name, 'metal', first], T = (name, first) => [name, 'stone', first];

const cot = (S) => {
  const w = 1.3, d = 0.72;
  for (const x of [-1, 1]) for (const z of [0.03, d - 0.03]) S.bb('$1', x * w / 2 - 0.02, 0, z - 0.02, x * w / 2 + 0.02, 0.92, z + 0.02);
  for (const z of [0.03, d - 0.03]) { for (const y of [0.3, 0.88]) S.bb('$1', -w / 2, y, z - 0.012, w / 2, y + 0.035, z + 0.012); for (let i = 1; i < 14; i++) S.cyl([-w / 2 + (w * i) / 14, 0.6, z], 0.008, 0.56, '$1', { seg: 8 }); }
  for (const x of [-1, 1]) { for (const y of [0.3, 0.88]) S.bb('$1', x * w / 2 - 0.012, y, 0.03, x * w / 2 + 0.012, y + 0.035, d - 0.03); for (let i = 1; i < 8; i++) S.cyl([x * w / 2, 0.6, 0.03 + ((d - 0.06) * i) / 8], 0.008, 0.56, '$1', { seg: 8 }); }
  S.bb('$1', -w / 2, 0.3, 0.03, w / 2, 0.33, d - 0.03, { col: true });
  S.bb('$2', -w / 2 + 0.02, 0.33, 0.05, w / 2 - 0.02, 0.45, d - 0.05, { soft: 0.03, seam: true });
  S.bb('$3', -w / 2 + 0.03, 0.42, 0.06, w / 2 - 0.42, 0.475, d - 0.06, { soft: 0.02, wr: 0.01 });
};
const shower = (S) => {
  S.bb('white', -0.5, 0, 0, 0.5, 0.03, 0.9);
  S.bb('glassClear', 0.49, 0.03, 0, 0.5, 2.0, 0.9); S.bb('$1', 0.485, 2.0, 0, 0.505, 2.02, 0.9); S.bb('$1', 0.485, 0.03, 0.89, 0.505, 2.0, 0.905);
  S.cyl([0, 2.05, 0.4], 0.15, 0.015, '$1', { seg: 32 }); S.rod([0, 2.06, 0.4], [0, 2.12, 0.4], 0.011, '$1', { seg: 10 }); S.rod([0, 2.12, 0.4], [0, 2.12, 0], 0.011, '$1', { seg: 10 });
  S.rod([0, 2.12, 0.03], [0, 1.1, 0.03], 0.011, '$1', { seg: 10 }); S.bb('$1', -0.13, 1.04, 0, 0.13, 1.1, 0.05, { soft: 0.01 });
  S.cyl([0, 0.032, 0.45], 0.05, 0.004, 'chrome', { seg: 24 });
};
const caseCabinet = (S) => {
  S.bb('$1', -0.83, 0, 0, 0.83, 0.8, 0.45, { col: true }); S.bb('black', -0.81, 0, 0.36, 0.81, 0.08, 0.41);
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) { const x0 = -0.83 + c * 0.553 + 0.004, x1 = x0 + 0.545, y0 = 0.09 + r * 0.355, y1 = y0 + 0.35; S.bb('$1', x0, y0, 0.45, x1, y1, 0.462); S.bb('$2', x0 + 0.05, y1 - 0.035, 0.462, x1 - 0.05, y1 - 0.025, 0.468); }
  S.bb('$3', -0.84, 0.8, -0.005, 0.84, 0.83, 0.47);
  vitrine(S, { L: 1.64, W: 0.42, H: 0.62, y0: 0.83, inset: 0.02, frame: '$2', lidMat: '$2', glass: 'glassClear', deck: '$1' });
};
const archNiche = (S) => {
  const W2 = 0.87;
  S.bb('$1', -W2, 0, 0, W2, 0.8, 0.46, { col: true });
  for (let i = 0; i < 3; i++) M.lattice(S, -W2 + 0.01 + (i * 1.72) / 3 + 0.004, 0.09, -W2 + 0.01 + ((i + 1) * 1.72) / 3 - 0.004, 0.785, { m: '$1', z: 0.46, back: 'walnutDark', pitch: 0.07 });
  S.bb('$3', -W2 - 0.01, 0.8, -0.005, W2 + 0.01, 0.83, 0.49); S.bb('tealZellige', -W2 + 0.01, 0.83, 0, W2 - 0.01, 2.5, 0.014);
  M.archPanel(S, { w: 1.74, h: 1.72, y: 0.83, ow: 1.5, spring: 0.34, t: 0.46, m: '$2', trim: 'brass', trimR: 0.009 });
  M.archLine(S, { ow: 1.46, spring: 1.17, m: 'halo', r: 0.005, z: 0.03 });
  vitrine(S, { L: 1.47, W: 0.37, H: 0.6, y0: 0.83, inset: 0.035, frame: 'brass', lidMat: 'brass', glass: 'glassClear', deck: '$1' });
};
const niche = (S) => {
  S.bb('tealZellige', -0.5, 0, 0.004, 0.5, 2.2, 0.016);
  M.archPanel(S, { w: 1.12, h: 2.3, ow: 0.8, spring: 1.12, t: 0.15, m: '$1', style: 'lobed', trim: 'brass', trimR: 0.006 });
  M.archLine(S, { ow: 0.74, spring: 1.12, style: 'lobed', m: 'halo', r: 0.004, z: 0.03 });
  M.lantern(S, 0, 0.085, 0.055, 0.12, { top: 1.8, cols: 12, rows: 7 });
};
// A round chair on a drum: one smooth rolled back instead of the liner's panels.
const tub = (S) => {
  S.cyl([0, 0.055, 0.4], 0.3, 0.11, '$2', { seg: 40 });
  S.cyl([0, 0.225, 0.4], 0.37, 0.23, '$1', { seg: 48, soft: 0.03 });
  S.cyl([0, 0.4, 0.42], 0.29, 0.13, '$3', { seg: 44, soft: 0.05 });
  M.roll(S, { R: 0.33, a: 1.72, y: 0.52, z: 0.4, h: 0.42, t: 0.11, m: '$1' });
  S.addCollider({ k: 'cyl', p: S.wp([0, 0.3, 0.4]), r: 0.38, h: 0.6, q: [0, 0, 0, 1] }, true);
};
// One tube from a heavy foot, up and over, with a dome at the end.
const arcLamp = (S) => {
  S.cyl([0, 0.025, 0], 0.17, 0.05, 'stone', { seg: 40, soft: 0.008 }); S.cyl([0, 0.06, 0], 0.02, 0.03, '$1', { seg: 20 });
  const at = (t) => { const a = PI * (1 - t * 0.97), R = 0.5; return t < 0 ? [0, 1.28 * (1 + t), 0] : [R + Math.cos(a) * R, 1.28 + Math.sin(a) * 0.52, 0]; }, n = 22;
  S.rod([0, 0.05, 0], [0, 1.28, 0], 0.012, '$1', { seg: 12 });
  for (let i = 0; i < n; i++) S.rod(at(i / n), at((i + 1) / n), 0.012, '$1', { seg: 12 });
  const [x, y] = at(1);
  S.lathe([x, y - 0.2, 0], [[0.03, 0.2], [0.05, 0.195], [0.13, 0.15], [0.17, 0.07], [0.178, 0], [0.172, 0], [0.163, 0.07], [0.122, 0.143], [0.03, 0.185]], '$1', { seg: 44 });
  S.sph([x, y - 0.14, 0], 0.045, 'lamp'); S.light('point', [x, y - 0.24, 0], {});
};
const curtainPair = (S, m, open) => { K.curtains(S, 1.8, { m, h: 2.45, open, track: '$2' }); };
const shelfOf = (S, fill) => { S.bb('$1', -0.6, 0, 0, 0.6, 0.03, 0.24); S.bb('led', -0.56, -0.006, 0.17, 0.56, 0, 0.2); fill?.(); };

const p = (id, cat, name, at, slots, build, o = {}) => ({ id, cat, name, at, slots, build, ...o });
export const PIECES = [
  // --- sofas and seats
  p('sofa3', 'seats', 'Three-seat sofa', 'floor', { $1: F('Fabric', 'oat'), $3: F('Cushions', 'sage'), $2: W('Legs', 'oak') }, (S) => K.sofa(S, { w: 2.2, d: 0.95, m: '$1', leg: '$2', round: true, pillows: ['$3', '$3'] })),
  p('sofa2', 'seats', 'Loveseat', 'floor', { $1: F('Fabric', 'blush'), $3: F('Cushion', 'cream'), $2: W('Legs', 'oak') }, (S) => K.sofa(S, { w: 1.6, d: 0.9, m: '$1', leg: '$2', round: true, n: 2, pillows: ['$3'] })),
  p('sofaL', 'seats', 'Corner sofa', 'floor', { $1: F('Fabric', 'oat'), $3: F('Cushions', 'seaglass'), $4: F('More cushions', 'cream'), $2: W('Legs', 'oak') }, (S) => K.lsofa(S, { w: 2.8, d: 0.98, chaise: 1.6, m: '$1', leg: '$2', backH: 0.74, armH: 0.56, round: true, pillows: ['$3', '$4', '$3'] }), { flip: true }),
  p('sofaC', 'seats', 'Channel-back corner sofa', 'floor', { $1: F('Fabric', 'caramel'), $3: F('Cushions', 'kilim'), $4: F('More cushions', 'olive'), $2: W('Base', 'walnut') }, (S) => M.channelSofa(S, { w: 2.7, d: 0.98, chaise: 1.58, m: '$1', base: '$2', pillows: [[-0.95, '$4'], [-0.58, '$3'], [0.88, '$3']] }), { flip: true }),
  p('armchair', 'seats', 'Lounge chair', 'floor', { $1: F('Fabric', 'forest'), $3: F('Cushion', 'gold'), $2: W('Frame', 'oak') }, (S) => S.at(0, 0, 0.08, 0, () => K.armchair(S, { m: '$1', cush: '$1', leg: '$2', pillow: '$3' }))),
  p('tub', 'seats', 'Tub chair', 'floor', { $1: F('Fabric', 'teal'), $3: F('Seat', 'teal'), $2: B() }, tub),
  p('wicker', 'seats', 'Wicker chair', 'floor', { $1: F('Seat', 'cream'), $3: F('Cushion', 'blush'), $2: W('Frame', 'walnut') }, (S) => K.wickerChair(S, { leg: '$2', cush: '$1', pillow: '$3' })),
  p('egg', 'seats', 'Hanging egg chair', 'floor', { $1: F('Cushions', 'stone'), $3: F('Pillow', 'blush'), $2: B() }, (S) => S.at(0, 0, 0.5, 0, () => K.eggChair(S, { m: 'rattan', cush: '$1', pillow: '$3', pole: '$2' }))),
  p('banquette', 'seats', 'Majlis bench, 2 m', 'floor', { $1: F('Seat', 'cream'), $4: F('Backs', 'rust'), $3: F('Cushions', 'kilim'), $2: W('Base', 'walnut') }, (S) => S.at(-1, 0, 0, 0, () => M.banquette(S, 2, { seat: '$1', base: '$2', backs: ['$4', '$1'], pillows: [[0.4, '$3'], [1.58, '$3']] }))),
  p('catbench', 'seats', 'Window seat with cat arches', 'floor', { $1: F('Cushion', 'cream'), $2: W('Wood', 'oak') }, (S) => { M.catBench(S, 1.62, { m: '$2', pad: '$1' }); K.cat(S, 0, 0.005, 0.25, 'cat', -PI / 2, { pose: 'loaf' }); }, { top: 0.455, mats: { cat: FINISHES.fur[1][2] } }),
  p('bench', 'seats', 'Upholstered bench', 'floor', { $1: F('Fabric', 'cocoa'), $2: W('Legs', 'walnut') }, (S) => M.bench(S, 1.25, { fab: '$1', m: '$2' })),
  p('pouf', 'seats', 'Stitched pouf', 'floor', { $1: F('Leather', 'tan'), $2: F('Stitching', 'cream') }, (S) => M.pouf(S, { m: '$1', stitch: '$2' })),
  p('race', 'seats', 'Racing seat and wheel', 'floor', { $1: F('Seat', 'blush') }, (S) => K.raceSeat(S, { m: '$1' })),

  // --- tables
  p('coffeeOval', 'tables', 'Oval coffee table', 'floor', { $1: W('Top', 'oak'), $2: W('Feet', 'oak') }, (S) => { S.cyl([0, 0.37, 0], 0.5, 0.045, '$1', { seg: 56, sc: [1.3, 1, 0.78] }); for (const s of [-1, 1]) S.lathe([s * 0.33, 0.004, 0], [[0, 0], [0.16, 0], [0.12, 0.16], [0.15, 0.344], [0, 0.344]], '$2', { seg: 36 }); S.addCollider({ k: 'box', p: S.wp([0, 0.2, 0]), s: [1.24, 0.4, 0.74], q: [0, 0, 0, 1] }, true); }, { top: 0.393 }),
  p('coffeeRound', 'tables', 'Round coffee table', 'floor', { $1: T('Top', 'marble'), $2: B('brass', 'Base') }, (S) => K.coffeeTable(S, { round: true, r: 0.42, top: '$1', leg: '$2' }), { top: 0.4 }),
  p('coffeeRect', 'tables', 'Coffee table with shelf', 'floor', { $1: W('Wood', 'oak') }, (S) => K.coffeeTable(S, { w: 1.2, d: 0.6, top: '$1', leg: '$1', shelf: true }), { top: 0.4 }),
  p('tray', 'tables', 'Brass tray with mint tea', 'floor', {}, (S) => M.trayTable(S, { r: 0.38, h: 0.42 })),
  p('side', 'tables', 'Side table', 'floor', { $1: W('Top', 'oak'), $2: B('black', 'Stem') }, (S) => K.sideTable(S, { m: '$1', leg: '$2', r: 0.23, h: 0.52 }), { top: 0.52 }),
  p('dine4', 'tables', 'Dining table for four', 'floor', { $1: W('Top', 'oak'), $2: W('Legs', 'oak') }, (S) => { S.ext([0, 0.72, 0], roundRect(1.4, 0.85, 0.16), 0.04, '$1'); for (const a of [-1, 1]) for (const b of [-1, 1]) S.cyl([a * 0.55, 0.36, b * 0.3], 0.026, 0.72, '$2', { rb: 0.018, seg: 14 }); S.addCollider({ k: 'box', p: S.wp([0, 0.4, 0]), s: [1.4, 0.8, 0.85], q: [0, 0, 0, 1] }, true); }, { top: 0.76 }),
  p('dine6', 'tables', 'Dining table for six', 'floor', { $1: W('Top', 'walnut'), $2: W('Legs', 'walnut') }, (S) => { S.ext([0, 0.715, 0], roundRect(1.8, 0.92, 0.22, 8), 0.045, '$1'); for (const s of [-1, 1]) S.lathe([s * 0.56, 0, 0], [[0, 0], [0.17, 0], [0.165, 0.02], [0.095, 0.3], [0.115, 0.55], [0.2, 0.715], [0, 0.715]], '$2', { seg: 40, sc: [0.6, 1, 1.35] }); S.addCollider({ k: 'box', p: S.wp([0, 0.4, 0]), s: [1.8, 0.8, 0.92], q: [0, 0, 0, 1] }, true); }, { top: 0.76 }),
  p('dineRound', 'tables', 'Round dining table', 'floor', { $1: T('Top', 'terrazzo'), $2: B('black', 'Base') }, (S) => K.diningTable(S, { round: true, r: 0.58, top: '$1', leg: '$2' }), { top: 0.76 }),
  p('desk', 'tables', 'Desk', 'floor', { $1: W('Wood', 'oak'), $2: B('black', 'Legs') }, (S) => K.desk(S, { w: 1.4, d: 0.7, m: '$1', leg: '$2', drawers: '$1' }), { top: 0.745 }),
  p('desk2', 'tables', 'Desk for two', 'floor', { $1: W('Wood', 'walnut'), $2: W('Legs', 'walnut') }, (S) => K.desk(S, { w: 2.2, d: 0.72, m: '$1', leg: '$2' }), { top: 0.745 }),
  p('dresser', 'tables', 'Dressing table', 'floor', { $1: W('Wood', 'oak'), $2: F('Stool', 'blush'), $3: B() }, (S) => K.dresser(S, { w: 1.0, m: '$1', leg: '$3', mirror: true, mirrorFrame: '$3', stool: '$2' }), { top: 0.76 }),

  // --- chairs
  p('chairCane', 'chairs', 'Cane-back chair', 'floor', { $1: W('Wood', 'oak'), $2: F('Seat', 'cream') }, (S) => K.chair(S, { m: '$1', seat: '$2', style: 'cane' })),
  p('chairWish', 'chairs', 'Wishbone chair', 'floor', { $1: W('Wood', 'walnut'), $2: F('Seat', 'sand') }, (S) => K.chair(S, { m: '$1', seat: '$2', style: 'wishbone' })),
  p('chairBarrel', 'chairs', 'Barrel chair', 'floor', { $2: F('Fabric', 'cocoa'), $1: W('Legs', 'walnut') }, (S) => M.barrelChair(S, { m: '$1', fab: '$2' })),
  p('chairDeco', 'chairs', 'Channelled chair', 'floor', { $2: F('Fabric', 'navy'), $1: W('Legs', 'walnut') }, (S) => K.chair(S, { m: '$1', seat: '$2', style: 'deco' })),
  p('stool', 'chairs', 'Counter stool', 'floor', { $2: F('Seat', 'teal'), $1: B() }, (S) => K.stool(S, { h: 0.65, m: '$1', seat: '$2' })),
  p('office', 'chairs', 'Desk chair', 'floor', { $1: F('Fabric', 'oat') }, (S) => K.officeChair(S, { fab: '$1' })),
  p('gaming', 'chairs', 'Gaming chair', 'floor', { $1: F('Seat', 'teal'), $2: F('Sides', 'gold') }, (S) => K.officeChair(S, { gaming: true, fab: '$1', accent: '$2' })),

  // --- beds
  p('bedQ', 'beds', 'Queen bed, channelled', 'floor', { $1: F('Bed', 'oat'), $2: F('Duvet', 'cream'), $3: F('Throw', 'sage'), $4: W('Legs', 'oak') }, (S) => K.bed(S, { w: 1.53, l: 2.0, frame: '$1', head: '$1', headStyle: 'channel', hbW: 1.68, duvet: '$2', throw: '$3', cushion: '$3', pillow2: 'pillow2', leg: '$4' })),
  p('bedK', 'beds', 'King bed, winged', 'floor', { $1: F('Bed', 'navy'), $2: F('Duvet', 'cream'), $3: F('Throw', 'gold'), $4: B('brass', 'Legs') }, (S) => K.bed(S, { w: 1.83, l: 2.05, frame: '$1', head: '$1', headStyle: 'wing', hbW: 2.0, hbH: 1.3, duvet: '$2', throw: '$3', cushion: '$3', pillow2: 'pillow2', leg: '$4' })),
  p('bedW', 'beds', 'Queen bed, wooden', 'floor', { $1: W('Wood', 'walnut'), $2: F('Duvet', 'stripe'), $3: F('Throw', 'kilim') }, (S) => K.bed(S, { w: 1.53, l: 2.0, frame: '$1', head: '$1', hbW: 1.7, hbH: 0.95, duvet: '$2', throw: '$3', cushion: '$3', pillow2: 'pillow2', leg: '$1' })),
  p('bedR', 'beds', 'Round bed', 'floor', { $1: F('Bed', 'teal'), $2: F('Duvet', 'navy'), $3: F('Cushion', 'blush') }, (S) => S.at(0, 0, 1.28, -PI / 2, () => K.roundBed(S, { frame: '$1', duvet: '$2', cushion: '$3' }))),
  p('bed1', 'beds', 'Single bed', 'floor', { $1: W('Wood', 'ash'), $2: F('Duvet', 'seaglass'), $3: F('Throw', 'cream') }, (S) => K.bed(S, { w: 0.92, l: 1.92, frame: '$1', head: '$1', hbW: 1.0, hbH: 0.85, duvet: '$2', throw: '$3', pillow2: 'pillow2', leg: '$1' })),
  p('cot', 'beds', 'Cot', 'floor', { $1: W('Wood', 'white'), $2: F('Mattress', 'cream'), $3: F('Blanket', 'blush') }, cot),
  p('bedside', 'beds', 'Bedside table', 'floor', { $1: W('Wood', 'oak'), $2: B() }, (S) => K.bedside(S, { m: '$1', handle: '$2', lamp: false }), { top: 0.5 }),

  // --- storage
  p('console', 'storage', 'Floating TV console', 'floor', { $1: W('Wood', 'oak') }, (S) => K.console_(S, { w: 1.8, d: 0.42, h: 0.4, float: true, m: '$1', doors: 4, led: 'led' }), { top: 0.62, lm: 350 }),
  p('sideboard', 'storage', 'Fluted sideboard', 'floor', { $1: W('Wood', 'p-teal'), $2: T('Top', 'marble'), $3: B() }, (S) => K.console_(S, { w: 1.5, d: 0.42, h: 0.78, m: '$1', fluted: true, doors: 3, top: '$2', handle: '$3' }), { top: 0.805 }),
  p('wardrobe4', 'storage', 'Four-door wardrobe', 'floor', { $1: W('Doors', 'oak'), $2: B('brass', 'Handles') }, (S) => K.wardrobe(S, { w: 2.0, h: 2.4, m: '$1', doors: 4, handle: '$2' })),
  p('wardrobe2', 'storage', 'Two-door wardrobe', 'floor', { $1: W('Doors', 'white'), $2: B('brass', 'Handles') }, (S) => K.wardrobe(S, { w: 1.0, h: 2.4, m: '$1', doors: 2, handle: '$2' })),
  p('bookcase', 'storage', 'Bookcase', 'floor', { $1: W('Wood', 'oak') }, (S) => K.shelving(S, { w: 1.2, h: 2.1, m: '$1', rows: 5, cols: 2, seed: 5, objects: ['ceramic', 'legoRed'] })),
  p('glasscase', 'storage', 'Lit glass-door bookcase', 'floor', { $1: W('Wood', 'walnut') }, (S) => M.vitrineCase(S, { w: 1.3, h: 2.2, d: 0.34, cols: 3, m: '$1', objects: ['ceramic', 'glazeTeal'] }), { lm: 260 }),
  p('shoe', 'storage', 'Shoe cabinet in cane', 'floor', { $1: W('Wood', 'oak'), $2: T('Top', 'marble') }, (S) => K.shoeCabinet(S, { w: 1.2, h: 1.0, d: 0.36, m: '$1', cane: 'rattan', float: true, top: '$2' }), { top: 1.02 }),
  p('shelf', 'walls', 'Lit shelf with books', 'wall', { $1: W('Wood', 'oak') }, (S) => shelfOf(S, () => { const R = K.rng(12); K.books(S, -0.56, 0.12, 0.03, 0.2, R, ['book1', 'book2', 'book3', 'book4', 'book5']); K.vase(S, 0.38, 0.03, 0.12, { n: 2, h: 0.2 }); }), { y: 1.55, lm: 420 }),
  p('shelfBare', 'walls', 'Lit shelf, empty', 'wall', { $1: W('Wood', 'oak') }, (S) => shelfOf(S), { y: 1.5, top: 0.03, lm: 420 }),

  // --- lights
  p('lampFloor', 'lights', 'Floor lamp', 'floor', { $1: B() }, (S) => K.floorLamp(S, { m: '$1' }), { lm: 800, lamp: 'shade' }),
  p('lampArc', 'lights', 'Arc lamp', 'floor', { $1: B() }, arcLamp, { lm: 900, lamp: 'point' }),
  p('lampTable', 'lights', 'Table lamp', 'top', { $1: T('Base', 'quartz') }, (S) => K.tableLamp(S, 0, 0, 0, { lampBase: '$1' }), { lm: 450, lamp: 'shade' }),
  p('lanternTable', 'lights', 'Star lantern, table', 'top', {}, (S) => M.tableLantern(S, 0, 0, 0, 0.1), { lm: 420, lamp: 'point', fine: true }),
  p('pendLantern', 'lights', 'Star lantern, hanging', 'ceiling', {}, (S) => M.lantern(S, 0, 0, 0.17, 0.5), { lm: 1500, lamp: 'point', fine: true }),
  p('pendGlobe', 'lights', 'Globe pendant', 'ceiling', { $1: B() }, (S) => K.pendant(S, { shape: 'globe', r: 0.15, drop: 0.7, m: '$1' }), { lm: 900, lamp: 'point' }),
  p('pendPaper', 'lights', 'Paper lantern', 'ceiling', {}, (S) => paperLantern(S, 0, 0, 0.27, 0.5), { lm: 1000, lamp: 'point' }),
  p('pendDome', 'lights', 'Dome pendant', 'ceiling', { $1: B('copper', 'Shade') }, (S) => { S.cyl([0, 2.64, 0], 0.05, 0.02, '$1', { seg: 24 }); S.cyl([0, 2.25, 0], 0.004, 0.8, 'black', { seg: 6 }); S.lathe([0, 1.68, 0], [[0.23, 0], [0.225, 0.06], [0.16, 0.14], [0.05, 0.18], [0.02, 0.2], [0, 0.2]], '$1', { seg: 48 }); S.lathe([0, 1.68, 0], [[0, 0.17], [0.045, 0.165], [0.15, 0.13], [0.215, 0.058], [0.22, 0]], 'white', { seg: 48 }); S.sph([0, 1.78, 0], 0.035, 'lamp'); S.light('spot', [0, 1.74, 0], { t: [0, 0, 0] }); }, { lm: 900, lamp: 'spot', cone: 0.42 }),
  p('pendPleat', 'lights', 'Pleated pendant', 'ceiling', {}, (S) => M.pleatedPendant(S, 0, 0, { r: 0.2, h: 0.26, drop: 0.55 }), { lm: 800, lamp: 'shade' }),
  p('pendDisc', 'lights', 'Amber disc chandelier', 'ceiling', {}, (S) => M.discChandelier(S, 0, 0, { y: 2.05 }), { lm: 1300, lamp: 'point' }),
  p('chandelier', 'lights', 'Six-globe chandelier', 'ceiling', {}, (S) => chandelier(S), { lm: 1700, lamp: 'point' }),
  p('fan', 'lights', 'Ceiling fan with light', 'ceiling', { $1: W('Blades', 'oak'), $2: B('whitesteel', 'Body') }, (S) => K.ceilingFan(S, { m: '$2', blade: '$1', r: 0.65, light: true }), { lm: 1300, lamp: 'spot', cone: 0.12 }),
  p('can', 'lights', 'Ceiling spot', 'ceiling', { $1: B('whitesteel') }, (S) => M.can(S, 0, 0, { m: '$1' }), { lm: 650, lamp: 'spot', cone: 0.8 }),
  p('down1', 'lights', 'Downlight', 'ceiling', {}, (S) => { K.downlights(S, [[0, 0]]); S.light('spot', [0, 2.62, 0], { t: [0, 0, 0] }); }, { lm: 520, lamp: 'spot', cone: 0.72 }),
  p('down4', 'lights', 'Four downlights', 'ceiling', {}, (S) => { for (const x of [-0.8, 0.8]) for (const z of [-0.8, 0.8]) { K.downlights(S, [[x, z]]); S.light('spot', [x, 2.62, z], { t: [x, 0, z] }); } }, { lm: 500, lamp: 'spot', cone: 0.72 }),
  p('sconceGlobe', 'lights', 'Twin globe wall light', 'wall', {}, (S) => M.globePair(S, 0, 0), { y: 1.65, lm: 420, lamp: 'point' }),
  p('sconcePetal', 'lights', 'Glass petal wall light', 'wall', {}, (S) => M.capiz(S, 0, 0), { y: 1.65, lm: 320, lamp: 'point', K: 2300 }),
  p('sconceTulip', 'lights', 'Brass uplighter', 'wall', {}, (S) => M.tulip(S, 0, 0), { y: 1.6, lm: 520, lamp: 'point' }),
  p('strip', 'lights', 'LED strip, 1.5 m', 'wall', {}, (S) => S.bb('led', -0.75, 0, 0, 0.75, 0.014, 0.014), { y: 2.3, lm: 900 }),
  p('neon', 'lights', 'Neon sign', 'wall', {}, (S) => { S.bb('black', -0.62, -0.17, 0, 0.62, 0.17, 0.02); S.panel([0, 0, 0.022], 1.2, 0.3, 'neonSign'); }, { y: 1.6, lm: 260, glow: '#ffc56a' }),

  // --- the Titanic
  p('shipCase', 'titanic', 'Titanic in a museum case', 'floor', { $1: W('Cabinet', 'oak'), $2: B('brass', 'Trim'), $3: T('Top', 'marble') }, caseCabinet, { lm: 650 }),
  p('shipArch', 'titanic', 'Titanic in a horseshoe arch', 'floor', { $1: W('Cabinet', 'walnut'), $2: ['Arch', 'wall', 'cream'], $3: T('Top', 'rosso') }, archNiche, { lm: 650 }),
  p('shipBox', 'titanic', 'Titanic in a glass box', 'top', { $1: W('Base', 'ebony'), $2: B() }, (S) => vitrine(S, { free: true, L: 1.5, W: 0.36, H: 0.58, y0: 0, frame: '$2', deck: '$1', lid: false })),
  p('ship', 'titanic', 'Titanic on its stands', 'top', {}, (S) => titanic(S, {})),
  p('wheel', 'titanic', 'Ship’s wheel', 'wall', {}, (S) => shipWheel(S, 0, 0, 0), { y: 1.6 }),

  // --- decor
  p('rug', 'decor', 'Rug, 2.4 by 1.7 m', 'rug', { $1: ['Pattern', 'rug', 'persian'] }, (S) => K.rug(S, 2.4, 1.7, '$1')),
  p('rugL', 'decor', 'Large rug, 3 by 2.4 m', 'rug', { $1: ['Pattern', 'rug', 'oat'] }, (S) => K.rug(S, 3.0, 2.4, '$1')),
  p('rugRound', 'decor', 'Round rug, 2 m', 'rug', { $1: ['Pattern', 'rug', 'deco'] }, (S) => K.rug(S, 2.0, 2.0, '$1', { round: true })),
  p('runner', 'decor', 'Runner, 2.4 m', 'rug', { $1: ['Pattern', 'rug', 'kilim'] }, (S) => K.rug(S, 2.4, 0.75, '$1')),
  p('fig', 'decor', 'Tall fig tree', 'floor', { $1: T('Pot', 'travertine') }, (S) => K.plant(S, { kind: 'fig', h: 1.9, pot: '$1', seed: 33 })),
  p('fig2', 'decor', 'Money tree', 'floor', { $1: T('Pot', 'black') }, (S) => K.plant(S, { kind: 'fig', h: 1.55, pot: '$1', seed: 6, potR: 0.16 })),
  p('calathea', 'decor', 'Calathea', 'top', { $1: T('Pot', 'quartz') }, (S) => K.plant(S, { kind: 'monstera', h: 0.62, potH: 0.2, potR: 0.12, spread: 0.56, pot: '$1', seed: 3 })),
  p('anthurium', 'decor', 'Anthurium', 'top', { $1: T('Pot', 'travertine') }, (S) => K.plant(S, { kind: 'anthurium', h: 0.66, potH: 0.2, potR: 0.12, pot: '$1', seed: 2 })),
  p('succulent', 'decor', 'Little succulent', 'top', {}, (S) => K.smallPlant(S, 0, 0, 0, { h: 0.24 })),
  p('vase', 'decor', 'Vase with eucalyptus', 'top', { $1: T('Vase', 'quartz') }, (S) => K.vase(S, 0, 0, 0, { n: 4, h: 0.24, branches: true, m: '$1' })),
  p('urn', 'decor', 'Clay urn with branches', 'floor', {}, (S) => M.urn(S, 0, 0, 0, { h: 0.56, bh: 0.7, seed: 7 })),
  p('tea', 'decor', 'Mint tea', 'top', {}, (S) => { S.lathe([0, 0, 0], [[0, 0], [0.2, 0], [0.225, 0.022], [0.22, 0.024], [0.196, 0.006], [0, 0.005]], 'brass', { seg: 48 }); M.tea(S, 0, 0.006, 0, 0.24); }),
  p('tagine', 'decor', 'Tagine', 'top', {}, (S) => M.tagine(S, 0, 0, 0, { r: 0.15 })),
  p('bowl', 'decor', 'Bowl of limes', 'top', { $1: T('Bowl', 'quartz') }, (S) => K.bowl(S, 0, 0, 0, { r: 0.14, m: '$1', fruit: true })),
  p('books', 'decor', 'Stack of books', 'top', {}, (S) => { for (const [w, d, y, a, m] of [[0.21, 0.28, 0.014, 0.1, 'book1'], [0.19, 0.25, 0.042, -0.08, 'book2'], [0.17, 0.23, 0.067, 0.2, 'book3']]) S.box([0, y, 0], [w, 0.026, d], m, { rot: [0, a, 0] }); }),
  p('chess', 'decor', 'Chess set', 'top', {}, (S) => S.asset('chess_set', [0, 0, 0], { h: 0.085 })),
  p('legoLight', 'decor', 'LEGO lighthouse', 'top', {}, (S) => K.lego(S, 0, 0, 0, 'lighthouse', { ry: 0, u: 0.022 })),
  p('legoBoat', 'decor', 'LEGO boat', 'top', {}, (S) => K.lego(S, 0, 0, 0, 'boat', { ry: 0, u: 0.022 })),
  p('legoRocket', 'decor', 'LEGO rocket', 'top', {}, (S) => K.lego(S, 0, 0, 0, 'rocket', { ry: 0, u: 0.022 })),
  p('legoHouse', 'decor', 'LEGO house', 'top', {}, (S) => K.lego(S, 0, 0, 0, 'house', { ry: 0, u: 0.022 })),
  p('monitor', 'decor', 'Monitor on an arm', 'top', {}, (S) => S.at(0, -0.745, 0, 0, () => armMonitor(S, 0, 0.28, 0.72)), { lm: 60, glow: '#9fc4ff' }),
  p('keyboard', 'decor', 'Keyboard and mouse', 'top', {}, (S) => S.at(-0.08, -0.745, -0.07, 0, () => K.keyboard(S, 0, 0))),
  p('pc', 'decor', 'PC tower', 'floor', {}, (S) => K.pcTower(S, 0, 0), { lm: 40, glow: '#7a5cff' }),
  p('robot', 'decor', 'Robot vacuum', 'floor', {}, (S) => { S.bb('white', -0.08, 0, 0, 0.08, 0.12, 0.08, { soft: 0.02 }); S.cyl([0, 0.05, 0.27], 0.17, 0.09, 'white', { seg: 40, soft: 0.02 }); S.cyl([0, 0.1, 0.27], 0.05, 0.02, 'black', { seg: 28 }); }),
  p('screen', 'decor', 'Lattice screen', 'floor', { $1: W('Wood', 'walnut') }, (S) => { M.lattice(S, -0.55, 0.05, 0.55, 2.05, { m: '$1', pitch: 0.085, t: 0.018, frame: 0.05 }); for (const s of [-1, 1]) S.bb('$1', s * 0.5 - 0.03, 0, -0.16, s * 0.5 + 0.03, 0.05, 0.18, { col: true }); }),
  p('arch', 'decor', 'Plaster arch', 'floor', { $1: ['Plaster', 'wall', 'clay'], $2: B('brass', 'Trim') }, (S) => M.archPanel(S, { w: 1.24, h: 2.65, ow: 0.94, spring: 1.36, t: 0.14, m: '$1', trim: '$2', col: true })),

  // --- on the wall
  p('tv', 'walls', 'TV, 65 inch', 'wall', {}, (S) => K.tv(S, { w: 1.45, y: 0 }), { y: 1.15, lm: 240, glow: '#8fb4e6', off: true }),
  p('picWide', 'walls', 'Framed picture, wide', 'wall', { $1: ['Picture', 'art', 'sunset'], $2: W('Frame', 'oak') }, (S) => K.frame(S, 1.2, 0.68, '$1', { frame: '$2', mat: 0.05 }), { y: 1.55 }),
  p('picTall', 'walls', 'Framed picture, tall', 'wall', { $1: ['Picture', 'art', 'arches'], $2: W('Frame', 'oak') }, (S) => K.frame(S, 0.6, 0.76, '$1', { frame: '$2', mat: 0.05 }), { y: 1.55 }),
  p('tapestry', 'walls', 'Tapestry in a bobbin frame', 'wall', { $1: ['Picture', 'art', 'tapestry'], $2: W('Frame', 'walnut') }, (S) => M.bobbinFrame(S, 1.5, 1.0, 0, { r: 0.022, art: '$1', m: '$2' }), { y: 1.6 }),
  p('mirrorRound', 'walls', 'Round mirror', 'wall', { $1: B() }, (S) => { S.cyl([0, 0, 0.012], 0.38, 0.024, '$1', { rot: [PI / 2, 0, 0], seg: 56 }); S.cyl([0, 0, 0.025], 0.365, 0.004, 'mirror', { rot: [PI / 2, 0, 0], seg: 56 }); }, { y: 1.55 }),
  p('mirrorArch', 'walls', 'Arched mirror', 'wall', { $1: W('Frame', 'oak') }, (S) => { M.archShape(S, { w: 0.72, spring: 1.45, style: 'round', t: 0.025, m: '$1' }); M.archShape(S, { w: 0.66, spring: 1.45, y: 0.03, style: 'round', t: 0.004, z: 0.0255, m: 'mirror' }); }, { y: 0.12 }),
  p('mirrorBobbin', 'walls', 'Bobbin mirror', 'wall', { $1: W('Frame', 'walnut') }, (S) => M.bobbinFrame(S, 0.6, 1.2, 0, { m: '$1' }), { y: 1.4 }),
  p('mirrorSun', 'walls', 'Sunburst mirror', 'wall', {}, (S) => sunburstMirror(S), { y: 1.6 }),
  p('slats', 'walls', 'Timber slats, 1.2 m', 'wall', { $1: W('Wood', 'oak') }, (S) => K.slats(S, '$1', -0.6, 0, 0.6, 2.62, { back: '$1', pitch: 0.06, w: 0.032 }), { y: 0 }),
  p('aircon', 'walls', 'Air-conditioner', 'wall', {}, (S) => K.aircon(S, { y: 0, w: 0.86 }), { y: 2.2 }),
  p('curtainSheer', 'walls', 'Sheer curtains', 'window', { $2: B('whitesteel', 'Rail') }, (S) => curtainPair(S, 'sheer', 0), { mats: { sheer: { c: '#f6f1e8', r: 1, o: 0.72, glass: true, ds: true } } }),
  p('curtainOpen', 'walls', 'Curtains, tied back', 'window', { $1: F('Fabric', 'sand'), $2: B('brass', 'Rail') }, (S) => curtainPair(S, '$1', 0.9)),
  p('curtainShut', 'walls', 'Curtains, drawn', 'window', { $1: F('Fabric', 'sand'), $2: B('brass', 'Rail') }, (S) => curtainPair(S, '$1', 0)),
  p('blind', 'walls', 'Roller blind', 'window', { $1: F('Fabric', 'cream'), $2: W('Rail', 'oak') }, (S) => K.blind(S, 1.8, 2.3, '$1', { drop: 0.75, box: '$2' })),
  p('blindSlat', 'walls', 'Wooden blind', 'window', { $1: W('Slats', 'oak') }, (S) => K.blind(S, 1.8, 2.3, 'slatBlind', { drop: 0.9, box: '$1' })),

  // --- kitchen
  p('kBase', 'kitchen', 'Base cabinets, 1.2 m', 'floor', { $1: W('Fronts', 'oak'), $2: T('Top', 'marble'), $3: B('brass', 'Handles') }, (S) => S.at(-0.6, 0, 0, 0, () => K.baseRun(S, 1.2, { body: '$1', top: '$2', handle: '$3' })), { top: 0.9 }),
  p('kSink', 'kitchen', 'Sink cabinet, 1.2 m', 'floor', { $1: W('Fronts', 'oak'), $2: T('Top', 'marble'), $3: B('brass', 'Tap and handles') }, (S) => S.at(-0.6, 0, 0, 0, () => { K.baseRun(S, 1.2, { body: '$1', top: '$2', handle: '$3' }); K.sink(S, 0.6, { tap: '$3' }); })),
  p('kHob', 'kitchen', 'Induction hob and hood, 0.9 m', 'floor', { $1: W('Fronts', 'oak'), $2: T('Top', 'marble'), $3: B('brass', 'Handles and hood') }, (S) => S.at(-0.45, 0, 0, 0, () => { K.baseRun(S, 0.9, { body: '$1', top: '$2', handle: '$3' }); K.hob(S, 0.45, { hood: '$3' }); })),
  p('kWall', 'kitchen', 'Wall cabinets, 1.2 m', 'wall', { $1: W('Fronts', 'white') }, (S) => S.at(-0.6, 0, 0, 0, () => K.wallRun(S, 1.2, { body: '$1', y0: 0, y1: 0.8, led: 'led' })), { y: 1.55, lm: 480 }),
  p('kTower', 'kitchen', 'Oven tower', 'floor', { $1: W('Cabinet', 'oak') }, (S) => K.ovenTower(S, { body: '$1', h: 2.3 })),
  p('fridge', 'kitchen', 'Fridge', 'floor', { $1: W('Doors', 'white'), $2: B('chrome', 'Handles') }, (S) => K.fridge(S, { w: 0.78, h: 1.9, m: '$1', handle: '$2' })),
  p('island', 'kitchen', 'Kitchen island, 1.8 m', 'floor', { $1: W('Body', 'p-sage'), $2: T('Top', 'travertine'), $3: B('brass', 'Foot rail') }, (S) => { S.bb('black', -0.82, 0, -0.26, 0.82, 0.09, 0.34); S.bb('$1', -0.86, 0.09, -0.3, 0.86, 0.87, 0.38, { col: true }); K.flutes(S, '$1', -0.85, 0.1, 0.38, 0.85, 0.86, 0.045, 0.02); S.bb('$2', -0.9, 0.87, -0.34, 0.9, 0.91, 0.68, { col: true }); S.rod([-0.8, 0.22, 0.46], [0.8, 0.22, 0.46], 0.012, '$3', { seg: 12 }); for (const x of [-0.7, 0, 0.7]) S.rod([x, 0.22, 0.38], [x, 0.22, 0.46], 0.009, '$3', { seg: 8 }); }, { top: 0.91 }),
  p('washer', 'kitchen', 'Washer and dryer', 'floor', {}, (S) => K.washerStack(S, {})),

  // --- bath
  p('vanity', 'bath', 'Vanity and mirror', 'floor', { $1: W('Cabinet', 'oak'), $2: T('Top', 'marble'), $3: B('brass', 'Tap and mirror') }, (S) => K.vanity(S, { w: 0.8, body: '$1', top: '$2', roundMirror: true, mirrorFrame: '$3', tap: '$3' })),
  p('toilet', 'bath', 'Toilet', 'floor', {}, (S) => K.toilet(S)),
  p('shower', 'bath', 'Shower with glass', 'floor', { $1: B() }, shower, { flip: true }),
  p('bathtub', 'bath', 'Freestanding bath', 'floor', { $1: B('brass', 'Tap') }, (S) => K.bathtub(S, { tap: '$1' })),
  p('towel', 'bath', 'Towel rail', 'wall', { $1: B(), $2: F('Towel', 'cream') }, (S) => S.at(0, -0.9, 0, 0, () => K.towelRail(S, { m: '$1', towel: '$2' })), { y: 0.95 }),

  // --- cats
  p('catCurl', 'cats', 'Sleeping cat', 'top', { $1: ['Fur', 'fur', 'ginger'] }, (S) => K.cat(S, 0, 0, 0, '$1', 0)),
  p('catLoaf', 'cats', 'Loafing cat', 'top', { $1: ['Fur', 'fur', 'grey'] }, (S) => K.cat(S, 0, 0, 0, '$1', -PI / 2, { pose: 'loaf' })),
  p('cattree', 'cats', 'Cat tree', 'floor', { $1: W('Wood', 'oak'), $2: F('Beds', 'stone') }, (S) => K.catTree(S, { m: '$1', pad: '$2', h: 1.6 }), { top: 1.69 }),
  p('catshelf', 'cats', 'Cat shelf', 'wall', { $1: W('Wood', 'oak'), $2: F('Pad', 'stone') }, (S) => K.catShelf(S, 0.6, 0, '$1', '$2'), { y: 1.7, top: 0.05 }),
  p('cathouse', 'cats', 'Cat cubby', 'wall', { $1: W('Wood', 'oak') }, (S) => catHouse(S, 0, 0, 0, '$1'), { y: 1.9, top: 0.34 }),
  p('litter', 'cats', 'Litter box', 'floor', {}, (S) => K.litterBox(S)),

  // --- prayer
  p('sejadah', 'prayer', 'Prayer mat', 'rug', { $1: ['Pattern', 'rug', 'songket'] }, (S) => S.bb('$1', -0.35, 0.002, -0.6, 0.35, 0.014, 0.6), { layer: 2 }),
  p('niche', 'prayer', 'Lantern niche', 'floor', { $1: ['Plaster', 'wall', 'cream'] }, niche, { lm: 260, lamp: 'point', fine: true }),
  p('prayerbench', 'prayer', 'Low bench with mats', 'floor', { $1: W('Wood', 'oak'), $2: ['Mats', 'rug', 'songket'] }, (S) => { S.bb('$1', -0.45, 0, 0, 0.45, 0.42, 0.32, { col: true }); S.bb('$1', -0.44, 0.01, 0.32, 0.44, 0.41, 0.33); S.cyl([0.18, 0.47, 0.16], 0.05, 0.46, '$2', { rot: [0, 0, PI / 2], seg: 24 }); S.bb('$2', -0.38, 0.42, 0.05, -0.12, 0.46, 0.27); }, { top: 0.42 }),
];
