"""Paint for stealth skins. Everything is worked out per texel from its real position on the aircraft, so lines run
unbroken from one part to the next and streaks follow the air."""
from kit import *
from scipy.signal import lfilter
class Painter:
    """Looks up drawing boards for every texel. boards: name -> (Sheet, mask, u, v)."""
    def __init__(s, M): s.M = M; s.P, s.N, s.mask = M.P, M.N, M.mask; s.x = np.abs(M.P[..., 0]); s.b = {}; s.cache = {}; s.zero = np.zeros(M.mask.shape, np.float32)
    def board(s, name, sheet, mask, u, v): m = mask & s.mask; s.b[name] = (sheet, m, u[m], v[m])
    def get(s, layer, blur=0, fn=None, bg=0.):
        """One layer gathered from all boards."""
        r = np.full(s.mask.shape, bg, np.float32)
        for k, (sh, m, u, v) in s.b.items():
            if layer not in sh.L and fn is None: continue
            a = fn(sh) if fn else sh.arr(layer, blur); r[m] = sh.at(a, u, v)
        return r
    def streaks(s, layer='line', length=.7, seed=0):
        """Dirt dragged aft from every gap (boards run nose to tail along v, or along u when they say so)."""
        def f(sh):
            a = sh.arr(layer); ax = getattr(sh, 'flow', 0); k = math.exp(-1 / (length * sh.ppm)); a = np.clip(a * 1.4 - .3, 0, 1) if layer == 'line' else a; r = lfilter([1 - k], [1, -k], a, axis=ax) * length * sh.ppm * .05; n = np.random.default_rng(seed).random(a.shape[1 - ax]).astype(np.float32); n = ndi.gaussian_filter1d(n, 1.2); n = (n - n.min()) / (np.ptp(n) + 1e-6); n = n ** 3 * 1.6; return np.clip(r * (n[None, :] if ax == 0 else n[:, None]), 0, 1).astype(np.float32)
        return s.get(layer, fn=f)
def mix(a, b, m): m = np.clip(m, 0, 1)[..., None]; return a * (1 - m) + np.asarray(b, np.float32) * m
def paint_stealth(M, K, st, extra=None):
    """st: colours in sRGB hex and strengths. Returns the texture set."""
    log('paint'); P, N, m = M.P, M.N, M.mask; shp = m.shape; A = M.ao; q = np.stack([K.x, P[..., 1], P[..., 2]], -1)
    line = K.get('line', .0022); tone = K.get('tone', fn=lambda sh: sh.panels(M.rng), bg=.5) - .5; riv = K.get('rivet'); ram = K.get('ram', .004); camo = K.get('camo', .03); walk = K.get('walk'); log('boards')
    big = fbm(q, .9, 4) - .5; mid = fbm(q, 5., 4) - .5; fine = vnoise(q, 130.) - .5; stre = fbm(q * np.array([9, .55, 9], np.float32), 1., 4); dirt = K.streaks('line', st.get('streak', .8)); log('noise')
    base = np.empty(shp + (3,), np.float32); base[:] = hexc(st['base']); base = mix(base, hexc(st['camo']), camo); base = mix(base, hexc(st['ram']), ram); lum = 1 + tone * st.get('panel', .13) + big * .22 + mid * .10 + fine * .035 + (stre - .5) * .16 * (1 - ram)
    rough = .47 + tone * .10 + mid * .14 + (stre - .5) * .12 + ram * .10; metal = np.full(shp, st.get('metal', .42), np.float32) * (1 - ram * .75)
    belly = clamp(-N[..., 2]) * .10; grime = clamp((1 - A) * 1.3) * .5 + dirt * .55 + clamp(stre - .62) * .9 * clamp(dirt * 3 + .25) + belly; base *= lum[..., None]; base = mix(base, hexc(st.get('grime', '23211f')), grime * st.get('dirt', .8)); rough += grime * .25; metal *= 1 - np.clip(grime, 0, 1) * .6
    base = mix(base, hexc('17181a'), line * .72); rough += line * .2; base *= (1 - riv * .22)[..., None]
    e = M.edges(.010, 32); wear = clamp((e - .25) * 1.6) * clamp((fbm(q, 22., 3) - .47) * 7); base = mix(base, hexc(st.get('metalc', '9da3a8')), wear * .6); metal = np.maximum(metal, wear * .8); rough = lerp(rough, .34, wear * .7)
    h = -line * .0024 - riv * .0007 + ram * .0006 + tone * .0005 + K.get('bump', .002) * .006 + fine * .00012 + (fbm(q, 2.6, 2) - .5) * .004
    T = dict(base=base, rough=rough, metal=metal, height=h, emit=np.zeros(shp + (3,), np.float32), line=line, grime=grime, q=q, wear=wear, stre=stre, mid=mid, fine=fine)
    if extra: extra(M, K, T)
    return pack_tex(M, T)
def pack_tex(M, T, emit=16, aok=.35):
    A = M.ao; b = np.clip(T['base'] * (1 - aok + aok * A)[..., None], .012, .97); r = dict(base=b, orm=np.dstack([A, np.clip(T['rough'], .06, 1), np.clip(T['metal'], 0, 1)]), height=T['height'], emit_strength=emit)
    if T['emit'].max() > 0: r['emit'] = srgb(np.clip(T['emit'] / emit, 0, 1)).astype(np.float32); r['emit_size'] = M.size // 2
    return r
def solid(T, m, col=None, rough=None, metal=None, var=.12):
    """Repaint a masked part with a plain material, keeping some of the noise."""
    if col is not None: T['base'] = np.where(m[..., None], hexc(col) * (1 + T['mid'] * var * 2 + T['fine'] * var)[..., None], T['base'])
    if rough is not None: T['rough'] = np.where(m, rough + T['mid'] * .12, T['rough'])
    if metal is not None: T['metal'] = np.where(m, metal, T['metal'])
