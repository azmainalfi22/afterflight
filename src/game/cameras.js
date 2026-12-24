// Where the player looks from: the pilot's head, a camera on a spring behind the jet, and the film cameras.
import { Vector3, Quaternion, Matrix4, Euler } from 'three';

const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), q1 = new Quaternion(), m1 = new Matrix4(), e1 = new Euler(0, 0, 0, 'YXZ'), UP = new Vector3(0, 1, 0), ZERO = new Vector3(), clamp = (v, a, b) => v < a ? a : v > b ? b : v, D = Math.PI / 180;
const ease = (v, to, k, dt) => v + (to - v) * (1 - Math.exp(-k * dt));
export const VIEWS = ['cockpit', 'chase', 'target'];

export class Rig {
  constructor(g) { this.g = g; this.view = 'cockpit'; this.cine = null; this.q = new Quaternion(); this.head = new Vector3(); this.hv = new Vector3(); this.yaw = this.pitch = this.lean = 0; this.fov = 64; this.arm = 20; this.eye = new Vector3(0, 1.1, -4.6); this.snap = true; this.kick = 0; this.calm = false; this.rush = this.surge = 0; }
  // Recoil: a push against the seat that the neck gives way to.
  punch(k) { if (this.calm) k *= .3; const r = this.g.rnd; this.hv.z += .3 * k; this.hv.x += (r() - .5) * .16 * k; this.hv.y += (r() - .45) * .2 * k; }
  get inside() { return this.view === 'cockpit' && !this.cine; }
  get mode() { return this.cine ? 'cine' : this.view === 'cockpit' ? 'cockpit' : 'chase'; }
  next() { this.cut(); this.view = VIEWS[(VIEWS.indexOf(this.view) + 1) % VIEWS.length]; if (this.view === 'target' && !this.g.selected) this.view = 'cockpit'; this.snap = true; }
  cut() { if (this.cine && !this.cine.hold) this.cine = null; this.snap = true; }
  // Film cameras. They end by themselves, and any key ends them early.
  film(type, secs, unit = null, o = {}) {
    const g = this.g, p = g.player; if (this.cine?.hold) return; const c = this.cine = { type, t: 0, secs, unit, hold: !!o.hold, pos: new Vector3(), a: g.rnd() * 6.28, side: g.rnd() < .5 ? 1 : -1, at: new Vector3() };
    if (type === 'flyby') { v1.copy(p.vel).setY(p.vel.y * .4).normalize(); v2.crossVectors(v1, UP).normalize(); c.pos.copy(p.pos).addScaledVector(p.vel, secs * .52).addScaledVector(v2, 17 * c.side); c.pos.y += 5; c.pos.y = Math.max(c.pos.y, g.world.roof(c.pos.x, c.pos.z) + 5); }
    // a big one on its way into the water: from low over the place where it will go in, a little to the side
    if (type === 'kill' && unit?.end) { const q = unit.end, h = Math.hypot(q.X - q.x, q.Z - q.z) || 1, X = (q.X - q.x) / h, Z = (q.Z - q.z) / h, d = unit.radius * 2.1 + 40; c.pos.set(q.X + X * d - Z * c.side * d * .75, 0, q.Z + Z * d + X * c.side * d * .75); c.pos.y = Math.max(q.Y + unit.radius * .35 + 12, g.world.roof(c.pos.x, c.pos.z) + 8); c.at.copy(unit.pos); }
    else if (type === 'kill' && unit) { v1.copy(unit.pos).sub(p.pos).normalize(); v2.crossVectors(v1, UP).normalize(); c.pos.copy(unit.pos).addScaledVector(unit.vel, .9).addScaledVector(v2, (unit.radius + 34) * c.side).addScaledVector(v1, -unit.radius * 1.2); c.pos.y += unit.radius * .5 + 9; c.pos.y = Math.max(c.pos.y, g.world.roof(c.pos.x, c.pos.z) + 6); c.at.copy(unit.pos); }
    if (type === 'death') { c.pos.copy(p.pos).addScaledVector(p.vel, -.12).add(v1.set(26 * c.side, 16, 20)); c.pos.y = Math.max(c.pos.y, g.world.roof(c.pos.x, c.pos.z) + 9); c.at.copy(p.pos); }
  }
  look(from, at, roll = 0) { const c = this.g.engine.camera; c.position.copy(from); m1.lookAt(from, at, UP); c.quaternion.setFromRotationMatrix(m1); if (roll) c.quaternion.multiply(q1.setFromAxisAngle(v3.set(0, 0, 1), roll)); }

  update(dt, sdt) {
    const g = this.g, c = g.engine.camera, p = g.player, f = p.f, P = f.rPos, Q = f.rQuat, s = g.input.s; let fov = 64;
    // Boost: the jet leaps away from the camera, the view opens, and it catches up again while the lines of air stay.
    const go = p.alive && s.boost && f.wetness > .3 && !this.cine ? 1 : 0; if (go && this.rush < .1 && this.surge < .1) { this.surge = 1; g.play2('whoosh', 'exhale', .7); } this.rush += (go - this.rush) * (1 - Math.exp(-dt * (go ? 5 : 3))); this.surge *= Math.exp(-dt * 1.7); g.fx.rush?.(this.rush * clamp((f.tas - 150) / 150, 0, 1)); const leap = (this.calm ? .25 : 1) * this.surge;
    v1.set(0, 0, -1).applyQuaternion(Q); const fwd = this.fwd ||= new Vector3(); fwd.copy(v1); const up = this.up ||= new Vector3(); up.set(0, 1, 0).applyQuaternion(Q);
    const k = this.cine; if (k) {
      k.t += dt; if (k.t > k.secs && !k.hold) { this.cine = null; this.snap = true; } else {
        if (k.type === 'flyby') { this.look(k.pos, v2.copy(P).addScaledVector(f.vel, .02)); fov = clamp(1500 / Math.max(18, k.pos.distanceTo(P)), 14, 62); }
        else if (k.type === 'enemy' && k.unit) { const u = k.unit, r = u.radius * 1.5 + 10; k.a += dt * .22 * k.side; const X = u.f ? u.f.rPos : u.pos; v1.copy(u.fwd).multiplyScalar(Math.cos(k.a * .4 + .5) * r * 1.5).addScaledVector(u.right, k.side * r).addScaledVector(UP, r * .32).add(X); this.look(v1, X); fov = 46; }
        else if (k.type === 'kill') { if (k.unit && !k.unit.gone) k.at.lerp(k.unit.f ? k.unit.f.rPos : k.unit.pos, 1 - Math.exp(-dt * 9)); this.look(k.pos, k.at); fov = clamp(4200 / Math.max(30, k.pos.distanceTo(k.at)), 24, 60); }
        else if (k.type === 'death') { k.a += dt * .1; k.pos.y += dt * 2.4; this.look(k.pos, k.at); fov = 58; }
        else { k.a += dt * .16; const r = 27; v1.set(Math.cos(k.a) * r, 5 + 4 * Math.sin(k.a * .7), Math.sin(k.a) * r).add(P); v1.y = Math.max(v1.y, g.world.roof(v1.x, v1.z) + 4); this.look(v1, P); fov = 52; }
        c.fov = this.fov = fov; return;
      }
    }
    const hand = g.help.thumbs;
    if (this.view === 'cockpit') {
      // The head is a weight on a spring: g pushes it down, a hard roll leaves it behind, and the eyes lead into the turn.
      const nz = clamp(f.nz - 1, -4, 9), hx = clamp(-f.ny * .012 + f.p * .006, -.05, .05), hy = clamp(-nz * .0085, -.075, .035), hz = clamp(f.nx * -.012 + (f.wetness - .3) * .012, -.05, .06); this.hv.x += ((hx - this.head.x) * 90 - this.hv.x * 13) * sdt; this.hv.y += ((hy - this.head.y) * 90 - this.hv.y * 13) * sdt; this.hv.z += ((hz - this.head.z) * 90 - this.hv.z * 13) * sdt; this.head.addScaledVector(this.hv, sdt);
      const a = v2.copy(g.aim).applyQuaternion(q1.copy(Q).invert()), ax = Math.atan2(a.x, -a.z), ay = Math.asin(clamp(a.y, -1, 1)), free = Math.abs(s.lookX) + Math.abs(s.lookY) > .01, wy = free ? -s.lookX * 2.6 : -clamp(ax * .42, -.42, .42), wp = free ? s.lookY * 1.15 : hand ? clamp(ay * .3, -.1, .16) : clamp(ay * .38 + Math.max(0, nz - 2) * .018, -.14, .42); this.yaw = ease(this.yaw, wy, free ? 9 : 3.4, dt); this.pitch = ease(this.pitch, wp, free ? 9 : 3.4, dt); // on a small screen the pilot holds their head level against the bank, as real ones do: half of the turning horizon stays away
      this.lean = ease(this.lean, hand ? clamp(f.rollAngle * .42, -.5, .5) : clamp(f.p * -.02 + f.rollAngle * -.035, -.09, .09), hand ? 7 : 4, dt);
      const b = f.buffet * (this.calm ? .3 : hand ? .4 : 1), t = g.time; c.position.copy(this.eye).addScaledVector(this.head, hand ? .4 : 1); if (hand) { c.position.y += .1; c.position.z -= .16; } c.position.x += Math.sin(t * 71) * .0022 * b; c.position.y += Math.sin(t * 83 + 1) * .0035 * b; c.position.applyQuaternion(Q).add(P); e1.set(this.pitch, this.yaw, this.lean * (this.calm && !hand ? .3 : 1) - g.dodge.lean * (this.calm ? .25 : .85)); c.quaternion.copy(Q).multiply(q1.setFromEuler(e1)); fov = (hand ? 59 : 66) + clamp((f.tas - 250) * .012, -2, 7) + f.wetness * 2.5 + leap * 6;
    } else {
      const T = this.view === 'target' ? g.selected : null; if (this.view === 'target' && !T) { this.view = 'chase'; }
      if (T) v1.copy(T.f ? T.f.rPos : T.pos).sub(P).normalize(); else { v1.copy(fwd).multiplyScalar(.62).addScaledVector(g.input.s.direct ? fwd : g.aim, .38).normalize(); }
      v2.copy(UP).lerp(up, T ? .1 : .3); if (Math.abs(v1.y) > .82) v2.lerp(up, clamp((Math.abs(v1.y) - .82) * 6, 0, 1)); m1.lookAt(ZERO, v1, v2.normalize()); q1.setFromRotationMatrix(m1); if (this.snap) this.q.copy(q1); else this.q.slerp(q1, 1 - Math.exp(-dt * (T ? 7 : 4.6)));
      if (Math.abs(s.lookX) + Math.abs(s.lookY) > .01) { e1.set(s.lookY * 1.1, -s.lookX * 3, 0); c.quaternion.copy(this.q).multiply(q1.setFromEuler(e1)); } else c.quaternion.copy(this.q);
      const push = clamp(f.nx, -1.5, 1.5); const big = (p.size?.[0] ?? 19) / 19; this.arm = this.snap ? 21 * big : ease(this.arm, (20 + push * 3.4 + f.wetness * 1.5 + leap * 7) * big, 2.6 + leap * 3, dt); v1.set(-f.ny * .25, 4.6 * big - clamp(f.nz - 1, -3, 8) * .16, this.arm).applyQuaternion(c.quaternion); c.position.copy(P).add(v1); const b = f.buffet * (this.calm ? .2 : 1); c.position.y += Math.sin(g.time * 61) * .05 * b; c.position.x += Math.sin(g.time * 47) * .04 * b;
      const lo = g.world.roof(c.position.x, c.position.z) + 2.5; if (c.position.y < lo) c.position.y = lo; fov = 58 + clamp((f.tas - 220) * .03, -3, 14) + f.wetness * 4 + leap * 9;
    }
    this.snap = false; this.fov = ease(this.fov, fov, 3 + leap * 4, dt); c.fov = this.fov;
  }
}
