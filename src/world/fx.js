import * as THREE from 'three';
import { makeShared, rnd, dir, glowMesh, shadeMaterial } from './fx/common.js';
import { sheetUniforms, loadSheets } from './fx/sheets.js';
import { Puffs, spec } from './fx/puffs.js';
import { Streaks, Glows, Steady, GLOW } from './fx/sprites.js';
import { Trails, Streamers } from './fx/trails.js';
import { Lines, Shields } from './fx/energy.js';
import { Attached } from './fx/attached.js';
import { Weather } from './fx/weather.js';
import { Lights, litByFx, litInPit } from './fx/lights.js';
import { Shards } from './fx/shards.js';
import { Beams, Cores, Edge } from './fx/nova.js';
import { Heat } from './fx/heat.js';
export { FX_LIGHTS } from './fx/common.js';

const phone = !!globalThis.matchMedia?.('(pointer: coarse)').matches;
const d = new THREE.Vector3(), e = new THREE.Vector3(), q = new THREE.Vector3(), ZERO = new THREE.Vector3(), C = new THREE.Color();
// Room for another flash of the whole sky within the limit of three a second?
function now3(L, t) { if (t - L[0] < 1) return .15; L[0] = L[1]; L[1] = L[2]; L[2] = t; return 1; }
const FLARES = 48, SMOKE = [.052, .046, .042];

// Recipes for sprites. Kept as single objects that are adjusted and passed on, so nothing is allocated per burst.
const BALL = spec({ sheet: 0, f0: 0, f1: 62, play: .54, grow: .40, drag: 1.7, rise: 2.2, heat: 1, cool: .10, dens: 1.7, soft: .25, erode: .9, fadeIn: .015, fadeOut: .62 });
const PALL = spec({ sheet: 1, f0: 8, f1: 62, play: .8, grow: .5, drag: 1.1, rise: 2.4, dens: 1.5, soft: .4, erode: .85, fadeIn: .5, fadeOut: .35, wander: .8 });
const WHIFF = spec({ sheet: 1, f0: 4, f1: 60, play: .7, grow: .45, drag: 2, rise: .6, dens: .8, erode: .9, fadeIn: .03, fadeOut: .3 });
const WAD = spec({ sheet: 3, f0: 6, f1: 62, play: .75, grow: .5, drag: 2, rise: .1, r: .86, g: .86, b: .87, soft: .5, erode: .95, fadeIn: .12, fadeOut: .2, wander: .7 });
const STACK = spec({ sheet: 1, f0: 6, f1: 62, play: .9, grow: .8, drag: .4, dens: 1.7, soft: .3, erode: .9, fadeIn: 1.2, fadeOut: .35, wander: .9 });
const BLAZE = spec({ sheet: 0, f1: 44, play: .8, grow: .5, drag: 1, r: .06, g: .053, b: .05, heat: .93, cool: .35, dens: 1.1, soft: .5, erode: .9, fadeIn: .12, fadeOut: .3, wander: .5 });
const DIRT = spec({ sheet: 1, f0: 2, f1: 62, play: .7, grow: .42, drag: 1.5, rise: .3, r: .40, g: .335, b: .26, dens: 1, soft: .5, erode: .8, fadeIn: .02, fadeOut: .35, wander: .4 });
const COLUMN = spec({ sheet: 2, f0: 0, f1: 30, play: .9, grow: 1, drag: .06, rise: 0, r: .93, g: .95, b: .97, dens: 1, soft: .15, erode: .4, fadeIn: .01, fadeOut: .72, wander: 0 });
const MIST = spec({ sheet: 1, f0: 34, f1: 62, play: .7, grow: .45, drag: 1.6, rise: -.6, r: .92, g: .94, b: .96, dens: .6, soft: .8, erode: .5, fadeIn: .12, fadeOut: .1, wander: .5 });
const FLAME = spec({ sheet: 0, f0: 10, f1: 40, play: .8, grow: .5, drag: 2.2, rise: 3, r: SMOKE[0], g: SMOKE[1], b: SMOKE[2], heat: .95, cool: .6, dens: .9, erode: .9, fadeIn: .03, fadeOut: .35 });

export class FX {
  constructor(engine) {
    this.engine = engine; this.now = 0; this.dt = .016; const s = engine.fx, S = this.shared = makeShared(engine), T = this.sheets = sheetUniforms(); this.k = { lite: .35, low: .5, medium: .75, high: 1, ultra: 1.2 }[engine.quality] || 1; this.uFwd = { value: new THREE.Vector3(0, 0, -1) };
    this.puffs = new Puffs(S, T, s); this.spark = new Streaks(S, s, 3072, 40); this.shots = new Streaks(S, s, 640, 44); this.glows = new Glows(S, s, 1024); this.still = new Steady(S, s, 256); this.trails = new Trails(S, T, s); this.streams = new Streamers(S, T, s); this.lines = new Lines(S, s); this.shields = new Shields(S, s, this.uFwd); this.attached = new Attached(S, s, this.uFwd); this.trails.onPuff = (x, y, z, X, Y, Z, k) => this.wad(x, y, z, X, Y, Z, k); this.weather = new Weather(S, T, s); this.shards = new Shards(S, engine.scene); this.lamp = new Lights(S); this.beams = new Beams(S, s); this.cores = new Cores(S, s); this.edge = new Edge(S, engine); this.heat = new Heat(S, engine); this.fires = new Map(); this.charges = []; this.shapes = [];
    // Spread into any ShaderMaterial together with FX_LIGHTS to be lit by explosions and flares.
    this.lights = this.lamp.uniforms; this.prev = new THREE.Vector3(); this.first = true; this.camVel = S.uCamVel.value; this.wind = S.uWindV.value; this.bolts = []; this.flares = Array.from({ length: FLARES }, () => ({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), alive: false, born: 0, life: 0, size: 1, glow: 0, lamp: 0, trail: null, meteor: false })); this.fi = 0;
    this.reduceFlash = false; this.flashes = [-9, -9, -9]; this.ready = loadSheets(engine.r, T, engine.quality === 'low' || engine.q.lite ? 2 : 1).then(() => this.warm());
    // Everything that depends on the final camera or on where aircraft ended up is filled in right before drawing.
    const was = s.onBeforeRender; s.onBeforeRender = (r, sc, c, t) => { was?.call(s, r, sc, c, t); this.late(c); };
  }

  // Compiles every shader and uploads every buffer now, so the first explosion does not stall the game.
  async warm() {
    const r = this.engine.r, all = [this.puffs, this.spark, this.shots, this.glows, this.still, this.trails, this.streams, this.lines, this.shields, this.shards, this.beams, this.cores, this.attached.jets, this.attached.cond].map(s => s.mesh).concat(this.weather.rain, this.weather.wisp, this.edge.a, this.edge.b, this.heat.able ? [this.heat.shock, this.heat.jets] : []), c = this.engine.camera, was = all.map(m => [m.parent, m.geometry.instanceCount]), s = new THREE.Scene(); s.add(...all); for (const m of all) { m.visible = true; m.geometry.instanceCount = 1; }
    if (r.extensions.has('KHR_parallel_shader_compile')) await r.compileAsync(s, c); const t = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), old = r.getRenderTarget(); r.setRenderTarget(t); r.render(s, c); r.setRenderTarget(old); t.dispose(); all.forEach((m, i) => { was[i][0].add(m); m.geometry.instanceCount = was[i][1]; m.visible = false; });
  }

  litBy(mat, pit = false) { return pit ? litInPit(mat, this.lamp.pit) : litByFx(mat, this.lights); }   // aircraft, ships and the cockpit lit by explosions, bolts, flares and lightning

  update(dt) {
    this.dt = dt; const now = this.now += dt; this.still.update(); this.shared.uT.value = now; this.shared.uDt.value = dt; this.trails.now = now; const w = this.engine.wind; if (w) { const k = this.engine.gusty || 1; this.wind.set(w[0] * k, 0, w[1] * k); }
    for (const f of this.flares) {
      if (!f.alive) continue; const t = now - f.born, p = f.pos, v = f.vel; if (t > f.life) { f.alive = false; f.trail.end(); continue; }
      if (!f.meteor) { /* the same fall as in Weapons.step */ v.multiplyScalar(Math.exp(-dt * 1.5)); v.y -= 7.845 * dt; } p.addScaledVector(v, dt); this.glows.ring.a.set([p.x, p.y, p.z], f.glow * this.glows.ring.w); this.glows.ring.touch(f.glow); this.lamp.move(f.lamp, p.x, p.y, p.z);
      f.trail.push(p, Math.min(1, (f.life - t) * 1.5)); const n = f.meteor ? 3 : 1; for (let i = 0; i < n; i++) if (Math.random() < dt * 60) { dir(d); const s = f.meteor ? 26 * f.size : 11; this.spark.add(now, rnd(.25, .9), p.x, p.y, p.z, v.x * .85 + d.x * s, v.y * .85 + d.y * s, v.z * .85 + d.z * s, f.meteor ? .16 * f.size : .03, 1.4, 9.8, .02, rnd(1, 1.4), f.meteor ? 70 : 90, 0, true); }
    }
    for (const f of this.fires.values()) this.burnOn(f, dt); this.beams.update(now, dt, this); this.cores.update(now, dt, this); this.edge.update(dt, this.reduceFlash);
    let flash = 0, sky = 0; for (const b of this.bolts) { if (b.on <= 0) continue; const t = now - b.t; if (t > 1.1) { b.on = 0; continue; } const s = t - .045, p = (s, r, d) => s < 0 ? 0 : (1 - Math.exp(-s * r)) * Math.exp(-s * d), i = b.far ? 1.5 * p(s, 9, 5) + .9 * p(s - .34, 12, 6) : 1.15 * p(s, 70, 7) + .4 * p(s - .17, 50, 8);   // comes up fast and dies slowly, once more a little: bright, but no flicker
      if (!b.far) { const p = this.engine.camera.position, d2 = (b.x - p.x) ** 2 + (b.z - p.z) ** 2; sky = Math.max(sky, i * b.on / (1 + d2 / 1.6e7)); b.dim = .42 + .58 * Math.min(1, d2 / 2.2e7);  /* a strike close by must not wipe out the view */ } if (i * b.on > flash) { flash = i * b.on; this.engine.clouds.u.uFlash.value.set(b.x, b.y, b.z, i * b.on * 5 * (b.far ? 1 : b.dim)); } } if (this.bolts.length && !flash) this.engine.clouds.u.uFlash.value.w = 0; this.glare_ = flash; this.engine.bolt = sky;
    if (this.shapes.length) { const k = Math.min(.93, flash * 2.6), on = k > .04; if (this.shade) this.shade.uniforms.uDark.value = k; for (const h of this.shapes) for (const m of h.L) m.visible = on && h.o.visible; }
  }

  late(cam) {
    const now = this.now, p = cam.position; if (this.first || this.dt <= 0) this.camVel.set(0, 0, 0); else { this.camVel.subVectors(p, this.prev).divideScalar(this.dt); if (this.camVel.lengthSq() > 25e6) this.camVel.set(0, 0, 0); } this.prev.copy(p); this.first = false; cam.getWorldDirection(this.uFwd.value);
    this.lamp.flush(now, p); this.lamp.cabin(cam, this.dt, this.reduceFlash); this.puffs.flush(now, p, this.wind); this.spark.flush(now); this.shots.flush(now); this.trails.flush(now); this.streams.flush(now); this.lines.flush(now); this.shields.flush(now); this.attached.fine.value = this.engine.q.lite ? .5 : phone ? .65 : 1; this.attached.flush(p, this.heat); this.weather.flush(p, now, this.wind); this.shards.flush(now); this.edge.flush(cam, this.camVel); { const keep = this.still.stale, n = this.still.n; this.still.stale = false; for (const c of this.charges) this.glowAt(c); this.still.flush(now); this.still.n = n; this.still.stale = keep; }
    this.glows.flush(now); this.beams.flush(); this.cores.flush(); this.heat.flush(now, cam);
    if (this.weather.rain.visible && !this.rainVel) this.weather.u.uVel.value.copy(this.camVel); if (this.weather.wisp.visible && !this.wispVel) this.weather.w.uVel.value.copy(this.camVel);
  }

  // ---- fire ------------------------------------------------------------------------------------
  explosion(pos, size = 1, vel = ZERO) {
    if (size >= 2.4) { const n = size > 5 ? 9 : 5, R = 12 * Math.pow(size, .85); this.burst(pos, size * .62, vel, 0); for (let i = 0; i < n; i++) { dir(d); q.copy(pos).addScaledVector(d, R * rnd(.35, 1)); this.burst(q, size * rnd(.22, .42), vel, rnd(.06, .16) * i * Math.pow(size, .35)); } return; }
    this.burst(pos, size, vel, 0);
  }
  burst(pos, size, vel, wait) {
    const now = this.now + wait, R = 12 * Math.pow(size, .85), T = 2.5 * Math.pow(size, .32), k = this.k, { x, y, z } = pos, vx = vel.x, vy = vel.y, vz = vel.z, P = this.puffs, small = size < .5, sp = Math.pow(size, .35);
    const F = this.glare(x, y, z, R * 2.4, now), N = this.near(x, y, z, R * 3.4, .42); if (F > .06) this.glows.add(now, GLOW.star, .10 + .03 * size, x, y, z, vx * .3, vy * .3, vz * .3, R * 1.6 * N, R * 3.4 * N, 1.3, 400 * F, 330 * F, 250 * F); this.glows.add(now, GLOW.soft, .26 * sp / (.4 + .6 * F), x, y, z, vx * .3, vy * .3, vz * .3, R * 3 * N, R * 5 * N, 2, 15 * (.15 + .85 * F), 7.5 * (.15 + .85 * F), 3 * (.15 + .85 * F));
    if (!small) this.glows.add(now, GLOW.shock, .42 * Math.pow(size, .5), x, y, z, vx * .2, vy * .2, vz * .2, R * .8, R * 9.5, 1, .55, 0, 0);
    this.heat.add(now, .5 * Math.pow(size, .4), x, y, z, R * 8, small ? .012 : .03); if (!small) this.heat.add(now + .25, T * 1.3, x, y + R * .8, z, R * 2.6, .010, 1);
    const I = 110 * R * R; this.lamp.add(now, .3, x, y, z, I * 6 * F, I * 4.8 * F, I * 3.4 * F, R * 2.2, 16, .004); this.lamp.add(now, T * .7, x, y, z, I, I * .38, I * .09, R * 2.4, 2.2 / T, .03, .25);

    const b = BALL; b.delay = wait; b.r = small ? .32 : SMOKE[0]; b.g = small ? .30 : SMOKE[1]; b.b = small ? .285 : SMOKE[2];
    const n = small ? 2 : Math.round((4 + size * 2) * k); for (let i = 0; i <= n; i++) {
      const c = i === 0, f = c ? .3 : rnd(.08, .62); dir(d); if (d.y < 0) d.y *= .5; const o = c ? 0 : R * rnd(.35, .8), s = R * (c ? 1.75 : rnd(.75, 1.3)); b.life = T * (c ? 1.35 : rnd(.85, 1.35)); b.s0 = s * (c ? .7 : .55); b.s1 = s * 1.18; b.rot = rnd(-.7, .7); b.spin = rnd(-.12, .12); b.f0 = c ? 1 : rnd(0, 5); b.heat = c ? 1.03 : rnd(.9, 1.05); b.delay = wait + (c ? 0 : rnd(0, .09) * sp); b.drag = rnd(1.4, 2.4);
      const v = c ? 0 : R * rnd(1.2, 2.6); P.add(this.now, x + d.x * o, y + d.y * o, z + d.z * o, vx * f + d.x * v, vy * f + d.y * v, vz * f + d.z * v, b);
    }
    const a = PALL, m = small ? 1 : Math.round((4 + size * 2) * k); for (let i = 0; i < m; i++) { dir(d); const o = R * rnd(.2, .9), f = rnd(.15, .55), g = rnd(.75, 1.25) * (small ? 1.7 : 1); a.r = .042 * g; a.g = .039 * g; a.b = .037 * g; a.delay = wait + rnd(.5, 1.3) * sp; a.life = rnd(6, 12) * (small ? .35 : 1) * sp; a.s0 = R * rnd(.5, .8); a.s1 = R * rnd(1.5, 2.5); a.rot = rnd(6.28); a.spin = rnd(-.15, .15); a.dens = rnd(1, 1.9); a.rise = rnd(1, 3.5); const v = R * rnd(.5, 1.2); P.add(this.now, x + d.x * o, y + d.y * o, z + d.z * o, vx * f + d.x * v, vy * f + d.y * v, vz * f + d.z * v, a); }

    const ns = Math.round((small ? 34 : 64 + 40 * size) * k); for (let i = 0; i < ns; i++) { dir(d); const v = rnd(30, 190) * sp, f = rnd(.3, .9); this.spark.add(now, rnd(.35, 1.9) * sp, x, y, z, d.x * v + vx * f, d.y * v + vy * f + 12, d.z * v + vz * f, rnd(.015, .045) * (small ? .7 : 1.2), rnd(.8, 2.2), 9.8, rnd(.02, .045), rnd(.85, 1.4), 80, 0, true); }
    const nt = small ? 3 : Math.round((13 + 7 * size) * k); for (let i = 0; i < nt; i++) {
      dir(d); d.y = d.y * .8 + .25; const v = rnd(38, 120) * sp, f = rnd(.35, .8), fl = rnd(.7, 2.1) * (small ? .5 : 1), dg = rnd(.55, 1.3), g = rnd(.16, .34), wx = d.x * v + vx * f, wy = d.y * v + vy * f, wz = d.z * v + vz * f; const px = x + d.x * R * .3, py = y + d.y * R * .3, pz = z + d.z * R * .3;
      this.streams.add(now, px, py, pz, wx, wy, wz, fl, dg, 9.8, rnd(.9, 1.7), rnd(.5, 1.25) * sp, g * .6, g * .57, g * .54, 1.2, 1, rnd(.25, .6), rnd(2.5, 5.5)); this.spark.add(now, fl, px, py, pz, wx, wy, wz, rnd(.04, .08) * sp, dg, 9.8, .028, 1.3, 90, 0, true);
    }
    const nf = small ? 3 : Math.round((10 + 8 * size) * k); for (let i = 0; i < nf; i++) { dir(d); const v = rnd(15, 85) * sp, f = rnd(.5, .95); this.shards.add(now, rnd(2.5, 6), x + d.x, y + d.y, z + d.z, d.x * v + vx * f, d.y * v + vy * f + 8, d.z * v + vz * f, rnd(.12, .75) * (small ? .4 : 1), rnd(.12, .5), rnd(3, 16)); }
  }
  // Bright flashes that fill much of the view stay at three per second at most; with `reduceFlash` they become a soft
  // tint. Returns how much of the full flash is allowed. r: radius of the glow.
  glare(x, y, z, r, now) {
    const c = this.engine.camera.position, dx = x - c.x, dy = y - c.y, dz = z - c.z, big = r / Math.sqrt(dx * dx + dy * dy + dz * dz + 1) > .22; if (!big) return this.reduceFlash ? .25 : 1; if (this.reduceFlash) return .05;
    const L = this.flashes; if (now - L[0] < 1 && now >= L[0]) return .05; L[0] = L[1]; L[1] = L[2]; L[2] = now; return 1;
  }
  // Close to the camera a flash may fill this much of the view and no more: r is its radius, k the share of the distance it may reach.
  near(x, y, z, r, k) { const c = this.engine.camera.position; return Math.min(1, k * Math.hypot(x - c.x, y - c.y, z - c.z) / r); }
  // A missile lights its motor beside the jet: a short yellow lick that lights the wing and blinds nobody.
  ignite(pos, vel) { const { x, y, z } = pos, n = this.now; this.glows.add(n, GLOW.star, .07, x, y, z, vel.x, vel.y, vel.z, .4, 1.3, 1, 120, 84, 44); this.glows.add(n, GLOW.soft, .14, x, y, z, vel.x, vel.y, vel.z, .8, 1.7, 1.5, 9, 5, 2); this.lamp.add(n, .18, x, y, z, 1500, 950, 420, .8, 14, .004); }
  flash(pos, power = 1) { const { x, y, z } = pos, r = 5 * Math.sqrt(power) * this.near(x, y, z, 11 * Math.sqrt(power), .4), F = this.glare(x, y, z, r * 2, this.now), k = F * power; if (F > .06) this.glows.add(this.now, GLOW.star, .09, x, y, z, 0, 0, 0, r, r * 2.2, 1.2, 380 * F, 340 * F, 290 * F); this.glows.add(this.now, GLOW.soft, .25, x, y, z, 0, 0, 0, r * 3, r * 5, 2, 20 * F + 1, 15 * F + .8, 10 * F + .5); this.lamp.add(this.now, .25, x, y, z, 26000 * k, 22000 * k, 17000 * k, r * .5, 14, .004); }
  sparks(pos, dr, n = 12) { for (let i = 0; i < n; i++) { dir(d); const v = rnd(12, 95), s = rnd(.2, .9); this.spark.add(this.now, rnd(.12, .7), pos.x, pos.y, pos.z, (dr.x + d.x * s) * v, (dr.y + d.y * s) * v, (dr.z + d.z * s) * v, rnd(.012, .035), rnd(1.5, 4), 9.8, .016, rnd(.9, 1.4), 120, 0, true); } this.glows.add(this.now, GLOW.star, .05, pos.x, pos.y, pos.z, 0, 0, 0, .5, 1.3, 1, 240, 190, 120); this.lamp.add(this.now, .1, pos.x, pos.y, pos.z, 420, 280, 130, .6, 20, .004); }

  // ---- smoke, dust, water ------------------------------------------------------------------------
  smoke(pos, vel = ZERO, size = 1, dark = .5) { const w = WHIFF, c = .86 - .78 * dark; w.life = rnd(1.6, 3.2) * Math.sqrt(size); w.s0 = size * .5; w.s1 = size * 2.4; w.rot = rnd(6.28); w.spin = rnd(-.4, .4); w.r = c; w.g = c * .985; w.b = c * .97; this.puffs.add(this.now, pos.x, pos.y, pos.z, vel.x, vel.y, vel.z, w); }
  // Loose balls of smoke inside a missile trail: they give it body when it is seen end-on, where a ribbon has none.
  wad(x, y, z, X, Y, Z, k) { const w = WAD; w.life = rnd(4, 7); w.s0 = rnd(.7, 1.1); w.s1 = rnd(3.4, 5.4); w.rot = rnd(6.28); w.spin = rnd(-.2, .2); w.dens = rnd(.45, .8) * k; this.puffs.add(this.now, x + rnd(-.4, .4), y + rnd(-.4, .4), z + rnd(-.4, .4), X, Y, Z, w); }
  flame(pos, vel = ZERO, size = 1) { const w = FLAME; w.life = rnd(.7, 1.3) * Math.sqrt(size); w.s0 = size * .7; w.s1 = size * 2.6; w.rot = rnd(6.28); w.f0 = rnd(8, 16); this.puffs.add(this.now, pos.x, pos.y, pos.z, vel.x, vel.y, vel.z, w); }
  dust(pos, size = 1) {
    if (size < .8) { const D = DIRT; for (let i = 0; i < 2; i++) { D.delay = 0; D.life = rnd(.9, 1.8); D.s0 = size; D.s1 = rnd(3.5, 6) * size; D.rot = rnd(6.28); D.spin = 0; D.r = .24; D.g = .195; D.b = .15; D.dens = .9; D.rise = .5; this.puffs.add(this.now, pos.x, pos.y + size, pos.z, rnd(-4, 4), rnd(6, 16), rnd(-4, 4), D); } this.toss(pos, 2, size, .17, .135, .10); return; }
    // Earth goes up like water does, then the dust it leaves behind rolls outwards and hangs.
    const D = DIRT, w = COLUMN, { x, y, z } = pos, n = Math.round((10 + size * 3) * this.k), q = Math.sqrt(size); w.r = .17; w.g = .135; w.b = .10; w.wander = .3; for (let i = 0; i < 3; i++) { const s = size * (i ? rnd(4, 6.5) : 8.5); w.life = rnd(2, 2.6) * q * (i ? .8 : 1); w.s0 = s * .95; w.s1 = s * 1.1; w.delay = i * .04; this.puffs.add(this.now, x + (i ? rnd(-1.6, 1.6) * size : 0), y - .3, z + (i ? rnd(-1.6, 1.6) * size : 0), 0, 0, 0, w); } w.r = .93; w.g = .95; w.b = .97; w.wander = 0;
    for (let i = 0; i < n; i++) { const a = i / n * 6.283 + rnd(-.3, .3), v = rnd(5, 15) * q, c = Math.cos(a), s = Math.sin(a), g = rnd(.8, 1.2), f = i & 1; D.sheet = f ? 0 : 1; D.f0 = f ? 26 : 4; D.delay = rnd(0, .12); D.life = rnd(4, 8) * q; D.s0 = rnd(1.8, 2.6) * size; D.s1 = rnd(6, 10) * size; D.rot = f ? rnd(-.6, .6) : rnd(6.28); D.spin = -c * .15; D.r = .24 * g; D.g = .195 * g; D.b = .15 * g; D.dens = rnd(.9, 1.5); D.rise = rnd(.2, .9); this.puffs.add(this.now, x + c * size, y + size * 1.1, z + s * size, c * v, rnd(1, 5), s * v, D); }
    for (let i = 0; i < 6; i++) { D.sheet = i & 1; D.f0 = i & 1 ? 8 : 28; D.delay = rnd(.15, .6); D.life = rnd(4, 8) * q; D.s0 = 2.2 * size; D.s1 = rnd(6, 10) * size; D.rot = rnd(-.6, .6); D.rise = rnd(.5, 1.6); D.dens = rnd(.7, 1.2); this.puffs.add(this.now, x + rnd(-1.5, 1.5) * size, y + size * rnd(1, 7), z + rnd(-1.5, 1.5) * size, rnd(-3, 3), rnd(4, 12) * q, rnd(-3, 3), D); } D.sheet = 1; D.f0 = 2;
    const m = Math.round((12 + 7 * size) * this.k); for (let i = 0; i < m; i++) { const a = rnd(6.283), u = rnd(.35, 1), v = rnd(18, 48) * q, h = Math.sqrt(1 - u * u); this.streams.add(this.now, x, y + .5, z, Math.cos(a) * h * v, u * v, Math.sin(a) * h * v, rnd(1.1, 2.4), .8, 13, 1.1, rnd(.25, .65) * q, .17, .135, .10, 0, .95, .5, 1.8); }
  }
  // A few clods or drops on their own arcs.
  toss(pos, n, size, r, g, b) { for (let i = 0; i < n; i++) { const a = rnd(6.283), v = rnd(12, 26) * Math.sqrt(size); this.streams.add(this.now, pos.x, pos.y, pos.z, Math.cos(a) * v * .4, v, Math.sin(a) * v * .4, rnd(.6, 1.2), .7, 10, .5, rnd(.15, .3) * size, r, g, b, 0, .8, .4, .6); } }
  splash(pos, size = 1) {
    if (size < .8) { const w = COLUMN, s = size * rnd(6, 10); w.delay = 0; w.life = rnd(1.1, 1.7); w.s0 = s * .96; w.s1 = s * 1.05; this.puffs.add(this.now, pos.x, pos.y - .2, pos.z, 0, 0, 0, w); this.toss(pos, 1, size, .92, .95, .97); return; }
    const w = COLUMN, { x, z } = pos, y = pos.y; for (let i = 0; i < 3; i++) { const s = size * (i ? rnd(6, 10) : 13); w.life = rnd(2.6, 3.3) * Math.sqrt(size) * (i ? .8 : 1); w.s0 = s * .96; w.s1 = s * 1.06; w.delay = i * .05; this.puffs.add(this.now, x + (i ? rnd(-1.6, 1.6) * size : 0), y - .2, z + (i ? rnd(-1.6, 1.6) * size : 0), 0, 0, 0, w); }
    const m = MIST, n = Math.round((8 + size * 3) * this.k); for (let i = 0; i < n; i++) { const a = i / n * 6.283 + rnd(-.3, .3), c = Math.cos(a), s = Math.sin(a), v = rnd(5, 13) * Math.sqrt(size); m.delay = rnd(.05, .5); m.life = rnd(2.2, 4.4) * Math.sqrt(size); m.s0 = 1.7 * size; m.s1 = rnd(5, 8.5) * size; m.rot = rnd(6.28); m.dens = rnd(.45, .8); m.rise = -.3; this.puffs.add(this.now, x + c * size * 1.5, y + size, z + s * size * 1.5, c * v, rnd(1, 6), s * v, m); }
    for (let i = 0; i < 5; i++) { m.delay = rnd(.4, 1.2); m.life = rnd(2.5, 4.5); m.s0 = 2.5 * size; m.s1 = rnd(6, 9) * size; m.dens = .4; m.rot = rnd(6.28); this.puffs.add(this.now, x + rnd(-1, 1) * size, y + rnd(5, 14) * size, z + rnd(-1, 1) * size, rnd(-2, 2), rnd(-2, 2), rnd(-2, 2), m); }
    const k = Math.round((12 + 8 * size) * this.k); for (let i = 0; i < k; i++) { const a = rnd(6.283), u = rnd(.5, 1), v = rnd(12, 30) * Math.sqrt(size), h = Math.sqrt(1 - u * u); this.streams.add(this.now, x, y, z, Math.cos(a) * h * v, u * v, Math.sin(a) * h * v, rnd(1.4, 2.6), .5, 9.8, .8, rnd(.10, .30) * size, .92, .95, .97, 0, .75, .35, .8); }
  }

  // ---- guns and decoys ---------------------------------------------------------------------------
  // Follows a shell that slows by `drag` (1/m, as in weapons.js) and falls by `gravity`.
  tracer(pos, vel, kind = 0, drag = 0, gravity = 9.81) {
    if (kind === 2 || kind === 'nova') return this.shots.add(this.now, 2.2, pos.x, pos.y, pos.z, vel.x, vel.y, vel.z, .14, 0, 0, .018, 34, 112, 350, 2);
    if (kind === 3) return this.shots.add(this.now, 2.2, pos.x, pos.y, pos.z, vel.x, vel.y, vel.z, .85, 0, 0, .04, 120, 9, 3, 2);          // theirs, thick enough to be seen coming and flown around
    const e = kind === 1; return this.shots.add(this.now, 2.2, pos.x, pos.y, pos.z, vel.x, vel.y, vel.z, e ? .085 : .06, drag * vel.length() * .82, gravity, .024, e ? 230 : 96, e ? 16 : 118, e ? 9 : 165, 0);
  }
  // A single energy bolt on its way from one point to another; nothing to look after.
  bolt(from, to, colour = 0x3f8cff) { C.set(colour); d.subVectors(to, from); const l = d.length() || 1, v = 2400, k = 330 / Math.max(C.r, C.g, C.b, .01); d.multiplyScalar(v / l); return this.shots.add(this.now, Math.min(2.2, l / v), from.x, from.y, from.z, d.x, d.y, d.z, .16, 0, 0, .014, C.r * k, C.g * k, C.b * k, 2); }
  // The charged shot: a rod of light through everything between a and b, hoops of shocked air, and an afterglow that unravels.
  lance(a, b, power = 1) {
    power = Math.max(.15, power);
    const n = this.now, w = 1.1 * Math.sqrt(power), L = a.distanceTo(b), F = this.reduceFlash ? .35 : 1; e.subVectors(b, a).normalize(); this.lines.add(n, 1.15, a.x, a.y, a.z, b.x, b.y, b.z, w, 70 * F, 150 * F, 340 * F, 2);
    for (let i = 0; i < 7; i++) { const k = 55 + i * i * 22; if (k > L) break; q.copy(a).addScaledVector(e, k); this.glows.add(n + i * .012, GLOW.hoop, .38 + i * .03, q.x, q.y, q.z, 0, 0, 0, w, w * (4.5 + i), 1.8, 8, 19, 42, Math.random(), e.x, e.y, e.z); }
    this.heat.add(n, .6, b.x, b.y, b.z, 60 * w, .03); const g = this.glare(a.x, a.y, a.z, 9 * w, n) * F; this.glows.add(n, GLOW.star, .10, a.x, a.y, a.z, this.camVel.x, this.camVel.y, this.camVel.z, 2.2 * w, 4.5 * w, 1.4, 150 * g, 210 * g, 380 * g); this.glows.add(n, GLOW.star, .22, b.x, b.y, b.z, 0, 0, 0, 9 * w, 20 * w, 1.6, 130 * F, 200 * F, 380 * F); this.glows.add(n, GLOW.hoop, .45, b.x, b.y, b.z, 0, 0, 0, w, 26 * w, 1.4, 20, 44, 95, Math.random(), e.x, e.y, e.z);
    for (let i = 0; i < 3; i++) { q.copy(a).addScaledVector(e, Math.min(L, 40 + i * i * 260)); this.lamp.add(n, .5, q.x, q.y, q.z, 22000 * power * F, 48000 * power * F, 105000 * power * F, 14, 8, .004); } this.glitter(b, 46 * power, 95, .35, .7, 1);
  }
  // Coloured sparks that hang and fall, like fireworks.
  glitter(p, n, speed, r, g, b, wait = 0) { n = Math.round(n * this.k); for (let i = 0; i < n; i++) { dir(d); const v = speed * rnd(.35, 1), w = Math.random() < .25 ? 1 : 0, L = 170; this.spark.add(this.now + wait, rnd(.7, 1.9), p.x, p.y, p.z, d.x * v, d.y * v, d.z * v, rnd(.05, .12), rnd(1.6, 2.8), 9.8, rnd(.02, .035), L * (w ? 1 : r), L * (w ? .92 : g), L * (w ? .8 : b), 3); } }
  // Energy jumping from one enemy to the next, a small firework at each. `step`: seconds between jumps. Returns how long it takes.
  chain(points, step = .06) {
    const n = points.length; for (let i = 0; i < n; i++) {
      const p = points[i], t = this.now + i * step, h = i % 3; if (i) { this.lines.arc(t - step * .6, points[i - 1], p, .55, 90, 170, 340); }
      const R = h === 0 ? .35 : h === 1 ? 1 : .55, G = h === 0 ? .7 : h === 1 ? .62 : .45, B = h === 0 ? 1 : h === 1 ? .22 : 1; const F = this.glare(p.x, p.y, p.z, 12, t); if (F > .06) this.glows.add(t, GLOW.star, .13, p.x, p.y, p.z, 0, 0, 0, 5, 12, 1.3, 120 * F, 190 * F, 330 * F); this.glows.add(t, GLOW.ring, .42, p.x, p.y, p.z, 0, 0, 0, 1, 20, 1.5, 18, 40, 88); this.lamp.add(t, .35, p.x, p.y, p.z, 14000, 26000, 52000, 7, 9, .004); this.glitter(p, n > 10 ? 26 : 40, rnd(60, 105), R, G, B, i * step);
    } return n * step;
  }
  killTracer(i) { this.shots.kill(i); }
  // For shots that turn: call each frame with where the shot is now and how it moves.
  steerTracer(i, pos, vel) { this.shots.steer(i, this.now, pos, vel); }
  muzzle(pos, dr, vel, kind = 0) {
    const c = this.engine.camera.position, v = vel || (pos.distanceToSquared(c) < 2500 ? this.camVel : ZERO), { x, y, z } = pos, n = this.now, s = rnd(.8, 1.25) * (this.reduceFlash ? .6 : 1), m = this.reduceFlash ? .2 : 1;
    if (kind === 2 || kind === 'nova') { this.glows.add(n, GLOW.muzzle, .045, x, y, z, v.x, v.y, v.z, 1.1 * s, 1.8 * s, .8, 30 * m, 75 * m, 170 * m, Math.random(), dr.x, dr.y, dr.z); this.lamp.add(n, .06, x, y, z, 90, 210, 460, .5, 18, .002); return; }
    this.glows.add(n, GLOW.muzzle, .034, x, y, z, v.x, v.y, v.z, 1.0 * s, 1.35 * s, .6, 90 * m, 47 * m, 17 * m, Math.random(), dr.x, dr.y, dr.z); this.glows.add(n, GLOW.soft, .036, x, y, z, v.x, v.y, v.z, .7, 1, 1, 7 * m, 3.4 * m, 1.2 * m); this.lamp.add(n, .05, x, y, z, 260, 150, 60, .5, 20, .002);
    if (Math.random() < .5) { const w = WHIFF; w.life = rnd(.3, .6); w.s0 = .15; w.s1 = 1.1; w.rot = rnd(6.28); w.r = w.g = w.b = .6; w.dens = .12; this.puffs.add(n, x, y, z, v.x * .8 + dr.x * 20, v.y * .8 + dr.y * 20, v.z * .8 + dr.z * 20, w); w.dens = .8; }
  }
  flare(pos, vel) { return this.burn(pos, vel, false, 1, 4.2); }
  meteor(pos, vel, size = 1, life = 8) { return this.burn(pos, vel, true, size, life); }
  burn(pos, vel, meteor, size, life) {
    const f = this.flares[this.fi]; this.fi = (this.fi + 1) % FLARES; if (f.alive) f.trail.end(); f.alive = true; f.pos.copy(pos); f.vel.copy(vel); f.born = this.now; f.life = life; f.meteor = meteor; f.size = size; const { x, y, z } = pos;
    f.glow = meteor ? this.glows.add(this.now, GLOW.hot, life, x, y, z, 0, 0, 0, 16 * size, 16 * size, .3, 260, 120, 42) : this.glows.add(this.now, GLOW.hot, life, x, y, z, 0, 0, 0, 5.5, 5.5, .35, 330, 285, 235); f.lamp = meteor ? this.lamp.add(this.now, life, x, y, z, 90000 * size, 38000 * size, 11000 * size, 6 * size, 0, .1, .3) : this.lamp.add(this.now, life, x, y, z, 5200, 4400, 3500, 1.2, 0, .05, .3);
    f.trail = this.trail(meteor ? 'meteor' : 'flare'); f.trail.push(pos, 1); return f;
  }

  // ---- attached and continuous -------------------------------------------------------------------
  trail(kind = 'missile') { return this.trails.open_(kind); }
  plume(parent, positions, radius = .45) { return this.attached.plume(parent, positions, radius); }
  cone(parent, size = 10) { return this.attached.cone(parent, size); }
  vapour(parent, spans) { return this.attached.vapour(parent, spans); }

  // ---- things that last -----------------------------------------------------------------------------
  // A building on fire: flames at its foot and a tall column of smoke leaning with the wind. `old`: seconds it has burned already.
  fire(id, pos, size = 1, old = 0) {
    let f = this.fires.get(id); if (!f) { f = { pos: new THREE.Vector3(), size, a: 0, b: 0, lamp: -1, until: 0 }; this.fires.set(id, f); f.pos.copy(pos); f.size = size; for (let t = Math.min(old, 34); t > .4; t -= .5) this.column(f, -t); } else { f.pos.copy(pos); f.size = size; }
  }
  fireOff(id) { const f = this.fires.get(id); if (!f) return; if (f.lamp >= 0) this.lamp.f[f.lamp * 12 + 7] = .001; this.fires.delete(id); }
  column(f, wait) { const w = STACK, s = f.size; w.delay = wait; w.life = rnd(24, 34); w.s0 = rnd(3, 5) * s; w.s1 = rnd(34, 52) * s; w.rot = rnd(6.28); w.spin = rnd(-.05, .05); w.sheet = Math.random() < .5 ? 0 : 1; w.f0 = w.sheet ? 6 : 34; w.rise = rnd(9, 13) * Math.sqrt(s); const g = rnd(.8, 1.25); w.r = .055 * g; w.g = .050 * g; w.b = .048 * g; this.puffs.add(this.now, f.pos.x + rnd(-3, 3) * s, f.pos.y + 5 * s, f.pos.z + rnd(-3, 3) * s, 0, 4, 0, w); }
  burnOn(f, dt) {
    const c = this.engine.camera.position, D = f.pos.distanceTo(c), far = D > 9000 ? .5 : 1, s = f.size; f.a += dt * 2 * far * this.k; while (f.a > 1) { f.a--; this.column(f, 0); }
    f.b += dt * (D < 4000 ? 7 : 3); while (f.b > 1) { f.b--; const w = BLAZE; w.life = rnd(.9, 1.7); w.s0 = rnd(1.6, 2.8) * s; w.s1 = rnd(4, 7.5) * s; w.rot = rnd(-.5, .5); w.f0 = rnd(9, 20); w.rise = rnd(5, 9) * Math.sqrt(s); this.puffs.add(this.now, f.pos.x + rnd(-4, 4) * s, f.pos.y + rnd(0, 2) * s, f.pos.z + rnd(-4, 4) * s, 0, 3, 0, w); if (D < 2500 && Math.random() < .5) { dir(d); this.spark.add(this.now, rnd(1, 2.6), f.pos.x + d.x * 4 * s, f.pos.y + 3 * s, f.pos.z + d.z * 4 * s, d.x * 6, rnd(9, 22), d.z * 6, rnd(.04, .09), .5, -1.5, .03, rnd(.8, 1.2), 60, 0, 1); } }
    if (this.now > f.until) { f.until = this.now + 20; if (f.lamp >= 0) this.lamp.f[f.lamp * 12 + 7] = 0; const I = 9000 * s * s; f.lamp = this.lamp.add(this.now, 21, f.pos.x, f.pos.y + 7 * s, f.pos.z, I, I * .38, I * .08, 9 * s, 0, .01, .35); }
  }
  // A steady glow, stated anew every frame. For anything that burns or hums for longer than a flash.
  shine(p, radius, r, g, b, kind = 'hot') { this.still.put(this.now, GLOW[kind], p.x, p.y, p.z, radius, r, g, b); }
  // Your own geometry as light in this layer, tested against the scene's depth. Returns an InstancedMesh, already added.
  lightMesh(geometry, count) { const m = glowMesh(this.shared, geometry, count); this.engine.fx.add(m); return m; }
  // Shows an aircraft as a dark shape whenever lightning lights the cloud around it. Returns { off() }.
  silhouette(o) {
    const mat = this.shade ||= shadeMaterial(this.shared), L = []; o.traverse(c => { if (!c.isMesh || c.material.transparent) return; const m = new THREE.Mesh(c.geometry, mat); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.frustumCulled = false; m.renderOrder = 4; m.visible = false; m.onBeforeRender = () => m.matrixWorld.copy(c.matrixWorld); this.engine.fx.add(m); L.push(m); });
    const h = { L, o, off: () => { for (const m of L) m.removeFromParent(); const i = this.shapes.indexOf(h); if (i >= 0) this.shapes.splice(i, 1); } }; this.shapes.push(h); return h;
  }
  // Pick-ups. kind: 'repair' green, 'missiles' amber, 'nova' blue. Call again to move one.
  core(id, pos, kind = 'nova') { this.cores.set(id, pos, kind, this.now); }
  coreOff(id, taken = true) { const c = this.cores.off(id); if (!c || !taken) return; const p = c.pos, k = c.col; this.glows.add(this.now, GLOW.ring, .5, p.x, p.y, p.z, this.camVel.x * .8, this.camVel.y * .8, this.camVel.z * .8, 2, 30, 1.4, k[0] * 40, k[1] * 40, k[2] * 40); this.glows.add(this.now, GLOW.star, .16, p.x, p.y, p.z, 0, 0, 0, 6, 14, 1.5, k[0] * 160, k[1] * 160, k[2] * 160); this.glitter(p, 44, 70, k[0], k[1], k[2]); }
  // The Nova drive is on: light at the edge of the view and lines of speed. The middle of the picture stays clear.
  novaOn(on) { this.edge.on = !!on; if (on) this.edge.kick = this.reduceFlash ? .15 : 1; }
  // Full boost, 0..1: lines of air at the edge of the view.
  rush(k) { this.edge.rush = k; }
  // Energy gathering at the muzzles while the blaster charges. set(0..1) each frame.
  charge(parent, positions) { const c = { parent, pos: positions.map(p => p.clone()), a: 0, slots: positions.map(() => -1), set(a) { this.a = a; }, dispose: () => { const i = this.charges.indexOf(c); if (i >= 0) this.charges.splice(i, 1); } }; this.charges.push(c); return c; }
  glowAt(c) {
    if (c.a < .01) return; const n = this.now, a = c.a, f = .85 + .15 * Math.sin(n * 60), L = (30 + 330 * a * a) * f, r = .4 + 1.1 * a; for (let i = 0; i < c.pos.length; i++) { q.copy(c.pos[i]).applyMatrix4(c.parent.matrixWorld); this.still.put(n, GLOW.hot, q.x, q.y, q.z, r * 1.5, L * .22, L * .55, L * 1.15); if (i === 0 && this.lit_ !== n) { this.lit_ = n; this.lamp.add(n, .03, q.x, q.y, q.z, 500 * a, 1300 * a, 3000 * a, .8, 0, .0001); }
      if (Math.random() < a * .9) { dir(d); const R = rnd(2, 5); this.spark.add(n, .16, q.x + d.x * R, q.y + d.y * R, q.z + d.z * R, this.camVel.x - d.x * R * 6, this.camVel.y - d.y * R * 6, this.camVel.z - d.z * R * 6, .025, 0, 0, .03, 40, 110, 260, 3); } }
  }

  // ---- energy --------------------------------------------------------------------------------------
  // beam(id, from, to, {radius, color, power}): a huge standing beam, kilometres long; call again to move or change it.
  // beam(a, b, width, colour, life): a short shot between two points.
  beam(a, b, width = 1, colour = 0xff3010, life = .25) {
    if (!a.isVector3) return this.beams.set(a, b, width, typeof colour === 'object' && !colour.isColor ? colour : {}, this.now); C.set(colour); const i = this.lines.add(this.now, life, a.x, a.y, a.z, b.x, b.y, b.z, width, C.r * 70, C.g * 70, C.b * 70); this.glows.add(this.now, GLOW.hot, life, b.x, b.y, b.z, 0, 0, 0, width * 6, width * 7, .8, C.r * 90 + 14, C.g * 90 + 14, C.b * 90 + 14); this.lamp.add(this.now, life, b.x, b.y, b.z, C.r * 5200 * width, C.g * 5200 * width, C.b * 5200 * width, width * 3, 0, .01, .3); return i; }
  beamOff(id) { this.beams.off(id, this.now); }
  moveBeam(i, a, b) { this.lines.move(i, a, b); }
  ring(pos, radius = 10, colour = 0x40a0ff, life = .6) { C.set(colour); this.glows.add(this.now, GLOW.ring, life, pos.x, pos.y, pos.z, 0, 0, 0, radius * .06, radius * 1.08, 1.4, C.r * 60, C.g * 60, C.b * 60); }
  // A hit on a spherical shield: `point` is where it struck.
  shieldHit(centre, radius, point, colour = 0x30b0ff, power = 1, vel = null) { C.set(colour); d.subVectors(point, centre).normalize(); this.shields.add(this.now, .75, centre, radius, d.x, d.y, d.z, C.r * 22, C.g * 22, C.b * 22, power, Math.min(2, .5 + .5 * power), vel); this.lamp.add(this.now, .3, point.x, point.y, point.z, C.r * 30000 * power, C.g * 30000 * power, C.b * 30000 * power, 4, 9, .004); }
  lightning(a, b, power = 1) {
    this.lines.bolt(this.now, a, b, 2.2 * power); q.addVectors(a, b).multiplyScalar(.5); const t = this.now + .045, { x, y, z } = q, F = this.reduceFlash ? .12 : now3(this.flashes, t); power *= F; this.lamp.add(t, .55, x, y, z, 3.2e6 * power, 3.7e6 * power, 4.8e6 * power, 260, 7, .02);
    let s = null; for (const k of this.bolts) if (k.on <= 0) { s = k; break; } if (!s) this.bolts.push(s = { on: 0, t: 0, x: 0, y: 0, z: 0 }); s.on = power; s.far = false; s.t = this.now; s.x = a.x; s.y = Math.max(a.y, b.y); s.z = a.z;
  }

  // A flash deep inside a far cloud: no bolt to be seen, the cloud glows up from within.
  sheet(x, y, z, power = 1) { if (this.reduceFlash) power *= .3; let s = null; for (const k of this.bolts) if (k.on <= 0) { s = k; break; } if (!s) this.bolts.push(s = {}); s.on = power; s.far = true; s.t = this.now; s.x = x; s.y = y; s.z = z; }

  // ---- weather around the aircraft ----------------------------------------------------------------
  rain(amount, velocity) { this.rainVel = !!velocity; this.weather.setRain(amount, velocity, this.camVel); }
  // `auto`: show them only while the camera really is inside cloud; the shader finds that out by itself.
  wisps(amount, velocity, auto = false) { this.wispVel = !!velocity; this.weather.setWisps(amount, velocity, this.camVel, auto); }

  clear() { for (const s of [this.puffs, this.spark, this.shots, this.glows, this.trails, this.streams, this.lines, this.shields, this.shards, this.lamp, this.still]) s.clear(); for (const f of this.flares) f.alive = false; this.bolts.length = 0; this.flashes.fill(-9); this.fires.clear(); this.beams.clear(); this.cores.clear(); this.novaOn(false); this.edge.level = this.edge.rush = 0; this.heat.clear(); this.engine.clouds.u.uFlash.value.w = 0; this.engine.bolt = 0; this.rain(0); this.wisps(0); }
}
