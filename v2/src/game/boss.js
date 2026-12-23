// Obsidian, the flying fortress at the edge of space. The original game's three phases, in the air:
// 1 spread fire from its turrets behind a shield, 2 a spiral barrage while the bays open and close, 3 it charges, and vents.
import { Vector3, Quaternion, Matrix4 } from 'three';
import { Unit } from './units.js';
import { Gun, GUNS, lead } from './weapons.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, UP = new Vector3(0, 1, 0), t1 = new Vector3(), t2 = new Vector3(), t3 = new Vector3(), t4 = new Vector3(), t5 = new Vector3(), M = new Matrix4(), Q = new Quaternion();
export const PHASES = ['Spread fire', 'Spiral barrage', 'Charge'];

// Hit volumes come from the model's own nodes, so they fit whatever was built.
export function bossUnit(model, scale = 1) {
  const P = model.userData.parts || {}, at = o => { model.updateMatrixWorld(true); return o.getWorldPosition(new Vector3()).applyMatrix4(M.copy(model.matrixWorld).invert()); };
  // body, swept wings and the tower on top; the core sits in the nose, in front of all of them
  const parts = [['hull', 0, 2, 38, 44, 34, 112, 0, 1], ['wings', 0, 2, 52, 190, 9, 60, 0, 1], ['wings_2', 0, 92, 34, 12, 78, 24, 0, 1]];
  for (const n in P) { if (!/^(turret|bay)_\d+$|^core$/.test(n)) continue; const v = at(P[n]), k = n === 'core' ? 16 : n[0] === 't' ? 9 : 14; if (n[0] === 't') v.y += v.y > 0 ? 2.5 : -2.5; parts.push([n, v.x, v.y, v.z, k, n[0] === 'b' ? 8 : k, k, 1, 1]); }
  const u = new Unit('viper', 1, { spec: null, name: 'Obsidian', hp: 1e9, radius: 250, parts, heat: 3, rcs: 60, score: 5000 }); u.kind = 'obsidian'; u.boss = true; u.span = 400; u.long = 350;
  for (const p of u.parts) { p.max = p.hp = p.name === 'core' ? 4600 * scale : p.name[0] === 't' ? 220 * scale : p.name[0] === 'b' ? 300 * scale : 1e9; p.hp0 = p.max; } return u;
}

export class Obsidian {
  constructor(u, g, o = {}) {
    this.u = u; this.g = g; this.anchor = o.anchor || new Vector3(0, 23500, -36000); this.turrets = u.parts.filter(p => p.name.startsWith('turret')); this.bays = u.parts.filter(p => p.name.startsWith('bay')); this.core = u.parts.find(p => p.name === 'core'); this.phase = 0; this.t = 0; this.clock = 0; this.a = o.angle || 0; this.spiral = 0; this.shot = 3; this.open = -1; this.openT = 0; this.mode = 'turn'; this.modeT = 0; this.aim = new Vector3(0, 0, -1); this.vel = new Vector3(); this.speed = 190; this.gun = new Gun('bolt'); this.bolt = GUNS.bolt; this.onPhase = o.onPhase || (() => {}); this.onSpawn = o.onSpawn || (() => {}); this.pass = 0; this.shield = 1; this.glow = 0; this.vent = 0; this.need = Math.max(1, Math.ceil(this.turrets.length * .66)); this.set(o.phase || 0); u.onBroken = (_, p) => this.lost(p);
    u.pos.set(this.anchor.x + Math.cos(this.a) * 3200, this.anchor.y, this.anchor.z + Math.sin(this.a) * 3200); u.prev.copy(u.pos);
  }
  // 0..1 of the whole fight that is left
  get hp() { const s = this.phase === 0 ? 1 - this.turrets.reduce((n, p) => n + (p.dead ? 1 : 1 - p.hp / p.max), 0) / this.need : this.phase === 1 ? this.bays.reduce((n, p) => n + (p.dead ? 0 : p.hp / p.max), 0) / Math.max(1, this.bays.length) : this.core ? this.core.hp / this.core.max : 0; return clamp((2 - this.phase + clamp(s, 0, 1)) / 3, 0, 1); }
  set(n) { this.phase = n; this.t = 0; this.shot = 2.2; for (const p of this.u.parts) p.immune = !(n === 0 && p.name[0] === 't' || n > 0 && p.name[0] === 't' && !p.dead || n === 2 && p.name === 'core'); this.shield = n === 0 ? 1 : 0; this.mode = 'turn'; this.modeT = 0; this.open = -1; this.openT = 1.5; }
  lost(p) {
    const g = this.g, u = this.u; u.point(p.x, p.y, p.z, t1); g.fx.explosion(t1, p.name === 'core' ? 8 : 2.6, u.vel); g.sfx('bigboom', t1, 1); g.shake(p.name === 'core' ? 1 : .35, t1); p.immune = true; g.onPart?.(u, p);
    if (this.phase === 0 && this.turrets.filter(q => q.dead).length >= this.need) { this.set(1); this.onPhase(1); } else if (this.phase === 1 && this.bays.every(q => q.dead)) { this.set(2); this.onPhase(2); } else if (p.name === 'core') { u.hp = 0; u.alive = false; g.weapons.h.onKill(u, g.player, 'gun', t1.clone()); }
  }
  think(dt) {
    const { u, g } = this, P = g.player; if (!u.alive) return; this.t += dt; t4.copy(P.pos).sub(u.pos); this.d = t4.length(); t4.multiplyScalar(1 / this.d);
    // every bay that still works opens at once: long enough for one good run, short enough to have to be there
    if (this.phase === 1) { this.openT -= dt; if (this.openT <= 0) { if (this.open >= 0) { this.doors(false); this.open = -1; this.openT = 3.4; } else { this.doors(true); this.openT = 11; this.g.onIntent?.(u, 'bay'); let k = this.last ?? -1; for (let i = 0; i < this.bays.length; i++) { k = (k + 1) % this.bays.length; if (!this.bays[k].dead) break; } this.open = this.last = k; const b = this.bays[k]; if (b) this.onSpawn(u.point(b.x, b.y - 14, b.z, t1)); } } }
    if (this.phase === 2) this.charge(dt);
  }
  doors(on) { let n = 0; for (const b of this.bays) if (!b.dead) { b.immune = !on; if (n++ === 0) this.g.sfx('whoosh', this.u.point(b.x, b.y, b.z, t1), .9); } }
  // Turn towards, telegraph, ram, then drift and vent with the core wide open.
  charge(dt) {
    const { u, g } = this, P = g.player; this.modeT += dt; const c = this.core;
    if (this.mode === 'turn') { this.aim.copy(t4); this.speed = 120; if (c) c.take = .55; if (this.modeT > 2.6 && t4.dot(u.fwd) > .93) { this.mode = 'wind'; this.modeT = 0; g.onIntent?.(u, 'wind'); g.sfx('warn', null, 1); } if (this.modeT > 9) this.modeT = 2.6; }
    else if (this.mode === 'wind') { this.aim.copy(P.pos).addScaledVector(P.vel, this.d / 620).sub(u.pos).normalize(); this.speed = 60; this.glow = this.modeT / 1.6; if (this.modeT > 1.6) { this.mode = 'ram'; this.modeT = 0; this.pass++; g.onIntent?.(u, 'charge'); g.sfx('sonic', u.pos, 1); g.fx.ring(u.pos, u.span * 1.2, 0xff7030, 1.1); } }
    else if (this.mode === 'ram') { t1.copy(P.pos).addScaledVector(P.vel, .4).sub(u.pos).normalize(); if (t1.dot(u.fwd) > .3) this.aim.lerp(t1, dt * .35).normalize(); this.speed = 640; this.glow = 1; if (this.modeT > 5.2 || (t4.dot(u.fwd) < -.2 && this.modeT > 1.4)) { this.mode = 'vent'; this.modeT = 0; g.onIntent?.(u, 'vent'); } }
    else { this.speed = 95; this.glow = Math.max(0, 1 - this.modeT); this.vent = 1; if (c) c.take = 1.5; if (g.rnd() < dt * 9 && c) g.fx.smoke(u.point(c.x + (g.rnd() - .5) * 40, c.y + 16, c.z + (g.rnd() - .5) * 40, t1), t2.set(0, 20, 0).addScaledVector(u.vel, .8), 9, .2); if (this.modeT > 7.5) { this.mode = 'turn'; this.modeT = 0; this.vent = 0; } }
  }
  shoot(p, dir, k = 1) { const u = this.u; u.point(p.x, p.y + (p.y >= 0 ? 9 : -9), p.z, t3); this.gun.t = this.bolt; this.g.weapons.shell(u, this.bolt, t3, dir, u.vel, 0, true); if (k && this.g.time > (this.bang || 0)) { this.bang = this.g.time + .12; this.g.fx.muzzle(t3, dir); this.g.sfx('enemygun', t3, 1, 9000 + Math.round(p.x)); } }
  act(dt) {
    const { u, g } = this, P = g.player; if (!u.alive) { u.pos.addScaledVector(u.vel, dt); u.vel.y -= 5 * dt; return; }
    // --- flying: heavy, smooth, always believable for something this size
    // Straight and slow, so a pass that missed can be flown again within seconds; when the player is far off it turns in to meet them.
    if (this.phase < 2) {
      this.a += dt; const far = this.d > 3000 ? clamp((this.d - 3000) / 1200, 0, 1) : 0, y = clamp((clamp(P.pos.y, 21600, 24800) - u.pos.y) / 3000, -.2, .2); this.speed = 105 + 15 * this.phase + 90 * far; const w = Math.sin(this.a * .13) * .35;
      t1.set(u.fwd.x - u.fwd.z * w, 0, u.fwd.z + u.fwd.x * w).normalize(); if (far > 0) { t2.set(P.pos.x - u.pos.x, 0, P.pos.z - u.pos.z).normalize(); const s = t2.x * u.fwd.z - t2.z * u.fwd.x > 0 ? .2 : -.2; t1.lerp(t5.set(t2.x - t2.z * s, 0, t2.z + t2.x * s), far).normalize(); } this.aim.copy(t1).setY(y).normalize();
    }
    if (u.pos.y > 26500 && this.aim.y > -.15) { this.aim.y = -.25; this.aim.normalize(); } else if (u.pos.y < 20500 && this.aim.y < .15) { this.aim.y = .25; this.aim.normalize(); }
    const turn = this.phase === 2 ? this.mode === 'ram' ? .10 : .42 : .16; t2.copy(u.fwd).lerp(this.aim, clamp(turn * dt * 2.2, 0, 1)).normalize(); t3.crossVectors(t2, UP).normalize(); const bank = clamp(t3.dot(this.aim) * .8, -.5, .5); this.bank = (this.bank || 0) + (bank - (this.bank || 0)) * Math.min(1, dt * .8);
    t5.crossVectors(t3, t2); const c = Math.cos(this.bank), s = Math.sin(this.bank); u.fwd.copy(t2); u.right.set(t3.x * c - t5.x * s, t3.y * c - t5.y * s, t3.z * c - t5.z * s); u.up.set(t5.x * c + t3.x * s, t5.y * c + t3.y * s, t5.z * c + t3.z * s); M.makeBasis(u.right, u.up, t1.copy(u.fwd).negate()); u.quat.setFromRotationMatrix(M);
    const now = u.vel.length(), push = this.mode === 'ram' && this.phase === 2 ? 210 : 70, want = now + clamp(this.speed - now, -push * dt, push * dt); u.acc.copy(u.vel); u.vel.copy(u.fwd).multiplyScalar(want); u.acc.subVectors(u.vel, u.acc).multiplyScalar(1 / dt); u.pos.addScaledVector(u.vel, dt);
    // --- guns
    this.shot -= dt; if (!P.alive || this.d === undefined) return;
    if (this.phase === 0 || this.phase === 2 && this.mode !== 'ram') {
      if (this.shot <= 0 && this.d < 3600) { this.shot = this.phase === 0 ? .85 : 1.15; let p = null, best = -9; for (let i = 0; i < this.turrets.length; i++) { const q = this.turrets[i]; if (q.dead) continue; t1.set(u.right.x * q.x + u.up.x * q.y * 2 - u.fwd.x * q.z, u.right.y * q.x + u.up.y * q.y * 2 - u.fwd.y * q.z, u.right.z * q.x + u.up.z * q.y * 2 - u.fwd.z * q.z).normalize(); const s = t1.dot(t4) + g.rnd() * .7; if (s > best) { best = s; p = q; } }
        p ||= this.core; if (p && lead(u.point(p.x, p.y, p.z, t1), u.vel, P, this.bolt, t2) > 0) { t3.crossVectors(t2, UP).normalize(); const w = clamp(70 / this.d, .02, .09), j = (g.rnd() - .5) * .02; t2.addScaledVector(UP, j).normalize(); for (let k = -1; k <= 1; k++) this.shoot(p, t5.copy(t2).addScaledVector(t3, k * w).normalize(), k === 0); if (this.phase === 0) for (let k = -1; k <= 1; k += 2) this.shoot(p, t5.copy(t2).addScaledVector(UP, k * w).normalize(), 0); } }
    } else if (this.phase === 1) {
      this.spiral += dt * .96; if (this.shot <= 0 && this.d < 3400) {
        this.shot = .24; const b = this.open >= 0 ? this.bays[this.open] : this.core || this.bays[0]; if (lead(u.point(b.x, b.y, b.z, t1), u.vel, P, this.bolt, t2) > 0) { t3.crossVectors(t2, UP).normalize(); const up = t4.crossVectors(t3, t2), r = .05 + .16 * (.5 + .5 * Math.sin(this.t * .9)); for (let i = 0; i < 6; i++) { const a = this.spiral + i * Math.PI / 3; this.shoot(b, t5.copy(t2).addScaledVector(t3, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize(), i === 0); } t4.copy(P.pos).sub(u.pos).normalize(); }
      }
    }
  }
}
