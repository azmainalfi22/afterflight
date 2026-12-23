"""The small ones: missile, launcher vehicle, meteor. python small.py missile|sam|meteor [all|clay] [norender]"""
from enemy import *
from common_parts import missile_mesh, wheel
which = sys.argv.pop(1)
def b_missile():
    M = Model('missile', 9); M.add('body', missile_mesh(3.0, .0875, 18), smooth=30); M.add('seeker', move(revolve([(0, .035), (.024, .022), (.034, 0)], 14, 'y'), (0, 1.472, 0)), tag='seek', smooth=60); M.add('fire', move(revolve([(.05, 0), (0, .02)], 14, 'y', flip=True), (0, -1.40, 0)), tag='hot'); return M
def p_missile(M):
    st = dict(base='c9cdcf', plate='b9bdc0', bare='8b8f92', grime='3a3632', rough=.38, metal=.15); y = M.P[..., 1]
    def ex(M, K, T):
        b = M.pmask('body'); band = lambda a, w, c: np.where((b & (np.abs(y - a) < w))[..., None], hexc(c), T['base']); T['base'] = band(1.02, .025, 'c99a1e'); T['base'] = band(-.15, .02, '7a4a22'); T['base'] = band(.55, .006, '2a2a2c'); T['base'] = band(-.55, .006, '2a2a2c'); T['base'] = np.where((b & (y > 1.20))[..., None], hexc('54585b'), T['base']); T['base'] = np.where((b & (y < -1.42))[..., None], hexc('2a2624'), T['base']); solid(T, M.pmask('seek'), '14100c', .06, .6, 0)
    return paint_enemy(M, None, st, ex, scale=.35)
def b_sam():
    M = Model('sam', 10); M.reach = 8; A = M.add; B = lambda m, w=.035, s=1: bevelled(m, w, s, 22)
    A('chassis', B(closed_hull([(5.2, [(-1.1, .95), (1.1, .95), (1.3, 1.45), (-1.3, 1.45)]), (4.4, [(-1.35, .75), (1.35, .75), (1.45, 1.75), (-1.45, 1.75)]), (-4.9, [(-1.35, .75), (1.35, .75), (1.45, 1.7), (-1.45, 1.7)]), (-5.2, [(-1.2, .95), (1.2, .95), (1.3, 1.5), (-1.3, 1.5)])])), smooth=18); A('cab', B(closed_hull([(5.05, [(-1.2, 1.5), (1.2, 1.5), (1.05, 1.75), (-1.05, 1.75)]), (4.3, [(-1.42, 1.5), (1.42, 1.5), (1.1, 2.75), (-1.1, 2.75)]), (2.7, [(-1.42, 1.5), (1.42, 1.5), (1.1, 2.85), (-1.1, 2.85)]), (2.4, [(-1.4, 1.5), (1.4, 1.5), (1.1, 2.5), (-1.1, 2.5)])])), smooth=18); A('eye', grid(np.array([[(x, 4.98 - (z - 1.8) * .72 + .05, z) for x in (-.85, 0, .85)] for z in (2.02, 2.22)])), tag='eye', dens=2)
    for i, y in enumerate((3.7, 2.1, -1.6, -3.1, -4.5)): t, r = wheel(.62, .46, 20); A(f'tyre{i}', move(t, (1.35, y, .62)), mir=True, tag='tyre', smooth=30, dens=.7); A(f'rim{i}', move(r, (1.35, y, .62)), mir=True, tag='bare', smooth=30, dens=.7)
    A('fend', merge(*[B(box((1.35, y, 1.42), (.62, l, .10)), .02) for y, l in ((2.9, 3.3), (-3.05, 4.6))]), mir=True, smooth=18); A('deck', B(box((0, 1.0, 1.95), (2.2, 2.2, .55)), .05), smooth=18); [A(f'jack{i}', merge(rod_((1.55, y, 1.2), (1.75, y, .12), .09), B(box((1.75, y, .06), (.5, .5, .10)), .02)), mir=True, tag='bare') for i, y in enumerate((.6, -.35))]
    a = 38 * math.pi / 180; M.node('launcher', (0, -3.9, 1.9), axis=(1, 0, 0)); R = rotm(a, 0, 0); pv = np.array([0, -3.9, 1.9]); L = lambda m: move(m, pv, R); A('frame', L(B(box((0, 2.3, .05), (2.1, 5.0, .22)), .03)), node='launcher', smooth=18)
    for i, x in enumerate((-.62, .62)):
        for j, z in enumerate((.62, 1.70)): n = f'can{i}{j}'; A(n, L(B(box((x, 2.3, z), (1.08, 5.4, .98)), .05)), node='launcher', smooth=18); A(n + 'r', L(merge(*[B(box((x, 2.3 + d, z), (1.16, .16, 1.06)), .02) for d in (-2.2, -.7, .8, 2.3)])), node='launcher', tag='bare', smooth=18); A(n + 'g', L(box((x, 5.02, z), (.80, .05, .70))), node='launcher', tag='glow' if (i + j) % 2 else 'dark')
    for x in (-.8, .8): A(f'ram{x}', rod_((x, -1.0, 1.7), (x, -2.2, 3.3), .10), tag='bare')
    M.node('radar', (0, 1.0, 2.2)); A('rmast', merge(rod_((0, 1.0, 2.1), (0, 1.0, 3.5), .16)), node='radar', tag='bare'); A('rface', B(move(box((0, 0, 0), (2.2, .22, 1.35)), (0, 1.1, 4.0), rotm(-.25, 0, 0)), .04), node='radar', smooth=18); A('rgl', move(box((0, .13, 0), (1.7, .03, .06)), (0, 1.1, 4.0), rotm(-.25, 0, 0)), node='radar', tag='glow'); [A(f'lt{i}', box((1.46, y, 1.55), (.04, .5, .07)), mir=True, tag='glow') for i, y in enumerate((3.3, -.9, -4.4))]
    A('whip', tube([(-1.1, 2.6, 2.8), (-1.2, 2.3, 5.2)], [.025, .012], 5), tag='bare'); greeble(M, ('chassis', 'cab', 'deck'), 26, .45, 3, name='gb', zs=(1,), high=.5); return M
def rod_(a, b, r): return tube([a, b], r, 10)
def p_sam(M): return paint_enemy(M, auto_boards(M, 1.0, .012, True, 8), dict(base='35363a', plate='44454a'), lambda M, K, T: solid(T, M.pmask('tyre'), '141415', .9, 0), scale=1.2, glow=20)
def b_meteor():
    M = Model('meteor', 11); M.reach = 30; bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1.); V = np.array([v.co[:] for v in bm.verts]); F = [[v.index for v in f.verts] for f in bm.faces]; bm.free(); r = np.random.default_rng(5); d = np.ones(len(V))
    for _ in range(26): n = r.normal(size=3); n /= np.linalg.norm(n); d = np.minimum(d, r.uniform(.74, .93) / np.maximum(V @ n, 1e-3) * 1.0 + (V @ n < .3) * 9)       # flat broken faces
    d = d + (fbm(V, 1.6, 4) - .5) * .34 + (fbm(V, 6., 3) - .5) * .07
    for _ in range(9): n = r.normal(size=3); n /= np.linalg.norm(n); a = r.uniform(.18, .42); t = np.linalg.norm(V - n, axis=1) / a; d += np.where(t < 1, -(1 - t ** 2) * a * .34, 0) + np.exp(-((t - 1.05) / .16) ** 2) * a * .09
    M.add('rock', (V * d[:, None] * 10.5 * [1.08, 1., .9], F, None), smooth=60); return M
def p_meteor(M):
    q = M.P.astype(np.float32); u = q / 10; log('paint'); a, b, c = fbm(u, 2.2, 5), fbm(u + 7, 6., 4), fbm(u + 3, 26., 3); k = np.abs(fbm(u + 11, 2.6, 4) - .5); cr = clamp(1 - k / .018) * clamp((a - .40) * 8); base = lerp(hexc('2b2725'), hexc('6e6259'), clamp((a - .3) * 1.8)[..., None]) * (.65 + b * .7)[..., None] * (.8 + c * .4)[..., None]; base = mix(base, hexc('0f0c0b'), clamp((1 - M.ao) * 1.2)); h = (a - .5) * .9 + (b - .5) * .30 + (c - .5) * .07 - cr * .10
    T = dict(base=base, rough=.86 - b * .2, metal=clamp((b - .62) * 4) * .5, height=h.astype(np.float32), emit=(cr ** 1.5)[..., None] * np.array([1., .24, .04]) * 26); return pack_tex(M, T, emit=30)
if which == 'missile': run('missile', b_missile, p_missile, lambda: {'nozzle': ((0, -1.5, 0),)}, [((1.6, 2.4, .8), (0, 0, 0), 50), ((-1.6, -2.4, .8), (0, 0, 0), 50)], size=512, ao=48, dist=.4, margin=.006)
if which == 'sam': run('sam', b_sam, p_sam, lambda: {'muzzle': ((0, .6, 5.6),), 'light_t': ((0, 1, 4.8),)}, [((9, 10, 6), (0, 0, 2), 45), ((-8, -10, 5), (0, 0, 2), 45)], size=1024, ao=40, dist=2.5)
if which == 'meteor': run('meteor', b_meteor, p_meteor, dict, [((26, 20, 10), (0, 0, 0), 45), ((-22, -20, -8), (0, 0, 0), 45)], size=1024, ao=32, dist=6, margin=.006)
