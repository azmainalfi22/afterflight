// Everything that can be shot: where it is, what it is made of, and what breaks.
import { Vector3, Quaternion } from 'three';
import { Flight } from './flight.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, P0 = new Vector3(), SHELL = /^(hull|wings|ring|spire)/;

// Hit volumes in body axes (nose -Z), metres: [name, x, y, z, half x, half y, half z, share of damage taken, own strength]
const JET = (l, s, h) => [['body', 0, 0, -.05 * l, .055 * l, .05 * l, .40 * l, 1, 1], ['nose', 0, 0, -.42 * l, .035 * l, .035 * l, .10 * l, 1.5, .3], ['wing_l', -.29 * s, 0, .12 * l, .21 * s, h * .12, .15 * l, .7, .4], ['wing_r', .29 * s, 0, .12 * l, .21 * s, h * .12, .15 * l, .7, .4], ['engine', 0, 0, .40 * l, .08 * l, .05 * l, .12 * l, 1.4, .35], ['tail', 0, h * .3, .36 * l, .16 * s, h * .34, .10 * l, .8, .35]];
// Fresh hit volumes for an aircraft of this length, span and height.
export const boxes = (l, s, h, hp) => JET(l, s, h).map(p => part(p, hp));
const part = (p, hp) => ({ name: p[0], x: p[1], y: p[2], z: p[3], hx: p[4], hy: p[5], hz: p[6], take: p[7], hp: p[8] * hp, max: p[8] * hp, dead: false, on: true, immune: false });
export const KINDS = {
  sb3d: { spec: 'sb3d', name: 'SB-3D', hp: 100, radius: 11, parts: JET(19, 13.1, 5), heat: 1, rcs: .4, score: 0 },
  viper: { spec: 'viper', name: 'Fighter', hp: 90, radius: 9, parts: JET(15.5, 10.4, 4), heat: 1, rcs: .6, score: 100 },
  ace: { spec: 'ace', name: 'Wraith', hp: 215, radius: 9, parts: JET(15.5, 10.4, 4), heat: .85, rcs: .4, score: 300 },
  wasp: { small: true, name: 'Drone', hp: 20, radius: 3.6, parts: [['body', 0, 0, 0, 2.3, 1, 2.3, 1, 1]], heat: .6, rcs: .2, score: 30 },
  anvil: { spec: 'anvil', name: 'Bomber', hp: 820, radius: 30, parts: [['body', 0, 0, -1, 4, 3, 15, 1, 1], ['wing_l', -14, 0, 3, 10.5, 1.1, 6, .7, .3], ['wing_r', 14, 0, 3, 10.5, 1.1, 6, .7, .3], ['engine_1', -13, .4, 4, 2, 1.6, 5, 1.5, .14], ['engine_2', -7, .4, 4, 2, 1.6, 5, 1.5, .14], ['engine_3', 7, .4, 4, 2, 1.6, 5, 1.5, .14], ['engine_4', 13, .4, 4, 2, 1.6, 5, 1.5, .14], ['tail', 0, 3, 14, 6, 2.6, 3.4, .8, .3]], heat: 2.4, rcs: 6, score: 500 },
  hive: { name: 'Hive', hp: 5200, radius: 84, big: true, parts: [['hull', 0, 4, -3, 24, 11, 60, .22, 1], ['wings', 0, 1, -8, 34, 5, 28, .22, 1], ['bay_1', 25, 1.6, -27, 7, 6, 8, 1, .062], ['bay_2', -25, 1.6, -27, 7, 6, 8, 1, .062], ['bay_3', 30, 1.2, -9.5, 7, 6, 8, 1, .062], ['bay_4', -30, 1.2, -9.5, 7, 6, 8, 1, .062], ['bay_5', 31, 1, 9, 7, 6, 8, 1, .062], ['bay_6', -31, 1, 9, 7, 6, 8, 1, .062], ['engine_1', 7.2, .7, 60, 5, 5, 8, 1.2, .045], ['engine_2', -7.2, .7, 60, 5, 5, 8, 1.2, .045], ['engine_3', 17.5, .7, 60, 5, 5, 8, 1.2, .045], ['engine_4', -17.5, .7, 60, 5, 5, 8, 1.2, .045]], heat: 3, rcs: 40, score: 1500 },
  destroyer: { name: 'Destroyer', hp: 5200, radius: 86, ship: true, parts: [['hull', 0, 1, 0, 9.5, 7, 76, .3, 1], ['bridge', 0, 17, -8, 7.5, 12, 13, .6, .12], ['radar', 0, 34, -8.5, 4.5, 3, 3, 1, .03], ['launcher_1', 0, 9, -40, 6, 2.5, 7, 1, .05], ['launcher_2', 0, 8.6, 30, 6, 2.5, 8, 1, .05], ['ciws_1', 0, 11, -29, 2.5, 3, 3, 1, .022], ['ciws_2', 0, 13.8, 19, 2.5, 3, 3, 1, .022], ['railgun', 0, 11, -66, 5, 3.5, 19, .3, 1], ['reactor', 0, 13, 47, 7, 6, 9, 1, .22]], heat: 1.6, rcs: 20, score: 900 },
  // The serpent's head, and one ring of its body. Only the head's core can be hurt for real.
  serpent: { name: 'Serpent', hp: 2600, radius: 44, big: true, parts: [['hull', 0, 2, -4, 11, 10, 34, .3, 1], ['heart', 0, -5.4, -1.5, 8.5, 7.5, 11, 1.25, .92], ['fin_l', -16, 3, 20, 7, 6, 24, .3, 1], ['fin_r', 16, 3, 20, 7, 6, 24, .3, 1]], heat: 3, rcs: 12, score: 1200 },
  coil: { name: 'Serpent', hp: 330, radius: 19, coil: true, parts: [['body', 0, 0, 0, 14.5, 14.5, 12, 1, 1]], heat: 1.3, rcs: 3, score: 90 },
  manta: { name: 'Manta', most: .3, wide: 15.5, hp: 230, radius: 15, parts: [['body', 0, .2, 0, 2.9, 1.5, 8, 1, 1], ['wing_l', -7.4, .4, 1.6, 5, 1, 4.6, .8, 1], ['wing_r', 7.4, .4, 1.6, 5, 1, 4.6, .8, 1], ['bay_l', -5.7, .3, 5, 3.2, 1.3, 1.8, 1.6, .5], ['bay_r', 5.7, .3, 5, 3.2, 1.3, 1.8, 1.6, .5]], heat: 1.2, rcs: 2, score: 350 },
  pearl: { name: 'Pearl', hp: 6, radius: 8, pearl: true, parts: [['body', 0, 0, 0, 6, 6, 6, 1, 1]], heat: 0, rcs: .1, score: 15 },
  bomb: { name: 'City-breaker', hp: 46, radius: 7, parts: [['body', 0, 0, 0, 3, 3, 5, 1, 1]], heat: .8, rcs: 1, score: 400 },
  // the ring is four sides with air between them, so a brave pilot can fly through it
  siphon: { name: 'Siphon', hp: 1e7, radius: 190, big: true, parts: [['ring', 0, 4, -96, 72, 12, 9, 0, 1], ['ring_2', 0, 4, 96, 72, 12, 9, 0, 1], ['ring_3', -96, 4, 0, 9, 12, 72, 0, 1], ['ring_4', 96, 4, 0, 9, 12, 72, 0, 1], ['spire', 0, 85, 0, 13, 62, 13, 0, 1], ['heart', 0, 0, 0, 17, 20, 17, 1, 1]], heat: 3, rcs: 40, score: 2500 },
  anchor: { name: 'Anchor', hp: 640, radius: 38, big: true, parts: [['body', 0, 0, 0, 9, 34, 11, 1, 1]], heat: 1, rcs: 4, score: 500 },
  sam: { name: 'Launcher', hp: 70, radius: 7, ground: true, parts: [['body', 0, 2, 0, 3, 2.6, 5, 1, 1]], heat: .5, rcs: 2, score: 200 },
  jammer: { name: 'Jammer', hp: 420, radius: 26, ship: true, parts: [['mast', 0, 14, 0, 5, 16, 5, 1.2, 1], ['base', 0, 0, 0, 12, 5, 12, .6, 1]], heat: .8, rcs: 9, score: 1200 },
  meteor: { name: 'Meteor', hp: 60, radius: 14, rock: true, parts: [['body', 0, 0, 0, 10, 10, 10, 1, 1]], heat: 0, rcs: 1, score: 50 },
};

let next = 1;
export class Unit {
  constructor(kind, team = 1, over = {}) {
    const k = this.k = { ...KINDS[kind], ...over }; this.kind = kind; this.id = next++; this.team = team; this.name = k.name; this.radius = k.radius; this.heat = k.heat; this.rcs = k.rcs;
    if (k.spec) { const f = this.f = new Flight(k.spec); this.pos = f.pos; this.vel = f.vel; this.quat = f.quat; this.fwd = f.fwd; this.up = f.up; this.right = f.right; this.acc = f.acc; }
    else { this.f = null; this.pos = new Vector3(); this.vel = new Vector3(); this.quat = new Quaternion(); this.fwd = new Vector3(0, 0, -1); this.up = new Vector3(0, 1, 0); this.right = new Vector3(1, 0, 0); this.acc = new Vector3(); }
    this.prev = new Vector3(); this.max = this.hp = k.hp; this.armour = this.open = 1; this.cap = Infinity; this.parts = k.parts.map(p => part(p, k.hp));
    this.alive = true; this.gone = false; this.falling = 0; this.brain = null; this.obj = null; this.missiles = 0; this.flares = 0; this.lastHit = 99; this.lockedBy = 0; this.burn = 0; this.tag = ''; this.intent = ''; this.group = null; this.spin = 0;
  }
  // Start again as if new, so units can be pooled.
  revive(scale = 1) { this.guard = this.guardMax ||= 0; this.soaked = 0; this.hp = this.max = this.k.hp * scale; for (const p of this.parts) { p.max = p.hp = p.hp0 ?? p.max; p.dead = false; p.on = true; } this.alive = true; this.gone = false; this.falling = 0; this.lastHit = 99; this.burn = 0; this.lockedBy = 0; this.intent = ''; return this; }
  // Scale the hit volumes, for rocks of every size.
  // Bigger or smaller, body and boxes. Structure grows with it; `grow` leaves that as it is.
  grow(k) { const h = this.max; this.size(k); this.hp = this.max = h; return this; }
  size(k) { this.scale = k; this.radius = this.k.radius * k; this.hp = this.max = this.k.hp * k; for (let i = 0; i < this.parts.length; i++) { const p = this.parts[i], q = this.k.parts[i]; p.x = q[1] * k; p.y = q[2] * k; p.z = q[3] * k; p.hx = q[4] * k; p.hy = q[5] * k; p.hz = q[6] * k; } return this; }
  part(name) { for (const p of this.parts) if (p.name === name) return p; return null; }
  // Axes of things that do not fly.
  face(heading) { this.fwd.set(Math.sin(heading), 0, -Math.cos(heading)); this.right.set(Math.cos(heading), 0, Math.sin(heading)); this.up.set(0, 1, 0); this.quat.set(0, -Math.sin(heading / 2), 0, Math.cos(heading / 2)); }

  // Does the line from a to b, both seen from this unit's own centre, pass through it? Returns the part index or -1; hit.t is how far along.
  strike(ax, ay, az, bx, by, bz, grow, hit) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, dd = dx * dx + dy * dy + dz * dz, R = this.radius + grow; let t = dd > 0 ? -(ax * dx + ay * dy + az * dz) / dd : 0; t = clamp(t, 0, 1); const cx = ax + dx * t, cy = ay + dy * t, cz = az + dz * t; if (cx * cx + cy * cy + cz * cz > R * R) return -1;
    const r = this.right, u = this.up, f = this.fwd, px = ax * r.x + ay * r.y + az * r.z, py = ax * u.x + ay * u.y + az * u.z, pz = -(ax * f.x + ay * f.y + az * f.z), vx = dx * r.x + dy * r.y + dz * r.z, vy = dx * u.x + dy * u.y + dz * u.z, vz = -(dx * f.x + dy * f.y + dz * f.z);
    let best = 2, at = -1;
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i]; if (!p.on) continue; let t0 = 0, t1 = 1, ok = true;
      for (let a = 0; a < 3 && ok; a++) { const o = a === 0 ? px - p.x : a === 1 ? py - p.y : pz - p.z, d = a === 0 ? vx : a === 1 ? vy : vz, h = (a === 0 ? p.hx : a === 1 ? p.hy : p.hz) + grow; if (d < 1e-9 && d > -1e-9) { if (o > h || o < -h) ok = false; continue; } let q = (-h - o) / d, s = (h - o) / d; if (q > s) { const w = q; q = s; s = w; } if (q > t0) t0 = q; if (s < t1) t1 = s; if (t0 > t1) ok = false; }
      if (ok && t0 < best) { best = t0; at = i; }
    }
    if (at >= 0) hit.t = best; return at;
  }
  // A shot at the glowing part counts, even when armour is what it touches first: follow the line a little way in and
  // take the open part it was meant for. (x, y, z) is the hit in the world, (dx, dy, dz) the unit direction of flight.
  soft(i, x, y, z, dx, dy, dz, grow = 6) {
    if (this.f || this.parts.length < 4 || i > 0 && !this.parts[i].immune && !SHELL.test(this.parts[i].name)) return i; const q = this.pos; let best = 1e9, at = i;
    for (let k = 1; k < this.parts.length; k++) { const p = this.parts[k]; if (!p.on || p.immune || p.dead || SHELL.test(p.name)) continue; this.point(p.x, p.y, p.z, P0); const ox = P0.x - x, oy = P0.y - y, oz = P0.z - z, t = ox * dx + oy * dy + oz * dz; if (t < -30 || t > 130) continue; const off = Math.sqrt(Math.max(0, ox * ox + oy * oy + oz * oz - t * t)) - Math.max(p.hx, p.hz) - grow; if (off < 0 && off < best) { best = off; at = k; } } return at;
  }
  // World position of a point given in body axes.
  point(x, y, z, out) { const p = this.pos, r = this.right, u = this.up, f = this.fwd; return out.set(p.x + r.x * x + u.x * y - f.x * z, p.y + r.y * x + u.y * y - f.y * z, p.z + r.z * x + u.z * y - f.z * z); }

  // Takes damage on a part; from a kind with `most` one blow takes no more than that share. Broken parts change how it flies. Returns true when this blow finished it.
  hurt(amount, part = 0) {
    if (!this.alive) return false; const p = this.parts[part] || this.parts[0]; this.lastHit = 0; this.soaked = 0; if (p.immune) return false; amount = Math.min(amount * this.armour * this.open, this.cap); if (this.k.most) amount = Math.min(amount, this.max * this.k.most / p.take); this.over = 0;
    if (this.guard > 0) { this.guard = Math.max(0, this.guard - amount); this.soaked = this.guard > 0 ? 1 : 2; return false; }   // an energy shield takes the whole blow, and breaks with it (soaked 2)
    this.hp -= amount * p.take; if (part > 0 || this.parts.length === 1) { p.hp -= amount * p.take; if (p.hp <= 0 && !p.dead) { p.dead = true; this.broken(p); } }
    if (this.hp <= 0) { this.over = -this.hp; this.hp = 0; this.alive = false; return true; } return false;
  }
  broken(p) {
    const d = this.f?.dmg; if (d) { if (p.name === 'engine') { d.engine = .45; this.burn = 1; } else if (p.name.startsWith('engine_')) { d.engine = Math.max(.1, d.engine - .24); this.burn = 1; } else if (p.name === 'wing_l') d.wingL = .45; else if (p.name === 'wing_r') d.wingR = .45; else if (p.name === 'tail') d.tail = .4; }
    this.onBroken?.(this, p);
  }
}
