// Lets Node resolve the bare `three` import the way the browser's import map does, and gives a tiny test runner.
import { registerHooks } from 'node:module';
const three = new URL('../../vendor/three.min.js', import.meta.url).href;
registerHooks({ resolve(s, c, next) { return s === 'three' ? { url: three, shortCircuit: true, format: 'module' } : next(s, c); } });
let bad = 0, n = 0;
export function check(name, value, lo, hi, unit = '') { n++; const ok = value >= lo && value <= hi; if (!ok) bad++; console.log(`${ok ? '  ok  ' : ' FAIL '} ${name.padEnd(46)} ${typeof value === 'number' ? +value.toFixed(2) : value} ${unit}  [${lo} .. ${hi}]`); return ok; }
export function yes(name, v, note = '') { n++; if (!v) bad++; console.log(`${v ? '  ok  ' : ' FAIL '} ${name} ${note}`); return !!v; }
export function done() { console.log(bad ? `\n${bad} of ${n} checks FAILED` : `\nall ${n} checks passed`); process.exitCode = bad ? 1 : 0; }
