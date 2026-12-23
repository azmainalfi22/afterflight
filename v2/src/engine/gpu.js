import * as THREE from 'three';
import { COMMON } from './glsl.js';

// Uniforms shared by reference between every material in the game.
export const U = {
  uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunE: { value: 20 }, uCamPos: { value: new THREE.Vector3() },
  uMieP: { value: new THREE.Vector4(.003996, .0044, 1.2, .8) },
  uTransLUT: { value: null }, uMultiLUT: { value: null }, uSkyLUT: { value: null }, uAmbientTex: { value: null }, uAPAtlas: { value: null },
  uHeightTex: { value: null }, uNormalTex: { value: null }, uAuxTex: { value: null }, uTerrShadow: { value: null },
  uCloudShadow: { value: null }, uCloudShadowP: { value: new THREE.Vector4(0, 0, 48000, 1) },
  uNoise2D: { value: null }, uSnow: { value: 1650 }, uWet: { value: 0 }, uRainHere: { value: 0 }, uDeck: { value: 0 }, uBolt: { value: new THREE.Vector3() }, uNight: { value: 0 }, uPower: { value: new THREE.Vector4(0, 0, 0, 0) }, uPowerL: { value: new THREE.Vector2(1, 1) },
  uReg: { value: [new THREE.Vector4(1e7, 1e7, 0, 0), new THREE.Vector4(1e7, 1e7, 0, 0)] },
  uCityMap: { value: null }, uCityBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uCityOn: { value: 0 }, uCityDepth: { value: null }, uRoofTex: { value: null }, uLaneTex: { value: null }, uLanes: { value: 0 }, uCityVP: { value: new THREE.Matrix4() },
  uCityGlow: { value: new THREE.Vector4(0, 0, 1, 0) },
  uLightP: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uLightC: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) },
};

// The lightest level leaves things out inside the shaders too: they are then built with LITE defined.
export const tier = { lite: false };
export const defines = () => tier.lite ? { LITE: 1 } : {};

const VERT = /* glsl */`out vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 1., 1.); }`;
const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const cam = new THREE.Camera();

export class Pass {
  constructor(frag, uniforms = {}, opts = {}) {
    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: COMMON + 'in vec2 vUv;\n' + frag,
      uniforms: { ...U, ...uniforms }, defines: defines(), depthTest: false, depthWrite: false, ...opts,
    });
    this.u = this.material.uniforms;
    this.mesh = new THREE.Mesh(tri, this.material); this.mesh.frustumCulled = false;
  }
  render(renderer, target, layer = 0) {
    renderer.setRenderTarget(target, layer);
    renderer.render(this.mesh, cam);
  }
}

export function rt(w, h, o = {}) {
  return new THREE.WebGLRenderTarget(w, h, {
    type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    depthBuffer: false, generateMipmaps: false, colorSpace: THREE.NoColorSpace, ...o,
  });
}
