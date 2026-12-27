// The game: runs the simulation at a fixed 120 steps a second whatever the screen does, and ties flying, fighting, the
// campaign, cameras, sound and effects together.
//
//   const game = new Game({ engine, world, fx, sound, input, hud }); await game.load();
//   await game.start(level, upgrades)      level 0..4, upgrades { engine, weapons, armour } 0..3 each
//   every frame: input.update(dt); game.update(dt); hud.draw(game.state, dt); engine.render(dt, game.focus);
//   game.on(event, fn): win, lose, upgrade, checkpoint, campaign, feat   game.restart(), game.stop(), game.upgrade(id)
import { Vector3, Quaternion, Euler, CanvasTexture, SRGBColorSpace } from 'three';
import { STEP } from './flight.js';
import { Unit, boxes } from './units.js';
import { Weapons, Gun, MISSILES, lead } from './weapons.js';
import { Director, Skyline, Fighter, Pilot } from './enemies.js';
import { Swarm } from './swarm.js';
import { Nova } from './nova.js';
import { Duck } from './duck.js';
import { Help } from './help.js';
import { store } from '../ui/store.js';
import { Campaign, LEGS, MISSIONS } from './campaign.js';
import { Roam } from './roam.js';
import { Arcade } from './arcade.js';
import { loadout, JET } from './jets.js';
import { Obsidian, bossUnit } from './boss.js';
import { Visuals } from './visuals.js';
import { Wrecks } from './wrecks.js';
import { Dodge, Hunt } from './dodge.js';
import { Advice } from './advice.js';
import { Nerve } from './nerve.js';
import { Volley } from './volley.js';
import { Rig } from './cameras.js';
import { HudState } from './hudstate.js';

export { MISSIONS };
const TINTS = { repair: 0x40ff70, nova: 0x50b0ff, missiles: 0xffb040, double: 0xffd84a, rapid: 0xff6a4a, shock: 0xc08aff };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
export const HARD = [{ hurt: 1.3, max: 0, gap: .8, guard: .5, snap: .046, turn: 5.2, calm: .6, hunt: 6, fire: .3 }, { hurt: 1.6, max: 1, gap: .7, guard: 1, snap: .034, hunt: 6, fire: .6 }, { hurt: 2.1, max: 2, gap: .5, guard: 1.3, snap: .022, hunt: 5, fire: .95 }], PEOPLE = { sydney: 5.5e6, melbourne: 5.3e6, sanfrancisco: .8e6, newyork: 8.3e6, obsidian: 8e9 };
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3(), q1 = new Quaternion(), q2 = new Quaternion(), e1 = new Euler(0, 0, 0, 'YXZ'), UP = new Vector3(0, 1, 0), SKIM = [.8, 1.6, 2.6, 3.8], RELOAD = { dart: 9, lance: 15 }, CREW = { HALE: 'Hale', MAGPIE: 'Magpie', SYDNEY: 'Sydney', MELBOURNE: 'Melbourne', 'SAN FRANCISCO': 'San Francisco', 'NEW YORK': 'New York' };
// What ended the flight, in words: who it was, and how.
const WHO = { wasp: 'a drone', viper: 'a Viper', ace: 'a Wraith', anvil: 'a bomber', manta: 'a Manta', pearl: 'a pearl', meteor: 'a meteor', serpent: 'the serpent', coil: 'the serpent', hive: 'the hive', destroyer: 'a destroyer', sam: 'a launcher' };
export const fate = (u, type) => { const by = u && (u.boss ? 'the Obsidian' : WHO[u.kind]); return !by ? type === 'ram' ? 'Collision.' : 'Shot down.' : type === 'ram' ? `Flew into ${by}.` : `Shot down by ${type === 'missile' ? 'a missile from ' : ''}${by}.`; };
const MISSED = { flare: 'Missile: fooled by flares', notch: 'Missile: lost it', turn: 'Missile: it turned away', ground: 'Missile: hit the ground', mask: 'Missile: lost it', gun: 'Missile: shot down' };
export const UPGRADES = [
  { id: 'engine', part: 'engine', name: 'Engine tune', text: ['More thrust and a quicker roll.', 'More thrust, and the suit holds you awake longer in a hard turn.', 'Everything the engines have. Mind your neck.'] },
  { id: 'weapons', part: 'gun', name: 'Heavier rounds', text: ['Rounds hit harder. Two more missiles.', 'Harder still, two more missiles, faster lock.', 'One good burst and it is over.'] },
  { id: 'armour', part: 'shield', name: 'Armour and shield', text: ['A tougher skin and a deeper shield.', 'Tougher again, shield comes back sooner.', 'She will bring you home from almost anything.'] },
];

// Models by leg, on top of what every flight shows (FIRST in models.js).
const NEED = [['hive'], ['sam'], ['anvil'], ['sam'], ['destroyer'], [], ['siphon'], [], ['obsidian', 'meteor']];

export class Game {
  constructor({ engine, world, fx, sound, input, hud = null, models = null, seed = 0 }) {
    Object.assign(this, { engine, world, fx, sound, input, hud, models }); this.fns = {}; let s = seed; this.rnd = seed ? () => (s = (s * 48271) % 2147483647) / 2147483647 : Math.random;
    this.units = []; this.time = 0; this.tick = 0; this.acc = 0; this.clock = 0; this.slow = 1; this.focus = new Vector3(); this.env = { wind: new Vector3(), gust: 0 }; this.level = 0; this.up = { engine: 0, weapons: 0, armour: 0 }; this.playing = false; this.paused = false; this.over = null; this.score = 0; this.combo = 1; this.comboT = 0;
    this.weapons = new Weapons({ fx, world, sound: (n, p, k) => this.sfx(n, p, k), onHit: (...a) => this.onHit(...a), onKill: (...a) => this.onKill(...a), onLaunch: m => this.onLaunch(m), onEnd: m => this.vis.missileEnd(m), onDefeat: (m, t, why) => this.onDefeat(m, t, why), onDecoy() {}, onGhost: (u, from, type) => this.ghosted(u, from, type), onPass: (x, y, z, d) => this.passed(x, y, z, d), weak: (u, out) => this.weakOf(u, out) }); this.weapons.units = this.units; this.weapons.rnd = this.rnd;
    this.director = new Director(this); this.skyline = new Skyline(world); this.nova = new Nova(this); this.wrecks = new Wrecks(this); this.dodge = new Dodge(this); this.hunt = new Hunt(this); this.advice = new Advice(this); this.nerve = new Nerve(this); this.volley = new Volley(this); this.claims = {}; this.stopK = 1; this.stopTill = 0; this.real = 0; this.rig = new Rig(this); this.vis = new Visuals(this); this.hs = new HudState(this); this.state = this.hs.s; this.campaign = this.story = new Campaign(this);
    const p = this.player = new Unit('sb3d', 0); p.player = true; p.name = 'Comet'; p.gun = new Gun('gau'); p.gun.keen = true; this.aim = new Vector3(0, 0, -1); this.leadDir = new Vector3(0, 0, -1); this.leadOn = false; this.help = new Help(this); this.duck = new Duck(this); this.selected = null; this.lock = 0; this.pick = 'dart'; this.racks = { dart: 0, lance: 0 }; this.reloads = { dart: 0, lance: 0 }; this.rackMax = { dart: 0, lance: 0 }; this.shield = 60; this.shieldMax = 60; this.jam = 0; this.dash = false; this.floor = 0; this.near = 'sydney'; this.wp = { on: false, pos: new Vector3(), name: '' }; this.trans = null; this.radio = null; this.lines = []; this.radioT = 0; this.rid = 0; this.gifts = new Set(); this.clockAt = null; this.scars = []; this.towers = []; this.stats = {}; this.auto = 0; this.boss = null; this.pull = false; this.lockTone = ''; this.hitT = 0; this.said = {};
  }
  on(n, f) { (this.fns[n] ||= []).push(f); return this; }
  emit(n, a) { const F = this.fns[n]; if (F) for (const f of F) f(a); return !!F?.length; }
  // The models, with every material lit by the fires around it. Whoever needs one asks here.
  async shelf() { if (!this.models) { this.models = await import('./models.js'); this.models.litWith?.((m, pit) => this.fx.litBy?.(m, pit)); } return this.models; }
  // What every flight shows comes first and makes the game ready. The rest of the fleet follows by itself, the next mission's part of it ahead of the others.
  load() {
    return this.loaded ||= (async () => {
      const M = await this.shelf(), mine = JET[store.progress.hangar?.jet] || JET.sb3d, first = this.first = [...new Set([...(M.FIRST || []).filter(n => n !== 'cockpit'), mine.model, mine.cockpit])];
      await M.loadModels(() => {}, first); this.vis.warm([['sb3d', 2], ['viper', 5], ['missile', 8]]); await this.board();
      const next = this.story.indexOf(clamp(store.progress.unlocked | 0, 0, 4)), order = [...new Set([...NEED.slice(next), ...NEED].flat())]; this.rest = (async () => { for (const n of order) await M.loadModels(() => {}, [n]); return order; })();
    })().catch(e => { this.loaded = null; throw e; });
  }
  // What one leg of the campaign, or 'roam', cannot start without. onProgress(0..1)
  async need(leg, onProgress = () => {}) {
    const own = leg === 'roam' ? NEED.flat() : leg === 'arcade' ? ['anvil'] : NEED[leg] || [], M = await this.shelf(), first = this.loaded && this.first || M.FIRST || [], all = [...new Set([...first, ...own])]; let go = false;
    await Promise.all([this.load(), M.loadModels(k => { if (go || k < 1) onProgress(k); go = true; }, all)]); return all;
  }
  // What a flight will meet later is fetched while it is under way and made ready to draw, so that nothing stands still when it appears.
  async later(names) {
    const M = await this.shelf(), E = this.engine; for (const n of names) { try { if (M.has && !M.has(n)) await M.loadModels(() => {}, [n]); if (!M.roots || !M.has(n) || (this.primed ||= new Set()).has(n)) continue; this.primed.add(n); const one = [n]; await E.upload?.(M.textures(one)); await E.build?.([...M.roots(one), ...this.vis.ready(n)]); } catch (e) { console.warn('later', n, e); } }
  }
  // The pilot's view of one jet, built once: the glass, the stick and three live screens.
  pit(name) {
    const all = this.pits ||= {}; if (this.cockpit) this.cockpit.visible = false; if (name in all) { this.cockpit = all[name].c; this.screens = all[name].s; return; } this.screens = null;
    let c = this.models.make(name); const P = c?.userData.parts || {}; if (!P.stick) c = null; this.cockpit = c; if (c) { this.engine.overlay.add(c); c.visible = false; const C = this.hud?.display?.canvases; if (C) this.screens = C.map((k, i) => { const m = P['screen_' + (i + 1)]; if (!m) return null; const t = new CanvasTexture(k); t.flipY = false; t.colorSpace = SRGBColorSpace; t.anisotropy = 4; m.traverse?.(o => { if (o.isMesh) { const M = o.material = o.material.clone(); M.map = null; M.color?.setScalar(.02); if (M.emissive) { M.emissive.setScalar(1); M.emissiveMap = t; M.emissiveIntensity = 1.6; } else M.map = t; M.needsUpdate = true; } }); return t; }); } all[name] = { c, s: this.screens };
  }
  // Take a jet out of the hangar: its numbers, its body, its cockpit. Models that are not here yet are fetched first.
  async board(id = store.progress.hangar?.jet || 'sb3d', levels = store.progress.hangar?.levels?.[id]) {
    const K = this.kit = loadout(id, levels), J = K.jet, p = this.player, M = this.models, need = [J.model, J.cockpit].filter(n => M.has && !M.has(n)); if (need.length) await M.loadModels(() => {}, need);
    this.jet = J; this.trait = p.trait = K.trait; p.f.spec = { ...K.spec }; p.k.hp = K.hp; p.k.name = J.name; p.parts = boxes(...J.size, K.hp); p.radius = J.size[0] * .58; p.size = J.size; p.arms = K.arms; p.blaster = K.blaster; p.sensors = K.sensors; p.gun = new Gun(K.gun.type, K.gun.over); p.gun.keen = true; this.gunMine = null; if (p.model !== J.model) { this.vis.drop(p); p.model = J.model; }
    this.pit(J.cockpit); const jet = M.make(J.model), eye = jet?.userData.parts?.eye; this.rig.eye.set(0, 1.1, -4.6); if (eye) { jet.updateMatrixWorld(true); eye.getWorldPosition(this.rig.eye).applyMatrix4(jet.matrixWorld.clone().invert()); } return K;
  }
  // Free roam: the same sky without a script. o: { mode, city, sky, jet, levels, run }
  async roam(o = {}) {
    this.playing = false; o = this.roamO = { mode: 'defend', city: 'sydney', sky: 'own', ...o }; const R = this.free ||= new Roam(this); await this.board(o.jet, o.levels); this.level = 0; this.up = { engine: 0, weapons: 0, armour: 0 }; this.stats.deaths = 0; this.gifts = new Set(); this.reset(); this.campaign = R; this.state.arcade = null; this.score = 0; this.fresh(); await Promise.all([this.need('roam'), this.world.begin(o.city)]);
    this.skyline.clear(); this.fit(); this.gear(); this.refill(1); R.begin(o); if (o.mode === 'defend') this.later(['manta', 'serpent']); this.playing = true; this.paused = false; this.mus('cruise'); this.settle(); return this;
  }

  // The quick game: waves without end, three jets, one score. o: { seed, city, jet, levels, daily, beat }
  async arcade(o = {}) {
    this.playing = false; o = this.arcadeO = { city: 'sydney', ...o, seed: o.seed ?? (this.rnd() * 1e9 | 0) }; const A = this.quick ||= new Arcade(this); A.got = null; await this.board(o.jet, o.levels); this.level = 0; this.up = { engine: 0, weapons: 0, armour: 0 }; this.stats.deaths = 0; this.gifts = new Set(); this.reset(); this.campaign = A; this.state.roam = null; this.score = 0; this.fresh(); await Promise.all([this.need('arcade'), this.world.begin(o.city)]);
    this.skyline.clear(); this.fit(); this.gear(); this.refill(1); this.rig.view = 'chase'; A.begin(o); this.later(['manta', 'serpent', 'hive']); this.playing = true; this.paused = false; this.settle(); return this;
  }

  // --- a flight, from start to finish -----------------------------------------------------------------------------------
  async start(level = 0, upgrades = null, o = {}) {
    this.playing = false; this.campaign = this.story; this.state.roam = this.state.arcade = null; await this.board(o.jet); this.level = clamp(level | 0, 0, 4); this.up = { engine: 0, weapons: 0, armour: 0 }; if (Array.isArray(upgrades)) for (const u of upgrades) { const k = u.id || u; if (k in this.up) this.up[k] = Math.min(3, this.up[k] + 1); } else if (upgrades) for (const k in this.up) this.up[k] = clamp(upgrades[k] | 0, 0, 3);
    this.reset(); this.score = o.score || 0; const leg = o.leg ?? this.campaign.indexOf(this.level), L = LEGS[leg], phase = o.phase ?? (L.phases[0].id === 'leave' ? 1 : 0); await Promise.all([this.need(leg), this.world.begin(L.region)]); this.skyline.clear(); this.fit(); this.refill(1); this.fresh(); this.campaign.city = null; this.gifts.clear(); for (const l of LEGS) if (l.kind === 'mission' && l.level < this.level && l.gift) this.gifts.add(l.gift); this.gear(); this.campaign.enter(leg, phase, true); if (this.gifts.has('wingman')) this.wing('with'); this.checkpoint(true); this.playing = true; this.paused = false; this.sound.music(L.kind === 'transit' ? 'cruise' : 'combat'); this.settle(); return this;
  }
  // Clear the sky.
  reset() { this.sound.rise?.(0); this.duck.reset(); this.weapons.clear(); this.fx.clear(); for (const u of this.units) u.gone = true; this.vis.clear(); this.units.length = 0; this.units.push(this.player); this.director.reset(); this.director.max = 2; this.director.gap = 6; this.boss = null; this.selected = null; this.lock = 0; this.help.reset(); this.dodge.reset(); this.hunt.reset(); this.advice.reset(); this.nerve.reset(); this.volley.reset(); this.over = null; this.slow = 1; this.lines.length = 0; this.radio = null; this.radioT = 0; this.claims = {}; this.stopTill = this.lapseTill = 0; this.streak = 0; this.lastKill = this.sinceWave = -99; this.heat = 0; this.fireT = this.underT = -99; this.clockAt = null; this.nova.reset(); this.scars.length = 0; this.world.power?.(); this.jam = 0; this.dash = false; this.trans = null; this.wp.on = false; this.auto = 0; this.wingman = null; this.awayT = 0; this.combo = 1; this.comboT = 0; this.rig.cine = null; this.rig.snap = true; this.lap = 0; this.player.f.thin = 0; this.player.f.ram = 0; this.acc = 0; this.tones(); this.finale = 0; }
  fresh() { this.stats = { time: 0, kills: 0, fired: 0, hit: 0, damage: 0, low: 0, best: 1, feats: [], start: this.score, deaths: this.stats.deaths || 0 }; }
  // Upgrades change the numbers of the aircraft.
  fit() { const p = this.player, s = p.f.spec, U = this.up, K = this.kit ||= loadout(); p.f.spec = Object.assign(s, { wet: K.spec.wet * (1 + .06 * U.engine), dry: K.spec.dry * (1 + .05 * U.engine), roll: K.spec.roll * (1 + 12 / 235 * U.engine) }); p.f.gTol = 6.8 + .35 * U.engine; p.power = this.punch = 1 + .22 * U.weapons; const D = this.hard = HARD[clamp(store.settings.difficulty ?? 1, 0, 2)]; p.armour = K.armour * D.hurt * Math.pow(.88, Math.min(4, this.stats.deaths || 0)) / (1 + .25 * U.armour); this.shieldMax = K.shield + 20 * U.armour; p.cap = .92 * (p.max + this.shieldMax);          /* no single blow finishes a jet that was whole */ for (const k in this.rackMax) this.rackMax[k] = K.arms[k].n ? K.arms[k].n + U.weapons : 0; this.flareMax = K.flares + 2 * U.armour; this.sides = 0; this.campaign.fitted?.(); }
  refill(k = .5) { const p = this.player; if (k >= 1) { p.revive(); this.shield = this.shieldMax; } else p.hp = Math.min(p.max, p.hp + p.max * k); p.f.fuel = p.f.spec.fuel; const F = this.flareMax || 14; p.gun.heat = 0; p.gun.jam = false; for (const r in this.racks) this.racks[r] = k >= 1 ? this.rackMax[r] : Math.min(this.rackMax[r], this.racks[r] + 3); p.flares = k >= 1 ? F : Math.min(F, p.flares + 6); if (k >= 1) Object.assign(p.f.dmg, { engine: 1, wingL: 1, wingR: 1, tail: 1 }); }
  place(x, y, z, heading, v) { const p = this.player; const thin = p.f.thin; p.f.reset(x, y, z, heading, v); p.f.thin = thin; p.f.ctl.throttle = .82; p.prev.copy(p.pos); p.alive = true; p.falling = 0; p.gone = false; this.aim.copy(p.fwd); this.rig.snap = true; this.lastAx = this.input.s.aimX; this.lastAy = this.input.s.aimY; }
  checkpoint(quiet = false) {
    const c = this.campaign, p = this.player, L = c.leg, N = this.nova; if (!quiet) { this.refill(L.phases[c.p].id === 'leave' ? 1 : .35); if (this.gifts.has('navy')) this.navy = 1; } this.save = { leg: c.i, phase: c.p, score: this.score, city: c.city ? { ...c.city, hp: Math.max(c.city.hp, 50) } : null, stats: { ...this.stats, feats: [...(this.stats.feats || [])] }, level: L.level, nova: Math.max(N.fill, .5), gifts: [...this.gifts], scars: this.scars.map(q => ({ x: q.x, y: q.y, z: q.z, size: q.size, old: 30 })) };
    if (!quiet) { this.emit('checkpoint', { level: L.level, title: c.phase.title, leg: L.id, phase: c.p }); this.score_(L); }
  }
  score_(L) { this.mus(L.kind === 'transit' ? 'cruise' : L.id === 'obsidian' ? 'boss' : 'combat'); }
  mus(name, instead) { this.sound.music(instead && !this.sound.moods?.includes(name) ? instead : name); }
  // Back in the air within the same frame, from the last checkpoint.
  restart() { if (this.campaign.arcade) return this.arcade({ ...this.arcadeO, seed: this.arcadeO.daily || this.arcadeO.beat ? this.arcadeO.seed : undefined }); if (this.campaign.free) return this.roam({ ...this.roamO, run: null }); const s = this.save; if (!s) return this.start(this.level, this.up); const deaths = (this.stats.deaths || 0) + 1; this.reset(); this.level = s.level; this.score = s.score; this.stats = { ...s.stats, feats: [...s.stats.feats], deaths }; this.fit(); this.refill(1); this.gifts = new Set(s.gifts); this.gear(); this.nova.fill = s.nova; this.campaign.city = s.city ? { ...s.city } : null; for (const q of s.scars) this.scars.push({ ...q }); this.campaign.enter(s.leg, s.phase, true); if (this.gifts.has('wingman') && LEGS[s.leg].id !== 'obsidian') this.wing('with'); this.playing = true; this.paused = false; this.score_(LEGS[s.leg]); this.settle(); return this; }
  stop() { this.playing = false; this.free?.quit(); this.quick?.quit(); this.state.arcade = null; this.world.shower?.(0, 0, true); this.campaign = this.story; this.state.roam = null; this.reset(); this.tones(); this.engine.overlay.visible = false; this.vis.hideAll(); }
  // What the saved cities have given so far.
  gear() { const G = this.gifts, N = this.nova, K = this.kit; N.arcs = G.has('storm') || !!K?.blaster.arcs; N.gain = (G.has('power') ? 1.8 : 1) * (K?.nova ?? 1); this.navy = G.has('navy') ? 1 : 0; }
  settle() { this.player.f.sync(); this.rig.update(.016, .016); this.frameEnd(.016); }
  pause(on) { this.paused = on; if (on) { this.tones(); this.sound.engine(this.quiet ||= { throttle: 0, burner: 0, speed: 0, mach: 0, g: 1, inside: true }); } }
  lose(reason, fell = false) { if (this.over) return; this.over = 'lose'; this.reason = reason; this.fell = fell; this.overT = 0; this.told = false; this.mus('off'); this.sound.play('lose', { gain: .8 }); if (this.nova.on > 0) this.nova.stop(); if (this.player.alive) this.film('death', 3); this.setSlow('end', .4); this.clockAt = null; }
  result() { const s = this.stats, L = this.campaign.leg, C = this.campaign.city, hp = C ? C.hp / 100 : 1; return { level: this.level, id: MISSIONS[this.level].id, score: Math.round(this.score), levelScore: Math.round(this.score - s.start), time: s.missionTime || s.time, kills: s.kills, accuracy: s.fired ? s.hit / s.fired : 0, damage: s.damage, deaths: s.deaths, integrity: hp, people: C ? Math.round(C.people * hp) : 0, total: C ? C.people : 0, world: this.safe(), par: L.par, combo: s.best, stopped: s.stopped || 0, perfect: s.perfect || 0, bridge: s.feats.includes('bridge') }; }
  // Three stars for each mission: win it, win it well, and one thing only a good pilot does.
  stars(R = this.result()) { return (MISSIONS[this.level]?.stars || []).map(([text, ok]) => ({ text, got: ok ? !!ok(R) : true })); }
  // Tells the pilot, once, that the third one is in the bag.
  star() { if (this.campaign.free || this.over || this.stats.star) return; const S = MISSIONS[this.level]?.stars?.[2]; if (!S || !S[1](this.result()) || S[1]({})) return; this.stats.star = true; this.campaign.after(1.8, () => { if (this.over) return; this.note('Star earned!', 2, true); this.play2('medal', 'upgrade', .8); }); }
  saved() { return store.progress.cities || {}; }
  // People safe in every city saved so far.
  safe() { const P = store.progress.cities || {}; let n = 0; for (const id in PEOPLE) if (P[id] !== undefined && id !== 'obsidian') n += PEOPLE[id] * P[id]; return Math.round(n); }
  medals() { const s = this.stats, m = [{ id: 'clear' }], par = (this.campaign.leg.par || 300) * 1.0; if (s.damage < 1) m.push({ id: 'untouched' }); if (s.fired > 60 && s.hit / s.fired >= .35) m.push({ id: 'sharp', name: 'Sharpshooter', text: 'More than a third of all rounds on target' }); if (s.missionTime < par) m.push({ id: 'fast' }); if (s.low > 45) m.push({ id: 'low', name: 'Under the radar', text: '45 seconds below 200 feet' }); if (s.best >= 6) m.push({ id: 'combo', name: 'Clean sweep', text: `${s.best} in a row without a pause` }); if (s.feats.includes('bridge')) m.push({ id: 'bridge' }); return m; }
  // A leg is finished: transits run straight on, cities end with a lap of honour, the debrief and an upgrade.
  legDone(L) {
    if (L.kind === 'transit') { this.campaign.enter(this.campaign.i + 1, 0); this.checkpoint(); this.stats.missionTime = 0; return; }
    this.level = L.level; const c = this.campaign, C = c.city, bonus = Math.round((C?.hp ?? 100) * 20 + Math.max(0, (L.par || 300) - this.stats.missionTime) * 4); if (this.nova.on > 0) this.nova.stop(); this.clockAt = null; if (C) { const S = store.progress.cities ||= {}; S[L.id] = Math.max(S[L.id] || 0, C.hp / 100); store.save?.(); } if (L.gift) { this.gifts.add(L.gift); this.gear(); } this.score += bonus; for (const u of this.units) if (u.team === 1) { if (u.k.small || u.f) { this.fx.explosion(u.pos, .5, u.vel); u.gone = true; } } this.over = 'win'; this.overT = 0; this.wp.on = false; this.trans = null; this.mus('saved', 'win'); this.sound.play('win', { gain: .8 }); this.auto = 1e9; this.lap = 1; const last = L.level === 4; this.film('orbit', 1e9, null, { hold: true });
    const R = this.lastResult = { ...this.result(), win: true, last, medals: this.medals(), stars: this.stars({ ...this.result(), win: true }), bonus, gift: L.gift || null, options: last ? [] : this.options() }; this.waiting = !last; this.askAt = 7; L.epilogue?.(c, this); this.emit('win', R); if (last) this.emit('campaign', R);
  }
  options() { return UPGRADES.map(u => { const n = this.up[u.id]; return { id: u.id, part: u.part, name: u.name, stars: n, max: 3, full: n >= 3, text: n >= 3 ? 'Nothing left to add here.' : u.text[n] }; }).filter(o => !o.full); }
  upgrade(id) { id = id?.id ?? id; if (this.over !== 'win' || !this.waiting) return; this.waiting = false; if (id in this.up && this.up[id] < 3) { this.up[id]++; this.sound.play('upgrade', { gain: .8 }); } this.over = null; this.auto = 0; this.lap = 0; this.rig.cine = null; this.rig.snap = true; this.fit(); this.refill(1); this.fresh(); this.campaign.city = null; this.scars.length = 0; this.campaign.onward(); if (this.gifts.has('wingman')) this.wing('back'); }

  // --- called by the campaign ---------------------------------------------------------------------------------------------
  swarm(o) { const s = new Swarm(this, o); this.campaign.swarms.push(s); return s; }
  spawn(kind, x, y, z, heading = 0, v = 220) { const u = new Unit(kind, 1); if (u.f) { u.f.reset(x, y, z, heading, v); if (this.player.f.thin) u.f.thin = 1; } else { u.pos.set(x, y, z); u.face(heading); } u.prev.copy(u.pos); if (kind === 'meteor') { u.spin = (this.rnd() - .5) * 3; u.brain = { act: dt => { u.pos.addScaledVector(u.vel, dt); } }; } if (u.f) u.onBroken = this.lame ||= (q, part) => this.lamed(q, part); this.units.push(u); return u; }
  spawnBoss(phase = 0) { this.bossLook ||= this.models.make('obsidian'); const u = bossUnit(this.bossLook), p = this.player; const a = this.campaign.leg ? v1.copy(p.pos).addScaledVector(p.fwd, 4500) : p.pos; u.brain = new Obsidian(u, this, { anchor: new Vector3(a.x, 23500, a.z), angle: Math.atan2(p.pos.z - a.z, p.pos.x - a.x) + 1.9, phase, onSpawn: at => { this.bees ||= null; if (!this.bees || !this.campaign.swarms.includes(this.bees)) this.bees = this.swarm({ guns: .3, floor: -9e4 }); if (this.bees.left < 16) this.bees.burst(7, at.x, at.y - 18, at.z, u.brain.a, 16, 220); } }); this.units.push(u); this.boss = u; return u; }
  count(kind) { let n = 0; for (const u of this.units) if (u.kind === kind && u.alive && !u.gone) n++; return n; }
  objective(title, detail, done, total) { const o = this.state.objective; if (title !== null && title !== undefined) o.title = title; if (detail !== null && detail !== undefined) o.detail = detail; if (done !== undefined) o.done = done; if (total !== undefined) o.total = total; }
  waypoint(x, y, z, name) { if (x === null) { this.wp.on = false; return; } this.wp.on = true; this.wp.pos.set(x, y, z); this.wp.name = name; }
  transit(from, to, k) { const t = this.tr ||= { from: '', to: '', k: 0 }; t.from = from; t.to = to; t.k = k; this.trans = t; }
  // The story speaks with say(), the fight with chat(). One thing to read at a time: chatter waits its turn, more so on a small screen, and is left out while something is about to hit or a note is up.
  say(who, text) { if (this.lines.length < 6) this.lines.push({ who: CREW[who] || who, text, at: this.real }); }
  chat(key, who, texts, gap = 14, odds = 1) { if (this.campaign.arcade || (this.said[key] ?? -99) + gap > this.time || this.radio || this.lines.length || this.advice.card || this.dodge.soon < 3 || this.state.note.left > 0 && !this.state.note.pop || this.time - (this.chatAt ?? -99) < (this.input.s.device === 'touch' ? 24 : 12) || this.rnd() > odds) return; this.said[key] = this.chatAt = this.time; this.say(who, texts[Math.floor(this.rnd() * texts.length)]); }
  get busy() { return !!this.advice.card || this.dodge.soon < 3 && this.player.alive || this.state.note.left > 0 && !this.state.note.pop || !!this.campaign.cheer?.(); }
  film(type, secs, unit, o) { if (type === 'flyby' || type === 'enemy') this.auto = Math.max(this.auto, secs); this.rig.film(type, secs, unit, o); }
  cine(type, secs, unit) { this.film(type, secs, unit); }
  event(n) { if (n === 'bridge') { this.sound.play('whoosh', { gain: 1 }); this.shakeBy(.4); } }
  feat(id, name, points) { if (this.stats.feats.includes(id)) return false; this.stats.feats.push(id); this.score += points; this.emit('feat', { id, name, points }); this.sound.play('upgrade', { gain: .5 }); this.star(); return true; }
  gatePassed(q, n) { this.score += 50 * this.combo; this.bump(4.5); this.sound.play('ui', { gain: .7, rate: 1 + n * .04 }); }
  meteor(u) { this.vis.meteor(u); }
  painted(u, k) { this.paint = Math.max(this.paint || 0, k); }
  // Time has one owner. Each cause holds its own claim (0 lets go); the slowest one wins. Hit-stops share one deadline in real time.
  setSlow(id, k) { if (k > 0) this.claims[id] = k; else delete this.claims[id]; }
  hitStop(k, secs) { this.stopK = this.stopTill > this.real ? Math.min(this.stopK, k) : k; this.stopTill = Math.max(this.stopTill, this.real + secs); }
  // Slow for a moment of real time, once, and back by itself.
  lapse(k, secs) { this.setSlow('lapse', k); this.lapseTill = this.real + secs; }
  // Every blow is one of three sizes, felt in the picture, the hands and time at once.
  impact(size, at) { const d = at ? at.distanceTo(this.player.pos) : 0, k = clamp(1 - d / 3200, 0, 1); if (k <= 0) return; if (size === 'small') this.shakeBy(.13 * k); else if (size === 'medium') { this.shakeBy(.4 * k); this.hitStop(.35, .05); } else { this.shakeBy(.85 * k); this.hitStop(.12, .11 + .03 * k); } }
  play2(name, instead, gain = 1, pan = 0) { this.sound.play(this.sound.has?.(name) ? name : instead, { gain, pan }); }
  shakeBy(k) { const e = this.engine; if (typeof e.shake === 'function') e.shake(k); else e.shake = Math.max(e.shake || 0, k); if (k > .15) this.input.rumble?.(k, k * .8, 90 + k * 200); }
  shake(k, at) { const d = at.distanceTo(this.player.pos); this.shakeBy(k * clamp(1 - d / 2600, 0, 1)); }

  // The wingman flies the same aircraft with the same brain. He cannot be lost, only sent home.
  wing(how) {
    const p = this.player; if (how === 'none') { if (this.wingman) this.wingman.gone = true; this.wingman = null; this.awayT = 0; return; } if (how === 'away') { if (this.wingman) { this.wingman.brain.ready = false; this.wingman.brain.leader = null; this.wingman.brain.home = new Vector3(p.pos.x + 6000, 5200, p.pos.z + 3000); this.awayT = 16; } return; }
    if (this.campaign.leg?.id === 'obsidian') return; if (this.wingman && !this.wingman.gone) { this.awayT = 0; this.wingman.brain.ready = true; this.wingman.brain.leader = p; return; }
    const w = this.wingman = new Unit('sb3d', 0); w.name = 'Magpie'; w.power = .4; w.armour = .06; const near = how === 'with'; p.point(near ? 34 : 260, near ? -4 : 60, near ? 24 : 620, v1); v1.y = Math.max(v1.y, this.world.roof(v1.x, v1.z) + 60); w.f.reset(v1.x, v1.y, v1.z, p.f.heading, p.f.tas + (near ? 0 : 60)); w.prev.copy(w.pos); w.brain = new Fighter(w, this, 'friend', { leader: p, slot: [34, -3, 22] }); w.brain.range = 5200; w.gun = new Gun('gau', { damage: 5 }); w.f.pilot.off = true; this.units.push(w); this.awayT = 0;
  }

  // --- sound, with distance and direction, and thunder that arrives late -------------------------------------------------
  sfx(name, pos, gain = 1, id = 0) { const c = this.engine.camera, S = this.sound; if (!pos) { S.play(name, { gain }); return; } const d = pos.distanceTo(c.position); if (d > 12000) return; v4.copy(pos).sub(c.position).normalize(); v3.set(1, 0, 0).applyQuaternion(c.quaternion); const o = this.so ||= { gain: 0, pan: 0, dist: 0, rate: 1, id: 0 }; o.id = id; o.gain = gain; o.pan = clamp(v4.dot(v3) * .85, -1, 1); o.dist = d; o.rate = .94 + this.rnd() * .12; S.play(name, o); }

  tones() { for (const t of ['seek', 'locked', 'incoming', 'stall']) this.sound.tone(t, false); this.lockTone = ''; this.inTone = this.stTone = false; }

  // --- what happens when things are hit -------------------------------------------------------------------------------------
  onHit(u, from, amount, pos, type, part) {
    if (u === this.player) return this.wounded(from, amount, pos, type); if (u === this.wingman && u.hp < u.max * .35) { u.hp = u.max; this.chat('wingHit', 'MAGPIE', ['I am hit, I am fine, I am very annoyed.', 'They got my wing. Still flying. Mostly.'], 40); }
    const P = u.parts[part], mine = from === this.player; if (P?.immune) { if (u.boss && this.fx.shieldHit) this.fx.shieldHit(u.pos, u.radius * .62, pos, 0x9060ff, type === 'gun' ? .5 : 2); else this.fx.sparks(pos, UP, 4); if (mine) { this.struck('armour', type); this.chat('immune', 'HALE', u.boss ? ['That is just the shield. Go for the turrets.', 'You are hitting armour. Pick something that is open.'] : ['The bay is shut. Wait for the glow.'], 16); } return; }
    if (u.soaked) {                                                                            // its shield took it
      const gone = u.soaked === 2; this.fx.shieldHit?.(u.pos, u.radius * 1.15, pos, 0x40a8ff, gone ? 2.4 : type === 'gun' ? .5 : 1.2, u.vel); if (gone) { this.fx.ring(u.pos, 30, 0x60b8ff, .45); this.sfx('chain', u.pos, 1.4); }
      if (mine) { this.struck('shield', type, gone); if (gone) { this.impact('small', null); this.note('Shield down', 1.4, true); this.chat('guard', 'HALE', ['Its shield is down. Finish it before it comes back.', 'That broke the shield. Now, Comet, now.'], 45); } if (!u.faced && u.brain) u.brain.seen = Math.max(u.brain.seen || 0, 1); if (u.faced && !gone) this.chat('front', 'HALE', ['That one has a shield, and it faces forward. Get behind it.', 'You are shooting at its shield. Turn with it, take it from behind.'], 60); } return;
    }
    const crit = !!P && P.take > 1 && !u.k.small; if (type === 'gun') { this.fx.sparks(pos, v3.copy(from?.pos || pos).sub(pos).normalize(), crit ? 14 : 6); if (crit && mine && u.f) this.fx.flash(pos, .7); if (!u.k.small && !u.f) this.fx.explosion(pos, .12, u.vel); } else if (!u.k.small && (type === 'bolt' || type === 'lance')) this.fx.explosion(pos, type === 'lance' ? .8 : .16, u.vel);
    if (mine) { if (!(this.time - (u.hurtAt ?? -99) < 5)) u.firstAt = this.time; u.hurtAt = this.time; if (this.struck(crit ? 'crit' : 'hull', type) && type !== 'gun') this.impact('small', null); if (u.brain && !u.boss) u.brain.seen = Math.max(u.brain.seen || 0, 1); }
  }
  // One hit of ours, told by the mark, the sound and the hand at once. armour: no use there; shield: it holds; hull; crit: nose, engine, a soft part.
  // Hits that follow each other climb in pitch, so a burst that stays on is heard before it is seen.
  struck(kind, type, gone = false) {
    const S = this.state; S.hitKind = kind; S.hits = Math.max(S.hits, kind === 'armour' ? .4 : kind === 'shield' && !gone ? .7 : 1); if (kind !== 'armour') { if (type === 'gun') this.stats.hit++; this.comboT = Math.max(this.comboT, 3); this.fireT = this.time; }
    const since = this.real - this.hitT; if (since < .05) return false; this.streak = since < .45 && kind !== 'armour' ? Math.min(14, this.streak + 1) : 0; this.hitT = this.real; const o = this.hitO ||= { gain: 0, pan: 0, rate: 1 }; o.gain = kind === 'crit' ? .62 : kind === 'hull' ? .5 : .42; o.rate = 1 + this.streak * .02; this.sound.play(kind === 'crit' ? 'crit' : kind === 'shield' ? 'soft' : kind === 'armour' ? 'clang' : 'hit', o); return true;
  }
  // A piece of a fighter gives out: the pilot who did it hears it go and reads what it means.
  lamed(u, part) {
    if (!u.alive) return; const E = part.name.startsWith('engine'); u.point(part.x, part.y, part.z, v1); this.fx.explosion(v1, E ? .5 : .3, v2.copy(u.vel).multiplyScalar(.9)); this.sfx('boom', v1, .4); if (part.name === 'nose' && u.brain?.s) { u.brain.s.err *= 1.8; u.missiles = 0; }
    if (u.hitBy === this.player && u.team === 1) { this.note(E ? 'Engine hit: it slows down' : part.name === 'nose' ? 'Nose hit: it aims badly' : part.name === 'tail' ? 'Tail hit' : 'Wing hit: it turns badly', 1.3, true); this.impact('small', null); }
  }
  // A shell that went by, how close in metres: a crack on that side of the head.
  passed(x, y, z, d) { this.underT = this.time; if (this.dodge.on && d < 11) this.dodge.saved(this.dodge.who); if (this.real - (this.crackT || 0) < .04) return; this.crackT = this.real; const p = this.player, o = this.crackO ||= { gain: 0, pan: 0, rate: 1 }; v1.set(x - p.pos.x, y - p.pos.y, z - p.pos.z).normalize(); o.gain = clamp(1.05 - d / 17, .1, 1); o.pan = clamp(v1.dot(p.right), -1, 1); o.rate = 1.1 - d * .012; this.sound.play('crack', o); if (d < 7) this.shakeBy(.07); }
  wounded(from, amount, pos, type) {
    const p = this.player, S = this.state; this.hitAt = this.underT = this.time; if (this.over === 'win' || this.rig.cine?.hold || this.campaign.shelter) { p.hp = Math.min(p.max, p.hp - p.over + Math.min(amount * p.armour * p.open, p.cap)); if (this.campaign.shelter) p.alive = true; return; } const full = Math.min(amount * p.armour * p.open, p.cap), soak = Math.min(this.shield, full); this.shield -= soak; p.hp = Math.max(0, Math.min(p.max, p.hp - p.over + soak)); this.stats.damage += Math.max(0, full - soak); S.hurt = Math.min(1, S.hurt + .25 + amount * .02); if (from) { const a = Math.atan2(from.pos.x - p.pos.x, -(from.pos.z - p.pos.z)) - p.f.heading; S.hurtAng = a; } if (amount > 12) this.impact('medium', null); else this.shakeBy(.14 + amount * .012); this.sound.play('hurt', { gain: clamp(.4 + amount * .02, 0, 1), pan: 0 }); if (type === 'missile') this.chat('hurt', 'HALE', ['You are hit, Comet. Talk to me.', 'That one connected. Check your engines.'], 18); if (p.hp > 0) p.alive = true;
    if (p.hp < 30 && p.hp > 0) this.chat('low', 'HALE', ['You are coming apart. Break off, let the shield build.', 'One more like that and you walk home, Comet.'], 26);
  }
  onKill(u, from, type, pos) {
    if (u === this.player) { if (u.hp <= 0) this.die(fate(from, type) + this.nerve.advice); return; } if (u === this.wingman) { u.hp = u.max; u.alive = true; return; }
    if (u.fell) return; u.fell = true;                                                         // some die of a broken part and of the same blow again: once is enough
    const fx = this.fx, mine = from === this.player, p = u.pos, near = p.distanceTo(this.player.pos); this.director.leave(u); if (this.selected === u) { this.selected = null; this.lock = 0; }
    if (mine) this.campaign.killed?.(u, type); this.how = ''; if (mine) { const small = u.k.small || u.rock, o = this.killO ||= { gain: 0, pan: 0, rate: 1 }; this.state.killed = 1; o.gain = small ? .45 : .9; o.rate = small ? 1.5 + Math.min(10, this.combo) * .03 : 1; this.sound.play('kill', o); if (!small) { this.how = this.style(u, type, near); this.director.learn(type, this.how === 'Head to head'); if (this.director.seen.face === 2) this.chat('learn', 'HALE', ['They are learning, Comet. They will not come at you head on any more.'], 1e4); this.sound.accent?.(); if (u.f && !u.k.big) this.lastOne(u); } this.lastKill = small ? this.lastKill : this.time; }
    if (u.boss) return this.bossDown(u);
    if (u.k.small) { fx.explosion(p, .55 * Math.sqrt(u.scale || 1), v1.copy(u.vel).multiplyScalar(.35)); this.sfx('boom', p, .55); u.gone = true; if (type === 'strike') return; if (mine) { this.points(u, 1, true, type, near); this.nova.pop(u, u.depth || 0); if ((u.depth || 0) === 3) this.chat('chain', 'HALE', ['Chain reaction! Look at that!', 'They are setting each other off!'], 20); } else if (from === this.wingman) { this.score += 10; this.nova.pop(u, 2); } return; }
    if (u.k.pearl) { fx.explosion(p, .32, v1.copy(u.vel).multiplyScalar(.5)); fx.ring(p, 16, 0xff5a86, .3); this.sfx('boom', p, .35); u.gone = true; if (mine && type !== 'ram') { this.points(u, 1, true, type, near); this.nova.pop(u, u.depth || 0); } return; }
    if (u.rock) { fx.explosion(p, .9 * (u.scale || 1), v1.copy(u.vel).multiplyScalar(.4)); this.sfx('boom', p, 1); u.gone = true; if (mine) this.points(u, 1); return; }
    if (u.k.coil) { fx.explosion(p, 1.5 * (u.scale || 1), v1.copy(u.vel).multiplyScalar(.5)); fx.ring(p, 40, 0xff8040, .4); this.sfx('boom', p, 1); this.impact('small', p); u.gone = true; if (mine) this.points(u, 1, true, type, near); u.head?.brain.cut(u, type); return; }
    if (u.kind === 'serpent') { u.gone = true; u.brain.burst(); if (mine) this.points(u, 1, true, type, near); return; }
    if (u.kind === 'hive' || u.kind === 'siphon') { this.hiveDown(u); if (mine) this.points(u, 1, true, type, near); return; }
    if (u.k.ship) { fx.explosion(u.point(0, 6, -20, v1), 3, u.vel); fx.explosion(u.point(0, 6, 34, v1), 2.4, u.vel); this.sfx('bigboom', p, 1.2); u.falling = 40; u.tilt = { x: 0, z: 0, s: this.rnd() < .5 ? 1 : -1 }; for (const m of u.brain.mounts || []) m.gun.firing = false; this.impact('large', p); this.dropCores(u, 3); }
    else if (!u.f) { fx.explosion(p, u.kind === 'bomb' ? 4.5 : u.k.big ? 3 : 1.8); this.sfx('boom', p, 1.1); u.gone = true; this.impact('medium', p); if (this.near === 'spine') this.scar(p, 1); if (u.kind === 'manta') { fx.ring(p, 60, 0xff5a86, .5); u.brain.burst(); } if (this.rnd() < .5) this.dropCores(u, 1); }
    else { const big = u.kind === 'anvil' || u.kind === 'howler', drop = big || this.rnd() < .7 && type !== 'crash'; fx.explosion(p, big ? 2.6 : 1.1, v1.copy(u.vel).multiplyScalar(.5)); this.sfx(big ? 'bigboom' : 'boom', p, 1.1); if (type !== 'crash') this.impact(big ? 'large' : 'medium', p); u.spinTo = (this.rnd() < .5 ? -1 : 1) * (big ? .25 : 1); if (drop && this.wrecks.begin(u)) { u.f.dmg.engine = 0; u.f.dmg.tail = .3; } else u.gone = true; if (type !== 'crash' && (big || u.kind === 'ace' || this.rnd() < .4)) this.dropCores(u, big ? 2 : 1); }
    if (type === 'crash') { if (near < 2500) this.points(u, .5, true, 'crash', near); this.chat('crash', 'HALE', ['It flew into the ground. I am counting it.', 'Gravity one, robots nil.'], 25); return; }
    if (mine) this.points(u, 1, true, type, near); else if (from === this.wingman) { this.score += u.k.score * .3; this.chat('wing', 'MAGPIE', ['Splash one. That is me, by the way.', 'Got him. You can thank me later.', 'One less.'], 16); }
  }
  // How it was done. The rarest thing is what gets named, and a kill with a name pays half as much again.
  style(u, type, near) {
    if (!u.f || type === 'crash') return ''; if (type === 'ram') return 'Rammed'; const p = this.player, own = type === 'gun' || type === 'bolt' || type === 'lance', big = u.kind === 'anvil' || u.kind === 'howler';
    if (this.time - (u.sixAt ?? -99) < 9) return 'Turned the tables'; if (own && !big && near < 1700 && u.fwd.dot(p.fwd) < -.8) return 'Head to head'; if (type === 'gun' && near > 900) return 'Long shot'; if (own && near < 160) return 'Point blank'; if (own && !big && this.time - (u.firstAt ?? this.time) < .8) return 'One burst'; if (this.time - this.lastKill < 4) return 'Double kill'; return '';
  }
  // The last fighter of a wave falls slowly, so there is time to see it.
  lastOne(u) { const wave = this.time - this.lastKill < 60; for (const q of this.units) if (q !== u && q.team === 1 && q.alive && !q.gone && !q.rock && q.pos.distanceToSquared(this.player.pos) < 8.1e7) return; if (wave && u.pos.distanceTo(this.player.pos) < 2600 && !(this.nova.on > 0)) this.lapse(.32, .6); }
  // Elites leave power cores behind; which kind depends on what the player is short of.
  dropCores(u, n) { if (this.campaign.arcade) return; const p = this.player; for (let i = 0; i < n; i++) { const need = p.hp < p.max * .6 ? 'repair' : this.racks.dart + this.racks.lance < 4 ? 'missiles' : 'nova', kind = i === 0 ? need : ['nova', 'repair', 'missiles'][i % 3]; v1.copy(u.pos); v1.x += (this.rnd() - .5) * 60 * i; v1.z += (this.rnd() - .5) * 60 * i; v1.y = Math.max(v1.y + (u.k.ship ? 60 : 0), this.world.roof(v1.x, v1.z) + 40); this.nova.drop(v1, kind, u.vel); } }
  took(kind) { const p = this.player; this.play2('core', 'upgrade', .7); this.fx.ring(p.pos, 22, TINTS[kind] || 0xffb040, .5); this.score += 100 * this.combo; if (this.campaign.took?.(kind)); else if (kind === 'repair') { p.hp = Math.min(p.max, p.hp + 40); this.shield = this.shieldMax; Object.assign(p.f.dmg, { engine: 1, wingL: 1, wingR: 1, tail: 1 }); } else if (kind === 'missiles') { for (const r in this.racks) this.racks[r] = Math.min(this.rackMax[r], this.racks[r] + 3); p.flares = Math.min(this.flareMax + 6, p.flares + 4); } else this.nova.give(.34); this.emit('core', { kind }); }
  // An attack run is over. Not one through: that is what the whole flight is about, so it pays best.
  raidOver(R) {
    if (this.over) return; const s = this.stats; s.raids = (s.raids || 0) + 1; if (R.hits) { this.note(R.hits < R.n ? `${R.n - R.hits} of ${R.n} stopped` : 'They got through', 1.5); return; } s.stopped = (s.stopped || 0) + 1; this.star(); const up = this.campaign.heal?.(3) || 0, n = Math.round(120 * R.n * this.combo); this.score += n; this.nova.give(.1); this.play2('stopped', 'core', .8); this.input.rumble?.(.4, .7, 140);
    this.note(`Attack stopped  ${up ? `city +${up}%` : `+${n}`}`, 1.9, true); this.chat('stopped', 'HALE', ['Not one got through.', 'They stopped all of them down there to watch that.'], 40, .6);
  }
  // The carrier takes its whole brood with it.
  hiveDown(u) { const g = this; u.gone = false; const T = this.wrecks.begin(u); this.fx.explosion(u.pos, 5, u.vel); this.sfx('bigboom', u.pos, 1.3); this.impact('large', null); this.setSlow('end', .3); this.campaign.after(.9, () => this.setSlow('end', 0)); this.dropCores(u, 3); let k = 0; for (const q of this.units) if (q.k.small && q.alive) this.nova.queue.push({ t: .35 + k++ * .045 + q.pos.distanceTo(u.pos) * .0004, u: q, dmg: 99, type: 'chain', depth: 5 }); const see = this.campaign.arcade ? 3 : clamp(T + 2, 3.6, 10); this.film('kill', see, u); this.auto = Math.max(this.auto, see - .2); }
  // Damage that stays: smoke over the place that was hit.
  scar(pos, size) { if (this.scars.length > 9) this.scars.shift(); this.scars.push({ x: pos.x, y: pos.y, z: pos.z, size }); }
  points(u, k, count = false, type = '', near = 0) {
    const s = this.stats, small = u.k.small || u.k.pearl; if (count) { if (!u.k.pearl) s.kills++; this.bump(small ? 5 : 8); this.nova.give(small ? .022 : u.kind === 'viper' ? .12 : .25); } if (u.k.big) this.nova.give(.15); let n = (u.k.score || 50) * k * this.combo; if (type === 'gun' && u.f) n *= 1.25; if (type === 'chain') n *= 1.2; if (this.how) n *= 1.5; n *= this.campaign.times || 1; this.score += n; this.campaign.pop?.(u.pos, n, small); if (!small && !u.rock && !u.boss && !u.k.coil && count) this.note(`${this.how || `${u.name} ${u.f ? 'down' : 'destroyed'}`}  +${Math.round(n)}`, this.how ? 2 : 1.6, true); this.how = ''; if (!count || small) { if (this.combo === 10 && !this.ten) { this.ten = true; this.chat('ten', 'HALE', ['Ten in a row! I have stopped counting.'], 60); } if (this.combo < 5) this.ten = false; return; } const big = !u.f || ['anvil', 'howler', 'ace'].includes(u.kind);
    if (near < 90 && type === 'gun') { this.shakeBy(.35); this.chat('close', 'HALE', ['You flew through that one. Actually through it.', 'You have paint on your nose that is not yours.'], 30); } else if (big) this.chat('big', 'HALE', ['Good kill. Good kill.', 'That is a big one down.', 'Confirmed. Beautiful.'], 8); else this.chat('kill', this.wingman ? 'MAGPIE' : 'HALE', ['Splash one.', 'Nice shooting.', 'That is a kill.', 'Good hit, good hit.', 'He is done.'], 15, .6);
    if ((u.kind === 'anvil' || u.kind === 'howler' || u.kind === 'destroyer') && near > 160 && near < 2600 && !this.campaign.arcade && this.calmHere()) { this.film('kill', u.end ? clamp(u.end.T + 1.2, 2.4, 5) : 2.4, u); this.setSlow('film', .45); this.campaign.after(1, () => this.setSlow('film', 0)); }
  }
  bump(secs) { this.links = this.comboT > 0 ? (this.links || 0) + 1 : 0; if (this.campaign.arcade) this.sound.chime?.(this.links); this.combo = this.comboT > 0 ? Math.min(10, this.combo + 1) : 1; if (this.combo === 4) this.hint('combo', 'Combo: keep hitting, and your guns hit harder too'); this.comboT = this.comboMax = secs * (this.campaign.patience || 1); this.stats.best = Math.max(this.stats.best || 1, this.combo); }
  // Safe to look away for two seconds?
  calmHere() { const p = this.player; if (this.pull || p.lockedBy > 0 || p.pos.y - this.floor < 220 || this.over) return false; for (const u of this.units) if (u.team === 1 && u.alive && !u.rock && u.f && u.pos.distanceTo(p.pos) < 900) return false; return true; }
  bossDown(u) { this.finale = .001; this.score += u.k.score; this.stats.kills++; u.falling = 60; u.vel.multiplyScalar(.6); for (const q of this.units) if (q.team === 1 && q !== u && q.alive) { if (q.f) q.brain.ready = false; } this.weapons.clear(); this.setSlow('end', .28); this.film('kill', 6.5, u); this.shakeBy(1); this.boss = null; this.auto = 9; }
  die(cause) { const p = this.player; if (this.over) return; p.alive = false; p.hp = 0; this.fx.explosion(p.pos, 1.6, v1.copy(p.vel).multiplyScalar(.2)); this.sfx('bigboom', p.pos, 1.1); this.shakeBy(1); this.film('death', 1e9, null, { hold: true }); this.stats.damage += 100; this.lose(cause); }
  onLaunch(m) { this.vis.missile(m); if (m.target === this.player) { this.underT = this.time; this.sound.play('saymissile', { gain: .8 }); this.chat('launch', 'MAGPIE', ['Missile, missile! Break!', 'They fired on you. Dodge late!', 'Missile, Comet. Wait for it, then dodge.'], 7); } }
  // One short line under the sight, for things the pilot would otherwise wonder about.
  // Up to 28 letters it is a pop beside the sight, anything longer is a message in the one place for messages, and the radio makes room for it.
  note(text, secs = 1.2, good = false) { const n = this.state.note; n.text = text; n.left = n.secs = secs; n.good = good; n.pop = text.length <= 28; if (!n.pop && this.radio) { if (this.real - this.radioAt < 1.3) this.lines.unshift(this.radio); this.radio = null; } }
  keyOf(a) { return this.input.label?.(a) || 'Nova'; }
  // Said a few times and never again: how something works, at the moment it first matters.
  hint(id, text, times = 1) { const H = store.progress.hints ||= {}; if ((H[id] | 0) >= times || this.busy) return; H[id] = (H[id] | 0) + 1; store.save(); this.note(text, 3.2, true); }
  // Somebody has lined up on the player and is about to fire: two quick notes from that side, and a red mark on it.
  tell(u) { const o = this.tellO ||= { gain: .8, pan: 0, rate: 1 }; this.underT = this.time; v1.copy(u.pos).sub(this.player.pos).normalize(); o.pan = clamp(v1.dot(this.player.right), -1, 1); this.sound.play('tell', o); }
  onDefeat(m, t, why) { if (t !== this.player) { if (m.from === this.player && t.alive && !m.quiet) this.note(MISSED[why] || 'Missile: missed'); return; } this.score += 40; this.dodged = 0; if (why === 'mask' || why === 'ground') this.chat('mask', 'HALE', ['It hit the hill. Good thinking.', 'Lost you behind the terrain. Good.'], 20); else this.chat('dodge', 'MAGPIE', ['It went for the flares.', 'Missed you. I had my eyes closed.', 'Shook it. Nice.'], 18, .7); }
  onIntent(u, i) { const p = this.player; if (u.team !== 1) return; const d = u.pos.distanceTo(p.pos); if (d > 3200) return; const six = v1.copy(u.pos).sub(p.pos).normalize().dot(p.fwd) < -.5; if (i === 'six') this.chat('six', this.wingman ? 'MAGPIE' : 'HALE', ['On your six, Comet!', 'Behind you, right behind you!', 'Check six. Break!'], 13); else if (i === 'drag') this.chat('drag', 'HALE', ['It wants you to follow. Watch your back.', 'That is bait. Its friend is coming round behind you.'], 24, .8); else if (i === 'flee') this.chat('flee', this.wingman ? 'MAGPIE' : 'HALE', ['That one is smoking and running. Finish it!', 'It is trying to get home. Do not let it.'], 18, .8); else if (i === 'dive') this.chat('dive', 'HALE', ['They are breaking off for an attack run. Stop them before they turn in.', 'Another run. The red ones, Comet.'], 45); else if (i === 'extend' && six === false) this.chat('extend', 'MAGPIE', ['He is running. Let him, or do not.'], 40, .3); else if (i === 'wind') this.chat('wind', 'HALE', ['It is lining up on you. Get ready to break.'], 12); else if (i === 'charge') this.chat('charge', 'HALE', ['It is charging! Move!'], 8); else if (i === 'vent') this.chat('vent', 'HALE', ['It is venting. Core is open, now!'], 8); else if (i === 'swat') this.chat('swat', 'HALE', ['Its guns shot your missile down. Get closer, or take the guns.'], 25); }
  onPart(u, p) { if (u.boss && p.name[0] === 't') this.chat('turret', 'HALE', ['Turret down.', 'That is another turret.'], 6, .7); if (u.kind === 'hive') { if (p.name[0] === 'b') this.note(u.brain.bays.some(b => !b.dead) ? 'Bay destroyed!' : 'Last bay destroyed!', 1.8, true); else this.chat('engine', 'HALE', ['Engine out. It is slowing down, you just bought us time.'], 60); } this.score += 250 * this.combo; this.bump(9); this.nova.give(.12); }

  // --- the simulation --------------------------------------------------------------------------------------------------------
  update(dt) {
    dt = Math.min(dt, .05); const S = this.input.s; if (!this.playing) return; if (this.paused) { this.rig.update(dt, 0); this.frameEnd(0); return; }
    this.real += dt; if (this.lapseTill && this.real > this.lapseTill) { this.lapseTill = 0; this.setSlow('lapse', 0); } this.advice.meet(dt); let want = 1; for (const k in this.claims) want = Math.min(want, this.claims[k]); this.flow = (this.flow ?? 1) + (want - (this.flow ?? 1)) * (1 - Math.exp(-dt * 8)); this.slow = this.flow * (this.real < this.stopTill ? this.stopK : 1); const sdt = dt * this.slow; this.controls(dt, sdt); this.acc += sdt; let n = 0; while (this.acc >= STEP && n < 9) { this.acc -= STEP; this.step(STEP); n++; } if (n === 9) this.acc = 0; const a = this.acc / STEP; for (const u of this.units) if (u.f) u.f.interpolate(a);
    if (sdt > 0) { this.campaign.update(sdt); this.housekeeping(sdt, dt); } this.rig.update(dt, sdt); this.vis.update(a, sdt); this.fx.update(sdt); this.world.update?.(sdt); this.radioStep(dt); this.voice(sdt); this.frameEnd(dt); if (S.view && !this.rig.cine?.hold) this.rig.next();
  }
  // The mouse moves a point fixed in the world and the jet flies to it. Stick, keys and touch push the point ahead of the nose.
  controls(dt, sdt) {
    const S = this.input.s, p = this.player, f = p.f, c = f.ctl, cam = this.engine.camera; if (sdt <= 0) return; if (S.throttleSet >= 0) c.throttle = S.throttleSet; else c.throttle = clamp(c.throttle + S.throttle * dt * .55, 0, 1); const ax = S.aimX, ay = S.aimY;
    if (this.auto > 0) { this.auto -= dt; this.duck.reset(); this.steerAuto(); this.lastAx = ax; this.lastAy = ay; c.rate.set(0, 0, 0); this.trigger = this.blast = false; if (this.rig.cine && !this.rig.cine.hold && (S.fire || S.view || S.missile || S.blaster) && this.rig.cine.t > .5) { this.rig.cut(); this.auto = 0; this.rig.snap = true; S.view = false; } return; }
    c.path = false; c.gLimit = 99; c.mode = S.direct ? 'stick' : 'aim'; c.pitch = S.pitch; c.roll = S.roll; c.yaw = S.yaw; c.burner = S.boost; c.brake = S.brake ? 1 : 0; c.override = S.brake && S.boost; this.trigger = S.fire;
    // The flight computer looks after speed: in a hard turn it lights the burner, and when slow it pulls no harder than the engines can hold.
    // Holding the brake hands all of it to the pilot: one very tight turn, paid for in speed.
    if (this.walls && f.tas > 390) { c.burner = false; c.brake = 1; }
    const C = f.spec.corner || 195; if (!S.brake) { if (Math.abs(f.nz) > 3 && f.tas < C && c.throttle > .3) c.burner = true; if (!f.thin) { const ve = Math.sqrt(f.qbar * 1.633); if (ve < C) c.gLimit = ve < C - 55 ? 3.4 : 3.4 + (ve - C + 55) * .11; } }
    this.blast = S.blaster ?? (this.lock < 1 && !!this.input.held?.missile);
    if (S.direct) this.aim.copy(f.fwd); else if (S.device === 'mouse' && !S.free) {
      let mx = S.moveX, my = S.moveY; if (mx === undefined) { mx = ax - (this.lastAx ?? ax); my = ay - (this.lastAy ?? ay); const r = Math.hypot(ax, ay); if (r > .93) { const k = (r - .9) * 9 * dt; mx += ax / r * k; my += ay / r * k; } }
      const k = .46 * (cam.fov / 64); v1.set(0, 1, 0).applyQuaternion(cam.quaternion); v2.set(1, 0, 0).applyQuaternion(cam.quaternion);
      // a plain push to the side with nothing to aim at there means "turn": it runs along the horizon, not down the tilted screen into the sea
      const flat = Math.abs(mx) > 1e-6 && v1.y > -.35 ? smooth(1.1, 2.4, Math.abs(mx) / (Math.abs(my) + 1e-6)) * (this.selected ? smooth(.2, .42, v3.copy(this.selected.pos).sub(p.pos).angleTo(this.aim)) : 1) * (Math.abs(this.aim.y) < .9 ? 1 : 0) : 0; if (flat > 0) v1.lerp(UP, flat).normalize();
      this.aim.applyQuaternion(q1.setFromAxisAngle(v1, -mx * k)).applyQuaternion(q1.setFromAxisAngle(v2, my * k)).normalize(); this.sticky(); this.leash();
    } else if (this.help.on) this.help.steer(sdt, ax, ay); else { const h = Math.atan2(f.fwd.x, -f.fwd.z), el = Math.asin(clamp(f.fwd.y, -1, 1)); if (Math.abs(el) < 1.2) { e1.set(clamp(el + ay * .46 * S.quick, -1.5, 1.5), -(h + ax * .5 * S.quick / Math.max(.4, Math.cos(el))), 0); this.aim.set(0, 0, -1).applyEuler(e1); } else this.aim.copy(f.fwd).addScaledVector(f.right, ax * .46).addScaledVector(f.up, ay * .46).normalize(); this.magnet(sdt); }
    const eased = this.help.thumbs; f.ease = eased ? .6 : 1; p.wide = eased ? 3 : undefined; p.gun.cold = eased ? .6 : 1; if (this.help.on) { this.help.engine(dt); this.help.coach(sdt); if (this.help.thumbs && store.settings.autoGun) { this.trigger ||= this.help.shoot(); if (this.help.flares(sdt)) this.popFlares(); } }
    this.lastAx = ax; this.lastAy = ay; this.aimRate(sdt); c.aim.copy(this.aim); if (S.direct) this.duck.reset(); else { const y = c.aim.y; if (this.duck.step(ay, sdt)) this.under(); else { this.skim(); this.help.heed(y); } this.guard(dt); if (this.saving > 0) c.mode = 'aim'; } if (S.missile) this.wantMissile = true; if (S.flare) this.dodge.go(this.sideways(S)); if (S.target) { if (this.help.on) this.help.next(); else this.nextTarget(); } if (S.nova) { if (!this.nova.start()) this.sound.play('uiback', { gain: .4 }); } if (S.gift) this.callGift();
  }
  // The ring never gets further from the nose than the pilot can look.
  leash() { const f = this.player.f, lim = this.rig.view === 'cockpit' ? .60 : 1.25; if (this.aim.angleTo(f.fwd) > lim) { v1.crossVectors(f.fwd, this.aim).normalize(); this.aim.copy(f.fwd).applyQuaternion(q1.setFromAxisAngle(v1, lim)); } }
  // Close to the lead mark the ring is carried along with it, most of the way: the hand only has to correct, not to chase.
  sticky() { const L = this.leadDir, o = this.leadWas ||= new Vector3().copy(L); if (this.leadOn && this.selected === this.leadOf && o.dot(L) > .98) { const a = this.aim.angleTo(o), k = .72 * (1 - smooth(.05, .14, a)); if (k > 0) { q1.setFromUnitVectors(o, L); q2.identity().slerp(q1, k); this.aim.applyQuaternion(q2); } } this.leadOf = this.selected; o.copy(L); }
  // Stick, keys and thumbs cannot follow a crossing jet to the degree. Within gun range and close to the mark the ring leans towards it and turns along with it; a push away from it always wins.
  magnet(dt) {
    const L = this.leadDir, o = this.leadWas ||= new Vector3().copy(L), T = this.selected, w = this.lean ||= new Vector3(); let k = 0; if (T && this.leadOn && T === this.leadOf && T.pos.distanceTo(this.player.pos) < 1500) k = .6 * (1 - smooth(.045, .11, this.aim.angleTo(L)));
    if (k > 0 && o.dot(L) > .98) { v1.copy(L).sub(o).multiplyScalar(k * 1.5 / dt); if (v1.length() > .5) v1.setLength(.5); w.lerp(v1, 1 - Math.exp(-dt / .12)); this.aim.lerp(L, k).normalize(); } else w.set(0, 0, 0); this.leadOf = T; o.copy(L);
  }
  // How fast the ring moves over the world, smoothed: the flight computer turns with it instead of trailing behind.
  aimRate(dt) { const w = this.player.f.ctl.rate, a = this.aim, o = this.aimWas ||= new Vector3().copy(a); if (a.dot(o) < .8 || dt <= 0 || this.input.s.device !== 'mouse' || this.input.s.free || this.input.s.direct) { if (this.lean && !this.input.s.direct && !this.byHand) w.copy(this.lean); else w.set(0, 0, 0); } else { v1.copy(a).sub(o).multiplyScalar(1 / dt); const l = v1.length(); if (l > .55) v1.multiplyScalar(.55 / l); w.lerp(v1, 1 - Math.exp(-dt / .11)); } o.copy(a); }
  // Height of what stands at this place, landmarks included; what hangs above y, like the deck of a bridge, does not count.
  // sx, sz: half a step of whoever looks ahead in steps, so that a pylon or a cable cannot slip between two of them.
  top(x, z, y, sx = 0, sz = 0) { let h = this.world.roof(x, z); const far = 12 + Math.abs(sx) + Math.abs(sz); for (const o of this.towers) { const dx = x - o.x, dz = z - o.z; if (Math.abs(dx) > o.r + far || Math.abs(dz) > o.r + far || y < o.y - o.hy - 6 || o.y + o.hy <= h) continue; if (Math.abs(dx * o.c - dz * o.s) < o.hx + 11 + Math.abs(sx * o.c - sz * o.s) && Math.abs(dx * o.s + dz * o.c) < o.hz + 11 + Math.abs(sx * o.s + sz * o.c)) h = o.y + o.hy; } return h; }
  // Under a bridge: the height comes from there, the turn stays with the pilot.
  under() {
    const p = this.player, c = p.f.ctl, V = Math.hypot(p.vel.x, p.vel.z) || 1, a = this.duck.lift(); if (this.duck.hold) { c.aim.x = p.vel.x / V; c.aim.z = p.vel.z / V; c.turn = c.bank = 0; } if (c.mode === 'hand') { const f = p.f, one = clamp(f.alpha / Math.max(.6, f.nLift), .01, .09); c.climb = clamp(a / V + 3.5 * (a * .3 / V + one * (1 + a / 9.81) - f.alpha), -.45, .55); return; }          // the nose leads: first the wings have to bite
    const h = Math.hypot(c.aim.x, c.aim.z) || 1; c.aim.set(c.aim.x / h, (p.vel.y + a * .5) / V, c.aim.z / h).normalize(); c.path = true;
  }
  // Low down the flight computer keeps the path just clear of what is ahead, however low the ring is held. And nobody flies into the side of a carrier.
  skim() {
    const p = this.player, P = p.pos, v = p.vel, c = p.f.ctl, h = Math.hypot(v.x, v.z) || 1; if (P.y - this.floor < 340) { let need = -9; for (let i = 0; i < 4; i++) { const t = SKIM[i], s = (this.top(P.x + v.x * t, P.z + v.z * t, P.y + v.y * t) + 24 - P.y) / (h * t); if (s > need) need = s; } need = Math.min(.75, need + Math.max(0, p.f.alpha * p.up.y)); if (c.aim.y < need) { c.aim.y = need; c.aim.normalize(); } }
    for (const u of this.units) { if (u.team !== 1 || !u.alive || !(u.k.big || u.k.ship || u.boss)) continue; const dx = P.x - u.pos.x, dy = P.y - u.pos.y, dz = P.z - u.pos.z, R = u.radius + 620; if (dx * dx + dy * dy + dz * dz > R * R) continue; const t = 1.35; if (u.strike(dx, dy, dz, dx + (v.x - u.vel.x) * t, dy + (v.y - u.vel.y) * t, dz + (v.z - u.vel.z) * t, 15, this.hx ||= { t: 0 }) < 0) continue; const top = dy > -8 || u.k.ship || P.y - this.floor < 160; c.aim.set(v.x / h, top ? .85 : -.6, v.z / h).normalize(); c.rate.set(0, 0, 0); break; }
  }
  // Ground collision avoidance, as real fighters have it. It stays silent while any escape is still open a moment later:
  // straight on, a pull, a break left or right. When the last one is about to close, it flies the best of them.
  guard(dt) {
    const p = this.player, P = p.pos, v = p.vel, c = p.f.ctl; if (P.y > 3600 || this.duck.on) { this.saving = 0; return; }          // the way under a bridge has been looked at already
    // A turn that leads past a tower only counts while the pilot wants it too. Pulled back the other way, or let go, it ends here: then straight on has to be clear as well.
    const H = Math.hypot(v.x, v.z) || 1, turn = (v.x * p.acc.z - v.z * p.acc.x) / (H * H), want = (v.x * c.aim.z - v.z * c.aim.x) / H; this.flat = Math.abs(turn) > .05 && want * Math.sign(turn) < .04;
    const FAR = 6.3 * clamp(p.f.tas / 270, 1, 1.9), T = this.escape(this.saving > 0 ? 4 : 0, 0), open = T >= FAR;
    if (!(this.saving > 0)) {
      if (open || this.duck.open > 0 && T * H > this.duck.far - 90) return; for (let m = 1; m < 4; m++) if (this.escape(m, .6) >= FAR) return;
      let best = -1; for (let m = 1; m < 4; m++) { const t = this.escape(m, 0) + this.escape(m, .5) + (m === 1 ? .4 : 0); if (t > best) { best = t; this.way = m; } } this.saving = 5; this.stay = .8; if (this.escape(this.way, 0) < FAR) this.duck.sos = .2;
    } else if (open && (this.escape(0, 0) >= FAR || this.escape(1, .6) >= FAR || this.escape(2, .6) >= FAR || this.escape(3, .6) >= FAR) && this.saving < 4.6 && (v.y > -2 || P.y - this.floor > 220) && P.y - this.floor > 45) { this.saving = 0; return; } else {
      const now = this.escape(this.way, 0); if (now < 3) { this.duck.sos = .2; let best = now + (this.stay > 0 ? 1.5 : .3); for (let m = 1; m < 4; m++) { const t = m === this.way ? 0 : this.escape(m, 0); if (t > best) { best = t; this.way = m; this.stay = .8; } } } }          // changing its mind costs time: only for a much better way
    // while it sinks, a turn must first carry its own weight
    this.saving -= dt; this.stay -= dt; const h = Math.hypot(v.x, v.z) || 1, X = v.x / h, Z = v.z / h; if (this.way === 1) c.aim.set(X, 1.4, Z); else { const s = this.way === 2 ? 1 : -1; c.aim.set(X * .15 + Z * s, .12 + clamp(-4 * v.y / h, 0, .8), Z * .15 - X * s); } c.aim.normalize(); c.rate.set(0, 0, 0); c.path = true; c.gLimit = 99; c.burner ||= p.f.tas < 240; this.aim.copy(this.way === 1 ? this.aim.set(X, Math.max(.05, v.y / h), Z).normalize() : p.fwd);
  }
  // Seconds until a manoeuvre begun after `wait` meets the ground or a house; it looks 6.3 s ahead, further when fast, and that means clear. 0 as now, 1 up, 2 left, 3 right, 4 straight on:
  // let go of a turn and wings level, what a rescue has to find clear before it gives the stick back.
  // The jet does not answer at once: measured, a pull or a break has nothing to show for .2 s and reaches full strength after 1.1 s, a break the other way after 1.4 s, though the old turn is gone as soon as the wings roll.
  escape(mode, wait, path) {
    const coast = mode === 4; if (coast) mode = 0; const p = this.player, f = p.f, v = p.vel, V = Math.max(60, f.tas), w = this.world, a = Math.min(f.gAvail, f.strain ?? 9) * .88 * 9.8; let x = p.pos.x, y = p.pos.y, z = p.pos.z, el = Math.asin(clamp(v.y / V, -1, 1)), hd = Math.atan2(v.x, -v.z); const h2 = v.x * v.x + v.z * v.z || 1, side = (v.x * p.acc.z - v.z * p.acc.x) / h2, turn = this.flat || coast ? 0 : side, q = clamp(V / 270, 1, 1.9);
    // what is left of an old pull does not count once the thumb wants something else
    const now = p.acc.y / V, rise = coast ? 0 : f.ctl.mode === 'hand' ? Math.min(now, Math.max(0, f.ctl.climb) + .01) : now;
    // the wings roll there first, the short way round
    let roll = mode > 1 ? (mode === 2 ? -1.35 : 1.35) - Math.atan2(-f.right.y, p.up.y) : 0; roll = Math.abs(Math.atan2(Math.sin(roll), Math.cos(roll)));
    const from = mode === 1 ? now : side, to = (mode === 1 ? a - 9.8 : mode === 2 ? -a : a) / V, long = mode === 1 ? .95 : Math.min(.55 + .42 * roll, .93 + .14 * roll) + Math.max(0, -el) * 4, first = .15 + Math.max(0, -el) * .3 - (mode > 1 ? .5 * clamp(-from * V * Math.sign(to) / 40, 0, 1) : 0), grow = t => from + (to - from) * smooth(first, .15 + long, t - wait);
    for (let t = 0; t < 6.3 * q;) { const s = t < 2.4 ? .1 : .3 * q; t += s;
      if (mode === 0 || t <= wait) { if (t < 3) hd += turn * s; if (t < 1) el += rise * s; } else { const r = grow(t - s / 2) * s; if (mode === 1) { el = Math.min(1.25, el + r); hd += side * Math.max(0, 1 - (t - wait) / .6) * s; } else { hd += r; if (t > wait + long * .5) el += clamp(.05 - el, -a / V * s * .3, a / V * s * .3); } }
      const k = Math.cos(el) * V * s, sn = Math.sin(hd), cs = Math.cos(hd), near = t < 2.4, dy = Math.sin(el) * V * s, r = 13; x += sn * k; z -= cs * k; y += dy; if (path) path.push(x, y, z);
      if (y < (near ? this.top(x, z, y) : this.top(x, z, y, sn * k * .5, cs * k * .5)) + 14 || near && (y < this.top(x + cs * r, z + sn * r, y) + 6 || y < this.top(x - cs * r, z - sn * r, y) + 6)) return t;
      // the houses, over the whole strip the jet needs: a tower can be ten metres wide, and must not stand between two places looked at
      for (let i = 0, n = near ? 3 : 8, e = near ? 2 : 1, u = r / 2; i < n; i++) { const b = k * i / n, X = x - sn * b, Z = z + cs * b, Y = y - dy * i / n; for (let j = -e; j <= e; j++) if (Y < w.house(X + cs * u * j, Z + sn * u * j) + (j === 2 || j === -2 ? 6 : 14)) return t; } }
    return 6.3 * q;
  }
  callGift() { if (this.campaign.arcade) return; if (this.campaign.free) { this.emit('map'); return; } if (!this.navy || this.over) { this.sound.play('uiback', { gain: .4 }); return; } this.navy = 0; this.campaign.navyStrike(); }
  // Hands off: hold a safe path while the film cameras have the picture.
  steerAuto() { const p = this.player, f = p.f, c = f.ctl, A = this.pilot ||= new Pilot(p, this); if (this.autoT === undefined || this.time - this.autoT > .05) { this.autoT = this.time; A.u = p; A.dir.set(p.vel.x, p.vel.y * .3, p.vel.z).normalize(); if (this.lap) { A.dir.applyQuaternion(q1.setFromAxisAngle(UP, .12)); A.dir.y = clamp((1300 - p.pos.y) / 4000, -.1, .22) * (f.thin ? 0 : 1); A.dir.normalize(); } A.path = true; A.gl = 4; A.avoid(120); c.mode = 'aim'; c.path = true; c.aim.copy(A.dir); c.gLimit = A.gl; } c.burner = p.f.tas < 200; c.throttle = Math.max(c.throttle, .7); c.brake = 0; c.override = false; c.roll = c.yaw = 0; this.aim.copy(p.fwd); }
  // Which way the hand is pushing just now, for the dodge.
  sideways(S) { if (S.direct || S.roll) return S.roll; if (this.byHand) return clamp(v1.copy(this.aim).dot(this.player.right) * 4, -1, 1); return S.aimX; }
  // Is there room to jump sideways? `side` of the flat direction r, m metres, seen from here and from where the jet will be.
  room(r, side, m, n = 4) { const p = this.player, w = this.world, P = p.pos; for (let i = 0; i < n; i++) { const t = i * .28, x = P.x + p.vel.x * t, y = P.y + p.vel.y * t, z = P.z + p.vel.z * t; v2.set(x, y, z); v3.set(x + r.x * side * m, y, z + r.z * side * m); if (w.roof(v3.x, v3.z) > y - 12 || this.top(v3.x, v3.z, y) > y - 12 || w.hit(v2, v3, null)) return false; } return true; }
  ghosted(u, from, type) { if (!this.dodge.stops(type)) return false; this.dodge.saved(from); return true; }
  popFlares() { const p = this.player; if (p.flares <= 0 || (this.flareT || 0) > this.time) return; p.flares--; this.flareT = this.time + .7; this.flareN = 3; this.sound.play('flare', { gain: .8 }); }
  // One of those diving on the city just now, the one that needs the smallest turn.
  raider() { let R = null, a = 9; for (const s of this.campaign.swarms || []) if (s.raid) for (const u of s.raid.units) if (u.alive && !u.gone && this.valid(u)) { const o = this.order(u); if (o < a) { a = o; R = u; } } return R; }
  // The target button: always another one. First whoever is diving on the city, then who is near and ahead. Nobody comes twice while others wait for their turn, or a flock that moves would throw it back and forth between the same two.
  nextTarget() {
    const T = this.selected, had = this.had ||= new Set(), p = this.player; if (this.time - (this.hadAt ?? -9) > 6) had.clear(); this.hadAt = this.time; if (T) had.add(T); let best = null;
    for (let turn = 0; turn < 2 && !best; turn++) {
      let a = 1e9; for (const u of this.units) { if (u === T || had.has(u) || !this.valid(u)) continue; const k = u.k, s = v1.copy(u.pos).sub(p.pos).angleTo(p.fwd) + u.pos.distanceTo(p.pos) / 5000 - (k.small && u.brain?.dive ? 1.4 : 0) + (k.small && !u.brain?.dive ? .25 : 0) + (u.bonus ? 1 : 0) + (u.kind === 'siphon' && u.part('heart').immune ? 2 : 0); if (s < a) { a = s; best = u; } }
      if (!best) { had.clear(); if (T) had.add(T); }
    }
    this.choose(best || (T && this.valid(T) ? T : null));
  }
  // Chosen by hand. It always shows: the frame closes in on it, and when nobody is there it says so.
  choose(T) { if (T !== this.selected) this.lock = 0; this.selected = T; this.manual = this.time + 12; this.picked = this.real; if (T) this.sound.play('ui', { gain: .4 }); else { this.sound.play('uiback', { gain: .4 }); this.note('No enemy in range'); } }
  order(u) { return v1.copy(u.pos).sub(this.player.pos).normalize().angleTo(this.player.fwd) + u.id * 1e-7; }
  valid(u) { return u.team === 1 && u.alive && !u.gone && !u.rock && !u.mute && u.pos.distanceTo(this.player.pos) < (this.jam ? 3500 : this.player.sensors?.range || 14000); }

  step(dt) {
    this.tick++; this.time += dt; const U = this.units, w = this.world, p = this.player, f = p.f;
    for (let i = 0; i < U.length; i++) { const u = U[i]; u.prev.copy(u.pos); u.lastHit += dt; }
    if (p.alive && this.campaign.drive?.(dt)) { p.prev.copy(f.pPos); } else if (p.alive) { f.agl = p.pos.y - this.floor; this.ahead = (this.ahead || 0) + (this.nova.on > 0 ? 2.1 : 1); v1.copy(p.pos); q1.copy(p.quat); while (this.ahead >= 1) { this.ahead -= 1; f.step(dt, this.env); } f.pPos.copy(v1); f.pQuat.copy(q1); this.guns(dt); if ((this.tick % 6) === 0) this.circling(dt * 6); if ((this.tick % 30) === 3) this.lookAhead(); if (this.tick & 1) this.seek(dt * 2); this.bumpWorld(dt); }
    for (let i = 0; i < U.length; i++) {
      const u = U[i]; if (u.player || u.gone) continue; const b = u.brain;
      if (u.alive) { if (b?.think && (this.tick + u.id) % 6 === 0) b.think(dt * 6); if (u.f && u.alive) { u.f.agl = u.pos.y; u.f.step(dt, null); } b?.act?.(dt); if (!u.k.ship && !u.k.ground && !u.rock && !u.boss && !u.k.coil && u.kind !== 'serpent' && u.kind !== 'manta' && (this.tick + u.id) % 5 === 0 && u.pos.y < 3000 && !u.brain?.dive && u.pos.y < w.roof(u.pos.x, u.pos.z) + 1.5 && u !== this.wingman) { u.hp = 0; u.alive = false; this.fx.explosion(u.pos, 1.2); this.onKill(u, null, 'crash', u.pos); u.gone = true; } }
      else if (u.falling > 0) this.fall(u, dt); else u.gone = true;
      if (u.rock && (u.pos.y < p.pos.y - 5000 || u.pos.distanceToSquared(p.pos) > 1.2e8)) u.gone = true;
    }
    this.nerve.step(dt); this.volley.step(dt); this.dodge.step(dt); this.hunt.step(dt); this.nova.step(dt, this.blast); this.weapons.step(dt); if (p.alive && (this.tick & 1)) this.bumpUnits();
  }
  // Dying machines come down. Where people live they are led to the water (wrecks.js), out in the hills they fall under the same physics they flew by.
  fall(u, dt) {
    u.falling -= dt; const w = this.world; if (u.k.ship) { u.tilt.x += dt * .004; u.tilt.z += dt * .011 * u.tilt.s; u.pos.y -= dt * (40 - u.falling) * .035; if (u.falling < 0) u.gone = true; return; }
    if (u.boss) { u.brain.act(dt); u.tilt ||= { x: 0, z: 0, s: 1 }; return; }
    if (u.end) { u.falling = 1; if (this.wrecks.step(u, dt)) u.gone = true; return; }
    if (!u.f) { u.vel.y -= 9 * dt; u.pos.addScaledVector(u.vel, dt); u.tilt ||= { x: 0, z: 0, s: this.rnd() < .5 ? 1 : -1 }; u.tilt.x -= dt * .1; u.tilt.z += dt * .07 * u.tilt.s; if ((this.crack = (this.crack || 0) - dt) < 0) { this.crack = .22; const q = u.parts[Math.floor(this.rnd() * u.parts.length)]; this.fx.explosion(u.point(q.x, q.y, q.z, v1), 1.4 + this.rnd(), u.vel); this.sfx('boom', v1, .8); } const h = w.roof(u.pos.x, u.pos.z); if (u.pos.y < h + 6 || u.falling < 0) { v1.set(u.pos.x, h + 4, u.pos.z); this.fx.explosion(v1, 7); if (h <= .2) this.fx.splash(v1, 12); this.sfx('bigboom', v1, 1.4); this.impact('large', v1); u.gone = true; } return; }
    const c = u.f.ctl; c.mode = 'stick'; c.pitch = -.12; c.roll = u.spinTo; c.throttle = 0; c.burner = false; u.f.step(dt, null); if (u.falling < 0 && u.kind !== 'anvil' && u.kind !== 'howler' && u.pos.y > 300) { this.fx.explosion(u.pos, .9, v1.copy(u.vel).multiplyScalar(.5)); this.sfx('boom', u.pos, .8); u.gone = true; return; }
    const g = w.roof(u.pos.x, u.pos.z); if (u.pos.y < g + 2) { const water = g <= .2; this.fx.explosion(v1.set(u.pos.x, g + 2, u.pos.z), u.radius > 20 ? 3.4 : 1.7); if (water) this.fx.splash(v1, 6); else this.fx.dust(v1, 4); this.sfx('bigboom', u.pos, 1); this.impact('medium', u.pos); u.gone = true; }
  }
  // Does the hand point at a place in the world? Then the ring is what aims. A stick only says how hard to turn, so there it is the nose.
  get byHand() { const s = this.input.s; return s.device === 'mouse' && !s.free && !s.direct; }
  // Where a weapon that can turn `lim` rad off the nose looks: at the ring, as far as it goes.
  sight(lim, out) { const f = this.player.fwd; if (!this.byHand) return out.copy(f); const a = this.aim.angleTo(f); return a <= lim ? out.copy(this.aim) : out.copy(f).lerp(this.aim, clamp(Math.sin(lim) / Math.sin(Math.min(a, 1.5)), 0, 1)).normalize(); }
  // The gun sits in a mount that turns a few degrees and follows the ring, however far the nose still has to come round. Close to
  // the lead mark it goes onto the mark: the hand brings it there, the gun does the last degree.
  train(dt) {
    const p = this.player, f = p.fwd, L = this.leadDir, W = this.sight(this.kit.gun.mount, this.mark ||= new Vector3()), was = this.markWas ||= new Vector3().copy(f), E = this.swing ||= new Vector3(), B = this.barrel ||= new Vector3().copy(f); this.onMark = false; let k = 0;
    const T = this.selected; if (T && this.leadOn && L.angleTo(f) < this.kit.gun.mount * 1.15) { const snap = this.hard.snap * (this.help.thumbs ? 2.4 : this.byHand ? 1 : 1.35) + Math.min(.02, .5 * T.radius / T.pos.distanceTo(p.pos)); k = 1 - smooth(snap * .75, snap, Math.min(W.angleTo(L), f.angleTo(L))); if (k > 0) W.lerp(L, k).normalize(); }
    if (was.distanceToSquared(W) > 1.4e-4) E.add(was).sub(W); was.copy(W); E.multiplyScalar(Math.exp(-dt * 15)); B.copy(W).add(E).normalize(); this.onMark = k > .9 && B.angleTo(L) < .008;      // it swings to a new place, and then stays on it without trailing
  }
  guns(dt) {
    const p = this.player, g = p.gun, f = p.f, m = this.kit.gun.muzzle, kick = this.kit.gun.kick, jam = g.jam; this.train(dt); p.point(m[0], m[1], m[2], v1); const n = this.weapons.fire(p, g, v1, this.barrel, p.vel, dt, this.trigger && !this.over);
    if (n && this.sides) this.flank(n, v1); if (n) { this.stats.fired += n; if ((this.bang = (this.bang || 0) + n) >= 2) { this.bang = 0; this.fx.muzzle(v1, this.barrel, p.vel); const o = this.gunO ||= { gain: .75, pan: .06, rate: 1, echo: 0, hold: .09 }; o.rate = g.t.rate / 55 * (.55 + .45 * this.slow) * (1 - .06 * g.heat); o.hold = .09 / Math.max(.25, this.slow); o.echo = clamp(1.1 - (p.pos.y - this.floor) / 700, 0, 1); this.sound.play('gun', o); this.rig.punch(.5 * kick); } this.engine.rumble = .5 * Math.max(1, kick); this.heard(); f.q -= .0011 * kick * n; f.r += .0005 * n * (this.rnd() - .3); }
    if (g.jam && !jam) { this.sound.play('jam', { gain: .45 }); this.hint('hot', 'Gun is hot: it fires slower until it cools', 2); }
    if (this.flareN > 0 && (this.flareAt = (this.flareAt || 0) - dt) <= 0) { this.flareN--; this.flareAt = .16; this.weapons.flare(p); }
    if (this.wantMissile) { this.wantMissile = false; this.launch(); }
  }
  // Guns under the wings: the same burst from beside, all of it meeting where the first one aims.
  flank(n, from) { const p = this.player, T = this.selected, far = T ? clamp(T.pos.distanceTo(p.pos), 250, 1600) : 900, G = this.flankT ||= { ...p.gun.t }; Object.assign(G, p.gun.t); G.damage *= .55; v2.copy(from).addScaledVector(this.barrel, far); for (let k = 0; k < this.sides; k++) { p.point(k === 2 ? 0 : k ? -4.4 : 4.4, k === 2 ? 1.6 : -.5, 0, v3); v4.copy(v2).sub(v3).normalize(); for (let j = 0; j < n; j++) this.weapons.shell(p, G, v3, v4, p.vel, j / G.rate, true); } this.stats.fired += n * this.sides; }
  launch() { const T = this.selected, k = this.pick; if (this.over || this.racks[k] <= 0 || !T || this.lock < 1) { this.sound.play('uiback', { gain: .5 }); if (!this.over) this.note(this.racks[k] <= 0 ? `Next missile in ${Math.ceil((1 - Math.max(...Object.values(this.reloads))) * RELOAD[k])} s` : !T ? 'No target' : this.wall ? 'Something is in the way' : T.pos.distanceTo(this.player.pos) < (this.player.arms?.[k] || MISSILES[k]).min ? 'Too close: use the gun' : 'Not locked yet'); return; } this.nerve.fought(); const p = this.player, side = this.racks[k] % 2 ? 1 : -1; this.racks[k]--; p.point(side * 2.6, -.8, 0, v1); this.weapons.launch(p, k, T, v1, p.fwd, 12); this.heard(); if ((p.arms?.[k].salvo || 1) > 1 && this.racks[k] > 0) { const T2 = this.other(T); if (T2) { this.racks[k]--; p.point(-side * 2.6, -.8, 0, v1); this.weapons.launch(p, k, T2, v1, p.fwd, 12); } } this.fx.ignite(v1, p.vel); this.sound.play('missile', { gain: .9, pan: side * .3 }); this.shakeBy(.16); this.lock = .55; this.stats.shots = (this.stats.shots || 0) + 1; }
  // A quiet jet is quiet until it shoots; the first instant still belongs to the dark.
  heard() { if (this.time > (this.loud || 0)) this.loudFrom = this.time + .7; this.loud = this.time + 5; }
  // The second target of a pair: the next one ahead that is not already the first.
  other(T) { let b = null, s = 1.1; for (const u of this.units) { if (u === T || !this.valid(u) || u.k.small) continue; const a = v2.copy(u.pos).sub(this.player.pos).angleTo(this.player.fwd); if (a < s) { s = a; b = u; } } return b || T; }
  // Picks a target near the nose, builds the lock, works out where the gun has to point.
  seek(dt) {
    const p = this.player, f = p.f; let T = this.selected; if (T && !this.valid(T)) T = this.selected = null; this.dwell = (this.dwell || 0) + dt;
    // it goes for what the ring points at, and stays with it: another one has to be clearly better, and not every moment
    const off = T ? v1.copy(T.pos).sub(p.pos).length() : 0, keen = T && (this.trigger || this.blast) && this.dwell > .25 && (v1.angleTo(this.aim) > .2 || off > 3000); if (!this.help.on && (!T || (this.manual || 0) < this.time && (keen || this.lock < .3 && this.dwell > .9))) { let best = 1.05, b = T; for (const u of this.units) { if (!this.valid(u)) continue; v1.copy(u.pos).sub(p.pos); const d = v1.length(), a = v1.angleTo(this.aim), s = a + d / 16000 + (d > 3500 ? .3 : 0) - (u === T ? .3 : 0) - (u.k.small ? u.brain?.dive ? .1 : 0 : u.f && d < 3000 ? .22 : .08); if (s < best) { best = s; b = u; } } if (b !== T) { this.selected = T = b; this.lock = 0; this.dwell = 0; } }
    this.leadOn = false; let tone = ''; if (T) {
      this.weakOf(T, v1); const d = v1.distanceTo(p.pos), a = v2.copy(v1).sub(p.pos).angleTo(p.fwd); if (d < 1900) { const t = lead(p.pos, p.vel, T, p.gun.t, this.leadDir, T.vel, T.acc, v1); this.leadOn = t > 0; }
      const heat = T.heat >= .5 && !T.k.ship; this.pick = this.racks.dart > 0 && d < 4300 && heat || this.racks.lance <= 0 ? 'dart' : 'lance'; const M = p.arms?.[this.pick] || MISSILES[this.pick], held = this.lock >= 1, sure = this.dodge.eye === T && a < 1.3; if (this.tick % 24 === 1) this.wall = !!this.world.hit(p.pos, v1, null); const ok = this.racks[this.pick] > 0 && d < M.range && d > M.min * .6 && (sure || !this.jam && a < M.cone * (held ? 1.35 : 1) && !this.wall); if (ok) this.slack = .7; else this.slack = (this.slack || 0) - dt; this.lock = clamp(this.lock + (ok ? dt / (M.lock * (1 - .14 * this.up.weapons)) : this.slack > 0 ? 0 : -dt * 2.2), 0, 1); this.fair = d > M.min * 1.8 && d < M.range * .62 && a < M.cone * .8; tone = ok ? this.lock >= 1 ? 'locked' : 'seek' : '';
    } else this.lock = 0;
    if (tone !== this.lockTone) { if (this.lockTone) this.sound.tone(this.lockTone, false); if (tone) this.sound.tone(tone, true); if (tone === 'locked') this.sound.play('lock', { gain: .5 }); this.lockTone = tone; }
  }
  // Turning hard round something slow that never comes onto the nose: every new pilot does it, and nobody works out why. Say so.
  circling(dt) {
    const p = this.player; let near = null, d = 1500; for (const u of this.units) { if (u.team !== 1 || !u.alive || u.gone || u.rock) continue; const e = u.pos.distanceTo(p.pos) * (u.f ? 1.6 : u.k.small ? 2.2 : 1); if (e < d) { d = e; near = u; } }
    const on = near && Math.abs(p.f.nz) > 3 && v1.copy(near.pos).sub(p.pos).angleTo(p.fwd) > .8; this.ringT = Math.max(0, (this.ringT || 0) + (on ? dt : -dt * 1.5)); if (this.ringT > 6.5) { this.ringT = 0; this.extend = this.time + 3.6; this.chat('ring', 'HALE', ['You are circling it. Fly straight out for a few seconds, then turn back in.', 'Too close to turn onto it. Extend, then come around.'], 16); }
  }
  // The point of a unit worth aiming at: an open bay, a launcher, or simply its middle.
  weakOf(u, out) { out.copy(u.pos); if (u.k.ground) out.y += 2.6; if (u.k.small || u.f || u.parts.length < 3) return out; const p = this.player.pos; let best = 1e18; for (const q of u.parts) { if (q.immune || q.dead || /^(hull|wings|ring|spire)/.test(q.name)) continue; u.point(q.x, q.y, q.z, v2); let d = v2.distanceToSquared(p) + 1; if (q.name[0] === 'b' && (u.kind === 'hive' || u.boss) || q.name === 'reactor' || q.name === 'core' || q.name === 'heart') d *= .02; if (d < best) { best = d; out.copy(v2); } } return out; }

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
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz), rel = v1.copy(p.vel).sub(u.vel).length(); if (d < 65 && rel > 230 && (this.whoosh || 0) < this.time) { this.whoosh = this.time + .8; if (!((u.went || 0) > this.time)) this.sfx('whoosh', q, 1); this.shakeBy(.3); this.nova.give(u.rock ? .015 : .05); this.score += 25 * this.combo; }
      if (u.strike(p.prev.x - u.prev.x, p.prev.y - u.prev.y, p.prev.z - u.prev.z, dx, dy, dz, 3.4, this.hx ||= { t: 0 }) < 0) continue; const body = u.k.coil ? u.head : u; if ((body.bumped || -9) + 1.2 > this.time) continue; if (p.ghost && (u.k.pearl || u.k.small && this.campaign.arcade)) { this.dodge.saved(u); continue; } body.bumped = this.time; const hurt = u.boss ? 70 : u.k.coil || u.kind === 'serpent' ? 34 : u.k.pearl ? 17 : u.rock ? 30 : u.k.small ? 14 * (this.campaign.ramming ?? 1) : u.k.ship || u.kind === 'hive' ? 130 : 60; this.weapons.damage(p, u, hurt, v2.copy(p.pos), 'ram', 0); if (!u.boss && !u.k.ship && !u.k.coil && u.kind !== 'serpent' && u.kind !== 'hive') this.weapons.damage(u, p, 400, v2.copy(q), 'ram', 0); else p.vel.addScaledVector(v3.set(dx, dy, dz).normalize(), 90); this.impact(u.k.small || u.k.pearl ? 'medium' : 'large', null); if (p.hp <= 0) this.die(fate(u, 'ram') + this.nerve.advice);
    }
  }

  // Is there a mountain in the next nine kilometres of this heading? Then no dash: at twice the speed of sound nobody turns in time.
  lookAhead() { const p = this.player, v = p.vel, h = Math.hypot(v.x, v.z) || 1, w = this.world, B = this.towers; B.length = 0; if (p.pos.y < 1400) for (const o of w.collide) { const x = o.x - p.pos.x, z = o.z - p.pos.z; if (x * x + z * z < 1.2e7 && o.y + o.hy > 12) B.push(o); } this.walls = false; for (let i = 1; i < 13; i++) { const d = i * 750; if (w.ground(p.pos.x + v.x / h * d, p.pos.z + v.z / h * d) > p.pos.y + v.y / h * d * .6 - 180) { this.walls = p.pos.y < 3600; return; } } }

  // --- things that only need doing once a frame ---------------------------------------------------------------------------------
  housekeeping(sdt, dt) {
    const p = this.player, f = p.f, s = this.stats, L = this.campaign.leg, env = this.env, W = this.world.mood?.wind || this.engine.wind; const sh = this.trait === 'quiet' && !(this.time < (this.loud || 0) && this.time > (this.loudFrom || 0)); p.sig = this.trait === 'quiet' && !sh ? 1 : p.sensors?.sig ?? 1; p.power = (this.punch || 1) * (sh ? 2 : 1) * (this.dodge.counter > 0 ? 2 : 1) * (1 + .055 * (this.combo - 1)); if (this.over !== 'win') { s.time += sdt; s.missionTime = (s.missionTime || 0) + sdt; } if (p.alive && p.pos.y - this.floor < 61 && !this.lap) { s.low += sdt; if (f.tas > 170) this.nova.give(sdt * .016); }
    for (let i = this.units.length - 1; i >= 0; i--) { const u = this.units[i]; if (u.gone && u !== p) { this.vis.drop(u); if (u === this.selected) this.selected = null; this.units.splice(i, 1); } }
    if (p.alive && !this.over) { const Q = this.reloads; for (const r in Q) { if (this.racks[r] >= this.rackMax[r]) Q[r] = 0; else if ((Q[r] += sdt / RELOAD[r]) >= 1) { Q[r] = 0; if (++this.racks[r] === 1 && this.racks.dart + this.racks.lance === 1) { this.sound.play('ui', { gain: .5 }); this.hint('load', 'A missile is ready again', 3); } } } if (p.flares < this.flareMax && (this.flareUp = (this.flareUp || 0) + sdt) > 6) { this.flareUp = 0; p.flares++; } }          // the bays reload in flight: a button never stays dead
    if (this.comboT > 0 && (this.comboT -= sdt) <= 0) this.combo = 1; if (p.lastHit > 6 && p.alive) this.shield = Math.min(this.shieldMax, this.shield + sdt * this.shieldMax * (.09 + .025 * this.up.armour)); if (this.awayT > 0 && (this.awayT -= sdt) <= 0 && this.wingman) { this.wingman.gone = true; this.wingman = null; }
    if (W) env.wind.set(W[0] * .5, 0, W[1] * .5); env.gust = L?.storm ? 5.5 : L?.id === 'fjord' ? 1.6 : .7; f.ram += (((this.dash || f.spec.dash && p.pos.y - this.floor > 400) && !this.walls && f.wetness > .5 && f.mach > .95 ? 1 : 0) - f.ram) * (1 - Math.exp(-sdt * .8)); this.engine.rumble = Math.max((this.engine.rumble || 0) * Math.exp(-dt * 14), f.buffet * .8 + f.ram * .22 + f.wetness * .06 + (this.lap ? 0 : env.gust * .03));
    if (p.alive && p.pos.y - this.floor < 16 && this.floor <= .2 && f.tas > 120 && (this.wake = (this.wake || 0) + sdt) > .05) { this.wake = 0; this.fx.splash(v1.set(p.pos.x - p.vel.x * .06, .3, p.pos.z - p.vel.z * .06), .55 + (16 - p.pos.y) * .05); }
    if (f.boom) { this.sound.play('sonic', { gain: .8 }); this.shakeBy(.5); this.fx.ring(p.pos, 26, 0xc8d8ff, .5); } for (const u of this.units) if (u.f && u.f.boom && u !== p) this.sfx('sonic', u.pos, .8);
    if (L?.storm && !this.campaign.lull && (this.sheet = (this.sheet ?? 1) - sdt) <= 0) { this.sheet = 1.2 + Math.random() * 4; const a = Math.random() * 6.28, r = 5000 + Math.random() * 11000; this.fx.sheet?.(p.pos.x + Math.cos(a) * r, 1900 + Math.random() * 1700, p.pos.z + Math.sin(a) * r, .45 + Math.random() * .5); }   // far off the cloud flickers from within
    if (L?.storm && !this.campaign.lull && (this.bolt = (this.bolt ?? 4) - sdt * (.45 + .55 * (this.world.pour ?? 1))) <= 0) { this.bolt = 2.4 + this.rnd() * 6; const a = this.rnd() * 6.28, r = 1500 + this.rnd() * 6500; if (!this.vis.strike(v1, v2)) { v1.set(p.pos.x + Math.cos(a) * r, 1500 + this.rnd() * 900, p.pos.z + Math.sin(a) * r); v2.set(v1.x + (this.rnd() - .5) * 700, 0, v1.z + (this.rnd() - .5) * 700); } v2.y = this.world.roof(v2.x, v2.z); this.fx.lightning(v1, v2, .7 + this.rnd() * .6); this.sfx('thunder', v2, 1.6); }
    const K = this.clockAt; if (K && K.left < 10.5 && K.left > 0 && Math.ceil(K.left) !== this.ticked) { this.ticked = Math.ceil(K.left); this.play2('count', 'warn', .5); }
    // ground coming up: would a six-g pull still clear it?
    const V = f.tas, sink = -p.vel.y; this.pull = false; if (p.alive && P_low(p) && !this.auto && !this.duck.on) { const t = 2.1, g = this.world.ground(p.pos.x + p.vel.x * t, p.pos.z + p.vel.z * t), loss = sink > 0 ? sink * .7 + V * V * (1 - Math.sqrt(Math.max(0, 1 - Math.min(1, sink * sink / (V * V))))) / 49 : 0; this.pull = p.pos.y - loss - (sink > 0 ? 25 : 0) < this.floor || p.pos.y + p.vel.y * t < g - 5 && p.pos.y - this.floor > 0 && g > 12; } if (this.pull && !(this.pullT > this.time)) { this.pullT = this.time + 1.1; this.sound.play('pull', { gain: .9 }); }
    if (this.over === 'lose' && this.campaign.free && !this.told && (this.overT += dt) > (this.campaign.downtime || 2.6)) this.campaign.again(); else if (this.over === 'lose' && !this.campaign.free && (this.overT += dt) > 2.6 && !this.told) { this.told = true; this.emit('lose', { ...this.result(), win: false, fell: this.fell, reason: this.reason, cause: this.reason }); } if (this.over !== 'lose') this.told = false;
    if (this.finale) this.ending(sdt, dt); if (this.over === 'win') { this.overT += dt; if (this.waiting && this.askAt && this.overT > this.askAt) { this.askAt = 0; if (!this.emit('upgrade', { level: this.level, options: this.options() })) this.upgrade(this.options().sort((a, b) => a.stars - b.stars)[0]?.id); } }
    this.near = nearest(p.pos, this.world.regions); const S = this.fxP ||= this.engine.pFinal?.u.uFxP.value; if (S) { S.x = (.002 + .006 * this.engine.rumble) * (this.engine.lens ?? 1); S.y = 0; S.z = clamp(f.pilot.black, 0, .97) * (p.alive ? 1 : 0); } this.focus.copy(f.rPos);
  }
  // Obsidian comes apart in stages, then the light arrives.
  ending(sdt, dt) { const u = this.units.find(q => q.boss); this.finale += sdt; if (!u) return; if ((this.pop = (this.pop || 0) - sdt) <= 0 && this.finale < 3.4) { this.pop = .16; const p = u.parts[Math.floor(this.rnd() * u.parts.length)]; u.point(p.x + (this.rnd() - .5) * 60, p.y, p.z + (this.rnd() - .5) * 80, v1); this.fx.explosion(v1, 2 + this.rnd() * 2, u.vel); this.sfx('boom', v1, 1); } if (this.finale > 3.6 && !u.gone) { this.fx.explosion(u.pos, 8, u.vel); this.fx.explosion(u.point(0, 0, 80, v1), 6, u.vel); this.fx.explosion(u.point(0, 0, -80, v1), 6, u.vel); this.fx.flash(u.pos, 400); this.sfx('bigboom', null, 1); this.shakeBy(1); u.gone = true; this.say('HALE', 'Every drone on the board just went quiet. All of them. Comet... it is over.'); this.say('MAGPIE', 'Come home. Breakfast is on me. On all of us.'); this.finale = 0; } }
  radioStep(dt) { if (this.busy) { if (this.radio) { if (this.real - this.radioAt < 1.3) this.lines.unshift(this.radio); this.radio = null; this.hush = .3; } return; } while (this.lines.length && this.real - this.lines[0].at > 26) this.lines.shift();          // old news
    if (this.radio) { if ((this.radioT -= dt) <= 0) this.radio = null; return; } if ((this.hush = (this.hush || 0) - dt) > 0) return; const l = this.lines.shift(); if (!l) return; this.radio = l; this.radioAt = this.real; l.id = ++this.rid; this.radioT = 1.3 + l.text.length * .052; this.hush = .35; this.sound.play('radio', { gain: .55 }); }
  // Other jets are heard: the engine of the nearest one from where it is, and the rush of every one that goes by, begun early enough to peak as it passes.
  others(dt) {
    const p = this.player, S = this.sound; let near = null, D = 1100, n = 0, m = 0; for (const u of this.units) {
      if (u.k.small && u.team === 1 && u.alive && u.pos.distanceToSquared(p.pos) < 4e6) m++; if (u === p || !u.f || !u.alive || u.gone) continue; v1.copy(u.pos).sub(p.pos); const d = v1.length(); if (u.team === 1 && d < 2800) n++; if (d < D) { D = d; near = u; } if (d > 1000 || (u.went || 0) > this.time) continue;
      v2.copy(u.vel).sub(p.vel); const vv = v2.lengthSq(), t = vv > 2e4 ? -v1.dot(v2) / vv : -1; if (t < .1 || t > .72 * this.slow) continue; v1.addScaledVector(v2, t); const miss = v1.length(); if (miss > 330) continue; u.went = this.time + 2.5; const o = this.byO ||= { gain: 0, pan: 0, rate: 1 }; o.gain = clamp(1.3 - miss / 290, .2, 1.2); o.pan = clamp(v1.dot(p.right) / Math.max(20, miss), -1, 1) * .8; o.rate = clamp(.7 + Math.sqrt(vv) / 1300, .8, 1.35); S.play('whoosh', o);
    }
    if (S.foe) { if (near && p.alive) { const o = this.foeO ||= { gain: 0, pan: 0, rate: 1, dist: 0 }; v1.copy(near.pos).sub(p.pos).multiplyScalar(1 / Math.max(1, D)); const away = v1.dot(near.vel) - v1.dot(p.vel); o.gain = clamp(1.15 / (1 + D / 170), 0, 1) * (.6 + .5 * near.f.power + .4 * near.f.wetness); o.pan = clamp(v1.dot(p.right), -1, 1) * .85; o.dist = D; o.rate = clamp(1 - away / 620, .6, 1.6) * (.75 + .25 * this.slow); S.foe(o); } else S.foe(null); }
    // how hot it is: shells going out and coming in, how many are close, how much of us is left. Up in a second, down in five.
    const k = clamp((n ? .22 + .09 * Math.min(4, n - 1) : 0) + Math.min(.26, m * .035) + (this.time - this.fireT < 2.5 ? .3 : 0) + (this.time - this.underT < 3 ? .3 : 0) + (p.lockedBy > 0 ? .25 : 0) + (p.hp < p.max * .35 ? .15 : 0), 0, 1); this.heat += (k - this.heat) * (1 - Math.exp(-dt / (k > this.heat ? .7 : 4.5))); S.heat?.(this.heat);
  }
  voice(dt) { this.others(dt); const f = this.player.f, S = this.sound, wet = this.vis.here || 0; if (wet > .03 || this.wetTone) S.tone('rain', this.wetTone = wet > .03, { gain: wet * (this.rig.inside ? .55 : .3) }); const o = this.eo ||= { throttle: 0, burner: 0, speed: 0, mach: 0, g: 1, inside: true, buffet: 0, slow: 1 }; o.throttle = this.player.alive ? f.power : 0; o.burner = this.player.alive ? f.wetness : 0; o.speed = f.tas; o.mach = f.mach; o.g = f.nz; o.inside = this.rig.inside; o.buffet = f.buffet; o.slow = this.slow; S.engine(o); const inb = this.player.lockedBy > 0 && this.player.alive; if (inb !== this.inTone) S.tone('incoming', this.inTone = inb); const st = f.stall > .5 && this.player.alive && this.player.pos.y < 16000; if (st !== this.stTone) S.tone('stall', this.stTone = st); this.paint = Math.max(0, (this.paint || 0) - dt * 2); if (this.paint > .15 && !inb && (this.warnT || 0) < this.time) { this.warnT = this.time + .62 - .46 * Math.min(1, this.paint); const q = this.paintO ||= { gain: 0, pan: 0, rate: 1 }; q.gain = .45 + .35 * Math.min(1, this.paint); q.rate = 1 + .22 * Math.min(1, this.paint); S.play('paint', q); } }
  frameEnd(dt) {
    const c = this.engine.camera, f = this.player.f; c.updateMatrixWorld(); c.updateProjectionMatrix(); const k = this.cockpit; if (k) { k.visible = this.rig.inside && this.player.alive; if (k.visible) { v1.copy(this.rig.head).applyQuaternion(f.rQuat); k.position.copy(v1).negate(); k.quaternion.copy(f.rQuat); this.models.setControls(k, clamp(f.de * 2.2, -1, 1), clamp(f.da * 2.4, -1, 1), f.ctl.throttle); } if (this.engine.overlay) this.engine.overlay.visible = k.visible; }
    if (this.screens && this.hud.dirty >= 0) { const t = this.screens[this.hud.dirty]; if (t) t.needsUpdate = true; } this.hs.fill(dt);
  }
}
const P_low = p => p.pos.y < 3200, nearest = (q, R) => { let b = '', d = 1e18; for (const n in R) { const e = (R[n].x - q.x) ** 2 + (R[n].z - q.z) ** 2; if (e < d) { d = e; b = n; } } return b; };
