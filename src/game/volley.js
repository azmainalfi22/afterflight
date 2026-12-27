// Whatever flies ahead of the jet shoots back. Enemies hop over the player and stay in front, so that nobody has to turn round for them; with guns only in their noses they were flying targets there.
// So each of them carries one in the tail as well. One machinery for all of them: every few seconds the best placed ones in view take aim (a red ring), and send bolts thick enough to be seen coming.
// How often, how many and how well aimed is `fire` of the difficulty: see HARD in game.js, and for the arcade `fitted` in arcade.js. A jet that keeps its course is hit; steering away, rolling out of it, or shooting first helps.
import { Vector3 } from 'three';
import { lead } from './weapons.js';

const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3(), UP = new Vector3(0, 1, 0), mix = (a, b, k) => a + (b - a) * k;
export const BOLT = { speed: 760, spread: 0, damage: 6, heat: 0, drag: 0, life: 2.05, every: 1, straight: true, big: 2, glow: 3 }, NEAR = 230, FAR = 1750, WIDE = .8, AIM = .42;       // metres, radians off the nose, seconds between the ring and the first bolt
const HEAVY = { ...BOLT, damage: 10, big: 2.4 }, ARMED = new Set(['wasp', 'viper', 'ace']);

export class Volley {
  constructor(g) { this.g = g; this.crew = []; this.reset(); }
  reset() { this.wait = 2.5; this.crew.length = 0; this.shots = 0; this.was = 0; }
  // 0..1 how far this one has got with aiming, for the display.
  tell(u) { for (const c of this.crew) if (c.u === u) return c.on ? 1 : Math.min(1, 1 - c.t / AIM); return 0; }
  get open() { const g = this.g, c = g.campaign; return g.player.alive && !g.over && !(g.auto > 0) && !g.rig.cine && !g.advice.card && !(g.nova.on > 0) && !(c.arcade && c.show) && !c.shelter && !(c.free && c.race); }
  step(dt) {
    const g = this.g, p = g.player, H = g.hard, k = g.nerve.k; if (!H || !this.open) { this.crew.length = 0; this.wait = Math.max(this.wait, 1); return; }
    const f = H.fire ?? .5; for (let i = this.crew.length - 1; i >= 0; i--) { const c = this.crew[i]; if (!c.u.alive || c.u.gone) { this.crew.splice(i, 1); continue; } if ((c.t -= dt) > 0) continue; c.on = true; this.shoot(c.u, f, k); c.t = .13; if (--c.n <= 0) this.crew.splice(i, 1); }
    // What has just hit home buys a moment of quiet, and so does a target that is no fighter: whoever holds the Blaster on an anchor cannot shoot back at the drones around it.
    const all = p.hp + g.shield; if (all < this.was) this.wait += (this.was - all) / (p.max + g.shieldMax) * mix(5, 2, Math.min(1, f)); this.was = all; const T = g.selected, busy = T && !ARMED.has(T.kind) && !T.k.coil ? .55 : 1;
    if ((this.wait -= dt * busy * (1 + 1.4 * k)) > 0) return; const n = this.pick(f); this.wait = n ? mix(3.6, 1.35, f) * (.8 + g.rnd() * .4) : .3;
  }
  // The ones nearest to the middle of the view; whoever has just fired waits for the next turn.
  pick(f) {
    const g = this.g, p = g.player, most = 1 + Math.floor(f * 1.7 + g.rnd() * .6); let n = 0;
    for (; n < most; n++) {
      let best = 1e9, T = null; for (const u of g.units) { if (u.team !== 1 || !u.alive || u.gone || u.bonus || u.rock || u.brain?.dive || !ARMED.has(u.kind) || u.shotT > g.time - 1.6 || u.tell > 0) continue; v1.copy(u.pos).sub(p.pos); const d = v1.length(); if (d < NEAR || d > FAR * Math.max(.6, p.sig ?? 1)) continue; const a = Math.acos(Math.max(-1, Math.min(1, v1.dot(p.fwd) / d))); if (a > WIDE) continue; const s = a * 900 + Math.abs(d - 800) * .6; if (s < best && !(u.pos.y < 700 && g.world.hit(u.pos, p.pos, null))) { best = s; T = u; } }
      if (!T) break; T.shotT = g.time; this.crew.push({ u: T, t: AIM + n * .16, n: 2 + Math.round(f * 2) }); g.fx.ring(T.pos, 13, 0xff4a30, .4);
    }
    return n;
  }
  shoot(u, f, k) {
    const g = this.g, p = g.player; v3.copy(u.pos); if (lead(v3, u.vel, p, BOLT, v1) < 0) return; const e = mix(.026, .009, Math.min(1.2, f)) * (1 - .5 * k); v2.crossVectors(v1, UP).normalize(); v4.crossVectors(v2, v1); v1.addScaledVector(v2, (g.rnd() + g.rnd() - 1) * e).addScaledVector(v4, (g.rnd() + g.rnd() - 1) * e).normalize();
    v3.addScaledVector(v1, u.radius * .8); g.weapons.shell(u, u.f ? HEAVY : BOLT, v3, v1, u.vel, 0, true); g.fx.muzzle(v3, v1, u.vel); g.sfx('enemygun', u.pos, 1, 7000 + u.id); this.shots++; g.underT = g.time;
  }
}
