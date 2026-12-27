// The co-pilot, for everyone who flies without a mouse. The stick says how fast to turn and how steep to climb, and letting go is level flight.
// A push towards an enemy becomes the best turn onto it. Once it is ahead the jet stays with it, hands off. A push elsewhere always wins.
// It also looks after the speed, and on a phone fires the gun when that would hit and drops flares in time: two thumbs cannot do it all.
// Setting "Flying help". test/game/thumbs.mjs measures what it is worth.
import { Vector3, Quaternion } from 'three';
import { store } from '../ui/store.js';

const v1 = new Vector3(), v2 = new Vector3(), q1 = new Quaternion(), clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const TURN = .52, BANK = 1.12;            // rad/s with the stick right over, and how far it banks for that
const ray = (h, e, out) => out.set(Math.sin(h) * Math.cos(e), Math.sin(e), -Math.cos(h) * Math.cos(e));

export class Help {
  constructor(g) { this.g = g; this.dir = new Vector3(); this.reset(); }
  reset() { this.w = this.hold = this.out = this.side = this.hand = this.wary = this.trim = this.look = this.chase = this.no = this.turn = this.climb = this.bank = this.lh = this.lv = this.H = this.E = 0; this.stay = 1.2; this.away = 0; this.mine = null; this.key = this.T = null; this.d = 1e9; }
  get on() { const s = this.g.input.s; return store.settings.help !== false && !s.direct && s.device !== 'mouse'; }
  get thumbs() { return this.on && this.g.input.s.device === 'touch'; }

  // Free roam with nothing to do: no attack, no course set, no race begun. Then nobody pulls at the stick, and low between the towers it goes slowly enough to look at them.
  get idle() { const C = this.g.campaign; return !!C.free && !C.race && !C.gateway && !C.fight; }

  // Which enemy. What the mission is about comes first, then what is near and ahead; it does not jump about. The one picked by hand stays, until it is gone or has left the picture while another one flies in front of the nose.
  pick(dt) {
    const g = this.g, p = g.player; if (this.mine && (!g.valid(this.mine) || this.lost(dt))) this.mine = null; if (this.mine) { if (g.selected !== this.mine) { g.selected = this.mine; g.lock = 0; } return; } if ((this.look -= dt) > 0 && g.selected) return; this.look = .5; let best = 1e18, T = null;
    for (const u of g.units) {
      if (!g.valid(u)) continue; const w = g.weakOf(u, v1), d = w.distanceTo(p.pos); let k = 1 + v1.sub(p.pos).angleTo(p.fwd) * 2.6 + Math.abs(d - 450) / 130 + (d < 160 ? 2 : 0); if (u.kind === 'hive') k *= u.brain.open < 0 ? 3 : .3; else if (u.brain?.dive && d < 3800) k *= .28; if (u.bonus) k *= 5; if (u.kind === 'siphon' && u.part('heart').immune) k *= 30; if (u.boss) k *= u.parts.some(q => !q.immune && !q.dead) ? .22 : 2;
      if (g.wp.on && !u.k.small && u.pos.distanceTo(g.wp.pos) < 80) k = Math.min(k, 2 + Math.min(d, 4000) / 1300); else if (u.f && g.wp.on && d > 1800) k *= 1.6; if (u === g.selected) k *= .6; if (k < best) { best = k; T = u; }
    }
    if (T !== g.selected) { g.selected = T; g.lock = 0; }
  }
  lost(dt) {
    const g = this.g, p = g.player, T = this.mine, d = v1.copy(T.pos).sub(p.pos).length(), off = v1.angleTo(p.fwd); if (this.chase > 0 || off < .8 && d < 2600) { this.away = 0; return false; } if ((this.away = (this.away || 0) + dt) < this.stay) return false;
    for (const u of g.units) { if (u === T || !g.valid(u)) continue; const e = v1.copy(u.pos).sub(p.pos).length(); if (e < 1600 && e < d && v1.angleTo(p.fwd) < .5) { this.away = 0; return true; } } return false;
  }
  // The target button: first "turn me onto it", and when it is ahead already or the jet is on its way round to it, the next one. One picked like this is not let go of lightly.
  next() { const g = this.g, T = g.selected; if (!T || !g.valid(T) || this.mine === T && this.chase > 0 || !(T.k.small && T.brain?.dive) && g.raider() || v1.copy(T.pos).sub(g.player.pos).angleTo(g.player.fwd) < .8) g.nextTarget(); else g.choose(T); this.mine = g.selected; this.chase = this.mine ? 9 : 0; this.stay = 3; this.away = this.hold = 0; }

  // Round onto this one now, without being asked: after a dodge, at the one who fired.
  face(T) { this.mine = T; this.chase = 5; this.stay = 1.2; this.away = this.hold = 0; }

  // Where it would like to go. Fills `dir` and returns how much it wants to, 0..1.
  goal(dt) {
    const g = this.g, p = g.player, o = this.dir, free = this.idle, G = !free && g.campaign.gates?.[g.campaign.gate], big = q => !q.k.small && !q.f && !q.k.coil; this.T = null; this.d = 1e9; this.out -= dt;
    if (G) { o.set(G.x, G.y, G.z).sub(p.pos); const d = this.d = o.length(), h = Math.max(0, 1 - Math.abs(o.dot(p.fwd)) / 900) * .5; o.normalize(); o.x += Math.sin(G.a) * h; o.z -= Math.cos(G.a) * h; o.normalize(); return d > 60 && o.angleTo(p.fwd) < 1.2 ? .9 : 0; }
    this.pick(dt); const T = g.selected;
    if (T && !(g.wp.on && g.dash)) {
      this.T = T; g.weakOf(T, v1); const d = this.d = v1.distanceTo(p.pos); if (g.leadOn && T === g.leadOf) o.copy(g.leadDir); else o.copy(v1).addScaledVector(T.vel, Math.min(d / 1500, 1.4)).sub(p.pos).normalize(); g.leadOf = T; const off = v1.sub(p.pos).angleTo(p.fwd), large = big(T);
      // Too close to turn onto it, or about to fly into it: out, and round for another pass.
      if (this.out <= 0) { if (off < 1 && d < (large ? 330 + T.radius : T.k.small ? 90 : 170)) this.out = large ? 4 : T.k.small ? .5 : 1.2; else if (large && off > 1.05 && d < 1500) this.out = .4; }
      if (this.out > 0) { const h = Math.hypot(p.fwd.x, p.fwd.z) || 1; o.set(p.fwd.x / h, large ? .16 : .22, p.fwd.z / h).normalize(); } return 1;
    }
    if (g.wp.on && !free) { o.copy(g.wp.pos).sub(p.pos); this.d = o.length(); o.normalize(); return this.d > 300 ? .8 : 0; }
    return 0;
  }

  // ax, ay: the stick. Sideways is how fast it turns, up and down how steep it climbs or dives: half a stick is half of it, and letting go is straight and level.
  // The setting "sensitivity" makes every push faster or slower, also at full stick. The help itself never turns slower than normal.
  // Writes turn, climb and bank for the flight computer, and into g.aim where the jet will point in a moment: the pilot's head and the ring go there.
  steer(dt, ax, ay) {
    const g = this.g, p = g.player, f = p.f, c = f.ctl, F = f.fwd, V = Math.max(80, f.tas), m = Math.hypot(ax, ay), h = Math.atan2(F.x, -F.z), el = Math.asin(clamp(F.y, -1, 1)), path = Math.asin(clamp(p.vel.y / V, -1, 1)), space = !!g.campaign.leg?.climb || f.thin > .4, low = el - (this.trim += (clamp(el - path, -.1, .25) - this.trim) * (1 - Math.exp(-dt / .7))), agile = clamp(.55 * f.spec.gMax / 9 + .45 * f.spec.roll / 235, .72, 1.25), quick = g.input.s.quick || 1, most = TURN * agile * clamp(310 / V, .55, 1), top = most * Math.max(1, 1 + (quick - 1) * smooth(.05, .3, m)), rate = 1 + (quick - 1) * smooth(.05, .3, m);
    let turn = ax * most * quick, climb = space ? ay * .34 * quick : clamp((ay * (ay > 0 ? .85 : .7) - low) * 2.2 * rate, -.36 * rate, .4 * rate);
    const k = this.goal(dt), o = this.dir; this.chase -= dt;
    if (!k) { this.w *= Math.exp(-dt * 8); this.key = null; this.lh = this.lv = 0; }
    else {
      const off = o.angleTo(F), eye = v2.copy(o).applyQuaternion(q1.copy(g.engine.camera.quaternion).invert()), nose = v1.copy(F).applyQuaternion(q1), s1 = Math.hypot(eye.x, eye.y) || 1, tx = eye.x - nose.x, ty = eye.y - nose.y, s2 = Math.hypot(tx, ty) || 1, H = Math.atan2(o.x, -o.z), E = Math.asin(clamp(o.y, -1, 1)); let dh = wrap(H - h), de = E - el; if (off < .2) this.chase = 0;
      // how fast the goal slides over the sky: the jet turns along with it instead of trailing behind
      const key = this.out > 0 || off > 1 ? 'turn' : this.T || 'way'; if (key === this.key && key !== 'turn') { const q = 1 - Math.exp(-dt / .12); this.lh += (clamp(wrap(H - this.H) / dt, -.4, .4) - this.lh) * q; this.lv += (clamp((E - this.E) / dt, -.4, .4) - this.lv) * q; } else this.lh = this.lv = 0; this.key = key; this.H = H; this.E = E;
      // Far round to the side it turns along the horizon, always the same way, never over the top. With the goal behind, the pilot's push says which way round:
      // to insist on the other one would cancel it out, and the jet would fly straight on with the stick hard over.
      if (off > 1) { if (Math.abs(dh) > 2.3 && Math.abs(ax) > .2) this.side = ax < 0 ? -1 : 1; else if (!this.side || dh * this.side < 0 && Math.abs(dh) < 2.3) this.side = dh < 0 ? -1 : 1; if (Math.abs(dh) > 1) { dh = 2 * this.side; de = clamp(E, -.15, .25) - el; } } else this.side = 0;
      // Does the thumb agree? A push towards it counts by the horizon and as it stands on a tilted screen.
      const x = dh * Math.cos(el) / .6, y = de / .5, l = Math.hypot(x, y) || 1, agree = m > .02 ? Math.max((ax * x + ay * y) / l, (ax * eye.x + ay * eye.y) / s1, (ax * tx + ay * ty) / s2) / m : 1, against = m * (off < .06 ? .5 : 1 - smooth(.15, .7, agree));
      // a thumb is always a moment late: what it still pushes just after the jet has arrived is no order to leave
      this.no = against > .3 ? this.no + dt * (off < .35 ? 1 : 2) : Math.max(0, this.no - dt * 3); if (this.no > .3) { this.no = .3; this.hold = .35; if (against > .6) this.chase = 0; } else this.hold -= dt;
      // hands off it only stays with what is roughly ahead: where to go next is the pilot's choice
      const want = this.hold > 0 ? 0 : k * (1 - smooth(.12, .32, against) * smooth(.1, .3, this.no)) * Math.max(this.chase > 0 || this.out > 0 || this.w > .5 ? 1 : 1 - smooth(.8, 1, off), smooth(.12, .3, m)); this.w += (want - this.w) * (1 - Math.exp(-dt * (want > this.w ? 4 : 14)));
      turn += (clamp(dh * 3 + this.lh, -top, top) - turn) * this.w; climb += (clamp(de * 3 + this.lv, -.36, .4) - climb) * this.w;
    }
    const q = 1 - Math.exp(-dt * clamp(quick, .7, 1.6) / .11); this.turn += (turn - this.turn) * q; this.climb += (climb - this.climb) * q; const r = this.turn / top, bank = Math.sign(r) * Math.pow(Math.min(1, Math.abs(r)), .8) * BANK; this.bank += (bank - this.bank) * (1 - Math.exp(-dt * agile / .16));
    c.mode = 'hand'; c.turn = this.turn; c.climb = this.climb; c.bank = this.bank; ray(h + this.turn * .5, clamp(el + this.climb * .5, -1.5, 1.5), g.aim);
  }
  // The ground and large ships in the way have the last word: whatever skim() did to the direction, done to the climb.
  heed(y) { const c = this.g.player.f.ctl; if (c.mode === 'hand' && Math.abs(c.aim.y - y) > 1e-4) c.climb = clamp((Math.asin(clamp(c.aim.y, -1, 1)) - this.g.player.f.pitchAngle) * 3, -.5, .6); }

  // The first flight with thumbs: two lines, one after the other, and never again. The rest is said by the buttons, which light up.
  coach(dt) {
    const P = store.progress; if (P.taught || !this.thumbs) return; const n = this.lesson | 0; if (this.g.busy || this.g.radio || this.g.dodge.soon < 4) return; if ((this.lt = (this.lt || 0) + dt) < (n ? 5 : 1)) return; this.lt = 0;
    if (n > 1) { P.taught = true; store.save(); return; } this.lesson = n + 1; this.g.note([`${store.settings.left ? 'Right' : 'Left'} thumb steers. Push towards an enemy and the jet follows it.`, 'Hold Gun when an enemy is in your sights. Press any button that glows.'][n], 5, true);
  }

  // Speed: fast to get there, matched once behind something, and in a turn the speed at which the jet turns best. Whoever touches the throttle has it for a while.
  engine(dt) {
    const g = this.g, S = g.input.s, p = g.player, f = p.f, c = f.ctl, T = this.T; if (!this.thumbs && (S.throttle || S.boost || S.brake)) this.hand = 6; if ((this.hand -= dt) > 0) return;
    let v = 265; if (T) { const t = T.vel.length(), d = this.d, off = this.dir.angleTo(f.fwd); v = this.out > 0 ? 300 : T.f || T.k.small ? clamp(t + clamp((d - 420) * .11, -45, 130), 195, 370) : clamp(220 + (d - 900) * .05, 215, 330); if (off > .6 && d < 5000) v = Math.min(v, 250); } else if (this.idle) v = clamp(150 + (p.pos.y - g.floor) * .15, 180, 265); else if (g.wp.on && this.d > 5000) v = g.dash ? 420 : 340; if (g.campaign.leg?.climb) v = 600; if (S.boost) v = 480;
    const e = v - f.tas; c.throttle = clamp(.62 + e * .02, 0, 1); c.burner = S.boost || e > (Math.abs(f.nz) > 3 ? 5 : 45); if (!S.brake) c.brake = e < -50 ? 1 : 0;
  }

  // Would a burst fired now hit?
  shoot() {
    const g = this.g, p = g.player, T = g.selected; if (!T || !g.leadOn || g.wall || g.over) return false;
    const d = T.pos.distanceTo(p.pos); return d < 1250 && g.barrel && g.barrel.angleTo(g.leadDir) < .008 + .7 * T.radius / d;
  }
  // The safety net: flares when a missile is almost there and nobody has dodged. They fool it more often than not, the dodge always does.
  flares(dt) { const g = this.g, D = g.dodge; this.wary = D.soon < .62 && !D.on && g.weapons.missiles.some(m => m.on && m.target === g.player) ? this.wary + dt : 0; return this.wary > .06; }
}
