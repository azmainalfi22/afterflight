// Arcade: the quick game. No briefing, no map: waves that never end, each a little harder, a boss every fifth, three jets, one score.
// It stands where the campaign stands (game.campaign), like Roam, and uses the same tools. What it adds: a plan of waves made from one
// number (so that a daily flight is the same for everybody), things to pick up, a choice of upgrades (two that belong together merge, merge.js), and another go within a second.
//
//   await game.arcade({ seed, city, jet, levels, daily, twist })     game.on('pick', { wave, cards })  then game.quick.take(id)
//   game.on('arcadeover', summary), game.on('order', order)   game.state.arcade: what the overlay (ui/arcadehud.js) draws
import { Vector3 } from 'three';
import { Campaign } from './campaign.js';
import { Bomber } from './enemies.js';
import { Serpent } from './serpent.js';
import { Hive } from './swarm.js';
import { Show } from './show.js';
import { BODY } from './swarm.js';
import { Manta, Stage } from './manta.js';
import { Stunts } from './stunts.js';
import { MERGE, Merged, ripe, leads } from './merge.js';
import { RACES, CITIES, NAMES, BRIDGES } from './places.js';
import { JETS } from './jets.js';
import { check } from './orders.js';
import { TWIST, twistOf, rule } from './twists.js';
import { store } from '../ui/store.js';
import { PAINT } from './paints.js';

const H = 'HALE', M = 'MAGPIE', v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), clamp = (v, a, b) => v < a ? a : v > b ? b : v, D = Math.PI / 180, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const SKY = ['morning', 'evening', 'dusk', 'newyork', 'melbourne', 'sydney'], SECTOR = 5, FAR = 4500, CROWD = 44, STUNT = .6;       // the sky of each sector; what a stunt pays here, of what it pays in free roam; nobody needs a wall round the city: the farther out, the more the enemies lead back to it (pull)
export const LIVES = 3, dice = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// The same flight for everybody on one day, wherever they are: city, jet, waves, upgrades, and the one rule that is different (twists.js).
export const today = (d = new Date()) => { const n = Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / 864e5); return { day: n, seed: 7919 * n + 17, city: CITIES[n % 4], jet: JETS[n * 5 % JETS.length].id, twist: twistOf(n) }; };

// Upgrades for the length of one flight. text: what each level adds.
export const CARDS = [
  { id: 'power', name: 'Heavier rounds', text: ['Every shot hits a quarter harder', 'Another quarter', 'And one more'] },
  { id: 'rate', name: 'Faster gun', text: ['The gun fires a fifth faster', 'Faster still', 'One long roar'] },
  { id: 'sides', name: 'Wing guns', text: ['A second gun under the wings', 'Two of them, one on each side', 'Three guns in front of you'] },
  { id: 'storm', name: 'Chain lightning', text: ['What you shoot sends lightning to the next one', 'It jumps to two more', 'It jumps to three more, and harder'] },
  { id: 'blast', name: 'Bigger blasts', text: ['Drones that burst take more of the others with them', 'Wider still', 'A whole flock in one go'] },
  { id: 'rack', name: 'Hunter missiles', text: ['A missile leaves by itself every 8 seconds', 'Every 6 seconds', 'Every 4 seconds'] },
  { id: 'mate', name: 'Wingman', text: ['Magpie flies at your side', 'Magpie shoots twice as hard'] },
  { id: 'shield', name: 'Deeper shield', text: ['Half as much shield again', 'Twice what you had', 'A wall of light'] },
  { id: 'mend', name: 'Field repair', text: ['Every cleared wave mends a quarter of the hull', 'It mends half of it'] },
  { id: 'nova', name: 'Nova dynamo', text: ['The Nova drive fills a third faster', 'Two thirds faster', 'Twice as fast'] },
  { id: 'chain', name: 'Long memory', text: ['Your chain lasts half as long again', 'It lasts twice as long'] },
  { id: 'magnet', name: 'Magnet', text: ['Power-ups come to you from twice as far', 'From three times as far'] },
  { id: 'roll', name: 'Quick feet', text: ['Dodge again after half the time'] },
  { id: 'ram', name: 'Ram plate', text: ['Fly straight through drones: they break, you do not'] },
  { id: 'life', name: 'Reserve jet', text: ['One more jet, ready to go', 'And another one'] },
];
export const CARD = { ...Object.fromEntries(CARDS.map(c => [c.id, c])), ...MERGE };
// What lies in the sky after a good shot: [kind, how often, name]
const LOOT = [['double', 3], ['rapid', 3], ['shock', 2.4], ['nova', 2], ['missiles', 1.2], ['repair', 1]], SECS = { double: 14, rapid: 12 }, CALL = { double: 'Double points', rapid: 'Rapid fire', shock: 'Shockwave', repair: 'Repaired', missiles: 'Missiles', nova: 'Nova', life: 'One more jet' };

// How many waves of heat each difficulty is ahead of the first wave, and what its points are worth.
export const START = [2, 4, 6], WORTH = [1, 1.5, 2];

export class Arcade extends Campaign {
  constructor(g) {
    super(g); this.merged = new Merged(this); this.pops = Array.from({ length: 10 }, () => ({ on: false, pos: new Vector3(), text: '', n: 0, hop: 0, big: false, t: 9, x: 0, y: 0 })); this.free = this.arcade = true; this.fight = { name: '' }; this.spot = new Vector3(); this.level = { hurt: .5, max: -1, gap: 1.6, guard: .5, snap: .04, turn: 5.2, calm: .45, hunt: 17 }; this.leg = { id: 'arcade', level: 0, kind: 'roam', region: 'sydney', par: 300, storm: false, phases: [{ id: 'arcade', title: 'Arcade' }] };
    this.view = { on: true, score: 0, best: 0, lives: 0, wave: 0, title: '', sub: '', id: 0, boss: false, double: 0, rapid: 0, safe: 0, over: false, foe: '', bar: { name: '', hp: 1 }, pops: this.pops, cores: Array.from({ length: 6 }, () => ({ on: false, x: 0, y: 0, text: '', kind: '' })) };
  }
  get omen() { return null; }
  region(n, x, z) { return this.g.world.place(n, x, z); }
  get sector() { return Math.floor((Math.max(1, this.wave) - 1) / SECTOR); }
  // What the rest of the game asks for: points, time a chain lasts, how long to wait after a crash.
  get hard() { return this.o?.daily ? 1 : this.o?.beat?.hard ?? clamp(store.settings.difficulty ?? 1, 0, 2); }
  get times() { return (this.double > 0 ? 2 : 1) * (this.twist === 'glass' ? 3 : 1) * WORTH[this.hard]; }
  get patience() { return 1 + .5 * (this.got?.chain || 0); }
  get ramming() { return this.got?.ram ? 0 : 1; }          // how much of a drone's weight is felt when flying through it
  get nimble() { return this.got?.roll ? .5 : 1; }
  get shelter() { return this.safe > 0; }
  get rule() { return rule(this.twist); }
  downtime = 1.5;
  get novaTime() { return this.got?.sun ? 11 : 6; }

  begin(o) {
    const g = this.g; this.view.over = false; g.state.note.left = 0; this.o = o; this.dice = dice(o.seed); this.luck = dice(o.seed + 1); this.i = this.p = this.gate = this.missed = 0; this.t = this.runTime = 0; const K = this.twist = TWIST[o.twist] ? o.twist : ''; this.waits.length = 0; this.swarms.length = 0; this.gates = []; this.data = { m: 0 }; this.off = false; this.clocks = null;
    this.wave = 0; this.show = null; this.shown = 0; this.lives = K === 'glass' ? 0 : LIVES - 1; this.ended = false; this.rest = 2.2; this.on = false; this.got = {}; this.merged.reset(); this.double = this.rapid = this.safe = 0; this.drops = 0; this.nextLife = K === 'glass' ? Infinity : 5e4; this.hot = 0; this.auto = 6; this.boss = null; this.offer = null; this.want = false; this.warp = null; this.tune = ''; this.beaten = false; for (const q of this.pops) q.on = false; this.view.goal = !!o.beat; this.best = o.beat ? o.beat.score : o.daily ? store.progress.arcade.daily?.day === o.daily ? store.progress.arcade.daily.score : 0 : store.progress.arcade.best[0]?.score || 0;
    this.tally = { kills: 0, drones: 0, fighters: 0, bombers: 0, wraiths: 0, meteors: 0, boss: 0, shows: 0, bonus: 0, merged: 0, mantas: 0, pearls: 0, slips: 0, cores: 0, clean: 0, fast: 0, perfect: 0, nova: 0, chain: 1, wave: 0, score: 0, stunts: 0, streets: 0, bridges: 0 }; (this.stunts ||= new Stunts(g, (id, name, pts, short) => this.stunt(id, short, pts))).reset(); this.paid = []; this.gave = []; this.look = Math.floor(this.dice() * 3); if (K === 'storm') { this.got.thunder = 1; this.look = SKY.indexOf('melbourne'); } if (K === 'loaded') { const L = CARDS.filter(c => !['life', 'mate', 'mend'].includes(c.id)); for (let i = 0; i < 5; i++) this.got[L.splice(Math.floor(this.dice() * L.length), 1)[0].id] = 1; } this.rate0 = g.player.gun.t.rate; this.leg.region = o.city; this.city = null;
    const [a, b] = RACES[o.city].rings, L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, c = this.region(o.city, a[0] - dx * 2300, a[1] - dz * 2300), q = this.region(o.city, 0, 0); this.mid = { x: q.x, z: q.z }; g.place(c.x, Math.max(560, g.world.roof(c.x, c.z) + 300), c.z, Math.atan2(dx, -dz), 270);
    g.world.setMood(this.sky = SKY[this.look % SKY.length]); this.leg.storm = this.sky === 'melbourne'; g.dash = false; g.wp.on = false; g.trans = null; g.director.max = 2; this.title(o.beat ? `Beat ${o.beat.score.toLocaleString('en')}` : K ? TWIST[K].name : o.daily ? 'Daily flight' : 'Arcade', K ? TWIST[K].text : NAMES[o.city]); this.words(); this.fitted();
  }
  enter() {} next_() {} onward() {} travelled() {} leave() {} cheer() { return false; }
  quit() { this.beams?.(); }

  // --- every frame -----------------------------------------------------------------------------------------------------------
  update(dt) {
    const g = this.g, p = g.player; this.t += dt; if (this.ended) return; this.runTime += dt; if (this.offer && (this.held += dt) > .4) this.take(this.offer[0].id);          // nobody shows the cards: the first one it is
    for (let i = this.waits.length - 1; i >= 0; i--) { const w = this.waits[i]; if ((w.t -= dt) <= 0) { this.waits.splice(i, 1); w.fn(); } }
    for (let i = this.swarms.length - 1; i >= 0; i--) { const s = this.swarms[i]; s.clock = (s.clock || 0) + dt; if (s.clock > .024) { s.think(s.clock); s.clock = 0; } if (s.t > 3 && !s.left) this.swarms.splice(i, 1); }
    if (this.off && (g.tick & 31) < 2) this.sweep(); this.weather(dt);
    for (const k in SECS) if (this[k] > 0 && (this[k] -= dt) <= 0) { this[k] = 0; if (k === 'rapid') this.fitted(); } this.safe = Math.max(0, this.safe - dt);
    const T = this.tally; T.perfect = g.stats.perfect || 0; T.nova = g.stats.novas || 0; T.chain = g.stats.best || 1; T.wave = this.wave; T.score = g.score; if ((this.ask = (this.ask || 0) - dt) <= 0) { this.ask = .4; const O = check(T); if (O) { this.paid.push(O); g.emit('order', O); g.note(`Order done  +${O.pay}`, 2.2, true); g.sound.play('upgrade', { gain: .6 }); } }
    if (g.score >= this.nextLife) { this.nextLife = this.nextLife * 2 + 5e4; this.bonusJet(); } if (this.best && !this.beaten && g.score > this.best) { this.beaten = true; g.note(this.o.beat ? 'You beat it!' : 'New best!', 2.4, true); g.sound.play('medal', { gain: .7 }); }
    if (!p.alive || g.over) return; this.stunts.step(dt, this.o.city); if (this.stunts.on && g.comboT > 0) g.comboT = Math.max(g.comboT, 1.5); this.hunters(dt); this.merged.step(dt); if (this.on) this.fighting(dt); else if (!this.offer && (this.rest -= dt) <= 0) this.next();
  }
  // Each sector has its own light; the change takes a few seconds, while the fight goes on.
  weather(dt) { const W = this.warp; if (!W) return; W.t = Math.min(1, W.t + dt / 9); if (W.t - W.k > .02 || W.t >= 1) { W.k = W.t; const q = W.t * W.t * (3 - 2 * W.t); this.g.world.setMood(W.from, W.to, q); this.leg.storm = (q > .5 ? W.to : W.from) === 'melbourne'; } if (W.t >= 1) { this.sky = W.to; this.warp = null; this.g.world.setMood(this.sky); } }

  // --- waves -------------------------------------------------------------------------------------------------------------------
  // A point ahead of the jet, and which way something there has to fly to meet it. wide: how far to the sides, 1 is all round the nose.
  // The skyline is where the fight belongs. How much everything leans towards the city: 0 above it, 1 from FAR metres on. The heading there is left in `home`.
  pull() { const p = this.g.player.pos, x = this.mid.x - p.x, z = this.mid.z - p.z, k = clamp((Math.hypot(x, z) - 1200) / (FAR - 1200), 0, 1); this.home = Math.atan2(x, -z); return k * k * (3 - 2 * k); }
  // Those who fly ahead of the player bend their way back to the city as well, and whoever follows them comes along.
  lean(F) { const k = this.pull(); if (k > .2) { const l = Math.hypot(F.x, F.z), y = F.y; F.x += Math.sin(this.home) * k * .75 * l; F.z -= Math.cos(this.home) * k * .75 * l; const m = Math.hypot(F.x, F.z); if (m > .2 * l) { F.x *= l / m; F.z *= l / m; } F.y = y; } }
  ahead(d, wide = .7, up = 0) {
    const g = this.g, p = g.player, k = this.pull(), most = Math.PI - (Math.PI - .4) * k, a = this.home + clamp(wrap(p.f.heading + (this.dice() - .5) * 2 * wide - this.home), -most, most);
    const X = p.pos.x + Math.sin(a) * d, Z = p.pos.z - Math.cos(a) * d, y = Math.max(clamp(p.pos.y + (this.dice() - .35) * 260 + up, 560, 1500), g.world.roof(X, Z) + 190, g.skyline.at(X, Z) + 150); this.spot.set(X, y, Z); g.fx.flash(this.spot, 90); g.fx.ring(this.spot, 120, 0xff7a50, .8); this.dir = a + Math.PI; return this.spot;
  }
  room() { let n = 0; for (const u of this.g.units) if (u.team === 1 && u.alive && !u.gone && !u.k.pearl) n++; return Math.max(0, CROWD - n); }
  drones(n, d = 2300, up = 0) { const g = this.g, W = this.wave, K = this.twist; n = Math.min(K === 'swarm' ? n * 2 : n, this.room()); if (n < 1) return; const S = g.swarm({ mode: 'chase', guns: Math.min(1, .16 + W * .05), rams: W < 2 ? 0 : Math.min(9, 1 + (W >> 1)), pause: Math.max(1.5, 5.4 - W * .28) }); for (let k = n; k > 0; k -= 10) { const q = this.ahead(d, .55, up); S.burst(Math.min(10, k), q.x, q.y, q.z, this.dir, K === 'giants' ? 40 : 24, 190); } if (K === 'giants') for (const u of S.units) u.grow(BODY * 2); this.tough(S.units, (1 + .035 * (W - 1)) * (K === 'swarm' ? .5 : K === 'giants' ? 2 : 1)); g.sfx('whoosh', this.spot, .8); return S; }
  jets(n, kind = 'viper', d = 2900, o = {}) { const W = this.wave, q = this.ahead(d, .8, 60), s = W > 13 ? 'ace' : W > 7 ? 'veteran' : W > 3 ? 'regular' : 'rookie', L = this.flight(Math.min(n, this.room()), kind, null, q.x, q.y, q.z, this.dir / D, o.skill || s, { v: 250, names: o.names }); this.tough(L, (o.hp || 1) * (1 + .035 * (W - 1))); return L; }
  bombers(n) { const g = this.g, p = g.player; for (let i = 0; i < n; i++) { const q = this.ahead(3600 + i * 500, .45, 160), u = g.spawn('anvil', q.x, q.y + i * 60, q.z, this.dir, 170); u.f.fuel *= .5; u.brain = new Bomber(u, g, { goal: { x: p.pos.x - (q.x - p.pos.x) * 2.4, z: p.pos.z - (q.z - p.pos.z) * 2.4 }, alt: q.y + i * 60, speed: 165 }); this.tough([u], .5 * (1 + .05 * (this.wave - 1))); } }
  mantas(n) { const g = this.g; if (g.models?.has && !g.models.has('manta')) return 0; const S = new Stage(g); for (let i = 0; i < n; i++) { const u = g.spawn('manta', S.o.x, S.o.y, S.o.z, S.h, 0); u.brain = new Manta(u, g, S, { slot: i, many: n, dice: this.dice, wave: this.wave }); this.tough([u], 1 + .035 * (this.wave - 4)); } return n; }
  hive() { const g = this.g, q = this.ahead(3000, .3), y = Math.max(620, g.world.roof(q.x, q.z) + 260), S = this.drones(12, 2400), u = g.spawn('hive', q.x, y, q.z, 0, 0), a = this.dir + 1.2; u.brain = new Hive(u, g, { goal: new Vector3(q.x + Math.sin(a) * 9e4, y, q.z - Math.cos(a) * 9e4), speed: 58, alt: y, swarm: S || g.swarm({ guns: .2 }), most: 24, heading: a }); this.tough([u], .26 * (1 + .035 * (this.wave - 1))); return u; }
  serpent() { const g = this.g, W = this.wave, q = this.ahead(2600, .35, 120), p = g.player.pos, S = new Serpent(g, { at: q, dir: new Vector3(p.x - q.x, 0, p.z - q.z).applyAxisAngle(new Vector3(0, 1, 0), this.dice() < .5 ? 1.2 : -1.2), rings: Math.min(22, 16 + 2 * this.sector), tough: .9 + .035 * (W - 5), err: Math.max(.006, .0165 - .0004 * W), home: { x: this.mid.x, z: this.mid.z, r: FAR } }); return S.u; }
  tough(L, k) { for (const u of L || []) { u.hp = u.max = u.max * k; for (const q of u.parts) q.max = q.hp = q.max * k; } }

  // After every boss a round of show flying: forty drones in five figures, none of them shoots, and all of them together pay a prize.
  bonus() {
    const g = this.g, s = this.shown = this.wave; this.on = true; this.began = this.t; this.hurt0 = g.stats.damage; this.boss = null; this.shower = 0; this.more = 0; g.fit(); for (const m of g.weapons.missiles) if (m.on && m.target === g.player) g.weapons.lose(m, 'flare'); this.show = new Show(g, { sector: s / SECTOR, dice: dice(this.o.seed + s * 6151) }); this.kind = 'Bonus round'; this.total = this.show.of; this.title('Bonus round', 'They only fly for show. Hit all 40'); g.play2('upgrade', 'ui', .7); this.words(); this.song('arcade'); if (s === SECTOR) this.after(1.9, () => g.say(H, 'No guns this time. Let us see you hit every one.'));
  }
  bonusOver() {
    const g = this.g, S = this.show, all = S.hits >= S.of, n = (S.hits * 100 + (all ? 1e4 : 0)) * this.times; this.show = null; this.on = false; this.rest = 1.9; g.score += n; this.tally.bonus += S.hits; if (all) { this.tally.shows++; this.reward('airshow'); } g.note(all ? `Perfect!  +${n.toLocaleString('en')}` : `${S.hits} of ${S.of}  +${n.toLocaleString('en')}`, 2.6, true); g.sound.play(all ? 'win' : 'core', { gain: .7 }); if (all) g.fx.ring(g.player.pos, 60, 0xffd27a, .9); this.words();
  }

  next() {
    if (this.wave && this.wave % SECTOR === 0 && this.shown !== this.wave) return this.bonus(); const g = this.g, W = ++this.wave; if (W === 15) this.reward('gold'); g.emit('wave', W); const s = this.sector, first = (W - 1) % SECTOR === 0, rush = this.twist === 'rush', step = !rush ? (W - 1) % SECTOR : W % 2 ? (W - 1) / 2 % 4 : 4, r = this.dice = dice(this.o.seed + W * 7919);          // each wave from its own number, whatever happened before it
    this.on = true; this.began = this.t; this.hurt0 = g.stats.damage; this.boss = null; this.spent = 0; this.shower = 0; this.total = 0; this.more = 0; g.fit();
    if (first && s) { const to = SKY[(this.look + s) % SKY.length]; this.warp = { from: this.sky, to, t: 0, k: 0 }; } let name = '', sub = '';
    if (step === 0) { name = 'Drones'; this.drones(14 + Math.min(26, s * 9)); }
    else if (step === 1) { if (s % 2 && this.mantas(Math.min(3, 1 + (s >> 1) + (s > 2 ? 1 : 0)))) { name = 'Mantas'; sub = 'Slip between the pearls'; this.jets(1 + Math.min(2, s >> 1)); this.drones(6 + s * 3); } else { name = 'Fighters'; this.jets(2 + Math.min(3, s)); if (s) this.drones(8 + s * 4); } }
    else if (step === 2) { if ((s + this.look) % 2) { name = 'Meteor shower'; sub = 'Shoot them for points'; this.shower = 20; this.data.m = .2; } else { name = 'Bombers'; this.bombers(1 + Math.min(2, s >> 1) + (s ? 1 : 0)); this.drones(8 + s * 4, 2500); if (s > 1) this.jets(s - 1); } }
    else if (step === 3) { name = r() < .5 ? 'All of them' : 'From every side'; if (this.mantas(1) && !s) { name = 'A manta'; sub = 'Shoot the pearls, or slip between them'; } this.drones(10 + Math.min(12, s * 4)); this.jets(1 + Math.min(2, s >> 1)); if (s) this.jets(Math.min(2, s), 'ace', 3200, { hp: .7 }); }
    else {
      const has = n => !g.models?.has || g.models.has(n), k = (rush ? W / 2 - 1 : s) % 3; name = 'Boss';
      if (k === 0 && has('serpent')) { sub = 'The serpent'; this.boss = this.serpent(); this.pack = [this.boss]; this.after(1.9, () => g.say(H, s ? 'Another serpent, and a longer one.' : 'It is as long as a street! Break it ring by ring.')); }
      else if (k === 2 && has('hive')) { sub = 'The hive'; this.boss = this.hive(); this.pack = [this.boss]; this.after(1.9, () => g.say(H, 'A hive. Hit the bays when they glow.')); }
      else { const two = s > 0; sub = two ? 'Wraith twins' : 'The Wraith leader'; const L = this.jets(two ? 2 : 1, 'ace', 2700, { skill: s ? 'ace' : 'veteran', hp: two ? 1 : 1.5, names: two ? ['Wraith 1', 'Wraith 2'] : ['Wraith leader'] }); this.boss = L[0]; this.pack = L; if (s) this.drones(8 + s); this.after(1.9, () => g.say(H, two ? 'Two of their best, just for you.' : 'That one is their best. Get behind it.')); }
    }
    if (this.twist === 'wings' && step !== 4 && !g.units.some(u => u.kind === 'manta' && u.alive && !u.gone)) this.mantas(1 + (s > 1 ? 1 : 0));
    this.kind = name; this.total = this.foes(); this.title(`Wave ${W}`, sub ? `${name === 'Boss' ? 'Boss: ' : name + '. '}${sub}` : name); g.play2(step === 4 ? 'alarm' : 'ui', 'ui', .7); this.words(); g.sound.rise?.(W); this.song(step === 4 ? 'boss' : 'arcade');
  }
  // Some paints cannot be bought, only flown for.
  reward(id) { if (!store.gotPaint(id)) return; this.gave.push(id); this.after(2.6, () => { this.g.note(`New paint: ${PAINT[id].name}`, 3, true); this.g.sound.play('medal', { gain: .7 }); }); }
  song(n) { if (this.tune === n && this.g.time > 1) return; this.tune = n; this.g.mus(n, 'combat'); }
  words() { const g = this.g, B = this.show; if (B) return g.objective('Bonus round', '', B.hits, B.of); const n = this.on ? this.shower > 0 ? 0 : this.foes() : 0; g.objective(this.wave ? `Wave ${this.wave}` : 'Get ready', this.on ? this.kind : '', this.on && this.total > 1 ? Math.max(0, this.total - n) : 0, this.on && this.total > 1 ? this.total : 0); }
  // Over when nothing is left. The last one or two do not hold up the next wave, and one that takes too long brings company.
  fighting(dt) {
    const g = this.g, age = this.t - this.began, p = g.player.pos; if (this.show) { this.show.update(dt); if (this.show.over) this.bonusOver(); else if ((this.count = (this.count || 0) - dt) <= 0) { this.count = .15; this.words(); } return; } if (this.shower > 0) { this.shower -= dt; this.rocks(dt, .5 / (1 + .3 * this.sector)); if (this.shower <= 0) return this.clear(); return; }
    if ((this.count = (this.count || 0) - dt) > 0) return; this.count = .25; this.company(); if (this.wave > 2 && !this.boss && age > 6 && age < 12) g.hint('stunts', 'Low between the towers the chain never runs out', 2); let n = 0; for (const u of g.units) { if (u.team !== 1 || !u.alive || u.gone || u.rock) continue; const d = u.pos.distanceTo(p); if (u.kind === 'anvil' && (d > 6500 && age > 12 || u.brain.dropped)) { u.gone = true; u.alive = false; g.note('A bomber got away', 1.4); continue; } if (u.kind === 'hive' && d > 5200) { const q = this.ahead(3400, .3); u.pos.set(q.x, u.pos.y, q.z); u.prev.copy(u.pos); g.sfx('whoosh', u.pos, 1); }          // the drones fly ahead of the player and must not lead them away from it: it comes after them
      else if (d > 9000) { u.gone = true; u.alive = false; continue; } n++; }
    const big = this.boss && this.pack.some(u => u.alive && !u.gone); if (big && this.spent < 3 && age > (this.boss.f ? 32 : 42) + this.spent * 20) this.tire(); this.words(); if (!n || n <= 2 && age > 14 && !big && !this.heavy()) return this.clear(); if (big && age > (this.boss.kind === 'serpent' ? 34 : 24) + this.more * 20 && this.more < 2) { this.more++; this.drones(8 + this.sector * 4); } else if (!big && age > 42) { this.on = false; this.rest = 0; }
  }
  // No boss lasts for ever. After a while the shields of the Wraiths burn out, and the big ones begin to come apart, in three steps.
  tire() {
    const g = this.g, B = this.boss, down = (u, k) => { u.hp = Math.min(u.hp, u.max * k); for (const q of u.parts) q.hp = Math.min(q.hp, q.max * k); }; const k = [.6, .36, .16][this.spent++]; for (const u of this.pack) if (u.alive) { u.guard = u.guardMax = 0; down(u, k); g.fx.ring(u.pos, B.f ? 40 : 120, 0x9fdcff, .7); }
    if (B.kind === 'serpent') { B.brain.tired = true; for (const r of B.brain.rings) down(r.u, k * .67); }          // and it stops darting past: from here on it stays ahead
    if (B.kind === 'hive' && this.spent > 1) { const L = B.brain.bays.filter(b => !b.dead); B.brain.most = 12; if (L.length > 2) { L[0].hp = 0; L[0].dead = true; B.broken(L[0]); } }          // a bay bursts by itself; the last one is the player's
    if (this.spent === 1) g.say(H, B.f ? 'Their shields have burnt out. Now!' : 'It is coming apart. Finish it!');
  }
  // Nobody has to look for long: when no enemy has been in front of the jet for a few seconds, the nearest one comes past and shows itself.
  company() {
    const g = this.g, p = g.player; let b = null, s = 1e18; for (const u of g.units) { if (u.team !== 1 || !u.alive || u.gone || u.rock) continue; const d = v1.copy(u.pos).sub(p.pos).length(); if (d < 2400 && v1.dot(p.fwd) > d * .72 || u.brain?.state === 'pass') { this.blind = 0; return; } if (u.f && u.brain?.go && u.kind !== 'anvil') { const q = this.pack?.includes(u) && this.boss ? d * .3 : d; if (q < s) { s = q; b = u; } } }
    if ((this.blind = (this.blind || 0) + .25) < (this.boss ? this.spent ? 1.5 : 2.5 : 4) || !b || s > 3200) return; this.blind = 0; g.director.leave(b); b.brain.go('pass', 9);
  }
  heavy() { for (const u of this.g.units) if (u.kind === 'anvil' && u.alive && !u.gone) return true; return false; }
  clear() {
    if (this.show) return this.bonusOver(); const g = this.g, W = this.wave, T = this.tally, secs = this.t - this.began, clean = g.stats.damage <= this.hurt0, fast = secs < 15 && this.kind !== 'Meteor shower'; this.on = false; this.rest = 1.7; let n = 400 + 120 * W; if (this.boss) { T.boss++; if (this.boss.kind === 'serpent') this.reward('serpent'); n += 2500 + 500 * this.sector; this.loot(this.boss.pos, 3); } if (clean) { T.clean++; n *= 2; } if (fast) { T.fast++; n *= 1.5; } n = Math.round(n / 10) * 10 * this.times; g.score += n;
    g.note(`${this.boss ? 'Boss beaten' : clean ? 'Without a scratch' : fast ? 'Fast' : 'Clear'}  +${n.toLocaleString('en')}`, 2, true); g.sound.play(this.boss ? 'win' : 'core', { gain: .7 }); g.nova.give(.12); g.refill(0); const p = g.player; if (this.got.mend) { p.hp = Math.min(p.max, p.hp + p.max * .25 * this.got.mend); g.shield = g.shieldMax; } this.boss = null; this.words();
    if (W === 1 || W % SECTOR === 3 || W % SECTOR === 0) this.after(1.1, () => this.choose());
  }

  // --- upgrades ------------------------------------------------------------------------------------------------------------------
  // Three to choose from, nothing that is full. What can be merged comes first, and the other half of something begun comes up twice as often.
  choose() {
    if (this.ended || this.g.over) { this.want = true; return; } this.want = false; const G = this.got, r = dice(this.o.seed + this.wave * 131), out = ripe(G).slice(0, 2), L = CARDS.filter(c => (G[c.id] || 0) < c.text.length && (c.id !== 'life' || this.wave > 4 && this.twist !== 'glass')); for (const c of [...L]) if (!G[c.id] && leads(G, c.id)) L.push(c);
    while (out.length < 3 && L.length) { const c = L.splice(Math.floor(r() * L.length), 1)[0]; if (!out.includes(c)) out.push(c); } if (!out.length) return; this.held = 0;
    this.offer = out.map(c => { const n = G[c.id] || 0, to = !c.of && leads(G, c.id); return { id: c.id, name: c.name, level: n, of: c.text.length, text: c.text[n], from: c.of ? c.of.map(q => CARD[q].name) : null, to: to ? to.name : '' }; }); if (!this.g.emit('pick', { wave: this.wave, cards: this.offer })) this.take(this.offer[0].id);
  }
  take(id) {
    if (!this.offer) return; const g = this.g, c = CARD[id] || CARD[this.offer[0].id], big = !!c.of; this.offer = null; this.got[c.id] = (this.got[c.id] || 0) + 1; this.rest = 1.1; if (c.id === 'life') this.lives++; if (c.id === 'mate' && this.got.mate === 1) g.wing('with'); g.fit(); if (c.id === 'shield' || c.id === 'comet') g.shield = g.shieldMax;
    if (big) { this.tally.merged++; g.note(`${c.name}!`, 2.4, true); g.fx.ring(g.player.pos, 60, 0xffa14d, .9); g.fx.flash(g.player.pos, 50); } g.sound.play(big ? 'win' : 'upgrade', { gain: big ? .7 : .8 }); g.fx.ring(g.player.pos, 26, 0x9fdcff, .6); g.lapse(.3, .7);
  }
  // After game.fit() has set the numbers of the jet: what this flight has added to them, and how hard the waves have become.
  // Easy, normal and hard (settings) begin at different heat, as if so many waves had been flown already, and all of them climb. The daily flight is the same for everybody: normal.
  fitted() {
    const g = this.g, p = g.player, U = this.got || {}, K = g.kit; if (!this.dice || !K) return; const W = Math.max(0, this.wave - 1) + START[this.hard], D = this.level; D.fire = Math.min(1.35, [.35, .6, .8][this.hard] + .05 * Math.max(0, this.wave - 1)); D.hurt = .7 + .12 * W + .026 * W * W; D.max = Math.min(5, Math.floor(W / 2.5) - 1); D.gap = Math.max(.25, 1.3 - .11 * W); D.guard = Math.min(1.5, .5 + .06 * W); D.calm = Math.min(1, .45 + .06 * W); D.turn = 5.2 + .5 * W; D.hunt = Math.max(2.8, 12 - .85 * W); g.hard = D; p.armour = K.armour * D.hurt; g.punch = p.power = 1 + .25 * (U.power || 0); g.shieldMax = K.shield * (1 + .5 * (U.shield || 0)); p.cap = .92 * (p.max + g.shieldMax); g.sides = U.sides || 0;
    p.gun.t.rate = this.rate0 * (1 + .2 * (U.rate || 0)) * (this.rapid > 0 ? 1.7 : 1); const N = g.nova; N.gain = .72 * (this.twist === 'nova' ? 3 : 1) * (K.nova ?? 1) * (1 + .34 * (U.nova || 0)); N.arcs = !!K.blaster.arcs || !!U.storm; N.wide = 1 + .55 * (U.blast || 0); N.pull = 1.6 + 1.3 * (U.magnet || 0); if (g.wingman) g.wingman.power = U.mate > 1 ? .9 : .45;
  }
  // The rack that fires by itself, at the biggest thing in front.
  hunters(dt) { const n = this.got.rack; if (!n || (this.auto -= dt) > 0) return; if (this.got.flock) { this.auto = this.merged.flock() ? [8, 6, 4][n - 1] : .5; return; } const g = this.g, p = g.player; let b = null, s = 1e18; for (const u of g.units) { if (u.team !== 1 || !u.alive || u.gone || u.rock || u.mute) continue; v1.copy(u.pos).sub(p.pos); const d = v1.length(); if (d < 350 || d > 4200) continue; const q = d * (1 + v1.angleTo(p.fwd) * 1.3) * (u.k.small ? 2 : 1); if (q < s) { s = q; b = u; } } if (!b) { this.auto = .5; return; } this.auto = [8, 6, 4][n - 1]; p.point((this.arm = -(this.arm || 1)) * 3, -.9, 0, v2); { const m = g.weapons.launch(p, 'dart', b, v2, p.fwd, 14); if (m) m.quiet = true; } g.fx.ignite(v2, p.vel); g.sound.play('missile', { gain: .5 }); }

  // --- what a hit is worth ------------------------------------------------------------------------------------------------------
  // Called for every machine the player brought down.
  killed(u, type) {
    const g = this.g, T = this.tally, small = u.k.small; if (this.ended) return; if (!u.k.pearl) T.kills++; if (this.show && u.brain?.show) this.show.hits++; if (small) T.drones++; else if (u.k.pearl) T.pearls++; else if (u.rock) T.meteors++; else if (u.kind === 'manta') T.mantas++; else if (u.kind === 'viper') T.fighters++; else if (u.kind === 'ace') T.wraiths++; else if (u.kind === 'anvil') T.bombers++;
    if (this.got.storm && type !== 'arc' && type !== 'chain' && g.time > this.hot) { this.hot = g.time + .3; g.nova.arc(u, 34 + 14 * this.got.storm, this.got.storm); } if ((this.drops += u.k.pearl ? .34 : small || u.rock ? 1 : 4) >= (8 + Math.min(6, this.sector * 2)) * (this.twist === 'rain' ? .33 : 1)) { this.drops = 0; this.loot(u.pos, 1, u.vel); }
  }
  // A pearl went by so close that it was no accident. It keeps the chain alive and pays a little.
  slipped(u) { const g = this.g; if (this.ended) return; this.tally.slips++; const n = 30 * g.combo * this.times; g.score += n; g.nova.give(.025); if (g.comboT > 0) g.comboT = Math.max(g.comboT, 2.5); this.pop?.(u.pos, n, true); g.sfx('whoosh', u.pos, .7); }
  // Low over the city pays as well, and as long as it lasts the chain does not run out.
  stunt(id, name, pts) {
    const g = this.g, T = this.tally; if (this.ended || id === 'buzz' && BRIDGES[this.o.city].some(b => b.name === name)) return; if (id === 'bridge') name = 'Under the bridge'; T.stunts++; if (id === 'canyon') T.streets++; if (id === 'bridge') T.bridges++; g.bump(5); const n = Math.round(pts * STUNT * g.combo / 10) * 10 * this.times; g.score += n; g.nova.give(.05); g.note(`${name}  +${n.toLocaleString('en')}`, 1.6, true); g.sound.play('upgrade', { gain: .35, rate: 1 + g.combo * .05 });
  }
  loot(pos, n, vel) {
    const g = this.g, p = g.player; for (let i = 0; i < n; i++) { let sum = 0, kind = 'nova'; const w = ([k, q]) => k === 'repair' && p.hp < p.max * .55 ? 6 : this[k] > 0 || g.nova.cores.some(c => c.kind === k) ? .2 : q; for (const L of LOOT) sum += w(L); let r = this.luck() * sum; for (const L of LOOT) if ((r -= w(L)) <= 0) { kind = L[0]; break; } v1.copy(pos); v1.x += (this.luck() - .5) * 130 * i; v1.z += (this.luck() - .5) * 130 * i; v1.y = Math.max(v1.y, g.world.roof(v1.x, v1.z) + 90); g.nova.drop(v1, kind, vel).life = 22; }
  }
  // Something was picked up. True: the game has nothing more to do about it.
  took(kind) {
    const g = this.g; this.tally.cores++; if (this.got.feast) this.merged.took(); g.note(CALL[kind] || 'Power', 1.5, true); if (SECS[kind]) { this[kind] = SECS[kind]; if (kind === 'rapid') this.fitted(); return true; } if (kind === 'shock') { this.shockwave(1700); return true; } return false;
  }
  shockwave(R) { const g = this.g, P = g.player.pos; g.fx.ring(P, R * .5, 0xc8a0ff, .9); g.fx.ring(P, R * .25, 0xffffff, .6); g.fx.flash(P, 24); g.play2('shield', 'sonic', 1); g.impact('large', null); for (const u of g.units) { if (u.team !== 1 || !u.alive || u.gone) continue; const d = u.pos.distanceTo(P); if (d < R) g.nova.queue.push({ t: .05 + d / 2600, u, dmg: u.k.small || u.rock ? 400 : 110, type: 'chain', depth: 9 }); } }
  bonusJet() { const g = this.g; this.lives++; g.note('One more jet!', 2.4, true); g.sound.play('medal', { gain: .8 }); }

  // --- losing a jet, and the end ----------------------------------------------------------------------------------------------------
  again() {
    const g = this.g, p = g.player; if (this.ended) return true; if (--this.lives < 0) { this.lives = 0; this.finish(g.reason); return true; }
    g.over = null; g.rig.cine = null; g.told = false; g.auto = 0; g.setSlow('end', 0); g.combo = 1; g.comboT = 0; g.fit(); g.refill(1); const x = p.pos.x, z = p.pos.z, off = Math.hypot(this.mid.x - x, this.mid.z - z), h = off > 2500 ? Math.atan2(this.mid.x - x, -(this.mid.z - z)) : p.f.heading; let y = 720; for (let i = 0; i < 9; i++) y = Math.max(y, g.world.roof(x + Math.sin(h) * i * 260, z - Math.cos(h) * i * 260) + 260); g.place(x, y, z, h, 280);
    this.safe = 3.5; this.tune = ''; this.song(this.boss ? 'boss' : 'arcade'); for (const m of g.weapons.missiles) if (m.on && m.target === p) g.weapons.lose(m, 'flare'); this.shockwave(900); g.note(this.lives ? `${this.lives} ${this.lives === 1 ? 'jet' : 'jets'} left` : 'Last jet', 1.8); g.settle(); if (this.want) this.after(1, () => this.choose()); return true;
  }
  finish(why = '') { if (this.ended) return; const g = this.g; this.ended = true; this.view.over = true; g.over = 'lose'; g.told = true; g.setSlow('end', 0); g.mus('off'); g.emit('arcadeover', this.summary(why)); }
  // The account of a flight, whether it was lost or broken off.
  summary(why = '') {
    const g = this.g, s = g.stats, T = this.tally, score = T.score = Math.round(g.score); T.wave = this.wave;
    return { score, wave: this.wave, why, time: this.runTime, kills: T.kills, accuracy: s.fired ? s.hit / s.fired : 0, combo: s.best || 1, tally: { ...T }, orders: this.paid, paints: this.gave, jet: g.jet?.id, city: this.o.city, daily: this.o.daily || null, hard: this.hard, beat: this.o.beat || null, twist: this.twist, seed: this.o.seed, cards: { ...this.got }, money: Math.round((score / 60 + this.wave * 25) / 10) * 10 };
  }

  // --- for the overlay ------------------------------------------------------------------------------------------------------------
  title(a, b = '') { const V = this.view; V.title = a; V.sub = b; V.id++; }
  // Points, shown where they were made.
  // Points float up where they were won. What falls close together and at almost the same moment adds up to one number that jumps, so that a chain can be read.
  pop(pos, n, small) {
    const near = .1 * pos.distanceTo(this.g.player.pos) + 12; let q = null; for (const o of this.pops) if (o.on && o.t < .5 && o.pos.distanceTo(pos) < near) { q = o; break; }
    if (q) { q.n += n; q.t = Math.min(q.t, .12); q.hop = 1; q.big ||= !small || q.n >= 1000; } else { q = this.pops[0]; for (const o of this.pops) { if (!o.on) { q = o; break; } if (o.t > q.t) q = o; } q.on = true; q.t = q.hop = 0; q.n = n; q.pos.copy(pos); q.big = !small; }
    q.text = '+' + Math.round(q.n).toLocaleString('en');
  }
  // Once for every picture, when the camera stands where it will be drawn from.
  paint(hs) {
    const V = this.view, g = this.g, at = this.at ||= { x: 0, y: 0, ang: 0 }, B = this.boss, now = g.real, dt = Math.min(.1, now - (this.was || now)); this.was = now; V.score = Math.round(g.score); V.best = Math.max(this.best, V.score); V.beaten = this.beaten; V.lives = this.lives; V.wave = this.wave; V.double = this.double / SECS.double; V.rapid = this.rapid / SECS.rapid; V.safe = this.safe; V.over = this.ended;
    V.foe = ''; if (B && this.on) { let k = 0, n = 0; if (B.kind === 'serpent') { n = 1; k = B.alive ? B.brain.rest : 0; } else if (B.kind === 'hive') { if (B.alive) for (const q of B.brain.bays) { n++; if (!q.dead) k += .25 + .75 * q.hp / q.max; } } else for (const u of this.pack) { n++; if (u.alive && !u.gone) k += (Math.max(0, u.hp) + (u.guard || 0)) / (u.max + (u.guardMax || 0)); } if (k > 0) { V.foe = B.kind === 'hive' ? 'Hive' : B.kind === 'serpent' ? 'Serpent' : this.pack.length > 1 ? 'Wraith twins' : 'Wraith leader'; V.bar.name = V.foe; V.bar.hp = clamp(k / n, 0, 1); } }
    const L = g.nova.cores; for (let i = 0; i < V.cores.length; i++) { const c = V.cores[i], q = L[i]; c.on = !!q && !this.ended && q.pos.distanceTo(g.player.pos) < 1800 && hs.project(q.pos, at); if (c.on) { c.x = at.x; c.y = at.y; c.text = CALL[q.kind]; c.kind = q.kind; } }
    for (const q of this.pops) { if (!q.on) continue; if ((q.t += dt) > 1) { q.on = false; continue; } q.hop = Math.max(0, q.hop - dt * 5); q.see = hs.project(q.pos, at); q.x = at.x; q.y = at.y; } g.state.arcade = V;
  }
}
