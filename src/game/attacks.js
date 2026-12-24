// The nine kinds of attack that free roam can start anywhere. Each is a plain record; `r` is the Roam, `e` the running attack:
//   e.x, e.z, e.at (top of the place), e.wave, e.str (share of it still standing, 1..0), e.left seconds, e.d own data, e.mark (where the HUD points)
//   start: put it in the sky when the player comes near; it must respect e.str and e.left, for the player may have been away.
//   step: true when beaten. stop: the player left, or it is over. own: the attack keeps its own clock while it is on stage.
import { Vector3 } from 'three';
import { Hive } from './swarm.js';
import { Manta, Stage } from './manta.js';
import { Serpent } from './serpent.js';
import { WATER } from './places.js';

const v1 = new Vector3(), v2 = new Vector3(), clamp = (v, a, b) => v < a ? a : v > b ? b : v, D = 180 / Math.PI, LEG = [[0, -100], [-88, 50], [88, 50]];
const skill = (W, i = 0) => W + i > 12 ? 'ace' : W + i > 8 ? 'veteran' : W + i > 4 ? 'regular' : 'rookie';
// Fighters that come with the bigger attacks.
const escort = (r, e, n, y = 1200) => { if (n <= 0) return; const a = r.g.rnd() * 6.28, s = Array.from({ length: n }, (_, i) => skill(e.wave - 2, i)); r.flight(n, 'viper', null, e.x + Math.sin(a) * 5200, y, e.z - Math.cos(a) * 5200, a * D + 180, s, { v: 250, home: new Vector3(e.x, y, e.z) }); };
const flock = (r, e, n, o = {}) => { const g = r.g, W = e.wave, S = g.swarm({ goal: e.at, first: o.first ?? 13, every: clamp(8.6 - W * .32, 3.6, 9), divers: W > 7 ? 2 : 1, guns: Math.min(.4, .1 + W * .02), radius: o.radius || 560, height: o.height || 230, onStrike: u => r.strike(e, u, 1.7) }); S.mine = true; for (let i = 0, a = g.rnd() * 6; n > 0; i++, n -= 9, a += 1.7) S.burst(Math.min(9, n), e.x + Math.cos(a) * (1300 + i * 170), e.at.y + 260 + i * 34, e.z + Math.sin(a) * (1300 + i * 170), a - 1.57, 26, 170); return S; };
// Whoever circles over the place sets it alight from time to time.
const scorch = (r, e, g, u, color, dt) => { const q = e.d; if ((q.shot = (q.shot ?? 5) - dt) > 0) return; q.shot = 8; if (Math.hypot(u.pos.x - e.x, u.pos.z - e.z) > 900) return; g.fx.beam(v1.copy(u.pos), e.at, 1.8, color, .5); r.hurt(e.city, .6, e.at); };

export const ATTACKS = {
  swarm: {
    name: 'Drone swarm', title: 'Stop the drones', from: 1, secs: 142, blow: 22,
    say: ['Drones over $. A whole cloud of them, diving one by one.', 'A swarm is on $. Shoot the ones that dive first.'], won: ['Sky is clear. $ is still there.', 'That was the last of them. $ is waving at you.'],
    detail: e => 'Shoot the red ones first: they are diving',
    start(r, e, g) { const full = Math.min(54, 15 + e.wave * 3), n = Math.max(4, Math.round(full * e.str)); e.of = full; e.d.s = flock(r, e, n); if (e.wave > 5) escort(r, e, e.wave > 9 ? 2 : 1); },
    step(r, e) { const n = e.d.s.left; e.done = e.of - n; e.str = clamp(n / e.of, .06, 1); return n <= 1; },
  },
  bombers: {
    name: 'Bombers', title: 'Stop the bombers', from: 2, secs: 105, blow: 24, own: true,
    say: ['Bombers, high and heavy, on a straight line to $.', 'Bombers on the way to $. One bomb each.'], won: ['Bombers are down. $ never even heard them.', 'Nothing dropped on $. Beautiful.'],
    detail: e => 'Shoot them down before they drop their bombs', clock: () => 'Next bomb falls',
    start(r, e, g) { const W = e.wave, of = e.of = 1 + (W > 3) + (W > 8) + (W > 13), n = Math.max(1, Math.round(of * e.str)), q = e.d, a0 = q.a ??= g.rnd() * 6.28; q.b = []; q.bomb = null; q.hits ||= 0; for (let i = 0; i < n; i++) { const v = 172, a = a0 + i * .5, R = Math.max(5200, (Math.max(e.left, 26) + i * 24) * v + 700), y = 1150 + i * 120, x = e.x + Math.sin(a) * R, z = e.z - Math.cos(a) * R, u = g.spawn('anvil', x, y, z, a + Math.PI, v); r.bomb(u, { x: e.x, z: e.z }, y, v, b => { q.bomb = b; }); u.name = 'Bomber ' + (of - n + i + 1); q.b.push(u); } if (W > 2) { const b = q.b[0], S = g.swarm({ guns: .16 }); S.burst(Math.min(18, 5 + W), b.pos.x - Math.sin(a0) * 700, b.pos.y + 40, b.pos.z + Math.cos(a0) * 700, a0 + Math.PI, 30, 175); } if (W > 4) escort(r, e, 1 + (W > 9), 1600); },
    step(r, e, g, dt) {
      const q = e.d; let near = null, t = 1e9, n = 0; for (const u of q.b) if (u.alive && !u.brain.dropped) { n++; const s = Math.max(0, (Math.hypot(u.pos.x - e.x, u.pos.z - e.z) - 700) / Math.max(60, u.f.tas)); if (s < t) { t = s; near = u; } } e.str = clamp(n / e.of, .1, 1); e.done = e.of - n; const B = q.bomb;
      if (B) { const h = g.world.roof(B.pos.x, B.pos.z); e.left = clamp((B.pos.y - h) / 80, .1, 20); e.mark.copy(B.pos); if (!B.alive || B.gone) { q.bomb = null; r.bonus('bomb', 'Shot down the bomb itself', 500); } else if (B.pos.y < h + 5) { B.alive = false; B.gone = true; q.bomb = null; q.hits++; g.fx.explosion(B.pos, 6); g.impact('large', B.pos); r.hurt(e.city, 22, v1.copy(B.pos), true); if (!r.events.includes(e)) return false; g.say('HALE', 'That one got through.'); } return false; }
      if (near) { e.left = Math.max(t, .1); e.mark.copy(near.pos); return false; } if (q.hits > 0) { e.str = 0; e.A.spent(r, e); return false; } return true;
    },
    spent(r, e) { r.g.say('HALE', 'The rest are down. It was one bomb too many.'); r.drop(e); r.next = 11; r.keep(); },
  },
  nest: {
    name: 'Launcher nest', title: 'Destroy the launchers', from: 3, needs: 'g', secs: 195, blow: 24,
    say: ['Launchers have dug in around $. They are firing at anything that moves.', 'Missile launchers on the ground at $. Stay below the roofs and they cannot see you.'], won: ['All launchers burning. Ambulances are rolling into $.', '$ is open again. That was some low flying.'],
    detail: () => 'Stay low: behind buildings they cannot see you',
    start(r, e, g) { const of = e.of = Math.min(8, 3 + (e.wave >> 1)), q = e.d; q.u = []; const n = Math.max(1, Math.round(of * e.str)); q.a ??= g.rnd() * 6.28; for (let i = 0; i < n; i++) { const a = q.a + i * 2.4, R = 420 + i * 240, u = r.battery('sam', e.x + Math.cos(a) * R, e.z + Math.sin(a) * R, { range: 5200, pause: clamp(13 - e.wave * .4, 7, 13) }); u.name = 'Launcher ' + (of - n + i + 1); q.u.push(u); } if (e.wave > 5) flock(r, e, 10, { first: 20 }); },
    step(r, e, g, dt) { const q = e.d; let n = 0, b = null, d = 1e18; for (const u of q.u) if (u.alive && !u.gone) { n++; const k = u.pos.distanceToSquared(g.player.pos); if (k < d) { d = k; b = u; } } e.done = e.of - n; e.str = clamp(n / e.of, .1, 1); if (b) { e.mark.copy(b.pos); e.mark.y += 14; } if (n && (q.shot = (q.shot ?? 6) - dt) <= 0) { q.shot = 7; const u = b && q.u[Math.floor(g.rnd() * q.u.length)]; if (u?.alive) { v1.copy(u.pos).setY(u.pos.y + 4); g.fx.beam(v1, e.at, 1.6, 0xff7a30, .5); r.hurt(e.city, .9, e.at); } } return n === 0; },
  },
  hive: {
    name: 'Hive', title: 'Bring down the hive', from: 5, secs: 170, blow: 30, own: true,
    say: ['A hive, low and slow, and it is heading for $.', 'Something big is casting a shadow on the way to $. It is a hive.'], won: ['The hive is coming down. $ will need a very large broom.', 'It is breaking up! $ is safe.'],
    detail: e => 'Hold Blaster, let go when a bay glows', clock: () => 'The hive arrives',
    start(r, e, g) { const q = e.d, a = q.a ??= g.rnd() * 6.28, v = 56, R = Math.max(1500, e.left * v + 260), x = e.x + Math.sin(a) * R, z = e.z - Math.cos(a) * R, S = q.s = flock(r, e, 12 + Math.min(18, e.wave)); const u = q.u = g.spawn('hive', x, 430 + e.at.y * .3, z, 0, 0); const B = u.brain = new Hive(u, g, { goal: e.at, speed: v, alt: 430 + e.at.y * .3, swarm: S, most: Math.min(46, 26 + e.wave), heading: a + Math.PI, onArrive: () => { q.here = true; } }); e.of = B.pairs; const gone = Math.round((1 - e.str) * B.pairs); for (let i = 0; i < gone; i++) for (const k of [i * 2, i * 2 + 1]) { const p = B.bays[k]; p.dead = p.immune = true; p.hp = 0; } },
    step(r, e, g) { const u = e.d.u, B = u.brain; if (!u.alive) return true; let n = 0; for (const p of B.bays) if (!p.dead) n++; n /= 2; e.done = e.of - n; e.str = clamp(n / e.of, .15, 1); e.left = Math.max(.1, B.eta); e.mark.copy(u.pos); if (e.d.here) { e.d.here = false; e.left = 0; } return false; },
  },
  wraiths: {
    name: 'Wraith squadron', title: 'Beat the Wraiths', from: 7, secs: 175, more: W => (W > 8 ? 60 : 0) + (W > 9 ? 70 : 0),      // aces carry a shield, and then there are three
    blow: 22,
    say: ['Wraiths over $. Aces, all of them. They are waiting for you.', 'Black jets circling $. It is the Wraith squadron, and they called you by name.'], won: ['The Wraiths are gone. People at $ are climbing out on the roofs to cheer.', 'Nobody beats Wraiths over a city. Except, apparently, you.'],
    detail: e => 'Dodge when they fire, then hit back',
    start(r, e, g) { const of = e.of = e.wave > 9 ? 3 : 2, n = Math.max(1, Math.round(of * e.str)), a = g.rnd() * 6.28, q = e.d; g.director.max = 2; q.u = r.flight(n, 'ace', null, e.x + Math.sin(a) * 3800, 1100, e.z - Math.cos(a) * 3800, a * D + 180, e.wave > 8 ? 'ace' : 'veteran', { v: 260, home: new Vector3(e.x, 1000, e.z), names: ['Wraith 1', 'Wraith 2', 'Wraith 3'] }); if (e.wave > 6) escort(r, e, 1); },
    step(r, e, g, dt) { const q = e.d; let n = 0, b = null, d = 1e18; for (const u of q.u) if (u.alive && !u.gone) { n++; const k = u.pos.distanceToSquared(g.player.pos); if (k < d) { d = k; b = u; } } e.done = e.of - n; e.str = clamp(n / e.of, .3, 1); if (b) e.mark.copy(b.pos); if (n && (q.shot = (q.shot ?? 8) - dt) <= 0) { q.shot = 9; v1.copy(b.pos); g.fx.beam(v1, e.at, 1.4, 0xff4030, .4); r.hurt(e.city, .9, e.at); } return n === 0; },
  },
  mantas: {
    name: 'Mantas', title: 'Shoot the Mantas', from: 4, model: 'manta', secs: 135, blow: 20,
    say: ['Mantas over $. Wings as wide as a street, and full of fire.', 'Something is circling $ like a shark. More than one of them. Mantas.'], won: ['The last Manta is down. $ has its sky back.', 'No more wings over $. Clean work, Comet.'],
    detail: () => 'Slip between the pearls, or roll through',
    start(r, e, g) { const of = e.of = e.wave > 8 ? 3 : 2, n = Math.max(1, Math.round(of * e.str)), q = e.d; let y = e.at.y; for (let i = 0; i < 24; i++) y = Math.max(y, g.world.roof(e.x + Math.sin(i * .262) * 330, e.z - Math.cos(i * .262) * 330)); const S = new Stage(g, undefined, undefined, { x: e.x, y: y + 130, z: e.z }), k = 1.1 + .04 * (e.wave - 4); q.u = []; for (let i = 0; i < n; i++) { const u = g.spawn('manta', e.x, y + 130, e.z, 0, 0); u.brain = new Manta(u, g, S, { slot: i, many: n, dice: g.rnd, wave: Math.min(14, e.wave), stay: 1e9 }); u.hp = u.max *= k; for (const p of u.parts) p.hp = p.max *= k; u.name = 'Manta ' + (of - n + i + 1); q.u.push(u); } if (e.wave > 6) escort(r, e, 1); },
    step(r, e, g, dt) { const q = e.d; let n = 0, b = null, d = 1e18; for (const u of q.u) if (u.alive && !u.gone) { n++; const k = u.pos.distanceToSquared(g.player.pos); if (k < d) { d = k; b = u; } } e.done = e.of - n; e.str = clamp(n / e.of, .1, 1); if (b) { e.mark.copy(b.pos); scorch(r, e, g, b, 0xff5a86, dt); } return n === 0; },
    stop(r, e) { for (const u of e.d.u || []) { u.away = true; u.brain?.leave(); } },
  },
  serpent: {
    name: 'Serpent', title: 'Break the serpent', from: 6, model: 'serpent', secs: 190, blow: 27,
    say: ['A serpent has wound itself around $. It is as long as a street.', 'Fire over $, going round and round. That is one of their serpents.'], won: ['It broke like a chain. $ is safe, and nobody there will believe it.', 'The serpent is gone. $ is still standing.'],
    detail: e => e.done < e.of ? 'Break it ring by ring' : 'Its jaw is open: hit the core',
    start(r, e, g) { const of = e.of = Math.min(18, 8 + e.wave), n = Math.max(1, Math.round(of * e.str)), a = g.rnd() * 6.28, R = 260, x = e.x + Math.sin(a) * R, z = e.z - Math.cos(a) * R, y = Math.max(e.at.y, g.world.roof(x, z)) + 180; const S = new Serpent(g, { at: { x, y, z }, dir: new Vector3(Math.cos(a), 0, Math.sin(a)), rings: n, tough: .8 + .03 * (e.wave - 6), err: Math.max(.008, .016 - .0006 * e.wave), home: { x: e.x, y, z: e.z, r: 2400, coil: R } }); e.d.s = S; e.d.t = 0; },
    // Whoever has fought it for a minute sees it get tired: no serpent goes on for ever.
    step(r, e, g, dt) { const q = e.d, S = q.s, u = S.u; if (!u.alive) { e.done = e.of; return true; } e.done = e.of - S.rings.length; e.str = clamp(S.rings.length / e.of, .06, 1); e.mark.copy(u.pos); if (S.near && (q.t += dt) > 65 && !S.tired) { S.tired = true; for (const w of S.rings) { w.u.hp = Math.min(w.u.hp, w.u.max * .4); for (const p of w.u.parts) p.hp = Math.min(p.hp, p.max * .4); } g.say('HALE', 'It is getting tired. Finish it!'); } if (!S.near) scorch(r, e, g, u, 0xff7a30, dt); return false; },
    stop(r, e) { const S = e.d.s; if (!S?.u.alive) return; S.u.away = true; for (const w of S.rings) w.u.away = true; S.leave(); },
  },
  rail: {
    name: 'Rail gun ship', title: 'Sink the ship', from: 8, needs: 'w', secs: 205, blow: 32,
    say: ['A destroyer has slipped in off $. Its rail gun is charging.', 'Rail gun, aimed straight at $. The reactor is behind the bridge of the ship.'], won: ['She is going down by the stern. $ will be talking about that one.', 'Rail gun is scrap. $ is safe.'],
    detail: e => 'Hold Blaster, let go when the reactor glows', clock: e => `Rail gun fires at ${e.name}`,
    start(r, e, g) {
      const q = e.d; let L = null, best = 1e18; for (const l of WATER[e.city]) { const p = r.region(e.city, l[0][0], l[0][1]), d = Math.hypot(p.x - e.x, p.z - e.z); if (d < best) { best = d; L = l; } } const R = q.R ||= L.map(([x, z]) => { const p = r.region(e.city, x, z); return [p.x, p.z]; }); e.of = 1; const u = q.u = r.battery('destroyer', R[0][0], R[0][1], { route: R, speed: 9, heading: Math.atan2(R[1][0] - R[0][0], -(R[1][1] - R[0][1])), range: 7500, pause: clamp(13 - e.wave * .3, 8, 13) }); u.name = 'Destroyer'; q.dead = false;
      u.onBroken = (_, p) => { g.fx.explosion(u.point(p.x, p.y, p.z, v1), 2.2, u.vel); g.sfx('bigboom', v1, .9); g.impact('medium', v1); g.score += 150 * g.combo; if (p.name === 'reactor' || p.name === 'railgun') { g.fx.beamOff?.('rail'); u.hp = 0; u.alive = false; g.weapons.h.onKill(u, g.player, 'lance', v1.clone()); } }; if (e.wave > 5) flock(r, e, 12, { first: 30 }); if (e.wave > 7) escort(r, e, 1);
    },
    step(r, e, g, dt) { const u = e.d.u; if (!u.alive) { e.done = 1; return true; } const q = u.part('reactor'), w = u.part('railgun'); w.immune = true; u.vent = (u.vent ?? 3) - dt; if (u.vent <= 0) { u.hot = !u.hot; u.vent = u.hot ? 9 : 4.6; if (u.hot) { g.sfx('whoosh', u.pos, 1); g.chat('vent', 'HALE', ['There, the glow. Now!', 'It glows. Hit it!'], 25); } } q.immune = !u.hot; const k = 1 - e.left / e.total; g.fx.beam('rail', u.point(w.x, w.y + .5, w.z - 19, v1), e.at, RAIL(.5 + k * 1.2, .15 + k * .5)); u.point(q.x, q.y + 6, q.z, e.mark); return false; },
    fire(r, e, g) { const u = e.d.u; if (!u?.alive) return; const w = u.part('railgun'); u.point(w.x, w.y, w.z - 19, v1); g.fx.beam(v1, e.at, 16, 0xffa060, 1); g.fx.flash(v1, 300); },
    stop(r, e, g) { g.fx.beamOff?.('rail'); },
  },
  siphon: {
    name: 'Siphon', title: 'Bring down the siphon', from: 9, needs: 'n', secs: 215, blow: 30,
    say: ['A siphon has dropped out of the cloud over $. It is drinking the lights.', 'The lights around $ are going out, block by block. Siphon. Cut its anchors.'], won: ['It is down! Look at the lights around $. Look at them come back!', 'The heart is out. $ is lit again.'],
    detail: e => e.done < 3 ? 'Destroy the three anchors between the towers' : 'Now its heart. It glows under the ring', clock: e => `${NAME(e)} goes dark`,
    start(r, e, g) {
      const q = e.d, y = Math.max(760, e.at.y + 460); q.dark = 0; const u = q.u = g.spawn('siphon', e.x, y, e.z, 0, 0); u.hp = u.max = 1e7; for (const p of u.parts) p.immune = true; u.brain = { act: dt => { u.turn = (u.turn || 0) + dt * .05; u.face(u.turn); } }; e.of = 4; q.cut ??= 0; q.a = [];
      for (let i = 0; i < 3; i++) { const a = i * 2.094 + .5; let R = 900, x = 0, z = 0; for (let k = 0; k < 9; k++) { x = e.x + Math.sin(a) * R; z = e.z - Math.cos(a) * R; if (g.world.roof(x, z) < 230) break; R += 70; } const o = g.spawn('anchor', x, Math.max(200, g.world.roof(x, z) + 60), z, 0, 0); o.name = 'Anchor ' + (i + 1); o.brain = { act() {} }; o.tag = 'anchor' + i; if (i < q.cut) { o.alive = false; o.gone = true; o.off = true; } q.a.push(o); }
      if (e.wave > 5) q.s = flock(r, e, 12 + Math.min(14, e.wave), { height: 340, first: 24 }); if (q.cut >= 3) e.A.bare(r, e, g);
    },
    bare(r, e, g) { const h = e.d.u.part('heart'); h.immune = false; h.max = h.hp = 1500 + 90 * e.wave; e.d.open = true; g.say('HALE', 'All three are cut. The heart is open. Fly under the ring and look up!'); },
    step(r, e, g, dt) {
      const q = e.d, u = q.u; let n = 0, b = null, d = 1e18; const k = clamp(e.left / e.total, 0, 1); g.world.power?.(DARK(e.x, e.z, 700 + 8200 * k));
      for (let i = 0; i < 3; i++) { const a = q.a[i], id = 'siphon' + i; if (a.alive) { n++; const s = a.pos.distanceToSquared(g.player.pos); if (s < d) { d = s; b = a; } g.fx.beam(id, v2.copy(a.pos).setY(a.pos.y + 30), u.point(LEG[i][0], -196, LEG[i][1], v1), CORD); } else if (!a.off) { a.off = true; g.fx.beamOff?.(id); u.cut = (u.cut || 0) | 1 << i; } } g.fx.beam('heart', v1.set(u.pos.x, g.world.ground(u.pos.x, u.pos.z), u.pos.z), v2.set(u.pos.x, u.pos.y - 118, u.pos.z), CORE);
      q.cut = 3 - n; e.done = q.cut; e.str = clamp(1 - q.cut / 4, .2, 1); if (b) { e.mark.copy(b.pos); return false; } if (!q.open) e.A.bare(r, e, g); u.point(0, 0, 0, e.mark); if (u.part('heart').dead) { u.hp = 0; u.alive = false; r.beamsOff(); g.weapons.h.onKill(u, g.player, 'lance', u.pos.clone()); return true; } return false;
    },
    stop(r, e, g) { e.d.open = false; r.beamsOff(); g.world.power?.(); },
  },
};
export const ORDER = ['swarm', 'bombers', 'nest', 'mantas', 'hive', 'serpent', 'wraiths', 'rail', 'siphon'];
const NAME = e => ({ sydney: 'Sydney', melbourne: 'Melbourne', sanfrancisco: 'San Francisco', newyork: 'New York' })[e.city], CORD = { radius: 3.2, color: 0xffb050, power: .8 }, CORE = { radius: 5, color: 0xffd080, power: .7 }, rail = { radius: 1, color: 0xff5020, power: .3 }, RAIL = (r, p) => { rail.radius = r; rail.power = p; return rail; }, dark = { x: 0, z: 0, radius: 0, inside: 1, outside: .05 }, DARK = (x, z, r) => { dark.x = x; dark.z = z; dark.radius = r; return dark; };
