// Puts models, exhaust, vapour and smoke on the units the simulation moves.
import { Vector3, Quaternion, Euler, Group, Mesh, Matrix4, InstancedMesh, TorusGeometry, IcosahedronGeometry, BoxGeometry, MeshStandardMaterial, Color, DynamicDrawUsage } from 'three';
import * as MODELS from './models.js';
import { JETS } from './jets.js';
import { worn } from './paints.js';
import { store } from '../ui/store.js';

const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3(), q1 = new Quaternion(), q2 = new Quaternion(), e1 = new Euler(), m1 = new Matrix4(), m2 = new Matrix4(), ONE = new Vector3(1, 1, 1), UP = new Vector3(0, 1, 0), NOTHING = new Vector3(0, 0, 0), COL = new Color();
const MODEL = { ace: 'viper', howler: 'anvil' }, NOZZLE = { ...Object.fromEntries(JETS.map(j => [j.model, j.nozzle || .46])), viper: .5, anvil: .62, missile: .11 };
const { flySurfaces, setBay, setHeat, setNight } = MODELS;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
// Where the blaster's muzzles seem to be: on the wing roots from outside, just ahead of the canopy for the pilot.
const MUZZLE = [[-2.4, -.35, -2.6], [2.4, -.35, -2.6]], AHEAD = [[-1.9, -.55, -10.5], [1.9, -.55, -10.5]];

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
// One named part of a model as a model of its own.
const bit = (M, from, part) => { const g = new Group(); g.userData.parts = {}; let o = null; try { o = M.make(from).userData.parts[part]; } catch { /* not loaded: a plain shape stands in */ } if (!o) { box(g, '', 0, 0, 0, 20, 20, 18, 0x33363c); return g; } o.position.set(0, 0, 0); g.add(o); return g; };
OWN.serpent = M => { const o = M.make('serpent'), P = o.userData.parts || {}; for (const n of ['link', 'tail']) { P[n]?.removeFromParent(); delete P[n]; } return o; };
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
    this.moving = !!o.userData.moving?.length; this.bays = !!o.userData.bays?.length; this.bay = 0; this.open = 0;
    const jets = []; for (const n in P) if (/^nozzle/.test(n)) jets.push(at(n)); if (!jets.length && kind === 'missile') jets.push(new Vector3(0, 0, 1.5)); if (jets.length && NOZZLE[kind]) this.plume = fx.plume(o, jets, o.userData.nozzleRadius || NOZZLE[kind]);
    this.tips = [at('tip_l'), at('tip_r')]; const ours = JETS.some(j => j.model === kind); if (ours || kind === 'viper' || kind === 'ace') { this.cone = fx.cone(o, ours ? 15 : 12); const s = this.tips; if (s[0] && s[1]) this.vap = fx.vapour(o, s.map(t => [new Vector3(t.x * .22, t.y, t.z - 4.5), new Vector3(t.x * .9, t.y, t.z)])); }
    if (ours) this.charge = fx.charge(o, MUZZLE.map(m => new Vector3(...m)));
    this.trails = [null, null]; this.smoke = null; this.fire = null; this.lit = false;
  }
  // Everything that would keep burning when the model goes back on the shelf.
  rest() { this.obj.visible = false; this.shape?.off(); this.shape = null; this.charge?.set(0); this.bay = 0; if (this.parts.bomb) this.parts.bomb.visible = true; this.plume?.set(0, 0); this.cone?.set(0); this.vap?.set(0); for (let i = 0; i < 2; i++) { this.trails[i]?.end(); this.trails[i] = null; } this.smoke?.end(); this.smoke = null; this.fire?.end(); this.fire = null; this.rock = null; this.obj.scale.set(1, 1, 1); }
}

export class Visuals {
  constructor(g) { this.g = g; this.shelf = {}; this.used = new Map(); this.burning = new Map(); this.gates = null; this.beat = 0; }
  // Build what a fight needs before it starts, so nothing hitches in the air.
  warm(list) { for (const [k, n] of list) { const S = this.shelf[k] ||= []; while (S.length < n) { const l = new Look(this.g, k); l.rest(); this.g.engine.scene.add(l.obj); S.push(l); } } }
  // One painted jet for the loading screen to build its shaders with, so that the first look from outside does not halt the flight.
  painted() { const g = this.g, M = g.models, p = worn(store.progress.hangar, g.jet?.id); if (!p.kind || !M.paint || !M.has(g.player.model)) return []; const o = M.make(g.player.model); M.paint(o, p); return [o]; }
  take(kind) { const S = this.shelf[kind] ||= []; let l = S.pop(); if (!l) { l = new Look(this.g, kind); this.g.engine.scene.add(l.obj); } l.obj.visible = true; return l; }
  drop(u) { const l = this.used.get(u); if (!l) return; l.rest(); this.used.delete(u); (this.shelf[l.kind] ||= []).push(l); u.look = null; }
  clear() { this.burning.clear(); this.wet = this.wisp = this.here = this.glass = 0; const E = this.g.engine; E.canopy = E.rainHere = 0; E.gusty = 1; for (const u of [...this.used.keys()]) this.drop(u); for (const b of this.g.nova.bolts) b.tr = -1; if (this.gates) this.gates.count = 0; }
  // Back to the menu: nothing of the fight may stay in the sky behind it.
  hideAll() { this.clear(); if (this.far) this.far.visible = false; for (const F of [this.flock?.near, this.flock?.far, this.coils?.ring, this.coils?.tail]) if (F) { F.begin(); F.end(); } for (const b of this.g.nova.bolts) b.tr = -1; }

  update(a, dt) {
    const g = this.g, fx = g.fx, cam = g.engine.camera.position; this.beat += dt; const puff = this.beat > .045; if (puff) this.beat = 0;
    const S = this.flock ||= this.herd(); S.near.begin(); S.far?.begin(); if (this.coils) { this.coils.ring.begin(); this.coils.tail.begin(); }
    for (const u of g.units) {
      if (u.gone) continue; if (u.k.coil) { this.coil(u, a, cam); continue; } if (u.k.pearl) { this.pearl(u, a, cam); continue; } if (u.k.small) { v1.lerpVectors(u.prev, u.pos, a); m1.makeBasis(u.right, u.up, v2.copy(u.fwd).negate()).setPosition(v1); if (u.scale) m1.scale(v2.setScalar(u.scale)); this.ember(u, v1, cam); (S.far && v1.distanceToSquared(cam) > 2.2e5 * (u.scale || 1) ? S.far : S.near).put(m1); continue; } let l = this.used.get(u); if (!l) { l = this.take(u.model || u.kind); this.used.set(u, l); if (l.plume) g.models.paint?.(l.obj, u.player ? worn(store.progress.hangar, g.jet?.id) : null); u.look = l; if (u.scale) l.obj.scale.setScalar(u.scale); }
      const o = l.obj, f = u.f; if (f) { o.position.copy(f.rPos); o.quaternion.copy(f.rQuat); if (u.player && g.dodge.on) o.quaternion.multiply(q1.setFromAxisAngle(v1.set(0, 0, 1), -g.dodge.angle)); } else { o.position.lerpVectors(u.prev, u.pos, a); o.quaternion.copy(u.quat); if (u.tilt) { e1.set(u.tilt.x, 0, u.tilt.z); o.quaternion.multiply(q1.setFromEuler(e1)); } if (u.spin) o.quaternion.multiply(q1.setFromAxisAngle(v1.set(.4, .8, .3).normalize(), g.time * u.spin)); }
      o.visible = !(u.player && g.rig.inside); const d2 = o.position.distanceToSquared(cam), near = d2 < 3.6e7;
      if (f) {
        const V = f.vapour; if (l.moving && near) { flySurfaces(o, f.surf); if (u.player || d2 < 4e5) setHeat(o, Math.max(f.power * .35, f.wetness)); }
        if (l.bays) { l.bay = Math.max(0, l.bay - dt); const w = l.bay > 0 ? 1 : 0; if (l.open !== w) { l.open += clamp(w - l.open, -dt * 2.2, dt * 5); setBay(o, l.open); } }
        if (l.parts.bomb) l.parts.bomb.visible = !u.brain?.dropped;
        const on = u.alive ? 1 : 0; l.plume?.set(u.player && g.rig.inside ? 0 : f.power * on * (f.fuel > 0 ? 1 : 0), f.wetness * on); if (near) { l.cone?.set(V.cone); l.vap?.set(V.wing); }
        if (l.tips[0]) for (let i = 0; i < 2; i++) { const want = near && V.tips > .12; if (want) { if (!l.trails[i]) l.trails[i] = fx.trail('contrail'); l.trails[i].push(v1.copy(l.tips[i]).applyQuaternion(o.quaternion).add(o.position), V.tips); } else if (l.trails[i]) { l.trails[i].end(); l.trails[i] = null; } }
      }
      const hurt = !u.alive || u.burn || u.hp < u.max * .4 && u.team === 1; if (f && hurt && near) { if (!l.smoke) l.smoke = fx.trail('damage'); l.smoke.push(v1.copy(u.fwd).multiplyScalar(-u.radius * .55).add(o.position), u.alive ? .45 + .4 * (1 - u.hp / u.max) : 1); if (!u.alive || u.hp < u.max * .2) { if (!l.fire) l.fire = fx.trail('fire'); l.fire.push(v1, 1); } } else if (l.smoke && !hurt) { l.smoke.end(); l.smoke = null; }
      if (u.k.ship && puff && near) { if (!u.alive || u.hp < u.max * .5) { const p = u.parts[1 + (g.tick >> 3) % (u.parts.length - 1)]; if (p.dead || !u.alive) { u.point(p.x, p.y, p.z, v1); if (fx.flame && g.rnd() < .5) fx.flame(v1, v2.set(2, 5, 1), 4); else fx.smoke(v1, v2.set(3, 7, 1), 7, .9); } } }
      if (near && u.alive) { const w = u.k.ship ? u.hot && u.part('reactor') : u.kind === 'siphon' ? u.part('heart') : null; if (w && !w.immune && !w.dead) { const k = 1 + .25 * Math.sin(g.time * 11); fx.shine(u.point(w.x, w.y, w.z, v1), u.k.ship ? 26 : 60, 150 * k, 62 * k, 20 * k); } }
      if (u.kind === 'anvil' && g.campaign.leg?.storm) l.shape ||= fx.silhouette(o);
      if (u.kind === 'siphon') this.siphon(u, l); else if (u.kind === 'serpent') this.serpent(u, l, cam); else if (u.kind === 'manta') this.manta(u); if (u.boss) this.fortress(u, l, puff, dt); else if (u.kind === 'hive') this.carrier(u, l, puff);
      if (u.rock && l.rock) l.rock.pos.copy(o.position);
    }
    for (const m of g.weapons.missiles) if (m.obj) { m.obj.obj.position.lerpVectors(m.prev, m.pos, a); q1.setFromUnitVectors(v1.set(0, 0, -1), m.dir); m.obj.obj.quaternion.copy(q1); m.obj.plume?.set(m.burning ? 1 : 0, m.burning ? .6 : 0); }
    if (this.coils) { this.coils.ring.end(); this.coils.tail.end(); } S.near.end(); S.far?.end(); this.omen(dt); this.bolts(a, dt); this.stepGates(dt); this.charging(); this.sky(dt); this.fires(dt); const n = g.world.mood?.night ?? 0; if (Math.abs(n - (this.night ?? -1)) > .01) setNight(this.night = n);
  }
  // A pearl: a hot white heart in a pink glow, beating. The manta's bays glow the same way before it lets go. Close to the eye it grows no further: it must not cover the picture.
  pearl(u, a, cam) { const v = v1.lerpVectors(u.prev, u.pos, a), k = Math.min(1, u.brain.t * 5, v.distanceTo(cam) / 85) * (1 + .16 * Math.sin(this.g.time * 9 + u.id)); this.g.fx.shine(v, 14 * k, 26 * k, 1.6 * k, 15 * k, 'soft'); this.g.fx.shine(v, 6.4 * k, 80 * k, 26 * k, 62 * k, 'hot'); }
  manta(u) { const s = u.scale || 1, k = u.tell || 0, c = .25 + k * k * (1 + .3 * Math.sin(this.g.time * 31)); for (let i = 0; i < 6; i++) { if (u.part(i & 1 ? 'bay_l' : 'bay_r').dead) continue; u.point((i & 1 ? -1 : 1) * [3.55, 5.75, 7.85][i >> 1] * s, [.16, .28, .47][i >> 1] * s, [5.9, 5.3, 4.95][i >> 1] * s, v1); this.g.fx.shine(v1, (1.5 + 2.6 * k) * s, 36 * c, 4 * c, 20 * c, 'soft'); } this.g.fx.shine(u.point(0, .22 * s, 8.6 * s, v1), 2.2 * s, 34, 11, 3, 'soft'); }
  // A drone is small. From afar you see its burning engine, which never gets smaller than a few pixels; the ones that dive on the city burn red.
  ember(u, at, cam) {
    const d = at.distanceTo(cam), s = u.scale || 1; if (!u.alive || d < 90 * s || d > 4600) return; const dive = u.brain?.dive, far = smooth(90 * s, 420 * s, d) * (1 - smooth(3200, 4600, d)), k = far * (dive ? 1.4 + .6 * Math.sin(this.g.time * 17 + u.id) : 1), r = Math.max(1.6, d * (dive ? .021 : .016));
    v3.copy(at).addScaledVector(u.fwd, -1.9 * s); if (dive) this.g.fx.shine(v3, r, 70 * k, 7 * k, 3 * k, 'star'); else this.g.fx.shine(v3, r, 40 * k, 12 * k, 2 * k, 'star');
  }
  herd() { const g = this.g, M = g.models, mk = n => { try { return M.make(n); } catch { return null; } }; const near = new Flock(mk('wasp') || stand('wasp'), 128).into(g.engine.scene), far = mk('wasp_lod'); return { near, far: far && M.has && far.children.length && !/Cone/.test(far.children[0].geometry?.type || '') ? new Flock(far, 128).into(g.engine.scene) : null }; }
  // Nova bolts are tracers of light that are steered along with the shot they belong to.
  bolts(a, dt) {
    const g = this.g, fx = g.fx, P = g.player; for (const b of g.nova.bolts) {
      if (!b.on) { if (b.tr >= 0) { fx.killTracer(b.tr); b.tr = -1; } continue; } const fresh = !(b.tr >= 0) || b.life > b.was; if (fresh && b.tr >= 0) fx.killTracer(b.tr); b.was = b.life;
      v1.lerpVectors(b.prev, b.pos, a).addScaledVector(b.vel, -dt); if (fresh) { b.tr = fx.tracer(v1, b.vel, 'nova'); fx.muzzle(v2.copy(b.prev), v3.copy(b.vel).sub(P.vel).normalize(), P.vel, 'nova'); } else fx.steerTracer(b.tr, v1, b.vel);
    }
  }
  charging() { const g = this.g, l = this.used.get(g.player), C = l?.charge; if (!C) return; const at = g.rig.inside ? AHEAD : MUZZLE; for (let i = 0; i < 2; i++) C.pos[i].set(...at[i]); C.set(g.player.alive ? g.nova.charge : 0); }

  // Rain under the thick clouds, shreds of cloud while we are inside one. The mood says how hard it rains, the cloud map says whether it rains here.
  // The canopy gets wet in a second or two and is blown dry again after the shower, sooner the faster we fly.
  sky(dt = 0) {
    const g = this.g, E = g.engine, m = g.world.mood, c = E.camera.position, y = c.y; if (!m) return; const base = m.cloud[0], top = m.cloud[1], full = E.q.lite ? .4 : g.engine.quality === 'low' ? .6 : 1, on = m.rain > .02 && y < top ? E.clouds?.rainAt?.(c.x, y, c.z) ?? 0 : 0; this.here = (this.here || 0) + (on - (this.here || 0)) * (1 - Math.exp(-dt * 1.6)); if (this.here < .01) this.here = 0;
    const r = Math.round(this.here * full * 25) / 25; if (r !== this.wet) g.fx.rain(this.wet = r); const f = g.player?.f, v = f?.tas || 0; this.glass = clamp((this.glass || 0) + (this.here > .06 ? this.here * .7 : -(.05 + v * .0006)) * dt, 0, 1); E.rainHere = this.here;
    // gusts: the rain sways, the jet leans a little into them
    const t = g.time, k = this.here * (g.campaign.leg?.storm ? 1 : .6); E.gusty = 1 + k * (.45 * Math.sin(t * .83) * Math.sin(t * .37 + 1) + .2 * Math.sin(t * 2.9)); if (k > .1 && !g.lap) E.rumble = Math.max(E.rumble || 0, k * .16 * Math.max(0, Math.sin(t * .61) * Math.sin(t * .23 + 2)));
    E.canopy = g.rig.inside && this.glass > .01 ? this.glass : 0; if (E.canopy && v > 1) { v1.copy(g.player.vel).applyQuaternion(q1.copy(E.camera.quaternion).invert()); const h = Math.tan(E.camera.fov * Math.PI / 360), w = Math.max(-v1.z, v * .2); (E.flow ||= { x: .5, y: .5, v: 1 }).x = .5 + clamp(v1.x / w / h / E.camera.aspect * .5, -2, 2); E.flow.y = .5 + clamp(v1.y / w / h * .5, -2, 2); E.flow.v = v / 230; }
    const w = y > base - 150 && y < top + 250 && m.cloud[2] + (m.fog?.[3] || 0) > .02 ? 1 : 0; if (w !== this.wisp) { this.wisp = w; g.fx.wisps(w, null, true); }
  }
  // Places that were hit keep burning, with smoke that is seen across the city. After the win they go out one by one.
  fires(dt) {
    const g = this.g, S = g.scars, B = this.burning; for (const q of S) { if (q.fire !== undefined) continue; q.fire = this.fireN = (this.fireN || 0) + 1; if (q.y > g.world.roof(q.x, q.z) + 14) continue; B.set(q.fire, q); g.fx.fire('scar' + q.fire, v1.set(q.x, q.y, q.z), .7 + q.size * .6, q.old || 7); }
    if (!B.size) return; const out = g.over === 'win' && (this.quench = (this.quench ?? 3) - dt) < 0; if (out) this.quench = 1.1; else if (g.over !== 'win') this.quench = 3; for (const [id, q] of B) if (out || !S.includes(q)) { g.fx.fireOff('scar' + id); B.delete(id); if (out) break; }
  }
  // Where the next lightning strikes. Half of them go off behind a bomber, so that it stands dark in the lit cloud.
  strike(a, b) {
    const g = this.g, p = g.engine.camera.position; let u = null; for (const q of g.units) if (q.kind === 'anvil' && q.alive && !q.gone) { u = q; break; } if (!u || g.rnd() < .45 || u.pos.distanceTo(p) > 11000) return false;
    v3.subVectors(u.pos, p).setY(0).normalize(); const d = 700 + g.rnd() * 900, k = (g.rnd() - .5) * 1100; a.set(u.pos.x + v3.x * d - v3.z * k, u.pos.y + 350 + g.rnd() * 500, u.pos.z + v3.z * d + v3.x * k); b.set(a.x + (g.rnd() - .5) * 600, 0, a.z + (g.rnd() - .5) * 600); return true;
  }

  fortress(u, l, puff, dt) {
    const g = this.g, B = u.brain, P = l.parts; if (P.shield) { P.shield.visible = B.shield > 0; } for (const p of u.parts) { const n = P[p.name]; if (!n) continue; if (p.dead && n.visible && p.name[0] === 't') n.visible = false; else if (!p.dead && !n.visible) n.visible = true; if (p.dead && puff && g.rnd() < .35) { u.point(p.x, p.y, p.z, v1); if (g.fx.flame) g.fx.flame(v1, v2.copy(u.vel).multiplyScalar(.8), 6); else g.fx.smoke(v1, v2.copy(u.vel).multiplyScalar(.8), 6, .8); } }
    // open bays burn like furnaces, so they can be found from two kilometres
    if (B.phase === 1 && B.open >= 0) for (const b of B.bays) if (!b.dead) { const k = 1 + .3 * Math.sin(g.time * 13 + b.x); g.fx.shine(u.point(b.x, b.y - 6, b.z, v1), 44, 190 * k, 70 * k, 20 * k); }
    if (P.core && B.phase === 2) { const k = 1 + .06 * Math.sin(g.time * (B.mode === 'wind' ? 30 : 8)) + B.glow * .1; P.core.scale.setScalar(k); if (B.glow > .05) { const c = B.core, q = B.glow; g.fx.shine(u.point(c.x, c.y, c.z, v1), 60 + 50 * q, 260 * q, 60 * q, 26 * q); } }
  }
  carrier(u, l, puff) { const g = this.g, B = u.brain, P = l.parts; for (let i = 0; i < u.parts.length; i++) { const p = u.parts[i], n = P[p.name]; if (i && p.dead && puff && g.rnd() < .5) { u.point(p.x, p.y, p.z, v1); if (g.fx.flame) g.fx.flame(v1, v2.copy(u.vel).multiplyScalar(.6), 5); else g.fx.smoke(v1, v2.copy(u.vel).multiplyScalar(.6), 5, .8); } if (p.name[0] !== 'b') continue; const open = B.open >= 0 && B.bays.indexOf(p) >> 1 === B.open && u.alive; if (open) { const k = 1 + .3 * Math.sin(g.time * 9 + i); g.fx.shine(u.point(p.x * 1.12, p.y, p.z, v1), 30, 170 * k, 64 * k, 18 * k); } if (!n || !n.isMesh && !n.children.length) continue; n.traverse(o => { if (o.isMesh && o.material.emissive) { if (!o.userData.own) { o.userData.own = true; o.material = o.material.clone(); o.material.emissive.set(0xff7a20); } o.material.emissiveIntensity = open ? 14 + 6 * Math.sin(g.time * 9) : .05; } }); } }
  // Its ring turns, and a leg that lost its anchor is gone.
  siphon(u, l) { const P = l.parts, g = this.g; if (P.ring) P.ring.rotation.y = g.time * .3; for (let i = 0; i < 3; i++) { const n = P['anchor_' + (i + 1)]; if (n) n.visible = !((u.cut || 0) >> i & 1); } if (P.heart) P.heart.scale.setScalar(u.part('heart').immune ? .72 : 1 + .06 * Math.sin(g.time * 7)); }
  // Its rings, all of them in one draw call, and the spear at the end of the last one. The light in a ring swells before it fires.
  coil(u, a, cam) {
    const C = this.coils ||= this.nest(), k = u.scale || 1; v1.lerpVectors(u.prev, u.pos, a); m1.makeBasis(v2.copy(u.right).multiplyScalar(k), v3.copy(u.up).multiplyScalar(k), v4.copy(u.fwd).multiplyScalar(-k)); m1.setPosition(v1); C.ring.put(m1);
    if (u.last) { v3.copy(v1).addScaledVector(u.fwd, -25 * k); m1.setPosition(v3); C.tail.put(m1); } const d = v1.distanceTo(cam), q = u.glow || 0; if (d < 5000 && (q > .02 || d > 300)) { const b = .5 + 3.4 * q; this.g.fx.shine(v1, Math.max(15 * k * (1 + .5 * q), d * .011), 46 * b, 13 * b, 3 * b, q > .1 ? 'hot' : 'star'); }
  }
  nest() { const M = this.g.models, S = this.g.engine.scene; return { ring: new Flock(bit(M, 'serpent', 'link'), 24).into(S), tail: new Flock(bit(M, 'serpent', 'tail'), 3).into(S) }; }
  // What has to be built for a model besides the model itself: the copies drawn many at a time.
  ready(name) { if (name !== 'serpent') return []; const C = this.coils ||= this.nest(); C.ring.end(); C.tail.end(); return [...C.ring.parts, ...C.tail.parts].map(p => p.m); }
  serpent(u, l, cam) { const P = l.parts, g = this.g; if (P.jaw) P.jaw.quaternion.setFromAxisAngle(v1.set(1, 0, 0), -.62 * u.jaw); const on = u.part('heart').immune ? .35 + .3 * u.jaw : 1 + .25 * Math.sin(g.time * 11); if (P.heart) P.heart.scale.setScalar(u.part('heart').immune ? .8 : 1.12 + .08 * Math.sin(g.time * 11)); g.fx.shine(u.point(0, -5, -6, v1), 24 + 22 * on, 90 * on * on, 26 * on * on, 7 * on * on); }
  missile(m) { const l = m.from?.look; if (l) l.bay = .9; m.obj = this.take('missile'); m.obj.obj.position.copy(m.pos); }
  missileEnd(m) { if (m.obj) { m.obj.rest(); this.shelf.missile.push(m.obj); m.obj = null; } }
  meteor(u) { const l = this.used.get(u) || this.take('meteor'); this.used.set(u, l); u.look = l; l.obj.scale.setScalar(u.scale || 1); l.rock = this.g.fx.meteor?.(u.pos, u.vel, .5 * (u.scale || 1), 12) || null; }

  // The fortress far off in the sky of every mission. It keeps its place among the clouds however far you fly, so it always seems out of reach.
  omen(dt) {
    const g = this.g, at = g.playing && !g.boss ? g.campaign.omen : null; let o = this.far; if (!at) { if (o) o.visible = false; return; }
    if (!o) { if (g.models.has && !g.models.has('obsidian')) return; try { o = g.models.make('obsidian'); } catch { return; } this.far = o; o.wide = 420; if (o.userData.parts?.shield) o.userData.parts.shield.visible = false; o.traverse(m => { m.castShadow = m.receiveShadow = false; m.frustumCulled = false; }); g.engine.scene.add(o); this.beatFar = 0; }
    const c = g.engine.camera.position, R = 3600, w = g.wp;     // near enough to stay in front of the clouds
    if (at[1]) { const a = at[0] / 57.3, e = at[1] / 57.3; v1.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); } else v1.set(w.pos.x - c.x, w.pos.y - c.y, w.pos.z - c.z).normalize();
    o.visible = true; o.position.copy(c).addScaledVector(v1, R); const size = 2 * R * Math.tan(at[2] / 114.6) * (g.campaign.leg.climb ? .8 + 1.2 * clamp((c.y - 2000) / 19000, 0, 1) : 1); o.scale.setScalar(size / o.wide); o.rotation.set(.12, Math.atan2(-v1.x, -v1.z) + 2.5, 0);
    this.beatFar += dt; const k = (at[2] - 4) / 4, p = .55 + .45 * Math.sin(this.beatFar * 1.1) ** 2, q = p * (1 - .7 * (g.world.mood?.night ?? 0));
    g.fx.shine(v2.copy(c).addScaledVector(v1, R + size * .6), size * (.75 + .25 * k), (1.6 + 5 * k) * q, (.22 + .5 * k) * q, (.1 + .2 * k) * q, 'soft');     // behind it: a dark shape in front of its own fire
  }

  // Navigation gates: thin rings of light that only the pilot's helmet can see.
  stepGates(dt) {
    const C = this.g.campaign, G = C.gates, D = this.g.duck, U = D?.ring, live = U && this.g.player.alive && !(this.g.auto > 0); if (U) U.k += ((live ? U.want : 0) - U.k) * (1 - Math.exp(-dt * 5)); if (!G.length && !(U?.k > .02)) { if (this.gates) this.gates.count = 0; return; }
    this.gates ||= this.g.fx.lightMesh(new TorusGeometry(1, .016, 6, 72), 24);
    let n = 0; for (let i = 0; i < G.length && n < 24; i++) { const q = G[i]; q.k = q.k ?? 1; if (q.state) { q.k -= dt * 2.2; if (q.k <= 0) continue; } else if (i > C.gate + 3) continue; const next = i === C.gate, s = 62 * (q.state === 1 ? 1 + (1 - q.k) * .8 : 1); q1.setFromAxisAngle(UP, -q.a); m1.compose(v1.set(q.x, q.y, q.z), q1, v2.set(s, s, s)); this.gates.setMatrixAt(n, m1); const b = q.state === 2 ? 1.2 * q.k : q.state === 1 ? 16 * q.k : next ? 9 + 3 * Math.sin(this.g.time * 5) : 2.2; if (q.state === 2) COL.setRGB(b * 2, b * .3, b * .1); else COL.setRGB(b * .3, b, b * .75); this.gates.setColorAt(n++, COL); }
    // the way under a bridge: a smaller ring in the gap, faint while it is only an offer
    if (U?.k > .02 && n < 24) { q1.setFromAxisAngle(UP, -U.a); const s = U.open * (1.25 - .25 * U.k), b = U.k * (7 + 3 * Math.sin(this.g.time * 7)); m1.compose(v1.set(U.x, U.y, U.z), q1, v2.set(s, s, s)); this.gates.setMatrixAt(n, m1); COL.setRGB(b, b * .42, b * .1); this.gates.setColorAt(n++, COL); }
    this.gates.count = n; this.gates.instanceMatrix.needsUpdate = true; if (this.gates.instanceColor) this.gates.instanceColor.needsUpdate = true;
  }
}
