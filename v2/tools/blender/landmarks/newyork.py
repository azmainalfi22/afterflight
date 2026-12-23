"""New York: Empire State, Chrysler, Times Square, One World Trade Center, Statue of Liberty and the three East River bridges."""
import math
import numpy as np, shapely
from kit import cuts, frame, lerp, lin, rot, smooth, unit
from common import run
from liberty import liberty
from eastriver import world_trade, rivers
import bridge as br, tex as T

LIME, BRICK, STEEL = '#d2c8b4', '#c9c6be', '#d7dcde'
GRID = 119.                                                                       # compass bearing of the cross streets

# ---------------------------------------------------------------- Empire State Building
def bays(hx, hz, cx=0., px=0., cz=0., pz=0.):
    """Rectangle whose long faces push out by px over +-cx and whose ends sink in by pz over +-cz."""
    p = [(-hx, -hz)] + ([(-cx, -hz), (-cx, -hz - px), (cx, -hz - px), (cx, -hz)] if px else []) + [(hx, -hz)] + ([(hx, -cz), (hx - pz, -cz), (hx - pz, cz), (hx, cz)] if pz else []) + [(hx, hz)] + ([(cx, hz), (cx, hz + px), (-cx, hz + px), (-cx, hz)] if px else []) + [(-hx, hz)] + ([(-hx, cz), (-hx + pz, cz), (-hx + pz, -cz), (-hx, -cz)] if pz else []); return p

def empire(k):
    x, z = k.site.at(40.74844, -73.98566); g = k.site.h(x, z) - .6
    with k.at((x, g, z), frame(GRID)), k.named('empire'):
        k.site_(0, 0, 70); k.point('empire', (0, 250, 0))
        for p, a, b, st in ((bays(64.6, 28.5), -4, 25, 12), (bays(47, 25.5, 30, 1.5, 7, 3), 25, 76, 14), (bays(42, 23.8, 27, 1.4, 7, 3), 76, 98, 12), (bays(35.5, 22.6, 23, 1.3, 6, 3), 98, 112, 12), (bays(28.6, 20.2, 16.5, 1.8, 5.4, 3), 112, 269, 12), (bays(26.2, 18.6, 14.5, 1.6, 5, 2.6), 269, 295, 7), (bays(22.6, 16.4, 12, 1.4, 4.4, 2), 295, 309, 6), (bays(18.6, 13.4), 309, 320, 6)): k.prism('empire', p, a, b, step=st, col=LIME, topmat='concrete', topcol='#9c968a')
        for p, y in ((bays(47, 25.5), 76), (bays(28.6, 20.2), 269), (bays(26.2, 18.6), 295), (bays(22.6, 16.4), 309), (bays(18.6, 13.4), 320)): k.prism('concrete', np.array(p) * 1.004, y - 1.2, y + 1.1, col='#ddd5c4', topcol='#a39c8f')
        for s in (-1, 1):                                                              # stepped shoulders of the lower tower
            for hx, y in ((9, 60), (6, 50)): k.box('empire', (s * 47, 25, -14), (s * (47 + hx), y - (9 - hx) * 2, 14), 12, col=LIME, faces='xXzZ'); k.box('concrete', (s * 47, y - (9 - hx) * 2, -14), (s * (47 + hx), y - (9 - hx) * 2 + .8, 14), col='#9c968a')
        # the mooring mast: a glazed drum held by four winged buttresses, then the cone and the antenna
        k.prism('empire', bays(12.5, 10), 320, 327, step=5, col=LIME, topmat='concrete', topcol='#9c968a'); k.lathe('glowbar', [(5.3, 327), (5.3, 366)], 16, col='#dfe6ee', uvr=5.093)
        for q in range(4):
            with k.at((0, 0, 0), rot(q * math.pi / 2 + math.pi / 4)):
                for w, o, y in ((1.5, 9.4, 336), (1.35, 8.2, 346), (1.2, 7.1, 357), (1.05, 6.2, 366)): k.box('metal', (4.4, 327, -w), (o, y, w), 7, col=STEEL)
        k.lathe('metal', [(5.6, 366), (7.0, 367), (7.0, 369.4), (6.4, 369.6), (6.4, 373), (6.7, 373.2), (6.7, 374.2), (5.2, 375), (4.2, 378.2), (2.4, 380.6), (1.7, 381.4), (1.6, 384)], 24, col=STEEL, sm=30); k.lathe('glowbar', [(6.46, 370), (6.46, 372.7)], 24, col='#ffffff', uvr=6.111)
        k.lathe('paint', [(1.5, 384), (1.5, 397), (1.05, 397.4), (1.05, 414), (.7, 414.4), (.6, 430), (.28, 430.4), (.12, 443.2)], 10, col='#c9ced2', cap=(False, True)); k.boxes('paint', [[0, v, 0] for v in (388, 392, 401, 405, 409, 418, 423)], (3.4, .5, 3.4), col='#b9bfc4')
        k.lamp([[0, 443.6, 0]], '#ff2616', .9, 260, .15, .6); k.lamp([[0, 397.5, 1.8], [0, 414.5, -1.4], [18, 321.5, 13], [-18, 321.5, -13]], '#ff2616', .5, 110, .65, .5)
        W = '#f6f3ff'
        for sx in (-1, 1):                                                             # the crown, white tonight
            for zz in (-10, 0, 10): k.flood([sx * 36, 266, zz], (-.30, 1, 0) if sx > 0 else (.30, 1, 0), W, 1.7, 40, 26); k.flood([sx * 27, 296, zz * .8], (-sx * .45, 1, 0), W, 1.6, 48, 16)
            for xx in (-20, -8, 8, 20): k.flood([xx, 266, sx * 29], (0, 1, -sx * .30), W, 1.7, 40, 26); k.flood([xx * .8, 296, sx * 22], (0, 1, -sx * .45), W, 1.6, 48, 16)
            for a in (-1, 1): k.flood([sx * 12, 321, a * 10], (-sx * .35, 1, -a * .28), W, 3.0, 30, 26); k.flood([sx * 9, 368, a * 9], (-sx * .75, 1, -a * .75), W, 2.2, 46, 14)
            k.flood([sx * 2.6, 382, sx * 2.6], (-sx * .05, 1, -sx * .05), '#cfd8ff', 1.6, 16, 26); k.flood([sx * 75, 12, 0], (-1 * sx, .8, 0), '#ffdcae', .35, 50, 40)
            for xx in (-34, 0, 34): k.flood([xx, 26, sx * 34], (0, 1, -sx * .22), '#ffe0b8', .5, 34, 40)
        for a, b, hx, hz in ((-4, 25, 64.6, 28.5), (25, 76, 48, 27), (76, 112, 42, 25), (112, 295, 28.6, 22), (295, 327, 22, 16), (327, 384, 7, 7), (384, 443, 1.4, 1.4)): k.block([0, (a + b) / 2, 0], [hx, (b - a) / 2, hz])

# ---------------------------------------------------------------- Chrysler Building
def chrysler(k):
    x, z = k.site.at(40.75162, -73.97548); g = k.site.h(x, z) - .6; DARK = '#8d8b88'
    with k.at((x, g, z), frame(GRID)), k.named('chrysler'):
        k.site_(0, 0, 40); k.point('chrysler', (0, 230, 0))
        for hx, hz, a, b, st in ((30, 26, -4, 18, 12), (28, 24.5, 18, 62, 14), (24, 22, 62, 78, 12), (20.5, 20, 78, 96, 12), (17.6, 17.6, 96, 226, 13), (16.4, 16.4, 226, 236, 6)): k.prism('empire', bays(hx, hz, hx * .52, .9, hz * .52, -.9) if a >= 96 and b < 230 else bays(hx, hz), a, b, step=st, col=BRICK, topmat='concrete', topcol='#85827c')
        for y, h in ((96, 17.8), (112, 17.75), (222, 17.8)): k.prism('paint', bays(h, h, h * .52, .95, h * .52, -.95), y, y + 1.5, col=DARK, topcol=DARK)
        for a in (-1, 1):
            for b in (-1, 1):                                                          # radiator caps at the 31st floor, eagles at the 61st
                with k.at((a * 17.6, 98, b * 17.6), rot(math.atan2(-b, a))): k.lathe('metal', [(0.05, 0), (1.5, .5), (1.9, 1.8), (1.4, 3), (.4, 3.8), (.05, 4.4)], 10, col=STEEL); k.beam('metal', [[-.4, 2.4, 0], [-.4, 2.4, 0]], [[-1.6, 5, 3.2], [-1.6, 5, -3.2]], .35, 1.5, (0, 1, 0), STEEL)
                for turn in (-.42, .42):
                    with k.at((a * 16.4, 232.4, b * 16.4), rot(math.atan2(-b, a) + turn)):
                        sec = lambda x, y, w, h: [(x, y - h, w), (x, y - h, -w), (x, y + h * .5, -w * .9), (x, y + h, 0), (x, y + h * .5, w * .9)]; k.loft('metal', [sec(-1.5, 0, 1.5, 1.6), sec(1.2, .1, 1.35, 1.5), sec(3.2, .5, .95, 1.15), sec(4.5, 1.0, .72, .9), sec(5.4, 1.15, .62, .72), sec(6.2, .75, .3, .42), sec(6.6, .1, .08, .16)], cap=(False, True), col=STEEL, sm=40)
                        for s in (-1, 1): k.beam('metal', [[-1.2, .8, s * 1.5]], [[2.6, -.9, s * 1.7]], .3, 1.9, (0, 1, 0), STEEL)
        A = [16.4, 14.7, 12.9, 10.9, 8.8, 6.6, 4.5]; AP = [255, 261.5, 267.6, 273.2, 278.4, 283, 287.4]; nw = [11, 11, 9, 9, 7, 5, 3]; u = np.sin(np.linspace(-1, 1, 19) * math.pi / 2)
        for i, (a, ap, n) in enumerate(zip(A, AP, nw)):
            h = a * 1.22; arch = lambda s, v=u: np.stack([a * s * v, ap - h + h * s * np.sqrt(np.maximum(0, 1 - np.abs(v) ** 2.15))], 1); prof = np.concatenate([[[-a, max(234, ap - h - 9)]], arch(1), [[a, max(234, ap - h - 9)]]])
            for q in range(2):
                with k.at((0, 0, 0), rot(q * math.pi / 2)):
                    X = np.array([a, a * .5, 0, -a * .5, -a]); P = np.stack([np.stack([np.full(len(prof), v), prof[:, 1], prof[:, 0]], 1) for v in X], 1); k.grid('metal', P, col=STEEL, sm=40, flip=True)
                    for d in (1, -1):
                        f = np.stack([np.full(len(prof), d * a), prof[:, 1], prof[:, 0]], 1); k.poly('metal', f if d > 0 else f[::-1], col='#c3c9cc'); e = arch(1.004); k.tube('metal', np.stack([np.full(len(e), d * (a + .12)), e[:, 1], e[:, 0]], 1), .24, 5, STEEL)
                        th = np.linspace(-1, 1, n + 2)[1:-1] * 1.30; tri = []; ray = []
                        for t in th:                                                    # sunburst of triangular windows between this arch and the next
                            c, s = math.sin(t), math.cos(t); rr = lambda f: np.array([f * a * c, ap - h + f * h * max(s, 0) ** .93]); m0, m1 = rr(.74), rr(.955); w = np.array([m1[1] - m0[1], -(m1[0] - m0[0])]); w = w / np.hypot(*w) * a * .108; tri.append([m0 - w, m0 + w, m1]); ray.append((rr(.70), rr(.99)))
                        t3 = np.array(tri); V = np.stack([np.full(t3.shape[:2], d * (a + .14)), t3[..., 1], t3[..., 0]], -1).reshape(-1, 3); k.add('glowbar', V, np.arange(len(V)).reshape(-1, 3), flip=d > 0, uv=np.tile([[.1, .3], [.9, .3], [.5, .9]], (len(t3), 1)) + np.repeat(np.arange(len(t3)), 3)[:, None] * [1, 0], col='#fff4dc')
        star = lambda r, y: np.array([(r * (1 if j % 2 == 0 else .55) * math.cos(-j * math.pi / 4), y, r * (1 if j % 2 == 0 else .55) * math.sin(-j * math.pi / 4)) for j in range(8)]); k.loft('metal', [star(3.6, 281), star(2.7, 288), star(1.7, 296), star(1.0, 305), star(.5, 313), star(.08, 319)], cap=(False, True), col=STEEL)
        k.lamp([[0, 319.4, 0]], '#ff2616', .6, 170, .85, .5)
        for q in range(4):
            c, s = math.cos(q * math.pi / 2), math.sin(q * math.pi / 2)
            for o in (-9, 9): k.flood([c * 21 - s * o, 238, s * 21 + c * o], (-c * .26, 1, -s * .26), '#fff1d6', 1.5, 34, 26); k.flood([c * 24 - s * o, 97, s * 24 + c * o], (-c * .10, 1, -s * .10), '#ffe6c4', .55, 22, 60)
        for a, b, h in ((-4, 62, 28), (62, 96, 22), (96, 238, 17.6), (238, 262, 15), (262, 290, 7), (290, 319, 1.6)): k.block([0, (a + b) / 2, 0], [h, (b - a) / 2, h])

# ---------------------------------------------------------------- Times Square
def times_square(k):
    """Screens hung on the real walls that look onto the square, from 42nd to 48th Street."""
    B = [(h[0] / 10, h[1] / 10, q) for h, r in k.site.map()['b'] for q in getattr(shapely.Polygon(r[0]).buffer(0), 'geoms', [shapely.Polygon(r[0]).buffer(0)]) if q.area > 20]; a, b = np.array([283., -2880.]), np.array([466., -3300.]); L = np.hypot(*(b - a)); d = (b - a) / L; axis = shapely.LineString([a, b]); zone = axis.buffer(95); N = [(lo, hi, p) for lo, hi, p in B if p.intersects(zone) and hi - lo > 6]; tree = shapely.STRtree([p for *_, p in N]); g = np.random.default_rng(6); cell = 0; V, U, box = [], [], []
    def screen(p, q, y0, y1, n, off=.7):
        nonlocal cell
        P, Q = [np.array([v[0] + n[0] * off, v[1] + n[1] * off]) for v in (p, q)]; V.extend([(P[0], y0, P[1]), (Q[0], y0, Q[1]), (Q[0], y1, Q[1]), (P[0], y1, P[1])]); U.extend(np.array([[.01, .01], [.99, .01], [.99, .99], [.01, .99]]) + [cell % 40, cell // 40]); cell += 1; c = (P + Q) / 2; e = unit(Q - P); w = np.hypot(*(Q - P)); box.append(((c[0] - n[0] * .3, (y0 + y1) / 2, c[1] - n[1] * .3), (w + .6, y1 - y0 + .6, .5), np.array([[e[0], 0, n[0]], [0, 1, 0], [e[1], 0, n[1]]])))
        if g.random() < .6: k.flood([c[0] + n[0] * 1.5, (y0 + y1) / 2, c[1] + n[1] * 1.5], (n[0], -.6, n[1]), '#ffd8f0', .3, 70, 16)
    for lo, hi, p in N:
        r = np.array(p.exterior.coords if p.exterior.is_ccw else p.exterior.coords[::-1])
        for s, e in zip(r[:-1], r[1:]):
            w = np.hypot(*(e - s)); 
            if w < 7: continue
            t = (e - s) / w; n = np.array([t[1], -t[0]]); c = (s + e) / 2; f = np.clip((c - a) @ d, 0, L); o = a + d * f - c; D = np.hypot(*o)                       # (x, z) runs clockwise seen from above, so the outside lies on this hand
            if D > 78 or D < 2 or n @ o / D < .30: continue
            base = max(lo, k.site.h(*c) + 5.); see = shapely.LineString([c + n * 1.2, c + n * min(D * .8, 24)])
            front = [N[i][1] for i in tree.query(see, predicate='intersects') if N[i][2] is not p]; base = max([base, *(v + 1 for v in front if v < hi - 8)])                  # above whatever stands in front
            if any(v > base for v in front) or hi - base < 8: continue
            y = base + g.uniform(0, 3); top = min(hi - 1.5, base + g.uniform(34, 92)); m = max(1, int(round(w / g.uniform(13, 26)))); 
            while y < top - 5:
                hgt = min(top - y, g.choice([6, 9, 14, 20, 26])); j = 0
                if top - y - hgt < 4: hgt = top - y
                while j < m: q = min(m - j, int(g.integers(1, 3))); i0, i1 = j / m, (j + q) / m; (g.random() < .92) and screen(*((s + (e - s) * v) for v in ((1 - i0 - .012), (1 - i1 + .012))), y, y + hgt, n); j += q
                y += hgt + g.choice([.6, .8, 2.5])
    k.add('ads', V, np.arange(len(V)).reshape(-1, 4), uv=np.array(U)); c, s, ax = zip(*box); c, s, ax = np.array(c), np.array(s), np.array(ax); k.strut(c - ax[:, :, 1] * s[:, 1:2] / 2, c + ax[:, :, 1] * s[:, 1:2] / 2, s[:, 0], s[:, 2], ax[:, :, 2], '#22252a')
    x, z = 291., -2926.; t = max((hi for lo, hi, p in N if p.distance(shapely.Point(x, z)) < 12), default=110.)                                              # the New Year ball on its mast
    k.strut([[x, t - 2, z]], [[x, t + 36, z]], .7, .7, (1, 0, 0), '#d8dcde'); q = np.linspace(-math.pi / 2, math.pi / 2, 9)
    with k.at((x, t + 27, z)): k.lathe('glowbar', [(max(.05, 2.6 * math.cos(v)), 2.6 * math.sin(v)) for v in q], 16, col='#ffffff', uvr=2.6); k.lamp([[0, 0, 0]], '#fff2ff', 2.4, 26)
    x, z = 447., -3236.
    with k.at((x, k.site.h(x, z), z), frame(26)):                                         # the red glass steps
        for i in range(9): k.box('glowbar', (-8 + i * 1.3, -1, -6), (-6.7 + i * 1.3, 1 + i * .62, 6), col=(.22, .012, .006), faces='xYzZ')
        for s_ in range(-5, 6, 2): k.lamp([[s_, 1.2, 7.5]], '#ff5a3c', .3, 24)
    k.point('timessquare', (365, 60, -3080)); print('   times square:', cell, 'screens'); return cell

def spires(k):
    """Masts and lit tops for midtown towers that the map carries as plain boxes. Heights above the sea, starting inside the map's roofs."""
    R = rot(-math.radians(GRID - 90)); red = lambda p, r=.6, b=.3: k.lamp([p], '#ff2616', r, 180, b, .5)
    def lattice(x, z, y0, y1, r0, r1, n, col, w=.34):
        y = cuts(y0, y1, n); r = lambda v: lerp(r0, r1, (v - y0) / (y1 - y0)); c = [np.array([a, 0, b]) @ R.T for a, b in ((1, 1), (-1, 1), (-1, -1), (1, -1))]; o = np.array([x, 0, z])
        for i in range(4):
            p, q = [np.stack([o + d * r(v) + [0, v, 0] for v in y]) for d in (c[i], c[(i + 1) % 4])]; k.strut(p[:-1], p[1:], w * 1.4, w * 1.4, (1, 0, 0), col); k.strut(p[1:], q[1:], w, w, (0, 1, 0), col); e = np.arange(n) % 2 == 0; k.strut(np.where(e[:, None], p[:-1], q[:-1]), np.where(e[:, None], q[1:], p[1:]), w, w, (0, 1, 0), col)
    with k.named('spires'):
        for (x, z), prof, col in (((438, -2842), [(2.6, 272), (2.2, 300), (1.5, 330), (.8, 360), (.12, 384)], '#dfe7ec'), ((973, -2559), [(3.4, 412), (2.4, 420), (1.2, 434), (.12, 446)], '#e2e6e8'), ((-9, -2903), [(1.7, 242), (1.3, 280), (.7, 312), (.12, 331)], '#d8dcde')):
            with k.at((x, 0, z)): k.lathe('paint', prof, 8, col=col)
            red([x, prof[-1][1] + .6, z], .7, (x % 7) / 7 + .01); lattice(x, z, prof[0][1], prof[-2][1], prof[0][0] * 1.9, prof[-2][0] * 1.4, 12, col, .26)
            for a in range(3): d = np.array([math.cos(a * 2.1), 0, math.sin(a * 2.1)]); k.flood(np.array([x, prof[0][1] + 3, z]) + d * 17, [-d[0] * .30, 1, -d[2] * .30], '#b8d4ff', 3.2, 26, 45)
        lattice(360, -2891, 260, 330, 4.2, 1.6, 14, '#c9cdd0', .4); lattice(360, -2891, 330, 358, .9, .5, 7, '#c9cdd0', .3); red([360, 359, -2891], .7, .62); red([360, 331, -2889], .5, .62)
        for i in range(4):                                                             # the four lit frames round the foot of the 4 Times Square mast
            with k.at((360, 262, -2891), R @ rot(i * math.pi / 2)): k.box('glowbar', (15.8, 1, -8), (16.4, 13, 8), col=[(.25, .55, 1.), (.9, .3, 1.), (1., .35, .25), (.3, 1., .8)][i], faces='xXzZ'); k.strut([[8, 0, -7], [8, 0, 7]], [[15.8, 7, -7], [15.8, 7, 7]], .4, .4, (0, 1, 0), '#8c9296')
        with k.at((973, 0, -2559), R):
            for q in range(4):
                with k.at((0, 0, 0), rot(q * math.pi / 2)): [k.box('glowbar', (11.7, 386 + abs(j) * 4, j * 5.2 - .22), (12.1, 414, j * 5.2 + .22), col=(.20, .25, .34), faces='XzZ') for j in range(-2, 3)]                       # fins of light at the top of One Vanderbilt
def build(k):
    k.mat('empire', (7.6, 14.9), tex='empire', facade=[4, 4, .36, .55], bump=.8); k.mat('glowbar', (1, 1), tex='glowbar', facade=[1, 1, 1, 2], lum=5.5, grime=0); k.mat('ads', (1, 1), tex='ads', facade=[-1, 4, 1, 0], lum=3.2, grime=0)
    k.mat('wtc', (12, 16), tex='wtc', facade=[8, 4, .32, .15], lum=1., bump=.4)
    k.mat('patina', (12, 12), tex='patina', bump=.8, grime=.7)
    empire(k); chrysler(k); times_square(k); spires(k); liberty(k); world_trade(k); rivers(k)
def glowbar(): u, v = T.uv(64, 64); f = np.clip(np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)) / .05, 0, 1); return dict(color=T.webp(T.rgb(.35 + .5 * f)), glow=T.webp(T.rgb(.25 + .75 * f)))
TEX = dict(wtc=lambda: T.facade(.96, .90, '#aab6bd', (.09, .14, .17), 8, 4, rough=(.35, .05), metal=(.6, .8), seed=63, depth=1.), patina=T.patina, ads=T.screens, glowbar=glowbar, empire=lambda: T.facade(.62, .52, '#ffffff', (.05, .06, .07), 4, 4, spandrel='#6d6f70', sp_h=.1, rough=(.8, .1), metal=(0, .4), seed=61, depth=3))
near = lambda c, *d: tuple(a + b for a, b in zip(c, d))
L_ = (-4597.5, 4.6, 4534.9); E_, C_, Q_ = (366, 14, -2053), (1225, 13, -2407), (365, 15, -3080); la = lambda *p: tuple(np.array(L_) + frame(149) @ np.array(p, float))
def riv(A, b, t): return lambda *p: tuple(np.array([A[0], 0, A[1]]) + frame(b) @ (np.array(p, float) + [t, 0, 0]))
BK, MN, WB, WT = riv((-1132, 2080), 136.3, 865), riv((-367, 1786), 157., 844), riv((953, 1607), 111.8, 596), (-1972, 4, 1921)
SHOTS = dict(wtc=dict(eye=near(WT, 330, 190, 380), look=near(WT, 0, 265, 0), fov=68, ground=(-1972, 1921, 300), sun=(35, 140)), brooklyn=dict(eye=BK(-60, 34, 190), look=BK(-190, 48, 0), fov=62, ground=(-600, 2660, 700), sun=(35, 230)), bkwalk=dict(eye=BK(-120, 49, 0), look=BK(-243, 60, 0), fov=66, sun=(45, 60)), bkend=dict(eye=BK(-560, 70, 150), look=BK(-520, 15, 0), fov=62, ground=(-900, 2300, 500), sun=(35, 230)), manhattan=dict(eye=MN(60, 40, 260), look=MN(180, 48, 0), fov=62, ground=(-60, 2500, 700), sun=(35, 240)), williamsburg=dict(eye=WB(60, 50, 280), look=WB(200, 48, 0), fov=62, ground=(1500, 1800, 800), sun=(35, 200)), liberty=dict(eye=la(150, 30, 60), look=la(0, 46, 0), fov=44, ground=(-4597, 4535, 260), sun=(40, 190)), lady=dict(eye=la(54, 62, -10), look=la(0, 71, 1), fov=56, sun=(40, 190)), face=dict(eye=la(15, 82, -6), look=la(0, 80.5, 0), fov=44, sun=(40, 190)), back=dict(eye=la(-46, 75, 36), look=la(0, 69, 0), fov=54, sun=(40, 330)), empire=dict(eye=near(E_, 260, 150, 330), look=near(E_, 0, 200, 0), fov=70, ground=(366, -2053, 400), sun=(35, 140)), mast=dict(eye=near(E_, 90, 350, 110), look=near(E_, 0, 345, 0), fov=56, sun=(35, 140)), chrysler=dict(eye=near(C_, 150, 170, 190), look=near(C_, 0, 165, 0), fov=74, ground=(1225, -2407, 300), sun=(35, 140)), crown=dict(eye=near(C_, 46, 262, 62), look=near(C_, 0, 266, 0), fov=52, sun=(35, 140)), square=dict(eye=(300, 40, -2965), look=(420, 45, -3200), fov=70, ground=(366, -3080, 300), sun=(45, 200)))
if __name__ == '__main__': run('newyork', build, SHOTS, TEX)
