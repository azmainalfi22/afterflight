// Five skies. Each mission has its own light, air, cloud and sea.
// cloud: [base m, top m, coverage, extinction]   cloudShape: [weather tile, shape tile, detail tile, towering]
export const WEATHER = {
  dawn: { sunEl: 7.5, sunAz: 62, haze: 1.5, hazeH: 1.1, cloud: [1500, 4200, .56, .042], cloudShape: [46000, 7600, 950, .5], cirrus: .6, sea: 8, wind: [8, 3], snow: 1750, look: { exposure: 1.25, sat: 1.25, contrast: 1.26, rays: .9 } },
  noon: { sunEl: 52, sunAz: 130, haze: .7, cloud: [1300, 5000, .54, .045], cloudShape: [52000, 8200, 1000, .9], cirrus: .45, sea: 11, wind: [10, -4], snow: 1900, look: { exposure: 1.45, sat: 1.28, contrast: 1.30, rays: .3 } },
  storm: { sunEl: 24, sunAz: 205, haze: 1.5, hazeH: 1.6, cloud: [900, 6200, .80, .046], cloudShape: [60000, 9000, 1050, .95], cirrus: 0, sea: 17, wind: [22, 9], snow: 1500, wet: 1, rain: .8, mist: .9e-5, foam: 1.3, look: { exposure: .85, sat: .95, contrast: 1.3, rays: .2 } },
  dusk: { sunEl: 1.6, sunAz: 288, haze: 1.9, hazeH: 1.3, cloud: [2700, 4300, .52, .030], cloudShape: [40000, 6800, 900, .3], cirrus: .75, sea: 7, wind: [6, 6], snow: 1050, look: { exposure: 1.1, sat: 1.25, contrast: 1.24, rays: 1.1 } },
  space: { sunEl: 11, sunAz: 40, haze: 1.0, cloud: [1800, 6500, .56, .034], cloudShape: [64000, 9500, 1100, .8], cirrus: .4, sea: 9, wind: [10, 3], snow: 1700, look: { exposure: .8, sat: 1.15, contrast: 1.14, rays: .5 } },
};
