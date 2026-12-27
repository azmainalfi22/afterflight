// The move that is the pilot's own: a hard roll to the side, flares out, and for half a second nothing can touch the jet.
// Whoever does it at the last moment gets time to breathe, some Nova, and a counter: a few seconds of double damage with the one who fired already locked.
// The jet flies itself and finds its targets; when to dodge is up to the player.
import { Vector3 } from 'three';
import { MISSILES } from './weapons.js';
import { store } from '../ui/store.js';

const v1 = new Vector3(), v2 = new Vector3(), clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const WAIT = 2.1, GHOST = .62, ROLL = .78, LAST = 1.15, WARN = 3.2, COUNTER = 4.5;       // seconds: until the next one, untouchable, the roll, "at the last moment", first warning, double damage
const HARD = new Set(['ram', 'water', 'scrape', 'crash']);                                     // what no roll helps against

export class Dodge {
  constructor(g) { this.g = g; this.reset(); }
  reset() { this.t = 9; this.wait = 0; this.side = 1; this.jink = 0; this.counter = 0; this.soon = 9; this.who = null; this.done = true; this.run = 0; this.eye = null; if (this.g.player) this.g.player.ghost = false; }
  get on() { return this.t < ROLL; }
  get ready() { return this.wait <= 0; }
  get last() { return this.soon < LAST; }
  // How far round the jet is, in radians: all the way, quick at first.
  get angle() { return this.on ? this.side * 6.2832 * (1 - (1 - this.t / ROLL) ** 1.8) : 0; }
  // The same for a head inside the cockpit: a hard lean and back. A whole turn of the world is no fun on a small screen.
  get lean() { return this.on ? this.side * Math.sin(Math.PI * this.t / ROLL) : 0; }

  // Seconds until something hits: a missile on its way, or a gun that has lined up. `who` is the one behind it.
  look() {
    const g = this.g, p = g.player; let t = 9, w = null; for (const m of g.weapons.missiles) { if (!m.on || m.target !== p) continue; v1.copy(p.pos).sub(m.pos); const d = v1.length(), c = Math.max(120, v2.copy(m.vel).sub(p.vel).dot(v1) / d), s = d / c; if (s < t) { t = s; w = m.from; } } this.shot = !!w;
    for (const u of g.units) if (u.team === 1 && u.alive && u.tell > 0 && u.brain?.target === p) { const s = u.tell >= 1 ? .1 : .25 + (1 - u.tell) * .5; if (s < t) { t = s; w = u; } } this.soon = t; this.who = w;
  }

  // x: which way, -1 left, 1 right, 0 as the jet likes. Returns whether it went.
  go(x = 0) {
    const g = this.g, p = g.player; if (!p.alive || g.over || g.auto > 0) return false; if (this.wait > 0) { g.sound.play('uiback', { gain: .35 }); return false; }
    this.look(); const last = this.last, who = this.who; this.side = Math.abs(x) > .15 ? Math.sign(x) : this.away(who); this.t = 0; this.wait = WAIT * (g.campaign.nimble ?? 1); this.done = false; p.ghost = true; g.stats.dodges = (g.stats.dodges || 0) + 1;
    // sideways over the ground, to the side where there is room; between two walls, and while the jet is being saved from one, it only rolls
    const h = Math.hypot(p.fwd.x, p.fwd.z) || 1; v1.set(-p.fwd.z / h, 0, p.fwd.x / h); this.jink = 0; if (g.saving > 0); else if (g.room(v1, this.side, 95, 9)) this.jink = this.side; else if (g.room(v1, -this.side, 95, 9)) this.jink = this.side = -this.side;
    g.flareN = 3; g.sound.play('flare', { gain: .7 }); g.play2('dodge', 'whoosh', .9); g.shakeBy(.18);
    // what is about to hit loses the jet. Further out it may still find it again: then only the flares help
    for (const m of g.weapons.missiles) { if (!m.on || m.target !== p) continue; const s = m.pos.distanceTo(p.pos) / Math.max(200, m.vel.length() - p.vel.length() * .4); if (s < 1.7 || g.rnd() < (g.help.thumbs ? .8 : .55)) g.weapons.lose(m, 'flare'); }
    if (last && who) this.perfect(who); return true;
  }
  away(u) { const p = this.g.player; if (u && u.pos) { const s = v1.copy(u.pos).sub(p.pos).dot(p.right); if (Math.abs(s) > 60) return s > 0 ? -1 : 1; } return Math.abs(p.f.rollAngle) > .15 ? Math.sign(p.f.rollAngle) : (this.flip = -(this.flip || 1)); }
  // Something passed through where the jet has just been.
  saved(from) { if (!this.done && from) this.perfect(from); }
  perfect(u) {
    const g = this.g, p = g.player, N = g.nova; if (this.done) return; this.done = true; this.run++; g.stats.perfect = (g.stats.perfect || 0) + 1; g.star(); this.wait = Math.min(this.wait, .9); this.counter = COUNTER; g.score += 150 * g.combo; g.bump(7); N.give(.14); g.lapse(.34, .85); g.fx.ring(p.pos, 34, 0x9fe8ff, .55); g.play2('perfect', 'core', .9); g.input.rumble?.(.7, .9, 160); g.shield = Math.min(g.shieldMax, g.shield + g.shieldMax * .25);
    const T = u.alive && !u.gone && g.valid(u) ? u : null; if (T) { g.selected = T; g.lock = 1; this.eye = T; if (g.help.on) g.help.face(T); } g.note('Perfect dodge!  ×2 damage', 1.6, true); g.chat('perfect', 'MAGPIE', ['How did you do that?', 'It went right past you!', 'Now give it back to them.'], 14, .7);
  }

  step(dt) {
    const g = this.g, p = g.player; this.wait -= dt; this.counter = Math.max(0, this.counter - dt); if (this.counter <= 0 || this.eye && (!this.eye.alive || this.eye.gone)) this.eye = null; if (this.t < ROLL) { const k = this.t / ROLL; if (this.jink) { const s = 62 * 6 * k * (1 - k) / ROLL * dt, h = Math.hypot(p.fwd.x, p.fwd.z) || 1; p.pos.x -= p.fwd.z / h * s * this.jink; p.pos.z += p.fwd.x / h * s * this.jink; } this.t += dt; p.ghost = this.t < GHOST; } else p.ghost = false;
    if ((g.tick & 3) === 0) this.look();
    // The first missile of a new pilot nearly stops in the air, so there is time to read what to do about it.
    const M = store.progress.met ||= {}; if (!M.dodge && this.shot && this.soon < LAST * .98 && this.ready && !this.on && p.alive && !g.over) { M.dodge = 1; store.save(); g.advice.card = null; g.lapse(.07, 3.2); g.note(`Press Dodge${g.input.s.device === 'touch' ? '' : ` (${g.keyOf('flare')})`} now! At the last moment it pays most.`, 3.2, true); g.play2('card', 'warn', .8); }
  }
  // Which blows the roll takes out of the world.
  stops(type) { return !HARD.has(type); }
}

// Somebody has to shoot for there to be something to dodge. Where nobody else does, a machine ahead sends the player one missile at a time,
// always from where it can be seen coming. Those that have missiles of their own (jets, launchers, destroyers), or pearls, are left to it.
const OWN = new Set(['viper', 'ace', 'sam', 'destroyer', 'bomb', 'meteor', 'manta']), GAP = [15, 11, 8.5], ONE = [null], THIN = { ...MISSILES.sting, tvc: 260, burn: 9, boost: 80, gimbal: 1.5 };          // up there is no air for fins: it steers with its engine, and so that burns longer
export class Hunt {
  constructor(g) { this.g = g; this.at = new Vector3(); this.reset(); }
  reset() { this.wait = 15; }
  step(dt) {
    const g = this.g, p = g.player, c = g.campaign; if (!p.alive || g.over || g.auto > 0 || g.rig.cine || g.advice.card || g.nova.on > 0 || !(c.city || c.free || g.boss)) return; if (c.arcade && c.show) { this.wait = Math.max(this.wait, 5); return; }          // the bonus round is for shooting, not for being shot at
    if (g.weapons.missiles.some(m => m.on && m.target === p)) { this.wait = Math.max(this.wait, g.hard.hunt ? g.hard.hunt * .5 : 6); return; } if ((this.wait -= dt * (1 + 2 * g.nerve.k)) > 0 || !g.dodge.ready) return;
    let best = 1e9, T = null; for (const u of g.units) { if (u.team !== 1 || !u.alive || u.gone || u.bonus || u.rock || u.brain?.dive || OWN.has(u.kind)) continue; for (const q of u.boss ? u.parts : ONE) { if (q && q.dead) continue; if (q) u.point(q.x, q.y, q.z, v2); else v2.copy(u.pos); v1.copy(v2).sub(p.pos); const d = v1.length(); if (d < (u.boss ? 800 : 1000) || d > 3800) continue; const a = v1.angleTo(p.fwd); if (a > (u.boss ? 1.5 : .9)) continue; const s = a * 900 + Math.abs(d - 1700) * .5 + (u.k.small ? 900 : 0); if (s < best && !g.world.hit(v2, p.pos, null)) { best = s; T = u; this.at.copy(v2); } } }
    if (!T) { this.wait = .8; return; } if (p.pos.y > 9000) (T.arms ||= {}).sting = THIN; this.wait = (g.hard.hunt || GAP[store.settings.difficulty ?? 1]) * (.8 + g.rnd() * .4) * (T.boss ? .6 : 1);
    v1.copy(p.pos).sub(this.at).normalize(); v2.copy(this.at).addScaledVector(v1, (T.boss ? 30 : T.radius) + 4); g.weapons.launch(T, 'sting', p, v2, v1, 30); g.fx.flash(v2, T.k.small ? 26 : 60); g.sfx('missile', v2, 1); g.onIntent?.(T, 'launch');
  }
}
