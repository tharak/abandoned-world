// Marines, harrows and gleaners. All built facing +x.
import * as THREE from 'three';
import { Batch } from './batch.js';

const SUIT = '#b9ad98', SUIT_DARK = '#7c7368', PLATE = '#4b484f', RUBBER = '#2b272d';

export class MarineView {
  constructor(who) {
    this.group = new THREE.Group();
    const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.08 });
    const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
    const tag = '#' + who.color.toString(16).padStart(6, '0');

    // Legs swing on their own; the torso follows the rifle.
    this.legs = [-1, 1].map((s) => {
      const b = new Batch();
      b.box(0.24, 0.46, 0.22, SUIT_DARK, 0, -0.46, 0).box(0.21, 0.42, 0.2, SUIT, 0.01, -0.84, 0).box(0.28, 0.14, 0.24, PLATE, 0.03, -0.56, 0).box(0.38, 0.14, 0.24, RUBBER, 0.06, -0.92, 0);
      const m = b.mesh(cloth);
      m.position.set(0, 0.92, s * 0.15);
      return m;
    });
    this.hips = new THREE.Group();
    this.hips.add(...this.legs);

    const t = new Batch();
    t.box(0.34, 0.2, 0.44, RUBBER, 0, 0.86, 0).box(0.4, 0.46, 0.52, SUIT, 0, 1.02, 0).box(0.2, 0.36, 0.44, PLATE, 0.16, 1.08, 0);
    t.box(0.09, 0.3, 0.09, tag, 0.24, 1.1, 0.13); // name stripe
    // Squared pack with a rolled groundsheet.
    t.box(0.28, 0.56, 0.44, '#6a6458', -0.32, 0.98, 0).tube(0.1, 0.1, 0.5, '#8d7b5c', -0.34, 1.36, 0, 8, Math.PI / 2).box(0.06, 0.3, 0.3, tag, -0.47, 1.1, 0);
    t.box(0.22, 0.12, 0.2, PLATE, 0, 1.42, 0.3).box(0.22, 0.12, 0.2, PLATE, 0, 1.42, -0.3);
    // Round helmet, wide visor band, a brow peak like a miner's.
    t.ball(0.215, SUIT, -0.01, 1.68, 0, [1.08, 1, 1], 2).box(0.16, 0.05, 0.36, SUIT_DARK, 0.17, 1.76, 0).tube(0.17, 0.19, 0.1, RUBBER, 0, 1.44, 0, 10).box(0.3, 0.035, 0.07, tag, -0.02, 1.885, 0);
    // Arms and rifle.
    const arm = (x0, y0, z0, x1, y1, z1, r, col) => {
      const a = new THREE.Vector3(x0, y0, z0), d = new THREE.Vector3(x1, y1, z1).sub(a), len = d.length();
      const g = new THREE.CylinderGeometry(r * 0.85, r, len, 7).translate(0, len / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
      t.add(g, col, x0, y0, z0);
    };
    arm(0, 1.42, 0.31, 0.08, 1.14, 0.38, 0.09, SUIT); arm(0.08, 1.14, 0.38, 0.32, 1.2, 0.24, 0.08, SUIT_DARK);
    arm(0, 1.42, -0.31, 0.28, 1.18, -0.24, 0.09, SUIT); arm(0.28, 1.18, -0.24, 0.62, 1.24, 0.14, 0.075, SUIT_DARK);
    this.torso = new THREE.Group();
    this.torso.add(t.mesh(cloth));
    const gun = new Batch();
    gun.box(0.62, 0.13, 0.09, '#38343b', 0.42, 1.2, 0.22).box(0.5, 0.06, 0.05, '#57525a', 0.9, 1.24, 0.22).box(0.1, 0.2, 0.07, '#57525a', 0.42, 1.03, 0.22).box(0.2, 0.09, 0.06, tag, 0.3, 1.33, 0.22).box(0.24, 0.14, 0.07, '#2b272d', 0.04, 1.17, 0.22);
    this.gun = gun.mesh(cloth);
    const g = new Batch();
    g.box(0.05, 0.11, 0.3, '#ffe0a8', 0.2, 1.63, 0);
    this.visor = g.mesh(glow, { cast: false, receive: false });
    this.lampFace = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 10).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.lampFace.position.set(0.16, 1.5, -0.3);
    this.torso.add(this.gun, this.visor, this.lampFace);
    this.group.add(this.hips, this.torso);

    // A ring on the ground, drawn over everything, so nobody is lost behind a wall.
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.7, 40), new THREE.MeshBasicMaterial({ color: who.color, transparent: true, opacity: 0.5, depthTest: false, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.04;
    this.ring.renderOrder = 5;
    this.group.add(this.ring);
    this.pose = 0;
    this.kick = 0;
    this.heading = 0;
  }

  update(dt, m, lead, lampsOn) {
    this.group.visible = m.state !== 'out';
    this.group.position.set(m.x, 0, m.y);
    const fall = m.state === 'down' ? 1 : 0;
    this.pose += (fall - this.pose) * Math.min(1, dt * 7);
    this.kick = Math.max(0, this.kick - dt * 9);
    const speed = Math.hypot(m.vx, m.vy);
    const face = speed > 0.6 ? Math.atan2(m.vy, m.vx) : m.a;
    // Walking backwards: legs point the other way rather than twisting round.
    let legs = face;
    if (Math.cos(face - m.a) < -0.25) legs += Math.PI;
    let turn = (legs - this.heading) % (Math.PI * 2);
    if (turn > Math.PI) turn -= Math.PI * 2;
    if (turn < -Math.PI) turn += Math.PI * 2;
    this.heading += turn * Math.min(1, dt * 12);
    this.hips.rotation.y = -this.heading;
    this.torso.rotation.y = -m.a;
    const swing = Math.sin(m.step * 3.1) * Math.min(1, speed / 3.5) * 0.75;
    this.legs[0].rotation.z = swing;
    this.legs[1].rotation.z = -swing;
    this.torso.position.y = Math.abs(Math.cos(m.step * 3.1)) * Math.min(1, speed / 5) * 0.06 - 0.02;
    this.gun.position.x = -this.kick * 0.12;
    this.gun.rotation.z = m.reload > 0 ? 0.35 * Math.sin(Math.min(1, m.reload) * Math.PI) : 0;
    this.torso.rotation.z = m.sprinting ? -0.16 : 0;
    this.group.rotation.set(0, 0, 0);
    if (this.pose > 0.01) { this.group.rotation.z = this.pose * 1.45; this.group.position.y = this.pose * 0.25; }
    this.lampFace.material.color.setScalar(lampsOn && m.state === 'up' ? 4 : 0.12);
    this.ring.rotation.y = -this.group.rotation.z;
    this.ring.material.opacity = m.state === 'down' ? 0.55 + Math.sin(performance.now() / 130) * 0.35 : lead ? 0.75 : 0.22;
    this.ring.scale.setScalar(m.state === 'down' ? 1.6 : lead ? 1.12 : 1);
  }
}

// ---------------------------------------------------------------- harrows
// One low, broad, soil-chewing animal: plated back, toothed drum for a face.
function harrowParts() {
  const shell = new Batch(), seams = new Batch(), drum = new Batch(), legsA = new Batch(), legsB = new Batch();
  const plate = (x, r, y, col, sx = 1) => {
    const g = new THREE.SphereGeometry(r, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2);
    shell.add(g, col, x, y, 0, 0, 0, -0.1, [sx, 0.72, 1.08]);
  };
  plate(0.32, 0.47, 0.2, '#533c39', 0.9);
  plate(-0.06, 0.52, 0.2, '#463335', 0.9);
  plate(-0.46, 0.43, 0.2, '#3a2b30', 1.05);
  shell.box(1.15, 0.16, 0.62, '#2c2025', -0.05, 0.13, 0);
  for (const [x, h] of [[0.18, 0.55], [-0.14, 0.6], [-0.5, 0.5]]) shell.add(new THREE.ConeGeometry(0.09, 0.3, 4), '#8d705c', x, h, 0, 0, 0, 0.7);
  for (const s of [-1, 1]) shell.box(0.5, 0.1, 0.09, '#8d705c', 0.55, 0.22, s * 0.36, s * 0.25);
  // The glow sits in the gaps between plates.
  for (const [x, r] of [[0.13, 0.5], [-0.27, 0.485]]) seams.add(new THREE.TorusGeometry(r, 0.052, 5, 14, Math.PI).rotateY(Math.PI / 2), '#ff5a2e', x, 0.2, 0, 0, 0, 0, [1, 0.74, 1.1]);
  for (const s of [-1, 1]) seams.ball(0.085, '#ffa25a', 0.62, 0.45, s * 0.2, [1, 1, 1], 0);
  drum.add(new THREE.CylinderGeometry(0.17, 0.17, 0.66, 9).rotateX(Math.PI / 2), '#3a2a2c');
  for (let i = 0; i < 21; i++) { const a = i * 0.9, z = -0.3 + (i % 7) * 0.1; drum.add(new THREE.ConeGeometry(0.04, 0.17, 4).translate(0, 0.23, 0).rotateZ(a), '#e0c9a6', 0, 0, z); }
  // Splayed fore and aft, knee high, foot out.
  const leg = (b, x, s, reach) => {
    const turn = -s * reach * 5.5;
    b.add(new THREE.CylinderGeometry(0.04, 0.075, 0.4, 5).translate(0, 0.2, 0).rotateX(s * 1.1).rotateY(turn), '#5a4240', x, 0.22, s * 0.32);
    const kx = x + Math.sin(turn) * s * 0.356, kz = s * (0.32 + Math.cos(turn) * 0.356);
    b.add(new THREE.CylinderGeometry(0.045, 0.012, 0.52, 5).translate(0, -0.26, 0).rotateX(-s * 0.55).rotateY(turn), '#33262a', kx, 0.41, kz);
  };
  leg(legsA, 0.34, 1, 0.1); leg(legsA, -0.08, -1, 0); leg(legsA, -0.46, 1, -0.1);
  leg(legsB, 0.34, -1, 0.1); leg(legsB, -0.08, 1, 0); leg(legsB, -0.46, -1, -0.1);
  return { shell, seams, drum, legsA, legsB };
}

export class HarrowsView {
  constructor(max = 110, dead = 170) {
    this.max = max;
    this.group = new THREE.Group();
    const p = harrowParts();
    const hide = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.18 });
    this.glow = new THREE.MeshBasicMaterial({ vertexColors: true });
    const inst = (b, mat, n, cast) => {
      const m = new THREE.InstancedMesh(b.geometry(), mat, n);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.castShadow = cast;
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.count = 0;
      this.group.add(m);
      return m;
    };
    this.live = { shell: inst(p.shell, hide, max, true), seams: inst(p.seams, this.glow, max, false), drum: inst(p.drum, hide, max, false), a: inst(p.legsA, hide, max, false), b: inst(p.legsB, hide, max, false) };
    const all = new Batch();
    all.parts = [...p.shell.parts, ...p.legsA.parts, ...p.legsB.parts].map((g) => g.clone());
    p.drum.parts.forEach((g) => all.parts.push(g.clone().translate(0.72, 0.24, 0)));
    // One carcass, and the two halves a gleaner leaves.
    this.dead = inst(all, hide, dead, false);
    const half = (sign) => { const b = new Batch(); b.parts = all.parts.map((g) => g.clone()).filter((g) => { g.computeBoundingSphere(); return Math.sign(g.boundingSphere.center.x + 0.08) === sign; }); return b; };
    this.front = inst(half(1), hide, 90, false);
    this.back = inst(half(-1), hide, 90, false);
    this.fallen = { dead: 0, cut: 0 };
    this.o = new THREE.Object3D();
    this.p = new THREE.Object3D();
    this.p.add((this.c = new THREE.Object3D()));
    this.col = new THREE.Color();
    this.flash = {};
    for (const k of ['shell']) for (let i = 0; i < max; i++) this.live[k].setColorAt(i, this.col.setScalar(1));
    for (let i = 0; i < max; i++) this.live.seams.setColorAt(i, this.col.setScalar(1));
  }

  update(dt, sim, t) {
    const { live, p, c, col } = this;
    const n = Math.min(this.max, sim.harrows.length);
    for (let i = 0; i < n; i++) {
      const h = sim.harrows[i];
      const up = h.rise > 0 ? 1 - h.rise / 0.75 : 1;
      p.position.set(h.x, (up - 1) * 0.9 + (h.lunge > 0 ? 0.35 : 0), h.y);
      p.rotation.set(0, -h.a, h.rise > 0 ? 0.6 * (1 - up) : h.lunge > 0 ? 0.25 : Math.sin(h.step * 5) * 0.035);
      p.scale.setScalar(h.size * 1.12);
      const put = (mesh, x, y, rz, rx = 0) => { c.position.set(x, y, 0); c.rotation.set(rx, 0, rz); p.updateMatrixWorld(); mesh.setMatrixAt(i, c.matrixWorld); };
      put(live.shell, 0, 0, 0);
      put(live.seams, 0, 0, 0);
      put(live.drum, 0.72, 0.24, -t * (h.aware ? 16 : 2) - h.id);
      const gait = Math.sin(h.step * 5) * 0.16;
      put(live.a, gait * 0.5, Math.max(0, gait) * 0.5, 0);
      put(live.b, -gait * 0.5, Math.max(0, -gait) * 0.5, 0);
      live.shell.setColorAt(i, col.setScalar(1 + h.hit * 5));
      const k = h.aware ? 2.9 + Math.sin(t * 9 + h.id) * 0.5 : 1.7 + Math.sin(t * 2 + h.id) * 0.4;
      live.seams.setColorAt(i, col.setScalar(k + h.hit * 3));
    }
    for (const m of Object.values(live)) { m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }

  // Carcasses stay, oldest replaced first.
  drop(x, y, a, size, cut, dir = 0) {
    const { o } = this, r = Math.random;
    const set = (mesh, i, ox, oz, roll) => {
      o.position.set(x + ox, 0.02, y + oz);
      o.rotation.set(roll, -a + (r() - 0.5) * 0.5, (r() - 0.5) * 0.3);
      o.scale.set(size * 1.12, size * (cut ? 0.95 : 0.62), size * 1.18);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.instanceMatrix.needsUpdate = true;
      mesh.count = Math.max(mesh.count, i + 1);
    };
    if (cut) {
      const i = this.fallen.cut++ % 90, d = 0.24 + r() * 0.25;
      set(this.front, i, Math.cos(a) * d, Math.sin(a) * d, 0.35 + r() * 0.4);
      set(this.back, i, -Math.cos(a) * d, -Math.sin(a) * d, -0.35 - r() * 0.4);
    } else set(this.dead, this.fallen.dead++ % 170, Math.cos(dir) * 0.3, Math.sin(dir) * 0.3, r() < 0.4 ? Math.PI * 0.85 : (r() - 0.5) * 0.7);
  }
}

// ---------------------------------------------------------------- gleaners
// Tall and narrow, three stilts under a glass spindle, a loose hoop turning
// round it and one long wire that does the cutting.
const veil = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { show: { value: 0 }, time: { value: 0 }, flash: { value: 0 }, lit: { value: 0 } },
  vertexShader: `varying vec3 vN, vV, vP;
    void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform float show, time, flash, lit; varying vec3 vN, vV, vP;
    void main(){
      float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.7);
      float band = 0.5 + 0.5 * sin(vP.y * 9.0 - time * 5.0 + sin(vP.x * 4.0) * 1.5);
      vec3 pearl = mix(vec3(0.52, 0.42, 0.66), vec3(0.95, 0.86, 0.98), clamp(vN.y * 0.5 + 0.5, 0.0, 1.0));
      vec3 sheen = mix(vec3(0.75, 0.45, 1.0), vec3(1.0, 0.78, 0.86), band);
      vec3 col = mix(sheen * 0.9, pearl * (0.42 + lit * 0.5), show) + sheen * rim * (0.6 + show * 0.7) + flash * vec3(1.2);
      float ghost = rim * (0.07 + 0.09 * band) + 0.012;
      gl_FragColor = vec4(col, clamp(mix(ghost, 0.96, smoothstep(0.05, 0.9, show)) + flash * 0.5, 0.0, 1.0));
    }`,
});

export class GleanerView {
  constructor() {
    this.group = new THREE.Group();
    this.mat = veil();
    const add = (g, parent = this.group) => { const m = new THREE.Mesh(g, this.mat); m.renderOrder = 3; parent.add(m); return m; };
    const body = new Batch();
    body.add(new THREE.OctahedronGeometry(0.42, 1), '#fff', 0, 2.15, 0, 0, 0, 0.08, [0.62, 1.75, 0.62]);
    body.add(new THREE.ConeGeometry(0.13, 0.75, 6), '#fff', 0.03, 3.02, 0, 0, 0, -0.12);
    body.add(new THREE.CylinderGeometry(0.03, 0.05, 1.15, 5).translate(0, -0.57, 0).rotateZ(0.95), '#fff', 0.12, 2.4, -0.16);
    this.body = add(body.geometry());
    this.stilts = [0, 1, 2].map((i) => {
      const a = (i / 3) * 6.283 + 0.5, b = new Batch();
      b.add(new THREE.CylinderGeometry(0.035, 0.06, 1.05, 5).translate(0, 0.52, 0).rotateZ(-2.05), '#fff', 0, 0, 0);
      b.add(new THREE.CylinderGeometry(0.055, 0.012, 1.35, 5).translate(0, -0.67, 0).rotateZ(0.12), '#fff', 0.9, -0.46, 0);
      const pivot = new THREE.Group();
      pivot.position.y = 1.82;
      pivot.rotation.y = -a;
      pivot.add(add(b.geometry(), pivot));
      this.group.add(pivot);
      return pivot;
    });
    this.hoop = add(new THREE.TorusGeometry(0.66, 0.026, 5, 34));
    this.hoop.position.y = 2.35;
    // The cut itself: a thin bright sector.
    this.arc = new THREE.Mesh(new THREE.RingGeometry(1.1, 3, 40, 1, -1.25, 2.5), new THREE.MeshBasicMaterial({ color: 0xf0d0ff, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.arc.rotation.x = -Math.PI / 2;
    this.arc.position.y = 0.95;
    this.wire = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.7, 5).rotateZ(Math.PI / 2).translate(1.45, 0, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }));
    this.wire.position.y = 1.7;
    this.group.add(this.arc, this.wire);
  }

  update(dt, g, t) {
    this.group.position.set(g.x, 0, g.y);
    this.group.rotation.y = -g.a;
    const u = this.mat.uniforms;
    u.show.value = g.show;
    u.time.value = t;
    u.lit.value += (g.lit - u.lit.value) * Math.min(1, dt * 6);
    u.flash.value = Math.max(0, u.flash.value - dt * 7);
    this.mat.depthWrite = g.show > 0.6;
    this.stilts.forEach((s, i) => { s.rotation.z = Math.sin(g.step * 1.5 + i * 2.09) * 0.16; });
    this.body.position.y = Math.sin(t * 1.7 + g.id) * 0.06;
    this.hoop.rotation.set(1.25 + Math.sin(t * 0.8) * 0.25, t * 1.4, 0);
    const wind = g.mode === 'windup' ? Math.min(1, g.clock / 0.46) : 0;
    this.wire.material.opacity = Math.max(wind, g.swing);
    this.wire.material.color.setRGB(1.6 + wind * 3, 1 + wind * 1.6, 2 + wind * 3);
    this.wire.rotation.set(0, g.swing > 0 ? 1.25 - g.swing * 2.5 : 1.3, wind * 0.35);
    this.wire.scale.x = 0.3 + 0.7 * Math.max(wind, g.swing);
    this.arc.material.opacity = g.swing * g.swing * 0.9;
  }
}
