// The serpent: a head, and a body of rings that follow exactly where the head has flown. Every ring is a target of its own (kind `coil`), so
// aiming, guns, missiles and chain reactions need to know nothing about it. A ring that breaks shakes its neighbours, and the body closes the gap.
// It weaves ahead of the player, now and then turns and comes straight past, and fire runs down its whole length from the head to the tail.
// The head cannot be hurt, or aimed at (`mute`), until the last ring is gone. Then the jaw drops and the core burns in the open.
import { Vector3, Matrix4 } from 'three';
import { Mount } from './enemies.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, STEP = 6, MARKS = 160, NECK = 40, GAP = 23, TURN = 1.15;
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), m1 = new Matrix4(), UP = new Vector3(0, 1, 0);

export class Serpent {
  /** o: at, dir (it flies that way), rings, tough, err, pace, home { x, z, r }: beyond r metres from there it leads the fight back; with home.coil it winds round that place, coil metres from its middle, until the player is close */
  constructor(g, o) {
    this.g = g; const u = this.u = g.spawn('serpent', o.at.x, o.at.y, o.at.z, 0, 0); u.brain = this; u.mute = true; u.jaw = 0; for (const p of u.parts) p.immune = true; u.hp = u.max *= o.tough || 1; for (const p of u.parts) p.hp = p.max *= o.tough || 1;
    this.dir = new Vector3().copy(o.dir).normalize(); this.want = new Vector3().copy(this.dir); this.speed = 260; this.t = g.rnd() * 6; this.mode = 'weave'; this.left = 11; this.side = g.rnd() < .5 ? -1 : 1; this.floor = 0; this.fire = 4.5; this.pulse = -1; this.roll = 0; this.bare = false; this.pace = o.pace || 1; this.said = 0; this.tired = false; this.home = o.home || null; this.near = !this.home?.coil; this.gone = 0;
    this.x = new Float64Array(MARKS); this.y = new Float64Array(MARKS); this.z = new Float64Array(MARKS); this.at = 0; this.over = 0;             // where the head has been, one mark every six metres
    for (let i = 0; i < MARKS; i++) { const k = (MARKS - 1 - i) * STEP; this.x[i] = u.pos.x - this.dir.x * k; this.y[i] = u.pos.y - this.dir.y * k; this.z[i] = u.pos.z - this.dir.z * k; } this.at = MARKS - 1;
    this.rings = []; const n = this.n = o.rings || 14; for (let i = 0; i < n; i++) { const k = 1.12 - .56 * (i / Math.max(1, n - 1)) ** 1.4, q = g.spawn('coil', u.pos.x, u.pos.y, u.pos.z, 0, 0); q.size(k); q.hp = q.max *= (o.tough || 1); for (const p of q.parts) p.hp = p.max = q.max; q.head = u; q.heat = 1.3; q.glow = 0; this.rings.push({ u: q, k, s: 0, gun: new Mount(0, 0, 0, 'turret', [0, 1, 0], 9, { err: o.err || .02, range: 1700 }) }); }
    this.slots(); for (const r of this.rings) { r.s = r.to; r.gun.on = .42; r.gun.rate = 14; r.gun.off = 1e9; r.gun.t = 9; this.place(r, 0); r.u.prev.copy(r.u.pos); } this.gun = new Mount(0, -4, -34, 'turret', [0, 0, -1], .8, { err: .012, range: 1700 }); this.gun.rate = 9;
  }
  // How far behind the head each ring belongs. The last one carries the tail.
  slots() { let s = NECK, was = 1.12; for (let i = 0; i < this.rings.length; i++) { const r = this.rings[i]; if (i) s += GAP * (was + r.k) / 2; r.to = s; was = r.k; r.u.last = i === this.rings.length - 1; } }
  // What is left of it, 0..1, for the bar at the top.
  get rest() { let k = 0; for (const r of this.rings) k += Math.max(0, r.u.hp / r.u.max); return .72 * k / this.n + .28 * Math.max(0, this.u.hp / this.u.max); }

  // The place `s` metres behind the head on the way it came.
  back(s, out) {
    const q = Math.max(0, s - this.over) / STEP, i = Math.floor(q), f = q - i; if (s <= this.over) { const k = this.over > 0 ? s / this.over : 0, a = this.at, p = this.u.pos; return out.set(p.x + (this.x[a] - p.x) * k, p.y + (this.y[a] - p.y) * k, p.z + (this.z[a] - p.z) * k); }
    const a = (this.at - Math.min(i, MARKS - 2) + MARKS * 2) % MARKS, b = (a - 1 + MARKS) % MARKS; return out.set(this.x[a] + (this.x[b] - this.x[a]) * f, this.y[a] + (this.y[b] - this.y[a]) * f, this.z[a] + (this.z[b] - this.z[a]) * f);
  }
  axes(u, d, roll) { u.fwd.copy(d); u.right.crossVectors(d, UP); if (u.right.lengthSq() < 1e-4) u.right.set(1, 0, 0); u.right.normalize(); u.up.crossVectors(u.right, d); const c = Math.cos(roll), s = Math.sin(roll); v3.copy(u.right); u.right.multiplyScalar(c).addScaledVector(u.up, s); u.up.multiplyScalar(c).addScaledVector(v3, -s); u.quat.setFromRotationMatrix(m1.makeBasis(u.right, u.up, v3.copy(d).negate())); }
  place(r, dt) { const u = r.u; this.back(r.s, v1); if (dt > 0) u.vel.copy(v1).sub(u.pos).divideScalar(dt); u.pos.copy(v1); this.back(Math.max(0, r.s - 7), v1); this.back(r.s + 7, v2); v1.sub(v2); if (v1.lengthSq() < 1e-6) v1.copy(this.dir); this.axes(u, v1.normalize(), .5 * Math.sin(this.t * 1.3 - r.s * .011)); }

  think(dt) {
    const g = this.g, p = this.u.pos, w = g.world; let f = w.roof(p.x, p.z); for (const d of [160, 420]) f = Math.max(f, w.roof(p.x + this.dir.x * d, p.z + this.dir.z * d)); this.floor = f;
  }
  act(dt) {
    const { g, u } = this, p = g.player, n = this.rings.length, gone = 1 - n / this.n; if (!u.alive) return; this.t += dt; this.left -= dt; const T = this.want, h = Math.hypot(p.fwd.x, p.fwd.z) || 1, tas = p.vel.length(), far = u.pos.distanceTo(p.pos); let speed, hx = p.fwd.x / h, hz = p.fwd.z / h;
    if (this.home) { const x = this.home.x - p.pos.x, z = this.home.z - p.pos.z; if (x * x + z * z > this.home.r * this.home.r) { const a = Math.atan2(hx, -hz), b = Math.atan2(x, -z) - a, c = a + clamp(Math.atan2(Math.sin(b), Math.cos(b)), -.8, .8); hx = Math.sin(c); hz = -Math.cos(c); } }          // it leads the player back to the city
    const H = this.home; if (H?.coil) { const d = Math.hypot(p.pos.x - H.x, p.pos.z - H.z); this.near = p.alive && d < (this.near ? H.r + 2900 : 2300); }
    if (this.gone || !this.near) {                                                             // round and round the place, or up and away when it is done with it
      if (this.gone) { T.copy(u.pos).addScaledVector(this.dir, 900); T.y += 700; speed = 460; if ((this.gone -= dt) <= 0) { for (const r of this.rings) { r.u.alive = false; r.u.gone = true; } u.alive = false; u.gone = true; return; } }
      else { const b = Math.atan2(u.pos.x - H.x, -(u.pos.z - H.z)) + .6; T.set(H.x + Math.sin(b) * H.coil, H.y || 0, H.z - Math.cos(b) * H.coil); speed = 175; }
    } else if (this.mode === 'pass') {                                                                 // straight past the player, a wing's width of air between
      const lead = clamp(far / (this.speed + tas), 0, 3); T.copy(p.pos).addScaledVector(p.vel, lead); T.x += -hz * this.side * 88; T.z += hx * this.side * 88; T.y += 26; speed = 250; v1.copy(u.pos).sub(p.pos); if (this.left <= 0 || far < 190 || v1.x * hx + v1.z * hz < 60) { this.mode = 'weave'; this.left = this.bare ? 11 : 12 - 4 * gone; }
    } else {
      const D = this.bare ? 620 : 800 - 120 * gone, A = this.tired ? 110 : this.bare ? 190 : 350, k = A * Math.sin(this.t * .44); T.set(p.pos.x + hx * D - hz * k, p.pos.y + 40 + 120 * Math.sin(this.t * .71), p.pos.z + hz * D + hx * k); const off = T.distanceTo(u.pos); speed = clamp(tas * .92 + off * .3, 170, 460); if (this.left <= 0 && !(this.bare && this.tired) && far > 420 && far < 1500 && off < 700) { this.mode = 'pass'; this.left = 8; this.side = -this.side; g.sfx('whoosh', u.pos, 1.1); if (!this.said++) g.say?.('HALE', 'It is turning. It comes straight past you!'); }
      if (far < 260) { v1.copy(u.pos).sub(p.pos).normalize(); T.addScaledVector(v1, (260 - far) * 3); }
    }
    T.y = Math.max(T.y, this.floor + 150); if (T.y > 2600 && !this.gone) T.y = 2600; T.sub(u.pos).normalize(); const s = .2 * Math.sin(this.t * 2.6); T.x += -T.z * s; T.z += T.x * s; const low = u.pos.y - this.floor; if (low < 600) T.y = Math.max(T.y, low < 70 ? .5 : (90 - low) / 600); T.normalize();          // the lower it is, the flatter it may dive
    const a = this.dir.angleTo(T); if (a > 1e-4) { v1.crossVectors(this.dir, T); if (v1.lengthSq() < 1e-6) v1.set(-this.dir.z, 0, this.dir.x); this.dir.applyAxisAngle(v1.normalize(), Math.min(a, TURN * (1 + speed / 700) * dt)).normalize(); } this.speed += clamp(speed * this.pace - this.speed, -120 * dt, 150 * dt);
    u.vel.copy(this.dir).multiplyScalar(this.speed); u.pos.addScaledVector(u.vel, dt); this.over += this.speed * dt; while (this.over >= STEP) { this.over -= STEP; this.at = (this.at + 1) % MARKS; this.x[this.at] = u.pos.x - this.dir.x * this.over; this.y[this.at] = u.pos.y - this.dir.y * this.over; this.z[this.at] = u.pos.z - this.dir.z * this.over; }
    this.roll += (clamp(this.dir.x * T.z - this.dir.z * T.x, -.4, .4) * 2.2 - this.roll) * Math.min(1, dt * 3); this.axes(u, this.dir, this.roll); u.jaw += clamp((this.bare ? .86 + .14 * Math.sin(this.t * 5) : this.mode === 'pass' ? .5 : .08) - u.jaw, -dt * 2, dt * 2);
    // fire runs down the body: a light first, then the shots
    this.fire -= dt; if (this.fire <= 0 && n && far < 2300 && p.alive && this.near && !this.gone) { this.fire = (4.6 - 1.8 * gone) * (g.hard.gap ? .6 + .4 * g.hard.gap : 1); this.pulse = -2.5; g.sfx('inhale', u.pos, 1); } if (this.pulse > -9) this.pulse += dt * (9 + 5 * gone);
    for (let i = 0; i < n; i++) { const r = this.rings[i]; r.s += clamp(r.to - r.s, -70 * dt, 70 * dt); this.place(r, dt); const q = this.pulse - i; r.u.glow = this.pulse > -9 && q > -2.5 && q < 1.2 ? 1 - Math.abs(q + .4) / 2.1 : 0; if (q >= 0 && q < dt * 15) r.gun.t = 0; r.gun.step(r.u, g, p, dt); } if (this.pulse > n + 2) this.pulse = -9;
    if (this.bare) this.gun.step(u, g, p, dt);
  }
  // It has won, or somebody else has: it climbs away into the sky, and that is the last of it.
  leave() { this.gone = 9; this.u.mute = true; }
  // A ring is gone. The blow goes on into the two beside it, but no further.
  cut(q, type) {
    const g = this.g, L = this.rings, i = L.findIndex(r => r.u === q); if (i < 0) return; L.splice(i, 1); if (type !== 'chain') for (const j of [i - 1, i]) if (L[j]) g.nova.queue.push({ t: .16, u: L[j].u, dmg: L[j].u.max * .3, type: 'chain', depth: 9 }); this.slots(); if (this.pulse > i) this.pulse--;
    if (L.length) return; const u = this.u; this.bare = true; u.mute = false; for (const p of u.parts) p.immune = false; this.mode = 'weave'; this.left = 7; g.note('Its jaw is open: hit the core', 2.4, true); g.sfx('bigboom', u.pos, .9); g.fx.ring(u.pos, 90, 0xff7a40, .8); g.lapse?.(.3, .8);
  }
  // The end of it: the fire goes back along the way it came.
  burst() { const g = this.g, u = this.u; g.fx.explosion(u.pos, 5, u.vel); g.fx.ring(u.pos, 160, 0xffa060, 1); g.sfx('bigboom', u.pos, 1.3); g.impact('large', null); g.setSlow('end', .3); g.campaign.after(.9, () => g.setSlow('end', 0)); for (let i = 1; i < 5; i++) { const at = this.back(i * 34, new Vector3()); g.campaign.after(.12 * i, () => { g.fx.explosion(at, 3.2 - i * .4); g.sfx('boom', at, .9); }); } }
}
