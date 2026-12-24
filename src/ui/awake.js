// Keeps the screen on while somebody flies: with the flying help a thumb may rest for a minute, and a phone takes that for nobody being there.
//   awake(on, dt)   asked every frame
let lock = null, busy = false, wait = 0;
export function awake(on, dt = 0) {
  if (wait > 0) wait -= dt; if (on === !!lock || busy || on && wait > 0 || !navigator.wakeLock) return; busy = true;
  // The browser takes the lock back whenever the page is hidden. With a low battery it may refuse: then it is asked again a little later.
  const ask = on ? navigator.wakeLock.request('screen').then(l => { lock = l; l.addEventListener('release', () => { if (lock === l) lock = null; }); }) : lock.release().then(() => { lock = null; });
  ask.catch(() => { wait = 10; if (!on) lock = null; }).then(() => { busy = false; });
}
