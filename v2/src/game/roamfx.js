// What free roam puts into the sky: the ring that opens the slipstream, and the rings of light that rush past inside it.
import { Mesh, InstancedMesh, CircleGeometry, TorusGeometry, ShaderMaterial, AdditiveBlending, DoubleSide, Vector3, Quaternion, Matrix4, Color } from 'three';

const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), q1 = new Quaternion(), m1 = new Matrix4(), UP = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), COL = new Color(), N = 22, SPACE = 900;
export class RoamFx {
  constructor(g) { this.g = g; this.t = 0; this.open = 0; }
  build() {
    const s = this.g.engine.fx, m = this.disc = new Mesh(new CircleGeometry(1, 96), new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { t: { value: 0 }, k: { value: 0 } },
      vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      // light drawn inwards along spiral arms, brightest at the rim, clear enough in the middle to see the way
      fragmentShader: `varying vec2 p; uniform float t, k; float h(vec2 q){ return fract(sin(dot(q, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 q){ vec2 i = floor(q), f = fract(q); f *= f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
        void main(){ float r = length(p), a = atan(p.y, p.x); if (r > 1.) discard; float s = a * 3. / 3.14159 + log(max(r, .02)) * 2.6 - t * 1.6, arms = pow(.5 + .5 * sin(s * 3.14159), 5.), w = n(vec2(cos(a), sin(a)) * 3. + vec2(r * 5. + t * 1.3, -t * .4)); float rim = smoothstep(.90, .985, r) * smoothstep(1., .992, r), body = smoothstep(.12, .95, r); vec3 c = mix(vec3(.10, .42, 1.), vec3(.65, .92, 1.), arms * w); gl_FragColor = vec4((c * body * (.18 + 1.9 * arms * w) + vec3(.5, .85, 1.) * rim * 22.) * k, 1.); }` }));
    m.frustumCulled = false; m.visible = false; m.renderOrder = 3; s.add(m); this.hoops = this.g.fx.lightMesh(new TorusGeometry(1, .012, 5, 64), N); this.hoops.count = 0; this.hoops.frustumCulled = false;
  }
  update(dt, r) {
    const G = r.gateway, S = r.slip; if (!this.disc) { if (!G && !S) return; this.build(); } this.t += dt; const d = this.disc; this.open += ((G ? 1 : 0) - this.open) * Math.min(1, dt * 5);
    if (G) { this.at = G; } const A = this.at; d.visible = !!A && this.open > .02 && !S; if (d.visible) { d.position.set(A.x, A.y, A.z); d.quaternion.setFromAxisAngle(UP, -A.a); d.scale.setScalar(190 * this.open); d.material.uniforms.t.value = this.t; d.material.uniforms.k.value = this.open; } if (S) this.open = 0;
    const H = this.hoops; let n = 0; if (S) { const from = Math.ceil((S.d + 60) / SPACE); for (let i = 0; i < N; i++) { const q = (from + i) * SPACE; if (q > S.L - 1200) break; r.on(q, 0, 0, v1, v2); q1.setFromUnitVectors(Z, v2); m1.compose(v1, q1, v3.setScalar(300)); H.setMatrixAt(n, m1); const k = (1 - i / N) * (S.t < 1 ? S.t : 1), b = ((from + i) % 5 === 0 ? 15 : 5) * k * k; COL.setRGB(b * .25, b * .65, b); H.setColorAt(n++, COL); } }
    if (H.count || n) { H.count = n; H.visible = n > 0; H.instanceMatrix.needsUpdate = true; if (H.instanceColor) H.instanceColor.needsUpdate = true; }
  }
  off() { if (!this.disc) return; this.disc.visible = false; this.hoops.count = 0; this.at = null; this.open = 0; }
}
