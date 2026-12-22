// What free roam adds to the glass: the four cities and what burns there, the way to the next one, and the points for flying low.
// Plain elements over the HUD canvas, touched only when a value changes.
//   const o = new RoamHud(root); o.draw(game.state.roam, dt); o.clear()
import { store } from './store.js';
import { RACES } from '../game/places.js';

const COL = { green: '#7dffb0', amber: '#ffc860', blue: '#8fd0ff', white: '#f2f7f4' }, clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`, num = n => Math.round(n).toLocaleString('en');
export class RoamHud {
  constructor(root = document.body) {
    const e = this.e = document.createElement('div'); e.id = 'roam'; e.hidden = true; e.setAttribute('aria-hidden', 'true');
    e.innerHTML = `<ul class="cities">${['sydney', 'melbourne', 'sanfrancisco', 'newyork'].map(() => '<li><b></b><span class="lvl"><i></i></span><em></em></li>').join('')}</ul><p class="gain"><b></b><span></span></p><p class="way"><b></b><span></span></p><p class="run"></p><div class="slip"><b></b><span class="lvl"><i></i></span><em></em></div>`;
    root.appendChild(e); const q = s => e.querySelector(s); this.li = [...e.querySelectorAll('.cities li')].map(l => ({ l, b: l.children[0], i: l.children[1].firstChild, e: l.children[2], hp: -1, txt: '', cls: '' })); this.gain = q('.gain'); this.way = q('.way'); this.run = q('.run'); this.slip = q('.slip'); this.was = {}; this.gainId = 0; this.gainT = 9; this.beat = 0;
  }
  set(el, key, text) { if (this.was[key] === text) return; this.was[key] = text; el.textContent = text; }
  cls(el, key, c) { if (this.was[key] === c) return; this.was[key] = c; el.className = c; }
  clear() { if (!this.e.hidden) this.e.hidden = true; }
  draw(s, dt) {
    if (!s) return this.clear(); this.e.hidden = false; if (this.was.col !== store.settings.hud) { this.was.col = store.settings.hud; this.e.style.setProperty('--hud', COL[store.settings.hud] || COL.green); }
    // the line that pays: always at once, everything else ten times a second
    const B = s.bonus; this.gainT += dt; if (B && B.id !== this.gainId) { this.gainId = B.id; this.gainT = 0; this.gain.children[0].textContent = B.name; this.gain.children[1].textContent = `+${num(B.points)}${B.n > 1 ? `  ×${B.n}` : ''}`; this.gain.className = 'gain'; void this.gain.offsetWidth; this.gain.className = 'gain on ' + (B.kind || ''); } else if (this.gainT > 2.4) this.cls(this.gain, 'gain', 'gain');
    if ((this.beat -= dt) > 0) return; this.beat = .1;
    const defend = s.mode === 'defend'; for (let i = 0; i < 4; i++) { const c = s.cities[i], q = this.li[i], ev = c.alarm ? s.events.find(e => e.city === c.id) : null, k = `li${i}`; this.set(q.b, k + 'n', c.name); const hp = Math.round(c.hp); if (q.hp !== hp) { q.hp = hp; q.i.style.transform = `scaleX(${hp / 100})`; } this.set(q.e, k + 't', c.lost ? 'Lost' : ev ? `${clock(ev.left)}  ${ev.kind}` : defend ? `${hp}` : c.here ? 'Here' : ''); this.cls(q.l, k + 'c', (c.here ? 'here ' : '') + (c.lost ? 'lost ' : '') + (ev ? 'burning ' : '') + (ev?.focus ? 'focus ' : '') + (hp < 40 ? 'weak' : '')); }
    this.cls(this.e, 'mode', defend ? 'defend' : 'peace'); const S = s.slip, G = s.gate, L = s.live, R = s.race; this.cls(this.slip, 'sc', S ? 'slip on' : 'slip'); if (S) { this.set(this.slip.children[0], 'st', S.to); this.slip.children[1].firstChild.style.transform = `scaleX(${S.k.toFixed(3)})`; this.set(this.slip.children[2], 'sg', `${S.got} of ${S.of} caught`); }
    const way = !S && G; this.cls(this.way, 'wc', way || L || R ? 'way on' : 'way'); if (R) { this.set(this.way.children[0], 'wa', `${R.name}  ${R.time.toFixed(1)}`); this.set(this.way.children[1], 'wb', `Ring ${R.i} of ${R.n}, par ${R.par}`); } else if (L) { this.set(this.way.children[0], 'wa', `${L.name} ${L.secs.toFixed(1)}`); this.set(this.way.children[1], 'wb', ''); } else if (way) { this.set(this.way.children[0], 'wa', `Slipstream to ${G.to}`); this.set(this.way.children[1], 'wb', 'Fly through the ring'); }
    this.set(this.run, 'run', defend ? `${s.saved} saved   ${s.lives} ${s.lives === 1 ? 'jet' : 'jets'} in reserve${!s.events.length && s.next < 60 && s.wave ? `   next in ${Math.max(0, Math.ceil(s.next))}` : ''}` : '');
  }
}
