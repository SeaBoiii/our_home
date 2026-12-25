"""Paints the view from the windows (a high floor facing the sea off East
Coast Park) as a strip that wraps around the flat: textures/a_view_*.webp."""
import pathlib

import numpy as np
from PIL import Image, ImageFilter

from textures import fbm, srgb

OUT = pathlib.Path(__file__).resolve().parent.parent / 'textures'
WIDE, HT, OVER = 4096, 1365, 320  # half the circle, repeated twice; -34 m to +46 m at 60 m
W = WIDE + OVER  # painted a little longer, so that its end can fade into its beginning
HZ = int(HT * 46 / 80 - 0.0 * HT) + 10


def noise(w, h, seed, beta, sx=1, sy=1):
    n = 1024
    a = fbm(n, seed, beta)
    im = Image.fromarray((a * 255).astype('uint8')).resize((int(w / sx), int(h / sy)), Image.BICUBIC)
    t = np.asarray(im, dtype=np.float32) / 255
    return np.tile(t, (h // t.shape[0] + 1, w // t.shape[1] + 1))[:h, :w]


def paint(night):
    y, x = np.mgrid[0:HT, 0:W].astype(np.float32)
    v = np.clip((HZ - y) / HZ, 0, 1)[..., None]
    if not night:
        sky = np.array([0.80, 0.86, 0.90]) * (1 - v ** 0.55) + np.array([0.27, 0.46, 0.70]) * v ** 0.55
        c = noise(W, HT, 5, 1.75, 1, 1.9)
        cl = np.clip((c - 0.50) * 4.2, 0, 1)[..., None] * np.clip(1.25 - v * 0.9, 0, 1) * np.clip(v * 9, 0, 1)
        sky = sky * (1 - cl * 0.8) + np.array([0.97, 0.97, 0.96]) * cl * 0.8
        d = np.clip((y - HZ) / (HT - HZ), 0, 1)[..., None]
        sea = np.array([0.52, 0.66, 0.71]) * (1 - d) ** 1.6 + np.array([0.10, 0.30, 0.38]) * (1 - (1 - d) ** 1.6)
    else:
        sky = np.array([0.055, 0.075, 0.13]) * (1 - v ** 0.5) + np.array([0.008, 0.014, 0.035]) * v ** 0.5
        d = np.clip((y - HZ) / (HT - HZ), 0, 1)[..., None]
        sea = np.array([0.03, 0.045, 0.075]) * (1 - d) + np.array([0.006, 0.012, 0.022]) * d
    rip = noise(W, HT, 9, 1.1, 1, 9) - 0.5
    rip2 = noise(W, HT, 10, 0.9, 2.4, 14) - 0.5
    sea = sea * (1 + (rip * 0.5 + rip2 * 0.35)[..., None] * (0.25 + d))
    im = np.where((y < HZ)[..., None], sky, sea)
    haze = np.exp(-np.abs(y - HZ) / 16)[..., None] * (0.55 if not night else 0.4)
    im = im * (1 - haze) + (np.array([0.80, 0.85, 0.87]) if not night else np.array([0.06, 0.08, 0.12])) * haze
    # anchored ships waiting off the coast
    r = np.random.default_rng(1912)
    for _ in range(13):
        cx, L = int(r.uniform(0, W)), int(r.uniform(34, 92))
        hh, off = max(3, L // 11), int(r.uniform(1, 9))
        a = 0.45 if not night else 0.8
        col = np.array([0.30, 0.35, 0.40]) if not night else np.array([0.02, 0.025, 0.035])
        ys, xs = slice(HZ + off - hh, HZ + off), np.arange(cx - L // 2, cx + L // 2) % W
        im[ys][:, xs] = im[ys][:, xs]
        for yy in range(HZ + off - hh, HZ + off):
            im[yy, xs] = im[yy, xs] * (1 - a) + col * a
        tw = np.arange(cx + L // 4, cx + L // 4 + max(4, L // 8)) % W
        for yy in range(HZ + off - hh * 3, HZ + off - hh):
            im[yy, tw] = im[yy, tw] * (1 - a) + (np.array([0.75, 0.76, 0.75]) if not night else col) * a
        if night:
            for xx in xs[:: max(5, L // 7)]:
                im[HZ + off - hh - 2:HZ + off - hh, xx] = [1.4, 1.1, 0.7]
                im[HZ + off:HZ + off + 26, xx] += np.array([0.10, 0.075, 0.04]) * np.linspace(1, 0, 26)[:, None]
    # treetops of East Coast Park along the shore
    top = HZ + 210 + (noise(W, 1, 21, 1.6)[0] - 0.5) * 230 + (noise(W, 1, 22, 0.9, 0.5)[0] - 0.5) * 60
    leaf = noise(W, HT, 31, 1.25, 1.6, 1.6)
    leaf2 = noise(W, HT, 32, 0.8, 3, 3)
    m = (y > top[None, :] + (leaf - 0.5) * 95)[..., None]
    dep = np.clip((y - top[None, :]) / 420, 0, 1)
    lum = np.clip(0.30 + (leaf - 0.42) * 2.0 + (leaf2 - 0.5) * 0.9, 0.05, 1) * (1 - dep * 0.35)
    tree = lum[..., None] * (np.array([0.27, 0.36, 0.13]) if not night else np.array([0.012, 0.018, 0.014]))
    im = np.where(m, tree, im)
    out = Image.fromarray((srgb(np.clip(im, 0, 1)) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.6))
    # the strip repeats: what was painted past the end fades into the beginning
    a = np.asarray(out, dtype=np.float32)
    w = np.linspace(0, 1, OVER)[None, :, None]
    strip = a[:, :WIDE].copy()
    strip[:, :OVER] = a[:, :OVER] * w + a[:, WIDE:] * (1 - w)
    return Image.fromarray(strip.astype('uint8'))


if __name__ == '__main__':
    for n in (False, True):
        paint(n).save(OUT / f'a_view_{"night" if n else "day"}.webp', quality=84, method=5)
    print('views painted')
