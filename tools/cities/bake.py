"""Turn raw map tiles into the compact files the game loads.

  python bake.py <cache dir> <assets/cities> [city ...]

Per city:  <name>.bin.gz   building footprints + heights, roads, bridges, piers, parks, water
           <name>-h.webp   height map (16 bit in R,G), sea floor included
           <name>-a.webp   land cover: R built-up, G grass, B woodland
"""
import sys, os, gzip, json, struct, math
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
import mapbox_vector_tile as mvt
from shapely.geometry import shape, box, Polygon, LineString, MultiPolygon, Point
from shapely.ops import unary_union, linemerge
from shapely import make_valid
from cities import CITIES, WORLD, merc, scale, outer, core

CACHE, OUT = sys.argv[1], sys.argv[2]; N = 2048; HMIN, HMAX = -220.0, 3000.0
# Hand-made models stand here instead of the map's plain boxes: name, lat, lon, clear radius (m)
LANDMARKS = {
    'sydney': [('opera', -33.85680, 151.21530, 105), ('tower', -33.87045, 151.20890, 22)],
    'melbourne': [('mcg', -37.81998, 144.98340, 135), ('spire', -37.82150, 144.96850, 26), ('eureka', -37.82155, 144.96450, 24)],
    'sanfrancisco': [('transamerica', 37.79516, -122.40279, 30), ('salesforce', 37.78975, -122.39690, 30), ('sutro', 37.75525, -122.45285, 30), ('coit', 37.80238, -122.40582, 12)],
    'newyork': [('liberty', 40.68925, -74.04450, 60), ('empire', 40.74844, -73.98566, 46), ('chrysler', 40.75162, -73.97548, 32), ('wtc', 40.71274, -74.01338, 38)],
}

def decode(z, x, y):
    b = open(f'{CACHE}/v_{z}_{x}_{y}.pbf', 'rb').read()
    return mvt.decode(gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b, default_options={'y_coord_down': True})

class City:
    def __init__(s, name):
        s.name = name; c = CITIES[name]; s.cx, s.cy = merc(c['lat'], c['lon']); s.k = scale(name)
    def local(s, lat, lon): x, y = merc(lat, lon); return (x - s.cx) * s.k, (y - s.cy) * s.k
    def geoms(s, z, x, y, layer, keep=lambda p: True, clip=True):
        t = decode(z, x, y).get(layer);
        if not t: return
        e, n = t['extent'], 2 ** z; ox, oy, q = (x / n - s.cx) * s.k, (y / n - s.cy) * s.k, s.k / n / e; bx = box(ox, oy, ox + e * q, oy + e * q)
        def tr(c): return [tr(i) for i in c] if isinstance(c[0], (list, tuple)) else (ox + c[0] * q, oy + c[1] * q)
        for f in t['features']:
            if not keep(f['properties']): continue
            g = shape(dict(type=f['geometry']['type'], coordinates=tr(f['geometry']['coordinates'])))
            for p in getattr(g, 'geoms', [g]):
                if p.geom_type == 'Polygon':
                    if not p.is_valid: p = make_valid(p)
                    if clip: p = p.intersection(bx)
                elif clip: p = p.intersection(bx)
                for r in getattr(p, 'geoms', [p]):
                    if not r.is_empty: yield r, f['properties']

    def raster(s, geoms, ss=1):
        n = N * ss; im = Image.new('L', (n, n)); d = ImageDraw.Draw(im); f = lambda r: [((a / WORLD + .5) * n, (b / WORLD + .5) * n) for a, b in r.coords]
        for g in geoms:
            for p in getattr(g, 'geoms', [g]):
                if p.geom_type == 'Polygon' and p.area > 1:
                    d.polygon(f(p.exterior), fill=255)
                    for i in p.interiors: d.polygon(f(i), fill=0)
        return np.asarray(im.resize((N, N), Image.BOX) if ss > 1 else im, np.float32) / 255

    def relief(s):
        o = outer(s.name, 11); xs = sorted({t[1] for t in o}); ys = sorted({t[2] for t in o}); M = np.zeros((len(ys) * 256, len(xs) * 256), np.float32)
        for z, x, y in o:
            a = np.asarray(Image.open(f'{CACHE}/e_{z}_{x}_{y}.png').convert('RGB'), np.float32); M[ys.index(y) * 256:][:256, xs.index(x) * 256:][:, :256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
        if CITIES[s.name]['lat'] < 0: M = nd.gaussian_filter(nd.grey_opening(M, 5), 1.2)     # radar heights see rooftops: shave them off
        g = (np.arange(N) + .5) / N - .5; u = ((s.cx + g * WORLD / s.k) * 2048 - xs[0]) * 256 - .5; v = ((s.cy + g * WORLD / s.k) * 2048 - ys[0]) * 256 - .5
        return nd.map_coordinates(M, np.meshgrid(v, u, indexing='ij'), order=3, mode='nearest')

    def bake(s):
        cz = core(s.name); a, b, c, d = CITIES[s.name]['core']; n = 2 ** 14
        s.core = box(*[((v / n) - o) * s.k for v, o in ((a, s.cx), (c, s.cy), (b + 1, s.cx), (d + 1, s.cy))]); ot = [t for t in outer(s.name, 11)]
        sea = lambda p: p.get('brunnel') != 'tunnel' and not p.get('intermittent')
        fine = [g for t in cz for g, _ in s.geoms(*t, 'water', sea) if g.area > 400]; far = [g for t in ot for g, _ in s.geoms(*t, 'water', sea)]
        w = s.raster(far, 2); wf = s.raster(fine, 2); cm = s.raster([s.core.buffer(-15)]); w = w * (1 - cm) + wf * cm
        gx = np.abs((np.arange(N) + .5) / N - .5) * WORLD; edge = WORLD / 2 - np.maximum(gx[None], gx[:, None]); rough = sum(nd.zoom(np.random.default_rng(7 + k).random((k, k)), N / k, order=3)[:N, :N] / (i + 1) for i, k in enumerate((14, 40, 110))) / 1.83
        w = np.maximum(w, (edge < 600 + 2600 * rough).astype(np.float32)); land = w < .5
        H = s.relief(); H = np.where(land, np.maximum(H, 2.2), H); shore = nd.distance_transform_edt(~land) * WORLD / N; inland = nd.distance_transform_edt(land) * WORLD / N
        bed = -np.clip(3 + shore * .045, 4, 60); near = nd.distance_transform_edt(~land, return_indices=True)[1]
        H = np.where(land, np.minimum(H, 2.2 + inland * 1.6), np.where(shore < 45, np.minimum(H[near[0], near[1]], 6), bed))    # a lip past the waterline; the crisp edge is cut in the shader
        H = np.where(land & (w > .02), np.minimum(H, 3), H); s.H = H
        v = np.clip((H - HMIN) / (HMAX - HMIN) * 65535, 0, 65535).astype(np.uint16); Image.fromarray(np.dstack([v >> 8, v & 255, np.zeros_like(v)]).astype(np.uint8)).save(f'{OUT}/{s.name}-h.webp', lossless=True, quality=100, method=6, exact=True)

        green = {'grass', 'park', 'pitch', 'cemetery', 'golf_course', 'zoo', 'recreation_ground', 'garden'}
        grass = [g for t in ot for g, _ in s.geoms(*t, 'landcover', lambda p: p.get('class') == 'grass')] + [g for t in ot for g, _ in s.geoms(*t, 'park')] + [g for t in cz for g, _ in s.geoms(*t, 'landcover', lambda p: p.get('class') == 'grass')]
        wood = [g for t in ot + cz for g, _ in s.geoms(*t, 'landcover', lambda p: p.get('class') == 'wood')]
        urban = [g for t in ot + cz for g, _ in s.geoms(*t, 'landuse', lambda p: p.get('class') in ('residential', 'commercial', 'industrial', 'retail', 'suburb', 'neighbourhood', 'quarter'))]
        aux = [nd.gaussian_filter(x, .7) for x in (s.raster(urban), s.raster(grass, 2), s.raster(wood, 2))]; aux[0] = np.where(s.raster([s.core]) > .5, 1, aux[0])
        Image.fromarray((np.dstack(aux) * 255).astype(np.uint8)).save(f'{OUT}/{s.name}-a.webp', quality=82, method=6)
        gp = [g for t in cz for g, p in s.geoms(*t, 'landcover', lambda p: p.get('class') in ('grass', 'wood'))] + [g for t in cz for g, _ in s.geoms(*t, 'landuse', lambda p: p.get('class') in green)]

        B = s.buildings(cz); R, br = s.roads(cz); P = s.piers(cz)
        s.write(B + P, R, br, s.polys(unary_union(fine), 1.2, 300), s.polys(unary_union([g.buffer(0) for g in gp]), 2, 250))

    def g(s, x, z):
        u, v = (x / WORLD + .5) * N - .5, (z / WORLD + .5) * N - .5; i, j = int(u), int(v); f, h = u - i, v - j; H = s.H
        return (H[j, i] * (1 - f) + H[j, i + 1] * f) * (1 - h) + (H[j + 1, i] * (1 - f) + H[j + 1, i + 1] * f) * h
    def polys(s, g, tol, amin): return [p for p in getattr(g.simplify(tol), 'geoms', [g]) if p.geom_type == 'Polygon' and p.area > amin]

    def buildings(s, cz):
        lm = unary_union([Point(*s.local(a, o)).buffer(r) for _, a, o, r in LANDMARKS[s.name]]); out = []; raw = 0
        for t in cz:
            groups = {}
            for p, q in s.geoms(*t, 'building', lambda p: not p.get('hide_3d')):
                if p.geom_type != 'Polygon' or p.area < 24: continue
                h, m = q.get('render_height') or 5, q.get('render_min_height') or 0; raw += 1; c = p.representative_point()
                if h < 2.5 or h <= m or lm.contains(c): continue
                if h <= 5 and m == 0: h = 5 + 2.2 * ((int(c.x * 7 + c.y * 13)) % 3) + min(9, p.area ** .5 * .12)
                hb = round(h / 3) * 3 if h < 13 else round(h / 4) * 4 if h < 45 else h
                groups.setdefault((hb, round(m), round(s.g(c.x, c.y) / 5)), []).append(p)
            for (h, m, _), ps in groups.items():
                u = unary_union([p.buffer(.7, join_style=2) for p in ps]).buffer(-.7, join_style=2) if h < 60 else unary_union(ps)
                for p in getattr(u, 'geoms', [u]):
                    q = p.simplify(1.3 if h < 60 else .6);
                    if q.geom_type != 'Polygon' or q.is_empty or q.area < 30: continue
                    q = Polygon(q.exterior, [i for i in q.interiors if Polygon(i).area > 90]); zs = [s.g(*c) for c in q.exterior.coords]; lo, mid = min(zs), sorted(zs)[len(zs) // 2]
                    area = q.area; slim = h / max(8, area ** .5); style = 2 if h > 150 else 1 if h > 55 and (int(area) % 5) < 3 else 3 if area > 5000 and h < 22 else 0
                    out.append((q, (lo - 2) if m < 1 else mid + m, mid + h, style))
        print(s.name, 'buildings', raw, '->', len(out), 'verts', sum(len(q.exterior.coords) for q, *_ in out), 'tallest', max(o[2] for o in out)); return out

    def piers(s, cz):
        g = [p.buffer(4 if p.geom_type != 'Polygon' else 0, cap_style=2) for t in cz for p, _ in s.geoms(*t, 'transportation', lambda p: p.get('class') == 'pier')]
        return [(q, -3, 2.6, 4) for q in s.polys(unary_union(g), 1, 120)] if g else []

    def roads(s, cz):
        W = dict(motorway=3, trunk=3, primary=2, secondary=2, tertiary=1, minor=1, busway=1, rail=4, transit=4); R = {}; br = []
        ws = unary_union([g for t in cz for g, _ in s.geoms(*t, 'water') if g.area > 400])
        for t in cz:
            for g, p in s.geoms(*t, 'transportation', lambda p: p.get('class') in W and p.get('brunnel') != 'tunnel'):
                if 'Line' not in g.geom_type: continue
                (R if p.get('brunnel') != 'bridge' else R.setdefault('b', {})).setdefault(W[p['class']], []).append(g)
        def lines(gs, tol):
            m = linemerge(gs) if len(gs) > 1 else gs[0]
            return [l.simplify(tol) for l in getattr(m, 'geoms', [m]) if l.length > 15]
        bridges = R.pop('b', {}); out = [(k, l) for k, gs in R.items() for l in lines(gs, 1.5)]
        for k, gs in bridges.items():
            for l in lines(gs, 2):
                if l.length > 60 and l.intersection(ws).length > 40: br.append((k, l))
                else: out.append((k, l))
        print('   roads', len(out), 'bridges over water', len(br)); return out, br

    def write(s, B, R, br, water, green):
        q = lambda v: int(round(v * 4)); arr = {}
        hd, rn, pt = [], [], []
        def ring(r, drop=1):
            c = [(q(x), q(y)) for x, y in r.coords]; c = c[:-1] if drop and c[0] == c[-1] else c; rn.append(len(c)); l = (0, 0)
            for p in c: pt.extend((p[0] - l[0], p[1] - l[1])); l = p
        B.sort(key=lambda b: (int((b[0].centroid.y + 20480) // 1024), int((b[0].centroid.x + 20480) // 1024)))
        for p, lo, hi, st in B:
            p = Polygon(p.exterior.coords if p.exterior.is_ccw else p.exterior.coords[::-1], [i.coords[::-1] if i.is_ccw else i.coords for i in p.interiors]); hd.extend((int(lo * 10), int(hi * 10), st, 1 + len(p.interiors))); ring(p.exterior)
            for i in p.interiors: ring(i)
        def pack(name, h, n, t): arr[name + 'H'] = np.array(h, '<i2'); arr[name + 'N'] = np.array(n, '<u2'); arr[name + 'P'] = np.array(t, '<i4') if any(abs(v) > 32767 for v in t) else np.array(t, '<i2')
        pack('b', hd, rn, pt); hd, rn, pt = [], [], []
        for k, l in R: hd.append(k); ring(l, 0)
        pack('r', hd, rn, pt); hd, rn, pt = [], [], []
        for k, l in br: hd.append(k); ring(l, 0)
        pack('g', hd, rn, pt)
        for name, ps in (('w', water), ('p', green)):
            hd, rn, pt = [], [], []
            for p in ps:
                hd.append(1 + len(p.interiors)); ring(p.exterior)
                for i in p.interiors: ring(i)
            pack(name, hd, rn, pt)
        meta = dict(name=s.name, core=[round(v, 1) for v in s.core.bounds], landmarks={n: [round(v, 1) for v in s.local(a, o)] for n, a, o, _ in LANDMARKS[s.name]}, arrays={}); blob = b''
        for k, v in arr.items(): meta['arrays'][k] = [v.dtype.str[1:], len(blob), len(v)]; blob += v.tobytes() + b'\0' * (-len(v.tobytes()) % 4)
        j = json.dumps(meta).encode(); j += b' ' * (-len(j) % 4); z = gzip.compress(struct.pack('<I', len(j)) + j + blob, 9, mtime=0); open(f'{OUT}/{s.name}.bin.gz', 'wb').write(z); print('  ', s.name, len(blob) // 1024, 'KB raw', len(z) // 1024, 'KB packed')

os.makedirs(OUT, exist_ok=True)
for n in sys.argv[3:] or CITIES: City(n).bake()
