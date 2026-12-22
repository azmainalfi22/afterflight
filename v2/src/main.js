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
    store.onSetting((k, v) => { if (k === 'quality') { this.auto = v === 'auto'; this.engine.setQuality(this.auto ? guess() : v); } if (k === 'master' || k === 'music') this.sound.volume(S.master, S.music); this.comfort(); }); this.comfort();
  }
  async boot() {
    const m = this.menu, step = (text, progress) => m.show('loading', { text, progress }); step('Mapping the coastline', .05); await tick(); this.engine.bake(); step('Raising the city', .2); const at = this.world.begin('sydney'); this.fx = new FX(this.engine); this.comfort(); U.uLightP.value = this.fx.lights.uFxL.value; U.uLightC.value = this.fx.lights.uFxLC.value;   // fires light the city, the sea and the clouds
     this.game = new Game({ engine: this.engine, world: this.world, fx: this.fx, sound: this.sound, input: this.input, hud: this.hud });
    await Promise.all([this.game.load((t, k) => step(t || 'Fuelling the jet', .3 + (k || 0) * .5)), at, this.fx.ready, m.ready]); step('Checking the light', .92); this.world.setMood('sydney'); await tick();
    const g = this.game; m.on('start', (o) => this.fly(o)); m.on('resume', () => this.resume()); m.on('restart', () => { g.restart(); this.resume(); }); m.on('quit', () => this.title());
    m.on('next', ({ level }) => level > 4 ? m.show(m.p_ending ? 'ending' : 'credits') : m.show('brief', { level })); m.on('upgrade', ({ id }) => { g.upgrade?.(id); this.resume(); }); m.on('openphoto', () => this.camera_()); m.on('photo', (p) => { this.engine.camera.fov = p.fov; g.photo?.(p); }); m.on('savephoto', () => { this.snap = true; }); m.on('closephoto', () => { g.photo?.(null); m.show('pause', this.brief()); this.mode = 'pause'; });
    g.on('win', (r) => this.debrief(r, true)); g.on('lose', (r) => this.debrief(r, false)); g.on('upgrade', (d) => { this.hold('hangar', d); }); g.on('photo', () => this.camera_());
    if (new URLSearchParams(location.search).has('fly')) this.fly({ level: +new URLSearchParams(location.search).get('fly') || 0 }); else this.title(); requestAnimationFrame((t) => { this.last = t; this.loop(t); });
  }
  comfort() { const e = this.engine; e.noBlur = S.reducedMotion; e.shakeK = S.reducedMotion ? 0 : S.shake ?? 1; if (this.fx) this.fx.reduceFlash = !!S.reduceFlash; }
  title() { this.mode = 'title'; this.game.stop?.(); this.fx.clear?.(); this.input.play?.(false); this.menu.show('title'); this.sound.music('menu'); this.tour.t = 0; if (this.world.slot?.[0] !== 'sydney') this.world.begin('sydney'); this.world.setMood('sydney'); }
  async fly({ level = 0, upgrades = store.progress.upgrades } = {}) { this.mode = 'load'; this.menu.show('loading', { text: 'Getting you airborne', progress: .6 }); try { await this.game.start(level, upgrades); } catch (e) { return fail(e, this.menu); } this.resume(); this.sound.start(); }
  brief() { return { objective: this.game.state?.objective }; }
  hold(page, data) { this.mode = page === 'hangar' ? 'pause' : page; this.input.play?.(false); this.menu.show(page, data); this.sound.engine({ throttle: 0, burner: 0, speed: 0, mach: 0, g: 1, inside: true, muted: true }); }
  pause() { if (this.mode === 'play') this.hold('pause', this.brief()); }
  resume() { this.menu.hide(); this.mode = 'play'; this.input.play?.(true); }
  debrief(r, won) { if (won) store.finish(r.level, r.score, r.medals || []); this.hold('debrief', { ...r, won, best: store.progress.best[r.level] || 0 }); }
  camera_() { this.hold('photo', { fov: Math.round(this.engine.camera.fov) }); }

  // Slow passes over the four cities behind the title.
  fly_by(dt) {
    const T = this.tour, c = this.engine.camera; T.t += dt; const k = T.t * .012, a = 2.2 + k, x = -44000 + Math.sin(a) * 2300 - 300, z = 600 - Math.cos(a) * 2600, y = 360 + Math.sin(k * 3) * 60; c.position.set(x, y, z); c.fov = 52; this.look ||= new THREE.Vector3(); this.look.set(-44000 - 300, 170, 300); c.lookAt(this.look); c.rotateZ(Math.sin(k * 2) * .03);
  }
  loop(t) {
    requestAnimationFrame((n) => this.loop(n)); const raw = (t - this.last) / 1000; this.last = t; const dt = Math.min(.05, Math.max(.001, raw)), e = this.engine, m = this.mode; if (m === 'load' || document.hidden) return;
    this.input.update(dt); if (m === 'play' && this.input.s.pause) { this.pause(); return; } const live = m === 'play' || m === 'photo' || m === 'debrief', still = m === 'pause';
    if (!still) U.uTime.value += dt; if (m === 'title') { this.fly_by(dt); this.fx.update(dt); } else if (live) this.game.update(m === 'photo' ? 0 : dt);   // a flight runs its own world, effects and sound, so slow motion reaches all of them
    if (!live) this.world.update(dt); e.render(still || m === 'photo' ? 0 : dt, live || still ? this.game.focus : undefined); if (this.snap) { this.snap = false; view.toBlob((b) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'space-blaster-3d.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }); }
    if (m === 'play') this.hud.draw(this.game.state, dt); else this.hud.clear?.(); this.pace(raw);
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
