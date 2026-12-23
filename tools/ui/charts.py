"""Printed charts for the menus and the cockpit's moving map, made from the same baked data the world is built from.

  python charts.py <assets dir>

assets/ui/chart-<city>.webp   the middle of the city, where every building is known, in the style of a pilot's paper chart
assets/ui/map-<region>.webp   all 41 km of a region in dark colours, for the cockpit display
"""
import sys, gzip, json, struct
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from concurrent.futures import ProcessPoolExecutor

A = sys.argv[1]; WORLD = 40960.0; N = 2048; SS, MPP = 2, 8.0
hexa = lambda s: np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)], np.float32)

def height(path):
    a = np.asarray(Image.open(path).convert('RGB'), np.float32); return -220 + (a[..., 0] * 256 + a[..., 1]) * 3220 / 65535

def vectors(city):
    b = gzip.decompress(open(f'{A}/cities/{city}.bin.gz', 'rb').read()); n = struct.unpack('<I', b[:4])[0]; m = json.loads(b[4:4 + n]); o = 4 + n
    arr = {k: np.frombuffer(b, '<' + t, c, o + off) for k, (t, off, c) in m['arrays'].items()}
    def rings(k):
        p = arr[k + 'P'].reshape(-1, 2).astype(np.int64); i = 0; out = []
        for c in arr[k + 'N'].tolist(): out.append(np.cumsum(p[i:i + c], 0) / 4.0); i += c
        return out
    def polys(k):      # outline first, then its holes
        r = rings(k); h = arr[k + 'H']; cnt = h.reshape(-1, 4)[:, 3] if k == 'b' else h; i = 0; out = []
        for c in cnt.tolist(): out.append(r[i:i + c]); i += c
        return out
    return m, polys, [(int(k), r) for k, r in zip(arr['rH'], rings('r'))], [(int(k), r) for k, r in zip(arr['gH'], rings('g'))]

def tint(H, stops):
    xs = [s[0] for s in stops]; cs = np.stack([hexa(s[1]) for s in stops]); return np.dstack([np.interp(H, xs, cs[:, i]) for i in range(3)])

def shade(H, px, k):      # light from the north-west, as on every printed map
    gy, gx = np.gradient(nd.gaussian_filter(np.maximum(H, 0), 1), px); return np.clip(1 + (gx + gy) * k, .72, 1.18)[..., None]

def chart(city):
    m, polys, roads, bridges = vectors(city); x0, z0, x1, z1 = m['core']; cx, cz = (x0 + x1) / 2, (z0 + z1) / 2; CW, CH = int((x1 - x0 - 260) / MPP), int((z1 - z0 - 260) / MPP); W, Hh = CW * SS, CH * SS; q = MPP / SS
    gx = cx + (np.arange(W) + .5 - W / 2) * q; gz = cz + (np.arange(Hh) + .5 - Hh / 2) * q; u = (gx / WORLD + .5) * N - .5; v = (gz / WORLD + .5) * N - .5
    G = np.meshgrid(v, u, indexing='ij'); H = nd.map_coordinates(height(f'{A}/cities/{city}-h.webp'), G, order=1, mode='nearest'); a = np.asarray(Image.open(f'{A}/cities/{city}-a.webp').convert('RGB'), np.float32) / 255; urb, _, wood = [nd.map_coordinates(a[..., i], G, order=1, mode='nearest')[..., None] for i in range(3)]
    px = lambda r: [((x - cx) / q + W / 2, (z - cz) / q + Hh / 2) for x, z in r]
    def mask(k):
        im = Image.new('L', (W, Hh)); d = ImageDraw.Draw(im)
        for p in polys(k):
            d.polygon(px(p[0]), fill=255)
            for h in p[1:]: d.polygon(px(h), fill=0)
        return np.asarray(im, np.float32) / 255
    core = ((gx[None] > x0) & (gx[None] < x1) & (gz[:, None] > z0) & (gz[:, None] < z1)); water = np.where(core, mask('w'), H < .5)
    col = tint(nd.gaussian_filter(H, 3), [(0, '#dfe8c6'), (40, '#d6e0b0'), (90, '#e6deac'), (180, '#e6cd94'), (320, '#d9b27a'), (600, '#c48f5a')]); col = col * (1 - .16 * wood) + hexa('#a9c48e') * .16 * wood; ur = np.clip(urb * 1.1, 0, 1) * .5; col = col * (1 - ur) + hexa('#f8eda6') * ur
    parks = mask('p')[..., None] * .55; col = col * (1 - parks) + hexa('#bcd49a') * parks; col *= shade(H, q, .55)
    b = mask('b')[..., None] * .42; col = col * (1 - b) + hexa('#d2b45c') * b
    lv = np.floor(np.maximum(nd.gaussian_filter(H, 5), 0) / 25); e = ((lv != np.roll(lv, 1, 0)) | (lv != np.roll(lv, 1, 1)))[..., None] * .3 * (H > 12)[..., None]; col = col * (1 - e) + hexa('#a8703c') * e
    far = nd.distance_transform_edt(water > .5) * q; sea = tint(far, [(0, '#e4f1f4'), (120, '#cfe5ec'), (500, '#bcdae6'), (1600, '#aed0e0')])
    for k, w in ((60, .5), (140, .34), (250, .2)):      # water lines along the shore, the engraver's way
        l = (np.abs(far - k) < q * .55)[..., None] * w; sea = sea * (1 - l) + hexa('#6fa3bf') * l
    col = np.where((water > .5)[..., None], sea, col); im = Image.fromarray(np.clip(col, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(im)
    st = {1: ('#b49a62', 1), 2: ('#8d6b3e', 3), 3: ('#6b4a2e', 5), 4: ('#4c4a48', 2)}
    for want in (1, 4, 2, 3):
        for k, r in roads:
            if k == want and len(r) > 1: d.line(px(r), fill=st[k][0], width=st[k][1], joint='curve')
    ed = (water > .5) ^ nd.binary_erosion(water > .5, iterations=2); arr = np.asarray(im, np.float32).copy(); arr[ed] = hexa('#2f628f'); im = Image.fromarray(arr.astype(np.uint8)); d = ImageDraw.Draw(im)
    for k, r in bridges: d.line(px(r), fill='#3a2c22', width=8 if k > 1 else 5); d.line(px(r), fill='#f4ead0', width=3 if k > 1 else 1)
    im.resize((CW, CH), Image.LANCZOS).save(f'{A}/ui/chart-{city}.webp', quality=74, method=6); return dict(cx=round(cx), cz=round(cz), w=CW * MPP, h=CH * MPP, landmarks=m['landmarks'])

def moving(name, n=1024):
    city = name != 'spine'; H = height(f'{A}/cities/{name}-h.webp' if city else f'{A}/terrain/height.webp'); z = nd.zoom(H, n / N, order=1); water = z < .5
    col = tint(z, [(0, '#1f3a2c'), (120, '#2c4a30'), (400, '#4b5232'), (900, '#6d5f3c'), (1600, '#8f8468'), (2300, '#c9cdca')]) * shade(z, WORLD / n, 1.1)
    if city:
        a = np.asarray(Image.open(f'{A}/cities/{name}-a.webp').convert('RGB').resize((n, n), Image.BOX), np.float32) / 255; u = a[..., :1] * .7; col = col * (1 - u) + hexa('#5b5a45') * u
    far = nd.distance_transform_edt(water) * WORLD / n; col = np.where(water[..., None], tint(far, [(0, '#12384a'), (600, '#0d2c3d'), (4000, '#0a2231')]), col); ed = water ^ nd.binary_dilation(water, iterations=1); col[ed] = hexa('#63b7c4'); im = Image.fromarray(np.clip(col, 0, 255).astype(np.uint8))
    if city:
        _, _, roads, bridges = vectors(name); im = im.resize((n * 2, n * 2), Image.BICUBIC); d = ImageDraw.Draw(im); px = lambda r: [((x / WORLD + .5) * n * 2, (y / WORLD + .5) * n * 2) for x, y in r]
        for k, r in roads:
            if k in (2, 3): d.line(px(r), fill='#a9a27c' if k == 3 else '#7d7b60', width=2)
        for k, r in bridges: d.line(px(r), fill='#d9d2a4', width=3)
        im = im.resize((n, n), Image.LANCZOS)
    im.save(f'{A}/ui/map-{name}.webp', quality=72, method=6)

def one(c): moving(c); return c, chart(c) if c != 'spine' else None
if __name__ == '__main__':
    with ProcessPoolExecutor(3) as p: meta = dict(p.map(one, ('sydney', 'melbourne', 'sanfrancisco', 'newyork', 'spine')))
    meta.pop('spine'); json.dump(meta, open(f'{A}/ui/charts.json', 'w'), separators=(',', ':')); print(meta)
