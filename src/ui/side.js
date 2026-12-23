// The whole screen, sideways, whatever the phone's own settings say.
// Where the browser gives a page the whole screen, it also turns it: the lock wins over the phone's own rotation lock. An iPhone gives a page neither, and the browsers inside other apps often refuse.
// There the page itself lies down: html.side in style.css turns it a quarter, for as long as the phone is upright. The layout asks for the size of the game (@container), never for that of the phone, so it follows.
// The browser goes on counting fingers and boxes on the upright page. spot, moved and box give them in the game's own directions.
import { store } from './store.js';

const R = globalThis.document?.documentElement, is = q => !!globalThis.matchMedia?.(q).matches, up = globalThis.matchMedia?.('(orientation: portrait)');
export const touch = is('(pointer: coarse)'), phone = touch && Math.min(screen.width, screen.height) < 600, can = !!R?.requestFullscreen; let refused = false;

export const side = () => !!up?.matches && R.classList.contains('side');
export const spot = e => side() ? { x: e.clientY, y: R.clientWidth - e.clientX } : { x: e.clientX, y: e.clientY };
export const moved = e => side() ? { x: e.movementY, y: -e.movementX } : { x: e.movementX, y: e.movementY };
export const box = el => { const r = el.getBoundingClientRect(); return side() ? new DOMRect(r.top, R.clientWidth - r.right, r.height, r.width) : r; };

const lay = () => { const s = phone && store.settings.wide; if (R.classList.contains('side') === s) return; R.classList.toggle('side', s); dispatchEvent(new Event('resize')); };
export const isWide = () => !!document.fullscreenElement || phone && store.settings.wide && (!can || refused);
// Call it straight from a tap, or the browser refuses.
export async function wide(on = true) {
  const tap = navigator.userActivation?.isActive ?? true; if (phone) store.set('wide', on);
  if (!on) { lay(); if (document.fullscreenElement) await document.exitFullscreen().catch(() => {}); return; }
  if (can && !document.fullscreenElement && !is('(display-mode: fullscreen)')) {                         // the page lies down only if the browser has not turned it by then
    const got = R.requestFullscreen({ navigationUI: 'hide' }).then(() => { refused = false; return touch && screen.orientation?.lock?.('landscape'); }, () => { refused = tap; });
    await Promise.race([got.catch(() => {}), new Promise(r => setTimeout(r, 1200))]);
  }
  lay();
}
// What the button says. Without the browser's help it only turns the page, so on a phone that is sideways already there is nothing for it to do: data-turns hides it there.
export const wideName = () => can ? isWide() ? 'Leave full screen' : 'Full screen' : isWide() ? 'Turn upright' : 'Play sideways';
export const wideFor = () => can ? is('(display-mode: fullscreen)') && !document.fullscreenElement ? null : '' : phone ? 'data-turns' : null;
