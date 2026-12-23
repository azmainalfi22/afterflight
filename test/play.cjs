// Drives the real page (index.html) in a browser and takes pictures. Parts that do not exist yet are replaced by empty stand-ins.
//   node test/play.cjs <outDir> '[["name","?query",[["wait",2],["click",".go"],["key","KeyW",1.5],["mouse",200,0,0.5],["button","left",1],["eval","js"],["skip",30,"js, true stops"],["film",["clip",30],3,"js or bot"],["shot","a"]]]]' [w h] [quality]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.json': 'application/json', '.gz': 'application/gzip' };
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
      await p.waitForFunction(() => !['boot', 'load'].includes(window.app?.mode), null, { timeout: 60000 }); await p.addScriptTag({ path: path.join(__dirname, 'bot.js') }); await p.evaluate('botReady');
      const hand = { x: width / 2, y: height / 2 }, step = {
        wait: (s) => p.waitForTimeout(s * 1000), click: (q) => p.click(q, { timeout: 9000 }), shot: (n) => p.screenshot({ path: path.join(out, n + '.png'), timeout: 60000 }), eval: async (js) => say(JSON.stringify(await p.evaluate(js))),
        key: async (k, s = .1) => { await p.keyboard.down(k); await p.waitForTimeout(s * 1000); await p.keyboard.up(k); },
        // Real mouse: ["mouse", dx, dy, seconds] moves the hand, ["button", "left"|"right"|"middle", seconds] holds a button.
        mouse: async (dx, dy, s = .3) => { const n = Math.max(1, Math.round(s * 30)); for (let i = 0; i < n; i++) { hand.x += dx / n; hand.y += dy / n; await p.mouse.move(hand.x, hand.y); await p.waitForTimeout(1000 * s / n); } },
        button: async (b = 'left', s = .1) => { await p.mouse.down({ button: b }); await p.waitForTimeout(s * 1000); await p.mouse.up({ button: b }); },
        // Runs the game without drawing, much faster than real time.
        skip: async (s, js) => { const n = Math.ceil(s * 30); for (let i = 0; i < n; i += 600) if (await p.evaluate(([m, js]) => { const f = js === 'bot' ? () => bot(1 / 30) : js ? new Function(js) : null; for (let j = 0; j < m; j++) { app.input.update(1 / 30); if (f && f()) return 1; app.game.update(1 / 30); } return 0; }, [Math.min(600, n - i), js])) break; },
        // One picture per frame at full resolution, and a list of every sound with its time (see audio-mix.cjs --log). Third value: js that runs before each frame, "bot" flies.
        film: async (a, s = 2, js = 'bot') => {
          const [n, fps = 30] = [].concat(a), dir = path.join(out, n); fs.mkdirSync(dir, { recursive: true });
          await p.evaluate(() => { window.requestAnimationFrame = () => 0; app.pace = () => {}; app.engine.setScale(1); const S = app.sound, L = window.heard = []; window.filmT = 0; for (const k of ['play', 'music', 'tone', 'engine', 'world', 'foe', 'heat', 'accent']) { const f = S[k].bind(S); if (S[k].log) continue; S[k] = (...a) => { heard.push([filmT, k, a]); return f(...a); }; S[k].log = true; } if (S.state) heard.push([0, 'music', [S.state]]); }); await p.waitForTimeout(400);
          for (let i = 0; i < Math.round(s * fps); i++) {
            await p.evaluate(([dt, js, t]) => { filmT = t; const u = app.input.update, f = js === 'bot' ? () => bot(dt / 1000) : new Function('t', js); app.input.update = function (d) { u.call(this, d); f(t); }; app.loop(app.last + dt); app.input.update = u; }, [1000 / fps, js || '', i / fps]);
            await p.screenshot({ path: path.join(dir, String(i).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 95, timeout: 90000 });
          }
          fs.writeFileSync(path.join(dir, 'sound.json'), JSON.stringify({ seconds: s, heard: await p.evaluate('heard') }));
        },
      };
      for (const [k, ...a] of steps) await step[k](...a);
    } catch (e) { say('ERROR', e.message.slice(0, 500)); } say('done', Date.now() - t0, 'ms');
  })); await b.close(); srv.close();
});
