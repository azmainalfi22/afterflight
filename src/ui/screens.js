// The three displays in the cockpit, drawn on small canvases: moving map, radar and stores, engine and systems.
// They take turns, so each is redrawn 15 times a second, less often on a slow device, and never two in one frame.
const TAU = Math.PI * 2, N = 512, D2R = Math.PI / 180, { min, max, abs, sin, cos, round, floor, hypot, PI } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const REGION = 40960, PLACES = { spine: [0, 0], sydney: [-44000, 0], melbourne: [0, 44000], sanfrancisco: [44000, 0], newyork: [0, -44000] }, NAMES = { spine: 'The Spine', sydney: 'Sydney', melbourne: 'Melbourne', sanfrancisco: 'San Francisco', newyork: 'New York' };
const INK = '#d9e6e2', DIM = '#6f8a86', LINE = '#2f4a4a', BACK = '#071013', CYAN = '#7fd8ea', RED = '#ff6a50', AMBER = '#ffc45a', GREEN = '#7dea9a', BLUE = '#8cc8ff';

export class Screens {
  constructor() {
    this.canvases = [0, 1, 2].map(() => { const c = document.createElement('canvas'); c.width = c.height = N; return c; }); this.ctx = this.canvases.map(c => c.getContext('2d', { alpha: false })); this.next = 0; this.t = 0; this.gap = 1 / 46; this.time = 0; this.maps = {}; this.range = 9000; this.n1 = .6; this.egt = 500; this.sweep = 0;
    for (const c of this.ctx) { c.fillStyle = BACK; c.fillRect(0, 0, N, N); }
  }
  map(name) { let m = this.maps[name]; if (!m) { m = this.maps[name] = new Image(); m.decoding = 'async'; m.src = new URL(`../../assets/ui/map-${name}.webp`, import.meta.url).href; } return m.complete && m.naturalWidth ? m : null; }
  // Returns the index of the display drawn this frame, or -1.
  tick(s, dt, col, u) {
    this.t += dt; this.time += dt; if (this.t < this.gap) return -1; const step = min(this.t * 3, .3); this.t = 0; const i = this.next; this.next = (i + 1) % 3; const c = this.ctx[i]; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.fillStyle = BACK; c.fillRect(0, 0, N, N); c.lineWidth = 2; c.lineCap = 'butt'; c.textBaseline = 'middle';
    if (i === 0) this.chart(c, s, u); else if (i === 1) this.radar(c, s, u, step); else this.engine(c, s, u, step); return i;
  }
  txt(c, str, x, y, size, col = INK, align = 'left', bold = false) { c.font = `${bold ? 700 : 400} ${size}px "B612 Mono", monospace`; c.textAlign = align; c.fillStyle = col; c.fillText(str, x, y); }
  dot(c, x, y, r, col) { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }

  // --- 1: moving map, our heading up -----------------------------------------------------------------------------------
  chart(c, s, u) {
    const p = s.pos, cx = N / 2, cy = N * .62, want = clamp(5000 + s.alt * 1.6 + (s.transit ? 9000 : 0), 5000, 24000); this.range += (want - this.range) * .05; const k = N * .5 / this.range, h = s.heading * D2R;
    if (p) {
      c.save(); c.translate(cx, cy); c.rotate(-h); const R = this.range * 1.7;
      for (const r in PLACES) { const q = PLACES[r], dx = q[0] - p.x, dz = q[1] - p.z; if (max(abs(dx), abs(dz)) > REGION / 2 + R) continue; const m = this.map(r); if (m) c.drawImage(m, (dx - REGION / 2) * k, (dz - REGION / 2) * k, REGION * k, REGION * k); }
      if (s.waypoint?.x3 !== undefined || s.goal) { const g = s.goal || { x: s.waypoint.x3, z: s.waypoint.z3 }, X = (g.x - p.x) * k, Y = (g.z - p.z) * k; c.strokeStyle = '#e58ad0'; c.lineWidth = 4; c.beginPath(); c.moveTo(0, 0); c.lineTo(X, Y); c.stroke(); c.beginPath(); c.arc(X, Y, 11, 0, TAU); c.stroke(); }
      c.restore();
    }
    c.strokeStyle = 'rgba(217,230,226,.35)'; c.lineWidth = 2; for (let i = 1; i <= 2; i++) { c.beginPath(); c.arc(cx, cy, N * .23 * i, 0, TAU); c.stroke(); } for (let i = 0; i < s.radar.length; i++) { const b = s.radar[i], x = cx + b.dx * k, y = cy - b.dz * k; if (y > -8 && y < N + 8) this.blip(c, b.kind, x, y, 7); }
    // Compass arc along the outer ring, own ship in the middle.
    const r = N * .46; for (let a = 0; a < 360; a += 10) { const d = ((a - s.heading + 540) % 360) - 180; if (abs(d) > 68) continue; const q = d * D2R, x = cx + sin(q) * r, y = cy - cos(q) * r, m = a % 30 === 0; c.strokeStyle = INK; c.beginPath(); c.moveTo(x, y); c.lineTo(x - sin(q) * (m ? 16 : 9), y + cos(q) * (m ? 16 : 9)); c.stroke(); if (m) this.txt(c, a === 0 ? 'N' : a === 90 ? 'E' : a === 180 ? 'S' : a === 270 ? 'W' : a / 10 + '', cx + sin(q) * (r - 32), cy - cos(q) * (r - 32), 22, INK, 'center', true); }
    c.strokeStyle = c.fillStyle = '#ffffff'; c.lineWidth = 3; this.jet(c, cx, cy, 1); this.bar(c, 0, 40); this.txt(c, NAMES[s.region] || 'Moving map', 14, 21, 22, INK, 'left', true); this.txt(c, round(this.range * .46 * u.d * 10) / 10 + ' ' + u.dn, N - 14, 21, 20, CYAN, 'right');
    this.bar(c, N - 40, 40); this.txt(c, String(round(s.heading) % 360).padStart(3, '0') + '°', 14, N - 19, 22, INK); this.txt(c, round(s.speed * u.v) + ' ' + u.vn, N / 2, N - 19, 20, INK, 'center'); this.txt(c, round(s.alt * u.h).toLocaleString('en') + ' ' + u.hn, N - 14, N - 19, 20, INK, 'right');
  }
  bar(c, y, h) { c.fillStyle = 'rgba(7,16,19,.86)'; c.fillRect(0, y, N, h); }
  jet(c, x, y, k) { c.beginPath(); c.moveTo(x, y - 17 * k); c.lineTo(x + 3 * k, y - 4 * k); c.lineTo(x + 15 * k, y + 7 * k); c.lineTo(x + 3 * k, y + 6 * k); c.lineTo(x + 7 * k, y + 14 * k); c.lineTo(x - 7 * k, y + 14 * k); c.lineTo(x - 3 * k, y + 6 * k); c.lineTo(x - 15 * k, y + 7 * k); c.lineTo(x - 3 * k, y - 4 * k); c.closePath(); c.fill(); }
  blip(c, kind, x, y, q) { const col = kind === 'missile' ? AMBER : kind === 'friend' ? BLUE : kind === 'goal' ? '#e58ad0' : RED; c.fillStyle = c.strokeStyle = col; if (kind === 'destroyer' || kind === 'sam') c.fillRect(x - q, y - q, q * 2, q * 2); else if (kind === 'missile') this.dot(c, x, y, q * .5, col); else { c.lineWidth = 3; const z = kind === 'boss' ? q * 1.8 : q; c.beginPath(); c.moveTo(x - z, y + z * .7); c.lineTo(x, y - z * .7); c.lineTo(x + z, y + z * .7); c.stroke(); } }

  // --- 2: radar above, what hangs under the wings below -------------------------------------------------------------------
  radar(c, s, u, dt) {
    const x0 = 34, y0 = 48, w = N - 68, h = 268, R = s.radarRange || 12000; c.strokeStyle = LINE; for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(x0 + w * i / 4, y0); c.lineTo(x0 + w * i / 4, y0 + h); c.moveTo(x0, y0 + h * i / 4); c.lineTo(x0 + w, y0 + h * i / 4); c.stroke(); }
    this.sweep = (this.sweep + dt * .9) % 2; const sw = x0 + w * (1 - abs(1 - this.sweep)), g = c.createLinearGradient(sw - 60, 0, sw + 60, 0); g.addColorStop(0, 'rgba(125,234,154,0)'); g.addColorStop(.5, 'rgba(125,234,154,.18)'); g.addColorStop(1, 'rgba(125,234,154,0)'); c.fillStyle = g; c.fillRect(max(x0, sw - 60), y0, min(x0 + w, sw + 60) - max(x0, sw - 60), h);
    const hy = clamp(s.pitch * 160, -h * .4, h * .4); c.save(); c.beginPath(); c.rect(x0, y0, w, h); c.clip(); c.strokeStyle = '#4f7f74'; c.beginPath(); c.translate(x0 + w / 2, y0 + h / 2); c.rotate(-s.roll); c.moveTo(-150, hy); c.lineTo(-34, hy); c.moveTo(34, hy); c.lineTo(150, hy); c.stroke(); c.restore();
    let sel = null; for (let i = 0; i < s.targets.length; i++) if (s.targets[i].selected) sel = s.targets[i];
    for (let i = 0; i < s.radar.length; i++) { const b = s.radar[i], d = hypot(b.dx, b.dz), a = Math.atan2(b.dx, b.dz); if (abs(a) > 1.06 || d > R) continue; const x = x0 + w / 2 + a / 1.06 * w / 2, y = y0 + h - d / R * h; this.blip(c, b.kind, x, y, 6); if (sel && abs(sel.dist - d) < 260 && b.kind !== 'missile') { c.strokeStyle = INK; c.lineWidth = 2; c.strokeRect(x - 14, y - 14, 28, 28); c.beginPath(); c.moveTo(x - 24, y); c.lineTo(x - 14, y); c.moveTo(x + 14, y); c.lineTo(x + 24, y); c.stroke(); } }
    this.txt(c, 'Radar', 14, 22, 22, INK, 'left', true); this.txt(c, round(R * u.d) + ' ' + u.dn, N - 14, 22, 20, CYAN, 'right'); if (sel) { this.txt(c, `${sel.name || 'Contact'}  ${(sel.dist * u.d).toFixed(1)} ${u.dn}`, N / 2, 22, 20, sel.locked ? RED : AMBER, 'center', true); }
    // Stores: the jet from above, one mark per weapon still on it.
    const y = 420, n = max(4, s.maxMissiles || 4, s.missiles); c.strokeStyle = DIM; c.lineWidth = 2; c.beginPath(); c.moveTo(N / 2, y - 74); c.lineTo(N / 2 + 13, y - 34); c.lineTo(N / 2 + 20, y - 10); c.lineTo(N / 2 + 118, y + 34); c.lineTo(N / 2 + 118, y + 46); c.lineTo(N / 2 + 24, y + 42); c.lineTo(N / 2 + 54, y + 72); c.lineTo(N / 2 - 54, y + 72); c.lineTo(N / 2 - 24, y + 42); c.lineTo(N / 2 - 118, y + 46); c.lineTo(N / 2 - 118, y + 34); c.lineTo(N / 2 - 20, y - 10); c.lineTo(N / 2 - 13, y - 34); c.closePath(); c.stroke();
    for (let i = 0; i < n; i++) { const side = i % 2 ? 1 : -1, x = N / 2 + side * (44 + floor(i / 2) * (n > 6 ? 21 : 30)), on = i < s.missiles, Y = y + 8 + floor(i / 2) * 10; c.lineWidth = on ? 7 : 2; c.strokeStyle = on ? GREEN : LINE; c.beginPath(); c.moveTo(x, Y); c.lineTo(x, Y + 36); c.stroke(); }
    this.txt(c, 'Gun', 14, 366, 18, DIM); if (s.ammo < 0) { c.strokeStyle = INK; c.lineWidth = 4; for (const x of [25, 43]) { c.beginPath(); c.arc(x, 391, 8.5, 0, TAU); c.stroke(); } } else this.txt(c, String(s.ammo), 14, 392, 28, s.ammo < 60 ? AMBER : INK, 'left', true); this.txt(c, 'Flares', N - 14, 366, 18, DIM, 'right'); this.txt(c, String(s.flares), N - 14, 392, 28, s.flares < 5 ? AMBER : INK, 'right', true); this.txt(c, `Missiles ${s.missiles}`, 14, 490, 20, s.missiles ? INK : AMBER); c.fillStyle = LINE; c.fillRect(14, 410, 74, 7); c.fillStyle = s.heat > .8 ? RED : AMBER; c.fillRect(14, 410, 74 * clamp(s.heat || 0, 0, 1), 7);
  }

  // --- 3: engine and systems ----------------------------------------------------------------------------------------------
  gauge(c, x, y, r, v, red, label, value) {
    const a0 = .75 * PI, a1 = 2.25 * PI, a = a0 + clamp(v, 0, 1.05) * 1.5 * PI; c.lineWidth = 3; c.strokeStyle = DIM; c.beginPath(); c.arc(x, y, r, a0, a1); c.stroke(); c.strokeStyle = RED; c.lineWidth = 5; c.beginPath(); c.arc(x, y, r, a0 + red * 1.5 * PI, a1); c.stroke(); c.strokeStyle = DIM; c.lineWidth = 2;
    for (let i = 0; i <= 10; i++) { const q = a0 + i / 10 * 1.5 * PI, z = i % 5 ? 8 : 15; c.beginPath(); c.moveTo(x + cos(q) * r, y + sin(q) * r); c.lineTo(x + cos(q) * (r - z), y + sin(q) * (r - z)); c.stroke(); }
    c.strokeStyle = v > red ? RED : INK; c.lineWidth = 6; c.beginPath(); c.moveTo(x - cos(a) * 12, y - sin(a) * 12); c.lineTo(x + cos(a) * (r - 14), y + sin(a) * (r - 14)); c.stroke(); this.dot(c, x, y, 7, INK); this.txt(c, value, x + r * .1, y + r * .52, 30, v > red ? RED : INK, 'center', true); this.txt(c, label, x, y + r + 6, 18, DIM, 'center');
  }
  engine(c, s, u, dt) {
    const th = s.throttle || 0; this.n1 += (.28 + th * .7 + (s.burner ? .03 : 0) - this.n1) * min(1, dt * 1.6); this.egt += (330 + this.n1 * 470 + (s.burner ? 190 : 0) - this.egt) * min(1, dt * .9); const j = sin(this.time * 9) * .002;
    this.txt(c, 'Engine', 14, 22, 22, INK, 'left', true); this.txt(c, s.burner ? 'Afterburner' : th > .97 ? 'Military power' : 'Normal', N - 14, 22, 20, s.burner ? AMBER : GREEN, 'right'); this.gauge(c, 132, 150, 92, this.n1 + j, .97, 'Fan %', String(round((this.n1 + j) * 100))); this.gauge(c, 380, 150, 92, (this.egt - 200) / 900, .86, 'Exhaust °C', String(round(this.egt / 5) * 5));
    // Fuel as a tank, hull and shield as bars, then whatever is wrong.
    const row = (y, name, v, col, val) => { this.txt(c, name, 14, y, 20, DIM); c.fillStyle = LINE; c.fillRect(140, y - 9, 270, 18); c.fillStyle = col; c.fillRect(140, y - 9, 270 * clamp(v, 0, 1), 18); this.txt(c, val, N - 14, y, 22, INK, 'right', true); }; const f = s.fuel ?? 1; row(294, 'Fuel', f, f < .2 ? AMBER : CYAN, round(f * 100) + '%'); row(330, 'Hull', s.hp, s.hp < .3 ? RED : s.hp < .55 ? AMBER : GREEN, round(s.hp * 100) + '%'); if (s.shield !== undefined) row(366, 'Shield', s.shield, BLUE, round(s.shield * 100) + '%');
    c.fillStyle = LINE; c.fillRect(14, 392, N - 28, 2); let y = 418, n = 0; const say = (t, col) => { if (n < 6) this.txt(c, t, n % 2 ? 266 : 14, y + floor(n / 2) * 32, 20, col); n++; };
    const W = s.warnings || []; for (let i = 0; i < W.length; i++) say(W[i] === 'BINGO' ? 'Fuel low' : W[i] === 'MISSILE' ? 'Missile inbound' : W[i] === 'PULL UP' ? 'Terrain' : W[i] === 'OVER G' ? 'Over g' : W[i] === 'STALL' ? 'Stall' : W[i], RED); if (s.heat > .8) say('Gun hot', AMBER); if (s.hp < .55) say('Airframe damage', AMBER); if (!s.missiles) say('Missiles gone', AMBER); if (s.flares < 5) say('Flares low', AMBER); if (!n) { say('Hydraulics ok', GREEN); say('Fly-by-wire ok', GREEN); say('Fuel feed ok', GREEN); say('Bleed air ok', GREEN); }
  }
}
