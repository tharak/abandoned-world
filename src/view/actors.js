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
    const swing = Math.sin(m.step * 2.7) * Math.min(1, speed / 3.5) * 0.75;
    this.legs[0].rotation.z = swing;
    this.legs[1].rotation.z = -swing;
    this.torso.position.y = Math.abs(Math.cos(m.step * 2.7)) * Math.min(1, speed / 5) * 0.06 - 0.02;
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
// A lean four-legged runner, knee high. Slate hide, a blunt bone mask with no
// eyes, a row of light-sensing pits, rake claws, and an ember line down the back.
const HIDE = '#5b5661', HIDE_DARK = '#423e49', HIDE_LIGHT = '#77707a', BONE = '#d8ccb8', CLAW = '#efe5d2';
const HIPS = { fl: [0.27, 0.43, 0.13], fr: [0.27, 0.43, -0.13], bl: [-0.3, 0.45, 0.12], br: [-0.3, 0.45, -0.12] };

// A tapered limb between two points.
function limb(b, from, to, r0, r1, color, sides = 6) {
  const a = new THREE.Vector3(...from), d = new THREE.Vector3(...to).sub(a), len = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, sides).translate(0, len / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  b.add(g, color, ...from);
}
const egg = (b, color, x, y, z, sx, sy, sz, tilt = 0) => b.add(new THREE.SphereGeometry(1, 12, 9), color, x, y, z, 0, 0, tilt, [sx, sy, sz]);

function harrowParts() {
  const body = new Batch(), mask = new Batch(), seams = new Batch(), pits = new Batch(), tail = new Batch();
  egg(body, HIDE, 0.17, 0.47, 0, 0.25, 0.185, 0.155, 0.12); // deep chest
  egg(body, HIDE_DARK, -0.09, 0.47, 0, 0.21, 0.115, 0.1); // narrow waist
  egg(body, HIDE, -0.3, 0.48, 0, 0.18, 0.145, 0.13, -0.1); // haunch
  for (const s of [-1, 1]) { egg(body, HIDE_LIGHT, 0.24, 0.47, s * 0.12, 0.11, 0.13, 0.06, 0.3); egg(body, HIDE_LIGHT, -0.31, 0.46, s * 0.11, 0.12, 0.13, 0.055, -0.3); }
  limb(body, [0.33, 0.52, 0], [0.54, 0.57, 0], 0.095, 0.07, HIDE_DARK, 8);
  // The mask is modelled round its own pivot, at the end of the neck.
  egg(mask, BONE, 0.06, 0.03, 0, 0.13, 0.075, 0.095, -0.15);
  mask.add(new THREE.CylinderGeometry(0.045, 0.088, 0.26, 7).rotateZ(-Math.PI / 2), BONE, 0.23, 0.005, 0, 0, 0, -0.16, [1, 0.62, 1]);
  mask.add(new THREE.CylinderGeometry(0.025, 0.06, 0.25, 6).rotateZ(-Math.PI / 2), HIDE_DARK, 0.18, -0.075, 0, 0, 0, -0.3, [1, 0.5, 1]);
  for (const s of [-1, 1]) for (const k of [0, 1, 2]) pits.add(new THREE.SphereGeometry(0.019, 6, 5), '#ff9a55', 0.09 + k * 0.06, 0.075 - k * 0.014, s * (0.066 - k * 0.012));
  // Seen from above, this line is what gives one away in the dark.
  for (const [x, y, l] of [[0.31, 0.655, 0.1], [0.17, 0.665, 0.12], [0.01, 0.612, 0.12], [-0.15, 0.592, 0.11], [-0.3, 0.632, 0.12]]) seams.add(new THREE.CapsuleGeometry(0.026, l, 3, 6).rotateZ(Math.PI / 2), '#ff5a2e', x, y, 0);
  for (let i = 0; i < 4; i++) limb(tail, [-i * 0.14, -i * i * 0.012, 0], [-(i + 1) * 0.14, -((i + 1) ** 2) * 0.012, 0], 0.045 - i * 0.01, 0.036 - i * 0.01, i % 2 ? HIDE_DARK : HIDE, 6);
  // Legs hang from their own hips, so each can swing.
  const fore = (s) => {
    const b = new Batch();
    limb(b, [0, 0.02, 0], [-0.07, -0.2, s * 0.035], 0.055, 0.036, HIDE);
    limb(b, [-0.07, -0.2, s * 0.035], [0.03, -0.4, s * 0.045], 0.034, 0.022, HIDE_DARK);
    for (const k of [-1, 0, 1]) limb(b, [0.02, -0.395, s * 0.045 + k * 0.012], [0.13, -0.42, s * 0.045 + k * 0.045], 0.014, 0.004, CLAW, 4);
    return b;
  };
  const hind = (s) => {
    const b = new Batch();
    limb(b, [0, 0.02, 0], [0.09, -0.18, s * 0.035], 0.072, 0.042, HIDE);
    limb(b, [0.09, -0.18, s * 0.035], [-0.11, -0.29, s * 0.045], 0.038, 0.024, HIDE_DARK);
    limb(b, [-0.11, -0.29, s * 0.045], [-0.05, -0.42, s * 0.05], 0.022, 0.018, HIDE_DARK);
    for (const k of [-1, 1]) limb(b, [-0.055, -0.42, s * 0.05 + k * 0.012], [0.03, -0.44, s * 0.05 + k * 0.035], 0.013, 0.004, CLAW, 4);
    return b;
  };
  return { body, mask, seams, pits, tail, fl: fore(1), fr: fore(-1), bl: hind(1), br: hind(-1) };
}

const NECK = [0.55, 0.57, 0], RUMP = [-0.44, 0.52, 0];
const SCALE = 1.06;

export class HarrowsView {
  constructor(max = 130, dead = 220) {
    this.max = max;
    this.DEAD = dead;
    this.CUT = 90;
    this.group = new THREE.Group();
    const parts = harrowParts();
    const hide = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0.05 });
    const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
    // Darker than the living, so the eye goes to what still moves.
    const cold = new THREE.MeshStandardMaterial({ vertexColors: true, color: '#857c84', roughness: 0.85 });
    const inst = (geo, mat, n, cast) => {
      const m = new THREE.InstancedMesh(geo, mat, n);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.castShadow = cast;
      m.receiveShadow = mat !== glow;
      m.frustumCulled = false;
      m.count = 0;
      this.group.add(m);
      return m;
    };
    const lit = new Set(['seams', 'pits']);
    this.live = Object.fromEntries(Object.entries(parts).map(([k, b]) => [k, inst(b.geometry(), lit.has(k) ? glow : hide, max, !lit.has(k) && k !== 'tail')]));

    // Carcasses are the same parts, posed limp and merged. A cut one is sorted
    // into front and back halves.
    const limp = new Batch();
    const pose = (b, at, rz) => b.parts.forEach((g) => limp.parts.push(g.clone().rotateZ(rz).translate(...at)));
    pose(parts.body, [0, 0, 0], 0); pose(parts.mask, NECK, -0.5); pose(parts.tail, RUMP, -0.25);
    pose(parts.fl, HIPS.fl, 0.75); pose(parts.fr, HIPS.fr, 0.3); pose(parts.bl, HIPS.bl, -0.7); pose(parts.br, HIPS.br, -0.2);
    const half = (sign) => { const b = new Batch(); b.parts = limp.parts.map((g) => g.clone()).filter((g) => { g.computeBoundingSphere(); return Math.sign(g.boundingSphere.center.x + 0.02) === sign; }); return b.geometry(); };
    this.dead = inst(limp.geometry(), cold, dead, false);
    this.front = inst(half(1), cold, this.CUT, false);
    this.back = inst(half(-1), cold, this.CUT, false);
    this.fallen = { dead: 0, cut: 0 };

    this.o = new THREE.Object3D();
    this.o.rotation.order = 'YXZ'; // heading, then roll about the spine
    this.p = new THREE.Object3D();
    this.p.add((this.c = new THREE.Object3D()));
    this.col = new THREE.Color();
    for (const m of Object.values(this.live)) for (let i = 0; i < max; i++) m.setColorAt(i, this.col.setScalar(1));
  }

  update(dt, sim, t) {
    const { live, p, c, col } = this;
    const n = Math.min(this.max, sim.harrows.length);
    for (let i = 0; i < n; i++) {
      const h = sim.harrows[i], speed = Math.hypot(h.vx, h.vy);
      const up = h.rise > 0 ? 1 - h.rise / 0.75 : 1, leap = h.lunge > 0 ? 1 : 0;
      // Slow: a diagonal walk. Fast: a bound, fore pair against hind pair.
      const run = Math.min(1, speed / 3), bound = Math.max(0, Math.min(1, (speed - 1.6) / 1.6)), ph = h.step * (6.4 - bound * 2.2);
      p.position.set(h.x, (up - 1) * 0.7 + leap * 0.22 + Math.max(0, Math.sin(ph + 0.6)) * 0.07 * bound, h.y);
      p.rotation.set(0, -h.a, h.rise > 0 ? 0.9 * (1 - up) : leap ? 0.22 : Math.cos(ph + 0.6) * 0.13 * bound);
      p.scale.setScalar(h.size * SCALE);
      p.updateMatrix();
      const put = (mesh, at, rz = 0, ry = 0) => { c.position.set(...at); c.rotation.set(0, ry, rz); p.updateMatrixWorld(true); mesh.setMatrixAt(i, c.matrixWorld); };
      const O = [0, 0, 0], reach = 0.3 + run * 0.55;
      put(live.body, O);
      put(live.seams, O);
      const sniff = h.aware ? 0 : Math.sin(t * 1.3 + h.id * 1.7), nod = h.aware ? -0.08 - Math.cos(ph) * 0.1 * bound + (h.cool > 0.5 ? 0.45 : 0) : -0.5 + Math.sin(t * 2.1 + h.id) * 0.14;
      put(live.mask, NECK, nod, sniff * 0.45);
      put(live.pits, NECK, nod, sniff * 0.45);
      put(live.tail, RUMP, 0.12 + run * 0.12 + Math.sin(ph + 1) * 0.1 * bound, Math.sin(t * (h.aware ? 7 : 2) + h.id) * 0.3);
      const swing = (offset) => Math.sin(ph + offset) * run * reach;
      const walk = 1 - bound, PI = Math.PI;
      put(live.fl, HIPS.fl, leap ? 1 : swing(0));
      put(live.fr, HIPS.fr, leap ? 0.8 : swing(walk * PI + bound * 0.5));
      put(live.bl, HIPS.bl, leap ? -0.95 : swing(walk * PI + bound * (PI - 0.2)));
      put(live.br, HIPS.br, leap ? -0.75 : swing(bound * (PI + 0.3)));
      col.setScalar(1 + h.hit * 3);
      for (const k of ['body', 'mask', 'tail', 'fl', 'fr', 'bl', 'br']) live[k].setColorAt(i, col);
      col.setScalar((h.aware ? 2.5 + Math.sin(t * 9 + h.id) * 0.4 : 1.35 + Math.sin(t * 2 + h.id) * 0.35) + h.hit * 3);
      live.seams.setColorAt(i, col);
      live.pits.setColorAt(i, col);
    }
    for (const m of Object.values(live)) { m.count = n; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }

  // Carcasses stay, oldest replaced first.
  drop(x, y, a, size, cut, dir = 0) {
    const { o } = this, r = Math.random, side = r() < 0.5 ? -1 : 1;
    const set = (mesh, i, ox, oz, roll) => {
      // Lying on its side: the spine drops to about a chest's half width.
      o.position.set(x + ox - Math.sin(a) * side * 0.3, 0.13, y + oz + Math.cos(a) * side * 0.3);
      o.rotation.set(roll, -a, 0);
      o.scale.setScalar(size * SCALE);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.instanceMatrix.needsUpdate = true;
      mesh.count = Math.max(mesh.count, i + 1);
    };
    const roll = -side * (1.42 + r() * 0.2);
    if (cut) {
      const i = this.fallen.cut++ % this.CUT, d = 0.12 + r() * 0.2;
      set(this.front, i, Math.cos(a) * d, Math.sin(a) * d, roll);
      set(this.back, i, -Math.cos(a) * d, -Math.sin(a) * d, roll + side * 0.25);
    } else set(this.dead, this.fallen.dead++ % this.DEAD, Math.cos(dir) * 0.3, Math.sin(dir) * 0.3, roll);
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
