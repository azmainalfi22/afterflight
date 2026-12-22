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
    this.menu = new Menu({ root: $('menu'), settings: S, sound: this.sound, input: this.input, hud: this.hud }); this.sound.volume(S.master, S.music); this.last = 0; this.mode = 'boot'; this.cost = 16; this.slow = this.fast = 0; this.tour = { t: 0, i: 0 };
    addEventListener('resize', () => { this.engine.resize(innerWidth, innerHeight, devicePixelRatio || 1); this.hud.resize?.(); }); const wake = () => this.sound.start(); for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, wake, { passive: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'play') this.pause(); });
    view.addEventListener('webglcontextlost', (e) => { e.preventDefault(); $('fail').hidden = false; });
    store.onSetting((k, v) => { if (k === 'quality') { this.auto = v === 'auto'; this.engine.setQuality(this.auto ? guess() : v); } if (k === 'master' || k === 'music') this.sound.volume(S.master, S.music); this.comfort(); }); this.comfort();
  }
  async boot() {
    const m = this.menu; m.loading('Mapping the coastline', .05); await tick(); this.engine.bake(); m.loading('Raising the city', .2); const at = this.world.begin('sydney'); this.fx = new FX(this.engine); this.comfort(); this.game = new Game({ engine: this.engine, world: this.world, fx: this.fx, sound: this.sound, input: this.input, hud: this.hud });
    await Promise.all([this.game.load((t, k) => m.loading(t || 'Fuelling the jet', .3 + (k || 0) * .5)), at]); m.loading('Checking the light', .92); this.world.setMood('sydney'); await tick();
    m.on('start', (o) => this.fly(o)); m.on('resume', () => this.resume()); m.on('restart', () => { m.hide(); this.game.restart(); this.mode = 'play'; this.input.play?.(true); }); m.on('quit', () => this.title()); m.on('next', () => this.after()); m.on('photo', (a, v) => this.photo(a, v));
    const g = this.game; g.on('win', (r) => this.debrief(r, true)); g.on('lose', (r) => this.debrief(r, false)); g.on('upgrade', (d) => { this.input.play?.(false); m.show('upgrade', d); }); m.on('upgrade', (c) => { g.upgrade?.(c); m.hide(); this.input.play?.(true); }); g.on('photo', () => { this.mode = 'photo'; this.input.play?.(false); m.show('photo', {}); });
    if (new URLSearchParams(location.search).has('fly')) this.fly({ level: +new URLSearchParams(location.search).get('fly') || 0 }); else this.title(); requestAnimationFrame((t) => { this.last = t; this.loop(t); });
  }
  comfort() { const e = this.engine; e.noBlur = S.reducedMotion; e.shakeK = S.reducedMotion ? 0 : S.shake ?? 1; if (this.fx) this.fx.reduceFlash = !!S.reduceFlash; }
  title() { this.mode = 'title'; this.game.stop?.(); this.fx.clear(); this.input.play?.(false); this.menu.show('title', {}); this.sound.music('menu'); this.tour.t = 0; }
  async fly({ level = 0, upgrades = store.progress.upgrades } = {}) { this.mode = 'load'; this.menu.loading('Getting you airborne', .5); try { await this.game.start(level, upgrades); } catch (e) { return fail(e); } this.menu.hide(); this.mode = 'play'; this.input.play?.(true); this.sound.start(); }
  pause() { if (this.mode !== 'play') return; this.mode = 'pause'; this.input.play?.(false); this.menu.show('pause', {}); this.sound.engine({ throttle: 0, burner: 0, speed: 0, mach: 0, g: 1, inside: true, muted: true }); }
  resume() { this.menu.hide(); this.mode = 'play'; this.input.play?.(true); }
  debrief(r, won) { this.mode = 'debrief'; this.input.play?.(false); this.last_ = r; if (won) store.finish(r.level, r.score, r.medals || []); this.menu.show('debrief', { ...r, won, best: store.progress.best[r.level] || 0 }); }
  after() { const r = this.last_; if (r?.won !== false && r?.level < 4) this.menu.show('briefing', { level: r.level + 1 }); else this.menu.show('campaign', {}); }
  photo(a, v) { const e = this.engine; if (a === 'save') this.snap = true; else if (a === 'fov') e.camera.fov = v; else if (a === 'close') { this.mode = 'play'; this.menu.hide(); this.input.play?.(true); this.game.photo?.(false); } else this.game.photo?.(a, v); }

  // Slow passes over the four cities behind the title.
  fly_by(dt) {
    const T = this.tour, c = this.engine.camera; T.t += dt; const k = T.t * .012, a = 2.2 + k, x = -44000 + Math.sin(a) * 2300 - 300, z = 600 - Math.cos(a) * 2600, y = 360 + Math.sin(k * 3) * 60; c.position.set(x, y, z); c.fov = 52; this.look ||= new THREE.Vector3(); this.look.set(-44000 - 300, 170, 300); c.lookAt(this.look); c.rotateZ(Math.sin(k * 2) * .03);
  }
  loop(t) {
    requestAnimationFrame((n) => this.loop(n)); const raw = (t - this.last) / 1000; this.last = t; const dt = Math.min(.05, Math.max(.001, raw)), e = this.engine, m = this.mode; if (m === 'load' || document.hidden) return;
    this.input.update(dt); if (m === 'play' && this.input.s.pause) { this.pause(); return; } const live = m === 'play' || m === 'photo' || m === 'debrief', still = m === 'pause';
    if (!still) U.uTime.value += dt; if (m === 'title') { this.fly_by(dt); this.fx.update(dt); } else if (live) { this.game.update(m === 'photo' ? 0 : dt); this.fx.update(m === 'photo' ? 0 : dt * (this.game.slow ?? 1)); }
    this.world.update(dt); e.render(still || m === 'photo' ? 0 : dt, live || still ? this.game.focus : undefined); if (this.snap) { this.snap = false; view.toBlob((b) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'space-blaster-3d.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }); }
    if (m === 'play') this.hud.draw(this.game.state, dt); else this.hud.clear?.(); this.pace(raw);
  }
  // Hold the frame rate: first the resolution gives, then the quality level.
  pace(raw) {
    if (raw > .25) return; this.cost += (raw * 1000 - this.cost) * .04; const e = this.engine, c = this.cost; this.slow = c > 20.5 ? this.slow + 1 : 0; this.fast = c < 17.2 ? this.fast + 1 : 0;
    if (this.slow > 45) { this.slow = 0; if (e.dyn > .62) e.setScale(Math.max(.6, e.dyn * Math.max(.82, 16.6 / c))); else if (this.auto && e.quality !== 'low') { const k = Object.keys(QUALITY); e.setQuality(k[k.indexOf(e.quality) - 1]); } this.cost = 17; }
    if (this.fast > 400 && e.dyn < 1) { this.fast = 0; e.setScale(Math.min(1, e.dyn + .1)); }
  }
}
const tick = () => new Promise((r) => setTimeout(r, 30));
function fail(e) { console.error(e); const f = $('fail'); if (f) { f.hidden = false; const p = f.querySelector('[data-why]'); if (p) p.textContent = String(e?.message || e); } }
try { const app = window.app = new App(); await app.boot(); window.ready = true; } catch (e) { fail(e); window.fail = e.stack || String(e); }
