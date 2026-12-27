// Sizes in metres at which the buildings of a block may be cut off from afar. The worker sorts them, the city picks one by distance.
export const SIZES = [150, 110, 80, 60, 45, 36, 30, 25, 20, 16, 12, 9];

// Lowest and highest ground of every patch of a height map n dots wide: 128 patches a side, then 64, 32 ... 4, each as [lowest, highest].
export function span(H, n) {
  let m = 128, lo = new Float32Array(m * m).fill(1e9), hi = new Float32Array(m * m).fill(-1e9); const q = n / m, out = [[lo, hi]];
  for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i++) { const h = H[i], c = (j / q | 0) * m + (k / q | 0); if (h < lo[c]) lo[c] = h; if (h > hi[c]) hi[c] = h; }
  while (m > 4) { const w = m / 2, a = new Float32Array(w * w), b = new Float32Array(w * w); for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const k = j * 2 * m + i * 2; a[j * w + i] = Math.min(lo[k], lo[k + 1], lo[k + m], lo[k + m + 1]); b[j * w + i] = Math.max(hi[k], hi[k + 1], hi[k + m], hi[k + m + 1]); } lo = a; hi = b; m = w; out.push([a, b]); }
  return out;
}
