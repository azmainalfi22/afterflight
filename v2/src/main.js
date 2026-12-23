import * as THREE from 'three';
import { Engine, QUALITY } from './engine/engine.js';
import { U } from './engine/gpu.js';
import { World } from './world/world.js';
import { FX } from './world/fx.js';
import { Game } from './game/game.js';
import { Input } from './ui/input.js';
import { Hud } from './ui/hud.js';
import { Menu } from './ui/menu.js';
import { Sound } from './ui/audio.js';
import { store } from './ui/store.js';
import { Stage } from './ui/hangar.js';
import { RoamHud } from './ui/roamhud.js';
import { moneyFor, rankOf } from './game/roam.js';


const $ = (id) => document.getElementById(id), view = $('view'), S = store.settings;

// A first guess from the hardware; the frame timer corrects it within seconds.
function guess() {
  const g = document.createElement('canvas').getContext('webgl2'), e = g?.getExtension('WEBGL_debug_renderer_info'), n = (e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '').toLowerCase(); g?.getExtension('WEBGL_lose_context')?.loseContext();
  if (/swiftshader|llvmpipe|software/.test(n)) return 'low'; const small = matchMedia('(pointer: coarse)').matches; if (small) return /apple gpu/.test(n) ? 'medium' : 'low';
  if (/rtx [345]0[789]0|rx (7|9)[89]\d\d|m[234] (max|ultra)/.test(n)) return 'ultra'; if (/intel(?!.*arc)|uhd|iris|hd graphics|vega \d\b|adreno|mali/.test(n)) return 'low'; if (/gtx|rtx|radeon rx|arc|apple m/.test(n)) return 'high'; return 'medium';
}

class App {
  constructor() {
    this.auto = S.quality === 'auto'; const q = this.auto ? guess() : S.quality; this.engine = new Engine(view, q); this.world = new World(this.engine); this.sound = new Sound(); this.input = new Input(view); this.hud = new Hud($('hud'), { input: this.input });
    this.menu = new Menu({ input: this.input, sound: this.sound }); this.sound.volume(S.master, S.music); this.last = 0; this.mode = 'boot'; this.cost = 16; this.slow = this.fast = 0; this.tour = { t: 0, i: 0 };
    addEventListener('resize', () => { this.engine.resize(innerWidth, innerHeight, devicePixelRatio || 1); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'play') this.pause(); });
    view.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.mode = 'lost'; this.menu.show('error', { title: 'The graphics card stopped responding', text: 'Load the page again. If it keeps happening, close other tabs or lower the detail in Settings.' }); });
    view.addEventListener('pointermove', (e) => { const h = this.mode === 'photo' && e.buttons && this.game.rig.photo; if (h) { h.yaw -= e.movementX * .005; h.pitch = Math.max(-1.3, Math.min(1.3, h.pitch - e.movementY * .005)); } }); view.addEventListener('wheel', (e) => { const h = this.mode === 'photo' && this.game.rig.photo; if (h) h.dist = Math.max(9, Math.min(260, h.dist * Math.exp(e.deltaY * .001))); }, { passive: true });   // photo mode: drag to look around, wheel to go nearer
    store.onSetting((k, v) => { if (k === 'quality') { this.auto = v === 'auto'; this.engine.setQuality(this.auto ? guess() : v); } if (k === 'master' || k === 'music') this.sound.volume(S.master, S.music); this.comfort(); }); this.comfort();
  }
  async boot() {
    const m = this.menu, step = (text, progress) => m.show('loading', { text, progress }); step('Mapping the coastline', .05); await tick(); this.engine.bake(); step('Raising the city', .2); const at = this.world.begin('sydney'); this.fx = new FX(this.engine); this.comfort(); U.uLightP.value = this.fx.lights.uFxL.value; U.uLightC.value = this.fx.lights.uFxLC.value;   // fires light the city, the sea and the clouds
     this.game = new Game({ engine: this.engine, world: this.world, fx: this.fx, sound: this.sound, input: this.input, hud: this.hud });
    await Promise.all([this.game.load((t, k) => step(t || 'Fuelling the jet', .3 + (k || 0) * .5)), at, this.fx.ready, m.ready]); step('Checking the light', .92); this.world.setMood('sydney'); await tick();
    const g = this.game; m.on('start', (o) => this.fly(o)); m.on('resume', () => this.resume()); m.on('restart', () => { this.leave(); g.restart(); this.resume(); }); m.on('quit', () => this.title());
    m.on('next', ({ level }) => { const d = this.shop; this.shop = null; if (d) this.hold('hangar', d); else if (level > 4) this.hold('ending', { cities: store.progress.cities }); else m.show('brief', { level }); });
    m.on('upgrade', ({ id }) => { g.upgrade(id); store.progress.upgrades = { ...g.up }; store.save(); this.resume(); }); m.on('openphoto', () => this.camera_()); m.on('photo', (p) => { g.photo(p); this.hour(p.hours || 0); }); m.on('savephoto', () => { this.snap = true; }); m.on('closephoto', () => { g.photo(null); this.hour(0); this.hold('pause', this.brief()); });
    // A win first stays in the air, where the lights come back; the report follows when the game asks for the upgrade.
    g.on('win', (r) => { this.won = r; store.earn(moneyFor(r.levelScore, 0) / 2 + 600, r.levelScore / 3); store.finish(r.level, r.score, r.medals || [], r.level < 4 ? { id: r.id, integrity: r.integrity } : null); }); g.on('upgrade', (d) => { this.shop = d; this.debrief(this.won, true); }); g.on('campaign', (r) => setTimeout(() => { if (this.mode === 'play' && this.won === r) this.debrief(r, true); }, 6000)); g.on('lose', (r) => this.debrief(r, false)); g.on('photo', () => this.camera_());
    this.roaming();
    if (new URLSearchParams(location.search).has('roam')) this.roam(Object.fromEntries(new URLSearchParams(location.search))); else if (new URLSearchParams(location.search).has('fly')) this.fly({ level: +new URLSearchParams(location.search).get('fly') || 0 }); else this.title(); requestAnimationFrame((t) => { this.last = t; this.loop(t); });
  }
  // Free roam and the hangar: what the pages ask for, and what a flight brings home.
  roaming() {
    const m = this.menu, g = this.game, P = store.progress; this.glass = new RoamHud(); this.stage = new Stage(this.engine, this.world, g.models); m.on('roam', o => this.roam(o)); m.on('stage', id => { this.staged = !!id; id ? this.stage.show(id) : this.stage.hide(); });
    const map = () => { if (this.mode !== 'play' && this.mode !== 'pause' || !g.campaign.free || g.over || !g.state.roam) return; const p = g.player, v = g.state.roam; g.pause(true); this.hold('worldmap', { ...v, events: v.events.map(e => ({ ...e })), me: { x: p.pos.x, z: p.pos.z, h: p.f.heading } }); this.mode = 'pause'; }; addEventListener('keydown', e => { if (e.code === 'KeyM' && !e.repeat) { if (m.open === 'worldmap') this.resume(); else map(); } }); g.on('map', () => setTimeout(map)); m.on('atlas', map); m.on('steer', id => { g.free.steer(id); this.resume(); });
    g.on('roamkeep', r => { P.roam.run = { ...r, city: g.free.here || g.free.o.city }; store.save(); }); g.on('sight', s => { const k = s.city + '/' + s.id; if (!P.roam.sights.includes(k)) { P.roam.sights.push(k); store.earn(100, 200); } }); g.on('race', r => { const b = P.roam.races[r.city]; if (!b || r.time < b) P.roam.races[r.city] = +r.time.toFixed(1); store.earn(r.medal === 'gold' ? 600 : r.medal === 'silver' ? 350 : 150, 400); });
    g.on('roamover', r => { const was = rankOf(P.roam.xp).i, d = store.roamDone(r); setTimeout(() => { if (this.mode === 'play') this.hold('roamend', { ...r, ...d, promoted: rankOf(P.roam.xp).i > was }); }, 3200); });
  }
  async roam(o) { this.leave(); this.shop = null; this.mode = 'load'; this.menu.show('loading', { text: 'Opening the whole sky', progress: .6 }); try { await this.game.roam({ mode: 'defend', city: 'sydney', sky: 'own', ...o }); } catch (e) { return fail(e, this.menu); } this.resume(); this.sound.start(); }
  // What a peaceful flight or a broken-off defence earned is kept too.
  leave() { const g = this.game, R = g.free; this.staged = false; this.stage?.hide(); if (g.playing && g.campaign.free && !R.ended && g.score > (R.paid || 0)) { store.earn(moneyFor(g.score - (R.paid || 0), 0), R.defend() ? 0 : g.score * .25); R.paid = g.score; const q = store.progress.roam.run; if (q && R.defend()) { q.paid = q.score = Math.round(g.score); store.save(); } } }
  comfort() { const e = this.engine; e.noBlur = S.reducedMotion; e.shakeK = S.reducedMotion ? 0 : S.shake ?? 1; if (this.fx) this.fx.reduceFlash = !!(S.reduceFlash || S.reducedMotion); }
  title() { this.leave(); this.shop = null; this.mode = 'title'; this.game.stop?.(); this.fx.clear?.(); this.input.play?.(false); this.menu.show('title'); this.sound.music('menu'); this.tour.t = 0; if (this.world.slot?.[0] !== 'sydney') this.world.begin('sydney'); this.world.setMood('sydney'); }
  async fly({ level = 0, upgrades = store.progress.upgrades } = {}) { this.leave(); this.shop = null; this.mode = 'load'; this.menu.show('loading', { text: 'Getting you airborne', progress: .6 }); try { await this.game.start(level, upgrades); } catch (e) { return fail(e, this.menu); } this.resume(); this.sound.start(); }
  brief() { const g = this.game, R = g.campaign?.free && g.free; return { objective: g.state?.objective, roam: R ? { mode: R.o.mode, saved: R.saved, where: R.city?.name || 'Open sea' } : null }; }
  hold(page, data) { this.mode = page === 'hangar' ? 'pause' : page; this.input.play?.(false); this.menu.show(page, data); this.sound.engine({ throttle: 0, burner: 0, speed: 0, mach: 0, g: 1, inside: true, muted: true }); }
  pause() { if (this.mode === 'play') { this.game.pause(true); this.hold('pause', this.brief()); } }
  resume() { this.game.fit(); this.game.pause(false); this.menu.hide(); this.mode = 'play'; this.input.play?.(true); }
  debrief(r, won) { this.hold('debrief', { ...r, won, best: store.progress.best[r.level] || 0 }); }
  camera_() { this.hold('photo', { fov: 45 }); this.game.photo({ fov: 45 }); }
  // Photo mode moves the sun: up in the morning, down in the evening.
  hour(h) { if (h === (this.hours || 0)) return; this.hours = h; const w = this.world.mood, el = Math.max(-12, Math.min(75, w.sunEl + h * 11 * (w.sunAz % 360 < 180 ? 1 : -1))); this.engine.setWeather(h ? { ...w, sunEl: el, sunAz: w.sunAz + h * 14, night: Math.max(w.night * .5, Math.min(1, Math.max(0, (6 - el) / 12))) } : w, true); }

  // Slow passes over the four cities behind the title.
  fly_by(dt) {
    const T = this.tour, c = this.engine.camera; T.t += dt; const k = T.t * .012, a = 2.2 + k, x = -44000 + Math.sin(a) * 2300 - 300, z = 600 - Math.cos(a) * 2600, y = 360 + Math.sin(k * 3) * 60; c.position.set(x, y, z); c.fov = 52; this.look ||= new THREE.Vector3(); this.look.set(-44000 - 300, 170, 300); c.lookAt(this.look); c.rotateZ(Math.sin(k * 2) * .03);
  }
  loop(t) {
    requestAnimationFrame((n) => this.loop(n)); const raw = (t - this.last) / 1000; this.last = t; const dt = Math.min(.05, Math.max(.001, raw)), e = this.engine, m = this.mode; if (m === 'load' || document.hidden) return;
    this.input.update(dt); if (m === 'play' && this.input.s.pause) { this.pause(); return; } const live = m === 'play' || m === 'photo' || m === 'debrief' || m === 'ending', still = m === 'pause';
    if (!still) U.uTime.value += dt; if (m === 'title') { if (this.staged) this.stage.update(dt, e.camera); else this.fly_by(dt); this.fx.update(dt); } else if (live) this.game.update(m === 'photo' ? 0 : dt);   // a flight runs its own world, effects and sound, so slow motion reaches all of them
    if (m !== 'play') { const F = e.pFinal.u.uFxP.value; F.y = F.z = 0; F.w = 1; }   // the pilot's grey or red vision stays with the pilot
    if (!live) this.world.update(dt); e.render(still || m === 'photo' ? 0 : dt, live || still ? this.game.focus : undefined); if (this.snap) { this.snap = false; view.toBlob((b) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'space-blaster-3d.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }); }
    if (m === 'play') { this.hud.draw(this.game.state, dt); this.glass.draw(this.game.state.roam, dt); } else { this.hud.clear?.(); this.glass?.clear(); } this.pace(raw);
  }
  // Hold the frame rate: first the resolution gives, then the quality level. A hidden tab is not a slow one; a crawling one gets help at once.
  pace(raw) {
    if (raw > 1.5) return; raw = Math.min(raw, .12); this.cost += (raw * 1000 - this.cost) * (raw > .06 ? .2 : .04);
    const e = this.engine, c = this.cost; this.slow = c > 20.5 ? this.slow + 1 : 0; this.fast = c < 17.2 ? this.fast + 1 : 0;
    if (this.slow > (c > 60 ? 8 : 45)) { this.slow = 0; if (e.dyn > .62) e.setScale(Math.max(.6, e.dyn * Math.max(.82, 16.6 / c))); else if (this.auto && e.quality !== 'low') { const k = Object.keys(QUALITY); e.setQuality(k[k.indexOf(e.quality) - 1]); } this.cost = 17; }
    if (this.fast > 400 && e.dyn < 1) { this.fast = 0; e.setScale(Math.min(1, e.dyn + .1)); }
  }
}
const tick = () => new Promise((r) => setTimeout(r, 30));
function fail(e, menu = window.app?.menu) { console.error(e); window.fail = e?.stack || String(e); const t = document.createElement('canvas').getContext('webgl2') ? undefined : 'This game needs WebGL 2. Try a current version of Chrome, Edge, Firefox or Safari with hardware acceleration turned on.'; if (menu) menu.show('error', { text: t }); else $('ui').textContent = t || 'The game could not start. Load the page again.'; }
try { const app = window.app = new App(); await app.boot(); window.ready = true; } catch (e) { fail(e); }
