// The fjord flown between Sydney and Melbourne, and the function that cuts it into the Spine's height map.
// Plain numbers only: the world's worker, the game and the headless tests all use the same line.

// Centre line in world metres (x, z), coast to coast.
export const FJORD = [[-19000, 200], [-17000, 500], [-15000, 700], [-13350, 1850], [-12500, 3700], [-11150, 5200], [-9250, 5650], [-7650, 6700], [-6850, 8350], [-5450, 9500], [-3800, 10150], [-2800, 11500], [-2700, 13200], [-2150, 15000], [-1700, 16900], [-1500, 19000]];

// Even samples along a smooth curve through the points: Float32Array [x, z, x, z, ...].
export function along(points, step = 60) {
  const o = [], d = [], P = [points[0], ...points, points[points.length - 1]]; let px = NaN, pz = 0, left = 0;
  for (let i = 1; i < P.length - 2; i++) for (let k = 0; k < 60; k++) {
    const t = k / 60, a = P[i - 1], b = P[i], c = P[i + 1], e = P[i + 2], f = q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - e[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + e[q]) * t * t * t), x = f(0), z = f(1);
    if (px !== px) { o.push(x, z); px = x; pz = z; left = step; continue; }
    let l = Math.hypot(x - px, z - pz); while (l >= left) { px += (x - px) * left / l; pz += (z - pz) * left / l; o.push(px, pz); l -= left; left = step; } left -= l; px = x; pz = z;
  }
  return new Float32Array(o);
}

const hash = (i, j) => { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
function noise(x, z) { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, f = u * u * (3 - 2 * u), g = v * v * (3 - 2 * v); return (hash(i, j) * (1 - f) + hash(i + 1, j) * f) * (1 - g) + (hash(i, j + 1) * (1 - f) + hash(i + 1, j + 1) * f) * g - .5; }

// Cut the fjord: steep rough walls down to a floor below sea level, so the ocean runs through it.
// H is the region's N x N height grid, `world` metres wide, centred on 0, 0.
export function carve(H, N = 2048, world = 40960, points = FJORD) {
  const L = along(points), s = world / N, R = 1700, n = Math.ceil(R / s), D = new Map(), m = L.length / 2;
  for (let k = 0; k < m; k++) { const x = L[k * 2], z = L[k * 2 + 1], ci = Math.floor((x + world / 2) / s), cj = Math.floor((z + world / 2) / s), w = 215 + 60 * Math.sin(k * .11) + 45 * Math.sin(k * .037 + 2);
    for (let j = Math.max(0, cj - n); j <= Math.min(N - 1, cj + n); j++) { const dz = (j + .5) * s - world / 2 - z, r = R * R - dz * dz; if (r < 0) continue; const h = Math.floor(Math.sqrt(r) / s); for (let i = Math.max(0, ci - h); i <= Math.min(N - 1, ci + h); i++) { const dx = (i + .5) * s - world / 2 - x, d = Math.sqrt(dx * dx + dz * dz) - w, q = j * N + i, o = D.get(q); if (o === undefined || d < o) D.set(q, d); } } }
  for (const [q, d0] of D) {
    const i = q % N, j = (q - i) / N, x = i * s, z = j * s, d = d0 + noise(x / 420, z / 420) * 150 + noise(x / 130, z / 130) * 60; if (d > R - 420) continue;
    const t = Math.max(0, d), wall = d < 0 ? -34 + Math.max(-30, d * .2) : -34 + t * 1.25 + 330 * (1 - Math.exp(-t / 150)) + (6 + 34 * (noise(x / 700, z / 700) + .5)) * Math.sin(t * .034 + noise(x / 260, z / 260) * 9) * Math.min(1, t / 120), h = H[q]; if (wall >= h) continue;
    const e = Math.min(1, Math.max(0, (h - wall) / 90)); H[q] = h + (wall - h) * e * e * (3 - 2 * e);
  }
  return H;
}
