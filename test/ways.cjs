// node test/ways.cjs [out]: into every page and out of it again, on phones and on a desk. The way out has to be in the picture, on top, in the same place while the page scrolls, and it has to lead somewhere.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = process.argv[2], T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json' };
const srv = http.createServer((q, s) => fs.readFile(path.join(root, decodeURIComponent(q.url.split('?')[0])), (e, b) => { s.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(q.url.split('?')[0])] || 'application/octet-stream' }); s.end(e ? '' : b); }));
// page: what to tap, and where that leads. A name is a page, a name with ! is a word to the game.
const WAYS = { map: ['back', 'title'], brief: ['back', 'map'], roam: ['back', 'title'], arcade: ['back', 'title'], duel: ['back', 'title'], jets: ['back', 'title'], paint: ['back', 'jets'], settings: ['back', 'title'], credits: ['back', 'title'], worldmap: ['resume', 'resume!'], pause: ['resume', 'resume!'], roamend: ['quit', 'quit!'], arcadeend: ['quit', 'quit!'], debrief: ['tomap', 'map'], ending: ['tomap', 'map'] };
// An iPhone started from the home screen says its page is 59 shorter than the glass: strip.
const SIZES = { 'iPhone, home screen, sideways': [430, 873, 'side', 59], 'iPhone, home screen, upright': [430, 873, '', 59], 'iPhone, browser, turned': [860, 402], 'small phone, sideways': [375, 667, 'side'], 'small phone, upright': [360, 640], desk: [1280, 720, '', 0, 'mouse'] };
srv.listen(0, async () => {
  const b = await chromium.launch(), at = `http://localhost:${srv.address().port}/test/ui.html?menu=title&calm=1&unlocked=2`; let bad = 0, n = 0; if (out) fs.mkdirSync(out, { recursive: true });
  const walk = async ([size, [w, h, turn = '', strip = 0, mouse]]) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, screen: { width: w, height: h + strip }, hasTouch: !mouse, isMobile: !mouse }), p = await c.newPage(), say = (ok, t, x = '') => { n++; if (!ok) { bad++; console.log('WRONG', size, t, x); } }; p.on('pageerror', e => say(false, 'error', e.message));
    await p.addInitScript(([turn, strip]) => { if (strip) Object.defineProperty(navigator, 'standalone', { value: true }); if (turn) localStorage.setItem('space-blaster-3d', JSON.stringify({ settings: { wide: true }, v: 3 })); addEventListener('DOMContentLoaded', () => { if (turn) document.documentElement.classList.add(turn); }); }, [turn, strip]);
    await p.goto(at); await p.waitForFunction('window.ready', null, { timeout: 9000 });
    const full = await p.evaluate(() => { const v = document.getElementById('ui'); return [v.clientWidth, v.clientHeight]; }), want = turn ? [h + strip, w] : [w, h + strip]; say(full + '' === want + '', 'fills the glass', `${full}, not ${want}`);
    for (const [name, [act, to]] of Object.entries(WAYS)) {
      const r = await p.evaluate(async ([name, act]) => {
        const { DATA } = await import('./ui-menus.js'), m = window.menu, S = m.page; m.stack.length = 0; m.open = 'title'; m.show(name, name === 'debrief' ? { level: 1, win: true, score: 48250, time: 512, kills: 14, accuracy: .37, medals: ['clear', 'untouched'], integrity: .87 } : { ...DATA[name] }); await new Promise(r => setTimeout(r, 330));
        const seen = () => { const e = S.querySelector(`[data-act="${act}"]`); if (!e) return null; const q = e.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2, top = document.elementFromPoint(x, y); return { box: [q.left, q.top, q.right, q.bottom].map(Math.round), on: q.left >= 0 && q.top >= 0 && q.right <= innerWidth && q.bottom <= innerHeight && !!top && e.contains(top), big: Math.min(q.width, q.height), what: top?.className || top?.tagName }; };
        const a = seen(), B = S.querySelector('.body'), acts = S.querySelector('.card .acts')?.getBoundingClientRect(); let cut = null, long = 0; if (B) { long = B.scrollHeight - B.clientHeight; B.scrollTop = 1e5; const v = B.getBoundingClientRect(); if (acts && v.width && Math.min(v.right, acts.right) - Math.max(v.left, acts.left) > 1.5 && Math.min(v.bottom, acts.bottom) - Math.max(v.top, acts.top) > 1.5) cut = 'the list runs under the buttons'; if (B.scrollWidth > B.clientWidth + 1) cut = 'the page slides sideways'; if (B.clientHeight < 60 && long > 0) cut = `only ${B.clientHeight} high`; }
        const z = seen(); if (B) B.scrollTop = 0; return { a, z, cut, long };
      }, [name, act]);
      say(r.a?.on, `${name}: way out is seen`, JSON.stringify(r.a)); say(r.a && r.z.box + '' === r.a.box + '', `${name}: it stays there`, JSON.stringify(r.z)); say(!r.cut, `${name}: list`, r.cut); say(r.a?.big >= (mouse ? 24 : 28), `${name}: big enough for a thumb`, r.a?.big);
      if (out && /debrief|roamend/.test(name)) await p.waitForTimeout(1500); if (out) await p.screenshot({ path: path.join(out, `${size.replace(/\W+/g, '-')}-${name}.png`) });
      if (!r.a) continue; await p.evaluate(() => { log.length = 0; }); const x = (r.a.box[0] + r.a.box[2]) / 2, y = (r.a.box[1] + r.a.box[3]) / 2; await (mouse ? p.mouse.click(x, y) : p.touchscreen.tap(x, y)); await p.waitForTimeout(60);
      const now = await p.evaluate(() => ({ open: menu.open, log: log.map(l => l[0] + '!') })); say(to.endsWith('!') ? now.log.includes(to) : now.open === to, `${name}: leads to ${to}`, JSON.stringify(now));
    }
    // The way a player goes: hangar, paint, another paint, back, back.
    const path_ = await p.evaluate(async () => { const m = menu, go = s => { const e = m.page.querySelector(s); if (!e) return m.open + ' has no ' + s; e.click(); return m.open; }; m.stack.length = 0; m.show('title'); return [go('[data-act=arcade]'), go('[data-act=jets]'), go('[data-act=paint]'), go('[data-act=coat]:last-child'), go('[data-act=back]'), go('[data-act=back]'), go('[data-act=back]')].join(' '); }); say(path_ === 'arcade jets paint paint jets arcade title', 'arcade, hangar, paint and back', path_);
    await c.close();
  };
  const S = Object.entries(SIZES); await Promise.all([0, 1].map(async k => { for (let i = k; i < S.length; i += 2) await walk(S[i]).catch(e => { bad++; console.log('WRONG', S[i][0], e.message.slice(0, 300)); }); })); await b.close(); srv.close(); console.log(`${n - bad} ok, ${bad} wrong`); process.exitCode = bad ? 1 : 0;
});
