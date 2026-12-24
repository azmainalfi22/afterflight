// Under a bridge. The flying help keeps clear of whatever stands in the way by going over it, and so nobody with a thumb ever got under one.
// Whoever comes at a bridge low, or pushes down towards it, is led through under the deck: only if the jet can still get down in time, and only
// if the whole way is free. The way is flown ahead in thought, second by second, just as it will be flown. Pulling up while there is time leads over it.
//
//   duck.step(ay, dt)  once a picture, before the ground avoidance. ay: the stick, 1 up, -1 down
//   duck.on            null, or { name, x, y, z, a, d, top, open }: the middle of the gap, the direction through it, metres to go, how large the gap is
//   duck.open, far     above 0: it does not lead, but could; the bridge is `far` metres away
//   duck.sos          set by the ground avoidance when nothing else is sure to work: then the way under is taken whatever the stick says (must)
//   duck.hold         no steering now, the way is narrow
//   duck.lift()        how hard to go up or down now, in m/s²
//   duck.ring          the same place for the eye: k rises to 1 on the way there, stays faint while it is only possible
import { BRIDGES } from './places.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, SEEN = 1500, LAG = .35, OVER = 36;          // LAG: seconds until the wings bite. OVER: metres above a bridge that comes first
// From a height e above where it should be: how fast to go down, so that it can still be stopped softly. And how hard to push or pull for that.
const sink = e => e > 0 ? -Math.min(75, e * 1.5, 5.4 * Math.sqrt(e)) : Math.min(30, -e * 1.5), pull = (want, vy) => clamp((want - vy) * 2.4, -15, 28);

export class Duck {
  constructor(g) { this.g = g; this.on = null; this.gap = { name: '', x: 0, y: 0, z: 0, a: 0, d: 0, top: 0, open: 0, over: 0, till: 0 }; this.wait = this.ask = this.open = this.far = this.sos = 0; this.must = this.hold = false; this.ring = { name: '', x: 0, y: 0, z: 0, a: 0, open: 0, k: 0, want: 0 }; this.line = Array.from({ length: 7 }, () => ({ b: null, d: 0 })); }
  reset() { this.on = null; this.wait = this.ask = this.open = this.sos = 0; this.must = false; this.ring.want = 0; }
  step(ay, dt) {
    const g = this.g, p = g.player, P = p.pos, v = p.vel, was = this.on, w = g.world; this.on = null; this.wait -= dt; this.open -= dt; this.sos -= dt; if (!was) this.must = this.hold = false; const sos = this.sos > 0 && p.up.y > .7; if ((this.ask -= dt) < -.5) this.ring.want = 0; if (!p.alive || P.y > 480 || !w.regions || !was && this.wait > 0) return null;
    // what lies straight ahead only counts for who flies straight ahead
    const V = Math.hypot(v.x, v.z) || 1, ux = v.x / V, uz = v.z / V, turn = Math.abs(v.x * p.acc.z - v.z * p.acc.x) / (V * V); if (!was && !sos && (turn > .09 || g.saving > 0 || p.f.alpha > .2)) return null;
    const L = this.line, G = g.campaign.gates?.[g.campaign.gate]; let n = 0;
    for (const r in BRIDGES) { const c = w.regions[r]; if (!c || Math.abs(P.x - c.x) > 9000 || Math.abs(P.z - c.z) > 9000) continue; for (const b of BRIDGES[r]) { const d = this.cross(b, c, ux, uz); if (d === null) continue; let i = n++; for (; i > 0 && L[i - 1].d > d; i--) { L[i].b = L[i - 1].b; L[i].d = L[i - 1].d; } L[i].b = b; L[i].d = d; } }
    for (let i = 0; i < n; i++) {          // the first one it can still get under
      const { b, d } = L[i], held = was && was.name === b.name; if (d > SEEN || !held && d < (sos ? 40 : 120)) continue;
      const y = Math.max(12, Math.min(b.top * .55, b.top - 13)), near = held && d < 330;          // the last second and a half belongs to the bridge
      if (!near && !sos) {
        // a light touch upwards is a correction, a clear pull is an order
        if (turn > .22 && !this.must) continue; const race = G && G.y < b.top && Math.abs(G.x - P.x - ux * d) + Math.abs(G.z - P.z - uz * d) < 160, down = ay < -.15 || race || !g.help.thumbs && g.aim.y * d + P.y < b.top + 30;
        // in a race the rings lead: one that hangs in front of the bridge comes first. The way under it stays open meanwhile, and nobody needs saving from this bridge
        if (G && !race) { const q = (G.x - P.x) * ux + (G.z - P.z) * uz; if (q > 0 && q < d) { if (this.ask <= 0) { this.ask = .1; if (this.free(ux, uz, i, y, V, held, false, d + 70)) { this.open = .25; this.far = d; } } continue; } }
        if (held && (this.must || ay > (race ? .75 : .45)) && !(ay > .45 && g.escape(1, .3) > 6)) this.must = true;          // too late to go over it now
        else if (ay > (race ? .75 : held ? .45 : .15) || !down && P.y > b.top + (held ? 80 : 16)) { if (!held && this.ask <= 0) { this.ask = .3; this.ring.want = 0; if (this.free(ux, uz, i, y, V, false, false, d + 70, V * .8)) { this.show(b, ux, uz, d, y, .3); if (g.help.thumbs && d < 1300) g.hint('under', 'Stick down: under the bridge', 2); } } continue; }
      }
      // out behind it, or, where another bridge follows, under both
      if (!(held && this.wait > 0)) { this.wait = held ? .07 : .12; if (sos && !held) this.must = true; const next = i + 1 < n && L[i + 1].d < d + 900 ? L[i + 1].d : 0; if (!this.free(ux, uz, i, y, V, held || sos, near, d + 70) && !(next && this.free(ux, uz, i, y, V, held || sos, near, next + 70))) continue;
        // steering is free as long as the way is: whoever would steer into a pylon flies straight on, or, far enough away with room beside him, leaves
        const c = p.f.ctl, side = c.mode === 'hand' ? c.turn : (v.x * p.acc.z - v.z * p.acc.x) / (V * V), k = clamp(side * .7, -.25, .25), cos = Math.cos(k), sin = Math.sin(k); this.hold = near || Math.abs(side) > .015 && !this.free(ux * cos - uz * sin, uz * cos + ux * sin, i, y, V, held || sos, near, d + 70);
        if (this.hold && d > 520 && Math.abs(side) > .1 && g.escape(side > 0 ? 3 : 2, 0) > 6) { this.hold = false; continue; } }
      const o = this.gap; o.name = b.name; o.x = P.x + ux * d; o.y = y; o.z = P.z + uz * d; o.d = d; o.top = b.top; o.open = b.top * .42; o.over = this.first(i); o.till = o.over ? L[i - 1].d + 12 : 0; o.a = Math.atan2(ux, -uz); this.show(b, ux, uz, d, y, 1); return this.on = o;
    }
    return null;
  }
  show(b, ux, uz, d, y, want) { const P = this.g.player.pos, r = this.ring; r.name = b.name; r.x = P.x + ux * d; r.y = y; r.z = P.z + uz * d; r.a = Math.atan2(ux, -uz); r.open = b.top * .42; r.want = want; if (want === 1) this.ask = .3; }
  // Metres to where this line crosses the bridge, or null: beside it, along it instead of through it, or too far away.
  cross(b, c, ux, uz) {
    const P = this.g.player.pos, ax = c.x + b.a[0] - P.x, az = c.z + b.a[1] - P.z, dx = b.b[0] - b.a[0], dz = b.b[1] - b.a[1], l = Math.hypot(dx, dz), den = ux * dz - uz * dx; if (Math.abs(den) < l * .6) return null;
    const d = (ax * dz - az * dx) / den; if (d < -70 || d > SEEN + 900) return null; const k = ((ux * d - ax) * dx + (uz * d - az) * dz) / (l * l), m = 26 / l; return k < m || k > 1 - m ? null : d;
  }
  // How high to stay until the bridges in front of the i-th are passed, or 0.
  first(i) { let h = 0; for (let j = 0; j < i; j++) if (this.line[j].d > -12) h = Math.max(h, this.line[j].b.top + OVER); return h; }
  // The way down, through, and from `out` metres on up again, flown in thought. Free of roofs, pylons and the deck itself, wings and all? Once on the way (`held`) a little less room will do.
  // Bridges in front of the i-th on the line are flown over. late: metres until it begins, for somebody who has yet to push the stick.
  free(ux, uz, i, y, V, held, near, out, late = 0) {
    const g = this.g, P = g.player.pos, w = g.world, wing = near ? 0 : held ? 12 : 16, room = near ? 4 : held ? 5 : 8, L = this.line, d = L[i].d, over = this.first(i), till = over ? L[i - 1].d + 12 : 0; let Y = P.y, W = g.player.vel.y, A = g.player.acc.y;
    for (let s = 0; s < (near ? d + 120 : out + 550);) {
      const n = s < out + 20 ? 20 : 40, t = n / V; A += ((s < late ? 0 : pull(s < out ? sink(Y - (s < till ? Math.max(y, over) : y)) : 45, W)) - A) * Math.min(1, t / LAG); W += A * t; Y += W * t; s += n; for (let j = 0; j <= i; j++) if (s >= L[j].d && s - n < L[j].d && (j < i ? Y < L[j].b.top + (held ? 20 : 28) : Y > L[j].b.top - (held ? 7 : 9))) return false; if (s < 30) continue;
      for (let q = wing ? -1 : 0; q < (wing ? 2 : 1); q++) { const x = P.x + ux * s - uz * wing * q, z = P.z + uz * s + ux * wing * q; if (w.roof(x, z) > Y - room || this.blocked(x, Y, z, room, ux * n / 2, uz * n / 2)) return false; }
    }
    return true;
  }
  // sx, sz: half a step, so that no cable slips between two of them.
  blocked(x, y, z, room, sx, sz) { for (const o of this.g.towers) { const dx = x - o.x, dz = z - o.z; if (Math.abs(dx) > o.r + 24 || Math.abs(dz) > o.r + 24 || y > o.y + o.hy + room || y < o.y - o.hy - room) continue; if (Math.abs(dx * o.c - dz * o.s) < o.hx + 4 + Math.abs(sx * o.c - sz * o.s) && Math.abs(dx * o.s + dz * o.c) < o.hz + 4 + Math.abs(sx * o.s + sz * o.c)) return true; } return false; }
  lift() { const p = this.g.player; const o = this.on; return pull(sink(p.pos.y - (o.till > 0 ? Math.max(o.y, o.over) : o.y)), p.vel.y); }
}
