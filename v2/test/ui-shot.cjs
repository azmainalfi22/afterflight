// Pictures of the interface, whole page, any size:
//   node test/ui-shot.cjs <outDir> '[["name","view=cockpit&case=combat"],["phone","menu=title",844,390,2,"touch"]]'
// Each job: name, query for test/ui.html, width, height, pixel density, "touch". Add "js:..." as a last item to run something first.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json' };
const srv = http.createServer((q, s) => fs.readFile(path.join(root, decodeURIComponent(q.url.split('?')[0])), (e, b) => { s.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(q.url.split('?')[0])] || 'application/octet-stream' }); s.end(e ? '' : b); }));
srv.listen(0, async () => {
  const port = srv.address().port, out = process.argv[2]; fs.mkdirSync(out, { recursive: true }); const b = await chromium.launch();
  await Promise.all(JSON.parse(process.argv[3]).map(async ([name, q, w = 1280, h = 720, dpr = 1, ...more]) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: more.includes('touch'), isMobile: more.includes('touch') }), p = await ctx.newPage(); p.on('console', m => { if (['error', 'warning'].includes(m.type())) console.log(name, m.type(), m.text().slice(0, 400)); }); p.on('pageerror', e => console.log(name, 'PAGE ERROR', e.stack || e.message)); p.on('response', r => { if (r.status() >= 400) console.log(name, r.status(), r.url()); });
    try { await p.goto(`http://localhost:${port}/test/ui.html?${q}`); await p.waitForFunction('window.ready', null, { timeout: 20000 }); const js = more.find(m => m.startsWith('js:')); if (js) console.log(name, JSON.stringify(await p.evaluate(js.slice(3)))); await p.waitForTimeout(more.includes("slow") ? 1100 : 350); await p.screenshot({ path: path.join(out, name + '.png') }); } catch (e) { console.log(name, 'ERROR', e.message.slice(0, 500)); } await ctx.close();
  })); await b.close(); srv.close();
});
