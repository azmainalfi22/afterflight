import * as THREE from 'three';
import { U } from '../engine/gpu.js';
import { City } from './city.js';
import { WEATHER, TONE } from '../game/weather.js';

const BASE = new URL('../../assets/', import.meta.url).href;
export const REGIONS = { spine: { x: 0, z: 0 }, sydney: { x: -44000, z: 0, city: true }, melbourne: { x: 0, z: 44000, city: true }, sanfrancisco: { x: 44000, z: 0, city: true }, newyork: { x: 0, z: -44000, city: true } };

export class World {
  constructor(engine) {
    this.e = engine; this.t = engine.terrain; this.city = new City(engine); engine.city = this.city; this.regions = REGIONS; this.slot = [null, null]; this.ready = new Map(); this.marks = null; this.collide = []; this.want = this.fall = this.damp = 0;
    this.w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); this.wait = new Map(); this.n = 0; this.w.onmessage = ({ data }) => { const p = this.wait.get(data.id); this.wait.delete(data.id); data.error ? p[1](new Error(data.error)) : p[0](data); };
    this.w.onerror = (e) => { for (const p of this.wait.values()) p[1](new Error('World worker: ' + (e.message || 'failed to start'))); this.wait.clear(); };
  }
  fetch(name) {
    if (this.ready.has(name)) return this.ready.get(name); const g = REGIONS[name];
    const p = (async () => { let marks = null; if (g.city) try { marks = await (await import('./landmarks.js')).loadLandmarks(name); } catch (e) { console.info('No landmarks for', name, e.message); }
      const d = await new Promise((a, b) => { const id = ++this.n; this.wait.set(id, [a, b]); this.w.postMessage({ id, base: BASE, name, city: !!g.city, mapSize: this.e.q.cityMap || 4096, cars: this.e.q.cars || 16000, bridges: marks?.userData.bridges || [] }); }); d.marks = marks; return d; })();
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
  async begin(name) { this.pending = null; if (this.slot[1] !== 'spine') await this.place_('spine', 1); if (name !== 'spine' && this.slot[0] !== name) await this.place_(name, 0); this.city.admit(1e9); }
  // Head for another city: it is unpacked in the background and swapped in once the old one is out of sight.
  travel(from, to) { if (to === 'spine' || this.slot[0] === to) return; this.pending = { to, got: false }; const p = this.pending; this.fetch(to).then(() => { p.got = true; }); }
  update(dt) {
    const p = this.pending, c = this.e.camera.position; if (p && p.got && !p.busy) { const o = this.slot[0] && REGIONS[this.slot[0]]; if (!o || Math.max(Math.abs(c.x - o.x), Math.abs(c.z - o.z)) > 24500) { p.busy = true; this.place_(p.to, 0).then(() => { if (this.pending === p) this.pending = null; }); } }
    this.city.update(this.e.camera, this.e.q.cityDetail || 5200); if (this.mood && (this.want || this.fall || this.damp)) this.weather(dt);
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
  hit(a, b, out) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz); if (Math.min(a.y, b.y) < 2700) { const n = Math.min(400, Math.max(1, Math.ceil(l / 7))); for (let i = 1; i <= n; i++) { const t = i / n, x = a.x + dx * t, y = a.y + dy * t, z = a.z + dz * t, g = this.t.height(x, z), q = Math.max(0, g); if (y < q) { out?.set(x, q, z); return g > .2 ? 'ground' : 'water'; } if (y < 560 && y < this.city.roof(x, z)) { out?.set(x, y, z); return 'building'; } } }
    for (const o of this.collide) { const mx = (a.x + b.x) / 2 - o.x, mz = (a.z + b.z) / 2 - o.z; if (mx * mx + mz * mz > (o.r + l / 2) ** 2) continue; const ax = a.x - o.x, az = a.z - o.z, lx = ax * o.c - az * o.s, lz = ax * o.s + az * o.c, ly = a.y - o.y, ux = dx * o.c - dz * o.s, uz = dx * o.s + dz * o.c; let t0 = 0, t1 = 1; for (const [p, d, h] of [[lx, ux, o.hx], [ly, dy, o.hy], [lz, uz, o.hz]]) { if (Math.abs(d) < 1e-9) { if (Math.abs(p) > h) { t0 = 2; break; } continue; } const q = (-h - p) / d, r = (h - p) / d; t0 = Math.max(t0, Math.min(q, r)); t1 = Math.min(t1, Math.max(q, r)); } if (t0 <= t1) { out?.set(a.x + dx * t0, a.y + dy * t0, a.z + dz * t0); return 'building'; } }
    return null;
  }

  // A shower that passes over whatever sky there is, k 0..1. It builds up and leaves within a minute; the ground stays wet for minutes after it. `now`: no waiting.
  shower(k, now = false) { this.want = k; if (now) { this.fall = k; this.damp = k ? 1 : 0; if (this.mood) this.soak(this.mood); } }
  weather(dt) { const a = this.fall, b = this.want; this.fall = b > a ? Math.min(b, a + dt / 45) : Math.max(b, a - dt / 60); this.damp = Math.min(1, Math.max(0, this.damp + (a > .2 ? a * dt / 25 : -dt / 170))); this.soak(this.mood); this.e.setAir(this.mood); }
  // What the shower adds to the mood. Sea fog and high places above the cloud stay as they are.
  soak(w) { const d = this.dry, f = this.fall * (1 - Math.min(1, d.fog * 3)), up = Math.min(1, f * 1.6); w.rain = Math.max(d.rain, .8 * f); w.dark = Math.max(d.dark, .6 * f); w.deck = Math.max(d.deck, .45 * f); w.wet = Math.max(d.wet, this.damp * .95 * (1 - Math.min(1, d.fog * 3))); w.cloud[2] = d.cover + Math.max(0, .64 - d.cover) * up * up * (3 - 2 * up) * (d.fog > .3 ? 0 : 1); }

  // Blend from one sky to another. Cheap enough to call every frame.
  setMood(a, b = a, t = 0) {
    const A = WEATHER[a], B = WEATHER[b]; if (!A || !B) throw new Error('Unknown mood ' + a + ' / ' + b); const mix = (x, y) => typeof x === 'number' || typeof y === 'number' ? (x ?? y) + ((y ?? x) - (x ?? y)) * t : Array.isArray(x) ? x.map((v, i) => v + (y[i] - v) * t) : x;
    const w = this.mood ||= { look: {} }; for (const k of KEYS) w[k] = mix(A[k] ?? DEF[k], B[k] ?? DEF[k]); for (const k of LOOK) w.look[k] = mix(A.look[k] ?? DEF.look[k], B.look[k] ?? DEF.look[k]); let d = B.sunAz - A.sunAz; d = ((d + 540) % 360) - 180; w.sunAz = A.sunAz + d * t; const q = this.dry ||= {}; q.rain = w.rain; q.dark = w.dark; q.deck = w.deck; q.wet = w.wet; q.cover = w.cloud[2]; q.fog = w.fog[3]; if (this.fall || this.damp) this.soak(w); this.e.setWeather(w, a === b || t <= 0);
  }
}
const DEF = { sunE: 20, haze: 1, hazeH: 1.2, mieG: .8, cirrus: .5, cloudShadow: 1, snow: 1700, wet: 0, mist: 0, rain: 0, dark: 0, deck: 0, wind: [9, 4], sea: 9, foam: 1, stars: 1, night: 0, glow: 0, fog: [0, 0, 0, 0], look: { exposure: 1, contrast: 1.1, sat: 1.15, rays: .5, bloom: .06, vignette: .22, tint: [1, 1, 1], lift: [0, 0, 0], ev: [.02, 60] } };
const KEYS = ['sunEl', 'cloud', 'cloudShape', ...Object.keys(DEF).filter(k => k !== 'look')], LOOK = Object.keys(DEF.look);
