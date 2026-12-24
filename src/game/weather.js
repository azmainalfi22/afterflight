// A sky for every place. The game blends between them in flight.
// cloud: [base m, top m, coverage, extinction]   cloudShape: [weather tile, shape tile, detail tile, towering]
// fog: a bank of sea fog. [x, z of its edge in the world, direction it thins towards, strength]
// rain: how hard it rains under the thick clouds, for the few seconds that a spell lasts (see World.weather)   wet: water on the ground   dark: how heavy the cloud bases hang
// deck: how closed the sky overhead is, which takes the blue out of the light
export const WEATHER = {
  // Sydney, first light
  sydney: { sunEl: 7.5, sunAz: 72, haze: 1.35, hazeH: 1.1, cloud: [1500, 4200, .50, .042], cloudShape: [46000, 7600, 950, .5], cirrus: .6, sea: 7, wind: [8, 3], snow: 1750, look: { exposure: 1.5, sat: 1.24, contrast: 1.22, rays: .9 } },
  // The Spine, clear morning
  morning: { sunEl: 24, sunAz: 105, haze: .8, cloud: [1700, 4400, .46, .042], cloudShape: [48000, 7800, 960, .6], cirrus: .55, sea: 9, wind: [10, 3], snow: 1500, look: { exposure: 1.3, sat: 1.25, contrast: 1.28, rays: .5 } },
  // Melbourne, thunderstorm: a low sun shines in under the cloud deck
  melbourne: { sunEl: 7, sunAz: 300, haze: .4, hazeH: 1.2, cloud: [1000, 6000, .63, .05], cloudShape: [60000, 9000, 1050, .95], cloudShadow: .2, cirrus: 0, sea: 14, wind: [20, 9], snow: 1500, wet: 1, rain: .9, dark: .8, deck: .6, mist: .35e-5, foam: 1.2, night: .45, look: { exposure: 1.1, sat: 1.16, contrast: 1.42, rays: .6, tint: [1.06, 1, .92] } },
  // Melbourne, the storm moving off: gaps in the cloud, the last rain in the sun
  after: { sunEl: 9, sunAz: 298, haze: .5, hazeH: 1.2, cloud: [1200, 5800, .56, .046], cloudShape: [60000, 9000, 1050, .95], cloudShadow: .3, cirrus: .2, sea: 12, wind: [17, 8], snow: 1500, wet: .9, rain: .4, dark: .35, deck: .25, foam: 1.1, night: .3, look: { exposure: 1.35, sat: 1.18, contrast: 1.32, rays: .9, tint: [1.05, 1, .94] } },
  // The Spine, a squall that comes through and is gone again
  squall: { sunEl: 26, sunAz: 128, haze: .9, cloud: [1300, 5000, .66, .046], cloudShape: [48000, 7800, 960, .85], cloudShadow: .8, cirrus: .2, sea: 13, wind: [17, 7], snow: 1500, wet: .9, rain: .75, dark: .6, deck: .5, look: { exposure: 1.1, sat: 1.18, contrast: 1.34, rays: .7 } },
  // The Spine, storm clearing over snow
  clearing: { sunEl: 33, sunAz: 255, haze: .8, cloud: [1700, 5400, .49, .045], cloudShape: [54000, 8600, 1000, .9], cirrus: .5, sea: 12, wind: [14, 7], snow: 900, wet: .5, rain: .3, dark: .25, look: { exposure: 1.3, sat: 1.2, contrast: 1.28, rays: .7 } },
  // Sun and showers: big clouds with rain under them and blue sky between
  showers: { sunEl: 24, sunAz: 238, haze: .7, cloud: [1500, 5200, .50, .045], cloudShape: [38000, 7600, 960, .85], cloudShadow: .7, cirrus: .4, sea: 10, wind: [13, 6], snow: 1500, wet: .75, rain: .8, dark: .45, deck: .4, look: { exposure: 1.42, sat: 1.2, contrast: 1.26, rays: .9, tint: [1.04, 1, .95] } },
  // Golden hour without the fog, for any city.
  evening: { sunEl: 7.5, sunAz: 268, haze: 1.15, hazeH: 1, cloud: [1700, 4300, .46, .042], cloudShape: [46000, 7600, 950, .5], cirrus: .8, sea: 8, wind: [8, 3], snow: 1900, look: { exposure: 1.4, sat: 1.26, contrast: 1.2, rays: 1 } },
  // San Francisco, golden hour, fog through the Gate
  sanfrancisco: { sunEl: 7, sunAz: 262, haze: 1.2, hazeH: .9, cloud: [85, 200, .0, .05], cloudShape: [15000, 2300, 420, .55], fog: [38200, -2300, .15, 1], cirrus: .85, sea: 7, wind: [7, 1], snow: 2400, look: { exposure: 1.4, sat: 1.26, contrast: 1.2, rays: 1 } },
  // The Spine, dusk
  dusk: { sunEl: .6, sunAz: 285, haze: 1.7, hazeH: 1.3, cloud: [2700, 4300, .50, .032], cloudShape: [40000, 6800, 900, .3], cirrus: .75, sea: 7, wind: [6, 6], snow: 1050, night: .4, look: { exposure: 1.0, sat: 1.25, contrast: 1.22, rays: 1.1 } },
  // New York, last blue of the evening. It has just stopped raining
  newyork: { sunEl: -3.4, sunE: 44, sunAz: 292, haze: 1.1, hazeH: 1.1, cloud: [1500, 3400, .44, .036], cloudShape: [44000, 7000, 900, .4], cirrus: .5, sea: 7, wind: [6, 3], snow: 2400, wet: .85, night: 1, glow: .05, look: { exposure: 2.3, sat: 1.25, contrast: 1.26, rays: .3, bloom: .11, tint: [.78, .94, 1.28], ev: [.26, 60] } },
  // Above it all
  space: { sunEl: 4, sunAz: 80, haze: 1.0, cloud: [1800, 6500, .56, .034], cloudShape: [64000, 9500, 1100, .8], cirrus: .4, sea: 9, wind: [10, 3], snow: 1700, night: .5, look: { exposure: .8, sat: 1.15, contrast: 1.14, rays: .5, ev: [.12, 60] } },
};

// Building character. ground: red roofs, gardens, street brightness. walls: red roofs, brick share, warmth, lit windows at night.
export const TONE = {
  sydney: { ground: [.62, .85, .9], walls: [.45, .22, .5, .3] },
  melbourne: { ground: [.5, .75, .9], walls: [.35, .28, .5, .34] },
  sanfrancisco: { ground: [.12, .4, 1], walls: [.06, .08, .5, .35] },
  newyork: { ground: [.12, .35, 1.1], walls: [.05, .46, .5, .30] },
};
