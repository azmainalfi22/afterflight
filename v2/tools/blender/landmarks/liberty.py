"""The Statue of Liberty: the figure is carved from a distance field (cloth as folded layers over a body), then reduced to a mesh the game can carry.
Figure axes: x the way she faces, y up from her feet, z to her right. Metres; the flame ends at 46."""
import math, os, tempfile
import numpy as np
from skimage.measure import marching_cubes
from kit import cuts, frame, lerp, rot, smooth, unit

GREEN, GOLD, GRANITE = '#86b7a5', '#ffc45a', '#c9bda6'
smin = lambda a, b, k: np.minimum(a, b) - np.maximum(k - np.abs(a - b), 0) ** 2 / (4 * k)
smax = lambda a, b, k: -smin(-a, -b, k)
def ball(P, c, r): return np.sqrt(sum(((P[i] - c[i]) / r[i]) ** 2 for i in range(3))) * min(r) - min(r)
def limb(P, a, b, r0, r1):
    a, b = np.array(a, float), np.array(b, float); d = b - a; t = np.clip(sum((P[i] - a[i]) * d[i] for i in range(3)) / (d @ d), 0, 1); return np.sqrt(sum((P[i] - a[i] - d[i] * t) ** 2 for i in range(3))) - (r0 + (r1 - r0) * t)
def slab(P, c, ax, h, r=.08): q = [np.abs(sum((P[j] - c[j]) * ax[j][i] for j in range(3))) - h[i] + r for i in range(3)]; return np.sqrt(sum(np.maximum(v, 0) ** 2 for v in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r
pleat = lambda f, p=.62: np.abs(np.sin(f)) ** p - .66          # round ridges, sharp valleys: how heavy cloth hangs

Y = [0, 1.2, 5, 10, 14, 17, 20.3, 23, 25.3, 27., 28.2, 29.2]
A = [4.9, 4.6, 4.15, 3.75, 3.6, 3.5, 3.05, 3.25, 3.2, 2.5, 1.7, 1.2]; B = [5.3, 5.0, 4.5, 4.2, 4.3, 4.35, 3.8, 4.0, 4.4, 4.15, 2.7, 1.35]

def body(P):
    x, y, z = P; yy = np.linspace(-1, 30, 400); k = np.hanning(25); k /= k.sum(); sm = lambda v: np.interp(y, yy[12:-12], np.convolve(np.interp(yy, Y, v), k, 'valid')); a, b = sm(A), sm(B); cx = -.25 * smooth(2, 26, y) + .35 * np.exp(-((y - 15) / 6) ** 2); cz = .28 * np.sin(y / 27 * math.pi)
    X, Z = x - cx, z - cz; th = np.arctan2(Z / b, X / a); r = (np.abs(X / a) ** 2.2 + np.abs(Z / b) ** 2.2 + 1e-9) ** (1 / 2.2); s = np.minimum(a, b); low = 1 - smooth(15, 19, y)
    knee = np.exp(-((th + .42) / .42) ** 2 - ((y - 10.2) / 3.6) ** 2)                                      # the bent left knee presses through the skirt
    skirt = (.86 - .026 * np.clip(y, 0, 17)) * pleat(5.5 * th + .9 * np.sin(2 * th + .5) + .35 * np.sin(y * .30 + 3 * th)) * (1 - .75 * knee) + .20 * pleat(13 * th + .5 * np.sin(y * .5)) + .75 * knee + .35 * np.exp(-(y / 1.6) ** 2)
    chest = .34 * pleat(8 * th + .55 * y + .8 * np.sin(th * 2)) * smooth(18, 21, y) * (1 - smooth(27.2, 28.6, y)) + .55 * (np.exp(-((th - .42) / .30) ** 2 - ((y - 24.6) / 1.5) ** 2) + np.exp(-((th + .42) / .30) ** 2 - ((y - 24.6) / 1.5) ** 2)) - .20 * np.exp(-((y - 21.3) / .5) ** 2)
    f = r * s - s - skirt * low - chest * (1 - low); d = smax(f, y - 29.4, .4); d = smax(d, -y, .1)
    # the mantle: over the left shoulder, across the body to the right hip, its hem falling lower on her left
    s_ = np.sin(th); top = 22.6 - 4.6 * s_ + .5 * np.sin(3 * th); hem = 8.2 + 2.6 * s_ + 1.2 * np.cos(th * 2 + .4) + .45 * np.abs(np.sin(th * 7)); w = .50 + .52 * pleat(4.2 * th * .55 + .62 * y + .5 * np.sin(th * 3 + y * .2)) * (1 - .4 * np.exp(-((y - hem) / 1.5) ** 2)) + .16 * pleat(1.5 * y + 5 * th); m = r * s - s - .30 * low - w; m = smax(smax(m, (hem - y) * .8, .25), (y - top) * .75, .5); d = smin(d, m, .22)
    # cloth hanging from the left forearm in a cascade
    q = [x - 1.2, y - 15.2, z + 4.9 - .25 * np.sin(y * .5)]; c = np.sqrt((np.maximum(np.abs(q[0]) - 1.35, 0)) ** 2 + np.maximum(np.abs(q[2]) - .45, 0) ** 2) - .42 - .40 * pleat(2.6 * q[0] + .25 * y, .8); c = smax(c, np.abs(q[1] - .6 * np.abs(np.sin(q[0] * 2.4))) - 6.4, .3); d = smin(d, c, .5)
    # right arm up with its fallen sleeve, bare from below the elbow; left arm round the tablet
    sl = limb(P, (-.3, 25.7, 3.2), (-.15, 30.6, 5.35), 1.75, 1.15) - .24 * pleat(2.6 * y + 3 * np.arctan2(z - 4.4, x)); d = smin(d, sl, .7); d = smin(d, limb(P, (-.15, 30.2, 5.2), (0., 32.2, 5.8), .98, .86), .25); d = smin(d, limb(P, (0., 32.2, 5.8), (.45, 37.3, 5.95), .84, .56), .3); d = smin(d, ball(P, (.55, 38.15, 5.95), (.72, .95, .62)), .3)
    for i in range(4): d = smin(d, limb(P, (.05, 37.75 + i * .30, 5.35), (1.12, 37.85 + i * .30, 5.75), .19, .17), .08)
    d = smin(d, limb(P, (-.3, 26., -3.4), (.1, 20.9, -4.9), 1.5, 1.2) - .12 * pleat(2.2 * y + 2 * x), .6); d = smin(d, limb(P, (.1, 20.9, -4.9), (3.2, 20.4, -4.6), .95, .55), .4); d = smin(d, ball(P, (3.6, 20.4, -4.6), (.75, .5, .7)), .25)
    d = smin(d, limb(P, (-.15, 28., 0), (.0, 30.6, 0), 1.32, 1.12), .5)
    for zz, xx in ((-1.7, 4.75), (2.2, 3.3)): d = smin(d, smax(ball(P, (xx, .35, zz), (1.7, .62, .72)), -y, .05), .15)
    n = unit([.80, .10, -.59]); u = unit(np.cross([.10, 1., .16], n)); v = np.cross(n, u); ax = np.stack([u, v, n], 1); t = slab(P, (2.35, 23., -5.15), ax, (2.07, 3.6, .30)); f = slab(P, np.array([2.35, 23., -5.15]) + n * .32, ax, (1.72, 3.25, .10)); d = np.minimum(d, smax(t, -f, .05))
    return d

def head(P):
    x, y, z = P; az = np.abs(z); Q = (x, y, az); d = ball(P, (-.15, 32.3, 0), (1.85, 2.15, 1.58)); d = smin(d, ball(P, (.55, 31.1, 0), (1.12, 1.55, 1.12)), .5); d = smin(d, ball(P, (1.25, 30.15, 0), (.42, .40, .48)), .35); d = smin(d, limb(P, (-.15, 28., 0), (.0, 30.6, 0), 1.32, 1.10), .35)
    d = smin(d, ball(Q, (1.05, 31.35, .72), (.55, .55, .45)), .35); d = smin(d, limb(Q, (1.52, 32.55, .16), (1.18, 32.55, 1.02), .24, .20), .16); d = smax(d, -ball(Q, (1.80, 32.08, .60), (.46, .30, .40)), .12); d = smin(d, ball(Q, (1.22, 32.08, .60), (.34, .21, .30)), .03); d = smin(d, limb(Q, (1.50, 32.26, .32), (1.32, 32.24, .90), .07, .06), .04)
    d = smin(d, limb(P, (1.58, 32.5, 0), (1.98, 31.48, 0), .17, .25), .14); d = smin(d, ball(Q, (1.72, 31.42, .17), (.20, .15, .16)), .08); d = smin(d, limb(Q, (1.62, 30.93, 0), (1.44, 30.88, .40), .17, .09), .06); d = smin(d, limb(Q, (1.60, 30.70, 0), (1.42, 30.76, .34), .19, .10), .05)
    wav = .11 * np.sin(5.5 * (y + .5 * x) + 1.2 * np.sin(z * 2)) ; hair = smax(ball(P, (-.55, 32.65, 0), (2.02, 2.15, 1.98)) - wav, (x - .72 - .35 * (y - 32) * .6), .22); hair = smin(hair, ball(P, (-2.35, 31.5, 0), (.95, .85, .95)) - .07 * np.sin(8 * y), .3); hair = smin(hair, limb(Q, (-.9, 31.2, 1.35), (-.6, 28.7, 1.45), .55, .30) - .07 * np.sin(6 * y), .3); return smin(d, hair, .10)

def carve(f, lo, hi, step, target):
    """Surface of a field, cut down to `target` triangles by Blender, which keeps the folds and drops the flats."""
    import bpy
    ax = [np.arange(a, b + step, step) for a, b in zip(lo, hi)]; P = np.meshgrid(*ax, indexing='ij'); d = f([p.astype(np.float32) for p in P]); V, F, _, _ = marching_cubes(np.asarray(d, np.float32), 0., spacing=(step,) * 3); V = V + np.array(lo)
    me = bpy.data.meshes.new('s'); me.from_pydata(V.tolist(), [], F.tolist()); o = bpy.data.objects.new('s', me); bpy.context.scene.collection.objects.link(o); m = o.modifiers.new('sm', 'SMOOTH'); m.factor, m.iterations = .5, 2; m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, target / len(F)); m.use_collapse_triangulate = True
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); v = np.empty(len(e.vertices) * 3); e.vertices.foreach_get('co', v); e.calc_loop_triangles(); t = np.empty(len(e.loop_triangles) * 3, np.int32); e.loop_triangles.foreach_get('vertices', t); bpy.data.objects.remove(o); v, t = v.reshape(-1, 3), t.reshape(-1, 3)
    a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]; vol = np.einsum('ij,ij->i', a, np.cross(b, c)).sum(); return v, (t if vol > 0 else t[:, ::-1])

def hollows(V, F):
    """Per-vertex tint from curvature, evened out over a few rings of neighbours."""
    E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); n = len(V); cnt = np.bincount(E[:, 0], minlength=n) + np.bincount(E[:, 1], minlength=n); avg = lambda q: np.stack([np.bincount(E[:, 0], q[E[:, 1], i], n) + np.bincount(E[:, 1], q[E[:, 0], i], n) for i in range(q.shape[1])], 1) / np.maximum(cnt, 1)[:, None]
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); N = np.zeros_like(V); [np.add.at(N, F[:, i], fn) for i in range(3)]; N = unit(N); S = V
    for _ in range(5): S = avg(S)
    c = ((S - V) * N).sum(1)[:, None]; c = (c + avg(c)) / 2; c = c / (np.percentile(np.abs(c), 85) + 1e-6); d = np.clip(-c, -1, 1.6); return np.where(d < 0, 1 + d * .52, 1 + d * .16) * np.where(d < 0, [.92, 1.02, .98], [1.04, 1.0, 1.0])

def figure(tris=(10800, 2900)):
    """Carved once and kept in the temp folder: it only changes with this file."""
    p = os.path.join(tempfile.gettempdir(), f'liberty-{hash((os.path.getmtime(__file__), tris)) & 0xffffffff:x}.npz')
    if not os.path.exists(p): b = carve(body, (-7, -.3, -8.2), (7.6, 39.8, 7.6), .13, tris[0]); h = carve(head, (-3.8, 28.6, -2.8), (2.8, 35.2, 2.8), .055, tris[1]); np.savez(p, bv=b[0], bf=b[1], hv=h[0], hf=h[1])
    z = np.load(p); return z['bv'], z['bf'], z['hv'], z['hf']

def liberty(k):
    x, z = k.site.at(40.68925, -74.04450); g = 4.6
    with k.at((x, g, z), frame(149)), k.named('liberty'):
        k.site_(0, 0, 58); k.point('liberty', (0, 68, 0)); k.point('torch', (.62, 90, 5.95))
        # Fort Wood: eleven points of granite, then the stepped foundation
        t = np.arange(22) * math.pi / 11; star = lambda R, r: np.array([((R if i % 2 == 0 else r) * math.cos(a), (R if i % 2 == 0 else r) * math.sin(a)) for i, a in enumerate(t)]); k.prism('stone', star(50, 36.5), -8, 7.6, step=9, col='#b3a68e', topmat='concrete', topcol='#a29a88')
        k.prism('stone', star(49.9, 36.4), 7.6, 9.3, holes=[star(47.6, 35.0)], step=9, col='#c4b79e'); k.prism('concrete', star(40, 30), 7.6, 8.4, step=12, col='#8f9a6a', topcol='#6f8050')
        sq = lambda h, y, c=0.: np.array([(h, y, -h + c), (h - c, y, -h), (-h + c, y, -h), (-h, y, -h + c), (-h, y, h - c), (-h + c, y, h), (h - c, y, h), (h, y, h - c)] if c else [(h, y, -h), (-h, y, -h), (-h, y, h), (h, y, h)])
        k.loft('stone', [sq(17, 7.6), sq(16, 12), sq(16, 12.01), sq(15.2, 12.01), sq(14.6, 16), sq(13.9, 16.01), sq(13.3, 19.8)], cap=(False, True), col=GRANITE)
        P = lambda y: 9.9 - 2.75 * np.clip((y - 19.8) / 25, 0, 1)                                   # the pedestal leans in as it rises
        k.loft('stone', [sq(10.6, 19.8, .5), sq(10.4, 22.4, .5), sq(P(22.4), 22.41, .5)] + [sq(P(y), y, .5) for y in (25, 27.4)] + [sq(P(27.4) + .7, 27.41, .5), sq(P(27.4) + .8, 28.8, .5), sq(P(28.8), 28.81, .5)] + [sq(P(y), y, .5) for y in (30.2,)], cap=(False, True), col=GRANITE)
        for q in range(4):
            with k.at((0, 0, 0), rot(q * math.pi / 2)):
                for i in range(-4, 5): k.box('stone', (P(28) + .75, 27.65, i * 1.75 - .55), (P(28) + 1.0, 28.6, i * 1.75 + .55), col='#d9cdb6')
                for s in (-1, 1): k.loft('stone', [[(P(y), y, s * (P(y) - .5)), (P(y) - 3, y, s * (P(y) - .5)), (P(y) - 3, y, s * (P(y) - 4.3)), (P(y), y, s * (P(y) - 4.3))][::-s] for y in (30.2, 34, 39.6)], cap=(False, False), col=GRANITE)
                for i in (-1.5, -.5, .5, 1.5): k.loft('stone', [[(P(y) - .5 + a * r, y, i * 2.05 + b * r) for a, b in ((1, -1), (-1, -1), (-1, 1), (1, 1))] for y, r in ((30.2, .55), (31, .55), (31.01, .42), (38.6, .38), (38.61, .55), (39.6, .55))], cap=(False, False), col='#d9cdb6')
        k.box('metal', (-5.4, 30.2, -5.4), (5.4, 39.6, 5.4), 5, col='#15191b'); k.loft('stone', [sq(P(39.6) + .1, 39.6, .5), sq(P(41.4) + .1, 41.4, .5), sq(P(41.4) + .75, 41.41, .5), sq(P(41.4) + .95, 42.8, .5), sq(P(41.4) + .95, 43.5, .5), sq(P(42) - .3, 43.51, .5), sq(P(45) - .3, 46.3, .5), sq(P(45) - .1, 46.31, .5), sq(P(45) - .1, 46.9, .5)], cap=(True, True), col=GRANITE)
        with k.at((0, 46.9, 0)):
            bv, bf, hv, hf = figure(); shade = hollows
            from kit import lin
            cyl = lambda v: np.stack([np.arctan2(v[:, 2], v[:, 0]) * 4.6, v[:, 1]], 1)
            for v, f in ((bv, bf), (hv, hf)): u = cyl(v); k.add('patina', v, f, col=np.clip(lin(GREEN) * shade(v, f), 0, 1), uv=u, sm=62)
            # diadem with its row of windows, and the seven rays
            tilt = lambda p: np.asarray(p) @ np.array([[math.cos(.20), -math.sin(.20), 0], [math.sin(.20), math.cos(.20), 0], [0, 0, 1]]).T + [-.12, 33.40, 0]; a = np.linspace(-2.15, 2.15, 31); e = lambda r, y, up=0: tilt(np.stack([r * 1.12 * np.cos(a), y + up * np.cos(a / 2.15 * 1.57) ** .7, -r * np.sin(a) * .98], 1))
            rim = [e(1.78, 0), e(1.96, .05), e(2.02, .30), e(2.06, .30), e(2.12, .62), e(2.20, .62, .10), e(2.24, .86, .34), e(2.08, .86, .34), e(1.9, .5)]; k.grid('patina', np.stack(rim, 1), col=GREEN, sm=40, uv=np.zeros((31 * len(rim), 2)))
            w = np.linspace(-1.35, 1.35, 25); c = tilt(np.stack([2.115 * 1.12 * np.cos(w), 0 * w + .46, -2.115 * np.sin(w) * .98], 1)); d = np.stack([np.cos(w), 0 * w, -np.sin(w)], 1); k.boxes('glowbar', c + d * .02, (.09, .24, .11), np.stack([d, np.tile([0, 1., 0], (25, 1)), np.cross(d, [0, 1., 0])], 2), '#ffdca0')
            for q in np.radians([-72, -48, -24, 0, 24, 48, 72]):
                o = np.array([-.05, 33.75, 0]); d = unit([.26, math.cos(q), math.sin(q)]); L = 5.25; u_ = unit(np.cross(d, [1, 0, 0])); v_ = np.cross(d, u_); r = lambda s, w: o + d * s + np.array([u_ * w, v_ * w * .55, -u_ * w, -v_ * w * .55]); k.loft('patina', [r(1.55, .34), r(L * .72, .20), r(L, .03)], cap=(False, True), col=GREEN)
            # torch: handle, gallery, gilded flame
            with k.at((.62, 0, 5.95)):
                k.lathe('patina', [(.05, 35.9), (.30, 36.1), (.26, 36.9), (.40, 37.2), (.36, 39.3), (.56, 39.9), (.50, 40.2), (.95, 40.8), (1.55, 41.2), (1.75, 41.25), (1.75, 41.55), (1.55, 41.56), (.9, 41.6), (.9, 42.1), (.05, 42.15)], 20, col=GREEN, sm=35)
                k.lathe('patina', [(1.70, 42.35), (1.76, 42.40), (1.70, 42.50)], 20, col=GREEN); q = np.arange(16) * math.pi / 8; b = np.stack([1.68 * np.cos(q), 0 * q + 41.5, 1.68 * np.sin(q)], 1); k.strut(b, b + [0, .95, 0], .07, .07, (1, 0, 0), GREEN)
                n, R = 18, []
                for y, r in ((42.0, .72), (42.5, .98), (43.1, 1.06), (43.8, .92), (44.5, .66), (45.2, .38), (45.8, .15), (46.15, .02)): q = -np.arange(n) * 2 * math.pi / n; w = r * (1 + .16 * np.sin(3 * q + y * 2.1) + .07 * np.sin(7 * q - y * 3)); R.append(np.stack([w * np.cos(q) + .16 * math.sin(y * 1.7), 0 * q + y, w * np.sin(q)], 1))
                k.loft('glowbar', R, cap=(True, True), col=(1.0, .42, .07), sm=70, uv=np.full((len(R), n + 1, 2), .5)); k.lamp([[0, 43.4, 0]], '#ffb040', 1.0, 48); k.flood([[2.6, 41.8, 0], [-2.6, 41.8, 0]], [[-2.3, 1.6, 0], [2.3, 1.6, 0]], '#ffbe60', 2.2, 70, 3); k.flood([0, 46.8, 0], (-.3, -1, -.5), '#ffb450', .55, 80, 9)
        for q in (-62, -22, 22, 62, 118, 180, 242): a = math.radians(q); d = np.array([math.cos(a), 0, math.sin(a)]); k.flood(d * 43 + [0, 9.8, 0], np.array([0, 64, 0]) - d * 43, '#f1ffe9', 1.25 if abs(q) < 90 else .7, 30, 62)
        for q in range(4): d = np.array([math.cos(q * math.pi / 2), 0, math.sin(q * math.pi / 2)]); k.flood(d * 21 + [0, 9, 0], -d * .33 + [0, 1, 0], '#ffe3b4', .9, 42, 22)
        for i in range(11):                                                                 # the ramparts, washed from the moat side
            q = (i * 2 + 1) * math.pi / 11; d = np.array([math.cos(q), 0, math.sin(q)]); k.flood(d * 55 + [0, -.5, 0], -d + [0, .28, 0], '#ffcf94', .55, 62, 15)
        a = np.arange(11) * 2 * math.pi / 11; k.lamp(np.stack([44 * np.cos(a), 0 * a + 11.6, 44 * np.sin(a)], 1), '#ffe2b0', .28, 30); k.lamp([[.62, 93.4, 5.95]], '#ff2616', .4, 90, .35, .5)
        for a, b, h in ((-4, 9, 40), (9, 20, 15.5), (20, 47, 9.5), (47, 74, 5.6)): k.block([0, (a + b) / 2, 0], [h, (b - a) / 2, h])
        k.block([0, 78, 0], [3, 5, 3]); k.block([.3, 85, 5.8], [2, 9, 2])
