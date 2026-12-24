// What arcade adds to the glass: the score in the middle at the top, the jets that are left, what a pick-up still gives,
// the name of each wave, points where they were made, and the names of things to pick up. Drawn by hud.js with its own letters.
//   arcade(hud, state, dt)     once a picture, when state.arcade is there
const { min, max, round, abs } = Math, WHITE = [240, 246, 246], ICE = [159, 220, 255], SUN = [255, 178, 92], FOE = [255, 128, 100];
const KIND = { double: SUN, rapid: ICE, shock: [208, 176, 255], nova: ICE, missiles: SUN, repair: [150, 240, 170], life: WHITE }, WING = 'M0 -8.5L7.6 8L0 4.2L-7.6 8Z';
const css = c => `rgb(${c})`, num = n => round(n).toLocaleString('en'), ease = t => 1 - (1 - t) ** 3; let wing;
// The same letters larger or smaller for a moment, without drawing them anew.
const big = (h, str, size, x, y, k, col, a) => { const c = h.c; c.save(); c.translate(x, y); c.scale(k, k); h.label(str, size, 0, 0, 0, col, true, a); c.restore(); };

export function arcade(h, s, dt) {
  const A = s.arcade, { c, W, H } = h, small = h.phone, K = h.k, Q = h.quickS ||= { id: -1, t: 9, shown: 0, hit: 0, best: '', bestN: -1 }; if (A.score < Q.shown) Q.shown = A.score;
  // The number runs after the points and jumps a little when many come in at once.
  const gap = A.score - Q.shown; if (gap > 900) Q.hit = 1; Q.shown = gap < 2 ? A.score : Q.shown + gap * min(1, dt * 9); Q.hit = max(0, Q.hit - dt * 3.2); const size = small ? 25 : 30 * K, pop = h.calm ? 0 : Q.hit * .16, X = small ? W / 2 : W - h.sr - 26 * K, y = small ? 24 : 26 * K + size * .5;
  if (!A.over) {
    c.save(); c.translate(X, y); c.scale(1 + pop, 1 + pop); h.int(h.sheet(size, A.beaten ? SUN : WHITE), Q.shown, 0, 0, small ? 0 : 1, 1, true); c.restore();
    const line = A.beaten ? A.goal ? 'You beat it' : 'New best' : A.best > A.score ? (A.goal ? 'To beat ' : 'Best ') + num(A.best) : ''; if (line) h.label(line, small ? 11.5 : 13 * K, X, y + size * .82, small ? 0 : 1, A.beaten ? SUN : WHITE, A.beaten, .85);
    // Jets in reserve, then whatever runs out by itself.
    const x = h.sl + (small ? 18 : 26 * K + 8), z = small ? 1 : 1.25 * K; let Y = small ? 116 : 150 * K; wing ||= new Path2D(WING); c.fillStyle = css(WHITE);
    for (let i = 0; i < min(A.lives, 6); i++) { c.save(); c.translate(x + 7 * z + i * 20 * z, Y); c.scale(z, z); c.shadowColor = 'rgba(2,10,14,.8)'; c.shadowBlur = 4; c.fill(wing); c.restore(); } if (A.lives) Y += 26 * z;
    for (const [k, name] of [['double', 'Double points'], ['rapid', 'Rapid fire']]) { const v = A[k]; if (!(v > 0)) continue; const w = small ? 88 : 110 * K, on = v > .2 || h.calm || h.t % .3 < .2; h.label(name, small ? 12 : 14 * K, x, Y, -1, KIND[k], true, on ? 1 : .4); Y += small ? 12 : 14 * K; c.fillStyle = 'rgba(6,20,30,.5)'; c.fillRect(x - 1, Y - 1, w + 2, 5); c.fillStyle = css(KIND[k]); c.fillRect(x, Y, w * v, 3); Y += small ? 16 : 20 * K; }
    // Things to pick up, by name.
    for (const q of A.cores) if (q.on) h.label(q.text, small ? 12 : 14 * K, q.x, q.y + (small ? 20 : 24 * K), 0, KIND[q.kind] || WHITE, true, .95);
    // Points, rising from where something fell.
    for (const q of A.pops) { if (!q.on || !q.see) continue; const t = q.t, f = h.sheet(q.big ? small ? 20 : 24 * K : small ? 14 : 16 * K, q.big ? SUN : WHITE); c.globalAlpha = min(1, (1 - t) * 2.6); const y = q.y - 14 - ease(t) * (q.big ? 40 : 26); if (q.hop > 0) { const z = 1 + .4 * q.hop; c.save(); c.translate(q.x, y); c.scale(z, z); h.text(f, q.text, 0, 0, 0); c.restore(); } else h.text(f, q.text, q.x, y, 0); c.globalAlpha = 1; }
  }
  // The name of the wave: in with a stamp, out with a fade.
  if (A.id !== Q.id) { Q.id = A.id; Q.t = 0; } else Q.t += dt; const t = Q.t, last = 1.9; if (t < last && A.title) {
    const a = min(1, t * 8, (last - t) * 3), k = h.calm ? 1 : 1 + .55 * (1 - ease(min(1, t * 5))), Y = H * (small ? .285 : .27), boss = A.sub.startsWith('Boss'), n = small ? 32 : 44 * K, col = boss ? FOE : WHITE, w = (small ? 190 : 270 * K) * (h.calm ? 1 : ease(min(1, t * 2.6)));
    big(h, A.title, n, W / 2, Y, k, col, a); c.globalAlpha = a; c.fillStyle = css(boss ? FOE : ICE); c.fillRect(W / 2 - w / 2, Y + n * .68, w, 2); c.globalAlpha = 1; if (A.sub) h.label(boss ? A.sub.slice(6) : A.sub, small ? 16 : 20 * K, W / 2, Y + n * .68 + (small ? 17 : 22 * K), 0, WHITE, true, a);
  }
}
