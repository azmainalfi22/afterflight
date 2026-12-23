import * as THREE from 'three';
import { material, mesh, strip } from './common.js';

// Rain and cloud shreds live in boxes that wrap around the camera, so a few thousand drops fill the whole sky.
// Nothing is written per drop: the shader derives everything from the instance number.
const HASH = /* glsl */`vec3 rnd3(float n){ return fract(sin(vec3(n * 12.9898, n * 78.233 + 1.7, n * 39.425 + 4.1)) * vec3(43758.5453, 28001.8384, 50849.4141)); }
`;
const RAIN_V = HASH + /* glsl */`
uniform vec3 uFall[2], uVel; uniform float uAmt; out vec2 vUv; out float vZ; flat out vec4 vC;
void main(){ int near = gl_InstanceID % 4 == 0 ? 1 : 0; float B = near == 1 ? 7. : 44.; vec3 h = rnd3(float(gl_InstanceID) + 1.), p = mod(h * B - uFall[near], B) - B * .5; vec3 v = vec3(uWindV.x, -9.5, uWindV.z) - uVel; float sp = length(v), sh = min(near == 1 ? .004 : .009, 3.2 / sp) * (.45 + .8 * h.y);
  mat3 V = mat3(viewMatrix); vec3 a = V * p, b = V * (p - v * sh); float zn = -.35; if (a.z > zn || b.z > zn) DEAD
  vec4 A = projectionMatrix * vec4(a, 1.), C = projectionMatrix * vec4(b, 1.); vec2 asp = uRes * .5, d = (A.xy / A.w - C.xy / C.w) * asp; float len = max(length(d), .01); d /= len; vec4 Q = position.x < .5 ? C : A; float px = (near == 1 ? .0011 : .0016) * projectionMatrix[1][1] * uRes.y * .5 / Q.w, w = max(px, .55);
  gl_Position = vec4(Q.xy + vec2(-d.y, d.x) * position.y * w * 1.6 / asp * Q.w, Q.zw); vZ = Q.w; vUv = vec2(position.x, position.y); float fade = smoothstep(B * .5, B * .3, length(p)); vec3 vd = normalize(p);
  vec3 L = (ambientUp() * .55 + ambientSide() * .45) * .3183 * 1.6 + sunAt(uCamPos) * .06 * (1. + 9. * pow(max(0., dot(vd, uSunDir)), 24.)) + fxLight(uCamPos + p, -vd) * .8; vC = vec4(L, fade * uAmt * min(1., px / .55 + .12) * (near == 1 ? .20 : .29) * (.3 + h.x)); }`;
const RAIN_F = /* glsl */`in vec2 vUv; in float vZ; flat in vec4 vC; out vec4 o; void main(){ if (vZ > sceneZ()) discard; float a = vC.w * (1. - vUv.y * vUv.y) * smoothstep(0., .25, vUv.x) * smoothstep(1., .8, vUv.x); o = vec4(vC.rgb * a, a); }`;

// Shreds of cloud torn past the canopy. Stretched along the way we fly, because that is all an eye can catch.
const WISP_V = HASH + /* glsl */`
uniform vec3 uFall[2], uVel; uniform float uAmt, uAuto; out vec2 vUv; out float vZ; flat out vec4 vC, vF; flat out float vGrow;
// How deep in cloud the camera is, read from the cloud picture: near and dense over most of the view means inside.
float inside(){ float s = 0.; for (int y = 0; y < 3; y++) for (int x = 0; x < 4; x++){ vec2 u = vec2(.14 + float(x) * .24, .2 + float(y) * .3); s += (1. - textureLod(uCloud, u, 0.).a) * smoothstep(900., 180., textureLod(uCloudD, u, 0.).r); } return smoothstep(.12, .62, s / 12.); }
void main(){ const float B = 190.; float am = uAmt * (uAuto > .5 ? inside() : 1.); if (am < .02) DEAD vec3 h = rnd3(float(gl_InstanceID) + 31.), k = rnd3(float(gl_InstanceID) + 77.), p = mod(h * B - uFall[1], B) - B * .5; float sp = length(uVel), s = mix(7., 26., k.x * k.x); vec3 D = sp > 1. ? uVel / sp : vec3(0., 0., 1.), Z = normalize(-p), S = cross(D, Z); float sn = length(S); S = sn > .02 ? S / sn : vec3(0., 1., 0.); vec3 T = normalize(cross(Z, S)); float st = 1. + sp * .011 * sn; vec2 g = vec2(position.x * 2. - 1., position.y);
  vec3 r = p + T * g.x * s * st + S * g.y * s; gl_Position = clipOf(r); vZ = gl_Position.w; vUv = g * .5 + .5; float d = length(p); vC.w = am * smoothstep(B * .5, B * .28, d) * smoothstep(s * .35, s * 1.3, d) * (.30 + .45 * k.y) / sqrt(st); vC.rgb = (ambientUp() * .62 + ambientSide() * .5) * .3183 + sunAt(uCamPos) * .3183 * (.35 + 2. * pow(max(0., dot(-Z, uSunDir)), 8.)) + fxLight(uCamPos + p, Z); float f = 26. + floor(k.z * 36.); vF = vec4(f, k.z < .5 ? 1. : -1., 0., 0.); vGrow = s; if (vC.w < .004) DEAD }`;
const WISP_F = /* glsl */`uniform sampler2D puffA, puffB; in vec2 vUv; in float vZ; flat in vec4 vC, vF; flat in float vGrow; out vec4 o;
void main(){ float sf = soft(vZ, vGrow * .8); if (sf <= 0.) discard; vec2 u = (vec2(mod(vF.x, 8.), 7. - floor(vF.x / 8.)) + vUv) / 8.; vec4 a = textureLod(puffA, u, 1.5), b = textureLod(puffB, u, 1.5); float al = smoothstep(.05, .95, b.z) * vC.w * sf; o = vec4(vC.rgb * (.62 + .5 * a.z * a.z) * al, al); }`;

export class Weather {
  constructor(shared, sheets, scene) {
    this.u = { uFall: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uVel: { value: new THREE.Vector3() }, uAmt: { value: 0 } }; this.w = { uFall: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uVel: { value: new THREE.Vector3() }, uAmt: { value: 0 }, uAuto: { value: 0 }, puffA: sheets.puffA, puffB: sheets.puffB };
    this.rg = strip(1); this.wg = strip(1); this.rain = mesh(this.rg, material(shared, RAIN_V, RAIN_F, this.u), 50); this.wisp = mesh(this.wg, material(shared, WISP_V, WISP_F, this.w), 48); scene.add(this.rain, this.wisp); this.max = 7500; this.shared = shared; this.way = new THREE.Vector3(); this.at = 0;
  }
  setRain(a, vel, camVel) { this.u.uAmt.value = a > 0 ? (.45 + .55 * a) * Math.min(1, a * 6) : 0; this.u.uVel.value.copy(vel || camVel); this.rg.instanceCount = Math.round(this.max * a); this.rain.visible = a > .01; }
  setWisps(a, vel, camVel, auto) { this.w.uAuto.value = auto ? 1 : 0; this.w.uAmt.value = Math.min(1, a); this.w.uVel.value.copy(vel || camVel); this.wg.instanceCount = 56; this.wisp.visible = a > .01; }
  // Where the boxes stand relative to the camera. The way of the wind is added up, so a gust turns the rain and does not make it jump. Done here in double precision, far from the origin floats are too coarse.
  flush(cam, t, wind) { const m = (v, b) => ((v % b) + b) % b, W = this.way.addScaledVector(wind, Math.max(0, t - this.at)); this.at = t; for (let k = 0; k < 2; k++) { const B = k ? 7 : 44; this.u.uFall.value[k].set(m(cam.x - W.x, B), m(cam.y + 9.5 * t, B), m(cam.z - W.z, B)); } this.w.uFall.value[1].set(m(cam.x - W.x, 190), m(cam.y, 190), m(cam.z - W.z, 190)); }
}
