// Procedural canvas textures. Each recipe draws into a canvas from the
// material definition; app.js wraps the canvas in a THREE.CanvasTexture.
import { rng } from './kit.js';

const cv = (w, h = w) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
};

function hex(c) {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function shade(c, f) {
  const [r, g, b] = hex(c);
  const k = (v) => Math.max(0, Math.min(255, Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f))));
  return `rgb(${k(r)},${k(g)},${k(b)})`;
}

function noise(ctx, w, h, amt, R, size = 1) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let y = 0; y < h; y += size) for (let x = 0; x < w; x += size) {
    const n = (R() - 0.5) * amt;
    for (let yy = 0; yy < size; yy++) for (let xx = 0; xx < size; xx++) {
      const i = ((y + yy) * w + (x + xx)) * 4;
      d[i] += n; d[i + 1] += n; d[i + 2] += n;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function grain(ctx, x, y, w, h, base, R, vertical = false) {
  ctx.fillStyle = base;
  ctx.fillRect(x, y, w, h);
  const lines = Math.round((vertical ? w : h) / 3);
  for (let i = 0; i < lines; i++) {
    ctx.strokeStyle = `rgba(60,35,15,${0.03 + R() * 0.08})`;
    ctx.lineWidth = 0.5 + R() * 1.4;
    ctx.beginPath();
    if (!vertical) {
      const yy = y + R() * h, amp = R() * 3;
      ctx.moveTo(x, yy);
      for (let xx = x; xx <= x + w; xx += 16) ctx.lineTo(xx, yy + Math.sin(xx * 0.02 + i) * amp);
    } else {
      const xx = x + R() * w, amp = R() * 3;
      ctx.moveTo(xx, y);
      for (let yy = y; yy <= y + h; yy += 16) ctx.lineTo(xx + Math.sin(yy * 0.02 + i) * amp, yy);
    }
    ctx.stroke();
  }
}

const R0 = (s) => rng(s);

export const recipes = {
  wood(def) {
    const [c, x] = cv(512), R = R0(11);
    const rows = def.planks ?? 4;
    for (let i = 0; i < rows; i++) {
      const y = (512 / rows) * i, off = R() * 512;
      for (const seg of [[-off, 512 * 0.9], [-off + 512 * 0.9, 512 * 1.1]]) grain(x, seg[0], y, seg[1], 512 / rows, shade(def.c, (R() - 0.5) * 0.18), R);
      x.fillStyle = 'rgba(40,25,10,0.45)';
      x.fillRect(0, y, 512, 1.5);
      x.fillRect(((-off + 512 * 0.9) % 512 + 512) % 512, y, 1.5, 512 / rows);
    }
    noise(x, 512, 512, 10, R);
    return c;
  },
  grain(def) {
    const [c, x] = cv(512), R = R0(5);
    grain(x, 0, 0, 512, 512, def.c, R, def.vertical);
    noise(x, 512, 512, 8, R);
    return c;
  },
  herring(def) {
    // planks at 45 degrees; lattice (W,W) and (-L,L) maps onto a 512px tile
    const [c, x] = cv(512);
    const W = 32 / Math.SQRT2, L = 4 * W;
    x.fillStyle = shade(def.c, -0.3);
    x.fillRect(0, 0, 512, 512);
    x.save();
    x.rotate(-Math.PI / 4);
    for (let i = -28; i <= 28; i++) for (let j = -10; j <= 10; j++) {
      const R = R0(((i % 16) + 16) % 16 * 7 + (((j % 4) + 4) % 4) * 131 + 3);
      const px = i * W - j * L, py = i * W + j * L;
      for (const [dx, dy, w, h] of [[0, 0, L, W], [0, W, W, L]]) {
        x.save();
        x.translate(px + dx, py + dy);
        grain(x, 0, 0, w, h, shade(def.c, (R() - 0.5) * 0.22), R, h > w);
        x.strokeStyle = 'rgba(40,25,10,0.45)';
        x.lineWidth = 1.2;
        x.strokeRect(0, 0, w, h);
        x.restore();
      }
    }
    x.restore();
    return c;
  },
  marble(def) {
    const [c, x] = cv(512), R = R0(31);
    x.fillStyle = def.c;
    x.fillRect(0, 0, 512, 512);
    noise(x, 512, 512, 6, R, 2);
    for (let v = 0; v < (def.veins ?? 9); v++) {
      let px = R() * 512, py = R() * 512, a = R() * Math.PI * 2;
      x.strokeStyle = def.vein ?? 'rgba(120,110,100,0.35)';
      x.globalAlpha = 0.25 + R() * 0.45;
      x.lineWidth = 0.6 + R() * 2.2;
      x.beginPath();
      x.moveTo(px, py);
      for (let s = 0; s < 60; s++) {
        a += (R() - 0.5) * 0.6;
        px += Math.cos(a) * 12; py += Math.sin(a) * 12;
        x.lineTo(px, py);
      }
      x.stroke();
    }
    x.globalAlpha = 1;
    return c;
  },
  terrazzo(def) {
    const [c, x] = cv(512), R = R0(41);
    x.fillStyle = def.c;
    x.fillRect(0, 0, 512, 512);
    const chips = def.chips ?? ['#c9b8a4', '#8a7a6a', '#e9e2d6', '#b45c46'];
    for (let i = 0; i < 900; i++) {
      x.fillStyle = chips[Math.floor(R() * chips.length)];
      x.beginPath();
      const px = R() * 512, py = R() * 512, r = 1 + R() * (R() < 0.1 ? 9 : 4);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2, rr = r * (0.6 + R() * 0.6);
        x.lineTo(px + Math.cos(a) * rr, py + Math.sin(a) * rr);
      }
      x.fill();
    }
    return c;
  },
  tile(def) {
    const [c, x] = cv(512), R = R0(51), n = def.n ?? 4, m = def.m ?? n, g = def.g ?? 3;
    x.fillStyle = def.grout ?? '#cfcac2';
    x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const cols = def.cols ?? [def.c];
      let col = cols[(i + j) % cols.length];
      if (def.checker) col = (i + j) % 2 ? def.checker : def.c;
      x.fillStyle = shade(col, (R() - 0.5) * (def.vary ?? 0.05));
      x.fillRect((512 / n) * i + g / 2, (512 / m) * j + g / 2, 512 / n - g, 512 / m - g);
    }
    if (def.zellige) noise(x, 512, 512, 18, R, 4);
    return c;
  },
  fabric(def) {
    const [c, x] = cv(256), R = R0(61);
    x.fillStyle = def.c;
    x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 256; i += 2) {
      x.fillStyle = `rgba(0,0,0,${0.03 + R() * 0.03})`;
      x.fillRect(0, i, 256, 1);
      x.fillStyle = `rgba(255,255,255,${0.02 + R() * 0.03})`;
      x.fillRect(i, 0, 1, 256);
    }
    noise(x, 256, 256, 12, R);
    return c;
  },
  boucle(def) {
    const [c, x] = cv(256), R = R0(62);
    x.fillStyle = def.c;
    x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      x.fillStyle = R() < 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)';
      x.beginPath();
      x.arc(R() * 256, R() * 256, 1 + R() * 2, 0, Math.PI * 2);
      x.fill();
    }
    return c;
  },
  rattan(def) {
    const [c, x] = cv(256);
    x.fillStyle = shade(def.c, -0.45);
    x.fillRect(0, 0, 256, 256);
    x.strokeStyle = def.c;
    x.lineWidth = 3;
    for (let i = -256; i < 512; i += 16) {
      x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 256, 256); x.stroke();
      x.beginPath(); x.moveTo(i, 256); x.lineTo(i + 256, 0); x.stroke();
    }
    x.lineWidth = 2;
    for (let i = 0; i < 256; i += 16) {
      x.beginPath(); x.moveTo(i + 8, 0); x.lineTo(i + 8, 256); x.stroke();
      x.beginPath(); x.moveTo(0, i + 8); x.lineTo(256, i + 8); x.stroke();
    }
    return c;
  },
  stripes(def) {
    const [c, x] = cv(256);
    const cols = def.cols ?? [def.c, shade(def.c, -0.15)];
    const n = def.n ?? 8;
    if (def.line) { // thin lines on a plain cloth
      x.fillStyle = cols[0]; x.fillRect(0, 0, 256, 256); x.fillStyle = cols[1];
      for (let i = 0; i < n; i++) x.fillRect(0, (256 / n) * (i + 0.5), 256, def.line);
      return c;
    }
    for (let i = 0; i < n; i++) {
      x.fillStyle = cols[i % cols.length];
      if (def.vertical) x.fillRect((256 / n) * i, 0, 256 / n, 256);
      else x.fillRect(0, (256 / n) * i, 256, 256 / n);
    }
    return c;
  },
  portholes() {
    const [c, x] = cv(4096, 128);
    x.fillStyle = '#17181a';
    x.fillRect(0, 0, 4096, 128);
    x.fillStyle = 'rgba(255,255,255,0.05)'; // joints between the bricks
    for (let y = 0; y < 128; y += 34) x.fillRect(0, y, 4096, 1.5);
    for (let r = 0; r < 4; r++) for (let i = 0; i < 74; i++) x.fillRect((i + (r % 2) / 2) * 56, r * 34, 1.5, 34);
    for (const [y, gap, r] of [[30, 25, 4.6], [68, 25, 4.6], [102, 50, 4]]) for (let i = 0; i * gap < 4090; i++) {
      if ((i * 7 + y) % 23 < 3) continue;
      const px = 14 + i * gap + (i % 2 ? -3 : 3);
      x.fillStyle = '#a98a4c';
      x.beginPath(); x.arc(px, y, r, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#f2dfb0';
      x.beginPath(); x.arc(px, y, r * 0.62, 0, Math.PI * 2); x.fill();
    }
    return c;
  },
  superwindows() {
    const [c, x] = cv(2048, 64);
    x.fillStyle = '#f4f2ec';
    x.fillRect(0, 0, 2048, 64);
    for (let i = 0; i < 64; i++) {
      x.fillStyle = '#cfcabd';
      x.fillRect(5 + i * 32, 14, 22, 34);
      x.fillStyle = '#2c3a42';
      x.fillRect(7 + i * 32, 16, 18, 30);
      x.fillStyle = '#f4f2ec';
      x.fillRect(15 + i * 32, 16, 2, 30);
      x.fillStyle = 'rgba(170,200,212,0.5)';
      x.fillRect(7 + i * 32, 16, 8, 10);
    }
    x.fillStyle = 'rgba(0,0,0,0.12)';
    x.fillRect(0, 61, 2048, 3);
    return c;
  },
  deck() {
    const [c, x] = cv(256), R = R0(71);
    x.fillStyle = '#c9a774';
    x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 256; i += 6) {
      x.fillStyle = `rgba(90,60,30,${0.25 + R() * 0.2})`;
      x.fillRect(0, i, 256, 1);
    }
    return c;
  },
  text(def) {
    const [c, x] = cv(1024, 256);
    x.fillStyle = def.bg ?? '#0d0d0f';
    x.fillRect(0, 0, 1024, 256);
    x.fillStyle = def.fg ?? '#d9b472';
    x.textAlign = 'center';
    x.font = `${def.size ?? 120}px "Instrument Serif", Georgia, serif`;
    x.fillText(def.text, 512, def.sub ? 150 : 170);
    if (def.sub) {
      x.font = '34px "Instrument Sans", Arial, sans-serif';
      x.fillText(def.sub, 512, 215);
    }
    return c;
  },
  sky(def) {
    // night-sky ceiling with the Summer Triangle: Vega (Nurul), Altair (Aleem),
    // Deneb (the bridge between them), and a soft Milky Way between the two.
    const [c, x] = cv(2048, 1024), R = R0(1996);
    const g = x.createLinearGradient(0, 0, 2048, 1024);
    if (def.print) { g.addColorStop(0, '#0b2740'); g.addColorStop(0.5, '#16405e'); g.addColorStop(1, '#0a2236'); } else { g.addColorStop(0, '#020a12'); g.addColorStop(1, '#04121b'); }
    x.fillStyle = g;
    x.fillRect(0, 0, 2048, 1024);
    x.save();
    x.translate(1024, 512); x.rotate(-0.5);
    for (let i = 0; i < 2200; i++) {
      const px = (R() - 0.5) * 2600, py = (R() + R() + R() - 1.5) * 160;
      x.fillStyle = `rgba(200,210,255,${R() * (def.print ? 0.4 : 0.16)})`;
      x.fillRect(px, py, def.print ? 3 : 2, def.print ? 3 : 2);
    }
    x.restore();
    for (let i = 0; i < 900; i++) {
      const r = (R() < 0.95 ? 0.6 + R() * 0.9 : 1.6 + R() * 1.4) * (def.print ? 1.7 : 1);
      x.fillStyle = `rgba(255,${235 + R() * 20},${200 + R() * 55},${0.4 + R() * 0.6})`;
      x.beginPath(); x.arc(R() * 2048, R() * 1024, r, 0, Math.PI * 2); x.fill();
    }
    const star = (px, py, r, name, col, left) => {
      if (def.print) r *= 2;
      const gl = x.createRadialGradient(px, py, 0, px, py, r * 7);
      gl.addColorStop(0, col); gl.addColorStop(0.2, col.replace('1)', '0.5)')); gl.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = gl; x.beginPath(); x.arc(px, py, r * 7, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#fff'; x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
      if (name) {
        x.fillStyle = 'rgba(217,180,114,0.85)';
        x.font = `italic ${def.print ? 58 : 30}px "Instrument Serif", Georgia, serif`;
        x.textAlign = left ? 'right' : 'left';
        x.fillText(name, px + (left ? -24 : 18), py - 14);
      }
    };
    const vega = [760, 300], altair = [1340, 760], deneb = [1260, 210];
    x.strokeStyle = def.print ? 'rgba(226,192,130,0.75)' : 'rgba(217,180,114,0.35)';
    x.setLineDash(def.print ? [] : [6, 10]);
    x.lineWidth = def.print ? 4 : 2;
    x.beginPath(); x.moveTo(...vega); x.lineTo(...deneb); x.lineTo(...altair); x.closePath(); x.stroke();
    x.setLineDash([]);
    star(...vega, 5, def.labels === false ? '' : 'Vega · Nurul', 'rgba(205,225,255,1)', true);
    star(...altair, 4.5, def.labels === false ? '' : 'Altair · Aleem', 'rgba(255,245,225,1)');
    star(...deneb, 4, def.labels === false ? '' : 'Deneb · the bridge', 'rgba(230,235,255,1)');
    if (def.print) return c;
    // a ceiling is seen from below, so it is painted mirrored to read the right way round
    const [m, y] = cv(2048, 1024);
    y.scale(1, -1); y.drawImage(c, 0, -1024);
    return m;
  },
  caustics(def) {
    const [c, x] = cv(512), R = R0(81);
    x.fillStyle = def.c ?? '#06324a';
    x.fillRect(0, 0, 512, 512);
    x.strokeStyle = 'rgba(120,220,255,0.35)';
    for (let i = 0; i < 140; i++) {
      x.lineWidth = 1 + R() * 3;
      x.beginPath();
      const px = R() * 512, py = R() * 512;
      x.ellipse(px, py, 20 + R() * 40, 10 + R() * 25, R() * Math.PI, 0, Math.PI * (0.6 + R()));
      x.stroke();
    }
    return c;
  },
  sunset() {
    // the Kallang River pier at sunset, where "maybe" became "us"
    const [c, x] = cv(1024, 512);
    const g = x.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#033a4e'); g.addColorStop(0.42, '#b9774a'); g.addColorStop(0.58, '#f0b765');
    g.addColorStop(0.6, '#d9b472'); g.addColorStop(1, '#04121b');
    x.fillStyle = g;
    x.fillRect(0, 0, 1024, 512);
    x.fillStyle = 'rgba(255,214,140,0.9)';
    x.beginPath(); x.arc(620, 300, 46, Math.PI, 0); x.fill();
    for (let i = 0; i < 22; i++) {
      x.fillStyle = `rgba(255,214,140,${0.55 - i * 0.022})`;
      x.fillRect(620 - 60 + i * 2.5 + Math.sin(i) * 6, 312 + i * 9, 120 - i * 5, 3);
    }
    x.fillStyle = 'rgba(4,18,27,0.85)';
    x.fillRect(0, 330, 420, 10);
    for (let i = 0; i < 9; i++) x.fillRect(20 + i * 48, 330, 5, 60);
    x.fillRect(0, 300, 1024, 2);
    return c;
  },
  monogram(def) {
    const [c, x] = cv(512);
    x.fillStyle = def.bg ?? '#033a4e';
    x.fillRect(0, 0, 512, 512);
    x.strokeStyle = '#d9b472';
    x.lineWidth = 3;
    x.beginPath(); x.arc(256, 256, 170, 0, Math.PI * 2); x.stroke();
    x.lineWidth = 1;
    x.beginPath(); x.arc(256, 256, 182, 0, Math.PI * 2); x.stroke();
    x.fillStyle = '#d9b472';
    x.textAlign = 'center';
    x.font = '170px "Instrument Serif", Georgia, serif';
    x.fillText('A&N', 256, 315);
    x.font = '22px "Instrument Sans", Arial, sans-serif';
    x.fillText(def.sub ?? '21 · 08 · 2027', 256, 380);
    return c;
  },
  boarding(def) {
    const [c, x] = cv(1024, 400);
    x.fillStyle = '#f8f3ea';
    x.fillRect(0, 0, 1024, 400);
    x.fillStyle = '#033a4e';
    x.fillRect(0, 0, 1024, 70);
    x.fillStyle = '#d9b472';
    x.font = '34px "Instrument Sans", Arial, sans-serif';
    x.fillText('BOARDING PASS · ' + (def.flight ?? 'AN2108'), 30, 46);
    x.fillStyle = '#033a4e';
    x.font = '120px "Instrument Serif", Georgia, serif';
    x.fillText('SIN', 40, 220);
    x.fillText(def.to ?? 'FOREVER', 380, 220);
    x.font = '60px serif';
    x.fillText('✈', 280, 200);
    x.font = '26px "Instrument Sans", Arial, sans-serif';
    x.fillText('PASSENGERS  ALEEM & NURUL AIN', 40, 300);
    x.fillText('DATE  21 AUG 2027      GATE  CROWNE PLAZA CHANGI', 40, 345);
    x.setLineDash([8, 8]);
    x.strokeStyle = '#033a4e';
    x.beginPath(); x.moveTo(820, 80); x.lineTo(820, 400); x.stroke();
    return c;
  },
  blueprint() {
    const [c, x] = cv(2048, 1024);
    x.fillStyle = '#0d3150';
    x.fillRect(0, 0, 2048, 1024);
    x.strokeStyle = 'rgba(255,255,255,0.07)';
    x.lineWidth = 1.5;
    for (let i = 0; i <= 2048; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 1024); x.moveTo(0, i); x.lineTo(2048, i); x.stroke(); }
    const ink = 'rgba(232,243,252,0.92)', thin = 'rgba(232,243,252,0.55)';
    const X = (v) => 1024 + v * 1310, Y = (v) => 640 - v * 1310; // metres on the 1:200 ship
    const line = (pts, w = 3, col = ink) => { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); pts.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](X(a), Y(b))); x.stroke(); };
    const box = (a, b, d, e, w = 2.5) => line([[a, b], [d, b], [d, e], [a, e], [a, b]], w);
    // hull with its sheer, counter stern and rudder
    x.strokeStyle = ink; x.lineWidth = 4; x.beginPath();
    x.moveTo(X(-0.68), Y(0.125)); x.quadraticCurveTo(X(-0.1), Y(0.1), X(0.68), Y(0.13));
    x.lineTo(X(0.672), Y(0.03)); x.quadraticCurveTo(X(0.668), Y(0), X(0.64), Y(0)); x.lineTo(X(-0.58), Y(0));
    x.lineTo(X(-0.6), Y(0.045)); x.quadraticCurveTo(X(-0.66), Y(0.06), X(-0.68), Y(0.125)); x.stroke();
    line([[-0.61, 0.002], [-0.645, 0.004], [-0.645, 0.055]], 3);
    line([[-0.62, 0.05], [0.673, 0.05]], 2, thin);
    for (const [y, n, a, b] of [[0.092, 78, -0.62, 0.62], [0.078, 78, -0.6, 0.6], [0.064, 40, -0.56, 0.56]]) for (let i = 0; i < n; i++) { x.strokeStyle = thin; x.lineWidth = 1.6; x.beginPath(); x.arc(X(a + ((b - a) * i) / (n - 1)), Y(y), 3.4, 0, 7); x.stroke(); }
    // superstructure, windows, boats
    box(-0.44, 0.106, 0.36, 0.122); box(-0.41, 0.122, 0.345, 0.138); box(-0.4, 0.138, 0.33, 0.153); box(0.25, 0.153, 0.325, 0.172); box(-0.35, 0.153, 0.245, 0.166, 2);
    for (const y of [0.11, 0.126, 0.142]) for (let i = 0; i < 74; i++) { x.strokeStyle = thin; x.lineWidth = 1.4; x.strokeRect(X(-0.39 + i * 0.00975), Y(y + 0.008), 6, 10); }
    for (const b of [0.282, 0.236, 0.19, 0.144, -0.196, -0.242, -0.288, -0.334]) { x.strokeStyle = ink; x.lineWidth = 2; x.beginPath(); x.ellipse(X(b), Y(0.161), 24, 8, 0, 0, Math.PI); x.closePath(); x.stroke(); }
    // funnels and masts
    for (const f of [0.21, 0.062, -0.086, -0.234]) { line([[f - 0.024, 0.166], [f - 0.036, 0.282], [f + 0.012, 0.282], [f + 0.024, 0.166]], 3); line([[f - 0.0332, 0.254], [f + 0.0148, 0.254]], 2.5); line([[f + 0.028, 0.166], [f + 0.016, 0.28]], 1.5, thin); }
    line([[0.47, 0.12], [0.447, 0.365]], 4); line([[-0.472, 0.12], [-0.495, 0.345]], 4);
    line([[0.447, 0.365], [-0.495, 0.345]], 1.5, thin); line([[0.447, 0.365], [0.676, 0.13]], 1.5, thin); line([[-0.495, 0.345], [-0.676, 0.125]], 1.5, thin);
    for (let i = 0; i < 4; i++) { line([[0.456, 0.275], [0.434 - i * 0.012, 0.124]], 1.3, thin); line([[-0.487, 0.262], [-0.456 + i * 0.012, 0.124]], 1.3, thin); }
    // dimension line
    line([[-0.68, -0.05], [0.68, -0.05]], 2, thin);
    for (const e of [-0.68, 0.68]) line([[e, -0.02], [e, -0.065]], 2, thin);
    x.fillStyle = ink; x.textAlign = 'center';
    x.font = '34px "Instrument Sans", Arial, sans-serif';
    x.fillText('882 ft 9 in', 1024, Y(-0.05) + 44);
    x.textAlign = 'left';
    x.font = '76px "Instrument Serif", Georgia, serif';
    x.fillText('R.M.S. Titanic', 132, 910);
    x.textAlign = 'right';
    x.font = '32px "Instrument Sans", Arial, sans-serif';
    x.fillText('Harland & Wolff, Belfast. Yard no. 401. Scale 1:200', 1916, 906);
    return c;
  },
  ost(def) {
    const [c, x] = cv(512);
    const g = x.createLinearGradient(0, 0, 512, 512);
    g.addColorStop(0, def.a ?? '#033a4e'); g.addColorStop(1, def.b ?? '#d9b472');
    x.fillStyle = g;
    x.fillRect(0, 0, 512, 512);
    x.fillStyle = 'rgba(4,18,27,0.85)';
    x.beginPath(); x.arc(256, 230, 150, 0, Math.PI * 2); x.fill();
    x.fillStyle = def.b ?? '#d9b472';
    x.beginPath(); x.arc(256, 230, 40, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#f8f3ea';
    x.textAlign = 'center';
    x.font = '44px "Instrument Serif", Georgia, serif';
    x.fillText(def.title, 256, 440);
    x.font = '22px "Instrument Sans", Arial, sans-serif';
    x.fillText(def.artist, 256, 478);
    return c;
  },
  mountains(def) {
    const [c, x] = cv(1024, 640), R = R0(def.seed ?? 3);
    const g = x.createLinearGradient(0, 0, 0, 640);
    g.addColorStop(0, def.sky ?? '#9fc3d6'); g.addColorStop(1, '#f2efe8');
    x.fillStyle = g; x.fillRect(0, 0, 1024, 640);
    for (let layer = 0; layer < 3; layer++) {
      x.fillStyle = ['#7b93a3', '#4f6b78', '#2c4450'][layer];
      x.beginPath(); x.moveTo(0, 640);
      let y = 300 + layer * 80;
      for (let px = 0; px <= 1024; px += 32) { y += (R() - 0.5) * 70; y = Math.max(150 + layer * 60, Math.min(520, y)); x.lineTo(px, y); }
      x.lineTo(1024, 640); x.fill();
      if (layer === 0) { x.fillStyle = 'rgba(255,255,255,0.7)'; x.fillRect(0, 0, 0, 0); }
    }
    if (def.caption) {
      x.fillStyle = '#f8f3ea';
      x.font = 'italic 38px "Instrument Serif", Georgia, serif';
      x.fillText(def.caption, 40, 600);
    }
    return c;
  },
  abstract(def) {
    const [c, x] = cv(512, 640), R = R0(def.seed ?? 9);
    const cols = def.cols ?? ['#033a4e', '#d9b472', '#efe6d6', '#173d35', '#f4b6c2'];
    x.fillStyle = def.bg ?? '#f8f3ea';
    x.fillRect(0, 0, 512, 640);
    for (let i = 0; i < 7; i++) {
      x.fillStyle = cols[i % cols.length];
      x.globalAlpha = 0.85;
      x.beginPath();
      const px = 60 + R() * 390, py = 60 + R() * 520, r = 40 + R() * 150;
      if (R() < 0.5) x.arc(px, py, r, R() * 6, R() * 6 + Math.PI * (1 + R()));
      else x.ellipse(px, py, r, r * 0.5, R() * 3, 0, Math.PI * 2);
      x.fill();
    }
    x.globalAlpha = 1;
    return c;
  },
  songket(def) {
    // pucuk rebung (bamboo shoot) triangles: growth and new beginnings
    const [c, x] = cv(512);
    x.fillStyle = def.bg ?? '#033a4e';
    x.fillRect(0, 0, 512, 512);
    x.strokeStyle = def.fg ?? '#d9b472';
    x.fillStyle = def.fg ?? '#d9b472';
    x.lineWidth = 2;
    for (let row = 0; row < 4; row++) for (let i = 0; i < 8; i++) {
      const bx = i * 64, by = row * 128;
      x.beginPath(); x.moveTo(bx + 4, by + 124); x.lineTo(bx + 32, by + 8); x.lineTo(bx + 60, by + 124); x.closePath(); x.stroke();
      x.beginPath(); x.moveTo(bx + 18, by + 118); x.lineTo(bx + 32, by + 50); x.lineTo(bx + 46, by + 118); x.closePath(); x.fill();
      x.fillRect(bx + 30, by + 20, 4, 18);
    }
    return c;
  },
  deco(def) {
    // ocean-liner fan motif
    const [c, x] = cv(512);
    x.fillStyle = def.bg ?? '#0f2a35';
    x.fillRect(0, 0, 512, 512);
    x.strokeStyle = def.fg ?? '#c9a25a';
    x.lineWidth = 2;
    for (let row = 0; row < 5; row++) for (let i = -1; i < 5; i++) {
      const cx = i * 128 + (row % 2 ? 64 : 0), cy = row * 128;
      for (let r = 20; r <= 64; r += 11) { x.beginPath(); x.arc(cx + 64, cy + 64, r, Math.PI, 0); x.stroke(); }
    }
    return c;
  },
  splitflap() {
    const [c, x] = cv(1024, 384);
    x.fillStyle = '#0b0d10';
    x.fillRect(0, 0, 1024, 384);
    x.font = 'bold 40px "IBM Plex Mono", monospace';
    const rows = [['TIME', 'FLIGHT', 'DESTINATION', 'STATUS'], ['10:00', 'AN2108', 'FOREVER', 'BOARDING'], ['12:00', 'AN2208', 'HOME', 'ON TIME'], ['--:--', 'AN0001', 'NEW ZEALAND', 'SOON']];
    const xs = [30, 200, 400, 760];
    rows.forEach((r, i) => r.forEach((t, j) => {
      x.fillStyle = i === 0 ? '#8a8f96' : j === 3 ? '#e9c46a' : '#f3f1ea';
      for (let k = 0; k < t.length; k++) {
        if (i > 0) { x.fillStyle = '#1a1d22'; x.fillRect(xs[j] + k * 28 - 2, 70 + i * 80 - 36, 26, 44); x.fillStyle = j === 3 ? '#e9c46a' : '#f3f1ea'; }
        x.fillText(t[k], xs[j] + k * 28, 70 + i * 80);
      }
    }));
    return c;
  },
  player2() {
    const [c, x] = cv(512, 640);
    x.fillStyle = '#0d1b2a';
    x.fillRect(0, 0, 512, 640);
    x.fillStyle = '#f4b6c2';
    x.font = 'bold 54px "IBM Plex Mono", monospace';
    x.textAlign = 'center';
    x.fillText('PLAYER 2', 256, 200);
    x.fillStyle = '#7fe0c9';
    x.fillText('READY', 256, 280);
    x.fillStyle = '#d9b472';
    x.font = '26px "IBM Plex Mono", monospace';
    x.fillText('forever', 256, 340);
    for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) if ((i + j * 3) % 5 === 0) { x.fillStyle = 'rgba(244,182,194,0.25)'; x.fillRect(40 + i * 50, 400 + j * 30, 18, 18); }
    return c;
  },
  laps() {
    const [c, x] = cv(512, 640);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 10; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#f3f1ea'; x.fillRect(i * 64, j * 64, 64, 64); }
    x.fillStyle = 'rgba(17,17,17,0.85)';
    x.fillRect(30, 200, 452, 240);
    x.fillStyle = '#e9c46a';
    x.textAlign = 'center';
    x.font = 'bold 44px "IBM Plex Mono", monospace';
    x.fillText('JB KARTING', 256, 270);
    x.fillStyle = '#f3f1ea';
    x.font = '30px "IBM Plex Mono", monospace';
    x.fillText('P1  ALEEM', 256, 330);
    x.fillText('P2  NURUL  +2 LAPS', 256, 380);
    return c;
  },
  notfound() {
    const [c, x] = cv(640, 400);
    x.fillStyle = '#0d1117';
    x.fillRect(0, 0, 640, 400);
    x.fillStyle = '#7ee787';
    x.font = '30px "IBM Plex Mono", monospace';
    x.fillText('$ curl life --without nurul', 30, 80);
    x.fillStyle = '#ff7b72';
    x.font = 'bold 72px "IBM Plex Mono", monospace';
    x.fillText('404', 30, 190);
    x.fillStyle = '#e6edf3';
    x.font = '30px "IBM Plex Mono", monospace';
    x.fillText('life without you', 30, 250);
    x.fillText('not found', 30, 295);
    return c;
  },
  studs(def) {
    const [c, x] = cv(256);
    x.fillStyle = def.c;
    x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      x.fillStyle = 'rgba(0,0,0,0.25)';
      x.beginPath(); x.arc(i * 32 + 17, j * 32 + 17, 10, 0, Math.PI * 2); x.fill();
      x.fillStyle = shade(def.c, 0.15);
      x.beginPath(); x.arc(i * 32 + 16, j * 32 + 16, 10, 0, Math.PI * 2); x.fill();
    }
    return c;
  },
  windows(def) {
    const [c, x] = cv(256, 512), R = R0(def.seed ?? 5);
    x.fillStyle = def.c ?? '#e8e4dc';
    x.fillRect(0, 0, 256, 512);
    for (let j = 0; j < 32; j++) for (let i = 0; i < 6; i++) {
      x.fillStyle = def.lit ? (R() < 0.45 ? '#ffcf86' : '#1b2430') : (R() < 0.5 ? '#6d7f8c' : '#94a6b2');
      x.fillRect(12 + i * 40, 8 + j * 16, 26, 9);
    }
    return c;
  },
  lava() {
    // the floor is lava (JB, first full-day date): step on the stones only
    const [c, x] = cv(512), R = R0(2108);
    const g = x.createRadialGradient(256, 256, 40, 256, 256, 360);
    g.addColorStop(0, '#ffb23e'); g.addColorStop(0.5, '#e8521c'); g.addColorStop(1, '#7a1408');
    x.fillStyle = g;
    x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 60; i++) {
      x.strokeStyle = `rgba(255,${180 + R() * 60},80,${0.3 + R() * 0.4})`;
      x.lineWidth = 2 + R() * 5;
      x.beginPath();
      let px = R() * 512, py = R() * 512;
      x.moveTo(px, py);
      for (let k = 0; k < 6; k++) { px += (R() - 0.5) * 80; py += (R() - 0.5) * 80; x.lineTo(px, py); }
      x.stroke();
    }
    for (let i = 0; i < 9; i++) {
      const px = 50 + (i % 3) * 160 + R() * 40, py = 50 + Math.floor(i / 3) * 160 + R() * 40;
      x.fillStyle = '#3b3633';
      x.beginPath(); x.ellipse(px, py, 34 + R() * 12, 26 + R() * 10, R() * 3, 0, Math.PI * 2); x.fill();
      x.fillStyle = 'rgba(255,255,255,0.12)';
      x.beginPath(); x.ellipse(px - 6, py - 6, 18, 10, 0.4, 0, Math.PI * 2); x.fill();
    }
    return c;
  },
  starTerrazzo(def) {
    const [c, x] = cv(512), R = R0(2401);
    x.fillStyle = def.c ?? '#0b1c27';
    x.fillRect(0, 0, 512, 512);
    noise(x, 512, 512, 8, R, 2);
    for (let i = 0; i < 700; i++) {
      x.fillStyle = R() < 0.25 ? '#d9b472' : R() < 0.5 ? '#2a4a5a' : R() < 0.8 ? '#16303d' : '#efe6d6';
      x.beginPath();
      x.arc(R() * 512, R() * 512, 0.8 + R() * (R() < 0.08 ? 5 : 2.2), 0, Math.PI * 2);
      x.fill();
    }
    return c;
  },
  limewash(def) {
    // soft, cloudy brushed plaster
    const [c, x] = cv(512), R = R0(def.seed ?? 77);
    x.fillStyle = def.c;
    x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 260; i++) {
      const px = R() * 512, py = R() * 512, r = 30 + R() * 90;
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      const a = 0.01 + R() * 0.018;
      g.addColorStop(0, R() < 0.5 ? `rgba(255,252,244,${a * 1.4})` : `rgba(160,130,95,${a})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g;
      x.fillRect(px - r, py - r, r * 2, r * 2);
    }
    noise(x, 512, 512, 3, R);
    return c;
  },
  travertine(def) {
    // large format tiles with the stone's horizontal banding and pores
    const [c, x] = cv(512), R = R0(def.seed ?? 33), n = def.n ?? 2;
    x.fillStyle = def.grout ?? '#cdbfa8';
    x.fillRect(0, 0, 512, 512);
    const s = 512 / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      x.fillStyle = shade(def.c, (R() - 0.5) * 0.06);
      x.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3);
      for (let k = 0; k < 22; k++) {
        x.fillStyle = `rgba(150,120,85,${0.04 + R() * 0.06})`;
        x.fillRect(i * s + 1.5, j * s + R() * s, s - 3, 1 + R() * 4);
      }
      for (let k = 0; k < 60; k++) {
        x.fillStyle = 'rgba(120,95,65,0.25)';
        x.beginPath();
        x.ellipse(i * s + R() * s, j * s + R() * s, 1 + R() * 3, 0.6 + R(), 0, 0, Math.PI * 2);
        x.fill();
      }
    }
    return c;
  },
  shore() {
    // calm abstract shoreline: sky, sea-glass water, a line of foam, sand
    const [c, x] = cv(1024, 512), R = R0(8);
    const g = x.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#e9e4da'); g.addColorStop(0.42, '#dfe3dc');
    g.addColorStop(0.43, '#a9c2bb'); g.addColorStop(0.6, '#8fb0aa');
    g.addColorStop(0.61, '#f3efe6'); g.addColorStop(0.64, '#e6d8bf'); g.addColorStop(1, '#d6c19e');
    x.fillStyle = g;
    x.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 900; i++) {
      x.fillStyle = `rgba(255,255,255,${R() * 0.25})`;
      x.fillRect(R() * 1024, 220 + R() * 90, 10 + R() * 40, 1);
    }
    x.strokeStyle = 'rgba(255,255,255,0.8)';
    x.lineWidth = 3;
    x.beginPath();
    for (let px = 0; px <= 1024; px += 16) x.lineTo(px, 312 + Math.sin(px * 0.012) * 6 + Math.sin(px * 0.05) * 2);
    x.stroke();
    noise(x, 1024, 512, 6, R, 2);
    return c;
  },
  zellij(def) {
    // star-and-cross tiling, every piece cut by hand: slightly uneven, slightly different
    const N = 1024, [c, x] = cv(N), R = R0(def.seed ?? 14), n = def.n ?? 4, P = N / n, r = P / 2, g = def.grout ?? '#d8c7a4';
    const [A, B, C, D, E] = def.cols ?? ['#0d4a58', '#b4583a', '#e9dcc0', '#d09a45', '#16606c'];
    const poly = (pts, fill, w = 3) => { x.beginPath(); pts.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](a, b)); x.closePath(); x.fillStyle = shade(fill, (R() - 0.5) * 0.16); x.fill(); x.strokeStyle = g; x.lineWidth = w; x.stroke(); };
    const star = (cx, cy, q, k = 0.7654, rot = 0) => Array.from({ length: 16 }, (_, i) => { const a = (i * Math.PI) / 8 + rot, d = i % 2 ? q * k : q; return [cx + Math.cos(a) * d, cy + Math.sin(a) * d]; });
    x.fillStyle = g; x.fillRect(0, 0, N, N);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      // the cross between four stars, in four arms and a middle
      const cx = (i + 0.5) * P + r, cy = (j + 0.5) * P + r;
      for (const [ox, oy] of [[0, 0], [-N, 0], [0, -N], [-N, -N]]) {
        const X = cx + ox, Y = cy + oy;
        if (X < -P || Y < -P) continue;
        for (let k = 0; k < 4; k++) {
          const t = (k * Math.PI) / 2, p = (a, b) => [X + Math.cos(t) * a - Math.sin(t) * b, Y + Math.sin(t) * a + Math.cos(t) * b], q = r * 0.2929;
          poly([p(q, -q), p(r * 0.72, -r * 0.29), p(r, 0), p(r * 0.72, r * 0.29), p(q, q)], C);
        }
        poly([[X - r * 0.2929, Y - r * 0.2929], [X + r * 0.2929, Y - r * 0.2929], [X + r * 0.2929, Y + r * 0.2929], [X - r * 0.2929, Y + r * 0.2929]], D);
        poly([[X, Y - r * 0.2], [X + r * 0.2, Y], [X, Y + r * 0.2], [X - r * 0.2, Y]], E, 2);
      }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const cx = (i + 0.5) * P, cy = (j + 0.5) * P, a = (i + j) % 2 ? A : B, b = (i + j) % 2 ? D : A, S = star(cx, cy, r);
      poly(S, a);
      for (let k = 0; k < 8; k++) { const o = S[k * 2], l = S[(k * 2 + 15) % 16], h = S[k * 2 + 1], q = star(cx, cy, r * 0.62)[k * 2]; poly([l, o, h, q], a, 2.5); }
      poly(star(cx, cy, r * 0.62, 0.7654, Math.PI / 8), C);
      poly(star(cx, cy, r * 0.46, 0.7654), b);
      poly(star(cx, cy, r * 0.2, 0.7654, Math.PI / 8), C, 2);
    }
    noise(x, N, N, 9, R, 2);
    return c;
  },
  persian(def) {
    // wool rug: a quarter is drawn once and mirrored, as they are woven
    const W = 2048, H = 1640, w = W / 2, h = H / 2, [q, x] = cv(w, h), R = R0(def.seed ?? 27);
    const [field, navy, cream, gold, olive, rust] = def.cols ?? ['#7c2f20', '#15303a', '#e2cfa6', '#c48d3e', '#6a6839', '#a4492c'];
    const dot = (a, b, r, f) => { x.fillStyle = f; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); };
    const flower = (a, b, r, f, m, n = 6) => { for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2 + 0.3; dot(a + Math.cos(t) * r * 0.62, b + Math.sin(t) * r * 0.62, r * 0.42, f); } dot(a, b, r * 0.36, m); dot(a, b, r * 0.15, navy); };
    const leaf = (a, b, t, l, f) => { x.save(); x.translate(a, b); x.rotate(t); x.fillStyle = f; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * 0.5, -l * 0.34, l, 0); x.quadraticCurveTo(l * 0.5, l * 0.34, 0, 0); x.fill(); x.restore(); };
    const palm = (a, b, r, t) => { x.save(); x.translate(a, b); x.rotate(t); for (const [k, f] of [[1, gold], [0.78, rust], [0.52, cream], [0.3, navy]]) { x.fillStyle = f; x.beginPath(); x.moveTo(0, r * k); x.bezierCurveTo(-r * k * 1.1, r * k * 0.4, -r * k * 0.7, -r * k * 0.7, 0, -r * k * 1.15); x.bezierCurveTo(r * k * 0.7, -r * k * 0.7, r * k * 1.1, r * k * 0.4, 0, r * k); x.fill(); } x.restore(); };
    x.fillStyle = field; x.fillRect(0, 0, w, h);
    // field: small flowers and leaves on a lattice
    for (let j = 0; j < 9; j++) for (let i = 0; i < 11; i++) {
      const a = 235 + i * 96 + (j % 2) * 48, b = 235 + j * 78;
      x.strokeStyle = 'rgba(226,207,166,0.28)'; x.lineWidth = 3;
      x.beginPath(); x.moveTo(a - 48, b); x.quadraticCurveTo(a - 10, b - 32, a, b - 39); x.quadraticCurveTo(a + 14, b - 28, a + 48, b); x.stroke();
      flower(a, b, 15, (i + j) % 3 ? gold : cream, rust);
      for (const [dx, dy, t] of [[24, -14, -0.6], [-24, -14, 3.7], [24, 14, 0.6], [-24, 14, 2.5]]) leaf(a + dx, b + dy, t, 22, (i * 2 + j) % 4 ? olive : navy);
    }
    // corner piece and centre medallion, stepped outlines one inside the other
    const lobes = (cx, cy, rx, ry, f, n = 12, d = 0.075) => { x.fillStyle = f; x.beginPath(); for (let i = 0; i <= 240; i++) { const t = (i / 240) * Math.PI * 2, k = 1 + d * Math.abs(Math.sin((t * n) / 2)) * 1.6 - d; x.lineTo(cx + Math.cos(t) * rx * k, cy + Math.sin(t) * ry * k); } x.fill(); };
    for (const [cx, cy, s] of [[200, 200, 0.86], [w, h, 1.12]]) for (const [k, f] of [[1, cream], [0.965, navy], [0.74, gold], [0.715, rust], [0.46, cream], [0.43, navy], [0.2, gold]]) lobes(cx, cy, 390 * s * k, 300 * s * k, f);
    for (const [cx, cy, s, a0, a1] of [[200, 200, 0.86, 0, Math.PI / 2], [w, h, 1.12, Math.PI, Math.PI * 1.5]]) {
      for (let i = 0; i <= 6; i++) { const t = a0 + ((a1 - a0) * i) / 6; palm(cx + Math.cos(t) * 330 * s, cy + Math.sin(t) * 254 * s, 27, t + Math.PI / 2); leaf(cx + Math.cos(t + 0.13) * 330 * s, cy + Math.sin(t + 0.13) * 254 * s, t + 1.2, 30, olive); }
      for (let i = 0; i <= 4; i++) { const t = a0 + ((a1 - a0) * i) / 4; flower(cx + Math.cos(t) * 228 * s, cy + Math.sin(t) * 176 * s, 24, cream, gold, 8); }
    }
    // borders: guard stripes either side of a dark band of palmettes on a vine
    const band = (a, b, f) => { x.fillStyle = f; x.fillRect(a, a, w, b - a); x.fillRect(a, a, b - a, h); };
    band(0, 14, navy); band(14, 40, cream); band(40, 48, rust); band(48, 158, navy); band(158, 166, rust); band(166, 192, gold); band(192, 200, navy);
    for (const [a, f, m, s] of [[27, rust, navy, 26], [179, navy, cream, 26]]) for (let i = 0; i * s < W; i++) { const p = a + i * s; for (const [u, v] of [[p, a], [a, p]]) { x.save(); x.translate(u, v); x.rotate(Math.PI / 4); x.fillStyle = f; x.fillRect(-6, -6, 12, 12); x.fillStyle = m; x.fillRect(-2, -2, 4, 4); x.restore(); } }
    const run = (n, put) => { for (let i = 0; i < n; i++) put(i); };
    for (const turn of [0, 1]) {
      const L = turn ? h : w, at = (s, o) => (turn ? [103 + o, s] : [s, 103 + o]);
      x.strokeStyle = gold; x.lineWidth = 5; x.beginPath();
      for (let s = 103; s <= L + 20; s += 6) x.lineTo(...at(s, Math.sin(((s - 103) / 128) * Math.PI) * 30));
      x.stroke();
      run(Math.ceil(L / 128) + 1, (i) => { const s = 103 + i * 128; if (i) flower(...at(s, 0), 25, i % 2 ? rust : cream, gold, 8); const [a, b] = at(s + 64, (i % 2 ? -1 : 1) * 6); palm(a, b, 31, turn ? (i % 2 ? Math.PI / 2 : -Math.PI / 2) : i % 2 ? Math.PI : 0); });
    }
    palm(103, 103, 40, -Math.PI / 4);
    const [c, y] = cv(W, H);
    for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { y.save(); y.translate(a < 0 ? W : 0, b < 0 ? H : 0); y.scale(a, b); y.drawImage(q, 0, 0); y.restore(); }
    // the dye lots change as the weaver goes
    for (let s = 0; s < W; s += 26) { y.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,235,200'},${R() * 0.055})`; y.fillRect(s, 0, 26, H); }
    noise(y, W, H, 20, R, 2);
    return c;
  },
  kilim(def) {
    // flat-woven bands: plain stripes between rows of diamonds and teeth
    const [c, x] = cv(1024), R = R0(def.seed ?? 6), P = def.cols ?? ['#e6d6b8', '#7c3a22', '#1d3b40', '#c48d3e'], [bg, a, b, d] = P;
    x.fillStyle = bg; x.fillRect(0, 0, 1024, 1024);
    const H = 1024 / (def.n ?? 2);
    for (let y0 = 0; y0 < 1024; y0 += H) {
      const u = H / 512, bar = (y, h, f) => { x.fillStyle = f; x.fillRect(0, y0 + y * u, 1024, h * u); };
      bar(24, 10, a); bar(46, 4, a); bar(126, 6, b); bar(136, 40, d); bar(180, 6, b); bar(262, 4, a); bar(278, 10, a); bar(360, 72, a); bar(352, 4, b); bar(436, 4, b);
      for (let i = 0; i < 32; i++) {
        const s = i * 32;
        x.fillStyle = b; x.beginPath(); x.moveTo(s, y0 + 90 * u); x.lineTo(s + 16, y0 + 72 * u); x.lineTo(s + 32, y0 + 90 * u); x.lineTo(s + 16, y0 + 108 * u); x.fill();
        x.fillStyle = bg; x.beginPath(); x.moveTo(s + 10, y0 + 90 * u); x.lineTo(s + 16, y0 + 83 * u); x.lineTo(s + 22, y0 + 90 * u); x.lineTo(s + 16, y0 + 97 * u); x.fill();
        x.fillStyle = bg; x.beginPath(); x.moveTo(s, y0 + 174 * u); x.lineTo(s + 16, y0 + 140 * u); x.lineTo(s + 32, y0 + 174 * u); x.fill();
      }
      for (let i = 0; i < 16; i++) {
        const s = i * 64 + 32, m = y0 + 396 * u;
        for (const [k, f] of [[1, bg], [0.66, b], [0.34, d]]) { x.fillStyle = f; x.beginPath(); x.moveTo(s - 28 * k, m); x.lineTo(s, m - 30 * u * k); x.lineTo(s + 28 * k, m); x.lineTo(s, m + 30 * u * k); x.fill(); }
        x.fillStyle = a; for (let e = 0; e < 3; e++) x.fillRect(s - 20 + e * 16, y0 + 214 * u, 8, 26 * u);
      }
    }
    for (let i = 0; i < 1024; i += 4) { x.fillStyle = `rgba(0,0,0,${0.03 + R() * 0.05})`; x.fillRect(0, i, 1024, 1.6); }
    noise(x, 1024, 1024, 14, R, 2);
    return c;
  },
  berber(def) {
    // cream wool with a hand-drawn net of diamonds
    const [c, x] = cv(1024, 1280), R = R0(def.seed ?? 19), ink = def.ink ?? '#4a3226';
    x.fillStyle = def.c ?? '#ece0c9'; x.fillRect(0, 0, 1024, 1280);
    x.lineCap = 'round';
    const P = 256, Q = 320;
    const wob = (a, b, d, e, w, col) => { x.strokeStyle = col; for (let k = 0; k < 3; k++) { x.lineWidth = w * (0.5 + R() * 0.4); x.beginPath(); for (let i = 0; i <= 12; i++) { const t = i / 12; x.lineTo(a + (d - a) * t + (R() - 0.5) * 7, b + (e - b) * t + (R() - 0.5) * 7); } x.stroke(); } };
    for (let i = -1; i <= 4; i++) for (let j = -1; j <= 4; j++) {
      const X = i * P + P / 2, Y = j * Q + Q / 2;
      wob(X, Y - Q / 2, X + P / 2, Y, 13, ink); wob(X + P / 2, Y, X, Y + Q / 2, 13, ink); wob(X, Y + Q / 2, X - P / 2, Y, 13, ink); wob(X - P / 2, Y, X, Y - Q / 2, 13, ink);
      const f = (i + j * 2) % 3 === 0 ? def.dot ?? '#b4583a' : ink;
      wob(X - 26, Y, X, Y - 34, 8, f); wob(X, Y - 34, X + 26, Y, 8, f); wob(X + 26, Y, X, Y + 34, 8, f); wob(X, Y + 34, X - 26, Y, 8, f);
    }
    for (let i = 0; i < 5200; i++) { x.fillStyle = R() < 0.5 ? 'rgba(255,250,236,0.35)' : 'rgba(90,64,40,0.10)'; x.fillRect(R() * 1024, R() * 1280, 2 + R() * 3, 6 + R() * 10); }
    noise(x, 1024, 1280, 16, R, 2);
    return c;
  },
  tapestry() {
    // the ship under the Summer Triangle, in wool: Vega, Altair and Deneb over a full moon
    const W = 1800, H = 1200, [c, x] = cv(W, H), R = R0(1912);
    const night = '#122630', cream = '#ead9b5', gold = '#cf9a48', rust = '#a94d30', teal = '#1d5b66', mist = '#7fa39b', dark = '#241a17';
    x.fillStyle = rust; x.fillRect(0, 0, W, H);
    x.fillStyle = night; x.fillRect(64, 64, W - 128, H - 128);
    x.save(); x.beginPath(); x.rect(64, 64, W - 128, H - 128); x.clip();
    // moon, with the maria stitched in
    x.fillStyle = '#d98a55'; x.beginPath(); x.arc(420, 360, 172, 0, 7); x.fill();
    x.fillStyle = '#c3683f'; for (const [a, b, r] of [[360, 320, 46], [455, 420, 58], [480, 300, 26], [330, 430, 24]]) { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); }
    x.strokeStyle = cream; x.lineWidth = 7; x.setLineDash([16, 12]); x.beginPath(); x.arc(420, 360, 196, 0, 7); x.stroke(); x.setLineDash([]);
    const star = (a, b, r, f, n = 8) => { x.fillStyle = f; x.beginPath(); for (let i = 0; i < n * 2; i++) { const t = (i * Math.PI) / n - Math.PI / 2, d = i % 2 ? r * 0.42 : r; x.lineTo(a + Math.cos(t) * d, b + Math.sin(t) * d); } x.fill(); };
    for (let i = 0; i < 74; i++) { const a = 90 + R() * (W - 180), b = 90 + R() * 520; if (Math.hypot(a - 420, b - 360) > 230) star(a, b, 5 + R() * 9, R() < 0.6 ? cream : gold, 4); }
    const V = [860, 210], A = [1500, 470], D = [1310, 150];
    x.strokeStyle = gold; x.lineWidth = 5; x.setLineDash([18, 14]); x.beginPath(); x.moveTo(...V); x.lineTo(...D); x.lineTo(...A); x.closePath(); x.stroke(); x.setLineDash([]);
    for (const [p, r] of [[V, 46], [A, 42], [D, 34]]) { star(...p, r, gold); star(...p, r * 0.6, cream); }
    // dunes, then the sea in rolling bands
    const roll = (y, amp, len, ph, f) => { x.fillStyle = f; x.beginPath(); x.moveTo(0, H); for (let a = 0; a <= W; a += 12) x.lineTo(a, y + Math.sin((a / len) * Math.PI * 2 + ph) * amp); x.lineTo(W, H); x.fill(); };
    roll(700, 46, 1500, 2.2, '#8a5232'); roll(742, 30, 1100, 0.4, gold);
    roll(800, 7, 210, 0, teal);
    // the ship
    x.save(); x.translate(910, 806);
    x.fillStyle = dark; x.beginPath(); x.moveTo(-560, -92); x.lineTo(560, -100); x.lineTo(520, 44); x.lineTo(-500, 44); x.quadraticCurveTo(-545, 0, -560, -92); x.fill();
    x.fillStyle = rust; x.fillRect(-506, 18, 1028, 30);
    x.fillStyle = cream; x.fillRect(-400, -134, 760, 40); x.fillRect(-352, -170, 660, 34);
    x.fillStyle = gold; for (let i = 0; i < 46; i++) { x.beginPath(); x.arc(-520 + i * 23, -58, 4.6, 0, 7); x.fill(); }
    x.fillStyle = teal; for (let i = 0; i < 36; i++) x.fillRect(-388 + i * 20.6, -124, 9, 17);
    for (const f of [-262, -106, 50, 206]) { x.fillStyle = gold; x.beginPath(); x.moveTo(f - 32, -168); x.lineTo(f + 32, -168); x.lineTo(f + 20, -318); x.lineTo(f - 44, -318); x.fill(); x.fillStyle = dark; x.beginPath(); x.moveTo(f - 41, -290); x.lineTo(f + 22.4, -290); x.lineTo(f + 20, -330); x.lineTo(f - 44, -330); x.fill(); }
    x.strokeStyle = cream; x.lineWidth = 5; for (const [a, b] of [[-452, -392], [420, -392]]) { x.beginPath(); x.moveTo(a, -94); x.lineTo(a - 12, b); x.stroke(); }
    x.lineWidth = 2.4; x.beginPath(); x.moveTo(-464, -390); x.lineTo(408, -390); x.moveTo(-464, -390); x.lineTo(-556, -94); x.moveTo(408, -390); x.lineTo(556, -102); x.stroke();
    x.restore();
    for (const [y, f, l, amp, ph] of [[850, '#17505b', 190, 13, 1], [902, mist, 176, 13, 2.4], [930, teal, 176, 13, 2.4], [986, cream, 160, 12, 0.6], [1006, '#17505b', 160, 12, 0.6], [1066, gold, 150, 10, 3], [1084, night, 150, 10, 3]]) roll(y, amp, l, ph, f);
    x.restore();
    // border of bamboo shoots, as on songket
    x.strokeStyle = cream; x.lineWidth = 6; x.strokeRect(64, 64, W - 128, H - 128); x.lineWidth = 3; x.strokeRect(10, 10, W - 20, H - 20);
    const tri = (a, b, s, t) => { x.save(); x.translate(a, b); x.rotate(t); x.fillStyle = cream; x.beginPath(); x.moveTo(-s, 20); x.lineTo(0, -20); x.lineTo(s, 20); x.fill(); x.fillStyle = night; x.beginPath(); x.moveTo(-s * 0.45, 17); x.lineTo(0, -4); x.lineTo(s * 0.45, 17); x.fill(); x.restore(); };
    for (let a = 86; a < W - 70; a += 38.8) { tri(a, 38, 15, 0); tri(a, H - 38, 15, Math.PI); }
    for (let b = 86; b < H - 70; b += 38.5) { tri(38, b, 15, -Math.PI / 2); tri(W - 38, b, 15, Math.PI / 2); }
    for (let i = 0; i < H; i += 5) { x.fillStyle = `rgba(0,0,0,${0.05 + R() * 0.07})`; x.fillRect(0, i, W, 2); }
    for (let i = 0; i < W; i += 7) { x.fillStyle = `rgba(255,240,210,${R() * 0.05})`; x.fillRect(i, 0, 2, H); }
    noise(x, W, H, 16, R, 2);
    return c;
  },
  arches(def) {
    // a courtyard in flat shapes: arches inside arches, a stair, a low sun over water
    const W = 1024, H = 1280, [c, x] = cv(W, H), R = R0(def.seed ?? 44);
    const [paper, clay, sand, teal, gold, dusk] = ['#efe3cc', '#b45c3c', '#dcbf92', '#1d5661', '#d19a4a', '#7d3d29'];
    x.fillStyle = paper; x.fillRect(0, 0, W, H);
    const arch = (cx, base, w, h, f) => { x.fillStyle = f; x.beginPath(); x.moveTo(cx - w / 2, base); x.lineTo(cx - w / 2, base - h + w / 2); x.arc(cx, base - h + w / 2, w / 2, Math.PI, 0); x.lineTo(cx + w / 2, base); x.fill(); };
    arch(640, 1280, 760, 1180, sand); arch(640, 1280, 610, 1070, clay); arch(640, 1280, 450, 950, dusk); arch(640, 1280, 300, 820, paper);
    x.save(); x.beginPath(); x.moveTo(490, 1280); x.lineTo(490, 610); x.arc(640, 610, 150, Math.PI, 0); x.lineTo(790, 1280); x.clip();
    x.fillStyle = gold; x.beginPath(); x.arc(660, 700, 84, 0, 7); x.fill();
    x.fillStyle = teal; x.fillRect(480, 760, 330, 540); x.fillStyle = 'rgba(239,227,204,0.55)'; for (let i = 0; i < 9; i++) x.fillRect(660 - 70 + i * 6, 776 + i * 22, 140 - i * 12, 5);
    x.fillStyle = '#17323a'; x.fillRect(560, 738, 96, 22); for (let i = 0; i < 4; i++) x.fillRect(572 + i * 20, 714, 9, 26);
    x.restore();
    for (let i = 0; i < 7; i++) { x.fillStyle = i % 2 ? sand : paper; x.fillRect(0, 1280 - (i + 1) * 62, 470 - i * 62, 62); x.fillStyle = 'rgba(80,40,20,0.14)'; x.fillRect(0, 1280 - (i + 1) * 62, 470 - i * 62, 7); }
    arch(170, 850, 190, 420, teal); arch(170, 850, 130, 350, gold);
    noise(x, W, H, 18, R, 3);
    return c;
  },
  sea() {
    const [c, x] = cv(512), R = R0(91);
    x.fillStyle = '#2f6f86';
    x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 1400; i++) {
      x.fillStyle = `rgba(255,255,255,${R() * 0.18})`;
      x.fillRect(R() * 512, R() * 512, 6 + R() * 14, 1);
    }
    return c;
  },
};

export function makeCanvas(def) {
  const t = typeof def.tex === 'string' ? { k: def.tex } : def.tex;
  const fn = recipes[t.k];
  if (!fn) return null;
  return fn({ c: def.c ?? '#888888', ...t });
}
