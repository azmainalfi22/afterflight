// Guns, missiles, flares. Shells and missiles are simulated, not faked: they take time, drop, run out of energy, and can miss.
import { Vector3, Quaternion } from 'three';

const G = 9.80665, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3(), v5 = new Vector3(), HIT = { t: 0 };
const dens = y => Math.exp(-Math.max(0, y) / 9000);

// rate shots/s, speed m/s, spread rad, damage per shell, heat per shell and cooling per second, drag 1/m, life s
export const GUNS = {
  gau: { rate: 42, speed: 1060, spread: .0024, damage: 11, heat: .0082, cool: .24, drag: 3.6e-4, life: 2.1, every: 1 },
  viper: { rate: 24, speed: 980, spread: .0042, damage: 5.4, heat: .012, cool: .3, drag: 4e-4, life: 1.8, every: 1 },
  ace: { rate: 28, speed: 1020, spread: .003, damage: 6.2, heat: .010, cool: .3, drag: 4e-4, life: 1.8, every: 1 },
  wasp: { rate: 9, speed: 800, spread: .008, damage: 2, heat: .02, cool: .4, drag: 6e-4, life: 1.4, every: 1 },
  turret: { rate: 14, speed: 900, spread: .009, damage: 3, heat: .010, cool: .25, drag: 4e-4, life: 1.9, every: 1 },
  ciws: { rate: 34, speed: 1020, spread: .011, damage: 3, heat: .008, cool: .2, drag: 4e-4, life: 2.1, every: 2 },
  bolt: { rate: 3, speed: 620, spread: 0, damage: 9, heat: 0, cool: 1, drag: 0, life: 4.4, every: 1, straight: true, big: 2.2 },
};
// boost m/s2 for burn s; drag per metre at sea level; turn m/s2 per (m/s)2; tvc m/s2 more while the motor burns (it steers with its jet, so it can turn straight off the rail); g hard limit; cone the seeker can lock in, gimbal it can follow to (rad); fuse m; blast m
export const MISSILES = {
  dart: { name: 'Dart', heat: true, tvc: 190, boost: 255, burn: 2.7, drag: 1.05e-4, turn: 1.0e-3, g: 40, cone: .21, gimbal: 1.15, lock: .55, min: 280, range: 5200, life: 14, fuse: 7, blast: 15, damage: 115 },
  lance: { name: 'Lance', heat: false, tvc: 110, boost: 205, burn: 4.8, drag: .82e-4, turn: .82e-3, g: 30, cone: .42, gimbal: .95, lock: 1.25, min: 700, range: 15000, life: 26, fuse: 9, blast: 17, damage: 150 },
  sting: { name: 'Sting', heat: true, boost: 195, burn: 2.6, drag: 1.15e-4, turn: .56e-3, g: 21, lag: .18, cone: .16, gimbal: .9, lock: 1.5, min: 500, range: 4200, life: 11, fuse: 5, blast: 12, damage: 38 },
  spike: { name: 'Spike', heat: false, boost: 160, burn: 6, drag: .95e-4, turn: .48e-3, g: 16, lag: .43, cone: 1.6, gimbal: 1.2, lock: 3, min: 900, range: 11000, life: 22, fuse: 6, blast: 13, damage: 42, guided: true },
};

// Where to point a gun so its shells meet the target. dir comes back as a unit vector; returns the time of flight, or -1.
export function lead(from, vel, target, gun, dir, tvel = target.vel, tacc = target.acc, tpos = target.pos) {
  const S = gun.speed, K = gun.drag * dens(from.y), grav = gun.straight ? 0 : G; let t = from.distanceTo(tpos) / S, x = 0, y = 0, z = 0, l = 1;
  for (let i = 0; i < 6; i++) { const a = K * (S + vel.length()) * t, s = a > 1e-4 ? Math.log(1 + a) / a : 1, h = .5 * t * t, q = 1 / (t * s); x = (tpos.x - from.x + tvel.x * t + tacc.x * h * .95) * q - vel.x; y = (tpos.y - from.y + tvel.y * t + (tacc.y * .95 + grav) * h) * q - vel.y; z = (tpos.z - from.z + tvel.z * t + tacc.z * h * .95) * q - vel.z; l = Math.sqrt(x * x + y * y + z * z); t = clamp(t * l / S, .01, 9); }
  dir.set(x / l, y / l, z / l); return t < gun.life * 1.1 ? t : -1;
}

export class Gun { constructor(type, over) { this.t = { ...GUNS[type], ...over }; this.ammo = 1e9; this.heat = 0; this.due = 0; this.jam = false; this.count = 0; this.firing = false; } }

class Missile {
  constructor() { this.pos = new Vector3(); this.vel = new Vector3(); this.prev = new Vector3(); this.rPos = new Vector3(); this.acc = new Vector3(); this.dir = new Vector3(0, 0, -1); this.quat = new Quaternion(); this.aim = new Vector3(); this.aimVel = new Vector3(); this.checked = new Vector3(); this.on = false; this.trail = null; this.obj = null; this.seen = new Set(); }
}

const CAP = 1400;
export class Weapons {
  // hooks: fx, world, sound(name, pos, gain), onHit(unit, from, damage, pos, type, part), onKill(unit, from, type), onLaunch(m), onDefeat(m), onPass(x, y, z, metres) a shell of theirs that went by the player
  constructor(h) {
    this.h = h; this.units = []; this.n = 0; const F = () => new Float64Array(CAP), f = () => new Float32Array(CAP);
    this.x = F(); this.y = F(); this.z = F(); this.vx = f(); this.vy = f(); this.vz = f(); this.cx = F(); this.cy = F(); this.cz = F(); this.life = f(); this.dmg = f(); this.drag = f(); this.grow = f(); this.fresh = f(); this.fly = new Uint8Array(CAP); this.team = new Int8Array(CAP); this.tr = new Int32Array(CAP); this.from = new Array(CAP).fill(null); this.kind = new Array(CAP).fill('');
    this.missiles = Array.from({ length: 48 }, () => new Missile()); this.flares = Array.from({ length: 72 }, () => ({ on: false, pos: new Vector3(), vel: new Vector3(), age: 0, id: 0, team: 0, h: null })); this.fid = 1; this.tick = 0; this.rnd = Math.random; this.sfx = 0;
  }
  clear() { for (let i = 0; i < this.n; i++) this.from[i] = null; this.n = 0; for (const m of this.missiles) if (m.on) this.drop(m); for (const f of this.flares) f.on = false; }

  // --- guns ---------------------------------------------------------------------------------------------------------
  // Holds the trigger for one step. pos, dir: muzzle. Shots are spaced by the gun's rate however long the step is.
  fire(unit, gun, pos, dir, vel, dt, held = true) {
    // The player's gun (`keen`) never falls silent: too hot, it fires at half its rate until it has cooled. Anyone else's stops.
    const T = gun.t, hot = gun.jam && gun.keen; gun.firing = false; gun.heat = Math.max(0, gun.heat - T.cool * dt * (hot ? 1.25 : held ? .35 : 1)); if (gun.heat < .35) gun.jam = false; if (!held || gun.jam && !gun.keen || gun.ammo <= 0) { gun.due = Math.min(gun.due, 0) + 0; return 0; }
    gun.due += dt * T.rate * (gun.jam ? .5 : 1); let n = 0; gun.firing = true;
    while (gun.due >= 1 && gun.ammo > 0) { gun.due -= 1; gun.ammo--; n++; gun.heat += T.heat * (gun.cold ?? 1); if (gun.heat >= 1) { gun.heat = 1; gun.jam = true; } this.shell(unit, T, pos, dir, vel, gun.due / T.rate, gun.count++ % T.every === 0); }
    return n;
  }
  shell(unit, T, pos, dir, vel, back, traced) {
    if (this.n >= CAP) return; const i = this.n++, R = this.rnd; let ax = dir.x, ay = dir.y, az = dir.z;
    if (T.spread) { const r = T.spread * Math.sqrt(-2 * Math.log(1 - R() * .98)) * .8, a = R() * 6.2832; v1.set(-az, 0, ax); if (v1.lengthSq() < 1e-6) v1.set(1, 0, 0); v1.normalize(); v2.crossVectors(dir, v1); const c = Math.cos(a) * r, s = Math.sin(a) * r; ax += v1.x * c + v2.x * s; ay += v1.y * c + v2.y * s; az += v1.z * c + v2.z * s; }
    const S = T.speed; this.vx[i] = vel.x + ax * S; this.vy[i] = vel.y + ay * S; this.vz[i] = vel.z + az * S; this.x[i] = this.cx[i] = pos.x + this.vx[i] * back; this.y[i] = this.cy[i] = pos.y + this.vy[i] * back; this.z[i] = this.cz[i] = pos.z + this.vz[i] * back;
    this.life[i] = T.life; this.dmg[i] = T.damage * (unit.power ?? 1); this.drag[i] = T.drag; this.grow[i] = T.big ?? unit.wide ?? (unit.team === 0 && unit.player ? 1.1 : .35); this.fly[i] = T.straight ? 1 : 0; this.team[i] = unit.team; this.from[i] = unit; this.kind[i] = 'gun'; this.fresh[i] = 0;
    this.tr[i] = traced ? this.h.fx.tracer(v3.set(this.x[i], this.y[i], this.z[i]), v4.set(this.vx[i], this.vy[i], this.vz[i]), T.glow ?? (unit.team === 0 ? 0 : 1), T.straight ? 0 : T.drag, T.straight ? 0 : G) ?? -1 : -1; this.fresh[i] = 0;
  }
  // A hit can end a phase, and that clears the sky while the shells are still being gone through: then this one is gone already.
  kill(i) { if (i >= this.n) return; const n = --this.n; if (this.tr[i] >= 0) this.h.fx.killTracer(this.tr[i]); if (i !== n) { for (const a of [this.x, this.y, this.z, this.vx, this.vy, this.vz, this.cx, this.cy, this.cz, this.life, this.dmg, this.drag, this.grow, this.fresh, this.fly, this.team, this.tr, this.from, this.kind]) a[i] = a[n]; } this.from[n] = null; }
  shells(dt) {
    const U = this.units, fx = this.h.fx, w = this.h.world, look = this.tick & 3, P = this.h.onPass && U.length && U[0].player && U[0].alive ? U[0] : null;
    for (let i = this.n - 1; i >= 0; i--) {
      const x0 = this.x[i], y0 = this.y[i], z0 = this.z[i], reach = 4 + (Math.abs(this.vx[i]) + Math.abs(this.vy[i]) + Math.abs(this.vz[i])) * dt; this.life[i] -= dt; if (this.life[i] <= 0) { this.kill(i); continue; }
      if (!this.fly[i]) { const s = Math.sqrt(this.vx[i] ** 2 + this.vy[i] ** 2 + this.vz[i] ** 2), k = this.drag[i] * dens(y0) * s * dt; this.vx[i] -= this.vx[i] * k; this.vy[i] -= this.vy[i] * k + G * dt; this.vz[i] -= this.vz[i] * k; }
      const x = this.x[i] = x0 + this.vx[i] * dt, y = this.y[i] = y0 + this.vy[i] * dt, z = this.z[i] = z0 + this.vz[i] * dt, team = this.team[i]; let used = false;
      for (let j = 0; j < U.length; j++) {
        const u = U[j]; if (u.team === team || u.gone || !u.alive && !u.falling) continue; const p = u.pos, q = u.prev, lim = u.radius + reach; if (Math.abs(x - p.x) > lim || Math.abs(y - p.y) > lim || Math.abs(z - p.z) > lim) continue;
        const k = u.strike(x0 - q.x, y0 - q.y, z0 - q.z, x - p.x, y - p.y, z - p.z, this.grow[i], HIT); if (k < 0) continue;
        v5.set(p.x + (x0 - q.x) + ((x - p.x) - (x0 - q.x)) * HIT.t, p.y + (y0 - q.y) + ((y - p.y) - (y0 - q.y)) * HIT.t, p.z + (z0 - q.z) + ((z - p.z) - (z0 - q.z)) * HIT.t); const sp = 1 / Math.sqrt(this.vx[i] ** 2 + this.vy[i] ** 2 + this.vz[i] ** 2); this.damage(u, this.from[i], this.dmg[i], v5, 'gun', u.soft(k, v5.x, v5.y, v5.z, this.vx[i] * sp, this.vy[i] * sp, this.vz[i] * sp)); used = true; break;
      }
      if (used) { this.kill(i); continue; }
      // the instant it is nearest to the player's head
      if (P && team === 1) { const ax = x0 - P.prev.x, ay = y0 - P.prev.y, az = z0 - P.prev.z, bx = x - P.pos.x, by = y - P.pos.y, bz = z - P.pos.z; if (bx * bx + by * by + bz * bz < 1600) { const dx = bx - ax, dy = by - ay, dz = bz - az, a = ax * dx + ay * dy + az * dz; if (a < 0 && bx * dx + by * dy + bz * dz >= 0) { const t = -a / (dx * dx + dy * dy + dz * dz), d = Math.sqrt((ax + dx * t) ** 2 + (ay + dy * t) ** 2 + (az + dz * t) ** 2); if (d < 17) this.h.onPass(x, y, z, d); } } }
      // tracers burn out after two seconds: long-lived bolts get a new one
      if (this.life[i] > .05 && (this.fresh[i] += dt) > 2.1) { this.fresh[i] = 0; this.tr[i] = fx.tracer(v3.set(x, y, z), v4.set(this.vx[i], this.vy[i], this.vz[i]), team === 0 ? 0 : 1, this.fly[i] ? 0 : this.drag[i], this.fly[i] ? 0 : G) ?? -1; }
      if ((i & 3) === look && y < 3200) { const hit = w.hit(v1.set(this.cx[i], this.cy[i], this.cz[i]), v2.set(x, y, z), v3); this.cx[i] = x; this.cy[i] = y; this.cz[i] = z; if (hit) { if (this.sfx++ % 2 === 0) { if (hit === 'water') fx.splash(v3, .5); else if (hit === 'ground') fx.dust(v3, .5); else fx.sparks(v3, v4.set(-this.vx[i], -this.vy[i], -this.vz[i]).normalize(), 5); } this.kill(i); } }
      else if (y >= 3200) { this.cx[i] = x; this.cy[i] = y; this.cz[i] = z; }
    }
  }
  damage(u, from, amount, pos, type, part) {
    if (u.ghost && this.h.onGhost?.(u, from, type)) return false;                             // in the middle of a dodge
    // The shields of their best pilots face forward: from the front little gets through, from behind everything does.
    u.faced = false; if (u.guard > 0 && from) { const p = from.pos, q = u.pos, x = p.x - q.x, y = p.y - q.y, z = p.z - q.z; if (x * u.fwd.x + y * u.fwd.y + z * u.fwd.z > .3 * Math.sqrt(x * x + y * y + z * z)) { amount *= .28; u.faced = true; } }
    u.hitBy = from; const dead = u.hurt(amount, part); this.h.onHit?.(u, from, amount, pos, type, part); if (dead) this.h.onKill?.(u, from, type, pos); return dead;
  }

  // --- missiles -----------------------------------------------------------------------------------------------------
  // target may be null: then it flies straight. `out` is the kick away from the rail.
  launch(unit, type, target, pos, dir, kick = 6) {
    let m = null; for (const q of this.missiles) if (!q.on) { m = q; break; } if (!m) return null; const T = unit.arms?.[type] || MISSILES[type];
    m.on = true; m.T = T; m.type = type; m.from = unit; m.team = unit.team; m.target = target; m.age = 0; m.lost = 0; m.fooled = m.quiet = false; m.notch = 0; m.decoy = null; m.flare = 0; m.seen.clear(); m.near = 1e9; m.warned = false; m.power = unit.power ?? 1; m.dist = 1e9; m.hot = 1; m.guide = unit;
    m.pos.copy(pos); m.prev.copy(pos); m.checked.copy(pos); m.dir.copy(dir); m.vel.copy(unit.vel).addScaledVector(dir, kick); m.acc.set(0, 0, 0); m.trail = this.h.fx.trail('missile'); this.h.onLaunch?.(m); if (target) target.lockedBy++; return m;
  }
  drop(m) { m.on = false; m.trail?.end(); m.trail = null; if (m.target) m.target.lockedBy = Math.max(0, m.target.lockedBy - 1); m.target = m.from = m.decoy = m.guide = null; this.h.onEnd?.(m); }
  lose(m, why) { if (!m.target) return; m.target.lockedBy = Math.max(0, m.target.lockedBy - 1); this.h.onDefeat?.(m, m.target, why); m.target = null; }
  burst(m, pos) {
    const T = m.T, fx = this.h.fx; fx.explosion(v5.copy(pos), .45, v4.copy(m.vel).multiplyScalar(.15)); this.h.sound?.('boom', pos, .8);
    for (const u of this.units) { if (u.gone || u.team === m.team || !u.alive) continue; const d = this.gap(u, pos); if (d > T.blast) continue; const k = 1 - .75 * smooth(2.5, T.blast, d); let part = 0, best = 1e9; for (let i = 0; i < u.parts.length; i++) { const p = u.parts[i]; if (!p.on) continue; const q = u.point(p.x, p.y, p.z, v1).distanceToSquared(pos) * (p.immune || p.dead ? 9 : i && !u.f ? .25 : 1); if (q < best) { best = q; part = i; } } this.damage(u, m.from, T.damage * k * m.power, v5.copy(pos), 'missile', part); }
    this.drop(m);
  }
  // Distance from a point to the nearest hit volume.
  gap(u, pos) { const dx = pos.x - u.pos.x, dy = pos.y - u.pos.y, dz = pos.z - u.pos.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d > u.radius + 40) return d - u.radius; const r = u.right, w = u.up, f = u.fwd, x = dx * r.x + dy * r.y + dz * r.z, y = dx * w.x + dy * w.y + dz * w.z, z = -(dx * f.x + dy * f.y + dz * f.z); let best = 1e9; for (const p of u.parts) { if (!p.on) continue; const a = Math.max(0, Math.abs(x - p.x) - p.hx), b = Math.max(0, Math.abs(y - p.y) - p.hy), c = Math.max(0, Math.abs(z - p.z) - p.hz); best = Math.min(best, a * a + b * b + c * c); } return Math.sqrt(best); }

  fly_(m, dt) {
    const T = m.T, p = m.pos, v = m.vel, w = this.h.world; m.age += dt; m.prev.copy(p); let V = Math.max(1, v.length()); const rho = dens(p.y); m.dir.copy(v).multiplyScalar(1 / V);
    if (m.age > T.life || (m.age > T.burn + 1.5 && V < 190)) { this.h.fx.smoke(p, v, 1, 0); this.drop(m); return; }
    // --- seeker
    const t = m.decoy || m.target; let ax = 0, ay = 0, az = 0;
    if (t) {
      const tp = !m.decoy && this.h.weak && !t.f && t.parts?.length > 3 ? this.h.weak(t, v2) : t.pos, tv = t.vel, rx = tp.x - p.x, ry = tp.y - p.y, rz = tp.z - p.z, r = Math.sqrt(rx * rx + ry * ry + rz * rz), off = Math.acos(clamp((rx * m.dir.x + ry * m.dir.y + rz * m.dir.z) / r, -1, 1)); m.dist = r;
      if (m.decoy ? !t.on : t.gone || !t.alive && !t.falling) { m.decoy = null; if (m.target) { m.back = (m.back ?? 0); const q = m.target.pos.clone().sub(p); if (q.angleTo(m.dir) > .16 || this.rnd() > .3) this.lose(m, 'flare'); } }
      else {
        if (m.age > .5 && off > T.gimbal) { m.decoy ? m.decoy = null : this.lose(m, m.fooled ? 'flare' : 'turn'); }
        else if (!m.decoy) this.fool(m, t, dt, rx / r, ry / r, rz / r, r);
        // proportional navigation: turn at a multiple of the rate the line of sight turns
        const ux = tv.x - v.x, uy = tv.y - v.y, uz = tv.z - v.z, r2 = r * r, ox = (ry * uz - rz * uy) / r2, oy = (rz * ux - rx * uz) / r2, oz = (rx * uy - ry * ux) / r2, vc = Math.max(80, -(rx * ux + ry * uy + rz * uz) / r), N = 4.1 * vc;
        ax = N * (oy * m.dir.z - oz * m.dir.y); ay = N * (oz * m.dir.x - ox * m.dir.z) + G; az = N * (ox * m.dir.y - oy * m.dir.x);
        if (m.age < .9 && off > .25) { const k = V * 2.4; ax += (rx / r - m.dir.x) * k; ay += (ry / r - m.dir.y) * k; az += (rz / r - m.dir.z) * k; }
      }
    }
    const ad = ax * m.dir.x + ay * m.dir.y + az * m.dir.z; ax -= ad * m.dir.x; ay -= ad * m.dir.y; az -= ad * m.dir.z; const want = Math.sqrt(ax * ax + ay * ay + az * az), can = Math.min(T.g * G, T.turn * rho * V * V + (T.tvc && m.age < T.burn ? T.tvc : 0)) * (m.age < .2 ? .2 : 1), s = want > can ? can / want : 1, lag = 1 - Math.exp(-dt / (T.lag || .11));
    m.acc.x += (ax * s - m.acc.x) * lag; m.acc.y += (ay * s - m.acc.y) * lag; m.acc.z += (az * s - m.acc.z) * lag; const load = Math.min(1.3, m.acc.length() / Math.max(60, T.turn * rho * V * V)), push = m.age > .12 && m.age < T.burn ? T.boost : 0, slow = T.drag * rho * V * V * (1 + 2.2 * load * load) * (push ? .8 : 1);
    v.x += (m.acc.x + m.dir.x * (push - slow)) * dt; v.y += (m.acc.y - G + m.dir.y * (push - slow)) * dt; v.z += (m.acc.z + m.dir.z * (push - slow)) * dt; p.addScaledVector(v, dt); m.burning = push > 0;
    m.trail?.push(p, m.burning ? 1 : .28);
    // --- fuse: nearest point during this step
    if (m.age > .35) for (const u of this.units) {
      if (u.team === m.team || u.gone || !u.alive) continue; const q = u.pos, o = u.prev, lim = u.radius + 30; if (Math.abs(p.x - q.x) > lim || Math.abs(p.y - q.y) > lim || Math.abs(p.z - q.z) > lim) continue;
      const x0 = m.prev.x - o.x, y0 = m.prev.y - o.y, z0 = m.prev.z - o.z, dx = p.x - q.x - x0, dy = p.y - q.y - y0, dz = p.z - q.z - z0, dd = dx * dx + dy * dy + dz * dz, k = dd > 0 ? clamp(-(x0 * dx + y0 * dy + z0 * dz) / dd, 0, 1) : 0; v5.set(q.x + x0 + dx * k, q.y + y0 + dy * k, q.z + z0 + dz * k); const g = this.gap(u, v5);
      if (g < 1.5 || (g < T.fuse && k < 1)) { this.burst(m, v5.clone()); return; }
    }
    if ((this.tick & 3) === 0 && p.y < 3300) { const hit = w.hit(m.checked, p, v3); m.checked.copy(p); if (hit) { const at = v3.clone(); if (hit === 'water') this.h.fx.splash(at, 2); else this.h.fx.dust(at, 1.4); this.h.fx.explosion(at, .4); if (m.target) this.lose(m, 'ground'); this.burst(m, at); } } else if (p.y >= 3300) m.checked.copy(p);
  }
  // What the target can do about it: flares, chaff, hiding in the ground clutter, putting a hill in the way.
  fool(m, t, dt, lx, ly, lz, r) {
    const T = m.T; if (r < 2600) for (const f of this.flares) {
      if (!f.on || f.team !== t.team || f.age < .12 || f.age > 2.6 || m.seen.has(f.id)) continue; v1.copy(f.pos).sub(m.pos); const d = v1.length(); if (v1.dot(m.dir) < d * .82) continue; m.seen.add(f.id); const wide = Math.acos(clamp((v1.x * lx + v1.y * ly + v1.z * lz) / d, -1, 1)); if (wide > .3) continue;
      let p; if (T.heat) { const hot = t.heat * (1 + (t.f ? t.f.wetness * 2.8 - (1 - t.f.power) * .5 : 0)); p = (m.from?.player ? .16 : .22) / Math.max(.35, hot) * (1 - smooth(1.4, 2.6, f.age) * .7); } else p = m.notch > .15 ? .5 : .11;
      p *= .45 + .9 * smooth(3, 8, t.f ? Math.abs(t.f.nz) : 0); if (r < 260) p *= .5; if (this.rnd() < p) { m.decoy = f; m.fooled = f.taken = true; this.h.onDecoy?.(m); return; }
    }
    if (!T.heat && t.f) {                                                                     // radar: flying across the beam, below the seeker, looks like the ground
      const along = Math.abs(t.vel.x * lx + t.vel.y * ly + t.vel.z * lz), low = ly < -.004; m.notch = clamp(m.notch + (along < 55 && low ? dt * .75 : -dt), 0, 1); if (m.notch >= 1) { this.lose(m, 'notch'); return; }
      if (T.guided && (this.tick % 12) === 0) { const g = m.guide; if (!g || !g.alive || g.part?.('radar')?.dead) { m.blind = (m.blind || 0) + .1; } else m.blind = this.h.world.hit(v1.copy(g.pos).setY(g.pos.y + (g.k.ship ? 28 : 7)), v2.copy(t.pos), null) ? (m.blind || 0) + .1 : 0; if (m.blind > .9) { m.blind = 0; this.lose(m, 'mask'); } }
    }
  }

  // --- countermeasures ----------------------------------------------------------------------------------------------
  flare(unit) { let k = 0; for (const f of this.flares) { if (f.on) continue; const side = k ? 1 : -1; f.on = true; f.age = 0; f.id = this.fid++; f.team = unit.team; f.taken = false; unit.point(side * .8, -.8, 5, f.pos); f.vel.copy(unit.vel).multiplyScalar(.86).addScaledVector(unit.right, side * (16 + this.rnd() * 9)).addScaledVector(unit.up, -14 - this.rnd() * 8); f.h = this.h.fx.flare(f.pos, f.vel); if (++k === 2) break; } }

  step(dt) {
    this.tick++; this.shells(dt); for (const m of this.missiles) if (m.on) this.fly_(m, dt);
    for (const f of this.flares) if (f.on) { f.age += dt; const s = Math.exp(-dt * 1.5); f.vel.multiplyScalar(s); f.vel.y -= G * dt * .8; f.pos.addScaledVector(f.vel, dt); if (f.age > 4.2) f.on = false; }
  }
}
