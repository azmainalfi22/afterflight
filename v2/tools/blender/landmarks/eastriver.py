"""One World Trade Center and the East River crossings: Brooklyn, Manhattan and Williamsburg bridges."""
import math
import numpy as np
from kit import cuts, frame, lerp, rot, smooth, unit
import bridge as br

def world_trade(k):
    x, z = k.site.at(40.71274, -74.01338); g = 4.
    with k.at((x, g, z), frame(120)), k.named('wtc'):
        k.site_(0, 0, 44); k.point('wtc', (0, 280, 0)); h = 30.5; k.prism('wtc', [(-h, -h), (h, -h), (h, h), (-h, h)], -12, 57, step=12, topmat='concrete', topcol='#8b9094')
        C = np.array([(h, -h), (-h, -h), (-h, h), (h, h)]); T = np.array([(0, -h - .7), (-h - .7, 0), (0, h + .7), (h + .7, 0)])          # the top square sits over the middles of the base's sides
        def ring(y): t = (y - 57) / 360; q = np.empty((8, 3)); q[:, 1] = y; q[0::2][:, [0, 2]] = lerp(C, np.roll(T, 1, 0), t); q[1::2][:, [0, 2]] = lerp(C, T, t); return q
        R = np.stack([ring(y) for y in cuts(57, 406, 22)]); Q = np.concatenate([R, R[:, :1]], 1).transpose(1, 0, 2); k.grid('wtc', Q, col='#ffffff'); k.loft('paint', [ring(406), ring(409)], cap=(False, False), col='#c9d3d8'); k.loft('wtc', [ring(409), ring(417)], cap=(False, True), capmat='concrete')
        e = np.stack([ring(y) for y in cuts(57, 417, 12)]); [k.tube('metal', e[:, i], .42, 5, '#e3e9ec') for i in range(8)]                                    # polished steel along the eight edges
        for y, r in ((418, 17), (421, 19.5), (424, 19.5)): a = np.arange(24) * math.pi / 12; p = np.stack([r * np.cos(a), 0 * a + y, r * np.sin(a)], 1); k.strut(p, np.roll(p, -1, 0), .7, .8, (0, 1, 0), '#dfe4e7')
        a = np.arange(12) * math.pi / 6; c = np.stack([np.cos(a), 0 * a, np.sin(a)], 1); k.strut(c * 17 + [0, 417, 0], c * 19.5 + [0, 424, 0], .5, .5, (0, 1, 0), '#dfe4e7'); k.strut(c * 19.5 + [0, 424, 0], c * 2.6 + [0, 440, 0], .35, .35, (0, 1, 0), '#dfe4e7')
        k.lathe('paint', [(3.4, 417), (3.2, 430), (2.5, 430.4), (2.3, 455), (1.75, 455.4), (1.6, 480), (1.15, 480.4), (1.0, 506), (.62, 506.4), (.45, 532), (.16, 541.3)], 12, col='#e6eaec', cap=(False, True)); y = np.concatenate([np.arange(421, 455, 4.2), np.arange(459, 506, 4.7)]); w = 5.8 - (y - 417) * .034; k.strut(np.stack([0 * y, y - .25, 0 * y], 1), np.stack([0 * y, y + .25, 0 * y], 1), w, w, (1, 0, 0), '#cfd6da')
        k.lamp([[0, 541.8, 0]], '#ff2616', 1.1, 300, .45, .6); k.lamp([[0, 507, 1.2], [0, 456, -2.2]], '#ff2616', .5, 120, .95, .5); k.lamp(c[::1] * 19.6 + [0, 424.6, 0], '#bcd8ff', .4, 60)
        for q in range(4): d = np.array([math.cos(q * math.pi / 2), 0, math.sin(q * math.pi / 2)]); k.flood(d * 9 + [0, 419, 0], [-d[0] * .15, 1, -d[2] * .15], '#a9cbff', 2.2, 18, 46); k.flood(d * 5 + [0, 470, 0], [-d[0] * .08, 1, -d[2] * .08], '#a9cbff', 1.8, 14, 36); k.flood(d * 46 + [0, 6, 0], [-d[0] * .3, 1, -d[2] * .3], '#dfeaff', .35, 40, 40)
        for a, b, r in ((-8, 180, 30.5), (180, 320, 27), (320, 424, 24), (424, 541, 2.4)): k.block([0, (a + b) / 2, 0], [r, (b - a) / 2, r])

def slab_x(k, mat, pts, x0, x1, col, **a):
    """A wall across the bridge: outline in (z, y), thickness along x."""
    p = np.asarray(pts, float); area = sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p))); p = p if area > 0 else p[::-1]        # anticlockwise with z right, y up: seen from the low x side that is clockwise
    f = lambda x: np.stack([np.full(len(p), x), p[:, 1], p[:, 0]], 1); k.poly(mat, f(x0), col=col, **a); k.poly(mat, f(x1)[::-1], col=col, **a); q = np.vstack([p, p[:1]])
    for s, e in zip(q[:-1], q[1:]): k.add(mat, [(x0, s[1], s[0]), (x0, e[1], e[0]), (x1, e[1], e[0]), (x1, s[1], s[0])], [[3, 2, 1, 0]], col=col, uv=[(x0, 0), (x0, np.hypot(*(e - s))), (x1, np.hypot(*(e - s))), (x1, 0)], **a)
def viaduct(k, x, y, half, col, mat='stone', arch=14., top=1.2):
    """A solid approach with arched openings, from its deck down into the ground."""
    x, y = np.asarray(x, float), np.asarray(y, float); L = x[-1] - x[0]; n = max(1, int(round(L / arch))); e = np.linspace(x[0], x[-1], n + 1); yy = np.interp(e, x, y) - top
    for s in (-1, 1):
        for a, b, ya, yb in zip(e[:-1], e[1:], yy[:-1], yy[1:]):
            g = min(k.ground(a, s * half), k.ground(b, s * half)); w = (b - a) / 2 * .70; c = (a + b) / 2; h = min(ya, yb) - g - 1.8; lo = g - 5; z = s * half
            if h > 4.5: t = np.linspace(0, math.pi, 7); sp = g + max(.5, h - w); P = [(a, lo), (c - w, lo)] + [(c - w * math.cos(v), sp + min(w, h) * math.sin(v)) for v in t] + [(c + w, lo), (b, lo), (b, yb), (a, ya)]; k.box('metal', (c - w, lo, z - s * 3.0), (c + w, sp + min(w, h), z - s * 2.6), col='#14161a', faces='Z' if s > 0 else 'z')
            else: P = [(a, min(lo, ya - 1)), (b, min(lo, yb - 1)), (b, yb), (a, ya)]
            P = np.array([(u, v, z) for u, v in P]); k.poly(mat, P if s > 0 else P[::-1], col=col)
            if h > 4.5: q = P[1:len(P) - 3]; d = np.array([0, 0, -s * 3.]); k.grid(mat, np.stack([q, q + d], 1), col=col, flip=s > 0, sm=50)

def road(k, x, y, lanes, side, col, lamp='#ffd9a0', walk=None, step=38.):
    i = np.unique(np.append(np.arange(0, len(x), 2), len(x) - 1)) if len(x) > 40 else np.arange(len(x))
    for z0, z1 in lanes: br.deck(k, x[i], y[i], z0, z1, .8, sidecol=col)
    for z in side: br.fence(k, x, y, z, 1.3, col, 9.)
    q = np.arange(x[0] + 7, x[-1], step); h = np.interp(q, x, y); z = max(abs(v) for l in lanes for v in l)
    for s in (-1, 1):
        a = np.stack([q, h, 0 * q + s * z], 1); k.strut(a, a + [0, 8.5, -1.4 * s], .22, .22, (1, 0, 0), col); k.lamp(a + [0, 8.8, -1.6 * s], lamp, .42, 60)
        for v in a[::2]: k.flood(v + [0, 8.5, -1.6 * s], (0, -1, 0), lamp, .5, 80, 11, part=k.part)
def spans(k, name, pts, width):
    P = [k.w([x, 0, z]) for x, z in pts]; k.bridges += [dict(name=name, a=[round(a[0]), round(a[2])], b=[round(b[0]), round(b[2])], width=width) for a, b in zip(P[:-1], P[1:])]
def necklace(k, C, z, step, col): x = np.arange(-C.xa + 6, C.xa - 5, step); k.lamp(np.stack([x, C.y(x) + .7, 0 * x + z], 1), col, .24, 60)

def brooklyn(k):
    TAN, STONE = '#a2937c', '#bfae93'; H, S = 243., 284.; e = H + S; yd = lambda x: np.where(np.abs(x) < H, 44.5 - 5.5 * (np.asarray(x, float) / H) ** 2, 39 - (np.abs(x) - H) * .0375); C = br.Suspension(H, 82.6, 48.0, e, float(yd(e)) + 2.5, 13); x = cuts(-e, e, 114)
    # towers: three granite shafts and two pointed arches, on caissons in the river
    for s in (-1, 1):
        X = H * s; w, zc = 5.15, 7.25; t = np.linspace(0, 1, 8); lanc = [(-w, 58.5)] + [(-w + 2 * w * (1 - math.cos(a)), 58.5 + 2 * w * math.sin(a)) for a in np.linspace(0, math.pi / 3, 7)[1:]] + [(w - 2 * w * (1 - math.cos(a)), 58.5 + 2 * w * math.sin(a)) for a in np.linspace(math.pi / 3, 0, 7)[1:]]                       # a pointed arch: two arcs struck from the opposite springings
        for y0, y1, hx0, hx1, hz0, hz1 in ((-14, 5, 10, 9.6, 23.5, 23), (5, 36, 8.6, 7.6, 21.6, 20.9)): r = lambda hx, hz, y: [(X + hx, y, -hz), (X - hx, y, -hz), (X - hx, y, hz), (X + hx, y, hz)]; k.loft('stone', [r(lerp(hx0, hx1, q), lerp(hz0, hz1, q), lerp(y0, y1, q)) for q in cuts(0, 1, 4)], cap=(False, True), col=STONE)
        out = [(-20.6, 36)] + [p for c in (-zc, zc) for p in ([(c - w, 36)] + [(c + a, b) for a, b in lanc] + [(c + w, 36)])] + [(20.6, 36), (20.6, 75.5), (-20.6, 75.5)]; slab_x(k, 'stone', out, X - 6.4, X + 6.4, STONE)
        for c, hz in ((0, 1.5), (-16.5, 2.6), (16.5, 2.6)):                                                 # buttresses climb between and beside the arches
            for d in (-1, 1): k.box('stone', (X + d * 6.3, 36, c - hz), (X + d * 8.0, 66, c + hz), 10, col=STONE); k.loft('stone', [[(X + d * 6.3 + (1.7 * d if a else 0), 66, c + b) for a, b in ((1, -hz), (0, -hz), (0, hz), (1, hz))][::d], [(X + d * 6.3 + (.05 * d if a else 0), 71, c + b) for a, b in ((1, -hz), (0, -hz), (0, hz), (1, hz))][::d]], cap=(False, False), col=STONE)
        for a, b, hx, hz in ((75.5, 77, 7.6, 21.8), (77, 78.2, 8.4, 22.6), (78.2, 82.2, 6.9, 21.2), (82.2, 83.2, 7.6, 21.9), (83.2, 84.3, 6.6, 20.9)): k.box('stone', (X - hx, a, -hz), (X + hx, b, hz), 12, col=STONE)
        k.strut([[X, 84, 0]], [[X, 97, 0]], .25, .25, (1, 0, 0), '#e8e8e8'); f = np.stack(np.meshgrid(cuts(0, 5.4, 6), cuts(93.4, 96.8, 5), indexing='ij'), -1); P = np.stack([X + 0 * f[..., 0] + .3 * np.sin(f[..., 0] * 1.4), f[..., 1] - f[..., 0] * .05, f[..., 0]], -1); cc = np.where(((np.arange(6) % 2) == 0)[None, :, None], [.75, .03, .04], [.85, .85, .85]) * np.ones((7, 6, 1)); cc[:3, 3:] = [.03, .05, .25]
        for fl in (False, True): k.grid('paint', P, col=cc.reshape(-1, 3), flip=fl, sm=60)
        k.block([X, 18, 0], [9, 30, 22]); [k.block([X, 60, z], [8, 25, 4.2 if z else 2.1]) for z in (-16.5, 0, 16.5)]; k.block([X, 77, 0], [8, 8, 22]); k.lamp([[X, 97.5, 0]], '#ff2616', .5, 110, .2 if s > 0 else .7, .5)
        for d in (-1, 1):
            for z in (-19, 19): k.flood([X + d * 20, 4, z * 1.35], (-d * 13, 34, -z * .3), '#ffd9a6', .8, 34, 40)
            for z in (-16.5, 0, 16.5): k.flood([X + d * 19, 46, z], (-d * 11, 20, 0), '#ffd9a6', 1.3, 56, 24)
    Z = (-12.3, -3.7, 3.7, 12.3); hx = x[1:-1]; hx = np.sort(np.concatenate([hx, (x[1:] + x[:-1]) / 2])); hx = hx[np.abs(np.abs(hx) - H) > 7]
    for z in Z:
        br.cable(k, C.points(48, 24), z, .28, '#8f8a80', n=6); br.hangers(k, hx, C.y(hx), yd(hx), z, .13, '#a59c8c'); d = np.arange(12, 124, 4.7); necklace(k, C, z, 13., '#e9f1ff')
        for s in (-1, 1):
            for o in (-1, 1): a = s * H + o * d; k.strut(np.tile([s * H + o * 5.5, 80.6, z], (len(d), 1)), np.stack([a, yd(a), 0 * a + z], 1), .11, .11, (0, 1, 0), '#a59c8c')                    # the famous fan of stays
    with k.named('brooklyn-deck'):
        y = yd(x); road(k, x, y, ((-12.6, -4.2), (4.2, 12.6)), (-13, 13), TAN); br.deck(k, x[::2], y[::2] + 4.4, -2.5, 2.5, .3, mat='concrete', col='#8d6f4e', sidecol=TAN); br.fence(k, x, y + 4.4, -2.5, 1.2, TAN, 9.); br.fence(k, x, y + 4.4, 2.5, 1.2, TAN, 9.)
        for z, h in ((-13.1, 3.0), (13.1, 3.0), (-3.7, 5.0), (3.7, 5.0)): br.truss(k, x, y - 1.6, y + h, z, .38, .24, TAN, 'warren')
        br.crossbeams(k, x, y - 1.4, -13, 13, .5, 1.6, TAN); br.laces(k, x, y - 2.4, -12.8, 12.8, .3, TAN)
        for a, b, dirn in ((-865., -e, -1), (e, 743., 1)):
            v = cuts(a, b, 16); g = k.ground(a if dirn < 0 else b, 0) + .7; ye = float(yd(e)); yv = lerp(ye, g, np.abs((v - (b if dirn < 0 else a)) / (b - a))); road(k, v, yv, ((-12.6, -1.0), (1.0, 12.6)), (-13, 13), TAN); viaduct(k, v, yv, 13.2, STONE); k.grid('stone', np.stack([np.stack([v, yv - 1.2, 0 * v - 13.2], 1), np.stack([v, yv - 1.2, 0 * v + 13.2], 1)], 1), col=STONE); br.along(k, v, yv / 2, 13.5, float(yv.mean()) / 2 + 1, step=70)
            X = b if dirn < 0 else a; k.box('stone', (X - 14, -6, -18), (X + 14, ye - 1.4, 18), 11, col=STONE); [k.box('stone', (X - 14, ye - 1.4, z - 2), (X + 14, ye + 3.4, z + 2), 12, col=STONE) for z in (-16, 16)]; k.block([X, ye / 2, 0], [14, ye / 2 + 3, 18])
    br.along(k, x, yd(x), 13.5, 3.2, step=132); [br.along(k, C.points(24, 12)[:, 0], C.points(24, 12)[:, 1], .5, .8, step=62, z=z, kind='cable') for z in (-12.3, 12.3)]; spans(k, 'brooklyn', [(-865, 0), (0, 0), (743, 0)], 14)

def manhattan(k):
    BLUE, STONE = '#6c8da3', '#c3b59b'; H, S = 223., 221.; e = H + S; yd = lambda x: 45 - 4.5 * np.minimum(np.abs(np.asarray(x, float)) / H, 1) ** 2 - np.maximum(np.abs(x) - H, 0) * .035; C = br.Suspension(H, 100., 53., e, float(yd(e)) + 5, 11); x = cuts(-e, e, 96); Z = (-14.8, -6.2, 6.2, 14.8)
    for s in (-1, 1):
        X = H * s
        for z in Z: k.loft('paint', [[(X + a * hx, y, z + b * 1.15) for a, b in ((1, -1), (-1, -1), (-1, 1), (1, 1))] for y, hx in ((8, 3.4), (45, 2.5), (72, 2.0), (99, 1.7))], cap=(False, True), col=BLUE)
        with k.at((X, 0, 0)):
            for z in Z: 
                with k.at((0, 101.6, z)): k.lathe('paint', [(1.5, -2.2), (1.5, -1.4), (.6, -1.2), (1.15, -.3), (1.35, .6), (1.0, 1.6), (.3, 2.3), (.08, 3.4)], 10, col=BLUE)
        for a, b in ((-14.8, -6.2), (6.2, 14.8), (-6.2, 6.2)):
            lv = (10, 27, float(yd(X)) - 8)
            for y0, y1 in zip(lv[:-1], lv[1:]): k.strut([[X, y0, a], [X, y0, b]], [[X, y1, b], [X, y1, a]], .9, 1.5, (1, 0, 0), BLUE)
            u = (54, 69, 84) if abs(a + b) else (64, 78, 90)
            for y0, y1 in zip(u[:-1], u[1:]): k.strut([[X, y0, a], [X, y0, b]], [[X, y1, b], [X, y1, a]], .8, 1.3, (1, 0, 0), BLUE); k.strut([[X, y0, a]], [[X, y0, b]], 1.4, 1.5, (0, 1, 0), BLUE)
            c, w = (a + b) / 2, (b - a) / 2 - .9; q = np.linspace(0, math.pi, 9); slab_x(k, 'paint', [(c - w - 1, 97.5), (c - w - 1, u[-1] + 1)] + [(c - w * math.cos(v), u[-1] + 1 + min(7., 95.6 - u[-1]) * math.sin(v)) for v in q] + [(c + w + 1, u[-1] + 1), (c + w + 1, 97.5)], X - 1.1, X + 1.1, BLUE)          # arched top panels
        k.box('paint', (X - 2.3, 97, -16.4), (X + 2.3, 99.4, 16.4), 9, col=BLUE); k.box('stone', (X - 9, -14, -21), (X + 9, 8, 21), 9, col=STONE); k.box('stone', (X - 10.5, -14, -22.5), (X + 10.5, 4, 22.5), 9, col=STONE); k.block([X, 54, 0], [3.4, 48, 16.5]); k.lamp([[X, 105.4, -14.8], [X, 105.4, 14.8]], '#ff2616', .5, 120, .4 if s > 0 else .9, .5)
        for d in (-1, 1):
            for z in (-17, 17): k.flood([X + d * 18, 9, z * 1.3], (-d * 12, 38, -z * .3), '#9fc4ff', 1.0, 32, 42); k.flood([X + d * 12, 50, z], (-d * 9, 42, -z * .25), '#9fc4ff', .9, 30, 42)
    P = C.points(48, 20); hx = x[1:-1]; hx = hx[np.abs(np.abs(hx) - H) > 4]
    for z in Z: br.cable(k, P, z, .34, BLUE, n=6); br.hangers(k, hx, C.y(hx), yd(hx) - .5, z, .17, BLUE); necklace(k, C, z, 14., '#a8c8ff')
    with k.named('manhattan-deck'):
        y = yd(x); road(k, x, y, ((-18, -9.2), (9.2, 18)), (-18.2, 18.2), BLUE); br.deck(k, x[::2], y[::2] - 6.4, -7.4, 7.4, .8, sidecol=BLUE); br.deck(k, x[::2], y[::2] - .6, -8.6, 8.6, .5, mat='paint', col='#4b4a48', sidecol=BLUE)
        for z in Z: br.truss(k, x, y - 7.2, y + .4, z, .6, .36, BLUE, 'warren')
        br.crossbeams(k, x, y - 1.4, -18, 18, .6, 1.5, BLUE); br.crossbeams(k, x, y - 7.6, -14.8, 14.8, .5, 1.1, BLUE); br.laces(k, x, y - 8, -14.6, 14.6, .36, BLUE)
        for a, b, dirn in ((-844., -e, -1), (e, 873., 1)):
            v = cuts(a, b, 14); g = k.ground(a if dirn < 0 else b, 0) + .7; ye = float(yd(e)); yv = lerp(ye, g, np.abs((v - (b if dirn < 0 else a)) / (b - a))); road(k, v, yv, ((-17.6, -1), (1, 17.6)), (-18, 18), BLUE); viaduct(k, v, yv, 18.2, STONE, arch=16); k.grid('stone', np.stack([np.stack([v, yv - 1.2, 0 * v - 18.2], 1), np.stack([v, yv - 1.2, 0 * v + 18.2], 1)], 1), col=STONE); br.along(k, v, yv / 2, 18.4, float(yv.mean()) / 2 + 1, step=70)
            X = (b if dirn < 0 else a) + dirn * 14; k.box('stone', (X - 26, -6, -24), (X + 26, ye - 1.4, 24), 12, col=STONE)                                               # anchorage with its colonnade
            for z in (-22, 22): k.box('stone', (X - 26, ye - 1.4, z - 2), (X + 26, ye + .4, z + 2), 13, col=STONE); i = cuts(X - 24, X + 24, 12); k.strut(np.stack([i, 0 * i + ye + .3, 0 * i + z], 1), np.stack([i, 0 * i + ye + 6.1, 0 * i + z], 1), 1.3, 1.6, (0, 0, 1), STONE); k.box('stone', (X - 26, ye + 6, z - 2), (X + 26, ye + 8.2, z + 2), 13, col=STONE)
            k.block([X, ye / 2, 0], [26, ye / 2 + 5, 24])
    br.along(k, x, yd(x) - 3.4, 18.4, 5, step=126); [br.along(k, P[::3, 0], P[::3, 1], .5, .8, step=62, z=z, kind='cable') for z in (-14.8, 14.8)]; spans(k, 'manhattan', [(-844, 0), (0, 0), (873, 0)], 26)

def williamsburg(k):
    GREY, STONE = '#8e979b', '#c3b59b'; H, S = 244., 181.; e = H + S; yd = lambda x: 47 - 4.6 * np.minimum(np.abs(np.asarray(x, float)) / H, 1) ** 2 - np.maximum(np.abs(x) - H, 0) * .032; C = br.Suspension(H, 100., 56., e, float(yd(e)) + 1, 0); x = cuts(-e, e, 96); Z = (-12.4, 12.4)
    for s in (-1, 1):
        X = H * s; leg = lambda y, a, b: np.array([X + a * lerp(6.0, 2.6, (y - 8) / 92), y, b * lerp(17.4, 12.4, smooth(8, 60, y))]); L = [8, 22, 35, 47, 60, 73, 86, 99]
        for y0, y1 in zip(L[:-1], L[1:]):
            for a in (-1, 1):
                for b in (-1, 1): k.strut([leg(y0, a, b)], [leg(y1, a, b)], 1.5, 1.5, (1, 0, 0), GREY)
                for f, g_ in (((a, -1), (a, 1)), ):
                    if not (y0 < yd(X) < y1): k.strut([leg(y0, *f), leg(y0, *g_)], [leg(y1, *g_), leg(y1, *f)], .7, .9, (1, 0, 0), GREY)
                    k.strut([leg(y1, *f)], [leg(y1, *g_)], .8, 1.1, (0, 1, 0), GREY)
            for b in (-1, 1): m = (y0 + y1) / 2; k.strut([leg(y0, -1, b), leg(y0, 1, b), leg(m, -1, b), leg(m, 1, b)], [leg(m, 1, b), leg(m, -1, b), leg(y1, 1, b), leg(y1, -1, b)], .45, .45, (0, 1, 0), GREY); k.strut([leg(y1, -1, b), leg(m, -1, b)], [leg(y1, 1, b), leg(m, 1, b)], .5, .6, (0, 1, 0), GREY)
        for z in Z: k.box('paint', (X - 3.4, 98.4, z - 2), (X + 3.4, 101.4, z + 2), col=GREY); k.lamp([[X, 102.6, z]], '#ff2616', .5, 120, .1 if s > 0 else .6, .5)
        for z in (-15, 15): k.box('stone', (X - 9, -14, z - 6.5), (X + 9, 8, z + 6.5), 9, col=STONE)
        k.block([X, 54, 0], [5, 48, 16]); [k.flood([X + d * 17, 9, z], (-d * 11, 40, -z * .3), '#ffe0b4', .9, 32, 42) for d in (-1, 1) for z in (-22, 22)]
    P = C.points(48, 6); hx = x[np.abs(x) < H - 6]; [(br.cable(k, P, z, .34, GREY, n=6), br.hangers(k, hx, C.y(hx), yd(hx) + 3, z, .17, GREY), necklace(k, C, z, 14., '#ffe9c4')) for z in Z]
    with k.named('williamsburg-deck'):
        y = yd(x); road(k, x, y, ((-18, -9.6), (9.6, 18)), (-18.2, 18.2), GREY); br.deck(k, x[::2], y[::2], -9, 9, .8, sidecol=GREY); br.truss(k, x, y - 6.6, y + 5.4, Z[0], .8, .5, GREY, 'x'); br.truss(k, x, y - 6.6, y + 5.4, Z[1], .8, .5, GREY, 'x'); br.crossbeams(k, x, y - 1.6, -18, 18, .6, 1.6, GREY); br.laces(k, x, y + 5.6, *Z, .4, GREY); br.crossbeams(k, x[::2], y[::2] + 5.6, *Z, .5, .7, GREY); br.laces(k, x, y - 6.8, *Z, .4, GREY)
        for s in (-1, 1): v = np.array([H + 60, H + 120]) * s; [k.strut([[a, k.ground(a, z) - 6 if k.ground(a, 0) > 2 else -12, z * 1.1]], [[a, float(yd(a)) - 6.6, z]], 1.3, 1.3, (1, 0, 0), GREY) for a in v for z in Z]                                     # the side spans stand on their own legs
        inv = lambda p: ((np.array([p[0], 0, p[1]]) - k.T) @ k.R)[[0, 2]]; ye = float(yd(e))
        for path in ([(e, 0.), (590., 0.), inv((2230, 2128)), inv((2450, 2246))], [(-e, 0.), (-890., 0.)]):
            with k.bend(path) as E: v = cuts(0, E, 18); g = k.ground(E, 0) + .7; yv = lerp(ye, g, v / E); road(k, v, yv, ((-17.6, -1), (1, 17.6)), (-18, 18), GREY); viaduct(k, v, yv, 18.2, STONE, arch=16); k.grid('stone', np.stack([np.stack([v, yv - 1.2, 0 * v - 18.2], 1), np.stack([v, yv - 1.2, 0 * v + 18.2], 1)], 1), col=STONE); br.along(k, v, yv / 2, 18.4, float(yv.mean()) / 2 + 1, step=70); spans(k, 'williamsburg', [(0, 0), (E / 2, 0), (E, 0)], 26)
            X = path[0][0]; s = np.sign(X); k.box('stone', (X - 6, -6, -23), (X + s * 34, ye - 1.4, 23), 12, col=STONE); k.block([X + s * 14, ye / 2, 0], [20, ye / 2 + 1, 23])
    br.along(k, x, yd(x) - .8, 18.4, 6.4, step=122); [br.along(k, P[::3, 0], P[::3, 1], .5, .8, step=62, z=z, kind='cable') for z in Z]; spans(k, 'williamsburg', [(-e, 0), (0, 0), (e, 0)], 26)

def rivers(k):
    at = lambda A, b, t: (np.array([A[0], 0, A[1]]) + frame(b)[:, 0] * t, frame(b))
    for f, A, b, t in ((brooklyn, (-1132, 2080), 136.3, 865), (manhattan, (-367, 1786), 157.0, 844), (williamsburg, (953, 1607), 111.8, 596)):
        o, R = at(A, b, t)
        with k.at(o, R), k.named(f.__name__): f(k); k.point(f.__name__, (0, 45, 0))
