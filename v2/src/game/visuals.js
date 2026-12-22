// Puts models, exhaust, vapour and smoke on the units the simulation moves.
import { Vector3, Quaternion, Euler, Object3D, Matrix4, InstancedMesh, TorusGeometry, MeshBasicMaterial, AdditiveBlending, Color, DynamicDrawUsage } from 'three';

const v1 = new Vector3(), v2 = new Vector3(), q1 = new Quaternion(), q2 = new Quaternion(), e1 = new Euler(), m1 = new Matrix4(), ONE = new Vector3(1, 1, 1), UP = new Vector3(0, 1, 0), NOTHING = new Vector3(0, 0, 0), COL = new Color();
const MODEL = { ace: 'viper', howler: 'anvil' }, NOZZLE = { sb3d: .46, viper: .5, wasp: .16, anvil: .62, missile: .11 }, HINGE = { rudder_l: 'y', rudder_r: 'y' };
const MOVING = ['aileron_l', 'aileron_r', 'elevon_l', 'elevon_r', 'rudder_l', 'rudder_r', 'flap_l', 'flap_r', 'airbrake', 'vane_l', 'vane_r'];

class Look {
  constructor(g, kind) {
    const M = g.models, name = MODEL[kind] || kind, o = this.obj = M.make(name), P = this.parts = o.userData.parts || {}, fx = g.fx; this.kind = kind; this.fly = kind in NOZZLE; o.updateMatrixWorld(true); const at = n => P[n] ? P[n].getWorldPosition(new Vector3()).applyMatrix4(m1.copy(o.matrixWorld).invert()) : null; this.at = at;
    this.moving = MOVING.filter(n => P[n]).map(n => ({ n, node: P[n], x: P[n].rotation.x, y: P[n].rotation.y, axis: HINGE[n] || P[n].userData.axis || 'x' }));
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

  update(a, dt) {
    const g = this.g, fx = g.fx, cam = g.engine.camera.position; this.beat += dt; const puff = this.beat > .045; if (puff) this.beat = 0;
    for (const u of g.units) {
      if (u.gone) continue; let l = this.used.get(u); if (!l) { l = this.take(u.kind); this.used.set(u, l); u.look = l; if (u.scale) l.obj.scale.setScalar(u.scale); }
      const o = l.obj, f = u.f; if (f) { o.position.copy(f.rPos); o.quaternion.copy(f.rQuat); } else { o.position.lerpVectors(u.prev, u.pos, a); o.quaternion.copy(u.quat); if (u.tilt) { e1.set(u.tilt.x, 0, u.tilt.z); o.quaternion.multiply(q1.setFromEuler(e1)); } if (u.spin) o.quaternion.multiply(q1.setFromAxisAngle(v1.set(.4, .8, .3).normalize(), g.time * u.spin)); }
      o.visible = !(u.player && g.rig.inside); const d2 = o.position.distanceToSquared(cam), near = d2 < 3.6e7;
      if (f) {
        const s = f.surf, V = f.vapour; for (let i = 0; i < l.moving.length; i++) { const m = l.moving[i], r = m.n === 'airbrake' ? s.airbrake * -.9 : s[m.n]; m.node.rotation[m.axis] = m[m.axis] + r; }
        const on = u.alive ? 1 : 0; l.plume?.set(u.player && g.rig.inside ? 0 : f.power * on * (f.fuel > 0 ? 1 : 0), f.wetness * on); if (near) { l.cone?.set(V.cone); l.vap?.set(V.wing); }
        if (l.tips[0] && u.kind !== 'wasp') for (let i = 0; i < 2; i++) { const want = near && V.tips > .12; if (want) { if (!l.trails[i]) l.trails[i] = fx.trail('contrail'); l.trails[i].push(v1.copy(l.tips[i]).applyQuaternion(o.quaternion).add(o.position), V.tips); } else if (l.trails[i]) { l.trails[i].end(); l.trails[i] = null; } }
      }
      const hurt = !u.alive || u.burn || u.hp < u.max * .4 && u.team === 1; if (f && hurt && near && u.kind !== 'wasp') { if (!l.smoke) l.smoke = fx.trail('damage'); l.smoke.push(v1.copy(u.fwd).multiplyScalar(-u.radius * .55).add(o.position), u.alive ? .45 + .4 * (1 - u.hp / u.max) : 1); if (!u.alive || u.hp < u.max * .2) { if (!l.fire) l.fire = fx.trail('fire'); l.fire.push(v1, 1); } } else if (l.smoke && !hurt) { l.smoke.end(); l.smoke = null; }
      if (u.k.ship && puff && near) { if (!u.alive || u.hp < u.max * .5) { const p = u.parts[1 + (g.tick >> 3) % (u.parts.length - 1)]; if (p.dead || !u.alive) { u.point(p.x, p.y, p.z, v1); if (fx.flame && g.rnd() < .5) fx.flame(v1, v2.set(2, 5, 1), 4); else fx.smoke(v1, v2.set(3, 7, 1), 7, .9); } } }
      if (u.boss) this.fortress(u, l, puff, dt);
      if (u.rock && l.rock) l.rock.pos.copy(o.position);
    }
    for (const m of g.weapons.missiles) if (m.obj) { m.obj.obj.position.lerpVectors(m.prev, m.pos, a); q1.setFromUnitVectors(v1.set(0, 0, -1), m.dir); m.obj.obj.quaternion.copy(q1); m.obj.plume?.set(m.burning ? 1 : 0, m.burning ? .6 : 0); }
    this.stepGates(dt);
  }
  fortress(u, l, puff, dt) {
    const g = this.g, B = u.brain, P = l.parts; if (P.shield) { P.shield.visible = B.shield > 0; } for (const p of u.parts) { const n = P[p.name]; if (!n) continue; if (p.dead && n.visible && p.name[0] === 't') n.visible = false; else if (!p.dead && !n.visible) n.visible = true; if (p.dead && puff && g.rnd() < .35) { u.point(p.x, p.y, p.z, v1); if (g.fx.flame) g.fx.flame(v1, v2.copy(u.vel).multiplyScalar(.8), 6); else g.fx.smoke(v1, v2.copy(u.vel).multiplyScalar(.8), 6, .8); } }
    if (P.core && B.phase === 2) { const k = 1 + .06 * Math.sin(g.time * (B.mode === 'wind' ? 30 : 8)) + B.glow * .1; P.core.scale.setScalar(k); if (puff && B.glow > .3) { const c = B.core; g.fx.flash(u.point(c.x, c.y, c.z, v1), 30 * B.glow); } }
  }
  missile(m) { m.obj = this.take('missile'); m.obj.obj.position.copy(m.pos); }
  missileEnd(m) { if (m.obj) { m.obj.rest(); this.shelf.missile.push(m.obj); m.obj = null; } }
  meteor(u) { const l = this.used.get(u) || this.take('meteor'); this.used.set(u, l); u.look = l; l.obj.scale.setScalar(u.scale || 1); l.rock = this.g.fx.meteor?.(u.pos, u.vel, .5 * (u.scale || 1), 12) || null; }

  // Navigation gates: thin rings of light that only the pilot's helmet can see.
  stepGates(dt) {
    const C = this.g.campaign, G = C.gates; if (!G.length) { if (this.gates) this.gates.count = 0; return; }
    if (!this.gates) { const m = this.gates = new InstancedMesh(new TorusGeometry(1, .016, 6, 72), new MeshBasicMaterial({ transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false }), 24); m.instanceMatrix.setUsage(DynamicDrawUsage); m.frustumCulled = false; m.setColorAt(0, COL.set(1, 1, 1)); this.g.engine.fx.add(m); }
    let n = 0; for (let i = 0; i < G.length && n < 24; i++) { const q = G[i]; q.k = q.k ?? 1; if (q.state) { q.k -= dt * 2.2; if (q.k <= 0) continue; } else if (i > C.gate + 3) continue; const next = i === C.gate, s = 62 * (q.state === 1 ? 1 + (1 - q.k) * .8 : 1); q1.setFromAxisAngle(UP, -q.a); m1.compose(v1.set(q.x, q.y, q.z), q1, v2.set(s, s, s)); this.gates.setMatrixAt(n, m1); const b = q.state === 2 ? 1.2 * q.k : q.state === 1 ? 16 * q.k : next ? 9 + 3 * Math.sin(this.g.time * 5) : 2.2; if (q.state === 2) COL.setRGB(b * 2, b * .3, b * .1); else COL.setRGB(b * .3, b, b * .75); this.gates.setColorAt(n++, COL); }
    this.gates.count = n; this.gates.instanceMatrix.needsUpdate = true; if (this.gates.instanceColor) this.gates.instanceColor.needsUpdate = true;
  }
}
