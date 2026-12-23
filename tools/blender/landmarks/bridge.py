"""Parts every bridge shares. Local axes: x along the deck, y up from sea level, z across."""
import math
import numpy as np
from kit import cuts, lerp, unit

def truss(k, x, yb, yt, z, chord, web, col, style='warren', posts=True, mesh=None):
    """A flat truss panel by panel. x: panel points; yb, yt: chord heights there; z: its plane."""
    x, yb, yt = [np.broadcast_to(np.asarray(v, float), np.shape(x)) for v in (x, yb, yt)]; b = np.stack([x, yb, 0 * x + z], 1); t = np.stack([x, yt, 0 * x + z], 1); up = (0, 0, 1)
    for p in (b, t): k.beam(mesh, p[:-1], p[1:], chord, chord, up, col) if mesh else k.strut(p[:-1], p[1:], chord, chord, up, col)
    if posts: k.strut(b, t, web, web, up, col)
    i = np.arange(len(x) - 1)
    if style == 'x': k.strut(b[:-1], t[1:], web, web, up, col); k.strut(t[:-1], b[1:], web, web, up, col)
    elif style == 'warren': e = i % 2 == 0; k.strut(np.where(e[:, None], b[:-1], t[:-1]), np.where(e[:, None], t[1:], b[1:]), web, web, up, col)
    elif style == 'pratt': m = x[:-1] + np.diff(x) / 2 < (x[0] + x[-1]) / 2; k.strut(np.where(m[:, None], t[:-1], b[:-1]), np.where(m[:, None], b[1:], t[1:]), web, web, up, col)
def crossbeams(k, x, y, z0, z1, w, h, col): x = np.asarray(x, float); y = np.broadcast_to(y, x.shape); k.strut(np.stack([x, y, 0 * x + z0], 1), np.stack([x, y, 0 * x + z1], 1), w, h, (0, 1, 0), col)
def laces(k, x, y, z0, z1, w, col, double=False):
    """Zigzag bracing in a level plane between two lines of panel points."""
    x = np.asarray(x, float); y = np.broadcast_to(y, x.shape); i = np.arange(len(x)); s = np.where(i % 2 == 0, z0, z1); o = np.where(i % 2 == 0, z1, z0)
    for q in (s, o) if double else (s,): p = np.stack([x, y, q], 1); k.strut(p[:-1], p[1:], w, w, (0, 1, 0), col)
def deck(k, x, y, z0, z1, t=.6, mat='road', side='paint', col='#ffffff', sidecol='#777777', step=None, glow=None, under=True):
    """A road slab following (x, y); road texture runs along it."""
    x, y = np.asarray(x, float), np.broadcast_to(np.asarray(y, float), np.shape(x)); n = 1 if step is None else max(1, round((z1 - z0) / step)); Z = cuts(z0, z1, n); s = np.concatenate([[0], np.cumsum(np.hypot(np.diff(x), np.diff(y)))])
    P = np.stack(np.broadcast_arrays(x[:, None], y[:, None], Z[None]), -1); uv = np.stack(np.broadcast_arrays(Z[None], s[:, None]), -1).reshape(-1, 2); k.grid(mat, P, col=col, uv=uv, flip=True, sm=20, glow=glow)
    if k.warp is None and len(x) > 8: i = np.unique(np.append(np.arange(0, len(x), 3), len(x) - 1)); x, y = x[i], y[i]                 # edges need fewer points than the lit road
    for z, f in ((z0, True), (z1, False)): k.grid(side, np.stack([np.stack([x, y - t, 0 * x + z], 1), np.stack([x, y, 0 * x + z], 1)], 1), col=sidecol, flip=f, sm=20)
    if under: k.grid(side, np.stack([np.stack([x, y - t, 0 * x + z0], 1), np.stack([x, y - t, 0 * x + z1], 1)], 1), col=sidecol, sm=20)
def parapet(k, x, y, z, h, w, mat, col, base=0):
    """A rail, kerb or fascia: a thin wall along the deck."""
    x, y = np.asarray(x, float), np.broadcast_to(np.asarray(y, float), np.shape(x)) + base; R = [np.array([[a, b, z + w / 2], [a, b, z - w / 2], [a, b + h, z - w / 2], [a, b + h, z + w / 2]]) for a, b in zip(x, y)]; k.loft(mat, R, col=col, sm=0, cap=(True, True), uv=np.stack(np.broadcast_arrays(np.array([0, w, w + h, w + h + w, 2 * (w + h)]), np.concatenate([[0], np.cumsum(np.hypot(np.diff(x), np.diff(y)))])[:, None]), -1))
def fence(k, x, y, z, h, col, every=3., w=.12):
    """Railing as a few long rails with posts; reads as a line from the air."""
    x, y = np.asarray(x, float), np.broadcast_to(np.asarray(y, float), np.shape(x)); a = np.stack([x, y + h, 0 * x + z], 1); k.strut(a[:-1], a[1:], w, w * 1.5, (0, 1, 0), col); a[:, 1] -= h * .5; k.strut(a[:-1], a[1:], w * .7, w * .7, (0, 1, 0), col); s = np.arange(x[0], x[-1], every); q = np.interp(s, x, y); k.strut(np.stack([s, q, 0 * s + z], 1), np.stack([s, q + h, 0 * s + z], 1), w, w, (1, 0, 0), col)

class Suspension:
    """Cable shape: parabola between the towers, chosen sag in the side spans."""
    def __init__(s, xt, yt, ylow, xa, ya, sagside=.0): s.xt, s.yt, s.ylow, s.xa, s.ya, s.ss = xt, yt, ylow, xa, ya, sagside       # towers at +-xt, anchors at +-xa
    def y(s, x):
        x = np.abs(np.asarray(x, float)); t = (x - s.xt) / (s.xa - s.xt); return np.where(x <= s.xt, s.ylow + (s.yt - s.ylow) * (x / s.xt) ** 2, lerp(s.yt, s.ya, t) - 4 * s.ss * t * (1 - t))
    def points(s, main=48, side=16): x = np.concatenate([cuts(-s.xa, -s.xt, side)[:-1], cuts(-s.xt, s.xt, main), cuts(s.xt, s.xa, side)[1:]]); return np.stack([x, s.y(x)], 1)
def cable(k, path, z, r, col, mat='paint', n=8): p = np.asarray(path); k.tube(mat, np.stack([p[:, 0], p[:, 1], np.full(len(p), z)], 1), r, n, col)
def hangers(k, x, top, bot, z, w, col, pair=0.):
    x = np.asarray(x, float); top, bot = np.broadcast_to(top, x.shape), np.broadcast_to(bot, x.shape); m = top - bot > .8
    for o in ((-pair / 2, pair / 2) if pair else (0,)): k.strut(np.stack([x + o, bot, 0 * x + z], 1)[m], np.stack([x + o, top, 0 * x + z], 1)[m], w, w, (1, 0, 0), col)
def along(k, x, y, half, h, name=None, step=120., kind=None, z=0):
    """Collision boxes under a curve: deck, truss or cable. y is the middle, h the half height."""
    x, y = np.asarray(x, float), np.broadcast_to(np.asarray(y, float), np.shape(x)); n = max(1, int(math.ceil((x[-1] - x[0]) / step))); c = np.linspace(x[0], x[-1], n + 1)
    for a, b in zip(c[:-1], c[1:]): s = np.interp(np.linspace(a, b, 9), x, y); k.block([(a + b) / 2, (s.min() + s.max()) / 2, z], [(b - a) / 2, h + (s.max() - s.min()) / 2, half], kind=kind)
