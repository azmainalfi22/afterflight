"""Tiling surface textures, all generated. Each returns {slot: webp bytes}: color (near white, tinted by vertex colour), normal, orm (g rough, b metal), glow (which parts shine at night)."""
import io, math
import numpy as np
from PIL import Image

def webp(a, q=82):
    a = np.clip(np.asarray(a), 0, 1); a = (a * 255 + .5).astype(np.uint8); b = io.BytesIO(); Image.fromarray(a if a.ndim == 3 else np.dstack([a] * 3)).save(b, 'WEBP', quality=q, method=6); return b.getvalue()
def noise(n, m, lo, hi, seed, ax=1., ay=1.):
    """Seamless noise with detail between lo and hi cycles per tile; ax, ay stretch it. Zero mean, unit spread."""
    f = np.fft.fft2(np.random.default_rng(seed).standard_normal((n, m))); r = np.hypot(np.fft.fftfreq(n)[:, None] * n * ay, np.fft.fftfreq(m)[None] * m * ax); f *= np.where((r >= lo) & (r <= hi), 1 / np.maximum(r, 1), 0); v = np.fft.ifft2(f).real; return v / v.std()
def normal(h, k): gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; n = np.dstack([-gx, gy, np.ones_like(h)]); return n / np.linalg.norm(n, axis=2, keepdims=True) * .5 + .5
def orm(rough, metal=0): rough = np.broadcast_to(rough, np.broadcast_shapes(np.shape(rough), np.shape(metal))); return np.dstack([np.ones_like(rough, float), rough, np.broadcast_to(metal, rough.shape)])
def rgb(v, tint=(1, 1, 1)): return np.asarray(v)[..., None] * np.asarray(tint)
def uv(n, m): return np.meshgrid((np.arange(m) + .5) / m, 1 - (np.arange(n) + .5) / n)
def edge(x, w): d = np.minimum(x % 1, 1 - x % 1); return np.clip(d / w, 0, 1)        # 0 on whole numbers, 1 away from them

def ashlar(seed=1, rows=10, cols=5, n=512, rough=1.):
    """Coursed blocks of stone, running bond, each block its own shade."""
    u, v = uv(n, n); r = np.floor(v * rows); x = u * cols + .5 * (r % 2) + .13 * np.sin(r * 2.4); c = np.floor(x) % cols; g = np.random.default_rng(seed); t = g.normal(0, 1, (rows, cols)); b = t[r.astype(int) % rows, c.astype(int)]; j = np.minimum(edge(x, .035), edge(v * rows, .07))
    f = noise(n, n, 10, 120, seed); s = noise(n, n, 1, 9, seed + 1); col = np.clip(.84 + .030 * b + .028 * f + .022 * s, .45, 1) * (.72 + .28 * j); warm = 1 + .012 * g.normal(0, 1, (rows, cols))[r.astype(int) % rows, c.astype(int)]
    return dict(color=webp(np.dstack([col * warm, col, col / warm]), 72), normal=webp(normal(j * 2.2 + f * .22 * rough + b * .2, 1.), 68), orm=webp(orm(np.clip(.86 + .05 * f - .1 * (1 - j), 0, 1)), 60))
def concrete(seed=3, n=512, px=4, py=4, streak=1.):
    """Smooth concrete in formwork panels, with rain streaks."""
    u, v = uv(n, n); j = np.minimum(edge(u * px, .012), edge(v * py, .012)); f = noise(n, n, 14, 160, seed); s = noise(n, n, 1, 10, seed + 1); st = noise(n, n, 1, 60, seed + 2, 1, 7); g = np.random.default_rng(seed).normal(0, 1, (py, px))[(v * py).astype(int) % py, (u * px).astype(int) % px]
    col = np.clip(.86 + .018 * f + .012 * s + .022 * st * streak + .014 * g, .3, 1) * (.8 + .2 * j); return dict(color=webp(rgb(col, (1, .995, .98))), normal=webp(normal(j * .8 + f * .05, 1.), 75), orm=webp(orm(np.clip(.82 + .03 * f, 0, 1)), 60))
def road(seed=5, n=512, m=128):
    """One lane across, 12 m along."""
    u, v = uv(n, m); f = noise(n, m, 6, 60, seed); s = noise(n, m, 1, 5, seed + 1, 3, 1); col = .100 + .010 * f + .010 * s - .028 * (np.exp(-((u - .27) / .08) ** 2) + np.exp(-((u - .73) / .08) ** 2)); d = (1 - np.clip((np.minimum(u, 1 - u) - .018) / .012, 0, 1)) * (v < .27); col = col * (1 - d) + .72 * d
    return dict(color=webp(rgb(np.clip(col * 1.7, 0, 1) ** (1 / 1.0))), orm=webp(orm(np.clip(.9 - .25 * d + .03 * f, 0, 1)), 60))
def rivets(seed=7, n=256):
    """Riveted plate: painted steel seen close."""
    u, v = uv(n, n); a = edge(u * 2, .03); b = edge(v * 2, .03); x, y = (u * 24) % 1 - .5, (v * 24) % 1 - .5; near = (np.minimum(u * 2 % 1, 1 - u * 2 % 1) < .09) | (np.minimum(v * 2 % 1, 1 - v * 2 % 1) < .09); r = np.clip(1 - np.hypot(x, y) / .3, 0, 1) * near; f = noise(n, n, 4, 60, seed); st = noise(n, n, 1, 30, seed + 2, 1, 6)
    return dict(color=webp(rgb(np.clip(.9 + .025 * f + .03 * st - .10 * (1 - a * b), 0, 1))), normal=webp(normal(a * b * 1.2 + np.sqrt(r) * 1.6, 1.), 78), orm=webp(orm(np.clip(.52 + .05 * f, 0, 1)), 60))
def sails(seed=9, n=512):
    """Opera House roof: one lid of a rib, glossy white tiles inside a border of matt cream ones, laid as a chevron."""
    u, v = uv(n, n); w = np.abs(u - .5) * 2; y = (v * 2 - w * .5); d = np.minimum(edge(y, .30), np.clip((1 - w) / .16, 0, 1)); gl = np.clip((d - .55) * 12, 0, 1); a, b = (u - v) * 26, (u + v) * 26; tile = np.minimum(edge(a, .10), edge(b, .10)); g = np.random.default_rng(seed).normal(0, 1, (26, 26))[np.floor(a).astype(int) % 26, np.floor(b).astype(int) % 26]; seam = np.minimum(edge(y, .035), np.clip((1 - w) / .03, 0, 1))
    c = np.dstack([gl * .985 + (1 - gl) * .955, gl * .975 + (1 - gl) * .925, gl * .955 + (1 - gl) * .86]) * (1 + .012 * g[..., None]) * (.93 + .07 * tile[..., None]) * (.76 + .24 * seam[..., None]); return dict(color=webp(c, 84), normal=webp(normal(seam * 1.6 + tile * .5 + g * .05, .8), 80), orm=webp(orm(np.clip(.16 * gl + .55 * (1 - gl) + .1 * (1 - tile) + .3 * (1 - seam), 0, 1)), 75))
def facade(wx, wy, frame='#d8d4c8', glass=(.05, .065, .08), nx=4, ny=4, n=256, seed=11, spandrel=None, sp_h=0., rough=(.75, .12), metal=(0., .55), depth=2.5, mull=0, vary=.18, tint_glass=1):
    """nx by ny windows. wx, wy: glass share of each cell; spandrel: colour under each window; frame white leaves the tint to the vertex colour."""
    from kit import lin
    u, v = uv(n, n); x, y = u * nx, v * ny; fx, fy = x % 1, y % 1; aa = nx * 1.5 / n; ay = ny * 1.5 / n; sq = lambda f, w, a, c=.5: np.clip((w / 2 - np.abs(f - c)) / a + .5, 0, 1); gx = sq(fx, wx, aa); g = gx * sq(fy, wy, ay, .5 + sp_h / 2); sp = gx * sq(fy, 1.02, ay) * (1 - g) if spandrel is not None else 0 * g
    if mull: g = g * (1 - sq((fx * mull) % 1, .10, aa * mull, 0) - sq((fx * mull) % 1, .10, aa * mull, 1))
    r = np.random.default_rng(seed).random((ny, nx, 3))[(y.astype(int)) % ny, x.astype(int) % nx]; f = noise(n, n, 6, 90, seed); base = lin(frame) * (1 + .03 * f[..., None]); gl = np.asarray(glass) * (1 + vary * (r[..., :1] - .5) * 2); c = base * (1 - g[..., None] - (sp[..., None] if spandrel is not None else 0)) + gl * g[..., None]
    if spandrel is not None: c = c + lin(spandrel) * sp[..., None]
    c = np.clip(c, 0, 1); c = np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
    return dict(color=webp(c, 86), normal=webp(normal((1 - g) * depth - sp * depth * .5, .5), 80), orm=webp(orm(rough[0] * (1 - g) + rough[1] * g, metal[0] * (1 - g) + metal[1] * g), 78), glow=webp(rgb(g * (.55 + .45 * np.clip(fy * 1.4, 0, 1))), 70))
def patina(seed=21, n=512):
    """Weathered copper: pale green, darker runs, a trace of brown in the seams."""
    u, v = uv(n, n); s = noise(n, n, 1, 10, seed); f = noise(n, n, 12, 140, seed + 1); st = noise(n, n, 1, 60, seed + 2, 1, 6); seam = np.minimum(edge(u * 4 + .5 * np.floor(v * 3), .02), edge(v * 3, .03)); t = np.clip(.88 + .025 * s + .018 * f + .020 * st, .4, 1); d = np.clip(-(st + s * .5) * .05 - .04, 0, .3)
    return dict(color=webp(np.dstack([t - d * .55, t - d * .42, t - d * .50]) * (.93 + .07 * seam[..., None]), 82), normal=webp(normal(seam * .5 + f * .06, 1.), 78), orm=webp(orm(np.clip(.62 + .08 * f, 0, 1), .12), 60))
def seats(seed=31, n=512):
    """Rows of a grandstand on match day, 16 m across, 16 rows; an aisle at each side."""
    u, v = uv(n, n); g = np.random.default_rng(seed); r = (v * 16).astype(int); c = (u * 32).astype(int); full = g.random((16, 32)) < .72; k = g.random((16, 32)); pal = np.array([[.75, .12, .10], [.92, .90, .86], [.08, .10, .16], [.10, .16, .42], [.86, .70, .14], [.30, .32, .36], [.55, .60, .66], [.10, .30, .20]]); C = np.where(full[r, c][..., None], pal[(k * 8).astype(int)][r, c], np.array([.27, .33, .38])); fx, fy = (u * 32) % 1 - .5, (v * 16) % 1; body = (np.abs(fx) < .36) & (fy > .18); C = np.where(body[..., None], C * (.75 + .35 * fy[..., None]), np.array([.30, .30, .29])); a = np.minimum(u, 1 - u) < .035; C = np.where(a[..., None], np.array([.62, .61, .57]), C); return dict(color=webp(C, 80), orm=webp(orm(np.full((n, n), .8)), 50))
def oval(n=1024, L=172., W=147.):
    """The playing field from above: mown stripes, boundary, fifty-metre arcs, centre square, cricket pitches."""
    u, v = uv(n, n); x, y = (u - .5) * L, (v - .5) * W; f = noise(n, n, 8, 200, 41); s = noise(n, n, 1, 8, 42); g = .5 + .5 * np.sign(np.sin(x / 11 * math.pi)); C = np.dstack([.20 + .03 * g, .37 + .055 * g, .10 + .012 * g]) * (1 + .04 * f + .05 * s)[..., None]; w = np.zeros((n, n)); ln = lambda d, t=.16: np.clip((t + .08 - np.abs(d)) / .08, 0, 1); r = np.hypot(x / (L / 2), y / (W / 2))
    w = np.maximum(w, ln((r - .955) * 78, .2)); box_ = lambda a, b: np.maximum(ln(np.maximum(np.abs(x) - a, np.abs(y) - b)) , 0)
    w = np.maximum(w, box_(25, 25)); w = np.maximum(w, ln(np.hypot(x, y) - 5)); w = np.maximum(w, ln(np.hypot(x, y) - 1.5))
    for s_ in (-1, 1): e = s_ * L / 2 * .955; q = np.hypot(x - e, y); w = np.maximum(w, ln(q - 50) * (r < .955)); w = np.maximum(w, ln(np.maximum(np.abs(x - e + s_ * 4.5) - 4.5, np.abs(y) - 3.2)))
    p = (np.abs(y) < 11) & (np.abs(x) < 11); C = np.where((p & (np.abs((x + 11) % 3.1 - 1.5) < 1.3))[..., None], np.array([.52, .47, .32]) * (1 + .04 * f)[..., None], C); C = C * (1 - w[..., None]) + w[..., None] * .93; return dict(color=webp(C, 82), orm=webp(orm(np.full((64, 64), .9)), 40))
def screens(seed=51, c=256):
    """Sixteen invented street screens in a 4 by 4 sheet: colour, big shapes, a few words from the game's own world."""
    from PIL import ImageDraw, ImageFont
    g = np.random.default_rng(seed); W = ['FLY', 'NOVA', 'HOPE', 'NEW YORK\nSTANDS', 'SHELTER\n>>>', '8.3 M\nSTRONG', 'THANK YOU\nPILOTS', 'SB-3D', '', '', '', '', '', '', '', '']; P = [((255, 40, 60), (255, 190, 40)), ((20, 90, 255), (0, 240, 255)), ((255, 80, 10), (255, 230, 120)), ((10, 20, 60), (60, 140, 255)), ((255, 200, 0), (20, 20, 20)), ((230, 0, 120), (255, 160, 220)), ((240, 245, 255), (30, 60, 200)), ((120, 0, 255), (255, 90, 200)), ((0, 200, 120), (230, 255, 80)), ((255, 0, 30), (255, 255, 255)), ((0, 160, 255), (255, 255, 255)), ((255, 120, 0), (120, 0, 60)), ((30, 230, 200), (10, 40, 90)), ((255, 220, 230), (255, 40, 120)), ((60, 60, 255), (255, 80, 60)), ((250, 250, 250), (255, 60, 0))]; S = Image.new('RGB', (c * 4, c * 4)); yy, xx = np.mgrid[0:c, 0:c] / c
    for i in range(16):
        a, b = [np.array(v, float) for v in P[i]]; k = [yy, xx, (xx + yy) / 2, np.hypot(xx - .5, yy - .5) * 1.4, .5 + .5 * np.sin((xx * 3 + yy) * 9), .5 + .5 * np.sign(np.sin((xx - yy) * 22))][i % 6]; im = Image.fromarray((a + (b - a) * np.clip(k, 0, 1)[..., None]).astype(np.uint8)); d = ImageDraw.Draw(im)
        if W[i]:
            f = ImageFont.load_default(size=100 if len(W[i]) < 6 else 52); q = d.multiline_textbbox((0, 0), W[i], font=f, align='center'); d.multiline_text(((c - q[2] + q[0]) / 2 - q[0], (c - q[3] + q[1]) / 2 - q[1]), W[i], font=f, fill=(255, 255, 255) if a.sum() < 480 or i < 4 else (15, 15, 30), align='center')
        else:
            for _ in range(3): x, y, r = g.uniform(.1, .9) * c, g.uniform(.1, .9) * c, g.uniform(.08, .28) * c; o = tuple(int(v) for v in (255 - a if g.random() < .5 else b)); (d.ellipse if g.random() < .6 else d.rectangle)([x - r, y - r, x + r, y + r], fill=o)
            for j in range(3): d.rectangle([c * .12, c * (.72 + j * .07), c * g.uniform(.45, .88), c * (.75 + j * .07)], fill=(255, 255, 255))
        S.paste(im, ((i % 4) * c, (i // 4) * c))
    v = np.asarray(S, float) / 255; return dict(color=webp(np.full((8, 8), .1), 50), glow=webp(v, 80), orm=webp(orm(np.full((16, 16), .35)), 50))
