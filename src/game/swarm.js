// Wasps in their dozens, and the hive that carries them. They are points with a heading instead of full aircraft,
// so a hundred cost less than one fighter. What they do together is the enemy, not what one of them can do.
import { Vector3 } from 'three';
import { Gun, GUNS, lead } from './weapons.js';
import { Mount } from './enemies.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, UP = new Vector3(0, 1, 0), t1 = new Vector3(), t2 = new Vector3(), t3 = new Vector3();
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };

// How many times its true size a drone is in the game. Four metres are three dots of light on a phone, and everybody should see a machine.
export const BODY = 2.4;

// Each wasp's own small state. The swarm writes `dir` and `want`, the wasp turns towards them as fast as it can.
export class Wasp {
  constructor(u, swarm, i) { this.u = u; this.swarm = swarm; this.i = i; this.dir = new Vector3().copy(u.fwd); this.want = 170; this.dive = false; this.rate = 1.9; this.trigger = false; this.gunDir = new Vector3(0, 0, -1); this.home = null; this.seen = 0; this.k = 0; this.hunts = false; this.bang = 0; this.pass = -1; this.side = 1; this.slot = 0; }
  act(dt) {
    const u = this.u, f = u.fwd, d = this.dir, v = u.vel; let V = v.length() || 1; V += clamp(this.want - V, -60 * dt, 70 * dt); const k = Math.min(1, this.rate * (this.dive ? 1 : this.swarm.g.hard?.calm ?? 1) * dt / Math.max(.05, Math.acos(clamp(f.dot(d), -1, 1)))), ax = v.x, ay = v.y, az = v.z; f.x += (d.x - f.x) * k; f.y += (d.y - f.y) * k; f.z += (d.z - f.z) * k; const l = 1 / (Math.hypot(f.x, f.y, f.z) || 1); f.x *= l; f.y *= l; f.z *= l;
    v.set(f.x * V, f.y * V, f.z * V); const a = u.acc, q = Math.min(1, dt * 8), i = 1 / dt; a.x += ((v.x - ax) * i - a.x) * q; a.y += ((v.y - ay) * i - a.y) * q; a.z += ((v.z - az) * i - a.z) * q; u.pos.x += v.x * dt; u.pos.y += v.y * dt; u.pos.z += v.z * dt;
    if (this.trigger && u.gun) { const g = this.swarm.g; if (g.weapons.fire(u, u.gun, u.pos, this.gunDir, v, dt, true) && g.time > this.bang) { this.bang = g.time + .2; g.sfx('enemygun', u.pos, .3, u.id); } }
  }
}

export class Swarm {
  // goal: what they are after. mode: 'ring' round the goal and dive on it, 'chase' the player, 'path' along a line.
  constructor(g, o = {}) { this.g = g; this.units = []; this.goal = o.goal || null; this.mode = o.mode || (this.goal ? 'ring' : 'chase'); this.radius = o.radius || 620; this.height = o.height || 300; this.every = o.every || 6; this.next = o.first ?? 12; this.guns = Math.min(1, (o.guns ?? .4) * 2.4 * (g.hard?.hurt || 1)); this.onStrike = o.onStrike || (() => {}); this.path = o.path || null; this.floor = o.floor ?? 45; this.t = 0; this.turn = 0; this.lead = new Vector3(); this.pack = Math.max(2, (o.divers > 1 ? 4 : 3) + (g.hard?.max || 0)); this.raid = null; this.from = new Vector3(); this.tease = 1; this.flip = 1; this.rams = o.rams || 0; this.pause = o.pause || 5; this.charge = 2.5; }
  add(x, y, z, heading, v = 170) { const u = this.g.spawn('wasp', x, y, z, heading, v).grow(BODY); u.vel.copy(u.fwd).multiplyScalar(v); u.brain = new Wasp(u, this, this.units.length); u.gun = this.guns > 0 ? new Gun('wasp') : null; this.units.push(u); return u; }
  burst(n, x, y, z, heading, spread = 26, v = 170) { for (let i = 0; i < n; i++) { const a = i * 2.4, r = Math.sqrt(i + .5) * spread; this.add(x + Math.cos(a) * r, y + Math.sin(i * 1.7) * spread * .8, z + Math.sin(a) * r, heading, v); } return this; }
  leave() { this.gone = true; this.guns = 0; this.mode = 'chase'; this.goal = null; this.run = 1e9; this.out = null; this.raid = null; for (const u of this.units) u.brain.dive = false; }
  get left() { let n = 0; for (const u of this.units) if (u.alive) n++; return n; }
  // Decisions, a third of the swarm at a time.
  think(dt) {
    const g = this.g, U = this.units, P = g.player, goal = this.goal, w = g.world, N = P.alive ? g.nerve?.k || 0 : 0; this.t += dt; this.next -= dt; const part = this.turn = (this.turn + 1) % 3; if (part === 0 && U.length && !U[0].alive) { let k = 0; for (let i = 0; i < U.length; i++) if (U[i].alive) U[k++] = U[i]; U.length = k; }
    if (this.raid) this.raiding(dt); else if (this.mode === 'ring' && this.next <= 0) this.strike();
    // Around a ring a jet only chases its own tail: it turns no tighter than they do. So whoever comes among them gets company: every few seconds a handful leave the ring, overtake, and weave across in front of the guns.
    if (this.mode === 'ring' && N < .4 && (this.tease -= dt) <= 0) { this.tease = 1; if (P.alive && P.pos.distanceTo(goal) < 2500) { t1.copy(P.pos).addScaledVector(P.fwd, 800); let n = 0, side = this.flip = t2.copy(goal).sub(P.pos).cross(P.fwd).y > 0 ? -1 : 1;          // they sweep over to the side of what they are after: whoever follows them never has to turn round
       for (; n < 7; n++) { let b = null, best = 2.4e6; for (const u of U) if (u.alive && !u.brain.dive && u.brain.pass < g.time) { const d = u.pos.distanceToSquared(t1); if (d < best) { best = d; b = u; } } if (!b) break; b.brain.pass = g.time + 9; b.brain.side = side; b.brain.slot = n; } if (n) this.tease = 3.6; } }
    // Hunters come at the player from ahead, and most of them turn before they get there and swing across in front. Whoever flies through is back ahead a moment later (below).
    if (this.gone && !this.out) for (const u of U) if (u.alive) { this.out = new Vector3().copy(u.pos).sub(P.pos); this.out.y = .04 * this.out.length(); this.out.normalize(); break; }
    // rams: some of those ahead come straight at the jet, marked red. Shoot them, dodge, or fly round them.
    if ((this.rams || N > .4) && !goal && !this.gone && (this.charge -= dt * (1 + N)) <= 0) { this.charge = .5; let n = 0; if (P.alive) for (const u of U) { if (!u.alive || u.brain.dive) continue; t1.copy(u.pos).sub(P.pos); const d = t1.length(); if (d < 1000 || d > 2900 || t1.dot(P.fwd) < d * .55) continue; u.brain.dive = true; u.brain.till = g.time + 9; if (++n >= Math.max(this.rams, 2 * N)) break; } if (n) { this.charge = this.pause; g.onIntent?.(U[0], 'dive'); } }
    const hunted = P.alive ? P : null, a0 = this.t * .22; if (goal) this.lead.set(goal.x + Math.cos(a0) * this.radius, goal.y + this.height, goal.z + Math.sin(a0) * this.radius);
    for (let i = part; i < U.length; i += 3) {
      const u = U[i]; if (!u.alive) continue; const b = u.brain, p = u.pos, d = b.dir; b.trigger = false; b.rate = 1.9;
      if (b.dive && goal && this.raid && !this.raid.in) { const k = b.slot - (this.raid.n - 1) / 2, s = this.side; t1.copy(this.from); t1.x += s.x * k * 42; t1.z += s.z * k * 42; t1.y += (b.slot & 1) * 16; t1.sub(p); const l = t1.length(); d.copy(t1).multiplyScalar(1 / Math.max(1, l)); b.want = l < 130 ? 120 : 205; b.rate = 2.4; this.clear(u, 40); this.poise(u); continue; }
      if (b.dive && goal) { t1.copy(goal).sub(p); const l = t1.length(); if (l < 34) { this.onStrike(u); continue; } d.copy(t1).multiplyScalar(1 / l); b.want = 195; b.rate = 2.6; if (l > 420) this.clear(u, 30); this.poise(u); continue; }
      if (b.dive && !goal) { t1.copy(P.pos).sub(p); const l = t1.length() || 1; if (this.gone || !P.alive || g.time > b.till || t1.dot(P.fwd) > 0) b.dive = false; else { const t = l / Math.max(160, 235 - P.vel.dot(t1) / l); d.copy(t1).addScaledVector(P.vel, t).normalize(); b.want = 235; b.rate = 2.2; this.clear(u, 26); this.poise(u); continue; } }
      if (b.pass > g.time && p.distanceToSquared(goal || p) > 7.8e6) b.pass = -1;            // never lured away from what they came for
      // Nobody hunts from behind: over the top and down in front, where they can be shot at. Those ahead do the same when they have come close, two out of three.
      const bold = N > .4 && !this.gone && (goal ? i % 3 === 0 && p.distanceToSquared(P.pos) < 1.6e7 : i % 3 < 2); b.hunts = bold; if (bold) b.pass = -1; else if (!goal && this.mode === 'chase' && !this.gone && P.alive && b.pass < g.time) { t1.copy(p).sub(P.pos); const l = t1.length(), on = t1.dot(P.fwd); if (l < 4500 && (on < l * .2 || l < 620 && i % 3)) { b.pass = g.time + 6 + (i % 5) * .7; b.side = i & 1 ? 1 : -1; b.slot = i % 9; } }
      if (b.pass > g.time && P.alive) {
        const F = t2.copy(P.vel), V = F.length() || 1, q = 1 - (b.pass - g.time) / 9, k = b.slot, calm = g.hard?.calm ?? 1, lat = b.side * (440 - 880 * smooth(.3, .95, q)) * calm + 46 * (k % 3 - 1); F.multiplyScalar(1 / V); g.campaign?.lean?.(F); t3.crossVectors(F, UP).normalize(); t1.copy(P.pos).addScaledVector(F, (560 + 55 * k) * (.45 + .55 * calm)).addScaledVector(t3, lat); t1.y += 70 * calm * Math.sin(this.t * 1.1 + k * 1.3) + 26 * (i % 4 - 1); t1.sub(p); const along = t1.dot(F), l = t1.length(); t1.addScaledVector(P.vel, 1.3);
        d.copy(t1).normalize(); b.want = clamp(V + along * (along > 450 ? .42 : .3), 150, 600); b.rate = along > 450 ? 3.2 / calm : 3.2; if (along > 450) d.y += .1; if (along > 500 && l < 700) d.addScaledVector(t3, (t1.dot(t3) > 0 ? -1 : 1) * .25).normalize();            // past the wings, not through the canopy
        this.clear(u, this.floor + 30); this.poise(u); continue;
      }
      let sx = 0, sy = 0, sz = 0, cx = 0, cy = 0, cz = 0, ax = 0, ay = 0, az = 0, n = 0; for (let j = 0; j < U.length; j++) { const q = U[j]; if (j === i || !q.alive) continue; const x = p.x - q.pos.x, y = p.y - q.pos.y, z = p.z - q.pos.z, e = x * x + y * y + z * z; if (e > 90000) continue; n++; cx += q.pos.x; cy += q.pos.y; cz += q.pos.z; ax += q.fwd.x; ay += q.fwd.y; az += q.fwd.z; if (e < 1600) { const k = 26 / Math.max(20, e); sx += x * k; sy += y * k; sz += z * k; } }
      let gx, gy, gz, near = 1e9; if (this.mode === 'path') { const L = this.path, m = L.length / 2; let k = b.k, best = 1e18; for (let j = k; j < Math.min(k + 30, m); j++) { const e = (L[j * 2] - p.x) ** 2 + (L[j * 2 + 1] - p.z) ** 2; if (e < best) { best = e; k = j; } } b.k = k; const j = Math.min(k + 5, m - 1); gx = L[j * 2] - p.x; gy = w.ground(L[j * 2], L[j * 2 + 1]) + 90 + (i % 4) * 26 - p.y; gz = L[j * 2 + 1] - p.z; if (k > m - 6) { u.gone = true; u.alive = false; continue; } }
      else if (goal && !bold) { const s = i % 7 / 7 * .9, a = a0 + s, r = this.radius * (.85 + .3 * Math.sin(this.t * .6 + i)); gx = goal.x + Math.cos(a) * r - p.x; gy = goal.y + this.height + 70 * Math.sin(this.t * .5 + i * .7) - p.y; gz = goal.z + Math.sin(a) * r - p.z; } else if (this.run > 0 && this.out) { gx = this.out.x * 3000; gy = this.out.y * 3000 + (P.pos.y - p.y) * .3; gz = this.out.z * 3000; } else { gx = P.pos.x + P.vel.x * 1.5 - p.x; gy = P.pos.y + 50 * Math.sin(this.t + i) - p.y; gz = P.pos.z + P.vel.z * 1.5 - p.z; }
      const l = Math.hypot(gx, gy, gz) || 1; d.set(gx / l, gy / l * 1.3, gz / l); if (n) { d.x += (cx / n - p.x) * .0022 + ax / n * .5 + sx; d.y += (cy / n - p.y) * .0022 + ay / n * .35 + sy; d.z += (cz / n - p.z) * .0022 + az / n * .5 + sz; } b.want = this.mode === 'path' ? this.speed || 190 : this.run > 0 ? 185 : bold ? clamp(P.vel.length() + (l - 380) * .22, 150, 520) : l > 1800 ? 215 : 160; if (bold) b.rate = 2.6;
      if (hunted) { const px = P.pos.x - p.x, py = P.pos.y - p.y, pz = P.pos.z - p.z; near = Math.hypot(px, py, pz);
        if (near < 480 && -(px * P.fwd.x + py * P.fwd.y + pz * P.fwd.z) / near > .97) { t2.crossVectors(P.fwd, UP).normalize(); const s = i % 2 ? .9 : -.9; d.x += t2.x * s; d.y += i % 3 - .8; d.z += t2.z * s; b.want = 200; }                                        // scatter a little when aimed at
        else if (near < (950 + 350 * N) * Math.max(.6, P.sig ?? 1) && !(this.run > 0) && u.gun && this.guns > 0 && (i + (this.t * .5 | 0)) % 3 <= 2 * N) { d.set(px / near, py / near, pz / near); if (lead(p, u.vel, P, u.gun.t, b.gunDir) > 0 && b.gunDir.dot(u.fwd) > .97 && g.rnd() < this.guns + N * .5) { const e = .034 * (1 - .6 * N); b.gunDir.x += (g.rnd() - .5) * e; b.gunDir.y += (g.rnd() - .5) * e; b.gunDir.z += (g.rnd() - .5) * e; b.gunDir.normalize(); b.trigger = true; } } }
      d.normalize(); this.clear(u, this.floor); this.poise(u);
    }
  }
  // An attack run. A few leave the flock together, swing out to the side the player is on, turn, and come in side by side: about eleven seconds,
  // red all the way, with a countdown. One of them alone, two seconds from the bridge, would be over before anybody saw it.
  strike() {
    const g = this.g, goal = this.goal, P = g.player.pos, L = this.units.filter(u => u.alive && !u.brain.dive && !u.brain.hunts && u.pos.distanceTo(goal) < this.radius * 2.6); if (!L.length) { this.next = .5; return; }
    const a = Math.atan2(P.x - goal.x, -(P.z - goal.z)) + (g.rnd() - .5) * 1.5, far = 1500; this.from.set(goal.x + Math.sin(a) * far, 0, goal.z - Math.cos(a) * far); this.from.y = Math.max(goal.y + 330, g.world.roof(this.from.x, this.from.z) + 120, g.skyline.at(this.from.x, this.from.z) + 90); this.side = (this.side || new Vector3()).set(Math.cos(a), 0, Math.sin(a));
    L.sort((x, y) => x.pos.distanceToSquared(this.from) - y.pos.distanceToSquared(this.from)); const R = this.raid = { units: L.slice(0, this.pack), n: 0, left: 0, hits: 0, in: false, t: 8.5, eta: 13, lead: null }; R.left = R.n = R.units.length; R.lead = R.units[0]; R.units.forEach((u, i) => { u.brain.dive = true; u.brain.slot = i; u.brain.pass = -1; }); g.onIntent?.(R.lead, 'dive');
  }
  raiding(dt) {
    const g = this.g, R = this.raid, goal = this.goal; if (!goal) { this.raid = null; return; } let n = 0, near = 1e9, out = 0; R.lead = null; for (const u of R.units) { if (!u.alive || u.gone) continue; n++; const d = u.pos.distanceTo(goal); if (d < near) { near = d; R.lead = u; } out += u.pos.distanceTo(this.from); } R.left = n;
    if (!n) { this.raid = null; this.next = this.every * (.75 + g.rnd() * .5); g.raidOver?.(R); return; }
    if (!R.in) { R.eta = out / n / 200 + this.from.distanceTo(goal) / 195; if ((R.t -= dt) <= 0 || out / n < 190) R.in = true; } else R.eta = near / 195;
  }
  // They bank into their turns.
  poise(u) { t1.copy(u.acc); t1.y += 14; const k = t1.dot(u.fwd); u.up.copy(t1).addScaledVector(u.fwd, -k).normalize(); u.right.crossVectors(u.fwd, u.up); }
  // Stay above roofs and hills.
  clear(u, margin) { const g = this.g, p = u.pos, v = u.vel, d = u.brain.dir; let need = -9; for (let t = .5; t < 3; t += .8) { const x = p.x + v.x * t, z = p.z + v.z * t, y = Math.max(g.world.ground(x, z), g.skyline.at(x, z)) + margin, s = (y - p.y) / (180 * t); if (s > need) need = s; } if (need > d.y) { d.y = Math.min(1.4, need + .06); d.normalize(); u.brain.rate = 3.4; } }
}

// The carrier: slow, low and armoured. Its bays are the way in, its engines buy time.
export class Hive {
  constructor(u, g, o) { this.u = u; this.g = g; this.goal = o.goal; this.speed = this.cruise = o.speed || 60; this.alt = o.alt || 430; this.swarm = o.swarm; this.most = o.most || 48; this.bays = u.parts.filter(p => p.name.startsWith('bay')); this.pairs = this.bays.length >> 1; this.engines = u.parts.filter(p => p.name.startsWith('engine')); this.open = -1; this.clock = 4; this.n = 0; this.out = 0; this.onArrive = o.onArrive || (() => {}); this.arrived = false; this.heading = o.heading || 0; u.face(this.heading); this.last = -1; this.glow = 0; for (const b of this.bays) b.immune = true; const e = .02; this.mounts = [new Mount(0, 10, -10, 'turret', [0, 1, 0], 1.6, { err: e, range: 1100 }), new Mount(0, -9, 14, 'turret', [0, -1, 0], 1.5, { err: e, range: 1100 })]; u.onBroken = (_, p) => this.lost(p); }
  get dist() { return Math.max(0, Math.hypot(this.goal.x - this.u.pos.x, this.goal.z - this.u.pos.z) - 260); }
  get eta() { return this.dist / Math.max(6, this.speed); }
  lost(p) { const g = this.g, u = this.u; u.point(p.x, p.y, p.z, t1); g.fx.explosion(t1, 3, u.vel); g.sfx('bigboom', t1, 1.1); g.impact('large', t1); p.immune = true; if (p.name[0] === 'b') { const q = this.bays[this.bays.indexOf(p) ^ 1]; q.dead = q.immune = true; q.hp = 0; g.fx.explosion(u.point(q.x, q.y, q.z, t2), 2.2, u.vel); } if (p.name[0] === 'e') { g.onPart?.(u, p); return; } g.onPart?.(u, p); this.open = -1; this.clock = 5; let k = 0; for (const q of this.swarm.units) if (q.alive && q.pos.distanceTo(u.pos) < 420) g.nova.queue.push({ t: .1 + k++ * .05, u: q, dmg: 60, type: 'chain', depth: 2 }); g.nova.drop(t1, p.hp0 && g.player.hp < 60 ? 'repair' : 'nova', u.vel); if (this.bays.every(b => b.dead)) { u.hp = 0; u.alive = false; g.weapons.h.onKill(u, g.player, 'lance', t1.clone()); } }
  think(dt) {
    const { u, g } = this; if (!u.alive) return; const x = this.goal.x - u.pos.x, z = this.goal.z - u.pos.z, live = this.engines.filter(e => !e.dead).length / this.engines.length; let d = Math.atan2(x, -z) - this.heading; d = Math.atan2(Math.sin(d), Math.cos(d)); const far = this.dist > 0; this.heading += clamp(d, -.05 * dt, .05 * dt); u.face(this.heading); this.speed += ((far ? this.cruise * (.4 + .6 * live) : 0) - this.speed) * Math.min(1, dt * .5); u.vel.set(u.fwd.x * this.speed, clamp((this.alt - u.pos.y) * .1, -6, 6), u.fwd.z * this.speed); if (!far && !this.arrived) { this.arrived = true; this.onArrive(u); }
    this.clock -= dt; if (this.clock <= 0) {
      if (this.open >= 0) { this.bays[this.open * 2].immune = this.bays[this.open * 2 + 1].immune = true; this.open = -1; this.clock = 3.2; }
      else { let k = -1; for (let i = 1; i <= this.pairs; i++) { const j = (this.last + i) % this.pairs; if (!this.bays[j * 2].dead) { k = j; break; } } if (k >= 0) { this.open = this.last = k; this.bays[k * 2].immune = this.bays[k * 2 + 1].immune = false; this.clock = 12; this.out = 10; this.n++; g.onIntent?.(u, 'bay'); g.sfx('whoosh', u.pos, 1); } }
    }
    if (this.open >= 0 && this.out > 0 && this.swarm.left < this.most && (this.tick = (this.tick || 0) + dt) > .22) { this.tick = 0; this.out--; const b = this.bays[this.open * 2 + (this.out & 1)]; u.point(b.x * 1.5, b.y - 3, b.z, t1); const w = this.swarm.add(t1.x, t1.y, t1.z, this.heading + (b.x < 0 ? -.9 : .9), 120); w.vel.y -= 14; }
  }
  act(dt) { const u = this.u; u.pos.addScaledVector(u.vel, dt); for (const m of this.mounts) m.step(u, this.g, this.g.player, dt); }
}
