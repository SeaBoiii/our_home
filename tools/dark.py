"""Lists baked pieces that caught no light by day or night: usually a surface
facing the wrong way.  python tools/dark.py [d1 d2 ...]"""
import json
import pathlib
import sys

import numpy as np

B = pathlib.Path(__file__).resolve().parent.parent / 'build' / 'bake'


def islands(f, n):
    p = np.arange(n)
    while True:  # label propagation until the labels settle
        m = p[f].min(1)
        q = p.copy()
        for i in range(3):
            np.minimum.at(q, f[:, i], m)
        q = q[q]
        if (q == p).all():
            return p
        p = q


for d in sys.argv[1:] or [p.stem for p in sorted(B.glob('d?.npz'))]:
    a, t = np.load(B / f'{d}.npz'), json.load(open(B / f'{d}.json'))
    out = []
    for i, c in enumerate(t['chunks']):
        if c['cls'] != 'V':
            continue
        v, f = a[f'{i}_v'], a[f'{i}_f'].astype(int)
        lit = np.maximum(a[f'{i}_day'].max(1), a[f'{i}_night'].max(1))
        w = np.round(v, 4)
        _, inv = np.unique(w, axis=0, return_inverse=True)
        g = islands(inv.ravel()[f], inv.max() + 1)[inv.ravel()]
        area = np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1) / 2
        for k in np.unique(g):
            m = g == k
            s = area[m[f[:, 0]]].sum()
            if s > 0.01 and (lit[m] < 6).mean() > 0.8:
                p = v[m].mean(0)
                out.append((round(float(s), 3), c['m'], [round(float(x), 2) for x in p]))
    out.sort(reverse=True)
    print(d, len(out), 'dark pieces', *out[:14], sep='\n   ')
