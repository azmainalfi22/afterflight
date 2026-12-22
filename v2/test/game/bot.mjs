// A simple player: looks, turns towards things, shoots when it lines up. It only touches the stick and the buttons.
import { Vector3 } from 'three';
const a = new Vector3(), b = new Vector3(), D = 180 / Math.PI, clamp = (v, l, h) => v < l ? l : v > h ? h : v;
export class Bot {
  // novice: slow hands, wandering aim, forgets the burner. pro: quick and steady.
  constructor(g, kind = 'novice', seed = 3) { this.g = g; this.kind = kind; let s = seed; this.rnd = () => (s = (s * 48271) % 2147483647) / 2147483647; this.err = kind === 'novice' ? 1.6 / D : .35 / D; this.lag = kind === 'novice' ? 2.6 : 7; this.dir = new Vector3().copy(g.player.fwd); this.away = 0; this.t = 0; this.tap = 0; this.mode = ''; }
  target() { const g = this.g, p = g.player; let best = null, s = 1e18; for (const u of g.units) { if (u.team !== 1 || !u.alive || u.gone || u.rock) continue; const w = g.weakOf(u, b), d = w.distanceTo(p.pos), ang = a.copy(w).sub(p.pos).angleTo(p.fwd); let k = d * (1 + ang * 1.4); if (u.kind === 'hive') { if (u.brain.open < 0 || u.brain.clock < 1.5) k *= 4; else k *= .25; } if (u.brain?.dive && d < 2500) k *= .5; if (u.bonus) k *= 6; if (u.boss) k *= u.parts.some(q => !q.immune && !q.dead) ? .22 : 2; if (g.wp.on && !u.k.small && u.pos.distanceTo(g.wp.pos) < 80) k *= .35; if (k < s) { s = k; best = u; } } return best; }
  drive(dt) {
    const g = this.g, p = g.player, S = g.input.s; this.t += dt; S.fire = S.blaster = S.missile = S.flare = S.nova = S.gift = false; S.boost = S.brake = false; const L = g.campaign.leg, T = this.target(); let want = this.want ||= new Vector3(), d = 1e9; const gate = g.campaign.gates[g.campaign.gate];
    if (gate) { a.set(gate.x, gate.y, gate.z); want.copy(a).sub(p.pos); d = want.length(); const h = Math.max(0, 1 - Math.abs(want.dot(p.fwd)) / 900) * .5; want.normalize(); want.x += Math.sin(gate.a) * h; want.z -= Math.cos(gate.a) * h; }
    else if (T && (d = g.weakOf(T, b).distanceTo(p.pos)) < 9000 || T && !g.wp.on) { want.copy(b); if (T.k.small || T.f) want.addScaledVector(T.vel, Math.min(d / 1500, 1.4)); want.sub(p.pos).normalize(); }
    else if (g.wp.on) { want.copy(g.wp.pos).sub(p.pos); d = want.length(); want.normalize(); } else want.copy(p.fwd).setY(0);
    this.away -= dt; if (T && !gate && this.away < -3 && d < (T.k.small ? 160 : T.f ? 260 : 420)) { this.away = T.k.small ? 1.2 : 3.4; this.out = this.out || new Vector3(); this.out.copy(p.fwd).setY(.22).normalize(); }
    // hands learn how fast the target slides across the glass and lead the stick by it
    want.normalize(); const W = this.slide ||= new Vector3(), O = this.was ||= new Vector3().copy(want); if (T === this.on && T && !gate) { a.subVectors(want, O).multiplyScalar(1 / dt); if (a.length() < 1) W.lerp(a, 1 - Math.exp(-dt * 3)); } else W.multiplyScalar(.9); this.on = T; O.copy(want); if (T && !gate) want.addScaledVector(W, this.kind === 'novice' ? .55 : .75);
    if (this.away > 0 && !gate) want.copy(this.out);
    if (L?.climb) want.set(p.fwd.x, 1.6, p.fwd.z).normalize();
    this.dir.lerp(want.normalize(), 1 - Math.exp(-dt * this.lag)).normalize(); const f = p.f, h = Math.atan2(f.fwd.x, -f.fwd.z), el = Math.asin(clamp(f.fwd.y, -1, 1)), dh = Math.atan2(this.dir.x, -this.dir.z) - h, w1 = this.err * Math.sin(this.t * 1.7), w2 = this.err * Math.sin(this.t * 2.3 + 1);
    let x = Math.atan2(Math.sin(dh), Math.cos(dh)) / .5 * Math.max(.4, Math.cos(el)) + w1 * 2, y = (Math.asin(clamp(this.dir.y, -1, 1)) - el) / .46 + w2 * 2; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } S.aimX = x; S.aimY = y; const off = (T && !gate ? O : want).angleTo(p.fwd);
    const wide = T && !gate && off > .9 && d < 4000, big = T && !gate && (T.boss || T.k.big), fast = big ? clamp(T.vel.length() + 30 + d * (this.kind === 'novice' ? .16 : .1), 200, 330) : wide ? 240 : 290; S.throttle = f.tas < Math.min(210, fast - 15) ? 1 : f.tas > fast && !g.dash ? -1 : 0; S.brake = (wide || big) && f.tas > fast + 45; S.boost = f.tas < 170 || g.dash || !!L?.climb || !T && g.wp.on && d > 6000;
    if (T && !gate) { const cone = this.kind === 'novice' ? 4 : 2; if (g.leadOn && g.leadDir.angleTo(p.fwd) < 1.2 / D && d < 1100) S.fire = true; const tough = !T.k.small && !(T.f && T.kind !== 'anvil' && T.kind !== 'howler'); if (tough && d < 3000 && off < 30 / D) { S.blaster = !(g.nova.charge >= 1 && off < (cone + 1.5) / D); } else if (off < cone / D && d < 2400) S.blaster = (this.tap += dt) % .2 < .1; if (g.lock >= 1 && !T.k.small && (this.shot || 0) < this.t) { S.missile = true; this.shot = this.t + (this.kind === 'novice' ? 5 : 2.5); } }
    if (p.lockedBy > 0) { let near = 1e9; for (const q of g.weapons.missiles) if (q.on && q.target === p) near = Math.min(near, q.dist); if (near < 1500 && (this.pop || 0) < this.t) { S.flare = true; this.pop = this.t + 1.2; } }
    if (g.nova.fill >= 1 && T && d < 2500 && (!this.nv || this.t > this.nv)) { S.nova = true; this.nv = this.t + 3; } if (g.navy && g.foesNear > 6) S.gift = true;
  }
}
