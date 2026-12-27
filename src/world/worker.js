// Unpacks a region off the main thread: relief, land cover, street plan and
// every building of a city as ready-to-upload vertex data.
import { earcut } from '../../vendor/earcut.min.js';
import { carve } from '../game/routes.js';
import { SIZES, span } from './sizes.js';

const WORLD = 40960, HN = 2048, HMIN = -220, HSPAN = 3220, CHUNK = 1024;

async function pixels(url) {
  const b = await createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = new OffscreenCanvas(b.width, b.height), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(b, 0, 0); return x.getImageData(0, 0, b.width, b.height).data;
}

async function unpack(url) {
  const buf = await new Response((await fetch(url)).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(buf).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), T = { i2: Int16Array, u2: Uint16Array, i4: Int32Array }, a = {};
  for (const [k, [t, o, l]] of Object.entries(meta.arrays)) a[k] = new T[t](buf, 4 + n + o, l); return { meta, a };
}

// Walk rings stored as quarter-metre deltas; calls fn(ring index, Float32 xy pairs).
function rings(N, P, fn) { const xy = []; for (let r = 0, p = 0; r < N.length; r++) { xy.length = 0; let x = 0, z = 0; for (let i = 0; i < N[r]; i++) { x += P[p++]; z += P[p++]; xy.push(x / 4, z / 4); } fn(r, xy); } }

function paint(d, size) {                                   // R roads, G green, B water, over the surveyed core
  const [x0, z0, x1, z1] = d.meta.core, c = new OffscreenCanvas(size, size), g = c.getContext('2d', { alpha: false }), a = d.a; g.fillStyle = '#000'; g.fillRect(0, 0, size, size);
  g.setTransform(size / (x1 - x0), 0, 0, size / (z1 - z0), -x0 * size / (x1 - x0), -z0 * size / (z1 - z0)); g.globalCompositeOperation = 'lighten'; g.lineJoin = g.lineCap = 'round';
  const line = (xy, close) => { g.moveTo(xy[0], xy[1]); for (let i = 2; i < xy.length; i += 2) g.lineTo(xy[i], xy[i + 1]); if (close) g.closePath(); };
  for (const [H, N, P, col] of [[a.pH, a.pN, a.pP, '#00ff00'], [a.wH, a.wN, a.wP, '#0000ff']]) { let k = 0, left = H[0]; g.fillStyle = col; g.beginPath(); rings(N, P, (r, xy) => { line(xy, true); if (--left === 0) { g.fill('evenodd'); g.beginPath(); left = H[++k]; } }); }
  { const H = a.bH; let b = 0, left = H[3]; g.fillStyle = g.strokeStyle = '#400000'; g.lineWidth = 46; g.beginPath(); rings(a.bN, a.bP, (r, xy) => { if (H[b * 4 + 1] - H[b * 4] > 380 && H[b * 4 + 2] < 4) line(xy, true); if (--left === 0) left = H[++b * 4 + 3]; }); g.fill(); g.stroke(); }   // paved ground around towers
  const W = [5, 10, 15, 21, 5], C = ['#600000', '#980000', '#c80000', '#ff0000', '#480000'], roads = [[], [], [], [], []]; rings(a.rN, a.rP, (r, xy) => roads[a.rH[r]].push(xy.slice()));
  for (const k of [4, 1, 2, 3]) { g.strokeStyle = C[k]; g.lineWidth = W[k]; g.beginPath(); for (const xy of roads[k]) line(xy); g.stroke(); }
  // For lane markings: R = metres right of the road's middle (128 = 0, ten steps a metre), G = kind * 64 + heading.
  const L = Math.min(size, 4096), c2 = new OffscreenCanvas(L, L), k2 = c2.getContext('2d', { alpha: false }); k2.setTransform(L / (x1 - x0), 0, 0, L / (z1 - z0), -x0 * L / (x1 - x0), -z0 * L / (z1 - z0));
  for (const k of [1, 2, 3]) { const h = W[k] / 2 + 2.6; for (const xy of roads[k]) for (let i = 2; i < xy.length; i += 2) {
    const X = xy[i - 2], Z = xy[i - 1], dx = xy[i] - X, dz = xy[i + 1] - Z, l = Math.hypot(dx, dz); if (l < .5) continue; const ux = dx / l, uz = dz / l, nx = -uz * h, nz = ux * h, G = k * 64 + Math.round(((Math.atan2(uz, ux) + Math.PI) % Math.PI) / Math.PI * 63), q = k2.createLinearGradient(X - nx, Z - nz, X + nx, Z + nz), e = Math.round(h * 10);
    q.addColorStop(0, `rgb(${128 - e},${G},0)`); q.addColorStop(1, `rgb(${128 + e},${G},0)`); k2.fillStyle = q; k2.beginPath(); const a = Math.min(1.5, l / 2), ax = ux * a, az = uz * a; k2.moveTo(X - nx - ax, Z - nz - az); k2.lineTo(X + nx - ax, Z + nz - az); k2.lineTo(xy[i] + nx + ax, xy[i + 1] + nz + az); k2.lineTo(xy[i] - nx + ax, xy[i + 1] - nz + az); k2.fill(); } }
  return { map: c.transferToImageBitmap(), lanes: c2.transferToImageBitmap(), roads };
}

const convex = (q) => { const n = q.length; for (let i = 0; i < n; i += 2) { const ax = q[(i + 2) % n] - q[i], az = q[(i + 3) % n] - q[i + 1], bx = q[(i + 4) % n] - q[(i + 2) % n], bz = q[(i + 5) % n] - q[(i + 3) % n]; if ((ax * bz - az * bx) / (Math.hypot(ax, az) * Math.hypot(bx, bz) + 1e-6) < -.12) return false; } return true; };

// 8 x int16 per vertex: x z in 1/4 m, y in 1/10 m, window bays along the wall, top, foot, facing angle, style + seed (+128: roof).
// Corners are shared between faces: a face takes its angle from the last corner of each of its triangles.
class Mesh16 {
  constructor() { this.v = new Int16Array(1 << 19); this.i = new Uint32Array(1 << 18); this.nv = this.ni = 0; }
  room(v, i) { if ((this.nv + v) * 8 > this.v.length) { const n = new Int16Array(this.v.length * 2); n.set(this.v); this.v = n; } if (this.ni + i > this.i.length) { const n = new Uint32Array(this.i.length * 2); n.set(this.i); this.i = n; } }
  vert(x, y, z, al, top, foot, ang, tag) { const o = this.nv * 8, v = this.v; v[o] = x * 4; v[o + 1] = y * 10; v[o + 2] = z * 4; v[o + 3] = al; v[o + 4] = top * 10; v[o + 5] = foot * 10; v[o + 6] = ang * 10430; v[o + 7] = tag; return this.nv++; }
  tri(a, b, c) { const i = this.i; i[this.ni++] = a; i[this.ni++] = b; i[this.ni++] = c; }
  ring(q, s, e, lo, hi, top, foot, tag, bay = 4) {          // corners s..e of q as one closed band of wall; every side holds a whole number of bays
    const n = e - s, b = this.nv; this.room(n * 2 + 2, n * 6); let al = 0;
    for (let k = 0; k <= n; k++) {
      const i = (s + k % n) * 2, j = (s + (k + 1) % n) * 2, dx = q[j] - q[i], dz = q[j + 1] - q[i + 1], g = Math.atan2(-dx, dz), a = b + k * 2;
      this.vert(q[i], lo, q[i + 1], al, top, foot, g, tag); this.vert(q[i], hi, q[i + 1], al, top, foot, g, tag); al += Math.round(Math.hypot(dx, dz) / bay + .08);
      if (k < n) { this.tri(a + 1, a + 2, a); this.tri(a + 3, a + 2, a + 1); }
    }
  }
  cap(q, holes, y, top, foot, tag) { const n = q.length / 2, t = earcut(q, holes.length ? holes : null, 2); this.room(n, t.length); const b = this.nv; for (let i = 0; i < n; i++) this.vert(q[i * 2], y, q[i * 2 + 1], 0, top, foot, 0, tag | 128); for (let k = 0; k < t.length; k += 3) this.tri(b + t[k], b + t[k + 2], b + t[k + 1]); }
  prism(q, holes, lo, hi, foot, tag, sink = 0, bay = 4) { const S = [0, ...holes, q.length / 2]; for (let r = 0; r < S.length - 1; r++) this.ring(q, S[r], S[r + 1], lo, hi, hi, foot, tag, bay); this.cap(q, holes, hi - sink, hi, foot, tag); }
  rim(q, s, e, y, top, foot, tag, w) {                      // the flat top of a parapet; its inner side is the back of the outer wall
    const n = e - s, o = q.slice(s * 2, e * 2), u = shrink(o, w), b = this.nv; this.room(n * 2, n * 6); for (const p of [o, u]) for (let k = 0; k < n; k++) this.vert(p[k * 2], y, p[k * 2 + 1], 0, top, foot, 0, tag | 128);
    for (let k = 0; k < n; k++) { const j = (k + 1) % n; this.tri(b + k, b + n + k, b + j); this.tri(b + j, b + n + k, b + n + j); }
  }
  slopes(q, u, y, rise, top, foot, tag) {                   // roof planes from the eaves q up to the smaller outline u (points of u may repeat)
    const n = q.length / 2, b = this.nv; this.room(n * 2, n * 6); for (let k = 0; k < n; k++) { const j = (k + 1) % n; this.vert(q[k * 2], y, q[k * 2 + 1], 0, top, foot, Math.atan2(-(q[j * 2] - q[k * 2]), q[j * 2 + 1] - q[k * 2 + 1]), tag | 128); } for (let k = 0; k < n; k++) this.vert(u[k * 2], y + rise, u[k * 2 + 1], 0, top, foot, 0, tag | 128);
    for (let k = 0; k < n; k++) { const j = (k + 1) % n; this.tri(b + n + j, b + j, b + k); if (Math.hypot(u[k * 2] - u[j * 2], u[k * 2 + 1] - u[j * 2 + 1]) > .05) this.tri(b + n + k, b + n + j, b + k); }
  }
}

const area2 = (q, s = 0, e = q.length / 2) => { let a = 0; for (let i = s; i < e; i++) { const j = i + 1 < e ? i + 1 : s; a += q[i * 2] * q[j * 2 + 1] - q[j * 2] * q[i * 2 + 1]; } return a; };
function turn(q, s, e, sign) { if (area2(q, s, e) * sign < 0) for (let i = s * 2, j = e * 2 - 2; i < j; i += 2, j -= 2) { let t = q[i]; q[i] = q[j]; q[j] = t; t = q[i + 1]; q[i + 1] = q[j + 1]; q[j + 1] = t; } }
function shrink(q, w) {                                     // moves every side of an outline inwards by w metres (outwards if negative)
  const n = q.length, o = new Array(n); for (let i = 0; i < n; i += 2) { const h = (i + n - 2) % n, j = (i + 2) % n; let ax = q[i + 1] - q[h + 1], az = q[h] - q[i], bx = q[j + 1] - q[i + 1], bz = q[i] - q[j], l = Math.hypot(ax, az) || 1; ax /= l; az /= l; l = Math.hypot(bx, bz) || 1; bx /= l; bz /= l; const k = w / Math.max(.5, 1 + ax * bx + az * bz); o[i] = q[i] - (ax + bx) * k; o[i + 1] = q[i + 1] - (az + bz) * k; } return o;
}
const sound = (q, u) => { for (let i = 0, n = q.length; i < n; i += 2) { const j = (i + 2) % n, x = q[j] - q[i], z = q[j + 1] - q[i + 1]; if (x * (u[j] - u[i]) + z * (u[j + 1] - u[i + 1]) < .12 * (x * x + z * z)) return false; } return true; };
function clear(q, x, z, r) {                                // is a round spot inside an outline and r metres from its sides?
  let inside = false; for (let i = 0, n = q.length, j = n - 2; i < n; j = i, i += 2) { const X = q[j], Z = q[j + 1], dx = q[i] - X, dz = q[i + 1] - Z, t = Math.max(0, Math.min(1, ((x - X) * dx + (z - Z) * dz) / (dx * dx + dz * dz + 1e-6))); if (Math.hypot(x - X - dx * t, z - Z - dz * t) < r) return false; if ((q[i + 1] > z) !== (Z > z) && x < (X - q[i]) * (z - q[i + 1]) / (Z - q[i + 1]) + q[i]) inside = !inside; } return inside;
}
const round = (x, z, r, n, a = 0) => { const o = []; for (let i = 0; i < n; i++) o.push(x + Math.cos(a + i / n * 6.2832) * r, z + Math.sin(a + i / n * 6.2832) * r); return o; };
// Width of a window bay by building style; city.js draws them with the same rule.
const bayOf = (st, seed, H) => { const r1 = seed * .7548 % 1, r2 = seed * .5698 % 1; return st === 1 ? 3.2 : st === 2 ? 1.6 + r2 : st === 3 ? 7 : H >= 26 && r2 > .55 ? 4.2 : 2.7 + r1 * 1.2; };
const HOUSES = { sydney: 96, melbourne: 96, sanfrancisco: 40, newyork: 12 };   // per cent of small buildings with a pitched roof

function buildings(d, ground, skip, name) {
  const { bH, bN, bP } = d.a, cells = new Map(); let b = 0, left = bH[3], pts = [], holes = [], cx = 0, cz = 0;
  const [x0, z0, x1, z1] = d.meta.core, GW = 2048, roofC = new OffscreenCanvas(GW, GW), g = roofC.getContext('2d', { alpha: false, willReadFrequently: true }); g.setTransform(GW / (x1 - x0), 0, 0, GW / (z1 - z0), -x0 * GW / (x1 - x0), -z0 * GW / (z1 - z0)); g.globalCompositeOperation = 'lighten';
  // sites of hand-made bridges: leave out the map's own version
  const near = (x, z) => skip.some(s => { const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], l = dx * dx + dz * dz, t = Math.max(-.02, Math.min(1.02, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / l)); return Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t) < s.width * .5 + 26; });
  const done = () => {
    if (near(cx, cz) && bH[b * 4 + 1] - bH[b * 4] > 120) { pts = []; holes = []; left = bH[++b * 4 + 3]; return; }
    const lo = bH[b * 4] / 10, hi = bH[b * 4 + 1] / 10, st = bH[b * 4 + 2], k = Math.floor(cx / CHUNK) + ',' + Math.floor(cz / CHUNK); let c = cells.get(k); if (!c) cells.set(k, c = { x: (Math.floor(cx / CHUNK) + .5) * CHUNK, z: (Math.floor(cz / CHUNK) + .5) * CHUNK, big: [], small: [] });
    const v = Math.min(255, Math.ceil(hi / 2.2)); g.fillStyle = `rgb(${v},0,0)`; g.beginPath(); const S = [0, ...holes, pts.length / 2]; for (let r = 0; r < S.length - 1; r++) { g.moveTo(pts[S[r] * 2], pts[S[r] * 2 + 1]); for (let i = S[r] + 1; i < S[r + 1]; i++) g.lineTo(pts[i * 2], pts[i * 2 + 1]); g.closePath(); } g.fill('evenodd');
    (hi - lo > 17 || (st === 3 && pts.length < 60) ? c.big : c.small).push([pts, holes, lo, hi, st, cx, cz]); pts = []; holes = []; left = bH[++b * 4 + 3];
  };
  rings(bN, bP, (r, xy) => { if (pts.length) holes.push(pts.length / 2); else { cx = cz = 0; for (let i = 0; i < xy.length; i += 2) { cx += xy[i]; cz += xy[i + 1]; } cx /= xy.length / 2; cz /= xy.length / 2; } for (const v of xy) pts.push(v); if (--left === 0) done(); });

  rings(d.a.gN, d.a.gP, (r, xy) => {
    let L = 0; const n = xy.length / 2; for (let i = 1; i < n; i++) L += Math.hypot(xy[i * 2] - xy[i * 2 - 2], xy[i * 2 + 1] - xy[i * 2 - 1]); const m = (n >> 1) * 2, w = [5, 9, 13, 18, 7][d.a.gH[r]] / 2; if (near((xy[0] + xy[xy.length - 2]) / 2, (xy[1] + xy[xy.length - 1]) / 2) || near(xy[m], xy[m + 1])) return;
    const ya = Math.max(3, ground(xy[0], xy[1])) + 1.2, yb = Math.max(3, ground(xy[n * 2 - 2], xy[n * 2 - 1])) + 1.2, rise = Math.min(24, L * .035), k = Math.floor(xy[m] / CHUNK) + ',' + Math.floor(xy[m + 1] / CHUNK); let c = cells.get(k); if (!c) return; const at = (s) => ya + (yb - ya) * s + rise * Math.sin(Math.PI * s); let s = 0;
    for (let i = 1; i < n; i++) { const X = xy[i * 2 - 2], Z = xy[i * 2 - 1], U = xy[i * 2], V = xy[i * 2 + 1], l = Math.hypot(U - X, V - Z), parts = Math.max(1, Math.round(l / 60)), nx = -(V - Z) / l * w, nz = (U - X) / l * w;
      for (let q = 0; q < parts; q++) { const a = q / parts, e = (q + 1) / parts, h0 = at((s + l * a) / L), h1 = at((s + l * e) / L), h = Math.max(h0, h1); const ax = X + (U - X) * a, az = Z + (V - Z) * a, bx = X + (U - X) * e, bz = Z + (V - Z) * e; c.big.push([[ax + nx, az + nz, ax - nx, az - nz, bx - nx, bz - nz, bx + nx, bz + nz], [], h - 2.4, h, 6, ax, az]); if (l * a > 5 || q) c.big.push([[ax + nx * .5 + 1, az + nz * .5 + 1, ax + nx * .5 - 1, az + nz * .5 - 1, ax - nx * .5 - 1, az - nz * .5 - 1, ax - nx * .5 + 1, az - nz * .5 + 1], [], -4, h - 2, 6, ax, az]); } s += l; }
  });

  const chunks = [];
  for (const c of cells.values()) {
    const m = new Mesh16(), extra = []; let far = 0, top = 0, bot = 1e9; const every = c.big.concat(c.small); for (const b of every) b[7] = b[4] === 6 ? 60 : b[3] - b[2] + .35 * Math.sqrt(Math.abs(area2(b[0], 0, b[1][0] ?? b[0].length / 2)) / 2); every.sort((a, b) => b[7] - a[7]); const cut = [];   // the largest first: from afar only the first few are drawn
    {
      for (const [p, h, lo, hi, st, x, z, size] of every) {
        while (cut.length < SIZES.length && size < SIZES[cut.length]) cut.push(m.ni);
        const seed = (Math.abs(Math.floor(x * 7.13 + z * 3.77)) % 97) + 1, foot = lo + 2, tag = st * 256 + seed, q = p.map((v, i) => v - (i & 1 ? c.z : c.x)), n = q.length / 2, tall = hi - lo > 90, S = [0, ...h, n]; for (let r = 0; r < S.length - 1; r++) turn(q, S[r], S[r + 1], r ? -1 : 1);
        const area = area2(q, 0, S[1]) / 2, bay = bayOf(st, seed, hi - foot), base = st !== 6 && lo < ground(x, z) + 3 ? lo - 7 : lo; let y = hi; bot = Math.min(bot, base);
        if (st === 6) { m.prism(q, h, lo, hi, foot, tag); top = Math.max(top, hi); continue; }
        if (st === 0 && !h.length && n < 9 && hi - lo < 14.6 && area < 460 && seed < (HOUSES[name] ?? 50)) {   // a house: tiled slopes with eaves
          const e = shrink(q, -.4); let u = null, rise = 0; if (n === 4) { const L = (i) => Math.hypot(e[(i * 2 + 2) % 8] - e[i * 2], e[(i * 2 + 3) % 8] - e[i * 2 + 1]), k = L(0) + L(2) >= L(1) + L(3) ? 1 : 0, w = Math.min(L(k), L(k + 2)) / 2; rise = w * .62; const mid = (i, o) => { const a = i * 2, b = (a + 2) % 8, d = (o * 2) % 8, g = (d + 2) % 8, X = (e[a] + e[b]) / 2, Z = (e[a + 1] + e[b + 1]) / 2, dx = (e[d] + e[g]) / 2 - X, dz = (e[d + 1] + e[g + 1]) / 2 - Z, l = Math.hypot(dx, dz) || 1, t = Math.min(w, l * .5); return [X + dx / l * t, Z + dz / l * t]; }, A = mid(k, k + 2), B = mid(k + 2, k); u = []; for (let i = 0; i < 4; i++) u.push(...(i === k || i === k + 1 ? A : B)); }
          else { const d = Math.min(3.6, Math.sqrt(area) * .24); u = shrink(e, d); rise = d * .62; if (!sound(e, u)) u = null; }
          if (u) { m.ring(q, 0, n, base, hi, hi, foot, tag, bay); m.slopes(e, u, hi - .15, rise, hi, foot, 7 * 256 + seed); if (n !== 4) m.cap(u, [], hi - .15 + rise, hi, foot, 7 * 256 + seed); top = Math.max(top, hi + rise); continue; }
        }
        const sink = st === 4 ? 0 : hi - lo > 17 ? 1.1 : .55, trim = (st === 2 || st === 3 ? 9 : 8) * 256 + seed; m.prism(q, h, base, hi, foot, tag, sink, bay); if (sink > 1) extra.push(() => { for (let r = 0; r < S.length - 1; r++) m.rim(q, S[r], S[r + 1], hi, hi, foot, trim, .45); });
        // plant rooms and setbacks give flat map boxes a skyline
        const X = x - c.x, Z = z - c.z; let up = q, deck = hi - sink; if (hi - lo > 28 && !h.length && area > 160 && q.length <= 24 && convex(q)) for (let s = 0; s < (tall ? 2 : 1); s++) { const f = (tall ? .74 - s * .3 : .46) - (seed % 5) * .03, e = tall ? 3.5 + (seed % 7) + s * 3 : 3.2 + (seed % 3); up = q.map((v, i) => (i & 1 ? Z + (v - Z) * f : X + (v - X) * f)); m.prism(up, [], deck - .2, y + e, foot, (tall && !s ? st : 5) * 256 + seed, 0, bay); y += e; deck = y; } top = Math.max(top, y);
        if (st < 4 && area > 110) extra.push(() => {        // machinery, stair heads and water tanks
          let r = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453); const rnd = () => (r = (r * 16807.3 + .137) % 1), on = up === q ? deck : hi - sink, a = Math.atan2(q[3] - q[1], q[2] - q[0]), x0 = Math.min(...q.filter((_, i) => !(i & 1))), z0 = Math.min(...q.filter((_, i) => i & 1)), x1 = Math.max(...q.filter((_, i) => !(i & 1))), z1 = Math.max(...q.filter((_, i) => i & 1)), spot = (R) => { for (let t = 0; t < 5; t++) { const X = x0 + (x1 - x0) * rnd(), Z = z0 + (z1 - z0) * rnd(); if (clear(q, X, Z, R) && (up === q || !clear(up, X, Z, 0) && Math.hypot(X - x + c.x, Z - z + c.z) > R)) return [X, Z]; } return null; };
          const put = (w, d, hh, t, lift = 0) => { const s = spot(Math.max(w, d) * .5 + .9); if (!s) return; const C = Math.cos(a), D = Math.sin(a), b = []; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.push(s[0] + (C * i * w - D * j * d) / 2, s[1] + (D * i * w + C * j * d) / 2); m.prism(b, [], on + lift, on + lift + hh, foot, t * 256 + seed); };
          const n = Math.min(hi - lo > 17 ? 7 : 2, Math.floor(area / (hi - lo > 17 ? 210 : 260) + rnd())); if (hi - lo > 12 && area > 150) put(3.2, 5.2, 2.7, 8); for (let k = 0; k < n; k++) { const b = rnd(); put(1.6 + b * 2.6, 1.6 + rnd() * 3.4, 1 + b * 1.3, 9, .25); }
          if (name === 'newyork' && hi - lo > 21 && hi - lo < 95 && area < 1500 && rnd() < .5) { const s = spot(3.2); if (s) { const R = 1.9 + rnd() * .6, H = 3.6 + rnd(), b = round(s[0], s[1], R, 7, a), y = on + 2.6; m.ring(round(s[0], s[1], R * .7, 4, a), 0, 4, on, y, y, foot, 9 * 256 + seed); m.ring(b, 0, 7, y, y + H, y + H, foot, 10 * 256 + seed); m.slopes(shrink(b, -.15), round(s[0], s[1], 0, 7), y + H, R * .62, y + H, foot, 10 * 256 + seed); top = Math.max(top, y + H + 1.5); } }
        });
      }
      while (cut.length < SIZES.length) cut.push(m.ni); far = cut[SIZES.indexOf(20)];
    }
    const mid = m.ni; for (const f of extra) f(); if (m.ni) chunks.push({ x: c.x, z: c.z, top, bot, far, mid, cut, v: m.v.slice(0, m.nv * 8), i: m.nv < 65536 ? new Uint16Array(m.i.subarray(0, m.ni)) : m.i.slice(0, m.ni) });
  }
  const px = g.getImageData(0, 0, GW, GW).data, roofs = new Uint8Array(GW * GW); for (let i = 0; i < roofs.length; i++) roofs[i] = px[i * 4];
  const MW = GW / 2, mass = new Uint8Array(MW * MW), sx = (x1 - x0) / MW, sz = (z1 - z0) / MW; for (let j = 0, k = 0; j < MW; j++) for (let i = 0; i < MW; i++, k++) { const a = j * 2 * GW + i * 2, n = roofs[a] + roofs[a + 1] + roofs[a + GW] + roofs[a + GW + 1]; if (n) { const c = (roofs[a] > 0) + (roofs[a + 1] > 0) + (roofs[a + GW] > 0) + (roofs[a + GW + 1] > 0); mass[k] = Math.max(0, Math.min(255, (n * 2.2 - c * Math.max(0, ground(x0 + (i + .5) * sx, z0 + (j + .5) * sz))) / 8)); } }
  return { chunks, roofs, mass };
}

// Traffic on every road, as cars that slide from a to b: x y z, x y z, phase, speed. Cars of one lane share a speed.
function traffic(roads, ground, max, left) {
  const o = [], LANES = [0, [2.4], [1.9, 5.3], [1.9, 5.4, 8.8]]; for (const k of [3, 2, 1]) for (const xy of roads[k]) for (let i = 2; i < xy.length; i += 2) {
    const X = xy[i - 2], Z = xy[i - 1], U = xy[i], V = xy[i + 1], l = Math.hypot(U - X, V - Z); if (l < 26 || k === 1 && l < 60) continue; const nx = -(V - Z) / l, nz = (U - X) / l, ya = ground(X, Z) + .35, yb = ground(U, V) + .35;
    for (const s of [1, -1]) for (const w of LANES[k]) { const n = Math.floor(l / (k === 3 ? 62 : k === 2 ? 74 : 150) * (.5 + Math.random()) + Math.random()), v = (k === 3 ? 21 : 12) * (.8 + Math.random() * .4) / l, e = w * s, A = [X + nx * e, ya, Z + nz * e], B = [U + nx * e, yb, V + nz * e], f = (s > 0) !== left; for (let q = 0; q < n; q++) o.push(...(f ? A : B), ...(f ? B : A), (q + Math.random() * .6) / n, v); }
    if (o.length > max * 8) return new Float32Array(o); }
  return new Float32Array(o);
}

onmessage = async ({ data: { id, base, name, city, mapSize, cars, bridges } }) => {
  let k = 0; const got = w => v => { postMessage({ id, step: k += w }); return v; };                      // downloads are most of the wait, the unpacking is the rest
  try {
    const [h, aux, d] = await Promise.all([pixels(base + (city ? `cities/${name}-h.webp` : 'terrain/height.webp')).then(got(.45)), pixels(base + (city ? `cities/${name}-a.webp` : 'terrain/aux.webp')).then(got(.15)), city ? unpack(base + `cities/${name}.bin.gz`).then(got(.25)) : null]);
    const H = new Float32Array(HN * HN); for (let i = 0; i < H.length; i++) H[i] = HMIN + (h[i * 4] * 256 + h[i * 4 + 1]) * (HSPAN / 65535); const out = { id, H, span: span(H, HN), aux: new Uint8Array(aux.buffer) }, move = [H.buffer, aux.buffer];
    if (!city) { const T = H.slice(), n = HN; for (let y = 1; y < n - 1; y++) for (let x = 1, k = y * n + 1; x < n - 1; x++, k++) H[k] = T[k] * .3 + (T[k - 1] + T[k + 1] + T[k - n] + T[k + n]) * .125 + (T[k - n - 1] + T[k - n + 1] + T[k + n - 1] + T[k + n + 1]) * .05; carve(H, n, WORLD); }   // take the knife edges off the ridges
    if (city) {
      const ground = (x, z) => { const u = Math.min(HN - 1, Math.max(0, Math.round((x / WORLD + .5) * HN - .5))), v = Math.min(HN - 1, Math.max(0, Math.round((z / WORLD + .5) * HN - .5))); return H[v * HN + u]; };
      const p = paint(d, mapSize), b = buildings(d, ground, bridges || [], name); Object.assign(out, { meta: { core: d.meta.core, landmarks: d.meta.landmarks }, map: p.map, lanes: p.lanes, yellow: !/sydney|melbourne/.test(name), taxi: name === 'newyork' ? .3 : name === 'melbourne' ? .05 : 0, ...b, cars: traffic(p.roads, ground, cars, /sydney|melbourne/.test(name)) }); move.push(p.map, p.lanes, out.roofs.buffer, out.mass.buffer, out.cars.buffer); for (const c of b.chunks) move.push(c.v.buffer, c.i.buffer);
    }
    postMessage(out, move);
  } catch (e) { postMessage({ id, error: e.stack || String(e) }); }
};
