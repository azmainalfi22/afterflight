// The manta: it flies ahead of the jet, from one side of the picture to the other, and sows pearls out of the bays in its wings. They glow and are slow.
// Shoot them, or slip between them: close by pays. Every pearl leaves for a place beside, above or right where the jet will be when it arrives, so whoever flies on straight meets the pattern as it was meant.
// A pearl is a unit without a model (kind 'pearl', drawn by visuals.js): one hit and it bursts, and the next ones with it. At most MOST in the sky, used again and again.
import { Vector3, Euler, Quaternion } from 'three';
import { Unit } from './units.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), e1 = new Euler(0, 0, 0, 'YXZ'), FAR = 390, BIG = 4.6, MOST = 42, LIFE = 11, CLOSE = 36, BAYS = [[3.55, .16, 5.6], [-3.55, .16, 5.6], [5.75, .28, 5.1], [-5.75, .28, 5.1], [7.85, .47, 4.8], [-7.85, .47, 4.8]];

// A stage: a place ahead of the jet, level with it and over the roofs. It keeps its bearing while the jet turns to aim, and comes round only for somebody who flies off.
// With a `home` { x, y, z } it belongs to a place: `k` is 0 while they circle there and 1 when they play before the jet, and it leads a player who strays back to the place.
export class Stage {
  constructor(g, far = FAR, high = 170, home = null) { this.home = home; this.k = home ? 0 : 1; this.on = !home; this.g = g; this.far = far; this.high = high; this.h = g.player.f.heading; this.o = new Vector3(); this.y = null; this.when = -1; this.frame(1); }
  frame(dt) {
    const g = this.g, p = g.player, w = g.world, H = this.home, el = p.fwd.y, F = this.far; if (this.when === g.tick) return; this.when = g.tick; let to = p.f.heading;
    if (H) { const x = H.x - p.pos.x, z = H.z - p.pos.z, d = Math.hypot(x, z); this.on = p.alive && d < (this.on ? 5200 : 2500); this.k = clamp(this.k + (this.on ? dt / 4.5 : -dt / 7), 0, 1); if (d > 2300) to += clamp(wrap(Math.atan2(x, -z) - to), -.8, .8); } else if (g.campaign.pull) { const k = g.campaign.pull(); if (k > 0) to += clamp(wrap(g.campaign.home - to), -.8, .8) * k; } const off = wrap(to - this.h); this.h = wrap(this.h + Math.sign(off) * Math.min(.7, Math.max(0, Math.abs(off) - .36) * 2) * Math.min(dt, .1)); const s = Math.sin(this.h), c = -Math.cos(this.h), x = p.pos.x + s * F, z = p.pos.z + c * F; let y = p.pos.y + Math.sign(el) * Math.max(0, Math.abs(el) - .3) * F;
    for (let k = -1; k < 2; k++) { const X = x - c * k * 320, Z = z + s * k * 320; y = Math.max(y, Math.max(w.roof(X, Z), g.skyline.at(X, Z)) + this.high); } this.y = this.y === null ? y : this.y + (y - this.y) * Math.min(1, dt * 1.5); this.o.set(x, this.y, z); this.sx = -c; this.sz = s; this.fx = s; this.fz = c;
  }
  // From right, up, forward in metres to the world.
  put(v) { const { x, y, z } = v; return v.set(this.o.x + this.sx * x + this.fx * z, this.o.y + y, this.o.z + this.sz * x + this.fz * z); }
}

class Pearl {
  constructor(u) { this.u = u; this.t = 0; this.by = false; this.off = new Vector3(); this.T = 0; }
  act(dt) {
    const u = this.u, g = this.g, p = g.player, q = u.pos, left = this.T - this.t; this.t += dt; q.addScaledVector(u.vel, dt);
    // it follows the jet a little, so a wide turn does not lose it; the last second it flies straight, and that is the moment to move
    if (left > 1 && !this.by) { v1.copy(p.pos).addScaledVector(p.vel, left).add(this.off).sub(q).multiplyScalar(1 / left).sub(u.vel); const a = v1.length(), m = 60 * dt; u.vel.addScaledVector(v1, a > m ? m / a : 1); }
    const x = q.x - p.pos.x, y = q.y - p.pos.y, z = q.z - p.pos.z, back = x * p.fwd.x + y * p.fwd.y + z * p.fwd.z;
    if (!this.by && back < -7) { this.by = true; if (p.alive && !g.over && x * x + y * y + z * z < CLOSE * CLOSE) g.campaign.slipped?.(u); }
    if (this.t > LIFE || back < -120 || this.t > 1 && q.y < this.g.world.roof(q.x, q.z) + 4) { u.gone = true; u.alive = false; }
  }
}
const pool = [];
// Let one go at `at`, so that it is `ox` metres to the right of the jet and `oy` above it when it gets there.
export function sow(g, at, ox, oy, speed) {
  let u = null; for (const q of pool) if (!g.units.includes(q)) { u = q; break; } if (!u) { if (pool.length >= MOST) return null; u = new Unit('pearl', 1); u.rock = true; u.brain = new Pearl(u); pool.push(u); }
  u.revive(); u.fell = false; u.depth = 0; u.bumped = -9; u.brain.t = 0; u.brain.by = false; u.brain.g = g; const p = g.player, T = Math.max(1.5, at.distanceTo(p.pos) / speed); const B = u.brain; B.T = T; B.off.set(Math.cos(p.f.heading) * ox, oy, Math.sin(p.f.heading) * ox); u.pos.copy(at); u.prev.copy(at); u.vel.copy(p.pos).addScaledVector(p.vel, T).add(B.off).sub(at).multiplyScalar(1 / T); u.acc.set(0, 0, 0); u.face(0); g.units.push(u); return u;
}

// What it sows: [how many, seconds between two, what place each one leaves for].
const PLANS = {
  ring: [9, .05, (i, k) => i ? [44 * Math.cos(i * .785 + k), 44 * Math.sin(i * .785 + k)] : [0, 0]],
  wall: [8, .06, (i, k) => { const gap = 1 + Math.floor(k * 1.27) % 6, x = (i - 3) * 27; return i === gap ? null : [x, 0]; }],
  spiral: [14, .13, (i, k) => [(8 + i * 5.5) * Math.cos(i * .8 + k), (8 + i * 5.5) * Math.sin(i * .8 + k)]],
  cross: [9, .07, i => { const d = (Math.floor(i / 2) - 2) * 26; return i % 2 ? [d + 13, d * .7 + 9] : [d, -d * .7]; }],
};

export class Manta {
  // slot of many: they share the picture. dice: numbers of this wave.
  constructor(u, g, stage, { slot = 0, many = 1, dice = Math.random, wave = 4, stay = 28 + 4 * slot } = {}) {
    this.u = u; this.g = g; this.S = stage; this.side = slot % 2 ? 1 : -1; this.t = 0; this.slot = slot; this.phase = slot / many * 6.283; this.high = 26 + 92 * (slot - (many - 1) / 2); this.stay = stay; this.wait = 1.7 + slot * 1.7; this.L = u.part('bay_l'); this.R = u.part('bay_r'); this.gap = Math.max(1.9, 3.7 - wave * .1); this.speed = Math.min(190, 112 + wave * 5); this.wide = 165; this.dice = dice; this.plan = null; this.i = 0; this.k = 0; this.own = []; this.fresh = true; u.size(BIG); this.at(0, u.pos); u.prev.copy(u.pos); u.q0 = new Quaternion();
  }
  at(t, out) {
    const H = this.S.home, a = t * .5 + this.phase, inn = H ? 0 : 1 - ease(0, 3.2, t), off = ease(this.stay, this.stay + 5, t); out.set(Math.sin(a) * this.wide * (1 - inn) + this.side * (1500 * inn + 1900 * off), this.high + 34 * Math.sin(a * 1.7 + 1) + 160 * inn + 700 * off, 70 * Math.cos(a * 1.3) + 260 * inn + 500 * off); this.S.put(out); if (!H || this.S.k >= 1) return out;
    const b = t * .3 + this.phase, k = ease(0, 1, this.S.k); return out.lerp(v3.set(H.x + Math.sin(b) * 330, H.y + 34 * Math.sin(b * 2 + this.slot) + this.slot * 45 + 700 * off, H.z - Math.cos(b) * 330), 1 - k);          // round and round over the place
  }
  act(dt) {
    const u = this.u, g = this.g, S = this.S; this.t += dt; S.frame(dt); this.at(this.t, v1); const j = 1 / dt; v2.copy(v1).sub(u.pos).multiplyScalar(j); if (this.fresh) { this.fresh = false; u.vel.copy(g.player.vel); } else u.vel.lerp(v2, Math.min(1, dt * 20)); u.pos.copy(v1); if (this.t > this.stay + 5) { u.gone = true; u.alive = false; return; }
    // it leans into its curves, the nose follows the way it slides, and it hangs a little head down: that shows its back
    const side = u.vel.x * S.sx + u.vel.z * S.sz, rise = u.vel.y, want = clamp(side / 240, -1, 1); this.lean = (this.lean || 0) + (want - (this.lean || 0)) * Math.min(1, dt * 2.4); let y = S.h + this.lean * .62, tip = .42, roll = this.lean * .75; if (S.k < 1) { const c = 1 - S.k; y += c * wrap(Math.atan2(u.vel.x, -u.vel.z) - y); tip *= S.k; roll = roll * S.k + .5 * c; } e1.set(clamp(rise / 300, -.3, .3) - tip, -y, -roll); u.quat.setFromEuler(e1); u.fwd.set(0, 0, -1).applyQuaternion(u.quat); u.up.set(0, 1, 0).applyQuaternion(u.quat); u.right.set(1, 0, 0).applyQuaternion(u.quat);
    if (this.t < this.stay && S.k > .9 && !g.over && g.player.alive) this.sowing(dt);
  }
  // Its bays light up, everybody can see that, and then it lets go. Bays that have been shot out stay dark.
  sowing(dt) {
    const u = this.u, g = this.g; if ((this.wait -= dt) > 0) { u.tell = this.wait < .8 ? 1 - this.wait / .8 : Math.max(0, (u.tell || 0) - dt * 2); return; } u.tell = 1;
    if (!this.plan) { const L = this.g.campaign.wave < 6 ? ['ring', 'wall'] : ['ring', 'wall', 'spiral', 'cross']; this.plan = PLANS[L[Math.floor(this.dice() * L.length)]]; this.i = 0; this.k = this.dice() * 6.283; this.next = 0; g.sfx('flare', u.pos, 1.1); }
    const [n, gap, place] = this.plan; this.next -= dt; while (this.next <= 0 && this.i < n) { const q = place(this.i, this.k), b = BAYS[this.i % 6]; this.i++; this.next += gap; if (!q || (b[0] < 0 ? this.L : this.R).dead) continue; const w = sow(g, u.point(b[0] * BIG, b[1] * BIG, b[2] * BIG, v2), q[0], q[1], this.speed); if (w) this.own.push(w); }
    if (this.i >= n) { this.plan = null; this.wait = this.gap * (.85 + .3 * this.dice()); }
  }
  // It has seen enough and flies off by itself.
  leave() { this.stay = Math.min(this.stay, this.t); }
  // Shot down: what it has sown goes off too.
  burst() { const Q = this.g.nova.queue; let k = 0; for (const q of this.own) if (q.alive && !q.gone) Q.push({ t: .08 + .05 * k++, u: q, dmg: 400, type: 'chain', depth: 1 }); this.own.length = 0; }
}
