"""Small things several vehicles share."""
from kit import *
def missile_mesh(L=3.0, r=.0875, n=14, lod=False):
    """Air to air missile, nose +Y, centre at the origin."""
    h = L / 2; prof = [(.0, h), (.012, h - .008), (.030, h - .06), (.055, h - .16), (.076, h - .29), (r, h - .43), (r, h - .56), (r, -.1 * L), (r, -h + .10), (r * .97, -h + .02), (r * .78, -h), (r * .55, -h + .015), (r * .42, -h + .10), (0, -h + .10)]; ms = [revolve(prof if not lod else prof[::3] + prof[-1:], n, 'y')]
    def fin(y0, y1, b, t, sw0, sw1, k): 
        for i in range(4):
            a = math.pi / 4 + i * math.pi / 2; q = [(r - .004, y0), (r - .004, y1), (r + b, y1 + sw1), (r + b, y0 - sw0)]; V, F, _ = prism(q, -t, t); V = V.copy(); V[2:4, 2] *= .3; V[6:8, 2] *= .3; ms.append((V @ rotm(0, 0, 0).T @ np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]]), F, None))
    fin(-h + .36, -h + .05, .13, .006, .22, .0, 0); fin(.12 * L, -.13 * L, .062, .005, .30, .05, 0); fin(h - .56, h - .66, .10, .005, .06, -.02, 0)
    for y in (h - .47, h - .72, -.12 * L, -h + .42): ms.append(revolve([(r + .0025, y), (r + .0025, y - .02)], n, 'y')) if not lod else None
    return merge(*ms)
def wheel(r, w, n=26):
    """Tyre, rim and brake, axle along X."""
    q = [(r * .55, -w * .30), (r * .60, -w * .44), (r * .80, -w * .5), (r * .93, -w * .44), (r * .985, -w * .30), (r, -w * .12), (r * .975, -w * .11), (r * .975, -w * .08), (r, -w * .07), (r, w * .07), (r * .975, w * .08), (r * .975, w * .11), (r, w * .12), (r * .985, w * .30), (r * .93, w * .44), (r * .80, w * .5), (r * .60, w * .44), (r * .55, w * .30)]; t = revolve(q, n, 'x'); ms = []
    for s in (-1, 1): ms.append(revolve([(r * .56, s * w * .30), (r * .50, s * w * .33), (r * .42, s * w * .22), (r * .20, s * w * .24), (r * .15, s * w * .40), (0, s * w * .40)], n // 2 * 2, 'x', flip=s < 0))
    return t, merge(*ms)
def rod(a, b, r, n=10): return tube([a, b], r, n)
def light_lens(p, size, d=(1, 0, 0)): return move(sphere((0, 0, 0), np.array(size), 10, 7), p)
