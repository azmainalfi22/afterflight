import * as THREE from 'three';
import { COMMON, ATMO, AERIAL, CLOUD_SHADOW } from '../../engine/glsl.js';
import { U } from '../../engine/gpu.js';

export const LIGHTS = 8;

// Nearby fires and flares as point lights. Any material can use this: spread `fx.lights` into its uniforms.
// Returns irradiance / PI, so multiply by albedo. Colour is radiant intensity, w of the position is the reach.
export const FX_LIGHTS = /* glsl */`
uniform vec4 uFxL[${LIGHTS}], uFxLC[${LIGHTS}];
vec3 fxLight(vec3 p, vec3 n){ vec3 s = vec3(0); for (int i = 0; i < ${LIGHTS}; i++){ if (uFxLC[i].w <= 0.) continue; vec3 v = uFxL[i].xyz - p; float d2 = dot(v, v), r = uFxL[i].w, w = max(0., 1. - d2 / (r * r)); s += uFxLC[i].rgb * (w * w * max(0., dot(n, v) / sqrt(d2 + 1.) * .85 + .15) / (d2 + uFxLC[i].w)); } return s / 3.14159; }
`;

// Everything an effect needs to know about the world around it. Vertex stage: light, haze and cloud are
// worked out once per corner, so the fragment stage stays cheap where smoke overlaps.
export const VS = COMMON + ATMO + AERIAL + CLOUD_SHADOW + FX_LIGHTS + /* glsl */`
uniform sampler2D uCloud, uCloudD; uniform vec4 uCloudA; uniform vec2 uNF, uRes; uniform float uT, uDt; uniform vec3 uWindV, uCamVel;
#define DEAD { gl_Position = vec4(2., 2., 2., 1.); return; }
vec4 clipOf(vec3 rel){ return projectionMatrix * vec4(mat3(viewMatrix) * rel, 1.); }
float sunShade(vec3 p){ return mix(cloudShadow(p), 1., smoothstep(uCloudA.x, uCloudA.y, p.y)); }
vec3 sunAt(vec3 p){ return sunAtAlt(p.y) * sunShade(p); }
// What lies between the eye and the effect: rgb is added in proportion to opacity, a multiplies.
vec4 airTo(vec4 clip, float dist){
  vec2 uv = clamp(clip.xy / max(clip.w, 1e-3) * .5 + .5, .002, .998); vec4 a = aerial(uv, dist * .001), c = textureLod(uCloud, uv, 0.);
  float cd = textureLod(uCloudD, uv, 0.).r, m = smoothstep(cd * .55, cd * 1.05, dist), t = mix(1., c.a, m); return vec4(a.rgb * t + c.rgb * m, a.a * t);
}
// Light arriving along six axes of a sprite: right, left, up, down, front (from the viewer), back.
void sixLights(vec3 p, vec3 X, vec3 Y, vec3 Z, out vec3 l[6]){
  vec3 up = ambientUp() * .3183, sd = ambientSide() * .3183, dn = sd * .34 + sunAtAlt(1.) * max(uSunDir.y, 0.) * .012, ax[3] = vec3[3](X, Y, Z);
  vec3 sun = sunAt(p) * .3183 * .92; float fw = max(0., -dot(Z, uSunDir)); sun *= 1. + 2.6 * fw * fw * fw * fw * fw * fw;
  for (int i = 0; i < 3; i++){ float y = ax[i].y, d = dot(ax[i], uSunDir); vec3 a = mix(sd, up, max(y, 0.)), b = mix(sd, up, max(-y, 0.)); a = mix(a, dn, max(-y, 0.)); b = mix(b, dn, max(y, 0.)); l[i * 2] = a * .40 + (d > 0. ? sun * d * d : vec3(0)); l[i * 2 + 1] = b * .40 + (d < 0. ? sun * d * d : vec3(0)); }
  for (int k = 0; k < ${LIGHTS}; k++){ if (uFxLC[k].w <= 0.) continue; vec3 v = uFxL[k].xyz - p; float d2 = dot(v, v), r = uFxL[k].w, w = max(0., 1. - d2 / (r * r)); vec3 e = uFxLC[k].rgb * (w * w * .3183 / (d2 + uFxLC[k].w)); v /= sqrt(d2) + 1.;
    for (int i = 0; i < 3; i++){ float d = dot(ax[i], v); l[i * 2 + (d > 0. ? 0 : 1)] += e * d * d; } }
}
// Slow swirling drift that grows with age; the same for neighbours, so ribbons bend instead of tearing.
vec3 drift(vec3 p, float t){ vec3 q = p * .021; return vec3(sin(q.y * 1.7 + q.z + t * .31) + .5 * sin(q.z * 3.9 - q.x * 2.1 + t * .53), .7 * sin(q.x * 1.9 - q.z * 1.3 + t * .27) + .35 * sin(q.x * 4.7 + q.z * 2.9), sin(q.x * 1.6 + q.y * 1.1 - t * .29) + .5 * sin(q.y * 4.3 + q.x * 3.1 + t * .47)); }
`;

export const FS = COMMON + /* glsl */`
uniform sampler2D uDepth; uniform vec2 uNF, uRes; uniform float uT; uniform sampler2D uNoise2D;
float sceneZ(){ float z = texture(uDepth, gl_FragCoord.xy / uRes).r; return uNF.x * uNF.y / (uNF.y - z * (uNF.y - uNF.x)); }
// 0 behind solid things, 1 in the open, soft in between. zv: own distance along the view axis.
float soft(float zv, float range){ return saturate((sceneZ() - zv) / range); }
// Glow of burning gas. e runs 0..1; brightness goes with its fourth power.
vec3 fire(float e){ vec3 c = mix(vec3(1., .07, .006), vec3(1., .20, .022), smoothstep(.10, .45, e)); c = mix(c, vec3(1., .37, .075), smoothstep(.45, .8, e)); c = mix(c, vec3(1., .68, .36), smoothstep(.85, 1.15, e)); float q = e * e; return c * q * q; }
`;

export const PREMUL = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, side: THREE.DoubleSide };

// Uniforms every effect shares. The depth test happens in the shaders: the target they draw into has no scene depth.
export function makeShared(engine) {
  const S = engine.shared, v = n => ({ value: Array.from({ length: n }, () => new THREE.Vector4()) });
  return { ...U, uDepth: S.uDepth, uNF: S.uNF, uRes: S.uRes, uCloud: S.uCloud, uCloudD: S.uCloudD, uCloudA: engine.clouds.u.uCloudA,
    uT: { value: 0 }, uDt: { value: .016 }, uWindV: { value: new THREE.Vector3() }, uCamVel: { value: new THREE.Vector3() }, uFxL: v(LIGHTS), uFxLC: v(LIGHTS), uPitL: { value: new THREE.Vector3(0, 0, -1) }, uPitC: { value: new THREE.Vector3() } };
}

export function material(shared, vert, frag, uniforms = {}, opts = {}) {
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS + vert, fragmentShader: FS + frag, uniforms: { ...shared, ...uniforms }, ...PREMUL, ...opts });
}

export function mesh(geo, mat, order) { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = false; m.visible = false; return m; }

// A strip `n` quads long. x runs 0..1 along it, y is -1 or 1 across.
export function strip(n = 1) {
  const g = new THREE.InstancedBufferGeometry(), p = new Float32Array((n + 1) * 6), ix = new Uint16Array(n * 6);
  for (let i = 0; i <= n; i++) p.set([i / n, -1, 0, i / n, 1, 0], i * 6);
  for (let i = 0; i < n; i++) ix.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3], i * 6);
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g;
}

// Records written once at birth and never touched again. `vecs` vec4 per record, exposed to the shader as a0, a1 ...
export class Ring {
  constructor(geo, count, vecs) {
    this.n = count; this.w = vecs * 4; this.a = new Float32Array(count * this.w); this.end = new Float32Array(count); this.i = 0; this.high = 0; this.until = 0; this.geo = geo; geo.instanceCount = 0;
    this.buf = new THREE.InstancedInterleavedBuffer(this.a, this.w); this.buf.setUsage(THREE.DynamicDrawUsage); this.range = { start: 0, count: 0 }; this.lo = 1e9; this.hi = -1;
    for (let k = 0; k < vecs; k++) geo.setAttribute('a' + k, new THREE.InterleavedBufferAttribute(this.buf, 4, k * 4));
  }
  // Returns the offset of a fresh record; dies = when it can be forgotten.
  add(dies) { const i = this.i; this.i = (i + 1) % this.n; this.end[i] = dies; if (dies > this.until) this.until = dies; if (i + 1 > this.high) this.high = i + 1; this.touch(i); return i * this.w; }
  touch(i) { if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i; }
  // True while something is alive. Uploads only what changed.
  flush(now) {
    if (this.hi >= 0) { const r = this.range; r.start = this.lo * this.w; r.count = (this.hi - this.lo + 1) * this.w; this.buf.updateRanges.length = 0; this.buf.updateRanges.push(r); this.buf.needsUpdate = true; this.lo = 1e9; this.hi = -1; }
    if (now > this.until) { this.i = 0; this.high = 0; } this.geo.instanceCount = this.high; return this.high > 0;
  }
  clear() { this.a.fill(0); this.end.fill(0); this.i = this.high = 0; this.until = 0; this.lo = 0; this.hi = this.n - 1; }
}

export const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const sgn = () => Math.random() < .5 ? -1 : 1;
// Random direction, no allocation.
export function dir(o) { const z = rnd(-1, 1), a = rnd(Math.PI * 2), r = Math.sqrt(1 - z * z); return o.set(Math.cos(a) * r, z, Math.sin(a) * r); }

// Any geometry as pure light in the effects layer: additive, hazed, hidden behind solid things. Set matrices and colours as on every InstancedMesh.
export function glowMesh(shared, geometry, count, order = 34) {
  const m = new THREE.InstancedMesh(geometry, material(shared, /* glsl */`out vec3 vC; out float vZ; void main(){ vec3 r = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz - uCamPos, c = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz - uCamPos; gl_Position = clipOf(r); vZ = gl_Position.w; float d = length(r);
      #ifdef USE_INSTANCING_COLOR
      vC = instanceColor;
      #else
      vC = vec3(1.);
      #endif
      vC *= airTo(gl_Position, d).a; }`, /* glsl */`in vec3 vC; in float vZ; out vec4 o; void main(){ float k = soft(vZ, 1. + vZ * .004); if (k <= 0.) discard; o = vec4(vC * k, 0.); }`), count);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.renderOrder = order; m.count = 0; return m;
}

// The dark shape of something inside a cloud while lightning lights the cloud up from within. Only what cloud hides is drawn.
export function shadeMaterial(shared) {
  return material(shared, /* glsl */`out float vZ, vHid; void main(){ vec3 r = (modelMatrix * vec4(position, 1.)).xyz - uCamPos; gl_Position = clipOf(r); vZ = gl_Position.w; vHid = 1. - airTo(gl_Position, length(r)).a; }`,
    /* glsl */`uniform float uDark; in float vZ, vHid; out vec4 o; void main(){ if (vZ > sceneZ() + .15 + fwidth(vZ) * 1.5) discard; o = vec4(0., 0., 0., uDark * smoothstep(.12, .6, vHid)); }`, { uDark: { value: 0 } }, { side: THREE.FrontSide });
}
