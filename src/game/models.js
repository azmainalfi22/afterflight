import * as THREE from 'three';
import { glb } from '../engine/glb.js';
import { U } from '../engine/gpu.js';

// Every vehicle in the game. `await loadModels(onProgress, names)`, then `make(name)` as often as needed: copies share
// geometry and materials, only the node tree is new. Named nodes are in `userData.parts`.
// Hard points (nozzle_*, gun, tip_*, pylon_*, light_*, eye, ...) are direct children of the root, so their
// `.position` is in the aircraft's own space. Moving parts carry their hinge as `userData.axis`.

const BASE = new URL('../../assets/models/', import.meta.url);
export const MODELS = ['sb3d', 'cockpit', 'viper', 'wasp', 'hive', 'anvil', 'destroyer', 'obsidian', 'siphon', 'missile', 'sam', 'meteor', 'serpent', 'manta', 'viper_lod', 'wasp_lod'];
/** What any flight shows within its first minute. Everything else is fetched behind the title, or when a flight asks for it. */
export const FIRST = ['sb3d', 'cockpit', 'viper', 'wasp', 'viper_lod', 'wasp_lod', 'missile'];
const lib = {}, busy = {}, lit = new Set(), HULLS = { obsidian: 15, siphon: 11, hive: 7, destroyer: 6 };         // size in metres of the large plates
let SHIELD = null;
let night = -1, LIGHT = null;
// Called once before loading: what makes a material catch the light of explosions (material, is it a cockpit).
export function litWith(fn) { LIGHT = fn; }

export async function loadModels(onProgress = () => {}, names = MODELS) {
  const tell = () => { let a = 0, b = 0; for (const n of names) { const q = busy[n]; a += q.done ? q.of : Math.min(q.got, q.of * .97); b += q.of; } onProgress(b ? a / b : 1); };
  await Promise.all(names.map(async n => {
    const q = busy[n] ||= { got: 0, of: 7e5, done: false, tell: new Set() }; q.tell.add(tell);                      // one download, however many wait for it
    await (q.job ||= glb(new URL(n + '.glb', BASE).href, (got, of) => { q.got = got; if (of) q.of = of; for (const f of q.tell) f(); }, /cockpit|_pit$|^sb3d$/.test(n) ? 1024 : 0).then(g => { lib[n] = prepare(n, g.scene); q.done = true; if (night >= 0) { const v = night; night = -1; setNight(v); } }, e => { console.error('model', n, e); lib[n] = placeholder(n); delete busy[n]; })); q.tell.delete(tell);
    if (busy[n]) tell();
  }));
  setNight(U.uNight?.value ?? 0);
}

export const has = name => name in lib;
/** Every texture of these models, so that they can be handed to the graphics card before the first of them flies past. */
export function textures(names) { const T = new Set(); for (const n of names) lib[n]?.traverse(o => { for (const m of [o.material].flat()) if (m) for (const k in m) if (m[k]?.isTexture) T.add(m[k]); }); return [...T]; }

/** The loaded files themselves, so that their shaders can be built before the first of them flies in. */
export const roots = names => names.map(n => lib[n]).filter(Boolean);

export function make(name) {
  const src = lib[name] || (busy[name] ? placeholder(name) : (console.warn('no model', name), lib[name] = placeholder(name)));
  const o = src.clone(true); index(o); return o;
}

// ------------------------------------------------------------------ helpers for moving parts
const Q = new THREE.Quaternion(), A = new THREE.Vector3(), D = Math.PI / 180;
/** Turn one part about its hinge by `rad`. */
export function hinge(part, rad) { if (part?.userData.axis) part.quaternion.setFromAxisAngle(A.fromArray(part.userData.axis), rad); }

/** Stick and lever positions to control surfaces. pitch > 0 nose up, roll > 0 right wing down, yaw > 0 nose right (-1..1); flap, brake 0..1. */
export function setSurfaces(o, { pitch = 0, roll = 0, yaw = 0, flap = 0, brake = 0 } = {}) {
  const p = o.userData.parts; if (!p) return;
  hinge(p.elevon_r, (-pitch * 22 + -roll * 9) * D); hinge(p.elevon_l, (-pitch * 22 + roll * 9) * D);
  hinge(p.aileron_r, (-roll * 24 + flap * 12) * D); hinge(p.aileron_l, (roll * 24 + flap * 12) * D);
  hinge(p.flap_r, (flap * 34 - roll * 8) * D); hinge(p.flap_l, (flap * 34 + roll * 8) * D);
  hinge(p.rudder_r, (yaw * 24 + brake * 22) * D); hinge(p.rudder_l, (-yaw * 24 + brake * 22) * D);
  hinge(p.vane_r, (pitch * 14 + roll * 5) * D); hinge(p.vane_l, (pitch * 14 - roll * 5) * D);
  if (p.airbrake) hinge(p.airbrake, brake * (p.airbrake.userData.max || 50) * D);
}

/** Deflections as the flight model gives them (`f.surf`, radians, + is trailing edge down or right; airbrake 0..1). */
export function flySurfaces(o, s) {
  const p = o.userData.parts, M = o.userData.moving; if (!M) return;
  for (let i = 0; i < M.length; i++) { const n = M[i]; hinge(p[n], n === 'airbrake' ? s.airbrake * (p.airbrake.userData.max || 50) * D : n === 'rudder_l' ? -s[n] : s[n]); }
}
/** Many copies in one draw call per material: `s.set(i, position, quaternion, scale)`, then `s.show(n)`. Add `s.object` to the scene. */
export function swarm(name, max) {
  const src = lib[name], object = new THREE.Group(), list = []; src.updateMatrixWorld(true); object.name = name + '_swarm';
  src.traverse(c => { if (!c.isMesh) return; const m = new THREE.InstancedMesh(c.geometry, c.material, max); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; list.push([m, c.matrixWorld.clone()]); object.add(m); });
  const a = new THREE.Matrix4(), b = new THREE.Matrix4(), v = new THREE.Vector3();
  return { object, set(i, p, q, k = 1) { a.compose(p, q, v.set(k, k, k)); for (const [m, w] of list) m.setMatrixAt(i, b.multiplyMatrices(a, w)); }, show(n) { for (const [m] of list) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; } } };
}
/** Hands on stick and throttle in the cockpit: pitch, roll -1..1, throttle 0..1. */
export function setControls(o, pitch, roll, throttle) {
  const p = o.userData.parts; if (p.stick) p.stick.rotation.set(pitch * .10, 0, -roll * .11); if (p.throttle) p.throttle.position.z = (o.userData.throttle0 ??= p.throttle.position.z) + .05 - throttle * .10;
}

const MOVING = ['aileron_l', 'aileron_r', 'elevon_l', 'elevon_r', 'rudder_l', 'rudder_r', 'flap_l', 'flap_r', 'airbrake', 'vane_l', 'vane_r'];
const ease = (a, b, t) => { t = Math.min(1, Math.max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Landing gear: t = 0 up and closed, 1 down and locked. Doors lead, legs follow. */
export function setGear(o, t) {
  const p = o.userData.parts; if (!p?.gear) return; p.gear.visible = t > .12;
  for (const k of o.userData.doors) hinge(p[k], ease(0, .35, t) * p[k].userData.max * D);
  for (const k of o.userData.legs) hinge(p[k], (1 - ease(.2, 1, t)) * p[k].userData.max * D);
}
/** Weapon bay doors, 0 closed .. 1 open. */
export function setBay(o, t) { const p = o.userData.parts; for (const k of o.userData.bays) hinge(p[k], ease(0, 1, t) * p[k].userData.max * D); }
/** Glow inside the engines, 0 idle .. 1 full burner. The first call gives this aircraft its own burner material. */
export function setHeat(o, t) {
  const m = own(o, 'burner'); if (m) m.emissiveIntensity = m.userData.glow * (.05 + 1.6 * t * t);
}
/** The destroyer's rail gun filling up, 0..1. */
export function setCharge(o, t) { const m = own(o, 'charge'); if (m) m.emissiveIntensity = m.userData.glow * (.03 + 1.8 * t * t); }
/** Any named part on its own light: `setGlow(siphon, 'heart', 0..1)`. 1 is as built. */
export function setGlow(o, part, k) { const m = own(o, part); if (m) m.emissiveIntensity = m.userData.glow * k; }
// The first call gives the parts whose name starts with `key` a material of their own on this one copy.
function own(o, key) {
  const all = o.userData.own ||= {}; if (key in all) return all[key]; let m = null; const p = o.userData.parts;
  for (const k in p) if (k.startsWith(key)) p[k].traverse(c => { if (c.isMesh) { if (!m) { m = c.material.clone(); m.onBeforeCompile = c.material.onBeforeCompile; m.customProgramCacheKey = c.material.customProgramCacheKey; m.userData = { ...c.material.userData }; } c.material = m; } });
  return all[key] = m;
}
/** Lamps, formation strips and lit windows: 0 day .. 1 night. Shared by every model. */
export function setNight(amount) { if (Math.abs(amount - night) < .004) return; night = amount; for (const m of lit) m.emissiveIntensity = m.userData.glow * (m.userData.day + (1 - m.userData.day) * amount); }

// ------------------------------------------------------------------ paint
// One program for all paints: colours and pattern are numbers. Each part knows where it sits on the jet at rest, so a pattern runs on across flaps and fins.
const PAINT_F = /* glsl */`
in vec3 vPt, vPtN; uniform float uPk; uniform vec3 uPa, uPb, uPc, uPm; vec3 ptGlow = vec3(0.);
float ptH(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ptN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(ptH(i), ptH(i + vec2(1., 0.)), f.x), mix(ptH(i + vec2(0., 1.)), ptH(i + 1.), f.x), f.y); }
float ptTri(vec2 p){ vec2 g = vec2(p.x + p.y * .58, p.y * 1.16), c = floor(g), f = fract(g); return ptH(c * 1.7 + step(1., f.x + f.y) * 7.3 + 3.1); }
float ptEdge(vec2 p){ vec2 n = floor(p), f = fract(p); float a = 9., b = 9.; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){ vec2 g = vec2(i, j), r = g + vec2(ptH(n + g), ptH(n + g + 57.)) - f; float d = dot(r, r); if (d < a){ b = a; a = d; } else if (d < b) b = d; } return sqrt(b) - sqrt(a); }
vec3 ptColour(vec3 p, vec3 n, out float line){
  line = 0.; bool top = abs(n.x) < .75; vec2 q = top ? p.xz : p.yz + vec2(3.7, 0.); float ax = abs(q.x);
  if (uPk < 1.5){ float t = ptTri(vec2(ax, q.y) / 2.5), u = ptTri(vec2(ax, q.y) / 1.25 + 9.); t = t > .66 ? u : t * 1.5; return t < .42 ? uPa : t < .74 ? uPc : uPb; }
  if (uPk < 2.5){ float t = clamp((p.z + 6.5 + ax * .55) / 14., 0., 1.) * 7.; float i = floor(t), f = fract(t); vec3 k = i < 1. ? uPa : mix(mix(uPa, uPc, clamp(i / 3., 0., 1.)), uPb, clamp((i - 2.) / 4., 0., 1.)); return mix(k, uPa, step(f, .55 - i * .085) * step(.5, i)); }
  if (uPk < 3.5){ float w = q.y * 1.15 + ax * .8 + ptN(vec2(ax, q.y) * .8) * 2.6, s = sin(w * 2.1), k = .28 + .5 * ptN(vec2(ax, q.y) * .37 + 5.) - .35 * smoothstep(.4, 3.5, ax); float e = fwidth(s) + .02; vec3 c = mix(uPa, uPc, smoothstep(-.3, -.75, n.y)); return mix(c, uPb, smoothstep(k - e, k + e, s)); }
  if (uPk < 4.5){ float d = abs(fract((q.y - ax * .9) * .17) - .5) / .17, e = fwidth(q.y) + .004; line = smoothstep(.045 + e, .045, d); return mix(uPa, uPc, line); }
  if (uPk < 5.5) return uPa;
  vec2 w = vec2(ax, q.y * .62) * .62; w += .16 * vec2(ptN(w * 5.), ptN(w * 5. + 9.)); float d = ptEdge(w), e = fwidth(d), m = smoothstep(.32, .78, ptN(vec2(ax, q.y) * .42 + 2.)); line = smoothstep(.012 + .05 * m + e, .004, d) * (.12 + .88 * m); return mix(mix(uPa, uPb, ptTri(vec2(ax, q.y))), uPc, line);
}`;
const PAINTED = new WeakMap(), BARE = /gear|wheel|burner|nozzle|pilot|seat|door/;
/** Paint one copy of a jet. p: a record of paints.js, or null for the skin it came with. */
export function paint(o, p) {
  if (!o?.traverse) return; let L = PAINTED.get(o); if (!L) { if (!p?.kind) return; L = coats(o); PAINTED.set(o, L); } const on = !!p?.kind; for (const [m, own, coat] of L) { m.material = on ? coat : own; if (!on) continue; const u = coat.userData.u; u.uPk.value = p.kind; for (const [n, k] of [['uPa', 'a'], ['uPb', 'b'], ['uPc', 'c']]) { const c = C.set(p[k]); u[n].value.set(c.r, c.g, c.b); } u.uPm.value.set(p.metal ?? 0, p.rough ?? .5, p.glow || 0); }
}
const C = new THREE.Color();
function coats(o) {
  o.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(o.matrixWorld).invert(), k = 19 / (o.userData.size?.z || 19), L = [], fit = new THREE.Matrix4().makeScale(k, k, k).multiply(inv);
  o.traverse(m => {
    if (!m.isMesh || !/_skin$/.test(m.material.name)) return; for (let q = m; q && q !== o; q = q.parent) if (BARE.test(q.name)) return; const own = m.material, coat = own.clone(), u = { uPk: { value: 0 }, uPa: { value: new THREE.Vector3() }, uPb: { value: new THREE.Vector3() }, uPc: { value: new THREE.Vector3() }, uPm: { value: new THREE.Vector3() }, uPr: { value: fit.clone().multiply(m.matrixWorld) } };
    coat.userData = { ...own.userData, u }; const first = own.onBeforeCompile, key = own.customProgramCacheKey;
    coat.onBeforeCompile = (s, r) => {
      first?.call(own, s, r); Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nout vec3 vPt, vPtN; uniform mat4 uPr;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPt = (uPr * vec4(position, 1.)).xyz; vPtN = normalize(mat3(uPr) * normal);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + PAINT_F).replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      { const vec3 W = vec3(.21, .72, .07); float was = dot(diffuseColor.rgb, W), mean = dot(texture2D(map, vMapUv, 4.5).rgb, W), fine = clamp(was / max(mean, .01), .35, 1.45), on = smoothstep(.012, .03, mean) * (1. - .85 * smoothstep(.55, .8, metalnessFactor)), line; vec3 c = ptColour(vPt, normalize(vPtN), line);
        diffuseColor.rgb = mix(diffuseColor.rgb, c * mix(1., fine, .85), on); metalnessFactor = mix(metalnessFactor, uPm.x, on); roughnessFactor = mix(roughnessFactor, clamp(uPm.y + (roughnessFactor - .5) * .35, .06, 1.), on); ptGlow = uPc * line * uPm.z * on; }`).replace('#include <lights_physical_fragment>', 'totalEmissiveRadiance += ptGlow;\n#include <lights_physical_fragment>');
    }; coat.customProgramCacheKey = () => 'paint' + (key ? key.call(own) : ''); if (own.userData.glow) lit.add(coat); L.push([m, own, coat]);
  }); return L;
}

// ------------------------------------------------------------------ preparing a loaded file
function index(o) {
  const parts = {}, doors = [], legs = [], bays = [];
  o.traverse(c => { if (c !== o && c.name && !c.isMesh) parts[c.name] = c; }); 
  for (const k in parts) { if (k.startsWith('door_')) doors.push(k); else if (k.startsWith('gear_')) legs.push(k); else if (/^bay(_[lr])?$/.test(k) && parts[k].userData.max) bays.push(k); }
  o.userData = { ...o.userData, parts, doors, legs, bays, moving: MOVING.filter(n => parts[n]?.userData.axis), own: undefined, throttle0: undefined };
}
function prepare(name, scene) {
  const root = scene.children.length === 1 ? scene.children[0] : scene; root.removeFromParent(); root.name = name;
  const seen = new Set(), pit = name === 'cockpit' || name.endsWith('_pit');
  root.traverse(c => {
    if (!c.isMesh) return; const m = c.material, glass = m.transparent; c.castShadow = !glass; c.receiveShadow = true; c.frustumCulled = true;
    if (m.name.endsWith('_shield')) { c.material = SHIELD ||= shieldMaterial(); c.castShadow = c.receiveShadow = false; c.renderOrder = 5; return; }
    if (seen.has(m)) return; seen.add(m); if (HULLS[name] && m.map && !glass) plating(m, HULLS[name]);
    for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) if (m[k]) m[k].anisotropy = 8;
    if (m.emissiveMap || m.emissive?.getHex()) { m.userData.glow = m.emissiveIntensity; m.userData.day = m.userData.day ?? .35; lit.add(m); }
    // The engine blacks out faint values in emissive maps, because compression noise times 60 shows on the enemy hulls. This map runs at 8, and its faint values are the floodlit fins.
    if (/^(sb3d|wagtail|shearwater|ironbark|southerly|umbra)_skin$/.test(m.name)) { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#ifdef USE_EMISSIVEMAP\ntotalEmissiveRadiance *= texture2D(emissiveMap, vEmissiveMapUv).rgb;\n#endif'); }; m.customProgramCacheKey = () => 'softglow'; }
    if (m.name.endsWith('_glass')) canopyGlass(m, pit ? .12 : .8); if (pit && m.name.endsWith('_canopy')) canopyGlass(m, 0, .35);
    if (pit && m.userData.glow) m.userData.day = .3;
    if (m.name.endsWith('_decal')) { m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -2; }
    if (LIGHT && !glass && m.isMeshStandardMaterial) LIGHT(m, pit);
  });
  index(root); setGear(root, 0); const s = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3()); root.userData = { size: { x: s.x, y: s.y, z: s.z } }; return root;                              // clone() copies userData through JSON, so node links must not stay on it
}
/** Glass keeps its full highlight however clear it is: only the tint is blended, reflections are added on top. */
export function canopyGlass(m, rim = .8, shine = 1) {
  m.transparent = true; m.depthWrite = false; m.side = THREE.FrontSide; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  const uGlass = { value: new THREE.Vector3(rim, shine, .10) };                              // z: glass scatters almost nothing, it tints and reflects
  m.onBeforeCompile = s => { s.uniforms.uGlass = uGlass; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uGlass;').replace('#include <opaque_fragment>', `float fr = pow(1. - saturate(dot(normalize(vViewPosition), normal)), 4.); float al = mix(diffuseColor.a, 1., fr * uGlass.x);
    gl_FragColor = vec4(totalDiffuse * al * uGlass.z + totalSpecular * uGlass.y + totalEmissiveRadiance, al);`); }; m.customProgramCacheKey = () => 'canopy';
}
/** Plating drawn in real metres on top of the texture, so a hull hundreds of metres long still has hatches and seams up close. Fades out before it can shimmer. */
function plating(m, big) {
  const uPlate = { value: new THREE.Vector2(big, big * .26) };
  m.onBeforeCompile = s => {
    s.uniforms.uPlate = uPlate;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nout vec3 vPl, vPn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPl = position * length(modelMatrix[0].xyz); vPn = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      in vec3 vPl, vPn; uniform vec2 uPlate; float plH(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      vec4 plate(vec2 p, float S, float fw){ float k = 1. - smoothstep(.10, .34, fw / S); if (k <= 0.) return vec4(0.); vec2 q = p / S; float r = floor(q.y); q.x += plH(vec2(r, S)) * 7.; vec2 c = floor(q), f = fract(q); float h = plH(c + S); if (h > .62){ float a = step(.5, f.x); f.x = fract(f.x * 2.); c.x += a * .5; } vec2 e = min(f, 1. - f) * S * vec2(h > .62 ? .5 : 1., 1.); float d = min(e.x, e.y), w = S * .007; float hatch = step(.80, h) * smoothstep(fw, 0., abs(max(abs(f.x - .5), abs(f.y - .5)) - .28) * S - w * .5); return vec4(max(1. - smoothstep(w, w + fw, d), hatch * .7), plH(c * 3.1 + 7.) - .5, step(.975, plH(c + 91.)) * step(abs(f.x - .5), .30) * step(abs(f.y - .5), .055), 1.) * k; }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      vec3 pa = abs(vPn); vec2 pp = pa.z > max(pa.x, pa.y) ? vPl.xy : pa.y > pa.x ? vPl.xz : vPl.zy; float pf = max(length(dFdx(pp)), length(dFdy(pp))); vec4 p1 = plate(pp, uPlate.x, pf), p2 = plate(pp + 3.7, uPlate.y, pf); float lit = min(1., dot(totalEmissiveRadiance, vec3(1.)));
      diffuseColor.rgb *= (1. + p1.y * .34 + p2.y * .26) * (1. - max(p1.x, p2.x * .8) * .62); roughnessFactor = clamp(roughnessFactor + p1.y * .22 + p2.y * .24, .08, 1.);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1., .06, .02) * p2.z * 5. * step(dot(totalEmissiveRadiance, vec3(1.)), .5);');
  }; m.customProgramCacheKey = () => 'plating';
}
/** Obsidian's shield: honeycomb that lights up at the rim. `mesh.material.uniforms.uHit` 0..1 makes all of it flare. */
function shieldMaterial() {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uHit: { value: 0 } },
    vertexShader: 'varying vec3 vP, vN, vV; void main(){ vP = position * length(modelMatrix[0].xyz); vec4 w = modelMatrix * vec4(position, 1.); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vP, vN, vV; uniform float uTime, uHit; float hex(vec2 p){ const vec2 s = vec2(1., 1.7320508); vec4 c = floor(vec4(p, p - vec2(.5, 1.)) / s.xyxy) + .5; vec4 h = vec4(p - c.xy * s, p - (c.zw + .5) * s); vec2 q = abs(dot(h.xy, h.xy) < dot(h.zw, h.zw) ? h.xy : h.zw); return .5 - max(q.x, dot(q, s * .5)); }
      void main(){ vec3 n = normalize(vN); float f = pow(1. - abs(dot(n, normalize(vV))), 2.6); vec2 p = vec2(atan(vP.x, vP.z) * 26., vP.y * .13); float e = hex(p), w = fwidth(e) + .02, l = 1. - smoothstep(.03, .03 + w, e); float wave = .5 + .5 * sin(vP.y * .05 - uTime * 1.7 + sin(vP.x * .02) * 2.); gl_FragColor = vec4(vec3(1., .10, .04) * (f * (.5 + l * 1.5 * wave) + l * .022 * wave + uHit * (l * 3. + .5)), 1.); }` });
}
function placeholder(name) { const g = new THREE.Group(), s = { obsidian: 200, siphon: 150, hive: 60, destroyer: 75, anvil: 14, wasp: 1.5, missile: 1.5, meteor: 3 }[name] || 7; g.name = name; const m = new THREE.Mesh(new THREE.ConeGeometry(s * .4, s * 2, 8).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x888888 })); g.add(m); index(g); return g; }
