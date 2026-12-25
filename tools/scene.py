"""Builds a design in Blender, renders its stills, and bakes its light for the
website's walkthrough.

    blender -b --factory-startup -P tools/scene.py -- d5 --stills [--only hero,living] [--night]
    blender -b --factory-startup -P tools/scene.py -- d5 --bake [--size 4096] [--quality 0.3]
    blender -b --factory-startup -P tools/scene.py -- d5 --save

Reads build/d5.json (tools/export.mjs), build/mats_d5.json + textures/
(tools/textures.py), build/shots.json and the scans in build/assets/.
Stills go to build/stills/, bakes to build/bake/ for tools/pack.mjs.
Everything is built y-up like the website and turned z-up at the end.
"""
import json
import math
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
import geometry as G  # noqa: E402

B = os.path.join(ROOT, 'build')
UP = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)  # (x, y, z) -> (x, -z, y)
PX, OX, OY, H = 0.0112, 345, 380, 2.65
WM = lambda px, py: ((px - OX) * PX, (py - OY) * PX)
T0 = time.time()


def log(*a):
    print('>>', f'{time.time() - T0:5.1f}s', *a, flush=True)


def hexlin(h, a=None):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    c = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return tuple(c) if a is None else (*c, a)


# ------------------------------------------------------------------ scans

ASSETS = {}
BUDGET = {'pachira_aquatica_01': 15000, 'calathea_orbifolia_01': 7000, 'anthurium_botany_01': 9000, 'potted_plant_04': 5000,
          'dry_branches_medium_01': 1800, 'wicker_basket_01': 5000, 'wicker_basket_02': 4500, 'wooden_bowl_01': 1500}


def scan(src, nodes, still):
    """Returns the parts of a scanned model: [(own material, part)], base at the origin."""
    k = (src, nodes)
    if k in ASSETS:
        return ASSETS[k]
    d = os.path.join(B, 'assets', src)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(d, next(f for f in os.listdir(d) if f.endswith('.gltf'))))
    new = [o for o in bpy.data.objects if o not in before]
    ms = [o for o in new if o.type == 'MESH']
    pick = [o for o in ms if nodes == '*' or o.name.split('.')[0].endswith(nodes)]
    total = sum(len(o.data.loop_triangles) or sum(len(p.vertices) - 2 for p in o.data.polygons) for o in pick)
    want = BUDGET.get(src, 2200) * (2.5 if still else 1)
    out = []
    dg = bpy.context.evaluated_depsgraph_get()
    cluster = nodes == '*' and src in ('calathea_orbifolia_01', 'anthurium_botany_01')
    for i, o in enumerate(pick):
        if total > want:
            m = o.modifiers.new('d', 'DECIMATE')
            m.ratio = want / total
            dg.update()
        me = o.evaluated_get(dg).to_mesh()
        me.calc_loop_triangles()
        nl = len(me.loops)
        v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v)
        li = np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', li)
        nn = np.empty(nl * 3, np.float32); me.corner_normals.foreach_get('vector', nn)
        uv = np.zeros(nl * 2, np.float32)
        if me.uv_layers:
            me.uv_layers[0].uv.foreach_get('vector', uv)
        tl = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', tl)
        mi = np.empty(len(me.loop_triangles), np.int32); me.loop_triangles.foreach_get('material_index', mi)
        M = np.array(o.matrix_world)
        v = v.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
        nn = nn.reshape(-1, 3) @ np.linalg.inv(M[:3, :3])
        v, nn = v @ UP, nn @ UP  # back to y-up
        if cluster:  # variants stand side by side in the file: gather them into one plant
            lo = v[:, 1].min()
            c = v[v[:, 1] < lo + 0.03].mean(0)
            a = i * 2.4
            v = v - [c[0], lo, c[2]] + [math.cos(a) * 0.05, 0, math.sin(a) * 0.05]
            r = np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]])
            v, nn = v @ r.T, nn @ r.T
        for s in range(len(o.material_slots)):
            t = tl.reshape(-1, 3)[mi == s]
            if not len(t):
                continue
            u, inv = np.unique(t.ravel(), return_inverse=True)
            out.append((o.material_slots[s].material.name.split('.')[0], dict(v=v[li[u]], n=nn[u], uv=uv.reshape(-1, 2)[u], f=inv.reshape(-1, 3))))
    allv = np.concatenate([p['v'] for _, p in out])
    lo, hi = allv.min(0), allv.max(0)
    base = allv[allv[:, 1] < lo[1] + 0.06 * (hi[1] - lo[1])].mean(0)
    for _, p in out:
        p['v'] = p['v'] - [base[0], lo[1], base[2]]
    for o in new:
        bpy.data.objects.remove(o)
    ASSETS[k] = (out, hi - lo)
    return ASSETS[k]


# ------------------------------------------------------------------ cats

CAT_POSES = {
    # (x, y, z, radii...) ellipsoids, merged and smoothed
    'curl': [(-0.02, .075, .02, .125, .075, .115), (.075, .07, -.03, .075, .065, .085), (-.10, .065, -.02, .07, .06, .08), (.03, .06, -.085, .075, .05, .05),
             (.115, .062, .062, .052, .046, .047), (.152, .052, .078, .024, .02, .022), (.05, .035, .115, .06, .028, .03),
             (.10, .108, .045, .013, .022, .010), (.125, .104, .085, .013, .022, .010)] +
            [(-.09 + .20 * t - .02, .03, .10 + .035 * math.sin(3 * t), .024 - .006 * t, .023 - .006 * t, .024 - .006 * t) for t in np.linspace(0, 1, 12)],
    'loaf': [(-.05, .085, 0, .13, .085, .082), (.05, .08, 0, .08, .075, .072), (.115, .145, 0, .054, .048, .05), (.158, .135, 0, .022, .018, .02), (.10, .04, .035, .05, .025, .022), (.10, .04, -.035, .05, .025, .022),
             (.10, .195, .03, .012, .026, .012), (.10, .195, -.03, .012, .026, .012)] + [(-.17 + .05 * math.sin(3 * t), .025, -.02 + .13 * t, .02, .019, .02) for t in np.linspace(0, 1, 10)],
}


def cat_part(pose):
    k = ('cat', pose)
    if k in ASSETS:
        return ASSETS[k]
    n = 60
    ax = np.linspace(-0.24, 0.24, n)
    X, Y, Z = np.meshgrid(ax, np.linspace(-0.02, 0.26, 36), ax, indexing='ij')
    F = np.zeros_like(X)
    for x, y, z, a, b, c in CAT_POSES[pose]:
        d = np.sqrt(((X - x) / a) ** 2 + ((Y - y) / b) ** 2 + ((Z - z) / c) ** 2)
        F += np.exp(-7 * (d - 1) * (min(a, b, c) / 0.05) ** 0.35)
    me = bpy.data.meshes.new('c')
    ob = bpy.data.objects.new('c', me)
    bpy.context.scene.collection.objects.link(ob)
    # blocky shell of the filled cells, then relaxed onto the smooth surface
    V, Q = surface_net(np.log(F + 1e-30), ax, np.linspace(-0.02, 0.26, 36), ax)
    me.from_pydata(V.tolist(), [], Q.tolist())
    m = ob.modifiers.new('s', 'SMOOTH'); m.factor, m.iterations = 0.5, 6
    dg = bpy.context.evaluated_depsgraph_get()
    e = ob.evaluated_get(dg).to_mesh(); e.calc_loop_triangles()
    v = np.empty(len(e.vertices) * 3); e.vertices.foreach_get('co', v)
    t = np.empty(len(e.loop_triangles) * 3, np.int32); e.loop_triangles.foreach_get('vertices', t)
    v, t = v.reshape(-1, 3), t.reshape(-1, 3)
    n_ = G.smooth_normals(v, t)
    if np.einsum('ij,ij->i', n_, v - v.mean(0)).mean() < 0:
        t = t[:, ::-1]
    bpy.data.objects.remove(ob)
    ASSETS[k] = G.part(v, v[:, [0, 2]] * 3, t)
    return ASSETS[k]


def surface_net(F, xs, ys, zs):
    nx, ny, nz = F.shape
    ins = F > 0
    c = np.stack([ins[i:nx - 1 + i, j:ny - 1 + j, k:nz - 1 + k] for i in (0, 1) for j in (0, 1) for k in (0, 1)])
    act = c.any(0) & ~c.all(0)
    idx = -np.ones(act.shape, int)
    idx[act] = np.arange(act.sum())
    I, J, K = np.where(act)
    acc, cnt = np.zeros((len(I), 3)), np.zeros(len(I))
    P = lambda a, b, d: np.stack([xs[a], ys[b], zs[d]], 1)
    for d in range(3):
        o = [x for x in range(3) if x != d]
        for u in (0, 1):
            for w in (0, 1):
                a = [I.copy(), J.copy(), K.copy()]
                a[o[0]] += u
                a[o[1]] += w
                b = [x.copy() for x in a]
                b[d] += 1
                fa, fb = F[a[0], a[1], a[2]], F[b[0], b[1], b[2]]
                x = (fa > 0) != (fb > 0)
                t = np.where(x, fa / np.where(x, fa - fb, 1), 0)[:, None]
                acc += np.where(x[:, None], P(*a) * (1 - t) + P(*b) * t, 0)
                cnt += x
    V = acc / cnt[:, None]
    Q = []
    for d in range(3):
        o = [x for x in range(3) if x != d]
        sl0, sl1 = [slice(1, -1)] * 3, [slice(1, -1)] * 3
        sl0[d], sl1[d] = slice(0, -1), slice(1, None)
        x = np.argwhere(ins[tuple(sl0)] != ins[tuple(sl1)])
        for e in x:
            e = e + [0 if i == d else 1 for i in range(3)]
            q = []
            for u, w in ((0, 0), (1, 0), (1, 1), (0, 1)):
                g = e.copy()
                g[o[0]] -= u
                g[o[1]] -= w
                q.append(idx[tuple(g)])
            Q.append(q if ins[tuple(e)] == (d != 1) else q[::-1])
    return V, np.array(Q)


# ------------------------------------------------------------------ build

class Chunk:
    """Triangles that share a material, layer, moving group and light class."""

    def __init__(self):
        self.v, self.n, self.uv, self.f, self.k = [], [], [], [], 0
        self.lm, self.rects = [], []

    def add(self, p, R, t, lm=None):
        self.v.append(p['v'] @ R.T + t)
        self.n.append(p['n'] @ R.T)
        self.uv.append(p['uv'])
        self.f.append(p['f'] + self.k)
        if lm is not None:
            self.lm.append(lm)
        self.k += len(p['v'])

    def done(self):
        for a in ('v', 'n', 'uv', 'f') + (('lm',) if self.lm else ()):
            setattr(self, a, np.concatenate(getattr(self, a)))
        return self


CLEAR = lambda d: d.get('glass') and d.get('o', 1) <= 0.3


def apart(items):
    """Boxes that overlap with faces in the same plane would flicker (or render
    black), so each clashing box grows by its own half millimetre or so."""
    ids, lo, hi = [], [], []
    for i, it in enumerate(items):
        if it['k'] == 'box' and not it.get('soft') and min(it['s']) > 0.002:
            R = np.abs(G.quat(it['q']))
            if np.all((R < 1e-3) | (R > 0.999)):
                e, c = R @ np.array(it['s'], float) / 2, np.array(it['p'], float)
                ids.append(i); lo.append(c - e); hi.append(c + e)
    lo, hi, level = np.array(lo), np.array(hi), np.zeros(len(ids), int)
    for j in range(1, len(ids)):
        ov = np.minimum(hi[j], hi[:j]) - np.maximum(lo[j], lo[:j])  # overlap along each axis
        clash = np.zeros(j, bool)
        for ax in range(3):
            u, v = [a for a in range(3) if a != ax]
            same = (np.abs(hi[j, ax] - hi[:j, ax]) < 4e-4) | (np.abs(lo[j, ax] - lo[:j, ax]) < 4e-4)
            clash |= same & (ov[:, u] > 1e-3) & (ov[:, v] > 1e-3) & (ov[:, ax] > 1e-4)
        used = set(level[:j][clash])
        while level[j] in used:
            level[j] += 1
    return {i: 0.001 * n for i, n in zip(ids, level) if n}


PLANTS = ('pachira_aquatica_01', 'calathea_orbifolia_01', 'anthurium_botany_01', 'potted_plant_04')


def walls_of(items):
    """Everything tall and square to the room: (low corner, high corner)."""
    out = []
    for it in items:
        if it['k'] == 'box' and it['s'][1] >= 1.9 and max(it['s'][0], it['s'][2]) >= 0.25:
            q = np.abs(G.quat(it['q']))
            if np.all((q < 1e-3) | (q > 0.999)):
                e, c = q @ np.array(it['s'], float) / 2, np.array(it['p'], float)
                out.append((c - e, c + e))
    return out


def fold(v, n, p, walls):
    """Bends leaves back into the room where a plant at p would grow into a wall."""
    v, n = v.copy(), n.copy()
    lo, hi = v.min(0), v.max(0)
    for ax, side in ((0, 2), (2, 0)):
        for sg in (1, -1):
            room = [(a[ax] - p[ax] if sg > 0 else p[ax] - b[ax]) for a, b in walls
                    if a[1] < hi[1] and b[1] > lo[1] + 0.05 and min(b[side], hi[side]) - max(a[side], lo[side]) > 0.03]
            room = [r for r in room if r > 0.04]
            if not room:
                continue
            d = min(room) - 0.004
            r, free = (v[:, ax] - p[ax]) * sg, 0.45 * d
            far = r > free
            if r.max() <= d:
                continue
            bend = np.exp(-(r[far] - free) / (d - free))
            v[far, ax] = p[ax] + sg * (d - (d - free) * bend)
            n[far, ax] /= np.maximum(bend, 0.2)
    return v, n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


def build(spec, mats, still):
    floors = [(*WM(f['r'][0], f['r'][1]), *WM(f['r'][2], f['r'][3])) for f in spec['plan']['floors']]

    def inside(x, z):
        return any(a - 0.02 <= x <= c + 0.02 and b - 0.02 <= z <= d + 0.02 for a, b, c, d in floors)

    chunks, rects = {}, []

    def put(m, L, g, cls, p, R, t, lm=None):
        chunks.setdefault((m, L, g, cls), Chunk()).add(p, R, t, lm)

    grow, walls = apart(spec['items']), walls_of(spec['items'])
    for idx, it in enumerate(spec['items']):
        d = mats.get(it['m'], {})
        k, ts, L, g = it['k'], d.get('ts'), it.get('L', 0), it.get('g', '')
        R, t = G.quat(it['q']), np.array(it['p'], float)
        sc = np.array(it.get('sc') or (1, 1, 1), float)
        cls = 'G' if CLEAR(d) else 'V'
        parts, soft = None, it.get('soft')
        if k == 'asset':
            src, size = scan(it['src'], it['nodes'], still)
            s = it['h'] / size[1]
            if it.get('w'):
                s = min(s, it['w'] / max(size[0], size[2]))
            a = it.get('spin', 0)
            if it.get('upright'):
                R = R @ np.array([[0.96, 0, 0.28], [0, 1, 0], [-0.28, 0, 0.96]])
            S = np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]]) * s
            leaves = []
            for own, p in src:
                name = it['m'] if it['m'] != '__own' else f'a_{own}'
                q = dict(v=p['v'] @ S.T, n=p['n'] @ S.T / s, uv=p['uv'], f=p['f'])
                if it['src'] in PLANTS and not g:
                    leaves.append((name, L, q['v'] @ R.T + t, q['n'] @ R.T, q))
                else:
                    put(name, L, g, 'V', q, R, t)
            if leaves:  # the whole plant bends as one
                v, n = fold(np.concatenate([x[2] for x in leaves]), np.concatenate([x[3] for x in leaves]), t, walls)
                at = 0
                for name, L, w, _, q in leaves:
                    put(name, L, g, 'V', dict(q, v=v[at:at + len(w)], n=n[at:at + len(w)]), np.eye(3), np.zeros(3))
                    at += len(w)
            continue
        if k == 'cat':
            put(it['m'], L, g, 'V', cat_part(it.get('pose', 'curl')), R, t)
            continue
        if k == 'box':
            s = [v + grow.get(idx, 0) for v in it['s']]
            if min(it['s']) <= 0:
                continue
            if soft:
                big = max(s)
                parts = G.soft_box(s, soft, ts, cell=max(0.05, big / 34) if it.get('wr') else max(0.07, big / 18), rs=3,
                                   puff=soft * 0.75 if it.get('seam') else 0, pinch=it.get('pinch', False), wr=it.get('wr', 0), seed=idx)
            else:
                area = sorted(s)
                atlas = cls == 'V' and not g and area[1] * area[2] > 0.035 and area[1] > 0.05
                if atlas:
                    low, high = t[1] - s[1] / 2, t[1] + s[1] / 2
                    flat = abs(it['q'][0]) + abs(it['q'][2]) < 1e-3
                    for p in G.box(s, ts):
                        if flat and p['ax'] == 1 and ((p['sg'] < 0 and low < 0.003 and L == 0) or (p['sg'] > 0 and high > H - 0.003)):
                            continue  # never seen: undersides on the floor, tops in the ceiling
                        w, h = p['rect']
                        if min(w, h) < 0.004:
                            continue
                        c = R @ p['v'].mean(0) + t
                        nn = R @ p['n'][0]
                        dens = 1.0
                        if low < -0.2:  # the shell: outside faces matter little
                            tg = np.array([-nn[2], 0, nn[0]])
                            if abs(nn[1]) < 0.5:
                                seen = any(inside(*(c + nn * 0.06 + tg * w * f)[[0, 2]]) for f in np.linspace(-0.46, 0.46, 9))
                                dens = 0.8 if seen else 0.12
                                if not seen and still is False and it['m'] == 'exterior':
                                    dens = 0.08
                            elif p['sg'] < 0:
                                continue
                        elif L == 1:
                            dens = 0.6 if p['sg'] < 0 or p['ax'] != 1 else 0
                            if p['ax'] == 1 and p['sg'] > 0:
                                continue
                        elif min(w, h) < 0.05:
                            dens = 0.8
                        if it['m'] == 'exterior':
                            dens = 0.1
                        rid = len(rects)
                        rects.append((w * dens, h * dens))
                        lm = np.column_stack([np.full(len(p['v']), rid), p['lm'] * dens])
                        q = p
                        if still and min(s) > 0.012:
                            q = p
                        put(it['m'], L, g, 'A', q, R, t, lm)
                    continue
                if still and min(s) > 0.006:
                    parts = G.soft_box(s, min(0.0025, min(s) * 0.2), ts, cell=None, rs=1)
                else:
                    parts = G.box(s, ts, cell=0.3 if max(s) > 0.3 else None)
        elif k == 'cyl':
            parts = G.cylinder(it['r'], it.get('rb', it['r']), it['h'], it.get('seg', 20), ts, soft or 0, it.get('open', False))
        elif k == 'sph':
            parts = G.sphere(it['r'], ts)
        elif k == 'tor':
            parts = G.torus(it['R'], it['r'], it.get('arc'))
        elif k == 'arc':
            parts = G.arc(it['r'], it['h'], it['t'], it['a'], it['da'], ts)
        elif k == 'lathe':
            parts = G.lathe(it['pts'], it.get('seg', 32), ts)
        elif k == 'grid':
            parts = G.grid(it['pts'], it['nu'], it.get('uv'), it.get('flip', False))
        elif k == 'mesh':
            v = np.array(it['v'], float)
            parts = [G.part(v, v[:, :2] * 0, it['f'], v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-9) if it.get('round') else None)]
        elif k == 'curtain':
            parts = G.curtain(it['s'], it['n'], idx)
        elif k == 'pnl':
            w, h = it['s']
            p = dict(v=np.array([[-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0]]), n=np.tile([0., 0, 1], (4, 1)),
                     uv=np.array([[0., 0], [1, 0], [1, 1], [0, 1]]), f=np.array([[0, 1, 2], [0, 2, 3]]))
            rid = len(rects)
            rects.append((w, h))
            put(it['m'], L, g, 'A', p, R, t, np.column_stack([np.full(4, rid), p['v'][:, :2] + [w / 2, h / 2]]))
            continue
        elif k == 'ext':
            parts = G.prism(it['pts'], it['h'], ts)
            if parts[0]['rect'][0] * parts[0]['rect'][1] > 0.12 and it['m'][:2] != 't_':
                for p in parts:
                    rid = len(rects)
                    rects.append(tuple(p['rect']))
                    put(it['m'], L, g, 'A', p, R, t, np.column_stack([np.full(len(p['v']), rid), p['lm']]))
                continue
        for p in parts or []:
            if it.get('sc'):
                nn = p['n'] / sc
                p = dict(p, v=p['v'] * sc, n=nn / np.linalg.norm(nn, axis=1, keepdims=True))
            put(it['m'], L, g, cls, p, R, t)
    for c in chunks.values():
        c.done()
    return chunks, rects


def pack(rects, size, pad=3):
    """Shelf-packs lightmap rectangles at the highest density that fits."""
    r = np.array(rects)
    order = np.lexsort((-r[:, 0], -r[:, 1]))

    def lay(T):
        px = np.maximum(2, np.ceil(r * T)).astype(int)
        flip = px[:, 1] > px[:, 0]
        w, h = np.where(flip, px[:, 1], px[:, 0]) + pad, np.where(flip, px[:, 0], px[:, 1]) + pad
        if w.max() > size:
            return None
        o = np.lexsort((-w, -h))
        pos, shelves, y = np.zeros((len(r), 2), int), [], 0
        for i in o:
            for s in shelves:
                if s[0] + w[i] <= size and h[i] <= s[2]:
                    pos[i] = s[0], s[1]
                    s[0] += w[i]
                    break
            else:
                if y + h[i] > size:
                    return None
                shelves.append([w[i], y, h[i]])
                pos[i] = 0, y
                y += h[i]
        return pos, px, flip

    lo, hi, best = 5, 900, None
    for _ in range(13):
        mid = (lo + hi) / 2
        g = lay(mid)
        if g:
            best, lo = (*g, mid), mid
        else:
            hi = mid
    log('lightmap', len(rects), 'faces at', round(best[3]), 'texels per metre')
    return best


def atlas_uv(c, pk, rects, size):
    pos, px, flip, _ = pk
    rid = c.lm[:, 0].astype(int)
    r = np.array(rects)[rid]
    uv = c.lm[:, 1:] / np.maximum(r, 1e-9)
    n = px[rid]
    # half a texel in from each side, so nothing outside the rectangle is read
    p = 0.5 + uv * (n - 1)
    p = np.where(flip[rid][:, None], p[:, ::-1], p) + pos[rid] + 1
    return p / size


# ------------------------------------------------------------------ materials

IMG = {}


def image(path, data=False):
    if path not in IMG:
        IMG[path] = bpy.data.images.load(path)
        if data:
            IMG[path].colorspace_settings.name = 'Non-Color'
    return IMG[path]


def material(name, d, night):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt, L = m.node_tree, m.node_tree.links
    N = lambda t: nt.nodes.new('ShaderNode' + t)
    b = nt.nodes['Principled BSDF']
    out = nt.nodes['Material Output']
    if name.startswith('a_'):
        src = next(s for s, _ in ASSETS if s != 'cat' and name[2:].startswith(s))
        base = os.path.join(B, 'assets', src, 'textures', name[2:])
        t = N('TexImage'); t.image = image(f'{base}_diff_1k.jpg')
        L.new(t.outputs[0], b.inputs['Base Color'])
        for sfx, ch in (('arm', 1), ('rough', 0)):
            if os.path.exists(f'{base}_{sfx}_1k.jpg'):
                r = N('TexImage'); r.image = image(f'{base}_{sfx}_1k.jpg', True)
                sp = N('SeparateColor')
                L.new(r.outputs[0], sp.inputs[0]); L.new(sp.outputs[ch], b.inputs['Roughness'])
        n = N('TexImage'); n.image = image(f'{base}_nor_gl_1k.jpg', True)
        nm = N('NormalMap'); L.new(n.outputs[0], nm.inputs['Color']); L.new(nm.outputs[0], b.inputs['Normal'])
        return m
    b.inputs['Roughness'].default_value = d.get('r', 0.6)
    b.inputs['Metallic'].default_value = d.get('m', 0)
    b.inputs['Base Color'].default_value = hexlin(d.get('c', '#cccccc'), 1)
    if d.get('cc'):
        b.inputs['Coat Weight'].default_value = d['cc'] * 0.6
        b.inputs['Coat Roughness'].default_value = 0.08
    if d.get('sheen'):
        b.inputs['Sheen Weight'].default_value = 0.6
        b.inputs['Sheen Roughness'].default_value = 0.35
    tex = None
    if d.get('map'):
        tex = N('TexImage'); tex.image = image(os.path.join(ROOT, 'textures', d['map'] + '.webp'))
        L.new(tex.outputs[0], b.inputs['Base Color'])
    if d.get('nor'):
        n = N('TexImage'); n.image = image(os.path.join(ROOT, 'textures', d['nor'] + '.webp'), True)
        nm = N('NormalMap'); nm.inputs['Strength'].default_value = d.get('ns', 0.5)
        L.new(n.outputs[0], nm.inputs['Color']); L.new(nm.outputs[0], b.inputs['Normal'])
    if d.get('e'):
        s = d.get('ein', d.get('ei', 1)) if night else d.get('ei', 1)
        if name == 'screen':
            s *= 0.1
        b.inputs['Emission Strength'].default_value = s * (2.6 if night else 1.6)
        b.inputs['Emission Color'].default_value = hexlin(d['e'], 1)
        if tex and d.get('emap'):
            L.new(tex.outputs[0], b.inputs['Emission Color'])
    if CLEAR(d):  # thin pane: lets light straight through, reflects at grazing angles
        tr, gl, fr, mx = N('BsdfTransparent'), N('BsdfGlossy'), N('Fresnel'), N('MixShader')
        gl.inputs['Roughness'].default_value = 0.0
        tr.inputs[0].default_value = (0.97, 0.985, 0.98, 1)
        gm, mr = N('NewGeometry'), N('MapRange')  # same reflectance from either side
        mr.inputs[3].default_value, mr.inputs[4].default_value = 1.35, 1 / 1.35
        L.new(gm.outputs['Backfacing'], mr.inputs[0]); L.new(mr.outputs[0], fr.inputs[0])
        L.new(fr.outputs[0], mx.inputs[0]); L.new(tr.outputs[0], mx.inputs[1]); L.new(gl.outputs[0], mx.inputs[2]); L.new(mx.outputs[0], out.inputs[0])
    elif d.get('o', 1) < 1 and d.get('ds'):  # sheer curtain
        df, tl, tr, m1, m2 = N('BsdfDiffuse'), N('BsdfTranslucent'), N('BsdfTransparent'), N('MixShader'), N('MixShader')
        c = hexlin(d['c'], 1)
        df.inputs[0].default_value = tl.inputs[0].default_value = c
        m1.inputs[0].default_value, m2.inputs[0].default_value = 0.55, 0.34
        L.new(df.outputs[0], m1.inputs[1]); L.new(tl.outputs[0], m1.inputs[2]); L.new(m1.outputs[0], m2.inputs[1]); L.new(tr.outputs[0], m2.inputs[2]); L.new(m2.outputs[0], out.inputs[0])
    elif d.get('o', 1) < 1:
        b.inputs['Alpha'].default_value = d['o']
    if name in ('shade', 'paperLantern'):
        tl, mx = N('BsdfTranslucent'), N('MixShader')
        tl.inputs[0].default_value = hexlin(d['c'], 1)
        mx.inputs[0].default_value = 0.4
        L.new(b.outputs[0], mx.inputs[1]); L.new(tl.outputs[0], mx.inputs[2]); L.new(mx.outputs[0], out.inputs[0])
    return m


def mesh_object(name, v, f, n, uv, mat, coll):
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(v)); me.vertices.foreach_set('co', (v @ UP.T).astype(np.float32).ravel())
    me.loops.add(len(f) * 3); me.loops.foreach_set('vertex_index', f.astype(np.int32).ravel())
    me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, len(f) * 3, 3, dtype=np.int32))
    me.update(calc_edges=True)
    if uv is not None:
        u = me.uv_layers.new(name='UVMap')
        u.uv.foreach_set('vector', uv[f.ravel()].astype(np.float32).ravel())
    me.normals_split_custom_set_from_vertices((n @ UP.T).astype(np.float32).tolist())
    if mat:
        me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    return ob


# ------------------------------------------------------------------ light

def softened(h, k=0.38):
    return tuple(c * (1 - k) + k for c in hexlin(h))


def lights(spec, meta, night, coll):
    lamp = 1.0 if night else 0.16
    for i, l in enumerate(spec['lights']):
        k = lamp if l.get('night') else (1.0 if night else 0.55)
        ld = bpy.data.lights.new(f'{l["k"]} {i}', {'point': 'POINT', 'spot': 'SPOT', 'rect': 'AREA'}[l['k']])
        p = Vector(UP @ np.array(l['p']))
        ob = bpy.data.objects.new(ld.name, ld)
        ob.location = p
        if l['k'] == 'point':
            ld.energy, ld.shadow_soft_size = l['i'] * 9 * k, l.get('sz', 0.07)
        elif l['k'] == 'spot':
            ld.energy, ld.spot_size, ld.spot_blend, ld.shadow_soft_size = l['i'] * 7 * k, l['a'] * 2, 0.8, 0.04
            ob.rotation_euler = (Vector(UP @ np.array(l['t'])) - p).to_track_quat('-Z', 'Y').to_euler()
        else:
            ld.shape, ld.size, ld.size_y, ld.energy = 'RECTANGLE', l['w'], l['h'], l['i'] * 2.0 * k
            R = UP @ G.quat(l['q'])
            ob.rotation_euler = Matrix(R.tolist()).to_euler()
        ld.color = softened(l['c'])
        ob.visible_camera = False
        coll.objects.link(ob)
    # daylight: the sky seen from each window as a soft panel just outside it
    for w in spec['plan']['walls']:
        if w['t'] != 'win':
            continue
        x0, z0 = WM(w['r'][0], w['r'][1]); x1, z1 = WM(w['r'][2], w['r'][3])
        wide = x1 - x0 > z1 - z0
        north = w['r'][1] < 700
        ln = (x1 - x0) if wide else (z1 - z0)
        hh = w['head'] - w['sill']
        ld = bpy.data.lights.new('sky ' + w['id'], 'AREA')
        ld.shape, ld.size, ld.size_y = 'RECTANGLE', ln, hh
        ld.energy = ln * hh * (30 if not night else 0.5)
        ld.color = (0.80, 0.89, 1.0) if not night else (0.35, 0.5, 1.0)
        ob = bpy.data.objects.new(ld.name, ld)
        c = np.array([(x0 + x1) / 2, (w['sill'] + w['head']) / 2, (z0 + z1) / 2])
        d = np.array([0, 0, 1.]) if wide and north else np.array([0, 0, -1.]) if wide else np.array([1., 0, 0])
        ob.location = UP @ (c - d * 0.16)
        ob.rotation_euler = Vector(UP @ (d + [0, -0.25, 0])).to_track_quat('-Z', 'Y').to_euler()
        ob.visible_camera = ob.visible_glossy = ob.visible_transmission = False
        coll.objects.link(ob)
    sd = np.array(meta.get('sun', [-0.45, 0.7, -0.95]), float)
    sun = bpy.data.lights.new('Sun', 'SUN')
    sun.energy, sun.angle = (3.6 if not night else 0.02), math.radians(1.4)
    sun.color = softened(meta.get('sunColor', '#fff1dc'), 0.2) if not night else (0.5, 0.65, 1)
    ob = bpy.data.objects.new('Sun', sun)
    ob.rotation_euler = Vector(-(UP @ sd)).to_track_quat('-Z', 'Y').to_euler()
    coll.objects.link(ob)
    w = bpy.data.worlds.new('World')
    bpy.context.scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs[0].default_value = (0.55, 0.72, 1, 1) if not night else (0.03, 0.05, 0.12, 1)
    bg.inputs[1].default_value = 0.7 if not night else 0.15


def backdrop(night, coll):
    """The view: sea, tankers on the horizon and East Coast treetops."""
    n = 96
    A = np.linspace(0, 2 * math.pi, n + 1)
    R, y0, y1 = 60, -34, 46
    v = np.concatenate([np.stack([np.sin(A) * R + 7, np.full(n + 1, y), -np.cos(A) * R + 4.5], 1) for y in (y0, y1)])
    uv = np.concatenate([np.stack([A / (2 * math.pi) * 2, np.full(n + 1, t)], 1) for t in (0., 1.)])
    f = G.grid_faces(n + 1, 2)
    m = bpy.data.materials.new('backdrop')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.remove(nt.nodes['Principled BSDF'])
    t, e = nt.nodes.new('ShaderNodeTexImage'), nt.nodes.new('ShaderNodeEmission')
    t.image = image(os.path.join(ROOT, 'textures', f'a_view_{"night" if night else "day"}.webp'))
    nt.links.new(t.outputs[0], e.inputs[0])
    nt.links.new(e.outputs[0], nt.nodes['Material Output'].inputs[0])
    ob = mesh_object('View', v, f, np.tile([0., 0, 1], (len(v), 1)), uv, m, coll)
    ob.visible_diffuse = ob.visible_shadow = ob.visible_volume_scatter = False
    return e


# ------------------------------------------------------------------ main

def cycles(samples, bounces=8):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    c = sc.cycles
    c.samples, c.use_denoising, c.max_bounces, c.diffuse_bounces, c.transparent_max_bounces = samples, True, bounces, 5, 24
    c.caustics_reflective = c.caustics_refractive = False
    c.sample_clamp_indirect = 6
    c.use_adaptive_sampling, c.adaptive_threshold = True, 0.02
    sc.render.use_persistent_data = True
    if '--cpu' in sys.argv:  # slower, but leaves the graphics card alone
        c.device = 'CPU'
        sc.render.threads_mode, sc.render.threads = 'FIXED', 14
        return
    p = bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type = 'OPTIX'
    p.get_devices()
    for d in p.devices:
        d.use = d.type == 'OPTIX'
    c.device = 'GPU'


def main():
    a = sys.argv[sys.argv.index('--') + 1:]
    did, opt = a[0], a[1:]
    val = lambda k, d=None: opt[opt.index(k) + 1] if k in opt else d
    spec = json.load(open(f'{B}/{did}.json', encoding='utf-8'))
    mats = json.load(open(f'{B}/mats_{did}.json', encoding='utf-8'))
    meta = json.load(open(f'{B}/designs_meta.json', encoding='utf-8'))[did]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module='cycles')
    if '--bake' in opt:
        import bake
        bake.run(sys.modules[__name__], did, spec, mats, meta, int(val('--size', 4096)), float(val('--quality', 1)))
    else:
        import stills
        stills.run(sys.modules[__name__], did, spec, mats, meta, val('--only'), '--night' in opt, float(val('--scale', 1)), int(val('--samples', 160)), '--save' in opt)


if __name__ == '__main__':
    main()
