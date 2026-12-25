// Build your own: an empty copy of the flat to furnish, paint and light.
import * as THREE from 'three';
import { Stage, SEASONS, sunAt, local, world } from './stage.js';
import { ZONES, DOORS, SEAL, HALF, LEAF, NEW_WALL, areas, centre, ownerOf, zoneAt, H } from './flat.js';
import { Nav } from './nav.js';
import { icon } from './icons.js';
import { PALETTES, STARTS } from './starts.js';
import { DESIGNS } from './designs.js';
import { Home, MOODS, sunTimes, prayerTimes } from './home.js';

const host = document.getElementById('build');
const touch = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)'), slim = matchMedia('(max-width: 1279px)'), sheet = matchMedia('(max-width: 999px)'), tiny = matchMedia('(max-width: 700px)');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, r3 = (v) => Math.round(v * 1000) / 1000, PI = Math.PI;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2), turn = (a, b) => { const d = (((b - a) % (2 * PI)) + 3 * PI) % (2 * PI) - PI; return d; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const store = { get: (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } } };
const $ = (s, r = host) => r.querySelector(s), $$ = (s, r = host) => [...r.querySelectorAll(s)];
const zoneName = Object.fromEntries(ZONES);
const cm = (m) => `${Math.round(m * 100)} cm`;

let facts = null, stage = null, S = null, hub = null; // the catalogue, the 3D side, the flat being built, its smart devices
let running = false, looping = false, last = 0, ratio = 1, slow = 0;
let view = 'doll', sel = null, tab = 'add', cat = 'seats', src = '', room = 'living', face = null, find = ''; // src: '' for the catalogue, or a design's key
const cam = { th: 0.5, ph: 0.72, r: 17, x: 6.6, z: 4.7 }, eye = { x: 11, z: 5.2, yaw: 0, pitch: -0.08, y: 1.56 };
let fly = null, path = null, nav = null, drag = null, stick = null;
const keys = new Set(), past = [], future = [];

// pieces with a back that belongs against a wall
const BACKED = new Set(['sofa3', 'sofa2', 'sofaL', 'sofaC', 'banquette', 'catbench', 'desk', 'desk2', 'dresser', 'bedside', 'arch', 'niche', 'prayerbench', 'cattree', 'litter', 'robot']);
const backed = (p) => p.set ? !!p.back || p.at === 'panel' : BACKED.has(p.id) || ['beds', 'storage', 'kitchen', 'bath', 'titanic'].includes(p.cat) && p.at === 'floor' && !['island', 'bathtub', 'bedR'].includes(p.id);
const tucks = (a, b) => (a.cat === 'chairs' || a.id === 'bench' || /pouf|stool|dining bench/i.test(a.name)) && (b.cat === 'tables' || /island/i.test(b.name));

// ------------------------------------------------------------- the flat as data
// plan and from: the design it started as; plan only if that design moves walls
const blank = (name = 'My flat') => ({ v: 1, name, from: null, plan: null, items: [], rooms: {}, faces: {}, gone: [], back: [], cuts: {}, sealed: [], adds: [], shut: [], door: 'wood/white', t: 9 * 60 + 30, day: 172, lamps: { on: true, dim: 1, warm: null }, auto: {} });
const plainItem = ({ id, i, x, y, z, r, flip, w, s, on, dim, K, open, c, fan }) => ({ id, i, x: r3(x), y: r3(y), z: r3(z), r: r3(r), ...(flip ? { flip: 1 } : {}), ...(w && w !== 1 ? { w: r3(w) } : {}), ...(s && Object.keys(s).length ? { s: { ...s } } : {}), ...(on !== undefined ? { on } : {}), ...(dim !== undefined ? { dim } : {}), ...(K ? { K } : {}), ...(open !== undefined ? { open: r3(open) } : {}), ...(c ? { c } : {}), ...(fan ? { fan: true } : {}) });
const snapshot = () => JSON.stringify({ ...S, items: [...stage.items.values()].map(plainItem) });
let nextId = 1;

function commit(what) {
  const now = snapshot();
  if (past[past.length - 1] === now) return;
  past.push(now); if (past.length > 80) past.shift();
  future.length = 0;
  save(); tools(); if (tab === 'light') lampList(); void what;
}
function undo(d) {
  const from = d < 0 ? past : future, to = d < 0 ? future : past;
  if (d < 0 ? past.length < 2 : !future.length) return;
  if (d < 0) { to.push(from.pop()); apply(JSON.parse(past[past.length - 1])); } else { const s = from.pop(); to.push(s); apply(JSON.parse(s)); }
  save(); tools(); panel();
}
// Makes the stage match a saved flat, touching only what differs.
function apply(s) {
  const shell = (q) => JSON.stringify([q.rooms, q.faces, q.gone, q.back, q.cuts, q.sealed, q.adds, q.shut, q.door, q.front, q.frame, q.sill, q.plan]), old = S && shell(S);
  S = { ...blank(), ...s, items: [] };
  if (old !== shell(S)) reshell();
  const want = new Map(s.items.map((i) => [i.id, i]));
  for (const it of [...stage.items.values()]) if (!want.has(it.id) || want.get(it.id).i !== it.i) stage.take(it);
  for (const i of s.items) {
    nextId = Math.max(nextId, i.id + 1);
    const it = stage.items.get(i.id);
    if (!it) { if (facts.pieces[i.i]) stage.put({ ...i }); continue; }
    if (JSON.stringify(plainItem(it)) === JSON.stringify(i)) continue;
    const was = stage.ball(it);
    const drawn = it.open; for (const k of ['flip', 'w', 's', 'on', 'dim', 'K', 'open', 'c', 'fan']) delete it[k];
    Object.assign(it, i); stage.place(it); stage.dress(it); if (it.open !== drawn && it.fold) { const set = it.open; stage.setCover(it, set ?? it.made); if (set === undefined) delete it.open; } stage.settle(it, was);
  }
  renav(); stage.lamps = S.lamps; setTime(); stage.relamp(); hub.follow = !!S.auto.follow;
  if (sel && !stage.items.has(sel.id)) select(null); else if (sel) mark();
}
const coves = () => ZONES.map(([z]) => z).filter((z) => S.rooms[z]?.cove);
function reshell() { stage.setShell(S); stage.setCoves(coves()); renav(); face = null; if (tab === 'walls') showWall(); }
const LOOSE = /pouf|footstool|cushion|basket|\bdoors?$/i; // light enough to nudge aside, or a door that opens
function renav() {
  if (!stage.flat) return;
  const things = [...stage.items.values()].filter((it) => it.piece.at === 'floor' && it.piece.hi[1] > 0.2 && it.piece.id !== 'robot' && !it.piece.deck && !LOOSE.test(it.piece.name)).flatMap((it) => {
    const { lo, hi, col, boxes } = it.piece, w = it.w ?? 1, open = !col.length && (hi[0] - lo[0]) * (hi[2] - lo[2]) < 0.6 && hi[0] - lo[0] > 1.2; // glass doors and the like: only what stands in the way
    const list = col.length ? col.map((c) => [...c.slice(0, 4), c[4]]) : open ? boxes.filter((q) => q.p[1] - q.h[1] < 1.9 && q.p[1] + q.h[1] > 0.2).map((q) => [q.p[0] - q.h[0], q.p[2] - q.h[2], q.p[0] + q.h[0], q.p[2] + q.h[2], q.p[1] + q.h[1]]) : [[lo[0], lo[2], hi[0], hi[2], hi[1]]];
    const n = Math.abs(Math.sin(it.r * 2)) > 0.2 ? 4 : 1; // a turned piece as a few smaller squares
    return list.flatMap(([a, b, c, d, h]) => Array.from({ length: n * n }, (_, k) => { const i = k % n, j = (k / n) | 0, u0 = a + ((c - a) * i) / n, u1 = a + ((c - a) * (i + 1)) / n, v0 = b + ((d - b) * j) / n, v1 = b + ((d - b) * (j + 1)) / n, q = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => world(it, u * w, v)); return [Math.min(...q.map((e) => e[0])), Math.min(...q.map((e) => e[1])), Math.max(...q.map((e) => e[0])), Math.max(...q.map((e) => e[1])), h]; }));
  });
  nav = new Nav({ colliders: [...stage.flat.nav.colliders, ...things], floors: stage.flat.nav.floors, gaps: stage.flat.nav.gaps });
}

// ------------------------------------------------------------- saved flats
const book = () => store.get('flats') ?? { cur: null, list: [] };
let saver = 0;
function save(now) {
  clearTimeout(saver);
  const go = () => {
    const b = book(), i = b.list.findIndex((f) => f.id === S.fid), e = { id: S.fid, name: S.name, at: Date.now(), n: stage.items.size, data: snapshot() };
    if (i < 0) b.list.unshift(e); else b.list[i] = e;
    b.cur = S.fid;
    if (!store.set('flats', b)) toast('This browser is not letting me save. Use Share to keep a copy.');
  };
  if (now) go(); else saver = setTimeout(go, 500);
}
const pack = async (text) => { const b = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); let s = ''; for (const v of b) s += String.fromCharCode(v); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unpack = async (code) => { const s = atob(code.replace(/-/g, '+').replace(/_/g, '/')), b = Uint8Array.from(s, (c) => c.charCodeAt(0)); return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text(); };
// ------------------------------------------------------------- designs as presets
const asked = new Map(), KEYS = DESIGNS.map((d) => d.key), about = (k) => DESIGNS.find((d) => d.key === k);
// A design's own furniture, finishes and walls: fetched once, when something first needs them.
function need(keys) {
  return Promise.all([...new Set(keys)].filter((k) => KEYS.includes(k)).map((k) => {
    if (!asked.has(k)) asked.set(k, (async () => {
      const res = await fetch(`models/presets/${k}.json`, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`${about(k).name} did not load. Check your connection and try again.`);
      const p = await res.json();
      for (const q of Object.values(p.pieces)) q.v = p.v;
      Object.assign(facts.pieces, p.pieces); Object.assign(facts.fixed, p.fixed);
      facts.sets[k] = p; if (p.plan) facts.plans[k] = p.plan;
    })().catch((e) => { asked.delete(k); throw e; }));
    return asked.get(k);
  }));
}
const setsIn = (s) => [s.plan, s.from, ...(Array.isArray(s.items) ? s.items : []).map((i) => String(i?.i).slice(0, 2)), ...[...JSON.stringify([s.rooms, s.faces, s.door, s.front, s.frame, s.sill]).matchAll(/"(d\d):/g)].map((m) => m[1])];
const presetFlat = (k) => { const p = facts.sets[k]; return { ...blank(p.name), from: k, plan: p.plan ? k : null, rooms: p.rooms, faces: p.faces, door: p.door, front: p.front, frame: p.frame, sill: p.sill, items: p.items, t: 10 * 60 }; };
const finishName = (key) => { if (!key) return ''; const [g, id] = key.split('/'); if (id) return facts.finishes[g][id].name; const p = facts.sets[key.slice(0, 2)]; return p?.own.wall[key] ?? p?.own.floor[key] ?? 'As designed'; };

// Anything from a link is only ever read as numbers and known names.
function clean(o) {
  const num = (v, a, b, d) => (Number.isFinite(+v) ? clamp(+v, a, b) : d), fin = (k, gs) => { if (/^d\d:\w+$/.test(k) && Object.hasOwn(facts.fixed, k)) return k; const [g, id] = String(k).split('/'); return gs.includes(g) && facts.finishes[g]?.[id] ? `${g}/${id}` : null; }, out = blank(String(o.name ?? 'Shared flat').slice(0, 40));
  out.from = facts.sets[o.from] ? o.from : null; out.plan = facts.plans[o.plan] ? o.plan : null;
  let id = 1;
  for (const i of Array.isArray(o.items) ? o.items.slice(0, 400) : []) {
    const p = Object.hasOwn(facts.pieces, i?.i) ? facts.pieces[i.i] : null;
    if (!p) continue;
    const s = {};
    for (const [k, v] of Object.entries(i.s ?? {})) if (Object.hasOwn(p.slots, k) && facts.finishes[p.slots[k][1]][v]) s[k] = v;
    out.items.push(plainItem({ id: id++, i: i.i, x: num(i.x, -1, 15, 6), y: num(i.y, 0, 2.6, 0), z: num(i.z, -1, 11, 4), r: num(i.r, -7, 7, 0), flip: i.flip ? 1 : 0, w: num(i.w, 0.3, 2.5, 1), s, ...(typeof i.on === 'boolean' ? { on: i.on } : {}), ...(i.dim !== undefined ? { dim: num(i.dim, 0, 1, 1) } : {}), ...(i.K ? { K: num(i.K, 1800, 7000, 2900) } : {}), ...(i.open !== undefined ? { open: num(i.open, 0, 1, 1) } : {}), ...(/^#[0-9a-f]{6}$/i.test(i.c) ? { c: i.c } : {}), ...(i.fan ? { fan: true } : {}) }));
  }
  for (const [z] of ZONES) { const r = o.rooms?.[z]; if (r) out.rooms[z] = { ...(fin(r.wall, ['wall']) ? { wall: fin(r.wall, ['wall']) } : {}), ...(fin(r.floor, ['floor']) ? { floor: fin(r.floor, ['floor']) } : {}), ...(fin(r.ceil, ['wall']) ? { ceil: fin(r.ceil, ['wall']) } : {}), ...(r.cove ? { cove: 1 } : {}) }; }
  for (const [k, v] of Object.entries(o.faces ?? {}).slice(0, 200)) if (/^\w{1,12}:[NSEW]:\w{3,8}$/.test(k) && fin(v, ['wall'])) out.faces[k] = fin(v, ['wall']);
  const wallId = (x) => typeof x === 'string' && /^\w{1,12}$/.test(x);
  for (const k of ['gone', 'back']) out[k] = (Array.isArray(o[k]) ? o[k] : []).filter(wallId).slice(0, 40); out.sealed = Object.keys(SEAL).filter((x) => o.sealed?.includes?.(x));
  for (const [k, c] of Object.entries(o.cuts ?? {}).slice(0, 20)) if (wallId(k) && c) out.cuts[k] = { at: num(c.at, 0, 6, 1), wide: num(c.wide, 0.4, 6, 1), kind: ['open', 'door', 'leaf', 'glass'].includes(c.kind) ? c.kind : 'open', ...(c.flip ? { flip: 1 } : {}) };
  for (const a of (Array.isArray(o.adds) ? o.adds : []).slice(0, 30)) if (/^n\d{1,3}$/.test(a?.id)) out.adds.push({ id: a.id, x0: num(a.x0, 0, 13.2, 1), z0: num(a.z0, 0, 9.3, 1), x1: num(a.x1, 0, 13.2, 2), z1: num(a.z1, 0, 9.3, 1), kind: ['solid', 'glass', 'door'].includes(a.kind) ? a.kind : 'solid', ...(a.half ? { half: 1 } : {}), ...(a.at !== undefined ? { at: num(a.at, 0, 1, 0.5) } : {}), ...(a.flip ? { flip: 1 } : {}) });
  out.shut = (Array.isArray(o.shut) ? o.shut : []).filter((x) => /^(n\d{1,3}d|\w{1,12}~)$/.test(x) || DOORS.some(([d]) => d === x || '!' + d === x));
  out.door = fin(o.door, ['wood']) ?? 'wood/white'; for (const k of ['front', 'frame', 'sill']) { const f = o[k] && fin(o[k], ['wood', 'metal', 'stone']); if (f) out[k] = f; } out.t = num(o.t, 0, 1439, 570); out.day = SEASONS.some((x) => x[2] === o.day) ? o.day : 172;
  out.auto = Object.fromEntries(['sun', 'shade', 'prayer', 'follow'].filter((k) => o.auto?.[k]).map((k) => [k, true]));
  out.lamps = { on: o.lamps?.on !== false, dim: num(o.lamps?.dim, 0.05, 1, 1), warm: o.lamps?.warm ? num(o.lamps.warm, 1800, 7000, 2900) : null };
  return out;
}

async function openFlat(raw, fid) {
  await need(setsIn(raw));
  const s = clean(raw);
  past.length = future.length = 0;
  select(null);
  hub.stopDay(); hub.robot?.stop(); hub.robot = null; hub.moves.clear();
  stage.clear(); S = null; nextId = 1; wall = drawing = shift = null;
  apply(s); S.fid = fid ?? Math.random().toString(36).slice(2, 9);
  past.push(snapshot()); tools(); panel(); save(true);
  $('.b-name span').textContent = S.name;
}

// ------------------------------------------------------------- page furniture
const TABS = [['add', 'Add', 'plus'], ['light', 'Light', 'bulb'], ['smart', 'Smart', 'smart'], ['rooms', 'Rooms', 'brush'], ['walls', 'Walls', 'wall'], ['check', 'Check', 'ruler']];
function draw() {
  host.innerHTML = `<canvas tabindex="0" aria-label="Your flat in 3D. Select a piece, then use the arrow keys to move it and R to turn it."></canvas>
  <svg class="b-gaps" aria-hidden="true"></svg><div class="b-cms" aria-hidden="true"></div>
  <header class="b-top">
    <a class="w-btn b-back" href="#">${icon('left')}<span>Our Home</span></a>
    <button class="w-btn b-name" aria-haspopup="dialog"><span></span>${icon('down')}</button>
    <div class="b-views seg" role="group" aria-label="View">${[['doll', 'Dollhouse', 'model'], ['plan', 'Plan', 'plan'], ['walk', 'Walk', 'walk']].map(([v, n, i]) => `<button data-v="${v}" aria-pressed="${v === 'doll'}" title="${n}${v === 'walk' ? '' : '. Press again for the whole flat'}">${icon(i)}<span>${n}</span></button>`).join('')}</div>
    <div class="b-undo"><button class="w-btn w-sq" data-do="undo" aria-label="Undo" title="Undo (Ctrl+Z)">${icon('undo')}</button><button class="w-btn w-sq" data-do="redo" aria-label="Redo" title="Redo (Ctrl+Y)">${icon('redo')}</button></div>
    <div class="b-out"><button class="w-btn w-sq" data-do="photo" aria-label="Take a picture" title="Take a picture">${icon('camera')}</button><button class="w-btn w-sq" data-do="share" aria-label="Share" title="Share">${icon('share')}</button></div>
  </header>
  <aside class="b-left" aria-label="Furniture"></aside>
  <aside class="b-right" aria-label="Settings"></aside>
  <nav class="b-tabs" aria-label="Tools">${TABS.map(([t, n, i]) => `<button data-t="${t}" aria-pressed="false">${icon(i)}<span>${n}</span></button>`).join('')}</nav>
  <div class="b-pop" role="toolbar" aria-label="Selected piece" hidden>
    <button data-do="turnL" aria-label="Turn left" title="Turn left (Shift+R)">${icon('turnL')}</button><button data-do="turnR" aria-label="Turn right" title="Turn right (R)">${icon('turnR')}</button>
    <button data-do="copy" aria-label="Duplicate" title="Duplicate (Ctrl+D)">${icon('copy')}</button><button data-do="bin" aria-label="Remove" title="Remove (Delete)">${icon('bin')}</button></div>
  <div class="w-stick" hidden aria-hidden="true"><i></i></div>
  <button class="b-grip" hidden aria-label="Drag this end of the wall"></button><button class="b-grip" hidden aria-label="Drag this end of the wall"></button><b class="b-len" hidden></b>
  <p class="b-toast" role="status"></p>
  <div class="b-day" hidden><b></b><p aria-live="polite"></p><button class="w-btn">${icon('stop')}Stop</button></div>
  <div class="b-load" role="progressbar" aria-label="Loading"><i></i></div>
  <dialog class="b-dlg" tabindex="-1"></dialog>`;
  host.classList.toggle('touch', touch);
  const act = { undo: () => undo(-1), redo: () => undo(1), photo, share, turnL: () => rotate(1), turnR: () => rotate(-1), copy: duplicate, bin: remove };
  host.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.do) return act[b.dataset.do]?.();
    if (b.dataset.v) return setView(b.dataset.v);
    if (b.dataset.t && b.closest('.b-tabs')) return openTab(sheet.matches && !sel && b.dataset.t === tab && host.classList.contains('open') ? null : b.dataset.t);
    if (b.classList.contains('b-name')) return flats();
  };
  const dlg = $('.b-dlg');
  dlg.onclick = (e) => { if (e.target === dlg) dlg.close(); };
  controls();
}

function toast(text, ms = 3800) {
  const t = $('.b-toast'); t.textContent = text; t.classList.toggle('on', !!text);
  clearTimeout(toast.t); if (text && ms) toast.t = setTimeout(() => t.classList.remove('on'), ms);
}
function tools() {
  $('[data-do=undo]').disabled = past.length < 2; $('[data-do=redo]').disabled = !future.length;
}

// On a wide screen the catalogue stays on the left and the rest on the right.
// A tablet gets one column with four tabs, a phone the same as a sheet from below.
function openTab(t) {
  if (tiny.matches && t) toast(''); // no room for both
  if (!t && !sheet.matches) t = tab;
  if (t) tab = t;
  host.classList.toggle('open', !!t);
  if (slim.matches && t && sel) select(null, true);
  panel();
  fit();
}
function panel() {
  if (!S) return;
  if (hint && (tab !== 'check' || sel)) { hint = false; if (!sel) gapLines = []; drawGaps(); }
  host.classList.toggle('item', !!sel);
  if (tab !== 'walls' || sel) { drawing = null; if (stage.wallsOn) { if (tab !== 'walls') wall = null; stage.showWalls(false); grips(); } }
  host.classList.toggle('drawing', !!drawing);
  for (const b of $$('.b-tabs button')) b.setAttribute('aria-pressed', !sel && host.classList.contains('open') && b.dataset.t === tab);
  const L = $('.b-left'), R = $('.b-right');
  if (!slim.matches) {
    if (!L.firstChild || L.dataset.v !== 'cat') { L.dataset.v = 'cat'; drawCatalogue(L); }
    if (tab === 'add') tab = 'light';
    const was = R.scrollTop, same = R.dataset.v === (sel ? 'item' : tab);
    R.innerHTML = sel ? '' : `<div class="seg wide" role="group" aria-label="Settings">${TABS.slice(1).map(([t, n]) => `<button data-p="${t}" aria-pressed="${t === tab}">${n}</button>`).join('')}</div><div class="b-body"></div>`;
    R.dataset.v = sel ? 'item' : tab;
    if (sel) drawItem(R); else fill(tab, $('.b-body', R));
    if (same) R.scrollTop = was;
    for (const b of $$('[data-p]', R)) b.onclick = () => { tab = b.dataset.p; panel(); };
    host.classList.add('open');
  } else {
    L.innerHTML = ''; L.dataset.v = '';
    if (sel) { R.dataset.v = 'item'; drawItem(R); host.classList.add('open'); return; }
    R.dataset.v = tab; R.innerHTML = '<div class="b-body"></div>';
    fill(tab, $('.b-body', R));
  }
}
function fill(t, el) { ({ add: drawCatalogue, light: drawLight, smart: drawSmart, rooms: drawRooms, walls: drawWalls, check: drawCheck })[t](el); }

// ------------------------------------------------------------- the catalogue
const pic = (id) => `img/p/${id}.webp?v=${facts.pieces[id].v ?? facts.v}`;
function drawCatalogue(el) {
  const all = Object.values(facts.pieces).filter((p) => (p.set ?? '') === src), kinds = facts.cats.filter(([c]) => all.some((p) => p.cat === c));
  if (!kinds.some(([c]) => c === cat)) cat = kinds[0][0];
  el.innerHTML = `<label class="b-src"><select aria-label="Where the furniture is from"><option value="">All furniture</option>${DESIGNS.map((d) => `<option value="${d.key}" ${d.key === src ? 'selected' : ''}>From ${d.name}</option>`).join('')}</select>${icon('down')}</label>
    <div class="b-find">${icon('search')}<input type="search" placeholder="Search ${all.length} pieces" aria-label="Search the catalogue" value="${esc(find)}"></div>
    <div class="b-cats" role="group" aria-label="Kinds of piece">${kinds.map(([c, n]) => `<button class="chip" data-c="${c}" aria-pressed="${c === cat && !find}">${n}</button>`).join('')}</div>
    <div class="b-tiles"></div>`;
  $('.b-src select', el).onchange = async (e) => { const k = e.target.value; if (k) await load(need([k])); if (k && !facts.sets[k]) { e.target.value = src; return; } src = k; find = ''; drawCatalogue(el); };
  const tiles = $('.b-tiles', el), list = () => {
    const q = find.trim().toLowerCase(), hit = q ? all.filter((p) => `${p.name} ${facts.cats.find((c) => c[0] === p.cat)[1]}`.toLowerCase().includes(q)) : all.filter((p) => p.cat === cat);
    tiles.innerHTML = hit.map((p) => `<button class="tile${p.cat === 'lights' ? ' lit' : ''}" data-i="${p.id}" draggable="false"><img src="${pic(p.id)}" width="144" height="144" loading="lazy" alt="" draggable="false"><span>${p.name}</span></button>`).join('') || '<p class="soft">Nothing matches that. Try a simpler word, like lamp or shelf.</p>';
    for (const b of $$('.b-cats button', el)) b.setAttribute('aria-pressed', !q && b.dataset.c === cat);
  };
  list();
  $('input', el).oninput = (e) => { find = e.target.value; list(); };
  $('.b-cats', el).onclick = (e) => { const b = e.target.closest('button'); if (!b) return; cat = b.dataset.c; find = ''; $('input', el).value = ''; list(); tiles.scrollTop = 0; el.scrollTop = 0; b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' }); };
  fromTiles(tiles);
}

// Tap a tile to add the piece to the middle of the view, or drag it straight into the flat.
function fromTiles(tiles) {
  let d = null;
  const start = (b, x, y) => { d = { id: b.dataset.i, x, y, img: null, it: null }; };
  const lift = (x, y) => { d.img = $('img', $(`[data-i="${d.id}"]`, tiles)).cloneNode(); d.img.className = 'b-ghost'; host.append(d.img); d.live = true; move(x, y); };
  const over = (x, y) => { const c = $('canvas').getBoundingClientRect(); return x > c.left && x < c.right && y > c.top + (sheet.matches ? 64 : 0) && y < c.bottom && !document.elementFromPoint(x, y)?.closest('.b-left, .b-right, .b-tabs'); };
  const move = (x, y) => {
    if (!d?.live) return;
    d.img.style.transform = `translate(${x}px, ${y}px)`;
    if (over(x, y)) {
      if (!d.it) { d.it = make(d.id); stage.put(d.it); drag = { it: d.it, fresh: true, kids: [] }; select(d.it, true); }
      d.it.hidden = false; follow(d.it, x, y, drag); d.img.hidden = !!d.it.root;
    } else { if (d.it) { d.it.hidden = true; if (d.it.root) d.it.root.visible = false; } d.img.hidden = false; }
  };
  const end = (x, y, cancel) => {
    const q = d; d = null;
    if (!q?.live) return;
    q.img.remove(); drag = null;
    if (q.it) { if (cancel || !over(x, y)) { stage.take(q.it); select(null); } else { rest(q.it); select(q.it); commit('add'); } }
  };
  tiles.onpointerdown = (e) => {
    const b = e.target.closest('.tile');
    if (!b || e.button || e.pointerType === 'touch') return;
    start(b, e.clientX, e.clientY);
    const mv = (ev) => { if (d && !d.live && Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 6) lift(ev.clientX, ev.clientY); move(ev.clientX, ev.clientY); };
    const up = (ev) => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', no); if (d?.live) tiles.dataset.dragged = 1; end(ev.clientX, ev.clientY); };
    const no = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', no); end(0, 0, true); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', no);
  };
  // touch: a short hold picks the piece up, so a swipe can still scroll the list
  let hold = 0;
  tiles.addEventListener('touchstart', (e) => { const b = e.target.closest('.tile'), t = e.touches[0]; if (!b || e.touches.length > 1) return; start(b, t.clientX, t.clientY); hold = setTimeout(() => { if (d && !d.live) { lift(d.x, d.y); navigator.vibrate?.(12); } }, 230); }, { passive: true });
  tiles.addEventListener('touchmove', (e) => { const t = e.touches[0]; if (!d) return; if (d.live) { e.preventDefault(); move(t.clientX, t.clientY); } else if (Math.hypot(t.clientX - d.x, t.clientY - d.y) > 9) { clearTimeout(hold); d = null; } }, { passive: false });
  const off = (e) => { clearTimeout(hold); const t = e.changedTouches[0]; if (d?.live) { tiles.dataset.dragged = 1; e.preventDefault(); } end(t.clientX, t.clientY, e.type === 'touchcancel'); d = null; };
  tiles.addEventListener('touchend', off); tiles.addEventListener('touchcancel', off);
  tiles.oncontextmenu = (e) => e.preventDefault();
  tiles.onclick = (e) => { const b = e.target.closest('.tile'); if (tiles.dataset.dragged) { delete tiles.dataset.dragged; return; } if (b) addHere(b.dataset.i); };
}

const make = (i) => ({ id: nextId++, i, x: cam.x, y: facts.pieces[i].at === 'wall' ? facts.pieces[i].y ?? 1.5 : 0, z: cam.z, r: 0 });
// Adds a piece to the room in view, in the first spot where it fits.
function addHere(i) {
  const it = make(i), p = facts.pieces[i]; it.piece = p;
  let [x, z] = view === 'walk' ? [eye.x - Math.sin(eye.yaw) * 1.9, eye.z - Math.cos(eye.yaw) * 1.9] : [cam.x, cam.z];
  if (!zoneAt(x, z)) [x, z] = centre(room);
  if (p.at === 'wall' || p.at === 'window') {
    const spot = wallSpot(it, x, z);
    if (!spot) return toast(p.at === 'window' ? 'There is no window without curtains or a blind left.' : 'There is no free wall here. Try another room.');
    Object.assign(it, spot);
  } else {
    it.x = x; it.z = z;
    if (p.at === 'floor' || p.at === 'panel') {
      let best = null;
      if (backed(p)) best = againstWall(it, x, z);
      for (let r = 0; r < 4 && !best; r += 0.2) for (let k = 0; k < (r ? 14 : 1) && !best; k++) { const a = (k / 14) * 2 * PI; it.x = x + Math.cos(a) * r; it.z = z + Math.sin(a) * r; if (!clash(it)) best = { x: it.x, z: it.z, r: it.r }; }
      if (best) Object.assign(it, best); else { it.x = x; it.z = z; }
    } else if (p.at === 'top') { const h = [...stage.items.values()].filter((o) => o.piece.top).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; if (h && Math.hypot(h.x - x, h.z - z) < 3.5) { const [hx, hz] = world(h, (h.piece.lo[0] + h.piece.hi[0]) / 2, (h.piece.lo[2] + h.piece.hi[2]) / 2); Object.assign(it, { x: hx, z: hz, y: h.y + h.piece.top, r: h.r }); } }
  }
  stage.put(it); it.ready = () => { if (sel === it) mark(); };
  select(it); rest(it); commit('add');
  toast(`${p.name} added. ${touch ? 'Drag it to move it.' : 'Drag it to move it, or press R to turn it.'}`);
}

// ------------------------------------------------------------- fitting things in
const obb = (it, grow = 0, x = it.x, z = it.z, r = it.r) => { const { lo, hi } = it.piece, w = it.w ?? 1, q = { ...it, x, z, r }; return [[lo[0] * w - grow, lo[2] - grow], [hi[0] * w + grow, lo[2] - grow], [hi[0] * w + grow, hi[2] + grow], [lo[0] * w - grow, hi[2] + grow]].map(([u, v]) => world(q, u, v)); };
const span = (it) => [it.y + it.piece.lo[1], it.y + it.piece.hi[1]];
// Do two convex outlines overlap?
function overlap(A, B) {
  for (const P of [A, B]) for (let i = 0; i < P.length; i++) {
    const [x0, z0] = P[i], [x1, z1] = P[(i + 1) % P.length], nx = z1 - z0, nz = x0 - x1;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, z] of A) { const d = x * nx + z * nz; a0 = Math.min(a0, d); a1 = Math.max(a1, d); }
    for (const [x, z] of B) { const d = x * nx + z * nz; b0 = Math.min(b0, d); b1 = Math.max(b1, d); }
    if (a1 <= b0 || b1 <= a0) return false;
  }
  return true;
}
function hull(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (list) => { const o = []; for (const q of list) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (q[1] - o.at(-2)[1]) - (o.at(-1)[1] - o.at(-2)[1]) * (q[0] - o.at(-2)[0]) <= 0) o.pop(); o.push(q); } o.pop(); return o; };
  return [...half(p), ...half(p.reverse())];
}
// The solid parts of a piece as outlines on the floor, each with its heights. An
// L-shaped sofa is two boxes, not one big one; leaves and sheers are not solid.
function solids(it, grow = 0) {
  const w = it.w ?? 1, out = [], all = it.piece.boxes.filter((b) => (b.a ?? 1) > 0.6);
  for (const b of all) {
    const m = b.m, h = b.h.map((v) => v + grow); if (h[0] <= 0.004 || h[2] <= 0.004) continue;
    if (!m) { out.push({ P: [[-h[0], -h[2]], [h[0], -h[2]], [h[0], h[2]], [-h[0], h[2]]].map(([u, v]) => world(it, (b.p[0] + u) * w, b.p[2] + v)), y0: it.y + b.p[1] - b.h[1], y1: it.y + b.p[1] + b.h[1] }); continue; }
    // a tilted part: the outline of its eight corners, seen from above
    const c = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => { const v = [k & 1 ? h[0] : -h[0], k & 2 ? b.h[1] : -b.h[1], k & 4 ? h[2] : -h[2]]; return [0, 1, 2].map((r) => m[r * 3] * v[0] + m[r * 3 + 1] * v[1] + m[r * 3 + 2] * v[2]); }), up = Math.max(...c.map((q) => q[1]));
    out.push({ P: hull(c.map((q) => world(it, (b.p[0] + q[0]) * w, b.p[2] + q[2]))), y0: it.y + b.p[1] - up, y1: it.y + b.p[1] + up });
  }
  if (!out.length && !it.piece.boxes.length) out.push({ P: obb(it, grow), y0: span(it)[0], y1: span(it)[1] });
  return out;
}
// What a piece runs into where it stands: a name, or null.
function clash(it, kids = []) {
  const at = it.piece.at;
  if (['rug', 'window', 'panel'].includes(at) || it.piece.deck) return null;
  const A = obb(it, -0.018), [y0, y1] = span(it), mine = solids(it, -0.03);
  if (at === 'floor' || at === 'top') { if (!inside(it.x, it.z) && at === 'top') return 'a wall'; if (at === 'floor' && mine.some((q) => q.y0 < 2 && q.P.some(([x, z]) => !inside(x, z)))) return 'a wall'; }
  if (at === 'top') return null;
  for (const q of stage.flat.rects) if (q.kind === 'new' && q.t !== 'open' && at !== 'ceiling' && at !== 'wall') { const [a, b, c, d] = q.r, W = [[a, b], [c, b], [c, d], [a, d]]; if (overlap(A, W) && mine.some((m) => m.y0 < q.h && overlap(m.P, W))) return 'a wall'; }
  for (const o of stage.items.values()) {
    if (o === it || kids.includes(o) || o.hidden || ['rug', 'window', 'top', 'panel'].includes(o.piece.at) || o.piece.deck) continue;
    if (tucks(it.piece, o.piece) || tucks(o.piece, it.piece)) continue;
    const [q0, q1] = span(o);
    if (q0 >= y1 - 0.03 || q1 <= y0 + 0.03 || !overlap(A, obb(o, -0.018))) continue;
    // runs of kitchen cabinets meet in corners; ledges and headboards are built into each other
    const joined = it.piece.cat === 'kitchen' && o.piece.cat === 'kitchen' ? 0.17 : it.piece.cat === o.piece.cat && it.piece.set && it.piece.set === o.piece.set ? 0.16 : 0, theirs = solids(o, -0.03 - joined);
    if (mine.some((q) => theirs.some((r) => q.y0 < r.y1 - 0.02 && q.y1 > r.y0 + 0.02 && overlap(q.P, r.P)))) return o.piece.name.toLowerCase().replace(/^the /, '');
  }
  return null;
}
// How far you can go from the front of a piece before something is in the way.
function before(it, most = 1.2) {
  const { lo, hi } = it.piece, w = it.w ?? 1, others = [...stage.items.values()].filter((o) => o !== it && ['floor'].includes(o.piece.at) && !o.piece.deck && !['chairs', 'cats', 'decor', 'lights'].includes(o.piece.cat) && !/pouf|footstool|stool|bench|basket/i.test(o.piece.name) && !tucks(o.piece, it.piece)), things = [...stage.flat.rects.filter((r) => r.t === 'full' || r.t === 'win').map(({ r }) => [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]]), ...others.flatMap((o) => solids(o).filter((q) => q.y0 < 1.6 && q.y1 > 0.12).map((q) => q.P))], all = [];
  for (const f of [-0.36, -0.18, 0, 0.18, 0.36]) {
    const a = world(it, ((lo[0] + hi[0]) / 2 + (hi[0] - lo[0]) * f) * w, hi[2] + 0.005), b = world(it, ((lo[0] + hi[0]) / 2 + (hi[0] - lo[0]) * f) * w, hi[2] + 1.005); let t = most;
    for (const P of things) t = Math.min(t, hitAt(a, b, P, most));
    all.push(t);
  }
  return all.sort((p, q) => p - q)[1]; // one corner in the way does not count
}
// Distance along a → b (one metre apart) to an outline.
function hitAt(a, b, P, most) { const dx = b[0] - a[0], dz = b[1] - a[1]; let t = most; for (let i = 0; i < P.length; i++) { const [px, pz] = P[i], [qx, qz] = P[(i + 1) % P.length], ex = qx - px, ez = qz - pz, det = dx * ez - dz * ex; if (Math.abs(det) < 1e-9) continue; const s = ((px - a[0]) * ez - (pz - a[1]) * ex) / det, k = ((px - a[0]) * dz - (pz - a[1]) * dx) / det; if (s > -0.01 && s < t && k >= 0 && k <= 1) t = Math.max(0, s); } return t; }
// The floor a door sweeps as it opens: a quarter of a circle, a little smaller to be fair.
function sweepOf({ r, leaf }) {
  const flat = r[2] - r[0] > r[3] - r[1], wide = Math.min((flat ? r[2] - r[0] : r[3] - r[1]) - 0.1, 0.92) - 0.05, h = flat ? [leaf.hinge === 'L' ? r[0] + 0.05 : r[2] - 0.05, leaf.into === 'N' ? r[1] : r[3]] : [leaf.into === 'W' ? r[0] : r[2], leaf.hinge === 'T' ? r[1] + 0.05 : r[3] - 0.05];
  const along = flat ? [leaf.hinge === 'L' ? 1 : -1, 0] : [0, leaf.hinge === 'T' ? 1 : -1], out = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] }[leaf.into];
  return [h, ...[0, 0.25, 0.5, 0.75, 1].map((k) => { const c = Math.cos((k * PI) / 2) * wide, q = Math.sin((k * PI) / 2) * wide; return [h[0] + along[0] * c + out[0] * q, h[1] + along[1] * c + out[1] * q]; })];
}
const inside = (x, z) => areas.some(({ r }) => x > r[0] - 0.004 && x < r[2] + 0.004 && z > r[1] - 0.004 && z < r[3] + 0.004) || stage.flat.nav.gaps.some((g) => { const [a, b, c, d] = g.map((v, i) => (v - (i % 2 ? 380 : 345)) * 0.0112); return x > a - 0.03 && x < c + 0.03 && z > b - 0.03 && z < d + 0.03; });
const walls = (low = true) => stage.flat.quads.filter((q) => q.kind === 'wall' && (low ? q.y0 < 0.05 : true));

// The nearest wall a piece could have its back to, as a position and a turn.
function backTo(it, x, z, reach) {
  const depthBack = -it.piece.lo[2]; let best = null;
  for (const q of walls()) {
    const [a, b] = [q.a, q.b], L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L;
    const d = (x - a[0]) * q.n[0] + (z - a[1]) * q.n[2], s = (x - a[0]) * tx + (z - a[1]) * tz;
    if (d < -0.15 || d > reach || s < -0.2 || s > L + 0.2) continue;
    const r = Math.atan2(q.n[0], q.n[2]);
    if (!best || d < best.d) best = { d, q, r, s, L, tx, tz, x: a[0] + tx * s + q.n[0] * (depthBack + 0.004), z: a[1] + tz * s + q.n[2] * (depthBack + 0.004) };
  }
  return best;
}
function againstWall(it, x, z) {
  const here = zoneAt(x, z), w = ((it.piece.hi[0] - it.piece.lo[0]) * (it.w ?? 1)) / 2, keep = { x: it.x, z: it.z, r: it.r }, list = [];
  for (const q of walls()) {
    if (q.zone !== here) continue;
    const L = Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]), tx = (q.b[0] - q.a[0]) / L, tz = (q.b[1] - q.a[1]) / L;
    for (let s = w; s <= L - w + 0.01; s += 0.12) { const px = q.a[0] + tx * s + q.n[0] * 0.004 - q.n[0] * it.piece.lo[2], pz = q.a[1] + tz * s + q.n[2] * 0.004 - q.n[2] * it.piece.lo[2]; list.push({ x: px, z: pz, r: Math.atan2(q.n[0], q.n[2]), d: Math.hypot(px - x, pz - z) + (Math.abs(s - L / 2) / L) * 0.4 }); }
  }
  list.sort((a, b) => a.d - b.d);
  let got = null;
  for (const c of list) { Object.assign(it, c); if (!clash(it)) { got = { x: c.x, z: c.z, r: c.r }; break; } }
  Object.assign(it, keep); delete it.d;
  return got;
}
function onWindow(it, w) { const wide = w.w + 0.24, [lo, hi] = [it.piece.lo[0], it.piece.hi[0]]; return { x: w.inside[0] - w.n[0] * 0.004, z: w.inside[1] - w.n[2] * 0.004, y: 0, r: Math.atan2(-w.n[0], -w.n[2]), w: clamp(wide / (hi - lo), 0.3, 2.5), win: w.id }; }
const dressed = (id, skip) => [...stage.items.values()].some((o) => o !== skip && o.piece.at === 'window' && Math.hypot(o.x - stage.flat.windows.find((w) => w.id === id).inside[0], o.z - stage.flat.windows.find((w) => w.id === id).inside[1]) < 0.1);
function wallSpot(it, x, z) {
  if (it.piece.at === 'window') { const w = stage.flat.windows.filter((q) => q.h > 1 && !dressed(q.id)).sort((a, b) => Math.hypot(a.inside[0] - x, a.inside[1] - z) - Math.hypot(b.inside[0] - x, b.inside[1] - z))[0]; return w ? onWindow(it, w) : null; }
  const here = zoneAt(x, z), hw = (it.piece.hi[0] - it.piece.lo[0]) / 2, list = [], y = it.y;
  for (const q of walls(false)) {
    if (q.zone !== here || q.y0 > y + it.piece.lo[1] + 0.02 || q.y1 < y + it.piece.hi[1] - 0.02) continue;
    const L = Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]), tx = (q.b[0] - q.a[0]) / L, tz = (q.b[1] - q.a[1]) / L;
    for (let s = hw; s <= L - hw + 0.01; s += 0.15) { const px = q.a[0] + tx * s + q.n[0] * 0.003, pz = q.a[1] + tz * s + q.n[2] * 0.003, facing = view === 'plan' ? 0 : q.n[0] * (stage.camera.position.x - px) + q.n[2] * (stage.camera.position.z - pz) > 0 ? 0 : 6; list.push({ x: px, z: pz, y, r: Math.atan2(q.n[0], q.n[2]), d: Math.hypot(px - x, pz - z) + facing + Math.abs(s - L / 2) * 0.3 }); }
  }
  list.sort((a, b) => a.d - b.d);
  for (const { d, ...c } of list) { Object.assign(it, c); void d; if (!clash(it)) return c; }
  return list[0] ? { x: list[0].x, z: list[0].z, y, r: list[0].r } : null;
}

const FAR_OFF = 400; // metres: Plan looks down from a great height
// Moves a piece so that it follows the pointer, snapping to walls, windows and table tops.
function follow(it, cx, cy, d) {
  const ray = stage.ray(cx, cy), { origin: o, direction: v } = ray, p = it.piece, plane = (y) => { const t = (y - o.y) / v.y; return t > 0 && t < FAR_OFF ? [o.x + v.x * t, o.z + v.z * t, t] : null; };
  if (p.at === 'wall' || p.at === 'window') {
    const s = stage.surface(ray, ['wall']); if (!s) return;
    if (p.at === 'window') { const w = stage.flat.windows.filter((q) => q.h > 1).sort((a, b) => Math.hypot(a.inside[0] - s.p[0], a.inside[1] - s.p[2]) - Math.hypot(b.inside[0] - s.p[0], b.inside[1] - s.p[2]))[0]; if (w && Math.hypot(w.inside[0] - s.p[0], w.inside[1] - s.p[2]) < 2.2) Object.assign(it, onWindow(it, w)); } else {
      const { q } = s, L = Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]), tx = (q.b[0] - q.a[0]) / L, tz = (q.b[1] - q.a[1]) / L, mid = (p.lo[1] + p.hi[1]) / 2;
      let u = (s.p[0] - q.a[0]) * tx + (s.p[2] - q.a[1]) * tz - (d.wall === q.wall + q.side ? d.du ?? 0 : 0), y = s.p[1] - mid - (d.dy ?? 0);
      if (Math.abs(y - (p.y ?? 1.5)) < 0.07) y = p.y ?? 1.5; // easy to find the usual height again
      it.x = q.a[0] + tx * u + q.n[0] * 0.003; it.z = q.a[1] + tz * u + q.n[2] * 0.003; it.r = Math.atan2(q.n[0], q.n[2]);
      it.y = clamp(y, -p.lo[1] + 0.02, H - p.hi[1] - 0.01);
    }
  } else if (p.at === 'ceiling') {
    const q = plane(H) ?? plane(0); if (!q) return;
    const [x, z] = view === 'doll' || view === 'plan' ? plane(d.y ?? 0.02) ?? q : q;
    if (inside(x + (d.dx ?? 0), z + (d.dz ?? 0))) { it.x = x + (d.dx ?? 0); it.z = z + (d.dz ?? 0); }
    it.y = 0;
  } else {
    let q = plane(d.y ?? 0.02); if (!q) return;
    let y = 0, on = null;
    if (p.at === 'top') {
      q = plane(0) ?? [0, 0, Infinity];
      for (const h of stage.items.values()) if (h !== it && h.piece.top && h.root?.visible) { const t = plane(h.y + h.piece.top); if (!t || t[2] > q[2]) continue; const [u, w] = local(h, t[0], t[1]), { lo, hi } = h.piece; if (u > lo[0] * (h.w ?? 1) - 0.03 && u < hi[0] * (h.w ?? 1) + 0.03 && w > lo[2] - 0.03 && w < hi[2] + 0.03) { q = t; y = h.y + h.piece.top; on = h; } }
      it.x = q[0] + (on === d.on ? d.dx ?? 0 : 0); it.z = q[1] + (on === d.on ? d.dz ?? 0 : 0); it.y = y;
    } else {
      it.x = q[0] + (d.dx ?? 0); it.z = q[1] + (d.dz ?? 0);
      it.y = p.deck ? 0 : ground(it.x, it.z, it);
      if ((p.at === 'floor' || p.at === 'panel') && !d.turned && backed(p)) { const b = backTo(it, it.x + Math.sin(it.r) * p.lo[2], it.z + Math.cos(it.r) * p.lo[2], p.at === 'panel' ? 1.6 : 0.3); if (b) { it.x = b.x; it.z = b.z; it.r = b.r; } }
      if (p.at === 'floor' && !d.free) sides(it);
    }
  }
  for (const k of d.kids ?? []) { const [x, z] = world(it, k.u, k.v); k.it.x = x; k.it.z = z; k.it.y = it.y + k.y; k.it.r = it.r + k.r; stage.place(k.it); }
  stage.place(it);
  if (it === sel) mark();
}
// The floor, or the top of a deck.
const ground = (x, z, skip) => { for (const d of stage.items.values()) if (d.piece.deck && d !== skip) { const [u, v] = local(d, x, z), { lo, hi } = d.piece; if (u > lo[0] && u < hi[0] && v > lo[2] && v < hi[2]) return d.y + d.piece.deck; } return 0; };
// Slides a piece flush into a corner or against its neighbour when it is nearly there.
function sides(it) {
  const Q = obb(it), box = [Math.min(...Q.map((q) => q[0])), Math.min(...Q.map((q) => q[1])), Math.max(...Q.map((q) => q[0])), Math.max(...Q.map((q) => q[1]))];
  if (Math.abs(Math.sin(it.r * 2)) > 0.02) return;
  const near = [0, 0], see = (ax, d) => { if (Math.abs(d) < 0.07 && (near[ax] === 0 || Math.abs(d) < Math.abs(near[ax]))) near[ax] = d; };
  for (const q of walls()) { const ax = q.n[0] ? 0 : 1, line = ax ? q.a[1] : q.a[0], lo = Math.min(ax ? q.a[0] : q.a[1], ax ? q.b[0] : q.b[1]), hi = Math.max(ax ? q.a[0] : q.a[1], ax ? q.b[0] : q.b[1]); if (box[1 - ax] < hi - 0.02 && box[3 - ax] > lo + 0.02) see(ax, (q.n[0] || q.n[2]) > 0 ? line + 0.004 - box[ax] : line - 0.004 - box[ax + 2]); }
  for (const o of stage.items.values()) if (o !== it && o.piece.at === 'floor' && ['kitchen', 'storage'].includes(it.piece.cat) && o.piece.cat === it.piece.cat && Math.abs(Math.sin(o.r * 2)) < 0.02) { const P = obb(o), b = [Math.min(...P.map((q) => q[0])), Math.min(...P.map((q) => q[1])), Math.max(...P.map((q) => q[0])), Math.max(...P.map((q) => q[1]))]; for (const ax of [0, 1]) if (box[1 - ax] < b[3 - ax] - 0.05 && box[3 - ax] > b[1 - ax] + 0.05) { see(ax, b[ax + 2] - box[ax]); see(ax, b[ax] - box[ax + 2]); } }
  it.x += near[0]; it.z += near[1];
}
const kidsOf = (h) => (!h.piece.top && !h.piece.deck ? [] : [...stage.items.values()].filter((o) => o !== h && (h.piece.deck ? ['floor', 'rug'].includes(o.piece.at) && Math.abs(o.y - h.y - h.piece.deck) < 0.02 : o.piece.at === 'top' && Math.abs(o.y - h.y - h.piece.top) < 0.03)).filter((o) => { const [u, v] = local(h, o.x, o.z), { lo, hi } = h.piece; return u > lo[0] - 0.05 && u < hi[0] + 0.05 && v > lo[2] - 0.05 && v < hi[2] + 0.05; }).map((o) => { const [u, v] = local(h, o.x, o.z); return { it: o, u, v, y: o.y - h.y, r: o.r - h.r }; }));

function rest(it, was, kids = []) { stage.settle(it, was); for (const k of kids) stage.settle(k.it); renav(); }

// ------------------------------------------------------------- the selected piece
function select(it, quiet) {
  if (sel === it && !quiet) return mark();
  const had = !!sel;
  sel = it;
  if (!it) { stage?.mark(null); $('.b-pop').hidden = true; gaps(null); }
  if (it) mark();
  if (!quiet) { if (!it && sheet.matches && had) host.classList.remove('open'); panel(); fit(); }
}
function mark() { if (!sel) return; const c = clash(sel, drag?.kids?.map((k) => k.it)); sel.bad = c; stage.mark(sel, !!c); gaps(sel); }

function edit(fn, what) { if (!sel) return; const was = stage.ball(sel), kids = kidsOf(sel); fn(sel); for (const k of kids) { const [x, z] = world(sel, k.u, k.v); Object.assign(k.it, { x, z, y: sel.y + k.y, r: sel.r + k.r }); stage.place(k.it); } stage.place(sel); rest(sel, was, kids); mark(); commit(what); }
function rotate(d, step = PI / 4) {
  if (!sel) return;
  if (['wall', 'window', 'panel'].includes(sel.piece.at)) return toast('Pieces on a wall face the room. Drag it to another wall instead.');
  if (drag?.it === sel) { sel.r += d * step; drag.turned = true; stage.place(sel); mark(); return; }
  edit((it) => { it.r = Math.round((it.r + d * step) / (PI / 36)) * (PI / 36); });
}
function duplicate() {
  if (!sel) return;
  const it = { ...plainItem(sel), id: nextId++ }, w = (sel.piece.hi[0] - sel.piece.lo[0]) * (sel.w ?? 1) + 0.06;
  if (sel.piece.at === 'window') return toast('Add another pair from the catalogue: it finds the next bare window.');
  it.piece = sel.piece;
  const from = { x: it.x, z: it.z };
  for (const [u, v] of [[w, 0], [-w, 0], [0, w], [0, -w], [w * 2, 0], [0.3, 0.3]]) { const [x, z] = world(sel, u, v); it.x = x; it.z = z; if (!clash(it) && inside(x, z)) break; Object.assign(it, from); }
  stage.put(it); select(it); rest(it); commit('copy');
}
function remove() {
  if (!sel) return;
  const it = sel, kids = kidsOf(it);
  select(null); stage.take(it);
  for (const k of kids) { k.it.y = 0; stage.place(k.it); stage.settle(k.it); }
  renav(); commit('remove'); toast(`${it.piece.name} removed. Undo brings it back.`);
}

// own: a design's own materials, shown before the ones anybody can use
function swatches(group, cur, on, own) {
  const el = document.createElement('div'); el.className = 'sw'; el.setAttribute('role', 'group');
  const all = [...Object.entries(own ?? {}).map(([k, name]) => [k, name, `f-${k.replace(':', '-')}`]), ...Object.entries(facts.finishes[group]).map(([id, f]) => [id, f.name, `f-${group}-${id}`])];
  el.innerHTML = all.map(([id, name, file]) => `<button data-f="${id}" aria-pressed="${id === cur}" aria-label="${name}" title="${name}"><img src="img/p/${file}.webp?v=${facts.v}" width="44" height="44" loading="lazy" alt=""></button>`).join('');
  el.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; for (const x of el.children) x.setAttribute('aria-pressed', x === b); on(b.dataset.f, b.title); };
  return el;
}
const slider = (label, min, max, step, val, show, cls = '') => `<label class="rng ${cls}"><span>${label}<output>${show(val)}</output></span><input type="range" min="${min}" max="${max}" step="${step}" value="${val}"></label>`;
function bind(el, show, live, done) { const i = $('input', el), o = $('output', el), f = () => { i.style.setProperty('--p', `${((i.value - i.min) / (i.max - i.min)) * 100}%`); o.textContent = show(+i.value); }; f(); i.oninput = () => { f(); live(+i.value); }; i.onchange = () => done?.(+i.value); return f; }

function drawItem(el) {
  const it = sel, p = it.piece, dims = p.hi.map((v, i) => (v - p.lo[i]) * (i ? 1 : it.w ?? 1)), wall = p.at === 'wall', lamp = p.lamps.length > 0;
  el.innerHTML = `<div class="it-head"><img class="${p.cat === 'lights' ? 'lit' : ''}" src="${pic(p.id)}" width="64" height="64" alt=""><div><h2>${p.name}</h2><p class="soft">${cm(dims[0])} wide, ${cm(dims[2])} deep, ${cm(dims[1])} high</p></div><button class="b-x" aria-label="Done">${icon('close')}</button></div>
    <div class="it-acts"><button data-do="turnL">${icon('turnL')}<span>Turn</span></button>${p.flip ? `<button class="it-flip">${icon('flip')}<span>Flip</span></button>` : ''}<button data-do="copy">${icon('copy')}<span>Copy</span></button><button data-do="bin">${icon('bin')}<span>Remove</span></button></div>
    <p class="it-bad" ${it.bad ? '' : 'hidden'}></p>
    ${lamp ? `<div class="it-lamp"><label class="tog"><span>Light</span><input type="checkbox" role="switch" ${(it.on ?? !p.off) ? 'checked' : ''}></label>${slider('Brightness', 5, 100, 5, Math.round((it.dim ?? 1) * 100), (v) => `${v}%`, 'dim')}${p.glow ? '' : slider('Colour of light', 2000, 6500, 100, it.K ?? p.K ?? 2900, warmName, 'warm')}</div>` : ''}
    ${wall ? slider('Height from the floor', Math.round((0.02 - p.lo[1]) * 100), Math.round((H - p.hi[1] - 0.01) * 100), 1, Math.round(it.y * 100), (v) => cm(v / 100 + p.lo[1]), 'high') : ''}
    ${p.at === 'window' ? slider(p.lo[1] > 1 ? 'Blind' : 'Curtains', 0, 100, 5, Math.round(stage.coverOf(it) * 100), openName, 'opn') : ''}
    <div class="it-slots"></div>
    ${!wall && p.at !== 'window' && p.at !== 'panel' ? slider('Angle', 0, 355, 5, (Math.round((it.r * 180) / PI / 5) * 5 + 720) % 360, (v) => `${v}°`, 'ang') : ''}`;
  $('.b-x', el).onclick = () => select(null);
  $('.it-flip', el)?.addEventListener('click', () => edit((q) => { q.flip = q.flip ? 0 : 1; }));
  if (lamp) {
    $('.tog input', el).onchange = (e) => { it.on = e.target.checked; stage.relamp(); commit(); };
    bind($('.dim', el), (v) => `${v}%`, (v) => { it.dim = v / 100; if (it.on === false) { it.on = true; $('.tog input', el).checked = true; } stage.relamp(); }, commit);
    if (!p.glow) bind($('.warm', el), warmName, (v) => { it.K = v; if (S.lamps.warm) { S.lamps.warm = null; stage.lamps = S.lamps; } stage.relamp(); }, commit);
  }
  if (wall) bind($('.high', el), (v) => cm(v / 100 + p.lo[1]), (v) => { it.y = v / 100; stage.place(it); mark(); }, () => { rest(it); commit(); });
  if ($('.opn', el)) bind($('.opn', el), openName, (v) => { stage.setCover(it, v / 100); stage.light.moved(stage.ball(it)); stage.light.wake(24); }, () => { stage.settle(it); commit(); });
  if ($('.ang', el)) bind($('.ang', el), (v) => `${v}°`, (v) => { const kids = kidsOf(it); it.r = (v * PI) / 180; for (const k of kids) { const [x, z] = world(it, k.u, k.v); Object.assign(k.it, { x, z, r: it.r + k.r }); stage.place(k.it); } stage.place(it); mark(); }, () => { rest(it); commit(); });
  const slots = $('.it-slots', el);
  for (const [k, [label, group, first]] of Object.entries(p.slots)) {
    const cur = it.s?.[k] ?? first, box = document.createElement('div'); box.className = 'slot';
    box.innerHTML = `<p><b>${label}</b><span>${cur ? facts.finishes[group][cur].name : 'As designed'}</span></p>`;
    box.append(swatches(group, cur ?? k, (f, name) => { it.s = { ...it.s }; if (f === k) delete it.s[k]; else it.s[k] = f; $('span', box).textContent = name; stage.dress(it); stage.light.wake(); commit(); }, first ? null : { [k]: 'As designed' }));
    slots.append(box);
  }
  badLine();
}
function badLine() { const b = $('.it-bad'); if (!b || !sel) return; b.hidden = !sel.bad; b.textContent = sel.bad === 'a wall' ? 'This runs into a wall.' : sel.bad ? `This overlaps the ${sel.bad}.` : ''; }
const openName = (v) => (v < 3 ? 'Shut' : v > 97 ? 'Open' : `${v}% open`);
const warmName = (k) => (k < 2350 ? 'Candle' : k < 3150 ? 'Warm white' : k < 3900 ? 'Soft white' : k < 5000 ? 'Neutral' : 'Daylight') + `, ${k} K`;

// ------------------------------------------------------------- gaps round the selected piece
let gapLines = [], hint = false; // hint: a narrow spot that Check is showing
function gaps(it) {
  gapLines = [];
  if (it && it.piece.at === 'floor' && !it.bad) {
    const { lo, hi } = it.piece, w = it.w ?? 1, cu = ((lo[0] + hi[0]) / 2) * w, cv = (lo[2] + hi[2]) / 2, solid = [...stage.flat.rects.filter((r) => r.t === 'full' || r.t === 'win').map(({ r }) => [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]]), ...[...stage.items.values()].filter((o) => o !== it && o.piece.at === 'floor' && !tucks(o.piece, it.piece) && !tucks(it.piece, o.piece)).map((o) => obb(o))];
    for (const [u, v, du, dv] of [[cu, hi[2], 0, 1], [cu, lo[2], 0, -1], [hi[0] * w, cv, 1, 0], [lo[0] * w, cv, -1, 0]]) {
      const a = world(it, u, v), b = world(it, u + du, v + dv), dx = b[0] - a[0], dz = b[1] - a[1]; let t = 4;
      for (const P of solid) for (let i = 0; i < 4; i++) { const [px, pz] = P[i], [qx, qz] = P[(i + 1) % 4], ex = qx - px, ez = qz - pz, det = dx * ez - dz * ex; if (Math.abs(det) < 1e-9) continue; const s = ((px - a[0]) * ez - (pz - a[1]) * ex) / det, k = ((px - a[0]) * dz - (pz - a[1]) * dx) / det; if (s > -0.02 && s < t && k >= 0 && k <= 1) t = Math.max(0, s); }
      if (t < 3.6 && t > 0.03) gapLines.push({ a, b: [a[0] + dx * t, a[1] + dz * t], d: t });
    }
  }
  drawGaps();
}
const tv = new THREE.Vector3();
const onScreen = (x, y, z) => { tv.set(x, y, z).project(stage.camera); const c = $('canvas'); return tv.z > 1 ? null : [c.offsetLeft + ((tv.x + 1) / 2) * c.clientWidth, c.offsetTop + ((1 - tv.y) / 2) * c.clientHeight]; };
function drawGaps() {
  const svg = $('.b-gaps'), cms = $('.b-cms');
  let s = '', h = '';
  if (view !== 'walk') for (const g of gapLines) {
    const a = onScreen(g.a[0], 0.03, g.a[1]), b = onScreen(g.b[0], 0.03, g.b[1]);
    if (!a || !b) continue;
    const tight = g.d < 0.6;
    s += `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" class="${tight ? 'tight' : ''}"/>`;
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 18) h += `<b class="${tight ? 'tight' : ''}" style="left:${((a[0] + b[0]) / 2).toFixed(1)}px;top:${((a[1] + b[1]) / 2).toFixed(1)}px">${Math.round(g.d * 100)}</b>`;
  }
  if (drawGaps.s !== s) { svg.innerHTML = s; cms.innerHTML = h; drawGaps.s = s; }
  // the little toolbar floats above the piece
  const pop = $('.b-pop');
  if (!sel || drag || tiny.matches || view === 'walk' && !sel.root) { pop.hidden = true; return; }
  const at = onScreen(sel.x, Math.min(H, sel.y + sel.piece.hi[1]) + 0.12, sel.z), c = $('canvas');
  pop.hidden = !at; if (!at) return;
  const wide = pop.offsetWidth || 200;
  pop.style.transform = `translate(${clamp(at[0] - wide / 2, c.offsetLeft + 8, c.offsetLeft + c.clientWidth - wide - 8).toFixed(0)}px, ${clamp(at[1] - 58, c.offsetTop + 8, c.offsetTop + c.clientHeight - 60).toFixed(0)}px)`;
}

// ------------------------------------------------------------- light
// The page around the flat follows the scene: pale by day, dark once the sun is down.
const BACK = [[-0.18, [11, 26, 32]], [-0.05, [38, 48, 62]], [0.03, [196, 160, 138]], [0.14, [236, 220, 200]], [0.4, [232, 238, 235]], [1, [232, 238, 235]]];
function mood() {
  const y = stage.sunY; let i = 1; while (i < BACK.length - 1 && BACK[i][0] < y) i++;
  const [a, b] = [BACK[i - 1], BACK[i]], t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1), c = a[1].map((v, j) => Math.round(mix(v, b[1][j], t)));
  host.style.backgroundColor = `rgb(${c.join(' ')})`;
  host.dataset.time = y < 0.03 ? 'night' : 'day';
}
const setTime = () => { stage.setTime(S.t, S.day); mood(); };
const clock = (t) => { const h = Math.floor(t / 60) % 24, m = String(Math.floor(t % 60)).padStart(2, '0'); return `${h % 12 || 12}:${m} ${h < 12 ? 'am' : 'pm'}`; };
// scenes: time of day, then how bright each kind of lamp is, and the colour of the light
const KIND = (p) => (p.at === 'ceiling' ? (['can', 'down1', 'down4', 'fan'].includes(p.id) || /fan/i.test(p.name) ? 'main' : 'pendant') : p.off || ['monitor', 'pc'].includes(p.id) ? 'screen' : p.lamp || p.lamps.some((l) => ['point', 'shade'].includes(l.kind)) ? 'lamp' : 'strip');
const SCENES = [
  ['morning', 'Morning', { t: 8 * 60, on: false }], ['noon', 'Midday', { t: 13 * 60, on: false }], ['golden', 'Golden hour', { t: 18 * 60 + 45, main: 0, pendant: 0.35, lamp: 0.5, strip: 0.5, screen: 0, K: 2700 }],
  ['evening', 'Evening', { t: 20 * 60 + 30, main: 0.45, pendant: 0.7, lamp: 0.9, strip: 0.8, screen: 0, K: 2700 }], ['bright', 'All on', { t: 20 * 60 + 30, main: 1, pendant: 1, lamp: 1, strip: 1, screen: 0, K: 4000 }],
  ['movie', 'Movie night', { t: 21 * 60 + 30, main: 0, pendant: 0, lamp: 0.12, strip: 0.3, screen: 1, K: 2200 }], ['quiet', 'Before dawn', { t: 5 * 60 + 35, main: 0, pendant: 0.15, lamp: 0.35, strip: 0.2, screen: 0, K: 2200 }], ['moon', 'Lights out', { t: 23 * 60 + 50, on: false }],
];
function setScene(s, quiet) {
  S.t = s.t; S.lamps = { on: s.on !== false, dim: 1, warm: s.K ?? null };
  if (s.on !== false) for (const it of stage.items.values()) if (it.piece.lamps.length) { const v = s[KIND(it.piece)]; it.on = v > 0; it.dim = v || 1; delete it.c; }
  stage.lamps = S.lamps; setTime(); stage.relamp();
  if (!quiet) { commit('scene'); if (tab === 'light') panel(); }
}
function sunLine() {
  const d = sunAt(S.t, S.day);
  if (d.y < -0.1) return 'The sun is down. Only your lamps and the sky glow are left.';
  if (d.y < 0.02) return 'The sun is on the horizon.';
  const names = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'], az = (Math.atan2(d.x, -d.z) + 2 * PI) % (2 * PI), up = Math.round((Math.asin(d.y) * 180) / PI);
  const into = [...new Set(stage.flat.windows.filter((w) => d.x * w.n[0] + d.z * w.n[2] > 0.08 && !(w.id === 'wB1v' || w.id === 'wB2v')).map((w) => ({ wM: 'the main bedroom', wB2: 'bedroom 2', wB3: 'bedroom 3', wLv: 'the living room', wSY: 'the yard' })[w.id]))].filter(Boolean);
  const all = into.length === 4 ? 'the living room and every bedroom' : into.length > 1 ? `${into.slice(0, -1).join(', ')} and ${into.at(-1)}` : into[0];
  return `The sun is ${up}° up in the ${names[Math.round(az / (PI / 4)) % 8]}${up > 80 ? ', almost overhead' : ''}. ${into.length ? `It reaches ${all}.` : 'It does not shine into any room now.'}`;
}
function drawLight(el) {
  const n = [...stage.items.values()].filter((it) => it.piece.lamps.length).length + coves().length;
  el.innerHTML = `<div class="day"><p class="clock"><b>${clock(S.t)}</b></p><label class="rng sky"><input type="range" min="0" max="1435" step="5" value="${S.t}" aria-label="Time of day"></label>
      <div class="seg wide" role="group" aria-label="Month">${SEASONS.map(([, name, d]) => `<button data-day="${d}" aria-pressed="${d === S.day}">${name}</button>`).join('')}</div><p class="soft sunline"></p></div>
    <h3>Scenes</h3><div class="scenes">${SCENES.map(([id, name]) => `<button data-s="${id}"><img src="img/p/s-${id}.webp?v=${facts.v}" width="280" height="175" loading="lazy" alt="">${name}</button>`).join('')}</div>
    <button class="btn plain four">${icon('grid')}Compare this view in four lights</button>
    <h3>Lamps</h3><div class="lamps">${n ? `<label class="tog"><span>All lamps</span><input type="checkbox" role="switch" ${S.lamps.on ? 'checked' : ''}></label>
      ${slider('Brightness', 5, 100, 5, Math.round(S.lamps.dim * 100), (v) => `${v}%`, 'dim')}${slider('Colour of light', 2000, 6500, 100, S.lamps.warm ?? 2900, (v) => (S.lamps.warm ? warmName(v) : 'Each its own'), 'warm')}
      <div class="lamp-list"></div>` : '<p class="soft">There are no lamps yet. Lamps are where the evening comes alive.</p><button class="btn plain go-lamps">Browse lights</button>'}</div>
    <p class="fine">Sun positions are worked out for Singapore, taking the top of the plan as north. Check that on site.</p>`;
  $('.sunline', el).textContent = sunLine();
  const sky = $('.sky input', el), ck = $('.clock b', el);
  const f = () => sky.style.setProperty('--p', `${(sky.value / 1435) * 100}%`); f();
  sky.oninput = () => { S.t = +sky.value; ck.textContent = clock(S.t); $('.sunline', el).textContent = sunLine(); f(); setTime(); keepRules(); };
  sky.onchange = () => commit('time');
  for (const b of $$('[data-day]', el)) b.onclick = () => { S.day = +b.dataset.day; for (const x of $$('[data-day]', el)) x.setAttribute('aria-pressed', x === b); $('.sunline', el).textContent = sunLine(); setTime(); commit(); };
  for (const b of $$('[data-s]', el)) b.onclick = () => setScene(SCENES.find((s) => s[0] === b.dataset.s)[2]);
  $('.four', el).onclick = compare;
  $('.go-lamps', el)?.addEventListener('click', () => { cat = 'lights'; find = ''; if (slim.matches) openTab('add'); else { $('.b-left').dataset.v = ''; panel(); } });
  if (!n) return;
  $('.lamps .tog input', el).onchange = (e) => { S.lamps.on = e.target.checked; stage.relamp(); lampList(); commit(); };
  bind($('.lamps .dim', el), (v) => `${v}%`, (v) => { S.lamps.dim = v / 100; stage.relamp(); }, commit);
  bind($('.lamps .warm', el), (v) => (S.lamps.warm ? warmName(v) : 'Each its own'), (v) => { S.lamps.warm = v; $('.lamps .warm output', el).textContent = warmName(v); stage.relamp(); }, commit);
  lampList();
}
function lampList() {
  const el = $('.lamp-list'); if (!el) return;
  const by = new Map();
  for (const it of stage.items.values()) if (it.piece.lamps.length) { const z = zoneAt(it.x, it.z) ?? 'living'; (by.get(z) ?? by.set(z, []).get(z)).push(it); }
  el.innerHTML = [...by].map(([z, list]) => `<h4>${zoneName[z]}</h4>${list.map((it) => `<label class="tog"><span>${it.piece.name}</span><input type="checkbox" role="switch" data-id="${it.id}" ${S.lamps.on && (it.on ?? !it.piece.off) ? 'checked' : ''} ${S.lamps.on ? '' : 'disabled'}></label>`).join('')}`).join('');
  el.onchange = (e) => { const it = stage.items.get(+e.target.dataset.id); it.on = e.target.checked; stage.relamp(); commit(); };
}

// Lets the light come to rest at a given size, and returns the picture on a plain ground.
async function develop(w, h, k, clear = false) {
  const c = $('canvas'); busy = true;
  stage.size(w, h, k); aim(0); stage.layers();
  const t = performance.now(); while ((!stage.light.settled || stage.line?.length) && performance.now() - t < 9000) { stage.draw(0.1, box(), 4); await new Promise(requestAnimationFrame); }
  for (let i = 0; i < 14; i++) { stage.meter(box()); stage.version++; stage.draw(0.4, box(), 1); await new Promise(requestAnimationFrame); }
  stage.reflect(...(view === 'walk' ? [eye.x, eye.z] : [clamp(cam.x, 0.5, 12.8), clamp(cam.z, 0.6, 8.8)]));
  stage.version++; stage.draw(0.5, box(), 1);
  const out = document.createElement('canvas'), x = out.getContext('2d'); out.width = c.width; out.height = c.height;
  if (!clear) { x.fillStyle = host.style.backgroundColor || '#e8eeeb'; x.fillRect(0, 0, out.width, out.height); }
  x.drawImage(c, 0, 0);
  stage.size(c.clientWidth, c.clientHeight, ratio); busy = false;
  return out;
}

// ------------------------------------------------------------- the smart home
const MOMENTS = [['morning', 'Good morning', 'sun'], ['leave', 'Leaving home', 'leave'], ['arrive', 'Coming home', 'arrive'], ['pray', 'Time to pray', 'arch'], ['movie', 'Movie night', 'tv'], ['night', 'Good night', 'moon']];
const RULES = [['sun', 'Curtains follow the sun'], ['shade', 'Shade the Titanic'], ['prayer', 'Prayer lights'], ['follow', 'Lights follow me']];
function showClock() { const c = $('.clock b'), s = $('.sky input'); if (c) c.textContent = clock(S.t); if (s) { s.value = S.t; s.style.setProperty('--p', `${(S.t / 1435) * 100}%`); } const l = $('.sunline'); if (l) l.textContent = sunLine(); }
// When the sun shines on the Titanic, as [from, to] in minutes, or null.
function shipSun() { const it = [...stage.items.values()].find((q) => q.piece.cat === 'titanic' && !/wheel|plate/i.test(q.piece.name)); if (!it) return undefined; let a = null, b = null; for (let t = 390; t < 1170; t += 5) if (hub.sunOn(it, S.day, t)) { a ??= t; b = t; } return a === null ? null : [a, b + 5]; }
function ruleNote(k) {
  if (k === 'sun') { const { rise, set } = sunTimes(S.day); return `Open at ${clock(rise + 15)}, shut at ${clock(set - 5)}`; }
  if (k === 'shade') { const w = shipSun(); return w === undefined ? 'There is no Titanic in this flat yet' : w ? `The sun would reach it from ${clock(w[0])} to ${clock(w[1])}` : 'Where it stands, the sun never reaches it this month'; }
  if (k === 'prayer') return prayerTimes(S.day).map(([n, m]) => `${n} ${clock(m).replace(/ [ap]m/, '')}`).join(', ');
  return 'In Walk, rooms light up as you enter and dim behind you';
}
let ruled = 0;
function keepRules() { // puts the curtains where the rules want them at this hour
  if (!S.auto.sun && !S.auto.shade) return;
  clearTimeout(ruled); ruled = setTimeout(() => {
    const { rise, set } = sunTimes(S.day), up = S.t >= rise + 15 && S.t < set - 5, ship = [...stage.items.values()].find((q) => q.piece.cat === 'titanic'), w = S.auto.shade && ship && hub.sunOn(ship, S.day, S.t);
    for (const it of hub.covers()) { const shade = w && stage.windowOf(it) === w; if (shade) hub.move(it, 'open', 0.5, 2); else if (S.auto.sun) hub.move(it, 'open', up ? 1 : 0, 2.5); }
  }, 220);
}
function drawSmart(el) {
  const has = ZONES.map(([z]) => z).filter((z) => hub.lamps(z).length || hub.covers(z).length || hub.fans(z).length); if (!has.includes(room) && has.length) room = has[0];
  const L = hub.lamps(room), C = hub.covers(room), F = hub.fans(room), T = hub.screens(room), level = L.length ? Math.max(...L.map((it) => hub.lit(it))) : 0, mood = L.find((it) => it.c)?.c, moodNow = mood ? MOODS.find((m) => m[2]?.includes(mood))?.[0] : 'warm';
  el.innerHTML = `<button class="btn day-go">${icon('play')}Watch a day at home</button><p class="soft">From before dawn to lights out in just over a minute: the sun, curtains, lamps, prayer times and the robot.</p>
    <div class="now"><p class="clock"><b>${clock(S.t)}</b></p><label class="rng sky"><input type="range" min="0" max="1435" step="5" value="${S.t}" aria-label="Time of day"></label></div>
    <h3>One tap</h3><div class="moments">${MOMENTS.map(([id, n, i]) => `<button data-m="${id}">${icon(i)}<span>${n}</span></button>`).join('')}</div><p class="did soft" role="status"></p>
    <h3>Room</h3>${has.length ? `<div class="b-cats rooms" role="group" aria-label="Room">${has.map((z) => `<button class="chip" data-z="${z}" aria-pressed="${z === room}">${zoneName[z]}</button>`).join('')}</div>
    <div class="devs">${L.length ? `<label class="tog"><span>Lights</span><input type="checkbox" role="switch" class="d-lamps" ${level > 0 ? 'checked' : ''}></label>${slider('Brightness', 0, 100, 5, Math.round(level * 100), (v) => `${v}%`, 'd-dim')}
      <p class="mood-h">Mood</p><div class="moods" role="group" aria-label="Mood lighting">${MOODS.map(([id, n, c]) => `<button data-mood="${id}" aria-pressed="${id === moodNow}" title="${n}" aria-label="${n}"><i style="background:${c ? `linear-gradient(120deg, ${c.join(', ')})` : 'linear-gradient(120deg, #ffd9a8, #fff1dc)'}"></i></button>`).join('')}</div>` : '<p class="soft">No lamps in here yet.</p>'}
      ${C.length ? slider('Curtains and blinds', 0, 100, 5, Math.round(stage.coverOf(C[0]) * 100), openName, 'd-open') : ''}
      ${F.length ? `<label class="tog"><span>Ceiling fan</span><input type="checkbox" role="switch" class="d-fan" ${F[0].fan ? 'checked' : ''}></label>` : ''}${T.length ? `<label class="tog"><span>${T.length > 1 ? 'Screens' : 'TV'}</span><input type="checkbox" role="switch" class="d-tv" ${hub.lit(T[0]) ? 'checked' : ''}></label>` : ''}</div>` : '<p class="soft">Add lamps, curtains or a fan and they will show up here.</p>'}
    <h3>Rules</h3>${RULES.map(([k, n]) => `<label class="tog"><span>${n}<small>${ruleNote(k)}</small></span><input type="checkbox" role="switch" data-rule="${k}" ${S.auto[k] ? 'checked' : ''}></label>`).join('')}
    <h3>Robot vacuum</h3><p class="soft bot">Plans a route round your furniture, and under anything it fits beneath.</p><button class="btn plain bot-go">${icon('robot')}Send it round</button>
    <details class="buy"><summary>What you would need</summary>${needs()}</details>`;
  $('.day-go', el).onclick = playDay;
  const sky = $('.sky input', el); showClock(); sky.oninput = () => { S.t = +sky.value; showClock(); setTime(); keepRules(); }; sky.onchange = () => commit('time');
  for (const b of $$('[data-m]', el)) b.onclick = () => { S.t = hub.hourOf(b.dataset.m); setTime(); showClock(); const did = hub.moment(b.dataset.m); $('.did', el).textContent = `${clock(S.t)}: ${did.length ? did.join(', ') : 'nothing to change'}.`; later(); bot(); };
  const rooms = $('.rooms', el); if (rooms) rooms.onclick = (e) => { const b = e.target.closest('button'); if (b) { room = b.dataset.z; panel(); look(room); } };
  if (L.length) {
    $('.d-lamps', el).onchange = (e) => { S.lamps.on = true; hub.light(L, e.target.checked ? 0.8 : 0, { secs: 0.8 }); later(); const i = $('.d-dim input', el); i.value = e.target.checked ? 80 : 0; i.oninput(); };
    let quiet = true; bind($('.d-dim', el), (v) => `${v}%`, (v) => { if (quiet) return; S.lamps.on = true; for (const it of L) { it.on = v > 0; it.dim = Math.max(v / 100, 0.01); } $('.d-lamps', el).checked = v > 0; stage.relamp(); }, () => commit()); quiet = false;
    for (const b of $$('[data-mood]', el)) b.onclick = () => { S.lamps.on = true; S.lamps.warm = null; if (!hub.mood(room, b.dataset.mood)) return toast('Mood lighting needs a lamp or a strip in this room, not only ceiling spots.'); for (const x of $$('[data-mood]', el)) x.setAttribute('aria-pressed', x === b); $('.d-lamps', el).checked = true; later(); };
  }
  if (C.length) bind($('.d-open', el), openName, (v) => { for (const it of C) { stage.setCover(it, v / 100); stage.light.moved(stage.ball(it)); } stage.light.wake(24); }, () => { for (const it of C) stage.settle(it); commit(); });
  $('.d-fan', el)?.addEventListener('change', (e) => { for (const it of F) it.fan = e.target.checked; commit(); });
  $('.d-tv', el)?.addEventListener('change', (e) => { S.lamps.on = true; for (const it of T) hub.move(it, 'dim', e.target.checked ? 1 : 0, 0.6); later(); });
  for (const i of $$('[data-rule]', el)) i.onchange = () => { S.auto = { ...S.auto, [i.dataset.rule]: i.checked }; if (!i.checked) delete S.auto[i.dataset.rule]; hub.follow = !!S.auto.follow; hub.near = null; keepRules(); if (i.dataset.rule === 'follow' && i.checked && view !== 'walk') toast('Switch to Walk and stroll from room to room. It shows best after dark.'); commit(); };
  $('.bot-go', el).onclick = () => { if (hub.robot?.busy) { hub.robot.stop(); hub.robot = null; } else if (!hub.vacuum()) toast('The robot has no floor to start from. Clear a little space first.'); bot(); };
  bot();
}
// once lamps and curtains have come to rest
const later = () => { clearTimeout(later.t); later.t = setTimeout(() => { if (!S || hub.day) return; commit(); if (tab === 'smart' && !sel && !host.querySelector('input[type=range]:active')) { const said = $('.did')?.textContent; panel(); if (said) $('.did').textContent = said; } }, 5200); };
function bot() {
  const p = $('.bot'), b = $('.bot-go'), r = hub.robot; if (!p) return; clearTimeout(bot.t);
  if (!r) { b.innerHTML = `${icon('robot')}Send it round`; return; }
  const all = `It gets to ${Math.round(r.reach * 100)}% of the open floor, about ${Math.round(r.area)} m².`;
  p.textContent = r.busy ? `Cleaning, ${Math.round(r.progress * 100)}% done. ${all}` : `Finished. ${all} Where the colour stops, it does not fit.`; b.innerHTML = r.busy ? `${icon('stop')}Call it back` : `${icon('robot')}Send it again`;
  if (r.busy) bot.t = setTimeout(bot, 400);
}
// A shopping list, counted from what is in the flat.
function needs() {
  const zones = ZONES.map(([z]) => z), n = (k, one, many) => (k ? `<li>${k} ${k === 1 ? one : many}</li>` : ''), lit = zones.filter((z) => hub.lamps(z).length), cov = hub.covers(), blinds = cov.filter((it) => it.piece.lo[1] > 1).length, loose = hub.lamps().filter((it) => !['ceiling'].includes(it.piece.at)).length;
  return `<ul>${n(lit.length, 'smart switch, for the one room with lights', 'smart switches, one for each room with lights')}${n(loose, 'dimmable lamp or strip that can change colour', 'dimmable lamps and strips that can change colour')}${n(cov.length - blinds, 'curtain motor', 'curtain motors')}${n(blinds, 'blind motor', 'blind motors')}${n(lit.filter((z) => !/bed|master/.test(z)).length, 'motion sensor', 'motion sensors')}<li>1 hub, 1 door lock and the robot</li></ul>
    <p class="fine">Tell the electrician before the walls are closed: a power point beside every curtain track, a neutral wire at every switch, and a spot in the middle of the flat for the hub. Pick things that work with Matter, so one app runs all of it.</p>`;
}
function playDay() {
  if (hub.day) return hub.stopDay();
  const keep = snapshot(), box_ = $('.b-day'), fid = S.fid; if (sel) select(null);
  if (view === 'plan') setView('doll');
  box_.hidden = false; host.classList.add('playing'); $('button', box_).onclick = () => hub.stopDay(); $('p', box_).textContent = 'Before dawn. Everyone is asleep.';
  hub.startDay({ sun: true, shade: true, prayer: true }, (text, t) => { $('b', box_).textContent = clock(t); if (text) $('p', box_).textContent = text; }, (cut) => {
    box_.hidden = true; host.classList.remove('playing'); hub.robot?.stop(); hub.robot = null; hub.moves.clear();
    apply(JSON.parse(keep)); S.fid = fid; for (const it of stage.items.values()) if (it.open === undefined && it.fold) stage.setCover(it, it.made), delete it.open; panel();
    if (!cut) toast('That was a day at home. Everything is back as you left it.');
  });
}

// The same view under four scenes, side by side.
async function compare() {
  const dlg = $('.b-dlg'), pick = ['morning', 'golden', 'evening', 'movie'], keep = snapshot(), out = [];
  dlg.innerHTML = `<div class="b-dh"><h2>This view, four lights</h2><button class="b-x" aria-label="Close">${icon('close')}</button></div><div class="four-grid">${pick.map((id) => `<button data-s="${id}" disabled><span class="ph"></span><b>${SCENES.find((s) => s[0] === id)[1]}</b></button>`).join('')}</div><p class="soft">Working out the light. This takes a few seconds.</p>`;
  $('.b-x', dlg).onclick = () => dlg.close();
  dlg.showModal(); dlg.focus();
  if (sel) select(null);
  const c = $('canvas'), w = c.clientWidth, h = c.clientHeight;
  for (const id of pick) {
    setScene(SCENES.find((s) => s[0] === id)[2], true);
    stage.light.age = 0;
    const pic = await develop(w, h, Math.min(2, 1400 / w));
    if (!dlg.open) break;
    const url = pic.toDataURL('image/jpeg', 0.88); out.push([id, url]);
    const b = $(`[data-s="${id}"]`, dlg); $('.ph', b).outerHTML = `<img src="${url}" alt="">`; b.disabled = false;
    b.onclick = () => { dlg.close(); setScene(SCENES.find((s) => s[0] === id)[2]); toast(`${SCENES.find((s) => s[0] === id)[1]} it is.`); };
  }
  apply(JSON.parse(keep)); stage.light.age = 0;
  if (dlg.open) { $('p.soft', dlg).innerHTML = 'Tap a picture to use that light. <button class="link">Save all four as one picture</button>'; $('.link', dlg).onclick = () => contact(out); }
}
async function contact(list) {
  const im = await Promise.all(list.map(async ([, u]) => { const i = new Image(); i.src = u; await i.decode(); return i; })), w = im[0].width, h = im[0].height, k = Math.min(1, 1600 / w), g = 16, c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = w * k * 2 + g * 3; c.height = (h * k + 58) * 2 + g; x.fillStyle = '#f2f5f3'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#12262d'; x.font = '34px "Instrument Serif", serif';
  im.forEach((i, n) => { const px = g + (n % 2) * (w * k + g), py = g + Math.floor(n / 2) * (h * k + 58); x.drawImage(i, px, py, w * k, h * k); x.fillText(SCENES.find((s) => s[0] === list[n][0])[1], px, py + h * k + 38); });
  c.toBlob((b) => give(b, `${S.name}, four lights.jpg`), 'image/jpeg', 0.9);
}
function give(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }

// ------------------------------------------------------------- rooms
function drawRooms(el) {
  const zones = ZONES.map(([z]) => z), R = S.rooms[room] ?? {}, one = face && face.zone === room ? face : null, faceKey = one && `${ownerOf(one.wall)}:${one.side}:${one.zone}`, wallNow = (one && S.faces[faceKey]) ?? R.wall ?? 'wall/ivory', floorNow = R.floor ?? 'floor/oak', own = facts.sets[S.from]?.own ?? {}, bare = (k) => (k.includes('/') ? k.split('/')[1] : k), full = (g, f) => (f.includes(':') ? f : `${g}/${f}`);
  el.innerHTML = `<h3>Looks</h3><p class="soft">Repaints the flat and everything in it.</p><div class="pals">${PALETTES.map((p) => `<button data-pal="${p.id}"><span>${p.chips.map((c) => `<i style="background:${c}"></i>`).join('')}</span>${p.name}</button>`).join('')}</div>
    <h3>Room</h3><div class="b-cats rooms" role="group" aria-label="Room">${zones.map((z) => `<button class="chip" data-z="${z}" aria-pressed="${z === room}">${zoneName[z]}</button>`).join('')}</div>
    <div class="slot walls"><p><b>${one ? 'This wall' : 'Walls'}</b><span>${finishName(wallNow)}</span></p>${one ? '<button class="link whole">Paint the whole room instead</button>' : `<p class="soft">Tap a wall in the picture to paint only that one.</p>`}</div>
    <div class="slot floors"><p><b>Floor</b><span>${finishName(floorNow)}</span></p></div>
    <label class="tog"><span>Cove lighting<small>A dropped edge with a strip of light behind it</small></span><input type="checkbox" role="switch" ${R.cove ? 'checked' : ''}></label>
    <h3>Doors</h3><p class="soft">Tap a door in the picture to open or close it.</p><div class="slot doors"></div>
    <button class="btn plain to-walls">${icon('wall')}${one ? 'Can this wall come down?' : 'Take down or add walls'}</button>`;
  $('.to-walls', el).onclick = () => { wall = one ? ownerOf(one.wall) : null; openTab('walls'); };
  const change = (o) => { S.rooms[room] = { ...S.rooms[room], ...o }; stage.setShell(S); stage.light.wake(); };
  $('.walls', el).append(swatches('wall', bare(wallNow), (f, name) => { $('.walls p span', el).textContent = name; if (one) { S.faces = { ...S.faces, [faceKey]: full('wall', f) }; stage.setShell(S); } else { S.faces = Object.fromEntries(Object.entries(S.faces).filter(([k]) => !k.endsWith(`:${room}`))); change({ wall: full('wall', f) }); } commit(); }, own.wall));
  $('.floors', el).append(swatches('floor', bare(floorNow), (f, name) => { $('.floors p span', el).textContent = name; change({ floor: full('floor', f) }); commit(); }, own.floor));
  $('.doors', el).append(swatches('wood', bare(S.door), (f) => { S.door = full('wood', f); if (S.front && !f.includes(':')) S.front = S.door; stage.setShell(S); commit(); }, S.from ? { [facts.sets[S.from].door]: 'As designed' } : null));
  $('.whole', el)?.addEventListener('click', () => { face = null; panel(); });
  $('.tog input', el).onchange = (e) => { S.rooms[room] = { ...S.rooms[room], cove: e.target.checked ? 1 : 0 }; stage.setCoves(coves()); commit(); };
  $('.rooms', el).onclick = (e) => { const b = e.target.closest('button'); if (!b) return; room = b.dataset.z; face = null; panel(); look(room); };
  $('.pals', el).onclick = (e) => { const b = e.target.closest('button'); if (b) usePalette(PALETTES.find((p) => p.id === b.dataset.pal)); };
}
function usePalette(p) {
  for (const [z] of ZONES) { const q = p.rooms[z] ?? p.rooms.dry; S.rooms[z] = { ...S.rooms[z], wall: `wall/${q[0]}`, floor: `floor/${q[1]}` }; delete S.rooms[z].ceil; }
  S.faces = {}; S.door = `wood/${p.door}`; for (const k of ['front', 'frame', 'sill']) delete S[k];
  for (const it of stage.items.values()) {
    const seen = {}, s = {};
    // one kind of piece always gets one colour, so a set of chairs still matches
    const kind = ['chairs', 'decor', 'walls', 'prayer'].includes(it.piece.cat) || ['armchair', 'tub', 'wicker', 'bench', 'pouf', 'race', 'sofa2'].includes(it.i) ? [...it.i].reduce((a, c) => a + c.charCodeAt(0), 0) : 0;
    for (const [k, [, g]] of Object.entries(it.piece.slots)) { const list = p.finish[g]; if (!list) continue; const n = (seen[g] = (seen[g] ?? -1) + 1); s[k] = list[(kind + n) % list.length]; }
    it.s = { ...it.s, ...s }; stage.dress(it);
  }
  stage.setShell(S); commit(); panel(); toast(`Now in ${p.name}. Undo takes you back.`);
}

// ------------------------------------------------------------- walls
let wall = null, drawing = null, shift = null; // the wall chosen in the Walls tab; a new one being drawn; one being moved
const mineToo = (id) => S.adds.find((a) => a.id === id), cmSize = (r) => [Math.max(r[2] - r[0], r[3] - r[1]), Math.min(r[2] - r[0], r[3] - r[1])], level = (a) => Math.abs(a.x1 - a.x0) >= Math.abs(a.z1 - a.z0);
const LOCKED = ['rc', 'out', 'wet', 'safe', 'fixed'], WHY = {
  rc: (t) => `HDB’s plan draws it ${Math.round(t * 100)} cm thick, the way it draws columns and structural walls, so treat it as reinforced concrete. HDB never lets that be hacked, not even a little.`,
  out: () => 'An outside wall. It carries the windows and keeps the weather out, so it stays.',
  wet: () => 'A bathroom wall. In a new flat HDB protects bathroom wall and floor finishes for three years, and the waterproofing runs up this wall. Treat it as fixed.',
  safe: () => 'The household shelter. Its walls, floor, ceiling and steel door must not be hacked or changed.',
  fixed: () => 'Part of the main bedroom doorway, between two bathrooms and a bedroom. It is too short to gain anything from.',
};
const wallInfo = (id) => stage.flat.rects.find((r) => ownerOf(r.id) === id) ?? stage.flat.may.find((w) => w.id === id);
// Every rectangle that belongs to a wall, and the box round all of them.
function wallRect(id) { const q = stage.flat.rects.filter((r) => ownerOf(r.id) === id), m = stage.flat.may.find((w) => w.id === id), all = q.length ? q : m ? [m] : []; return all.length ? [Math.min(...all.map((r) => r.r[0])), Math.min(...all.map((r) => r.r[1])), Math.max(...all.map((r) => r.r[2])), Math.max(...all.map((r) => r.r[3])), m?.out ? 0.03 : Math.max(...all.map((r) => r.h ?? H))] : null; }
function showWall() { stage.showWalls(true, wall ? wallRect(wall) : null, wall && LOCKED.includes(wallInfo(wall)?.kind) ? 'lock' : ''); grips(); }
function pickWall(id) { wall = id; if (sel) select(null, true); showWall(); panel(); }
// What hangs on a stretch of wall: pictures, shelves, a TV, curtains.
const hangers = ([a, b, c, d]) => [...stage.items.values()].filter((it) => ['wall', 'window', 'panel'].includes(it.piece.at) && it.x > a - 0.06 && it.x < c + 0.06 && it.z > b - 0.06 && it.z < d + 0.06);
// clear: a stretch of wall that goes, and what hangs on it with it
function changeWalls(what, text, clear) {
  const off = clear ? hangers(clear) : [];
  for (const it of off) stage.take(it);
  // the panel is drawn anew, so whoever uses the keyboard is put back on the same control
  const on = document.activeElement?.closest?.('.wall-body') && document.activeElement, data = on && ['kind', 'half', 'cut'].find((k) => k in on.dataset), mine = on && [...(on.closest('.rng') ?? on).classList].find((c) => c.startsWith('w-'));
  Object.assign(S, what); reshell(); commit('walls'); panel();
  if (on) (data ? $(`.wall-body [data-${data}="${on.dataset[data]}"]`) : mine ? $(`.wall-body .${mine}${on.tagName === 'INPUT' ? ' input' : ''}`) : null ?? $('.wall-head .b-x'))?.focus({ preventScroll: true });
  if (text) toast(off.length ? `${text} So ${off.length === 1 ? `is the ${off[0].piece.name.toLowerCase()} that hung on it` : `are the ${off.length} things that hung on it`}. Undo brings it all back.` : text, off.length ? 6000 : 3800);
}
// Clear space on both sides of a false wall, shown while it is drawn, chosen or moved.
function wallGaps(a) {
  const flat = level(a), i = flat ? 0 : 1, mid = flat ? (a.x0 + a.x1) / 2 : (a.z0 + a.z1) / 2, at = flat ? a.z0 : a.x0; gapLines = [];
  for (const k of [-1, 1]) {
    let far = 9; for (const q of walls()) if (q.own !== a.id && (flat ? q.n[2] : q.n[0]) * k < -0.5 && mid > Math.min(q.a[i], q.b[i]) && mid < Math.max(q.a[i], q.b[i])) { const d = (q.a[1 - i] - at) * k - NEW_WALL / 2; if (d > 0.02 && d < far) far = d; }
    if (far < 9) { const p = at + (k * NEW_WALL) / 2, e = p + k * far; gapLines.push(flat ? { a: [mid, p], b: [mid, e], d: far } : { a: [p, mid], b: [e, mid], d: far }); }
  }
}

function drawWalls(el) {
  const info = wall && wallInfo(wall); if (wall && !info) wall = null;
  showWall();
  if (info) return drawWall(el, info);
  const list = [...stage.flat.may.filter((w) => w.out && !w.by).map((w) => [w.id, w.name, 'taken down', 'Put back']), ...stage.flat.may.filter((w) => w.back).map((w) => [w.id, w.name, 'put back', 'Take down']), ...Object.keys(S.cuts).filter((k) => !S.gone.includes(k)).map((k) => [k, stage.flat.rects.find((r) => ownerOf(r.id) === k)?.name ?? 'Wall', { open: 'opening', door: 'doorway', leaf: 'door', glass: 'glass panel' }[S.cuts[k].kind], 'Fill in']), ...S.sealed.map((k) => [k, SEAL[k], 'closed up', 'Open again']), ...S.adds.map((a) => [a.id, 'False wall', `${Math.round(Math.hypot(a.x1 - a.x0, a.z1 - a.z0) * 100)} cm`, 'Remove'])];
  el.innerHTML = `<p class="wall-key"><span><i class="k-part"></i>Can come down</span><span><i class="k-new"></i>Added</span><span><i class="k-stay"></i>Stays</span></p>
    <p class="soft">${S.plan ? `${about(S.plan).name} already moves some walls; the dashed ones can go back up. ` : ''}Tap any wall, here or in the picture, to see what may be done with it.</p>${wallPlan()}
    <button class="btn draw-wall">${icon('plus')}${drawing ? 'Drawing: drag on the floor' : 'Draw a false wall'}</button><p class="soft under">9 cm thick: 63 mm hollow block, the most HDB allows in an upstairs flat, with plaster on both sides.</p>
    ${list.length ? `<h3>Your changes</h3><ul class="saved wall-list">${list.map(([id, n, w, u]) => `<li><button class="open" data-pick="${id}"><b>${n}</b><span>${w}</span></button><button class="link" data-undo="${id}">${u}</button></li>`).join('')}</ul>` : ''}
    <h3>HDB’s rules, in short</h3><ul class="checks rules">
      <li><p>Concrete walls, columns, beams and the household shelter are never hacked.</p></li>
      <li><p>Light partitions may come down, even in part, but HDB has to approve it first and a contractor on its list does the work. Drywall goes in whole panels, joint to joint.</p></li>
      <li><p>New bathrooms: no hacking of wall or floor finishes for three years.</p></li>
      <li><p>New walls: one layer of 63 mm hollow block upstairs, and the way out stays direct.</p></li></ul>
    <p class="fine">Which walls are concrete is read from how thick the brochure draws them. Have a contractor confirm it against HDB’s structural plan before you count on it. <a href="https://www.hdb.gov.sg/managing-my-home/renovation-and-maintenance/renovation/renovation-guidelines/building-works" target="_blank" rel="noopener">HDB’s guide to building works</a></p>`;
  $('.wall-plan', el).onclick = (e) => { const g = e.target.closest('[data-w]'); if (g) pickWall(g.dataset.w); };
  $('.wall-plan', el).onkeydown = (e) => { const g = e.target.closest('[data-w]'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pickWall(g.dataset.w); } };
  $('.draw-wall', el).onclick = () => { drawing = drawing ? null : {}; if (drawing && view === 'walk') setView('plan'); if (drawing) toast(`${touch ? 'Drag a finger' : 'Drag'} along the floor to draw the wall. It lines up with the walls around it.`, 6000); else toast(''); if (drawing && sheet.matches) host.classList.remove('open'); panel(); fit(); };
  for (const b of $$('[data-pick]', el)) b.onclick = () => pickWall(b.dataset.pick);
  for (const b of $$('[data-undo]', el)) b.onclick = () => undoWall(b.dataset.undo);
}
function undoWall(id) {
  if (mineToo(id)) return changeWalls({ adds: S.adds.filter((a) => a.id !== id) }, 'The false wall is gone.', wallRect(id));
  const { [id]: _, ...cuts } = S.cuts; void _;
  changeWalls({ gone: S.gone.filter((x) => x !== id), back: S.back.filter((x) => x !== id), sealed: S.sealed.filter((x) => x !== id), cuts }, 'Back as it was.', S.back.includes(id) ? wallRect(id) : null);
}
// The little plan: every wall can be chosen, and says what it is.
function wallPlan() {
  const r = (q, g = 0) => `x="${(q[0] - g).toFixed(2)}" y="${(q[1] - g).toFixed(2)}" width="${(q[2] - q[0] + g * 2).toFixed(2)}" height="${(q[3] - q[1] + g * 2).toFixed(2)}"`, F = stage.flat;
  const piece = (w, out) => `<g data-w="${ownerOf(w.id)}" tabindex="${['part', 'new', 'door'].includes(w.kind) ? 0 : -1}" role="button" aria-label="${w.name}"><rect ${r(w.r, ['part', 'new', 'door'].includes(w.kind) ? 0.22 : 0)} fill="transparent"/><rect ${r(w.r)} class="w-${w.kind}${out ? ' out' : ''}${w.t === 'win' ? ' win' : ''}"/></g>`;
  return `<svg class="mini wall-plan" viewBox="-0.2 -0.2 14.4 9.7" role="group" aria-label="Plan of the walls">${areas.map(({ r: q }) => `<rect ${r(q)} class="fl"/>`).join('')}${F.rects.filter((w) => w.t !== 'open' && !['part', 'new', 'door'].includes(w.kind) && (w.t !== 'door')).map((w) => piece(w)).join('')}${F.rects.filter((w) => !w.bare && ['part', 'new', 'door'].includes(w.kind)).map((w) => piece(w)).join('')}${F.may.filter((w) => w.out).map((w) => piece(w, true)).join('')}</svg>`;
}

function drawWall(el, info) {
  const id = wall, own = mineToo(id), rect = wallRect(id), [L, T] = cmSize(rect), out = !!info.out, cut = S.cuts[id], sealed = S.sealed.includes(id), stays = LOCKED.includes(info.kind);
  const seg = (name, now, list) => `<div class="seg wide" role="group" aria-label="${name}">${list.map(([v, n]) => `<button data-${name}="${v}" aria-pressed="${v === now}">${n}</button>`).join('')}</div>`;
  let body = '', say = '';
  if (own) {
    say = `Yours to shape. Drag it to move it, or drag one of its ends${touch ? '' : '. The arrow keys nudge it'}.`;
    body = `<p class="mood-h">Made of</p>${seg('kind', own.kind, [['solid', 'Wall'], ['glass', 'Glass'], ['door', 'With a door']])}${own.kind === 'door' ? '' : `<p class="mood-h">Height</p>${seg('half', own.half ? '1' : '', [['', 'To the ceiling'], ['1', own.kind === 'glass' ? 'From 90 cm up' : 'Half, 105 cm']])}`}
      ${slider('Length', 30, 700, 1, Math.round(L * 100), (v) => `${v} cm`, 'w-len')}${own.kind === 'door' ? `${slider('Where the door is', 0, 100, 5, Math.round((own.at ?? 0.5) * 100), (v) => `${v}%`, 'w-at')}<button class="btn plain w-flip">${icon('flip')}Open it the other way</button>` : ''}
      ${own.kind === 'glass' && !own.half ? '' : `<div class="slot"><p><b>Paint, both sides</b><span>${finishName(paintOf(id)) || 'As the room'}</span></p></div>`}<button class="btn plain w-bin">${icon('bin')}Remove this wall</button>`;
  } else if (info.kind === 'door') {
    say = sealed ? 'Closed up with a wall. To get in another way, cut a door in the wall next to it.' : 'This doorway is in a light partition, so it can be closed up and moved somewhere else.';
    body = `<button class="btn w-seal">${sealed ? 'Open it again' : 'Close it up'}</button>`;
  } else if (!stays) {
    say = info.kind === 'new' ? 'Added by the design, so it can go again.' : info.by ? `A light partition that ${about(S.plan).name} takes down, with an HDB permit.` : 'A light partition. It can come down with an HDB permit.';
    body = out ? `<button class="btn w-back">Put it back</button>` : `<button class="btn w-down">Take it down</button>${info.t !== 'full' && !cut ? '' : cut ? `<p class="mood-h">Opening</p>${seg('cut', cut.kind, [['open', 'Open'], ['door', 'Doorway'], ['leaf', 'Door'], ['glass', 'Glass']])}${slider('How wide', 60, Math.round((cut.kind === 'leaf' ? Math.min(LEAF, L) : L) * 100), 1, Math.round(cut.wide * 100), (v) => `${v} cm`, 'w-wide')}${slider('Where', 0, Math.round(L * 100), 1, Math.round(cut.at * 100), (v) => `${v} cm along`, 'w-where')}${cut.kind === 'leaf' ? `<button class="btn plain w-turn">${icon('flip')}Open it the other way</button>` : ''}<button class="btn plain w-fill">Fill it in again</button>` : `<button class="btn plain w-cut">Cut an opening in it</button>`}`;
  } else say = WHY[info.kind](T);
  el.innerHTML = `<div class="it-head wall-head ${stays ? 'stays' : info.kind === 'new' ? 'new' : ''}"><span class="wall-ic">${icon(stays ? 'lock' : 'wall')}</span><h2>${info.name}</h2><button class="b-x" aria-label="Done">${icon('close')}</button></div><p class="wall-say"><b>${Math.round(L * 100)} cm long, ${Math.round(T * 100)} cm thick.</b> ${say}</p><div class="wall-body">${body}</div>`;
  $('.b-x', el).onclick = () => pickWall(null);
  const on = (c, f) => { const q = $(c, el); if (q) q.onclick = f; }, trim = (a) => { for (const k of ['half', 'flip']) if (!a[k]) delete a[k]; return a; }, set = (o) => changeWalls({ adds: S.adds.map((a) => (a.id === id ? trim({ ...a, ...o }) : a)) });
  const cutTo = (o, done) => { const c = { ...S.cuts[id], ...o }, [a, b, x, z] = rect, m = c.at - c.wide / 2, n = c.at + c.wide / 2; changeWalls({ cuts: { ...S.cuts, [id]: c } }, done, x - a > z - b ? [a + m + 0.06, b, a + n - 0.06, z] : [a, b + m + 0.06, x, b + n - 0.06]); };
  on('.w-down', () => changeWalls(S.back.includes(id) ? { back: S.back.filter((x) => x !== id) } : { gone: [...S.gone, id] }, info.kind === 'part' ? 'The wall is gone. For real, that needs an HDB permit first.' : 'The wall is gone.', rect));
  on('.w-back', () => (info.by ? changeWalls({ back: [...S.back, id] }, 'The wall is back.') : undoWall(id))); on('.w-fill', () => undoWall(id)); on('.w-bin', () => { const q = wall; wall = null; undoWall(q); });
  on('.w-seal', () => (sealed ? undoWall(id) : changeWalls({ sealed: [...S.sealed, id], shut: S.shut.filter((x) => x !== id) }, 'The doorway is closed up.')));
  on('.w-cut', () => cutTo({ at: r3(L / 2), wide: r3(Math.min(1.2, L * 0.6)), kind: 'open' }, 'An opening is cut.')); on('.w-flip', () => set({ flip: own.flip ? 0 : 1 }));
  for (const b of $$('[data-kind]', el)) b.onclick = () => set({ kind: b.dataset.kind, ...(b.dataset.kind === 'door' ? { half: 0 } : {}) });
  for (const b of $$('[data-half]', el)) b.onclick = () => set({ half: b.dataset.half ? 1 : 0 }); for (const b of $$('[data-cut]', el)) b.onclick = () => cutTo({ kind: b.dataset.cut, ...(b.dataset.cut === 'leaf' ? { wide: r3(Math.min(cut.wide, 0.95)) } : {}) }); on('.w-turn', () => cutTo({ flip: cut.flip ? 0 : 1 }));
  const live = (c, show, f, done) => { const q = $(c, el); if (q) { let ready = false; bind(q, show, (v) => { if (ready) { f(v); reshell(); } }, () => (done ? done() : commit('walls'))); ready = true; } };
  live('.w-len', (v) => `${v} cm`, (v) => { $('.wall-say b', el).textContent = `${v} cm long, ${Math.round(T * 100)} cm thick.`; S.adds = S.adds.map((q) => (q.id !== id ? q : level(q) ? { ...q, x0: Math.min(q.x0, q.x1), x1: r3(Math.min(q.x0, q.x1) + v / 100) } : { ...q, z0: Math.min(q.z0, q.z1), z1: r3(Math.min(q.z0, q.z1) + v / 100) })); });
  live('.w-at', (v) => `${v}%`, (v) => { S.adds = S.adds.map((q) => (q.id === id ? { ...q, at: v / 100 } : q)); });
  live('.w-wide', (v) => `${v} cm`, (v) => { S.cuts = { ...S.cuts, [id]: { ...S.cuts[id], wide: v / 100 } }; }, () => cutTo({})); live('.w-where', (v) => `${v} cm along`, (v) => { S.cuts = { ...S.cuts, [id]: { ...S.cuts[id], at: v / 100 } }; }, () => cutTo({}));
  const slot = $('.slot', el); if (slot) slot.append(swatches('wall', (paintOf(id) ?? '').split('/')[1] ?? paintOf(id), (f, name) => { const key = f.includes(':') ? f : `wall/${f}`, F = { ...S.faces }; for (const z of new Set(areas.map((q) => q.zone))) for (const side of 'NSEW') delete F[`${id}:${side}:${z}`]; for (const q of stage.flat.quads) if (q.kind === 'wall' && q.own === id) F[`${id}:${q.side}:${q.zone}`] = key; S.faces = F; $('p span', slot).textContent = name; stage.setShell(S); showWall(); commit(); }, facts.sets[S.from]?.own.wall));
}
const paintOf = (id) => Object.entries(S.faces).find(([k]) => ownerOf(k.split(':')[0]) === id)?.[1];

// ---- drawing and moving walls in the picture
const floorAt = (cx, cy) => { const { origin: o, direction: v } = stage.ray(cx, cy), t = -o.y / v.y; return t > 0 && t < FAR_OFF ? [o.x + v.x * t, o.z + v.z * t] : null; };
// Along one axis: an end meets the face of a wall, a line runs on from a wall or flush with its face, or else it is every 5 cm.
function snapTo(v, ax, skip, line) {
  let best = { v: Math.round(v / 0.05) * 0.05, d: 0.11 };
  for (const q of stage.flat.rects) {
    if ((skip && ownerOf(q.id) === skip) || (line && (q.r[2] - q.r[0] > q.r[3] - q.r[1]) !== !!ax)) continue;
    const a = q.r[ax], b = q.r[ax + 2], t = NEW_WALL / 2;
    for (const l of line ? [(a + b) / 2, a + t, b - t] : [a, b]) if (Math.abs(l - v) < best.d) best = { v: l, d: Math.abs(l - v), hit: true };
  }
  return { ...best, v: r3(best.v) };
}
function drawTo(cx, cy) {
  const p = floorAt(cx, cy); if (!p) return;
  if (!drawing.p) { drawing.p = p; return; }
  const [x, z] = drawing.p, flat = Math.abs(p[0] - x) >= Math.abs(p[1] - z), w = flat ? { x0: snapTo(x, 0).v, x1: snapTo(p[0], 0).v, z0: snapTo(z, 1, null, true).v } : { z0: snapTo(z, 1).v, z1: snapTo(p[1], 1).v, x0: snapTo(x, 0, null, true).v }, h = NEW_WALL / 2;
  if (flat) w.z1 = w.z0; else w.x1 = w.x0; drawing.w = w;
  stage.showWalls(true, flat ? [Math.min(w.x0, w.x1), w.z0 - h, Math.max(w.x0, w.x1), w.z0 + h, H] : [w.x0 - h, Math.min(w.z0, w.z1), w.x0 + h, Math.max(w.z0, w.z1), H], 'draw'); grips();
}
// The first piece of furniture that one of your walls runs through.
function through(id) {
  const R = stage.flat.rects.filter((q) => ownerOf(q.id) === id && q.t !== 'open' && q.t !== 'door');
  return [...stage.items.values()].find((it) => it.piece.at === 'floor' && !it.piece.deck && R.some(({ r: [a, b, c, d], h }) => solids(it, -0.03).some((q) => q.y0 < h && overlap(q.P, [[a, b], [c, b], [c, d], [a, d]]))));
}
function drawEnd() {
  const w = drawing.w; drawing.p = drawing.w = null; grips();
  if (!w || Math.hypot(w.x1 - w.x0, w.z1 - w.z0) < 0.3) { showWall(); toast(`${touch ? 'Drag' : 'Hold the button down and drag'} along the floor to draw the wall.`); return; }
  if (!inside((w.x0 + w.x1) / 2, (w.z0 + w.z1) / 2)) { showWall(); toast('That is outside the rooms. Draw it on a floor.'); return; }
  const id = `n${Math.max(0, ...S.adds.map((q) => +q.id.slice(1))) + 1}`; drawing = null; wall = id;
  if (sheet.matches) { host.classList.add('open'); fit(); }
  changeWalls({ adds: [...S.adds, { id, ...w, kind: 'solid' }] }); const hit = through(id);
  toast(hit ? `False wall added, but it runs through the ${hit.piece.name.toLowerCase()}. Move one of them.` : 'False wall added. Drag it to move it, or drag an end to change its length.', hit ? 6000 : 3800);
}
const startShift = (id, more) => ({ was: mineToo(id), kids: hangers(wallRect(id)).map((it) => ({ it, x: it.x, z: it.z })), ...more });
function moveWall(cx, cy) {
  const p = floorAt(cx, cy), { was, from, end } = shift, flat = level(was); if (!p) return;
  if (end !== undefined) { const k = (flat ? 'x' : 'z') + end, other = was[(flat ? 'x' : 'z') + (1 - end)], v = snapTo((flat ? p[0] : p[1]) - shift.off, flat ? 0 : 1, was.id).v; if (Math.abs(v - other) >= 0.3) placeWall({ ...was, [k]: v }); return; }
  const lo = flat ? Math.min(was.x0, was.x1) : Math.min(was.z0, was.z1), len = flat ? Math.abs(was.x1 - was.x0) : Math.abs(was.z1 - was.z0), d = [p[0] - from[0], p[1] - from[1]], i = flat ? 0 : 1;
  const a = snapTo(lo + d[i], i, was.id), b = snapTo(lo + len + d[i], i, was.id), s = r3(b.hit && (!a.hit || b.d < a.d) ? b.v - len : a.v), c = snapTo((flat ? was.z0 : was.x0) + d[1 - i], 1 - i, was.id, true).v;
  placeWall(flat ? { ...was, x0: s, x1: r3(s + len), z0: c, z1: c } : { ...was, z0: s, z1: r3(s + len), x0: c, x1: c });
}
// Puts the wall being moved in its new place, with whatever hangs on it.
function placeWall(q) {
  const { was, kids, end } = shift; shift.moved = true; S.adds = S.adds.map((a) => (a.id === was.id ? q : a));
  if (end === undefined) { const dx = Math.min(q.x0, q.x1) - Math.min(was.x0, was.x1), dz = Math.min(q.z0, q.z1) - Math.min(was.z0, was.z1); for (const k of kids) { k.it.x = k.x + dx; k.it.z = k.z + dz; stage.place(k.it); } }
  if (!shift.wait) { const s = shift; s.wait = true; requestAnimationFrame(() => { s.wait = false; reshell(); }); }
}
function endShift(undoIt) {
  const q = shift; shift = null; if (!q?.moved) return;
  if (undoIt) { S.adds = S.adds.map((a) => (a.id === q.was.id ? q.was : a)); for (const k of q.kids) { k.it.x = k.x; k.it.z = k.z; stage.place(k.it); } }
  for (const k of q.kids) stage.settle(k.it); reshell(); if (!undoIt) commit('walls'); panel();
  const hit = !undoIt && through(q.was.id); if (hit) toast(`The wall runs through the ${hit.piece.name.toLowerCase()}.`);
}
function nudgeWall(dx, dz) { shift = startShift(wall); const a = shift.was; placeWall({ ...a, x0: r3(a.x0 + dx), x1: r3(a.x1 + dx), z0: r3(a.z0 + dz), z1: r3(a.z1 + dz) }); endShift(); }
function label([x, z], len) { const q = onScreen(x, H + 0.1, z), l = $('.b-len'); l.hidden = !q; if (q) { l.style.left = `${q[0]}px`; l.style.top = `${q[1]}px`; l.textContent = `${Math.round(len * 100)} cm`; } }
// The two handles at the ends of your own wall.
function grips() {
  const g = $$('.b-grip'), own = tab === 'walls' && !sel && view !== 'walk', a = own && (drawing ? drawing.w : wall && mineToo(wall)), l = $('.b-len');
  if (a) wallGaps(a); else if (!sel) gapLines = [];
  if (a || !sel) drawGaps();
  if (!a || drawing) { for (const x of g) x.hidden = true; if (!a) { l.hidden = true; return; } label([(a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2], Math.hypot(a.x1 - a.x0, a.z1 - a.z0)); return; }
  const h = a.half && a.kind === 'solid' ? HALF : H; const ends = [[a.x0, a.z0], [a.x1, a.z1]].map(([x, z]) => onScreen(x, h, z)), [p, r] = ends, L = p && r ? Math.hypot(r[0] - p[0], r[1] - p[1]) : 0, out = L > 1 ? clamp((140 - L) / 2, 0, 24) / L : 0; // a short wall keeps its middle free to be dragged
  ends.forEach((q, i) => { g[i].hidden = !q; if (q) { const o = ends[1 - i] ?? q; g[i].style.transform = `translate(${(q[0] + (q[0] - o[0]) * out).toFixed(1)}px, ${(q[1] + (q[1] - o[1]) * out).toFixed(1)}px)`; } });
  label([(a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2], Math.hypot(a.x1 - a.x0, a.z1 - a.z0));
}

// ------------------------------------------------------------- checks
// The widest way from the front door to the middle of every room, and where it is narrowest.
function ways() {
  const C = 0.05, W = 284, D = 192, N = W * D, solid = new Uint8Array(N).fill(1), who = new Int32Array(N), FAR = 14; // who: the piece that stands on each spot
  const box = (a, b, c, d, v) => { for (let j = Math.max(0, Math.ceil(b / C - 0.5)); j <= Math.min(D - 1, Math.floor(d / C - 0.5)); j++) for (let i = Math.max(0, Math.ceil(a / C - 0.5)); i <= Math.min(W - 1, Math.floor(c / C - 0.5)); i++) solid[j * W + i] = v; };
  for (const { r } of areas) box(r[0] - 0.02, r[1] - 0.02, r[2] + 0.02, r[3] + 0.02, 0);
  for (const g of stage.flat.nav.gaps) { const [a, b, c, d] = g.map((v, i) => (v - (i % 2 ? 380 : 345)) * 0.0112); box(a - 0.02, b - 0.02, c + 0.02, d + 0.02, 0); }
  for (const q of stage.flat.rects) if (q.t === 'full' || q.t === 'win' || q.sill > 0.2) box(...q.r, 1);
  for (const it of stage.items.values()) {
    if (it.piece.at !== 'floor' || it.piece.deck || it.piece.cat === 'cats' || it.i === 'robot' || LOOSE.test(it.piece.name)) continue;
    for (const { P, y0, y1 } of solids(it)) if (y0 < 1.9 && y1 > 0.12) {
      const xs = P.map((q) => q[0]), zs = P.map((q) => q[1]), turn = Math.sign(P.reduce((t, q, i) => { const e = P[(i + 1) % P.length]; return t + q[0] * e[1] - e[0] * q[1]; }, 0)) || 1;
      for (let j = Math.max(0, Math.ceil(Math.min(...zs) / C - 0.5)); j <= Math.min(D - 1, Math.max(...zs) / C - 0.5); j++) for (let i = Math.max(0, Math.ceil(Math.min(...xs) / C - 0.5)); i <= Math.min(W - 1, Math.max(...xs) / C - 0.5); i++) { const x = (i + 0.5) * C, z = (j + 0.5) * C; if (P.every((q, k) => { const e = P[(k + 1) % P.length]; return ((e[0] - q[0]) * (z - q[1]) - (e[1] - q[1]) * (x - q[0])) * turn >= -1e-6; })) { if (!solid[j * W + i]) who[j * W + i] = it.id; solid[j * W + i] = 1; } }
    }
  }
  // how far each spot is from the nearest thing, up to 70 cm
  const side = new Float32Array(N), free = new Float32Array(N);
  for (let j = 0; j < D; j++) { let n = FAR; for (let i = 0; i < W; i++) side[j * W + i] = n = solid[j * W + i] ? 0 : Math.min(FAR, n + 1); n = FAR; for (let i = W - 1; i >= 0; i--) { n = solid[j * W + i] ? 0 : Math.min(FAR, n + 1); if (n < side[j * W + i]) side[j * W + i] = n; } }
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { const k = j * W + i; if (solid[k]) continue; let m = side[k]; for (let e = 1; e < m; e++) { const u = j - e >= 0 ? side[k - e * W] : 0, v = j + e < D ? side[k + e * W] : 0, q = Math.min(u, v); if (q * q + e * e < m * m) m = Math.hypot(q, e); } free[k] = m; }
  // spread out from the hall, always through the widest gap first
  const best = new Float32Array(N), pinch = new Int32Array(N).fill(-1), heap = Array.from({ length: FAR * 4 + 1 }, () => []), cell = (x, z) => Math.floor(z / C) * W + Math.floor(x / C);
  let start = -1; for (let j = -14; j <= 14; j++) for (let i = -14; i <= 14; i++) { const k = cell(10.6 + i * C, 7 + j * C); if (free[k] > (start < 0 ? 0 : free[start])) start = k; }
  if (start < 0) return { rooms: [], things: [] };
  best[start] = free[start]; pinch[start] = start; heap[Math.floor(free[start] * 4)].push(start);
  for (let h = heap.length - 1; h >= 0; h--) while (heap[h].length) { const k = heap[h].pop(); if (Math.floor(best[k] * 4) > h) continue; for (const n of [k - 1, k + 1, k - W, k + W, k - W - 1, k - W + 1, k + W - 1, k + W + 1]) if (n >= 0 && n < N && free[n]) { const b = Math.min(best[k], free[n]); if (b > best[n]) { best[n] = b; pinch[n] = free[n] < best[k] ? n : pinch[k]; heap[Math.min(h, Math.floor(b * 4))].push(n); } } }
  // where nothing gets through at all: the piece you would have to climb over
  let over = null; const inWay = (to) => {
    if (!over) {
      const cost = new Int32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), queue = [[start]], fixed = new Set([...stage.items.values()].filter((it) => /arch|panel|wall/i.test(it.piece.name)).map((it) => it.id)); cost[start] = 0;
      for (let c = 0; c < queue.length; c++) for (const k of queue[c] ?? []) if (cost[k] === c) for (const n of [k - 1, k + 1, k - W, k + W]) if (n >= 0 && n < N && (!solid[n] || who[n])) { const d = c + (solid[n] ? (fixed.has(who[n]) ? 40 : 1) : 0); if (d < cost[n]) { cost[n] = d; from[n] = k; (queue[d] ??= []).push(n); } } // rather over a sofa than through an arch
      over = { cost, from };
    }
    if (over.cost[to] === 1e9) return null;
    let last = 0; for (let k = to; k >= 0; k = over.from[k]) if (who[k]) last = who[k];
    return stage.items.get(last) ?? null;
  };
  const spot = (to) => { // the narrowest place on the way there, and the two things on either side of it
    const k = pinch[to] < 0 ? to : pinch[to], x = ((k % W) + 0.5) * C, z = (Math.floor(k / W) + 0.5) * C, wide = Math.max(0, best[to] * 2 - 0.5) * C;
    let near = null; for (let a = 0; a < 32; a++) { const u = Math.cos((a * PI) / 16), v = Math.sin((a * PI) / 16); let d = 0; while (d < 0.8 && !solid[cell(x + u * d, z + v * d)]) d += 0.02; if (!near || d < near.d) near = { d, u, v }; }
    let far = 0; while (far < 0.8 && !solid[cell(x - near.u * far, z - near.v * far)]) far += 0.02;
    return { wide, at: [x, z], a: [x + near.u * near.d, z + near.v * near.d], b: [x - near.u * far, z - near.v * far] };
  };
  const rooms = ZONES.filter(([z]) => z !== 'shelter' && z !== 'foyer').map(([zone]) => {
    let to = -1; for (const { r, zone: z } of areas) if (z === zone) for (let j = Math.ceil(r[1] / C); j < r[3] / C; j++) for (let i = Math.ceil(r[0] / C); i < r[2] / C; i++) { const k = j * W + i; if (free[k] > (to < 0 ? 0 : free[to]) || (to >= 0 && free[k] === free[to] && best[k] > best[to])) to = k; }
    return to < 0 || free[to] < 4 ? { zone, full: true, wide: 0 } : best[to] ? { zone, ...spot(to) } : { zone, wide: 0, by: inWay(to) };
  });
  // and can you get to the bed, the sofa, the desk? The best spot along the sides you would come from.
  const things = [...stage.items.values()].filter((it) => it.piece.at === 'floor' && !it.piece.deck && (it.piece.cat === 'beds' ? !/bedside|table/i.test(it.piece.name) : it.piece.cat === 'seats' ? !LOOSE.test(it.piece.name) && it.piece.hi[0] - it.piece.lo[0] > 1.2 : /\bdesk|wardrobe|toilet|vanity/i.test(it.piece.name) && !/clock|lamp$/i.test(it.piece.name))).map((it) => {
    const { lo, hi } = it.piece, w = it.w ?? 1, bed = it.piece.cat === 'beds', pts = []; let to = -1; // a desk has its chair in front, so look further out
    for (const e of /desk|vanity table|dressing/i.test(it.piece.name) ? [0.2, 0.4, 0.6, 0.75, 0.9] : [0.12, 0.2, 0.28, 0.36]) { for (let u = lo[0] * w + 0.1; u <= hi[0] * w - 0.1; u += 0.1) pts.push([u, hi[2] + e]); if (bed || !/wardrobe/i.test(it.piece.name)) for (let v = bed ? lo[2] + 0.6 : (lo[2] + hi[2]) / 2; v <= hi[2]; v += 0.1) pts.push([lo[0] * w - e, v], [hi[0] * w + e, v]); }
    for (const [u, v] of pts) { const k = cell(...world(it, u, v)); if (best[k] > (to < 0 ? 0 : best[to])) to = k; }
    return to < 0 ? { it, wide: 0 } : { it, ...spot(to) };
  });
  return { rooms, things };
}
function runChecks() {
  const out = [], items = [...stage.items.values()], say = (level, text, it, way) => out.push({ level, text, it, way });
  for (const it of items) { const c = clash(it); if (c === 'a wall') say(2, `${it.piece.name} runs into a wall.`, it); else if (c && !out.some((o) => o.pair?.includes(it.id))) say(2, `${it.piece.name} overlaps the ${c}.`, it); }
  // doors need their swing
  for (const d of stage.flat.doors) {
    const P = sweepOf(d), hit = items.find((it) => it.piece.at === 'floor' && !it.piece.deck && solids(it, -0.03).some((q) => q.y0 < 2 && q.y1 > 0.05 && overlap(P, q.P))), name = (DOORS.find((x) => x[0] === d.id)?.[1] ?? 'new').toLowerCase().replace(/ door$/, '');
    if (hit) say(2, `The ${name} door cannot open fully: ${hit.piece.name.toLowerCase()} is in its way.`, hit);
  }
  // can you walk from the front door to every room, and how wide is the way?
  const { rooms, things } = ways(), groups = [], the = (z) => (/^bed\d/.test(z) ? zoneName[z].toLowerCase() : `the ${zoneName[z].toLowerCase()}`), list = (g) => { const n = g.map((r) => the(r.zone)); return n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : n[0]; };
  for (const w of rooms.filter((r) => r.wide < 0.57)) { // rooms behind the same narrow spot, or the same piece, are one remark
    const g = !w.full && groups.find(([o]) => !o.full && (w.at && o.at ? Math.hypot(o.at[0] - w.at[0], o.at[1] - w.at[1]) < 0.3 : !w.at && !o.at && w.by === o.by)); if (g) g.push(w); else groups.push([w]);
  }
  for (const g of groups) {
    const [w] = g;
    if (w.full) say(2, `${zoneName[w.zone]} is too full to walk into.`); else if (w.by) say(2, `${w.by.piece.name} blocks the way to ${list(g)}.`, w.by); else if (!w.at) say(2, `There is no way into ${list(g)}.`); else if (w.wide < 0.4) say(2, `The way to ${list(g)} narrows to about ${cm(w.wide)}. Nobody gets through that.`, null, w); else say(1, `The way to ${list(g)} narrows to about ${cm(w.wide)}. You want 60 cm or more.`, null, w);
  }
  const shut = new Set(rooms.filter((r) => r.wide < 0.4).map((r) => r.zone));
  for (const w of things) if (w.wide < 0.27 && !shut.has(zoneAt(...world(w.it, 0, (w.it.piece.lo[2] + w.it.piece.hi[2]) / 2)))) say(1, `You cannot get to the ${w.it.piece.name.toLowerCase()} without moving something${w.wide > 0.1 ? `: the gap is about ${cm(w.wide)}` : ''}.`, w.at ? null : w.it, w.at ? w : null);
  // room to use things: cupboards to open, a kitchen to stand in
  for (const it of items.filter((i) => i.piece.at === 'floor' && backed(i.piece))) {
    const n = it.piece.name, need = /washer|dryer/i.test(n) ? 0.6 : it.piece.cat === 'kitchen' ? 0.75 : /wardrobe/i.test(n) ? 0.6 : it.piece.cat === 'storage' && it.piece.hi[1] < 1.1 ? 0.45 : /toilet|vanity/i.test(n) ? 0.45 : 0; if (!need) continue;
    const g = before(it); if (g < need) say(1, `Only ${cm(g)} in front of the ${n.toLowerCase()}. It wants about ${cm(need)}.`, it);
  }
  for (const it of items.filter((i) => i.piece.id === 'tv' || /TV on the wall|Big screen/.test(i.piece.name))) { const s = items.filter((o) => ['sofa3', 'sofa2', 'sofaL', 'sofaC'].includes(o.i) || /sofa/i.test(o.piece.name)).map((o) => { const [u, v] = local(it, o.x, o.z); return Math.abs(u) < 1.6 && v > 0.5 ? v : null; }).filter(Boolean).sort((a, b) => a - b)[0]; if (s) say(s < 1.9 ? 1 : 0, `The sofa is ${s.toFixed(1)} m from the TV. For a 65-inch screen, 2 to 3 m is best.`, it); }
  const wins = stage.flat.windows.filter((w) => w.h > 1 && !w.inner); // daylight, not glass between two rooms
  for (const w of wins) { const hit = items.find((it) => it.piece.at === 'floor' && it.piece.hi[1] > w.sill + 0.5 && !['fig', 'fig2', 'lampFloor', 'lampArc'].includes(it.i) && Math.abs((w.n[0] ? it.x : it.z) - (w.n[0] ? w.inside[0] : w.inside[1])) < 0.9 && Math.abs((w.n[0] ? it.z : it.x) - (w.n[0] ? w.inside[1] : w.inside[0])) < w.w / 2 - 0.15); if (hit) say(1, `${hit.piece.name} stands in front of a window and blocks its light.`, hit); }
  const ship = items.find((i) => i.piece.cat === 'titanic' && i.i !== 'wheel');
  if (ship) { const sunny = wins.some((w) => Math.hypot(w.inside[0] - ship.x, w.inside[1] - ship.z) < 1.4); if (sunny) say(1, 'The Titanic is close to a window. Sunlight fades LEGO, so give it a wall deeper in the room.', ship); }
  const down = stage.flat.may.filter((w) => w.out && w.kind === 'part').length + Object.keys(S.cuts).filter((k) => stage.flat.may.some((w) => w.id === k && w.kind === 'part' && !w.out)).length, up = S.adds.filter((a) => a.kind !== 'glass').length;
  if (down) say(0, `${down === 1 ? 'One partition comes' : `${down} partitions come`} down, wholly or in part. HDB has to approve that first, and a contractor on its list has to do it.`);
  if (Object.keys(S.cuts).length) say(0, 'If a wall with an opening turns out to be drywall, HDB wants whole panels taken out, joint to joint.');
  if (S.sealed.length) say(0, 'Closing up a doorway is a new wall as well: 63 mm hollow block, and the way out has to stay direct.');
  if (up) say(0, `${up === 1 ? 'Your false wall' : `Your ${up} false walls`} can be 63 mm hollow block, which HDB allows upstairs without a permit if the way out stays direct.`);
  return { list: out.sort((a, b) => b.level - a.level), n: items.length, ship };
}
function drawCheck(el) {
  const { list, n, ship } = runChecks(), bad = list.filter((x) => x.level === 2).length, warn = list.filter((x) => x.level === 1).length;
  el.innerHTML = `<h3>${!n ? 'Nothing to check yet' : bad ? `${bad} thing${bad > 1 ? 's' : ''} to fix` : warn ? 'It fits, with a few tight spots' : 'Everything fits'}</h3>
    <p class="soft">${!n ? 'Add some furniture and come back. I look for overlaps, blocked doors, tight walkways and a clear way to every room.' : `${n} piece${n > 1 ? 's' : ''} checked for overlaps, doors, walkways and light.`}</p>
    <ul class="checks">${list.map((x, i) => `<li class="l${x.level}"><p>${x.text}</p>${x.it || x.way ? `<button class="link" data-n="${i}">Show me</button>` : ''}</li>`).join('')}${n && !ship ? '<li class="l0"><p>There is no Titanic yet. It deserves a wall of its own.</p><button class="link ship">See the Titanic pieces</button></li>' : ''}</ul>
    <p class="fine">Sizes come from HDB’s published plan, so measure on site before you buy anything.</p>`;
  for (const b of $$('[data-n]', el)) b.onclick = () => { const { it, way } = list[+b.dataset.n]; if (view === 'walk' || way) setView(way ? 'plan' : 'doll'); flyTo({ ...cam, x: it?.x ?? way.at[0], z: it?.z ?? way.at[1], r: 8, ...(way ? { th: 0, ph: 0 } : {}) }); if (it) select(it); else { gapLines = [{ a: way.a, b: way.b, d: way.wide }]; hint = true; drawGaps(); } };
  $('.ship', el)?.addEventListener('click', () => { cat = 'titanic'; find = ''; if (slim.matches) openTab('add'); else { $('.b-left').dataset.v = ''; panel(); } });
}

// ------------------------------------------------------------- flats, sharing, pictures
const cards = () => `<div class="starts">${[...STARTS.map((s) => [s.id, s.name, s.line]), ...DESIGNS.map((d) => [d.key, d.name, d.line])].map(([id, name, line]) => `<button data-start="${id}"><img src="img/p/start-${id}.webp?v=${facts.v}" width="480" height="336" alt=""><b>${name}</b><span>${line}</span></button>`).join('')}</div>`;
function flats() {
  const dlg = $('.b-dlg'), b = book();
  dlg.innerHTML = `<div class="b-dh"><h2>Your flats</h2><button class="b-x" aria-label="Close">${icon('close')}</button></div>
    <label class="field"><span>Name of this flat</span><input value="${esc(S.name)}" maxlength="40"></label>
    <h3>Start something new</h3>${cards()}
    ${b.list.length > 1 ? `<h3>Saved on this device</h3><ul class="saved">${b.list.map((f) => `<li><button class="open" data-id="${f.id}" ${f.id === S.fid ? 'aria-current="true"' : ''}><b>${esc(f.name)}</b><span>${f.n} piece${f.n === 1 ? '' : 's'}, ${new Date(f.at).toLocaleDateString('en-SG', { day: 'numeric', month: 'short' })}</span></button>${f.id === S.fid ? '' : `<button class="b-x" data-del="${f.id}" aria-label="Delete ${esc(f.name)}">${icon('bin')}</button>`}</li>`).join('')}</ul>` : ''}`;
  $('.b-x', dlg).onclick = () => dlg.close();
  const name = $('input', dlg); name.oninput = () => { S.name = name.value.trim() || 'My flat'; $('.b-name span').textContent = S.name; }; name.onchange = () => save(true);
  for (const x of $$('[data-start]', dlg)) x.onclick = () => { dlg.close(); load(begin(x.dataset.start)); };
  for (const x of $$('.open', dlg)) x.onclick = () => { const f = b.list.find((q) => q.id === x.dataset.id); dlg.close(); if (f.id !== S.fid) { save(true); load(openFlat(JSON.parse(f.data), f.id)); } };
  for (const x of $$('[data-del]', dlg)) x.onclick = () => { if (x.dataset.sure) { const q = book(); q.list = q.list.filter((f) => f.id !== x.dataset.del); store.set('flats', q); dlg.close(); flats(); } else { x.dataset.sure = 1; x.classList.add('sure'); x.innerHTML = 'Delete?'; } };
  dlg.showModal(); dlg.focus();
}
// Shows that something is on its way, and says so if it never comes.
async function load(job) {
  const bar = $('.b-load'); bar.classList.add('on'); bar.style.setProperty('--p', 0.35);
  try { await job; } catch (e) { console.error(e); toast(e.message || 'That did not load. Check your connection.'); }
  bar.style.setProperty('--p', 1); setTimeout(() => { bar.classList.remove('on'); bar.style.setProperty('--p', 0); }, 500);
}
// id: one of STARTS, or a design's key
async function begin(id) {
  if (S?.fid) save(true);
  toast('');
  const names = book().list.map((f) => f.name), fresh = (n) => { let k = 1, q = n; while (names.includes(q)) q = `${n} ${++k}`; return q; };
  if (KEYS.includes(id)) {
    await need([id]);
    await openFlat({ ...presetFlat(id), name: fresh(about(id).name) });
    src = id; $('.b-left').dataset.v = ''; panel();
    home(); if (view !== 'doll') setView('doll');
    toast(`${about(id).name}, ready to change. ${touch ? 'Tap' : 'Click'} anything to move it, recolour it or take it out.`, 6000);
    return;
  }
  const s = STARTS.find((x) => x.id === id) ?? STARTS[0];
  await openFlat({ ...blank(), ...s.flat, name: fresh('My flat') });
  home(); if (view !== 'doll') setView('doll');
  if (!s.flat.items?.length) { toast(sheet.matches ? 'Your empty flat. Tap Add to bring in the first piece.' : 'Your empty flat. Drag a piece in from the left.', 6000); }
}
async function share() {
  const { fid, ...data } = JSON.parse(snapshot()); void fid;
  for (const i of data.items) delete i.id;
  const url = `${location.origin}${location.pathname}#build=${await pack(JSON.stringify(data))}`, dlg = $('.b-dlg');
  dlg.innerHTML = `<div class="b-dh"><h2>Share ${esc(S.name)}</h2><button class="b-x" aria-label="Close">${icon('close')}</button></div><p>The whole flat is inside this link. Whoever opens it gets their own copy to change, and yours stays as it is.</p><label class="field"><span>Link</span><input readonly value="${url}"></label><div class="btns"><button class="btn copy">Copy link</button>${navigator.share ? '<button class="btn plain send">Send</button>' : ''}</div>`;
  $('.b-x', dlg).onclick = () => dlg.close();
  const f = $('input', dlg); f.onfocus = () => f.select();
  $('.copy', dlg).onclick = async (e) => { try { await navigator.clipboard.writeText(url); } catch { f.focus(); document.execCommand('copy'); } e.target.textContent = 'Copied'; };
  $('.send', dlg)?.addEventListener('click', () => navigator.share({ title: `${S.name} · Our Home`, url }).catch(() => {}));
  dlg.showModal(); dlg.focus();
}
let busy = false;
async function photo() {
  if (busy) return;
  const keep = sel; if (sel) select(null, true);
  toast('Taking the picture. Hold still.', 0);
  const c = $('canvas'), w = c.clientWidth, h = c.clientHeight, out = await develop(w, h, Math.min(3, 2600 / w));
  if (keep) select(keep, true);
  toast('');
  const blob = await new Promise((ok) => out.toBlob(ok, 'image/jpeg', 0.92)), dlg = $('.b-dlg'), url = URL.createObjectURL(blob), name = `${S.name}, ${clock(S.t)}.jpg`.replace(/:/g, '.');
  dlg.innerHTML = `<div class="b-dh"><h2>Your picture</h2><button class="b-x" aria-label="Close">${icon('close')}</button></div><img class="shot" src="${url}" alt="The flat as you see it now"><div class="btns"><button class="btn">Save picture</button></div>`;
  $('.b-x', dlg).onclick = () => dlg.close(); $('.btn', dlg).onclick = () => { give(blob, name); dlg.close(); };
  dlg.showModal(); dlg.focus();
}

// ------------------------------------------------------------- looking around
function setView(v) {
  if (v === view) { if (v !== 'walk') flyTo({ x: 6.6, z: 4.75, th: cam.th + turn(cam.th, v === 'plan' ? 0 : 0.42), ph: 0.72, r: fitR() }); homed = v !== 'walk' || homed; return; } // pressed again: the whole flat
  const was = view; view = v; path = null;
  for (const b of $$('[data-v]')) b.setAttribute('aria-pressed', b.dataset.v === v);
  if (v === 'walk') {
    renav();
    let [x, z] = [cam.x, cam.z]; if (!zoneAt(x, z)) [x, z] = centre(room);
    const p = nav.near(x, z, 3) ?? centre('living'); eye.x = p[0]; eye.z = p[1];
    // face the way with the most room
    let best = 0; for (let a = 0; a < 16; a++) { const yaw = (a / 16) * 2 * PI; let d = 0; while (d < 6 && nav.free(...nav.cell(eye.x - Math.sin(yaw) * d, eye.z - Math.cos(yaw) * d))) d += 0.1; if (d > best) { best = d; eye.yaw = yaw; } }
    eye.pitch = -0.08;
    if (!store.get('strolled')) { toast(touch ? 'Drag to look around. Tap the floor to walk there.' : 'Drag to look around. Click the floor to walk, or use W A S D.', 6000); store.set('strolled', 1); }
  } else if (was === 'walk') { homed = false; cam.x = eye.x; cam.z = eye.z; cam.r = 9; if (v === 'doll') { cam.ph = 0.72; } }
  if (v === 'plan') { cam.th = 0; }
  stage.mode = v === 'walk' ? 'walk' : v;
  $('.w-stick').hidden = !(touch && v === 'walk');
  fly = { t: 0, from: stage.camera.position.clone(), q: stage.camera.quaternion.clone(), fov: stage.camera.fov }; if (calm.matches) fly.t = 1;
  host.classList.toggle('walking', v === 'walk');
  stage.light.wake(); stage.version++; if (sel) mark();
}
let homed = true; // the whole flat is in view and stays so when a panel opens
function home() { Object.assign(cam, { x: 6.6, z: 4.75, th: 0.42, ph: 0.72 }); cam.r = fitR(); homed = true; }
const fitR = () => { const c = $('canvas'), a = c.clientWidth / Math.max(1, c.clientHeight); return clamp(Math.max(24.9 / a, 19.5), 12, 58); }; // the whole flat, whichever side is the tight one
function look(z) { if (view === 'walk') { const p = nav.near(...centre(z), 2); if (p) { const pts = nav.route(eye.x, eye.z, ...p); if (pts) path = { pts, i: 1 }; else { [eye.x, eye.z] = p; } } return; } const [x, y] = centre(z); flyTo({ ...cam, x, z: y, r: z === 'living' ? 12 : 8.5 }); }
function flyTo(to) { homed = false; if (calm.matches) { Object.assign(cam, to); return; } const from = { ...cam }; fly = { t: 0, cam: [from, to] }; }

const Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), T = new THREE.Vector3(), M4 = new THREE.Matrix4(), UPY = new THREE.Vector3(0, 1, 0);
function aim(dt) {
  if (fly?.cam) { fly.t = Math.min(1, fly.t + dt / 0.7); const k = ease(fly.t), [a, b] = fly.cam; for (const q of ['x', 'z', 'r', 'ph']) cam[q] = mix(a[q], b[q], k); cam.th = a.th + turn(a.th, b.th) * k; if (fly.t === 1) fly = null; stage.version++; }
  let fov;
  if (view === 'walk') { P.set(eye.x, (eye.up = mix(eye.up ?? 0, ground(eye.x, eye.z), 1 - Math.exp(-dt * 9))) + eye.y, eye.z); Q.setFromEuler(E.set(eye.pitch, eye.yaw, 0)); fov = stage.camera.aspect > 1.2 ? 56 : stage.camera.aspect > 0.8 ? 64 : 76; } else {
    const plan = view === 'plan'; fov = plan ? 14 : 36;
    const r = cam.r * (plan ? Math.tan((18 * PI) / 180) / Math.tan((7 * PI) / 180) : 1), ph = plan ? 0.0001 : cam.ph;
    T.set(cam.x, plan ? 0 : 0.7, cam.z); P.set(Math.sin(cam.th) * Math.sin(ph), Math.cos(ph), Math.cos(cam.th) * Math.sin(ph)).multiplyScalar(r).add(T);
    Q.setFromRotationMatrix(M4.lookAt(P, T, plan ? new THREE.Vector3(0, 0, -1) : UPY));
  }
  const c = stage.camera, was = c.position.x + c.position.y * 3 + c.position.z * 7 + c.quaternion.x + c.quaternion.y * 3 + c.fov;
  if (fly && !fly.cam) { fly.t = Math.min(1, fly.t + dt / 0.9); const k = ease(fly.t); c.position.lerpVectors(fly.from, P, k); c.quaternion.slerpQuaternions(fly.q, Q, k); c.fov = mix(fly.fov, fov, k); if (fly.t === 1) fly = null; } else { c.position.copy(P); c.quaternion.copy(Q); c.fov = fov; }
  c.near = view === 'walk' ? 0.05 : 0.5; c.updateProjectionMatrix(); c.updateMatrixWorld();
  if (Math.abs(was - (c.position.x + c.position.y * 3 + c.position.z * 7 + c.quaternion.x + c.quaternion.y * 3 + c.fov)) > 1e-5) { stage.version++; stage.layers(); if (sel) { stage.mark(sel, !!sel.bad); drawGaps(); } }
}
// The part of the flat the eye adjusts to.
function box() {
  if (view !== 'walk') { const k = cam.r < 11 ? 2.4 : 20; return [clamp(cam.x - k, 0.1, 13), clamp(cam.z - k, 0.1, 9), clamp(cam.x + k, 0.3, 13.2), clamp(cam.z + k, 0.3, 9.2)]; }
  const f = areas.find(({ r }) => eye.x > r[0] && eye.x < r[2] && eye.z > r[1] && eye.z < r[3])?.r; return f ?? [eye.x - 1.5, eye.z - 1.5, eye.x + 1.5, eye.z + 1.5];
}

const MOVE = { KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], KeyD: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }, SPIN = { ArrowLeft: 1, ArrowRight: -1, KeyQ: 1, KeyE: -1 };
function stroll(dt) {
  if (view !== 'walk' || fly) return;
  const spin = [...keys].reduce((s, k) => s + (SPIN[k] ?? 0), 0); eye.yaw += spin * dt * 1.7;
  let mx = 0, mz = 0; for (const k of keys) if (MOVE[k]) { mx += MOVE[k][0]; mz += MOVE[k][1]; }
  if (stick) { mx = stick[0]; mz = -stick[1]; }
  if (mx || mz) { const l = Math.max(1, Math.hypot(mx, mz)), v = ((keys.has('ShiftLeft') ? 3.2 : 1.9) * dt) / l, s = Math.sin(eye.yaw), c = Math.cos(eye.yaw); eye.x += (c * mx - s * mz) * v; eye.z += (-s * mx - c * mz) * v; nav.collide(eye); path = null; } else if (path) {
    let go = 1.9 * dt; while (go > 0 && path) { const [x, z] = path.pts[path.i], d = Math.hypot(x - eye.x, z - eye.z); if (d <= go) { eye.x = x; eye.z = z; go -= d; if (++path.i >= path.pts.length) path = null; } else { eye.x += ((x - eye.x) / d) * go; eye.z += ((z - eye.z) / d) * go; go = 0; if (d > 0.5 && !path.looked) eye.yaw += turn(eye.yaw, Math.atan2(-(x - eye.x), -(z - eye.z))) * (1 - Math.exp(-dt * 3)); } }
  }
}

// ------------------------------------------------------------- hands
function controls() {
  const c = $('canvas'), on = new Map(); let down = null, pinch = null;
  const pan = (dx, dy) => { homed = false; const k = (cam.r * 2 * Math.tan((18 * PI) / 180)) / c.clientHeight, s = Math.sin(cam.th), q = Math.cos(cam.th), f = view === 'plan' ? 1 : 1 / Math.max(0.45, Math.cos(cam.ph)); cam.x = clamp(cam.x - (dx * q + dy * f * s) * k, -1, 14.5); cam.z = clamp(cam.z - (-dx * s + dy * f * q) * k, -1, 10.5); };
  const zoom = (k, x, y) => { const b = c.getBoundingClientRect(), r0 = cam.r; homed = false; cam.r = clamp(cam.r * k, 3, 60); if (cam.r !== r0 && x !== undefined) { const f = 1 - cam.r / r0; pan(-(x - b.left - b.width / 2) * f * (r0 / cam.r), -(y - b.top - b.height / 2) * f * (r0 / cam.r)); } };
  const grab = (it, e, hit) => {
    const p = stage.ray(e.clientX, e.clientY), at = p.origin.clone().addScaledVector(p.direction, hit.t), d = { it, y: at.y, dx: it.x - at.x, dz: it.z - at.z, was: stage.ball(it), from: plainItem(it), kids: kidsOf(it), free: e.altKey };
    if (it.piece.at === 'wall') { const s = stage.surface(p, ['wall']); if (s) { const { q } = s, L = Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]), tx = (q.b[0] - q.a[0]) / L, tz = (q.b[1] - q.a[1]) / L; d.wall = q.wall + q.side; d.du = (s.p[0] - it.x) * tx + (s.p[2] - it.z) * tz; d.dy = s.p[1] - it.y - (it.piece.lo[1] + it.piece.hi[1]) / 2; } }
    if (it.piece.at === 'top') { d.y = undefined; const h = [...stage.items.values()].find((o) => o.piece.top && kidsOf(o).some((k) => k.it === it)); d.on = h ?? null; const t = (it.y - p.origin.y) / p.direction.y; d.dx = it.x - p.origin.x - p.direction.x * t; d.dz = it.z - p.origin.z - p.direction.z * t; }
    if (it.piece.at === 'ceiling') { d.y = Math.min(at.y, H); }
    return d;
  };
  c.onpointerdown = (e) => {
    if (!S || busy) return;
    c.setPointerCapture(e.pointerId); c.focus({ preventScroll: true });
    on.set(e.pointerId, [e.clientX, e.clientY]); fly = fly?.cam ? null : fly;
    if (on.size === 2) { if (drag) cancel(); if (shift) endShift(true); if (drawing?.p) { drawing.p = drawing.w = null; showWall(); } const [a, b] = [...on.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; down = null; return; }
    if (on.size > 2) return;
    if (tab === 'walls' && (drawing || host.classList.contains('open')) && !sel) {
      const w = !drawing && stage.wallAt(stage.ray(e.clientX, e.clientY)), id = w && ownerOf(w.id);
      if (drawing && e.button === 0) { drawTo(e.clientX, e.clientY); down = { walls: true, draw: true }; return; }
      if (id && id === wall && mineToo(id) && view !== 'walk') { const from = floorAt(e.clientX, e.clientY); if (from) { shift = startShift(id, { from }); down = { walls: true, x: e.clientX, y: e.clientY }; return; } }
      down = { x: e.clientX, y: e.clientY, t: performance.now(), hit: null, button: e.button, mouse: e.pointerType !== 'touch', wall: id }; return;
    }
    const hit = stage.pick(stage.ray(e.clientX, e.clientY));
    down = { x: e.clientX, y: e.clientY, t: performance.now(), hit, button: e.button, mouse: e.pointerType !== 'touch' };
  };
  c.onpointermove = (e) => {
    const was = on.get(e.pointerId);
    if (!was) { if (tab === 'walls' && !sel && S) { if (e.pointerType === 'mouse') c.style.cursor = drawing ? 'crosshair' : stage.wallAt(stage.ray(e.clientX, e.clientY)) ? 'pointer' : ''; return; } if (e.pointerType === 'mouse' && S) c.style.cursor = stage.pick(stage.ray(e.clientX, e.clientY)) ? 'move' : ''; return; }
    const dx = e.clientX - was[0], dy = e.clientY - was[1]; on.set(e.pointerId, [e.clientX, e.clientY]);
    if (on.size === 2 && pinch && view !== 'walk') { const [a, b] = [...on.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; zoom(pinch.d / d, x, y); pan(x - pinch.x, y - pinch.y); pinch = { d, x, y }; return; }
    if (!down) return;
    if (down.walls) { if (down.draw) drawTo(e.clientX, e.clientY); else if (shift && (shift.moved || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5)) moveWall(e.clientX, e.clientY); return; }
    if (!down.moved) {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < (down.mouse ? 4 : 9)) return;
      down.moved = true;
      // a mouse can pick anything up at once; a finger moves only what is already chosen, so it can turn the view safely
      if (down.hit && !down.button && (down.mouse || down.hit.it === sel)) { select(down.hit.it, sheet.matches && down.hit.it === sel); drag = grab(down.hit.it, { ...e, clientX: down.x, clientY: down.y, altKey: e.altKey }, down.hit); c.style.cursor = 'grabbing'; }
    }
    if (drag) { drag.free = e.altKey; follow(drag.it, e.clientX, e.clientY, drag); badLine(); return; }
    if (view === 'walk') { const k = (stage.camera.fov * PI) / 180 / c.clientHeight; eye.yaw += dx * k; eye.pitch = clamp(eye.pitch + dy * k, -1.2, 1.1); if (path) path.looked = true; } else if (view === 'plan' || down.button === 2 || down.button === 1 || e.shiftKey) pan(dx, dy); else { cam.th -= dx * 0.0062; cam.ph = clamp(cam.ph - dy * 0.005, 0.12, 1.32); }
  };
  const up = (e) => {
    if (!on.delete(e.pointerId)) return;
    if (on.size < 2) pinch = null;
    const d = down; if (!d) return; if (!on.size) down = null;
    c.style.cursor = '';
    if (d.walls) { if (d.draw) { if (drawing?.p) drawEnd(); } else endShift(); return; }
    if (drag) { const q = drag; drag = null; rest(q.it, q.was, q.kids); mark(); badLine(); commit('move'); if (q.it.bad) toast(q.it.bad === 'a wall' ? 'That runs into a wall.' : `That overlaps the ${q.it.bad}.`); return; }
    if (d.moved || e.type === 'pointercancel' || performance.now() - d.t > 600) return;
    if (d.wall !== undefined) { if (d.wall !== wall) pickWall(d.wall); return; }
    tap(e, d.hit);
  };
  for (const [i, g] of $$('.b-grip').entries()) {
    g.onpointerdown = (e) => { g.setPointerCapture(e.pointerId); const a = mineToo(wall), k = level(a) ? 0 : 1, p = floorAt(e.clientX, e.clientY); shift = startShift(wall, { end: i, off: p ? p[k] - a['xz'[k] + i] : 0 }); e.stopPropagation(); }; // off: the handle need not sit exactly on the end
    g.onpointermove = (e) => { if (shift?.end === i) moveWall(e.clientX, e.clientY); };
    g.onpointerup = g.onpointercancel = () => endShift();
  }
  c.onpointerup = up; c.onpointercancel = up;
  c.oncontextmenu = (e) => e.preventDefault();
  c.onwheel = (e) => { e.preventDefault(); if (!S) return; if (drag) { rotate(-Math.sign(e.deltaY), PI / 12); return; } if (view === 'walk') { const s = -Math.sign(e.deltaY) * 0.35, p = nav.near(eye.x - Math.sin(eye.yaw) * s, eye.z - Math.cos(eye.yaw) * s, 0.25); if (p) [eye.x, eye.z] = p; } else zoom(Math.exp(clamp(e.deltaY, -240, 240) * 0.0012), e.clientX, e.clientY); };
  // thumb stick
  const s = $('.w-stick'), knob = s.firstElementChild, mv = (e) => { const b = s.getBoundingClientRect(), R = b.width / 2; let x = (e.clientX - b.left - R) / R, y = (e.clientY - b.top - R) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick = [x, y]; knob.style.transform = `translate(${x * R * 0.55}px, ${y * R * 0.55}px)`; };
  s.onpointerdown = (e) => { s.setPointerCapture(e.pointerId); mv(e); }; s.onpointermove = (e) => { if (stick) mv(e); }; s.onpointerup = s.onpointercancel = () => { stick = null; knob.style.transform = ''; };
}
function cancel() { if (!drag) return; const q = drag; drag = null; if (q.from) { Object.assign(q.it, q.from); stage.place(q.it); for (const k of q.kids) { const [x, z] = world(q.it, k.u, k.v); Object.assign(k.it, { x, z, y: q.it.y + k.y, r: q.it.r + k.r }); stage.place(k.it); } rest(q.it, null, q.kids); } mark(); }

function tap(e, hit) {
  const ray = stage.ray(e.clientX, e.clientY), s = stage.surface(ray);
  if (hit && (!s || hit.t < s.t + 0.05)) { if (hit.it === sel) return; select(hit.it); return; }
  // a door opens and closes
  const door = stage.flat.doors.map((d) => { const mid = [(d.r[0] + d.r[2]) / 2, (d.r[1] + d.r[3]) / 2], t = ((1 - ray.origin.y) / ray.direction.y), x = ray.origin.x + ray.direction.x * t, z = ray.origin.z + ray.direction.z * t; return { d, q: Math.hypot(x - mid[0], z - mid[1]) }; }).sort((a, b) => a.q - b.q)[0];
  if (door && door.q < 0.55 && !sel && view !== 'walk') { toggleDoor(door.d.id); return; }
  if (sel) { select(null); return; }
  if (view === 'walk') { const p = nav.aim(ray.origin, ray.direction); if (p) { const pts = nav.route(eye.x, eye.z, ...p); if (pts?.length > 1) path = { pts, i: 1 }; } return; }
  if (s) {
    room = s.q.zone === 'trim' ? room : s.q.zone;
    if (tab === 'rooms' && host.classList.contains('open')) { face = s.q.kind === 'wall' ? { wall: s.q.wall, side: s.q.side, zone: s.q.zone } : null; panel(); }
  }
}
function toggleDoor(id) {
  const always = id === 'dMain' || id === 'dSh', key = always ? '!' + id : id; // those two start closed
  S.shut = S.shut.includes(key) ? S.shut.filter((x) => x !== key) : [...S.shut, key];
  stage.setShell(S); renav(); commit('door');
}

function onKey(e) {
  if (!running || !S || $('.b-dlg').open || e.target.closest('input, select, textarea')) return;
  const ctrl = e.ctrlKey || e.metaKey, k = e.code;
  if (ctrl && k === 'KeyZ') { e.preventDefault(); undo(e.shiftKey ? 1 : -1); } else if (ctrl && k === 'KeyY') { e.preventDefault(); undo(1); } else if (ctrl && k === 'KeyD') { e.preventDefault(); duplicate(); } else if (ctrl || e.altKey) return;
  else if (k === 'Escape') { if (drawing) { drawing = null; if (sheet.matches) host.classList.add('open'); panel(); fit(); } else if (shift) endShift(true); else if (tab === 'walls' && !sel && wall) pickWall(null); else if (drag) cancel(); else if (sel) select(null); } else if (sel && k === 'KeyR') rotate(e.shiftKey ? 1 : -1); else if (sel && (k === 'Delete' || k === 'Backspace')) { e.preventDefault(); remove(); } else if (tab === 'walls' && wall && mineToo(wall) && k === 'Delete') { const id = wall; wall = null; undoWall(id); } else if (k === 'Digit1') setView('doll'); else if (k === 'Digit2') setView('plan'); else if (k === 'Digit3') setView('walk');
  else if (!sel && tab === 'walls' && wall && mineToo(wall) && k.startsWith('Arrow') && view !== 'walk') {
    e.preventDefault(); const st = e.shiftKey ? 0.01 : 0.05, a = view === 'plan' ? 0 : Math.round(cam.th / (PI / 2)) * (PI / 2), [u, v] = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[k];
    nudgeWall((u * Math.cos(a) + v * Math.sin(a)) * st, (-u * Math.sin(a) + v * Math.cos(a)) * st);
  } else if (sel && k.startsWith('Arrow') && view !== 'walk') {
    e.preventDefault();
    const st = e.shiftKey ? 0.01 : 0.05, a = view === 'plan' ? 0 : Math.round(cam.th / (PI / 2)) * (PI / 2), [u, v] = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[k];
    if (sel.piece.at === 'panel') edit((it) => { it.x += Math.cos(it.r) * u * st; it.z -= Math.sin(it.r) * u * st; }); else if (sel.piece.at === 'wall') edit((it) => { it.x += Math.cos(it.r) * u * st; it.z -= Math.sin(it.r) * u * st; it.y = clamp(it.y - v * st, 0, H); }); else if (sel.piece.at !== 'window') edit((it) => { it.x += (u * Math.cos(a) + v * Math.sin(a)) * st; it.z += (-u * Math.sin(a) + v * Math.cos(a)) * st; });
  } else if (view === 'walk' && (MOVE[k] || SPIN[k] || k.startsWith('Shift'))) { keys.add(k); if (k.startsWith('Arrow')) e.preventDefault(); }
}
addEventListener('keydown', onKey);
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
addEventListener('resize', () => { if (running && S) { panel(); fit(); } });
for (const q of [slim, sheet]) q.addEventListener('change', () => { if (running && S) { $('.b-left').dataset.v = ''; openTab(sheet.matches ? null : slim.matches ? 'add' : 'light'); } });

// ------------------------------------------------------------- every frame
function fit() {
  if (!stage) return;
  requestAnimationFrame(() => { const c = $('canvas'); if (c && c.clientWidth && (c.clientWidth !== fit.w || c.clientHeight !== fit.h || fit.r !== ratio)) { fit.w = c.clientWidth; fit.h = c.clientHeight; fit.r = ratio; stage.size(fit.w, fit.h, ratio); if (homed && view !== 'walk') cam.r = fitR(); } });
}
let still = 0, pace = 16;
function tick(t) {
  if (!running) { looping = false; return; }
  requestAnimationFrame(tick);
  if (busy || !S) { last = t; return; }
  const raw = t - last, dt = clamp(raw / 1000, 0.001, 0.05); last = t;
  stroll(dt); hub.tick(dt, clamp(raw / 1000, 0.001, 0.1)); aim(dt);
  pace += (Math.min(raw, 100) - pace) * 0.1; // how long a frame takes on this machine, lately
  const work = stage.small ? 1 : pace < 18.5 ? 3 : pace < 26 ? 2 : 1;
  const drew = stage.draw(dt, box(), work);
  if (drew || drag) { if (sel || hint) drawGaps(); if (tab === 'walls') grips(); still = 0; } else if (++still === 20) { const [x, z] = view === 'walk' ? [eye.x, eye.z] : [cam.x, cam.z]; const v = stage.version; stage.reflect(clamp(x, 0.5, 12.8), clamp(z, 0.6, 8.8)); if (stage.envSig !== stage.envAt) { stage.envSig = stage.envAt; stage.version = v + 1; stage.envAt = stage.envAt.replace(/\d+$/, String(stage.version)); stage.envSig = stage.envAt; } }
  if (raw < 160 && drew) { slow = raw > 34 ? slow + 1 : Math.max(0, slow - 1); if (slow > 40 && ratio > 0.8) { ratio = Math.max(0.8, ratio * 0.84); slow = 0; fit(); } }
}

// ------------------------------------------------------------- coming and going
export function isOpen() { return running; }
// code: a shared flat. from: the id of a design to start from.
export async function open(code, from) {
  running = true;
  if (!stage) {
    draw();
    const bar = $('.b-load'); bar.classList.add('on'); bar.style.setProperty('--p', 0.25);
    try {
      const res = await fetch('models/pieces.json', { cache: 'no-cache' }); if (!res.ok) throw new Error('The catalogue did not load.');
      facts = await res.json(); facts.sets = {}; facts.plans = {};
      if (!self.DecompressionStream) throw new Error('This browser is too old for the builder. Updating it will fix that.');
      const phone = touch && Math.min(screen.width, screen.height) < 700;
      ratio = Math.min(devicePixelRatio, phone ? 1.5 : 1.75);
      stage = new Stage($('canvas'), facts, { small: phone });
      hub = new Home({ stage, state: () => S, eye, view: () => view, relight: () => stage.relamp(), retime: () => { setTime(); if (tab === 'light' || tab === 'smart') showClock(); } });
    } catch (e) { console.error(e); fail(e.message?.includes('context') ? 'This device could not start 3D graphics.' : e.message); return; }
    $('canvas').addEventListener('webglcontextlost', (e) => { e.preventDefault(); fail('The 3D view ran out of memory and stopped. Your flat is saved.'); });
    stage.onfail = (it) => toast(`${it.piece.name} did not arrive. It keeps its place, and I’ll try again when the connection is back.`, 6000);
    bar.style.setProperty('--p', 0.7);
    setTimeout(() => bar.classList.remove('on'), 900); bar.style.setProperty('--p', 1);
  }
  const b = book(), cur = b.list.find((f) => f.id === b.cur);
  if (code) {
    try { await openFlat(JSON.parse(await unpack(code))); history.replaceState(null, '', '#build'); toast('Here is a copy of the shared flat. Change anything you like.', 6000); } catch (e) { console.error(e); if (!S) await (cur ? openFlat(JSON.parse(cur.data), cur.id) : begin('empty')); toast('That link is not complete, so I opened your own flat instead.'); }
  } else if (from) {
    history.replaceState(null, '', '#build');
    // carry on with the copy you already have, if there is one
    const k = DESIGNS.find((d) => d.id === from).key, mine = b.list.find((f) => { try { return JSON.parse(f.data).from === k; } catch { return false; } });
    try { if (mine && mine.id !== S?.fid) { await openFlat(JSON.parse(mine.data), mine.id); toast(`Carrying on with your ${about(k).name}. To start it again, tap its name at the top.`, 6000); } else if (!mine) await begin(k); } catch (e) { console.error(e); toast(e.message); if (!S) await begin('empty'); }
  } else if (!S) { if (cur) await openFlat(JSON.parse(cur.data), cur.id).catch((e) => { console.error(e); toast(e.message); return begin('empty'); }); else { await begin('empty'); welcome(); } }
  openTab(sheet.matches ? null : slim.matches ? 'add' : 'light');
  home();
  fit.w = 0; fit();
  last = performance.now();
  if (!looping) { looping = true; requestAnimationFrame(tick); }
}
export function close() {
  if (!running) return;
  hub?.stopDay();
  if (S) save(true);
  running = false; keys.clear(); $('.b-dlg')?.close?.();
}
function fail(message) { running = false; host.innerHTML = `<div class="wait"><p>${message}</p><div class="btns"><button class="btn" onclick="location.reload()">Try again</button><a class="btn plain" href="#">Back to the designs</a></div></div>`; stage = null; S = null; }

function welcome() {
  const dlg = $('.b-dlg');
  dlg.innerHTML = `<div class="b-dh"><h2>Build your own</h2><button class="b-x" aria-label="Close">${icon('close')}</button></div><p>This is your flat, to scale. Start empty or from one of your designs, then move, paint and furnish it any way you like. It saves itself on this device.</p>
    ${cards()}`;
  $('.b-x', dlg).onclick = () => dlg.close();
  for (const x of $$('[data-start]', dlg)) x.onclick = () => { dlg.close(); if (x.dataset.start !== 'empty') { store.set('flats', { cur: null, list: [] }); S.fid = null; load(begin(x.dataset.start)); } };
  dlg.showModal(); dlg.focus();
}

// a small hook for the automated checks
host.api = {
  state: () => (S ? JSON.parse(snapshot()) : null), info: () => ({ view, sel: sel?.id ?? null, settled: stage?.light.settled, avg: stage?.avg, exposure: stage?.exposure, calls: stage?.renderer.info.render.calls, tris: stage?.renderer.info.render.triangles, ratio, eye: { ...eye }, cam: { ...cam }, bad: sel?.bad ?? null, tab }),
  add: (i, o = {}) => { const it = { ...make(i), ...o }; stage.put(it); renav(); commit(); return it.id; }, load: (s) => openFlat(s), begin: (id) => begin(id), sets: () => Object.keys(facts.sets), scene: (id) => setScene(SCENES.find((s) => s[0] === id)[2]), view: setView, checks: () => runChecks().list.map((x) => [x.level, x.text]), ways: () => ways(), eye: (o) => { Object.assign(eye, o); path = null; stage.version++; }, cam: (o) => { Object.assign(cam, o); homed = false; fly = null; stage.version++; }, at: (id) => { const it = stage.items.get(id); return onScreen(it.x, it.y + (it.piece.lo[1] + it.piece.hi[1]) / 2, it.z); }, time: (t, d) => { S.t = t; if (d) S.day = d; setTime(); }, stage: () => stage, nav: () => nav, hub: () => hub, play: playDay, shoot: async (w, h, k, clear) => { if (view !== 'walk') { Object.assign(cam, { x: 6.75, z: 4.6, th: 0.42, ph: 0.72, r: Math.max(24.4 / (w / h), 18.6) }); } return (await develop(w, h, k, clear)).toDataURL('image/webp', 0.86); },
};
