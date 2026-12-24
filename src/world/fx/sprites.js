import { material, mesh, strip, Ring } from './common.js';

// Sparks and tracers: a streak runs from where the thing was a shutter time ago to where it is now, as seen
// from a camera that moved in between. Never thinner than a pixel; the light is spread instead.
const STREAK_V = /* glsl */`
in vec4 a0, a1, a2, a3; out vec2 vUv; out float vZ; flat out vec3 vCol; flat out float vHalo, vAir, vStyle;
vec3 at(float t){ float k = a2.y, e = k > .01 ? (1. - exp(-k * t)) / k : t; return a0.xyz + a1.xyz * e + vec3(0., -1., 0.) * a2.z * (k > .01 ? (t - e) / k : .5 * t * t) + uWindV * (t - e); }
void main(){
  float t = uT - a0.w, u = t / a1.w; if (t < 0. || u >= 1.) DEAD
  float sh = min(a2.w, t); mat3 V = mat3(viewMatrix); vec3 h = V * (at(t) - uCamPos), b = V * (at(t - sh) - uCamPos + uCamVel * min(sh, .012)); float zn = -uNF.x * 1.05;
  if (h.z > zn && b.z > zn) DEAD if (h.z > zn) h = mix(b, h, (zn - b.z) / (h.z - b.z)); if (b.z > zn) b = mix(h, b, (zn - h.z) / (b.z - h.z));
  vec4 H = projectionMatrix * vec4(h, 1.), B = projectionMatrix * vec4(b, 1.); vec2 asp = uRes * .5, sH = H.xy / H.w * asp, sB = B.xy / B.w * asp, dr = sH - sB; float len = length(dr); dr = len > .01 ? dr / len : vec2(1, 0);
  vec4 C = position.x < .5 ? B : H; float px = a2.x * projectionMatrix[1][1] * uRes.y * .5 / C.w, w = max(px, .75), dim = min(1., px / .75); float side = position.x < .5 ? -1. : 1.;
  float q = w * (a3.w > 1.5 && a3.w < 2.5 ? 6.5 : 3.2); vStyle = a3.w; vec2 off = (dr * side * q + vec2(-dr.y, dr.x) * position.y * q) / asp; gl_Position = vec4(C.xy + off * C.w, C.zw); vZ = C.w; vUv = vec2(mix(-q / (len + 2. * q), 1. + q / (len + 2. * q), position.x), position.y);
  vUv.x = position.x; vHalo = q / (len + 2. * q); float r = fract(sin(dot(a0.xw, vec2(12.9, 78.2))) * 43758.5);
  // 0 plain colour, 1 hot spark cooling down, 2 energy bolt, 3 coloured glitter
  if (a3.w > 2.5) vCol = a3.rgb * pow(1. - u, 1.6) * (.25 + 1.5 * step(.45, fract(r * 57. + floor(uT * 31. + r * 9.) * .618))) * smoothstep(0., .03, t);
  else if (a3.w > .5 && a3.w < 1.5){ float e = a3.x * (1. - u * u * .75); vec3 c = mix(vec3(1., .16, .02), vec3(1., .42, .11), smoothstep(.2, .75, e)); c = mix(c, vec3(1., .8, .55), smoothstep(.8, 1.3, e)); vCol = c * a3.y * e * e * (.55 + .9 * fract(r * 91. + floor(uT * 47.) * .618)); }
  else vCol = a3.rgb * smoothstep(1., .9, u) * smoothstep(0., .02, t);
  vCol *= dim; vec4 A = airTo(H, H.w); vAir = A.a;
}`;
const STREAK_F = /* glsl */`
in vec2 vUv; in float vZ; flat in vec3 vCol; flat in float vHalo, vAir, vStyle; out vec4 o;
void main(){ float x = vUv.x < vHalo ? (vHalo - vUv.x) / vHalo : vUv.x > 1. - vHalo ? (vUv.x - 1. + vHalo) / vHalo : 0., r2 = dot(vec2(x, vUv.y), vec2(x, vUv.y)); if (r2 > 1.) discard; float s = step(vZ, sceneZ()); if (s <= 0.) discard;
  float l = saturate((vUv.x - vHalo) / max(1e-3, 1. - 2. * vHalo));
  if (vStyle > 1.5 && vStyle < 2.5){ float k = mix(.45, 1., l), wh = exp(-r2 * 60.), md = exp(-r2 * 13.), ha = max(0., exp(-r2 * 3.) - .05); o = vec4((vCol * (md * .8 + ha * .10) + (vCol * .4 + dot(vCol, vec3(.5))) * wh) * k * vAir, 0.); return; }
  float core = exp(-r2 * 14.), halo = exp(-r2 * 5.) - .007; vec3 c = vCol * (core * mix(.35, 1., l * l) + max(halo, 0.) * .035 * mix(.3, 1., l)); c += dot(vCol, vec3(.33)) * core * core * .5 * l; o = vec4(c * vAir, 0.); }`;

export class Streaks {
  constructor(shared, scene, n, order = 40) { this.geo = strip(1); this.ring = new Ring(this.geo, n, 4); this.mesh = mesh(this.geo, material(shared, STREAK_V, STREAK_F), order); scene.add(this.mesh); }
  add(now, life, px, py, pz, vx, vy, vz, width, drag, grav, shutter, r, g, b, glow) { const R = this.ring, k = R.add(now + life), a = R.a; a[k] = px; a[k + 1] = py; a[k + 2] = pz; a[k + 3] = now; a[k + 4] = vx; a[k + 5] = vy; a[k + 6] = vz; a[k + 7] = life; a[k + 8] = width; a[k + 9] = drag; a[k + 10] = grav; a[k + 11] = shutter; a[k + 12] = r; a[k + 13] = g; a[k + 14] = b; a[k + 15] = +glow; return k / R.w; }
  kill(i) { if (i < 0 || i >= this.ring.n) return; this.ring.a[i * this.ring.w + 7] = 1e-6; this.ring.touch(i); }
  // Restart the streak's path from here without changing when it dies. The tail reaches back along the new direction at once.
  steer(i, now, p, v) { const R = this.ring; if (i < 0 || i >= R.n) return; const a = R.a, k = i * R.w, left = R.end[i] - now; if (left <= 0 || a[k + 7] < 1e-5) return; const sh = Math.min(a[k + 11], .03); a[k] = p.x - v.x * sh; a[k + 1] = p.y - v.y * sh; a[k + 2] = p.z - v.z * sh; a[k + 3] = now - sh; a[k + 4] = v.x; a[k + 5] = v.y; a[k + 6] = v.z; a[k + 7] = left + sh; R.touch(i); }
  flush(now) { this.mesh.visible = this.ring.flush(now); }
  clear() { this.ring.clear(); }
}

// Light without smoke: flashes, glows, shock fronts, muzzle flame. One camera-facing quad each.
export const GLOW = { soft: 0, star: 1, shock: 2, ring: 3, muzzle: 4, hot: 5, hoop: 6 };
const GLOW_V = /* glsl */`
in vec4 a0, a1, a2, a3, a4; out vec2 vUv; out float vZ; flat out vec4 vCol, vP, vAir; flat out vec3 vLit;
void main(){
  float t = uT - a0.w, u = t / a1.w; if (t < 0. || u >= 1.) DEAD int kind = int(a2.z); vec3 p = a0.xyz + a1.xyz * t; float s = mix(a2.x, a2.y, kind == 2 || kind == 3 || kind == 6 ? 1. - pow(1. - u, 2.2) : pow(u, .45));
  vec3 to = uCamPos - p, Z = normalize(to), Y = normalize(vec3(0, 1, 0) - Z * Z.y + vec3(1e-3, 0, 1e-3)), X = cross(Y, Z); float dist = length(to), px = s * projectionMatrix[1][1] * uRes.y * .5 / max(dist, .1), mn = 1.2, k = 1.; if (px < mn && kind != 2){ k = px * px / (mn * mn); s *= mn / max(px, 1e-3); }
  vec2 g = vec2(position.x * 2. - 1., position.y); vec3 rel;
  if (kind == 4){ vec3 A = normalize(a4.xyz), S = cross(A, Z); float sl = length(S); S = sl > .05 ? S / sl : X; vec3 T = normalize(cross(Z, S)); rel = p - uCamPos + S * g.y * s * .42 + A * (g.x + .82) * s * .62 + T * 0.; }
  else if (kind == 6){ vec3 A = normalize(a4.xyz), S = normalize(cross(A, abs(A.y) > .9 ? vec3(1, 0, 0) : vec3(0, 1, 0))), T = cross(A, S); rel = p - uCamPos + (S * g.x + T * g.y) * s; }
  else rel = p - uCamPos + (X * g.x + Y * g.y) * s;
  gl_Position = clipOf(rel); vZ = gl_Position.w - (kind == 2 ? 0. : s * .25); vUv = g; vP = vec4(u, float(kind), a3.w, s); float f = kind == 2 ? (1. - u) * (1. - u) : pow(1. - u, a2.w); vCol = vec4(a3.rgb * f * k, f);
  // A ring has a thin haze inside. Once the ring is wider than the view that haze would lie over the whole picture, so it goes.
  if (kind == 3) vCol.a = min(1., dist * dist / (s * s * 5.));
  vLit = kind == 2 ? (sunAt(p) * .55 + ambientUp() + ambientSide()) * .3183 : vec3(0); vAir = airTo(clipOf(p - uCamPos), dist);
}`;
const GLOW_F = /* glsl */`
in vec2 vUv; in float vZ; flat in vec4 vCol, vP, vAir; flat in vec3 vLit; out vec4 o;
void main(){
  float r = length(vUv), a = atan(vUv.y, vUv.x); int kind = int(vP.y); float sf = soft(vZ, max(vP.w * .35, .5)); if (r >= 1. || sf <= 0.) discard; vec3 c = vec3(0); float A = 0., e = 1. - r;
  if (kind == 0) c = vCol.rgb * (exp(-r * r * 9.) + .06 * e * e / (r * r * 6. + .12)) * smoothstep(1., .7, r);
  else if (kind == 1){ float ray = pow(abs(sin(a * 3. + vP.z * 6.3)) * abs(sin(a * 7. + vP.z * 17.)), 3.) ; c = vCol.rgb * (smoothstep(.34, .10, r) + .10 / (r * r * 14. + .10) * e * e + ray * e * e * e * .22); }
  else if (kind == 2){ float w = .0035 + .02 * vP.x, q = r / .97, n = texture(uNoise2D, vUv * .35 + vP.z).g; float sh = q < 1. ? 1. / sqrt(max(1. - q * q, w)) - .92 : 0.; float edge = exp(-pow((q - 1.) / .010, 2.)) * 5.; A = saturate((sh * .055 + edge * .05) * (.45 + n * 1.1) * vCol.a * vCol.r); c = vLit * A; }
  else if (kind == 3 || kind == 6){ float w = mix(.05, .16, vP.x) * (kind == 3 ? 1. : .55), d = (r - .9 + w * .5) / w, n = .7 + .6 * texture(uNoise2D, vec2(a * .32, vP.x * .4 + vP.z)).r; c = vCol.rgb * (exp(-d * d * 5.) * n + (kind == 3 ? .16 * vCol.a : 0.) * smoothstep(0., .9, r) * step(r, .92) * n + exp(-d * d * 40.) * 1.2); c *= smoothstep(1., .95, r); }
  else if (kind == 4){ float x = vUv.x * .5 + .5, y = abs(vUv.y), n = texture(uNoise2D, vec2(vUv.x * .22 + vP.z, vUv.y * .3 + vP.z * 7.)).r; float w = mix(.18, .62, smoothstep(0., .45, x)) * (1. - x * x) * (.7 + n * .8); float b = smoothstep(w, w * .15, y) * smoothstep(1., .5, x + (n - .5) * .5) * smoothstep(-.05, .10, x); c = vCol.rgb * (b * b + exp(-dot(vUv + vec2(.8, 0.), vUv + vec2(.8, 0.)) * 9.) * .8); }
  else { float d = r * r; c = vCol.rgb * (smoothstep(.085, .02, r) * 3. + exp(-d * 90.) * .5 + .0003 * e * e / (d * r + .0004)) * smoothstep(1., .5, r); }
  o = vec4((c * sf) * vAir.a + vAir.rgb * A * sf, A * sf);
}`;

export class Glows {
  constructor(shared, scene, n = 1024) { this.geo = strip(1); this.ring = new Ring(this.geo, n, 5); this.mesh = mesh(this.geo, material(shared, GLOW_V, GLOW_F), 30); scene.add(this.mesh); }
  add(now, kind, life, px, py, pz, vx, vy, vz, r0, r1, fade, r, g, b, p = Math.random(), ax = 0, ay = 0, az = 0) { const R = this.ring, k = R.add(now + life), a = R.a; a[k] = px; a[k + 1] = py; a[k + 2] = pz; a[k + 3] = now; a[k + 4] = vx; a[k + 5] = vy; a[k + 6] = vz; a[k + 7] = life; a[k + 8] = r0; a[k + 9] = r1; a[k + 10] = kind; a[k + 11] = fade; a[k + 12] = r; a[k + 13] = g; a[k + 14] = b; a[k + 15] = p; a[k + 16] = ax; a[k + 17] = ay; a[k + 18] = az; return k / R.w; }
  flush(now) { this.mesh.visible = this.ring.flush(now); }
  clear() { this.ring.clear(); }
}

// Glows that are stated anew every frame: furnaces, reactors, charging weapons. They hold still while the game is paused.
export class Steady {
  constructor(shared, scene, n = 64) { this.g = new Glows(shared, scene, n); this.mesh = this.g.mesh; this.n = 0; this.stale = false; this.max = n; }
  put(now, kind, x, y, z, r, R, G, B) { if (this.stale) { this.n = 0; this.stale = false; } if (this.n >= this.max) return; this.g.ring.i = this.n++; this.g.add(now, kind, 1e6, x, y, z, 0, 0, 0, r, r, 0, R, G, B, .5); }
  update() { if (this.stale) this.n = 0; this.stale = true; }
  flush(now) { this.g.flush(now); this.g.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; }
  clear() { this.n = 0; this.g.clear(); }
}
