// Every page outside the flight itself: checklists in ice blue on navy panels, sea charts on paper. The HUD is the glass.
//
//   const menu = new Menu({ root: document.getElementById('ui'), input, sound });  await menu.ready;
//   menu.show(name, data)     loading { progress 0..1, text } | error { title, text } | title | map { level } | brief { level } |
//                             hangar { options: [{ id, name, text, part }], title } | pause { level, objective } | settings |
//                             debrief { win, level, score, time, kills, accuracy, medals: [id or { id, name, text }], integrity 0..1, cause } |
//                             ending { cities: { id: integrity } } | credits
//   menu.hide()               back to the flight. menu.open is the name of the page on show, or null.
//   menu.on(name, fn)         start { level } | resume | restart | quit | next { level } | upgrade { id } | setting { key, value, all }
//                             gesture (first click or key: sound may start)
import { store } from './store.js'; import { mark, line as oneline, NAME, LINE } from './mark.js';
import { wide, isWide, wideName, wideFor, side, spot, box } from './side.js';
import { ACTIONS, keyName } from './input.js';
import { FILTERS, filterAfter, filterName } from '../engine/filters.js';
import { Globe, distance, course } from './globe.js';
import { MISSIONS, VOICES, WORLD, loadMissions, cityState, people } from './missions.js';

export const CREDIT = 'Map data © OpenStreetMap contributors, OpenMapTiles, OpenFreeMap. Elevation: Terrain Tiles, AWS';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const row = (act, name, value = '', more = '') => `<button type="button" class="row" data-act="${act}" ${more}><span>${name}</span><i></i><b>${value}</b></button>`;
const line = (name, value) => `<div class="line"><dt>${name}</dt><i></i><dd>${value}</dd></div>`;
const card = (inside, cls = '', more = '') => `<div class="card ${cls}" ${more}>${inside}</div>`;
const num = n => Math.round(n || 0).toLocaleString('en'), clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const PLACES = { opera: 'Opera House', tower: 'Sydney Tower', mcg: 'Cricket Ground', spire: 'Arts Centre spire', eureka: 'Eureka Tower', transamerica: 'Transamerica Pyramid', salesforce: 'Salesforce Tower', sutro: 'Sutro Tower', coit: 'Coit Tower', liberty: 'Statue of Liberty', empire: 'Empire State', chrysler: 'Chrysler Building', wtc: 'One World Trade' };
export const MEDALS = {
  clear: ['Mission complete', 'Every objective done', ['#2f628f', '#eef2ea', '#2f628f']], untouched: ['Untouched', 'Landed with no hull damage', ['#eef2ea', '#a3327a', '#eef2ea', '#a3327a', '#eef2ea']], sharp: ['Sharpshooter', 'Half of all rounds on target', ['#16242e', '#f6d94a', '#16242e']], fast: ['Express', 'Finished well under time', ['#c8321e', '#eef2ea', '#2f628f']],
  low: ['Under the radar', 'Two minutes below 200 feet', ['#6d8f4e', '#dbe4b6', '#6d8f4e']], combo: ['Clean sweep', 'Eight in a row without a pause', ['#f6d94a', '#c8321e', '#f6d94a', '#c8321e', '#f6d94a']], bridge: ['Under the bridge', 'You know which one', ['#d9b27a', '#16242e', '#d9b27a']],
};
const medal = (m, i = 0) => {
  const id = m.id || m, d = MEDALS[id] || [m.name || id, m.text || '', ['#51646b', '#eef2ea', '#51646b']], st = d[2], w = 40 / st.length, pts = Array.from({ length: 10 }, (_, k) => { const a = k * Math.PI / 5 - Math.PI / 2, r = k % 2 ? 5.2 : 11.5; return `${(32 + Math.cos(a) * r).toFixed(1)},${(74 + Math.sin(a) * r).toFixed(1)}`; }).join(' ');
  return `<li class="medal" style="--i:${i}"><svg viewBox="0 0 64 100" aria-hidden="true"><g>${st.map((c, k) => `<rect x="${12 + k * w}" y="2" width="${w + .3}" height="44" fill="${c}"/>`).join('')}<path d="M12 46h40L32 58z" fill="${st[st.length >> 1]}"/></g><circle cx="32" cy="74" r="20" fill="#c9a94c" stroke="#7d6420" stroke-width="1.5"/><circle cx="32" cy="74" r="16" fill="none" stroke="#7d6420" stroke-width=".8"/><polygon points="${pts}" fill="#f2dc8c" stroke="#7d6420" stroke-width=".8"/></svg><strong>${esc(m.name || d[0])}</strong><span>${esc(m.text || d[1])}</span></li>`;
};

// The jet from above, and where each upgrade goes. Units are about 4 cm.
const PLAN = 'M0-232C5-214 9-196 11-176L17-132C24-124 28-112 30-96L36-52 150 62 152 86 62 78 54 96 96 142 97 158 46 152 40 168 12 164 8 150H-8L-12 164-40 168-46 152-97 158-96 142-54 96-62 78-152 86-150 62-36-52-30-96C-28-112-24-124-17-132L-11-176C-9-196-5-214 0-232Z';
const SPOTS = { engine: [0, 158, 34], gun: [24, -112, 16], missiles: [92, 48, 26], shield: [0, 20, 40], flares: [44, 118, 18], hull: [0, -20, 36], radar: [0, -206, 20], wing: [-112, 58, 26], fuel: [0, 66, 30] };
const partOf = o => o.part && SPOTS[o.part] ? o.part : [['engine', /engine|thrust|burner|speed|turbo|fast/i], ['gun', /gun|cannon|round|barrel|fire/i], ['missiles', /missile|rack|warhead|seeker|lock/i], ['shield', /shield|jam/i], ['flares', /flare|chaff|decoy/i], ['fuel', /fuel|tank/i], ['radar', /radar|sensor|sight/i], ['wing', /turn|agil|wing|control|g.?limit/i]].find(([, r]) => r.test(o.id + ' ' + o.name))?.[0] || 'hull';

const LEVEL = { lite: 'Lightest', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' };
const SETTINGS = {
  Flying: [
    ['difficulty', 'The enemy', 'choice', [[0, 'Easy'], [1, 'Normal'], [2, 'Hard']], 'Easy: they shoot back, but slowly. Normal: more of them at once, and they aim better. Hard: hardly a moment without fire. Harder pays more points in the arcade.'],
    ['help', 'Flying help', 'choice', [[true, 'On'], [false, 'Off']], 'On: push towards an enemy and the jet turns onto it, stays with it and minds its speed. Let go and it flies level. A mouse steers by itself, with or without.'],
    ['autoGun', 'Gun', 'choice', [[true, 'Fires by itself'], [false, 'Only when I press']], 'By itself: the gun opens fire when the sight is on an enemy, and flares go off in time. Easier, but you only watch.', 'touch'],
    ['mouseAim', 'Steering', 'choice', [[true, 'Point and follow'], [false, 'Direct stick']], 'Point and follow: the jet flies to where you aim. Direct stick: you hold the controls.', 'fine'], ['sensitivity', 'Aim speed', 'range', .3, 2.5, .1, v => v.toFixed(1) + '×', null, 'fine'], ['sensitivity', 'Steering sensitivity', 'range', .5, 2, .1, v => v.toFixed(1) + '×', () => 'How fast the jet turns when you push the stick. Lower is calmer, higher is quicker.', 'touch'], ['invert', 'Moving the mouse or stick up', 'choice', [[false, 'Climbs'], [true, 'Dives']]],
    ['left', 'Buttons', 'choice', [[false, 'On the right'], [true, 'On the left']], 'On the left: the right thumb steers.', 'touch'], ['few', 'Buttons in flight', 'choice', [[false, 'All'], [true, 'Only what I need']], 'Only what I need: Dodge, Missile and Target. Blaster, Nova and Help join them when they are useful. Boost and the view button stay hidden.', 'touch'], ['buttons', 'Button size', 'choice', [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large']], '', 'touch'],
    ['tilt', 'Tilt the phone to steer', 'choice', [[true, 'On'], [false, 'Off']], '', 'touch'], ['vibration', 'Vibration', 'choice', [[true, 'On'], [false, 'Off']]],
  ],
  Keys: 'keys',
  Picture: [
    ['filter', 'Filter', 'choice', FILTERS.map(f => [f.id, f.name]), 'The look of the whole game. Vivid is clear, sharp and full of colour, Natural is the picture as it comes out of the camera.'],
    ['quality', 'Detail', 'choice', [['auto', 'Auto'], ['lite', 'Lightest'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']], s => `Auto times the real picture and takes the best one your device can keep smooth. ${s.quality === 'auto' && s.level ? `Here that is ${LEVEL[s.level.q]}.` : 'Lightest is for older phones and laptops.'}`], ['hud', 'HUD colour', 'choice', [['green', 'Green'], ['amber', 'Amber'], ['blue', 'Blue'], ['white', 'White']]], ['units', 'Units', 'choice', [['aviation', 'Knots and feet'], ['metric', 'Km/h and metres']]], ['shake', 'Camera shake', 'range', 0, 1, .05, v => v ? Math.round(v * 100) + '%' : 'off'], ['reduceFlash', 'Flashes', 'choice', [[false, 'Full'], [true, 'Softer']]], ['reducedMotion', 'Motion in menus and blur', 'choice', [[false, 'Full'], [true, 'Reduced']]], ['speed', 'Show the speed', 'choice', [[false, 'Off'], [true, 'On']], 'One line at the top: pictures a second, how fine they are, and your graphics chip.'],
  ],
  Sound: [['master', 'Volume', 'range', 0, 1, .05, v => Math.round(v * 100) + '%', () => 'standalone' in navigator ? 'No sound? An iPhone in silent mode also silences the game.' : ''], ['music', 'Music', 'range', 0, 1, .05, v => Math.round(v * 100) + '%'], ['captions', 'Radio captions', 'choice', [[true, 'On'], [false, 'Off']]]],
};

const STAR = 'M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.2 1.2-6.5L2.5 9.5l6.6-.9z';
// The three stars of a mission: what each one is for, and which ones are earned.
const stars = (list, got, on) => list?.length ? `<ul class="stars${on ? ' won' : ''}">${list.map(([t], i) => `<li class="${got[i] ? 'got' : ''}" style="--i:${i}"><svg viewBox="0 0 24 24" role="img" aria-label="${got[i] ? 'Earned' : 'Not earned yet'}"><path d="${STAR}"/></svg>${esc(t)}</li>`).join('')}</ul>` : '';

export class Menu {
  constructor({ root = document.getElementById('ui'), input = null, sound = null } = {}) {
    this.root = root; this.input = input; this.sound = sound; this.fns = {}; this.open = null; this.data = {}; this.stack = []; this.level = Math.min(store.progress.unlocked, MISSIONS.length - 1); this.tab = 'Flying';
    // index.html shows the loading page before any script runs. It is taken over as it stands, so the needle never jumps.
    const early = root.querySelector('.p-loading'); this.page = early || document.createElement('div'); this.note = document.createElement('p'); this.note.className = 'toast'; this.note.setAttribute('role', 'status'); if (!early) this.page.className = 'page'; root.replaceChildren(this.page, this.note); this.offers(); if (early) { this.open = 'loading'; root.classList.add('on'); } this.charts = null;
    root.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) this.act(b.dataset.act, b.dataset, b); }); root.addEventListener('input', e => this.changed(e.target));
    // Chrome lets go of a slider when the finger moves down the phone, and in a game that lies sideways that is along the slider: there it is moved by hand.
    const slide = e => { const i = e.target; if (i.type !== 'range' || !side()) return; const r = box(i), was = i.value; i.value = +i.min + Math.min(1, Math.max(0, (spot(e).x - r.left) / r.width)) * (i.max - i.min); if (i.value !== was) i.dispatchEvent(new Event('input', { bubbles: true })); }; for (const n of ['pointerdown', 'pointermove']) root.addEventListener(n, slide);
   
    root.addEventListener('pointerover', e => { const b = e.target.closest('.row, .go, .alt, .tab'); if (b && b !== this.over && e.pointerType === 'mouse') this.beep('ui', .35); this.over = b; }); root.addEventListener('focusin', e => this.lit(e.target)); root.addEventListener('pointerover', e => this.lit(e.target));
    addEventListener('keydown', e => this.key(e)); const first = () => { for (const n of ['pointerdown', 'keydown']) removeEventListener(n, first, true); this.sound?.start?.(); this.emit('gesture'); }; for (const n of ['pointerdown', 'keydown']) addEventListener(n, first, true);
    input?.on('nav', d => { if (this.open) d === 'ok' ? document.activeElement?.click?.() : d === 'back' ? this.back() : d && this.nav(d); }); input?.on('device', () => { if (this.open === 'pause') this.render(); }); store.onSetting((key, value, all) => this.emit('setting', { key, value, all }));
    this.ready = Promise.all([loadMissions(), fetch(new URL('../../assets/ui/charts.json', import.meta.url)).then(r => r.json()).then(c => { this.charts = c; }).catch(() => {}), document.fonts?.load('700 40px B612')]).then(() => { if (this.open) this.render(); });
  }
  on(n, f) { (this.fns[n] ||= []).push(f); return this; }
  // The browser offers to install the game: the title then has a row for it. An iPhone never offers, there the row says how it is done.
  offers() { addEventListener('beforeinstallprompt', e => { e.preventDefault(); this.offer = e; if (this.open === 'title') this.render(); }); addEventListener('appinstalled', () => { this.offer = null; if (this.open === 'title') this.render(); }); }
  async x_install() { const o = this.offer; if (!o) return this.toast('Tap the Share button of your browser, then Add to Home Screen. Start the game from there and it fills the whole screen.', 9000); this.offer = null; await o.prompt(); if (this.open === 'title') this.render(); }
  // The whole screen, sideways: a button on the title page, a row when the flight is paused.
  full() { const f = wideFor(); return f === null ? '' : `<button type="button" class="full" data-act="wide" ${f}><svg viewBox="0 0 28 18" aria-hidden="true"><rect x="1" y="1" width="26" height="16" rx="3"/><path d="M9 5.5L5.5 9L9 12.5M19 5.5L22.5 9L19 12.5M6 9H22"/></svg>${wideName()}</button>`; }
  async x_wide() { await wide(!isWide()); if (this.open === 'title' || this.open === 'pause') this.render(); }
  emit(n, a) { for (const f of this.fns[n] || []) f(a); }
  beep(n, gain = .7) { this.sound?.play?.(n, { gain }); }

  // --- moving between pages ------------------------------------------------------------------------------------------------
  show(name, data = {}) { if (name !== this.open) this.note?.classList.remove('on');
    if (name === 'loading' && this.open === 'loading') { this.data = data; return this.progress(); } const from = this.open;
    if (name === 'settings' || name === 'credits') { if (from && from !== name) this.stack.push([from, this.data]); } else this.stack.length = 0; if (data.level !== undefined) this.level = data.level;
    if (from === 'loading') this.lift(); this.open = name; this.data = data; this.root.classList.add('on'); this.render(true);
  }
  // The loading page fades off whatever is behind it.
  lift() { const s = this.page.querySelector('.load'); if (!s) return; const v = document.createElement('div'); v.className = 'page veil'; v.setAttribute('aria-hidden', 'true'); s.removeAttribute('aria-labelledby'); s.querySelectorAll('[id],[role]').forEach(e => { e.removeAttribute('id'); e.removeAttribute('role'); }); v.append(s); this.root.append(v); setTimeout(() => v.remove(), 500); }
  hide() { if (this.open === 'loading') this.lift(); this.open = null; this.stack.length = 0; this.root.classList.remove('on'); this.page.className = 'page'; this.page.innerHTML = ''; this.stopGlobe(); }
  render(fresh = false) {
    this.stopGlobe(); const n = this.open, f = this['p_' + n]; if (!f) return; const keep = !fresh && document.activeElement?.dataset?.act + (document.activeElement?.dataset?.v || ''); this.page.className = 'page p-' + n; this.page.innerHTML = f.call(this, this.data); this['a_' + n]?.(fresh); if (fresh) this.page.classList.add('in');
    for (const b of this.page.querySelectorAll('.body, .card')) { const f = () => b.classList.toggle('more', b.scrollHeight - b.scrollTop - b.clientHeight > 6); for (const n of ['scroll', 'animationend']) b.addEventListener(n, f, { passive: true }); f(); }                       // a soft edge where there is more to read
    const all = this.focusables(), t = (!fresh && all.find(e => e.dataset.act + (e.dataset.v || '') === keep)) || this.page.querySelector('[data-first]') || all[0]; t?.focus({ preventScroll: true, focusVisible: this.keyboard ?? false });
  }
  toast(t, ms = 2600) { this.note.textContent = t; this.note.classList.add('on'); clearTimeout(this.nt); this.nt = setTimeout(() => this.note.classList.remove('on'), ms); }
  get cities() { return store.progress.cities || {}; }
  safe(i) { const m = MISSIONS[i], v = this.cities[m.id]; return v === undefined ? 0 : m.people * v; }
  status(i) { const m = MISSIONS[i], u = store.progress.unlocked, v = this.cities[m.id], t = cityState(v); if (m.up) return u > i ? 'Gone' : u === i ? 'Charging' : 'Waiting'; return t === 'lit' ? 'Lit' : t === 'damaged' ? 'Damaged' : t === 'dark' ? 'Dark, standing' : i === u ? 'Under attack' : i < u ? 'Safe' : 'Holding out'; }
  total() { let n = 0; for (let i = 0; i < 4; i++) n += this.safe(i); return store.progress.unlocked >= MISSIONS.length ? WORLD : n; }
  back() {
    const p = this.stack.pop(), n = this.open; this.beep('uiback'); if (p) { this.open = p[0]; this.data = p[1]; this.render(true); } else if (n === 'paint') this.show('jets', this.data.from); else if (n === 'jets') { this.emit('stage', null); this.show(this.data.from || 'title'); } else if (n === 'worldmap') this.emit('resume'); else if (n === 'roamend' || n === 'arcadeend') this.emit('quit'); else if (n === 'brief') this.show('map', { level: this.level }); else if (n === 'pause') this.emit('resume'); else if (n === 'debrief' || n === 'hangar' || n === 'pick' || n === 'ending' || n === 'error') return; else this.show('title');          // a choice has to be made on those five; every other page leads out, also one that is new here
  }
  act(a, d, el) {
    if (a !== 'back') this.beep('ui');
    switch (a) {
      case 'back': return this.back(); case 'campaign': return this.show('brief', { level: Math.min(store.progress.unlocked, MISSIONS.length - 1) }); case 'map': case 'settings': case 'credits': return this.show(a);
      case 'pick': this.level = +d.v; for (const b of this.page.querySelectorAll('[data-act=pick]')) b.setAttribute('aria-current', b === el); this.globe?.select(this.level); this.page.querySelector('.leg').innerHTML = this.leg(); this.page.querySelector('.go').disabled = this.level > store.progress.unlocked; return;
      case 'brief': return this.show('brief', { level: this.level }); case 'fly': return this.emit('start', { level: this.level }); case 'again': return this.data.win || this.data.won ? this.emit('start', { level: this.level }) : this.emit('restart'); case 'tomap': this.emit('quit'); return this.show('map'); case 'next': return this.emit('next', { level: this.level + 1 });
      case 'resume': case 'restart': case 'quit': return this.emit(a); case 'fit': return this.emit('upgrade', { id: d.v });
      case 'tab': this.tab = d.v; return this.render(); case 'bind': el.textContent = 'Press a key'; el.classList.add('wait'); return this.input?.capture(c => { if (c) this.input.bind(d.v, c); this.render(); }); case 'resetkeys': this.input?.resetKeys(); return this.render();
      case 'reload': return location.reload(); default: return this['x_' + a]?.(d, el);
    }
  }
  changed(el) {
    const k = el.dataset.set; if (k) { const v = el.type === 'range' ? +el.value : JSON.parse(el.value); if (k === 'tilt' && v) this.input?.askTilt(); store.set(k, v); if (k === 'master' || k === 'music') this.sound?.volume?.(store.settings.master, store.settings.music); const o = el.closest('.set')?.querySelector('output'); if (o) o.textContent = this.fmt[k](v); if (el.type === 'range') el.style.setProperty('--v', (v - el.min) / (el.max - el.min)); else this.beep('ui'); }
  }
  lit(t) { const o = t.closest?.('[data-part]'); if (!o || this.open !== 'hangar') return; const p = SPOTS[o.dataset.part], c = this.page.querySelector('.spot'); c.setAttribute('cx', p[0]); c.setAttribute('cy', p[1]); c.setAttribute('r', p[2]); for (const b of this.page.querySelectorAll('[data-part]')) b.classList.toggle('lit', b === o); }

  // --- keyboard and gamepad ---------------------------------------------------------------------------------------------------
  focusables() { return [...this.page.querySelectorAll('button:not(:disabled), input, a[href]')].filter(e => e.offsetParent && (e.type !== 'radio' || e.checked)); }
  key(e) {
    if (!this.open || this.input?.grab) return; this.keyboard = true; if (e.repeat && (e.key === 'Enter' || e.key === ' ')) return e.preventDefault();                  // a key held down presses once
    if (this.open === 'pick' && /^[1-3]$/.test(e.key)) return this.page.querySelectorAll('[data-act=take]')[e.key - 1]?.click();
    const d = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.key], a = document.activeElement; if (e.key === 'Escape' || (e.key === 'p' && this.open === 'pause')) { e.preventDefault(); if (this.open !== 'title' && this.open !== 'loading') this.back(); }
    else if (d && !((d === 'left' || d === 'right') && (a?.type === 'range' || a?.type === 'radio'))) { e.preventDefault(); this.nav(d); }
  }
  nav(d) {
    const a = document.activeElement, all = this.focusables(), h = d === 'left' || d === 'right', s = d === 'left' || d === 'up' ? -1 : 1; if (!all.includes(a)) return all[0]?.focus();
    if (h && a.type === 'range') { s > 0 ? a.stepUp() : a.stepDown(); a.dispatchEvent(new Event('input', { bubbles: true })); return; } if (h && a.type === 'radio') { const g = [...this.page.querySelectorAll(`input[name="${a.name}"]`)], n = g[g.indexOf(a) + s]; if (n) { n.checked = true; n.focus(); n.dispatchEvent(new Event('input', { bubbles: true })); } return; }
    const r = box(a), x = r.left + r.width / 2, y = r.top + r.height / 2; let best = null, m = 1e9; for (const e of all) { if (e === a) continue; const q = box(e), dx = q.left + q.width / 2 - x, dy = q.top + q.height / 2 - y, along = (h ? dx : dy) * s, side = h ? Math.max(0, Math.abs(dy) - (r.height + q.height) / 2) : Math.max(0, Math.abs(dx) - (r.width + q.width) / 2); if (along < .5) continue; const w = along + side * 3; if (w < m) { m = w; best = e; } }
    if (best) { best.focus({ focusVisible: true }); best.scrollIntoView({ block: 'nearest' }); this.beep('ui', .35); }
  }

  // --- pages -------------------------------------------------------------------------------------------------------------------
  // The same markup stands in index.html, where it shows before this file is here. tools/page.mjs check compares the two.
  p_loading() { let t = ''; for (let i = 0; i <= 20; i++) { const a = (-130 + i * 13) * Math.PI / 180, r = i % 2 ? 84 : 78; t += `M${(Math.sin(a) * 90).toFixed(1)} ${(-Math.cos(a) * 90).toFixed(1)}L${(Math.sin(a) * r).toFixed(1)} ${(-Math.cos(a) * r).toFixed(1)}`; } let n = ''; for (let i = 0; i <= 10; i += 2) { const a = (-130 + i * 26) * Math.PI / 180; n += `<text x="${(Math.sin(a) * 62).toFixed(1)}" y="${(-Math.cos(a) * 62 + 5).toFixed(1)}">${i * 10}</text>`; }
    return `<section class="load" aria-labelledby="h"><div class="mark">${oneline()}</div><svg class="gauge" viewBox="-110 -110 220 220" aria-hidden="true"><circle r="104" class="rim"/><circle r="97" class="face"/><path d="${t}" class="ticks"/>${n}<g class="needle"><path d="M-3.5 18L-1.5-84h3L3.5 18z"/></g><circle r="9" class="hub"/><g class="spin"><path d="M-22-101.6A104 104 0 0 1 22-101.6"/></g><text class="pct" y="62">0%</text></svg><div><h1 id="h">Starting the engine</h1><p class="what" role="status"></p><p class="wait">The first start takes the longest. After that the game stays on this device.</p></div></section>`; }
  a_loading() { this.progress(); }
  progress() { const p = Math.max(0, Math.min(1, this.data.progress || 0)), n = this.page.querySelector('.needle'); if (!n) return; n.style.transform = `rotate(${-130 + p * 260}deg)`; const put = (q, t) => { const w = this.page.querySelector(q); if (w.textContent !== t) w.textContent = t; }; put('h1', this.data.title || 'Starting the engine'); if (this.data.title && this.data.title !== 'Starting the engine') put('.wait', ''); put('.what', this.data.text || ''); put('.pct', Math.round(p * 100) + '%'); }
  p_error(d) { return `<section class="mid" aria-labelledby="h">${card(`<h1 id="h">${esc(d.title || 'The world could not be loaded')}</h1><p>${esc(d.text || 'Check your connection, then load the page again.')}</p><div class="acts"><button type="button" class="go" data-act="reload" data-first>Load again</button></div>`, 'alarm')}</section>`; }

  p_title() {
    const u = store.progress.unlocked, all = u >= MISSIONS.length, m = MISSIONS[Math.min(u, MISSIONS.length - 1)], s = store.settings;
    return `<section class="front" aria-labelledby="h"><h1 id="h" class="mark" aria-label="${NAME}">${oneline()}${mark()}</h1><p class="motto">${LINE}</p>${this.full()}
      ${card(`<p class="lead">The fleet that guards the Pacific stopped taking orders last night. Four cities have one jet left between them, and it is yours.</p><nav>${row('arcade', 'Arcade', this.beat(), 'data-first')}${row('campaign', u ? (all ? 'Fly the last mission again' : 'Continue the campaign') : 'Start the campaign', m.city)}${row('roam', 'Free roam', 'Fly or defend the world')}${row('jets', 'Hangar', 'Six jets', 'data-v="title"')}${row('map', 'Open the map', u ? `${people(this.total())} people safe` : 'Four cities, one route')}${row('settings', 'Settings', this.input?.s.device === 'touch' ? `Flying help ${s.help ? 'on' : 'off'}` : s.mouseAim ? 'Point and follow' : 'Direct stick')}${this.offer || navigator.standalone === false ? row('install', 'Install the game', 'Its own icon, full screen') : ''}${row('credits', 'Credits')}</nav>`)}<p class="fine">${CREDIT}</p></section>`;
  }

  beat() { const b = store.progress.arcade.best[0]; return b ? `Beat ${num(b.score)}` : 'Endless waves, one score'; }

  leg() {
    const i = this.level, m = MISSIONS[i], open = i <= store.progress.unlocked, b = store.progress.best[i]; let t = ''; if (i > 0) { const a = MISSIONS[i - 1], km = distance(a, m), met = store.settings.units === 'metric'; t = m.up ? `<p>Straight up from the Pacific, as high as the SB-3D can go.</p>` : `<p>From ${a.city}: ${num(met ? km : km / 1.852)} ${met ? 'kilometres' : 'nautical miles'}, first heading ${String(Math.round(course(a, m))).padStart(3, '0')}°.</p>`; }
    const v = this.cities[m.id]; return `<h2>${esc(m.chapter)}: ${esc(m.title)}</h2>${v !== undefined && !m.up ? `<p>${people(m.people * v)} of ${people(m.people)} people kept their lights. ${esc(m.gave || '')}</p>` : `<p>${esc(m.time)}. ${esc(m.weather)}.</p>`}${t}${open ? b ? `<p>Your best score here is ${num(b)}.</p>` : '' : `<p>Opens once ${MISSIONS[i - 1].city} is safe.</p>`}`;
  }
  p_map() { const u = store.progress.unlocked; return `<section class="chartroom" aria-labelledby="h"><canvas class="globe" role="img" aria-label="Globe with the route from Sydney to Melbourne, San Francisco and New York"></canvas>${card(`<h1 id="h">${u ? `${people(this.total())} people safe` : 'Nobody is safe yet'}</h1><div class="body"><ol class="legs">${MISSIONS.map((m, i) => `<li>${row('pick', esc(m.city), this.status(i), `data-v="${i}" aria-current="${i === this.level}" ${i === this.level ? 'data-first' : ''}`)}</li>`).join('')}</ol><div class="leg" aria-live="polite">${this.leg()}</div></div><div class="acts"><button type="button" class="go" data-act="brief" ${this.level > u ? 'disabled' : ''}>Read the briefing</button><button type="button" class="alt" data-act="back">Back</button></div>`)}</section>`; }
  a_map() {
    const g = this.globe = new Globe(this.page.querySelector('.globe'), { calm: () => store.settings.reducedMotion }); g.route(MISSIONS.map((m, i) => ({ name: m.city, lat: m.lat, lon: m.lon, up: m.up, side: m.side, label: m.label, state: cityState(this.cities[m.id]) || (i === store.progress.unlocked ? 'attack' : i < store.progress.unlocked ? 'lit' : '') })), store.progress.unlocked); g.lat = 6; g.lon = 190; g.select(this.level); g.load(); let t = performance.now(); const f = n => { this.raf = requestAnimationFrame(f); g.frame(Math.min(.05, (n - t) / 1000)); t = n; }; this.raf = requestAnimationFrame(f); let sx = 0, sy = 0; const c = g.canvas; c.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; }); c.addEventListener('click', e => { if (Math.hypot(e.clientX - sx, e.clientY - sy) > 6) return; const r = c.getBoundingClientRect(), i = g.at(e.clientX - r.left, e.clientY - r.top); if (i >= 0) this.page.querySelector(`[data-act=pick][data-v="${i}"]`).click(); });
  }
  stopGlobe() { cancelAnimationFrame(this.raf); this.globe = null; }

  p_brief() {
    const m = MISSIONS[this.level]; return `<section class="desk" aria-labelledby="h">${this.sheet(m)}${card(`<h1 id="h">${esc(m.title)}</h1><div class="body"><p class="where">${esc(m.chapter)}. ${m.up ? 'Everyone on Earth' : `${esc(m.city)}, ${people(m.people)} people`}. ${esc(m.time)}. ${esc(m.weather)}.</p><p>${esc(m.brief)}</p><h2>What to do</h2><ul class="todo">${(m.objectives || []).map(o => `<li>${esc(typeof o === 'string' ? o : o.title)}</li>`).join('')}</ul><h2>Three stars</h2>${stars(m.stars, store.progress.stars?.[this.level] || [])}</div><div class="acts"><button type="button" class="go" data-act="fly" data-first>Take off</button><button type="button" class="alt" data-act="back">Back to the map</button></div>`)}</section>`;
  }
  sheet(m) {
    const c = m.chart && this.charts?.[m.chart]; if (!c) return m.up ? this.climb() : '<div class="sheet"></div>'; const S = 1000, k = S / c.w, H = c.h * k, km = 1000 * k, met = store.settings.units === 'metric', bar = met ? 2 * km : 1.852 * km; let o = '';
    const mark = (n, [lx, lz], d) => { const x = (lx - c.cx) * k + S / 2, y = (lz - c.cz) * k + H / 2; if (x < 20 || y < 20 || x > S - 20 || y > H - 20) return; const r = x > S * .66; o += `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)})"><path d="${d}"/>${d.length < 20 ? '<circle r="2.5" cy="3"/>' : ''}<text x="${r ? -17 : 17}" y="7" text-anchor="${r ? 'end' : 'start'}">${n}</text></g>`; };
    for (const n in c.landmarks) mark(PLACES[n] || n, c.landmarks[n], 'M-9 8L0-12 9 8z'); for (const n in m.marks || {}) mark(n, m.marks[n], 'M-12 5H12M-12 5C-9-7-7-7-5-7S0 1 0 1 3-7 5-7 9-7 12 5M-5-7V9M5-7V9');
    return `<div class="sheet" style="--l:${m.margin || '15em'}"><svg viewBox="0 0 ${S} ${H.toFixed(0)}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Chart of ${esc(m.city)}"><image href="${new URL(`../../assets/ui/chart-${m.chart}.webp`, import.meta.url).href}" width="${S}" height="${H.toFixed(0)}"/><g class="marks">${o}</g></svg><p class="scale"><i style="--w:${(bar / S * 100).toFixed(2)};--h:${(bar / H * 100).toFixed(2)}"></i>${met ? '2 kilometres' : '1 nautical mile'}</p></div>`;
  }
  // The last mission has no map, only height.
  climb() { const y = a => 940 - a * 33.5, w = [[0, 'Sea level'], [4, 'Cloud tops over the Spine'], [11, 'Airliners'], [19, 'Above this, blood boils without a pressure suit'], [25, 'The Obsidian']]; return `<div class="sheet high"><svg viewBox="0 0 1000 1000" preserveAspectRatio="xMaxYMid meet" role="img" aria-label="Height diagram up to 25 kilometres"><path d="M-4000 940h9000v400h-9000z" fill="#2f628f"/><path d="M430 940l60-70 34 30 48-64 70 104z" fill="#dbe4b6" stroke="#16242e"/>${w.map(([a, t], i) => `<path d="M420 ${y(a)}h560" stroke="${a > 15 ? '#eef2ea' : '#16242e'}" stroke-opacity=".5" stroke-dasharray="2 7"/><text x="970" y="${y(a) - 12}" text-anchor="end" fill="${a > 9 ? '#eef2ea' : '#16242e'}">${t}</text><text x="430" y="${y(a) - 12}" fill="${a > 9 ? '#eef2ea' : '#16242e'}">${store.settings.units === 'metric' ? a + ' km' : num(a * 3281 / 1000) + ',000 ft'}</text>`).join('').replace('0,000 ft', '0 ft')}<path d="M560 ${y(4)}C640 ${y(9)} 660 ${y(16)} 690 ${y(24.3)}" fill="none" stroke="#a3327a" stroke-width="5" stroke-dasharray="18 11"/><path d="M640 ${y(25) - 6}l28-16h64l28 16-28 16h-64z" fill="#16242e" stroke="#f6d94a" stroke-width="3"/></svg></div>`; }

  p_hangar(d) {
    const o = d.options || []; return `<section class="shop" aria-labelledby="h">${card(`<h1 id="h">${esc(d.title || 'One bay is free')}</h1><p>${esc(d.text || 'The ground crew has time to fit one of these before you leave.')}</p><nav>${o.map((x, i) => `<button type="button" class="fit" data-act="fit" data-v="${esc(x.id)}" data-part="${partOf(x)}" ${i ? '' : 'data-first'}><strong>${esc(x.name)}</strong><span>${esc(x.text)}</span></button>`).join('')}</nav>`)}
      <div class="plan" aria-hidden="true"><svg viewBox="-200 -260 400 460"><circle class="spot" r="34" cx="0" cy="158"/><path class="skin" d="${PLAN}"/><path class="seam" d="M0-232V-176M-11-176H11M-9-168C-7-150-6-140-6-124H6C6-140 7-150 9-168ZM-30-96H30M-36-52L-24 60H24L36-52M-24 60L-34 150M24 60L34 150M-62 78L-36-52M62 78L36-52M-118 82L-96 30M118 82L96 30M-54 96L-34 100M54 96L34 100M-70 146L-46 108M70 146L46 108M-24 60V-40M24 60V-40M0-40V148"/><path class="seam" d="M-36 150a14 14 0 0 0 24 0M12 150a14 14 0 0 0 24 0"/><g class="load">${[-104, -78, -52, 52, 78, 104].map(x => `<path d="M${x} ${-6 + Math.abs(x) * .5}v32"/>`).join('')}</g><text x="72" y="-150">SB-3D</text></svg></div></section>`;
  }
  a_hangar() { this.lit(this.page.querySelector('[data-part]') || this.page); }

  names(a, sep) { return [...new Set((this.input?.keys[a] || []).map(keyName))].join(sep); }
  legend() {
    const L = a => esc(this.input?.label(a) ?? ''), d = this.input?.s.device; if (d === 'touch') return `<p>${store.settings.help ? `${store.settings.left ? 'Right' : 'Left'} thumb steers. Push towards an enemy and the jet follows it. Hold Gun when it is in your sights: whoever never fires is shot down.` : `${store.settings.left ? 'Right' : 'Left'} thumb steers. The lever on the ${store.settings.left ? 'right' : 'left'} edge is the throttle, all the way up is afterburner.`} Press any button that glows.</p><dl class="keys long">${[['Dodge', 'When something comes at you. At the last moment it pays most'], ['Blaster', 'Hold it, then let go'], ['Target', 'Turns the jet to the next enemy'], ['Nova', 'Shows up when it is full']].map(([a, n]) => line(a, n)).join('')}</dl>`;
    return `<dl class="keys">${[['fire', 'Gun'], ['blaster', 'Blaster'], ['nova', 'Nova drive'], ['missile', 'Missile'], ['gift', 'Call for help'], ['flare', 'Dodge'], ['target', 'Next target'], ['faster', 'Throttle up'], ['slower', 'Throttle down'], ['boost', 'Afterburner'], ['view', 'Change view'], ['look', 'Look around']].map(([a, n]) => line(n, L(a))).join('')}</dl>`;
  }
  p_pause(d) { const w = d.roam, q = d.arcade, m = w ? { city: w.where } : MISSIONS[this.level], o = q ? null : d.objective; return `<section class="side" aria-labelledby="h">${card(`<h1 id="h">Paused</h1><div class="body">${o ? `<p>${esc(m.city)}. ${esc(o.title || o)}${o.total > 1 ? `, ${o.done} of ${o.total} done` : ''}.</p>` : q ? `<p>${q.wave ? `Wave ${q.wave}, ${num(q.score)} points.` : 'The first wave is on its way.'}${q.rule ? ` ${esc(q.rule)}` : ''}</p>${this.kit?.(q.cards) || ''}` : ''}<nav>${row('filter', 'Filter', filterName(store.settings.filter))}${row('settings', 'Settings')}${wideFor() === null ? '' : row('wide', wideName(), '', wideFor())}${q ? `${row('restart', 'Start again')}${row('quit', 'End the flight', 'The score counts')}` : w ? `${row('atlas', 'World map', this.input?.s.device === 'touch' ? '' : 'M')}${row('restart', w.mode === 'defend' ? 'Start the defence again' : 'Start again')}${row('quit', 'End the flight', w.mode === 'defend' && w.saved ? 'You can go on later' : '')}` : `${row('restart', 'Restart from the checkpoint')}${row('quit', 'Leave the mission')}`}</nav>${w || q ? '' : `<h2>Three stars</h2>${stars(m.stars, store.progress.stars?.[this.level] || [])}`}<h2>Controls</h2>${this.legend()}</div><div class="acts"><button type="button" class="go" data-act="resume" data-first>Back to the flight</button></div>`)}</section>`; }

  x_filter() { store.set('filter', filterAfter(store.settings.filter)); this.render(); }
  p_settings() {
    const touch = matchMedia('(any-pointer: coarse)').matches, fine = matchMedia('(any-pointer: fine)').matches, pages = Object.keys(SETTINGS).filter(t => t !== 'Keys' || fine); if (!pages.includes(this.tab)) this.tab = 'Flying'; this.fmt = {}; const S = SETTINGS[this.tab]; let body = '';
    if (S === 'keys') body = `<p>Pick an action, then press the key or mouse button for it.</p><dl class="binds">${Object.entries(ACTIONS).map(([a, n]) => `<div class="line"><dt>${n}</dt><i></i><dd><button type="button" class="bind" data-act="bind" data-v="${a}" aria-label="${n}, now ${esc(this.names(a, ' or '))}. Press to change">${esc(this.names(a, ', ') || 'Not set')}</button></dd></div>`).join('')}</dl><p><button type="button" class="alt" data-act="resetkeys">Put all keys back</button></p>`;
    else for (const [k, name, type, ...a] of S) {
      const v = store.settings[k]; if (type === 'range') { if (a[5] && (a[5] === 'touch') !== (touch && !fine)) continue; this.fmt[k] = a[3]; body += `<div class="set"><label for="s-${k}">${name}</label><output>${a[3](v)}</output><input type="range" id="s-${k}" data-set="${k}" min="${a[0]}" max="${a[1]}" step="${a[2]}" value="${v}" style="--v:${(v - a[0]) / (a[1] - a[0])}">${a[4]?.() ? `<p class="hint">${a[4]()}</p>` : ''}</div>`; }
      else { if (a[2] === 'touch' && !touch || a[2] === 'fine' && !fine) continue; body += `<fieldset class="set"><legend>${name}</legend><div class="choice">${a[0].map(([x, t]) => `<label><input type="radio" name="${k}" data-set="${k}" value='${JSON.stringify(x)}' ${x === v ? 'checked' : ''}><span>${k === 'hud' ? `<i class="ink-${x}"></i>` : ''}${t}</span></label>`).join('')}</div>${a[1] ? `<p class="hint">${a[1].call ? a[1](store.settings) : a[1]}</p>` : ''}</fieldset>`; }
    }
    return `<section class="side" aria-labelledby="h">${card(`<h1 id="h">Settings</h1><div class="body">${body}</div><div class="acts"><button type="button" class="go" data-act="back">Back</button></div><div class="tabs">${pages.map(t => `<button type="button" class="tab" data-act="tab" data-v="${t}" aria-pressed="${t === this.tab}" ${t === this.tab ? 'data-first' : ''}>${t}</button>`).join('')}</div>`, 'book')}</section>`;
  }

  p_debrief(d) {
    const i = d.level ?? this.level, m = MISSIONS[i], next = MISSIONS[i + 1], v = d.integrity ?? this.cities[m.id] ?? 1; if (!(d.win || d.won)) return `<section class="side" aria-labelledby="h">${card(`<h1 id="h">${d.fell ? i < 4 ? `${esc(m.city)} went dark` : 'Too late' : 'Aircraft lost'}</h1><p>${esc(d.cause || d.reason || (d.fell ? 'People made it to the shelters. The city can still be saved, from the last checkpoint.' : 'The seat worked, and the next jet is already fuelled.'))}</p><dl>${line('Score', num(d.score))}${d.kills !== undefined ? line('Shot down', num(d.kills)) : ''}${d.time ? line('In the air', clock(d.time)) : ''}</dl><nav>${row('again', 'Try again from the checkpoint', '', 'data-first')}${row('settings', 'Settings')}${row('quit', 'Leave the mission')}</nav>`, 'alarm')}</section>`;
    const best = store.progress.best[i], medals = d.medals || [], st = cityState(v), n = next ? people(m.people * v) : people(WORLD), say = !next ? 'It had one shot, and you were in the way. Every machine it was talking to has turned for home.' : st === 'lit' ? 'The lights stayed on, nearly all of them.' : st === 'damaged' ? 'Some streets are dark tonight. They are being repaired already.' : 'It was close, and it is standing.';
    return `<section class="mid" aria-labelledby="h">${card(`<h1 id="h">${n} people are safe</h1><div class="body">${next ? `<div class="meter ${st}" role="img" aria-label="${esc(m.city)} kept ${Math.round(v * 100)} percent of its lights"><i style="--v:${v}"></i></div>` : ''}${d.stars?.length ? stars(d.stars.map(s => [s.text]), d.stars.map(s => s.got), true) : ''}<p>${esc(d.text || say)}</p>${m.gift ? `<p><strong>${esc(m.gift)}.</strong> ${esc(m.gave)}</p>` : ''}<div class="two"><dl>${line('Score', num(d.score))}${best ? line('Your best', best > d.score ? num(best) : 'this one') : ''}${d.time ? line('Time', clock(d.time)) : ''}${d.kills !== undefined ? line('Shot down', num(d.kills)) : ''}${d.accuracy !== undefined ? line('Rounds on target', Math.round(d.accuracy * 100) + '%') : ''}</dl>${medals.length ? `<ul class="medals">${medals.map(medal).join('')}</ul>` : ''}</div></div><div class="acts"><button type="button" class="go" data-act="next" data-first>${next ? 'Continue' : 'Go home'}</button><button type="button" class="alt" data-act="again">Fly it again</button><button type="button" class="alt" data-act="tomap">Back to the map</button></div>`, 'wide')}</section>`;
  }

  // After the last shot. The picture does the work; one voice per city, then the number.
  p_ending(d) {
    const C = { ...this.cities, ...(d.cities || {}) }, L = MISSIONS.slice(0, 4).map((m, i) => `<li style="--i:${i}"><strong>${m.city}</strong><span>${VOICES[m.id][(C[m.id] ?? 1) < .5 ? 1 : 0]}</span></li>`).join(''); return `<section class="ending" aria-labelledby="h"><ol>${L}</ol><h1 id="h"><output>${people(this.sum = MISSIONS.slice(0, 4).reduce((n, m) => n + m.people * (C[m.id] ?? 1), 0))}</output> people are safe</h1><div class="acts"><button type="button" class="go" data-act="credits" data-first>Credits</button><button type="button" class="alt" data-act="tomap">Look at the map</button></div></section>`;
  }
  a_ending(fresh) {
    this.sound?.music?.('saved'); const o = this.page.querySelector('output'), p = this.page.firstChild, end = () => { o.textContent = '8 billion'; p.classList.add('all'); }; if (!fresh || store.settings.reducedMotion) return end(); p.addEventListener('pointerdown', () => { if (!p.classList.contains('all')) end(); });
    const t0 = performance.now() + 15200, from = this.sum, f = now => { if (!o.isConnected || p.classList.contains('all')) return; const k = Math.min(1, Math.max(0, (now - t0) / 3600)); if (k > 0) o.textContent = people(from * Math.pow(WORLD / from, k * k * (3 - 2 * k))); if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f);
  }


  p_credits() { return `<section class="side" aria-labelledby="h">${card(`<h1 id="h">Credits</h1><div class="body"><p>Afterflight runs in one browser tab, with no plug-ins and nothing to install. The four cities are real: every street and roof line comes from open map data.</p><h2>Map and terrain</h2><p>${CREDIT}</p><p>Coastlines on the globe: Natural Earth, public domain.</p><h2>Type</h2><p>B612 and B612 Mono, drawn for the cockpit screens of Airbus and published by the B612 project authors under the SIL Open Font License 1.1.</p><h2>Code</h2><p>three.js, by its authors, and meshoptimizer, by Arseny Kapoulkine, under the MIT licence. earcut, by Mapbox, under the ISC licence. Coastlines were read through the world-atlas package by Michael Bostock.</p><h2>Everything else</h2><p>The aircraft, the ships and the landmarks were modelled for this game. The sky, the sea, every sound and all of the music are made by the game itself while it runs.</p><p class="hint">The Spine, the Obsidian, the jets and the war are invented. The landmarks are only here to be flown around.</p></div><div class="acts"><button type="button" class="go" data-act="back" data-first>Back</button></div>`)}</section>`; }
}
