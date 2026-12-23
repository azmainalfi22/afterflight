import * as THREE from 'three';
import { material, mesh, strip, Ring } from './common.js';
import { rt } from '../../engine/gpu.js';

// Hot air and pressure waves bend what is behind them. They are drawn as screen offsets into a small buffer
// that the last pass of the engine adds to its picture coordinates.
const SHOCK_V = /* glsl */`
in vec4 a0, a1; out vec2 vUv; out float vZ; flat out vec4 vP; flat out vec2 vMid;   // place, birth | end radius, life, strength, kind
void main(){ float t = uT - a0.w, u = t / a1.y; if (t < 0. || u >= 1.) DEAD vec3 c = a0.xyz - uCamPos, X = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Y = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); float s = a1.x * (a1.w > .5 ? .6 + .4 * u : 1. - pow(1. - u, 2.2)); vec2 g = vec2(position.x * 2. - 1., position.y); gl_Position = clipOf(c + (X * g.x + Y * g.y) * s); vZ = gl_Position.w; vUv = g; vec4 m = clipOf(c); vMid = m.xy / max(m.w, .1);
  float px = s * projectionMatrix[1][1] / max(length(c), 1.); vP = vec4(u, a1.z * min(1., px * 3.) * (1. - u), a1.w, t); }`;
const SHOCK_F = /* glsl */`
in vec2 vUv; in float vZ; flat in vec4 vP; flat in vec2 vMid; out vec4 o;
void main(){ if (vZ > sceneZ() * 1.02) discard; float r = length(vUv); if (r > 1.) discard; vec2 d = vUv / max(r, 1e-3); d.x *= uRes.y / uRes.x;
  if (vP.z > .5){ vec2 n = texture(uNoise2D, vUv * .35 + vec2(vP.w * .13, -vP.w * .31)).rg + texture(uNoise2D, vUv * .9 - vec2(vP.w * .2, vP.w * .5)).gr - 1.; o = vec4(n * smoothstep(1., .2, r) * vP.y, 0., 1.); return; }
  float w = .10 + .06 * vP.x, k = (r - .86) / w; o = vec4(-d * exp(-k * k * 3.) * k * 2.2 * vP.y, 0., 1.); }`;
const JET_V = /* glsl */`
in vec4 b0, b1; out vec2 vUv; out float vZ; flat out vec2 vP;      // nozzle from the camera, radius | far end, strength
void main(){ vec3 a = b0.xyz, b = b1.xyz, D = normalize(b - a), c = mix(a, b, position.x); vec3 S = cross(D, -normalize(c)); float sn = length(S); S = sn > .02 ? S / sn : vec3(0., 1., 0.); float w = b0.w * mix(1.1, 5., position.x); gl_Position = clipOf(c + S * position.y * w); vZ = gl_Position.w; vUv = vec2(position.x, position.y); float px = b0.w * projectionMatrix[1][1] * uRes.y * .5 / max(length(a), 1.); vP = vec2(b1.w * smoothstep(1., 9., px), px); }`;
const JET_F = /* glsl */`
in vec2 vUv; in float vZ; flat in vec2 vP; out vec4 o;
void main(){ if (vZ > sceneZ() + .4 || vP.x <= 0.) discard; vec2 q = vec2(vUv.y * mix(.12, .5, vUv.x), vUv.x * 1.3 - uT * 2.6); vec2 n = texture(uNoise2D, q).rg + texture(uNoise2D, q * 2.3 + .4).gr - 1.; float k = smoothstep(1., .1, abs(vUv.y)) * smoothstep(1., .15, vUv.x) * smoothstep(0., .04, vUv.x); o = vec4(n * k * vP.x, 0., 1.); }`;
const NJ = 48;

export class Heat {
  constructor(shared, engine) {
    this.engine = engine; this.out = engine.pFinal.u; this.able = !!this.out.uHeat; if (!this.able) return; this.scene = new THREE.Scene(); this.rt = rt(4, 4, { minFilter: THREE.LinearFilter }); const add = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor };
    const own = { ...shared, uRes: { value: new THREE.Vector2() } }; this.res = own.uRes.value; this.g = strip(1); this.ring = new Ring(this.g, 96, 2); this.shock = mesh(this.g, material(own, SHOCK_V, SHOCK_F, {}, add), 0);
    this.jg = strip(6); this.a = new Float32Array(NJ * 8); this.buf = new THREE.InstancedInterleavedBuffer(this.a, 8); this.buf.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < 2; i++) this.jg.setAttribute('b' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)); this.jg.instanceCount = 0; this.jets = mesh(this.jg, material(own, JET_V, JET_F, {}, add), 1); this.scene.add(this.shock, this.jets); this.n = 0;
  }
  // A pressure wave (kind 0) or a pocket of shimmering air (kind 1).
  add(now, life, x, y, z, radius, strength, kind = 0) { if (!this.able) return; const R = this.ring, k = R.add(now + life), a = R.a; a[k] = x; a[k + 1] = y; a[k + 2] = z; a[k + 3] = now; a[k + 4] = radius; a[k + 5] = life; a[k + 6] = strength; a[k + 7] = kind; }
  // Exhaust from (x, y, z), camera-relative, streaming to (X, Y, Z).
  jet(x, y, z, X, Y, Z, r, s) { if (!this.able || this.n >= NJ) return; const k = this.n++ * 8, a = this.a; a[k] = x; a[k + 1] = y; a[k + 2] = z; a[k + 3] = r; a[k + 4] = X; a[k + 5] = Y; a[k + 6] = Z; a[k + 7] = s; }
  flush(now, cam) {
    if (!this.able) return; const n = this.n; this.n = 0; this.jg.instanceCount = n; this.jets.visible = n > 0; if (n) this.buf.needsUpdate = true; this.shock.visible = this.ring.flush(now); const on = n > 0 || this.shock.visible; this.out.uHeatK.value = on ? 1 : 0; if (!on) return;
    const e = this.engine, r = e.r, w = Math.max(8, e.W >> 1), h = Math.max(8, e.H >> 1); if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h); this.res.set(w, h); this.out.uHeat.value = this.rt.texture; const old = r.getRenderTarget(); r.setRenderTarget(this.rt); r.clear(true, false, false); r.render(this.scene, cam); r.setRenderTarget(old);
  }
  clear() { if (this.able) this.ring.clear(); }
}
