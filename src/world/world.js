import * as THREE from 'three';
import { U } from '../engine/gpu.js';
import { City } from './city.js';
import { WEATHER, TONE } from '../game/weather.js';

const BASE = new URL('../../assets/', import.meta.url).href;
export const REGIONS = { spine: { x: 0, z: 0 }, sydney: { x: -44000, z: 0, city: true }, melbourne: { x: 0, z: 44000, city: true }, sanfrancisco: { x: 44000, z: 0, city: true }, newyork: { x: 0, z: -44000, city: true } };

export class World {
  constructor(engine) {
    this.e = engine; this.t = engine.terrain; this.city = new City(engine); engine.city = this.city; this.regions = REGIONS; this.slot = [null, null]; this.ready = new Map(); this.marks = null; this.collide = []; this.tells = new Map(); this.want = this.fall = this.damp = this.pour = this.hold = 0;
    this.w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); this.wait = new Map(); this.n = 0; this.w.onmessage = ({ data }) => { const p = this.wait.get(data.id); if (data.step) return p[2](data.step); this.wait.delete(data.id); data.error ? p[1](new Error(data.error)) : p[0](data); };
    this.w.onerror = (e) => { for (const p of this.wait.values()) p[1](new Error('World worker: ' + (e.message || 'failed to start'))); this.wait.clear(); };
  }
  // One download per region, however many wait for it. tell(0..1): the share that is here, by weight.
  fetch(name, tell) {
    if (tell) this.tells.set(name, tell); if (this.ready.has(name)) return this.ready.get(name); const g = REGIONS[name], say = k => this.tells.get(name)?.(k), own = g.city ? .3 : 0;
    const p = (async () => { let marks = null; if (g.city) try { marks = await (await import('./landmarks.js')).loadLandmarks(name, (got, of) => say(own * Math.min(1, got / (of || 1.2e6)))); } catch (e) { console.info('No landmarks for', name, e.message); }
      const d = await new Promise((a, b) => { const id = ++this.n; this.wait.set(id, [a, b, k => say(own + (1 - own) * k)]); this.w.postMessage({ id, base: BASE, name, city: !!g.city, mapSize: this.e.q.cityMap || 4096, cars: this.e.q.cars || 16000, bridges: marks?.userData.bridges || [] }); }); d.marks = marks; say(1); return d; })().finally(() => this.tells.delete(name));
    this.ready.set(name, p); p.catch(() => this.ready.delete(name)); return p;
  }
  // Put a region into one of the two resident slots.
  async place_(name, slot) {
    const d = await this.fetch(name), g = REGIONS[name], old = this.slot[slot]; if (old && old !== name) this.ready.delete(old);
    this.t.setRegion(slot, g.x, g.z, d, !!g.city); this.slot[slot] = name;
    if (g.city) { this.city.set(d, g.x, g.z); const [red, green, streets] = TONE[name].ground; this.t.material.uniforms.uSuburb.value.set(red, green, streets, 0); this.city.material.uniforms.uTone.value.set(...TONE[name].walls); U.uCityGlow.value.set(g.x, g.z, 9500, U.uCityGlow.value.w); if (this.marks) this.city.scene.remove(this.marks); this.marks = d.marks; this.t.clearings((d.marks?.userData.sites || []).map(s => ({ x: s.x + g.x, z: s.z + g.z, r: s.r }))); this.collide = []; if (d.marks) { d.marks.position.set(g.x, 0, g.z); d.marks.updateMatrixWorld(true); this.city.scene.add(d.marks); this.collide = (d.marks.userData.collide || []).map(b => ({ ...b, x: b.x + g.x, z: b.z + g.z, c: Math.cos(b.yaw || 0), s: Math.sin(b.yaw || 0), r: Math.hypot(b.hx, b.hz) + 4 })); } this.city.dirty = true; }
    d.H = null; d.chunks = null; this.regionMeta = this.regionMeta || {}; if (g.city) this.regionMeta[name] = d.meta;
  }
  // Start somewhere, with everything loaded. The Spine always stays resident.
  async begin(name, onProgress = () => {}) {
    this.pending = null; const P = [this.slot[1] === 'spine' ? 1 : 0, name === 'spine' || this.slot[0] === name ? 1 : 0], tell = i => k => { P[i] = Math.max(P[i], k); onProgress(name === 'spine' ? P[0] : P[0] * .35 + P[1] * .65); }; if (!P[0]) this.fetch('spine', tell(0)).catch(() => {}); if (!P[1]) this.fetch(name, tell(1)).catch(() => {});     // both at once: the line is the slow part
    if (this.slot[1] !== 'spine') await this.place_('spine', 1); if (name !== 'spine' && this.slot[0] !== name) await this.place_(name, 0); this.city.admit(1e9);
  }
  // Head for another city: it is unpacked in the background and swapped in once the old one is out of sight.
  travel(from, to) { if (to === 'spine' || this.slot[0] === to) return; this.pending = { to, got: false }; const p = this.pending; this.fetch(to).then(() => { p.got = true; }); }
  update(dt) {
    const p = this.pending, c = this.e.camera.position; if (p && p.got && !p.busy) { const o = this.slot[0] && REGIONS[this.slot[0]]; if (!o || Math.max(Math.abs(c.x - o.x), Math.abs(c.z - o.z)) > 24500) { p.busy = true; this.place_(p.to, 0).then(() => { if (this.pending === p) this.pending = null; }); } }
    this.city.update(this.e.camera, this.e.q.cityDetail || 5200); if (this.mood && (this.dry.rain || this.pour || this.want || this.fall || this.damp)) this.weather(dt);
    const w = this.wave; if (w) { w.t += dt; const k = Math.min(1, w.t / w.secs); U.uPower.value.set(w.x, w.z, w.reach * k * (.35 + .65 * k), w.flare * (1 - k)); if (k === 1) { this.wave = null; this.power(); } }
    if (this.mood) { const P = U.uPower.value, L = U.uPowerL.value, f = Math.min(1, (P.z / 7000) ** 2); U.uCityGlow.value.w = this.mood.glow * (L.x * f + L.y * (1 - f)); }
  }

  // City lights. power(): all on. power({ x, z, radius, inside, outside }): a front around a place, e.g. the dark closing in (inside 1, outside 0, radius shrinking).
  power({ x = 0, z = 0, radius = 0, inside = 1, outside = 1 } = {}) { this.wave = null; U.uPower.value.set(x, z, radius, 0); U.uPowerL.value.set(inside, outside); }
  // The lights come back in a wave from a place.
  relight(at, secs = 7, reach = 15000) { this.power({ x: at.x, z: at.z, radius: 0, inside: 1, outside: Math.min(U.uPowerL.value.x, U.uPowerL.value.y) }); this.wave = { x: at.x, z: at.z, t: 0, secs, reach, flare: 2.2 }; }
  place(name, x, z) { const g = REGIONS[name]; return { x: g.x + x, z: g.z + z }; }
  landmark(name) { const v = new THREE.Vector3(); let hit = false; this.marks?.traverse(o => { if (o.name === name && !hit) { o.getWorldPosition(v); hit = true; } }); if (hit) return v; for (const [r, m] of Object.entries(this.regionMeta || {})) if (m.landmarks[name]) { const [x, z] = m.landmarks[name]; v.set(REGIONS[r].x + x, 0, REGIONS[r].z + z); v.y = this.ground(v.x, v.z); return v; } return v; }
  ground(x, z) { return this.t.ground(x, z); }
  roof(x, z) { return Math.max(this.t.ground(x, z), this.city.roof(x, z)); }
  house(x, z) { return this.city.roof(x, z); }          // only what is built, and -1 where nothing is: quick, for looking at many places
  hit(a, b, out) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz); if (Math.min(a.y, b.y) < 2700) { const n = Math.min(400, Math.max(1, Math.ceil(l / 7))); for (let i = 1; i <= n; i++) { const t = i / n, x = a.x + dx * t, y = a.y + dy * t, z = a.z + dz * t, g = this.t.height(x, z), q = Math.max(0, g); if (y < q) { out?.set(x, q, z); return g > .2 ? 'ground' : 'water'; } if (y < 560 && y < this.city.roof(x, z)) { out?.set(x, y, z); return 'building'; } } }
    for (const o of this.collide) { const mx = (a.x + b.x) / 2 - o.x, mz = (a.z + b.z) / 2 - o.z; if (mx * mx + mz * mz > (o.r + l / 2) ** 2) continue; const ax = a.x - o.x, az = a.z - o.z, lx = ax * o.c - az * o.s, lz = ax * o.s + az * o.c, ly = a.y - o.y, ux = dx * o.c - dz * o.s, uz = dx * o.s + dz * o.c; let t0 = 0, t1 = 1; for (const [p, d, h] of [[lx, ux, o.hx], [ly, dy, o.hy], [lz, uz, o.hz]]) { if (Math.abs(d) < 1e-9) { if (Math.abs(p) > h) { t0 = 2; break; } continue; } const q = (-h - p) / d, r = (h - p) / d; t0 = Math.max(t0, Math.min(q, r)); t1 = Math.min(t1, Math.max(q, r)); } if (t0 <= t1) { out?.set(a.x + dx * t0, a.y + dy * t0, a.z + dz * t0); return 'building'; } }
    return null;
  }

  // Rain is a moment, never a state. Where a mood has rain in it, a spell comes over, pours for a quarter of a minute and moves off: the
  // clouds open, the light comes back, and what is left of the rain hangs as curtains far away. `spell`: is it coming or gone, and for how long; `pour` 0..1.
  // shower(k, secs) sends one such spell over a sky that is dry by itself. The ground dries slowly after it. shower(0, 0, true): all dry at once.
  shower(k, secs = 26, now = false) { this.want = k; this.hold = secs; if (now) { this.fall = k; this.damp = 0; if (this.mood) this.soak(this.mood); } }
  weather(dt) {
    const S = this.spell ||= { on: false, t: 0 }, d = this.dry, own = d.rain > .12; if (!own) { S.on = false; S.t = 0; } else if ((S.t -= dt) <= 0) { S.on = !S.on; S.t = S.on ? 20 + Math.random() * 6 : 55 + Math.random() * 40; }
    const p = this.pour, q = S.on ? 1 : 0; this.pour = q > p ? Math.min(1, p + dt / 7) : Math.max(0, p - dt / 11); if (this.want && (this.hold -= dt) <= 0) this.want = 0;
    const a = this.fall, b = this.want; this.fall = b > a ? Math.min(b, a + dt / 10) : Math.max(b, a - dt / 14); this.damp = Math.min(1, Math.max(0, this.damp + (a > .2 ? a * dt / 9 : -dt / 120))); this.soak(this.mood); this.e.setAir(this.mood);
    // The spell brings its own cloud: it grows on our way, goes with us for a while and is left behind. Otherwise a short shower could miss us.
    const C = this.e.clouds.u.uCell.value, c = this.e.camera.position, V = this.way ||= new THREE.Vector3(), was = this.was ||= c.clone(), k = Math.max(d.rain > .12 ? this.pour : 0, this.fall > .02 ? Math.min(1, this.fall * 2) : 0) * (d.fog > .3 ? 0 : 1); if (dt > 0) { V.subVectors(c, was).divideScalar(dt); if (V.lengthSq() > 9e6) V.set(0, 0, 0); was.copy(c); }
    const grow = q || this.want ? 1 : 0; if (C.w < .02) { C.x = c.x + V.x * 5; C.y = c.z + V.z * 5; } else if (grow) { const f = 1 - Math.exp(-dt * .5); C.x += (c.x + V.x * 2 - C.x) * f; C.y += (c.z + V.z * 2 - C.y) * f; } C.z = 6500; C.w = .85 * k * k * (3 - 2 * k);
  }
  // What the weather of the moment makes of the mood. Sea fog and high places above the cloud stay as they are.
  soak(w) {
    const d = this.dry, fog = 1 - Math.min(1, d.fog * 3), f = this.fall * fog, p = d.rain > 0 ? this.pour : 1, e = p * p * (3 - 2 * p), up = Math.min(1, f * 1.6), low = d.cover - .10 * Math.min(1, d.rain * 1.4) * (1 - e);
    w.rain = Math.max(d.rain * e, .8 * f); w.veil = Math.max(d.rain * .6 * (1 - e), .4 * (this.damp - f)); w.dark = Math.max(d.dark * (.5 + .5 * e), .6 * f); w.deck = Math.max(d.deck * (.35 + .65 * e), .45 * f); w.wet = Math.max(d.wet * (d.rain > 0 ? .7 + .3 * e : 1), this.damp * .95 * fog); w.cloud[2] = low + Math.max(0, .64 - low) * up * up * (3 - 2 * up) * (d.fog > .3 ? 0 : 1);
  }

  // Blend from one sky to another. Cheap enough to call every frame.
  setMood(a, b = a, t = 0) {
    const A = WEATHER[a], B = WEATHER[b]; if (!A || !B) throw new Error('Unknown mood ' + a + ' / ' + b); const mix = (x, y) => typeof x === 'number' || typeof y === 'number' ? (x ?? y) + ((y ?? x) - (x ?? y)) * t : Array.isArray(x) ? x.map((v, i) => v + (y[i] - v) * t) : x;
    const w = this.mood ||= { look: {} }; for (const k of KEYS) w[k] = mix(A[k] ?? DEF[k], B[k] ?? DEF[k]); for (const k of LOOK) w.look[k] = mix(A.look[k] ?? DEF.look[k], B.look[k] ?? DEF.look[k]); let d = B.sunAz - A.sunAz; d = ((d + 540) % 360) - 180; w.sunAz = A.sunAz + d * t; const q = this.dry ||= { rain: 0 }, cut = Math.abs(w.rain - q.rain) > .15; q.rain = w.rain; q.dark = w.dark; q.deck = w.deck; q.wet = w.wet; q.cover = w.cloud[2]; q.fog = w.fog[3]; if (cut) { this.pour = q.rain > .5 ? 1 : 0; this.spell = { on: q.rain > .5, t: 15 }; }   /* a flight that starts here starts in the rain; on the way it comes by itself */ if (q.rain || this.pour || this.fall || this.damp) this.soak(w); else w.veil = 0; this.e.setWeather(w, a === b || t <= 0);
  }
}
const DEF = { sunE: 20, haze: 1, hazeH: 1.2, mieG: .8, cirrus: .5, cloudShadow: 1, snow: 1700, wet: 0, mist: 0, rain: 0, dark: 0, deck: 0, wind: [9, 4], sea: 9, foam: 1, stars: 1, night: 0, glow: 0, fog: [0, 0, 0, 0], look: { exposure: 1, contrast: 1.1, sat: 1.15, rays: .5, bloom: .06, vignette: .22, tint: [1, 1, 1], lift: [0, 0, 0], ev: [.02, 60] } };
const KEYS = ['sunEl', 'cloud', 'cloudShape', ...Object.keys(DEF).filter(k => k !== 'look')], LOOK = Object.keys(DEF.look);
