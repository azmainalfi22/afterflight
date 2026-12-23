import { GLTFLoader } from 'three';
import { MeshoptDecoder } from '../../vendor/meshopt_decoder.module.js';

// One loader for every model. Files are packed with meshopt (tools/models/pack.mjs) and unpacked in a worker, so the picture keeps moving meanwhile.
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); let workers = false;
/** The widest texture worth keeping. A weak graphics card gets smaller ones: four 2048 maps of one hull take 85 MB of its memory. Set by the engine's quality. */
export const limit = { size: 4096 };

const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'];
async function shrink(root, size) {
  const all = new Set(); root.traverse(o => { for (const m of [o.material].flat()) if (m) for (const k of MAPS) if (m[k]?.image?.width > size) all.add(m[k].source); });
  await Promise.all([...all].map(async s => { const i = s.data, k = size / Math.max(i.width, i.height); try { const b = await createImageBitmap(i, { resizeWidth: Math.round(i.width * k), resizeHeight: Math.round(i.height * k), resizeQuality: 'medium', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); s.data = b; s.needsUpdate = true; i.close?.(); } catch { /* an old browser keeps the large one */ } }));
}

/** Fetch and unpack one file. onProgress(bytes so far, bytes in all or 0). least: a width its textures need whatever the limit, for lettering in a cockpit. */
export async function glb(url, onProgress, least = 0) {
  if (!workers) { workers = true; try { MeshoptDecoder.useWorkers(2); } catch { /* then it is done here */ } }
  const g = await loader.loadAsync(url, onProgress && (e => onProgress(e.loaded, e.lengthComputable ? e.total : 0))); const size = Math.max(limit.size, least); if (size < 4096) await shrink(g.scene, size); return g;
}
