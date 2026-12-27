// Mouse, keyboard, gamepad and touch, read as one stick. Whatever was used last is in charge, so switching mid-flight just works.
//
//   input.update(dt), then input.s:
//     aimX, aimY    -1..1 where the pilot points: right and UP are positive. All devices fill this, so the assist works with each.
//     pitch, roll, yaw   -1..1: nose up, right wing down, nose right. With the assist on (direct = false) pitch stays 0 and
//                   roll is only the roll keys, to be added on top of what the assist flies.
//     throttle      -1..1 rate of change; throttleSet 0..1 when a lever gives a position (touch), else -1.
//     free          true while the browser has not given us the mouse: then aimX, aimY is how far the pointer is from the middle of the page, and it works like a stick.
//     moveX, moveY  raw mouse movement this frame in the units of aimX, aimY, not held inside the circle. 0 for other devices.
//     boost, brake, fire, blaster: held. blasterUp: true for the frame the blaster is let go.
//     nova, gift, missile, flare, target, view, pause, filter: true for one frame.
//     quick         how fast the jet answers a stick, thumb or keys, the setting "sensitivity": 1 is normal. A mouse has it in moveX, moveY already.
//     lookX, lookY  -1..1 head turned right / up while looking around. device: mouse, keys, touch, pad.
//
// Pointer lock can be refused (some embeds, some phones). Then the pointer's place on the page aims instead.
import { store } from './store.js';
import { side, spot, box } from './side.js';

export const ACTIONS = {
  up: 'Nose up', down: 'Nose down', left: 'Turn left', right: 'Turn right', rollLeft: 'Roll left', rollRight: 'Roll right', yawLeft: 'Rudder left', yawRight: 'Rudder right',
  faster: 'Throttle up', slower: 'Throttle down', boost: 'Afterburner', brake: 'Air brake', fire: 'Fire gun', blaster: 'Nova blaster (hold to charge)', missile: 'Fire missile', nova: 'Nova drive', gift: 'Call for help', flare: 'Dodge', target: 'Next target', view: 'Change view', look: 'Look around', filter: 'Next filter', pause: 'Pause',
};
const KEYS = {
  up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], rollLeft: ['KeyA'], rollRight: ['KeyD'], yawLeft: ['KeyZ'], yawRight: ['KeyX'], faster: ['KeyW'], slower: ['KeyS'],
  boost: ['ShiftLeft', 'ShiftRight'], brake: ['KeyB'], fire: ['Space', 'Mouse0'], blaster: ['KeyF', 'Mouse2'], missile: ['KeyE', 'Mouse1'], nova: ['KeyQ'], gift: ['KeyG'], flare: ['KeyC'], target: ['KeyT', 'Tab'], view: ['KeyV'], look: ['KeyR'], filter: ['KeyO'], pause: ['KeyP', 'Escape'],
};
const ONCE = ['nova', 'gift', 'missile', 'flare', 'target', 'view', 'pause', 'filter'], isOnce = new Set(ONCE);
// Standard gamepad: triggers are the throttle, the right shoulder is the blaster, the left one the Nova drive.
const PAD = { 0: 'fire', 1: 'missile', 2: 'flare', 3: 'target', 4: 'nova', 5: 'blaster', 8: 'filter', 9: 'pause', 10: 'brake', 11: 'view', 12: 'gift', 14: 'yawLeft', 15: 'yawRight' };
const PADNAME = { fire: 'A', missile: 'B', flare: 'X', target: 'Y', blaster: 'Right shoulder', nova: 'Left shoulder', gift: 'D-pad up', filter: 'View button', pause: 'Menu button', view: 'Right stick press', faster: 'Right trigger', boost: 'Right trigger', slower: 'Left trigger', brake: 'Left stick press', yawLeft: 'D-pad left', yawRight: 'D-pad right', look: 'Right stick', up: 'Left stick', down: 'Left stick', left: 'Left stick', right: 'Left stick', rollLeft: 'Not set', rollRight: 'Not set' };
const CODENAME = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Shift', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Escape: 'Esc', Tab: 'Tab', Enter: 'Enter', ControlLeft: 'Ctrl', AltLeft: 'Alt', Mouse0: 'Left mouse', Mouse1: 'Middle mouse', Mouse2: 'Right mouse', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: '\'', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`' };
export const keyName = c => CODENAME[c] || c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');

const clamp = (v, a = -1, b = 1) => v < a ? a : v > b ? b : v, ease = (v, to, k) => v + (to - v) * k;
// Dead zone, then a curve that is gentle around the middle and still reaches the end.
const curve = (v, dead = .12, power = 1.7) => { const a = Math.abs(v); return a <= dead ? 0 : Math.sign(v) * Math.pow(Math.min(1, (a - dead) / (.98 - dead)), power); };

const ICON = {
  fire: '<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
  missile: '<path d="M12 2c2 2.4 2.6 4.4 2.6 7v7.5l2.9 3V22l-5.5-1.6L6.5 22v-2.5l2.9-3V9C9.4 6.4 10 4.4 12 2z"/>',
  flare: '<path d="M19.5 9.5A8 8 0 1 0 20 13"/><path d="M20.5 4v5.8h-5.8"/><path d="M12 8.8l1.3 3.4 2.9 1.4-4.2.5-4.2-.5 2.9-1.4z"/>',
  target: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><path d="M12 9.5l2.5 2.5-2.5 2.5L9.5 12z"/>',
  blaster: '<path d="M4 12h9M13 7l6 5-6 5M4 7.5h5M4 16.5h5"/>',
  nova: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4M5.3 5.3l2.8 2.8M15.9 15.9l2.8 2.8M18.7 5.3l-2.8 2.8M8.1 15.9l-2.8 2.8"/>',
  gift: '<path d="M4 9.5C6.5 7 9 6 12 6s5.5 1 8 3.5M7 13c1.5-1.5 3.2-2.2 5-2.2s3.5.7 5 2.2"/><circle cx="12" cy="17" r="1.8"/>',
  view: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  pause: '<path d="M8.5 5v14M15.5 5v14"/>',
  boost: '<path d="M12 3c3.5 4 5.5 7 5.5 10.5a5.5 5.5 0 0 1-11 0C6.5 10 8.5 7 12 3z"/><path d="M12 12c1.5 1.7 2.2 2.9 2.2 4.2a2.2 2.2 0 0 1-4.4 0c0-1.3.7-2.5 2.2-4.2z"/>',
};

const SOFT = 1.2;                                                              // how gentle a thumb is around the middle of the stick: 1 is a straight line
const MAP = '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>';          // in free roam the same button opens the world map
const KNOWN = 8;                                                               // pressed this often, a button no longer needs its name
const WORD = { fire: 'Gun', missile: 'Missile', target: 'Target', boost: 'Boost', blaster: 'Blaster', nova: 'Nova', gift: 'Help', flare: 'Dodge' };

export class Input {
  constructor(el, { root = document.body } = {}) {
    this.el = el; this.root = root; this.cfg = store.settings; this.playing = false; this.locked = false; this.lockRefused = false; this.fns = {};
    this.s = { aimX: 0, aimY: 0, pitch: 0, roll: 0, yaw: 0, throttle: 0, throttleSet: -1, moveX: 0, moveY: 0, boost: false, brake: false, fire: false, blaster: false, blasterUp: false, nova: false, gift: false, missile: false, flare: false, target: false, view: false, pause: false, filter: false, lookX: 0, lookY: 0, quick: 1, free: false, device: matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches ? 'touch' : 'mouse', direct: false };
    this.held = Object.fromEntries(Object.keys(ACTIONS).map(k => [k, 0])); this.pending = Object.fromEntries(ONCE.map(k => [k, false]));
    this.dx = this.dy = 0; this.mx = this.my = 0; this.kx = this.ky = 0; this.kr = this.kyaw = 0; this.wheel = 0; this.lx = this.ly = 0;           // mouse aim, key aim, key roll and rudder, wheel, head
    this.pad = { on: false, x: 0, y: 0, rx: 0, ry: 0, rt: 0, lt: 0, yaw: 0, b: new Uint8Array(20), nav: 0, id: '' };
    this.touch = { x: 0, y: 0, fire: 0, blaster: 0, boost: 0, lever: -1, ui: null, tiltX: 0, tiltY: 0, tilt: false, zero: null };
    this.map(); this.listen();
  }
  on(name, fn) { (this.fns[name] ||= []).push(fn); return this; }
  emit(name, a) { const f = this.fns[name]; if (f) for (let i = 0; i < f.length; i++) f[i](a); }

  // --- bindings -------------------------------------------------------------------------------------------------
  map() { this.keys = {}; this.byCode = new Map(); for (const a in KEYS) { this.keys[a] = this.cfg.keys?.[a] || KEYS[a]; for (const c of this.keys[a]) this.byCode.set(c, a); } }
  bind(action, code) {                                                        // the new key leaves its old job
    const k = { ...this.cfg.keys }; for (const a in KEYS) if (this.keys[a].includes(code) && a !== action) k[a] = this.keys[a].filter(c => c !== code);
    k[action] = [code]; store.set('keys', k); this.release(); this.map();
  }
  resetKeys() { store.set('keys', {}); this.release(); this.map(); }
  capture(fn) { this.grab = fn; }                                             // the next key or mouse button goes to fn (null on Esc)
  label(action) { const d = this.s.device; if (d === 'pad') return PADNAME[action]; const k = this.keys[action], m = d === 'mouse' && (action === 'fire' || action === 'blaster') && k.find(c => c.startsWith('Mouse')); return k.length ? keyName(m || k.find(c => !c.startsWith('Mouse')) || k[0]) : 'Not set'; }

  // --- events --------------------------------------------------------------------------------------------------
  listen() {
    const on = (t, e, f, o) => t.addEventListener(e, f, o);
    on(window, 'keydown', e => {
      if (this.grab) { e.preventDefault(); const g = this.grab; this.grab = null; return g(e.code === 'Escape' ? null : e.code); }
      if (!this.playing || e.metaKey || e.ctrlKey || e.altKey) return; const a = this.byCode.get(e.code); if (!a) return; e.preventDefault(); if (e.repeat) return;
      this.press(a, 1); if (a !== 'pause' && (this.s.device !== 'mouse' || this.steers(a))) this.use('keys');       // mouse in one hand, keys in the other is still "mouse"
    });
    on(window, 'keyup', e => { const a = this.byCode.get(e.code); if (a) this.press(a, 0); });
    on(window, 'blur', () => this.release()); on(document, 'visibilitychange', () => { if (document.hidden) { this.release(); if (this.playing) this.pending.pause = true; } });
    on(window, 'pointerdown', e => { if (!this.grab || e.pointerType === 'touch') return; e.preventDefault(); e.stopPropagation(); const g = this.grab, stop = c => { c.stopPropagation(); c.preventDefault(); }; this.grab = null; if (e.button === 0) { addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => removeEventListener('click', stop, true), 400); } g('Mouse' + e.button); }, true);   // a mouse button for a binding, wherever it lands
    on(this.el, 'pointerdown', e => {
      if (e.pointerType === 'touch') return;
      if (!this.playing) return; e.preventDefault(); this.use('mouse'); if (!this.locked && !this.lockRefused) this.lock(); const a = this.byCode.get('Mouse' + e.button); if (a) this.press(a, 1);
    });
    on(window, 'pointerup', e => { if (e.pointerType !== 'touch') { const a = this.byCode.get('Mouse' + e.button); if (a) this.press(a, 0); } });
    on(window, 'pointermove', e => {
      if (!this.playing || e.pointerType === 'touch') return; const w = innerWidth, h = innerHeight, r = Math.min(w, h) * .5;
      const dx = e.movementX || 0, dy = e.movementY || 0; if (!dx && !dy || this.locked && Math.abs(dx) + Math.abs(dy) > r * 1.4) return;   // some browsers report a jump across the screen now and then
      if (this.s.device !== 'mouse') { this.nudge = (this.nudge || 0) + Math.abs(dx) + Math.abs(dy); if (this.nudge < 14) return; this.nudge = 0; this.use('mouse'); }  // a knocked desk is not a change of mind
      if (this.held.look) { this.lx = clamp(this.lx + dx / r * .8); this.ly = clamp(this.ly - dy / r * .8); return; }
      if (this.locked) { const k = this.cfg.sensitivity * 1.05 / r; const X = dx * k, Y = -dy * k * (this.cfg.invert ? -1 : 1); this.mx += X; this.my += Y; this.dx += X; this.dy += Y; }
      else { const X = (e.clientX - w / 2) / (r * .86), Y = (h / 2 - e.clientY) / (r * .86) * (this.cfg.invert ? -1 : 1); this.dx += X - this.mx; this.dy += Y - this.my; this.mx = X; this.my = Y; }
      const m = Math.hypot(this.mx, this.my); if (m > 1) { this.mx /= m; this.my /= m; }
    });
    on(this.el, 'wheel', e => { if (this.playing) { e.preventDefault(); this.wheel = clamp(this.wheel - Math.sign(e.deltaY) * .35); } }, { passive: false });
    on(this.el, 'contextmenu', e => e.preventDefault());
    on(document, 'pointerlockchange', () => { const l = document.pointerLockElement === this.el; if (this.locked && !l && this.playing && !this.leaving) this.pending.pause = true; this.locked = l; this.leaving = false; if (l) this.refusals = 0; });
    on(document, 'pointerlockerror', () => { if (!this.promised && ++this.refusals >= 5) this.lockRefused = true; });
    matchMedia('(orientation: portrait)').addEventListener?.('change', e => { if (e.matches && this.playing && this.s.device === 'touch') this.pending.pause = true; });
    on(window, 'gamepadconnected', e => { this.pad.on = true; this.emit('pad', e.gamepad.id); }); on(window, 'gamepaddisconnected', () => { this.pad.on = false; if (this.s.device === 'pad') { this.use('mouse'); if (this.playing) this.pending.pause = true; } });
    on(this.root, 'pointerdown', e => { if (e.pointerType === 'touch' && this.playing) this.use('touch'); }, true);
    this.onTilt = e => this.tilt(e);
  }
  steers(a) { return a === 'up' || a === 'down' || a === 'left' || a === 'right'; }
  press(a, v) { this.held[a] = v; if (v && isOnce.has(a)) this.pending[a] = true; }
  release() { for (const a in this.held) this.held[a] = 0; this.touch.fire = this.touch.blaster = this.touch.boost = this.touch.x = this.touch.y = 0; }
  use(d) { if (this.s.device === d) return; this.s.device = d; if (d === 'keys') { this.kx = this.mx; this.ky = this.my; } if (d === 'mouse' && this.locked) { this.mx = this.s.aimX; this.my = this.s.aimY; } this.touch.ui?.classList.toggle('off', d !== 'touch'); if (d !== 'touch') this.touch.lever = -1; this.emit('device', d); }

  // --- pointer lock --------------------------------------------------------------------------------------------
  // Call play(true) from the click that starts a flight, so the browser allows the lock.
  play(on) {
    this.playing = on; this.release(); for (const k of ONCE) this.pending[k] = false; this.lx = this.ly = 0;
    if (on) { this.mx = this.my = this.kx = this.ky = 0; this.refusals = 0; this.lockRefused = !this.el.requestPointerLock; if (this.s.device === 'mouse' || this.s.device === 'keys') this.lock(); if (!this.touch.ui && matchMedia('(any-pointer: coarse)').matches) this.makeTouch(); if (this.cfg.tilt) this.askTilt(); }
    else if (document.pointerLockElement) { this.leaving = true; document.exitPointerLock(); }
    this.touch.ui?.classList.toggle('off', !on || this.s.device !== 'touch'); this.dress();
  }
  lock() {
    if (!this.el.requestPointerLock) { this.lockRefused = true; return; }
    const refused = e => {
      if (e?.name === 'NotSupportedError' && !this.plain) { this.plain = true; this.lock(); return; }                  // no raw movement here: ask for the plain kind
      if (++this.refusals < 5) return;                                                  // refused for now (Esc a moment ago, a start without a click, a slow load): the next click asks again
      this.lockRefused = true;
    };
    this.refusals ||= 0; try { const p = this.el.requestPointerLock(this.plain ? undefined : { unadjustedMovement: true }); this.promised = !!p?.catch; p?.catch?.(refused); } catch (e) { refused(e); }
  }

  // --- touch ---------------------------------------------------------------------------------------------------
  makeTouch() {
    const u = this.touch.ui = document.createElement('div'), T = this.touch; u.className = 'touch off'; u.setAttribute('aria-hidden', 'true');
    const P = store.progress.used ||= {}, b = (a, c = '') => `<button type="button" tabindex="-1" class="tb tb-${a} ${c}${P[a] >= KNOWN && a !== 'gift' ? ' known' : ''}" data-a="${a}"><svg viewBox="0 0 24 24">${ICON[a]}</svg>${WORD[a] ? `<em>${WORD[a]}</em>` : ''}${a === 'missile' ? '<b></b>' : ''}</button>`;
    u.innerHTML = `<div class="tstick"><i class="tring"></i><i class="tknob"></i></div><div class="tlever"><i class="tburn"></i><i class="tgrip"></i></div>${b('fire')}${b('missile')}${b('target')}${b('boost')}${b('blaster')}${b('nova', 'wait')}${b('gift', 'gone')}${b('flare')}${b('view', 'small')}${b('pause', 'small')}`;
    this.root.append(u); const stick = u.querySelector('.tstick'), ring = u.querySelector('.tring'), knob = u.querySelector('.tknob'), lever = u.querySelector('.tlever'), grip = u.querySelector('.tgrip');
    // The ring appears under the thumb, wherever that lands, and lets itself be dragged along: turning back answers at once, however far the thumb had wandered.
    let sid = null, ox = 0, oy = 0, r = null; const R = 60, place = (x, y) => { knob.style.transform = `translate(${x}px, ${y}px)`; }, base = () => { for (const i of [ring, knob]) { i.style.left = ox - r.left + 'px'; i.style.right = 'auto'; i.style.top = oy - r.top + 'px'; i.style.bottom = 'auto'; } };
    const end = () => { sid = null; T.x = T.y = 0; place(0, 0); stick.classList.remove('on'); ring.style.cssText = knob.style.cssText = ''; };
    stick.addEventListener('pointerdown', e => { if (sid !== null && stick.hasPointerCapture(sid)) return; sid = e.pointerId; stick.setPointerCapture(sid); r = box(stick); const p = spot(e); ox = p.x; oy = p.y; base(); stick.classList.add('on'); });
    stick.addEventListener('pointermove', e => { if (e.pointerId !== sid) return; const p = spot(e); let x = p.x - ox, y = p.y - oy; const m = Math.hypot(x, y); if (m > R) { const k = 1 - R / m; ox += x * k; oy += y * k; x -= x * k; y -= y * k; base(); } T.x = x / R; T.y = -y / R; place(x, y); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) stick.addEventListener(n, e => { if (e.pointerId === sid) end(); });
    u.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });          // or an iPhone takes a thumb near the edge for "back", and two quick taps for zoom
    const pull = e => { const r = box(lever); T.lever = clamp(1 - (spot(e).y - r.top - 18) / (r.height - 36), 0, 1); grip.style.bottom = `calc(${T.lever} * (100% - 36px))`; };
    lever.addEventListener('pointerdown', e => { lever.setPointerCapture(e.pointerId); pull(e); }); lever.addEventListener('pointermove', e => { if (lever.hasPointerCapture(e.pointerId)) pull(e); }); this.showLever = v => { grip.style.bottom = `calc(${v} * (100% - 36px))`; };
    for (const k of u.querySelectorAll('.tb')) {
      const a = k.dataset.a, up = () => { k.classList.remove('on'); if (a in T) T[a] = 0; };
      k.addEventListener('pointerdown', e => { e.preventDefault(); k.setPointerCapture(e.pointerId); k.classList.add('on'); if ((P[a] = (P[a] || 0) + 1) === KNOWN && a !== 'gift') { k.classList.add('known'); store.save(); } if (a in T) T[a] = 1; else this.pending[a] = true; if (this.cfg.vibration) navigator.vibrate?.(8); });
      for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) k.addEventListener(n, up);
    }
    u.addEventListener('contextmenu', e => e.preventDefault());
  }
  async askTilt() { try { if (typeof DeviceOrientationEvent === 'undefined') return false; if (DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') return false; if (!this.tilting) window.addEventListener('deviceorientation', this.onTilt); this.tilting = true; this.touch.zero = null; return true; } catch { return false; } }
  tilt(e) {
    if (e.beta === null || e.gamma === null) return; const T = this.touch, D = Math.PI / 180, b = e.beta * D, g = e.gamma * D, an = ((screen.orientation?.angle ?? window.orientation ?? 0) + (side() ? 90 : 0)) * D;
    const gx = Math.cos(b) * Math.sin(g), gy = -Math.sin(b), gz = -Math.cos(b) * Math.cos(g), sx = gx * Math.cos(an) - gy * Math.sin(an) , sy = gx * Math.sin(an) + gy * Math.cos(an);   // gravity in screen axes
    const roll = Math.asin(clamp(sx)), lean = Math.atan2(-sy, -gz); T.zero ??= lean; T.zero = ease(T.zero, lean, .0008); T.tiltX = clamp(roll / .5); T.tiltY = clamp((lean - T.zero) / .4);
  }

  // --- gamepad -------------------------------------------------------------------------------------------------
  readPad() {
    const P = this.pad; if (!P.on || !navigator.getGamepads) return; let g = null; const all = navigator.getGamepads(); for (let i = 0; i < all.length; i++) if (all[i]?.connected && (!g || all[i].timestamp > g.timestamp)) g = all[i]; if (!g) return;
    const ax = g.axes, bt = g.buttons, r = Math.hypot(ax[0], ax[1]), k = r > .11 ? Math.min(1, (r - .11) / .85) ** 1.6 / r : 0; P.x = ax[0] * k; P.y = -ax[1] * k * (this.cfg.invert ? -1 : 1);   // round dead zone: no notch along the axes
    P.rx = curve(ax[2] || 0, .16, 1.4); P.ry = -curve(ax[3] || 0, .16, 1.4); P.lt = bt[6]?.value || 0; P.rt = bt[7]?.value || 0; P.yaw = (bt[5]?.pressed ? 1 : 0) - (bt[4]?.pressed ? 1 : 0); let any = r > .3 || P.lt > .2 || P.rt > .2 || Math.abs(P.rx) > .3; P.h = 0;
    for (let i = 0; i < bt.length && i < 20; i++) { const v = bt[i].pressed ? 1 : 0, was = P.b[i]; if (v) { any = true; } if (v !== was) { P.b[i] = v; const a = PAD[i]; if (this.playing && a) this.press(a, v); if (v && !this.playing) this.emit('nav', i === 0 ? 'ok' : i === 1 ? 'back' : i === 12 ? 'up' : i === 13 ? 'down' : i === 14 ? 'left' : i === 15 ? 'right' : i === 9 ? 'back' : ''); } }
    if (any) this.use('pad'); this.actuator = g.vibrationActuator;
    if (!this.playing) { const now = performance.now(), n = r > .6 ? (Math.abs(ax[0]) > Math.abs(ax[1]) ? (ax[0] > 0 ? 'right' : 'left') : (ax[1] > 0 ? 'down' : 'up')) : ''; if (n && now > P.nav) { this.emit('nav', n); P.nav = now + (P.last === n ? 150 : 380); } if (!n) P.nav = 0; P.last = n; }
  }
  // The HUD keeps the touch buttons up to date: nova 0..1 (1 = full), gift true when help can be called ('map' in free roam), locked when a missile would find its way, how many there are,
  // and the rings round the buttons, all 0..1: reload (next missile), dodge (1 = ready), heat (gun), charge and hot (blaster). now: the action that is right this second, its button glows.
  // With the flying help on there is less to press: no throttle lever, the jet looks after its speed.
  power({ nova, gift, missiles, locked, reload, dodge, heat, jammed, charge, hot, shut, now }) {
    const u = this.touch.ui, Q = this.shown ||= {}; if (!u || this.s.device !== 'touch') return; const set = (k, v, f) => { if (Q[k] !== v) { Q[k] = v; f(v); } }, q = c => u.querySelector(c);
    set('full', nova >= 1, v => q('.tb-nova').classList.toggle('wait', !v)); set('gift', gift || false, v => { const k = q('.tb-gift'), map = v === 'map'; k.classList.toggle('gone', !v); k.querySelector('em').textContent = map ? 'Map' : WORD.gift; k.querySelector('svg').innerHTML = map ? MAP : ICON.gift; }); set('locked', !!locked && missiles > 0, v => q('.tb-missile').classList.toggle('locked', v));
    set('missiles', missiles, v => { q('.tb-missile b').textContent = v; q('.tb-missile').classList.toggle('empty', !v); });
    const ring = (n, v, c) => { set('v' + n, Math.round(clamp(v, 0, 1) * 24) / 24, x => q('.tb-' + n).style.setProperty('--v', x)); set('c' + n, c, x => q('.tb-' + n).style.setProperty('--c', x)); };
    ring('missile', reload, '#f0f6f4'); ring('flare', dodge < 1 ? dodge : 0, '#ffd66a'); ring('fire', heat > .3 ? heat : 0, jammed ? '#ff5c4a' : heat > .75 ? '#ffb046' : '#f0f6f4'); ring('blaster', shut ? hot : charge, shut ? '#ff5c4a' : charge >= 1 ? '#ffffff' : '#96e2ff');
    set('wait', dodge < 1, v => q('.tb-flare').classList.toggle('empty', v)); set('now', now, v => { this.glow?.classList.remove('now'); this.glow = v ? q('.tb-' + v) : null; this.glow?.classList.add('now'); });
    if (now === 'blaster' || this.touch.blaster) this.asked = performance.now(); this.dress();
  }
  // How the player wants the buttons: which hand, how big, how many. Few: the rest stays away until it is its moment, and a gun that fires by itself needs no button.
  dress() {
    const u = this.touch.ui, Q = this.shown ||= {}, C = this.cfg; if (!u) return; const set = (n, on) => { on = !!on; if (Q[n] !== on) { Q[n] = on; u.classList.toggle(n, on); return true; } };
    set('left', C.left); set('large', C.buttons === 'large'); set('little', C.buttons === 'small'); set('few', C.few); set('by', C.few && C.help && C.mouseAim && C.autoGun !== false); set('want', C.few && performance.now() - (this.asked ?? -1e9) < 1500);
    if (set('hands', !C.help || !C.mouseAim) && !Q.hands) this.touch.lever = -1;
  }
  // While a film runs there is nothing to press but pause.
  film(on) { if (this.filmed === on) return; this.filmed = on; this.touch.ui?.classList.toggle('film', on); }
  // strong and weak 0..1. Phones only have one motor.
  rumble(strong, weak = strong, ms = 120) {
    if (!this.cfg.vibration) return; const d = this.s.device;
    if (d === 'pad') this.actuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) })?.catch?.(() => {}); else if (d === 'touch') navigator.vibrate?.(Math.min(ms, 20 + ms * strong) | 0);
  }

  // --- once per frame ------------------------------------------------------------------------------------------
  update(dt) {
    this.readPad(); const s = this.s, H = this.held, P = this.pad, T = this.touch, c = this.cfg, d = s.device, inv = c.invert ? -1 : 1; s.direct = !c.mouseAim; s.free = d === 'mouse' && !this.locked; s.quick = d === 'mouse' ? 1 : c.sensitivity;
    for (let i = 0; i < ONCE.length; i++) { const k = ONCE[i]; s[k] = this.pending[k]; this.pending[k] = false; }
    // Keys have no in-between: they push the aim out and let it spring back.
    const kx = H.right - H.left, ky = (H.up - H.down) * inv; this.kx = ease(this.kx, kx * .85, 1 - Math.exp(-dt * (kx ? 3.2 : 6))); this.ky = ease(this.ky, ky * .8, 1 - Math.exp(-dt * (ky ? 3 : 6)));
    this.kr = ease(this.kr, H.rollRight - H.rollLeft, 1 - Math.exp(-dt * 9)); this.kyaw = ease(this.kyaw, H.yawRight - H.yawLeft, 1 - Math.exp(-dt * 7)); this.wheel *= Math.exp(-dt * 5);
    let x, y; if (d === 'mouse') { x = this.mx + this.kx; y = this.my + this.ky; } else if (d === 'pad') { x = P.x; y = P.y; } else if (d === 'touch') { const m = Math.hypot(T.x, T.y), k = m > .05 ? ((m - .05) / .95) ** SOFT / m : 0; x = T.x * k; y = T.y * k * inv; if (this.tilting && c.tilt) { x += curve(T.tiltX, .05, 1.2); y += curve(T.tiltY, .06, 1.2) * inv; } } else { x = this.kx; y = this.ky; }
    const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } s.aimX = x; s.aimY = y; const kr = d === 'pad' ? H.rollRight - H.rollLeft : this.kr;
    if (s.direct) { s.pitch = clamp(y * s.quick); s.roll = clamp(x * s.quick + kr); } else { s.pitch = 0; s.roll = kr; } s.yaw = clamp(this.kyaw + (d === 'pad' ? P.yaw : 0));
    s.throttle = clamp(H.faster - H.slower + this.wheel + (d === 'pad' ? P.rt - P.lt : 0)); s.throttleSet = d === 'touch' && T.lever >= 0 ? Math.min(1, T.lever / .9) : -1;
    s.moveX = d === 'mouse' ? this.dx : 0; s.moveY = d === 'mouse' ? this.dy : 0; this.dx = this.dy = 0; const bl = !!(H.blaster || T.blaster); s.blasterUp = s.blaster && !bl; s.blaster = bl;
    s.fire = !!(H.fire || T.fire); s.boost = !!(H.boost || T.boost || d === 'pad' && P.rt > .92 || d === 'touch' && T.lever > .93); s.brake = !!(H.brake || d === 'pad' && P.lt > .6 || d === 'touch' && T.lever >= 0 && T.lever < .04);
    if (d === 'pad') { this.lx = P.rx; this.ly = P.ry; } else if (!H.look) { const k = Math.exp(-dt * 9); this.lx *= k; this.ly *= k; if (Math.abs(this.lx) + Math.abs(this.ly) < .002) this.lx = this.ly = 0; } s.lookX = this.lx; s.lookY = this.ly;
  }
}
