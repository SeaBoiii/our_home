"""Turns the design spec's primitives into meshes (numpy, y-up metres).

Every builder returns a list of parts: dict(v, n, uv, f) where vertices are
split at hard edges, so normals can simply be smoothed. Boxes also come back
with their lightmap rectangles (see scene.py).
"""
import math

import numpy as np


def quat(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def smooth_normals(v, f):
    n = np.zeros_like(v)
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    fn = np.cross(b - a, c - a)
    for i in range(3):
        np.add.at(n, f[:, i], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def part(v, uv, f, n=None):
    v, f = np.asarray(v, float), np.asarray(f, int)
    return dict(v=v, uv=np.asarray(uv, float), f=f, n=smooth_normals(v, f) if n is None else np.asarray(n, float))


def grid_faces(nu, nv, flip=False):
    i = np.arange((nv - 1) * nu).reshape(nv - 1, nu)[:, :-1].ravel()
    q = np.stack([i, i + 1, i + nu + 1, i + nu], 1)
    if flip:
        q = q[:, ::-1]
    return np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])


# box faces: (normal axis, sign, u axis, v axis, u direction)
BOX = [(0, 1, 2, 1, -1), (0, -1, 2, 1, 1), (1, 1, 0, 2, 1), (1, -1, 0, 2, 1), (2, 1, 0, 1, 1), (2, -1, 0, 1, -1)]


def box_uv(p, h, ax, ua, va, ud, ts):
    u, v = p[:, ua] * ud, p[:, va] * (-1 if ax == 1 else 1)
    if ts:
        return np.stack([(u + h[ua]) / ts, (v + h[va]) / ts], 1)
    return np.stack([(u / h[ua] + 1) / 2, (v / h[va] + 1) / 2], 1)


def box(s, ts, cell=None):
    """Plain box; cell: subdivide faces so baked vertex light has somewhere to live."""
    h = np.array(s) / 2
    out = []
    for ax, sg, ua, va, ud in BOX:
        nu = 2 if not cell else max(2, math.ceil(s[ua] / cell) + 1)
        nv = 2 if not cell else max(2, math.ceil(s[va] / cell) + 1)
        U, V = np.meshgrid(np.linspace(-h[ua], h[ua], nu), np.linspace(-h[va], h[va], nv))
        p = np.zeros((nu * nv, 3))
        p[:, ax], p[:, ua], p[:, va] = sg * h[ax], U.ravel(), V.ravel()
        f = grid_faces(nu, nv)
        a, b, c = p[f[0]]
        if np.cross(b - a, c - a)[ax] * sg < 0:
            f = f[:, ::-1]
        n = np.zeros_like(p)
        n[:, ax] = sg
        out.append(dict(v=p, uv=box_uv(p, h, ax, ua, va, ud, ts), f=f, n=n, ax=ax, sg=sg, rect=(s[ua], s[va]),
                        lm=np.stack([p[:, ua] + h[ua], p[:, va] + h[va]], 1)))
    return out


def lines(h, r, cell, rs):
    inner = max(1, math.ceil((2 * (h - r)) / cell)) if cell else 1
    edge = [-h + r * (1 - math.cos(math.pi / 2 * k / rs)) for k in range(rs)] if rs > 1 else [-h]
    return np.array(edge + list(np.linspace(-h + r, h - r, inner + 1)) + [-e for e in edge[::-1]])


def soft_box(s, r, ts, cell=0.05, rs=3, puff=0.0, pinch=False, wr=0.0, seed=0):
    """Rounded box, optionally stuffed (puff), pinched like a scatter cushion, or creased (wr)."""
    h = np.array(s, float) / 2
    r = min(r, *(h * 0.98))
    P, UV, F, k = [], [], [], 0
    L = [lines(h[i], r, cell, rs) for i in range(3)]
    for ax, sg, ua, va, ud in BOX:
        U, V = np.meshgrid(L[ua], L[va])
        p = np.zeros((U.size, 3))
        p[:, ax], p[:, ua], p[:, va] = sg * h[ax], U.ravel(), V.ravel()
        f = grid_faces(len(L[ua]), len(L[va]))
        a, b, c = p[f[0]]
        if np.cross(b - a, c - a)[ax] * sg < 0:
            f = f[:, ::-1]
        P.append(p)
        UV.append(box_uv(p, h, ax, ua, va, ud, ts))
        F.append(f + k)
        k += len(p)
    p, uv, f = np.concatenate(P), np.concatenate(UV), np.concatenate(F)
    raw = p.copy()
    q = np.clip(p, -(h - r), h - r)
    d = p - q
    p = q + d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9) * r
    a = raw / h
    if pinch:
        t = int(np.argmin(h))
        o = [i for i in range(3) if i != t]
        prof = np.sqrt(np.clip((1 - a[:, o[0]] ** 4) * (1 - a[:, o[1]] ** 4), 0, 1))
        p[:, t] = np.sign(a[:, t]) * np.abs(p[:, t] / h[t]) * (0.012 + h[t] * prof * 1.05)
        for i, j in ((o[0], o[1]), (o[1], o[0])):
            p[:, i] *= 1 - 0.07 * (1 - a[:, j] ** 2)
    elif puff:
        for i in range(3):
            j, l = [x for x in range(3) if x != i]
            p[:, i] += np.sign(a[:, i]) * np.abs(a[:, i]) ** 3 * puff * (1 - a[:, j] ** 2) * (1 - a[:, l] ** 2)
    # weld seams between the six sides so shading is continuous
    key = np.round(raw * 1e5).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    n = smooth_normals(p[first], inv[f])
    if wr or pinch:
        g = np.random.default_rng(seed)
        w = p[first]
        e = np.zeros(len(w))
        amp = wr or 0.004
        for i in range(9):
            kv = g.normal(size=3) * [1, 0.7, 1]
            kv = kv / np.linalg.norm(kv) * g.uniform(5, 19)
            kb = g.normal(size=3) * 3
            e += np.abs(np.sin(w @ kv + g.uniform(0, 6) + 1.7 * np.sin(w @ kb + g.uniform(0, 6)))) ** 1.5 * g.uniform(0.3, 1) * 6 / np.linalg.norm(kv)
        e = (e - e.mean()) / (np.abs(e - e.mean()).max() + 1e-9)
        up = np.clip(w[:, 1] / h[1] * 0.5 + 0.75, 0.25, 1)
        w = w + n * (e * amp * up)[:, None]
        n = smooth_normals(w, inv[f])
        return [dict(v=w[inv], uv=uv, f=f, n=n[inv])]
    return [dict(v=p, uv=uv, f=f, n=n[inv])]


def disc(r, y, up, seg, ts, inner=0.0):
    rings = max(1, math.ceil((r - inner) / 0.09)) if r > 0.12 else 1
    rad = np.linspace(inner, r, rings + 1)
    A = np.linspace(0, 2 * math.pi, seg + 1)
    R, T = np.meshgrid(rad, A)
    p = np.stack([np.sin(T).ravel() * R.ravel(), np.full(R.size, y), np.cos(T).ravel() * R.ravel()], 1)
    f = grid_faces(rings + 1, seg + 1, flip=not up)
    uv = np.stack([p[:, 0], -p[:, 2]], 1) / ts if ts else np.stack([p[:, 0], -p[:, 2]], 1) / (2 * r) + 0.5
    n = np.zeros_like(p)
    n[:, 1] = 1 if up else -1
    ok = np.linalg.norm(np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]), axis=1) > 1e-12
    return dict(v=p, uv=uv, f=f[ok], n=n)


def cylinder(r, rb, h, seg, ts, soft=0, open_=False):
    if soft:
        s = min(soft, h * 0.49, r * 0.5)
        pr = [(0, -h / 2), (r - s, -h / 2)]
        pr += [(r - s + s * math.sin(a), -h / 2 + s - s * math.cos(a)) for a in np.linspace(0.3, math.pi / 2, 4)]
        pr += [(r - s + s * math.cos(a), h / 2 - s + s * math.sin(a)) for a in np.linspace(0, math.pi / 2 - 0.3, 4)]
        pr += [(r - s, h / 2 + s * 0.12), (r * 0.5, h / 2 + s * 0.3), (0, h / 2 + s * 0.35)]
        return lathe(pr, max(seg, 32), ts)
    if max(r, rb) > 0.04:
        seg = max(seg, 24)
    if max(r, rb) > 0.14:
        seg = max(seg, 40)
    A = np.linspace(0, 2 * math.pi, seg + 1)
    rows = max(2, math.ceil(h / 0.25) + 1)
    Y = np.linspace(-h / 2, h / 2, rows)
    T, H = np.meshgrid(A, Y)
    R = rb + (r - rb) * (H + h / 2) / max(h, 1e-9)
    p = np.stack([np.sin(T) * R, H, np.cos(T) * R], -1).reshape(-1, 3)
    sl = (rb - r) / max(h, 1e-9)
    n = np.stack([np.sin(T), np.full_like(T, sl), np.cos(T)], -1).reshape(-1, 3)
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    c = 2 * math.pi * max(r, rb)
    uv = np.stack([T.ravel() * c / (2 * math.pi) / ts, (H.ravel() + h / 2) / ts], 1) if ts else np.stack([T.ravel() / (2 * math.pi), H.ravel() / max(h, 1e-9) + 0.5], 1)
    out = [dict(v=p, uv=uv, f=grid_faces(seg + 1, rows), n=n)]
    if not open_:
        if r > 1e-5:
            out.append(disc(r, h / 2, True, seg, ts))
        if rb > 1e-5:
            out.append(disc(rb, -h / 2, False, seg, ts))
    return out


def grid(pts, nu, uv, flip):
    """Smooth surface through rows of points, nu to a row."""
    v = np.array(pts, float)
    nv = len(v) // nu
    f = grid_faces(nu, nv, flip)
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    fn = np.cross(b - a, c - a)
    keep = np.linalg.norm(fn, axis=1) > 1e-12
    f, fn = f[keep], fn[keep]
    n = np.zeros_like(v)
    # points that share a place share a normal, so seams and tips stay smooth
    _, same = np.unique(np.round(v, 6), axis=0, return_inverse=True)
    acc = np.zeros((same.max() + 1, 3))
    for i in range(3):
        np.add.at(acc, same.ravel()[f[:, i]], fn)
    n = acc[same.ravel()]
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    if uv is None:
        uv = np.stack([v[:, 0], v[:, 1]], 1)
    return [dict(v=v, n=n, uv=np.array(uv, float), f=f)]


def lathe(pts, seg, ts):
    pts = np.array(pts, float)
    seg = max(seg, 24)
    # split the profile where it turns sharply, so rims stay crisp
    runs, cur = [], [pts[0]]
    for i in range(1, len(pts)):
        cur.append(pts[i])
        if i < len(pts) - 1:
            a, b = pts[i] - pts[i - 1], pts[i + 1] - pts[i]
            if np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-12) < 0.55:
                runs.append(np.array(cur))
                cur = [pts[i]]
    runs.append(np.array(cur))
    out, A = [], np.linspace(0, 2 * math.pi, seg + 1)
    for run in runs:
        if len(run) == 2 and abs(run[0][0] - run[1][0]) > 0.12:
            run = np.linspace(run[0], run[1], math.ceil(abs(run[0][0] - run[1][0]) / 0.08) + 1)
        T, I = np.meshgrid(A, np.arange(len(run)))
        R, Y = run[I.ravel(), 0], run[I.ravel(), 1]
        p = np.stack([np.sin(T.ravel()) * R, Y, np.cos(T.ravel()) * R], 1)
        ln = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(run, axis=0), axis=1))])
        k = ts or max(0.2, ln[-1])
        uv = np.stack([T.ravel() * max(run[:, 0].max(), 0.01) / k, ln[I.ravel()] / k], 1)
        f = grid_faces(seg + 1, len(run))
        ok = np.linalg.norm(np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]), axis=1) > 1e-12
        f = f[ok]
        n = smooth_normals(p, f)
        # close the shading seam and the poles
        g = n.reshape(len(run), seg + 1, 3)
        m = g[:, 0] + g[:, -1]
        g[:, 0] = g[:, -1] = m / np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-9)
        for i in np.where(run[:, 0] < 1e-6)[0]:
            g[i] = [0, 1 if g[min(i + 1, len(run) - 1) if i == 0 else i - 1][:, 1].sum() > 0 else -1, 0]
        out.append(dict(v=p, uv=uv, f=f, n=g.reshape(-1, 3)))
    return out


def sphere(r, ts):
    a = np.linspace(-math.pi / 2, math.pi / 2, 9 if r < 0.05 else 17)
    out = lathe([(max(0, math.cos(t)) * r, math.sin(t) * r) for t in a], 12 if r < 0.05 else 32, ts)
    p = out[0]
    p['n'] = p['v'] / r
    return out


def torus(R, r, arc=None):
    us, vs = (48 if R > 0.1 else 28), (10 if r > 0.006 else 6)
    if arc:
        T = math.pi / 2 - np.linspace(arc[0] + arc[1], arc[0] - arc[1], us + 1)
    else:
        T = np.linspace(0, 2 * math.pi, us + 1)
    A, B = np.meshgrid(T, np.linspace(0, 2 * math.pi, vs + 1))
    c = np.stack([np.cos(A), np.sin(A), np.zeros_like(A)], -1)
    n = c * np.cos(B)[..., None] + np.array([0, 0, 1]) * np.sin(B)[..., None]
    p = (c * R + n * r).reshape(-1, 3)
    return [dict(v=p, uv=np.stack([A.ravel(), B.ravel() / 6.28], 1), f=grid_faces(us + 1, vs + 1), n=n.reshape(-1, 3))]


def arc(r, h, t, a, da, ts):
    n = max(3, math.ceil(2 * da / 0.09))
    A = np.linspace(a - da, a + da, n + 1)
    rows = max(2, math.ceil(h / 0.2) + 1)
    Y = np.linspace(-h / 2, h / 2, rows)
    k = ts or max(h, 2 * da * r)
    out = []
    for rad, flip in ((r + t / 2, False), (r - t / 2, True)):
        T, H = np.meshgrid(A, Y)
        nn = np.stack([np.sin(T), 0 * T, np.cos(T)], -1).reshape(-1, 3)
        out.append(dict(v=nn * rad + np.stack([0 * T, H, 0 * T], -1).reshape(-1, 3), n=nn * (-1 if flip else 1),
                        uv=np.stack([(T.ravel() - a + da) * r / k, (H.ravel() + h / 2) / k], 1), f=grid_faces(n + 1, rows, flip)))
    for y, up in ((h / 2, True), (-h / 2, False)):
        T, R = np.meshgrid(A, [r - t / 2, r + t / 2])
        p = np.stack([np.sin(T) * R, np.full_like(T, y), np.cos(T) * R], -1).reshape(-1, 3)
        m = np.zeros_like(p)
        m[:, 1] = 1 if up else -1
        out.append(dict(v=p, n=m, uv=np.stack([T.ravel() * r / k, R.ravel() / k], 1), f=grid_faces(n + 1, 2, up)))
    for ang, sg in ((a - da, -1), (a + da, 1)):
        d, tg = np.array([math.sin(ang), 0, math.cos(ang)]), np.array([math.cos(ang), 0, -math.sin(ang)]) * sg
        p = np.array([d * (r - t / 2) + [0, -h / 2, 0], d * (r + t / 2) + [0, -h / 2, 0], d * (r + t / 2) + [0, h / 2, 0], d * (r - t / 2) + [0, h / 2, 0]])
        f = np.array([[0, 1, 2], [0, 2, 3]])
        if np.dot(np.cross(p[1] - p[0], p[2] - p[0]), tg) < 0:
            f = f[:, ::-1]
        out.append(dict(v=p, n=np.tile(tg, (4, 1)), uv=np.array([[0, 0], [t, 0], [t, h], [0, h]]) / k, f=f))
    return out


def curtain(s, n, seed=0):
    """A pleated panel, w x h, hanging from its top edge; deeper folds at the hem."""
    w, h, amp = s
    g = np.random.default_rng(seed)
    cols, rows = n * 10 + 1, 9
    t = np.linspace(0, 1, cols)
    ph = 2 * math.pi * n * t + 0.5 * np.interp(t, np.linspace(0, 1, n + 2), g.uniform(-1, 1, n + 2))
    va = np.interp(t, np.linspace(0, 1, n + 2), g.uniform(0.75, 1.15, n + 2))
    V, U, UV = [], [], []
    for j in range(rows):
        y = j / (rows - 1)
        k = amp * va * (1.12 - 0.42 * y)
        z = k * np.sin(ph) + 0.004 * np.sin(3 * ph + 2 * y)
        x = (t - 0.5) * w + 0.22 * k * np.sin(2 * ph)
        V.append(np.stack([x, np.full(cols, y * h), z], 1))
        UV.append(np.stack([t * n * 0.26 / 0.5, np.full(cols, y * h / 0.5)], 1))
    return [part(np.concatenate(V), np.concatenate(UV), grid_faces(cols, rows))]


def prism(pts, h, ts):
    p = np.array(pts, float)
    p = p[np.linalg.norm(p - np.roll(p, 1, 0), axis=1) > 1e-7]  # a repeated corner has no direction
    if np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1]) < 0:
        p = p[::-1]
    n, k = len(p), ts or 1.0
    lo, hi = p.min(0), p.max(0)
    tri = triangulate(p)
    out = []
    for y, up in ((h, True), (0, False)):
        v = np.stack([p[:, 0], np.full(n, y), p[:, 1]], 1)
        m = np.zeros_like(v)
        m[:, 1] = 1 if up else -1
        out.append(dict(v=v, n=m, uv=np.stack([p[:, 0], -p[:, 1]], 1) / k, f=tri[:, ::-1] if up else tri, rect=tuple(hi - lo), lm=p - lo, ax=1, sg=1 if up else -1))
    ring = np.vstack([p, p[:1]])
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(ring, axis=0), axis=1))])
    e = np.diff(ring, axis=0)
    en = np.stack([e[:, 1], 0 * e[:, 0], -e[:, 0]], 1)
    en /= np.maximum(np.linalg.norm(en, axis=1, keepdims=True), 1e-9)
    V, N, UVs, F, LM = [], [], [], [], []
    for i in range(n):
        a, b = ring[i], ring[i + 1]
        na, nb = en[i], en[i]
        if np.dot(en[i], en[i - 1]) > 0.75:
            na = en[i] + en[i - 1]
        if np.dot(en[i], en[(i + 1) % n]) > 0.75:
            nb = en[i] + en[(i + 1) % n]
        b0 = len(V)
        for q, dd, nn in ((a, d[i], na), (b, d[i + 1], nb)):
            for y in (0, h):
                V.append([q[0], y, q[1]])
                N.append(nn / np.linalg.norm(nn))
                UVs.append([dd / k, y / k])
                LM.append([dd, y])
        F += [[b0, b0 + 1, b0 + 3], [b0, b0 + 3, b0 + 2]]
    out.append(dict(v=np.array(V, float), n=np.array(N), uv=np.array(UVs), f=np.array(F), rect=(d[-1], h), lm=np.array(LM), ax=-1, sg=0))
    return out


def triangulate(p):
    """Ear clipping for a counter-clockwise polygon."""
    idx, tris = list(range(len(p))), []
    cr = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    guard = 0
    while len(idx) > 3 and guard < 5000:
        guard += 1
        for i in range(len(idx)):
            a, b, c = idx[i - 1], idx[i], idx[(i + 1) % len(idx)]
            if cr(p[a], p[b], p[c]) <= 1e-12:
                continue
            if any(cr(p[a], p[b], p[q]) > -1e-12 and cr(p[b], p[c], p[q]) > -1e-12 and cr(p[c], p[a], p[q]) > -1e-12 for q in idx if q not in (a, b, c)):
                continue
            tris.append([a, b, c])
            idx.pop(i)
            break
        else:
            break
    tris.append(idx[:3])
    return np.array(tris)
