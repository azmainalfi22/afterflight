// The name. NOVA and ASTRA share the A in the middle, so that one is the jet: a flying wing seen from above, climbing away from a star.
// The letters are drawn, not set: 100 high, strokes 17 wide, and every cut has the sweep of the wing.
const L = [                                                                                          // [where it starts, what it looks like]
  [0, 'M0 100V0H19L65 65V0H82V100H63L17 35V100Z'],                                                   // N
  [96, 'M50 -1.5A51.5 51.5 0 1 1 49.9 -1.5ZM50 16A34 34 0 1 0 50.1 16Z'],                            // O
  [204, 'M0 0H19.5L45.5 71L71.5 0H91L54.5 100H36.5Z'],                                               // V
  [399, 'M75 0L68.8 17H30a12.4 12.4 0 0 0 0 24.8H49a29.1 29.1 0 0 1 0 58.2H2L8.2 83H49a12.1 12.1 0 0 0 0-24.2H30A29.4 29.4 0 0 1 30 0Z'],   // S
  [486, 'M6.2 0H86L79.8 17H54.5V100H37.5V17H0Z'],                                                    // T
  [585, 'M0 0H49a31.5 31.5 0 0 1 12.6 60.4L84 100H64.4L43.6 63H17V100H0ZM17 17V46H48a14.5 14.5 0 0 0 0-29Z'],   // R
  [677, 'M36.5 0H54.5L91 100H71.5L45.5 29L19.5 100H0Z'],                                             // A
];
const WING = 'M344.5 -9L392 100L369 88.5L344.5 45L320 88.5L297 100Z', STAR = 'M344.5 58Q346.6 75.9 358.5 79Q346.6 82.1 344.5 108Q342.4 82.1 330.5 79Q342.4 75.9 344.5 58Z';
export const NAME = 'NOVASTRA', LINE = 'The world is your battlefield';
export const mark = (ink = '#f2f8ff', ice = '#9fdcff', star = '#ffffff') => `<svg viewBox="0 -10 768 120" aria-hidden="true"><g fill="${ink}" fill-rule="evenodd">${L.map(([x, d]) => `<path transform="translate(${x})" d="${d}"/>`).join('')}</g><path class="wing" fill="${ice}" d="${WING}"/><path class="star" fill="${star}" d="${STAR}"/></svg>`;
export const badge = (ice = '#9fdcff', star = '#ffffff') => `<path fill="${ice}" d="${WING}"/><path fill="${star}" d="${STAR}"/>`;      // the jet and its star alone, round 344.5, 50
