"""First half of packing: turns a baked design (build/bake/d5.npz) into compact
quantised streams and pictures. tools/pack.mjs then compresses the meshes.

    python tools/pack.py d5
"""
import json
import pathlib
import sys

import cv2
import numpy as np
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
B, OUT = ROOT / 'build', ROOT / 'models'


def linear(a, m):
    """Baked light as linear numbers."""
    return (a.astype(np.float32) / 255) ** 2 * m if a.dtype == np.uint8 else a.astype(np.float32)


def soften(v, n, f, lights):
    """Evens out light stored per vertex: fills pits where a corner sits inside something
    else, and averages the last noise with neighbours a few centimetres away."""
    key = np.concatenate([np.round(v * 5000), np.round(n * 4)], 1).astype(np.int32)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    k = len(first)
    e = inv[np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])]
    e = np.unique(np.sort(e[e[:, 0] != e[:, 1]], 1), axis=0)
    p, m = v[first], np.nan_to_num(n[first])
    d = np.linalg.norm(p[e[:, 0]] - p[e[:, 1]], axis=1)
    w = np.maximum(0, (m[e[:, 0]] * m[e[:, 1]]).sum(1)) ** 3 * (d < 0.07) / (d + 0.004)
    a, b, w = np.concatenate([e[:, 0], e[:, 1]]), np.concatenate([e[:, 1], e[:, 0]]), np.concatenate([w, w])
    tot = np.bincount(a, w, k)
    has = tot > 0
    out = []
    for L in lights:
        x = np.stack([np.bincount(inv, L[:, c], k) for c in range(3)], 1) / np.bincount(inv, minlength=k)[:, None]
        mean = lambda y: np.stack([np.bincount(a, w * y[b, c], k) for c in range(3)], 1) / np.maximum(tot, 1e-9)[:, None]
        for _ in range(4):
            y = mean(x)
            pit = has & (x.sum(1) < 0.55 * y.sum(1))
            x[pit] = y[pit]
        for _ in range(3):
            y = mean(x)
            x[has] = 0.5 * x[has] + 0.5 * y[has]
        out.append(x[inv].astype(np.float32))
    return out


def quads(f):
    """First vertex of every flat four-cornered face (two triangles on four vertices in a row)."""
    a = np.concatenate([f[:-1], f[1:]], 1).astype(np.int64)
    lo = a.min(1)
    return np.unique(lo[(a.max(1) - lo == 3) & (np.bitwise_or.reduce(1 << np.minimum(a - lo[:, None], 40), 1) == 15)])


def carry(lights):
    """Where a wall runs on inside another piece it is black, and that black showed as a dark
    line along the seam. Carries the light a few texels in, under whatever covers it."""
    lit = np.maximum(*[L.max(2) for L in lights]) > 0.003
    lit = cv2.erode(lit.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0  # the rim is half black already
    for _ in range(6):
        w = cv2.blur(lit.astype(np.float32), (3, 3))
        new = ~lit & (w > 1e-3)
        for L in lights:
            L[new] = (cv2.blur(L * lit[:, :, None], (3, 3)) / np.maximum(w, 1e-3)[:, :, None])[new]
        lit |= new
    return lights


def buried(uv, top):
    """Which faces never get any light, from the brightest value on each."""
    n, out = len(top), np.zeros(len(uv), bool)
    for i, q in enumerate(uv):
        lo, hi = q.min(0) * n, q.max(0) * n
        trim = np.where(hi - lo > 100, (hi - lo) * 0.14, 0)  # the ends of a wall stick out under the floor and over the ceiling
        lo, hi = lo + trim, hi - trim
        y0, x0 = int(n - hi[1]), int(lo[0])
        part = top[y0:max(y0 + 1, int(np.ceil(n - lo[1]))), x0:max(x0 + 1, int(np.ceil(hi[0])))]
        # on narrow faces the denoiser smears light in from both sides, so the middle decides
        out[i] = np.percentile(part, 50 if min(part.shape) < 26 else 90) < 0.008
    return out


STOPS = 10  # range of the brightness code: 1/1024 of the top value and up


def degrain(L, corners):
    """The denoiser now and then takes grain for texture and leaves a whole wall panel
    mottled. Smooths each such panel by as much as it is grainy, unless it carries shadows."""
    n = len(L)
    lg = np.log(L + 4e-3)
    m = lg.mean(2)
    fine = np.abs(m - cv2.blur(m, (5, 5)))
    shape = np.abs(cv2.GaussianBlur(m, (0, 0), 1.5) - cv2.GaussianBlur(m, (0, 0), 6))  # real shadows
    for uv in corners:
        lo, hi = uv.min(0) * n, uv.max(0) * n
        y0, y1, x0, x1 = int(n - hi[1]), int(np.ceil(n - lo[1])), int(lo[0]), int(np.ceil(hi[0]))
        w, h = sorted((y1 - y0, x1 - x0))
        if w < 26 and w > 3 and h > 4 * w:  # strips beside doors: too narrow for the denoiser
            q = np.ascontiguousarray(lg[y0:y1, x0:x1])
            for _ in range(3):
                q = cv2.bilateralFilter(q, 19, 0.2, 8, borderType=cv2.BORDER_REPLICATE)
            lg[y0:y1, x0:x1] = q
            continue
        if w < 14:
            continue
        a = slice(y0 + 3, y1 - 3), slice(x0 + 3, x1 - 3)
        g = float(np.median(fine[a]))
        if g < 0.007 or g < 0.2 * float(np.median(shape[a])):
            continue
        a = slice(max(y0 - 4, 0), y1 + 4), slice(max(x0 - 4, 0), x1 + 4)
        q = np.ascontiguousarray(lg[a])
        for _ in range(3):
            q = cv2.bilateralFilter(q, 13, min(g * 9, 0.45), 4.5, borderType=cv2.BORDER_REPLICATE)
        even = cv2.GaussianBlur(q, (0, 0), 1.6, borderType=cv2.BORDER_REPLICATE)  # no terraces in slow gradients
        lg[a] = np.where(np.abs(even - q).max(2, keepdims=True) < g * 4, even, q)
    return np.maximum(np.exp(lg) - 4e-3, 0)


def gain_code(peak, m):
    """The smallest 8 bit code whose brightness covers the peak."""
    return np.clip(np.ceil((np.log2(np.maximum(peak / m, 2.0 ** -STOPS)) / STOPS + 1) * 255), 0, 255)


def gained(code):
    return 2.0 ** ((code / 255 - 1) * STOPS)


def light_map(L, m, path):
    """A picture of the light plus a small map of how bright each part is, so that a dim
    wall still gets all the levels a picture has."""
    size = len(L)
    n, k = 512, size // 512
    peak = L.max(2).reshape(n, k, n, k).max((1, 3))
    pad = np.pad(peak, 1, mode='edge')
    peak = np.max([pad[1 + y:n + 1 + y, 1 + x:n + 1 + x] for y in (-1, 0, 1) for x in (-1, 0, 1)], 0)
    code = gain_code(peak, m)
    for half in (False, True):
        A = L.reshape(size // 2, 2, size // 2, 2, 3).mean((1, 3)) if half else L
        g = np.asarray(Image.fromarray(code.astype(np.float32)).resize((len(A), len(A)), Image.BILINEAR))
        im = np.sqrt(np.clip(A / (m * gained(g)[:, :, None]), 0, 1)) * 255 + 0.5
        Image.fromarray(im.astype(np.uint8)).save(f'{path}_s.webp' if half else f'{path}.webp', quality=93 if half else 95, method=5, use_sharp_yuv=True)
    return code.astype(np.uint8)


def brightness(z, info, floors):
    """Typical light on the walls and furniture of each room, for the eye's exposure."""
    rng = np.random.default_rng(1)
    P, W, L = [], [], {'day': [], 'night': []}
    lm = {t: linear(z[f'lm_{t}'], info['M']) for t in L}
    H, WD = lm['day'].shape[:2]
    for i, c in enumerate(info['chunks']):
        if c['cls'] != 'A' or c['g']:
            continue
        v, f, uv = z[f'{i}_v'], z[f'{i}_f'], z[f'{i}_uv1']
        area = np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1) / 2
        k = np.maximum(1, np.minimum(400, (area * 40).astype(int)))
        t = np.repeat(np.arange(len(f)), k)
        a, b = rng.random((2, len(t)))
        flip = a + b > 1
        a[flip], b[flip] = 1 - a[flip], 1 - b[flip]
        w = np.stack([1 - a - b, a, b], 1)[:, :, None]
        P.append((v[f[t]] * w).sum(1))
        W.append((area / k)[t])
        q = (uv[f[t]] * w).sum(1)
        x, y = np.clip((q[:, 0] * WD).astype(int), 0, WD - 1), np.clip(((1 - q[:, 1]) * H).astype(int), 0, H - 1)
        for n in L:
            L[n].append(lm[n][y, x].mean(1))
    P, W, L = np.concatenate(P), np.concatenate(W), {n: np.concatenate(a) for n, a in L.items()}
    out = {}
    for r in floors:
        x0, z0, x1, z1 = ((r['r'][0] - 345) * 0.0112, (r['r'][1] - 380) * 0.0112, (r['r'][2] - 345) * 0.0112, (r['r'][3] - 380) * 0.0112)
        near = (P[:, 0] > x0 - .05) & (P[:, 0] < x1 + .05) & (P[:, 2] > z0 - .05) & (P[:, 2] < z1 + .05) & (P[:, 1] > .3) & (P[:, 1] < 2.3)
        res = {}
        for n in L:
            ok = near & (L[n] > 0.004)  # skip faces buried behind others
            res[n] = round(float(np.exp(np.average(np.log(L[n][ok]), weights=W[ok]))), 4) if ok.sum() > 20 else 0.3
        out[r['id']] = res
    return out


def run(did):
    z = np.load(B / 'bake' / f'{did}.npz')
    info = json.load(open(B / 'bake' / f'{did}.json'))
    spec = json.load(open(B / f'{did}.json', encoding='utf-8'))
    mats = json.load(open(B / f'mats_{did}.json', encoding='utf-8'))
    OUT.mkdir(exist_ok=True)
    allv = np.concatenate([z[f'{i}_v'] for i in range(len(info['chunks']))])
    maps = [linear(z[f'lm_{t}'], info['M']).copy() for t in ('day', 'night')]
    top = np.maximum(*[L.max(2) for L in maps])
    lo, hi = allv.min(0) - 1e-3, allv.max(0) + 1e-3
    scale = float((hi - lo).max())
    blob, table = bytearray(), []
    for i, c in enumerate(info['chunks']):
        v, n, uv, f = z[f'{i}_v'], z[f'{i}_n'], z[f'{i}_uv'], z[f'{i}_f']
        if c['cls'] == 'A' and not c['g']:
            # no pinholes or dark specks along seams: lit faces reach half a millimetre into
            # their neighbours, and faces buried between two pieces step back a little
            at = quads(f)[:, None] + np.arange(4)
            q = v[at]
            side = q - q.mean(1, keepdims=True)
            by = np.where(buried(z[f'{i}_uv1'][at], top), -1e-3, 5e-4)[:, None, None]
            v = v.copy()
            v[at] = q + np.sign(side) * (np.abs(side) > 5e-3) * by
        pos = np.zeros((len(v), 4), np.uint16)
        pos[:, :3] = np.round((v - lo) / scale * 65535)
        nr = np.zeros((len(v), 4), np.int8)
        nr[:, :3] = np.round(np.clip(np.nan_to_num(n), -1, 1) * 127)
        u0, us = uv.min(0), np.maximum(np.ptp(uv, axis=0), 1e-6)
        u = np.ascontiguousarray(np.round((uv - u0) / us * 65535).astype(np.uint16))
        cols = [pos.view(np.uint8).reshape(len(v), 8), nr.view(np.uint8).reshape(len(v), 4), u.view(np.uint8).reshape(len(v), 4)]
        kinds = ['pos', 'nor', 'uv']
        if c['cls'] == 'A':
            cols.append(np.ascontiguousarray(np.round(z[f'{i}_uv1'] * 65535).astype(np.uint16)).view(np.uint8).reshape(len(v), 4))
            kinds.append('lm')
        if c['cls'] == 'V':
            for t, L in zip(('day', 'night'), soften(v, n, f, [linear(z[f'{i}_{t}'], info['M']) for t in ('day', 'night')])):
                a = np.zeros((len(v), 4), np.uint8)
                g = np.ceil(gain_code(L.max(1), info['M']) / 5) * 5  # fewer different values, smaller file
                a[:, :3] = np.sqrt(np.clip(L / (info['M'] * gained(g)[:, None]), 0, 1)) * 255 + 0.5
                a[:, 3] = g
                cols.append(a)
                kinds.append(t)
        row = np.ascontiguousarray(np.concatenate(cols, 1))
        _, first, inv = np.unique(row.view(np.dtype((np.void, row.shape[1]))).ravel(), return_index=True, return_inverse=True)
        tri = inv.ravel()[f].astype(np.uint32)
        tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
        e = dict(m=c['m'], nv=len(first), ni=tri.size, uvo=[round(float(x), 5) for x in u0], uvs=[round(float(x), 5) for x in us], s=[])
        for k in ('L', 'g'):
            if c[k]:
                e[k] = c[k]
        if c['cls'] == 'G':
            e['glass'] = 1
        e['i'] = len(blob)
        blob += tri.tobytes()
        for k, a in zip(kinds, cols):
            e['s'].append([k, a.shape[1], len(blob)])
            blob += np.ascontiguousarray(a[first]).tobytes()
        table.append(e)
    (B / 'bake' / f'{did}.raw').write_bytes(bytes(blob))
    corners = [z[f'{i}_uv1'][a:a + 4] for i, c in enumerate(info['chunks']) if c['cls'] == 'A' for a in range(0, len(z[f'{i}_uv1']) - 3, 4)]
    codes = [light_map(degrain(L, corners), info['M'], OUT / f'{did}_{t}') for t, L in zip(('day', 'night'), carry(maps))]
    Image.fromarray(np.stack([*codes, codes[0] * 0], 2)).save(OUT / f'{did}_gain.webp', lossless=True, method=6)
    used = {c['m'] for c in info['chunks']}
    for m in sorted(used):  # scanned models bring their own pictures
        if m.startswith('a_'):
            src = next(p for p in (B / 'assets').glob('*/textures') if m[2:].startswith(p.parent.name))
            Image.open(src / f'{m[2:]}_diff_1k.jpg').convert('RGB').resize((512, 512), Image.LANCZOS).save(ROOT / 'textures' / f'{m}.webp', quality=80, method=5)
            mats[m] = dict(map=m, r=0.55 if 'leaves' in m or 'orbifolia' in m or 'anthurium' in m else 0.6, ds=1 if any(w in m for w in ('leaves', 'orbifolia', 'anthurium')) else 0)
    keep = ('c', 'r', 'm', 'e', 'ei', 'ein', 'o', 'ds', 'map', 'nor', 'ns', 'emap', 'glass', 'cc', 'sheen')
    data = dict(id=did, lo=[round(float(x), 5) for x in lo], scale=scale, M=info['M'], chunks=table, rooms=brightness(z, info, spec['plan']['floors']),
                mats={m: {k: v for k, v in mats[m].items() if k in keep and v not in (0, None, False)} for m in sorted(used) if m in mats},
                colliders=spec['colliders'], platforms=spec['meta'].get('platforms', []), interactive=spec['interactive'],
                floors=[dict(id=f['id'], room=f['room'], r=f['r']) for f in spec['plan']['floors']],
                gaps=[w['r'] for w in spec['plan']['walls'] if w['t'] in ('door', 'open') and not w.get('sill')])
    json.dump(data, open(B / 'bake' / f'{did}.pack.json', 'w'), separators=(',', ':'))
    print(did, len(table), 'chunks', round(len(blob) / 1e6, 2), 'MB raw,', sum(c['ni'] for c in table) // 3, 'triangles')


if __name__ == '__main__':
    for d in sys.argv[1:]:
        run(d)
