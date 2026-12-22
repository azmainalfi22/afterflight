// Unpacks a region off the main thread: relief, land cover, street plan and
// every building of a city as ready-to-upload vertex data.
import { earcut } from '../../vendor/earcut.min.js';
import { carve } from '../game/routes.js';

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
  return { map: c.transferToImageBitmap(), roads };
}

const convex = (q) => { const n = q.length; for (let i = 0; i < n; i += 2) { const ax = q[(i + 2) % n] - q[i], az = q[(i + 3) % n] - q[i + 1], bx = q[(i + 4) % n] - q[(i + 2) % n], bz = q[(i + 5) % n] - q[(i + 3) % n]; if ((ax * bz - az * bx) / (Math.hypot(ax, az) * Math.hypot(bx, bz) + 1e-6) < -.12) return false; } return true; };

class Mesh16 {                                              // 8 x int16 per vertex: x z in 1/4 m, y in 1/10 m, run along wall, top, foot, normal angle, style+seed
  constructor() { this.v = new Int16Array(1 << 19); this.i = new Uint32Array(1 << 18); this.nv = this.ni = 0; }
  room(v, i) { if ((this.nv + v) * 8 > this.v.length) { const n = new Int16Array(this.v.length * 2); n.set(this.v); this.v = n; } if (this.ni + i > this.i.length) { const n = new Uint32Array(this.i.length * 2); n.set(this.i); this.i = n; } }
  vert(x, y, z, al, top, foot, ang, tag) { const o = this.nv * 8, v = this.v; v[o] = x * 4; v[o + 1] = y * 10; v[o + 2] = z * 4; v[o + 3] = al * 10; v[o + 4] = top * 10; v[o + 5] = foot * 10; v[o + 6] = ang * 10430; v[o + 7] = tag; return this.nv++; }
  wall(x0, z0, x1, z1, lo, hi, al, foot, tag) { this.room(4, 6); const l = Math.hypot(x1 - x0, z1 - z0), g = Math.atan2(-(x1 - x0), z1 - z0), a = this.vert(x0, lo, z0, al, hi, foot, g, tag); this.vert(x1, lo, z1, al + l, hi, foot, g, tag); this.vert(x0, hi, z0, al, hi, foot, g, tag); this.vert(x1, hi, z1, al + l, hi, foot, g, tag); const i = this.i, n = this.ni; i[n] = a; i[n + 1] = a + 2; i[n + 2] = a + 1; i[n + 3] = a + 1; i[n + 4] = a + 2; i[n + 5] = a + 3; this.ni += 6; return al + l; }
  prism(pts, holes, lo, hi, foot, tag) {                    // pts: flat xy pairs, outer ring first
    const n = pts.length / 2, starts = [0, ...holes, n]; for (let r = 0; r < starts.length - 1; r++) { let al = 0; const s = starts[r], e = starts[r + 1]; for (let i = s; i < e; i++) { const j = i + 1 < e ? i + 1 : s; al = this.wall(pts[i * 2], pts[i * 2 + 1], pts[j * 2], pts[j * 2 + 1], lo, hi, al, foot, tag); } }
    this.cap(pts, holes, hi, foot, tag);
  }
  cap(pts, holes, hi, foot, tag) { const n = pts.length / 2, t = earcut(pts, holes.length ? holes : null, 2); this.room(n, t.length); const b = this.nv; for (let i = 0; i < n; i++) this.vert(pts[i * 2], hi, pts[i * 2 + 1], 0, hi, foot, 0, tag | 128); for (let k = 0; k < t.length; k += 3) { this.i[this.ni++] = b + t[k]; this.i[this.ni++] = b + t[k + 2]; this.i[this.ni++] = b + t[k + 1]; } }
}

function buildings(d, ground, skip) {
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
    const m = new Mesh16(); let far = 0, top = 0, bot = 1e9; c.big.sort((a, b) => (b[3] - b[2]) - (a[3] - a[2]));
    for (const list of [c.big, c.small]) {
      for (const [p, h, lo, hi, st, x, z] of list) {
        const seed = (Math.abs(Math.floor(x * 7.13 + z * 3.77)) % 97) + 1, foot = lo + 2, tag = st * 256 + seed, q = p.map((v, i) => v - (i & 1 ? c.z : c.x)); let y = hi; top = Math.max(top, hi); bot = Math.min(bot, lo);
        let area = 0; for (let i = 0, e = (h[0] ?? q.length / 2); i < e; i++) { const j = (i + 1) % e; area += q[i * 2] * q[j * 2 + 1] - q[j * 2] * q[i * 2 + 1]; } if (area < 0 && !h.length) for (let i = 0, j = q.length - 2; i < j; i += 2, j -= 2) { [q[i], q[j]] = [q[j], q[i]]; [q[i + 1], q[j + 1]] = [q[j + 1], q[i + 1]]; }
        m.prism(q, h, lo, hi, foot, tag); area = Math.abs(area) / 2;
        // plant rooms and setbacks give flat map boxes a skyline
        if (hi - lo > 28 && !h.length && area > 160 && st !== 6 && q.length <= 24 && convex(q)) { const X = x - c.x, Z = z - c.z, tall = hi - lo > 90; for (let s = 0; s < (tall ? 2 : 1); s++) { const f = (tall ? .74 - s * .3 : .46) - (seed % 5) * .03, u = q.map((v, i) => (i & 1 ? Z + (v - Z) * f : X + (v - X) * f)), e = tall ? 3.5 + (seed % 7) + s * 3 : 3.2 + (seed % 3); m.prism(u, [], y - .2, y + e, foot, 5 * 256 + seed); y += e; } top = Math.max(top, y); }
      }
      if (list === c.big) far = m.ni;
    }
    if (m.ni) chunks.push({ x: c.x, z: c.z, top, bot, far, v: m.v.slice(0, m.nv * 8), i: m.nv < 65536 ? new Uint16Array(m.i.subarray(0, m.ni)) : m.i.slice(0, m.ni) });
  }
  const px = g.getImageData(0, 0, GW, GW).data, roofs = new Uint8Array(GW * GW); for (let i = 0; i < roofs.length; i++) roofs[i] = px[i * 4];
  return { chunks, roofs };
}

function traffic(roads, ground, max) {                      // both directions of every main road, as points that slide from a to b
  const o = []; for (const k of [3, 2, 1]) for (const xy of roads[k]) for (let i = 2; i < xy.length; i += 2) {
    const X = xy[i - 2], Z = xy[i - 1], U = xy[i], V = xy[i + 1], l = Math.hypot(U - X, V - Z); if (l < 26) continue; const n = Math.max(1, Math.round(l / (k === 3 ? 34 : k === 2 ? 52 : 240) * (.6 + Math.random() * .8))), nx = -(V - Z) / l, nz = (U - X) / l, w = k === 3 ? 6 : 3.2, ya = ground(X, Z) + 1.6, yb = ground(U, V) + 1.6; if (k === 1 && l < 90) continue;
    for (let q = 0; q < n; q++) { const s = Math.random() < .5 ? 1 : -1, e = w * (.6 + Math.random() * .7) * s, A = [X + nx * e, ya, Z + nz * e], B = [U + nx * e, yb, V + nz * e]; o.push(...(s > 0 ? A : B), ...(s > 0 ? B : A), Math.random(), (k === 3 ? 24 : 13) * (.8 + Math.random() * .4) / l); } if (o.length > max * 8) return new Float32Array(o); }
  return new Float32Array(o);
}

onmessage = async ({ data: { id, base, name, city, mapSize, cars, bridges } }) => {
  try {
    const [h, aux, d] = await Promise.all([pixels(base + (city ? `cities/${name}-h.png` : 'terrain/height.png')), pixels(base + (city ? `cities/${name}-a.webp` : 'terrain/aux.webp')), city ? unpack(base + `cities/${name}.bin.gz`) : null]);
    const H = new Float32Array(HN * HN); for (let i = 0; i < H.length; i++) H[i] = HMIN + (h[i * 4] * 256 + h[i * 4 + 1]) * (HSPAN / 65535); const out = { id, H, aux: new Uint8Array(aux.buffer) }, move = [H.buffer, aux.buffer];
    if (!city) { const T = H.slice(), n = HN; for (let y = 1; y < n - 1; y++) for (let x = 1, k = y * n + 1; x < n - 1; x++, k++) H[k] = T[k] * .3 + (T[k - 1] + T[k + 1] + T[k - n] + T[k + n]) * .125 + (T[k - n - 1] + T[k - n + 1] + T[k + n - 1] + T[k + n + 1]) * .05; carve(H, n, WORLD); }   // take the knife edges off the ridges
    if (city) {
      const ground = (x, z) => { const u = Math.min(HN - 1, Math.max(0, Math.round((x / WORLD + .5) * HN - .5))), v = Math.min(HN - 1, Math.max(0, Math.round((z / WORLD + .5) * HN - .5))); return H[v * HN + u]; };
      const p = paint(d, mapSize), b = buildings(d, ground, bridges || []); Object.assign(out, { meta: { core: d.meta.core, landmarks: d.meta.landmarks }, map: p.map, ...b, cars: traffic(p.roads, ground, cars) }); move.push(p.map, out.roofs.buffer, out.cars.buffer); for (const c of b.chunks) move.push(c.v.buffer, c.i.buffer);
    }
    postMessage(out, move);
  } catch (e) { postMessage({ id, error: e.stack || String(e) }); }
};
