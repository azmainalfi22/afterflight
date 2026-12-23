"""The fleet's design family: dark hulls, hard edges, deep red light, no windows. Shared paint for every enemy."""
from kit import *
from paint import Painter, mix, solid, pack_tex
RED = np.array([1., .045, .012])
STYLE = dict(base='2b2d32', plate='3a3d43', edge='6d7076', bare='85888c', grime='141212', rough=.46, metal=.55)
def plates(q, f, seed=0.):
    """Hard-edged armour plates: every cell of a skewed 3D lattice gets its own shade. Returns (value, distance to the gap)."""
    k = q * f + seed; k = np.stack([k[..., 0] + .35 * np.floor(k[..., 1]), k[..., 1], k[..., 2] + .5 * np.floor(k[..., 1] * .5)], -1); i = np.floor(k); w = k - i; h = np.sin(i @ np.array([12.9898, 78.233, 37.719])) * 43758.5453; return (h - np.floor(h)).astype(np.float32), w
def paint_enemy(M, K=None, st=None, extra=None, scale=1., glow=26.):
    """scale: size of the smallest detail relative to a fighter (a ship uses 5 or more). Tags understood on parts:
    glow (red light), eye (sensor), hot (exhaust), dark, bare."""
    s = dict(STYLE, **(st or {})); P, N, A = M.P, M.N, M.ao; q = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1).astype(np.float32) / scale; z0 = np.zeros(M.mask.shape, np.float32); m = M.pmask; log('paint')
    big, mid, fine = fbm(q, .9, 3) - .5, fbm(q, 5., 4) - .5, vnoise(q, 110.) - .5; stre = fbm(q * np.array([9, .5, 9], np.float32), 1., 3)
    line = K.get('line', .002 * scale) if K else z0; tone = (K.get('tone', fn=lambda sh: sh.panels(M.rng), bg=.5) - .5) if K else z0; riv = K.get('rivet') if K else z0; acc = K.get('accent') if K else z0; pl = K.get('plate', .004) if K else z0; dirt = K.streaks('line', .8 * scale) if K else z0
    base = np.empty(M.mask.shape + (3,), np.float32); base[:] = hexc(s['base']); base = mix(base, hexc(s['plate']), clamp(pl + (tone > .22))); base *= (1 + tone * .30 + big * .25 + mid * .16 + fine * .05)[..., None]; grime = clamp((1 - A) * 1.2) * .6 + dirt * .5 + clamp(stre - .6) * .8; base = mix(base, hexc(s['grime']), grime * .7)
    rough = s['rough'] + tone * .16 + mid * .18 + (stre - .5) * .14 + grime * .2; metal = np.full(M.mask.shape, s['metal'], np.float32) * (1 - clamp(grime) * .5); base = mix(base, hexc('08080a'), line * .85); base = mix(base, hexc(s.get('accentc', '7a1410')), acc * clamp(.95 + mid * 2) * .9)
    e = M.edges(.011 * scale, 28); wear = clamp((e - .2) * 1.6) * clamp((fbm(q, 16., 3) - .38) * 5); base = mix(base, hexc(s['bare']), wear * .7); metal = np.maximum(metal, wear * .85); rough = lerp(rough, .33, wear * .7); base = mix(base, hexc(s['edge']), riv * .25)
    T = dict(base=base, rough=rough, metal=metal, height=(-line * .0035 - riv * .0008 + pl * .002 + tone * .0012) * scale + fine * .00015 * scale, emit=np.zeros(M.mask.shape + (3,), np.float32), mid=mid, fine=fine, big=big, q=q, line=line, stre=stre)
    solid(T, m('dark'), '0d0e10', .6, .3); solid(T, m('bare'), '6b6e72', .36, .9); g = m('glow'); solid(T, g, '2a0503', .4, 0, 0); T['emit'] = np.where(g[..., None], RED * glow * (.75 + mid[..., None] * .6), T['emit']); ey = m('eye'); solid(T, ey, '1a0202', .12, .2, 0); T['emit'] = np.where(ey[..., None], RED * glow * 1.8, T['emit'])
    h = m('hot'); solid(T, h, '1d1512', .7, .5); T['emit'] = np.where(h[..., None], np.array([1., .22, .05]) * 7, T['emit'])
    if K: T['emit'] += K.get('light', .002 * scale)[..., None] * RED * glow * .8
    if extra: extra(M, K, T)
    return pack_tex(M, T, emit=60, aok=.45)
def run(name, build, paint, points, views, size=1024, ao=40, dist=2.5, mats=None, lod=None, **ex):
    """The usual order for one vehicle: python <file>.py [clay|all|paint|final] [norender]"""
    mode = sys.argv[1] if len(sys.argv) > 1 else 'all'; size = int(os.environ.get('TEX', size)); ao = int(os.environ.get('AO', ao)); V = [views[int(c)] for c in os.environ.get('V', '0123'[:len(views)])]
    if mode == 'clay': M = build(); M.finish(clay=True); d = extract(M.sk[0]); print('triangles', sum((2 if M.sk[1][p].mir else 1) + len(M.sk[1][p].inst or []) for p in d['pid'])); clay([M.sk] + list(M.other.values()), V, f'{WORK}/{name}_clay.png', res=(760, 440), spp=10); sys.exit()
    if mode in ('all', 'geo'): M = build(); M.finish(size=size, ao=ao, dist=dist, margin=ex.get('margin', .003))
    else: M = Model.load(name)
    M.uvmats = ex.get('uvmats', ()); T = paint(M); log('painted'); M.export(T, mats, points=points(), quality=ex.get('quality'))
    if lod: M.lod(T, points=points(), **lod)
    mt = tex_material(T, name)
    if mode == 'final': M.save_final(mt); sys.exit()
    if 'norender' in sys.argv: sys.exit()
    M.sk[0].data.materials.clear(); M.sk[0].data.materials.append(mt); clay([M.sk] + list(M.other.values()), V, f'{WORK}/{name}_tex.png', res=(860, 500), spp=20)
def auto_panels(sh, rng, cell=1.2, w=.012, rivets=True, skew=.25):
    """Believable plating without drafting it by hand: split the board again and again, cut some corners, add hatches."""
    W, H = sh.W / sh.ppm, sh.H / sh.ppm; st = [(sh.x0, sh.y0, sh.x0 + W, sh.y0 + H, 0)]
    while st:
        x0, y0, x1, y1, d = st.pop(); a, b = x1 - x0, y1 - y0
        if max(a, b) > cell * (1 + rng.random() * 1.1) and d < 12:
            t = rng.choice([.34, .5, .5, .62]) + rng.uniform(-.05, .05)
            if a > b: x = lerp(x0, x1, t); sh.line([(x, y0), (x, y1)], w); st += [(x0, y0, x, y1, d + 1), (x, y0, x1, y1, d + 1)]
            else: y = lerp(y0, y1, t); sh.line([(x0, y), (x1, y)], w); st += [(x0, y0, x1, y, d + 1), (x0, y, x1, y1, d + 1)]
            continue
        c = min(a, b); r = rng.random(); m = c * .14
        if r < .22: k = c * .22; sh.line([(x0 + m, y0 + m + k), (x0 + m + k, y0 + m), (x1 - m, y0 + m), (x1 - m, y1 - m - k), (x1 - m - k, y1 - m), (x0 + m, y1 - m)], w * .8, close=True)
        elif r < .34: sh.line([(x0, y0), (x0 + a * .4, y0 + b), (x0 + a * .4, y1)], w)
        elif r < .46: sh.poly([(x0 + m, y0 + m), (x1 - m, y0 + m), (x1 - m, y1 - m), (x0 + m, y1 - m)], k='plate')
        elif r < .54:
            for i in range(5): yy = y0 + b * (.25 + i * .11); sh.line([(x0 + a * .25, yy), (x0 + a * .75, yy)], w * 1.4)
        if rivets and r > .3:
            o = w * 2.6; s_ = w * 7; sh.rivets((x0 + o, y0 + o), (x1 - o, y0 + o), s_, w * .45); sh.rivets((x0 + o, y0 + o), (x0 + o, y1 - o), s_, w * .45)
def auto_boards(M, cell=1.2, w=.012, rivets=True, seed=4, extra=None, lim=3600):
    """Three boards (plan, flank, front) over the whole vehicle, chosen per texel by where the surface faces."""
    P, N = M.P[M.mask], M.N; ax = np.abs(P[:, 0]).max() + .1; y0, y1, z0, z1 = P[:, 1].min() - .1, P[:, 1].max() + .1, P[:, 2].min() - .1, P[:, 2].max() + .1; K = Painter(M); r = np.random.default_rng(seed); s = -M.P[..., 1]; z = M.P[..., 2]; an = np.abs(N)
    pm = lambda a, b: min(M.ppm * 1.6, lim / max(a, b)); top, bot, side, fr = Sheet(0, ax, -y1, -y0, pm(ax, y1 - y0)), Sheet(0, ax, -y1, -y0, pm(ax, y1 - y0)), Sheet(-y1, -y0, z0, z1, pm(y1 - y0, z1 - z0)), Sheet(0, ax, z0, z1, pm(ax, z1 - z0)); side.flow = 1
    for sh in (top, bot, side, fr): auto_panels(sh, r, cell, w, rivets)
    if extra: extra(dict(top=top, bot=bot, side=side, front=fr))
    up = an[..., 2] >= np.maximum(an[..., 0], an[..., 1]) * .8; sd = ~up & (an[..., 0] >= an[..., 1]); K.board('top', top, up & (N[..., 2] > 0), K.x, s); K.board('bot', bot, up & (N[..., 2] <= 0), K.x, s); K.board('side', side, sd, s, z); K.board('front', fr, ~up & ~sd, K.x, z); return K
# ---- hard-edged building blocks
def hull(sec):
    """Loft through polygons [(y, [(x, z), ...])] with the same number of corners; flat facets, right half only when the first and last corner sit on x = 0."""
    P = np.array([[(x, y, z) for x, z in q] for y, q in sec], float); return grid(P)
def closed_hull(sec, cap=(True, True)): return grid(np.array([[(x, y, z) for x, z in q] for y, q in sec], float), close=True, cap=cap)
def blade(st, ridge=.38, t2=.0, ends=(True, True)):
    """Diamond-section surface. st: [(leading edge point, trailing edge point, thickness, direction of thickness)]."""
    rows = []
    for L, T, h, n in st: L, T, n = np.array(L, float), np.array(T, float), np.array(n, float); n = n / np.linalg.norm(n); c = L + (T - L) * ridge; d = L + (T - L) * (ridge + .30); rows.append([L, c + n * h / 2, d + n * h * .42, T, d - n * h * .42, c - n * h / 2])
    return grid(np.array(rows), close=True, cap=ends)
def half(m):
    """Keep the right side of a full mesh."""
    o = to_obj('h', (m[0], m[1], None)); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0), plane_no=(1, 0, 0), clear_inner=True); bm.to_mesh(o.data); bm.free(); r = from_obj(o); bpy.data.objects.remove(o); return r
def full(sec):
    """Close half sections [(y, right half points from top to bottom)] into a whole hull."""
    out = []
    for y, q in sec: q = list(q); out.append((y, q + [(-x, z) for x, z in q[::-1] if abs(x) > 1e-6]))
    return closed_hull(out)
def greeble(M, on, n, size, seed=1, region=lambda x, y: True, tag=None, mir=True, name='gb', node='body', zs=(1, -1), high=.45):
    """Small boxes sitting on the named parts: hatches, pipes and machinery that tell the eye how big a thing is."""
    from mathutils.bvhtree import BVHTree
    V, F, o = [], [], 0
    for p in M.parts:
        if p.name in on: me = p.ob.data; V += [v.co[:] for v in me.vertices]; F += [[i + o for i in f.vertices] for f in me.polygons]; o += len(me.vertices)
    b = BVHTree.FromPolygons(V, F); V = np.array(V); lo, hi = V.min(0), V.max(0); r = np.random.default_rng(seed); ms = []; tries = 0
    while len(ms) < n and tries < n * 12:
        tries += 1; x, y = r.uniform(max(lo[0], 0), hi[0]), r.uniform(lo[1], hi[1]); s = zs[int(r.integers(len(zs)))]
        if not region(x, y): continue
        h = b.ray_cast(Vector((x, y, (hi[2] + 5) if s > 0 else (lo[2] - 5))), Vector((0, 0, -s)))
        if h[0] is None or abs(h[1].z) < .5: continue
        nn = np.array(h[1]) * np.sign(h[1].z) * s; t = np.array([0, 1., 0]); t = t - nn * (t @ nn); t /= np.linalg.norm(t); u = np.cross(t, nn); k = size * r.uniform(.35, 1.) ** 1.6; w, l, d = k * r.uniform(.4, 1), k * r.uniform(.5, 2.4), k * r.uniform(.12, high); c = np.array(h[0]) + nn * d * .4; R = np.stack([u, t, nn], 1)
        ms.append(move(box((0, 0, 0), (w, l, d)), c, R))
        if r.random() < .3: ms.append(move(box((w * .15, l * .1, d * .7), (w * .4, l * .5, d * .6)), c, R))
        if r.random() < .22: ms.append(move(tube([(0, -l * 1.2, d * .2), (0, l * 1.2, d * .2)], d * .22, 5), c + u * w * .75, R))
    M.add(name, merge(*ms), mir=mir, tag=tag, node=node, smooth=20, dens=.8)
