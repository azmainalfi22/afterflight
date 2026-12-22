"""The pilot's office. Modelled around the pilot's eye at the origin: +Y ahead, +Z up, +X right."""
from kit import *
from kit import cap_sdf as cap
from common_parts import rod
from paint import Painter, mix, solid, pack_tex
D = math.pi / 180
TILT = 17 * D; PO = np.array([0, .705, -.186]); PX = np.array([1., 0, 0]); PV = np.array([0, -math.sin(TILT), -math.cos(TILT)]); PN = np.array([0, -math.cos(TILT), math.sin(TILT)])
def onp(u, v, h=0.): return PO + PX * u + PV * v + PN * h
PR = np.stack([PX, -PV, PN], 1)                          # panel frame: x right, y up the panel, z towards the pilot
def pb(u, v, w, h, d, z=0., bev=.0, seg=1): m = box((0, 0, 0), (w, h, d)); m = bevelled(m, bev, seg) if bev else m; return move(m, onp(u, v, z + d / 2), PR)
def smn(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
droop = lambda x: -.080 * np.abs(np.asarray(x) / .45) ** 2.6
def glareshield():
    pr = np.array([(1.10, -.235), (1.0, -.196), (.88, -.172), (.76, -.160), (.69, -.156), (.668, -.158), (.657, -.165), (.655, -.175), (.662, -.183), (.68, -.186), (.76, -.186)]); xs = np.linspace(-.46, .46, 31); P = np.array([[(x, y - .05 * abs(x / .46) ** 3 * (y < .8), z + droop(x)) for x in xs] for y, z in pr]); return grid(P)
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
        th = smn(cap(p, (.020, -.052, .070), (-.010, -.040, .098), .0185, .0145), smn(cap(p, (-.010, -.040, .098), (-.019, -.014, .119), .0135, .0125), cap(p, (-.019, -.014, .119), (-.012, .008, .127), .0122, .0100), .004), .006); d = smn(d, th, .012); d = smn(d, cap(p, w, (.040, -.135, .043), .0275, .0270), .02)
        cf = cap(p, (.040, -.128, .044), (.050, -.178, .034), .0325, .0365); wr = np.sin(p[..., 1] * 420 + np.sin(p[..., 0] * 160 + p[..., 2] * 120) * 1.3) * .0007; d = smn(d, np.abs(cf) - .002, .003); return d + wr
    m = sdf_mesh(fn, (-.055, -.20, -.02), (.095, .072, .150), .0033, 5200, 1)
    def sl(p): d = cap(p, (.048, -.165, .036), (.085, -.42, -.045), .0375, .058); return d + np.sin(p[..., 1] * 85 + np.sin(p[..., 0] * 60 + p[..., 2] * 40) * 1.6) * .0035 * np.clip((-.17 - p[..., 1]) * 20, 0, 1)
    return m, sdf_mesh(sl, (-.03, -.50, -.13), (.17, -.12, .11), .0085, 1300)
def grip():
    P = []
    for z, rx, ry, cx, cy in ((0, .020, .022, 0, 0), (.02, .021, .024, 0, 0), (.05, .019, .021, 0, .001), (.085, .020, .022, 0, .001), (.108, .024, .026, -.002, .004), (.124, .026, .028, -.003, .006), (.134, .022, .024, -.003, .007), (.137, .012, .014, -.003, .007)): a = np.linspace(0, 2 * math.pi, 18, endpoint=False); P.append(np.stack([cx + rx * np.cos(a), cy + ry * np.sin(a), 0 * a + z], 1))
    ms = [grid(np.array(P), close=True, cap=(False, True), flip=True), move(knob(.006, .008, 10), (-.004, .012, .136)), move(knob(.005, .006, 8), (-.018, .010, .130), rotm(0, -.6, 0)), move(knob(.0045, .006, 8), (.012, .012, .132), rotm(0, .5, 0)), bevelled(box((-.002, .034, .100), (.010, .012, .026)), .003)]; return merge(*ms)
def arch(y, w, top, foot, sec, n=33, e=.86, lean=0., k0=0.):
    """A canopy hoop of rectangular section sec=(depth along y, thickness)."""
    t = np.linspace(k0, math.pi - k0, n); C = np.stack([w * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** e, y + lean * np.sin(t), foot + (top - foot) * np.sin(t) ** e], 1); T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); O = np.cross(T, [0, 1, 0]); O /= np.linalg.norm(O, axis=1, keepdims=True); O *= -np.sign(O[n // 2, 2]) * -1; a, b = sec; q = rounded([(-a / 2, 0), (a / 2, 0), (a / 2 * .72, -b), (-a / 2 * .72, -b)], .006, 16); return grid(C[:, None] + np.array([0, 1, 0]) * q[None, :, :1] + O[:, None] * q[None, :, 1:], close=True, cap=(True, True)), C, O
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
    A('hudbox', bevelled(prism([(.60, -.155), (.60, -.172), (.655, -.180), (.86, -.185), (.86, -.150), (.72, -.128), (.64, -.132)], -.088, .088, 'yz'), .006, 2), tag='hud'); A('hudlens', grid(np.array([[(x, y, z) for x in (-.062, 0, .062)] for y, z in ((.645, -.1295), (.715, -.1255))])), tag='lens')
    ga = 24 * D; up = np.array([0, math.sin(ga) * -1, math.cos(ga)]); go = np.array([0, .705, -.128])
    for x in (-1, 1): A(f'post{x}', tube([go + [x * .089, 0, -.02], go + up * .10 + [x * .089, 0, 0], go + up * .165 + [x * .083, 0, 0]], [.0042, .0036, .0028], 8), tag='hud', dens=.7)
    gl = [(-.086, 0), (.086, 0), (.086, .115), (.078, .168), (.055, .184), (-.055, .184), (-.078, .168), (-.086, .115)]; M.node('hud_glass', go); A('hud_glass', move(bevelled(prism(gl, -.0025, .0025, 'xz'), .0012, 1), go, rotm(ga, 0, 0)), node='hud_glass', mat='glass')
    # canopy hoop, mirrors, compass, rails
    hoop, C, O = arch(.555, .492, .315, -.30, (.046, .024), lean=.02); A('hoop', hoop, tag='frame', dens=1.1, smooth=50); hoop2, *_ = arch(.555, .480, .300, -.30, (.020, .010), lean=.02); A('hoop2', hoop2, tag='seal', dens=.6)
    for i in range(3, 30, 3): A(f'bolt{i}', move(revolve([(.0045, 0), (.0045, .002), (.0, .0025)], 8, 'z'), C[i] + [0, -.0165, 0] - O[i] * .020, None), tag='metal', dens=.5)
    for i, (k, tw) in enumerate(((9, -.10), (16, 0), (23, .10))):
        c = C[k] - O[k] * .050 + [0, -.020, 0]; R = rotm(0, 0, tw * 2.2) @ rotm(-.12, (0, .55, 0)[1] * 0 + (-.55 if i == 0 else .55 if i == 2 else 0) * -1, 0) if i != 1 else rotm(-.10, 0, 0); w, h = (.118, .040) if i != 1 else (.150, .042); q = rounded([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)], .012, 28)
        A(f'mir{i}', move(merge(grid(np.array([np.c_[q[:, 0], 0 * q[:, 0] + y, q[:, 1]] * [k_, 1, k_] for y, k_ in ((.012, .80), (.004, .98), (-.004, 1.0), (-.007, .965), (-.004, .94))]), close=True, cap=(True, False), flip=True)), c, R), tag='frame'); A(f'mirg{i}', move((np.c_[q[:, 0] * .945, 0 * q[:, 0] - .0045, q[:, 1] * .945], [list(range(len(q)))[::-1]], None), c, R), tag='mirror', dens=.6); A(f'mirs{i}', rod(c + [0, .01, 0], C[k] - O[k] * .012, .005, 8), tag='metal', dens=.5)
    A('compass', merge(move(sphere((0, 0, 0), (.022, .022, .021), 16, 10), C[13] * 0 + [.125, .50, .222]), rod((.125, .52, .235), (.13, .555, .268), .005, 6)), tag='compass'); 
    y = np.array([.62, .50, .30, .05, -.20, -.45, -.60]); xs = np.array([.455, .485, .505, .515, .505, .47, .43]); sec = rounded([(.055, -.05), (.055, .012), (.010, .022), (-.022, .010), (-.030, -.02), (-.018, -.05)], .008, 20); P = np.array([[(x + a, yy, -.275 + b + .02 * (.6 - yy)) for a, b in sec] for x, yy in zip(np.interp(np.linspace(.62, -.60, 15), y[::-1], xs[::-1]), np.linspace(.62, -.60, 15))]); A('rail', grid(P, close=True), mir=True, tag='frame', smooth=40); A('railpad', tube([(.468, .40, -.243), (.480, .2, -.237), (.486, .0, -.233), (.478, -.2, -.230)], [.010, .012, .012, .010], 8), mir=True, tag='pad')
    for i, yy in enumerate((.34, .10, -.14)): A(f'latch{i}', bb((.470, yy, -.268), (.018, .050, .022), .004), mir=True, tag='metal', dens=.7)
    A('grab', tube(catmull([(.452, .46, -.262), (.425, .44, -.245), (.420, .38, -.238), (.425, .32, -.245), (.450, .30, -.262)], 14), .0075, 8), mir=True, tag='stripe'); hoop3, *_ = arch(-.42, .47, .30, -.25, (.06, .03), n=21); A('rear', hoop3, tag='frame', dens=.5)
    # tub: walls, floor, bulkheads
    A('wall', grid(np.array([[(x, yy, z) for yy in np.linspace(1.12, -.62, 9)] for x, z in ((.535, -.24), (.53, -.32), (.50, -.55), (.46, -.80), (.42, -1.02))])), mir=True, tag='wall', proj='wall', dens=.55); A('floor', grid(np.array([[(x, yy, -1.02) for yy in (1.12, .4, -.62)] for x in (-.44, 0, .44)])), tag='wall', dens=.35); A('fwd', grid(np.array([[(x, 1.12, z) for x in np.linspace(-.55, .55, 5)] for z in (-.23, -1.02)])), tag='wall', dens=.3); A('aft', grid(np.array([[(x, -.62, z) for x in np.linspace(-.55, .55, 5)] for z in (.10, -.24, -1.02)])), tag='wall', dens=.35)
    for i, (z, r) in enumerate(((-.335, .008), (-.355, .006), (-.375, .010))): A(f'pipe{i}', tube([(.515 - (z + .335) * -.12, yy, z + .01 * math.sin(yy * 9 + i)) for yy in np.linspace(.60, -.55, 12)], r, 6), mir=True, tag='cable', dens=.4)
    # consoles
    for sd, nm in ((1, 'conR'), (-1, 'conL')):
        A(nm, bb((sd * .385, .13, -.545), (.195, .86, .13), .006, 2), tag='console', proj=nm, dens=1.0); A(nm + 'side', bb((sd * .30, .13, -.76), (.03, .86, .32), .004), tag='wall', dens=.4); A(nm + 'edge', tube([(sd * .288, .56, -.482), (sd * .288, -.30, -.482)], .007, 6), tag='metal', dens=.4)
        rng = np.random.default_rng(11 + sd)
        for j, y0 in enumerate((-.22, -.13, -.04, .44)):
            for r in range(3):
                for c in range(4):
                    x, yy = sd * (.325 + c * .036), y0 + r * .024
                    k = rng.integers(0, 5); q = (x, yy, -.480)
                    if k == 0 and r == 1: A(f'{nm}k{j}{r}{c}', move(knob(.0095, .014, 12), q), tag='knob', dens=.6)
                    elif k in (1, 2): A(f'{nm}t{j}{r}{c}', move(toggle(.4 if rng.random() < .5 else -.4), q), tag='metal', dens=.6)
                    elif k == 3: A(f'{nm}b{j}{r}{c}', bb((x, yy, -.478), (.016, .012, .007), .0015), tag='key', dens=.8)
        A(nm + 'guard', bb((sd * .345, .345, -.474), (.022, .032, .016), .003), tag='red')
    # stick and throttle, each with a gloved hand and forearm
    SB = np.array([.372, .455, -.462]); TB = np.array([-.372, .43, -.470]); RS = rotm(-6 * D, -7 * D, 6 * D); hm, sl = hand(); M.node('stick', SB); M.node('throttle', TB)
    A('boot', move(revolve([(.050, -.02), (.050, .002), (.042, .008), (.044, .014), (.034, .018), (.036, .024), (.026, .028), (.024, .036)], 20, 'z', flip=True), SB), node='stick', tag='boot', smooth=60); gp = SB + np.array([0, 0, .035]); A('grip', move(grip(), gp, RS), node='stick', tag='grip'); A('handR', move(hm, gp, RS), node='stick', tag='glove', smooth=80, dens=1.3); A('armR', move(sl, gp, RS), node='stick', tag='sleeve', smooth=80, dens=.7)
    mx = lambda m: (np.asarray(m[0]) * [-1, 1, 1], [f[::-1] for f in m[1]], None); RT = rotm(-30 * D, 9 * D, -8 * D); tp = TB + np.array([0, 0, .030]); A('quad', bb((-.372, .40, -.476), (.075, .27, .016), .005, 2), tag='bezel', proj='conL'); A('slot', bb((-.372, .40, -.468), (.012, .22, .004), .001), tag='boot'); A('tarm', tube([TB + [0, 0, -.01], TB + [0, 0, .02], tp + [0, .004, .015]], [.010, .010, .014], 8), node='throttle', tag='metal'); A('tgrip', move(mx(grip()), tp, RT), node='throttle', tag='grip'); A('handL', move(mx(hm), tp, RT), node='throttle', tag='glove', smooth=80, dens=1.3); A('armL', move(mx(sl), tp, RT), node='throttle', tag='sleeve', smooth=80, dens=.7)
    crew(M, bb); return M
def crew(M, bb):
    A = M.add; wr = lambda p, a=.004: np.sin(p[..., 1] * 60 + np.sin(p[..., 0] * 45) * 1.7 + p[..., 2] * 30) * np.sin(p[..., 2] * 50 + p[..., 0] * 38 + p[..., 1] * 17) * a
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
CAMS = [((0, 0, 0), (0, 1, 0), 20.2), ((0, 0, 0), (0, .75, -.42), 20.2), ((0, -.02, .02), (.35, .42, -.5), 24), ((0, 0, 0), (-.40, .38, -.44), 24), ((0, 0, 0), (0, .3, -.6), 20), ((.55, -.75, .45), (0, .5, -.3), 28)]
if __name__ == '__main__' and 'clay' in sys.argv:
    M = build(); M.finish(clay=True); d = extract(M.sk[0]); n = np.bincount(d['pid']); tot = {}
    for i, p in enumerate(M.sk[1]): tot[p.tag] = tot.get(p.tag, 0) + int(n[i]) * (2 if p.mir else 1)
    print('triangles', sum(tot.values()), dict(sorted(tot.items(), key=lambda k: -k[1])[:14])); s = bpy.data.materials.new('s'); s.use_nodes = True; s.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.02, .1, .1, 1); M.other['screen'][0].data.materials.append(s)
    clay([M.sk, M.other['screen']], CAMS, WORK + '/ck_clay.png', res=(800, 450), spp=14, sun=(40, 0, 150))
