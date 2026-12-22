// Real relief for the headless world: a minimal decoder for the 8-bit RGB PNG height maps, and the city roofs.
import { readFileSync } from 'node:fs'; import { inflateSync, gunzipSync } from 'node:zlib';
const A = new URL('../../assets/', import.meta.url), N = 2048;
export function heights(file) {
  const b = readFileSync(new URL(file, A)); let o = 8, w = 0, h = 0, ch = 3; const parts = []; while (o < b.length) { const n = b.readUInt32BE(o), t = b.toString('latin1', o + 4, o + 8); if (t === 'IHDR') { w = b.readUInt32BE(o + 8); h = b.readUInt32BE(o + 12); ch = b[o + 17] === 6 ? 4 : 3; } if (t === 'IDAT') parts.push(b.subarray(o + 8, o + 8 + n)); o += 12 + n; }
  const d = inflateSync(Buffer.concat(parts)), st = w * ch, H = new Float32Array(w * h); let prev = new Uint8Array(st), cur = new Uint8Array(st);
  for (let y = 0, p = 0; y < h; y++) { const f = d[p++]; for (let i = 0; i < st; i++) { const a = i >= ch ? cur[i - ch] : 0, u = prev[i], c = i >= ch ? prev[i - ch] : 0; let v = d[p++]; if (f === 1) v += a; else if (f === 2) v += u; else if (f === 3) v += (a + u) >> 1; else if (f === 4) { const q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? u : c; } cur[i] = v; } for (let x = 0; x < w; x++) H[y * w + x] = -220 + (cur[x * ch] * 256 + cur[x * ch + 1]) * 3220 / 65535; [prev, cur] = [cur, prev]; }
  return H;
}
// Building roofs on the same 2048 grid over the surveyed core that the game uses.
export function roofs(name) {
  const raw = gunzipSync(readFileSync(new URL(`cities/${name}.bin.gz`, A))), n = raw.readUInt32LE(0), meta = JSON.parse(raw.subarray(4, 4 + n)), T = { i2: Int16Array, u2: Uint16Array, i4: Int32Array }, get = k => { const [t, o, l] = meta.arrays[k], C = T[t]; return new C(raw.buffer.slice(raw.byteOffset + 4 + n + o, raw.byteOffset + 4 + n + o + l * C.BYTES_PER_ELEMENT)); };
  const H = get('bH'), R = get('bN'), P = get('bP'), G = new Uint8Array(N * N), [x0, z0, x1, z1] = meta.core, sx = N / (x1 - x0), sz = N / (z1 - z0); let r = 0, p = 0;
  for (let b = 0; b < H.length / 4; b++) { const v = Math.min(255, Math.ceil(H[b * 4 + 1] / 22)), e = []; let lo = 1e9, hi = -1e9; for (let k = 0; k < H[b * 4 + 3]; k++) { const c = R[r++], q = []; let x = 0, z = 0; for (let i = 0; i < c; i++) { x += P[p++]; z += P[p++]; q.push((x / 4 - x0) * sx, (z / 4 - z0) * sz); } for (let i = 0; i < c; i++) { const j = (i + 1) % c, a = q[i * 2 + 1], g = q[j * 2 + 1]; if (a !== g) e.push([q[i * 2], a, q[j * 2], g]); lo = Math.min(lo, a); hi = Math.max(hi, a); } }
    for (let y = Math.max(0, Math.floor(lo)); y <= Math.min(N - 1, hi); y++) { const c = y + .5, xs = []; for (const [a, s, d, t] of e) if ((s <= c) !== (t <= c)) xs.push(a + (c - s) * (d - a) / (t - s)); xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.max(0, Math.round(xs[i])); x < Math.min(N, Math.round(xs[i + 1])); x++) if (G[y * N + x] < v) G[y * N + x] = v; } }
  return { core: meta.core, landmarks: meta.landmarks, grid: G };
}
