// Where you can walk: a grid over the flat, routes across it, and collisions.
const CELL = 0.08;
export const BODY = 0.21;
const PX = 0.0112, OX = 345, OY = 380;
export const toM = (px, py) => [(px - OX) * PX, (py - OY) * PX];
export const toPx = (x, z) => [x / PX + OX, z / PX + OY];

export class Nav {
  constructor(data) {
    this.colliders = data.colliders;
    this.open = new Set();
    this.areas = [...data.floors.map((f) => f.r), ...data.gaps].map((r) => [...toM(r[0], r[1]), ...toM(r[2], r[3])]);
    this.w = Math.ceil(14.2 / CELL);
    this.h = Math.ceil(9.6 / CELL);
    this.build();
  }

  active(c) { return !(c[5] && this.open.has(c[5])); }

  build() {
    const g = (this.grid = new Uint8Array(this.w * this.h));
    for (const [x0, z0, x1, z1] of this.areas) this.fill(g, x0 - 0.02, z0 - 0.02, x1 + 0.02, z1 + 0.02, 1);
    for (const c of this.colliders) if (this.active(c)) this.fill(g, c[0] - BODY, c[1] - BODY, c[2] + BODY, c[3] + BODY, 0);
  }

  fill(g, x0, z0, x1, z1, v) {
    const a = Math.max(0, Math.ceil(x0 / CELL - 0.5)), b = Math.min(this.w - 1, Math.floor(x1 / CELL - 0.5));
    const c = Math.max(0, Math.ceil(z0 / CELL - 0.5)), d = Math.min(this.h - 1, Math.floor(z1 / CELL - 0.5));
    for (let j = c; j <= d; j++) g.fill(v, j * this.w + a, j * this.w + b + 1);
  }

  cell(x, z) { return [Math.floor(x / CELL), Math.floor(z / CELL)]; }
  free(i, j) { return i >= 0 && j >= 0 && i < this.w && j < this.h && this.grid[j * this.w + i] === 1; }

  // Nearest walkable point to (x, z), or null when there is none within reach.
  near(x, z, reach = 0.9, within = null) {
    const [ci, cj] = this.cell(x, z), R = Math.ceil(reach / CELL);
    let best = null, bd = Infinity;
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const d = i * i + j * j;
      if (d < bd && d <= R * R && this.free(ci + i, cj + j) && (!within || within((ci + i + 0.5) * CELL, (cj + j + 0.5) * CELL))) { bd = d; best = [ci + i, cj + j]; }
    }
    return best && (bd === 0 ? [x, z] : [(best[0] + 0.5) * CELL, (best[1] + 0.5) * CELL]);
  }

  // A* route as a short list of corner points, or null.
  route(x0, z0, x1, z1) {
    const a = this.near(x0, z0), b = this.near(x1, z1);
    if (!a || !b) return null;
    const W = this.w, [si, sj] = this.cell(...a), [ti, tj] = this.cell(...b);
    const start = sj * W + si, goal = tj * W + ti, n = W * this.h;
    const cost = new Float32Array(n).fill(Infinity), from = new Int32Array(n).fill(-1), heap = [[0, start]];
    cost[start] = 0;
    const push = (e) => { heap.push(e); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) { heap[0] = last; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[i], heap[c]] = [heap[c], heap[i]]; i = c; } }
      return top;
    };
    while (heap.length) {
      const [f, k] = pop();
      if (k === goal) break;
      const i = k % W, j = (k / W) | 0;
      if (f > cost[k] + Math.hypot(i - ti, j - tj) + 1e-3) continue;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const a2 = i + di, b2 = j + dj;
        if (!this.free(a2, b2) || (di && dj && !(this.free(i + di, j) && this.free(i, j + dj)))) continue;
        const q = b2 * W + a2, c = cost[k] + (di && dj ? 1.4142 : 1);
        if (c < cost[q] - 1e-4) { cost[q] = c; from[q] = k; push([c + Math.hypot(a2 - ti, b2 - tj), q]); }
      }
    }
    if (goal !== start && from[goal] < 0) return null;
    const pts = [];
    for (let k = goal; k >= 0; k = from[k]) { pts.push([((k % W) + 0.5) * CELL, (((k / W) | 0) + 0.5) * CELL]); if (k === start) break; }
    pts.reverse();
    pts[pts.length - 1] = b;
    // pull the string tight
    const out = [a];
    let i = 0;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      while (j > i + 1 && !this.clear(pts[i], pts[j])) j--;
      out.push(pts[j]);
      i = j;
    }
    return out;
  }

  clear(a, b) {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (CELL * 0.5));
    for (let i = 1; i < n; i++) if (!this.free(...this.cell(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n))) return false;
    return true;
  }

  // Where a tap lands: the floor it points at, or just in front of whatever hides it.
  aim(o, d) {
    if (d.y > -0.02) return null;
    let t = Math.min(-o.y / d.y, 14), hit = false;
    for (const c of this.colliders) {
      if (!this.active(c)) continue;
      let a = 0, b = t;
      for (const [p, v, lo, hi] of [[o.x, d.x, c[0], c[2]], [o.z, d.z, c[1], c[3]], [o.y, d.y, 0, c[4]]]) {
        if (Math.abs(v) < 1e-6) { if (p < lo || p > hi) b = -1; continue; }
        const m = (lo - p) / v, n = (hi - p) / v;
        a = Math.max(a, Math.min(m, n));
        b = Math.min(b, Math.max(m, n));
      }
      if (b > a && a < t && a > 0.02) { t = a; hit = true; }
    }
    return this.near(o.x + d.x * t, o.z + d.z * t, hit ? 1.7 : 0.9); // the middle of a big bed is far from the floor
  }

  // Pushes a walker out of furniture and walls.
  collide(p) {
    for (let k = 0; k < 3; k++) for (const c of this.colliders) {
      if (!this.active(c)) continue;
      const nx = Math.max(c[0], Math.min(p.x, c[2])), nz = Math.max(c[1], Math.min(p.z, c[3]));
      const dx = p.x - nx, dz = p.z - nz, d2 = dx * dx + dz * dz;
      if (d2 >= BODY * BODY) continue;
      if (d2 > 1e-9) { const d = Math.sqrt(d2), s = (BODY - d) / d; p.x += dx * s; p.z += dz * s; } else {
        const l = p.x - c[0], r = c[2] - p.x, u = p.z - c[1], b = c[3] - p.z, m = Math.min(l, r, u, b);
        if (m === l) p.x = c[0] - BODY; else if (m === r) p.x = c[2] + BODY; else if (m === u) p.z = c[1] - BODY; else p.z = c[3] + BODY;
      }
    }
  }
}
