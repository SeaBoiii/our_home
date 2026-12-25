// Takes the six designs apart into pieces for the builder, following
// design/presets.js: runs each design with a Spec that writes down what every
// placement draws, in its own frame. Used by pieces.mjs.
import { Spec, qmul } from '../design/core.js';
import { PRESETS, KINDS } from '../design/presets.js';
import { makeFlat } from '../js/flat.js';

const P = Spec.prototype, real = { at: P.at, push: P.push, light: P.light, addCollider: P.addCollider };
const r3 = (v) => Math.round(v * 1000) / 1000, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const slug = (s) => s.toLowerCase().replace(/’/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
Error.stackTraceLimit = 80;

// Calls that lead here, outermost first: [function, file, line], design files only.
const trail = () => new Error().stack.split('\n').slice(3).map((l) => { const m = l.match(/at (?:(.+?) \()?.*\/design\/([\w]+)\.js:(\d+):/); return m && [(m[1] ?? '').replace(/^(Module|Object)\./, '').replace(/ \[as .*/, ''), m[2], +m[3]]; }).filter(Boolean).reverse();
const plain = (n) => n && !/^(build|A|Spec\..*|.*anonymous.*|.*\.fn|fn|.*forEach.*|.*map)$/.test(n);
const mine = (t) => t.filter((f) => /^d\d$/.test(f[1]));

let R = null;
function where() { // what drew this: { line in the design, kit function }
  const t = trail(), d = mine(t);
  if (!R.cur) return { line: (d.find((f) => f[0] === 'build') ?? d[0])?.[2], fn: t.map((f) => f[0]).find(plain) };
  const own = d.slice(R.cur.depth)[0], i = t.indexOf(own);
  return { line: own?.[2] ?? R.cur.line, fn: t.slice(Math.max(0, i)).map((f) => f[0]).find((n) => plain(n) && n !== R.cur.outer), sub: R.sub };
}
P.at = function (x, y, z, ry, fn, s = 1) {
  if (!R || R.cur || this.frames.length > 1 + (R.clear ? 1 : 0)) {
    if (R?.cur && !R.sub) { // a copy inside a placement: remember its own frame
      const f = this.f; R.sub = { n: ++R.subs, p: this.wp([x, y, z]), q: qmul(f.q, [0, Math.sin(ry / 2), 0, Math.cos(ry / 2)]), ry };
      real.at.call(this, x, y, z, ry, fn, s); R.sub = null; return;
    }
    return real.at.call(this, x, y, z, ry, fn, s);
  }
  const t = trail(), d = mine(t);
  if (!R.clear && x === 0 && z === 0 && ry === 0) { R.clear = y; real.at.call(this, x, y, z, ry, fn, s); R.clear = 0; return; } // only lifts what is inside
  const inner = R.clear ? d.filter((f) => f[0] !== 'A').at(-1)?.[2] : d.find((f) => f[0] === 'build')?.[2];
  const g = { line: inner, outer: t.map((f) => f[0]).filter(plain).at(-1), depth: d.length, p: [x, y + (R.clear || 0), z], ry, items: [], lights: [], cols: [] };
  const keep = this.frames; this.frames = [{ p: [0, 0, 0], q: [0, 0, 0, 1], s: 1 }];
  R.cur = g; real.at.call(this, 0, 0, 0, 0, fn, s); R.cur = null; this.frames = keep;
  if (g.outer !== 'doorLeaf') R.groups.push(g);
};
P.push = function (item, o) {
  const n = this.colliders.length, r = real.push.call(this, item, o);
  if (R) { const w = where(), rec = { item: r, ...w }; if (R.cur) { R.cur.items.push(rec); for (const c of this.colliders.slice(n)) R.cur.cols.push({ c, ...w }); } else R.loose.push(rec); }
  return r;
};
P.addCollider = function (item, col) {
  const n = this.colliders.length; real.addCollider.call(this, item, col);
  if (R?.cur && !new Error().stack.includes('P.push')) for (const c of this.colliders.slice(n)) R.cur.cols.push({ c, ...where() });
};
P.light = function (kind, p, o) { const l = real.light.call(this, kind, p, o); if (R?.cur) R.cur.lights.push({ l, ...where() }); return l; };

// ------------------------------------------------------------- shapes
const rot = ([x, y, z, w], [a, b, c]) => { const ix = w * a + y * c - z * b, iy = w * b + z * a - x * c, iz = w * c + x * b - y * a, iw = -x * a - y * b - z * c; return [ix * w - iw * x - iy * z + iz * y, iy * w - iw * y - iz * x + ix * z, iz * w - iw * z - ix * y + iy * x]; };
function corners(i) { // points that bound it, before its turn
  const sc = i.sc ?? [1, 1, 1], box = (x0, y0, z0, x1, y1, z1) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [(k & 1 ? x1 : x0) * sc[0], (k & 2 ? y1 : y0) * sc[1], (k & 4 ? z1 : z0) * sc[2]]);
  const span = (v) => { const lo = [0, 1, 2].map((a) => Math.min(...v.map((q) => q[a]))), hi = [0, 1, 2].map((a) => Math.max(...v.map((q) => q[a]))); return box(...lo, ...hi); };
  if (i.k === 'box') return box(...i.s.map((v) => -v / 2), ...i.s.map((v) => v / 2));
  if (i.k === 'pnl') return box(-i.s[0] / 2, -i.s[1] / 2, 0, i.s[0] / 2, i.s[1] / 2, 0);
  if (i.k === 'curtain') return box(-i.s[0] / 2, 0, -i.s[2], i.s[0] / 2, i.s[1], i.s[2]);
  if (i.k === 'cat') return box(-0.17, 0, -0.14, 0.17, 0.18, 0.16);
  if (i.k === 'asset') { const w = (i.w ?? i.h * 0.6) / 2; return box(-w, 0, -w, w, i.h, w); }
  if (i.k === 'lathe') { const r = Math.max(...i.pts.map((q) => q[0])), y = i.pts.map((q) => q[1]); return box(-r, Math.min(...y), -r, r, Math.max(...y), r); }
  if (i.k === 'grid') return span(i.pts); if (i.k === 'mesh') return span(i.v);
  if (i.k === 'ext') return span(i.pts.flatMap(([x, z]) => [[x, 0, z], [x, i.h, z]]));
  if (i.k === 'tor') return box(-i.R - i.r, -i.R - i.r, -i.r, i.R + i.r, i.R + i.r, i.r);
  const r = Math.max(i.r, i.rb ?? 0) + (i.t ?? 0) / 2, h = i.k === 'sph' ? i.r : i.h / 2; return box(-r, -h, -r, r, h, r);
}
function extent(items) {
  const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9];
  for (const i of items) for (const c of corners(i)) { const q = rot(i.q, c); for (let a = 0; a < 3; a++) { const v = q[a] + i.p[a]; lo[a] = Math.min(lo[a], v); hi[a] = Math.max(hi[a], v); } }
  return { lo, hi };
}

// ------------------------------------------------------------- choosing a name
const covers = (key, line, fn) => String(key).split(',').some((k) => { const m = k.match(/^(\d+)(?:-(\d+))?$/); return m ? line >= +m[1] && line <= +(m[2] ?? m[1]) : k === fn; });
function nameOf(table, line, fn) {
  if (typeof table === 'string' || table === null) return table;
  for (const k of Object.keys(table).sort((a, b) => /^\d+$/.test(b) - /^\d+$/.test(a))) if (k !== '*' && covers(k, line, fn)) return table[k];
  return table['*'];
}

const STRIP = new Set(['led', 'halo', 'coveGlow', 'neonSign', 'neon404', 'neonPink', 'neonTeal']);
// The lamps of a piece, as the live light wants them: bulbs, and strips with a length.
function lampsOf(items, lights, off, kind) {
  const out = [], long = (i) => (i.k === 'box' ? Math.max(...i.s) : i.k === 'cyl' ? i.h : 0);
  const line = (i, lm, more = {}) => { const a = i.k === 'box' ? i.s.indexOf(Math.max(...i.s)) : 1, d = rot(i.q, [0, 1, 2].map((k) => (k === a ? (long(i) / 2) * 0.88 : 0))); return { p: i.p.map(r3), span: d.map(r3), lm: Math.round(lm), kind: 'soft', ...more }; };
  const bar = items.find((i) => i.m === 'lamp' && long(i) > 0.45), bulbs = lights.filter((l) => l.k === 'point');
  const fan = items.some((i) => i.m === 'lamp' && i.k === 'cyl' && i.p[1] > 2 && i.h < 0.06), shade = items.some((i) => i.m === 'shade'), fine = items.some((i) => i.m === 'brassHole');
  for (const l of bulbs) { const lm = clamp(l.i * (fine ? 75 : 230), 240, 1200); out.push(bar ? line(bar, lm) : { p: l.p.map(r3), lm: Math.round(lm), kind: fan ? 'spot' : shade ? 'shade' : 'point', ...(fan ? { cone: 0.12 } : {}), ...(fine ? { fine: 1 } : {}) }); }
  if (bar && !bulbs.length) out.push(line(bar, 420 * long(bar)));
  const strips = items.filter((i) => STRIP.has(i.m) && long(i) > 0.02);
  if (kind === 'c') return out; // trims on a gaming chair glow, but light nothing
  if (strips.length > 8) { const c = [0, 1, 2].map((a) => strips.reduce((s, i) => s + i.p[a], 0) / strips.length); out.push({ p: [r3(c[0]), r3(c[1]), r3(c[2] + 0.12)], span: [0.4, 0.2, 0], lm: 300, kind: 'soft' }); } else { const all = strips.reduce((s, i) => s + long(i), 0), few = strips.sort((a, b) => long(b) - long(a) || b.p[1] - a.p[1]), pick = few.length > 2 ? [few[0], few[few.length >> 1]] : few, sum = pick.reduce((s, i) => s + long(i), 0); for (const i of pick) out.push(line(i, clamp((300 * all * long(i)) / sum, 60, 1000))); }
  if (!out.length) { const c = items.filter((i) => i.m === 'lamp' && i.p[1] < 1.5); if (c.length) out.push({ p: [0, 1, 2].map((a) => r3(c.reduce((s, i) => s + i.p[a], 0) / c.length + (a === 1 ? 0.12 : 0))), lm: 130, kind: 'point', K: 1950 }); } // candles
  for (const i of items.filter((q) => /^screen/.test(q.m) && q.k === 'box' && q.s[0] * q.s[1] > 0.1)) { const big = i.s[0] * i.s[1] > 0.5, d = rot(i.q, [0, 0, big ? 0.03 : 0.02]); out.push(line({ ...i, p: i.p.map((v, a) => v + d[a]), s: [i.s[0], 0.01, 0.01] }, big ? 240 : 45, { K: 6500, ...(big && off ? { screen: 1 } : {}) })); }
  return out;
}

export async function takeApart() {
  const pieces = {}, sets = {}, mats = {};
  for (const [d, plan] of Object.entries(PRESETS)) {
    const mod = await import(`../design/${d}.js`);
    R = { groups: [], loose: [], cur: null, sub: null, subs: 0, clear: 0 };
    let S = null; const json = P.toJSON; P.toJSON = function () { S = this; return json.call(this); };
    try { mod.build(); } finally { P.toJSON = json; }
    const rec = R; R = null;
    for (const [k, v] of Object.entries(S.mats)) mats[`${d}:${k}`] = v;
    const parts = new Map(), missing = [], used = new Set();
    const put = (key, name, frame, r) => { const p = parts.get(key) ?? parts.set(key, { name, frame, items: [], lights: [], cols: [] }).get(key); for (const k of ['items', 'lights', 'cols']) p[k].push(...(r[k] ?? [])); return p; };
    rec.groups.forEach((g, gi) => {
      if (!(g.line in plan.pieces)) { missing.push(`${g.line} (${g.outer ?? ''} ${[...new Set(g.items.map((r) => r.fn))].slice(0, 4)})`); return; }
      used.add(g.line);
      const row = (kind) => (r) => {
        const name = nameOf(plan.pieces[g.line], r.line, r.fn);
        if (name === undefined) { missing.push(`${g.line}: part at ${r.line} ${r.fn ?? ''}`); return; }
        if (name === null) return;
        const each = /\|each/.test(name) && r.sub, key = `${gi}|${name}|${each ? r.sub.n : ''}`;
        put(key, name, { p: g.p, ry: g.ry, sub: each ? r.sub : null }, { [kind]: [r.item ?? r.l ?? r.c] });
      };
      g.items.forEach(row('items')); g.lights.forEach(row('lights')); g.cols.forEach(row('cols'));
    });
    // drawn straight into the room
    const lamps = [];
    for (const r of rec.loose) {
      if (['buildShell', 'exterior', 'skirting', 'pxBox', 'doorLeaf'].includes(r.fn)) continue;
      const key = Object.keys(plan.loose).find((k) => covers(k, r.line));
      if (!key) { missing.push(`loose ${r.line} ${r.fn ?? ''}`); continue; }
      const name = plan.loose[key];
      const more = Object.entries(plan.pieces).find(([, v]) => typeof v === 'string' && v.includes(`with=${r.line}`));
      if (more && r.fn) { const p = [...parts.values()].find((q) => q.name === more[1]); if (p) p.extra = [...(p.extra ?? []), r.item]; continue; }
      if (name === null) continue;
      if (name === 'lamps') { if (r.item.m === 'lamp') lamps.push([r3(r.item.p[0]), r3(r.item.p[2]), r.fn === 'can' ? 'can' : 'down1']); continue; }
      put(`loose|${key}|${/\|each/.test(name) ? rec.loose.indexOf(r) : ''}`, name, { p: [0, 0, 0], ry: 0, room: true }, { items: [r.item] });
    }
    if (missing.length) throw new Error(`design/presets.js does not place these in ${d}: ${[...new Set(missing)].join('; ')}`);
    const idle = Object.keys(plan.pieces).filter((k) => !used.has(+k)); if (idle.length) throw new Error(`design/presets.js names lines of ${d} that place nothing: ${idle}`);

    // the flat itself: walls and floors, and what each is finished in
    const boxes = rec.loose.filter((r) => r.item.k === 'box').map((r) => r.item), rectOf = (i) => [i.p[0] - i.s[0] / 2, i.p[2] - i.s[2] / 2, i.p[0] + i.s[0] / 2, i.p[2] + i.s[2] / 2];
    const toM = (r) => [(r[0] - 345) * 0.0112, (r[1] - 380) * 0.0112, (r[2] - 345) * 0.0112, (r[3] - 380) * 0.0112], same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 0.004);
    const find = (r, test) => boxes.find((i) => same(rectOf(i), toM(r)) && test(i))?.m;
    const rooms = {}, areaOf = (f) => (f.r[2] - f.r[0]) * (f.r[3] - f.r[1]);
    for (const f of [...S.plan.floors].sort((a, b) => areaOf(b) - areaOf(a))) {
      const z = f.room, floor = find(f.r, (i) => Math.abs(i.p[1] + i.s[1] / 2) < 0.003), ceil = find(f.r, (i) => i.p[1] - i.s[1] / 2 > 2.6);
      rooms[z] ??= { wall: z === 'shelter' ? 'shelter' : 'wall', floor, ...(ceil !== 'ceil' ? { ceil } : {}), ...(plan.rooms[z] ?? {}) };
    }
    const hacked = S.plan.walls.length !== makeFlat().walls.length || S.plan.walls.some((w) => w.id === 'b2Sx');
    const own = hacked ? { walls: S.plan.walls, floors: S.plan.floors } : null, flat = makeFlat(own ?? {}), faces = flat.quads.filter((q) => q.kind === 'wall' && q.y0 < 0.05);
    const tag = (m) => (m ? `${d}:${m}` : undefined);
    const set = { plan: own, rooms: Object.fromEntries(Object.entries(rooms).map(([z, r]) => [z, { ...r, wall: tag(r.wall), floor: tag(r.floor), ...(r.ceil ? { ceil: tag(r.ceil) } : {}) }])), faces: Object.fromEntries(Object.entries(plan.faces).map(([k, m]) => [k, tag(m)])), door: tag('door'), front: tag(S.mats.mainDoor ? 'mainDoor' : 'door'), frame: tag('frame'), sill: tag('stone'), items: [], order: [] };

    const byShape = new Map(), likes = new Map(), taken = new Map();
    for (const part of parts.values()) {
      const [name, kind, ...opts] = part.name.split('|'), { frame } = part, opt = Object.fromEntries(opts.map((o) => { const [k, v] = o.split('='); return [k, v ?? 1]; }));
      let { p, ry } = frame, items = part.items.map((i) => ({ ...i })), lights = part.lights.map((l) => ({ ...l })), cols = part.cols.map((c) => [...c]);
      const s0 = Math.sin(ry), c0 = Math.cos(ry), out = ([x, z]) => [p[0] + x * c0 + z * s0, p[2] - x * s0 + z * c0];
      if (part.extra) items.push(...part.extra.map((i) => { const x = i.p[0] - p[0], z = i.p[2] - p[2]; return { ...i, p: [x * c0 - z * s0, i.p[1] - p[1], x * s0 + z * c0] }; }));
      if (frame.sub) { // back into the copy's own frame
        const b = frame.sub, inv = [-b.q[0], -b.q[1], -b.q[2], b.q[3]], home = (v) => rot(inv, v.map((q, a) => q - (a === 1 ? 0 : b.p[a])));
        items = items.map((i) => ({ ...i, p: home(i.p), q: qmul(inv, i.q) })); lights = lights.map((l) => ({ ...l, p: home(l.p) })); cols = [];
        const [x, z] = out([b.p[0], b.p[2]]); p = [x, p[1], z]; ry += b.ry;
      }
      let { lo, hi } = extent(items);
      const Y0 = lo[1] + p[1], Y1 = hi[1] + p[1], wide = hi[0] - lo[0], deep = hi[2] - lo[2], cat = KINDS[kind];
      const onWall = (dz = 0) => { const n = [Math.sin(ry), Math.cos(ry)], X = p[0] + dz * n[0], Z = p[2] + dz * n[1]; return faces.some((q) => { if (q.n[0] * n[0] + q.n[2] * n[1] < 0.99 || Math.abs((X - q.a[0]) * q.n[0] + (Z - q.a[1]) * q.n[2]) > 0.12) return false; const L = Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]), t = ((X - q.a[0]) * (q.b[0] - q.a[0]) + (Z - q.a[1]) * (q.b[1] - q.a[1])) / L; return t > -wide / 2 && t < L + wide / 2; }); };
      const window_ = part.items.every((i) => i.k === 'curtain' || i.k === 'box') && /curtain|sheer|drape|blind/i.test(name);
      let at = window_ ? 'window' : Y1 - Y0 < 0.036 && lo[1] < 0.05 && wide * deep > 0.3 ? 'rug' : Y1 > 2.55 && Y0 > 0.9 && !(kind === 'w') ? 'ceiling' : kind === 'w' && Y0 < 0.3 && deep < 0.17 ? 'panel' : (Y0 > 0.32 || kind === 'w') && !/[tcsbk]/.test(kind) && !(kind === 'h' && Y0 < 0.5) && !(kind === 'g' && Y0 < 0.5) && deep < 0.72 && lo[2] > -0.1 && onWall() ? 'wall' : Y0 > 0.32 && !/[bghk]/.test(kind) ? 'top' : 'floor';
      if (opt.at) at = opt.at;
      // the piece's own origin: middle of its width, and of its depth unless it has a back
      const back = ['floor', 'panel', 'window', 'wall'].includes(at) && (at !== 'floor' || (lo[2] > -0.16 && onWall()));
      const dx = r3((lo[0] + hi[0]) / 2), dz = at === 'wall' ? r3(lo[2]) - 0.002 : back ? 0 : r3((lo[2] + hi[2]) / 2), dy = at === 'wall' ? r3((lo[1] + hi[1]) / 2) : at === 'top' ? r3(lo[1]) : at === 'ceiling' ? -p[1] : 0;
      const [X, Z] = [p[0] + dx * Math.cos(ry) + dz * Math.sin(ry), p[2] - dx * Math.sin(ry) + dz * Math.cos(ry)];
      const move = (v) => [r3(v[0] - dx), r3(v[1] - dy), r3(v[2] - dz)];
      items = items.map((i) => ({ ...i, p: move(i.p), ...(i.legs ? { legs: i.legs.map((l) => ({ ...l, p: move(l.p) })) } : {}), q: i.q.map((v) => Math.round(v * 1e4) / 1e4) }));
      lights = lights.map((l) => ({ ...l, p: move(l.p) }));
      cols = cols.map((c) => [r3(c[0] - dx), r3(c[1] - dz), r3(c[2] - dx), r3(c[3] - dz), c[4]]);
      for (const i of items) { delete i.L; delete i.g; }
      const lamp = lampsOf(items, lights, /TV|screen/i.test(name), kind), y = at === 'wall' ? r3(p[1] + dy) : at === 'top' ? r3(p[1] + dy) : r3(at === 'ceiling' ? 0 : p[1]);
      const all = [at, items, lamp], shape = JSON.stringify(all), kin = `${d} ${name}`;
      let id = byShape.get(shape) ?? likes.get(kin)?.find((o) => alike(o.all, all))?.id; // a set of chairs is one piece, whichever way each is turned
      if (!id) {
        const s = `${d}-${slug(name)}`, n = (taken.get(s) ?? 0) + 1; taken.set(s, n); id = n > 1 ? `${s}-${n}` : s; byShape.set(shape, id); likes.set(kin, [...(likes.get(kin) ?? []), { id, all }]);
        const top = topOf(items, name, kind, at);
        pieces[id] = { id, cat, name, at, set: d, slots: {}, items: items.map((i) => ({ ...i, m: i.m === '__own' ? i.m : `${d}:${i.m}` })), lights: [], colliders: at === 'panel' || at === 'rug' || opt.deck ? [] : cols, lampList: lamp, ...(back && at === 'floor' ? { back: 1 } : {}), ...(top ? { top } : {}), ...(at === 'wall' ? { y } : {}), ...(opt.deck ? { deck: +opt.deck } : {}), ...(lamp.some((l) => l.screen) ? { off: 1 } : {}), ...(/corner sofa|lounge sofa|foyer wall/i.test(name) ? { flip: 1 } : {}) };
        set.order.push(id);
      }
      set.items.push({ i: id, x: r3(X), y, z: r3(Z), r: r3(((ry % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI) });
    }
    for (const [x, z, i] of lamps) set.items.push({ i, x, y: 0, z, r: 0 });
    sets[d] = set;
  }
  Object.assign(P, real);
  return { pieces, sets, mats };
}

// The same thing, but for the last millimetre or two that turning it costs.
const alike = (a, b) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 0.0035 : a && b && typeof a === 'object' && typeof b === 'object' ? Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => alike(a[k], b[k])) : a === b);

// How high its own surface is, if small things could stand on it.
function topOf(items, name, kind, at) {
  if (at !== 'floor' && at !== 'wall') return 0;
  if (!/table|desk|bedside|ledge|console|cabinet|island|trunk|shelf|run|seat|bench|ottoman/i.test(name) || /wardrobe|bookcase|LEGO|wall with|mirror|Titanic/i.test(name) || /[scbm]/.test(kind) && !/bedside|ledge/i.test(name)) return 0;
  let best = null;
  for (const i of items) if (['box', 'ext', 'cyl'].includes(i.k)) { const { lo, hi } = extent([i]), a = (hi[0] - lo[0]) * (hi[2] - lo[2]); if (Math.abs(i.q[0]) + Math.abs(i.q[2]) < 0.02 && a > 0.05 && (!best || a > best.a * 1.02 || (a > best.a * 0.93 && hi[1] > best.y && hi[1] - best.y < 0.12))) best = { a, y: hi[1] }; }
  return best && best.y > 0.2 && best.y < 1.3 ? r3(best.y) : 0;
}
