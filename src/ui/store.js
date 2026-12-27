// Settings and progress, kept in the browser. Private windows can refuse storage: then they last for the visit.
const KEY = 'space-blaster-3d', /* the game's first name: who has flown before finds it all again */ thumbs = !!globalThis.matchMedia?.('(pointer: coarse)').matches && !globalThis.matchMedia('(any-pointer: fine)').matches, still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const DEFAULTS = {
  settings: { quality: 'auto', filter: 'vivid', level: null, v: 3, difficulty: thumbs ? 0 : 1, sensitivity: 1, invert: false, mouseAim: true, tilt: false, help: true, autoGun: false, vibration: true, left: false, buttons: 'normal', few: false, master: .8, music: .6, hud: 'green', captions: true, reducedMotion: still, shake: still ? .3 : 1, reduceFlash: false, speed: false, wide: false, units: 'aviation', keys: {} },
  progress: { unlocked: 0, cities: {}, best: {}, medals: {}, stars: {}, upgrades: [], hangar: { jet: 'sb3d', owned: ['sb3d'], levels: {}, money: 0, paints: ['works'], on: {} }, roam: { xp: 0, best: null, run: null, races: {}, sights: [], runs: 0 }, arcade: { best: [], runs: 0, orders: null, daily: null, streak: 0 } },
};
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };

class Store {
  constructor() { const d = read(); if (d.settings && !d.settings.v) Object.assign(d.settings, { v: 2, level: null }, thumbs && { difficulty: 0, mouseAim: true });          // saved before phones had their own controls and picture
    if (d.settings && d.settings.v < 3) { Object.assign(d.settings, { v: 3, autoGun: false }); if (d.progress && thumbs) d.progress.taught = false; }          // the gun used to fire by itself: now the player does, and is told so once
    this.settings = { ...DEFAULTS.settings, ...d.settings }; const P = structuredClone(DEFAULTS.progress), Q = d.progress || {}; this.progress = { ...P, ...Q, hangar: { ...P.hangar, ...Q.hangar }, roam: { ...P.roam, ...Q.roam }, arcade: { ...P.arcade, ...Q.arcade } }; this.fns = new Set(); }
  save() { try { localStorage.setItem(KEY, JSON.stringify({ settings: this.settings, progress: this.progress })); } catch { /* storage is off: nothing to do */ } }
  set(key, value) { if (this.settings[key] === value) return; this.settings[key] = value; this.save(); for (const f of this.fns) f(key, value, this.settings); }
  onSetting(fn) { this.fns.add(fn); return () => this.fns.delete(fn); }
  resetSettings() { for (const k in DEFAULTS.settings) this.set(k, structuredClone(DEFAULTS.settings[k])); }
  // A finished mission: opens the next one and keeps the best score and its medals.
  // city: { id, integrity 0..1 }, the best result counts.
  finish(level, score, medals = [], city = null, stars = []) {
    const p = this.progress; if (city?.id) p.cities[city.id] = Math.max(p.cities[city.id] ?? 0, +city.integrity || 0); p.unlocked = Math.max(p.unlocked, level + 1); p.best[level] = Math.max(p.best[level] || 0, score | 0);
    const S = p.stars[level] ||= [false, false, false]; stars.forEach((s, i) => { S[i] ||= s.got; }); p.medals[level] = [...new Set([...(p.medals[level] || []), ...medals.map(m => m.id || m)])]; this.save();
  }
  // Money for the hangar and points towards the next rank.
  earn(money, xp = 0) { const p = this.progress; p.hangar.money += Math.max(0, Math.round(money)); p.roam.xp += Math.max(0, Math.round(xp)); this.save(); }
  buyJet(id, cost) { const h = this.progress.hangar; if (h.owned.includes(id) || h.money < cost) return false; h.money -= cost; h.owned.push(id); h.jet = id; this.save(); return true; }
  // Paint: bought once, or earned in flight, then free for every jet. on: { jet: paint }.
  gotPaint(id) { const h = this.progress.hangar; if (h.paints.includes(id)) return false; h.paints.push(id); this.save(); return true; }
  buyPaint(id, cost, jet) { const h = this.progress.hangar; if (h.paints.includes(id) || h.money < cost) return false; h.money -= cost; h.paints.push(id); h.on[jet] = id; this.save(); return true; }
  wear(jet, id) { const h = this.progress.hangar; if (!h.paints.includes(id)) return false; h.on[jet] = id; this.save(); return true; }
  fitJet(id, track, cost) { const h = this.progress.hangar; if (h.money < cost) return false; h.money -= cost; const L = h.levels[id] ||= {}; L[track] = (L[track] | 0) + 1; this.save(); return true; }
  // The end of a defence. Returns { best, top }: is it the best so far, and what was the best before it.
  roamDone(r) { const R = this.progress.roam, top = R.best, best = !top || r.score > top.score; if (best) R.best = { score: r.score, wave: r.wave, saved: r.saved, time: r.time, jet: r.jet }; R.run = null; R.runs++; this.earn(r.money, r.score); return { best, top }; }
  // The end of an arcade flight. Returns { place: 0 the best ever .. 4, or -1, top: the best before it, day: what today's flight has brought }.
  arcadeDone(r) {
    const A = this.progress.arcade, top = A.best[0]?.score || 0, e = { score: r.score, wave: r.wave, jet: r.jet, city: r.city, at: Date.now() }; let place = -1, day = null; A.runs++;
    if (r.daily) { const was = A.daily?.day === r.daily ? A.daily : null; if (!was) A.streak = A.daily?.day === r.daily - 1 ? A.streak + 1 : 1; day = { first: !was, streak: A.streak, bonus: was ? 0 : 200 * Math.min(7, A.streak), top: was?.score || 0, best: r.score > (was?.score || 0) }; A.daily = { day: r.daily, score: Math.max(was?.score || 0, r.score), wave: Math.max(was?.wave || 0, r.wave) }; }
    else if (r.score > 0 && !r.twist) { A.best.push(e); A.best.sort((a, b) => b.score - a.score); A.best.length = Math.min(5, A.best.length); place = A.best.indexOf(e); }
    this.earn(r.money + (day?.bonus || 0), r.score / 4); return { place, top, day };
  }
  forget() { this.progress = structuredClone(DEFAULTS.progress); this.save(); }
}
export const store = new Store();
