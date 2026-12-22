"""Download the map tiles the cities are built from (once; results are baked into assets/cities).

  python fetch.py <cache dir>

Streets, buildings, water: (c) OpenStreetMap contributors, via OpenFreeMap / OpenMapTiles.
Elevation: Terrain Tiles on AWS (terrarium encoding).
"""
import sys, os, json, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from cities import CITIES, outer, core

out = sys.argv[1]; os.makedirs(out, exist_ok=True)
def get(url):
    for k in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'city-tile-bake/1.0'}), timeout=40) as r: return r.read()
        except Exception as e:
            err = e; time.sleep(1.5 * 2 ** k)
    raise SystemExit(f'{url}: {err}')

tpl = json.loads(get('https://tiles.openfreemap.org/planet'))['tiles'][0]
assert tpl.startswith('https://tiles.openfreemap.org/')
jobs = {'v_0_0_0.pbf': tpl.format(z=0, x=0, y=0)}
for c in CITIES:
    for z, x, y in core(c) + outer(c, 11): jobs[f'v_{z}_{x}_{y}.pbf'] = tpl.format(z=z, x=x, y=y)
    for z, x, y in outer(c, 11): jobs[f'e_{z}_{x}_{y}.png'] = f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
todo = {k: u for k, u in jobs.items() if not os.path.exists(os.path.join(out, k))}
print(len(jobs), 'files,', len(todo), 'to fetch')
def one(kv):
    b = get(kv[1]); p = os.path.join(out, kv[0]); open(p + '.part', 'wb').write(b); os.replace(p + '.part', p); return len(b)
with ThreadPoolExecutor(6) as ex: print('MB', round(sum(ex.map(one, todo.items())) / 1e6, 1))
