"""Small pictures for the builder: one of each piece, one swatch of each finish,
and the average colour of every finish (build/tones.json) for the live lighting.

    python tools/pieces_pictures.py [--tones]
"""
import json
import pathlib
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parent.parent
B, T, OUT = ROOT / 'build', ROOT / 'textures', ROOT / 'img' / 'p'


def tone(m):
    """Average colour, in linear light, as the eye would add it up."""
    if m.get('map') and (T / f'{m["map"]}.webp').exists():
        a = np.asarray(Image.open(T / f'{m["map"]}.webp').convert('RGB').resize((64, 64), Image.BOX), np.float32) / 255
        a = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4).reshape(-1, 3).mean(0)
    else:
        a = np.array([int(m.get('c', '#cccccc')[i:i + 2], 16) / 255 for i in (1, 3, 5)])
        a = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
    return [round(float(v), 3) for v in a]


def thumb(job):
    p, lit = job
    im = np.asarray(Image.open(p).convert('RGBA'), np.float32).copy()
    n = im.shape[0]
    y, x = np.mgrid[0:n, 0:n] / (n - 1)
    edge = np.clip(np.minimum.reduce([x, 1 - x, y, 1 - y]) / 0.16, 0, 1)
    edge = edge * edge * (3 - 2 * edge)
    ground = (im[..., :3].max(-1) < 40) & (im[..., 3] < 245)  # the shadow, not the piece: fade it before the edge
    im[..., 3] = np.where(ground, im[..., 3] * edge * 0.8, im[..., 3])
    if lit:  # lamps sit on a dark tile, so let them glow
        glow = (im[..., :3].min(-1) > 214) & (im[..., 3] > 128)
        g = Image.fromarray((glow * 255).astype(np.uint8))
        a = sum(np.asarray(g.filter(ImageFilter.GaussianBlur(r)), np.float32) * w for r, w in ((7, 0.55), (22, 0.9), (52, 1.1)))
        a = np.clip(a, 0, 225) * edge * (1 - im[..., 3] / 255)
        t = a + im[..., 3]
        im[..., :3] = np.where(t[..., None] > 0, (np.array([255, 206, 138]) * a[..., None] + im[..., :3] * im[..., 3:]) / np.maximum(t[..., None], 1), 0)
        im[..., 3] = t
    Image.fromarray(im.round().astype(np.uint8), 'RGBA').resize((288, 288), Image.LANCZOS).save(OUT / f'{p.stem}.webp', quality=82, alpha_quality=80, method=5)


def swatch(job):
    name, m = job
    if m.get('map'):
        im = Image.open(T / f'{m["map"]}.webp').convert('RGB')
        ts = m.get('ts')
        k = min(1, 0.45 / ts) if ts else 1
        w, h = max(8, round(im.width * k)), max(8, round(im.height * k))
        s = min(w, h) if ts else min(im.size)
        x, y = (im.width - s) // 2, (im.height - s) // 2
        im = im.crop((x, y, x + s, y + s)).resize((112, 112), Image.LANCZOS)
    else:
        im = Image.new('RGB', (112, 112), m['c'])
    im.save(OUT / f'f-{name.replace("/", "-")}.webp', quality=80, method=5)


def finishes():
    """Every material the builder can show: the catalogue's, and each design's own as d6:walnut."""
    mats = json.load(open(B / 'mats_pieces.json', encoding='utf-8'))
    for f in sorted(B.glob('mats_d?.json')):
        mats.update({f'{f.stem[5:]}:{k}': m for k, m in json.load(open(f, encoding='utf-8')).items()})
    return mats


def scans():
    """Colour pictures of the scanned models the catalogue uses, if no design brought them already."""
    names = {c['m'] for f in (B / 'pieces').glob('*.json') for c in json.load(open(f))['chunks'] if c['m'].startswith('a_')}
    for n in sorted(names):
        if not (T / f'{n}.webp').exists():
            src = next(p for p in (B / 'assets').glob('*/textures') if n[2:].startswith(p.parent.name))
            Image.open(src / f'{n[2:]}_diff_1k.jpg').convert('RGB').resize((512, 512), Image.LANCZOS).save(T / f'{n}.webp', quality=80, method=5)
            print('added', n)


def main():
    scans()
    mats = finishes()
    with ThreadPoolExecutor(8) as ex:
        tones = dict(zip(mats, ex.map(tone, mats.values())))
    for f in T.glob('a_*.webp'):
        tones[f.stem] = tone({'map': f.stem})
    json.dump(tones, open(B / 'tones.json', 'w'))
    if '--tones' in sys.argv:
        return
    OUT.mkdir(parents=True, exist_ok=True)
    ids = json.load(open(B / 'pieces.json', encoding='utf-8'))['pieces']
    own = json.load(open(B / 'swatches.json', encoding='utf-8'))
    with ThreadPoolExecutor(8) as ex:
        list(ex.map(thumb, [(B / 'pieces' / f'{i}.png', p['cat'] == 'lights') for i, p in ids.items()]))
        list(ex.map(swatch, [(k, m) for k, m in mats.items() if '/' in k] + [(k, mats[m]) for k, m in own.items()]))
    print(len(ids), 'pictures and', sum('/' in k for k in mats) + len(own), 'swatches,', round(sum(f.stat().st_size for f in OUT.glob('*.webp')) / 1e6, 2), 'MB')


if __name__ == '__main__':
    main()
