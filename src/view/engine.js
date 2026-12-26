// Renderer, camera, lights that always exist, and the final colour pass.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// The last pass keeps the picture clean: a light sharpen, a soft vignette, and
// a coloured edge for the two things you must notice. No grain, no fringing.
const Grade = {
  uniforms: { tDiffuse: { value: null }, texel: { value: new THREE.Vector2(1, 1) }, sharp: { value: 0.28 }, hurt: { value: 0 }, near: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 texel; uniform float sharp, hurt, near; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb, s = texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).rgb;
      vec3 e = texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb, w = texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).rgb;
      vec3 lo = min(c, min(min(n, s), min(e, w))), hi = max(c, max(max(n, s), max(e, w)));
      c = clamp(c + (c * 4.0 - n - s - e - w) * sharp, lo, hi); // clamped, so edges get no halo
      vec2 d = vUv - 0.5;
      float edge = dot(d, d);
      c *= 1.0 - smoothstep(0.2, 0.7, edge) * 0.5;
      c = mix(c, vec3(0.62, 0.42, 0.95), near * smoothstep(0.14, 0.5, edge) * 0.34);
      c = mix(c, vec3(0.62, 0.06, 0.03), hurt * smoothstep(0.1, 0.5, edge) * 0.7);
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.camera = new THREE.PerspectiveCamera(36, 1, 1, 160);
    this.scene = new THREE.Scene();
    this.quality = 'high';
    this.strain = 0; // 0 fine .. 4 struggling
    this.focus = new THREE.Vector3();
    this.shake = 0;
    this.zoom = 1;
    this.time = 0;
    this.slow = 0;
    this.ray = new THREE.Raycaster();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.9);
    this.hitPoint = new THREE.Vector3();
    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.26, 0.3, 1);
    this.grade = new ShaderPass(Grade);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.composer.addPass(this.grade);
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  setQuality(q) {
    this.quality = q;
    this.strain = 0;
    this.bloom.enabled = q !== 'low';
    this.resize();
  }

  resize() {
    const w = Math.max(1, this.canvas.clientWidth || innerWidth), h = Math.max(1, this.canvas.clientHeight || innerHeight);
    // Never draw fewer pixels than the page has, however slow the machine.
    const dpr = devicePixelRatio || 1, cap = this.quality === 'high' ? 2 : 1.5;
    const ratio = Math.max(Math.min(dpr, 1), Math.min(dpr, cap) * (this.strain >= 4 ? 0.7 : this.strain >= 3 ? 0.85 : 1));
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    this.grade.uniforms.texel.value.set(1 / (w * ratio), 1 / (h * ratio));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.w = w;
    this.h = h;
  }

  swap(scene) {
    this.scene = scene;
    this.renderPass.scene = scene;
  }

  // Narrow screens pull back so the sides stay visible.
  get distance() {
    const a = this.camera.aspect;
    return (a < 1 ? 31 : a < 1.4 ? 28 : 25.5) * this.zoom;
  }

  frame(dt, target) {
    this.time += dt;
    this.focus.lerp(target, 1 - Math.exp(-dt * 6));
    this.shake = Math.max(0, this.shake - dt * 2.6);
    const s = this.shake * this.shake * 0.7, t = this.time * 40;
    const d = this.distance;
    this.camera.position.set(this.focus.x + Math.sin(t * 1.1) * s, d * 0.845, this.focus.z + d * 0.535 + Math.cos(t * 1.3) * s);
    this.camera.lookAt(this.focus.x + Math.sin(t) * s * 0.4, 0.4, this.focus.z);
  }

  jump(x, z) { this.focus.set(x, 0, z); }

  toWorld(sx, sy) {
    const ndc = { x: (sx / this.w) * 2 - 1, y: -(sy / this.h) * 2 + 1 };
    this.ray.setFromCamera(ndc, this.camera);
    return this.ray.ray.intersectPlane(this.plane, this.hitPoint) ? { x: this.hitPoint.x, y: this.hitPoint.z } : null;
  }

  toScreen(x, y, h = 0) {
    const v = new THREE.Vector3(x, h, y).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h, behind: v.z > 1 };
  }

  // On a struggling machine give up effects first and extra pixels last.
  // 1: squad lamp shadows, 2: glow and moon shadows, 3 and 4: pixel density.
  watch(frameMs) {
    if (frameMs > 250) return;
    this.slow = this.slow * 0.96 + frameMs * 0.04;
    this.checked = (this.checked ?? 0) + 1;
    if (this.checked < 90 || this.slow <= 27 || this.strain >= 4) return;
    this.strain++;
    this.checked = 0;
    if (this.strain >= 2) this.bloom.enabled = false;
    if (this.strain >= 3) this.resize();
  }

  render() {
    this.renderer.info.autoReset = false;
    this.renderer.info.reset();
    this.composer.render();
  }
}
