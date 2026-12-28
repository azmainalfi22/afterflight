// The pages of free roam and the hangar, added to the Menu, and the stage the jets stand on.
//   import './ui/hangar.js' once; then menu.show('roam' | 'jets' | 'worldmap' | 'roamend', data)
//   new Stage(engine, world, shelf, tell): a lit platform in Sydney Harbour. stage.show(id), stage.update(dt, camera), stage.hide()
import { Group, Mesh, CylinderGeometry, TorusGeometry, CircleGeometry, MeshStandardMaterial, MeshBasicMaterial, Vector3, Color } from 'three';
import { Menu } from './menu.js';
import { store } from './store.js';
import { box } from './side.js';
import { JETS, JET, TRACKS, LEVELS, levelCost, loadout } from '../game/jets.js';
import { CARDS } from '../game/jetcards.js';
import { PAINTS, PAINT, worn } from '../game/paints.js';
import { SKIES, rankOf } from '../game/roam.js';
import { CITIES, NAMES, RACES, SITES, BRIDGES } from '../game/places.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), num = n => Math.round(n || 0).toLocaleString('en'), clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const card = (inside, cls = '') => `<div class="card ${cls}">${inside}</div>`, line = (a, b) => `<div class="line"><dt>${a}</dt><i></i><dd>${b}</dd></div>`, row = (act, name, value = '', more = '') => `<button type="button" class="row" data-act="${act}" ${more}><span>${name}</span><i></i><b>${value}</b></button>`;
const pick = (name, legend, list, now) => `<fieldset class="set"><legend>${legend}</legend><div class="choice">${list.map(([v, t]) => `<label><input type="radio" name="${name}" value="${v}" ${v === now ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div></fieldset>`;
const H = () => store.progress.hangar, R = () => store.progress.roam, owned = id => H().owned.includes(id), lev = id => H().levels[id] || {};
const hex = c => '#' + c.toString(16).padStart(6, '0'), dot = p => p.kind ? `<i class="dot" style="background:linear-gradient(135deg, ${hex(p.a)} 50%, ${hex(p.kind === 5 ? p.a : p.kind > 3 ? p.c : p.b)} 50%)"></i>` : '<i class="dot" style="background:#6f7a85"></i>';
const SIGHTS = new Set(CITIES.flatMap(c => [...SITES[c].map(s => `${c}/${s[0]}`), ...BRIDGES[c].map(b => `${c}/under-${b.name}`)]));          // only what is still there counts, whatever an older save holds

// What the bars show. Speeds and turns are flown (tools/jetcard.mjs), the rest is arithmetic on the jet's own record.
const met = () => store.settings.units === 'metric', kmh = v => met() ? `${num(v * 3.6)} km/h` : `${num(v * 1.944)} kt`;
export function bars(id, levels) {
  const L = loadout(id, levels), C = CARDS[id], e = Math.min(LEVELS, levels?.engine | 0) / LEVELS, q = k => C.base[k] + (C.full[k] - C.base[k]) * e, G = L.gun.over, rate = G.rate ?? 42, dps = rate * G.damage, tough = (L.hp + L.shield) / L.armour, racks = L.arms.dart.n * L.arms.dart.damage + L.arms.lance.n * L.arms.lance.damage, bolts = L.blaster.bolt * L.blaster.n / L.blaster.wait;
  return [['Top speed', kmh(q('top')), q('top') / 850], ['At sea level', kmh(q('sea')), q('sea') / 720], ['Climb', met() ? `${num(q('climb'))} m/s` : `${num(q('climb') * 196.85 / 1000)},000 ft/min`, q('climb') / 600], ['Turn', `${q('snap').toFixed(0)}° a second`, (q('snap') - 12) / 27], ['Roll', `${num(q('roll'))}° a second`, q('roll') / 400], ['Strength', num(tough), tough / 520], ['Gun', `${num(dps)} a second`, dps / 1500], ['Blaster', `${num(bolts)} a second`, bolts / 560], ['Missiles', `${L.arms.dart.n} + ${L.arms.lance.n}`, racks / 4200], ['Stealth', `${Math.round((1 - L.sensors.sig / 1.5) * 100)}%`, 1 - L.sensors.sig / 1.5]];
}

const P = Menu.prototype;
Object.assign(P, {
  // --- before a flight ---------------------------------------------------------------------------------------------------------
  p_roam() {
    const o = this.roamSet ||= { mode: 'defend', city: 'sydney', sky: 'own' }, r = R(), j = JET[H().jet], k = rankOf(r.xp), b = r.best; return `<section class="side" aria-labelledby="h">${card(`<h1 id="h">Free roam</h1><p>${o.mode === 'defend' ? 'Four cities, one jet. Wherever they break in, you fly there and stop it. Two lost cities end the defence.' : 'Nobody shooting. Fly between the towers, under the bridges and through the rings.'}</p>
      <div class="body"><nav>${row('jets', 'Your jet', esc(j.name), 'data-v="roam"')}${r.run && o.mode === 'defend' ? row('goon', 'Go on with the last defence', `${r.run.saved} saved, ${r.run.lives} jets left`) : ''}</nav>${pick('mode', 'What for', [['defend', 'Defend the world'], ['peace', 'Peaceful flight']], o.mode)}${pick('city', 'Start in', CITIES.map(c => [c, NAMES[c]]), o.city)}${pick('sky', 'Light and weather', SKIES, o.sky)}
      <dl>${line('Rank', esc(k.name))}${o.mode === 'defend' ? b ? line('Your best', `${num(b.score)} points, ${b.saved} saved`) : '' : line('Sights flown', `${r.sights.filter(k => SIGHTS.has(k)).length} of ${SIGHTS.size}`)}</dl></div><div class="acts"><button type="button" class="go" data-act="takeoff" data-first>Take off</button><button type="button" class="alt" data-act="back">Back</button></div>`)}</section>`;
  },
  a_roam() { for (const i of this.page.querySelectorAll('input[type=radio]')) i.addEventListener('change', () => { this.roamSet[i.name] = i.value; if (i.name === 'mode') this.render(); }); },
  x_roam() { this.show('roam'); },
  x_takeoff() { this.emit('roam', { ...this.roamSet, run: null }); }, x_goon() { const r = R().run; this.emit('roam', { ...this.roamSet, mode: 'defend', city: r.city || this.roamSet.city, run: r }); },
  x_jets(d) { this.show('jets', { from: d.v || 'title', id: H().jet }); },

  // --- the hangar ----------------------------------------------------------------------------------------------------------------
  p_jets(d) {
    const id = this.jetNow = d.id || this.jetNow || H().jet, j = JET[id], own = owned(id), L = lev(id), mine = H().jet === id, m = H().money, full = bars(id, L), next = this.eye ? bars(id, { ...L, [this.eye]: Math.min(LEVELS, (L[this.eye] | 0) + 1) }) : full;
    return `<section class="stage" aria-labelledby="h">${card(`<h1 id="h">Hangar</h1><p>${num(m)} credits. ${esc(rankOf(R().xp).name)}.</p><div class="body"><nav>${JETS.map(q => `<button type="button" class="row" data-act="look" data-v="${q.id}" aria-current="${q.id === id}" ${q.id === id ? 'data-first' : ''}><span>${esc(q.name)}</span><i></i><b>${H().jet === q.id ? 'Yours today' : owned(q.id) ? esc(q.role) : num(q.cost)}</b></button>`).join('')}</nav></div>`, 'list')}
      ${card(`<h2 class="big">${esc(j.name)}</h2><div class="body"><p>${esc(j.role)}. ${esc(j.line)}</p><p class="trait"><strong>${esc(j.trait.name)}.</strong> ${esc(j.trait.text)}</p>
      <dl class="bars">${full.map((b, i) => `<div><dt>${b[0]}</dt><dd>${next[i][1]}</dd><span class="lvl" style="--v:${clamp(b[2])};--w:${clamp(next[i][2])}"><i></i><u></u></span></div>`).join('')}</dl>
      ${own ? `<div class="tracks">${TRACKS.map(t => { const n = L[t.id] | 0, c = n < LEVELS ? levelCost(j, n) : 0; return `<button type="button" class="track" data-act="fitjet" data-v="${t.id}" ${n >= LEVELS || c > m ? 'aria-disabled="true"' : ''}><strong>${t.name}</strong><span class="pips" aria-label="level ${n} of ${LEVELS}">${'●'.repeat(n)}${'○'.repeat(LEVELS - n)}</span><em>${n < LEVELS ? esc(t.text[n]) : 'Nothing left to add'}</em><b>${n < LEVELS ? num(c) : 'Full'}</b></button>`; }).join('')}</div>` : `<p class="hint">${m >= j.cost ? 'Everything on this page can be yours.' : `${num(j.cost - m)} credits to go. Until then you can fly it in peaceful flight.`}</p>`}</div>
      <div class="acts">${own ? `<button type="button" class="go" data-act="takejet" ${mine ? 'disabled' : ''}>${mine ? 'This is your jet' : 'Take this one'}</button><button type="button" class="alt" data-act="paint">Paint</button>` : `<button type="button" class="go" data-act="buyjet" ${m < j.cost ? 'disabled' : ''}>Buy for ${num(j.cost)}</button><button type="button" class="alt" data-act="tryjet">Try it in peaceful flight</button>`}<button type="button" class="alt" data-act="back">Back</button></div>`, 'spec')}</section>`;
  },
  // The paint shop: the jet stands beside the list in what is being looked at. Tapping one that is yours is enough to wear it.
  p_paint() {
    const id = this.jetNow, now = worn(H(), id).id, at = this.coatNow ||= now, p = PAINT[at], mine = H().paints.includes(at), m = H().money;
    return `<section class="stage" aria-labelledby="h">${card(`<h1 id="h">Paint</h1><p>${mine ? `${num(m)} credits. What you own fits every jet.` : p.feat ? `${p.feat}, and it is yours.` : p.cost > m ? `${num(p.cost - m)} credits to go.` : `You have ${num(m)} credits.`}</p>
      <div class="body"><nav>${PAINTS.map(q => `<button type="button" class="row" data-act="coat" data-v="${q.id}" aria-current="${q.id === at}" ${q.id === at ? 'data-first' : ''}><span>${dot(q)}${q.name}</span><i></i><b>${q.id === now ? 'On your jet' : H().paints.includes(q.id) ? 'Yours' : q.feat ? 'To earn' : num(q.cost)}</b></button>`).join('')}</nav></div>
      <div class="acts">${mine || p.feat ? '' : `<button type="button" class="go" data-act="buypaint" ${m < p.cost ? 'disabled' : ''}>Buy for ${num(p.cost)}</button>`}<button type="button" class="${mine || p.feat ? 'go' : 'alt'}" data-act="back">Back</button></div>`, 'list')}</section>`;
  },
  a_paint() { this.emit('stage', this.jetNow); this.emit('coat', this.coatNow); },
  x_paint() { this.coatNow = null; this.show('paint', { from: this.data }); }, x_coat(d) { this.coatNow = d.v; store.wear(this.jetNow, d.v); this.render(); },
  x_buypaint() { const p = PAINT[this.coatNow]; if (store.buyPaint(p.id, p.cost, this.jetNow)) { this.beep('upgrade'); this.toast(`${p.name} is yours`); this.render(); } },
  a_jets() { this.emit('stage', this.jetNow); this.emit('coat', worn(H(), this.jetNow).id); for (const b of this.page.querySelectorAll('.track')) for (const [e, on] of [['pointerenter', 1], ['focus', 1], ['pointerleave', 0], ['blur', 0]]) b.addEventListener(e, () => this.peek(on ? b.dataset.v : null)); },
  // What the next level would change, drawn over the bars without building the page again.
  peek(t) { this.eye = t; const id = this.jetNow, L = lev(id), a = bars(id, t ? { ...L, [t]: Math.min(LEVELS, (L[t] | 0) + 1) } : L); this.page.querySelectorAll('.bars > div').forEach((e, i) => { e.querySelector('.lvl').style.setProperty('--w', clamp(a[i][2])); e.querySelector('dd').textContent = a[i][1]; }); },
  x_look(d) { this.eye = null; this.data.id = d.v; this.render(); },
  x_takejet() { H().jet = this.jetNow; store.save(); this.toast(`${JET[this.jetNow].name} is ready on the ramp`); this.render(); },
  x_buyjet() { if (store.buyJet(this.jetNow, JET[this.jetNow].cost)) { this.beep('upgrade'); this.toast(`${JET[this.jetNow].name} is yours`); this.render(); } },
  x_tryjet() { this.emit('roam', { ...(this.roamSet || { city: 'sydney', sky: 'own' }), mode: 'peace', jet: this.jetNow, run: null }); },
  x_fitjet(d, el) { const L = lev(this.jetNow), n = L[d.v] | 0; if (n >= LEVELS) return; if (store.fitJet(this.jetNow, d.v, levelCost(JET[this.jetNow], n))) { this.beep('upgrade'); this.render(); } else { this.beep('uiback'); this.toast('Not enough credits yet'); } },

  // --- the world map -------------------------------------------------------------------------------------------------------------
  p_worldmap(v) {
    const K = 1000 / 136000, X = x => 500 + x * K, at = { spine: [0, 0], sydney: [-44000, 0], melbourne: [0, 44000], sanfrancisco: [44000, 0], newyork: [0, -44000] }, S = 40960 * K; const tiles = Object.entries(at).map(([n, [x, z]]) => `<image href="${new URL(`../../assets/ui/map-${n}.webp`, import.meta.url).href}" x="${X(x) - S / 2}" y="${X(z) - S / 2}" width="${S}" height="${S}" class="${v.cities?.find(c => c.id === n)?.lost ? 'dark' : ''}"/>`).join('');
    const ev = (v.events || []).map(e => `<g class="hit ${e.focus ? 'now' : ''}" transform="translate(${X(e.x).toFixed(1)} ${X(e.z).toFixed(1)})"><circle r="17"/><circle r="6" class="dot"/><text y="-24">${clock(e.left)}</text></g>`).join(''), p = v.me || { x: 0, z: 0, h: 0 };
    const names = v.cities.map(c => { const [x, z] = at[c.id]; return `<text class="city" x="${X(x)}" y="${X(z) + S / 2 - 12}">${esc(c.name)}${c.lost ? ', lost' : ''}</text>`; }).join('');
    return `<section class="atlas" aria-labelledby="h"><svg viewBox="0 0 1000 1000" role="img" aria-label="Map of the four cities">${tiles}${names}${ev}<g class="me" transform="translate(${X(p.x).toFixed(1)} ${X(p.z).toFixed(1)}) rotate(${(p.h * 57.3).toFixed(0)})"><path d="M0-17L11 13 0 7-11 13z"/></g></svg>
      ${card(`<h1 id="h">${v.events?.length ? v.events.length > 1 ? 'Two places at once' : 'Under attack' : 'Where to?'}</h1><div class="body"><p>${v.events?.length ? 'Pick a city. A ring of light opens ahead of you and carries you there.' : 'All quiet. A ring of light opens ahead of you and carries you to the city you pick.'}</p><nav>${v.cities.map(c => { const e = v.events?.find(q => q.city === c.id); return `<button type="button" class="row" data-act="steer" data-v="${c.id}" ${c.lost ? 'disabled' : ''} ${e?.focus || !v.events?.length && c.here ? 'data-first' : ''}><span>${esc(c.name)}</span><i></i><b class="${e ? 'burning' : ''}">${c.lost ? 'Lost' : e ? `${esc(e.kind)}, ${clock(e.left)}` : v.mode === 'defend' ? `${Math.round(c.hp)} percent` : c.here ? 'You are here' : ''}</b></button>`; }).join('')}</nav></div><div class="acts"><button type="button" class="go" data-act="resume">Back to the flight</button></div>`)}</section>`;
  },
  x_atlas() { this.emit('atlas'); },
  x_steer(d) { this.emit('steer', d.v); },

  // --- after a defence --------------------------------------------------------------------------------------------------------------
  p_roamend(d) {
    const L = d.lows || {}, k = rankOf(R().xp), low = (L.canyon || 0) + (L.close || 0) + (L.low || 0) + (L.bridge || 0) + (L.buzz || 0); return `<section class="mid" aria-labelledby="h">${card(`<h1 id="h">${d.saved ? `You saved ${d.saved} ${d.saved === 1 ? 'place' : 'places'}` : 'The line is broken'}</h1><div class="body"><p>${esc(d.why || '')} ${d.best ? 'Your best defence so far.' : d.top ? `Your best is ${num(d.top.score)} points.` : ''}</p>
      <ul class="four">${d.cities.map(c => `<li><span>${esc(c.name)}</span><div class="meter ${c.hp <= 0 ? 'dark' : c.hp < 60 ? 'damaged' : ''}" role="img" aria-label="${c.hp} percent"><i style="--v:${c.hp / 100}"></i></div></li>`).join('')}</ul>
      <dl class="two">${line('Score', num(d.score))}${line('Attack reached', d.wave)}${line('Time in the air', clock(d.time))}${line('Shot down', d.kills)}${line('On target', Math.round((d.accuracy || 0) * 100) + '%')}${line('Low passes', low)}${line('Credits earned', num(d.money))}${line('Rank', esc(k.name))}</dl>${d.promoted ? `<p><strong>Promoted to ${esc(k.name)}.</strong></p>` : k.next ? `<p>${num(k.need)} points to ${esc(k.next)}.</p>` : ''}</div>
      <div class="acts"><button type="button" class="go" data-act="takeoff" data-first>Fly again</button><button type="button" class="alt" data-act="jets" data-v="roam">Hangar</button><button type="button" class="alt" data-act="quit">Title</button></div>`, 'wide')}</section>`;
  },
});
const clamp = v => Math.min(1, Math.max(.02, v)).toFixed(3);

// ---------------------------------------------------------------------------------------------------------------------------------------
// A round platform in the harbour, the city behind it. The jet turns; the camera looks from the side the sun is on.
export class Stage {
  // tell(text): the title is there before the jets are, so the first look can take a moment, and says so.
  constructor(engine, world, shelf, tell = () => {}) {
    this.e = engine; this.w = world; this.shelf = shelf; this.tell = tell; this.g = null; this.id = ''; this.jets = {}; this.t = 0; this.a = 2.4; this.size = 19; this.look = new Vector3(); this.at = new Vector3(); this.rise = 0; this.busy = null;
  }
  build() {
    const g = this.g = new Group(), dark = new MeshStandardMaterial({ color: 0x0b0f13, metalness: .25, roughness: .16 }), rim = new MeshStandardMaterial({ color: 0x2a3238, metalness: .8, roughness: .35 }), lamp = c => new MeshStandardMaterial({ color: 0x000000, emissive: new Color(c), emissiveIntensity: 14 }); const c = this.w.place('sydney', 760, -560); g.position.set(c.x, 4.6, c.z);
    const deck = new Mesh(new CylinderGeometry(11.6, 11.6, .5, 96), dark); deck.receiveShadow = true; deck.position.y = -.25; const skirt = new Mesh(new CylinderGeometry(12, 10.4, 1.6, 96, 1), rim); skirt.position.y = -1.32; const leg = new Mesh(new CylinderGeometry(4, 6, 10, 32), rim); leg.position.y = -7; g.add(deck, skirt, leg);
    const ring = new Mesh(new TorusGeometry(11.2, .055, 8, 128).rotateX(Math.PI / 2), lamp(0xfff0d0)); ring.position.y = .03; const inner = new Mesh(new TorusGeometry(7.4, .035, 8, 128).rotateX(Math.PI / 2), this.tint = lamp(0x60b0ff)); inner.position.y = .02; g.add(ring, inner); for (let i = 0; i < 12; i++) { const m = new Mesh(new CylinderGeometry(.09, .13, .16, 12), ring.material), a = i / 12 * 6.283; m.position.set(Math.cos(a) * 10.8, .06, Math.sin(a) * 10.8); g.add(m); } this.turn = new Group(); g.add(this.turn);
  }
  async show(id) {
    if (!this.g) this.build(); if (!this.g.parent) { this.e.scene.add(this.g); this.w.setMood('morning'); } if (this.id === id) return; this.id = id; const j = JET[id], M = await this.shelf(); if (!M.has(j.model)) { for (const c of [...this.turn.children]) this.turn.remove(c); const t = performance.now(); await M.loadModels(k => { if (this.id === id && performance.now() - t > 250) this.tell(`Rolling out the ${j.name}, ${Math.round(k * 100)}%`); }, [j.model]); await this.e.build(M.roots([j.model])); } if (this.id !== id) return; for (const c of [...this.turn.children]) this.turn.remove(c); const o = this.jets[id] ||= M.make(j.model); if (this.paint) M.paint?.(o, PAINT[this.paint]); M.setGear?.(o, 1); let foot = -2.1; const P = o.userData.parts; if (P) { let y = 0; o.updateMatrixWorld(true); for (const k in P) if (/^(gear_|wheel)/.test(k)) y = Math.min(y, low(P[k])); if (y < -.5) foot = y; } o.position.set(0, -foot + .02, 0); o.rotation.set(0, 0, 0); this.turn.add(o); this.size = j.size[0]; this.tint.emissive.set(j.colour); this.rise = 1;
  }
  // Another paint for the jet on the stage. The first one of all is built beside the page, so that nothing halts.
  async coat(id) {
    const M = await this.shelf(), was = this.id, o = this.jets[was]; this.paint = id; if (!o) return; const p = PAINT[id]; if (p?.kind && !this.mixed) { this.mixed = true; const c = M.make(JET[was].model); M.paint(c, p); await this.e.build([c]); if (this.id !== was || this.paint !== id) return; } M.paint?.(o, p);
  }
  hide() { if (!this.g?.parent) return; this.g.removeFromParent(); this.id = ''; this.w.setMood('sydney'); }
  update(dt, cam) {
    if (!this.g) return; this.t += dt; this.turn.rotation.y += dt * .28; this.rise = Math.max(0, this.rise - dt * 1.6); this.turn.position.y = this.rise * this.rise * 1.4; const p = this.g.position, wide = cam.aspect > 1.2, H = Math.tan(19 * Math.PI / 180) * cam.aspect;
    // On a wide screen the jet stands in the gap between the two cards, whatever their width.
    if ((this.ask = (this.ask || 0) - dt) <= 0) { this.ask = .3; const W = this.e.css[0], L = document.querySelector('.stage .list'), P = document.querySelector('.stage .spec'), l = L && box(L).right / W, r = P ? box(P).left / W : L && 1; this.gap = r - l > .15 ? [(r - l) * (P ? 1 : .82), r + l - 1] : [.7, 0]; }
    const d = wide ? this.size * (.42 / (this.gap[0] * H) + .25) : this.size * 1.9 + 5.6, a = .62 + Math.sin(this.t * .11) * .05; this.at.set(p.x + Math.sin(a) * d, p.y + d * .13, p.z - Math.cos(a) * d); cam.position.copy(this.at); cam.fov = 38; this.look.set(p.x, p.y + 1.9, p.z); cam.lookAt(this.look); if (wide) cam.rotateY(Math.atan(this.gap[1] * H)); cam.updateMatrixWorld();
  }
}
const lowV = new Vector3(), low = o => { let y = 0; o.traverse(c => { const p = c.isMesh && c.geometry.attributes.position; if (p) for (let i = 0; i < p.count; i++) y = Math.min(y, lowV.fromBufferAttribute(p, i).applyMatrix4(c.matrixWorld).y); }); return y; };
