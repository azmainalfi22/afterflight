"""
Generates the archipelago the game is flown over.

The mountains are not sculpted noise: an uplift map is eroded with the
stream-power law (the equation geomorphologists use for river incision), so
valleys branch and drain to the sea the way real ones do. A droplet pass then
cuts the fine gullies.

    python tools/terrain/generate.py assets/terrain

Needs: numpy scipy numba pillow
"""
import sys, os
import numpy as np
from numba import njit, prange
from scipy import ndimage as ndi
from PIL import Image

OUT = sys.argv[1] if len(sys.argv) > 1 else "assets/terrain"
WORLD = 40960.0            # metres, edge to edge
N0, N1 = 1024, 2048        # erosion grid, final grid
H_MIN, H_MAX = -220.0, 3000.0
rng = np.random.default_rng(423)   # the original game's star-field seed


def value_noise(n, freq, seed):
    r = np.random.default_rng(seed)
    g = r.normal(size=(freq + 5, freq + 5))
    z = ndi.zoom(g, (n * 1.0 + 0) / freq, order=3)[: n + 8, : n + 8]
    return z[:n, :n]


def fbm(n, freq, octaves, seed, gain=0.5, ridged=False):
    out = np.zeros((n, n)); amp = 1.0; tot = 0
    for o in range(octaves):
        f = freq * 2 ** o
        if f > n // 2:
            break
        v = value_noise(n, f, seed + o * 17)
        v = v / (v.std() * 2.2)
        if ridged:
            v = 1.0 - np.abs(v) * 1.6
        out += v * amp; tot += amp; amp *= gain
    return out / tot


@njit(cache=True)
def spl_step(h, U, sea, K, m, dt, dx, D, talus):
    n = h.shape[0]; N = n * n
    rec = np.empty(N, np.int64); dist = np.empty(N, np.float64)
    ndon = np.zeros(N, np.int64)
    hf = h.ravel()
    for i in range(n):
        for j in range(n):
            k = i * n + j
            rec[k] = k; dist[k] = dx; best = 0.0
            if sea[i, j]:
                continue
            for di in (-1, 0, 1):
                for dj in (-1, 0, 1):
                    if di == 0 and dj == 0: continue
                    a = i + di; b = j + dj
                    if a < 0 or b < 0 or a >= n or b >= n: continue
                    L = dx * (1.41421356 if di != 0 and dj != 0 else 1.0)
                    s = (hf[k] - hf[a * n + b]) / L
                    if s > best:
                        best = s; rec[k] = a * n + b; dist[k] = L
    for k in range(N):
        if rec[k] != k: ndon[rec[k]] += 1
    start = np.zeros(N + 1, np.int64)
    for k in range(N): start[k + 1] = start[k] + ndon[k]
    fill = start[:-1].copy(); don = np.empty(N, np.int64)
    for k in range(N):
        if rec[k] != k:
            don[fill[rec[k]]] = k; fill[rec[k]] += 1
    order = np.empty(N, np.int64); c = 0
    stack = np.empty(N, np.int64)
    for k in range(N):
        if rec[k] == k:
            sp = 0; stack[sp] = k; sp += 1
            while sp > 0:
                sp -= 1; q = stack[sp]; order[c] = q; c += 1
                for e in range(start[q], start[q + 1]):
                    stack[sp] = don[e]; sp += 1
    A = np.full(N, dx * dx)
    for i in range(N - 1, -1, -1):
        k = order[i]
        if rec[k] != k: A[rec[k]] += A[k]
    uf = U.ravel(); sf = sea.ravel()
    for i in range(N):
        k = order[i]
        if sf[k]: continue
        hh = hf[k] + uf[k] * dt
        r = rec[k]
        if r != k:
            a = A[k] * A[k] / (A[k] + 1.6e6)       # no channels until enough rain is gathered
            f = K * dt * a ** m / dist[k]
            hh = (hh + f * hf[r]) / (1.0 + f)
            lim = hf[r] + talus * dist[k]
            if hh > lim: hh = lim
        hf[k] = hh
    # hillslope diffusion
    o = h.copy()
    kd = D * dt / (dx * dx)
    for i in range(1, n - 1):
        for j in range(1, n - 1):
            if sea[i, j]: continue
            h[i, j] = o[i, j] + kd * (o[i-1, j] + o[i+1, j] + o[i, j-1] + o[i, j+1] - 4 * o[i, j])
    return A.reshape(n, n)


@njit(cache=True)
def droplets(h, count, seed, dx, dep, wear):
    np.random.seed(seed)
    n = h.shape[0]
    inertia, cap, mincap, ero, depo, evap, grav = 0.06, 5.0, 0.006, 0.32, 0.28, 0.018, 4.0
    rad = 2
    ws = np.zeros((2*rad+1, 2*rad+1)); s = 0.0
    for a in range(-rad, rad+1):
        for b in range(-rad, rad+1):
            w = max(0.0, rad + 0.5 - np.sqrt(a*a + b*b)); ws[a+rad, b+rad] = w; s += w
    ws /= s
    for _ in range(count):
        x = np.random.random() * (n - 8) + 4; y = np.random.random() * (n - 8) + 4
        if h[int(y), int(x)] * dx < 4: continue
        vx = 0.0; vy = 0.0; sp = 1.0; water = 1.0; sed = 0.0
        for life in range(70):
            i = int(y); j = int(x); fx = x - j; fy = y - i
            h00 = h[i, j]; h01 = h[i, j+1]; h10 = h[i+1, j]; h11 = h[i+1, j+1]
            gx = (h01 - h00) * (1-fy) + (h11 - h10) * fy
            gy = (h10 - h00) * (1-fx) + (h11 - h01) * fx
            old = h00*(1-fx)*(1-fy) + h01*fx*(1-fy) + h10*(1-fx)*fy + h11*fx*fy
            vx = vx * inertia - gx * (1 - inertia); vy = vy * inertia - gy * (1 - inertia)
            L = np.sqrt(vx*vx + vy*vy)
            if L < 1e-9: break
            vx /= L; vy /= L
            x += vx; y += vy
            if x < 4 or y < 4 or x >= n - 5 or y >= n - 5: break
            ni = int(y); nj = int(x); fx2 = x - nj; fy2 = y - ni
            new = h[ni,nj]*(1-fx2)*(1-fy2) + h[ni,nj+1]*fx2*(1-fy2) + h[ni+1,nj]*(1-fx2)*fy2 + h[ni+1,nj+1]*fx2*fy2
            dh = new - old
            c = max(-dh * sp * water * cap, mincap)
            if sed > c or dh > 0 or new * dx < 1.0:
                d = min(dh, sed) if dh > 0 else (sed - c) * depo
                sed -= d
                h[i, j] += d*(1-fx)*(1-fy); h[i, j+1] += d*fx*(1-fy)
                h[i+1, j] += d*(1-fx)*fy; h[i+1, j+1] += d*fx*fy
                dep[i, j] += d
                if new * dx < 1.0: break
            else:
                e = min((c - sed) * ero, -dh)
                for a in range(-rad, rad+1):
                    for b in range(-rad, rad+1):
                        h[i+a, j+b] -= e * ws[a+rad, b+rad]
                wear[i, j] += e
                sed += e
            sp = np.sqrt(max(0.01, sp*sp - dh * grav)); water *= 1 - evap


@njit(parallel=True, cache=True)
def sky_visibility(h, dx, dirs, steps):
    n = h.shape[0]; out = np.zeros((n, n), np.float32)
    for i in prange(n):
        for j in range(n):
            acc = 0.0
            for d in range(dirs):
                a = 2*np.pi*d/dirs; cx = np.cos(a); cy = np.sin(a); mx = 0.0; r = 1.5
                for s in range(steps):
                    x = int(j + cx*r); y = int(i + cy*r)
                    if x < 0 or y < 0 or x >= n or y >= n: break
                    t = (h[y, x] - h[i, j]) / (r*dx)
                    if t > mx: mx = t
                    r *= 1.32
                acc += 1.0 - mx/np.sqrt(1 + mx*mx)
            out[i, j] = acc/dirs
    return out


def smooth(x):
    x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)


def main():
    os.makedirs(OUT, exist_ok=True)
    n = N0
    yy, xx = np.meshgrid(np.linspace(-1, 1, n), np.linspace(-1, 1, n), indexing="ij")
    wx = xx + 0.42 * fbm(n, 3, 6, 11, 0.55) + 0.08 * fbm(n, 20, 5, 12)
    wy = yy + 0.42 * fbm(n, 3, 6, 31, 0.55) + 0.08 * fbm(n, 20, 5, 32)

    # A broken crescent of mountains round a central bay, plus outlying islands.
    r = np.hypot(wx + 0.08, wy - 0.05); th = np.arctan2(wy - 0.05, wx + 0.08)
    ring = np.exp(-((r - 0.47) / 0.17) ** 2)
    gap = np.clip((np.cos(th - 0.55) - 0.62) / 0.22, 0, 1)
    f = ring * (1 - gap) * (0.84 + 0.26 * np.cos(th * 2 + 0.7))
    def blob(cx, cy, rad, amp, sx=1, sy=1):
        return amp * np.exp(-(((wx - cx) / (rad * sx)) ** 2 + ((wy - cy) / (rad * sy)) ** 2))
    for b in [(0.74, 0.58, .14, .80), (0.80, -0.45, .12, .68, 1.6, .8), (-0.02, 0.06, .06, .64),
              (0.50, 0.26, .065, .56), (-0.80, -0.78, .12, .74), (0.10, -0.88, .10, .62, 1.7, .7),
              (-0.86, 0.66, .10, .60), (0.36, 0.90, .09, .58), (0.62, 0.02, .045, .52), (0.90, 0.12, .06, .54),
              (0.30, 0.52, .05, .52)]:
        f = np.maximum(f, blob(*b))
    f += 0.26 * fbm(n, 7, 6, 51, 0.55)
    edge = smooth((0.97 - np.maximum(np.abs(xx), np.abs(yy))) / 0.10)
    f = f * edge - (1 - edge) * 0.4
    LEVEL = 0.33
    sea = f < LEVEL
    lbl, cnt = ndi.label(~sea); sz = ndi.sum(~sea, lbl, range(1, cnt + 1))
    for i, s in enumerate(sz):
        if s < 90: sea[lbl == i + 1] = True

    up = np.clip((f - LEVEL) / 0.55, 0, 1.3) ** 1.15
    up *= 0.35 + 0.9 * np.clip(0.55 + 1.1 * fbm(n, 5, 4, 71), 0, 1.6)
    up = ndi.gaussian_filter(up, 4)
    U = 0.00020 + 0.0030 * up

    # Coarse first, so the big valleys organise; then refine.
    k = 2; m = n // k; dx = WORLD / m
    seac = ndi.zoom(sea.astype(np.float32), 1 / k, order=1) > 0.5
    Uc = ndi.zoom(U, 1 / k, order=1)
    h = np.where(seac, 0.0, 10 + 40 * rng.random((m, m)))
    for it in range(340):
        spl_step(h, Uc, seac, 2.6e-6, 0.5, 14000.0, dx, 0.0, 0.72)
        h = np.where(seac, 0, ndi.gaussian_filter(h, 0.9))
    print("coarse", h.max())
    dx = WORLD / n
    h = np.maximum(ndi.zoom(h, k, order=3), 0); h[sea] = 0
    h += np.where(sea, 0, 6 * rng.random((n, n)))
    A = None
    for it in range(45):
        A = spl_step(h, U, sea, 2.6e-6, 0.5, 6000.0, dx, 0.0, 0.80)
        h = np.where(sea, 0, ndi.gaussian_filter(h, 0.9))
    print("fine", h.max())
    h *= 2520.0 / h.max()

    # to the final grid
    n = N1; dx = WORLD / n
    H = np.maximum(ndi.zoom(h, 2, order=3), 0)
    H = 0.22 * H + 0.48 * ndi.gaussian_filter(H, 3.0) + 0.30 * ndi.gaussian_filter(H, 7.0)   # broad valleys carry the silhouette
    H *= 2500.0 / H.max()
    Af = ndi.zoom(np.log10(A), 2, order=1)
    seaf = ndi.zoom(ndi.gaussian_filter(sea.astype(np.float32), 0.8), 2, order=3) + 0.35 * fbm(n, 128, 4, 77) > 0.5
    lbl, cnt = ndi.label(~seaf); sz = ndi.sum(~seaf, lbl, range(1, cnt + 1))
    seaf |= np.isin(lbl, 1 + np.nonzero(sz < 60)[0])
    relief = np.clip(H / 700, 0, 1)
    H += (7 * fbm(n, 64, 5, 131, 0.6) + 120 * relief * (fbm(n, 26, 7, 171, 0.52, ridged=True) - 0.45)) * np.clip(H / 60, 0, 1)
    Hn = H / dx; dep = np.zeros_like(Hn); wear = np.zeros_like(Hn)
    droplets(Hn, 1_500_000, 7, dx, dep, wear)
    H = Hn * dx
    print("droplets", H.max())

    # Coast: sea cliffs in some places, wide plains in others; then a reef
    # shelf that drops away into deep water.
    land = ~seaf
    d_in = ndi.distance_transform_edt(land) * dx
    d_out = ndi.distance_transform_edt(~land) * dx
    plain = 130 + 900 * smooth(fbm(n, 9, 3, 301) * 1.5 + 0.35)
    shore = smooth(d_in / plain)
    H = np.where(land, np.maximum(H, 0.5) * (0.07 + 0.93 * shore) + 2.0 * np.clip(d_in / 50, 0, 1) + 5 * np.clip(d_in / 400, 0, 1), H)
    shelf = np.clip(300 * (1 + 1.6 * fbm(n, 8, 5, 211)), 70, 900)
    depth = 1.0 + 7 * np.clip(d_out / shelf, 0, 1) ** 1.3 + 190 * np.clip((d_out - shelf) / 1900, 0, 1) ** 1.1
    H = np.where(land, H, -depth)
    soft = ndi.gaussian_filter(H, 1.0)
    H = np.where(np.abs(H) < 14, soft, H)
    np.save(os.path.join(os.environ.get("TERRAIN_TMP", "/tmp"), "H.npy"), H.astype(np.float32))
    save(H, Af, dep * dx, wear * dx, dx)


def save(H, Af, dep, wear, dx):
    q = np.clip((H - H_MIN) / (H_MAX - H_MIN), 0, 1) * 65535
    q = (np.round(q / 8) * 8).astype(np.uint16)      # 0.4 m steps: compresses far better
    rgb = np.zeros(H.shape + (3,), np.uint8)
    rgb[..., 0] = q >> 8; rgb[..., 1] = q & 255
    Image.fromarray(rgb).save(os.path.join(OUT, "height.webp"), lossless=True, quality=100, method=6, exact=True)
    small = H[::2, ::2]
    ao = sky_visibility(small.astype(np.float32), dx * 2, 20, 16)
    fl = np.clip((Af - 4.2) / 3.2, 0, 1)[::2, ::2]
    dp = np.clip(ndi.gaussian_filter(dep, 1.5) / 5, 0, 1)[::2, ::2]
    aux = np.stack([fl, dp, np.clip(ao, 0, 1)], -1)
    Image.fromarray((aux * 255).astype(np.uint8)).save(os.path.join(OUT, "aux.webp"), quality=88, method=6)
    print("height.webp", os.path.getsize(os.path.join(OUT, "height.webp")) / 1e6, "MB",
          "aux", os.path.getsize(os.path.join(OUT, "aux.webp")) / 1e6)


if __name__ == "__main__":
    main()
