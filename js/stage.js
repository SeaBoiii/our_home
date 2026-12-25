// The builder's stage: draws the flat and what is in it, sets the sun and the
// lamps, and knows what is under the pointer. No buttons and no saving here.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { texture, light as look } from './world.js';
import { Light, kelvins } from './light.js';
import { makeFlat, zoneAt, areas, H } from './flat.js';

const V3 = THREE.Vector3, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const INK = '#17323b';
// parts that glow when their lamp is on: how bright they look, and how bright they can be in daylight
const GLOW = { lamp: [7, 5], led: [6, 4], halo: [5, 3], shade: [1.7, 0.7], paperLantern: [1.8, 0.8], amber: [1.3, 0.6], capiz: [1.3, 0.6], screen: [0.55, 0.3], rgb: [1.6, 0.6], neonSign: [1.7, 0.8] };
const NO_SHADOW = new Set(['lamp', 'shade', 'paperLantern', 'amber', 'capiz', 'glassClear', 'led', 'halo', 'glassTeal', 'glassAmber', 'mintTea', 'sanitiser', 'water']);
const BOX = 3.2;
const DOT = new Set(['can', 'down1', 'down4']);
const plain = (m) => m.slice(m.indexOf(':') + 1); // d6:walnut is Harbour Riad's own walnut

const flatTex = (c, srgb) => { const t = new THREE.DataTexture(new Uint8Array(c), 1, 1); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
const WHITE = flatTex([255, 255, 255, 255], true), UP = flatTex([128, 128, 255, 255]);

// ------------------------------------------------------------- the sun over Singapore
const LAT = (1.31 * Math.PI) / 180;
export const SEASONS = [['mar', 'March', 80], ['jun', 'June', 172], ['sep', 'September', 266], ['dec', 'December', 355]];
export function sunAt(minutes, day) { // direction to the sun, with the top of the plan facing north
  const dec = -0.4093 * Math.cos(((day + 10) / 365) * 2 * Math.PI), b = (2 * Math.PI * (day - 81)) / 364;
  const eot = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b); // the sun is highest a little after one, by up to a quarter of an hour either way
  const h = ((minutes - (13 * 60 + 4 - eot)) / 1440) * 2 * Math.PI;
  const up = Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(h);
  const north = Math.cos(LAT) * Math.sin(dec) - Math.sin(LAT) * Math.cos(dec) * Math.cos(h), east = -Math.cos(dec) * Math.sin(h);
  return new V3(east, up, -north).normalize();
}
// Colours of the sky by the height of the sun: [height, sun, straight up, horizon, sea]
const SKY = [
  [-0.32, [0, 0, 0], [0.004, 0.006, 0.0125], [0.0105, 0.0098, 0.0122], [0.003, 0.004, 0.006]], // town glow and a bit of moon
  [-0.12, [0, 0, 0], [0.012, 0.018, 0.04], [0.05, 0.034, 0.036], [0.01, 0.012, 0.018]],
  [-0.02, [0, 0, 0], [0.12, 0.17, 0.34], [0.62, 0.34, 0.22], [0.12, 0.12, 0.15]],
  [0.05, [7, 3.0, 0.9], [0.4, 0.55, 0.95], [1.7, 1.0, 0.55], [0.4, 0.38, 0.38]],
  [0.17, [26, 16, 8], [0.9, 1.3, 2.1], [2.7, 2.2, 1.7], [0.8, 0.9, 0.95]],
  [0.42, [56, 47, 37], [1.6, 2.3, 3.7], [3.9, 4.0, 3.9], [1.3, 1.6, 1.8]],
  [1.0, [82, 76, 68], [2.2, 3.1, 4.8], [4.7, 5.2, 5.4], [1.7, 2.1, 2.3]],
];
function skyFor(y) {
  let i = 1;
  while (i < SKY.length - 1 && SKY[i][0] < y) i++;
  const a = SKY[i - 1], b = SKY[i], t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1);
  return [1, 2, 3, 4].map((k) => a[k].map((v, j) => mix(v, b[k][j], t)));
}

// ------------------------------------------------------------- helpers
const local = (it, x, z) => { const s = Math.sin(it.r), c = Math.cos(it.r), dx = x - it.x, dz = z - it.z; const u = dx * c - dz * s; return [it.flip ? -u : u, dx * s + dz * c]; };
const world = (it, u, v) => { if (it.flip) u = -u; const s = Math.sin(it.r), c = Math.cos(it.r); return [it.x + u * c + v * s, it.z - u * s + v * c]; };

// Asks again when a file does not arrive: tablets lose the network for a moment now and then.
async function steady(url) {
  for (let i = 0; ; i++) {
    const res = await fetch(url).catch((e) => { if (i > 1) throw e; return null; });
    if (res && (res.ok || i > 1)) return res;
    await new Promise((ok) => setTimeout(ok, 700 * (i + 1)));
  }
}

export class Stage {
  constructor(canvas, facts, { small = false } = {}) {
    this.facts = facts; this.small = small;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }));
    r.toneMapping = THREE.CustomToneMapping;
    r.debug.checkShaderErrors = /[?&]debug/.test(location.search); // asking holds everything up while a design opens
    r.setClearColor(0, 0);
    this.light = new Light(r, { small });
    this.light.u.uEve = look.uEve;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.05, 160);
    this.shell = new THREE.Group(); this.scene.add(this.shell);
    this.things = new THREE.Group(); this.scene.add(this.things);
    this.items = new Map(); this.models = new Map(); this.mats = new Map();
    this.mode = 'doll';
    this.exposure = 4; this.avg = 0.5; this.version = 0;
    this.pmrem = new THREE.PMREMGenerator(r);
    this.cube = new THREE.WebGLCubeRenderTarget(small ? 64 : 128, { type: THREE.HalfFloatType });
    // Drawn exactly as for the screen, so that one set of shaders does for both: compiling a second set would freeze the page for seconds.
    this.cube.isXRRenderTarget = true; this.cube.texture.colorSpace = THREE.SRGBColorSpace;
    this.cubeCam = new THREE.CubeCamera(0.1, 60, this.cube);
    this.env = null; this.envAt = ''; this.softbox();
    this.makeSea(); this.makeMeter(); this.makeMarks();
    this.lamps = { on: true, dim: 1, warm: null };
    this.time = 9 * 60; this.day = 172;
  }

  // Something plain to reflect until the first real capture: a bright ceiling over a darker floor.
  softbox() {
    const s = new THREE.Scene(), m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: 'varying float y; void main(){ y = normalize( position ).y; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: 'varying float y; void main(){ gl_FragColor = vec4( mix( vec3( 0.42, 0.38, 0.34 ), vec3( 0.82, 0.80, 0.77 ), smoothstep( -0.5, 0.7, y ) ), 1.0 ); }' });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(5, 24, 16), m); s.add(ball); this.cubeCam.update(this.renderer, s);
    this.env = this.pmrem.fromCubemap(this.cube.texture); this.scene.environment = this.env.texture; ball.geometry.dispose(); m.dispose();
  }

  // Compiles what an object needs off to the side, so showing it never stalls a frame.
  // (three's own compileAsync never answers if a finish is thrown away while it waits, so this asks the programs itself.)
  warm(o) {
    const r = this.renderer, mats = [...r.compile(o, this.camera, this.scene)], t0 = performance.now(), ready = (m) => { const p = r.properties.get(m).currentProgram; return !p?.program || p.isReady(); }; // one that has been thrown away counts as ready
    return new Promise((ok) => { const look = () => (mats.every(ready) || performance.now() - t0 > 8000 ? ok() : setTimeout(look, 12)); look(); });
  }

  // ------------------------------------------------ finishes
  facts_(key) { const [g, id] = key.split('/'); return id ? this.facts.finishes[g]?.[id] : this.facts.fixed[key]; }
  tone(key) { return this.facts_(key)?.t ?? [0.5, 0.5, 0.5]; }

  // Pictures go to the card a few per frame, so that opening a design never freezes the page.
  onCard(t) { return new Promise((ok) => { (this.line ??= []).push([t, ok]); if (this.line.length === 1) this.feed(); }); }
  feed() { requestAnimationFrame(() => { const t0 = performance.now(); do { const [t, ok] = this.line.shift(); this.renderer.initTexture(t); ok(); } while (this.line.length && performance.now() - t0 < 8); if (this.line.length) this.feed(); }); }

  // One material per finish. fit: [u, v, width, height] when the picture should fill the part once.
  material(key, { fit = null, own = '', thin = false } = {}) {
    const k = key + (fit ? fit.map((v) => v.toFixed(3)) : '') + (thin ? '~' : '') + own;
    if (this.mats.has(k)) return this.mats.get(k);
    const d = this.facts_(key) ?? { c: '#cccccc' };
    let m;
    if (d.glass && (d.o ?? 1) < 0.3) {
      m = new THREE.MeshStandardMaterial({ color: '#f4fbfa', roughness: 0.02, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.1, map: WHITE, normalMap: UP });
      const f = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a = 0.03 + 0.5 * pow( 1.0 - abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ), 4.0 );\n#include <opaque_fragment>'); };
      f.key = 'glass';
      this.light.patch(m, f);
    } else {
      const see = (d.o ?? 1) < 1;
      m = new THREE.MeshStandardMaterial({ color: d.map ? '#ffffff' : d.c ?? '#cccccc', roughness: d.r ?? 0.6, metalness: d.m ?? 0, transparent: see, opacity: d.o ?? 1, side: d.ds || see ? THREE.DoubleSide : THREE.FrontSide, map: WHITE, normalMap: UP });
      m.normalScale.setScalar(0);
      this.light.patch(m);
      const lay = (t) => {
        if (!fit && !d.ts) return t;
        const c = t.clone();
        c.repeat.set(1 / (fit ? fit[2] : d.ts), 1 / (fit ? fit[3] : d.ts));
        if (fit) c.offset.set(-fit[0] / fit[2], -fit[1] / fit[3]);
        if (fit?.[4]) { // fill the frame, cropping what does not fit its shape
          const have = t.image.width / t.image.height, k = [Math.min(1, fit[4] / have), Math.min(1, have / fit[4])];
          c.offset.set((1 - k[0]) / 2 + c.offset.x * k[0], (1 - k[1]) / 2 + c.offset.y * k[1]); c.repeat.set(c.repeat.x * k[0], c.repeat.y * k[1]);
        }
        c.needsUpdate = true;
        return c;
      };
      const mine = async (t) => { const u = lay(t); await this.onCard(u); if (this.mats.get(k) === m) return u; u.dispose(); return null; }; // null: this flat has been closed meanwhile
      if (d.map) texture(d.map, { aniso: 8 }).then(async (t) => { const u = t && await mine(t); if (!u) return; m.map = u; if (d.emap) m.emissiveMap = m.map; m.needsUpdate = true; this.version++; });
      if (d.nor && !this.small) texture(d.nor, { data: true, aniso: 2 }).then(async (t) => { const u = t && await mine(t); if (!u) return; m.normalMap = u; m.normalScale.setScalar(d.ns ?? 0.5); this.version++; });
      if (d.e) { m.emissive.set(d.emap ? '#ffffff' : d.e); m.emissiveIntensity = 0; }
    }
    m.defines = { ...m.defines, USE_AO_ATTR: '', ...(thin ? { THIN: '' } : {}) };
    m.userData.key = key;
    this.mats.set(k, m);
    return m;
  }

  // ------------------------------------------------ the empty flat
  setShell(flat) {
    this.flatState = flat;
    const f = (this.flat = makeFlat({ gone: flat.gone, back: flat.back, shut: flat.shut, sealed: flat.sealed, cuts: flat.cuts, adds: flat.adds, ...this.facts.plans?.[flat.plan] }));
    for (const o of [...this.shell.children]) { this.shell.remove(o); o.traverse((x) => x.geometry?.dispose()); }
    const paint = (q) => (q.kind === 'wall' ? flat.faces?.[`${q.own}:${q.side}:${q.zone}`] ?? flat.rooms[q.zone]?.wall ?? 'wall/ivory' : q.kind === 'floor' ? flat.rooms[q.zone]?.floor ?? 'floor/oak' : q.kind === 'sill' ? flat.sill ?? 'stone/quartz' : q.kind === 'ceil' ? flat.rooms[q.zone]?.ceil ?? 'wall/white' : 'wall/white');
    const sets = new Map(); // finish + layer -> corners
    for (const q of f.quads) {
      q.finish = paint(q);
      const d = this.facts_(q.finish), whole = q.kind === 'ceil' && d?.map && !d.ts; // a painted sky is drawn once across its room
      const layer = q.kind === 'ceil' ? 'ceil' : q.kind === 'out' ? 'out' : 'in', key = `${layer}|${q.kind === 'out' ? 'wall/greige' : q.finish}|${whole ? [q.r[0], -q.r[3], q.r[2] - q.r[0], q.r[3] - q.r[1]].map((v) => v.toFixed(3)) : ''}`;
      const s = sets.get(key) ?? sets.set(key, { v: [], n: [], u: [], i: [] }).get(key), b = s.v.length / 3;
      if (q.a) {
        const L = Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]), flip = q.side === 'N' || q.side === 'E', [p, r] = flip ? [q.b, q.a] : [q.a, q.b];
        s.v.push(p[0], q.y0, p[1], r[0], q.y0, r[1], r[0], q.y1, r[1], p[0], q.y1, p[1]);
        const o = (q.a[0] + q.a[1]) % 7;
        s.u.push(o, q.y0, o + L, q.y0, o + L, q.y1, o, q.y1);
      } else {
        const [x0, z0, x1, z1] = q.r, up = q.n[1] > 0;
        s.v.push(...(up ? [x0, q.y, z1, x1, q.y, z1, x1, q.y, z0, x0, q.y, z0] : [x0, q.y, z0, x1, q.y, z0, x1, q.y, z1, x0, q.y, z1]));
        s.u.push(...(up ? [x0, -z1, x1, -z1, x1, -z0, x0, -z0] : [x0, -z0, x1, -z0, x1, -z1, x0, -z1])); // the same way up on floor and ceiling, as the walkthrough has it
      }
      for (let j = 0; j < 4; j++) s.n.push(...q.n);
      s.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    for (const [key, s] of sets) {
      const [layer, finish, fit] = key.split('|'), g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(s.v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(s.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(s.u, 2));
      g.setAttribute('aAo', new THREE.Uint8BufferAttribute(new Uint8Array(s.v.length / 3).fill(255), 1, true));
      g.setIndex(s.i);
      const m = new THREE.Mesh(g, this.material(finish, fit ? { fit: fit.split(',').map(Number) } : {}));
      m.userData.layer = layer;
      this.shell.add(m);
    }
    // frames, glass, doors and skirting, one mesh per wall and material
    const FIN = { glass: 'glassClear', frame: flat.frame ?? 'metal/black', door: flat.door ?? 'wood/white', front: flat.front ?? flat.door ?? 'wood/white', handle: 'metal/brass', skirting: 'wood/white', switch: 'white' };
    const near = (p) => f.rects.find(({ r }) => p[0] > r[0] - 0.06 && p[0] < r[2] + 0.06 && p[2] > r[1] - 0.06 && p[2] < r[3] + 0.06)?.id;
    const bits = new Map(), leaves = [];
    for (const b of f.bits) {
      const id = b.m === 'skirting' ? 'floor' : near(b.p) ?? f.doors.find((d) => Math.hypot(b.p[0] - (d.r[0] + d.r[2]) / 2, b.p[2] - (d.r[1] + d.r[3]) / 2) < 1.1)?.id ?? 'floor', k = `${id}|${FIN[b.m] ?? 'white'}`;
      const g = new THREE.BoxGeometry(...b.s); g.applyQuaternion(new THREE.Quaternion(...b.q)); g.translate(...b.p);
      (bits.get(k) ?? bits.set(k, []).get(k)).push(g);
      if (b.s[1] > 1.8 && Math.min(b.s[0], b.s[2]) > 0.03 && b.m !== 'glass' && b.m !== 'frame') leaves.push(b);
    }
    for (const [k, gs] of bits) {
      const [id, fin] = k.split('|'), g = join(gs), m = new THREE.Mesh(g, this.material(fin));
      m.userData.layer = 'bit'; m.userData.wall = id;
      if (fin === 'glassClear') m.renderOrder = 4;
      this.shell.add(m);
    }
    // the plan drawn on the ground, and tops for walls you can see
    const dark = this.plain(INK);
    this.caps = f.rects.filter((q) => !q.bare).map(({ id, t, r, h, kind }) => {
      const g = new THREE.PlaneGeometry(r[2] - r[0], r[3] - r[1]).rotateX(-Math.PI / 2).translate((r[0] + r[2]) / 2, h + 0.002, (r[1] + r[3]) / 2), m = new THREE.Mesh(g, dark);
      m.userData.layer = 'cap'; m.userData.wall = id; m.userData.kind = kind; this.shell.add(m);
      if (t === 'full' || t === 'win') { const p = new THREE.Mesh(new THREE.PlaneGeometry(r[2] - r[0], r[3] - r[1]).rotateX(-Math.PI / 2).translate((r[0] + r[2]) / 2, 0.004, (r[1] + r[3]) / 2), dark); p.userData.layer = 'print'; this.shell.add(p); }
      return m;
    });
    for (const w of f.may) if (w.out) { // a wall that is down: dashes on the floor
      const [a, b, c, d] = w.r, x = c - a > d - b, L = x ? c - a : d - b, n = Math.max(2, Math.round((L + 0.14) / 0.32)), step = (L + 0.14) / n, dash = [];
      for (let i = 0; i < n; i++) { const m = step * i + (step - 0.14) / 2, s = step - 0.14; dash.push(new THREE.PlaneGeometry(x ? s : c - a, x ? d - b : s).rotateX(-Math.PI / 2).translate(x ? a + m : (a + c) / 2, 0.012, x ? (b + d) / 2 : b + m)); }
      const g = new THREE.Mesh(join(dash), this.tint('#b9761a', 0.85)); g.userData.layer = 'ghost'; this.shell.add(g);
    }
    this.faces = new Map(); // wall -> the inner sides it has
    for (const q of f.quads) if (q.kind === 'wall') (this.faces.get(q.wall) ?? this.faces.set(q.wall, []).get(q.wall)).push(q);
    // for the lighting: solid blocks, and one mesh of them all to throw shadows
    const doorTone = this.tone(flat.door ?? 'wood/white');
    const blocks = f.blocks.map((b) => {
      let c = [0.8, 0.77, 0.72];
      if (b.floor) c = this.tone(flat.rooms[b.floor]?.floor ?? 'floor/oak');
      else if (b.wall) { const q = this.faces.get(b.wall); if (q?.length) c = [0, 1, 2].map((i) => q.reduce((s, x) => s + this.tone(x.finish)[i], 0) / q.length); }
      return { p: b.p, h: b.h, c };
    });
    for (const b of leaves) { const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion(...b.q)).elements; blocks.push({ p: b.p, h: b.s.map((v) => v / 2), m: [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]], c: doorTone }); }
    this.light.setShell(blocks);
    if (this.shellCaster) { this.light.casters.remove(this.shellCaster); this.shellCaster.geometry.dispose(); }
    const solid = [...f.blocks.map((b) => new THREE.BoxGeometry(...b.h.map((v) => v * 2)).translate(...b.p)), ...f.bits.filter((b) => b.m !== 'glass' && b.m !== 'skirting').map((b) => new THREE.BoxGeometry(...b.s).applyQuaternion(new THREE.Quaternion(...b.q)).translate(...b.p))];
    this.light.casters.add((this.shellCaster = new THREE.Mesh(join(solid), this.light.dark)));
    this.light.setWindows(f.windows.filter((w) => !w.inner));
    this.light.moved([6.6, 1, 4.6, 20]);
    this.blocksDirty = true;
    this.layers();
    if (this.cold === undefined) { this.cold = true; this.warm(this.scene).then(() => { this.cold = false; this.version++; }); } // the very first picture
  }

  get dotOn() { return (this.on_ ??= this.plain('#ffd48a')); }
  get dotOff() { return (this.off_ ??= this.plain('#7f9296')); }
  tint(c, o) { const k = `tint ${c} ${o}`; if (!this.tints) this.tints = {}; return (this.tints[k] ??= new THREE.MeshBasicMaterial({ color: c, toneMapped: false, transparent: true, opacity: o, depthWrite: false })); }

  // Colours the tops of the walls by what may be done to them, and frames the one that is chosen.
  // rect: [x0, z0, x1, z1, height] of the chosen wall, or null. how: 'lock' for one that stays, 'draw' while it is being drawn.
  showWalls(on, rect = null, how = '') {
    this.wallsOn = on; const C = { part: '#d2952f', door: '#d2952f', new: '#2f9c8c' };
    for (const m of this.caps ?? []) m.material = on && C[m.userData.kind] ? (this.capTints ??= {})[m.userData.kind] ??= this.plain(C[m.userData.kind]) : (this.dark_ ??= this.plain(INK));
    if (!this.wallBox) {
      this.wallBox = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.tint('#ffb43d', 0.34)); this.wallBox.renderOrder = 8;
      this.wallFrame = new THREE.Mesh(new THREE.BufferGeometry()); this.wallFrame.renderOrder = 9; this.marks.add(this.wallBox, this.wallFrame);
      this.frameOf = Object.fromEntries([['', '#ffab2e'], ['draw', '#ffab2e'], ['lock', '#9fb2b6']].map(([k, color]) => [k, new THREE.MeshBasicMaterial({ color, toneMapped: false, depthTest: false, transparent: true, opacity: 0.95 })]));
    }
    this.wallBox.visible = on && !!rect && how === 'draw'; this.wallFrame.visible = on && !!rect;
    if (rect) { // an outline, so the paint can still be judged
      const [a, b, c, d, h] = rect, g = 0.012, lo = [a - g, 0.004, b - g], hi = [c + g, h + g, d + g], w = this.mode === 'walk' ? 0.014 : 0.035, bars = [];
      this.wallBox.position.set((a + c) / 2, h / 2 + 0.004, (b + d) / 2); this.wallBox.scale.set(c - a + 0.03, h + 0.012, d - b + 0.03);
      for (const ax of [0, 1, 2]) for (const u of [0, 1]) for (const v of [0, 1]) { const s = [w, w, w], p = [0, 0, 0], [i, j] = [0, 1, 2].filter((k) => k !== ax); s[ax] = hi[ax] - lo[ax] + w; p[ax] = (lo[ax] + hi[ax]) / 2; p[i] = u ? hi[i] : lo[i]; p[j] = v ? hi[j] : lo[j]; bars.push(new THREE.BoxGeometry(...s).translate(...p)); }
      this.wallFrame.geometry.dispose(); this.wallFrame.geometry = join(bars); this.wallFrame.material = this.frameOf[how];
    }
    this.layers(); this.version++;
  }
  // The wall along a ray, standing or taken down: { id, t, kind, name }
  wallAt(ray) {
    const o = ray.origin, d = ray.direction, above = this.mode !== 'walk', e = 0.02; let best = null;
    const look = (q, h) => {
      // from above, walls that face away are only drawn on the ground
      const flat = above && h > 0.1 && !this.shows(q.id), t = flat ? -o.y / d.y : slab([o.x, o.y, o.z], [d.x, d.y, d.z], [q.r[0] - e, 0, q.r[1] - e], [q.r[2] + e, h, q.r[3] + e]);
      if (t === null || !(t > 0.02) || (best && t >= best.t)) return;
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (flat && (x < q.r[0] - e || x > q.r[2] + e || z < q.r[1] - e || z > q.r[3] + e)) return;
      if (above && !flat && y < h - 0.04) { // through a side: the outside of the flat is cut away, and so is what is behind an opening
        const side = Math.abs(x - q.r[0] + e) < 0.002 ? 'W' : Math.abs(x - q.r[2] - e) < 0.002 ? 'E' : z < (q.r[1] + q.r[3]) / 2 ? 'N' : 'S', i = side === 'N' || side === 'S' ? 0 : 1, v = i ? z : x;
        const f = this.flat.quads.find((p) => p.wall === q.id && p.side === side && y > p.y0 && y < p.y1 && v > Math.min(p.a[i], p.b[i]) - e && v < Math.max(p.a[i], p.b[i]) + e);
        if (f ? f.kind === 'out' : !['part', 'new', 'door'].includes(q.kind)) return;
      }
      best = { id: q.id, kind: q.kind, name: q.name, t };
    };
    for (const q of this.flat.rects) if (!q.bare) look(q, q.h);
    for (const w of this.flat.may) if (w.out) look(w, 0.05);
    return best;
  }
  // Does this wall show a face to the camera?
  shows(id) { const c = this.camera.position; return this.mode !== 'doll' || (this.faces.get(id) ?? []).some((q) => q.n[0] * (c.x - q.a[0]) + q.n[2] * (c.z - q.a[1]) > 0); }

  plain(c) { const m = new THREE.MeshBasicMaterial({ color: c, toneMapped: false }); return m; }

  // Shows and hides layers for the view: no ceiling from above, nothing on walls that face away.
  layers() {
    const doll = this.mode !== 'walk', plan = this.mode === 'plan', c = this.camera.position, seen = (id) => this.shows(id);
    for (const o of this.shell.children) {
      const { layer, wall } = o.userData;
      o.visible = layer === 'ceil' || layer === 'out' ? !doll : layer === 'print' ? doll : layer === 'ghost' ? !!this.wallsOn : layer === 'cap' ? doll && seen(wall) : layer === 'bit' ? wall === 'floor' || seen(wall) : true;
    }
    for (const it of this.items.values()) if (it.root) {
      const a = it.piece.at;
      if (DOT.has(it.i)) this.place(it, true);
      if (DOT.has(it.i)) for (const o of it.parts) o.material = doll ? (it.shine > 0 ? this.dotOn : this.dotOff) : o.userData.own ?? o.material;
      it.root.visible = !it.hidden && (!doll || plan || (a !== 'wall' && a !== 'window' && a !== 'panel') || Math.sin(it.r) * (c.x - it.x) + Math.cos(it.r) * (c.z - it.z) > 0);
    }
    this.sea.visible = !doll;
  }

  // ------------------------------------------------ furniture
  async model(id) {
    if (!this.models.has(id)) this.models.set(id, (async () => {
      const p = this.facts.pieces[id];
      const [res] = await Promise.all([steady(`models/p/${id}.bin?v=${p.v ?? this.facts.v}`), MeshoptDecoder.ready]);
      if (!res.ok) throw new Error(`${p.name} did not load`);
      const bin = new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
      return p.chunks.map((c) => {
        const idx = new Uint8Array(c.ni * 4), v = new Uint8Array(c.nv * 16), g = new THREE.BufferGeometry();
        MeshoptDecoder.decodeGltfBuffer(idx, c.ni, 4, bin.subarray(c.i[0], c.i[0] + c.i[1]), 'TRIANGLES');
        MeshoptDecoder.decodeGltfBuffer(v, c.nv, 16, bin.subarray(c.v[0], c.v[0] + c.v[1]), 'ATTRIBUTES');
        const i32 = new Uint32Array(idx.buffer), u16 = new THREE.InterleavedBuffer(new Uint16Array(v.buffer), 8), i8 = new THREE.InterleavedBuffer(new Int8Array(v.buffer), 16);
        g.setIndex(new THREE.BufferAttribute(c.nv < 65536 ? new Uint16Array(i32) : i32, 1));
        g.setAttribute('position', new THREE.InterleavedBufferAttribute(u16, 3, 0));
        g.setAttribute('normal', new THREE.InterleavedBufferAttribute(i8, 3, 8, true));
        g.setAttribute('aAo', new THREE.InterleavedBufferAttribute(i8, 1, 11, true));
        const q = new Uint16Array(v.buffer), uv = new Float32Array(c.nv * 2);
        for (let i = 0; i < c.nv; i++) { uv[i * 2] = (q[i * 8 + 6] / 65535) * c.uvs[0] + c.uvo[0]; uv[i * 2 + 1] = (q[i * 8 + 7] / 65535) * c.uvs[1] + c.uvo[1]; }
        g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        g.boundingSphere = new THREE.Sphere(new V3(32768, 32768, 32768), 60000);
        return { g, m: c.m, uvo: c.uvo, uvs: c.uvs };
      });
    })().catch((e) => { this.models.delete(id); throw e; }));
    return this.models.get(id);
  }

  finishOf(it, part) { const d = it.piece.slots[part]; if (!d) return part; const f = it.s?.[part] ?? d[2]; return f ? `${d[1]}/${f}` : part; }

  // it: { id, i: piece id, x, y, z, r, flip, w (stretch along x), s: { slot: finish }, on, dim, K }
  put(it) {
    it.piece = this.facts.pieces[it.i];
    this.items.set(it.id, it);
    it.key = { item: it.id };
    this.place(it, true);
    this.show(it);
    this.blocksDirty = true;
  }
  // Fetches a piece and stands it in the room. If it cannot be had it keeps its place, and is tried again.
  show(it) {
    this.model(it.i).then(async (parts) => {
      if (this.items.get(it.id) !== it || it.root) return;
      const root = new THREE.Group(), cast = new THREE.Group(), p = it.piece, k = p.scale / 65535;
      it.parts = parts.map((c) => {
        const o = new THREE.Mesh(c.g, null); o.scale.setScalar(k); o.position.set(...p.lo); root.add(o);
        o.userData = c;
        if (!NO_SHADOW.has(plain(c.m)) && p.at !== 'rug') { const s = new THREE.Mesh(c.g, this.light.dark); s.scale.setScalar(k); s.position.set(...p.lo); cast.add(s); }
        return o;
      });
      it.cast = cast; it.folds = null; this.dress(it);
      await this.warm(root); if (this.items.get(it.id) !== it || it.root) return;
      it.root = root;
      if (it.open !== undefined) this.setCover(it, it.open);
      this.things.add(root); this.light.casters.add(cast);
      this.dress(it); this.place(it);
      this.light.moved(this.ball(it)); this.light.wake();
      this.relamp(); this.layers(); this.version++;
      it.ready?.();
    }).catch((e) => {
      console.warn(e); it.tries = (it.tries ?? 0) + 1; if (it.tries === 1) this.onfail?.(it, e);
      if (it.tries < 9) setTimeout(() => { if (this.items.get(it.id) === it && !it.root) this.show(it); }, 5000 * it.tries);
    });
  }

  // ------------------------------------------------ curtains and blinds
  windowOf(it) { return this.flat?.windows.filter((w) => !w.inner).map((w) => [Math.hypot(w.inside[0] - it.x, w.inside[1] - it.z), w]).sort((a, b) => a[0] - b[0])[0]?.[1]; }

  // How far something at a window is open, 0 to 1, as it was made.
  coverOf(it) {
    if (it.open !== undefined) return it.open;
    const { lo, hi } = it.piece;
    if (lo[1] > 1) { const w = this.windowOf(it), full = hi[1] - (w?.sill ?? 0.9); return clamp(1 - (hi[1] - lo[1] - 0.16) / (full - 0.16), 0, 1); }
    const f = this.foldsOf(it); if (!f?.length) return 1;
    const t = f.map((c) => clamp(1 - (c.wide / c.edge - 0.28) / 0.72, 0, 1));
    return f.length > 1 ? (Math.max(...t) + Math.min(...t)) / 2 : t[0];
  }

  // The cloth of a curtain: where each layer's outer edge is and how wide its panels are.
  foldsOf(it) {
    if (it.folds || !it.parts) return it.folds;
    const { lo, scale } = it.piece, k = scale / 65535, blind = lo[1] > 1; it.folds = [];
    it.parts.forEach((o, i) => {
      const from = o.geometry.attributes.position, n = from.count, p = new Float32Array(n * 3); let y0 = 9, y1 = -9, edge = 0, inner = 9;
      for (let j = 0; j < n; j++) { const x = from.getX(j) * k + lo[0], y = from.getY(j) * k + lo[1]; p[j * 3] = x; p[j * 3 + 1] = y; p[j * 3 + 2] = from.getZ(j) * k + lo[2]; y0 = Math.min(y0, y); y1 = Math.max(y1, y); edge = Math.max(edge, Math.abs(x)); inner = Math.min(inner, Math.abs(x)); }
      if (!blind && y1 - y0 < 1) return; // the rail stays put
      // stored in the same format as every other piece (whole numbers in a 3.2 m box): a new format would make the browser rebuild the shader, which takes seconds
      const g = new THREE.BufferGeometry(), buf = new THREE.InterleavedBuffer(new Uint16Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setIndex(o.geometry.index); g.setAttribute('position', new THREE.InterleavedBufferAttribute(buf, 3, 0)); for (const a of ['normal', 'aAo', 'uv']) g.setAttribute(a, o.geometry.attributes[a]);
      g.boundingSphere = new THREE.Sphere(new V3(32768, 32768, 32768), 60000);
      for (const m of [o, ...it.cast.children.filter((c) => c.geometry === o.geometry)]) { m.geometry = g; m.scale.setScalar(BOX / 65535); m.position.set(-BOX / 2, -0.2, -BOX / 2); }
      it.folds.push({ g, buf, p, edge, wide: edge - Math.max(0, inner - 0.02), sheer: /^sheer/.test(plain(this.finishOf(it, o.userData.m))), part: i });
    });
    return it.folds;
  }

  // Draws a curtain or blind: 0 shut, 1 open. With two layers, half way leaves only the sheers drawn.
  setCover(it, open) {
    if (!it.root || it.piece.at !== 'window') { it.open = open; return; }
    if (it.made === undefined) { it.open = undefined; it.made = this.coverOf(it); }
    it.open = open;
    const f = this.foldsOf(it), { lo, hi } = it.piece, blind = lo[1] > 1, both = f.some((c) => c.sheer) && f.some((c) => !c.sheer), top = hi[1] - 0.05;
    if (blind) { const w = this.windowOf(it), was = hi[1] - lo[1], now = mix(hi[1] - (w?.sill ?? 0.9) - 0.01, 0.16, open); it.fold = { y: (y) => (y > top - 0.005 ? y : y < lo[1] + 0.024 ? y + was - now : top - ((top - y) / (was - 0.074)) * (now - 0.074)) }; } else it.fold = { x: f.map((c) => { const t = both ? clamp(c.sheer ? open * 2 - 1 : open * 2, 0, 1) : open, w = c.edge * mix(1, 0.28, t); return { k: w / c.wide, e: c.edge, z: clamp(Math.sqrt(c.wide / w), 0.75, 1.5) }; }) };
    f.forEach((c, i) => {
      const a = c.buf.array, p = c.p, q = it.fold.x?.[i], k = 65535 / BOX;
      for (let j = 0, m = 0; j < p.length; j += 3, m += 4) {
        const x = blind ? p[j] : Math.sign(p[j]) * (q.e - (q.e - Math.abs(p[j])) * q.k), y = blind ? it.fold.y(p[j + 1]) : p[j + 1], z = blind ? p[j + 2] : 0.05 + (p[j + 2] - 0.05) * q.z;
        a[m] = (x + BOX / 2) * k; a[m + 1] = (y + 0.2) * k; a[m + 2] = (z + BOX / 2) * k;
      }
      c.buf.needsUpdate = true;
    });
    this.blocksDirty = true; this.version++;
  }
  // The same change for the blocks the light runs into.
  foldBox(it, b) {
    if (!it.fold) return b;
    if (it.fold.y) { const y0 = it.fold.y(b.p[1] - b.h[1]), y1 = it.fold.y(b.p[1] + b.h[1]); return { ...b, p: [b.p[0], (y0 + y1) / 2, b.p[2]], h: [b.h[0], Math.max((y1 - y0) / 2, 0.004), b.h[2]] }; }
    if (b.h[1] < 0.5) return b;
    const i = it.folds.findIndex((c) => it.parts[c.part].userData.m === b.c), q = it.fold.x[Math.max(0, i)], out = Math.abs(b.p[0]) + b.h[0], at = Math.max(0, Math.abs(b.p[0]) - b.h[0]), move = (x) => q.e - (q.e - x) * q.k, x1 = move(Math.min(out, q.e)), x0 = Math.max(0, move(at));
    return { ...b, p: [Math.sign(b.p[0] || 1) * (x0 + x1) / 2, b.p[1], b.p[2]], h: [(x1 - x0) / 2, b.h[1], b.h[2]] };
  }

  // Parts that light up: how bright they look, and can be in daylight.
  glowOf(m) { return GLOW[plain(m)] ?? (this.facts.fixed[m]?.e ? [1.4, 0.55] : null); }

  // Puts the chosen finishes on.
  dress(it) {
    for (const o of it.parts ?? []) {
      const c = o.userData, key = this.finishOf(it, c.m), d = this.facts_(key) ?? {}, glow = this.glowOf(c.m), { lo, hi } = it.piece;
      const fit = key !== c.m && d.map && !d.ts ? [c.uvo[0], c.uvo[1], c.uvs[0], c.uvs[1], ...(key.startsWith('art/') ? [(hi[0] - lo[0]) / (hi[1] - lo[1])] : [])] : null;
      o.material = this.material(key, { fit, own: glow ? `#${it.id}` : '', thin: it.piece.at === 'window' && (/^(sheer|linen|drape|blackout)/.test(plain(key)) || key.startsWith('cloth/')) });
      o.renderOrder = plain(key) === 'glassClear' ? 4 : o.material.transparent ? 3 : it.piece.at === 'rug' ? (it.piece.layer ?? 1) - 3 : 0;
      o.userData = { ...c, own: o.material };
      if (it.piece.at === 'rug') { o.material.polygonOffset = true; o.material.polygonOffsetFactor = -(it.piece.layer ?? 1); o.material.polygonOffsetUnits = -(it.piece.layer ?? 1) * 4; }
    }
    this.blocksDirty = true; this.version++;
  }

  place(it, quiet) {
    if (it.root) for (const g of [it.root, it.cast]) { g.position.set(it.x, it.y, it.z); g.rotation.y = it.r; g.scale.set((it.flip ? -1 : 1) * (it.w ?? 1), 1, 1); }
    if (it.root && DOT.has(it.i) && this.mode !== 'walk') { it.root.scale.multiplyScalar(0.5); it.root.position.y += H * 0.5; } // small markers, still up at the ceiling
    if (!quiet) { this.blocksDirty = true; this.version++; }
  }

  // Call when a piece has come to rest after moving from `was`.
  settle(it, was) { this.light.moved(this.ball(it), ...(was ? [was] : [])); this.light.wake(24); this.relamp(); this.layers(); }
  ball(it) { const { lo, hi } = it.piece; return [it.x, it.y + (lo[1] + hi[1]) / 2, it.z, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + 0.2]; }

  take(it) {
    this.items.delete(it.id);
    if (it.root) { this.things.remove(it.root); this.light.casters.remove(it.cast); }
    for (const [k, m] of this.mats) if (k.endsWith(`#${it.id}`)) { m.dispose(); this.mats.delete(k); }
    this.light.moved(this.ball(it)); this.light.wake();
    this.blocksDirty = true; this.relamp(); this.version++;
  }

  // Empties the flat, and hands the graphics memory of its furniture and finishes back.
  clear() {
    for (const it of [...this.items.values()]) this.take(it);
    for (const m of this.mats.values()) { for (const k of ['map', 'normalMap', 'emissiveMap']) if (m[k] && m[k] !== WHITE && m[k] !== UP) m[k].dispose(); m.dispose(); }
    this.mats.clear();
    for (const p of this.models.values()) p.then((parts) => parts.forEach((c) => c.g.dispose())).catch(() => {});
    for (const g of [...(this.coveMeshes ?? []), ...this.shell.children]) { g.parent?.remove(g); g.geometry?.dispose(); }
    this.coveMeshes = []; this.coveLamps = []; this.coveBlocks = [];
  }

  // ------------------------------------------------ light
  blocks() {
    const out = [];
    for (const it of this.items.values()) {
      if (it.piece.at === 'rug') continue;
      const s = Math.sin(it.r), c = Math.cos(it.r), w = it.w ?? 1, f = it.flip ? -1 : 1;
      for (const b0 of it.piece.boxes) {
        const b = this.foldBox(it, b0);
        const [x, z] = world(it, b.p[0] * w, b.p[2]), q = b.m;
        // turn about y after the block's own turn; a mirrored piece mirrors that too
        const m = q ? [f * q[0], f * q[1], f * q[2], q[3], q[4], q[5], q[6], q[7], q[8]] : [f, 0, 0, 0, 1, 0, 0, 0, 1];
        out.push({ p: [x, it.y + b.p[1], z], h: [b.h[0] * w, b.h[1], b.h[2]], m: [c * m[0] + s * m[6], c * m[1] + s * m[7], c * m[2] + s * m[8], m[3], m[4], m[5], -s * m[0] + c * m[6], -s * m[1] + c * m[7], -s * m[2] + c * m[8]], c: this.tone(this.finishOf(it, b.c)), a: b.a });
      }
    }
    return out;
  }

  // Works out every lamp in the flat from the pieces, the master switch and the coves.
  relamp() {
    let sum = 0, dyed = 0;
    const out = [], all = this.lamps, white = (it) => kelvins(all.warm ?? it.K ?? it.piece.K ?? 2900);
    for (const it of this.items.values()) {
      const p = it.piece;
      if (!p.lamps.length) continue;
      const on = all.on && (it.on ?? !p.off), dim = on ? (it.dim ?? 1) * all.dim : 0;
      it.shine = dim;
      if (dim <= 0) continue;
      const hue = it.c ?? p.glow, tint = hue ? new THREE.Color(hue).toArray().map((v, _, a) => v / Math.max(0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2], 0.2)) : white(it);
      for (const l of p.lamps) { sum += l.lm * dim; if (it.c && !l.K) dyed += l.lm * dim; }
      p.lamps.forEach((l, j) => {
        const [x, z] = world(it, l.p[0] * (it.w ?? 1), l.p[2]), kind = l.kind ?? p.lamp ?? 'soft';
        const cone = l.cone ?? p.cone ?? 0.74, tone = l.K ? kelvins(l.K) : tint, cd = kind === 'spot' ? (l.lm / (6.2832 * (1 - (cone + 0.1)))) : (l.lm / 12.566) * (kind === 'soft' ? 1.9 : 1);
        const o = { p: [x, it.y + l.p[1], z], c: tone.map((v) => (v * cd * dim) / 1000), kind, cone, fine: l.fine ?? p.fine, far: kind === 'spot' ? 6 : clamp(2.2 + Math.sqrt(l.lm) * 0.13, 3, 6), key: (it.keys ??= [])[j] ??= {} };
        if (l.span) { const s = Math.sin(it.r), c = Math.cos(it.r), u = l.span[0] * (it.flip ? -1 : 1) * (it.w ?? 1); o.span = [u * c + l.span[2] * s, l.span[1], -u * s + l.span[2] * c]; }
        out.push(o);
      });
    }
    for (const c of this.coveLamps ?? []) if (all.on) out.push({ ...c, c: kelvins(all.warm ?? 2900).map((v) => (v * c.lm * all.dim * 1.9) / 12.566 / 1000) });
    this.tinted = sum ? dyed / sum : 0; // coloured light should stay coloured: see balance()
    this.light.setLamps(out);
    this.light.wake(); this.version++;
    if (this.flat) this.layers();
  }

  // Cove lighting: a dropped edge round the ceiling with a strip of light behind it.
  setCoves(zones) {
    for (const g of this.coveMeshes ?? []) { this.scene.remove(g); g.geometry.dispose(); }
    this.coveMeshes = []; this.coveLamps = []; this.coveBlocks = [];
    for (const f of areas) {
      if (!zones.includes(f.zone)) continue;
      const [x0, z0, x1, z1] = f.r, w = 0.28, y = H - 0.17;
      if (x1 - x0 < 1.2 || z1 - z0 < 1.0) continue;
      const parts = [[x0, z0, x1, z0 + w], [x0, z1 - w, x1, z1], [x0, z0 + w, x0 + w, z1 - w], [x1 - w, z0 + w, x1, z1 - w]];
      const g = join(parts.map(([a, b, c, d]) => new THREE.BoxGeometry(c - a, H - y, d - b).translate((a + c) / 2, (y + H) / 2, (b + d) / 2)));
      const m = new THREE.Mesh(g, this.material('wall/white')); m.userData.ceiling = true; this.scene.add(m); this.coveMeshes.push(m);
      const s = join([[x0 + w, z0 + w, x1 - w, z0 + w + 0.05], [x0 + w, z1 - w - 0.05, x1 - w, z1 - w], [x0 + w, z0 + w, x0 + w + 0.05, z1 - w], [x1 - w - 0.05, z0 + w, x1 - w, z1 - w]].map(([a, b, c, d]) => new THREE.BoxGeometry(c - a, 0.006, d - b).translate((a + c) / 2, H - 0.006, (b + d) / 2)));
      const e = new THREE.Mesh(s, this.material('led', { own: '#cove' })); e.userData.ceiling = true; this.scene.add(e); this.coveMeshes.push(e);
      for (const [a, b, c, d] of parts) this.coveBlocks.push({ p: [(a + c) / 2, (y + H) / 2, (b + d) / 2], h: [(c - a) / 2, (H - y) / 2, (d - b) / 2], c: [0.86, 0.84, 0.8] });
      const lx = x1 - x0 - 2 * w, lz = z1 - z0 - 2 * w, lm = 260;
      for (const [cx, cz, sx, sz] of [[(x0 + x1) / 2, z0 + w + 0.07, lx / 2, 0], [(x0 + x1) / 2, z1 - w - 0.07, lx / 2, 0], [x0 + w + 0.07, (z0 + z1) / 2, 0, lz / 2], [x1 - w - 0.07, (z0 + z1) / 2, 0, lz / 2]]) this.coveLamps.push({ p: [cx, H - 0.1, cz], span: [sx, 0, sz], lm: lm * 2 * Math.max(sx, sz), kind: 'soft', key: {} });
    }
    this.blocksDirty = true; this.relamp();
  }

  setTime(minutes, day) {
    this.time = minutes; this.day = day;
    const d = sunAt(minutes, day), [sun, zen, hor, sea] = skyFor(d.y);
    if (d.y < 0.01) this.light.setSun(new V3(d.x, Math.max(d.y, 0.02), d.z).normalize(), [0, 0, 0]); else this.light.setSun(d, sun);
    this.light.setSky(zen, hor, sea);
    this.sunY = d.y;
    const u = this.sea.material.uniforms, dusk = clamp(1 - Math.abs(d.y - 0.02) / 0.2, 0, 1);
    u.uNight.value = clamp((0.02 - d.y) / 0.16, 0, 1);
    u.uTint.value.set(mix(1, 1.12, dusk), mix(1, 0.72, dusk), mix(1, 0.58, dusk)).multiplyScalar(mix(1, 0.8, dusk));
    u.uSun.value.copy(d); u.uLow.value = clamp((0.3 - d.y) / 0.22, 0, 1) * clamp((d.y + 0.12) / 0.09, 0, 1);
    this.light.wake(); this.version++;
  }

  makeSea() {
    const u = { uDayV: { value: WHITE }, uNightV: { value: WHITE }, uNight: { value: 0 }, uEve: look.uEve, uGain: { value: 1 }, uTint: { value: new V3(1, 1, 1) }, uSun: { value: new V3(0, 1, 0) }, uLow: { value: 0 } };
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide, uniforms: u, depthWrite: false,
      vertexShader: 'varying vec2 v; varying vec3 w; void main(){ v = vec2( 1.0 - uv.x, uv.y ); w = ( modelMatrix * vec4( position, 1.0 ) ).xyz - cameraPosition; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `uniform sampler2D uDayV, uNightV; uniform float uNight, uGain, uLow; uniform vec3 uTint, uSun; varying vec2 v; varying vec3 w;
        void main(){ vec2 p = vec2( v.x * 2.0, v.y ); vec3 c = mix( texture2D( uDayV, p ).rgb * 1.9 * uTint, texture2D( uNightV, p ).rgb * 0.5, uNight );
          // when the sun is low the horizon burns, most of all on its side of the sky, and the sea takes on some of it
          vec3 d = normalize( w ); float by = 0.5 + 0.5 * dot( normalize( d.xz ), normalize( uSun.xz + 1e-4 ) ), k = uLow * mix( 0.4, 1.0, by * by ) * ( d.y > 0.0 ? exp( - d.y * 3.2 ) : 0.62 * exp( d.y * 5.0 ) );
          vec3 warm = mix( vec3( 1.0, 0.47, 0.2 ), vec3( 1.0, 0.68, 0.52 ), smoothstep( 0.0, 0.4, d.y ) ); float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
          c = mix( c, warm * ( l * 1.25 + 0.05 ), k ) * uGain;
        gl_FragColor = vec4( c, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    });
    this.sea = new THREE.Mesh(new THREE.CylinderGeometry(60, 60, 80, 64, 1, true), m);
    this.sea.position.set(7, 6, 4.5); this.sea.rotation.y = Math.PI; this.sea.renderOrder = -5; this.sea.visible = false;
    this.scene.add(this.sea);
    Promise.all([texture('a_view_day'), texture('a_view_night')]).then(([d, n]) => { u.uDayV.value = d; u.uNightV.value = n; this.version++; });
  }

  // A light meter for the eye: the average light in part of the flat, read back now and then.
  makeMeter() {
    const full = this.renderer.extensions.has('EXT_color_buffer_float'); // some tablets only draw into half-precision pictures
    this.meterRT = new THREE.WebGLRenderTarget(1, 1, { type: full ? THREE.FloatType : THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.meterMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { ...this.light.u, uBox: { value: new THREE.Vector4(0, 0, 13, 9) } },
      vertexShader: 'precision highp float; in vec3 position; void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
      fragmentShader: `precision highp float; precision highp int; uniform sampler2D uA, uB, uDA, uDB; uniform vec4 uG, uAt, uBox; out vec4 o;
        void main() { vec4 s = vec4( 0.0 ); float n = 0.0;
          for ( int j = 0; j < 12; j ++ ) for ( int i = 0; i < 12; i ++ ) for ( int k = 0; k < 3; k ++ ) {
            vec3 p = vec3( mix( uBox.x, uBox.z, ( float( i ) + 0.5 ) / 12.0 ), 0.5 + 0.6 * float( k ), mix( uBox.y, uBox.w, ( float( j ) + 0.5 ) / 12.0 ) );
            ivec3 c = ivec3( ( p - vec3( -0.4, -0.1, -0.4 ) ) / uG.w ); int cols = int( uAt.x ); ivec2 px = ivec2( ( c.y % cols ) * int( uG.x ) + c.x, ( c.y / cols ) * int( uG.z ) + c.z );
            vec4 b = texelFetch( uB, px, 0 ); if ( b.a < 0.5 ) continue;
            vec3 e = ( b.rgb + texelFetch( uDB, px, 0 ).rgb ) * 3.14159; float y = max( dot( e, vec3( 0.2126, 0.7152, 0.0722 ) ), 1e-5 );
            s += vec4( e / y, log( y ) ); n += 1.0; }
          o = n > 0.0 ? s / n : vec4( 1.0, 1.0, 1.0, -3.0 ); }`,
    });
    this.meterOut = new Float32Array(4); this.meterBusy = false; this.cast = [1, 1, 1];
  }
  async meter(box) {
    if (this.meterBusy) return;
    this.meterBusy = true;
    const r = this.renderer, q = this.light.quad, was = q.material, auto = r.autoClear;
    this.meterMat.uniforms.uBox.value.set(...box);
    r.autoClear = false; q.material = this.meterMat; r.setRenderTarget(this.meterRT); r.render(this.light.quadScene, this.light.quadCam); r.setRenderTarget(null); q.material = was; r.autoClear = auto;
    // read it back when the card gets round to it, so that nothing has to wait
    try {
      const gl = r.getContext(), buf = (this.meterBuf ??= gl.createBuffer());
      r.setRenderTarget(this.meterRT); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.bufferData(gl.PIXEL_PACK_BUFFER, 16, gl.STREAM_READ); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); r.setRenderTarget(null);
      const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
      for (let i = 0; i < 400 && gl.clientWaitSync(done, 0, 0) === gl.TIMEOUT_EXPIRED; i++) await new Promise((ok) => setTimeout(ok, 5));
      gl.deleteSync(done); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.meterOut); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      const v = this.meterOut; if (isFinite(v[3])) { this.avg = Math.exp(v[3]); this.cast = [v[0], v[1], v[2]]; }
    } catch { /* context gone */ }
    this.meterBusy = false;
  }
  // The eye opens up in the dark, but not all the way: a dim room still looks dim.
  wantExposure() { return clamp((this.mode === 'walk' ? 3.5 : 4.0) * Math.max(this.avg, 0.0004) ** -0.76, 0.4, 230); }

  // The eye also takes most of the colour out of the light, so lamplight looks golden, not orange.
  balance(dt) {
    // the warmth of the light in mireds, from how red it is against blue; then most of the way back to daylight,
    // though less so when the sun is low, or golden hour would look like noon
    const ratio = clamp(this.cast[0] / Math.max(this.cast[2], 1e-3), WARM[0][1], WARM.at(-1)[1]), i = Math.max(1, WARM.findIndex((q) => q[1] >= ratio)), [a, b] = [WARM[i - 1], WARM[i]];
    const now = mix(a[0], b[0], (ratio - a[1]) / (b[1] - a[1])), y = this.sunY ?? 1, low = clamp((0.34 - y) / 0.28, 0, 1) * clamp((y + 0.07) / 0.06, 0, 1), seen = 154 + (now - 154) * Math.max(mix(0.36, 0.9, this.tinted ?? 0), 0.36 + 0.34 * low), from = kelvins(1e6 / now), into = kelvins(1e6 / seen);
    const g = this.light.u.uWhite.value, k = 1 - Math.exp(-dt * 3.2), to = into.map((v, j) => clamp(v / Math.max(from[j], 0.03), 0.3, 6));
    g.set(g.x * (to[0] / g.x) ** k, g.y * (to[1] / g.y) ** k, g.z * (to[2] / g.z) ** k);
    look.uEve.value = 0;
  }

  // Shiny things reflect the room round (x, z), captured once the light has come to rest.
  reflect(x, z) {
    const sig = `${x.toFixed(1)} ${z.toFixed(1)} ${this.version}`;
    if (this.envAt === sig) return;
    this.envAt = sig;
    const mode = this.mode;
    this.mode = 'walk'; this.layers(); for (const m of this.coveMeshes ?? []) m.visible = true;
    this.marks.visible = false; this.cubeCam.position.set(x, 1.4, z);
    const g = this.sea.material.uniforms.uGain.value;
    this.cubeCam.update(this.renderer, this.scene);
    this.sea.material.uniforms.uGain.value = g; this.marks.visible = true;
    this.mode = mode; this.layers();
    const next = this.pmrem.fromCubemap(this.cube.texture);
    this.env?.dispose(); this.env = next; this.scene.environment = next.texture;
    const w = this.light.u.uWhite.value; this.light.u.uEnvGain.value.set(1 / w.x, 1 / w.y, 1 / w.z).multiplyScalar(1.25 / this.exposure); // undo the eye's own correction, or it counts twice
    this.light.u.uRef.value = Math.max(this.avg, 0.002);
  }

  glow() {
    const w = this.light.u.uWhite.value, eye = [w.x, w.y, w.z]; // a lit shade is seen in its own warm white: the picture's colour correction must not turn it blue
    const e = this.exposure, set = (m, name, k) => { const [seen, real] = this.glowOf(name); m.emissiveIntensity = k > 0 ? Math.min(seen / e, real) * mix(0.35, 1, k) : 0; };
    for (const it of this.items.values()) for (const o of it.parts ?? []) if (this.glowOf(o.userData.m)) {
      const m = o.userData.own ?? o.material, name = plain(o.userData.m);
      set(m, o.userData.m, it.shine ?? 0);
      if (GLOW[name] && !['neonSign', 'rgb', 'screen'].includes(name)) { const k = it.c ? new THREE.Color(it.c).toArray() : kelvins(this.lamps.warm ?? it.K ?? it.piece.K ?? 2900), t = Math.max(...k); m.emissive.setRGB(...k.map((v, j) => mix(1, v / t, it.c ? 0.7 : 0.3) / eye[j])); if (name === 'amber') m.emissive.multiply(TINT.amber); if (name === 'capiz') m.emissive.multiply(TINT.capiz); }
    }
    const cove = this.mats.get('led#cove');
    if (cove) { set(cove, 'led', this.lamps.on ? this.lamps.dim : 0); const k = kelvins(this.lamps.warm ?? 2900), t = Math.max(...k); cove.emissive.setRGB(...k.map((v, j) => mix(1, v / t, 0.3) / eye[j])); }
  }

  // A small thing that is not in the catalogue, lit like everything else: [[geometry, colour], ...]
  prop(list) {
    const g = new THREE.Group();
    for (const [geo, c] of list) {
      const m = this.light.patch(new THREE.MeshStandardMaterial({ color: c, roughness: 0.42, map: WHITE, normalMap: UP })); m.normalScale.setScalar(0); m.defines = { ...m.defines, USE_AO_ATTR: '' };
      geo.setAttribute('aAo', new THREE.BufferAttribute(new Uint8Array(geo.attributes.position.count).fill(255), 1, true)); g.add(new THREE.Mesh(geo, m));
    }
    return g;
  }

  // ------------------------------------------------ marks: the selection, and gaps
  makeMarks() {
    this.marks = new THREE.Group(); this.scene.add(this.marks);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { uSize: { value: new THREE.Vector2(1, 1) }, uCol: { value: new THREE.Color('#e8a13c') }, uPx: { value: 0.01 } },
      vertexShader: 'varying vec2 v; uniform vec2 uSize; void main(){ v = ( uv - 0.5 ) * uSize; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `varying vec2 v; uniform vec2 uSize; uniform vec3 uCol; uniform float uPx;
        void main(){ float r = min( 0.05, min( uSize.x, uSize.y ) * 0.3 ); vec2 q = abs( v ) - uSize * 0.5 + r + uPx * 2.0; float d = length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) - r;
        float line = 1.0 - smoothstep( uPx * 1.1, uPx * 2.0, abs( d ) ); gl_FragColor = vec4( uCol, max( line, d < 0.0 ? 0.13 : 0.0 ) );
        #include <colorspace_fragment>
        }`,
    });
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); this.ring.renderOrder = 9; this.ring.visible = false; this.marks.add(this.ring);
  }
  mark(it, bad) {
    this.ring.visible = !!it;
    if (it) {
      const { lo, hi, at } = it.piece, w = (hi[0] - lo[0]) * (it.w ?? 1) + 0.06, m = this.ring.material.uniforms, wall = at === 'wall' || at === 'window' || at === 'panel', d = (wall ? hi[1] - lo[1] : hi[2] - lo[2]) + 0.06;
      const [x, z] = world(it, ((lo[0] + hi[0]) / 2) * (it.w ?? 1), wall ? 0.012 : (lo[2] + hi[2]) / 2);
      this.ring.position.set(x, wall ? it.y + (lo[1] + hi[1]) / 2 : at === 'ceiling' ? 0.02 : it.y + 0.016, z);
      this.ring.rotation.set(wall ? 0 : -Math.PI / 2, wall ? it.r : 0, wall ? 0 : it.r, 'YXZ');
      this.ring.scale.set(w, d, 1); m.uSize.value.set(w, d); m.uCol.value.set(bad ? '#d8452e' : '#e59a2f');
      m.uPx.value = (2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.position.distanceTo(this.ring.position)) / this.renderer.domElement.clientHeight;
    }
    this.version++;
  }

  // ------------------------------------------------ pointing at things
  ray(x, y) {
    const b = this.renderer.domElement.getBoundingClientRect(), r = (this.caster ??= new THREE.Raycaster());
    r.setFromCamera(new THREE.Vector2(((x - b.left) / b.width) * 2 - 1, 1 - ((y - b.top) / b.height) * 2), this.camera);
    return r.ray;
  }

  // The nearest piece along a ray: { it, t }
  pick(ray, skip) {
    let best = null;
    const { origin: o, direction: d } = ray;
    for (const it of this.items.values()) {
      if (it === skip || !it.root?.visible) continue;
      const w = it.w ?? 1, [ox, oz] = local(it, o.x, o.z), s = Math.sin(it.r), c = Math.cos(it.r), u = d.x * c - d.z * s;
      const O = [ox / w, o.y - it.y, oz], D = [(it.flip ? -u : u) / w, d.y, d.x * s + d.z * c], { lo, hi, boxes, at } = it.piece, pad = 0.012;
      const t = slab(O, D, lo.map((v) => v - pad), hi.map((v) => v + pad));
      if (t === null || (best && t > best.t)) continue;
      let hit = null;
      for (const b of boxes) {
        const P = b.m ? turnBack(b.m, O[0] - b.p[0], O[1] - b.p[1], O[2] - b.p[2]) : [O[0] - b.p[0], O[1] - b.p[1], O[2] - b.p[2]], Q = b.m ? turnBack(b.m, ...D) : D;
        const e = slab(P, Q, b.h.map((v) => -v - 0.02), b.h.map((v) => v + 0.02));
        if (e !== null && (hit === null || e < hit)) hit = e;
      }
      if (hit === null) { if (Math.max(hi[0] - lo[0], hi[2] - lo[2]) > 0.5 && at !== 'rug' && at !== 'window') continue; hit = t; } // small things are easy to hit; big ones only where they are solid
      if (!best || hit < best.t) best = { it, t: hit };
    }
    return best;
  }

  // The nearest face of the flat along a ray that is turned towards us: { q, t, p }
  surface(ray, kinds = ['wall', 'floor']) {
    const { origin: o, direction: d } = ray; let best = null;
    for (const q of this.flat.quads) {
      if (!kinds.includes(q.kind)) continue;
      const dn = d.x * q.n[0] + d.y * q.n[1] + d.z * q.n[2];
      if (dn > -1e-5) continue;
      const p0 = q.a ? [q.a[0], q.y0, q.a[1]] : [q.r[0], q.y, q.r[1]], t = ((p0[0] - o.x) * q.n[0] + (p0[1] - o.y) * q.n[1] + (p0[2] - o.z) * q.n[2]) / dn;
      if (t < 0.01 || (best && t > best.t)) continue;
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, e = 1e-3;
      if (q.a ? y < q.y0 - e || y > q.y1 + e || x < Math.min(q.a[0], q.b[0]) - e || x > Math.max(q.a[0], q.b[0]) + e || z < Math.min(q.a[1], q.b[1]) - e || z > Math.max(q.a[1], q.b[1]) + e : x < q.r[0] - e || x > q.r[2] + e || z < q.r[1] - e || z > q.r[3] + e) continue;
      best = { q, t, p: [x, y, z] };
    }
    return best;
  }

  // ------------------------------------------------ drawing
  size(w, h, ratio) { this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.version++; }

  get busy() { return !this.light.settled || this.blocksDirty; }

  // One frame. work: rounds of light to add.
  draw(dt, box, work = 1) {
    if (this.cold) return false;
    if (this.blocksDirty) { this.light.setBlocks([...this.blocks(), ...(this.coveBlocks ?? [])]); this.blocksDirty = false; this.light.wake(24); }
    if (!this.light.settled) { for (let i = 0; i < work; i++) this.light.step(); this.meter(box); this.version++; }
    const want = this.wantExposure();
    if (Math.abs(want / this.exposure - 1) > 0.004) { this.exposure *= (want / this.exposure) ** (1 - Math.exp(-dt * 3.2)); this.version++; }
    if (this.version === this.drawn) return false;
    this.glow();
    this.balance(dt);
    this.light.u.uFill.value.set(...this.cast).multiplyScalar(this.avg * (this.mode === 'walk' ? 0 : 0.8));
    this.renderer.toneMappingExposure = this.exposure;
    this.sea.material.uniforms.uGain.value = 1 / this.exposure;
    for (const m of this.coveMeshes ?? []) m.visible = this.mode === 'walk';
    this.renderer.render(this.scene, this.camera);
    this.drawn = this.version;
    return true;
  }

  dispose() { this.light.dispose(); this.renderer.dispose(); }
}

// [mireds, red against blue] of a glowing body, from cool sky to candle
const WARM = Array.from({ length: 40 }, (_, i) => { const m = 80 + i * 11, k = kelvins(1e6 / m); return [m, k[0] / Math.max(k[2], 0.02)]; });
const TINT = { amber: new THREE.Color('#e38a2a'), capiz: new THREE.Color('#e06a35') };
const turnBack = (m, x, y, z) => [m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z];
function slab(o, d, lo, hi) {
  let a = 0, b = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo[i] || o[i] > hi[i]) return null; continue; }
    const p = (lo[i] - o[i]) / d[i], q = (hi[i] - o[i]) / d[i];
    a = Math.max(a, Math.min(p, q)); b = Math.min(b, Math.max(p, q));
  }
  return b >= a && b > 0 ? a : null;
}
// Many small boxes in one mesh.
function join(list) {
  let nv = 0, ni = 0;
  for (const g of list) { nv += g.attributes.position.count; ni += g.index.count; }
  const v = new Float32Array(nv * 3), n = new Float32Array(nv * 3), u = new Float32Array(nv * 2), i = new Uint32Array(ni), out = new THREE.BufferGeometry();
  let a = 0, b = 0;
  for (const g of list) {
    v.set(g.attributes.position.array, a * 3); n.set(g.attributes.normal.array, a * 3); u.set(g.attributes.uv.array, a * 2);
    for (let k = 0; k < g.index.count; k++) i[b + k] = g.index.array[k] + a;
    a += g.attributes.position.count; b += g.index.count; g.dispose();
  }
  out.setAttribute('position', new THREE.BufferAttribute(v, 3)); out.setAttribute('normal', new THREE.BufferAttribute(n, 3)); out.setAttribute('uv', new THREE.BufferAttribute(u, 2));
  out.setAttribute('aAo', new THREE.BufferAttribute(new Uint8Array(nv).fill(255), 1, true)); out.setIndex(new THREE.BufferAttribute(i, 1));
  return out;
}
export { local, world, zoneAt };
