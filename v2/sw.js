// The game used to live here and kept itself on the device. This last version clears that copy away and sends every open page on to where the game is now.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => { for (const n of ['space-blaster-3d', 'novastra']) await caches.delete(n); await self.registration.unregister(); for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(new URL('../', self.location).href).catch(() => {}); })()));
