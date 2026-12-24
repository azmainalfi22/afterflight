// How everything with wings flies. One six-degree-of-freedom model in SI units, stepped at a fixed 120 Hz,
// with a fly-by-wire law on top. The player and every enemy use it; only the numbers in SPECS differ.
//
// Body axes as in the models: nose -Z, up +Y, right wing +X. The equations use the usual aircraft rates:
// p rolls right, q pitches up, r yaws right.
import { Vector3, Quaternion } from 'three';

export const STEP = 1 / 120;
const G = 9.80665, D2R = Math.PI / 180, R2D = 180 / Math.PI;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const sat = v => v < 0 ? 0 : v > 1 ? 1 : v;
const smooth = (a, b, v) => { v = sat((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const lerp = (a, b, t) => a + (b - a) * t;

// Straight-line table lookup, flat outside the ends.
function lut(t, x) {
  const n = t.length; if (x <= t[0]) return t[1]; if (x >= t[n - 2]) return t[n - 1];
  let i = 2; while (t[i] < x) i += 2;
  return t[i - 1] + (t[i + 1] - t[i - 1]) * (x - t[i - 2]) / (t[i] - t[i - 2]);
}

// International standard atmosphere up to 47 km.
export function atmosphere(h, out) {
  h = clamp(h, -100, 47000); let T, p;
  if (h < 11000) { T = 288.15 - .0065 * h; p = 101325 * Math.pow(T / 288.15, 5.25588); }
  else if (h < 20000) { T = 216.65; p = 22632.1 * Math.exp(-(h - 11000) / 6341.62); }
  else if (h < 32000) { T = 216.65 + .001 * (h - 20000); p = 5474.89 * Math.pow(T / 216.65, -34.1632); }
  else { T = 228.65 + .0028 * (h - 32000); p = 868.019 * Math.pow(T / 228.65, -12.2011); }
  out.T = T; out.p = p; out.rho = p / (287.053 * T); out.a = Math.sqrt(401.874 * T); return out;
}

// Tables run [mach, value, mach, value, ...].
const LIFT = [0, 3.15, .6, 3.4, .9, 3.95, 1, 4.05, 1.2, 3.65, 1.6, 2.9, 2, 2.35, 2.5, 1.85, 3.2, 1.45];
const VORTEX = [0, 1, .6, 1, .9, .82, 1.2, .5, 2, .25, 3, .15];
const DRAG = [0, .0185, .8, .019, .88, .021, .94, .029, 1, .040, 1.1, .0475, 1.25, .0475, 1.5, .0435, 2, .0358, 2.4, .0322, 3, .030];
const DRY = [0, 1, .4, .93, .8, .93, 1.2, .98, 1.6, .94, 2, .78, 2.5, .5];
const WET = [0, 1.2, .4, 1.24, .8, 1.36, 1.05, 1.36, 1.2, 1.29, 1.6, 1.48, 2, 1.62, 2.25, 1.58, 2.5, 1.35, 3, .7];

// mass, fuel kg; S wing area, b span, c chord m; I inertia kg m2; dry, wet thrust N; drag, lift scale the tables;
// aLim angle-of-attack limit deg; gMax, gMin structural limits; roll deg/s; vec nozzle deflection deg; arm m from nozzle to centre of mass.
export const SPECS = {
  sb3d: { mass: 17600, fuel: 8000, S: 68, b: 13.1, c: 5.6, Ixx: 38000, Iyy: 205000, Izz: 236000, Ixz: -2600, dry: 200e3, wet: 302e3, drag: 1, lift: 1, aLim: 27, gMax: 9, gMin: -3, roll: 235, vec: 20, arm: 7, burnDry: 3.4, burnWet: 11.5, humanPilot: true },
  viper: { mass: 12400, fuel: 5000, S: 46, b: 10.4, c: 5.1, Ixx: 21000, Iyy: 118000, Izz: 134000, Ixz: -1500, dry: 118e3, wet: 186e3, drag: 1.03, lift: .97, aLim: 25, gMax: 9, gMin: -3, roll: 250, vec: 0, arm: 6, burnDry: 2.2, burnWet: 7 },
  ace: { mass: 12100, fuel: 5000, S: 48, b: 10.4, c: 5.1, Ixx: 20500, Iyy: 114000, Izz: 130000, Ixz: -1500, dry: 126e3, wet: 204e3, drag: 1, lift: 1.02, aLim: 27, gMax: 9.5, gMin: -3, roll: 270, vec: 15, arm: 6, burnDry: 2.2, burnWet: 7 },
  wasp: { mass: 780, fuel: 160, S: 6.2, b: 4.4, c: 1.5, Ixx: 420, Iyy: 1500, Izz: 1800, Ixz: -20, dry: 7.6e3, wet: 9.4e3, drag: 1.35, lift: .95, aLim: 22, gMax: 8, gMin: -4, roll: 330, vec: 0, arm: 1.6, burnDry: .05, burnWet: .1 },
  anvil: { mass: 96000, fuel: 42000, S: 390, b: 48, c: 11.5, Ixx: 9.5e6, Iyy: 7.6e6, Izz: 16e6, Ixz: -1e5, dry: 460e3, wet: 560e3, drag: .95, lift: 1.05, aLim: 15, gMax: 2.6, gMin: -.5, roll: 32, vec: 0, arm: 14, burnDry: 8, burnWet: 16 },
};

const A = { T: 0, p: 0, rho: 0, a: 0 };
const vA = new Vector3(), vB = new Vector3(), vC = new Vector3(), UP = new Vector3(0, 1, 0), qH = new Quaternion(), qV = new Quaternion();
let serial = 0;

export class Flight {
  constructor(spec = 'sb3d') {
    this.spec = typeof spec === 'string' ? { ...SPECS[spec] } : { ...spec }; this.id = serial++;
    this.pos = new Vector3(); this.vel = new Vector3(); this.quat = new Quaternion();          // simulation state
    this.pPos = new Vector3(); this.pQuat = new Quaternion();                                  // the step before
    this.rPos = new Vector3(); this.rQuat = new Quaternion();                                  // in between, for drawing
    this.fwd = new Vector3(0, 0, -1); this.up = new Vector3(0, 1, 0); this.right = new Vector3(1, 0, 0);
    this.acc = new Vector3(); this.p = this.q = this.r = 0;
    // What the pilot or the machine asks for. `aim` mode points the nose (or, with `path`, the flight path) along a world
    // direction, `stick` mode is rate command. `rate` is how fast that direction moves (rad/s): the nose is flown along with it, not after it. `override` lets the angle of attack run past the limiter at low speed.
    this.ctl = { mode: 'stick', aim: new Vector3(0, 0, -1), rate: new Vector3(), pitch: 0, roll: 0, yaw: 0, throttle: .7, burner: false, brake: 0, gain: 1, gLimit: 99, override: false, path: false, turn: 0, climb: 0, bank: 0 };
    this.dmg = { engine: 1, wingL: 1, wingR: 1, tail: 1 };                                      // 1 whole, 0 gone
    this.surf = { aileron_l: 0, aileron_r: 0, elevon_l: 0, elevon_r: 0, rudder_l: 0, rudder_r: 0, flap_l: 0, flap_r: 0, airbrake: 0, vane_l: 0, vane_r: 0 };
    this.vapour = { cone: 0, wing: 0, tips: 0 };
    this.pilot = { stress: 0, black: 0, red: 0 };
    this.thin = 0;            // 0..1 high-altitude kit: gas jets and rocket thrust that take over where the air ends
    this.ease = 1;            // under 1 a turn costs less speed: the flying help on a phone
    this.ram = 0;             // 0..1 dash over open water: the intakes ride the shock wave, less drag and more push
    this.agl = 1e4; this.reset(0, 1000, 0, 0, 220);
  }

  // Put it in trimmed flight. heading 0 is north (-Z), positive to the east; climb in radians.
  reset(x, y, z, heading = 0, speed = 220, climb = 0) {
    this.pos.set(x, y, z); const c = Math.cos(climb), d = vA.set(Math.sin(heading) * c, Math.sin(climb), -Math.cos(heading) * c); this.vel.copy(d).multiplyScalar(speed);
    this.p = this.q = this.r = 0; this.fuel = this.spec.fuel; this.power = .7; this.wetness = 0; this.de = this.da = this.dr = this.tv = this.tvy = this.brk = this.flp = 0; this.nCmd = 1; this.psCmd = 0; this.nz = 1; this.nLift = 1; this.ny = 0; this.nx = 0; this.buffet = 0; this.jets = 0; this.boom = false; this.fast = false; this.sup = false; this.stall = 0; this.overG = 0; this.time = 0;
    Object.assign(this.pilot, { stress: 0, black: 0, red: 0 }); Object.assign(this.vapour, { cone: 0, wing: 0, tips: 0 }); Object.assign(this.dmg, { engine: 1, wingL: 1, wingR: 1, tail: 1 });
    atmosphere(y, A); this.mach = speed / A.a; const m = this.spec.mass + this.fuel, a = clamp(m * G * c / (.5 * A.rho * speed * speed * this.spec.S * lut(LIFT, this.mach) * this.spec.lift), 0, this.spec.aLim * D2R);
    this.alpha = a; this.beta = 0; const hp = climb + a; this.quat.setFromAxisAngle(vB.set(0, 1, 0), -heading); this.rQuat.setFromAxisAngle(vB.set(1, 0, 0), hp); this.quat.multiply(this.rQuat);
    this.axes(); this.ctl.aim.copy(this.fwd); this.ctl.rate.set(0, 0, 0); this.ctl.pitch = this.ctl.roll = this.ctl.yaw = 0; this.ctl.brake = 0; this.ctl.burner = false; this.ctl.override = false;
    this.tas = speed; this.qbar = .5 * A.rho * speed * speed; this.gAvail = 1; this.strain = this.spec.gMax; this.sync(); return this;
  }
  // Turn it to this heading, climb and bank, whatever it was doing: for wrecks on their last way down.
  pose(h, e, roll) { this.quat.setFromAxisAngle(vB.set(0, 1, 0), -h).multiply(qH.setFromAxisAngle(vB.set(1, 0, 0), e)).multiply(qH.setFromAxisAngle(vB.set(0, 0, 1), -roll)); this.axes(); }
  sync() { this.pPos.copy(this.pos); this.pQuat.copy(this.quat); this.rPos.copy(this.pos); this.rQuat.copy(this.quat); }
  interpolate(t) { this.rPos.lerpVectors(this.pPos, this.pos, t); this.rQuat.slerpQuaternions(this.pQuat, this.quat, t); }

  axes() {
    const { x, y, z, w } = this.quat;
    this.right.set(1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y));
    this.up.set(2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x));
    this.fwd.set(-2 * (x * z + w * y), -2 * (y * z - w * x), -(1 - 2 * (x * x + y * y)));
  }
  get mass() { return this.spec.mass + this.fuel; }
  get pitchAngle() { return Math.asin(clamp(this.fwd.y, -1, 1)); }
  get rollAngle() { return Math.atan2(-this.right.y, this.up.y); }
  get heading() { return (Math.atan2(this.fwd.x, -this.fwd.z) + 2 * Math.PI) % (2 * Math.PI); }

  // Lift coefficient over the full circle: linear, then the leading-edge vortices hold it, then they burst and it is a flat plate.
  lift(a, mach) {
    const s = Math.sin(a), c = Math.cos(a), sp = this.spec, kv = 1.95 * lut(VORTEX, mach), att = (lut(LIFT, mach) * c * c * s + kv * c * s * Math.abs(s)) * sp.lift, stallAt = (sp.aLim + 5) * D2R;
    return lerp(att, 1.7 * s * c, smooth(stallAt - .06, stallAt + .2, Math.abs(a)));
  }

  // Turns "point there" into load factor, roll rate and sideslip, the way an instructor would fly it.
  // It works on where the nose (or flight path) will be in a third of a second, so it rolls out of a turn on time.
  steer(V, liftN, rightN, g0, nl) {
    const c = this.ctl, path = c.path, f = vB, w = c.rate; let a = c.aim, ox, oy, oz; const loose = 1 / clamp(this.qbar / 21000, .3, 1), T = path ? .42 : .2 * Math.sqrt(loose) * (loose > 1.6 ? 1 + .5 * (loose - 1.6) : 1), K = path ? 1.9 : 3.3 * clamp(this.qbar / 12000, .6, 1);   // in thin or slow air the controls bite late: ask for less
    // out of speed: let the nose fall through the horizon and come back flying, whatever the hand is pointing at
    const slow = this.thin > 0 || c.override ? 0 : smooth(7000, 3300, this.qbar); if (slow > 0 && a.y > -.4) { const h = Math.hypot(this.vel.x, this.vel.z) || 1; a = vC.set(lerp(a.x, this.vel.x / h, slow), lerp(a.y, -.4, slow), lerp(a.z, this.vel.z / h, slow)).normalize(); }
    if (path) { f.copy(this.vel).normalize(); const k = G / V; ox = (liftN.x * nl + rightN.x * this.ny) * k; oy = (liftN.y * nl + rightN.y * this.ny - 1) * k; oz = (liftN.z * nl + rightN.z * this.ny) * k; const d = ox * f.x + oy * f.y + oz * f.z; ox -= f.x * d; oy -= f.y * d; oz -= f.z * d; }
    else { f.copy(this.fwd); ox = this.up.x * this.q + this.right.x * this.r; oy = this.up.y * this.q + this.right.y * this.r; oz = this.up.z * this.q + this.right.z * this.r; }
    ox -= w.x; oy -= w.y; oz -= w.z; let d = clamp(a.x * f.x + a.y * f.y + a.z * f.z, -1, 1), e = Math.acos(d); this.aimError = e;
    if (e < 2.6) { const k = T * smooth(0, .12, e + Math.hypot(ox, oy, oz) * T); f.x += ox * k; f.y += oy * k; f.z += oz * k; f.normalize(); d = clamp(a.x * f.x + a.y * f.y + a.z * f.z, -1, 1); e = Math.acos(d); }
    let ex = a.x - f.x * d, ey = a.y - f.y * d, ez = a.z - f.z * d; const el = Math.hypot(ex, ey, ez);
    if (el > 1e-5) { ex /= el; ey /= el; ez /= el; } else { ex = this.up.x; ey = this.up.y; ez = this.up.z; }
    const rate = Math.min(e * K * c.gain, 1.4), lat = ex * rightN.x + ey * rightN.y + ez * rightN.z, ver = ex * liftN.x + ey * liftN.y + ez * liftN.z;
    // small sideways errors are cleaned up with the rudder, larger ones by banking; when slow the wings answer late, so more is left to the rudder
    const fine = path ? 0 : 1 - smooth(1 * D2R * loose, 6 * D2R * loose, e), most = .96 * Math.min(this.gAvail, this.spec.gMax, c.gLimit), dx = lat * rate * lerp(1, .3, fine) + w.x * rightN.x + w.y * rightN.y + w.z * rightN.z, dy = ver * rate + w.x * liftN.x + w.y * liftN.y + w.z * liftN.z, all = Math.hypot(dx, dy), k = all > 1e-5 ? Math.min(V * all / G, Math.sqrt(Math.max(.2, most * most - liftN.y * liftN.y))) / all : 0;   // keep back enough lift to carry the weight
    const nr = dx * k + rightN.y, nu = dy * k + liftN.y, far = smooth(22 * D2R, 48 * D2R, e), nue = lerp(Math.max(nu, .3), nu, far), need = Math.hypot(nr, nue);
    // slow and at a high angle of attack a roll swings the nose sideways by itself: roll more gently, or the two chase each other
    const swing = path ? 0 : V * K / G * Math.max(0, this.alpha) / Math.max(1, need), bank = Math.atan2(nr, nue), tame = lerp(clamp(Math.pow(this.qbar / 21000, 1.6), .16, 1), 1, smooth(9 * D2R, 28 * D2R, e)); this.cmdRoll = clamp(bank * 3.9 / (1 + .55 * Math.max(0, swing - 1.1)) * sat(need * 2), -5 * tame, 5 * tame);
    this.cmdN = Math.abs(bank) > 1.2 && far > .5 ? Math.max(nu, g0) : nu; this.cmdBeta = -clamp(lat * e * 1.2, -.05, .05) * fine; this.cmdYaw = lat * e * 2.4 * fine;
  }

  step(dt, env) {
    const sp = this.spec, c = this.ctl, pos = this.pos, vel = this.vel, F = this.fwd, U = this.up, R = this.right, dm = this.dmg, m = sp.mass + this.fuel, W = m * G;
    this.pPos.copy(pos); this.pQuat.copy(this.quat); this.time += dt; const t = this.time + this.id * 7.7;
    atmosphere(pos.y, A); const rho = A.rho, sig = rho / 1.225;

    // air-relative velocity, with gusts when the weather is rough
    let wx = 0, wy = 0, wz = 0; if (env) { wx = env.wind.x; wz = env.wind.z; const g = env.gust * smooth(24000, 9000, pos.y); if (g > 0) { wx += g * (Math.sin(t * 1.7) + Math.sin(t * 4.3 + 1)) * .5; wy += g * (Math.sin(t * 2.3 + 2) + .6 * Math.sin(t * 6.1) + .35 * Math.sin(t * 13.7)); wz += g * (Math.sin(t * 1.9 + 4) + Math.sin(t * 5.2)) * .5; } }
    const ax = vel.x - wx, ay = vel.y - wy, az = vel.z - wz, V = Math.max(1, Math.sqrt(ax * ax + ay * ay + az * az));
    const u = ax * F.x + ay * F.y + az * F.z, v = ax * R.x + ay * R.y + az * R.z, w = -(ax * U.x + ay * U.y + az * U.z);
    const al = Math.atan2(w, u), be = Math.asin(clamp(v / V, -1, 1)), M = V / A.a, qb = .5 * rho * V * V, qS = qb * sp.S, sa = Math.sin(al), ca = Math.cos(al), adeg = Math.abs(al) * R2D;
    this.alpha = al; this.beta = be; this.mach = M; this.tas = V; this.qbar = qb;

    // engine: the core spools, the burner lights when the core is up and the throttle asks for it
    const wantWet = c.burner && this.fuel > 0, want = this.fuel > 0 && (wantWet || c.brake < .5) ? clamp(c.throttle, 0, 1) : 0, tgt = wantWet ? 1 : want;
    this.power += (tgt - this.power) * (1 - Math.exp(-dt / ((tgt > this.power ? lerp(1.9, .55, this.power) : .8) * (sp.spool ?? 1))));
    this.wetness += ((wantWet && this.power > .9 ? 1 : 0) - this.wetness) * (1 - Math.exp(-dt / (wantWet ? .45 : .25)));
    const thick = pos.y < 11000 ? Math.pow(sig, .75) : .4032 * sig / .2971, idle = .05;
    let T = (sp.dry * lerp(idle, 1, Math.pow(this.power, 1.35)) * lut(DRY, M) + this.wetness * (sp.wet * lut(WET, M) - sp.dry * lut(DRY, M))) * thick * dm.engine;
    if (this.ram > 0) T *= 1 + .28 * this.ram * this.wetness;
    // the rocket stage: with no air to hold it back the jet would run away, so its computer keeps the speed the throttle asks for
    if (this.thin > 0) { const top = 220 + 190 * this.power + 300 * this.wetness; T += this.thin * W * (1 - thick) * ((.10 + .55 * this.power + .75 * this.wetness) * smooth(top + 40, top - 60, V) - .45 * smooth(top, top + 120, V)); }
    this.thrust = T; this.fuel = Math.max(0, this.fuel - dt * (sp.burnDry * (.15 + .85 * this.power) * thick + this.wetness * (sp.burnWet - sp.burnDry) * (.3 + .7 * thick)));

    // lift, drag and side force
    const cl = this.lift(al, M) * (1 + this.flp * .16 * (1 - smooth(18, 26, adeg))) * (.4 + .3 * (dm.wingL + dm.wingR)), suck = smooth(8, 23, adeg), Kf = lerp(.135, 1 / Math.max(1.4, lut(LIFT, M)), Math.max(suck, smooth(.85, 1.15, M))), ge = this.agl < sp.b ? .6 + .4 * this.agl / sp.b : 1;
    const cdSep = smooth(sp.aLim + 2, sp.aLim + 16, adeg) * 1.7 * sa * sa, cd = lut(DRAG, M) * sp.drag + lerp(Kf * cl * cl, Math.abs(cl * Math.tan(Math.min(Math.abs(al), 1.2))) * .95, suck) * ge * (sp.bleed ?? 1) * this.ease + cdSep + .5 * be * be + this.brk * .14 + (2 - dm.wingL - dm.wingR) * .02 + this.flp * .008;
    const L = qS * cl, D = qS * cd * (1 - .55 * this.ram), Y = qS * (-.95 * be + .16 * this.dr);
    let fF = -D * u / V + L * sa + T, fU = D * w / V + L * ca, fR = -D * v / V + Y;
    if (sp.vec) { fU -= T * Math.sin(this.tv) * .9; fR += T * this.tvy * .5; }

    // axes of the turn: lift works across the flight path, not across the fuselage
    const lx = vA.set(U.x * ca + F.x * sa, U.y * ca + F.y * sa, U.z * ca + F.z * sa), g0 = lx.y; let nl = (fU * ca + fF * sa) / W;
    // ---- fly-by-wire ----------------------------------------------------------------------------
    const free = c.override && qS * 1.9 < sp.gMax * W, aLim = (free ? 62 : sp.aLim) * D2R, clMax = this.lift(sp.aLim * D2R, M) * (.4 + .3 * (dm.wingL + dm.wingR)); let nMax = (qS * clMax + T * Math.sin(sp.aLim * D2R)) / W, nLow = -.6 * nMax;
    const gasN = this.thin * 9.4 * smooth(26000, 9000, qb); if (gasN > 0) { nMax = Math.sqrt(nMax * nMax + gasN * gasN); nLow = -nMax * .6; }
    this.gAvail = nMax; const strain = sp.humanPilot ? lerp(sp.gMax, (this.gTol ?? 6.8) + this.thin * 2.6 - .1, (c.mode === 'aim' ? smooth(.42, .68, this.pilot.stress) : smooth(.62, .88, this.pilot.stress)) * (c.override ? 0 : 1)) : sp.gMax, hi = Math.min(nMax, this.strain = strain, c.gLimit), lo = Math.max(nLow, sp.gMin);
    let nWant, psWant, bWant, yawFF = 0; const Vt = Math.max(V, 40), pMax = sp.roll * D2R * clamp(V / 200, .25, 1) * (1 - .78 * smooth(7, sp.aLim, adeg)) * (1 - .6 * smooth(.05, .2, Math.abs(be))) * (.35 + .325 * (dm.wingL + dm.wingR));
    if (c.mode === 'aim') { this.steer(V, lx, R, g0, nl); nWant = this.cmdN; psWant = this.cmdRoll; bWant = this.cmdBeta + c.yaw * -.09; yawFF = this.cmdYaw; if (c.roll) { const k = Math.abs(c.roll); psWant = lerp(psWant, Math.sign(c.roll) * pMax, Math.min(1, k * 1.15)); } }
    // `hand`: the flying help. It asks for a turn rate, a climb rate (rad/s of the flight path) and the bank that should go with them on the screen.
    else if (c.mode === 'hand') { const ph = Math.atan2(-R.y, U.y), cy = Math.max(.2, Math.sqrt(1 - F.y * F.y)), nv = cy + Vt * c.climb / G, e = c.bank - ph; nWant = U.y < .1 ? 1 : lerp(nv / Math.max(.3, U.y / cy), Math.hypot(nv, Vt * c.turn * cy / G), smooth(.6, 1.2, Math.abs(c.bank))); nWant = clamp(nWant, -1.5, 4.5); psWant = clamp(Math.atan2(Math.sin(e), Math.cos(e)) * 3.6, -2.7, 2.7); bWant = 0; }
    else {
      const s = clamp(c.pitch, -1, 1), curve = s * (.45 + .55 * Math.abs(s)); nWant = curve >= 0 ? g0 + curve * (hi - g0) : g0 - curve * (lo - g0); const rs = clamp(c.roll, -1, 1); psWant = rs * (.35 + .65 * Math.abs(rs)) * pMax; bWant = c.yaw * -.11;
      // hands off: hold the flight path, and close to level pull the last degrees out
      if (Math.abs(rs) < .02) { const phi = Math.atan2(-R.y, U.y); if (Math.abs(phi) < 6 * D2R && Math.abs(F.y) < .5) psWant = -phi * 1.2; }
      if (Math.abs(s) < .02) { const gam = vel.y / V; if (Math.abs(gam) < .035 && U.y > .9) nWant += clamp(-gam * V * .06, -.3, .3); }
    }
    nWant = clamp(nWant, lo, Math.max(lo, hi)); psWant = clamp(psWant, -pMax, pMax);
    const nRate = 16 * dt; this.nCmd += clamp((nWant - this.nCmd) * (1 - Math.exp(-dt / .09)), -nRate, nRate); this.psCmd += (psWant - this.psCmd) * (1 - Math.exp(-dt / .07));

    // gas jets fill in the load factor the thin air cannot give
    this.jets = 0; if (gasN > 0) { const add = clamp(this.nCmd - nl, -gasN, gasN); fU += add * W; nl += add; const side = clamp(-be * 4, -.8, .8) * this.thin; fR += side * W; this.jets = Math.min(1, Math.abs(add) / 3); }

    const da = .01, slope = (this.lift(al + da, M) - this.lift(al - da, M)) / (2 * da) * qS / W + T / W, wPath = G / Vt * (nl - g0);
    let aCmd = gasN > 1 ? clamp(this.nCmd * .02, -.1, .2) * (1 - this.thin * .5) : al + clamp((this.nCmd - nl) / Math.max(slope, 1.2), -.16, .16);
    if (free && c.pitch > .8) aCmd = aLim; aCmd = clamp(aCmd, -12 * D2R, aLim);
    const qCmd = wPath + 3.6 * (aCmd - al) + Math.tan(clamp(be, -.4, .4)) * (this.p * ca + this.r * sa);   // rolling with sideslip trades angle of attack for it: cancel that
    const sideAcc = fR / m - G * R.y, cb = Math.max(.35, ca), rCmd = clamp((this.p * sa + sideAcc / Vt - 1.6 * (bWant - be)) / cb, -1.2, 1.2) + yawFF, pCmd = this.psCmd * ca;
    const rx = this.psCmd * sa + rCmd * ca * ca;                                             // roll about the flight path, not the nose
    const dp = 8.5 * (pCmd - this.p), dq = 7 * (qCmd - this.q), drr = 5 * (rx - this.r);

    // moments the airframe makes by itself
    const p = this.p, q = this.q, r = this.r, ph = p * sp.b / (2 * V), qh = q * sp.c / (2 * V), rh = r * sp.b / (2 * V), sup = smooth(.92, 1.25, M), ok = 1 - smooth(24, 42, adeg), tl = .35 + .65 * dm.tail;
    const cm0 = -(.08 + .62 * sup) * sa * ca - .24 * sa * Math.abs(sa) * smooth(sp.aLim, sp.aLim + 14, adeg) - 7.5 * qh * tl, asym = (dm.wingR - dm.wingL) * .035 * cl;
    const cl0 = -(.05 + .1 * smooth(4, 20, adeg)) * be - (.36 * lerp(.45, 1, ok)) * ph + .09 * rh - asym, cn0 = (.16 * lerp(.15, 1, ok) * (1 - .45 * smooth(1.2, 2.4, M))) * be * tl - .34 * rh * tl - .02 * ph * ca;
    const qSc = qS * sp.c, qSb = qS * sp.b, soft = 1 - .45 * smooth(.95, 1.5, M), eE = 1.0 * soft * tl, eA = .108 * soft * lerp(.35, 1, ok) * (.4 + .3 * (dm.wingL + dm.wingR)), eR = .085 * soft * lerp(.25, 1, ok) * tl;
    // surfaces needed for the wanted rates, then the nozzles for what is left; both move at a finite speed
    const Mq = sp.Iyy * dq + (sp.Ixx - sp.Izz) * p * r + sp.Ixz * (p * p - r * r), Lp = sp.Ixx * dp + (sp.Izz - sp.Iyy) * q * r - sp.Ixz * (drr + p * q), Nr = sp.Izz * drr + (sp.Iyy - sp.Ixx) * p * q - sp.Ixz * (dp - q * r);
    const deW = clamp((Mq / Math.max(qSc, 1) - cm0) / eE, -.5, .5), daW = clamp((Lp / Math.max(qSb, 1) - cl0) / eA, -.44, .44), drW = clamp((Nr / Math.max(qSb, 1) - cn0) / eR, -.5, .5), sr = 1.75 * dt, tvMax = sp.vec * D2R;
    this.de += clamp(deW - this.de, -sr, sr); this.da += clamp(daW - this.da, -sr * 1.5, sr * 1.5); this.dr += clamp(drW - this.dr, -sr, sr);
    const mq = qSc * (cm0 + eE * this.de), lp = qSb * (cl0 + eA * this.da), nr = qSb * (cn0 + eR * this.dr), arm = Math.max(1, T * sp.arm);
    const tvW = tvMax ? clamp((Mq - mq) / arm, -tvMax, tvMax) : 0, tvyW = tvMax ? clamp((Nr - nr) / arm, -tvMax * .5, tvMax * .5) : 0; this.tv += clamp(tvW - this.tv, -sr, sr); this.tvy += clamp(tvyW - this.tvy, -sr, sr);
    let mT = mq + T * sp.arm * this.tv, lT = lp, nT = nr + T * sp.arm * this.tvy;
    if (gasN > 0) { const k = this.thin * smooth(26000, 9000, qb); mT += clamp(Mq - mT, -sp.Iyy * 2.5, sp.Iyy * 2.5) * k; lT += clamp(Lp - lT, -sp.Ixx * 9, sp.Ixx * 9) * k; nT += clamp(Nr - nT, -sp.Izz * 2.5, sp.Izz * 2.5) * k; }

    // rigid body
    const lr = lT + (sp.Iyy - sp.Izz) * q * r + sp.Ixz * p * q, nn = nT + (sp.Ixx - sp.Iyy) * p * q - sp.Ixz * q * r, det = sp.Ixx * sp.Izz - sp.Ixz * sp.Ixz;
    this.p = clamp(p + dt * (sp.Izz * lr + sp.Ixz * nn) / det, -8, 8); this.q = clamp(q + dt * (mT + (sp.Izz - sp.Ixx) * p * r - sp.Ixz * (p * p - r * r)) / sp.Iyy, -4, 4); this.r = clamp(r + dt * (sp.Ixx * nn + sp.Ixz * lr) / det, -4, 4);
    const im = 1 / m, axw = (F.x * fF + U.x * fU + R.x * fR) * im, ayw = (F.y * fF + U.y * fU + R.y * fR) * im - G, azw = (F.z * fF + U.z * fU + R.z * fR) * im;
    this.acc.set(axw, ayw, azw); vel.x += axw * dt; vel.y += ayw * dt; vel.z += azw * dt; pos.x += vel.x * dt; pos.y += vel.y * dt; pos.z += vel.z * dt;
    // body rates in model axes are (q, -r, -p)
    const h0 = Math.atan2(F.x, -F.z), e0 = Math.asin(clamp(F.y, -1, 1)), Q = this.quat, hx = this.q * dt * .5, hy = -this.r * dt * .5, hz = -this.p * dt * .5, qx = Q.x, qy = Q.y, qz = Q.z, qw = Q.w; Q.set(qx + qw * hx + qy * hz - qz * hy, qy + qw * hy + qz * hx - qx * hz, qz + qw * hz + qx * hy - qy * hx, qw - qx * hx - qy * hy - qz * hz).normalize(); this.axes();
    // `hand` steers the nose, as that is what the pilot sees. Whatever the wings give too little or too much of at this moment is made up by swinging path and jet round together:
    // half a stick is half the turn, small corrections do not rock the picture, and the nose stays where it was let go.
    if (c.mode === 'hand') {
      const h1 = Math.atan2(F.x, -F.z) - h0, left = clamp(Math.atan2(Math.sin(h1), Math.cos(h1)) / dt - c.turn, -.6, .6) * (1 - smooth(.93, .99, Math.abs(F.y))) * dt, up = clamp(c.climb - (Math.asin(clamp(F.y, -1, 1)) - e0) / dt, -.6, .6) * dt, flat = Math.hypot(F.x, F.z) || 1;
      qH.setFromAxisAngle(UP, left).multiply(qV.setFromAxisAngle(vA.set(-F.z / flat, 0, F.x / flat), up)); vel.applyQuaternion(qH); this.quat.premultiply(qH).normalize(); this.axes();
    }

    // instruments, animation and side effects
    this.nz = fU / W; this.ny = fR / W; this.nx = fF / W; this.nLift = nl; this.slip = be;
    this.brk += clamp(c.brake - this.brk, -1.6 * dt, 1.6 * dt); this.flp += clamp(smooth(9, 18, adeg) * smooth(.75, .45, M) - this.flp, -.8 * dt, .8 * dt);
    this.stall = Math.max(smooth(sp.aLim + 1.5, sp.aLim + 9, adeg), smooth(1.25, .95, nMax)); this.overG = smooth(sp.gMax - .4, sp.gMax + .8, this.nz);
    this.buffet = (smooth(sp.aLim * .52, sp.aLim, adeg) * .9 + this.stall * .6 + smooth(.93, .97, M) * smooth(1.05, 1, M) * .25) * sat(qb / 6000) + this.brk * sat(qb / 30000) * .35 + (env ? env.gust * .03 : 0);
    const s = this.surf; s.elevon_l = -this.de + this.da * .45; s.elevon_r = -this.de - this.da * .45; s.aileron_l = this.da; s.aileron_r = -this.da; s.rudder_l = s.rudder_r = this.dr; s.flap_l = s.flap_r = this.flp * .5; s.airbrake = this.brk; s.vane_l = this.tv + this.da * .2; s.vane_r = this.tv - this.da * .2;
    const damp = smooth(9000, 1500, pos.y) * .7 + .3 * smooth(14000, 8000, pos.y), vp = this.vapour; vp.cone = smooth(.925, .975, M) * smooth(1.06, 1.0, M) * damp; vp.wing = smooth(3.8, 8, Math.abs(this.nz)) * damp * smooth(5000, 15000, qb); vp.tips = Math.max(smooth(3.2, 6, Math.abs(this.nz)) * damp, smooth(7600, 9000, pos.y) * smooth(15000, 12500, pos.y) * .8);
    this.boom = !this.sup && M > 1; if (M > 1) this.sup = true; else if (M < .965) this.sup = false;
    if (sp.humanPilot) this.strainPilot(dt);
    if (!(pos.x * 0 === 0 && this.quat.w * 0 === 0 && vel.x * 0 === 0)) this.reset(this.pPos.x || 0, Math.max(300, this.pPos.y || 1000), this.pPos.z || 0, 0, 220);   // never let one bad number spread
  }

  // The pressure suit for the climb squeezes harder, so high up the pilot stands more.
  // Blood leaves the head above about seven g and comes back within a few seconds once the pull eases.
  strainPilot(dt) {
    const p = this.pilot, tol = (this.gTol ?? 6.8) + this.thin * 2.6, over = this.nz - tol; p.stress = sat(p.stress + dt * (over > 0 ? .055 + .05 * over * over * .5 + .03 * over : -(.16 + .06 * Math.min(4, -over))));
    p.black = smooth(.3, 1.1, p.stress); p.red += (smooth(-1.6, -3.2, this.nz) - p.red) * (1 - Math.exp(-dt / .7));
  }
}
