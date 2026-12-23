"""From a filled Kit to a GLB: normals, baked light, quantised buffers. See kit.py."""
import json, math, struct, io, os, time
import numpy as np
from embreex.rtcore_scene import EmbreeScene
from embreex.mesh_construction import TriangleMesh
from kit import unit

def corner_normals(P, N, sm):
    """Smooth each corner over neighbours whose faces turn less than sm degrees. P (t,3,3), N (t,3) area-weighted."""
    n = unit(N); out = np.repeat(n[:, None], 3, 1)
    if sm <= 0: return out
    t = len(P); key = np.round(P.reshape(-1, 3), 3); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); order = np.argsort(inv, kind='stable'); s = inv[order]; start = np.searchsorted(s, np.arange(s[-1] + 1)); cnt = np.diff(np.append(start, len(s)))
    c = cnt[s]; off = np.concatenate([[0], np.cumsum(c)[:-1]]); i = np.repeat(np.arange(len(s)), c); j = start[s[i]] + (np.arange(c.sum()) - off[i]); a, b = order[i], order[j]; fa, fb = a // 3, b // 3
    ok = np.einsum('ij,ij->i', n[fa], n[fb]) > math.cos(math.radians(sm)); acc = np.zeros((t * 3, 3)); np.add.at(acc, a[ok], N[fb[ok]]); return unit(acc).reshape(t, 3, 3)

BOX_V = np.array([[x, y, z] for x, y in ((-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)) for z in (-.5, .5)], float)
BOX_F = np.array([[0, 2, 3, 1], [2, 4, 5, 3], [4, 6, 7, 5], [6, 0, 1, 7]])           # an open box along z: the ends are always hidden
def strut_axes(S):
    d = S['b'] - S['a']; L = np.linalg.norm(d, axis=1); z = d / L[:, None]; x = np.cross(S['up'], z)
    for alt in ([1., 0, 0], [0, 0, 1.]): bad = np.linalg.norm(x, axis=1) < 1e-3; x[bad] = np.cross(np.broadcast_to(alt, z.shape)[bad], z[bad])
    x = unit(x); return np.stack([x, np.cross(z, x), z], 2), L
def strut_tris(S):
    ax, L = strut_axes(S); V = (S['a'] + S['b'])[:, None] / 2 + np.einsum('nij,nkj->nki', ax, np.stack([S['w'], S['h'], L], 1)[:, None] * BOX_V); f = np.concatenate([BOX_F[:, [0, 1, 2]], BOX_F[:, [0, 2, 3]]]); return V[:, f].reshape(-1, 3, 3)
def quat(ax):
    """Rotation matrices (n,3,3) to xyzw."""
    m = ax; t = np.stack([1 + m[:, 0, 0] - m[:, 1, 1] - m[:, 2, 2], 1 - m[:, 0, 0] + m[:, 1, 1] - m[:, 2, 2], 1 - m[:, 0, 0] - m[:, 1, 1] + m[:, 2, 2], 1 + m[:, 0, 0] + m[:, 1, 1] + m[:, 2, 2]], 1); w = t.argmax(1); q = np.zeros((len(m), 4))
    a, b, c = m[:, 2, 1] - m[:, 1, 2], m[:, 0, 2] - m[:, 2, 0], m[:, 1, 0] - m[:, 0, 1]; d, e, f = m[:, 0, 1] + m[:, 1, 0], m[:, 0, 2] + m[:, 2, 0], m[:, 1, 2] + m[:, 2, 1]
    for i, r in enumerate([(t[:, 0], d, e, a), (d, t[:, 1], f, b), (e, f, t[:, 2], c), (a, b, c, t[:, 3])]): k = w == i; q[k] = np.stack(r, 1)[k]
    return unit(q)

class Light:
    def __init__(s, k):
        tris = [c['P'] for c in k.chunks] + [strut_tris(S) for S in k.S]; T = np.concatenate(tris); s.o = T.reshape(-1, 3).mean(0); s.sc = EmbreeScene(); s.add(T)
        done = set()                                                                 # the land around, so feet of towers darken
        for t in tris:
            for i, j in {tuple(v) for v in np.floor(t.reshape(-1, 3)[::7, [0, 2]] / 200).astype(int)} - done:
                done.add((i, j)); g = np.arange(11) * 20.; H = np.array([[max(0, k.site.h(i * 200 + a, j * 200 + b)) for b in g] for a in g]); X, Z = np.meshgrid(i * 200 + g, j * 200 + g, indexing='ij'); Q = np.stack([X, H, Z], -1); a, b, c, d = Q[:-1, :-1], Q[1:, :-1], Q[1:, 1:], Q[:-1, 1:]; s.add(np.concatenate([np.stack([a, d, c], -2).reshape(-1, 3, 3), np.stack([a, c, b], -2).reshape(-1, 3, 3)]))
    def add(s, T): TriangleMesh(s.sc, (T - s.o).reshape(-1, 3).astype(np.float32), np.arange(len(T) * 3, dtype=np.int32).reshape(-1, 3))
    def hit(s, O, D, far): return s.sc.run((O - s.o).astype(np.float32), D.astype(np.float32), dists=np.broadcast_to(far, len(O)).astype(np.float32), query='OCCLUDED') != -1
    def sky(s, O, N, n=96, far=160.):
        """Direction and share of open sky over each point."""
        i = np.arange(n); u, v = (i + .5) / n, (i * .6180339887) % 1; r = np.sqrt(1 - u * u); D = np.stack([r * np.cos(6.2832 * v), r * np.sin(6.2832 * v), u], 1)      # even over the half sphere
        x = unit(np.cross(N, np.where(np.abs(N[:, 1:2]) < .9, [[0, 1., 0]], [[1., 0, 0]]))); y = np.cross(N, x); ao, bent = np.zeros(len(O)), np.zeros_like(O)
        for a in range(0, len(O), 40000):
            q = slice(a, a + 40000); d = D[:, 0, None, None] * x[q] + D[:, 1, None, None] * y[q] + D[:, 2, None, None] * N[q]; o = np.broadcast_to(O[q], d.shape); free = ~s.hit(o.reshape(-1, 3), d.reshape(-1, 3), far).reshape(n, -1); ao[q] = (free * D[:, 2:]).sum(0) / D[:, 2].sum(); bent[q] = (free[..., None] * d).sum(0)
        return unit(bent + N * 1e-3), ao
    def lamps(s, k, part, O, N):
        G = np.zeros_like(O)
        for f in k.F:
            m = np.flatnonzero(part == f['part']);
            if not len(m): continue
            d = f['p'] - O[m]; r = np.linalg.norm(d, axis=1); l = d / np.maximum(r, .01)[:, None]; c = -(l @ f['d']); e = np.maximum(0, (l * N[m]).sum(1)) / np.maximum(r, .12 * f['reach']) ** 2 * np.clip((c - f['cos']) / ((1 - f['cos']) * .6 + 1e-6), 0, 1); w = np.flatnonzero(e * f['reach'] ** 2 > .004)
            if len(w): vis = ~s.hit(O[m[w]], l[w], r[w] - .4); G[m[w[vis]]] += e[w[vis], None] * f['c']
        return G

class Glb:
    def __init__(s): s.b = bytearray(); s.j = dict(asset=dict(version='2.0', generator='landmarks/finish.py'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[], buffers=[], textures=[], images=[], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497)], extensionsUsed=['KHR_mesh_quantization', 'EXT_texture_webp', 'EXT_mesh_gpu_instancing', 'KHR_texture_transform'], extensionsRequired=['KHR_mesh_quantization', 'EXT_texture_webp', 'EXT_mesh_gpu_instancing'])
    def view(s, raw, **a): s.b += b'\0' * (-len(s.b) % 4); s.j['bufferViews'].append(dict(buffer=0, byteOffset=len(s.b), byteLength=len(raw), **a)); s.b += raw; return len(s.j['bufferViews']) - 1
    def acc(s, A, typ, norm=False, mm=False, index=False):
        A = np.ascontiguousarray(A); n = len(A); sz = A.itemsize * (A.shape[1] if A.ndim > 1 else 1); pad = -sz % 4 if not index else 0
        if pad: A = np.concatenate([A, np.zeros((n, pad // A.itemsize), A.dtype)], 1)
        a = dict(target=34963) if index else dict(target=34962, byteStride=sz + pad); d = dict(bufferView=s.view(A.tobytes(), **a), componentType={'f4': 5126, 'u2': 5123, 'i2': 5122, 'u1': 5121, 'i1': 5120, 'u4': 5125}[A.dtype.str[1:]], count=n, type=typ)
        if norm: d['normalized'] = True
        if mm: B = A[:, :3]; d['min'], d['max'] = [float(v) for v in B.min(0)], [float(v) for v in B.max(0)]
        s.j['accessors'].append(d); return len(s.j['accessors']) - 1
    def image(s, webp): s.j['images'].append(dict(bufferView=s.view(webp), mimeType='image/webp')); s.j['textures'].append(dict(sampler=0, extensions=dict(EXT_texture_webp=dict(source=len(s.j['images']) - 1)))); return len(s.j['textures']) - 1
    def node(s, mesh, **a): s.j['meshes'].append(mesh); s.j['nodes'].append(dict(mesh=len(s.j['meshes']) - 1, **a)); s.j['scenes'][0]['nodes'].append(len(s.j['nodes']) - 1)
    def save(s, path):
        s.b += b'\0' * (-len(s.b) % 4); s.j['buffers'] = [dict(byteLength=len(s.b))]; j = json.dumps({k: v for k, v in s.j.items() if v != []}, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
        with open(path, 'wb') as f: f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(s.b)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(s.b), 0x004E4942) + s.b)
        return 28 + len(j) + len(s.b)

def four(v): return np.concatenate([v, np.full((len(v), 1), 255, v.dtype)], 1)       # instance data is read without its stride, so no padding
def q8(v): return np.clip(np.round(np.asarray(v) * 127), -127, 127).astype(np.int8)

def finish(k, path, tex, rays=96, log=print):
    """Bake and write. Returns arrays per material for the .blend file."""
    t0 = time.time(); g = Glb(); light = Light(k); ch = k.chunks
    P = np.concatenate([c['P'] for c in ch]).reshape(-1, 3); N = np.concatenate([corner_normals(c['P'], c['N'], c['sm']) for c in ch]).reshape(-1, 3); part = np.concatenate([np.full(len(c['P']) * 3, c['part']) for c in ch]); mat = np.concatenate([np.full(len(c['P']) * 3, c['mat']) for c in ch]); C = np.concatenate([c['C'] for c in ch]).reshape(-1, 3); U = np.concatenate([c['U'] for c in ch]).reshape(-1, 2); G0 = np.concatenate([np.zeros_like(c['P']) if c['G'] is None else c['G'] for c in ch]).reshape(-1, 3)
    cen = np.repeat(P.reshape(-1, 3, 3).mean(1), 3, 0); _, first, inv = np.unique(np.concatenate([np.round(P * 500), np.round(N * 40)], 1).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); cnt = np.bincount(inv); mid = np.stack([np.bincount(inv, cen[:, i]) for i in range(3)], 1) / cnt[:, None]
    O = P[first]; d = (mid - O) * .35; d *= np.minimum(1, 4 / np.maximum(np.linalg.norm(d, axis=1), 1e-6))[:, None]; O = O + d + N[first] * .06                    # look from a little inside the face: corners are often buried in the next part
    bent, ao = light.sky(O, N[first], rays); Gl = light.lamps(k, part[first], O, N[first]); bent, ao, Gl = bent[inv], ao[inv], Gl[inv] + G0
    S = {n: np.concatenate([s[n] for s in k.S]) for n in ('a', 'b', 'up', 'w', 'h', 'C', 'G')} if k.S else None
    if S:
        ax, L = strut_axes(S); sp = np.concatenate([np.full(len(s['a']), s['part']) for s in k.S]); m = (S['a'] + S['b']) / 2; B, A, SG = 0, 0, S['G'].copy()
        for i, sg in ((0, 1), (0, -1), (1, 1), (1, -1)): n = ax[:, :, i] * sg; o = m + n * ((S['w'] if i == 0 else S['h'])[:, None] / 2 + .05); b, a = light.sky(o, n, rays // 2); B = B + b * a[:, None]; A = A + a / 4; SG += light.lamps(k, sp, o, n) / 4
        B = unit(B + 1e-4)
    gmax = float(max(1e-3, np.percentile(Gl.max(1)[Gl.max(1) > 0], 99.8) if (Gl > 0).any() else 0, np.percentile(SG.max(1)[SG.max(1) > 0], 99.8) if S and (SG > 0).any() else 0)); eg = lambda v: np.round(np.sqrt(np.clip(v / gmax, 0, 1)) * 255).astype(np.uint8)      # square root: dim light keeps its steps
    tris = 0; keep = {}; tx = {}
    def material(name):
        m = k.mats[name]; pbr = dict(metallicFactor=m.get('metal', 0), roughnessFactor=m.get('rough', .8)); d = dict(name=name, pbrMetallicRoughness=pbr, extras=dict({a: m[a] for a in m if a in ('facade', 'grime', 'lum')}, glow=round(gmax, 4)))
        if m.get('double'): d['doubleSided'] = True
        if m.get('tex'):
            for slot, webp in tex[m['tex']].items(): tx.setdefault((m['tex'], slot), g.image(webp) if (m['tex'], slot) not in tx else 0)
            i = lambda slot: dict(index=tx[(m['tex'], slot)], extensions=dict(KHR_texture_transform=dict(scale=list(m['_uv'][1]), offset=list(m['_uv'][0]))))
            if 'color' in tex[m['tex']]: pbr['baseColorTexture'] = i('color')
            if 'orm' in tex[m['tex']]: pbr['metallicRoughnessTexture'] = i('orm'); pbr['metallicFactor'] = pbr['roughnessFactor'] = 1
            if 'normal' in tex[m['tex']]: d['normalTexture'] = dict(i('normal'), scale=m.get('bump', 1))
            if 'glow' in tex[m['tex']]: d['emissiveTexture'] = i('glow'); d['emissiveFactor'] = [1, 1, 1]
        g.j['materials'].append(d); return len(g.j['materials']) - 1
    for name in [m for m in k.mats if (mat == m).any()]:
        m = k.mats[name]; i = np.flatnonzero(mat == name); p = P[i]; lo = p.min(0); ext = float((p.max(0) - lo).max()); fine = ext / 65535 <= m.get('precision', .012); prim = {}
        pq = np.round((p - lo) / ext * 65535).astype(np.uint16) if fine else (p - lo).astype(np.float32); cols = [('POSITION', pq, 'VEC3', False), ('NORMAL', q8(N[i]), 'VEC3', True)]
        if m.get('tex') or m.get('facade'):
            tile = np.broadcast_to(np.asarray(m['tile'], float), 2); u = U[i] / tile
            if not m.get('nowrap'): f = np.floor(u.reshape(-1, 3, 2).min(1)); s = np.unique(np.round(f), axis=0)
            ulo = np.floor(u.min(0)); us = np.maximum(u.max(0) - ulo, 1e-3); m['_uv'] = ([float(ulo[0]), float(-ulo[1] - us[1])], [float(us[0]), float(us[1])]); cols.append(('TEXCOORD_0', np.stack([np.round((u[:, 0] - ulo[0]) / us[0] * 65535), np.round((1 - (u[:, 1] - ulo[1]) / us[1]) * 65535)], 1).astype(np.uint16), 'VEC2', True))
        cols += [('COLOR_0', np.round(np.clip(C[i], 0, 1) * 255).astype(np.uint8), 'VEC3', True), ('_BENT', np.concatenate([q8(bent[i]), q8(ao[i])[:, None]], 1), 'VEC4', True)]
        if (Gl[i] > .002 * gmax).any(): cols.append(('_GLOW', eg(Gl[i]), 'VEC3', True))
        raw = np.concatenate([np.ascontiguousarray(c[1]).view(np.uint8).reshape(len(i), -1) for c in cols], 1); raw = np.ascontiguousarray(raw).view(np.dtype((np.void, raw.shape[1]))).ravel(); _, ix, iv = np.unique(raw, return_index=True, return_inverse=True); iv = iv.ravel(); o = np.argsort(ix); rk = np.empty(len(o), int); rk[o] = np.arange(len(o)); ix, iv = ix[o], rk[iv]
        t = iv.reshape(-1, 3); t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]; at = {n: g.acc(a[ix], ty, nm, mm=n == 'POSITION') for n, a, ty, nm in cols}
        g.node(dict(name=name, primitives=[dict(attributes=at, indices=g.acc(t.ravel().astype(np.uint16 if len(ix) < 65536 else np.uint32), 'SCALAR', index=True), material=material(name))]), name=name, translation=[float(v) for v in lo], **(dict(scale=[ext / 65535] * 3) if fine else {}))
        tris += len(t); log(f'   {name:12s} {len(t):7d} tris {len(ix):7d} verts  {"u16" if fine else "f32"}  {sum(c[1][:1].nbytes + 3 & ~3 for c in cols) * len(ix) // 1024} KB'); keep[name] = dict(P=P[i], N=N[i], C=C[i], U=U[i], G=Gl[i], ao=ao[i])
    if S:
        q = quat(ax); c = (S['a'] + S['b']) / 2; n = len(c); f = BOX_F; V = BOX_V[f].reshape(-1, 3); nn = np.repeat(np.array([[0, -1, 0], [1, 0, 0], [0, 1, 0], [-1, 0, 0]]), 4, 0); ii = np.arange(16).reshape(-1, 4); mesh = dict(attributes=dict(POSITION=g.acc(V.astype(np.float32), 'VEC3', mm=True), NORMAL=g.acc(q8(nn), 'VEC3', True)), indices=g.acc(np.concatenate([ii[:, [0, 1, 2]], ii[:, [0, 2, 3]]]).ravel().astype(np.uint16), 'SCALAR', index=True), material=material('strut'))
        inst = dict(TRANSLATION=g.acc(c.astype(np.float32), 'VEC3'), ROTATION=g.acc(np.round(q * 32767).astype(np.int16), 'VEC4', True), SCALE=g.acc(np.stack([S['w'], S['h'], L], 1).astype(np.float32), 'VEC3'), _COLOR_0=g.acc(four(np.round(np.clip(S['C'], 0, 1) * 255).astype(np.uint8)), 'VEC4', True), _BENT=g.acc(np.concatenate([q8(B), q8(A)[:, None]], 1), 'VEC4', True), _GLOW=g.acc(four(eg(SG)), 'VEC4', True))
        g.node(dict(name='strut', primitives=[mesh]), name='strut', extensions=dict(EXT_mesh_gpu_instancing=dict(attributes=inst))); tris += n * 8; log(f'   strut        {n * 8:7d} tris {n:7d} members  {n * 48 // 1024} KB'); keep['strut'] = dict(P=strut_tris(S).reshape(-1, 3), C=np.repeat(S['C'], 24, 0), G=np.repeat(SG, 24, 0))
    if k.L:
        L_ = np.concatenate(k.L); mat_ = len(g.j['materials']); g.j['materials'].append(dict(name='lamp')); g.node(dict(name='lamp', primitives=[dict(mode=0, attributes=dict(POSITION=g.acc(L_[:, :3].astype(np.float32), 'VEC3', mm=True), COLOR_0=g.acc(np.round(np.clip(L_[:, 3:6], 0, 1) * 255).astype(np.uint8), 'VEC3', True), _LAMP=g.acc(L_[:, 6:].astype(np.float32), 'VEC4')), material=mat_)]), name='lamp'); log(f'   lamp         {len(L_)} lights'); keep['lamp'] = L_
    for n, p in k.points.items(): g.j['nodes'].append(dict(name=n, translation=p)); g.j['scenes'][0]['nodes'].append(len(g.j['nodes']) - 1)
    g.j['scenes'][0]['extras'] = dict(collide=k.collide, bridges=k.bridges, sites=k.sites); size = g.save(path); log(f'{k.city}: {tris} tris, {len(g.j["meshes"])} draw calls, {size / 1e6:.2f} MB, textures {sum(len(w) for (a, b) in tx for w in [tex[a][b]]) / 1e3:.0f} KB, {time.time() - t0:.0f} s'); return keep
