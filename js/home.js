// The smart home in the builder: what the lamps, curtains, fans and robot in
// the flat can do together. No buttons here; build.js draws those.
import * as THREE from 'three';
import { sunAt, local } from './stage.js';
import { zoneAt, areas, ZONES } from './flat.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, PI = Math.PI;
const NAME = Object.fromEntries(ZONES), low = (z) => NAME[z].toLowerCase();
const say = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

// ------------------------------------------------------------- the sun and prayer times
// The minute at which the sun passes a height (as a sine), looking forward from a time.
function whenSun(day, sine, from, to, up) { for (let t = from; t < to; t++) { const a = sunAt(t, day).y, b = sunAt(t + 1, day).y; if (up ? a < sine && b >= sine : a >= sine && b < sine) return t + 1; } return null; }
export function sunTimes(day) { return { rise: whenSun(day, -0.0145, 300, 540, true), set: whenSun(day, -0.0145, 1000, 1260, false) }; }
export function prayerTimes(day) {
  const s = (deg) => Math.sin((deg * PI) / 180), { rise, set } = sunTimes(day);
  let noon = 720, top = -1; for (let t = 720; t < 860; t++) { const y = sunAt(t, day).y; if (y > top) { top = y; noon = t; } }
  const lean = Math.tan(Math.acos(clamp(top, -1, 1))), asr = Math.sin(Math.atan(1 / (1 + lean))); // when a shadow has grown by its own height
  return [['Subuh', whenSun(day, -s(20), 240, 480, true)], ['Zohor', noon + 1], ['Asar', whenSun(day, asr, noon + 60, 1100, false)], ['Maghrib', set + 1], ['Isyak', whenSun(day, -s(18), set, 1320, false)]];
}

// ------------------------------------------------------------- mood lighting
// Colours for lamps that can change colour, spread round the room.
export const MOODS = [
  ['warm', 'Lamplight', null], ['sunset', 'Kallang sunset', ['#ff7a35', '#ffb45e', '#ff4d6b']], ['sea', 'Night sea', ['#1f9fc4', '#3d6df2', '#6fe0cf']], ['aurora', 'Aurora', ['#35e08c', '#4f7dff', '#b565ff']],
  ['blush', 'Blush', ['#ff8fae', '#ffc9b8', '#d58bff']], ['deck', 'Boat deck, 1912', ['#ff9a3a', '#1c7f8c', '#ffbf73']],
];

// Does the line from a to b pass through a wall?
function crosses(ax, az, bx, bz, [x0, z0, x1, z1]) { let a = 0.02, b = 1; for (const [p, d, lo, hi] of [[ax, bx - ax, x0, x1], [az, bz - az, z0, z1]]) { if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return false; continue; } const u = (lo - p) / d, v = (hi - p) / d; a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v)); } return b > a; }

const isMain = (p) => p.at === 'ceiling' && (['can', 'down1', 'down4', 'fan'].includes(p.id) || /fan/i.test(p.name));
const isScreen = (p) => !!p.off;

export class Home {
  // ctx: { stage, state(), eye, view(), relight(), retime(), log(text) }
  constructor(ctx) { this.ctx = ctx; this.moves = new Map(); this.day = null; this.robot = null; this.near = null; this.shaded = new Set(); }
  get stage() { return this.ctx.stage; }
  get all() { return [...this.stage.items.values()]; }
  zoneOf(it) { const c = [it.x + Math.sin(it.r) * 0.35, it.z + Math.cos(it.r) * 0.35]; return zoneAt(...c) ?? zoneAt(it.x, it.z) ?? 'living'; }
  lamps(zone) { return this.all.filter((it) => it.piece.lamps.length && !isScreen(it.piece) && (!zone || this.zoneOf(it) === zone)); }
  covers(zone) { return this.all.filter((it) => it.piece.at === 'window' && (!zone || this.zoneOf(it) === zone)); }
  screens(zone) { return this.all.filter((it) => isScreen(it.piece) && (!zone || this.zoneOf(it) === zone)); }
  fans(zone) { return this.all.filter((it) => /fan/i.test(it.piece.name) && it.piece.at === 'ceiling' && (!zone || this.zoneOf(it) === zone)); }
  lit(it) { return this.ctx.state().lamps.on && (it.on ?? !it.piece.off) ? it.dim ?? 1 : 0; }

  // ------------------------------------------------ gentle changes
  move(it, what, to, secs) {
    const from = what === 'open' ? this.stage.coverOf(it) : this.lit(it);
    if (Math.abs(from - to) < 0.01) { this.moves.delete(`${it.id} ${what}`); return false; }
    this.moves.set(`${it.id} ${what}`, { it, what, from, to, t: 0, secs: Math.max(0.05, secs) });
    return true;
  }
  // lamps: a level for each kind, or one level for all; K and c set the colour (null puts a lamp's own back)
  light(list, level, { secs = 1.6, K, c } = {}) {
    let n = 0;
    for (const [i, it] of list.entries()) {
      if (K !== undefined) { if (K && !it.piece.glow) it.K = K; else delete it.K; }
      if (c !== undefined) { if (c && !isMain(it.piece)) it.c = c[i % c.length]; else delete it.c; }
      const v = typeof level === 'number' ? level : isMain(it.piece) ? level.main : level.lamp;
      if (this.move(it, 'dim', v, secs)) n++;
    }
    if (K !== undefined || c !== undefined) this.ctx.relight();
    return n;
  }
  cover(list, open, secs = 3.2) { let n = 0; for (const it of list) if (this.move(it, 'open', open, secs)) n++; return n; }

  // true while anything is still moving
  tick(dt, raw = dt) {
    let lamps = false;
    for (const [k, m] of this.moves) {
      if (!this.stage.items.has(m.it.id)) { this.moves.delete(k); continue; }
      m.t = Math.min(1, m.t + dt / m.secs);
      const e = m.t < 0.5 ? 2 * m.t * m.t : 1 - (-2 * m.t + 2) ** 2 / 2, v = mix(m.from, m.to, m.what === 'open' ? e : m.t);
      if (m.what === 'open') { this.stage.setCover(m.it, v); this.stage.light.wake(30); if (m.t === 1) this.stage.settle(m.it); } else { m.it.on = v > 0.004; m.it.dim = Math.max(v, 0.01); lamps = true; if (m.t === 1 && m.to < 0.005) { m.it.on = false; delete m.it.dim; } }
      if (m.t === 1) this.moves.delete(k);
    }
    if (lamps) this.ctx.relight();
    for (const it of this.fans()) { const want = it.fan ? 5.2 : 0; it.spin = mix(it.spin ?? 0, want, 1 - Math.exp(-raw * 1.2)); if (it.spin > 0.02 && it.root) { it.turn = (it.turn ?? 0) + it.spin * raw; it.root.rotation.y = it.r + it.turn; this.stage.version++; } }
    this.robot?.tick(this.day ? raw * 1.8 : raw);
    if (this.day) this.runDay(raw);
    if (this.follow) this.followMe();
    return this.moves.size > 0 || !!this.robot?.busy || !!this.day;
  }

  // ------------------------------------------------ one button, many devices
  // Each returns what it did, in words. hourOf: when it usually happens.
  hourOf(id) { return { morning: 6 * 60 + 50, leave: 8 * 60 + 30, arrive: 19 * 60 + 25, pray: sunTimes(this.ctx.state().day).set + 2, movie: 21 * 60 + 15, night: 23 * 60 + 5 }[id]; }
  moment(id, { covers = true } = {}) {
    this.away = id === 'leave';
    const S = this.ctx.state(), did = [], t = S.t, dark = sunAt(t, S.day).y < 0.03;
    if (!S.lamps.on) S.lamps.on = true;
    const L = (z) => this.lamps(z), except = (...zs) => this.lamps().filter((it) => !zs.includes(this.zoneOf(it)));
    const tv = (on) => { const n = this.screens().filter((it) => this.move(it, 'dim', on && this.zoneOf(it) === (this.screens('living').length ? 'living' : this.zoneOf(it)) ? 1 : 0, 1)).length; return n; };
    if (id === 'morning') {
      const n = covers ? this.cover(this.covers(), 1, 5) : 0; if (n) did.push(`${say(n, 'window')} opened`);
      tv(false); this.light(L(), { main: 0, lamp: 0 }, { K: null, c: null });
      this.light([...L('kitchen'), ...L('bath1')], { main: 0.6, lamp: 0.6 }, { K: 3500 }); did.push('kitchen and bathroom on');
      if (dark) { this.light(L('master'), { main: 0, lamp: 0.25 }, { K: 2200, secs: 6 }); did.push('bedside lamps rise slowly'); }
    } else if (id === 'leave') {
      const n = this.light(L(), 0, { secs: 1.2 }); tv(false); if (n) did.push(`${say(n, 'light')} off`);
      if (this.cover(this.covers(), 0.5)) did.push('sheers drawn'); for (const f of this.fans()) f.fan = false;
      did.push('front door locked'); if (this.vacuum()) did.push('the robot starts');
    } else if (id === 'arrive') {
      this.light(L('foyer'), { main: 0.8, lamp: 0.8 }, { K: 3000, secs: 0.4 }); this.light(L('living'), { main: dark ? 0.35 : 0, lamp: dark ? 0.8 : 0.3 }, { K: 2700, secs: 3 }); did.push('the way in lights up, then the living room');
      if (dark && this.cover(this.covers(), 0)) did.push('curtains drawn');
      for (const f of this.fans('living')) { f.fan = true; } if (this.fans('living').length) did.push('living room fan on');
    } else if (id === 'movie') {
      if (this.screens().length) { tv(true); did.push('TV on'); }
      if (this.cover(this.covers('living'), 0)) did.push('living room curtains shut');
      this.light(L('living'), { main: 0, lamp: 0.1 }, { K: 2200, secs: 3 }); this.light(except('living'), 0, { secs: 2 }); did.push('lamps down to a glow');
    } else if (id === 'pray') {
      const spot = this.all.find((it) => it.piece.cat === 'prayer'), z = spot ? this.zoneOf(spot) : 'bed2'; tv(false);
      this.light(L(z), { main: 0.35, lamp: 0.9 }, { K: 2700, secs: 2.5 }); this.light(except(z), 0, { secs: 2.5 }); did.push(`${low(z)} lit for prayer`, 'everything else quiet');
      if (this.robot?.busy) { this.robot.stop(); did.push('the robot goes home'); }
    } else if (id === 'night') {
      this.light(L(), 0, { secs: 3 }); tv(false); this.cover(this.covers(), 0); for (const f of this.fans('master')) f.fan = true; for (const f of this.fans('living')) f.fan = false;
      const path = [...L('living'), ...L('bath1')].filter((it) => it.piece.lamps.some((l) => (l.kind ?? it.piece.lamp ?? 'soft') === 'soft')).slice(0, 4);
      this.light(path, 0.06, { K: 2000, secs: 4 }); did.push('everything off', 'curtains shut', 'front door locked'); if (path.length) did.push('a faint path to the bathroom stays on');
    }
    return did;
  }

  mood(zone, id) {
    const list = this.lamps(zone).filter((it) => !isMain(it.piece)), m = MOODS.find((q) => q[0] === id);
    if (!list.length) return false;
    this.light(this.lamps(zone).filter((it) => isMain(it.piece)), 0);
    this.light(list, m[2] ? 0.9 : 0.8, { c: m[2] ?? null, ...(m[2] ? {} : { K: 2700 }) });
    return true;
  }

  // ------------------------------------------------ the sun and the Titanic
  // Does the sun shine straight through a window onto something?
  sunOn(it, day, t) {
    const d = sunAt(t, day); if (!it || d.y < 0.02) return null;
    const { lo, hi } = it.piece, s = Math.sin(it.r), c = Math.cos(it.r);
    for (const w of this.stage.flat.windows) {
      if (w.inner || d.x * w.n[0] + d.z * w.n[2] < 0.05) continue;
      for (const u of [lo[0] * 0.8, 0, hi[0] * 0.8]) for (const y of [mix(lo[1], hi[1], 0.55), hi[1] * 0.9]) {
        const v = (lo[2] + hi[2]) / 2, x = it.x + u * c + v * s, z = it.z - u * s + v * c, k = (w.n[0] ? (w.p[0] - x) / d.x : (w.p[2] - z) / d.z);
        if (!(k > 0)) continue;
        const px = x + d.x * k, py = it.y + y + d.y * k, pz = z + d.z * k, off = w.n[0] ? Math.abs(pz - w.p[2]) : Math.abs(px - w.p[0]);
        if (off < w.w / 2 && Math.abs(py - w.p[1]) < w.h / 2 && !this.stage.flat.rects.some((q) => q.id !== w.id && (q.t !== 'door' || it.y + y > 2) && crosses(x, z, px, pz, q.r))) return w;
      }
    }
    return null;
  }

  // Runs the standing rules for a moment in time; returns what changed, in words.
  rules(t, was, auto) {
    const S = this.ctx.state(), did = [], { rise, set } = sunTimes(S.day), passed = (m) => m !== null && was < m && t >= m;
    if (auto.sun) {
      if (passed(rise + 15) && this.cover(this.covers(), 1, 4)) did.push('The sun is up, so the curtains open.');
      if (passed(set - 5)) { const n = this.cover(this.covers(), 0, 4); this.light(this.lamps('living'), { main: 0, lamp: 0.8 }, { K: 2700, secs: 5, c: null }); this.light(this.lamps('foyer'), 0.5, { K: 2700, secs: 5 }); did.push(`Sunset. ${n ? 'Curtains close and the' : 'The'} living room lamps come up.`); }
    }
    if (auto.shade) {
      const ship = this.all.find((it) => it.piece.cat === 'titanic' && !/wheel|plate/i.test(it.piece.name)), w = ship && this.sunOn(ship, S.day, t);
      const covers = w ? this.covers().filter((it) => this.stage.windowOf(it) === w) : [];
      if (w && covers.length && !this.shaded.has(w.id)) { this.shaded.add(w.id); this.cover(covers, Math.min(0.5, this.stage.coverOf(covers[0])), 3); did.push('The sun reaches the Titanic, so that window draws its curtain to protect the bricks.'); }
      if (!w) for (const id of this.shaded) { this.shaded.delete(id); if (sunAt(t, S.day).y > 0.03) { this.cover(this.covers().filter((it) => this.stage.windowOf(it)?.id === id), 1, 3); did.push('The sun has moved off the Titanic. The curtain opens again.'); } }
    }
    if (auto.prayer && !this.away) for (const [name, m] of prayerTimes(S.day)) if (passed(m)) {
      const spot = this.all.find((it) => it.piece.cat === 'prayer'), z = spot && this.zoneOf(spot);
      if (z) this.light(this.lamps(z), { main: 0.2, lamp: 0.85 }, { K: 2700, secs: 3 });
      did.push(`${name}. ${z ? `The lights in ${low(z)} come up softly.` : 'A gentle chime.'}`);
    }
    return did;
  }

  // Lights that go where you go.
  followMe() {
    const { eye, view, state } = this.ctx; if (view() !== 'walk') return;
    const z = zoneAt(eye.x, eye.z), S = state(); if (!z) return;
    if (z !== this.near) {
      const t = S.t, late = t > 22 * 60 + 30 || t < 5 * 60 + 30, dark = sunAt(t, S.day).y < 0.12;
      if (this.near) this.light(this.lamps(this.near), 0, { secs: 3.5 });
      if (dark) this.light(this.lamps(z), late ? { main: 0, lamp: 0.12 } : { main: 0.55, lamp: 0.85 }, { K: late ? 2100 : 2900, secs: 0.6 });
      this.near = z;
    }
  }

  // ------------------------------------------------ a whole day in a minute and a bit
  startDay(auto, say_, done) { const S = this.ctx.state(); S.t = 5 * 60 + 20; Object.assign(S.lamps, { on: true, dim: 1, warm: null }); this.away = false; this.light(this.lamps(), 0, { secs: 0.1 }); this.cover(this.covers(), 0, 0.1); this.shaded.clear(); this.day = { t: S.t, auto, say: say_, done, hold: 0, step: 0, seen: new Set() }; this.ctx.retime(); }
  runDay(dt) {
    const d = this.day, S = this.ctx.state();
    if (d.hold > 0) { d.hold -= dt; return; }
    const was = d.t; d.t = Math.min(1439, d.t + dt * (this.away ? 34 : 15)); d.step += dt; // the hours nobody is home go by faster
    if (d.step > 0.12 || d.t >= 1439) { d.step = 0; S.t = Math.round(d.t); this.ctx.retime(); }
    const out = this.rules(d.t, was, d.auto);
    const at = (m, id, text) => { if (was < m && d.t >= m && !d.seen.has(id)) { d.seen.add(id); out.push(text()); } };
    at(6 * 60 + 40, 'up', () => { this.moment('morning', { covers: false }); return 'Good morning. The bedside lamps rise slowly, then the kitchen and bathroom.'; });
    at(8 * 60 + 30, 'out', () => { this.moment('leave'); return this.robot?.busy ? 'Everyone leaves. Lights off, door locked, and the robot starts on the floor.' : 'Everyone leaves. Lights off, door locked.'; });
    at(17 * 60 + 50, 'in', () => { this.robot?.stop(true); this.moment('arrive'); return 'Home again. The entrance lights up before you reach for a switch.'; });
    at(20 * 60 + 45, 'film', () => { this.moment('movie'); return 'Movie night. One tap: curtains, TV and lamps together.'; });
    at(23 * 60 + 5, 'bed', () => { this.moment('night'); return 'Good night. Everything off, the door locks, and a faint path to the bathroom stays on.'; });
    if (out.length) { d.say(out.at(-1), S.t); d.hold = 1.5; } else d.say(null, S.t);
    if (d.t >= 1439) { this.day = null; d.done(); }
  }
  stopDay() { const d = this.day; this.day = null; d?.done(true); }

  // ------------------------------------------------ the robot
  vacuum() {
    this.robot?.stop(true);
    const dock = this.all.find((it) => it.piece.id === 'robot'), r = new Robot(this.stage, dock);
    if (!r.path.length) return null;
    this.robot = r; return r;
  }
}

// ------------------------------------------------------------- a robot vacuum
// Plans lanes over every bit of floor it fits on, going round furniture and
// under anything high enough, then drives them.
const CELL = 0.05, W = 282, H = 192, R = 0.17, TALL = 0.1, LANE = 5, DOTS = 62.5; // lanes 25 cm apart; pixels to a metre of trail
export function planSweep(stage, start) {
  const floor = new Uint8Array(W * H), free = new Uint8Array(W * H), at = (x, z) => Math.floor(z / CELL) * W + Math.floor(x / CELL);
  const box = (a, b, c, d, fn) => { for (let j = Math.max(0, Math.floor(b / CELL)); j <= Math.min(H - 1, Math.floor(d / CELL)); j++) for (let i = Math.max(0, Math.floor(a / CELL)); i <= Math.min(W - 1, Math.floor(c / CELL)); i++) { const x = (i + 0.5) * CELL, z = (j + 0.5) * CELL; if (x > a && x < c && z > b && z < d) fn(j * W + i, x, z); } };
  const gaps = stage.flat.nav.gaps.map((g) => g.map((v, i) => (v - (i % 2 ? 380 : 345)) * 0.0112));
  for (const { r, zone } of areas) if (!/bath|shelter/.test(zone)) box(...r, (k) => { floor[k] = 1; }); // wet floors are not for robots
  for (const g of gaps) box(g[0] - 0.01, g[1] - 0.01, g[2] + 0.01, g[3] + 0.01, (k) => { floor[k] = 1; });
  free.set(floor);
  const shut = new Set(stage.flat.doors.filter((d) => d.leaf.open < 20).map((d) => d.id)), wall = stage.flat.rects.filter((r) => r.t === 'full' || r.t === 'win' || shut.has(r.id)).map((r) => r.r);
  for (const [a, b, c, d] of wall) box(a - R, b - R, c + R, d + R, (k, x, z) => { if (Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - z, 0, z - d)) < R) free[k] = 0; });
  for (const it of stage.items.values()) {
    const p = it.piece; if (['rug', 'ceiling', 'window', 'top'].includes(p.at) || it.y + p.lo[1] > TALL) continue;
    const boxes = p.boxes.filter((b) => it.y + b.p[1] - b.h[1] < TALL && it.y + b.p[1] + b.h[1] > 0.025), w = it.w ?? 1;
    for (const b of boxes) {
      const m = b.m, ex = m ? Math.abs(m[0]) * b.h[0] + Math.abs(m[1]) * b.h[1] + Math.abs(m[2]) * b.h[2] : b.h[0], ez = m ? Math.abs(m[6]) * b.h[0] + Math.abs(m[7]) * b.h[1] + Math.abs(m[8]) * b.h[2] : b.h[2], far = Math.hypot(b.p[0] * w, b.p[2]) + Math.hypot(ex, ez) + R;
      box(it.x - far, it.z - far, it.x + far, it.z + far, (k, x, z) => { const [u, v] = local(it, x, z); if (Math.hypot(Math.max(Math.abs(u - b.p[0] * w) - ex * w, 0), Math.max(Math.abs(v - b.p[2]) - ez, 0)) < R) free[k] = 0; });
    }
  }
  // floor nothing stands on: what a robot can fairly be asked to clean
  const bare = floor.slice();
  for (const it of stage.items.values()) { const p = it.piece; if (['rug', 'ceiling', 'window', 'top', 'panel'].includes(p.at) || it.y + p.lo[1] > TALL) continue; const w = it.w ?? 1; for (const b of p.boxes) if (it.y + b.p[1] - b.h[1] < TALL && it.y + b.p[1] + b.h[1] > 0.025 && !b.m) { const far = Math.hypot(b.p[0] * w, b.p[2]) + Math.hypot(b.h[0], b.h[2]); box(it.x - far, it.z - far, it.x + far, it.z + far, (k, x, z) => { const [u, v] = local(it, x, z); if (Math.abs(u - b.p[0] * w) < b.h[0] * w && Math.abs(v - b.p[2]) < b.h[2]) bare[k] = 0; }); } }
  // start from the free cell nearest the dock, and keep to what it can drive to
  const near = (x, z) => { let best = -1, bd = 1e9; for (let k = 0; k < W * H; k++) if (free[k]) { const d = ((k % W) + 0.5) * CELL - x, e = (Math.floor(k / W) + 0.5) * CELL - z, q = d * d + e * e; if (q < bd) { bd = q; best = k; } } return best; };
  let pos = near(...start); const path = [], done = new Uint8Array(W * H); if (pos < 0) return { path, bare, free, done, W, H, CELL, R };
  const from = new Int32Array(W * H), dist = new Int32Array(W * H), queue = new Int32Array(W * H);
  const flood = (s) => { dist.fill(-1); dist[s] = 0; from[s] = -1; let h = 0, t = 0; queue[t++] = s; while (h < t) { const k = queue[h++]; for (const n of [k - 1, k + 1, k - W, k + W]) if (free[n] && dist[n] < 0) { dist[n] = dist[k] + 1; from[n] = k; queue[t++] = n; } } };
  flood(pos);
  // lanes: runs of free cells on every fifth row
  const lanes = []; for (let j = 0; j < H; j += LANE) { let a = -1; for (let i = 0; i <= W; i++) { const ok = i < W && free[j * W + i] && dist[j * W + i] >= 0; if (ok && a < 0) a = i; if (!ok && a >= 0) { lanes.push([j * W + a, j * W + i - 1]); a = -1; } } }
  const drive = (k) => { path.push([((k % W) + 0.5) * CELL, (Math.floor(k / W) + 0.5) * CELL]); const cx = k % W, cz = Math.floor(k / W); for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) if (i * i + j * j < 16) { const q = (cz + j) * W + cx + i; if (floor[q]) done[q] = 1; } };
  drive(pos);
  while (lanes.length) {
    let best = -1, bd = 1e9, flip = false;
    lanes.forEach(([a, b], i) => { for (const [k, f] of [[a, false], [b, true]]) { const d = dist[k] + Math.abs(Math.floor(k / W) - Math.floor(pos / W)) * 0.2; if (dist[k] >= 0 && d < bd) { bd = d; best = i; flip = f; } } });
    if (best < 0) break;
    const [a, b] = lanes.splice(best, 1)[0], [s, e] = flip ? [b, a] : [a, b], hop = [];
    for (let k = s; k >= 0 && k !== pos; k = from[k]) hop.push(k);
    for (const k of hop.reverse()) drive(k);
    for (let k = s; k !== e; ) { k += e > s ? 1 : -1; drive(k); }
    pos = e; if (lanes.length) flood(pos);
  }
  return { path, bare, free, done, W, H, CELL, R };
}

class Robot {
  constructor(stage, dock) {
    this.stage = stage; this.home = dock ? [dock.x + Math.sin(dock.r) * 0.5, dock.z + Math.cos(dock.r) * 0.5] : [10.2, 5.4];
    const plan = planSweep(stage, this.home); this.path = plan.path; this.plan = plan; this.i = 0; this.f = 0; this.busy = plan.path.length > 1;
    if (!this.busy) return;
    let all = 0, can = 0; for (let k = 0; k < plan.done.length; k++) { all += plan.bare[k]; can += plan.done[k]; }
    this.reach = Math.min(1, can / all); this.area = can * CELL * CELL;
    // where it has been, painted on the floor as it goes
    const c = (this.c = document.createElement('canvas')); c.width = Math.round(W * CELL * DOTS); c.height = Math.round(H * CELL * DOTS); this.x = c.getContext('2d'); this.x.lineCap = this.x.lineJoin = 'round';
    this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.trail = new THREE.Mesh(new THREE.PlaneGeometry(W * CELL, H * CELL).rotateX(-PI / 2).translate((W * CELL) / 2, 0.014, (H * CELL) / 2), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, opacity: 0.36, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -24 })); this.trail.renderOrder = 2;
    this.body = stage.prop([[new THREE.CylinderGeometry(R, R, 0.075, 44).translate(0, 0.052, 0), '#e9e7e2'], [new THREE.CylinderGeometry(0.052, 0.056, 0.022, 32).translate(0, 0.1, -0.03), '#2a2d30'], [new THREE.BoxGeometry(0.07, 0.006, 0.02).translate(0, 0.091, 0.09), '#48c7b0']]);
    stage.scene.add(this.trail, this.body); this.place(...this.path[0]);
  }
  place(x, z, yaw) { this.body.position.set(x, 0, z); if (yaw !== undefined) this.body.rotation.y = yaw; this.stage.version++; }
  tick(dt) {
    if (!this.busy) return;
    let go = dt * 6.2; const p = this.path, S = DOTS;
    this.x.strokeStyle = '#46b3a4'; this.x.lineWidth = R * 2 * S; this.x.beginPath();
    let [x, z] = [this.body.position.x, this.body.position.z]; this.x.moveTo(x * S, z * S);
    while (go > 0 && this.i < p.length - 1) { const [a, b] = p[this.i + 1], d = Math.hypot(a - x, b - z); if (d <= go) { x = a; z = b; go -= d; this.i++; } else { x += ((a - x) / d) * go; z += ((b - z) / d) * go; go = 0; } this.x.lineTo(x * S, z * S); }
    this.x.stroke(); this.tex.needsUpdate = true;
    const n = p[Math.min(this.i + 5, p.length - 1)], yaw = Math.atan2(n[0] - x, n[1] - z), was = this.body.rotation.y, turn = ((yaw - was + 3 * PI) % (2 * PI)) - PI;
    this.place(x, z, was + turn * (1 - Math.exp(-dt * 14)));
    if (this.i >= p.length - 1) { this.busy = false; this.done?.(this); }
  }
  get progress() { return this.i / Math.max(1, this.path.length - 1); }
  stop() { this.busy = false; for (const o of [this.trail, this.body]) if (o) { this.stage.scene.remove(o); } this.tex?.dispose(); this.stage.version++; }
}
