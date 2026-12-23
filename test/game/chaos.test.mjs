// node test/game/chaos.test.mjs [minutes per leg]   Hammers every leg with random input, pauses, restarts and jumps: nothing may throw, nothing may go bad.
import { yes, done } from './setup.mjs';
const S = await import('./stubs.mjs'), { Game } = await import('../../src/game/game.js'), { LEGS } = await import('../../src/game/campaign.js'), mins = +(process.argv[2] || 3), only = process.argv[3];
let s = 4711; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, ok = v => v * 0 === 0;
const world = new S.World('real'), input = new S.Input(), g = new Game({ engine: new S.Engine(), world, fx: new S.FX(), sound: new S.Sound(), input, models: S.models, seed: 99 }); await g.load(); let ended = 0; g.on('win', () => ended = 1); g.on('lose', () => ended = 2);
for (let l = 0; l < LEGS.length; l++) { const L = LEGS[l]; if (only && only !== L.id) continue; let bad = '', frames = 0, restarts = 0, wins = 0, peak = 0, units = 0; const t0 = performance.now();
  try { for (let p = 0; p < L.phases.length; p++) { ended = 0; await g.start(L.level, { engine: p % 4, weapons: (p + 1) % 4, armour: (p + 2) % 4 }, { leg: l, phase: p }); const I = input.s; let hold = 0, after = 0;
    for (let t = 0; t < mins * 60 / L.phases.length;) { const dt = rnd() < .02 ? .1 : rnd() < .1 ? .034 : 1 / 60; t += dt; frames++;
      if ((hold -= dt) <= 0) { hold = .1 + rnd() * 1.6; I.aimX = (rnd() - .5) * 2.6; I.aimY = (rnd() - .42) * 2; I.pitch = (rnd() - .5) * 2; I.roll = (rnd() - .5) * 2; I.yaw = (rnd() - .5) * 2; I.throttle = Math.floor(rnd() * 3) - 1; I.boost = rnd() < .4; I.brake = rnd() < .2; I.fire = rnd() < .5; I.blaster = rnd() < .6; I.direct = rnd() < .2; }
      I.missile = rnd() < .03; I.nova = rnd() < .02; I.gift = rnd() < .01; I.flare = rnd() < .03; I.target = rnd() < .02; I.view = rnd() < .004; if (rnd() < .0008) { g.pause(true); g.update(dt); g.pause(false); } if (rnd() < .01) g.nova.fill = 1;
      g.update(dt); const q = g.state; if (![q.speed, q.alt, q.score, q.aim.x, q.g, q.heading, g.engine.camera.position.x, g.engine.camera.quaternion.w, g.player.hp, g.shield, g.slow].every(ok)) { bad = 'bad number'; break; } for (const u of g.units) if (!ok(u.pos.x + u.vel.y + u.fwd.z)) { bad = 'bad number in ' + u.kind; break; } if (bad) break; units = Math.max(units, g.units.length); peak = Math.max(peak, g.weapons.n);
      if (ended && (after += dt) > 4) { after = 0; if (ended === 1) { wins++; break; } restarts++; ended = 0; g.restart(); } } if (bad) break; g.stop(); g.update(.016); } } catch (e) { bad = e.stack.split('\n').slice(0, 4).join(' '); }
  yes(`${L.id.padEnd(13)} ${frames} frames, ${restarts} restarts, ${wins} won, most units ${units}, shells ${peak}, ${((performance.now() - t0) / frames).toFixed(2)} ms a frame`, !bad, bad); }
done();
