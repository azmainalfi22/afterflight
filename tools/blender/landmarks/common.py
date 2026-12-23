"""Materials shared by the cities, and the build / preview entry point."""
import sys, os, json
import numpy as np
import tex as T
from kit import Kit, V2

MAKE = dict(stone=T.ashlar, concrete=T.concrete, road=T.road, rivet=T.rivets)
def materials(k):
    """Vertex colour carries the paint; these carry the surface."""
    k.mat('stone', 8, tex='stone', bump=1.); k.mat('concrete', 12, tex='concrete', bump=.7); k.mat('road', (3.5, 12), tex='road'); k.mat('paint', 6, tex='rivet', bump=.5); k.mat('strut', rough=.5); k.mat('metal', metal=1, rough=.28); k.mat('glass', metal=.7, rough=.08)

def run(city, build, shots, extra=()):
    """python <city>.py [preview name ...|all] [--rays n] [--blend] : bakes the GLB, then takes the pictures asked for."""
    a = [x for x in sys.argv[1:] if not x.startswith('--')]; k = Kit(city); materials(k); build(k); make = {**MAKE, **dict(extra)}; used = {k.mats[c['mat']].get('tex') for c in k.chunks} - {None}; tex = {n: make[n]() for n in used}
    import finish; keep = finish.finish(k, f'{V2}/assets/landmarks/{city}.glb', tex, rays=int(sys.argv[sys.argv.index('--rays') + 1]) if '--rays' in sys.argv else 96)
    a = [x for x in a if not x.isdigit()]
    if not a and '--blend' not in sys.argv: return
    import preview; out = os.environ.get('SHOTS', '/tmp/shots'); os.makedirs(out, exist_ok=True); preview.build(k, keep, tex)
    if '--blend' in sys.argv: preview.save(f'{V2}/blend/landmarks/{city}.blend')
    lands = set()
    for n in shots if a == ['all'] else a:
        s = dict(shots[n]); g = s.pop('ground', None)
        if g and tuple(g) not in lands: preview.ground(k, *g); lands.add(tuple(g))
        preview.shoot(f'{out}/{city}-{n}.jpg', **s); print('shot', n, flush=True)
