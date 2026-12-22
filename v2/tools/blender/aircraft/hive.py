"""Hive: the drone carrier of the first mission. 120 m long, six open hexagonal launch bays glowing red, four engines."""
from enemy import *
def sec(y, w, zt, zb, zm=0., k=.55): return y, [(0, zt), (w * .30, zt - .2), (w * k, zm + (zt - zm) * .62), (w, zm + 1.6), (w, zm - 1.4), (w * .72, zm + (zb - zm) * .74), (w * .30, zb), (0, zb)]
def hexring(R, y): a = np.linspace(0, 2 * math.pi, 6, endpoint=False) + math.pi / 6; return np.stack([R * np.cos(a), 0 * a + y, R * np.sin(a) * .86], 1)
BAYS = [((23.5, 27, 1.6), 34), ((29.5, 9.5, 1.2), 26), ((30.5, -9, 1.0), 20)]                   # right side: middle of the opening, and how far it looks forward from straight out
def build():
    M = Model('hive', 6); M.reach = 80; A = M.add; B = lambda m, w=.35, s=1: bevelled(m, w, s, 22); U = (0, 0, 1)
    cut = merge(*[move(grid(np.array([hexring(4.75, y) for y in (-12.2, 16)]), close=True, cap=(True, True)), np.array(c) * [f, 1, 1], rotm(0, 0, -(90 - yaw) * f * math.pi / 180)) for c, yaw in BAYS for f in (1, -1)])
    H0 = [sec(60, 1.2, .8, -1.6, -.4), sec(56, 5, 2.4, -3.4), sec(44, 11, 6.2, -7.2), sec(28, 17.5, 9.5, -10.5), sec(6, 23, 11.5, -12), sec(-20, 25, 11, -11), sec(-42, 21, 8.4, -7.5), sec(-55, 16, 6, -4.5), sec(-57, 14, 4.5, -3, .4)]
    A('hull', B(half(boolean(full(H0), cut)), .3), mir=True, smooth=18)
    # armoured back in steps, a sensor crown, a keel
    for i, (y0, y1, w, z) in enumerate(((40, 18, 7.5, 9.8), (20, -4, 9.5, 12.2), (-2, -26, 9.0, 12.4), (-24, -44, 7.0, 10.0))): A(f'deck{i}', B(closed_hull([(y0, [(-w * .6, z - 3), (w * .6, z - 3), (w * .5, z - 1.6), (-w * .5, z - 1.6)]), (y0 - 5, [(-w, z - 3.5), (w, z - 3.5), (w * .8, z + 1.2), (-w * .8, z + 1.2)]), (y1 + 4, [(-w, z - 3.5), (w, z - 3.5), (w * .8, z + 1.4), (-w * .8, z + 1.4)]), (y1, [(-w * .8, z - 3.5), (w * .8, z - 3.5), (w * .6, z), (-w * .6, z)])]), .25), smooth=18)
    A('crown', B(closed_hull([(4, [(-1.2, 12), (1.2, 12), (.8, 14), (-.8, 14)]), (-1, [(-2.6, 12), (2.6, 12), (1.6, 19), (-1.6, 19)]), (-7, [(-2.6, 12), (2.6, 12), (1.4, 21.5), (-1.4, 21.5)]), (-13, [(-1.5, 12), (1.5, 12), (.7, 15), (-.7, 15)])]), .18), smooth=18); [A(f'mast{i}', tube([(x, y, 17), (x, y - .6, z)], [.22, .06], 6), tag='bare', dens=.6) for i, (x, y, z) in enumerate(((.8, -5, 27), (-.8, -7.5, 30), (0, -3, 24)))]
    A('keel', B(prism([(46, -7), (20, -15.5), (-18, -16.5), (-36, -9), (-36, -6), (46, -5)], -1.6, 1.6, 'yz'), .3), smooth=18)
    # swept side wings that carry the bays, and blades fore and aft
    A('wing', B(boolean(blade([((12, 36, 1), (12, -34, 1), 9.5, U), ((25, 22, 1), (25, -33, 1), 8.6, U), ((33, 4, .6), (33, -28, .6), 5.0, U), ((36.5, -14, .2), (36.5, -31, .2), 1.2, U)]), cut), .25), mir=True, smooth=15); A('tusk', B(closed_hull([(38, [(9, -5), (13, -4), (13, 0), (9, 1)]), (54, [(11.5, -5), (14, -4), (14, -1.5), (11.5, -1)]), (70, [(9.6, -4), (10.0, -3.8), (10.0, -3.4), (9.6, -3.4)])]), .2), mir=True, smooth=18); A('fin', B(blade([((15, -34, 5), (15, -56, 4), 1.8, (1, 0, -.4)), ((23, -54, 17), (23, -64, 17), .4, (1, 0, -.4))]), .1), mir=True, smooth=15); A('finb', B(blade([((14, -36, -4), (14, -54, -3), 1.5, (1, 0, .5)), ((21, -52, -13), (21, -60, -13), .3, (1, 0, .5))]), .1), mir=True, smooth=15)
    # launch bays: a hexagonal collar, a deep shaft with ribs, drones waiting in racks, light at the end
    for i, (c, yaw) in enumerate(BAYS):
        n = f'bay{i}'; R = rotm(0, 0, -(90 - yaw) * math.pi / 180); H = lambda ys: grid(np.array([hexring(r, y) for r, y in ys]), close=True); pl = lambda m: move(m, c, R)
        A(n + 'c', B(pl(H([(6.4, -9), (6.4, -.5), (6.0, 1.2), (5.0, 1.6), (4.6, .6), (4.6, -1.5)])), .15), mir=True, smooth=18); A(n + 's', pl(H([(4.6, -1), (4.4, -12)])), mir=True, tag='shaft', inside=True, dens=.8); A(n + 'e', pl((hexring(4.4, -11.5), [[0, 1, 2, 3, 4, 5]], None)), mir=True, tag='glow', dens=.5)
        for k in range(4): A(f'{n}r{k}', pl(H([(4.55, -2 - k * 2.4), (4.0, -2 - k * 2.4), (4.0, -2.5 - k * 2.4), (4.55, -2.5 - k * 2.4)])), mir=True, tag='rib', dens=.6)
        for k in range(6): a = k * math.pi / 3; A(f'{n}l{k}', pl(move(box((0, 0, 0), (1.9, .25, .28)), (5.35 * math.cos(a), 1.30, 5.35 * .86 * math.sin(a)), rotm(0, -a - math.pi / 2, 0))), mir=True, tag='glow', dens=.8)
        for k, (x, z) in enumerate(((-2.2, -1.6), (2.2, -1.6), (0, 1.8))): A(f'{n}d{k}', pl(merge(closed_hull([(-3.2, [(x - .5, z - .3), (x + .5, z - .3), (x + .4, z + .4), (x - .4, z + .4)]), (-7, [(x - .7, z - .4), (x + .7, z - .4), (x + .5, z + .5), (x - .5, z + .5)])]), blade([((x - 1.7, -6.0, z), (x - 1.7, -7.0, z), .1, U), ((x, -4.4, z), (x, -7.0, z), .3, U), ((x + 1.7, -6.0, z), (x + 1.7, -7.0, z), .1, U)]))), mir=True, tag='drone', dens=.6)
    # engines
    for i, (x, z, r) in enumerate(((7.2, .8, 4.2), (17.5, .6, 3.2))):
        M.node(f'engine{i}', (x, -58, z), mir=True); H = lambda ys, n=12: move(revolve(ys, n, 'y'), (x, -55, z)); A(f'eng{i}', B(H([(r * 1.02, 12), (r * 1.15, 4), (r * 1.15, -2), (r * 1.0, -5.5), (r * .84, -5.6), (r * .80, -3)]), .12), mir=True, smooth=25); A(f'engi{i}', H([(r * .80, -3), (r * .66, 3)]), mir=True, tag='dark', inside=True, dens=.6); A(f'engf{i}', H([(r * .70, 2.4), (0, 3.2)]), mir=True, tag='hot', dens=.6)
        for k in range(6): a = k * math.pi / 3 + .3; A(f'engp{i}{k}', B(H([(r * 1.16, 3)], 3) if 0 else move(box((0, 0, 0), (r * .5, 6, .7)), (x + r * 1.17 * math.cos(a), -56.5, z + r * 1.17 * math.sin(a)), rotm(0, -a - math.pi / 2, 0)), .1), mir=True, smooth=18, dens=.8)
    # eye, running lights, turrets, cargo claws below
    A('eyeb', B(prism([(-4.2, 57.3), (4.2, 57.3), (3.4, 58.8), (-3.4, 58.8)], -1.4, .9), .2), smooth=18); A('eye', B(box((0, 58.6, -.2), (5.6, .8, .75)), .1), tag='eye')
    for i, y in enumerate(np.linspace(38, -48, 12)): w = float(np.interp(y, [-55, -42, -20, 6, 28, 44], [16, 21, 25, 23, 17.5, 11])); (y > 24 or y < -34) and A(f'run{i}', B(box((w + .1, y, .1), (.35, 3.4, .5), (0, 0, np.interp(y, [-50, -34, 24, 44], [-.45, -.3, .35, .4])))), mir=True, tag='glow')
    for i in range(7): A(f'dl{i}', box((5.2, 30 - i * 9.5, float(np.interp(30 - i * 9.5, [-27, -5, 10, 30], [11.6, 13.4, 13.5, 11.2])) + .0), (.4, 3.2, .4)), mir=True, tag='glow')
    for i, (x, y, z) in enumerate(((13, 14, 8.8), (15, -14, 9.4), (9, 33, -8.6), (14, -24, -9.6))): s = np.sign(z); A(f'tb{i}', B(move(revolve([(2.2, -.6), (2.2, .6), (1.6, 1.4), (0, 1.5)], 8, 'z'), (x, y, z), rotm(0 if s > 0 else math.pi, 0, 0)), .08), mir=True, smooth=25); A(f'tg{i}', merge(*[tube([(x + d, y, z + s * .9), (x + d, y + 5, z + s * 1.4)], [.26, .18], 6) for d in (-.5, .5)]), mir=True, tag='bare', dens=.6)
    greeble(M, ('hull', 'wing'), 150, 3.2, 2, lambda x, y: y > -52 and not (17 < x < 36 and -14 < y < 34), name='gb'); greeble(M, ('deck0', 'deck1', 'deck2', 'deck3'), 60, 2.4, 3, name='gb2', zs=(1,)); return M
def acc(S):
    t = S['top']; t.poly([(26, -8), (30, -4), (30, 40), (26, 40)], k='accent'); t.poly([(31.2, -3), (32.2, -2), (32.2, 40), (31.2, 40)], k='accent'); S['side'].poly([(-46, -12), (-42, -12), (-34, 12), (-38, 12)], k='accent')
    for y in range(-40, 50, 9): t.poly([(14, y), (15.6, y), (15.6, y + .4), (14, y + .4)], k='light')
def more(M, K, T):
    sh = M.pmask('shaft', 'rib', 'drone'); solid(T, sh, '1c1a1b', .6, .4); d = np.full(M.mask.shape, 9., np.float32)
    for c, yaw in BAYS: a = yaw * math.pi / 180; n = np.array([math.cos(a), math.sin(a), 0]); q = T['q'] * 6; near = np.linalg.norm(q - np.array(c), axis=-1) < 14; d = np.where(near, np.minimum(d, (np.array(c) - q) @ n / 11.5), d)
    T['emit'] = np.where(sh[..., None], RED * (clamp(d) ** 2 * 7 + .15)[..., None], T['emit'])
def pts():
    r = {}
    for i, (c, yaw) in enumerate(BAYS): r[f'bay_{i * 2 + 1}'] = (c,); r[f'bay_{i * 2 + 2}'] = ((-c[0], c[1], c[2]),)
    for i, (x, z) in enumerate(((7.2, .8), (17.5, .6))): r[f'engine_{i * 2 + 1}'] = ((x, -61, z),); r[f'engine_{i * 2 + 2}'] = ((-x, -61, z),)
    return r
if __name__ == '__main__': run('hive', build, lambda M: paint_enemy(M, auto_boards(M, 6.5, .10, True, 3, acc), scale=6., glow=20, extra=more), pts, [((95, 130, 32), (0, 6, 0), 42), ((-80, -140, 45), (0, -6, 0), 42), ((95, 48, 6), (22, 8, 1), 42), ((40, 120, -45), (0, 5, 0), 42)], size=2048, ao=36, dist=20)
