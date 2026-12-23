"""Coastlines for the campaign globe:  python land.py <land-50m.json from npm world-atlas (Natural Earth, public domain)> <out.json>
Rings as flat lists of hundredths of a degree, first point absolute, then differences."""
import json, sys
from shapely.geometry import Polygon
t = json.load(open(sys.argv[1])); sx, sy = t['transform']['scale']; tx, ty = t['transform']['translate']; arcs = []
for a in t['arcs']:
    x = y = 0; p = []
    for dx, dy in a: x += dx; y += dy; p.append((x * sx + tx, y * sy + ty))
    arcs.append(p)
ring = lambda ids: [q for k, i in enumerate(ids) for q in (arcs[i] if i >= 0 else arcs[~i][::-1])[1 if k else 0:]]
out = []; n = 0
for g in t['objects']['land']['geometries']:
    for poly in g['arcs'] if g['type'] == 'MultiPolygon' else [g['arcs']]:
        for k, r in enumerate(poly):
            p = Polygon(ring(r))
            if p.area < (.12 if k == 0 else .5): continue
            c = list(p.simplify(.11).exterior.coords)
            if len(c) < 4: continue
            x = y = 0; f = []
            for a, b in c: X, Y = round(a * 100), round(b * 100); f += [X - x, Y - y]; x, y = X, Y
            out.append(f); n += len(c)
json.dump(out, open(sys.argv[2], 'w'), separators=(',', ':')); print(len(out), 'rings', n, 'points')
