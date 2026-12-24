// The bonus round after a boss: drones in show formation, right in front of the jet. They neither shoot nor ram; hit them all and it pays.
// The figures are flown in a frame of their own that stays ahead of the jet and turns after it lazily, so whoever steers calmly has them in view.
import { Vector3 } from 'three';
import { Wasp, BODY } from './swarm.js';
import { Stage } from './manta.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }, p0 = new Vector3(), p1 = new Vector3(), FAR = 480, SMOKE = ['orange', 'white', 'blue'];
// Lines through the sky: right, up, forward, in metres from the middle of the stage, evenly spaced in time.
const LINES = {
  loop: [[-560, 120, 160], [-330, 20, 60], [-110, -70, 0], [80, -60, -20], [130, 50, -20], [30, 130, 0], [-90, 80, 0], [-70, -40, 0], [90, -70, 20], [330, 20, 80], [590, 130, 180]],
  eight: [[-560, -20, 160], [-330, -60, 50], [-130, -40, 0], [0, 30, 0], [120, 95, 0], [210, 30, 0], [120, -45, 0], [0, 30, 0], [-120, 95, 0], [-210, 30, 0], [-130, -45, 0], [30, 0, 0], [280, 90, 60], [590, 180, 180]],
  dive: [[0, 330, 1300], [10, 200, 850], [30, 80, 450], [70, 0, 180], [150, -10, 40], [280, 60, 0], [440, 160, 40], [640, 260, 120]],
  weave: [[-590, 0, 140], [-400, 55, 40], [-240, -35, 0], [-80, 55, 0], [80, -35, 0], [240, 55, 0], [400, -35, 40], [600, 20, 140]],
};
const curve = (L, t, out) => { const n = L.length - 1, x = clamp(t, 0, 1) * n, i = Math.min(n - 1, x | 0), f = x - i, a = L[Math.max(0, i - 1)], b = L[i], c = L[i + 1], d = L[Math.min(n, i + 2)], h = k => .5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f); return out.set(h(0), h(1), h(2)); };
// A wheel: from all sides into a ring, round and round, and out like a firework.
const wheel = (i, n, t, side, out) => { const a = i / n * 6.283 + side * t * 9, r = 62 + 520 * (1 - ease(0, .3, t)) + 620 * ease(.76, 1, t); return out.set(Math.cos(a) * r, 20 + Math.sin(a) * r, 0); };

// Each looks along its own figure, a second and a half ahead, while the whole stage flies on with the jet: the height that will be missing over a roof is won in time.
// The stage moves with every step of the game, not with every picture, or the formation would twitch on a phone that draws fewer than sixty.
class Dancer extends Wasp {
  constructor(u, show, set, i) { super(u, null, i); this.show = show; this.set = set; this.t = -i * set.gap; this.n = 0; this.fresh = true; this.need = 0; this.lift = 0; this.rise = 0; this.smoke = i & 1 ? null : show.g.fx.trail(set.smoke); }
  act(dt) {
    const u = this.u, S = this.show, v = u.vel, a = u.acc, ax = v.x, ay = v.y, az = v.z; S.frame(dt); this.t += dt; if (this.t > S.long) { u.gone = true; u.alive = false; return; }
    S.at(this.set, this.i, this.t / S.long, p0); if (!(this.n++ & 3)) { const g = S.g, P = g.player.vel; let need = 0; for (let k = 0; k < 1.7; k += .28) { S.at(this.set, this.i, (this.t + k) / S.long, p1); const x = p1.x + P.x * k, z = p1.z + P.z * k; need = Math.max(need, Math.max(g.world.roof(x, z), g.skyline.at(x, z)) + 60 - p1.y - Math.min(0, P.y) * k); } this.need = need; if (this.fresh) { this.fresh = false; this.lift = need; } } this.rise += (clamp((this.need - this.lift) * 3, -110, 330) - this.rise) * Math.min(1, dt * 7); this.lift = Math.max(0, this.lift + this.rise * dt); p0.y += this.lift; this.smoke?.push(p0, 1); const j = 1 / dt; v.set((p0.x - u.pos.x) * j, (p0.y - u.pos.y) * j, (p0.z - u.pos.z) * j); u.pos.copy(p0); const V = v.length() || 1, q = Math.min(1, dt * 6), l = u.fwd; l.x += (v.x / V - l.x) * q * 2; l.y += (v.y / V - l.y) * q * 2; l.z += (v.z / V - l.z) * q * 2; l.normalize(); a.x += ((v.x - ax) * j - a.x) * q; a.y += ((v.y - ay) * j - a.y) * q; a.z += ((v.z - az) * j - a.z) * q;
  }
}

export class Show extends Stage {
  // dice: numbers of this flight, so that a daily flight has the same show for everybody.
  constructor(g, { sector = 1, dice }) {
    super(g, FAR); this.t = 0; this.next = .2; this.long = Math.max(6.6, 10 - .5 * sector); this.every = this.long * .5; this.of = 40; this.hits = 0; this.over = false; this.units = [];
    const L = ['loop', 'eight', 'dive', 'weave', 'wheel']; for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(dice() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } this.sets = L.map((name, i) => ({ name, smoke: SMOKE[i % 3], side: dice() < .5 ? -1 : 1, n: 8, gap: name === 'wheel' ? 0 : name === 'dive' ? .2 : .24 })); this.set = 0;
  }
  at(set, i, t, out) {
    if (set.name === 'wheel') wheel(i, set.n, t, set.side, out); else { curve(LINES[set.name], t, out); out.x *= set.name === 'dive' ? i % 2 ? -1 : 1 : set.side; }
    return this.put(out);
  }
  update(dt) {
    const g = this.g; this.t += dt; this.frame(dt); if (this.set < this.sets.length && (this.next -= dt) <= 0) {
      const S = this.sets[this.set++]; this.next = this.every; for (let i = 0; i < S.n; i++) { this.at(S, i, 0, p0); p0.y = Math.max(p0.y, g.world.roof(p0.x, p0.z) + 60); const u = g.spawn('wasp', p0.x, p0.y, p0.z, this.h, 250); u.vel.copy(u.fwd).multiplyScalar(250); u.size(BODY); u.hp = u.max = 14; for (const q of u.parts) q.hp = q.max = 14; u.brain = new Dancer(u, this, S, i); u.gun = null; this.units.push(u); } g.sfx('whoosh', this.o, .7);
    }
    let n = 0; for (const u of this.units) if (u.alive && !u.gone) n++; else if (u.brain.smoke) { u.brain.smoke.end(); u.brain.smoke = null; } this.over = !n && this.set >= this.sets.length;
  }
}
