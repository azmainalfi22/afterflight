// A score to beat, carried by a link: the number, and what it takes to fly the same waves over the same city. Nothing is kept anywhere else.
//   read(params)  { score, wave, city, seed, twist, hard } or null     link(result)  the part of the address behind the question mark
import { NAMES } from './places.js';
import { TWIST } from './twists.js';
const whole = (v, max) => { const n = /^\d{1,10}$/.test(v || '') ? +v : 0; return n <= max ? n : 0; };
export const read = Q => { const score = whole(Q.get('beat'), 1e9), city = Q.get('over'), seed = whole(Q.get('waves'), 2147483647); return score && seed && Object.hasOwn(NAMES, city) ? { score, city, seed, wave: whole(Q.get('wave'), 999), twist: Object.hasOwn(TWIST, Q.get('rule') || '') ? Q.get('rule') : '', hard: /^[012]$/.test(Q.get('enemy') || '') ? +Q.get('enemy') : undefined } : null; };
export const link = r => `?beat=${Math.round(r.score)}&wave=${r.wave}&over=${r.city}&waves=${r.seed}${r.twist ? `&rule=${r.twist}` : ''}${r.hard === undefined ? '' : `&enemy=${r.hard}`}`;
