// Renders the sounds off the main thread and hands them over one by one.
import { RECIPES } from './synth.js';
onmessage = ({ data }) => { for (const n of data) { try { const s = RECIPES[n](); postMessage({ n, sr: s.sr, ch: s.ch, loop: !!s.loop }, s.ch.map(b => b.buffer)); } catch (e) { postMessage({ n, error: String(e) }); } } postMessage({ end: true }); };
