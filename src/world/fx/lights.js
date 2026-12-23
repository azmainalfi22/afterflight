import { LIGHTS, FX_LIGHTS } from './common.js';

// Fires and flares that light their surroundings. Many can burn at once; the eight that matter most to the
// camera go into the uniforms each frame.
const N = 128;
export class Lights {
  constructor(shared) { this.pos = shared.uFxL.value; this.col = shared.uFxLC.value; this.uniforms = { uFxL: shared.uFxL, uFxLC: shared.uFxLC }; this.pit = { uPitL: shared.uPitL, uPitC: shared.uPitC }; this.sum = new Float32Array(6); this.f = new Float32Array(N * 12); this.i = 0; this.best = new Int32Array(LIGHTS); this.val = new Float32Array(LIGHTS); this.k = new Float32Array(N); }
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
  // The same lights as the pilot's cockpit gets them: one light from where most of it comes. It rises at once and fades softly, so a
  // firing gun is a glow and not a strobe. What comes from below stays outside.
  cabin(cam, dt, calm) {
    const S = this.sum.fill(0), p = cam.position, e = cam.matrixWorld.elements, L = this.pit.uPitL.value, C = this.pit.uPitC.value; for (let j = 0; j < LIGHTS; j++) {
      const c = this.col[j], q = this.pos[j]; if (c.w <= 0) continue; const x = q.x - p.x, y = q.y - p.y, z = q.z - p.z, d2 = x * x + y * y + z * z, d = Math.sqrt(d2) + .01; let k = Math.max(0, 1 - d2 / (q.w * q.w)) / (d2 + c.w); if (d < 14) k *= .12; const u = (x * e[4] + y * e[5] + z * e[6]) / d; k *= Math.min(1, Math.max(0, (u + .55) / .5));
      const w = k * (c.x + c.y + c.z); S[0] += c.x * k; S[1] += c.y * k; S[2] += c.z * k; S[3] += x / d * w; S[4] += y / d * w; S[5] += z / d * w; }
    const m = Math.max(S[0], S[1], S[2]), cap = (m > 0 ? 9 * (1 - Math.exp(-m / 9)) / m : 0) * (calm ? .35 : 1), up = 1 - Math.exp(-dt * (m * cap > Math.max(C.x, C.y, C.z) ? 45 : 11)); C.x += (S[0] * cap - C.x) * up; C.y += (S[1] * cap - C.y) * up; C.z += (S[2] * cap - C.z) * up; const l = Math.hypot(S[3], S[4], S[5]); if (l > 1e-4) { L.x += (S[3] / l - L.x) * up; L.y += (S[4] / l - L.y) * up; L.z += (S[5] / l - L.z) * up; }
  }
  clear() { for (let i = 0; i < N; i++) this.f[i * 12 + 7] = 0; }
}

// The cockpit's materials: the light above, with a sheen on frame and glass edges.
export function litInPit(mat, uniforms) {
  const was = mat.onBeforeCompile, key = mat.customProgramCacheKey(); mat.onBeforeCompile = (s, r) => { was?.call(mat, s, r); Object.assign(s.uniforms, uniforms);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uPitL, uPitC;').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ vec3 pn = inverseTransformDirection(normal, viewMatrix), pv = inverseTransformDirection(normalize(vViewPosition), viewMatrix), pl = uPitL / max(length(uPitL), .01), ph = normalize(pl + pv); float pd = max(0., dot(pn, pl) * .8 + .2); reflectedLight.directDiffuse += uPitC * pd * (diffuseColor.rgb + .03) * .7; reflectedLight.directSpecular += uPitC * pow(max(0., dot(pn, ph)), 28.) * .3 * pd; }'); };
  mat.customProgramCacheKey = () => 'pitlit' + key; return mat;
}

// Lets a MeshStandardMaterial or MeshPhysicalMaterial receive these lights. Call before its first use.
export function litByFx(mat, uniforms) {
  const was = mat.onBeforeCompile, key = mat.customProgramCacheKey(); mat.onBeforeCompile = (s, r) => { was?.call(mat, s, r); Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nout vec3 vFxP;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 fxW = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nfxW = instanceMatrix * fxW;\n#endif\nvFxP = (modelMatrix * fxW).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nin vec3 vFxP;\n' + FX_LIGHTS).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ vec3 e = fxLight(vFxP, inverseTransformDirection(normal, viewMatrix)); reflectedLight.directDiffuse += e * (diffuseColor.rgb + .12); }'); };
  mat.customProgramCacheKey = () => 'fxlit' + key; return mat;
}
