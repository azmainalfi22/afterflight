"""Building blocks for the hangar's other jets: bodies with real sections, wings with an aerofoil, intakes, glass, nozzles.
All positions are given as (x right, s metres behind the nose tip, z up); a Jet turns s into the model's y."""
from enemy import *
from common_parts import missile_mesh, light_lens, rod
import sb3d_parts as SP, sb3d_geo as SG

def ncurve(u): return (.2969 * np.sqrt(u) - .126 * u - .3516 * u ** 2 + .2843 * u ** 3 - .1036 * u ** 4) / .10
class Jet:
    def __init__(s, name, L, y0, seed=5): s.M = Model(name, seed); s.L, s.y0 = L, y0; s.pt = {}
    def y(s, v): return s.y0 - np.asarray(v, float)
    def P(s, x, v, z): return np.stack(np.broadcast_arrays(np.asarray(x, float), s.y(v), np.asarray(z, float)), -1)
    def add(s, *a, **k): return s.M.add(*a, **k)
    # rows: (s, half width, top, bottom, widest z, sharpness above, sharpness below). 2 is an ellipse, 1.2 a chined edge, 4 a box
    def body(s, rows, name='body', n=15, m=52, **k):
        R = np.array(rows, float); f = [pchip(R[:, 0], R[:, i]) for i in range(1, 7)]; s.f = f if name == 'body' else getattr(s, 'f', f); a, b = R[0, 0], R[-1, 0]; S = a + (b - a) * np.linspace(0, 1, m) ** 1.35; S = np.unique(np.r_[S, R[:, 0]]); t = np.linspace(0, math.pi, n); O = []
        for v in S:
            w, zt, zb, zm, et, eb = [float(g(v)) for g in f]; c, q = np.cos(t), np.sin(t); e = np.where(c >= 0, et, eb); O.append(s.P(w * np.abs(q) ** (2 / e), v, zm + np.where(c >= 0, zt - zm, zm - zb) * np.sign(c) * np.abs(c) ** (2 / e)))
        return s.add(name, grid(np.array(O), cap=(False, True)), mir=True, smooth=k.pop('smooth', 40), **k)
    def ztop(s, v, x=0.):                                      # height of the skin above a point
        w, zt, zb, zm, et, eb = [float(g(v)) for g in s.f]; k = min(1., abs(x) / max(w, 1e-4)); return zm + (zt - zm) * max(0., 1 - k ** et) ** (1 / et)
    # a wing, fin or tail with a real section between chord fractions a and b. st: [(leading edge, trailing edge, thickness, normal)] in (x, s, z)
    def surf(s, st, a=0., b=1., n=9, ends=(True, True)):
        u = a + (b - a) * (1 - np.cos(np.linspace(0, math.pi, n))) / 2 if a == 0 else np.linspace(a, b, 4); O = []
        for A, B, h, nn in st:
            A, B, nn = s.P(*A), s.P(*B), np.array([nn[0], -nn[1], nn[2]], float); nn /= np.linalg.norm(nn); C = A + (B - A) * u[:, None]; t = ncurve(u)[:, None] * h / 2 * nn; O.append(np.concatenate([C + t, (C - t)[::-1]]))
        return grid(np.array(O), close=True, cap=ends)
    def lerp(s, st, k):                                        # a station between two others; k runs 0 .. len - 1
        i = min(int(k), len(st) - 2); t = k - i; return tuple(tuple(np.array(st[i][j], float) * (1 - t) + np.array(st[i + 1][j], float) * t) if j != 2 else st[i][2] * (1 - t) + st[i + 1][2] * t for j in range(4))
    # wing with a flap and an aileron on their own hinges: cuts are station numbers, h the hinge's chord fraction
    def wing(s, name, st, cuts, h=.76, ctl=('flap', 'aileron'), tag=None, mir=True):
        k = [0.] + list(cuts) + [len(st) - 1.]; G = .008
        between = lambda a, b: [s.lerp(st, a)] + [st[i] for i in range(1, len(st) - 1) if a + 1e-3 < i < b - 1e-3] + [s.lerp(st, b)]; hp = lambda q: s.P(*(np.array(q[0], float) * (1 - h) + np.array(q[1], float) * h)); s.add(name + 'a', s.surf(between(k[0], k[1])), mir=mir, smooth=35, tag=tag or name)
        for i in range(len(cuts) - 1):
            p = between(k[i + 1], k[i + 2]); A, B = hp(p[0]), hp(p[-1]); s.M.node(ctl[i], (A + B) / 2, mir=mir, axis=B - A); s.add(f'{name}{i}', s.surf(p, 0, h - G), mir=mir, smooth=35, tag=tag or name); s.add(ctl[i], s.surf(p, h, 1), node=ctl[i], mir=mir, smooth=35, tag=ctl[i])
        s.add(name + 'z', s.surf(between(k[-2], k[-1])), mir=mir, smooth=35, tag=tag or name)
    def tail(s, name, st, node, piv, mir=True, axis=(-1, 0, 0), tag=None): s.M.node(node, s.P(*piv), mir=mir, axis=axis); s.add(name, s.surf(st), node=node, mir=mir, smooth=35, tag=tag or name)
    # boxes with rounded corners, lofted: [(s, x centre, z centre, half width, half height, corner)]
    def loft(s, rows, nc=4, rake=0., cap=(False, False), n=None):
        R = np.array(rows, float)
        if n: f = [pchip(R[:, 0], R[:, i]) for i in range(1, 6)]; S = np.linspace(R[0, 0], R[-1, 0], n); R = np.array([[v] + [float(g(v)) for g in f] for v in S])
        O = []
        for v, x, z, w, h, c in R:
            c = min(c, w * .98, h * .98); q = [(sx * (w - c) + c * math.cos(a), sz * (h - c) + c * math.sin(a)) for sx, sz, a0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)) for a in (a0 + np.linspace(0, 1, nc)) * math.pi / 2]; O.append([s.P(x + dx, v + rake * dz, z + dz) for dx, dz in q])
        return grid(np.array(O), close=True, cap=cap)
    def intake(s, name, rows, rake=0., deep=1.6, lip=.035, shrink=.62, mir=True):
        """Outer cowl, sharp lip, dark throat with a fan face at its end."""
        r0 = rows[0]; s.add(name, s.loft(rows, rake=0, n=14) if rake == 0 else s.loft([list(r) for r in rows], rake=rake), mir=mir, smooth=32, tag='cowl'); inn = lambda v, k, w: [v, r0[1], r0[2], (r0[3] - lip * w) * k, (r0[4] - lip * w) * k, max(.01, r0[5] - lip * .5)]
        s.add(name + 'lip', s.loft([list(r0), [r0[0] - .02] + inn(0, 1, .4)[1:], inn(r0[0] + .03, 1, 1)], rake=rake), mir=mir, tag='edge', smooth=50); s.add(name + 'in', s.loft([inn(r0[0] + .03, 1, 1), inn(r0[0] + deep * .5, (1 + shrink) / 2, 1), inn(r0[0] + deep, shrink, 1)], rake=rake), mir=mir, tag='throat', smooth=40, inside=True)
        f = s.loft([inn(r0[0] + deep - .01, shrink, 1), inn(r0[0] + deep, .02, 1)], rake=rake); s.add(name + 'fan', f, mir=mir, tag='fan')
    def round_nozzle(s, name, x, v, z, r, L=1.1, n=26, mir=True, vane=None):
        """Turbine rings, petals that narrow, and the pipe that glows on its own node 'burner'."""
        c = s.P(x, v, z); prof = [(r * 1.0, .10), (r * 1.03, .0), (r * 1.0, -.10 * L), (r * .985, -.45 * L), (r * .86, -.97 * L), (r * .845, -L), (r * .82, -.97 * L), (r * .90, -.5 * L), (r * .93, -.05 * L)]; k = dict(mir=mir, tag='nozzle', smooth=28)
        if vane: s.M.node(vane, c, mir=mir, axis=(1, 0, 0)); k['node'] = vane
        s.add(name, move(revolve(prof, n, 'y'), c), **k); s.M.node('burner', c, mir=mir); s.add(name + 'pipe', move(merge(revolve([(r * .93, -.05 * L), (r * .90, .55), (r * .84, 1.3)], n, 'y', flip=True), revolve([(r * .84, 1.28), (r * .34, 1.24), (r * .22, 1.0), (0, .75)], n, 'y', flip=True), *[move(box((r * .56, 0, 0), (r * .6, .05, .025)), (0, .95, 0), rotm(0, a * math.pi / 4, 0)) for a in range(8)]), c), node='burner', mir=mir, tag='pipe', inside=True, dens=.5)
        for q, g in ((1, 'r'), (-1, 'l')) if mir else ((1, 'r'),): s.pt[f'nozzle_{g}'] = ((x * q, s.y(v + L * .8), z),)
        s.nr = r * .82
    # glass over the pilot. half width w, height h, peak at fraction pk; the well below is cut out of the body
    def cockpit(s, s0, s1, w, h, pk=.44, sit=.52, frame=.30, deep=.72, tilt=.0, rows=17, two=False):
        T = np.linspace(0, 1, rows); H = np.where(T < pk, np.sin(np.clip(T / pk, 0, 1) * math.pi / 2) ** .92, np.cos((T - pk) / (1 - pk) * math.pi / 2) ** .85) * h; W = w * np.clip(np.sin(math.pi * np.clip(T, 0, 1) ** .86), 0, 1) ** .55; S = s0 + (s1 - s0) * T; ph = np.linspace(0, math.pi / 2, 9); O, E = [], []
        for v, a, b in zip(S, H, W): z = s.ztop(v, b) - .012; O.append(s.P(b * np.sin(ph) ** .94, v, z + (a + s.ztop(v, 0) - z) * np.cos(ph) ** .92)); E.append((b, v, z))
        O = np.array(O); s.add('glass', grid(O), mat='glass', mir=True); E = np.array(E); i = lambda k: int(round(k * (rows - 1)))
        rim = [(x, s.y(v), z) for x, v, z in E[1:-1]]; s.add('sill', tube(rim, .022, 6), mir=True, tag='frame'); arch = lambda k, r: s.add(f'bow{k:.2f}', tube([tuple(p) for p in O[i(k)] * [1, 1, 1] - [0, 0, .012]], r, 6), mir=True, tag='frame')
        if frame: arch(frame, .024)
        if two: arch(two, .02)
        poly = [(x - .035, float(s.y(v))) for x, v, z in E[2:-2] if x > .06]; poly = [(-.05, poly[0][1])] + poly + [(-.05, poly[-1][1])]; s.M.cut(next(p for p in s.M.parts if p.name == 'body'), poly, 1, deep, tag='well', zlim=(-.2, 9))
        v = s0 + (s1 - s0) * sit; k = i(sit); hz = O[k][0][2] - .235; c = np.array([0, float(s.y(v)), hz]); s.helm = c; R = rotm(-tilt, 0, 0)
        for n, m in SP.pilot().items(): s.add('p_' + n, move(m, c), tag='p_' + n, smooth=80, dens=.8 if n in ('helmet', 'visor', 'mask') else .45)
        s.add('seat', move(SP.seat(), c), tag='seat', dens=.5); s.pt['eye'] = ((0, float(c[1]) + .09, float(c[2]) + .02),)
        d = s0 + (s1 - s0) * .20; zz = s.ztop(d, .05); s.add('coaming', bevelled(box((0, float(s.y(d + .32)), zz - .03), (w * 1.25, .62, .12)), .04), tag='dash', dens=.6); q = [(-.09, 0), (.09, 0), (.075, .15), (-.075, .15)]; s.add('hudglass', move(prism(q, -.003, .003, 'xz'), (0, float(s.y(d + .38)), zz + .03), rotm(math.radians(28), 0, 0)), tag='hudglass', dens=.4)
    def gear(s, nose, main, xm=1.5, zn=-.42, zm=-.42, wide=1.):
        """The SB-3D's legs, moved to where this jet needs them. The hangar shows them; in flight they are away."""
        a, leg, ty, rim, lamp = SP.nose_gear(); d = np.array([0, float(s.y(nose)) - a[1], zn - a[2]]); s.M.node('gear', (0, 0, 0)); s.M.node('gear_n', a + d, parent='gear', axis=(1, 0, 0), max=93); [s.add('ng_' + n, move(m, d), node='gear_n', tag=t, dens=.4) for n, m, t in (('leg', leg, 'gearleg'), ('tyre', ty, 'tyre'), ('rim', rim, 'rim'))]
        a, leg, ty, rim = SP.main_gear(); d = np.array([xm - a[0], float(s.y(main)) - a[1], zn - a[2]]); s.M.node('gear_m', a + d, parent='gear', mir=True, axis=(-1, 0, 0), max=93); [s.add('mg_' + n, move(m, d), node='gear_m', mir=True, tag=t, dens=.4) for n, m, t in (('leg', leg, 'gearleg'), ('tyre', ty, 'tyre'), ('rim', rim, 'rim'))]
    def stores(s, L):                                           # a fifth value: the rail sits on a wing tip, beside the missile
        for i, (x, v, z, l, *tip) in enumerate(L):
            s.add(f'pyl{i}', bevelled(box((x - .12, float(s.y(v)), z - .10), (.09, l * .62, .07)) if tip else box((x, float(s.y(v)), z + .10), (.07, l * .42, .26)), .012), mir=True, tag='pylon', dens=.6); s.add(f'mis{i}', move(missile_mesh(l, .085, 10, lod=True), (x, float(s.y(v)), z - .11)), mir=True, tag='store', dens=.45, smooth=30)
            for f in (1, -1): s.pt[f'pylon_{len([k for k in s.pt if k[:5] == "pylon"]) + 1}'] = ((x * f, float(s.y(v)), z - .11),)
    def lights(s, x, v, z):
        for f, k in ((1, 'r'), (-1, 'l')): s.pt[f'tip_{k}'] = ((x * f, float(s.y(v + .5)), z),); s.pt[f'light_{k}'] = ((x * f, float(s.y(v)), z),)
        s.add('lampr', light_lens((x, float(s.y(v)), z), (.03, .11, .03)), mir=True, tag='lamp')
