// node test/game/roam.test.mjs [jet ...]   Bot pilots fly free roam: every kind of attack, every jet, the slipstream, the end of a run.
import { check, yes, done } from './setup.mjs';
const { Game } = await import('../../src/game/game.js'); const S = await import('./stubs.mjs'); const { Bot } = await import('./bot.mjs'); const { JETS } = await import('../../src/game/jets.js'); const { ATTACKS } = await import('../../src/game/attacks.js'); const { CITIES } = await import('../../src/game/places.js');
export async function make(seed = 5) { const input = new S.Input(), engine = new S.Engine(), game = new Game({ engine, world: new S.World('real'), fx: new S.FX(), sound: new S.Sound(), input, hud: null, models: S.models, seed }); await game.load(); game.on('roamkeep', r => { game.kept = r; }); game.on('roamover', r => { game.done = r; }); return game; }
// Flies until `stop(game, t)` says so or `max` seconds of game time have passed.
export function fly(game, bot, max, stop = () => false) { const dt = 1 / 30; let t = 0; for (; t < max; t += dt) { bot.drive(dt); game.update(dt); if (stop(game, t)) break; } return t; }
export const pilot = (game, kind = 'pro', seed = 7) => { const b = new Bot(game, kind, seed), drive = b.drive.bind(b), R = game.free; b.drive = dt => { const S = R.slip; if (S) { const s = game.input.s, o = R.orbs.find(q => q.on && q.d > S.d + 200); s.fire = s.blaster = s.missile = s.boost = s.brake = false; s.aimX = o ? Math.max(-1, Math.min(1, (o.ox - S.ox) / 40)) : 0; s.aimY = o ? Math.max(-1, Math.min(1, (o.oy - S.oy) / 40)) : 0; return; } drive(dt); }; return b; };
if (import.meta.url === new URL('file://' + process.argv[1]).href) {
  const want = process.argv.slice(2), jets = want.length ? want : JETS.map(j => j.id);
  // every attack, once, with the all-rounder and with one other jet in turn
  let k = 0; for (const kind of Object.keys(ATTACKS)) for (const jet of want.length ? jets : [jets[k++ % jets.length]]) {
    const g = await make(11 + k), city = CITIES[k % 4]; await g.roam({ mode: 'defend', city, jet, kind }); const R = g.free; R.wave = 5; R.next = 3; const bot = pilot(g); let ms = 0, n = 0, worst = 0; const t = fly(g, bot, 330, () => R.saved > 0 || g.done || R.t > 20 && !R.events.length && R.next > 5); const e = R.cities[city];
    yes(`${kind.padEnd(8)} ${jet.padEnd(10)} ${city.padEnd(12)}`, R.saved > 0, `${t.toFixed(0)} s, city ${e.hp.toFixed(0)}, jets left ${R.lives}, kills ${g.stats.kills}, score ${Math.round(g.score)}`); g.stop();
  }
  done();
}
