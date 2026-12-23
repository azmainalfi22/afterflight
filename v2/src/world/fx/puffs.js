import * as THREE from 'three';
import { material, mesh, strip } from './common.js';
import { SIX, SIX_OUT } from './sheets.js';

// Smoke, fire, dust and water as sprites that play baked simulations. A sprite's eight vec4 are written once,
// at birth, into a float texture; the vertex shader does all the moving. The only thing that changes per frame
// is a list of living sprites, far to near, because smoke has to be drawn back to front to look solid.
const N = 3072, V = 8, PER = 32, W = PER * V, ROWS = N / PER;

const VERT = SIX_OUT + /* glsl */`
uniform sampler2D uData; in float aId;
out vec2 vUv; out float vZ; flat out vec4 vF, vC, vH, vAir; flat out float vLod;
void main(){
  int id = int(aId); ivec2 q = ivec2((id & ${PER - 1}) * ${V}, id / ${PER}); vec4 d[8]; for (int i = 0; i < 8; i++) d[i] = texelFetch(uData, q + ivec2(i, 0), 0);
  float t = uT - d[0].w, u = t / d[1].w; if (t < 0. || u >= 1.) DEAD
  // Sheet 3: puffs that stand in for a ribbon seen end-on. Their velocity is the direction of the ribbon, and they only show along it.
  bool along = d[5].x > 2.5; float k = max(d[3].y, .02), e = (1. - exp(-k * t)) / k; vec3 p = d[0].xyz + (along ? vec3(0) : d[1].xyz) * e + (uWindV + vec3(0., d[3].z, 0.)) * (t - e) + drift(d[0].xyz + d[7].w * 90., t) * d[3].w * t * t / (1. + t);
  float s = mix(d[2].x, d[2].y, pow(u, d[2].z)), a = d[2].w + d[3].x * t / (1. + .25 * t); int sheet = along ? 1 : int(d[5].x);
  vec3 to = uCamPos - p, Z = normalize(to), X, Y; float dist = length(to), seen = along ? smoothstep(.80, .985, abs(dot(Z, d[1].xyz))) : 1.; if (dist > 60000. || seen <= .003) DEAD
  // World up, not camera up: smoke must not roll when the aircraft does.
  if (sheet == 2){ Y = vec3(0, 1, 0); X = normalize(cross(Y, Z) + vec3(1e-5, 0., 0.)); Z = cross(X, Y); }
  else { Y = normalize(vec3(0, 1, 0) - Z * Z.y + vec3(1e-3, 0., 1e-3)); X = normalize(cross(Y, Z)); float c = cos(a), n = sin(a); vec3 x = X * c + Y * n; Y = Y * c - X * n; X = x; }
  X *= d[7].z;
  vec2 g = vec2(position.x * 2. - 1., position.y); vec3 rel = p - uCamPos + (sheet == 2 ? X * g.x * s * .5 + Y * (g.y + .96) * s : (X * g.x + Y * g.y) * s);
  gl_Position = clipOf(rel); vZ = gl_Position.w; vUv = g * .5 + .5;
  float fr = clamp(mix(d[5].y, d[5].z, pow(u, d[5].w)), 0., sheet == 2 ? 30.99 : 62.99); vF = vec4(floor(fr), fract(fr), float(sheet), sheet == 2 ? 4. : 8.);
  float px = s * projectionMatrix[1][1] * uRes.y / max(dist, .1); vLod = clamp(log2((sheet == 1 ? 192. : 256.) / px), 0., 4.);
  float near = smoothstep(s * .12, s * .75, dist), f = smoothstep(0., max(d[7].x, 1e-4), t), out1 = smoothstep(d[7].y, 1., u);
  vC = vec4(d[4].rgb, d[4].w * f * near * seen * (1. - out1)); vH = vec4(d[6].x * exp(-d[6].y * t), max(d[6].z * s, .3), d[6].w * out1, d[7].w);
  vec3 l[6]; sixLights(p, X, Y, Z, l); put(l); vAir = airTo(clipOf(p - uCamPos), dist);
}`;

const FRAG = SIX + /* glsl */`
uniform sampler2D fireA, fireB, puffA, puffB, splashA, splashB; uniform float uFireK;
in vec2 vUv; in float vZ; flat in vec4 vF, vC, vH, vAir; flat in float vLod; out vec4 o;
void main(){
  float sf = soft(vZ, vH.y); if (sf <= 0. || vC.w <= .002) discard;
  float f1 = vF.x + 1., R = vF.w; vec2 T = 1. / vec2(8., R), u0 = (vec2(mod(vF.x, 8.), R - 1. - floor(vF.x / 8.)) + vUv) * T, u1 = (vec2(mod(f1, 8.), R - 1. - floor(f1 / 8.)) + vUv) * T; vec4 a, b;
  if (vF.z < .5){ a = mix(textureLod(fireA, u0, vLod), textureLod(fireA, u1, vLod), vF.y); b = mix(textureLod(fireB, u0, vLod), textureLod(fireB, u1, vLod), vF.y); }
  else if (vF.z < 1.5){ a = mix(textureLod(puffA, u0, vLod), textureLod(puffA, u1, vLod), vF.y); b = mix(textureLod(puffB, u0, vLod), textureLod(puffB, u1, vLod), vF.y); }
  else { a = mix(textureLod(splashA, u0, vLod), textureLod(splashA, u1, vLod), vF.y); b = mix(textureLod(splashB, u0, vLod), textureLod(splashB, u1, vLod), vF.y); }
  if (b.z < .004) discard;
  float al = max(0., b.z - vH.z * .8) / (1. - vH.z * .8 + 1e-4); al = 1. - pow(max(0., 1. - al), max(vC.w, 1.)); float dn = min(vC.w, 1.) * sf, k = al / b.z * dn; vec3 c = six(a, b.xy) * vC.rgb * k + fire(max(0., b.w * 1.22 - .22) * vH.x) * uFireK * min(1., vC.w * 1.4) * sf;
  float A = al * dn; o = vec4(c * vAir.a + vAir.rgb * A, A);
}`;

export class Puffs {
  constructor(shared, sheets, scene) {
    this.d = new Float32Array(W * ROWS * 4); this.tex = new THREE.DataTexture(this.d, W, ROWS, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true;
    this.geo = strip(1); this.ids = new THREE.InstancedBufferAttribute(new Float32Array(N), 1); this.ids.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute('aId', this.ids); this.geo.instanceCount = 0;
    this.mat = material(shared, VERT, FRAG, { ...sheets, uData: { value: this.tex }, uFireK: { value: 78 } }); this.mesh = mesh(this.geo, this.mat, 20); scene.add(this.mesh);
    this.i = 0; this.live = new Int32Array(N); this.key = new Float32Array(N); this.on = new Uint8Array(N); this.n = 0; this.rows = new Uint8Array(ROWS); this.ranges = Array.from({ length: ROWS }, (_, r) => ({ start: r * W * 4, count: W * 4 })); this.idRange = { start: 0, count: 0 }; this.dirty = false;
  }
  // Fields of `o`: see DEF. Everything has a default, so callers only name what matters.
  add(now, px, py, pz, vx, vy, vz, o) {
    const i = this.i, k = i * V * 4, d = this.d; this.i = (i + 1) % N;
    d[k] = px; d[k + 1] = py; d[k + 2] = pz; d[k + 3] = now + (o.delay || 0); d[k + 4] = vx; d[k + 5] = vy; d[k + 6] = vz; d[k + 7] = o.life;
    d[k + 8] = o.s0; d[k + 9] = o.s1; d[k + 10] = o.grow; d[k + 11] = o.rot; d[k + 12] = o.spin; d[k + 13] = o.drag; d[k + 14] = o.rise; d[k + 15] = o.wander;
    d[k + 16] = o.r; d[k + 17] = o.g; d[k + 18] = o.b; d[k + 19] = o.dens; d[k + 20] = o.sheet; d[k + 21] = o.f0; d[k + 22] = o.f1; d[k + 23] = o.play;
    d[k + 24] = o.heat; d[k + 25] = o.cool; d[k + 26] = o.soft; d[k + 27] = o.erode; d[k + 28] = o.fadeIn; d[k + 29] = o.fadeOut; d[k + 30] = Math.random() < .5 ? -1 : 1; d[k + 31] = Math.random();
    this.rows[i / PER | 0] = 1; this.dirty = true; if (!this.on[i]) { this.on[i] = 1; this.live[this.n++] = i; } return i;
  }
  flush(now, cam, wind) {
    const { d, live, key, on } = this;
    if (this.dirty) { const u = this.tex.updateRanges; u.length = 0; for (let r = 0; r < ROWS; r++) if (this.rows[r]) { u.push(this.ranges[r]); this.rows[r] = 0; } this.tex.needsUpdate = true; this.dirty = false; }
    let n = 0;
    for (let j = 0; j < this.n; j++) {
      const i = live[j], k = i * V * 4, t = now - d[k + 3]; if (t >= d[k + 7]) { on[i] = 0; continue; } live[n] = i; if (t < 0) { key[i] = 0; n++; continue; }
      const g = d[k + 13] < .02 ? .02 : d[k + 13], e = (1 - Math.exp(-g * t)) / g, w = t - e, x = d[k] + d[k + 4] * e + wind.x * w - cam.x, y = d[k + 1] + d[k + 5] * e + d[k + 14] * w - cam.y, z = d[k + 2] + d[k + 6] * e + wind.z * w - cam.z; key[i] = x * x + y * y + z * z; n++;
    }
    this.n = n;
    for (let a = 1; a < n; a++) { const i = live[a], q = key[i]; let b = a - 1; while (b >= 0 && key[live[b]] < q) { live[b + 1] = live[b]; b--; } live[b + 1] = i; }   // nearly sorted already: one pass
    if (n) { const a = this.ids.array; for (let j = 0; j < n; j++) a[j] = live[j]; this.idRange.count = n; this.ids.updateRanges.length = 0; this.ids.updateRanges.push(this.idRange); this.ids.needsUpdate = true; }
    this.geo.instanceCount = n; this.mesh.visible = n > 0;
  }
  clear() { this.n = 0; this.on.fill(0); }
}

// sheet 0 fire, 1 puff, 2 splash (stands upright on its lower edge). f0..f1 frames played over the life.
export const DEF = { delay: 0, life: 3, s0: 1, s1: 4, grow: .5, rot: 0, spin: 0, drag: 1.5, rise: 0, wander: .3, r: .8, g: .8, b: .8, dens: 1, sheet: 1, f0: 0, f1: 62, play: .7, heat: 0, cool: 0, soft: .4, erode: .6, fadeIn: .05, fadeOut: .5 };
export const spec = o => ({ ...DEF, ...o });
