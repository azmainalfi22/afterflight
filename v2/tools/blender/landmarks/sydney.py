"""Sydney: Harbour Bridge, Opera House, Sydney Tower."""
import math
import numpy as np, shapely
from shapely import affinity
from kit import cuts, frame, lerp, lin, rot, smooth, unit
from common import run
import bridge as br, tex as T

GREY, GRANITE = '#747a7c', '#d6c9b2'

# ---------------------------------------------------------------- Harbour Bridge
def pylon_ring(hx, hz, y, g=0., gw=.26, z0=0.):
    """Rectangle with a tall recess of depth g in the middle of each side, anticlockwise from above when walked upwards."""
    a, b = hx * gw, hz * gw; p = [(hx, -hz), (hx, -b), (hx - g, -b), (hx - g, b), (hx, b), (hx, hz), (a, hz), (a, hz - g), (-a, hz - g), (-a, hz), (-hx, hz), (-hx, b), (-hx + g, b), (-hx + g, -b), (-hx, -b), (-hx, -hz), (-a, -hz), (-a, -hz + g), (a, -hz + g), (a, -hz)]; p = np.array(p[::-1]); return np.stack([p[:, 0], np.full(20, float(y)), p[:, 1] + z0], 1)

def harbour_bridge(k):
    S, n = 251.5, 28; x = cuts(-S, S, n); u = x / S; yb = 115.7 - 106.7 * u ** 2; yt = 134 - 110.4 * u ** 2 + 42.7 * u ** 4; dy = lambda q: 59 - np.minimum(np.abs(q), S) ** 2 / (80 * S); D = dy(x); up = (0, 0, 1)
    P = lambda y, z: np.stack([x, y, 0 * x + z], 1)
    for z in (-15, 15):
        heavy = 2.3 + 1.6 * np.abs(u[:-1] + u[1:]) / 2                                       # the lower chord carries the load and is deepest at the bearings
        k.beam('paint', P(yb, z)[:-1], P(yb, z)[1:], 1.5, heavy, up, GREY); k.beam('paint', P(yt, z)[:-1], P(yt, z)[1:], 1.3, 1.9, up, GREY)
        for o in (-.55, .55): k.strut(P(yb, z + o), P(yt, z + o), .42, 1.25, up, GREY)                     # posts are pairs of plates laced together
        i = np.arange(n); L = i < n // 2; a, b = np.where(L[:, None], P(yt, z)[:-1], P(yb, z)[:-1]), np.where(L[:, None], P(yb, z)[1:], P(yt, z)[1:])
        for o in (-.5, .5): k.strut(a + [0, 0, o], b + [0, 0, o], .4, 1.1, up, GREY)
        w = np.linspace(.06, .94, 9)
        for A, B_ in ((P(yb, z), P(yt, z)), (a, b)):
            q = A[:, None] + (B_ - A)[:, None] * w[None, :, None]; s = np.where(np.arange(9) % 2, -.5, .5)[None, :, None] * np.array([0, 0, 1.]); q = q + s; k.strut(q[:, :-1].reshape(-1, 3), q[:, 1:].reshape(-1, 3), .16, .22, up, GREY)
        gus = np.concatenate([P(yb, z), P(yt, z)]); k.boxes('paint', gus, (3.6, 3.4, 1.75), col=GREY)               # gusset plates at the joints
        m = yb - D > 3; hang = P(yb, z)[m]; k.strut(P(D - 2, z)[m], hang, .75, .55, up, GREY); m = D - yb > 5; k.strut(P(yb, z)[m], P(D - 2, z)[m], 1.1, 1.1, up, GREY)
        r = np.stack([x, yt + 2.2, 0 * x + z + .7 * np.sign(z)], 1); k.strut(r[:-1], r[1:], .1, .1, up, GREY); k.strut(np.stack([x, yt + .9, r[:, 2]], 1), r, .1, .1, (1, 0, 0), GREY)                        # the climbers' rail
    for y, w in ((yt, .9), (yb, 1.0)):                                                           # wind bracing between the two arches
        clear = np.abs(y - D - 3) > 8; q = P(y, 0); a, b = q + [0, 0, -15], q + [0, 0, 15]; k.strut(a[clear], b[clear], w, w * 1.3, (0, 1, 0), GREY); c = clear[:-1] & clear[1:]; mid = (q[:-1] + q[1:]) / 2
        for s in (-15, 15): k.strut((q[:-1] + [0, 0, s])[c], (q[1:] - [0, 0, s])[c], .55, .7, (0, 1, 0), GREY)
    c = np.abs(u) < .72                                                                                # sway frames up through the arch, above the traffic
    for s in (-1, 1): k.strut(np.stack([x, np.maximum(yb, D + 9), 0 * x + 15 * s], 1)[c], np.stack([x, yt - 1, 0 * x - 15 * s], 1)[c], .4, .5, (1, 0, 0), GREY)

    def roadway(x, y, rails=True, lampstep=36.):
        br.deck(k, x, y, -14, 14, 1.1, sidecol=GREY); br.deck(k, x, y, 16.2, 23.4, 1.1, sidecol=GREY); br.deck(k, x, y, -23.4, -16.2, 1.1, mat='paint', col='#4a4540', sidecol=GREY)
        for z in (-22.2, -20.7, -18.7, -17.2): k.strut(*(lambda p: (p[:-1], p[1:]))(np.stack([x, y + .1, 0 * x + z], 1)), .12, .2, (0, 1, 0), '#a08a78')
        for z, h in ((-24.2, 2.6), (24.2, 2.6), (-14.6, 1.2), (14.6, 1.2), (15.7, 1.2), (-15.7, 1.2)): br.fence(k, x, y, z, h, GREY, 6)
        for z in (-24.4, 24.4): br.parapet(k, x, y, z, 1.9, .5, 'paint', GREY, -1.6)
        s = np.arange(x[0] + 9, x[-1], lampstep); q = np.interp(s, x, y)
        for z in (-13.2, 13.2, 22.4):
            i = -np.sign(z); a = np.stack([s, q, 0 * s + z], 1); b = a + [0, 9.5, 0]; k.strut(a, b, .22, .22, (1, 0, 0), GREY); k.strut(b, b + [0, .5, 2.4 * i], .16, .16, (1, 0, 0), GREY); k.lamp(b + [0, .3, 2.4 * i], '#ffcf8a', .42, 55)
            for v in b[::2]: k.flood(v + [0, 0, 2 * i], (0, -1, 0), '#ffc98a', .5, 78, 12, part='road')
    fx = np.unique(np.concatenate([x, (x[1:] + x[:-1]) / 2]))
    with k.named('road'): roadway(fx, dy(fx))
    br.crossbeams(k, x, D - 2.9, -24.4, 24.4, 1.0, 3.4, GREY)
    for z in (-21, -15, -9, -3, 3, 9, 15, 21): k.strut(P(D - 2.1, z)[:-1], P(D - 2.1, z)[1:], .5, 1.7, (0, 1, 0), GREY)
    br.laces(k, x, D - 3.6, -15, 15, .5, GREY, True)

    # approaches: steel deck spans on granite piers, then solid ground
    for s, end, L in ((-1, 853, None), (1, 0, [(283, 0), (330, 0), (377, -10), (440, -28), (512, -62), (575, -106), (650, -172), (712, -234)])):
        prof = lambda q, gy, E: lerp(dy(S) - (q - S) * .022, gy, smooth(S + 60, E, q) ** .9)
        def span(end, off=0., st=5):
            gy = k.ground(end * (s if L is None else 1), 0) + .7; q = cuts(283 - off, end, round((end - 283 + off) / 9)); X = q * s if L is None else q; o = np.argsort(X); y = prof(q + off, gy, end + off)
            with k.named('road'): roadway(X[o], y[o])
            e = [283 - off + 52 * i for i in range(st + 1)]; e = [v for v in e if v < end - 40]
            for a, b in zip(e[:-1], e[1:]):
                t = cuts(a, b, 8); yy = prof(t + off, gy, end + off) - 1.6; TX = t * s if L is None else t; dep = 7.5
                for z in (-15, 15): br.truss(k, TX, yy - dep, yy, z, .9, .6, GREY, 'warren')
                br.crossbeams(k, TX, yy - .5, -23, 23, .7, 1.6, GREY); br.laces(k, TX, yy - dep, -15, 15, .45, GREY, True)
            for v in e[1:]:                                                                    # paired tapering piers
                top = prof(v + off, gy, end + off) - 9.6; px = v * s if L is None else v
                for z in (-15, 15): g = k.ground(px, z) - 4; k.loft('stone', [pylon_ring(3.4 + (top - y) * .025, 5.2 + (top - y) * .03, y, .0, z0=z) + [px, 0, 0] for y in cuts(g, top, 4)] + [pylon_ring(4.2, 6, top, z0=z) + [px, 0, 0], pylon_ring(4.2, 6, top + 1.2, z0=z) + [px, 0, 0]], col=GRANITE)
            v = np.linspace(e[-1] + 4, end, 9); top = prof(v + off, gy, end + off) - 1.2; vx = v * s if L is None else v                                           # walled ramp to the end
            for z in (-24, 24): base = np.array([k.ground(a, z) - 6 for a in vx]); k.grid('stone', np.stack([np.stack([vx, np.minimum(base, top - .5), 0 * v + z], 1), np.stack([vx, top, 0 * v + z], 1)], 1), col=GRANITE, flip=(z < 0) == (vx[-1] > vx[0]))
            for w0 in (0,): b0 = min(k.ground(vx[0], z) for z in (-24, 0, 24)) - 6; k.box('stone', (vx[0] - 2, b0, -24.2), (vx[0] + 2, top[0], 24.2), 14, col=GRANITE)
            br.along(k, X[o], y[o] - 2, 24.5, 3.5, step=70)
        if L is None: span(end)
        else:
            with k.bend([(a, b) for a, b in L]) as E: span(E + 0., 283)

    for s in (-1, 1):                                                                            # abutment towers and the four pylons
        c = 269 * s; yd = 53.6
        for z in (-31, 31):
            q = lambda y, hx, hz, g=0., gw=.26: pylon_ring(hx, hz, y, g, gw, z) + [c, 0, 0]
            k.loft('stone', [q(-6, 18.5, 12), q(4, 18.2, 11.8), q(4, 17, 10.8), q(16, 16.5, 10.4), q(30, 15.9, 10), q(44, 15.3, 9.6), q(49, 15.1, 9.4), q(49, 15.9, 10.1), q(52, 15.9, 10.1)], cap=(False, True), col=GRANITE)
            k.loft('stone', [q(52, 12.6, 7.9), q(56, 12.5, 7.8), q(58, 12.4, 7.7), q(58, 12.4, 7.7, 1.1), q(68, 11.9, 7.4, 1.1), q(77, 11.5, 7.1, 1.1), q(77, 11.5, 7.1), q(79, 11.4, 7.), q(79, 12.1, 7.7), q(80.4, 12.1, 7.7), q(80.4, 10.6, 6.3), q(84.4, 10.4, 6.1), q(84.4, 8.8, 5.), q(87, 8.6, 4.9), q(87, 6.2, 3.6), q(89, 6.1, 3.5)], cap=(False, True), col=GRANITE)
            for a in (-1, 1):                                                                   # slit windows in the recesses and the doorways of the footway
                k.box('metal', (c - 1.6, 60, z + a * 6.62), (c + 1.6, 75, z + a * 6.3), col='#1b2226', faces='zZ'); k.box('metal', (c + a * 11.25, 60, z - 1), (c + a * 10.9, 75, z + 1), col='#1b2226', faces='xX'); k.box('metal', (c + a * 12.62, 52.2, z - 1.6), (c + a * 12.2, 56, z + 1.6), col='#14181a', faces='xX')
            k.block([c, 26, z], [16, 27, 10]); k.block([c, 71, z], [12, 18, 7.5]); k.lamp([[c, 90.5, z]], '#ff3020', .6, 90, .3, .4)
            for a, b in ((-20, -13), (20, -13), (0, -14 * np.sign(z)), (0, 24 * np.sign(z))):
                p = np.array([c + a, 50.5 if abs(a) else 53, z + (b if not abs(a) else 0)]); k.flood(p, np.array([c, 80, z]) - p, '#ffd7a0', 1.1, 42, 26)
            k.flood([c, 3, z + np.sign(z) * 30], (0, .8, -np.sign(z)), '#ffd7a0', .8, 45, 40)
        k.box('stone', (c - 12, -6, -20.6), (c + 12, 49, 20.6), 11, col=GRANITE, faces='xX')
        k.box('stone', (c - 16, 47, -21.4), (c + 16, 51.6, 21.4), 11, col=GRANITE)                                 # the lintel the roadway crosses on
        for z in (-15, 15): k.box('stone', (s * 247, -8, z - 5), (s * 262, 6.4, z + 5), 6, col=GRANITE); k.beam('paint', [[s * 257, 5.4, z]], [[s * 250.6, 9.4, z]], 3.6, 4.2, up, '#565c5e')
        q = cuts(249, 284, 4) * s; q = q[::int(s)]
        with k.named('road'): roadway(q, dy(S) - (np.abs(q) - S) * .022, lampstep=18)
        k.block([c, 25, 0], [12, 26, 21])
    # flags, beacon and floodlight at the crown
    for z, c in ((-15, '#1c2f7a'), (15, '#7a1c24')): k.strut([[0, 134, z]], [[0, 147, z]], .3, .3, (1, 0, 0), '#e8e8e8'); f = np.stack(np.meshgrid(cuts(0, 6, 6), [143.2, 146.6], indexing='ij'), -1); P2 = np.stack([f[..., 0], f[..., 1] - f[..., 0] * .06, z + .35 * np.sin(f[..., 0] * 1.3)], -1); k.grid('paint', P2, col=c, sm=60); k.grid('paint', P2, col=c, sm=60, flip=True)
    k.lamp([[0, 136.4, 0]], '#ff2a18', .9, 160, .01, .5); m = np.arange(1, n, 1)
    for z in (-15, 15):
        for i in m[::2]: k.flood([x[i], D[i] + 2, z * 1.05], (0, 1, 0), '#ffe2b8', .55, 60, 34, part='x')
        for i in range(2, n - 1): k.lamp([[x[i], yt[i] + 1.6, z]], '#fff0d0', .22, 18)
    br.along(k, x, D - 1.5, 24.5, 3.2, step=125)
    for z in (-15, 15):                                                                          # each arch, two panels to a box, full depth of the truss
        for i in range(0, n, 2): k.block([x[i + 1], (yb[i:i + 3].min() + yt[i:i + 3].max()) / 2, z], [18, (yt[i:i + 3].max() - yb[i:i + 3].min()) / 2, 1.6])

# ---------------------------------------------------------------- Opera House
def shell(k, foot, w, tip, back, y0=14., R=75., ribs=None, sides=(-1, 1), mouth=.13, glaze=8., out=6., low=2.6):
    """One pair of roof shells. Every rib is a great circle of the same 75 m sphere, springing from the foot; the pair meets in a ridge."""
    F0, Tp, Bk = np.array([foot, y0, w]), np.array([tip[0], tip[1], 0.]), np.array([back[0], back[1], 0.])
    a, b = F0 - Bk, Tp - Bk; ab = np.cross(a, b); cc = Bk + np.cross(a @ a * b - b @ b * a, ab) / (2 * ab @ ab); nn = unit(ab); h = math.sqrt(max(0, R * R - ((cc - Bk) ** 2).sum())); C = min((cc + nn * h, cc - nn * h), key=lambda c: c[2] + c[1])
    r = math.hypot(*(Tp - C)[:2]); a0, a1 = [math.atan2(p[1] - C[1], p[0] - C[0]) for p in (Bk, Tp)]; a1 += 2 * math.pi * round((a0 - a1) / (2 * math.pi)); q = np.linspace(a0, a1, 400); Q = np.stack([C[0] + r * np.cos(q), C[1] + r * np.sin(q), 0 * q], 1)
    f = unit(F0 - C); g = unit(Q - C); tn = unit(g - (g @ f)[:, None] * f); ang = np.unwrap(np.arctan2(tn @ np.cross(f, tn[0]), tn @ tn[0])); n = ribs or max(6, int(round(abs(ang[-1]) / math.radians(3.65)))); th = np.interp(np.linspace(0, 1, n + 1), np.abs(ang) / abs(ang[-1]), np.arange(400)); G = unit(np.stack([np.interp(th, np.arange(400), g[:, i]) for i in range(3)], 1)); om = np.arccos(np.clip(G @ f, -1, 1))
    nv = 14; v = np.linspace(0, 1, nv + 1)
    def sheet(rad, G=G, om=om): s = (np.sin((1 - v)[None] * om[:, None])[..., None] * f + np.sin(v[None] * om[:, None])[..., None] * G[:, None]) / np.sin(om)[:, None, None]; return C + rad * s
    outer, inner = sheet(R), sheet(R - 1.5); inner[:, -1, 2] = np.maximum(inner[:, -1, 2], 0)
    turn = np.sign(np.cross(outer[1, 6] - outer[0, 6], outer[0, 7] - outer[0, 6]) @ (outer[0, 6] - C)) > 0
    uv = np.stack(np.broadcast_arrays(np.arange(n + 1)[:, None], v[None] * om[:, None] * R / 4.6), -1); edge = unit(np.cross(f, G[-1])); mouth_i = max(1, int(round(n * mouth))); glass = []
    for s in sides:
        m = np.array([1, 1, s]); fl = (not turn) ^ (s < 0)
        k.grid('sails', outer * m, uv=uv.reshape(-1, 2), flip=fl, sm=40); k.grid('concrete', inner * m, col='#b9b0a2', uv=(uv * [3, 4.6]).reshape(-1, 2), flip=not fl, sm=40)
        for e, fe in ((-1, fl), (0, not fl)): k.grid('sails', np.stack([outer[e], inner[e]], 0) * m, col='#efe9dc', uv=np.stack(np.broadcast_arrays(np.array([[.02], [.1]]), v[None] * 9.), -1).reshape(-1, 2), flip=fe, sm=30)
        glass.append(inner[-1 - mouth_i] * m + [0, -.2, 0])
    if glaze is None or len(sides) < 2: return outer
    d = np.sign(tip[0] - back[0]); L, Rr = (glass[1], glass[0]) if d > 0 else (glass[0], glass[1]); crv = np.concatenate([L[:-1], Rr[::-1]]); z = np.concatenate([np.linspace(crv[0, 2], crv[-1, 2], 2 * 11 + 1)]); o = np.argsort(crv[:, 2]); X, Y = np.interp(z, crv[o, 2], crv[o, 0]), np.interp(z, crv[o, 2], crv[o, 1])
    # glass hangs from the mouth, swings out over the foyer and drops to the podium
    base = y0 - 1.4; xm = lerp(X, np.full_like(X, foot + d * 1.5), .75); fan = 1 - (np.abs(z) / np.abs(z).max()) ** 2; r0 = np.stack([X, Y, z], 1); r1 = np.stack([lerp(X, xm, .8), np.minimum(np.maximum(lerp(Y, base + glaze, .82), base + low + .4), Y - .05), z], 1); r2 = np.stack([foot + d * (2.5 + out * fan), np.minimum(np.full_like(z, base + low), r1[:, 1] - .05), z * 1.02], 1); r3 = np.stack([r2[:, 0] - d * .3, np.minimum(np.full_like(z, base - 1.), r2[:, 1] - .05), z * 1.02], 1)
    G4 = np.stack([r3, r2, r1, r0], 1); hs = np.concatenate([np.zeros((len(z), 1)), np.cumsum(np.linalg.norm(np.diff(G4, axis=1), axis=2), 1)], 1); k.grid('foyer', G4, uv=np.stack(np.broadcast_arrays(z[:, None], hs), -1).reshape(-1, 2), flip=d < 0, sm=0)
    return outer

def side_shell(k, a, b, top, w, y0=14., R=75., rise=7.5):
    """The small shells that close the flanks between a south-facing and a north-facing pair."""
    v = np.linspace(0, 1, 9); u = np.linspace(0, 1, 9)
    for s in (-1, 1):
        A, B, V = np.array([a[0], y0, a[1]]), np.array([b[0], y0, b[1]]), np.array([top[0], top[1], 1.])
        e = lerp(A, B, u[:, None]); e[:, 1] += rise * np.sin(math.pi * u) ** .8; e[:, 2] -= 1.2 * np.sin(math.pi * u); P = np.stack([lerp(e, V, t) for t in v], 1); P[..., 2] += (4.2 * np.sin(math.pi * v) * (.45 + .55 * np.sin(math.pi * u)[:, None])); P[..., 1] += 2.2 * np.sin(math.pi * v); m = np.array([1, 1, s])
        k.grid('sails', P * m, uv=np.stack(np.broadcast_arrays(u[:, None] * 6, v[None] * 5), -1).reshape(-1, 2), flip=s < 0, sm=60); k.grid('concrete', P * m - [0, .6, .8 * s], col='#b9b0a2', flip=s > 0, sm=60)
        q = np.stack([np.stack([e[:, 0], 0 * u + y0 - 2, e[:, 2] - 1.6], 1), np.stack([e[:, 0], e[:, 1] + .6, e[:, 2] - 1.6], 1)], 1) * m; k.grid('foyer', q, flip=s < 0)

def hall(k, f):
    y = lambda h: 14 + (h - 14) * f; q = lambda t: t * f
    shell(k, q(-27), 20 * f, (q(-51), y(46)), (q(-9), y(29)), glaze=9 * f, out=7 * f); shell(k, q(-1), 27 * f, (q(24), y(67.4)), (q(-17), y(29)), glaze=22 * f, out=0, low=8); shell(k, q(30), 23 * f, (q(50), y(53)), (q(12), y(29)), glaze=16 * f, out=0, low=6); shell(k, q(54), 17 * f, (q(71), y(40)), (q(38), y(25)), glaze=9 * f, out=9 * f)
    side_shell(k, (q(-27), 20 * f), (q(-1), 27 * f), (q(-13), y(31)), 0)
    for a, b, w, h in ((-46, -14, 12, 26), (-14, 6, 17, 26), (6, 34, 17, 34), (34, 58, 12, 24)): k.block([q((a + b) / 2), y(14 + h / 2), 0], [q((b - a) / 2), h / 2 * f, w * f])
    for t, w in ((-27, 27), (-8, 34), (14, 34), (38, 30), (60, 24)):
        for s in (-1, 1): k.flood([q(t), 15.6, s * (w + 9) * f], (0, .9, -s), '#fff1dc', .75, 66, 26)
    k.flood([q(96), 9, 22 * f], (-1, .55, -.35), '#fff1dc', .5, 40, 50); k.flood([q(96), 9, -22 * f], (-1, .55, .35), '#fff1dc', .5, 40, 50); k.flood([q(-84), 14, 0], (1, .5, 0), '#fff1dc', .8, 45, 45)

def opera_house(k):
    k.site_(10, 95, 95); k.site_(-5, 175, 75); k.point('opera', (8, 30, 95))
    halls = [((-14, 91), 9.5, 1.), ((41, 96), 17.5, .83)]; rest = ((-33, 171), 14, .40); PINK = '#a8917e'
    loc = lambda p, b: (lambda R: lambda q: (np.asarray(q, float) @ np.stack([R[[0, 2], 0], R[[0, 2], 2]])) + p)(frame(b)); H = [loc(p, b) for p, b, _ in halls]
    ends = lambda a, b, w, c: [(a, -w), (b - c, -w), (b, -w + c), (b, w - c), (b - c, w), (a, w)]; site = loc((10, 150), 11.5)
    body = shapely.unary_union([shapely.Polygon(H[0](ends(-62, 66, 33, 14))), shapely.Polygon(H[1](ends(-58, 56, 28, 12))), shapely.Polygon(site([(-34, -58), (30, -58), (30, 46), (-34, 46)])), shapely.Polygon(H[0]([(-40, 0), (40, 0), (40, 40), (-40, 40)]))]).buffer(7, join_style=2).buffer(-7, join_style=2); ring = lambda p: np.array(p.exterior.coords)[:-1]
    k.prism('concrete', ring(body.buffer(1.2, join_style=2)), -3, 5.2, step=9, col='#8d7a6b', topcol=PINK); k.prism('concrete', ring(body), 5.2, 12.5, step=9, col=PINK, topcol='#b9a592')
    for y in (6.6, 9.6): b = ring(body.buffer(.12, join_style=2)); k.prism('slit', b, y, y + 1.35, step=6, top=False, col='#ffffff')                # bands of windows round the podium
    for i, (h, (_, _, f)) in enumerate(zip(H, halls)):
        k.prism('concrete', h(ends(-38 * f, 62 * f, 29.5 * f, 13 * f)), 12.5, 13.4, step=12, col=PINK, topcol='#b9a592'); k.prism('concrete', h(ends(-34 * f, 59 * f, 27.8 * f, 12 * f)), 13.4, 14.3, step=12, col=PINK, topcol='#c2ae9a')
        for (t0, w0), (t1, w1), y in (((-1, 24), (27.5, 21), 19.), ((32, 20), (51.5, 15.4), 18.4)):                       # glazed side foyers between the feet
            k.prism('foyer', h([(t0 * f, -w0 * f), (t1 * f, -w1 * f), (t1 * f, w1 * f), (t0 * f, w0 * f)]), 14.3, 14 + (y - 14) * f, step=6, topmat='concrete', topcol='#7d695a')
    quay = k.site.land(-120, -20, 130, 214).buffer(-.5).simplify(.5); k.prism('concrete', ring(quay), -5, 3.3, step=14, col='#a39685', topcol='#bdb09f')                          # the broadwalk, cut to the harbour wall
    e = np.array(quay.exterior.segmentize(16).coords); e = e[(e[:, 1] < 205)]; e = lerp(e, quay.centroid.coords[0], .02); k.lamp(np.stack([e[:, 0], 0 * e[:, 0] + 6.8, e[:, 1]], 1), '#ffe6c0', .32, 26); q = np.stack([e[:, 0], 0 * e[:, 0] + 3.3, e[:, 1]], 1); k.strut(q, q + [0, 3.4, 0], .14, .14, (1, 0, 0), '#5a5148')
    R = frame(11.5); o = np.array([10., 0, 150]); n = 27                                    # the great steps
    with k.at(o, R):
        for i in range(n): y1 = 12.5 - i * (12.5 - 3.2) / n; x1 = -34 - i * 1.05; k.box('concrete', (x1 - 1.05, y1 - 4, -43), (x1, y1 - .34, 43), 20, col='#bfa993', faces='xYzZ')
        for z in (-43.8, 43.8, 0): k.box('concrete', (-63, 0, z - .8), (-34, 6 if z else 5, z + .8), 8, col=PINK); 
        s = np.arange(-60, 40, 10.); k.lamp(np.concatenate([np.stack([s, 0 * s + 13.6, 0 * s + z], 1) for z in (-45, 45)]), '#fff0d8', .3, 22)
        k.block([-48, 5, 0], [15, 4, 44])
    for (p, b, f), h in zip(halls, H):
        with k.at((p[0], 0, p[1]), frame(b)), k.named('opera'):
            hall(k, f); k.block([4 * f, 6, 0], [64 * f, 7, 32 * f])
    with k.at((rest[0][0], 0, rest[0][1]), frame(rest[1])), k.named('opera'):
        f = rest[2]; y = lambda h: 13 + (h - 14) * f; q = lambda t: t * f; shell(k, q(-20), 22 * f, (q(-46), y(47)), (q(-2), y(28)), y0=13, glaze=6, out=2.5, low=1.8); shell(k, q(12), 22 * f, (q(34), y(50)), (q(-10), y(28)), y0=13, glaze=6, out=2.5, low=1.8); side_shell(k, (q(-20), 22 * f), (q(12), 22 * f), (q(-5), y(29)), 0, y0=13, rise=3.5)
        k.flood([0, 14, 20], (0, .7, -1), '#fff1dc', .8, 60, 18); k.flood([0, 14, -20], (0, .7, 1), '#fff1dc', .8, 60, 18); k.block([0, 19, 0], [12, 7, 8])

# ---------------------------------------------------------------- Sydney Tower
def tower(k):
    x, z = k.site.at(-33.87045, 151.20890); g = k.site.h(x, z); GOLD, CREAM = '#c79a45', '#d9d0bb'
    with k.at((x, g, z)), k.named('tower'):
        k.site_(0, 0, 24); k.point('tower', (0, 248, 0))
        oct_ = lambda r, a=math.pi / 8: np.array([(r * math.cos(t), r * math.sin(t)) for t in np.arange(8) * math.pi / 4 + a]); base = 48.
        k.prism('office', oct_(21), -14, 38, step=10, col='#cfc8bb', topmat='concrete', topcol='#8f8b84'); k.prism('concrete', oct_(15), 38, base, step=8, col='#c9c2b4')
        prof = [(3.7, base)] + [(3.7 + (.18 if i % 2 else 0), y) for i, y in enumerate(np.repeat(cuts(base + 4, 226, 23), 2))] + [(3.7, 228)]; k.lathe('metal', [(r, y) for r, y in prof], 20, col='#d3bd8b', sm=20)       # stacked barrel units
        n = 28; a = np.arange(n) * 2 * math.pi / n; ring = lambda r, y, t: np.stack([r * np.cos(t), 0 * t + y, r * np.sin(t)], 1); yw = 196.
        for s in (-1, 1): k.strut(ring(13.5, base, a), ring(5.4, yw, a + s * 1.25), .24, .24, (0, 1, 0), '#d8d4c4'); k.strut(ring(5.4, yw, a + s * 1.25), ring(8.6, 231, a + s * 1.55), .24, .24, (0, 1, 0), '#d8d4c4')
        k.lathe('metal', [(3.7, yw - 1), (5.6, yw - .6), (5.6, yw + .6), (3.7, yw + 1)], 24, col=GOLD)
        # turret: flared foot, gold window bands, stepped top
        t = [(4, 228), (6.8, 231.5), (9.2, 234), (12.4, 238.2), (13.4, 239)]; k.lathe('metal', t, 40, col=GOLD); y = 239.
        for r, h, m in ((13.6, 3.2, 1), (13.9, 1.1, 0), (13.7, 3.2, 1), (13.9, 1.0, 0), (13.4, 3.1, 1), (13.5, .9, 0), (12.9, 3.0, 1), (13.0, 1.2, 0)): k.lathe('turret' if m else 'metal', [(r, y), (r, y + h)], 40, col='#ffffff' if m else GOLD, uvr=13.369); k.lathe('metal', [(r, y + h), (r - .8, y + h)], 40, col=GOLD); k.lathe('metal', [(r - .8, y), (r, y)], 40, col=GOLD); y += h
        k.lathe('metal', [(13, y), (11.6, y + .6), (11.2, y + 3.8), (9.4, y + 4.4), (9.2, y + 7.4), (6.6, y + 8), (6.2, y + 11.5), (3.4, y + 12.4), (2.6, y + 15)], 40, col=GOLD, cap=(False, True)); top = y + 15
        k.lathe('metal', [(1.5, top), (1.3, top + 9), (1.0, top + 9.4), (.9, top + 20), (.6, top + 20.4), (.45, 303), (.2, 309)], 10, col='#e6e2d8', cap=(False, True)); k.boxes('metal', [[0, top + v, 0] for v in (3, 6, 12, 15.5)], (4.2, .35, 4.2), col='#e6e2d8')
        p = np.arange(16) * math.pi / 8; k.lamp(ring(13.95, 243.6, p), '#ffd070', .35, 30); k.lamp([[0, 309.4, 0], [0, top + 9.5, 0]], '#ff2418', .8, 170, .55, .6)
        for v in p[::2]: d = np.array([math.cos(v), 0, math.sin(v)]); k.flood(d * 22 + [0, 224, 0], -d + [0, 1.0, 0], '#ffc25e', 1.0, 50, 20); k.flood(d * 13 + [0, base, 0], [-d[0] * .12, 1, -d[2] * .12], '#ffd89a', .9, 20, 45)
        k.block([0, 20, 0], [20, 32, 20]); k.block([0, 140, 0], [4.5, 92, 4.5]); k.block([0, 248, 0], [13.5, 17, 13.5]); k.block([0, 285, 0], [1.6, 25, 1.6])

def build(k):
    k.mat('sails', (1, 1), tex='sails', bump=.7); k.mat('foyer', (6, 6), tex='foyer', facade=[3, 3, 1, 1], lum=.38, bump=.6); k.mat('slit', (9, 1.35), tex='slit', facade=[6, 1, .7, .6], lum=1.1); k.mat('office', (14, 14), tex='office', facade=[4, 4, .4, 0]); k.mat('turret', (6, 3.2), tex='turret', facade=[4, 1, 1, 1], lum=2.4)
    k.bridges += [dict(name='harbour', a=a, b=b, width=62) for a, b in harbour_line(k)]
    with k.at((-397.6, 0, -420), frame(27.3)): harbour_bridge(k); k.point('harbour', (0, 59, 0))
    opera_house(k); tower(k)
def harbour_line(k):
    with k.at((-397.6, 0, -420), frame(27.3)): p = [k.w([x, 0, z]) for x, z in ((-856, -4), (330, 0), (440, -28), (575, -106), (716, -238))]
    return [([round(a[0]), round(a[2])], [round(b[0]), round(b[2])]) for a, b in zip(p[:-1], p[1:])]

TEX = dict(sails=T.sails, foyer=lambda: T.facade(.93, .96, '#5b4632', (.10, .075, .045), 3, 3, mull=2, rough=(.45, .06), metal=(.6, .3), seed=4), slit=lambda: T.facade(.9, .84, '#6e5a4b', (.03, .035, .04), 6, 1, n=128, rough=(.8, .1), metal=(0, .3)), office=lambda: T.facade(.78, .56, '#ffffff', seed=8), turret=lambda: T.facade(.9, .88, '#c79a45', (.30, .17, .04), 4, 1, n=128, rough=(.3, .1), metal=(1, .8)))
o, b = np.array([-397.6, 0, -420]), frame(27.3); at = lambda *p: (o + b @ np.array(p, float)).tolist()
SHOTS = dict(foot=dict(eye=(150, 40, 20), look=(50, 18, 60), fov=30, ground=(28, 110, 420), sun=(26, 70)), steps=dict(eye=(30, 40, 330), look=(8, 16, 150), fov=45, ground=(28, 110, 420), sun=(30, 200)), towerfar=dict(eye=(-300, 200, 1300), look=(-564, 190, 1609), fov=46, sun=(26, 70)), turret=dict(eye=(-520, 320, 1550), look=(-564, 310, 1609), fov=50, sun=(26, 70)), bridge=dict(eye=at(-60, 30, 620), look=at(0, 62, 0), fov=52, ground=(-400, -420, 900), sun=(24, 70)), bridge2=dict(eye=at(-420, 95, 160), look=at(-200, 55, 0), fov=45, ground=(-400, -420, 900), sun=(24, 70)), deck=dict(eye=at(-330, 72, 9), look=at(0, 70, 0), fov=60, ground=(-400, -420, 900), sun=(24, 70)),
             opera=dict(eye=(-190, 60, -60), look=(12, 24, 95), fov=42, ground=(28, 110, 420), sun=(26, 300)), opera2=dict(eye=(230, 90, 20), look=(12, 24, 100), fov=40, ground=(28, 110, 420), sun=(26, 70)), opera3=dict(eye=(-60, 130, 330), look=(8, 22, 100), fov=40, ground=(28, 110, 420), sun=(30, 200)), opera4=dict(eye=(60, 14, -120), look=(8, 30, 90), fov=48, ground=(28, 110, 420), sun=(26, 60)), side=dict(eye=(-330, 25, 60), look=(10, 28, 100), fov=26, ground=(28, 110, 420), sun=(26, 280)),
             tower=dict(eye=(-480, 330, 1480), look=(-564, 230, 1609), fov=62, sun=(26, 70)))
if __name__ == '__main__': run('sydney', build, SHOTS, TEX)
