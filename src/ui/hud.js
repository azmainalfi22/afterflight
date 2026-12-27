// The head-up display: one 2D canvas over the picture, plus three small canvases for the cockpit's displays.
//
// In the cockpit it is drawn as if projected on the combiner glass: green, slightly glowing, cut off at the edge of the
// glass, with a few helmet-sight symbols outside. In the chase view the same data moves out to the edges of the screen.
//
// How it stays fast: every line of one colour goes into a flat buffer and is stroked once; every letter comes from a
// small pre-drawn sheet with its glow baked in; longer texts are drawn once and kept as pictures. Nothing is allocated per frame.
import { store } from './store.js';
import { arcade } from './arcadehud.js';
import { Screens } from './screens.js';

const TAU = Math.PI * 2, D2R = Math.PI / 180, { min, max, abs, sin, cos, tan, round, floor, hypot, PI, atan2, sqrt } = Math;
const people = n => n >= 1e9 ? `${+(n / 1e9).toFixed(1)} billion` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} million` : `${Math.round(n / 1000) * 1000}`.replace(/(\d)(?=(\d{3})+$)/g, '$1,');
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t;
export const COLOURS = { green: [104, 255, 150], amber: [255, 190, 92], blue: [140, 216, 255], white: [240, 246, 244] };
const RED = [255, 92, 74], FOE = [255, 104, 80], AMBER = [255, 196, 84], GOLD = [255, 226, 122], WHITE = [238, 243, 245], NOVA = [150, 226, 255], rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
export const UNITS = {
  aviation: { v: 1.943844, h: 3.28084, d: 1 / 1852, vn: 'kt', hn: 'ft', dn: 'nm', vMinor: 10, vMajor: 50, hMinor: 100, hMajor: 500, low: 1500 },
  metric: { v: 3.6, h: 1, d: .001, vn: 'km/h', hn: 'm', dn: 'km', vMinor: 20, vMajor: 100, hMinor: 50, hMajor: 200, low: 450 },
};

// All lines and arcs of one colour, stroked together.
class Ink {
  constructor() { this.l = new Float32Array(4 * 900); this.a = new Float32Array(5 * 160); this.n = this.m = 0; }
  line(x1, y1, x2, y2) { const l = this.l, n = this.n; if (n > l.length - 4) return; l[n] = x1; l[n + 1] = y1; l[n + 2] = x2; l[n + 3] = y2; this.n = n + 4; }
  arc(x, y, r, a = 0, b = TAU) { const l = this.a, n = this.m; if (n > l.length - 5) return; l[n] = x; l[n + 1] = y; l[n + 2] = r; l[n + 3] = a; l[n + 4] = b; this.m = n + 5; }
  box(x, y, w, h) { this.line(x - w, y - h, x + w, y - h); this.line(x + w, y - h, x + w, y + h); this.line(x + w, y + h, x - w, y + h); this.line(x - w, y + h, x - w, y - h); }
  corners(x, y, w, h, k) { for (let i = -1; i <= 1; i += 2) for (let j = -1; j <= 1; j += 2) { this.line(x + i * w, y + j * h, x + i * (w - k), y + j * h); this.line(x + i * w, y + j * h, x + i * w, y + j * (h - k)); } }
  diamond(x, y, r) { this.line(x, y - r, x + r, y); this.line(x + r, y, x, y + r); this.line(x, y + r, x - r, y); this.line(x - r, y, x, y - r); }
  dashes(x1, y1, x2, y2, n) { for (let i = 0; i < n; i++) { const a = i / (n - .4), b = a + .6 / (n - .4); this.line(mix(x1, x2, a), mix(y1, y2, a), mix(x1, x2, b), mix(y1, y2, b)); } }
  flush(c, col, w, alpha = 1, glow = 1) {
    if (!this.n && !this.m) return; const l = this.l, a = this.a; c.beginPath();
    for (let i = 0; i < this.n; i += 4) { c.moveTo(l[i], l[i + 1]); c.lineTo(l[i + 2], l[i + 3]); }
    for (let i = 0; i < this.m; i += 5) { const x = a[i], y = a[i + 1], r = a[i + 2], s = a[i + 3]; c.moveTo(x + cos(s) * r, y + sin(s) * r); c.arc(x, y, r, s, a[i + 4]); }
    c.globalAlpha = alpha * .34; c.strokeStyle = '#04120c'; c.lineWidth = w + 2.2; c.stroke();                     // a dark edge keeps it readable on bright cloud
    c.strokeStyle = col; if (glow) { c.globalAlpha = alpha * .2 * glow; c.lineWidth = w + 3.6; c.stroke(); }
    c.globalAlpha = alpha; c.lineWidth = w; c.stroke(); c.globalAlpha = 1; this.n = this.m = 0;
  }
}

// One sheet of B612 Mono letters in one size and colour.
const FIRST = 32, COUNT = 97, EXTRA = { '°': 127, '×': 128 };
class Sheet {
  constructor(size, col, dpr, bold) {
    this.size = size; this.adv = round(size * .65 * dpr) / dpr; const p = this.pad = Math.ceil(size * .34 + 2), w = this.w = Math.ceil((this.adv + p * 2) * dpr), h = this.h = Math.ceil((size * 1.05 + p * 2) * dpr); this.cw = w / dpr; this.ch = h / dpr; this.dpr = dpr;
    const c = this.c = document.createElement('canvas'); c.width = w * 14; c.height = h * 7; const g = c.getContext('2d'); g.font = `${bold ? 700 : 400} ${size * dpr}px "B612 Mono", ui-monospace, monospace`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    for (let pass = 0; pass < 3; pass++) { g.shadowColor = pass ? rgb(col, .5) : 'rgba(2,14,9,.85)'; g.shadowBlur = pass === 2 ? 0 : (pass ? size * .28 : size * .16) * dpr; g.fillStyle = pass ? rgb(col) : 'rgba(2,14,9,.5)';
      for (let i = 0; i < COUNT; i++) { const s = i === 95 ? '°' : i === 96 ? '×' : String.fromCharCode(FIRST + i); if (s !== ' ') g.fillText(s, (i % 14 + .5) * w, floor(i / 14) * h + h / 2 + size * .37 * dpr); } }
  }
  put(c, code, x, y) { const i = code - FIRST; if (i <= 0 || i >= COUNT) return; const d = this.dpr; c.drawImage(this.c, i % 14 * this.w, floor(i / 14) * this.h, this.w, this.h, round((x - this.pad) * d) / d, round((y - this.ch / 2) * d) / d, this.cw, this.ch); }
}

export class Hud {
  constructor(canvas = document.getElementById('hud'), { input = null } = {}) {
    this.canvas = canvas; this.c = canvas.getContext('2d'); this.input = input; this.sheets = new Map(); this.labels = new Map(); this.ink = new Ink(); this.dim = new Ink(); this.red = new Ink(); this.hot = new Ink(); this.pale = new Ink(); this.ice = new Ink();
    this.buf = new Uint8Array(16); this.o = { x: 0, y: 0 }; this.t = 0; this.acc = 0; this.v0 = -1; this.gk = 0; this.hurtK = 0; this.radioT = 0; this.radioA = 0; this.comboK = 0; this.combo = 0; this.vignettes = true; this.lost = 1; this.cityK = 0; this.cityWas = 1; this.safeTxt = ''; this.safeN = -1; this.fullK = 0;
    this.display = new Screens(); this.screens = this.display.canvases; this.dirty = -1;
    this.resize(); addEventListener('resize', () => this.refit()); document.fonts?.load('700 16px "B612 Mono"').then(() => Promise.all(['16px "B612 Mono"', '16px B612', '700 16px B612'].map(f => document.fonts.load(f)))).then(() => { this.sheets.clear(); this.labels.clear(); }).catch(() => {});
    store.onSetting(k => { if (k === 'hud') { this.sheets.clear(); this.labels.clear(); } });
  }
  // Only when something is different: the size, or the room the camera notch takes, which an iPhone tells a moment later.
  refit(w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight) { const cs = getComputedStyle(document.documentElement), a = parseFloat(cs.getPropertyValue('--safe-l')) || 0, b = parseFloat(cs.getPropertyValue('--safe-r')) || 0; if (w !== this.W || h !== this.H || a !== this.sl || b !== this.sr || this.dpr !== min(devicePixelRatio || 1, 2)) this.resize(w, h); }
  resize(w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight, dpr = min(devicePixelRatio || 1, 2)) {
    this.W = w; this.H = h; this.dpr = dpr; this.canvas.width = round(w * dpr); this.canvas.height = round(h * dpr); this.sheets.clear(); this.labels.clear(); const c = this.c, r = hypot(w, h) / 2, cs = getComputedStyle(document.documentElement); this.sl = parseFloat(cs.getPropertyValue('--safe-l')) || 0; this.sr = parseFloat(cs.getPropertyValue('--safe-r')) || 0;                  // rounded corners and camera notches
    const g = (a, b, col) => { const q = c.createRadialGradient(w / 2, h / 2, r * a, w / 2, h / 2, r * b); q.addColorStop(0, rgb(col, 0)); q.addColorStop(1, rgb(col, 1)); return q; }; this.vHurt = g(.45, 1.05, [150, 12, 4]); this.vG = g(.18, .85, [0, 0, 0]); this.vRed = g(.3, 1, [120, 0, 0]); const m = min(w, h), k = (x, R) => { const q = c.createRadialGradient(x, 0, 0, x, 0, R); q.addColorStop(0, 'rgba(6,20,30,.38)'); q.addColorStop(.55, 'rgba(6,20,30,.21)'); q.addColorStop(1, 'rgba(6,20,30,0)'); return q; }; this.cornerR = m * .62; this.cornerL = k(0, this.cornerR); this.cornerRt = k(w, this.cornerR);
  }

  // --- text ---------------------------------------------------------------------------------------------------
  sheet(size, col = this.col, bold = true) { size = round(size * 2) / 2; const k = size * 1e4 + (bold ? 5e3 : 0) + (col[0] * 7 + col[1] * 3 + col[2]) % 4999; let s = this.sheets.get(k); if (!s) { if (this.sheets.size > 30) this.sheets.clear(); this.sheets.set(k, s = new Sheet(size, col, this.dpr, bold)); } return s; }
  // align: -1 text starts at x, 0 is centred on x, 1 ends at x. y is the middle of the line.
  // A point or comma takes half the room of a digit.
  text(f, str, x, y, align = 0) {
    const n = str.length, a = f.adv, slim = i => str[i] === ',' || str[i] === '.'; let w = n * a; for (let i = 0; i < n; i++) if (slim(i)) w -= a * .5; x -= align < 0 ? 0 : align ? w : w / 2;
    for (let i = 0; i < n; i++) { const p = slim(i); f.put(this.c, EXTRA[str[i]] || str.charCodeAt(i), p ? x - a * .25 : x, y); x += p ? a * .5 : a; } return x;
  }
  // Numbers, straight from the value to the sheet.
  int(f, v, x, y, align = 0, digits = 1, sep = false) { return this.dec(f, v, 0, x, y, align, digits, sep); }
  dec(f, v, places, x, y, align = 0, digits = 1, sep = false) {
    const b = this.buf, neg = v < 0; let q = round(abs(v) * 10 ** places), n = 0, k = 0; if (!(q < 1e9)) q = 0;
    do { if (places && k === places) b[n++] = 46; else if (sep && k > places && (k - places) % 3 === 0) b[n++] = 44; b[n++] = 48 + q % 10; q = floor(q / 10); k++; } while (q > 0 || k < digits + places); if (neg) b[n++] = 45;
    const a = f.adv; let w = n * a; for (let i = 0; i < n; i++) if (b[i] === 46 || b[i] === 44) w -= a * .5; x -= align < 0 ? 0 : align ? w : w / 2;
    for (let i = n - 1; i >= 0; i--) { const p = b[i] === 46 || b[i] === 44; f.put(this.c, b[i], p ? x - a * .25 : x, y); x += p ? a * .5 : a; } return x;
  }
  // Proportional text (names, sentences): drawn once, kept as a picture. Returns { w, h }.
  label(str, size, x, y, align = 0, col = WHITE, bold = false, alpha = 1, wrap = 0) {
    const k = str + '|' + size + col[0] + bold + (wrap | 0); let l = this.labels.get(k); const d = this.dpr;
    if (!l) {
      if (this.labels.size > 90) this.labels.clear(); const c = document.createElement('canvas'); let g = c.getContext('2d'); const font = `${bold ? 700 : 400} ${size * d}px B612, system-ui, sans-serif`; g.font = font; const lines = [];
      if (wrap) { let s = ''; for (const w of str.split(' ')) { const n = s ? s + ' ' + w : w; if (s && g.measureText(n).width > wrap * d) { lines.push(s); s = w; } else s = n; } lines.push(s); } else lines.push(str);
      const tw = max(...lines.map(s => g.measureText(s).width)) / d, p = 5, lh = round(size * 1.4); l = { c, w: tw, h: lines.length * lh, p, lh, lines: lines.length }; c.width = Math.ceil((tw + p * 2) * d); c.height = Math.ceil((l.h + p * 2) * d); g = c.getContext('2d'); g.font = font; g.textBaseline = 'middle'; g.fillStyle = rgb(col); g.shadowColor = 'rgba(2,10,14,.8)'; g.shadowBlur = 3 * d;
      for (let j = 0; j < 2; j++) lines.forEach((s, i) => g.fillText(s, p * d, (p + lh * (i + .54)) * d)); this.labels.set(k, l);
    }
    const c = this.c, X = x - l.p - (align < 0 ? 0 : align ? l.w : l.w / 2), Y = y - l.p - l.lh / 2; c.globalAlpha = alpha; c.drawImage(l.c, round(X * d) / d, round(Y * d) / d, l.c.width / d, l.c.height / d); c.globalAlpha = 1; return l;
  }

  // --- the frame ------------------------------------------------------------------------------------------------
  draw(s, dt) {
    this.input?.film?.(s.mode === 'cine'); const c = this.c, W = this.W, H = this.H, d = this.dpr; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, W, H); this.t += dt; this.s = s; const mode = s.mode;
    this.col = COLOURS[store.settings.hud] || COLOURS.green; this.css = this.cssFor === this.col ? this.css : rgb(this.cssFor = this.col); this.u = UNITS[store.settings.units] || UNITS.aviation; this.calm = store.settings.reducedMotion || store.settings.reduceFlash;
    this.dirty = mode === 'cockpit' ? this.display.tick(s, dt, this.col, this.u) : -1;
    if (this.v0 >= 0 && dt > 0) this.acc += ((s.speed - this.v0) / dt - this.acc) * min(1, dt * 2.5); this.v0 = s.speed;
    this.hurtK = max(s.hurt || 0, this.hurtK - dt * 1.6); this.gk += (clamp(((s.g ?? 1) - 6.2) / 3.2, 0, 1) - this.gk) * min(1, dt * 1.3);
    if (this.vignettes) { if (this.gk > .02) { c.globalAlpha = this.gk * .8; c.fillStyle = this.vG; c.fillRect(0, 0, W, H); } const r = clamp((-1.2 - (s.g ?? 1)) / 2, 0, 1); if (r > 0) { c.globalAlpha = r * .5; c.fillStyle = this.vRed; c.fillRect(0, 0, W, H); } const h = max(this.hurtK * .7, s.hp < .3 ? (.3 - s.hp) * 1.4 * (this.calm ? .7 : .7 + .3 * sin(this.t * 5)) : 0); if (h > .01) { c.globalAlpha = min(1, h); c.fillStyle = this.vHurt; c.fillRect(0, 0, W, H); } c.globalAlpha = 1; }
    if (mode === 'cine') { this.message(s, dt); return; }
    this.device = s.device || this.input?.s.device; this.touch = this.device === 'touch'; this.phone = this.touch; this.k = clamp(min(W / 1280, H / 720), .74, 1.7); this.frame(s);
    if (this.phone) this.simple(s); else if (mode === 'cockpit') this.glass(s, dt); else this.chase(s, dt);
    this.helmet(s, dt); this.edges(s, dt); this.power(s, dt); this.clock(s, dt); if (s.arcade) arcade(this, s, dt); this.message(s, dt);
  }
  clear() { const c = this.c; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.canvas.width, this.canvas.height); }

  // Which way is up on screen, and how many pixels one radian is, both measured at the nose.
  frame(s) {
    const o = this.o, W = this.W, H = this.H; this.bx = s.bore?.x ?? W / 2; this.by = s.bore?.y ?? H / 2; this.ppr = H / 2 / tan((s.fov || 60) * D2R / 2); this.ux = -sin(s.roll); this.uy = -cos(s.roll);
    if (s.horizon && s.horizon(s.pitch - .03, 0, o)) { const x = o.x, y = o.y; if (s.horizon(s.pitch + .03, 0, o)) { const dx = o.x - x, dy = o.y - y, m = hypot(dx, dy); if (m > 1) { this.ux = dx / m; this.uy = dy / m; this.ppr = m / .06; } } }
  }

  ladder(s, step, half, gap, reach, f, ink) {
    const { bx, by, ux, uy, ppr, c } = this, rx = -uy, ry = ux, p = s.pitch / D2R, a = Math.ceil((p - reach) / step) * step, ang = atan2(ry, rx), d = this.dpr, k = f.size;
    for (let e = a; e <= p + reach; e += step) {
      if (abs(e) > 90) continue; const y = tan((e - p) * D2R) * ppr, x0 = bx + ux * y, y0 = by + uy * y;
      if (e === 0) { ink.line(x0 - rx * half * 1.75, y0 - ry * half * 1.75, x0 - rx * gap, y0 - ry * gap); ink.line(x0 + rx * gap, y0 + ry * gap, x0 + rx * half * 1.75, y0 + ry * half * 1.75); continue; }
      const up = e > 0, h = half * (up ? 1 : .94), tip = up ? -k * .55 : k * .55, slope = up ? 0 : min(.35, -e * .006) * h;                // rungs below the horizon lean towards it
      for (let i = -1; i <= 1; i += 2) {
        const xa = x0 + rx * gap * i, ya = y0 + ry * gap * i, xb = x0 + rx * h * i + ux * slope * -1, yb = y0 + ry * h * i + uy * slope * -1;
        if (up) ink.line(xa, ya, xb, yb); else ink.dashes(xa, ya, xb, yb, 3); ink.line(xb, yb, xb + ux * tip, yb + uy * tip);
        const tx = xb + rx * i * k * 1.15, ty = yb + ry * i * k * 1.15; c.setTransform(d * cos(ang), d * sin(ang), -d * sin(ang), d * cos(ang), tx * d, ty * d); this.int(f, abs(e), 0, 0, 0);
      }
    }
    c.setTransform(d, 0, 0, d, 0, 0);
  }

  // A vertical tape. side -1: scale on the left of x. Returns nothing; the box shows the exact value.
  tape(ink, f, F, x, y, h, v, minor, major, span, side, digits) {
    const px = h / span, lo = v - span / 2, k = f.size, bw = F.adv * digits + k * .8, bh = F.size * .78, first = Math.ceil(lo / minor) * minor; ink.line(x, y - h / 2, x, y + h / 2);
    for (let i = first; i <= lo + span; i += minor) { if (i < 0) continue; const Y = y - (i - v) * px, M = i % major === 0; ink.line(x, Y, x + side * k * (M ? .75 : .4), Y); if (M && abs(Y - y) > bh + k * .6 && abs(Y - y) < h / 2 - k * .3) this.int(f, i, x + side * k * 1.05, Y, side > 0 ? -1 : 1); }
    const X = x + side * k * .5; ink.line(X, y, X + side * k * .5, y - k * .5); ink.line(X, y, X + side * k * .5, y + k * .5); const a = X + side * k * .5, b = a + side * bw; ink.line(a, y - k * .5, a, y - bh); ink.line(a, y - bh, b, y - bh); ink.line(b, y - bh, b, y + bh); ink.line(b, y + bh, a, y + bh); ink.line(a, y + bh, a, y + k * .5);
    this.int(F, v, side > 0 ? b - k * .4 : a - k * .4, y, 1); return b;
  }
  headingTape(ink, f, F, x, y, w, hdg, s) {
    const px = w / 50, k = f.size; for (let i = Math.ceil((hdg - 25) / 5) * 5; i <= hdg + 25; i += 5) { const X = x + (i - hdg) * px, M = i % 10 === 0; ink.line(X, y, X, y - k * (M ? .6 : .35)); if (M && abs(X - x) > F.adv * 1.5 + k * .35 + f.adv * 1.15 && abs(X - x) < w / 2 - k * .4) this.int(f, ((i / 10 % 36) + 36) % 36, X, y - k * 1.25, 0, 2); }
    ink.line(x - w / 2, y, x + w / 2, y); ink.line(x, y + 2, x - k * .45, y + k * .7); ink.line(x, y + 2, x + k * .45, y + k * .7); const b = F.adv * 1.5 + k * .35, t = F.size * .72; ink.box(x, y - k * 1.25, b, t); this.int(F, ((round(hdg) % 360) + 360) % 360, x, y - k * 1.25, 0, 3);
    const w0 = s.waypoint; if (w0 && w0.rel !== undefined) { const X = x + clamp(w0.rel / D2R * px, -w / 2, w / 2); ink.line(X - k * .4, y + k * .35, X, y + k * 1.05); ink.line(X + k * .4, y + k * .35, X, y + k * 1.05); ink.line(X - k * .4, y + k * .35, X + k * .4, y + k * .35); }
  }

  // Flight path marker, energy caret, angle of attack bracket.
  path(s, ink, r, x0, y0, rx, ry) {
    const v = s.velocity; if (!v) return; const x = clamp(v.x, x0 - rx, x0 + rx), y = clamp(v.y, y0 - ry, y0 + ry), off = x !== v.x || y !== v.y; ink.arc(x, y, r); ink.line(x - r, y, x - r * 2.5, y); ink.line(x + r, y, x + r * 2.5, y); ink.line(x, y - r, x, y - r * 1.9); if (off) { ink.line(x - r * .7, y - r * .7, x + r * .7, y + r * .7); ink.line(x - r * .7, y + r * .7, x + r * .7, y - r * .7); }
    const e = clamp((s.accel ?? this.acc) / 9.81 * this.ppr * .35, -r * 7, r * 7), X = x - r * 3.3; ink.line(X, y - e, X - r * .9, y - e - r * .7); ink.line(X, y - e, X - r * .9, y - e + r * .7);
    if (s.aoa > 6) { const m = (s.aoa - 11) * r * .55, B = x - r * 5.2, h = r * 2.4, Y = y + clamp(m, -r * 6, r * 6); ink.line(B, Y - h, B, Y + h); ink.line(B, Y - h, B + r * .8, Y - h); ink.line(B, Y, B + r * .5, Y); ink.line(B, Y + h, B + r * .8, Y + h); }
  }

  // Two lines as far apart as a fighter's wings look at each range, bent by our own turn: fit the target between them and fire.
  funnel(s, ink, f) {
    const { bx, by, ppr } = this, vb = 1050, a = (s.g ?? 1) * 9.81, q = a / max(80, s.speed); let px1, px2, py;
    for (let i = 0; i <= 9; i++) { const R = 220 + i * i * 12, t = R / vb, y = by + (q * t + .5 * a * t / vb) * ppr, w = 5.6 / R * ppr; if (i) { ink.line(px1, py, bx - w, y); ink.line(px2, py, bx + w, y); } px1 = bx - w; px2 = bx + w; py = y; }
  }

  // --- cockpit: everything on the combiner glass -----------------------------------------------------------------------
  glass(s, dt) {
    const c = this.c, H = this.H, W = this.W, u = this.u, real = s.glass?.w > min(W * .24, H * .42), g = real ? s.glass : null, gw = g?.w || min(W * .42, H * .76), gh = g?.h || gw * .70, gx = g?.x ?? this.bx, gy = g?.y ?? this.by - gh * .03;
    // A glass too small to read from: draw at a readable size around the sight, as a helmet display would.
    const base = clamp(gw / 27, 9, 19), f = this.sheet(base), F = this.sheet(base * 1.2), S = this.sheet(base * .86, this.col), ink = this.ink, dim = this.dim, lw = clamp(gw / 260, 1.1, 2); this.G = this.G || {}; Object.assign(this.G, { x: gx, y: gy, w: gw / 2, h: gh / 2 });
    c.save(); c.beginPath(); if (real) c.roundRect(gx - gw / 2, gy - gh / 2, gw, gh, gw * .13); else c.rect(gx - gw / 2, gy - gh * .56, gw, this.by - gy + gh * .87); c.clip();                      // nothing green over the instrument panel
    const L = gx - gw * .3, R = gx + gw * .3, k = base;
    const { bx, by } = this; ink.line(bx - k * .9, by, bx - k * .25, by); ink.line(bx + k * .25, by, bx + k * .9, by); ink.line(bx, by - k * .9, bx, by - k * .25); ink.line(bx, by + k * .25, bx, by + k * .9);
    this.ladder(s, 5, gw * .155, gw * .06, real ? 13 : gh * .40 / this.ppr / D2R, S, dim); this.path(s, ink, k * .55, gx, gy, gw * .22, gh * .36); this.headingTape(ink, S, f, gx, gy - gh * (real ? .365 : .42), gw * .44, s.heading, s);
    const th = gh * (real ? .4 : .5), ty = gy - gh * .04, spd = s.speed * u.v, alt = s.alt * u.h; this.tape(ink, S, f, L, ty, th, spd, u.vMinor, u.vMajor, u.vMajor * 3.2, -1, 4); this.tape(ink, S, f, R, ty, th, alt, u.hMinor, u.hMajor, u.hMajor * 3.2, 1, 5);
    // Above the tapes: Mach and g on the left, the target on the right. Below them, still over the coaming: angle of attack and radar height.
    const lx = gx - gw * .45, rx = gx + gw * .45, row = k * 1.35, y1 = ty - th / 2 - row * .75, y0 = y1 - row, y2 = ty + th / 2 + row * .85, T = this.selected(s), seek = s.missiles > 0;
    this.text(S, 'M', lx, y0, -1); this.dec(S, s.mach, 2, lx + S.adv * 2, y0, -1); this.text(S, 'G', lx, y1, -1); this.dec(S, s.g, 1, lx + S.adv * 2, y1, -1); this.text(S, 'A', lx, y2, -1); this.dec(S, s.aoa, 1, lx + S.adv * 2, y2, -1); if (s.burner) this.text(S, 'AB', lx + S.adv * 7, y2, -1);
    if (T) { this.dec(S, T.dist * u.d, 1, rx - S.adv * 3, y0, 1); this.text(S, u.dn, rx, y0, 1); if (T.closure !== undefined) { this.int(S, T.closure * u.v, rx - S.adv * 3, y1, 1); this.text(S, 'VC', rx, y1, 1); } } if (s.agl * u.h < u.low) { this.text(S, 'R', rx - S.adv * 6, y2, -1); this.int(S, s.agl * u.h, rx, y2, 1); }
    if (real) { const y = gy + gh * .43; this.text(S, 'GUN', gx - gw * .17, y - row, -1); if (s.ammo < 0) this.endless(ink, gx - gw * .17 + k * .9, y, k * .3); else this.int(S, s.ammo, gx - gw * .17, y, -1); this.text(S, 'MSL', gx, y - row); this.int(S, s.missiles, gx, y); this.text(S, 'FLR', gx + gw * .17, y - row, 1); this.int(S, s.flares, gx + gw * .17, y, 1); }          // without room on the glass the centre screen has these
    this.funnel(s, dim); if (seek) this.seeker(s, ink, k); if (s.lead) this.pipper(s, ink, k, T);
    for (let i = 0; i < s.targets.length; i++) { const t = s.targets[i]; if (t.on && this.inGlass(t.x, t.y)) this.target(t, ink, S, k, u, true); }
    const w = s.warnings; if (w?.length && (this.calm || this.t % .36 < .24)) { const X = this.sheet(base * 1.7), n = w[0]; this.text(X, n, gx, gy + gh * .13); if (n === 'PULL UP') { const z = gw * .13; ink.line(gx - z * 1.7, gy - z, gx - z * .2, gy); ink.line(gx - z * 1.7, gy + z, gx - z * .2, gy); ink.line(gx + z * 1.7, gy - z, gx + z * .2, gy); ink.line(gx + z * 1.7, gy + z, gx + z * .2, gy); } }
    dim.flush(c, this.css, lw * .9, .8); ink.flush(c, this.css, lw, 1, 1.3); c.restore();
  }
  inGlass(x, y) { const g = this.G; return abs(x - g.x) < g.w * .93 && abs(y - g.y) < g.h * .93; }
  selected(s) { const a = s.targets; for (let i = 0; i < a.length; i++) if (a[i].selected) return a[i]; return null; }

  endless(ink, x, y, r) { ink.arc(x - r, y, r); ink.arc(x + r, y, r); }
  seeker(s, ink, k) {                                                          // where the missile is looking, then the target it has
    const T = this.selected(s), r = 4.2 * D2R * this.ppr; let x = this.bx, y = this.by; if (T && T.on && T.lock > 0) { const l = T.locked ? 1 : T.lock * T.lock * (3 - 2 * T.lock); x = mix(x, T.x, l); y = mix(y, T.y, l); }
    if (T?.locked) { const q = k * 1.5; ink.diamond(x, y, q); } else { const n = 18, a = this.calm ? 0 : this.t * .25; for (let i = 0; i < n; i++) ink.arc(x, y, r * (T?.lock > 0 ? mix(1, .35, T.lock) : 1), a + i / n * TAU, a + (i + .55) / n * TAU); }
  }
  pipper(s, ink, k, T, on) { if (s.ongun && !on) return; const { x, y } = s.lead, r = k * 1.25; ink.arc(x, y, 1.2); ink.arc(x, y, r); if (T) { const a = clamp(T.dist / 1800, 0, 1) * TAU - PI / 2; ink.line(x + cos(a) * r, y + sin(a) * r, x + cos(a) * r * .55, y + sin(a) * r * .55); ink.line(x, y - r, x, y - r * 1.3); } }   // the tick runs back to the top as the range closes

  // About to fire at us: red claws that close in.
  claws(x, y, k, v) { const r = k * (3.4 - 1.5 * v), q = k * .9; for (let i = -1; i <= 1; i += 2) for (let j = -1; j <= 1; j += 2) { this.red.line(x + i * r, y + j * r, x + i * (r - q), y + j * r); this.red.line(x + i * r, y + j * r, x + i * r, y + j * (r - q)); } }
  target(t, ink, f, k, u, plain) {
    const w = t.wide ? t.wide / max(60, t.dist) * this.ppr : 0, S = t.selected, r = max(w * .5, clamp(t.size || 900 / max(60, t.dist) * k * .5, k * .85, k * 3.4)); if (w > r) { ink.corners(t.x, t.y, w, r, k * (S ? 1.1 : .7)); if (t.locked) ink.diamond(t.x, t.y, k * .7); }      // something wide gets a wide frame: it shall not hide what it points at
    else if (S) { ink.box(t.x, t.y, r, r); if (t.locked) { ink.diamond(t.x, t.y, r * 1.42); } } else if (t.kind === 'missile' || t.kind === 'bomb') ink.diamond(t.x, t.y, k * .5); else if (t.kind === 'wasp') { const q = k * .42; ink.line(t.x - q, t.y - r * .7 - q, t.x, t.y - r * .7); ink.line(t.x + q, t.y - r * .7 - q, t.x, t.y - r * .7); } else ink.corners(t.x, t.y, r * .9, r * .9, r * .5);                       // small drones get a tick each: eighty boxes would hide the swarm
    if (S && t.fresh > 0) { const q = r + k * 5 * t.fresh * t.fresh; this.pale.corners(t.x, t.y, q, q, k * 1.2); this.lit = true; }          // just picked by hand: a frame closes in on it
    if (t.raid) { const q = k * .95, y = t.y - r - k * .4; this.red.line(t.x - q, y - q, t.x, y); this.red.line(t.x + q, y - q, t.x, y); this.red.line(t.x - q, y - q * 1.7, t.x, y - q * .7); this.red.line(t.x + q, y - q * 1.7, t.x, y - q * .7); this.told = true; }          // one of an attack run: these first
    if (S) { const y = t.y + max(r, k * 2) + f.size * 1.05, X = max(t.x - r, this.sl + 10);     // its words stay on the screen, and off the radar and the line of text at the top
      if (!plain && !(this.phone && y < (X < this.scopeBox + 8 ? this.scopeBox - this.sl + 8 : 56))) { const x = this.dec(f, t.dist * u.d, 1, X, y, -1); if (t.name && t.kind !== 'wasp' && !(this.phone && t.y - r < 90)) this.label(t.name, f.size * .95, X, t.y - r - f.size * .85 - (t.raid ? k * 1.8 : 0), -1, this.foe, true); this.advise(this.s.advice, x + f.adv * .8, y, f.size * 1.08); } if (t.hp !== undefined && t.hp < 1) { ink.line(t.x - r, t.y + r + 3, t.x - r + 2 * r * max(0, t.hp), t.y + r + 3); } }
    if (t.guard > 0) this.ice.line(t.x - r, t.y + r + (S ? 7 : 3), t.x - r + 2 * r * t.guard, t.y + r + (S ? 7 : 3));                       // its energy shield, blue like ours
  }

  // What to do with it this second. Bright when it is time to press, pale while it is not.
  advise(A, x, y, size) { if (!A?.t || A.a === 'flare') return; const go = !!A.a, n = this.label(A.t, size, x, y, -1, go ? GOLD : WHITE, true, go ? 1 : .8), k = go && !this.touch && this.input?.label?.(A.a); if (k && k !== 'Not set') this.keycap(k, x + n.w + size * 1.1 + this.measure(k, size * .85, 0).w, y, size * .85); }
  // Something is about to hit: a ring closes on the sight, and when it is there it is time to dodge. After a perfect one the same ring runs out in gold: double damage.
  dodge(s, k) {
    const D = s.dodge, { c, bx, by } = this, R = k * 3.1, w = this.red, one = max(1, this.k); this.asked = false; if (!D) return; if (D.counter > 0) { const v = D.counter / 4.5; w.arc(bx, by, R, -PI / 2, -PI / 2 + v * TAU); w.flush(c, 'rgb(255,214,96)', 3 * one, 1, 1.4); this.text(this.sheet(max(15, k * 1.25), AMBER), '×2', bx + R + k * .7, by, -1); }
    if (D.on || !D.ready || D.soon > 3.2) return; const now = D.last, q = clamp((D.soon - .5) / 2.7, 0, 1), key = !this.touch && this.input?.label?.('flare'); this.asked = true; w.arc(bx, by, R); w.arc(bx, by, R * (1 + 2.4 * q)); w.flush(c, now ? 'rgb(255,244,190)' : 'rgb(255,84,64)', (now ? 4 : 2.4) * one, 1, 1.6);
    const z = max(16, k * 1.3) * (now && !this.calm ? 1.12 : 1), y = by + R + z * 1.1, n = this.label('Dodge', z, bx, y, 0, now ? GOLD : RED, true); if (key && key !== 'Not set') this.keycap(key, bx + n.w / 2 + z * 1.4 + this.measure(key, z * .8, 0).w, y, z * .8);
  }

  // What the last hit did, where the eye already is: white for the hull, warm and wide for something vital, blue brackets for a shield, grey for armour.
  struck(s, k) {
    const { c } = this, w = this.red, p = s.lead || s.aim || { x: this.bx, y: this.by }, a = s.hits, kind = s.hitKind, one = max(1, this.k), fade = min(1, a * 2.2);
    if (kind === 'shield') { const r = k * (1.05 + (1 - a) * .5); w.arc(p.x, p.y, r, -.62, .62); w.arc(p.x, p.y, r, PI - .62, PI + .62); w.flush(c, 'rgb(120,205,255)', 2.6 * one, fade, 1.4); return; }
    const crit = kind === 'crit', dull = kind === 'armour', r = k * ((crit ? .8 : .65) + (1 - a) * .5), q = k * (crit ? 1.15 : dull ? .42 : .75); for (let i = -1; i <= 1; i += 2) for (let j = -1; j <= 1; j += 2) w.line(p.x + i * r, p.y + j * r, p.x + i * (r + q), p.y + j * (r + q));
    w.flush(c, crit ? 'rgb(255,214,96)' : dull ? 'rgb(170,178,184)' : 'rgb(246,250,250)', (crit ? 3.2 : 1.9) * one, fade, crit ? 1.5 : .6);
  }

  // --- helmet sight: the parts that follow the world, in both views ----------------------------------------------------------
  helmet(s, dt) {
    const { c, W, H, u } = this, k = (this.phone ? 15 : 13) * this.k, inside = s.mode === 'cockpit' && !this.phone, f = this.sheet(max(11, k * .92), this.foe = inside ? this.col : FOE), ink = inside ? this.ink : this.hot, cx = W / 2, cy = H / 2, ex = W / 2 - 46 * this.k, ey = H / 2 - 56 * this.k;
    let near = 0; for (let i = 0; i < s.targets.length; i++) {
      const t = s.targets[i]; if (t.tell > 0) { if (t.on) this.claws(t.x, t.y, k, t.tell); else { const a = t.ang, sx = sin(a), sy = -cos(a), q = min(ex * .66 / max(.001, abs(sx)), ey * .72 / max(.001, abs(sy))), x = cx + sx * q, y = cy + sy * q; for (let n = 0; n < 3; n++) { const z = k * (1.2 + n * .5 * t.tell); this.red.line(x + sx * z, y + sy * z, x - sy * z - sx * z * .3, y + sx * z - sy * z * .3); this.red.line(x + sx * z, y + sy * z, x + sy * z - sx * z * .3, y - sx * z - sy * z * .3); } } this.told = true; } if (t.on) { if (!inside || !this.inGlass(t.x, t.y)) this.target(t, ink, f, k, u, false); continue; }
      if (!t.selected && (this.phone || t.kind === 'wasp' && (t.dist > 1500 || ++near > 4))) continue;                              // of a swarm only the closest few get an arrow
      const a = t.ang ?? atan2(t.x - cx, cy - t.y), sx = sin(a), sy = -cos(a), q = this.phone ? H * .28 : min(ex * .72 / max(.001, abs(sx)), ey * .8 / max(.001, abs(sy))), x = cx + sx * q, y = cy + sy * q, z = k * (t.selected ? (this.phone ? 1.6 : .95) * (1 + (this.calm ? 0 : 1.2 * t.fresh)) : .6);   // a chevron on the rim: turn this way
      ink.line(x + sx * z, y + sy * z, x - sy * z * .8 - sx * z * .4, y + sx * z * .8 - sy * z * .4); ink.line(x + sx * z, y + sy * z, x + sy * z * .8 - sx * z * .4, y - sx * z * .8 - sy * z * .4); if (t.selected) { ink.line(x - sy * z * .8 - sx * z * .4, y + sx * z * .8 - sy * z * .4, x + sy * z * .8 - sx * z * .4, y - sx * z * .8 - sy * z * .4); this.dec(f, t.dist * u.d, 1, x - sx * k * 2, y - sy * k * 1.8); if (t.fresh > 0 && t.name) this.label(t.name, f.size, x - sx * k * 2, y - sy * k * 1.8 + f.size * 1.2, 0, this.foe, true); }
    }
    // an attack run out of sight: this way
    const Q = s.raid; if (Q && !Q.on) { const sx = sin(Q.ang), sy = -cos(Q.ang), q = this.phone ? H * .36 : min(ex * .62 / max(.001, abs(sx)), ey * .68 / max(.001, abs(sy))), x = cx + sx * q, y = cy + sy * q, z = k * 1.5; for (let n = 0; n < 2; n++) { const b = n * k * .9, X = x + sx * b, Y = y + sy * b; this.red.line(X + sx * z * .6, Y + sy * z * .6, X - sy * z - sx * z * .3, Y + sx * z - sy * z * .3); this.red.line(X + sx * z * .6, Y + sy * z * .6, X + sy * z - sx * z * .3, Y - sx * z - sy * z * .3); } this.told = true; }
    if (ink.n || ink.m) ink.flush(c, inside ? this.css : 'rgb(255,86,62)', 1.6 * max(1, this.k), 1, inside ? 1 : .6);
    if (this.lit) { this.lit = false; this.pale.flush(c, 'rgb(255,244,190)', 2.4 * max(1, this.k), 1, 1.4); }
    if (this.ice.n) this.ice.flush(c, 'rgb(120,205,255)', 2.6 * max(1, this.k), 1, 1.6);
    if (this.told) { this.told = false; this.red.flush(c, 'rgb(255,60,44)', 2.4 * max(1, this.k), 1, 1.6); }
    const w = s.waypoint, busy = this.phone && w?.on && this.selected(s); if (w && !(busy && busy.on && hypot(busy.x - w.x, busy.y - w.y) < 90)) { const x = w.on ? w.x : cx + sin(w.ang || 0) * (this.phone ? H * .37 : ex * .66), y = w.on ? w.y : cy - cos(w.ang || 0) * (this.phone ? H * .37 : ey * .74); this.ink.diamond(x, y, k * .55); this.ink.arc(x, y, 1); const free = !this.phone || !this.selected(s); if (w.name && free) this.label(w.name, max(11, k * .85), x, y - k * 1.3, 0, WHITE, false, .9); if (free) this.dec(this.sheet(max(10.5, k * .8)), w.dist * u.d, 1, x, y + k * 1.25); }
    // Where the mouse points: the jet flies towards it.
    if (s.aim && !this.phone && !(this.input && this.input.s.direct)) { const { x, y } = s.aim, r = k * .72, X = this.bx, Y = this.by, m = hypot(x - X, y - Y); this.pale.arc(x, y, r); this.pale.arc(x, y, .9); if (m > k * 3) { const a = r / m, b = 1 - k * 1.1 / m; this.dim.dashes(mix(x, X, a), mix(y, Y, a), mix(x, X, b), mix(y, Y, b), clamp(m / 16, 3, 16) | 0); } }
    if (s.hits > .01) this.struck(s, k);
    // A kill is not just another hit: red, larger, and it stays a moment.
    if (s.killed > .01) { const p = s.aim || { x: this.bx, y: this.by }, g = 1 - s.killed, r = k * (.8 + g * 1.1), q = k * 1.25; for (let i = -1; i <= 1; i += 2) for (let j = -1; j <= 1; j += 2) this.red.line(p.x + i * r, p.y + j * r, p.x + i * (r + q), p.y + j * (r + q)); this.red.flush(c, 'rgb(255,70,50)', 3 * max(1, this.k), min(1, s.killed * 2), 1.4); }
    this.dodge(s, k); const N = s.note; if (N?.left > 0 && N.pop && !this.asked) this.label(N.text, max(14, k * 1.1), cx, this.phone ? this.by + k * 4.6 : cy + min(W, H) * .17, 0, N.good ? WHITE : AMBER, true, min(1, N.left * 4));
    // The small cross is where the barrels look, a few degrees round the nose at most. Once it sits on the lead mark it goes away and the mark itself turns warm: shoot.
    if (s.gun && s.lead && !s.ongun) { const { x, y } = s.gun, q = k * .34; this.pale.line(x - q, y, x + q, y); this.pale.line(x, y - q, x, y + q); }
    if (s.ongun && s.lead) { this.pipper(s, this.red, k, this.selected(s), true); this.red.flush(c, 'rgb(255,222,110)', 2.6 * max(1, this.k), 1, 1.4); }
    // Barrels getting hot: an arc under the ring that fills up, red once they have to cool.
    if (s.aim && (s.heat > .45 || this.jammed)) { const h = clamp(s.heat, 0, 1), J = this.jammed = s.heat >= .999 || this.jammed && s.heat > .35, n = PI * .62 * h, w = this.red; w.arc(s.aim.x, s.aim.y, k * 1.35, PI / 2 - n / 2, PI / 2 + n / 2); w.flush(c, J ? 'rgb(255,70,50)' : h > .75 ? 'rgb(255,176,70)' : 'rgb(236,240,236)', 2.6 * max(1, this.k), J && !this.calm && this.t * 5 % 1 > .6 ? .35 : clamp((h - .4) * 4, .3, 1), 1); }
    // Threat ring: missiles coming at us, the closer the longer.
    if (s.threats?.length) { const r = min(W, H) * .235; let near = 1e9; for (let i = 0; i < s.threats.length; i++) { const t = s.threats[i], a = t.ang - PI / 2, n = clamp(1 - t.dist / 6000, .1, 1), X = cx + cos(a) * r, Y = cy + sin(a) * r, z = k * (1.1 + n * 1.6), dx = cos(a), dy = sin(a); near = min(near, t.dist); this.red.arc(cx, cy, r, a - .07 - n * .16, a + .07 + n * .16); this.red.line(X - dx * z, Y - dy * z, X - dy * z * .5, Y + dx * z * .5); this.red.line(X - dx * z, Y - dy * z, X + dy * z * .5, Y - dx * z * .5); if (!this.phone) this.dec(this.sheet(max(11, k * .92), RED), t.dist * u.d, 1, X + dx * k * 1.8, Y + dy * k * 1.5); } const hz = clamp(6000 / near, 2, 9); this.red.flush(c, 'rgb(255,84,64)', 2.2 * max(1, this.k), this.calm || (this.t * hz) % 1 < .62 ? 1 : .35, 1.4); }
    if (this.hurtK > .02 && s.hurtAng !== undefined) { const a = s.hurtAng - PI / 2; this.red.arc(cx, cy, min(W, H) * .3, a - .32, a + .32); this.red.flush(c, 'rgb(255,60,40)', 5 * this.k, min(1, this.hurtK), 2); }
    this.dim.flush(c, this.css, 1.2, .5); this.pale.flush(c, 'rgb(246,250,250)', 1.6 * max(1, this.k), .95, .5); this.ink.flush(c, this.css, 1.5 * max(1, this.k));
  }

  // --- a phone, both views: only what a glance can take in. Speed and height, the horizon, where the gun points, where to shoot.
  simple(s) {
    const { c, W, H, u, ink, pale, bx, by } = this, F = this.sheet(15), f = this.sheet(12), cy = H * (W < 620 ? .385 : .44), off = min(W * .2, H * .46), k = 11, T = this.selected(s);
    // In the arcade the sky belongs to the enemies: no speed, and the height only when it gets very low.
    const low = s.agl * u.h < u.low * (s.arcade ? .4 : 1); c.globalAlpha = .85; if (!s.arcade) this.int(F, s.speed * u.v, W / 2 - off - 18, cy, 1); const e = !s.arcade || low ? this.int(low ? this.sheet(15, AMBER) : F, s.alt * u.h, W / 2 + off, cy, -1) : 0; c.globalAlpha = 1; if (!s.arcade) this.label(u.vn, 10, W / 2 - off, cy + 1, 1, this.col, false, .8); if (e) this.label(u.hn, 10, e + 4, cy + 1, -1, this.col, false, .8);
    this.ladder(s, 45, k * 7, k * 3.4, 40, f, this.dim); this.dim.flush(c, this.css, 1.6, .7, .5);
    pale.arc(bx, by, 9); pale.arc(bx, by, 1.1); for (let i = -1; i <= 1; i += 2) { pale.line(bx + i * 9, by, bx + i * 17, by); pale.line(bx, by + i * 9, bx, by + i * 14); }
    if (T && s.missiles > 0 && T.lock > 0) this.seeker(s, ink, k); if (s.lead) this.pipper(s, ink, k, T); this.scope(s, 10, true);
    ink.flush(c, this.css, 2, 1, .7); pale.flush(c, 'rgb(246,250,250)', 1.8, .95, .6); const w = s.warnings; if (w?.length && !(w[0] === 'MISSILE' && s.dodge) && (this.calm || this.t % .36 < .24)) this.text(this.sheet(20, w[0] === 'BINGO' ? AMBER : RED), w[0], W / 2, H * .66);
  }

  // --- chase view: numbers move out to the edges --------------------------------------------------------------------------
  chase(s, dt) {
    const { c, W, H, u, ink, dim, col } = this, k = 14 * this.k, f = this.sheet(max(11, k)), S = this.sheet(max(10.5, k * .84)), F = this.sheet(max(13, k * 1.3)), cx = W / 2, T = this.touch, cy = H * (this.phone ? .43 : .5), off = min(W * .3, H * (T ? .5 : .56)), th = H * (this.phone ? .3 : .34);
    const { bx, by } = this; ink.line(bx - k * 1.3, by, bx - k * .4, by); ink.line(bx + k * .4, by, bx + k * 1.3, by); ink.line(bx, by + k * .4, bx, by + k * .95); this.ladder(s, 10, k * 4.6, k * 2.1, 17, S, dim); dim.flush(c, this.css, 1.2 * max(1, this.k), .42, .5);
    this.path(s, ink, k * .5, bx, by, off * .7, H * .34); if (s.missiles > 0 && this.selected(s)) this.seeker(s, ink, k); if (s.lead) this.pipper(s, ink, k, this.selected(s)); this.funnelK = 0;
    this.tape(ink, S, F, cx - off, cy, th, s.speed * u.v, u.vMinor, u.vMajor, u.vMajor * 4, -1, 4); this.tape(ink, S, F, cx + off, cy, th, s.alt * u.h, u.hMinor, u.hMajor, u.hMajor * 4, 1, 5); this.label(u.vn, max(10.5, k * .84), cx - off - k * .4, cy - th / 2 - k * .9, 1, col); this.label(u.hn, max(10.5, k * .84), cx + off + k * .4, cy - th / 2 - k * .9, -1, col);
    let y = cy + th / 2 + k * (this.phone ? -1.4 : 1.1); const lx = this.phone ? cx - off + k * .7 : cx - off - k * 5.5, rx = cx + off + k * .4; this.text(S, 'M', lx, y, -1); this.dec(S, s.mach, 2, lx + S.adv * 2, y, -1); y += k * 1.35; this.text(S, 'G', lx, y, -1); this.dec(s.g > 7 ? this.sheet(max(10.5, k * .84), AMBER) : S, s.g, 1, lx + S.adv * 2, y, -1); if (s.agl * u.h < u.low) { this.text(S, 'R', rx, cy + th / 2 + k * 1.1, -1); this.int(S, s.agl * u.h, rx + S.adv * 2, cy + th / 2 + k * 1.1, -1); }
    // Throttle: a thin bar outside the speed tape, its top part is the afterburner.
    if (!T) { const x = cx - off - k * 7.6, y0 = cy + th / 2, h = th; dim.line(x, y0, x, y0 - h); dim.line(x - 3, y0 - h * .86, x + 3, y0 - h * .86); const t = s.throttle || 0; c.fillStyle = s.burner ? 'rgb(255,170,80)' : this.css; c.globalAlpha = .85; c.fillRect(x - 2, y0 - h * .86 * t, 4, h * .86 * t); if (s.burner) c.fillRect(x - 2, y0 - h, 4, h * .14); c.globalAlpha = 1; }
    this.headingTape(ink, S, f, cx, 44 * this.k + k * .6, min(W * (this.touch ? .25 : .3), 420 * this.k), s.heading, s); this.stores(s, k, S, f, F); if (!this.touch || H > 560) this.scope(s, k); else this.scope(s, k, true);
    dim.flush(c, this.css, 1.2, .55, .5); ink.flush(c, this.css, 1.5 * max(1, this.k), 1, .7);
    const w = s.warnings; if (w?.length && !(w[0] === 'MISSILE' && s.dodge) && (this.calm || this.t % .36 < .24)) this.text(this.sheet(max(18, k * 2), w[0] === 'BINGO' ? AMBER : RED), w[0], cx, cy + H * .2);
  }
  // Bottom right: what is left. Shapes first, numbers second.
  stores(s, k, S, f, F) {
    if (this.phone) return; const { c, W, H, ink, dim } = this, up = this.touch ? H * .02 + k * 5.2 : 0, R = W - this.sr - (this.touch ? k * 1.2 : 26 * this.k), w = k * 12; let y = this.touch ? up + k * 2 : H - 26 * this.k - k * 7.2;
    this.label('Gun', max(10.5, k * .86), R - w, y, -1, WHITE, false, .8); if (s.ammo < 0) this.endless(ink, R - k * .72, y, k * .32); else this.int(s.ammo < 60 ? this.sheet(max(13, k * 1.3), AMBER) : F, s.ammo, R, y, 1); y += k * .95; dim.line(R - w, y, R, y); if (s.heat > .01) { c.fillStyle = s.heat > .8 ? 'rgb(255,110,80)' : this.css; c.fillRect(R - w, y - 1.5, w * min(1, s.heat), 3); }
    y += k * 1.3; this.label('Missiles', max(10.5, k * .86), R - w, y, -1, WHITE, false, .8); const n = min(8, s.maxMissiles || max(4, s.missiles)); for (let i = 0; i < n; i++) { const x = R - (n - 1 - i) * k * .72 - k * .3, on = i < s.missiles, q = on ? ink : dim; q.line(x, y - k * .6, x, y + k * .5); if (on) { q.line(x - k * .2, y + k * .55, x, y + k * .2); q.line(x + k * .2, y + k * .55, x, y + k * .2); } }
    y += k * 1.45; this.label('Dodge', max(10.5, k * .86), R - w, y, -1, WHITE, false, .8); if (s.dodge) { const v = 1 - s.dodge.wait, W2 = k * 3.4; dim.line(R - W2, y, R, y); c.fillStyle = v >= 1 ? this.css : 'rgb(255,196,84)'; c.fillRect(R - W2, y - 1.5, W2 * v, 3); }
    y += k * 1.25; const bar = (v, col, h) => { c.globalAlpha = .28; c.fillStyle = '#04120c'; c.fillRect(R - w - 1, y - 1, w + 2, h + 2); c.fillStyle = col; c.globalAlpha = .22; c.fillRect(R - w, y, w, h); c.globalAlpha = 1; c.fillRect(R - w, y, w * clamp(v, 0, 1), h); };
    if (s.shield !== undefined) { bar(s.shield, 'rgb(140,216,255)', 4 * this.k); y += 4 * this.k + 4; } bar(s.hp, s.hp < .3 ? 'rgb(255,92,74)' : s.hp < .55 ? 'rgb(255,196,84)' : 'rgb(238,243,245)', 7 * this.k);
  }
  // Bottom left: radar seen from above, nose up.
  scope(s, k, small) {
    const { c, W, H, dim } = this, r = small ? k * 3.9 : 62 * this.k, x = this.sl + (small ? 16 + r : 26 * this.k + r), y = small ? 12 + r : H - 26 * this.k - r, range = s.radarRange || 12000; this.scopeBox = small ? x + r : 0; c.globalAlpha = .3; c.fillStyle = '#04120c'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.globalAlpha = 1;
    dim.arc(x, y, r); dim.arc(x, y, r * .5); dim.line(x, y, x - r * .5, y - r * .866); dim.line(x, y, x + r * .5, y - r * .866); this.ink.line(x, y - k * .35, x - k * .28, y + k * .3); this.ink.line(x, y - k * .35, x + k * .28, y + k * .3); this.blips(c, s, x, y, r, range, k * .2);
  }
  blips(c, s, x, y, r, range, q) { const a = s.radar || []; for (let i = 0; i < a.length; i++) { const b = a[i], d = hypot(b.dx, b.dz), m = d > range ? .97 : d / range, X = x + b.dx / (d || 1) * m * r, Y = y - b.dz / (d || 1) * m * r, k = b.kind; c.fillStyle = k === 'missile' ? 'rgb(255,214,90)' : k === 'friend' ? 'rgb(140,216,255)' : k === 'goal' ? this.css : 'rgb(255,112,86)'; const z = k === 'boss' || k === 'destroyer' ? q * 1.8 : k === 'missile' ? q * .6 : q; if (k === 'destroyer' || k === 'sam') c.fillRect(X - z, Y - z, z * 2, z * 2); else { c.beginPath(); c.arc(X, Y, z * 1.1, 0, TAU); c.fill(); } } }

  // --- screen edges, both views: objective, score, boss, transit -----------------------------------------------------------
  edges(s, dt) {
    const { c, W, H, col } = this, K = this.k, k = max(12, 14.5 * K), pad = 26 * K, small = this.phone, x = small ? (this.scopeBox || 0) + 14 : pad + this.sl, o = s.objective;
    { const R = this.cornerR; c.fillStyle = this.cornerL; c.fillRect(0, 0, R, R); c.fillStyle = this.cornerRt; c.fillRect(W - R, 0, R, R); }          // a little shade in the top corners, so the words survive a white sky
    // The job in one line. How to do it stays for a few seconds, then it makes room.
    if (o) {
      if (o.title !== this.goal) { this.goal = o.title; this.goalT = small ? 8 : 12; } else if (o.detail !== this.goalHow) this.goalT = max(this.goalT, small ? 3.5 : 6); this.goalHow = o.detail; this.goalT = max(0, this.goalT - dt);
      let y = small ? 20 : pad + k * .4; const room = small ? min(W * .3, 250) : min(W * .3, 330 * K), l = this.label(o.title, k, x, y, -1, WHITE, true, 1, room); y += l.h; if (o.detail && this.goalT > 0) { const m = this.label(o.detail, k * .86, x, y, -1, WHITE, false, .86 * min(1, this.goalT * 2), room); y += m.h; }
      if (o.total > 1) { const n = min(o.total, 12), w = small ? 7 : min(16 * K, 150 * K / n), g = small ? 3 : 4 * K; for (let i = 0; i < n; i++) { c.fillStyle = i < o.done / o.total * n ? this.css : 'rgba(238,243,245,.3)'; c.fillRect(x + i * (w + g), y - k * .3, w, small ? 3 : 4 * K); } } }
    let X = W - this.sr - (this.phone ? 134 : pad), y = this.phone ? 9 : pad;
    // The city: how much of it still stands, and who is safe in it. What was just lost stays red for a moment.
    if (s.city) {
      const C = s.city, v = clamp(C.integrity, 0, 1), w = this.phone ? 118 : 190 * K; if (this.cityName !== C.name) { this.cityName = C.name; this.cityWas = this.lost = v; } if (v < this.cityWas - .001) this.cityK = 1; this.cityWas = v; this.lost += (v - this.lost) * min(1, dt * (this.cityK > .6 ? 0 : 2.2)); this.cityK = max(0, this.cityK - dt * .8);
      const n = Math.round((C.people || 0) * v / 1e4); if (n !== this.safeN) { this.safeN = n; this.safeTxt = people((C.people || 0) * v) + ' safe'; }
      this.label(C.name, k, X, y + k * .4, 1, WHITE, true); y += k * 1.15; const h = 6 * K, x0 = X - w; c.globalAlpha = .4; c.fillStyle = '#04120c'; c.fillRect(x0 - 1, y - 1, w + 2, h + 2); c.globalAlpha = 1; c.fillStyle = 'rgba(238,243,245,.2)'; c.fillRect(x0, y, w, h); c.fillStyle = 'rgb(255,92,74)'; c.fillRect(x0, y, w * max(v, this.lost), h); c.fillStyle = v < .3 ? 'rgb(255,146,84)' : v < .6 ? 'rgb(255,206,110)' : 'rgb(238,243,245)'; c.fillRect(x0, y, w * v, h); y += h + k * .8; if (!small) { this.label(this.safeTxt, k * .84, X, y, 1, this.cityK > .05 ? RED : WHITE, false, .9); y += k * .95; }
    }
    if (small) { const C = s.combo, n = C?.n || 0; if (n > 1) { if (n !== this.combo) this.comboK = 1; this.comboK = max(0, this.comboK - dt * 4); const z = 16 + min(n, 10) * .6 + (this.calm ? 0 : this.comboK * 5); y += k * .35; this.text(this.sheet(round(z), AMBER), '×' + n, X, y, 1); if (!s.arcade) this.int(this.sheet(13, WHITE), s.score, X - 46, y, 1, 1, true); if (C.left !== undefined) { c.fillStyle = 'rgba(255,196,84,.25)'; c.fillRect(X - 118, y + 13, 118, 2); c.fillStyle = 'rgb(255,196,84)'; c.fillRect(X - 118 * clamp(C.left, 0, 1), y + 13, 118 * clamp(C.left, 0, 1), 2); } } this.combo = n; }          // the score is there while a combo runs, and otherwise in the pause menu
    else if (s.score !== undefined) {
      if (s.arcade) y += k * 2.6; else this.int(this.sheet(max(14, (s.city ? 16 : 20) * K), WHITE), s.score, X, y + k * .5, 1, 1, true); const C = s.combo, n = typeof C === 'number' ? C : C?.n || 0;
      if (n > 1) { if (n !== this.combo) this.comboK = 1; this.comboK = max(0, this.comboK - dt * 4); const z = max(13, (15 + min(n, 10)) * K) * (1 + (this.calm ? 0 : this.comboK * .3)); this.text(this.sheet(round(z), AMBER), '×' + n, X, y + k * 1.4 + z * .55, 1); if (C.left !== undefined) { const w = 74 * K; c.fillStyle = 'rgba(255,196,84,.25)'; c.fillRect(X - w, y + k * 1.55 + z * 1.15, w, 3 * K); c.fillStyle = 'rgb(255,196,84)'; c.fillRect(X - w * clamp(C.left, 0, 1), y + k * 1.55 + z * 1.15, w * clamp(C.left, 0, 1), 3 * K); } } this.combo = n; this.rightY = y + k * 4;
    }
    const top = small ? s.arcade ? 56 : 14 : s.mode === 'chase' ? 44 * K + 40 * K : pad + 4; const b = s.boss;
    if (b) { const w = min(W * (small ? .24 : .36), 520 * K), y = top + k * 1.5, n = b.phases || 1, g = 4, seg = (w - g * (n - 1)) / n, left = max(0, (b.phase ?? 1) - 1); this.label(b.name, k * .95, W / 2, top + k * .3, 0, WHITE, true); for (let i = 0; i < n; i++) { const X = W / 2 - w / 2 + i * (seg + g), v = i < n - 1 - left ? 1 : i === n - 1 - left ? clamp(b.hp, 0, 1) : 0; c.fillStyle = 'rgba(6,16,20,.55)'; c.fillRect(X - 1, y - 1, seg + 2, 8 * K + 2); c.fillStyle = 'rgba(255,120,92,.25)'; c.fillRect(X, y, seg, 8 * K); c.fillStyle = 'rgb(255,120,92)'; c.fillRect(X, y, seg * v, 8 * K); } }
    const t = s.transit; if (t && !small) { const w = min(W * .3, 380 * K), y = this.phone ? max(72, top + k * (b ? 3.4 : .8)) : top + k * (b ? 3.4 : .8), X = W / 2 - w / 2, p = clamp(t.progress, 0, 1); this.dim.dashes(X + w * p, y, X + w, y, 14); this.pale.line(X, y, X + w * p, y); this.pale.arc(X, y, 3); this.pale.arc(X + w, y, 3); this.pale.line(X + w * p + 7, y, X + w * p - 5, y - 6); this.pale.line(X + w * p + 7, y, X + w * p - 5, y + 6); this.dim.flush(c, this.css, 1.4, .8, .5); this.pale.flush(c, 'rgb(246,250,250)', 1.6, 1, .5); this.label(t.from, k * .88, X - 10, y, 1, WHITE); this.label(t.to, k * .88, X + w + 10, y, -1, WHITE); }
  }

  // The heroic weapons, bottom right in both views: blaster heat, the Nova drive in eight cells of one second each, and help.
  power(s, dt) {
    const B = s.blaster, N = s.nova, G = s.gift; const O = this.O ||= {}; O.nova = N ? (N.on ? 0 : N.fill) : 0; O.gift = s.roam ? 'map' : !!G?.ready; O.missiles = s.missiles; O.reload = s.reload || 0; O.locked = this.selected(s)?.locked; O.dodge = s.dodge ? 1 - s.dodge.wait : 1; O.heat = s.heat || 0; O.jammed = !!s.jammed; O.charge = B ? B.charge : 0; O.hot = B ? B.heat : 0; O.shut = !!B?.jam; O.now = s.advice?.a || ''; this.input?.power?.(O);
    if (this.phone) { this.bars(s, dt); if (B) this.charge(s, B); if (N?.on) this.left(N); return; } if (!B && !N) return;
    const { c, W, H, dim } = this, K = this.k, k = 14 * K, w = k * 12, R = W - this.sr - 26 * K, small = max(10.5, k * .86); let y = H - 26 * K - (s.mode === 'chase' ? k * 8.9 : 6);
    const key = a => { const n = this.input?.label?.(a); return n && this.device !== 'touch' ? n : ''; };
    if (N) {
      const on = N.on, n = 8, g = 3 * K, cw = (w - g * (n - 1)) / n, h = 9 * K, v = on ? clamp(N.left, 0, 1) : clamp(N.fill, 0, 1), full = !on && v >= 1; this.fullK = full ? this.fullK + dt : 0; y -= h;
      for (let i = 0; i < n; i++) { const f = clamp(v * n - i, 0, 1), x = R - w + i * (cw + g); c.fillStyle = 'rgba(6,20,30,.5)'; c.fillRect(x - 1, y - 1, cw + 2, h + 2); c.fillStyle = 'rgba(150,226,255,.18)'; c.fillRect(x, y, cw, h); if (f > 0) { c.fillStyle = full && !this.calm && (this.fullK * 9 | 0) % 14 === i ? '#ffffff' : 'rgb(150,226,255)'; c.fillRect(x, y, cw * f, h); } }
      y -= k * .85; this.label(full ? 'Nova drive ready' : on ? 'Nova drive' : 'Nova', small, R - w, y, -1, full || on ? NOVA : WHITE, full || on, full || on ? 1 : .8); if (full) this.keycap(key('nova'), R, y, small); y -= k * 1.1;
    }
    if (B) {
      const jam = B.jam, v = clamp(B.heat, 0, 1); y -= 3 * K; c.fillStyle = 'rgba(6,20,30,.5)'; c.fillRect(R - w - 1, y - 1, w + 2, 3 * K + 2); c.fillStyle = 'rgba(238,243,245,.2)'; c.fillRect(R - w, y, w, 3 * K); c.fillStyle = jam ? 'rgb(255,92,74)' : v > .7 ? 'rgb(255,196,84)' : 'rgb(150,226,255)'; c.fillRect(R - w, y, w * v, 3 * K); y -= k * .85; this.label('Blaster', small, R - w, y, -1, WHITE, false, .8); if (jam) this.label('cooling', small, R, y, 1, RED, true); y -= k * 1.35;
      this.charge(s, B);
    }
    if (G) { this.label(G.name, small, R - w, y, -1, G.ready ? this.col : WHITE, G.ready, G.ready ? 1 : .5); if (G.ready) this.keycap(key('gift'), R, y, small); else this.label('used', small, R, y, 1, WHITE, false, .5); }
    if (N?.on) this.left(N);
  }
  // Charge: a ring closing around the sight. It has to be where the eye already is.
  charge(s, B) {
    const c = this.c, K = this.k; {
      if (B.charge > .02) { const p = s.aim || s.bore, r = 21 * K, q = clamp(B.charge, 0, 1), a = -PI / 2; this.pale.arc(p.x, p.y, r, a, a + q * TAU); if (q >= 1) for (let i = 0; i < 4; i++) { const b = i * PI / 2 + PI / 4 + (this.calm ? 0 : this.t * 2.2); this.pale.line(p.x + cos(b) * r * 1.15, p.y + sin(b) * r * 1.15, p.x + cos(b) * r * 1.5, p.y + sin(b) * r * 1.5); } this.pale.flush(c, 'rgb(150,226,255)', (q >= 1 ? 3 : 2.2) * max(1, K), 1, 1.6); }
    }
  }
  // What is left of Nova, along the lower edge of the picture: it closes from both sides.
  left(N) {
    const { c, W, H } = this, K = this.k; { const v = clamp(N.left, 0, 1), h = 5 * K; c.fillStyle = 'rgba(150,226,255,.18)'; c.fillRect(0, H - h, W, h); c.fillStyle = 'rgb(190,240,255)'; c.fillRect(W / 2 * (1 - v), H - h, W * v, h); }
  }
  // Top right on a phone, no words: shield, hull, and how full the Nova drive is.
  bars(s, dt) { const c = this.c, w = 116, x = this.W - this.sr - 14 - w, y = 64, N = s.nova; if (N) { const v = N.on ? clamp(N.left, 0, 1) : clamp(N.fill, 0, 1), full = v >= 1 && !N.on; this.fullK = full ? this.fullK + dt : 0; c.fillStyle = 'rgba(6,20,30,.5)'; c.fillRect(x - 1, y + 14, w + 2, 5); c.fillStyle = full && !this.calm && this.fullK * 2 % 1 < .5 ? '#ffffff' : 'rgb(96,190,255)'; c.fillRect(x, y + 15, w * v, 3); } c.fillStyle = 'rgba(6,20,30,.5)'; c.fillRect(x - 1, y - 1, w + 2, 13); c.fillStyle = 'rgba(238,243,245,.2)'; c.fillRect(x, y, w, 11); c.fillStyle = 'rgb(140,216,255)'; c.fillRect(x, y, w * clamp(s.shield ?? 0, 0, 1), 4); c.fillStyle = s.hp < .3 ? 'rgb(255,92,74)' : s.hp < .55 ? 'rgb(255,196,84)' : 'rgb(238,243,245)'; c.fillRect(x, y + 5, w * clamp(s.hp, 0, 1), 6); }
  keycap(t, x, y, size) { if (!t) return; const c = this.c, m = this.measure(t, size, 0), w = m.w + size * .7; c.fillStyle = 'rgba(8,20,28,.6)'; c.strokeStyle = 'rgba(238,243,245,.8)'; c.lineWidth = 1; c.beginPath(); c.roundRect(x - w, y - size * .72, w, size * 1.4, 3); c.fill(); c.stroke(); this.label(t, size, x - w / 2, y, 0, WHITE, true); }

  // The one thing that may come near the middle: what is about to happen, and how long there is to stop it.
  clock(s, dt) {
    // an attack run comes before the clock of the mission: it is always sooner
    let T = s.threat; const Q = s.raid; if (Q && Q.left < 13) { const R = this.run ||= { title: '', left: 0, total: 12 }; if (this.runAt !== Q.name) { this.runAt = Q.name; R.title = 'Attack on ' + (Q.name ? Q.name.replace(/^The /, 'the ') : 'the city'); } R.left = Q.left; T = R; } this.topLow = s.boss ? 62 : 0; if (!T) { this.clockA = 0; return; } this.clockA = min(1, (this.clockA || 0) + dt * 5);
    const { c, W, H } = this, K = this.k, left = max(0, T.left), hot = left < 15, beat = left % 1, z = round((hot ? 40 : 30) * K * (hot && !this.calm ? 1 + .10 * beat * beat * beat : 1)), f = this.sheet(max(this.phone ? 22 : 24, z), hot ? RED : WHITE), k = max(12, 15 * K); let y = this.phone ? 6 : s.mode === 'chase' ? 98 * K : 26 * K; if (s.boss) y += 44 * K; if (s.transit && !this.phone) y += 26 * K;
    c.globalAlpha = this.clockA; y += k * .6; this.label(T.title, k, W / 2, y, 0, WHITE, true, this.clockA); y += k * .7 + f.size * .72; const t = Math.ceil(left - .001), m = floor(t / 60), r = t % 60, a = f.adv, x = W / 2 - a * (m > 9 ? 2.3 : 1.8); if (hot && left < 10) this.dec(f, left, 1, W / 2, y); else { const e = this.int(f, m, x, y, -1); f.put(c, 58, e - a * .27, y); this.int(f, r, e + a * .46, y, -1, 2); }
    const w = 190 * K, v = clamp(left / (T.total || 60), 0, 1); y += f.size * .72; this.topLow = y + 8; c.globalAlpha = .45 * this.clockA; c.fillStyle = '#04120c'; c.fillRect(W / 2 - w / 2 - 1, y - 1, w + 2, 3 * K + 2); c.globalAlpha = this.clockA; c.fillStyle = hot ? 'rgb(255,92,74)' : 'rgb(238,243,245)'; c.fillRect(W / 2 - w / 2 * v, y, w * v, 3 * K); c.globalAlpha = 1;
  }

  // One message at a time, and always in the same place. First an enemy nobody has met yet, then how something works, then the radio.
  // On a phone that is the top, clear of both thumbs; on a big screen below the sight, and the radio lower left beside the screens of the cockpit.
  message(s, dt) {
    const C = s.card, N = s.note, r = s.radio, M = this.msg ||= { kind: '', who: '', text: '', how: '' }, cine = s.mode === 'cine'; let on = true;
    if (C && !cine) { M.kind = 'card'; M.who = C.name; M.text = C.what; M.how = C.how; } else if (N?.left > 0 && !N.pop && !cine) { M.kind = 'note'; M.who = ''; M.text = N.text; M.how = ''; } else if (r && store.settings.captions && !(this.asked && this.phone)) { M.kind = 'radio'; M.who = r.who; M.text = r.text; M.how = ''; } else on = false; if (s.arcade && !cine && this.quickS?.t < 1.8) on = false;          // first the name of the wave
    this.msgA = clamp((this.msgA || 0) + (on ? dt * 7 : -dt * 5), 0, 1); if (this.msgA <= 0 || !M.text) return;
    const { c, W, H, col } = this, K = clamp(min(W / 1280, H / 720), .74, 1.7), a = this.msgA, card = M.kind === 'card', side = !this.phone && s.mode === 'cockpit' && M.kind === 'radio', k = this.phone ? 14 : max(13, (side ? 15 : 16) * K), p = k * .9, wrap = this.phone ? min(W * .44, 380) : side ? min(W * .22, 330 * K) : min(W * .5, 600 * K), big = k * 1.3, line = k * 1.32;
    const t = this.measure(M.text, k, wrap), q = M.how ? this.measure(M.how, k, wrap) : null, n = M.who ? this.measure(M.who, card ? big : k * .84, 0) : null, w = max(t.w, q ? q.w : 0, n ? n.w : 0) + p * 2, h = p * 1.5 + (n ? (card ? big * 1.35 : k * 1.15) : 0) + t.h + (q ? q.h + k * .3 : 0), x = side ? this.sl + 22 * K : W / 2 - w / 2, y = cine ? H * .88 - h : this.phone ? max(s.arcade && s.boss ? 94 : 74, this.topLow || 0) : side ? H - 22 * K - h : M.kind === 'radio' ? H - 34 * K - h : H * .5 + min(W, H) * .2;
    c.globalAlpha = a * (card ? .74 : .62); c.fillStyle = '#0a151b'; c.beginPath(); c.roundRect(x, y, w, h, 3); c.fill(); c.globalAlpha = a; c.fillStyle = card ? rgb(FOE) : M.kind === 'note' ? rgb(GOLD) : this.css || rgb(col); c.fillRect(x, y, 3, h); c.globalAlpha = 1;
    let Y = y + p * .75 + line * .5; if (n) { this.label(M.who, card ? big : k * .84, x + p, card ? Y + 1 : Y - k * .1, -1, card ? FOE : col, true, a); Y += card ? big * 1.35 : k * 1.15; } this.label(M.text, k, x + p, Y, -1, WHITE, false, a, wrap); if (q) this.label(M.how, k, x + p, Y + t.h + k * .3, -1, GOLD, true, a, wrap);
  }
  measure(str, size, wrap) { const a = this.c.globalAlpha; const l = this.label(str, size, -9999, -9999, -1, WHITE, false, 0, wrap); this.c.globalAlpha = a; return l; }
}
