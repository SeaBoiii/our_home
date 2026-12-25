// How each design comes apart for the builder, so it opens as a preset whose
// furniture can be moved, recoloured or taken out.
//
// pieces: the line in the design's file that places something -> 'Name|kind'.
// One placement can hold several pieces; then it is an object whose keys are
// lines, ranges of lines, or the kit function that drew the part ('*' is the
// rest, tried last). null leaves it out: fillers, or wall tiles that become
// paint. Options after the kind: each (one piece per copy), at=top (where it goes, when the tool guesses wrong), deck=0.3 (things
// stand on it), with=139 (also take what that line drew outside a placement).
// loose: the same for things drawn straight into the room; 'lamps' are downlights.
// rooms: what the walls cannot say for themselves; faces are wall:side:room.
//
// If you add or remove lines in a design, its numbers here move with them: the
// tool stops and names the first line it cannot place.
export const KINDS = { s: 'seats', t: 'tables', c: 'chairs', b: 'beds', g: 'storage', l: 'lights', T: 'titanic', d: 'decor', w: 'walls', k: 'kitchen', h: 'bath', m: 'cats', p: 'prayer' };

const AIR = 'Air-con|w', CAT = 'Cat, curled up|m', WC = 'Toilet|h', WASH = 'Washer and dryer|k', MAT = 'Prayer mat|p', RAIL = 'Towel rail|h', WALKIN = 'Walk-in shower|h', SCREEN = 'Shower with screen|h', TV = 'TV on the wall|w';
const shower = (tile) => ({ 'bW:E:bath1': tile, 'mS:S:bath1': tile, 'bS1:N:bath1': tile });

export const PRESETS = {
  d1: {
    pieces: {
      63: { '64-67': 'Cane shoe cabinet|g', '68-70': 'Round brass mirror|w' }, 73: 'Boarding pass|w', 79: { 80: 'Navy wall panel|w', '84-86': 'Titanic blueprint and picture light|w', '*': 'Titanic on a navy cabinet|T' },
      93: { pendant: 'Linear brass pendant|l', '*': 'Oak dining table|t' }, 99: 'Cane dining chair|c', 100: 'Cane dining chair|c', 102: 'Steel fridge|k', 103: 'Green oven tower|k', 104: null, 107: 'Green kitchen run|k', 114: 'Sink run with oak shelves|k', 126: WASH,
      127: { litterBox: 'Litter box|m', '*': 'Oak wall shelf|w' }, 128: 'Slim white shelf|w', 132: { slats: 'Oak batten wall|w', tv: TV, console_: 'Floating green console|g' }, 139: { lsofa: 'Cream corner sofa|s', frame: 'Kallang sunset print|w' },
      143: { rug: 'Striped rug|d', '*': 'Round oak coffee table|t' }, 144: 'Book and cup|d', 145: 'Green lounge chair|s', 146: 'Plant in a terrazzo pot|d', 147: 'Cat tree|m', 148: CAT, 149: 'Brass floor lamp|l', 150: 'Linen sheers|w', 151: AIR, 152: 'Ceiling fan with light|l',
      154: 'Songs on a picture ledge|w', 165: 'A&N monogram|w', 170: { bed: 'Oak bed|b', frame: 'Summer Triangle print|w' }, 174: 'Bedside table with lamp|b', 175: 'Bedside table with lamp|b', 176: 'Bedroom rug|d', 177: 'Oak wardrobe|g', 178: 'Dressing table|t', 179: 'Linen sheers, bedroom|w', 180: AIR, 182: 'Ceiling fan with light|l', 183: CAT,
      188: { frame: 'Songket print|w', '*': 'Prayer cabinet with rolled mats|p' }, 193: MAT, 197: { sofa: 'Daybed sofa|s', frame: 'Kazakhstan mountains print|w' }, 201: 'Bookshelf|g', 202: 'Green reading chair|s', 203: 'Brass floor lamp|l', 204: 'Linen blind|w', 209: 'Desk for two|t', 220: 'Green gaming chair|c', 221: 'Cream office chair|c', 222: 'LEGO shelves|g',
      223: { sofa: 'Green loveseat|s', frame: 'Games room print|w|each', '*': 'Pickleball paddles|w' }, 231: 'Games room rug|d', 232: 'Linen blind, games room|w', 233: AIR, 240: 'Oak vanity with mirror|h', 241: WC, 244: RAIL, 250: 'Small oak vanity|h', 251: WC, 258: 'Shelter shelves|g',
    },
    loose: { '74,90,122,161,166,205,234,246,255': 'lamps', '242-243': WALKIN, '252-253': SCREEN, 239: null, 249: null },
    rooms: { bath1: { wall: 'ivoryTile' }, bath2: { wall: 'blushTile' } }, faces: shower('greenTile'),
  },
  d2: {
    pieces: {
      102: { '103-104': 'Walnut shoe cabinet|g', '*': 'Porthole mirror|w' }, 107: 'Boarding pass|w', 108: 'Globe pendant|l', 112: 'Library bookcase|g', 115: 'Secret bookcase door|g', 124: null, 126: { pendant: 'Three globe pendants|l', '*': 'Walnut dining table|t' }, 132: 'Deco dining chair|c', 133: 'Deco dining chair|c',
      135: 'Steel fridge|k', 136: 'Walnut oven tower|k', 137: null, 140: 'Walnut kitchen run|k', 146: 'Sink run|k', 152: 'Globe pendant|l', 155: WASH, 156: 'Litter box|m', 160: 'Deco panel round the Titanic|w', 170: 'Titanic in a glass case|T', 179: 'Brass nameplate|w', 182: { sofa: 'Navy corner sofa|s', '*': 'Sunburst mirror|w' },
      186: 'Cane armchair|s', 187: 'Blush footstool|s', 188: { rug: 'Round lounge rug|d', '*': 'Marble drum table|t' }, 189: 'Vase|d', 191: 'Palm in a brass pot|d', 192: 'Teal drapes|w', 193: AIR, 195: { '196-199': 'Record player and console|g', '*': 'Four song posters|w' }, 203: 'Brass chandelier|l', 205: CAT, 208: 'Porthole mirror, small|w',
      213: { 214: 'Walnut half panel, wide|w', 215: 'Big screen|w', 216: 'Floating walnut console|g', 217: 'Two LEGO towers|g' }, 219: 'Leather sofa|s', 222: { rug: 'Bridge rug|d', '*': 'Trunk coffee table|t' }, 224: 'Brass desk clock|d|at=top', 229: 'Captain’s desk|t', 236: 'Teal gaming chair|c', 237: 'Teal blind|w', 238: 'Ship’s wheel|w', 239: 'Cat shelves|m', 240: AIR,
      246: { bed: 'Winged navy bed|b', frame: 'A&N monogram|w' }, 250: 'Walnut bedside with lamp|b', 251: 'Bedroom rug|d', 252: 'Teal drapes, bedroom|w', 253: 'Brass fan with light|l', 254: 'Walnut half panel|w', 257: 'Glass-front wardrobe|g', 258: 'Walnut wardrobe|g', 259: 'Vanity table|t', 266: 'Dressing island|g', 271: 'Long sheers|w',
      273: 'Prayer mat on a brass qibla line|p', 278: 'Basket of prayer mats|p', 279: 'Globe pendant, large|l', 287: 'Freestanding bathtub|h', 288: 'Stone ledge with candles|h', 289: 'Teal vanity with mirror|h', 290: WC, 299: 'Small walnut vanity|h', 300: WC, 305: 'Shelter shelves|g',
    },
    loose: { '209,241,295': 'lamps', '291-292': WALKIN, '301-302': SCREEN, '204,282-286,298': null },
    rooms: { living: { cove: 1 }, bath1: { wall: 'subway' }, bath2: { wall: 'subway' } }, faces: { 'bMid:W:bath1': 'tealTile', 'bN:S:bath1': 'tealTile', 'bS2:N:bath1': 'tealTile', 'mW:E:bath1': 'tealTile' },
  },
  d3: {
    pieces: {
      110: 'Arrivals board|w', 114: 'Teal shoe cabinet|g', 128: 'Paper plane|d', 137: 'Titanic and iceberg island|T', 159: 'Telescope|d', 164: 'Round pouf, large|s', 165: 'Round pouf, small|s', 166: 'Floor cushion|s', 167: 'Tall cat tree|m', 168: 'Deck rug|d', 170: 'Hanging egg chair|s|at=floor', 171: CAT,
      173: 'Long sheers|w', 177: { '178-180': 'Sunset wall with a projector screen|w', '*': 'Teal floating console|g' }, 183: 'Cat step|m', 184: CAT, 186: 'Deep lounge sofa|s', 190: { rug: 'Round teal rug|d', '*': 'Pouf table with controllers|t' }, 197: 'Projector|d', 198: 'Neon sign|l', 199: 'Plant in a navy pot|d', 200: 'Plant in a brass pot|d', 201: 'Sheers|w', 202: AIR,
      207: { chair: 'Navy wishbone chair|c|each', '*': 'Yakiniku table and hood|t' }, 220: 'Blush fridge|k', 221: 'Navy oven tower|k', 222: null, 225: 'Navy kitchen run|k', 231: 'Navy sink run|k', 238: WASH, 239: 'Litter box|m', 243: 'Water-sort shelf|w', 256: 'Neon gaming desk|t', 266: 'Teal gaming chair|c', 267: 'Navy gaming chair|c', 269: 'Racing seat|s',
      270: { tv: TV, 272: 'Neon 404 sign|l', '*': 'Pickleball paddles|w' }, 275: 'The floor is lava rug|d', 276: 'LEGO wall|g', 281: 'Round bed|b', 285: 'Brass side table|t', 286: 'Teal wardrobe|g', 289: 'Songket prayer panel|p', 295: MAT, 296: 'Sheers, bedroom|w', 300: CAT, 304: 'Navy vanity with mirror|h', 305: WC, 310: 'Small navy vanity|h', 311: WC, 316: 'Shelter shelves|g',
    },
    loose: { '203,237': 'lamps', 125: 'Gold flight path|d', '153-156': 'Teak deck|d|deck=0.3', '306-307': WALKIN, '312-313': SCREEN, '303,309': null },
    rooms: { bath1: { wall: 'ivoryTile' }, bath2: { wall: 'blushZel' } }, faces: shower('nightTile'),
  },
  d4: {
    pieces: {
      103: { 104: 'Sand plaster panel|w', '110-112': 'Blueprint with a picture light|w', '*': 'Titanic on a fluted plinth|T' }, 115: { '116-119': 'Oak shoe cabinet|g', '*': 'Round cane mirror|w' }, 128: 'Fluted oak island|k', 135: 'Cane bar stool|c', 136: 'Cane pendant|l', 137: 'Plant in a clay pot|d', 138: 'Abstract print|w', 141: 'Kitchen run with fridge|k', 161: 'Sink run with oak shelves|k', 173: WASH,
      174: { litterBox: 'Litter box|m', '*': 'Oak wall shelf|w' }, 177: { 178: 'Sand plaster panel, wide|w', 187: 'Big TV on the wall|w', '180-189': 'Cane media console with speakers|g', '*': 'Cat playground|m' }, 208: 'Sand corner sofa|s', 209: { rug: 'Jute rug|d', '*': 'Travertine coffee table|t' }, 213: 'Book and bowl|d', 214: 'Oak side table|t', 215: 'Plant in a clay pot|d', 216: 'Sheers|w', 217: AIR, 218: 'Shoreline print|w',
      219: 'Oak ceiling fan|d', 223: 'Corridor print|w|each', 231: { bed: 'Sand bed|b', frame: 'Summer Triangle print|w' }, 235: 'Wall-hung bedside with lamp|b', 236: 'Jute bedroom rug|d', 237: 'Cream wardrobe|g', 238: 'Sheers, bedroom|w', 239: 'Oak ceiling fan|d', 241: CAT, 245: MAT, 249: { frame: 'Songket print|w', '*': 'Fluted prayer shelf|p' },
      258: { '269-271': 'Two display shelves|w', 272: 'Player 2 print|w', 273: 'Pickleball paddles|w', '*': 'Work desk for two|t' }, 275: 'Charcoal office chair|c', 276: 'Sea-glass office chair|c', 277: { 278: 'Low cream cabinet|g', '*': 'Book and LEGO shelves|w' }, 284: 'Sheer blind|w', 285: AIR, 288: 'Single bed|b', 289: 'Two-door wardrobe|g', 290: 'Study desk with lamp|t', 294: 'Oak chair|c',
      295: { rug: 'Round rug|d', '*': 'Pouf and basket|d' }, 296: 'Sheer blind|w', 297: AIR, 298: 'Shoreline print, small|w', 299: 'Oak pendant|l', 303: 'Oak vanity with mirror|h', 304: WC, 307: RAIL, 311: 'Small oak vanity|h', 312: WC, 317: 'Oak shelter shelves|g',
    },
    loose: { 169: 'lamps', 207: 'Ceiling speaker|d|each', '305-306': WALKIN, '313-314': SCREEN, '99,302,309,310': null },
    rooms: { living: { cove: 1 }, master: { cove: 1 }, bed2: { cove: 1 }, bed3: { cove: 1 }, bath1: { wall: 'sandTile' }, bath2: { wall: 'sandTile' } }, faces: { ...shower('seaTile'), 'bMid:E:bath2': 'seaTile' },
  },
  d5: {
    pieces: {
      130: 'Oak foyer wall with a bench|g', 149: { frame: 'Shoreline print, tall|w', '*': 'Smart-home panel|d' }, 156: { 157: 'Oak batten panels|w', 158: TV, '*': 'Low oak console with lamp|g' }, 165: { frame: 'Shoreline print|w', '*': 'Oat corner sofa|s' }, 170: { rug: 'Living room rug|d', '*': 'Oval oak coffee table|t' }, 177: 'Plant in a stone pot|d', 178: 'Sheers|w', 179: AIR, 180: 'Oak fan with light|l', 182: CAT,
      187: { '198-203': 'Shelf with ceramics|w', 205: 'Oak batten strip|w', '*': 'Titanic on an oak cabinet|T' }, 210: { 214: 'Branches in a vase|d', '*': 'Oak dining table|t' }, 218: 'Oak dining chair|c', 219: 'Oak dining chair|c', 221: 'Paper lantern, large|l', 222: 'Paper lantern, small|l', 223: 'Plant in a stone pot|d', 224: 'Abstract print|w', 237: 'Oak kitchen run with fridge|k', 257: 'Oak sink run|k', 273: WASH, 274: 'Broom cupboard|g', 275: 'Litter box|m', 279: 'A&N monogram|w',
      283: { 284: 'Oak batten headboard wall|w', '285-286': 'Oat channel bed|b', '*': 'Floating bedside ledges|b' }, 293: 'Paper lantern, bedside|l', 294: 'Paper lantern, bedside|l', 295: 'Bedroom rug|d', 296: 'Oak wardrobe|g', 297: 'Blackout curtains and sheers|w', 298: AIR, 299: 'Oak ceiling fan|d', 301: CAT, 305: { '313-320': 'Two shelves, books and plants|w', '*': 'Tech desk with two screens|t' }, 322: 'Charcoal office chair|c',
      324: 'Lit LEGO cabinet|g', 337: 'Sage daybed sofa|s', 338: 'Slatted oak blind|w', 339: 'Sage rug|d', 345: 'Oak wardrobe, wide|g', 346: 'Arched full-length mirror|w', 353: 'Arched niche with branches|w', 361: 'Dressing table|t', 367: 'Low cream cabinet|g', 368: 'Round rug|d', 369: MAT, 370: 'Round pouf|s', 371: 'Long sheers|w', 372: AIR, 373: 'Paper lantern, medium|l', 377: 'Oak vanity with mirror|h', 378: WC, 381: RAIL, 385: 'Small oak vanity|h', 386: WC, 391: 'Oak shelter shelves|g',
    },
    loose: { 269: 'lamps', 181: 'Ceiling speaker|d|each', '231-236': 'Glass kitchen doors|k', '278,340': 'Wi-Fi point|d|each', '379-380': WALKIN, '387-388': SCREEN, '125,147,376,383,384': null },
    rooms: { living: { cove: 1 }, master: { cove: 1 }, bed2: { cove: 1 }, bed3: { cove: 1 }, bath1: { wall: 'stoneTile' }, bath2: { wall: 'stoneTile' } }, faces: { ...shower('sageTile'), 'bMid:E:bath2': 'sageTile' },
  },
  d6: {
    pieces: {
      119: 'Walnut foyer wall with an arched seat|g', 134: 'Walnut panel with bobbin mirror|w', 138: 'Pleated pendant, large|l', 139: 'Urn of dried leaves|d|with=139', 145: { '146-148': 'Olive plaster and walnut panel|w', 149: TV, 150: 'Globe wall lights|l', 155: 'Brass table lantern|l|at=top', '*': 'Walnut media console|g' }, 158: { bobbinFrame: 'Night crossing tapestry|w', '*': 'Caramel channel sofa|s' }, 163: 'Persian rug, large|d', 164: 'Walnut coffee table with tea|t', 173: 'Tan leather pouf|s', 174: 'Rust velvet pouf|s',
      176: { '181-182': 'Drapes on a brass rail|w', '*': 'Window seat with cat arches|m' }, 184: AIR, 185: 'Plant in a clay pot|d', 186: 'Walnut fan with light|l', 190: 'Plaster arch, corridor|d', 193: 'Titanic under a horseshoe arch|T', 207: { 212: 'Tagine|d', 213: 'Fruit bowl|d', '*': 'Walnut dining table|t' }, 215: 'Barrel dining chair|c', 216: 'Dining bench|s', 217: 'Star lantern, Vega|l', 218: 'Star lantern, Deneb|l', 219: 'Star lantern, Altair|l',
      220: 'Glass bookcase|g', 224: 'Plaster arch, kitchen|d', 225: 'Walnut kitchen run with fridge|k', 242: 'Sink run with star tiles|k', 253: 'Tulip wall light|l', 258: WASH, 259: 'Broom cupboard|g', 260: 'Litter box|m', 261: 'Shelter shelves|g', 264: 'A&N in a bobbin frame|w',
      267: { '268-269': 'Walnut headboard with star tiles|w', 270: 'Caramel channel bed|b', 271: 'Courtyard arches print|w', 272: 'Capiz petal wall lights|l', 274: 'Brass table lantern, small|l|at=top', '*': 'Floating bedside ledges|b' }, 278: 'Berber rug|d', 279: 'Walnut wardrobe|g', 280: 'Drapes and sheers|w', 281: AIR, 282: 'Walnut ceiling fan|d', 284: 'Tan leather pouf|s', 285: CAT,
      289: 'Majlis bench, long|s', 290: 'Majlis bench, short|s', 291: 'Kilim rug|d', 292: 'Brass tray table with tea|t', 293: 'Tan leather pouf|s', 294: 'Qibla niche with a lantern|p', 307: MAT, 308: 'Amber disc chandelier|l', 309: 'Walnut blind|w', 310: AIR, 311: 'Mountains in a bobbin frame|w', 316: { '325-331': 'Lit shelf, LEGO and books|w', 332: 'Pickleball paddles|w', '*': 'Walnut desk for two|t' }, 334: 'Tan gaming chair|c', 335: 'Blush gaming chair|c',
      336: 'LEGO in three lit arches|g', 349: 'Persian rug, small|d', 350: 'Pleated pendant, small|l', 351: 'Walnut blind, games room|w', 352: { aircon: AIR, frame: 'Games room print|w|each' }, 360: { vanity: 'Red marble vanity|h', '*': 'Bobbin mirror|w' }, 364: 'Star lantern, bath|l', 365: WC, 368: RAIL, 372: { vanity: 'Small red marble vanity|h', '*': 'Bobbin mirror, small|w' }, 376: WC,
    },
    loose: { '142,187,221,254': 'lamps', 140: 'Star tile inlay|d', '366-367': WALKIN, '377-378': SCREEN, '133,139,141,288,314,315,359,370,371': null },
    rooms: { bed2: { wall: 'clayLime' }, bed3: { wall: 'tealLime' }, bath1: { wall: 'terraTile' }, bath2: { wall: 'terraTile' } }, faces: { ...shower('tealZellige'), 'bMid:E:bath2': 'brownZellige' },
  },
};
