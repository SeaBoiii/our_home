// The six designs with their builders, for the tools. The site's own copy is
// in js/designs.js; sun directions only matter to the Blender side.
import { DESIGNS as COPY } from '../js/designs.js';
import * as d1 from './d1.js';
import * as d2 from './d2.js';
import * as d3 from './d3.js';
import * as d4 from './d4.js';
import * as d5 from './d5.js';
import * as d6 from './d6.js';

const SUN = {
  d1: { sun: [-0.45, 0.62, -0.95] },
  d2: { sun: [-0.6, 0.55, -0.8] },
  d3: { sun: [-0.85, 0.36, -0.6], sunColor: '#ffd6a0' },
  d4: { sun: [-0.5, 0.6, -0.9], sunColor: '#fff4e0' },
  d5: { sun: [-0.4, 0.55, -0.9], sunColor: '#ffefd6' },
  d6: { sun: [-0.62, 0.44, -0.8], sunColor: '#ffdcae', wb: 6300, wbNight: 5700, dim: 0.5, dimNight: 0.2 },
};
const BUILD = { d1, d2, d3, d4, d5, d6 };

export const DESIGNS = COPY.map((d) => ({ ...d, ...SUN[d.key], build: BUILD[d.key].build }));
