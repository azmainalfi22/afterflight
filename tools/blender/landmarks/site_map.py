"""Where things stand: city-local metres, ground heights and the baked map, read from assets/cities."""
import sys, os, gzip, json, struct, math
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); V2 = os.path.normpath(os.path.join(HERE, '..', '..', '..'))
sys.path.insert(0, os.path.join(V2, 'tools', 'cities'))
from cities import CITIES, WORLD, merc, scale
HMIN, HMAX = -220.0, 3000.0        # same decoding as src/engine/terrain.js

class Site:
    def __init__(s, city):
        s.city = city; c = CITIES[city]; s.cx, s.cy = merc(c['lat'], c['lon']); s.k = scale(city)
        a = np.asarray(Image.open(f'{V2}/assets/cities/{city}-h.webp').convert('RGB'), np.float32)
        s.H = HMIN + (a[..., 0] * 256 + a[..., 1]) * (HMAX - HMIN) / 65535
    def at(s, lat, lon):
        """Latitude, longitude to local metres (x east, z south)."""
        x, y = merc(lat, lon); return (x - s.cx) * s.k, (y - s.cy) * s.k
    def h(s, x, z):
        """Height of the land there; below zero on the sea bed."""
        N = s.H.shape[0]; u, v = (x / WORLD + .5) * N - .5, (z / WORLD + .5) * N - .5; i, j = int(math.floor(u)), int(math.floor(v)); f, g = u - i, v - j; H = s.H
        return float((H[j, i] * (1 - f) + H[j, i + 1] * f) * (1 - g) + (H[j + 1, i] * (1 - f) + H[j + 1, i + 1] * f) * g)
    def map(s):
        """The baked map: dict of layers, each a list of (header, [rings])."""
        b = gzip.open(f'{V2}/assets/cities/{s.city}.bin.gz').read(); n = struct.unpack('<I', b[:4])[0]; m = json.loads(b[4:4 + n]); o = 4 + n; A = {}
        for k, (t, off, cnt) in m['arrays'].items(): A[k] = np.frombuffer(b, '<' + t, cnt, o + off)
        out = {}
        for L, w in (('b', 4), ('r', 1), ('g', 1), ('w', 1), ('p', 1)):
            hd, rn, pt = A[L + 'H'].astype(int), A[L + 'N'].astype(int), A[L + 'P'].astype(np.int64).reshape(-1, 2) / 4; res = []; r = p = 0
            for i in range(len(hd) // w):
                h = hd[i * w:i * w + w]; k = h[3] if L == 'b' else h[0] if L in 'wp' else 1; rings = []
                for _ in range(k): rings.append(np.cumsum(pt[p:p + rn[r]], 0)); p += rn[r]; r += 1
                res.append((tuple(h), rings))
            out[L] = res
        s.meta = m; return out
    def land(s, x0, z0, x1, z1):
        """The shoreline as the map draws it: dry ground inside a rectangle, largest piece first (shapely polygon)."""
        import shapely; s._m = getattr(s, '_m', None) or s.map(); w = shapely.unary_union([shapely.Polygon(r[0], r[1:]).buffer(0) for _, r in s._m['w']]); g = shapely.box(x0, z0, x1, z1).difference(w); return max(getattr(g, 'geoms', [g]), key=lambda p: p.area)
