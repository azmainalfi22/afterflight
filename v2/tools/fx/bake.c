// Offline fluid simulation for the smoke and fire flipbooks in assets/fx.
//   gcc -O3 -march=native -ffast-math -fopenmp bake.c -o /tmp/bake -lm
//   /tmp/bake <fireball|puff|trail|splash> <grid> <tile> <frames> <out.raw> [seed]
// The sheets in the game, about 20 minutes on two cores, then pack.py:
//   fireball 192 256 64 fire.raw 5    pack.py fire.raw 256 256 8 ../../assets/fx/fire 84
//   puff 160 192 64 puff.raw 4        pack.py puff.raw 192 192 8 ../../assets/fx/puff 82
//   splash 128 128 32 splash.raw      pack.py splash.raw 128 256 8 ../../assets/fx/splash 84
//   trail 96 128 10 trail.raw 2       pack.py trail.raw 1024 128 1 ../../assets/fx/trail 84
// Each frame is ray-marched once and lit from six sides separately, so the game can relight
// the same smoke for any sun, sky or nearby fire. Output: 8 bytes per pixel, one tile after another:
// right, left, up, down, front (towards viewer), back, opacity, heat.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <omp.h>
typedef float F;
static int NX, NY, NZ, PX;                       // PX: the domain repeats along x (trails)
#define ID(x, y, z) ((size_t)(z) * NX * NY + (size_t)(y) * NX + (x))
#define PAR _Pragma("omp parallel for schedule(static)")
#define EACH for (int z = 0; z < NZ; z++) for (int y = 0; y < NY; y++) for (int x = 0; x < NX; x++)
static inline F mn(F a, F b){ return a < b ? a : b; }
static inline F mx(F a, F b){ return a > b ? a : b; }
static inline F cl(F v, F a, F b){ return mn(mx(v, a), b); }
static inline F mix(F a, F b, F t){ return a + (b - a) * t; }
static inline F sst(F a, F b, F v){ v = cl((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }
static F *alloc(void){ return calloc((size_t)NX * NY * NZ, sizeof(F)); }

// ---- noise -------------------------------------------------------------------------------------
static inline F h3(int x, int y, int z, int s){ unsigned n = (unsigned)x * 1597334673u ^ (unsigned)y * 3812015801u ^ (unsigned)z * 2798796415u ^ (unsigned)s * 1183186591u; n = (n ^ (n >> 15)) * 2246822519u; n ^= n >> 13; n *= 3266489917u; n ^= n >> 16; return n * (1.f / 4294967296.f); }
static F vn(F x, F y, F z, int s, int wx){ int i = floorf(x), j = floorf(y), k = floorf(z); F a = x - i, b = y - j, c = z - k; a = a*a*a*(a*(a*6-15)+10); b = b*b*b*(b*(b*6-15)+10); c = c*c*c*(c*(c*6-15)+10); F r = 0;
  for (int n = 0; n < 8; n++){ int o = n & 1, p = n >> 1 & 1, q = n >> 2; int xi = i + o; if (wx) xi = ((xi % wx) + wx) % wx; r += h3(xi, j + p, k + q, s) * (o ? a : 1 - a) * (p ? b : 1 - b) * (q ? c : 1 - c); } return r * 2 - 1; }
static F fbm(F x, F y, F z, int s, int o, int wx){ F a = .5, r = 0; for (int i = 0; i < o; i++){ r += a * vn(x, y, z, s + i * 17, wx); x *= 2; y *= 2; z *= 2; wx *= 2; a *= .55; } return r; }

// ---- sampling ----------------------------------------------------------------------------------
static inline int wr(int i){ return i < 0 ? i + NX : i >= NX ? i - NX : i; }
static inline F tri(const F *f, F x, F y, F z){
  if (PX){ x = fmodf(x, NX); if (x < 0) x += NX; } else x = cl(x, 0, NX - 1.001f); y = cl(y, 0, NY - 1.001f); z = cl(z, 0, NZ - 1.001f);
  int i = x, j = y, k = z; F a = x - i, b = y - j, c = z - k; int i1 = PX ? wr(i + 1) : i + 1; i = PX ? wr(i) : i;
  const F *p = f + ID(0, j, k), *q = p + NX, *r = p + (size_t)NX * NY, *s = r + NX;
  return mix(mix(mix(p[i], p[i1], a), mix(q[i], q[i1], a), b), mix(mix(r[i], r[i1], a), mix(s[i], s[i1], a), b), c);
}
static F *U, *V, *W, *S, *T, *Q, *P, *D, *t0, *t1, *t2, *n0, *n1, *n2;      // velocities live on the low faces of cells
static inline void velAt(F x, F y, F z, F *o){ o[0] = tri(U, x + .5f, y, z); o[1] = tri(V, x, y + .5f, z); o[2] = tri(W, x, y, z + .5f); }

// MacCormack advection: second order, clamped so it never invents new extremes.
static void advect(const F *f, F *out, F dt, F ox, F oy, F oz, F keep){
  F *a = t0, *b = t1;
#pragma omp parallel for schedule(static)
  EACH { F v[3], X = x + ox, Y = y + oy, Z = z + oz; velAt(X, Y, Z, v); F m[3]; velAt(X - v[0] * dt * .5f, Y - v[1] * dt * .5f, Z - v[2] * dt * .5f, m); a[ID(x, y, z)] = tri(f, x - m[0] * dt, y - m[1] * dt, z - m[2] * dt); }
#pragma omp parallel for schedule(static)
  EACH { F v[3], X = x + ox, Y = y + oy, Z = z + oz; velAt(X, Y, Z, v); b[ID(x, y, z)] = tri(a, x + v[0] * dt, y + v[1] * dt, z + v[2] * dt); }
#pragma omp parallel for schedule(static)
  EACH { size_t i = ID(x, y, z); F v[3], X = x + ox, Y = y + oy, Z = z + oz; velAt(X, Y, Z, v); F px = x - v[0] * dt, py = y - v[1] * dt, pz = z - v[2] * dt;
    F r = a[i] + .5f * (f[i] - b[i]) * keep; int I = floorf(px), J = cl(floorf(py), 0, NY - 2), K = cl(floorf(pz), 0, NZ - 2); if (PX) I = ((I % NX) + NX) % NX; else I = cl(I, 0, NX - 2); int I1 = PX ? wr(I + 1) : I + 1;
    F lo = 1e30f, hi = -1e30f; for (int n = 0; n < 4; n++){ int jj = J + (n & 1), kk = K + (n >> 1); F p = f[ID(I, jj, kk)], q = f[ID(I1, jj, kk)]; lo = mn(lo, mn(p, q)); hi = mx(hi, mx(p, q)); } out[i] = cl(r, lo, hi); }
}

// ---- pressure: geometric multigrid, p = 0 outside ----------------------------------------------
typedef struct { int x, y, z; F *p, *b, *r; } L; static L lv[10]; static int nl;
static void mgInit(void){ int x = NX, y = NY, z = NZ; nl = 0; for (;;){ L *l = &lv[nl++]; size_t n = (size_t)x * y * z; l->x = x; l->y = y; l->z = z; l->p = calloc(n, 4); l->b = calloc(n, 4); l->r = calloc(n, 4); if (x % 2 || y % 2 || z % 2 || mn(x, mn(y, z)) <= 4) break; x /= 2; y /= 2; z /= 2; } }
static inline size_t LI(const L *l, int x, int y, int z){ return ((size_t)z * l->y + y) * l->x + x; }
static inline F nb(const L *l, const F *p, int x, int y, int z){ int X = l->x; F s = 0; size_t i = LI(l, x, y, z); s += x ? p[i - 1] : PX ? p[i + X - 1] : 0; s += x < X - 1 ? p[i + 1] : PX ? p[i - X + 1] : 0; if (y) s += p[i - X]; if (y < l->y - 1) s += p[i + X]; size_t q = (size_t)X * l->y; if (z) s += p[i - q]; if (z < l->z - 1) s += p[i + q]; return s; }
static void smooth(L *l, int n){ for (int k = 0; k < n * 2; k++)
#pragma omp parallel for schedule(static) if (l->z > 16)
  for (int z = 0; z < l->z; z++) for (int y = 0; y < l->y; y++) for (int x = (y + z + k) & 1; x < l->x; x += 2){ size_t i = LI(l, x, y, z); l->p[i] += 1.15f * ((nb(l, l->p, x, y, z) - l->b[i]) * (1.f / 6) - l->p[i]); } }
static void vcycle(int k){ L *l = &lv[k]; if (k == nl - 1){ smooth(l, 40); return; } smooth(l, 2); L *c = &lv[k + 1];
#pragma omp parallel for schedule(static)
  for (int z = 0; z < l->z; z++) for (int y = 0; y < l->y; y++) for (int x = 0; x < l->x; x++){ size_t i = LI(l, x, y, z); l->r[i] = l->b[i] - (nb(l, l->p, x, y, z) - 6 * l->p[i]); }
#pragma omp parallel for schedule(static)
  for (int z = 0; z < c->z; z++) for (int y = 0; y < c->y; y++) for (int x = 0; x < c->x; x++){ F s = 0; for (int n = 0; n < 8; n++) s += l->r[LI(l, x * 2 + (n & 1), y * 2 + (n >> 1 & 1), z * 2 + (n >> 2))]; c->b[LI(c, x, y, z)] = s * .5f; c->p[LI(c, x, y, z)] = 0; }
  vcycle(k + 1);
#pragma omp parallel for schedule(static)
  for (int z = 0; z < l->z; z++) for (int y = 0; y < l->y; y++) for (int x = 0; x < l->x; x++){ int X = x / 2, Y = y / 2, Z = z / 2, A = X + (x & 1 ? 1 : -1), B = Y + (y & 1 ? 1 : -1), C = Z + (z & 1 ? 1 : -1); if (PX) A = (A + c->x) % c->x; F s = 0;
    for (int n = 0; n < 8; n++){ int i = n & 1 ? A : X, j = n & 2 ? B : Y, k2 = n & 4 ? C : Z; if (i < 0 || j < 0 || k2 < 0 || i >= c->x || j >= c->y || k2 >= c->z) continue; s += (n & 1 ? .25f : .75f) * (n & 2 ? .25f : .75f) * (n & 4 ? .25f : .75f) * c->p[LI(c, i, j, k2)]; } l->p[LI(l, x, y, z)] += s; }
  smooth(l, 2); }
static void project(int cycles){ L *l = &lv[0];
#pragma omp parallel for schedule(static)
  EACH { size_t i = ID(x, y, z); F r = x < NX - 1 ? U[i + 1] : PX ? U[i - NX + 1] : U[i], u = y < NY - 1 ? V[i + NX] : V[i], b = z < NZ - 1 ? W[i + (size_t)NX * NY] : W[i]; l->b[i] = (!PX && x == NX - 1) || y == NY - 1 || z == NZ - 1 ? 0 : r - U[i] + u - V[i] + b - W[i] - D[i]; }
  for (int i = 0; i < cycles; i++) vcycle(0);
#pragma omp parallel for schedule(static)
  EACH { size_t i = ID(x, y, z); F p = l->p[i]; U[i] -= p - (x ? l->p[i - 1] : PX ? l->p[i + NX - 1] : 0); V[i] -= p - (y ? l->p[i - NX] : 0); W[i] -= p - (z ? l->p[i - (size_t)NX * NY] : 0); }
}

// Puts back the small curls that the grid smears out.
static void confine(F eps, F dt){
#pragma omp parallel for schedule(static)
  EACH { size_t i = ID(x, y, z); F a[3], b[3], c[3], d[3], e[3], f[3]; velAt(x + 1, y, z, a); velAt(x - 1, y, z, b); velAt(x, y + 1, z, c); velAt(x, y - 1, z, d); velAt(x, y, z + 1, e); velAt(x, y, z - 1, f);
    n0[i] = .5f * (c[2] - d[2] - e[1] + f[1]); n1[i] = .5f * (e[0] - f[0] - a[2] + b[2]); n2[i] = .5f * (a[1] - b[1] - c[0] + d[0]); t2[i] = sqrtf(n0[i] * n0[i] + n1[i] * n1[i] + n2[i] * n2[i]); }
#pragma omp parallel for schedule(static)
  for (int z = 1; z < NZ - 1; z++) for (int y = 1; y < NY - 1; y++) for (int x = PX ? 0 : 1; x < NX - (PX ? 0 : 1); x++){ size_t i = ID(x, y, z); int xa = PX ? wr(x + 1) : x + 1, xb = PX ? wr(x - 1) : x - 1; F gx = t2[ID(xa, y, z)] - t2[ID(xb, y, z)], gy = t2[i + NX] - t2[i - NX], gz = t2[i + (size_t)NX * NY] - t2[i - (size_t)NX * NY], l = 1.f / (sqrtf(gx * gx + gy * gy + gz * gz) + 1e-5f); gx *= l; gy *= l; gz *= l;
    F m = eps * dt * cl(S[i] * 2 + T[i] * 2, 0, 1); U[i] += m * (gy * n2[i] - gz * n1[i]); V[i] += m * (gz * n0[i] - gx * n2[i]); W[i] += m * (gx * n1[i] - gy * n0[i]); }
}

// ---- picture -----------------------------------------------------------------------------------
typedef struct { F ks, kf, sharpLo, sharpHi, spread, gainL, heatPow, zoomX, zoomY; } Look;
static F *sg, *lit[6];
// Light creeps in from one side, slice by slice, spreading a little sideways: soft, self-shadowed smoke.
static void sweep(int axis, int dir, F *out, F spread){
  int n = axis == 0 ? NX : axis == 1 ? NY : NZ, A = axis == 0 ? NY : NX, B = axis == 2 ? NY : NZ; size_t sa = axis == 0 ? NX : 1, sb = axis == 2 ? NX : (size_t)NX * NY, sn = axis == 0 ? 1 : axis == 1 ? NX : (size_t)NX * NY;
  F *cur = malloc(sizeof(F) * A * B), *nx = malloc(sizeof(F) * A * B); for (int i = 0; i < A * B; i++) cur[i] = 1;
  int turns = axis == 0 && PX ? 2 : 1; for (int k = 0; k < n * turns; k++){ int s = dir > 0 ? k % n : n - 1 - k % n;
#pragma omp parallel for schedule(static)
    for (int b = 0; b < B; b++) for (int a = 0; a < A; a++){ size_t i = s * sn + a * sa + b * sb; int c = b * A + a; F l = cur[c], q = (a ? cur[c - 1] : l) + (a < A - 1 ? cur[c + 1] : l) + (b ? cur[c - A] : l) + (b < B - 1 ? cur[c + A] : l); l = mix(l, q * .25f, spread); F e = expf(-sg[i] * .5f); out[i] = l * e; nx[c] = l * e * e; }
    F *t = cur; cur = nx; nx = t; } free(cur); free(nx);
}
static void render(FILE *f, int TX, int TY, Look k){
#pragma omp parallel for schedule(static)
  EACH { size_t i = ID(x, y, z); F s = S[i], fire = sst(.12, .45, T[i]); s *= sst(k.sharpLo, k.sharpHi, s); sg[i] = k.ks * s + k.kf * fire; }
  // Two scattering orders: the direct one and a softer, deeper one.
  static F *save, *deep; if (!save){ save = alloc(); deep = alloc(); } memcpy(save, sg, sizeof(F) * NX * NY * NZ);
  for (int a = 0; a < 3; a++) for (int d = 0; d < 2; d++){ F *o = lit[a * 2 + d]; int dir = d ? 1 : -1;       // 0: light from +axis, 1: from -axis
#pragma omp parallel for schedule(static)
    EACH { size_t i = ID(x, y, z); sg[i] = save[i] * .75f; } sweep(a, dir, o, k.spread);
#pragma omp parallel for schedule(static)
    EACH { size_t i = ID(x, y, z); sg[i] = save[i] * .17f; } sweep(a, dir, deep, .85f);
#pragma omp parallel for schedule(static)
    EACH { size_t i = ID(x, y, z); o[i] = o[i] * .72f + deep[i] * .30f; } }
  memcpy(sg, save, sizeof(F) * NX * NY * NZ);
  unsigned char *img = malloc((size_t)TX * TY * 8); F sx = NX / (F)TX / k.zoomX, sy = NY / (F)TY / k.zoomY; int N = NZ * 3 / 2; F dz = NZ / (F)N;
#pragma omp parallel for schedule(dynamic)
  for (int j = 0; j < TY; j++) for (int i = 0; i < TX; i++){ F x = PX ? (i + .5f) * sx - .5f : NX * .5f + (i + .5f - TX * .5f) * sx - .5f, y = NY * .5f + (TY * .5f - j - .5f) * sy - .5f, tr = 1, c[6] = {0}, e = 0;
    if (y >= 0 && y <= NY - 1 && (PX || (x >= 0 && x <= NX - 1))) for (int n = N - 1; n >= 0 && tr > .003f; n--){ F z = (n + .5f) * dz - .5f, s = tri(sg, x, y, z); if (s < 1e-4f) continue; F a = 1 - expf(-s * dz), w = tr * a, h = tri(T, x, y, z), fr = k.kf * sst(.12, .45, h) / mx(s, 1e-4f); for (int q = 0; q < 6; q++) c[q] += w * tri(lit[q], x, y, z); e += w * cl(fr, 0, 1) * powf(cl(h, 0, 1.3f), 4.f); tr *= 1 - a; }
    unsigned char *o = img + ((size_t)j * TX + i) * 8; for (int q = 0; q < 6; q++) o[q] = cl(sqrtf(c[q] * k.gainL) * 255 + .5f, 0, 255); o[6] = cl((1 - tr) * 255 + .5f, 0, 255); o[7] = cl(powf(e, k.heatPow) * 255 + .5f, 0, 255); }
  fwrite(img, 8, (size_t)TX * TY, f); free(img);
}

int main(int c, char **v){
  const char *kind = v[1]; int n = atoi(v[2]), tile = atoi(v[3]), frames = atoi(v[4]); FILE *f = fopen(v[5], "wb"); int seed = c > 6 ? atoi(v[6]) : 1;
  int trail = !strcmp(kind, "trail"), fire = !strcmp(kind, "fireball"), spl = !strcmp(kind, "splash"); PX = trail;
  NX = trail ? n * 8 : n; NY = spl ? n * 2 : n; NZ = n; int TX = trail ? tile * 8 : tile, TY = spl ? tile * 2 : tile;
  U = alloc(); V = alloc(); W = alloc(); S = alloc(); T = alloc(); Q = alloc(); D = alloc(); t0 = alloc(); t1 = alloc(); t2 = alloc(); n0 = alloc(); n1 = alloc(); n2 = alloc(); sg = alloc(); for (int i = 0; i < 6; i++) lit[i] = alloc(); F *nxt = alloc();
  F g = n / 128.f;                                                  // everything below is written for a 128 grid
  Look lk = { .16f / g, .22f / g, .02f, .22f, .35f, 1.f, .25f, 1, 1 };

  if (spl){                                                         // water: ballistic droplets, thrown up in fingers
    int M = 900000; F *px = malloc(M * 24); srand(seed); omp_set_num_threads(4);
    for (int i = 0; i < M; i++){ F a = h3(i, 1, 0, seed) * 6.2832f, core = h3(i, 2, 0, seed), r = sqrtf(h3(i, 3, 0, seed)) * 7 * g; F n1v = fbm(cosf(a) * 2.2f + 9, sinf(a) * 2.2f + 9, core * 2.f, seed, 5, 0), n2v = fbm(cosf(a) * 7 + 9, sinf(a) * 7 + 9, core * 5.f, seed + 9, 4, 0), n3v = fbm(cosf(a) * 19 + 9, sinf(a) * 19 + 9, core * 11.f, seed + 21, 3, 0); F fing = cl(.72f + n1v * 1.1f + n2v * .9f + n3v * .7f, .12f, 1.5f); int crown = core > .70f; F jet = expf(-core * 5.f);
      F sp = (crown ? .50f : .62f + .55f * jet) * fing * (.30f + .70f * sqrtf(h3(i, 4, 0, seed))), el = crown ? .75f + .35f * h3(i, 5, 0, seed) + n2v * .5f : mix(1.33f, 1.54f, jet) + n2v * .22f; r *= crown ? 1 : .8f; F *p = px + i * 6; p[0] = NX * .5f + cosf(a) * r; p[1] = 2 * g; p[2] = NZ * .5f + sinf(a) * r; F s = sp * 215 * g; p[3] = cosf(a) * cosf(el) * s; p[4] = sinf(el) * s; p[5] = sinf(a) * cosf(el) * s; }
    for (int k = 0; k < frames; k++){ F t = powf((k + .6f) / frames, 1.25f) * 2.5f; memset(S, 0, sizeof(F) * NX * NY * NZ);
      for (int i = 0; i < M; i++){ F *p = px + i * 6, kd = .55f + .9f * h3(i, 7, 0, seed), q = (1 - expf(-kd * t)) / kd, gr = 150 * g; F born = h3(i, 8, 0, seed) * .10f; if (t < born) continue; F X = p[0] + p[3] * q, Z = p[2] + p[5] * q, Y = p[1] + p[4] * q - gr / kd * (t - q); F jig = 2.5f * g * t; X += (h3(i, 9, 0, seed) - .5f) * jig; Y += (h3(i, 10, 0, seed) - .5f) * jig; Z += (h3(i, 11, 0, seed) - .5f) * jig; int a = X, b = Y, d = Z; if (a < 1 || b < 1 || d < 1 || a >= NX - 2 || b >= NY - 2 || d >= NZ - 2) continue; F u = X - a, w = Y - b, o = Z - d, m = .34f / (g * g) * expf(-t * .35f);
        for (int e = 0; e < 8; e++) S[ID(a + (e & 1), b + (e >> 1 & 1), d + (e >> 2))] += m * ((e & 1) ? u : 1 - u) * ((e >> 1 & 1) ? w : 1 - w) * ((e >> 2) ? o : 1 - o); }
      Look w = lk; w.ks = .30f / g; w.kf = 0; w.sharpLo = -1; w.sharpHi = 0; w.spread = .5f; render(f, TX, TY, w); }
    fclose(f); return 0;
  }

  mgInit(); F R = (trail ? 15 : fire ? 13 : 20) * g; int wx = 24;
#pragma omp parallel for schedule(static)
  EACH { size_t i = ID(x, y, z); F X = (x - NX * .5f) / g, Y = (y - NY * (fire ? .35f : .46f)) / g, Z = (z - NZ * .5f) / g, r;
    F q = 1 / (R / g); if (trail){ F xx = x * (F)wx / NX; F oy = fbm(xx * .5f, 3.1f, 7.7f, seed + 5, 3, wx / 2) * 5, oz = fbm(xx * .5f, 9.1f, 1.7f, seed + 9, 3, wx / 2) * 5; Y -= oy; Z -= oz; r = sqrtf(Y * Y + Z * Z) * q; F nn = fbm(xx, Y * .16f + 5, Z * .16f + 5, seed, 5, wx); r += nn * 1.5f; S[i] = sst(1.15f, .6f, r) * 1.2f;
      F k = 150 * g * sst(1.9f, .3f, r); U[i] = k * (.8f * fbm(xx, Y * .2f, Z * .2f, seed + 40, 4, wx) + .35f); V[i] = k * fbm(xx, Y * .2f, Z * .2f, seed + 60, 4, wx) * 1.5f; W[i] = k * fbm(xx, Y * .2f, Z * .2f, seed + 80, 4, wx) * 1.5f; continue; }
    r = sqrtf(X * X + Y * Y + Z * Z) * q; F fr = fire ? 1.9f : 1.5f, nn = fbm(X * q * fr + 9, Y * q * fr + 9, Z * q * fr + 9, seed, 5, 0); F rr = r + nn * (fire ? 1.15f : 1.1f);
    F in = sst(1.15f, .75f, rr), l = 1 / (r / q + 1e-3f), jet = 1 + 1.6f * fbm(X * l * 2.2f + 3, Y * l * 2.2f + 3, Z * l * 2.2f + 3, seed + 30, 3, 0);
    F k = (fire ? 150 : 88) * g * in * jet * mn(r, 1.2f); U[i] = X * l * k; V[i] = Y * l * k; W[i] = Z * l * k;
    if (fire){ Q[i] = in * (1.0f + .8f * nn); T[i] = in * 1.0f; S[i] = in * .1f; } else S[i] = in * 1.15f; }
  F life = trail ? 2.6f : fire ? 3.0f : 3.2f, t = 0, pw = trail ? 1.5f : 1.55f;
  for (int k = 0; k < frames; k++){ F tk = powf((k + .35f) / (frames - 1.f), pw) * life; int sub = 0;
    while (t < tk - 1e-5f){ F vm = 1; 
#pragma omp parallel for reduction(max : vm)
      EACH { size_t i = ID(x, y, z); F a = fabsf(U[i]) + fabsf(V[i]) + fabsf(W[i]); if (a > vm) vm = a; }
      F dt = mn(tk - t, mn(.045f, 4.5f / vm)); t += dt; sub++;
#pragma omp parallel for schedule(static)
      EACH { size_t i = ID(x, y, z); D[i] = 0; if (fire){ F b = mn(Q[i], dt * (4.2f * sst(.12f, .4f, T[i]) * (.35f + Q[i]))); Q[i] -= b; T[i] = mn(T[i] + b * 2.4f, 1.25f); S[i] += b * 1.35f; D[i] = b * 1.9f / dt * 1.f; T[i] -= dt * (.24f * T[i] + .85f * powf(T[i], 3)); if (T[i] < 0) T[i] = 0; }
        S[i] *= 1 - dt * (trail ? .30f : fire ? .13f : .34f); F by = (fire ? 42 * T[i] - 1.2f * S[i] : trail ? 0 : 3.f * S[i]) * g * dt; V[i] += by; }
      // Fine stirring where there is something to stir keeps the edges ragged.
      { F am = (fire ? 34 : trail ? 40 : 22) * g * dt, fq = (trail ? .115f : .085f) / g; int s = seed + 300 + (int)(t * 9);
#pragma omp parallel for schedule(static)
        EACH { size_t i = ID(x, y, z); F m = cl(S[i] + T[i], 0, 1); if (m < .02f) continue; m *= am; if (trail){ F xx = x * 36.f / NX; U[i] += m * vn(xx, y * fq, z * fq, s, 36); V[i] += m * vn(xx, y * fq + 31, z * fq, s + 5, 36); W[i] += m * vn(xx, y * fq, z * fq + 31, s + 9, 36); } else { U[i] += m * vn(x * fq, y * fq, z * fq, s, 0); V[i] += m * vn(x * fq + 31, y * fq, z * fq, s + 5, 0); W[i] += m * vn(x * fq, y * fq + 31, z * fq, s + 9, 0); } } }
      confine((fire ? 5.5f : trail ? 4.f : 3.6f) * (1 - .75f * t / life), dt); project(2);
      advect(U, n0, dt, -.5f, 0, 0, .9f); advect(V, n1, dt, 0, -.5f, 0, .9f); advect(W, n2, dt, 0, 0, -.5f, .9f); F damp = 1 - dt * (trail ? .8f : fire ? .55f : .9f);
#pragma omp parallel for schedule(static)
      EACH { size_t i = ID(x, y, z); int e = mn(mn(y, NY - 1 - y), mn(z, NZ - 1 - z)); if (!PX) e = mn(e, mn(x, NX - 1 - x)); F q = damp * cl(.55f + e * .11f, 0, 1); U[i] = n0[i] * q; V[i] = n1[i] * q; W[i] = n2[i] * q; }   // calm the open edge
      F *fl[3] = { S, T, Q }; for (int i = 0; i < (fire ? 3 : 1); i++){ advect(fl[i], nxt, dt, 0, 0, 0, 1); memcpy(fl[i], nxt, sizeof(F) * NX * NY * NZ); }
    }
    render(f, TX, TY, lk); fflush(f); fprintf(stderr, "%s %d/%d t %.2f sub %d\n", kind, k + 1, frames, t, sub);
  }
  fclose(f); return 0;
}
