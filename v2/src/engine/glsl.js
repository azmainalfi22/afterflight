// Shared GLSL. Everything that lights the world reads the same sun, the same
// atmosphere tables and the same cloud shadows, which is what makes separate
// systems (terrain, sea, cloud, aircraft) sit in one picture.

export const COMMON = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D;
#define PI 3.14159265359
#define saturate(x) clamp(x, 0.0, 1.0)
const float EARTH_K = 7.86e-8;            // 1 / (2 R), metres: how far the world drops away
uniform float uTime;
uniform vec3 uSunDir, uCamPos;
uniform float uSunE, uNight;
float remap(float v, float a, float b, float c, float d){ return c + (v - a) * (d - c) / (b - a); }
float hash12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
// City power, 0..1. A front moves outwards or inwards block by block; the blocks at the front flicker, and flare as they come back.
uniform vec4 uPower; uniform vec2 uPowerL;     // centre x, z, radius of the front, flare; power inside, outside
float cityPower(vec2 xz){
  if (uPowerL.x == uPowerL.y) return uPowerL.x; vec2 b = floor(xz / 150.); float h = hash12(b), d = length(xz - uPower.xy) + (h - .5) * 620. - uPower.z, k = step(0., d), near = exp(-d * d / 9.0e4);
  k = mix(k, step(.5, fract(sin(floor(uTime * 17.) * 12.99 + h * 78.2) * 43758.5)), step(.45, near) * step(.35, h)); return mix(uPowerL.x, uPowerL.y, k) + uPower.w * exp(-max(0., -d) / 420.) * step(d, 0.);
}
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float hg(float c, float g){ float g2 = g * g; return (1. - g2) / (4. * PI * pow(max(1e-4, 1. + g2 - 2. * g * c), 1.5)); }
`;

// Hillaire 2020: "A Scalable and Production Ready Sky and Atmosphere". Units: km.
export const ATMO = /* glsl */`
const float RG = 6360.0, RT = 6460.0;
uniform vec4 uMieP;                       // scattering, absorption, scale height, g
uniform sampler2D uTransLUT, uMultiLUT, uSkyLUT, uAmbientTex;
void mediumAt(float h, out vec3 sR, out float sM, out vec3 ext){
  float dR = exp(-h / 8.0), dM = exp(-h / uMieP.z), dO = max(0., 1. - abs(h - 25.) / 15.);
  sR = vec3(5.802, 13.558, 33.1) * 1e-3 * dR; sM = uMieP.x * dM;
  ext = sR + (uMieP.x + uMieP.y) * dM + vec3(.650, 1.881, .085) * 1e-3 * dO;
}
float raySphere(float r, float mu, float R){        // distance from radius r along zenith-cosine mu
  float d = r * r * (mu * mu - 1.) + R * R; if (d < 0.) return -1.;
  float s = sqrt(d), a = -r * mu - s, b = -r * mu + s; return a > 0. ? a : (b > 0. ? b : -1.);
}
vec2 transUV(float r, float mu){
  float H = sqrt(RT * RT - RG * RG), rho = sqrt(max(0., r * r - RG * RG));
  float d = max(0., -r * mu + sqrt(max(0., r * r * (mu * mu - 1.) + RT * RT)));
  float a = RT - r, b = rho + H; return vec2((d - a) / (b - a), rho / H);
}
vec3 sunTrans(float r, float mu){
  float mh = -sqrt(max(0., 1. - (RG / r) * (RG / r)));
  return texture(uTransLUT, transUV(r, max(mu, mh))).rgb * smoothstep(-.006, .006, mu - mh);
}
vec3 sunAtAlt(float metres){ return sunTrans(RG + max(metres, 1.) * .001, uSunDir.y) * uSunE; }
vec2 skyUV(vec3 d, float r){
  float beta = acos(clamp(sqrt(max(0., r * r - RG * RG)) / r, 0., 1.)), zh = PI - beta, vz = acos(clamp(d.y, -1., 1.)), v;
  if (vz < zh) v = min((1. - sqrt(max(0., 1. - vz / zh))) * .5, .5 - .5 / 144.);
  else v = max(sqrt(max(0., (vz - zh) / beta)) * .5 + .5, .5 + .5 / 144.);
  vec2 a = d.xz / max(1e-5, length(d.xz)), b = uSunDir.xz / max(1e-5, length(uSunDir.xz));
  float u = sqrt(max(0., -dot(a, b) * .5 + .5));
  return vec2(mix(.5 / 192., 1. - .5 / 192., u), mix(.5 / 144., 1. - .5 / 144., v));
}
vec3 skyColor(vec3 d){ return texture(uSkyLUT, skyUV(d, RG + max(uCamPos.y, 10.) * .001)).rgb * uSunE; }
uniform float uDeck; uniform vec3 uBolt;   // closed cloud overhead 0..1; lightning, for the instant it lasts
vec3 greyed(vec3 a, float k){ return mix(a, dot(a, vec3(.25, .60, .15)) * vec3(.60, .66, .74), uDeck * k) + uBolt; }
vec3 ambientUp(){ return greyed(texelFetch(uAmbientTex, ivec2(0), 0).rgb * uSunE, 1.); }
vec3 ambientSide(){ return greyed(texelFetch(uAmbientTex, ivec2(1, 0), 0).rgb * uSunE, .7); }
// What a mirror sees up there: under a closed deck the grey of its base instead of the blue behind it.
vec3 skyMirror(vec3 d){ vec3 s = skyColor(d); return uDeck > 0. ? mix(s, ambientUp() * .30, uDeck * smoothstep(.0, .22, d.y)) : s; }
`;

export const INTEGRATE = /* glsl */`
uniform float uGroundAlb;
vec3 multiScat(float r, float mu){ return texture(uMultiLUT, vec2(mu * .5 + .5, saturate((r - RG) / (RT - RG))) * (31. / 32.) + .5 / 32.).rgb; }
// Returns in-scattered light for a sun of unit illuminance; T is what survives.
vec3 integrate(float r0, vec3 d, vec3 sun, float tMax, int N, out vec3 T){
  float c = dot(d, sun), pR = 3. / (16. * PI) * (1. + c * c), pM = hg(c, uMieP.w) * .92 + hg(c, .3) * .08;
  vec3 L = vec3(0); T = vec3(1);
  float prev = 0.;
  for (int i = 0; i < N; i++){
    float a = (float(i) + 1.) / float(N), t1 = tMax * a * a, dt = t1 - prev, t = prev + dt * .5; prev = t1;
    vec3 p = vec3(0., r0, 0.) + d * t; float r = length(p), mu = dot(p, sun) / r;
    vec3 sR, ext; float sM; mediumAt(max(0., r - RG), sR, sM, ext);
    vec3 S = sunTrans(r, mu) * (sR * pR + sM * pM) + multiScat(r, mu) * (sR + sM);
    vec3 s = exp(-ext * dt);
    L += T * (S - S * s) / max(ext, 1e-7); T *= s;
  }
  return L;
}
`;

// Aerial perspective: a small frustum-shaped volume stored as a strip of tiles.
export const AERIAL = /* glsl */`
uniform sampler2D uAPAtlas;
const float AP_MAX = 180.0, AP_N = 32.0;
vec4 aerial(vec2 suv, float km){
  float s = sqrt(min(km, AP_MAX) / AP_MAX) * AP_N - 1., i = clamp(floor(s), 0., AP_N - 2.), f = clamp(s - i, 0., 1.);
  float x = clamp(suv.x * AP_N, .5, AP_N - .5) / AP_N;
  vec4 a = texture(uAPAtlas, vec2((i + x) / AP_N, suv.y)), b = texture(uAPAtlas, vec2((i + 1. + x) / AP_N, suv.y));
  vec4 r = mix(a, b, f);
  if (s < 0.) r = mix(vec4(0, 0, 0, 1), a, (s + 1.) * (s + 1.));
  return vec4(r.rgb * uSunE, r.a);
}
`;

// Two regions of the world are resident at once, side by side in each atlas.
export const HEIGHT = /* glsl */`
uniform sampler2D uHeightTex, uNormalTex, uAuxTex, uTerrShadow;
uniform vec4 uReg[2];                      // centre x, z; 1 = city
const float WORLD = 40960.0, HN = 2048.0;
vec3 regionUV(vec2 xz){                    // atlas uv and region index; index < 0 over the open ocean
  for (int i = 0; i < 2; i++){ vec2 l = (xz - uReg[i].xy) / WORLD; if (max(abs(l.x), abs(l.y)) < .4995) return vec3((l.x + .5 + float(i)) * .5, l.y + .5, float(i)); }
  return vec3(0., 0., -1.);
}
float heightAt(vec2 xz){
  for (int i = 0; i < 2; i++){
    vec2 p = ((xz - uReg[i].xy) / WORLD + .5) * HN - .5, k = floor(p), f = p - k;
    if (any(lessThan(k, vec2(0.))) || any(greaterThan(k, vec2(HN - 2.)))) continue;
    ivec2 q = ivec2(k) + ivec2(i * 2048, 0);
    float a = texelFetch(uHeightTex, q, 0).r, b = texelFetch(uHeightTex, q + ivec2(1, 0), 0).r;
    float c = texelFetch(uHeightTex, q + ivec2(0, 1), 0).r, d = texelFetch(uHeightTex, q + ivec2(1, 1), 0).r;
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  return -198.;
}
float terrainShadow(vec2 xz){ vec3 r = regionUV(xz); return r.z < 0. ? 1. : textureLod(uTerrShadow, r.xy, 0.).r; }
`;

// The real city: a painted street plan (R roads, G parks, B water) and a sun
// depth map that puts the shadow of every building on every other.
export const CITY = /* glsl */`
precision highp sampler2DShadow;
uniform sampler2D uCityMap; uniform vec4 uCityBox; uniform sampler2DShadow uCityDepth; uniform mat4 uCityVP; uniform float uCityOn;
vec4 cityMap(vec2 xz){                     // a = how far inside the mapped area
  vec2 u = (xz - uCityBox.xy) / uCityBox.zw; vec2 e = min(u, 1. - u); float k = uCityOn * smoothstep(0., .012, min(e.x, e.y));
  return k > 0. ? vec4(texture(uCityMap, u).rgb, k) : vec4(0);
}
uniform sampler2D uRoofTex;              // how much building stands around a spot, in metres
float roofMass(vec2 xz, float lod){ vec2 u = (xz - uCityBox.xy) / uCityBox.zw, e = abs(u - .5); return uCityOn > 0. && max(e.x, e.y) < .5 ? textureLod(uRoofTex, u, lod).r * 510. : 0.; }
float cityShadow(vec3 p, vec3 n){
  if (uCityOn <= 0. || uSunDir.y < 0.) return 1.; vec4 q = uCityVP * vec4(p + n * 1.6, 1.); vec3 c = q.xyz * .5 + .5; vec2 e = abs(q.xy); float k = smoothstep(.98, .86, max(e.x, e.y)); if (k <= 0. || c.z >= 1.) return 1.;
  vec2 t = 1. / vec2(textureSize(uCityDepth, 0)); float s = 0.; c.z -= .0006;
  #ifdef LITE
  return mix(1., texture(uCityDepth, vec3(c.xy, c.z - .0012)), k);
  #endif
  s += texture(uCityDepth, vec3(c.xy + t * vec2(-.8, -.3), c.z)) + texture(uCityDepth, vec3(c.xy + t * vec2(.3, -.8), c.z)) + texture(uCityDepth, vec3(c.xy + t * vec2(.8, .3), c.z)) + texture(uCityDepth, vec3(c.xy + t * vec2(-.3, .8), c.z));
  return mix(1., s * .25, k);
}
`;

// Explosions and flares light whatever is near them.
export const LIGHTS = /* glsl */`
uniform vec4 uLightP[8], uLightC[8];
vec3 pointLights(vec3 p, vec3 n){
  vec3 s = vec3(0);
  for (int i = 0; i < 8; i++){ if (uLightC[i].w <= 0.) continue; vec3 d = uLightP[i].xyz - p; float q = dot(d, d), r = uLightP[i].w; if (q > r * r) continue;
    float a = 1. - q / (r * r); s += uLightC[i].rgb * a * a / (q + uLightC[i].w) * saturate(dot(n, d) / sqrt(q + 1.) * .8 + .2); }
  return s;
}
`;

export const CLOUD_SHADOW = /* glsl */`
uniform sampler2D uCloudShadow; uniform vec4 uCloudShadowP;   // centre xz, extent, strength
float cloudShadow(vec3 p){
  vec2 q = p.xz - uSunDir.xz / max(uSunDir.y, .06) * p.y;
  vec2 uv = (q - uCloudShadowP.xy) / uCloudShadowP.z + .5;
  vec2 e = smoothstep(vec2(.5), vec2(.42), abs(uv - .5));
  return mix(1., texture(uCloudShadow, uv).r, e.x * e.y * uCloudShadowP.w);
}
`;

export const TILE_NOISE = /* glsl */`
vec3 h3(vec3 p){ uvec3 q = uvec3(ivec3(p)) * uvec3(1597334673u, 3812015801u, 2798796415u); uint n = (q.x ^ q.y ^ q.z);
  uvec3 r = n * uvec3(1597334673u, 3812015801u, 2798796415u); return vec3(r) * (1. / 4294967295.); }
float perlin(vec3 x, float P){
  vec3 i = floor(x), f = x - i, u = f * f * f * (f * (f * 6. - 15.) + 10.); float v[8];
  for (int k = 0; k < 8; k++){ vec3 o = vec3(k & 1, (k >> 1) & 1, (k >> 2) & 1); v[k] = dot(h3(mod(i + o, P)) * 2. - 1., f - o); }
  return mix(mix(mix(v[0], v[1], u.x), mix(v[2], v[3], u.x), u.y), mix(mix(v[4], v[5], u.x), mix(v[6], v[7], u.x), u.y), u.z);
}
float worley(vec3 x, float P){
  vec3 i = floor(x), f = x - i; float m = 1e4;
  for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int c = -1; c <= 1; c++){
    vec3 o = vec3(a, b, c), d = o + h3(mod(i + o, P)) - f; m = min(m, dot(d, d)); }
  return 1. - saturate(sqrt(m));
}
float pfbm(vec3 p, float P, int o){ float a = 1., s = 0., n = 0.; for (int i = 0; i < o; i++){ s += a * perlin(p * P, P); n += a; a *= .55; P *= 2.; } return s / n; }
float wfbm(vec3 p, float P){ return worley(p * P, P) * .625 + worley(p * P * 2., P * 2.) * .25 + worley(p * P * 4., P * 4.) * .125; }
`;
