import * as THREE from 'three';
import { material, mesh } from './common.js';

// Things that ride on an aircraft: exhaust, transonic cone, wing condensation. All instances of a kind share one
// draw call; positions are read from the aircraft at the last moment, after the opaque scene has been drawn.
// They are small ray-marched volumes, so they hold up from any side and hide correctly behind the airframe.
const M = 64, box = () => { const b = new THREE.BoxGeometry(2, 2, 2), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', b.attributes.position); g.setIndex(b.index); return g; };
const BOX_V = /* glsl */`
in vec4 b0, b1, b2, b3; out vec3 vRel; flat out vec3 vO, vX, vY, vZ; flat out vec4 vP, vAir, vHalf; flat out vec3 vSun, vAmb, vSunL;
// b0: centre from the camera, kind   b1, b2, b3: half axes; w: strength, second strength, seed
void main(){ vRel = b0.xyz + b1.xyz * position.x + b2.xyz * position.y + b3.xyz * position.z; vHalf = vec4(length(b1.xyz), length(b2.xyz), length(b3.xyz), 0.); vX = b1.xyz / vHalf.x; vY = b2.xyz / vHalf.y; vZ = b3.xyz / vHalf.z; vO = b0.xyz; vP = vec4(b1.w, b2.w, b3.w, b0.w);
  vec3 p = uCamPos + b0.xyz; vSun = sunAt(p) * .3183; vAmb = (ambientUp() * .6 + ambientSide() * .4) * .3183 + fxLight(p, vec3(0, 1, 0)) + fxLight(p, vec3(0, -1, 0)); vSunL = vec3(dot(uSunDir, vX), dot(uSunDir, vY), dot(uSunDir, vZ)); float d = length(b0.xyz); vec4 c = clipOf(b0.xyz); vAir = airTo(c, d); gl_Position = clipOf(vRel); }`;
const BOX_F = /* glsl */`
in vec3 vRel; flat in vec3 vO, vX, vY, vZ; flat in vec4 vP, vAir, vHalf; flat in vec3 vSun, vAmb, vSunL; uniform vec3 uFwd; uniform float uFine; out vec4 o;
// Ray in box space (metres), clipped to the box and to solid things.
bool enter(out vec3 ro, out vec3 rd, out float t0, out float t1){ vec3 d = normalize(vRel); ro = -vec3(dot(vO, vX), dot(vO, vY), dot(vO, vZ)); rd = vec3(dot(d, vX), dot(d, vY), dot(d, vZ)); vec3 iv = 1. / (rd + sign(rd) * 1e-6 + 1e-9), a = (-vHalf.xyz - ro) * iv, b = (vHalf.xyz - ro) * iv, mn = min(a, b), mx = max(a, b); t0 = max(0., max(mn.x, max(mn.y, mn.z))); t1 = min(min(mx.x, min(mx.y, mx.z)), sceneZ() / max(.05, dot(d, uFwd))); return t1 > t0; }
`;

const PLUME_F = BOX_F + /* glsl */`
void main(){ vec3 ro, rd; float t0, t1; if (!enter(ro, rd, t0, t1)) discard; float pw = vP.x, ab = vP.y, R = vHalf.x / 2.2, L = vHalf.z * 2.; int N = int(18. * uFine);
  float dt = (t1 - t0) / float(N), t = t0 + dt * ign(gl_FragCoord.xy + fract(uT * 7.) * 61.); vec3 c = vec3(0); float fl = .92 + .08 * sin(uT * 83. + vP.z * 50.) * sin(uT * 57. + vP.z * 20.);
  float gap = R * (2.05 + .30 * ab) * (1. + .012 * sin(uT * 31. + vP.z * 9.));
  for (int i = 0; i < N; i++, t += dt){ vec3 p = ro + rd * t; float z = p.z + vHalf.z, x = z / L, r = length(p.xy) / R, an = atan(p.y, p.x); if (z < 0.) continue;
    float n = texture(uNoise2D, vec2(z / R * .055 - uT * 5.5 + vP.z, an * .11 + r * .1)).r, n2 = texture(uNoise2D, vec2(z / R * .16 - uT * 9., r * .4 + vP.z)).g; float rr = r / (.92 + x * .55 + (n - .5) * x * 1.5);
    float body = exp(-rr * rr * 3.2), core = exp(-rr * rr * 11.);
    vec3 e = vec3(1., .30, .07) * core * exp(-z / R * 1.5) * pw * 5.;                                        // hot metal and gas right at the nozzle
    if (ab > .003){ float s = z / gap + .18, k = floor(s), f = s - k, die = exp(-k * .27) * smoothstep(1., .55, x); float w = .62 * abs(f * 2. - 1.) + .10; float dia = smoothstep(w, w * .25, r / (1. - x * .35)) * mix(1., .35, smoothstep(.0, .5, abs(f - .5) * 2.)); float disc = exp(-pow((f - .5) * 7., 2.)) * exp(-r * r * 9.);
      e += ab * fl * (vec3(1., .42, .13) * body * exp(-x * 4.2) * (.4 + n * 1.1) * 7. + vec3(1., .46, .17) * dia * die * 6. + vec3(1., .70, .44) * disc * die * 22. + vec3(.24, .26, 1.) * exp(-pow((rr - .75) * 3.0, 2.)) * exp(-x * 4.) * (.3 + n2) * .8 + vec3(1., .24, .045) * core * smoothstep(.1, .45, x) * (.1 + n2 * n2 * 2.6) * 2.4) * smoothstep(1., .45, x); }
    c += e * dt / R; }
  o = vec4(c * vAir.a * .62, 0.); }`;

const COND_F = BOX_F + /* glsl */`
float cone(vec3 p){ float S = vHalf.z, x = (p.z + S) / (2. * S), r = length(p.xy), an = atan(p.y, p.x), n = texture(uNoise2D, vec2(an * .4774 + vP.z, x * .55 - uT * .9)).r, n2 = texture(uNoise2D, vec2(an * 1.5915, x * .25 - uT * 2.2 + vP.z)).g; float am = vP.x, len = mix(.45, 1., am); x /= len; if (x <= 0. || x >= 1.05) return 0.;
  float R = vHalf.x * .96 * mix(.24, 1., pow(x, .72)) * mix(.8, 1., am) * (.86 + .34 * (n - .5) + .22 * (n2 - .5)), q = (R - r) / (vHalf.x * mix(.10, .30, x)); float shell = smoothstep(0., .10 + .2 * (1. - x), q) * exp(-max(q, 0.) * 2.0); float cut = smoothstep(1.03, .985, x + (n - .5) * .05), rise = smoothstep(.0, .5, x) * (.35 + .65 * x); return shell * cut * rise * (.35 + 1.1 * n * n + .5 * n2) * am * mix(1., .3, smoothstep(.35, .95, r / vHalf.x)); }   // torn and thin at the rim
float wing(vec3 p){ vec3 q = p / vHalf.xyz; float x = q.x * .5 + .5, y = q.y * .5 + .5, ch = vHalf.z - abs(vP.y), z = (p.z - q.x * vP.y + ch) / (2. * ch); float am = vP.x; if (z < .01 || x < 0. || x > 1. || z > mix(.22, .58, am) * 2.) return 0.; float n = texture(uNoise2D, vec2(x * .55 + vP.z, z * .30 - uT * 2.6)).r, n2 = texture(uNoise2D, vec2(x * 1.7 + y * .5, z * .8 - uT * 5.1 + vP.z)).b, n4 = texture(uNoise2D, vec2(x * 3.1 - y * .7, z * 1.6 - uT * 7.7 - vP.z)).g, n3 = texture(uNoise2D, vec2(x * .23 - vP.z, uT * .8)).r;
  float reach = mix(.22, .58, am) * (.6 + .8 * n3) * mix(1.15, .8, x), top = mix(.12, .8, smoothstep(.0, .45, z)) * (.35 + 1.1 * n) * mix(.6, 1., am); float rag = saturate((n * .55 + n2 * .45 + n4 * .35 - .28 - .55 * smoothstep(.25, 1.1, z / max(reach, .05))) * 2.6);
  float d = smoothstep(top, top * .3, y) * smoothstep(-.02, .06, y) * smoothstep(.01, .10, z) * smoothstep(reach * 1.25, reach * .5, z) * smoothstep(0., .06, x) * smoothstep(1., .86, x); return d * am * rag * 1.5 * mix(1.25, .7, x); }
// The cloud fills only the front part of its box, and less of it the weaker it is: the ray is cut to that part, so every step counts.
void main(){ vec3 ro, rd; float t0, t1; if (!enter(ro, rd, t0, t1)) discard; bool isC = vP.w < .5; int N = int((isC ? 20. : 16.) * uFine);
  if (!isC){ float am = vP.x, ch = vHalf.z - abs(vP.y), k = vP.y / vHalf.x, a = ro.z - ro.x * k + ch, b = rd.z - rd.x * k, z1 = 2. * ch * min(1., mix(.22, .58, am) * 1.6), y1 = vHalf.y * (min(1., 1.45 * mix(.12, .8, 1.) * mix(.6, 1., am)) * 2. - 1.); b = abs(b) < 1e-5 ? 1e-5 : b; float p = -a / b, q = (z1 - a) / b; t0 = max(t0, min(p, q)); t1 = min(t1, max(p, q)); b = abs(rd.y) < 1e-5 ? 1e-5 : rd.y; p = (-vHalf.y - ro.y) / b; q = (y1 - ro.y) / b; t0 = max(t0, min(p, q)); t1 = min(t1, max(p, q)); if (t1 <= t0) discard; }
  float dt = (t1 - t0) / float(N), t = t0 + dt * (.2 + .6 * ign(gl_FragCoord.xy + fract(uT * 7.) * 61.)), T = 1., cs = dot(rd, vSunL), ph = .55 + 1.6 * pow(max(0., cs), 8.) + .5 * max(0., cs); vec3 c = vec3(0);
  float sg = (isC ? 2.6 / vHalf.x * mix(1., .5, abs(rd.z)) : 2.6 / vHalf.y) ; for (int i = 0; i < N; i++, t += dt){ vec3 p = ro + rd * t; float d = isC ? cone(p) : wing(p); if (d < .003) continue; float sh; if (isC){ vec3 n = vec3(normalize(p.xy + 1e-4), -.25); sh = .45 + .55 * saturate(dot(normalize(n), vSunL) * .7 + .4); } else sh = .4 + .6 * saturate(p.y / vHalf.y * .8 + .5) * saturate(vSunL.y * .6 + .7); vec3 S = vSun * ph * sh * 1.25 + vAmb * mix(.75, 1.1, sh); float a = 1. - exp(-d * sg * dt); c += S * a * T; T *= 1. - a; }
  float A = 1. - T; o = vec4(c * vAir.a + vAir.rgb * A, A); }`;

class Batch {
  constructor(shared, scene, frag, order, uFwd, uFine) {
    this.geo = box(); this.a = new Float32Array(M * 16); this.buf = new THREE.InstancedInterleavedBuffer(this.a, 16); this.buf.setUsage(THREE.DynamicDrawUsage); this.range = { start: 0, count: 0 };
    for (let i = 0; i < 4; i++) this.geo.setAttribute('b' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)); this.geo.instanceCount = 0; this.n = 0;
    this.mesh = mesh(this.geo, material(shared, BOX_V, frag, { uFwd, uFine }, { side: THREE.BackSide }), order); scene.add(this.mesh);
  }
  // Box centre and half axes in the aircraft's own frame, placed with its world matrix.
  put(m, cam, kind, c, x, y, z, s0, s1, seed) {
    if (this.n >= M) return; const e = m.elements, k = this.n++ * 16, a = this.a; a[k] = e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12] - cam.x; a[k + 1] = e[1] * c.x + e[5] * c.y + e[9] * c.z + e[13] - cam.y; a[k + 2] = e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14] - cam.z; a[k + 3] = kind;
    rot(e, x, a, k + 4); rot(e, y, a, k + 8); rot(e, z, a, k + 12); a[k + 7] = s0; a[k + 11] = s1; a[k + 15] = seed;
  }
  flush() { this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.range.count = this.n * 16; this.buf.updateRanges.length = 0; this.buf.updateRanges.push(this.range); this.buf.needsUpdate = true; } this.n = 0; }
}
function rot(e, v, a, k) { a[k] = e[0] * v.x + e[4] * v.y + e[8] * v.z; a[k + 1] = e[1] * v.x + e[5] * v.y + e[9] * v.z; a[k + 2] = e[2] * v.x + e[6] * v.y + e[10] * v.z; }

// Shown only while the aircraft hangs in a scene and nothing above it is hidden.
function seen(o) { while (o) { if (!o.visible) return false; if (o.isScene) return true; o = o.parent; } return false; }
const V = (x, y, z) => new THREE.Vector3(x, y, z), tmp = V(0, 0, 0), tx = V(0, 0, 0), ty = V(0, 0, 0), tz = V(0, 0, 0);

export class Attached {
  constructor(shared, scene, uFwd) { this.fine = { value: 1 }; /* how finely the volumes are walked through: fewer steps on a phone */ this.jets = new Batch(shared, scene, PLUME_F, 32, uFwd, this.fine); this.cond = new Batch(shared, scene, COND_F, 24, uFwd, this.fine); this.list = []; }
  plume(parent, positions, radius) {
    const h = { parent, pos: positions.map(p => p.clone()), r: radius, p: 0, b: 0, seed: Math.random(), kind: 0, set(power, burner = 0) { this.p = power; this.b = burner; }, dispose: () => this.drop(h) }; this.list.push(h); return h;
  }
  // size: the wing span, roughly; the cloud is a little narrower than that.
  cone(parent, size) { const h = { parent, size, a: 0, seed: Math.random(), kind: 1, set(a) { this.a = a; }, dispose: () => this.drop(h) }; this.list.push(h); return h; }
  // spans: [[root, tip, chord?], ...] along the leading edges, in the aircraft's frame.
  vapour(parent, spans) { const h = { parent, spans: spans.map(s => ({ a: s[0].clone(), b: s[1].clone(), c: s[2] || s[0].distanceTo(s[1]) * .85, seed: Math.random() })), a: 0, seed: Math.random(), kind: 2, set(a) { this.a = a; }, dispose: () => this.drop(h) }; this.list.push(h); return h; }
  drop(h) { const i = this.list.indexOf(h); if (i >= 0) this.list.splice(i, 1); }
  flush(cam, heat) {
    for (const h of this.list) {
      if ((h.kind ? h.a : h.p + h.b) < (h.kind === 2 ? .04 : .01) || !seen(h.parent)) continue; const m = h.parent.matrixWorld, e = m.elements, dx = e[12] - cam.x, dy = e[13] - cam.y, dz = e[14] - cam.z; if (dx * dx + dy * dy + dz * dz > 6400e4) continue;
      if (h.kind === 0) for (const p of h.pos) { const L = h.r * (4 + 14 * h.b); this.jets.put(m, cam, 0, tmp.set(p.x, p.y, p.z + L * .5), tx.set(h.r * 2.2, 0, 0), ty.set(0, h.r * 2.2, 0), tz.set(0, 0, L * .5), h.p, h.b, h.seed); const x = e[0] * p.x + e[4] * p.y + e[8] * p.z + dx, y = e[1] * p.x + e[5] * p.y + e[9] * p.z + dy, z = e[2] * p.x + e[6] * p.y + e[10] * p.z + dz, F = h.r * (26 + 30 * h.b); heat.jet(x, y, z, x + e[8] * F, y + e[9] * F, z + e[10] * F, h.r, .006 * h.p + .006 * h.b); }
      else if (h.kind === 1) { const s = h.size; this.cond.put(m, cam, 0, tmp.set(0, 0, s * .16), tx.set(s * .56, 0, 0), ty.set(0, s * .56, 0), tz.set(0, 0, s * .34), h.a, 0, h.seed); }
      else for (const s of h.spans) {          // an upright box over the wing; the shader leans it back along the leading edge
        const dx = (s.b.x - s.a.x) * .5, dz = (s.b.z - s.a.z) * .5, c = s.c * 1.1, H = Math.min(.9, s.c * .22 + .2); tmp.addVectors(s.a, s.b).multiplyScalar(.5); tmp.y += H * .92; tmp.z += c - .05;
        this.cond.put(m, cam, 1, tmp, tx.set(dx, 0, 0), ty.set(0, H, 0), tz.set(0, 0, c + Math.abs(dz)), h.a, dz, s.seed);
      }
    }
    this.jets.flush(); this.cond.flush();
  }
  clear() {}
}
