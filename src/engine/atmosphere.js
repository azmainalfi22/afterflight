import * as THREE from 'three';
import { ATMO, INTEGRATE } from './glsl.js';
import { Pass, U, rt } from './gpu.js';

const F = THREE.FloatType;

export class Atmosphere {
  constructor(renderer) {
    this.stale = true; this.seen = 0;
    this.r = renderer;
    this.trans = rt(256, 64); this.multi = rt(32, 32); this.sky = rt(192, 144); this.ap = rt(1024, 32); this.amb = rt(2, 1);
    U.uTransLUT.value = this.trans.texture; U.uMultiLUT.value = this.multi.texture; U.uSkyLUT.value = this.sky.texture;
    U.uAPAtlas.value = this.ap.texture; U.uAmbientTex.value = this.amb.texture;
    const g = { uGroundAlb: { value: .12 } };
    this.pTrans = new Pass(ATMO + `out vec4 o; void main(){
      float H = sqrt(RT*RT - RG*RG), rho = H * vUv.y, r = sqrt(rho*rho + RG*RG), a = RT - r, b = rho + H, d = a + vUv.x * (b - a);
      float mu = d == 0. ? 1. : clamp((H*H - rho*rho - d*d) / (2. * r * d), -1., 1.); vec3 od = vec3(0); float dt = d / 40.;
      for (int i = 0; i < 40; i++){ float t = (float(i) + .5) * dt, h = sqrt(r*r + t*t + 2.*r*mu*t) - RG; vec3 sR, e; float sM; mediumAt(max(h, 0.), sR, sM, e); od += e * dt; }
      o = vec4(exp(-od), 1.); }`);
    this.pMulti = new Pass(ATMO + /* glsl */`uniform float uGroundAlb; out vec4 o; void main(){
      vec2 q = (vUv - .5/32.) * 32./31.; float mu = q.x*2.-1., r = RG + saturate(q.y)*(RT-RG-.02) + .01; vec3 sun = vec3(sqrt(1.-mu*mu), mu, 0.);
      vec3 L2 = vec3(0), fms = vec3(0);
      for (int i=0;i<8;i++) for (int j=0;j<8;j++){
        float th = PI*(float(i)+.5)/4., ph = acos(1.-2.*(float(j)+.5)/8.); vec3 d = vec3(sin(ph)*cos(th), cos(ph), sin(ph)*sin(th));
        float tg = raySphere(r, d.y, RG), tt = raySphere(r, d.y, RT); bool hit = tg > 0.; float tm = hit ? tg : tt, dt = tm/20.; vec3 T = vec3(1);
        for (int k=0;k<20;k++){ vec3 p = vec3(0,r,0) + d*(float(k)+.3)*dt; float rr = length(p); vec3 sR, e; float sM; mediumAt(max(0.,rr-RG), sR, sM, e);
          vec3 sc = sR + sM, s = exp(-e*dt), iF = (sc - sc*s)/max(e,1e-7); fms += T*iF; vec3 S = sunTrans(rr, dot(p,sun)/rr)*sc/(4.*PI); L2 += T*(S-S*s)/max(e,1e-7); T *= s; }
        if (hit){ vec3 p = vec3(0,r,0)+d*tg; float ms = dot(normalize(p), sun); L2 += T*sunTrans(RG+.01, ms)*max(0.,ms)*uGroundAlb/PI; }
      }
      L2 /= 64.; fms /= 64.; o = vec4(L2/(1.-fms), 1.); }`, g);
    this.pSky = new Pass(ATMO + INTEGRATE + /* glsl */`out vec4 o; void main(){
      float r = RG + max(uCamPos.y, 10.)*.001, beta = acos(sqrt(max(0., r*r-RG*RG))/r), zh = PI-beta, v = (vUv.y - .5/144.)*144./143., vz;
      if (v < .5){ float c = 1.-2.*v; vz = zh*(1.-c*c); } else { float c = 2.*v-1.; vz = zh + beta*c*c; }
      float u = (vUv.x - .5/192.)*192./191., ca = -(u*u*2.-1.), sa = sqrt(max(0.,1.-ca*ca)), sz = sin(vz);
      vec3 sun = vec3(length(uSunDir.xz), uSunDir.y, 0.), d = vec3(sz*ca, cos(vz), sz*sa);
      float tg = v > .5 ? raySphere(r, d.y, RG) : -1., tm = tg > 0. ? tg : raySphere(r, d.y, RT); vec3 T;
      o = vec4(integrate(r, d, sun, tm, 32, T), 1.); }`, g);
    this.pAP = new Pass(ATMO + INTEGRATE + /* glsl */`uniform vec3 uRay[4]; out vec4 o; void main(){
      float x = vUv.x*32., i = floor(x); vec2 q = vec2(fract(x), vUv.y); q = (q - .5/32.)*32./31.;
      vec3 d = normalize(mix(mix(uRay[0],uRay[1],q.x), mix(uRay[2],uRay[3],q.x), q.y));
      float r = RG + max(uCamPos.y, 10.)*.001, t = 180.*pow((i+1.)/32., 2.); float tg = raySphere(r, d.y, RG-1.); if (tg > 0.) t = min(t, tg);
      vec3 T; vec3 L = integrate(r, d, uSunDir, t, 10 + int(i)/2, T); o = vec4(L, dot(T, vec3(1./3.))); }`,
      { ...g, uRay: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) } });
    this.pAmb = new Pass(ATMO + /* glsl */`out vec4 o; void main(){ vec3 s = vec3(0); float w = 0.; bool up = vUv.x < .5;
      for (int i=0;i<8;i++) for (int j=0;j<24;j++){ float a = 2.*PI*(float(j)+.5)/24., y = up ? sqrt((float(i)+.5)/8.) : (float(i)+.5)/8.*.8, q = sqrt(1.-y*y);
        s += texture(uSkyLUT, skyUV(vec3(cos(a)*q, y, sin(a)*q), RG+max(uCamPos.y,10.)*.001)).rgb; w += 1.; } o = vec4(s/w*PI, 1.); }`);
  }
  // Tables that only depend on the air itself: once per mission.
  bake() { this.pTrans.render(this.r, this.trans); this.pMulti.render(this.r, this.multi); }
  // The sky hangs on height and sun alone, so it can wait a few frames; a jump cannot.
  update(camera, sky = true, air = true) {
    const y = camera.position.y; if (this.stale || Math.abs(y - this.seen) > 60 + y * .04) sky = air = true; if (sky) { this.pSky.render(this.r, this.sky); this.pAmb.render(this.r, this.amb); this.seen = y; this.stale = false; } if (!air) return;
    const c = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    for (let i = 0; i < 4; i++) this.pAP.u.uRay.value[i].set(c[i][0], c[i][1], .5).unproject(camera).sub(camera.position).normalize();
    this.pAP.render(this.r, this.ap);
  }
  // The same optics on the CPU, for the light that falls on the aircraft.
  sunColor(altM, sunY, out) {
    const m = U.uMieP.value, RG = 6360, RT = 6460, r = RG + Math.max(altM, 1) / 1000;
    const mh = -Math.sqrt(1 - (RG / r) ** 2), vis = THREE.MathUtils.smoothstep(sunY - mh, -.006, .006), mu = Math.max(sunY, mh);
    const d = -r * mu + Math.sqrt(r * r * (mu * mu - 1) + RT * RT), n = 32; let a = 0, b = 0, c = 0;
    for (let i = 0; i < n; i++) {
      const f0 = (i / n) ** 2, f1 = ((i + 1) / n) ** 2, dt = (f1 - f0) * d, t = (f0 + f1) * .5 * d;
      const h = Math.max(0, Math.sqrt(r * r + t * t + 2 * r * mu * t) - RG);
      const R = Math.exp(-h / 8) * dt, M = Math.exp(-h / m.z) * (m.x + m.y) * dt, O = Math.max(0, 1 - Math.abs(h - 25) / 15) * dt;
      a += .005802 * R + M + .00065 * O; b += .013558 * R + M + .001881 * O; c += .0331 * R + M + .000085 * O;
    }
    return out.setRGB(Math.exp(-a) * vis, Math.exp(-b) * vis, Math.exp(-c) * vis);
  }
}
