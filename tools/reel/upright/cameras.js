// Upright 9:16 cameras. Join them behind the normal shots: cat ../shots.js cameras.js > shots-up.js, then film with that file.
Object.assign(SHOTS.opera, { path: [[1000, 105, 180], [720, 80, 170], [480, 58, 125], [270, 44, 15], [70, 36, -125], [-150, 31, -275], [-388, 27, -412], [-700, 30, -520]],
  cam: (t, { P, F, L, back }) => { const k = E(.5, 2.1, t), j = E(1.1, 2.5, t), h = P.clone().sub(back(0, 0, 1)), Y = new F.V3(0, 1, 0), a = M(90, 9, k) * Math.PI / 180, d = M(M(80, 64, E(0, 1.2, t)), M(50, 44, E(3, 5.2, t)), k), pos = P.clone().addScaledVector(h, -Math.cos(a) * d).addScaledVector(Y, Math.sin(a) * d).add(P.clone().sub(back(M(-4, 4, E(2.2, 3.6, t)) * k, 0, 0)).multiplyScalar(-1)), w = E(2.3, 3.7, t), far = back(M(-10, 2, w), 13, -90), at = P.clone().lerp(far, j); return { pos, at, fov: M(40, 48, k), up: h.clone().multiplyScalar(Math.sin(a)).addScaledVector(Y, Math.cos(a)).normalize() }; } });
Object.assign(SHOTS.bridge, { t0: 1.55, cam: (t, { P, L, F }) => ({ pos: L([-585, 7, -462]), at: P.clone().lerp(L([-330, 62, -395]), M(.8, .25, E(.5, 1.8, t))), fov: 58 }) });
SHOTS.gate.cam = (t, { back }) => ({ pos: back(M(-5, 4, E(0, 3.6, t)), 7, 42), at: back(M(3, 0, t / 3.8), M(16, 10, t / 3.8), -90), fov: M(46, 54, E(2, 3.6, t)) });
SHOTS.empire.cam = (t, { back }) => ({ pos: back(M(-5, -2, t / 3.4), 8, 44), at: back(M(3, 1, t / 3.4), 11, -90), fov: 48 });
SHOTS.nova.cam = (t, { back, F }) => ({ pos: back(M(-3, 3, F.R / 3.2), 6, 40), at: back(-1, 15, -90), fov: 54 });
SHOTS.liberty.cam = (t, { P, L }) => ({ pos: L([M(-4862, -4838, t / 3.6), 38, M(4803, 4778, t / 3.6)]), at: L([-4590, 76, 4522]).lerp(P, .05), fov: M(25, 22, E(0, 3.6, t)) });
SHOTS.gate.cam = (t, { back }) => ({ pos: back(M(-5, 4, E(0, 3.6, t)), 7, 44), at: back(M(3, 0, t / 3.8), M(24, 13, t / 3.8), -90), fov: M(52, 56, E(2, 3.6, t)) });
SHOTS.bridge.t0 = 1.45;
SHOTS.liberty.cam = (t, { P, L }) => ({ pos: L([M(-4862, -4838, t / 3.6), 38, M(4803, 4778, t / 3.6)]), at: L([-4579, 76, 4533]).lerp(P, .05), fov: M(25, 22, E(0, 3.6, t)) });
