// The pages: home, one page per design, and the way into the walkthrough.
import { DESIGNS, COMPARE, SAME_ROOMS } from './designs.js';
import { PHOTOS } from './photos.js';
import { icon } from './icons.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const html = document.documentElement, main = $('#main'), bar = $('#bar'), viewer = $('#viewer'), stage3d = $('#walk'), yard = $('#build');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const byId = Object.fromEntries(DESIGNS.map((d) => [d.id, d]));
const isNight = () => html.dataset.time === 'night';

// ------------------------------------------------------------- pictures
const V = PHOTOS.v;
const file = (key, id, night, w) => `img/${key}/${id}${night ? '-night' : ''}-${w}.webp?v=${V}`;
const widths = (id) => (id === 'model' || id === 'plan' ? [900, 1800] : [960, 1920]);
const heights = { model: 1260, plan: 1242 };
const srcset = (key, id, night) => widths(id).map((w) => `${file(key, id, night, w)} ${w}w`).join(', ');
function img(key, id, alt, sizes, { eager = false, cls = '' } = {}) {
  const [a, b] = widths(id), n = isNight();
  return `<img ${cls ? `class="${cls}"` : ''} data-pic="${key}/${id}" sizes="${sizes}" srcset="${srcset(key, id, n)}" src="${file(key, id, n, a)}" width="${b}" height="${heights[id] ?? 1280}" alt="${esc(alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
}
const tone = (key, id) => `--ph:${PHOTOS.tone[`${key}/${id}`]?.[isNight() ? 1 : 0] ?? 'var(--sunk)'}`;

// ------------------------------------------------------------- day and night
async function setTime(t) {
  if (html.dataset.time === t) return;
  const night = t === 'night', walking = !stage3d.hidden;
  if (!walking) {
    // fetch the pictures on screen first, so the change happens in one go
    const ready = $$('img[data-pic]').filter((i) => {
      const r = i.getBoundingClientRect();
      return r.width && r.bottom > -100 && r.top < innerHeight + 100;
    }).map((i) => {
      const n = new Image();
      n.sizes = i.sizes;
      n.srcset = srcset(...i.dataset.pic.split('/'), night);
      return n.decode().catch(() => {});
    });
    await Promise.race([Promise.all(ready), new Promise((r) => setTimeout(r, 1800))]);
  }
  const apply = () => {
    html.dataset.time = t;
    try { localStorage.setItem('time', t); } catch { /* private window */ }
    $('meta[name=theme-color]').content = night ? '#0b1a20' : '#f2f5f3';
    for (const i of $$('img[data-pic]')) {
      const [key, id] = i.dataset.pic.split('/');
      i.srcset = srcset(key, id, night);
      i.src = file(key, id, night, widths(id)[0]);
      if (i.parentElement.classList.contains('photo')) i.parentElement.style.cssText = tone(key, id);
    }
    for (const b of $$('.time button')) b.setAttribute('aria-pressed', b.dataset.t === t);
  };
  fade(apply, !walking);
}

// Cross-fades a change where the browser can; a newer change may cut it short.
function fade(change, ok) {
  if (!document.startViewTransition || calm.matches || !ok) return change();
  const t = document.startViewTransition(change);
  t.ready.catch(() => {});
  t.finished.catch(() => {});
}

// ------------------------------------------------------------- header and footer
let closeMenu = () => {};
function drawBar(current) {
  bar.innerHTML = `<a class="brand" href="#">Our Home</a>
    <nav class="nav" aria-label="Designs">${DESIGNS.map((d) => `<a href="#${d.id}" ${d.id === current ? 'aria-current="page"' : ''}>${d.name}</a>`).join('')}</nav>
    <div class="end">
      <a class="btn plain own" href="#build">Build your own</a>
      <div class="time" role="group" aria-label="Time of day">
        <button data-t="day" aria-pressed="${!isNight()}" aria-label="Day" title="Day">${icon('sun')}</button>
        <button data-t="night" aria-pressed="${isNight()}" aria-label="Night" title="Night">${icon('moon')}</button>
      </div>
      <button class="menu-btn" aria-expanded="false" aria-controls="menu" aria-label="Designs">${icon('menu')}</button>
    </div>
    <nav class="menu" id="menu" aria-label="All designs" hidden>${DESIGNS.map((d) => `<a href="#${d.id}">${d.name}${icon('right')}</a>`).join('')}<a href="#build">Build your own${icon('right')}</a></nav>`;
  const btn = $('.menu-btn', bar), menu = $('.menu', bar);
  const show = (v) => { menu.hidden = !v; btn.setAttribute('aria-expanded', v); btn.innerHTML = icon(v ? 'close' : 'menu'); };
  btn.onclick = () => show(menu.hidden);
  bar.onkeydown = (e) => { if (e.key === 'Escape' && !menu.hidden) { show(false); btn.focus(); } };
  menu.onclick = () => show(false);
  closeMenu = () => { if (!menu.hidden) show(false); };
}
document.addEventListener('click', (e) => {
  const t = e.target.closest('.bar .time button');
  if (t) setTime(t.dataset.t);
  else if (!e.composedPath().includes(bar)) closeMenu(); // the path still holds after the icon under the finger was swapped
});
addEventListener('scroll', () => bar.classList.toggle('stuck', scrollY > 8), { passive: true });
$('#foot').innerHTML = `<p>Drawn from HDB’s published 4-room plan for Bayshore Oasis: 90 m², or 86 m² inside. Every size here is an estimate until you can measure the real flat.</p>
  <p>Plants and material scans from <a href="https://polyhaven.com">Poly Haven</a> (CC0). <a href="https://github.com/SeaBoiii/our_home">How it was made</a></p>`;

// ------------------------------------------------------------- home
const now = { at: 5, room: 'living', pair: [4, 5] };
const roomName = (d, id) => d.rooms.find((r) => r.id === id).name;
const MODEL_SIZES = '(min-width: 1080px) 60vw, 104vw';

function home() {
  const D = DESIGNS[now.at];
  main.innerHTML = `<div class="page-home">
  <section class="hero wrap" aria-label="The six designs">
    <div class="hero-grid">
      <div>
        <h1>Our first home, six ways</h1>
        <p class="lede">A 4-room flat at Bayshore Oasis, designed six times. The LEGO Titanic sits at the heart of every one.</p>
        <div class="btns top">
          <a class="btn see" href="#${D.id}">See ${D.name}</a>
          <a class="btn plain go" href="#walk-${D.id}">${icon('walk')}Walk through</a>
        </div>
      </div>
      <div class="model">${img(D.key, 'model', `Model of ${D.name} with the ceiling off`, MODEL_SIZES, { eager: true, cls: 'on' })}</div>
    </div>
    <div class="pick" role="group" aria-label="Choose a design">
      ${DESIGNS.map((d, i) => `<button data-i="${i}" aria-pressed="${i === now.at}"><b>${d.name}</b><span>${d.line}</span></button>`).join('')}
    </div>
    <p class="pick-line" aria-live="polite">${D.line}</p>
    <div class="btns low">
      <a class="btn see" href="#${D.id}">See this design</a>
      <a class="btn plain go" href="#walk-${D.id}">${icon('walk')}Walk through</a>
    </div>
  </section>

  <section class="sec wrap">
    <div class="sec-head"><h2>The designs</h2><p>Three keep every wall. Three move some to make bigger rooms.</p></div>
    <div class="grid">${DESIGNS.map((d, i) => `<a href="#${d.id}">
      <div class="photo" style="${tone(d.key, 'living')}">${img(d.key, 'living', `${d.name}, ${d.rooms[0].name.toLowerCase()}`, '(min-width: 720px) 54vw, 100vw')}</div>
      <div class="cap"><div><h3>${d.name}</h3><p>${d.line}</p></div><span class="go">${icon('right')}</span></div></a>`).join('')}</div>
  </section>

  <section class="sec wrap make">
    <div><h2>Now make it yours</h2><p>Open any design in the builder and move, swap, recolour or take out anything in it. Take down a wall, if HDB allows it, or draw a new one. Then see your rooms at sunrise, at golden hour and on movie night.</p>
      <div class="btns"><a class="btn" href="#build">${icon('brush')}Open the builder</a></div></div>
    <a class="make-pics" href="#build" aria-label="Open the builder">${['morning', 'golden', 'evening', 'movie'].map((s) => `<img src="img/p/s-${s}.webp?v=${V}" width="640" height="400" loading="lazy" alt="">`).join('')}</a>
  </section>

  <section class="sec wrap">
    <div class="sec-head"><h2>Same room, six ways</h2><p>Photographed from the same corner each time, or as near as the walls allow.</p></div>
    <div class="chips same-rooms" role="group" aria-label="Room">${SAME_ROOMS.map(([id, n]) => `<button class="chip" data-room="${id}" aria-pressed="${id === now.room}">${n}</button>`).join('')}</div>
    <div class="same">
      <div class="stage"></div>
      <div class="names" role="group" aria-label="Design">${DESIGNS.map((d, i) => `<button data-i="${i}" aria-pressed="${i === now.at}">${d.name}</button>`).join('')}</div>
    </div>
  </section>

  <section class="sec wrap">
    <div class="sec-head"><h2>Side by side</h2><p>What each design costs you in walls, permits and bedrooms, and what you get back.</p></div>
    <table class="cmp"><thead><tr><td class="none"></td>${DESIGNS.map((d) => `<th scope="col"><a href="#${d.id}">${d.name}</a></th>`).join('')}</tr></thead>
    <tbody>${COMPARE.map(([q, a]) => `<tr><th scope="row">${q}</th>${a.map((x) => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table>
    <div class="cmp-two">
      <div class="heads">${now.pair.map((k, j) => `<label class="sel"><select aria-label="${j ? 'Second' : 'First'} design" data-j="${j}">${DESIGNS.map((d, i) => `<option value="${i}" ${i === k ? 'selected' : ''}>${d.name}</option>`).join('')}</select>${icon('down')}</label>`).join('')}</div>
      <dl></dl>
    </div>
  </section></div>`;

  // Decode first, then cross-fade over the old picture.
  const swap = (box, markup) => {
    const t = document.createElement('template');
    t.innerHTML = markup;
    const el = t.content.firstElementChild;
    el.loading = 'eager';
    box.dataset.want = el.dataset.pic;
    box.append(el);
    el.decode().catch(() => {}).then(() => {
      if (box.dataset.want !== el.dataset.pic) { el.remove(); return; }
      requestAnimationFrame(() => el.classList.add('on'));
      setTimeout(() => { if (box.dataset.want === el.dataset.pic) for (const o of $$('img', box)) if (o !== el) o.remove(); }, calm.matches ? 0 : 650);
    });
  };
  const box = $('.same .stage');
  let seen = false;
  const press = (sel, test) => { for (const b of $$(sel)) b.setAttribute('aria-pressed', test(b)); };
  const centre = (row, b) => { if (row.scrollWidth > row.clientWidth + 2) row.scrollTo({ left: b.offsetLeft - row.offsetLeft - row.clientWidth / 2 + b.offsetWidth / 2, behavior: calm.matches ? 'auto' : 'smooth' }); };
  const drawSame = () => {
    const d = DESIGNS[now.at];
    press('.same .names button', (b) => +b.dataset.i === now.at);
    press('.same-rooms button', (b) => b.dataset.room === now.room);
    if (seen && box.dataset.want !== `${d.key}/${now.room}`) swap(box, img(d.key, now.room, `${d.name}, ${roomName(d, now.room).toLowerCase()}`, '(min-width: 1080px) 75vw, 100vw'));
  };
  const choose = (i) => {
    if (i === now.at) return;
    now.at = i;
    const d = DESIGNS[i];
    swap($('.model'), img(d.key, 'model', `Model of ${d.name} with the ceiling off`, MODEL_SIZES));
    press('.pick button', (b) => +b.dataset.i === i);
    centre($('.pick'), $$('.pick button')[i]);
    centre($('.same .names'), $$('.same .names button')[i]);
    $('.pick-line').textContent = d.line;
    $('.btns.top .see').textContent = `See ${d.name}`;
    for (const a of $$('.hero .see')) a.href = `#${d.id}`;
    for (const a of $$('.hero a.go')) a.href = `#walk-${d.id}`;
    drawSame();
  };
  $('.pick').onclick = (e) => { const b = e.target.closest('button'); if (b) choose(+b.dataset.i); };
  $('.same .names').onclick = (e) => { const b = e.target.closest('button'); if (b) choose(+b.dataset.i); };
  $('.same-rooms').onclick = (e) => { const b = e.target.closest('button'); if (b) { now.room = b.dataset.room; centre($('.same-rooms'), b); drawSame(); } };
  // the other models arrive once the page is quiet
  setTimeout(() => { if (page === '') for (const d of DESIGNS) { const n = new Image(); n.sizes = MODEL_SIZES; n.srcset = srcset(d.key, 'model', isNight()); } }, 2500);
  const model = $('.model');
  let sx = 0, sy = 0;
  model.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  model.addEventListener('touchend', (e) => {
    const t = e.changedTouches[0], dx = t.clientX - sx;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(t.clientY - sy) * 1.6) choose((now.at + (dx < 0 ? 1 : DESIGNS.length - 1)) % DESIGNS.length);
  }, { passive: true });
  requestAnimationFrame(() => {
    for (const s of ['.pick', '.same .names']) {
      const r = $(s), b = $$('button', r)[now.at];
      if (r.scrollWidth > r.clientWidth + 2) r.scrollLeft = b.offsetLeft - r.offsetLeft - r.clientWidth / 2 + b.offsetWidth / 2;
    }
  });
  new IntersectionObserver((en, ob) => { if (en.some((x) => x.isIntersecting)) { ob.disconnect(); seen = true; drawSame(); } }, { rootMargin: '600px' }).observe(box);

  const drawPair = () => { $('.cmp-two dl').innerHTML = COMPARE.map(([q, a]) => `<dt>${q}</dt><dd>${a[now.pair[0]]}</dd><dd>${a[now.pair[1]]}</dd>`).join(''); };
  $('.cmp-two').onchange = (e) => { now.pair[+e.target.dataset.j] = +e.target.value; drawPair(); };
  drawPair();
}

// ------------------------------------------------------------- a design
// The plan picture covers 14.3 x 9.867 m, starting at (-0.3, -0.3135).
const BOX = [-0.3, -0.3135, 14.3, 9.867];
const metres = (px, py) => [(px - 345) * 0.0112, (py - 380) * 0.0112];
const f2 = (n) => n.toFixed(2);

function planOverlay(d) {
  const line = (r, cls) => {
    const [x0, y0] = metres(r[0], r[1]), [x1, y1] = metres(r[2], r[3]), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const flat = x1 - x0 > y1 - y0;
    return `<line class="${cls}" x1="${f2(flat ? x0 : cx)}" x2="${f2(flat ? x1 : cx)}" y1="${f2(flat ? cy : y0)}" y2="${f2(flat ? cy : y1)}"/>`;
  };
  return `<svg viewBox="${BOX.join(' ')}" aria-hidden="true"><path class="cone" d=""/>${d.removed.map((r) => line(r, 'gone')).join('')}${d.added.map((r) => line(r, 'new')).join('')}</svg>` +
    d.rooms.map((r) => {
      const [x, y] = metres(...r.pin);
      return `<button class="pin" data-r="${r.id}" style="left:${f2(((x - BOX[0]) / BOX[2]) * 100)}%;top:${f2(((y - BOX[1]) / BOX[3]) * 100)}%" aria-label="${esc(r.name)}" title="${esc(r.name)}">${r.id === 'titanic' || r.ship ? icon('ship') : '<i></i>'}</button>`;
    }).join('');
}

let watch = null;
function design(d) {
  const i = DESIGNS.indexOf(d), nx = DESIGNS[(i + 1) % DESIGNS.length], first = d.rooms[0];
  const order = [...d.rooms.slice(1), first]; // the first room is already the big photo
  now.at = i;
  const legend = [`<span>${icon('ship')}The Titanic</span>`];
  if (d.removed.length) legend.push('<span><svg class="key" viewBox="0 0 30 6"><path d="M0 3h30" stroke-width="3" stroke-dasharray="7 4"/></svg>Wall removed</span>');
  if (d.added.length) legend.push('<span><svg class="key" viewBox="0 0 30 6"><path d="M0 3h30" stroke-width="4"/></svg>New wall</span>');
  main.innerHTML = `<div class="page-design">
  <div class="wrap d-head">
    <h1>${d.name}</h1>
    <div><p class="lede">${d.lede}</p>
      <div class="btns"><a class="btn" href="#walk-${d.id}">${icon('walk')}Walk through</a><a class="btn plain" href="#build-${d.id}">${icon('brush')}Make it yours</a></div></div>
  </div>
  <div class="d-hero"><button class="photo" data-r="${first.id}" style="${tone(d.key, first.id)}" aria-label="Open the photo of ${esc(first.name)}">${img(d.key, first.id, `${d.name}, ${first.name}`, '100vw', { eager: true })}</button></div>
  <div class="wrap">
    <dl class="facts">${d.facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    <section class="sec">
      <div class="sec-head"><h2>Room by room</h2><p>Tap a marker on the plan to jump to its photo.</p></div>
      <div class="rooms">
        <div class="plan-box"><div class="plan">${img(d.key, 'plan', `Furnished floor plan of ${d.name}`, '(min-width: 900px) 40vw, 92vw')}${planOverlay(d)}</div>
          <div class="legend">${legend.join('')}</div></div>
        <div class="shots">${order.map((r) => `<figure class="shot" id="r-${r.id}" data-r="${r.id}">
          <button class="photo" data-r="${r.id}" style="${tone(d.key, r.id)}" aria-label="Open the photo of ${esc(r.name)}">${img(d.key, r.id, `${d.name}, ${r.name}`, '(min-width: 900px) 56vw, 100vw')}</button>
          <figcaption><div><h3>${r.name}</h3><p>${r.note}</p></div><a class="stand" href="#walk-${d.id}-${r.id}">${icon('walk')}Stand here</a></figcaption></figure>`).join('')}</div>
      </div>
    </section>
    <section class="sec">
      <div class="sec-head"><h2>Materials</h2></div>
      <div class="mats">${d.palette.map(([n, k]) => `<figure><img src="img/${d.key}/m-${k}.webp?v=${V}" width="480" height="480" loading="lazy" alt=""><figcaption>${n}</figcaption></figure>`).join('')}</div>
    </section>
    <section class="sec lists">
      <div><h2>What changes</h2><ul>${d.changes.map((x) => `<li>${x}</li>`).join('')}</ul></div>
      <div><h2>Check first</h2><ul>${d.checks.map((x) => `<li>${x}</li>`).join('')}</ul></div>
    </section>
  </div>
  <section class="next"><a class="wrap" href="#${nx.id}"><div><p class="soft">Next design</p><h2>${nx.name}</h2><p class="soft">${nx.line}</p></div>${img(nx.key, 'model', '', '(min-width: 720px) 42vw, 92vw')}</a></section></div>`;

  const cone = $('.cone');
  const mark = (id) => {
    for (const p of $$('.pin')) p.setAttribute('aria-current', p.dataset.r === id);
    const r = d.rooms.find((x) => x.id === id);
    const [x, y] = metres(...r.from), [tx, ty] = metres(...r.to);
    const a = Math.atan2(ty - y, tx - x), h = Math.atan(18 / r.lens), R = Math.min(3.4, Math.hypot(tx - x, ty - y) + 0.7);
    const at = (t) => `${f2(x + Math.cos(t) * R)} ${f2(y + Math.sin(t) * R)}`;
    cone.setAttribute('d', `M${f2(x)} ${f2(y)}L${at(a - h)}A${f2(R)} ${f2(R)} 0 0 1 ${at(a + h)}Z`);
  };
  mark(order[0].id);
  watch?.disconnect();
  watch = new IntersectionObserver((en) => { for (const x of en) if (x.isIntersecting) mark(x.target.dataset.r); }, { rootMargin: '-42% 0px -52% 0px' });
  $$('.shot').forEach((s) => watch.observe(s));
  $('.plan').onclick = (e) => {
    const p = e.target.closest('.pin');
    if (p) $(`#r-${p.dataset.r}`).scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: innerWidth < 900 ? 'start' : 'center' });
  };
  $$('button.photo').forEach((b) => { b.onclick = () => openViewer(d, b.dataset.r); });
}

// ------------------------------------------------------------- full-screen photos
function openViewer(d, id) {
  let k = d.rooms.findIndex((r) => r.id === id);
  viewer.innerHTML = `<div class="big"></div><div class="under"><div class="txt" aria-live="polite"><h3></h3><p></p></div>
    <button class="icon-btn" data-go="-1" aria-label="Previous photo">${icon('left')}</button>
    <button class="icon-btn" data-go="1" aria-label="Next photo">${icon('right')}</button>
    <button class="icon-btn" data-close aria-label="Close">${icon('close')}</button></div>`;
  const draw = () => {
    const r = d.rooms[k];
    $('.big', viewer).innerHTML = img(d.key, r.id, `${d.name}, ${r.name}`, '100vw', { eager: true });
    $('h3', viewer).textContent = r.name;
    $('p', viewer).textContent = r.note;
  };
  const go = (n) => { k = (k + n + d.rooms.length) % d.rooms.length; draw(); };
  viewer.onclick = (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.go) go(+b.dataset.go);
    else if (b) viewer.close();
  };
  viewer.onkeydown = (e) => { if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); };
  let sx = null;
  viewer.ontouchstart = (e) => { sx = e.touches.length === 1 ? e.touches[0].clientX : null; };
  viewer.ontouchend = (e) => {
    if (sx === null || (visualViewport?.scale ?? 1) > 1.05) return;
    const dx = e.changedTouches[0].clientX - sx;
    if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1);
  };
  draw();
  viewer.showModal();
}

// ------------------------------------------------------------- routes
const spots = new Map();
let page = null, walk = null, builder = null, opening = 0;
history.scrollRestoration = 'manual';

function parse() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h === 'build' || h.startsWith('build=')) return { build: true, code: h.slice(6) || null };
  if (h.startsWith('build-') && byId[h.slice(6)]) return { build: true, from: h.slice(6) };
  if (h.startsWith('walk-')) {
    const d = DESIGNS.find((x) => h.slice(5).startsWith(x.id));
    if (d) return { walk: d, room: h.slice(6 + d.id.length) || null };
  }
  return { design: byId[h] ?? null };
}

function show(d) {
  page = d?.id ?? '';
  document.title = d ? `${d.name} · Our Home` : 'Our Home';
  drawBar(page);
  if (d) design(d); else home();
}

async function route(e) {
  if (location.hash === '#main') return;
  const r = parse();
  if (viewer.open) viewer.close();
  if (r.build) {
    const n = ++opening;
    walk?.close(); stage3d.hidden = true;
    if (page === null) show(null);
    yard.hidden = false;
    html.classList.add('walking');
    document.title = 'Build your own · Our Home';
    if (!builder) {
      yard.innerHTML = '<p class="wait">Opening the empty flat</p>';
      try { builder = await import('./build.js'); } catch (err) {
        console.error(err);
        yard.innerHTML = '<div class="wait"><p>The builder did not load. Check your connection and try again.</p><a class="btn" href="#">Back to the designs</a></div>';
        return;
      }
    }
    if (n === opening) builder.open(r.code, r.from);
    return;
  }
  if (r.walk) {
    const n = ++opening;
    builder?.close(); yard.hidden = true;
    if (page === null) show(r.walk); // someone opened a walkthrough link directly
    stage3d.hidden = false;
    html.classList.add('walking');
    if (!walk) {
      stage3d.innerHTML = '<p class="wait">Loading the walkthrough</p>';
      try { walk = await import('./walk.js'); } catch (err) {
        console.error(err);
        stage3d.innerHTML = `<div class="wait"><p>The walkthrough did not load. Check your connection and try again.</p><a class="btn" href="#${r.walk.id}">Back to the photos</a></div>`;
        return;
      }
    }
    if (n === opening) walk.open(r.walk, r.room, { setTime, isNight, photo: (d, id) => file(d.key, id, isNight(), innerWidth * devicePixelRatio > 1100 ? 1920 : 960) });
    return;
  }
  opening++;
  walk?.close(); builder?.close();
  stage3d.hidden = yard.hidden = true;
  html.classList.remove('walking');
  const key = r.design?.id ?? '';
  if (page === key) { document.title = r.design ? `${r.design.name} · Our Home` : 'Our Home'; return; }
  show(r.design);
  scrollTo(0, e?.type === 'popstate' ? spots.get(key) ?? 0 : 0);
  if (e) main.focus({ preventScroll: true });
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || a.classList.contains('skip')) return;
  e.preventDefault();
  if (page !== null) spots.set(page, scrollY);
  const to = a.getAttribute('href');
  if (to === (location.hash || '#')) { scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' }); return; }
  history.pushState(null, '', to === '#' ? location.pathname + location.search : to);
  fade(() => route(e), !parse().walk && !parse().build && stage3d.hidden && yard.hidden);
});
addEventListener('popstate', route);
addEventListener('hashchange', () => { if (!('onpopstate' in window)) route(); });
route();
