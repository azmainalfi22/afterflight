# comp.py <out.mp4 | sheet.jpg | last.jpg> [picture,picture,...]: cuts the reel together. FILM=folder of the filmed shots; cards/ and last/ come from cards.cjs
import sys, os, glob, subprocess, numpy as np
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageFilter
from plan import *
W, H = SIZE; FILM = os.environ.get('FILM', 'up'); names = {n: sorted(glob.glob(f'{FILM}/{n}/*.jpg')) for n in T}; memo = {}
def card(n):                                                                                                                  # a caption: only the rows that hold something, and from which row
    if n in memo: return memo[n]
    im = Image.open(f'cards/{n}.png').convert('RGBA'); _, a, _, b = im.getbbox(); c = a, np.asarray(im.crop((0, a, W, b))).astype(np.float32) / 255
    if n[1:].isdigit(): return c                                                                                              # the clock has hundreds
    memo[n] = c; return c
def pic(n, f):                                                                                                                # one filmed picture, with the game's display over it where there is one
    L = names[n]
    if not L: return Image.new('RGB', (W, H), (30, 40, 60))
    p = L[min(len(L) - 1, f)]; im = Image.open(p).convert('RGB'); im = im if im.size == (W, H) else im.resize((W, H), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.2, 45, 2)); q = p[:-3] + 'png'
    if n in HUD and os.path.exists(q): im = im.convert('RGBA'); im.alpha_composite(Image.open(q).convert('RGBA').resize((W, H), Image.LANCZOS)); im = im.convert('RGB')
    return im
S = lambda x: (lambda t: t * t * (3 - 2 * t))(max(0., min(1., x)))
def put(o, c, k): y, c = c; o = o.copy(); z = slice(y, y + len(c)); a = c[..., 3:] * k; o[z] = o[z] * (1 - a) + c[..., :3] * a; return o
def plain(i):                                                                                                                 # the picture without captions
    n = [k for k in T if T[k][0] <= i][-1]; f = i - T[n][0]
    if n in ('score', 'story', 'end'): p = f'last/{i:04d}.jpg'; return n, np.asarray(Image.open(p).convert('RGB') if os.path.exists(p) else Image.new('RGB', (W, H))).astype(np.float32) / 255
    return n, np.asarray(pic(n, f)).astype(np.float32) / 255
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); TAP = np.hypot(xx - 540, yy - 985)[..., None]                                 # a finger on the middle card of the upgrade page
def frame(i):
    n, o = plain(i)
    if n in ('score', 'story', 'end'): return (np.clip(o, 0, 1) * 255 + .5).astype(np.uint8)
    q = S((i - T['boom'][0]) / 8) * (i < BOOM)
    if q: g = o.mean(2, keepdims=True); o = o * (1 - .45 * q) + g * .45 * q; o *= 1 - .12 * q                                   # the world holds its breath
    f = i - T['play'][0] - PAGE - 20
    if n == 'play' and f >= 0: r = 96 - 26 * S(f / 6) + 60 * S((f - 7) / 9); o = o + (1 - o) * np.clip((r - TAP) / 3, 0, 1) * .5 * S(f / 4) * (1 - S((f - 8) / 9))
    for j, (a, x, b, y, t, *_) in enumerate(SAY):
        s, e = round(at(a, x)), round(at(b, y)); first = j == 0 or SAY[j - 1][4] != t; last = j == len(SAY) - 1 or SAY[j + 1][4] != t   # a caption that stays over a cut does not blink
        if s <= i < e: o = put(o, card(f'say{j}'), min(S((i - s + 1) / 6) if first and i > 5 else 1, S((e - i) / 6) if last else 1))
    if T['meet'][0] <= i < BOOM + 14: o = put(o, card(f't{i:04d}'), S((i - T['meet'][0] + 1) / 6) * S((BOOM + 14 - i) / 6))
    return (np.clip(o, 0, 1) * 255 + .5).astype(np.uint8)
def sheet(out, F, frame, c=8):
    w = 1500 // c; h = w * H // W; s = Image.new('RGB', (c * w, -(-len(F) // c) * h))
    for j, i in enumerate(F): s.paste(Image.fromarray(frame(i)).resize((w, h), 3), ((j % c) * w, j // c * h))
    s.save(out, quality=90)
def film(out, n, frame):
    p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-crf', '14', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', out], stdin=subprocess.PIPE)
    with ThreadPoolExecutor(3) as ex:
        for a in range(0, n, 12): [p.stdin.write(x.tobytes()) for x in ex.map(frame, range(a, min(n, a + 12)))]
    p.stdin.close(); p.wait(); print(out, n, 'pictures')
if __name__ == '__main__':
    out = sys.argv[1]
    if out == 'last.jpg': Image.fromarray((np.clip(plain(T['far'][1] - 1)[1], 0, 1) * 255 + .5).astype(np.uint8)).save(out, quality=97)
    elif out.endswith('.jpg'): sheet(out, [int(x) for x in sys.argv[2].split(',')], frame)
    else: film(out, TOTAL, frame)
