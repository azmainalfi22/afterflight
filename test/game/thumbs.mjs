// node test/game/thumbs.mjs [sydney:first,ambush:wraiths ...] [flights] [seconds] [key=value of store.settings ...]
// Somebody new with a phone: two thumbs, eyes that are a third of a second late, a hand that wanders, and only what the screen shows.
// sydney:* flies the whole leg, roam:wagtail free roam. The left thumb pushes towards what it wants to have in the middle. The right one holds one button at a time and needs a moment to change.
import { desk, D, LEGS } from './human.mjs';
const { Vector3 } = await import('three'), a = new Vector3(), clamp = (v, l, h) => v < l ? l : v > h ? h : v;
export class Thumbs {
  constructor(k, seed = 5) { this.k = k; let s = seed * 7919 + 13; this.rnd = () => (s = (s * 48271) % 2147483647) / 2147483647; this.log = []; this.t = 0; this.x = this.y = 0; this.on = ''; this.free = 0; this.held = 0; this.pop = 0; this.phase = this.rnd() * 6; }
  look() {
    const { g } = this.k, p = g.player, c = g.engine.camera, tan = Math.tan(c.fov * Math.PI / 360), asp = 932 / 430; c.updateMatrixWorld(); const s = { t: this.t, mark: null, arrow: null, d: 1e9, lead: false, lock: g.lock >= 1, warn: false, big: false, up: p.fwd.y, open: true };
    const at = dir => { a.copy(dir).applyQuaternion(c.quaternion.clone().invert()); const z = -a.z; return z > .05 ? { x: a.x / z / tan, y: a.y / z / tan, on: Math.abs(a.x / z / tan) < asp * .96 && Math.abs(a.y / z / tan) < .96 } : { x: a.x, y: a.y, on: false }; }, bore = at(p.fwd); s.bore = bore;
    const G = g.campaign.gates[g.campaign.gate], T = g.selected; let dir = null; if (G) { dir = new Vector3(G.x, G.y, G.z).sub(p.pos); s.d = dir.length(); s.gate = true; } else if (T) { s.d = T.pos.distanceTo(p.pos); s.lead = g.leadOn && at(g.leadDir).on; dir = s.lead ? g.leadDir.clone() : g.weakOf(T, new Vector3()).sub(p.pos); s.big = !T.k.small && !T.f; s.T = T; } else if (g.wp.on) { dir = g.wp.pos.clone().sub(p.pos); s.d = dir.length(); }
    if (dir) { const m = at(dir.normalize()); if (m.on) s.mark = { x: m.x - bore.x, y: m.y - bore.y }; else { const l = Math.hypot(m.x, m.y) || 1; s.arrow = { x: m.x / l, y: m.y / l }; } } s.soon = g.dodge.soon; s.warn = g.dodge.ready && s.soon < 1.5; s.tip = g.advice.now.a; s.nova = g.nova.fill >= 1; s.charge = g.nova.charge; return s;
  }
  drive(dt) {
    const { g, input } = this.k, T = input.touch; this.t += dt; this.log.push(this.look()); while (this.log.length > 1 && this.log[1].t <= this.t - .32) this.log.shift(); const s = this.log[0]; input.s.device = 'touch';
    let x = 0, y = 0, off = 9; if (s.mark) { off = Math.hypot(s.mark.x, s.mark.y); const k = off < .05 ? .4 : 1; x = s.mark.x * 2.1 * k; y = s.mark.y * 2.1 * k; } else if (s.arrow) { x = s.arrow.x; y = s.arrow.y * .8; } else if (Math.abs(s.up) > .35) y = -Math.sign(s.up) * .6;
    if (s.up < -.5 && y < 0) y = .5; const w = .10; x += w * Math.sin(this.t * 1.9 + this.phase) + w * .5 * Math.sin(this.t * 5.3); y += w * Math.sin(this.t * 1.4 + 2 + this.phase) + w * .5 * Math.sin(this.t * 4.7); const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } if (!s.mark && !s.arrow && m < .2) x = y = 0;
    const q = 1 - Math.exp(-dt * 8); this.x += (x - this.x) * q; this.y += (y - this.y) * q; T.x = this.x; T.y = this.y; if (Math.hypot(T.x, T.y) < .02) T.x = T.y = 0;
    let want = ''; if (s.warn && this.rnd() < .12 && this.t > this.pop) want = 'flare'; else if (s.tip === 'target' && this.t > (this.sought || 0)) want = 'target'; else if (s.nova && s.T && s.d < 2500) want = 'nova'; else if (s.lock && s.T && this.t > (this.shot || 0)) want = 'missile'; else if (s.big && s.d < 2600 && off < .5) want = s.charge >= 1 && off < .16 ? '' : 'blaster'; else if (s.T && s.d < 1400 && off < .17) want = 'fire';
    if (want !== this.on && this.t > this.free) { this.free = this.t + .35; this.on = want; if (want === 'flare') { input.pending.flare = true; this.pop = this.t + 1.5; } if (want === 'target') { input.pending.target = true; this.sought = this.t + 2.5; } if (want === 'missile') { input.pending.missile = true; this.shot = this.t + 3; } if (want === 'nova') input.pending.nova = true; } T.fire = this.on === 'fire' ? 1 : 0; T.blaster = this.on === 'blaster' ? 1 : 0;
  }
}
// The same person on the first day: a hand that overshoots and drifts, no dodging, no Nova, no Blaster: the gun for everything.
export function clumsy(bot, k) {
  const { g, input } = k, T = input.touch, drive = bot.drive.bind(bot), look = bot.look.bind(bot), one = v => clamp(v, -1, 1); let x = 0, y = 0;
  bot.look = () => Object.assign(look(), { nova: false, big: false });
  bot.drive = dt => { drive(dt); input.pending.flare = input.pending.nova = false; T.blaster = 0; if (g.rnd() < .02) { x = (g.rnd() - .5) * .9; y = (g.rnd() - .5) * .6; } T.x = one(T.x * .7 + x); T.y = one(T.y * .7 + y); };
}
if (process.argv[1]?.endsWith('thumbs.mjs')) {
  const list = (process.argv[2] || 'sydney:first,melbourne:bomb1,ambush:wraiths,sanfrancisco:span').split(','), N = +(process.argv[3] || 3), secs = +(process.argv[4] || 75), settings = { difficulty: 0, ...Object.fromEntries(process.argv.slice(5).map(q => q.split('=')).map(([k, v]) => [k, JSON.parse(v)])) }, dt = 1 / 60;
  // roam:wagtail or roam:sb3d:peace: free roam in that jet. Cities saved, jets lost, and in peace how much the help pulls at a jet that is only sightseeing.
  for (const id of list.filter(q => q.startsWith('roam'))) {
    const [, jet = 'sb3d', mode = 'defend'] = id.split(':'), k = await desk({ seed: 31, settings }), g = k.g, p = g.player; await g.roam({ mode, city: 'sydney', jet }); k.input.play(true); const m = new Thumbs(k, 3), R = g.free; let t = 0, down = 0, was = true, slips = 0, slip = false, save = 0, pull = 0, crash = [], done = null; g.on('roamover', r => { done = r; });
    for (; t < secs && !done; t += dt) { m.drive(dt); if (mode === 'peace') { const T = k.input.touch, q = Math.floor(t / 5) % 4; T.x = q === 1 ? .5 : q === 3 ? -.5 : 0; T.y = 0; T.fire = T.blaster = 0; for (const n of ['nova', 'missile', 'flare']) k.input.pending[n] = false; } k.tick(dt); if (was && !p.alive) { down++; crash.push(Math.round(t) + ' ' + (g.lastWhy || '')); } was = p.alive; if (!!R.slip && !slip) slips++; slip = !!R.slip; if (g.saving > 0) save += dt; if (!R.slip) pull += g.help.w * dt; }
    console.log(`${id.padEnd(18)} ${Math.round(t)} s   attack ${R.wave}   saved ${R.saved}   kills ${g.stats.kills}   jets lost ${down} ${crash.join(', ')}   crossings ${slips}   rescued ${Math.round(save / t * 100)}%   help steers ${Math.round(pull / t * 100)}%   cities ${Object.values(R.cities).map(c => Math.round(c.hp)).join('/')}${done ? '   over: ' + done.why : ''}`); k.up();
  }
  for (const id of list.filter(q => !q.startsWith('roam'))) {
    const [leg, ph] = id.split(':'), L = LEGS.find(l => l.id === leg), A = { t: 0, kills: 0, first: [], seen: 0, near: 0, steep: 0, lost: [], fired: 0, hit: 0, save: 0, hurt: 0, done: [] };
    for (let q = 0; q < N; q++) {
      const k = await desk({ leg, seed: 100 + q * 91, settings, phase: Math.max(0, L.phases.findIndex(p => p.id === ph)) }), g = k.g, p = g.player, m = new Thumbs(k, q + 1), _c = process.env.WHO === 'clumsy' && clumsy(m, k), _ = process.env.VIEW && (g.rig.view = process.env.VIEW), kill = g.weapons.h.onKill, hit = g.weapons.h.onHit; let t = 0, f = 0, over = '', at0 = g.campaign.phase?.id;
      g.weapons.h.onKill = (...z) => { if (z[1] === p && z[0].team === 1) { A.kills++; f ||= t; } kill(...z); }; g.weapons.h.onHit = (...z) => { if (z[1] === p) A.hit++; if (z[0] === p) A.hurt += z[2]; hit(...z); }; g.on('lose', e => { over = e.reason; }); g.on('win', () => { over = 'win'; });
      for (; t < secs; t += dt) { m.drive(dt); k.tick(dt); if (over) { A.lost.push(over + ' ' + Math.round(t)); if (over === 'win') break; g.restart(); m.log.length = 0; over = ''; } if (ph === '*') { const n = g.campaign.phase?.id; if (n !== at0) { (A.steps ||= []).push(at0 + ' ' + Math.round(t)); at0 = n; } if (g.campaign.leg !== L && g.campaign.leg?.id !== leg) { A.done.push(Math.round(t)); break; } } else if (g.campaign.phase?.id !== at0) { A.done.push(Math.round(t)); break; } if (!p.alive || g.auto > 0) continue; A.t += dt; if (g.selected) { A.near += dt; const s = m.log.at(-1); if (s?.mark) A.seen += dt; } if (Math.abs(p.fwd.y) > .7) A.steep += dt; if (g.saving > 0) A.save += dt; }
      A.first.push(f ? Math.round(f) : 99); A.fired += g.stats.fired; k.up();
    }
    const M = A.t / 60, pc = (x, y) => y ? Math.round(x / y * 100) + '%' : '-'; console.log(`${id.padEnd(18)} kills a minute ${(A.kills / M).toFixed(1).padStart(4)}   first kill ${A.first.join('/')} s   target on screen ${pc(A.seen, A.near)}   hits ${pc(A.hit, A.fired)}   steep ${pc(A.steep, A.t)}   rescued ${pc(A.save, A.t)}   hurt ${Math.round(A.hurt / M)}/min   shot down ${A.lost.filter(q => !String(q).startsWith('win')).length}   ${A.lost.join(', ')}   phase done ${A.done.join('/') || '-'}${A.steps ? '\n   ' + A.steps.join(', ') : ''}`);
  }
}
