// The pages of arcade, added to the Menu: before the flight, the choice between waves, and the score after it.
//   import './ui/arcade.js' once; then menu.show('arcade' | 'pick' | 'arcadeend', data)
//   menu.on('arcade', { city, daily }), menu.on('take', id), menu.on('share' or 'story', data of the last page)
import { Menu } from './menu.js';
import { store } from './store.js';
import { JET, JETS } from '../game/jets.js';
import { CITIES, NAMES } from '../game/places.js';
import { today, CARD } from '../game/arcade.js';
import { TWIST, rule } from '../game/twists.js';
import { orders } from '../game/orders.js';
import { PAINT, PAINTS } from '../game/paints.js';
// Whether this device can hand a picture to another app: phones and tablets, mostly.
const stories = () => { try { return !!navigator.canShare?.({ files: [new File([''], 'a.jpg', { type: 'image/jpeg' })] }); } catch { return false; } };

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), num = n => Math.round(n || 0).toLocaleString('en'), clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const card = (inside, cls = '') => `<div class="card ${cls}">${inside}</div>`, line = (a, b) => `<div class="line"><dt>${a}</dt><i></i><dd>${b}</dd></div>`, row = (act, name, value = '', more = '') => `<button type="button" class="row" data-act="${act}" ${more}><span>${name}</span><i></i><b>${value}</b></button>`;
const pick = (name, legend, list, now) => `<fieldset class="set"><legend>${legend}</legend><div class="choice">${list.map(([v, t]) => `<label><input type="radio" name="${name}" value="${v}" ${v === now ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div></fieldset>`;
const list = L => `<dl>${L.map(o => line(esc(o.text), o.done ? `Done, ${num(o.pay)}&nbsp;credits` : o.n ? `${num(o.n)} of ${num(o.of)}` : `${num(o.pay)}&nbsp;credits`)).join('')}</dl>`, A = () => store.progress.arcade, jets = v => row('jets', 'Your jet', esc(JET[store.progress.hangar.jet].name), `data-v="${v}"`);

// What the credits are for: the next jet, and when all are there the next paint.
const goal = () => { const h = store.progress.hangar, dear = (a, b) => a.cost - b.cost, q = JETS.filter(j => !h.owned.includes(j.id)).sort(dear)[0] || PAINTS.filter(p => p.cost && !h.paints.includes(p.id)).sort(dear)[0]; return q ? line(q.name, h.money >= q.cost ? 'Ready in the hangar' : `${num(q.cost - h.money)} credits to go`) : ''; };

const ICON = {
  power: 'M9 21V10c0-4 3-7 3-7s3 3 3 7v11zM9 16.5h6', rate: 'M4.5 20v-8L6 9l1.5 3v8zM10.5 20V8L12 4.5 13.5 8v12zM16.5 20v-8L18 9l1.5 3v8z', sides: 'M12 3l3 7v9l-3-2-3 2v-9zM4 9v10M20 9v10M2.5 19h3M18.5 19h3',
  storm: 'M13 2L5 13.5h6L10 22l9-12.5h-6z', blast: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3.5M12 18.5V22M2 12h3.5M18.5 12H22M5 5l2.5 2.5M16.5 16.5L19 19M19 5l-2.5 2.5M7.5 16.5L5 19', rack: 'M12 2c2 2 3 5 3 8v8H9v-8c0-3 1-6 3-8zM9 13l-3 4v3l3-2M15 13l3 4v3l-3-2M12 20.5V22',
  mate: 'M8 2.5l5 12-5-2.5-5 2.5zM17.5 11l4 10-4-2-4 2z', shield: 'M12 2.5l8 3v6c0 5-3.4 8.4-8 10-4.6-1.6-8-5-8-10v-6z', mend: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8v8M8 12h8', nova: 'M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z',
  chain: 'M10 14.5a4 4 0 0 1 0-5.7l3-3a4 4 0 0 1 5.7 5.7L17 13.2M14 9.5a4 4 0 0 1 0 5.7l-3 3a4 4 0 0 1-5.7-5.7L7 10.8', magnet: 'M5 3v9a7 7 0 0 0 14 0V3h-4v9a3 3 0 0 1-6 0V3zM5 7h4M15 7h4', roll: 'M20 12a8 8 0 1 1-2.6-5.9M20.5 2.5v5h-5', ram: 'M12 2.5l8 14H4zM6 20.5h12', life: 'M10 5l7 15-7-3.5L3 20zM19.5 2.5v7M16 6h7',
  star: 'M12 2.5v5M9.5 5h5M9 21v-7l3-3 3 3v7zM4 12.5l3-2M20 12.5l-3-2M3 19l3-1.5M21 19l-3-1.5', thunder: 'M7 11.5a4 4 0 0 1 .6-7.9 5 5 0 0 1 9.3 1.2 3.4 3.4 0 0 1 .3 6.7M12.5 9L9 14.5h3.5L11 20M17.5 13.5L15.5 17h2.5l-1.5 4.5M6.5 14L5 17h2l-1 3.5', flock: 'M12 2c1.4 1.4 2 3.4 2 5.4V13h-4V7.4C10 5.4 10.6 3.4 12 2zM4.5 8c1.1 1.1 1.5 2.6 1.5 4.2V17H3v-4.8C3 10.6 3.4 9.1 4.5 8zM19.5 8c1.1 1.1 1.5 2.6 1.5 4.2V17h-3v-4.8c0-1.6.4-3.1 1.5-4.2zM12 16v5M4.5 19.5V22M19.5 19.5V22',
  comet: 'M12 6l5 2v4c0 3.3-2.2 5.5-5 6.5-2.8-1-5-3.2-5-6.5V8zM12 1.5V3M3 5l1.5 1M21 5l-1.5 1M2 13h2M22 13h-2M5 20l1.5-1.5M19 20l-1.5-1.5', sun: 'M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M19.4 4.6l-2.1 2.1M6.7 17.3l-2.1 2.1', feast: 'M4 12a8 8 0 0 0 16 0zM12 9V2.5M9 5.5l3-3 3 3M8 20.5h8',
};

const LEVELS = ['Easy', 'Normal', 'Hard'], P = Menu.prototype;
Object.assign(P, {
  // --- before the flight ---------------------------------------------------------------------------------------------------------
  p_arcade() {
    const a = A(), D = today(), o = this.quickSet ||= { city: a.best[0]?.city || 'sydney' }, d = a.daily?.day === D.day ? a.daily : null, on = a.daily?.day === D.day - 1 ? a.streak + 1 : 0;
    return `<section class="side" aria-labelledby="h">${card(`<h1 id="h">Arcade</h1><p>Waves that never end, each a little harder. You have three jets and one score to beat.</p>
      <div class="body"><nav>${row('daily', 'Daily flight', d ? `${num(d.score)} points today` : on > 1 ? `Day ${on} in a row` : TWIST[D.twist].name)}</nav><p class="hint">Today over ${NAMES[D.city]}, the same for everybody. ${rule(D.twist)}</p><nav>${jets('arcade')}</nav>${pick('enemy', 'The enemy', LEVELS.map((n, i) => [i, n]), store.settings.difficulty ?? 1)}<p class="hint">Normal pays 1.5 times the points, Hard twice.</p>${pick('city', 'Fly over', CITIES.map(c => [c, NAMES[c]]), o.city)}
      <h2>Orders</h2>${list(orders())}${a.best.length ? `<h2>Your best flights</h2><dl>${a.best.map(b => line(`${num(b.score)} points`, `Wave ${b.wave}, ${NAMES[b.city] || ''}`)).join('')}</dl>` : ''}</div>
      <div class="acts"><button type="button" class="go" data-act="wave" data-first>Take off</button><button type="button" class="alt" data-act="back">Back</button></div>`)}</section>`;
  },
  a_arcade() { for (const i of this.page.querySelectorAll('input[type=radio]')) i.addEventListener('change', () => { if (i.name === 'enemy') { store.settings.difficulty = +i.value; store.save(); } else this.quickSet[i.name] = i.value; }); },
  // Somebody sent their score: the same waves over the same city, and the number to beat.
  p_duel(d) {
    if (d.score) this.duel = d; d = this.duel; return `<section class="side" aria-labelledby="h">${card(`<h1 id="h">Beat ${num(d.score)}</h1><p>Somebody made that many points over ${NAMES[d.city]}${d.wave ? ` and got as far as wave ${d.wave}` : ''}. You meet the same waves${d.hard === undefined ? '' : `, the enemy on ${LEVELS[d.hard]}`}${d.twist ? `, with one rule changed. ${rule(d.twist)}` : '. You have three jets.'}</p>
      <div class="body"><nav>${jets('duel')}</nav></div>
      <div class="acts"><button type="button" class="go" data-act="accept" data-first>Take off</button><button type="button" class="alt" data-act="back">Back</button></div>`)}</section>`;
  },
  x_duel() { this.show('duel', this.duel); }, x_accept() { this.emit('arcade', { beat: this.duel }); },
  x_arcade() { this.show('arcade'); }, x_wave() { this.emit('arcade', { ...this.quickSet }); }, x_daily() { this.emit('arcade', { daily: true }); },

  // --- between two waves: three things, one of them stays -------------------------------------------------------------------------
  p_pick(d) {
    return `<section class="mid picks" aria-labelledby="h"><div><h1 id="h">Pick one</h1><div class="three">${d.cards.map((c, i) => `<button type="button" class="card${c.from ? ' merged' : ''}" data-act="take" data-v="${c.id}" ${i ? '' : 'data-first'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[c.id]}"/></svg><strong>${esc(c.name)}</strong><span>${esc(c.text)}</span>${c.from ? `<small>${c.from.map(esc).join(' + ')}</small>` : c.to ? `<small>Leads to ${esc(c.to)}</small>` : ''}${c.of > 1 ? `<em class="pips" aria-label="level ${c.level + 1} of ${c.of}">${'●'.repeat(c.level + 1)}${'○'.repeat(c.of - c.level - 1)}</em>` : ''}</button>`).join('')}</div></div></section>`;
  },
  a_pick(fresh) { if (fresh) this.born = performance.now(); },
  // A thumb that was still firing does not choose.
  x_take(d) { if (performance.now() - this.born > 350) this.emit('take', d.v); },

  // --- after it --------------------------------------------------------------------------------------------------------------------
  p_arcadeend(d) {
    const D = d.day, B = d.beat, won = B && d.score > B.score, more = d.top - d.score, said = B ? won ? `You beat ${num(B.score)}. Send yours back.` : `${num(B.score - d.score + 1)} more points and you would have beaten ${num(B.score)}.` : D ? D.best ? D.top ? 'Your best try today.' : 'Your first try today. Fly it again as often as you like.' : `${num(D.top - d.score)} points short of your best try today.` : d.place === 0 ? d.top ? `Your best flight, ${num(-more)} points more than before.` : 'The first flight on your list.' : more > 0 ? `${num(more)} points short of your best.` : '';
    const paid = d.money + (D?.bonus || 0) + d.orders.reduce((n, o) => n + o.pay, 0);
    return `<section class="mid" aria-labelledby="h">${card(`<h1 id="h"${B ? won ? ' class="new"' : '' : !D && d.place === 0 || D?.best && D.top ? ' class="new"' : ''}><span class="run">${num(d.score)}</span> points</h1><p>${said}${D?.bonus ? ` ${D.streak > 1 ? `Day ${D.streak} in a row` : 'Daily flight'}: ${num(D.bonus)} credits.` : ''}${d.why ? ` ${esc(d.why)}` : ''}</p>
      <div class="body"><dl class="two">${line('Wave', d.wave)}${line('Shot down', num(d.kills))}${line('Longest chain', `×${d.combo}`)}${line('On target', Math.round(d.accuracy * 100) + '%')}${line('In the air', clock(d.time))}${line('Credits earned', num(paid))}${(d.paints || []).map(p => line('New paint', PAINT[p].name)).join('')}${goal()}</dl>${this.kit(d.cards)}<h2>Orders</h2>${list(d.list)}</div>
      <div class="acts"><button type="button" class="go" data-act="restart" data-first>Fly again</button><button type="button" class="alt" data-act="share">Share</button>${stories() ? '<button type="button" class="alt" data-act="story">Add to story</button>' : ''}<button type="button" class="alt" data-act="jets" data-v="arcade">Hangar</button><button type="button" class="alt" data-act="quit">Title</button></div>`, 'wide')}</section>`;
  },
  // The score counts up, as on the old machines.
  a_arcadeend(fresh) {
    const e = this.page.querySelector('.run'), n = this.data.score; if (!fresh || !n || store.settings.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches) return; const t0 = performance.now(); let beep = 0;
    const step = t => { if (!e.isConnected) return; const k = Math.min(1, Math.max(0, (t - t0) / 1100)); e.textContent = num(n * (1 - (1 - k) ** 3)); if (t > beep && k < .85) { beep = t + 90; this.beep('ui', .25); } if (k < 1) requestAnimationFrame(step); else if (this.page.querySelector('.new')) this.beep('medal'); }; step(t0); requestAnimationFrame(step);
  },
  // What the jet carries by now, one small picture each, what has been merged in orange.
  kit(got) { const L = Object.entries(got || {}).filter(([id, n]) => n && CARD[id] && ICON[id]).sort(([a], [b]) => !!CARD[b].of - !!CARD[a].of); return L.length ? `<ul class="kit" aria-label="Upgrades">${L.map(([id, n]) => `<li${CARD[id].of ? ' class="merged"' : ''} title="${esc(CARD[id].name)}"><svg viewBox="0 0 24 24" role="img" aria-label="${esc(CARD[id].name)}${n > 1 ? `, level ${n}` : ''}"><path d="${ICON[id]}"/></svg>${n > 1 ? `<b aria-hidden="true">${n}</b>` : ''}</li>`).join('')}</ul>` : ''; },
  x_share() { this.emit('share', this.data); }, x_story() { this.emit('story', this.data); },
});
