"""Manta: a flat, wide minelayer, 27 m across. Curled wing tips, a spear for a tail, and three glowing bays along each trailing edge."""
from enemy import *
def build():
    M = Model('manta', 2); A = M.add; U = (0, 0, 1); B = lambda m, w=.05: bevelled(m, w, 2, 34)
    sec = lambda y, w, zt, zb, zm: (y, [(0, zt), (w * .42, zt * .88 + zm * .12), (w * .82, zt * .40 + zm * .60), (w, zm), (w * .72, zb * .70 + zm * .30), (w * .34, zb), (0, zb * .96)])
    A('hull', B(hull([sec(7.2, .25, .10, -.22, -.05), sec(6.6, 1.05, .34, -.50, -.05), sec(4.6, 2.0, .92, -.92, .02), sec(1.6, 2.7, 1.42, -1.16, .10), sec(-2.2, 2.6, 1.36, -1.06, .16), sec(-5.6, 1.9, .98, -.74, .20), sec(-7.4, 1.35, .66, -.46, .20)]), .04), mir=True, smooth=18)
    A('spine', B(hull([(3.6, [(0, 1.05), (.16, 1.02), (.34, .80)]), (1.8, [(0, 1.98), (.17, 1.88), (.50, 1.26)]), (-3.6, [(0, 1.86), (.18, 1.76), (.52, 1.10)]), (-7.2, [(0, .98), (.14, .92), (.36, .58)])]), .03), mir=True, smooth=18)
    A('wing', B(blade([((1.9, 4.9, .05), (1.9, -5.6, .16), 1.30, U), ((4.6, 3.5, .12), (4.6, -4.9, .20), .98, (-.05, 0, 1)), ((7.6, 1.2, .42), (7.6, -4.3, .44), .66, (-.14, 0, 1)), ((10.4, -1.9, 1.06), (10.4, -4.9, 1.02), .38, (-.36, 0, 1)), ((12.4, -4.6, 2.2), (12.3, -6.6, 2.1), .20, (-.8, 0, 1)), ((13.0, -7.4, 3.9), (12.9, -8.3, 3.8), .04, (-1, 0, .5))]), .02), mir=True, smooth=14)
    # the lobes in front, curling inwards round the eye
    A('lobe', B(closed_hull([(y, [(x - w, z - w * .7), (x + w * .8, z - w * .8), (x + w, z + w * .3), (x + w * .2, z + w), (x - w * .8, z + w * .6)]) for y, x, z, w in ((4.2, 2.05, -.02, .62), (6.2, 2.42, -.10, .50), (8.2, 2.30, -.22, .36), (9.7, 1.70, -.34, .20), (10.6, 1.0, -.42, .03))]), .03), mir=True, smooth=18)
    A('lobeg', closed_hull([(y, [(x - .05, z - .07), (x + .05, z - .07), (x + .05, z + .07), (x - .05, z + .07)]) for y, x, z in ((5.0, 1.70, .02), (6.4, 1.92, -.05), (8.2, 1.93, -.18), (9.4, 1.56, -.30))]), mir=True, tag='glow', dens=1.6)
    A('eye', (np.array([(0, 7.12, .13), (.55, 6.88, .22), (1.18, 6.02, .30), (1.26, 5.96, .12), (.6, 6.90, .02), (0, 7.20, -.02)]) + [0, .05, .03], [[0, 1, 4, 5], [1, 2, 3, 4]], None), mir=True, tag='eye', dens=2.4)
    # three bays along the trailing edge: a dark collar, and what it is about to let go glowing inside
    for i, (x, y, z, r) in enumerate(((3.55, -5.35, .16, .82), (5.75, -4.85, .28, .70), (7.85, -4.55, .47, .56))):
        o = (x, y, z); A(f'bay{i}', B(move(revolve([(r * .62, 1.6), (r * 1.06, .75), (r * 1.10, -.10), (r * .92, -.34), (r * .80, -.20), (r * .74, .30)], 16, 'y'), o), .015), mir=True, tag='bare', smooth=30)
        A(f'bayg{i}', move(sphere((0, .16, 0), (r * .74, r * .60, r * .74), 14, 8), o), mir=True, tag='core', smooth=60, dens=1.6)
        A(f'vane{i}', B(blade([((x, y + 2.0, z + r * .8), (x, y - .1, z + r * .9), .12, (1, 0, 0)), ((x + .12, y + .7, z + r * 1.9), (x + .12, y - .5, z + r * 1.8), .03, (1, 0, 0))]), .01), mir=True, smooth=16)
    A('rib0', B(blade([((3.2, 3.6, .66), (3.2, -3.4, .72), .34, (1, 0, 0)), ((3.3, 2.4, 1.02), (3.3, -3.8, 1.08), .10, (1, 0, 0))]), .015), mir=True, smooth=16); A('ribg', box((3.62, -.4, .66), (.12, 4.6, .10), (0, .10, .02)), mir=True, tag='glow', dens=1.3)
    for i in range(4): A(f'gill{i}', box((1.28 + i * .10, 3.6 - i * .95, .98 + i * .10), (.72, .17, .07), (.22, .42, .30)), mir=True, tag='glow', dens=1.5)
    A('noz', B(closed_hull([(y, [(-w, z - h), (w, z - h), (w * 1.12, z), (w, z + h), (-w, z + h), (-w * 1.12, z)]) for y, w, z, h in ((-6.4, 1.15, .22, .46), (-8.0, 1.02, .22, .36), (-8.25, .92, .22, .29), (-7.9, .84, .22, .23))], cap=(True, False)), .02), mir=False, tag='bare', smooth=20)
    A('fire', closed_hull([(y, [(-w, .22 - h), (w, .22 - h), (w * 1.1, .22), (w, .22 + h), (-w, .22 + h), (-w * 1.1, .22)]) for y, w, h in ((-7.95, .84, .23), (-7.6, .30, .08))], cap=(False, True)), mir=False, tag='hot', dens=1.4)
    # the tail: a jointed spear with a fork
    for i, (y, w) in enumerate(((-8.1, .34), (-10.6, .27), (-12.9, .20))): A(f'tail{i}', B(closed_hull([(y + .1, [(-w, .72), (0, .72 + w * 1.1), (w, .72), (0, .72 - w * .9)]), (y - 1.1, [(-w * 1.15, .74), (0, .74 + w * 1.4), (w * 1.15, .74), (0, .74 - w)]), (y - 2.35, [(-w * .55, .76), (0, .76 + w * .6), (w * .55, .76), (0, .76 - w * .5)])]), .02), mir=False, smooth=18)
    A('taily', B(closed_hull([(-5.0, [(-.20, .84), (0, 1.22), (.20, .84), (0, .60)]), (-8.4, [(-.26, .70), (0, .98), (.26, .70), (0, .50)])]), .02), mir=False, smooth=18); A('fork', B(blade([((.06, -14.6, .78), (.06, -16.6, .78), .16, U), ((1.35, -16.6, .60), (1.30, -17.8, .60), .08, U), ((1.9, -18.6, .5), (1.86, -18.9, .5), .02, U)]), .01), mir=True, smooth=16)
    A('keel', B(blade([((0, 2.2, -.95), (0, -4.6, -.80), .30, (1, 0, 0)), ((0, -.6, -2.0), (0, -4.9, -1.7), .06, (1, 0, 0))]), .02), mir=False, smooth=16); greeble(M, ('hull', 'wing'), 34, .8, 3, name='gb') if 'greeble' in globals() else None; return M
def acc(S):
    t = S['top']; t.poly([(5.2, -1.2), (6.0, -1.0), (6.0, 3.6), (5.2, 3.9)], k='accent'); t.poly([(8.6, 1.4), (9.0, 1.7), (9.0, 3.8), (8.6, 3.7)], k='accent')
def more(M, K, T):
    q = M.P.astype(np.float32); c = M.pmask('core'); v = np.abs(fbm(q * 1.4 + 3, 2.2, 3) - .5); T['emit'] = np.where(c[..., None], np.array([1., .10, .20]) * (16 + 46 * clamp(1 - v / .12) ** 2)[..., None], T['emit']); solid(T, c, '30060a', .4, 0, 0) if False else None
def pts(): return {'tip_l': ((-13.0, -7.9, 3.8),), 'tip_r': ((13.0, -7.9, 3.8),)}
if __name__ == '__main__': run('manta', build, lambda M: paint_enemy(M, auto_boards(M, 1.5, .022, True, 11, acc), scale=1.7, glow=22, extra=more), pts, [((15, 21, 8), (0, -1, 0), 45), ((-10, -24, 7), (0, -4, 0), 45), ((0, -2, 34), (0, -3, 0), 50), ((6, 22, -6), (0, 0, 0), 45)], size=1024, ao=40, dist=2.2)
