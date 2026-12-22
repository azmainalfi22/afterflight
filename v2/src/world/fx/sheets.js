import * as THREE from 'three';
import { Pass, rt } from '../../engine/gpu.js';

// Baked simulations (tools/fx). Every sheet becomes two textures: how the smoke answers light from
// right, left, up, down / front, back, opacity, heat. Stored as square roots to keep dark detail.
export const SHEETS = { fire: { cols: 8, rows: 8 }, puff: { cols: 8, rows: 8 }, splash: { cols: 8, rows: 4 }, trail: { cols: 1, rows: 10 } };

const blank = () => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t; };

export function sheetUniforms() { const u = {}; for (const k in SHEETS) { u[k + 'A'] = { value: blank() }; u[k + 'B'] = { value: blank() }; } return u; }

async function image(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  const b = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), t = new THREE.Texture(b);
  t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return t;
}

export async function loadSheets(renderer, uniforms, shrink = 1) {
  const base = new URL('../../../assets/fx/', import.meta.url);
  // three pictures per sheet: rgb = right, left, up / down, front, back / a grey one with opacity above heat
  const join = new Pass(/* glsl */`uniform sampler2D t0, t1, t2; uniform int uPart; out vec4 o; void main(){ vec2 u = vec2(vUv.x, 1. - vUv.y); vec3 a = texture(t0, u).rgb, b = texture(t1, u).rgb; float h = u.y * .5; vec2 k = vec2(texture(t2, vec2(u.x, h)).r, texture(t2, vec2(u.x, h + .5)).r); o = uPart == 0 ? vec4(a, b.r) : vec4(b.gb, k); }`, { t0: { value: null }, t1: { value: null }, t2: { value: null }, uPart: { value: 0 } });
  await Promise.all(Object.keys(SHEETS).map(async k => {
    const t = await Promise.all([0, 1, 2].map(i => image(new URL(`${k}-${i}.webp`, base)))), w = t[0].image.width / shrink, h = t[0].image.height / shrink, was = renderer.getRenderTarget();
    for (let p = 0; p < 2; p++) {
      const o = rt(w, h, { type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, wrapS: k === 'trail' ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping, anisotropy: k === 'trail' ? 4 : 1 });
      join.u.t0.value = t[0]; join.u.t1.value = t[1]; join.u.t2.value = t[2]; join.u.uPart.value = p; join.render(renderer, o); uniforms[k + (p ? 'B' : 'A')].value = o.texture;
    }
    renderer.setRenderTarget(was); t.forEach(x => { x.image.close(); x.dispose(); });
  }));
}

// Shading of one point of a sheet, for the fragment stage. L: six light colours from the vertex stage.
export const SIX = /* glsl */`
flat in vec3 vL0, vL1, vL2, vL3, vL4, vL5;
vec3 six(vec4 a, vec2 b){ a *= a; b *= b; return vL0 * a.x + vL1 * a.y + vL2 * a.z + vL3 * a.w + vL4 * b.x + vL5 * b.y; }
`;
export const SIX_OUT = /* glsl */`flat out vec3 vL0, vL1, vL2, vL3, vL4, vL5; void put(vec3 l[6]){ vL0 = l[0]; vL1 = l[1]; vL2 = l[2]; vL3 = l[3]; vL4 = l[4]; vL5 = l[5]; }
`;
