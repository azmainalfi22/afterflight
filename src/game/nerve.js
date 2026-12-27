// Whoever does not fight back is shot down. Enemies that fly past a jet that never fires grow bold: they come in greater numbers, aim better, and every hit counts for more.
// One burst is enough to make them careful again. So somebody who fights and misses is never punished for it, and nobody can fly through a war with the hands in the lap.
import { Vector3 } from 'three';
const v = new Vector3(), REACH = 3000, CALM = 6, RISE = 18, FALL = 3;      // metres, seconds of chances not taken, seconds up to full boldness, seconds down again
export class Nerve {
  constructor(g) { this.g = g; this.reset(); }
  reset() { this.k = this.quiet = this.told = 0; this.near = this.chance = this.warned = false; }
  // A gun, a missile, the Blaster, Nova: anything that is fired.
  fought() { this.quiet = 0; }
  // What the end page adds to the cause.
  get advice() { return this.k > .4 ? ` You did not fire back. Hold ${this.g.input.s.device === 'touch' ? 'Gun' : this.g.keyOf('fire')} when an enemy is in your sights.` : ''; }
  step(dt) {
    const g = this.g, p = g.player, c = g.campaign; if (g.trigger || g.blast || g.nova.on > 0) this.fought();
    if ((g.tick & 15) === 0) { this.near = this.chance = false; for (const u of g.units) if (u.team === 1 && u.alive && !u.gone && !u.rock && !u.bonus && v.copy(u.pos).sub(p.pos).lengthSq() < REACH * REACH) { this.near = true; this.chance = !!g.advice.tell().a; break; } }
    const war = this.near && p.alive && !g.over && !(g.auto > 0) && !g.rig.cine && !(c.arcade && c.show) && !c.shelter && !(c.free ? c.race : c.gates?.length > c.gate);          // a race is won by flying
    // Only the time counts in which a button says "now": on the long way to a target, or while a giant's weak spot is shut, nobody has to shoot.
    if (!p.alive || c.shelter) this.quiet = 0; else if (war && this.chance) this.quiet += dt; if (!war || this.quiet < CALM) this.k = Math.max(0, this.k - dt / FALL); else if (this.chance) this.k = Math.min(1, this.k + dt / RISE);
    p.open = 1 + 1.2 * this.k; if (!this.k) this.warned = false; if (this.k > .2 && !this.warned && this.told < 3 && !g.busy) { this.warned = true; this.told++; g.note(g.input.s.device === 'touch' ? 'They are shooting at you. Hold Gun and shoot back!' : `They are shooting at you. Hold ${g.keyOf('fire')} and shoot back!`, 3.5, true); g.play2('card', 'warn', .7); }
  }
}
