// Whoever does not fight back is shot down. Enemies that fly past a jet that never fires grow bold: they come in greater numbers, aim better, and every hit counts for more.
// One burst is enough to make them careful again. So somebody who fights and misses is never punished for it, and nobody can fly through a war with the hands in the lap.
import { Vector3 } from 'three';
const v = new Vector3(), REACH = 3000, CALM = 7, RISE = 22, FALL = 3;      // metres, seconds without a shot, seconds up to full boldness, seconds down again
export class Nerve {
  constructor(g) { this.g = g; this.reset(); }
  reset() { this.k = this.quiet = this.told = 0; this.near = this.warned = false; }
  // A gun, a missile, the Blaster, Nova: anything that is fired.
  fought() { this.quiet = 0; }
  // What the end page adds to the cause.
  get advice() { return this.k > .4 ? ` You did not fire back. Hold ${this.g.input.s.device === 'touch' ? 'Gun' : this.g.keyOf('fire')} when an enemy is in your sights.` : ''; }
  step(dt) {
    const g = this.g, p = g.player, c = g.campaign; if (g.trigger || g.blast || g.nova.on > 0) this.fought();
    if ((g.tick & 15) === 0) { this.near = false; for (const u of g.units) if (u.team === 1 && u.alive && !u.gone && !u.rock && !u.bonus && v.copy(u.pos).sub(p.pos).lengthSq() < REACH * REACH) { this.near = true; break; } const T = g.selected; if (T && !T.f && !T.k.small && T.pos.distanceTo(p.pos) < 3200 && !g.advice.tell().a) this.near = false; }          // a giant whose weak spot is shut: there they are told to wait
    const war = this.near && p.alive && !g.over && !(g.auto > 0) && !g.rig.cine && !(c.arcade && c.show) && !c.shelter && !(c.free ? c.race : c.gates?.length > c.gate);          // a race is won by flying
    if (!p.alive || c.shelter) this.quiet = 0; else if (war) this.quiet += dt; this.k = Math.min(1, Math.max(0, this.k + (war && this.quiet > CALM ? dt / RISE : -dt / FALL)));
    p.open = 1 + 1.2 * this.k; if (!this.k) this.warned = false; if (this.k > .2 && !this.warned && this.told < 3 && !g.busy) { this.warned = true; this.told++; g.note(g.input.s.device === 'touch' ? 'They shoot. Hold Gun and shoot back!' : `They shoot. Hold ${g.keyOf('fire')} and shoot back!`, 3.5, true); g.play2('card', 'warn', .7); }
  }
}
