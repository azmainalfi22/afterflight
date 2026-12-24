// Real places, in local city metres (x east, z south), for free roam: what gets attacked, what is worth a low pass,
// the bridges to fly under and one ring race per city. Plain numbers, so the game, the map and the tests share them.
// site: [id, name, x, z, height of the thing itself, what suits it]   kinds: g ground launchers, w open water close by, n night light worth stealing
export const SITES = {
  sydney: [['opera', 'the Opera House', 28, 89, 65, 'w'], ['bridge', 'the Harbour Bridge', -388, -412, 70, 'w'], ['tower', 'Sydney Tower', -564, 1609, 290, 'n'], ['anzac', 'the Anzac Bridge', -2709, 1470, 60, 'w'], ['airport', 'the airport', -3494, 10035, 20, 'g'], ['bondi', 'Bondi Beach', 5704, 3953, 18, 'g'], ['scg', 'the Cricket Ground', 897, 3975, 45, 'g'], ['central', 'Central Station', -740, 3028, 50, 'gn'], ['darling', 'Darling Harbour', -1479, 1915, 60, 'n']],
  melbourne: [['flinders', 'Flinders Street', 273, -412, 60, 'n'], ['mcg', 'the MCG', 1706, -225, 50, 'g'], ['eureka', 'the Eureka Tower', 44, -50, 300, 'n'], ['docklands', 'the Docklands', -1451, -612, 60, 'w'], ['bolte', 'the Bolte Bridge', -2760, -420, 90, 'w'], ['shrine', 'the Shrine', 827, 946, 40, 'g'], ['stkilda', 'St Kilda', 1108, 5111, 20, 'wg'], ['port', 'the port', -4748, 2227, 40, 'wg'], ['exhibition', 'the Exhibition Building', 677, -1926, 60, 'g']],
  sanfrancisco: [['goldengate', 'the Golden Gate', -3390, -2305, 78, 'w'], ['alcatraz', 'Alcatraz', 1495, -3229, 50, 'wg'], ['transamerica', 'the Pyramid', 3273, 316, 250, 'n'], ['salesforce', 'the Salesforce Tower', 3791, 918, 310, 'n'], ['baybridge', 'the Bay Bridge', 5466, -21, 70, 'w'], ['pier39', 'Pier 39', 2656, -1191, 20, 'w'], ['ballpark', 'the ballpark', 4460, 2159, 45, 'wg'], ['sutro', 'Sutro Tower', -1130, 4758, 290, 'g'], ['palace', 'the Palace of Fine Arts', -739, -545, 45, 'g']],
  newyork: [['timessq', 'Times Square', 380, -3118, 200, 'n'], ['empire', 'the Empire State Building', 366, -2053, 380, 'n'], ['brooklyn', 'the Brooklyn Bridge', -582, 2660, 80, 'w'], ['liberty', 'the Statue of Liberty', -4597, 4535, 90, 'w'], ['park', 'Central Park', 1333, -4588, 25, 'g'], ['wtc', 'One World Trade', -1972, 1921, 500, 'n'], ['yankee', 'the Bronx stadium', 5382, -11096, 40, 'g'], ['un', 'the United Nations', 1856, -2104, 150, 'nw'], ['governors', 'Governors Island', -2261, 4507, 20, 'wg']],
};
// Open water for ships: a slow back-and-forth line, chosen by the site nearest to it.
export const WATER = {
  sydney: [[[2100, -700], [3400, -900]], [[-1300, -700], [-1650, -480]], [[4600, -2200], [5450, -2080]]],
  melbourne: [[[-1200, 5600], [600, 6800]], [[-4700, 5300], [-3800, 5600]]],
  sanfrancisco: [[[-900, -4300], [2600, -5000]], [[3600, -6400], [8000, -6600]], [[6300, 1500], [7300, 3400]]],
  newyork: [[[-3300, 3300], [-3500, 5600]], [[-2900, 100], [-2300, -2300]], [[-4800, 6600], [-3600, 7600]]],
};
// Bridges to fly under: deck line a to b, height of the deck's lower edge.
export const BRIDGES = {
  sydney: [{ name: 'Harbour Bridge', a: [-508, -111], b: [-268, -712], top: 50 }],
  melbourne: [],          // the Bolte Bridge leaves no more than 24 m over the water, with houses in front: no jet fits under it
  sanfrancisco: [{ name: 'Golden Gate', a: [-3299, -1403], b: [-3483, -3207], top: 66 }, { name: 'Bay Bridge', a: [4600, 1000], b: [6400, -1127], top: 52 }],
  newyork: [{ name: 'Brooklyn Bridge', a: [-763, 2476], b: [-396, 2849], top: 40 }, { name: 'Manhattan Bridge', a: [-167, 2250], b: [100, 2890], top: 40 }, { name: 'Williamsburg Bridge', a: [1112, 1671], b: [1901, 1986], top: 40 }],
};
// Ring races: [x, z, metres above whatever stands there]. The first ring starts the clock.
export const RACES = {
  sydney: { name: 'Harbour run', par: 58, rings: [[3300, -900, 70], [2000, -420, 55], [900, -330, 45], [150, -420, 40], [-388, -412, 26, 1], [-1350, -640, 60], [-2350, -180, 80], [-2750, 850, 90], [-2050, 1850, 120], [-750, 2300, 190], [450, 1800, 150], [1050, 700, 90], [1450, -350, 60]] },
  melbourne: { name: 'Yarra slalom', par: 58, rings: [[3400, 500, 90], [2300, 260, 80], [1400, 300, 80], [450, -60, 140], [-650, -300, 190], [-1600, -120, 120], [-2600, -60, 90], [-3500, -400, 110], [-3750, -1400, 110], [-2900, -2200, 110], [-1100, -2150, 120], [350, -1800, 150], [1450, -1150, 120]] },
  sanfrancisco: { name: 'Gate to bay', par: 76, rings: [[-6200, -2500, 270], [-4600, -2400, 140], [-3390, -2305, 34, 1], [-1900, -2300, 45], [-300, -2650, 50], [1200, -2850, 95], [2500, -2100, 70], [3800, -1300, 60], [4900, -400, 100], [5500, 900, 60], [5000, 2200, 110], [3800, 2550, 110], [2850, 1750, 130], [2900, 450, 190]] },
  newyork: { name: 'Two rivers', par: 78, rings: [[-3500, 4500, 80], [-2650, 3700, 60], [-1650, 3250, 50], [-582, 2660, 26, 1], [300, 2200, 100], [1300, 1200, 60], [1950, 0, 60], [2250, -1300, 70], [2300, -2800, 110], [1700, -4000, 170], [200, -4850, 170], [-1050, -4100, 110], [-1500, -2600, 80], [-1700, -900, 80]] },
};
export const NAMES = { sydney: 'Sydney', melbourne: 'Melbourne', sanfrancisco: 'San Francisco', newyork: 'New York' };
export const CITIES = ['sydney', 'melbourne', 'sanfrancisco', 'newyork'];
