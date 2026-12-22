"""Obsidian: the flying fortress. 420 m across, 350 m long. A reactor hangs in the open between two horns; blade wings in
three layers; towers above, a long spire below, so it can be told from anything else at forty kilometres."""
from enemy import *
from hive import hexring
CORE = np.array([0, 92, -2.]); U = (0, 0, 1)
BAYS = [((74, 34, -3), 32), ((104, 4, -4), 24), ((134, -26, -4), 18)]
TUR = [((22, 34, 41), 1), ((40, -46, 36), 1), ((96, -34, 14), 1), ((152, -78, 9), 1), ((34, 20, -33), -1), ((70, -50, -19), -1)]
def build():
    M = Model('obsidian', 21); M.reach = 260; A = M.add; B = lambda m, w=1.0, s=1: bevelled(m, w, s, 20)
    sec = lambda y, w, zt, zb, zm=0.: (y, [(0, zt), (w * .34, zt - .8), (w * .66, zm + (zt - zm) * .62), (w, zm + 5), (w, zm - 5), (w * .70, zm + (zb - zm) * .66), (w * .32, zb), (0, zb)])
    cut = merge(*[move(grid(np.array([hexring(12.2, y) for y in (-34, 60)]), close=True, cap=(True, True)), np.array(c) * [f, 1, 1], rotm(0, 0, -(90 - yaw) * f * math.pi / 180)) for c, yaw in BAYS for f in (1, -1)])
    A('hull', B(half(boolean(full([sec(58, 20, 14, -13), sec(52, 40, 21, -20), sec(26, 58, 30, -27), sec(-24, 66, 33, -30), sec(-78, 60, 27, -23), sec(-122, 44, 17, -14), sec(-134, 34, 11, -8)]), cut)), 1.1), mir=True, smooth=16)
    # the horns: three overlapping armour shells each, closing around the core
    def horn(k, w, h, y0, y1, z=0., n=9):
        P = []
        for t in np.linspace(y0, y1, n): y = lerp(30, 206, t); x = np.interp(t, [0, .25, .55, .8, 1], [47, 60, 63, 50, 23]); s = np.interp(t, [0, .3, .7, 1], [1, 1, .72, .10]); a = w * s; b = h * s; P.append((y, [(x - a * .7, z - b * .55), (x + a * .2, z - b), (x + a, z - b * .25), (x + a, z + b * .3), (x + a * .3, z + b), (x - a * .7, z + b * .6)]))
        return closed_hull(P)
    A('horn', B(horn(0, 15, 17, 0, 1), .8), mir=True, smooth=16)
    for i, (a, b, s) in enumerate(((.02, .28, 1.22), (.24, .50, 1.24), (.46, .70, 1.26), (.66, .86, 1.30))): A(f'hplate{i}', B(horn(0, 15 * s, 17 * s, a, b, n=3), .6), mir=True, smooth=16)
    for i, t in enumerate((.10, .32, .54, .72)): y = lerp(30, 206, t + .15); x = float(np.interp(t + .15, [0, .25, .55, .8, 1], [47, 60, 63, 50, 23])); A(f'hgl{i}', B(box((x - 11 + i * 2.4, y, 0), (1.4, 20 - i * 3, 2.2), (0, 0, (-.05, -.02, .18, .42)[i])), .2), mir=True, tag='glow')
    # the reactor: a burning sphere in a cage of rings, held by six arms
    M.node('core', CORE); A('core', move(sphere((0, 0, 0), (13, 13, 13), 28, 18), CORE), node='core', tag='core', smooth=60)
    hexr = lambda r0, r1, w: [(r0, -w), (r1, -w * .8), (r1, w * .8), (r0, w), (r0, -w)]
    for i, (R, r0, r1, w) in enumerate(((rotm(math.pi / 2, 0, 0), 21, 25, 3.2), (rotm(0, 0, 0), 27, 30.5, 2.2), (rotm(math.pi / 2, 0, math.pi / 2), 32.5, 35.5, 1.8))): A(f'ring{i}', move(B(revolve(hexr(r0, r1, w), 28, 'y'), .35), CORE, R), smooth=22, tag='ring_'); A(f'ringg{i}', move(revolve([(r0 - .05, -w * .4), (r0 - .05, w * .4)], 28, 'y'), CORE, R), tag='glow', inside=True)
    for i, (a, b) in enumerate((((22, 60, 10), (13, 78, 9)), ((22, 60, -10), (13, 78, -10)), ((52, 96, 4), (27, 93, 1)))): A(f'arm{i}', B(tube([a, tuple((np.array(a) + b) / 2 + [0, 0, 2 if i == 0 else -2]), b], [5.2, 4.2, 3.0], 6), .4), mir=True, smooth=22)
    for i in range(5): A(f'cable{i}', tube(catmull([(8 + i * 5, 58, 6 - i * 3), (9 + i * 4, 66, 12 - i * 6), (6 + i * 3, 74, 6 - i * 4)], 7), 1.0, 5), mir=True, tag='bare')
    # wings: three layers of blades with light between them
    W = lambda x0, x1, x2, x3, yl, yr, th, z, dz: blade([((x0, yl[0], z), (x0, yr[0], z), th, U), ((x1, yl[1], z + dz * .3), (x1, yr[1], z + dz * .3), th * .86, U), ((x2, yl[2], z + dz * .7), (x2, yr[2], z + dz * .7), th * .5, U), ((x3, yl[3], z + dz), (x3, yr[3], z + dz), th * .10, U)], ridge=.34)
    A('wing', B(boolean(W(38, 96, 160, 210, (46, 10, -48, -112), (-92, -78, -100, -128), 25, -1, -11), cut), .8), mir=True, smooth=14)
    A('wing2', B(W(50, 90, 136, 168, (6, -18, -52, -86), (-74, -70, -86, -98), 8, 15.5, -5), .5), mir=True, smooth=14); A('wing3', B(W(52, 82, 112, 134, (-14, -30, -52, -74), (-64, -62, -70, -80), 6, 23, -3), .4), mir=True, smooth=14); A('wing4', B(W(44, 88, 130, 158, (-6, -28, -58, -88), (-86, -78, -90, -100), 8, -17, -4), .5), mir=True, smooth=14)
    for i, (x, y, z, l) in enumerate(((66, -30, 11.6, 34), (92, -42, 11.2, 30), (118, -58, 9.6, 24), (64, -40, 20.2, 26), (90, -50, 19.6, 18), (70, -44, -13.4, 30), (104, -58, -13.6, 24))): A(f'wgl{i}', box((x, y, z), (l * .62, l * .95, .9), (0, 0, -.45)), mir=True, tag='glow', dens=.5)
    for i, (x, l) in enumerate(((60, 26), (92, 20), (126, 18), (160, 14))): y = float(np.interp(x, [38, 96, 160, 210], [-92, -78, -100, -128])); A(f'spike{i}', B(closed_hull([(y + 14, [(x - 4, -4), (x + 4, -4), (x + 3, 3), (x - 3, 3)]), (y - 4, [(x - 3.4, -4), (x + 3.4, -4), (x + 2.6, 3), (x - 2.6, 3)]), (y - l, [(x - .3, -1.6), (x + .3, -1.6), (x + .3, -.6), (x - .3, -.6)])]), .4), mir=True, smooth=16)
    # the citadel: terraces, a crown of towers, a vertical blade
    T = lambda y0, y1, w, z0, z1, i=4., k=.80: closed_hull([(y0, [(-w * .7, z0), (w * .7, z0), (w * .6, z0 + 1), (-w * .6, z0 + 1)]), (y0 - i * 2, [(-w, z0), (w, z0), (w * k, z1), (-w * k, z1)]), (y1 + i * 2, [(-w, z0), (w, z0), (w * k, z1), (-w * k, z1)]), (y1, [(-w * .7, z0), (w * .7, z0), (w * .6, z0 + 1), (-w * .6, z0 + 1)])])
    for i, a in enumerate(((44, -98, 40, 24, 39), (30, -78, 31, 38, 50, 4, .8), (10, -62, 22, 49, 63, 4, .78), (-8, -50, 14, 62, 78, 3, .72), (-16, -42, 8, 77, 96, 2.5, .6))): A(f'tier{i}', B(T(*a), .8), smooth=16)
    A('sail', B(prism([(-14, 60), (-24, 128), (-34, 150), (-40, 146), (-52, 90), (-60, 60)], -2.4, 2.4, 'yz'), .7), smooth=16); A('sailg', merge(*[box((0, -30 - i * 1.6, 100 + i * 9), (5.6, 1.2, 5)) for i in range(5)]), tag='glow')
    for i, (x, y, z, h, w) in enumerate(((20, 4, 48, 42, 4.6), (27, -34, 47, 58, 5.2), (24, -64, 46, 38, 4.4), (12, -4, 60, 40, 3.2), (34, -58, 36, 34, 4.2), (36, 10, 34, 22, 4.6))): A(f'tower{i}', B(closed_hull([(y + w * 1.5, [(x - w * .8, z), (x + w, z), (x + w * .3, z + h), (x - w * .1, z + h)]), (y - w * 1.5, [(x - w * .8, z), (x + w, z), (x + w * .3, z + h * .92), (x - w * .1, z + h * .92)])]), .5), mir=True, smooth=16); A(f'tgl{i}', box((x + w * .62 + .3, y, z + h * .45), (.8, w * .7, h * .5), (0, -.16, 0)), mir=True, tag='glow', dens=.7)
    for i, (x, y, z, h) in enumerate(((0, -28, 95, 46), (5, -36, 90, 34), (28, -34, 100, 26), (22, 4, 88, 22), (0, -34, 146, 34))): A(f'mast{i}', tube([(x, y, z), (x, y - 1, z + h)], [.8, .15], 5), mir=x > 0, tag='bare', dens=.5)
    # below: inverted terraces and the long spire
    for i, a in enumerate(((36, -92, 38, -22, -37), (18, -72, 27, -36, -50, 4, .76), (0, -56, 17, -49, -66, 3, .7))): A(f'under{i}', B(T(*a), .8), smooth=16)
    A('spire', B(closed_hull([(2, [(-6, -60), (6, -60), (5, -58), (-5, -58)]), (-8, [(-3.4, -96), (3.4, -96), (10, -60), (-10, -60)]), (-28, [(-.6, -168), (.6, -168), (9, -64), (-9, -64)]), (-44, [(-2.6, -92), (2.6, -92), (7, -62), (-7, -62)])]), .6), smooth=16); A('spireg', merge(*[box((0, -4 - i * 5.0, -70 - i * 14), (2.2, .9, 9)) for i in range(4)]), tag='glow')
    # launch bays
    for i, (c, yaw) in enumerate(BAYS):
        n = f'b{i}'; R = rotm(0, 0, -(90 - yaw) * math.pi / 180); H = lambda ys: grid(np.array([hexring(r, y) for r, y in ys]), close=True); pl = lambda m: move(m, c, R); A(n + 'c', B(pl(H([(17, -22), (17, -2), (15.6, 3.4), (13, 4.2), (12, 1.5), (12, -4)])), .5), mir=True, smooth=16); A(n + 's', pl(H([(12, -3), (11.4, -32)])), mir=True, tag='shaft', inside=True, dens=.8); A(n + 'e', pl((hexring(11.4, -31), [[0, 1, 2, 3, 4, 5]], None)), mir=True, tag='glow', dens=.4)
        for k in range(4): A(f'{n}r{k}', pl(H([(11.9, -6 - k * 6), (10.3, -6 - k * 6), (10.3, -7.5 - k * 6), (11.9, -7.5 - k * 6)])), mir=True, tag='rib', dens=.5)
        for k in range(6): a = k * math.pi / 3; A(f'{n}l{k}', pl(move(box((0, 0, 0), (5, .7, .7)), (14.2 * math.cos(a), 3.7, 14.2 * .86 * math.sin(a)), rotm(0, -a - math.pi / 2, 0))), mir=True, tag='glow', dens=.6)
    # turrets on their own nodes, so they can turn and be shot away
    for i, (p, s) in enumerate(TUR):
        for f in (1, -1):
            n = f'turret_{i * 2 + (1 if f > 0 else 2)}'; q = np.array(p) * [f, 1, 1]; M.node(n, q); F = lambda m: move(m, q, rotm(0 if s > 0 else math.pi, 0, 0)); A(n, F(merge(B(revolve([(7, -3), (7, 1), (5.6, 2.4), (0, 2.4)], 10, 'z'), .3), B(closed_hull([(6 * s, [(-3, 2.2), (3, 2.2), (2.2, 5), (-2.2, 5)]), (2 * s, [(-5, 2), (5, 2), (3.6, 8), (-3.6, 8)]), (-7 * s, [(-4.6, 2), (4.6, 2), (3.4, 7), (-3.4, 7)])]), .4))), node=n, smooth=18, dens=.9); A(n + 'b', F(merge(*[tube([(d, 4 * s, 4.8), (d, 19 * s, 5.8)], [.95, .7], 7) for d in (-1.9, 1.9)])), node=n, tag='bare', dens=.6); A(n + 'e', F(box((0, 4.6 * s, 6.3), (3.4, 1.6, .9))), node=n, tag='eye')
    # engines, the great eye, light seams
    for i, (x, z, r) in enumerate(((13, 4, 11), (36, 1, 8.5), (54, -2, 6.0))):
        H = lambda ys: move(revolve(ys, 14, 'y'), (x, -128 + i * 5, z)); A(f'eng{i}', B(H([(r * 1.05, 30), (r * 1.18, 10), (r * 1.18, -6), (r, -14), (r * .85, -14.3), (r * .80, -8)]), .4), mir=True, smooth=22); A(f'engi{i}', H([(r * .80, -8), (r * .62, 6)]), mir=True, tag='dark', inside=True, dens=.5); A(f'engf{i}', H([(r * .68, 3), (0, 5)]), mir=True, tag='hot', dens=.5)
    A('eyeb', B(prism([(46, 32), (60, 25), (60, 19), (40, 24)], -15, 15, 'yz'), .6), smooth=16); A('eye', merge(*[box((x, 60.4, 22), (8.6, 1, 2.6)) for x in (-9.6, 0, 9.6)]), tag='eye')
    for i, y in enumerate(np.linspace(44, -110, 12)): x = float(np.interp(y, [-134, -122, -78, -24, 26, 52], [34, 44, 60, 66, 58, 40])); (y > 20 or y < -84) and A(f'seam{i}', box((x + .3, y, 0), (.9, 9, 1.4), (0, 0, np.interp(y, [-120, -80, 24, 44], [-.36, -.25, .3, .55]))), mir=True, tag='glow', dens=.7)
    greeble(M, ('hull', 'tier0', 'tier1'), 230, 7, 2, lambda x, y: -118 < y < 48, name='gb', high=.4); greeble(M, ('wing', 'wing2', 'wing3', 'wing4'), 240, 6, 3, lambda x, y: x < 170 and not (60 < x < 150 and y > -34), name='gb2', high=.3); greeble(M, ('tier2', 'tier3', 'under0', 'under1'), 120, 4.5, 4, name='gb3', high=.6)
    M.add('shield', move(sphere((0, 0, 0), (232, 226, 150), 40, 24), (0, 22, 0)), node='shield', mat='shield', smooth=60); M.node('shield', (0, 22, 0)); return M
def acc(S):
    t = S['top']; [t.poly([(x, 20), (x + w, 26), (x + w, 140), (x, 134)], k='accent') for x, w in ((168, 9), (180, 3))]; [t.line([(20, s), (60, s + 12)], .5, k='light') for s in range(-20, 120, 14)]; [S['side'].line([(s, z), (s + 10, z)], .45, k='light') for s in range(-190, 130, 16) for z in (-14, 9, 44, 57)]; [S['front'].line([(x, z), (x + 5, z)], .45, k='light') for x in range(4, 60, 9) for z in (12, 44, 56, 70)]
def more(M, K, T):
    q = T['q'] * 16; sh = M.pmask('shaft', 'rib'); d = np.full(M.mask.shape, 9., np.float32)
    for c, yaw in BAYS: a = yaw * math.pi / 180; n = np.array([math.cos(a), math.sin(a), 0]); near = np.linalg.norm(q - np.array(c), axis=-1) < 38; d = np.where(near, np.minimum(d, (np.array(c) - q) @ n / 31), d)
    T['emit'] = np.where(sh[..., None], RED * (clamp(d) ** 2 * 7 + .15)[..., None], T['emit']); c = M.pmask('core'); u = (M.P - CORE).astype(np.float32) / 13; f = fbm(u, 2.4, 5); v = np.abs(fbm(u + 5, 3.2, 4) - .5); T['emit'] = np.where(c[..., None], np.array([1., .16, .04]) * (6 + 46 * clamp(1 - v / .10) ** 2 + 30 * clamp((f - .45) * 3))[..., None], T['emit']); solid(T, c, '1a0402', .5, 0, 0)
    near = np.exp(-np.maximum(np.linalg.norm(M.P - CORE, axis=-1) - 16, 0) / 16) * clamp(((CORE - M.P) * M.N).sum(-1) / (np.linalg.norm(CORE - M.P, axis=-1) + 1e-3) + .15) * ~c; T['emit'] += (RED * 5)[None, None] * near[..., None]      # the core lights its own cage
def pts():
    r = {'light_t': ((0, -34, 180),), 'muzzle': ((0, 210, 0),)}
    for i, (c, yaw) in enumerate(BAYS): r[f'bay_{i * 2 + 1}'] = (c,); r[f'bay_{i * 2 + 2}'] = ((-c[0], c[1], c[2]),)
    for i, (x, z) in enumerate(((13, 4), (36, 1), (54, -2))): r[f'engine_{i * 2 + 1}'] = ((x, -143 + i * 5, z),); r[f'engine_{i * 2 + 2}'] = ((-x, -143 + i * 5, z),)
    return r
SHIELD = {'pbrMetallicRoughness': {'baseColorFactor': [1, .1, .05, .2], 'metallicFactor': 0, 'roughnessFactor': .5}, 'alphaMode': 'BLEND'}
if __name__ == '__main__':
    if 'clay' in sys.argv: _n = Model.add; Model.add = lambda s, n, m, **k: None if k.get('mat') == 'shield' else _n(s, n, m, **k)
    run('obsidian', build, lambda M: paint_enemy(M, auto_boards(M, 17, .28, False, 6, acc), scale=16., glow=20, extra=more, st=dict(base='26272b', plate='34363b', metal=.6)), pts, [((330, 470, 150), (0, 20, 5), 42), ((-280, -430, 170), (0, -10, 10), 42), ((0, 0, 700), (0, 30, 0), 46), ((60, 560, -60), (0, 40, 0), 46)], size=2048, ao=36, dist=60, mats={'shield': SHIELD})
