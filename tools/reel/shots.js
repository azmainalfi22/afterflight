const E = Film.ease, M = Film.mix;
window.SHOTS = {
  // the old picture, from straight above, then the camera falls in behind the jet: Opera House, and the bridge behind it
  opera: { city: 'sydney', near: 140, secs: 5.1724, v: 215, sun: [13, 40], bank: .7, tips: .1, path: [[980, 105, 5], [720, 80, 20], [480, 54, -10], [270, 40, -75], [70, 34, -170], [-150, 31, -295], [-388, 27, -412], [-700, 30, -520]],
    cam: (t, { P, F, back }) => { const k = E(.5, 2.35, t), j = E(1.25, 2.85, t), h = P.clone().sub(back(0, 0, 1)), Y = new F.V3(0, 1, 0), a = M(90, 8.5, k) * Math.PI / 180, d = M(M(80, 64, E(0, 1.2, t)), M(50, 40, E(3, 5.2, t)), k), side = P.clone().sub(back(1, 0, 0)).multiplyScalar(-M(9, 5, E(2.6, 5.2, t)) * k), pos = P.clone().addScaledVector(h, -Math.cos(a) * d).addScaledVector(Y, Math.sin(a) * d).add(side), at = P.clone().lerp(back(M(-14, 0, E(2.8, 5.2, t)), 8, -90), j); return { pos, at, fov: M(40, 36, k), up: h.clone().multiplyScalar(Math.sin(a)).addScaledVector(Y, Math.cos(a)).normalize() }; } },
  // low on the water behind the bridge: it comes through under the arch
  bridge: { city: 'sydney', secs: 2.0690, v: 255, path: [[250, 30, -300], [-120, 22, -360], [-388, 17, -414], [-640, 19, -474], [-1100, 70, -540]], t0: 1.62,
    cam: (t, { P, L, F }) => ({ pos: L([-662, 8, -484]), at: P.clone().lerp(L([-330, 50, -390]), M(.75, .1, E(.7, 1.9, t))), fov: 50 }) },
  melbourne: { city: 'melbourne', sky: 'after', secs: 3.1034, v: 260, bank: .7, path: [[1500, 95, -330], [1150, 88, -290], [800, 90, -240], [450, 105, -225], [150, 135, -215], [-200, 190, -170]], t0: .8,
    cam: (t, { back }) => ({ pos: back(M(9, -6, E(0, 3.3, t)), 8, 40), at: back(M(-4, 0, t / 3.3), 9, -90), fov: 42 }) },
  gate: { city: 'sanfrancisco', secs: 3.1034, v: 262, bank: .7, path: [[-4350, 80, -2060], [-4000, 52, -2010], [-3650, 38, -1960], [-3340, 34, -1920], [-3000, 60, -1920], [-2600, 125, -1960]], t0: .5,
    cam: (t, { back }) => ({ pos: back(M(-8, 6, E(0, 3.6, t)), 7, 40), at: back(M(6, 0, t / 3.8), M(16, 8, t / 3.8), -90), fov: M(44, 50, E(2, 3.6, t)) }) },
  pyramid: { city: 'sanfrancisco', secs: 2.0690, v: 225, bank: .6, path: [[2450, 178, -130], [2700, 172, 50], [2920, 174, 200], [3130, 182, 325], [3350, 200, 440], [3650, 245, 560]], t0: .8,
    cam: (t, { back }) => ({ pos: back(9, 7, 38), at: back(-7, 6, -90), fov: 42 }) },
  // over the camera, then round the statue, with Manhattan behind
  liberty: { city: 'newyork', sky: 'dusk', secs: 3.1034, v: 185, bank: 1, tips: .2, path: [[-5010, 40, 4950], [-4862, 53, 4806], [-4725, 60, 4690], [-4585, 72, 4605], [-4490, 92, 4490], [-4440, 118, 4330], [-4420, 150, 4120]], t0: .82,
    cam: (t, { P, L }) => ({ pos: L([M(-4862, -4838, t / 3.6), 38, M(4803, 4778, t / 3.6)]), at: L([-4590, 59, 4522]).lerp(P, .07), fov: M(20, 16.5, E(0, 3.6, t)) }) },
  brooklyn: { city: 'newyork', sky: 'dusk', secs: 2.0690, v: 128, bank: .5, tips: .15, path: [[-60, 120, 3440], [-235, 92, 3242], [-400, 74, 3055], [-598, 70, 2830], [-862, 88, 2530], [-1190, 150, 2150]], t0: 3.6,
    cam: (t, { P, L }) => ({ pos: L([M(-300, -312, t / 2.6), 58, M(3100, 3086, t / 2.6)]), at: L([-900, 98, 2400]).lerp(P, .12), fov: 48 }) },
  empire: { city: 'newyork', secs: 3.1034, v: 205, bank: .8, path: [[40, 335, -1050], [150, 326, -1400], [245, 326, -1800], [265, 340, -2120], [190, 380, -2500]], t0: .8,
    cam: (t, { back }) => ({ pos: back(M(-9, -4, t / 3.4), 8, 40), at: back(M(8, 3, t / 3.4), 9, -90), fov: 42 }) },
  end: { city: 'newyork', secs: 5.1724, v: 170, path: [[-3560, 34, 3930], [-3425, 42, 3765], [-3200, 60, 3480], [-2900, 95, 3080], [-2500, 170, 2560], [-2100, 280, 2000]], t0: .75,
    cam: (t, { P, L }) => ({ pos: L([M(-3432, -3412, t / 4), M(26, 32, t / 4), M(3768, 3745, t / 4)]), at: L([-2050, 430, 2060]), fov: 36 }) },
  // the Nova drive goes off among the drones over the harbour
  nova: { city: 'sydney', leg: 'sydney', phase: 0, secs: 3.1034, v: 330, bank: .5, sun: [13, 40], path: [[900, 120, 5], [640, 112, 10], [440, 106, -20], [240, 104, -80], [40, 108, -170], [-160, 116, -290], [-388, 150, -412], [-800, 220, -540]], t0: .8,
    setup: async (g, F) => { const o = F.o, s = g.campaign.data.s; for (const u of g.units) if (u.team === 1) u.gone = true; for (const [n, x, y, z] of [[9, 40, 150, -190], [9, -150, 190, -330], [8, -60, 235, -120], [9, -330, 170, -300], [8, 120, 120, -330]]) s.burst(n, x + o.x, y, z + o.z, Math.PI / 2, 26, 120); g.nova.fill = 1; F.went = false; }, step: (g, T, dt, F) => { if (!F.went && F.R > .25) { F.went = true; g.nova.fill = 1; g.nova.start(); } },
    cam: (t, { back, F }) => ({ pos: back(M(-8, 5, F.R / 3.2), 6, 36), at: back(-5, 13, -90), fov: 42 }) },
  // the fight as the pilot sees it: through the drones and under the bridge
  cockpit: { city: 'sydney', leg: 'sydney', phase: 0, secs: 3.1034, v: 262, hud: 1, view: 'cockpit', bank: .4, sun: [13, 40], buffet: .15, path: [[640, 60, -185], [400, 50, -240], [150, 40, -299], [-120, 31, -354], [-388, 27, -412], [-760, 34, -490]], t0: 1.03,
    setup: async (g, F) => { const o = F.o, s = g.campaign.data.s; for (const u of g.units) if (u.team === 1) u.gone = true; for (const [n, x, y, z] of [[6, 110, 46, -308], [7, -60, 44, -340], [8, -210, 48, -372], [8, -330, 66, -396]]) s.burst(n, x + o.x, y, z + o.z, Math.PI / 2, 11, 70); },
    step: (g, T) => { const N = g.nova; N.heat = 0; N.jam = false; if (T > .12 && T < 2.5 && N.wait <= 0) N.twin(); } },
};
