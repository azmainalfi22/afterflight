import * as THREE from 'three';
import { COMMON, ATMO, HEIGHT, CITY, LIGHTS, CLOUD_SHADOW } from './glsl.js';
import { Pass, U, rt, tier, defines } from './gpu.js';

// Tessendorf ocean: a measured wind-sea spectrum evolved in frequency space and
// brought back with an inverse FFT on the GPU, at three sizes so nothing tiles.
const LENGTHS = [1130, 213, 41];
const NC = 3;

function spectrum(N, L, kMin, kMax, wind, dir, seed) {
  let s = seed; const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.2831853 * rnd());
  const g = 9.81, dk = 2 * Math.PI / L, h = new Float32Array(N * N * 2), fetch = 180000;
  const wp = 22 * Math.pow(g * g / (wind * fetch), 1 / 3), al = .076 * Math.pow(wind * wind / (fetch * g), .22);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const kx = (x < N / 2 ? x : x - N) * dk, ky = (y < N / 2 ? y : y - N) * dk, k = Math.hypot(kx, ky), i = (y * N + x) * 2;
    const a = gauss(), b = gauss(); if (k < kMin || k >= kMax || k < 1e-5) continue;
    const w = Math.sqrt(g * k), sg = w <= wp ? .07 : .09, r = Math.exp(-((w - wp) ** 2) / (2 * sg * sg * wp * wp));
    const S = al * g * g / w ** 5 * Math.exp(-1.25 * (wp / w) ** 4) * 3.3 ** r;
    const c = (kx * dir[0] + ky * dir[1]) / k, D = 2 / Math.PI * (c > 0 ? c * c : .06 * c * c) * .92 + .08 / (2 * Math.PI);
    const amp = Math.sqrt(2 * S * D * (g / (2 * w)) / k) * dk * Math.exp(-((k * .012) ** 2)); h[i] = a * amp * .7071; h[i + 1] = b * amp * .7071;
  }
  return h;
}

export class Ocean {
  constructor(renderer, N = 256, seg = 300) {
    this.r = renderer; this.N = N; const F = { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    this.a = rt(N * NC, N, { ...F, count: 2 }); this.b = rt(N * NC, N, { ...F, count: 2 });
    for (const t of [this.a, this.b]) for (const x of t.textures) { x.type = THREE.FloatType; x.minFilter = x.magFilter = THREE.NearestFilter; }
    this.maps = LENGTHS.map(() => { const t = rt(N, N, { count: 2, generateMipmaps: true }); for (const x of t.textures) { x.wrapS = x.wrapT = THREE.RepeatWrapping; x.minFilter = THREE.LinearMipmapLinearFilter; x.generateMipmaps = true; x.anisotropy = tier.lite ? 2 : 8; } return t; });
    this.pTime = new Pass(/* glsl */`uniform sampler2D uH0; uniform float uN, uL[3]; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
      vec2 cm(vec2 a, vec2 b){ return vec2(a.x*b.x-a.y*b.y, a.x*b.y+a.y*b.x); }
      void main(){ ivec2 p = ivec2(gl_FragCoord.xy); int n = int(uN), c = p.x / n; vec2 q = vec2(p.x - c*n, p.y); float L = uL[c];
        vec2 k = (q - step(vec2(uN*.5), q) * uN) * 2.*PI/L; float kl = max(length(k), 1e-6); vec4 h0 = texelFetch(uH0, p, 0);
        float w = sqrt(9.81*kl)*uTime; vec2 e = vec2(cos(w), sin(w)), h = cm(h0.xy, e) + cm(h0.zw, vec2(e.x, -e.y)), ih = vec2(-h.y, h.x);
        vec2 dx = ih*k.x/kl, dz = ih*k.y/kl, dy = h, sx = ih*k.x, sz = ih*k.y, xx = -h*k.x*k.x/kl, zz = -h*k.y*k.y/kl, xz = -h*k.x*k.y/kl;
        o0 = vec4(dx + vec2(-dz.y, dz.x), dy + vec2(-xz.y, xz.x)); o1 = vec4(sx + vec2(-sz.y, sz.x), xx + vec2(-zz.y, zz.x)); }`,
      { uH0: { value: null }, uN: { value: N }, uL: { value: LENGTHS } });
    this.pFFT = new Pass(/* glsl */`uniform sampler2D uA, uB; uniform float uN, uS; uniform bool uX; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
      vec4 cm(vec2 w, vec4 b){ return vec4(w.x*b.x-w.y*b.y, w.x*b.y+w.y*b.x, w.x*b.z-w.y*b.w, w.x*b.w+w.y*b.z); }
      void main(){ ivec2 p = ivec2(gl_FragCoord.xy); int n = int(uN), c = p.x / n, i = uX ? p.x - c*n : p.y, s = int(uS);
        int m = i % s, base = (i / (s*2)) * s + m; bool hi = (i / s) % 2 == 1; int e = base, o = base + n/2;      // Stockham: no bit reversal
        ivec2 pe = uX ? ivec2(e + c*n, p.y) : ivec2(p.x, e), po = uX ? ivec2(o + c*n, p.y) : ivec2(p.x, o);
        float a = PI * float(m) / float(s); vec2 w = vec2(cos(a), sin(a)) * (hi ? -1. : 1.);
        o0 = texelFetch(uA, pe, 0) + cm(w, texelFetch(uA, po, 0)); o1 = texelFetch(uB, pe, 0) + cm(w, texelFetch(uB, po, 0)); }`,
      { uA: { value: null }, uB: { value: null }, uN: { value: N }, uS: { value: 1 }, uX: { value: true } });
    this.pOut = new Pass(/* glsl */`uniform sampler2D uA, uB; uniform float uN, uC, uChop; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
      void main(){ ivec2 p = ivec2(gl_FragCoord.xy) + ivec2(int(uC*uN), 0); vec4 a = texelFetch(uA, p, 0), b = texelFetch(uB, p, 0);
        vec3 D = vec3(a.x*uChop, a.z, a.y*uChop); float xz = a.w*uChop, xx = b.z*uChop, zz = b.w*uChop;
        vec2 s = vec2(b.x/(1.+max(-.6,xx)), b.y/(1.+max(-.6,zz))); float J = (1.+xx)*(1.+zz) - xz*xz; o0 = vec4(D, J); o1 = vec4(s, dot(s, s), J); }`,
      { uA: { value: null }, uB: { value: null }, uN: { value: N }, uC: { value: 0 }, uChop: { value: 1.15 } });

    const rings = [], step = 7.35 / seg; for (let r = 3; r < 170000; r *= 1 + step) rings.push(r); rings.push(170000);
    const pos = [0, 0, 0], idx = []; for (const r of rings) for (let i = 0; i < seg; i++) { const a = i / seg * 6.2831853; pos.push(Math.cos(a) * r, r, Math.sin(a) * r); }
    for (let i = 0; i < seg; i++) idx.push(0, 1 + (i + 1) % seg, 1 + i);
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < seg; i++) { const a = 1 + k * seg + i, b = 1 + k * seg + (i + 1) % seg; idx.push(a, b, a + seg, b, b + seg, a + seg); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, defines: defines(), uniforms: { ...U, uD: { value: this.maps.map(m => m.textures[0]) }, uS: { value: this.maps.map(m => m.textures[1]) }, uL: { value: LENGTHS }, uDeep: { value: new THREE.Color(.004, .022, .040) }, uFoam: { value: 1 }, uWakes: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0)) } },
      vertexShader: COMMON + HEIGHT + /* glsl */`uniform sampler2D uD[3]; uniform float uL[3]; out vec3 vW; out vec2 vP; out float vDist;
        void main(){ float grow = max(1., uCamPos.y / 6500.), r = position.y * grow; vec2 xz = floor(uCamPos.xz / 4.) * 4. + position.xz * grow;   // from high up the sea has to reach a farther horizon
          vP = xz; float cell = max(r * ${step.toFixed(5)}, 1.); vec3 D = vec3(0);
          D += textureLod(uD[0], xz / uL[0], max(0., log2(cell / uL[0] * ${N}.))).xyz * smoothstep(9000., 2500., r);
          D += textureLod(uD[1], xz / uL[1], max(0., log2(cell / uL[1] * ${N}.))).xyz * smoothstep(2200., 700., r);
          D += textureLod(uD[2], xz / uL[2], max(0., log2(cell / uL[2] * ${N}.))).xyz * smoothstep(420., 120., r);
          vec3 rg = regionUV(xz); float hb = heightAt(xz); D *= rg.z >= 0. && uReg[int(rg.z)].z > .5 ? mix(.12, 1., smoothstep(-18., -58., hb)) : smoothstep(-.5, -14., hb); vec3 p = vec3(xz.x, 0., xz.y) + D; vec2 e = p.xz - uCamPos.xz; p.y -= dot(e, e) * EARTH_K; vW = p; vDist = r;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: COMMON + ATMO + HEIGHT + CITY + LIGHTS + CLOUD_SHADOW + /* glsl */`uniform sampler2D uS[3], uNoise2D; uniform float uL[3], uFoam; uniform float uRainHere, uWet; uniform vec3 uDeep; uniform vec4 uWakes[6]; in vec3 vW; in vec2 vP; in float vDist; out vec4 o;
        void main(){
          vec3 toC = uCamPos - vW; float dist = length(toC); vec3 V = toC / dist;
          vec4 a = texture(uS[0], vP / uL[0]), b = texture(uS[1], vP / uL[1]), c = texture(uS[2], vP / uL[2]);
          float gust = texture(uNoise2D, vP / 9200. + uTime * .0006).r * .6 + texture(uNoise2D, vP / 2900. - uTime * .001).g * .4; gust = mix(.62, 1.25, smoothstep(.3, .72, gust));
          vec2 sl = a.xy + b.xy * gust + c.xy * gust; float var = max(0., a.z - dot(a.xy, a.xy)) + (max(0., b.z - dot(b.xy, b.xy)) + max(0., c.z - dot(c.xy, c.xy))) * gust * gust + .0009;
          vec3 rg = regionUV(vP); bool town = rg.z >= 0. && uReg[int(rg.z)].z > .5; float h = heightAt(vP), depth = max(town ? 7. : 0., -h), calm = town ? mix(.34, 1., smoothstep(16., 58., depth)) : smoothstep(0., 12., depth); sl *= mix(.35, 1., calm);
          if (uRainHere > 0.){                             // rain: rings close by, further off a sea that has lost its polish
            float k = uRainHere * exp(-dist / 3500.); var += .012 * k; if (dist < 380.) for (int i = 0; i < 2; i++){ vec2 q = vP * (i == 0 ? .8 : 1.3) + float(i) * 7.7, id = floor(q), h = hash22(id), f = fract(q) - .5 - (h - .5) * .4; float t = fract(uTime * (.9 + .3 * h.y) + h.x), r = length(f); sl += f / max(r, .02) * sin((r - t * .45) * 46.) * smoothstep(.09, 0., abs(r - t * .45)) * (1. - t) * uRainHere * .75 * smoothstep(380., 90., dist); } }
          vec3 N = normalize(vec3(-sl.x, 1., -sl.y)); float nv = dot(N, V); if (nv < .03){ N = normalize(N + V * (.03 - nv)); nv = max(dot(N, V), .02); }
          float sg = sqrt(var), F = .02 + .98 * pow(1. - nv, 5. * exp(-2.69 * sg)) / (1. + 22.7 * pow(sg, 1.5));
          vec3 R = reflect(-V, N); R.y = abs(R.y) + sg * .32; R = normalize(R); vec3 sky = skyMirror(R);
          float cs = cloudShadow(vW) * terrainShadow(vP) * cityShadow(vec3(vP.x, 0., vP.y), vec3(0, 1, 0)); vec3 sunC = sunAtAlt(0.) * cs; vec3 amb = ambientUp();
          sky *= mix(.72, 1., cs);
          // sun glitter: GGX over the slopes the pixel cannot resolve
          vec3 H = normalize(V + uSunDir); float nh = max(dot(N, H), 0.), al2 = clamp(var * 1.35 + .0004, .0004, .2), dd = nh * nh * (al2 - 1.) + 1., Dg = al2 / (PI * dd * dd), nl = max(dot(N, uSunDir), 0.);
          float vis = .5 / max(1e-3, mix(2. * nl * nv, nl + nv, sqrt(al2))), Fs = .02 + .98 * pow(1. - max(dot(V, H), 0.), 5.); vec3 spec = sunC * min(Dg * vis * Fs, 90.) * nl;
          // water body: absorbs red first, so the shelf goes turquoise and the drop-off goes navy
          vec3 bed = vec3(.50, .46, .34) * (.55 + .45 * texture(uNoise2D, vP / 160.).g) , att = exp(-depth * vec3(.36, .075, .055) * 1.5);
          if (town) att *= .35; vec3 deep = uDeep + vec3(.0, .012, .012) * smoothstep(60., 8., depth);
          vec3 body = (mix(deep, bed * .9, att) ) * (sunC * max(uSunDir.y, .04) * .9 + amb) / PI * 1.25;
          float crest = saturate(texture(uS[1], vP / uL[1]).w); body += vec3(.0, .055, .05) * sunC * pow(saturate(dot(V, -uSunDir) * .5 + .5), 3.) * saturate(1. - crest) * .35;
          vec3 col = mix(body, sky, F) + spec;
          // foam: where waves fold over, and where the swell runs up a beach
          float foam = 0.; if (dist < 26000.){ float J = min(a.w, 1.) + min(b.w, 1.) + (min(c.w, 1.) - 1.) * .6 - 1., fn = texture(uNoise2D, vP / 37.).b * .6 + texture(uNoise2D, vP / 11.).b * .4;
          foam = smoothstep(.52, .1, J + fn * .28) * uFoam * calm;
          float surf = .5 + .5 * sin(depth * 1.7 - uTime * .85 + texture(uNoise2D, vP / 420.).r * 9.); float shore = town ? 0. : smoothstep(4.2, .1, depth) * smoothstep(.25, .85, surf * .55 + fn * .75) + (town ? 0. : smoothstep(.7, .0, depth) * .8);
          foam = max(foam, shore * step(-190., h));
          for (int i = 0; i < 6; i++){ vec4 w = uWakes[i]; if (w.w <= 0.) continue; vec2 d = vP - w.xy, f = vec2(sin(w.z), cos(w.z)); float al = -dot(d, f), ac = abs(dot(d, vec2(f.y, -f.x)));
            if (al > -90. && al < 1500.){ float ww = 9. + max(al, 0.) * .055, e = smoothstep(ww, ww * .5, ac) * exp(-max(al, 0.) / 420.), v = smoothstep(7., 0., abs(ac - max(al, 0.) * .3 - 8.)) * exp(-max(al, 0.) / 500.) * step(-60., al); foam = max(foam, (e + v * .8) * w.w * smoothstep(.15, .6, fn + e * .35)); } }
          foam *= smoothstep(26000., 6000., dist); } col = mix(col, vec3(.86) * (sunC * max(uSunDir.y, .05) + amb) / PI, saturate(foam) * .92);
          if (uNight > 0. && town){                         // shore lights smeared down the swell
            vec3 rw = regionUV(vP + R.xz * 900.), rn = regionUV(vP + R.xz * 260.); float g = (rw.z >= 0. ? texture(uAuxTex, rw.xy, 3.).r : 0.) * .5 + (rn.z >= 0. ? texture(uAuxTex, rn.xy, 2.).r : 0.); col += vec3(1., .62, .30) * g * F * uNight * cityPower(vP + R.xz * 500.) * .30 * smoothstep(.32, .02, R.y); }
          col += pointLights(vW, normalize(mix(vec3(0, 1, 0), H, .5))) * .06; o = vec4(col, uWet > 0. && uNight > .3 && town && dist < 12000. ? 1.5 : 1.);   // 1.5: the composite pass adds the lights of the skyline
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.material); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  setWind(speed, angle) {
    const N = this.N, dir = [Math.cos(angle), Math.sin(angle)], data = new Float32Array(N * NC * N * 4), cut = [0, 2 * Math.PI / LENGTHS[1] * 5, 2 * Math.PI / LENGTHS[2] * 5, 1e4];
    for (let c = 0; c < NC; c++) {
      const h = spectrum(N, LENGTHS[c], cut[c], cut[c + 1], speed, dir, 423 + c * 77);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 2, m = (((N - y) % N) * N + (N - x) % N) * 2, o = (y * N * NC + c * N + x) * 4; data[o] = h[i]; data[o + 1] = h[i + 1]; data[o + 2] = h[m]; data[o + 3] = -h[m + 1]; }
    }
    this.h0?.dispose(); this.h0 = new THREE.DataTexture(data, N * NC, N, THREE.RGBAFormat, THREE.FloatType); this.h0.needsUpdate = true; this.pTime.u.uH0.value = this.h0;
  }
  update() {
    const r = this.r, N = this.N; let s = this.a, d = this.b; this.pTime.render(r, s);
    const f = this.pFFT.u;
    for (const x of [true, false]) for (let k = 1; k < N; k *= 2) { f.uA.value = s.textures[0]; f.uB.value = s.textures[1]; f.uS.value = k; f.uX.value = x; this.pFFT.render(r, d); [s, d] = [d, s]; }
    const o = this.pOut.u; o.uA.value = s.textures[0]; o.uB.value = s.textures[1]; for (let c = 0; c < NC; c++) { o.uC.value = c; this.pOut.render(r, this.maps[c]); }
  }
}
