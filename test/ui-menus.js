// Opens one menu page with made-up data, for test/ui.html?menu=<name>&level=<n>&unlocked=<n>&tab=<name>&lose=1&device=pad
import { store } from '../src/ui/store.js'; import { Input } from '../src/ui/input.js'; import '../src/ui/hangar.js'; import '../src/ui/arcade.js'; import { orders } from '../src/game/orders.js';
const lost = { win: false, score: 12800, kills: 7, time: 214, cause: 'A missile from below, two seconds after the flares ran out.' }, won = { win: true, score: 48250, time: 512, kills: 14, accuracy: .37, medals: ['clear', 'untouched', 'bridge'], integrity: .87 };
const TOWNS = [['sydney', 'Sydney', 82], ['melbourne', 'Melbourne', 41], ['sanfrancisco', 'San Francisco', 100], ['newyork', 'New York', 0]].map(([id, name, hp]) => ({ id, name, hp, lost: !hp, here: id === 'sydney' }));
export const DATA = {
  jets: { from: 'title' }, paint: { from: { from: 'title' } }, duel: { score: 48200, city: 'newyork', wave: 9, hard: 2 },
  worldmap: { mode: 'defend', cities: TOWNS, events: [{ x: -44000, z: 0, left: 74, city: 'sydney', kind: 'Raid', focus: true }], me: { x: 3000, z: 9000, h: 1 } }, roamend: { saved: 6, why: 'New York went dark.', cities: TOWNS, score: 23400, wave: 7, time: 812, kills: 41, accuracy: .31, money: 1250, lows: { low: 3 } },
  pick: { cards: [['rate', 'Faster gun'], ['shield', 'Shield'], ['magnet', 'Magnet']].map(([id, name]) => ({ id, name, text: 'Pulls everything that floats towards you, from further away.', level: 0, of: 3 })) },
  get arcadeend() { return { score: 48200, wave: 9, kills: 62, combo: 14, accuracy: .34, time: 655, money: 900, orders: [], list: orders(), cards: {}, top: 51000, place: 1, paints: ['tiger'], why: 'The third jet is gone.' }; },
  loading: { progress: .62, text: 'Growing clouds' }, pause: { objective: { title: 'Clear the harbour', done: 2, total: 6 } }, error: {},
  hangar: { options: [{ id: 'burner', name: 'Hotter afterburner', text: 'A fifth more thrust, and the fuel to feed it.' }, { id: 'rack', name: 'Two more missiles', text: 'An extra rack under each wing.' }, { id: 'shield', name: 'Stronger shield', text: 'Takes a third more damage and comes back sooner.' }] },
};
export default async function (Menu, g) {
  store.progress = { ...store.progress, unlocked: +(g('unlocked') || 0), best: { 0: 48250, 1: 61900 }, medals: {}, upgrades: [], cities: Object.fromEntries(Object.entries({ sydney: .93, melbourne: .52, sanfrancisco: .81, newyork: .2 }).slice(0, +(g('unlocked') || 0))) }; store.save = () => {};
  const input = window.input = new Input(document.getElementById('hud')), menu = window.menu = new Menu({ root: document.getElementById('ui'), input }), n = g('menu'); if (g('device')) input.s.device = g('device'); if (g('tab')) menu.tab = g('tab'); await menu.ready;
  window.log = []; if (g('int')) won.integrity = +g('int'); for (const e of ['start', 'resume', 'restart', 'quit', 'next', 'upgrade', 'setting']) menu.on(e, a => log.push([e, a?.key ?? a?.level ?? a?.id ?? null, a?.value ?? null]));
  menu.show(n, { level: +(g('level') || g('unlocked') || 0), ...(n === 'debrief' ? g('lose') ? lost : won : DATA[n]) }); return menu;
}
