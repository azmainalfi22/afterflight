// Puts models, exhaust, vapour and smoke on the units the simulation moves.
import { Vector3, Quaternion, Euler, Object3D, Group, Mesh, Matrix4, InstancedMesh, TorusGeometry, CylinderGeometry, IcosahedronGeometry, BoxGeometry, PlaneGeometry, DataTexture, MeshBasicMaterial, MeshStandardMaterial, AdditiveBlending, Color, DynamicDrawUsage } from 'three';
import * as MODELS from './models.js';

const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), q1 = new Quaternion(), q2 = new Quaternion(), e1 = new Euler(), m1 = new Matrix4(), m2 = new Matrix4(), ONE = new Vector3(1, 1, 1), UP = new Vector3(0, 1, 0), NOTHING = new Vector3(0, 0, 0), COL = new Color(), clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const MODEL = { ace: 'viper', howler: 'anvil' }, NOZZLE = { sb3d: .46, viper: .5, anvil: .62, missile: .11 };
const { setSurfaces, setHeat, setNight } = MODELS;
const MOVING = ['aileron_l', 'aileron_r', 'elevon_l', 'elevon_r', 'rudder_l', 'rudder_r', 'flap_l', 'flap_r', 'airbrake', 'vane_l', 'vane_r'];

// Simple shapes with the right part names, for models that are not there yet.
const box = (g, n, x, y, z, w, h, d, c, e = 0) => { const m = new Mesh(new BoxGeometry(w, h, d), new MeshStandardMaterial({ color: c, roughness: .55, metalness: .5, emissive: e ? 0xff7a20 : 0, emissiveIntensity: e })); m.position.set(x, y, z); if (n) { const o = new Group(); o.name = n; o.position.set(x, y, z); m.position.set(0, 0, 0); o.add(m); g.userData.parts[n] = o; g.add(o); } else g.add(m); return m; };
const STAND = {
  siphon(g) { const r = new Mesh(new TorusGeometry(88, 7, 10, 60).rotateX(Math.PI / 2), new MeshStandardMaterial({ color: 0x2a2f36, metalness: .7, roughness: .4 })); g.add(r); const o = new Group(); o.name = 'ring'; g.userData.parts.ring = o; g.add(o); for (let i = 0; i < 6; i++) { const m = new Mesh(new BoxGeometry(5, 5, 80), r.material); m.position.set(Math.sin(i * 1.047) * 46, -8, Math.cos(i * 1.047) * 46); m.rotation.y = i * 1.047; g.add(m); } const h = new Group(); h.name = 'heart'; h.position.y = -26; h.add(new Mesh(new IcosahedronGeometry(15, 1), new MeshStandardMaterial({ color: 0x201810, emissive: 0xffa030, emissiveIntensity: 9 }))); g.userData.parts.heart = h; g.add(h); },
  anchor(g) { box(g, '', 0, 0, 0, 9, 22, 9, 0x30363c); box(g, '', 0, 0, 0, 22, 4, 22, 0x262b30); box(g, 'lamp', 0, 12, 0, 6, 3, 6, 0x201810, 12); },
  bomb(g) { box(g, '', 0, 0, 0, 2.6, 2.6, 8, 0x3a3f44); box(g, '', 0, 0, 4, 5, .4, 2, 0x50565c); box(g, 'lamp', 0, 1.6, 0, .8, .8, .8, 0x401008, 30); },
  hive(g) { box(g, '', 0, 0, 0, 44, 15, 104, 0x3a4046); box(g, '', 0, 8, -8, 20, 7, 62, 0x2c3136); box(g, '', 0, 0, 38, 92, 4, 30, 0x343a40); for (const [n, x, z] of [['bay_1', -15, -22], ['bay_2', 15, 2], ['bay_3', -15, 26]]) box(g, n, x, -7.6, z, 15, 3, 22, 0x101214, .1); for (const [n, x, y, z] of [['engine_1', -26, 1, 48], ['engine_2', 26, 1, 48], ['engine_3', -11, 4, 58], ['engine_4', 11, 4, 58]]) box(g, n, x, y, z, 9, 9, 16, 0x1c2024, 6); },
};
// Pieces of the big machines that also stand or fall on their own: the clamp a siphon leg holds on to, and the bomb out of the Anvil's belly.
const piece = (M, from, part, k, x, y, z, lamp) => { let src; try { src = M.make(from).userData.parts[part]; } catch { return null; } if (!src?.children.length && !src?.isMesh) return null; const g = new Group(), o = src.clone(true); g.userData.parts = {}; o.position.set(x * k, y * k, z * k); o.quaternion.identity(); o.scale.setScalar(k); o.visible = true; g.add(o); box(g, 'lamp', 0, lamp[0], 0, lamp[1], lamp[2], lamp[1], 0x201008, 40); return g; };
const OWN = { anchor: M => piece(M, 'siphon', 'anchor_1', .3, -1.9, 113.4, -13.5, [33, 5, 3]), bomb: M => piece(M, 'anvil', 'bomb', 2.6, 0, 0, .2, [2.6, .9, .6]) };
function stand(name) { const g = new Group(); g.name = name; g.userData.parts = {}; (STAND[name] || (q => box(q, '', 0, 0, 0, 6, 2, 9, 0x50565c)))(g); return g; }

// Many copies of one small model in a couple of draw calls.
class Flock {
  constructor(src, cap) { this.n = 0; this.cap = cap; this.parts = []; src.updateMatrixWorld(true); const inv = new Matrix4().copy(src.matrixWorld).invert(); src.traverse(o => { if (!o.isMesh) return; const m = new InstancedMesh(o.geometry, o.material, cap); m.instanceMatrix.setUsage(DynamicDrawUsage); m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; m.count = 0; this.parts.push({ m, k: new Matrix4().multiplyMatrices(inv, o.matrixWorld), same: false }); }); }
  into(scene) { for (const p of this.parts) scene.add(p.m); return this; }
  begin() { this.n = 0; }
  put(m) { if (this.n >= this.cap) return; for (const p of this.parts) p.m.setMatrixAt(this.n, m2.multiplyMatrices(m, p.k)); this.n++; }
  end() { for (const p of this.parts) { p.m.count = this.n; p.m.visible = this.n > 0; if (this.n) { p.m.instanceMatrix.clearUpdateRanges?.(); p.m.instanceMatrix.addUpdateRange?.(0, this.n * 16); p.m.instanceMatrix.needsUpdate = true; } } }
}

class Look {
  constructor(g, kind) {
    const M = g.models, name = MODEL[kind] || kind; let made = OWN[name]?.(M) || null; if (!made) try { made = M.make(name); } catch { made = stand(name); } const o = this.obj = made, P = this.parts = o.userData.parts || {}, fx = g.fx; this.kind = kind; this.fly = kind in NOZZLE; o.updateMatrixWorld(true); const at = n => P[n] ? P[n].getWorldPosition(new Vector3()).applyMatrix4(m1.copy(o.matrixWorld).invert()) : null; this.at = at;
    this.moving = MOVING.some(n => P[n]?.userData.axis); this.set = { pitch: 0, roll: 0, yaw: 0, flap: 0, brake: 0 };
    const jets = []; for (const n in P) if (/^nozzle/.test(n)) jets.push(at(n)); if (!jets.length && kind === 'missile') jets.push(new Vector3(0, 0, 1.5)); if (jets.length && NOZZLE[kind]) this.plume = fx.plume(o, jets, o.userData.nozzleRadius || NOZZLE[kind]);
    this.tips = [at('tip_l'), at('tip_r')]; if (kind === 'sb3d' || kind === 'viper' || kind === 'ace') { this.cone = fx.cone(o, kind === 'sb3d' ? 15 : 12); const s = this.tips; if (s[0] && s[1]) this.vap = fx.vapour(o, s.map(t => [new Vector3(t.x * .22, t.y, t.z - 4.5), new Vector3(t.x * .9, t.y, t.z)])); }
    this.trails = [null, null]; this.smoke = null; this.fire = null; this.lit = false;
  }
  // Everything that would keep burning when the model goes back on the shelf.
  rest() { this.obj.visible = false; this.plume?.set(0, 0); this.cone?.set(0); this.vap?.set(0); for (let i = 0; i < 2; i++) { this.trails[i]?.end(); this.trails[i] = null; } this.smoke?.end(); this.smoke = null; this.fire?.end(); this.fire = null; this.rock = null; this.obj.scale.set(1, 1, 1); }
}

export class Visuals {
  constructor(g) { this.g = g; this.shelf = {}; this.used = new Map(); this.gates = null; this.beat = 0; }
  // Build what a fight needs before it starts, so nothing hitches in the air.
  warm(list) { for (const [k, n] of list) { const S = this.shelf[k] ||= []; while (S.length < n) { const l = new Look(this.g, k); l.rest(); this.g.engine.scene.add(l.obj); S.push(l); } } }
  take(kind) { const S = this.shelf[kind] ||= []; let l = S.pop(); if (!l) { l = new Look(this.g, kind); this.g.engine.scene.add(l.obj); } l.obj.visible = true; return l; }
  drop(u) { const l = this.used.get(u); if (!l) return; l.rest(); this.used.delete(u); (this.shelf[l.kind] ||= []).push(l); u.look = null; }
  clear() { for (const u of [...this.used.keys()]) this.drop(u); if (this.gates) this.gates.count = 0; }
  // Back to the menu: nothing of the fight may stay in the sky behind it.
  hideAll() { this.clear(); if (this.far) this.far.visible = this.far.glow.visible = false; for (const F of this.flock ? [this.flock.near, this.flock.far] : []) if (F) { F.begin(); F.end(); } for (const m of this.bolt || []) { m.count = 0; m.visible = false; } for (const c of this.g.nova.cores) this.coreOff(c); }

  update(a, dt) {
    const g = this.g, fx = g.fx, cam = g.engine.camera.position; this.beat += dt; const puff = this.beat > .045; if (puff) this.beat = 0;
    const S = this.flock ||= this.herd(), B = this.bolt ||= this.boltMesh(); S.near.begin(); S.far?.begin();
    for (const u of g.units) {
      if (u.gone) continue; if (u.k.small) { v1.lerpVectors(u.prev, u.pos, a); m1.makeBasis(u.right, u.up, v2.copy(u.fwd).negate()).setPosition(v1); (S.far && v1.distanceToSquared(cam) > 2.2e5 ? S.far : S.near).put(m1); continue; } let l = this.used.get(u); if (!l) { l = this.take(u.kind); this.used.set(u, l); u.look = l; if (u.scale) l.obj.scale.setScalar(u.scale); }
      const o = l.obj, f = u.f; if (f) { o.position.copy(f.rPos); o.quaternion.copy(f.rQuat); } else { o.position.lerpVectors(u.prev, u.pos, a); o.quaternion.copy(u.quat); if (u.tilt) { e1.set(u.tilt.x, 0, u.tilt.z); o.quaternion.multiply(q1.setFromEuler(e1)); } if (u.spin) o.quaternion.multiply(q1.setFromAxisAngle(v1.set(.4, .8, .3).normalize(), g.time * u.spin)); }
      o.visible = !(u.player && g.rig.inside); const d2 = o.position.distanceToSquared(cam), near = d2 < 3.6e7;
      if (f) {
        const V = f.vapour; if (l.moving && near) { const s = l.set; s.pitch = f.de * 2; s.roll = f.da * 2.3; s.yaw = -f.dr * 2; s.flap = f.flp; s.brake = f.brk; setSurfaces(o, s); if (u.player || d2 < 4e5) setHeat(o, Math.max(f.power * .35, f.wetness)); }
        const on = u.alive ? 1 : 0; l.plume?.set(u.player && g.rig.inside ? 0 : f.power * on * (f.fuel > 0 ? 1 : 0), f.wetness * on); if (near) { l.cone?.set(V.cone); l.vap?.set(V.wing); }
        if (l.tips[0]) for (let i = 0; i < 2; i++) { const want = near && V.tips > .12; if (want) { if (!l.trails[i]) l.trails[i] = fx.trail('contrail'); l.trails[i].push(v1.copy(l.tips[i]).applyQuaternion(o.quaternion).add(o.position), V.tips); } else if (l.trails[i]) { l.trails[i].end(); l.trails[i] = null; } }
      }
      const hurt = !u.alive || u.burn || u.hp < u.max * .4 && u.team === 1; if (f && hurt && near) { if (!l.smoke) l.smoke = fx.trail('damage'); l.smoke.push(v1.copy(u.fwd).multiplyScalar(-u.radius * .55).add(o.position), u.alive ? .45 + .4 * (1 - u.hp / u.max) : 1); if (!u.alive || u.hp < u.max * .2) { if (!l.fire) l.fire = fx.trail('fire'); l.fire.push(v1, 1); } } else if (l.smoke && !hurt) { l.smoke.end(); l.smoke = null; }
      if (u.k.ship && puff && near) { if (!u.alive || u.hp < u.max * .5) { const p = u.parts[1 + (g.tick >> 3) % (u.parts.length - 1)]; if (p.dead || !u.alive) { u.point(p.x, p.y, p.z, v1); if (fx.flame && g.rnd() < .5) fx.flame(v1, v2.set(2, 5, 1), 4); else fx.smoke(v1, v2.set(3, 7, 1), 7, .9); } } }
      if (puff && near && u.alive) { const w = u.k.ship ? u.hot && u.part('reactor') : u.kind === 'siphon' ? u.part('heart') : null; if (w && !w.immune && !w.dead) fx.flash(u.point(w.x, w.y, w.z, v1), u.k.ship ? 14 : 40); }
      if (u.kind === 'siphon') this.siphon(u, l); else if (u.kind === 'anvil' && l.parts.bomb) l.parts.bomb.visible = !u.brain?.dropped; if (u.boss) this.fortress(u, l, puff, dt); else if (u.kind === 'hive') this.carrier(u, l, puff);
      if (u.rock && l.rock) l.rock.pos.copy(o.position);
    }
    for (const m of g.weapons.missiles) if (m.obj) { m.obj.obj.position.lerpVectors(m.prev, m.pos, a); q1.setFromUnitVectors(v1.set(0, 0, -1), m.dir); m.obj.obj.quaternion.copy(q1); m.obj.plume?.set(m.burning ? 1 : 0, m.burning ? .6 : 0); }
    S.near.end(); S.far?.end(); this.omen(dt); this.bolts(B, a); this.coreLights(dt); this.stepGates(dt); const n = g.world.mood?.night ?? 0; if (Math.abs(n - (this.night ?? -1)) > .01) setNight(this.night = n);
  }
  herd() { const g = this.g, M = g.models, mk = n => { try { return M.make(n); } catch { return null; } }; const near = new Flock(mk('wasp') || stand('wasp'), 128).into(g.engine.scene), far = mk('wasp_lod'); return { near, far: far && M.has && far.children.length && !/Cone/.test(far.children[0].geometry?.type || '') ? new Flock(far, 128).into(g.engine.scene) : null }; }
  boltMesh() { const mk = (r, l, c) => { const m = new InstancedMesh(new CylinderGeometry(r, r * .4, l, 6, 1).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: new Color().setRGB(...c), transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false }), 160); m.instanceMatrix.setUsage(DynamicDrawUsage); m.frustumCulled = false; m.count = 0; this.g.engine.fx.add(m); return m; }; return [mk(.42, 30, [2.5, 16, 34]), mk(.15, 22, [60, 90, 120])]; }
  bolts(B, a) { let n = 0; for (const b of this.g.nova.bolts) { if (!b.on) continue; v1.lerpVectors(b.prev, b.pos, a); q1.setFromUnitVectors(v3.set(0, 0, -1), v2.copy(b.vel).normalize()); m1.compose(v1, q1, ONE); B[0].setMatrixAt(n, m1); B[1].setMatrixAt(n++, m1); } for (const m of B) { m.count = n; m.visible = n > 0; if (n) m.instanceMatrix.needsUpdate = true; } }
  // Power cores: a turning crystal with its own light.
  core(c) { if (this.g.fx.core) return; const o = c.obj = (this.spare ||= []).pop() || new Mesh(new IcosahedronGeometry(5, 0), new MeshBasicMaterial({ toneMapped: false })); o.material.color.setRGB(...({ repair: [6, 26, 9], missiles: [30, 18, 4], nova: [6, 20, 40] })[c.kind]); this.g.engine.scene.add(o); }
  coreOff(c) { if (c.obj) { c.obj.removeFromParent(); this.spare.push(c.obj); c.obj = null; } }
  coreLights(dt) { for (const c of this.g.nova.cores) if (c.obj) { c.obj.position.copy(c.pos); c.obj.rotation.set(c.t * 1.3, c.t * 2.1, 0); c.obj.scale.setScalar(1 + .15 * Math.sin(c.t * 6)); } }
  fortress(u, l, puff, dt) {
    const g = this.g, B = u.brain, P = l.parts; if (P.shield) { P.shield.visible = B.shield > 0; } for (const p of u.parts) { const n = P[p.name]; if (!n) continue; if (p.dead && n.visible && p.name[0] === 't') n.visible = false; else if (!p.dead && !n.visible) n.visible = true; if (p.dead && puff && g.rnd() < .35) { u.point(p.x, p.y, p.z, v1); if (g.fx.flame) g.fx.flame(v1, v2.copy(u.vel).multiplyScalar(.8), 6); else g.fx.smoke(v1, v2.copy(u.vel).multiplyScalar(.8), 6, .8); } }
    // open bays burn like furnaces, so they can be found from two kilometres
    if (B.phase === 1 && B.open >= 0 && puff) for (const b of B.bays) if (!b.dead) g.fx.flash(u.point(b.x, b.y - 6, b.z, v1), 22);
    if (P.core && B.phase === 2) { const k = 1 + .06 * Math.sin(g.time * (B.mode === 'wind' ? 30 : 8)) + B.glow * .1; P.core.scale.setScalar(k); if (puff && B.glow > .3) { const c = B.core; g.fx.flash(u.point(c.x, c.y, c.z, v1), 30 * B.glow); } }
  }
  carrier(u, l, puff) { const g = this.g, B = u.brain, P = l.parts; for (let i = 0; i < u.parts.length; i++) { const p = u.parts[i], n = P[p.name]; if (i && p.dead && puff && g.rnd() < .5) { u.point(p.x, p.y, p.z, v1); if (g.fx.flame) g.fx.flame(v1, v2.copy(u.vel).multiplyScalar(.6), 5); else g.fx.smoke(v1, v2.copy(u.vel).multiplyScalar(.6), 5, .8); } if (p.name[0] !== 'b') continue; const open = B.open >= 0 && B.bays.indexOf(p) >> 1 === B.open && u.alive; if (open && puff) g.fx.flash(u.point(p.x * 1.12, p.y, p.z, v1), 16 + 5 * Math.sin(g.time * 9)); if (!n || !n.isMesh && !n.children.length) continue; n.traverse(o => { if (o.isMesh && o.material.emissive) { if (!o.userData.own) { o.userData.own = true; o.material = o.material.clone(); o.material.emissive.set(0xff7a20); } o.material.emissiveIntensity = open ? 14 + 6 * Math.sin(g.time * 9) : .05; } }); } }
  // Its ring turns, and a leg that lost its anchor is gone.
  siphon(u, l) { const P = l.parts, g = this.g; if (P.ring) P.ring.rotation.y = g.time * .3; for (let i = 0; i < 3; i++) { const n = P['anchor_' + (i + 1)]; if (n) n.visible = !((u.cut || 0) >> i & 1); } if (P.heart) P.heart.scale.setScalar(u.part('heart').immune ? .72 : 1 + .06 * Math.sin(g.time * 7)); }
  missile(m) { m.obj = this.take('missile'); m.obj.obj.position.copy(m.pos); }
  missileEnd(m) { if (m.obj) { m.obj.rest(); this.shelf.missile.push(m.obj); m.obj = null; } }
  meteor(u) { const l = this.used.get(u) || this.take('meteor'); this.used.set(u, l); u.look = l; l.obj.scale.setScalar(u.scale || 1); l.rock = this.g.fx.meteor?.(u.pos, u.vel, .5 * (u.scale || 1), 12) || null; }

  // The fortress far off in the sky of every mission. It keeps its place among the clouds however far you fly, so it always seems out of reach.
  omen(dt) {
    const g = this.g, at = g.playing && !g.boss ? g.campaign.omen : null; let o = this.far; if (!at) { if (o) o.visible = o.glow.visible = false; return; }
    if (!o) { try { o = g.models.make('obsidian'); } catch { return; } this.far = o; const s = o.userData.size || { x: 190 }; o.wide = s.x; o.traverse(m => { m.castShadow = m.receiveShadow = false; m.frustumCulled = false; }); const n = 64, d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const r = Math.hypot(i % n - 31.5, (i / n | 0) - 31.5) / 32, k = Math.max(0, 1 - r); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255 * k * k * k; d[i * 4 + 3] = 255; } const t = new DataTexture(d, n, n); t.magFilter = t.minFilter = 1006; t.needsUpdate = true; o.glow = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: t, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false, fog: false })); o.glow.frustumCulled = false; g.engine.scene.add(o); g.engine.fx.add(o.glow); this.beatFar = 0; }
    const c = g.engine.camera.position, R = 9000, w = g.wp; if (at[1]) { const a = at[0] / 57.3, e = at[1] / 57.3; v1.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); } else v1.set(w.pos.x - c.x, w.pos.y - c.y, w.pos.z - c.z).normalize();
    o.visible = o.glow.visible = true; o.position.copy(c).addScaledVector(v1, R); const size = 2 * R * Math.tan(at[2] / 114.6) * (g.campaign.leg.climb ? .8 + 1.2 * clamp01((c.y - 2000) / 19000) : 1); o.scale.setScalar(size / o.wide); o.rotation.set(.12, Math.atan2(-v1.x, -v1.z) + 2.5, 0);
    this.beatFar += dt; const k = (at[2] - 1) / 5, p = .55 + .45 * Math.sin(this.beatFar * 1.1) ** 2; o.glow.position.copy(c).addScaledVector(v1, R - size * .7); o.glow.scale.setScalar(size * (.5 + .5 * k)); o.glow.quaternion.copy(g.engine.camera.quaternion); o.glow.material.color.setRGB((3 + 14 * k) * p, (.5 + 1.4 * k) * p, (.25 + .5 * k) * p);
  }

  // Navigation gates: thin rings of light that only the pilot's helmet can see.
  stepGates(dt) {
    const C = this.g.campaign, G = C.gates; if (!G.length) { if (this.gates) this.gates.count = 0; return; }
    if (!this.gates) { const m = this.gates = new InstancedMesh(new TorusGeometry(1, .016, 6, 72), new MeshBasicMaterial({ transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false }), 24); m.instanceMatrix.setUsage(DynamicDrawUsage); m.frustumCulled = false; m.setColorAt(0, COL.set(1, 1, 1)); this.g.engine.fx.add(m); }
    let n = 0; for (let i = 0; i < G.length && n < 24; i++) { const q = G[i]; q.k = q.k ?? 1; if (q.state) { q.k -= dt * 2.2; if (q.k <= 0) continue; } else if (i > C.gate + 3) continue; const next = i === C.gate, s = 62 * (q.state === 1 ? 1 + (1 - q.k) * .8 : 1); q1.setFromAxisAngle(UP, -q.a); m1.compose(v1.set(q.x, q.y, q.z), q1, v2.set(s, s, s)); this.gates.setMatrixAt(n, m1); const b = q.state === 2 ? 1.2 * q.k : q.state === 1 ? 16 * q.k : next ? 9 + 3 * Math.sin(this.g.time * 5) : 2.2; if (q.state === 2) COL.setRGB(b * 2, b * .3, b * .1); else COL.setRGB(b * .3, b, b * .75); this.gates.setColorAt(n++, COL); }
    this.gates.count = n; this.gates.instanceMatrix.needsUpdate = true; if (this.gates.instanceColor) this.gates.instanceColor.needsUpdate = true;
  }
}
