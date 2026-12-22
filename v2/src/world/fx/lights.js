import { LIGHTS, FX_LIGHTS } from './common.js';

// Fires and flares that light their surroundings. Many can burn at once; the eight that matter most to the
// camera go into the uniforms each frame.
const N = 128;
export class Lights {
  constructor(shared) { this.pos = shared.uFxL.value; this.col = shared.uFxLC.value; this.uniforms = { uFxL: shared.uFxL, uFxLC: shared.uFxLC }; this.f = new Float32Array(N * 12); this.i = 0; this.best = new Int32Array(LIGHTS); this.val = new Float32Array(LIGHTS); this.k = new Float32Array(N); }
  // r, g, b: radiant intensity (radiance x area). size: radius of the fire. fall: how fast it dies, 1/s. Returns a slot for `move`.
  add(now, life, x, y, z, r, g, b, size, fall, rise = .015, flick = 0) { const i = this.i, k = i * 12, f = this.f; this.i = (i + 1) % N; f[k] = x; f[k + 1] = y; f[k + 2] = z; f[k + 3] = now; f[k + 4] = r; f[k + 5] = g; f[k + 6] = b; f[k + 7] = life; f[k + 8] = size; f[k + 9] = fall; f[k + 10] = rise; f[k + 11] = flick; return i; }
  move(i, x, y, z) { const k = i * 12; this.f[k] = x; this.f[k + 1] = y; this.f[k + 2] = z; }
  flush(now, cam) {
    const { f, best, val, k: K } = this; best.fill(-1); val.fill(0);
    for (let i = 0; i < N; i++) {
      const k = i * 12, t = now - f[k + 3]; if (f[k + 7] <= 0 || t < 0) continue; if (t > f[k + 7]) { f[k + 7] = 0; continue; }
      const u = t / f[k + 7]; let e = Math.min(1, t / f[k + 10] + .2) * Math.exp(-t * f[k + 9]) * (1 - u * u); if (f[k + 11]) e *= 1 - f[k + 11] * (.5 + .5 * Math.sin(now * 71 + i * 9) * Math.sin(now * 43 + i * 5)); K[i] = e;
      const dx = f[k] - cam.x, dy = f[k + 1] - cam.y, dz = f[k + 2] - cam.z, v = e * (f[k + 4] + f[k + 5] + f[k + 6]) / (dx * dx + dy * dy + dz * dz + 400); let j = LIGHTS - 1; if (v <= val[j]) continue; while (j > 0 && val[j - 1] < v) { val[j] = val[j - 1]; best[j] = best[j - 1]; j--; } val[j] = v; best[j] = i;
    }
    for (let j = 0; j < LIGHTS; j++) {
      const i = best[j]; if (i < 0) { this.col[j].set(0, 0, 0, 0); continue; } const k = i * 12, e = K[i], I = Math.max(f[k + 4], f[k + 5], f[k + 6]) * e;
      this.pos[j].set(f[k], f[k + 1], f[k + 2], Math.sqrt(I / .01) + f[k + 8] * 4); this.col[j].set(f[k + 4] * e, f[k + 5] * e, f[k + 6] * e, f[k + 8] * f[k + 8]);   // reach: until it adds no more than a hundredth
    }
  }
  clear() { for (let i = 0; i < N; i++) this.f[i * 12 + 7] = 0; }
}

// Lets a MeshStandardMaterial or MeshPhysicalMaterial receive these lights. Call before its first use.
export function litByFx(mat, uniforms) {
  const was = mat.onBeforeCompile; mat.onBeforeCompile = (s, r) => { was?.call(mat, s, r); Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nout vec3 vFxP;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 fxW = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nfxW = instanceMatrix * fxW;\n#endif\nvFxP = (modelMatrix * fxW).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nin vec3 vFxP;\n' + FX_LIGHTS).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ vec3 e = fxLight(vFxP, inverseTransformDirection(normal, viewMatrix)); reflectedLight.directDiffuse += e * (diffuseColor.rgb + .12); }'); };
  mat.customProgramCacheKey = () => 'fxlit' + (was ? was.toString().length : ''); return mat;
}
