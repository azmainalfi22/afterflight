import * as THREE from 'three';
import { GLTFLoader } from 'three';
import { U } from '../engine/gpu.js';

// Every vehicle in the game. `await loadModels()` once, then `make(name)` as often as needed: copies share
// geometry and materials, only the node tree is new. Named nodes are in `userData.parts`.
// Hard points (nozzle_*, gun, tip_*, pylon_*, light_*, eye, ...) are direct children of the root, so their
// `.position` is in the aircraft's own space. Moving parts carry their hinge as `userData.axis`.

const BASE = new URL('../../assets/models/', import.meta.url);
export const MODELS = ['sb3d', 'cockpit', 'viper', 'wasp', 'hive', 'anvil', 'destroyer', 'obsidian', 'siphon', 'missile', 'sam', 'meteor', 'viper_lod', 'wasp_lod'];
const lib = {}, lit = new Set();
let night = -1;

export async function loadModels(onProgress = () => {}, names = MODELS) {
  const loader = new GLTFLoader(); let done = 0;
  await Promise.all(names.map(async n => {
    try { lib[n] = prepare(n, (await loader.loadAsync(new URL(n + '.glb', BASE).href)).scene); }
    catch (e) { console.error('model', n, e); lib[n] = placeholder(n); }
    onProgress(++done / names.length, n);
  }));
  setNight(U.uNight?.value ?? 0);
}

export const has = name => name in lib;

export function make(name) {
  const src = lib[name]; if (!src) throw new Error(`model "${name}" is not loaded`);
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
  const p = o.userData.parts; let m = o.userData.heat;
  if (!m) { m = o.userData.heat = []; for (const k in p) if (k.startsWith('burner')) p[k].traverse(c => { if (c.isMesh) { c.material = m[0] || c.material.clone(); m[0] = c.material; } }); }
  if (m[0]) m[0].emissiveIntensity = m[0].userData.glow * (.05 + 1.6 * t * t);
}
/** Lamps, formation strips and lit windows: 0 day .. 1 night. Shared by every model. */
export function setNight(amount) { if (Math.abs(amount - night) < .004) return; night = amount; for (const m of lit) m.emissiveIntensity = m.userData.glow * (m.userData.day + (1 - m.userData.day) * amount); }

// ------------------------------------------------------------------ preparing a loaded file
function index(o) {
  const parts = {}, doors = [], legs = [], bays = [];
  o.traverse(c => { if (c !== o && c.name && !c.isMesh) parts[c.name] = c; }); 
  for (const k in parts) { if (k.startsWith('door_')) doors.push(k); else if (k.startsWith('gear_')) legs.push(k); else if (/^bay(_[lr])?$/.test(k) && parts[k].userData.max) bays.push(k); }
  o.userData = { ...o.userData, parts, doors, legs, bays, moving: MOVING.filter(n => parts[n]?.userData.axis), heat: undefined, throttle0: undefined };
}
function prepare(name, scene) {
  const root = scene.children.length === 1 ? scene.children[0] : scene; root.removeFromParent(); root.name = name;
  const seen = new Set();
  root.traverse(c => {
    if (!c.isMesh) return; const m = c.material, glass = m.transparent; c.castShadow = !glass; c.receiveShadow = true; c.frustumCulled = true;
    if (seen.has(m)) return; seen.add(m);
    for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) if (m[k]) m[k].anisotropy = 8;
    if (m.emissiveMap || m.emissive?.getHex()) { m.userData.glow = m.emissiveIntensity; m.userData.day = m.userData.day ?? .35; lit.add(m); }
    if (m.name.endsWith('_glass')) canopyGlass(m, name === 'cockpit' ? .12 : .8); if (m.name === 'cockpit_canopy') canopyGlass(m, 0, .35);
    if (name === 'cockpit' && m.userData.glow) m.userData.day = .3;
    if (m.name.endsWith('_decal')) { m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -2; }
  });
  index(root); setGear(root, 0); const s = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3()); root.userData = { size: { x: s.x, y: s.y, z: s.z } }; return root;                              // clone() copies userData through JSON, so node links must not stay on it
}
/** Glass keeps its full highlight however clear it is: only the tint is blended, reflections are added on top. */
export function canopyGlass(m, rim = .8, shine = 1) {
  m.transparent = true; m.depthWrite = false; m.side = THREE.FrontSide; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float fr = pow(1. - saturate(dot(normalize(vViewPosition), normal)), 4.); float al = mix(diffuseColor.a, 1., fr * ${rim.toFixed(2)});
    gl_FragColor = vec4(totalDiffuse * al + totalSpecular * ${shine.toFixed(2)} + totalEmissiveRadiance, al);`); }; m.customProgramCacheKey = () => 'canopy' + rim + shine;
}
function placeholder(name) { const g = new THREE.Group(), s = { obsidian: 200, siphon: 150, hive: 60, destroyer: 75, anvil: 14, wasp: 1.5, missile: 1.5, meteor: 3 }[name] || 7; g.name = name; const m = new THREE.Mesh(new THREE.ConeGeometry(s * .4, s * 2, 8).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x888888 })); g.add(m); index(g); return g; }
