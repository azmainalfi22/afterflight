// A simple test pilot for play.cjs: ["skip", 120, "bot"]. It only moves the controls a player has, so a mission it can win is a mission a beginner can win.
(() => {
  const V = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }), dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z, cl = (v, m = 1) => Math.max(-m, Math.min(m, v));
  window.botLog = []; let seen = '';
  window.bot = () => {
    const g = app.game, p = g.player, s = app.input.s, S = g.state; s.device = 'pad'; s.fire = s.missile = s.flare = false; s.blaster = false; if (!p || !p.alive) return !!g.over;
    const o = S.objective, key = [o?.title, o?.done, S.boss?.phase].join('|'); if (key !== seen) { seen = key; botLog.push([Math.round(g.time), o?.title, o?.done + '/' + o?.total, 'hp ' + Math.round(p.hp), 'score ' + Math.round(g.score)]); }
    let best = null, bd = 1e9; for (const u of g.units) { if (u.team !== 1 || !u.alive || u.gone || u.rock) continue; const d = V(u.pos, p.pos), l = Math.hypot(d.x, d.y, d.z), w = l * (1.6 - dot(d, p.fwd) / l); if (w < bd) { bd = w; best = u; } }
    let to; if (best) { const d = V(best.pos, p.pos), l = Math.hypot(d.x, d.y, d.z), t = l / 1060, v = best.vel || { x: 0, y: 0, z: 0 }; to = { x: d.x + (v.x - p.vel.x) * t, y: d.y + (v.y - p.vel.y) * t, z: d.z + (v.z - p.vel.z) * t, l }; }
    else if (g.wp?.on) { const d = V(g.wp.pos, p.pos); to = { ...d, l: Math.hypot(d.x, d.y, d.z) }; } else to = { x: p.fwd.x, y: 0, z: p.fwd.z, l: 0 };
    const n = Math.hypot(to.x, to.y, to.z) || 1, off = Math.acos(cl(dot(to, p.fwd) / n)), h = Math.atan2(p.fwd.x, -p.fwd.z), az = Math.atan2(Math.sin(Math.atan2(to.x, -to.z) - h), Math.cos(Math.atan2(to.x, -to.z) - h)), el = Math.asin(cl(to.y / n)) - Math.asin(cl(p.fwd.y));
    s.aimX = cl(az * 2.4); s.aimY = cl(el * 2.4); const floor = p.pos.y - g.floor + p.vel.y * 3; if (floor < 160) s.aimY = 1; if (best && to.l < 260) s.aimY = .8;
    s.fire = !!best && to.l < 1700 && off < .05; s.missile = !!best && to.l > 600 && off < .3 && Math.floor(g.time * 2) % 5 === 0; s.flare = (S.threats || []).length > 0; s.boost = !best && to.l > 6000; s.throttle = p.f.tas < 240 ? 1 : p.f.tas > 330 ? -1 : 0; return !!g.over;
  };
})();
