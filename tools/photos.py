"""Turns Blender's stills into the site's pictures.

    python tools/photos.py            # every design that has stills
    python tools/photos.py d5

build/stills/d5_living.png  ->  img/d5/living-960.webp, living-1920.webp
plus material swatches, the share card, the icon and js/photos.js, which
holds each photo's average colour (shown while it loads) and a version tag.
"""
import hashlib
import json
import pathlib
import re
import sys

from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parent.parent
S, OUT = ROOT / 'build' / 'stills', ROOT / 'img'


def one(p):
    m = re.fullmatch(r'(d\d)_([a-z0-9]+?)(_night)?', p.stem)
    if not m:
        return None
    did, sid, night = m.groups()
    im = Image.open(p)
    (OUT / did).mkdir(parents=True, exist_ok=True)
    cut = sid in ('model', 'plan')
    im = soften(im.convert('RGBA'), 0.45 if night else 1) if cut else im.convert('RGB')
    for w in ((900, 1800) if cut else (960, 1920)):
        h = round(w * im.height / im.width)
        t = im.resize((w, h), Image.LANCZOS) if im.width != w else im
        if im.width > w * 1.3 and not cut:
            t = t.filter(ImageFilter.UnsharpMask(0.6, 40, 2))
        t.save(OUT / did / f'{sid}{"-night" if night else ""}-{w}.webp', quality=(84 if w < 1000 else 80), alpha_quality=85, method=5)
    r, g, b = (int(v) for v in im.convert('RGB').resize((1, 1), Image.BOX).getpixel((0, 0)))
    return f'{did}/{sid}', 1 if night else 0, f'#{r:02x}{g:02x}{b:02x}'


def soften(im, strength):
    """Fades a cutaway's ground shadow out before the edge of the picture."""
    a = np.asarray(im, np.float32).copy()
    h, w = a.shape[:2]
    y, x = np.mgrid[0:h, 0:w]
    edge = np.minimum.reduce([x / w, (w - 1 - x) / w, y / h, (h - 1 - y) / h]) / 0.07
    if strength < 1:  # on the dark page a straight-edged fade shows as a box, so round it off
        ex, ey = (np.clip(np.minimum(v, n - 1 - v) / n / 0.24, 0, 1) for v, n in ((x, w), (y, h)))
        edge = (ex * ex * (3 - 2 * ex)) * (ey * ey * (3 - 2 * ey))
    al = a[..., 3] / 255
    shadow = (a[..., :3].max(-1) < 12) & (al < 0.97)
    soft = np.clip((al - 0.035) / 0.965, 0, 1) * np.clip(edge, 0, 1) ** 0.8 * strength
    a[..., 3] = np.where(shadow, soft, al) * 255
    return Image.fromarray(a.round().astype(np.uint8), 'RGBA')


def swatches(did):
    """A square of each material on the palette, 60 cm across."""
    meta = json.load(open(ROOT / 'build' / f'mats_{did}.json', encoding='utf-8'))
    src = (ROOT / 'js' / 'designs.js').read_text(encoding='utf-8')
    block = src.split(f"key: '{did}'")[1].split('palette: [')[1].split('],\n')[0]
    for k in re.findall(r"', '(\w+)'\]", block + ']'):
        m = meta[k]
        if m.get('map'):
            im = Image.open(ROOT / 'textures' / f'{m["map"]}.webp').convert('RGB')
            ts = m.get('ts') or [1, 1]
            tw, th = (ts, ts) if isinstance(ts, (int, float)) else ts
            w, h = max(1, round(im.width * min(1, 0.6 / tw))), max(1, round(im.height * min(1, 0.6 / th)))
            c = im.crop(((im.width - w) // 2, (im.height - h) // 2, (im.width - w) // 2 + w, (im.height - h) // 2 + h))
            s = min(c.size)
            c = c.crop((0, 0, s, s)) if abs(c.width / c.height - 1) > 0.02 else c
            c = c.resize((480, 480), Image.LANCZOS)
        else:
            c = Image.new('RGB', (480, 480), m['c'])
        (OUT / did).mkdir(parents=True, exist_ok=True)
        c.save(OUT / did / f'm-{k}.webp', quality=82, method=5)


def icon():
    """The ship on a night-blue tile."""
    n = 720
    im = Image.new('RGB', (n, n), '#12262d')
    d = ImageDraw.Draw(im)
    u = n / 24
    p = lambda *a: [(x * u, y * u) for x, y in a]
    for x in (8.1, 10.7, 13.3, 15.9):
        d.polygon(p((x - 0.75, 11.6), (x + 0.75, 11.6), (x + 1.05, 6.6), (x - 0.45, 6.6)), fill='#e0a24a')
        d.polygon(p((x - 0.53, 8), (x + 0.97, 8), (x + 1.05, 6.6), (x - 0.45, 6.6)), fill='#0a161b')
    d.rectangle([*p((6.2, 11.3))[0], *p((17.8, 14.2))[0]], fill='#ffffff')
    d.polygon(p((3, 13.9), (21, 13.9), (18.8, 18.8), (5.8, 18.8)), fill='#ffffff')
    im.resize((180, 180), Image.LANCZOS).save(OUT / 'icon.png', optimize=True)


def run(only):
    OUT.mkdir(exist_ok=True)
    stills = [p for p in sorted(S.glob('*.png')) if not only or p.stem[:2] in only]
    with ThreadPoolExecutor(8) as ex:
        res = [r for r in ex.map(one, stills) if r]
    f = ROOT / 'js' / 'photos.js'
    tone = json.loads(f.read_text(encoding='utf-8').split('=', 1)[1].rsplit(';', 1)[0])['tone'] if f.exists() else {}
    for k, n, c in res:
        tone.setdefault(k, [c, c])[n] = c
    for did in only or json.load(open(ROOT / 'build' / 'shots.json', encoding='utf-8')):
        swatches(did)
    icon()
    share = S / 'd5_living.png'
    if share.exists():
        im = Image.open(share).convert('RGB')
        h = round(im.width * 630 / 1200)
        top = (im.height - h) // 2
        im.crop((0, top, im.width, top + h)).resize((1200, 630), Image.LANCZOS).save(OUT / 'share.jpg', quality=86)
    v = hashlib.md5(b''.join(p.read_bytes() for p in sorted(OUT.rglob('*.webp')))).hexdigest()[:6]
    f.write_text('// Written by tools/photos.py: average colours [day, night] and a version tag.\nexport const PHOTOS = ' + json.dumps({'v': v, 'tone': dict(sorted(tone.items()))}, indent=1) + ';\n', encoding='utf-8', newline='\n')
    print(len(res), 'pictures,', round(sum(p.stat().st_size for p in OUT.rglob('*') if p.is_file()) / 1e6, 1), 'MB in img/')


if __name__ == '__main__':
    run(sys.argv[1:])
