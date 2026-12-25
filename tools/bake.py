"""Bakes a design's day and night light for the walkthrough.

Large flat surfaces get a lightmap; everything small, soft or curved gets its
light per vertex. Both are baked onto white stand-ins lying 1.5 mm off the real
surfaces, so the result is pure light, independent of each material, and the
real scene still provides every bounce.
"""
import json
import math
import os

import bpy
import numpy as np

M_ENC = 6.0  # brightest baked value; stored as (light / M_ENC) ** 0.5


def target_object(S, name, v, n, f, uv, img):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.remove(nt.nodes['Principled BSDF'])
    d = nt.nodes.new('ShaderNodeBsdfDiffuse')
    d.inputs[0].default_value = (1, 1, 1, 1)
    nt.links.new(d.outputs[0], nt.nodes['Material Output'].inputs[0])
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = img
    nt.nodes.active = t
    ob = S.mesh_object(name, v, f, n, uv, m, bpy.context.scene.collection)
    for k in ('camera', 'diffuse', 'glossy', 'transmission', 'volume_scatter', 'shadow'):
        setattr(ob, 'visible_' + k, False)
    return ob


def bake(ob, samples, margin):
    sc = bpy.context.scene
    sc.cycles.samples = samples
    sc.cycles.use_adaptive_sampling = False
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=margin, margin_type='EXTEND', use_clear=True)


def pixels(img):
    a = np.empty(img.size[0] * img.size[1] * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(img.size[1], img.size[0], 4)[..., :3]


def denoise(img, size):
    """Runs Intel's denoiser over the lightmap through the compositor."""
    main = bpy.context.window.scene if bpy.context.window else bpy.context.scene
    sc = bpy.data.scenes.new('dn')
    ng = bpy.data.node_groups.new('dn', 'CompositorNodeTree')
    ng.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    i, d, o = ng.nodes.new('CompositorNodeImage'), ng.nodes.new('CompositorNodeDenoise'), ng.nodes.new('NodeGroupOutput')
    i.image = img
    ng.links.new(i.outputs[0], d.inputs[0])
    ng.links.new(d.outputs[0], o.inputs[0])
    sc.compositing_node_group = ng
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.camera = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
    sc.collection.objects.link(sc.camera)
    sc.render.resolution_x = sc.render.resolution_y = size
    sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = 'Raw'
    sc.render.image_settings.file_format = 'OPEN_EXR'
    sc.render.image_settings.color_depth = '32'
    path = os.path.join(bpy.app.tempdir, 'dn.exr')
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True, scene=sc.name)
    r = bpy.data.images.load(path)
    r.colorspace_settings.name = 'Non-Color'
    out = pixels(r)
    bpy.data.images.remove(r)
    bpy.data.scenes.remove(sc)
    return out


def run(S, did, spec, mats, meta, size, q=1.0):
    chunks, rects = S.build(spec, mats, False)
    keys = sorted(chunks)
    S.log(did, len(keys), 'chunks', sum(len(chunks[k].f) for k in keys), 'triangles', sum(len(chunks[k].v) for k in keys), 'vertices')
    pk = S.pack(rects, size)
    for k in keys:
        c = chunks[k]
        if k[3] == 'A':
            c.uv1 = S.atlas_uv(c, pk, rects, size)
    A, V = [k for k in keys if k[3] == 'A'], [k for k in keys if k[3] == 'V']
    cat = lambda ks, a: np.concatenate([getattr(chunks[k], a) for k in ks])
    off = np.cumsum([0] + [len(chunks[k].v) for k in A])
    af = np.concatenate([chunks[k].f + off[i] for i, k in enumerate(A)])
    av, an, au = cat(A, 'v'), cat(A, 'n'), cat(A, 'uv1')
    # one tiny quad per vertex, nudged off the surface and in from the edge
    vv, vn = cat(V, 'v'), cat(V, 'n')
    # heavy curtains fold over themselves: measure them from the room side, not the window's
    heavy = np.concatenate([np.full(len(chunks[k].v), k[0] in ('drape', 'blackout')) for k in V])
    vn[heavy, 2] = np.abs(vn[heavy, 2]) + 0.4
    vn[heavy] /= np.linalg.norm(vn[heavy], axis=1, keepdims=True)
    cen, cnt, o = np.zeros_like(vv), np.zeros(len(vv)), 0
    for k in V:
        c = chunks[k]
        m = c.v[c.f].mean(1)
        for i in range(3):
            np.add.at(cen, c.f[:, i] + o, m)
            np.add.at(cnt, c.f[:, i] + o, 1)
        o += len(c.v)
    cen /= np.maximum(cnt, 1)[:, None]
    d = cen - vv
    # sheer curtains and paper shades also glow with the light behind them
    thru = np.concatenate([np.full(len(chunks[k].v), 0.4 if k[0] in ('shade', 'paperLantern') else 0.55 if mats.get(k[0], {}).get('o', 1) < 1 and mats[k[0]].get('ds') else 0.0) for k in V])
    back, nv = np.where(thru > 0)[0], len(vv)
    vv, vn, d = np.concatenate([vv, vv[back]]), np.concatenate([vn, -vn[back]]), np.concatenate([d, d[back]])
    ln = np.linalg.norm(d, axis=1, keepdims=True)
    q0 = vv + vn * 0.002 + d / np.maximum(ln, 1e-9) * np.minimum(ln * 0.3, 0.006)
    t1 = np.cross(vn, np.where(np.abs(vn[:, 1:2]) < 0.9, [[0., 1, 0]], [[1., 0, 0]]))
    t1 /= np.maximum(np.linalg.norm(t1, axis=1, keepdims=True), 1e-9)
    t2 = np.cross(vn, t1)
    e = 2e-4
    qv = np.stack([q0 - t1 * e - t2 * e, q0 + t1 * e - t2 * e, q0 + t1 * e + t2 * e, q0 - t1 * e + t2 * e], 1).reshape(-1, 3)
    vs = 2 ** math.ceil(math.log2(math.sqrt(len(vv))))
    ix, iy = np.arange(len(vv)) % vs, np.arange(len(vv)) // vs
    qu = np.stack([np.stack([ix + a, iy + b], 1) for a, b in ((0, 0), (1, 0), (1, 1), (0, 1))], 1).reshape(-1, 2) / vs
    b4 = np.arange(len(vv))[:, None] * 4
    qf = np.concatenate([b4 + [0, 1, 2], b4 + [0, 2, 3]])
    S.cycles(64)
    light = {}
    for night in (False, True):
        for coll in (bpy.data.objects, bpy.data.lights, bpy.data.meshes, bpy.data.materials, bpy.data.worlds):
            for x in list(coll):
                coll.remove(x)
        root = bpy.context.scene.collection
        for k in keys:
            c = chunks[k]
            S.mesh_object(k[0], c.v, c.f, c.n, c.uv, S.material(k[0], mats.get(k[0], {}), night), root)
        S.lights(spec, meta, night, root)
        ia = bpy.data.images.new('lmA', size, size, alpha=False, float_buffer=True)
        iv = bpy.data.images.new('lmV', vs, vs, alpha=False, float_buffer=True)
        for i in (ia, iv):
            i.colorspace_settings.name = 'Non-Color'
        oa = target_object(S, 'TA', av + an * 0.0015, an, af, au, ia)
        ov = target_object(S, 'TV', qv, np.repeat(vn, 4, 0), qf, qu, iv)
        bake(oa, max(8, int(384 * q)), 6)
        S.log('lightmap', 'night' if night else 'day')
        bake(ov, max(16, int(768 * q)), 0)
        S.log('vertices', 'night' if night else 'day')
        t = 'night' if night else 'day'
        pv = pixels(iv).reshape(-1, 3)[:len(vv)].copy()
        w = thru[back][:, None]
        pv[back] = pv[back] * (1 - w) + pv[nv:] * w
        light[t] = (denoise(ia, size), pv[:nv])
        bpy.data.images.remove(ia); bpy.data.images.remove(iv)
        S.log('denoised', t)
    out = os.path.join(S.B, 'bake')
    os.makedirs(out, exist_ok=True)
    arr, table, o = {}, [], 0
    enc = lambda x: np.clip(x, 0, M_ENC).astype(np.float16)
    for i, k in enumerate(keys):
        c = chunks[k]
        table.append(dict(m=k[0], L=k[1], g=k[2], cls=k[3]))
        arr[f'{i}_v'], arr[f'{i}_n'], arr[f'{i}_uv'], arr[f'{i}_f'] = c.v.astype(np.float32), c.n.astype(np.float32), c.uv.astype(np.float32), c.f.astype(np.uint32)
        if k[3] == 'A':
            arr[f'{i}_uv1'] = c.uv1.astype(np.float32)
    for k in V:
        i = keys.index(k)
        n = len(chunks[k].v)
        for t in ('day', 'night'):
            arr[f'{i}_{t}'] = enc(light[t][1][o:o + n])
        o += n
    for t in ('day', 'night'):
        arr[f'lm_{t}'] = enc(light[t][0][::-1])  # top row first, as pictures are stored
    np.savez(os.path.join(out, f'{did}.npz'), **arr)
    json.dump(dict(chunks=table, M=M_ENC, size=size), open(os.path.join(out, f'{did}.json'), 'w'))
    S.log('saved')
