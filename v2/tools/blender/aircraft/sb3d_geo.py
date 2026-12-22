"""SB-3D, the player's aircraft: an original twin-engine stealth fighter, 19 m long, 13.1 m span. Geometry only."""
from kit import *

Y0 = 10.4                                              # stations run from the nose (s = 0) aft; the origin is the centre of mass
def Y(s): return Y0 - np.asarray(s, float)
XR = 2.25                                              # where the wing panel leaves the body
edge = lin([0, .15, .5, 1, 2, 3.5, 5, 5.9, 6.3, 7, 8, 9, 12.46, 14.15], [0, .055, .165, .30, .51, .73, .87, .94, 1.02, 1.30, 1.76, XR, 5.85, 6.75])
def s_le(x): return np.interp(x, [0, .94, 1.02, 1.30, 1.76, XR, 5.85, 6.75], [5.6, 5.9, 6.3, 7, 8, 9, 12.46, 14.15])
def s_te(x): return 15.4 - (np.asarray(x, float) - XR) * .235
def zw(x): return .12 - np.maximum(np.asarray(x, float) - XR, 0) * .028
zp = pchip([0, 1, 3, 6, 9, 14, 17.15], [-.10, -.07, 0, .09, .12, .12, .09])
zt = pchip([0, .5, 1, 2, 3, 3.6, 4.5, 5.5, 6.5, 7.4, 8.5, 10, 12, 14, 16, 17.15], [-.10, .02, .10, .25, .37, .44, .55, .70, .83, .92, .95, .90, .76, .56, .36, .26])
zb = pchip([0, .5, 1, 2, 3.5, 5, 7, 9.6], [-.10, -.25, -.37, -.55, -.71, -.81, -.88, -.90])
wd = pchip([0, 1, 2, 3.5, 5, 5.9, 7, 8, 11, 14, 17.15], [.001, .30, .51, .73, .87, .94, .98, 1.0, .90, .66, .40])
pd = pchip([0, 2, 5, 6.5, 9, 17.15], [.72, .85, 1.05, 1.35, 1.6, 1.6])
XN, ZE, RN = .98, .08, .60                              # engine axis and nozzle ring
ntop = pchip([7.2, 9, 11, 13, 15, 17.15], [.05, .26, .46, .60, .68, ZE + RN]); wn = pchip([7, 9, 12, 15, 17.15], [.55, .74, .82, .72, RN]); pn = pchip([7, 10, 13, 15.5, 17.15], [1.5, 1.3, 1.0, .68, .5])
def foil(t): t = np.clip(t, 0, 1); f = np.clip(t / .4, 0, 1); a = (f * (2 - f)) ** .85; g = np.clip((t - .4) / .6, 0, 1); return np.where(t < .4, a, 1 - .955 * g ** 1.55)
def half_t(x, s):
    x = np.asarray(x, float); a, b = s_le(x), s_te(x); t = (s - a) / (b - a); T = np.where(x > XR, .0205 * (b - a), .131); f = foil(t); keep = foil(np.minimum(t, .4)) * lerp(1, .8, sstep(15, 17.1, s)); k = sstep(2.12, 1.86, x); return T * lerp(f, keep, k)
def upper(x, s):
    x = np.asarray(x, float); s = np.asarray(s, float); e = edge(np.minimum(s, 14.1)); z0 = np.where(x > XR, zw(x), zp(s)); plate = z0 + half_t(x, s) * sstep(5.5, 6.6, s)
    D = zp(s) + (zt(s) - zp(s)) * np.clip(1 - (x / wd(s)) ** 2, 0, 1) ** pd(s); q = np.clip(1 - ((x - XN) / wn(s)) ** 2, 0, 1); N = zp(s) - .05 + (ntop(s) - zp(s) + .05) * q ** pn(s) * sstep(7., 9., s) ** .7
    k = .42 * clamp((e - x) / .7) * sstep(5.6, 7, s) * lerp(1, .22, sstep(14, 17.1, s)); return smax(smax(plate, np.where(x < wd(s), D, -9), k), np.where(q > 0, N, -9), k)
def lower(x, s): return np.where(np.asarray(x) > XR, zw(x), zp(s)) - half_t(x, s) * sstep(5.5, 6.6, s)
sill = pchip([3.3, 3.42, 3.7, 4.2, 4.8, 5.6, 6.3, 7, 7.45, 7.6], [.0, .10, .25, .375, .445, .46, .42, .28, .09, .0])
czt = pchip([3.3, 3.42, 3.8, 4.3, 4.9, 5.5, 6.1, 6.8, 7.45, 7.6], [.405, .485, .745, 1.01, 1.185, 1.235, 1.19, 1.055, .945, .925])

def P3(x, s, z): x, s, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(s, float), np.asarray(z, float)); return np.stack([x, Y(s), z], -1)

KNOTS = [.15, .5, 1, 2, 3.5, 5, 5.9, 6.3, 7, 8, 9]          # both skins use the corner points of the edge line, so no light shows between them
def skin_top():
    S = np.unique(np.r_[KNOTS, 0, .05, .12, .22, np.arange(.35, 3.3, .24), 3.3, 3.42, np.arange(3.55, 7.45, .16), 7.45, 7.6, np.arange(7.75, 15.2, .21), 15.25, 15.44, np.arange(15.6, 17.1, .18), 17.15].round(3)); xe = np.where(S < 9, edge(S), np.where(S < 15.3, XR, 1.80)); sl = np.maximum(sill(S), np.minimum(.10, .22 * xe) * ((S < 3.35) | (S > 7.55)) + 0)
    sl = np.maximum(sl, .02 * (S > .01)); a = np.linspace(0, 1, 6); b = np.r_[np.linspace(0, .84, 19), .9, .95, .98, 1][1:]; X = np.concatenate([sl[:, None] * a, sl[:, None] + (xe - sl)[:, None] * b], 1); Z = upper(X, S[:, None]); Z[:, -1] = np.where(S < 9.01, zp(S), Z[:, -1])
    V, F, U = grid(P3(X, S[:, None], Z)); c = np.array([V[f].mean(0) for f in F]); s = Y0 - c[:, 1]; hole = (s > 3.42) & (s < 7.45) & (c[:, 0] < sill(s) - .001 + 0 * s) & (c[:, 2] > 0)
    U = [[(u + (30. if s[i] > 7.6 else 0.), v) for u, v in q] for i, q in enumerate(U)]                 # two charts: one 19 m strip would set the scale of everything
    keep = [i for i in range(len(F)) if not hole[i]]; return V, [F[i] for i in keep], [U[i] for i in keep]
def skin_bottom_plate():
    """Underside of the strakes and wing roots; the intake trunks grow out of it."""
    S = np.unique(np.r_[KNOTS[6:], 5.7, 6.1, np.arange(6.5, 15.3, .3), 15.25, 15.44, 16, 16.6, 17.15].round(3)); xe = np.where(S < 9, edge(S), np.where(S < 15.3, XR, 1.80)); t = np.linspace(0, 1, 9); x0 = np.where(S < 8.8, .7, 1.45); X = x0[:, None] + (xe - x0)[:, None] * t; Z = lower(X, S[:, None]); Z[:, -1] = np.where(S < 9.01, zp(S), Z[:, -1]); return grid(P3(X, S[:, None], Z), flip=True)
def bend(p, r, n):
    """Open polyline of three points with a soft corner."""
    a, c, b = map(np.array, p); u, v = a - c, b - c; lu, lv = np.linalg.norm(u), np.linalg.norm(v); d = min(r, lu * .8, lv * .8); q0, q1 = c + u / lu * d, c + v / lv * d; t = np.linspace(0, 1, n[1])[:, None]; m = (1 - t) ** 2 * q0 + 2 * t * (1 - t) * c + t * t * q1
    return np.vstack([a + (q0 - a) * np.linspace(0, 1, n[0], endpoint=False)[:, None], m, q1 + (b - q1) * np.linspace(0, 1, n[2] + 1)[1:, None]])
def fore_low():
    S = np.unique(np.r_[KNOTS, .004, .05, .12, .22, np.arange(.35, 9.6, .3), 9.7].round(3)); P = []
    for s in S:
        c = float(np.where(s < 5.9, edge(s), np.interp(s, [5.9, 7, 9.7], [.94, .93, .84]))); z0 = float(zp(s)) - (.0 if s < 5.9 else min(.05, (s - 5.9) * .1)); b = float(zb(s)); k = c * np.interp(s, [0, 2, 6, 9], [.50, .56, .66, .8]); q = bend([(c, z0), (k, b + .015 * c), (0, b)], .34 * c + .01, (6, 6, 3)); P.append(P3(q[:, 0], s, q[:, 1]))
    return grid(np.array(P), flip=True)

# ---- intake trunk, duct and engine bay: one closed loop per station, four sides of n points each
NS = (5, 13, 12, 7)
def loop(cor, rad):
    cor = np.array(cor, float); out = []; mids, arcs = [], []
    for i in range(4):
        p, a, b = cor[i], cor[i - 1], cor[(i + 1) % 4]; u, v = a - p, b - p; lu, lv = np.linalg.norm(u) + 1e-9, np.linalg.norm(v) + 1e-9; d = min(rad[i], lu * .45, lv * .45); q0, q1 = p + u / lu * d, p + v / lv * d; t = np.linspace(0, 1, 9)[:, None]; arcs.append((1 - t) ** 2 * q0 + 2 * t * (1 - t) * p + t * t * q1)
    for i in range(4): out.append(resample(np.vstack([arcs[i][4:], arcs[(i + 1) % 4][:5]]), NS[i] + 1)[:-1])
    return np.vstack(out)
def arc_loop(cx, cz, r, ang): return np.vstack([np.stack([cx + r * np.cos(t), cz + r * np.sin(t)], 1) for t in [np.linspace(math.radians(ang[i]), math.radians(ang[i + 1]), NS[i] + 1)[:-1] for i in range(4)]])
_cx = dict(A=(lin([8.4, 9.5], [.97, 0]), lin([7, 9.5], [.075, .0])), B=(lin([8.5, 9.5, 11, 14, 15.4], [1.88, 1.99, 2.04, 2.02, 1.84]), lin([8.5, 11, 15], [.075, .05, .05])), C=(pchip([8.4, 9, 10.5, 13, 15], [1.67, 1.66, 1.70, 1.66, 1.50]), pchip([8.4, 9.4, 11, 13, 15], [-.80, -.84, -.88, -.86, -.64])), D=(lin([8.4, 9.5], [.98, 0]), pchip([8, 9.4, 11, 13, 15], [-.90, -.95, -.98, -.96, -.72])))
def trunk(s):
    c = [(float(_cx[k][0](s)), float(_cx[k][1](s))) for k in 'ABCD']; L = loop(c, (.05, .04, float(np.interp(s, [8.5, 11, 14], [.16, .34, .45])), float(np.interp(s, [8.5, 9.3], [.12, .001])))); w = float(sstep(13.6, 17.15, s)); return lerp(L, arc_loop(XN, ZE, RN, (183, -3, -52, -128, -177)), w)
LIP = np.concatenate([np.linspace(a, b, n, endpoint=False) for a, b, n in zip((7.0, 8.5, 9.05, 7.95), (8.5, 9.05, 7.95, 7.0), NS)])
def nacelle():
    A = np.r_[np.arange(9.7, 17.1, .28), 17.15][::-1]; rows = [P3(*trunk(s).T[[0]], s, trunk(s)[:, 1]) for s in A]
    def at(sj, inset=0.): 
        L = np.array([trunk(max(s, 7.0))[j] for j, s in enumerate(sj)])
        if inset: t = np.roll(L, -1, 0) - np.roll(L, 1, 0); t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9; L = L + np.stack([t[:, 1], -t[:, 0]], 1) * -inset * -1
        return L
    for w in (.75, .5, .25, .08): sj = lerp(LIP, 9.7, w); L = at(sj); rows.append(P3(L[:, 0], sj, L[:, 1]))
    c0 = at(LIP); cen = c0.mean(0)
    def inn(L, d): v = cen - L; return L + v / np.linalg.norm(v, axis=1, keepdims=True) * d
    rows.append(P3(c0[:, 0], LIP + .012, c0[:, 1])); L = inn(c0, .012); rows.append(P3(L[:, 0], LIP - .004, L[:, 1])); L = inn(c0, .03); rows.append(P3(L[:, 0], LIP + .02, L[:, 1])); n0 = len(rows)
    fan = arc_loop(1.0, -.27, .43, (140, 35, -38, -142, -220))
    for w in (.06, .15, .28, .42, .56, .7, .84, 1.): L = lerp(inn(c0, .05), fan, sstep(0, 1, w)); sj = lerp(LIP + .02, 10.5, w); rows.append(P3(L[:, 0], sj, L[:, 1] + .05 * math.sin(w * math.pi)))
    V, F, U = grid(np.array(rows), close=True, flip=False); C = len(LIP); ro = np.array([min(f) // C for f in F]); vx = np.asarray(V)
    keep = []
    for i, f in enumerate(F):
        c = vx[f].mean(0); s = Y0 - c[1]; top = all((v % C) <= NS[0] for v in f) and ro[i] < n0 - 3
        if top and s > 7.3: continue                      # hidden inside the wing root
        if np.abs(vx[f][:, 0]).max() < .02: continue      # on the mirror plane
        keep.append(i)
    duct = [i for i in keep if ro[i] >= n0 - 1]; out = [i for i in keep if ro[i] < n0 - 1]; g = lambda K: (V, [F[i] for i in K], [U[i] for i in K]); return compact(g(out)), compact(g(duct))
def compact(m):
    V, F, U = m; use = np.unique([v for f in F for v in f]); r = -np.ones(len(V), int); r[use] = np.arange(len(use)); return np.asarray(V)[use], [[int(r[v]) for v in f] for f in F], U
def fan_face(cx=1.0, cz=-.27, s=10.5, r=.43, n=22, dirn=1):
    ms = [move(revolve([(0, .20), (.05, .17), (.10, .08), (.13, 0)], 14, 'y'), (cx, Y(s), cz)), move(revolve([(r, -.10), (.10, -.12)], 22, 'y'), (cx, Y(s), cz))]
    for i in range(n): a = i / n * 2 * math.pi; ca, sa = math.cos(a), math.sin(a); q = [];
    for i in range(n):
        a = i / n * 2 * math.pi; P = []
        for k, rr in enumerate((.11, .26, r)): tw = lerp(.35, 1.0, k / 2); w = lerp(.05, .075, k / 2); t = np.array([-math.sin(a), 0, math.cos(a)]); rad = np.array([math.cos(a), 0, math.sin(a)]); o = rad * rr; P.append([o - t * w * math.sin(tw) + np.array([0, w * math.cos(tw), 0]), o + t * w * math.sin(tw) - np.array([0, w * math.cos(tw), 0])])
        ms.append(move(grid(np.array(P)), (cx, Y(s) - .05, cz)))
    return merge(*ms)

# ---- lifting surfaces
def surf_grid(L, T, H, N, a, b, n, nose=None, caps=(True, True)):
    """Closed section loops along a span. L/T: leading and trailing edge points, H half thickness, N thickness direction,
    a..b the part of the chord covered; nose rounds the front of a control surface."""
    L, T, H, N = [np.asarray(q, float) for q in (L, T, H, N)]; R = len(L); a = np.broadcast_to(a, (R,)); b = np.broadcast_to(b, (R,)); t = np.linspace(0, 1, n); t = 1 - (1 - t) ** 1.0 if nose else t ** 1.5 * .5 + t * .5; rows = []
    for i in range(R):
        x = a[i] + (b[i] - a[i]) * t; f = foil(x) * H[i]; c = L[i] + (T[i] - L[i]) * x[:, None]; up = c + N[i] * f[:, None]; dn = c - N[i] * f[:, None]; loop = [up, dn[::-1]]
        if nose: h = f[0]; an = np.linspace(-math.pi / 2, math.pi / 2, 7)[1:-1]; ch = (T[i] - L[i]) / np.linalg.norm(T[i] - L[i]); loop.append(c[0] + N[i] * (np.sin(an) * h)[:, None] - ch * (np.cos(an) * h)[:, None])
        rows.append(np.vstack(loop))
    return grid(np.array(rows), close=True, cap=caps, flip=True)
def wing_pts(x): x = np.asarray(x, float); return P3(x, s_le(x), zw(x)), P3(x, s_te(x), zw(x)), .0205 * (s_te(x) - s_le(x)), np.tile([0, 0, 1.], (len(x), 1))
HX = (2.30, 5.95)                  # hinge line of flap and aileron
def hinge(x): return np.interp(x, [HX[0], 6.0], [14.02, 13.97]) 
def chord_t(x, s): return (s - s_le(x)) / (s_te(x) - s_le(x))
def wing():
    out = []; xs = np.array([XR, 2.3, 2.7, 3.2, 3.8, 4.5, 5.2, 5.85, 5.95]); L, T, H, N = wing_pts(xs); hs = np.where(xs < 2.29, s_te(xs), hinge(xs)); m = surf_grid(L, T, H, N, 0, np.r_[1, chord_t(xs, hs)[1:]], 15, caps=(False, True)); out.append(('wing', m, 'wing'))
    xt = np.array([5.95, 6.2, 6.45, 6.62, 6.71, 6.75]); L, T, H, N = wing_pts(xt); H = np.maximum(H, .024) * [1, 1, 1, .9, .7, .15]; T[-2:, 1] -= [.05, .16]; L[-1, 1] -= .1; out.append(('wingtip', surf_grid(L, T, H, N, 0, 1, 15), 'wing')); return out
def control(x0, x1, gap=.012):
    xs = np.linspace(x0 + gap, x1 - gap, 5); L, T, H, N = wing_pts(xs); t = chord_t(xs, hinge(xs) + .055); return surf_grid(L, T, H, N, t, 1, 7, nose=True)
CANT = math.radians(33); FD = np.array([math.sin(CANT), 0, math.cos(CANT)]); FN = np.array([math.cos(CANT), 0, -math.sin(CANT)]); FO = np.array([1.46, 0, .16])
f_le = lin([0, .28, 2.35, 2.62], [12.9, 13.34, 15.72, 16.45]); f_te = lin([0, 2.35, 2.62], [16.5, 17.56, 17.62]); f_h = lin([0, 2.62], [15.45, 16.99])
def fin_pts(h): h = np.asarray(h, float); b = FO + FD * h[:, None]; L = b.copy(); L[:, 1] = Y(f_le(h)); T = b.copy(); T[:, 1] = Y(f_te(h)); return L, T, .021 * (f_te(h) - f_le(h)), np.tile(FN, (len(h), 1))
def fin():
    h = np.array([0, .28, .8, 1.5, 2.1]); L, T, H, N = fin_pts(h); t = (f_h(h) - f_le(h)) / (f_te(h) - f_le(h)); t[0] = 1; a = surf_grid(L[1:], T[1:], H[1:], N[1:], 0, t[1:], 13); r = surf_grid(L[:2], T[:2], H[:2], N[:2], 0, 1, 13, caps=(False, True))
    k = np.array([2.1, 2.35, 2.5, 2.59, 2.62]); L, T, H, N = fin_pts(k); H = np.maximum(H, .026) * [1, 1, .95, .7, .15]; c = surf_grid(L, T, H, N, 0, 1, 13); return merge(a, r, c)
def rudder(): h = np.linspace(.292, 2.088, 5); L, T, H, N = fin_pts(h); t = (f_h(h) + .05 - f_le(h)) / (f_te(h) - f_le(h)); return surf_grid(L, T, H, N, t, 1, 7, nose=True)
def stab():
    x = np.array([1.93, 2.0, 2.6, 3.3, 3.95, 4.25, 4.36]); le = np.interp(x, [1.93, 2.0, 4.25, 4.36], [16.02, 15.85, 17.98, 18.25]); te = np.interp(x, [1.93, 2.0, 4.25, 4.36], [18.78, 19.0, 18.72, 18.6]); z = .10 - (x - 1.93) * .02; L, T = P3(x, le, z), P3(x, te, z); return surf_grid(L, T, .022 * (te - le) * np.r_[.8, 1, 1, 1, 1, .9, .2], np.tile([0, 0, 1.], (len(x), 1)), 0, 1, 15)
def boom():
    P = []
    for s in (14.3, 14.8, 15.4, 16.2, 17.0, 17.7, 18.2, 18.52, 18.58):
        t = (s - 14.3) / 4.28; x0, x1 = np.interp(s, [14.3, 17, 18.5], [1.50, 1.60, 1.70]), np.interp(s, [14.3, 15, 18.58], [1.80, 1.885, 1.885]); h = np.interp(s, [14.3, 15.4, 17.2, 18.52, 18.58], [.10, .15, .15, .05, .02]); q = rounded([(x0, .1 - h), (x1, .1 - h * .8), (x1, .1 + h * .8), (x0, .1 + h)], .05, 20); P.append(P3(q[:, 0], s, q[:, 1]))
    return grid(np.array(P), close=True, cap=(False, True), flip=False)
def beaver():
    P = []; S = [15.2, 16, 16.8, 17.3, 17.75]; W = [.42, .40, .36, .36, .30]
    x = np.linspace(0, 1, 7)
    for s, w in zip(S, W): h = np.interp(s, [15.2, 17.3, 17.75], [.16, .11, .035]); tip = (np.abs((x * 2) % 1 - .5) * 2) * (.24 if s > 17.7 else 0) ; up = P3(x * w, s + tip, .09 + h * (1 - .3 * x ** 4)); dn = P3(x * w, s + tip, .09 - h * (1 - .3 * x ** 4)); P.append(np.vstack([up, dn[::-1]]))
    return grid(np.array(P), close=False, flip=True)
def nozzle(n=15):
    """Gimballed ring, sawtooth outer petals, inner petals: built on the origin, looking aft along -Y."""
    ms = []; ms.append(revolve([(.60, .10), (.612, .02), (.605, -.05), (.57, -.06), (.55, .02)], 45, 'y'))
    for i in range(n):
        a0 = (i + .5) / n * 2 * math.pi; w = math.pi / n * .93; P = []
        for (y, r, k) in ((-.02, .588, 1), (-.30, .575, 1), (-.62, .535, 1), (-.90, .487, .97)):
            P.append([[(r + .010 * (1 - abs(u))) * math.cos(a0 + u * w * k), y, (r + .010 * (1 - abs(u))) * math.sin(a0 + u * w * k)] for u in (-1, -.5, 0, .5, 1)])
        P.append([[(.468 + .008 * (1 - abs(u))) * math.cos(a0 + u * w * .9), -1.10 + .19 * abs(u), (.468 + .008 * (1 - abs(u))) * math.sin(a0 + u * w * .9)] for u in (-1, -.5, 0, .5, 1)]); P = np.array(P); rr = np.linalg.norm(P[..., [0, 2]], axis=-1, keepdims=True); In = P.copy(); In[..., [0, 2]] *= (rr - .014) / rr
        ms.append(shell(P, In))
    ms.append(revolve([(.568, .02), (.548, -.30), (.500, -.62), (.468, -.92), (.462, -.92), (.494, -.62), (.542, -.30), (.562, .02)], 30, 'y', close_prof=True))     # liner: no light may show between the petals
    for i in range(n):
        a0 = i / n * 2 * math.pi; w = math.pi / n * 1.03; P = []
        for (y, r) in ((.02, .535), (-.18, .44), (-.36, .375), (-.62, .405), (-.98, .452)): P.append([[r * math.cos(a0 + u * w), y, r * math.sin(a0 + u * w)] for u in (-1, 0, 1)])
        ms.append(grid(np.array(P), flip=False))
    return merge(*ms)
def shell(A, B):
    """Two matching sheets closed around the rim."""
    a = grid(A, flip=True); b = grid(B); ring = lambda P: np.vstack([P[0], P[1:, -1], P[-1, -2::-1], P[-2:0:-1, 0]]); e = grid(np.stack([ring(A), ring(B)]), close=True, flip=False); return merge(a, b, e)
def tailpipe():
    ms = [revolve([(.55, .02), (.54, .6), (.50, 1.5)], 30, 'y', flip=True), revolve([(.50, 1.45), (.20, 1.40), (.13, 1.2), (.0, .95)], 24, 'y', flip=True)]
    ms.append(move(revolve([(.30, .02), (.335, 0), (.30, -.02), (.29, 0)], 24, 'y', close_prof=True), (0, 1.15, 0)))
    for i in range(10): a = i / 10 * 2 * math.pi; ms.append(move(box((.33, 0, 0), (.36, .05, .02)), (0, 1.17, 0), rotm(0, a, 0)))
    return merge(*ms)

# ---- canopy and cockpit
def canopy_pts(S, n, grow=0.):
    P = []
    for s in S:
        w = float(sill(s)) + grow; z0 = float(upper(float(sill(s)), s)) - .004; h = float(czt(s)) + grow - z0; t = np.linspace(0, math.pi / 2, n); e = np.interp(s, [3.3, 4.2, 6, 7.6], [1.0, .86, .86, 1.0]); P.append(P3(w * np.cos(t) ** e, s, z0 + h * np.sin(t) ** e))
    return np.array(P)
def canopy(): S = np.r_[3.3, 3.36, 3.42, 3.5, 3.6, 3.75, np.arange(3.95, 7.2, .2), 7.3, 7.45, 7.55, 7.6]; return grid(canopy_pts(S, 13), flip=False)
def frame_strip(s0, w, d=.012, n=15):
    """An arch that follows the inside of the glass."""
    A, B = canopy_pts([s0 - w / 2, s0 + w / 2], n, -.004), canopy_pts([s0 - w / 2, s0 + w / 2], n, -.004 - d); L = np.stack([A[0], A[1], B[1], B[0]]); return grid(L.transpose(1, 0, 2), close=True, flip=True)
def sill_frame():
    S = np.r_[3.3, 3.36, 3.42, 3.5, 3.6, 3.75, np.arange(3.95, 7.2, .2), 7.3, 7.45, 7.55, 7.6]; w = sill(S); z = upper(w, S); r = []
    for dx, dz in ((.030, -.012), (.026, .016), (.004, .034), (-.016, .022), (-.022, -.02), (-.03, -.12), (-.05, -.62)): x = np.maximum(w + dx * np.minimum(1, w / .1), 0); r.append(P3(x, S, np.maximum(z, upper(x, S) * (dx > 0) + z * (dx <= 0)) + dz))
    return grid(np.array(r).transpose(1, 0, 2), flip=False)
