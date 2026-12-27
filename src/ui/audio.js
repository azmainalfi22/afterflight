// Sound. Everything is synthesised at start-up (synth.js) in a worker; here it is mixed.
//
//   sound.start()                      after a click or key. Safe to call again.
//   sound.engine({ throttle, burner, speed, mach, g, aoa, inside, hp })   every frame while flying. Stops by itself when not called.
//   sound.play(name, { gain, pan, dist, rate })   dist in metres: later, duller and quieter. gun and enemygun: call for each shot, it becomes one buzz;
//                                      gun takes echo 0..1 and hold (s until the barrels stop), enemygun takes id, so every gun is heard from its own place.
//                                      charge and beam: call every frame while they last (or use tone), lance and bolt end the charge.
//                                      nova: the world drops to a hush, then hits, then stays far away until play('novaend').
//   sound.tone('seek' | 'locked' | 'incoming' | 'stall' | 'rain' | 'charge' | 'beam', on, { gain, rate })     call as often as you like
//   sound.foe({ gain, pan, rate, dist } | null)      the engine of the nearest other jet, every frame
//   sound.heat(0..1)   how hot the fight is: the same music, thinner or fuller.   sound.accent()   a blow on the next beat
//   sound.music('menu' | 'cruise' | 'combat' | 'arcade' | 'threat' | 'nova' | 'boss' | 'finale' | 'saved' | 'win' | 'off')    changes on the next bar line
//   sound.chime(n)     the n-th link of a chain, a step higher each time, in the key of the music
//   sound.rise(wave)   arcade: each wave a little faster and with one more layer, each sector a step higher; 0 is the score as it was written
//   sound.volume(master, music)
//
// Bus plan: world -> canopy filter -> sum;  cockpit (tones, weapons, clicks) -> sum;  voice -> sum;  music -> duck -> music volume -> sum;  sum -> limiter -> volume.
// Only the duck moves under radio calls and big blasts, never the player's own setting.
import { store } from './store.js';
import { Score } from './music.js';
import { impulse } from './synth.js';

const { min, max, exp, abs, tanh } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// name: [recipes, level, bus (o outside, i inside), most at once, shortest gap in s, reverb]
const SFX = {
  missile: [['missile'], .62, 'o', 4, .06, .12], hit: [['hit1', 'hit2', 'hit3'], .95, 'i', 4, .045, 0], crit: [['crit1', 'crit2'], .6, 'i', 4, .045, .04], soft: [['soft1', 'soft2'], .54, 'i', 4, .045, .05], clang: [['clang1', 'clang2'], .58, 'i', 3, .06, .05], kill: [['kill'], .8, 'i', 3, .04, .16], crack: [['crack1', 'crack2', 'crack3'], 1.05, 'i', 5, .035, .08], tell: [['tell'], .4, 'i', 2, .12, 0], paint: [['paint'], .3, 'i', 1, .07, 0], jam: [['jam'], .6, 'i', 1, .4, .05], dry: [['dry'], .5, 'i', 1, .2, 0], hurt: [['hurt1', 'hurt2'], .85, 'i', 3, .07, .05], boom: [['boom1', 'boom2', 'boom3'], 1, 'o', 6, .03, .22], bigboom: [['bigboom1', 'bigboom2'], 1.15, 'o', 3, .1, .3], flare: [['flare'], .5, 'o', 4, .05, .06], sonic: [['sonic'], .95, 'o', 2, .3, .1],
  bolt: [['bolt1', 'bolt2', 'bolt3'], .30, 'i', 6, .035, .05], lance: [['lance'], .82, 'i', 2, .1, .25], nova: [['nova'], 1.05, 'i', 1, 1, .3], novaend: [['novaend'], .6, 'i', 1, 1, .15], chain: [['chain1', 'chain2'], .6, 'o', 5, .03, .12], core: [['pickup'], .5, 'i', 2, .08, .25],
  alarm: [['alarm'], .5, 'o', 1, 2, .5], count: [['count'], .5, 'i', 2, .2, .08], cityhit: [['cityhit'], 1.05, 'o', 2, .2, .3], relight: [['relight'], .62, 'i', 1, 2, .4],
  lock: [['lock'], .34, 'i', 1, .1, 0], lost: [['lost'], .28, 'i', 1, .1, 0], warn: [['warn'], .42, 'v', 1, 2.6, 0], pull: [['pull'], .55, 'v', 1, 2.2, 0], saymissile: [['saymissile'], .5, 'v', 1, 3, 0], saybingo: [['saybingo'], .45, 'v', 1, 8, 0], ui: [['ui'], .42, 'i', 3, .02, 0], uiback: [['uiback'], .42, 'i', 3, .02, 0], radio: [['radio'], .4, 'v', 1, .3, 0], radioend: [['radioend'], .34, 'v', 1, .2, 0],
  thunder: [['thunder1', 'thunder2'], 1, 'o', 3, .2, .2], splash: [['splash'], .7, 'o', 4, .05, .1], whoosh: [['whoosh1', 'whoosh2'], .8, 'o', 3, .15, .05], light: [['light'], .5, 'o', 1, .3, 0], inhale: [['inhale'], .22, 'i', 1, .3, 0], exhale: [['exhale'], .2, 'i', 1, .3, 0],
};
const LOOPS = { whine: 'o', core: 'o', burner: 'o', wind: 'o', buffet: 'o', cabin: 'i' }, TONES = { seek: .20, locked: .22, incoming: .24, stall: .22, rain: .5, charge: .30, beam: .34 };
const ROOTS = { strings: [38, 45, 52, 59, 66, 73], piano: [50, 57, 62, 69, 74], spic: [38, 45, 50, 57, 62], horn: [45, 52, 59], brass: [38, 45, 52], choir: [50, 57, 64], bass: [26, 33], lead: [64, 71, 78, 85], glass: [69, 84] };
// The order they are made in: the menu, then all that a flight needs from its first second, and the big instruments last.
const EARLY = ['ui', 'uiback', 'radio', 'strings38', 'strings45', 'strings52', 'strings59', 'strings66', 'strings73', 'core', 'burner', 'wind', 'cabin', 'gun', 'guntail', 'enemygun', 'hit1', 'hit2', 'hit3', 'crack1', 'crack2', 'crack3', 'kill', 'soft1', 'soft2', 'clang1', 'clang2', 'lock', 'lost', 'seek', 'locked', 'missile', 'boom1', 'boom2', 'boom3', 'incoming', 'flare', 'hurt1', 'hurt2', 'light', 'whine', 'kick', 'snap', 'bass26', 'bass33', 'piano50', 'piano57', 'piano62', 'piano69', 'piano74'];
// A phone: a little more delay for a stream that does not break up when the picture needs all the power, short echoes (they cost more than all the rest), fewer voices at once.
const phone = !!globalThis.matchMedia?.('(pointer: coarse)').matches, ROOM = phone ? [1.4, .7] : [3.4, 3.4], VOICES = phone ? 20 : 60;

export class Sound {
  constructor({ context = null } = {}) { this.ctx = context; this.buf = {}; this.live = {}; this.pick = {}; this.wide = phone ? .04 : 0; this.state = 'off'; this.vol = [store.settings.master, store.settings.music]; this.clean(); }
  // Everything that belongs to one stream.
  clean() { this.last = {}; this.count = {}; this.voices = 0; this.loops = {}; this.tones = {}; this.guns = {}; this.keep = {}; this.their = this.bells = null; this.n1 = 0; this.seen = -9; this.breathAt = this.rung = this.hush = 0; this.targets = new Map(); this.clock = null; }

  start() {
    if (this.ready) { this.wake(); return this.loaded; } if (!this.ctx && !this.open()) return Promise.resolve();
    this.ready = true; this.offline = !!globalThis.OfflineAudioContext && this.ctx instanceof OfflineAudioContext; this.build();
    if (!this.offline) {
      this.timer = setInterval(() => this.tick(), 120); const back = () => document.hidden || this.wake(); addEventListener('pageshow', back); addEventListener('focus', back);
      document.addEventListener('visibilitychange', () => document.hidden ? this.sleep() : this.wake()); for (const n of ['pointerup', 'touchend', 'keydown']) addEventListener(n, () => this.touched(), true);          // after a call or an alarm an iPhone gives the sound back only to a touch
    }
    return this.loaded = this.load();
  }
  open() { const A = globalThis.AudioContext || globalThis.webkitAudioContext; if (!A) return false; try { this.ctx = new A({ latencyHint: this.wide || 'interactive' }); return true; } catch { return false; } }
  build() {
    const c = this.ctx, g = v => { const n = c.createGain(); n.gain.value = v; return n; }; if (!this.offline) this.wake();
    this.gate = g(1); this.gate.connect(c.destination); this.out = g(this.vol[0] ** 2 * .9); this.out.connect(this.gate);
    // The compressor stops anything over -7 dB; the curve after it rounds off what is too quick for it. It never clips.
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -9; lim.knee.value = 5; lim.ratio.value = 18; lim.attack.value = .002; lim.release.value = .16; const soft = c.createWaveShaper(), cv = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = (i / 512 - 1) * 1.5; cv[i] = abs(x) < .7 ? x : Math.sign(x) * (.7 + .28 * tanh((abs(x) - .7) / .28)); } soft.curve = cv; const post = g(.96 / 1.5), pre = this.sum = g(.9); pre.connect(lim).connect(post).connect(soft).connect(this.out);
    this.outside = g(1); this.canopy = c.createBiquadFilter(); this.canopy.type = 'lowpass'; this.canopy.frequency.value = 16000; this.canopy.Q.value = .4; this.outside.connect(this.canopy).connect(pre); this.inside = g(1); this.inside.connect(pre); this.voice = g(1); this.voice.connect(pre); this.musicVol = g(this.vol[1] ** 2 * 2.1); this.duck = g(1); this.musicIn = g(.5); this.stingIn = g(.5);
    const room = i => { const n = c.createConvolver(); n.normalize = false; n.buffer = ROOM[1] === ROOM[0] && i ? this.hall.buffer : this.make(impulse(c.sampleRate, ROOM[i])); return n; };
    this.musicIn.connect(this.duck); this.stingIn.connect(this.musicVol); this.duck.connect(this.musicVol).connect(pre); this.hall = room(0); this.hallIn = g(1); this.hallIn.connect(this.hall); const back = g(.3); this.hall.connect(back).connect(this.musicVol); this.stingIn.connect(this.hallIn); this.air = g(.8); this.air.connect(room(1)).connect(this.outside);
    this.score = new Score(this); this.score.set(this.state);
  }

  // --- the stream itself ------------------------------------------------------------------------------------------------------
  // Leaving the page: whatever would hang on until the next look at the clock ends here, and coming back begins from silence.
  sleep() { const c = this.ctx, t = c.currentTime; for (const n of Object.keys(this.guns)) this.gunStop(n, t); this.keep = {}; for (const n of Object.keys(this.tones)) this.tone(n, false); this.quiet(); this.gate.gain.cancelScheduledValues(t); this.gate.gain.value = 0; this.asleep = true; this.clock = null; c.suspend?.()?.catch?.(() => {}); }
  wake() {
    const c = this.ctx; if (this.offline) return; this.clock = null; const up = () => { if (this.ctx !== c || c.state !== 'running' || !this.asleep) return; this.asleep = false; const t = c.currentTime; this.gate.gain.cancelScheduledValues(t); this.gate.gain.setValueAtTime(0, t); this.gate.gain.linearRampToValueAtTime(1, t + .25); };
    if (c.state !== 'running' || this.asleep) c.resume?.()?.then(up, () => {});
  }
  // A phone can hand back a stream that says it runs and is silent, or one that crackles because the clock of the device has changed or it cannot keep up. Its own clock shows it: then it no longer goes as fast as time does.
  // The next touch gets a new one, with more in reserve each time. At most three.
  touched() { if (document.hidden) return; if (this.broken && (this.fresh | 0) < 3) return this.renew(); if (this.ctx.state === 'running' && !this.asleep) { this.stuck = 0; return; } const w = performance.now(); this.stuck ||= w; if (w - this.stuck > 1500 && (this.fresh | 0) < 3) return this.renew(); this.wake(); }
  watch() {
    const w = performance.now() / 1000, t = this.ctx.currentTime, K = this.clock; if (document.hidden || this.asleep || this.ctx.state !== 'running') { this.clock = null; return; } if (!K) { this.clock = { w, t, bad: 0 }; return; } const d = w - K.w; if (d < 3) return;
    const k = (t - K.t) / d; K.w = w; K.t = t; K.bad = abs(k - 1) > .03 ? K.bad + 1 : 0; if (K.bad > 1) this.broken = true;
  }
  renew() { const was = this.ctx; this.fresh = (this.fresh | 0) + 1; this.broken = false; this.stuck = 0; this.wide = min(.2, max(.04, this.wide) * 1.8); if (!this.open()) { this.ctx = was; return; } this.gate.disconnect(); was.close?.()?.catch?.(() => {}); this.clean(); this.asleep = false; this.build(); }
  make({ sr, ch }) { const b = this.ctx.createBuffer(ch.length, ch[0].length, sr); ch.forEach((d, i) => b.copyToChannel(d, i)); return b; }
  load() {
    return import('./synth.js').then(({ RECIPES }) => { const all = Object.keys(RECIPES), names = [...EARLY, ...all.filter(n => !EARLY.includes(n))]; return new Promise(done => {
      const slow = async () => { for (const n of names) if (!this.buf[n]) { this.buf[n] = this.make(RECIPES[n]()); await new Promise(r => setTimeout(r, 4)); } done(); };                    // no worker here: in small steps on this thread
      try { const w = new Worker(new URL('./synthworker.js', import.meta.url), { type: 'module' }); w.onmessage = ({ data }) => { if (data.end) done(); else if (data.kept) w.terminate(); else if (!data.error) this.buf[data.n] = this.make(data); }; w.onerror = e => { e.preventDefault?.(); w.terminate(); slow(); }; w.postMessage(names); } catch { slow(); }
    }); });
  }
  volume(master, music) { this.vol = [master, music]; if (this.ready) { this.to(this.out.gain, master * master * .9, .03); this.to(this.musicVol.gain, music * music * 2.1, .05); } }
  awake() { return this.ready && (this.offline || this.ctx.state === 'running'); }
  // Move a parameter smoothly, and only when it really changed.
  to(p, v, tau) { const o = this.targets.get(p); if (o !== undefined && abs(o - v) < .004 * max(.05, abs(v))) return; this.targets.set(p, v); p.setTargetAtTime(v, this.ctx.currentTime, tau); }
  tick() { if (!this.offline) this.watch(); if (!this.awake()) return; const t = this.ctx.currentTime; this.score.fill(t + .5); if (t - this.seen > .3) this.quiet(); for (const n in this.guns) this.gunCheck(n, t); this.kept(t); if (this.hush) this.world(); }
  music(state) { this.state = state; this.score?.set(state); }

  // --- one-shots ------------------------------------------------------------------------------------------------------------
  play(name, o = {}) {
    const { gain = 1, pan = 0, dist = 0, rate = 1 } = o; if (!this.awake()) return; if (name === 'gun') return this.gun(o); if (name === 'enemygun') return this.theirs(o); if (name === 'charge' || name === 'beam') return this.hold(name, gain); if (name === 'win' || name === 'lose' || name === 'upgrade') return this.score.sting(name);
    const d = SFX[name]; if (!d) return; const [list, lev, bus, most, gap, wet] = d, c = this.ctx, t = c.currentTime; if (t - (this.last[name] ?? -9) < gap || (this.count[name] || 0) >= most) return; let i = list.length > 1 ? (Math.random() * list.length) | 0 : 0; if (list.length > 1 && i === this.pick[name]) i = (i + 1) % list.length; if (name === 'thunder') i = dist > 3500 ? 1 : 0; this.pick[name] = i; const b = this.buf[list[i]]; if (!b) return;
    const g = gain * lev * (list.length > 1 ? .8 + Math.random() * .4 : 1) / (1 + dist / 420); if (g < .006 || this.voices >= VOICES && g < .3) return; this.last[name] = t; this.count[name] = (this.count[name] || 0) + 1; this.voices++; const s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = rate * (list.length > 1 ? .94 + Math.random() * .12 : 1); let n = s;
    if (dist > 120) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = .3; f.frequency.value = max(260, 15000 / (1 + (dist / 520) ** 1.25)); n = n.connect(f); }                     // air eats the high notes first
    const v = c.createGain(); v.gain.value = g; n = n.connect(v); if (pan) { const p = c.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); n = n.connect(p); } n.connect(bus === 'o' ? this.outside : bus === 'v' ? this.voice : this.inside); if (wet && dist < 4000) { const w = c.createGain(); w.gain.value = wet; n.connect(w).connect(this.air); }
    s.onended = () => { if (this.ctx === c) { this.count[name]--; this.voices--; } n.disconnect(); }; const late = min(dist / 343, 6); s.start(t + late);
    if (bus === 'v') this.dip(.25, .4, 0, b.duration); else if (g > .4 && (name === 'boom' || name === 'bigboom' || name === 'cityhit' || name === 'hurt' || name === 'lance' || name === 'kill')) this.dip(name === 'kill' ? .5 : .3, .4, late);
    if (name === 'nova') { this.hush = 1; this.hushAt = t; this.world(); this.dip(.02, .12, 0, .5); } else if (name === 'novaend') { this.hush = 0; this.world(); } else if (name === 'lance' || name === 'bolt') { if (this.keep.charge) { this.keep.charge.until = 0; this.kept(t); } }
  }
  dip(to, back, at = 0, len = .2) { const g = this.duck.gain, t = this.ctx.currentTime + at; g.cancelScheduledValues(t); g.setTargetAtTime(to, t, .02); g.setTargetAtTime(1, t + len, back); }                       // down fast, back in half a second
  // How the world outside sounds: through the canopy, and during the Nova drive from very far away.
  world(inside = this.in ?? true, fast = this.fastK || 0) { this.in = inside; this.fastK = fast; const h = this.hush, t = this.ctx.currentTime; if (h && t - this.hushAt > .56) this.hush = 2; if (h && t - this.hushAt > 10.5) this.hush = 0; const H = this.hush; this.to(this.canopy.frequency, H === 1 ? 240 : H === 2 ? 700 : inside ? 1500 - fast * 500 : 16000, H === 1 ? .03 : .07); this.to(this.outside.gain, (inside ? .85 : 1) * (H === 1 ? .05 : H === 2 ? .6 : 1), H === 1 ? .025 : .07); }
  // Sounds that last as long as someone keeps asking for them.
  hold(name, gain) { const t = this.ctx.currentTime, K = this.keep[name]; if (K) { K.until = t + .2; K.gain = gain; } else this.keep[name] = { from: t, until: t + 1.4, gain }; this.kept(t); }
  kept(t) { for (const n in this.keep) { const K = this.keep[n]; if (t > K.until) { delete this.keep[n]; this.tone(n, false); } else this.tone(n, true, { gain: K.gain, rate: n === 'charge' ? .8 + 1.1 * min(1, (t - K.from) / 1.2) : 1 }); } }
  // Guns: a loop that lives as long as shots keep coming, then the barrels run down. Ours starts low and spins up; between hills and houses it comes back.
  gun({ gain = 1, rate = 1, echo = 0, hold = .09 }) {
    const t = this.ctx.currentTime, b = this.buf.gun, lev = .76 * gain * (1 + .35 * clamp(1 - rate, 0, .6)); if (!b) return; let G = this.guns.gun; if (!G) { const c = this.ctx, s = c.createBufferSource(), v = c.createGain(), w = c.createGain(); s.buffer = b; s.loop = true; v.gain.value = 0; s.playbackRate.value = rate * .7; w.gain.value = 0; s.connect(v).connect(this.inside); v.connect(w).connect(this.air); s.start(t, Math.random() * .5); v.gain.setTargetAtTime(lev, t, .004); G = this.guns.gun = { s, v, w, from: t }; }
    G.until = t + hold; G.rate = rate; this.to(G.s.playbackRate, rate, .045); this.to(G.w.gain, .02 + echo * .16, .1);
  }
  // Theirs: one voice for each gun, at most three, moving with the jet that fires it. The furthest one gives way.
  theirs({ gain = 1, pan = 0, dist = 0, id = 0 }) {
    const t = this.ctx.currentTime, b = this.buf.enemygun, k = 'e' + id, lev = 1.1 * gain / (1 + dist / 420), dull = max(420, 8200 / (1 + (dist / 450) ** 1.2)); if (!b || lev < .008) return; let G = this.guns[k];
    if (!G) { let n = 0, far = null; for (const q in this.guns) if (q !== 'gun') { n++; if (!far || this.guns[q].lev < this.guns[far].lev) far = q; } if (n > 2) { if (this.guns[far].lev > lev) return; this.gunStop(far, t); } const c = this.ctx, s = c.createBufferSource(), v = c.createGain(), f = c.createBiquadFilter(), p = c.createStereoPanner(); s.buffer = b; s.loop = true; s.playbackRate.value = .9 + (id * .37 % 1) * .22; v.gain.value = 0; f.type = 'lowpass'; f.Q.value = .4; f.frequency.value = dull; p.pan.value = clamp(pan, -1, 1); s.connect(f).connect(p).connect(v).connect(this.outside); s.start(t, Math.random() * .5); v.gain.setTargetAtTime(lev, t, .004); G = this.guns[k] = { s, v, f, p, lev }; }
    G.until = t + .16; G.lev = lev; this.to(G.v.gain, lev, .05); this.to(G.p.pan, clamp(pan, -1, 1), .05); this.to(G.f.frequency, dull, .08);
  }
  gunStop(name, t) { const G = this.guns[name]; delete this.guns[name]; G.v.gain.cancelScheduledValues(t); G.v.gain.setTargetAtTime(0, t, .009); G.s.stop(t + .08); G.s.onended = () => { G.v.disconnect(); G.w?.disconnect(); }; for (const p of [G.v.gain, G.s.playbackRate, G.w?.gain, G.p?.pan, G.f?.frequency]) if (p) this.targets.delete(p); return G; }
  gunCheck(name, t) { const g = this.guns[name]; if (!g || t < g.until) return; const G = this.gunStop(name, t); if (name === 'gun' && this.buf.guntail) { const s = this.ctx.createBufferSource(), v = this.ctx.createGain(); s.buffer = this.buf.guntail; s.playbackRate.value = .75 + .25 * G.rate; v.gain.value = .3 + .3 * min(1, (t - G.from) * 1.6); s.connect(v).connect(this.inside); s.start(t); s.onended = () => v.disconnect(); } }

  // The nearest other jet: its roar and its turbine from where it is, dull when far, higher as it comes and lower as it leaves.
  foe(o) {
    if (!this.awake()) return; if (o) this.seen = this.ctx.currentTime; let F = this.their; if (!F) { if (!o || !this.buf.core || !this.buf.whine) return; const c = this.ctx, v = c.createGain(), f = c.createBiquadFilter(), p = c.createStereoPanner(), of = (n, k) => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = this.buf[n]; s.loop = true; g.gain.value = k; s.connect(g).connect(f); s.start(c.currentTime, Math.random() * 2); return s; }; f.type = 'lowpass'; f.Q.value = .3; v.gain.value = 0; f.connect(p).connect(v).connect(this.outside); F = this.their = { v, f, p, a: of('core', 1), b: of('whine', .34) }; }
    this.to(F.v.gain, o ? o.gain * .8 : 0, .08); if (o) { this.to(F.p.pan, clamp(o.pan, -1, 1), .06); this.to(F.f.frequency, max(300, 9000 / (1 + (o.dist / 260) ** 1.3)), .08); this.to(F.a.playbackRate, .95 * o.rate, .06); this.to(F.b.playbackRate, 1.02 * o.rate, .06); }
  }
  heat(k) { this.hot = k; }
  rise(wave) { this.wave = wave; }
  // A chain you can hear: each link one step higher in the key of the music, and round and round at the top. Links that come at once are strung out into a run.
  chime(i) {
    if (!this.awake()) return; const c = this.ctx, t = c.currentTime, at = max(t, this.rung || 0); if (at - t > .4) return; this.rung = at + .068; if (!this.bells) { this.bells = c.createGain(); this.bells.gain.value = .42; this.bells.connect(this.inside); const w = c.createGain(); w.gain.value = .3; this.bells.connect(w).connect(this.air); }
    const k = i < 13 ? i : 9 + [0, 2, 4, 1, 3][i % 5]; this.sample('glass', 62 + 12 * Math.floor(k / 5) + [0, 3, 5, 7, 10][k % 5] + (this.score.key || 0), at, .5 + .03 * min(k, 12), 1, this.bells, .001);
  }
  accent() { if (this.awake()) this.score.accent(); }

  // --- tones --------------------------------------------------------------------------------------------------------------------
  tone(name, on, { gain = 1, rate = 1 } = {}) {
    if (!this.ready) return; let T = this.tones[name]; const t = this.ctx.currentTime; if (!on) { if (T) { delete this.tones[name]; T.v.gain.cancelScheduledValues(t); T.v.gain.setTargetAtTime(0, t, .012); T.s.stop(t + .1); } return; }
    if (!T) { const b = this.buf[name]; if (!b || TONES[name] === undefined) return; const s = this.ctx.createBufferSource(), v = this.ctx.createGain(); s.buffer = b; s.loop = true; v.gain.value = 0; s.connect(v).connect(this.inside); s.start(t); T = this.tones[name] = { s, v }; } this.to(T.v.gain, TONES[name] * gain, .012); if (rate !== 1) this.to(T.s.playbackRate, rate, .03);
  }

  // --- the aircraft ---------------------------------------------------------------------------------------------------------------
  loopOf(name) { let L = this.loops[name]; if (!L) { const b = this.buf[name === 'buffet' ? 'core' : name]; if (!b) return null; const c = this.ctx, s = c.createBufferSource(), v = c.createGain(); s.buffer = b; s.loop = true; v.gain.value = 0; s.connect(v).connect(LOOPS[name] === 'o' ? this.outside : this.inside); s.start(c.currentTime, Math.random() * 2); L = this.loops[name] = { s, v }; } return L; }
  set(name, gain, rate, tau = .08) { const L = this.loopOf(name); if (!L) return; this.to(L.v.gain, gain, tau); if (rate) this.to(L.s.playbackRate, rate, tau); }
  engine({ throttle = 0, burner = false, speed = 0, mach = 0, g = 1, aoa = 0, inside = true, hp = 1, muted = false }) {
    if (!this.awake()) return; if (muted) return this.quiet(); const t = this.ctx.currentTime, dt = clamp(t - this.seen, 0, .1); this.seen = t; this.n1 += (throttle - this.n1) * (1 - exp(-dt / (throttle > this.n1 ? .7 : 1.1))); if (burner && !this.wasAb) this.play('light', { gain: inside ? .8 : 1 }); this.wasAb = burner;
    const n = this.n1, q = clamp((speed - 50) / 380, 0, 1.6), fast = mach > 1 ? clamp((mach - 1) * 5, 0, 1) : 0, buf = clamp((aoa - 13) / 12, 0, 1) + clamp((abs(g) - 7) / 5, 0, .6);          // above Mach 1 our own exhaust can no longer catch up with us
    this.set('whine', (inside ? .075 : .14) * (.35 + n * .8) * (1 - fast * .3), .46 + n * .56); this.set('core', (inside ? .27 : .38) * (.3 + n * .85) * (1 - fast * .45), .66 + n * .5); this.set('burner', burner ? (inside ? .38 : .62) * (1 - fast * .35) : 0, 1, burner ? .10 : .22); this.set('wind', (inside ? .34 : .22) * q ** 1.5, .62 + q * .55); this.set('buffet', buf * .5, .42, .05); this.set('cabin', inside ? .24 : 0, 1);
    this.world(inside, fast);
    if (inside && t > this.breathAt) { const hard = clamp((abs(g) - 3) / 5, 0, 1) + (hp < .35 ? .4 : 0); this.play(this.out2 ? 'exhale' : 'inhale', { gain: .55 + hard, rate: 1 + hard * .35 }); this.breathAt = t + (this.out2 ? 2.5 : 1.45) * (1 - min(.5, hard * .42)); this.out2 = !this.out2; }
  }
  quiet() { this.hush = 0; this.foe(null); this.hot = 0; for (const n in this.loops) this.to(this.loops[n].v.gain, 0, .12); for (const n in this.tones) if (!this.keep[n]) this.tone(n, false); if (this.canopy) { this.to(this.canopy.frequency, 16000, .2); this.to(this.outside.gain, 1, .2); } }

  // --- used by the score ------------------------------------------------------------------------------------------------------------
  note(name, at, gain, rate, dest) { const b = this.buf[name]; if (!b) return; const c = this.ctx, s = c.createBufferSource(), v = c.createGain(); let o = 0; if (at < c.currentTime) { o = c.currentTime - at; at = c.currentTime; } s.buffer = b; s.playbackRate.value = rate; v.gain.value = gain; s.connect(v).connect(dest); s.start(at, o); s.onended = () => v.disconnect(); }
  sample(inst, m, at, gain, len, dest, att = .005, rel = .2) {
    const R = ROOTS[inst]; let r = R[0]; for (const x of R) if (abs(x - m) < abs(r - m)) r = x; const b = this.buf[inst + r]; if (!b) return; const c = this.ctx, s = c.createBufferSource(), v = c.createGain(), long = inst === 'strings' || inst === 'choir'; s.buffer = b; s.playbackRate.value = 2 ** ((m - r) / 12); at = max(at, c.currentTime); v.gain.setValueAtTime(0, at); v.gain.linearRampToValueAtTime(gain, at + att); s.loop = long; s.start(at, long ? Math.random() * 2 : 0);
    if (long || inst === 'horn' || inst === 'brass' || inst === 'lead') { v.gain.setValueAtTime(gain, max(at + att, at + len)); v.gain.setTargetAtTime(0, max(at + att, at + len), rel / 2.5); s.stop(at + len + rel * 2.2); } s.connect(v).connect(dest); s.onended = () => v.disconnect();
  }
}
