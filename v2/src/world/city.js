import * as THREE from 'three';
import { COMMON, ATMO, HEIGHT, CITY, LIGHTS, CLOUD_SHADOW } from '../engine/glsl.js';
import { U } from '../engine/gpu.js';

const VERT = COMMON + /* glsl */`
in float aRun; in vec4 aTag; centroid out vec3 vW, vL; flat out vec3 vN; flat out vec4 vT; centroid out float vU;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.); float st = floor(aTag.w / 256.), lo = aTag.w - st * 256.; bool roof = lo > 127.5; float a = aTag.z / 10430.;
  vN = roof ? vec3(0., 1., 0.) : vec3(cos(a), 0., sin(a)); vU = aRun * .1; vT = vec4(aTag.x * .1, aTag.y * .1, st, roof ? lo - 128. : lo); vL = w.xyz; vec2 e = w.xz - uCamPos.xz; w.y -= dot(e, e) * EARTH_K; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = COMMON + ATMO + HEIGHT + CITY + LIGHTS + CLOUD_SHADOW + /* glsl */`
centroid in vec3 vW, vL; flat in vec3 vN; flat in vec4 vT; centroid in float vU; out vec4 o; uniform sampler2D uNoise2D; uniform float uWet; uniform vec4 uTone;   // red roofs, brick, warmth, lit share
float box(float x, float w, float px){ return smoothstep(w + px, w - px, abs(x)); }
void main(){
  float st = vT.z, seed = vT.w, top = vT.x, foot = vT.y, y = vL.y - foot, H = top - foot, dist = length(uCamPos - vW); vec3 V = (uCamPos - vW) / dist, N = vN, alb, glow = vec3(0); float glass = 0., ao = 1., r1 = fract(seed * .7548), r2 = fract(seed * .5698), r3 = fract(seed * .3247 + .13);
  vec4 n1 = texture(uNoise2D, vL.xz / 61.);
  if (N.y > .5){                           // roofs
    if (st == 6.) alb = vec3(.075); else if (st == 4.) alb = vec3(.20, .17, .14) * (.7 + .6 * n1.r);
    else { alb = H < 13. ? mix(mix(vec3(.13), vec3(.34, .33, .31), r1), vec3(.26, .095, .055), step(r2, uTone.x)) : mix(vec3(.11, .108, .105), vec3(.42, .41, .39), r1 * r1); alb *= .75 + .5 * n1.g;
      vec2 g = vL.xz / 8.5, gi = floor(g), gf = fract(g) - .5; float h = hash12(gi + seed), px = fwidth(g.x) + fwidth(g.y), u = step(.72, h) * step(16., H) * (1. - smoothstep(.2, .7, px)); alb = mix(alb, vec3(.30) * (.5 + h * .7), u * box(gf.x, .24, px) * box(gf.y, .3, px)); alb *= 1. - .5 * u * box(gf.x - .1, .28, px) * box(gf.y - .1, .34, px) * (1. - box(gf.x, .24, px) * box(gf.y, .3, px)); }
    ao = .9;
  } else {                                 // walls: windows are drawn, not modelled, and melt into their average with distance
    vec3 brick = mix(vec3(.21, .095, .062), vec3(.30, .19, .13), r1), stone = mix(vec3(.42, .37, .29), vec3(.34, .335, .33), r2), paint = mix(vec3(.55, .52, .47), vec3(.40, .43, .46), r3); alb = r3 < uTone.y ? brick : r3 < uTone.y + .35 ? stone : paint;
    float fh = 3.5, ww = 2.7 + r1 * 1.2, wx = .29, wy = .30, g = .8; if (st == 1.){ fh = 3.8; ww = 3.2; wx = .47; wy = .30; g = .95; alb = mix(stone, paint, r1) * .9; } if (st == 2.){ fh = 4.1; ww = 1.6 + r2; wx = .47; wy = .43; g = 1.; alb = vec3(.16, .165, .17); } if (st == 3.){ fh = 6.; ww = 7.; wx = .3; wy = .12; } if (st > 3.){ g = 0.; alb = st == 4. ? vec3(.12, .1, .08) : st == 6. ? vec3(.33, .32, .30) : mix(vec3(.2), vec3(.36), r2); }
    vec2 q = vec2(vU / ww, y / fh), i = floor(q), f = fract(q) - .5, px = fwidth(q) * .75; float win = box(f.x, wx, px.x) * box(f.y, wy, px.y), avg = wx * wy * 4., far = smoothstep(.35, 1.1, max(px.x, px.y)); win = mix(win, avg, far) * g * step(.2, y);
    float hw = hash12(i + seed * 3.7), pane = mix(hw, .5, far); glass = win; vec3 tint = r1 < .34 ? vec3(.62, .80, .92) : r1 < .6 ? vec3(.70, .90, .84) : r1 < .8 ? vec3(.86, .80, .70) : vec3(.86); alb = mix(alb * (.82 + .3 * n1.r), vec3(.025, .032, .038), win); alb *= 1. - .22 * box(f.y - .42, .06, px.y) * (1. - far);
    vec3 Nw = normalize(N + (vec3(hw, fract(hw * 7.1), fract(hw * 13.3)) - .5) * .035 * (1. - far * .8)); vec3 R = reflect(-V, Nw); float F = mix(.05, 1., pow(1. - saturate(dot(V, Nw)), 5.)) + (st == 2. ? .26 : .07) ; vec3 sky = skyColor(vec3(R.x, max(R.y, .015), R.z)); vec3 gr = (ambientUp() * .5 + sunAtAlt(0.) * max(uSunDir.y, 0.) * .3) * .16 / PI; sky = mix(gr, sky, smoothstep(-.12, .10, R.y)) * mix(.35, 1., smoothstep(0., 70., y + R.y * 90.));
    vec3 H2 = normalize(V + uSunDir); float nh = saturate(dot(Nw, H2)), a2 = mix(.0009, .006, far), dd = nh * nh * (a2 - 1.) + 1.; float shg = terrainShadow(vL.xz) * cloudShadow(vW) * cityShadow(vL, N); glow += win * tint * (sky * F + sunAtAlt(top) * shg * min(a2 / (PI * dd * dd), 260.) * F * .25 * saturate(dot(N, uSunDir) * 4.));
    ao = mix(.42, 1., smoothstep(0., 46., y)) ;
    if (uNight > 0.){ float on = step(1. - uTone.w * (st == 2. || st == 1. ? 1.1 : .8), fract(hw * 91.7 + seed * .37)); float floorOn = step(.86, hash12(vec2(i.y, seed))); on = max(on, floorOn * step(20., H)); on = mix(on, uTone.w * .9, far); vec3 c = mix(vec3(1., .55, .22), mix(vec3(1., .80, .55), vec3(.74, .88, 1.), step(.78, r2)), smoothstep(.35, 1., fract(hw * 17.3 + r1 * .4))); float nk = uNight * mix(uNight, 1., .3) * cityPower(vL.xz); glow += win * on * c * (.12 + 1.5 * pow(mix(fract(hw * 5.7), .5, far), 2.)) * nk * (st == 3. ? .4 : 1.);
      glow += alb * vec3(1., .62, .34) * exp(-y / 13.) * nk * .42 + (y < 4.6 && st < 3. ? c * win * .7 * nk : vec3(0)); if (top > 120. && st < 3.) glow += mix(vec3(1., .75, .5), vec3(.5, .7, 1.), step(.6, r3)) * smoothstep(top - 9., top - 1., vL.y) * .5 * nk * step(.45, r1); }
  }
  alb *= mix(1., .62, uWet * (N.y > .5 ? 1. : .5)); float sh = terrainShadow(vL.xz) * cloudShadow(vW) * cityShadow(vL, N), nl = saturate(dot(N, uSunDir));
  vec3 amb = (N.y > .5 ? ambientUp() : ambientSide() * .72 + ambientUp() * .14) * ao, bounce = N.y > .5 ? vec3(0) : sunAtAlt(0.) * max(uSunDir.y, 0.) * .07 * (1. - .5 * ao); vec3 E = sunAtAlt(top) * nl * sh + amb + bounce;
  vec3 c = alb / PI * E + glow + alb * pointLights(vW, N); if (N.y > .5 && uWet > 0.) c = mix(c, skyColor(reflect(-V, N)), (.02 + .98 * pow(1. - saturate(V.y), 5.)) * uWet * .6);
  o = vec4(c, 1.);
}`;

export class City {
  constructor(engine) {
    this.e = engine; this.scene = new THREE.Scene(); this.scene.matrixAutoUpdate = false; engine.scene.add(this.scene); this.chunks = []; this.queue = [];
    this.material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...U, uTone: { value: new THREE.Vector4(.3, .3, .5, .4) } } });
    this.depthMat = new THREE.ShaderMaterial({ vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'void main(){ gl_FragColor = vec4(1.0); }', side: THREE.DoubleSide, colorWrite: false });
    this.sun = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 20000); this.at = new THREE.Vector3(1e9); this.sunAt = new THREE.Vector3(); this.setShadow(engine.q.cityShadow || 4096);
    this.carMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: false, uniforms: { ...U, uPx: { value: 1 } }, vertexShader: COMMON + /* glsl */`in vec3 aA, aB; in vec2 aS; out vec3 vC; uniform float uPx; void main(){ vec3 p = mix(aA, aB, fract(aS.x + uTime * aS.y)); p = (modelMatrix * vec4(p, 1.)).xyz; vec2 e = p.xz - uCamPos.xz; p.y -= dot(e, e) * EARTH_K; vec3 d = normalize(aB - aA), v = uCamPos - p; float l = length(v), f = dot(v / l, d); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); float s = 2.6 * uPx / gl_Position.w; gl_PointSize = clamp(s, 1.2, 9.); float k = min(1., s / 1.2); vC = (f > 0. ? vec3(1., .93, .78) * 9. * (.3 + f) : vec3(1., .05, .02) * 4.5) * k * k * max(uNight, .0); if (uNight <= .02 || l > 14000.) gl_Position = vec4(2., 2., 2., 1.); }`, fragmentShader: 'precision highp float; in vec3 vC; out vec4 o; void main(){ vec2 q = gl_PointCoord - .5; if (dot(q, q) > .25) discard; o = vec4(vC, 1.); }' });
  }
  setShadow(size) { this.rt?.depthTexture.dispose(); this.rt?.dispose(); const d = new THREE.DepthTexture(size, size, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; this.rt = new THREE.WebGLRenderTarget(size, size, { depthTexture: d, type: THREE.UnsignedByteType, format: THREE.RedFormat }); U.uCityDepth.value = d; this.dirty = true; const r = this.e.r; r.setRenderTarget(this.rt); r.clear(true, true, false); r.setRenderTarget(null); }   // must exist before anything samples it, city or not

  // Meshes join the scene a few at a time, so a city can arrive while the player is still flying towards it.
  set(d, x, z) {
    this.clear(); this.x = x; this.z = z; this.core = d.meta.core; this.roofs = d.roofs; const t = this.map = new THREE.Texture(d.map); Object.assign(t, { flipY: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8, needsUpdate: true }); U.uCityMap.value = t; const [a, b, c, e] = d.meta.core; U.uCityBox.value.set(x + a, z + b, c - a, e - b); U.uCityOn.value = 1; this.queue = d.chunks;
    if (d.cars.length) { const b = new THREE.InterleavedBuffer(d.cars, 8), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('aA', new THREE.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('aB', new THREE.InterleavedBufferAttribute(b, 3, 3)); g.setAttribute('aS', new THREE.InterleavedBufferAttribute(b, 2, 6)); this.cars = new THREE.Points(g, this.carMat); this.cars.frustumCulled = false; this.cars.position.set(x, 0, z); this.e.scene.add(this.cars); }
  }
  clear() { for (const m of this.chunks) { this.scene.remove(m); m.geometry.dispose(); } this.chunks.length = 0; this.queue = []; if (this.cars) { this.e.scene.remove(this.cars); this.cars.geometry.dispose(); this.cars = null; } this.map?.image?.close?.(); this.map?.dispose(); this.map = null; U.uCityOn.value = 0; this.roofs = null; }
  admit(n) {
    while (n-- > 0 && this.queue.length) {
      const c = this.queue.pop(), g = new THREE.BufferGeometry(), b = new THREE.InterleavedBuffer(c.v, 8); g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('aRun', new THREE.InterleavedBufferAttribute(b, 1, 3)); g.setAttribute('aTag', new THREE.InterleavedBufferAttribute(b, 4, 4)); g.setIndex(new THREE.BufferAttribute(c.i, 1));
      const m = new THREE.Mesh(g, this.material); m.scale.set(.25, .1, .25); m.position.set(this.x + c.x, 0, this.z + c.z); m.matrixAutoUpdate = false; m.updateMatrix(); m.updateMatrixWorld(true); const h = (c.top - c.bot) / 2; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (c.top + c.bot) * 5, 0), Math.hypot(860, h) * 4); m.userData = { far: c.far, all: c.i.length, top: c.top }; this.scene.add(m); this.chunks.push(m); this.dirty = true;
    }
  }
  roof(x, z) { if (!this.roofs) return -1; const [a, b, c, e] = this.core, u = (x - this.x - a) / (c - a), v = (z - this.z - b) / (e - b); if (u < 0 || v < 0 || u >= 1 || v >= 1) return -1; return this.roofs[(v * 2048 | 0) * 2048 + (u * 2048 | 0)] * 2.2; }

  update(cam, detail = 5200) {
    this.admit(3); if (!this.chunks.length) return; const p = cam.position; this.carMat.uniforms.uPx.value = this.e.H / Math.tan(cam.fov * Math.PI / 360) / 2;
    for (const m of this.chunks) { const d = Math.hypot(m.position.x - p.x, p.y * .8, m.position.z - p.z) - 700, u = m.userData; m.geometry.setDrawRange(0, d < detail ? u.all : u.far); m.visible = d < 26000; }
    const s = U.uSunDir.value; if (s.y < -.01) return; const f = this.f ||= new THREE.Vector3(); cam.getWorldDirection(f); f.y = 0; f.normalize().multiplyScalar(1300).add(p); f.y = 0;
    if (this.dirty || f.distanceToSquared(this.at) > 260 * 260 || s.distanceToSquared(this.sunAt) > 2e-5) this.shadow(f, s);
  }
  shadow(f, s) {
    const R = 3000, c = this.sun, r = this.e.r; this.at.copy(f); this.sunAt.copy(s); this.dirty = false; c.left = c.bottom = -R; c.right = c.top = R; c.near = 10; c.far = 16000; c.position.copy(f).addScaledVector(s, 8000); c.up.set(0, 1, 0); if (Math.abs(s.y) > .98) c.up.set(0, 0, 1); c.lookAt(f); c.updateMatrixWorld(); const t = 2 * R / this.rt.width, v = this.v ||= new THREE.Vector3(); v.setFromMatrixColumn(c.matrixWorld, 0); let q = v.dot(c.position); c.position.addScaledVector(v, Math.round(q / t) * t - q); v.setFromMatrixColumn(c.matrixWorld, 1); q = v.dot(c.position); c.position.addScaledVector(v, Math.round(q / t) * t - q); c.updateMatrixWorld(); c.updateProjectionMatrix();
    U.uCityVP.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); const auto = r.shadowMap.enabled; r.shadowMap.enabled = false; this.scene.overrideMaterial = this.depthMat; for (const m of this.chunks) m.geometry.setDrawRange(0, m.userData.all); r.setRenderTarget(this.rt); r.clear(true, true, false); r.render(this.scene, c); this.scene.overrideMaterial = null; r.shadowMap.enabled = auto;
  }
}
