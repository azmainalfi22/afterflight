// Tells the visitor counter (GoatCounter, see index.html) what is being played: a word such as "play-arcade", no name, no score, nothing kept on the device.
// It counts people, not flights: the same word from the same visitor counts once in eight hours. Without the counter (no connection, a blocker, a test) nothing happens.
const said = new Set();
export function count(path, title) {
  if (said.has(path)) return; said.add(path); let left = 8;
  const go = () => { const c = globalThis.goatcounter; if (c?.count) { try { c.count({ path, title, event: true }); } catch { /* storage is off, or the connection: then this one is missing */ } } else if (--left) setTimeout(go, 4000); }; go();
}
