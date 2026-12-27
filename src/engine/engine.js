import * as THREE from 'three';
import { ATMO, AERIAL } from './glsl.js';
import { Pass, U, rt, tier, defines } from './gpu.js';
import { Atmosphere } from './atmosphere.js';
import { Clouds } from './clouds.js';
import { Ocean } from './ocean.js';
import { Terrain } from './terrain.js';
import { FILTER_GLSL, filterOf } from './filters.js';

const phone = +!!globalThis.matchMedia?.('(pointer: coarse)').matches;

// px: the most pixels the world is drawn with, out: the most the finished picture is enlarged to, both as [large screen, phone]: a phone is held close, and its graphics chip is better than its size suggests. every: how many frames sky, air, sea and cloud shadows may go without a refresh.
export const QUALITY = {
  lite: { lite: true, scale: .8, px: [.42e6, .66e6], out: [0, 1.1e6], msaa: 0, cloud: .27, steps: 26, fft: 64, trees: 0, detail: 1.7, leaf: 640, shadow: 512, mb: 0, cityMap: 2048, cityShadow: 1024, cityDetail: 1500, cars: 1500, sea: 92, every: [8, 2, 2, 9] },
  low: { scale: phone ? .9 : .75, out: [0, 1.7e6], msaa: 0, cloud: .34, steps: 40, fft: 128, trees: 0, detail: 1.7, shadow: 1024, mb: 0, cityMap: 2048, cityShadow: 2048, cityDetail: 2400, cars: 4000, mirror: 5, sea: phone ? 112 : 160, leaf: phone ? 640 : 320, px: [1.3e6, 1.3e6], every: [4, 1, 2, 6] },
  medium: { scale: 1, msaa: 2, cloud: .4, steps: 56, fft: 256, trees: 1, detail: 2.1, shadow: 2048, mb: 6, cityMap: phone ? 2048 : 4096, cityShadow: 2048, cityDetail: 3600, cars: 9000, mirror: 12, sea: 220, px: [2.1e6, 1.7e6], out: [0, 1.7e6], every: [2, 1, 1, 3] },
  high: { scale: 1, msaa: phone ? 2 : 4, cloud: .5, steps: 80, fft: 256, trees: 2, detail: 2.6, shadow: 2048, mb: 8, cityMap: phone ? 2048 : 4096, cityShadow: phone ? 2048 : 4096, cityDetail: 5200, cars: 16000, mirror: 18, sea: 300, px: [3.8e6, 2.6e6], out: [0, 0], every: [1, 1, 1, 3] },
  ultra: { scale: 1.25, msaa: 4, cloud: .66, steps: 112, fft: 256, trees: 2, detail: 3.2, shadow: 4096, mb: 10, cityMap: 8192, cityShadow: 4096, cityDetail: 8000, cars: 24000, mirror: 26, sea: 300, px: [8.3e6, 3.8e6], out: [0, 0], every: [1, 1, 1, 3] },
};

// Light maps are stored with lossy compression, and lamps shine sixty times brighter than their texture: what is almost black there must be black.
THREE.ShaderChunk.emissivemap_fragment = THREE.ShaderChunk.emissivemap_fragment.replace('totalEmissiveRadiance *= emissiveColor.rgb;', 'totalEmissiveRadiance *= emissiveColor.rgb * smoothstep(.008, .034, max(emissiveColor.r, max(emissiveColor.g, emissiveColor.b)));');
const RAY = 'uniform vec3 uRay[4]; vec3 rayAt(vec2 u){ return mix(mix(uRay[0], uRay[1], u.x), mix(uRay[2], uRay[3], u.x), u.y); }\n';

/** Lets the browser draw a frame. A hidden tab gets no frames, so it does not wait for one there. */
export const breath = () => new Promise(r => { let done = false; const go = () => { if (!done) { done = true; setTimeout(r); } }; requestAnimationFrame(go); setTimeout(go, 80); });

export class Engine {
  constructor(canvas, quality = 'high') {
    tier.lite = !!QUALITY[quality].lite;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    r.autoClear = false; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.fx = new THREE.Scene(); this.overlay = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 1, 1.5, 180000); this.camera.position.set(0, 1000, 0);
    this.near = new THREE.PerspectiveCamera(60, 1, .05, 60);                  // the cockpit has its own depth range
    this.q = { ...QUALITY[quality] }; this.quality = quality; this.dyn = this.rich = 1;
    this.sun = new THREE.DirectionalLight(0xffffff, 1); this.sun.castShadow = true; this.scene.add(this.sun, this.sun.target); Object.assign(this.sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 120 }); this.sun.shadow.mapSize.setScalar(this.q.shadow); this.sun.shadow.bias = -.0004; this.sun.shadow.normalBias = .02;
    this.sunIn = new THREE.DirectionalLight(0xffffff, 1); this.sunIn.castShadow = true; Object.assign(this.sunIn.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: .1, far: 12 }); this.sunIn.shadow.mapSize.setScalar(1024); this.sunIn.shadow.bias = -.0006; this.sunIn.shadow.normalBias = .004; this.overlay.add(this.sunIn, this.sunIn.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x222222, 0); this.scene.add(this.hemi);
    this.atmo = new Atmosphere(r); this.clouds = new Clouds(r); this.ocean = new Ocean(r, this.q.fft, this.q.sea); this.terrain = new Terrain(r, this.scene); this.clouds.make(this.q.steps); this.terrain.setTrees(this.q.trees); this.scene.add(this.ocean.mesh);
    this.pmrem = new THREE.PMREMGenerator(r); this.prevVP = new THREE.Matrix4(); this.vp = new THREE.Matrix4(); this.frame = 0;
    this.bright = 1; this.look = { exposure: 1, contrast: 1.08, sat: 1.12, tint: new THREE.Color(1, 1, 1), lift: new THREE.Color(0, 0, 0), bloom: .06, rays: .5, vignette: .22 };
    this.rays = [0, 1, 2, 3].map(() => new THREE.Vector3());
    const S = this.shared = { uDepth: { value: null }, uCloud: { value: null }, uCloudD: { value: null }, uNF: { value: new THREE.Vector2(1.5, 180000) }, uRes: { value: new THREE.Vector2() }, uRay: { value: this.rays }, uStars: { value: 1 } };

    this.soft = { uDepth: S.uDepth, uNF: S.uNF, uRes: S.uRes };                 // for particles that fade where they meet solid things
    this.skyPass = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, depthWrite: false, depthFunc: THREE.LessEqualDepth, uniforms: { ...U, ...S, uDisc: { value: 1 } }, vertexShader: 'out vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 1., 1.); }',
      fragmentShader: new Pass('').material.fragmentShader + ATMO + RAY + /* glsl */`uniform float uDisc, uStars; out vec4 o;
        float star(vec3 d, float S, float th){ vec3 p = d * S, i = floor(p), f = fract(p) - .5; vec3 h = fract(sin(vec3(dot(i, vec3(127.1, 311.7, 74.7)), dot(i, vec3(269.5, 183.3, 246.1)), dot(i, vec3(113.5, 271.9, 124.6)))) * 43758.5453); float b = step(th, h.x) * (h.y * h.y * h.y * 1.6 + .12); return b * smoothstep(.22, .0, length(f - (h.yzx - .5) * .5)); }
        void main(){ vec3 d = normalize(rayAt(vUv)), L = skyColor(d); float r = RG + max(uCamPos.y, 10.) * .001, mh = -sqrt(max(0., 1. - (RG / r) * (RG / r))), up = smoothstep(mh - .001, mh + .004, d.y);
          float c = dot(d, uSunDir), a = acos(clamp(c, -1., 1.)); if (uDisc > 0.){ float q = a / .0062; float disc = smoothstep(1.08, .94, q) * (1. - .55 * (1. - sqrt(max(0., 1. - min(q * q, 1.))))); L += sunTrans(r, max(d.y, uSunDir.y)) * uSunE * up * (disc * 420. + exp(-a * 90.) * 1.4 + exp(-a * 18.) * .10); }
          float lum = dot(L, vec3(.3, .6, .1)), nightF = uStars * smoothstep(.05, .004, lum) * up * smoothstep(mh, mh + .16, d.y);
          if (nightF > .001){ vec3 g = normalize(vec3(.35, .55, -.75)); float band = exp(-pow(dot(d, g) * 3.6, 2.)); float s = star(d, 190., .955 - band * .035) + star(d.zxy, 340., .965 - band * .06) * .6; L += nightF * (s * 1.5 * mix(vec3(1., .86, .7), vec3(.72, .84, 1.), hash12(floor(d.xz * 200.))) + band * vec3(.010, .011, .016) * 1.4); }
          o = vec4(L, 1.); }` }));
    this.skyPass.frustumCulled = false; this.skyPass.renderOrder = 10; this.scene.add(this.skyPass);

    this.pRays = new Pass(ATMO + /* glsl */`uniform sampler2D uDepth, uCloud; uniform vec2 uSun; uniform float uAsp; out vec4 o;
      #ifdef LITE
      const int NR = 16; const float DK = .9315;
      #else
      const int NR = 40; const float DK = .972;
      #endif
      void main(){ vec2 d = (uSun - vUv) / float(NR); vec2 p = vUv + d * ign(gl_FragCoord.xy); float s = 0., w = 1.; for (int i = 0; i < NR; i++){ if (all(greaterThan(p, vec2(0.))) && all(lessThan(p, vec2(1.)))){ float v = step(1., texture(uDepth, p).r) * texture(uCloud, p).a; vec2 q = (p - uSun) * vec2(uAsp, 1.); s += v * w * exp(-dot(q, q) * 5.); } w *= DK; p += d; } o = vec4(s / float(NR), 0, 0, 1); }`, { uDepth: S.uDepth, uCloud: S.uCloud, uSun: { value: new THREE.Vector2() }, uAsp: { value: 1 } });
    this.pComp = new Pass(ATMO + AERIAL + RAY + /* glsl */`uniform sampler2D uScene, uDepth, uCloud, uCloudD, uRays; uniform vec2 uNF, uRes, uSun; uniform float uRayAmt, uMist; out vec4 o;
      // Wet ground. Surfaces that hold water say so in the alpha of the scene picture (1 dry, 0 a puddle); here they get their mirror image. The
      // reflected ray is followed through the picture itself, so towers, windows, cars and jets stand in the wet street. Where the picture
      // ends, the sky and the town around are guessed. Damp tar is rough: it smears what is bright into streaks. Costs nothing while it is dry.
      uniform mat4 uVPr; uniform sampler2D uRoofTex, uNoise2D; uniform vec4 uCityBox, uCityGlow, uLightP[8], uLightC[8]; uniform float uCityOn, uWet, uRainHere; uniform int uSteps;
      float lin(float z){ return uNF.x * uNF.y / (uNF.y - z * (uNF.y - uNF.x)); }
      float mass(vec2 xz, float lod){ vec2 u = (xz - uCityBox.xy) / uCityBox.zw, e = abs(u - .5); return uCityOn > 0. && max(e.x, e.y) < .5 ? textureLod(uRoofTex, u, lod).r * 510. : 0.; }
      vec3 wetGround(vec3 col, float w, vec3 rel, float dist){
        vec3 P = uCamPos + rel, V = -rel / dist; if (V.y < .004) return col; float pud = smoothstep(.55, .95, w), lod = max(0., log2(dist / 260.)); vec2 n = textureLod(uNoise2D, P.xz / 14., lod + 1.).rg + textureLod(uNoise2D, P.xz / 5., lod + 2.5).gb - 1.;
        if (uRainHere > 0. && dist < 420.){ vec2 q = P.xz * 1.7, i = floor(q), f = fract(q) - .5; vec2 h = hash22(i); float t = fract(uTime * 1.3 + h.x), r = length(f - (h - .5) * .5); n += normalize(f + 1e-3) * sin(r * 40. - t * 26.) * smoothstep(.10, .0, abs(r - t * .42)) * (1. - t) * uRainHere * 1.4 * smoothstep(420., 120., dist); }
        vec3 N = normalize(vec3(n.x, 0., n.y) * mix(.075, .018, pud) / (1. + dist * .0012) + vec3(0., 1., 0.)), R = reflect(-V, N); R.y = max(R.y, .015); R = normalize(R); float F = .03 + .97 * pow(1. - saturate(V.y), 4.2), nk = uNight * mix(uNight, 1., .3) * (uNight > 0. ? cityPower(P.xz) : 0.);
        // what stands around, from the map of roof heights
        float hl = max(length(R.xz), .05), up = R.y / hl; vec2 rd = R.xz / hl; float hid = max(smoothstep(-10., 12., mass(P.xz + rd * 40., 1.) * 1.7 - up * 40.), smoothstep(-18., 22., mass(P.xz + rd * 140., 2.) * 1.8 - up * 140.)); vec3 sun = sunAtAlt(0.) * max(uSunDir.y, 0.), town = (ambientSide() * .5 + sun * .35) * .22 / PI + vec3(1., .70, .40) * nk * .16, far = mix(skyMirror(R), town, hid);
        vec3 hit = vec3(0.), glint = vec3(0.); float got = 0., gw = 0.;
        if (dist < 5200.){
          float L = min(1400., 60. + dist * 1.1); vec4 a = uVPr * vec4(rel + vec3(0., .25, 0.), 1.), b = uVPr * vec4(rel + R * L, 1.); if (b.w < 2.){ float k = (a.w - 2.) / max(a.w - b.w, 1e-3); b = mix(a, b, k); } vec2 ua = a.xy / a.w * .5 + .5, ub = b.xy / b.w * .5 + .5; float ia = 1. / a.w, ib = 1. / b.w, S = float(uSteps), s0 = 0., z0 = a.w; vec2 dv = ub - ua; float cut = 1.; if (dv.y > 0.) cut = min(cut, (1. - ua.y) / dv.y); if (dv.x > 0.) cut = min(cut, (1. - ua.x) / dv.x); else if (dv.x < 0.) cut = min(cut, -ua.x / dv.x);   // no steps outside the picture
          for (int i = 1; i <= uSteps; i++){ float s = cut * pow(float(i) / S, 1.35); vec2 u = ua + dv * s; float zr = 1. / mix(ia, ib, s), zd = texture(uDepth, u).r, zs = zd >= 1. ? 1e9 : lin(zd), d = zr - zs, thick = 14. + abs(zr - z0) * 1.6 + zr * .015;
            if (pud < .98 && abs(d) < 34. + zr * .02){ vec4 g = texture(uScene, u); float k = 1. - float(i) / (S + 1.); glint += max(min(g.rgb, vec3(3.)) - .4, 0.) * k * step(.9, g.a); gw += k; }
            if (d > .15 && d < thick){ float lo = s0, hi = s; for (int j = 0; j < 4; j++){ float m = (lo + hi) * .5, zm = 1. / mix(ia, ib, m), zq = texture(uDepth, ua + dv * m).r; if (zq < 1. && zm > lin(zq)) hi = m; else lo = m; } vec2 h = ua + dv * hi, e = smoothstep(vec2(0.), vec2(.07), h) * smoothstep(vec2(1.), vec2(.93), h); vec4 c = texture(uScene, h); hit = min(c.rgb, vec3(30.)); got = step(.9, c.a) * e.x * e.y * smoothstep(5200., 3600., dist); break; }
            s0 = s; z0 = zr; } }
        vec3 m = mix(far, hit, got) + glint / max(gw, 1.) * mix(.9, .0, pud) * smoothstep(5200., 3000., dist);
        for (int i = 0; i < 8; i++) if (uLightC[i].w > 0.){ vec3 l = uLightP[i].xyz - P; float q = dot(l, l); if (q > uLightP[i].w * uLightP[i].w * 4.) continue; float c = max(0., dot(l, R)) / sqrt(q + 1.); m += uLightC[i].rgb * pow(c, mix(26., 160., pud)) * mix(.35, 1.6, pud) / (q + uLightC[i].w + 900.); }   // fires and explosions
        return col * (1. - w * .35 * F) + m * F * w * mix(1.15, 1., pud); }
      // A river at night: waves smear every light of the skyline into a trembling column. All that is bright straight above the mirror line adds to it.
      vec3 riverLights(vec3 rel, float dist){
        vec3 P = uCamPos + rel, V = -rel / dist; float lod = max(0., log2(dist / 500.)); vec2 n = textureLod(uNoise2D, P.xz / 61. + uTime * .013, lod).rg + textureLod(uNoise2D, P.zx / 19. - uTime * .031, lod + 1.).gb - 1.; vec3 R = normalize(reflect(-V, normalize(vec3(n.x * .035, 1., n.y * .035)))); R.y = max(R.y, .01);
        vec4 a = uVPr * vec4(rel, 1.), b = uVPr * vec4(rel + R * 5000., 1.); if (b.w < 2.) return vec3(0.); vec2 ua = a.xy / a.w * .5 + .5, dv = (b.xy / b.w * .5 + .5 - ua) * 1.25; float S = float(uSteps), j = ign(gl_FragCoord.xy); vec3 s = vec3(0.); float w = 0.;
        for (int i = 0; i < uSteps; i++){ float q = (float(i) + j) / S, k = 1.2 - q; vec2 u = ua + dv * q + vec2(n.x * .012 * q, 0.); w += k; if (u.y > 1. || u.x < 0. || u.x > 1.) continue; vec4 c = texture(uScene, u); float z = texture(uDepth, u).r; if (z < 1. && c.a > .9 && c.a < 1.1 && lin(z) > a.w) s += min(c.rgb, vec3(12.)) * k; }
        return s / w * (.06 + 2.1 * pow(1. - saturate(V.y), 4.)) * smoothstep(12000., 8000., dist) * (.55 + .9 * smoothstep(-.25, .35, n.y)); }
      void main(){ vec4 c = texture(uScene, vUv); float z = texture(uDepth, vUv).r; vec3 rv = rayAt(vUv); float k = length(rv) / length((uRay[0] + uRay[3]) * .5); float dist = z >= 1. ? 1e9 : uNF.x * uNF.y / (uNF.y - z * (uNF.y - uNF.x)) * k; vec3 col = c.rgb;
        if (uSteps > 0 && uWet > 0. && z < 1. && dist < 16000.){ if (c.a > 1.2) col += riverLights(rv * (dist / k), dist); else if (c.a < .996) col = wetGround(col, 1. - c.a, rv * (dist / k), dist); }
        if (z < 1.){ vec4 a = aerial(vUv, dist * .001); col = col * a.a + a.rgb; }
        vec4 cl = texture(uCloud, vUv); float cd = texture(uCloudD, vUv).r; if (dist < 1500.){ ivec2 n = textureSize(uCloudD, 0) - 1, q = ivec2(floor(vUv * vec2(n + 1) - .5)); for (int i = 0; i < 4; i++) cd = max(cd, texelFetch(uCloudD, clamp(q + ivec2(i & 1, i >> 1), ivec2(0), n), 0).r); }   // near things: never blend in a cloud that lies behind them
        float m = z >= 1. ? 1. : smoothstep(cd * .55, cd * 1.05, dist); col = col * mix(1., cl.a, m) + cl.rgb * m;
        if (uSteps > 0 && uNight > .3 && uCityGlow.w > 0. && uCamPos.y < 6000.){                // the air over a city at night holds its light, more of it when it is damp: a warm glow that gathers between the towers
          float D = min(dist, 16000.), dy = rv.y / length(rv), y = max(uCamPos.y, 0.) / 190., x = dy * D / 190., od = exp(-y) * D * (abs(x) < .001 ? 1. : (1. - exp(-clamp(x, -30., 30.))) / x) * (1. + 1.2 * uWet) * 2.6e-5; vec2 q = (uCamPos.xz + rv.xz / length(rv) * D * .6 - uCityGlow.xy) / uCityGlow.z;
          col += vec3(1., .56, .27) * (1. - exp(-min(od, 3.))) * exp(-dot(q, q) * 1.6) * uCityGlow.w * uNight * 8.; }
        if (uMist > 0.){ float f = (1. - exp(-min(dist, 60000.) * uMist)); vec3 mc = (ambientSide() * .5 + ambientUp() * .5) / PI * .9; col = mix(col, mc, f); }
        vec3 sc = sunAtAlt(uCamPos.y); col += sc * texture(uRays, vUv).r * uRayAmt * .05;
        o = vec4(max(col, 0.), 0.); }`, { ...S, uScene: { value: null }, uRays: { value: null }, uSun: this.pRays.u.uSun, uRayAmt: { value: 0 }, uMist: { value: 0 }, uVPr: { value: new THREE.Matrix4() }, uSteps: { value: 14 } });
    this.pDown = new Pass(/* glsl */`uniform sampler2D uT; uniform vec2 uPx; uniform bool uFirst; out vec4 o; vec3 t(vec2 d){ return min(texture(uT, vUv + d * uPx).rgb, vec3(400.)); } float kw(vec3 c){ return uFirst ? 1. / (1. + max(c.r, max(c.g, c.b)) * .08) : 1.; }
      #ifdef LITE
      void main(){ vec3 q[4] = vec3[4](t(vec2(-.75, -.75)), t(vec2(.75, -.75)), t(vec2(-.75, .75)), t(vec2(.75, .75))), s = vec3(0); float w = 0.; for (int n = 0; n < 4; n++){ float z = kw(q[n]); s += q[n] * z; w += z; } o = vec4(s / w, 1.); }
      #else
      void main(){ vec3 a = t(vec2(-1, -1)), b = t(vec2(1, -1)), c = t(vec2(-1, 1)), d = t(vec2(1, 1)), e = t(vec2(0)), f = t(vec2(-2, 0)), g = t(vec2(2, 0)), h = t(vec2(0, -2)), i = t(vec2(0, 2)); vec3 s = vec3(0); float w = 0.;
        vec3 q[9] = vec3[9](a, b, c, d, e, f, g, h, i); float k[9] = float[9](.15, .15, .15, .15, .2, .05, .05, .05, .05); for (int n = 0; n < 9; n++){ float z = k[n] * kw(q[n]); s += q[n] * z; w += z; } o = vec4(s / w, 1.); }
      #endif`, { uT: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: false } });
    this.pUp = new Pass(/* glsl */`uniform sampler2D uT; uniform vec2 uPx; out vec4 o;
      #ifdef LITE
      void main(){ vec3 s = vec3(0); for (int i = 0; i < 4; i++) s += texture(uT, vUv + (vec2(i & 1, i >> 1) - .5) * 1.2 * uPx).rgb; o = vec4(s / 4., 1.); }
      #else
      void main(){ vec3 s = vec3(0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) s += texture(uT, vUv + vec2(x, y) * uPx).rgb * float((2 - abs(x)) * (2 - abs(y))); o = vec4(s / 16., 1.); }
      #endif`, { uT: { value: null }, uPx: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.pLum = new Pass(/* glsl */`uniform sampler2D uT, uPrev; uniform float uK; out vec4 o; void main(){ float s = 0., w = 0.; for (int y = 0; y < 10; y++) for (int x = 0; x < 16; x++){ vec2 u = (vec2(x, y) + .5) / vec2(16, 10); float k = 1.2 - length(u - .5); s += log(max(1e-4, dot(texture(uT, u).rgb, vec3(.21, .72, .07)))) * k; w += k; } float l = exp(s / w), p = texelFetch(uPrev, ivec2(0), 0).r; /* in stops, as an eye does it, and never led far by one bright frame */ o = vec4(uK >= 1. || !(p > 0.) ? l : p * pow(clamp(l / p, .1, 10.), uK), 0, 0, 1); }`, { uT: { value: null }, uPrev: { value: null }, uK: { value: 1 } });
    this.lum = [rt(1, 1, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), rt(1, 1, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })];
    this.pFinal = new Pass(RAY + /* glsl */`uniform sampler2D uT, uBloom, uLum, uDepth, uDirt, uHeat; uniform float uHeatK; uniform vec2 uNF, uRes, uSun; uniform vec4 uLook, uFxP; uniform vec3 uTint, uLift, uHurt; uniform mat4 uPrevVP; uniform float uBloomK, uMB, uSunV, uAttach; uniform vec4 uRainK; uniform vec2 uEV; uniform sampler2D uNoise2D; out vec4 o;
      ${FILTER_GLSL}
      vec3 agx(vec3 v){ const mat3 A = mat3(.6274, .0691, .0164, .3293, .9195, .0880, .0433, .0113, .8956), B = mat3(.856627153315983, .137318972929847, .11189821299995, .0951212405381588, .761241990602591, .0767994186031903, .0482516061458583, .101439036467562, .811302368396859), C = mat3(1.1271005818144368, -.1413297634984383, -.14132976349843826, -.11060664309660323, 1.157823702216272, -.11060664309660294, -.016493938717834573, -.016493938717834257, 1.2519364065950405), D = mat3(1.6605, -.1246, -.0182, -.5876, 1.1329, -.1006, -.0728, -.0083, 1.1187);
        v = B * (A * v); v = clamp((log2(max(v, 1e-10)) + 12.47393) / (4.026069 + 12.47393), 0., 1.); vec3 x2 = v * v, x4 = x2 * x2; v = 15.5 * x4 * x2 - 40.14 * x4 * v + 31.96 * x4 - 6.868 * x2 * v + .4298 * x2 + .1191 * v - .00232;
        float l = dot(v, vec3(.2126, .7152, .0722)); v = pow(max(v, 0.), vec3(uLook.y)); v = mix(vec3(l), v, 1.) ; l = dot(v, vec3(.2126, .7152, .0722)); v = l + (v - l) * uLook.z; v = C * v; v = pow(max(vec3(0), v), vec3(2.2)); return clamp(D * v, 0., 1.); }
      vec3 tap(vec2 u){ return texture(uT, u).rgb; }
      // Water on the canopy: beads that run away from where the air comes from, each with a thin trail, over a film that ripples. xy bends the
      // picture, z is how wet, w its light: a drop shows the world upside down, the bright sky at its lower edge. The sight and what is around it stay almost clear. uRainK: how wet, where the air comes from, speed.
      #ifdef LITE
      #define LAYERS 2
      #else
      #define LAYERS 3
      #endif
      vec4 canopy(vec2 uv){
        vec2 p = (uv - uRainK.yz) * vec2(uRes.x / uRes.y, 1.); float r = length(p), a = atan(p.y, p.x) / 6.2831853, lr = log(r + .06), sp = .25 + .75 * uRainK.w; vec2 d = p / max(r, 1e-3), e = vec2(-d.y, d.x); vec2 mid = (vUv - .5) * vec2(1.5, 1.7); float clear = smoothstep(.20, .62, length(mid)), wet = uRainK.x * clear; vec4 s = vec4(0.);
        for (int L = 0; L < LAYERS; L++){ float n = L == 0 ? 46. : L == 1 ? 82. : 140., S = L == 0 ? 3.2 : L == 1 ? 6. : 11.; vec2 g = vec2(a * n, lr * S); float c = mod(floor(g.x), n), q = hash12(vec2(c, float(L) * 17. + 3.)); g.y += q * 9. - uTime * sp * (L == 0 ? 3.4 : L == 1 ? 1.9 : .7) * (.6 + .8 * q); vec2 i = vec2(c, floor(g.y)), f = fract(g) - .5, h = hash22(i + float(L) * 31.); if (h.x > wet * (L == 0 ? .20 : L == 1 ? .26 : .30)) continue;
          vec2 b = f - vec2((h.y - .5) * .5, .22); float z = fract(h.x * 91.7), R = (L == 2 ? .10 : .07) + .20 * z * z, bead = smoothstep(R, R * .35, length(b * vec2(1., L == 2 ? 1. : .8))), tail = L == 2 ? 0. : smoothstep(R * .55, 0., abs(b.x)) * smoothstep(-.72, .0, b.y) * step(b.y, 0.) * .8; s.xy += (d * b.y + e * b.x) * bead * (L == 0 ? .16 : L == 1 ? .10 : .06) + e * b.x * tail * .10; s.z += bead * .8 + tail * .35; vec2 k = (d * b.y + e * b.x) / R; s.w += bead * (.05 - k.y * .75) + tail * (.05 - .45 * e.y * b.x / R); }
        vec2 w = textureLod(uNoise2D, vec2(a * 5., lr * .55 - uTime * sp * .55), 1.).rg + textureLod(uNoise2D, vec2(a * 11., lr * 1.3 - uTime * sp * 1.1), 1.).gr - 1.; s.xy += w * .010 * wet; return s; }
      void main(){ vec2 uv = vUv, cc = uv - .5; float wet = 0., lens = 0.; if (uHeatK > 0.) uv += texture(uHeat, vUv).xy * uHeatK;
        if (uRainK.x > 0. && texture(uT, vUv).a < .5){ vec4 w = canopy(uv); if (texture(uT, uv + w.xy).a < .5) uv += w.xy; wet = w.z; lens = w.w; }
        vec3 c = tap(uv); float sharp = 1.;
        if (uMB > 0.){ float z = texture(uDepth, uv).r, dist = z >= 1. ? 60000. : uNF.x * uNF.y / (uNF.y - z * (uNF.y - uNF.x)); if (dist > uAttach){ vec4 p = uPrevVP * vec4(uCamPos + rayAt(uv) / length((uRay[0] + uRay[3]) * .5) * dist, 1.); vec2 v = (uv - (p.xy / p.w * .5 + .5)) * uFxP.w; float l = length(v); v *= min(1., .045 / max(l, 1e-5)); if (l > .0006){ sharp = 1. - smoothstep(.0006, .003, l); float j = ign(gl_FragCoord.xy) - .5; vec3 s = c; float w = 1.; for (int i = 1; i <= int(uMB); i++){ vec2 u = uv - v * ((float(i) + j) / uMB - .5); float z2 = texture(uDepth, u).r; float d2 = z2 >= 1. ? 60000. : uNF.x * uNF.y / (uNF.y - z2 * (uNF.y - uNF.x)); float k = step(uAttach, d2); s += tap(u) * k; w += k; } c = s / w; } } }
        if (uFxP.x > 0. && sharp > 0.){ vec2 d = cc * dot(cc, cc) * uFxP.x; c.r = mix(c.r, tap(uv + d).r, .9 * sharp); c.b = mix(c.b, tap(uv - d).b, .9 * sharp); }   // a lens parts the colours at its rim, by half a dot: more than that is a green and purple edge on every tower. Not where speed has blurred the picture: a sharp red over a blurred green is a coloured edge
        vec3 bl = texture(uBloom, uv).rgb; c = mix(c, bl, uBloomK * (1. + wet)); if (lens != 0.) c = max(vec3(0.), c + (lens > 0. ? mix(c, bl, .5) + bl * .25 : c) * clamp(lens, -.5, .5));
        if (uSunV > 0.){ vec2 a = vec2(uRes.x / uRes.y, 1.); vec3 f = vec3(0); for (int i = 0; i < 5; i++){ float t = -.35 + float(i) * .42; vec2 p = .5 + (.5 - uSun) * t; float r = .025 + .05 * fract(float(i) * .618); float d = length((vUv - p) * a) / r; f += smoothstep(1., .82, d) * (.35 + .65 * smoothstep(.4, 1., d)) * mix(vec3(.4, .7, 1.), vec3(1., .55, .3), fract(float(i) * .37)); } c += f * uSunV * .035 / max(texelFetch(uLum, ivec2(0), 0).r, .02) * texelFetch(uLum, ivec2(0), 0).r; }
        float L = texelFetch(uLum, ivec2(0), 0).r, ex = uLook.x * .19 / pow(clamp(L, uEV.x, uEV.y), .82); c *= ex * uTint; c += uLift; c = clear_(c, bl * ex);
        float vg = dot(cc * vec2(1., .9), cc); c *= 1. - vg * uLook.w * 2.2; c = agx(c);
        if (uFxP.z > 0.){ float g = dot(c, vec3(.3, .6, .1)), k = uFxP.z; c = mix(c, vec3(g) * .85, k * .5); c *= 1. - smoothstep(.12, .50 - k * .16, vg) * k * .85; }   // hard turns: colour thins and the rim closes in, but the city stays visible
        c = mix(c, uHurt, smoothstep(.06, .5, vg) * uFxP.y); c = grade(pow(c, vec3(1. / 2.2))); c += (hash12(gl_FragCoord.xy + fract(uTime) * 91.) - .5) * .012 * uFilm.z; o = vec4(c, 1.); }`,
      { uT: { value: null }, uHeat: { value: null }, uHeatK: { value: 0 }, uBloom: { value: null }, uLum: { value: null }, uDepth: S.uDepth, uNF: S.uNF, uRes: S.uRes, uRay: S.uRay, uSun: this.pRays.u.uSun, uLook: { value: new THREE.Vector4() }, uFxP: { value: new THREE.Vector4(.002, 0, 0, 1) }, uTint: { value: new THREE.Color() }, uLift: { value: new THREE.Color(0, 0, 0) }, uHurt: { value: new THREE.Color(.35, .01, .0) }, uPrevVP: { value: new THREE.Matrix4() }, uBloomK: { value: .06 }, uMB: { value: 8 }, uSunV: { value: 0 }, uRainK: { value: new THREE.Vector4() }, uGrade: { value: new THREE.Vector4() }, uShade: { value: new THREE.Vector3(1, 1, 1) }, uShine: { value: new THREE.Vector3(1, 1, 1) }, uFilm: { value: new THREE.Vector3(0, 0, 1) }, uAttach: { value: 60 }, uEV: { value: new THREE.Vector2(.02, 60) } });
    this.pFxaa = new Pass(/* glsl */`uniform sampler2D uT; uniform vec2 uPx; uniform float uSharp; out vec4 o; float l(vec3 c){ return dot(c, vec3(.3, .59, .11)); } void main(){ vec3 M = texture(uT, vUv).rgb, a = texture(uT, vUv + vec2(-.5, -.5) * uPx).rgb, b = texture(uT, vUv + vec2(.5, -.5) * uPx).rgb, c = texture(uT, vUv + vec2(-.5, .5) * uPx).rgb, d = texture(uT, vUv + vec2(.5, .5) * uPx).rgb; float A = l(a), B = l(b), C = l(c), D = l(d), m = l(M), mn = min(m, min(min(A, B), min(C, D))), mx = max(m, max(max(A, B), max(C, D)));
        vec3 bl = (a + b + c + d) * .25; if (mx - mn < max(.03, mx * .1)){ o = vec4(M + (M - bl) * uSharp, 1.); return; } vec2 g = vec2(-((A + B) - (C + D)), (A + C) - (B + D)); g *= 1. / (min(abs(g.x), abs(g.y)) + max((A + B + C + D) * .03, .008)); g = clamp(g, -8., 8.) * uPx; vec3 r1 = .5 * (texture(uT, vUv - g / 6.).rgb + texture(uT, vUv + g / 6.).rgb), r2 = r1 * .5 + .25 * (texture(uT, vUv - g * .5).rgb + texture(uT, vUv + g * .5).rgb); float q = l(r2); r2 = q < mn || q > mx ? r1 : r2; o = vec4(clamp(r2 + (r2 - bl) * uSharp, min(M, min(min(a, b), min(c, d))), max(M, max(max(a, b), max(c, d)))), 1.); }`, { uT: { value: null }, uPx: { value: new THREE.Vector2() }, uSharp: { value: .22 } });
    // Enlarges the finished picture to what the screen can show. Each new dot looks at twelve old ones, finds which way the edge between them runs and blends along it, not across it. The method is that of AMD's FidelityFX Super Resolution 1.
    this.pGrow = new Pass(/* glsl */`uniform sampler2D uT; out vec4 o; ivec2 B, E; vec3 at(int x, int y){ return texelFetch(uT, clamp(B + ivec2(x, y), ivec2(0), E), 0).rgb; } float l(vec3 c){ return c.g + .5 * (c.r + c.b); }
      vec2 dir; float len; void edge(float w, float a, float b, float c, float d, float e){ float x = d - b, y = e - a; dir += vec2(x, y) * w; x = saturate(abs(x) / max(max(abs(d - c), abs(c - b)), 1e-4)); y = saturate(abs(y) / max(max(abs(e - c), abs(c - a)), 1e-4)); len += (x * x + y * y) * w; }
      vec3 sum; float all; vec2 stretch; float lob, far; void tap(vec2 d, vec3 c){ vec2 v = vec2(dot(d, dir), dot(d, vec2(-dir.y, dir.x))) * stretch; float q = min(dot(v, v), far), b = .4 * q - 1., a = lob * q - 1.; b *= b; a *= a; b = 1.5625 * b - .5625; sum += c * b * a; all += b * a; }
      void main(){ E = textureSize(uT, 0) - 1; vec2 p = vUv * vec2(E + 1) - .5, f = floor(p); B = ivec2(f); p -= f;
        vec3 b = at(0, -1), c = at(1, -1), e = at(-1, 0), F = at(0, 0), g = at(1, 0), h = at(2, 0), i = at(-1, 1), j = at(0, 1), k = at(1, 1), m = at(2, 1), n = at(0, 2), q = at(1, 2); float lf = l(F), lg = l(g), lj = l(j), lk = l(k);
        dir = vec2(0.); len = 0.; edge((1. - p.x) * (1. - p.y), l(b), l(e), lf, lg, lj); edge(p.x * (1. - p.y), l(c), lf, lg, l(h), lk); edge((1. - p.x) * p.y, lf, l(i), lj, lk, l(n)); edge(p.x * p.y, lg, lj, lk, l(m), l(q));
        float r = dot(dir, dir); if (r < 1. / 32768.) dir = vec2(1., 0.); else dir /= sqrt(r); len = len * .5; len *= len; stretch = vec2(1. + (1. / max(abs(dir.x), abs(dir.y)) - 1.) * len, 1. - .5 * len); lob = .5 - .29 * len; far = 1. / lob; sum = vec3(0.); all = 0.;
        tap(vec2(0, -1) - p, b); tap(vec2(1, -1) - p, c); tap(vec2(-1, 0) - p, e); tap(-p, F); tap(vec2(1, 0) - p, g); tap(vec2(2, 0) - p, h); tap(vec2(-1, 1) - p, i); tap(vec2(0, 1) - p, j); tap(vec2(1, 1) - p, k); tap(vec2(2, 1) - p, m); tap(vec2(0, 2) - p, n); tap(vec2(1, 2) - p, q);
        o = vec4(clamp(sum / all, min(min(F, g), min(j, k)), max(max(F, g), max(j, k))), 1.); }`, { uT: { value: null } });
    this.setFilter(); const el = r.domElement; this.resize(el.clientWidth || innerWidth, el.clientHeight || innerHeight, devicePixelRatio || 1);
  }

  // The cockpit hides up to half of the picture. Its outline goes into the depth buffer first, as near as can be, and nothing behind it is ever worked out.
  mask() {
    const o = this.overlay, n = this.near, M = this.maskMat ||= new THREE.ShaderMaterial({ vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = -gl_Position.w; }', fragmentShader: 'void main(){ gl_FragColor = vec4(0.); }', colorWrite: false });
    for (const c of o.children) if (!c.isLight && !c.userData.masked) { c.userData.masked = true; c.traverse(m => { if (m.isMesh && ![m.material].flat().some(x => x.transparent || x.alphaTest > 0)) m.layers.enable(3); }); }
    n.layers.set(3); o.overrideMaterial = M; this.r.render(o, n); o.overrideMaterial = null; n.layers.set(0);
  }

  bake() { this.clouds.bake(); }
  // For the loading screen. Graphics drivers take seconds over these shaders, so they get them early and all at once, and work in their own threads while the page stays alive.
  async bakeSoft() { const it = this.clouds.slices(), S = new THREE.Scene(); S.add(...it.next().value.map(p => p.mesh)); await this.r.compileAsync(S, this.camera); S.clear(); let n = 0; for (const _ of it) if (++n % 6 === 0) await this.idle(); }
  // Waits until the graphics card has done all it was given, without holding the page still. Asking it anything earlier would.
  // Waits until the graphics chip is done. soon: looks again at once instead of with the next picture, to time it finely.
  async idle(soon) { const gl = this.r.getContext(), s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!s) return breath(); gl.flush(); for (let i = 0; i < (soon ? 6e3 : 1500); i++) { await (soon ? new Promise(r => setTimeout(r)) : breath()); const k = gl.clientWaitSync(s, 0, 0); if (k !== gl.TIMEOUT_EXPIRED) break; } gl.deleteSync(s); }
  // Every shader of the world, the effects and the cockpit. Whatever is ready already costs nothing.
  async build(models = []) {
    const r = this.r, S = new THREE.Scene(); for (const o of [this, this.atmo, this.clouds, this.ocean, this.terrain]) for (const p of Object.values(o)) for (const q of [p].flat()) if (q instanceof Pass) S.add(q.mesh);
    const all = [[S, this.camera, S], [this.scene, this.camera, this.scene], [this.fx, this.camera, this.fx], [this.overlay, this.near, this.overlay], ...models.map(m => [m, this.camera, this.scene])];
    if (r.extensions.has('KHR_parallel_shader_compile')) await Promise.all(all.map(a => r.compileAsync(...a)));
    // This browser cannot build shaders beside the page: then one after the other, with a pause to draw in between.
    else for (const [o, cam, scene] of all) { const M = new Map(); o.traverse(m => { if (m.material) M.set([m.material].flat()[0], m); }); for (const m of M.values()) { const n = r.info.programs.length, one = f => f(m); r.compile({ traverse: one, traverseVisible: one }, cam, scene); if (r.info.programs.length !== n) await this.idle(); } }
    S.clear(); await this.idle();
  }
  // Textures reach the graphics card before they are first seen, a few at a time.
  async upload(list) { let n = 0; for (const x of list) { this.r.initTexture(x); if (++n % 3 === 0) await this.idle(); } }

  // rich: how much finer than its level asks for a phone with power to spare draws, up to every dot of its screen. The finished picture grows with it.
  resize(w, h, dpr) {
    this.css = [w, h, dpr]; const px = Math.min(dpr, 2) * this.q.scale, cap = Math.sqrt(Math.min(1, this.q.px[phone] / (w * h * px * px))), R = this.rich, dots = R > 1 ? Math.min(dpr, px * cap * R) : px * cap, own = Math.min(dpr, R > 1 ? 3 : 2), out = Math.max(dots, own * Math.sqrt(Math.min(1, this.q.out[phone] * R * R / (w * h * own * own))));
    this.r.setPixelRatio(1); this.r.setSize(Math.round(w * out), Math.round(h * out), false); this.full = [Math.round(w * dots), Math.round(h * dots)]; this.camera.aspect = this.near.aspect = w / h; this.alloc();
  }
  alloc() {
    const W = this.W = Math.max(64, Math.round(this.full[0] * this.dyn)), H = this.H = Math.max(64, Math.round(this.full[1] * this.dyn)); this.dispose();
    const depthTexture = new THREE.DepthTexture(W, H, THREE.FloatType); depthTexture.minFilter = depthTexture.magFilter = THREE.NearestFilter;
    this.sceneRT = rt(W, H, { depthBuffer: true, depthTexture, samples: this.q.msaa }); this.compRT = rt(W, H, { depthBuffer: true, samples: 0 }); this.ldr = rt(W, H, { type: THREE.UnsignedByteType }); this.fine = W < this.r.domElement.width * .96 ? rt(W, H, { type: THREE.UnsignedByteType }) : null;
    this.raysRT = rt(W >> 2, H >> 2); this.bloom = []; for (let i = 0, w = W, h = H; i < 6; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); this.bloom.push(rt(w, h)); }
    this.clouds.resize(Math.max(32, Math.round(W * this.q.cloud)), Math.max(32, Math.round(H * this.q.cloud))); this.shared.uRes.value.set(W, H); this.shared.uDepth.value = depthTexture;
  }
  dispose() { for (const t of [this.sceneRT, this.compRT, this.ldr, this.fine, this.raysRT, ...(this.bloom || [])]) if (t) { t.depthTexture?.dispose(); t.dispose(); } }
  // Everything whose shader has a lighter version, as [material, the mesh it is on, drawn alone or in the scene].
  *liteable() {
    for (const o of [this, this.ocean, this.terrain]) for (const q of Object.values(o)) if (q instanceof Pass && q.material.fragmentShader.includes('def LITE')) yield [q.material, q.mesh, true];
    const seen = new Set(), L = []; this.scene.traverse(o => { const m = o.material; if (m?.isShaderMaterial && !seen.has(m) && (m.fragmentShader + m.vertexShader).includes('def LITE')) { seen.add(m); L.push([m, o, false]); } }); yield* L;
  }
  // Builds the shaders of another level in the background, while the game goes on with the old ones. setQuality() then takes a single frame.
  async prepare(k) {
    const q = QUALITY[k], was = tier.lite, A = new THREE.Scene(), B = new THREE.Scene(), twins = []; tier.lite = !!q.lite; this.clouds.next = this.clouds.march(q.steps); if (tier.lite !== was) for (const [m, o, alone] of this.liteable()) { const t = new THREE.ShaderMaterial({ glslVersion: m.glslVersion, vertexShader: m.vertexShader, fragmentShader: m.fragmentShader, uniforms: {}, defines: defines(), side: m.side, transparent: m.transparent, blending: m.blending, depthTest: m.depthTest, depthWrite: m.depthWrite }); t.uniforms = m.uniforms; twins.push(t); (alone ? A : B).add(new THREE.Mesh(o.geometry, t)); } tier.lite = was;
    A.add(this.clouds.next.mesh); await Promise.all([this.r.compileAsync(A, this.camera), this.r.compileAsync(B, this.camera, this.scene)]); A.clear(); B.clear(); setTimeout(() => twins.forEach(t => t.dispose()), 4000);
  }
  setQuality(k) {
    const lite = !!QUALITY[k].lite; if (lite !== tier.lite) { tier.lite = lite; for (const [m] of this.liteable()) { m.defines = defines(); m.needsUpdate = true; } }
    this.quality = k; this.q = { ...QUALITY[k] }; this.clouds.make(this.q.steps); this.terrain.setTrees(this.q.trees); this.sun.shadow.mapSize.setScalar(this.q.shadow); this.city?.setShadow(this.q.cityShadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; this.dyn = this.rich = 1; this.resize(...this.css); }
  // Draws about n dots. Only a phone goes beyond what its level asks for.
  setDots(n) { const base = this.full[0] * this.full[1] / this.rich ** 2, R = phone ? Math.max(1, Math.min(2, Math.sqrt(n / base))) : 1; if (Math.abs(R - this.rich) > .04) { this.rich = R; this.dyn = 1; this.resize(...this.css); } this.setScale(Math.min(1, Math.sqrt(n / (this.full[0] * this.full[1])))); }
  // The look of the finished picture, see filters.js.
  setFilter(id) { const F = filterOf(id), u = this.pFinal.u; u.uGrade.value.set(F.contrast, F.vibrance, F.clarity, F.black); u.uShade.value.fromArray(F.shade); u.uShine.value.fromArray(F.shine); u.uFilm.value.fromArray(F.film); this.pFxaa.u.uSharp.value = F.sharp; this.lens = F.lens; this.bright = F.bright; }
  setScale(d) { d = Math.round(d * 20) / 20; if (Math.abs(d - this.dyn) < .04) return; this.dyn = d; this.alloc(); }

  // Cloud, rain and wet ground: the part of a mood that a passing shower may change every frame.
  setAir(w) { const c = this.clouds.u; c.uCloudA.value.fromArray(w.cloud); c.uRain.value.set(w.rain, w.dark, w.veil || 0); U.uCloudShadowP.value.w = w.cloudShadow; U.uWet.value = w.wet; this.deck = w.deck; this.rain = w.rain; this.air = w; }
  // One call sets the whole mood: light, air, cloud, sea.
  setWeather(w, cut = true) {
    const el = w.sunEl * Math.PI / 180, az = w.sunAz * Math.PI / 180, sun = U.uSunDir.value, L = this.look, k = w.look; sun.set(Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az)).normalize(); U.uSunE.value = w.sunE;
    U.uMieP.value.set(.003996 * w.haze, .00176 * w.haze, w.hazeH, w.mieG); const c = this.clouds.u; this.setAir(w); c.uCloudB.value.fromArray(w.cloudShape); c.uFog.value.fromArray(w.fog); c.uCirrus.value = w.cirrus;
    U.uSnow.value = w.snow; U.uNight.value = w.night; U.uCityGlow.value.w = w.glow; this.wind = w.wind; this.clouds.lean.set(-.012 * w.wind[0], -.012 * w.wind[1]); this.ocean.material.uniforms.uFoam.value = w.foam; this.shared.uStars.value = w.stars;
    L.exposure = k.exposure; L.contrast = k.contrast; L.sat = k.sat; L.rays = k.rays; L.bloom = k.bloom; L.vignette = k.vignette; L.tint.fromArray(k.tint); L.lift.fromArray(k.lift); L.ev = k.ev;
    if (cut || Math.abs(this.seaNow - w.sea) > 1.4) { this.seaNow = w.sea; this.ocean.setWind(w.sea, Math.atan2(w.wind[1], w.wind[0])); }
    this.atmo.bake(); if (cut) { this.atmo.stale = true; this.terrain.relight(); this.clouds.reset = true; this.lumReset = true; this.envDirty = true; } else { this.terrain.relightStep(); if ((this.frame & 31) === 0) this.envDirty = true; }
  }
  updateEnv() {
    this.envScene ||= (() => { const s = new THREE.Scene(), m = this.skyPass.material.clone(); m.uniforms = { ...U, ...this.shared, uDisc: { value: 0 }, uTown: { value: 0 } }; this.town = m.uniforms.uTown; m.vertexShader = 'out vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position * 40., 1.); }';
      m.fragmentShader = new Pass('').material.fragmentShader.replace('in vec2 vUv;', 'in vec3 vD;') + ATMO + 'uniform float uTown; out vec4 o; void main(){ vec3 d = normalize(vD); vec3 s = skyMirror(vec3(d.x, max(d.y, .02), d.z)); vec3 g = (ambientUp() + sunAtAlt(0.) * max(uSunDir.y, 0.)) / PI * vec3(.05, .07, .085) + skyColor(normalize(vec3(d.x, .06, d.z))) * .35 + vec3(1., .60, .30) * uTown * (.25 + .75 * smoothstep(.05, -.7, d.y)); o = vec4(mix(g, s, smoothstep(-.10, .06, d.y)), 1.); }'; m.side = THREE.BackSide; m.depthTest = false; s.add(new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), m)); s.children[0].frustumCulled = false; return s; })();
    U.uBolt.value.set(0, 0, 0); this.town.value = this.townNow = this.townAt(); const old = this.envRT; this.envRT = this.pmrem.fromScene(this.envScene, 0, .1, 100); this.scene.environment = this.envRT.texture; this.overlay.environment = this.envRT.texture; old?.dispose(); this.envDirty = false; this.envAlt = U.uCamPos.value.y; this.envDeck = U.uDeck.value; this.envAge = 0;
  }
  // The lights of a city at night shine up on whatever flies over it: on bellies, wings and into the cockpit.
  townAt() { const g = U.uCityGlow.value, p = U.uCamPos.value, L = U.uPowerL.value, n = U.uNight.value; return n > 0 && g.z > 1 ? .5 * n * n * Math.min(L.x, 1) * Math.exp(-((p.x - g.x) ** 2 + (p.z - g.y) ** 2) / (g.z * g.z * .5)) * Math.exp(-p.y / 1500) : 0; }

  // A knock to the pilot's head. Knocks add up, are squared so small ones stay small, and die away in real time.
  shake(amount) { this.trauma = Math.min(1, (this.trauma || 0) + Math.max(0, amount)); }
  jolt(c) {
    const now = performance.now() / 1000, dt = Math.min(.1, now - (this.joltAt || now)), k = this.shakeK ?? 1; this.joltAt = now; this.trauma = Math.max(0, (this.trauma || 0) - dt * 1.25);
    const a = (this.trauma * this.trauma + .05 * (this.rumble || 0)) * k; if (a < 1e-4) return; const t = now * 9, s = Math.sin, e = (this.eul ||= new THREE.Euler()); e.set(.024 * a * (s(t * 2.3) + .6 * s(t * 5.1 + 1)), .019 * a * (s(t * 1.9 + 2) + .6 * s(t * 4.7)), .034 * a * (s(t * 1.3 + 4) + .4 * s(t * 3.9)));
    c.quaternion.multiply((this.eq ||= new THREE.Quaternion()).setFromEuler(e));
  }
  render(dt, focus) { for (const _ of this.picture(dt, focus)); }
  // The first picture of a new place, drawn in small portions with time to breathe in between. A graphics card finishes its shaders only when it first draws with them, and one picture has eighty.
  async debut(dt, focus, say = () => {}) { let n = 0, all = 10; for (const o of [this.scene, this.fx, this.overlay]) { const M = new Set(); o.traverseVisible(m => m.material && M.add([m.material].flat()[0])); all += Math.ceil(M.size / 3); } for (const _ of this.picture(dt, focus, true)) { await this.idle(); say(Math.min(1, ++n / all)); } await this.idle(); }
  // Draws a few materials at a time into a corner of the picture, all others hidden.
  *parts(scene, cam, target) {
    const all = [], first = [], seen = new Set(); scene.traverseVisible(o => { if (!o.material) return; all.push([o, o.layers.mask]); const m = [o.material].flat()[0]; if (!seen.has(m) && o.layers.mask & 1) { seen.add(m); first.push(all.length - 1); } o.layers.mask = 0; });
    const s = this.r.shadowMap, auto = s.autoUpdate; s.autoUpdate = s.needsUpdate = false; target.viewport.set(0, 0, 16, 9);
    try { for (let i = 0; i < first.length; i += 3) { const now = first.slice(i, i + 3).map(k => all[k]); for (const [o, k] of now) o.layers.mask = k; this.r.setRenderTarget(target); this.r.render(scene, cam); for (const [o] of now) o.layers.mask = 0; yield; } } finally { for (const [o, k] of all) o.layers.mask = k; s.autoUpdate = auto; target.viewport.set(0, 0, target.width, target.height); }
  }
  // One picture, stage by stage.
  *picture(dt, focus, gently = false) {
    const r = this.r, c = this.camera, S = this.shared, level = (this.level ||= new THREE.Quaternion()).copy(c.quaternion); this.jolt(c); c.updateMatrixWorld(); c.updateProjectionMatrix(); const far = 180000 * Math.max(1, c.position.y / 6500); if (Math.abs(far - c.far) > 2000) { c.far = far; c.updateProjectionMatrix(); } U.uCamPos.value.copy(c.position); S.uNF.value.set(c.near, c.far); { const a = this.air?.cloud; U.uRainHere.value = this.rainHere || 0; this.pComp.u.uMist.value = (this.air?.mist || 0) + .8e-5 * U.uRainHere.value; U.uDeck.value = this.deck ? this.deck * (1 - THREE.MathUtils.smoothstep(c.position.y, a[0], a[1])) : 0; }   // above the clouds the sky is open again
    for (let i = 0; i < 4; i++) this.rays[i].set(i & 1 ? 1 : -1, i > 1 ? 1 : -1, .5).unproject(c).sub(c.position); { const f = this.rays[0].clone().add(this.rays[3]).multiplyScalar(.5).length(); this.rays.forEach(v => v.divideScalar(f)); }
    this.vp.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); if (this.frame === 0) this.prevVP.copy(this.vp);
    const w = this.clouds.u.uWind.value; w.x += this.wind[0] * dt; w.y += this.wind[1] * dt;
    const [nSky, nAir, nSea, nShade] = this.q.every, F = this.frame; this.atmo.update(c, F % nSky === 0, F % nAir === 0); if (this.envDirty || Math.abs(this.envAlt - c.position.y) > 1800 || ++this.envAge > 30 && (Math.abs(this.townAt() - this.townNow) > .05 || Math.abs(U.uDeck.value - this.envDeck) > .12)) this.updateEnv(); yield;
    { const f = this.bolt || 0; U.uBolt.value.set(1.3, 1.5, 2).multiplyScalar(f); this.scene.environmentIntensity = this.overlay.environmentIntensity = 1 + 1.6 * f; const s = this.clouds.sunAt(c.position); this.sunShade = this.sunShade === undefined || this.clouds.reset ? s : this.sunShade + (s - this.sunShade) * (1 - Math.exp(-dt * 3)); }   // lightning lights everything for an instant
    if (c.position.y < 16000 && F % nSea === 0) this.ocean.update(); if (F % nShade === 0 || this.shadeAt?.distanceToSquared(c.position) > 9e6) { this.clouds.shadowPass(); (this.shadeAt ||= new THREE.Vector3()).copy(c.position); } this.terrain.update(c, this.q.leaf || 320, this.q.detail);
    this.atmo.sunColor(c.position.y, U.uSunDir.value.y, this.sun.color); this.sun.intensity = U.uSunE.value * (this.sunShade ?? 1); if (U.uSunDir.value.y < -.02) { this.sun.color.setRGB(.55, .7, 1); this.sun.intensity = .05; } const f = focus || c.position; this.sun.target.position.copy(f); this.sun.position.copy(f).addScaledVector(U.uSunDir.value, 60); this.sun.target.updateMatrixWorld();
    const pit = this.overlay.visible && this.overlay.children.some(o => o.visible && !o.isLight && o !== this.sunIn.target); if (pit) { this.near.fov = c.fov; this.near.updateProjectionMatrix(); this.near.position.set(0, 0, 0); this.near.quaternion.copy(c.quaternion); this.near.updateMatrixWorld(); }
    yield; if (gently) yield* this.parts(this.scene, c, this.sceneRT);
    r.setRenderTarget(this.sceneRT); r.clear(true, true, false); if (pit) this.mask();
    const turns = this.q.every[1] > 1, sm = r.shadowMap; sm.autoUpdate = !turns; if (turns) sm.needsUpdate = F < 4 || F % 2 === 0; r.render(this.scene, c); if (turns) sm.needsUpdate = F < 4 || F % 2 === 1;   // the two shadow maps take turns on a small card
    yield;
    this.clouds.render(c, S.uDepth.value, this.W, this.H, this.prevVP); S.uCloud.value = this.clouds.color; S.uCloudD.value = this.clouds.depth; yield;
    const sp = U.uSunDir.value.clone().multiplyScalar(1e5).add(c.position).project(c), vis = sp.z < 1 && U.uSunDir.value.dot(c.getWorldDirection(new THREE.Vector3())) > 0; const su = this.pRays.u.uSun.value.set(sp.x * .5 + .5, sp.y * .5 + .5); this.pRays.u.uAsp.value = c.aspect; const edge = vis ? THREE.MathUtils.smoothstep(1.5 - Math.max(Math.abs(sp.x), Math.abs(sp.y)), 0, .6) : 0; if (edge > 0) this.pRays.render(r, this.raysRT);
    const k = this.pComp.u; k.uSteps.value = this.q.mirror | 0; if (U.uWet.value > 0) { const m = (this.mr ||= new THREE.Matrix4()).copy(c.matrixWorldInverse); m.elements[12] = m.elements[13] = m.elements[14] = 0; k.uVPr.value.multiplyMatrices(c.projectionMatrix, m); } k.uScene.value = this.sceneRT.texture; k.uRays.value = this.raysRT.texture; k.uRayAmt.value = this.look.rays * edge; this.pComp.render(r, this.compRT); yield; if (gently) yield* this.parts(this.fx, c, this.compRT);
    r.setRenderTarget(this.compRT); r.render(this.fx, c); yield;
    if (pit) { this.sunIn.color.copy(this.sun.color); this.sunIn.intensity = this.sun.intensity; this.sunIn.position.copy(U.uSunDir.value).multiplyScalar(6); if (gently) yield* this.parts(this.overlay, this.near, this.compRT); r.setRenderTarget(this.compRT); r.clearDepth(); r.render(this.overlay, this.near); }
    yield;
    let src = this.compRT; for (let i = 0; i < 6; i++) { const d = this.pDown.u; d.uT.value = src.texture; d.uPx.value.set(1 / src.width, 1 / src.height); d.uFirst.value = i === 0; this.pDown.render(r, this.bloom[i]); src = this.bloom[i]; }
    const L = this.pLum.u, a = this.lum[this.frame & 1], b = this.lum[(this.frame + 1) & 1]; L.uT.value = this.bloom[4].texture; L.uPrev.value = a.texture; L.uK.value = this.lumReset ? 1 : 1 - Math.exp(-dt * 1.4); this.lumReset = false; this.pLum.render(r, b);
    for (let i = 5; i > 0; i--) { this.pUp.u.uT.value = this.bloom[i].texture; this.pUp.u.uPx.value.set(1 / this.bloom[i].width, 1 / this.bloom[i].height); this.pUp.render(r, this.bloom[i - 1]); }
    yield;
    const p = this.pFinal.u, l = this.look; p.uT.value = this.compRT.texture; p.uBloom.value = this.bloom[0].texture; p.uLum.value = b.texture; p.uLook.value.set(l.exposure * this.bright, l.contrast, l.sat, l.vignette); p.uTint.value.copy(l.tint); p.uLift.value.copy(l.lift); p.uBloomK.value = l.bloom / 3; p.uEV.value.fromArray(l.ev || [.02, 60]); p.uPrevVP.value.copy(this.prevVP); p.uMB.value = this.noBlur ? 0 : this.q.mb; p.uFxP.value.w = Math.min(1, dt > 0 ? .011 / dt : 0); p.uSunV.value = edge; { const w = this.flow; p.uRainK.value.set((this.canopy || 0) * (this.noBlur ? .5 : 1), w ? w.x : .5, w ? w.y : .5, w ? Math.min(1.6, w.v) : 1); }
    this.pFinal.render(r, this.ldr); this.pFxaa.u.uT.value = this.ldr.texture; this.pFxaa.u.uPx.value.set(1 / this.W, 1 / this.H); this.pFxaa.render(r, this.fine); if (this.fine) { this.pGrow.u.uT.value = this.fine.texture; this.pGrow.render(r, null); }
    this.prevVP.copy(this.vp); this.frame++; r.info.reset(); c.quaternion.copy(level);
  }
}
