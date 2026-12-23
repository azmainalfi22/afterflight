"""San Francisco: Golden Gate Bridge, Bay Bridge (west spans), Transamerica Pyramid, Salesforce, Sutro and Coit towers."""
import math
import numpy as np
from kit import cuts, frame, lerp, lin, rot, smooth, unit
from common import run
import bridge as br, tex as T

ORANGE, SILVER, CREAM = '#c03f2c', '#a9b0b2', '#d9d3c4'

def deco(hx, hz, y, n=1., x=0., z=0., g=0.):
    """A leg section with stepped corners and a shallow flute down the long faces."""
    a, b, w = hx - n, hz - n, hx * .30; p = [(hx, -b), (hx, b), (a, b), (a, hz), (w, hz), (w, hz - g), (-w, hz - g), (-w, hz), (-a, hz), (-a, b), (-hx, b), (-hx, -b), (-a, -b), (-a, -hz), (-w, -hz), (-w, -hz + g), (w, -hz + g), (w, -hz), (a, -hz), (a, -b)]; p = np.array(p[::-1]); return np.stack([p[:, 0] + x, np.full(len(p), float(y)), p[:, 1] + z], 1)

def spans(k, name, pts, width):
    P = [k.w([x, 0, z]) for x, z in pts]; k.bridges += [dict(name=name, a=[round(a[0]), round(a[2])], b=[round(b[0]), round(b[2])], width=width) for a, b in zip(P[:-1], P[1:])]

# ---------------------------------------------------------------- Golden Gate
def gate_tower(k, x, foot):
    lv = [(66, 8.1, 5.2), (109, 7.5, 4.75), (148, 6.7, 4.2), (182, 5.9, 3.6), (212, 5.2, 3.1), (226, 4.6, 2.7)]
    for s in (-1, 1):
        z = 13.7 * s; R = [deco(8.4, 5.5, 12, 1.2, x, z)]
        for i, (y, hx, hz) in enumerate(lv): y0 = 12 if i == 0 else lv[i - 1][0]; R += [deco(hx, hz, y0 + (0 if i == 0 else .01), .95, x, z, .45)] + [deco(hx, hz, v, .95, x, z, .45) for v in cuts(y0, y, 3)[1:]]
        k.loft('paint', R, col=ORANGE, cap=(False, True)); k.loft('paint', [deco(3.4, 1.9, 226, .4, x, z), deco(3.0, 1.7, 229.3, .4, x, z), deco(1.6, 1.2, 230.2, .2, x, z)], col=ORANGE, cap=(False, True))
        k.lamp([[x, 231.6, z]], '#ff2616', .9, 170, .02 if x < 0 else .52, .5); k.block([x, 113, z], [8, 115, 5.2])
    for (y, d, hx, hz) in ((101, 12.5, 5.6, 4.75), (141, 11.0, 5.0, 4.2), (176, 9.5, 4.4, 3.6), (209, 13., 3.9, 3.1)):              # portal struts: fluted panels between stepped brackets
        w = 13.7 - hz + .4; k.box('paint', (x - hx * .62, y - d / 2, -w), (x + hx * .62, y + d / 2, w), col=ORANGE, step=7)
        for i in np.arange(-4, 5): k.box('paint', (x - hx * .62 - .45, y - d * .40, i * w * .19 - .42), (x + hx * .62 + .45, y + d * .40 - abs(i) * .35, i * w * .19 + .42), col=ORANGE, faces='xXyYzZ')
        for j, (e, h) in enumerate(((1.6, 3.0), (3.2, 1.5))):
            for s in (-1, 1): k.box('paint', (x - hx * .5, y - d / 2 - h, s * w), (x + hx * .5, y - d / 2 + .2, s * (w - e)), col=ORANGE)
        k.box('paint', (x - hx * .7, y + d / 2, -w), (x + hx * .7, y + d / 2 + .8, w), col=ORANGE)
        k.block([x, y, 0], [4, d / 2, 11])
    for y0, y1 in ((14, 37), (39, 61)):                                                                 # crossed bracing under the roadway
        for o in (-5.2, 5.2): k.beam('paint', [[x + o, y0, -9.4], [x + o, y0, 9.4]], [[x + o, y1, 9.4], [x + o, y1, -9.4]], 1.5, 1.7, (1, 0, 0), ORANGE); k.beam('paint', [[x + o, y1 + 1, -9.4]], [[x + o, y1 + 1, 9.4]], 1.5, 2.2, (0, 1, 0), ORANGE)
    e = np.arange(28) * 2 * math.pi / 28; el = lambda a, b: np.stack([x + a * np.cos(e), b * np.sin(e)], 1)
    if foot == 'S': k.prism('concrete', el(27, 47), -20, 4.6, holes=[el(23.5, 43.5)], step=12, col='#a79f90'); k.prism('concrete', el(16, 27), -20, 12.5, step=10, col='#b5ac9c')
    else: k.prism('concrete', [(x - 13, -24), (x + 13, -24), (x + 13, 24), (x - 13, 24)], -8, 12.5, step=10, col='#b5ac9c'); k.prism('concrete', [(x - 18, -29), (x + 18, -29), (x + 18, 29), (x - 18, 29)], -8, 5, step=10, col='#a79f90')
    for s in (-1, 1):
        for a in (-1, 1):
            k.flood([x + a * 13, 14, s * 24], [-a * 7, 34, -s * 7], '#ffb860', .85, 30, 42); k.flood([x + a * 14, 72, s * 16], [-a * 3.2, 38, -s * .9], '#ffb860', .95, 20, 48); k.flood([x + a * 13, 134, s * 15], [-a * 2.6, 38, -s * .5], '#ffb860', .55, 18, 46)

def golden_gate(k):
    H = 642.5; low = 78.5; C = br.Suspension(H, 227.6, low, 985.5, 65.5, 10.2); yd = lambda x: np.where(np.abs(x) < H, 75 - 6 * (np.asarray(x, float) / H) ** 2, 69 - (np.abs(x) - H) * .0187); xs = cuts(-985.5, 985.5, 258)
    for x, f in ((-H, 'S'), (H, 'N')): gate_tower(k, x, f)
    P = C.points(60, 18)
    for z in (-13.7, 13.7): br.cable(k, P, z, .62, ORANGE, n=8)
    hx = np.arange(-H + 15.24, H - 8, 15.24); hx = np.concatenate([hx, *(s * np.arange(H + 15.24, 975, 15.24) for s in (-1, 1))])
    for z in (-13.7, 13.7): br.hangers(k, hx, C.y(hx), yd(hx) - .5, z, .2, ORANGE, .9); q = np.stack([hx, C.y(hx), 0 * hx + z], 1); k.strut(q - [.75, 0, 0], q + [.75, 0, 0], 1.6, 1.6, (0, 1, 0), ORANGE)

    def girder(x, y, truss=True, dep=7.6):
        br.deck(k, x[::2] if len(x) % 2 else x, y[::2] if len(x) % 2 else y, -9.6, 9.6, .5, sidecol=ORANGE, step=9.6)
        for s in (-1, 1): br.deck(k, x[::2] if len(x) % 2 else x, (y[::2] if len(x) % 2 else y) + .25, *sorted((s * 9.6, s * 13.2)), .7, mat='concrete', col='#8f8a84', sidecol=ORANGE); br.fence(k, x[::2], y[::2] + .2, s * 13.3, 1.35, ORANGE, 3.81, .13); br.fence(k, x[::2], y[::2] + .2, s * 9.7, .9, ORANGE, 7.62, .13)
        if truss:
            for z in (-13.7, 13.7): br.truss(k, x, y - dep - .4, y - .4, z, .75, .42, ORANGE, 'warren')
            br.crossbeams(k, x, y - 1.3, -13.7, 13.7, .5, 1.9, ORANGE); br.laces(k, x, y - dep - .4, -13.7, 13.7, .4, ORANGE, True)
        q = np.arange(x[0] + 11, x[-1], 45.7); h = np.interp(q, x, y); 
        for i, s in enumerate((-1, 1)): a = np.stack([q + i * 22, h, 0 * q + 10.2 * s], 1)[:-1]; b = a + [0, 8.6, 0]; k.strut(a, b, .24, .24, (1, 0, 0), ORANGE); k.strut(b, b + [0, .7, -1.8 * s], .16, .16, (1, 0, 0), ORANGE); k.lamp(b + [0, .4, -1.9 * s], '#ffb45a', .45, 60); [k.flood(v + [0, 0, -1.8 * s], (0, -1, 0), '#ffb45a', .5, 80, 11) for v in b[::2]]
    with k.named('deck'): girder(xs, yd(xs))
    br.along(k, xs, yd(xs) - 3.6, 14, 4.4, step=164); 
    for z in (-13.7, 13.7): br.along(k, P[:, 0], P[:, 1], .8, 1., step=55, z=z, kind='cable')

    # the concrete pylons, the arch over Fort Point, and the viaducts to the land
    def pylon(x, top=71.5):
        g = min(k.ground(x + a, z) for a in (-8, 8) for z in (-16, 16)) - 5; k.box('concrete', (x - 6.5, g, -11), (x + 6.5, 55, 11), 14, col=CREAM, faces='xX')
        for s in (-1, 1):
            z = 17.2 * s; k.loft('concrete', [deco(8.4, 5.4, g, 1.1, x, z)] + [deco(8.0, 5.1, y, 1.1, x, z, .6) for y in cuts(g + 6, 57, 4)] + [deco(6.8, 4.3, 57.01, .9, x, z, .5), deco(6.6, 4.2, 67, .9, x, z, .5), deco(5.6, 3.4, 67.01, .7, x, z), deco(5.4, 3.3, top, .7, x, z)], col=CREAM, cap=(False, True)); k.block([x, (g + top) / 2, z], [8, (top - g) / 2, 5])
            k.flood([x, max(g + 6, 4), s * 40], [0, 36, -22 * s], '#ffc98a', .7, 34, 34)
    for x in (-993, -1087, 993, 1092): pylon(x)
    xa = cuts(-1080, -1000, 12); ya = 12 + 38 * (1 - ((xa + 1040) / 40) ** 2); ys = yd(xa)
    with k.named('deck'):
        for z in (-12, 12): br.truss(k, xa, ya, ya + 4.2, z, .8, .45, ORANGE, 'x'); k.strut(np.stack([xa, ya + 4.2, 0 * xa + z], 1), np.stack([xa, ys - 7, 0 * xa + z], 1), .6, .6, (0, 0, 1), ORANGE)
        br.laces(k, xa, ya, -12, 12, .4, ORANGE, True); br.laces(k, xa, ya + 4.2, -12, 12, .4, ORANGE)
        x = cuts(-1141, -985.5, 20); girder(x, yd(x)); x = cuts(985.5, 1002, 2); girder(x, yd(x))
        inv = lambda p: (np.array([p[0], 0, p[1]]) - k.T) @ k.R                                                        # city metres back into the bridge's own frame
        for path, y0, legs in (([(-3452.8 - 118 * .0 - 0, -3062.4)], 0, 0),) * 0: pass
        north = [inv(p)[[0, 2]] for p in ((-3480.5, -3412), (-3491, -3521), (-3502, -3640), (-3526, -3698), (-3572, -3803), (-3604, -3843))]; north[0][1] = 0; south = [inv(p)[[0, 2]] for p in ((-3286, -1283), (-3270, -1222), (-3246, -1166), (-3212, -1123), (-3172, -1078))]; south[0][1] = 0
        for path, far in ((north, 1), (south, 0)):
            with k.bend(path) as E:
                s = cuts(-1, E, max(2, 2 * round(E / 15.24))); ye = k.ground(E, 0) + .5; y0 = float(yd(1002 if far else 1141)); y = lerp(y0, ye, smooth(0, 1, s / E) * .5 + s / E * .5); girder(s, y, far)
                if far:
                    for v in np.arange(52, E - 60, 58): 
                        g = k.ground(v, 0) - 3; t = float(np.interp(v, s, y)) - 8
                        for a in (-3.5, 3.5):
                            for z in (-11, 11): k.strut([[v + a * 1.5, g, z * 1.12]], [[v + a, t, z]], 1., 1., (1, 0, 0), ORANGE)
                            k.strut([[v + a * 1.5, g, -12.3], [v + a * 1.5, g, 12.3]], [[v + a, t, 11], [v + a, t, -11]], .55, .55, (1, 0, 0), ORANGE)
                        for z in (-13, 13): k.box('concrete', (v - 8, g - 4, z - 3), (v + 8, k.ground(v, z) + 2.2, z + 3), col=CREAM)
                for z in (-13.4, 13.4): v = s[-7:] if far else s; b = np.array([k.ground(a, z) - 5 for a in v]); t = np.interp(v, s, y); k.grid('concrete', np.stack([np.stack([v, np.minimum(b, t - 1), 0 * v + z], 1), np.stack([v, t, 0 * v + z], 1)], 1), col=CREAM, flip=z < 0)
                br.along(k, s, y - 3, 14, 4, step=60)
                spans(k, 'goldengate', [(0, 0), (E * .5, 0), (E, 0)], 22)
    for a, b in ((-1141, -985.5), (985.5, 1002)): x = cuts(a, b, 8); br.along(k, x, yd(x) - 3.6, 14, 4.4)
    for z in (-12, 12): [k.block([xa[i + 1], (ya[i] + ya[i + 1] + 4) / 2, z], [6.7, 5, 1]) for i in range(0, 12, 2)]
    spans(k, 'goldengate', [(-1141, 0), (0, 0), (1000, 0)], 26)

# ---------------------------------------------------------------- Bay Bridge
def bay_bridge(k):
    W = (234.5, 960, 1719.5, 2423); W4 = 1340; TOP = dict(zip(W, (150, 158, 158, 150))); yd = lambda t: 73 - 20.8 * ((np.asarray(t, float) - 1340) / 1530) ** 2; Z = 10.6
    def tower(x, top):
        for s in (-1, 1):
            leg = lambda y: s * (Z + 3.2 * (1 - (y - 10) / (top - 10))); R = [[(x + a * hx, y, leg(y) + b * hz) for a, b in ((1, 1), (1, .45), (1.35, .45), (1.35, -.45), (1, -.45), (1, -1), (-1, -1), (-1, -.45), (-1.35, -.45), (-1.35, .45), (-1, .45), (-1, 1))] for y, hx, hz in [(y, lerp(3.4, 2.3, (y - 10) / (top - 10)), lerp(2.1, 1.6, (y - 10) / (top - 10))) for y in cuts(10, top, 8)]]; k.loft('paint', R, cap=(False, True), col=SILVER); k.box('paint', (x - 2.6, top, s * Z - 1.5), (x + 2.6, top + 2.6, s * Z + 1.5), col=SILVER); k.lamp([[x, top + 3.6, s * Z]], '#ff2616', .8, 150, (x % 97) / 97 + .01, .5); k.block([x, top / 2, s * 12], [4, top / 2, 2.6])
            for a in (-1, 1): k.flood([x + a * 16, 13, s * 24], [-a * 10, 40, -s * 9], '#bcd4ff', .7, 30, 45); k.flood([x + a * 14, 78, s * 15], [-a * 9, 45, -s * 3], '#bcd4ff', .7, 24, 45)
        d = float(yd(x)); lev = [12, 34, d - 12] + list(cuts(d + 6, top - 4, 3)); 
        for i, (a, b) in enumerate(zip(lev[:-1], lev[1:])):
            za, zb = [Z + 3.2 * (1 - (v - 10) / (top - 10)) - 1.2 for v in (a, b)]
            if not (a < d < b): k.beam('paint', [[x, a, -za], [x, a, za]], [[x, b, zb], [x, b, -zb]], 1.7, 2.6, (1, 0, 0), SILVER)
            k.beam('paint', [[x, b, -zb]], [[x, b, zb]], 2.6, 2.4, (0, 1, 0), SILVER)
        k.prism('concrete', [(x - 14, -26), (x + 14, -26), (x + 14, 26), (x - 14, 26)], -30, 4, step=12, col='#a9a498'); k.prism('concrete', [(x - 8, -20), (x + 8, -20), (x + 8, 20), (x - 8, 20)], 4, 12, step=10, col='#b7b2a5')
    for x in W: tower(x, TOP[x])
    def cable(x0, x1, y0, y1, sag, n): t = cuts(0, 1, n); return np.stack([lerp(x0, x1, t), lerp(y0, y1, t) - 4 * sag * t * (1 - t)], 1)
    A0, A1 = -118., 2795.; seg = [cable(A0, W[0], float(yd(A0)) + 4, 151, 16, 18), cable(W[0], W[1], 151, 159, 72, 40), cable(W[1], W4, 159, 78, 19, 20), cable(W4, W[2], 78, 159, 19, 20), cable(W[2], W[3], 159, 151, 72, 40), cable(W[3], A1, 151, float(yd(A1)) + 4, 16, 18)]
    for p in seg:
        for z in (-Z, Z): br.cable(k, p, z, .5, SILVER, n=8); br.along(k, p[:, 0], p[:, 1], .7, .9, step=60, z=z, kind='cable')
        h = np.arange(p[0, 0] + 9, p[-1, 0] - 4, 9.4); c = np.interp(h, p[:, 0], p[:, 1]); 
        for z in (-Z, Z): br.hangers(k, h, c, yd(h) + .3, z, .19, SILVER)
        for f in np.linspace(.06, .94, 7): y = lerp(yd(h) + 2, c, f); m = c - yd(h) > 6; k.lamp(np.stack([h, y, 0 * h - Z - .35], 1)[m], '#e8f0ff', .16, 34)                         # the light sculpture on the northern hangers
    x = cuts(A0, 2868, 2 * 164); y = yd(x)
    def decks(x, y):
        e = x[::4], y[::4]; br.deck(k, *e, -9.2, 9.2, .8, sidecol=SILVER, step=9.2); br.deck(k, e[0], e[1] - 8.4, -9.2, 9.2, .8, sidecol=SILVER)
        for s in (-1, 1): br.parapet(k, *e, s * 9.4, 1.0, .35, 'paint', SILVER); br.fence(k, e[0], e[1] - 8.4, s * 9.4, 1., SILVER, 17.7)
        q = np.arange(x[0] + 14, x[-1], 40.); h = np.interp(q, x, y)
        for s in (-1, 1): a = np.stack([q, h, 0 * q + 9.6 * s], 1); k.strut(a, a + [0, 9, -1.6 * s], .24, .24, (1, 0, 0), SILVER); k.lamp(a + [0, 9.2, -1.8 * s], '#fff0d6', .45, 60); [k.flood(v + [0, 9, -1.8 * s], (0, -1, 0), '#ffeed2', .5, 80, 11) for v in a[::2]]; k.lamp(a + [0, -2.4, -2.2 * s], '#ffd9a0', .3, 40)
    with k.named('deck'):
        decks(x, y)
        for z in (-Z, Z): br.truss(k, x, y - 9.4, y - .4, z, .8, .5, SILVER, 'warren')
        br.crossbeams(k, x, y - 1.4, -Z, Z, .5, 1.3, SILVER); br.crossbeams(k, x, y - 9.8, -Z, Z, .5, 1.2, SILVER); br.laces(k, x[::2], y[::2] - 10.2, -Z, Z, .4, SILVER, True)
    br.along(k, x, y - 5, 11, 6, step=180); spans(k, 'baybridge', [(-120, 0), (1340, 0), (2866, 0)], 24)
    # central anchorage: a concrete tower in mid-bay
    R = lambda hx, hz, y: [(W4 + hx, y, -hz), (W4 - hx, y, -hz), (W4 - hx, y, hz), (W4 + hx, y, hz)]; k.loft('concrete', [R(34, 20, -40), R(34, 20, 7)], cap=(False, True), col='#a9a498'); k.loft('concrete', [R(27, 15.5, 7)] + [R(lerp(26, 17, q), lerp(15, 12.6, q), lerp(8, 61, q)) for q in cuts(0, 1, 5)], cap=(False, True), col='#beb9ac')
    for s in (-1, 1): k.box('concrete', (W4 - 9, 40, s * 11), (W4 + 9, 82, s * 14.5), 12, col='#beb9ac'); k.flood([W4, 9, s * 38], [0, 40, -24 * s], '#bcd4ff', .8, 45, 40)
    k.block([W4, 30, 0], [24, 32, 15]); g = k.ground(A0, 0)
    for s in (-1, 1): k.box('concrete', (A0 - 14, g - 6, s * 8.6), (A0 + 10, yd(A0) - 9.8, s * 14.4), 12, col='#beb9ac')                               # W1 on the Embarcadero
    k.box('concrete', (A0 - 14, 34, -9), (A0 + 10, yd(A0) - 9.8, 9), 12, col='#beb9ac'); k.block([A0, 24, 0], [12, 26, 14])
    ex, ey = 2868, float(yd(2868)); k.box('concrete', (ex - 3, ey - 26, -17), (ex + 6, ey + 13, 17), 9, col=CREAM); k.box('metal', (ex - 3.3, ey, -9), (ex - 3, ey + 7.5, 9), col='#15181a', faces='x'); k.box('concrete', (ex - 4, ey + 12, -18.5), (ex + 6, ey + 14.5, 18.5), col=CREAM); k.block([ex + 3, ey, 0], [5, 14, 18])       # portal into Yerba Buena Island
    # the elevated approach over Rincon Hill down to street level
    inv = lambda p: ((np.array([p[0], 0, p[1]]) - k.T) @ k.R)[[0, 2]]; path = [inv(p) for p in ((4604, 1000), (4406, 1229), (4286, 1363), (4186, 1430), (4090, 1500), (4000, 1578), (3914, 1662), (3829, 1747))]; path[0] = np.array([A0 + 122, 0.]); path[0][0] = A0
    with k.bend(path) as E, k.named('deck'):
        s = cuts(0, E, 2 * 26); gE = k.ground(E, 0) + .6; y0 = float(yd(A0)); y = lerp(y0, gE, (s / E) ** 1.12); f = E * .55; m = s <= f; e = s[::2]; ye = y[::2]
        br.deck(k, e, ye, -9.2, 9.2, 1.4, sidecol='#a9a59a', step=9.2); k.grid('road', np.stack([np.stack([s[m], y[m] - 8.4, 0 * s[m] - 9.2], 1), np.stack([s[m], y[m] - 8.4, 0 * s[m] + 9.2], 1)], 1), flip=True); k.grid('concrete', np.stack([np.stack([s[m], y[m] - 9.6, 0 * s[m] - 9.2], 1), np.stack([s[m], y[m] - 9.6, 0 * s[m] + 9.2], 1)], 1), col='#a9a59a')
        for z in (-9.4, 9.4): br.parapet(k, e, ye, z, 1.1, .4, 'concrete', '#b9b4a8'); br.parapet(k, s[m], y[m], z, 2.2, .5, 'concrete', '#a9a59a', -9.9)
        for v in np.arange(20, E - 70, 33.):
            t = float(np.interp(v, s, y)); hi = t - (9.6 if v < f else 1.4)
            for z in (-7.6, 7.6): b = k.ground(v, z) - 3; k.box('concrete', (v - 1.2, b, z - 1.1), (v + 1.2, max(b + 1, t - 1.4), z + 1.1), 14, col='#b1ac9f')
            k.box('concrete', (v - 1.2, hi - 2, -9.4), (v + 1.2, hi, 9.4), col='#b1ac9f')
        v = s[-9:]; t = np.interp(v, s, y)
        for z in (-9.2, 9.2): b = np.array([k.ground(a, z) - 4 for a in v]); k.grid('concrete', np.stack([np.stack([v, np.minimum(b, t - 1), 0 * v + z], 1), np.stack([v, t, 0 * v + z], 1)], 1), col='#b1ac9f', flip=z < 0)
        q = np.arange(16, E - 20, 40.); h = np.interp(q, s, y)
        for z in (-1, 1): a = np.stack([q, h, 0 * q + 9.6 * z], 1); k.strut(a, a + [0, 9, -1.6 * z], .24, .24, (1, 0, 0), SILVER); k.lamp(a + [0, 9.2, -1.8 * z], '#fff0d6', .45, 60)
        br.along(k, s, y - 4, 10, 5, step=80); spans(k, 'baybridge', [(E * i / 6, 0) for i in range(7)], 4)

# ---------------------------------------------------------------- towers
def transamerica(k):
    x, z = k.site.at(37.79516, -122.40279); g = min(k.site.h(x + a, z + b) for a in (-25, 25) for b in (-25, 25)); W = '#ece8dd'
    with k.at((x, g, z), rot(math.radians(9.5))), k.named('pyramid'):
        k.site_(0, 0, 38); k.point('transamerica', (0, 150, 0)); hw = lambda y: 26.8 * (1 - y / 262.5); sq = lambda h, y: [(-h, y, -h), (-h, y, h), (h, y, h), (h, y, -h)]; Y = np.concatenate([[13], cuts(20, 194, 14)]); k.loft('pyramid', [sq(hw(y), y) for y in Y], cap=(True, False), col=W)
        k.loft('paint', [sq(hw(y), y) for y in cuts(194, 243, 7)] + [sq(.95, 252), sq(.12, 260)], cap=(False, True), col='#b9bdbc')                    # louvred aluminium cap
        for y in cuts(198, 240, 14): k.loft('paint', [sq(hw(y) + .16, y), sq(hw(y + 1.1) + .16, y + 1.1)], cap=(False, False), col='#e9e8e2')
        for s in (-1, 1):                                                                                # lift shaft and stair tower stand proud of the upper floors
            o = hw(112); a = lambda y, w=4.6: [(s * (hw(y) - 1.5), y, -w), (s * (hw(y) - 1.5), y, w), (s * o, y, w), (s * o, y, -w)][::s]; k.loft('pyramid', [a(y) for y in cuts(112, 205, 8)] + [[(p[0] - s * (1.6 if abs(p[0]) > hw(209) else 0), 209, p[2]) for p in a(209)]], cap=(True, True), col=W)
        k.box('pyramid', (-17, -3, -17), (17, 13, 17), 9, col='#c9c4b6'); n = 5; e = cuts(-1, 1, n)
        for q in range(4):                                                                               # the zigzag of braced columns at street level
            with k.at((0, 0, 0), rot(q * math.pi / 2)):
                a = np.stack([0 * e + hw(0) , 0 * e - 3, e * hw(0)], 1); m = (e[1:] + e[:-1]) / 2; b = np.stack([0 * m + hw(13.4), 0 * m + 13.4, m * hw(13.4)], 1); k.beam('paint', a[:-1], b, 1.7, 1.7, (1, 0, 0), W); k.beam('paint', a[1:], b, 1.7, 1.7, (1, 0, 0), W); k.box('paint', (hw(12) - 1, 11.6, -hw(12)), (hw(12) + .1, 14, hw(12)), col=W)
            with k.at((0, 0, 0), rot(q * math.pi / 2 + .4)): k.flood([44, 60, 0], [-32, 60, 0], '#fff3df', .35, 40, 60)
        with k.at((0, 0, 0)):
            for q in range(4): c, s = math.cos(q * math.pi / 2), math.sin(q * math.pi / 2); k.flood([c * 13, 186, s * 13], [-c * 7.4, 40, -s * 7.4], '#fff6ea', 1.3, 26, 30)
        k.lamp([[0, 260.3, 0]], '#fff8ee', 1., 260, 0, .3); k.lamp([[0, 253, 0]], '#ff2616', .6, 130, .3, .5)
        for a, b in ((0, 60), (60, 120), (120, 210), (210, 262)): h = hw((a + b) / 2) + (2 if a < 200 else 0); k.block([0, (a + b) / 2, 0], [max(h, 1.2), (b - a) / 2, max(h, 1.2)])

def superring(h, y, n=40, p=4.6): t = -np.arange(n) * 2 * math.pi / n - math.pi / n; c, s = np.cos(t), np.sin(t); return np.stack([h * np.sign(c) * np.abs(c) ** (2 / p), 0 * t + y, h * np.sign(s) * np.abs(s) ** (2 / p)], 1)
def salesforce(k):
    x, z = k.site.at(37.78975, -122.39690); g = min(k.site.h(x + a, z + b) for a in (-22, 22) for b in (-22, 22))
    with k.at((x, g, z), rot(math.radians(45))), k.named('sales'):
        k.site_(0, 0, 36); k.point('salesforce', (0, 200, 0)); hw = lambda y: 25.6 - 10.1 * np.clip((np.asarray(y, float) - 60) / 266, 0, 2) ** 2; Y = np.concatenate([[-5, 16], cuts(24, 296, 20)]); k.loft('sales', [superring(hw(y), y) for y in Y], cap=(False, True), sm=30, capmat='concrete'); per = 40
        T_ = cuts(296, 326, 5); k.loft('crown', [superring(hw(y), y) for y in T_], cap=(False, False), sm=30, col='#dfe6ea'); k.loft('crown', [superring(hw(y) - .6, y)[::-1] for y in T_], cap=(False, False), sm=30, col='#9fb0ba')
        for y in np.concatenate([cuts(20, 292, 34), T_]): k.loft('paint', [superring(hw(y) + .5, y), superring(hw(y) + .5, y + .55)], cap=(True, True), sm=30, col='#eef1f2')                    # white sunshades wrap every other pair of floors
        k.loft('paint', [superring(24, 0), superring(24, 9)], cap=(False, False), col='#39434a'); k.lamp([[a * 12, 327, b * 12] for a in (-1, 1) for b in (-1, 1)], '#ff2616', .6, 130, .63, .5)
        for a, b in ((0, 160), (160, 250), (250, 327)): h = hw(a) - .5; k.block([0, (a + b) / 2, 0], [h, (b - a) / 2, h])

def sutro(k):
    x, z = k.site.at(37.75525, -122.45285); RED, WHITE = '#b8412d', '#e6e4de'
    with k.at((x, 0, z), rot(.25)), k.named('sutro'):
        k.site_(0, 0, 38); g = k.site.h(x, z) - 1.; k.point('sutro', (0, g + 150, 0)); lev = [0, 57, 102, 143, 183, 232]; r = [26.4, 19.6, 14.4, 11.2, 11.8, 17.8]; a = np.arange(3) * 2 * math.pi / 3; c3 = lambda r_, y: np.stack([r_ * np.cos(a), 0 * a + g + y, r_ * np.sin(a)], 1); band = lambda y: RED if int(y // 33.2) % 2 == 0 else WHITE; edge = np.unique(np.concatenate([lev, np.arange(1, 7) * 33.2]))
        for y0, y1 in zip(edge[:-1], edge[1:]): p, q = c3(np.interp(y0, lev, r), y0), c3(np.interp(y1, lev, r), y1); k.beam('paint', p, q, 2.6, 2.6, np.stack([np.cos(a), 0 * a, np.sin(a)], 1), band((y0 + y1) / 2), faces='xXyY')
        for i in range(3): t = np.array([math.cos(a[i]), 0, math.sin(a[i])]) * 26.4; base = k.ground(t[0], t[2]) if False else k.site.h(*(k.w(t)[[0, 2]])); k.box('concrete', t + [-3, base - 6, -3], t + [3, g + 1.5, 3], col='#a9a498')
        for j, (y, d) in enumerate(((57, 6), (102, 6), (143, 5), (183, 5), (226, 7))):                       # belts of trusswork
            for yy in (y, y + d): p = c3(np.interp(yy, lev, r), yy); k.beam('paint', p, np.roll(p, -1, 0), 1.0, 1.2, (0, 1, 0), band(y + 1))
            p, q = c3(np.interp(y, lev, r), y), c3(np.interp(y + d, lev, r), y + d); n = 4
            for i in range(3):
                b0, b1, t0, t1 = p[i], p[(i + 1) % 3], q[i], q[(i + 1) % 3]
                for m in range(n): u, v, w = m / n, (m + .5) / n, (m + 1) / n; k.strut([lerp(b0, b1, u), lerp(t0, t1, v)], [lerp(t0, t1, v), lerp(b0, b1, w)], .5, .5, (0, 1, 0), band(y + 1))
        for y0, y1 in zip([0] + [63, 108, 148, 188], (57, 102, 143, 183, 226)):
            p, q = c3(np.interp(y0, lev, r), y0), c3(np.interp(y1, lev, r), y1); k.strut(p, np.roll(q, -1, 0), .26, .26, (0, 1, 0), WHITE); k.strut(np.roll(p, -1, 0), q, .26, .26, (0, 1, 0), WHITE)
        for i, h in enumerate((297.8, 297.8, 291)):                                                        # three antenna masts
            p = c3(17.8, 0)[i]; y = 233.
            for w, e, c in ((2.0, 252, RED), (1.7, 266, WHITE), (1.2, 280, RED), (.7, h, WHITE)): k.beam('paint', [p + [0, y, 0]], [p + [0, e, 0]], w, w, (1, 0, 0), c); y = e
            k.lamp([p + [0, h + .8, 0], p + [0, 233, 0], c3(np.interp(143, lev, r), 143)[i], c3(19.6, 60)[i]], '#ff2616', [[1.], [.7], [.7], [.7]], [[210], [110], [110], [110]], [[.5], [.501], [.001], [.501]], .6); k.block(p + [0, 265, 0], [1.2, 33, 1.2])
        k.box('concrete', (-14, g - 6, -10), (14, g + 6, 10), 8, col='#b9b4a6'); k.block([0, g + 120, 0], [13, 120, 13])

def coit(k):
    x, z = k.site.at(37.80238, -122.40582); g = k.site.h(x, z); C = '#dcd4c0'
    with k.at((x, g, z), rot(.4)), k.named('coit'):
        k.site_(0, 0, 24); k.point('coit', (0, 40, 0)); k.box('concrete', (-11, -14, -11), (11, 7.4, 11), 8, col=C); k.box('concrete', (-11.6, 6.4, -11.6), (11.6, 7.6, 11.6), col='#e6dfcc'); k.box('concrete', (-15, -14, -15), (15, .6, 15), 9, col='#b5ab98')
        for s in (-1, 1): k.box('metal', (-1.6, .8, s * 11.05), (1.6, 5, s * 11), col='#1a1c1e', faces='zZ')
        n = 24; fl = lambda r, y, d: np.array([((r - (d if j % 2 else 0)) * math.cos(-j * math.pi / n), y, (r - (d if j % 2 else 0)) * math.sin(-j * math.pi / n)) for j in range(2 * n)]); k.loft('concrete', [fl(5.6, 7, .35), fl(5.45, 22, .35), fl(5.3, 37, .35), fl(5.2, 50.5, .35)], cap=(False, False), col=C)
        k.lathe('concrete', [(5.2, 50.5), (5.7, 50.6), (5.7, 51.8), (5.2, 51.9)], 32, col=C)
        for y0, y1, m, w in ((51.8, 57.4, 12, .62), (59, 61.8, 12, .5)):                                       # arcade below, smaller windows above
            q = np.arange(m) * 2 * math.pi / m; ax = np.stack([np.stack([np.cos(q), 0 * q, np.sin(q)], 1), np.tile([0, 1., 0], (m, 1)), np.stack([-np.sin(q), 0 * q, np.cos(q)], 1)], 2); k.boxes('concrete', np.stack([4.95 * np.cos(q), 0 * q + (y0 + y1) / 2, 4.95 * np.sin(q)], 1), (.9, y1 - y0, 1.35), ax, C)
        k.lathe('metal', [(4.0, 51.8), (4.0, 62)], 24, col='#20242a'); k.lathe('concrete', [(4.6, 57), (5.3, 57.3), (5.35, 59.2), (4.6, 59.3)], 32, col=C); k.lathe('concrete', [(4.6, 61.4), (5.3, 61.6), (5.3, 63.2), (4.7, 63.3), (4.6, 64), (0, 64.1)], 32, col=C)
        for q in range(4): c, s = math.cos(q * 1.571 + .6), math.sin(q * 1.571 + .6); k.flood([c * 14, 9, s * 14], [-c * 9, 34, -s * 9], '#ffe9c4', 1.3, 34, 30)
        k.lamp([[0, 65, 0]], '#ff2616', .5, 110, .8, .5); k.block([0, 34, 0], [5.4, 31, 5.4]); k.block([0, 0, 0], [12, 8, 12])

def build(k):
    k.mat('pyramid', (12, 14.4), tex='pyramid', facade=[6, 4, .5, .5], bump=.8); k.mat('sales', (12, 16.4), tex='sales', facade=[8, 4, .55, .2], bump=.5); k.mat('crown', (9, 9), tex='crown', facade=[3, 3, 1, .4], lum=2.2)
    with k.at((-3392, 0, -2422.6), frame(-5.27)): golden_gate(k); k.point('goldengate', (0, 75, 0))
    with k.at((4601, 0, 1002.5), frame(math.degrees(math.atan2(1880, 2225.5)))): bay_bridge(k); k.point('baybridge', (1340, 72, 0))
    transamerica(k); salesforce(k); sutro(k); coit(k)
TEX = dict(pyramid=lambda: T.facade(.64, .44, '#ffffff', (.10, .12, .14), 6, 4, rough=(.75, .1), metal=(0, .4), seed=15, depth=3), sales=lambda: T.facade(.90, .84, '#e9eef0', (.10, .16, .20), 8, 4, rough=(.35, .06), metal=(.4, .75), seed=16, depth=1.5), crown=lambda: T.facade(.72, .72, '#ffffff', (.35, .40, .44), 3, 3, rough=(.4, .3), metal=(.5, .5), seed=17))
def at(o, b, *p): return (np.array(o, float) + frame(b) @ np.array(p, float)).tolist()
G, BB = ((-3392, 0, -2422.6), -5.27), ((4601, 0, 1002.5), math.degrees(math.atan2(1880, 2225.5))); near = lambda c, *d: tuple(a + b for a, b in zip(c, d)); TA, SF, SU, CO = (3273, 5, 316), (3791, 6, 918), (-1130, 256, 4757), (3006, 87, -488)
SHOTS = dict(gate=dict(eye=at(*G, -1250, 60, 420), look=at(*G, -200, 95, 0), fov=50, ground=(-3392, -2000, 1700), sun=(20, 250)), gtower=dict(eye=at(*G, -560, 120, 150), look=at(*G, -642, 118, 0), fov=80, sun=(25, 230)), groad=dict(eye=at(*G, -400, 84, 5), look=at(*G, -642, 108, 0), fov=62, sun=(35, 60)), gsouth=dict(eye=at(*G, -1180, 60, -230), look=at(*G, -1000, 45, 0), fov=62, ground=(-3392, -2000, 1700), sun=(35, 240)), gnorth=dict(eye=at(*G, 1100, 110, 330), look=at(*G, 1120, 40, 0), fov=70, ground=(-3450, -3400, 700), sun=(35, 100)),
             bay=dict(eye=at(*BB, -150, 90, 420), look=at(*BB, 800, 70, 0), fov=52, sun=(30, 120)), bay2=dict(eye=at(*BB, -260, 110, 150), look=at(*BB, 240, 70, 0), fov=60, ground=(4500, 1100, 900), sun=(35, 160)), bayend=dict(eye=at(*BB, 2500, 100, 200), look=at(*BB, 2830, 60, 0), fov=60, ground=(6400, -1200, 600), sun=(35, 160)),
             ptop=dict(eye=near(TA, 90, 250, 100), look=near(TA, 0, 205, 0), fov=52, sun=(35, 120)), pyramid=dict(eye=near(TA, 220, 40, 260), look=near(TA, 0, 122, 0), fov=62, ground=(3273, 316, 300), sun=(35, 120)), sales=dict(eye=near(SF, 230, 170, 260), look=near(SF, 0, 165, 0), fov=70, ground=(3791, 918, 300), sun=(35, 120)), sutro=dict(eye=near(SU, 220, 80, 260), look=near(SU, 0, 150, 0), fov=68, ground=(-1130, 4757, 500), sun=(35, 120)), coit=dict(eye=near(CO, 60, 40, 70), look=near(CO, 0, 28, 0), fov=54, ground=(3006, -488, 260), sun=(35, 120)))
if __name__ == '__main__': run('sanfrancisco', build, SHOTS, TEX)
