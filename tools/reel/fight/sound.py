# Music and sounds of the reel, all from the game's own synthesizer. FILM=folder of the filmed shots python3 sound.py [mix]  ->  snd/track.wav
import json, subprocess, os, sys, numpy as np, soundfile as sf
from plan import *
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../..'); D = os.path.abspath('snd'); SR = 44100; LEAD = .12; os.makedirs(D + '/out', exist_ok=True); FILM = os.environ.get('FILM', 'up')
s0 = lambda n, k=0: at(n, k) / FPS; end = lambda n: T[n][1] / FPS; n = int((SECS + 1) * SR); boom = BOOM / FPS; FAST = [k for k in T if T[k][0] < T['meet'][0]]; X = []
play = lambda t, name, **o: X.append([round(max(0, t), 3), 'play', [name, o]])
# name, from, to, seconds of the piece that are skipped, loudness
PIECES = [('arcade', 0, s0('meet') + .03, 16 * B, 1.0), ('threat', s0('meet'), s0('hit') + .05, 8 * B, 1.1), ('boss', s0('hit'), s0('boom') + .05, 8 * B, .9), ('arcade', s0('story'), SECS, 16 * B, .8)]
for q in FAST[1:]: play(s0(q) - .1, 'whoosh', gain=.6, rate=.95)
play(s0('gate', .72), 'whoosh', gain=.9, rate=.75); play(s0('play', .63), 'medal', gain=.6); play(PAGE / FPS, 'ui', gain=.8); play((PAGE + 27) / FPS, 'upgrade', gain=.6)
s = s0('meet'); play(s - .1, 'whoosh', gain=1, rate=.7); play(s + .85, 'inhale', gain=1.2, rate=.5); play(s + .95, 'bigboom', gain=1.1, rate=.42); play(s + 1.35, 'alarm', gain=.4, rate=.5)
s = s0('guns'); play(s, 'bigboom', gain=.7, rate=.6); play(s0('whole'), 'whoosh', gain=.9, rate=.6); play(s0('whole'), 'bigboom', gain=.7, rate=.5)
s = s0('hit'); play(s, 'whoosh', gain=1, rate=.6); play(s0('hit', .34), 'lost', gain=.9, rate=.6); play(s0('hit', .62), 'lost', gain=.8, rate=.5)
for t in (.02, .3, .62): play(s0('boom') + t, 'bigboom', gain=.42, rate=.3)                                                   # a heart, very slow
play(boom - .62, 'inhale', gain=1.1, rate=.45)
play(s0('far'), 'bigboom', gain=.6, rate=.5); play(s0('far') + .3, 'whoosh', gain=.8, rate=.45); play(s0('far') + .9, 'bigboom', gain=.6, rate=.7); play(s0('far') + 1.4, 'bigboom', gain=.5, rate=.8)
s = s0('score'); [play(s + .15 + i * .09, 'ui', gain=.5, rate=1 + i * .03) for i in range(12)]; play(s + 1.25, 'medal', gain=.8); play(s0('story') - .3, 'ui', gain=1, rate=.8); play(s0('story') - .1, 'whoosh', gain=.8, rate=1.1); play(s0('story') + .76, 'ui', gain=1, rate=1.3); play(s0('story') + 1.51, 'ui', gain=1, rate=1.6); play(s0('story') + 1.53, 'upgrade', gain=.5); play(s0('end') - .1, 'whoosh', gain=.9, rate=.8); play(s0('end') + .1, 'sonic', gain=.35)
for q in T:                                                                                                                    # what the game itself played while it was filmed
    f = f'{FILM}/{q}.json'
    if os.path.exists(f):
        for t, k, a in json.load(open(f)):
            if k == 'play' and a[0] not in ('inhale', 'exhale', 'light', 'upgrade', 'pull', 'warn', 'radio', 'radioend', 'sonic', 'wave', 'lose', 'alarm', 'whoosh') and .02 < t < end(q) - s0(q) - .03: X.append([round(s0(q) + t, 3), 'play', a])
HIT = [[LEAD + t, 'play', [m, {'gain': g, 'rate': r}]] for t, m, g, r in ((0, 'sonic', 1, .7), (.02, 'bigboom', 1.3, .5), (.3, 'bigboom', .8, .8), (.75, 'bigboom', .5, .65), (1.35, 'bigboom', .45, .5))]
t = 0
while t < SECS + .5:
    i = t * FPS; q = [k for k in T if T[k][0] <= i + 1e-6][-1]; g = 0 if q == 'play' and i >= PAGE else 1 if q in FAST or q in ('meet', 'guns', 'whole') else .55 if q == 'hit' else 0; X.append([round(t, 3), 'engine', [dict(throttle=g, burner=g > .9, speed=260 if g else 0, mach=.8 if g else 0, g=3 if g else 1, aoa=3 if g else 0, inside=False, hp=1, muted=not g)]]); t += 1 / 15
X = sorted(([h[0] + LEAD, h[1], h[2]] for h in X), key=lambda h: h[0]); jobs = []
def job(name, secs, heard): os.makedirs(f'{D}/{name}', exist_ok=True); json.dump({'seconds': secs, 'heard': heard}, open(f'{D}/{name}/x.json', 'w')); jobs.append(f'{D}/{name}/x.json')
job('fx', SECS + 1, X); job('blow', 5, HIT); [job(f'm{i}', b - a + skip + 1, [[0, 'heat', [1]], [0, 'music', [st]]]) for i, (st, a, b, skip, _) in enumerate(PIECES)]
if 'mix' not in sys.argv: print(subprocess.run(['node', 'test/audio-mix.cjs', D + '/out', *jobs], cwd=R, capture_output=True, text=True).stdout[-1200:])
def rd(p): a, sr = sf.read(p); return a if a.ndim > 1 else np.stack([a, a], 1)
def put(d, a, t, g=1): i = int(round(t * SR)); j = max(0, -i); m = min(len(a) - j, len(d) - max(0, i)); d[max(0, i):max(0, i) + m] += a[j:j + m] * g
def low(a, fc): S = np.fft.rfft(np.pad(a, ((0, SR), (0, 0))), axis=0); f = np.fft.rfftfreq(len(a) + SR, 1 / SR); return np.fft.irfft(S * (1 / (1 + (f / fc) ** 6))[:, None], axis=0)[:len(a)]
t = np.arange(n) / SR; rms = lambda a: 20 * np.log10(np.sqrt((a ** 2).mean()) + 1e-9); M = np.zeros((n, 2)); G = np.zeros((n, 2)); C = lambda x: np.clip(x, 0, 1)
for i, (st, a, b, skip, g) in enumerate(PIECES):
    p = rd(f'{D}/out/m{i}.wav')[int((LEAD + skip) * SR):]; k = np.arange(len(p)) / SR; put(M, p * (C(1 - (k - (b - a)) / .06) * (C(k / .01) if i != 3 else C(k / .5)))[:, None] * g, a)
fx = rd(f'{D}/out/fx.wav')[int(LEAD * SR):][:n]; fx = np.pad(fx, ((0, n - len(fx)), (0, 0))); put(G, rd(f'{D}/out/blow.wav')[int(LEAD * SR):], boom - .01, 1.15)
gf = np.interp(t, [0, s0('meet'), s0('meet') + .01, s0('boom'), s0('boom') + .01, boom - .05, boom, s0('score'), s0('score') + .1, SECS], [.62, .62, .62, .62, .9, .9, .55, .55, .8, .8])
duck = 1 - .35 * C((t - s0('hit', .34)) / .05) * (t < s0('boom')); M *= duck[:, None]; o = M * .78 + fx * gf[:, None]
hush = 1 - .93 * C((t - (boom - .16)) / .03) * (t < boom - .012); o = o * hush[:, None] + G; k = (C((t - boom - .15) / .1) * C((s0('score') + .1 - t) / .4))[:, None]; o = o * (1 - .45 * k) + low(o, 420) * .55 * k         # after the blow the ears ring: everything is dull
i = int(boom * SR); ring = np.sin(2 * np.pi * 3150 * (t - boom)) * .035 * C((t - boom - .1) / .2) * np.exp(-np.maximum(t - boom, 0) / 1.1) * (t > boom); o += ring[:, None]
o *= np.interp(t, [0, .02, SECS - .25, SECS - .02], [0, 1, 1, 0])[:, None]; o = np.tanh(o[:int(SECS * SR)] * 1.1) * .95; sf.write(f'{D}/track.wav', o, SR)
for q in T: a, b = int(s0(q) * SR), int(end(q) * SR); print(q.ljust(9), 'all', round(rms(o[a:b]), 1), 'music', round(rms(M[a:b] * .78), 1), 'sounds', round(rms(fx[a:b] * gf[a:b, None]), 1))
