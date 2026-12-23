// node tools/page.mjs [check]   Writes the two parts of index.html that repeat the code: the loading page as menu.js draws it, and the list of scripts to fetch at once.
// Run it after a script is added or the loading page changes. "check" only says whether it is up to date.
import { readFileSync, writeFileSync } from 'node:fs'; import { dirname, join, relative, normalize } from 'node:path'; import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), read = f => readFileSync(join(root, f), 'utf8');
const menu = read('src/ui/menu.js'), a = menu.indexOf('p_loading() {'), body = menu.slice(a, menu.indexOf('\n', menu.indexOf('</section>`; }', a))), page = new Function(`return ({ ${body} }).p_loading()`)();
const seen = new Set(); (function walk(f) { if (seen.has(f)) return; seen.add(f); for (const m of read(f).matchAll(/^\s*(?:import|export)\b[^'"\n]*?from\s*['"](\.[^'"]+)['"]|^\s*import\s*['"](\.[^'"]+)['"]/gm)) walk(normalize(join(dirname(f), m[1] || m[2]))); })('src/main.js');
const links = ['vendor/three.min.js', ...[...seen].filter(f => f !== 'src/main.js')].map(f => `<link rel="modulepreload" href="${f}">`).join('');
const was = read('index.html'), put = (s, n, v) => s.replace(new RegExp(`(<!--${n}-->).*?(<!--/${n}-->)`, 's'), (_, x, y) => x + v + y), now = put(put(was, 'scripts', links), 'loading', page);
if (process.argv[2] === 'check') { console.log(now === was ? 'index.html is up to date' : 'index.html is OLD: run node tools/page.mjs'); process.exit(now === was ? 0 : 1); } writeFileSync(join(root, 'index.html'), now); console.log(links.split('<link').length - 1, 'scripts,', page.length, 'letters of loading page');
