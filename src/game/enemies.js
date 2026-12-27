// The machine fleet. Every fighter flies the same physics as the player and is beaten by the same mistakes: its skill is
// in what it decides, how fast it reacts and how steadily it aims. One thing only they can do: hop over the player and come down in front again (nimble, state 'pass').
import { Vector3 } from 'three';
import { Gun, MISSILES, lead } from './weapons.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, UP = new Vector3(0, 1, 0), R2D = 180 / Math.PI;
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
// `sig` of a unit is how far away machines notice it, 1 as usual. Guns are aimed by eye, so there a quiet jet helps only so much.
const eye = u => Math.max(.6, u.sig ?? 1);
const ang = (a, b) => Math.acos(clamp((a.x * b.x + a.y * b.y + a.z * b.z) / Math.max(1e-6, a.length() * b.length()), -1, 1));
const t1 = new Vector3(), t2 = new Vector3(), t3 = new Vector3(), t4 = new Vector3(), t5 = new Vector3();

// react s before a threat is answered; err rad of aim wander; g it is willing to pull; burst s; missiles, flares carried; bold 0..1 how long it presses;
// tell s between lining up and firing (the player sees and hears it); first s before it may use a missile;
// guard: strength of its energy shield, which faces forward (see Weapons.damage), breaks with the blow that empties it and comes back after nine quiet seconds
export const SKILL = {
  rookie: { guard: 0, tell: .75, first: 9, react: 1.3, err: .018, g: 5, burst: .7, missiles: 0, flares: 2, bold: .3, tricks: 0 },
  regular: { guard: 0, tell: .55, first: 4, react: .95, err: .012, g: 6, burst: .9, missiles: 1, flares: 3, bold: .5, tricks: .5 },
  veteran: { guard: 90, tell: .42, first: 2.5, react: .7, err: .009, g: 7, burst: 1, missiles: 2, flares: 4, bold: .7, tricks: .8 },
  ace: { guard: 260, tell: .32, first: 1.2, react: .45, err: .0065, g: 8.2, burst: 1.2, missiles: 2, flares: 5, bold: .85, tricks: 1 },
  friend: { guard: 0, tell: 0, first: 9, react: .5, err: .016, g: 7, burst: .7, missiles: 0, flares: 99, bold: .7, tricks: .8 },
};

// Three ways to fight, each with its own answer. Lancer: fast straight passes, gone before you turn: meet it head on or wait for it to come back.
// Dancer: slow and tight, wants you in a turning fight: stay fast, come from above. Marksman: missiles from far out, runs when you get close: close in, flares ready.
export const STYLES = { lancer: { name: 'Lancer', pass: 95, slow: 240, fast: 400, leave: 430, out: 4.2 }, dancer: { name: 'Dancer', pass: -15, slow: 150, fast: 300, leave: 190, out: 1.6 }, marksman: { name: 'Marksman', pass: 20, slow: 190, fast: 340, leave: 1500, out: 5 } }, PLAIN = { name: '', pass: 0, slow: 150, fast: 360, leave: 240, out: 2.4 };

// The head behind the squadron. It keeps a fight readable (only so many attack at once, missiles one after another), gives
// everybody a part against the player, sets the pace (no long quiet, and a breath after heavy damage) and remembers how the player fights.
export class Director {
  constructor(g) { this.g = g; this.max = 2; this.on = new Set(); this.shotAt = -99; this.gap = 6; this.part = new Map(); this.list = []; this.reset(); }
  reset() { this.on.clear(); this.shotAt = -99; this.part.clear(); this.planAt = -1; this.began = 0; this.front = null; this.easeTill = -99; this.pain = 0; this.hp = -1; this.lean = 0; this.press = false; this.seen = { missile: 0, gun: 0, face: 0 }; }
  // Parts, twice a second. front: the one the player is after; it keeps their eyes. hook: the best placed of the others comes in from the side, still in view.
  // wide: the rest wait outside. Alone against the player nobody has a part, it is simply a duel.
  role(u, T) { if (this.g.time > this.planAt || this.g.time < this.planAt - 1) this.plan(T); return this.part.get(u) || ''; }
  plan(T) {
    const g = this.g, L = this.list, hard = g.hard?.max || 0; if (g.time > this.planAt + 4) this.began = g.time; this.planAt = g.time + .5; L.length = 0; this.part.clear(); let front = null, best = 1e9;
    for (const q of g.units) { if (q.team !== 1 || !q.alive || q.gone || q.brain?.role === undefined || q.brain.target !== T || !q.brain.ready) continue; t1.copy(q.pos).sub(T.pos); const d = t1.length(); if (d > 7000) continue; q.behind = -(t1.x * T.fwd.x + t1.y * T.fwd.y + t1.z * T.fwd.z) / Math.max(1, d); L.push(q); if (q.brain.state === 'flee') continue; const s = Math.acos(clamp(-q.behind, -1, 1)) + d / 6000 - (q === g.selected ? .5 : 0) - (q === this.front ? .25 : 0); if (s < best) { best = s; front = q; } }
    this.front = front; if (L.length > 1 && front) { this.part.set(front, 'front'); let n = Math.max(1, this.max + hard - 1); L.sort((a, b) => b.behind + (b.brain.role === 'hook' ? .5 : 0) - a.behind - (a.brain.role === 'hook' ? .5 : 0)); for (const q of L) if (q !== front && q.brain.state !== 'flee') this.part.set(q, n-- > 0 ? 'hook' : 'wide'); }
    // the player's habits: which way they turn when it gets tight
    if (T.f && T.acc) { const a = T.acc.dot(T.right); this.lean = this.lean * .96 + clamp(a / 40, -1, 1) * .04; }
    // the pace: hurt a lot in a short time, and they give a few seconds to breathe; nothing going on, and they come in
    if (T.player && g.hard) { const h = T.hp + (g.shield || 0); if (this.hp >= 0) this.pain = this.pain * .93 + Math.max(0, this.hp - h); this.hp = h; if (this.pain > 38 + hard * 22 && !(g.nerve?.k > .3)) { this.pain = 0; this.easeTill = g.time + 4.5 - hard * 2; this.on.clear(); } this.press = g.time - Math.max(g.fireT ?? -99, g.underT ?? -99, this.began + 6) > 6 && !this.easing; }
  }
  get easing() { return this.g.time < this.easeTill; }
  // What the player beats them with: they flare sooner against missiles, and stop flying into a gun that has won nose to nose twice.
  learn(type, face) { const S = this.seen; if (type === 'missile') S.missile++; else if (type === 'gun') S.gun++; if (face) S.face++; }
  get wary() { const S = this.seen; return clamp((S.missile - S.gun * .5) / 5, 0, 1); }
  join(u) { if (this.on.has(u)) return true; if (this.easing) return false; for (const q of this.on) if (!q.alive) this.on.delete(q); if (this.on.size >= Math.max(1, this.max + (this.g.hard?.max || 0) + Math.round((this.g.nerve?.k || 0) * 3))) return false; this.on.add(u); return true; }
  leave(u) { this.on.delete(u); }
  mayShoot(target) { if (this.easing && target.player || this.g.time - this.shotAt < this.gap * (this.g.hard?.gap || 1) * (1 - .6 * (this.g.nerve?.k || 0))) return false; let n = 0; for (const m of this.g.weapons.missiles) if (m.on && m.target === target) n++; return n < 2; }
}

// Highest building in each 512 m square, worked out once when somebody first flies near it.
export class Skyline {
  constructor(world) { this.w = world; this.m = new Map(); }
  clear() { this.m.clear(); }
  at(x, z) { const i = Math.floor(x / 512), j = Math.floor(z / 512), k = (i + 4096) * 8192 + j + 4096; let h = this.m.get(k); if (h === undefined) { h = -1; for (let a = 12; a < 512; a += 24) for (let b = 12; b < 512; b += 24) { const X = i * 512 + a, Z = j * 512 + b, r = this.w.roof(X, Z); if (r > h && r > this.w.ground(X, Z) + 9) h = r; } this.m.set(k, h); } return h; }
}

// Shared by everything that flies: speed, and not hitting the ground, houses or bridges.
export class Pilot {
  constructor(u, g) { this.u = u; this.g = g; this.dir = u.fwd.clone(); this.want = 240; this.gl = 9; this.path = true; this.trigger = false; this.clock = (u.id * .37) % 1 * .05; this.phase = u.id * 2.399; this.up = 0; this.next = 0; this.gunDir = new Vector3(0, 0, -1); }
  pace(v) { const c = this.u.f.ctl, d = v - this.u.f.tas; c.throttle = clamp(.62 + d * .02, 0, 1); c.burner = d > 38; c.brake = d < -45 ? 1 : 0; }
  // Look along the present path and the wanted one; climb over what is in the way.
  avoid(margin = 90) {
    const { u, g, dir } = this, p = u.pos, v = u.vel, V = u.f.tas, w = g.world, S = g.skyline, A = u.acc; let need = -9, soon = 9, top = -9;
    for (let i = 0; i < 9; i++) {
      const t = .3 + i * .34 + i * i * .045, q = .5 * Math.min(t, 1.8) ** 2, x = p.x + v.x * t + A.x * q, z = p.z + v.z * t + A.z * q; let y = Math.max(w.ground(x, z), i % 2 ? S.at(x, z) : -1) + margin; if (t < 2.7 && y > top) top = y; let s = (y - p.y) / (V * t); if (s > need) { need = s; soon = t; }
      if (i > 1) { const X = p.x + dir.x * V * t, Z = p.z + dir.z * V * t; y = Math.max(w.ground(X, Z), i % 2 ? -1 : S.at(X, Z)) + margin; s = (y - p.y) / (V * t); if (s > need) { need = s; soon = t; } }
    }
    const room = p.y - top + margin; if (room < 420 && dir.y < .1) { dir.y = Math.max(dir.y, .1 - (room - 120) / 1200); dir.normalize(); }       // no diving turns on the deck
    // height a pull-out from this dive would cost, with a moment to roll upright first, in which a jet on its back still pulls itself down
    const sink = Math.max(0, -v.y + Math.max(0, -A.y) * .45), n = Math.max(1.5, Math.min(6, u.f.gAvail * .72, u.f.spec.gMax * .75)), loss = sink * (.65 + .55 * (1 - u.up.y)) + V * V * (1 - Math.sqrt(Math.max(0, 1 - Math.min(1, sink * sink / (V * V))))) / ((n - 1) * 9.8);
    if (sink > 6 && p.y - loss < top - margin * .5) { const h = Math.hypot(v.x, v.z) || 1; dir.set(v.x / h, .8, v.z / h).normalize(); this.path = true; this.gl = 9; this.trigger = false; this.low = true; return; }
    if (g.time > this.next) { this.next = g.time + .16; t1.copy(p).addScaledVector(v, 1.7); if (p.y < 900 && w.hit(p, t1, null)) this.up = .9; }
    if (this.up > 0) { this.up -= .05; need = Math.max(need, .8); }
    if (need > dir.y) { const h = Math.hypot(dir.x, dir.z) || 1, y = Math.min(.97, need + .05), k = Math.sqrt(1 - Math.min(.94, y * y)) / h; dir.set(dir.x * k, y, dir.z * k).normalize(); this.path = true; if (soon < 2) this.gl = 9; this.low = true; if (V < 170) this.want = Math.max(this.want, 260); } else this.low = false;
  }
  // Nobody comes round at full speed: far off the wanted heading it slows to where it turns best, and opens up again once the nose is there.
  corner() { const u = this.u, off = ang(u.fwd, this.dir), k = smooth(.45, 1.25, off); if (k > 0) { const best = clamp(212 / Math.sqrt(Math.max(.25, Math.exp(-Math.max(0, u.pos.y) / 9000))), 212, 330); if (this.want > best) this.want += (best - this.want) * k; u.f.ram *= 1 - k; } }
  fly() { const c = this.u.f.ctl, w = c.rate; if (c.aim.dot(this.dir) < .97) w.set(0, 0, 0); else { t1.copy(this.dir).sub(c.aim).multiplyScalar(20); if (t1.length() > .5) t1.setLength(.5); w.lerp(t1, .4); } c.mode = 'aim'; c.aim.copy(this.dir); c.path = this.path; c.gLimit = this.u.team === 1 && !this.low ? Math.min(this.gl, this.quick ? 99 : this.g.hard?.turn ?? 99) : this.gl; this.pace(this.want); }
  // What a machine can do and no pilot could stand: for a moment it turns twice as tight and flies much faster. Only to come back in front of the player, never to shoot better.
  nimble(on) { const s = this.u.f.spec, b = this.base ||= { gMax: s.gMax, lift: s.lift, wet: s.wet, drag: s.drag }; if (!on && !this.quick) return; this.quick = on; s.gMax = on ? 24 : b.gMax; s.lift = b.lift * (on ? 1.5 : 1); s.wet = b.wet * (on ? 6 : 1); s.drag = b.drag * (on ? .7 : 1); }
  // Hold a place next to a leader: steer for where the slot will be.
  keep(L, x, y, z) { L.point(x, y, z, t1); const d = t1.distanceTo(this.u.pos); t2.copy(t1).addScaledVector(L.vel, 1.6).sub(this.u.pos); this.dir.copy(t2).normalize(); t3.copy(t1).sub(this.u.pos); const along = t3.dot(L.fwd); this.want = L.vel.length() + clamp(along * .22, -70, 130); this.path = true; this.gl = 6; return d; }
}

const D_ = (g, u) => g.director.leave(u);
export class Fighter extends Pilot {
  constructor(u, g, skill = 'regular', o = {}) {
    super(u, g); this.s = { ...SKILL[skill], ...o }; const st = o.style ?? (u.team !== 1 || skill === 'rookie' ? '' : skill === 'ace' ? ['dancer', 'lancer'][u.id % 2] : ['lancer', 'dancer', 'marksman'][u.id % 3]); this.style = st; this.y = STYLES[st] || PLAIN; if (st && u.kind === 'viper') u.name = 'Viper ' + this.y.name; this.wind = this.burst = 0; this.told = false; if (st === 'marksman') this.s.missiles += 2; u.gun = new Gun(u.kind === 'ace' ? 'ace' : 'viper'); u.missiles = this.s.missiles; u.flares = this.s.flares; u.guard = u.guardMax = this.s.guard * (g.hard?.guard ?? 1); this.state = 'patrol'; this.left = 0; this.t = 0; this.target = null; this.seen = 0; this.side = u.id % 2 ? 1 : -1; this.lock = 0; this.hold = 0; this.cool = 2 + g.rnd() * 3; this.shot = this.s.first * (1 + g.rnd()); this.flareAt = 0; this.heed = 0; this.scan = 0; this.leader = o.leader || null; this.slot = o.slot || null; this.home = o.home || null; this.gunT = 0; this.rest = 0; this.ready = o.ready ?? true; this.role = ''; this.mate = null; this.ran = false; this.warnAt = -99; this.itch = 0; this.loose = false; this.gunDir.copy(u.fwd);
  }
  go(s, secs, say) { this.left = secs; if (this.state === s) return; this.u.intent = s; this.t = 0; this.state = s; if (say) this.g.onIntent?.(this.u, s); }
  pick() {
    const { u, g } = this; let best = null, score = 1e9, free = u.team === 1; if (free) for (const q of g.units) if (q !== u && q.alive && q.team === 1 && q.brain?.role !== undefined && q.brain.target?.player && q.pos.distanceToSquared(q.brain.target.pos) < 1.6e7) { free = false; break; }            // somebody is always on the player
    for (const q of g.units) { if (q.team === u.team || !q.alive || !q.f || q.kind === 'anvil' && u.team === 1) continue; let d = q.pos.distanceTo(u.pos); if (u.team === 1) { if (q.player) d *= free ? .18 : .55; } else if (q.kind === 'wasp') d *= 1.6; else if (q.kind === 'anvil' || q.kind === 'howler') d *= 1.5; if (d < score) { score = d; best = q; } } this.target = best && score < (this.range || 14000) * (best.sig ?? 1) ? best : null;
  }
  // A missile on the way to me, the nearest one.
  inbound() { let m = null, d = 5200; for (const q of this.g.weapons.missiles) if (q.on && q.target === this.u && q.dist < d) { d = q.dist; m = q; } return m; }

  think(dt) {
    const { u, g, s } = this, f = u.f, T0 = this.target; this.t += dt; this.left -= dt; this.scan -= dt; this.cool -= dt; this.shot -= dt; this.trigger = false; this.path = true; this.gl = s.g; u.f.ctl.gain = 1; u.f.ram *= .9; u.tell = 0; if (u.guard < u.guardMax && u.lastHit > 9) u.guard = Math.min(u.guardMax, u.guard + u.guardMax * dt * .5); const V = f.tas;
    if (this.scan <= 0 || T0 && !T0.alive) { this.scan = .8 + g.rnd() * .6; this.pick(); }
    const T = this.ready ? this.target : null, m = this.inbound(), slow = s.react * (u.team === 1 ? 1 - .35 * (g.director.wary || 0) * s.tricks : 1); if (m) this.heed += dt; else this.heed = 0; this.role = T?.player && u.team === 1 && g.director.role ? g.director.role(u, T) : '';
    const bold = u.guard >= 100 && T; if (bold && m && this.heed > slow && m.dist < 1500 && u.flares > 0 && g.time > this.flareAt) { this.flareAt = g.time + 1.1; u.flares--; g.weapons.flare(u); g.sfx('flare', u.pos, .7); }       // behind a strong shield it does not turn away for a missile
    if (m && !bold && this.heed > slow && this.state !== 'defend' && (s.tricks < .7 || m.dist < 900 + 1500 * (1 - s.tricks))) this.go('defend', 4, true);
    if (!T && this.state !== 'defend') { this.g.director.leave(u); this.patrol(); this.lock = 0; this.avoid(); this.fly(); return; }
    let d = 1e9, ata = 3, tca = 3, vc = 0; const to = t4; if (T) { to.copy(T.pos).sub(u.pos); d = to.length(); to.multiplyScalar(1 / d); ata = ang(u.fwd, to); tca = ang(T.fwd, to); vc = -((T.vel.x - u.vel.x) * to.x + (T.vel.y - u.vel.y) * to.y + (T.vel.z - u.vel.z) * to.z); }
    // Behind the player with the nose coming on: the player's wingman calls it, and whoever turns the tables on this one is paid for it.
    if (T?.player && u.team === 1 && tca < .7 && d < 1500 && ata < .9) { if (!(g.time - (u.sixAt ?? -99) < 4)) g.onIntent?.(u, 'six'); u.sixAt = g.time; }
    // Shot to pieces: it runs for it, smoking, and comes back once. Its partner has the player for that long.
    if (T && u.team === 1 && !this.ran && u.hp < u.max * .36 && u.kind === 'viper' && this.state !== 'defend' && u.lastHit < 1) { this.ran = true; g.director.leave(u); this.go('flee', 6.5 + g.rnd() * 3, true); }
    // Someone is sitting behind me with the nose on me.
    const hunted = T && d < 1500 && Math.PI - tca < .42 && ata > 1.1; if (hunted) this.seen += dt; else this.seen = Math.max(0, this.seen - dt * .5);
    if (this.seen > s.react && !this.quick && this.cool <= 0 && ata > .7 && this.state !== 'defend' && this.state !== 'jink' && this.state !== 'break' && this.state !== 'reverse' && this.state !== 'extend' && this.state !== 'drag' && this.state !== 'flee' && this.state !== 'pass') { this.side = u.right.dot(to) > 0 ? 1 : -1; if (this.role === 'front' && s.tricks > .3 && (this.mate = this.partner(T)) && g.rnd() < .7) { g.director.leave(u); this.cool = 7 + g.rnd() * 4; this.seen = 0; this.go('drag', 4.5 + g.rnd() * 2.5, true); } else this.go(V < 150 && s.tricks > .4 ? 'extend' : 'break', 2.4 + g.rnd() * 1.6, true); }

    // Being hit with their nose on me: out of the line of fire at once, a different way every time, then back in.
    if (T && s.tricks > .6 && u.lastHit < .25 && (!u.faced || u.guard <= 0) && d < 2200 && Math.PI - tca < .12 && ata < 1.6 && g.time > (this.jinkAt || 0) && this.state !== 'defend' && this.state !== 'jink' && this.state !== 'pass') { const a = g.rnd() * 6.283; this.jx = Math.cos(a) * 1.3; this.jy = Math.sin(a) * .8 + .15; this.jinkAt = g.time + 2.6 + g.rnd() * 2; this.go('jink', .8 + g.rnd() * .7); }
    if (this.state === 'patrol') this.go('attack', 9);
    // Against the player the fight stays in front of the player. Before a head-on pass goes by, and as soon as somebody has got behind, they hop over and come down ahead.
    // Unless the player never fires: then they get behind and stay there. The one the player steers at does so last, so that there is always somebody to shoot at.
    this.free = !!T?.player && (g.nerve?.k || 0) > (u === g.selected ? .9 : .45); const P = !!T?.player && u.team === 1 && !!g.hard && !this.free, off = Math.PI - tca; if (P && this.state !== 'pass' && this.state !== 'defend') { this.away = off > 1.25 ? (this.away || 0) + dt : 0; if (this.away > .2 || off < 1.1 && vc > 180 && d < (this.burst > 0 || this.wind > 0 ? 430 : ata < .35 ? 640 : 900) && ata < 1.2) { this.away = 0; D_(g, u); this.side = t1.copy(u.pos).sub(T.pos).dot(T.right) < 0 ? -1 : 1; this.go('pass', 15); } } if (this.state !== 'pass') this.nimble(false);
    switch (this.state) {
      case 'defend': {                                                                        // across the missile's path, downhill, flares, engine back
        const q = m || this.lastM; if (m) this.lastM = m; if (!m && this.left < 3) { this.go('attack', 8); break; }
        if (q) { t1.copy(u.pos).sub(q.pos).normalize(); t2.crossVectors(t1, UP).normalize(); if (t2.dot(u.fwd) < 0) t2.negate(); const near = q.dist < 1100; if (near && s.tricks > .3) t2.addScaledVector(t1, -.75); t2.y += near ? .1 : -.28; this.dir.copy(t2).normalize(); this.gl = near ? 9 : s.g; this.want = near && q.T?.heat ? 200 : 330; if (u.flares > 0 && g.time > this.flareAt && q.dist < 2300) { this.flareAt = g.time + .38 + g.rnd() * .3; u.flares--; g.weapons.flare(u); g.sfx('flare', u.pos, .7); } } u.intent = 'defend'; if (this.left < 0) this.go('attack', 6); break; }
      case 'break': {                                                                         // hardest turn into the attacker, then see who overshoots
        if (P) { this.dir.copy(T.fwd).addScaledVector(T.right, this.side * (this.left > 1.2 ? 1.1 : -1.1)); this.dir.y = clamp(this.dir.y, -.2, .3) + .15 * Math.sin(this.phase + g.time * 2); this.dir.normalize(); this.gl = 9; this.want = clamp(T.vel.length() + 20, 220, 330); if (this.left < 0) { this.cool = 4 + g.rnd() * 4; this.seen = 0; this.go('attack', 6); } break; }
        t1.copy(u.right).multiplyScalar(this.side); t1.y = 0; t1.normalize(); this.dir.copy(to).addScaledVector(t1, 1.2); this.dir.y -= u.pos.y > 1200 ? .25 : 0; this.dir.normalize(); this.gl = 9; this.want = 250;
        if (this.left < 0) { this.cool = 5 + g.rnd() * 5; this.seen = 0; if (s.tricks > .6 && vc > 40 && d < 700) this.go('reverse', 1.6); else this.go(V < 165 ? 'extend' : 'attack', 6); } break; }
      case 'reverse': { t1.copy(u.right).multiplyScalar(-this.side); this.dir.copy(u.fwd).addScaledVector(t1, 1.4); this.dir.y += .2; this.dir.normalize(); this.gl = 9; this.want = 170; if (this.left < 0) this.go('attack', 8); break; }
      case 'extend': {                                                                        // out of energy or out of ideas: unload, dive, come back faster
        if (this.t < .3 || !this.flat) this.flat = true; this.dir.set(u.vel.x, 0, u.vel.z).normalize(); if (T) { t1.set(-to.x, 0, -to.z).normalize(); if (P) t1.addScaledVector(T.fwd, 1.5).setY(0).normalize(); this.dir.addScaledVector(t1, P ? 1.6 : .7); } this.dir.y = u.pos.y > 900 ? -.16 : .03; this.dir.normalize(); this.want = 400; this.gl = 3.5; if (this.left < 0 || (V > 330 && d > 2800)) { this.flat = false; this.go('attack', 9); } break; }
      case 'jink': { t1.crossVectors(UP, to).normalize(); this.dir.copy(to).addScaledVector(t1, this.jx).addScaledVector(UP, this.jy).normalize(); this.gl = 9; this.want = 330; this.burst = 0; if (this.left < 0) this.go('attack', 8); break; }
      // Bait: not too hard a turn, in front of the player's nose, towards the partner who is coming round.
      case 'drag': { const M = this.mate; if (this.left < 0 || !M?.alive || M.brain?.state === 'flee' || d > 2800) { this.go('attack', 8); break; } t1.copy(M.pos).addScaledVector(M.vel, 1.5).sub(u.pos).setY(0).normalize(); t2.copy(u.fwd).setY(0).normalize(); this.dir.copy(t2).multiplyScalar(.7).addScaledVector(t1, .75).addScaledVector(u.right, .3 * Math.sin(this.phase + g.time * 1.4)); this.dir.y = clamp((T.pos.y + 60 - u.pos.y) / 2200, -.14, .16) + .06 * Math.sin(this.phase + g.time * 2.1); this.dir.normalize(); this.gl = 5.5; this.want = clamp((T.vel?.length() ?? 230) + (760 - d) * .12, 205, 320); break; }
      case 'flee': { t1.set(-to.x, 0, -to.z).normalize(); if (P) t1.addScaledVector(T.fwd, 1.5).setY(0).normalize(); t2.set(u.vel.x, 0, u.vel.z).normalize(); this.dir.copy(t2).addScaledVector(t1, .8).addScaledVector(u.right, .4 * Math.sin(this.phase + g.time * 1.9)).normalize(); this.dir.y = u.pos.y > 700 ? -.14 : .02; this.dir.normalize(); this.gl = 5; this.want = 300; if (this.left < 0 || d > 5200) { this.s.err *= 1.25; this.go('attack', 9); } break; }
      // Over the top of the player and down in front of them, then away ahead in swings, where they can have a go at it. Far enough out it turns in again.
      case 'pass': {
        if (!P) { this.nimble(false); this.go('attack', 8); break; }          // it was for the player, and now this one is after somebody else
        const h = Math.max(120, T.vel.length()), F = t5.copy(T.vel).addScaledVector(T.acc, 2.2).normalize(); const bend = T.acc.dot(T.right) / h; if (Math.abs(bend) > .1 && off > 1.2) this.side = Math.sign(bend);          // on the inside of the player's turn
        F.y = clamp(F.y, -.3, .3); F.normalize(); if (off < 1) g.campaign?.lean?.(F); const on = t2.copy(u.pos).sub(T.pos).dot(F), with_ = u.vel.dot(F) / V, w = Math.sin(this.phase + g.time * 1.1); this.lock = 0;
        // The player is coming round onto this one already: then it only holds its course, a little outwards, until the nose has arrived.
        const yaw = T.acc.dot(T.right) * (t2.copy(u.pos).sub(T.pos).dot(T.right) > 0 ? 1 : -1) / h; if (yaw > .12 && off > .5 && off < 2.1 && d < 2600 && with_ > -.3) { this.nimble(true); this.dir.copy(T.fwd).addScaledVector(T.right, t2.dot(T.right) > 0 ? .75 : -.75); this.dir.y = clamp((T.pos.y + 60 - u.pos.y) / 900, -.25, .25); this.dir.normalize(); this.gl = 14; this.want = h + 40; u.f.ram = 0; u.f.spec.drag = this.base.drag * (V > this.want + 25 ? 5 : .7); this.shown = 0; if (this.left < 0) this.go('attack', 8); break; }
        if (with_ < .1 && on < 1500) { this.nimble(true); this.dir.copy(F).multiplyScalar(.55).addScaledVector(UP, clamp((420 - u.pos.y + T.pos.y) / 420, -.35, .85)).addScaledVector(T.right, this.side * .45).normalize(); this.gl = 24; this.want = 280; u.f.ram = 0; this.shown = 0; if (this.left < 0) this.go('attack', 8); break; }          // a half loop, out of the way
        const back = on < 380; this.nimble(back); if (!back) this.shown = (this.shown || 0) + dt; else this.shown = 0; const out = back ? 620 : Math.min(2500, 760 + 110 * this.shown + 300 * Math.max(0, this.shown - 4.5 + 2 * s.tricks));
        t1.copy(T.pos).addScaledVector(F, out).addScaledVector(T.right, back ? this.side * 150 : (150 + out * .16) * w).addScaledVector(UP, back ? 130 : 40 + 60 * Math.cos(this.phase + g.time * .8)); const far = t1.distanceTo(u.pos); t1.addScaledVector(T.vel, clamp(far / (V + 120), .4, 3)).sub(u.pos); this.dir.copy(t1).normalize(); this.want = back ? h + clamp(190 - on * .3, 90, 420) : clamp(h + 30 + (out - on) * .3, 190, 520); this.gl = back ? 14 : 7; if (back) { this.want = Math.min(this.want, h + 40 + 420 * smooth(.9, .3, ang(u.fwd, this.dir))); u.f.ram = V < this.want ? 1 : 0; u.f.spec.drag = this.base.drag * (V > this.want + 25 ? 5 : .7); } else if (out - on > 150) { u.f.ram = 1; u.f.spec.wet = this.base.wet * 4; } else u.f.ram = 0;
        if (this.left < 0 || on > 2150 && this.shown > 2 || this.shown > 7 + 3 * (1 - s.bold)) { this.nimble(false); this.rest = Math.min(this.rest, .2); D_(g, u); g.director.join(u); this.go('attack', 8); } break; }
      case 'yoyo': { this.dir.copy(to).addScaledVector(UP, 1.15).normalize(); this.want = 240; if (this.left < 0) this.go('attack', 8); break; }
      case 'low': { this.dir.copy(to).addScaledVector(T.vel, .9 / Math.max(60, T.vel.length())); this.dir.y -= .22; this.dir.normalize(); this.want = 400; if (this.left < 0) this.go('attack', 8); break; }
      default: this.fight(dt, T, d, ata, tca, vc, to); this.corner(); if (P && ata > .45 && d > 750 && off < 1.2 && this.state === 'attack') { this.nimble(true); this.gl = clamp(V / 14, 9, 20); this.want = 290; u.f.ram = 1; }          // in front, it swings round to face the player at once
    }
    if (T && this.state !== 'defend') { const close = d / Math.max(60, vc); if (vc > 0 && close < 1.5 && d < 700) { t1.copy(T.pos).addScaledVector(T.vel, close).sub(t2.copy(u.pos).addScaledVector(u.vel, close)); if (t1.length() < 55) { this.dir.copy(u.fwd).addScaledVector(u.right, (t1.dot(u.right) > 0 ? -1 : 1) * .9).addScaledVector(UP, .5).normalize(); this.path = true; this.gl = 9; this.trigger = false; } } }
    this.avoid(this.state === 'defend' ? 60 : 90); this.fly();
  }

  fight(dt, T, d, ata, tca, vc, to) {
    const { u, g, s } = this, V = u.f.tas, w = g.weapons, D = g.director, role = this.free ? '' : this.role;
    // The hook: round the outside to a place behind and above the player, on the side they like to turn to. In that place, or with a shot on the way, it attacks.
    if (role === 'hook' && !this.free && !(g.hard && d > 400 && d < 2500 && this.set) && !(tca < .8 && d < 1800) && !(ata < .3 && d < 1300) && !(D.press && d < 2600)) {
      if (g.hard) { const h = Math.max(60, T.vel.length()), off_ = Math.PI - tca; t1.copy(T.pos).addScaledVector(T.vel, 1500 / h).addScaledVector(T.right, this.side * 900); t1.y += 260; const far = t1.distanceTo(u.pos); this.set = far < 500 || off_ < .9 && d > 1200 && d < 2500; t1.addScaledVector(T.vel, clamp(far / (V + 90), .4, 4)).sub(u.pos); this.dir.copy(t1).normalize(); this.want = clamp(h + 25 + (far - 250) * .13, 210, 420); this.gl = Math.min(8, s.g + 1); u.intent = 'hook'; this.hold = 0; this.lock = Math.max(0, this.lock - dt * 2); u.f.ram = smooth(700, 1500, far); return; }
      const h = Math.max(60, T.vel.length()), side = Math.abs(D.lean) > .12 ? Math.sign(D.lean) : this.side, ahead = smooth(1.5, 2.5, tca); t1.copy(T.pos).addScaledVector(T.vel, -950 / h).addScaledVector(T.right, side * (260 + 900 * ahead)); t1.y += 230 + 200 * ahead; const far = t1.distanceTo(u.pos); t1.addScaledVector(T.vel, clamp(far / (V + 90), .4, 4)).sub(u.pos); this.dir.copy(t1).normalize(); this.want = clamp(h + 25 + (far - 250) * .13, 210, 420); this.gl = Math.min(8, s.g + 1); u.intent = 'hook'; this.hold = 0; this.lock = Math.max(0, this.lock - dt * 2); if (u.team === 1) u.f.ram = smooth(1100, 2200, far); return;
    }
    const turn = u.team === 0 || !T.player || (role !== 'wide' || g.hard && D.on.has(u)) && D.join(u);
    if (!turn) {                                                                               // not my turn: across the player's way, from one side to the other, and never far
      const bold = s.tricks < .8, h = Math.max(60, T.vel.length()); t1.copy(T.pos).addScaledVector(T.vel, (bold ? 1500 : g.hard ? 1700 : 900) / h).addScaledVector(T.right, this.side * (bold ? 600 : g.hard ? 900 : 1500)); t1.y += bold ? 90 : g.hard ? 260 : 420; const far = t1.distanceTo(u.pos); if (far < 520 || t2.copy(u.pos).sub(t1).dot(T.right) * this.side > 200) this.side = -this.side;
      t1.addScaledVector(T.vel, clamp(far / (V + 80), .4, 4.5)).sub(u.pos); this.dir.copy(t1).normalize(); if (d < 420 && vc > 0) this.dir.addScaledVector(to, -.9).normalize(); this.want = clamp(h + (far - 500) * .08, 210, 410); this.gl = 6.5; u.intent = 'flank'; this.hold = 0; this.lock = 0; return;
    }
    if (d < 2000) this.hold += dt; if (u.team === 1 && this.hold > 9 + s.bold * 12) { this.hold = 0; D.leave(u); if (d < 1500 && !D.press && !g.hard) { this.go('extend', 4.5, true); return; } }            // had its turn: out, unless it is far out already
    // Seeker first, if there is something to shoot.
    const M = MISSILES.sting; if (u.missiles > 0 && this.shot <= 0 && ata < M.cone * 1.9 && d > M.min + 150 && d < M.range * .85 * (T.sig ?? 1) && (tca < 1.2 || vc > 200)) { this.lock += dt / (M.lock * .75); if (T.player) g.painted(u, this.lock); if (this.lock >= 1 && (!T.player || g.director.mayShoot(T))) { this.lock = 0; this.shot = (this.style === 'marksman' ? 6 : 9) + g.rnd() * 6; u.missiles--; g.director.shotAt = g.time; u.point(0, -.8, -1, t1); w.launch(u, 'sting', T, t1, u.fwd, 14); g.sfx('missile', u.pos, 1); g.onIntent?.(u, 'missile'); this.go('attack', 5); } } else this.lock = Math.max(0, this.lock - dt * 2);
    const Y = this.y, tail = role === 'hook' && tca < 1; const stage = u.team === 1 && T.player && !!g.hard && !this.free; if (!stage && tca > 2.5 && ata < .5 && d < 1500 && d > 600 && s.tricks > .4 && D.seen?.face > 1) { this.go('yoyo', 1.6, true); return; }            // nose to nose has cost them too much
    if (this.style === 'marksman' && d < Y.leave && ata > .5 && this.hold > 2) { this.hold = 0; this.go('extend', Y.out, true); return; }
    if (!stage && V < 135 && tca > .6 && s.tricks > .3 && d < 2200) { this.go('extend', 4.5, true); return; }
    if (stage && d < 1250 && ata > 1.5 && Math.PI - tca < 1) { D.leave(u); this.shown = 4.5; this.left = 0; this.go('pass', 12); return; }          // too near to come round: away ahead first
    if (!stage && d < 1000 && vc > 130 && tca > .9 && ata < 1.1 && s.tricks > .4 && this.t > 1.5 && g.rnd() < .05) { this.go('yoyo', 1.9, true); return; }
    if (tca < .8 && vc < -10 && d > 1000 && d < 2600 && s.tricks > .4 && u.pos.y > 700 && g.rnd() < .04) { this.go('low', 2.4, true); return; }
    if (u.team === 1) u.f.ram = smooth(900, 1700, d);
    u.intent = d > 2600 ? 'intercept' : 'attack';
    if (d > 2600) { const t = d / Math.max(200, V + 60); this.dir.copy(T.pos).addScaledVector(T.vel, Math.min(t, 7)).sub(u.pos); this.dir.y += 200; this.dir.normalize(); this.want = 420; return; }
    const tof = lead(u.pos, u.vel, T, u.gun.t, t2);
    const reach = vc > 260 ? 1900 : 1300;                                                       // nose to nose the shells arrive sooner: open up from further out
    if (ata < .7 && d < reach + 200 && tof > 0) {
      this.gl = d < 1000 ? 9 : s.g + 1;
      // nose on the lead point, with a wander that settles the longer it holds the target
      this.path = false; u.f.ctl.gain = 1 + .5 * s.tricks; this.gunT += dt; const e = s.err * (1 + 1.6 * Math.exp(-this.gunT / 1.6)) * (1 + .12 * Math.abs(T.f?.nz ?? 1)) * (T.player && T.hp < T.max * .35 ? 1.3 : 1), p = this.phase + g.time, off = this.first ? .011 : 0; this.dir.copy(t2).addScaledVector(u.right, off * this.side + e * (Math.sin(p * 1.31) + .5 * Math.sin(p * 3.1))).addScaledVector(u.up, e * (Math.sin(p * 1.7 + 2) + .5 * Math.sin(p * 2.6))).normalize();
      this.want = clamp((T.vel?.length() ?? 200) + Y.pass + (tail ? 38 : 0) + (d - 420) * .16, Y.slow, Y.fast + (tail ? 30 : 0)); this.rest -= dt; const on = ang(u.fwd, t2);
      // lined up: it winds up first, and everybody can see that, then it fires one burst
      // Sitting behind somebody who turns too hard to be led, it does not wait for the perfect shot: it fires what it has. Those shells go by behind a turning jet and into one that flies straight.
      if (T.player && ata < .17 && tca < 1.25 && d < 1150) this.itch += dt; else this.itch = Math.max(0, this.itch - dt * 2); const itchy = this.itch > 1.5 - .7 * s.tricks || stage && vc > 60 && on < .13;
      // the barrels give a little towards the mark, wander and all
      this.gunDir.copy(u.fwd); const give = .012 + .006 * s.tricks, o = ang(u.fwd, this.dir); if (o > 1e-4) this.gunDir.lerp(this.dir, Math.min(1, give / o)).normalize();
      if (this.burst > 0) { u.tell = 1; this.burst -= dt; this.trigger = (on < .07 || this.loose && ata < .24) && !(D.easing && T.player); if (this.burst <= 0) { this.rest = stage ? .15 : .45 + g.rnd() * .9; this.first = false; this.warnAt = g.time; } }
      else if (this.rest < 0 && (on < (stage && vc > 150 ? .05 : .016) + 11 / d + s.err + off || itchy) && d < reach * eye(T) && !(D.easing && T.player)) { this.wind += dt; if (!this.told) { this.told = true; if (T.player && s.tell) { g.tell?.(u); this.first = u.team === 1 && s.tricks < 1 && g.time - this.warnAt > 7; } } if (this.wind >= s.tell) { this.loose = itchy; this.burst = s.burst * (stage ? 1.3 : itchy ? .7 : 1); this.wind = 0; this.told = false; this.trigger = true; } u.tell = this.burst > 0 ? 1 : s.tell ? Math.min(1, this.wind / s.tell) : 0; } else { this.wind = Math.max(0, this.wind - dt * .6); if (!this.wind) this.told = false; }
      if (d < (this.style === 'marksman' ? 300 : Y.leave) && vc > 20) this.go('extend', Y.out + g.rnd());
    } else {
      this.gunT = 0; this.burst = 0; const lag = d < 900 && vc > 60 ? -.55 : tca < .7 ? .35 : 0; this.dir.copy(T.pos).addScaledVector(T.vel, lag).sub(u.pos).normalize(); this.want = d > 1500 ? Math.max(360, Y.fast + 40) : clamp((T.vel?.length() ?? 200) + (d - 500) * .12, 165, 330);
    }
  }
  // Somebody of ours who is free to come round while I keep the player busy.
  partner(T) { let b = null, s = 4200; for (const q of this.g.units) { if (q === this.u || q.team !== 1 || !q.alive || q.gone || q.brain?.role !== 'hook') continue; const d = q.pos.distanceTo(T.pos); if (d < s) { s = d; b = q; } } return b; }
  patrol() {
    const { u, g } = this, L = this.leader; u.intent = 'patrol'; this.state = 'patrol'; this.nimble(false); if (L?.alive && this.slot) { this.keep(L, ...this.slot); return; }
    if (this.route) { const q = this.route[this.leg || 0]; t1.set(q[0], q[1], q[2]).sub(u.pos); if (t1.length() < 900) this.leg = ((this.leg || 0) + 1) % this.route.length; this.dir.copy(t1).normalize(); this.want = this.cruise || 230; this.gl = 4; return; }
    const h = this.home; if (h) { t1.copy(h).sub(u.pos); const d = Math.hypot(t1.x, t1.z); t2.set(-t1.z, 0, t1.x).multiplyScalar(this.side / Math.max(1, d)); this.dir.copy(t1).multiplyScalar(clamp((d - 1500) / 1500, -.5, 1) / Math.max(1, d)).add(t2); this.dir.y = clamp((h.y - u.pos.y) / 800, -.35, .35); this.dir.normalize(); } else { this.dir.set(u.vel.x, clamp((1200 - u.pos.y) * .1, -30, 30), u.vel.z).normalize(); } this.want = 230; this.gl = 4;
  }
  // Every physics step: the gun follows the nose.
  act(dt) { const u = this.u; u.point(.6, .2, -6, t1); if (u.gun && this.g.weapons.fire(u, u.gun, t1, this.gunDir, u.vel, dt, this.trigger && u.alive)) { if (this.g.time > (this.bang || 0)) { this.bang = this.g.time + .11; this.g.fx.muzzle(t1, u.fwd); this.g.sfx('enemygun', u.pos, .55, u.id); } } }
}

// A gun on a mount: follows the lead point as fast as it can turn, fires in bursts.
export class Mount {
  constructor(x, y, z, type, facing, arc, o = {}) { this.at = [x, y, z]; this.gun = new Gun(type); this.face = facing; this.arc = arc; this.dir = new Vector3(0, 0, 1); this.err = o.err ?? .016; this.range = o.range ?? 1300; this.t = Math.random() * 2; this.on = 1.0; this.off = 1.5; this.phase = Math.random() * 9; this.part = o.part || null; this.rate = 1.6; this.hot = false; this.bang = 0; }
  step(u, g, T, dt) {
    let go = false; const P = this.part ? u.part(this.part) : null; if (u.alive && T?.alive && !P?.dead) {
      u.point(...this.at, t1); const d = T.pos.distanceTo(t1); if (d < this.range * 1.25) { const tof = lead(t1, u.vel, T, this.gun.t, t2); if (tof > 0) { const f = this.face; t3.set(u.right.x * f[0] + u.up.x * f[1] - u.fwd.x * f[2], u.right.y * f[0] + u.up.y * f[1] - u.fwd.y * f[2], u.right.z * f[0] + u.up.z * f[1] - u.fwd.z * f[2]);
        const e = this.err * (1 + .25 * Math.max(0, Math.abs(T.f?.nz ?? 1) - 1)), p = this.phase + g.time; t2.x += e * (Math.sin(p * 2.1) + .6 * Math.sin(p * 5.3)); t2.y += e * (Math.sin(p * 1.7 + 1) + .6 * Math.sin(p * 4.1)); t2.z += e * Math.cos(p * 2.4); t2.normalize(); const k = 1 - Math.exp(-dt * this.rate * 2.2); this.dir.lerp(t2, k).normalize();
        this.t += dt; const c = this.t % (this.on + this.off); go = c < this.on && d < this.range * eye(T) && ang(t2, t3) < this.arc && ang(this.dir, t2) < .05; } }
    }
    if (g.weapons.fire(u, this.gun, t1, this.dir, u.vel, dt, go) && g.time > this.bang) { this.bang = g.time + .13; g.fx.muzzle(t1, this.dir); g.sfx('enemygun', u.pos, .6, u.id); }
  }
}

// Four engines, three gun turrets, one idea: reach the city.
export class Bomber extends Pilot {
  constructor(u, g, o = {}) { super(u, g); this.goal = o.goal; this.route = o.route || []; this.leg = 0; this.cruise = o.speed || 205; this.alt = o.alt || 1150; this.dropped = false; this.onDrop = o.onDrop || (() => {}); this.turn = o.orbit || 0; const e = o.err ?? .015; this.mounts = [new Mount(0, 3.4, 8, 'turret', [0, 1, .5], 1.5, { err: e }), new Mount(0, .5, 19, 'turret', [0, 0, 1], .9, { err: e }), new Mount(0, -3.4, 4, 'turret', [0, -1, .3], 1.4, { err: e })]; u.intent = 'bombing run'; }
  think() {
    const { u, g } = this, q = this.route[this.leg] || this.goal; let x = q.x - u.pos.x, z = q.z - u.pos.z; const d = Math.hypot(x, z); this.dist = Math.hypot(this.goal.x - u.pos.x, this.goal.z - u.pos.z);
    if (this.turn) { const k = clamp((d - this.turn) / this.turn, -1, 1); const X = x / d, Z = z / d; x = X * k - Z; z = Z * k + X; } else if (this.route[this.leg] && d < 900) this.leg++;
    if (!this.turn && !this.dropped && this.dist < 700) { this.dropped = true; this.onDrop(u); this.goal = { x: u.pos.x + u.fwd.x * 40000, z: u.pos.z + u.fwd.z * 40000 }; }
    const l = Math.hypot(x, z) || 1, dead = u.f.dmg.engine; this.dir.set(x / l, clamp((this.alt * (dead < .5 ? .6 : 1) - u.pos.y) / 1800, -.12, .12), z / l).normalize(); this.want = this.cruise * (.55 + .45 * dead); this.gl = 2; this.path = true; this.avoid(140); this.fly(); u.f.ctl.brake = 0;
  }
  act(dt) { for (let i = 0; i < 3; i++) this.mounts[i].step(this.u, this.g, this.g.player, dt); }
}

// Radar and missiles, on a ship or on a hill. It can only shoot at what it can see.
export class Battery {
  constructor(u, g, o = {}) {
    this.u = u; this.g = g; this.route = o.route || null; this.leg = 0; this.speed = o.speed || 0; this.heading = o.heading || 0; this.lock = 0; this.cool = 4 + g.rnd() * 5; this.range = o.range || (u.k.ship ? 9000 : 7500); this.pause = o.pause || 11; this.see = 0; this.next = 0; this.left = 1e9; this.y = o.y || 0; this.sink = 0; this.seen = false; u.face(this.heading);
    this.mounts = u.k.ship && u.kind === 'destroyer' ? [new Mount(0, 14, -28, 'ciws', [0, .7, -.7], 1.7, { err: .017, range: 1750, part: 'ciws_1' }), new Mount(0, 16, 20, 'ciws', [0, .7, .7], 1.7, { err: .017, range: 1750, part: 'ciws_2' })] : []; for (const m of this.mounts) { m.on = .9; m.off = 1.3; }
  }
  think(dt) {
    const { u, g } = this, P = g.player, w = g.world; if (!u.alive) return;
    if (this.route && this.speed) { const q = this.route[this.leg], x = q[0] - u.pos.x, z = q[1] - u.pos.z; if (Math.hypot(x, z) < 260) this.leg = (this.leg + 1) % this.route.length; let d = Math.atan2(x, -z) - this.heading; d = ((d + Math.PI * 3) % (Math.PI * 2)) - Math.PI; this.heading += clamp(d, -.022 * dt * 2, .022 * dt * 2); u.face(this.heading); u.vel.set(u.fwd.x * this.speed, 0, u.fwd.z * this.speed); }
    const noRadar = u.part('radar')?.dead; if (g.time > this.next) { this.next = g.time + .22; const d = P.pos.distanceTo(u.pos); this.seen = P.alive && !noRadar && d < this.range * (P.sig ?? 1) && !w.hit(t1.copy(u.pos).setY(u.pos.y + (u.k.ship ? 30 : 7)), P.pos, null); this.d = d; }
    const clutter = P.pos.y - w.ground(P.pos.x, P.pos.z) < 55 && this.d > 1500 ? .3 : 1; this.lock = clamp(this.lock + (this.seen ? dt / MISSILES.spike.lock * clutter : -dt * .8), 0, 1); this.cool -= dt; u.intent = this.lock > 0 ? 'tracking' : 'searching'; if (this.lock > .05) g.painted(u, this.lock);
    if (this.lock >= 1 && this.cool <= 0 && this.d > MISSILES.spike.min && g.director.mayShoot(P)) {
      let at = null; for (const n of ['launcher_1', 'launcher_2']) { const p = u.part(n); if (p && !p.dead) { at = p; if (g.rnd() < .5) break; } } if (u.kind === 'sam') at = u.parts[0]; if (!at) return;
      this.cool = this.pause * (.8 + g.rnd() * .5); this.lock = .35; g.director.shotAt = g.time; u.point(at.x, at.y + 5, at.z, t1); t2.copy(P.pos).sub(t1).normalize(); t2.y = Math.max(.5, t2.y + .35); t2.normalize(); g.weapons.launch(u, 'spike', P, t1, t2, 35); g.fx.flash(t1, 60); g.fx.smoke(t1, t3.set(0, 6, 0), 5, 0); g.sfx('missile', u.pos, 1); g.onIntent?.(u, 'launch');
    }
    // point defence swats at missiles that come close
    if (this.mounts.length && !noRadar) for (const m of g.weapons.missiles) if (m.on && m.team !== u.team && m.target === u && m.dist < 1500) for (const k of this.mounts) if (!u.part(k.part).dead && g.rnd() < dt * .16) { u.point(...k.at, t1); t2.copy(m.pos).sub(t1).normalize(); for (let i = 0; i < 6; i++) g.weapons.shell(u, k.gun.t, t1, t2, u.vel, i * .02, true); g.fx.explosion(m.pos, .4); g.weapons.lose(m, 'gun'); g.weapons.drop(m); g.onIntent?.(u, 'swat'); return; }
  }
  act(dt) { const u = this.u; if (u.vel.x || u.vel.z) { u.pos.x += u.vel.x * dt; u.pos.z += u.vel.z * dt; } if (u.alive) for (const m of this.mounts) m.step(u, this.g, this.g.player, dt); }
}
