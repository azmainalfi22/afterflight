import * as THREE from 'three';
import { COMMON, ATMO, HEIGHT, CITY, LIGHTS, CLOUD_SHADOW } from './glsl.js';
import { Pass, U, rt, tier, defines } from './gpu.js';
import { span } from '../world/sizes.js';

export const WORLD = 40960, HN = 2048;
const phone = !!globalThis.matchMedia?.('(pointer: coarse)').matches;

// What grows where. Used by the ground and by the trees, so they always agree.
const BIOME = /* glsl */`
uniform sampler2D uNoise2D; uniform float uSnow, uWet;
float forestAt(vec2 xz, float h, float ny){
  vec3 r = regionUV(xz); if (r.z >= 0. && uReg[int(r.z)].z > .5){                  // city: parks, woods, and street trees where the map has gardens
    vec4 m = cityMap(xz); vec3 x = textureLod(uAuxTex, r.xy, 0.).rgb; float n = texture(uNoise2D, xz / 700.).g; if (m.a > .5 && (m.r > .12 || m.b > .3)) return 0.;
    return saturate(max(x.b, max(m.g * m.a, x.g * .8) * smoothstep(.42, .62, n) * .8) + (1. - x.r) * (1. - x.g) * smoothstep(.5, .62, texture(uNoise2D, xz / 1700. + .4).r * .6 + n * .4)) * smoothstep(2.4, 4., h); }
  float n = texture(uNoise2D, xz / 2300.).r * .6 + texture(uNoise2D, xz / 510.).g * .4;
  return smoothstep(.47, .58, n + smoothstep(.72, .9, ny) * .10 - .03) * smoothstep(5., 16., h) * smoothstep(uSnow * .92, uSnow * .62, h + (n - .5) * 700.) * smoothstep(.46, .62, ny);
}
`;

// Streets, parks, gardens and rooftops. Beyond the surveyed core the suburbs are
// drawn from land cover: small lots, roofs and trees on a loose street grid.
const CITY_GROUND = /* glsl */`
#ifdef LITE
#define LANES 1500.
#else
#define LANES 4200.
#endif
uniform vec4 uSuburb;                      // roof red, garden green, street brightness, haze of lights
uniform sampler2D uLaneTex; uniform float uLanes;   // 1 white middle lines, 2 yellow ones
float stripe(float x, float h, float w){ float q = max(h, w * .7); return (1. - smoothstep(q * .7, q * 1.3, abs(x))) * h / q; }
// How much water stands on level ground, 0 dry .. 1 a puddle. It collects in the low spots, and they are the last to dry.
float puddles(vec2 P, float dist){ float a = texture(uNoise2D, P / 23.).r * .55 + texture(uNoise2D, P / 71.).g * .45; return smoothstep(.80 - .36 * uWet, .92 - .36 * uWet, a + .06) * smoothstep(6000., 1500., dist); }
vec4 cityGround(vec3 W, vec2 P, float h, vec2 uv){
  vec4 nt = texture(uNormalTex, uv), m = cityMap(P); vec3 x = texture(uAuxTex, uv).rgb; float dist = length(uCamPos - W);
  vec3 N = vec3(nt.x * 2. - 1., 0., nt.y * 2. - 1.); N.y = sqrt(max(.02, 1. - dot(N.xz, N.xz))); vec3 V = (uCamPos - W) / dist;
  float water = m.a * smoothstep(.45, .55, m.b); if (water > .5 && h < 9.) discard;
  vec4 n0 = texture(uNoise2D, P / 1500.), n1 = texture(uNoise2D, P / 210.), n2 = texture(uNoise2D, P / 37.);
  vec4 n4 = texture(uNoise2D, P / 7.3); vec3 grass = mix(vec3(.062, .104, .024), vec3(.142, .152, .052), saturate(n0.g * .8 + n1.g * .5 - .3)) * mix(1., .72 + .56 * n4.g, smoothstep(1400., 300., length(uCamPos - W))), tree = mix(vec3(.014, .027, .009), vec3(.048, .068, .020), n2.b);
  // suburbs
  float ang = floor(n0.r * 5.) * .55; mat2 R = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)); vec2 q = R * P, bl = vec2(94., 212.), b = abs(fract(q / bl) - .5) * bl; float st = 1. - smoothstep(4., 6.5, min(bl.x * .5 - b.x, bl.y * .5 - b.y));
  vec2 lot = q / vec2(17., 26.), li = floor(lot), lf = fract(lot) - .5; float hh = hash12(li), px = fwidth(lot.x) + fwidth(lot.y), roofM = smoothstep(.36 + px, .30 - px, max(abs(lf.x), abs(lf.y))) * step(.16, hh);
  vec3 roof = mix(mix(vec3(.17), vec3(.36, .35, .33), fract(hh * 7.3)), vec3(.25, .098, .058), step(fract(hh * 13.7), uSuburb.x)); vec3 lotC = mix(mix(grass, tree, .45 + .3 * n2.b), vec3(.17, .16, .15), 1. - uSuburb.y);
  vec3 sub = mix(lotC, roof, roofM * saturate(1.4 - px)); sub = mix(sub, mix(lotC, roof, .42), smoothstep(.25, .8, px)); sub = mix(sub, vec3(.075), st * smoothstep(30000., 5000., dist)); float wild = 1. - x.r;
  vec3 alb = mix(sub, mix(grass, tree, smoothstep(.3, .6, n0.a + n1.g * .3)), saturate(wild * 1.2)); alb = mix(alb, grass, x.g * .9); alb = mix(alb, tree, x.b);
  // surveyed core
  vec3 yard = mix(mix(vec3(.16, .152, .142), vec3(.24, .23, .21), n1.r), mix(grass, tree, .5), smoothstep(.45, .7, n1.g + uSuburb.y * .35 - .12) * uSuburb.y); vec3 core = mix(yard, mix(grass * 1.1, tree, smoothstep(.45, .65, n1.g) * .6), smoothstep(.3, .7, m.g));
  float road = smoothstep(.34, .52, m.r), walk = smoothstep(.08, .3, m.r) * (1. - road); vec3 tar = vec3(.060, .061, .064) * (.8 + .4 * n2.r), line = vec3(0); float lines = 0., lampK = 0., lampP = 0., shine = 0., near = m.a * smoothstep(LANES, LANES * .62, dist);
  core = mix(core, vec3(.27, .26, .25), walk * .7);
  if (uLanes > 0. && near > 0.){           // lanes, kerbs and pavements, true to each street
    vec2 lu = (P - uCityBox.xy) / uCityBox.zw, sz = vec2(textureSize(uLaneTex, 0)); float g = floor(texelFetch(uLaneTex, ivec2(lu * sz), 0).g * 255. + .5), k = floor(g / 64.);
    if (k > 0.){ float r0 = texture(uLaneTex, lu).r, off = (r0 * 255. - 128.) * .1, a = (g - k * 64.) / 63. * PI; vec2 dl = vec2(texture(uLaneTex, lu + vec2(1. / sz.x, 0.)).r, texture(uLaneTex, lu + vec2(0., 1. / sz.y)).r) - r0; float slope = dot(dl * 25.5 * sz / uCityBox.zw, vec2(-sin(a), cos(a))), clean = smoothstep(.34, .16, abs(abs(slope) - 1.));   // where two roads meet the distance jumps: plain tar there
      float al = dot(P, vec2(cos(a), sin(a))), hw = k < 1.5 ? 5. : k < 2.5 ? 7.5 : 10.5, w = clamp(length(vec2(dFdx(P.x), dFdy(P.y))) + dist * .0004, .02, 3.), ao = abs(off), dash = smoothstep(.62, .60, fract(al / 9.)); vec4 n3 = texture(uNoise2D, vec2(al / 23., off / 7.));
      float mid = k > 2.5 ? stripe(ao - .22, .08, w) : stripe(off, .09, w) * (k > 1.5 ? 1. : dash), lane = (k > 1.5 ? stripe(ao - 3.6, .075, w) * dash : 0.) + (k > 2.5 ? stripe(ao - 7.1, .075, w) * dash : 0.) + (k > 1.5 ? stripe(ao - hw + .5, .07, w) : 0.);
      lines = saturate(mid + lane) * near * clean * (.55 + .45 * n3.r); line = mix(vec3(.62), vec3(.62, .43, .06), uLanes > 1.5 ? mid / max(mid + lane, .01) : 0.); float exact = smoothstep(hw + .2 + w, hw - w, ao);
      tar *= 1. - .16 * clean * smoothstep(.55, .1, abs(abs(mod(ao, 3.5) - 1.75) - .8)) + .3 * (n3.g - .5); vec2 sl = abs(fract(vec2(al, off) / 1.5) - .5); vec3 pave = vec3(.30, .29, .275) * (.85 + .3 * n3.b) * (1. - .2 * smoothstep(.46, .5, max(sl.x, sl.y)) * smoothstep(.3, .05, w)); core = mix(core, pave, near * smoothstep(hw + 2.6, hw + 2.2, ao)); core = mix(core, vec3(.42), near * clean * stripe(ao - hw - .15, .15, w) * .7); road = mix(road, mix(max(exact, road), exact, clean), near);
      float lz = (abs(fract(al / 34. + step(0., off) * .5) - .5) * 34.), lx = ao - hw + 1.; lampK = near; lampP = mix(.07 + .30 * exp(-lx * lx / 37.), 1.0 * exp(-(lz * lz + lx * lx * 1.3) / 48.) + .07, clean);
      if (uWet > 0. && uNight > 0.){           // wet tar draws every street lamp out into a long streak towards the eye
        vec2 A = vec2(cos(a), sin(a)), B = vec2(-A.y, A.x) * sign(slope + 1e-4), v2 = V.xz / max(length(V.xz), .02); float m = min(8. * length(V.xz) / max(V.y, .08), 15.); vec2 q = A * (fract((al - dot(A, v2) * m) / 34. + step(0., off) * .5) - .5) * 34. + B * (sign(off) * lx - dot(B, v2) * m); float s1 = dot(q, v2), s2 = dot(q, vec2(-v2.y, v2.x)), sd = max(1.1, dist * .0016); shine = exp(-s2 * s2 / (sd * sd)) * exp(-s1 * s1 / (m * m * .22 + 4.)) * .8 / sd * clean; } }
  }
  core = mix(core, tar, road); core = mix(core, line, lines * road); alb = mix(alb, core, m.a);
  float beach = smoothstep(4.2, 2.6, h) * smoothstep(.97, .995, N.y) * wild; alb = mix(alb, vec3(.44, .38, .27), beach * .8); float cliff = smoothstep(.86, .72, N.y) * wild; alb = mix(alb, vec3(.17, .145, .12), cliff);
  float pud = uWet > 0. ? puddles(P, dist) * smoothstep(.965, .995, N.y) : 0., hard = mix(st * (1. - wild) * .8 * mix(1., .15, smoothstep(1500., 7000., dist)), max(road, walk * .85), m.a), film = uWet * mix(.10, .52, hard) * (1. - lines * .4), wetK = max(film, pud * mix(.25, 1., hard)) * (1. - beach) * smoothstep(.80, .97, N.y); alb *= mix(1., mix(.62, .40, hard), uWet);
  N = normalize(N + vec3(n2.r - .5, 0., n2.g - .5) * .25 * exp(-dist / 3000.));
  float sh = terrainShadow(P) * cloudShadow(W) * cityShadow(W, vec3(0, 1, 0)), nl = saturate(dot(N, uSunDir)); vec3 sun = sunAtAlt(h) * sh, amb = mix(ambientSide() * .5, ambientUp(), N.y * .5 + .5) / (1. + .020 * roofMass(P, 1.) + .022 * roofMass(P, 3.));
  vec3 col = alb / PI * (sun * nl + amb) + alb * pointLights(W, N);
  if (water > .5){ vec3 Rf = reflect(-V, vec3(0, 1, 0)); float F = .02 + .98 * pow(1. - saturate(V.y), 5.); col = mix(vec3(.012, .026, .026) * (sun * uSunDir.y + amb) / PI * 3., skyMirror(Rf), F); wetK = 0.; }
  if (uNight > 0.){                        // sodium and LED street light, pooled at the lamps up close, a glow from afar
    vec2 g = P / 27.; vec2 gi = floor(g), gf = fract(g) - .5 - (hash22(gi) - .5) * .5; float gp = fwidth(g.x) + fwidth(g.y), pool = mix(exp(-dot(gf, gf) * 14.) * 1.7, .38, smoothstep(.2, 1., gp)); pool = mix(mix(pool, .2, m.a * .8), lampP, lampK); float hue = hash12(floor(P / 400.));
    vec3 lamp = mix(vec3(1., .56, .22), vec3(1., .84, .62), step(.45, hue)); float r = mix(st * uSuburb.z * (1. - wild) * (1. - x.g), smoothstep(.2, .7, m.r) * (.6 + .45 * smoothstep(.62, .95, m.r)), m.a); float nk = uNight * mix(uNight, 1., .3) * cityPower(P); col += lamp * (r * pool * (alb * 6.5 + .07) + shine * uWet * road * .65) * nk;   // it falls on the street, so tar, paint and pavement show in it
    float spark = step(.80 + .15 * wild, hash12(gi + 9.1)) * exp(-dot(gf, gf) * mix(520., 60., smoothstep(120., 1100., dist))); col += lamp.bgr * .0 + mix(lamp, vec3(1., .9, .75), .5) * mix(spark * 3., .055, smoothstep(.15, .8, gp)) * nk * (1. - x.g) * (1. - x.b) * mix(1. - wild * .97, .4, m.a); }
  return vec4(col, 1. - wetK);
}
`;

export class Terrain {
  constructor(renderer, scene) {
    this.clear = { value: Array.from({ length: 8 }, () => new THREE.Vector3()) };
    this.r = renderer; this.scene = scene; this.reg = [null, null];
    this.heightRT = rt(HN * 2, HN, { format: THREE.RedFormat, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.normal = rt(HN * 2, HN, { type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8 });
    this.aux = rt(HN * 2, HN, { type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
    this.shadow = rt(HN, HN / 2, { type: THREE.UnsignedByteType });
    U.uHeightTex.value = this.heightRT.texture; U.uNormalTex.value = this.normal.texture; U.uAuxTex.value = this.aux.texture; U.uTerrShadow.value = this.shadow.texture;
    this.pCopy = new Pass('uniform sampler2D uT; out vec4 o; void main(){ o = texture(uT, vUv); }', { uT: { value: null } });
    this.pNormal = new Pass(HEIGHT + /* glsl */`uniform float uSlot; out vec4 o; void main(){ ivec2 p = ivec2(gl_FragCoord.xy), A = ivec2(int(uSlot) * 2048, 0), B = A + ivec2(2047); float e = 2. * WORLD / HN;
      #define S(x, y) texelFetch(uHeightTex, clamp(p + ivec2(x, y), A, B), 0).r
      vec3 n = normalize(vec3(S(-1,0) - S(1,0), e, S(0,-1) - S(0,1))); float c = (S(-1,0) + S(1,0) + S(0,-1) + S(0,1)) * .25 - S(0,0); o = vec4(n.x * .5 + .5, n.z * .5 + .5, saturate(c / 14. + .5), 1.); }`, { uSlot: { value: 0 } });
    this.pShadow = new Pass(HEIGHT + /* glsl */`uniform float uSlot; out vec4 o; void main(){ vec2 xz = (vec2(gl_FragCoord.x - uSlot * 1024., gl_FragCoord.y) / 1024. - .5) * WORLD + uReg[int(uSlot)].xy; float h = max(heightAt(xz), 0.) + 6.; vec3 s = uSunDir; float t = 25., v = 1.; vec2 d = s.xz; float sy = max(s.y, .004);
      for (int i = 0; i < 90; i++){ float y = h + sy * t; if (y > 2560.) break; float g = heightAt(xz + d * t); v = min(v, saturate(.5 + (y - g) / (t * .018 + 3.))); if (v <= 0.) break; t += max(22., (y - g) * .55 + t * .014); } o = vec4(v, 0, 0, 1); }`, { uSlot: { value: 0 } });
    this.strip = 0; this.strips = []; this.lit = ['', '']; this.soft = false;                 // soft: the strips of a new light are spread over the next frames
  }
  into(pass, target, x, y, w, h) { target.viewport.set(x, y, w, h); target.scissor.set(x, y, w, h); target.scissorTest = true; pass.render(this.r, target); }

  // data: { H: Float32Array, aux: Uint8Array RGBA } at 2048 square, city: bool
  setRegion(slot, x, z, data, city) {
    this.reg[slot] = { x, z, H: data.H, city, span: data.span || span(data.H, HN) }; U.uReg.value[slot].set(x, z, city ? 1 : 0, 0);
    const n = Math.sqrt(data.aux.length / 4), a = new THREE.DataTexture(data.H, HN, HN, THREE.RedFormat, THREE.FloatType), b = new THREE.DataTexture(data.aux, n, n, THREE.RGBAFormat); b.minFilter = b.magFilter = THREE.LinearFilter; a.needsUpdate = b.needsUpdate = true; const u = this.pCopy.u.uT;
    u.value = a; this.into(this.pCopy, this.heightRT, slot * HN, 0, HN, HN); u.value = b; this.into(this.pCopy, this.aux, slot * HN, 0, HN, HN); u.value = null; a.dispose(); b.dispose();
    this.pNormal.u.uSlot.value = slot; this.into(this.pNormal, this.normal, slot * HN, 0, HN, HN); if (!this.mesh) this.build(); this.relight();
  }
  // Light on the relief, traced for the whole map: too much for one frame of a small graphics card. So it is done in strips, and not at all where the sun and the land are the same as last time.
  relight() { const L = U.uSunDir.value; for (const s of [0, 1]) if (this.reg[s]) { const k = L.toArray().map(v => v.toFixed(5)).join() + this.reg[s].x + ',' + this.reg[s].z; if (this.lit[s] === k) continue; this.lit[s] = k; this.strips = this.strips.filter(q => q[0] !== s); for (let i = 0; i < 16; i++) this.strips.push([s, i]); } if (!this.soft) this.relit(99); }
  relit(n) { while (n-- > 0 && this.strips.length) { const [s, i] = this.strips.shift(); this.pShadow.u.uSlot.value = s; this.into(this.pShadow, this.shadow, s * HN / 2, i * HN / 32, HN / 2, HN / 32); } }
  // The same work spread over 16 frames, for when the sun is moving.
  relightStep() { const k = this.strip++ & 15, s = k >> 3, y = (k & 7) * HN / 16; this.lit[s] = ''; if (this.reg[s]) { this.pShadow.u.uSlot.value = s; this.into(this.pShadow, this.shadow, s * HN / 2, y, HN / 2, HN / 16); } }

  height(x, z) {
    for (let s = 0; s < 2; s++) {
      const r = this.reg[s]; if (!r) continue; const u = ((x - r.x) / WORLD + .5) * HN - .5, v = ((z - r.z) / WORLD + .5) * HN - .5, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i > HN - 2 || j > HN - 2) continue;
      const f = u - i, g = v - j, H = r.H, k = j * HN + i; return (H[k] * (1 - f) + H[k + 1] * f) * (1 - g) + (H[k + HN] * (1 - f) + H[k + HN + 1] * f) * g;
    }
    return -198;
  }
  ground(x, z) { return Math.max(0, this.height(x, z)); }

  build() {
    const G = tier.lite || phone ? 24 : 32, g = new THREE.InstancedBufferGeometry(), p = [], idx = [];
    for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) p.push(i, 0, j);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const a = j * (G + 1) + i, b = a + 1, c = a + G + 1, d = c + 1; if ((i + j) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b); }
    // Skirts: every patch hangs a curtain from its rim, so no pixel-wide gap opens between two levels of detail.
    const rim = []; for (let i = 0; i < G; i++) rim.push(i); for (let j = 0; j < G; j++) rim.push(j * (G + 1) + G); for (let i = G; i > 0; i--) rim.push(G * (G + 1) + i); for (let j = G; j > 0; j--) rim.push(j * (G + 1));
    const base = p.length / 3; for (const v of rim) p.push(p[v * 3], 1, p[v * 3 + 2]); rim.forEach((a, i) => { const n = (i + 1) % rim.length, b = rim[n], c = base + i, d = base + n; idx.push(a, b, c, b, d, c, a, c, b, b, c, d); });
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx);
    this.inst = new THREE.InstancedBufferAttribute(new Float32Array(900 * 4), 4); this.inst.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aNode', this.inst); this.geo = g;
    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, defines: defines(), uniforms: { ...U, uSuburb: { value: new THREE.Vector4(.5, .5, .5, .5) }, uMorph: { value: .8 } },
      vertexShader: COMMON + HEIGHT + /* glsl */`in vec4 aNode; uniform float uMorph; centroid out vec3 vW; centroid out vec2 vP; centroid out float vH;   // centroid: an edge pixel must not read past the ridge line
        void main(){ float cell = aNode.z / ${G}.; vec2 g = position.xz, xz = aNode.xy + g * cell; float d = length(vec3(xz.x - uCamPos.x, max(0., uCamPos.y - 2600.), xz.y - uCamPos.z)), k = smoothstep(aNode.w * uMorph, aNode.w * .985, d);
          xz -= fract(g * .5) * 2. * cell * k; float h = heightAt(xz); vP = xz; vH = h; vec2 e = xz - uCamPos.xz; vW = vec3(xz.x, h - dot(e, e) * EARTH_K - position.y * cell * 1.5, xz.y); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
      fragmentShader: COMMON + ATMO + HEIGHT + CITY + LIGHTS + CLOUD_SHADOW + BIOME + CITY_GROUND + /* glsl */`centroid in vec3 vW; centroid in vec2 vP; centroid in float vH; out vec4 o;
        void main(){
          vec3 rg = regionUV(vP); if (rg.z < 0.) discard; vec2 uv = rg.xy; if (uReg[int(rg.z)].z > .5){ o = cityGround(vW, vP, vH, uv); return; } vec4 nt = texture(uNormalTex, uv); vec3 N = vec3(nt.x * 2. - 1., 0., nt.y * 2. - 1.); N.y = sqrt(max(.02, 1. - dot(N.xz, N.xz))); float ny = N.y;
          vec3 ax = texture(uAuxTex, uv).rgb; float dist = length(uCamPos - vW), nearF = exp(-dist / 5200.);
          vec4 n0 = texture(uNoise2D, vP / 1900.), n1 = texture(uNoise2D, vP / 233.), n2 = texture(uNoise2D, vP / 31.), nw = texture(uNoise2D, vec2(vP.x + vP.y * .3, vH * 2.2) / 610.);
          float m = n0.r * .5 + n1.r * .3 + n2.r * .2, cav = (nt.z - .5) * 2.;
          // detail relief, finer than the height map can carry
          float dA = n1.a * .7 + n2.g * .4; vec2 e = vec2(6., 0.); float dX = texture(uNoise2D, (vP + e) / 233.).a * .7 - n1.a * .7, dZ = texture(uNoise2D, (vP + e.yx) / 233.).a * .7 - n1.a * .7;
          float steep = 1. - smoothstep(.50, .70, ny + (n1.g - .5) * .18 + (n0.g - .5) * .16);
          N = normalize(N - vec3(dX, 0., dZ) * (1.1 + 1.6 * steep) * mix(.45, 1., nearF)); N = normalize(N + vec3(n2.r - .5, 0., n2.g - .5) * .5 * nearF);
          vec3 grass = mix(vec3(.052, .078, .020), vec3(.105, .108, .036), saturate(n0.g * 1.3 - .25)); grass = mix(grass, vec3(.150, .128, .060), smoothstep(.45, .8, n0.a) * .55 * (1. - ax.r));
          #ifdef LITE                       // the one side a slope shows most, not a blend of three
          vec2 fc = abs(N.y) > .62 ? vP : abs(N.x) > abs(N.z) ? vW.zy : vW.xy; vec4 ra = texture(uNoise2D, fc / 97.), rb = texture(uNoise2D, fc / 23.);
          #else
          vec3 tw = pow(abs(N), vec3(4.)); tw /= tw.x + tw.y + tw.z; vec4 ra = texture(uNoise2D, vW.zy / 97.) * tw.x + texture(uNoise2D, vP / 97.) * tw.y + texture(uNoise2D, vW.xy / 97.) * tw.z, rb = texture(uNoise2D, vW.zy / 23.) * tw.x + texture(uNoise2D, vP / 23.) * tw.y + texture(uNoise2D, vW.xy / 23.) * tw.z;
          #endif
          N = normalize(N + (vec3(ra.r, ra.g, rb.r) - .5) * steep * .9 + (vec3(rb.g, rb.b, rb.a) - .5) * steep * .7 * nearF);
          float strata = texture(uNoise2D, vec2(n0.r * .6, (vH + n0.g * 130.) / 260.)).g; vec3 rock = mix(vec3(.088, .078, .070), vec3(.215, .182, .150), saturate(strata * .9 + (nw.a - .5) * .5)); rock *= (.55 + .55 * ra.a) * (.7 + .6 * rb.b);
          vec3 soil = vec3(.150, .108, .070); vec3 alb = mix(grass, soil, smoothstep(.55, .9, ax.g + n1.g * .35 - .15) * .5); alb = mix(alb, rock, steep);
          alb = mix(alb, rock * 1.1, smoothstep(uSnow * .60, uSnow * .92, vH + (m - .5) * 500.) * .85);
          float fo = forestAt(vP, vH, ny); float can = texture(uNoise2D, vP / 74.).b * .6 + texture(uNoise2D, vP / 29.).b * .4; vec3 tree = mix(vec3(.010, .021, .006), vec3(.043, .064, .018), can * can * 1.25) * mix(.8, 1.25, n0.g);
          alb = mix(alb, tree, fo); N = normalize(mix(N, N + vec3(dFdx(can), 0., dFdy(can)) * 0., fo));
          float cx = texture(uNoise2D, (vP + vec2(5., 0.)) / 74.).b - texture(uNoise2D, vP / 74.).b, cz = texture(uNoise2D, (vP + vec2(0., 5.)) / 74.).b - texture(uNoise2D, vP / 74.).b; N = normalize(N - vec3(cx, 0., cz) * 2.3 * fo);
          float beach = smoothstep(7.5, 2.5, vH + (n1.r - .5) * 6.) * smoothstep(.86, .95, ny); vec3 sand = mix(vec3(.46, .39, .27), vec3(.20, .16, .11), smoothstep(1.3, .1, vH)); alb = mix(alb, sand, beach);
          float riv = smoothstep(.70, .86, ax.r) * smoothstep(.8, .95, ny) * step(4., vH); alb = mix(alb, vec3(.19, .17, .14), riv * .5 * (1. - fo * .5));
          float snow = smoothstep(uSnow - 90., uSnow + 160., vH + (m - .5) * 640. - cav * -90.) * smoothstep(.52, .72, ny + (n1.r - .5) * .22); alb = mix(alb, vec3(.80, .83, .88), snow);
          alb *= mix(1., .55, uWet * (1. - snow));
          float ao = mix(ax.b, 1., .15) * (1. - saturate(cav) * .35) * mix(1., .72 + .28 * can, fo);
          float sh = terrainShadow(vP) * cloudShadow(vW); vec3 L = uSunDir, V = normalize(uCamPos - vW); float nl = saturate(dot(N, L)); vec3 sun = sunAtAlt(vH) * sh;
          vec3 E = sun * nl + mix(ambientSide() * .62, ambientUp(), N.y * .5 + .5) * ao + sunAtAlt(0.) * max(L.y, 0.) * vec3(.05, .055, .035) * ao;
          vec3 col = alb / PI * E; col += tree * fo * sun * pow(saturate(dot(V, -L) * .5 + .5), 4.) * .16;
          float gl = mix(mix(60., 14., snow), 90., uWet), sp = pow(saturate(dot(N, normalize(L + V))), gl) * (gl + 8.) / 25. * mix(mix(.010, .05, snow), .06, uWet * (1. - snow)); col += sun * nl * sp;
          col += alb * pointLights(vW, N); o = vec4(col, 1.);
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.material); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; /* after houses and jets: what they hide is not worked out at all */ this.scene.add(this.mesh); this.makeTrees();
  }

  update(camera, leaf = 320, detail = 2.6) { if (this.strips.length) this.relit(4);
    const n = [], a = this.inst.array, c = camera.position, fr = (this.fr ||= new THREE.Frustum()), m = (this.mm ||= new THREE.Matrix4()), box = (this.box ||= new THREE.Box3()); fr.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); let k = 0;
    const go = (x, z, s) => {
      const dx = Math.max(x - c.x, 0, c.x - x - s), dz = Math.max(z - c.z, 0, c.z - z - s), far = (Math.hypot(dx, dz) + s) ** 2 * 7.86e-8, n = WORLD / s, w = Math.round((z - ox.z) / s) * n + Math.round((x - ox.x) / s), Q = L[7 - Math.log2(n)], lo = Q[0][w], hi = Q[1][w];
      if (hi < -7) return;                                     // the bottom of the sea: the water over it lets nothing through
      box.min.set(x, lo - 40 - far, z); box.max.set(x + s, hi + 40, z + s); if (!fr.intersectsBox(box)) return;
      const d = Math.hypot(dx, dz, Math.max(0, c.y - 2600)); /* flat ground needs no fine mesh */ if (s > leaf && d < s * detail && !(hi - lo < s * .004 && d > s * .4)) { const h = s / 2; go(x, z, h); go(x + h, z, h); go(x, z + h, h); go(x + h, z + h, h); return; }
      if (k < 900) { a[k * 4] = x; a[k * 4 + 1] = z; a[k * 4 + 2] = s; a[k * 4 + 3] = s * 2 * detail; k++; }
    };
    let L = null; const base = leaf, ox = this.ox ||= { x: 0, z: 0 }, S = WORLD / 4; for (const g of this.reg) if (g && (L = g.span) && (leaf = g.city ? Math.max(640, base) : base) && ((ox.x = g.x - WORLD / 2), (ox.z = g.z - WORLD / 2), true)) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) go(g.x + (i - 2) * S, g.z + (j - 2) * S, S);
    this.material.uniforms.uMorph.value = Math.min(.95, (detail + 1.4143) / (2 * detail));   // a patch may only start to blend beyond its farthest finer neighbour
    this.geo.instanceCount = k; this.inst.needsUpdate = true; this.nodes = k; this.plant(camera, fr);
  }

  // Trees place themselves on the GPU: a grid that follows the camera, planted
  // wherever the ground shader says there is forest.
  makeTrees() {
    const make = (n, step, r0, r1, detail) => {
      // One mesh, two silhouettes: tiers of drooping boughs for the mountains, a loose crown for the city.
      const seg = detail ? 8 : 5, tiers = detail ? 5 : 2, P = [], Rn = [], I = []; const put = (t, r, a, k) => { P.push(Math.cos(a) * r, t, Math.sin(a) * r); const q = Math.sqrt(Math.max(.02, 1 - (2 * t - 1) ** 2)) * .52 * (.8 + .35 * k); Rn.push(Math.cos(a) * q, t * .62 + .1, Math.sin(a) * q); };
      for (let i = 0; i < tiers; i++) { const t0 = .1 + i / tiers * .86, t1 = Math.min(1, t0 + 1.55 / tiers), r = .30 * (1 - i / tiers * .82), v = P.length / 3; put(t1, 0, 0, .5); for (let j = 0; j < seg; j++) { const k = (j * 7 + i * 3) % 5 / 4; put(t0 - .035 * k, r * (.72 + .42 * k), (j + i * .5) / seg * 6.2832, k); } for (let j = 0; j < seg; j++) I.push(v, v + 1 + (j + 1) % seg, v + 1 + j); }
      const g = new THREE.InstancedBufferGeometry(); g.setIndex(I); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aRound', new THREE.Float32BufferAttribute(Rn, 3)); g.instanceCount = 0;
      // The grid is cut into blocks of ten by ten; only blocks in view are sent to the GPU.
      const B = 10, all = [], cell = new THREE.InstancedBufferAttribute(new Float32Array(n * n * 2), 2); cell.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aCell', cell);
      for (let y = 0; y < n; y += B) for (let x = 0; x < n; x += B) { const c = new Float32Array(B * B * 2); for (let i = 0; i < B * B; i++) { c[i * 2] = x + i % B - n / 2; c[i * 2 + 1] = y + (i / B | 0) - n / 2; } all.push({ c, x: x + B / 2 - n / 2, z: y + B / 2 - n / 2 }); }
      const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...U, uClear: this.clear, uGrid: { value: new THREE.Vector4(n, step, r0, r1) } },
        vertexShader: COMMON + HEIGHT + CITY + BIOME + /* glsl */`in vec3 aRound; in vec2 aCell; uniform vec4 uGrid; uniform vec3 uClear[8]; out vec3 vN, vW; out float vR, vY; void main(){ vec2 c = floor(uCamPos.xz / uGrid.y) + aCell; vec2 h2 = hash22(mod(c, 4096.)), xz = (c + .5 + (h2 - .5) * .95) * uGrid.y; float d = length(vec3(xz.x, uCamPos.y, xz.y) - uCamPos);
          gl_Position = vec4(2., 2., 2., 1.); vN = vec3(0); vW = vec3(0); vR = 0.; vY = 0.; if (d < uGrid.z || d > uGrid.w) return; for (int i = 0; i < 8; i++) if (distance(xz, uClear[i].xy) < uClear[i].z) return;
          float h = heightAt(xz); if (h < 5.) return; vec4 nt = textureLod(uNormalTex, regionUV(xz).xy, 0.); float ny = sqrt(max(0., 1. - pow(nt.x * 2. - 1., 2.) - pow(nt.y * 2. - 1., 2.))); float f = forestAt(xz, h, ny), r = hash12(mod(c, 4096.) + 7.3); if (f < r * .9 + .06) return;
          vec3 rg = regionUV(xz); float town = rg.z >= 0. ? uReg[int(rg.z)].z : 0., q = hash12(mod(c, 4096.) + 3.1), s = mix(13. + 15. * q * q + 6. * f, 6.5 + 5. * q, town) * (1. - smoothstep(uGrid.w * .82, uGrid.w, d)) * (1. - smoothstep(3000., 3800., uCamPos.y - h)) * sqrt(uGrid.y / 13.); float a = r * 6.283; mat2 R = mat2(cos(a), sin(a), -sin(a), cos(a)); vec3 p = mix(position, aRound, town); p.xz = R * p.xz * (.85 + .4 * r); vec3 w = vec3(xz.x, h - .6, xz.y) + p * s; vec2 e = w.xz - uCamPos.xz; w.y -= dot(e, e) * EARTH_K;
          vN = normalize(vec3(p.x, .28 + (p.y - .5) * town, p.z) + 1e-4); vW = w; vR = hash12(mod(c, 4096.) + 1.7) + town * 2.; vY = mix(position.y, smoothstep(.0, .28, length(position.xz)) * .75 + position.y * .25, .5); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
        fragmentShader: COMMON + ATMO + HEIGHT + CLOUD_SHADOW + /* glsl */`in vec3 vN, vW; in float vR, vY; out vec4 o; uniform float uWet; uniform sampler2D uNoise2D; void main(){ vec3 N = normalize(vN), L = uSunDir, V = normalize(uCamPos - vW); bool town = vR > 1.5; float k = fract(vR), tall = 1.; if (length(uCamPos - vW) < 900.){ vec4 lf = texture(uNoise2D, (vW.xz + vW.y * vec2(.83, -.61)) / 5.7), l2 = texture(uNoise2D, (vW.zx + vW.y * vec2(.47, .93)) / 2.3); if (town && abs(dot(N, V)) < .5 && lf.r + l2.g < 1.02) discard; N = normalize(N + (vec3(lf.r, l2.r, lf.g) - .5) * 2.2); tall = .4 + 1.2 * l2.g; } vec3 alb = (town ? mix(vec3(.030, .058, .013), vec3(.078, .112, .030), k) : mix(vec3(.013, .026, .012), vec3(.034, .050, .019), k)) * tall * mix(.35, 1.25, vY) * mix(1., .7, uWet); float sh = terrainShadow(vW.xz) * cloudShadow(vW);
          float nl = saturate(dot(N, L) * .75 + .25); vec3 sun = sunAtAlt(vW.y) * sh; vec3 c = alb / PI * (sun * nl + ambientUp() * mix(.25, 1., vY)); c += alb * sun * pow(saturate(dot(V, -L)), 3.) * vY * .25; o = vec4(c, 1.); }` });
      mat.side = THREE.DoubleSide; const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.userData = { all, cell, step, r0, r1, half: (B / 2 + .5) * step }; this.scene.add(mesh); return mesh;
    };
    this.trees = [make(150, 9.5, 0, 700, 1), make(230, 15, 680, 1700, 0)]; this.setTrees(this.level);
  }
  plant(camera, fr) {
    const p = camera.position, box = this.box;
    for (const m of this.trees) {
      if (!m.visible) continue; const { all, cell, step, r0, r1, half } = m.userData, ox = Math.floor(p.x / step), oz = Math.floor(p.z / step), a = cell.array, reach = half * 1.42; let k = 0;
      if (p.y < 6500) for (const b of all) {
        const x = (ox + b.x) * step, z = (oz + b.z) * step, d = Math.hypot(x - p.x, z - p.z); if (d - reach > r1 || d + reach < r0) continue;
        const h = this.height(x, z); if (p.y - h > 3900 + half * 3 || h < -half * 3) continue; box.min.set(x - half, h - half * 3, z - half); box.max.set(x + half, h + half * 3 + 40, z + half); if (!fr.intersectsBox(box)) continue;
        a.set(b.c, k); k += b.c.length;
      }
      m.geometry.instanceCount = k / 2; if (k) { cell.clearUpdateRanges(); cell.addUpdateRange(0, k); cell.needsUpdate = true; }
    }
  }
  // Circles (world metres) where a stadium or a monument stands and no tree may grow.
  clearings(list) { this.clear.value.forEach((v, i) => { const c = list[i]; c ? v.set(c.x, c.z, c.r) : v.set(0, 0, 0); }); }
  setTrees(level = 2) { this.level = level; if (!this.trees) return; this.trees[0].visible = level > 0; this.trees[1].visible = level > 1; }
}
