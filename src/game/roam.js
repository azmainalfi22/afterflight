// Free roam: the whole world without a script. It stands where the campaign stands (game.campaign) and uses the same tools:
// swarms, bombers, clocks, the health of a city. What it adds: attacks that break out at real places, the slipstream
// between cities, points for flying low between towers, and ring races.
//
//   await game.roam({ mode: 'defend' or 'peace', city, sky: 'own' or a mood, jet, run })   run: a saved defence to go on with
//   game.on('roamover', summary)      game.state.roam: what the overlay (ui/roamhud.js) draws
import { Vector3, Quaternion } from 'three';
import { Campaign, PEOPLE } from './campaign.js';
import { Bomber } from './enemies.js';
import { ATTACKS, ORDER } from './attacks.js';
import { RoamFx } from './roamfx.js';
import { SITES, BRIDGES, RACES, NAMES, CITIES } from './places.js';

const H = 'HALE', M = 'MAGPIE', clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), q1 = new Quaternion(), UP = new Vector3(0, 1, 0);
export const SKIES = [['own', 'Each city as it is'], ['sydney', 'First light'], ['morning', 'Clear morning'], ['evening', 'Golden hour'], ['dusk', 'Dusk'], ['newyork', 'Night'], ['showers', 'Sun and showers'], ['melbourne', 'Thunderstorm']];
export const RANKS = [[0, 'Officer Cadet'], [6e3, 'Pilot Officer'], [2e4, 'Flying Officer'], [5e4, 'Flight Lieutenant'], [1.1e5, 'Squadron Leader'], [2.2e5, 'Wing Commander'], [4e5, 'Group Captain'], [7e5, 'Air Commodore'], [1.2e6, 'Air Marshal']];
export const rankOf = xp => { let i = 0; while (i + 1 < RANKS.length && xp >= RANKS[i + 1][0]) i++; const n = RANKS[i + 1]; return { i, name: RANKS[i][1], next: n ? n[1] : null, k: n ? (xp - RANKS[i][0]) / (n[0] - RANKS[i][0]) : 1, need: n ? n[0] - xp : 0 }; };
// Money: a tenth of the score, and more for each attack beaten.
export const moneyFor = (score, saved) => Math.round((score / 10 + saved * 150) / 10) * 10;
const TOP = 2700, LIVES = 3, EDGE = 26000;

export class Roam extends Campaign {
  constructor(g) {
    super(g); this.free = true; this.lights = new RoamFx(g); this.goal = new Vector3(); this.gateway = null; this.slip = null; this.events = []; this.cities = {}; this.orbs = [];
    this.leg = { id: 'roam', level: 0, kind: 'roam', region: 'sydney', par: 300, storm: false, phases: [{ id: 'roam', title: 'Free roam' }] };
    this.view = { on: true, mode: 'peace', cities: CITIES.map(id => ({ id, name: NAMES[id], hp: 100, lost: false, here: false, alarm: false })), events: [], lives: LIVES, wave: 0, saved: 0, slip: null, gate: null, bonus: null, live: null, race: null, sights: 0, sightsAll: 0, next: 0, here: '', target: '' };
    this.bonusNow = { name: '', points: 0, n: 1, id: 0, t: 0 }; this.liveNow = { name: '', secs: 0 }; this.slipNow = { to: '', k: 0, speed: 0, got: 0, of: 0 }; this.gateNow = { to: '', dist: 0 }; this.raceNow = { name: '', time: 0, i: 0, n: 0, best: 0, par: 0 };
  }
  get omen() { return null; }
  region(n, x, z) { return this.g.world.place(n, x, z); }
  defend() { return this.o.mode === 'defend'; }

  // --- start ----------------------------------------------------------------------------------------------------------------
  begin(o) {
    const g = this.g, R = o.run || null; this.o = o; this.i = this.p = this.gate = this.missed = 0; this.t = 0; this.waits.length = 0; this.swarms.length = 0; this.gates = []; this.data = {}; this.moodT = -1; this.off = false; this.clocks = null; this.sideOf = undefined;
    this.quit(); this.events.length = 0; this.closeGate(); this.race = null; this.racePause = 0; this.lows = { canyon: 0, close: 0, low: 0, bridge: 0, buzz: 0, best: 0 }; this.canyon = this.low_ = this.wall = 0; this.lowT = 0; this.sides = {}; this.buzzed = {}; this.course = null; this.seen = {}; this.surf = null;
    this.wave = R?.wave || 0; this.saved = R?.saved || 0; this.lives = R?.lives ?? LIVES; this.ended = false; this.next = this.defend() ? 9 : 1e9; this.fight = null; this.startScore = 0; this.last = ''; this.paid = R?.paid || 0; g.score = R?.score || 0; this.kills0 = 0; this.runTime = R?.time || 0;
    for (const id of CITIES) this.cities[id] = { id, name: NAMES[id], people: PEOPLE[id], hp: R?.cities?.[id] ?? 100, spot: NAMES[id], lost: '', fallen: (R?.cities?.[id] ?? 100) <= 0, scars: [] };
    this.city = this.cities[o.city]; this.here = o.city; this.pose(o.city, o.at); this.mood(true); g.dash = false; g.director.max = 2; g.wp.on = false; g.trans = null; this.words();
    if (this.defend()) this.talk([H, R ? `Good to have you back, Comet. ${this.saved} attacks beaten so far.` : 'Comet, this is Hale. Four cities, one of you. Wherever they hit, you go.', 1.5], [H, 'Fly low while it is quiet. It fills the Nova drive.', 7]);
    else this.talk([M, 'Nobody shooting, nobody watching. Go and have a look at the place.', 1.5], [H, 'I am watching. Rings mark a run through the city. The towers are closer than they look.', 7]);
  }
  // Every flight starts over the water with the first ring ahead and the city behind it.
  pose(id, at) { const [a, b] = RACES[id].rings, D = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / D, dz = (b[1] - a[1]) / D, x = at ? at[0] : a[0] - dx * 2900, z = at ? at[1] : a[1] - dz * 2900, c = this.region(id, x, z); let y = 330; for (let i = 0; i < 12; i++) y = Math.max(y, this.g.world.roof(c.x + dx * i * 250, c.z + dz * i * 250) + 170); this.g.place(c.x, y, c.z, Math.atan2(dx, -dz), 250); }
  words() { const g = this.g; if (this.defend()) { if (!this.fight) g.objective(this.wave ? 'Hold the line' : 'Watch the sky', this.wave ? 'They will be back' : 'Fly low, fill the Nova drive', 0, 0); } else g.objective('Free flight', 'Low between the towers is where the points are', 0, 0); }
  // The parts of the campaign that free roam does without.
  enter() {} next_() {} onward() {} travelled() {} leave() {}

  // --- every frame ------------------------------------------------------------------------------------------------------------
  update(dt) {
    const g = this.g, p = g.player; this.t += dt; if (this.ended) return this.show(dt); this.runTime += dt;
    for (let i = this.waits.length - 1; i >= 0; i--) { const w = this.waits[i]; if ((w.t -= dt) <= 0) { this.waits.splice(i, 1); w.fn(); } }
    for (let i = this.swarms.length - 1; i >= 0; i--) { const s = this.swarms[i]; s.clock = (s.clock || 0) + dt; if (s.clock > .024) { s.think(s.clock); s.clock = 0; } }
    if (this.off && (g.tick & 31) < 2) this.sweep();
    this.where(); this.mood(false); this.skies(dt); this.quiet(dt); if (this.slip) this.slide(dt); else { if (p.alive && !g.over) this.lowFlying(dt); this.gateStep(dt); this.raceStep(dt); }
    if (this.defend()) this.direct(dt); this.guide(); this.show(dt);
  }
  // Which city is below, and whether it has finished streaming in.
  where() {
    const g = this.g, p = g.player.pos; let b = null, d = EDGE; for (const id of CITIES) { const c = g.world.regions[id], e = Math.max(Math.abs(p.x - c.x), Math.abs(p.z - c.z)); if (e < d) { d = e; b = id; } }
    const S = g.world.slot, ready = b && (!S || S[0] === b); if (b !== this.here) { this.here = b; if (b && !this.slip) this.arrive(b); } this.ready = !!ready; g.dash = !b; if (b) { this.city = this.cities[b]; this.leg.region = b; }
  }
  arrive(id) { const g = this.g; if (g.world.slot?.[0] !== id && !g.world.pending) g.world.travel(g.world.slot?.[0], id); this.course = this.course === id ? null : this.course; g.scars.length = 0; for (const s of this.cities[id].scars) g.scars.push(s); }
  mood(force) {
    const g = this.g, own = this.o.sky === 'own' || !this.o.sky, S = this.slip; let a = own ? this.here || this.skyWas || 'morning' : this.o.sky, b = a, t = 0; if (S && own) { a = S.from; b = S.to; t = smooth(.2, .8, S.k); } else if (own) { if (!this.here && !this.skyWas) a = 'morning'; }
    if (S) this.skyWas = S.k > .5 ? S.to : S.from; else if (this.here) this.skyWas = this.here; const key = a + b + Math.round(t * 200); if (key === this.moodKey && !force) return; this.moodKey = key; if (b === a) g.world.setMood(a); else g.world.setMood(a, b, t); this.leg.storm = (t < .5 ? a : b) === 'melbourne';
  }
  // Now and then a shower comes over a dry sky, rains for a few seconds and is gone. The streets dry a while after it.
  skies(dt) { const W = this.g.world; if ((this.rainIn = (this.rainIn ?? 100 + Math.random() * 90) - dt) > 0 || !W.shower) return; this.rainIn = 190 + Math.random() * 170; if (!(W.mood?.rain > .05) && !(W.dry?.rain > .05)) W.shower(.6 + Math.random() * .4, 24 + Math.random() * 8); }
  // Music follows what is happening.
  quiet() { const want = this.fight?.live ? this.fight.left < 30 ? 'threat' : 'combat' : this.defend() && this.events.length ? 'threat' : 'cruise'; if (want !== this.song && !this.g.over) { this.song = want; this.g.mus(want, want === 'threat' ? 'combat' : want); } }

  // --- the defence ---------------------------------------------------------------------------------------------------------------
  hurt(id, n, pos, big = false) {
    const C = this.cities[id], g = this.g; if (!C || C.fallen || this.ended) return; const was = C.hp; C.hp = Math.max(0, C.hp - n); if (id === this.here) { g.state.hurtCity = 1; if (pos) { g.fx.explosion(pos, big ? 5 : n > 1 ? 1.6 : .9); g.sfx(big ? 'bigboom' : 'boom', pos, 1.2); this.scar(id, pos, big ? 2.4 : 1); g.play2('cityhit', big ? 'bigboom' : 'boom', big ? .8 : .3); } }
    for (const k of [60, 30]) if (was > k && C.hp <= k) g.say(H, k === 60 ? `${C.name} is hurting. ${Math.round(C.hp)} percent.` : `${C.name} cannot take much more, Comet.`); if (C.hp <= 0) this.fall(C);
  }
  // A bomber on a straight run; what it lets go falls slowly enough to be shot.
  bomb(u, goal, alt, speed, onBomb) { const g = this.g; u.f.fuel *= .5; u.brain = new Bomber(u, g, { goal, alt, speed, onDrop: q => { const b = g.spawn('bomb', q.pos.x, q.pos.y - 9, q.pos.z, 0, 0); b.vel.copy(q.vel).multiplyScalar(.55); b.brain = { act: dt => { b.vel.multiplyScalar(Math.exp(-dt * .35)); b.vel.y += (-78 - b.vel.y) * dt * .8; b.pos.addScaledVector(b.vel, dt); } }; b.spin = .6; g.say(H, 'Bomb is away! Shoot the bomb!'); g.play2('alarm', 'warn', .8); onBomb(b); } }); }
  // Launchers stand where a jet can see them and shoot: parks, yards, wide squares, not the bottom of a street. Of twelve ways
  // in, at a dive of eleven degrees, most have to be open; the first place with ten is taken, or the best within 1.6 km.
  land(x, z) {
    const w = this.g.world; let b = null, best = 6; for (let r = 0; r < 1600; r += 70) for (let a = r; a < 6.28 + r; a += r ? 110 / r : 7) { const X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r, h = w.ground(X, Z); if (h <= 2 || w.roof(X, Z) - h > 1) continue; let n = 0; for (let i = 0; i < 12; i++) { const c = Math.cos(i * .5236), s = Math.sin(i * .5236); let ok = 1; for (let d = 18; d < 420; d *= 1.35) if (w.roof(X + c * d, Z + s * d) > h + 3 + d * .19) { ok = 0; break; } n += ok; } if (n > best) { best = n; (b ||= new Vector3()).set(X, h, Z); if (n >= 10) return b; } }
    return b || super.land(x, z);
  }
  harm(n, pos) { this.hurt(this.here, n, pos, n > 9); }
  strike(e, u, n) { const g = this.g; this.through(u); v1.copy(u.pos); g.weapons.h.onKill(u, null, 'strike', u.pos); u.hp = 0; u.alive = false; u.gone = true; this.hurt(e.city, n, v1); }
  scar(id, pos, size) { const s = { x: pos.x, y: pos.y, z: pos.z, size }, A = this.cities[id].scars; A.push(s); if (A.length > 8) A.shift(); if (id === this.here) { const G = this.g.scars; G.push(s); if (G.length > 9) G.shift(); } }
  fall(C) {
    const g = this.g; C.fallen = true; C.hp = 0; g.play2('lose', 'bigboom', .6); for (let i = this.events.length - 1; i >= 0; i--) if (this.events[i].city === C.id) this.drop(this.events[i]); g.say(H, `We have lost ${C.name}. The people are safe below ground. The city is not.`); let n = 0; for (const id of CITIES) if (this.cities[id].fallen) n++;
    if (n >= 2) this.after(3.5, () => this.finish(`${NAMES[CITIES.filter(i => this.cities[i].fallen)[0]]} and ${NAMES[CITIES.filter(i => this.cities[i].fallen)[1]]} have fallen.`)); else { this.next = Math.max(this.next, 14); this.after(6, () => g.say(H, 'One more and there is nothing left to defend. Do not let it happen twice.')); }
  }
  // Decides when and where they hit next. Later on two places at once: then it is the player who decides.
  direct(dt) {
    const g = this.g; if (g.over && g.over !== 'lose') return; for (let i = this.events.length - 1; i >= 0; i--) this.run(this.events[i], dt); if (this.ended) return;
    if (this.events.length === 0 || this.second > 0) { if ((this.second = (this.second || 0) - (this.events.length ? dt : 0)) <= 0 && this.events.length === 1 && this.pair) { this.pair = false; this.open(true); } if (!this.events.length && (this.next -= dt) <= 0 && !this.slip) { this.wave++; this.open(false); this.pair = this.wave >= 5 && (this.wave % 2 === 1 || this.wave > 11) && this.standing() > 1; this.second = this.pair ? 5 : 0; this.next = 12; } }
  }
  standing() { let n = 0; for (const id of CITIES) if (!this.cities[id].fallen) n++; return n; }
  open(other) {
    const g = this.g, W = this.wave, rnd = g.rnd, busy = id => this.events.some(e => e.city === id), free = CITIES.filter(id => !this.cities[id].fallen && !busy(id)); if (!free.length) return; const home = this.here || this.last || this.o.city; let id;
    if (!other && (W <= 2 || rnd() < .3) && free.includes(home)) id = home; else { const far = free.filter(q => q !== home && q !== this.last); id = (far.length ? far : free)[Math.floor(rnd() * (far.length || free.length))]; }
    const here = k => { const m = ATTACKS[k].model, M = g.models; return !m || !M?.has || M.has(m); }, pool = W <= ORDER.length && !other && !this.o.run && here(ORDER[W - 1]) ? [ORDER[W - 1]] : Object.keys(ATTACKS).filter(k => k !== this.lastKind && W >= ATTACKS[k].from && here(k)), kind = this.o.kind || pool[Math.floor(rnd() * pool.length)], A = ATTACKS[kind];
    const list = SITES[id].filter(s => (!A.needs || s[5].includes(A.needs)) && this.lastSite !== s[0]), p = g.player.pos, c = g.world.regions[id]; let s = list[Math.floor(rnd() * list.length)]; if (W === 1) s = list.slice().sort((a, b) => Math.hypot(c.x + a[2] - p.x, c.z + a[3] - p.z) - Math.hypot(c.x + b[2] - p.x, c.z + b[3] - p.z)).find(q => Math.hypot(c.x + q[2] - p.x, c.z + q[3] - p.z) > 1200) || s; if (this.o.site) s = SITES[id].find(q => q[0] === this.o.site) || s;
    const q = this.region(id, s[2], s[3]), total = Math.round(A.secs * Math.max(.62, 1 - W * .018) + (A.more?.(W) || 0) + (id === home ? 0 : 42)), e = { kind, A, city: id, site: s[0], name: s[1], x: q.x, z: q.z, y: 0, h: s[4], wave: W, total, left: total, str: 1, live: false, met: false, d: {}, at: new Vector3(q.x, s[4], q.z), mark: new Vector3(q.x, s[4] + 60, q.z), label: A.name, done: 0, of: 0, t: 0, id: 'ev' + (this.evn = (this.evn || 0) + 1), next: 0 };
    this.lastKind = kind; this.lastSite = s[0]; if (!other) this.last = id; this.events.push(e); this.alarm(e, other); return e;
  }
  alarm(e, other) {
    const g = this.g; g.play2('alarm', 'warn', .8); g.say(H, other ? `And a second one! ${cap(A(e.A.name))} at ${e.name}, ${NAMES[e.city]}. You cannot be in both, Comet. Choose.` : `${e.city === this.here ? '' : NAMES[e.city] + '! '}${e.A.say[Math.floor(g.rnd() * e.A.say.length)].replace('$', e.name)}`);
    if (!other || !this.course) this.course = other ? this.course : e.city; if (!this.toldMap && this.events.length > 1) { this.toldMap = true; this.after(7, () => g.say(M, 'Open the map if you want to change course. I will not tell anyone which one you left.')); } this.focus();
  }
  // The attack the player is flying to: the one on the chosen course, or the one here.
  focus() { let b = null; for (const e of this.events) { const s = (e.city === this.course ? 4 : 0) + (e.city === this.here && !this.course ? 5 : 0) + (e.city === this.here ? 1 : 0) + 1 - e.left / e.total; if (!b || s > b.score) { b = e; b.score = s; } } this.fight = b; return b; }
  steer(id) { if (!CITIES.includes(id)) return; const g = this.g; this.course = id; this.closeGate(); g.sound.play('ui', { gain: .6 }); this.focus(); if (id !== this.here) this.openGate(id); }
  run(e, dt) {
    const g = this.g, p = g.player; e.t += dt; const near = e.city === this.here && this.ready && !this.slip, d = near ? Math.hypot(p.pos.x - e.x, p.pos.z - e.z) : 1e9; if (!e.y && near) { e.y = Math.max(0, g.world.ground(e.x, e.z)); e.at.y = e.y + e.h; e.mark.y = e.at.y + 60; }
    if (!e.live && near && d < 17000 && e.y >= 0) { e.live = true; e.before = g.units.length; if (!e.met) { e.met = true; g.nova.give(.15); } e.A.start(this, e, g); }
    if (e.live && !near) this.sleep(e); this.beacon(e, d, near);
    // while it goes on, the place burns; a longer clock does not cost the city more
    if (!(e.A.own && e.live)) e.left -= dt; const C = this.cities[e.city]; if ((e.next -= dt) <= 0) { e.next = 4.5; const n = (.4 + .055 * this.wave) * e.str * (e.A.own ? .7 : 1) * Math.min(1, 150 / e.total);  if (near) { v2.set(e.x + (g.rnd() - .5) * 170, 0, e.z + (g.rnd() - .5) * 170); v2.y = Math.max(g.world.roof(v2.x, v2.z), 0) + 4; this.hurt(e.city, n, v2); } else this.hurt(e.city, n, null); if (C.fallen || !this.events.includes(e)) return; }
    if (e.live && e.A.step(this, e, g, dt) === true) return this.beaten(e); for (const s of [60, 30]) if (e.left < s && !(e.told <= s) && e.total > s + 20) { e.told = s; if (e === this.fight) g.say(H, s === 60 ? `One minute, Comet. ${cap(e.name)} will not hold.` : 'Thirty seconds!'); }
    if (e.left <= 0 && this.events.includes(e)) this.lost(e);
    if (e === this.fight && e.live && !this.ended) { this.clock(e.A.clock ? e.A.clock(e) : `Save ${e.name}`, e.total, Math.max(0, e.left)); g.objective(e.A.title, e.A.detail?.(e) || cap(e.name), e.done, e.of); }
  }
  // The player has gone: remember how much of it is left, and take the machines off the board.
  sleep(e) { e.live = false; e.A.stop?.(this, e, this.g); this.clear(); this.noClock(); }
  clear() { for (const s of this.swarms) { s.gone = true; s.guns = 0; } for (const u of this.g.units) if (u.team === 1) { u.alive = false; u.gone = true; } this.swarms.length = 0; this.beamsOff(); }
  end() { for (const e of this.events) this.drop(e, true); this.beamsOff(); }
  quit() { this.end(); this.lights.off(); if (this.slip) { for (const o of this.orbs) this.g.fx.coreOff?.(o.id, false); this.slip = null; this.g.fx.novaOn?.(false); } }
  beamsOff() { const f = this.g.fx; for (const i of ['rail', 'siphon0', 'siphon1', 'siphon2', 'heart']) f.beamOff?.(i); }
  drop(e, silent) { const i = this.events.indexOf(e); if (i >= 0) this.events.splice(i, 1); this.g.fx.beamOff?.('beacon' + e.id); if (e.live) { e.A.stop?.(this, e, this.g); this.beamsOff(); if (!silent) this.retire(); } e.live = false; this.noClock(); if (this.course === e.city) this.course = null; if (this.fight === e) this.fight = null; this.focus(); if (this.gateway && !this.o.peace && this.fight?.city !== this.gateway.to) this.closeGate(); this.words(); }
  retire() { for (const u of this.g.units) if (u.team === 1 && u.alive && !u.away && !u.f && !u.k.small && (u.k.ship || u.k.ground || u.k.big)) { u.hp = 0; u.alive = false; u.falling = u.k.ground ? 0 : 20; u.tilt ||= { x: 0, z: 0, s: 1 }; } super.retire(); }
  beaten(e) {
    const g = this.g, k = clamp(e.left / e.total, 0, 1), pts = Math.round((900 + 220 * this.wave) * (.6 + .8 * k)), C = this.cities[e.city]; this.saved++; g.score += pts; C.hp = Math.min(100, C.hp + Math.max(3, 9 - this.wave * .4)); this.drop(e); this.next = this.events.length ? 4 : 11; g.refill(.35); g.sound.play('win', { gain: .6 }); g.world.relight?.(e.at, 5); g.nova.give(.25);
    this.bonus('saved', `${cap(e.name)} is safe`, pts, true); g.say(H, e.A.won[Math.floor(g.rnd() * e.A.won.length)].replace('$', cap(e.name))); this.keep(); if (this.events.length) this.after(3, () => this.events[0] && g.say(H, `${cap(this.events[0].name)} is still burning. Go!`)); else if (this.wave === 2) this.after(5, () => g.say(H, 'Next one could be anywhere. When it is another city, a ring opens ahead of you. Fly through it.'));
  }
  lost(e) { const g = this.g; v2.copy(e.at); const big = (e.A.blow || 26) + this.wave * .8; if (e.city === this.here) { g.impact('large', null); g.fx.flash(e.at, 200); } e.A.fire?.(this, e, g); this.hurt(e.city, big, e.city === this.here ? v2 : null, true); if (!this.events.includes(e)) return; g.say(H, `${cap(e.name)} is gone. ${NAMES[e.city]} is at ${Math.round(this.cities[e.city].hp)} percent.`); this.drop(e); this.next = this.events.length ? 4 : 12; this.keep(); }
  // A column of red light that reaches the clouds, and smoke at its foot. Seen from the next city's edge.
  beacon(e, d, near) {
    const g = this.g, P = g.player.pos; if (e.kind === 'siphon' && e.live && d < 6000) { g.fx.beamOff?.('beacon' + e.id); return; } const D = Math.hypot(P.x - e.x, P.z - e.z), fade = clamp((D - 900) / 2500, 0, 1); if (fade <= 0) { g.fx.beamOff?.('beacon' + e.id); return; } const y = e.at.y; v1.set(e.x, y, e.z); v3.set(e.x, y + 9000, e.z);
    g.fx.beam('beacon' + e.id, v1, v3, BEAM(clamp(D * .0016, 9, 90), (.35 + .25 * Math.sin(this.t * 4)) * fade)); if (near && d < 15000 && (e.puff = (e.puff || 0) - 1 / 60) <= 0) { e.puff = .22; v1.set(e.x + (g.rnd() - .5) * 30, y * .6, e.z + (g.rnd() - .5) * 30); v3.set(7, 26, 3); g.fx.smoke(v1, v3, 26, .85); }
  }
  // Money, rank and the state of the defence survive a closed window.
  keep() { this.g.emit('roamkeep', { wave: this.wave, saved: this.saved, lives: this.lives, score: Math.round(this.g.score), time: this.runTime, cities: Object.fromEntries(CITIES.map(i => [i, Math.round(this.cities[i].hp)])) }); }
  finish(why) {
    if (this.ended) return; const g = this.g, s = g.stats; this.end(); this.events.length = 0; this.ended = true; this.closeGate(); this.noClock(); if (this.slip) this.out(); g.over = 'lose'; g.told = true; g.setSlow('end', 0); g.mus('off'); const score = Math.round(g.score);
    g.emit('roamover', { mode: this.o.mode, why, score, wave: this.wave, saved: this.saved, time: this.runTime, kills: s.kills, accuracy: s.fired ? s.hit / s.fired : 0, lows: { ...this.lows }, combo: s.best, jet: g.jet?.id, cities: CITIES.map(i => ({ id: i, name: NAMES[i], hp: Math.round(this.cities[i].hp) })), money: moneyFor(Math.max(0, score - this.paid), this.saved) });
  }
  // A lost jet is not the end of the defence: another one is already in the air. Called by the game a moment after a crash.
  again() {
    const g = this.g; if (this.ended) return true; if (this.defend() && --this.lives < 0) { this.lives = 0; this.finish('No aircraft left.'); return true; } const e = this.fight?.city === this.here ? this.fight : null, id = this.here || this.last || this.o.city, live = this.events.find(q => q.live); this.slip = null; this.closeGate(); this.race = null; this.gates = []; this.gate = 0;
    g.over = null; g.rig.cine = null; g.told = false; g.auto = 0; g.setSlow('end', 0); g.combo = 1; g.comboT = 0; g.song = ''; g.refill(1); if (e) { const a = Math.atan2(g.player.pos.x - e.x, g.player.pos.z - e.z), x = e.x + Math.sin(a) * 4600, z = e.z + Math.cos(a) * 4600; let y = 500; for (let i = 1; i < 8; i++) y = Math.max(y, g.world.roof(x - Math.sin(a) * i * 300, z - Math.cos(a) * i * 300) + 160); g.place(x, Math.max(y, 700), z, Math.atan2(-Math.sin(a), Math.cos(a)), 270); } else this.pose(id);
    this.song = ''; if (live && !e) live.live = live.live; g.say(H, this.defend() ? this.lives ? `You are in the reserve jet. ${this.lives} left.` : 'That is the last jet we have, Comet.' : 'Another jet, same pilot. The city did not even notice.'); g.settle(); return true;
  }

  // --- from city to city: the slipstream ----------------------------------------------------------------------------------------------
  // The ring opens four kilometres ahead, in the direction of the other city. Through it, the jet rides a corridor at 2,800 metres a second.
  openGate(to) {
    const g = this.g, p = g.player, c = g.world.regions[to]; let a = Math.atan2(c.x - p.pos.x, -(c.z - p.pos.z)); const h = p.f.heading, off = Math.atan2(Math.sin(a - h), Math.cos(a - h)); a = h + clamp(off, -1.1, 1.1); const D = 3600 + 900 * Math.abs(off), x = p.pos.x + Math.sin(a) * D, z = p.pos.z - Math.cos(a) * D; let y = 380;
    for (let i = 1; i < 26; i++) y = Math.max(y, g.world.roof(p.pos.x + Math.sin(a) * i * 260, p.pos.z - Math.cos(a) * i * 260) + 190); const G = this.gateway = { x, y: Math.min(y, 2400), z, a, to, t: 0, pos: new Vector3(x, Math.min(y, 2400), z), side: 0 }; g.world.travel(this.here || g.world.slot?.[0], to); return G;
  }
  closeGate() { this.gateway = null; }
  gateStep(dt) {
    const g = this.g, p = g.player, G = this.gateway, want = this.fight && this.fight.city !== this.here && !this.cities[this.fight.city].fallen ? this.fight.city : this.course && this.course !== this.here ? this.course : null;
    if (!G) { if (want && p.alive && !g.over) this.openGate(want); else if (!want && !this.here && !this.events.length && p.alive) { let b = null, s = -9; for (const id of CITIES) { const c = g.world.regions[id]; v1.set(c.x - p.pos.x, 0, c.z - p.pos.z).normalize(); const k = v1.x * p.fwd.x + v1.z * p.fwd.z; if (k > s) { s = k; b = id; } } if (b) this.openGate(b); } return; }
    G.t += dt; const nx = Math.sin(G.a), nz = -Math.cos(G.a), d = (p.pos.x - G.x) * nx + (p.pos.z - G.z) * nz, r = Math.hypot(p.pos.x - G.x, p.pos.y - G.y, p.pos.z - G.z); if (r < 330 && G.side < 0 && d >= 0 || r < 150) { this.ride(G.to); return; } G.side = d; if (d > 500 || r > 8500 || want && want !== G.to) { this.closeGate(); }
  }
  ride(to) {
    const g = this.g, p = g.player, w = g.world, c = w.regions[to], from = this.here || this.skyWas || 'sydney', e = this.events.find(q => q.city === to), tx = e ? e.x : c.x, tz = e ? e.z : c.z; let ax = p.pos.x - tx, az = p.pos.z - tz; const L0 = Math.hypot(ax, az); ax /= L0; az /= L0; const back = 7600, ex = tx + ax * back, ez = tz + az * back;
    this.closeGate(); const live = this.events.find(q => q.live); if (live) this.sleep(live); else this.clear(); g.world.travel(from, to); const n = 360, S = this.slip = { from, to, n, x: new Float32Array(n + 1), y: new Float32Array(n + 1), z: new Float32Array(n + 1), s: new Float32Array(n + 1), i: 0, d: 0, v: p.f.tas, k: 0, ox: 0, oy: 0, vx: 0, vy: 0, L: 0, t: 0, got: 0, of: 0, warm: 0, orb: 0 };
    const h = p.f.heading, K = L0 * .3, x1 = p.pos.x + Math.sin(h) * K, z1 = p.pos.z - Math.cos(h) * K, x2 = ex + ax * K, z2 = ez + az * K; for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t, a = u * u * u, b = 3 * u * u * t, q = 3 * u * t * t, r = t * t * t; S.x[i] = a * p.pos.x + b * x1 + q * x2 + r * ex; S.z[i] = a * p.pos.z + b * z1 + q * z2 + r * ez; S.y[i] = 330; if (i) S.s[i] = S.s[i - 1] + Math.hypot(S.x[i] - S.x[i - 1], S.z[i] - S.z[i - 1]); } S.L = S.s[n];
    // low over the sea, up over the mountains: the highest ground nearby, then smoothed so that it feels like a wave
    const Y = S.y, T = new Float32Array(n + 1); for (let i = 0; i <= n; i++) { let m = 0; for (let j = -6; j <= 6; j++) { const k = clamp(i + j, 0, n); m = Math.max(m, w.ground(S.x[k], S.z[k])); } T[i] = Math.max(330, m + 420); } for (let r = 0; r < 5; r++) { for (let i = 0; i <= n; i++) { let q = 0, m = 0; for (let j = -7; j <= 7; j++) { const k = i + j; if (k < 0 || k > n) continue; q += T[k]; m++; } Y[i] = q / m; } T.set(Y); }
    for (let i = 0; i <= n; i++) { const f = smooth(0, .06, i / n), q = smooth(1, .95, i / n); Y[i] = p.pos.y * (1 - f) + Y[i] * f; Y[i] = Y[i] * q + Math.max(560, Math.min(Y[i], 900)) * (1 - q); }
    // things to catch on the way
    this.orbs.length = 0; let ox = 0, oy = 0; for (let d = S.L * .13; d < S.L * .88; d += 2450) { ox = clamp(ox + (g.rnd() - .5) * 190, -120, 120); oy = clamp(oy + (g.rnd() - .5) * 120, -55, 80); this.orbs.push({ d, ox, oy, pos: new Vector3(), on: true, id: 'orb' + this.orbs.length }); } S.of = this.orbs.length;
    g.auto = 0; g.dash = false; g.selected = null; g.lock = 0; g.tones(); g.fx.novaOn?.(true); g.play2('sonic', 'whoosh', 1); g.shakeBy(1); g.fx.flash(p.pos, 30); if (this.t > (this.toldSlip || -99) + 200) { this.toldSlip = this.t; g.say(M, ['Hold on to your teeth.', 'There goes my lunch.', 'I love this part.'][Math.floor(g.rnd() * 3)]); } this.surf = null;
  }
  // Called by the game in place of the flight model, 120 times a second, while the jet is in the corridor.
  drive(dt) {
    const S = this.slip; if (!S) return false; const g = this.g, p = g.player, f = p.f, I = g.input.s, left = S.L - S.d, okay = g.world.slot?.[0] === S.to || !g.world.slot, top = okay ? 2900 : left < 24000 ? clamp((left - 6000) / 4, 420, 2900) : 2900;
    S.t += dt; const brake = Math.sqrt(330 * 330 + 2 * 620 * Math.max(0, left - 500)), want = Math.min(top, brake); S.v += clamp(want - S.v, -900 * dt, 1000 * dt); S.d += S.v * dt; S.k = clamp(S.d / S.L, 0, 1); while (S.i < S.n - 1 && S.s[S.i + 1] < S.d) S.i++;
    const ix = I.device === 'keys' || I.direct ? clamp((I.roll || 0) + (I.aimX || 0), -1, 1) : clamp(I.aimX || 0, -1, 1), iy = I.device === 'keys' || I.direct ? clamp((I.pitch || 0) + (I.aimY || 0), -1, 1) : clamp(I.aimY || 0, -1, 1), room = smooth(0, 1.2, S.t) * smooth(0, 9000, left); S.vx += (ix * 210 - S.vx) * Math.min(1, dt * 6); S.vy += (iy * 170 - S.vy) * Math.min(1, dt * 6); S.ox = clamp(S.ox + S.vx * dt, -160, 160) * (left < 9000 ? 1 - dt * (1 - room) * 2 : 1); S.oy = clamp(S.oy + S.vy * dt, -75, 120) * (left < 9000 ? 1 - dt * (1 - room) * 2 : 1);
    this.on(S.d, S.ox, S.oy, v1, v2); f.pPos.copy(f.pos); f.pQuat.copy(f.quat); const bank = clamp(-S.vx / 210 * .9, -1.1, 1.1), y = Math.atan2(-v2.x, -v2.z), el = Math.asin(clamp(v2.y, -1, 1)) + S.vy / 1400; f.quat.setFromAxisAngle(UP, y - S.vx / 2600).multiply(q1.setFromAxisAngle(X, el)).multiply(q1.setFromAxisAngle(Z, bank)); f.pos.copy(v1); f.vel.copy(v2).multiplyScalar(S.v); f.axes(); f.acc.set(0, 0, 0);
    f.p = f.q = f.r = 0; f.tas = S.v; f.mach = S.v / 330; f.nz = 1; f.nx = 0; f.alpha = f.beta = 0; f.power = 1; f.wetness = 1; f.buffet = .12; f.ctl.throttle = 1; f.fuel = f.spec.fuel; f.stall = f.overG = 0; f.pilot.stress = f.pilot.black = f.pilot.red = 0; f.vapour.cone = 0; f.ctl.aim.copy(f.fwd); g.aim.copy(f.fwd); g.floor = 0;
    for (const o of this.orbs) if (o.on && o.d < S.d + 8) { o.on = false; const hit = Math.hypot(o.ox - S.ox, o.oy - S.oy) < 48; g.fx.coreOff?.(o.id, hit); if (hit) { S.got++; g.nova.give(.05); g.bump(4); g.score += 40 * g.combo; g.sound.play('ui', { gain: .8, rate: 1 + S.got * .03 }); g.shakeBy(.12); } }
    if (left < 60) this.out(); return true;
  }
  // Position and direction at distance d along the corridor, moved sideways by ox and up by oy.
  on(d, ox, oy, pos, dir) { const S = this.slip; let i = S.i; while (i < S.n - 1 && S.s[i + 1] < d) i++; while (i > 0 && S.s[i] > d) i--; const j = Math.min(i + 1, S.n), k = Math.max(0, i - 1), m = Math.min(S.n, i + 2), t = clamp((d - S.s[i]) / Math.max(1, S.s[j] - S.s[i]), 0, 1); let ax = S.x[j] - S.x[k], ay = S.y[j] - S.y[k], az = S.z[j] - S.z[k]; const bx = S.x[m] - S.x[i], by = S.y[m] - S.y[i], bz = S.z[m] - S.z[i], a = Math.hypot(ax, ay, az) || 1, b = Math.hypot(bx, by, bz) || 1; dir.set(ax / a + (bx / b - ax / a) * t, ay / a + (by / b - ay / a) * t, az / a + (bz / b - az / a) * t).normalize(); const h = Math.hypot(dir.x, dir.z) || 1; pos.set(S.x[i] + (S.x[j] - S.x[i]) * t - dir.z / h * ox, S.y[i] + (S.y[j] - S.y[i]) * t + oy, S.z[i] + (S.z[j] - S.z[i]) * t + dir.x / h * ox); }
  slide(dt) { const S = this.slip, g = this.g; g.transit(S.from, S.to, S.k); for (const o of this.orbs) if (o.on && o.d < S.d + 16000) { this.on(o.d, o.ox, o.oy, o.pos, v2); g.fx.core?.(o.id, o.pos, 'nova'); } }
  out() {
    const S = this.slip, g = this.g, p = g.player, f = p.f; if (!S) return; this.slip = null; for (const o of this.orbs) if (o.on) g.fx.coreOff?.(o.id, false); this.orbs.length = 0; g.fx.novaOn?.(false); g.trans = null; f.vel.copy(f.fwd).multiplyScalar(330); f.tas = 330; f.nCmd = 1; f.psCmd = 0; f.ctl.throttle = .85; f.ctl.burner = false; f.sync(); g.play2('sonic', 'whoosh', .9); g.shakeBy(.8); g.fx.ring(p.pos, 60, 0x80d0ff, .7); g.refill(.6); for (const k in g.racks) g.racks[k] = g.rackMax[k]; p.gun.ammo = g.ammoMax || p.gun.ammo; g.rig.snap = false; this.here = S.to; this.arrive(S.to); this.course = null; this.focus();
    if (S.of > 4 && S.got >= S.of - 1) this.bonus('slip', 'Perfect slipstream', 600, true); if (!this.seen[S.to]) { this.seen[S.to] = 1; if (!this.events.length) this.say_(S.to); }
  }
  say_(id) { this.g.say(M, { sydney: 'Sydney. Smells like salt and coffee from up here.', melbourne: 'Melbourne. Four seasons, all of them today.', sanfrancisco: 'San Francisco. Mind the fog, there is a bridge in it.', newyork: 'New York. Everything between those towers is a street. You can fit. I think.' }[id]); }

  // --- low flying -----------------------------------------------------------------------------------------------------------------------
  // Twenty times a second: how close are the walls left and right, and what is under the belly.
  lowFlying(dt) {
    const g = this.g, p = g.player, P = p.pos, f = p.f, w = g.world, L = this.liveNow; if (f.tas < 110 || P.y > TOP || g.auto > 0 || !this.here) { this.canyon = this.low_ = this.wall = 0; return; } this.bridges(); this.buzz(); this.lowT += dt; if (this.lowT < .05) return; const h = Math.min(.1, this.lowT); this.lowT = 0;
    const V = Math.hypot(p.vel.x, p.vel.z) || 1, rx = -p.vel.z / V, rz = p.vel.x / V; let l = 99, r = 99; for (let i = 0; i < 5; i++) { const d = REACH[i]; if (l > 90 && w.roof(P.x - rx * d, P.z - rz * d) > P.y + 5) l = d; if (r > 90 && w.roof(P.x + rx * d, P.z + rz * d) > P.y + 5) r = d; }
    if (l < 90 && r < 90) { this.canyon += h; this.gap = 0; } else if (this.canyon > 0 && (this.gap = (this.gap || 0) + h) > .35) { const s = this.canyon; this.canyon = 0; if (s > .35) { this.lows.canyon++; this.lows.best = Math.max(this.lows.best, s); this.bonus('canyon', s > 2.4 ? `Street canyon, ${s.toFixed(1)} s` : 'Between the towers', Math.round(150 + 190 * s)); } }
    const near = Math.min(l, r); if (near <= 24) this.wall = Math.min(this.wall || 99, near); else if (this.wall && near > 40) { if (this.canyon > .2 || (this.shave || -9) > this.t - 3) { this.wall = 0; return; } this.shave = this.t; this.lows.close++; this.bonus('close', this.wall <= 14 ? 'Paint scraper' : 'Close shave', this.wall <= 14 ? 260 : 140); this.wall = 0; }
    const under = w.roof(P.x, P.z), agl = P.y - under; if (agl < 34 && f.tas > 150) { this.low_ += h; if (under > w.ground(P.x, P.z) + 8) this.tops = (this.tops || 0) + h; else if (under <= .2) this.wet_ = (this.wet_ || 0) + h; } else if (agl > 48 && this.low_ > 0) { const s = this.low_; this.low_ = 0; if (s > 1.3) { this.lows.low++; this.bonus('low', (this.tops || 0) > s * .5 ? 'Rooftop run' : (this.wet_ || 0) > s * .6 ? 'Wave skimmer' : 'Low pass', Math.round(70 + 75 * Math.min(s, 12))); } this.tops = this.wet_ = 0; }
    if (this.canyon > .3) { L.name = 'Canyon'; L.secs = this.canyon; } else if (this.low_ > 1) { L.name = 'Low'; L.secs = this.low_; } else L.name = ''; if (this.canyon > .3 || this.low_ > .5) g.nova.give(h * .02);
  }
  bridges() { const g = this.g, p = g.player, B = BRIDGES[this.here], c = g.world.regions[this.here]; if (!B || p.pos.y > 400) { for (const b of B || []) this.sides[b.name] = undefined; return; } const x = p.pos.x - c.x, z = p.pos.z - c.z; for (const b of B) { const dx = b.b[0] - b.a[0], dz = b.b[1] - b.a[1], s = dx * (z - b.a[1]) - dz * (x - b.a[0]), was = this.sides[b.name]; this.sides[b.name] = s; if (was === undefined || was * s > 0) continue; const t = ((x - b.a[0]) * dx + (z - b.a[1]) * dz) / (dx * dx + dz * dz); if (t < .02 || t > .98 || p.pos.y > b.top) continue; this.lows.bridge++; g.event('bridge'); this.bonus('bridge', `Under the ${b.name}`, 750); g.emit('sight', { city: this.here, id: 'under-' + b.name }); } }
  buzz() { const g = this.g, P = g.player.pos, c = g.world.regions[this.here]; if ((g.tick & 7) > 1) return; for (const s of SITES[this.here]) { const dx = P.x - c.x - s[2], dz = P.z - c.z - s[3], d2 = dx * dx + dz * dz; if (d2 > 48400 || (this.buzzed[s[0]] ?? -99) > this.t - 75) continue; const top = g.world.ground(s[2] + c.x, s[3] + c.z) + s[4]; if (P.y < top + 80) { this.buzzed[s[0]] = this.t; this.lows.buzz++; this.bonus('buzz', `Buzzed ${s[1]}`, 220); g.emit('sight', { city: this.here, id: s[0] }); } } }
  // One line on the screen, one step on the combo, a little more Nova.
  cheer() { const b = this.bonusNow; return b.kind === 'saved' && b.t < 2.4; }          // "The bridge is safe" has the screen to itself: the radio waits
  slipped(u) { const g = this.g; g.score += 30 * g.combo; g.nova.give(.02); g.sfx('whoosh', u.pos, .7); }          // a pearl went by, close
  bonus(id, name, pts, quiet = false) { const g = this.g, b = this.bonusNow; if (!quiet) { g.bump(6); pts = Math.round(pts * g.combo); g.score += pts; } b.name = name; b.points = pts; b.n = quiet ? 1 : g.combo; b.id++; b.t = 0; b.kind = id; this.view.bonus = b; g.nova.give((quiet ? .05 : .06) * (g.trait === 'cheek' ? 2 : 1)); g.sound.play('upgrade', { gain: .35, rate: 1 + Math.min(10, g.combo) * .05 }); g.stats.feats.length < 200 && id !== 'saved' && (g.stats.lows = (g.stats.lows || 0) + 1); }

  // --- ring races ------------------------------------------------------------------------------------------------------------------------
  raceStep(dt) {
    if (this.defend()) return; const g = this.g, R = this.race, p = g.player; if (this.racePause > 0) { this.racePause -= dt; return; } if (this.fight || !this.here || !this.ready) { if (R) this.raceOff(); else if (this.gates.length) { this.gates = []; this.gate = 0; } return; }
    if (!this.gates.length || this.gatesFor !== this.here) { this.gatesFor = this.here; const L = RACES[this.here].rings; this.gates = L.map((q, i) => { const c = this.region(this.here, q[0], q[1]), a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)]; return { x: c.x, y: q[3] ? q[2] : Math.max(g.world.roof(c.x, c.z), g.world.ground(c.x, c.z)) + q[2], z: c.z, a: Math.atan2(b[0] - a[0], -(b[1] - a[1])), state: 0 }; }); this.gate = 0; this.missed = 0; this.race = null; return; }
    const q = this.gates[this.gate]; if (!q) return; const nx = Math.sin(q.a), nz = -Math.cos(q.a), dx = p.pos.x - q.x, dz = p.pos.z - q.z, d = dx * nx + dz * nz, s = Math.hypot(dx * -nz + dz * nx, p.pos.y - q.y), was = q.was; q.was = d; if (R) { R.time += dt; if (R.time > 240 || !p.alive || Math.hypot(dx, dz) > 6000) return this.raceOff(); }
    if (was !== undefined && was < 0 && d >= 0 && s < 1500) { const ok = s < 78; if (!R) { if (!ok) return; this.race = { time: 0, city: this.here, missed: 0, pen: 0 }; g.say(M, `${RACES[this.here].name}. The clock is running.`); q.state = 1; } else { q.state = ok ? 1 : 2; if (!ok) { this.race.missed++; this.race.pen += 4; this.race.time += 4; } } this.gate++; if (ok) g.gatePassed(q, this.gate); if (this.gate >= this.gates.length) this.raceDone(); }
  }
  raceDone() { const g = this.g, R = this.race, D = RACES[R.city], t = R.time; this.race = null; this.racePause = 7; this.gates = []; this.gate = 0; const medal = t < D.par * .82 ? 'gold' : t < D.par ? 'silver' : t < D.par * 1.3 ? 'bronze' : ''; this.bonus('race', `${D.name}: ${t.toFixed(1)} s${medal ? ', ' + medal : ''}`, medal === 'gold' ? 1500 : medal === 'silver' ? 900 : 500); g.emit('race', { city: R.city, time: t, medal }); g.say(M, medal === 'gold' ? 'Gold. I timed it twice because I did not believe it.' : medal ? 'Not bad at all. There is a faster line, though.' : 'You found all the rings. Now find them quicker.'); }
  raceOff() { this.race = null; this.gates = []; this.gate = 0; this.racePause = 4; }

  // --- for the pilot's eyes ---------------------------------------------------------------------------------------------------------------
  guide() { const g = this.g, e = this.fight, G = this.gateway; if (this.slip) { g.waypoint(null); return; } if (G) { g.waypoint(G.x, G.y, G.z, NAMES[G.to]); return; } if (e && e.city === this.here) { const m = e.mark; g.waypoint(m.x, m.y, m.z, e.label); return; } const q = !this.fight && this.gates[this.gate]; if (q && (this.race || Math.hypot(q.x - g.player.pos.x, q.z - g.player.pos.z) < 14000)) g.waypoint(q.x, q.y, q.z, this.race ? '' : RACES[this.here]?.name || ''); else g.waypoint(null); }
  show(dt) {
    const V = this.view, g = this.g, S = this.slip; g.state.roam = V; this.lights.update(dt, this); V.mode = this.o.mode; V.lives = this.lives; V.wave = this.wave; V.saved = this.saved; V.here = this.here; V.next = this.next; for (const c of V.cities) { const C = this.cities[c.id]; c.hp = C.hp; c.lost = C.fallen; c.here = c.id === this.here; c.alarm = false; for (const e of this.events) if (e.city === c.id) c.alarm = true; }
    V.events.length = this.events.length; for (let i = 0; i < this.events.length; i++) { const e = this.events[i], q = V.events[i] ||= { id: '', kind: '', name: '', city: '', left: 0, total: 1, focus: false, dist: 0, x: 0, z: 0, done: 0, of: 0, live: false }; q.id = e.id; q.kind = e.A.name; q.name = e.name; q.city = e.city; q.left = Math.max(0, e.left); q.total = e.total; q.focus = e === this.fight; q.live = e.live; q.x = e.x; q.z = e.z; q.done = e.done; q.of = e.of; q.dist = Math.hypot(e.x - g.player.pos.x, e.z - g.player.pos.z); }
    this.bonusNow.t += dt; if (S) { const q = this.slipNow; q.to = NAMES[S.to]; q.k = S.k; q.speed = S.v; q.got = S.got; q.of = S.of; V.slip = q; } else V.slip = null; if (this.gateway) { this.gateNow.to = NAMES[this.gateway.to]; this.gateNow.dist = this.gateway.pos.distanceTo(g.player.pos); V.gate = this.gateNow; } else V.gate = null; V.live = this.liveNow.name && !S ? this.liveNow : null;
    if (this.race) { const q = this.raceNow, D = RACES[this.race.city]; q.name = D.name; q.time = this.race.time; q.i = this.gate; q.n = this.gates.length; q.par = D.par; V.race = q; } else V.race = null;
  }
}
const REACH = [13, 20, 30, 44, 62], X = new Vector3(1, 0, 0), Z = new Vector3(0, 0, 1), beam_ = { radius: 10, color: 0xff2a10, power: .5 }, BEAM = (r, p) => { beam_.radius = r; beam_.power = p; return beam_; }, cap = s => s[0].toUpperCase() + s.slice(1), A = s => /s$/.test(s) ? s.toLowerCase() : /^[aeiou]/i.test(s) ? 'an ' + s.toLowerCase() : 'a ' + s.toLowerCase();
