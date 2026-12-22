"""Siphon: the machine that hangs over Manhattan and drinks its light. 300 m tall, built three times round one axis:
a crown of blades, a turning ring, a burning heart, and three long anchors that come down between the towers."""
from enemy import *
from hive import hexring
T3 = [rotm(0, 0, k * 2 * math.pi / 3) for k in range(3)]; U = (0, 0, 1)
def build():
    M = Model('siphon', 31); M.reach = 160; B = lambda m, w=.7, s=1: bevelled(m, w, s, 20)
    def A(n, m, **k): return M.add(n, m, **k)
    def three(n, m, node='body', **k):
        """One part, three times round. Named nodes get _1.._3."""
        nn = [f'{node}_{i + 1}' for i in range(3)] if node == 'anchor' else [node] * 3; return M.add(n, m, node=nn[0], inst=[(nn[1], T3[1]), (nn[2], T3[2])], **k)
    ngon = lambda r, z, n=12, o=0.: [(r * math.cos(a), r * math.sin(a), z) for a in np.linspace(0, 2 * math.pi, n, endpoint=False) + o]; stack = lambda q, n=12, o=0., **k: grid(np.array([ngon(r, z, n, o) for r, z in q]), close=True, **k)
    M.node('body', (0, 0, 0)); M.node('ring', (0, 0, 0)); M.node('heart', (0, 0, 0))
    # hub above: stepped drums, a lit throat looking down at the heart
    A('hub', B(stack([(9, 112), (15, 104), (22, 92), (22, 84), (33, 80), (36, 66), (36, 54), (46, 50), (48, 40), (42, 31), (30, 27)], 12, math.pi / 12, cap=(True, False)), .8), smooth=16); A('throat', stack([(30, 27), (24, 34), (12, 44), (0.01, 47)], 12, math.pi / 12), tag='throat', inside=True); [A(f'slot{i}', stack([(r, z), (r, z + 1.2)], 12, math.pi / 12), tag='glow', dens=.5) for i, (r, z) in enumerate(((36.15, 59.4), (22.15, 87.4)))]
    A('mast', B(stack([(4.5, 108), (3.2, 128), (.8, 150)], 6, cap=(False, True)), .3), smooth=16); [three(f'whip{i}', tube([(6 + i * 3, 0, 104 - i * 8), (7 + i * 4.5, 0, 134 - i * 14)], [.5, .12], 5), tag='bare', dens=.5) for i in range(2)]
    three('crown', B(closed_hull([(y, [(x - w, z), (x + w, z), (x + w * .5, z + h), (x - w * .5, z + h)]) for y, x, z, w, h in ((30, 0, 58, 7, 16), (46, 0, 66, 6.4, 20), (58, 0, 88, 5, 17), (56, 0, 116, 3.4, 12), (44, 0, 140, .6, 3))]), .6), smooth=16); three('crowng', merge(*[box((0, y, z), (1.6, .9, 9), (r, 0, 0)) for y, z, r in ((61.6, 90, .02), (61.2, 102, -.05), (59.6, 114, -.12))]), tag='glow')
    # arms from the hub to the anchors, over the ring
    P = [(y, z, w, h) for y, z, w, h in ((34, 56, 9, 9), (62, 50, 8, 7.5), (92, 46, 7, 6.5), (116, 38, 6.5, 7.5), (125, 24, 6, 7))]; three('arm', B(closed_hull([(y, [(-w, z - h), (w, z - h), (w * .7, z + h), (-w * .7, z + h)]) for y, z, w, h in P]), .6), smooth=16)
    for i, (a, b) in enumerate(((.12, .42), (.5, .80))): y0, y1 = lerp(34, 118, a), lerp(34, 118, b); z = lambda y: float(np.interp(y, [34, 62, 92, 116], [56, 50, 46, 38])); three(f'armp{i}', B(closed_hull([(y, [(-10 + i, z(y) - 4), (10 - i, z(y) - 4), (7.5 - i, z(y) + 11 - i), (-7.5 + i, z(y) + 11 - i)]) for y in (y0, y1)]), .6), smooth=16)
    three('pipes', merge(*[tube(catmull([(x, 40, 44), (x * 1.1, 66, 40 - abs(x) * .4), (x, 96, 36), (x * .8, 118, 22)], 12), 1.1, 6) for x in (-4.6, 0, 4.6)]), tag='bare', dens=.6)
    # heart and its cage
    A('heart', move(sphere((0, 0, 0), (17, 17, 20), 30, 20), (0, 0, 0)), node='heart', tag='heart', smooth=60); three('rib', B(tube(catmull([(0, 28, 33), (0, 31, 12), (0, 29, -12), (0, 17, -32)], 12), np.array([3.4] * 5 + [3.0] * 4 + [2.6] * 3), 6), .4), smooth=20); three('claw', B(closed_hull([(26, [(-2.4, -9), (2.4, -9), (2.4, 9), (-2.4, 9)]), (21, [(-1.2, -6), (1.2, -6), (1.2, 6), (-1.2, 6)])]), .4), smooth=16)
    A('funnel', B(stack([(13, -26), (21, -31), (23, -39), (15, -48), (13, -62), (7.5, -70), (6, -92), (1.0, -118)], 9, cap=(True, True)), .6), smooth=16); [A(f'fslot{i}', stack([(r, z), (r * .97, z - 1.4)], 9), tag='glow', dens=.5) for i, (r, z) in enumerate(((23.15, -36), (14.6, -52), (7.6, -72)))]; three('fblade', B(blade([((0, 12, -34), (0, 9, -66), 3.2, (1, 0, 0)), ((0, 34, -52), (0, 24, -76), 2.0, (1, 0, 0)), ((0, 42, -80), (0, 36, -92), .5, (1, 0, 0))]), .25), smooth=14)
    # the ring: twelve armoured links with light in the joints and intake fins on the inside
    for i in range(12):
        R = rotm(0, 0, i * math.pi / 6); L = lambda m: move(m, (0, 0, 0), R); s = .225
        q = lambda a, r0, r1, h: [(r * math.sin(a), r * math.cos(a), z) for r, z in ((r0, -h * .6), (r0 + (r1 - r0) * .5, -h), (r1, -h * .45), (r1, h * .45), (r0 + (r1 - r0) * .5, h), (r0, h * .6))]
        if i == 0:
            I = [('ring', rotm(0, 0, k * math.pi / 6)) for k in range(1, 12)]; M.add('link', B(grid(np.array([q(-s, 84, 101, 8), q(-s * .8, 82, 104, 11), q(s * .8, 82, 104, 11), q(s, 84, 101, 8)]), close=True, cap=(True, True)), .5), node='ring', smooth=16, inst=I); M.add('joint', grid(np.array([q(-.30, 86, 99, 6.5), q(-.22, 86, 99, 6.5)]), close=True), node='ring', tag='glow', inst=I); M.add('intake', merge(*[B(blade([((x, 82.5, 9), (x, 82.5, -9), 1.6, (1, 0, 0)), ((x * .86, 70, 4), (x * .86, 70, -5), .5, (1, 0, 0))]), .1) for x in (-12, -4, 4, 12)]), node='ring', tag='bare', smooth=14, inst=I); M.add('lamp', merge(*[box((x, 103.8 - abs(x) * .08, 0), (6, 1, 1.6), (0, 0, -x / 104)) for x in (-11, 0, 11)]), node='ring', tag='glow', inst=I); M.add('fin', B(prism([(-7, 10), (7, 10), (4.5, 19), (-4.5, 19)], 92, 95, 'xz'), .3), node='ring', smooth=16, inst=I)
    # anchors: armoured segments down a long curve, a lit vein, a drill foot with three talons
    pa = catmull([(0, 125, 26), (0, 129, -10), (0, 124, -60), (0, 112, -110), (0, 101, -150), (0, 97, -178)], 60); wd = np.interp(np.linspace(0, 1, 60), [0, .3, .8, 1], [6.4, 6.0, 4.2, 3.4]); T, S, N = frames(pa); S = np.tile([1., 0, 0], (60, 1)); N = np.cross(S, T)
    for i in range(3): M.node(f'anchor_{i + 1}', T3[i] @ np.array([0, 125, 26.]))
    A0 = lambda n, m, **k: three(n, m, node='anchor', **k); cs = lambda i, k=1., d=1.: [tuple(pa[i] + S[i] * wd[i] * k * a + N[i] * wd[i] * d * b) for a, b in ((-1, -.55), (-.55, -1), (.55, -1), (1, -.55), (1, .55), (.55, 1), (-.55, 1), (-1, .55))]
    A0('spine', grid(np.array([cs(i, .62, .62) for i in range(0, 60, 4)] + [cs(59, .62, .62)]), close=True, cap=(True, True)), smooth=30, dens=.7)
    for j, (a, b) in enumerate(((0, 6), (7, 13), (14, 20), (21, 27), (28, 34), (35, 41), (42, 48), (49, 55))): A0(f'seg{j}', B(grid(np.array([cs(a, .86, .86), cs(a + 1, 1.12, 1.15), cs((a + b) // 2 + 1, 1.05, 1.1), cs(b, .80, .84)]), close=True, cap=(True, True)), .35), smooth=16); A0(f'vein{j}', grid(np.array([[tuple(pa[b] + S[b] * wd[b] * a_ + N[b] * wd[b] * b_) for a_, b_ in ((-.64, -.64), (.64, -.64), (.64, .64), (-.64, .64))], [tuple(pa[b + 1] + S[b + 1] * wd[b] * a_ + N[b + 1] * wd[b] * b_) for a_, b_ in ((-.64, -.64), (.64, -.64), (.64, .64), (-.64, .64))]]), close=True), tag='glow')
    f = np.array([0, 97, -178.]); A0('foot', move(B(stack([(4.6, 4), (6.6, 0), (6.2, -5), (3.0, -8), (2.4, -15), (.3, -24)], 8, cap=(True, True)), .3), f), smooth=16)
    for k in range(3): A0(f'talon{k}', move(B(closed_hull([(5, [(-1.4, -4), (1.4, -4), (1.1, 1), (-1.1, 1)]), (11, [(-1.2, -9), (1.2, -9), (1.0, -3), (-1.0, -3)]), (9.5, [(-.4, -22), (.4, -22), (.4, -19), (-.4, -19)])]), .2), f, rotm(0, 0, k * 2 * math.pi / 3 + .5)), smooth=16)
    greeble(M, ('hub',), 60, 5, 2, name='gb', mir=True, zs=(1,), high=.5); greeble(M, ('arm', 'armp0', 'armp1'), 26, 4, 3, lambda x, y: True, name='gbt', mir=True, high=.5); return M
def acc(S): [S['side'].line([(s, z), (s + 7, z)], .4, k='light') for s in range(-60, 50, 12) for z in (58, 70, 84, 96)]; [S['front'].line([(x, z), (x + 4, z)], .4, k='light') for x in range(2, 48, 8) for z in (58, 70, 84, 96)]; S['top'].poly([(0, -112), (12, -112), (12, -100), (0, -100)], k='accent')
def more(M, K, T):
    P = M.P.astype(np.float32); h = M.pmask('heart'); u = P / 17; f, v = fbm(u, 2.6, 5), np.abs(fbm(u + 5, 3.4, 4) - .5); solid(T, h, '1a0402', .5, 0, 0); T['emit'] = np.where(h[..., None], (np.array([1., .20, .06]) * (5 + 34 * clamp((f - .42) * 3))[..., None] + np.array([1., .62, .34]) * (46 * clamp(1 - v / .09) ** 2)[..., None]), T['emit']); th = M.pmask('throat'); solid(T, th, '1c1a1b', .6, .4); T['emit'] = np.where(th[..., None], RED * (1 + 9 * clamp((P[..., 2] - 30) / 17))[..., None], T['emit'])
    d = np.linalg.norm(P, axis=-1); near = np.exp(-np.maximum(d - 20, 0) / 14) * clamp(-(P * M.N).sum(-1) / (d + 1e-3) + .15) * ~h; T['emit'] += (RED * 5)[None, None] * near[..., None]
def pts(): return {'drain': ((0, 0, -119),), 'light_t': ((0, 0, 151),)}
if __name__ == '__main__': run('siphon', build, lambda M: paint_enemy(M, auto_boards(M, 12, .2, False, 6, acc), scale=12., glow=20, extra=more, st=dict(base='292a2e', plate='37393e', metal=.6)), pts, [((260, 380, 40), (0, 0, -20), 42), ((150, 210, -150), (0, 0, -10), 42), ((0, 430, -20), (0, 0, -20), 42), ((0, 0, 460), (0, 0, 0), 46)], size=2048, ao=32, dist=45)
