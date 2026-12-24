"""Serpent: the arcade's first boss. A head with a jaw that opens, one ring that is repeated along the body, a tail like a spear.
The three stand one behind the other in the file, so that none shades another while baking; the game puts each on its own.
A ring is 27 m wide and the next one follows 22 m behind it. Its burning core shows in the gap between two armour collars."""
from enemy import *
from hive import hexring
U = (0, 0, 1); LINK, TAIL = -90., -150.
def hexes(ys, k=1., turn=0.):
    a = np.linspace(0, 2 * math.pi, 6, endpoint=False) + turn; return grid(np.array([np.stack([r * k * np.cos(a), 0 * a + y, r * k * np.sin(a)], 1) for r, y in ys]), close=True)
def build():
    M = Model('serpent', 31); M.reach = 60; A = M.add; B = lambda m, w=.3, s=1: bevelled(m, w, s, 22)
    for n, y in (('head', 0), ('link', LINK), ('tail', TAIL)): M.node(n, (0, y, 0))
    M.node('jaw', (0, -7, -5.5), parent='head', axis=(1, 0, 0)); H = dict(node='head'); J = dict(node='jaw')
    # ---- skull: a long wedge, flat on top, hollow below where the core burns
    sk = lambda y, w, zt, zb, k=.6: (y, [(0, zt), (w * .42, zt - .3), (w * .86, zb + (zt - zb) * k), (w, zb + (zt - zb) * .22), (w * .9, zb), (0, zb + .6)])
    A('skull', B(closed_hull([(y, list(q) + [(-x, z) for x, z in q[::-1] if x > 1e-6]) for y, q in (sk(33, 1.6, -.4, -1.8), sk(28, 4.2, 1.6, -1.8), sk(16, 7.6, 4.6, -1.4), sk(4, 10.2, 8.2, -.8), sk(-8, 11.6, 10.4, -1.6), sk(-18, 9.6, 9.2, -3), sk(-22, 7.4, 7.2, -3))]), .35), smooth=18, **H)
    for i, (y0, y1, w, z) in enumerate(((22, 6, 3.4, 6.2), (9, -7, 4.6, 10.0), (-4, -21, 5.2, 11.6))): A(f'brow{i}', B(closed_hull([(y0, [(-w * .3, z - 3.6), (w * .3, z - 3.6), (w * .2, z - 2.6), (-w * .2, z - 2.6)]), (y0 - 7, [(-w, z - 2.6), (w, z - 2.6), (w * .5, z + .2), (-w * .5, z + .2)]), (y1, [(-w * 1.1, z - 2.4), (w * 1.1, z - 2.4), (w * .3, z + 2.8), (-w * .3, z + 2.8)])]), .22), smooth=18, **H)
    A('cheek', B(blade([((8.6, 12, 2.2), (8.6, -14, 2.2), 4.6, U), ((13.6, 2, 1.0), (13.6, -20, 1.6), 3.4, U), ((18.5, -14, 0), (18.5, -30, .8), .5, U)]), .22), mir=True, smooth=16, **H)
    horn = lambda P, r: B(tube(catmull(P, 9), np.interp(np.linspace(0, 1, 9), [0, .3, 1], r), 6, squash=1.5), .18)
    A('horn', horn([(6.5, -8, 8.5), (12, -20, 14), (16, -36, 17), (15, -52, 15)], [2.6, 2.3, .15]), mir=True, smooth=20, **H); A('hornb', horn([(9.5, -10, 2), (17, -22, 3), (22, -36, 0), (22, -47, -4)], [2.0, 1.6, .12]), mir=True, smooth=20, **H)
    A('fang', horn([(8.8, 9, -1.6), (12.4, 18, -3.6), (10.6, 30, -4.6), (5.0, 39, -4.2)], [2.2, 1.9, .12]), mir=True, smooth=20, **H)
    A('eye', B(blade([((5.9, 19.5, 4.1), (7.4, 11, 4.3), .9, (.55, 0, .8)), ((8.4, 13, 3.5), (9.6, 5, 3.9), .9, (.55, 0, .8))]), .06), mir=True, tag='eye', **H)
    for i in range(5): y = 21 - i * 6.2; A(f'tooth{i}', closed_hull([(y + 1.1, [(float(np.interp(y, [4, 16, 28], [8.6, 6.4, 3.4])) + d, z) for d, z in ((-.7, -1), (.5, -1), (.1, -4.6), (-.2, -4.6))]), (y - 1.3, [(float(np.interp(y, [4, 16, 28], [8.6, 6.4, 3.4])) + d, z) for d, z in ((-.7, -1), (.5, -1), (.1, -4.0), (-.2, -4.0))])]), mir=True, tag='bare', smooth=20, dens=.7, **H)
    # the core in its throat, a burning lens in a hexagonal cage
    c = np.array([0, 1.5, -5.4]); M.node('heart', c, parent='head'); A('core', move(sphere((0, 0, 0), (4.6, 5.2, 4.2), 18, 12), c), tag='core', smooth=60, node='heart'); A('cage', B(move(hexes([(5.2, 3.2), (6.6, 2.6), (6.6, 1.2), (5.2, .8), (5.2, 3.2)]), c), .12), smooth=18, **H); A('cage2', B(move(hexes([(5.2, -3.6), (7.0, -3.0), (7.0, -1.2), (5.2, -.8), (5.2, -3.6)]), c), .12), smooth=18, **H)
    # ---- jaw: opens downwards
    jw = lambda y, w, zt, zb: (y, [(-w, zt), (w, zt), (w * .86, zb + (zt - zb) * .4), (w * .4, zb), (-w * .4, zb), (-w * .86, zb + (zt - zb) * .4)])
    A('jaw', B(boolean(closed_hull([jw(31, 1.4, -3.6, -4.8), jw(24, 4.6, -3.4, -7), jw(10, 7.8, -3.0, -11), jw(-5, 9.4, -2.8, -13), jw(-15, 7.0, -3.4, -11.5)]), closed_hull([(29, [(-1, -6), (1, -6), (1, 0), (-1, 0)]), (22, [(-3.6, -6), (3.6, -6), (3.6, 0), (-3.6, 0)]), (8, [(-6.4, -9), (6.4, -9), (6.4, 0), (-6.4, 0)]), (-9, [(-6.4, -9.6), (6.4, -9.6), (6.4, 0), (-6.4, 0)])])), .22), smooth=18, **J)
    for i in range(4): y = 22 - i * 6; x = float(np.interp(y, [-5, 10, 24], [8.6, 7.0, 4.0])); A(f'tusk{i}', closed_hull([(y + 1.1, [(x - .6, -4), (x + .5, -4), (x + .2, .2 - i * .1), (x - .1, .2 - i * .1)]), (y - 1.2, [(x - .6, -4), (x + .5, -4), (x + .2, -.6), (x - .1, -.6)])]), mir=True, tag='bare', smooth=20, dens=.7, **J)
    A('chin', B(blade([((0, 14, -11), (0, -6, -12.4), 2.4, (1, 0, 0)), ((0, -2, -20), (0, -14, -19), .4, (1, 0, 0))]), .15), smooth=16, **J); A('jawg', box((0, 2, -13.1), (1.0, 11, .5), (-.12, 0, 0)), tag='glow', **J)
    # ---- neck collar of the head: the same scale armour as a ring
    A('neck', B(hexes([(6.4, -16), (10.6, -17.5), (14.6, -25), (14.2, -27), (11.6, -26.4), (8.0, -19), (6.4, -16)], .95, math.pi / 6), .25), smooth=16, **H); A('neckc', revolve([(4.6, -14), (4.6, -30)], 12, 'y'), tag='rib', smooth=30, **H)
    # ---- one ring of the body
    L = lambda m: move(m, (0, LINK, 0)); K = dict(node='link')
    A('l_front', B(L(hexes([(5.0, 12), (7.4, 11.4), (12.6, 4.2), (13.6, 1.6), (12.4, 1.2), (9.2, 3.4), (6.0, 9), (5.0, 12)], 1, math.pi / 6)), .22), smooth=16, **K); A('l_rear', B(L(hexes([(7.0, -4.6), (11.4, -5.0), (11.8, -6.6), (9.4, -11), (6.6, -12.4), (5.2, -12), (7.0, -4.6)], 1, math.pi / 6)), .22), smooth=16, **K)
    A('l_core', L(revolve([(5.4, 4.6), (8.8, 2.6), (9.8, -.8), (8.8, -4.2), (5.4, -6)], 14, 'y')), tag='core', smooth=60, **K); A('l_spine', L(revolve([(3.6, 13), (4.4, 11), (4.4, -10), (3.6, -13)], 10, 'y')), tag='rib', smooth=30, **K)
    for i in range(6): a = i * math.pi / 3; A(f'l_plate{i}', B(L(move(closed_hull([(9.4, [(-2.2, 6.2), (2.2, 6.2), (1.8, 7.8), (-1.8, 7.8)]), (3, [(-3.4, 9.6), (3.4, 9.6), (2.7, 12.6), (-2.7, 12.6)]), (.2, [(-2.6, 12.2), (2.6, 12.2), (1.6, 14.4), (-1.6, 14.4)])]), (0, 0, 0), rotm(0, a, 0))), .16), smooth=16, dens=.9, **K); A(f'l_bar{i}', L(move(box((0, 0, 9.1), (.9, 7.4, 1.2)), (0, -1.4, 0), rotm(0, a + math.pi / 6, 0))), tag='dark', dens=.6, **K)
    A('l_crest', B(L(prism([(8, 9), (1, 13), (-9, 25), (-15, 27), (-10, 14), (-6, 9)], -.8, .8, 'yz')), .2), smooth=16, **K); A('l_crestg', L(prism([(.5, 14.0), (-8.6, 24.4), (-9.0, 22.6), (-1.6, 13.4)], -.95, .95, 'yz')), tag='glow', dens=.8, **K)
    A('l_fin', B(L(blade([((10, 5, .6), (10, -7, .6), 2.8, U), ((19, -1, -1.4), (19, -11, -1.2), 1.9, U), ((30, -13, -6), (30, -17, -5.6), .3, U)])), .16), mir=True, smooth=16, **K); A('l_fing', L(box((15.4, -2.2, .72), (7.6, .7, .5), (0, .19, -.52))), mir=True, tag='glow', dens=.8, **K)
    A('l_claw', B(L(blade([((5, 3, -9.5), (5, -6, -9.5), 1.9, (1, 0, .4)), ((9.5, -4, -15.5), (9.5, -11, -15), 1.2, (1, 0, .5)), ((8, -13, -22), (8, -15, -21.6), .2, (1, 0, .2))])), .14), mir=True, smooth=16, **K)
    # ---- tail: a spear with four blades
    t = lambda m: move(m, (0, TAIL, 0)); Q = dict(node='tail')
    A('t_cone', B(t(hexes([(4.6, 11), (8.2, 9.6), (9.4, 5), (7.0, -4), (3.0, -20), (.3, -44)], 1, math.pi / 6)), .2), smooth=16, **Q); A('t_neck', t(revolve([(3.6, 14), (4.2, 10)], 10, 'y')), tag='rib', smooth=30, **Q)
    for i in range(4): a = i * math.pi / 2 + math.pi / 4; A(f't_blade{i}', B(t(move(blade([((6, 4, 0), (4, -14, 0), 2.0, U), ((14, -10, 0), (12, -23, 0), 1.3, U), ((17, -32, 0), (16, -36, 0), .2, U)]), (0, 0, 0), rotm(0, a, 0))), .14), smooth=16, **Q)
    for i in range(3): A(f't_glow{i}', t(hexes([(7.6 - i * 1.55 + .15, -3.0 - i * 5.2), (7.1 - i * 1.55 + .15, -4.4 - i * 5.2)], 1, math.pi / 6)), tag='glow', dens=.8, **Q)
    greeble(M, ('skull', 'brow0', 'brow1', 'brow2'), 46, 1.7, 2, node='head', name='gb'); greeble(M, ('jaw',), 16, 1.6, 4, node='jaw', name='gbj', zs=(-1,)); greeble(M, ('l_front', 'l_rear', 'l_plate0', 'l_plate1', 'l_plate2', 'l_plate3'), 26, 1.7, 3, node='link', name='gbl'); return M
def acc(S):
    t = S['top']; t.poly([(3.6, -26), (5.2, -24), (9.4, 6), (7.6, 8)], k='accent')
    for s in range(-24, 18, 5): t.line([(1.2, s), (2.6, s + .8)], .2, k='light')
def more(M, K, T):
    q = M.P.astype(np.float32); solid(T, M.pmask('rib'), '17181a', .55, .6); y = q[..., 1]; r = M.pmask('rib'); T['base'] = np.where((r & (np.sin(y * 4.2) > .1))[..., None], hexc('3a3d42'), T['base']); T['height'] = T['height'] + np.where(r, np.sin(y * 4.2) * .02, 0)
    c = M.pmask('core'); f = fbm(q / 5, 2.4, 5); v = np.abs(fbm(q / 5 + 5, 3.2, 4) - .5); T['emit'] = np.where(c[..., None], np.array([1., .17, .04]) * (6 + 40 * clamp(1 - v / .10) ** 2 + 26 * clamp((f - .45) * 3))[..., None], T['emit']); solid(T, c, '1a0402', .5, 0, 0)
    # the cores light the armour around them
    for p, R, d in (((0, LINK - .8, 0), 0, 9.4), ((0, 1.5, -5.4), 1, 4.6)):
        u = np.array(p) - q; 
        if not R: u[..., 1] *= 1.6
        n = np.linalg.norm(u, axis=-1); near = np.exp(-np.maximum(n - d, 0) / 2.6) * clamp((u * M.N).sum(-1) / (n + 1e-3) + .2) * ~c * (n < 24); T['emit'] += (RED * 7)[None, None] * near[..., None]
def pts(): return {'muzzle': ((0, 34, -3),)}
if __name__ == '__main__': run('serpent', build, lambda M: paint_enemy(M, auto_boards(M, 4.2, .07, True, 5, acc), scale=4., glow=22, extra=more, st=dict(base='2a2c33', plate='3b3e46', accentc='a01c12')), pts, [((62, 74, 30), (0, 2, 0), 48), ((-58, 60, -34), (0, 4, -2), 48), ((50, LINK + 44, 30), (0, LINK, 0), 48), ((60, -70, 46), (0, -100, 0), 34)], size=1024, ao=36, dist=14, margin=.004)
