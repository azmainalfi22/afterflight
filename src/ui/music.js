// The score. One tempo and one key for everything, so any state can hand over to any other on a bar line.
// It is written as notes for a small orchestra of synthesised samples; layers come and go with the danger.
const BPM = 116, KEYS = [0, 2, 3, 5];                                              // tempo of the story; the arcade starts faster and climbs through these keys
const SCALE = [0, 2, 3, 5, 7, 8, 10], D2 = 38;                                     // D minor
const step = (deg, sharp) => { const o = Math.floor(deg / 7), k = ((deg % 7) + 7) % 7; return D2 + o * 12 + SCALE[k] + (sharp && k === 6 ? 1 : 0); };            // scale degrees from low D; the leading note is raised over A
// Chords: degree of the bass, notes for the strings.
const C = {
  Dm: [0, [50, 57, 62, 65]], Dm9: [0, [50, 57, 64, 65, 69]], Bb: [5, [46, 53, 62, 65]], Bbj: [5, [46, 57, 62, 65, 69]], F: [2, [53, 57, 60, 65]], Fa: [4, [45, 53, 60, 65, 69]], C: [6, [48, 55, 60, 64]], Cs: [6, [48, 55, 62, 64, 67]], Gm: [3, [43, 55, 58, 62]], Gm9: [3, [43, 50, 58, 65, 69]], As: [4, [45, 52, 62, 64]], A: [4, [45, 52, 61, 64], true],
  Eb: [0, [51, 58, 63, 67]], Edim: [0, [52, 58, 64, 67]], Cc: [6, [48, 55, 64, 67]], D: [0, [50, 57, 62, 66]], Dj: [0, [50, 57, 64, 66, 69]], G: [3, [43, 55, 59, 62, 66]], Aj: [4, [45, 52, 61, 64, 69]], Bm: [5, [47, 54, 62, 66]],
};
// The theme, eight bars: [sixteenth, note, length].
const THEME = [[0, 62, 6], [6, 64, 2], [8, 65, 6], [14, 69, 2], [16, 70, 6], [22, 69, 2], [24, 65, 8], [32, 67, 6], [38, 65, 2], [40, 60, 6], [46, 65, 2], [48, 67, 12], [60, 64, 4], [64, 62, 6], [70, 64, 2], [72, 65, 6], [78, 69, 2], [80, 74, 8], [88, 72, 4], [92, 70, 4], [96, 69, 6], [102, 67, 2], [104, 70, 8], [112, 69, 8], [120, 64, 4], [124, 61, 4]];
const MAJOR = [[0, 62, 6], [6, 64, 2], [8, 66, 6], [14, 69, 2], [16, 71, 6], [22, 69, 2], [24, 67, 8], [32, 69, 6], [38, 71, 2], [40, 73, 6], [46, 71, 2], [48, 74, 16]];
const STATES = {
  off: { prog: [C.Dm], mix: {} },
  menu: { prog: [C.Dm9, C.Dm9, C.Bbj, C.Bbj, C.Fa, C.Fa, C.Cs, C.Cs, C.Dm9, C.Dm9, C.Bbj, C.Bbj, C.Gm9, C.Gm9, C.As, C.A], mix: { pad: .72, piano: 1.1, low: .3 } },
  cruise: { prog: [C.Dm, C.Bb, C.F, C.C, C.Dm, C.Bb, C.Gm, C.A], mix: { pad: .82, pulse: 1.05, horn: .92, low: .48, drum: .4, piano: .75 } },
  combat: { prog: [C.Dm, C.Dm, C.Bb, C.C, C.Dm, C.Dm, C.Gm, C.A], mix: { pad: .42, ost: 1, bass: .26, drum: .40, brass: .55, tick: .55, horn: .62 } },
  boss: { prog: [C.Dm, C.Eb, C.Dm, C.Eb, C.Bb, C.Gm, C.Eb, C.A], mix: { pad: .34, ost: .85, bass: .28, drum: .42, brass: .52, tick: .45, choir: .72, braam: .5 } },
  // A clock you can hear, and harmony that climbs a half step at a time.
  threat: { prog: [C.Dm, C.Dm, C.Eb, C.Eb, C.Edim, C.Edim, C.A, C.A], mix: { pad: .7, pulse: 1.2, low: .6, drum: .44, clock: 1.1, brass: .4, tick: .36 } },
  // Eight seconds outside time: flat six, flat seven, home in major.
  nova: { prog: [C.Bb, C.Cc, C.D, C.D], mix: { pad: .5, choir: .95, horn: .8, drum: .34, low: .4 } },
  // The quick game: four on the floor, a bass that gallops and a lead from the days of the cabinets. What is in it depends on the wave.
  arcade: { prog: [C.Dm, C.Bb, C.F, C.C, C.Dm, C.Bb, C.Gm, C.A], mix: { pad: .36, kit: .62, bass: .3, ost: .62, tick: .5, brass: .42, lead: .4, choir: .4 } },
  finale: { prog: [C.Dm, C.Bb, C.F, C.C, C.Dm, C.Bb, C.Gm, C.A], mix: { pad: .4, ost: .8, bass: .26, drum: .44, brass: .5, tick: .4, choir: .7, horn: .85, braam: .3 } },
  saved: { prog: [C.Dj, C.Dj, C.G, C.G, C.Bm, C.Bm, C.Aj, C.Aj], mix: { pad: .95, piano: 1.3, horn: .62, low: .42 } },
  win: { prog: [C.D, C.G, C.Aj, C.D, C.Dj, C.Dj, C.G, C.G, C.Dj, C.Dj, C.Aj, C.Aj], mix: { pad: .62, horn: .8, drum: .4, brass: .5, low: .35, piano: .7 } },
};
const SOFT = new Set(['menu', 'saved']), HARD = new Set(['combat', 'boss', 'finale', 'arcade']);
// How much of each layer is there when nothing happens, and in the middle of it.
const LIFT = { pad: [1, .85], drum: [.28, 1.26], ost: [.36, 1.22], bass: [.5, 1.18], brass: [.2, 1.35], tick: [.15, 1.3], choir: [.65, 1.15], braam: [.45, 1.2], pulse: [.65, 1.18], kit: [.7, 1.12], lead: [.55, 1.15] };
const LAYERS = ['pad', 'piano', 'low', 'pulse', 'horn', 'drum', 'ost', 'bass', 'brass', 'tick', 'choir', 'braam', 'clock', 'kit', 'lead'];
const SEND = { bass: 0, kit: .1, lead: .55, clock: .25, tick: .12, ost: .4, drum: .45, braam: .6, pulse: .7 };                // low and fast things stay dry, or they turn to mud
const OST = [0, 0, 7, 0, 4, 0, 0, 6, 0, 0, 7, 0, 4, 5, 4, 2], ACC = [1, .45, .8, .45, .9, .45, .5, .8, .95, .45, .8, .45, .9, .6, .75, .6];
// The arcade's own tune, eight bars again, higher and in short notes; the theme takes turns with it.
const HOOK = [[0, 74, 3], [3, 77, 3], [6, 76, 2], [8, 74, 4], [12, 69, 4], [16, 74, 3], [19, 77, 3], [22, 79, 2], [24, 77, 6], [30, 74, 2], [32, 72, 3], [35, 77, 3], [38, 76, 2], [40, 77, 4], [44, 81, 4], [48, 79, 3], [51, 76, 3], [54, 72, 2], [56, 76, 8], [64, 74, 3], [67, 77, 3], [70, 76, 2], [72, 74, 4], [76, 81, 4], [80, 82, 3], [83, 81, 3], [86, 77, 2], [88, 74, 8], [96, 79, 3], [99, 82, 3], [102, 79, 2], [104, 74, 4], [108, 79, 4], [112, 81, 6], [118, 79, 2], [120, 76, 4], [124, 73, 4]];
const T1 = [1, 0, 0, .5, 0, 0, .8, 0, 0, 0, .9, 0, .5, 0, 0, .6], T2 = [1, 0, .4, 0, 0, .5, .8, 0, 0, .4, .9, 0, .6, 0, .7, .8];

export class Score {
  constructor(snd) { this.s = snd; this.state = 'off'; this.want = 'off'; this.bar = 0; this.next = 0; this.key = 0; this.tempo(0); this.gains = {}; for (const l of LAYERS) { const g = this.gains[l] = snd.ctx.createGain(); g.gain.value = 0; g.connect(snd.musicIn); const w = snd.ctx.createGain(); w.gain.value = SEND[l] ?? 1; g.connect(w).connect(snd.hallIn); } this.seed = 1; }
  rnd() { this.seed = this.seed * 16807 % 2147483647; return this.seed / 2147483647; }
  set(state) { if (!STATES[state] || state === this.want) return; this.want = state; if (state === 'win' || state === 'off' || state === 'nova' || this.state === 'off') this.now = true; }
  tempo(wave) { this.s16 = 60 / (wave ? Math.min(150, 124 + wave * 2) : BPM) / 4; this.len = this.s16 * 16; }
  // The arcade gets faster at any bar line and goes up in key only where a phrase begins.
  climb() { const w = this.s.wave || 0; this.tempo(w); if (!w) this.key = 0; else if (this.bar % 8 === 0) this.key = KEYS[Math.floor((w - 1) / 5) % KEYS.length]; }
  // Write notes up to time t. Called a few times a second, looks one bar ahead at most.
  fill(t) {
    const c = this.s.ctx, now = c.currentTime; if (this.now) { this.now = false; this.hush(now); this.next = now + (this.want === 'nova' ? .58 : this.state === 'off' ? .12 : .3); this.begin(this.next); } if (this.next < now) this.next = now + .05; if (Math.abs((this.s.hot ?? .5) - (this.was ?? .5)) > .05) this.warm(now, .45);
    while (this.next < t) { if (this.want !== this.state) this.begin(this.next); this.climb(); if (this.state !== 'off') this.write(this.next); this.next += this.len; this.bar++; }
  }
  // The same bars, thin while the sky is quiet and full while shells fly.
  level(l, st = this.state) { const m = STATES[st].mix[l] || 0, w = HARD.has(st) || st === 'threat' ? LIFT[l] : null, h = this.s.hot ?? .5; return w ? m * (w[0] + (w[1] - w[0]) * h) : m; }
  warm(at, tau) { this.was = this.s.hot ?? .5; if (this.state === 'off' || this.want !== this.state) return; for (const l in LIFT) if (STATES[this.state].mix[l]) this.gains[l].gain.setTargetAtTime(this.level(l), at, tau); }
  // A blow that lands in the music: drums and brass on the next eighth, in the chord of that bar.
  accent() {
    const st = this.state, c = this.s.ctx.currentTime; if (!HARD.has(st) && st !== 'threat' || !(this.next > c)) return; const e = this.s16 * 2, at = this.next - Math.floor((this.next - c - .015) / e) * e; if (at - (this.struck ?? -9) < .9) return; this.struck = at;
    const S = STATES[st], b = this.bar - 1 - Math.floor((this.next - at - 1e-4) / this.len), [deg, , sharp] = S.prog[((b % S.prog.length) + S.prog.length) % S.prog.length], r = step(deg, sharp); this.hit('taiko', at, 1); this.hit('taiko2', at, .8); this.hit('crash', at, .42); for (const m of [r, r + 7, r + 12]) { this.n('brass', m, at, .46, .16, 'brass', .005, .1); this.n('brass', m, at + e * 1.5, .4, .5, 'brass', .005, .2); }
  }
  hush(at) { for (const l of LAYERS) { const g = this.gains[l].gain; g.cancelScheduledValues(at); g.setTargetAtTime(0, at, .12); } }
  begin(at) {
    const from = this.state; this.state = this.want; const m = STATES[this.state].mix, up = HARD.has(this.state); this.bar = 0; this.was = this.s.hot ?? .5; for (const l of LAYERS) { const g = this.gains[l].gain, v = m[l] ? this.level(l) : 0; g.setTargetAtTime(v, at + (v ? 0 : .02), v ? (up ? .05 : .5) : HARD.has(from) ? .9 : .5); }
    if (up && from !== 'off') { this.hit('crash', at, .5); this.hit('taiko', at, 1); this.hit('taiko2', at, .8); }
  }
  hit(n, at, g, rate = 1, l = 'drum') { this.s.note(n, at, g, rate, this.gains[l]); }
  // A note on the nearest sample. Looped ones need an end; the others ring out.
  n(inst, m, at, g, len, l, att = .01, rel = .15) { this.s.sample(inst, m + this.key, at, g, len, this.gains[l], att, rel); }

  write(at) {
    const S16 = this.s16, BAR = this.len, hot = this.s.hot ?? .5, S = STATES[this.state], b = this.bar, i = b % S.prog.length, [deg, notes, sharp] = S.prog[i], mix = S.mix, st = this.state, hard = HARD.has(st), same = S.prog[(i + 1) % S.prog.length] === S.prog[i], held = i > 0 && S.prog[i - 1] === S.prog[i], t = k => at + k * S16, swing = () => (this.rnd() - .5) * .008, eight = b % 8;
    if (mix.pad && !held) { const len = BAR * (same ? 2 : 1); notes.forEach((m, k) => this.n('strings', m, at + k * .012, (k ? .30 : .36) * (hard ? .9 : 1), len, 'pad', SOFT.has(st) ? .8 : st === 'cruise' || st === 'win' ? .35 : .12, SOFT.has(st) ? 1.4 : .6)); if (st === 'boss' || st === 'finale' || st === 'nova') notes.slice(1).forEach(m => this.n('strings', m + 12, at, .12, len, 'pad', .3, .5)); }
    if (mix.low && !held) this.n('strings', step(deg, sharp) + (step(deg) > 45 ? -12 : 0), at, .42, BAR * (same ? 2 : 1), 'low', .5, .9);
    if (mix.piano) {
      if (st === 'menu') { const h = b % 32; if (h >= 2) for (const [k, m, l] of THEME) { const q = k * 2 + 32, a = q - h * 16; if (h < 18 && a >= 0 && a < 16) this.n('piano', m + 12 > 76 ? m : m + (h > 9 ? 12 : 0), t(a) + swing(), .5 + this.rnd() * .12, 2, 'piano'); } if (b % 2 === 0) { this.n('piano', notes[0], at, .30, 3, 'piano'); this.n('piano', notes[1], t(6) + swing(), .2, 3, 'piano'); this.n('piano', notes[notes.length - 1], t(12) + swing(), .17, 3, 'piano'); } }
      else if (st === 'cruise') { if (eight % 2) for (const k of [2, 5, 10, 13]) this.n('piano', notes[(k + b) % notes.length] + 12, t(k) + swing(), .2 + this.rnd() * .1, 2, 'piano'); }
      else if ((b >= 4 || st === 'saved') && b % 2 === 0) [0, 3, 6, 9, 12].forEach((k, j) => this.n('piano', notes[j % notes.length] + (j > 3 ? 12 : 0), t(k), .34 - j * .03, 3, 'piano'));
    }
    if (mix.pulse && st !== 'threat') for (let k = 0; k < 16; k += 2) { const d = [0, 4, 7, 4, 9, 7, 4, 7][k / 2]; this.n('spic', step(deg + d, sharp) + (deg > 4 ? 0 : 12), t(k) + swing(), (.30 + .16 * (k % 8 === 0)) * (.8 + .3 * Math.sin(b * .8)), 1, 'pulse'); }
    if (mix.pulse && st === 'threat') for (let k = 0; k < 16; k++) this.n('spic', (k % 8 === 6 ? 51 : 50) - (k % 4 ? 0 : 12), t(k), (k % 4 === 0 ? .5 : .2) * (.7 + .3 * eight / 7), 1, 'pulse');
    if (mix.clock) for (let k = 0; k < 16; k += 4) { this.hit('metal', t(k), k ? .16 : .26, k % 8 ? 1.5 : 1.8, 'clock'); this.hit('rim', t(k), .34, k % 8 ? 1.5 : 1.8, 'clock'); }
    if (st === 'arcade') return this.cabinet(at, t, swing);
    if (mix.ost) for (let k = 0; k < 16; k++) { const m = step(deg + OST[k], sharp) + (deg > 4 ? 0 : 12); this.n('spic', m, t(k) + swing(), ACC[k] * .5, 1, 'ost'); if ((st !== 'combat' || hot > .72) && k % 2 === 0) this.n('spic', m - 12, t(k), ACC[k] * .5, 1, 'ost'); }
    if (mix.bass) for (const k of st !== 'combat' ? [0, 2, 3, 6, 8, 10, 11, 14] : [0, 3, 6, 8, 11, 14]) this.n('bass', step(deg, sharp) - 12, t(k), k ? .42 : .6, 1, 'bass');
    if (mix.horn) {
      const major = st === 'win' || st === 'saved' || st === 'nova', T = major ? MAJOR : THEME, on = st === 'cruise' || st === 'combat' ? b % 16 >= 8 : st === 'win' ? b < 4 : st === 'saved' ? eight >= 4 : true; if (on) for (const [k, m, l] of T) { const a = k - (major ? b % 4 : eight) * 16; if (a < 0 || a >= 16) continue; const o = major ? 0 : -12; this.n('horn', m + o, t(a), .42, l * S16 + (l > 11 ? .9 : .06), 'horn', st === 'cruise' || st === 'saved' ? .07 : .03, .22); if (st === 'win' || st === 'finale' || st === 'nova') this.n(st === 'finale' ? 'brass' : 'horn', st === 'finale' ? m - 12 : m - 12, t(a), st === 'finale' ? .24 : .34, l * S16 + .1, 'horn', .02, .3); } }
    if (mix.drum) {
      if (st === 'cruise') { if (b % 2 === 0) this.hit('taiko', at, .5, .94); if (eight === 7) { this.hit('taiko2', t(12), .3); this.hit('taiko', t(14), .36); } }
      else if (st === 'win') { if (b < 4) { this.hit('taiko', at, .9); this.hit('taiko2', t(8), .6); if (b === 0 || b === 3) this.hit('crash', at, .7); if (b === 2) for (let k = 8; k < 16; k++) this.hit(k % 2 ? 'tom' : 'taiko2', t(k), .3 + (k - 8) * .07); } }
      else if (st === 'threat') { this.hit('taiko', at, .5 + eight * .05, .9); this.hit('taiko2', t(3), .26 + eight * .03, .9); if (eight > 5) for (let k = 8; k < 16; k += 2) this.hit('taiko2', t(k), .2 + (k - 8) * .03); }
      else if (st === 'nova') { this.hit('taiko', at, .7, .8); this.hit('taiko', t(3), .4, .8); if (b === 0) this.hit('crash', at, .6); }
      else { const P = st !== 'combat' || eight > 3 || hot > .6 ? T2 : T1; for (let k = 0; k < 16; k++) if (P[k]) this.hit(k % 4 === 0 ? 'taiko' : 'taiko2', t(k) + swing(), P[k] * .8, .98 + this.rnd() * .04); if (eight === 3 || eight === 7) for (let k = 10; k < 16; k++) this.hit(k % 3 ? 'tom' : 'taiko2', t(k), .3 + (k - 10) * .09, 1 + (k % 2) * .12); if (st === 'boss') { this.hit('metal', t(8), .5, .8); if (b % 4 === 0) this.hit('crash', at, .45); } else if (b % 8 === 0 && b) this.hit('crash', at, .35); }
    }
    if (mix.tick) for (let k = 0; k < 16; k++) { this.hit('shaker', t(k) + swing(), (k % 4 === 2 ? .5 : k % 2 ? .18 : .3), 1, 'tick'); if (k === 4 || k === 12) this.hit('rim', t(k), .22, 1, 'tick'); }
    if (mix.brass) { const r = step(deg, sharp), hits = st === 'threat' ? (eight % 2 ? [] : [0]) : st === 'boss' || st === 'finale' ? [0, 6, 12] : b % 2 ? [6, 12] : [0]; if (st === 'win') { if (b < 4) [r, r + 7, r + 12].forEach(m => this.n('brass', m, at, .32, BAR * .9, 'brass', .01, .3)); } else if (st !== 'combat' || eight % 4 !== 1) for (const k of hits) for (const m of [r, r + 7, r + 12]) this.n('brass', m, t(k), (k ? .26 : .36), k ? .22 : .5, 'brass', .005, .12); }
    if (mix.choir) notes.forEach((m, k) => this.n('choir', m + (k ? 0 : 12), at, .3, BAR, 'choir', .18, .35));
    if (mix.braam && b % 2 === 0) this.hit('braam', at, .7, (deg === 5 ? .794 : 1) * 2 ** (this.key / 12), 'braam');
    if (hard && eight === 7) this.hit('swell', at + BAR - 3.58, .3);
  }

  // One bar of the arcade. The first wave of a sector is drums and bass; each wave after it brings something new.
  cabinet(at, t, swing) {
    const S = STATES.arcade, b = this.bar, i = b % 8, part = Math.floor(b / 8) % 4, [deg, notes, sharp] = S.prog[i], r = step(deg, sharp), w = this.s.wave || 1, more = w > 5 ? 4 : (w - 1) % 5, fill = i === 7 || i === 3 && more > 1, S16 = this.s16;
    for (const k of [0, 4, 8, 12]) this.hit('kick', t(k), k ? .8 : .95, 1, 'kit'); if (more > 1 && i % 2) this.hit('kick', t(14), .55, 1, 'kit'); for (const k of [4, 12]) this.hit('snap', t(k), .62, 1, 'kit');
    if (fill) for (let k = 12; k < 16; k++) this.hit(k % 2 ? 'snap' : 'tom', t(k), .24 + (k - 12) * .1, 1 + (k - 12) * .08, 'kit'); if (i === 0) this.hit('crash', at, b ? .42 : .55, 1, 'kit');
    for (let k = 0; k < 16; k += more ? 1 : 2) this.hit('shaker', t(k) + swing(), k % 4 === 2 ? .62 : k % 2 ? .2 : .34, 1, 'tick');
    for (const k of [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15]) this.n('bass', r - 12 + (k % 4 === 2 ? 12 : 0), t(k), k % 4 ? .4 : .56, 1, 'bass');
    if (more || b >= 8) for (let k = 0; k < 16; k++) this.n('spic', notes[[1, 2, 3, 2, 1, 3, 2, 3][k % 8] % notes.length] + (part % 2 ? 12 : 0), t(k) + swing(), (k % 4 ? .24 : .42), 1, 'ost');
    if (more > 1) for (const k of i % 2 ? [3, 6, 12] : [0, 3, 6]) for (const m of [r, r + 7, r + 12]) this.n('brass', m, t(k), k ? .24 : .34, S16 * 1.5, 'brass', .005, .1);
    // The tune: silence first, so that its entry counts. Theme and hook take turns; from the third wave on the theme has a second voice.
    const T = part === 1 ? THEME : part === 3 || part === 2 && more > 2 ? HOOK : null; if (T && (more || b >= 8)) for (const [k, m, l] of T) { const a = k - i * 16; if (a < 0 || a >= 16) continue; const up = T === THEME ? 12 : 0; this.n('lead', m + up, t(a), .4, l * S16 * .92, 'lead', .004, .12); if (l > 3) this.n('lead', m + up, t(a + 3), .11, l * S16 * .5, 'lead', .01, .1); if (more > 2 && T === THEME) this.n('horn', m, t(a), .34, l * S16, 'lead', .02, .2); }
    if (more > 3 && i % 2 === 0) notes.forEach((m, k) => this.n('choir', m + (k ? 0 : 12), at, .3, this.len * 2, 'choir', .15, .35)); if (i === 7) this.hit('swell', at + this.len - 3.58, .3, 1, 'kit');
  }

  // Short phrases outside the bar grid.
  sting(kind) { const at = this.s.ctx.currentTime + .03, g = this.s.stingIn, s = this.s; if (kind === 'win') { [[0, 50, 57, 62], [.26, 55, 62, 67], [.52, 57, 64, 69, 73], [1.04, 62, 66, 69, 74]].forEach(([d, ...m]) => m.forEach(x => s.sample('brass', x - 12, at + d, .3, d > 1 ? 1.6 : .24, g, .008, .3))); s.note('crash', at + 1.04, .5, 1, g); s.note('taiko', at + 1.04, .8, 1, g); } else if (kind === 'lose') { [50, 57, 62, 65].forEach(m => s.sample('strings', m, at, .34, 2.6, g, .05, 1.6)); [[0, 62], [.5, 60], [1, 58], [1.5, 57], [2.2, 50]].forEach(([d, m]) => s.sample('horn', m, at + d, .34, d > 2 ? 2 : .6, g, .05, .5)); s.note('taiko', at, .9, .8, g); s.note('taiko', at + 2.2, .7, .7, g); } else if (kind === 'upgrade') { [62, 66, 69, 74, 78].forEach((m, i) => s.sample('piano', m, at + .22 + i * .085, .5 - i * .04, 2, g)); for (let i = 0; i < 4; i++) s.note('ui', at + i * .055, .7, .8 + i * .06, g); } }
}
