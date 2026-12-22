import * as THREE from 'three';
import { COMMON, ATMO, HEIGHT, CLOUD_SHADOW } from './glsl.js';
import { Pass, U, rt } from './gpu.js';

export const WORLD = 40960; const HN = 2048, H_MIN = -220, H_MAX = 3000;

// What grows where. Used by the ground and by the trees, so they always agree.
const BIOME = /* glsl */`
uniform sampler2D uNoise2D; uniform float uSnow, uWet;
float forestAt(vec2 xz, float h, float ny){
  float n = texture(uNoise2D, xz / 2300.).r * .6 + texture(uNoise2D, xz / 510.).g * .4;
  return smoothstep(.47, .58, n + smoothstep(.72, .9, ny) * .10 - .03) * smoothstep(5., 16., h) * smoothstep(uSnow * .92, uSnow * .62, h + (n - .5) * 700.) * smoothstep(.46, .62, ny);
}
`;

export class Terrain {
  constructor(renderer, scene) { this.r = renderer; this.scene = scene; this.flats = []; }

  async load(base) {
    const px = async (url) => { const b = await createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); const c = new OffscreenCanvas(b.width, b.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0); return x.getImageData(0, 0, b.width, b.height).data; };
    const [h, a] = await Promise.all([px(base + 'height.png'), px(base + 'aux.webp')]);
    const H = this.H = new Float32Array(HN * HN), k = (H_MAX - H_MIN) / 65535; for (let i = 0; i < H.length; i++) H[i] = H_MIN + (h[i * 4] * 256 + h[i * 4 + 1]) * k;
    this.aux = new THREE.DataTexture(new Uint8Array(a.buffer), HN / 2, HN / 2, THREE.RGBAFormat); Object.assign(this.aux, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, needsUpdate: true }); U.uAuxTex.value = this.aux;
  }
  // Level a pad for an airfield, blending into the hills around it.
  flatten(x, z, len, wid, ang, level) {
    const s = WORLD / HN, R = Math.hypot(len, wid) / 2 + 700, c = Math.cos(ang), n = Math.sin(ang), i0 = Math.floor((x - R) / s + HN / 2), j0 = Math.floor((z - R) / s + HN / 2), m = Math.ceil(2 * R / s);
    for (let j = j0; j < j0 + m; j++) for (let i = i0; i < i0 + m; i++) { if (i < 0 || j < 0 || i >= HN || j >= HN) continue; const X = (i + .5 - HN / 2) * s - x, Z = (j + .5 - HN / 2) * s - z, u = Math.abs(X * n + Z * c) - len / 2, v = Math.abs(X * c - Z * n) - wid / 2, d = Math.hypot(Math.max(u, 0), Math.max(v, 0)), t = THREE.MathUtils.smoothstep(d, 0, 620); this.H[j * HN + i] = level * (1 - t) + this.H[j * HN + i] * t; }
  }
  finalize() {
    const t = this.tex = new THREE.DataTexture(this.H, HN, HN, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true; U.uHeightTex.value = t;
    this.normal = rt(HN, HN, { type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8 }); U.uNormalTex.value = this.normal.texture;
    this.shadow = rt(1024, 1024, { type: THREE.UnsignedByteType }); U.uTerrShadow.value = this.shadow.texture;
    this.pNormal = new Pass(HEIGHT + /* glsl */`out vec4 o; void main(){ ivec2 p = ivec2(gl_FragCoord.xy), M = ivec2(HN - 1.); float e = 2. * WORLD / HN;
      #define S(x, y) texelFetch(uHeightTex, clamp(p + ivec2(x, y), ivec2(0), M), 0).r
      vec3 n = normalize(vec3(S(-1,0) - S(1,0), e, S(0,-1) - S(0,1))); float c = (S(-1,0) + S(1,0) + S(0,-1) + S(0,1)) * .25 - S(0,0); o = vec4(n.x * .5 + .5, n.z * .5 + .5, saturate(c / 14. + .5), 1.); }`);
    this.pShadow = new Pass(HEIGHT + /* glsl */`out vec4 o; void main(){ vec2 xz = (vUv - .5) * WORLD; float h = max(heightAt(xz), 0.) + 6.; vec3 s = uSunDir; float t = 25., v = 1.; vec2 d = s.xz; float sy = max(s.y, .004);
      for (int i = 0; i < 110; i++){ float y = h + sy * t; if (y > 2560.) break; float g = heightAt(xz + d * t); v = min(v, saturate(.5 + (y - g) / (t * .018 + 3.))); if (v <= 0.) break; t += max(22., (y - g) * .55 + t * .012); } o = vec4(v, 0, 0, 1); }`);
    this.pNormal.render(this.r, this.normal); this.build();
  }
  relight() { this.pShadow.render(this.r, this.shadow); }

  height(x, z) {
    const u = (x / WORLD + .5) * HN - .5, v = (z / WORLD + .5) * HN - .5, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i > HN - 2 || j > HN - 2) return -198;
    const f = u - i, g = v - j, H = this.H, k = j * HN + i; return (H[k] * (1 - f) + H[k + 1] * f) * (1 - g) + (H[k + HN] * (1 - f) + H[k + HN + 1] * f) * g;
  }
  ground(x, z) { return Math.max(0, this.height(x, z)); }

  build() {
    const G = 32, g = new THREE.InstancedBufferGeometry(), p = [], idx = [];
    for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) p.push(i, 0, j);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const a = j * (G + 1) + i, b = a + 1, c = a + G + 1, d = c + 1; if ((i + j) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx);
    this.inst = new THREE.InstancedBufferAttribute(new Float32Array(900 * 4), 4); this.inst.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aNode', this.inst); this.geo = g;
    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: { ...U, uPads: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uPadL: { value: new THREE.Vector4() } },
      vertexShader: COMMON + HEIGHT + /* glsl */`in vec4 aNode; out vec3 vW; out vec2 vP; out float vH;
        void main(){ float cell = aNode.z / 32.; vec2 g = position.xz, xz = aNode.xy + g * cell; float d = length(vec3(xz.x, 0., xz.y) - vec3(uCamPos.x, 0., uCamPos.z)), k = smoothstep(aNode.w * .62, aNode.w * .96, d);
          xz -= fract(g * .5) * 2. * cell * k; float h = heightAt(xz); vP = xz; vH = h; vec2 e = xz - uCamPos.xz; vW = vec3(xz.x, h - dot(e, e) * EARTH_K, xz.y); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
      fragmentShader: COMMON + ATMO + HEIGHT + CLOUD_SHADOW + BIOME + /* glsl */`in vec3 vW; in vec2 vP; in float vH; out vec4 o; uniform vec4 uPads[2]; uniform vec4 uPadL;
        void main(){
          vec2 uv = vP / WORLD + .5; vec4 nt = texture(uNormalTex, uv); vec3 N = vec3(nt.x * 2. - 1., 0., nt.y * 2. - 1.); N.y = sqrt(max(.02, 1. - dot(N.xz, N.xz))); float ny = N.y;
          vec3 ax = texture(uAuxTex, uv).rgb; float dist = length(uCamPos - vW), nearF = exp(-dist / 5200.);
          vec4 n0 = texture(uNoise2D, vP / 1900.), n1 = texture(uNoise2D, vP / 233.), n2 = texture(uNoise2D, vP / 31.), nw = texture(uNoise2D, vec2(vP.x + vP.y * .3, vH * 2.2) / 610.);
          float m = n0.r * .5 + n1.r * .3 + n2.r * .2, cav = (nt.z - .5) * 2.;
          // detail relief, finer than the height map can carry
          float dA = n1.a * .7 + n2.g * .4; vec2 e = vec2(6., 0.); float dX = texture(uNoise2D, (vP + e) / 233.).a * .7 - n1.a * .7, dZ = texture(uNoise2D, (vP + e.yx) / 233.).a * .7 - n1.a * .7;
          float steep = 1. - smoothstep(.50, .70, ny + (n1.g - .5) * .18 + (n0.g - .5) * .16);
          N = normalize(N - vec3(dX, 0., dZ) * (1.1 + 1.6 * steep) * mix(.45, 1., nearF)); N = normalize(N + vec3(n2.r - .5, 0., n2.g - .5) * .5 * nearF);
          vec3 grass = mix(vec3(.052, .078, .020), vec3(.105, .108, .036), saturate(n0.g * 1.3 - .25)); grass = mix(grass, vec3(.150, .128, .060), smoothstep(.45, .8, n0.a) * .55 * (1. - ax.r));
          float strata = texture(uNoise2D, vec2(n0.r * .6, (vH + n0.g * 130.) / 260.)).g; vec3 rock = mix(vec3(.088, .078, .070), vec3(.215, .182, .150), saturate(strata * .9 + (nw.a - .5) * .5)); rock *= .72 + .5 * n1.b;
          vec3 soil = vec3(.150, .108, .070); vec3 alb = mix(grass, soil, smoothstep(.55, .9, ax.g + n1.g * .35 - .15) * .5); alb = mix(alb, rock, steep);
          alb = mix(alb, rock * 1.1, smoothstep(uSnow * .60, uSnow * .92, vH + (m - .5) * 500.) * .85);
          float fo = forestAt(vP, vH, ny); float can = texture(uNoise2D, vP / 74.).b * .6 + texture(uNoise2D, vP / 29.).b * .4; vec3 tree = mix(vec3(.010, .021, .006), vec3(.043, .064, .018), can * can * 1.25) * mix(.8, 1.25, n0.g);
          alb = mix(alb, tree, fo); N = normalize(mix(N, N + vec3(dFdx(can), 0., dFdy(can)) * 0., fo));
          float cx = texture(uNoise2D, (vP + vec2(5., 0.)) / 74.).b - texture(uNoise2D, vP / 74.).b, cz = texture(uNoise2D, (vP + vec2(0., 5.)) / 74.).b - texture(uNoise2D, vP / 74.).b; N = normalize(N - vec3(cx, 0., cz) * 2.3 * fo);
          float beach = smoothstep(7.5, 2.5, vH + (n1.r - .5) * 6.) * smoothstep(.86, .95, ny); vec3 sand = mix(vec3(.46, .39, .27), vec3(.20, .16, .11), smoothstep(1.3, .1, vH)); alb = mix(alb, sand, beach);
          float riv = smoothstep(.70, .86, ax.r) * smoothstep(.8, .95, ny) * step(4., vH); alb = mix(alb, vec3(.19, .17, .14), riv * .5 * (1. - fo * .5));
          float snow = smoothstep(uSnow - 90., uSnow + 160., vH + (m - .5) * 640. - cav * -90.) * smoothstep(.52, .72, ny + (n1.r - .5) * .22); alb = mix(alb, vec3(.80, .83, .88), snow);
          float pad = 0.; for (int i = 0; i < 2; i++){ if (uPads[i].w <= 0.) continue; float A = uPadL[i]; vec2 q = vP - uPads[i].xy; vec2 r = vec2(q.x * cos(A) - q.y * sin(A), q.x * sin(A) + q.y * cos(A)); vec2 hs = vec2(uPads[i].w, uPads[i].z) * .5, k = abs(r) - hs;
            float in0 = smoothstep(3., 0., max(k.x, k.y)); vec3 ap = vec3(.085, .085, .088) * (.8 + .4 * n2.r) * (.85 + .3 * n1.r); float rw = step(abs(r.x), 23.);
            float mk = rw * step(abs(r.x), .6) * step(.5, fract(r.y / 60.)) + rw * step(21., abs(r.x)) * step(abs(r.x), 22.) + step(hs.y - 90., abs(r.y)) * step(abs(r.y), hs.y - 50.) * step(.5, fract(r.x / 6.)) * step(abs(r.x), 20.); ap = mix(ap * mix(1.5, 1., rw), vec3(.62), saturate(mk) * .8);
            alb = mix(alb, ap, in0); pad = max(pad, in0); }
          N = normalize(mix(N, vec3(0, 1, 0), pad)); snow *= 1. - pad;
          alb *= mix(1., .55, uWet * (1. - snow));
          float ao = mix(ax.b, 1., .15) * (1. - saturate(cav) * .35) * mix(1., .72 + .28 * can, fo);
          float sh = texture(uTerrShadow, uv).r * cloudShadow(vW); vec3 L = uSunDir, V = normalize(uCamPos - vW); float nl = saturate(dot(N, L)); vec3 sun = sunAtAlt(vH) * sh;
          vec3 E = sun * nl + mix(ambientSide() * .62, ambientUp(), N.y * .5 + .5) * ao + sunAtAlt(0.) * max(L.y, 0.) * vec3(.05, .055, .035) * ao;
          vec3 col = alb / PI * E; col += tree * fo * sun * pow(saturate(dot(V, -L) * .5 + .5), 4.) * .16;
          float gl = mix(mix(60., 14., snow), 90., uWet), sp = pow(saturate(dot(N, normalize(L + V))), gl) * (gl + 8.) / 25. * mix(mix(.010, .05, snow), .06, uWet * (1. - snow)); col += sun * nl * sp;
          o = vec4(col, 1.);
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.material); this.mesh.frustumCulled = false; this.scene.add(this.mesh); this.makeTrees();
  }

  update(camera, leaf = 320, detail = 2.6) {
    const n = [], a = this.inst.array, c = camera.position, fr = (this.fr ||= new THREE.Frustum()), m = (this.mm ||= new THREE.Matrix4()), box = (this.box ||= new THREE.Box3()); fr.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); let k = 0;
    const go = (x, z, s) => {
      const dx = Math.max(x - c.x, 0, c.x - x - s), dz = Math.max(z - c.z, 0, c.z - z - s), far = (Math.hypot(dx, dz) + s) ** 2 * 7.86e-8; box.min.set(x, -210 - far, z); box.max.set(x + s, 2600, z + s); if (!fr.intersectsBox(box)) return;
      const d = Math.hypot(dx, dz, Math.max(0, c.y - 2600)); if (s > leaf && d < s * detail) { const h = s / 2; go(x, z, h); go(x + h, z, h); go(x, z + h, h); go(x + h, z + h, h); return; }
      if (k < 900) { a[k * 4] = x; a[k * 4 + 1] = z; a[k * 4 + 2] = s; a[k * 4 + 3] = s * 2 * detail; k++; }
    };
    const R = WORLD / 2, S = WORLD / 4; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) go(-R + i * S, -R + j * S, S);
    this.geo.instanceCount = k; this.inst.needsUpdate = true; this.nodes = k;
  }

  // Trees place themselves on the GPU: a grid that follows the camera, planted
  // wherever the ground shader says there is forest.
  makeTrees() {
    const make = (n, step, r0, r1, detail) => {
      const base = new THREE.IcosahedronGeometry(1, detail), p = base.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = 1 + .22 * Math.sin(x * 7 + z * 5) * Math.cos(y * 6 + x * 3); p.setXYZ(i, x * q, y * q, z * q); } base.computeVertexNormals();
      const g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('normal', base.attributes.normal); g.instanceCount = n * n;
      const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...U, uGrid: { value: new THREE.Vector4(n, step, r0, r1) } },
        vertexShader: COMMON + HEIGHT + BIOME + /* glsl */`uniform vec4 uGrid; out vec3 vN, vW; out float vR, vY; void main(){ int n = int(uGrid.x); vec2 c = floor(uCamPos.xz / uGrid.y) + vec2(gl_InstanceID % n, gl_InstanceID / n) - uGrid.x * .5; vec2 h2 = hash22(mod(c, 4096.)), xz = (c + .5 + (h2 - .5) * .95) * uGrid.y; float d = length(vec3(xz.x, uCamPos.y, xz.y) - uCamPos);
          gl_Position = vec4(2., 2., 2., 1.); vN = vec3(0); vW = vec3(0); vR = 0.; vY = 0.; if (d < uGrid.z || d > uGrid.w) return; vec3 q0 = vec3(xz.x, 0., xz.y); vec4 cp = projectionMatrix * viewMatrix * vec4(xz.x, max(0., uCamPos.y * .3), xz.y, 1.);
          float h = heightAt(xz); if (h < 5.) return; vec4 nt = textureLod(uNormalTex, xz / WORLD + .5, 0.); float ny = sqrt(max(0., 1. - pow(nt.x * 2. - 1., 2.) - pow(nt.y * 2. - 1., 2.))); float f = forestAt(xz, h, ny), r = hash12(mod(c, 4096.) + 7.3); if (f < r * .9 + .06) return;
          float s = (4.2 + 4.8 * hash12(mod(c, 4096.) + 3.1)) * (1. - smoothstep(uGrid.w * .82, uGrid.w, d)) * uGrid.y / 13.; float a = r * 6.283; mat2 R = mat2(cos(a), sin(a), -sin(a), cos(a)); vec3 p = position; p.xz = R * p.xz; p.y = p.y * 1.15 + .75; vec3 w = vec3(xz.x, h, xz.y) + p * s; vec2 e = w.xz - uCamPos.xz; w.y -= dot(e, e) * EARTH_K;
          vN = normal; vN.xz = R * vN.xz; vW = w; vR = hash12(mod(c, 4096.) + 1.7); vY = position.y * .5 + .5; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
        fragmentShader: COMMON + ATMO + HEIGHT + CLOUD_SHADOW + /* glsl */`in vec3 vN, vW; in float vR, vY; out vec4 o; uniform float uWet; void main(){ vec3 N = normalize(vN), L = uSunDir, V = normalize(uCamPos - vW); vec3 alb = mix(vec3(.022, .038, .010), vec3(.066, .080, .022), vR) * mix(.35, 1.1, vY) * mix(1., .7, uWet); float sh = texture(uTerrShadow, vW.xz / WORLD + .5).r * cloudShadow(vW);
          float nl = saturate(dot(N, L) * .75 + .25); vec3 sun = sunAtAlt(vW.y) * sh; vec3 c = alb / PI * (sun * nl + ambientUp() * mix(.25, 1., vY)); c += alb * sun * pow(saturate(dot(V, -L)), 3.) * vY * .25; o = vec4(c, 1.); }` });
      const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; this.scene.add(mesh); return mesh;
    };
    this.trees = [make(120, 13, 0, 760, 1), make(190, 19, 740, 1780, 0)];
  }
  setTrees(level) { this.trees[0].visible = level > 0; this.trees[1].visible = level > 1; }
}
