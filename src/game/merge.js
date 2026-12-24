// Upgrades that belong together. Whoever holds both, three levels between them, is offered what they make: one thing, once in a flight, and bigger than the two.
//   ripe(got): those on offer now. leads(got, id): what taking this card helps to make. Merged: does the work, called by the Arcade.
import { Vector3 } from 'three';
import { MISSILES } from './weapons.js';

export const MERGES = [
  { id: 'star', of: ['power', 'rate'], name: 'Star cannon', text: ['Your gun also fires bolts of light that home in'] },
  { id: 'thunder', of: ['storm', 'blast'], name: 'Thunderhead', text: ['Every few seconds lightning strikes all round you'] },
  { id: 'flock', of: ['rack', 'sides'], name: 'Missile swarm', text: ['Hunter missiles leave six at a time, each at its own target'] },
  { id: 'comet', of: ['shield', 'ram'], name: 'Comet shield', text: ['A shield that breaks throws everything back, and starts again'] },
  { id: 'sun', of: ['nova', 'chain'], name: 'Second sun', text: ['Nova lasts nearly twice as long and ends in a great blast'] },
  { id: 'feast', of: ['magnet', 'mend'], name: 'Harvest', text: ['Every power-up mends the jet and feeds the Nova drive'] },
];
export const MERGE = Object.fromEntries(MERGES.map(m => [m.id, m]));
const has = (got, id) => got[id] || 0, NEED = 3;
export const ripe = got => MERGES.filter(m => !got[m.id] && m.of.every(id => has(got, id)) && has(got, m.of[0]) + has(got, m.of[1]) >= NEED);
export const leads = (got, id) => MERGES.find(m => !got[m.id] && m.of.includes(id) && has(got, m.of[m.of[0] === id ? 1 : 0])) || null;

const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), DART = { ...MISSILES.dart, damage: 62, blast: 17 }, PATH = Array.from({ length: 9 }, () => new Vector3());
export class Merged {
  constructor(A) { this.A = A; this.near = []; this.reset(); }
  reset() { this.bolt = 0; this.k = 0; this.arm = 1; this.sky = 3; this.held = 0; this.wait = 0; this.nova = false; }
  // Enemies within r metres and `wide` radians of the nose, nearest first, no more than n.
  list(r, wide, n) {
    const g = this.A.g, p = g.player, L = this.near; L.length = 0; for (const u of g.units) { if (u.team !== 1 || !u.alive || u.gone || u.rock || u.mute) continue; v1.copy(u.pos).sub(p.pos); const d = v1.length(); if (d > r || wide < 3 && v1.dot(p.fwd) < d * Math.cos(wide)) continue; u.off = d; L.push(u); }
    L.sort((a, b) => a.off - b.off); if (L.length > n) L.length = n; return L;
  }
  step(dt) {
    const A = this.A, g = A.g, got = A.got, p = g.player, N = g.nova;
    if (got.star && (this.bolt -= dt) <= 0 && g.trigger && !p.gun.jam) { const L = this.list(1900, .75, 5); this.bolt = .2; if (L.length) { const T = L[this.k++ % L.length]; this.arm = -this.arm; p.point(this.arm * 4.2, -.4, -1, v1); v2.copy(T.pos).sub(v1).normalize().lerp(p.fwd, .6).normalize(); N.shoot(v1, v2, T, 15 * p.power, 2); g.sound.play('bolt', { gain: .4 }); } }
    if (got.thunder && (this.sky -= dt) <= 0) this.sky = this.strike() ? 4.5 : .5;
    if (got.comet) { this.wait -= dt; if (this.held > 0 && g.shield <= 0 && this.wait <= 0) { this.wait = 12; A.safe = Math.max(A.safe, 1.4); A.shockwave(800); g.shield = g.shieldMax * .5; g.note('Comet shield!', 1.4, true); } this.held = g.shield; }
    const on = N.on > 0; if (this.nova && !on && got.sun) A.shockwave(1500); this.nova = on;
  }
  // From just ahead of the jet (nearer it would blind the pilot) into the nearest, and from there on through the flock.
  strike() {
    const g = this.A.g, p = g.player, L = this.list(1000, 9, 24); if (!L.length) return false; let n = 1; p.point(0, 4, -90, PATH[0]); while (n < PATH.length) { let b = -1, s = n === 1 ? 1000 : 520; for (let i = 0; i < L.length; i++) { const d = L[i].pos.distanceTo(PATH[n - 1]); if (d < s) { s = d; b = i; } } if (b < 0) break; const u = L[b]; L.splice(b, 1); PATH[n].copy(u.pos); g.nova.queue.push({ t: .04 * n, u, dmg: 70 * p.power, type: 'arc' }); n++; }
    g.fx.chain?.(PATH.slice(0, n)); g.play2('chain', 'thunder', .8); g.shakeBy(.12); return true;
  }
  // Hunter missiles, six at once. Returns whether there was anything to hunt.
  flock() {
    const g = this.A.g, p = g.player, L = this.list(4200, 9, 6); if (!L.length) return false;
    for (let i = 0; i < 6; i++) { const T = L[i % L.length], s = i % 2 ? 1 : -1, w = 1 + (i >> 1); p.point(s * (1.6 + w), -.9, 0, v1); v3.copy(p.fwd).addScaledVector(p.right, s * .16 * w).addScaledVector(p.up, .12 * (w - 1.4)).normalize(); const m = g.weapons.launch(p, 'dart', T, v1, v3, 16 + 4 * w); if (m) { m.T = DART; m.quiet = true; } if (i < 2) g.fx.ignite(v1, p.vel); }
    g.sound.play('missile', { gain: .6 }); return true;
  }
  took() { const g = this.A.g, p = g.player; p.hp = Math.min(p.max, p.hp + p.max * .15); g.shield = Math.min(g.shieldMax, g.shield + g.shieldMax * .4); g.nova.give(.12); }
}
