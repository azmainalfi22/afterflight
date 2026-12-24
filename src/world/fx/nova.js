import * as THREE from 'three';
import { material, mesh, strip } from './common.js';

const TMP = new THREE.Color();

// Standing beams, kilometres long: the siphon over a city, the four cities feeding one aircraft. Each is a strip that
// faces the camera, cut into pieces so that haze and cloud can hide one part of it and not another. Cloud never hides
// it completely: it glows through.
const NB = 8, SEGS = 64;
const BEAM_V = /* glsl */`
in vec4 b0, b1, b2; out vec2 vUv; out float vZ, vL, vAir, vHid; flat out vec4 vC, vP;   // from, radius | to, power | colour, age
void main(){
  vec3 A = b0.xyz - uCamPos, B = b1.xyz - uCamPos, D = B - A; float L = length(D); D /= L; float R = b0.w;
  // More pieces near the camera, where they matter.
  float near = clamp(-dot(A, D), 0., L), x = position.x * 2. - 1., s = near + sign(x) * x * x * (x < 0. ? near : L - near); vec3 c = A + D * s; float d = length(c); vec3 S = cross(D, -c / max(d, 1.)); S = length(S) > 1e-4 ? normalize(S) : vec3(1., 0., 0.);
  float px = R * projectionMatrix[1][1] * uRes.y * .5 / max(d, 1.), w = R * max(1., 1.1 / max(px, 1e-3)); vec4 q = clipOf(c); vec3 rel = c + S * position.y * w * 7.; gl_Position = clipOf(rel); vZ = gl_Position.w;
  vec4 air = airTo(q, d); vAir = max(air.a, .10 * exp(-d / 90000.)); vHid = q.w > 0. ? 1. - air.a : 0.; vUv = vec2(s / L, position.y * 7.); vL = s; vC = vec4(b2.rgb, b1.w); vP = vec4(b2.w, R, L, min(1., max(px, .12) / 1.1));
}`;
const BEAM_F = /* glsl */`
in vec2 vUv; in float vZ, vL, vAir, vHid; flat in vec4 vC, vP; out vec4 o;
void main(){
  float z = sceneZ(), sf = saturate((z - vZ) / (vP.y * 1.2 + 1.) + .5); if (sf <= 0.) discard; float v = vUv.y, r = abs(v), q = vL / vP.y, grow = saturate(vP.x * 1.6 - vUv.x * .6), end = smoothstep(0., .012, vUv.x) * smoothstep(1., .988, vUv.x);
  float n = texture(uNoise2D, vec2(q * .021 - uT * .85, v * .11 + .2)).r, n2 = texture(uNoise2D, vec2(q * .06 - uT * 1.9, v * .30 - .3)).a, pulse = .8 + .5 * pow(.5 + .5 * sin(q * .32 - uT * 9.), 6.);
  float wob = sin(q * .23 - uT * 5.) * 1.5, wob2 = sin(q * .23 - uT * 5. + 2.1) * 1.5, wob3 = sin(q * .23 - uT * 5. + 4.2) * 1.5, det = smoothstep(1.4, .3, fwidth(q * .23));
  float thread = (exp(-pow((v - wob) * 3.4, 2.)) + exp(-pow((v - wob2) * 3.4, 2.)) + exp(-pow((v - wob3) * 3.4, 2.))) * det * (.4 + n2);
  float soft2 = 1. + vHid * 2.5, core = exp(-r * r * 3.2 / soft2), sheath = exp(-r * r * .75 / soft2) * (.3 + n * 1.3), halo = exp(-r * .62) * smoothstep(7., 3.5, r);
  vec3 c = (vC.rgb * .55 + dot(vC.rgb, vec3(.33)) * .9) * core * pulse + vC.rgb * (sheath * .34 + thread * .38 + halo * (.055 + .10 * vHid)); o = vec4(c * vC.w * vP.w * vAir * sf * grow * end, 0.);
}`;

export class Beams {
  constructor(shared, scene) {
    this.geo = strip(SEGS); this.a = new Float32Array(NB * 12); this.buf = new THREE.InstancedInterleavedBuffer(this.a, 12); this.buf.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < 3; i++) this.geo.setAttribute('b' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)); this.geo.instanceCount = 0;
    this.mesh = mesh(this.geo, material(shared, BEAM_V, BEAM_F), 38); scene.add(this.mesh); this.map = new Map();
  }
  set(id, from, to, o = {}, now) {
    let b = this.map.get(id); if (!b) { b = { from: new THREE.Vector3(), to: new THREE.Vector3(), r: 12, power: 1, want: 1, t0: now, gone: false, col: new THREE.Color(), tick: 0 }; this.map.set(id, b); }
    b.from.copy(from); b.to.copy(to); b.r = o.radius ?? 12; b.want = o.power ?? 1; b.col.set(o.color ?? 0x4a9cff); b.gone = false; return id;
  }
  off(id) { const b = this.map.get(id); if (b) b.gone = true; }
  update(now, dt, fx) {
    const p = fx.engine.camera.position;
    for (const [id, b] of this.map) {
      b.power += ((b.gone ? 0 : b.want) - b.power) * (1 - Math.exp(-dt * (b.gone ? 5 : 3))); if (b.gone && b.power < .02) { this.map.delete(id); continue; }
      // Lamps at both ends and beside the camera, renewed a few times a second. Glare where the beam lands.
      if ((b.tick -= dt) <= 0) {
        b.tick = .1; const I = 2600 * b.r * b.r * b.power, c = b.col, d = TMPV.subVectors(b.to, b.from), l2 = d.lengthSq(), k = Math.min(1, Math.max(0, TMPW.subVectors(p, b.from).dot(d) / l2)); for (const u of [0, k, 1]) { const x = b.from.x + d.x * u, y = b.from.y + d.y * u, z = b.from.z + d.z * u, w = u === k ? .5 : 1; fx.lamp.add(now, .16, x, y, z, c.r * I * w, c.g * I * w, c.b * I * w, b.r * 5, 0, .0001, .1); }
      }
      if (b.power > .1 && !b.gone) for (const e of [b.from, b.to]) if (Math.random() < dt * 14) fx.glitter(e, 3, b.r * 9, c1(b.col, 'r'), c1(b.col, 'g'), c1(b.col, 'b'));
    }
    this.now = now;
  }
  flush() {
    let n = 0; const a = this.a; for (const b of this.map.values()) { if (n >= NB) break; const k = n++ * 12, L = 60 * b.power, c = b.col; a[k] = b.from.x; a[k + 1] = b.from.y; a[k + 2] = b.from.z; a[k + 3] = b.r * (.5 + .5 * Math.min(1, b.power)); a[k + 4] = b.to.x; a[k + 5] = b.to.y; a[k + 6] = b.to.z; a[k + 7] = 1; a[k + 8] = c.r * L; a[k + 9] = c.g * L; a[k + 10] = c.b * L; a[k + 11] = this.now - b.t0; }
    this.geo.instanceCount = n; this.mesh.visible = n > 0; if (n) this.buf.needsUpdate = true;
  }
  clear() { this.map.clear(); }
}
const TMPV = new THREE.Vector3(), TMPW = new THREE.Vector3(), c1 = (c, k) => c[k] / Math.max(c.r, c.g, c.b, .01);

// Power cores: a small star held in three turning rings, with a thin column of light to find it by.
const NC = 16;
const CORE_V = /* glsl */`
in vec4 b0, b1; out vec2 vUv; out float vZ, vAir; flat out vec3 vC, vX, vY, vZz; flat out float vT, vPx;
void main(){ vec3 c = b0.xyz - uCamPos; float d = length(c), R = 5.5, px = R * projectionMatrix[1][1] * uRes.y * .5 / max(d, 1.); R *= max(1., 7. / max(px, .5)); vec3 Z = -c / d, Y = normalize(vec3(0, 1, 0) - Z * Z.y + vec3(1e-3, 0, 1e-3)), X = cross(Y, Z); vec2 g = vec2(position.x * 2. - 1., position.y) * vec2(1.6, 4.); gl_Position = clipOf(c + (X * g.x + Y * g.y) * R); vZ = gl_Position.w - R; vUv = g; vC = b1.rgb * smoothstep(0., .4, b0.w); vX = X; vY = Y; vZz = Z; vT = uT + b1.w * 60.; vPx = px; vAir = airTo(clipOf(c), d).a; }`;
const CORE_F = /* glsl */`
in vec2 vUv; in float vZ, vAir; flat in vec3 vC, vX, vY, vZz; flat in float vT, vPx; out vec4 o;
// A circle in space seen flat: distance of this pixel from the ellipse it projects to.
float hoop(vec2 p, vec3 n, float R, float w){ vec3 a = vec3(p, 0.); float nz = abs(n.z) < .06 ? .06 * (n.z < 0. ? -1. : 1.) : n.z; float z = -(n.x * p.x + n.y * p.y) / nz; float r = length(vec3(p, z)), g = length(vec2(dFdx(r), dFdy(r))), d = abs(r - R) / max(g, 1e-4) * length(vec2(dFdx(p.x), dFdy(p.x))); float front = .55 + .45 * smoothstep(-.3, .3, z); return exp(-d * d / (w * w)) * front; }
void main(){ if (vZ > sceneZ()) discard; vec2 p = vUv; float r = length(p), t = vT; vec3 c = vec3(0); float w = max(.028, 1.2 / max(vPx, 1.));
  vec3 n1 = normalize(vec3(sin(t * 1.3), cos(t * .9), sin(t * 1.7) * .8 + .2)), n2 = normalize(vec3(cos(t * 1.1 + 2.), sin(t * 1.5), cos(t * .7))), n3 = normalize(vec3(sin(t * .8 + 4.), .7, cos(t * 1.9 + 1.)));
  float beat = .85 + .15 * sin(t * 6.); c += vC * (exp(-r * r * 26.) * 90. + exp(-r * r * 7.) * 11. * beat + .16 / (r * r + .05) * smoothstep(1.6, .5, r)); c += vec3(dot(vC, vec3(.4))) * exp(-r * r * 60.) * 160.;
  if (r < 1.15) c += vC * (hoop(p, n1, .62, w) * 30. + hoop(p, n2, .80, w) * 24. + hoop(p, n3, .98, w) * 18.);
  c += vC * exp(-p.x * p.x * 420.) * smoothstep(4., .4, abs(p.y)) * 3.2; o = vec4(c * vAir, 0.); }`;
const KINDS = { repair: [.18, 1, .38], missiles: [1, .55, .12], nova: [.2, .52, 1], double: [1, .78, .16], rapid: [1, .26, .16], shock: [.62, .36, 1] };

export class Cores {
  constructor(shared, scene) { this.geo = strip(1); this.a = new Float32Array(NC * 8); this.buf = new THREE.InstancedInterleavedBuffer(this.a, 8); this.buf.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < 2; i++) this.geo.setAttribute('b' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)); this.geo.instanceCount = 0; this.mesh = mesh(this.geo, material(shared, CORE_V, CORE_F), 39); scene.add(this.mesh); this.map = new Map(); }
  set(id, pos, kind, now) { let c = this.map.get(id); if (!c) { c = { pos: new THREE.Vector3(), col: KINDS[kind] || KINDS.nova, t0: now, seed: Math.random(), tick: 0 }; this.map.set(id, c); } c.pos.copy(pos); c.col = KINDS[kind] || KINDS.nova; }
  off(id) { const c = this.map.get(id); this.map.delete(id); return c; }
  update(now, dt, fx) { this.now = now; for (const c of this.map.values()) if ((c.tick -= dt) <= 0) { c.tick = .1; const p = c.pos, k = c.col; fx.lamp.add(now, .16, p.x, p.y, p.z, k[0] * 7000, k[1] * 7000, k[2] * 7000, 4, 0, .0001); } }
  flush() { let n = 0; const a = this.a; for (const c of this.map.values()) { if (n >= NC) break; const k = n++ * 8; a[k] = c.pos.x; a[k + 1] = c.pos.y; a[k + 2] = c.pos.z; a[k + 3] = this.now - c.t0; a[k + 4] = c.col[0]; a[k + 5] = c.col[1]; a[k + 6] = c.col[2]; a[k + 7] = c.seed; } this.geo.instanceCount = n; this.mesh.visible = n > 0; if (n) this.buf.needsUpdate = true; }
  clear() { this.map.clear(); }
}

// Nova drive: the rim of the picture burns blue and lines of light rush outwards from where we are heading.
// Brightness follows the exposure, so it looks the same at noon and at night. Two copies: one over the open
// scene, one over the cockpit; only the one on top is shown.
const EDGE_V = 'out vec2 vUv; flat out float vLum; uniform sampler2D uLum; uniform vec2 uEV; void main(){ vUv = vec2(position.x * 2. - 1., position.y); vLum = pow(clamp(texelFetch(uLum, ivec2(0), 0).r, uEV.x, uEV.y), .82); gl_Position = vec4(vUv, .5, 1.); }';
const EDGE_F = /* glsl */`
in vec2 vUv; flat in float vLum; uniform float uAmt, uKick, uRush; uniform vec2 uVan; out vec4 o;
void main(){ float asp = uRes.x / uRes.y; vec2 p = vUv, q = (p - uVan) * vec2(asp, 1.); float r = length(q), a = atan(q.y, q.x) / 6.28318 + .5, rim = length(p * vec2(.80, .88)); float n = texture(uNoise2D, vec2(a * 2., r * .16 - uT * .55)).r, n2 = texture(uNoise2D, vec2(a * 5., r * .10 - uT * 1.3)).b;
  float e = smoothstep(.72, 1.26, rim + (n - .5) * .26) * uAmt; vec3 c = vec3(.012, .17, 1.) * e * e * (.5 + 2.4 * n2 * e) + vec3(.16, .50, 1.) * pow(e, 5.) * 1.1; float s = 0.;
  int many = uAmt > .01 ? 4 : 2; for (int k = 0; k < many; k++){ float N = 130. + float(k) * 71., x = a * N, id = floor(x), f = abs(fract(x) - .5), h = hash12(vec2(id, float(k) * 7.3 + 1.)), g = fract(h * 17.3 - uT * (1.5 + h * 1.6)); g = 1. - g; float head = mix(.25, 2.6, g * g * g + .02), len = .08 + .55 * g * g, w = .5 * smoothstep(.0, .5, .5 - f) * r; s += step(.66, h) * smoothstep(.20, .0, f) * smoothstep(head - len, head, r) * step(r, head) * (.4 + .6 * h); }
  c += (vec3(.22, .55, 1.) * uAmt * 2.2 + vec3(.62, .74, .86) * uRush * (1. - .7 * uAmt)) * s * smoothstep(.55, 1.05, rim); float k = rim - (1. - uKick) * 1.5; c += vec3(.10, .40, 1.) * uKick * uAmt * exp(-k * k * 160.) * 1.6; o = vec4(c * vLum * 2.1, 0.); }`;

export class Edge {
  constructor(shared, engine) {
    const F = engine.pFinal.u, u = this.u = { uAmt: { value: 0 }, uKick: { value: 0 }, uRush: { value: 0 }, uVan: { value: new THREE.Vector2() }, uLum: F.uLum, uEV: F.uEV || { value: new THREE.Vector2(.02, 60) } }, m = material(shared, EDGE_V, EDGE_F, u); this.engine = engine; this.a = mesh(strip(1), m, 90); this.b = mesh(strip(1), m, 9999); this.a.geometry.instanceCount = this.b.geometry.instanceCount = 1; engine.fx.add(this.a); engine.overlay.add(this.b); this.on = false; this.level = 0; this.kick = 0; this.rush = 0; /* 0..1: full boost, white lines and nothing else */ this.v = new THREE.Vector3();
  }
  update(dt, calm) { this.level += ((this.on ? calm ? .35 : 1 : 0) - this.level) * (1 - Math.exp(-dt * (this.on ? 7 : 3))); this.kick = Math.max(0, this.kick - dt * 2.2); this.u.uAmt.value = this.level; this.u.uKick.value = this.kick; this.u.uRush.value = calm ? 0 : this.rush; const on = this.level > .01 || this.u.uRush.value > .02; this.b.visible = on; this.a.visible = on && !this.cockpit(); }
  cockpit() { const o = this.engine.overlay; if (!o.visible) return false; for (const c of o.children) if (c !== this.b && c.visible && !c.isLight && !c.isLightTarget && (c.isGroup || c.isMesh || c.children.length)) return true; return false; }
  // The lines spread from the point we fly towards.
  flush(cam, vel) { if (this.level <= .01 && this.rush <= .02) return; const v = this.v; if (vel.lengthSq() > 100) { v.copy(vel).normalize().multiplyScalar(100).add(cam.position).project(cam); if (v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2) { this.u.uVan.value.lerp(v, .2); return; } } this.u.uVan.value.multiplyScalar(.9); }
}
