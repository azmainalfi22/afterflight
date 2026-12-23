"""Melbourne: the MCG, Arts Centre spire, Eureka Tower, Bolte Bridge."""
import math
import numpy as np
from kit import cuts, frame, lerp, lin, rot, smooth, unit
from common import run
import bridge as br, tex as T

WHITE, STEEL = '#dfe3e4', '#9aa3a8'

def mcg(k):
    x, z = k.site.at(-37.81998, 144.98340); A, B = 86., 73.5; t = np.linspace(0, 2 * math.pi, 40, False); f = max(k.site.h(x + a * math.cos(q), z + a * math.sin(q)) for q in t for a in (0, 40, 70, 88)) + .6; n = 96; a = np.arange(n + 1) * 2 * math.pi / n
    with k.at((x, f, z), frame(98)), k.named('mcg'):
        k.site_(0, 0, 146); k.point('mcg', (0, 20, 0))
        E = lambda o, y, a=a: np.stack([(A + o) * np.cos(a), 0 * a + y, (B + o) * np.sin(a)], 1); per = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(E(30, 0), axis=0), axis=1))]); per *= 16 * round(per[-1] / 16) / per[-1]
        ring = lambda m, p, q, col='#ffffff', a=a, per=per, **o: k.grid(m, np.stack([E(*p, a), E(*q, a)], 1), uv=np.stack(np.broadcast_arrays(per[:, None], np.array([[0, math.hypot(q[0] - p[0], q[1] - p[1])]])), -1).reshape(-1, 2), col=col, sm=30, **o)          # faces the field
        g = E(0, .02, np.arange(64) * 2 * math.pi / 64); r = np.array([.0, .35, .7, 1.]); V = np.concatenate([g * [s, 1, s] + [0, 0, 0] for s in r]); F = [[i * 64 + j, i * 64 + (j + 1) % 64, (i + 1) * 64 + (j + 1) % 64, (i + 1) * 64 + j] for i in range(3) for j in range(64)]; k.add('oval', V, F, uv=np.stack([V[:, 0] / (2 * A) + .5, -V[:, 2] / (2 * B) + .5], 1))
        ring('concrete', (0, 0), (5, 0), '#7c8a58'); ring('paint', (5, 0), (5.1, 1.2), '#dfe7ea'); ring('concrete', (5.1, 1.2), (8, 1.4), '#8b8c88')
        for p, q in (((8, 1.4), (31, 11.4)), ((29, 14.6), (42, 23.6)), ((38, 27), (54, 40.5))): ring('seats', p, q)
        for p, q, c in (((31, 11.4), (31, 13.6), '#3a3f44'), ((29, 13.4), (29, 14.6), '#e2e2dc'), ((42, 23.6), (42, 26), '#30353a'), ((38, 25.6), (38, 27), '#e2e2dc'), ((54, 40.5), (54, 44.5), '#4a5055')): ring('paint', p, q, c)
        for p, q in (((29, 13.4), (34, 13.4)), ((38, 25.6), (44, 25.6))): k.grid('concrete', np.stack([E(*p), E(*q)], 1), col='#8d8f8c', flip=True)
        out = lambda m, p, q, col, i: k.grid(m, np.stack([E(*p, i * 2 * math.pi / n), E(*q, i * 2 * math.pi / n)], 1), uv=np.stack(np.broadcast_arrays((per[i % n] + per[-1] * (i // n))[:, None], np.array([[p[1], q[1]]])), -1).reshape(-1, 2), col=col, sm=30, flip=True)
        si, ni = np.arange(-2, 51), np.arange(50, 95); low = -9.
        for i, m, c in ((si, 'concrete', '#b9a288'), (ni, 'curtain', '#ffffff')):                      # Great Southern Stand on the +z side, the glazed newer stand opposite
            for p, q, mm, cc in (((55, low), (55, 9), m, c), ((55, 9), (57, 9), 'concrete', '#c9c4b8'), ((57, 9), (57, 11), 'concrete', '#d8d4c8'), ((57, 11), (55, 11), 'concrete', '#c9c4b8'), ((55, 11), (55, 22), m, c), ((55, 22), (57, 22), 'concrete', '#c9c4b8'), ((57, 22), (57, 24), 'concrete', '#d8d4c8'), ((57, 24), (55, 24), 'concrete', '#c9c4b8'), ((55, 24), (55, 44.5), m, c)): out(mm, p, q, cc, i)
        # roof: a thin folded sheet hung from radial trusses, its front edge glazed
        up = lambda o, y, s: E(o, y + s * (np.arange(n + 1) % 2) * 1.3)
        for m, p, q, c in (('paint', (57, 45), (30, 41.8), '#d3d8da'), ('curtain', (30, 41.8), (21, 41.2), '#e8f2f6')):
            top = np.stack([up(*p, 1), up(*q, 1)], 1); k.grid(m, top, col=c, flip=True); k.grid(m, top - [0, .35, 0], col=c, flip=False)
        i = np.arange(0, n, 2); R0, R1, R2 = E(57, 44.2)[i], E(39, 47.8)[i], E(21.5, 41.4)[i]; k.strut(R0, R1, .5, .7, (0, 1, 0), WHITE); k.strut(R1, R2, .45, .6, (0, 1, 0), WHITE); m1 = E(48, 43.8)[i]; k.strut(m1, R1, .3, .3, (0, 1, 0), WHITE); k.strut(E(30, 42.4)[i], R1, .3, .3, (0, 1, 0), WHITE); k.strut(E(39, 43)[i], R1, .35, .35, (1, 0, 0), WHITE); k.strut(E(39, 47.8), np.roll(E(39, 47.8), -1, 0), .4, .4, (0, 1, 0), WHITE); k.strut(E(21.3, 41.2), np.roll(E(21.3, 41.2), -1, 0), .5, .8, (0, 1, 0), WHITE)
        k.strut(E(55.6, -6)[i], E(56.4, 44.5)[i], .9, 1.2, (0, 1, 0), '#c8c4b8')                             # columns round the outside
        k.lamp(E(22, 40.6)[::2], '#fff6e4', .35, 40, 0, .6)
        for s in (-1, 1):                                                                         # goals
            for w, h in ((-3.2, 15), (3.2, 15), (-9.6, 10), (9.6, 10)): k.strut([[s * A * .955, 0, w]], [[s * A * .955, h, w]], .3, .3, (1, 0, 0), '#f4f4f4')
        for d in (-1, 1): k.box('screen', (d * (A + 43), 27.5, -13), (d * (A + 42), 39.5, 13), faces='x' if d > 0 else 'X', uv='box'); k.box('paint', (d * (A + 44.5), 26.5, -14), (d * (A + 43), 40.5, 14), col='#20262a')
        for q in (28, 90, 152, 208, 270, 332):                                                         # six light towers leaning over the stands
            c, s = math.cos(math.radians(q)), math.sin(math.radians(q)); P = np.array([(A + 62) * c, 0, (B + 62) * s]); d = unit([-P[0], 0, -P[2]]); R = np.array([d, [0, 1, 0], np.cross(d, [0, 1, 0])]).T
            with k.at(P, R):
                k.lathe('paint', [(2.5, low - 4), (2.2, 10), (1.5, 45), (1.1, 66)], 12, col='#c9cdd0'); tilt = math.radians(-24); Rz = np.array([[math.cos(tilt), -math.sin(tilt), 0], [math.sin(tilt), math.cos(tilt), 0], [0, 0, 1]])
                with k.at((1.4, 73, 0), Rz):
                    w = lambda y: 7.6 * math.sqrt(max(.12, 1 - (y / 12.8) ** 2)); ys = cuts(-11, 11, 9)
                    for y in ys: k.strut([[0, y, -w(y)]], [[0, y, w(y)]], .3, .5, (0, 1, 0), '#aeb4b8'); zz = np.linspace(-w(y) + .7, w(y) - .7, max(3, int(w(y) * .95))); k.boxes('paint', np.stack([0 * zz + .55, 0 * zz + y, zz], 1), (.6, 1.5, 1.35), col='#3a3f44'); k.lamp(np.stack([0 * zz + 1.1, 0 * zz + y, zz], 1), '#f3f7ff', .82, 150, 0, 1.)
                    for zz in (-3, 0, 3): k.strut([[-.4, -11, zz]], [[-.4, 11, zz]], .35, .35, (1, 0, 0), '#aeb4b8')
                k.flood([3, 74, 0], [math.hypot(P[0], P[2]) - 10, -74, 0], '#f1f6ff', 1.35, 62, 120); k.block([0, 38, 0], [3, 48, 3]); k.lamp([[0, 87, 0]], '#ff2a18', .6, 90, q / 360 + .01, .5)
        for i in range(16): q = (i + .5) * math.pi / 8; k.block([(A + 38) * math.cos(q), 18, (B + 38) * math.sin(q)], [18, 28, 28], math.atan2((A + 32) * math.cos(q), (B + 32) * math.sin(q)) - math.pi / 2 + 0.)

def spire(k):
    x, z = k.site.at(-37.82150, 144.96850); g = k.site.h(x, z)
    with k.at((x, g, z), rot(.35)), k.named('spire'):
        k.site_(0, 0, 30); k.point('spire', (0, 90, 0))
        k.lathe('concrete', [(27, -9), (27, 8.6), (28, 8.6), (28, 10.4), (0, 11.6)], 48, col='#a8967f', sm=30); k.lathe('curtain', [(27.15, 2), (27.15, 7.6)], 48, uvr=26.74)
        n = 20; H = np.concatenate([cuts(11.2, 46, 12), cuts(46, 118, 20)[1:]]); rad = lambda y: 1.5 + 23.5 * np.exp(-(y - 11.2) / 10.5) + 3.3 * (1 - smooth(20, 118, y)); m = lambda y: np.where(y < 46, n, n // 2)
        node = lambda y, i, n: np.stack([rad(y) * np.cos((i) * 2 * math.pi / n), 0 * i + y, rad(y) * np.sin((i) * 2 * math.pi / n)], 1); c = '#e9edf0'
        for j, (a, b) in enumerate(zip(H[:-1], H[1:])):
            q = n if b <= 46 else n // 2; i = np.arange(q) + .5 * (j % 2); w = .34 if b <= 46 else .26; k.strut(node(a, i, q), node(b, i + .5, q), w, w, (0, 1, 0), c); k.strut(node(a, i, q), node(b, i - .5, q), w, w, (0, 1, 0), c); k.strut(node(b, i + .5, q), node(b, i + 1.5, q), w * .8, w * .8, (0, 1, 0), c)
            if b <= 46: k.strut(node(a, i, q) * [.9, 1, .9] - [0, 1.5, 0], node(b, i + .5, q) * [.9, 1, .9] - [0, 1.5, 0], .2, .2, (0, 1, 0), c); k.strut(node(a, i, q) * [.9, 1, .9] - [0, 1.5, 0], node(b, i - .5, q) * [.9, 1, .9] - [0, 1.5, 0], .2, .2, (0, 1, 0), c)
        k.tube('paint', [[0, 40, 0], [0, 118, 0]], .7, 8, '#cfd5d8'); k.lathe('metal', [(1.3, 116), (1.1, 124), (.8, 124.4), (.65, 140), (.4, 140.4), (.12, 162)], 10, col='#e3c27a')
        k.lamp([[0, 162.4, 0]], '#ff2a18', .7, 130, .2, .5); a = np.arange(8) * math.pi / 4
        for q in a: d = np.array([math.cos(q), 0, math.sin(q)]); k.flood(d * 25 + [0, 12.5, 0], -d + [0, .35, 0], '#7c8cff', 1.5, 60, 18); k.flood(d * 7 + [0, 30, 0], -d * .12 + [0, 1, 0], '#b77cff', 1.2, 24, 34); k.flood(d * 5 + [0, 74, 0], -d * .1 + [0, 1, 0], '#8aa8ff', 1.2, 22, 34)
        k.lamp(np.stack([26.5 * np.cos(a), 0 * a + 11.6, 26.5 * np.sin(a)], 1), '#b0b8ff', .3, 20); k.block([0, 2, 0], [27, 10, 27]); k.block([0, 24, 0], [11, 14, 11]); k.block([0, 78, 0], [4, 44, 4]); k.block([0, 140, 0], [1.2, 22, 1.2])

def eureka(k):
    x, z = k.site.at(-37.82155, 144.96450); g = min(k.site.h(x + a, z + b) for a in (-20, 20) for b in (-20, 20))
    with k.at((x, g, z), rot(math.radians(17))), k.named('eureka'):
        k.site_(0, 0, 32); k.point('eureka', (0, 200, 0))
        cham = lambda a, b, c: [(-a + c, -b), (a - c, -b), (a, -b + c), (a, b - c), (a - c, b), (-a + c, b), (-a, b - c), (-a, -b + c)]
        k.prism('concrete', cham(23, 23, 3), -6, 14, step=9, col='#b8b6b0', topcol='#77787a'); k.prism('curtain', cham(23.2, 23.2, 3), 2, 13, top=False)
        k.prism('eureka', cham(12.5, 21.5, 2.5), 14, 262, step=16, topcol='#8a8f92', topmat='concrete')                       # the tall slab
        for sx, h, w, l in ((-1, 238, 7.2, 17.5), (1, 212, 7.2, 18.5)):                                 # wings of different heights, their ends cut on a slant
            r = np.array([(sx * 12, -l), (sx * (12 + w), -l + 6), (sx * (12 + w), l - 6), (sx * 12, l)]); k.prism('eureka', r, 14, h, step=16, topcol='#8a8f92', topmat='concrete')
            for s in (-1, 1): k.box('paint', (sx * (12 + w) - .5, 14, s * (l - 6) - .5), (sx * (12 + w) + .5, h + 5, s * (l - 6) + .5), col='#f1f3f3', step=60)
        k.prism('gold', cham(12.9, 21.9, 2.5), 262, 291, step=10, topmat='concrete', topcol='#8a7a50'); k.loft('gold', [[(-9, 291, -14), (-9, 291, 16), (9, 291, 16), (9, 291, -14)], [(-9, 300.3, -9), (-9, 296, 16), (9, 296, 16), (9, 300.3, -9)]], cap=(False, True))
        for s in (-1, 1):
            for a in (-10, 10): k.box('paint', (a - .45, 14, s * 21.5 - .5), (a + .45, 262, s * 21.5 + .5), col='#f1f3f3', step=60)
        k.box('paint', (-1.1, 150, 21.4), (1.1, 292, 22.15), col='#b3201c', step=40); k.box('paint', (-1.1, 170, -22.15), (1.1, 292, -21.4), col='#b3201c', step=40)
        k.strut([[0, 296, 0]], [[0, 309, 0]], .5, .5, (1, 0, 0), '#d8dcde'); k.lamp([[0, 309.5, 0], [-12, 292, 21], [12, 292, -21]], '#ff2a18', .8, 150, [[.41], [.41], [.41]], .5)
        for s in (-1, 1): k.flood([0, 258, s * 34], (0, .8, -s), '#ffcf70', 1.1, 60, 24); k.flood([s * 28, 258, 0], (-s, .8, 0), '#ffcf70', 1.1, 60, 24)
        k.block([0, 150, 0], [13, 152, 22]); k.block([0, 110, 0], [19.5, 128, 17]); k.block([0, 4, 0], [23, 11, 23])

def bolte(k):
    path = [(-2846, -76), (-2838, -150), (-2786, -340), (-2734, -536), (-2662, -790), (-2641, -870)]
    with k.bend(path) as E, k.named('bolte'):
        k.point('bolte', (272, 40, 0)); c = 272.; L = 173.; y = lambda s: 3.5 + 27.5 * (1 - np.abs((np.asarray(s, float) - c) / np.where(np.asarray(s) < c, c + 8, E - c + 8)) ** 1.9); g0, g1 = k.ground(0, 0) + .9, k.ground(E, 0) + .9; prof = lambda s: np.maximum(y(s), lerp(g0, g1, np.asarray(s) / E)); piers = np.array([c - L - 72, c - L, c, c + L, c + L + 72, c + L + 140, c + L + 208])
        s = np.unique(np.concatenate([np.arange(0, E, 10), piers, [E]])); Y = prof(s)
        for z0, z1 in ((-19, -1.2), (1.2, 19)):
            br.deck(k, s, Y, z0, z1, 1., sidecol='#b9bcba', under=False); d = np.array([min(abs(v - p) for p in piers[1:4]) for v in s]); dep = 3.4 + 6.2 * np.clip(1 - d / (L / 2), 0, 1) ** 2; dep = np.minimum(dep, np.maximum(1.2, Y - 1.5)); zc = (z0 + z1) / 2
            R = [np.array([[a, b - 1, z0 + .2], [a, b - 2, zc - 5.4], [a, b - q, zc - 4.4], [a, b - q, zc + 4.4], [a, b - 2, zc + 5.4], [a, b - 1, z1 - .2]]) for a, b, q in zip(s, Y, dep + 1)]; k.loft('concrete', [r[::-1] for r in R], col='#c4c6c2', sm=20)
            for z in (z0, z1): br.parapet(k, s, Y, z, 1.1, .4, 'concrete', '#d2d3ce')
            for p in piers: b = k.ground(p, zc); b = min(b, 0) - 8 if b < 3 else b - 5; t = prof(p) - (10 if p in piers[1:4] else 4); w = 3.2 if p in piers[1:4] else 1.7; k.loft('concrete', [[(p - w, q, zc - 4.6), (p - w, q, zc + 4.6), (p + w, q, zc + 4.6), (p + w, q, zc - 4.6)] for q in cuts(b, max(t, b + 1), 3)], cap=(False, False), col='#c4c6c2')
        for z in (-26.5, 26.5):                                                                         # the two free-standing towers
            sec = lambda y, q: np.array([(a, y, z + b) for a, b in ((q, -q * .62), (1.3, -q * .62), (1.3, -q * .2), (-1.3, -q * .2), (-1.3, -q * .62), (-q, -q * .62), (-q, q * .62), (-1.3, q * .62), (-1.3, q * .2), (1.3, q * .2), (1.3, q * .62), (q, q * .62))]) + [c, 0, 0]
            k.loft('concrete', [sec(a, lerp(5.6, 3.7, smooth(0, 140, a))) for a in cuts(-8, 140, 14)], cap=(False, True), col='#d3d6d5'); k.prism('concrete', [(c - 9, z - 7), (c + 9, z - 7), (c + 9, z + 7), (c - 9, z + 7)], -8, 3.6, step=8, col='#a9aba6')
            k.lamp([[c, 141, z]], '#ff2a18', .8, 150, .7, .5); k.block([c, 68, z], [5.5, 74, 4]); w = -np.sign(z)
            for a in (-14, 14): k.flood([c + a, 5, z - w * 6], (-a * .75, 14, w * 4), '#8fb4ff', 1.4, 30, 40); k.flood([c + a, 36, z + w * 5], (-a * .5, 16, -w * 3), '#8fb4ff', 1.2, 30, 40)
        k.box('concrete', (c - 13, -8, -20), (c + 13, 3, 20), 10, col='#a9aba6'); q = np.arange(12, E, 34.); a = np.stack([q, prof(q), 0 * q], 1); k.strut(a, a + [0, 11, 0], .26, .26, (1, 0, 0), STEEL)
        for w in (-1, 1): k.strut(a + [0, 11, 0], a + [0, 11.6, 3 * w], .18, .18, (1, 0, 0), STEEL); k.lamp(a + [0, 11.4, 3 * w], '#ffcf8a', .42, 55)
        for v in a: k.flood(v + [0, 11, 0], (0, -1, 0), '#ffc98a', .5, 80, 13)
        br.along(k, s, Y - 2.2, 19.5, 3.4, step=80)
        for p in piers[1:]: k.block([p, prof(p) / 2 - 2, 0], [3, max(2, prof(p) / 2 - 1), 15])
        P = [k.w([v, 0, 0]) for v in np.linspace(0, E, 6)]; k.bridges += [dict(name='bolte', a=[round(a[0]), round(a[2])], b=[round(b[0]), round(b[2])], width=30) for a, b in zip(P[:-1], P[1:])]

def build(k):
    k.mat('oval', (1, 1), tex='oval', grime=.4); k.mat('seats', (16, 13.6), tex='seats'); k.mat('curtain', (12, 12), tex='curtain', facade=[8, 3, .7, .3], bump=.6); k.mat('eureka', (12, 13.2), tex='eureka', facade=[6, 4, .36, .5], bump=.5); k.mat('gold', (12, 13.2), tex='gold', facade=[6, 4, .35, 1], bump=.5, grime=.4); k.mat('screen', (26, 12), tex='screen', facade=[1, 1, 1, .5], lum=5., rough=.3)
    mcg(k); spire(k); eureka(k); bolte(k)
def screen():
    u, v = T.uv(128, 256); n = T.noise(128, 256, 2, 20, 5); g = .10 + .12 * (v > .82) + .4 * (np.abs(u - .22) < .13) * (np.abs(v - .45) < .16) + .4 * (np.abs(u - .78) < .13) * (np.abs(v - .45) < .16) + .3 * (np.abs(v - .16) < .05) * (np.abs(u - .5) < .4); return dict(color=T.webp(np.dstack([g * .5, g * .8, g])), glow=T.webp(T.rgb(np.clip(g * (1 + .1 * n), 0, 1))))
TEX = dict(oval=T.oval, seats=T.seats, curtain=lambda: T.facade(.95, .97, '#aab4b8', (.06, .10, .11), 8, 3, n=256, rough=(.4, .07), metal=(.6, .45), seed=5), eureka=lambda: T.facade(.93, .80, '#e4e9ea', (.035, .10, .17), 6, 4, rough=(.5, .07), metal=(.1, .7), seed=6, sp_h=.1), gold=lambda: T.facade(.95, .95, '#7d5c1f', (.80, .50, .12), 6, 4, rough=(.4, .13), metal=(1, 1), seed=7, vary=.12), screen=screen)
M, S, U, B = (1706, 14, -225), (396, 12, -56), (44, 15, -50), (-2786, 0, -340); near = lambda c, *d: tuple(a + b for a, b in zip(c, d))
SHOTS = dict(mcg=dict(eye=near(M, -210, 150, 230), look=near(M, 0, 10, 0), fov=55, ground=(1706, -225, 420), sun=(40, 330)), mcgin=dict(eye=near(M, 0, 40, 95), look=near(M, 0, 12, -40), fov=70, ground=(1706, -225, 420), sun=(40, 330)), spire=dict(eye=near(S, -120, 60, 130), look=near(S, 0, 66, 0), fov=62, ground=(396, -56, 300), sun=(40, 250)), crown=dict(eye=near(U, 90, 330, 120), look=near(U, 0, 262, 0), fov=50, sun=(35, 110)), eureka=dict(eye=near(U, 180, 170, 260), look=near(U, 0, 150, 0), fov=58, ground=(44, -50, 300), sun=(35, 110)), bolte=dict(eye=near(B, 330, 60, 330), look=near(B, 0, 45, 0), fov=60, ground=(-2786, -340, 600), sun=(35, 110)))
if __name__ == '__main__': run('melbourne', build, SHOTS, TEX)
