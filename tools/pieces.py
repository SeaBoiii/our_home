"""Turns the builder's catalogue into small web models with soft shading, a
picture of each piece, and what the live lighting needs to know about it.

    node tools/pieces.mjs && python tools/textures.py
    blender -b --factory-startup -P tools/pieces.py -- [--only sofa3,lampTable] [--missing] [--part 0/3] [--no-pictures]
    node tools/pieces_pack.mjs

Reads build/pieces.json, build/finishes.json and build/mats_pieces.json; writes
build/pieces/<id>.raw + .json and build/pieces/<id>.png.
"""
import json
import math
import os
import sys
import zlib

import bpy
import numpy as np
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
import geometry as G  # noqa: E402
import scene as S  # noqa: E402

B, OUT = S.B, os.path.join(S.B, 'pieces')
GLOW = {'lamp', 'led', 'halo', 'shade', 'paperLantern', 'amber', 'capiz', 'screen', 'rgb', 'neonSign'}
SOFT = {'led', 'halo', 'neonSign', 'screen', 'rgb'}
SPINDLY = ('pachira_aquatica_01', 'calathea_orbifolia_01', 'anthurium_botany_01', 'potted_plant_04')


def plain(m):
    """d6:walnut -> walnut: a design's own material without the design."""
    return m.split(':')[-1]


def parts_of(it, ts, idx):
    """Meshes of one primitive in its own frame: [(material, part)]."""
    k, m, soft = it['k'], it['m'], it.get('soft')
    if k == 'asset':
        src, size = S.scan(it['src'], it['nodes'], False)
        s = it['h'] / size[1]
        if it.get('w'):
            s = min(s, it['w'] / max(size[0], size[2]))
        a = it.get('spin', 0)
        R = np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]]) * s
        return [(m if m != '__own' else f'a_{own}', dict(v=p['v'] @ R.T, n=p['n'] @ R.T / s, uv=p['uv'], f=p['f'])) for own, p in src]
    if k == 'cat':
        ps = [S.cat_part(it.get('pose', 'curl'))]
    elif k == 'box':
        s = it['s']
        if min(s) <= 0:
            return []
        if soft:
            big = max(s)
            ps = G.soft_box(s, soft, ts, cell=max(0.06, big / 26) if it.get('wr') else max(0.09, big / 14), rs=2 if soft < 0.03 else 3, puff=soft * 0.75 if it.get('seam') else 0, pinch=it.get('pinch', False), wr=it.get('wr', 0), seed=idx)
        else:
            ps = G.box(s, ts, cell=0.3 if max(s) > 0.3 else None)
    elif k == 'cyl':
        ps = G.cylinder(it['r'], it.get('rb', it['r']), it['h'], it.get('seg', 20), ts, soft or 0, it.get('open', False))
    elif k == 'sph':
        ps = G.sphere(it['r'], ts)
    elif k == 'tor':
        ps = G.torus(it['R'], it['r'], it.get('arc'))
    elif k == 'arc':
        ps = G.arc(it['r'], it['h'], it['t'], it['a'], it['da'], ts)
    elif k == 'lathe':
        ps = G.lathe(it['pts'], it.get('seg', 32), ts)
    elif k == 'grid':
        ps = G.grid(it['pts'], it['nu'], it.get('uv'), it.get('flip', False))
    elif k == 'curtain':
        ps = G.curtain(it['s'], it['n'], idx)
    elif k == 'mesh':
        v = np.array(it['v'], float)
        ps = [G.part(v, v[:, :2] * 0, it['f'], v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-9) if it.get('round') else None)]
    elif k == 'pnl':
        w, h, n = *it['s'], 9  # finely enough that the shadow of a frame stays at its edge
        u, v = (a.ravel() for a in np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, n)))
        ps = [dict(v=np.stack([(u - 0.5) * w, (v - 0.5) * h, 0 * u], 1), n=np.tile([0., 0, 1], (n * n, 1)), uv=np.stack([u, v], 1), f=G.grid_faces(n, n))]
    elif k == 'ext':
        ps = G.prism(it['pts'], it['h'], ts)
    else:
        raise ValueError(k)
    sc = np.array(it.get('sc') or (1, 1, 1), float)
    if it.get('sc'):
        ps = [dict(p, v=p['v'] * sc, n=(p['n'] / sc) / np.maximum(np.linalg.norm(p['n'] / sc, axis=1, keepdims=True), 1e-9)) for p in ps]
    return [(m, p) for p in ps]


def blocks(it, verts):
    """The primitive as a box for the light grid: centre, half sizes, turn, material, how solid."""
    if it['k'] == 'mesh' or plain(it['m']) in ('glassClear', 'shade', 'paperLantern', 'lamp', 'amber', 'glassTeal', 'glassAmber', 'mintTea', 'led', 'halo'):
        return None
    R = np.array(G.quat(it['q']))
    q = (verts - it['p']) @ R
    lo, hi = q.min(0), q.max(0)
    h, c = (hi - lo) / 2, R @ ((hi + lo) / 2) + it['p']
    if it['k'] in ('cyl', 'lathe', 'sph'):
        h = h * [0.886, 1 if it['k'] == 'cyl' else 0.92, 0.886]
    a = 0.3 if it['k'] == 'asset' and it['src'] in SPINDLY else 0.35 if plain(it['m']).startswith('sheer') else 1
    return dict(p=[round(float(v), 3) for v in c], h=[round(float(v), 3) for v in h], m=None if np.allclose(R, np.eye(3), atol=1e-3) else [round(float(v), 4) for v in R.ravel()], c=it['m'], a=a, _v=float(np.prod(np.maximum(h, 0.01)) * 8 * a))


def lamps_of(p):
    """Where the light comes from: the lamps drawn into the piece, or its glowing strips."""
    if 'lampList' in p:
        return p['lampList']
    lm, out = p.get('lm'), []
    if not lm:
        return out
    if p.get('lamp'):
        for l in p['lights']:
            if l['k'] in ('point', 'spot'):
                out.append(dict(p=l['p'], lm=lm))
        return out
    strips = [i for i in p['items'] if i['m'] in SOFT]
    if not strips:
        return out
    long = [(max(i['s']) if i['k'] in ('box', 'pnl') else i.get('h', 0.1)) for i in strips]
    if len(strips) > 8:  # an arch of short rods: one light in the middle of it
        c = np.mean([i['p'] for i in strips], 0)
        return [dict(p=[float(c[0]), float(c[1]), float(c[2]) + 0.12], span=[0.4, 0.2, 0], lm=lm)]
    for i, n in zip(strips, long):
        ax = int(np.argmax(i['s'])) if i['k'] == 'box' else 0
        d = np.array(G.quat(i['q']))[:, ax] * n / 2 * 0.9
        out.append(dict(p=[round(float(v), 3) for v in i['p']], span=[round(float(v), 3) for v in d], lm=round(lm * n / sum(long))))
    return out


def shade(pid, vs, fs, at):
    """Soft contact shading for every corner, with the floor (and the wall behind) in place."""
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    root = bpy.context.scene.collection
    ob = S.mesh_object('p', vs, fs, G.smooth_normals(vs, fs), None, None, root)
    m = bpy.data.materials.new('w'); m.use_nodes = True
    ob.data.materials.append(m)
    ob.data.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT')
    ob.data.color_attributes.active_color_index = 0
    r = 6
    if at in ('floor', 'rug', 'top', 'window'):
        S.mesh_object('floor', np.array([[-r, -0.002, -r], [r, -0.002, -r], [r, -0.002, r], [-r, -0.002, r]], float), np.array([[0, 2, 1], [0, 3, 2]]), np.tile([0., 1, 0], (4, 1)), None, None, root)
    if at in ('wall', 'window'):
        S.mesh_object('wall', np.array([[-r, -r, -0.002], [r, -r, -0.002], [r, r, -0.002], [-r, r, -0.002]], float), np.array([[0, 1, 2], [0, 2, 3]]), np.tile([0., 0, 1], (4, 1)), None, None, root)
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    c = np.empty(len(vs) * 4, np.float32)
    ob.data.color_attributes['ao'].data.foreach_get('color', c)
    return np.clip(c.reshape(-1, 4)[:, 0], 0, 1)


def picture(pid, p, chunks, mats, lo, hi):
    """A studio picture on a transparent ground."""
    for coll in (bpy.data.objects, bpy.data.lights, bpy.data.meshes, bpy.data.materials):
        for x in list(coll):
            coll.remove(x)
    sc, root = bpy.context.scene, bpy.context.scene.collection
    lit = bool(p.get('lm') or p.get('lampList')) and p['cat'] == 'lights'
    for m, c in chunks.items():
        if plain(m) == 'glassClear':  # invisible in a small picture, but slow and grainy
            continue
        d = mats[m] if m in mats else {}
        if plain(m) in GLOW or d.get('e'):
            d = dict(d, ei=1.6 if lit else 0.25, ein=1.6)
        S.mesh_object(m, c['v'], c['f'], c['n'], c['uv'], S.material(m, d, False), root)
    c, size = (lo + hi) / 2, hi - lo
    rad = max(0.12, float(np.linalg.norm(size)) / 2)
    flat = p['at'] == 'rug'
    if p['at'] in ('floor', 'rug', 'top'):
        bpy.ops.mesh.primitive_plane_add(size=rad * 14, location=(c[0], -c[2], lo[1] - 0.002))
        bpy.context.active_object.is_shadow_catcher = True
    d = Vector((-0.55, -1.0, 0.52 if not flat else 1.25) if p['at'] not in ('wall', 'ceiling') else (-0.5, -1.0, 0.16 if p['at'] == 'wall' else {'down4': -1.25, 'down1': -1.25, 'can': -0.42}.get(pid, -0.12))).normalized()
    cd = bpy.data.cameras.new('c'); cd.lens, cd.sensor_width = 85, 36
    cam = bpy.data.objects.new('c', cd); root.objects.link(cam)
    t = Vector((c[0], -c[2], c[1]))
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    # close in until the piece fills the frame
    pts = np.concatenate([x['v'] for x in chunks.values()]) @ S.UP.T - np.array(t)
    Rm = np.array(cam.rotation_euler.to_matrix())
    q = pts @ Rm
    half = math.tan(math.atan(18 / 85)) * 0.9
    dist = float(np.max(np.maximum(np.abs(q[:, 0] - (q[:, 0].max() + q[:, 0].min()) / 2), np.abs(q[:, 1] - (q[:, 1].max() + q[:, 1].min()) / 2)) / half + q[:, 2]))
    mid = Rm @ np.array([(q[:, 0].max() + q[:, 0].min()) / 2, (q[:, 1].max() + q[:, 1].min()) / 2, 0])
    cam.location = t + Vector(mid) + d * dist
    cd.clip_start, cd.clip_end = 0.01, 200
    sc.camera = cam
    for e, off, sz, col in ((95, (-1.6, -1.5, 2.6), 2.0, (1, 0.96, 0.9)), (34, (2.4, -1.4, 1.0), 2.6, (0.86, 0.93, 1)), (40, (0.4, 2.4, 2.2), 1.6, (1, 1, 1))):
        ld = bpy.data.lights.new('a', 'AREA'); ld.energy, ld.size, ld.color = e * rad * rad, sz * rad, col
        o = bpy.data.objects.new('a', ld); o.location = t + Vector(off) * rad
        o.rotation_euler = (t - o.location).to_track_quat('-Z', 'Y').to_euler(); root.objects.link(o)
    sc.render.filepath = os.path.join(OUT, f'{pid}.png')
    bpy.ops.render.render(write_still=True)


def main():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    only = a[a.index('--only') + 1].split(',') if '--only' in a else None
    cat = json.load(open(f'{B}/pieces.json', encoding='utf-8'))
    mats = json.load(open(f'{B}/mats_pieces.json', encoding='utf-8'))
    for d in {p['set'] for p in cat['pieces'].values() if p.get('set')}:
        mats.update({f'{d}:{k}': v for k, v in json.load(open(f'{B}/mats_{d}.json', encoding='utf-8')).items()})
    part = [int(v) for v in a[a.index('--part') + 1].split('/')] if '--part' in a else None
    os.makedirs(OUT, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module='cycles')
    S.cycles(64)
    sc = bpy.context.scene
    sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
    sc.world.light_settings.distance = 0.55
    sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = 384
    sc.render.image_settings.file_format, sc.render.image_settings.color_mode = 'PNG', 'RGBA'
    sc.view_settings.view_transform = 'AgX'
    try:
        sc.view_settings.look = 'AgX - Medium High Contrast'
    except TypeError:
        pass
    sc.view_settings.exposure = 0.55
    for pid, p in cat['pieces'].items():
        if only and pid not in only:
            continue
        if '--missing' in a and os.path.exists(os.path.join(OUT, f'{pid}.json')):
            continue
        if part and zlib.crc32(pid.encode()) % part[1] != part[0]:
            continue
        # patterns are laid out in metres, so any finish fits; pictures fill their panel once
        metres = lambda m: 1.0 if m.startswith('$') or mats.get(m, {}).get('ts') or not mats.get(m, {}).get('map') else None
        own = lambda m: (lambda s: f'{s[1]}/{s[2]}')(p['slots'][m]) if m.startswith('$') else m
        chunks, vox, bar = {}, [], []
        for idx, it in enumerate(p['items']):
            R, t = np.array(G.quat(it['q'])), np.array(it['p'], float)
            allv = []
            for m, q in parts_of(it, metres(it['m']), idx):
                c = chunks.setdefault(m, dict(v=[], n=[], uv=[], f=[], k=0))
                v = q['v'] @ R.T + t
                c['v'].append(v); c['n'].append(q['n'] @ R.T); c['uv'].append(q['uv']); c['f'].append(q['f'] + c['k']); c['k'] += len(v)
                allv.append(v)
            if allv:
                b = blocks(it, np.concatenate(allv))
                if b:
                    vox.append(b)
        for c in chunks.values():
            for k in ('v', 'n', 'uv', 'f'):
                c[k] = np.concatenate(c[k])
        # plants bring their own colours
        for m in list(chunks):
            if m.startswith('a_') and m not in mats:
                mats[m] = {}
        keys = sorted(chunks)
        solid = [m for m in keys if plain(m) not in ('glassClear', 'mintTea', 'glassTeal', 'glassAmber')]
        vs, off = np.concatenate([chunks[m]['v'] for m in solid]), np.cumsum([0] + [len(chunks[m]['v']) for m in solid])
        ao = shade(pid, vs, np.concatenate([chunks[m]['f'] + off[i] for i, m in enumerate(solid)]), p['at'])
        lo, hi = np.min([chunks[m]['v'].min(0) for m in keys], 0), np.max([chunks[m]['v'].max(0) for m in keys], 0)
        if '--no-pictures' not in a:
            S.cycles(72)
            show = {}
            for m in keys:  # patterns are stored in metres: give them the size of their finish
                c, ts = chunks[m], mats.get(own(m), {}).get('ts')
                uv = c['uv'] / ts if ts else c['uv'] if not m.startswith('$') else (c['uv'] - c['uv'].min(0)) / np.maximum(np.ptp(c['uv'], axis=0), 1e-6)
                show[m] = dict(c, uv=uv)
            picture(pid, p, {own(m): show[m] for m in keys} if len({own(m) for m in keys}) == len(keys) else merged(show, own), mats, lo, hi)
            S.cycles(64)
        scale = float((hi - lo).max()) or 1
        blob, table = bytearray(), []
        for m in keys:
            c = chunks[m]
            n = len(c['v'])
            pos = np.zeros((n, 4), np.uint16); pos[:, :3] = np.round((c['v'] - lo) / scale * 65535)
            nr = np.zeros((n, 4), np.int8); nr[:, :3] = np.round(np.clip(np.nan_to_num(c['n']), -1, 1) * 127)
            i = solid.index(m) if m in solid else -1
            nr[:, 3] = np.round((ao[off[i]:off[i + 1]] if i >= 0 else np.ones(n)) * 127)
            u0, us = c['uv'].min(0), np.maximum(np.ptp(c['uv'], axis=0), 1e-6)
            uv = np.ascontiguousarray(np.round((c['uv'] - u0) / us * 65535).astype(np.uint16))
            row = np.ascontiguousarray(np.concatenate([pos.view(np.uint8).reshape(n, 8), nr.view(np.uint8).reshape(n, 4), uv.view(np.uint8).reshape(n, 4)], 1))
            _, first, inv = np.unique(row.view(np.dtype((np.void, 16))).ravel(), return_index=True, return_inverse=True)
            tri = inv.ravel()[c['f']].astype(np.uint32)
            tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
            e = dict(m=m, nv=len(first), ni=int(tri.size), uvo=[round(float(x), 5) for x in u0], uvs=[round(float(x), 5) for x in us], i=len(blob))
            blob += tri.tobytes()
            e['v'] = len(blob)
            e['area'] = round(float(np.linalg.norm(np.cross(c['v'][c['f'][:, 1]] - c['v'][c['f'][:, 0]], c['v'][c['f'][:, 2]] - c['v'][c['f'][:, 0]]), axis=1).sum() / 2), 4)
            blob += row[first].tobytes()
            table.append(e)
        vox.sort(key=lambda b: -b['_v'])
        keep = [b for i, b in enumerate(vox) if i < 36 and b['_v'] > 2e-4]
        for b in keep:
            b.pop('_v')
        info = dict(id=pid, lo=[round(float(x), 4) for x in lo], hi=[round(float(x), 4) for x in hi], scale=round(scale, 5), chunks=table, boxes=keep, lamps=lamps_of(p), col=[c[:5] for c in p['colliders']])
        open(os.path.join(OUT, f'{pid}.raw'), 'wb').write(bytes(blob))
        json.dump(info, open(os.path.join(OUT, f'{pid}.json'), 'w'))
        print('>>', pid, 'triangles', sum(c['ni'] for c in table) // 3, 'size', [round(float(x), 2) for x in hi - lo], 'lamps', len(info['lamps']), flush=True)


def merged(chunks, own):
    """Two parts may share a finish: put them together for the picture."""
    out = {}
    for m, c in chunks.items():
        o = out.setdefault(own(m), dict(v=[], n=[], uv=[], f=[], k=0))
        o['v'].append(c['v']); o['n'].append(c['n']); o['uv'].append(c['uv']); o['f'].append(c['f'] + o['k']); o['k'] += len(c['v'])
    return {m: {k: np.concatenate(o[k]) for k in ('v', 'n', 'uv', 'f')} for m, o in out.items()}


if __name__ == '__main__':
    main()
