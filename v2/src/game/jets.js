// The hangar's data: one plain record per jet. Nothing here runs per frame.
//
//   const l = loadout('wagtail', { engine: 1, gun: 0, missiles: 2, blaster: 0, frame: 1 })   resolved numbers, levels applied
//   l.spec      whole set for flight.js: SPECS.sb3d with this jet's `flight` laid over it
//   l.gun       { type, over, ammo, muzzle, kick, mount }     new Gun(l.gun.type, l.gun.over); mount: rad it can turn off the nose to follow the ring
//   l.arms      { dart: {...MISSILES.dart, n}, lance: {...} }    what weapons.launch should use for this aircraft; n rounds carried, salvo at once
//   l.blaster   { bolt damage, n bolts at once, wait s, heat per shot, lance power, charge s, arcs }
//   l.hp, l.shield, l.regen, l.armour (share of a hit that gets through), l.flares, l.nova (how fast the drive fills)
//   l.sensors   { range m, lock (time to lock, 1 as today), sig (how far away they see and lock you, 1 as today) }
//
// `flight` fields beyond SPECS: bleed (drag of pulling hard, 1 as today), spool (engine response time, 1 as today),
// corner m/s (speed the flight computer protects in a turn), dash (true: the shock-wave dash works over land too).
import { SPECS } from './flight.js';
import { GUNS, MISSILES } from './weapons.js';

export const JETS = [
  { id: 'sb3d', name: 'SB-3D', role: 'All-rounder', cost: 0, model: 'sb3d', cockpit: 'cockpit', size: [19, 13.1, 5], colour: '#8fb4d8',
    line: 'Does everything well and nothing badly. The one that saved Sydney.',
    trait: { id: 'vector', name: 'Vectored nozzles', text: 'Hold the brake in a turn and she swaps ends.' },
    flight: {}, hp: 100, shield: 60, regen: 1, armour: 1, flares: 14, nova: 1,
    gun: { type: 'gau', name: '25 mm rotary', over: {}, ammo: 1200, muzzle: [.75, .35, -5.5], kick: 1, mount: .087 },
    missiles: { dart: { n: 6 }, lance: { n: 4 } }, blaster: { bolt: 17, n: 2, wait: .13, heat: .085, lance: 1, charge: 1.15, arcs: false },
    sensors: { range: 14000, lock: 1, sig: 1 } },
  { id: 'wagtail', name: 'LF-2 Wagtail', role: 'Light dogfighter', cost: 4000, model: 'wagtail', nozzle: 0.45, cockpit: 'wagtail_pit', size: [14.2, 8.8, 4.2], colour: '#f2b84a',
    line: 'Named after the small bird that chases eagles. One engine, no weight, no manners.',
    trait: { id: 'cheek', name: 'Cheek', text: 'Near misses and low passes fill the Nova drive twice as fast.' },
    flight: { mass: 7300, fuel: 2900, S: 34, b: 8.8, c: 4.3, Ixx: 10500, Iyy: 60000, Izz: 69000, Ixz: -800, dry: 74e3, wet: 114e3, drag: 1, lift: 1.06, aLim: 29, gMax: 9.6, roll: 325, vec: 0, arm: 5, burnDry: 1.2, burnWet: 4.4, spool: .7, corner: 178 },
    hp: 72, shield: 48, regen: 1.5, armour: 1, flares: 16, nova: 1.15,
    gun: { type: 'gau', name: '20 mm rotary', over: { rate: 58, damage: 8, speed: 1090, spread: .002, heat: .0064 }, ammo: 1100, muzzle: [-.55, .3, -4.4], kick: .8, mount: .1 },
    missiles: { dart: { n: 6, g: 46, turn: 1.2e-3, lock: .42 }, lance: { n: 1 } }, blaster: { bolt: 12, n: 2, wait: .09, heat: .056, lance: .75, charge: .8, arcs: false },
    sensors: { range: 10000, lock: .85, sig: .8 } },
  { id: 'shearwater', name: 'DX-4 Shearwater', role: 'Delta canard', cost: 9000, model: 'shearwater', nozzle: 0.35, cockpit: 'shearwater_pit', size: [15.6, 10.9, 4.8], colour: '#4fc3c8',
    line: 'All wing. Nothing points its nose faster, and nothing pays for it so dearly in speed.',
    trait: { id: 'arcs', name: 'Forked lance', text: 'A charged lance jumps from target to target.' },
    flight: { mass: 10400, fuel: 4800, S: 58, b: 10.9, c: 6.4, Ixx: 21000, Iyy: 112000, Izz: 128000, Ixz: -1500, dry: 114e3, wet: 184e3, drag: .94, lift: 1.06, aLim: 31, gMax: 9.3, roll: 280, vec: 0, arm: 6, burnDry: 2, burnWet: 6.6, bleed: 1.3, corner: 187 },
    hp: 90, shield: 60, regen: 1.1, armour: 1, flares: 14, nova: 1.05,
    gun: { type: 'gau', name: '30 mm revolver', over: { rate: 28, damage: 17.5, speed: 1040, spread: .0019, heat: .0105 }, ammo: 620, muzzle: [.6, -.35, -4.6], kick: 1.2, mount: .087 },
    missiles: { dart: { n: 5 }, lance: { n: 4 } }, blaster: { bolt: 13, n: 3, wait: .14, heat: .088, lance: .95, charge: 1.05, arcs: true },
    sensors: { range: 13000, lock: .95, sig: .8 } },
  { id: 'ironbark', name: 'GX-10 Ironbark', role: 'Tank buster', cost: 12000, model: 'ironbark', nozzle: 0.46, cockpit: 'ironbark_pit', size: [16.6, 18.4, 4.9], colour: '#7f9a5b',
    line: 'A gun with wings bolted on. Slow, patient, turns on a coin, and very hard to kill.',
    trait: { id: 'hide', name: 'Titanium tub', text: 'Takes twice the punishment. The Thumper breaks ships and hives apart.' },
    flight: { mass: 13800, fuel: 4600, S: 72, b: 18.4, c: 4.1, Ixx: 96000, Iyy: 128000, Izz: 214000, Ixz: -3000, dry: 116e3, wet: 162e3, drag: 3.5, lift: 1.12, bleed: .72, aLim: 21, gMax: 7.3, roll: 150, vec: 0, arm: 5, burnDry: 1.7, burnWet: 4.2, spool: 1.2, corner: 137 },
    hp: 200, shield: 70, regen: .9, armour: .72, flares: 26, nova: .9,
    gun: { type: 'gau', name: '35 mm Thumper', over: { rate: 30, damage: 31, speed: 1010, spread: .0032, heat: .0098, big: 1.9, life: 2.3 }, ammo: 1150, muzzle: [0, -.75, -7.6], kick: 2.4, mount: .07 },
    missiles: { dart: { n: 3 }, lance: { n: 6, damage: 290, blast: 34, boost: 170, range: 9000, name: 'Maul' } }, blaster: { bolt: 27, n: 2, wait: .24, heat: .1, lance: 1.35, charge: 1.45, arcs: false },
    sensors: { range: 9000, lock: 1.2, sig: 1.1 } },
  { id: 'southerly', name: 'HX-7 Southerly', role: 'Heavy interceptor', cost: 16000, model: 'southerly', nozzle: 0.54, cockpit: 'southerly_pit', size: [21.8, 13.6, 5.6], colour: '#e2683c',
    line: 'Two enormous engines and a radar. When the wind changes in Sydney, this is what it feels like.',
    trait: { id: 'dash', name: 'Dash', text: 'Rides its own shock wave over land too. Long missiles leave in pairs, at two targets.' },
    flight: { mass: 20800, fuel: 11500, S: 63, b: 13.6, c: 6, Ixx: 47000, Iyy: 292000, Izz: 330000, Ixz: -3400, dry: 236e3, wet: 408e3, drag: 1.02, lift: .95, aLim: 23, gMax: 8.2, roll: 185, vec: 0, arm: 8, burnDry: 4.4, burnWet: 16, spool: 1.1, corner: 220, dash: true },
    hp: 115, shield: 60, regen: .9, armour: 1, flares: 14, nova: .9,
    gun: { type: 'gau', name: '25 mm twin', over: { rate: 34, damage: 11.5, heat: .0088 }, ammo: 700, muzzle: [.9, .2, -6.4], kick: .9, mount: .075 },
    missiles: { dart: { n: 4 }, lance: { n: 10, range: 21000, boost: 235, salvo: 2 } }, blaster: { bolt: 20, n: 2, wait: .17, heat: .1, lance: 1.15, charge: 1.2, arcs: false },
    sensors: { range: 24000, lock: .75, sig: 1.35 } },
  { id: 'umbra', name: 'NX-5 Umbra', role: 'Stealth multirole', cost: 24000, model: 'umbra', nozzle: 0.34, cockpit: 'umbra_pit', size: [16.8, 12.8, 4], colour: '#9a86e0',
    line: 'They will know you were there. Afterwards.',
    trait: { id: 'quiet', name: 'Quiet', text: 'They see you at a third of the distance, until you fire. The first shot from the dark hits twice as hard.' },
    flight: { mass: 14600, fuel: 8000, S: 66, b: 12.8, c: 6.2, Ixx: 30000, Iyy: 152000, Izz: 178000, Ixz: -1700, dry: 168e3, wet: 246e3, drag: .95, lift: 1, aLim: 26, gMax: 8.5, roll: 220, vec: 12, arm: 6, burnDry: 2.9, burnWet: 9.4, corner: 190 },
    hp: 88, shield: 66, regen: 1.1, armour: 1, flares: 10, nova: 1,
    gun: { type: 'gau', name: '25 mm, behind a door', over: { rate: 44, damage: 10 }, ammo: 640, muzzle: [.7, .3, -4.8], kick: .9, mount: .083 },
    missiles: { dart: { n: 3 }, lance: { n: 7, lock: .9 } }, blaster: { bolt: 16, n: 2, wait: .13, heat: .082, lance: 1.4, charge: 1, arcs: false },
    sensors: { range: 18000, lock: .7, sig: .33 } },
];
export const JET = Object.fromEntries(JETS.map(j => [j.id, j]));

// Five tracks, three levels each. Prices are the same share of every jet's worth, so a cheap jet is cheap to finish.
export const TRACKS = [
  { id: 'engine', name: 'Engine', icon: 'engine', text: ['More push, quicker roll', 'More push, hotter burner', 'Everything she has'] },
  { id: 'gun', name: 'Gun', icon: 'gun', text: ['Harder rounds', 'Harder still, runs cooler', 'One good burst'] },
  { id: 'missiles', name: 'Missiles', icon: 'missile', text: ['One more on each rail, faster lock', 'Two more, faster lock', 'Three more, faster lock'] },
  { id: 'blaster', name: 'Blaster', icon: 'nova', text: ['Brighter bolts', 'Brighter, cooler, charges sooner', 'The lance goes through anything'] },
  { id: 'frame', name: 'Airframe', icon: 'shield', text: ['Tougher skin, deeper shield', 'Tougher again, shield returns sooner', 'She brings you home'] },
];
export const LEVELS = 3;
export const levelCost = (jet, n) => Math.round([900, 2400, 5400][n] * (1 + (jet.cost || 6000) / 16000) / 50) * 50;

const K = [0, 1, 2, 3], lv = (L, k) => K[Math.max(0, Math.min(LEVELS, L?.[k] | 0))];
export function loadout(id = 'sb3d', levels = null) {
  const j = JET[id] || JET.sb3d, e = lv(levels, 'engine'), g = lv(levels, 'gun'), m = lv(levels, 'missiles'), b = lv(levels, 'blaster'), a = lv(levels, 'frame');
  const spec = { bleed: 1, spool: 1, corner: 195, dash: false, ...SPECS.sb3d, ...j.flight }; spec.dry *= 1 + .05 * e; spec.wet *= 1 + .06 * e; spec.roll += .05 * spec.roll * e;
  const G = { ...GUNS[j.gun.type], ...j.gun.over }, over = { ...j.gun.over, damage: G.damage * (1 + .15 * g), heat: G.heat * (1 - .08 * g) }, arms = {};
  for (const k in j.missiles) { const q = j.missiles[k], M = { salvo: 1, ...MISSILES[k], ...q }; M.n = q.n ? q.n + m : 0; M.lock *= j.sensors.lock * (1 - .1 * m); arms[k] = M; }
  const B = { ...j.blaster }; B.bolt *= 1 + .15 * b; B.lance *= 1 + .18 * b; B.heat *= 1 - .08 * b; B.charge *= 1 - .08 * b;
  return { id: j.id, jet: j, name: j.name, trait: j.trait.id, spec, gun: { ...j.gun, over }, arms, blaster: B, hp: j.hp * (1 + .15 * a), shield: j.shield * (1 + .2 * a), regen: j.regen * (1 + .15 * a), armour: j.armour, flares: j.flares + a * 2, nova: j.nova, sensors: { ...j.sensors } };
}
