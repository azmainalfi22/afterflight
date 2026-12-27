import * as THREE from 'three';
import { glb } from '../engine/glb.js';
import { U } from '../engine/gpu.js';
import { COMMON, HEIGHT, CITY, LIGHTS as FLASHES, CLOUD_SHADOW } from '../engine/glsl.js';

// The famous structures of each city, one GLB per city, built by tools/blender/landmarks.
// Each vertex carries _bent (where its open sky lies, and how much of it there is) and _glow (floodlight baked at night), so
// a bridge shades itself from any sun without a shadow map and lights up with uNight.
const HOOK = { ...U, uPx: { value: .001 } };
const SHARED = COMMON.replace(/#define (PI|saturate).*\n/g, '');      // the engine's helpers, minus what three defines itself
// Every light in town hangs on the city's power; red aircraft warning lights do not.
const POWER = 'float lit_(vec2 xz){ return uNight * mix(uNight, 1., .5) * cityPower(xz); }';
const WINDOWS = 1.3;                                 // radiance of a lit window, unless the material says otherwise

const VERT_HEAD = /* glsl */`${SHARED}attribute vec4 _bent; attribute vec3 _glow; varying vec4 vBent; varying vec3 vFlood, vWp; uniform float uPx;\n`;
// Members thinner than about half a pixel would sparkle and break up, so far ones are drawn a little wider.
const VERT_THIN = /* glsl */`#include <begin_vertex>
#ifdef USE_INSTANCING
  float far_ = distance((modelMatrix * instanceMatrix * vec4(0., 0., position.z, 1.)).xyz, uCamPos) * uPx; transformed.xy *= clamp(vec2(far_) / vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz)), 1., 6.);
#endif`;
const VERT_POS = /* glsl */`#include <project_vertex>
#ifdef USE_INSTANCING
  vec4 wp_ = modelMatrix * instanceMatrix * vec4(transformed, 1.);
#else
  vec4 wp_ = modelMatrix * vec4(transformed, 1.);
#endif
  vWp = wp_.xyz; vBent = vec4(normalize(mat3(modelMatrix) * _bent.xyz), _bent.w); vFlood = _glow; vec2 e_ = wp_.xz - uCamPos.xz; mvPosition.xyz -= viewMatrix[1].xyz * dot(e_, e_) * EARTH_K; gl_Position = projectionMatrix * mvPosition;`;

const FRAG_HEAD = /* glsl */`#ifndef saturate
#define saturate(a) clamp(a, 0., 1.)
#endif
${SHARED}${POWER}
varying vec4 vBent; varying vec3 vFlood, vWp; uniform float uWet, uFloodK, uWinK; uniform sampler2D uNoise2D; uniform vec4 uFacade;
${HEIGHT}${CITY}${FLASHES}${CLOUD_SHADOW}`;
// Weather and dirt: long soft stains, so repeated textures never look repeated; rain darkens and polishes.
const FRAG_WEAR = /* glsl */`if (uFacade.x < 0.) diffuseColor.rgb *= .03; else {
#include <map_fragment>
}
  vec2 wq = vec2(vWp.x * .8 + vWp.z * .6, vWp.y * .55 + vWp.x * .3 - vWp.z * .4); float wear = texture2D(uNoise2D, wq / 170.).r * .6 + texture2D(uNoise2D, wq / 31.).g * .4; diffuseColor.rgb *= mix(1., .80 + .40 * wear, GRIME) * mix(1., .72, uWet * GRIME);`;
const FRAG_ROUGH = /* glsl */`#include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor * mix(1., .85 + .3 * wear, GRIME), min(roughnessFactor, .22), uWet * .7);`;
const FRAG_GLOW = /* glsl */`float nightK = uNight > 0. ? lit_(vWp.xz) : 0.;
#ifdef USE_EMISSIVEMAP
  if (uFacade.x < 0.){                      // street screens: one of 16 pictures each, changed every few seconds, still bright in daylight
    vec2 id = floor(vMapUv), f = fract(vMapUv); float h = hash12(id + 2.3), t = uTime * (.10 + .12 * h) + h * 40.; vec2 dx = dFdx(vMapUv) * .25, dy = dFdy(vMapUv) * .25; f = clamp(f, .008, .992) * .25;
    float n0 = floor(hash12(id + floor(t) * 1.7) * 16.), n1 = floor(hash12(id + floor(t + 1.) * 1.7) * 16.); vec3 a = textureGrad(emissiveMap, vec2(mod(n0, 4.), floor(n0 / 4.)) * .25 + f, dx, dy).rgb, b = textureGrad(emissiveMap, vec2(mod(n1, 4.), floor(n1 / 4.)) * .25 + f, dx, dy).rgb;
    totalEmissiveRadiance = mix(a, b, smoothstep(.93, 1., fract(t))) * uWinK * max(nightK, .3 * cityPower(vWp.xz)); }
  else { float pane = texture2D(emissiveMap, vEmissiveMapUv).g; vec2 q = vMapUv * uFacade.xy, id = floor(q), fw = fwidth(q); float fade = smoothstep(.45, 1.5, max(fw.x, fw.y));
    float a = hash12(id + 3.7), floor_ = hash12(vec2(id.y, floor(id.x / 9.) + 71.)), share = uFacade.z >= 1. ? 1. : uFacade.z * (.55 + .9 * floor_), on = step(a, share); float lum = on * mix(.35 + 1.1 * hash12(id + 19.1), .85 + .3 * hash12(id + 19.1), step(1., uFacade.z)); vec3 tone = mix(vec3(1., .62, .30), vec3(.86, .93, 1.), step(.72, hash12(id * 1.7 + 5.)) * (1. - min(uFacade.w, 1.))); tone = uFacade.w > 1.5 ? vColor.rgb : mix(tone, mix(vec3(.92, .88, .82), vec3(1., .72, .42), uFacade.w), fade);
    totalEmissiveRadiance = tone * pane * mix(lum, uFacade.z * .85, fade) * nightK * uWinK; }
#endif
  totalEmissiveRadiance += diffuseColor.rgb * (vFlood * vFlood * uFloodK * nightK + pointLights(vWp, inverseTransformDirection(normal, viewMatrix)));`;
const SUN = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= shade_;');
// The open part of the sky is a cone round vBent; the sun counts while it stands inside it.
const FRAG_LIGHT = /* glsl */`float rim_ = 1. - clamp(vBent.w * 1.04, 0., 1.), shade_ = smoothstep(rim_ - .30, rim_ + .08, dot(normalize(vBent.xyz), uSunDir)); shade_ = min(shade_, cityShadow(vWp, inverseTransformDirection(normal, viewMatrix))) * terrainShadow(vWp.xz) * cloudShadow(vWp);
${SUN}`;
const FRAG_AO = /* glsl */`{ float ao = clamp(vBent.w * 1.05 + .04, 0., 1.), nv = saturate(dot(geometryNormal, geometryViewDir)); reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= saturate(pow(nv + ao, exp2(-16. * material.roughness - 1.)) - 1. + ao); }`;

function dress(m) {
  const x = m.userData, f = x.facade || [1, 1, 0, 0], own = { uFloodK: { value: x.glow || 0 }, uWinK: { value: x.lum || WINDOWS }, uFacade: { value: new THREE.Vector4(...f) } }, grime = (x.grime ?? 1).toFixed(2);
  for (const t of [m.map, m.normalMap, m.roughnessMap, m.emissiveMap]) if (t) t.anisotropy = 8;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, HOOK, own); const swap = (src, a, b) => src.replace(`#include <${a}>`, b);
    let v = s.vertexShader.replace('void main() {', VERT_HEAD + '\nvoid main() {'); v = swap(v, 'begin_vertex', VERT_THIN); s.vertexShader = swap(v, 'project_vertex', VERT_POS);
    let g = `#define GRIME ${grime}\n` + s.fragmentShader.replace('void main() {', FRAG_HEAD + '\nvoid main() {'); g = swap(g, 'map_fragment', FRAG_WEAR); g = swap(g, 'roughnessmap_fragment', FRAG_ROUGH); g = swap(g, 'emissivemap_fragment', FRAG_GLOW); g = swap(g, 'lights_fragment_begin', FRAG_LIGHT); s.fragmentShader = swap(g, 'aomap_fragment', FRAG_AO);
  };
  m.customProgramCacheKey = () => 'landmark' + grime; return m;
}

// Lamps are points: never smaller than a pixel or so, dimmed to match, so a far bridge is still a string of lights.
const LAMP = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: HOOK,
  vertexShader: /* glsl */`${COMMON}${POWER}
    in vec3 color; in vec4 _lamp; uniform float uPx; flat out vec3 vC;
    void main(){ vec4 w = modelMatrix * vec4(position, 1.); vec3 d = uCamPos - w.xyz; float r = length(d), on = mix(_lamp.w, 1., uNight * mix(uNight, 1., .5)); if (_lamp.z <= 0.) on *= cityPower(w.xz); else on *= smoothstep(.0, .12, sin((uTime * .42 + _lamp.z) * 6.2832) - .35);
      vec4 p = modelViewMatrix * vec4(position, 1.); p.xyz -= viewMatrix[1].xyz * dot(d.xz, d.xz) * EARTH_K; p.xyz *= 1. - min(.5, (_lamp.x + .3) / max(r, 1.)); gl_Position = on < .004 ? vec4(2., 2., 2., 1.) : projectionMatrix * p;
      float px = 2. * _lamp.x / (max(r, 1.) * uPx * 2.), size = clamp(px, 1.7, 90.); gl_PointSize = size; float k = min(1., px / size); vC = color * _lamp.y * on * max(k * k, .0006); }`,
  fragmentShader: /* glsl */`precision highp float; flat in vec3 vC; out vec4 o; void main(){ float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; o = vec4(vC * (.35 + .65 * smoothstep(1., .4, d)), 1.); }` });

const size = new THREE.Vector2();
function measure(r, scene, cam) { const t = r.getRenderTarget(), h = t ? t.height : r.getDrawingBufferSize(size).y; HOOK.uPx.value = .5 * 2 / (cam.projectionMatrix.elements[5] * h); }     // half a pixel, as metres per metre of distance

// Thousands of beams and cables in one draw call would all go to the graphics card, wherever the player looks. They are sorted into blocks of about a kilometre, each one drawn only
// while it is in view, longest beams first: from afar those shorter than two or three pixels are left out.
const BLOCK = 900, one = new THREE.Matrix4(), box = new THREE.Box3(), at = new THREE.Vector3();
function blocks(m) {
  const n = m.count, M = m.instanceMatrix.array, g = m.geometry, cells = new Map(), long = new Float32Array(n); g.computeBoundingBox(); const s = g.boundingBox.getSize(new THREE.Vector3());
  for (let i = 0; i < n; i++) { const o = i * 16; long[i] = Math.max(s.x * Math.hypot(M[o], M[o + 1], M[o + 2]), s.y * Math.hypot(M[o + 4], M[o + 5], M[o + 6]), s.z * Math.hypot(M[o + 8], M[o + 9], M[o + 10])); const k = Math.floor(M[o + 12] / BLOCK) + ',' + Math.floor(M[o + 14] / BLOCK); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); }
  for (const list of cells.values()) {
    list.sort((a, b) => long[b] - long[a]); const c = list.length, h = new THREE.BufferGeometry(), cut = (a, w) => { const r = new a.constructor(c * w); list.forEach((i, k) => { for (let j = 0; j < w; j++) r[k * w + j] = a[i * w + j]; }); return r; }; h.setIndex(g.index);
    for (const k in g.attributes) { const a = g.attributes[k]; h.setAttribute(k, a.isInstancedBufferAttribute ? new THREE.InstancedBufferAttribute(cut(a.array, a.itemSize), a.itemSize, a.normalized, a.meshPerAttribute) : a); }
    const b = new THREE.InstancedMesh(h, m.material, 0); b.instanceMatrix = new THREE.InstancedBufferAttribute(cut(M, 16), 16); if (m.instanceColor) b.instanceColor = new THREE.InstancedBufferAttribute(cut(m.instanceColor.array, m.instanceColor.itemSize), m.instanceColor.itemSize, m.instanceColor.normalized);
    b.name = m.name; b.position.copy(m.position); b.quaternion.copy(m.quaternion); b.scale.copy(m.scale); b.receiveShadow = true; const L = Float32Array.from(list, i => long[i]); box.makeEmpty(); for (let k = 0; k < c; k++) { b.getMatrixAt(k, one); box.expandByPoint(at.setFromMatrixPosition(one)); } b.count = c; b.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); b.boundingSphere.radius += L[0] + 40;
    b.onBeforeRender = (r, scene, cam) => { measure(r, scene, cam); let least = 6; if (cam.isPerspectiveCamera) { at.copy(b.boundingSphere.center).applyMatrix4(b.matrixWorld); least = Math.max(0, at.distanceTo(cam.position) - b.boundingSphere.radius) * HOOK.uPx.value * 5; } let lo = 0, hi = c; while (lo < hi) { const q = lo + hi >> 1; if (L[q] >= least) lo = q + 1; else hi = q; } b.count = lo; };
    m.parent.add(b);
  }
  m.removeFromParent();
}

const cache = new Map();
/** City-local group: metres, y above the sea. userData.collide: boxes; userData.bridges: spans the map must leave out; userData.sites: circles where nothing else may stand or grow. */
export function loadLandmarks(city, onProgress) {
  if (!cache.has(city)) cache.set(city, glb(new URL(`../../assets/landmarks/${city}.glb`, import.meta.url).href, onProgress, 1024).then((gltf) => {
    const g = gltf.scene, seen = new Set(); g.name = 'landmarks-' + city;
    g.traverse((o) => { if (!o.isMesh && !o.isPoints) return; o.onBeforeRender = measure; if (o.isPoints) { o.material = LAMP; return; } o.receiveShadow = true; if (!seen.has(o.material)) { seen.add(o.material); dress(o.material); } });
    const many = []; g.traverse(o => { if (o.isInstancedMesh && o.count > 400) many.push(o); }); many.forEach(blocks); g.userData.collide ||= []; g.userData.bridges ||= []; g.userData.sites ||= []; return g;
  }));
  return cache.get(city);
}
