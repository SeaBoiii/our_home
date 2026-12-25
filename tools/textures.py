"""Builds every surface texture once, for both Blender and the website.

Scanned CC0 materials are colour-graded to each design's palette; stone, tile,
cane and boucle are generated; artwork comes from tools/canvas_export.mjs.
Writes textures/<name>.webp and build/mats_<id>.json, which maps each material
to its images and settings.

    python tools/textures.py
"""
import concurrent.futures as cf
import hashlib
import json
import math
import os
import pathlib

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parent.parent
SCANS, CANVAS, OUT = ROOT / 'build' / 'assets', ROOT / 'build' / 'canvas', ROOT / 'textures'


def lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def hexlin(h):
    return lin(np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]))


def lum(h):
    return float(hexlin(h) @ [0.2126, 0.7152, 0.0722])


def load(name, part='diff', size=1024, rot=False):
    im = Image.open(SCANS / name / f'{part}.jpg').convert('RGB').resize((size, size), Image.LANCZOS)
    if rot:
        im = im.transpose(Image.ROTATE_90)
    a = np.asarray(im, dtype=np.float32) / 255
    if rot and part == 'nor':  # turn the encoded directions with the picture
        a = np.stack([1 - a[..., 1], a[..., 0], a[..., 2]], -1)
    return a


def grade(scan, target, k=1.0, keep=0.35, rot=False):
    """Recolour a scan to a target colour, keeping its relative detail."""
    a = lin(load(scan, rot=rot))
    det = a / a.reshape(-1, 3).mean(0)
    grey = det.mean(-1, keepdims=True)
    det = 1 + ((grey * (1 - keep) + det * keep) - 1) * k
    return hexlin(target) * np.clip(det, 0.02, 4)


def fbm(n, seed, beta=2.0, lo=1):
    """Tileable fractal noise in 0..1."""
    r = np.random.default_rng(seed)
    f = np.fft.fftfreq(n)[:, None] ** 2 + np.fft.rfftfreq(n)[None, :] ** 2
    f = np.sqrt(f) * n
    amp = np.where(f >= lo, 1 / np.maximum(f, 1) ** (beta / 1), 0)
    x = np.fft.irfft2(amp * np.exp(2j * np.pi * r.random(f.shape)), s=(n, n))
    x = (x - x.mean()) / x.std()
    return np.clip(0.5 + x * 0.18, 0, 1)


def normal(height, strength):
    gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    gy = (np.roll(height, 1, 0) - np.roll(height, -1, 0)) * strength
    n = np.stack([-gx, -gy, np.ones_like(gx)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True) * 0.5 + 0.5


def marble(c, vein, seed, veins=10):
    n = 1024
    y, x = np.mgrid[0:n, 0:n] / n
    warp = fbm(n, seed, 1.9) - 0.5
    warp2 = fbm(n, seed + 1, 1.7) - 0.5
    base = hexlin(c)[None, None] * (1 + (fbm(n, seed + 2, 1.8) - 0.5)[..., None] * 0.10)
    v = np.zeros((n, n))
    for i, f in enumerate((1, 2, 3)):
        ph = np.sin(2 * np.pi * (f * x + (1 if i != 1 else -1) * y) + warp * (13 + 5 * i) + warp2 * 6)
        v = np.maximum(v, np.clip(1 - np.abs(ph) * (16 + 22 * i), 0, 1) ** 1.6 * (0.9 - 0.27 * i) * fbm(n, seed + 5 + i, 1.4) * 1.5)
    k = min(1.0, 0.35 + veins / 22)
    return base * (1 - v[..., None] * k) + hexlin(vein)[None, None] * v[..., None] * k


def stone_tiles(c, n, grout, seed):
    """Large format honed stone: patches of a real scan, thin joints."""
    N = 1024
    a = lin(load('marble_01', size=2048))
    r = np.random.default_rng(seed)
    out = np.zeros((N, N, 3))
    h = np.ones((N, N))
    s = N // n
    # clear patches between the scan's own joints
    spots = [(20, 800), (480, 170), (480, 1520), (960, 90), (960, 720), (960, 1350), (1500, 170), (1500, 700), (1480, 1180)]
    soft = fbm(N, seed, 1.6)
    for i in range(n):
        for j in range(n):
            py, px = spots[r.integers(len(spots))]
            p = a[py:py + 360, px:px + 360]
            p = np.asarray(Image.fromarray((srgb(p) * 255).astype('uint8')).resize((s, s), Image.LANCZOS), dtype=np.float32) / 255
            p = lin(np.rot90(p, r.integers(4))[:, ::r.choice([-1, 1])])
            d = p / p.reshape(-1, 3).mean(0)
            out[i * s:(i + 1) * s, j * s:(j + 1) * s] = (1 + (d - 1) * 0.42) * (1 + (r.random() - 0.5) * 0.06)
            h[i * s:(i + 1) * s, j * s:(j + 1) * s][[0, 1, -1], :] = 0
            h[i * s:(i + 1) * s, j * s:(j + 1) * s][:, [0, 1, -1]] = 0
    out = out * hexlin(c) * (1 + (soft - 0.5)[..., None] * 0.12)
    out = np.where(h[..., None] < 0.5, hexlin(grout) * 0.8, out)
    return out, normal(np.asarray(Image.fromarray((h * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(1)), dtype=np.float32) / 255, 1.5)


def tiles(t, c, seed):
    N = 1024
    n, m = t.get('n', 4), t.get('m', t.get('n', 4))
    r = np.random.default_rng(seed)
    out, h = np.zeros((N, N, 3)), np.zeros((N, N))
    gw = max(2, round(t.get('g', 3) * 0.9))
    cols = t.get('cols') or [t.get('c', c)]
    yy, xx = np.mgrid[0:N, 0:N]
    wob = fbm(N, seed, 1.5)
    out[:] = hexlin(t.get('grout', '#cfcac2'))
    for i in range(n):
        for j in range(m):
            x0, x1 = round(N * i / n) + gw // 2, round(N * (i + 1) / n) - (gw + 1) // 2
            y0, y1 = round(N * j / m) + gw // 2, round(N * (j + 1) / m) - (gw + 1) // 2
            col = cols[(i * 7 + j * 3 + int(r.integers(3))) % len(cols)]
            if t.get('checker'):
                col = t['checker'] if (i + j) % 2 else t.get('c', c)
            f = 1 + (r.random() - 0.5) * max(0.05, t.get('vary', 0.05)) * (2.2 if t.get('zellige') else 1)
            out[y0:y1, x0:x1] = hexlin(col) * f
            u, v = np.linspace(-1, 1, x1 - x0)[None, :], np.linspace(-1, 1, y1 - y0)[:, None]
            e = np.minimum(1 - np.abs(u), 1 - np.abs(v))
            tilt = (r.random() - 0.5) * u + (r.random() - 0.5) * v if t.get('zellige') else 0
            h[y0:y1, x0:x1] = np.clip(e * 9, 0, 1) + tilt * 0.35
    if t.get('zellige'):
        out *= 1 + (wob - 0.5)[..., None] * 0.5
        h += (wob - 0.5) * 0.9
    elif t.get('checker'):
        out *= 1 + (wob - 0.5)[..., None] * 0.3
    return out, normal(h, 1.6)


def cane(c):
    N, S = 1024, 2
    im = Image.new('L', (N * S, N * S), 0)
    d = ImageDraw.Draw(im)
    p = N * S // 16
    for i in range(-16, 33):
        for off, w in ((-p * 0.14, 9), (p * 0.14, 9)):
            d.line([(0, i * p + off), (N * S, i * p + off)], fill=170, width=w)
            d.line([(i * p + off, 0), (i * p + off, N * S)], fill=200, width=w)
        d.line([(i * p + p // 2, 0), (i * p + p // 2 + N * S, N * S)], fill=235, width=13)
        d.line([(i * p + p // 2, 0), (i * p + p // 2 - N * S, N * S)], fill=255, width=13)
    h = np.asarray(im.filter(ImageFilter.GaussianBlur(2)).resize((N, N), Image.LANCZOS), dtype=np.float32) / 255
    a = hexlin(c)[None, None] * (0.16 + 0.95 * h[..., None]) * (0.92 + 0.16 * fbm(N, 3, 1.0)[..., None])
    return a, normal(h, 2.2)


def boucle(c, seed=4):
    """Looped wool: small uneven nubs crowded together, each with a curl in it."""
    N, n = 512, 74
    r = np.random.default_rng(seed)
    g = np.stack(np.meshgrid(np.arange(n), np.arange(n)), -1).reshape(-1, 2) + r.uniform(-0.55, 1.55, (n * n, 2))
    pts, size = (g / n * N) % N, r.uniform(0.75, 1.3, n * n)
    top, second, who = np.full((N, N), 9e9), np.full((N, N), 9e9), np.zeros((N, N), int)
    k = 14
    dy, dx = np.mgrid[-k:k + 1, -k:k + 1]
    for i, (x, y) in enumerate(pts):
        X, Y = (int(x) + dx) % N, (int(y) + dy) % N
        d = np.hypot(dx - x % 1, dy - y % 1) / size[i]
        a, b = top[Y, X], second[Y, X]
        second[Y, X], top[Y, X], who[Y, X] = np.minimum(np.maximum(a, d), b), np.minimum(a, d), np.where(d < a, i, who[Y, X])
    dome = np.clip((second - top) / 5.0, 0, 1) ** 0.6
    curl = np.sin(top * 1.7 + r.uniform(0, 6.28, n * n)[who])
    h = dome * (0.93 + 0.07 * curl) * r.uniform(0.7, 1.0, n * n)[who]
    return hexlin(c)[None, None] * (0.78 + 0.36 * h[..., None]), normal(h, 1.5)


def fur(c, seed):
    """Tabby: soft bands across the body, fine hairs along it."""
    N = 512
    u = np.arange(N)[None, :] / N
    wob = fbm(N, seed, 1.9) - 0.5
    band = 0.5 + 0.5 * np.sin(2 * np.pi * (6 * u + 1.7 * wob))
    band = np.clip((band - 0.42) / 0.4, 0, 1) * np.clip(fbm(N, seed + 1, 1.6) * 2.2 - 0.35, 0, 1)
    r = np.random.default_rng(seed)
    f = np.fft.rfft2(r.standard_normal((N, N)))
    fy, fx = np.fft.fftfreq(N)[:, None] * N, np.fft.rfftfreq(N)[None, :] * N
    hair = np.fft.irfft2(f * np.exp(-(fx / 16) ** 2 - ((np.abs(fy) - 70) / 50) ** 2), s=(N, N))
    hair /= hair.std()
    base, L = hexlin(c)[None, None], lum(c)
    dark = base * (np.array([0.62, 0.56, 0.5]) if L > 0.5 else np.array([0.42, 0.30, 0.24]) if L > 0.25 else 0.4)
    a = base * (1 - band[..., None]) + dark * band[..., None]
    return a * (1 + 0.13 * hair[..., None]), normal(hair * 0.5, 0.5)


def save(a, key, linear=True, size=None, q=82):
    path = OUT / f'{key}.webp'
    im = Image.fromarray((np.clip(srgb(a) if linear else a, 0, 1) * 255 + 0.5).astype('uint8'))
    if size:
        im = im.resize((size, size), Image.LANCZOS)
    im.save(path, quality=q, method=5)
    return key


def make(job):
    """job: (key, material name, material definition) -> result entry"""
    key, name, d = job
    t = {'k': d['tex']} if isinstance(d['tex'], str) else d['tex']
    k, c = t['k'], t.get('c') or d.get('c', '#cccccc')
    seed = int(key, 16) % 9999
    e, nor, scan = {}, None, None
    if k == 'grain':
        L = lum(c)
        scan, k2, rot = (('black_walnut_veneer_02', 0.9, True) if L < 0.12 else ('teak_veneer', 0.8, True) if L < 0.22 else ('oak_veneer_01', 0.75, False))
        a = grade(scan, c, k2, 0.12, rot=rot != (not t.get('vertical')))
        g = a @ np.array([0.2126, 0.7152, 0.0722])
        a = a * 0.84 + g[..., None] * 0.16  # scans of oiled wood run orange under warm light
        nor, e['ts'], e['ns'] = load(scan, 'nor', 512, rot != (not t.get('vertical'))), 1.3, 0.25
    elif k == 'wood':
        scan = 'laminate_floor_02' if lum(c) > 0.2 else 'oak_wood_planks'
        a, nor, e['ts'], e['ns'] = grade(scan, c, 0.62, 0.2), load(scan, 'nor', 512), 1.7, 0.5
    elif k == 'herring':
        a, nor, e['ts'], e['ns'] = grade('herringbone_parquet', c, 0.75, 0.4), load('herringbone_parquet', 'nor', 1024), 1.6, 0.6
    elif k == 'limewash':
        a = grade('white_plaster_02', c, 0.2, 0.0)
        e['ts'] = 2.6
    elif k == 'marble':
        a = marble(c, '#8d8478' if lum(c) > 0.4 else '#cbb98f', seed, t.get('veins', 9))
        e['ts'] = 1.7
    elif k == 'travertine':
        n = t.get('n', 2)
        a, nor = stone_tiles(c, n, t.get('grout', '#cdbfa8'), seed)
        e['ts'], e['ns'] = {1: 1.4, 2: 1.5, 4: 1.6}.get(n, 1.5), 0.5
    elif k == 'tile':
        a, nor = tiles(t, c, seed)
        e['ns'] = 0.7
    elif k == 'rattan':
        a, nor = cane(c)
        e['ts'], e['ns'] = 0.2, 0.9
    elif k == 'boucle':
        a, nor = boucle(c)
        e['ts'], e['ns'] = 0.42, 0.9
    elif k == 'fur':
        a, nor = fur(c, seed)
        e['ts'], e['ns'], e['sheen'] = 1, 0.6, 1
    elif k == 'fabric':
        soft = 'velvet' in name.lower()
        scan = 'crepe_satin' if soft else 'rough_linen'
        a, nor = grade(scan, c, 0.5 if soft else 1.5, 0.0), load(scan, 'nor', 512)
        e['ts'], e['ns'] = 0.5, 0.35 if soft else 0.8
        if soft:
            e['sheen'] = 1
    elif k in ('zellij', 'persian', 'kilim', 'berber'):  # drawn in the browser, given a surface here
        ck = hashlib.md5(json.dumps([t, d.get('c')], separators=(',', ':'), ensure_ascii=False).encode()).hexdigest()[:10]
        im = np.asarray(Image.open(CANVAS / f'{ck}.png').convert('RGB'), dtype=np.float32) / 255
        N = max(im.shape[:2])
        rough = fbm(N, seed, 1.5 if k == 'zellij' else 0.55, 1 if k == 'zellij' else 40)[:im.shape[0], :im.shape[1]]
        a = lin(im) * (1 + (rough - 0.5)[..., None] * (0.35 if k == 'zellij' else 0.5))
        if k == 'zellij':
            g = np.array([int(t.get('grout', '#d8c7a4')[i:i + 2], 16) / 255 for i in (1, 3, 5)])
            joint = np.clip(np.abs(im - g).sum(-1) * 5, 0, 1)
            nor, e['ns'] = normal(np.asarray(Image.fromarray((joint * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.6)), dtype=np.float32) / 255 + (rough - 0.5) * 1.1, 1.5), 0.7
        else:
            nor, e['ns'] = normal(rough, 2.4), 0.8
    else:  # artwork drawn in the browser
        ck = hashlib.md5(json.dumps([t, d.get('c')], separators=(',', ':'), ensure_ascii=False).encode()).hexdigest()[:10]
        im = Image.open(CANVAS / f'{ck}.png').convert('RGB')
        im.thumbnail((2048, 2048))
        im.save(OUT / f'{key}.webp', quality=86, method=5)
        return key, {'map': key}
    save(a, key, size=512 if k in ('boucle', 'fabric', 'rattan', 'fur') else None)
    e['map'] = key
    if nor is not None:
        save(nor, key + 'n', linear=False, size=512, q=80)
        e['nor'] = key + 'n'
    return key, e


LEATHER = {'leather'}


def main():
    OUT.mkdir(exist_ok=True)
    specs = {k: json.load(open(ROOT / 'build' / f'{k}.json', encoding='utf-8')) for k in json.load(open(ROOT / 'build' / 'shots.json', encoding='utf-8'))}
    fin = ROOT / 'build' / 'finishes.json'  # the builder's finishes, written by tools/pieces.mjs
    if fin.exists():
        f = json.load(open(fin, encoding='utf-8'))
        specs['pieces'] = {'mats': {**f['fixed'], **{f'{g}/{i}': dict(d, _name=n) for g, fs in f['groups'].items() for i, n, d in fs}}}
    jobs = {}
    for did, s in specs.items():
        for name, d in s['mats'].items():
            if d.get('tex'):
                name = d.get('_name', name)
                soft = 'velvet' in name.lower()
                key = hashlib.md5(json.dumps([d['tex'], d.get('c'), soft]).encode()).hexdigest()[:8]
                d['_key'] = key
                jobs[key] = (key, name, d)
    with cf.ProcessPoolExecutor(min(12, os.cpu_count())) as ex:
        done = dict(ex.map(make, jobs.values()))
    for did, s in specs.items():
        out = {}
        for name, d in s['mats'].items():
            e = {k: v for k, v in d.items() if k not in ('tex', '_key', '_name', 'bump', 'env', 'cc')}
            if d.get('cc'):
                e['cc'] = d['cc']
            if '_key' in d:
                e.update(done[d['_key']])
            out[name] = e
        json.dump(out, open(ROOT / 'build' / f'mats_{did}.json', 'w'), indent=0)
    keep = {f'{v}.webp' for e in done.values() for k, v in e.items() if k in ('map', 'nor')}
    unused = sorted(f.name for f in OUT.glob('*.webp') if f.name not in keep and not f.name.startswith('a_'))
    if unused:
        print('no longer used by any design:', *unused)
    print(len(jobs), 'materials,', round(sum(f.stat().st_size for f in OUT.glob('*.webp')) / 1e6, 1), 'MB')


if __name__ == '__main__':
    main()
