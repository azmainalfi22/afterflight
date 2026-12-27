// Renders the sounds off the main thread and hands them over one by one. That is a lot of work for a phone, seconds of it just when a flight begins, so it is done once:
// what is made is kept on the device (16 bits, under the hash of synth.js), and the next visit only reads it back. No storage, a full device or a private window: made anew each time, as before.
import { RECIPES } from './synth.js';
const SHELF = 'afterflight-sounds', hex = b => [...new Uint8Array(b)].slice(0, 6).map(v => v.toString(16).padStart(2, '0')).join('');
async function shelf() {
  try { const t = await (await fetch(new URL('./synth.js', import.meta.url))).arrayBuffer(), v = hex(await crypto.subtle.digest('SHA-256', t)), c = await caches.open(SHELF), key = n => new URL(`./sound/${v}/${n}`, import.meta.url).href; for (const r of await c.keys()) if (!r.url.includes(`/${v}/`)) await c.delete(r); return { c, key }; } catch { return null; }
}
// Head: rate, channels, loop, loudest value. Then the channels one after the other.
function pack({ sr, ch, loop }) { const n = ch[0].length, H = new Float32Array(4), D = new Int16Array(n * ch.length); let top = 1e-6; for (const d of ch) for (let i = 0; i < n; i++) { const a = Math.abs(d[i]); if (a > top) top = a; } H.set([sr, ch.length, loop ? 1 : 0, top]); const k = 32767 / top; ch.forEach((d, q) => { for (let i = 0; i < n; i++) D[q * n + i] = Math.round(d[i] * k); }); return new Blob([H, D]); }
function open(b) { const [sr, c, loop, top] = new Float32Array(b, 0, 4), D = new Int16Array(b, 16), n = D.length / c, k = top / 32767, ch = []; if (!(sr > 0 && c > 0) || n % 1 || !n) throw new Error('not a sound'); for (let q = 0; q < c; q++) { const o = ch[q] = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = D[q * n + i] * k; } return { sr, ch, loop: !!loop }; }
onmessage = async ({ data }) => {
  const s = await shelf(), give = (n, a) => postMessage({ n, sr: a.sr, ch: a.ch, loop: !!a.loop }, a.ch.map(b => b.buffer)), jobs = [];
  for (const n of data) {
    try { const r = s && await s.c.match(s.key(n)); if (r) { give(n, open(await r.arrayBuffer())); continue; } } catch { /* unreadable: made anew */ }
    try { const a = RECIPES[n](); if (s) jobs.push(s.c.put(s.key(n), new Response(pack(a))).catch(() => { /* the device is full: nothing lost */ })); give(n, a); } catch (e) { postMessage({ n, error: String(e) }); }
  }
  postMessage({ end: true, made: jobs.length }); await Promise.all(jobs); postMessage({ kept: true });
};
