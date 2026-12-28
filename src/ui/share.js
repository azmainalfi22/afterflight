// A score to send to somebody: one picture and one line with the link. Made when Share is tapped, and gone after it.
//   const how = await share(result, view, where)     'sent' | 'copied' | '' when the player changed their mind
//   await story(result, view, where)                 the same for a story: an upright picture and nothing else, for that is what those apps take. The link waits on the clipboard.
import { line } from './mark.js';
import { link } from '../game/duel.js';
const num = n => Math.round(n || 0).toLocaleString('en');

export async function share(r, view, where) {
  const url = new URL(link(r), new URL('.', location.href)).href, won = r.beat && r.score > r.beat.score, text = `${won ? `You had ${num(r.beat.score)}, I made ` : ''}${num(r.score)} points and wave ${r.wave} ${where} in Afterflight. ${won ? 'Your turn again: the link has the same waves.' : 'Can you beat it? The link has the same waves.'}`;
  const c = document.createElement('canvas'), W = c.width = 1200, H = c.height = 630, g = c.getContext('2d'), k = Math.max(W / view.width, H / view.height); g.fillStyle = '#081629'; g.fillRect(0, 0, W, H); g.drawImage(view, (W - view.width * k) / 2, (H - view.height * k) / 2, view.width * k, view.height * k);          // the last picture of the flight, still on the canvas
  const s = g.createLinearGradient(0, 0, W, 0); s.addColorStop(0, 'rgba(8,22,41,.94)'); s.addColorStop(.55, 'rgba(8,22,41,.72)'); s.addColorStop(1, 'rgba(8,22,41,.1)'); g.fillStyle = s; g.fillRect(0, 0, W, H);
  const say = (t, size, y, col) => { g.font = `700 ${size}px B612, sans-serif`; g.fillStyle = col; g.fillText(t, 72, y); }; say(num(r.score), 132, 330, '#f2f8ff'); say(`points, wave ${r.wave} ${where}`, 40, 396, '#9fdcff'); say('Can you beat it?', 40, 500, '#ffa14d'); say(url.replace(/^https?:\/\/|\/?\?.*$/g, ''), 26, 556, '#c9dcee');
  try { const i = new Image(); i.src = 'data:image/svg+xml,' + encodeURIComponent(line().replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="958" height="128" ')); await i.decode(); g.drawImage(i, 72, 76, 520, 69.5); } catch { /* the words do without it */ }
  const file = await new Promise(ok => c.toBlob(b => ok(b && new File([b], 'afterflight.jpg', { type: 'image/jpeg' })), 'image/jpeg', .9)), all = { text, url, files: [file] };
  try { if (file && navigator.canShare?.(all)) { await navigator.share(all); return 'sent'; } if (navigator.share) { await navigator.share({ text, url }); return 'sent'; } } catch (e) { if (e.name === 'AbortError') return ''; }
  try { await navigator.clipboard.writeText(`${text} ${url}`); return 'copied'; } catch { return ''; }
}

// The upright picture. The top and the bottom stay free: an app puts its own buttons there.
export async function poster(r, view, where, score = r.score) {
  const c = document.createElement('canvas'), W = c.width = 1080, H = c.height = 1920, g = c.getContext('2d'), k = Math.max(W / view.width, H / view.height); g.drawImage(view, (W - view.width * k) / 2, (H - view.height * k) / 2, view.width * k, view.height * k);
  const s = g.createLinearGradient(0, 0, 0, H); [[0, .62], [.24, .3], [.42, .12], [.58, .62], [.76, .9], [1, .94]].forEach(([a, b]) => s.addColorStop(a, `rgba(8,22,41,${b})`)); g.fillStyle = s; g.fillRect(0, 0, W, H);
  const say = (t, size, y, col) => { g.font = `700 ${size}px B612, sans-serif`; g.font = `700 ${Math.min(size, size * 920 / g.measureText(t).width)}px B612, sans-serif`; g.fillStyle = col; g.fillText(t, 80, y); }; say(num(score), 232, 1130, '#f2f8ff'); say(`points, wave ${r.wave} ${where}`, 54, 1226, '#9fdcff'); say('Can you beat it?', 72, 1390, '#ffa14d'); say(new URL('.', location.href).href.replace(/^https?:\/\/|\/$/g, ''), 38, 1470, '#c9dcee');
  try { const i = new Image(); i.src = 'data:image/svg+xml,' + encodeURIComponent(line().replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="958" height="128" ')); await i.decode(); g.drawImage(i, 80, 280, 760, 101.5); } catch { /* the words do without it */ }
  return c;
}
export async function story(r, view, where) {
  const c = await poster(r, view, where), file = await new Promise(ok => c.toBlob(b => ok(b && new File([b], 'afterflight-story.jpg', { type: 'image/jpeg' })), 'image/jpeg', .92)); if (!file) return '';
  let kept = false; try { await navigator.clipboard.writeText(new URL(link(r), new URL('.', location.href)).href); kept = true; } catch { /* the picture says where the game is */ }
  try { await navigator.share({ files: [file] }); return kept ? 'copied' : 'sent'; } catch { return ''; }
}
