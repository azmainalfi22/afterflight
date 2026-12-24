// Low flying and what it is worth: between towers, past a wall, along roofs and water, under a bridge, close past a sight.
// Free roam and the arcade share it; what a stunt pays is up to them.
//
//   const S = new Stunts(game, (id, name, points, short) => …)      id: canyon | close | low | bridge | buzz
//   S.reset()      S.step(dt, city)      S.count (of each kind, and the longest canyon in seconds)      S.live { name, secs } while one lasts
import { BRIDGES, SITES } from './places.js';

// A sight in a word or two, for a line that also has to hold the points.
export const brief = s => s.replace(/^the | Building$/g, '');

const TOP = 2700, REACH = [13, 20, 30, 44, 62];

export class Stunts {
  constructor(g, done) { this.g = g; this.done = done; this.live = { name: '', secs: 0 }; this.reset(); }
  reset() { this.count = { canyon: 0, close: 0, low: 0, bridge: 0, buzz: 0, best: 0 }; this.t = 0; this.canyon = this.low = this.wall = this.gap = this.wait = this.tops = this.wet = 0; this.shave = -9; this.sides = {}; this.seen = {}; this.live.name = ''; }
  // True while something is going on that is not over yet.
  get on() { return this.canyon > .3 || this.low > .5; }
  // Twenty times a second: how close are the walls left and right, and what is under the belly.
  step(dt, here) {
    const g = this.g, p = g.player, P = p.pos, f = p.f, w = g.world, L = this.live, N = this.count; this.t += dt; if (f.tas < 110 || P.y > TOP || g.auto > 0 || !here) { this.canyon = this.low = this.wall = 0; return; } this.bridges(here); this.sights(here); this.wait += dt; if (this.wait < .05) return; const h = Math.min(.1, this.wait); this.wait = 0;
    const V = Math.hypot(p.vel.x, p.vel.z) || 1, rx = -p.vel.z / V, rz = p.vel.x / V; let l = 99, r = 99; for (let i = 0; i < 5; i++) { const d = REACH[i]; if (l > 90 && w.roof(P.x - rx * d, P.z - rz * d) > P.y + 5) l = d; if (r > 90 && w.roof(P.x + rx * d, P.z + rz * d) > P.y + 5) r = d; }
    if (l < 90 && r < 90) { this.canyon += h; this.gap = 0; } else if (this.canyon > 0 && (this.gap += h) > .35) { const s = this.canyon; this.canyon = 0; if (s > .35) { N.canyon++; N.best = Math.max(N.best, s); this.done('canyon', s > 2.4 ? `Street canyon, ${s.toFixed(1)} s` : 'Between the towers', Math.round(150 + 190 * s), s > 2.4 ? 'Street canyon' : 'Between the towers'); } }
    const near = Math.min(l, r); if (near <= 24) this.wall = Math.min(this.wall || 99, near); else if (this.wall && near > 40) { if (this.canyon > .2 || this.shave > this.t - 3) { this.wall = 0; return; } this.shave = this.t; N.close++; const close = this.wall <= 14, name = close ? 'Paint scraper' : 'Close shave'; this.done('close', name, close ? 260 : 140, name); this.wall = 0; }
    const under = w.roof(P.x, P.z), agl = P.y - under; if (agl < 34 && f.tas > 150) { this.low += h; if (under > w.ground(P.x, P.z) + 8) this.tops += h; else if (under <= .2) this.wet += h; } else if (agl > 48 && this.low > 0) { const s = this.low; this.low = 0; if (s > 1.3) { N.low++; const name = this.tops > s * .5 ? 'Rooftop run' : this.wet > s * .6 ? 'Wave skimmer' : 'Low pass'; this.done('low', name, Math.round(70 + 75 * Math.min(s, 12)), name); } this.tops = this.wet = 0; }
    if (this.canyon > .3) { L.name = 'Canyon'; L.secs = this.canyon; } else if (this.low > 1) { L.name = 'Low'; L.secs = this.low; } else L.name = ''; if (this.on) g.nova.give(h * .02);
  }
  bridges(here) {
    const g = this.g, p = g.player, B = BRIDGES[here], c = g.world.regions[here], S = this.sides; if (!B || p.pos.y > 400) { for (const b of B || []) S[b.name] = undefined; return; } const x = p.pos.x - c.x, z = p.pos.z - c.z;
    for (const b of B) { const dx = b.b[0] - b.a[0], dz = b.b[1] - b.a[1], s = dx * (z - b.a[1]) - dz * (x - b.a[0]), was = S[b.name]; S[b.name] = s; if (was === undefined || was * s > 0) continue; const t = ((x - b.a[0]) * dx + (z - b.a[1]) * dz) / (dx * dx + dz * dz); if (t < .02 || t > .98 || p.pos.y > b.top) continue; this.count.bridge++; g.event('bridge'); this.done('bridge', `Under the ${b.name}`, 750, b.name); g.emit('sight', { city: here, id: 'under-' + b.name }); }
  }
  sights(here) {
    const g = this.g, P = g.player.pos, c = g.world.regions[here]; if ((g.tick & 7) > 1) return;
    for (const s of SITES[here]) { const dx = P.x - c.x - s[2], dz = P.z - c.z - s[3], d2 = dx * dx + dz * dz; if (d2 > 48400 || (this.seen[s[0]] ?? -99) > this.t - 75) continue; const top = g.world.ground(s[2] + c.x, s[3] + c.z) + s[4]; if (P.y < top + 80) { this.seen[s[0]] = this.t; this.count.buzz++; this.done('buzz', `Buzzed ${s[1]}`, 220, brief(s[1])); g.emit('sight', { city: here, id: s[0] }); } }
  }
}
