// The co-pilot, for everyone who flies without a mouse. A push towards an enemy, by the horizon or as it stands on a tilted screen, becomes
// the best turn onto it. Once it is ahead the jet stays with it, hands off, and otherwise comes back to level flight. A push elsewhere always wins, at once.
// It also looks after the speed, and on a phone fires the gun when that would hit and drops flares in time: two thumbs cannot do it all.
// Setting "Flying help". test/game/thumbs.mjs measures what it is worth.
import { Vector3, Quaternion } from 'three';
import { store } from '../ui/store.js';

const v1 = new Vector3(), v2 = new Vector3(), q1 = new Quaternion(), clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const ray = (h, e, out) => out.set(Math.sin(h) * Math.cos(e), Math.sin(e), -Math.cos(h) * Math.cos(e));

export class Help {
  constructor(g) { this.g = g; this.dir = new Vector3(); this.was = new Vector3(); this.reset(); }
  reset() { this.w = this.hold = this.out = this.side = this.hand = this.wary = this.look = this.chase = this.no = 0; this.mine = null; this.key = this.T = null; this.d = 1e9; this.hot = false; }
  get on() { const s = this.g.input.s; return store.settings.help !== false && !s.direct && s.device !== 'mouse'; }
  get thumbs() { return this.on && this.g.input.s.device === 'touch'; }

  // Which enemy. What the mission is about comes first, then what is near and ahead; it does not jump about. The one picked by hand stays until it is gone.
  pick(dt) {
    const g = this.g, p = g.player; if (this.mine && !g.valid(this.mine)) this.mine = null; if (this.mine) { if (g.selected !== this.mine) { g.selected = this.mine; g.lock = 0; } return; } if ((this.look -= dt) > 0 && g.selected) return; this.look = .5; let best = 1e18, T = null;
    for (const u of g.units) {
      if (!g.valid(u)) continue; const w = g.weakOf(u, v1), d = w.distanceTo(p.pos); let k = 1 + v1.sub(p.pos).angleTo(p.fwd) * 2.6 + Math.abs(d - 450) / 130 + (d < 160 ? 2 : 0); if (u.kind === 'hive') k *= u.brain.open < 0 ? 3 : .3; else if (u.brain?.dive && d < 2500) k *= .5; if (u.bonus) k *= 5; if (u.kind === 'siphon' && u.part('heart').immune) k *= 30; if (u.boss) k *= u.parts.some(q => !q.immune && !q.dead) ? .22 : 2;
      if (g.wp.on && !u.k.small && u.pos.distanceTo(g.wp.pos) < 80) k = Math.min(k, 2 + Math.min(d, 4000) / 1300); else if (u.f && g.wp.on && d > 1800) k *= 1.6; if (u === g.selected) k *= .6; if (k < best) { best = k; T = u; }
    }
    if (T !== g.selected) { g.selected = T; g.lock = 0; }
  }
  // The target button: first "turn me onto it", and when it is ahead already, the next one.
  next() { const g = this.g, T = g.selected; if (!T || T.pos.clone().sub(g.player.pos).angleTo(g.player.fwd) < .8) { g.nextTarget(); this.mine = g.selected; } else { this.mine = T; g.sound.play('ui', { gain: .4 }); } this.chase = 9; this.hold = 0; }

  // Where it would like to go. Fills `dir` and returns how much it wants to, 0..1.
  goal(dt) {
    const g = this.g, p = g.player, o = this.dir, G = g.campaign.gates?.[g.campaign.gate], big = q => !q.k.small && !q.f; this.T = null; this.d = 1e9; this.out -= dt;
    if (G) { o.set(G.x, G.y, G.z).sub(p.pos); const d = this.d = o.length(), h = Math.max(0, 1 - Math.abs(o.dot(p.fwd)) / 900) * .5; o.normalize(); o.x += Math.sin(G.a) * h; o.z -= Math.cos(G.a) * h; o.normalize(); return d > 60 && o.angleTo(p.fwd) < 1.2 ? .9 : 0; }
    this.pick(dt); const T = g.selected;
    if (T && !(g.wp.on && g.dash)) {
      this.T = T; g.weakOf(T, v1); const d = this.d = v1.distanceTo(p.pos); if (g.leadOn && T === g.leadOf) o.copy(g.leadDir); else o.copy(v1).addScaledVector(T.vel, Math.min(d / 1500, 1.4)).sub(p.pos).normalize(); g.leadOf = T; const off = v1.sub(p.pos).angleTo(p.fwd), large = big(T);
      // Too close to turn onto it, or about to fly into it: out, and round for another pass.
      if (this.out <= 0) { if (off < 1 && d < (large ? 330 + T.radius : T.k.small ? 90 : 170)) this.out = large ? 4 : T.k.small ? .5 : 1.2; else if (large && off > 1.05 && d < 1500) this.out = .4; }
      if (this.out > 0) { const h = Math.hypot(p.fwd.x, p.fwd.z) || 1; o.set(p.fwd.x / h, large ? .16 : .22, p.fwd.z / h).normalize(); } return 1;
    }
    if (g.wp.on) { o.copy(g.wp.pos).sub(p.pos); this.d = o.length(); o.normalize(); return this.d > 300 ? .8 : 0; }
    return 0;
  }

  // ax, ay: the stick. Writes where the jet is to fly into g.aim, and how fast that place moves into g.lean.
  steer(dt, ax, ay) {
    const g = this.g, p = g.player, f = p.f, F = f.fwd, m = Math.hypot(ax, ay), h = Math.atan2(F.x, -F.z), el = Math.asin(clamp(F.y, -1, 1)), climb = !!g.campaign.leg?.climb || f.thin > .4, lean = g.lean ||= new Vector3();
    // the stick alone: it says how hard to turn, and without a push up or down the path comes back to the horizon
    const level = climb ? 0 : 1 - smooth(.12, .45, Math.abs(ay)), path = Math.asin(clamp(p.vel.y / Math.max(60, f.tas), -1, 1)); ray(h + ax * .62 / Math.max(.45, Math.cos(el)), clamp(el - path * .8 * level + ay * .5, climb ? -1.4 : -.7, climb ? 1.5 : .8), g.aim);
    // the goal, and whether the thumb agrees with it
    const k = this.goal(dt), o = this.dir; this.chase -= dt; if (!k) { this.w *= Math.exp(-dt * 8); lean.set(0, 0, 0); this.key = null; return; }
    const off = o.angleTo(F), eye = v2.copy(o).applyQuaternion(q1.copy(g.engine.camera.quaternion).invert()), nose = v1.copy(F).applyQuaternion(q1), sx = eye.x, sy = eye.y, s1 = Math.hypot(sx, sy) || 1, tx = sx - nose.x, ty = sy - nose.y, s2 = Math.hypot(tx, ty) || 1; if (off < .2) this.chase = 0; let dh = wrap(Math.atan2(o.x, -o.z) - h), de = Math.asin(clamp(o.y, -1, 1)) - el; if (off > 1) { if (!this.side) this.side = dh < 0 ? -1 : 1; if (Math.abs(dh) > 1) { dh = Math.max(1.1, Math.abs(dh)) * this.side; ray(h + this.side * 1.1, clamp(el + de, -.18, .3), o); } } else this.side = 0;   // far round to the side it turns along the horizon, never over the top
    let x = dh * Math.cos(el) / .62, y = de / .5; const l = Math.hypot(x, y) || 1, agree = m > .02 ? Math.max((ax * x + ay * y) / l, (ax * sx + ay * sy) / s1, (ax * tx + ay * ty) / s2) / m : 1, against = m * (off < .06 ? .5 : 1 - smooth(.15, .7, agree)); 
    // a thumb is always a moment late: what it still pushes just after the jet has arrived is no order to leave
    this.no = against > .3 ? this.no + dt * (off < .35 ? 1 : 2) : Math.max(0, this.no - dt * 3); if (this.no > .3) { this.no = .3; this.hold = .35; if (against > .6) this.chase = 0; } else this.hold -= dt;
    // hands off it only stays with what is roughly ahead: where to go next is the pilot's choice
    const want = this.hold > 0 ? 0 : k * (1 - smooth(.12, .32, against) * smooth(.1, .3, this.no)) * Math.max(this.chase > 0 || this.out > 0 || this.w > .5 ? 1 : 1 - smooth(.8, 1, off), smooth(.12, .3, m)); this.w += (want - this.w) * (1 - Math.exp(-dt * (want > this.w ? 4 : 14))); if (this.w > .01) g.aim.lerp(o, this.w).normalize();
    // how fast the goal slides over the sky: the flight computer turns along with it instead of trailing behind
    const key = this.out > 0 || off > 1 ? 'turn' : this.T || 'way'; if (key === this.key && key !== 'turn' && this.was.dot(o) > .99) { v2.copy(o).sub(this.was).multiplyScalar(1 / dt); if (v2.length() > .6) v2.setLength(.6); lean.lerp(v2.multiplyScalar(this.w), 1 - Math.exp(-dt / .12)); } else lean.set(0, 0, 0); this.key = key; this.was.copy(o);
  }

  // Speed: fast to get there, matched once behind something, and in a turn the speed at which the jet turns best. Whoever touches the throttle has it for a while.
  engine(dt) {
    const g = this.g, S = g.input.s, p = g.player, f = p.f, c = f.ctl, T = this.T; if (!this.thumbs && (S.throttle || S.boost || S.brake)) this.hand = 6; if ((this.hand -= dt) > 0) return;
    let v = 265; if (T) { const t = T.vel.length(), d = this.d, off = this.dir.angleTo(f.fwd); v = this.out > 0 ? 300 : T.f || T.k.small ? clamp(t + clamp((d - 420) * .11, -45, 130), 195, 370) : clamp(220 + (d - 900) * .05, 215, 330); if (off > .6 && d < 5000) v = Math.min(v, 250); } else if (g.wp.on && this.d > 5000) v = g.dash ? 420 : 340; if (g.campaign.leg?.climb) v = 600; if (S.boost) v = 480;
    const e = v - f.tas; c.throttle = clamp(.62 + e * .02, 0, 1); c.burner = S.boost || e > (Math.abs(f.nz) > 3 ? 5 : 45); if (!S.brake) c.brake = e < -50 ? 1 : 0;
  }

  // Would a burst fired now hit? In short bursts, so that the gun never gets too hot.
  shoot() {
    const g = this.g, p = g.player, T = g.selected, G = p.gun; if (G.heat > .8) this.hot = true; else if (G.heat < .35) this.hot = false; if (this.hot || !T || !g.leadOn || g.wall || g.over || G.ammo === 0) return false;
    const d = T.pos.distanceTo(p.pos); return d < 1250 && g.barrel && g.barrel.angleTo(g.leadDir) < .008 + .7 * T.radius / d;
  }
  // Flares when a missile is close, with a moment to see it first.
  flares(dt) { const g = this.g, p = g.player; let near = 1e9; for (const m of g.weapons.missiles) if (m.on && m.target === p) near = Math.min(near, m.dist); this.wary = near < 1500 ? this.wary + dt : 0; return this.wary > .35; }
}
