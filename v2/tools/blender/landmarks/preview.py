"""Cycles pictures and .blend files of what finish() returned."""
import math, os, sys, io, tempfile
import numpy as np, bpy
from mathutils import Vector
B = lambda p: np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)       # game axes to Blender's

def build(kit, keep, tex):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; tmp = tempfile.mkdtemp()
    for name, d in keep.items():
        if name == 'lamp' or name.startswith('_'): continue
        P = d['P']; key = np.round(P, 3); _, ix, iv = np.unique(key, axis=0, return_index=True, return_inverse=True); iv = iv.ravel()
        if name == 'strut': ix = iv = np.arange(len(P))           # members share no corners, or their colours would mix
        t = iv.reshape(-1, 3); ok = (t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2]); t = t[ok]; cor = np.repeat(ok, 3)
        me = bpy.data.meshes.new(name); me.vertices.add(len(ix)); me.vertices.foreach_set('co', B(P[ix]).astype(np.float32).ravel()); me.loops.add(len(t) * 3); me.loops.foreach_set('vertex_index', t.ravel().astype(np.int32)); me.polygons.add(len(t)); me.polygons.foreach_set('loop_start', np.arange(len(t), dtype=np.int32) * 3); me.update(calc_edges=True); me.validate()
        full = len(me.loops) == cor.sum(); a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); C = np.ones((len(me.loops), 4), np.float32)
        if full: C[:, :3] = d['C'][cor]; a.data.foreach_set('color', C.ravel())
        else: a.data.foreach_set('color', np.tile(np.append(d['C'].mean(0), 1), len(me.loops)).astype(np.float32))
        if 'U' in d and full: u = me.uv_layers.new(name='UV'); u.data.foreach_set('uv', (d['U'] / np.broadcast_to(np.asarray(kit.mats[name]['tile'], float), 2))[cor].astype(np.float32).ravel())
        if 'N' in d and full: me.normals_split_custom_set(B(d['N'])[cor].astype(np.float32).tolist())
        m = kit.mats[name]; bm = bpy.data.materials.new(name); bm.use_nodes = True; nt = bm.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Metallic'].default_value = m.get('metal', 0); b.inputs['Roughness'].default_value = m.get('rough', .8); vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'; col = vc.outputs[0]
        def img(slot, data):
            p = f'{tmp}/{m["tex"]}-{slot}.webp'; open(p, 'wb').write(tex[m['tex']][slot]); im = bpy.data.images.load(p, check_existing=True); im.pack(); im.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; n = nt.nodes.new('ShaderNodeTexImage'); n.image = im; return n.outputs[0]
        if m.get('tex'):
            T = tex[m['tex']]
            if 'color' in T: x = nt.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; nt.links.new(col, x.inputs[6]); nt.links.new(img('color', 0), x.inputs[7]); col = x.outputs[2]
            if 'orm' in T: sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(img('orm', 1), sp.inputs[0]); nt.links.new(sp.outputs[1], b.inputs['Roughness']); nt.links.new(sp.outputs[2], b.inputs['Metallic'])
            if 'normal' in T: nm = nt.nodes.new('ShaderNodeNormalMap'); nm.inputs[0].default_value = m.get('bump', 1); nt.links.new(img('normal', 1), nm.inputs[1]); nt.links.new(nm.outputs[0], b.inputs['Normal'])
        o = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'); x, ge, tr = [nt.nodes.new('ShaderNode' + t) for t in ('MixShader', 'NewGeometry', 'BsdfTransparent')]; nt.links.new(ge.outputs['Backfacing'], x.inputs[0]); nt.links.new(b.outputs[0], x.inputs[1]); nt.links.new(tr.outputs[0], x.inputs[2]); nt.links.new(x.outputs[0], o.inputs[0])       # the game draws front faces only, so must these pictures
        nt.links.new(col, b.inputs['Base Color']); me.materials.append(bm); s.collection.objects.link(bpy.data.objects.new(name, me))
    return s

def ground(kit, cx, cz, R=600, n=90):
    g = np.linspace(-R, R, n); H = np.array([[kit.site.h(cx + a, cz + b) for b in g] for a in g]); X, Z = np.meshgrid(cx + g, cz + g, indexing='ij'); V = B(np.stack([X, H, Z], -1)).reshape(-1, 3); i, j = np.meshgrid(np.arange(n - 1), np.arange(n - 1), indexing='ij'); q = lambda a, b: (a * n + b).ravel(); F = np.stack([q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)], 1)
    for nm, vv, ff, c, r in (('_land', V, F, (.13, .13, .10, 1), .9), *(() if '_sea' in bpy.data.objects else (('_sea', B(np.array([[cx - 9000, 0, cz - 9000], [cx + 9000, 0, cz - 9000], [cx + 9000, 0, cz + 9000], [cx - 9000, 0, cz + 9000]], float)), np.array([[0, 1, 2, 3]]), (.01, .03, .045, 1), .12),))):
        me = bpy.data.meshes.new(nm); me.from_pydata(vv.tolist(), [], ff.tolist()); m = bpy.data.materials.new(nm); m.use_nodes = True; b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = c; b.inputs['Roughness'].default_value = r; me.materials.append(m); bpy.context.scene.collection.objects.link(bpy.data.objects.new(nm, me))

def shoot(path, eye, look, fov=40, size=(880, 495), samples=12, sun=(35, 120), strength=1.):
    """eye, look in game metres; sun = elevation, compass bearing."""
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.max_bounces = 4; s.render.resolution_x, s.render.resolution_y = size; s.view_settings.view_transform = 'AgX'
    if not s.world:
        w = s.world = bpy.data.worlds.new('w'); w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.32, .48, .75, 1); bg.inputs[1].default_value = .9; l = bpy.data.lights.new('sun', 'SUN'); l.energy = 4.2 * strength; l.angle = .01; l.color = (1, .93, .82); o = bpy.data.objects.new('sun', l); s.collection.objects.link(o); c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(c); s.camera = c; c.data.clip_end = 30000
    e, a = math.radians(sun[0]), math.radians(sun[1]); d = Vector(B(np.array([math.cos(e) * math.sin(a), math.sin(e), -math.cos(e) * math.cos(a)])).tolist()); bpy.data.objects['sun'].rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    c = s.camera; c.data.angle = math.radians(fov); c.location = B(np.asarray(eye, float)).tolist(); c.rotation_euler = Vector((B(np.asarray(look, float)) - B(np.asarray(eye, float))).tolist()).to_track_quat('-Z', 'Y').to_euler(); s.render.filepath = path; s.render.image_settings.file_format = 'JPEG'; sys.stdout.flush(); o = os.dup(1); n = os.open(os.devnull, os.O_WRONLY); os.dup2(n, 1)
    try: bpy.ops.render.render(write_still=True)
    finally: os.dup2(o, 1); os.close(n); os.close(o)

def save(path): bpy.context.preferences.filepaths.save_version = 0; bpy.ops.wm.save_as_mainfile(filepath=path, compress=True)
