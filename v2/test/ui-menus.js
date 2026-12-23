// Opens one menu page with made-up data, for test/ui.html?menu=<name>&level=<n>&unlocked=<n>&tab=<name>&lose=1&device=pad
import { store } from '../src/ui/store.js'; import { Input } from '../src/ui/input.js';
const lost = { win: false, score: 12800, kills: 7, time: 214, cause: 'A missile from below, two seconds after the flares ran out.' }, won = { win: true, score: 48250, time: 512, kills: 14, accuracy: .37, medals: ['clear', 'untouched', 'bridge'], integrity: .87 };
const DATA = {
  loading: { progress: .62, text: 'Growing clouds' }, pause: { objective: { title: 'Clear the harbour', done: 2, total: 6 } }, photo: { fov: 48 }, error: {},
  hangar: { options: [{ id: 'burner', name: 'Hotter afterburner', text: 'A fifth more thrust, and the fuel to feed it.' }, { id: 'rack', name: 'Two more missiles', text: 'An extra rack under each wing.' }, { id: 'shield', name: 'Stronger shield', text: 'Takes a third more damage and comes back sooner.' }] },
};
export default async function (Menu, g) {
  store.progress = { unlocked: +(g('unlocked') || 0), best: { 0: 48250, 1: 61900 }, medals: {}, upgrades: [], cities: Object.fromEntries(Object.entries({ sydney: .93, melbourne: .52, sanfrancisco: .81, newyork: .2 }).slice(0, +(g('unlocked') || 0))) }; store.save = () => {};
  const input = window.input = new Input(document.getElementById('hud')), menu = window.menu = new Menu({ root: document.getElementById('ui'), input }), n = g('menu'); if (g('device')) input.s.device = g('device'); if (g('tab')) menu.tab = g('tab'); await menu.ready;
  window.log = []; if (g('int')) won.integrity = +g('int'); for (const e of ['start', 'resume', 'restart', 'quit', 'next', 'upgrade', 'setting', 'photo', 'openphoto', 'savephoto', 'closephoto']) menu.on(e, a => log.push([e, a?.key ?? a?.level ?? a?.id ?? null, a?.value ?? null]));
  menu.show(n, { level: +(g('level') || g('unlocked') || 0), ...(n === 'debrief' ? g('lose') ? lost : won : DATA[n]) }); return menu;
}
