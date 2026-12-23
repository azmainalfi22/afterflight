// Keeps the game on the device. files.json (written by tools/page.mjs) names every file of the game with its hash; each is stored under that hash, so a start fetches only what has changed since the last one.
// This worker itself hardly ever changes. A new version of the game is a new files.json: it is made ready in the background and taken only when a page starts, so that one flight never mixes two versions, and never half of one.
const CACHE = 'afterflight', HOME = 'index.html', TYPE = { js: 'text/javascript', css: 'text/css', html: 'text/html', json: 'application/json', webmanifest: 'application/manifest+json', webp: 'image/webp', png: 'image/png', svg: 'image/svg+xml', jpg: 'image/jpeg', glb: 'model/gltf-binary', woff2: 'font/woff2' };
const at = f => new URL(f, self.location).href, key = (f, L) => at(`${f}?h=${L[f]}`), base = new URL('./', self.location).pathname, code = f => !f.startsWith('assets/') || f.startsWith('assets/fonts/'), box = () => caches.open(CACHE);
const name = url => { const u = new URL(url); return u.origin === self.location.origin && u.pathname.startsWith(base) ? decodeURIComponent(u.pathname.slice(base.length)) || HOME : null; };

// The lists: 'now' is what is played, 'next' a newer version that is here as a whole.
let list = null; const read = async w => { const r = await (await box()).match(at(`?list=${w}`)); return r ? r.json() : null; }, write = async (w, L) => (await box()).put(at(`?list=${w}`), new Response(JSON.stringify(L))), now = async () => list ||= await read('now');
// Stored only when it is exactly the file the list means.
async function put(f, L, buf) { const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].slice(0, 6).map(b => b.toString(16).padStart(2, '0')).join(''); if (h !== L[f]) return false; await (await box()).put(key(f, L), new Response(buf, { headers: { 'content-type': TYPE[f.split('.').pop()] || 'application/octet-stream', 'content-length': buf.byteLength } })); return true; }
// The browser's own store may still hold an older copy: then the file is fetched again.
async function keep(f, L) { if (await (await box()).match(key(f, L))) return true; for (const cache of ['default', 'reload']) { const r = await fetch(at(f), { cache }); if (r.ok && await put(f, L, await r.arrayBuffer())) return true; } return false; }
let busy = null; const renew = () => busy ||= (async () => { const r = await fetch(at('files.json'), { cache: 'no-store' }); if (!r.ok) return; const L = await r.json(); if (JSON.stringify(L) === JSON.stringify(await now())) return; if ((await Promise.all(Object.keys(L).filter(code).map(f => keep(f, L)))).every(Boolean)) await write('next', L); })().catch(() => {}).finally(() => { busy = null; });
async function turn() { const L = await read('next'), c = await box(); if (!L) return; await write('now', L); list = L; await c.delete(at('?list=next')); const own = new Set(Object.keys(L).map(f => key(f, L))); for (const r of await c.keys()) if (!own.has(r.url) && !r.url.includes('?list=')) await c.delete(r); }

self.addEventListener('install', e => e.waitUntil(renew().then(turn).then(now).then(L => { if (!L) throw new Error('The game is not here as a whole yet'); })));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const q = e.request, f = q.method === 'GET' && name(q.url); if (!f || f === 'files.json' || f === 'sw.js') return;
  if (q.mode === 'navigate' && f === HOME) return e.respondWith((async () => { const job = renew(); e.waitUntil(job); await Promise.race([job, new Promise(r => setTimeout(r, 1500))]); await turn(); return send(e, f); })());       // a slow line does not hold the start up: then the new version is for the next time
  e.respondWith(send(e, f));
});
async function send(e, f) { const L = await now(); if (!L?.[f]) return fetch(e.request); return await (await box()).match(key(f, L)) || pass(e, f, L, await fetch(e.request)); }
// Hands a download on as it comes in, so that the page can show its progress, and stores it once it is whole.
function pass(e, f, L, r) {
  if (r.status !== 200 || !r.body) return r; const from = r.body.getReader(), parts = [];
  return new Response(new ReadableStream({ async pull(c) { const { done, value } = await from.read(); if (!done) { parts.push(value); return c.enqueue(value); } try { await put(f, L, await new Blob(parts).arrayBuffer()); } catch { /* the device is full: the game plays all the same */ } c.close(); }, cancel: x => from.cancel(x) }), { status: r.status, statusText: r.statusText, headers: r.headers });
}
// { keep: [urls] }: what the page had fetched before this worker was there; an address may be the beginning of several. { all: true }: the whole world, one file after the other, for playing without a connection.
self.addEventListener('message', e => e.waitUntil((async () => { const L = await now(), d = e.data; if (!L) return; const A = (d.keep || []).map(name).filter(f => f && f !== HOME); for (const f of Object.keys(L)) if (d.all || A.some(a => f.startsWith(a))) try { await keep(f, L); } catch { return; } })()));
