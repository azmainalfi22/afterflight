import * as THREE from 'three';
import { material, mesh, strip, Ring } from './common.js';
import { SIX, SIX_OUT } from './sheets.js';

// Smoke ribbons. Points are written as the aircraft or missile passes and then left alone; the vertex shader
// widens, bends and blows them about. Every joint is shared by the two segments that meet there, so there is
// nothing to see but smoke. The surface is a baked simulation of a turbulent smoke rope, relit per corner.
const P = 512, SLOTS = 56, SEG = 9000;

//            half width: start, settled, settling time, growth m/s | life, density, metres per pattern, smoothness | colour, heat | drift, rise, heat time, spacing s
export const KINDS = {
  missile: [.22, 1.9, .30, .42, 13, .95, 60, .0, .86, .86, .87, 1.25, .75, .15, .016, .045],
  contrail: [.05, .20, .25, .16, 2.3, .62, 26, .85, .95, .96, .98, 0, .25, 0, 1, .016],
  damage: [.35, 2.6, .55, .75, 7, .92, 46, .05, .115, .11, .108, .95, .8, .9, .10, .045],
  flare: [.12, .85, .35, .38, 5, .8, 30, .1, .9, .9, .92, .9, .6, .5, .05, .04],
  meteor: [1.2, 5, .8, 1.6, 6, .8, 160, .1, .42, .38, .36, 1.25, 1.2, .5, .55, .04],
  fire: [.5, 2.2, .35, .9, 3.2, .9, 40, .0, .07, .065, .06, 1.1, .7, 1.6, .22, .045],
  orange: [1, 2.9, .3, .7, 3, .9, 50, .1, 1., .4, .08, 0, .4, 0, 1, .045],            // the smoke of the bonus round
  white: [1, 2.9, .3, .7, 3, .9, 50, .1, 1., 1., 1., 0, .4, 0, 1, .045],
  blue: [1, 2.9, .3, .7, 3, .9, 50, .1, .22, .58, 1., 0, .4, 0, 1, .045],
};
const NAMES = Object.keys(KINDS);

const OUT = SIX_OUT.replace('flat ', '') + /* glsl */`
out vec2 vUv; out vec4 vA, vB, vAir; out vec3 vCol; out float vZ, vOct;   // vA: row, opacity, path, wear   vB: heat, smooth, seed, reach`;
const FRAG = SIX.replace('flat ', '') + /* glsl */`
uniform sampler2D trailA, trailB; uniform float uFireK; in vec2 vUv; in vec4 vA, vB, vAir; in vec3 vCol; in float vZ, vOct; out vec4 o;
// Lumps of smoke are round from every side, so the pattern must not be squeezed when a trail is seen nearly end-on.
// It is stretched back in doublings and blended between them, which keeps it fixed to the smoke.
void rope(float k, float off, float v, float row, out vec4 a, out vec4 b){ float U = vUv.x * k + off; vec2 g = vec2(vUv.x, v * .05), dx = dFdx(g) * vec2(k, 1.), dy = dFdy(g) * vec2(k, 1.); float r0 = min(floor(row), 8.), m = saturate(row - r0); vec2 u0 = vec2(U, (9.5 - r0) * .1 + g.y), u1 = u0 - vec2(0., .1);
  a = mix(textureGrad(trailA, u0, dx, dy), textureGrad(trailA, u1, dx, dy), m); b = mix(textureGrad(trailB, u0, dx, dy), textureGrad(trailB, u1, dx, dy), m); }
void main(){
  float v = vUv.y; if (abs(v) > .995 || vA.y < .003) discard; float sf = soft(vZ, vB.w) * smoothstep(1.5, 9., vZ); if (sf <= 0.) discard;
  float oc = floor(vOct), om = smoothstep(.2, .8, vOct - oc), k0 = exp2(-oc); vec4 a, b, a2, b2; rope(k0, oc * .37, v, vA.x, a, b); rope(k0 * .5, (oc + 1.) * .37, v, vA.x, a2, b2); a = mix(a, a2, om); b = mix(b, b2, om);
  float t = v * 2.1, sm = exp(-t * t * 1.6) , h = clamp(t, -1., 1.); vec4 sa = sqrt(vec4(.3, .3, saturate(.42 + h * .5), saturate(.42 - h * .5)) * sm); vec2 sb = sqrt(vec2(.75 * (1. - h * h) + .2, .45) * sm);
  a = mix(a, sa, vB.y); b.xy = mix(b.xy, sb, vB.y); b.z = mix(b.z, sm, vB.y); if (b.z < .004) discard;
  float n = texture(uNoise2D, vec2(vUv.x * .113 + vB.z, vB.z * 3.7)).r * 1.5 - .25, w = vA.w, al = max(0., b.z - w) / (1. - w); al = 1. - pow(max(1. - al * mix(1., saturate(n), .45), 0.), vA.z); al *= vA.y * sf;
  vec3 c = six(a, b.xy) * vCol * (al / b.z); float e = vB.x * (.55 + .75 * b.z * a.z) * smoothstep(.0, .5, b.z); c += fire(e) * uFireK * sf * min(1., vA.y * 2.);
  o = vec4(c * vAir.a + vAir.rgb * al, al);
}`;
// Shared tail of both vertex shaders: from a point, its direction and age to a lit, widened corner.
const CORNER = /* glsl */`
void corner(vec3 c, vec3 T, vec3 ref, float w, float y, float reach){
  vec3 to = uCamPos - c, Z = normalize(to); float dist = length(to); vec3 S = cross(T, Z); float sn = length(S); S = sn > 1e-3 ? S / sn : ref; if (dot(S, ref) < 0.) S = -S;
  float px = w * projectionMatrix[1][1] * uRes.y * .5 / max(dist, .1), k = min(1., px / 1.1); w = max(w, w / max(k, .02)); vec3 rel = c - uCamPos + S * y * w; gl_Position = clipOf(rel); vZ = gl_Position.w;
  vUv.y = y; vA.y *= k; vA.z = min(1. / max(sn, .16), 4.); vOct = clamp(-log2(max(sn, .05)) * 1.1 - .15, 0., 4.); vB.y = max(vB.y, .6 * smoothstep(.16, .05, sn)); vB.w = reach; vec3 F = cross(T, S); if (dot(F, Z) < 0.) F = -F; vec3 l[6]; sixLights(c, T, S, F, l); put(l); vAir = airTo(clipOf(c - uCamPos), dist);
}`;

const TRAIL_V = OUT + CORNER + /* glsl */`
uniform sampler2D uPts; uniform vec4 uK[${NAMES.length * 4}]; in vec2 aSeg;
vec4 pt(int i){ return texelFetch(uPts, ivec2((i & ${P - 1}) * 2, i >> 9), 0); }
vec3 place(vec4 p, vec4 D){ float t = max(0., uT - p.w); return p.xyz + (uWindV + vec3(0., D.y, 0.)) * t * t / (.35 + t) + drift(p.xyz, t) * D.x * t * t / (.8 + t); }
void main(){
  int id = int(aSeg.x), fl = int(aSeg.y), k = (fl & 15) * 4, row = id & ~${P - 1}, i = id & ${P - 1}; vec4 A = uK[k], B = uK[k + 1], C = uK[k + 2], D = uK[k + 3]; bool end = position.x > .5;
  #define AT(j) pt(row | ((j) & ${P - 1}))
  int me = end ? i + 1 : i; vec4 p = AT(me), q = texelFetch(uPts, ivec2((me & ${P - 1}) * 2 + 1, id >> 9), 0); vec3 a = place(AT(i), D), b = place(AT(i + 1), D), c = end ? b : a;
  vec3 T = b - a, prev = (fl & 16) != 0 ? place(AT(i - 1), D) : a, next = (fl & 32) != 0 ? place(AT(i + 2), D) : b; vec3 Ta = b - prev, Tb = next - a; vec3 t0 = end ? Tb : Ta; if (dot(t0, t0) < 1e-6) t0 = T + vec3(0., 0., 1e-4); t0 = normalize(t0); vec3 r = cross(dot(Ta, Ta) > 1e-6 ? normalize(Ta) : t0, normalize(uCamPos - a)); r = dot(r, r) > 1e-6 ? normalize(r) : vec3(0., 1., 0.);
  float t = max(0., uT - p.w), u = min(t / B.x, 1.), w = (A.x + (A.y - A.x) * (1. - exp(-t / A.z)) + A.w * t) * mix(.75, 1., q.y);
  vA = vec4(9. * pow(u, .55), B.y * q.y * (1. - smoothstep(.45, 1., u)) * mix(1., .72, u), 1., .55 * smoothstep(.35, 1., u)); vB = vec4(C.w * exp(-t / D.z), B.w * (1. - .6 * u), q.z, max(w * .6, .3)); vCol = C.rgb; vUv.x = q.x / B.z + q.z * 7.;
  corner(c, t0, r, w * 2.1, position.y, max(w * .8, .4));
}`;

class Trail { constructor(sys, s, gen) { this.sys = sys; this.s = s; this.gen = gen; } push(pos, strength = 1) { if (this.sys.gen[this.s] === this.gen) this.sys.push(this.s, pos.x, pos.y, pos.z, strength); } end() { if (this.sys.gen[this.s] === this.gen) this.sys.open[this.s] = 0; } }

export class Trails {
  constructor(shared, sheets, scene) {
    this.d = new Float32Array(P * 2 * SLOTS * 4); this.tex = new THREE.DataTexture(this.d, P * 2, SLOTS, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true;
    this.geo = strip(1); this.seg = new THREE.InstancedBufferAttribute(new Float32Array(SEG * 2), 2); this.seg.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute('aSeg', this.seg); this.geo.instanceCount = 0; this.segRange = { start: 0, count: 0 };
    const k = []; for (const n of NAMES) for (let i = 0; i < 4; i++) k.push(new THREE.Vector4(...KINDS[n].slice(i * 4, i * 4 + 4)));
    this.mesh = mesh(this.geo, material(shared, TRAIL_V, FRAG, { trailA: sheets.trailA, trailB: sheets.trailB, uPts: { value: this.tex }, uK: { value: k }, uFireK: { value: 46 } }), 10); scene.add(this.mesh);
    const a = () => new Int32Array(SLOTS); this.gen = a(); this.open = a(); this.kind = a(); this.head = a(); this.tail = a(); this.used = a(); this.last = new Float64Array(SLOTS); this.len = new Float64Array(SLOTS); this.seed = new Float32Array(SLOTS); this.lo = a().fill(P); this.hi = a().fill(-1); this.range = Array.from({ length: SLOTS }, () => ({ start: 0, count: 0 })); this.now = 0;
  }
  open_(kind) {
    let s = -1, best = Infinity; for (let i = 0; i < SLOTS; i++) { if (!this.used[i]) { s = i; break; } const v = this.last[i] + (this.open[i] ? 1e6 : 0); if (v < best) { best = v; s = i; } }
    const k = Math.max(0, NAMES.indexOf(kind)); this.gen[s]++; this.used[s] = 1; this.open[s] = 1; this.kind[s] = k; this.head[s] = this.tail[s] = 0; this.last[s] = -1e9; this.len[s] = 0; this.seed[s] = Math.random(); return new Trail(this, s, this.gen[s]);
  }
  put(s, i, x, y, z, t, str, brk) { i &= P - 1; const k = (s * P + i) * 8, d = this.d; d[k] = x; d[k + 1] = y; d[k + 2] = z; d[k + 3] = t; d[k + 4] = this.len[s]; d[k + 5] = str; d[k + 6] = this.seed[s]; d[k + 7] = brk; if (i < this.lo[s]) this.lo[s] = i; if (i > this.hi[s]) this.hi[s] = i; }
  push(s, x, y, z, str) {
    const now = this.now, d = this.d, gap = now - this.last[s]; let h = this.head[s]; this.last[s] = now;
    if (gap > .3) { if (h > this.tail[s] || gap < 1e8) h++; this.put(s, h, x, y, z, now, 0, 1); this.head[s] = h; return; }
    const lk = (s * P + ((h) & (P - 1))) * 8, live = d[lk + 7] === 0, bk = live ? (s * P + ((h - 1) & (P - 1))) * 8 : lk, dx = x - d[bk], dy = y - d[bk + 1], dz = z - d[bk + 2], step = Math.sqrt(dx * dx + dy * dy + dz * dz), base = d[bk + 4];
    if (!live) { h++; this.len[s] = base + step; this.put(s, h, x, y, z, now, str, 0); this.head[s] = h; return; }
    // The newest point rides along with its source until it is far enough from the last fixed one.
    this.len[s] = base + step; this.put(s, h, x, y, z, now, str, 0);
    if (now - d[bk + 3] >= KINDS[NAMES[this.kind[s]]][15] && step > .3) { h++; this.put(s, h, x, y, z, now, str, 0); this.head[s] = h; if (this.kind[s] === 0 && (h & 1) && str > .3) this.onPuff?.(x, y, z, dx / step, dy / step, dz / step, str); }
    if (h - this.tail[s] > P - 4) this.tail[s] = h - P + 4;
  }
  flush(now) {
    this.now = now; const a = this.seg.array, d = this.d; let n = 0, dirty = false; const u = this.tex.updateRanges; u.length = 0;
    for (let s = 0; s < SLOTS; s++) {
      if (!this.used[s]) continue; const life = KINDS[NAMES[this.kind[s]]][4], h = this.head[s]; let t = this.tail[s];
      while (t < h && now - d[(s * P + ((t + 1) & (P - 1))) * 8 + 3] > life) t++; this.tail[s] = t;
      if (!this.open[s] && now - this.last[s] > life) { this.used[s] = 0; continue; }
      for (let i = t; i < h && n < SEG; i++) { const k = (s * P + (i & (P - 1))) * 8, j = (s * P + ((i + 1) & (P - 1))) * 8; if (d[j + 7] === 1 || (d[k + 5] <= 0 && d[j + 5] <= 0)) continue; a[n * 2] = s * P + (i & (P - 1)); a[n * 2 + 1] = this.kind[s] + (i > t && d[k + 7] === 0 ? 16 : 0) + (i + 1 < h && d[(s * P + ((i + 2) & (P - 1))) * 8 + 7] === 0 ? 32 : 0); n++; }
      if (this.hi[s] >= 0) { const r = this.range[s]; r.start = (s * P + this.lo[s]) * 8; r.count = (this.hi[s] - this.lo[s] + 1) * 8; u.push(r); this.lo[s] = P; this.hi[s] = -1; dirty = true; }
    }
    if (dirty) this.tex.needsUpdate = true; if (n) { this.segRange.count = n * 2; this.seg.updateRanges.length = 0; this.seg.updateRanges.push(this.segRange); this.seg.needsUpdate = true; } this.geo.instanceCount = n; this.mesh.visible = n > 0;
  }
  clear() { this.used.fill(0); this.open.fill(0); for (let i = 0; i < SLOTS; i++) this.gen[i]++; }
}

// Smoke behind burning debris. The whole arc follows from one record: where the piece was thrown and how it
// slowed and fell, so a burst of twenty costs twenty records and nothing per frame.
const STREAM_V = OUT + CORNER + /* glsl */`
in vec4 a0, a1, a2, a3, a4;                // place, birth | velocity, flight time | drag, gravity, trail seconds, width | colour, heat | density, growth, seed, linger
vec3 fly(float t){ float k = a2.x, e = (1. - exp(-k * t)) / k; return a0.xyz + a1.xyz * e - vec3(0., a2.y, 0.) * (t - e) / k; }
vec3 place(float s, float T0, float now){ float g = now - s; return fly(s) + (uWindV + vec3(0., .5, 0.)) * g * g / (.5 + g) + drift(fly(s), g) * .5 * g * g / (1. + g); }
void main(){
  float t = uT - a0.w; if (t < 0. || t > a1.w + a4.w) DEAD float head = min(t, a1.w), span = min(head, a2.z), s = head - position.x * span, ds = max(span * .04, .004), g = t - s; vec3 c = place(s, head, t), T = place(max(s - ds, 0.), head, t) - place(s + ds * .5, head, t); T = dot(T, T) > 1e-8 ? normalize(T) : vec3(0., 1., 0.);
  float u = saturate(g / (a4.w + .3)), w = a2.w * (.16 + .84 * (1. - exp(-g * 3.))) + a4.y * g; float tail = smoothstep(1., .45, position.x) * mix(1., smoothstep(0., .35, position.x), smoothstep(0., .25, t - a1.w)), born = smoothstep(0., .05, s); w *= mix(.45, 1., tail);
  vA = vec4(9. * pow(u, .6), a4.x * tail * (1. - smoothstep(.35, 1., u)) * mix(.4, 1., born), 1., .5 * smoothstep(.2, 1., u)); vB = vec4(a3.w * exp(-g * 7.) * (1. - .6 * t / a1.w) * step(t, a1.w), 0., a4.z, 1.); vCol = a3.rgb; vUv.x = s * length(a1.xyz) * .015 + a4.z * 9.;
  corner(c, T, normalize(cross(T, uCamPos - c) + vec3(1e-4)), w * 2.1, position.y, max(w, .4));
}`;

export class Streamers {
  constructor(shared, sheets, scene, n = 320) { this.geo = strip(18); this.ring = new Ring(this.geo, n, 5); this.mesh = mesh(this.geo, material(shared, STREAM_V, FRAG, { trailA: sheets.trailA, trailB: sheets.trailB, uFireK: { value: 46 } }), 12); scene.add(this.mesh); }
  add(now, px, py, pz, vx, vy, vz, flight, drag, grav, span, width, r, g, b, heat, dens, grow, linger) { const R = this.ring, k = R.add(now + flight + linger), a = R.a; a[k] = px; a[k + 1] = py; a[k + 2] = pz; a[k + 3] = now; a[k + 4] = vx; a[k + 5] = vy; a[k + 6] = vz; a[k + 7] = flight; a[k + 8] = drag; a[k + 9] = grav; a[k + 10] = span; a[k + 11] = width; a[k + 12] = r; a[k + 13] = g; a[k + 14] = b; a[k + 15] = heat; a[k + 16] = dens; a[k + 17] = grow; a[k + 18] = Math.random(); a[k + 19] = linger; }
  flush(now) { this.mesh.visible = this.ring.flush(now); }
  clear() { this.ring.clear(); }
}
