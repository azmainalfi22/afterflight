// What becomes of a machine that is beaten. We are here for the people below, so nothing we shoot down may come down on them:
// a wreck runs for open water and goes in with a splash, and where none is in reach it burns up high above the roofs.
// Only out in the mountains, where nobody lives, does one hit the ground.
import { Vector3 } from 'three';

const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), D = Math.PI / 180;
const FAR = [260, 420, 620, 880, 1200, 1600, 2100, 2700, 3400];          // rings of places to look at, metres
const LOW = 130;                                                         // the last of a machine is gone this high above the roofs

export class Wrecks {
  constructor(g) { this.g = g; this.said = 0; }
  // Somewhere people live? Then it has to be water or nothing.
  town(u) { return this.g.near !== 'spine' && u.pos.y < 6000; }
  wet(x, z, m) { const w = this.g.world; return w.roof(x, z) <= .2 && w.roof(x + m, z) <= .2 && w.roof(x - m, z) <= .2 && w.roof(x, z + m) <= .2 && w.roof(x, z - m) <= .2; }

  // The curve from here to there: the way it flies now at the start, steep at the end, so that it goes over the houses and not through them.
  curve(q, t, out) { const a = t * t, b = a * t, h0 = 2 * b - 3 * a + 1, h1 = b - 2 * a + t, h2 = 3 * a - 2 * b, h3 = b - a, T = q.T; return out.set(h0 * q.x + h1 * q.vx * T + h2 * q.X + h3 * q.VX * T, h0 * q.y + h1 * q.vy * T + h2 * q.Y + h3 * q.VY * T, h0 * q.z + h1 * q.vz * T + h2 * q.Z + h3 * q.VZ * T); }
  route(u, X, Y, Z, q) {
    const p = u.pos, v = u.vel, V = Math.max(70, v.length()), dx = X - p.x, dz = Z - p.z, h = Math.hypot(dx, dz) || 1, l = Math.hypot(h, p.y - Y), huge = u.radius > 60, e = huge ? 150 : Math.max(90, V * .8), T = Math.max(2.2, l * 1.12 / ((V + e) / 2)); q.far = T > (huge ? 12 : u.radius > 20 ? 11 : 6.5);
    q.T = T; q.x = p.x; q.y = p.y; q.z = p.z; q.vx = v.x; q.vy = clamp(v.y, -40, 30); q.vz = v.z; q.X = X; q.Y = Y; q.Z = Z; q.VX = dx / h * e; q.VZ = dz / h * e; q.VY = -Math.max(35, 1.7 * (p.y - Y) / T); return q;
  }
  clear(u, q) { if (q.far) return false; const w = this.g.world, m = Math.min(26, u.radius * .5) + 14; v3.copy(u.pos); for (let i = 1; i < 10; i++) { this.curve(q, i / 10, v1); if (v1.y < w.roof(v1.x, v1.z) + (i > 7 ? 5 : m)) return false; const h = w.hit(v3, v1, null); if (h && h !== 'water') return false; v3.copy(v1); } return true; }          // roofs, and what stands out over them: bridges, towers
  // The best open water: about as far as it would come by itself, and without a sharp turn.
  water(u) {
    const p = u.pos, v = u.vel, V = Math.max(70, Math.hypot(v.x, v.z)), h = Math.atan2(v.x, -v.z), big = u.radius > 60, m = big ? 95 : u.radius > 20 ? 45 : 22, like = clamp(V * clamp(p.y / 90, 3, 7), 300, 1700), L = []; const q = {};
    for (const r of FAR) for (let i = 0; i < 20; i++) { const a = h + i * 18 * D, x = p.x + Math.sin(a) * r, z = p.z - Math.cos(a) * r; if (!this.wet(x, z, m)) continue; L.push([Math.abs(r - like) + Math.abs(wrap(a - h)) * (big ? 160 : 520), x, z]); }
    L.sort((a, b) => a[0] - b[0]); for (let i = 0; i < L.length && i < 14; i++) if (this.clear(u, this.route(u, L[i][1], -2, L[i][2], q))) return q; return null;
  }

  // A machine has just been beaten. Returns how long its end will take; 0: it is gone at once.
  begin(u) {
    const g = this.g, big = u.radius > 20, huge = u.radius > 60, w = g.world, roof = w.roof(u.pos.x, u.pos.z); u.end = null; if (!this.town(u)) return u.falling = huge ? 9 : big ? 14 : 7;
    const q = this.water(u); if (q) { q.t = 0; q.how = 'water'; u.end = q; return u.falling = q.T + .5; }
    if (u.pos.y < roof + LOW + 30 && !huge) return u.falling = 0;                                                    // too low to fall anywhere: gone in one flash
    const T = huge ? 3.6 : big ? 2.6 : 1.5, a = this.route(u, u.pos.x + u.vel.x * T, Math.max(roof + LOW, u.pos.y - (huge ? 160 : 120)), u.pos.z + u.vel.z * T, {}); a.T = T; a.VX = u.vel.x; a.VZ = u.vel.z; a.VY = -60; a.t = 0; a.how = 'air'; u.end = a; return u.falling = T + .5;
  }
  // One step on its way down. Returns true once it is over.
  step(u, dt) {
    const g = this.g, q = u.end, fx = g.fx, big = u.radius > 20, huge = u.radius > 60; q.t += dt; const k = Math.min(1, q.t / q.T); this.curve(q, k, v1); v2.copy(v1).sub(u.pos).multiplyScalar(1 / dt); u.vel.copy(v2); u.pos.copy(v1);
    if (u.f) { const f = u.f, V = v2.length() || 1; f.tas = V; f.power = 0; f.wetness = 0; f.pPos.copy(u.prev); f.pQuat.copy(f.quat); v3.copy(v2).multiplyScalar(1 / V); const h = Math.atan2(v3.x, -v3.z), e = Math.asin(clamp(v3.y, -1, 1)); u.roll = (u.roll ?? Math.atan2(-f.right.y, f.up.y)) + dt * (u.spinTo || 1) * (big ? .5 : 3.2) * Math.min(1, q.t); f.pose(h, e, u.roll); }
    else { u.tilt ||= { x: 0, z: 0, s: g.rnd() < .5 ? 1 : -1 }; u.tilt.x = Math.max(-.5, u.tilt.x - dt * .05); u.tilt.z = clamp(u.tilt.z + dt * .06 * u.tilt.s, -.6, .6); }
    // pieces keep going up along the way: the bigger, the more
    if ((u.crack = (u.crack ?? .1) - dt) < 0 && k < .96) { u.crack = huge ? .2 : big ? .34 : .5; const p = u.parts[Math.floor(g.rnd() * u.parts.length)]; u.point(p.x, p.y, p.z, v3); fx.explosion(v3, huge ? 1.4 + g.rnd() : big ? .7 + g.rnd() * .5 : .32, u.vel); if (big) g.sfx('boom', v3, huge ? .8 : .5); }
    if (k < 1) return false; if (q.how === 'water') this.sink(u, big, huge); else this.burn(u, big, huge); return true;
  }
  sink(u, big, huge) {
    const g = this.g, fx = g.fx, s = huge ? 24 : big ? 12 : 5, near = u.pos.distanceTo(g.player.pos), h = Math.hypot(u.vel.x, u.vel.z) || 1, X = u.vel.x / h, Z = u.vel.z / h; v1.set(u.pos.x, .3, u.pos.z); fx.splash(v1, s);
    const n = huge ? 7 : big ? 4 : 2; for (let i = 0; i < n; i++) { const r = u.radius * (.6 + g.rnd() * 1.2), a = (i - (n - 1) / 2) * .5; v2.set(u.pos.x + (X * Math.cos(a) - Z * Math.sin(a)) * r, .3, u.pos.z + (Z * Math.cos(a) + X * Math.sin(a)) * r); fx.splash(v2, s * (.35 + g.rnd() * .35)); }
    g.sfx('splash', v1, huge ? 2.2 : big ? 1.6 : 1.1); if (big) g.sfx('bigboom', v1, .5); g.impact(huge ? 'large' : big ? 'medium' : 'small', v1);
    if (near < 5000) { this.wetN = (this.wetN || 0) + 1; if (g.campaign.city || g.campaign.free) g.chat('sea', 'HALE', big ? ['Straight into the water. Nobody under it.', 'It is in the water. The city never felt a thing.'] : ['Down in the water. Nobody hurt.', 'Splash, and I mean a real one.', 'Into the water with it. Good.'], big ? 12 : 40); }
  }
  burn(u, big, huge) { const g = this.g, fx = g.fx; fx.explosion(u.pos, huge ? 6 : big ? 2.6 : 1.2, v1.copy(u.vel).multiplyScalar(.35)); fx.flash?.(u.pos, huge ? 160 : big ? 60 : 24); fx.sparks(u.pos, v2.set(0, -1, 0), huge ? 40 : big ? 26 : 14); g.sfx(big ? 'bigboom' : 'boom', u.pos, big ? 1.1 : .7); g.impact(huge ? 'large' : big ? 'medium' : 'small', u.pos); }
}
