import * as THREE from 'three';
import { ATMO, AERIAL, CLOUD_SHADOW, TILE_NOISE } from './glsl.js';
import { Pass, U, rt, tier } from './gpu.js';

const RAIN_LO = .24, RAIN_HI = .62;        // how thick a cloud has to be before it rains, and before it pours
const DENSITY = /* glsl */`
uniform sampler3D uShape, uDetail; uniform sampler2D uWeather;
uniform vec4 uCloudA;                     // base, top (m), coverage, extinction (1/m)
uniform vec4 uCloudB;                     // weather, shape, detail tile (m), towering 0..1
uniform vec4 uCell;                       // the rain cloud of a passing spell: centre, radius (m), how far it has grown
uniform vec2 uWind; uniform vec4 uFog;   // fog bank: a point on its edge, the way it thins, strength
float gFoot = 0.;                         // size of a pixel out there, in metres: far clouds use blurred noise, or they break into stripes
float altitude(vec3 p){ vec2 d = p.xz - uCamPos.xz; return p.y + dot(d, d) * EARTH_K; }
vec3 weatherAt(vec2 xz){
  vec2 q = (xz + uWind * .6) / uCloudB.x; float lod = log2(max(1., gFoot * float(textureSize(uWeather, 0).x) / uCloudB.x)); vec4 w = textureLod(uWeather, q, lod), v = textureLod(uWeather, q * .37 + .31, max(0., lod - 1.4));   // inside a loop the GPU cannot work the level out by itself
  float f = ((w.r * .62 + v.b * .38) - .5) * 1.9 + .5;
  float cov = uCloudA.z; if (uFog.w > 0.){ float s = dot(xz - uFog.xy, vec2(cos(uFog.z), sin(uFog.z))); cov = mix(cov, 1.1 - smoothstep(-3200., 5200., s + (v.g - .5) * 5200.) * 1.25, uFog.w); }
  float c = saturate(remap(f, 1. - cov, 1. - cov + .50, 0., 1.)); if (uCell.w > 0.) c = max(c, uCell.w * smoothstep(1., .45, length(xz - uCell.xy) / uCell.z + (v.g - .5) * .7));
  return vec3(c, mix(.30, 1., saturate(c * .55 + uCloudB.w * .5 + (v.g + w.g - 1.) * .9 - .12)), v.r * .75 + w.b * .5);
}
float cloudBase(vec3 p, float alt, vec3 w, out float h){
  h = (alt - uCloudA.x - (uCloudA.y - uCloudA.x) * .09 * w.z) / ((uCloudA.y - uCloudA.x) * w.y); if (h <= 0. || h >= 1. || w.x <= .001) return 0.;
  vec3 q = (p + vec3(uWind.x, 0., uWind.y) + vec3(h * h * 260., 0., 0.)) / uCloudB.y; q.y = alt / uCloudB.y;
  vec4 n = textureLod(uShape, q, log2(max(1., gFoot * 128. / uCloudB.y)));
  float f = n.g * .625 + n.b * .25 + n.a * .125, b = saturate(remap(n.r, -(1. - f), 1., 0., 1.));
  float g = smoothstep(0., .07, h) * mix(1. - smoothstep(.30, 1., h), 1. - pow(h, 3.), w.x * .8);
  return saturate(remap(b * g, 1. - w.x * .92, 1., 0., 1.)) * mix(.55, 1., w.x);
}
float cloudDensity(vec3 p, float alt, vec3 w, float b, float h, float fade){
  vec3 q = (p + vec3(uWind.x * 1.4, uTime * -2.5, uWind.y * 1.4)) / uCloudB.z;
  vec3 n = textureLod(uDetail, q, log2(max(1., gFoot * 32. / uCloudB.z))).rgb; float f = n.r * .625 + n.g * .25 + n.b * .125;
  float m = mix(f, 1. - f, saturate(h * 8.)) * .38 * fade;
  float d = saturate(remap(b, m, 1., 0., 1.)); return min(1., d * 3.2) * mix(.55, 1.2, h);
}
`;

const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
export class Clouds {
  constructor(renderer) {
    this.r = renderer;
    const v3 = (n) => new THREE.WebGL3DRenderTarget(n, n, n, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    this.shape = v3(128); this.detail = v3(32);
    for (const t of [this.shape, this.detail]) { t.texture.wrapS = t.texture.wrapT = t.texture.wrapR = THREE.RepeatWrapping; }
    this.weather = rt(512, 512, { type: THREE.UnsignedByteType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
    this.noise = rt(512, 512, { type: THREE.UnsignedByteType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8 });
    const n = tier.lite ? 256 : 512; this.shadow = rt(n, n, { type: THREE.UnsignedByteType });
    U.uCloudShadow.value = this.shadow.texture; U.uNoise2D.value = this.noise.texture;
    this.u = {
      uShape: { value: this.shape.texture }, uDetail: { value: this.detail.texture }, uWeather: { value: this.weather.texture },
      uCloudA: { value: new THREE.Vector4(1400, 3800, .5, .035) }, uCloudB: { value: new THREE.Vector4(42000, 7200, 900, .5) }, uWind: { value: new THREE.Vector2() },
      uFog: { value: new THREE.Vector4() }, uCirrus: { value: .5 }, uFlash: { value: new THREE.Vector4() }, uCell: { value: new THREE.Vector4(0, 0, 1, 0) }, uRain: { value: new THREE.Vector3() },
    };
    this.pShadow = new Pass(CLOUD_SHADOW + DENSITY + /* glsl */`out vec4 o; void main(){
      vec2 g = uCloudShadowP.xy + (vUv - .5) * uCloudShadowP.z; vec3 s = vec3(uSunDir.x, max(uSunDir.y, .06), uSunDir.z); float od = 0.;
      float t0 = uCloudA.x / s.y, t1 = uCloudA.y / s.y, dt = (t1 - t0) / 10.;
      for (int i = 0; i < 10; i++){ vec3 p = vec3(g.x, 0., g.y) + s * (t0 + (float(i) + .5) * dt); float h; vec3 w = weatherAt(p.xz); od += cloudBase(p, p.y, w, h) * (uCloudA.y - uCloudA.x) / 10.; }
      o = vec4(exp(-od * uCloudA.w * .55) , 0, 0, 1); }`, this.u);
    this.u.uLean = { value: this.lean = new THREE.Vector2() }; this.resolution = [0, 0]; this.frame = 0;
    this.make(48);
  }
  // How thick the cloud over a place is, 0..1, worked out again on the CPU: the same sums as weatherAt in the shader.
  cover(x, z) {
    const u = this.u, M = this.map; if (!M) return 0; const w = u.uWind.value, T = u.uCloudB.value.x, X = (x + w.x * .6) / T, Z = (z + w.y * .6) / T;
    const at = (p, q, c) => { p = (p - Math.floor(p)) * 512 - .5; q = (q - Math.floor(q)) * 512 - .5; const i = Math.floor(p), j = Math.floor(q), f = p - i, g = q - j, v = (m, n) => M[((n & 511) * 512 + (m & 511)) * 4 + c]; return ((v(i, j) * (1 - f) + v(i + 1, j) * f) * (1 - g) + (v(i, j + 1) * (1 - f) + v(i + 1, j + 1) * f) * g) / 255; };
    const b = u.uCell.value, r = b.w > 0 ? Math.hypot(x - b.x, z - b.y) / b.z : 9, own = r < 1.4 ? b.w * THREE.MathUtils.smoothstep(1 - (r + (at(X * .37 + .31, Z * .37 + .31, 1) - .5) * .7), 0, .55) : 0;
    return Math.max(own, Math.min(1, Math.max(0, (((at(X, Z, 0) * .62 + at(X * .37 + .31, Z * .37 + .31, 2) * .38) - .5) * 1.9 + .5 - 1 + u.uCloudA.value.z) * 2)));
  }
  // How hard it rains around the player: under the thick clouds, leaning with the wind, less and less inside them.
  rainAt(x, y, z) { const a = this.u.uCloudA.value, k = this.u.uRain.value.x, h = Math.max(0, a.x - y); return k > 0 && y < a.y ? k * THREE.MathUtils.smoothstep(this.cover(x + this.lean.x * h, z + this.lean.y * h), RAIN_LO, RAIN_HI) * (1 - THREE.MathUtils.smoothstep(y, a.x + 300, a.x + 1600)) : 0; }
  // How much of the sun gets through to an aircraft: it goes in and out of the shadow of the clouds like the ground below it.
  sunAt(p) { const a = this.u.uCloudA.value, s = U.uSunDir.value, k = U.uCloudShadowP.value.w; if (p.y > a.y || a.y - a.x < 400 || k <= 0) return 1; const t = Math.max(0, a.x - p.y) / Math.max(s.y, .06), c = this.cover(p.x + s.x * t, p.z + s.z * t); return 1 - k * .85 * THREE.MathUtils.smoothstep(c, .06, .5) * Math.min(1, (a.y - p.y) / (a.y - a.x)); }
  bake() { for (const _ of this.slices()); }
  // The same in small steps, so that a loading screen can move in between. The first step gives the passes it is going to use.
  *slices() {
    const s = new Pass(TILE_NOISE + /* glsl */`uniform float uZ; out vec4 o; void main(){ vec3 p = vec3(vUv, uZ); float a = pfbm(p, 4., 5) * .5 + .5, w = wfbm(p, 4.);
      o = vec4(saturate(remap(mix(1., a * 1.35 - .12, .62), 0., 1., w * .86, 1.)), wfbm(p, 4.), wfbm(p + .37, 8.), wfbm(p + .71, 14.)); }`, { uZ: { value: 0 } });
    const d = new Pass(TILE_NOISE + `uniform float uZ; out vec4 o; void main(){ vec3 p = vec3(vUv, uZ); o = vec4(wfbm(p, 2.), wfbm(p + .3, 4.), wfbm(p + .6, 6.), 1.); }`, { uZ: { value: 0 } });
    const w = new Pass(TILE_NOISE + /* glsl */`out vec4 o; void main(){ vec3 p = vec3(vUv, .5);
      float a = pfbm(p, 5., 5) * .5 + .5, w = wfbm(p, 5.); o = vec4(saturate(remap(a * 1.25 - .1, w * -.4 + .35, 1., 0., 1.)), saturate(pfbm(p + .4, 3., 4) * .8 + .5), saturate(pfbm(p + .8, 3., 3) * .9 + .5), 1.); }`), n = new Pass(TILE_NOISE + /* glsl */`out vec4 o; void main(){ vec3 p = vec3(vUv, .5);
      o = vec4(pfbm(p, 4., 7) * .72 + .5, pfbm(p + .2, 16., 5) * .72 + .5, wfbm(p, 12.), 1. - abs(pfbm(p + .6, 6., 6)) * 1.9); }`); yield [s, d, w, n];
    w.render(this.r, this.weather); const m = new Uint8Array(512 * 512 * 4); this.r.readRenderTargetPixelsAsync(this.weather, 0, 0, 512, 512, m).then(() => { this.map = m; }); yield; n.render(this.r, this.noise); yield;
    for (const [p, t] of [[s, this.shape], [d, this.detail]]) for (let i = 0; i < t.depth; i++) { p.u.uZ.value = (i + .5) / t.depth; t.texture.generateMipmaps = i === t.depth - 1; p.render(this.r, t, i); yield; }
  }
  march(steps) {
    const p = new Pass(ATMO + AERIAL + CLOUD_SHADOW + DENSITY + /* glsl */`
uniform sampler2D uDepth, uNoise2D; uniform vec3 uRay[4]; uniform vec2 uNF, uFull, uJit; uniform float uFrame, uCirrus, uPix; uniform vec4 uFlash, uCityGlow, uLightP[8], uLightC[8]; uniform vec3 uRain; uniform vec2 uLean;   // how hard it rains, how dark the bases are, how much rain hangs far away while it is dry here; how far a shaft leans for each metre it falls
layout(location = 0) out vec4 oC; layout(location = 1) out vec4 oD;
float viewDist(vec2 uv, float k){ float z = texture(uDepth, uv).r; return z >= 1. ? 1e9 : (uNF.x * uNF.y / (uNF.y - z * (uNF.y - uNF.x))) * k; }
// roots of  y0 + dy t + K |dxz|^2 t^2 = H
bool shell(float y0, vec3 d, float H, out float a, out float b){
  float A = max(EARTH_K * dot(d.xz, d.xz), 1e-13), B = d.y, C = y0 - H, D = B * B - 4. * A * C; if (D < 0.) return false;
  float q = -.5 * (B + (B < 0. ? -1. : 1.) * sqrt(D)); float r0 = q / A, r1 = abs(q) < 1e-12 ? -r0 : C / q; a = min(r0, r1); b = max(r0, r1); return true;
}
#ifdef LITE
#define SUN 4
#define GROW 3.1
#else
#define SUN 6
#define GROW 1.95
#endif
float sunOD(vec3 p, float jit){
  float od = 0., t = 0., ds = clamp((uCloudA.y - uCloudA.x) * .022, 9., 55.);
  for (int i = 0; i < SUN; i++){ float s = ds * (i == 0 ? .4 + jit : 1.); t += s; vec3 q = p + uSunDir * t; float al = altitude(q), h; vec3 w = weatherAt(q.xz); float b = cloudBase(q, al, w, h);
    if (b > 0. && i < 3) b = cloudDensity(q, al, w, b, h, .8); od += b * s; ds *= GROW; }
  return od * uCloudA.w;
}
// Curtains of rain between the clouds and the ground. They stand where the cloud above is thick, so a shower is seen from
// afar as what it is; close to the eye they are thin, there the drops themselves do the work and a fight has to stay readable. Light comes in from the sides, and with the sun behind you there is a rainbow in them.
void shafts(vec3 d, float t0, float t1, float cs, float jit, vec3 ambT, vec3 ambS, inout vec3 L, inout float T, inout float mean, inout float wsum){
  float g = pow((t1 + 500.) / (t0 + 500.), 1. / float(SHAFTS)), t = (t0 + 500.) * pow(g, jit), an = degrees(acos(clamp(-cs, -1., 1.)));
  vec3 q = (vec3(an) - vec3(42.3, 41.5, 40.7)) / .62, q2 = (vec3(an) - vec3(50.4, 51.4, 52.6)) / .9, bow = exp(-q * q) + exp(-q2 * q2) * .28 + .10 * smoothstep(41.5, 38., an); float fw = hg(cs, .80) * .55 + hg(cs, .1) * .25;
  for (int i = 0; i < SHAFTS && T > .02; i++, t *= g){
    float at = t - 500., ds = min(t * (g - 1.), t1 - t0); vec3 p = uCamPos + d * at; float al = altitude(p); if (al < -30. || al > uCloudA.x + 260.) continue; gFoot = at * uPix; float fall = max(0., uCloudA.x - al); vec2 xz = p.xz + uLean * fall; vec3 w = weatherAt(xz); float r = smoothstep(RAIN_LO, RAIN_HI, w.x); if (r <= 0.) continue;
    float lod = log2(max(1., gFoot * 512. / 5200.)), n = textureLod(uNoise2D, (xz + uWind * .6) / 5200., lod).r, m = textureLod(uNoise2D, (xz + uWind * .6) / 1500., lod + 1.8).g; r *= .12 + 2.1 * smoothstep(.42, .72, n * .6 + m * .4); r *= mix(1., .62, saturate(fall / uCloudA.x)) * smoothstep(uCloudA.x + 260., uCloudA.x - 120., al);
    float sun = mix(.18, 1., textureLod(uCloudShadow, clamp((p.xz - uSunDir.xz / max(uSunDir.y, .06) * p.y - uCloudShadowP.xy) / uCloudShadowP.z + .5, .01, .99), 0.).r) * smoothstep(-.01, .03, uSunDir.y); vec3 S = (ambS * .50 + ambT * .26) * mix(1., .42, uRain.y) + sunAtAlt(al) * sun * (fw + bow * .055);
    if (uFlash.w > 0.){ vec3 f = p - uFlash.xyz; S += vec3(.72, .8, 1.) * uFlash.w * .13 * exp(-dot(f, f) / 5.0e6); } if (uCityGlow.w > 0.){ vec2 c = (p.xz - uCityGlow.xy) / uCityGlow.z; S += vec3(1., .58, .30) * uCityGlow.w * .5 * exp(-dot(c, c)) * exp(-al / 900.); }
    float s = exp(-r * (uRain.x + uRain.z * smoothstep(5000., 12000., at)) * mix(.5e-4, 4.4e-4, smoothstep(1500., 13000., at)) * ds), k = T * (1. - s); L += S * k; mean += at * k; wsum += k; T *= s;
  }
}
void main(){
  vec2 ju = vUv + uJit; vec3 ray = mix(mix(uRay[0], uRay[1], ju.x), mix(uRay[2], uRay[3], ju.x), ju.y); vec3 fw =   // a new spot inside the pixel every frame: thin far clouds get smooth edges instead of steps
    (uRay[0] + uRay[3]) * .5; float k = length(ray) / length(fw) ; vec3 d = normalize(ray);
  vec2 e = .5 / uFull; float sd = max(max(viewDist(vUv + e, k), viewDist(vUv - e, k)), max(viewDist(vUv + vec2(e.x, -e.y), k), viewDist(vUv + vec2(-e.x, e.y), k)));
  if (sd < 2.){                                  // behind the cockpit, with a rim to spare for the smoothing
    vec2 g = vec2(dFdx(vUv.x), dFdy(vUv.y)) * 3.; float open = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) open = max(open, texture(uDepth, vUv + vec2(x, y) * g).r); if (open <= 0.){ oC = vec4(0., 0., 0., 1.); oD = vec4(60000., 0., 0., 1.); return; } }
  if (sd < 700.) sd = 1e9;                       // near aircraft are resolved at full resolution later
  float jit = fract(ign(gl_FragCoord.xy) + uFrame * .61803399);
  vec3 L = vec3(0); float T = 1., mean = 0., wsum = 0.;
  float a0, a1, b0, b1, y0 = uCamPos.y, start = 0., end = 0.;
  if (shell(y0, d, uCloudA.y, a0, a1) && a1 > 0.){
    start = max(0., a0); end = a1;
    if (shell(y0, d, uCloudA.x, b0, b1)){ if (start >= b0 && start < b1) start = b1; else if (b0 > start) end = min(end, b0); }
  }
  end = min(min(end, sd), 80000. * max(1., y0 / 6500.));
  float cs = dot(d, uSunDir);
  float ph[3]; for (int i = 0; i < 3; i++){ float g = pow(.62, float(i)); ph[i] = mix(hg(cs, -.18 * g), hg(cs, .82 * g), .62) + .12 * hg(cs, .97 * g) * g; }
  vec3 ambT = ambientUp() / PI, ambS = ambientSide() / PI;
  float r0 = 0., r1 = 0.; bool under = y0 < uCloudA.x; if (uRain.x + uRain.z > .004 && shell(y0, d, uCloudA.x + 200., b0, b1) && b1 > 0.){ r0 = max(0., b0); r1 = min(min(b1, sd), 42000.); } if (r1 > r0 + 60. && under) shafts(d, r0, r1, cs, jit, ambT, ambS, L, T, mean, wsum);
  if (end > start){
    // Steps grow in proportion to distance, so one jitter value shifts every sample by the
    // same fraction of a step and the frames average to a smooth integral, without bands.
    float t0 = clamp((uCloudA.y - uCloudA.x) * .55, 90., 1500.), g = max(pow((end + t0) / (start + t0), 1. / float(STEPS)) - 1., .012), t = start + (start + t0) * g * jit, ds, fine = 0., open = 1.;
    for (int i = 0; i < STEPS + 10 && T > .012; i++, t += ds){
      ds = (t + t0) * g; if (fine > 0.){ ds *= .18; fine -= 1.; } if (t >= end) break; gFoot = t * uPix; vec3 p = uCamPos + d * t; float al = altitude(p), h; vec3 w = weatherAt(p.xz); float b = w.x > .001 ? cloudBase(p, al, w, h) : 0.; if (b <= 0.){ open = 1.; continue; }
      if (open > .5){ open = 0.; if (fine <= 0. && ds > 70.){   // entering a cloud on a long step: find its edge, then walk in slowly, or sun and shade are down to chance
        float lo = max(start, t - ds), hi = t; for (int j = 0; j < 4; j++){ float m = (lo + hi) * .5, a2, h2; vec3 q = uCamPos + d * m; a2 = altitude(q); vec3 w2 = weatherAt(q.xz); if (cloudBase(q, a2, w2, h2) > 0.) hi = m; else lo = m; } fine = 7.; ds *= .18; t = hi + ds * (jit - 1.); continue; } }
      float dn = cloudDensity(p, al, w, b, h, 1. - smoothstep(9000., 32000., t) * .55);
      if (dn > .002){
        float od = sunOD(p, jit), sig = dn * uCloudA.w; vec3 sun = sunAtAlt(al), S = vec3(0); float A = 1., B = 1.;
        for (int j = 0; j < 3; j++){ S += sun * A * ph[j] * exp(-od * B); A *= .62; B *= .30; } S += sun * .012 * exp(-od * .022);
        S *= 1. - .55 * exp(-dn * 9. - od * .6) * (1. - .7 * saturate(cs));
        float up = cloudBase(p + vec3(0., 260., 0.), al + 260., w, B) * 1.0; S += mix(ambS * .42, ambT * 1.1, saturate(h * .9 + .1)) * (.30 + .70 * h) * mix(1.15, .38, saturate(up * 1.6)) * mix(1.1, .6, saturate(dn));
        S *= mix(1., .22 + .78 * smoothstep(.0, .50, h), uRain.y * smoothstep(.15, .75, w.x));          // a storm hangs heavy: the light of the sky does not reach its base
        if (uFlash.w > 0.){ vec3 q = p - uFlash.xyz; float r2 = dot(q, q) / 1.7e6, lump = textureLod(uShape, (p + vec3(uWind.x, 0., uWind.y)) / 3100., 1.).g; S += vec3(.62, .74, 1.) * uFlash.w * (.10 + 1.9 * lump * lump * lump) * (exp(-r2 * .55) * .22 + 1. / ((1. + r2 * 2.) * (1. + r2 * 2.))); }   // from within: billows in front stay dark against it
        if (uCityGlow.w > 0.){ vec2 q = (p.xz - uCityGlow.xy) / uCityGlow.z; S += vec3(1., .58, .30) * uCityGlow.w * exp(-dot(q, q)) * (1. - h * .7) * exp(-al / 2600.); }
        for (int j = 0; j < 8; j++) if (uLightC[j].w > 0.){ vec3 q = uLightP[j].xyz - p; S += uLightC[j].rgb * .16 / (dot(q, q) + uLightC[j].w + 2500.); }
        float s = exp(-sig * ds), wgt = T * (1. - s); L += S * wgt; mean += t * wgt; wsum += wgt; T *= s;
      }
    }
  }
  if (r1 > r0 + 60. && !under && T > .02) shafts(d, r0, r1, cs, jit, ambT, ambS, L, T, mean, wsum);
  if (T <= .02) { L /= max(1e-3, 1. - T); T = 0.; }
  float md = wsum > 0. ? mean / wsum : min(sd, 60000.);
  if (wsum > 0.){ vec4 ap = aerial(vUv, md * .001); L = L * ap.a + ap.rgb * (1. - T); }
  // High ice cloud: one sheet, far above the fight.
  if (uCirrus > 0. && T > .01 && sd > 5e7){ float c0, c1; if (shell(y0, d, 9800., c0, c1)){ float tc = y0 < 9800. ? c1 : c0; if (tc > 0. && tc < 260000.){
    vec2 q = (uCamPos + d * tc).xz + uWind * 2.; q *= .001; vec2 wv = texture(uNoise2D, q / 71.).rg - .5; float patchy = texture(uNoise2D, q / 190. + .2).r; q += wv * 7.; float n1 = texture(uNoise2D, vec2(q.x / 52., q.y / 19.)).r, n2 = texture(uNoise2D, vec2(q.x / 21., q.y / 6.5) + n1 * .2).r, n3 = texture(uNoise2D, vec2(q.x / 7., q.y / 2.3) + n2 * .3).g;
    float ci = smoothstep(.46, .92, n1 * .42 + n2 * .34 + n3 * .24 + (patchy - .5) * .75) * uCirrus * exp(-tc / 120000.) * smoothstep(0., .035, abs(d.y) + .004);
    vec3 cl = sunAtAlt(9800.) * (hg(cs, .72) * .9 + hg(cs, 0.) * .5) + ambT * .5; vec4 ap = aerial(vUv, tc * .001);
    ci = saturate(ci); L += T * ci * (cl * ap.a + ap.rgb); T *= 1. - ci * .75; if (wsum <= 0.) md = tc; } } }
  oC = vec4(min(L, vec3(900.)), T); oD = vec4(md, wsum, 0., 1.);
}`.replaceAll('STEPS', String(steps)).replaceAll('SHAFTS', String(Math.max(5, Math.round(steps / 6)))).replaceAll('RAIN_LO', RAIN_LO.toFixed(2)).replaceAll('RAIN_HI', RAIN_HI.toFixed(2)), { ...this.u, uDepth: { value: null }, uRay: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, uNF: { value: new THREE.Vector2() }, uFull: { value: new THREE.Vector2() }, uJit: { value: new THREE.Vector2() }, uFrame: { value: 0 }, uPix: { value: .004 } }); p.steps = steps; p.lite = tier.lite; return p;
  }
  make(steps) {
    const n = this.next, p = n && n.steps === steps && n.lite === tier.lite ? n : this.march(steps); this.next = null; this.steps = steps; this.pMarch?.material.dispose(); this.pMarch = p;
    this.pTemporal ||= new Pass(/* glsl */`
uniform sampler2D uCur, uCurD, uHist; uniform vec3 uRay[4]; uniform mat4 uPrevVP; uniform vec2 uRes; uniform float uBlend; out vec4 o;
void main(){
  vec4 c = texture(uCur, vUv), mn = c, mx = c, m1 = c, m2 = c * c; float d = texture(uCurD, vUv).r;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ if (x == 0 && y == 0) continue; vec4 s = texture(uCur, vUv + vec2(x, y) / uRes); m1 += s; m2 += s * s; mn = min(mn, s); mx = max(mx, s); }
  m1 /= 9.; vec4 sg = sqrt(max(vec4(0), m2 / 9. - m1 * m1));
  vec3 ray = normalize(mix(mix(uRay[0], uRay[1], vUv.x), mix(uRay[2], uRay[3], vUv.x), vUv.y)); vec4 q = uPrevVP * vec4(uCamPos + ray * d, 1.); vec2 uv = q.xy / q.w * .5 + .5;
  if (q.w <= 0. || any(lessThan(uv, vec2(0))) || any(greaterThan(uv, vec2(1)))){ o = m1; return; }
  vec4 h = texture(uHist, uv); h = clamp(h, min(mn, m1 - 1.6 * sg), max(mx, m1 + 1.6 * sg)); o = mix(c, h, uBlend);
}`, { uCur: { value: null }, uCurD: { value: null }, uHist: { value: null }, uRay: this.pMarch.u.uRay, uPrevVP: { value: new THREE.Matrix4() }, uRes: { value: new THREE.Vector2() }, uBlend: { value: .9 } });
    this.pTemporal.u.uRay = this.pTemporal.material.uniforms.uRay = this.pMarch.u.uRay;
  }
  resize(w, h) {
    if (this.resolution[0] === w && this.resolution[1] === h) return; this.resolution = [w, h];
    this.cur?.dispose(); this.hist?.forEach(t => t.dispose());
    this.cur = rt(w, h, { count: 2 }); this.cur.textures[1].type = THREE.FloatType; this.cur.textures[1].minFilter = this.cur.textures[1].magFilter = THREE.NearestFilter;
    this.hist = [rt(w, h), rt(w, h)]; this.reset = true;
  }
  shadowPass() {
    const p = U.uCloudShadowP.value, c = U.uCamPos.value, s = U.uSunDir.value, k = c.y / Math.max(s.y, .06), g = p.z / this.shadow.width * 8;
    p.x = Math.round((c.x - s.x * k) / g) * g; p.y = Math.round((c.z - s.z * k) / g) * g; this.pShadow.render(this.r, this.shadow);
  }
  render(camera, depthTex, fullW, fullH, prevVP) {
    const m = this.pMarch.u, c = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    for (let i = 0; i < 4; i++) { m.uRay.value[i].set(c[i][0], c[i][1], .5).unproject(camera).sub(camera.position); }
    m.uDepth.value = depthTex; m.uNF.value.set(camera.near, camera.far); m.uFull.value.set(fullW, fullH); m.uFrame.value = this.frame % 64; m.uPix.value = 1.7 * Math.tan(camera.fov * Math.PI / 360) / this.resolution[1]; m.uJit.value.set((halton(this.frame % 16 + 1, 2) - .5) / this.resolution[0], (halton(this.frame % 16 + 1, 3) - .5) / this.resolution[1]);
    this.pMarch.render(this.r, this.cur);
    const t = this.pTemporal.u, a = this.hist[this.frame & 1], b = this.hist[(this.frame + 1) & 1];
    t.uCur.value = this.cur.textures[0]; t.uCurD.value = this.cur.textures[1]; t.uHist.value = a.texture; t.uPrevVP.value.copy(prevVP); t.uRes.value.set(...this.resolution); t.uBlend.value = this.reset ? 0 : .9;
    this.pTemporal.render(this.r, b); this.color = b.texture; this.depth = this.cur.textures[1]; this.frame++; this.reset = false;
  }
}
