// The campaign globe: an orthographic Earth drawn like a paper aeronautical chart. It only repaints when something moved.
const R2D = 180 / Math.PI, D2R = Math.PI / 180, TAU = Math.PI * 2, { sin, cos, min, max, abs, hypot, atan2, acos, round } = Math;
const INK = '#16242e', BLUE = '#2f628f', MAGENTA = '#a3327a';
const vec = (lat, lon, r = 1) => { const c = cos(lat * D2R) * r; return [c * sin(lon * D2R), sin(lat * D2R) * r, c * cos(lon * D2R)]; };
import { spot, box } from './side.js';

export const distance = (a, b) => { const p = vec(a.lat, a.lon), q = vec(b.lat, b.lon); return acos(min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])) * 6371; };                                  // km along the great circle
export const course = (a, b) => { const d = (b.lon - a.lon) * D2R, p = a.lat * D2R, q = b.lat * D2R; return (atan2(sin(d) * cos(q), cos(p) * sin(q) - sin(p) * cos(q) * cos(d)) * R2D + 360) % 360; };   // first heading of it

export class Globe {
  constructor(canvas, { calm = () => false } = {}) {
    this.canvas = canvas; this.c = canvas.getContext('2d'); this.calm = calm; this.lat = -8; this.lon = 168; this.to = null; this.stops = []; this.sel = 0; this.done = 0; this.land = []; this.o = [0, 0, 0]; this.dirty = true; this.vx = this.vy = 0;
    let id = null, px = 0, py = 0; canvas.addEventListener('pointerdown', e => { id = e.pointerId; ({ x: px, y: py } = spot(e)); canvas.setPointerCapture(id); this.to = null; this.vx = this.vy = 0; });
    canvas.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const p = spot(e), k = 1 / this.R * R2D; this.vx = -(p.x - px) * k / max(.3, cos(this.lat * D2R)); this.vy = (p.y - py) * k; this.lon += this.vx; this.lat = min(72, max(-72, this.lat + this.vy)); px = p.x; py = p.y; this.dirty = true; });
    for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { id = null; });
    this.held = () => id !== null;
  }
  async load() {
    try { const r = await fetch(new URL('../../assets/ui/land.json', import.meta.url)); if (!r.ok) return; for (const f of await r.json()) { const v = new Float32Array(f.length / 2 * 3); let x = 0, y = 0; for (let i = 0, j = 0; i < f.length; i += 2, j += 3) { x += f[i]; y += f[i + 1]; const p = vec(y / 100, x / 100); v[j] = p[0]; v[j + 1] = p[1]; v[j + 2] = p[2]; } let a = 0, X = 0, Y = 0, Px = 0, Py = 0; for (let i = 0; i < f.length; i += 2) { X += f[i]; Y += f[i + 1]; if (i) a += Px * Y - X * Py; Px = X; Py = Y; } v.turn = a > 0 ? 1 : -1; this.land.push(v); } this.dirty = true; } catch { /* the globe still works with its grid alone */ }
  }
  size() { const d = min(devicePixelRatio || 1, 2), r = box(this.canvas); if (!r.width) return false; const w = round(r.width * d), h = round(r.height * d); if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; this.dirty = true; } this.d = d; this.w = r.width; this.h = r.height; this.R = min(r.width, r.height) * .415; return true; }
  // stops: [{ name, lat, lon, up, state: '', lit, damaged, dark or attack }], up = height above the ground as a share of the radius. done = how many are finished.
  route(stops, done) { this.stops = stops; this.done = done; this.legs = stops.slice(1).map((b, i) => { const a = stops[i], p = vec(a.lat, a.lon), q = vec(b.lat, b.lon), w = acos(min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])), n = 64, v = new Float32Array((n + 1) * 3); for (let k = 0; k <= n; k++) { const t = k / n, s = sin(w) || 1, A = sin((1 - t) * w) / s, B = sin(t * w) / s, r = 1 + sin(t * Math.PI) * .012 + (a.up || 0) * (1 - t) + (b.up || 0) * t * t; for (let j = 0; j < 3; j++) v[k * 3 + j] = (p[j] * A + q[j] * B) * r; } return v; }); this.dirty = true; }
  select(i, now) { this.sel = i; const s = this.stops[i]; if (!s) return; this.to = { lat: s.lat * .55 + (s.up ? 6 : 0), lon: s.lon + (s.side ?? 0) }; if (now || this.calm()) { this.lat = this.to.lat; this.lon = this.to.lon; this.to = null; } this.dirty = true; }

  spin(x, y, z) { const o = this.o, a = this.sl, b = this.cl, X = x * b - z * a, Z = z * b + x * a; o[0] = X; o[1] = y * this.cp - Z * this.sp; o[2] = Z * this.cp + y * this.sp; return o; }
  frame(dt) {
    if (!this.size()) return; if (this.to) { const k = 1 - Math.exp(-dt * 3.4), dl = ((this.to.lon - this.lon + 540) % 360 + 360) % 360 - 180, dp = this.to.lat - this.lat; this.lon += dl * k; this.lat += dp * k; if (abs(dl) + abs(dp) < .03) this.to = null; this.dirty = true; }
    else if (!this.held() && abs(this.vx) + abs(this.vy) > .02) { this.lon += this.vx; this.lat = min(72, max(-72, this.lat + this.vy)); const k = Math.exp(-dt * 4); this.vx *= k; this.vy *= k; this.dirty = true; }
    if (this.dirty) { this.dirty = false; this.paint(); }
  }

  paint() {
    const { c, d, w, h, R, land } = this; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h); c.translate(w / 2, h / 2); c.lineJoin = 'round'; this.sl = sin(this.lon * D2R); this.cl = cos(this.lon * D2R); this.sp = sin(this.lat * D2R); this.cp = cos(this.lat * D2R);
    // A graduated ring, as round a compass rose.
    c.strokeStyle = 'rgba(22,36,46,.55)'; c.lineWidth = 1; c.beginPath(); c.arc(0, 0, R * 1.045, 0, TAU); for (let i = 0; i < 360; i += 2) { const a = i * D2R, k = i % 30 === 0 ? .045 : i % 10 === 0 ? .03 : .015; c.moveTo(cos(a) * R * 1.045, sin(a) * R * 1.045); c.lineTo(cos(a) * R * (1.045 + k), sin(a) * R * (1.045 + k)); } c.stroke();
    let g = c.createRadialGradient(-R * .35, -R * .4, R * .1, 0, 0, R); g.addColorStop(0, '#e6f3f6'); g.addColorStop(.6, '#c6e0ea'); g.addColorStop(1, '#9cc3d5'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill(); c.save(); c.clip();
    c.strokeStyle = 'rgba(47,98,143,.30)'; c.lineWidth = 1; c.beginPath(); for (let lat = -75; lat <= 75; lat += 15) this.trace(k => vec(lat, k * 5), 73); for (let lon = 0; lon < 360; lon += 15) this.trace(k => vec(-85 + k * 5, lon), 35); c.stroke();
    // Little ticks along two lines of the grid, the way charts mark minutes.
    c.beginPath(); for (let k = 0; k < 360; k++) { const p = this.spin(...vec(0, k)); if (p[2] < .05) continue; const x = p[0] * R, y = -p[1] * R, q = this.spin(...vec(k % 5 ? .7 : 1.3, k)); c.moveTo(x, y); c.lineTo(q[0] * R, -q[1] * R); } c.stroke();
    if (land.length) {
      c.beginPath(); for (const v of land) {
        let any = false; for (let i = 0; i < v.length; i += 9) if (this.spin(v[i], v[i + 1], v[i + 2])[2] > -.05) { any = true; break; } if (!any) continue; let px = 0, py = 0, wind = 0, ux = 0, uy = 0, back = false;
        for (let i = 0; i < v.length; i += 3) { const p = this.spin(v[i], v[i + 1], v[i + 2]); let x = p[0], y = p[1]; if (i) { const k = px * y - x * py; if (py <= 0 && y > 0 && k > 0) wind++; else if (py > 0 && y <= 0 && k < 0) wind--; } px = x; py = y; const hid = p[2] < 0; if (hid) { const m = hypot(x, y) || 1; x *= 1.02 / m; y *= 1.02 / m; if (back && (ux * x + uy * y) < 1) c.arc(0, 0, R * 1.02, atan2(-uy, ux), atan2(-y, x), ux * y - x * uy > 0); } ux = x; uy = y; back = hid; if (i) c.lineTo(x * R, -y * R); else c.moveTo(x * R, -y * R); } c.closePath();   // behind the edge: slide along it
        if (wind * v.turn < 0) { c.moveTo(R * 1.02, 0); c.arc(0, 0, R * 1.02, 0, TAU); }          // a land that holds the point exactly opposite us slid the wrong way round: turn it inside out
      }
      c.strokeStyle = 'rgba(111,163,191,.28)'; for (const k of [15, 10, 5.5]) { c.lineWidth = k * R / 300; c.stroke(); } g = c.createRadialGradient(-R * .35, -R * .4, R * .1, 0, 0, R); g.addColorStop(0, '#eef0cf'); g.addColorStop(.65, '#dbe4b6'); g.addColorStop(1, '#b3bf92'); c.fillStyle = g; c.fill('evenodd'); c.strokeStyle = BLUE; c.lineWidth = 1.1; c.stroke();
    }
    g = c.createRadialGradient(-R * .3, -R * .35, R * .55, 0, 0, R * 1.02); g.addColorStop(0, 'rgba(22,48,66,0)'); g.addColorStop(1, 'rgba(22,48,66,.30)'); c.fillStyle = g; c.fillRect(-R, -R, R * 2, R * 2); c.restore(); c.strokeStyle = INK; c.lineWidth = 1.4; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.stroke();

    // The route in the magenta of a flight plan: solid where we have been, dashed ahead.
    this.legs?.forEach((v, i) => { c.beginPath(); let pen = false; for (let k = 0; k < v.length; k += 3) { const p = this.spin(v[k], v[k + 1], v[k + 2]), hid = p[2] < 0 && hypot(p[0], p[1]) < 1; if (hid) { pen = false; continue; } if (pen) c.lineTo(p[0] * R, -p[1] * R); else c.moveTo(p[0] * R, -p[1] * R); pen = true; } c.setLineDash([]); c.strokeStyle = 'rgba(238,244,240,.8)'; c.lineWidth = 6; c.stroke(); c.strokeStyle = MAGENTA; c.lineWidth = 2.6; c.setLineDash(i < this.done ? [] : [9, 6]); c.stroke(); c.setLineDash([]); });
    const k = max(.8, min(1.25, R / 270)); this.stops.forEach((s, i) => {
      const p = this.spin(...vec(s.lat, s.lon, 1 + (s.up || 0))), hid = p[2] < 0 && hypot(p[0], p[1]) < 1; s.sx = undefined; if (hid) return; const x = p[0] * R, y = -p[1] * R, on = i === this.sel; s.sx = x + w / 2; s.sy = y + h / 2; c.globalAlpha = 1;
      if (s.up) { const q = this.spin(...vec(s.lat, s.lon)); if (q[2] > 0) { c.strokeStyle = MAGENTA; c.lineWidth = 1.4; c.setLineDash([3, 4]); c.beginPath(); c.moveTo(x, y); c.lineTo(q[0] * R, -q[1] * R); c.stroke(); c.setLineDash([]); } c.fillStyle = INK; c.beginPath(); for (let j = 0; j < 6; j++) c.lineTo(x + cos(j * TAU / 6) * (9 + this.done * 2) * k, y + sin(j * TAU / 6) * (5.6 + this.done * 1.3) * k); c.closePath(); c.fill(); c.strokeStyle = '#f6d94a'; c.lineWidth = on ? 2.5 : 1; c.stroke(); }
      else {
        if (on) this.rose(x, y, 40 * k); const r = (on ? 8 : 6) * k, st = s.state;          // a lit city shines, a damaged one half, a dark one not at all
        if (st === 'lit' || st === 'damaged') { const q = r * (st === 'lit' ? 3.4 : 2.2), z = c.createRadialGradient(x, y, r * .4, x, y, q); z.addColorStop(0, st === 'lit' ? 'rgba(255,214,64,.95)' : 'rgba(240,150,60,.7)'); z.addColorStop(1, 'rgba(255,214,64,0)'); c.fillStyle = z; c.beginPath(); c.arc(x, y, q, 0, TAU); c.fill(); }
        c.strokeStyle = INK; c.lineWidth = 1.6; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = st === 'dark' ? INK : st ? '#f6d94a' : '#eef2ea'; c.fill(); c.stroke(); if (st === 'damaged') { c.fillStyle = INK; c.beginPath(); c.arc(x, y, r, -Math.PI / 2, Math.PI / 2); c.fill(); }
        if (st === 'attack') { c.fillStyle = '#b3291a'; c.beginPath(); c.arc(x, y, r * .5, 0, TAU); c.fill(); }
      }
      const left = s.label === 'left', off = (on && !s.up ? 48 : 15) * k; c.font = `700 ${(on ? 17 : 14) * k}px B612, sans-serif`; c.textAlign = left ? 'right' : 'left'; c.textBaseline = 'middle'; c.lineWidth = 4; c.strokeStyle = 'rgba(232,241,240,.92)'; const lx = x + (left ? -off : off); c.strokeText(s.name, lx, y); c.fillStyle = INK; c.fillText(s.name, lx, y);
    });
  }
  trace(f, n) { let pen = false; for (let k = 0; k < n; k++) { const p = this.spin(...f(k)); if (p[2] < 0) { pen = false; continue; } if (pen) this.c.lineTo(p[0] * this.R, -p[1] * this.R); else this.c.moveTo(p[0] * this.R, -p[1] * this.R); pen = true; } }
  rose(x, y, r) { const c = this.c; c.strokeStyle = BLUE; c.lineWidth = 1.2; c.beginPath(); c.arc(x, y, r, 0, TAU); for (let i = 0; i < 360; i += 10) { const a = i * D2R, k = i % 90 === 0 ? 11 : i % 30 === 0 ? 8 : 4; c.moveTo(x + sin(a) * r, y - cos(a) * r); c.lineTo(x + sin(a) * (r - k), y - cos(a) * (r - k)); } c.stroke(); c.fillStyle = BLUE; c.beginPath(); c.moveTo(x, y - r - 9); c.lineTo(x - 5, y - r); c.lineTo(x + 5, y - r); c.fill(); }
  at(x, y) { let b = -1, m = 34; this.stops.forEach((s, i) => { if (s.sx === undefined) return; const d = hypot(s.sx - x, s.sy - y); if (d < m) { m = d; b = i; } }); return b; }
}
