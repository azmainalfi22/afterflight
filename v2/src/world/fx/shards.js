import * as THREE from 'three';
import { VS, Ring } from './common.js';
import { COMMON } from '../../engine/glsl.js';

// Torn pieces of airframe: solid, tumbling, still glowing at first. They belong to the opaque scene, so
// haze, cloud and the depth buffer treat them like everything else.
const VERT = VS + /* glsl */`
in vec4 a0, a1, a2, a3; out vec3 vN, vW; flat out vec4 vP;   // place, birth | velocity, life | size, drag, gravity, spin | axis, seed
void main(){ float t = uT - a0.w, u = t / a1.w; if (t < 0. || u >= 1.) DEAD float k = a2.y, e = (1. - exp(-k * t)) / k; vec3 p = a0.xyz + a1.xyz * e - vec3(0., a2.z, 0.) * (t - e) / k; float an = a2.w * t + a3.w * 40.; vec3 x = normalize(a3.xyz), sc = a2.x * vec3(1., .18 + .5 * fract(a3.w * 13.), .45 + .6 * fract(a3.w * 29.)) * smoothstep(1., .92, u);
  vec3 q = position * sc, n = normalize(normal / sc); float c = cos(an), s = sin(an); q = q * c + cross(x, q) * s + x * dot(x, q) * (1. - c); n = n * c + cross(x, n) * s + x * dot(x, n) * (1. - c); vN = n; vW = p + q; vP = vec4(t, a3.w, 0., 0.); gl_Position = clipOf(vW - uCamPos); }`;
const FRAG = COMMON + /* glsl */`in vec3 vN, vW; flat in vec4 vP; uniform sampler2D uNoise2D; out vec4 o; flat in vec3 vSun, vAmb; void main(){ vec3 n = normalize(vN), v = normalize(uCamPos - vW), h = normalize(v + uSunDir); float d = max(0., dot(n, uSunDir)); vec3 c = vSun * .3183 * (.10 * d + .9 * pow(max(0., dot(n, h)), 40.) * 2.) + vAmb * .3183 * .16 * (.6 + .4 * n.y); float g = texture(uNoise2D, vN.xy * .4 + vP.y).r; c += vec3(1., .22, .03) * 26. * pow(g, 3.) * exp(-vP.x * (1.2 + vP.y * 2.)); o = vec4(c, 1.); }`;

export class Shards {
  constructor(shared, scene, n = 512) {
    const g = this.geo = new THREE.InstancedBufferGeometry(), b = new THREE.TetrahedronGeometry(1, 0), p = b.attributes.position; g.setAttribute('position', p); g.setAttribute('normal', b.attributes.normal); this.ring = new Ring(g, n, 4);
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT.replace('flat out vec4 vP;', 'flat out vec4 vP; flat out vec3 vSun, vAmb;').replace('gl_Position = clipOf(vW - uCamPos);', 'gl_Position = clipOf(vW - uCamPos); vSun = sunAt(p); vAmb = ambientUp() * .6 + ambientSide() * .4 + fxLight(p, vec3(0., 1., 0.)) * 3.;'), fragmentShader: FRAG, uniforms: shared, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false; scene.add(this.mesh);
  }
  add(now, life, px, py, pz, vx, vy, vz, size, drag, spin) { const R = this.ring, k = R.add(now + life), a = R.a; a[k] = px; a[k + 1] = py; a[k + 2] = pz; a[k + 3] = now; a[k + 4] = vx; a[k + 5] = vy; a[k + 6] = vz; a[k + 7] = life; a[k + 8] = size; a[k + 9] = Math.max(.03, drag); a[k + 10] = 9.81; a[k + 11] = spin; a[k + 12] = Math.random() - .5; a[k + 13] = Math.random() - .5; a[k + 14] = Math.random() - .5; a[k + 15] = Math.random(); }
  flush(now) { this.mesh.visible = this.ring.flush(now); }
  clear() { this.ring.clear(); }
}
