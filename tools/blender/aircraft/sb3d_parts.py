"""Pilot, cockpit, landing gear, bays and small fittings of the SB-3D."""
from sb3d_geo import *
from common_parts import *
from kit import cap_sdf as cap
EYE = (0, 5.12, .955)
def pol(q): return [(x, float(Y(s))) for x, s in q]
def smn(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def pilot():
    """Suit, helmet, visor, mask. Local frame: helmet centre at the origin, +Y ahead."""
    def suit(p):
        q = p.copy(); q[..., 0] = np.abs(q[..., 0]); d = cap(q, (0, -.06, -.17), (0, -.05, -.10), .075, .07); d = smn(d, cap(q, (0, -.10, -.33), (.155, -.10, -.27), .10, .085), .06); d = smn(d, cap(q, (.06, -.09, -.34), (.05, -.05, -.62), .135, .13), .06)
        d = smn(d, cap(q, (.215, -.10, -.28), (.27, -.02, -.52), .075, .058), .03); d = smn(d, cap(q, (.27, -.02, -.52), (.27, .24, -.60), .056, .042), .02); d = smn(d, cap(q, (.10, -.02, -.68), (.13, .42, -.60), .095, .075), .04); wr = np.sin(q[..., 1] * 70 + np.sin(q[..., 2] * 45) * 2) * np.sin(q[..., 2] * 60 + q[..., 0] * 40) * .0035; return d + wr
    s = sdf_mesh(suit, (-.40, -.30, -.80), (.40, .54, -.05), .016, 2300)
    vest = sdf_mesh(lambda p: np.maximum(suit(p) - .016, np.maximum(-p[..., 2] - .62, np.maximum(p[..., 2] + .245, np.abs(p[..., 0]) - .16))), (-.24, -.30, -.70), (.24, .20, -.2), .014, 700)
    R = np.array([.128, .155, .150]); hel = lambda p: (np.linalg.norm(p / R, axis=-1) - 1) * .13
    def shell_(p): d = hel(p); cut = np.maximum(p[..., 2] + .015 - (p[..., 1] < 0) * 9, -p[..., 1] + .045); d = np.maximum(d, -np.maximum(hel(p) - .05, np.maximum(p[..., 2] - .02 - .0, -(p[..., 1] - .06)))); d = np.maximum(d, -p[..., 2] - .125); e = p.copy(); e[..., 0] = np.abs(e[..., 0]); return smn(d, np.linalg.norm((e - np.array([.118, -.01, -.03], np.float32)) / np.array([.022, .05, .055]), axis=-1) * .03 - .03, .012)
    h = sdf_mesh(shell_, (-.17, -.18, -.16), (.17, .18, .18), .010, 900)
    v = sdf_mesh(lambda p: np.maximum(np.abs(hel(p) - .006) - .004, np.maximum(np.abs(p[..., 2] - .022) - .062 + np.abs(p[..., 0]) * .12, .035 - p[..., 1])), (-.16, 0, -.08), (.16, .19, .12), .0085, 520)
    m = sdf_mesh(lambda p: smn(cap(p, (0, .115, -.05), (0, .150, -.098), .052, .040), cap(p, (0, .155, -.105), (0, .155, -.135), .024, .020), .012), (-.08, .03, -.18), (.08, .24, .02), .009, 420)
    hose = tube(catmull([(0, .155, -.13), (.03, .16, -.22), (.10, .08, -.33), (.17, -.02, -.42)], 14), .015, 7); return dict(suit=s, vest=vest, helmet=h, visor=v, mask=m, hose=hose)
def seat():
    """Ejection seat around the same frame."""
    ms = [bevelled(box((0, -.235, .03), (.20, .09, .20)), .018), bevelled(box((0, -.26, -.36), (.38, .10, .66)), .02), bevelled(box((0, -.05, -.82), (.42, .44, .12)), .03)]
    for x in (-1, 1): ms += [bevelled(box((x * .165, -.275, -.10), (.05, .11, .52)), .01), bevelled(box((x * .225, -.10, -.66), (.035, .40, .22)), .01), rod((x * .09, -.29, .13), (x * .09, -.29, -.7), .022, 8), bevelled(box((x * .10, -.22, .15), (.05, .05, .035)), .006)]
    ms.append(tube(catmull([(-.05, .16, -.77), (-.05, .19, -.70), (0, .195, -.68), (.05, .19, -.70), (.05, .16, -.77)], 12), .010, 6)); return merge(*ms)
def straps():
    ms = []
    for x in (-1, 1): ms.append(grid(ribbon(catmull([(x * .075, -.20, -.13), (x * .085, -.14, -.205), (x * .085, .005, -.29), (x * .07, .055, -.42), (x * .03, .085, -.56)], 10), .042, (0, .6, .8)), flip=x < 0))
    ms.append(bevelled(box((0, .095, -.57), (.075, .02, .075)), .012)); return merge(*ms)
def ribbon(path, w, up):
    T, _, _ = frames(path); S = np.cross(T, np.array(up)); S /= np.linalg.norm(S, axis=1, keepdims=True); return np.stack([path - S * w / 2, path, path + S * w / 2], 1)
def dash():
    """Glareshield, panel, HUD and side consoles (right half unless noted)."""
    y = lambda s: float(Y(s)); ms = []; xs = np.linspace(0, .40, 7); S = np.array([3.62, 3.9, 4.2, 4.42, 4.55, 4.57]); P = []
    for s, z, w in zip(S, (.50, .60, .70, .735, .72, .69), (.20, .29, .345, .36, .355, .35)): x = np.linspace(0, w, 7); P.append(P3(x, s, z - .10 * (x / w) ** 3))
    ms.append(grid(np.array(P), flip=False)); ms.append(move(bevelled(box((.18, 0, 0), (.36, .03, .34)), .01), (0, y(4.57), .50), None)); ms.append(bevelled(box((.33, y(5.05), .30), (.15, .95, .12)), .012)); ms.append(bevelled(box((.33, y(4.95), .37), (.04, .10, .06)), .01)); return merge(*ms)
def seat_deck(): return grid(np.stack([P3(np.linspace(0, max(.01, min(.36, float(sill(s)) - .035)), 4), s, z) for s, z in ((5.62, -.1), (5.62, .60), (5.75, .66), (6.4, .76), (7.0, .84), (7.4, .87))]), flip=False)
def door_pair(M, name, piece, node, zside, t=.022, mir=True, dens=.8):
    """Give a cut-out piece thickness: the outside keeps its place in the skin's texture."""
    V, F, U = piece; V = np.asarray(V); M.add(name, piece, node=node, mir=mir, proj='top' if zside > 0 else 'bot', tag='door'); W = V.copy(); W[:, 2] -= zside * t; cnt = {}
    for f in F:
        for i in range(len(f)): a, b = f[i], f[(i + 1) % len(f)]; cnt[(a, b)] = 1
    rim = [(a, b) for a, b in cnt if (b, a) not in cnt and abs(V[a][0]) + abs(V[b][0]) > 1e-5]; n = len(V); X = np.vstack([W, V]); G = [f[::-1] for f in F] + [[a + n, a, b, b + n] for a, b in rim]; M.add(name + '_in', compact((X, G, None)), node=node, mir=mir, tag='doorin', dens=.5)
def nose_gear():
    a = np.array([0, float(Y(5.62)), -.42]); w = np.array([0, float(Y(5.70)), -1.90]); t, r = wheel(.29, .19, 24); ms = [rod(a, (0, w[1] + .05, -1.15), .058, 12), rod((0, w[1] + .06, -1.1), (0, w[1] + .02, -1.62), .040, 12), revolve([(.075, .0), (.075, .05)], 12, 'z', flip=True)]
    ms[2] = move(ms[2], (0, w[1] + .055, -1.16)); ms.append(move(bevelled(box((0, 0, 0), (.30, .09, .09)), .02), (0, w[1] + .02, -1.60)))
    for x in (-1, 1): ms.append(tube([(x * .135, w[1] + .02, -1.60), (x * .135, w[1] + .01, -1.75), (x * .125, w[1], -1.90)], [.034, .032, .040], 8))
    ms += [rod((-.17, w[1], -1.9), (.17, w[1], -1.9), .025, 8), rod((0, a[1] + .02, -.95), (0, a[1] + .85, -.40), .026, 8), rod((.05, w[1] + .13, -1.2), (.05, w[1] + .16, -1.45), .012, 6), rod((.05, w[1] + .16, -1.45), (.02, w[1] + .06, -1.6), .012, 6), rod((-.12, a[1], -.42), (.12, a[1], -.42), .045, 10)]
    lamp = [move(revolve([(0, .03), (.055, .025), (.062, 0), (.05, -.05), (0, -.06)], 14, 'y', flip=False), (x * .09, w[1] + .16, -1.02)) for x in (-1, 1)]; return a, merge(*ms), move(t, w), move(r, w), merge(*lamp)
def main_gear():
    y0 = float(Y(11.75)); a = np.array([1.34, y0, -.42]); w = np.array([1.50, y0 - .06, -1.77]); t, r = wheel(.42, .27, 28); k = np.array([1.36, y0, -1.18]); ms = [tube([a, (1.35, y0, -.8), k], [.085, .085, .080], 12), rod(k, (1.385, y0 - .02, -1.62), .056, 12), tube([(1.37, y0, -1.60), (1.385, y0 - .06, -1.77)], [.075, .085], 10), rod((1.36, w[1], -1.77), (1.62, w[1], -1.77), .045, 10), rod((1.35, y0 + .02, -1.0), (1.05, y0 + .1, -.45), .036, 8), rod((1.35, y0, -.95), (1.36, y0 + .72, -.40), .030, 8), rod((1.36, y0 + .10, -1.2), (1.36, y0 + .19, -1.45), .016, 6), rod((1.36, y0 + .19, -1.45), (1.38, y0 + .06, -1.66), .016, 6), move(revolve([(.10, 0), (.10, .05)], 12, 'z', flip=True), (1.36, y0, -1.22)), rod((1.22, y0, -.42), (1.5, y0, -.42), .06, 10), tube(catmull([(1.41, y0 - .05, -.6), (1.46, y0 - .09, -1.1), (1.43, y0 - .12, -1.5), (1.41, y0 - .10, -1.72)], 10), .010, 5)]; return a, merge(*ms), move(t, w), move(r, w)
def fittings(M):
    y = lambda s: float(Y(s)); ms = []
    # dorsal and ventral blade aerials, probes, faceted sensor window under the nose
    blade = lambda s, z, L, h, sg: (lambda m: (np.c_[m[0][:, 0] * (1 - .6 * (np.abs(m[0][:, 2] - z) > h * .5)), m[0][:, 1:]], m[1], None))(prism([(y(s), z), (y(s) - h * .55, z + sg * h), (y(s) - L * .8, z + sg * h), (y(s) - L, z)][::sg], -.011, .011, 'yz'))
    M.add('aer1', blade(7.95, float(upper(0., 7.95)) - .02, .34, .17, 1), tag='aerial', smooth=20); M.add('aer2', blade(8.3, -.935, .32, .16, -1), tag='aerial', smooth=20); M.add('aer3', blade(3.9, -.735, .22, .10, -1), tag='aerial', smooth=20)
    for i, (x, s, z, d) in enumerate(((.33, 1.32, -.11, (.05, .16)), (.415, 1.62, -.18, (.05, .13)))): M.add(f'probe{i}', tube([(x - .03, y(s), z), (x + d[0], y(s) + .015, z - .012), (x + d[0] + .012, y(s) + d[1], z - .014)], [.013, .011, .005], 7), mir=True, tag='probe')
    q = [(0, 1.98), (.115, 2.12), (.135, 2.42), (.10, 2.66), (0, 2.76)]; zf = lambda x, s: float(zb(s)) + .01 * (x / .14) ** 2; V = [(0, y(2.30), float(zb(2.3)) - .125), (.052, y(2.28), float(zb(2.3)) - .112), (.045, y(2.52), float(zb(2.5)) - .085), (0, y(2.55), float(zb(2.5)) - .09)] + [(x, y(s), zf(x, s) + .015) for x, s in q]; M.add('eots', (np.array(V), [[0, 1, 5, 4][::-1], [1, 6, 5], [1, 2, 6][::-1], [2, 7, 6], [2, 3, 8, 7], [0, 3, 2, 1][::-1]][:0] + [[4, 5, 1, 0], [5, 6, 1], [6, 2, 1], [6, 7, 2], [7, 8, 3, 2], [0, 1, 2, 3]], None), mir=True, tag='sensor', smooth=5)
    M.add('irst', move(sphere((0, 0, 0), (.075, .085, .075), 14, 9), (0, y(3.08), float(upper(0., 3.08)) + .015)), tag='sensor'); M.add('irstb', move(revolve([(.10, -.02), (.10, .012), (.082, .022), (.074, .02)], 18, 'z', flip=True), (0, y(3.08), float(upper(0., 3.08)))), tag='probe')
    # trailing edge static wicks
    for i, x in enumerate((3.0, 3.6, 4.2, 4.9, 5.4)): s = float(s_te(x)); M.add(f'wick{i}', tube([(x, y(s) + .02, float(zw(x))), (x, y(s) - .11, float(zw(x)))], .0045, 4), node='flap' if x < 4.5 else 'aileron', mir=True, tag='wick')
    # nav lights and formation strips
    L = lambda n, m, tag, **k: M.add(n, m, mir=True, tag=tag, **k)
    [M.add(n, move(sphere((0, 0, 0), (.026, .13, .024), 10, 7), (6.44 * f, y(13.60), float(zw(6.44)))), tag=n, dens=2) for n, f in (('nav_r', 1), ('nav_l', -1))]; h = np.array([2.42]); a, b, _, _ = fin_pts(h); L('tail', move(sphere((0, 0, 0), (.022, .05, .05), 8, 7), b[0] + [0, .03, 0]), 'white')
    def strip(p, u, v, w, h_, n): p, u, v, n = map(np.array, (p, u, v, n)); return grid(np.array([[p - u * w - v * h_, p + u * w - v * h_], [p - u * w + v * h_, p + u * w + v * h_]]) + n * .006)
    c = FO + FD * 1.55; c = c + [0, float(Y(f_le(1.55))) - .55, 0]; L('strip_f', strip(c + FN * .036, (0, 1, 0), FD, .28, .045, FN), 'strip', dens=1.6)
    s0 = 2.9; e, k = float(edge(s0)), .56 * float(edge(s0)); d = np.array([k - e, 0, float(zb(s0)) + .01 - float(zp(s0))]); d /= np.linalg.norm(d); nn = np.array([-d[2], 0, d[0]]); nn *= np.sign(nn[0]); c = np.array([e, y(s0), float(zp(s0))]) + d * .20; u = np.array([float(edge(s0 - .3)) - float(edge(s0 + .3)), .6, 0]); u /= np.linalg.norm(u); L('strip_n', strip(c + nn * .006, u, d, .30, .045, nn), 'strip', dens=1.6)
    # formation strips the chase camera can see at night: wing tips, shoulders, inner faces of the fins
    def up(n, x, s, w, h_, rot): c_, s_ = math.cos(rot), math.sin(rot); q = [[(x + a * c_ - b * s_, s + a * s_ + b * c_) for a in (-w, 0, w)] for b in (-h_, h_)]; L(n, grid(np.array([[(a, y(b), float(upper(a, b)) + .006) for a, b in r] for r in q])), 'strip', dens=1.5)
    up('strip_w', 5.35, 13.05, .30, .035, .80); up('strip_s', 1.70, 8.62, .26, .035, 1.02); up('strip_a', 1.70, 14.6, .03, .26, 0); c = FO + FD * 1.55; c = c + [0, float(Y(f_le(1.55))) - .55, 0]; L('strip_i', strip(c - FN * .036, (0, 1, 0), FD, .28, .045, -FN), 'strip', dens=1.6)
    # gun port fairing on the shoulder
    P = []
    for s, w, h_ in ((8.05, .01, .0), (8.2, .06, .018), (8.7, .085, .03), (9.4, .06, .02), (9.9, .01, .0)): x = np.linspace(-1, 1, 7); X = 1.38 + x * w; P.append(P3(X, s, upper(X, s) + h_ * (1 - x ** 2) + .001))
    L('gunfair', grid(np.array(P)), 'gun'); L('gunhole', move(revolve([(.040, .0), (.040, -.25), (0, -.25)], 12, 'y', flip=True), (1.38, y(8.16), float(upper(1.38, 8.16)) + .012)), 'hole')
# ---- markings: their own small sheet, because text must not be mirrored
RECT = dict(name=(0, 0, 620, 150), crest=(640, 0, 900, 260), serial=(0, 160, 300, 220), modex=(0, 230, 260, 430), call=(320, 160, 620, 215), rescue=(280, 225, 620, 310), nostep=(280, 320, 520, 370), danger=(280, 380, 560, 500), eject=(580, 280, 760, 460), tally=(780, 300, 1020, 360), stripe=(780, 380, 1020, 420), tiny=(780, 440, 1020, 500))
def decal_sheet():
    ss = 2; im = Image.new('RGBA', (1024 * ss, 512 * ss), (150, 158, 166, 0)); d = ImageDraw.Draw(im); lt, am, rd, wh = (172, 180, 188, 255), (205, 146, 52, 255), (176, 54, 40, 255), (205, 208, 208, 255); f = lambda px, face='InterDisplay-ExtraBold.otf': ImageFont.truetype('/usr/share/fonts/opentype/inter/' + face, px * ss)
    def fit(k, s, c, pad=6):
        x0, y0, x1, y1 = [v * ss for v in RECT[k]]; px = 10
        while True:
            b = f(px).getbbox(s)
            if b[2] - b[0] > x1 - x0 - pad * ss * 2 or b[3] - b[1] > y1 - y0 - pad * ss * 2: break
            px += 1
        b = f(px - 1).getbbox(s); d.text(((x0 + x1) / 2 - (b[0] + b[2]) / 2, (y0 + y1) / 2 - (b[1] + b[3]) / 2), s, fill=c, font=f(px - 1))
    fit('name', 'SB-3D', lt); fit('serial', 'SB 0327', lt); fit('modex', '07', lt); fit('call', 'VANGUARD', wh); fit('nostep', 'NO STEP', lt)
    for k, xs in (('name', (.095, .30, .575, .845)), ('modex', (.27, .73))):                       # stencil bridges
        x0, y0, x1, y1 = [v * ss for v in RECT[k]]
        for v in xs: d.rectangle([x0 + (x1 - x0) * v, y0, x0 + (x1 - x0) * v + 5 * ss, y1], fill=(150, 158, 166, 0))
    s = ss; cx, cy = 770 * s, 130 * s; d.ellipse([cx - 118 * s, cy - 118 * s, cx + 118 * s, cy + 118 * s], outline=lt, width=8 * s); d.polygon([(cx, cy - 92 * s), (cx + 74 * s, cy + 58 * s), (cx + 22 * s, cy + 34 * s), (cx, cy + 78 * s), (cx - 22 * s, cy + 34 * s), (cx - 74 * s, cy + 58 * s)], fill=lt); d.polygon([(cx, cy - 40 * s), (cx + 26 * s, cy + 22 * s), (cx, cy + 8 * s), (cx - 26 * s, cy + 22 * s)], fill=am)
    x0, y0 = 280 * s, 225 * s; d.polygon([(x0 + 6 * s, y0 + 42 * s), (x0 + 60 * s, y0 + 8 * s), (x0 + 60 * s, y0 + 24 * s), (x0 + 330 * s, y0 + 24 * s), (x0 + 330 * s, y0 + 62 * s), (x0 + 60 * s, y0 + 62 * s), (x0 + 60 * s, y0 + 78 * s)], fill=am); d.text((x0 + 92 * s, y0 + 23 * s), 'RESCUE', fill=(30, 30, 30, 255), font=f(32))
    x0, y0 = 280 * s, 380 * s; d.polygon([(x0 + 6 * s, y0 + 112 * s), (x0 + 60 * s, y0 + 10 * s), (x0 + 114 * s, y0 + 112 * s)], outline=rd, width=9 * s); d.text((x0 + 53 * s, y0 + 44 * s), '!', fill=rd, font=f(52)); d.text((x0 + 126 * s, y0 + 22 * s), 'DANGER', fill=rd, font=f(32)); d.text((x0 + 126 * s, y0 + 62 * s), 'JET INTAKE', fill=rd, font=f(22))
    x0, y0 = 580 * s, 280 * s; d.polygon([(x0 + 6 * s, y0 + 8 * s), (x0 + 174 * s, y0 + 8 * s), (x0 + 90 * s, y0 + 170 * s)], fill=rd); d.text((x0 + 38 * s, y0 + 20 * s), 'DANGER', fill=wh, font=f(24)); d.text((x0 + 42 * s, y0 + 52 * s), 'EJECTION', fill=wh, font=f(18)); d.text((x0 + 65 * s, y0 + 78 * s), 'SEAT', fill=wh, font=f(18))
    for i in range(6): x, y = (800 + i * 38) * s, 330 * s; d.polygon([(x, y - 18 * s), (x + 14 * s, y + 14 * s), (x, y + 5 * s), (x - 14 * s, y + 14 * s)], fill=am)
    for i in range(8): d.rectangle([(782 + i * 30) * s, 388 * s, (800 + i * 30) * s, 412 * s], fill=rd)
    for i, q in enumerate(('GRD REFUEL  PRESS 55 PSI', 'HYD SYS 2  CAUTION', 'OXY  DO NOT OPEN IN FLIGHT')): d.text((784 * s, (442 + i * 19) * s), q, fill=lt, font=f(15))
    a = np.asarray(im.resize((1024, 512), Image.LANCZOS), np.float32) / 255; return a
def decal(M, name, key, P):
    """P[rows top to bottom][columns left to right] as the text is read."""
    P = np.asarray(P, float); R, C = P.shape[:2]; x0, y0, x1, y1 = RECT[key]; u = lerp(x0 / 1024, x1 / 1024, np.linspace(0, 1, C)); v = 1 - lerp(y0 / 512, y1 / 512, np.linspace(0, 1, R)); V = P.reshape(-1, 3); F, U = [], []
    for r in range(R - 1):
        for c in range(C - 1): q = [(r + 1, c), (r + 1, c + 1), (r, c + 1), (r, c)]; F.append([a * C + b for a, b in q]); U.append([(float(u[b]), float(v[a])) for a, b in q])
    M.add('dc_' + name, (V, F, U), mat='decal')
def decals(M):
    asp = lambda k: (RECT[k][2] - RECT[k][0]) / (RECT[k][3] - RECT[k][1])
    def top(n, k, x, s, h, rot=0, C=9, R=5):
        w = h * asp(k); a, b = np.meshgrid(np.linspace(-w / 2, w / 2, C), np.linspace(-h / 2, h / 2, R)); c, sn = math.cos(rot), math.sin(rot); X = x + a * c - b * sn; S = s + a * sn + b * c; ax = np.abs(X); decal(M, n, k, np.stack([X, Y(S), upper(ax, S) + .005], -1))
    top('wr', 'name', 4.05, 12.55, .46, 0); top('wl', 'crest', -4.0, 12.35, .95, 0, 7, 7); [top(f'ns{f}{i}', 'nostep', f * x, 14.42, .085, 0, 3, 2) for f in (1, -1) for i, x in enumerate((3.4, 5.2))]; top('hy', 'tiny', 1.34, 12.5, .12, 0, 3, 2); top('gr', 'tiny', -.76, 11.75, .12, 0, 3, 2)
    for f in (1, -1):
        def fin(n, k, h, s, H):
            w = H * asp(k); C, R = 5, 3; a, b = np.meshgrid(np.linspace(-w / 2, w / 2, C), np.linspace(H / 2, -H / 2, R)); hh = h + b; y = Y(s) + a * f; st = Y0 - y; t = (st - f_le(hh)) / (f_te(hh) - f_le(hh)); th = foil(t) * .021 * (f_te(hh) - f_le(hh)) + .004; P = FO + FD * hh[..., None] + FN * th[..., None]; P[..., 1] = y; decal(M, f'{n}{f}', k, P * [f, 1, 1])
        def side(n, k, s, t, H):
            w = H * asp(k); C, R = 7, 3; a, b = np.meshgrid(np.linspace(-w / 2, w / 2, C), np.linspace(-H / 2, H / 2, R)); S = s - a * f; c = edge(S); k_ = c * np.interp(S, [0, 2, 6, 9], [.50, .56, .66, .8]); A = np.stack([c, Y(S), zp(S)], -1); B = np.stack([k_, Y(S), zb(S) + .015 * c], -1); L = np.linalg.norm(B - A, axis=-1); d = (B - A) / L[..., None]; nn = np.stack([-d[..., 2], 0 * L, d[..., 0]], -1); decal(M, f'{n}{f}', k, (A + d * (t * L + b)[..., None] + nn * .005) * [f, 1, 1])
        fin('sb', 'name', 1.62, 15.60, .25); fin('sn', 'serial', .52, 15.05, .15); fin('cr', 'crest', 1.06, 15.05, .52); side('mx', 'modex', 3.92, .48, .36); side('cs', 'call', 4.55, .16, .075); side('rs', 'rescue', 5.05, .42, .11); side('dg', 'danger', 6.5, .45, .16); side('ej', 'eject', 4.72, .42, .15); side('ty', 'tally', 5.55, .16, .075)
