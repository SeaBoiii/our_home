"""Renders a design's photographs, its furnished plan and its cutaway model."""
import copy
import json
import math
import os

import bpy
import numpy as np
from mathutils import Matrix, Vector

CUT = 1.32  # the model and plan are sliced at this height


def sliced(spec):
    """Everything above the cut goes; tall joinery and walls get solid tops."""
    s = copy.deepcopy(spec)
    out = []
    for it in s['items']:
        if it.get('L') or it['m'] == 'exterior' or it['m'] == 'ext_unit':
            continue
        y, k = it['p'][1], it['k']
        if 1.7 < it['p'][0] < 4.4 and it['p'][2] > 6.67:  # the air-con ledge hangs off the facade
            continue
        if k in ('asset', 'cat'):
            if y < CUT - 0.1:
                out.append(it)
            continue
        if k in ('box', 'cyl') and abs(it['q'][0]) + abs(it['q'][2]) < 0.35:
            h = it['s'][1] if k == 'box' else it['h']
            lo, hi = y - h / 2, y + h / 2
            if lo > CUT - 0.02:
                continue
            if hi > CUT:
                it['p'][1] = (lo + CUT) / 2
                if k == 'box':
                    it['s'][1] = CUT - lo
                else:
                    it['h'] = CUT - lo
                    it.pop('open', None)
                if lo < -0.2:
                    it['poche'] = True
            out.append(it)
            continue
        if k == 'curtain':
            it['s'][1] = CUT - y
            out.append(it)
            continue
        if it.get('legs'):  # an arch: only its legs are below the cut
            for g in it['legs']:
                lo, hi = g['p'][1] - g['s'][1] / 2, min(CUT, g['p'][1] + g['s'][1] / 2)
                if hi - lo > 0.02 and min(g['s'][0], g['s'][2]) > 0.004:
                    out.append(dict(k='box', m=it['m'], q=g['q'], p=[g['p'][0], (lo + hi) / 2, g['p'][2]], s=[g['s'][0], hi - lo, g['s'][2]]))
            continue
        if y > CUT - 0.05:
            continue
        if k == 'lathe' and abs(it['q'][0]) + abs(it['q'][2]) < 0.1 and y + max(t for _, t in it['pts']) > CUT:  # turned pieces are sawn off too
            low = [q for q in it['pts'] if y + q[1] <= CUT]
            if len(low) < 2:
                continue
            it['pts'] = low + [[0, low[-1][1]]]
        out.append(it)
    # wall tops, drawn dark like a section cut
    for w in s['plan']['walls']:
        if w['t'] == 'full' or (w['t'] == 'win' and w['sill'] > CUT):
            a, b, c, d = w['r']
            x0, z0, x1, z1 = (a - 345) * .0112, (b - 380) * .0112, (c - 345) * .0112, (d - 380) * .0112
            out.append(dict(k='box', p=[(x0 + x1) / 2, CUT + 0.004, (z0 + z1) / 2], q=[0, 0, 0, 1], s=[x1 - x0, 0.008, z1 - z0], m='poche'))
    s['items'] = out
    return s


def expose(S, target, percentile=None):
    """Meters the scene from a tiny linear render and sets the exposure."""
    sc = bpy.context.scene
    keep = sc.render.resolution_percentage, sc.cycles.samples, sc.render.image_settings.file_format, sc.view_settings.exposure
    sc.render.resolution_percentage, sc.cycles.samples = 14, 24
    sc.render.image_settings.file_format = 'OPEN_EXR'
    path = os.path.join(bpy.app.tempdir, 'meter.exr')
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(path)
    a = np.empty(im.size[0] * im.size[1] * 4, np.float32)
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    a = a.reshape(-1, 4)
    y = a[:, :3] @ [0.2126, 0.7152, 0.0722]
    y = y[a[:, 3] > 0.5]
    # ignore the brightest tenth (windows, lamps) when judging the room
    y = np.sort(y)[: int(len(y) * 0.9)]
    ev = math.log2(target / max(1e-4, float(np.exp(np.mean(np.log(y + 1e-4))))))
    sc.render.resolution_percentage, sc.cycles.samples = keep[0], keep[1]
    sc.render.image_settings.file_format = keep[2]
    return ev


def camera(S, shot):
    cd = bpy.data.cameras.new('cam')
    ob = bpy.data.objects.new('cam', cd)
    bpy.context.scene.collection.objects.link(ob)
    x, z = S.WM(*shot['from'])
    tx, tz = S.WM(*shot['to'])
    p = np.array([x, shot.get('h', 1.3), z])
    d = np.array([tx - x, 0, tz - z])
    ob.location = S.UP @ p
    # level camera: verticals stay vertical, framing is done with lens shift
    ob.rotation_euler = Vector(S.UP @ d).to_track_quat('-Z', 'Y').to_euler()
    cd.lens, cd.sensor_width = shot.get('lens', 22), 36
    cd.shift_y = shot.get('sh', -0.03)
    cd.clip_start = shot.get('clip', 0.05)
    cd.clip_end = 200
    return ob


def run(S, did, spec, mats, meta, only, night, scale, samples, save):
    shots = json.load(open(f'{S.B}/shots.json', encoding='utf-8'))[did]
    out = os.path.join(S.B, 'stills')
    os.makedirs(out, exist_ok=True)
    sc = bpy.context.scene
    want = only.split(',') if only else [s['id'] for s in shots] + ['model', 'plan']
    sfx = '_night' if night else ''
    vs = sc.view_settings
    vs.view_transform = 'AgX'
    try:
        vs.look = 'AgX - Medium High Contrast'
    except TypeError:
        S.log('look unavailable')
    vs.use_white_balance = True
    vs.white_balance_temperature = meta.get('wbNight', 4900) if night else meta.get('wb', 5900)
    root = sc.collection

    def load(sp, m):
        for coll in (bpy.data.objects, bpy.data.lights, bpy.data.meshes, bpy.data.materials):
            for x in list(coll):
                coll.remove(x)
        ch, _ = S.build(sp, m, True)
        for k in sorted(ch):
            c = ch[k]
            S.mesh_object(k[0], c.v, c.f, c.n, c.uv, S.material(k[0], m.get(k[0], {}), night), root)

    rooms = [s for s in shots if s['id'] in want]
    S.cycles(samples)
    if rooms or save:
        load(spec, mats)
        S.lights(spec, meta, night, root)
        view = S.backdrop(night, root)
        S.log(did, 'built')
        if save:
            for s in shots:
                camera(S, s).name = s['name']
            sc.camera = bpy.data.objects[shots[0]['name']]
            bpy.ops.file.pack_all()
            os.makedirs(os.path.join(S.ROOT, 'blender'), exist_ok=True)
            bpy.ops.wm.save_as_mainfile(filepath=os.path.join(S.ROOT, 'blender', f'{did}.blend'), compress=True)
        for s in rooms:
            wide = s.get('size', [1920, 1280])
            sc.render.resolution_x, sc.render.resolution_y = (int(v * scale) for v in wide)
            sc.camera = camera(S, s)
            view.inputs[1].default_value = 0.0
            vs.exposure = 0
            ev = expose(S, s.get('night_key', 0.125) if night else s.get('key', 0.25))
            vs.exposure = ev
            view.inputs[1].default_value = (0.95 if not night else 0.5) / 2 ** ev
            sc.render.image_settings.file_format = 'PNG'
            sc.render.filepath = os.path.join(out, f'{did}_{s["id"]}{sfx}.png')
            bpy.ops.render.render(write_still=True)
            S.log('still', s['id'], sfx, 'ev', round(ev, 2))
    if 'model' in want or 'plan' in want:
        cut = sliced(spec)
        m = dict(mats, poche={'c': '#0c2027', 'r': 0.9})
        load(cut, m)
        S.lights(cut, meta, night, root)
        for o in list(bpy.data.objects):
            if o.type == 'LIGHT' and (o.name.startswith('sky') or o.name == 'Sun'):
                bpy.data.objects.remove(o)
            elif o.type == 'LIGHT':
                o.data.energy *= 1.0 if night else 0.3
        sun = bpy.data.lights.new('key', 'SUN')
        sun.energy, sun.angle, sun.color = (3.4, 0.12, (1, 0.96, 0.9)) if not night else (0.035, 0.3, (0.66, 0.8, 1))
        so = bpy.data.objects.new('key', sun)
        so.rotation_euler = Vector((0.55, -0.42, -1)).to_track_quat('-Z', 'Y').to_euler()
        root.objects.link(so)
        bg = sc.world.node_tree.nodes['Background']
        bg.inputs[0].default_value = (0.93, 0.96, 1, 1) if not night else (0.2, 0.29, 0.42, 1)
        bg.inputs[1].default_value = 0.9 if not night else 0.05
        vs.white_balance_temperature = 5900  # keeps the lamps golden against the blue
        bpy.ops.mesh.primitive_plane_add(size=60, location=(7, -4.6, -0.36))
        bpy.context.active_object.is_shadow_catcher = True
        sc.render.film_transparent = True
        sc.render.image_settings.file_format = 'PNG'
        sc.render.image_settings.color_mode = 'RGBA'
        if 'model' in want:
            cd = bpy.data.cameras.new('model')
            cd.lens, cd.sensor_width = 60, 36
            co = bpy.data.objects.new('model', cd)
            tgt = Vector((6.62, -4.72, 0.1))
            d = Vector((-0.42, -0.86, 1.02)).normalized()
            co.location = tgt + d * 30.5
            co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
            root.objects.link(co)
            sc.camera = co
            sc.render.resolution_x, sc.render.resolution_y = int(2200 * scale), int(1540 * scale)
            vs.exposure = 0.0
            vs.exposure = expose(S, (0.30 if not night else 0.031) * (meta.get('dimNight', 1) if night else meta.get('dim', 1)))
            sc.render.image_settings.file_format = 'PNG'
            sc.render.filepath = os.path.join(out, f'{did}_model{sfx}.png')
            bpy.ops.render.render(write_still=True)
            S.log('model', round(vs.exposure, 2))
        if 'plan' in want:
            cd = bpy.data.cameras.new('plan')
            cd.type, cd.ortho_scale = 'ORTHO', 14.3
            co = bpy.data.objects.new('plan', cd)
            co.location = (6.85, -4.62, 12)
            root.objects.link(co)
            sc.camera = co
            so.rotation_euler = Vector((0.4, -0.45, -1.3)).to_track_quat('-Z', 'Y').to_euler()
            sc.render.resolution_x, sc.render.resolution_y = int(2000 * scale), int(1380 * scale)
            vs.exposure = 0.0
            vs.exposure = expose(S, (0.34 if not night else 0.052) * (meta.get('dimNight', 1) if night else meta.get('dim', 1)))
            sc.render.filepath = os.path.join(out, f'{did}_plan{sfx}.png')
            sc.render.image_settings.file_format = 'PNG'
            bpy.ops.render.render(write_still=True)
            S.log('plan')
