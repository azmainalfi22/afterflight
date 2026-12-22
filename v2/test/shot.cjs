// Screenshots of any test page on the software renderer.
//   node test/shot.cjs <outDir> '[["name","test/lab.html?w=dawn&p=0,900,0&l=30,2",6,"optional js"]]' [width height]
// The page sets window.ready (or window.fail) and window.run(frames). Slow here: keep sizes near 800x450.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.json': 'application/json', '.gz': 'application/gzip' };
const srv = http.createServer((q, s) => fs.readFile(path.join(root, decodeURIComponent(q.url.split('?')[0])), (e, b) => { s.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(q.url.split('?')[0])] || 'application/octet-stream' }); s.end(e ? '' : b); }));
srv.listen(0, async () => {
  const port = srv.address().port, out = process.argv[2], jobs = JSON.parse(process.argv[3]), W = +(process.argv[4] || 800), H = +(process.argv[5] || 450); fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  await Promise.all(jobs.map(async ([name, url, n = 6, js]) => {
    const p = await b.newPage({ viewport: { width: W, height: H } }), t0 = Date.now(), seen = new Set();
    p.on('console', m => { const t = m.text(), k = t.slice(0, 90); if (['error', 'warning'].includes(m.type()) && !seen.has(k) && !/GPU stall|ReadPixels|UniformsUtils|404/.test(t)) { seen.add(k); if (/Shader Error/.test(t)) { console.log(name, 'SHADER', (t.match(/ERROR: .*/g) || [t.slice(0, 400)]).join('\n'), (t.match(/\n> .*/) || [''])[0]); p.close().catch(() => {}); } else console.log(name, m.type(), t.slice(0, 400)); } }); p.on('pageerror', e => console.log(name, 'PAGE ERROR', e.stack || e.message));
    try { await p.goto(`http://localhost:${port}/${url}`); await p.waitForFunction('window.ready||window.fail', null, { timeout: 150000 }); const f = await p.evaluate('window.fail'); if (f) return console.log(name, 'FAIL', f); const t1 = Date.now(); if (js) await p.evaluate(js); const r = await p.evaluate(`Promise.resolve(run(${n}))`);
      const d = await p.evaluate(() => { run(1); return document.querySelector('canvas').toDataURL('image/png'); }); fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(d.split(',')[1], 'base64')); console.log(name, 'load', t1 - t0, 'ms, frames', Date.now() - t1, 'ms', r ?? ''); } catch (e) { console.log(name, 'ERROR', e.message.slice(0, 400)); }
  })); await b.close(); srv.close();
});
