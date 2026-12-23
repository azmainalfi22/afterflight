// The name. Its first letter is the jet: a flying wing seen from above, climbing away with the afterburner lit.
// The letters are drawn, not set: 100 high, strokes 17 wide, and every cut has the sweep of the wing.
const L = {
  F: 'M0 0H66L59.8 17H17V42H56L49.8 59H17V100H0Z', T: 'M6.2 0H86L79.8 17H54.5V100H37.5V17H0Z', E: 'M0 0H68L61.8 17H17V41.5H58L51.8 58.5H17V83H68L61.8 100H0Z', R: 'M0 0H49a31.5 31.5 0 0 1 12.6 60.4L84 100H64.4L43.6 63H17V100H0ZM17 17V46H48a14.5 14.5 0 0 0 0-29Z',
  L: 'M0 0H17V83H62L55.8 100H0Z', I: 'M0 0H17V100H0Z', G: 'M89.5 16.9A51.5 51.5 0 1 0 101.5 50V46H57V62.5H81.6A34 34 0 1 1 76 28.1Z', H: 'M0 0H17V41.5H62V0H79V100H62V58.5H17V100H0Z',
};
const WING = 'M47.5 -9L95 100L72 88.5L47.5 45L23 88.5L0 100Z', BURN = 'M38.6 71Q47.5 58 56.4 71Q56.4 90 47.5 117Q38.6 90 38.6 71Z', CORE = 'M43 73.5Q47.5 67.5 52 73.5Q52 86 47.5 102Q43 86 43 73.5Z';
export const NAME = 'AFTERFLIGHT', LINE = 'The world is your battlefield';
export const badge = () => `<path class="wing" fill="#9fdcff" d="${WING}"/><g class="burn"><path fill="#ffa14d" d="${BURN}"/><path fill="#fff6e6" d="${CORE}"/></g>`;      // the jet alone, round 47.5, 50
const set = (w, at, y = 0) => [...w].map((c, i) => `<path transform="translate(${at[i]} ${y})" d="${L[c]}"/>`).join(''), svg = (n, box, d) => `<svg class="${n}" viewBox="${box}" aria-hidden="true"><g fill="#f2f8ff" fill-rule="evenodd">${d}</g>${badge()}</svg>`;
export const line = () => svg('oneline', '0 -10 958 128', set('FTERFLIGHT', [104, 181, 285, 371, 471, 552, 630, 663, 782, 872]));        // on one line, where there is width
export const mark = () => svg('twoline', '0 -10 481 236', set('FTER', [112, 190, 299, 390]) + set('FLIGHT', [4, 86, 162, 192, 308, 395], 124));      // on two, where there is height
