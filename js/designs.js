// Everything the site says about the five designs, and where to stand in them.
// Shared by the pages, the walkthrough and the Blender photographs.
//
// Rooms: from/to are plan pixels (camera and target), lens in mm, sh is lens
// shift, clip lets the camera stand just behind a wall. stand/look override
// the spot used in the walkthrough. pin marks the room on the plan.
const SAME = {
  living: { from: [1232, 905], to: [1357, 560], lens: 21 },
  master: { from: [631, 684], to: [440, 500], lens: 18 },
  bed2: { from: [892, 680], to: [690, 440], lens: 19 },
  bed3: { from: [962, 682], to: [1085, 455], lens: 18 },
};
const room = (id, name, note, pin, cam = {}) => ({ id, name, note, pin, ...(SAME[id] ?? {}), ...cam });

export const SAME_ROOMS = [['living', 'Living room'], ['master', 'Main bedroom'], ['bed2', 'Bedroom 2'], ['bed3', 'Bedroom 3']];

export const DESIGNS = [
  {
    id: 'field-notes', key: 'd1', name: 'Field Notes',
    line: 'Warm ivory, light oak and forest green. Nothing hacked.',
    lede: 'Every wall stays where HDB put it. Forest green and oak run through the flat, and your wedding teal is saved for one wall: the Titanic, in a lit case, straight ahead as you open the front door.',
    facts: [['Walls', 'As built'], ['Bedrooms', '3'], ['Titanic', 'Dining wall, facing the door'], ['Best for', 'Moving in soonest']],
    palette: [['Warm ivory', 'wall'], ['Light oak', 'oak'], ['Forest green', 'green'], ['Teal-navy', 'navy'], ['Terrazzo', 'terrazzo'], ['Green zellige', 'greenTile']],
    rooms: [
      room('living', 'Living room', 'Bouclé sofa, a Kallang sunset over it, and a cat tree by the window.', [1340, 660]),
      room('titanic', 'The Titanic', 'A navy fluted cabinet on the dining wall. It faces the front door, so it is the first thing you see.', [1100, 722], { from: [1118, 915], to: [1098, 705], lens: 29, h: 1.35, sh: 0, key: 0.16, clip: 0.6, stand: [1120, 800] }),
      room('kitchen', 'Kitchen', 'Forest green fronts, pale stone and open oak shelves.', [1095, 1070], { from: [1062, 905], to: [1110, 1180], lens: 20 }),
      room('master', 'Main bedroom', 'The Summer Triangle hangs over the bed: Vega for Nurul, Altair for Aleem.', [510, 560]),
      room('bed2', 'Quiet room', 'Prayer corner, reading chair and a daybed for guests.', [780, 550]),
      room('bed3', 'Player Two room', 'Two desks side by side, and a loveseat for whoever is watching.', [1050, 550]),
      room('bath', 'Master bath', 'Green zellige in the shower, brass everywhere else.', [625, 890], { from: [714, 950], to: [530, 893], lens: 16, h: 1.4 }),
    ],
    removed: [], added: [],
    changes: ['No wall works at all: furniture, carpentry and lighting only.'],
    checks: ['The prayer corner assumes the top of the plan is north. Check the qibla on site.', 'Carpentry to price: Titanic cabinet, TV wall, kitchen, wardrobe, shoe cabinet.'],
  },
  {
    id: 'white-star', key: 'd2', name: 'White Star',
    line: 'A 1912 ocean liner in walnut and velvet, with a secret room.',
    lede: 'Bedroom 2 folds into the master as a dressing lounge, and the master bath gains a freestanding tub. Bedroom 3 becomes The Bridge, reached through a bookcase in the dining room library. The Titanic sails in a glass opening between The Bridge and the lounge, so both rooms see it.',
    facts: [['Walls', 'Two moved, one opened'], ['Bedrooms', '1, plus The Bridge'], ['Titanic', 'In the wall between two rooms'], ['Best for', 'Two people, no spare room']],
    palette: [['Walnut', 'walnut'], ['Navy velvet', 'navyVelvet'], ['Parquet', 'parquet'], ['Checker marble', 'checker'], ['Deco paper', 'decoPanel'], ['Teal tile', 'tealTile']],
    rooms: [
      room('living', 'The lounge', 'Velvet, wicker and palms, arranged for talking and for the ship.', [1350, 660]),
      room('titanic', 'The Titanic', 'Seen from the lounge here. The Bridge sees it from the other side.', [1186, 610], { from: [1424, 600], to: [1190, 612], lens: 31, h: 1.3, sh: 0, key: 0.18, stand: [1300, 612] }),
      room('library', 'The library', 'One bay of the bookcase is a door. Pull the red book.', [965, 745], { from: [1184, 806], to: [985, 712], lens: 20, h: 1.4, stand: [1100, 790] }),
      room('bed3', 'The Bridge', 'Desk, big screen and a leather sofa under the Titanic.', [1050, 550]),
      room('master', 'Main bedroom', 'A winged velvet headboard, open to the dressing lounge.', [510, 560]),
      room('bed2', 'Dressing lounge', 'Walnut wardrobes, an island, and a brass qibla line in the floor.', [780, 550], { from: [632, 640], to: [832, 512], lens: 19 }),
      room('bath', 'Spa bath', 'The tub sits where the old wardrobe was.', [490, 750], { from: [599, 782], to: [440, 734], lens: 16, h: 1.5, sh: -0.13, key: 0.3, stand: [594, 806], look: [440, 738], tilt: -0.4 }),
    ],
    removed: [[640, 413, 648, 690], [640, 688, 735, 700], [523, 800, 600, 812], [1180, 536, 1190, 684]],
    added: [[815, 688, 906, 700], [378, 690, 600, 700], [600, 690, 610, 800]],
    changes: ['The wall between the master and bedroom 2 comes down, and bedroom 2’s corridor door is sealed.', 'The master bath extends into the old wardrobe corner, 2.5 × 1.1 m, for the tub.', 'Bedroom 3 is entered through the bookcase.', 'A 1.6 m glass opening for the Titanic between bedroom 3 and the living room.'],
    checks: ['Removing partitions needs an HDB permit and an HDB-registered contractor.', 'HDB often refuses to extend a bathroom over a dry area. Ask about the tub first.', 'The TV lives in The Bridge, so the lounge has none.'],
  },
  {
    id: 'summer-triangle', key: 'd3', name: 'Summer Triangle',
    line: 'Star ceilings, a teak deck and an iceberg that misses.',
    lede: 'Vega, Altair and Deneb cross the ceilings. Bedroom 3 opens up into a raised teak deck for stargazing, and the Titanic gets an island of its own over a glowing sea. Dinner is yakiniku, like the first time you met.',
    facts: [['Walls', 'Bedroom 3 removed'], ['Bedrooms', '1, plus a game room'], ['Titanic', 'On its own island'], ['Best for', 'Dreaming']],
    palette: [['Star terrazzo', 'starFloor'], ['Teak', 'teak'], ['Teal lacquer', 'tealLac'], ['Blush lacquer', 'blushLac'], ['Blush zellige', 'blushZel'], ['Songket', 'sejadah']],
    rooms: [
      room('living', 'Living room', 'Kallang at golden hour behind the screen, and a cat highway above it.', [1370, 680]),
      room('titanic', 'The Crossing', 'The Titanic sails its own island over a glowing sea. The iceberg misses.', [1080, 722], { from: [1192, 872], to: [1072, 715], lens: 25, h: 1.45, sh: -0.02, stand: [1190, 850] }),
      room('bed3', 'Stargazing deck', 'Telescope, floor cushions and an egg chair where bedroom 3 was.', [1050, 540], { h: 1.55, to: [1105, 470] }),
      room('dining', 'Yakiniku table', 'A grill set into the table, with a copper hood over it.', [1095, 885], { key: 0.2, from: [1312, 874], to: [1062, 834], lens: 24 }),
      room('bed2', 'Player Two', 'His and hers rigs, a racing seat, and a floor made of lava.', [780, 550]),
      room('master', 'Main bedroom', 'A round bed under the Summer Triangle.', [510, 560]),
    ],
    removed: [[1010, 688, 1190, 700], [1180, 530, 1190, 688], [918, 688, 1010, 700]],
    added: [],
    changes: ['Bedroom 3 is taken down and becomes a deck raised 30 cm.', 'Bedroom 2’s corridor wall becomes black-framed glass.', 'The Titanic’s island stands where the old wall was.'],
    checks: ['Going down to two rooms hurts resale value.', 'Removing walls and adding the glass one needs an HDB permit.', 'The deck and star ceilings are carpentry, so price them early.'],
  },
  {
    id: 'shoreline', key: 'd4', name: 'Shoreline',
    line: 'A calm, sandy beach house with one big room to sleep, work and pray.',
    lede: 'Limewash, pale oak, linen and sea-glass. The master and bedroom 2 become one 6 m room with a desk for two and space to pray side by side. You eat at a kitchen island, and the cats get a playground above the TV.',
    facts: [['Walls', 'One removed'], ['Bedrooms', '2'], ['Titanic', 'At the front door'], ['Best for', 'Working from home together']],
    palette: [['Limewash', 'wall'], ['Whitewashed oak', 'oakFloor'], ['Sand plaster', 'limeDeep'], ['Travertine', 'travFloor'], ['Sea-glass tile', 'seaTile'], ['Cane', 'rattan']],
    rooms: [
      room('living', 'Living room', 'An 85-inch screen, surround sound, and a cat playground over it.', [1350, 660]),
      room('titanic', 'The Titanic', 'In the foyer, where no direct sun can fade it.', [1225, 990], { from: [1352, 935], to: [1212, 1000], lens: 25, h: 1.35, sh: 0, stand: [1318, 965] }),
      room('island', 'Island and kitchen', 'Eat at the island. The fridge, oven and robot vacuum stay in the kitchen.', [1070, 850], { from: [968, 768], to: [1190, 880], lens: 20 }),
      room('master', 'Main bedroom', 'The bed end of the big room.', [510, 560]),
      room('bed2', 'Work and prayer', 'A desk for two, and two sejadah on the qibla line.', [780, 550], { from: [586, 636], to: [880, 500], lens: 20 }),
      room('bed3', 'Bedroom 3', 'Kept simple, and ready for a child later.', [1050, 550], { from: [1002, 684], to: [1085, 455] }),
      room('bath', 'Master bath', 'Exactly as built, in sand and sea-glass.', [625, 890], { from: [714, 950], to: [530, 893], lens: 16, h: 1.4 }),
    ],
    removed: [[640, 413, 648, 690]],
    added: [[815, 688, 906, 700]],
    changes: ['The wall between the master and bedroom 2 comes down, and bedroom 2’s corridor door is sealed.', 'Both bathrooms stay exactly as built.', 'The old fridge space by the dining area is left open.'],
    checks: ['One partition comes down, so you need an HDB permit, but no wet-area work.', 'The prayer space assumes the top of the plan is north. Check the qibla on site.'],
  },
  {
    id: 'bayshore-residence', key: 'd5', name: 'Bayshore Residence',
    line: 'Coastal Japandi. Oak, cream and sage, with the layout as built.',
    lede: 'A quiet seaside resort in the morning and a warm retreat at night. The luxury is in proportion, joinery and light: one continuous oak wall at the door, a museum case for the Titanic between living and dining, and a kitchen behind slim glass sliders.',
    facts: [['Walls', 'As built'], ['Bedrooms', '3'], ['Titanic', 'Between living and dining'], ['Best for', 'Staying for good']],
    palette: [['Natural oak', 'oak'], ['Honed stone', 'stoneFloor'], ['Bouclé', 'fabric'], ['Sage linen', 'fabric2'], ['Sage zellige', 'sageTile'], ['Cane', 'rattan']],
    rooms: [
      room('living', 'Living room', 'A low sofa, an oval oak table and the sea.', [1340, 660]),
      room('titanic', 'The Titanic', 'A sealed 166 cm case with drawers for the manuals and spare bricks.', [1100, 722], { from: [1118, 915], to: [1090, 705], lens: 29, h: 1.35, sh: 0, clip: 1.15, stand: [1120, 795] }),
      room('dining', 'Dining', 'Four seats that extend to six, under two paper lanterns.', [1110, 873], { from: [1300, 884], to: [1062, 806], lens: 22 }),
      room('foyer', 'Foyer', 'A bench, shoe drawers and the shelter door, all in one oak wall.', [1300, 1000], { from: [1165, 790], to: [1340, 985], lens: 22 }),
      room('kitchen', 'Kitchen', 'Everything that makes heat or noise stays behind the glass.', [1095, 1070], { from: [1034, 930], to: [1115, 1180], lens: 19 }),
      room('master', 'Main bedroom', 'Oak slats, a glow behind the headboard, and no screens.', [510, 560]),
      room('bed2', 'Tech sanctuary', 'Twin screens lit from the side, and a daybed for guests.', [780, 550], { from: [704, 676], to: [885, 455], lens: 18 }),
      room('bed3', 'Nurul’s room', 'Wardrobes, a full-length mirror and a clear floor to pray.', [1050, 550], { from: [1004, 684], to: [1100, 455], lens: 18 }),
    ],
    removed: [], added: [],
    changes: ['No walls come down. The Oasis plan already leaves the kitchen open to the dining area, so the glass sliders fill that gap.', 'The shelter door keeps its own leaf, swing, vents and HDB notice. Only its finish matches the oak, if HDB approves.'],
    checks: ['Measure the main bedroom before buying a king bed.', 'Wi-Fi points go on the ceilings, never inside the shelter.', 'Bedroom 3 uses loose furniture, so it can become a nursery.'],
  },
];

// The comparison, one question per row, answers in design order.
export const COMPARE = [
  ['Walls', ['None moved', 'Two removed, one opened', 'Bedroom 3 removed', 'One removed', 'None moved']],
  ['HDB approval', ['No wall works', 'Permit. The bath may be refused', 'Permit', 'Permit, no wet areas', 'No wall works']],
  ['Bedrooms', ['3', '1 and a den', '1 and a game room', '2', '3']],
  ['The Titanic', ['Dining wall', 'Inside a wall', 'Its own island', 'At the front door', 'Between living and dining']],
  ['Work and play', ['Two desks in bedroom 3', 'The Bridge', 'Player Two room', 'Desk for two in the master', 'Tech room in bedroom 2']],
  ['Prayer', ['Quiet room', 'Dressing lounge', 'Niche in the master', 'Space for two in the master', 'Nurul’s room']],
  ['Eating', ['Table for six', 'Table for six', 'Yakiniku table for four', 'Island for three', 'Table for four to six']],
  ['The cats', ['Tree by the window', 'Shelves in The Bridge', 'Highway over the screen', 'Playground over the TV', 'A corner in the yard']],
];
