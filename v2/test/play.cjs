// Drives the real page (index.html) in a browser and takes pictures. Parts that do not exist yet are replaced by empty stand-ins.
//   node test/play.cjs <outDir> '[["name","?query",[["wait",2],["click",".go"],["key","KeyW",1.5],["eval","js"],["shot","a"]]]]' [w h] [quality]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.json': 'application/json', '.gz': 'application/gzip' };
const STAND = { 'src/game/game.js': 'export class Game { constructor(o) { Object.assign(this, o); this.state = {}; } async load() {} async start() {} on() {} update() {} stop() {} restart() {} }', 'src/ui/audio.js': 'export class Sound { start() {} volume() {} music() {} engine() {} play() {} }' };
const srv = http.createServer((q, s) => { const f = decodeURIComponent(q.url.split('?')[0]).slice(1) || 'index.html'; fs.readFile(path.join(root, f), (e, b) => { if (e && STAND[f]) { e = null; b = STAND[f]; console.log('stand-in for', f); } s.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); s.end(e ? '' : b); }); });
srv.listen(0, async () => {
  const out = process.argv[2], jobs = JSON.parse(process.argv[3]), width = +(process.argv[4] || 960), height = +(process.argv[5] || 540), quality = process.argv[6] || 'medium'; fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  await Promise.all(jobs.map(async ([name, query, steps]) => {
    const p = await b.newPage({ viewport: { width, height } }), seen = new Set(), t0 = Date.now(), say = (...a) => console.log(name, ...a);
    p.on('console', m => { const t = m.text(), k = t.slice(0, 80); if (['error', 'warning'].includes(m.type()) && !seen.has(k) && !/GPU stall|ReadPixels/.test(t)) { seen.add(k); say(m.type(), /Shader Error/.test(t) ? (t.match(/ERROR: .*/g) || [t.slice(0, 300)]).join('\n') : t.slice(0, 400)); } }); p.on('pageerror', e => say('PAGE ERROR', e.stack || e.message)); p.on('response', r => { if (r.status() === 404) say('404', r.url().replace(/^.*?\/\/[^/]+/, '')); });
    await p.addInitScript((q) => { if (!localStorage.length) localStorage.setItem('space-blaster-3d', JSON.stringify({ settings: { quality: q } })); }, quality);
    try { await p.goto(`http://localhost:${srv.address().port}/index.html${query}`); await p.waitForFunction('window.ready||window.fail', null, { timeout: 90000 }); const f = await p.evaluate('window.fail'); if (f) say('FAIL', f); say('ready after', Date.now() - t0, 'ms');
      for (const [k, a, t] of steps) { if (k === 'wait') await p.waitForTimeout(a * 1000); else if (k === 'click') await p.click(a, { timeout: 9000 }); else if (k === 'key') { await p.keyboard.down(a); await p.waitForTimeout((t || .1) * 1000); await p.keyboard.up(a); } else if (k === 'eval') say(JSON.stringify(await p.evaluate(a))); else if (k === 'shot') await p.screenshot({ path: path.join(out, a + '.png'), timeout: 60000 }); }
    } catch (e) { say('ERROR', e.message.slice(0, 500)); } say('done', Date.now() - t0, 'ms');
  })); await b.close(); srv.close();
});
