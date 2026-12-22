"""Viper: the fleet's unmanned fighter. 15.5 m long, forward-swept wings, a dorsal intake where a cockpit would be, one red eye."""
from enemy import *
from common_parts import missile_mesh
def sec(y, w, zt, zb, zm=0.): return y, [(0, zt), (w * .34, zm + (zt - zm) * .94), (w * .74, zm + (zt - zm) * .44), (w, zm), (w * .80, zm + (zb - zm) * .55), (w * .40, zb), (0, zb)]
def rear(q, y): return ([(x, y, z) for x, z in q], [list(range(len(q)))], None)
def build():
    M = Model('viper', 3); A = M.add; U = (0, 0, 1); B = lambda m, w=.022, s=1: bevelled(m, w, s, 25)
    A('hull', B(hull([sec(7.62, .02, -.16, -.20, -.18), sec(7.3, .15, -.06, -.29, -.17), sec(6.3, .40, .15, -.42, -.13), sec(5.0, .64, .40, -.52, -.07), sec(3.2, .88, .66, -.62, 0), sec(1.0, 1.12, .80, -.74, .04), sec(-1.8, 1.34, .82, -.80, .06), sec(-4.4, 1.34, .72, -.66, .06), sec(-6.2, 1.22, .50, -.44, .04), sec(-6.9, 1.16, .40, -.34, .03)])), mir=True, smooth=22)
    A('tail', rear(sec(-6.88, 1.16, .40, -.34, .03)[1], -6.88), mir=True, tag='dark'); A('nose', (np.array([(0, 7.60, -.155), (.02, 7.61, -.18), (0, 7.60, -.205), (-.02, 7.61, -.18), (0, 7.75, -.19)]), [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]], None), tag='bare')
    # dorsal intake with a red throat
    fr = lambda y, x, z0, z1, k=.8: [(-x, y, z0), (-x * k, y, z1), (x * k, y, z1), (x, y, z0)]
    A('scoop', B(grid(np.array([fr(-5.6, .60, .40, .62), fr(-3.6, .74, .55, 1.02), fr(-1.2, .78, .60, 1.26), fr(1.15, .72, .62, 1.30), fr(1.75, .66, .66, 1.24)]), cap=(True, False)), .02), smooth=22); A('lip', B(grid(np.array([fr(1.75, .66, .66, 1.24), fr(1.83, .60, .70, 1.18), fr(1.70, .54, .72, 1.12), fr(.6, .46, .74, 1.02)]))), tag='bare', smooth=25); A('duct', grid(np.array([fr(1.70, .54, .715, 1.12), fr(.3, .40, .74, 1.0)])), tag='dark', dens=.6, inside=True); A('throat', (np.array(fr(.35, .42, .735, 1.01)), [[0, 1, 2, 3]], None), tag='glow'); A('ramp', B(prism([(2.9, .60), (1.0, .72), (1.0, .50), (2.9, .50)], -.50, .50, 'yz'), .015), smooth=22)
    for x in (-.2, .2): A(f'split{x}', B(box((x, 1.45, .92), (.03, .55, .44)), .006), tag='bare')
    # strakes and forward-swept wings with an aileron on the trailing edge
    A('strake', blade([((.46, 5.6, -.10), (.46, 2.0, -.10), .05, U), ((.98, 3.2, .0), (.98, .4, .02), .12, U), ((1.45, 1.1, .05), (1.45, -.6, .05), .10, U)]), mir=True, smooth=15)
    W = lambda x: (np.interp(x, [1.0, 1.9, 5.05, 5.32], [-.35, -.15, 2.15, 2.0]), np.interp(x, [1.0, 1.9, 5.05, 5.32], [-5.1, -4.2, .55, 1.0]), .05 - (x - 1) * .03, np.interp(x, [1.0, 5.32], [.24, .05])); hy = lambda x: W(x)[1] + .24 * (W(x)[0] - W(x)[1]) ** .8 * 1.05
    P = lambda x, y: (x, y, W(x)[2]); xs = (1.0, 1.9, 2.2, 3.4, 4.6, 5.05, 5.32); A('wing', blade([(P(x, W(x)[0]), P(x, hy(x) if 2.1 < x < 4.7 else W(x)[1]), W(x)[3], (.03, 0, 1)) for x in (1.0, 1.9, 2.18)], ridge=.36), mir=True, smooth=15); A('wing2', blade([(P(x, W(x)[0]), P(x, hy(x)), W(x)[3], (.03, 0, 1)) for x in (2.18, 3.4, 4.62)], ridge=.45), mir=True, smooth=15); A('wing3', blade([(P(x, W(x)[0]), P(x, W(x)[1]), W(x)[3], (.03, 0, 1)) for x in (4.62, 5.05, 5.32)], ridge=.36), mir=True, smooth=15)
    h0, h1 = np.array(P(2.22, hy(2.22))), np.array(P(4.58, hy(4.58))); M.node('aileron', (h0 + h1) / 2, mir=True, axis=h1 - h0); A('aileron', blade([(P(x, hy(x) - .03), P(x, W(x)[1]), W(x)[3] * .72, (.03, 0, 1)) for x in (2.22, 3.4, 4.58)], ridge=.12), node='aileron', mir=True, smooth=15)
    # canards, canted all-moving fins, small belly fins
    M.node('elevon', (.85, 3.05, .05), mir=True, axis=(-1, 0, 0)); A('canard', blade([((.80, 3.75, .05), (.80, 2.45, .05), .09, U), ((2.35, 2.65, .10), (2.35, 2.15, .10), .025, U)]), node='elevon', mir=True, smooth=15)
    c = 38 * math.pi / 180; d = np.array([math.sin(c), 0, math.cos(c)]); n = (math.cos(c), 0, -math.sin(c)); o = np.array([1.05, 0, .30]); F = lambda k, y: tuple(o + d * k + [0, y, 0]); M.node('rudder', np.array(F(0, -5.4)), mir=True, axis=d); A('fin', blade([(F(0, -4.1), F(0, -6.5), .15, n), (F(1.3, -5.0), F(1.3, -7.0), .09, n), (F(2.3, -6.3), F(2.3, -7.5), .03, n)]), node='rudder', mir=True, smooth=15); A('finbase', B(box((1.05, -5.3, .30), (.26, 2.7, .22), (0, .66, 0)), .03), mir=True, smooth=22)
    A('vent', blade([((.90, -4.4, -.45), (.90, -6.3, -.40), .10, (.7, 0, .7)), ((1.55, -5.7, -1.15), (1.55, -6.7, -1.12), .03, (.7, 0, .7))]), mir=True, smooth=15)
    # flat nozzles
    q = lambda y, x, z: [(.56 - x, y, .02 - z), (.56 - x, y, .02 + z), (.56 + x, y, .02 + z), (.56 + x, y, .02 - z)]; A('noz', B(grid(np.array([q(-6.8, .50, .36), q(-7.5, .46, .27), q(-7.52, .42, .22), q(-7.0, .40, .22)]), close=True), .012), mir=True, tag='bare', smooth=25); A('fire', (np.array(q(-7.05, .41, .225)), [[0, 1, 2, 3]], None), mir=True, tag='hot', dens=1.4)
    for s in (1, -1): A(f'flap{s}', B(prism([(-7.2, s * .20), (-7.2, s * .30), (-7.62, s * .25), (-7.95, s * .16), (-7.95, s * .14)][::s], .56 - .40, .56 + .40, 'yz'), .008), mir=True, tag='bare', smooth=25)
    # the eye, brow light, vents, guns
    A('socket', B(move(revolve([(.27, .0), (.27, .10), (.20, .16), (.17, .12)], 12, 'y'), (0, 6.55, -.40), rotm(-.35, 0, 0)), .008), tag='bare', smooth=30); A('eye', move(sphere((0, 0, 0), (.185, .16, .185), 16, 10), (0, 6.64, -.42)), tag='eye', dens=2, smooth=60)
    brow = np.array([(.07, 7.02, .025), (.30, 6.20, .125), (.33, 6.12, .085), (.095, 7.02, -.01)]) + [.006, .008, .012]; A('brow', (brow, [[0, 1, 2, 3]], None), mir=True, tag='eye', dens=2)
    for i, y in enumerate((-2.2, -2.75, -3.3)): A(f'gill{i}', B(box((.96, y, .53), (.05, .34, .16), (0, -.88, .25)), .006), mir=True, tag='glow', dens=1.3)
    A('strip', grid(np.array([[(1.36, -1.0 - i * .8, .085), (1.36, -1.0 - i * .8, .045)] for i in range(4)]) + np.array([[[.0, 0, 0]]] * 4)), mir=True, tag='glow'); A('gunh', B(box((.66, 3.9, -.38), (.20, 1.5, .18)), .02), mir=True, smooth=22); A('gun', tube([(.66, 4.5, -.38), (.66, 5.35, -.38)], [.045, .035], 8), mir=True, tag='bare'); A('spine', B(prism([(-1.8, 1.20), (-4.2, .98), (-6.6, .52), (-6.6, .40), (-1.8, .8)], -.10, .10, 'yz'), .015), smooth=22)
    for i, (x, y) in enumerate(((2.35, -.9), (3.5, .2))): z = W(x)[2]; A(f'pyl{i}', B(box((x, y - .3, z - .17), (.07, 1.1, .22)), .008), mir=True); A(f'mis{i}', move(missile_mesh(2.7, .085, 8, lod=True), (x, y, z - .36)), mir=True, tag='store', dens=.6, smooth=30)
    greeble(M, ('hull',), 46, .34, 5, lambda x, y: -5.8 < y < 4.5 and x > .3, name='gb'); return M
def acc(S):
    t = S['top']; t.poly([(3.9, -1.9), (4.35, -2.2), (4.35, .8), (3.9, .8)], k='accent'); t.poly([(4.5, -2.3), (4.65, -2.4), (4.65, .8), (4.5, .8)], k='accent'); t.poly([(0, -5.4), (.5, -4.7), (.5, -4.4), (0, -5.0)], k='accent'); S['side'].poly([(4.9, -1), (5.5, -1), (7.2, 2), (6.6, 2)], k='accent')
def more(M, K, T): s = M.pmask('store'); solid(T, s, '55585b', .45, .4); T['base'] = np.where((s & (M.P[..., 1] % 1.35 > 1.22))[..., None], hexc('8a1c14'), T['base'])
def pts():
    r = {'gun': ((0, 5.6, -.38),), 'light_t': ((0, -6.6, .55),)}
    for f, k in ((1, 'r'), (-1, 'l')): r.update({f'nozzle_{k}': ((.56 * f, -7.75, .02),), f'tip_{k}': ((5.32 * f, 1.4, -.08),), f'light_{k}': ((5.3 * f, 1.9, -.08),)})
    for i, (x, y) in enumerate(((2.35, -.9), (-2.35, -.9), (3.5, .2), (-3.5, .2))): r[f'pylon_{i + 1}'] = ((x, y, -.42),)
    return r
if __name__ == '__main__': run('viper', build, lambda M: paint_enemy(M, auto_boards(M, 1.15, .012, True, 9, acc), extra=more), pts, [((9, 15, 5.5), (0, .8, 0), 45), ((-7, -15, 5.5), (0, -.5, 0), 42), ((0, 0, 26), (0, 0, 0), 46), ((2.6, 11.5, -1.2), (0, 4, 0), 45)], size=2048, ao=36, lod=dict(name='viper_lod', tris=1300, skip=('mis0', 'mis1', 'fire', 'duct', 'split-0.2', 'split0.2'), size=512))
