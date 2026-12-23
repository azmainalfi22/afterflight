"""Shared tools for building the vehicles: surfaces, cutters, UV packing, baking, painting and a compact GLB writer.

Blender axes while modelling: +X right wing, +Y nose, +Z up, metres. The GLB writer turns that into the
game's axes (nose -Z, up +Y). Symmetric parts are modelled once on the right (mir=True); the left side is a
mirrored copy that shares the same texels, which doubles the texture resolution.
"""
import bpy, bmesh, io, json, math, os, struct, sys, time
import numpy as np
from mathutils import Vector
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'models')
BLEND = os.path.join(ROOT, 'blend', 'aircraft')
WORK = os.environ.get('WORK', '/tmp/models-work')
os.makedirs(WORK, exist_ok=True)
T0 = time.time()
def log(*a): print(f'[{time.time() - T0:6.1f}s]', *a, flush=True)

# ---------------------------------------------------------------- numbers
def lerp(a, b, t): return a + (b - a) * t
def clamp(x, a=0., b=1.): return np.clip(x, a, b)
def sstep(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def smax(a, b, k): k = np.maximum(k, 1e-6); h = np.maximum(k - np.abs(a - b), 0) / k; return np.maximum(a, b) + h * h * k * .25
def smin(a, b, k): return -smax(-np.asarray(a), -np.asarray(b), k)
def pchip(xs, ys):
    from scipy.interpolate import PchipInterpolator
    f = PchipInterpolator(np.array(xs, float), np.array(ys, float), extrapolate=True); a, b = xs[0], xs[-1]
    return lambda x: f(np.clip(x, a, b))
def lin(xs, ys): return lambda x: np.interp(x, xs, ys)

# ---------------------------------------------------------------- noise on arrays of points
_rng = np.random.default_rng(7); _LAT = _rng.random((64, 64, 64), dtype=np.float32)
def vnoise(p, f=1.):
    """Smooth value noise 0..1 at points p (..., 3)."""
    sh = p.shape[:-1]; q = (np.asarray(p, np.float32).reshape(-1, 3) * np.float32(f)); i = np.floor(q); w = q - i; w = w * w * (3 - 2 * w); i = i.astype(np.int32) & 63; j = (i + 1) & 63
    x0, y0, z0 = i.T; x1, y1, z1 = j.T; wx, wy, wz = w.T
    a = _LAT[x0, y0, z0] * (1 - wx) + _LAT[x1, y0, z0] * wx; b = _LAT[x0, y1, z0] * (1 - wx) + _LAT[x1, y1, z0] * wx
    c = _LAT[x0, y0, z1] * (1 - wx) + _LAT[x1, y0, z1] * wx; d = _LAT[x0, y1, z1] * (1 - wx) + _LAT[x1, y1, z1] * wx
    return ((a * (1 - wy) + b * wy) * (1 - wz) + (c * (1 - wy) + d * wy) * wz).reshape(sh)
def fbm(p, f=1., n=4, gain=.5):
    s = 0; a = 1.; t = 0
    for k in range(n): s = s + vnoise(p + k * 17.3, f) * a; t += a; a *= gain; f *= 2.03
    return s / t

# ---------------------------------------------------------------- curves and sections
def rounded(poly, radii, n):
    """Closed polygon with rounded corners -> n evenly spread points, starting at the first corner's middle."""
    poly = np.array(poly, float); m = len(poly); radii = np.broadcast_to(np.array(radii, float), (m,)); pts = []; first = 0
    for i in range(m):
        p, a, b = poly[i], poly[i - 1], poly[(i + 1) % m]; u = a - p; v = b - p; lu, lv = np.linalg.norm(u), np.linalg.norm(v); u /= lu; v /= lv
        ang = math.acos(np.clip(u @ v, -1, 1)); r = radii[i]
        if r <= 1e-6 or ang > 3.1: pts.append(p); first = first or len(pts) - 1; continue
        d = min(r / math.tan(ang / 2), lu * .49, lv * .49); r = d * math.tan(ang / 2); c = p + (u + v) / np.linalg.norm(u + v) * (r / math.sin(ang / 2)); s, e = p + u * d - c, p + v * d - c
        k = 10; th = math.acos(np.clip(s @ e / (np.linalg.norm(s) * np.linalg.norm(e)), -1, 1))
        for j in range(k + 1): t = j / k; pts.append(c + (s * math.sin((1 - t) * th) + e * math.sin(t * th)) / math.sin(th))
        if i == 0: first = len(pts) - 1 - k // 2
    pts = np.roll(np.array(pts), -first, 0); return resample(pts, n, True)
def resample(pts, n, closed=False):
    pts = np.asarray(pts, float); q = np.vstack([pts, pts[:1]]) if closed else pts; d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    t = np.linspace(0, d[-1], n + 1)[:-1] if closed else np.linspace(0, d[-1], n); return np.stack([np.interp(t, d, q[:, k]) for k in range(q.shape[1])], 1)
def catmull(P, n):
    from scipy.interpolate import CubicSpline
    P = np.asarray(P, float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1) ** .5)]; return CubicSpline(d, P)(np.linspace(0, d[-1], n))
def frames(path):
    """Tangent, side, up along a path without sudden twists."""
    P = np.asarray(path, float); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12; a = np.array([0, 0, 1.]) if abs(T[0][2]) < .9 else np.array([1., 0, 0]); S = [np.cross(T[0], a)]; S[0] /= np.linalg.norm(S[0])
    for i in range(1, len(P)): v = S[-1] - T[i] * (S[-1] @ T[i]); S.append(v / np.linalg.norm(v))
    S = np.array(S); return T, S, np.cross(S, T)

# ---------------------------------------------------------------- raw mesh makers: each returns (V, F, UV per face corner or None)
def grid(P, close=False, flip=False, uv=True, cap=(False, False)):
    """Skin over P[rows, cols, 3]. Its UV is the unrolled surface in metres."""
    P = np.asarray(P, float); R, C = P.shape[:2]; V = P.reshape(-1, 3); r, c = np.meshgrid(np.arange(R - 1), np.arange(C if close else C - 1), indexing='ij'); r = r.ravel(); c = c.ravel(); c1 = (c + 1) % C
    F = np.stack([r * C + c, r * C + c1, (r + 1) * C + c1, (r + 1) * C + c], 1); Q = np.concatenate([P, P[:, :1]], 1) if close else P
    U = None
    if uv:
        v = np.concatenate([np.zeros((R, 1)), np.cumsum(np.linalg.norm(np.diff(Q, axis=1), axis=2), 1)], 1); dr = np.linalg.norm(np.diff(Q, axis=0), axis=2); u = np.r_[0, np.cumsum(np.median(dr, 1))][:, None] + 0 * v
        U = np.stack([np.stack([u[r, c], v[r, c]], 1), np.stack([u[r, c + 1], v[r, c + 1]], 1), np.stack([u[r + 1, c + 1], v[r + 1, c + 1]], 1), np.stack([u[r + 1, c], v[r + 1, c]], 1)], 1)
    F = [list(f) for f in F]; U = [list(map(tuple, q)) for q in U] if uv else None
    off = (U and max(p[0] for q in U for p in q) + .02) or 0
    for e, row in ((0, 0), (1, R - 1)):
        if cap[e]:
            idx = list(range(row * C, row * C + C)); f = idx[::-1] if e == 0 else idx; F.append(f)
            if uv: q = P[row]; o = q.mean(0); _, _, w = np.linalg.svd(q - o); U.append([(off + 1 + float((V[i] - o) @ w[0]), float((V[i] - o) @ w[1])) for i in f]); off += 3
    if flip: F = [f[::-1] for f in F]; U = [q[::-1] for q in U] if uv else None
    # triangles where a row or column collapses to a point
    return clean(V, F, U)
def clean(V, F, U):
    G, W = [], []
    for k, f in enumerate(F):
        keep = [i for i in range(len(f)) if np.linalg.norm(V[f[i]] - V[f[i - 1]]) > 1e-7]
        if len(keep) < 3: continue
        G.append([f[i] for i in keep]); W.append([U[k][i] for i in keep] if U else None)
    return V, G, (W if U else None)
def revolve(prof, n=24, axis='y', close_prof=False, arc=(0, 2 * math.pi), flip=False):
    """prof: [(radius, along)] around an axis through the origin."""
    prof = np.asarray(prof, float); full = abs(arc[1] - arc[0] - 2 * math.pi) < 1e-6; a = np.linspace(arc[0], arc[1], n, endpoint=not full); r, h = prof[:, 0][:, None], prof[:, 1][:, None] + 0 * a
    A, B = r * np.cos(a), r * np.sin(a); P = {'y': np.stack([A, h, B], -1), 'x': np.stack([h, A, B], -1), 'z': np.stack([A, B, h], -1)}[axis]
    if close_prof: P = np.concatenate([P, P[:1]], 0)
    return grid(P, close=full, flip=flip != (axis == 'y'))
def tube(path, rad, n=8, caps=True, squash=None):
    P = np.asarray(path, float); T, S, N = frames(P); rad = np.broadcast_to(np.asarray(rad, float), (len(P),)); a = np.linspace(0, 2 * math.pi, n, endpoint=False); k = squash or 1
    return grid(P[:, None] + rad[:, None, None] * (S[:, None] * np.cos(a)[None, :, None] + N[:, None] * (np.sin(a) * k)[None, :, None]), close=True, cap=(caps, caps), flip=True)
def prism(poly, z0, z1, plane='xy'):
    """Flat polygon (counter-clockwise) pushed from z0 to z1. plane tells where the polygon lies."""
    poly = np.asarray(poly, float); m = len(poly); A = np.c_[poly, np.full(m, z0)]; B = np.c_[poly, np.full(m, z1)]; V = np.vstack([A, B]); F = [list(range(m))[::-1], list(range(m, 2 * m))] + [[i, (i + 1) % m, m + (i + 1) % m, m + i] for i in range(m)]
    if plane == 'yz': V = V[:, [2, 0, 1]]
    if plane == 'xz': V = V[:, [0, 2, 1]]; F = [f[::-1] for f in F]
    return V, F, None
def box(c, s, rot=None):
    x, y, z = np.array(s) / 2; V = np.array([[i * x, j * y, k * z] for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)], float)
    if rot is not None: V = V @ rotm(*rot).T
    return V + np.array(c), [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]], None
def rotm(rx=0, ry=0, rz=0):
    cx, sx, cy, sy, cz, sz = math.cos(rx), math.sin(rx), math.cos(ry), math.sin(ry), math.cos(rz), math.sin(rz)
    return np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
def sphere(c, r, nu=16, nv=10):
    t = np.linspace(-math.pi / 2, math.pi / 2, nv); V, F, U = revolve(np.c_[np.cos(t), np.sin(t)], nu, 'z'); return V * np.array(r) + np.array(c), F, U
def move(m, d=(0, 0, 0), R=None, s=1.): V = np.asarray(m[0]) * s; V = V @ np.asarray(R).T if R is not None else V; return V + np.array(d, float), m[1], m[2]
def merge(*ms):
    V, F, U, o = [], [], [], 0; allu = all(m[2] is not None for m in ms)
    for m in ms: V.append(np.asarray(m[0])); F += [[i + o for i in f] for f in m[1]]; o += len(m[0]); U += m[2] if allu else []
    return np.vstack(V), F, (U if allu else None)
def sdf_mesh(fn, lo, hi, step, tris=None, smooth=2):
    """Skin of a signed distance field: for gloves, suits, straps, anything soft."""
    from skimage.measure import marching_cubes
    ax = [np.arange(a, b + step, step) for a, b in zip(lo, hi)]; G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).astype(np.float32); D = fn(G)
    V, F, _, _ = marching_cubes(D, 0., spacing=(step,) * 3); V += np.array(lo); F = F[:, ::-1]; o = to_obj('sdf', (V, F.tolist(), None))
    if smooth: m = o.modifiers.new('s', 'SMOOTH'); m.iterations = smooth; m.factor = .5
    if tris and len(F) > tris: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / len(F)
    r = from_obj(o); bpy.data.objects.remove(o); return r
def cap_sdf(p, a, b, ra, rb=None):
    """Distance to a capsule with two radii."""
    a = np.array(a, np.float32); b = np.array(b, np.float32); ab = b - a; t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1); return np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (ra + ((ra if rb is None else rb) - ra) * t)

# ---------------------------------------------------------------- Blender round trips
def to_obj(name, m):
    V, F, U = m; me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in np.asarray(V, float)], [], [list(map(int, f)) for f in F])
    if U is not None: lay = me.uv_layers.new(name='uv'); flat = np.array([p for q in U for p in q], np.float32); lay.data.foreach_set('uv', flat.ravel())
    me.validate(clean_customdata=False)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def from_obj(o, keep_uv=False):
    dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); me = e.to_mesh(); V = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', V); F = [list(p.vertices) for p in me.polygons]; U = None
    if keep_uv and me.uv_layers: d = me.uv_layers[0].data; U = [[tuple(d[i].uv) for i in p.loop_indices] for p in me.polygons]
    e.to_mesh_clear(); return V.reshape(-1, 3), F, U
def bevelled(m, w=.01, seg=2, angle=40):
    o = to_obj('b', m); b = o.modifiers.new('b', 'BEVEL'); b.width = w; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(angle); b.use_clamp_overlap = True; r = from_obj(o); bpy.data.objects.remove(o); return r
def boolean(a, b, op='DIFFERENCE'):
    A = to_obj('a', (a[0], a[1], None)); B = to_obj('bb', (b[0], b[1], None)); m = A.modifiers.new('x', 'BOOLEAN'); m.operation = op; m.object = B; m.solver = 'EXACT'; r = from_obj(A); bpy.data.objects.remove(A); bpy.data.objects.remove(B); return r
def decimated(m, ratio):
    o = to_obj('d', m); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = ratio; r = from_obj(o); bpy.data.objects.remove(o); return r
def subdiv(m, n=1):
    o = to_obj('s', m); d = o.modifiers.new('d', 'SUBSURF'); d.levels = n; r = from_obj(o); bpy.data.objects.remove(o); return r

def inside(poly, x, y):
    """Point in polygon for arrays."""
    r = np.zeros(np.shape(x), bool); n = len(poly)
    for i in range(n):
        (x1, y1), (x2, y2) = poly[i], poly[(i + 1) % n]
        if y1 == y2: continue
        r ^= ((y1 > y) != (y2 > y)) & (x < (x2 - x1) * (y - y1) / (y2 - y1) + x1)
    return r

class Part:
    def __init__(s, name, m, node='body', mir=False, mat='skin', proj='none', smooth=38, dens=1., tag=None, inside=False, inst=None):
        s.inst = inst                                         # more copies: [(node, 3x3 turn about the origin)]
        s.inside = inside                                     # rooms and tubs are seen from within
        s.name, s.node, s.mir, s.mat, s.proj, s.smooth, s.dens, s.tag = name, node, mir, mat, proj, smooth, dens, tag or name; s.ob = to_obj(name, m); s.uv = m[2] is not None

class Model:
    """Everything that ends up in one GLB."""
    def __init__(s, name, seed=1):
        bpy.ops.wm.read_factory_settings(use_empty=True); s.name = name; s.parts = []; s.nodes = {}; s.mats = {}; s.rng = np.random.default_rng(seed)
    def add(s, name, m, **k): p = Part(name, m, **k); s.parts.append(p); return p
    def node(s, name, pivot=(0, 0, 0), parent=None, mir=False, axis=None, **extras):
        """A named node. mir=True makes name_r here and name_l on the other side."""
        if axis is not None: a = np.array(axis, float); extras['axis'] = (a / np.linalg.norm(a)).tolist()
        s.nodes[name] = dict(pivot=np.array(pivot, float), parent=parent, mir=mir, extras=extras)
    def cut(s, part, poly, zside, depth=0., wall_mat=None, take=True, floor=True, tag='bay', node='body', zlim=None):
        """Cookie-cut the plan-view polygon out of a skin. Returns the piece that was removed (a door that fits exactly)
        and lines the hole with walls and a floor. zside +1 cuts upward facing skin, -1 downward facing."""
        me = part.ob.data; bm = bmesh.new(); bm.from_mesh(me); poly = [tuple(map(float, p)) for p in poly]; n = len(poly); bm.faces.ensure_lookup_table()
        def ok(f): c = f.calc_center_median(); return abs(f.normal.z) > .08 and (zlim is None or zlim[0] < c.z < zlim[1])
        for i in range(n):
            a = Vector((*poly[i], 0)); b = Vector((*poly[(i + 1) % n], 0)); d = (b - a); L = d.length; d /= L; nn = Vector((d.y, -d.x, 0)); fs = []
            for f in bm.faces:
                if not ok(f): continue
                q = [(v.co - a) for v in f.verts]; t = [w.x * d.x + w.y * d.y for w in q]; h = [w.dot(nn) for w in q]
                if min(h) < -1e-6 and max(h) > 1e-6 and max(t) > -1e-6 and min(t) < L + 1e-6: fs.append(f)
            if fs: bmesh.ops.bisect_plane(bm, geom=list({*fs, *(e for f in fs for e in f.edges), *(v for f in fs for v in f.verts)}), dist=2e-5, plane_co=a, plane_no=nn)
        kill = []
        for f in bm.faces:
            c = f.calc_center_median()
            if ok(f) and inside(poly, np.array(c.x), np.array(c.y)): kill.append(f)
        ks = set(kill); rim = [e for f in kill for e in f.edges if sum(g in ks for g in e.link_faces) == 1 and abs(e.verts[0].co.x) + abs(e.verts[1].co.x) > 1e-5]; uvl = bm.loops.layers.uv.active
        ids = {}; V, F, U = [], [], []
        for f in kill:
            q = []
            for l in f.loops:
                if l.vert not in ids: ids[l.vert] = len(V); V.append(l.vert.co[:])
                q.append(ids[l.vert])
            F.append(q); U.append([tuple(l[uvl].uv) for l in f.loops] if uvl else None)
        piece = (np.array(V), F, U if uvl else None); walls = []
        for e in rim:
            f = next(g for g in e.link_faces if g in ks); l = next(l for l in f.loops if l.edge == e); a, b = l.vert.co, l.link_loop_next.vert.co; walls.append((a[:], b[:]))
        bmesh.ops.delete(bm, geom=kill, context='FACES'); bm.to_mesh(me); bm.free(); me.update()
        if depth and walls:
            W, G = [], []
            for a, b in walls: o = len(W); d = np.array([0, 0, -zside * depth]); W += [a, b, tuple(np.array(b) + d), tuple(np.array(a) + d)]; G.append([o, o + 1, o + 2, o + 3])
            s.add(tag + '_wall', weld((np.array(W), G, None)), node=node, mir=part.mir, tag=tag, proj='none', dens=.5)
            if floor:
                fl = np.array(piece[0]); fl[:, 2] -= zside * depth; s.add(tag + '_floor', (fl, piece[1], piece[2]), node=node, mir=part.mir, tag=tag, proj='none', dens=.5)
        return piece
    # ------------------------------------------------------------ finishing
    def orient(s, reach=None):
        """Turn every loose piece so its face looks at the open side: rays are cast both ways and the longer view wins."""
        from mathutils.bvhtree import BVHTree
        V, F, o = [], [], 0; reach = reach or getattr(s, 'reach', 6.)
        for p in s.parts:
            me = p.ob.data; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
            for f in (1, -1) if p.mir else (1,):
                if p.mat == 'glass': continue
                V += [(v.co.x * f, v.co.y, v.co.z) for v in me.vertices]; F += [[i + o for i in q.vertices] for q in me.polygons]; o += len(me.vertices)
        bvh = BVHTree.FromPolygons(V, F); rng = np.random.default_rng(3); J = rng.normal(size=(7, 3)) * .55; J[0] = 0; flips = 0
        for p in s.parts:
            bm = bmesh.new(); bm.from_mesh(p.ob.data); seen = set(); todo = []
            for f0 in bm.faces:
                if f0 in seen: continue
                comp, st = [], [f0]; seen.add(f0)
                while st:
                    f = st.pop(); comp.append(f)
                    for e in f.edges:
                        for g in e.link_faces:
                            if g not in seen: seen.add(g); st.append(g)
                big = sorted(comp, key=lambda f: -f.calc_area())[:60]; vote = 0.
                for f in big[::max(1, len(big) // 14)]:
                    c = f.calc_center_median(); n = f.normal; e = max(1e-4, min(.003, math.sqrt(f.calc_area()) * .05))
                    for sg in (1, -1):
                        for j in J: d = (n * sg + Vector(j) - n * min(0, Vector(j).dot(n) * sg) * sg).normalized(); h = bvh.ray_cast(c + n * sg * e, d, reach); vote += sg * (h[3] if h[0] is not None else reach) * math.sqrt(f.calc_area())
                if (vote < 0) != p.inside: todo += comp; flips += 1
            if todo: bmesh.ops.reverse_faces(bm, faces=todo)
            bm.to_mesh(p.ob.data); bm.free()
        log('orient: flipped', flips)
    def finish(s, size=2048, margin=.0022, ao=48, dist=2.5, clay=False):
        s.orient(); s.size = size; sk = [p for p in s.parts if p.mat == 'skin']
        for p in s.parts: unwrap(p)
        s.sk = s.join(sk, 'atlas'); s.other = {}
        for m in {p.mat for p in s.parts} - {'skin'}: s.other[m] = s.join([p for p in s.parts if p.mat == m], m)
        if clay: return
        log('pack'); pack(s.sk[0], margin); s.data = extract(s.sk[0]); log('raster'); s.raster(); log('ao', ao); s.ao = s.bake_ao(ao, dist); log('ao done'); s.store()
    def store(s):
        """Keep the packed and baked state, so paint can be redone without rebuilding."""
        import pickle
        meta = lambda L: [(p.name, p.node, p.mir, p.mat, p.proj, p.tag, getattr(p, 'inst', None)) for p in L]; f = os.path.join(WORK, s.name); bpy.ops.wm.save_as_mainfile(filepath=f + '.state.blend'); pickle.dump(dict(size=s.size, nodes=s.nodes, ppm=s.ppm, sk=(s.sk[0].name, meta(s.sk[1])), other={k: (o.name, meta(L)) for k, (o, L) in s.other.items()}, data=s.data, P=s.P, N=s.N, I=s.I, ao=s.ao), open(f + '.pkl', 'wb'), 4); log('state kept')
    @classmethod
    def load(c, name):
        import pickle
        s = c.__new__(c); f = os.path.join(WORK, name); bpy.ops.wm.open_mainfile(filepath=f + '.state.blend'); d = pickle.load(open(f + '.pkl', 'rb')); s.name = name; s.rng = np.random.default_rng(1)
        class Meta: pass
        def back(t):
            L = []
            for m in t[1]: p = Meta(); p.name, p.node, p.mir, p.mat, p.proj, p.tag, p.inst = (tuple(m) + (None,))[:7]; L.append(p)
            return bpy.data.objects[t[0]], L
        for k in ('size', 'nodes', 'ppm', 'data', 'P', 'N', 'I', 'ao'): setattr(s, k, d[k])
        s.mask = s.I >= 0; s.sk = back(d['sk']); s.other = {k: back(v) for k, v in d['other'].items()}; s.parts = s.sk[1] + [p for v in s.other.values() for p in v[1]]; log('state loaded'); return s
    def join(s, parts, name):
        """Merge parts into one mesh with a face attribute that remembers where each face came from."""
        V, F, U, pid, sh, o = [], [], [], [], [], 0
        for k, p in enumerate(parts):
            me = p.ob.data; n = len(me.vertices); v = np.empty(n * 3); me.vertices.foreach_get('co', v); V.append(v.reshape(-1, 3)); u = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', u); U.append(u.reshape(-1, 2) * p.dens + [0, 1000. * k] if name == 'atlas' else u.reshape(-1, 2))
            for f in me.polygons: F.append([i + o for i in f.vertices])
            pid += [k] * len(me.polygons); o += n
        me = bpy.data.meshes.new(name); me.from_pydata(np.vstack(V).tolist(), [], F); lay = me.uv_layers.new(name='uv'); lay.data.foreach_set('uv', np.vstack(U).astype(np.float32).ravel()); at = me.attributes.new('pid', 'INT', 'FACE'); at.data.foreach_set('value', pid)
        me.polygons.foreach_set('use_smooth', [True] * len(F)); ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); mark_sharp(me, np.array([p.smooth for p in parts], float), np.array(pid))
        for p in parts: p.ob.hide_render = True; p.ob.hide_set(True)
        return ob, parts
    def raster(s):
        """Position, normal and part of every texel."""
        N = s.size; d = s.data; P = np.zeros((N, N, 3), np.float32); Nn = np.zeros((N, N, 3), np.float32); I = np.full((N, N), -1, np.int16); T = d['uv'] * N; T[..., 1] = N - T[..., 1]
        for t in range(len(T)):
            a, b, c = T[t]; x0, x1 = int(max(0, math.floor(min(a[0], b[0], c[0]) - 1))), int(min(N - 1, math.ceil(max(a[0], b[0], c[0]) + 1))); y0, y1 = int(max(0, math.floor(min(a[1], b[1], c[1]) - 1))), int(min(N - 1, math.ceil(max(a[1], b[1], c[1]) + 1)))
            den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(den) < 1e-9 or x1 < x0 or y1 < y0: continue
            X = np.arange(x0, x1 + 1) + .5; Y = (np.arange(y0, y1 + 1) + .5)[:, None]; u = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / den; v = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / den; w = 1 - u - v
            L = math.sqrt(abs(den)); e = -1.0 / L; m = (u >= e * 2) & (v >= e * 2) & (w >= e * 2); inn = (u >= 0) & (v >= 0) & (w >= 0); sub = I[y0:y1 + 1, x0:x1 + 1]; m &= inn | (sub < 0)
            if not m.any(): continue
            B = np.stack([u[m], v[m], w[m]], 1).astype(np.float32); P[y0:y1 + 1, x0:x1 + 1][m] = B @ d['pos'][t]; Nn[y0:y1 + 1, x0:x1 + 1][m] = B @ d['nrm'][t]; sub[m] = d['pid'][t]
        Nn /= np.linalg.norm(Nn, axis=-1, keepdims=True) + 1e-9; s.P, s.N, s.I = P, Nn, I; s.mask = I >= 0; A3 = tri_area(d['pos']); Auv = tri_area(np.dstack([d['uv'], np.zeros(d['uv'].shape[:2])])); s.ppm = N * math.sqrt(Auv.sum() / A3.sum()); log('texels per metre', round(s.ppm, 1), 'fill', round(float(s.mask.mean()), 3), 'triangles', len(T))
    def bake_ao(s, spp, dist):
        sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = spp; sc.cycles.use_denoising = False; ob = s.sk[0]; img = bpy.data.images.new('ao', s.size // 2, s.size // 2, float_buffer=True); mt = bpy.data.materials.new('bake'); mt.use_nodes = True; n = mt.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; mt.node_tree.nodes.active = n; ob.data.materials.clear(); ob.data.materials.append(mt)
        for o, _ in s.other.values(): o.hide_render = True      # glass and markings must not shade what is under them
        mirror = mirrored_copy(s.sk); w = bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = dist
        for o in bpy.data.objects: o.select_set(False)
        ob.select_set(True); bpy.context.view_layer.objects.active = ob; bpy.ops.object.bake(type='AO', margin=8); a = np.empty(img.size[0] * img.size[1] * 4, np.float32); img.pixels.foreach_get(a); a = a.reshape(img.size[1], img.size[0], 4)[::-1, :, 0]
        for o, _ in s.other.values(): o.hide_render = False
        bpy.data.objects.remove(mirror); a = ndi.median_filter(a, 3); a = np.array(Image.fromarray(a).resize((s.size, s.size), Image.BICUBIC)); return masked_blur(np.clip(a, 0, 1), s.mask, 1.2)
    def edges(s, width=.012, angle=35, parts=None):
        """Mask of worn convex edges, drawn in texture space."""
        me = s.sk[0].data; bm = bmesh.new(); bm.from_mesh(me); uv = bm.loops.layers.uv.active; pid = bm.faces.layers.int['pid']; im = Image.new('L', (s.size, s.size)); dr = ImageDraw.Draw(im); N = s.size; w = max(1, int(round(width * s.ppm)))
        for e in bm.edges:
            if len(e.link_faces) == 2:
                if e.calc_face_angle_signed(0) < math.radians(angle): continue
            elif len(e.link_faces) != 1: continue
            else: continue
            for l in e.link_loops:
                if parts is not None and l.face[pid] not in parts: continue
                a, b = l[uv].uv, l.link_loop_next[uv].uv; dr.line([(a.x * N, N - a.y * N), (b.x * N, N - b.y * N)], fill=255, width=w)
        bm.free(); return ndi.gaussian_filter(np.asarray(im, np.float32) / 255, w * .35)
    def pmask(s, *tags):
        ids = [i for i, p in enumerate(s.sk[1]) if p.tag in tags or p.name in tags or p.proj in tags]; return np.isin(s.I, ids)
    # ------------------------------------------------------------ output
    def export(s, tex, mats=None, lod=None, name=None, quality=None, points=None, path=None):
        """tex: dict base (sRGB 0..1), orm, height or normal, emit. mats: extra glTF materials by name."""
        g = GLB(); q = dict(base=88, orm=82, normal=92, emit=88); q.update(quality or {}); m = {'name': s.name + '_skin', 'pbrMetallicRoughness': {'metallicFactor': 1, 'roughnessFactor': 1}}
        if tex.get('height') is not None: tex['normal'] = s.normal_map(tex['height'])
        for k in ('base', 'orm', 'normal', 'emit'):
            if tex.get(k) is None: continue
            im = dilate(tex[k], s.mask) if tex[k].shape[0] == s.size else tex[k]; f = tex.get(k + '_size'); ix = g.texture(im, q[k], k, f)
            if k == 'base': m['pbrMetallicRoughness']['baseColorTexture'] = {'index': ix}
            if k == 'orm': m['pbrMetallicRoughness']['metallicRoughnessTexture'] = {'index': ix}; m['occlusionTexture'] = {'index': ix}
            if k == 'normal': m['normalTexture'] = {'index': ix}
            if k == 'emit': m['emissiveTexture'] = {'index': ix}; m['emissiveFactor'] = [1, 1, 1]; m['extensions'] = {'KHR_materials_emissive_strength': {'emissiveStrength': tex.get('emit_strength', 10)}}; g.used.add('KHR_materials_emissive_strength')
        mid = {'skin': g.material(m)}
        for k, v in (mats or {}).items():
            v = dict(v); im = v.pop('image', None)
            if im is not None: v['pbrMetallicRoughness'] = dict(v['pbrMetallicRoughness'], baseColorTexture={'index': g.texture(im, 90, k)})
            mid[k] = g.material(dict(v, name=s.name + '_' + k))
        s.write(g, mid, points or {}); p = path or os.path.join(OUT, (name or s.name) + '.glb'); g.save(p); log('wrote', p, os.path.getsize(p) // 1024, 'KB', g.tris, 'triangles', len(g.j['meshes']), 'meshes'); return p
    def write(s, g, mid, points):
        """Node tree: root > named nodes (at their pivot) > quantised meshes."""
        nodes = {}
        for n, d in s.nodes.items():
            for sd in ('_r', '_l') if d['mir'] else ('',):
                f = -1 if sd == '_l' else 1; pv = d['pivot'] * [f, 1, 1]; ex = dict(d['extras'])
                if 'axis' in ex: a = np.array(ex['axis']); a = a * [1, f, f]; ex['axis'] = [round(float(v), 5) for v in (a[0], a[2], -a[1])]
                par = d['parent']; par = par + sd if par and s.nodes[par]['mir'] else par; nodes[n + sd] = dict(pivot=pv, parent=par, extras=ex, prim={})
        nodes.setdefault('body', dict(pivot=np.zeros(3), parent=None, extras={}, prim={}))
        for mat, (ob, parts) in {'skin': s.sk, **s.other}.items():
            d = s.data if mat == 'skin' and hasattr(s, 'data') else extract(ob)
            for k, p in enumerate(parts):
                t = np.nonzero(d['pid'] == k)[0]
                if not len(t): continue
                ps, nn, uv = d['pos'][t], d['nrm'][t], d['uv'][t]; mirn = p.node in s.nodes and s.nodes[p.node]['mir']
                sides = [(1, '_r'), (-1, '_l')] if p.mir else [(1, '_r' if mirn else '')]
                for nm, R in getattr(p, 'inst', None) or []: nodes[nm]['prim'].setdefault(mat, []).append(((ps @ R.T).astype(np.float32), (nn @ R.T).astype(np.float32), uv))
                for f, sd in sides:
                    nm = p.node + (sd if mirn else ''); o = slice(None) if f == 1 else [0, 2, 1]; nodes[nm]['prim'].setdefault(mat, []).append(((ps * [f, 1, 1])[:, o], (nn * [f, 1, 1])[:, o], uv[:, o]))
        root = g.node(s.name); ix = {}
        def abs_p(n): return nodes[n]['pivot']
        def make(n):
            if n in ix: return ix[n]
            d = nodes[n]; pr = d['parent']; pi = make(pr) if pr else root; t = d['pivot'] - (abs_p(pr) if pr else 0); ix[n] = g.node(n, pi, t, d['extras'])
            for mat, L in d['prim'].items(): g.mesh(n + '_' + mat, ix[n], np.concatenate([l[0] for l in L]) - d['pivot'], np.concatenate([l[1] for l in L]), np.concatenate([l[2] for l in L]), mid[mat], useuv=mat == 'skin' or mat in getattr(s, 'uvmats', ()))
            return ix[n]
        for n in nodes: make(n)
        for n, (p, *r) in points.items(): g.node(n, root, p, r[0] if r else {})
    def lod(s, T, name, tris, skip=(), size=512, points=None):
        """One plain mesh for things far away or in large numbers: both halves joined, thinned out, same picture at a smaller size."""
        d = s.data; L = s.sk[1]; pos, uv = [], []
        for k, p in enumerate(L):
            if p.tag in skip or p.name in skip: continue
            t = d['pid'] == k; pos.append(d['pos'][t]); uv.append(d['uv'][t])
            if p.mir: pos.append(d['pos'][t][:, [0, 2, 1]] * np.float32([-1, 1, 1])); uv.append(d['uv'][t][:, [0, 2, 1]])
        P, U = np.concatenate(pos), np.concatenate(uv); n = len(P); o = to_obj('lod', weld((P.reshape(-1, 3), np.arange(n * 3).reshape(-1, 3).tolist(), U.astype(float).tolist()), 1e-4)); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, tris / n); r = from_obj(o, True); bpy.data.objects.remove(o); o = to_obj('lod2', r); mark_sharp(o.data, np.array([35.]), np.zeros(len(r[1]), int)); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); e = extract(o, False); bpy.data.objects.remove(o)
        g = GLB(); f = lambda a: dilate(a, s.mask) if a.shape[0] == s.size else a; mt = {'name': name + '_skin', 'pbrMetallicRoughness': {'metallicFactor': 1, 'roughnessFactor': 1, 'baseColorTexture': {'index': g.texture(f(T['base']), 84, 'base', size)}, 'metallicRoughnessTexture': {'index': g.texture(f(T['orm']), 78, 'orm', size)}}}
        if T.get('emit') is not None: mt['emissiveTexture'] = {'index': g.texture(f(T['emit']), 84, 'emit', size // 2)}; mt['emissiveFactor'] = [1, 1, 1]; mt['extensions'] = {'KHR_materials_emissive_strength': {'emissiveStrength': T['emit_strength']}}
        i = g.material(mt); root = g.node(name); g.mesh('body', g.node('body', root), e['pos'], e['nrm'], e['uv'], i); [g.node(k, root, v[0]) for k, v in (points or {}).items()]; p = os.path.join(OUT, name + '.glb'); g.save(p); log('wrote', p, os.path.getsize(p) // 1024, 'KB', g.tris, 'triangles'); return p
    def normal_map(s, h, k=1.):
        """Height in metres -> tangent space normals, using the texel size so slopes are true."""
        m = s.mask; gx = np.zeros_like(h); gy = np.zeros_like(h); r = np.roll
        for ax, g in ((1, gx), (0, gy)):
            a, b = r(h, -1, ax), r(h, 1, ax); ma, mb = r(m, -1, ax) & (r(s.I, -1, ax) == s.I), r(m, 1, ax) & (r(s.I, 1, ax) == s.I); a = np.where(ma, a, h); b = np.where(mb, b, h); g[:] = (a - b) * np.where(ma & mb, .5, 1.) * s.ppm
        n = np.dstack([-gx * k, gy * k, np.ones_like(h)]); n /= np.linalg.norm(n, axis=-1, keepdims=True); n[~m] = [0, 0, 1]; return n * .5 + .5
    def save_final(s, mt):
        """The .blend that goes into the repository: finished mesh, compressed textures packed inside."""
        for im in bpy.data.images:
            if im.filepath.endswith('.png') and os.path.exists(bpy.path.abspath(im.filepath)): f = bpy.path.abspath(im.filepath)[:-4] + '.webp'; Image.open(bpy.path.abspath(im.filepath)).convert('RGB').resize((1024, 1024)).save(f, 'WEBP', quality=80); im.filepath = f; im.reload(); im.pack()
        ob = s.sk[0]; ob.data.materials.clear(); ob.data.materials.append(mt)
        for o in list(bpy.data.objects):
            if o.type == 'MESH' and o is not ob and o not in [v[0] for v in s.other.values()]: bpy.data.objects.remove(o)
        os.makedirs(BLEND, exist_ok=True); bpy.ops.outliner.orphans_purge(do_recursive=True); f = os.path.join(BLEND, s.name + '.blend'); bpy.ops.wm.save_as_mainfile(filepath=f, compress=True); log('blend', os.path.getsize(f) // 1024, 'KB')

def tri_area(p): return np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1) / 2
def weld(m, d=1e-5):
    o = to_obj('w', m); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=d); bm.to_mesh(o.data); bm.free(); r = from_obj(o, m[2] is not None); bpy.data.objects.remove(o); return r
def mark_sharp(me, ang, pid):
    bm = bmesh.new(); bm.from_mesh(me); bm.edges.ensure_lookup_table(); bm.faces.ensure_lookup_table(); L = np.radians(ang)
    for e in bm.edges: e.smooth = not (len(e.link_faces) == 2 and e.calc_face_angle(0) > L[pid[e.link_faces[0].index]])
    bm.to_mesh(me); bm.free()
def mirrored_copy(sk):
    """The left half and all repeated parts: they cast shadow while baking and complete the previews."""
    ob, parts = sk; me0 = ob.data; pid = np.empty(len(me0.polygons), np.int32); me0.attributes['pid'].data.foreach_get('value', pid); co = np.array([v.co[:] for v in me0.vertices]).reshape(-1, 3); uv = me0.uv_layers[0].data if me0.uv_layers else None; V, F, U, o = [], [], [], 0; by = {}
    for f in me0.polygons: by.setdefault(int(pid[f.index]), []).append(f)
    def put(k, R, flip):
        nonlocal o
        use = {}; W = []
        for f in by.get(k, []):
            q = []
            for v in f.vertices:
                if v not in use: use[v] = len(W); W.append(co[v] @ R.T)
                q.append(use[v] + o)
            u = [tuple(uv[i].uv) for i in f.loop_indices] if uv else []; F.append(q[::-1] if flip else q); U.append(u[::-1] if flip else u)
        V.extend(W); o += len(W)
    for k, p in enumerate(parts):
        if p.mir: put(k, np.diag([-1., 1, 1]), True)
        for _, R in getattr(p, 'inst', None) or []: put(k, np.array(R), False)
    r = to_obj('mir', (np.array(V) if V else np.zeros((3, 3)), F, U if uv and F else None)); r.data.polygons.foreach_set('use_smooth', [True] * len(r.data.polygons)); mark_sharp(r.data, np.array([25.]), np.zeros(len(r.data.polygons), int))
    for m in me0.materials: r.data.materials.append(m)
    return r
def unwrap(p):
    me = p.ob.data; done = p.uv and me.uv_layers
    if done and p.mat != 'skin': return
    if not me.uv_layers: me.uv_layers.new(name='uv')
    vl = bpy.context.view_layer
    if not done: [o.select_set(False) for o in bpy.data.objects]; p.ob.select_set(True); vl.objects.active = p.ob; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.01); bpy.ops.object.mode_set(mode='OBJECT')
    d = extract(p.ob, False); a = tri_area(d['pos']).sum(); b = tri_area(np.dstack([d['uv'], np.zeros(d['uv'].shape[:2])])).sum(); k = math.sqrt(a / max(b, 1e-12)); u = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', u); me.uv_layers[0].data.foreach_set('uv', u * k)
def pack(ob, margin):
    vl = bpy.context.view_layer; [o.select_set(False) for o in bpy.data.objects]; ob.hide_set(False); ob.select_set(True); vl.objects.active = ob; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=margin, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
def extract(ob, pid=True):
    me = ob.data; me.calc_loop_triangles(); n = len(me.loop_triangles); tl = np.empty(n * 3, np.int32); me.loop_triangles.foreach_get('loops', tl); tv = np.empty(n * 3, np.int32); me.loop_triangles.foreach_get('vertices', tv); tp = np.empty(n, np.int32); me.loop_triangles.foreach_get('polygon_index', tp)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); cn = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', cn); uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); r = dict(pos=co.reshape(-1, 3)[tv].reshape(-1, 3, 3), nrm=cn.reshape(-1, 3)[tl].reshape(-1, 3, 3), uv=uv.reshape(-1, 2)[tl].reshape(-1, 3, 2))
    if pid: a = np.empty(len(me.polygons), np.int32); me.attributes['pid'].data.foreach_get('value', a); r['pid'] = a[tp]
    return r

# ---------------------------------------------------------------- images
def masked_blur(a, m, s):
    w = ndi.gaussian_filter(m.astype(np.float32), s); return np.where(m, ndi.gaussian_filter(np.where(m, a, 0).astype(np.float32), s) / np.maximum(w, 1e-4), a)
def dilate(a, m, n=24):
    """Bleed chart colours outward so mip levels never pick up the background."""
    i = ndi.distance_transform_edt(~m, return_distances=False, return_indices=True); return a[tuple(i)]
def srgb(c): c = np.clip(c, 0, 1); return np.where(c <= .0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - .055)
def linear(c): c = np.asarray(c, float); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def hexc(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)
def font(px, bold=True, face=None):
    return ImageFont.truetype(face or '/usr/share/fonts/opentype/inter/' + ('InterDisplay-Bold.otf' if bold else 'Inter-Regular.otf'), max(4, int(px)))
class Sheet:
    """A drawing board in metres. Layers: line (panel gaps), tone (per panel), and any you name."""
    def __init__(s, x0, x1, y0, y1, ppm=200):
        s.x0, s.y0, s.ppm = x0, y0, ppm; s.W, s.H = int((x1 - x0) * ppm) + 1, int((y1 - y0) * ppm) + 1; s.L = {}
    def lay(s, k, mode='L', bg=0):
        if k not in s.L: im = Image.new(mode, (s.W, s.H), bg); s.L[k] = (im, ImageDraw.Draw(im))
        return s.L[k]
    def px(s, p): return ((p[0] - s.x0) * s.ppm, (p[1] - s.y0) * s.ppm)
    def line(s, pts, w=.01, v=255, k='line', close=False):
        q = [s.px(p) for p in pts]; q = q + q[:1] if close else q; s.lay(k)[1].line(q, fill=v, width=max(1, round(w * s.ppm)), joint='curve')
    def poly(s, pts, v=255, k='fill'): s.lay(k)[1].polygon([s.px(p) for p in pts], fill=v)
    def dot(s, p, r=.006, v=255, k='rivet'): x, y = s.px(p); r *= s.ppm; s.lay(k)[1].ellipse([x - r, y - r, x + r, y + r], fill=v)
    def rivets(s, a, b, step=.06, r=.005, k='rivet', v=255):
        a, b = np.array(a, float), np.array(b, float); n = max(1, int(np.linalg.norm(b - a) / step))
        for i in range(n + 1): s.dot(a + (b - a) * i / n, r, v, k)
    def saw(s, a, b, n=6, amp=.08, **k): s.line(sawline(a, b, n, amp), **k)
    def text(s, p, t, h, rot=0, v=255, k='text', bold=True, flip=False, anchor='mm', face=None):
        f = font(h * s.ppm * 1.36, bold, face); b = f.getbbox(t); im = Image.new('L', (b[2] - b[0] + 8, b[3] - b[1] + 8)); ImageDraw.Draw(im).text((4 - b[0], 4 - b[1]), t, fill=v, font=f); im = im.transpose(Image.FLIP_LEFT_RIGHT) if flip else im; im = im.rotate(rot, expand=True, resample=Image.BICUBIC); x, y = s.px(p); x -= im.width / 2; y -= im.height / 2; s.lay(k)[0].paste(v, (int(x), int(y)), im)
    def arr(s, k, blur=0): a = np.asarray(s.lay(k)[0], np.float32) / 255; return ndi.gaussian_filter(a, blur * s.ppm) if blur else a
    def panels(s, rng, k='line', thr=.4):
        """A random value for each closed panel."""
        lab, n = ndi.label(s.arr(k) < thr); v = rng.random(n + 1).astype(np.float32); v[0] = .5; t = v[lab]; return ndi.grey_closing(t, 3)
    def at(s, a, x, y, order=1): return ndi.map_coordinates(a, [(y - s.y0) * s.ppm, (x - s.x0) * s.ppm], order=order, mode='nearest').astype(np.float32)
def sawline(a, b, n=6, amp=.08):
    a, b = np.array(a, float), np.array(b, float); d = b - a; nn = np.array([-d[1], d[0]]) / np.linalg.norm(d); return [tuple(a + d * i / (2 * n) + nn * (amp if i % 2 else 0)) for i in range(2 * n + 1)]

# ---------------------------------------------------------------- GLB
class GLB:
    def __init__(s): s.j = dict(asset=dict(version='2.0', generator='SB-3D model tools'), scene=0, scenes=[dict(nodes=[0])], nodes=[], meshes=[], accessors=[], bufferViews=[], buffers=[{}], materials=[], textures=[], images=[], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497)]); s.b = bytearray(); s.used = {'KHR_mesh_quantization'}; s.tris = 0
    def view(s, data, target=None, stride=None):
        while len(s.b) % 4: s.b.append(0)
        v = dict(buffer=0, byteOffset=len(s.b), byteLength=len(data)); s.b += data
        if target: v['target'] = target
        if stride: v['byteStride'] = stride
        s.j['bufferViews'].append(v); return len(s.j['bufferViews']) - 1
    def acc(s, a, ct, typ, norm=False, target=34962, mm=False, stride=None):
        d = dict(bufferView=s.view(a.tobytes(), target, stride), componentType=ct, count=len(a), type=typ)
        if norm: d['normalized'] = True
        if mm: k = {'VEC3': 3, 'SCALAR': 1}[typ]; q = a.reshape(len(a), -1)[:, :k]; d['min'] = q.min(0).tolist(); d['max'] = q.max(0).tolist()
        s.j['accessors'].append(d); return len(s.j['accessors']) - 1
    def texture(s, im, q, kind='base', size=None, wrap=True):
        a = np.clip(im * 255 + .5, 0, 255).astype(np.uint8); i = Image.fromarray(a); 
        if size: i = i.resize((size, size), Image.LANCZOS)
        f = io.BytesIO()
        if kind == 'normal':   # colour subsampling would smear the grooves, so normals stay lossless with a coarse step
            b = np.asarray(i).astype(int).copy(); st = 6 if q < 90 else 4; b[..., :2] = np.clip(np.round((b[..., :2] - 128) / st) * st + 128, 0, 255); b[..., 2] = 255; n = (b[..., :2] - 127.5) / 127.5; b[..., 2] = np.round((np.sqrt(np.clip(1 - (n ** 2).sum(-1), 0, 1)) * .5 + .5) * 255 / 8) * 8; Image.fromarray(np.clip(b, 0, 255).astype(np.uint8)).save(f, 'WEBP', lossless=True, quality=100, method=6)
        else: i.save(f, 'WEBP', quality=q, method=6)
        s.j['images'].append(dict(bufferView=s.view(f.getvalue()), mimeType='image/webp')); s.used.add('EXT_texture_webp'); s.j['textures'].append(dict(sampler=0, extensions=dict(EXT_texture_webp=dict(source=len(s.j['images']) - 1)))); log('texture', kind, i.size, len(f.getvalue()) // 1024, 'KB'); return len(s.j['textures']) - 1
    def material(s, m): s.j['materials'].append(m); [s.used.add(e) for e in m.get('extensions', {})]; return len(s.j['materials']) - 1
    def node(s, name, parent=None, p=None, extras=None):
        n = dict(name=name)
        if p is not None and np.abs(p).max() > 1e-9: n['translation'] = [round(float(v), 6) for v in (p[0], p[2], -p[1])]
        if extras: n['extras'] = extras
        s.j['nodes'].append(n); i = len(s.j['nodes']) - 1
        if parent is not None: s.j['nodes'][parent].setdefault('children', []).append(i)
        return i
    def mesh(s, name, parent, pos, nrm, uv, mat, useuv=True, col=None):
        """16-bit positions, 8-bit normals, 16-bit UVs; welded and split so indices stay 16-bit where possible."""
        P = pos.reshape(-1, 3)[:, [0, 2, 1]] * [1, 1, -1]; N = nrm.reshape(-1, 3)[:, [0, 2, 1]] * [1, 1, -1]; lo, hi = P.min(0), P.max(0); c = (lo + hi) / 2; h = float(max((hi - lo).max() / 2, 1e-6)); q = np.round((P - c) / h * 32767).astype(np.int16); n = np.round(N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9) * 127).astype(np.int8); cols = [q, n.astype(np.int16)]
        if useuv: w = uv.reshape(-1, 2).copy(); w[:, 1] = 1 - w[:, 1]; tr = w.min() < -1e-4 or w.max() > 1.0001; w = w if tr else np.round(np.clip(w, 0, 1) * 65535); cols.append((w * (4096 if tr else 1)).astype(np.int64))
        if col is not None: cc = np.round(np.clip(col.reshape(-1, col.shape[-1]), 0, 1) * 255).astype(np.int64); cols.append(cc)
        A = np.hstack([a.astype(np.int64) for a in cols]); _, first, inv = np.unique(A, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order)); ix = rank[inv].reshape(-1, 3); first = first[order]; ix = ix[(ix[:, 0] != ix[:, 1]) & (ix[:, 1] != ix[:, 2]) & (ix[:, 0] != ix[:, 2])]; s.tris += len(ix); m = len(first)
        at = dict(POSITION=s.acc(np.c_[q[first], np.zeros(m, np.int16)].astype(np.int16), 5122, 'VEC3', True, mm=True, stride=8), NORMAL=s.acc(np.c_[n[first], np.zeros(m, np.int8)].astype(np.int8), 5120, 'VEC3', True, stride=4))
        if useuv: at['TEXCOORD_0'] = s.acc(w[first].astype(np.float32), 5126, 'VEC2') if tr else s.acc(w[first].astype(np.uint16), 5123, 'VEC2', True)
        if col is not None: a = cc[first]; a = np.c_[a, np.full((m, 4 - a.shape[1]), 255)] if a.shape[1] < 4 else a; at['COLOR_0'] = s.acc(a.astype(np.uint8), 5121, 'VEC4', True)
        idx = ix.ravel(); idx = s.acc(idx.astype(np.uint16), 5123, 'SCALAR', target=34963) if m < 65535 else s.acc(idx.astype(np.uint32), 5125, 'SCALAR', target=34963)
        s.j['meshes'].append(dict(name=name, primitives=[dict(attributes=at, indices=idx, material=mat)])); s.j['nodes'].append(dict(name=name + '_mesh', mesh=len(s.j['meshes']) - 1, translation=[float(v) for v in c], scale=[h, h, h])); s.j['nodes'][parent].setdefault('children', []).append(len(s.j['nodes']) - 1)
    def save(s, path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        while len(s.b) % 4: s.b.append(0)
        s.j['buffers'] = [dict(byteLength=len(s.b))]; s.j['extensionsUsed'] = sorted(s.used); s.j['extensionsRequired'] = [e for e in ('EXT_texture_webp', 'KHR_mesh_quantization') if e in s.used]; s.j = {k: v for k, v in s.j.items() if v != []}; js = json.dumps(s.j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
        with open(path, 'wb') as f: f.write(struct.pack('<4sIIII', b'glTF', 2, 20 + len(js) + 8 + len(s.b), len(js), 0x4E4F534A) + js + struct.pack('<II', len(s.b), 0x004E4942) + bytes(s.b))

# ---------------------------------------------------------------- preview renders
def clay(objs, cams, out, res=(720, 420), spp=20, target=(0, 0, 0), sun=(55, 0, 140), mat=None, mirror=True, sheet=2, white=.45):
    """Quick look with Cycles. cams: [(position, target, lens mm)]."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = spp; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 4; sc.render.resolution_x, sc.render.resolution_y = res; sc.view_settings.view_transform = 'AgX'; sc.render.film_transparent = False
    w = bpy.data.worlds.new('sky'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.55, .65, .8, 1); bg.inputs[1].default_value = .55
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = 3.2; l.angle = .02; lo = bpy.data.objects.new('sun', l); lo.rotation_euler = [math.radians(a) for a in sun]; sc.collection.objects.link(lo); ims = []; tmp = []
    if mat is None: mat = bpy.data.materials.new('clay'); mat.use_nodes = True; b = mat.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (white, white, white, 1); b.inputs['Roughness'].default_value = .45
    show = {sk[0] for sk in objs}
    for o in bpy.data.objects:
        if o.type == 'MESH': o.hide_render = o not in show
    for sk in objs:
        if not sk[0].data.materials: sk[0].data.materials.append(mat)
        if mirror: tmp.append(mirrored_copy(sk))
    for i, (p, t, lens) in enumerate(cams):
        c = bpy.data.cameras.new('c'); c.lens = lens; c.clip_end = 5000; c.clip_start = .01; o = bpy.data.objects.new('c', c); sc.collection.objects.link(o); o.location = p; o.rotation_euler = (Vector(t) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); sc.camera = o; f = os.path.join(WORK, f'_{os.path.basename(out)}_{i}.png'); sc.render.filepath = f; bpy.ops.render.render(write_still=True); ims.append(Image.open(f).convert('RGB'))
    k = sheet; rows = -(-len(ims) // k); S = Image.new('RGB', (res[0] * k, res[1] * rows))
    for i, im in enumerate(ims): S.paste(im, (i % k * res[0], i // k * res[1]))
    S.save(out); [bpy.data.objects.remove(o) for o in tmp]; log('render', out)

def tex_material(T, name='tex'):
    """The finished textures on a Cycles material, for previews and for the saved .blend."""
    mt = bpy.data.materials.new(name); mt.use_nodes = True; nt = mt.node_tree; b = nt.nodes['Principled BSDF']
    def img(k, a, data):
        f = os.path.join(WORK, f'{name}_{k}.png'); Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f); n = nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(f); n.image.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; return n
    nt.links.new(img('base', T['base'], 0).outputs[0], b.inputs['Base Color']); s = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(img('orm', T['orm'], 1).outputs[0], s.inputs[0]); nt.links.new(s.outputs[1], b.inputs['Roughness']); nt.links.new(s.outputs[2], b.inputs['Metallic']); n = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(img('normal', T['normal'], 1).outputs[0], n.inputs[1]); nt.links.new(n.outputs[0], b.inputs['Normal'])
    if T.get('emit') is not None: nt.links.new(img('emit', T['emit'], 0).outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = T.get('emit_strength', 10) * .3
    return mt
