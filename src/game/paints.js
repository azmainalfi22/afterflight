// Paint for the jets. It lies over the skin that was baked for a jet, so seams, rivets and dirt stay; nothing is downloaded for it.
// kind: 1 splinters, 2 bands from nose to tail, 3 stripes, 4 plain with lines of light, 5 plain, 6 glowing cracks.  a, b, c: its colours.
// metal, rough: how it shines. glow: how bright the lines are. cost in credits, or feat: what has to be flown for it.
export const PAINTS = [
  { id: 'works', name: 'As built', cost: 0 },
  { id: 'harbour', name: 'Harbour', kind: 1, a: 0x0f2747, b: 0x7fb4d6, c: 0x31597f, metal: .1, rough: .5, cost: 1500 },
  { id: 'arctic', name: 'Arctic', kind: 1, a: 0xe4ebf0, b: 0x8d9ba8, c: 0xb9c6d0, metal: .05, rough: .5, cost: 1500 },
  { id: 'afterglow', name: 'Afterglow', kind: 2, a: 0x14264a, b: 0xff8a2c, c: 0xc4325a, metal: .15, rough: .38, cost: 2500 },
  { id: 'tiger', name: 'Tiger', kind: 3, a: 0xf08a1c, b: 0x14100e, c: 0xf6e7cf, metal: .05, rough: .45, cost: 4000 },
  { id: 'night', name: 'Night shift', kind: 4, a: 0x0b0e13, b: 0x0b0e13, c: 0x6fd0ff, metal: .2, rough: .42, glow: 5, cost: 6000 },
  { id: 'mirror', name: 'Mirror', kind: 5, a: 0xf4f7fa, b: 0xf4f7fa, c: 0xffffff, metal: .72, rough: .12, cost: 9000 },
  { id: 'airshow', name: 'Air show', kind: 2, a: 0x12357a, b: 0xf4f6f8, c: 0xd0182c, metal: .1, rough: .3, feat: 'Hit all 40 in a bonus round' },
  { id: 'serpent', name: 'Serpent', kind: 6, a: 0x100d0e, b: 0x241a19, c: 0xff3a10, metal: .45, rough: .38, glow: 4, feat: 'Beat the serpent in the arcade' },
  { id: 'gold', name: 'Gold', kind: 5, a: 0xffa61c, b: 0xffa61c, c: 0xffffff, metal: .5, rough: .22, feat: 'Reach wave 15 in the arcade' },
];
export const PAINT = Object.fromEntries(PAINTS.map(p => [p.id, p]));
/** The paint a jet wears today. */
export const worn = (hangar, jet) => PAINT[hangar.on?.[jet]] || PAINTS[0];
