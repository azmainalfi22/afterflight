// The game: runs the simulation at a fixed 120 steps a second whatever the screen does, and ties flying, fighting, the
// campaign, cameras, sound and effects together.
//
//   const game = new Game({ engine, world, fx, sound, input, hud }); await game.load();
//   await game.start(level, upgrades)      level 0..4, upgrades { engine, weapons, armour } 0..3 each
//   every frame: input.update(dt); game.update(dt); hud.draw(game.state, dt); engine.render(dt, game.focus);
//   game.on(event, fn): win, lose, upgrade, checkpoint, campaign   game.pause(on), game.restart(), game.upgrade(id), game.photo(on, { fov })
import { Vector3, Quaternion, Euler, CanvasTexture, SRGBColorSpace } from 'three';
import { STEP } from './flight.js';
import { Unit } from './units.js';
import { Weapons, Gun, MISSILES, lead } from './weapons.js';
import { Director, Skyline, Fighter } from './enemies.js';
import { Campaign, LEGS, MISSIONS } from './campaign.js';
import { Obsidian, bossUnit } from './boss.js';
import { Visuals } from './visuals.js';
import { Rig } from './cameras.js';
import { HudState } from './hudstate.js';

export { MISSIONS };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3(), q1 = new Quaternion(), e1 = new Euler(0, 0, 0, 'YXZ'), UP = new Vector3(0, 1, 0), CREW = { HALE: 'Hale', MAGPIE: 'Magpie' };
export const UPGRADES = [
  { id: 'engine', part: 'engine', name: 'Engine tune', text: ['More thrust and a quicker roll.', 'More thrust, and the suit holds you awake longer in a hard turn.', 'Everything the engines have. Mind your neck.'] },
  { id: 'weapons', part: 'gun', name: 'Heavier rounds', text: ['Rounds hit harder. Two more missiles.', 'Harder still, two more missiles, faster lock.', 'One good burst and it is over.'] },
  { id: 'armour', part: 'shield', name: 'Armour and shield', text: ['A tougher skin and a deeper shield.', 'Tougher again, shield comes back sooner.', 'She will bring you home from almost anything.'] },
];

export class Game {
  constructor({ engine, world, fx, sound, input, hud = null, models = null, seed = 0 }) {
    Object.assign(this, { engine, world, fx, sound, input, hud, models }); this.fns = {}; let s = seed; this.rnd = seed ? () => (s = (s * 48271) % 2147483647) / 2147483647 : Math.random;
    this.units = []; this.time = 0; this.tick = 0; this.acc = 0; this.clock = 0; this.slow = 1; this.slowTo = 1; this.slowFor = 0; this.focus = new Vector3(); this.env = { wind: new Vector3(), gust: 0 }; this.level = 0; this.up = { engine: 0, weapons: 0, armour: 0 }; this.playing = false; this.paused = false; this.over = null; this.score = 0; this.combo = 1; this.comboT = 0;
    this.weapons = new Weapons({ fx, world, sound: (n, p, k) => this.sfx(n, p, k), onHit: (...a) => this.onHit(...a), onKill: (...a) => this.onKill(...a), onLaunch: m => this.onLaunch(m), onEnd: m => this.vis.missileEnd(m), onDefeat: (m, t, why) => this.onDefeat(m, t, why), onDecoy: m => { if (m.target === this.player) this.dodged = (this.dodged || 0) + 1; } }); this.weapons.units = this.units; this.weapons.rnd = this.rnd;
    this.director = new Director(this); this.skyline = new Skyline(world); this.rig = new Rig(this); this.vis = new Visuals(this); this.hs = new HudState(this); this.state = this.hs.s; this.campaign = new Campaign(this);
    const p = this.player = new Unit('sb3d', 0); p.player = true; p.name = 'Comet'; p.gun = new Gun('gau'); this.aim = new Vector3(0, 0, -1); this.leadDir = new Vector3(0, 0, -1); this.leadOn = false; this.selected = null; this.lock = 0; this.pick = 'dart'; this.racks = { dart: 0, lance: 0 }; this.rackMax = { dart: 0, lance: 0 }; this.shield = 60; this.shieldMax = 60; this.jam = 0; this.dash = false; this.floor = 0; this.near = 'sydney'; this.wp = { on: false, pos: new Vector3(), name: '' }; this.trans = null; this.radio = null; this.lines = []; this.radioT = 0; this.rid = 0; this.echo = []; this.stats = {}; this.auto = 0; this.boss = null; this.pull = false; this.lockTone = ''; this.hitT = 0; this.said = {};
  }
  on(n, f) { (this.fns[n] ||= []).push(f); return this; }
  emit(n, a) { const F = this.fns[n]; if (F) for (const f of F) f(a); return !!F?.length; }
  async load(onProgress = () => {}) {
    if (!this.models) this.models = await import('./models.js'); await this.models.loadModels(onProgress); this.vis.warm([['sb3d', 2], ['viper', 5], ['wasp', 14], ['missile', 10], ['sam', 3]]);
    const c = this.cockpit = this.models.make('cockpit'), P = c?.userData.parts || {}; if (c) { this.engine.overlay.add(c); c.visible = false; this.cp = { stick: P.stick, throttle: P.throttle, sx: P.stick?.rotation.x || 0, sz: P.stick?.rotation.z || 0, tz: P.throttle?.position.z || 0 }; const C = this.hud?.display?.canvases; if (C) this.screens = C.map((k, i) => { const m = P['screen_' + (i + 1)]; if (!m) return null; const t = new CanvasTexture(k); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; m.traverse?.(o => { if (o.material) { const M = o.material = o.material.clone(); M.map = null; M.color?.setScalar(.02); if (M.emissive) { M.emissive.setScalar(1); M.emissiveMap = t; M.emissiveIntensity = 1.6; } else M.map = t; M.needsUpdate = true; } }); return t; }); }
    const jet = this.models.make('sb3d'), eye = jet?.userData.parts?.eye; if (eye) { jet.updateMatrixWorld(true); eye.getWorldPosition(this.rig.eye); }
  }

  // --- a flight, from start to finish -----------------------------------------------------------------------------------
  async start(level = 0, upgrades = null, o = {}) {
    this.playing = false; this.level = clamp(level | 0, 0, 4); this.up = { engine: 0, weapons: 0, armour: 0 }; if (Array.isArray(upgrades)) for (const u of upgrades) { const k = u.id || u; if (k in this.up) this.up[k] = Math.min(3, this.up[k] + 1); } else if (upgrades) for (const k in this.up) this.up[k] = clamp(upgrades[k] | 0, 0, 3);
    this.reset(); this.score = o.score || 0; const leg = o.leg ?? this.campaign.indexOf(this.level), L = LEGS[leg], phase = o.phase ?? (L.phases[0].id === 'leave' ? 1 : 0); await this.world.begin(L.region); this.skyline.clear(); this.fit(); this.refill(1); this.fresh(); this.campaign.guard = null; this.campaign.enter(leg, phase, true); this.wing('with'); this.checkpoint(true); this.playing = true; this.paused = false; this.sound.music(L.kind === 'transit' ? 'cruise' : 'combat'); this.settle(); return this;
  }
  // Clear the sky.
  reset() { this.weapons.clear(); this.fx.clear(); for (const u of this.units) u.gone = true; this.vis.clear(); this.units.length = 0; this.units.push(this.player); this.director.reset(); this.director.max = 2; this.director.gap = 6; this.boss = null; this.selected = null; this.lock = 0; this.over = null; this.slow = this.slowTo = 1; this.slowFor = 0; this.lines.length = 0; this.radio = null; this.radioT = 0; this.echo.length = 0; this.jam = 0; this.dash = false; this.trans = null; this.wp.on = false; this.auto = 0; this.wingman = null; this.awayT = 0; this.combo = 1; this.comboT = 0; this.rig.cine = null; this.rig.snap = true; this.lap = 0; this.player.f.thin = 0; this.player.f.ram = 0; this.acc = 0; this.tones(); this.finale = 0; }
  fresh() { this.stats = { time: 0, kills: 0, fired: 0, hit: 0, damage: 0, low: 0, best: 1, feats: [], start: this.score, deaths: this.stats.deaths || 0 }; }
  // Upgrades change the numbers of the aircraft.
  fit() { const p = this.player, s = p.f.spec, U = this.up; p.f.spec = Object.assign(s, { wet: 302e3 * (1 + .06 * U.engine), dry: 200e3 * (1 + .05 * U.engine), roll: 235 + 12 * U.engine }); p.f.gTol = 6.2 + .35 * U.engine; p.power = 1 + .22 * U.weapons; p.armour = 1 / (1 + .25 * U.armour); this.shieldMax = 60 + 20 * U.armour; this.rackMax.dart = 6 + U.weapons; this.rackMax.lance = 4 + U.weapons; }
  refill(k = .5) { const p = this.player; if (k >= 1) { p.revive(); this.shield = this.shieldMax; } else p.hp = Math.min(p.max, p.hp + p.max * k); p.f.fuel = p.f.spec.fuel; p.gun.ammo = Math.max(p.gun.ammo > 1e6 ? 0 : p.gun.ammo, 0); p.gun.ammo = k >= 1 ? 1200 : Math.min(1200, p.gun.ammo + 600); p.gun.heat = 0; p.gun.jam = false; for (const r in this.racks) this.racks[r] = k >= 1 ? this.rackMax[r] : Math.min(this.rackMax[r], this.racks[r] + 3); p.flares = k >= 1 ? 14 + 2 * this.up.armour : Math.min(14 + 2 * this.up.armour, p.flares + 6); if (k >= 1) Object.assign(p.f.dmg, { engine: 1, wingL: 1, wingR: 1, tail: 1 }); }
  place(x, y, z, heading, v) { const p = this.player; const thin = p.f.thin; p.f.reset(x, y, z, heading, v); p.f.thin = thin; p.f.ctl.throttle = .82; p.prev.copy(p.pos); p.alive = true; p.falling = 0; p.gone = false; this.aim.copy(p.fwd); this.rig.snap = true; this.lastAx = this.input.s.aimX; this.lastAy = this.input.s.aimY; }
  checkpoint(quiet = false) { const c = this.campaign, p = this.player, L = c.leg; if (!quiet) this.refill(L.phases[c.p].id === 'leave' ? 1 : .35); this.save = { leg: c.i, phase: c.p, score: this.score, guard: c.guard ? { ...c.guard, hp: Math.max(60, c.guard.hp) } : null, stats: { ...this.stats, feats: [...(this.stats.feats || [])] }, level: L.level }; if (!quiet) { this.emit('checkpoint', { level: L.level, title: c.phase.title, leg: L.id, phase: c.p }); if (L.kind === 'transit') this.sound.music('cruise'); else this.sound.music(L.id === 'obsidian' ? 'boss' : 'combat'); } }
  // Back in the air within the same frame, from the last checkpoint.
  restart() { const s = this.save; if (!s) return this.start(this.level, this.up); const deaths = (this.stats.deaths || 0) + 1; this.reset(); this.level = s.level; this.score = s.score; this.stats = { ...s.stats, feats: [...s.stats.feats], deaths }; this.fit(); this.refill(1); this.campaign.guard = s.guard ? { ...s.guard } : null; this.campaign.enter(s.leg, s.phase, true); this.wing(LEGS[s.leg].id === 'obsidian' ? 'none' : 'with'); this.playing = true; this.paused = false; this.sound.music(LEGS[s.leg].kind === 'transit' ? 'cruise' : LEGS[s.leg].id === 'obsidian' ? 'boss' : 'combat'); this.settle(); return this; }
  settle() { this.player.f.sync(); this.rig.update(.016, .016); this.frameEnd(.016); }
  pause(on) { this.paused = on; if (on) { this.tones(); this.sound.engine(this.quiet ||= { throttle: 0, burner: 0, speed: 0, mach: 0, g: 1, inside: true }); } }
  lose(reason) { if (this.over) return; this.over = 'lose'; this.reason = reason; this.overT = 0; this.sound.music('lose' in (this.sound.count || {}) ? 'off' : 'off'); this.sound.play('lose', { gain: .8 }); if (this.player.alive) this.film('death', 3); this.slowMo(.35, 2.5); }
  result() { const s = this.stats, L = this.campaign.leg; return { level: this.level, id: MISSIONS[this.level].id, score: Math.round(this.score), levelScore: Math.round(this.score - s.start), time: s.time, kills: s.kills, accuracy: s.fired ? s.hit / s.fired : 0, damage: s.damage, deaths: s.deaths, integrity: this.campaign.guard ? this.campaign.guard.hp / 100 : 1, par: L.par }; }
  medals() { const s = this.stats, m = [{ id: 'clear' }], par = (this.campaign.leg.par || 300) * 1.0; if (s.damage < 1) m.push({ id: 'untouched' }); if (s.fired > 60 && s.hit / s.fired >= .35) m.push({ id: 'sharp', name: 'Sharpshooter', text: 'More than a third of all rounds on target' }); if (s.missionTime < par) m.push({ id: 'fast' }); if (s.low > 45) m.push({ id: 'low', name: 'Under the radar', text: '45 seconds below 200 feet' }); if (s.best >= 6) m.push({ id: 'combo', name: 'Clean sweep', text: `${s.best} in a row without a pause` }); if (s.feats.includes('bridge')) m.push({ id: 'bridge' }); return m; }
  // A leg is finished: transits run straight on, cities end with a lap of honour, the debrief and an upgrade.
  legDone(L) {
    if (L.kind === 'transit') { this.campaign.enter(this.campaign.i + 1, 0); this.checkpoint(); this.stats.missionTime = 0; return; }
    this.level = L.level; const c = this.campaign, bonus = Math.round((c.guard?.hp ?? 100) * 10 + Math.max(0, (L.par || 300) - this.stats.missionTime) * 4); this.score += bonus; for (const u of this.units) if (u.team === 1 && u.f) u.gone = true; this.over = 'win'; this.overT = 0; this.wp.on = false; this.trans = null; this.sound.music('win'); this.sound.play('win', { gain: .8 }); this.auto = 1e9; this.lap = 1; const last = L.level === 4; this.film('orbit', 1e9, null, { hold: true });
    const R = this.lastResult = { ...this.result(), win: true, last, medals: this.medals(), bonus, options: last ? [] : this.options() }; this.pending = R;
  }
  options() { return UPGRADES.map(u => { const n = this.up[u.id]; return { id: u.id, part: u.part, name: u.name, stars: n, max: 3, full: n >= 3, text: n >= 3 ? 'Nothing left to add here.' : u.text[n] }; }).filter(o => !o.full); }
  upgrade(id) { if (this.over !== 'win' || !this.waiting) return; this.waiting = false; if (id in this.up && this.up[id] < 3) { this.up[id]++; this.sound.play('upgrade', { gain: .8 }); } this.over = null; this.auto = 0; this.lap = 0; this.rig.cine = null; this.rig.snap = true; this.fit(); this.refill(1); this.fresh(); this.campaign.guard = null; this.campaign.onward(); this.wing('back'); }

  // --- called by the campaign ---------------------------------------------------------------------------------------------
  spawn(kind, x, y, z, heading = 0, v = 220) { const u = new Unit(kind, 1); if (u.f) { u.f.reset(x, y, z, heading, v); if (this.player.f.thin) u.f.thin = 1; } else { u.pos.set(x, y, z); u.face(heading); } u.prev.copy(u.pos); if (kind === 'meteor') { u.spin = (this.rnd() - .5) * 3; u.brain = { act: dt => { u.pos.addScaledVector(u.vel, dt); } }; } this.units.push(u); return u; }
  spawnBoss(phase = 0) { this.bossLook ||= this.models.make('obsidian'); const u = bossUnit(this.bossLook), p = this.player; const a = this.campaign.leg ? v1.copy(p.pos).addScaledVector(p.fwd, 4500) : p.pos; u.brain = new Obsidian(u, this, { anchor: new Vector3(a.x, 23500, a.z), angle: Math.atan2(p.pos.z - a.z, p.pos.x - a.x) + 1.9, phase, onSpawn: at => { for (let i = 0; i < 2; i++) if (this.count('wasp') < 6) { const w = this.spawn('wasp', at.x + i * 30, at.y - 20, at.z, u.brain.a, 260); w.f.thin = 1; w.brain = new Fighter(w, this, 'rookie', { missiles: 0 }); w.gun = new Gun('wasp'); } } }); this.units.push(u); this.boss = u; return u; }
  count(kind) { let n = 0; for (const u of this.units) if (u.kind === kind && u.alive && !u.gone) n++; return n; }
  objective(title, detail, done, total) { const o = this.state.objective; if (title !== null && title !== undefined) o.title = title; if (detail !== null && detail !== undefined) o.detail = detail; if (done !== undefined) o.done = done; if (total !== undefined) o.total = total; }
  waypoint(x, y, z, name) { if (x === null) { this.wp.on = false; return; } this.wp.on = true; this.wp.pos.set(x, y, z); this.wp.name = name; }
  transit(from, to, k) { const t = this.tr ||= { from: '', to: '', k: 0 }; t.from = from; t.to = to; t.k = k; this.trans = t; }
  say(who, text) { if (this.lines.length < 6) this.lines.push({ who: CREW[who] || who, text }); }
  chat(key, who, texts, gap = 14, odds = 1) { if ((this.said[key] ?? -99) + gap > this.time || this.radio || this.lines.length || this.rnd() > odds) return; this.said[key] = this.time; this.say(who, texts[Math.floor(this.rnd() * texts.length)]); }
  film(type, secs, unit, o) { if (type === 'flyby' || type === 'enemy') this.auto = Math.max(this.auto, secs); this.rig.film(type, secs, unit, o); }
  cine(type, secs, unit) { this.film(type, secs, unit); }
  event(n) { if (n === 'bridge') { this.sound.play('whoosh', { gain: 1 }); this.shakeBy(.4); } }
  feat(id, name, points) { if (this.stats.feats.includes(id)) return false; this.stats.feats.push(id); this.score += points; this.emit('feat', { id, name, points }); this.sound.play('upgrade', { gain: .5 }); return true; }
  gatePassed(q, n) { this.score += 50 * this.combo; this.bump(4.5); this.sound.play('ui', { gain: .7, rate: 1 + n * .04 }); }
  painted(u, k) { this.paint = Math.max(this.paint || 0, k); }
  slowMo(k, secs) { this.slowTo = k; this.slowFor = secs; }
  shakeBy(k) { const e = this.engine; if (typeof e.shake === 'function') e.shake(k); else e.shake = Math.max(e.shake || 0, k); if (k > .15) this.input.rumble?.(k, k * .8, 90 + k * 200); }
  shake(k, at) { const d = at.distanceTo(this.player.pos); this.shakeBy(k * clamp(1 - d / 2600, 0, 1)); }

  // The wingman flies the same aircraft with the same brain. He cannot be lost, only sent home.
  wing(how) {
    const p = this.player; if (how === 'none') { if (this.wingman) this.wingman.gone = true; this.wingman = null; this.awayT = 0; return; } if (how === 'away') { if (this.wingman) { this.wingman.brain.ready = false; this.wingman.brain.leader = null; this.wingman.brain.home = new Vector3(p.pos.x + 6000, 5200, p.pos.z + 3000); this.awayT = 16; } return; }
    if (this.campaign.leg?.id === 'obsidian') return; if (this.wingman && !this.wingman.gone) { this.awayT = 0; this.wingman.brain.ready = true; this.wingman.brain.leader = p; return; }
    const w = this.wingman = new Unit('sb3d', 0); w.name = 'Magpie'; w.power = .4; w.armour = .06; const near = how === 'with'; p.point(near ? 34 : 260, near ? -4 : 60, near ? 24 : 620, v1); v1.y = Math.max(v1.y, this.world.roof(v1.x, v1.z) + 60); w.f.reset(v1.x, v1.y, v1.z, p.f.heading, p.f.tas + (near ? 0 : 60)); w.prev.copy(w.pos); w.brain = new Fighter(w, this, 'friend', { leader: p, slot: [34, -3, 22] }); w.brain.range = 5200; w.gun = new Gun('gau', { damage: 5 }); w.f.pilot.off = true; this.units.push(w); this.awayT = 0;
  }

  // --- sound, with distance and direction, and thunder that arrives late -------------------------------------------------
  sfx(name, pos, gain = 1) { const c = this.engine.camera.position; if (!pos) { this.sound.play(name, { gain }); return; } const d = pos.distanceTo(c); if (d > 9000) return; const late = (name === 'boom' || name === 'bigboom' || name === 'thunder') && d > 500 ? d / 340 * .6 : 0; if (late > 0) { if (this.echo.length < 12) this.echo.push({ t: late, name, x: pos.x, y: pos.y, z: pos.z, gain }); return; } this.play(name, pos.x, pos.y, pos.z, gain); }
  play(name, x, y, z, gain) { const c = this.engine.camera, d = Math.hypot(x - c.position.x, y - c.position.y, z - c.position.z), k = gain / (1 + d / (name === 'bigboom' || name === 'thunder' ? 1400 : name === 'boom' ? 700 : 260)); if (k < .012) return; v4.set(x, y, z).sub(c.position).normalize(); v3.set(1, 0, 0).applyQuaternion(c.quaternion); const o = this.so ||= { gain: 0, pan: 0, dist: 0, rate: 1 }; o.gain = Math.min(1.2, k); o.pan = clamp(v4.dot(v3) * .85, -1, 1); o.dist = d; o.rate = .94 + this.rnd() * .12; this.sound.play(name, o); }
  tones() { for (const t of ['seek', 'locked', 'incoming', 'stall']) this.sound.tone(t, false); this.lockTone = ''; this.inTone = this.stTone = false; }

  // --- what happens when things are hit -------------------------------------------------------------------------------------
  onHit(u, from, amount, pos, type, part) {
    if (u === this.player) return this.wounded(from, amount, pos, type); if (u === this.wingman && u.hp < u.max * .35) { u.hp = u.max; this.chat('wingHit', 'MAGPIE', ['I am hit, I am fine, I am very annoyed.', 'They got my wing. Still flying. Mostly.'], 40); }
    const P = u.parts[part]; if (P?.immune) { if (this.fx.shieldHit) this.fx.shieldHit(u.pos, u.radius * .62, pos, 0x9060ff, type === 'gun' ? .5 : 2); if (from === this.player) { this.state.hits = Math.max(this.state.hits, .35); this.chat('immune', 'HALE', ['That is just the shield. Go for the turrets.', 'You are hitting armour. Pick something that is open.'], 16); } return; }
    if (type === 'gun') { this.fx.sparks(pos, v3.copy(from?.pos || pos).sub(pos).normalize(), 6); if (u.k.ship || u.boss || u.kind === 'anvil') this.fx.explosion(pos, .12, u.vel); }
    if (from === this.player) { if (type === 'gun') this.stats.hit++; this.state.hits = 1; if (this.time - this.hitT > .05) { this.hitT = this.time; this.sound.play('hit', { gain: .5, pan: 0 }); } if (!u.boss) u.brain && (u.brain.seen = Math.max(u.brain.seen || 0, 1)); }
  }
  wounded(from, amount, pos, type) {
    const p = this.player, S = this.state; this.hitAt = this.time; if (this.over === 'win' || this.rig.cine?.hold) { p.hp = Math.min(p.max, p.hp + amount); return; } const soak = Math.min(this.shield, amount * p.armour); this.shield -= soak; p.hp = Math.min(p.max, p.hp + soak); this.stats.damage += Math.max(0, amount * p.armour - soak); S.hurt = Math.min(1, S.hurt + .25 + amount * .02); if (from) { const a = Math.atan2(from.pos.x - p.pos.x, -(from.pos.z - p.pos.z)) - p.f.heading; S.hurtAng = a; } this.shakeBy(clamp(.12 + amount * .012, 0, .8)); this.sound.play('hurt', { gain: clamp(.4 + amount * .02, 0, 1), pan: 0 }); if (type === 'missile') this.chat('hurt', 'HALE', ['You are hit, Comet. Talk to me.', 'That one connected. Check your engines.'], 18); if (p.hp > 0) p.alive = true;
    if (p.hp < 30 && p.hp > 0) this.chat('low', 'HALE', ['You are coming apart. Break off, let the shield build.', 'One more like that and you walk home, Comet.'], 26);
  }
  onKill(u, from, type, pos) {
    if (u === this.player) { if (this.player.hp > 0) return; this.die('Shot down.'); return; } if (u === this.wingman) { u.hp = u.max; u.alive = true; return; }
    const fx = this.fx, mine = from === this.player, p = u.pos; this.director.leave(u); if (this.selected === u) { this.selected = null; this.lock = 0; }
    if (u.boss) return this.bossDown(u); const near = p.distanceTo(this.player.pos);
    if (u.rock) { fx.explosion(p, .9 * (u.scale || 1), v1.copy(u.vel).multiplyScalar(.4)); this.sfx('boom', p, 1); u.gone = true; if (mine) this.points(u, 50); return; }
    if (u.k.ship) { fx.explosion(u.point(0, 6, -20, v1), 3, u.vel); fx.explosion(u.point(0, 6, 34, v1), 2.4, u.vel); this.sfx('bigboom', p, 1.2); u.falling = 40; u.tilt = { x: 0, z: 0, s: this.rnd() < .5 ? 1 : -1 }; for (const m of u.brain.mounts || []) m.gun.firing = false; }
    else if (u.kind === 'wasp') { fx.explosion(p, .5, v1.copy(u.vel).multiplyScalar(.4)); this.sfx('boom', p, .7); u.gone = true; }
    else if (!u.f) { fx.explosion(p, 1.6); this.sfx('boom', p, 1.1); u.gone = true; }
    else { const big = u.kind === 'anvil' || u.kind === 'howler', drop = big || this.rnd() < .55 && type !== 'crash'; fx.explosion(p, big ? 2.4 : 1.1, v1.copy(u.vel).multiplyScalar(.5)); this.sfx(big ? 'bigboom' : 'boom', p, 1.1); if (drop) { u.falling = big ? 14 : 7; u.f.dmg.engine = 0; u.spinTo = (this.rnd() < .5 ? -1 : 1) * (big ? .25 : 1); u.f.dmg.tail = .3; } else u.gone = true; }
    if (type === 'crash') { if (near < 2500) this.points(u, .5, true); this.chat('crash', 'MAGPIE', ['It flew into the ground. I am counting it.', 'Gravity one, robots nil.'], 25); return; }
    if (mine) this.points(u, 1, true, type, near); else if (from === this.wingman) { this.score += u.k.score * .3; this.chat('wing', 'MAGPIE', ['Splash one. That is me, by the way.', 'Got him. You can thank me later.', 'One less.'], 16); }
  }
  points(u, k, count = false, type = '', near = 0) {
    const s = this.stats; if (count) { s.kills++; this.bump(8); } let n = (u.k.score || 50) * (k > 1 ? 1 : k) * this.combo; if (type === 'gun' && u.f) n *= 1.25; this.score += n; if (!count) return; const big = ['anvil', 'howler', 'destroyer', 'ace'].includes(u.kind);
    if (near < 90 && type === 'gun') { this.shakeBy(.35); this.chat('close', 'MAGPIE', ['You flew through that one. Actually through it.', 'You have paint on your nose that is not yours.'], 30); } else if (big) this.chat('big', 'HALE', ['Good kill. Good kill.', 'That is a big one down.', 'Confirmed. Beautiful.'], 8); else this.chat('kill', 'MAGPIE', ['Splash one.', 'Nice shooting.', 'That is a kill.', 'Good hit, good hit.', 'He is done.'], 15, .6);
    if (this.combo === 5) this.chat('combo', 'HALE', ['Five in a row. Leave some for the paperwork.'], 60);
    if (big && near > 160 && near < 2600 && this.calmHere()) { this.film('kill', 2.6, u); this.slowMo(.4, 1.5); }
  }
  bump(secs) { this.combo = this.comboT > 0 ? Math.min(8, this.combo + 1) : 1; this.comboT = secs; this.stats.best = Math.max(this.stats.best || 1, this.combo); }
  // Safe to look away for two seconds?
  calmHere() { const p = this.player; if (this.pull || p.lockedBy > 0 || p.pos.y - this.floor < 220 || this.over) return false; for (const u of this.units) if (u.team === 1 && u.alive && !u.rock && u.f && u.pos.distanceTo(p.pos) < 900) return false; return true; }
  bossDown(u) { this.finale = .001; this.score += u.k.score; this.stats.kills++; u.falling = 60; u.vel.multiplyScalar(.6); for (const q of this.units) if (q.team === 1 && q !== u && q.alive) { if (q.f) q.brain.ready = false; } this.weapons.clear(); this.slowMo(.22, 4.2); this.film('kill', 6.5, u); this.shakeBy(1); this.boss = null; this.auto = 9; }
  die(cause) { const p = this.player; if (this.over) return; p.alive = false; p.hp = 0; this.fx.explosion(p.pos, 1.6, v1.copy(p.vel).multiplyScalar(.2)); this.sfx('bigboom', p.pos, 1.1); this.shakeBy(1); this.film('death', 1e9, null, { hold: true }); this.stats.damage += 100; this.lose(cause); }
  onLaunch(m) { this.vis.missile(m); if (m.target === this.player) { this.chat('launch', 'MAGPIE', ['Missile, missile! Break!', 'They fired on you. Flares!', 'Missile inbound, Comet. Turn hard, late.'], 7); } }
  onDefeat(m, t, why) { if (t !== this.player) return; this.score += 40; this.dodged = 0; if (why === 'mask' || why === 'ground') this.chat('mask', 'HALE', ['It hit the hill. Good thinking.', 'Lost you behind the terrain. Good.'], 20); else this.chat('dodge', 'MAGPIE', ['It went for the flares.', 'Missed you. I had my eyes closed.', 'Shook it. Nice.'], 18, .7); }
  onIntent(u, i) { const p = this.player; if (u.team !== 1) return; const d = u.pos.distanceTo(p.pos); if (d > 3200) return; const six = v1.copy(u.pos).sub(p.pos).normalize().dot(p.fwd) < -.5; if (i === 'attack' && six) this.chat('six', 'MAGPIE', ['On your six, Comet!', 'Behind you, he is behind you!', 'Check six. Break!'], 14); else if (i === 'dive') this.chat('dive', 'HALE', ['One is diving. Catch it.', 'There, it broke from the flock.'], 12, .6); else if (i === 'extend' && six === false) this.chat('extend', 'MAGPIE', ['He is running. Let him, or do not.'], 40, .3); else if (i === 'wind') this.chat('wind', 'HALE', ['It is lining up on you. Get ready to break.'], 12); else if (i === 'charge') this.chat('charge', 'HALE', ['It is charging! Move!'], 8); else if (i === 'vent') this.chat('vent', 'HALE', ['It is venting. Core is open, now!'], 8); else if (i === 'swat') this.chat('swat', 'HALE', ['Its guns shot your missile down. Get closer, or take the guns.'], 25); }
  onPart(u, p) { if (p.name[0] === 't') this.chat('turret', 'HALE', ['Turret down.', 'That is another turret.'], 6, .7); this.score += 150 * this.combo; this.bump(9); }

  // --- the simulation --------------------------------------------------------------------------------------------------------
  update(dt) {
    dt = Math.min(dt, .05); this.engine.shakeK = this.rig.calm ? .3 : 1; const S = this.input.s;
    if (!this.playing) return; if (this.paused) { this.rig.update(dt, 0); this.frameEnd(0); return; }
    if (this.slowFor > 0) { this.slowFor -= dt; if (this.slowFor <= 0) this.slowTo = 1; } this.slow += (this.slowTo - this.slow) * (1 - Math.exp(-dt * 7)); const sdt = this.rig.photo ? 0 : dt * this.slow; this.controls(dt, sdt); this.acc += sdt; let n = 0; while (this.acc >= STEP && n < 9) { this.acc -= STEP; this.step(STEP); n++; } if (n === 9) this.acc = 0; const a = this.acc / STEP; for (const u of this.units) if (u.f) u.f.interpolate(a);
    if (sdt > 0) { this.campaign.update(sdt); this.housekeeping(sdt, dt); } this.rig.update(dt, sdt); this.vis.update(a, sdt); this.fx.update(sdt); this.world.update?.(sdt); this.radioStep(dt); this.voice(sdt); this.frameEnd(dt); if (S.view && !this.rig.cine?.hold) this.rig.next();
  }
  // The mouse moves a point fixed in the world and the jet flies to it. Stick, keys and touch push the point ahead of the nose.
  controls(dt, sdt) {
    const S = this.input.s, p = this.player, f = p.f, c = f.ctl, cam = this.engine.camera; if (sdt <= 0) return; if (S.throttleSet >= 0) c.throttle = S.throttleSet; else c.throttle = clamp(c.throttle + S.throttle * dt * .55, 0, 1); const ax = S.aimX, ay = S.aimY;
    if (this.auto > 0) { this.auto -= dt; this.steerAuto(); this.lastAx = ax; this.lastAy = ay; this.trigger = false; if (this.rig.cine && !this.rig.cine.hold && (S.fire || S.view || S.missile) && this.rig.cine.t > .5) { this.rig.cut(); this.auto = 0; this.rig.snap = true; S.view = false; } return; }
    c.path = false; c.gLimit = 99; c.mode = S.direct ? 'stick' : 'aim'; c.pitch = S.pitch; c.roll = S.roll; c.yaw = S.yaw; c.burner = S.boost; c.brake = S.brake ? 1 : 0; c.override = S.brake && S.boost; this.trigger = S.fire;
    if (S.direct) this.aim.copy(f.fwd); else if (S.device === 'mouse') {
      let mx = S.moveX, my = S.moveY; if (mx === undefined) { mx = ax - (this.lastAx ?? ax); my = ay - (this.lastAy ?? ay); const r = Math.hypot(ax, ay); if (r > .93) { const k = (r - .9) * 9 * dt; mx += ax / r * k; my += ay / r * k; } }
      const k = .46 * (cam.fov / 64); v1.set(0, 1, 0).applyQuaternion(cam.quaternion); v2.set(1, 0, 0).applyQuaternion(cam.quaternion); this.aim.applyQuaternion(q1.setFromAxisAngle(v1, -mx * k)).applyQuaternion(q1.setFromAxisAngle(v2, my * k)).normalize(); const lim = this.rig.view === 'cockpit' ? .60 : 1.25, off = this.aim.angleTo(f.fwd); if (off > lim) { v1.crossVectors(f.fwd, this.aim).normalize(); this.aim.copy(f.fwd).applyQuaternion(q1.setFromAxisAngle(v1, lim)); }
    } else { const h = Math.atan2(f.fwd.x, -f.fwd.z), el = Math.asin(clamp(f.fwd.y, -1, 1)); if (Math.abs(el) < 1.2) { e1.set(clamp(el + ay * .46, -1.5, 1.5), -(h + ax * .5 / Math.max(.4, Math.cos(el))), 0); this.aim.set(0, 0, -1).applyEuler(e1); } else this.aim.copy(f.fwd).addScaledVector(f.right, ax * .46).addScaledVector(f.up, ay * .46).normalize(); }
    this.lastAx = ax; this.lastAy = ay; c.aim.copy(this.aim); if (S.missile) this.wantMissile = true; if (S.flare) this.popFlares(); if (S.target) this.nextTarget();
  }
  // Hands off: hold a safe path while the film cameras have the picture.
  steerAuto() { const p = this.player, f = p.f, c = f.ctl, A = this.pilot ||= new Fighter(p, this, 'friend', { ready: false }); p.brain = null; p.gun = this.gunMine ||= p.gun; if (this.autoT === undefined || this.time - this.autoT > .05) { this.autoT = this.time; A.u = p; A.dir.set(p.vel.x, p.vel.y * .3, p.vel.z).normalize(); if (this.lap) { A.dir.applyQuaternion(q1.setFromAxisAngle(UP, .12)); A.dir.y = clamp((1300 - p.pos.y) / 4000, -.1, .22) * (f.thin ? 0 : 1); A.dir.normalize(); } A.path = true; A.gl = 4; A.avoid(120); c.mode = 'aim'; c.path = true; c.aim.copy(A.dir); c.gLimit = A.gl; } c.burner = p.f.tas < 200; c.throttle = Math.max(c.throttle, .7); c.brake = 0; c.override = false; c.roll = c.yaw = 0; this.aim.copy(p.fwd); }
  popFlares() { const p = this.player; if (p.flares <= 0 || (this.flareT || 0) > this.time) return; p.flares--; this.flareT = this.time + .7; this.flareN = 3; this.sound.play('flare', { gain: .8 }); }
  nextTarget() { let best = null, first = null, a = 1e9, b = 1e9; const k = this.selected ? this.order(this.selected) : -1; for (const u of this.units) { if (!this.valid(u)) continue; const o = this.order(u); if (o < b) { b = o; first = u; } if (o > k && o < a) { a = o; best = u; } } this.selected = best || first; this.lock = 0; this.manual = this.time + 12; this.sound.play('ui', { gain: .4 }); }
  order(u) { return v1.copy(u.pos).sub(this.player.pos).normalize().angleTo(this.player.fwd) + u.id * 1e-7; }
  valid(u) { return u.team === 1 && u.alive && !u.gone && !u.rock && u.pos.distanceTo(this.player.pos) < (this.jam ? 3500 : 14000); }

  step(dt) {
    this.tick++; this.time += dt; const U = this.units, w = this.world, p = this.player, f = p.f;
    for (let i = 0; i < U.length; i++) { const u = U[i]; u.prev.copy(u.pos); u.lastHit += dt; }
    if (p.alive) { f.agl = p.pos.y - this.floor; f.step(dt, this.env); this.guns(dt); if ((this.tick % 6) === 0) this.seek(dt * 6); this.bumpWorld(dt); }
    for (let i = 0; i < U.length; i++) {
      const u = U[i]; if (u.player || u.gone) continue; const b = u.brain;
      if (u.alive) { if (b?.think && (this.tick + u.id) % 6 === 0) b.think(dt * 6); if (u.f && u.alive) { u.f.agl = u.pos.y; u.f.step(dt, null); } b?.act?.(dt); if (u.f && (this.tick + u.id) % 5 === 0 && u.pos.y < 3000 && u.pos.y < w.roof(u.pos.x, u.pos.z) + 1.5 && u !== this.wingman) { u.hp = 0; u.alive = false; this.fx.explosion(u.pos, 1.2); this.onKill(u, null, 'crash', u.pos); u.gone = true; } }
      else if (u.falling > 0) this.fall(u, dt); else u.gone = true;
      if (u.rock && (u.pos.y < p.pos.y - 5000 || u.pos.distanceToSquared(p.pos) > 1.2e8)) u.gone = true;
    }
    this.weapons.step(dt); if (p.alive && (this.tick & 1)) this.bumpUnits();
  }
  // Dying machines come down the way they lived: under the same physics, without an engine.
  fall(u, dt) {
    u.falling -= dt; const w = this.world; if (u.k.ship) { u.tilt.x += dt * .004; u.tilt.z += dt * .011 * u.tilt.s; u.pos.y -= dt * (40 - u.falling) * .035; if (u.falling < 0) u.gone = true; return; }
    if (u.boss) { u.brain.act(dt); u.tilt ||= { x: 0, z: 0, s: 1 }; return; }
    const c = u.f.ctl; c.mode = 'stick'; c.pitch = -.12; c.roll = u.spinTo; c.throttle = 0; c.burner = false; u.f.step(dt, null); if (u.falling < 0 && u.kind !== 'anvil' && u.kind !== 'howler' && u.pos.y > 300) { this.fx.explosion(u.pos, .9, v1.copy(u.vel).multiplyScalar(.5)); this.sfx('boom', u.pos, .8); u.gone = true; return; }
    const g = w.roof(u.pos.x, u.pos.z); if (u.pos.y < g + 2) { const water = g <= .2; this.fx.explosion(v1.set(u.pos.x, g + 2, u.pos.z), u.radius > 20 ? 3.4 : 1.7); if (water) this.fx.splash(v1, 6); else this.fx.dust(v1, 4); this.sfx('bigboom', u.pos, 1); this.shake(.5, u.pos); u.gone = true; }
  }
  guns(dt) {
    const p = this.player, g = p.gun, f = p.f; p.point(.75, .35, -5.5, v1); const n = this.weapons.fire(p, g, v1, p.fwd, p.vel, dt, this.trigger && !this.over); if (n) { this.stats.fired += n; if ((this.bang = (this.bang || 0) + n) >= 2) { this.bang = 0; this.fx.muzzle(v1, p.fwd, p.vel); this.sound.play('gun', this.gunO ||= { gain: .75, pan: .06 }); } this.engine.rumble = .55; f.q -= .0011 * n; f.r += .0005 * n * (this.rnd() - .3); }
    if (this.flareN > 0 && (this.flareAt = (this.flareAt || 0) - dt) <= 0) { this.flareN--; this.flareAt = .16; this.weapons.flare(p); }
    if (this.wantMissile) { this.wantMissile = false; this.launch(); }
  }
  launch() { const T = this.selected, k = this.pick; if (this.over || this.racks[k] <= 0) { this.sound.play('uiback', { gain: .5 }); return; } if (!T || this.lock < 1) { this.sound.play('uiback', { gain: .5 }); return; } const p = this.player, side = this.racks[k] % 2 ? 1 : -1; this.racks[k]--; p.point(side * 2.6, -.8, 0, v1); this.weapons.launch(p, k, T, v1, p.fwd, 12); this.fx.flash(v1, 12); this.sound.play('missile', { gain: .9, pan: side * .3 }); this.shakeBy(.16); this.lock = .55; this.stats.shots = (this.stats.shots || 0) + 1; }
  // Picks a target near the nose, builds the lock, works out where the gun has to point.
  seek(dt) {
    const p = this.player, f = p.f; let T = this.selected; if (T && !this.valid(T)) T = this.selected = null; if (!T || (this.manual || 0) < this.time && this.lock < .3) { let best = 1.05, b = T; for (const u of this.units) { if (!this.valid(u)) continue; v1.copy(u.pos).sub(p.pos); const d = v1.length(), a = v1.angleTo(p.fwd), s = a + d / 16000 + (u === T ? -.12 : 0) + (u.kind === 'wasp' && u.brain?.dive ? -.1 : 0); if (s < best) { best = s; b = u; } } if (b !== T) { this.selected = T = b; this.lock = 0; } }
    this.leadOn = false; let tone = ''; if (T) {
      v1.copy(T.pos); if (T.boss) this.weakSpot(T, v1); else if (T.k.ship) v1.y += 12; const d = v1.distanceTo(p.pos), a = v2.copy(v1).sub(p.pos).angleTo(p.fwd); if (d < 1900) { const t = lead(p.pos, p.vel, T, p.gun.t, this.leadDir, T.vel, T.acc, v1); this.leadOn = t > 0; }
      const heat = T.heat >= .5 && !T.k.ship; this.pick = this.racks.dart > 0 && d < 4300 && heat || this.racks.lance <= 0 ? 'dart' : 'lance'; const M = MISSILES[this.pick], ok = !this.jam && this.racks[this.pick] > 0 && d < M.range && d > M.min * .6 && a < M.cone && (this.tick % 24 || !this.world.hit(p.pos, v1, null)); this.lock = clamp(this.lock + (ok ? dt / (M.lock * (1 - .14 * this.up.weapons)) : -dt * 2.2), 0, 1); tone = ok ? this.lock >= 1 ? 'locked' : 'seek' : '';
    } else this.lock = 0;
    if (tone !== this.lockTone) { if (this.lockTone) this.sound.tone(this.lockTone, false); if (tone) this.sound.tone(tone, true); if (tone === 'locked') this.sound.play('lock', { gain: .5 }); this.lockTone = tone; }
  }
  weakSpot(b, out) { const p = this.player.pos; let best = 1e18; for (const q of b.parts) { if (q.immune || q.dead || q.name === 'hull' || q.name === 'wings') continue; b.point(q.x, q.y, q.z, v2); const d = v2.distanceToSquared(p); if (d < best) { best = d; out.copy(v2); } } return out; }

  // Ground, water, buildings, bridges. A flat touch on the sea is a fright, not the end.
  bumpWorld(dt) {
    const p = this.player, w = this.world, P = p.pos, v = p.vel, f = p.f; if ((this.tick % 4) === 0) { const g = w.roof(P.x, P.z); this.floor = g; } if (P.y > 2700) return;
    if (this.auto > 0 && this.lap) { if (P.y < this.floor + 20) P.y = this.floor + 20; return; } if (this.tick & 1) return; v1.copy(p.prev).addScaledVector(v, -dt); v2.copy(P).addScaledVector(p.fwd, 8); const hit = w.hit(v1, v2, v3);
    if (hit) { if (hit === 'water' && v.y > -16 && p.up.y > .55 && p.hp > 25) { P.y = Math.max(P.y, 2.5); v.y = Math.abs(v.y) * .35 + 5; v.multiplyScalar(.965); this.fx.splash(v3, 4); this.sfx('splash', P, 1); this.shakeBy(.7); this.weapons.damage(p, null, 16, v3, 'water', 0); this.chat('skim', 'MAGPIE', ['That was the water. You touched the water.'], 20); if (p.hp <= 0) this.die('Hit the sea.'); return; }
      this.die(hit === 'water' ? 'Hit the sea.' : hit === 'building' ? 'Hit a building.' : 'Hit the ground.'); return; }
    if ((this.tick % 6) === 1) for (let i = -1; i <= 1; i += 2) { p.point(i * 6.2, 0, 3, v2); if (w.hit(P, v2, v3)) { this.fx.sparks(v3, v1.copy(v).multiplyScalar(-1).normalize(), 24); this.shakeBy(.8); this.sfx('hurt', P, 1); v.addScaledVector(p.right, -i * 14); f.p += i * -1.2; this.weapons.damage(p, null, 34, v3, 'scrape', i < 0 ? 2 : 3); if (p.hp <= 0) this.die('Clipped a wall.'); return; } }
  }
  bumpUnits() {
    const p = this.player; for (const u of this.units) {
      if (u === p || u.gone || !u.alive || u.team === 0) continue; const q = u.pos, R = u.radius + 9, dx = p.pos.x - q.x, dy = p.pos.y - q.y, dz = p.pos.z - q.z; if (Math.abs(dx) > R + 12 || Math.abs(dy) > R + 12 || Math.abs(dz) > R + 12) { if (u.f && !u.near && dx * dx + dy * dy + dz * dz < 4200) u.near = this.time; continue; }
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz), rel = v1.copy(p.vel).sub(u.vel).length(); if (d < 65 && rel > 260 && (this.whoosh || 0) < this.time) { this.whoosh = this.time + .8; this.sfx('whoosh', q, 1); this.shakeBy(.3); }
      if (u.strike(p.prev.x - u.prev.x, p.prev.y - u.prev.y, p.prev.z - u.prev.z, dx, dy, dz, 3.4, this.hx ||= { t: 0 }) < 0) continue; if ((u.bumped || -9) + 1.2 > this.time) continue; u.bumped = this.time; const hurt = u.boss ? 70 : u.rock ? 30 : u.kind === 'wasp' ? 24 : u.k.ship ? 200 : 60; this.weapons.damage(p, u, hurt, v2.copy(p.pos), 'ram', 0); if (!u.boss && !u.k.ship) this.weapons.damage(u, p, 400, v2.copy(q), 'ram', 0); else p.vel.addScaledVector(v3.set(dx, dy, dz).normalize(), 90); this.shakeBy(1); if (p.hp <= 0) this.die(u.rock ? 'Hit a meteor.' : 'Collision.');
    }
  }

  // --- things that only need doing once a frame ---------------------------------------------------------------------------------
  housekeeping(sdt, dt) {
    const p = this.player, f = p.f, s = this.stats, L = this.campaign.leg, env = this.env, W = this.world.mood?.wind || this.engine.wind; if (this.over !== 'win') { s.time += sdt; s.missionTime = (s.missionTime || 0) + sdt; } if (p.alive && p.pos.y - this.floor < 61 && !this.lap) s.low += sdt;
    for (let i = this.units.length - 1; i >= 0; i--) { const u = this.units[i]; if (u.gone && u !== p) { this.vis.drop(u); if (u === this.selected) this.selected = null; this.units.splice(i, 1); } }
    if (this.comboT > 0 && (this.comboT -= sdt) <= 0) this.combo = 1; if (p.lastHit > 6 && p.alive) this.shield = Math.min(this.shieldMax, this.shield + sdt * this.shieldMax * (.09 + .025 * this.up.armour)); if (this.awayT > 0 && (this.awayT -= sdt) <= 0 && this.wingman) { this.wingman.gone = true; this.wingman = null; }
    if (W) env.wind.set(W[0] * .5, 0, W[1] * .5); env.gust = L?.storm ? 5.5 : L?.id === 'fjord' ? 1.6 : .7; f.ram += ((this.dash && f.wetness > .5 && f.mach > .95 ? 1 : 0) - f.ram) * (1 - Math.exp(-sdt * .8)); this.engine.rumble = Math.max((this.engine.rumble || 0) * Math.exp(-dt * 14), f.buffet * .8 + f.ram * .22 + f.wetness * .06 + (this.lap ? 0 : env.gust * .03));
    if (p.alive && p.pos.y - this.floor < 16 && this.floor <= .2 && f.tas > 120 && (this.wake = (this.wake || 0) + sdt) > .05) { this.wake = 0; this.fx.splash(v1.set(p.pos.x - p.vel.x * .06, .3, p.pos.z - p.vel.z * .06), .55 + (16 - p.pos.y) * .05); }
    if (f.boom) { this.sound.play('sonic', { gain: .8 }); this.shakeBy(.5); this.fx.ring(p.pos, 26, 0xc8d8ff, .5); } for (const u of this.units) if (u.f && u.f.boom && u !== p) this.sfx('sonic', u.pos, .8);
    if (L?.storm && (this.bolt = (this.bolt ?? 4) - sdt) <= 0) { this.bolt = 2.4 + this.rnd() * 6; const a = this.rnd() * 6.28, r = 1500 + this.rnd() * 6500; v1.set(p.pos.x + Math.cos(a) * r, 1500 + this.rnd() * 900, p.pos.z + Math.sin(a) * r); v2.set(v1.x + (this.rnd() - .5) * 700, 0, v1.z + (this.rnd() - .5) * 700); v2.y = this.world.roof(v2.x, v2.z); this.fx.lightning(v1, v2, .7 + this.rnd() * .6); this.sfx('thunder', v2, 1.6); }
    for (let i = this.echo.length - 1; i >= 0; i--) { const e = this.echo[i]; if ((e.t -= sdt) <= 0) { this.echo.splice(i, 1); this.play(e.name, e.x, e.y, e.z, e.gain); } }
    // ground coming up: would a six-g pull still clear it?
    const V = f.tas, sink = -p.vel.y; this.pull = false; if (p.alive && P_low(p) && !this.auto) { const t = 2.1, g = this.world.ground(p.pos.x + p.vel.x * t, p.pos.z + p.vel.z * t), loss = sink > 0 ? sink * .7 + V * V * (1 - Math.sqrt(Math.max(0, 1 - Math.min(1, sink * sink / (V * V))))) / 49 : 0; this.pull = p.pos.y - loss - (sink > 0 ? 25 : 0) < this.floor || p.pos.y + p.vel.y * t < g - 5 && p.pos.y - this.floor > 0 && g > 12; } if (this.pull && !(this.pullT > this.time)) { this.pullT = this.time + 1.1; this.sound.play('pull', { gain: .9 }); }
    if (this.over === 'lose' && (this.overT += dt) > 2.6 && !this.told) { this.told = true; this.emit('lose', { ...this.result(), win: false, reason: this.reason, cause: this.reason }); } if (this.over !== 'lose') this.told = false;
    if (this.finale) this.ending(sdt, dt); if (this.over === 'win') { this.overT += dt; const R = this.pending; if (R && this.overT > (R.last ? 1.5 : 2.5)) { this.pending = null; this.waiting = !R.last; this.emit('win', R); if (R.last) this.emit('campaign', R); else this.askAt = this.overT + 5; } if (this.waiting && this.askAt && this.overT > this.askAt) { this.askAt = 0; if (!this.emit('upgrade', { level: this.level, options: R?.options || this.options() }) && !this.fns.win?.length) this.upgrade(this.options().sort((a, b) => a.stars - b.stars)[0]?.id); } }
    this.near = nearest(p.pos, this.world.regions); const S = this.fxP ||= this.engine.pFinal?.u.uFxP.value; if (S) { S.x = .012 + .05 * f.ram + .02 * this.engine.rumble; S.y = 0; S.z = clamp(f.pilot.black, 0, .97) * (p.alive ? 1 : 0); } this.focus.copy(f.rPos);
  }
  // Obsidian comes apart in stages, then the light arrives.
  ending(sdt, dt) { const u = this.units.find(q => q.boss); this.finale += sdt; if (!u) return; if ((this.pop = (this.pop || 0) - sdt) <= 0 && this.finale < 3.4) { this.pop = .16; const p = u.parts[Math.floor(this.rnd() * u.parts.length)]; u.point(p.x + (this.rnd() - .5) * 60, p.y, p.z + (this.rnd() - .5) * 80, v1); this.fx.explosion(v1, 2 + this.rnd() * 2, u.vel); this.sfx('boom', v1, 1); } if (this.finale > 3.6 && !u.gone) { this.fx.explosion(u.pos, 8, u.vel); this.fx.explosion(u.point(0, 0, 80, v1), 6, u.vel); this.fx.explosion(u.point(0, 0, -80, v1), 6, u.vel); this.fx.flash(u.pos, 400); this.sfx('bigboom', null, 1); this.shakeBy(1); u.gone = true; this.say('HALE', 'Every drone on the board just went quiet. All of them. Comet... it is over.'); this.say('MAGPIE', 'Come home. Breakfast is on me. On all of us.'); this.finale = 0; } }
  radioStep(dt) { if (this.radio) { if ((this.radioT -= dt) <= 0) this.radio = null; return; } if ((this.hush = (this.hush || 0) - dt) > 0) return; const l = this.lines.shift(); if (!l) return; this.radio = l; l.id = ++this.rid; if (this.jam && l.who === 'Hale') l.text = l.text; this.radioT = 1.3 + l.text.length * .052; this.hush = .35; this.sound.play('radio', { gain: .55 }); }
  voice(dt) { const f = this.player.f, S = this.sound, o = this.eo ||= { throttle: 0, burner: 0, speed: 0, mach: 0, g: 1, inside: true, buffet: 0, slow: 1 }; o.throttle = this.player.alive ? f.power : 0; o.burner = this.player.alive ? f.wetness : 0; o.speed = f.tas; o.mach = f.mach; o.g = f.nz; o.inside = this.rig.inside; o.buffet = f.buffet; o.slow = this.slow; S.engine(o); const inb = this.player.lockedBy > 0 && this.player.alive; if (inb !== this.inTone) S.tone('incoming', this.inTone = inb); const st = f.stall > .5 && this.player.alive && this.player.pos.y < 16000; if (st !== this.stTone) S.tone('stall', this.stTone = st); this.paint = Math.max(0, (this.paint || 0) - dt * 2); if (this.paint > .15 && !inb && (this.warnT || 0) < this.time) { this.warnT = this.time + .95 - .7 * this.paint; S.play('warn', { gain: .28 + .2 * this.paint, rate: 1 + this.paint * .4 }); } }
  frameEnd(dt) {
    const c = this.engine.camera, f = this.player.f; c.updateMatrixWorld(); c.updateProjectionMatrix(); const k = this.cockpit; if (k) { k.visible = this.rig.inside && this.player.alive; if (k.visible) { v1.copy(this.rig.head).applyQuaternion(f.rQuat); k.position.copy(v1).negate(); k.quaternion.copy(f.rQuat); const C = this.cp; if (C.stick) { C.stick.rotation.x = C.sx - f.de * .5; C.stick.rotation.z = C.sz - f.da * .5; } if (C.throttle) C.throttle.position.z = C.tz - f.ctl.throttle * .09; } if (this.engine.overlay) this.engine.overlay.visible = k.visible; }
    if (this.screens && this.hud.dirty >= 0) { const t = this.screens[this.hud.dirty]; if (t) t.needsUpdate = true; } this.hs.fill(dt);
  }
  // Photo mode: the world holds its breath while the camera moves.
  photo(on, o = {}) { const r = this.rig; if (!on) { r.photo = null; r.snap = true; return; } r.photo = { yaw: o.yaw ?? Math.PI - this.player.f.heading + .6, pitch: o.pitch ?? -.18, dist: o.dist ?? 26, fov: o.fov ?? 45, roll: o.roll ?? 0, ...(r.photo || {}), ...(o.fov ? { fov: o.fov } : {}) }; }
  photoMove(dx, dy, zoom = 0) { const h = this.rig.photo; if (!h) return; h.yaw -= dx; h.pitch = clamp(h.pitch - dy, -1.4, 1.4); h.dist = clamp(h.dist * (1 + zoom), 9, 220); }
}
const P_low = p => p.pos.y < 3200, nearest = (q, R) => { let b = '', d = 1e18; for (const n in R) { const e = (R[n].x - q.x) ** 2 + (R[n].z - q.z) ** 2; if (e < d) { d = e; b = n; } } return b; };
