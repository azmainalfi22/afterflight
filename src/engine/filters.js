// Filters: the last touch on the finished picture, as on a photo app, but on every frame while you fly.
// They cost a few sums for each dot and no extra pass, so every quality level has them.
//   bright    more light before the film sees it: the shadows gain, the sky keeps its colour
//   contrast  an S-curve: deeper darks, brighter lights     vibrance  colour for what has little of it, less for what is strong already
//   clarity   each place against its surroundings: towers, clouds and waves stand out from the haze
//   sharp     fine detail                                   black     what counts as black: takes the milky veil off
//   shade, shine  the tint of darks and lights              film      black and white, screen lines, grain       lens  how far colours part at the rim
export const FILTERS = [
  { id: 'vivid', name: 'Vivid', bright: 1.22, contrast: .30, vibrance: .55, clarity: .40, sharp: .6, black: .016, shade: [.97, 1, 1.05], shine: [1.02, 1.005, .985], film: [0, 0, .5], lens: .25 },
  { id: 'natural', name: 'Natural', bright: 1, contrast: 0, vibrance: 0, clarity: 0, sharp: .22, black: 0, shade: [1, 1, 1], shine: [1, 1, 1], film: [0, 0, 1], lens: 1 },
  { id: 'golden', name: 'Golden', bright: 1.18, contrast: .26, vibrance: .34, clarity: .24, sharp: .5, black: .01, shade: [1.02, .97, 1], shine: [1.10, 1.01, .86], film: [0, 0, .5], lens: .3 },
  { id: 'arctic', name: 'Arctic', bright: 1.2, contrast: .34, vibrance: .22, clarity: .34, sharp: .6, black: .016, shade: [.90, 1, 1.12], shine: [.97, 1.01, 1.05], film: [0, 0, .5], lens: .25 },
  { id: 'cinema', name: 'Cinema', bright: 1.16, contrast: .42, vibrance: .12, clarity: .26, sharp: .4, black: .014, shade: [.78, 1.02, 1.12], shine: [1.10, 1, .86], film: [0, 0, 1], lens: 1 },
  { id: 'noir', name: 'Black and white', bright: 1.25, contrast: .55, vibrance: 0, clarity: .42, sharp: .5, black: .03, shade: [1, 1, 1], shine: [1, 1, 1], film: [1, 0, 2.4], lens: 0 },
  { id: 'retro', name: 'Old arcade', bright: 1.2, contrast: .4, vibrance: .75, clarity: .30, sharp: .3, black: .02, shade: [1.04, .94, 1.12], shine: [1.03, 1, .96], film: [0, 1, 1], lens: 2 },
];
export const filterOf = id => FILTERS.find(f => f.id === id) || FILTERS[0], filterName = id => filterOf(id).name, filterAfter = id => FILTERS[(FILTERS.indexOf(filterOf(id)) + 1) % FILTERS.length].id;

// Goes into the last pass of engine.js. `near` is the blurred light around this dot (all levels of the bloom together, six times too bright).
export const FILTER_GLSL = /* glsl */`uniform vec4 uGrade; uniform vec3 uShade, uShine, uFilm;
      vec3 clear_(vec3 c, vec3 near){ const vec3 Y = vec3(.21, .72, .07); return uGrade.z > 0. ? c * pow(clamp((dot(c, Y) + .012) / (dot(near, Y) / 6. + .012), .45, 1.9), uGrade.z) : c; }
      vec3 grade(vec3 c){
        c = clamp((c - uGrade.w) / (1. - uGrade.w), 0., 1.); c = mix(c, c * c * (3. - 2. * c), uGrade.x); float l = dot(c, vec3(.3, .59, .11)), s = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
        c = mix(vec3(l), c, (1. + uGrade.y * (1. - s)) * (1. - uFilm.x)); c *= mix(uShade, uShine, smoothstep(.05, .85, l));
        if (uFilm.y > 0.){ float y = gl_FragCoord.y / max(2., floor(uRes.y / 270.)); c = floor(c * 20. + .5 + (hash12(floor(gl_FragCoord.xy * .5)) - .5) * .5) / 20.; c *= .86 + .22 * smoothstep(.15, .55, abs(fract(y * .5) - .5) * 2.); }
        return c; }
`;
