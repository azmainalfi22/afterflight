# comp.py <out.mp4 | sheet.jpg | last.jpg> [picture,picture,...]: cuts the reel together. FILM=folder of the filmed shots; cards/ and last/ come from cards.cjs
import sys, os, glob, subprocess, numpy as np
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageFilter
from plan import *
W, H = SIZE; FILM = os.environ.get('FILM', 'up'); FAST = [k for k in T if T[k][0] < SLOW]; names = {n: sorted(glob.glob(f'{FILM}/{n}/*.jpg')) for n in T}; memo = {}
JAB = [(0, 2.8), (.3, 2.4), (.46, .5), (.74, .5), (.86, 3), (1, 3.4)]; RUSH = [(0, 2.4), (1, 3.4)]; MEET = [(0, 3), (.28, 2.4), (.42, .45), (1, .3)]
rate = lambda n, k: float(np.interp(k, *zip(*(RUSH if n == 'street' else MEET if n == 'meet' else JAB)))) if n in FAST or n == 'meet' else .3
def card(n):
    if n not in memo: memo[n] = np.asarray(Image.open(f'cards/{n}.png').convert('RGBA')).astype(np.float32) / 255
    return memo[n]
def pic(n, f):
    L = names[n]
    if not L: return Image.new('RGB', (W, H), (30, 40, 60))
    im = Image.open(L[min(len(L) - 1, f)]).convert('RGB'); return im if im.size == (W, H) else im.resize((W, H), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.2, 45, 2))
def zoom(im, z, c=(.5, .47)): w, h = W / z, H / z; x, y = (W - w) * c[0], (H - h) * c[1]; return im.resize((W, H), Image.BICUBIC, box=(x, y, x + w, y + h))
S = lambda x: (lambda t: t * t * (3 - 2 * t))(max(0., min(1., x)))
def put(o, c, k, y=0): a = c[..., 3:] * k; h = c.shape[0]; o[y:y + h] = o[y:y + h] * (1 - a) + c[..., :3] * a; return o
def plain(i):                                                                                                                 # the picture without words
    n = [k for k in T if T[k][0] <= i][-1]; f = i - T[n][0]; k = f / max(1, T[n][1] - T[n][0])
    if n in ('score', 'story', 'end'):
        p = f'last/{i:04d}.jpg'; return n, f, np.asarray(Image.open(p).convert('RGB') if os.path.exists(p) else Image.new('RGB', (W, H))).astype(np.float32) / 255
    im = pic(n, f); r = rate(n, k); punch = [.13, .07, .035, .015][f] if f < 4 < i and n in FAST + ['meet', 'guns', 'whole', 'hit'] else 0; blur = max(0, r - 1.1) * .022 + punch * .45
    if blur > .004: N = 7; a = sum(np.asarray(zoom(im, 1 + punch + blur * j / (N - 1))).astype(np.float32) for j in range(N)) / N / 255
    else: a = np.asarray(zoom(im, 1 + punch) if punch else im).astype(np.float32) / 255
    if f < 3 < i and n in FAST: a = 1 - (1 - a) * (1 - [.42, .2, .08][f])
    return n, f, a
def frame(i):
    n, f, o = plain(i)
    if n in ('score', 'story', 'end'): return (np.clip(o, 0, 1) * 255 + .5).astype(np.uint8)
    q = S((i - T['boom'][0]) / 8) * (i < BOOM)
    if q: g = o.mean(2, keepdims=True); o = o * (1 - .45 * q) + g * .45 * q; o *= 1 - .12 * q                                   # the world holds its breath
    if BOOM <= i < BOOM + 8: w = [.95, .8, .55, .38, .25, .15, .08, .04][i - BOOM]; o = 1 - (1 - o) * (1 - w * np.array([1., .95, .86], np.float32))
    if n in NAMES:
        a = i - min(T[k][0] for k in NAMES if NAMES[k] == NAMES[n]); b = max(T[k][1] for k in NAMES if NAMES[k] == NAMES[n]) - i; c = card(NAMES[n]); o = put(o, c, (1 if i < 3 else min(1, .5 + a * .25)) * S(b / 3))
    for j, (a, x, b, y, _) in enumerate(SAY):
        s, e = at(a, x), at(b, y)
        if s <= i < e: o = put(o, card(f'say{j}'), min(S((i - s + 1) / 5), S((e - i) / 5)))
    if i < BOOM + 14: o = put(o, card(f't{i:04d}'), S((i + 4) / 5) * S((BOOM + 14 - i) / 6), 240)
    return (np.clip(o, 0, 1) * 255 + .5).astype(np.uint8)
out = sys.argv[1]
if out == 'last.jpg': Image.fromarray((np.clip(plain(T['far'][1] - 1)[2], 0, 1) * 255 + .5).astype(np.uint8)).save(out, quality=97); sys.exit()
if out.endswith('.jpg'):
    F = [int(x) for x in sys.argv[2].split(',')]; c = 8; w = 1500 // c; h = w * H // W; s = Image.new('RGB', (c * w, -(-len(F) // c) * h))
    for j, i in enumerate(F): s.paste(Image.fromarray(frame(i)).resize((w, h), 3), ((j % c) * w, j // c * h))
    s.save(out, quality=90); sys.exit()
p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-crf', '14', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', out], stdin=subprocess.PIPE)
with ThreadPoolExecutor(3) as ex:
    for a in range(0, TOTAL, 12): [p.stdin.write(x.tobytes()) for x in ex.map(frame, range(a, min(TOTAL, a + 12)))]
p.stdin.close(); p.wait(); print(out, TOTAL, 'pictures')
