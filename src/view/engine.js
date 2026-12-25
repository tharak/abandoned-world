// Renderer, camera, lights that always exist, and the final colour pass.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const Grade = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, hurt: { value: 0 }, near: { value: 0 }, lift: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float time, hurt, near, lift; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 d = vUv - 0.5;
      float edge = dot(d, d);
      // A gleaner close by tears the picture sideways, a little.
      float line = step(0.985 - near * 0.03, hash(vec2(floor(vUv.y * 90.0), floor(time * 14.0))));
      vec2 uv = vUv + vec2(line * near * 0.012, 0.0);
      float split = 0.0008 + near * 0.0035 + hurt * 0.003;
      vec3 c = vec3(texture2D(tDiffuse, uv + d * split * 2.0).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - d * split * 2.0).b);
      c = pow(max(c * lift, 0.0), vec3(0.94));
      c = mix(c, c * vec3(1.05, 0.98, 0.93), smoothstep(0.15, 0.8, c.r)); // warm lights, cool shadows
      c *= 1.0 - smoothstep(0.16, 0.62, edge) * 0.72;
      c += (hash(vUv * vec2(913.0, 677.0) + time) - 0.5) * (0.028 + near * 0.05);
      c = mix(c, vec3(0.55, 0.05, 0.02), hurt * smoothstep(0.08, 0.5, edge) * 0.75);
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
    this.scale = 1;
    this.focus = new THREE.Vector3();
    this.shake = 0;
    this.zoom = 1;
    this.time = 0;
    this.slow = 0;
    this.ray = new THREE.Raycaster();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.9);
    this.hitPoint = new THREE.Vector3();
    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 }));
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.55, 0.82);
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
    this.scale = 1;
    this.bloom.enabled = q !== 'low';
    this.resize();
  }

  resize() {
    const w = Math.max(1, this.canvas.clientWidth || innerWidth), h = Math.max(1, this.canvas.clientHeight || innerHeight);
    const cap = this.quality === 'low' ? 0.8 : this.quality === 'medium' ? 1.1 : 1.6;
    const ratio = Math.min(devicePixelRatio || 1, cap) * this.scale;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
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

  // Trade resolution for frame rate when the machine is struggling.
  watch(frameMs) {
    if (frameMs > 250) return;
    this.slow = this.slow * 0.96 + frameMs * 0.04;
    this.checked = (this.checked ?? 0) + 1;
    if (this.checked < 90) return;
    if (this.slow > 27 && this.scale > 0.6) { this.scale -= 0.15; this.checked = 0; this.resize(); }
  }

  render() {
    this.grade.uniforms.time.value = this.time % 100;
    this.renderer.info.autoReset = false;
    this.renderer.info.reset();
    this.composer.render();
  }
}
