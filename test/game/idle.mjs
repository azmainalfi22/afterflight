// node test/game/idle.mjs [arcade,roam,sydney,...] [runs] [seconds]   A phone player who does not fight back: hands off, and one who steers at the enemy but never shoots or dodges. How long do they live?
import { desk } from './human.mjs';
const [where = 'arcade', runs = 4, most = 180, own = ''] = process.argv.slice(2), { LEGS } = await import('../../src/game/campaign.js'), dt = 1 / 60, CITIES = ['sydney', 'melbourne', 'sanfrancisco', 'newyork'];
for (const w of where.split(',')) for (const steer of [false, true]) { const R = [];
  for (let r = 0; r < +runs; r++) {
    const leg = LEGS.findIndex(l => l.id === w), k = await desk({ seed: 11 + r * 7, ...(leg >= 0 && { leg: w }), settings: { difficulty: 0, ...(own && JSON.parse(own)) } }), g = k.g, T = k.input.touch; if (w === 'arcade') await g.arcade({ city: CITIES[r % 4], seed: 3 + r }); if (w === 'roam') await g.roam({ city: CITIES[r % 4] });
    k.input.play(true); const p = g.player; let t = 0, dead = 0, end = '', hurt = 0, was = p.hp + g.shield, lives = g.quick?.lives; g.on('lose', e => { end ||= 'lost: ' + (e.reason || ''); dead ||= t; }); g.on('win', () => end ||= 'WON'); g.on('arcadeover', () => { end ||= 'over'; });
    for (; t < +most && !end; t += dt) { k.input.s.device = 'touch'; if (steer) { const u = g.selected; T.x = T.y = 0; if (u) { const q = u.pos.clone().sub(p.pos), h = Math.atan2(q.x, -q.z) - p.f.heading, a = Math.atan2(Math.sin(h), Math.cos(h)); T.x = Math.max(-1, Math.min(1, a * 1.5)); T.y = Math.max(-1, Math.min(1, (Math.asin(q.y / q.length()) - p.f.pitchAngle) * 1.5)); } } k.tick(dt); const now = p.hp + g.shield; if (now < was) hurt += was - now; was = now; if (!dead && !p.alive) dead = t; if (w === 'arcade' && g.quick.lives < lives) { dead ||= t; } }
    R.push(`${dead ? dead.toFixed(0) + ' s' : 'never'}${end ? ` (${end.trim()} ${t.toFixed(0)})` : ''} hurt ${(hurt / t * 60).toFixed(0)}/min kills ${g.stats.kills}${process.env.WHY ? ' ' + g.lastWhy : ''}`);
  }
  console.log(w.padEnd(12), steer ? 'steers, never shoots' : 'hands off           ', '| first shot down after:', R.join(' | ')); }
process.exit(0);
