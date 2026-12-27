// node test/game/danger.mjs [clumsy|thumbs|pro] [flights] [seconds]   How hard is the arcade? Bots fly it and tell, in blocks of five waves, how much damage they
// take a minute and from what, how often a jet is lost, how long bosses and waves last, and where each flight ends. Flights run side by side in child processes.
// TWIST=rush before it: with that rule of a daily flight (twists.js).
// clumsy: somebody new, with a phone, who neither dodges nor uses Nova. thumbs: somebody good, with a phone. pro: the bot that knows everything, without the flying help.
// Meant to be: clumsy out around waves 10 to 16 (5 to 10 minutes), thumbs around 20 to 35, nobody for ever; a boss lasts about 45 to 75 seconds, whoever it is.
import { spawn } from 'node:child_process'; import { desk, S, Game } from './human.mjs'; const { Bot } = await import('./bot.mjs'), { Thumbs, clumsy } = await import('./thumbs.mjs'), { CITIES } = await import('../../src/game/places.js');
const [, me, who = 'thumbs', n = '8', secs = '1200', one] = process.argv, BOSS = ['serpent', 'wraiths', 'hive'], block = w => Math.floor((w - 1) / 5), mean = a => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(0);
if (one === undefined) {
  const jobs = [...Array(+n).keys()], out = [], next = () => new Promise(r => { const i = jobs.shift(); if (i === undefined) return r(); let o = ''; const p = spawn(process.execPath, [me, who, n, secs, String(i)]); p.stdout.on('data', d => { o += d; }); p.stderr.on('data', d => process.stderr.write(d)); p.on('close', () => { try { out[i] = JSON.parse(o); } catch { console.log(`flight ${i} broke off: ${o.slice(0, 300)}`); } next().then(r); }); });
  await Promise.all([next(), next(), next(), next()]); const B = {}, last = { boss: {}, wave: {} };
  for (const f of out) if (f) { f.blocks.forEach((x, b) => { if (!x) return; const y = B[b] ||= { t: 0, hurt: 0, lost: 0, nova: 0, by: {} }; y.t += x.t; y.hurt += x.hurt; y.lost += x.lost; y.nova += x.nova; y.bold = (y.bold || 0) + (x.bold || 0); for (const k in x.by) y.by[k] = (y.by[k] || 0) + x.by[k]; }); for (const [kind, name, t] of f.last) (last[kind][name] ||= []).push(t); }
  for (const b in B) { const y = B[b], m = 60 / y.t; console.log(`waves ${b * 5 + 1}-${b * 5 + 5}`.padEnd(13) + `${(y.t / 60).toFixed(1)} min`.padEnd(10) + `damage ${(y.hurt * m).toFixed(0)}/min`.padEnd(17) + `jets lost ${(y.lost * m).toFixed(2)}/min`.padEnd(22) + `Nova ${(100 * y.nova / y.t).toFixed(0)}%`.padEnd(11) + `bold ${(100 * y.bold / y.t).toFixed(0)}%`.padEnd(11) + Object.entries(y.by).sort((a, c) => c[1] - a[1]).slice(0, 7).map(([k, v]) => `${k} ${(v * m).toFixed(0)}`).join('  ')); }
  for (const k in last) console.log(`${k === 'boss' ? 'bosses' : 'waves'}, seconds, mean and longest: ` + Object.entries(last[k]).map(([q, a]) => `${q} ${mean(a)}, ${Math.max(...a).toFixed(0)}`).join(' | '));
  console.log('flights: ' + out.filter(Boolean).map(f => `${f.over ? 'out' : 'still flying'} in wave ${f.wave}, ${(f.t / 60).toFixed(1)} min, ${(f.score / 1000).toFixed(0)}k`).join(' | '));
} else {
  const i = +one, phone = who !== 'pro', dt = phone ? 1 / 60 : 1 / 30, k = phone ? await desk({ seed: 40 + i * 7, settings: { difficulty: 0 } }) : { g: new Game({ engine: new S.Engine(), world: new S.World('real'), fx: new S.FX(), sound: new S.Sound(), input: new S.Input(), hud: null, models: S.models, seed: 40 + i * 7 }) }, g = k.g, p = g.player;
  await g.load(); await g.arcade({ city: CITIES[i % 4], jet: 'sb3d', seed: 900 + i * 13, twist: process.env.TWIST }); k.input?.play?.(true); const A = g.quick, blocks = [], last = [], w = g.weapons, damage = w.damage.bind(w); let over = false, wave = 0, at = 0, was = A.lives, name = '', t = 0; g.on('arcadeover', () => { over = true; }); g.on('pick', d => { A.take((d.cards.find(c => c.from) || d.cards[i % d.cards.length]).id); });
  w.damage = (u, from, ...rest) => { const h = u === p && p.alive && !A.shelter ? p.hp + g.shield : 0, r = damage(u, from, ...rest), b = blocks[block(A.wave)]; if (h && b) { const c = Math.max(0, h - p.hp - g.shield), key = `${from?.kind || 'other'}/${rest[2]}`; b.hurt += c; b.by[key] = (b.by[key] || 0) + c; } return r; };
  if (process.env.CALM) g.nerve.step = () => {};          // CALM=1: as if everybody always fought back
  const bot = phone ? new Thumbs(k, 3 + i) : new Bot(g, 'pro', 3 + i); if (who === 'clumsy') clumsy(bot, k);
  for (; t < +secs && !over; t += dt) {
    bot.drive(dt); if (phone) k.tick(dt); else g.update(dt); const b = A.wave ? blocks[block(A.wave)] ||= { t: 0, hurt: 0, lost: 0, nova: 0, by: {} } : null; if (b) { b.t += dt; b.bold = (b.bold || 0) + dt * g.nerve.k; if (g.nova.on > 0) b.nova += dt; if (A.lives < was || over) b.lost++; } was = A.lives;
    const now = A.show ? 'Bonus round' : A.kind; if (A.wave !== wave || now !== name) { if (name) last.push(name === 'Boss' ? ['boss', BOSS[block(wave) % 3], t - at] : ['wave', name, t - at]); wave = A.wave; name = now; at = t; }
  }
  console.log(JSON.stringify({ blocks, last, over, wave: A.wave, t, score: g.score })); process.exit(0);
}
