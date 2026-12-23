import * as THREE from 'three';
import { material, mesh, strip, Ring, rnd } from './common.js';

// Straight glowing lines: energy beams and the many short pieces of a lightning bolt.
const LINE_V = /* glsl */`
in vec4 a0, a1, a2, a3; out vec2 vUv; out float vZ, vL; flat out vec4 vCol, vP;   // start, birth | end, life | colour, width | style, seed, place along the bolt, branch
void main(){
  float t = uT - a0.w, u = t / a1.w; if (t < 0. || u >= 1.) DEAD int st = int(a3.x + .5); bool bolt = st == 1; float I = 1.;   // 0 beam, 1 lightning, 2 lance, 3 arc
  if (bolt){                               // leader creeping down, return stroke, two or three restrikes, then a cooling channel
    float L = .045, s = t - L; if (t < L){ if (a3.z > t / L) DEAD I = .05 + .25 * exp(-(t / L - a3.z) * 30.); }
    else { float r1 = .07 + .06 * a3.y, r2 = r1 + .07 + .09 * fract(a3.y * 7.); I = exp(-s * 26.) * mix(1., .45, step(.5, a3.w)) + step(.5, .5 - a3.w + .5) * (.8 * step(r1, s) * exp(-(s - r1) * 30.) + .6 * step(r2, s) * exp(-(s - r2) * 24.)); I += .035 * exp(-s * 6.) * (a3.w > .5 ? .3 : 1.); }
  } else if (st == 2) I = 1.;
  else if (st == 3) I = (1. - u) * (.25 + .9 * step(.35, fract(sin(floor(uT * 55.) * 12.99 + a3.y * 78.2) * 43758.5)));
  else I = smoothstep(0., .03, t) * smoothstep(1., .55, u) * (.88 + .12 * sin(uT * 91. + a3.y * 40.));
  mat3 V = mat3(viewMatrix); vec3 b = V * (a0.xyz - uCamPos), h = V * (a1.xyz - uCamPos); float full = length(h - b), l0 = 0., l1 = full, zn = -uNF.x * 1.05; if (h.z > zn && b.z > zn) DEAD
  if (h.z > zn){ float k = (zn - b.z) / (h.z - b.z); h = mix(b, h, k); l1 = full * k; } if (b.z > zn){ float k = (zn - h.z) / (b.z - h.z); l0 = l1 + (l0 - l1) * k; b = mix(h, b, k); }
  vec4 H = projectionMatrix * vec4(h, 1.), B = projectionMatrix * vec4(b, 1.); vec2 asp = uRes * .5, dr = (H.xy / H.w - B.xy / B.w) * asp; float len = length(dr); dr = len > .01 ? dr / len : vec2(1, 0); vec4 C = position.x < .5 ? B : H;
  float px = a2.w * projectionMatrix[1][1] * uRes.y * .5 / C.w; if (st == 2) px = min(px, uRes.y * .014); float w = max(px, .7),   // a lance that leaves from beside the pilot must not fill the view
    q = w * (bolt || st == 3 ? 9. : st == 2 ? 11. : 6.), sd = position.x * 2. - 1.; vec2 off = (vec2(-dr.y, dr.x) * position.y * q + dr * sd * w * (bolt || st == 3 ? .5 : 1.)) / asp; gl_Position = vec4(C.xy + off * C.w, C.zw);
  vZ = C.w; vL = mix(l0, l1, position.x); vUv = vec2(position.x, position.y); vec4 A = airTo(H, H.w); vCol = vec4(a2.rgb * I * min(1., px / .7 + .25), I) * A.a; vP = vec4(a3.xy, a2.w, st == 2 ? t : full);
}`;
const LINE_F = /* glsl */`
in vec2 vUv; in float vZ, vL; flat in vec4 vCol, vP; out vec4 o;
void main(){ float v = abs(vUv.y), s = step(vZ, sceneZ()); if (s <= 0.) discard; vec3 c;
  if (vP.x > 1.5 && vP.x < 2.5){                                            // lance: a blinding rod that burns away into torn threads of light
    float t = vP.w, x = v * 11., q = vL / vP.z, thin = mix(1., .22, smoothstep(.03, .30, t)), n = texture(uNoise2D, vec2(q * .012 - t * .5, vUv.y * .6 + vP.y)).r, n2 = texture(uNoise2D, vec2(q * .05 + t * .8, vUv.y * 1.7 - vP.y)).a, burst = exp(-t * 11.), glow = exp(-t * 3.2);
    float seen = smoothstep(1.3, .35, fwidth(q * .55)), coil = sin(q * .55 - t * 34. + vP.y * 6.) * (1.6 + t * 9.), th = exp(-pow((vUv.y * 11. - coil) * mix(1.5, .8, smoothstep(0., .5, t)), 2.)) + exp(-pow((vUv.y * 11. + coil) * mix(1.5, .8, smoothstep(0., .5, t)), 2.));
    c = (vCol.rgb * .5 + dot(vCol.rgb, vec3(.33)) * 1.3) * exp(-x * x / (thin * thin) * 1.4) * (burst * 1.6 + glow * .10 * n * n * 2.) + vCol.rgb * (exp(-x * x * .10) * (burst * .55 + glow * .05 * n) + th * seen * (glow * .30) * smoothstep(.3, .8, n2) + .05 * exp(-x * .45) * (1. - v) * (burst + glow * .15)); }
  else if (vP.x > .5){ float x = v * 9.; c = vCol.rgb * (exp(-x * x * 1.6) + .055 * exp(-x * .9) * (1. - v)) ; }
  else { float x = v * 6., q = vL / vP.z; float n = texture(uNoise2D, vec2(q * .008 - uT * 1.9, vUv.y * .33 + vP.y)).r, n2 = texture(uNoise2D, vec2(q * .021 - uT * 3.3, vUv.y * .8 - vP.y)).a; float tw = sin(q * .35 - uT * 46. + vP.y * 9.) * .9, fil = exp(-pow((vUv.y * 6. - tw) * 1.7, 2.)) + exp(-pow((vUv.y * 6. + tw) * 1.7, 2.));
    float core = exp(-x * x * 2.2), sheath = exp(-x * x * .32) * (.25 + n * n * 1.6); c = vCol.rgb * (sheath * .32 + fil * .22 * n2 + .10 * exp(-x * .8) * (1. - v)) + (vCol.rgb * .5 + dot(vCol.rgb, vec3(.33)) * 1.1) * core * (.85 + .3 * n); }
  o = vec4(c, 0.); }`;

const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();

export class Lines {
  constructor(shared, scene, n = 4096) { this.geo = strip(1); this.ring = new Ring(this.geo, n, 4); this.mesh = mesh(this.geo, material(shared, LINE_V, LINE_F), 42); scene.add(this.mesh); this.pt = new Float32Array(65 * 3); }
  add(now, life, x0, y0, z0, x1, y1, z1, width, r, g, b, bolt = 0, seed = Math.random(), along = 0, branch = 0) { const R = this.ring, k = R.add(now + life), a = R.a; a[k] = x0; a[k + 1] = y0; a[k + 2] = z0; a[k + 3] = now; a[k + 4] = x1; a[k + 5] = y1; a[k + 6] = z1; a[k + 7] = life; a[k + 8] = r; a[k + 9] = g; a[k + 10] = b; a[k + 11] = width; a[k + 12] = bolt; a[k + 13] = seed; a[k + 14] = along; a[k + 15] = branch; return k / R.w; }
  move(i, a, b) { const R = this.ring, k = i * R.w; R.a[k] = a.x; R.a[k + 1] = a.y; R.a[k + 2] = a.z; R.a[k + 4] = b.x; R.a[k + 5] = b.y; R.a[k + 6] = b.z; R.touch(i); }
  // Midpoint displacement, then side branches that lean the way the bolt is going.
  bolt(now, a, b, width = 1.6, seed = Math.random(), depth = 0, from = 0) {
    const n = depth ? 16 : 64, p = depth ? new Float32Array((n + 1) * 3) : this.pt, len = v0.subVectors(b, a).length(); let amp = len * (depth ? .13 : .075); p[0] = a.x; p[1] = a.y; p[2] = a.z; p[n * 3] = b.x; p[n * 3 + 1] = b.y; p[n * 3 + 2] = b.z;
    for (let s = n; s > 1; s >>= 1) { for (let i = s >> 1; i < n; i += s) for (let k = 0; k < 3; k++) p[i * 3 + k] = (p[(i - (s >> 1)) * 3 + k] + p[(i + (s >> 1)) * 3 + k]) * .5 + rnd(-amp, amp) * (k === 1 ? .55 : 1); amp *= .60; }
    const w = width * (depth ? .5 / depth : 1), L = depth ? 60 : 260, life = .75; for (let i = 0; i < n; i++) { const k = i * 3, q = depth ? 1 - i / n : 1; this.add(now, life, p[k], p[k + 1], p[k + 2], p[k + 3], p[k + 4], p[k + 5], w * (.4 + .6 * q), L * .74 * q, L * .80 * q, L * 1.0 * q, 1, seed, from + (depth ? .35 : 1) * i / n, depth ? 1 : 0); }
    if (depth > 1) return; const m = depth ? 2 : 7; for (let j = 0; j < m; j++) { const i = (depth ? 3 : 6) + Math.random() * (n * .75) | 0, k = i * 3, l = len * rnd(.10, .34) * (depth ? .8 : 1); v1.set(p[k], p[k + 1], p[k + 2]); v0.subVectors(b, a).normalize().multiplyScalar(l); v2.set(rnd(-1, 1), rnd(-.35, .35), rnd(-1, 1)).multiplyScalar(l * .75); v0.add(v2).add(v1); const A = v1.clone(), B = v0.clone(); this.bolt(now, A, B, width, seed, depth + 1, from + i / n * (depth ? .35 : 1)); }
  }
  // A spark jumping from a to b: three different paths in quick succession.
  arc(now, a, b, width, r, g, bl, life = .34) {
    const p = this.pt, n = 16, len = a.distanceTo(b), side = Math.min(len * .16, 14);
    for (let k = 0; k < 3; k++) { let amp = side * (.6 + k * .3); p[0] = a.x; p[1] = a.y; p[2] = a.z; p[n * 3] = b.x; p[n * 3 + 1] = b.y; p[n * 3 + 2] = b.z; for (let s = n; s > 1; s >>= 1) { for (let i = s >> 1; i < n; i += s) for (let c = 0; c < 3; c++) p[i * 3 + c] = (p[(i - (s >> 1)) * 3 + c] + p[(i + (s >> 1)) * 3 + c]) * .5 + rnd(-amp, amp); amp *= .58; }
      const seed = Math.random(), L = k ? .45 : 1; for (let i = 0; i < n; i++) { const c = i * 3; this.add(now + k * .05, life - k * .05, p[c], p[c + 1], p[c + 2], p[c + 3], p[c + 4], p[c + 5], width * (k ? .6 : 1), r * L, g * L, bl * L, 3, seed); } }
  }
  flush(now) { this.mesh.visible = this.ring.flush(now); }
  clear() { this.ring.clear(); }
}

// Energy shield: the sphere is only seen where something hits it. A wave of light runs out through hexagonal cells.
const SHIELD_V = /* glsl */`
in vec4 a0, a1, a2, a3, a4; out vec3 vRel; flat out vec4 vC, vD, vK, vP;
void main(){ float t = uT - a0.w; if (t < 0. || t >= a1.w) DEAD vec3 c = a0.xyz + a4.xyz * t - uCamPos; float d = length(c), R = a2.w; vC = vec4(c, R); vD = vec4(a1.xyz, t / a1.w); vK = vec4(a2.rgb * mix(1., .07, smoothstep(.07, .38, R / d)), a3.x); /* a jet that passes close by must not fill the view with light */ vP = a3; vec2 g = vec2(position.x * 2. - 1., position.y);
  if (d < R * 1.06){ vec3 F = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]), X = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Y = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); vRel = F + X * g.x / projectionMatrix[0][0] + Y * g.y / projectionMatrix[1][1]; gl_Position = vec4(g, .5, 1.); return; }
  vec3 Z = -c / d, Y = normalize(vec3(0, 1, 0) - Z * Z.y + vec3(1e-3, 0, 1e-3)), X = cross(Y, Z); float s = R / sqrt(max(1e-3, 1. - R * R / (d * d))) * 1.02; vRel = c + (X * g.x + Y * g.y) * s; gl_Position = clipOf(vRel); }`;
const SHIELD_F = /* glsl */`
in vec3 vRel; flat in vec4 vC, vD, vK, vP; out vec4 o; uniform vec3 uFwd;
float hexEdge(vec2 p, out vec2 id){ const vec2 s = vec2(1., 1.7320508); vec4 h = floor(vec4(p, p - vec2(.5, 1.)) / s.xyxy) + .5; vec4 q = vec4(p - h.xy * s, p - (h.zw + .5) * s); vec2 c; if (dot(q.xy, q.xy) < dot(q.zw, q.zw)){ c = q.xy; id = h.xy; } else { c = q.zw; id = h.zw + 9.4; } c = abs(c); return .5 - max(dot(c, s * .5), c.x); }
vec3 at(vec3 n, float facing){ vec3 D = vD.xyz; float th = acos(clamp(dot(n, D), -1., 1.)), u = vD.w; vec3 A = normalize(abs(D.y) > .9 ? cross(D, vec3(1, 0, 0)) : cross(D, vec3(0, 1, 0))), B = cross(D, A); vec2 q = vec2(dot(n, A), dot(n, B)); q *= th / max(1e-4, length(q)); vec2 id; float e = hexEdge(q * 15., id), r = hash12(id + vP.y * 37.);
  float w = pow(u, .6) * 1.5 * vP.z, ring = exp(-pow((th - w) / (.05 + .10 * u), 2.)), wash = exp(-th * th * (9. + 30. * u) / max(vP.z, .2)), line = smoothstep(.085, .0, e), rim = pow(1. - facing, 3.);
  return vK.rgb * (1. - u) * (ring * (.35 + 2.6 * line + .7 * step(.72, r)) + wash * (1.6 + 2.4 * line + 1.2 * r) * (1. - u) + exp(-th * th * 260.) * 9. * (1. - u) * (1. - u) + rim * .10 * smoothstep(1.9, .2, th)); }
void main(){ vec3 d = normalize(vRel); float b = dot(vC.xyz, d), D = b * b - dot(vC.xyz, vC.xyz) + vC.w * vC.w; if (D < 0.) discard; float s = sqrt(D), z = sceneZ(), cz = max(.05, dot(d, uFwd)); vec3 c = vec3(0);
  float t0 = b - s, t1 = b + s; if (t0 > 0. && t0 * cz < z){ vec3 n = (d * t0 - vC.xyz) / vC.w; c += at(n, abs(dot(n, d))); } if (t1 > 0. && t1 * cz < z){ vec3 n = (d * t1 - vC.xyz) / vC.w; c += at(n, abs(dot(n, d))) * .4; } o = vec4(c * vK.w, 0.); }`;

export class Shields {
  constructor(shared, scene, uFwd, n = 48) { this.geo = strip(1); this.ring = new Ring(this.geo, n, 5); this.mesh = mesh(this.geo, material(shared, SHIELD_V, SHIELD_F, { uFwd }), 41); scene.add(this.mesh); }
  add(now, life, c, radius, dx, dy, dz, r, g, b, power, spread, vel) { const R = this.ring, k = R.add(now + life), a = R.a; a[k] = c.x; a[k + 1] = c.y; a[k + 2] = c.z; a[k + 3] = now; a[k + 4] = dx; a[k + 5] = dy; a[k + 6] = dz; a[k + 7] = life; a[k + 8] = r; a[k + 9] = g; a[k + 10] = b; a[k + 11] = radius; a[k + 12] = power; a[k + 13] = Math.random(); a[k + 14] = spread; a[k + 16] = vel ? vel.x : 0; a[k + 17] = vel ? vel.y : 0; a[k + 18] = vel ? vel.z : 0; }
  flush(now) { this.mesh.visible = this.ring.flush(now); }
  clear() { this.ring.clear(); }
}
