// What am I fighting, and with what? The first time a machine shows up it is introduced: what it is, what it wants, what beats it.
// From then on one short line on the target says what to do this second, and the button for it lights up.
import { store } from '../ui/store.js';

// name, what it is after, what beats it
export const FOES = {
  wasp: ['Drones', 'They dive on the city in small groups.', 'Red ones are diving. Shoot those first!'],
  hive: ['The hive', 'A flying factory. It wants to reach the bridge.', 'Hold Blaster. Let go when a bay glows.'],
  viper: ['Fighter', 'This one is after you, not the city.', 'Dodge when it fires, then hit back.'],
  ace: ['Wraith', 'Their best. A shield covers its front.', 'Get behind it, or break the shield with Blaster.'],
  anvil: ['Bomber', 'It carries one bomb for the city centre.', 'Missiles, then the gun into its engines.'],
  bomb: ['The bomb', 'It is falling on the city.', 'Shoot it now. It bursts in the air.'],
  sam: ['Launcher', 'It fires missiles at you from the ground.', 'One missile is enough.'],
  destroyer: ['Destroyer', 'Its rail gun is aimed at the bridge.', 'Hold Blaster. Let go when the reactor glows.'],
  jammer: ['Jammer', 'It blinds your radar and your missiles.', 'Gun and Blaster still work.'],
  anchor: ['Anchor', 'Three of these hold the siphon over the city.', 'Hold Blaster and let go close to it.'],
  manta: ['Manta', 'It sows glowing pearls right ahead of you.', 'Slip between them, or roll through.'],
  coil: ['Serpent', 'As long as a street, made of burning rings.', 'Break the rings one by one, then its open jaw.'],
  siphon: ['The siphon', 'It drinks the light out of the city.', 'Hold Blaster and let go at the glowing heart.'],
  obsidian: ['Obsidian', 'One shot from it ends every city on Earth.', 'Turrets first, then the open bays, then the core.'],
};
const WARN = 2.6;

export class Advice {
  constructor(g) { this.g = g; this.now = { a: '', t: '' }; this.reset(); }
  reset() { this.card = null; this.wait = 1.2; this.seen = null; }

  // The introduction. One at a time, never while something is about to hit, and only once for each kind.
  meet(dt) {
    const g = this.g, C = this.card; if (C) { if ((C.left -= dt) <= 0) this.card = null; return; } if (g.campaign.arcade || (this.wait -= dt) > 0) return; const T = g.selected; if (!T || g.over || g.auto > 0 || g.rig.cine || !g.player.alive || g.nova.on > 0 || g.dodge.soon < 4 || g.state.note.left > 0) return;
    const kind = T.boss ? 'obsidian' : T.kind, F = FOES[kind], met = store.progress.met ||= {}; if (!F || met[kind] || T.pos.distanceTo(g.player.pos) > (T.k.small || T.f ? 2300 : 6500)) return; met[kind] = 1; store.save();
    this.card = { name: F[0], what: F[1], how: F[2], left: 5.5, secs: 5.5, kind }; this.wait = 6; g.radio = null; g.lapse(.22, 2.6); g.play2('card', 'radio', .7);
  }

  // One thing to do with this target now: `a` the button for it, `t` the words.
  tell() {
    const g = this.g, p = g.player, T = g.selected, o = this.now; o.a = o.t = ''; if (!p.alive || g.over || g.auto > 0) return o; if (g.dodge.soon < WARN && g.dodge.ready && !g.dodge.on) { o.a = 'flare'; o.t = 'Dodge'; return o; } if (!T) return o;
    if (!(T.k.small && T.brain?.dive) && !this.bare(T) && g.raider()) { o.a = 'target'; o.t = 'Target the red ones'; return o; }
    const d = T.pos.distanceTo(p.pos), full = g.nova.charge >= 1, hold = (open, wait, reach = 2900) => { if (!open) { o.t = wait; return o; } if (d > reach) { o.t = 'Get closer'; return o; } o.a = 'blaster'; o.t = full ? 'Let go' : 'Hold Blaster'; return o; }, open = n => { const q = T.part?.(n); return q && !q.immune && !q.dead; };
    if (T.boss) return hold(T.parts.some(q => !q.immune && !q.dead), 'Wait for the glow', 3000); if (T.kind === 'hive') return hold(T.brain.open >= 0, 'Wait: the next bay opens soon'); if (T.kind === 'serpent') return hold(open('heart'), 'Hit the rings first'); if (T.kind === 'destroyer') return hold(open('reactor'), 'Wait for the reactor to glow'); if (T.kind === 'siphon') return hold(open('heart'), 'Its heart is shut'); if (T.kind === 'anchor') return hold(true);
    if (g.lock >= 1 && g.fair && g.racks[g.pick] > 0 && !T.k.small) { o.a = 'missile'; o.t = 'Missile'; return o; } if (T.kind === 'sam' || T.kind === 'jammer') return hold(true);
    if (T.guard > 0 && T.guardMax >= 100 && d < 1500 && this.front(T)) return hold(true, '', 1400);
    if (d < 1350) { o.a = 'fire'; o.t = 'Gun'; } else o.t = g.racks[g.pick] > 0 && g.lock > .05 && !T.k.small ? 'Hold it in the circle' : 'Get closer'; return o;
  }
  // Something big in reach has its weak spot open. That comes first: the moment passes.
  bare(T) { return !T.k.small && !T.f && T.pos.distanceTo(this.g.player.pos) < 3200 && (T.kind === 'hive' ? T.brain.open >= 0 : T.kind === 'anchor' || T.parts.some(q => !q.immune && !q.dead && (T.boss || q.name === 'reactor' || q.name === 'heart'))); }
  front(T) { const p = this.g.player.pos, q = T.pos; return (p.x - q.x) * T.fwd.x + (p.y - q.y) * T.fwd.y + (p.z - q.z) * T.fwd.z > 0; }
}
