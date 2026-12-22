from sb3d_geo import *
from sb3d_parts import *
def build():
    M = Model('sb3d')
    M.add('top', skin_top(), mir=True, proj='top'); M.add('plate', skin_bottom_plate(), mir=True, proj='bot'); M.add('fore', fore_low(), mir=True, proj='fore'); o, d = nacelle(); M.add('trunk', o, mir=True, proj='trunk'); M.add('duct', d, mir=True, dens=.5); M.add('fan', fan_face(), mir=True, dens=.6)
    for n, m, t in wing(): M.add(n, m, mir=True, proj='wing', tag=t)
    ha = lambda x: np.array([x, float(Y(hinge(x) + .055)), float(zw(x))]); hx = ha(5.9) - ha(2.3); M.node('flap', ha(3.4), mir=True, axis=hx); M.node('aileron', ha(5.2), mir=True, axis=hx); M.node('elevon', (1.9, Y(17.4), .1), mir=True, axis=(1, 0, 0)); hr = lambda h: FO * [1, 0, 1] + FD * h + np.array([0, float(Y(f_h(h) + .05)), 0]); M.node('rudder', hr(1.2), mir=True, axis=hr(2.) - hr(.4)); M.node('vane', (XN, Y(17.2), ZE), mir=True, axis=(1, 0, 0))
    M.add('flap', control(2.30, 4.55), node='flap', mir=True, proj='wing'); M.add('aileron', control(4.55, 6.12), node='aileron', mir=True, proj='wing'); M.add('fin', fin(), mir=True, proj='fin'); M.add('rudder', rudder(), node='rudder', mir=True, proj='fin'); M.add('stab', stab(), node='elevon', mir=True, proj='stab'); M.add('boom', boom(), mir=True, proj='top'); S = np.r_[15.2, 15.25, 15.44, 15.6, 16]; xe = np.where(S < 15.3, XR, 1.80); M.add('close', grid(np.stack([P3(xe, S, upper(xe, S)), P3(xe, S, lower(xe, S))], 1)), mir=True, proj='top'); M.add('beaver', beaver(), mir=True, proj='top')
    M.add('nozzle', move(nozzle(), (XN, Y(17.2), ZE)), node='vane', mir=True); M.node('burner', (XN, Y(17.2), ZE), mir=True); M.add('pipe', move(tailpipe(), (XN, Y(17.2), ZE)), node='burner', mir=True, dens=.5)
    M.add('canopy', canopy(), mat='glass', mir=True); M.add('sill', sill_frame(), mir=True); M.add('bow', frame_strip(4.42, .05), mir=True); M.add('bow2', frame_strip(6.45, .07), mir=True)
    interior(M); bays(M); fittings(M); decals(M); return M
def interior(M):
    h = np.array([0, float(Y(5.25)), .955]); R = rotm(math.radians(-6), 0, 0)
    for k, m in pilot().items(): M.add('p_' + k, move(m, h), tag='p_' + k, smooth=80, dens=1.3 if k in ('helmet', 'visor', 'mask') else .8)
    M.add('seat', move(seat(), h), tag='seat', dens=.7); M.add('straps', move(straps(), h), tag='straps'); M.add('dash', dash(), mir=True, tag='dash', dens=.8); M.add('deck', seat_deck(), mir=True, tag='dash', dens=.7)
    M.add('hud', bevelled(box((0, float(Y(4.44)), .775), (.15, .16, .09)), .02), tag='dash'); q = [(-.10, 0), (.10, 0), (.085, .17), (-.085, .17)]; g = prism(q, -.003, .003, 'xz'); M.add('hudglass', move(g, (0, float(Y(4.40)), .80), rotm(math.radians(28), 0, 0)), mat='glass', tag='hudglass')
def bays(M):
    top, trunk_, fore = [next(p for p in M.parts if p.name == n) for n in ('top', 'trunk', 'fore')]
    def zig(a, b, n, amp): return sawline(a, b, n, amp)[:-1]
    M.node('airbrake', (0, float(Y(9.02)), float(upper(0., 9.0)) - .01), axis=(-1, 0, 0), max=50); P = pol([(-.05, 9.0), (.40, 9.0), (.40, 10.55), (.20, 10.75), (-.05, 10.55)]); door_pair(M, 'airbrake', M.cut(top, P, 1, .16, tag='brakebay', zlim=(.3, 2)), 'airbrake', 1, .03); M.add('brakerod', rod((.0, float(Y(9.95)), .74), (0, float(Y(9.65)), .86), .03, 8), tag='gearleg')
    M.node('bay', (.93, 0, -.93), mir=True, axis=(0, -1, 0), max=92); P = pol(zig((.05, 10.55), (.93, 10.55), 2, .16) + zig((.93, 13.55), (.05, 13.55), 2, .16)); P = [p for p in P]; door_pair(M, 'bay', M.cut(trunk_, P, -1, .40, tag='baybox', zlim=(-2, -.5)), 'bay', -1, .025)
    M.node('door_m', (1.645, 0, -.80), mir=True, axis=(0, -1, 0), max=88); P = pol(zig((1.05, 11.35), (1.63, 11.35), 1, .14) + zig((1.63, 13.45), (1.05, 13.45), 1, .14)); door_pair(M, 'door_m', M.cut(trunk_, P, -1, .5, tag='baybox', zlim=(-2, -.35)), 'door_m', -1, .025)
    M.node('door_n', (.25, 0, -.80), mir=True, axis=(0, -1, 0), max=92); P = pol([(-.05, 4.15), (.13, 4.0), (.25, 4.15), (.25, 5.85), (.13, 6.0), (-.05, 5.85)]); door_pair(M, 'door_n', M.cut(fore, P, -1, .40, tag='baybox', zlim=(-2, -.5)), 'door_n', -1, .022)
    a, leg, ty, rim, lamp = nose_gear(); M.node('gear', (0, 0, 0)); M.node('gear_n', a, parent='gear', axis=(1, 0, 0), max=93); [M.add('ng_' + n, m, node='gear_n', tag=t, dens=.7) for n, m, t in (('leg', leg, 'gearleg'), ('tyre', ty, 'tyre'), ('rim', rim, 'rim'), ('lamp', lamp, 'white'))]
    a, leg, ty, rim = main_gear(); M.node('gear_m', a, parent='gear', mir=True, axis=(-1, 0, 0), max=93); [M.add('mg_' + n, m, node='gear_m', mir=True, tag=t, dens=.7) for n, m, t in (('leg', leg, 'gearleg'), ('tyre', ty, 'tyre'), ('rim', rim, 'rim'))]
    for i, (x, z) in enumerate(((.27, -.76), (.70, -.74))): M.node(f'store_{i + 1}', (x, float(Y(12.05)), z), mir=True); M.add(f'store{i}', move(missile_mesh(2.75, .08, 10), (x, float(Y(12.05)), z)), node=f'store_{i + 1}', mir=True, tag='store', dens=.4)
def rot_preview(M, i, p):
    n = M.nodes[p.node]; ax = Vector(n['extras']['axis']); from mathutils import Matrix; R = Matrix.Rotation(math.radians(n['extras']['max']), 3, ax); pv = Vector(n['pivot']); me = M.sk[0].data; vs = {v for f in me.polygons if me.attributes['pid'].data[f.index].value == i for v in f.vertices}
    for v in vs: me.vertices[v].co = R @ (me.vertices[v].co - pv) + pv
DECAL = {'pbrMetallicRoughness': {'metallicFactor': .1, 'roughnessFactor': .6}, 'alphaMode': 'BLEND'}
GLASS = {'pbrMetallicRoughness': {'baseColorFactor': [.95, .58, .20, .42], 'metallicFactor': .45, 'roughnessFactor': .035}, 'alphaMode': 'BLEND'}
def points():
    y = lambda s: float(Y(s)); P = {'eye': ((0, 5.28, .955),), 'gun': ((1.38, y(8.0), .40),), 'gun_l': ((-1.38, y(8.0), .40),), 'light_t': ((0, y(17.8), .1),)}
    for f, k in ((1, 'r'), (-1, 'l')): P.update({f'nozzle_{k}': ((XN * f, y(18.1), ZE),), f'tip_{k}': ((6.74 * f, y(14.3), 0.),), f'light_{k}': ((6.46 * f, y(13.6), 0.),), f'flare_{k}': ((1.7 * f, y(17.6), -.08),)})
    for i, (x, z) in enumerate(((.27, -1.05), (-.27, -1.05), (.70, -1.03), (-.70, -1.03))): P[f'pylon_{i + 1}'] = ((x, y(12.05), z),)
    return P
VIEWS = [((13, 17, 8), (0, .3, .1), 45), ((-7.5, -17.5, 6), (0, -1, .3), 40), ((3.6, -12.5, 1.6), (.6, -6, .1), 45), ((2.6, 9.5, 2.2), (0, 5.2, .7), 50), ((0, 1, 26), (0, .6, 0), 42), ((9, 9, -9), (.3, -1, 0), 40), ((-14, 5, 1.2), (0, 1, 0), 40), ((1.2, 10.4, 1.9), (0, 5.2, .85), 90)]
if __name__ == '__main__':
    mode = sys.argv[1] if len(sys.argv) > 1 else 'all'
    if mode == 'clay':
        M = build(); M.finish(clay=True)
        for i, p in enumerate(M.sk[1]): rot_preview(M, i, p) if p.node in ('bay', 'door_m', 'door_n', 'airbrake') else None
        clay([M.sk], VIEWS[:4], WORK + '/sb_clay.png', res=(760, 470), spp=12); sys.exit()
    if mode in ('all', 'geo'): M = build(); M.finish(size=int(os.environ.get('TEX', 2048)), ao=int(os.environ.get('AO', 40)))
    if mode == 'geo': sys.exit()
    if mode in ('paint', 'final'): M = Model.load('sb3d')
    import sb3d_paint as S; K = S.boards(M); M.uvmats = ('decal',); T = S.paint_stealth(M, K, S.STYLE, S.details); log('painted'); M.export(T, {'glass': GLASS, 'decal': dict(DECAL, image=decal_sheet())}, points=points()); M.uvmats = (); mt = tex_material(T, 'sb3d')
    if mode == 'final' or 'blend' in sys.argv: M.save_final(mt); sys.exit()
    if 'norender' in sys.argv: sys.exit()
    ob = M.sk[0]; ob.data.materials.clear(); ob.data.materials.append(mt); g = bpy.data.materials.new('glass'); g.use_nodes = True; b = g.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.9, .62, .25, 1); b.inputs['Roughness'].default_value = .04; b.inputs['Alpha'].default_value = .4; b.inputs['Metallic'].default_value = .3; M.other['glass'][0].data.materials.clear(); M.other['glass'][0].data.materials.append(g); d = bpy.data.materials.new('decal'); d.use_nodes = True; b = d.node_tree.nodes['Principled BSDF']; n = d.node_tree.nodes.new('ShaderNodeTexImage'); f = WORK + '/decal.png'; Image.fromarray((decal_sheet() * 255).astype(np.uint8)).save(f); n.image = bpy.data.images.load(f); d.node_tree.links.new(n.outputs[0], b.inputs[0]); d.node_tree.links.new(n.outputs[1], b.inputs['Alpha']); M.other['decal'][0].data.materials.clear(); M.other['decal'][0].data.materials.append(d)
    v = os.environ.get('V', '0123'); clay([M.sk, M.other['glass'], M.other['decal']], [VIEWS[int(c)] for c in v], WORK + '/sb_tex.png', res=(860, 520), spp=24)
