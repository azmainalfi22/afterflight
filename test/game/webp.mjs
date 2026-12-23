// Reads a lossless WebP file (VP8L) without a browser: the headless tests fly over the same height maps as the game.
//   const { width, height, data } = webp(bytes)     data: RGBA, one byte each
const ORDER = [17, 18, 0, 1, 2, 3, 4, 5, 16, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
const NEAR = '01,10,11,-11,02,20,12,-12,21,-21,22,-22,03,30,13,-13,31,-31,23,-23,32,-32,04,40,14,-14,41,-41,33,-33,24,-24,42,-42,05,34,-34,43,-43,50,15,-15,51,-51,25,-25,52,-52,44,-44,35,-35,53,-53,06,60,16,-16,61,-61,26,-26,62,-62,45,-45,54,-54,36,-36,63,-63,07,70,17,-17,55,-55,71,-71,46,-46,64,-64,27,-27,72,-72,37,-37,73,-73,56,-56,65,-65,80,47,-47,74,-74,81,82,66,-66,83,57,-57,75,-75,84,67,-67,76,-76,85,77,-77,86,87'.split(',').map(s => s[0] === '-' ? [-s[1], +s[2]] : [+s[0], +s[1]]);
const FAST = 9, up = (n, b) => (n + (1 << b) - 1) >> b;

export function webp(b) {
  let p = 12; while (b.toString('latin1', p, p + 4) !== 'VP8L') p += 8 + (b.readUInt32LE(p + 4) + 1 & ~1); p += 8; if (b[p++] !== 0x2f) throw new Error('not lossless');
  let acc = 0, have = 0; const fill = () => { while (have <= 24) { acc |= (b[p++] || 0) << have; have += 8; } acc >>>= 0; }, bits = n => { if (!n) return 0; let v = 0, at = 0; while (n) { if (have < 8) fill(); const k = Math.min(n, have, 16); v += (acc & (1 << k) - 1) * 2 ** at; acc >>>= k; have -= k; n -= k; at += k; } return v; };
  // Canonical prefix codes: a table for the short ones, a walk for the rest.
  const code = len => {
    const n = new Int32Array(16), at = new Int32Array(17), first = new Int32Array(17); let used = 0, only = 0; for (let i = 0; i < len.length; i++) if (len[i]) { n[len[i]]++; used++; only = i; } if (used <= 1) return { only };
    for (let l = 1, c = 0, k = 0; l < 16; l++) { c <<= 1; first[l] = c; at[l] = k; c += n[l]; k += n[l]; } const sym = new Uint16Array(used), next = at.slice(), quick = new Int32Array(1 << FAST).fill(-1);
    for (let i = 0; i < len.length; i++) { const l = len[i]; if (!l) continue; const k = next[l]++; sym[k] = i; if (l <= FAST) { let c = first[l] + k - at[l], r = 0; for (let j = 0; j < l; j++) { r = r << 1 | c & 1; c >>= 1; } for (; r < 1 << FAST; r += 1 << l) quick[r] = i << 4 | l; } }
    return { only: -1, n, at, first, sym, quick };
  };
  const read = c => { if (c.only >= 0) return c.only; if (have < 16) fill(); const q = c.quick[acc & (1 << FAST) - 1]; if (q >= 0) { acc >>>= q & 15; have -= q & 15; return q >> 4; } let v = 0; for (let l = 1; l < 16; l++) { v = v << 1 | acc & 1; acc >>>= 1; have--; const k = v - c.first[l]; if (k >= 0 && k < c.n[l]) return c.sym[c.at[l] + k]; } throw new Error('broken code'); };
  const table = size => {
    const len = new Uint8Array(size); if (bits(1)) { const two = bits(1), a = bits(1) ? bits(8) : bits(1); len[a] = 1; if (two) len[bits(8)] = 1; return code(len); }
    const small = new Uint8Array(19), k = 4 + bits(4); for (let i = 0; i < k; i++) small[ORDER[i]] = bits(3); let left = bits(1) ? 2 + bits(2 + 2 * bits(3)) : size, was = 8; const c = code(small);
    for (let i = 0; i < size && left--;) { const s = read(c); if (s < 16) { len[i++] = s; if (s) was = s; } else { const r = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); if (s === 16) len.fill(was, i, i + r); i += r; } } return code(len);
  };
  const long = c => { if (c < 4) return c + 1; const e = c - 2 >> 1; return (2 + (c & 1) << e) + bits(e) + 1; };
  const image = (w, h, main) => {
    const cb = bits(1) ? bits(4) : 0, cache = cb ? new Uint32Array(1 << cb) : null; let meta = null, mb = 0, mw = 0, groups = 1; if (main && bits(1)) { mb = bits(3) + 2; mw = up(w, mb); meta = image(mw, up(h, mb), false); for (let i = 0; i < meta.length; i++) groups = Math.max(groups, (meta[i] = meta[i] >>> 8 & 0xffff) + 1); }
    const G = []; for (let i = 0; i < groups; i++) G.push([table(280 + (cb ? 1 << cb : 0)), table(256), table(256), table(256), table(40)]); const o = new Uint32Array(w * h), put = v => { if (cache) cache[Math.imul(0x1e35a7bd, v) >>> 32 - cb] = v; };
    for (let i = 0; i < o.length;) {
      const x = i % w, g = G[meta ? meta[(i / w >> mb) * mw + (x >> mb)] : 0], s = read(g[0]); if (s < 256) { const r = read(g[1]), l = read(g[2]), a = read(g[3]); put(o[i++] = (a << 24 | r << 16 | s << 8 | l) >>> 0); continue; } if (s >= 280) { put(o[i++] = cache[s - 280]); continue; }
      let n = long(s - 256), d = long(read(g[4])); if (d > 120) d -= 120; else { const [dx, dy] = NEAR[d - 1]; d = Math.max(1, dx + dy * w); } for (; n-- && i < o.length; i++) put(o[i] = o[i - d]);
    } return o;
  };
  const width = bits(14) + 1, height = bits(14) + 1; bits(4); let w = width; const T = [];
  while (bits(1)) { const t = bits(2); if (t < 2) { const s = bits(3) + 2; T.push({ t, s, w, d: image(up(w, s), up(height, s), false) }); } else if (t === 2) T.push({ t }); else { const n = bits(8) + 1, d = image(n, 1, false), s = n <= 2 ? 3 : n <= 4 ? 2 : n <= 16 ? 1 : 0; for (let i = 1; i < n; i++) d[i] = add(d[i], d[i - 1]); T.push({ t, s, w, d }); w = up(w, s); } }
  let o = image(w, height, true); for (const q of T.reverse()) o = [guess, tint, green, palette][q.t](o, q, height);
  const data = new Uint8Array(o.length * 4); for (let i = 0; i < o.length; i++) { const v = o[i]; data[i * 4] = v >>> 16; data[i * 4 + 1] = v >>> 8; data[i * 4 + 2] = v; data[i * 4 + 3] = v >>> 24; } return { width, height, data };
}

const add = (a, b) => (((a & 0xff00ff00) + (b & 0xff00ff00) & 0xff00ff00) | ((a & 0xff00ff) + (b & 0xff00ff) & 0xff00ff)) >>> 0, mid = (a, b) => ((((a ^ b) & 0xfefefefe) >>> 1) + (a & b)) >>> 0, cut = v => v < 0 ? 0 : v > 255 ? 255 : v, each = f => ((f(24) << 24 | f(16) << 16 | f(8) << 8 | f(0)) >>> 0);
const pick = (L, U, C) => { let a = 0; for (let k = 0; k < 32; k += 8) { const l = L >>> k & 255, u = U >>> k & 255, c = C >>> k & 255; a += Math.abs(u - c) - Math.abs(l - c); } return a < 0 ? L : U; };            // whichever lies closer to left + up - corner
const FROM = [() => 0xff000000, L => L, (L, U) => U, (L, U, R) => R, (L, U, R, C) => C, (L, U, R) => mid(mid(L, R), U), (L, U, R, C) => mid(L, C), (L, U) => mid(L, U), (L, U, R, C) => mid(C, U), (L, U, R) => mid(U, R), (L, U, R, C) => mid(mid(L, C), mid(U, R)), (L, U, R, C) => pick(L, U, C), (L, U, R, C) => each(k => cut((L >>> k & 255) + (U >>> k & 255) - (C >>> k & 255))), (L, U, R, C) => { const m = mid(L, U); return each(k => { const a = m >>> k & 255; return cut(a + ((a - (C >>> k & 255)) / 2 | 0)); }); }];
function guess(o, { s, w, d }, h) { const n = up(w, s); for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) o[i] = add(o[i], !i ? 0xff000000 : !y ? o[i - 1] : !x ? o[i - w] : FROM[(d[(y >> s) * n + (x >> s)] >>> 8 & 15) % 14](o[i - 1], o[i - w], o[i - w + 1], o[i - w - 1])); return o; }
function tint(o, { s, w, d }, h) { const n = up(w, s), by = (t, c) => ((t << 24 >> 24) * (c << 24 >> 24)) >> 5; for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const m = d[(y >> s) * n + (x >> s)], v = o[i], g = v >>> 8, r = (v >>> 16) + by(m, g) & 255, b = v + by(m >>> 8, g) + by(m >>> 16, r) & 255; o[i] = (v & 0xff00ff00 | r << 16 | b) >>> 0; } return o; }
function green(o) { for (let i = 0; i < o.length; i++) { const v = o[i], g = v >>> 8 & 255; o[i] = (v & 0xff00ff00 | (v & 0xff00ff) + (g << 16 | g) & 0xff00ff) >>> 0; } return o; }
function palette(o, { s, w, d }, h) { const r = new Uint32Array(w * h), n = up(w, s), k = 8 >> s, m = (1 << k) - 1; for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) r[i] = d[(o[y * n + (x >> s)] >>> 8) >> (x & (1 << s) - 1) * k & m] || 0; return r; }
