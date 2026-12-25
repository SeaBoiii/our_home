// Beginnings for the builder that are not one of the designs: the looks of the
// six in finishes anybody can use, an empty flat, and one with the big pieces in.

// rooms: wall and floor for each room, dry being every room not named. finish:
// what the changeable parts of the furniture become, first choice first.
export const PALETTES = [
  { id: 'field-notes', name: 'Field Notes', chips: ['#f1eadf', '#c9a57c', '#214a3c', '#a9b59c'], door: 'oak',
    rooms: { dry: ['ivory', 'oak'], bed2: ['sage', 'oak'], kitchen: ['white', 'terrazzo'], bath1: ['sagetile', 'terrazzo'], bath2: ['sagetile', 'terrazzo'], yard: ['white', 'terrazzo'], shelter: ['white', 'terrazzo'] },
    finish: { cloth: ['oat', 'forest', 'cream', 'sage'], wood: ['oak', 'ash'], metal: ['brass'], stone: ['terrazzo', 'marble'], wall: ['forest'], rug: ['oat', 'sage'], art: ['sunset', 'triangle', 'laps'] } },
  { id: 'white-star', name: 'White Star', chips: ['#182c3c', '#6a4028', '#c09145', '#efe8dc'], door: 'mahogany',
    rooms: { dry: ['cream', 'darkherring'], master: ['navy', 'darkherring'], bed3: ['walnutpanel', 'darkherring'], kitchen: ['white', 'checker'], bath1: ['tealtile', 'checker'], bath2: ['whitetile', 'checker'], yard: ['white', 'checker'], shelter: ['white', 'checker'] },
    finish: { cloth: ['navy', 'gold', 'cream', 'teal'], wood: ['walnut', 'mahogany'], metal: ['brass'], stone: ['marble', 'black'], wall: ['fans'], rug: ['deco', 'persian'], art: ['blueprint', 'monogram', 'triangle'] } },
  { id: 'summer-triangle', name: 'Summer Triangle', chips: ['#e3c0b6', '#1f5360', '#a5713d', '#f6f4ef'], door: 'white',
    rooms: { dry: ['white', 'ash'], master: ['blush', 'ash'], bed2: ['sky', 'ash'], bed3: ['teal', 'ash'], kitchen: ['white', 'terrazzo'], bath1: ['whitetile', 'terrazzo'], bath2: ['whitetile', 'terrazzo'], yard: ['white', 'terrazzo'], shelter: ['white', 'terrazzo'] },
    finish: { cloth: ['blush', 'teal', 'cream', 'navy'], wood: ['teak', 'white'], metal: ['brass'], stone: ['terrazzo', 'quartz'], wall: ['navy'], rug: ['songket', 'sage'], art: ['triangle', 'player2', 'sunset'] } },
  { id: 'shoreline', name: 'Shoreline', chips: ['#e0d1b8', '#dcc8a6', '#8fb3ae', '#efe6d6'], door: 'ash',
    rooms: { dry: ['sand', 'ash'], master: ['cream', 'ash'], kitchen: ['cream', 'travertine'], bath1: ['whitetile', 'travertine'], bath2: ['whitetile', 'travertine'], yard: ['white', 'travertine'], shelter: ['white', 'travertine'] },
    finish: { cloth: ['cream', 'seaglass', 'sand', 'oat'], wood: ['ash', 'white'], metal: ['whitesteel', 'brass'], stone: ['travertine', 'quartz'], wall: ['sand'], rug: ['oat', 'stripes'], art: ['shore', 'mountains', 'sunset'] } },
  { id: 'bayshore-residence', name: 'Bayshore Residence', chips: ['#f1eadf', '#c9a57c', '#9aaa8c', '#e6dacb'], door: 'oak',
    rooms: { dry: ['ivory', 'stone'], master: ['greige', 'oak'], bed2: ['ivory', 'oak'], bed3: ['ivory', 'oak'], bath1: ['sagetile', 'stone'], bath2: ['sagetile', 'stone'] },
    finish: { cloth: ['oat', 'sage', 'cream', 'sand'], wood: ['oak'], metal: ['black', 'brass'], stone: ['travertine', 'quartz'], wall: ['sage'], rug: ['sage', 'oat'], art: ['shore', 'arches', 'sunset'] } },
  { id: 'harbour-riad', name: 'Harbour Riad', chips: ['#8c4d34', '#6a4028', '#11525f', '#eee2cd'], door: 'walnut',
    rooms: { dry: ['cream', 'stone'], master: ['cream', 'herringbone'], bed2: ['terracotta', 'darkherring'], bed3: ['teal', 'darkherring'], kitchen: ['cream', 'star'], bath1: ['tealtile', 'sagetile'], bath2: ['clay', 'sagetile'], yard: ['white', 'stone'], shelter: ['white', 'stone'] },
    finish: { cloth: ['caramel', 'kilim', 'olive', 'rust'], wood: ['walnut', 'mahogany'], metal: ['brass', 'copper'], stone: ['rosso', 'marble'], wall: ['cream'], rug: ['persian', 'kilim', 'berber'], art: ['tapestry', 'arches', 'triangle'] } },
];

// piece, x, z, turn in degrees, then anything else worth saying
const at = (i, x, z, deg = 0, o = {}) => ({ i, x, z, y: 0, r: (deg * Math.PI) / 180, ...o });
const pair = (i, x, zs, deg, o) => zs.map((z) => at(i, x, z, deg, o));
const BARE = { dry: ['white', 'concrete'], kitchen: ['white', 'stone'], bath1: ['whitetile', 'stone'], bath2: ['whitetile', 'stone'], yard: ['white', 'stone'], shelter: ['white', 'concrete'] };
const rooms = (set) => Object.fromEntries(['living', 'kitchen', 'master', 'bed2', 'bed3', 'bath1', 'bath2', 'foyer', 'yard', 'shelter'].map((z) => { const [w, f] = set[z] ?? set.dry; return [z, { wall: `wall/${w}`, floor: `floor/${f}` }]; }));

// what nobody would call decorating
const fixed = [
  at('fridge', 9.345, 6.8, -90), at('kSink', 9.345, 7.81, -90), at('kWall', 9.347, 7.81, -90, { y: 1.55 }), at('kHob', 7.925, 8.955, 180), at('washer', 6.36, 6.67, 0),
  at('shower', 1.995, 6.04, 90), at('vanity', 4.235, 5.29, -90), at('toilet', 3.3, 6.545, 180), at('vanity', 4.785, 4.845, 0), at('shower', 4.365, 6.04, 90), at('toilet', 5.72, 6.545, 180),
  at('can', 8.35, 7.0), at('can', 8.35, 8.1), at('can', 3.2, 5.7), at('can', 5.25, 5.7), at('can', 6.7, 7.8), at('can', 5.6, 4.15), at('can', 10.5, 6.2),
];
const big = [
  at('sofa3', 12.985, 3.5, -90), at('console', 9.465, 2.6, 90), at('tv', 9.463, 2.6, 90, { y: 1.15 }), at('coffeeOval', 11.2, 3.5, 90), at('down4', 11.1, 3.4),
  at('bench', 6.92, 5.2, 90), at('dine4', 7.54, 5.2, 90), ...pair('chairCane', 8.12, [4.86, 5.54], -90), at('pendGlobe', 7.54, 5.2), at('shoe', 9.645, 7.0, 90),
  at('bedQ', 0.375, 1.9, 90), ...pair('bedside', 0.375, [0.72, 3.08], 90), at('wardrobe4', 1.5, 4.695, 180), at('fan', 2.0, 2.0),
  at('bed1', 6.275, 1.0, -90), at('bookcase', 4.62, 3.445, 180), at('can', 4.8, 1.9), at('desk2', 9.345, 1.75, -90), ...pair('gaming', 8.34, [1.2, 2.3], 90), at('can', 7.8, 1.9),
];
export const STARTS = [
  { id: 'empty', name: 'An empty flat', line: 'White walls and bare screed. Everything is up to you.', flat: { rooms: rooms(BARE) } },
  { id: 'basics', name: 'The big pieces', line: 'Beds, sofa, kitchen and wardrobes in place. The Titanic is still in its box.', flat: { rooms: rooms(PALETTES[4].rooms), door: 'wood/oak', items: [...fixed, ...big] } },
];
