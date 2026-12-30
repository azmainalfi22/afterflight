# The reel with seven fast seconds in front of it: they run, the disc skips, and through its hole the calm film begins.
# FAST_FILM=folder of the fast shots, FILM=folder of the others. python3 hook.py in | sheet.jpg 0,30,... | film.mp4 | sound     `in` writes what skip.cjs needs to draw the disc
import sys, os, glob, numpy as np
from plan import *
END = HOOK + SKIP + TOTAL; LAP = 14                                      # the first pictures of the calm film are seen through the hole of the disc
if sys.argv[1] != 'sound':
    from comp import *
    from comp import frame as calm
    D = os.environ.get('FAST_FILM', 'up'); T1 = {}; b = 0
    for n, k, c in FAST: T1[n] = (round(b * B * FPS), round((b + k) * B * FPS), c); b += k
    pics = {n: sorted(glob.glob(f'{D}/{n}/*.jpg')) for n in T1}; JAB = [(0, 2.8), (.3, 2.4), (.46, .5), (.74, .5), (.86, 3), (1, 3.4)]       # how fast each fast shot runs: it blurs with it
    def zoom(im, z): w, h = W / z, H / z; x, y = (W - w) * .5, (H - h) * .47; return im.resize((W, H), Image.BICUBIC, box=(x, y, x + w, y + h))
    def fast(i, words=True):
        n = [k for k in T1 if T1[k][0] <= i][-1]; a, e, city = T1[n]; f = i - a; k = f / (e - a); L = pics[n]; im = Image.open(L[min(len(L) - 1, f)]).convert('RGB').resize((W, H), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.2, 45, 2))
        punch = [.13, .07, .035, .015][f] if f < 4 < i else 0; blur = max(0, float(np.interp(k, *zip(*JAB))) - 1.1) * .022 + punch * .45
        o = sum(np.asarray(zoom(im, 1 + punch + blur * j / 6)).astype(np.float32) for j in range(7)) / 7 / 255 if blur > .004 else np.asarray(im).astype(np.float32) / 255
        if f < 3 < i: o = 1 - (1 - o) * (1 - [.42, .2, .08][f])
        if words: o = put(put(put(o, card(city), 1), card('look'), 1), card(f'h{i:04d}'), 1)
        return (np.clip(o, 0, 1) * 255 + .5).astype(np.uint8)
    def frame(i): return fast(i) if i < HOOK else np.asarray(Image.open(f'skip/{i:04d}.jpg').convert('RGB')) if i < HOOK + SKIP + LAP else calm(i - HOOK - SKIP)
    if sys.argv[1] == 'in':
        os.makedirs('skip/in', exist_ok=True); w = lambda n, a: Image.fromarray(a).save(f'skip/in/{n}.jpg', quality=96)
        for j in range(6): w(f'a{j}', fast(HOOK - 6 + j)); w(f'b{j}', fast(HOOK - 6 + j, False))
        for j in range(LAP): w(f'c{j}', calm(j))
    elif sys.argv[1].endswith('.jpg'): sheet(sys.argv[1], [int(x) for x in sys.argv[2].split(',')], frame)
    else: film(sys.argv[1], END, frame)
if sys.argv[1] == 'sound':                                              # snd/fast.wav: the sound of the fast film, snd/track.wav: of the calm one -> snd/reel.wav
    import soundfile as sf
    a, SR = sf.read('snd/fast.wav'); c, _ = sf.read('snd/track.wav'); F = lambda f: int(round(f / FPS * SR)); o = np.zeros((F(END), 2)); r = np.random.default_rng(4)
    def add(x, f, g=1.): x = np.repeat(x[:, None], 2, 1) if x.ndim == 1 else x; i = F(f); m = min(len(x), len(o) - i); o[i:i + m] += x[:m] * g
    def ends(x, s=.003): n = int(s * SR); w = np.ones(len(x)); w[:n] = np.linspace(0, 1, n); w[-n:] = np.linspace(1, 0, n); return x * w[:, None]
    def band(x, lo, hi): X = np.fft.rfft(x, axis=0); q = np.fft.rfftfreq(len(x), 1 / SR); w = 1 / (1 + (lo / np.maximum(q, 1)) ** 4) / (1 + (q / hi) ** 4); return np.fft.irfft(X * (w[:, None] if x.ndim > 1 else w), len(x), axis=0)
    T_ = lambda s: np.arange(int(s * SR)) / SR; nz = lambda s: r.standard_normal(int(s * SR)); rms = lambda x: 20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9)
    def clack(body, plate, s=.16): t = T_(s); return band(nz(s), 1400, 7000) * np.exp(-t / .006) * .55 + sum(np.sin(2 * np.pi * h * t) * np.exp(-t / d) * g for h, d, g in ((body, .035, .7), (plate, .014, .35), (plate * 2.31, .008, .22)))   # a plastic lid: a click, and its body
    add(ends(a[:F(HOOK)]), 0); bit = a[F(HOOK - 3.4):F(HOOK)]
    for j in range(4): add(ends(bit[:int(len(bit) * (.86 if j < 3 else .6))]), HOOK + 4 * j, 1 if j < 3 else .9); add(clack(300, 2600, .05), HOOK + 4 * j, .35)                      # cha - cha - cha - chak
    q = a[F(HOOK):F(HOOK + 16)]; k = T_(.42); p = np.cumsum(np.maximum(0, 1 - k / .42) ** 1.3); y = np.stack([np.interp(p, np.arange(len(q)), q[:, i]) for i in (0, 1)], 1); add(ends(y, .01), HOOK + 15, .9)   # the disc runs down
    q = a[F(20):F(HOOK)][::-1]; n = F(20); k = np.linspace(0, 1, n); p = np.cumsum(2 + 7 * np.sin(np.pi * k)); p = p / p[-1] * (len(q) - 2); y = np.stack([np.interp(p, np.arange(len(q)), q[:, i]) for i in (0, 1)], 1); add(band(y, 500, 6000) * (np.sin(np.pi * k) ** .5)[:, None], HOOK + 26, .8)   # the rewind
    k = T_(20 / FPS); add(band(nz(20 / FPS), 700, 2600) * np.sin(np.pi * np.clip(k / k[-1], 0, 1)) * .16, HOOK + 26)
    add(clack(150, 1500), HOOK + 46, .75); add(clack(105, 1150, .22), HOOK + 51, 1.05)                                                                                             # cha-chak
    k = T_(.42); w = k / k[-1]; add((np.sin(2 * np.pi * np.cumsum(140 + 900 * w ** 2) / SR) * .10 + band(nz(.42), 300, 5200) * .22) * w ** 1.6 * np.clip((1 - w) / .06, 0, 1), HOOK + 48)   # it spins up
    k = T_(.7); add(np.sin(2 * np.pi * np.cumsum(38 + 70 * np.exp(-k / .06)) / SR) * np.exp(-k / .2) * .7, HOOK + SKIP); add(c, HOOK + SKIP)                                           # and the calm film begins with its own music
    add(clack(105, 1150, .22), HOOK + SKIP + T['meet'][0], .5); o = np.tanh(o * 1.02); sf.write('snd/reel.wav', o, SR); [print(n.ljust(14), round(rms(o[F(x):F(y)]), 1)) for n, x, y in (('fast', 0, HOOK), ('hangs', HOOK, HOOK + 16), ('runs down', HOOK + 16, HOOK + 26), ('rewind', HOOK + 26, HOOK + 46), ('cha-chak', HOOK + 46, HOOK + 60), ('calm, start', HOOK + 60, HOOK + 60 + 186), ('boss', HOOK + 60 + T['meet'][0], HOOK + 60 + T['boom'][0]))]
