// A person at the desk: real mouse, wheel and key events go into the real input code, and the pilot only knows what the
// screen showed a quarter of a second ago. Used by feel.mjs (how it handles) and fights.mjs (how it fights).
await import('./setup.mjs'); const S = await import('./stubs.mjs');
export const W = 1280, H = 720, D = 180 / Math.PI;
class Node_ extends EventTarget { constructor() { super(); this.style = {}; this.classList = { toggle() {}, add() {}, remove() {} }; } append() {} setAttribute() {} querySelector() { return new Node_(); } querySelectorAll() { return []; } }
const el = new Node_(), doc = new Node_(), mem = new Map(); let device = 0;
globalThis.window = globalThis.window || new Node_(); for (const n of ['addEventListener', 'removeEventListener', 'dispatchEvent']) globalThis[n] ||= window[n].bind(window);
globalThis.document = Object.assign(doc, { body: new Node_(), documentElement: new Node_(), hidden: false, pointerLockElement: null, exitPointerLock() { doc.pointerLockElement = null; doc.dispatchEvent(new Event('pointerlockchange')); }, createElement: () => new Node_() });
globalThis.matchMedia = q => Object.assign(new Node_(), { matches: /fine/.test(q) }); globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) }; globalThis.innerWidth = W; globalThis.innerHeight = H;
el.requestPointerLock = () => { doc.pointerLockElement = el; doc.dispatchEvent(new Event('pointerlockchange')); };
const { Input } = await import('../../src/ui/input.js'), { Game } = await import('../../src/game/game.js'), { LEGS } = await import('../../src/game/campaign.js'), { store } = await import('../../src/ui/store.js'), { FOES } = await import('../../src/game/advice.js');
const ev = (t, o) => Object.assign(new Event(t, { cancelable: true }), o); let input = null;
export { S, LEGS, store, Game };
// A desk with a game on it. Everything goes through DOM events. Every kind of enemy has been introduced already, so no card slows the clock; meet: as on the very first flight.
export async function desk({ leg = null, seed = 1, world = 'real', settings = {}, up = null, phase, hud = null, meet = false } = {}) {
  for (const k in settings) store.settings[k] = settings[k]; if (!meet) for (const k of ['dodge', ...Object.keys(FOES)]) (store.progress.met ||= {})[k] = 1; input ||= new Input(el, { root: doc.body }); input.s.device = 'mouse';
  const g = new Game({ engine: new S.Engine(), world: new S.World(world), fx: new S.FX(), sound: new S.Sound(), input, models: S.models, hud, seed }); await g.load(); const L = leg && LEGS.find(l => l.id === leg);
  if (L) await g.start(L.level, up, { leg: LEGS.indexOf(L), phase: phase ?? (L.phases[0].id === 'leave' ? 1 : 0) }); input.play(true);
  const down = {}, k = { g, input, L, down,
    move(dx, dy) { if (dx || dy) window.dispatchEvent(ev('pointermove', { pointerType: 'mouse', movementX: dx, movementY: dy, clientX: 0, clientY: 0 })); },
    key(c, on = true) { if (!!down[c] === on) return; down[c] = on; window.dispatchEvent(ev(on ? 'keydown' : 'keyup', { code: c, repeat: false })); },
    button(b, on = true) { const c = 'Mouse' + b; if (!!down[c] === on) return; down[c] = on; (on ? el : window).dispatchEvent(ev(on ? 'pointerdown' : 'pointerup', { pointerType: 'mouse', button: b })); },
    tap(c) { this.key(c, true); this.key(c, false); }, up() { for (const c in down) if (down[c]) c[5] !== undefined && c.startsWith('Mouse') ? this.button(+c[5], false) : this.key(c, false); },
    tick(dt = 1 / 60) { input.update(dt); g.update(dt); } };
  return k;
}
const { Vector3 } = await import('three'); const u = new Vector3(), r = new Vector3(), a = new Vector3(), b = new Vector3(), clamp = (v, l, h) => v < l ? l : v > h ? h : v;
// Moves the mouse so the ring goes towards a direction in the world, at most `max` pixels in this frame.
export function point(k, dir, max = 60, gain = 1) { const c = k.g.engine.camera, K = k.g.input.cfg.sensitivity * 1.05 / (H / 2) * .46 * (c.fov / 64); u.set(0, 1, 0).applyQuaternion(c.quaternion); r.set(1, 0, 0).applyQuaternion(c.quaternion); const A = k.g.aim; let x = (dir.dot(r) - A.dot(r)) / K * gain, y = (dir.dot(u) - A.dot(u)) / K * gain; if (dir.dot(k.g.player.fwd) < -.2) { k.side ||= x < 0 ? -1 : 1; if (Math.hypot(x, y) < max || x * k.side < 0) { x = max * k.side; y *= .3; } } else if (dir.dot(k.g.player.fwd) > .3) k.side = 0; const m = Math.hypot(x, y); if (m > max) { x *= max / m; y *= max / m; } k.move(Math.round(x), -Math.round(y)); }
// Somebody who has played other games but not this one. delay: eyes to hand, s. err: how far the hand wanders, degrees. tap: clicks a second.
export class Person {
  constructor(k, o = {}) { Object.assign(this, { delay: .25, err: .7, tap: 4.5, predict: .5, hand: 5, seed: 7 }, o); this.k = k; let s = this.seed; this.rnd = () => (s = (s * 48271) % 2147483647) / 2147483647; this.log = []; this.t = 0; this.c = 0; this.wait = {}; this.on = null; this.out = 0; this.outDir = new Vector3(); this.idle = 0; this.seen = { x: 0 }; }
  eye() { const { g } = this.k, p = g.player, s = { t: this.t, dir: new Vector3(), T: null, d: 1e9, lead: null, lock: g.lock, miss: 1e9, wp: null, tas: p.f.tas, low: p.pos.y - g.floor, cue: g.state.ongun, nova: g.nova.fill >= 1, hp: p.hp, gate: null, small: false };
    // looks for the nearest thing that is marked, prefers what is in front, stays with it
    let best = 1e18; for (const q of g.units) { if (q.team !== 1 || !q.alive || q.gone || q.rock) continue; g.weakOf(q, a); const d = a.distanceTo(p.pos), an = b.copy(a).sub(p.pos).angleTo(p.fwd); if (d > 14000 || g.jam && d > 3500) continue; let w = d * (1 + an * 1.4) * (d > 4000 ? 3 : 1); if (q === this.on) w *= .5; if (q === g.selected) w *= .7; if (q.brain?.dive && d < 2500) w *= .5; if (q.kind === 'hive') w *= q.brain.open >= 0 ? .3 : 4; if (q.kind === 'siphon' && q.part('heart').immune) w *= 30; if (g.wp.on && q.pos.distanceTo(g.wp.pos) < 80 && !q.k.small) w *= .16; if (q.boss) w *= q.parts.some(z => !z.immune && !z.dead) ? .22 : 2; if (w < best) { best = w; s.T = q; s.d = d; s.dir.copy(a).sub(p.pos).normalize(); } }
    if (s.T && s.T === g.selected && g.leadOn) s.lead = g.leadDir.clone(); for (const m of g.weapons.missiles) if (m.on && m.target === p) s.miss = Math.min(s.miss, m.dist); if (g.wp.on) { s.wp = g.wp.pos.clone().sub(p.pos); s.wd = s.wp.length(); s.wp.normalize(); } const G = g.campaign.gates[g.campaign.gate]; if (G) { s.gate = new Vector3(G.x, G.y, G.z).sub(p.pos); s.gd = s.gate.length(); s.gate.normalize(); } s.fwd = p.fwd.clone(); return s; }
  drive(dt) {
    const k = this.k, g = k.g, p = g.player, L = this.log; this.t += dt; L.push(this.eye()); while (L.length > 1 && L[1].t <= this.t - this.delay) L.shift(); const s = L[0], T = s.T; if (T !== this.on) k.side = 0; this.on = T;                    // another target, another look which way is shorter
    if (!p.alive || g.auto > 0) { k.up(); return; }
    // what the eye tracks, carried on a little in the direction it was going
    let want = this.want ||= new Vector3(), aim = s.gate || s.lead || (T && s.d < 11000 || T && !s.wp ? s.dir : s.wp); if (!aim) aim = a.copy(p.fwd).setY(0).normalize(); const V = this.v ||= new Vector3(), O = this.o ||= new Vector3().copy(aim), key = s.gate ? 'g' : s.lead ? T : T || 'w'; if (key === this.key) { b.copy(aim).sub(O).multiplyScalar(1 / dt); if (b.length() < 2) V.lerp(b, 1 - Math.exp(-dt * 4)); } else V.set(0, 0, 0); this.key = key; O.copy(aim); want.copy(aim).addScaledVector(V, this.delay * this.predict * 2);
    // too close, or told to: fly out and come back
    this.out -= dt; if (T && !s.gate && this.out < -3 && s.d < (T.k.small ? 130 : T.f ? 230 : 420)) { this.out = T.k.small ? 1 : 3; this.outDir.copy(p.fwd).setY(.2).normalize(); } if ((g.extend || 0) > g.time && this.out <= 0) { this.out = g.extend - g.time; this.outDir.copy(p.fwd).setY(.12).normalize(); } if (this.out > 0 && !s.gate) want.copy(this.outDir);
    if (g.campaign.leg?.climb) want.set(p.fwd.x, 1.6, p.fwd.z); if (s.low < 130 && want.y < -.05 && !s.gate) want.y *= .3; want.normalize(); const e = this.err / D; want.x += e * Math.sin(this.t * 2.1 + 1) + e * .4 * Math.sin(this.t * 7); want.y += e * Math.sin(this.t * 1.6) + e * .4 * Math.sin(this.t * 6.1 + 2); point(k, want.normalize(), 1700 * dt, this.hand * dt);
    // hands: gun when the cross is near the pipper or the sight says the gun is on it, clicks when something is near the nose, a missile when it says so
    const off = T ? s.dir.angleTo(s.fwd) * D : 180, lo = s.lead ? s.lead.angleTo(s.fwd) * D : 180, tough = T && !T.k.small && !(T.f && T.kind !== 'anvil' && T.kind !== 'howler'); k.button(0, (lo < 1.6 || s.cue) && s.d < 1300 && this.out <= 0); this.c += dt; const near = T && !s.gate && s.d < 2500 && off < 5; k.button(2, near && !((lo < 1.2 || s.cue) && s.d < 700) && (tough ? !(g.nova.charge >= 1 && off < 4) && s.d < 3000 : this.c % (1 / this.tap) < .5 / this.tap));
    const once = (n, on, gap, code) => { if (on && !(this.wait[n] > this.t)) { this.wait[n] = this.t + gap; k.tap(code); } }; once('m', s.lock >= 1 && T && !T.k.small, 3, 'KeyE'); once('f', s.miss < 1800, 1.4, 'KeyC'); once('n', s.nova && T && s.d < 2500, 4, 'KeyQ'); once('g', g.navy && T && s.d < 4000, 9, 'KeyG');
    const far = !T && s.wp && s.wd > 5000 || T && s.d > 4000; k.key('KeyW', s.tas < 230); k.key('KeyS', s.tas > 330 && !far); k.key('ShiftLeft', far || s.tas < 190 || !!g.campaign.leg?.climb); k.key('KeyB', !!T && s.d < 600 && s.tas > (T.vel.length() + 90) && s.tas > 220);
  }
}
