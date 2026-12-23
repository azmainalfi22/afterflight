"""A small modelling kit: numpy shapes in game axes (x east, y up, z south, metres), baked light, GLB out.

Every city script fills one Kit. Surfaces go in with add() and the shape helpers, thin members go in with
strut() (one instanced box each, so a truss of thousands costs one draw call), lamps with lamp().
finish() works out normals, bakes sky visibility and floodlight into the vertices, and writes the GLB.
"""
import json, math, struct, io, os
import numpy as np, shapely
from contextlib import contextmanager
from site_map import Site, V2

def lin(c):
    """'#rrggbb' in sRGB to linear light; tuples are already linear."""
    if not isinstance(c, str): return np.asarray(c, np.float64)
    v = np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)]) / 255; return np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)
def unit(v): v = np.asarray(v, np.float64); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def rot(yaw):
    """Turn about +y, same sense as three's rotation.y."""
    c, s = math.cos(yaw), math.sin(yaw); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def frame(bearing):
    """Local +x points along a compass bearing (degrees), +z to its right."""
    b = math.radians(bearing); f = np.array([math.sin(b), 0, -math.cos(b)]); return np.stack([f, [0, 1, 0], np.cross(f, [0, 1, 0])], 1)
def lerp(a, b, t): return a + (np.asarray(b) - a) * t
def smooth(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def cuts(a, b, n): return np.linspace(a, b, int(n) + 1)

class Kit:
    def __init__(k, city):
        k.site = Site(city); k.city = city; k.R, k.T = np.eye(3), np.zeros(3); k.warp = None; k.part = 'x'; k.mats = {}; k.chunks = []; k.S = []; k.L = []; k.F = []; k.collide = []; k.bridges = []; k.sites = []; k.points = {}

    # ---- placing
    @contextmanager
    def at(k, pos, R=np.eye(3)):
        o = k.R, k.T; k.T = k.R @ np.asarray(pos, float) + k.T; k.R = k.R @ R
        try: yield
        finally: k.R, k.T = o
    @contextmanager
    def named(k, part):
        o = k.part; k.part = part
        try: yield
        finally: k.part = o
    def w(k, p): p = np.asarray(p, float); return (p if k.warp is None else k.warp(p)) @ k.R.T + k.T
    @contextmanager
    def bend(k, path):
        """Everything built inside follows a curve: local x becomes distance along path [(x, z), ...], z the offset to its right."""
        q = np.asarray(path, float); s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q, axis=0).T))]); u = np.linspace(-60, s[-1] + 60, 400); c = np.stack([np.interp(u, s, q[:, i]) + np.where(u < 0, u, np.where(u > s[-1], u - s[-1], 0)) * np.where(u < 0, *(unit(q[1] - q[0])[i], unit(q[-1] - q[-2])[i])) for i in (0, 1)], 1); ker = np.hanning(41); ker /= ker.sum()
        c[20:-20] = np.stack([np.convolve(c[:, i], ker, 'valid') for i in (0, 1)], 1); d = unit(np.gradient(c, axis=0)); f = lambda p: np.stack([np.interp(p[..., 0], u, c[:, 0]) - np.interp(p[..., 0], u, d[:, 1]) * p[..., 2], p[..., 1], np.interp(p[..., 0], u, c[:, 1]) + np.interp(p[..., 0], u, d[:, 0]) * p[..., 2]], -1)
        o, k.warp = k.warp, f
        try: yield s[-1]
        finally: k.warp = o
    def ground(k, x, z): p = k.w([x, 0, z]); return max(0., k.site.h(p[0], p[2])) - k.T[1]

    # ---- surfaces
    def mat(k, name, tile=1., **m): k.mats[name] = dict(tile=tile, **m); return name
    def add(k, mat, V, F, col='#ffffff', uv='box', sm=0, flip=False, glow=None):
        """V (n,3), F (m,3|4). col: one colour or one per vertex. uv: 'box' or (n,2) metres. sm: smoothing angle, degrees."""
        V = np.asarray(V, float).reshape(-1, 3); F = np.asarray(F, np.int64)
        if len(F) == 0: return
        if flip: F = F[:, ::-1]
        P = k.w(V); C = np.broadcast_to(lin(col), V.shape)
        a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]; N = np.cross(b - a, c - a) if F.shape[1] == 3 else np.cross(c - a, P[F[:, 3]] - b)
        if F.shape[1] == 4: T = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]); N = np.concatenate([N, N])
        else: T = F
        ar = np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1); ok = ar > 1e-7; T, N = T[ok], N[ok]
        if isinstance(uv, str):
            n = unit(N); L = V[T]; nl = n @ k.R; up = np.abs(nl[:, 1]) > .75; t = unit(np.stack([nl[:, 2], 0 * nl[:, 0], -nl[:, 0]], 1)); t[up] = [1, 0, 0]
            U = np.stack([np.einsum('ijk,ik->ij', L, t), np.where(up[:, None], -L[..., 2], L[..., 1])], -1)
        else: U = np.asarray(uv, float)[T]
        G = None if glow is None else np.broadcast_to(np.asarray(glow, float), V.shape)[T]
        k.chunks.append(dict(part=k.part, mat=mat, P=P[T], N=N, C=C[T], U=U, sm=sm, G=G))
    def grid(k, mat, P, closed=False, **a):
        """A sheet of points (nu, nv, 3); u runs right, v runs up, seen from outside."""
        P = np.asarray(P, float); nu, nv = P.shape[:2]; i = np.arange(nu if closed else nu - 1); j = np.arange(nv - 1); I, J = np.meshgrid(i, j, indexing='ij'); q = lambda a, b: ((a % nu) * nv + b).ravel()
        k.add(mat, P.reshape(-1, 3), np.stack([q(I, J), q(I + 1, J), q(I + 1, J + 1), q(I, J + 1)], 1), **a)
    def loft(k, mat, rings, cap=(True, True), closed=True, sm=0, uv=None, col='#ffffff', capmat=None, **a):
        """Skin over rings (k, n, 3), each anticlockwise seen from the end that is walked towards."""
        R = np.asarray(rings, float); m, n = R.shape[:2]; Q = np.concatenate([R, R[:, :1]], 1) if closed else R
        if uv is None:
            d = np.linalg.norm(np.diff(Q, axis=1), axis=2); u = np.concatenate([np.zeros((m, 1)), np.cumsum(d, 1)], 1); u = u - u[:, -1:] / 2; h = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q.mean(1), axis=0), axis=1))]) + Q[0, :, 1].mean() * (abs(Q[-1, :, 1].mean() - Q[0, :, 1].mean()) > .1); uv = np.stack([u, np.broadcast_to(h[:, None], u.shape)], -1)
        c = lin(col); c = np.broadcast_to(c if c.ndim < 3 else (np.concatenate([c, c[:, :1]], 1) if closed and c.shape[1] == n else c), Q.shape)
        k.grid(mat, Q.transpose(1, 0, 2), col=c.transpose(1, 0, 2).reshape(-1, 3), uv=np.asarray(uv).transpose(1, 0, 2).reshape(-1, 2), sm=sm, **a)
        for e, r in ((0, R[0]), (1, R[-1])):
            if cap[e]: k.poly(capmat or mat, r if e else r[::-1], col=c[-1 if e else 0, 0], **a)
    def poly(k, mat, ring, holes=(), col='#ffffff', **a):
        """A flat face from any simple outline (front side: anticlockwise)."""
        r = np.asarray(ring, float); n = unit(sum(np.cross(r[i] - r[0], r[(i + 1) % len(r)] - r[0]) for i in range(1, len(r)))); x = unit(np.cross([0, 1, 0], n)) if abs(n[1]) < .9 else np.array([1., 0, 0]); y = np.cross(n, x)
        g = shapely.Polygon(np.stack([(r - r[0]) @ x, (r - r[0]) @ y], 1), [np.stack([(h - r[0]) @ x, (h - r[0]) @ y], 1) for h in map(np.asarray, holes)])
        t = np.array([np.array(p.exterior.coords)[:3] if p.exterior.is_ccw else np.array(p.exterior.coords)[2::-1] for p in shapely.constrained_delaunay_triangles(g).geoms])
        if len(t): k.add(mat, (r[0] + t[..., :1] * x + t[..., 1:] * y).reshape(-1, 3), np.arange(len(t) * 3).reshape(-1, 3), col=col, **a)
    def prism(k, mat, ring, y0, y1, top=True, bottom=False, holes=(), col='#ffffff', topmat=None, topcol=None, step=None, sm=0, batter=0):
        """Upright walls over an outline of (x, z) points in any order of turning, with a lid."""
        out = lambda r, ccw: np.asarray(r, float)[::1 if (shapely.LinearRing(r).is_ccw == ccw) else -1]
        for i, h in enumerate([ring, *holes]):
            r = out(h, i > 0); n = max(1, int(math.ceil((y1 - y0) / step))) if step else 1
            if step: q = np.vstack([r, r[:1]]); r = np.vstack([lerp(q[j], q[j + 1], np.arange(m)[:, None] / m) for j in range(len(r)) for m in [max(1, int(np.ceil(np.hypot(*(q[j + 1] - q[j])) / step)))]])
            R = []
            for y in cuts(y0, y1, n):
                s = r
                if batter: b = shapely.Polygon(r).buffer(-batter * (y - y0), join_style=2); s = np.array(b.exterior.coords)[:-1]; s = s[::1 if b.exterior.is_ccw == shapely.LinearRing(r).is_ccw else -1]; s = np.roll(s, -np.argmin(np.hypot(*(s - r[0]).T)), 0)
                R.append(np.stack([s[:, 0], np.full(len(s), y), s[:, 1]], 1))
            k.loft(mat, R, cap=(False, False), col=col, sm=sm)
            if i == 0: first, last = R[0], R[-1]
        hs = [np.stack([np.asarray(h)[:, 0], np.full(len(h), y1), np.asarray(h)[:, 1]], 1) for h in holes]
        if top: k.poly(topmat or mat, last, hs, col=topcol or col)
        if bottom: k.poly(mat, first[::-1], [h - [0, y1 - y0, 0] for h in hs], col=col)
    def box(k, mat, lo, hi, step=None, col='#ffffff', faces='xXyYzZ', **a):
        """An upright box between two corners. faces: small letter the low side, capital the high side."""
        lo, hi = np.minimum(lo, hi).astype(float), np.maximum(lo, hi).astype(float); s = hi - lo; n = [max(1, int(math.ceil(v / step))) if step else 1 for v in s]
        for f in faces:
            x = 'xyz'.index(f.lower()); u, v = [(2, 1), (0, 2), (0, 1)][x]; hi_ = f.isupper(); A, B = np.meshgrid(cuts(lo[u], hi[u], n[u]), cuts(lo[v], hi[v], n[v]), indexing='ij'); P = np.zeros(A.shape + (3,)); P[..., u] = A; P[..., v] = B; P[..., x] = (hi if hi_ else lo)[x]
            k.grid(mat, P, flip=(f in 'XYz'), col=col, **a)
    def boxes(k, mat, c, size, ax=None, col='#ffffff', faces='xXyYzZ'):
        """Many boxes at once: centres (n,3), sizes (n,3), axes (n,3,3) as columns."""
        c = np.atleast_2d(np.asarray(c, float)); n = len(c); h = np.broadcast_to(np.asarray(size, float), (n, 3)) / 2; ax = np.broadcast_to(np.eye(3) if ax is None else ax, (n, 3, 3))
        q = {'x': [(-1, -1, -1), (-1, -1, 1), (-1, 1, 1), (-1, 1, -1)], 'X': [(1, -1, 1), (1, -1, -1), (1, 1, -1), (1, 1, 1)], 'y': [(-1, -1, -1), (1, -1, -1), (1, -1, 1), (-1, -1, 1)], 'Y': [(-1, 1, 1), (1, 1, 1), (1, 1, -1), (-1, 1, -1)], 'z': [(1, -1, -1), (-1, -1, -1), (-1, 1, -1), (1, 1, -1)], 'Z': [(-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)]}
        s = np.array([q[f] for f in faces], float).reshape(-1, 3); V = c[:, None] + np.einsum('nij,nkj->nki', ax, h[:, None] * s); m = V.shape[1]; C = lin(col); C = np.repeat(np.broadcast_to(C, (n, 3)), m, 0)
        d = h[:, None] * s; f = np.repeat([['xyz'.index(g.lower()) for _ in range(4)] for g in faces], 1, 0).ravel(); a, b = np.array([2, 0, 0])[f], np.array([1, 2, 1])[f]; ix = np.arange(m); uv = np.stack([d[:, ix, a], d[:, ix, b]], -1).reshape(-1, 2)
        k.add(mat, V.reshape(-1, 3), np.arange(n * m).reshape(-1, 4), col=C, uv=uv)
    def beam(k, mat, a, b, w, h=None, up=(0, 1, 0), col='#ffffff', faces='xXyYzZ'):
        """Box-section members as solid mesh, for the big ones."""
        a, b = np.atleast_2d(np.asarray(a, float)), np.atleast_2d(np.asarray(b, float)); ax, L = k._axes(a, b, up); n = len(L); k.boxes(mat, (a + b) / 2, np.stack([np.broadcast_to(w, n), np.broadcast_to(w if h is None else h, n), L], 1), ax, col, faces)
    @staticmethod
    def _axes(a, b, up):
        d = b - a; L = np.linalg.norm(d, axis=1); z = d / L[:, None]; up = np.broadcast_to(np.asarray(up, float), z.shape); x = np.cross(up, z); bad = np.linalg.norm(x, axis=1) < 1e-3; x[bad] = np.cross([1., 0, 0], z[bad]); bad = np.linalg.norm(x, axis=1) < 1e-3; x[bad] = np.cross([0, 0, 1.], z[bad]); x = unit(x); return np.stack([x, np.cross(z, x), z], 2), L
    def tube(k, mat, path, r, n=8, col='#ffffff', cap=False, sm=80, phase=0):
        """A round bar along a path; r may change along it."""
        P = np.asarray(path, float); t = unit(np.gradient(P, axis=0)); r = np.broadcast_to(r, len(P)); x = np.cross([0, 1, 0], t[0]); x = unit(x if np.linalg.norm(x) > 1e-3 else [1, 0, 0]); R = []; a = np.arange(n) * 2 * math.pi / n + phase
        for i in range(len(P)): x = unit(x - t[i] * (x @ t[i])); y = np.cross(t[i], x); R.append(P[i] + r[i] * (np.cos(a)[:, None] * x + np.sin(a)[:, None] * y))
        k.loft(mat, R, cap=(cap, cap), col=col, sm=sm)
    def lathe(k, mat, prof, n=24, col='#ffffff', sm=35, cap=(False, False), a0=0, a1=2 * math.pi, uvr=None):
        """Turn a profile of (radius, y) points, bottom to top, about the local y axis."""
        p = np.asarray(prof, float); full = abs(a1 - a0 - 2 * math.pi) < 1e-6; a = -np.linspace(a0, a1, n + 1); R = np.stack([p[:, None, 0] * np.cos(a), np.broadcast_to(p[:, None, 1], (len(p), n + 1)), p[:, None, 0] * np.sin(a)], -1)
        s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))]) + p[0, 1]; ru = p[:, 0].max() if uvr is None else uvr; uv = np.stack([np.broadcast_to(np.linspace(a0, a1, n + 1) * ru, R.shape[:2]), np.broadcast_to(s[:, None], R.shape[:2])], -1); c = lin(col); c = c if c.ndim == 1 else np.broadcast_to(c[:, None], R.shape)
        k.loft(mat, R, closed=False, cap=(False, False), uv=uv, col=c, sm=sm)
        for e in (0, 1):
            if cap[e] and p[-e, 0] > 0: r = R[-e, :-1] if full else R[-e]; k.poly(mat, r if e else r[::-1], col=c if c.ndim == 1 else c[-e, 0])

    # ---- thin members, lamps, floodlights, collision
    def strut(k, a, b, w, h=None, up=(0, 1, 0), col='#ffffff', glow=0):
        a, b = np.atleast_2d(np.asarray(a, float)), np.atleast_2d(np.asarray(b, float)); a, b = np.broadcast_arrays(a, b); n = len(a); up = np.broadcast_to(np.asarray(up, float), (n, 3)) @ k.R.T; a, b = k.w(a), k.w(b); ok = np.linalg.norm(b - a, axis=1) > 1e-3
        k.S.append(dict(part=k.part, a=a[ok], b=b[ok], up=up[ok], w=np.broadcast_to(w, n)[ok], h=np.broadcast_to(w if h is None else h, n)[ok], C=np.broadcast_to(lin(col), (n, 3))[ok], G=np.broadcast_to(np.asarray(glow, float), (n, 3))[ok]))
    def lamp(k, p, col='#ffd9a0', r=.4, power=40, blink=0, day=0):
        """A light you can see. power: radiance; blink: 0 steady, else phase 0..1 of a slow flash; day: share still lit at noon."""
        p = k.w(np.atleast_2d(p)); n = len(p); k.L.append(np.concatenate([p, np.broadcast_to(lin(col), (n, 3)), np.broadcast_to(np.asarray(r, float).reshape(-1, 1), (n, 1)), np.broadcast_to(np.asarray(power, float).reshape(-1, 1), (n, 1)), np.broadcast_to(np.asarray(blink, float).reshape(-1, 1), (n, 1)), np.broadcast_to(np.asarray(day, float).reshape(-1, 1), (n, 1))], 1))
    def flood(k, p, d, col='#ffffff', power=1., half=35, reach=None, part=None):
        """A lamp that lights surfaces, baked: at `reach` metres straight ahead a white wall shows radiance `power`."""
        p = np.atleast_2d(np.asarray(p, float)); d = unit(np.broadcast_to(np.asarray(d, float), p.shape)); reach = reach or 40.
        for a, b in zip(k.w(p), d @ k.R.T): k.F.append(dict(p=a, d=b, c=lin(col) * power * reach ** 2, cos=math.cos(math.radians(half)), part=part or k.part, reach=reach))
    def point(k, name, p):
        """A named spot, found by world.landmark(name): the middle of the thing, where one would aim or look."""
        k.points[name] = [round(float(v), 1) for v in k.w(p)]
    def site_(k, x, z, r):
        """Ground this model covers: no trees, no map buildings."""
        p = k.w([x, 0, z]); k.sites.append(dict(x=round(float(p[0]), 1), z=round(float(p[2]), 1), r=round(float(r), 1)))
    def block(k, c, half, yaw=0., kind=None):
        """A collision box (centre, half sizes) in the current frame."""
        c = k.w(c); y = yaw + math.atan2(-k.R[2, 0], k.R[0, 0]); d = dict(zip(('x', 'y', 'z', 'hx', 'hy', 'hz'), [round(float(v), 1) for v in (*c, *half)])); d['yaw'] = round(y, 4)
        if kind: d['kind'] = kind
        k.collide.append(d)
