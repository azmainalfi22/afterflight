import * as THREE from 'three';
import { COMMON, ATMO, HEIGHT, CITY, LIGHTS, CLOUD_SHADOW } from '../engine/glsl.js';
import { U, defines } from '../engine/gpu.js';
import { SIZES } from './sizes.js';

const phone = !!globalThis.matchMedia?.('(pointer: coarse)').matches;

const VERT = COMMON + /* glsl */`
in float aRun; in vec4 aTag; centroid out vec3 vW, vL; flat out vec3 vN; flat out vec4 vT; centroid out float vU;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.); float st = floor(aTag.w / 256.), lo = aTag.w - st * 256.; bool roof = lo > 127.5; float a = aTag.z / 10430.;
  vN = !roof ? vec3(cos(a), 0., sin(a)) : st == 7. || st == 10. ? normalize(vec3(cos(a) * .62, 1., sin(a) * .62)) : vec3(0., 1., 0.); vU = aRun; vT = vec4(aTag.x * .1, aTag.y * .1, st, roof ? lo - 128. : lo); vL = w.xyz; vec2 e = w.xz - uCamPos.xz; w.y -= dot(e, e) * EARTH_K; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = COMMON + ATMO + HEIGHT + CITY + LIGHTS + CLOUD_SHADOW + /* glsl */`
centroid in vec3 vW, vL; flat in vec3 vN; flat in vec4 vT; centroid in float vU; out vec4 o; uniform sampler2D uNoise2D; uniform float uWet; uniform vec4 uTone;   // red roofs, brick, warmth, lit share
float box(float x, float w, float px){ return smoothstep(w + px, w - px, abs(x)); }
vec3 hsv(vec3 c){ return c.z * mix(vec3(1), saturate(abs(fract(c.xxx + vec3(1., .667, .333)) * 6. - 3.) - 1.), c.y); }
// Facades are drawn, not modelled: every wall holds a whole number of bays and floors. Near the eye each window gets a
// reveal, a frame, blinds and a room behind it; with distance all of it melts into its average.
void main(){
  float wetK = 0., st = vT.z, seed = vT.w, top = vT.x, foot = vT.y, y = vL.y - foot, H = top - foot, dist = length(uCamPos - vW), r1 = fract(seed * .7548), r2 = fract(seed * .5698), r3 = fract(seed * .3247 + .13), ao, glass = 0.; vec3 V = (uCamPos - vW) / dist, N = vN, alb, glow = vec3(0);
  bool roof = N.y > .5, back = !gl_FrontFacing && !roof; if (back) N = -N; vec4 n1 = texture(uNoise2D, vL.xz / 61.);
  float shade = terrainShadow(vL.xz) * cloudShadow(vW) * cityShadow(vL, N), nk = uNight > 0. ? uNight * mix(uNight, 1., .3) * cityPower(vL.xz) : 0.;
  vec3 brick = mix(vec3(.21, .095, .062), vec3(.30, .19, .13), r1), stone = mix(vec3(.42, .37, .29), vec3(.34, .335, .33), r2), paint = r1 < .3 ? vec3(.60, .57, .50) : r1 < .45 ? vec3(.42, .49, .53) : r1 < .58 ? vec3(.55, .41, .35) : r1 < .7 ? vec3(.50, .52, .41) : r1 < .84 ? vec3(.60, .53, .37) : vec3(.38, .39, .41);
  float bal = step(.5, 1. - st) * step(26., H) * step(.55, r2); vec3 wall = r3 < uTone.y && bal < .5 ? brick : r3 < uTone.y + .3 ? stone : paint; if (st == 1.) wall = mix(stone, paint, r1) * .9; if (st == 2. || st == 9.) wall = mix(vec3(.17, .175, .18), vec3(.33, .335, .34), st == 9. ? r2 : r2 * .3); if (st == 3.) wall = mix(vec3(.42, .43, .42), vec3(.30, .33, .36), r2); if (st == 4.) wall = vec3(.12, .10, .08); if (st == 5.) wall = mix(vec3(.2), vec3(.36), r2); if (st == 6.) wall = vec3(.33, .32, .30); if (st == 8.) wall = wall * 1.08 + .015; if (st == 10.) wall = mix(vec3(.15, .092, .055), vec3(.21, .16, .12), r1);
  if (roof){
    float px = fwidth(vL.x) + fwidth(vL.z); vec4 n2 = texture(uNoise2D, vL.xz / 11.); ao = .94;
    if (st == 7.){                         // tiles: courses along the eaves, ribs down the slope
      vec2 d = normalize(N.xz); float u = dot(vL.xz, vec2(-d.y, d.x)), k = smoothstep(.35, .08, px); alb = r2 < uTone.x ? mix(vec3(.27, .094, .052), vec3(.20, .085, .055), r1) : r3 < .5 ? mix(vec3(.085, .088, .095), vec3(.17, .165, .16), r1) : mix(vec3(.19, .13, .095), vec3(.30, .29, .27), r1);
      alb *= (.8 + .4 * n2.r) * (1. - .30 * k * smoothstep(.55, .95, fract(vL.y / .21))) * (1. - .22 * k * smoothstep(.6, 1., abs(fract(u / .3) - .5) * 2.));
    } else if (st == 6.) alb = vec3(.075); else if (st == 4.) alb = vec3(.20, .17, .14) * (.7 + .6 * n1.r); else if (st > 7.) alb = wall * (.85 + .3 * n2.r);
    else {                                 // felt, gravel, membrane: seams, patches and stains
      alb = r1 < .34 ? vec3(.40, .395, .38) : r1 < .62 ? vec3(.22, .215, .205) : r1 < .82 ? vec3(.105, .103, .10) : vec3(.30, .265, .22); alb *= (.72 + .5 * n1.g) * (.86 + .28 * n2.g); alb = mix(alb, vec3(.09), smoothstep(.62, .75, n1.b + n2.r * .25) * .45);
      vec2 g = vL.xz / 3.4, e = abs(fract(g) - .5); alb *= 1. - .16 * smoothstep(.485, .5, max(e.x, e.y)) * smoothstep(.12, .03, px);
      vec2 g2 = vL.xz / 8.5, gi = floor(g2), gf = fract(g2) - .5; float h = hash12(gi + seed), p2 = px / 8.5, u = step(.72, h) * step(16., H) * smoothstep(1500., 2600., dist) * (1. - smoothstep(.2, .7, p2)); alb = mix(alb, vec3(.26) * (.5 + h * .7), u * box(gf.x, .24, p2) * box(gf.y, .3, p2));
    }
    if (uWet > 0. && N.y > .98){ float a = texture(uNoise2D, vL.xz / 19. + seed).r * .6 + n1.g * .4; wetK = max(uWet * .5, smoothstep(.78 - .34 * uWet, .88 - .34 * uWet, a + .06)) * smoothstep(7000., 2500., dist); }   // flat roofs hold water in their low corners
  } else if (back || st > 2. && st != 3.){ // parapets from inside, plant rooms, machinery, tanks, piers, decks
    vec3 T = vec3(-N.z, 0., N.x); float u = dot(vL, T), px = fwidth(u) + fwidth(y); alb = (back ? wall * .8 + .02 : wall) * (.8 + .35 * texture(uNoise2D, vec2(u / 9., y / 30.)).r); ao = back ? .7 : .85;
    if (st == 9. || st == 5.) alb *= 1. - .45 * smoothstep(.3, .5, abs(fract(y / .42) - .5)) * smoothstep(.3, .08, px); if (st == 10.) alb *= (1. - .3 * smoothstep(.4, .5, abs(fract(u / .4) - .5)) * smoothstep(.3, .08, px)) * (1. - .5 * step(.9, fract(y / 1.1)));
  } else {
    vec3 T = vec3(-N.z, 0., N.x); float run = dot(vL, T), P0 = H > 15. ? 1.5 : .8, shop = H > 14. && st < 3. ? 4.6 : 0., body = max(2., H - P0 - shop), yb = y - shop;
    float pier = step(st, 1.5) * step(34., H) * step(r2, .3), fh = st == 1. ? 3.8 : st == 2. ? 4.1 : st == 3. ? 6. : 3.4, ww = st == 1. ? 3.2 : st == 2. ? 1.6 + r2 : st == 3. ? 7. : bal > .5 ? 4.2 : 2.7 + r1 * 1.2; fh = body / max(1., floor(body / fh + .5));
    float wx = .24 + .1 * r2, wy = .28 + .05 * r1, rec = .3; vec3 span = wall; if (st == 1.){ wx = .47; wy = .30; rec = .18; } if (st == 2.){ wx = .475; wy = .47; rec = .05; } if (st == 3.){ wx = .3; wy = .1; rec = .1; } if (pier > .5){ wx = .29; wy = .33; rec = .4; }
    vec2 sz = vec2(ww, fh), q = vec2(vU, yb / fh), i = floor(q), f = fract(q) - .5, px = fwidth(q) * .75; float pm = max(px.x, px.y), far = smoothstep(.3, 1.1, pm), nr = smoothstep(.17, .06, pm), hw = hash12(i + seed * 3.7), h2 = fract(hw * 7.13), h3 = fract(hw * 31.7), above = step(0., yb) * step(yb, body);
    float low = step(H, 13.) * step(st, .5), blank = max(step(.66, hash12(vec2(floor(N.x * 40.), seed))), step(.86, h2)) * low; blank = mix(blank, .4 * low, far);
    if (pier > .5) span = mix(wall, vec3(.075, .073, .07), box(f.x, wx, px.x) * (1. - far) + far * .55);
    float open = mix(box(f.x, wx, px.x) * box(f.y, wy, px.y), wx * wy * 4., far) * (1. - blank) * above, vn = max(dot(V, N), .1); vec2 vt = vec2(dot(V, T), V.y) / vn;
    alb = mix(span, wall, 1. - pier) * (.80 + .22 * n1.r + .22 * texture(uNoise2D, vec2(run / 6., y / 70.)).g); vec3 tint = r1 < .34 ? vec3(.62, .80, .92) : r1 < .6 ? vec3(.70, .90, .84) : r1 < .8 ? vec3(.86, .80, .70) : vec3(.86); vec3 inside = vec3(.022, .027, .032), roomL = vec3(1); vec2 g = f; glass = open;
    if (st == 2.){ float sp = box(f.y + .40, .1, px.y) * (1. - far); inside = mix(inside, tint * .05, sp); }
    if (bal > .5 && mod(i.x + floor(seed), 3.) > .5){          // balconies: slab, balustrade, and glass doors 1.4 m behind
      float s = f.y + .5, slab = smoothstep(.10 + px.y, .10 - px.y, s), rail = smoothstep(.36 + px.y, .36 - px.y, s) * (1. - slab) * (r1 < .5 ? .75 : .4); g = f - vt * vec2(1.4) / sz; float in1 = step(g.y, .5) * step(-.42, g.y), door = box(g.x, .43, px.x) * in1 * box(g.y + .06, .38, px.y);
      vec3 deep = mix(wall * .5, vec3(.03, .035, .04), door); if (g.y > .5) deep = wall * .42; if (g.y < -.42) deep = wall * .3; vec3 b = mix(deep, r1 < .5 ? wall * 1.05 : tint * .16, rail); b = mix(b, wall * 1.15, slab); float k = above * (1. - far); alb = mix(alb, b, k); alb = mix(alb, wall * .55, far * above * .6); glass = mix(door * (1. - rail) * (1. - slab), .4, far) * above; open = glass; nr = 0.; }
    if (nr > 0. && open > .01){            // near: look through the opening
      g = f - vt * rec / sz; float pane = box(g.x, wx, px.x) * box(g.y, wy, px.y), bar = st == 2. ? 0. : .05 / ww, fr = 1. - box(g.x, wx - .07 / ww, px.x) * box(g.y, wy - .07 / fh, px.y); fr = max(fr, st == 0. ? smoothstep(bar + px.x, bar - px.x, abs(g.x)) * step(.35, r3) : st == 1. ? smoothstep(.03, .0, abs(fract(g.x * 2. + .5) - .5) - .01) : 0.);
      vec3 frameC = r2 < .4 ? vec3(.5) : vec3(.07), reveal = wall * (g.y > wy ? .35 : g.y < -wy ? .95 : .62); vec2 p = g * sz, d = -vt; vec2 tw = ((step(vec2(0), d) - .5) * sz - p) / (abs(d) + 1e-4) * sign(d + 1e-5); float D = 3.5 + 4. * h2, t = min(D, min(tw.x, tw.y)); vec3 room = t == tw.y ? (d.y > 0. ? vec3(.75) : vec3(.22, .15, .10)) : t == tw.x ? vec3(.48, .45, .40) : mix(vec3(.55, .5, .43), vec3(.35, .42, .48), h3); room *= 1. / (1. + .10 * t * t);
      float blind = step(.52, h3) * step(wy * (1. - 2. * fract(h3 * 13.)), g.y) * step(st, 1.5); vec3 blindC = mix(vec3(.46, .43, .37), vec3(.62), h2) * (1. - .25 * step(.5, fract(g.y * fh / .12)) * smoothstep(.03, .0, px.y));
      float in2 = pane * (1. - fr); alb = mix(alb, mix(mix(reveal, frameC, pane * fr), mix(room * .06, blindC * .5, blind) + .004, in2), open * nr); glass = mix(open, open * in2, nr); inside = mix(inside, vec3(0), nr); roomL = mix(vec3(1), mix(room * 2.1, blindC * 1.1, blind), nr);
    }
    alb = mix(alb, inside, glass * (1. - nr) * (bal > .5 && far < 1. ? 0. : 1.));
    // trims: sills, string courses, cornice, plinth
    if (st != 2.) alb *= 1. - .16 * box(f.y - .46, .04, px.y) * (1. - far) * above; float cor = smoothstep(body - .1, body + .1, yb); alb = mix(alb, wall * 1.12, cor); alb *= 1. - .35 * smoothstep(body - .9, body, yb) * (1. - cor) * step(st, 1.5); alb *= mix(1., .62, smoothstep(.9, .6, y) * step(st, 1.5));
    float signs = 0.; vec3 signC = vec3(0);
    if (shop > 0. && yb < 0.){             // street level: shop fronts under a sign band
      float bay = vU * .5, bi = floor(bay), bf = fract(bay) - .5, bp = fwidth(bay) * .75, bh = hash12(vec2(bi, seed * 1.7)), wide = mix(box(bf, .43, bp), .86, smoothstep(.3, 1., bp)), gl = wide * smoothstep(.5, .6, y) * smoothstep(3.35, 3.25, y); signs = wide * smoothstep(3.45, 3.55, y) * smoothstep(4.25, 4.15, y); signC = hsv(vec3(fract(bh * 5.3), .15 + .7 * fract(bh * 11.), .55)); alb = mix(wall * .75, vec3(.03, .034, .038), gl); alb = mix(alb, signC * .5, signs); glass = gl; open = gl; hw = bh; roomL = vec3(1.3); }
    // glass: sky, sun and the buildings across the street
    vec3 Nw = normalize(N + (vec3(hw, h2, fract(hw * 13.3)) - .5) * (st == 2. ? .016 : .035) * (1. - far * .8)), R = reflect(-V, Nw); float F = mix(.05, 1., pow(1. - saturate(dot(V, Nw)), 5.)) + (st == 2. ? .28 : .08), hl = max(length(R.xz), .05); vec2 rd = R.xz / hl; float up = R.y / hl, m1 = roofMass(vL.xz + rd * 45., 1.) * 1.7, m2 = roofMass(vL.xz + rd * 150., 2.) * 1.8, hid = max(smoothstep(-12., 14., m1 - y - up * 45.), smoothstep(-20., 24., m2 - y - up * 150.));
    vec3 sky = skyMirror(vec3(R.x, max(R.y, .015), R.z)), sunL = sunAtAlt(0.) * max(uSunDir.y, 0.), gr = (ambientUp() * .5 + sunL * .3) * .16 / PI, town = (ambientSide() * .5 + sunL * .35) * .30 / PI * (.7 + .6 * hash12(floor(vec2(vU, yb / fh) * .5 + R.xz * 7.))) + vec3(1., .72, .42) * nk * .10; sky = mix(gr, sky, smoothstep(-.12, .10, R.y)); sky = mix(sky, town, hid * (R.y > -.1 ? 1. : .5));
    vec3 H2 = normalize(V + uSunDir); float nh = saturate(dot(Nw, H2)), a2 = mix(.0009, .006, far), dd = nh * nh * (a2 - 1.) + 1.; glow += glass * tint * (sky * F + sunAtAlt(top) * shade * min(a2 / (PI * dd * dd), 260.) * F * .25 * saturate(dot(N, uSunDir) * 4.));
    float c1 = roofMass(vL.xz + N.xz * 26., 1.5) * 1.5, c2 = roofMass(vL.xz + N.xz * 70., 3.) * 1.5; ao = mix(.68, 1., smoothstep(0., 7., y)) / (1. + .026 * max(0., c1 - y) + .020 * max(0., c2 - y));
    if (nk > 0.){ float lit = uTone.w * (st == 2. || st == 1. ? 1.1 : .8), on = max(step(1. - lit, fract(hw * 91.7 + seed * .37)), step(.86, hash12(vec2(i.y, seed))) * step(20., H)); on = mix(on, uTone.w * .9, far); if (yb < 0. && shop > 0.) on = step(.25, hw) * 1.6; vec3 c = mix(vec3(1., .55, .22), mix(vec3(1., .80, .55), vec3(.74, .88, 1.), step(.78, r2)), smoothstep(.35, 1., fract(hw * 17.3 + r1 * .4)));
      glow += glass * on * c * roomL * (.12 + 1.5 * pow(mix(fract(hw * 5.7), .5, far), 2.)) * nk * (st == 3. ? .4 : 1.) + signs * signC * step(.35, hw) * 1.5 * nk + alb * vec3(1., .62, .34) * exp(-y / 13.) * nk * .5; if (top > 120. && st < 3.) glow += mix(vec3(1., .75, .5), vec3(.5, .7, 1.), step(.6, r3)) * smoothstep(top - 14., top - 1., vL.y) * (.05 + .3 * alb.g + .25 * glass) * nk * step(.45, r1); }
  }
  alb *= mix(1., .62, uWet * (roof ? 1. : .5)); float nl = saturate(dot(N, uSunDir));
  vec3 amb = (roof ? ambientUp() : ambientSide() * .72 + ambientUp() * .14) * ao, bounce = roof ? vec3(0) : sunAtAlt(0.) * max(uSunDir.y, 0.) * .07 * (1. - .5 * ao), E = sunAtAlt(top) * nl * shade + amb + bounce;
  vec3 c = alb / PI * E + glow + alb * pointLights(vW, N); if (roof && uWet > 0. && N.y < .98) c = mix(c, skyMirror(reflect(-V, N)), (.02 + .98 * pow(1. - saturate(dot(V, N)), 5.)) * uWet * .6);
  o = vec4(c, 1. - wetK);
}`;

export class City {
  constructor(engine) {
    this.e = engine; this.scene = new THREE.Scene(); this.scene.matrixAutoUpdate = false; engine.scene.add(this.scene); this.chunks = []; this.queue = [];
    this.material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, defines: defines(), vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, uniforms: { ...U, uTone: { value: new THREE.Vector4(.3, .3, .5, .4) } } });
    this.depthMat = new THREE.ShaderMaterial({ vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'void main(){ gl_FragColor = vec4(1.0); }', side: THREE.DoubleSide, colorWrite: false });
    this.taxi = { value: 0 }; this.near = this.makeCars(); this.sun = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 20000); this.at = new THREE.Vector3(1e9); this.sunAt = new THREE.Vector3(); this.setShadow(engine.q.cityShadow || 4096);
    this.carMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: false, uniforms: { ...U, uPx: { value: 1 } }, vertexShader: COMMON + /* glsl */`in vec3 aA, aB; in vec2 aS; out vec3 vC; uniform float uPx; void main(){ vec3 p = mix(aA, aB, fract(aS.x + uTime * aS.y)); p = (modelMatrix * vec4(p, 1.)).xyz; vec2 e = p.xz - uCamPos.xz; p.y -= dot(e, e) * EARTH_K; vec3 d = normalize(aB - aA), v = uCamPos - p; float l = length(v), f = dot(v / l, d); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); float s = 2.6 * uPx / gl_Position.w; gl_PointSize = clamp(s, 1.2, 9.); float k = min(1., s / 1.2); vC = (f > 0. ? vec3(1., .93, .78) * 9. * (.3 + f) : vec3(1., .05, .02) * 4.5) * k * k * max(uNight, .0); if (uNight <= .02 || l > 14000.) gl_Position = vec4(2., 2., 2., 1.); }`, fragmentShader: 'precision highp float; in vec3 vC; out vec4 o; void main(){ vec2 q = gl_PointCoord - .5; if (dot(q, q) > .25) discard; o = vec4(vC, 1.); }' });
  }
  // Cars by day: small bodies around the player, on the same rails as the lights at night.
  makeCars() {
    const P = [], N = [], K = [], I = []; const box = (x0, x1, y0, y1, w0, w1, kind) => { const v = [[x0, y0, -w0], [x1, y0, -w0], [x1, y0, w0], [x0, y0, w0], [x0 + (kind ? .5 : .04), y1, -w1], [x1 - (kind ? .7 : .04), y1, -w1], [x1 - (kind ? .7 : .04), y1, w1], [x0 + (kind ? .5 : .04), y1, w1]]; for (const [a, b, c, d, n] of [[0, 1, 5, 4, [0, 0, -1]], [1, 2, 6, 5, [1, 0, 0]], [2, 3, 7, 6, [0, 0, 1]], [3, 0, 4, 7, [-1, 0, 0]], [4, 5, 6, 7, [0, 1, 0]]]) { const o = P.length / 3; for (const i of [a, b, c, d]) { P.push(...v[i]); N.push(...n); K.push(kind); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); } };
    box(-2.2, 2.2, .25, .95, .9, .84, 0); box(-1.7, 1.1, .95, 1.5, .8, .66, 1);
    const g = new THREE.InstancedBufferGeometry(), M = this.maxCars = 1400, b = this.carBuf = new THREE.InstancedInterleavedBuffer(new Float32Array(M * 8), 8); b.setUsage(THREE.DynamicDrawUsage); g.setIndex(I); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(K, 1)); g.setAttribute('aA', new THREE.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('aB', new THREE.InterleavedBufferAttribute(b, 3, 3)); g.setAttribute('aS', new THREE.InterleavedBufferAttribute(b, 2, 6)); g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...U, uTaxi: this.taxi }, vertexShader: COMMON + HEIGHT + /* glsl */`in vec3 aA, aB; in vec2 aS; in float aKind; out vec3 vN, vW, vC, vL; out float vK, vF; uniform float uTaxi;
      void main(){ vec3 d = normalize(aB - aA), s = normalize(vec3(-d.z, 0., d.x)), u = cross(s, d); float id = fract(aS.x * 731.7 + aS.y * 913.3), big = step(.93, id), t = fract(aS.x + uTime * aS.y); vec3 p = position; if (big > .5){ p.x *= 1.9; p.y = p.y < .9 ? p.y : p.y * 2.1; p.z *= 1.25; if (aKind > .5) p.x = clamp(position.x * 2.9, -4.1, 3.1); } vL = position; vF = step(.5, normal.x) - step(.5, -normal.x);
        vec3 w = (modelMatrix * vec4(mix(aA, aB, t), 1.)).xyz; float g = heightAt(w.xz); if (g > 1. && abs(g - w.y) < 14.) w.y = g + .1; w += d * p.x + u * p.y + s * p.z; vN = d * normal.x + u * normal.y + s * normal.z; vW = w; vec2 e = w.xz - uCamPos.xz; w.y -= dot(e, e) * EARTH_K; vK = aKind * (1. - big); float h = fract(id * 57.3); vC = id < uTaxi ? vec3(.72, .42, .03) : h < .34 ? vec3(.62) : h < .55 ? vec3(.035) : h < .74 ? vec3(.24, .25, .26) : h < .83 ? vec3(.36, .03, .025) : h < .93 ? vec3(.04, .09, .24) : vec3(.28, .22, .14); if (big > .5) vC = h < .6 ? vec3(.66) : vec3(.10, .22, .42); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
      fragmentShader: COMMON + ATMO + HEIGHT + CITY + CLOUD_SHADOW + /* glsl */`in vec3 vN, vW, vC, vL; in float vK, vF; out vec4 o; void main(){ vec3 N = normalize(vN), V = normalize(uCamPos - vW), R = reflect(-V, N); float sh = terrainShadow(vW.xz) * cloudShadow(vW) * cityShadow(vW, N), gl = step(.5, vK) * step(N.y, .8), F = .04 + .96 * pow(1. - saturate(dot(N, V)), 5.); vec3 a = mix(vC, vec3(.02), gl), sun = sunAtAlt(vW.y) * sh; vec3 c = a / PI * (sun * saturate(dot(N, uSunDir)) + mix(ambientSide() * .6, ambientUp(), saturate(N.y)) / (1. + .02 * roofMass(vW.xz, 1.))); c += skyColor(vec3(R.x, abs(R.y) + .02, R.z)) * F * .8 + sun * pow(saturate(dot(R, uSunDir)), 90.) * .5;
        if (uNight > 0.){ float nk = uNight * cityPower(vW.xz), lamp = smoothstep(.16, .10, abs(vL.y - .68)) * smoothstep(.24, .14, abs(abs(vL.z) - .62)) * step(.5, abs(vF)); vec3 L = vec3(1., .72, .42) * nk; c += a * L * (.30 + .9 * saturate(N.y)) * .6 + L * F * .10 + lamp * (vF > 0. ? vec3(1., .92, .76) * 11. : vec3(1., .04, .015) * 5.) * uNight; }   // lamps front and back, and the street light on the paint
        o = vec4(c, 1.); }` });
    const c = new THREE.Mesh(g, m); c.frustumCulled = false; c.matrixAutoUpdate = false; this.e.scene.add(c); return { mesh: c, count: 0, at: new THREE.Vector3(1e9) };
  }
  gather(p) {                                                // picks the cars near the player, a few times a second at most
    const n = this.near, t = this.traffic, m = n.mesh; m.visible = !!t && t.length > 0 && p.y < 2400; if (!m.visible || n.at.distanceToSquared(p) < 90 * 90) return; n.at.copy(p); const a = this.carBuf.array, x = p.x - this.x, z = p.z - this.z; let k = 0;
    for (const R of [600, 1500]) { k = 0; for (let i = 0; i < t.length && k < this.maxCars; i += 8) { const dx = (t[i] + t[i + 3]) / 2 - x, dz = (t[i + 2] + t[i + 5]) / 2 - z; if (dx * dx + dz * dz < R * R) { for (let j = 0; j < 8; j++) a[k * 8 + j] = t[i + j]; k++; } } if (k === this.maxCars) break; }
    m.position.set(this.x, 0, this.z); m.updateMatrix(); m.updateMatrixWorld(true); m.geometry.instanceCount = k; this.carBuf.needsUpdate = true;
  }
  depth(size) { const d = new THREE.DepthTexture(size, size, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; return new THREE.WebGLRenderTarget(size, size, { depthTexture: d, type: THREE.UnsignedByteType, format: THREE.RedFormat }); }
  setShadow(size) { for (const t of [this.rt, this.back]) { t?.depthTexture.dispose(); t?.dispose(); } this.back = this.job = null; this.rt = this.depth(size); U.uCityDepth.value = this.rt.depthTexture; this.dirty = true; this.at.setScalar(1e9); const r = this.e.r; r.setRenderTarget(this.rt); r.clear(true, true, false); r.setRenderTarget(null); }   // must exist before anything samples it, city or not

  // Meshes join the scene a few at a time, so a city can arrive while the player is still flying towards it.
  set(d, x, z) {
    this.clear(); this.x = x; this.z = z; this.core = d.meta.core; this.roofs = d.roofs; const t = this.map = new THREE.Texture(d.map); Object.assign(t, { flipY: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8, needsUpdate: true }); U.uCityMap.value = t; const mass = this.mass = new THREE.DataTexture(d.mass, 1024, 1024, THREE.RedFormat); Object.assign(mass, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true }); U.uRoofTex.value = mass; const lt = this.lanes = new THREE.Texture(d.lanes); Object.assign(lt, { format: THREE.RGFormat, flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true }); U.uLaneTex.value = lt; U.uLanes.value = d.yellow ? 2 : 1; this.taxi.value = d.taxi || 0; const [a, b, c, e] = d.meta.core; U.uCityBox.value.set(x + a, z + b, c - a, e - b); U.uCityOn.value = 1; this.queue = d.chunks;
    this.traffic = d.cars; if (d.cars.length) { const b = new THREE.InterleavedBuffer(d.cars, 8), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('aA', new THREE.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('aB', new THREE.InterleavedBufferAttribute(b, 3, 3)); g.setAttribute('aS', new THREE.InterleavedBufferAttribute(b, 2, 6)); this.cars = new THREE.Points(g, this.carMat); this.cars.frustumCulled = false; this.cars.position.set(x, 0, z); this.e.scene.add(this.cars); }
  }
  clear() { this.job = null; for (const m of this.chunks) { this.scene.remove(m); m.geometry.dispose(); } this.chunks.length = 0; this.queue = []; if (this.cars) { this.e.scene.remove(this.cars); this.cars.geometry.dispose(); this.cars = null; } this.map?.image?.close?.(); this.map?.dispose(); this.mass?.dispose(); this.lanes?.image?.close?.(); this.lanes?.dispose(); this.map = this.mass = this.lanes = null; U.uLanes.value = 0; this.traffic = null; this.near.at.setScalar(1e9); this.near.mesh.visible = false; U.uCityOn.value = 0; this.roofs = null; }
  admit(n) {
    while (n-- > 0 && this.queue.length) {
      const c = this.queue.pop(), g = new THREE.BufferGeometry(), b = new THREE.InterleavedBuffer(c.v, 8); g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('aRun', new THREE.InterleavedBufferAttribute(b, 1, 3)); g.setAttribute('aTag', new THREE.InterleavedBufferAttribute(b, 4, 4)); g.setIndex(new THREE.BufferAttribute(c.i, 1));
      const m = new THREE.Mesh(g, this.material); m.scale.set(.25, .1, .25); m.position.set(this.x + c.x, 0, this.z + c.z); m.matrixAutoUpdate = false; m.updateMatrix(); m.updateMatrixWorld(true); const h = (c.top - c.bot) / 2; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (c.top + c.bot) * 5, 0), Math.hypot(860, h) * 4); m.userData = { now: true, n: c.far, cut: c.cut, far: c.far, mid: c.mid, all: c.i.length, top: c.top }; this.scene.add(m); this.chunks.push(m); this.dirty = true;
    }
  }
  roof(x, z) { if (!this.roofs) return -1; const [a, b, c, e] = this.core, u = (x - this.x - a) / (c - a), v = (z - this.z - b) / (e - b); if (u < 0 || v < 0 || u >= 1 || v >= 1) return -1; return this.roofs[(v * 2048 | 0) * 2048 + (u * 2048 | 0)] * 2.2; }

  update(cam, detail = 5200) {
    this.admit(3); if (!this.chunks.length) return; const p = cam.position; this.gather(p); this.carMat.uniforms.uPx.value = this.e.H / Math.tan(cam.fov * Math.PI / 360) / 2;
    const px = 2 * Math.tan(cam.fov * Math.PI / 360) / this.e.H, few = px * (this.e.q.lite ? 6.5 : phone ? 6 : 2.2);   // a house of a few pixels is not worth its triangles, on a phone's small screen even less
    const near = Math.min(detail * .4, 2.2 / (px * (phone ? 3 : 1.6)));                          // what stands on the roofs is about two metres big
    for (const m of this.chunks) { const d = Math.hypot(m.position.x - p.x, p.y * .8, m.position.z - p.z) - 700, u = m.userData, least = d < detail ? d * few : Math.max(20, d * few); let n = d < near ? u.all : u.mid; if (d >= near) for (let i = 0; i < SIZES.length; i++) if (least >= SIZES[i]) { n = u.cut[i]; break; } u.now = m.visible = n > 0 && d < 26000; m.geometry.setDrawRange(0, u.n = n); }
    const s = U.uSunDir.value; if (s.y < -.01) { this.job = null; return; } const f = this.f ||= new THREE.Vector3(); cam.getWorldDirection(f); f.y = 0; f.normalize().multiplyScalar(1300).add(p); f.y = 0; const off = f.distanceToSquared(this.at);
    if (this.job && off < 2e6) this.cast(); else if (this.dirty || off > (this.e.q.lite ? 2.5e5 : 6.8e4) || s.distanceToSquared(this.sunAt) > 2e-5) this.shadow(f, s, off > 2e6);
  }
  // The shadows of the whole district are hundreds of thousands of triangles. All at once that is a hiccup every second of flight, so a new map is drawn behind the old one, a few blocks in every picture, and they change places when it is done.
  shadow(f, s, now) {
    const R = 3000, c = this.sun; this.at.copy(f); this.sunAt.copy(s); this.dirty = false; c.left = c.bottom = -R; c.right = c.top = R; c.near = 10; c.far = 16000; c.position.copy(f).addScaledVector(s, 8000); c.up.set(0, 1, 0); if (Math.abs(s.y) > .98) c.up.set(0, 0, 1); c.lookAt(f); c.updateMatrixWorld(); const t = 2 * R / this.rt.width, v = this.v ||= new THREE.Vector3(); v.setFromMatrixColumn(c.matrixWorld, 0); let q = v.dot(c.position); c.position.addScaledVector(v, Math.round(q / t) * t - q); v.setFromMatrixColumn(c.matrixWorld, 1); q = v.dot(c.position); c.position.addScaledVector(v, Math.round(q / t) * t - q); c.updateMatrixWorld(); c.updateProjectionMatrix();
    const m = this.mm ||= new THREE.Matrix4(), F = this.fr ||= new THREE.Frustum(); F.setFromProjectionMatrix(m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); this.job = { i: 0, list: this.chunks.filter(k => F.intersectsObject(k)) }; do this.cast(now ? 1e9 : this.e.q.lite || phone ? 2.4e5 : 7e5); while (now && this.job);
  }
  cast(most = this.e.q.lite || phone ? 2.4e5 : 7e5) {
    const J = this.job, r = this.e.r, lite = this.e.q.lite, auto = r.shadowMap.enabled, first = !J.i, scene = this.scene, others = []; let n = 0; this.back ||= this.depth(this.rt.width);
    for (const m of this.chunks) m.visible = false; while (J.i < J.list.length && n < most) { const m = J.list[J.i++], u = m.userData, k = lite ? u.far : phone ? u.cut[SIZES.indexOf(16)] : u.mid; if (!k || !m.parent) continue; m.visible = true; m.geometry.setDrawRange(0, k); n += k; } const last = J.i >= J.list.length; if (!last) for (const o of scene.children) if (o.visible && !o.userData.all) { o.visible = false; others.push(o); }          // bridges and monuments come with the last blocks
    r.shadowMap.enabled = false; scene.overrideMaterial = this.depthMat; r.setRenderTarget(this.back); if (first) r.clear(true, true, false); r.render(scene, this.sun); scene.overrideMaterial = null; r.shadowMap.enabled = auto; for (const o of others) o.visible = true; for (const m of this.chunks) { m.visible = m.userData.now; m.geometry.setDrawRange(0, m.userData.n); }
    if (last) { [this.rt, this.back] = [this.back, this.rt]; U.uCityDepth.value = this.rt.depthTexture; U.uCityVP.value.multiplyMatrices(this.sun.projectionMatrix, this.sun.matrixWorldInverse); this.job = null; }
  }
}
