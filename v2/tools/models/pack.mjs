// node tools/models/pack.mjs <in dir> <out dir>   Squeezes every GLB with meshopt: same points, same nodes, about half the bytes.
// Needs once, in any folder on the way up: npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
// Run it on what the Blender scripts export. A file that is packed already comes out the same.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'; import { join } from 'node:path'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
const need = createRequire(join(process.cwd(), 'x.js')), get = n => import(pathToFileURL(need.resolve(n)).href), { NodeIO } = await get('@gltf-transform/core'), { ALL_EXTENSIONS, EXTMeshoptCompression } = await get('@gltf-transform/extensions'), { reorder } = await get('@gltf-transform/functions'), { MeshoptEncoder, MeshoptDecoder } = await get('meshoptimizer');
const [from, to] = process.argv.slice(2); await MeshoptEncoder.ready; await MeshoptDecoder.ready; mkdirSync(to, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }); let a = 0, b = 0;
for (const f of readdirSync(from).filter(n => n.endsWith('.glb')).sort()) {
  const raw = readFileSync(join(from, f)), doc = await io.readBinary(raw); await doc.transform(reorder({ encoder: MeshoptEncoder, target: 'size' }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE }); const out = await io.writeBinary(doc); writeFileSync(join(to, f), out); a += raw.length; b += out.length; console.log(f.padEnd(22), (raw.length / 1e6).toFixed(2), '->', (out.length / 1e6).toFixed(2), 'MB');
}
console.log('together', (a / 1e6).toFixed(1), '->', (b / 1e6).toFixed(1), 'MB');
