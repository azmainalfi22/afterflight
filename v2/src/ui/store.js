// Settings and progress, kept in the browser. Private windows can refuse storage: then they last for the visit.
const KEY = 'space-blaster-3d', still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const DEFAULTS = {
  settings: { quality: 'auto', sensitivity: 1, invert: false, mouseAim: true, tilt: false, vibration: true, master: .8, music: .6, hud: 'green', captions: true, reducedMotion: still, shake: still ? .3 : 1, reduceFlash: false, units: 'aviation', keys: {} },
  progress: { unlocked: 0, cities: {}, best: {}, medals: {}, upgrades: [] },
};
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };

class Store {
  constructor() { const d = read(); this.settings = { ...DEFAULTS.settings, ...d.settings }; this.progress = { ...structuredClone(DEFAULTS.progress), ...d.progress }; this.fns = new Set(); }
  save() { try { localStorage.setItem(KEY, JSON.stringify({ settings: this.settings, progress: this.progress })); } catch { /* storage is off: nothing to do */ } }
  set(key, value) { if (this.settings[key] === value) return; this.settings[key] = value; this.save(); for (const f of this.fns) f(key, value, this.settings); }
  onSetting(fn) { this.fns.add(fn); return () => this.fns.delete(fn); }
  resetSettings() { for (const k in DEFAULTS.settings) this.set(k, structuredClone(DEFAULTS.settings[k])); }
  // A finished mission: opens the next one and keeps the best score and its medals.
  // city: { id, integrity 0..1 }, the best result counts.
  finish(level, score, medals = [], city = null) {
    const p = this.progress; if (city?.id) p.cities[city.id] = Math.max(p.cities[city.id] ?? 0, +city.integrity || 0); p.unlocked = Math.max(p.unlocked, level + 1); p.best[level] = Math.max(p.best[level] || 0, score | 0);
    p.medals[level] = [...new Set([...(p.medals[level] || []), ...medals.map(m => m.id || m)])]; this.save();
  }
  forget() { this.progress = structuredClone(DEFAULTS.progress); this.save(); }
}
export const store = new Store();
