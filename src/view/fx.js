// Short-lived things: tracers, sparks, smoke, splats, rings.
import * as THREE from 'three';
import { splatTexture, dotTexture } from './textures.js';

const R = Math.random;

class Motes {
  constructor(max, tex, blending) {
    this.max = max;
    this.list = [];
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('tint', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, px: { value: 900 } },
      transparent: true, depthWrite: false, blending,
      vertexShader: 'attribute vec4 tint; attribute float size; uniform float px; varying vec4 vC; void main(){ vC = tint; vec4 v = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = size * px / -v.z; }',
      fragmentShader: 'uniform sampler2D map; varying vec4 vC; void main(){ gl_FragColor = vC * vec4(1.0, 1.0, 1.0, texture2D(map, gl_PointCoord).a); }',
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
  }

  add(p) { if (this.list.length >= this.max) this.list.shift(); p.age = 0; this.list.push(p); }

  update(dt) {
    let n = 0;
    this.list = this.list.filter((p) => (p.age += dt) < p.life);
    for (const p of this.list) {
      p.vy -= (p.g ?? 0) * dt;
      const drag = Math.exp(-dt * (p.drag ?? 1));
      p.vx *= drag; p.vy *= drag; p.vz *= drag;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.03) { p.y = 0.03; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; }
      const k = p.age / p.life, i = n++;
      this.pos.set([p.x, p.y, p.z], i * 3);
      this.col.set([p.r, p.gr, p.b, p.a * (p.fadeIn ? Math.min(1, k * 6) : 1) * (1 - k)], i * 4);
      this.size[i] = p.s0 + (p.s1 - p.s0) * k;
    }
    const g = this.points.geometry;
    g.setDrawRange(0, n);
    for (const a of ['position', 'tint', 'size']) g.attributes[a].needsUpdate = true;
  }
}

export class Fx {
  constructor() {
    this.group = new THREE.Group();
    const dot = dotTexture();
    this.hot = new Motes(700, dot, THREE.AdditiveBlending);
    this.smoke = new Motes(420, dot, THREE.NormalBlending);
    this.group.add(this.smoke.points, this.hot.points);

    this.tracers = [];
    this.beam = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.035, 0.035), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 60);
    this.beam.frustumCulled = false;
    this.beam.count = 0;
    this.beam.setColorAt(0, new THREE.Color(1, 1, 1));
    this.group.add(this.beam);

    // Splats: a ring buffer of flat quads, four shapes each, coloured per use.
    this.SPLATS = 420;
    const q = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    for (const k of ['cell', 'gone']) q.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(this.SPLATS), 1));
    this.now = { value: 0 };
    const sm = new THREE.MeshStandardMaterial({ map: splatTexture(), transparent: true, depthWrite: false, roughness: 0.62, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    sm.onBeforeCompile = (s) => {
      s.uniforms.now = this.now;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float cell; attribute float gone; uniform float now; varying float vLeft;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = (vMapUv + vec2(mod(cell, 2.0), floor(cell / 2.0))) * 0.5;\n vLeft = clamp((gone - now) / 6.0, 0.0, 1.0);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLeft;').replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.a *= vLeft;');
    };
    this.splats = new THREE.InstancedMesh(q, sm, this.SPLATS);
    this.splats.frustumCulled = false;
    this.splats.receiveShadow = true;
    this.splats.count = 0;
    this.splats.renderOrder = 1;
    this.splatAt = 0;
    this.splats.setColorAt(0, new THREE.Color(1, 1, 1));
    this.group.add(this.splats);

    this.rings = Array.from({ length: 8 }, () => {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      m.visible = false;
      this.group.add(m);
      return { m, t: 1, life: 1, r: 1 };
    });
    this.o = new THREE.Object3D();
    this.c = new THREE.Color();
  }

  tracer(x0, y0, x1, y1, mine, gun = 'smg') { this.tracers.push({ x0, y0, x1, y1, t: 0, mine, life: gun === 'revolver' ? 0.14 : 0.075, w: gun === 'revolver' ? 2.6 : 1 }); if (this.tracers.length > 60) this.tracers.shift(); }

  // Stains fade out over the last six of their `life` seconds.
  splat(x, y, size, color, life = 26) {
    const i = this.splatAt++ % this.SPLATS, { o, splats } = this;
    o.position.set(x, 0.012 + (i % 40) * 0.0004, y);
    o.rotation.set(0, R() * 6.28, 0);
    o.scale.set(size, 1, size);
    o.updateMatrix();
    splats.setMatrixAt(i, o.matrix);
    splats.setColorAt(i, this.c.set(color));
    splats.geometry.attributes.cell.setX(i, Math.floor(R() * 4));
    splats.geometry.attributes.gone.setX(i, this.now.value + life);
    splats.geometry.attributes.gone.needsUpdate = splats.geometry.attributes.cell.needsUpdate = splats.instanceMatrix.needsUpdate = splats.instanceColor.needsUpdate = true;
    splats.count = Math.max(splats.count, i + 1);
  }

  sparks(x, h, y, n, [r, g, b], speed = 6, life = 0.35, size = 0.14, dir = null, spread = 6.28) {
    for (let i = 0; i < n; i++) {
      const a = (dir ?? 0) + (R() - 0.5) * spread, v = speed * (0.3 + R() * 0.8);
      this.hot.add({ x, y: h, z: y, vx: Math.cos(a) * v, vy: R() * speed * 0.7, vz: Math.sin(a) * v, g: 14, drag: 1.5, life: life * (0.5 + R()), r, gr: g, b, a: 1, s0: size, s1: size * 0.2 });
    }
  }

  puff(x, h, y, n, [r, g, b], { speed = 1.4, life = 1.3, s0 = 0.5, s1 = 2, a = 0.35, rise = 0.6 } = {}) {
    for (let i = 0; i < n; i++) {
      const an = R() * 6.28, v = speed * R();
      this.smoke.add({ x: x + Math.cos(an) * 0.2, y: h, z: y + Math.sin(an) * 0.2, vx: Math.cos(an) * v, vy: rise * R(), vz: Math.sin(an) * v, drag: 1.6, life: life * (0.6 + R() * 0.7), r, gr: g, b, a, s0, s1, fadeIn: true });
    }
  }

  ring(x, y, r, color, life = 0.45) {
    const s = this.rings.reduce((a, b) => (a.t / a.life > b.t / b.life ? a : b));
    Object.assign(s, { t: 0, life, r });
    s.m.visible = true;
    s.m.position.set(x, 0.12, y);
    s.m.material.color.set(color);
  }

  update(dt, height) {
    this.now.value += dt;
    for (const m of [this.hot, this.smoke]) { m.points.material.uniforms.px.value = height * 1.54; m.update(dt); }
    this.tracers = this.tracers.filter((t) => (t.t += dt) < t.life);
    const { o, c, beam } = this;
    this.tracers.forEach((t, i) => {
      const len = Math.hypot(t.x1 - t.x0, t.y1 - t.y0), k = t.t / t.life;
      const from = Math.min(0.8, k * 0.9), to = Math.min(1, 0.35 + k * 1.2);
      const mid = (from + to) / 2;
      o.position.set(t.x0 + (t.x1 - t.x0) * mid, 1.22 - mid * 0.45, t.y0 + (t.y1 - t.y0) * mid);
      o.rotation.set(0, -Math.atan2(t.y1 - t.y0, t.x1 - t.x0), 0);
      o.scale.set(Math.max(0.1, len * (to - from)), t.w, t.w);
      o.updateMatrix();
      beam.setMatrixAt(i, o.matrix);
      beam.setColorAt(i, c.setRGB(3.2, 2.1, 1.1).multiplyScalar((t.mine ? 1 : 0.55) * (1 - k * 0.6)));
    });
    beam.count = this.tracers.length;
    beam.instanceMatrix.needsUpdate = true;
    beam.instanceColor.needsUpdate = true;
    for (const s of this.rings) {
      if (!s.m.visible) continue;
      s.t += dt;
      const k = Math.min(1, s.t / s.life);
      s.m.scale.setScalar(0.2 + s.r * (1 - (1 - k) ** 3));
      s.m.material.opacity = (1 - k) * 0.8;
      if (k >= 1) s.m.visible = false;
    }
  }
}
