// The Nova blaster: the weapon that makes this a blaster. Twin bolts on a tap, a lance through a whole line on a long
// press, and the Nova drive: eight seconds in which the world slows and every bolt finds something to hit.
import { Vector3 } from 'three';
import { lead } from './weapons.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3(), v5 = new Vector3(), v6 = new Vector3(), HIT = { t: 0 };
const TURN = .11, STOCK = { bolt: 17, n: 2, wait: .13, heat: .085, lance: 1, charge: 1.15 }, NEAR = Math.cos(2.4 / 57.3), BOLT = { speed: 1500, drag: 0, straight: true, life: 1.9 }, TINT = 0x58c8ff, CAP = 160;
const GLOWS = /^(reactor|heart|core|bay)/;
export const NOVA_TIME = 8, REACH = 3200;

export class Nova {
  constructor(g) {
    this.g = g; this.bolts = Array.from({ length: CAP }, () => ({ on: false, pos: new Vector3(), prev: new Vector3(), vel: new Vector3(), cx: new Vector3(), life: 0, target: null, dmg: 0, home: 1, n: 0 })); this.reset(); this.marks = []; this.cores = []; this.queue = []; this.points = Array.from({ length: 14 }, () => new Vector3()); this.cid = 0;
  }
  reset() { this.charge = 0; this.heat = 0; this.jam = false; this.held = 0; this.wait = 0; this.fill = 0; this.on = 0; this.side = 1; this.hum = false; if (this.bolts) for (const b of this.bolts) if (b.on) this.end(b); if (this.cores) { for (const c of this.cores) this.hide(c); this.cores.length = 0; } if (this.queue) this.queue.length = 0; if (this.marks) this.marks.length = 0; this.gain = 1; this.arcs = false; }
  end(b) { b.on = false; b.target = null; }
  give(k) { if (this.on > 0) return; const was = this.fill; this.fill = Math.min(1, this.fill + k * this.gain); if (was < 1 && this.fill >= 1) { this.g.play2('nova', 'lock', .7); this.g.hint('nova', `Nova drive is full: press ${this.g.keyOf('nova')}`, 3); this.g.chat('novaReady', 'HALE', ['Nova drive is full. Whenever you need it.', 'Nova is ready, Comet. Pick your moment.'], 25); } }

  // One physics step with the trigger held or not.
  step(dt, held) {
    const g = this.g, p = g.player; this.wait -= dt; this.heat = Math.max(0, this.heat - dt * (this.held > .25 ? .18 : .42)); if (this.jam && this.heat < .25) this.jam = false; const can = p.alive && !g.over && !this.jam;
    if (this.on > 0) { this.drive(dt); held = false; }
    if (held && can) { if (this.held === 0 && this.wait <= 0) this.twin(); this.held += dt; if (this.held > .22) { if (!this.hum) { this.hum = true; g.play2('charge', 'inhale', .7); } this.charge = clamp((this.held - .22) / (p.blaster || STOCK).charge, 0, 1); } }
    else if (this.held > 0) { if (this.charge > .3 && can) this.lance(this.charge); this.held = 0; this.charge = 0; this.hum = false; }
    this.fly(dt); this.chain(dt); this.pick(dt);
  }
  // Bolts leave towards the ring, up to six degrees off the nose (TURN), and something within a couple of degrees of that line pulls them in.
  assist(from, dir, cone = NEAR, reach = 2600, large = 1) { const g = this.g; let best = null, s = cone; for (const u of g.units) { if (u.team !== 1 || !u.alive || u.gone) continue; const wp = g.weakOf(u, v1), d = v2.copy(wp).sub(from).length(); if (d > reach || d < 20) continue; if (lead(from, g.player.vel, u, BOLT, v3, u.vel, u.acc, wp) < 0) continue; const c = v3.dot(dir) + Math.min(.0006, u.radius * .4 / d * .02), wide = Math.atan(u.radius / d); const off = Math.max(0, (Math.acos(clamp(c, -1, 1)) - wide * .6) * (u.k.small ? 1 : large)); if (off < Math.acos(clamp(s, -1, 1))) { s = Math.cos(off); best = u; v4.copy(v3); } } return best; }
  twin() { const g = this.g, p = g.player, B = p.blaster || STOCK, n = B.n; this.wait = B.wait; this.heat += B.heat; if (this.heat >= 1) { this.heat = 1; this.jam = true; g.play2('novaend', 'uiback', .7); return; } g.sight(TURN, v6); const T = this.assist(p.pos, v6), dir = T ? v4 : v4.copy(v6); for (let k = 0; k < n; k++) { const i = n === 1 ? 0 : k / (n - 1) * 2 - 1; p.point(i * 2.4, i ? -.35 : -.7, -2, v5); this.shoot(v5, dir, T, B.bolt * (p.power || 1)); } g.play2('bolt', 'enemygun', .75, .06); g.shakeBy(.07); }
  shoot(pos, dir, target, dmg, home = 1) { let b = null; for (const q of this.bolts) if (!q.on) { b = q; break; } if (!b) return; const g = this.g; b.on = true; b.pos.copy(pos); b.prev.copy(pos); b.vel.copy(g.player.vel).addScaledVector(dir, BOLT.speed); b.life = BOLT.life; b.target = target; b.dmg = dmg; b.home = home; b.cx.copy(pos); b.n = 0; }
  fly(dt) {
    const g = this.g, w = g.world, W = g.weapons; for (const b of this.bolts) {
      if (!b.on) continue; b.life -= dt; if (b.life <= 0) { this.end(b); continue; } const T = b.target; if (T && T.alive && !T.gone) { const V = b.vel.length(), wp = g.weakOf(T, v1), t = wp.distanceTo(b.pos) / V; v2.copy(wp).addScaledVector(T.vel, Math.min(t, 1.2)).sub(b.pos).normalize(); v3.copy(b.vel).multiplyScalar(1 / V); v3.lerp(v2, clamp(dt * (b.home > 1 ? 14 : T.brain?.state === 'jink' ? .7 : 3.2), 0, 1)).normalize(); b.vel.copy(v3).multiplyScalar(V); }
      b.prev.copy(b.pos); b.pos.addScaledVector(b.vel, dt); let hit = false; const reach = 6 + b.vel.length() * dt; for (const u of g.units) { if (u.team !== 1 || u.gone || !u.alive) continue; const q = u.pos, o = u.prev, R = u.radius + reach; if (Math.abs(b.pos.x - q.x) > R || Math.abs(b.pos.y - q.y) > R || Math.abs(b.pos.z - q.z) > R) continue; const k = u.strike(b.prev.x - o.x, b.prev.y - o.y, b.prev.z - o.z, b.pos.x - q.x, b.pos.y - q.y, b.pos.z - q.z, u.k.small ? 3.4 : 1.6, HIT); if (k < 0) continue; v5.copy(b.prev).lerp(b.pos, HIT.t); v3.copy(b.vel).normalize(); W.damage(u, g.player, b.dmg, v5, 'bolt', u.soft(k, v5.x, v5.y, v5.z, v3.x, v3.y, v3.z)); g.fx.flash(v5, 1.5); hit = true; break; }
      if (!hit && (++b.n & 3) === 0 && b.pos.y < 3000) { if (w.hit(b.cx, b.pos, v3)) { g.fx.sparks(v3, v2.set(0, 1, 0), 6); hit = true; } b.cx.copy(b.pos); } if (hit) this.end(b);
    }
  }
  // The lance: everything on the line, near to far, until the ground stops it.
  lance(k) {
    const g = this.g, p = g.player; this.heat = Math.min(.98, this.heat + .22 + .2 * k); g.sight(TURN, v6); const T = this.assist(p.pos, v6, Math.cos((2.4 + k) / 57.3), REACH, .3), dir = v4.copy(T ? v4 : v6); if (T) dir.copy(g.weakOf(T, v1)).addScaledVector(v2.subVectors(T.vel, p.vel), .03).sub(p.pos).normalize(); const a = p.point(0, -.4, -9, new Vector3()), b = new Vector3().copy(a).addScaledVector(dir, REACH); if (g.world.hit(a, b, v3)) b.copy(v3); const wide = 4 + 7 * k, hits = []; const power = (90 + 270 * k * k) * (p.blaster || STOCK).lance * (p.power || 1) * (g.surge || 1);
    for (const u of g.units) { if (u.team !== 1 || u.gone || !u.alive) continue; const q = u.pos, i = u.strike(a.x - q.x, a.y - q.y, a.z - q.z, b.x - q.x, b.y - q.y, b.z - q.z, u.k.small ? wide + 3 : wide, HIT); if (i >= 0) hits.push([HIT.t, u, i]); } hits.sort((x, y) => x[0] - y[0]); let n = 0; for (const [t, u, i] of hits) { let part = i; if (!u.k.small) part = this.best(u, a, b, wide + 5, i); v5.lerpVectors(a, b, t); g.weapons.damage(u, p, power, v5.clone(), 'lance', part); if (++n >= 24) break; }
    if (g.fx.lance) g.fx.lance(a, b, k); else { g.fx.beam(a, b, .5 + 1.6 * k, TINT, .28); g.fx.beam(a, b, .25 + .4 * k, 0xffffff, .16); g.fx.flash(a, 20 * k); } g.play2('lance', 'missile', 1); g.impact(n || k > .8 ? 'medium' : 'small', null); p.f.q -= .05 * k; g.stats.lances = (g.stats.lances || 0) + 1; g.stats.best1 = Math.max(g.stats.best1 || 0, n); if (n >= 5) g.chat('line', 'HALE', [`${n} with one shot!`, 'Right through the lot of them.'], 12);
    if (this.arcs && hits.length) this.arc(hits[0][1], 60 + 80 * k, 5);
  }
  // A lance goes for the soft part it passes, not the armour in front of it. What glows comes before all else: that is what the player let go for.
  best(u, a, b, grow, i) { let at = i, s = -1; const keep = u.parts.map(p => p.on); for (let k = 0; k < u.parts.length; k++) { const p = u.parts[k]; if (p.immune || p.dead) continue; for (let j = 0; j < u.parts.length; j++) u.parts[j].on = j === k; const q = u.pos; if (u.strike(a.x - q.x, a.y - q.y, a.z - q.z, b.x - q.x, b.y - q.y, b.z - q.z, grow, v5.h ||= { t: 0 }) >= 0) { const w = p.take + (k ? 1 : 0) + (GLOWS.test(p.name) ? 9 : 0); if (w > s) { s = w; at = k; } } } for (let j = 0; j < keep.length; j++) u.parts[j].on = keep[j]; return at; }
  // Melbourne's gift: the bolt jumps on to whatever is near.
  arc(from, dmg, n) { const g = this.g, P = this.points; let at = from.pos, k = 0; P[k++].copy(at); const seen = new Set([from]); while (n-- > 0) { let b = null, best = 420; for (const u of g.units) { if (u.team !== 1 || !u.alive || u.gone || seen.has(u)) continue; const d = u.pos.distanceTo(P[k - 1]); if (d < best) { best = d; b = u; } } if (!b) break; seen.add(b); P[k++].copy(b.pos); this.queue.push({ t: .05 * k, u: b, dmg, type: 'arc' }); } if (k > 1) { if (g.fx.chain) g.fx.chain(P.slice(0, k)); else for (let i = 1; i < k; i++) g.fx.lightning(P[i - 1], P[i], .25); g.play2('chain', 'thunder', .6); } }

  // --- wasps set each other off -------------------------------------------------------------------------------------------
  pop(u, depth = 0) { const g = this.g; let n = 0; for (const q of g.units) { if (!q.k.small || !q.alive || q.gone || q === u) continue; const d = q.pos.distanceTo(u.pos); if (d > 58) continue; this.queue.push({ t: .05 + d * .0022 + g.rnd() * .05, u: q, dmg: 30, type: 'chain', depth: depth + 1 }); if (++n > 5) break; } }
  chain() { const g = this.g, Q = this.queue; for (let i = Q.length - 1; i >= 0; i--) { const c = Q[i]; if ((c.t -= 1 / 120) > 0) continue; Q.splice(i, 1); if (c.u.alive && !c.u.gone) { c.u.depth = c.depth || 0; g.weapons.damage(c.u, g.player, c.dmg, v5.copy(c.u.pos), c.type, 0); } } }

  // --- the drive ----------------------------------------------------------------------------------------------------------
  start() { const g = this.g; if (this.fill < 1 || this.on > 0 || g.over || !g.player.alive) return false; this.on = NOVA_TIME; this.fill = 0; this.gap = 0; this.k = 0; this.mark(); g.fx.novaOn?.(true); g.play2('nova', 'sonic', 1); g.impact('large', null); g.setSlow('nova', .38); g.chat('nova', 'HALE', ['Nova! Go, go, go!', 'Burn, Comet!'], 5); g.stats.novas = (g.stats.novas || 0) + 1; return true; }
  stop() { const g = this.g; this.on = 0; g.setSlow('nova', 0); g.fx.novaOn?.(false); g.play2('novaend', 'exhale', .9); const M = this.marks, P = this.points; let k = 0; for (const u of M) if (u.alive && !u.gone && k < 12) { P[k].copy(u.pos); this.queue.push({ t: .04 * k, u, dmg: 90, type: 'chain' }); k++; } if (k > 1) { if (g.fx.chain) g.fx.chain(P.slice(0, k)); else for (let i = 1; i < k; i++) g.fx.lightning(P[i - 1], P[i], .4); g.play2('chain', 'thunder', 1); g.impact('large', null); } M.length = 0; }
  mark() { const g = this.g, p = g.player, M = this.marks; for (let i = M.length - 1; i >= 0; i--) if (!M[i].alive || M[i].gone) M.splice(i, 1); if (M.length >= 12) return; for (const u of g.units) { if (u.team !== 1 || !u.alive || u.gone || M.includes(u)) continue; v1.copy(u.pos).sub(p.pos); const d = v1.length(); if (d < 3600 && v1.dot(p.fwd) > d * -.2) { M.push(u); if (M.length >= 12) return; } } }
  drive(dt) { const g = this.g, p = g.player; this.on -= dt / Math.max(.05, g.slow); if ((this.gap -= dt / g.slow) <= 0) { this.gap = .11; this.mark(); const M = this.marks; if (M.length) { const T = M[this.k++ % M.length]; this.side = -this.side; p.point(this.side * 2.4, -.35, -2, v5); v4.copy(T.pos).sub(v5).normalize(); v4.lerp(p.fwd, .55).normalize(); this.shoot(v5, v4, T, 26 * (p.power || 1) * (g.surge || 1), 2); g.play2('bolt', 'enemygun', .55, .06); } } if (this.on <= 0 || !p.alive) this.stop(); }

  // --- power cores ----------------------------------------------------------------------------------------------------------
  drop(pos, kind, vel) { const c = { id: ++this.cid, pos: new Vector3().copy(pos), vel: new Vector3().copy(vel || v1.set(0, 0, 0)).multiplyScalar(.25), kind, t: 0, life: 40 }; this.cores.push(c); this.g.fx.core?.(c.id, c.pos, kind); this.g.vis.core?.(c); return c; }
  hide(c) { this.g.fx.coreOff?.(c.id, c.taken); this.g.vis.coreOff?.(c); }
  pick(dt) { const g = this.g, p = g.player; for (let i = this.cores.length - 1; i >= 0; i--) { const c = this.cores[i]; c.t += dt; c.vel.multiplyScalar(Math.exp(-dt * 1.2)); c.pos.addScaledVector(c.vel, dt); const d = c.pos.distanceTo(p.pos); if (d < 240 && c.t > .4) c.pos.addScaledVector(v1.copy(p.pos).addScaledVector(p.vel, .12).sub(c.pos).normalize(), Math.min(d, (260 - d) * 2.6 * dt)); g.fx.core?.(c.id, c.pos, c.kind); if (d < 48 && p.alive) { c.taken = true; this.hide(c); this.cores.splice(i, 1); g.took(c.kind, c); } else if (c.t > c.life) { this.hide(c); this.cores.splice(i, 1); } } }
}
