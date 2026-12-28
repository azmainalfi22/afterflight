import * as THREE from 'three';
import { Engine, QUALITY, breath } from './engine/engine.js';
import { limit } from './engine/glb.js';
import { U } from './engine/gpu.js';
import { filterAfter, filterName } from './engine/filters.js';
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
import './ui/arcade.js';
import { today } from './game/arcade.js';
import { read as duel } from './game/duel.js';
import { orders, settle } from './game/orders.js';
import { NAMES } from './game/places.js';
import { moneyFor, rankOf } from './game/roam.js';
import { LEGS } from './game/campaign.js';
import { touch, wide, fill } from './ui/side.js';
import { awake } from './ui/awake.js';
import { count } from './ui/count.js';


const $ = (id) => document.getElementById(id), view = $('view'), S = store.settings;

// The level to begin with: what this device settled on last time, else a careful guess from the name of its graphics chip. suit() then times the real picture behind the loading screen.
const LEVELS = Object.keys(QUALITY); let chip = '';
// The highest level Auto tries. On a phone memory sets the limit: a browser there closes a page that takes too much. Safari does not say how much there is, but an iPhone fast enough for a level has the memory for it.
const room = navigator.deviceMemory ?? 8, TOP = !touch ? LEVELS.length - 1 : room < 4 ? 1 : room < 6 ? 2 : 3;
function guess() {
  const g = document.createElement('canvas').getContext('webgl2'), e = g?.getExtension('WEBGL_debug_renderer_info'), n = chip = (e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '').toLowerCase(); g?.getExtension('WEBGL_lose_context')?.loseContext();
  if (S.level?.chip === n && QUALITY[S.level.q]) { if (Date.now() - (S.level.at || 0) > 4e8) delete S.level.top; return S.level.q; } S.level = null;          // what was too much five days ago is tried again: the phone may have been hot or busy
  if (/swiftshader|llvmpipe|software|basic render/.test(n)) return 'lite'; if (touch) return /apple gpu|adreno.*[78][3-9]\d|immortalis|mali-g(7[1-9]|9)\d|xclipse/.test(n) ? 'low' : 'lite';
  if (/rtx [345]0[789]0|rx (7|9)[89]\d\d|m[2-5] (max|ultra)/.test(n)) return 'ultra'; if (/hd graphics|uhd|adreno|mali|geforce (mx|[678]\d\d|9[1-4]\d)/.test(n)) return 'lite'; if (/intel(?!.*arc)|iris|vega \d\b|radeon(\(tm\))? (r\d|graphics|\d{3}m)/.test(n)) return 'low'; if (/gtx|rtx|radeon rx|arc|apple m/.test(n)) return 'high'; return 'medium';
}

class App {
  constructor() {
    this.auto = S.quality === 'auto'; const q = this.auto ? guess() : S.quality; this.engine = new Engine(view, q); this.engine.terrain.soft = true; this.world = new World(this.engine); this.sound = new Sound(); this.input = new Input(view); this.hud = new Hud($('hud'), { input: this.input });
    this.menu = new Menu({ input: this.input, sound: this.sound }); this.sound.volume(S.master, S.music); this.last = this.asked = 0; this.mode = 'boot'; this.timed = {}; this.wait = 7; this.rose = 99; this.relax(); this.gauge(); this.tour = { t: 0, i: 0 };
    for (const [o, n] of [[window, 'resize'], [window, 'orientationchange'], [globalThis.visualViewport, 'resize']]) o?.addEventListener(n, () => this.measure()); if (globalThis.ResizeObserver) new ResizeObserver(() => this.measure()).observe(view);
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'play') this.pause(); });
    // Swiped out of the whole screen: a flight waits, and takes it back when it goes on. On the title page it stays as the player left it.
    document.addEventListener('fullscreenchange', () => { if (document.fullscreenElement) return; if (touch && this.mode === 'play') this.pause(); else if (this.menu.open === 'title') { S.wide && wide(false); this.menu.render(); } else if (this.menu.open === 'pause') this.menu.render(); });
    view.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.mode = 'lost'; this.menu.show('error', { title: 'The graphics card stopped responding', text: 'Load the page again. If it keeps happening, close other tabs or lower the detail in Settings.' }); });
    store.onSetting((k, v) => { if (k === 'quality') { this.auto = v === 'auto'; this.half = false; this.timed = {}; this.cut = null; if (this.auto) S.level = null; this.tune(this.auto ? guess() : v); } if (k === 'master' || k === 'music') this.sound.volume(S.master, S.music); this.comfort(); }); this.comfort();
  }
  async boot() {
    const m = this.menu, e = this.engine, at = this.loader('Starting the engine', { city: 5, sky: 1, light: 2, fire: 1, frames: 3 }); at('sky', .1, 'Mapping the coastline'); await breath();
    const city = this.world.begin('sydney', k => at('city', k, k < .9 ? 'Bringing in the city' : 'Raising the city')), sky = e.bakeSoft().then(() => at('sky')); this.fx = new FX(e); this.comfort(); U.uLightP.value = this.fx.lights.uFxL.value; U.uLightC.value = this.fx.lights.uFxLC.value;   // fires light the city, the sea and the clouds
     this.game = new Game({ engine: this.engine, world: this.world, fx: this.fx, sound: this.sound, input: this.input, hud: this.hud });
    const light = e.build().then(() => at('light', .5)); await Promise.all([city, sky, light, this.fx.ready.then(() => at('fire')), m.ready]); at('light', .6, 'Checking the light'); this.world.setMood('sydney'); await breath(); await e.build(); at('light');
    const g = this.game; m.on('start', (o) => this.fly(o)); m.on('resume', () => this.resume()); m.on('restart', () => { this.leave(); g.restart(); this.resume(); }); m.on('quit', () => this.title());
    m.on('next', ({ level }) => { const d = this.shop; this.shop = null; if (d) this.hold('hangar', d); else if (level > 4) this.hold('ending', { cities: store.progress.cities }); else m.show('brief', { level }); });
    m.on('upgrade', ({ id }) => { g.upgrade(id); store.progress.upgrades = { ...g.up }; store.save(); this.resume(); });
    // A win first stays in the air, where the lights come back; the report follows when the game asks for the upgrade.
    g.on('win', (r) => { this.won = r; count(`mission-${r.level + 1}-won`, `Won mission ${r.level + 1}`); store.earn(moneyFor(r.levelScore, 0) / 2 + 600, r.levelScore / 3); store.finish(r.level, r.score, r.medals || [], r.level < 4 ? { id: r.id, integrity: r.integrity } : null, r.stars); }); g.on('upgrade', (d) => { this.shop = d; this.debrief(this.won, true); }); g.on('campaign', (r) => setTimeout(() => { if (this.mode === 'play' && this.won === r) this.debrief(r, true); }, 6000)); g.on('lose', (r) => this.debrief(r, false));
    this.roaming(); this.arcades();
    const Q = new URLSearchParams(location.search), quick = Q.has('arcade') || Q.has('daily'), beat = duel(Q); if (Q.has('roam')) await this.roam(Object.fromEntries(Q)); else if (Q.get('arcade') || Q.get('daily')) await this.arcade({ city: NAMES[Q.get('arcade')] ? Q.get('arcade') : undefined, daily: Q.has('daily') }); else if (Q.has('fly')) await this.fly({ level: +Q.get('fly') || 0 }); else { this.fly_by(.016); this.world.update(.016); await this.steady(() => { this.fly_by(.016); this.world.update(.016); e.render(.016); }, k => at('frames', k)); at.over = true; this.title(true); if (beat) m.show('duel', beat); else if (quick) m.show('arcade'); }
    requestAnimationFrame((t) => { this.last = t; this.loop(t); }); this.stay(); this.ahead().then(() => this.stay(true));
  }
  // What came before sw.js was at work is handed to it, so that the next start needs no download: once with the title, for those who leave soon, and again when the jets are here. Then an installed game fetches the rest of the world too, one file after the other, and then flies without a connection.
  async stay(late = false) {
    const W = navigator.serviceWorker; if (!W || !await W.getRegistration()) return; const w = (await W.ready).active, own = late && ['fullscreen', 'standalone'].some(k => matchMedia(`(display-mode: ${k})`).matches) && !navigator.connection?.saveData;
    w.postMessage(own ? { all: true } : { keep: [...performance.getEntriesByType('resource').map(r => r.name), ...['assets/cities/sydney', 'assets/terrain/', 'src/world/', 'vendor/'].map(f => new URL(f, document.baseURI).href)] });
  }
  // An iPhone that is turned says so while it still gives the old width, and then nothing more: the picture was drawn as a square and pulled wide. So the canvas itself is asked, after every sign of a change and four times a second.
  measure() { fill(); const e = this.engine, w = view.clientWidth || innerWidth, h = view.clientHeight || innerHeight, d = devicePixelRatio || 1, c = e.css; this.asked = 0; if (w !== c[0] || h !== c[1] || d !== c[2]) e.resize(w, h, d); this.hud.refit(w, h); }
  // While the title plays, the jets arrive and are made ready, so that a flight starts at once. No screen says so: nothing waits for it.
  async ahead() { const g = this.game, e = this.engine; try { await g.load(); const M = g.models; await e.build(M.roots(g.first)); await e.upload(M.textures(g.first)); const i = LEVELS.indexOf(e.quality); if (this.spare && this.auto && !i && (S.level?.top ?? 9)) await this.tune(LEVELS[1]); const later = await g.rest; await e.build(M.roots(later)); if (!e.q.lite) await e.upload(M.textures(later)); } catch (x) { console.error(x); } }

  // --- loading: there from the first moment, always moving, gone only when the game behind it runs --------------------------
  // parts: what the wait is made of, by weight. The function that comes back moves one of them on: at('city', .4, 'Raising the city').
  loader(title, parts) {
    const P = {}, all = Object.values(parts).reduce((a, b) => a + b); let text = ''; const show = () => { let s = 0; for (const k in parts) s += parts[k] * (P[k] || 0); this.menu.show('loading', { title, text, progress: s / all }); };
    const at = (k, v = 1, t) => { if (at.over) return; P[k] = Math.max(P[k] || 0, Math.min(1, v)); if (t && v < 1) text = t; show(); }; show(); return at;
  }
  // Draws behind the loading screen until frames come evenly: whatever a graphics card does for the first time, it does slowly.
  async steady(draw, say, most = 2600, focus) {
    await this.pulse(); await this.engine.debut(.016, focus, k => say(k * .4)); const t0 = performance.now(); let was = t0, even = 0, best = 1e3; for (let i = 0; i < 120 && even < 6; i++) { draw(); await this.engine.idle(); const t = performance.now(); best = Math.min(best, t - was); even = t - was < 45 ? even + 1 : 0; was = t; say(.4 + Math.max(even / 6, (t - t0) / most) * .45); if (t - t0 > most && i > 1) break; }
    const what = (focus ? 'flight ' : 'title ') + this.engine.quality; if (this.auto && !this.timed[what]) { await this.suit(draw, best, say, focus); this.timed[what] = this.timed[(focus ? 'flight ' : 'title ') + this.engine.quality] = true; }
  }
  // How often this screen shows a new picture when nothing is drawn. A phone that saves its battery allows only 30 a second: that is no slow graphics chip, and a smaller picture would not help.
  async pulse() { const T = []; let was = 0; for (let i = 0; i < 9; i++) { const t = await new Promise(r => { requestAnimationFrame(r); setTimeout(() => r(0), 120); }); if (was && t) T.push(t - was); was = t; } T.sort((a, b) => a - b); this.capped = T[2] > 25; }
  // Which level suits this device? The real picture is timed behind the loading screen, once for the title and once for a flight: a few frames handed over together, then many, each time with the wait until they are done. The difference leaves out the waiting itself.
  // Too slow: down. Room to spare: up, one level after the other, each one timed too. What is left after that goes into a finer picture. Fights, smoke and a warm phone need their share, so it never plans with all of the time a frame has. Later starts remember the answer.
  async suit(draw, one, say, focus) {
    const e = this.engine, run = async n => { await e.idle(true); const t = performance.now(); for (let i = 0; i < n; i++) draw(); await e.idle(true); return performance.now() - t; }, clock = async () => { const a = await run(2); return a > 200 ? a / 2 : Math.max(1, (await run(10) - a) / 8); }, most = this.capped ? 28 : 14, top = () => Math.min(TOP, S.level?.top ?? 9);
    const to = async i => { const k = LEVELS[i]; await e.prepare(k); e.setQuality(k); this.gauge(); await e.idle(); await e.debut(.016, focus); draw(); await e.idle(); return clock(); };
    let c = one > 90 ? one : await clock(), i = LEVELS.indexOf(e.quality), n = 0; for (; n < 2 && c > most && i; n++) { say(.88 + n * .05); const was = c, from = i; i = Math.max(0, i - (c > most * 2.4 ? 2 : 1)); c = await to(i); if (c > was * .88) { c = await to(i = from); n = 9; } else this.keep(i); }          // no faster when lighter: the processor sets the pace, so the picture stays
    if (!n && !this.capped) while (i && i < top() && c < most * .55) { say(.88 + n++ * .03); const d = await to(i + 1); if (d > most * .82) { this.keep(i); c = await to(i); } else { c = d; i++; } }
    this.half = c > (this.capped ? 28 : 20); if (c > most) e.setScale(Math.min(1, Math.max(this.least(), e.dyn * Math.sqrt((this.half ? 28 : most) / c)))); else if (touch && !this.capped && c < most * .75) e.setDots(e.W * e.H * most * .75 / c); if (c > most || e.rich > 1) { await e.debut(.016, focus); draw(); await e.idle(); } this.relax(); this.spare = c < 5; this.keep();
  }
  // top: a level above it has been tried on this device and was too slow.
  keep(top = S.level?.top) { S.level = { chip, q: this.engine.quality, top, at: top === S.level?.top && S.level?.at || Date.now() }; store.save(); }
  // Changes the level while the game goes on: the new shaders are made ready first.
  async tune(k) { const e = this.engine; if (this.tuning || k === e.quality) return; this.tuning = true; try { await e.prepare(k); e.setQuality(k); this.gauge(); this.relax(); if (this.auto) this.keep(); } finally { this.tuning = false; } }
  gauge() { const k = this.engine.quality; limit.size = k === 'lite' ? 512 : k === 'low' || touch ? 1024 : 4096; this.hud.display.gap = k === 'lite' ? 1 / 18 : k === 'low' ? 1 / 30 : 1 / 46; }
  // Every flight begins here, a mission or free roam.
  async takeoff(title, leg, region, go) {
    if (touch) wide(); this.leave(); this.shop = null; this.mode = 'load'; this.sound.start(); const g = this.game, e = this.engine, at = this.loader(title, { fleet: 4, city: 4, light: 1, frames: 3 }); await breath();
    try {
      const [names] = await Promise.all([g.need(leg, k => at('fleet', k, 'Fuelling the jets')), this.world.begin(region, k => at('city', k, 'Raising the city'))]); at('fleet'); at('city'); await go(); at('light', .3, 'Checking the light'); await e.build([...g.models.roots(names), ...g.vis.painted()]); if (leg !== 'roam') await e.upload(g.models.textures(names)); at('light');
      g.update(0); await this.steady(() => { g.update(0); e.render(0, g.focus); }, k => at('frames', k, 'Ready'), 2600, g.focus); at.over = true;
    } catch (x) { at.over = true; return fail(x, this.menu); } this.relax(); this.resume(); if (document.hidden) this.pause();
    count('play', 'Started a flight'); if (leg === 'arcade') count('play-arcade', 'Flew the arcade'); else if (leg === 'roam') count('play-free-roam', 'Flew free roam'); else count('play-missions', 'Flew a mission');
  }
  // Free roam and the hangar: what the pages ask for, and what a flight brings home.
  roaming() {
    const m = this.menu, g = this.game, P = store.progress; this.glass = new RoamHud(); this.stage = new Stage(this.engine, this.world, () => g.shelf(), t => m.toast(t)); m.on('roam', o => this.roam(o)); m.on('stage', id => { this.staged = !!id; id ? this.stage.show(id) : this.stage.hide(); }); m.on('coat', id => this.stage.coat(id));
    const map = () => { if (this.mode !== 'play' && this.mode !== 'pause' || !g.campaign.free || g.over || !g.state.roam) return; const p = g.player, v = g.state.roam; g.pause(true); this.hold('worldmap', { ...v, events: v.events.map(e => ({ ...e })), me: { x: p.pos.x, z: p.pos.z, h: p.f.heading } }); this.mode = 'pause'; }; addEventListener('keydown', e => { if (e.code === 'KeyM' && !e.repeat) { if (m.open === 'worldmap') this.resume(); else map(); } }); g.on('map', () => setTimeout(map)); m.on('atlas', map); m.on('steer', id => { g.free.steer(id); this.resume(); });
    g.on('roamkeep', r => { P.roam.run = { ...r, city: g.free.here || g.free.o.city }; store.save(); }); g.on('sight', s => { const k = s.city + '/' + s.id; if (!P.roam.sights.includes(k)) { P.roam.sights.push(k); store.earn(100, 200); } }); g.on('race', r => { const b = P.roam.races[r.city]; if (!b || r.time < b) P.roam.races[r.city] = +r.time.toFixed(1); store.earn(r.medal === 'gold' ? 600 : r.medal === 'silver' ? 350 : 150, 400); });
    g.on('roamover', r => { const was = rankOf(P.roam.xp).i, d = store.roamDone(r); setTimeout(() => { if (this.mode === 'play' || this.mode === 'pause') this.hold('roamend', { ...r, ...d, promoted: rankOf(P.roam.xp).i > was }); }, 3200); });
  }
  roam(o) { o = { mode: 'defend', city: 'sydney', sky: 'own', ...o }; return this.takeoff('Opening the whole sky', 'roam', o.city, () => this.game.roam(o)); }
  // Arcade: the flight stands still while an upgrade is chosen, and the next one starts at once, for everything it needs is here.
  arcades() {
    const m = this.menu, g = this.game, card = () => import('./ui/share.js'); m.on('arcade', o => this.arcade(o)); g.on('pick', d => { g.pause(true); this.hold('pick', d); }); m.on('take', id => { g.quick.take(id); this.resume(); }); g.on('wave', n => { if (n === 5 || n === 10 || n === 20) count(`arcade-wave-${n}`, `Reached wave ${n} in the arcade`); });
    g.on('arcadeover', r => { const d = this.book(r); card(); setTimeout(() => { if (g.quick.ended && (this.mode === 'play' || this.mode === 'pause')) this.hold('arcadeend', d); }, 500); });
    m.on('share', async r => { const { share } = await card(); this.engine.render(0, g.focus); const how = await share(r, view, `over ${NAMES[r.city]}`);          // the picture has to be drawn in the same breath in which it is copied
      if (how === 'copied') m.toast('Copied: your score and the link'); });
    m.on('story', async r => { const { story } = await card(); this.engine.render(0, g.focus); if (await story(r, view, `over ${NAMES[r.city]}`) === 'copied') m.toast('The link is copied. Add it to your story with the link sticker'); });
  }
  arcade({ city = 'sydney', daily = false, beat = null } = {}) { const T = daily && today(), h = store.progress.hangar, o = T ? { ...T, daily: T.day, levels: {} } : { city, jet: h.jet, levels: h.levels[h.jet], ...beat && { beat, city: beat.city, seed: beat.seed, twist: beat.twist } }; return this.takeoff('Getting you airborne', 'arcade', o.city, () => this.game.arcade(o)); }
  book(r) { const list = orders(r.tally), d = store.arcadeDone(r); settle(r.tally); return { ...r, ...d, list }; }
  // What a peaceful flight or a broken-off defence earned is kept too.
  leave() { const g = this.game, R = g.free; this.staged = false; this.stage?.hide(); if (g.campaign.arcade) { if (g.playing && !g.quick.ended && g.score > 0) { g.quick.ended = true; this.book(g.quick.summary()); } return; } if (g.playing && g.campaign.free && !R.ended && g.score > (R.paid || 0)) { store.earn(moneyFor(g.score - (R.paid || 0), 0), R.defend() ? 0 : g.score * .25); R.paid = g.score; const q = store.progress.roam.run; if (q && R.defend()) { q.paid = q.score = Math.round(g.score); store.save(); } } }
  // The next filter, by key or from the pause page. The picture behind it changes at once.
  refilter() { store.set('filter', filterAfter(S.filter)); this.game.note(`Filter: ${filterName(S.filter)}`, 1.4, true); }
  comfort() { const e = this.engine; e.setFilter(S.filter); e.noBlur = S.reducedMotion; e.shakeK = S.reducedMotion ? 0 : S.shake ?? 1; if (this.fx) this.fx.reduceFlash = !!(S.reduceFlash || S.reducedMotion); }
  // lit: the sky over Sydney is there already.
  async title(lit = false) {
    this.leave(); this.shop = null; this.game.stop?.(); this.fx.clear?.(); this.input.play?.(false);
    if (this.world.slot?.[0] !== 'sydney') { this.mode = 'load'; const at = this.loader('Flying home', { city: 1 }); try { await this.world.begin('sydney', k => at('city', k, 'Raising the city')); } catch (x) { at.over = true; return fail(x, this.menu); } at.over = true; }
    this.mode = 'title'; this.menu.show('title'); this.sound.music('menu'); this.tour.t = 0; if (!lit) this.world.setMood('sydney');
  }
  fly({ level = 0, upgrades = store.progress.upgrades } = {}) { const leg = this.game.story.indexOf(Math.max(0, Math.min(4, level | 0))); return this.takeoff('Getting you airborne', leg, LEGS[leg].region, () => this.game.start(level, upgrades)); }
  brief() { const g = this.game, A = g.campaign?.arcade && g.quick, R = !A && g.campaign?.free && g.free; return { arcade: A ? { wave: A.wave, score: g.score, cards: A.got, rule: A.rule } : null, objective: g.state?.objective, roam: R ? { mode: R.o.mode, saved: R.saved, where: R.city?.name || 'Open sea' } : null }; }
  hold(page, data) { this.mode = page === 'hangar' || page === 'pick' ? 'pause' : page; this.input.play?.(false); this.menu.show(page, data); this.sound.engine({ throttle: 0, burner: 0, speed: 0, mach: 0, g: 1, inside: true, muted: true }); }
  pause() { if (this.mode === 'play') { this.game.pause(true); this.hold('pause', this.brief()); } }
  resume() { if (this.game.campaign?.arcade && this.game.quick.ended && this.mode === 'pause') return;          // the score is on its way
    if (touch && S.wide) wide(); this.game.fit(); this.game.pause(false); this.menu.hide(); this.mode = 'play'; this.input.play?.(true); }
  debrief(r, won) { this.hold('debrief', { ...r, won, best: store.progress.best[r.level] || 0 }); }

  // Slow passes over the four cities behind the title.
  fly_by(dt) {
    const T = this.tour, c = this.engine.camera; T.t += dt; const k = T.t * .012, a = 2.2 + k, x = -44000 + Math.sin(a) * 2300 - 300, z = 600 - Math.cos(a) * 2600, y = 360 + Math.sin(k * 3) * 60; c.position.set(x, y, z); c.fov = 52; this.look ||= new THREE.Vector3(); this.look.set(-44000 - 300, 170, 300); c.lookAt(this.look); c.rotateZ(Math.sin(k * 2) * .03);
  }
  loop(t) {
    requestAnimationFrame((n) => this.loop(n)); if (t - this.last < (this.half ? 29 : touch ? 10 : 0)) return; const raw = (t - this.last) / 1000; this.last = t; const dt = Math.min(.05, Math.max(.001, raw)), e = this.engine, m = this.mode; if (document.hidden) return; if ((this.asked += raw) > .25) this.measure(); if (m === 'load') return;
    awake(m === 'play', raw); this.input.update(dt); if (m === 'play' && this.input.s.pause) { this.pause(); return; } if (m === 'play' && this.input.s.filter) this.refilter(); const live = m === 'play' || m === 'debrief' || m === 'ending', still = m === 'pause';
    if (!still) U.uTime.value += dt; if (m === 'title') { if (this.staged) this.stage.update(dt, e.camera); else this.fly_by(dt); this.fx.update(dt); } else if (live) this.game.update(dt);   // a flight runs its own world, effects and sound, so slow motion reaches all of them
    if (m !== 'play') { const F = e.pFinal.u.uFxP.value; F.y = F.z = 0; F.w = 1; }   // the pilot's grey or red vision stays with the pilot
    if (!live) this.world.update(dt); e.render(still ? 0 : dt, live || still ? this.game.focus : undefined);
    if (m === 'play') { this.hud.draw(this.game.state, dt); this.glass.draw(this.game.state.roam, dt); } else { this.hud.clear?.(); this.glass?.clear(); } this.pace(raw); this.tell(raw);
  }
  // Hold the frame rate: first the resolution gives a little, then the level. At the lightest one an even 30 frames a second comes before a blurred picture. A hidden tab is not a slow one; a crawling one gets help at once.
  pace(raw) {
    if (raw > 1.5 || this.tuning) return; raw = Math.min(raw, .12); this.cost += (raw * 1000 - this.cost) * Math.min(.5, raw * (raw > .05 ? 4 : 2.4));
    const e = this.engine, c = this.cost, slow = this.half || this.capped, aim = slow ? 33.4 : 16.7, least = this.least(); this.slow = c > aim * 1.22 ? this.slow + raw : 0; this.fast = c < aim * 1.03 ? this.fast + raw : 0; this.since += raw; this.rose += raw;
    if (this.slow > (c > 50 ? .5 : .9)) {
      // Fewer dots or a lighter level, and not a bit faster: then something else sets the pace, a battery saver or the processor. The picture gets them back.
      const cut = this.cut; this.cut = null; if (this.rose < 15) this.wait = Math.min(240, this.wait * 3); this.rose = 99;          // the dots it had just got back were too many: longer until the next try
      if (cut && this.since < 6 && c > cut.c * .94 && !slow) { this.half = true; if (cut.q) { if (S.level) S.level.top = undefined; this.tune(cut.q); } else e.setScale(cut.d); this.relax(); return; }
      if (e.dyn > least + .02) { this.cut = { c, d: e.dyn }; e.setScale(Math.max(least, e.dyn * Math.max(.8, Math.sqrt(aim / c)))); } else if (this.auto && e.quality !== 'lite') { const i = LEVELS.indexOf(e.quality) - 1; this.cut = { c, q: e.quality }; this.keep(i); this.tune(LEVELS[i]); return; } else if (!this.half) { this.half = true; e.setScale(Math.max(this.least(), Math.min(1, e.dyn * Math.sqrt(29 / c)))); } this.relax();
    }
    if (this.fast > this.wait && e.dyn < 1 && !this.half) { this.fast = this.rose = 0; e.setScale(Math.min(1, e.dyn + .1)); }
  }
  relax() { this.cost = this.half || this.capped ? 33.4 : 16.7; this.slow = this.fast = this.since = 0; }
  // The smallest picture allowed, as a part of the full one. On a phone it never gets as small as to look blurred, unless even 30 frames a second are too many: before that Auto takes the next lighter level.
  least() { const e = this.engine, [w, h] = e.full, i = this.auto ? LEVELS.indexOf(e.quality) : 0; return touch ? Math.min(1, Math.sqrt((this.half ? .4e6 : [.55e6, .8e6, 1.1e6][Math.min(i, 2)]) / (w * h))) : e.q.lite ? .7 : .62; }
  // For the setting "Show the speed": what this device manages, in one line to read out or to photograph.
  tell(raw) { const d = this.dial ||= { n: 0, t: 0, el: document.body.appendChild(Object.assign(document.createElement('p'), { className: 'speed' })) }; d.el.hidden = !S.speed; if (!S.speed) return; d.n++; d.t += raw; if (d.t < .5) return; const e = this.engine, c = view; d.el.textContent = `${Math.round(d.n / d.t)} frames a second, drawn ${e.W} x ${e.H}, shown ${c.width} x ${c.height}, ${e.quality}${this.half ? ', held at 30' : ''}${this.capped ? ', screen at 30' : ''}, ${chip || 'chip unknown'}`; d.n = d.t = 0; }
}
function fail(e, menu = window.app?.menu) { console.error(e); window.fail = e?.stack || String(e); const t = document.createElement('canvas').getContext('webgl2') ? undefined : 'This game needs WebGL 2. Try a current version of Chrome, Edge, Firefox or Safari with hardware acceleration turned on.'; if (menu) menu.show('error', { text: t }); else $('ui').textContent = t || 'The game could not start. Load the page again.'; }
try { const app = window.app = new App(); await app.boot(); window.ready = true; } catch (e) { fail(e); }
