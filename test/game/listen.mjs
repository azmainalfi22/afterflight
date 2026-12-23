// node test/game/listen.mjs <out dir> [leg:from:seconds ...]   A person flies a mission and every sound the game asks for is written down.
// node test/audio-mix.cjs <out> <out dir>/<leg>/sound.json then plays that list through the real mixer: levels, clipping, and a wav to listen to.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { desk, Person, S } from './human.mjs';
const [out, ...jobs] = process.argv.slice(2), dt = 1 / 60, real = readFileSync(new URL('../../src/ui/audio.js', import.meta.url), 'utf8'); S.Sound.prototype.has = n => new RegExp(`\\b${n}: \\[`).test(real);       // the game asks which sounds there are
for (const job of jobs.length ? jobs : ['ambush:8:40', 'sydney:20:40', 'newyork:30:40']) {
  const [leg, from, secs] = job.split(':'), heard = []; let t = -from, on = null, hot = 0, max = 0; const k = await desk({ leg, seed: 4 }), g = k.g, m = new Person(k, { seed: 11 }), Z = g.sound, names = ['play', 'tone', 'engine', 'world', 'foe', 'heat', 'accent', 'music'];
  // before the recording only what goes on sounding is kept: the last music and engine
  for (const n of names) { const f = Z[n]?.bind(Z); Z[n] = (...a) => { const c = [Math.max(0, t), n, JSON.parse(JSON.stringify(a, (q, v) => v instanceof Object && !Array.isArray(v) && Object.getPrototypeOf(v) !== Object.prototype ? undefined : v))]; if (t >= 0) heard.push(c); else if (n === 'music') on = c; return f?.(...a); }; }
  const heat = Z.heat; Z.heat = q => { if (t >= 0) { hot += q * dt; max = Math.max(max, q); } heat(q); }; let over = false; g.on('lose', () => { over = true; }); while (t < +secs && !over) { m.drive(dt); k.tick(dt); t += dt; } k.up(); if (on ||= Z.state && [0, 'music', [Z.state]]) heard.unshift(on);
  const dir = `${out}/${leg}`, count = {}; mkdirSync(dir, { recursive: true }); writeFileSync(`${dir}/sound.json`, JSON.stringify({ seconds: Math.max(5, t), heard })); for (const [, n, a] of heard) if (n === 'play' || n === 'accent' || n === 'music') { const q = n === 'play' ? a[0] : n === 'music' ? 'music ' + a[0] : n; count[q] = (count[q] || 0) + 1; }
  console.log(`${leg}: ${t.toFixed(0)} s, heat ${(hot / Math.max(1, t)).toFixed(2)} on average, ${max.toFixed(2)} at most; ` + Object.entries(count).sort((a, b) => b[1] - a[1]).map(([a, b]) => `${a} ${b}`).join(', '));
}
