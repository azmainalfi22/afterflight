"""The pilot's office. Modelled around the pilot's eye at the origin: +Y ahead, +Z up, +X right."""
from kit import *
from kit import cap_sdf as cap
from common_parts import rod
from paint import Painter, mix, solid, pack_tex
D = math.pi / 180
TILT = 17 * D; LOW = .021                                                # how far the whole instrument panel sits below the first draft, for the view over it
PO = np.array([0, .705, -.186 - LOW]); PX = np.array([1., 0, 0]); PV = np.array([0, -math.sin(TILT), -math.cos(TILT)]); PN = np.array([0, -math.cos(TILT), math.sin(TILT)])
def onp(u, v, h=0.): return PO + PX * u + PV * v + PN * h
PR = np.stack([PX, -PV, PN], 1)                          # panel frame: x right, y up the panel, z towards the pilot
def pb(u, v, w, h, d, z=0., bev=.0, seg=1): m = box((0, 0, 0), (w, h, d)); m = bevelled(m, bev, seg) if bev else m; return move(m, onp(u, v, z + d / 2), PR)
def smn(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
droop = lambda x: -.080 * np.abs(np.asarray(x) / .45) ** 2.6
def glareshield():
    pr = np.array([(1.10, -.235), (1.0, -.196), (.88, -.172), (.76, -.160), (.69, -.156), (.668, -.158), (.657, -.165), (.655, -.175), (.662, -.183), (.68, -.186), (.76, -.186)]) - [0, LOW]; xs = np.linspace(-.46, .46, 31); P = np.array([[(x, y - .05 * abs(x / .46) ** 3 * (y < .8), z + droop(x)) for x in xs] for y, z in pr]); return grid(P)
def ring_frame(u, v, w, h, t, d, z=0., bev=.003):
    """A bezel: four bars around an opening."""
    o = [(-w / 2 - t, -h / 2 - t), (w / 2 + t, -h / 2 - t), (w / 2 + t, h / 2 + t), (-w / 2 - t, h / 2 + t)]; i = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]; b = bev; oo = [(x * (1 - b / abs(x)), y * (1 - b / abs(y))) for x, y in o]; ii = [(x * (1 + b / abs(x)), y * (1 + b / abs(y))) for x, y in i]
    R = [[(*p, 0) for p in o], [(*p, d - b) for p in o], [(*p, d) for p in oo], [(*p, d) for p in ii], [(*p, d - b) for p in i], [(*p, 0) for p in i]]; m = grid(np.array(R).transpose(1, 0, 2), uv=False); V, F, _ = m; n = 6
    F = [[a, b_, c, d_] for a, b_, c, d_ in [(i * n + j, i * n + j + 1, ((i + 1) % 4) * n + j + 1, ((i + 1) % 4) * n + j) for i in range(4) for j in range(n - 1)]]; return move((np.asarray(V), F, None), onp(u, v, z), PR)
def knob(r, h, n=14, grip=True): p = [(r * 1.18, 0), (r * 1.18, h * .12), (r, h * .2), (r * .92, h * .95), (r * .8, h), (0, h)]; V, F, U = revolve(p, n, 'z'); V = np.array(V); a = np.arctan2(V[:, 1], V[:, 0]); k = (V[:, 2] > h * .15) & (V[:, 2] < h * .97); V[k, :2] *= (1 - .07 * (np.round(a[k] / (2 * math.pi) * n).astype(int) % 2))[:, None]; return V, F, None
def toggle(tilt=.35, L=.016): a = np.array([0, math.sin(tilt), math.cos(tilt)]); return merge(revolve([(.0052, 0), (.0052, .003), (.0035, .0045), (0, .0045)], 8, 'z'), tube([a * .003, a * L * .7, a * L], [.0016, .0024, .0030], 6))
def hand(index_out=0.):
    """A right hand closed round an upright grip on the Z axis (grip foot at the origin)."""
    zi = (.099, .077, .056, .036); K = [np.array([.037, .016 - .003 * i, z]) for i, z in enumerate(zi)]
    def fn(p):
        d = np.full(p.shape[:-1], 9., np.float32); w = np.array([.030, -.074, .058])
        for i, (k, z) in enumerate(zip(K, zi)):
            r = (.0120, .0123, .0117, .0102)[i]; d = smn(d, cap(p, w + [0, .004, (z - .066) * .55], k, .0205, .0135), .012); a, b, c = np.array([.014, .043, z - .003]), np.array([-.021, .034, z - .006]), np.array([-.031, .008, z - .008])
            if i == 0: a, b, c = np.array([.020, .046, z + .002]), np.array([-.006 , .050, z + .001]), np.array([-.026, .034, z - .002])
            f = smn(cap(p, k, a, r * 1.05, r), smn(cap(p, a, b, r, r * .95), cap(p, b, c, r * .94, r * .80), .004), .004); d = smn(d, f, .0045)
        th = smn(cap(p, (.020, -.052, .070), (-.010, -.040, .098), .0185, .0145), smn(cap(p, (-.010, -.040, .098), (-.019, -.014, .119), .0135, .0125), cap(p, (-.019, -.014, .119), (-.012, .008, .127), .0122, .0100), .004), .006); d = smn(d, th, .012); d = smn(d, cap(p, w, (.040, -.135, .043), .0295, .0300), .02)
        cf = cap(p, (.040, -.128, .044), (.050, -.178, .034), .0325, .0365); wr = np.sin(p[..., 1] * 420 + np.sin(p[..., 0] * 160 + p[..., 2] * 120) * 1.3) * .0007; d = smn(d, cf + .0012 * np.cos(p[..., 1] * 260), .004); return d + wr
    m = sdf_mesh(fn, (-.055, -.20, -.02), (.095, .072, .150), .0033, 5200, 1)
    def sl(p): d = cap(p, (.048, -.165, .036), (.085, -.42, -.045), .0375, .058); return d + (np.sin(p[..., 1] * 100 + fbm(p, 12., 2) * 13) * .0017 + (fbm(p, 16., 3) - .5) * .014) * np.clip((-.17 - p[..., 1]) * 20, 0, 1)
    return m, sdf_mesh(sl, (-.03, -.50, -.13), (.17, -.12, .11), .0085, 1300)
def grip():
    P = []
    for z, rx, ry, cx, cy in ((0, .020, .022, 0, 0), (.02, .021, .024, 0, 0), (.05, .019, .021, 0, .001), (.085, .020, .022, 0, .001), (.108, .024, .026, -.002, .004), (.124, .026, .028, -.003, .006), (.134, .022, .024, -.003, .007), (.137, .012, .014, -.003, .007)): a = np.linspace(0, 2 * math.pi, 18, endpoint=False); P.append(np.stack([cx + rx * np.cos(a), cy + ry * np.sin(a), 0 * a + z], 1))
    ms = [grid(np.array(P), close=True, cap=(False, True), flip=True), move(knob(.006, .008, 10), (-.004, .012, .136)), move(knob(.005, .006, 8), (-.018, .010, .130), rotm(0, -.6, 0)), move(knob(.0045, .006, 8), (.012, .012, .132), rotm(0, .5, 0)), bevelled(box((-.002, .034, .100), (.010, .012, .026)), .003)]; return merge(*ms)
def arch(y, w, top, foot, sec, n=33, e=.86, lean=0., k0=0.):
    """A canopy hoop of rectangular section sec=(depth along y, thickness)."""
    t = np.linspace(k0, math.pi - k0, n); C = np.stack([w * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** e, y + lean * np.sin(t), foot + (top - foot) * np.sin(t) ** e], 1); T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); O = np.cross(T, [0, 1, 0]); O /= np.linalg.norm(O, axis=1, keepdims=True); O *= -np.sign(O[n // 2, 2]) * -1; a, b = sec; q = rounded([(-a / 2, 0), (a / 2, 0), (a / 2 * .72, -b), (-a / 2 * .72, -b)], .006, 16); return grid(C[:, None] + np.array([0, 1, 0]) * q[None, :, :1] + O[:, None] * q[None, :, 1:], close=True, cap=(True, True)), C, O
CROWS = (-.265, -.165, -.065, .035, .135)
CK = {}
for _s in (1, -1): _r = np.random.default_rng(11 + _s); CK[_s] = [[[int(_r.choice([0, 1, 1, 2, 3, 3, 4, 4])) if not (r == 1 and c in (1, 2) and _r.random() < .3) else 0 for c in range(4)] for r in range(3)] for _ in CROWS]
def build():
    M = Model('cockpit', 5); A = M.add; bb = lambda c, s, w=.004, seg=1: bevelled(box(c, s), w, seg)
    A('glare', glareshield(), tag='glare', proj='glare', dens=1.1, smooth=50)
    # main panel, bezels and screens
    A('panel', move(bevelled(prism([(-.43, -.40), (.43, -.40), (.43, -.02), (.30, .0), (-.30, .0), (-.43, -.02)], -.012, 0), .003, 1), PO, PR), tag='panel', proj='panel', dens=1.25)
    scr = [(-.232, .118, .178, .178), (0, .128, .205, .222), (.232, .118, .178, .178)]
    for i, (u, v, w, h) in enumerate(scr):
        n = f'screen_{i + 1}'; M.node(n, onp(u, v, .005)); q = [onp(u + a * w / 2, v - b * h / 2, .005) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; A(n, (np.array(q), [[0, 1, 2, 3]], [[(0, 0), (1, 0), (1, 1), (0, 1)]]), node=n, mat='screen'); A(f'bezel{i}', ring_frame(u, v, w, h, .021, .013), tag='bezel', proj='panel', dens=1.6)
        for k in range(5):
            o = (k - 2) * w * .19; oh = (k - 2) * h * .19
            for a, b in ((o, h / 2 + .0105), (o, -h / 2 - .0105)): A(f'osb{i}{k}{b > 0}', pb(u + a, v - b, .014, .0095, .0045, .0125, .0012), tag='button', dens=.8)
            for a in (-1, 1): A(f'osc{i}{k}{a}', pb(u + a * (w / 2 + .0105), v + oh, .0095, .014, .0045, .0125, .0012), tag='button', dens=.8)
        for a in (-1, 1): A(f'bk{i}{a}', move(knob(.0055, .009, 10), onp(u + a * (w / 2 + .0105), v + h / 2 + .0105, .013), PR), tag='knob', dens=.6)
    # up-front keypad under the middle screen, standby gauges, lamps, handles
    A('ufc', pb(0, .298, .20, .072, .016, 0, .004, 2), tag='bezel', proj='panel', dens=1.5)
    for r in range(3):
        for c in range(6): A(f'key{r}{c}', pb(-.079 + c * .0205, .279 + r * .0195, .0165, .0150, .006, .0155, .0018), tag='key', proj='panel', dens=1.4)
    A('ufk1', move(knob(.011, .016), onp(.065, .284, .016), PR), tag='knob'); A('ufk2', move(knob(.009, .014), onp(.065, .315, .016), PR), tag='knob')
    for i, (u, v, r) in enumerate(((-.300, .265, .034), (-.222, .265, .034), (.222, .265, .034), (.300, .265, .034))): A(f'gr{i}', move(revolve([(r * 1.12, 0), (r * 1.12, .008), (r * 1.02, .011), (r * .97, .010), (r * .95, .003), (0, .003)], 26, 'z'), onp(u, v), PR), tag='gauge', proj='panel', dens=1.5, smooth=30)
    for i in range(4): A(f'lamp{i}', pb(-.355, .055 + i * .024, .030, .019, .006, 0, .002), tag=f'lamp{i % 2}', proj='panel'); A(f'lampr{i}', pb(.355, .055 + i * .024, .030, .019, .006, 0, .002), tag=f'lamp{(i + 1) % 2}', proj='panel')
    for i in range(3): A(f'tg{i}', move(toggle(.4 if i % 2 else -.4), onp(-.370 + i * .0165, .178), PR), tag='metal', dens=.6); A(f'tgr{i}', move(toggle(-.4 if i % 2 else .4), onp(.337 + i * .0165, .178), PR), tag='metal', dens=.6)
    A('jett', move(merge(revolve([(.0, .030), (.012, .029), (.015, .024), (.015, .018), (.008, .015), (.006, 0)], 14, 'z', flip=True)), onp(-.355, .225), PR), tag='stripe'); A('gearh', merge(tube([onp(-.385, .33), onp(-.385, .325, .05)], .005, 8), move(revolve([(.0, -.008), (.014, -.008), (.018, -.004), (.018, .004), (.014, .008), (0, .008)], 16, 'x'), onp(-.385, .325, .058))), tag='gearknob')
    # head-up display: projector, posts, combiner
    A('hudbox', move(bevelled(prism([(.60, -.155), (.60, -.172), (.655, -.180), (.86, -.185), (.86, -.150), (.72, -.128), (.64, -.132)], -.088, .088, 'yz'), .006, 2), (0, 0, -LOW)), tag='hud'); A('hudlens', grid(np.array([[(x, y, z) for x in (-.062, 0, .062)] for y, z in ((.645, -.1295 - LOW), (.715, -.1255 - LOW))])), tag='lens')
    ga = 24 * D; up = np.array([0, math.sin(ga) * -1, math.cos(ga)]); go = np.array([0, .705, -.128 - LOW])
    fr = np.array([(-.089, -.022), (-.089, .115), (-.081, .170), (-.057, .188), (.057, .188), (.081, .170), (.089, .115), (.089, -.022)]); rr = np.array([.0042, .0034, .0024, .0019, .0019, .0024, .0034, .0042]); A('post', tube([go + up * b + [a, 0, 0] for a, b in fr], rr, 8), tag='hud', dens=.7)
    gl = [(-.086, 0), (.086, 0), (.086, .115), (.078, .168), (.055, .184), (-.055, .184), (-.078, .168), (-.086, .115)]; M.node('hud_glass', go); A('hud_glass', move(bevelled(prism(gl, -.0025, .0025, 'xz'), .0012, 1), go, rotm(ga, 0, 0)), node='hud_glass', mat='glass')
    # canopy hoop, mirrors, compass, rails
    hoop, C, O = arch(.555, .497, .322, -.30, (.036, .017), lean=.02); A('hoop', hoop, tag='frame', dens=1.1, smooth=50); hoop2, *_ = arch(.555, .488, .311, -.30, (.018, .008), lean=.02); A('hoop2', hoop2, tag='seal', dens=.6)
    for i in range(3, 30, 3): A(f'bolt{i}', move(revolve([(.0045, 0), (.0045, .002), (.0, .0025)], 8, 'z'), C[i] + [0, -.0125, 0] - O[i] * .013, None), tag='metal', dens=.5)
    for i, (k, tw) in enumerate(((9, -.10), (16, 0), (23, .10))):
        c = C[k] - O[k] * .036 + [0, -.020, 0]; R = rotm(0, 0, tw * 2.2) @ rotm(-.12, (0, .55, 0)[1] * 0 + (-.55 if i == 0 else .55 if i == 2 else 0) * -1, 0) if i != 1 else rotm(-.10, 0, 0); w, h = (.104, .034) if i != 1 else (.132, .036); q = rounded([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)], .012, 28)
        A(f'mir{i}', move(merge(grid(np.array([np.c_[q[:, 0], 0 * q[:, 0] + y, q[:, 1]] * [k_, 1, k_] for y, k_ in ((.012, .80), (.004, .98), (-.004, 1.0), (-.007, .965), (-.004, .94))]), close=True, cap=(True, False), flip=True)), c, R), tag='frame'); A(f'mirg{i}', move((np.c_[q[:, 0] * .945, 0 * q[:, 0] - .0045, q[:, 1] * .945], [list(range(len(q)))[::-1]], None), c, R), tag='mirror', dens=.6); A(f'mirs{i}', rod(c + [0, .01, 0], C[k] - O[k] * .012, .005, 8), tag='metal', dens=.5)
    A('compass', merge(move(sphere((0, 0, 0), (.022, .022, .021), 16, 10), C[13] * 0 + [.125, .50, .222]), rod((.125, .52, .235), (.13, .555, .268), .005, 6)), tag='compass'); 
    y = np.array([.62, .50, .30, .05, -.20, -.45, -.60]); xs = np.array([.455, .485, .505, .515, .505, .47, .43]); sec = rounded([(.055, -.05), (.055, .012), (.010, .022), (-.022, .010), (-.030, -.02), (-.018, -.05)], .008, 20); P = np.array([[(x + a, yy, -.288 + b + .025 * (.6 - yy)) for a, b in sec] for x, yy in zip(np.interp(np.linspace(.62, -.60, 15), y[::-1], xs[::-1]), np.linspace(.62, -.60, 15))]); A('rail', grid(P, close=True), mir=True, tag='frame', smooth=40); A('railpad', tube([(.468, .40, -0.254), (.480, .2, -0.248), (.486, .0, -0.244), (.478, -.2, -0.241)], [.010, .012, .012, .010], 8), mir=True, tag='pad')
    for i, yy in enumerate((.34, .10, -.14)): A(f'latch{i}', bb((.470, yy, -.268), (.018, .050, .022), .004), mir=True, tag='metal', dens=.7)
    A('grab', tube(catmull([(.452, .46, -.262), (.425, .44, -.245), (.420, .38, -.238), (.425, .32, -.245), (.450, .30, -.262)], 14), .0075, 8), mir=True, tag='stripe'); hoop3, *_ = arch(-.42, .47, .30, -.25, (.06, .03), n=21); A('rear', hoop3, tag='frame', dens=.5)
    # tub: walls, floor, bulkheads
    A('wall', grid(np.array([[(x - max(0, yy - .55) * .30, yy, z - max(0, yy - .5) * .17) for yy in np.linspace(1.12, -.62, 12)] for x, z in ((.535, -.262), (.53, -.32), (.50, -.55), (.46, -.80), (.42, -1.02))])), mir=True, inside=True, tag='wall', proj='wall', dens=.55); A('floor', grid(np.array([[(x, yy, -1.02) for yy in (1.12, .4, -.62)] for x in (-.44, 0, .44)])), inside=True, tag='wall', dens=.35); A('fwd', grid(np.array([[(x, 1.12, z) for x in np.linspace(-.55, .55, 5)] for z in (-.40, -1.02)])), inside=True, tag='wall', dens=.3); A('aft', grid(np.array([[(x, -.62, z) for x in np.linspace(-.55, .55, 5)] for z in (.10, -.24, -1.02)])), inside=True, tag='wall', dens=.35)
    for i, (z, r) in enumerate(((-.335, .008), (-.355, .006), (-.375, .010))): A(f'pipe{i}', tube([(.515 - (z + .335) * -.12, yy, z + .01 * math.sin(yy * 9 + i)) for yy in np.linspace(.60, -.55, 12)], r, 6), mir=True, tag='cable', dens=.4)
    # consoles
    for sd, nm in ((1, 'conR'), (-1, 'conL')):
        A(nm, bb((sd * .385, .13, -.545), (.195, .86, .13), .006, 2), tag='console', proj=nm, dens=1.0); A(nm + 'side', bb((sd * .30, .13, -.76), (.03, .86, .32), .004), tag='wall', dens=.4); A(nm + 'edge', tube([(sd * .288, .56, -.482), (sd * .288, -.30, -.482)], .007, 6), tag='metal', dens=.4)
        rng = np.random.default_rng(11 + sd)
        for j, y0 in enumerate(CROWS):
            A(f'{nm}pl{j}', bb((sd * .3825, y0 + .025, -.4785), (.162, .092, .005), .0015), tag='plate', proj=nm, dens=1.2)
            for r in range(3):
                for c in range(4):
                    x, yy = sd * (.3285 + c * .036), y0 + r * .024
                    k = CK[sd][j][r][c]; q = (x, yy, -.476)
                    if k == 0: A(f'{nm}k{j}{r}{c}', move(knob(.0095, .014, 12), q), tag='knob', dens=.6)
                    elif k in (1, 2): A(f'{nm}t{j}{r}{c}', move(toggle(.4 if rng.random() < .5 else -.4), q), tag='metal', dens=.6)
                    elif k == 3: A(f'{nm}b{j}{r}{c}', bb((x, yy, -.474), (.016, .012, .007), .0015), tag='key', dens=.8)
        A(nm + 'guard', bb((sd * .318, .345, -.474), (.022, .032, .016), .003), tag='red')
    # stick and throttle, each with a gloved hand and forearm
    SB = np.array([.372, .455, -.462]); TB = np.array([-.372, .43, -.470]); RS = rotm(-6 * D, -7 * D, 6 * D); hm, sl = hand(); M.node('stick', SB); M.node('throttle', TB)
    A('boot', move(revolve([(.050, -.02), (.050, .002), (.042, .008), (.044, .014), (.034, .018), (.036, .024), (.026, .028), (.024, .036)], 20, 'z', flip=True), SB), node='stick', tag='boot', smooth=60); gp = SB + np.array([0, 0, .035]); A('grip', move(grip(), gp, RS), node='stick', tag='grip'); A('handR', move(hm, gp, RS), node='stick', tag='glove', smooth=80, dens=1.3); A('armR', move(sl, gp, RS), node='stick', tag='sleeve', smooth=80, dens=.7)
    mx = lambda m: (np.asarray(m[0]) * [-1, 1, 1], [f[::-1] for f in m[1]], None); RT = rotm(-30 * D, 9 * D, -8 * D); tp = TB + np.array([0, 0, .030]); A('quad', bb((-.372, .40, -.476), (.075, .27, .016), .005, 2), tag='bezel', proj='conL'); A('slot', bb((-.372, .40, -.468), (.012, .22, .004), .001), tag='boot'); A('tarm', tube([TB + [0, 0, -.01], TB + [0, 0, .02], tp + [0, .004, .015]], [.010, .010, .014], 8), node='throttle', tag='metal'); A('tgrip', move(mx(grip()), tp, RT), node='throttle', tag='grip'); A('handL', move(mx(hm), tp, RT), node='throttle', tag='glove', smooth=80, dens=1.3); A('armL', move(mx(sl), tp, RT), node='throttle', tag='sleeve', smooth=80, dens=.7)
    crew(M, bb); return M
def crew(M, bb):
    A = M.add; wr = lambda p, a=.004: (fbm(p * np.array([1, 1.7, 1], np.float32), 13., 3) - .5) * a * 5 + np.sin(p[..., 1] * 95 + fbm(p, 9., 2) * 14) * a * .28
    def legs(p): d = smn(cap(p, (.10, -.06, -.70), (.165, .42, -.575), .095, .078), cap(p, (.165, .42, -.575), (.17, .58, -.95), .074, .055), .03); d = smn(d, cap(p, (.17, .58, -.97), (.17, .74, -.99), .055, .045), .02); return d + wr(p) + .003 * np.sin(p[..., 1] * 130) * (np.abs(p[..., 1] - .40) < .10)
    A('leg', sdf_mesh(legs, (.0, -.20, -1.06), (.28, .84, -.44), .0125, 3000), mir=True, tag='suit', smooth=80, dens=.75)
    def torso(p): q = p.copy(); q[..., 0] = np.abs(q[..., 0]); d = smn(cap(q, (.07, -.13, -.40), (.06, -.10, -.66), .125, .13), cap(q, (0, -.15, -.26), (.17, -.15, -.24), .085, .075), .06); d = smn(d, cap(q, (.215, -.13, -.27), (.33, -.06, -.50), .072, .062), .03); return d + wr(p)
    A('torso', sdf_mesh(torso, (-.44, -.32, -.82), (.44, .10, -.13), .0145, 3000), tag='suit', smooth=80, dens=.6); vest = lambda p: np.maximum(torso(p) - .020, np.maximum(np.abs(p[..., 0]) - .175, np.maximum(p[..., 2] + .205, -p[..., 2] - .60))); A('vest', sdf_mesh(vest, (-.2, -.30, -.66), (.2, .10, -.18), .0125, 1500), tag='vest', smooth=60, dens=.8)
    A('collar', move(revolve([(.075, -.02), (.085, .0), (.080, .022), (.066, .026), (.060, .0)], 22, 'z', flip=True), (0, -.13, -.165), rotm(-.25, 0, 0)), tag='seal')
    from sb3d_parts import ribbon
    for x in (-1, 1):
        P = catmull([(x * .085, -.23, -.155), (x * .092, -.12, -.165), (x * .092, -.035, -.215), (x * .085, .025, -.33), (x * .075, .055, -.46), (x * .045, .062, -.575)], 16); A(f'strap{x}', grid(ribbon(P, .044, (0, .75, .65)), flip=x < 0), tag='strap', dens=1.0); A(f'buck{x}', move(bb((0, 0, 0), (.054, .040, .010), .004, 2), P[9] + [0, .006, .004], rotm(1.15, 0, 0)), tag='metal'); P = catmull([(x * .20, .02, -.66), (x * .12, .06, -.63), (x * .04, .085, -.60)], 9); A(f'lap{x}', grid(ribbon(P, .044, (0, .5, .85))), tag='strap')
        A(f'gstrap{x}', move(revolve([(.090, -.018), (.092, 0), (.090, .018)], 20, 'y', flip=True), (x * .137, .20, -.632), rotm(.26, 0, -x * .13)), tag='strap', dens=.8)
    A('buckle', move(merge(revolve([(.034, -.006), (.036, .004), (.030, .010), (.012, .012), (0, .012)], 20, 'z', flip=True)), (0, .088, -.592), rotm(1.0, 0, 0) @ rotm(math.pi, 0, 0) @ rotm(math.pi, 0, 0)), tag='metal'); A('hose', tube(catmull([(-.02, -.02, -.19), (.04, .035, -.26), (.10, .06, -.38), (.16, .03, -.52), (.27, -.05, -.60)], 26), .0165 + .0014 * np.sin(np.arange(26) * math.pi), 10), tag='hose', dens=.7)
    R = rotm(.30, .10, -.12); c = np.array([-.165, .315, -.505]); M.node('kneeboard', c); A('kneeb', move(bevelled(box((0, 0, 0), (.150, .205, .010)), .004, 2), c, R), node='kneeboard', tag='metal'); A('paper', move((np.array([(-.066, -.092, .0062), (.066, -.092, .0062), (.066, .080, .0062), (-.066, .080, .0062)]), [[0, 1, 2, 3]], None), c, R), node='kneeboard', tag='paper', dens=2.2); A('clip', move(bb((0, .088, .010), (.07, .018, .010), .003), c, R), node='kneeboard', tag='metal'); M.paper = (c, R)
    for x in (-1, 1): A(f'pedal{x}', move(bevelled(box((0, 0, 0), (.10, .02, .15)), .005), (x * .17, .82, -.93), rotm(-.5, 0, 0)), tag='metal', dens=.4)
    A('seatpan', merge(*[bb((x * .255, .05, -.66), (.035, .52, .20), .012, 2) for x in (-1, 1)]), tag='seat', dens=.5); A('seatback', merge(bb((0, -.31, -.40), (.46, .10, .78), .025, 2), bb((0, -.29, .02), (.24, .10, .20), .03, 2), *[bb((x * .20, -.27, -.05), (.06, .12, .50), .012, 2) for x in (-1, 1)]), tag='seat', dens=.5); A('eject', tube(catmull([(-.045, .10, -.72), (-.045, .135, -.64), (0, .140, -.615), (.045, .135, -.64), (.045, .10, -.72)], 16), .0085, 8), tag='stripe')
    A('pedestal', move(bevelled(prism([(-.075, -.62), (.075, -.62), (.095, -.38), (-.095, -.38)], -.02, .0), .003), PO, PR), tag='panel', proj='panel', dens=.8)
    for r in range(4):
        for c in range(3): A(f'pk{r}{c}', move(knob(.008, .012, 10) if (r + c) % 3 else toggle(), onp(-.04 + c * .04, .43 + r * .042), PR), tag='knob' if (r + c) % 3 else 'metal', dens=.5)
    # faint inner reflections on the glass
    y = np.linspace(.95, -.9, 15); w = np.interp(y, [-.9, -.3, .3, .95], [.44, .53, .52, .36]); h = np.interp(y, [-.9, -.3, .2, .6, .95], [.26, .36, .37, .28, .02]); t = np.linspace(0, math.pi, 23); A('canopy', grid(np.stack([np.stack([w[i] * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** .86, 0 * t + y[i], -.26 + (h[i] + .26) * np.sin(t) ** .86], 1) for i in range(15)]), flip=False), mat='canopy')

HAND = {}
def boards(M):
    """Labels, stitching and panel lines, drawn in metres on the surface they belong to."""
    P, N = M.P, M.N; K = Painter(M); rel = P - PO; u, v, hgt = rel @ PX, rel @ PV, rel @ PN; K.v, K.u = v, u; mono = '/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Bold.ttf'; W = lambda sh, p, s, h, **k: sh.text(p, s, h, k='txt', **k)
    g = Sheet(-.5, .5, .6, 1.12, 900)
    for y in (.6715, .6955): g.line([(x, y - .05 * abs(x / .46) ** 3) for x in np.linspace(-.47, .47, 40)], .0012, k='line'); [g.line([(x, y + .003 - .05 * abs(x / .46) ** 3), (x + .0042, y + .003 - .05 * abs(x / .46) ** 3)], .0014, k='stitch') for x in np.arange(-.46, .46, .0075)]
    for x in (-.24, .24): g.line([(x, .69), (x * .92, 1.1)], .0012); [g.line([(x * (1 - (y - .69) * .19) + s * .004, y), (x * (1 - (y - .69) * .19) + s * .004, y + .0042)], .0014, k='stitch') for y in np.arange(.70, 1.08, .0075) for s in (-1, 1)]
    K.board('glare', g, M.pmask('glare') & (N[..., 2] > -.3), P[..., 0], P[..., 1])
    s = Sheet(-.45, .45, -.05, .66, 1500); lab = [('FUEL', 'HYD', 'ELEC', 'OIL', 'ENG'), ('A/A', 'A/G', 'NAV', 'TSD', 'CNI'), ('SMS', 'EW', 'DAS', 'FCS', 'CHK'), ('MENU', 'RNG', 'SWAP', 'DCLT', 'BRT')]
    for i, (a, b, w, h) in enumerate(((-.232, .118, .178, .178), (0, .128, .205, .222), (.232, .118, .178, .178))):
        s.line([(a - w / 2 - .0205, b - h / 2 - .0205), (a + w / 2 + .0205, b - h / 2 - .0205), (a + w / 2 + .0205, b + h / 2 + .0205), (a - w / 2 - .0205, b + h / 2 + .0205)], .0012, close=True)
        for k in range(5): o, q = (k - 2) * w * .19, (k - 2) * h * .19; [s.line([(a + o + d, b + e - .002), (a + o + d, b + e + .002)], .0009, k='txt') for d in (0,) for e in (h / 2 + .0105, -h / 2 - .0105)]; [s.line([(a + e - .002, b + q), (a + e + .002, b + q)], .0009, k='txt') for e in (w / 2 + .0105, -w / 2 - .0105)]
    kl = ('1', '2', '3', 'COM', 'NAV', 'ILS', '4', '5', '6', 'IFF', 'A/P', 'TF', '7', '8', '9', 'ENT', 'CLR', 'D/L')
    for i, q in enumerate(kl): W(s, (-.079 + i % 6 * .0205, .279 + i // 6 * .0195), q, .0058 if len(q) == 1 else .0040)
    for i, (a, q) in enumerate(((-.300, 'AIRSPEED'), (-.222, 'ALT'), (.222, 'ATT'), (.300, 'ENG RPM'))):
        c = np.array([a, .265]); W(s, (a, .309), q, .0045); r = .0315; s.poly([tuple(c + r * np.array([math.cos(t), math.sin(t)])) for t in np.linspace(0, 6.283, 40)], k='face')
        if i == 2: s.poly([tuple(c + r * np.array([math.cos(t), math.sin(t)])) for t in np.linspace(math.pi, 2 * math.pi, 24)], k='sky'); s.line([(a - r, .265), (a + r, .265)], .0010, k='txt'); s.line([(a - .014, .265), (a - .005, .265), (a, .270), (a + .005, .265), (a + .014, .265)], .0016, k='amber'); [s.line([(a - .006, .265 + d), (a + .006, .265 + d)], .0007, k='txt') for d in (-.012, -.006, .006, .012)]; continue
        for k in range(31):
            t = (135 + k * 9) * D; big = k % 5 == 0; d = np.array([math.cos(t), math.sin(t)]); s.line([tuple(c + d * r * .94), tuple(c + d * r * (.78 if big else .86))], .0011 if big else .0006, k='txt'); big and W(s, tuple(c + d * r * .60), str(k // 5), .0050)
        t = (135 + (118, 60, 0, 205)[i]) * D; d = np.array([math.cos(t), math.sin(t)]); n = np.array([-d[1], d[0]]); s.poly([tuple(c + d * r * .82), tuple(c - d * r * .15 + n * .0016), tuple(c - d * r * .15 - n * .0016)], k='amber')
    for sd, L in ((-1, ('MASTER', 'FIRE L', 'BLEED', 'CANOPY')), (1, ('ARM', 'FIRE R', 'FUEL LO', 'OXY'))):
        for i, q in enumerate(L): W(s, (sd * .355, .055 + i * .024), q, .0052)
    W(s, (-.355, .160), 'LIGHTS  DEFOG  PWR', .0036); W(s, (.355, .160), 'ECM  CHAFF  LASER', .0036); W(s, (-.355, .200), 'EMER JETT', .0042); W(s, (-.385, .300), 'LDG GEAR', .0045); W(s, (-.385, .368), 'DOWN', .0045); W(s, (.10, .345), 'WARNING  STEALTH COATING - NO SOLVENTS', .0030); W(s, (0, .355), 'SB-3D  A/C 0327', .0055); W(s, (.36, .30), 'STBY', .0042)
    for p in ((-.41, .0), (.41, .0), (-.41, .39), (.41, .39), (-.15, .39), (.15, .39), (-.15, .25), (.15, .25), (-.415, .2), (.415, .2)): s.dot(p, .0042, k='screw')
    s.line([(-.418, .008), (.418, .008), (.418, .393), (-.418, .393)], .0010, close=True); s.line([(-.150, .010), (-.150, .393)], .0010); s.line([(.150, .010), (.150, .393)], .0010); s.line([(-.418, .222), (-.150, .222)], .0010); s.line([(.150, .222), (.418, .222)], .0010)
    for r in range(4): [W(s, (-.04 + c * .04, .414 + r * .042), q, .0040) for c, q in enumerate((('FREQ', 'VOL', 'SQL'), ('TCN', 'CH', 'ADF'), ('INS', 'ALGN', 'GPS'), ('TEMP', 'PRESS', 'FLOW'))[r])]
    K.board('panel', s, M.pmask('panel', 'bezel', 'key', 'gauge', 'lamp0', 'lamp1') & ((N @ PN) > .6), u, v)
    words = iter('EPU GEN BATT L R APU BIT FLCS TRIM ALT RAD VOX MIC GUARD HF UHF KY ZERO CABIN DEFOG RAIN HEAT PITOT ICE FORM NAV ANTI DOME FLOOD CONS INST MAP CTR TANK XFER DUMP PROBE AAR EXT FWD AFT AUTO MAN TEST RESET ARM SAFE OFF ON STBY LAMP HORN EJECT AFT SOLO BOTH LINK ID SIF MODE CODE HOLD CRYPTO TIME EVENT PLAY REC VTR BUS A B C MAIN ALTN HOOK BRK NWS LCK'.split() * 3)
    for sd, nm in ((1, 'conR'), (-1, 'conL')):
        c = Sheet(-.5, .5, -.36, .58, 1200)
        for j, y0 in enumerate(CROWS):
            a, b = sd * .3825, y0 + .025; c.line([(a - .078, b - .043), (a + .078, b - .043), (a + .078, b + .043), (a - .078, b + .043)], .0009, k='txt', close=True); W(c, (a, b + .0385), ('EXTERIOR LTG', 'COMM / IFF', 'FUEL MGMT', 'AIR COND', 'FLT CONTROL')[j] if sd < 0 else ('SENSOR PWR', 'AVIONICS', 'DATALINK', 'OXYGEN', 'STORES')[j], .0052, rot=180, flip=False) if 0 else c.text((a, b + .0385), ('EXTERIOR LTG', 'COMM / IFF', 'FUEL MGMT', 'AIR COND', 'FLT CONTROL')[j] if sd < 0 else ('SENSOR PWR', 'AVIONICS', 'DATALINK', 'OXYGEN', 'STORES')[j], .0052, k='txt', rot=180, flip=True)
            for r in range(3): [c.text((sd * (.3285 + k * .036), y0 + r * .024 + .0112), next(words), .0034, k='txt', rot=180, flip=True) for k in range(4) if CK[sd][j][r][k] < 4]
            [c.dot((a + e * .074, b + f * .039), .0034, k='screw') for e in (-1, 1) for f in (-1, 1)]
        K.board(nm, c, M.pmask(nm) & (N[..., 2] > .6), P[..., 0], P[..., 1])
    # gloves: drawn on the back of the hand, seen from its outer side
    h = Sheet(-.21, .08, -.03, .16, 1500)
    for z0, z1 in ((.060, .088), (.056, .067), (.050, .046)): L = [(-.082, z0), (-.03, (z0 * .4 + z1 * .6)), (.012, z1)]; h.line(L, .0013); q = resample(L, 26); [h.line([q[i], q[i] * .45 + q[i + 1] * .55], .0011, k='stitch') for i in range(0, 25)]
    for y in (-.122, -.146): h.line([(y, -.03), (y, .12)], .0014); [h.line([(y + .003, z), (y + .003, z + .003)], .0010, k='stitch') for z in np.arange(-.02, .11, .0055)]
    h.poly([(-.146, .0), (-.122, .0), (-.122, .10), (-.146, .10)], k='velcro'); h.poly([(-.014, .028), (.016, .030), (.016, .108), (-.014, .106)], k='pad'); h.line([(-.014, .028), (.016, .030), (.016, .108), (-.014, .106)], .0011, close=True)
    K.hl = np.zeros_like(P)
    for nm, f, gp, R in HANDS:
        m = M.pmask(nm); loc = (P - gp) @ R * [f, 1, 1]; K.hl[m] = loc[m]; nl = N @ R * [f, 1, 1]; K.board(nm, h, m & (nl[..., 0] > -.15), loc[..., 1], loc[..., 2])
    # suit pockets, seen from above; insulation quilting on the walls; the card on the knee
    lg = Sheet(-.32, .32, -.2, .7, 900)
    for sd in (-1, 1):
        for q in ([(.06, .10), (.20, .12), (.215, .30), (.075, .285)], [(.02, .38), (.02, -.1)], [(.262, .38), (.24, -.1)]): q = [(sd * a, b) for a, b in q]; lg.line(q, .0018, close=len(q) > 2); Q = resample(np.array(q), 60, len(q) > 2); [lg.line([Q[i] + [sd * .004, .003], Q[i] * .5 + Q[i + 1] * .5 + [sd * .004, .003]], .0014, k='stitch') for i in range(59)]
    K.board('leg', lg, M.pmask('leg') & (N[..., 2] > .1), P[..., 0], P[..., 1])
    w = Sheet(-.7, 1.2, -1.1, -.2, 500); [w.line([(a, -1.1), (a + .9, -.2)], .002) for a in np.arange(-1.6, 1.2, .075)]; [w.line([(a, -.2), (a + .9, -1.1)], .002) for a in np.arange(-1.6, 1.2, .075)]; K.board('wall', w, M.pmask('wall') & (np.abs(N[..., 0]) > .5), P[..., 1], P[..., 2])
    c = Sheet(-.066, .066, -.080, .092, 3000); y = -.072
    for i, q in enumerate(('MISSION CARD   07 / VANGUARD', 'SYDNEY      0540L   DAWN  CAVOK', 'MELBOURNE   0915L   TS +RA  CB 9', 'SAN FRAN    1905L   FG BAY', 'NEW YORK    2230L   NIGHT', 'BINGO 3.2   JOKER 4.5   G LIM 9', 'GUARD 243.0   TAC 251.6')): f = .0052 if i else .0060; sh_w = font(f * 3000 * 1.36, True, mono).getlength(q) / 3000; c.text((-.060 + sh_w / 2, y + i * .0092), q, f, k='txt', face=mono)
    pts = [(-.045, .055), (-.022, .030), (.012, .044), (.047, .018)]; c.line(pts, .0009, k='red'); [c.line([(p[0] + .003 * math.cos(t), p[1] + .003 * math.sin(t)) for t in np.linspace(0, 6.3, 14)], .0008, k='txt') for p in pts]; [c.text((p[0], p[1] + .008), q, .0042, k='txt') for p, q in zip(pts, ('SYD', 'MEL', 'SFO', 'NYC'))]; c.line([(-.062, -.004), (.062, -.004)], .0007, k='txt'); c.line(catmull([(-.06, .075), (-.03, .062), (0, .072), (.03, .060), (.06, .070)], 30), .0006, k='txt'); [c.line([(-.062, z), (.062, z)], .0003, k='faint') for z in np.arange(0, .09, .009)]; [c.line([(x, 0), (x, .09)], .0003, k='faint') for x in np.arange(-.06, .063, .009)]
    o, R = M.paper if hasattr(M, 'paper') else PAPER; loc = (P - o) @ R; K.board('paper', c, M.pmask('paper'), loc[..., 0], -loc[..., 1]); return K
PAPER = (np.array([-.165, .315, -.505]), rotm(.30, .10, -.12)); _RS = rotm(-6 * D, -7 * D, 6 * D); _RT = rotm(-30 * D, 9 * D, -8 * D); HANDS = (('handR', 1, np.array([.372, .455, -.427]), _RS), ('handL', -1, np.array([-.372, .43, -.440]), _RT))
def paint(M):
    log('paint'); P, N, A, m = M.P, M.N, M.ao, M.pmask; K = boards(M); q = P.astype(np.float32); z0 = np.zeros(M.mask.shape, np.float32); big, mid, fine = fbm(q, 3., 3) - .5, fbm(q, 22., 4) - .5, vnoise(q, 900.) - .5; log('noise')
    T = dict(base=np.zeros(M.mask.shape + (3,), np.float32), rough=z0 + .5, metal=z0.copy(), height=fine * .00002, emit=np.zeros(M.mask.shape + (3,), np.float32), mid=mid, fine=fine); S = lambda *a, **k: solid(T, m(*a), **k)
    line, txt, amb, stitch, screw = [K.get(k, .0002) for k in ('line', 'txt', 'amber', 'stitch', 'screw')]
    S('panel', col='34383b', rough=.58, metal=.1); S('bezel', col='1c1e20', rough=.48, metal=.1); S('button', 'key', col='2c2f32', rough=.55); S('knob', 'boot', 'grip', col='17181a', rough=.55); S('console', col='26292b', rough=.6); S('plate', col='303437', rough=.55, metal=.1); S('gauge', col='141517', rough=.5); S('frame', col='4b5155', rough=.42, metal=.25); S('seal', 'cable', col='141516', rough=.75); S('pad', col='202224', rough=.8); S('metal', col='a4a8aa', rough=.33, metal=.92); S('hud', col='1a1c1e', rough=.45, metal=.2); S('lens', col='0a120e', rough=.05, metal=.2); S('mirror', col='eef1f3', rough=.015, metal=1., var=0); S('glare', col='1b1c1e', rough=.86); S('wall', col='43483f', rough=.9); S('seat', col='32352e', rough=.88); S('compass', col='101113', rough=.12); S('red', col='a5281b', rough=.4); S('paper', col='ded9c8', rough=.85, var=.05); S('gearknob', col='c9c9c4', rough=.4); S('hose', col='2b2d2e', rough=.7); S('strap', col='6f6b52', rough=.9); S('vest', col='3a4034', rough=.92); S('suit', 'sleeve', col='4a503c', rough=.93)
    # leather grain and cloth weave
    lea = m('glare', 'glove', 'pad'); T['height'] += np.where(lea, -np.abs(fbm(q, 260., 3) - .5) * .00055, 0); clo = m('suit', 'sleeve', 'vest', 'strap', 'wall', 'seat'); wv = np.sin(q[..., 0] * 5200 + q[..., 2] * 3100) * np.sin(q[..., 1] * 5200 + q[..., 2] * 2600); T['height'] += np.where(clo, wv * .00006 + (fbm(q * np.array([1, 1.6, 1], np.float32), 45., 3) - .5) * .0024 * m('suit', 'sleeve', 'vest'), 0); T['base'] = np.where(clo[..., None], T['base'] * (1 + big * .35 + mid * .35 + wv * .05)[..., None], T['base'])
    # gloves: flame-proof cloth on the back, leather in the palm and on the finger tips
    g = m('glove'); L = K.hl; pal = clamp((.012 - L[..., 0]) * 90 + (L[..., 1] > .034) * .6 + (mid) * 1.2) * g; pad, vel = K.get('pad', .0006) * g, K.get('velcro') * g; c = mix(mix(np.broadcast_to(hexc('5d6350'), P.shape), hexc('8f8876'), pal), hexc('3c403a'), np.maximum(pad * .85, vel)); T['base'] = np.where(g[..., None], c * (1 + mid * .5 + big * .2 + fine * .1)[..., None], T['base']); T['rough'] = np.where(g, .9 - pal * .22, T['rough']); T['height'] += pad * .0009 + vel * .0007 + np.where(g, (fbm(q * np.array([1, .55, 1], np.float32), 90., 3) - .5) * .0013, 0)
    T['base'] = mix(T['base'], hexc('0b0b0c'), line * .75); T['height'] -= line * .0008; cream = np.where(m('glare')[..., None], hexc('8d6a32'), hexc('a39d86')); T['base'] = mix(T['base'], cream, stitch * .85); T['height'] += stitch * .0005
    sc = screw * (np.abs(np.sin(q[..., 0] * 900)) * .2 + .8); T['base'] = mix(T['base'], hexc('7b7f82'), sc); T['metal'] = np.maximum(T['metal'], sc * .8)
    # instruments
    face, sky = K.get('face') * m('gauge'), K.get('sky') * m('gauge'); T['base'] = mix(T['base'], hexc('0b0c0d'), face); T['base'] = mix(T['base'], hexc('3f7fb5'), sky); T['base'] = mix(T['base'], hexc('5b3c22'), clamp(face - sky) * (np.abs(K.u - .222) < .034)); pap = m('paper'); T['base'] = mix(T['base'], hexc('d9dcd8'), txt * ~pap * .95); T['base'] = mix(T['base'], hexc('1c2433'), txt * pap); T['base'] = mix(T['base'], hexc('b03020'), K.get('red') * pap); T['base'] = mix(T['base'], hexc('8fa7b5'), K.get('faint') * pap * .6); T['base'] = mix(T['base'], hexc('e8962e'), amb)
    # wear: polished paint on edges and where hands reach, dust in the corners
    e = M.edges(.0024, 30); wear = clamp((e - .2) * 1.8) * clamp((fbm(q, 70., 3) - .40) * 6) * m('panel', 'bezel', 'console', 'plate', 'frame', 'button', 'key', 'hud', 'knob', 'grip', 'red'); scr = clamp((fbm(q * np.array([1, 6, 2], np.float32), 60., 3) - .66) * 9) * m('frame', 'console', 'plate', 'bezel') * .35; wear = np.maximum(wear, scr); T['base'] = mix(T['base'], hexc('9a9ea0'), wear * .75); T['metal'] = np.maximum(T['metal'], wear * .8); T['rough'] = lerp(T['rough'], .32, wear * .7); dust = clamp((1 - A) * 1.2) * clamp(mid * 2 + .7) * (N[..., 2] > .2); T['base'] = mix(T['base'], hexc('6b675c'), dust * .22 * ~m('mirror', 'lens')); T['rough'] += dust * .1 + mid * .12
    st = m('stripe'); T['base'] = np.where((st & (((q.sum(-1)) * 42 % 1) > .5))[..., None], hexc('151515'), np.where(st[..., None], hexc('d9a514') * (1 + mid * .5)[..., None], T['base'])); T['rough'] = np.where(st, .45, T['rough'])
    # back-lighting: legends, dials and lamps
    lum = txt * ~pap * m('panel', 'bezel', 'key', 'gauge', 'plate', 'console'); T['emit'] += lum[..., None] * np.array([.62, .95, .70]) * .55; T['emit'] += (amb * m('gauge'))[..., None] * np.array([1., .45, .08]) * .8; T['emit'] += (sky * .10)[..., None] * np.array([.3, .6, 1.])
    for k, c, p in (('lamp0', '5dff8a', .9), ('lamp1', 'ffab2e', 1.5)): mm = m(k) & ((N @ PN) > .5); T['base'] = np.where(m(k)[..., None], hexc('23261f'), T['base']); T['emit'] = np.where(mm[..., None], linear(hexc(c)) * (p * (.35 + txt * 1.6))[..., None], T['emit'])
    T['emit'] = np.where(m('lens')[..., None], np.array([.006, .055, .02]), T['emit']); cp = m('compass'); T['base'] = np.where((cp & (np.abs(np.sin(np.arctan2(q[..., 1] - .50, q[..., 0] - .125) * 12)) < .18) & (np.abs(q[..., 2] - .222) < .008))[..., None], hexc('d8d8d0'), T['base'])
    return pack_tex(M, T, emit=4, aok=.45)
GLASS = {'pbrMetallicRoughness': {'baseColorFactor': [.50, .85, .62, .075], 'metallicFactor': 0, 'roughnessFactor': .03}, 'alphaMode': 'BLEND'}; CANOPY = {'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, .02], 'metallicFactor': 0, 'roughnessFactor': .05}, 'alphaMode': 'BLEND'}; SCREEN = {'pbrMetallicRoughness': {'baseColorFactor': [.004, .005, .006, 1], 'metallicFactor': 0, 'roughnessFactor': .16}}
CAMS = [((0, 0, 0), (0, 1, 0), 17.5), ((0, 0, 0), (0, .75, -.42), 17.5), ((0, -.02, .02), (.35, .42, -.5), 24), ((0, 0, 0), (-.40, .38, -.44), 24), ((0, 0, 0), (0, .3, -.6), 20), ((.22, .15, -.14), (.36, .46, -.36), 40)]
if __name__ == '__main__':
    mode = sys.argv[1] if len(sys.argv) > 1 else 'all'
    if mode == 'clay':
        M = build(); M.finish(clay=True); d = extract(M.sk[0]); n = np.bincount(d['pid']); tot = {}
        for i, p in enumerate(M.sk[1]): tot[p.tag] = tot.get(p.tag, 0) + int(n[i]) * (2 if p.mir else 1)
        print('triangles', sum(tot.values()), dict(sorted(tot.items(), key=lambda k: -k[1])[:14])); clay([M.sk], [CAMS[int(c)] for c in os.environ.get('V', '012345')], WORK + '/ck_clay.png', res=(800, 450), spp=10, sun=(40, 0, 150)); sys.exit()
    if mode in ('all', 'geo'): M = build(); M.finish(size=int(os.environ.get('TEX', 2048)), ao=int(os.environ.get('AO', 40)), dist=1.2)
    if mode == 'geo': sys.exit()
    if mode in ('paint', 'final'): M = Model.load('cockpit')
    M.uvmats = ('screen',); T = paint(M); log('painted'); M.export(T, {'glass': GLASS, 'canopy': CANOPY, 'screen': SCREEN}); mt = tex_material(T, 'cockpit')
    if mode == 'final': M.save_final(mt); sys.exit()
    if 'norender' in sys.argv: sys.exit()
    ob = M.sk[0]; ob.data.materials.clear(); ob.data.materials.append(mt); clay([M.sk], [CAMS[int(c)] for c in os.environ.get('V', '0123')], WORK + '/ck_tex.png', res=(860, 484), spp=24, sun=(40, 0, 150))
