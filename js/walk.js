// The walkthrough: walk around a design at eye level, or look down on it as a model.
import * as THREE from 'three';
import { DESIGNS } from './designs.js';
import { World, light } from './world.js';
import { Nav, toM, toPx } from './nav.js';
import { icon } from './icons.js';

const EYE = 1.56;
const host = document.getElementById('walk');
const touch = matchMedia('(pointer: coarse)').matches;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const turn = (a, b) => { const d = (b - a) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window */ } } };

let ui = null; // the page's side: day and night, photo addresses
let D = null, data = null, nav = null, world = null, renderer = null, camera = null;
let running = false, dirty = true, loading = null, mode = 'walk';
const pos = { x: 0, z: 0, y: EYE, yaw: 0, pitch: 0 }; // yaw 0 looks along -z
const vel = { yaw: 0, pitch: 0 };
const orbit = { th: 0.45, ph: 0.62, r: 16, tx: 6.8, tz: 4.6 };
let path = null, glide = null, stick = null, room = null, night = 0, nightGoal = 0, seen = 1, ratio = 1, slow = 0, fast = 0, last = 0;
const keys = new Set();
const el = {};

// ------------------------------------------------------------- page furniture
function draw() {
  host.innerHTML = `<canvas tabindex="0" aria-label="3D walkthrough. Arrow keys walk and turn."></canvas>
  <div class="poster"><img alt=""></div>
  <div class="w-top">
    <a class="w-btn w-back" href="#">${icon('left')}<span>Photos</span></a>
    <label class="w-btn w-pick"><select aria-label="Design">${DESIGNS.map((d) => `<option value="${d.id}">${d.name}</option>`).join('')}</select>${icon('down')}</label>
    <div class="w-tools">
      <button class="w-btn w-sq" data-do="night"></button>
      <button class="w-btn w-sq" data-do="model" aria-pressed="false" aria-label="See the whole flat" title="See the whole flat">${icon('model')}</button>
      <button class="w-btn w-sq" data-do="full" aria-label="Full screen" title="Full screen">${icon('full')}</button>
    </div>
  </div>
  <div class="w-load" role="progressbar" aria-label="Loading"><i></i></div>
  <p class="w-hint" aria-live="polite"></p>
  <button class="w-btn w-act" hidden></button>
  <div class="w-tags" hidden></div>
  <div class="w-stick" hidden aria-hidden="true"><i></i></div>
  <nav class="w-rooms" aria-label="Rooms"></nav>`;
  for (const [k, s] of Object.entries({ canvas: 'canvas', poster: '.poster', photo: '.poster img', back: '.w-back', pick: '.w-pick select', load: '.w-load', hint: '.w-hint', act: '.w-act', tags: '.w-tags', stick: '.w-stick', rooms: '.w-rooms', night: '[data-do=night]', model: '[data-do=model]', full: '[data-do=full]' })) el[k] = host.querySelector(s);
  el.full.hidden = !document.fullscreenEnabled;
  el.stick.hidden = !touch;
  host.classList.toggle('touch', touch);
  el.pick.onchange = () => { location.replace(`#walk-${el.pick.value}`); };
  el.night.onclick = () => setNight(!nightGoal);
  el.model.onclick = () => overview(mode === 'walk');
  el.full.onclick = () => (document.fullscreenElement ? document.exitFullscreen() : host.requestFullscreen());
  el.act.onclick = () => useAct();
  el.rooms.onclick = (e) => { const b = e.target.closest('button'); if (b) goRoom(b.dataset.r); };
  el.tags.onclick = (e) => { const b = e.target.closest('button'); if (b) goRoom(b.dataset.r); };
  controls();
}

function nightLabel() {
  el.night.innerHTML = icon(nightGoal ? 'sun' : 'moon');
  el.night.setAttribute('aria-label', nightGoal ? 'Switch to day' : 'Switch to night');
  el.night.title = nightGoal ? 'Day' : 'Night';
}

function hint(text, ms = 6000) {
  el.hint.textContent = text;
  el.hint.classList.toggle('on', !!text);
  clearTimeout(hint.t);
  if (text && ms) hint.t = setTimeout(() => el.hint.classList.remove('on'), ms);
}

function fail(message) {
  host.innerHTML = `<div class="wait"><p>${message}</p><div class="btns"><button class="btn" onclick="location.reload()">Try again</button><a class="btn plain" href="#${D.id}">Back to the photos</a></div></div>`;
  running = false;
  world = renderer = null;
}

// ------------------------------------------------------------- coming and going
export function isOpen() { return running; }

export async function open(design, roomId, page) {
  ui = page;
  const target = design.rooms.find((r) => r.id === roomId);
  if (running && D === design && data) { if (target) goRoom(target.id); return; }
  const fresh = !world, keep = running && data && !target;
  D = design;
  if (fresh) {
    draw();
    try {
      renderer = new THREE.WebGLRenderer({ canvas: el.canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch { fail('This device could not start 3D graphics. The photos and plans still work.'); return; }
    renderer.toneMapping = THREE.CustomToneMapping;
    renderer.setClearColor(0, 0);
    el.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); fail('The 3D view ran out of memory and stopped.'); });
    camera = new THREE.PerspectiveCamera(60, 1, 0.05, 150);
    world = new World(renderer, touch && Math.min(screen.width, screen.height) < 700);
    ratio = Math.min(devicePixelRatio, touch ? 2 : 1.75);
    makeRing();
  }
  running = true;
  el.pick.value = D.id;
  el.back.href = `#${D.id}`;
  el.rooms.innerHTML = D.rooms.map((r) => `<button class="w-chip" data-r="${r.id}">${r.name}</button>`).join('');
  nightGoal = +ui.isNight();
  if (!keep) night = nightGoal;
  nightLabel();
  const at = target ?? D.rooms[0];
  if (!keep) { el.photo.src = ui.photo(D, at.id); el.poster.classList.remove('gone'); }
  el.load.classList.add('on');
  el.load.style.setProperty('--p', 0.02);
  loading?.abort();
  const mine = (loading = new AbortController());
  try {
    data = await world.load(D.key, (f) => { if (mine === loading) el.load.style.setProperty('--p', f); }, mine.signal);
  } catch (err) {
    if (err.name === 'AbortError' || mine !== loading) return;
    console.error(err);
    fail(err.message);
    return;
  }
  if (!running || mine !== loading) return;
  nav = new Nav(data);
  world.scene.add(ring);
  path = glide = null;
  room = null;
  if (mode === 'model') world.overview(true);
  drawTags();
  if (keep) { const p = nav.near(pos.x, pos.z, 2) ?? stand(at); [pos.x, pos.z] = p; } else place(at);
  light.uNight.value = night;
  world.setNight(night);
  resize();
  mark(at.id, true);
  chosen = !keep;
  enterRoom(true);
  dirty = true;
  // compile and upload everything behind the photo, then lift it
  await renderer.compileAsync(world.scene, camera).catch(() => {});
  last = performance.now();
  if (!running || mine !== loading) return;
  if (!looping) { looping = true; requestAnimationFrame(tick); }
  el.load.classList.remove('on');
  setTimeout(() => { el.poster.classList.add('gone'); el.canvas.focus({ preventScroll: true }); }, 60);
  if (!store.get('walked')) hint(touch ? 'Drag to look around. Tap the floor to walk there.' : 'Drag to look around. Click the floor to walk there, or use W A S D.', 9000);
}

export function close() {
  if (!running) return;
  running = false;
  loading?.abort();
  keys.clear();
  if (document.fullscreenElement) document.exitFullscreen();
  if (mode === 'model') { slide(0); mode = 'walk'; el.model.setAttribute('aria-pressed', false); host.classList.remove('over'); el.tags.hidden = true; }
  world?.clear();
  data = null;
}

// Where to stand in a room: the nearest clear floor to its camera, on the same side of the wall.
const stand = (r) => {
  const at = r.stand ?? r.from, [x, z] = toM(...at);
  const f = data.floors.find(({ r: a }) => at[0] >= a[0] && at[0] <= a[2] && at[1] >= a[1] && at[1] <= a[3]);
  const inside = f && ((mx, mz) => { const [px, py] = toPx(mx, mz); return px > f.r[0] && px < f.r[2] && py > f.r[1] && py < f.r[3]; });
  return (inside && nav.near(x, z, 2.5, inside)) ?? nav.near(x, z, 2.5) ?? [x, z];
};
// Straight ahead in most rooms, down at the model by the ship.
const tilt = (r, x, z) => { if (r.id !== 'titanic') return r.tilt ?? -0.06; const [px, pz] = toM(...r.pin); return clamp(Math.atan2(1.12 - EYE, Math.hypot(px - x, pz - z)), -0.62, -0.06); };
const facing = (r, x, z) => { const [tx, tz] = toM(...(r.look ?? r.to)); return Math.atan2(-(tx - x), -(tz - z)); };
function place(r) {
  [pos.x, pos.z] = stand(r);
  pos.yaw = facing(r, pos.x, pos.z);
  pos.pitch = tilt(r, pos.x, pos.z);
  pos.y = floorAt(pos.x, pos.z) + EYE;
}
const floorAt = (x, z) => { let y = 0; for (const p of data.platforms) if (x > p[0] && x < p[2] && z > p[1] && z < p[3]) y = Math.max(y, p[4]); return y; };

// ------------------------------------------------------------- moving
let ring = null;
function makeRing() {
  ring = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.185, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  ring.renderOrder = 5;
  ring.visible = false;
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function aimAt(e) {
  const b = el.canvas.getBoundingClientRect();
  ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2);
  ray.setFromCamera(ndc, camera);
  return nav.aim(ray.ray.origin, ray.ray.direction);
}
function showRing(p, o) {
  if (p) ring.position.set(p[0], floorAt(p[0], p[1]) + 0.03, p[1]);
  ring.material.opacity = o;
  ring.visible = o > 0;
  dirty = true;
}

function walkTo(p, face = null, pitch = -0.06, quick = false) {
  const pts = nav.route(pos.x, pos.z, p[0], p[1]);
  if (!pts || pts.length < 2) return false;
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  if (len < 0.05) return face === null ? false : (glideTo(p, face, 500, pitch), true);
  path = { pts, i: 1, len, gone: 0, speed: quick ? clamp(len / 2, 1.7, 4.2) : clamp(len / 1.8, 1.3, 2.4), face, pitch, looked: false };
  vel.yaw = vel.pitch = 0;
  store.set('walked', 1);
  return true;
}

function glideTo(p, yaw, ms, pitch = pos.pitch) {
  glide = { t: 0, ms, x0: pos.x, z0: pos.z, x1: p[0], z1: p[1], a: pos.yaw, d: turn(pos.yaw, yaw), p0: pos.pitch, p1: pitch };
}

function goRoom(id) {
  const r = D.rooms.find((x) => x.id === id);
  if (!data) return;
  history.replaceState(null, '', `#walk-${D.id}-${id}`);
  hint('');
  mark(id);
  chosen = true;
  if (mode === 'model') { place(r); overview(false); return; }
  const p = stand(r);
  if (!calm.matches && walkTo(p, facing(r, ...p), tilt(r, ...p), true)) return;
  // no way through on foot (a closed bookcase), or motion is unwelcome: step across
  path = null;
  host.classList.add('blink');
  setTimeout(() => { place(r); enterRoom(); dirty = true; host.classList.remove('blink'); }, 190);
}

function controls() {
  const c = el.canvas, touches = new Map();
  let down = null, pinch = 0;
  c.onpointerdown = (e) => {
    if (!data) return;
    c.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    down = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
    if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); down.moved = true; }
    vel.yaw = vel.pitch = 0;
  };
  c.onpointermove = (e) => {
    if (!data) return;
    const was = touches.get(e.pointerId);
    if (!was) {
      if (e.pointerType === 'mouse' && mode === 'walk' && !path) { const p = aimAt(e); showRing(p, p ? 0.75 : 0); }
      return;
    }
    const dx = e.clientX - was[0], dy = e.clientY - was[1];
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) { if (!down.moved && ring.visible && !path) showRing(null, 0); down.moved = true; }
    if (mode === 'model') {
      if (touches.size === 2) { const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); orbit.zoom = clamp(orbit.zoom * (pinch / d), 0.42, 1.25); pinch = d; } else { orbit.th -= dx * 0.006; orbit.ph = clamp(orbit.ph - dy * 0.005, 0.08, 1.12); }
      dirty = true;
      return;
    }
    if (!down.moved) return;
    if (path) path.looked = true;
    glide = null;
    const k = (camera.fov * Math.PI) / 180 / c.clientHeight;
    pos.yaw += dx * k;
    pos.pitch = clamp(pos.pitch + dy * k, -1.2, 1.1);
    const dt = Math.max(8, e.timeStamp - (down.last ?? e.timeStamp - 16));
    vel.yaw = mix(vel.yaw, (dx * k) / dt, 0.5);
    vel.pitch = mix(vel.pitch, (dy * k) / dt, 0.5);
    down.last = e.timeStamp;
    dirty = true;
  };
  const up = (e) => {
    if (!touches.delete(e.pointerId) || !data) return;
    if (down.last && e.timeStamp - down.last > 70) vel.yaw = vel.pitch = 0;
    if (down.moved || performance.now() - down.t > 450 || e.type === 'pointercancel' || mode === 'model') return;
    const p = aimAt(e);
    if (p && walkTo(p)) { chosen = false; showRing(path.pts[path.pts.length - 1], 0.95); hint(''); }
  };
  c.onpointerup = up;
  c.onpointercancel = up;
  c.onpointerleave = () => { if (!path && ring.visible) showRing(null, 0); };
  c.onwheel = (e) => {
    e.preventDefault();
    if (!data) return;
    if (mode === 'model') { orbit.zoom = clamp(orbit.zoom * Math.exp(e.deltaY * 0.0011), 0.42, 1.25); dirty = true; return; }
    const s = -Math.sign(e.deltaY) * 0.45, p = nav.near(pos.x - Math.sin(pos.yaw) * s, pos.z - Math.cos(pos.yaw) * s, 0.3);
    if (p && !path) glideTo(p, pos.yaw, 260);
  };
  // thumb stick
  const s = el.stick, knob = s.firstElementChild;
  const move = (e) => {
    const b = s.getBoundingClientRect(), R = b.width / 2;
    let x = (e.clientX - b.left - R) / R, y = (e.clientY - b.top - R) / R;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    stick = [x, y];
    knob.style.transform = `translate(${x * R * 0.55}px, ${y * R * 0.55}px)`;
    path = glide = null;
    chosen = false;
    showRing(null, 0);
    hint('');
  };
  s.onpointerdown = (e) => { s.setPointerCapture(e.pointerId); s.classList.add('on'); store.set('walked', 1); move(e); };
  s.onpointermove = (e) => { if (stick) move(e); };
  s.onpointerup = s.onpointercancel = () => { stick = null; s.classList.remove('on'); knob.style.transform = ''; };
}

const MOVE = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], KeyD: [1, 0] };
const TURN = { ArrowLeft: 1, ArrowRight: -1, KeyQ: 1, KeyE: -1 };
addEventListener('keydown', (e) => {
  if (!running || !data || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('select')) return;
  if (MOVE[e.code] || TURN[e.code] || e.code.startsWith('Shift')) {
    if (e.target.closest('.w-rooms, .w-tags') && e.code.startsWith('Arrow')) return;
    keys.add(e.code);
    if (MOVE[e.code]) { path = null; chosen = false; showRing(null, 0); store.set('walked', 1); el.hint.classList.remove('on'); }
    glide = null;
    if (e.code.startsWith('Arrow')) e.preventDefault();
    dirty = true;
  } else if (e.code === 'KeyN') setNight(!nightGoal);
  else if (e.code === 'KeyM') overview(mode === 'walk');
  else if (e.code === 'KeyF' && !el.act.hidden) useAct();
  else if (e.code === 'Escape' && !document.fullscreenElement) { if (mode === 'model') overview(false); else el.back.click(); }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
addEventListener('resize', () => running && data && resize());

// ------------------------------------------------------------- day, night, doors, model
function setNight(v) {
  nightGoal = +v;
  nightLabel();
  ui.setTime(v ? 'night' : 'day');
  dirty = true;
}

let act = null;
function useAct() {
  const g = world.groups[act];
  g.goal = 1 - g.goal;
  if (g.goal) nav.open.add(act); else nav.open.delete(act);
  nav.build();
  nav.collide(pos);
  act = null;
  dirty = true;
}
function nearAct() {
  let hit = null;
  if (mode === 'walk') for (const [id, g] of Object.entries(world.groups)) if (Math.hypot(pos.x - g.it.at[0], pos.z - g.it.at[1]) < g.it.r) hit = id;
  const key = hit && hit + world.groups[hit].goal;
  if (key === nearAct.was) return;
  nearAct.was = key;
  act = hit;
  el.act.hidden = !hit;
  if (hit) el.act.textContent = world.groups[hit].goal ? world.groups[hit].it.promptClose : world.groups[hit].it.prompt;
}

let fly = null;
function overview(on) {
  if (!data || (mode === 'model') === on) return;
  path = glide = null;
  showRing(null, 0);
  mode = on ? 'model' : 'walk';
  host.classList.toggle('over', on);
  el.model.setAttribute('aria-pressed', on);
  el.tags.hidden = !on;
  el.stick.hidden = on || !touch;
  if (on) { orbit.th = camera.aspect < 0.85 ? 1.32 : host.clientHeight < 480 ? 0.18 : 0.45; orbit.ph = 0.62; orbit.zoom = 1; fit(); world.overview(true); hint(touch ? 'Drag to turn it. Tap a room to step inside.' : 'Drag to turn it. Click a room to step inside.', 5000); }
  fly = { t: 0, on, from: camera.position.clone(), q: camera.quaternion.clone() };
  if (calm.matches) fly.t = 1;
  dirty = true;
}
function drawTags() {
  el.tags.innerHTML = D.rooms.map((r) => `<button data-r="${r.id}">${r.id === 'titanic' || r.ship ? icon('ship') : ''}${r.name}</button>`).join('');
  tags = D.rooms.map((r, i) => { const [x, z] = toM(...r.pin); return { p: new THREE.Vector3(x, 1.35, z), el: el.tags.children[i] }; });
}
let tags = [];
const tmp = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), M4 = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
function placeTags() {
  const w = host.clientWidth, h = host.clientHeight, put = [];
  for (const t of tags) {
    tmp.copy(t.p).project(camera);
    let x = ((tmp.x + 1) / 2) * w, y = ((1 - tmp.y) / 2) * h;
    const bw = t.el.offsetWidth, bh = t.el.offsetHeight;
    x = clamp(x, bw / 2 + 10, w - bw / 2 - 10);
    // the nearest free spot, so none covers another or leaves the screen
    const free = (px, py) => py > bh / 2 + 70 && py < h - bh / 2 - 12 && px > bw / 2 + 8 && px < w - bw / 2 - 8 && !put.some((o) => Math.abs(o.x - px) < (o.w + bw) / 2 + 4 && Math.abs(o.y - py) < (o.h + bh) / 2 + 4);
    let best = null;
    for (let r = 0; r < 150 && !best; r += 5) for (let k = 0; k < (r ? 16 : 1); k++) {
      const a = (k * Math.PI) / 8 + Math.PI / 2, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (free(px, py)) { best = [px, py]; break; }
    }
    if (best) [x, y] = best;
    put.push({ x, y, w: bw, h: bh });
    t.el.style.transform = `translate(${x - bw / 2}px, ${y - bh / 2}px)`;
  }
}

let chosen = false; // a room was picked by name, rather than walked into
function mark(id, first) {
  for (const b of el.rooms.children) {
    const on = b.dataset.r === id;
    b.setAttribute('aria-pressed', on);
    if (on) el.rooms.scrollTo({ left: b.offsetLeft - el.rooms.clientWidth / 2 + b.offsetWidth / 2, behavior: first || calm.matches ? 'auto' : 'smooth' });
  }
}
function enterRoom(first) {
  const [px, py] = toPx(pos.x, pos.z);
  const f = data.floors.find((a) => px >= a.r[0] && px <= a.r[2] && py >= a.r[1] && py <= a.r[3]);
  if (f && f.id !== room) {
    room = f.id;
    enterRoom.f = f;
    const near = D.rooms.map((r) => ({ r, d: Math.hypot(r.pin[0] - px, r.pin[1] - py) })).filter(({ r }) => r.pin[0] >= f.r[0] - 30 && r.pin[0] <= f.r[2] + 30 && r.pin[1] >= f.r[1] - 30 && r.pin[1] <= f.r[3] + 30).sort((a, b) => a.d - b.d)[0]?.r;
    if (!chosen) mark(near?.id);
    reflect();
  }
  const b = data.rooms[room] ?? { day: 0.6, night: 0.2 };
  const want = exposure(b) * (1 - 0.45 * atShip());
  if (first) seen = want;
  return want;
}
// The ship's case is lit much brighter than the space around it, so eyes narrow when you look at it.
function atShip() {
  const r = D.rooms.find((a) => a.id === 'titanic');
  if (!r) return 0;
  const [x, z] = toM(...r.pin), dx = x - pos.x, dz = z - pos.z, d = Math.hypot(dx, dz);
  const facing = (-Math.sin(pos.yaw) * dx - Math.cos(pos.yaw) * dz) / (d || 1);
  return clamp((3 - d) / 1.2, 0, 1) * clamp((facing - 0.6) / 0.25, 0, 1);
}
// Eyes adjust part of the way, so a dim corridor still feels dimmer than a sunny room.
function exposure(b) {
  const L = Math.exp(mix(Math.log(Math.max(0.03, b.day)), Math.log(Math.max(0.02, b.night)), night));
  const base = mix(0.85, 0.24, night), key = mix(0.7, 0.3, night);
  return clamp(key / (base ** 0.35 * L ** 0.65), 0.25, 6);
}
function reflect() {
  const f = enterRoom.f;
  const [x0, z0] = toM(f.r[0], f.r[1]), [x1, z1] = toM(f.r[2], f.r[3]);
  const keep = light.uNight.value;
  world.probe(f.id, (x0 + x1) / 2, (z0 + z1) / 2, nightGoal);
  light.uNight.value = keep;
  light.uRef.value = Math.max(0.03, data.rooms[f.id]?.[nightGoal ? 'night' : 'day'] ?? 0.4);
}

// ------------------------------------------------------------- every frame
function resize() {
  const w = host.clientWidth, h = host.clientHeight;
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const v = camera.aspect > 1.2 ? 54 : camera.aspect > 0.8 ? 64 : 76;
  camera.fov = v;
  camera.updateProjectionMatrix();
  if (mode === 'model') fit();
  dirty = true;
}
// Far enough back to see the whole flat, and centred, whatever the shape of the screen.
const eye2 = new THREE.PerspectiveCamera();
const shift = { x: 0, y: 0, on: 0 };
function fit() {
  eye2.fov = camera.fov;
  eye2.aspect = camera.aspect;
  eye2.updateProjectionMatrix();
  const h = host.clientHeight, top = 1 - (2 * 78) / h, low = -1 + (2 * 26) / h;
  const pts = data.floors.flatMap(({ r }) => [[r[0], r[1]], [r[2], r[1]], [r[0], r[3]], [r[2], r[3]]].flatMap((p) => { const [x, z] = toM(...p); return [[x, 0, z], [x, 1.35, z]]; }));
  for (orbit.r = 7; orbit.r < 48; orbit.r += 0.2) {
    tmp.set(orbit.tx, 0.4, orbit.tz);
    eye2.position.set(Math.sin(orbit.th) * Math.sin(orbit.ph), Math.cos(orbit.ph), Math.cos(orbit.th) * Math.sin(orbit.ph)).multiplyScalar(orbit.r).add(tmp);
    eye2.lookAt(tmp);
    eye2.updateMatrixWorld();
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    for (const p of pts) { tmp.set(...p).project(eye2); x0 = Math.min(x0, tmp.x); x1 = Math.max(x1, tmp.x); y0 = Math.min(y0, tmp.y); y1 = Math.max(y1, tmp.y); }
    if (x1 - x0 < 1.84 && y1 - y0 < (top - low) * 0.95) { shift.x = (x0 + x1) / 2; shift.y = (y0 + y1 - top - low) / 2; return; }
  }
}
function slide(k) {
  if (k === shift.on && k === 0) return;
  shift.on = k;
  if (!k) camera.clearViewOffset(); else camera.setViewOffset(host.clientWidth, host.clientHeight, (shift.x * k * host.clientWidth) / 2, (-shift.y * k * host.clientHeight) / 2, host.clientWidth, host.clientHeight);
}

function step(dt) {
  if (night !== nightGoal) {
    night = calm.matches ? nightGoal : clamp(night + Math.sign(nightGoal - night) * dt * 1.15, 0, 1);
    world.setNight(ease(night));
    if (night === nightGoal) reflect();
    dirty = true;
  }
  for (const g of Object.values(world.groups)) if (g.t !== g.goal) {
    g.t = clamp(g.t + Math.sign(g.goal - g.t) * dt * 0.75, 0, 1);
    g.obj.rotation.y = g.it.open * ease(g.t);
    dirty = true;
  }
  if (mode === 'model' || fly) return;
  const wantTurn = [...keys].reduce((s, k) => s + (TURN[k] ?? 0), 0);
  if (wantTurn) { pos.yaw += wantTurn * dt * 1.7; dirty = true; }
  let mx = 0, mz = 0;
  for (const k of keys) if (MOVE[k]) { mx += MOVE[k][0]; mz += MOVE[k][1]; }
  if (stick) { mx = stick[0]; mz = -stick[1]; }
  if (mx || mz) {
    const l = Math.max(1, Math.hypot(mx, mz)), v = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 3.2 : 1.9) * dt / l;
    const s = Math.sin(pos.yaw), c = Math.cos(pos.yaw);
    pos.x += (c * mx - s * mz) * v;
    pos.z += (-s * mx - c * mz) * v;
    nav.collide(pos);
    dirty = true;
  } else if (path) {
    const left = path.len - path.gone;
    const v = path.speed * clamp(Math.min(path.gone + 0.25, left + 0.12) / 0.7, 0.18, 1);
    let go = v * dt;
    path.gone += go;
    while (go > 0 && path) {
      const [tx, tz] = path.pts[path.i], d = Math.hypot(tx - pos.x, tz - pos.z);
      if (d <= go) { pos.x = tx; pos.z = tz; go -= d; if (++path.i >= path.pts.length) { arrive(); break; } } else { pos.x += ((tx - pos.x) / d) * go; pos.z += ((tz - pos.z) / d) * go; go = 0; }
    }
    if (path && !path.looked) {
      const [tx, tz] = path.pts[path.i], ahead = Math.atan2(-(tx - pos.x), -(tz - pos.z));
      const want = path.face !== null && left < 1.5 ? path.face : ahead;
      if (path.face !== null || left > 0.9) pos.yaw += turn(pos.yaw, want) * (1 - Math.exp(-dt * 3.4));
      pos.pitch += ((path.face !== null && left < 1.5 ? path.pitch : -0.06) - pos.pitch) * (1 - Math.exp(-dt * 2.4));
    }
    dirty = true;
  } else if (glide) {
    glide.t = Math.min(1, glide.t + (dt * 1000) / glide.ms);
    const k = ease(glide.t);
    pos.x = mix(glide.x0, glide.x1, k);
    pos.z = mix(glide.z0, glide.z1, k);
    pos.yaw = glide.a + glide.d * k;
    pos.pitch = mix(glide.p0, glide.p1, k);
    if (glide.t === 1) glide = null;
    dirty = true;
  }
  if (Math.abs(vel.yaw) + Math.abs(vel.pitch) > 1e-5) {
    if (!host.querySelector('canvas:active') || touch) { pos.yaw += vel.yaw * dt * 1000; pos.pitch = clamp(pos.pitch + vel.pitch * dt * 1000, -1.2, 1.1); }
    const k = Math.exp(-dt * 7);
    vel.yaw *= k;
    vel.pitch *= k;
    dirty = true;
  }
  const y = floorAt(pos.x, pos.z) + EYE;
  if (Math.abs(y - pos.y) > 0.001) { pos.y += (y - pos.y) * (1 - Math.exp(-dt * 9)); dirty = true; }
}

function arrive() {
  const { face, looked, pitch } = path;
  path = null;
  showRing(null, 0);
  if (face !== null && !looked && Math.abs(turn(pos.yaw, face)) + Math.abs(pitch - pos.pitch) > 0.02) glideTo([pos.x, pos.z], face, 650, pitch);
}

const eyeQ = () => Q.setFromEuler(E.set(pos.pitch, pos.yaw, 0));
const from = new THREE.Vector3(), qa = new THREE.Quaternion();
function aimCamera(dt) {
  const r = orbit.r * (orbit.zoom ?? 1);
  if (mode === 'model' || fly) {
    tmp.set(orbit.tx, 0.4, orbit.tz);
    from.set(Math.sin(orbit.th) * Math.sin(orbit.ph), Math.cos(orbit.ph), Math.cos(orbit.th) * Math.sin(orbit.ph)).multiplyScalar(r).add(tmp);
    qa.setFromRotationMatrix(M4.lookAt(from, tmp, UP));
  }
  if (fly) {
    fly.t = Math.min(1, fly.t + dt / 1.25);
    const k = ease(fly.t);
    if (!fly.on) { from.set(pos.x, pos.y, pos.z); qa.copy(eyeQ()); }
    camera.position.lerpVectors(fly.from, from, k);
    camera.quaternion.slerpQuaternions(fly.q, qa, k);
    slide(fly.on ? k : 1 - k);
    if (fly.t === 1) { if (!fly.on) { world.overview(false); enterRoom(); } fly = null; }
    dirty = true;
  } else if (mode === 'model') {
    slide(1);
    camera.position.copy(from);
    camera.quaternion.copy(qa);
  } else {
    camera.position.set(pos.x, pos.y, pos.z);
    camera.quaternion.copy(eyeQ());
  }
}

let looping = false;
function tick(t) {
  if (!running || !data) { looping = false; return; }
  requestAnimationFrame(tick);
  const raw = t - last, dt = clamp(raw / 1000, 0.001, 0.05);
  last = t;
  step(dt);
  let want;
  if (mode === 'model') want = mix(1.5, 2.3, night); else want = enterRoom();
  if (Math.abs(want / seen - 1) > 0.004) { seen *= (want / seen) ** (1 - Math.exp(-dt * 2.6)); dirty = true; }
  nearAct();
  if (!dirty && world.version === tick.v) return;
  tick.v = world.version;
  dirty = false;
  aimCamera(dt);
  renderer.toneMappingExposure = seen;
  world.gain(1 / seen);
  renderer.render(world.scene, camera);
  if (mode === 'model') placeTags();
  // keep it smooth: drop resolution on slow devices, give it back on fast ones
  if (raw < 120) {
    slow = raw > 27 ? slow + 1 : Math.max(0, slow - 0.5);
    fast = raw < 17.5 ? fast + 1 : 0;
    if (slow > 24 && ratio > 0.8) { ratio = Math.max(0.8, ratio * 0.82); slow = 0; resize(); }
  }
}

// a small hook for the automated checks
host.api = {
  // metres to the first thing straight ahead
  ahead: () => { for (let d = 0.1; d < 6; d += 0.05) { const x = pos.x - Math.sin(pos.yaw) * d, z = pos.z - Math.cos(pos.yaw) * d; if (nav.colliders.some((c) => nav.active(c) && x > c[0] && x < c[2] && z > c[1] && z < c[3])) return d; } return 6; },
  // length of the walk from the first room to each of the others, or null
  reach: () => { const a = stand(D.rooms[0]); return Object.fromEntries(D.rooms.slice(1).map((r) => { const w = nav.route(...a, ...stand(r)); return [r.id, w ? w.length : null]; })); },
  state: () => ({ ...pos, mode, room, night, seen, ratio, calls: renderer?.info.render.calls, tris: renderer?.info.render.triangles, moving: !!(path || glide || fly) }), goRoom, overview, set: (o) => { Object.assign(pos, o); path = glide = null; dirty = true; } };
