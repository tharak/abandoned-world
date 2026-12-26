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
// A squat hopper, boot high and mostly mouth. The lower jaw juts past the upper,
// so its ring of teeth shows from above. Bulging amber eyes find the light, and
// ember warts on the back give one away in the dark.
const SKIN = '#7f8743', SKIN_DARK = '#434a28', SKIN_LIGHT = '#a3a657', BELLY = '#cdc08d', GUM = '#74202a', TOOTH = '#f6efdc';

// A tapered limb between two points.
function limb(b, from, to, r0, r1, color, sides = 6) {
  const a = new THREE.Vector3(...from), d = new THREE.Vector3(...to).sub(a), len = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, sides).translate(0, len / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  b.add(g, color, ...from);
}
const egg = (b, color, x, y, z, sx, sy, sz, tilt = 0) => b.add(new THREE.SphereGeometry(1, 14, 10), color, x, y, z, 0, 0, tilt, [sx, sy, sz]);

// Teeth round the front of an oval jaw, leaning outwards, long and short by turns.
function teeth(b, n, cx, y, rx, rz, len, lean, rise) {
  for (let i = 0; i < n; i++) {
    const f = ((i / (n - 1)) * 2 - 1) * 1.3, c = Math.cos(f), s = Math.sin(f), l = len * (i % 2 ? 0.68 : 1);
    limb(b, [cx + c * rx, y, s * rz], [cx + c * (rx + lean * l), y + rise * l, s * (rz + lean * l)], 0.019, 0.002, TOOTH, 5);
  }
}

function harrowParts() {
  const body = new Batch(), head = new Batch(), jaw = new Batch(), eyes = new Batch(), warts = new Batch();
  const thigh = new Batch(), shin = new Batch(), foot = new Batch(), arm = new Batch();
  egg(body, SKIN, -0.07, 0.185, 0, 0.235, 0.125, 0.19, 0.28); // back, sloping up to the head
  egg(body, BELLY, -0.03, 0.14, 0, 0.21, 0.1, 0.178, 0.2);
  for (const [x, y, z, r] of [[-0.13, 0.262, 0.085, 0.05], [-0.03, 0.296, -0.095, 0.045], [-0.2, 0.226, -0.06, 0.045], [0.02, 0.306, 0.06, 0.035]]) egg(body, SKIN_DARK, x, y, z, r * 1.25, 0.012, r, 0.3);
  for (const s of [-1, 1]) for (const [x, y, z, r] of [[0.03, 0.312, 0.035, 0.02], [-0.06, 0.301, 0.05, 0.026], [-0.15, 0.27, 0.045, 0.024], [-0.23, 0.215, 0.035, 0.018]]) warts.add(new THREE.SphereGeometry(r, 7, 5), '#ff5a2e', x, y, z * s);
  // Head and jaw both turn about the corner of the mouth.
  egg(head, SKIN, 0.09, 0.05, 0, 0.165, 0.08, 0.2, -0.12);
  egg(head, GUM, 0.09, 0.012, 0, 0.15, 0.03, 0.18);
  egg(head, SKIN_DARK, 0.12, 0.118, 0, 0.06, 0.016, 0.07, -0.2);
  for (const s of [-1, 1]) {
    egg(head, SKIN_LIGHT, 0.06, 0.112, s * 0.118, 0.064, 0.055, 0.056);
    eyes.add(new THREE.SphereGeometry(0.046, 10, 8), '#ffb23a', 0.076, 0.136, s * 0.128);
    eyes.add(new THREE.SphereGeometry(1, 8, 6), '#1a0d08', 0.094, 0.152, s * 0.142, 0, s * -0.5, 0, [0.03, 0.03, 0.011]);
    limb(head, [0.243, 0.07, s * 0.035], [0.25, 0.078, s * 0.036], 0.011, 0.008, SKIN_DARK, 5);
  }
  teeth(head, 9, 0.085, 0.015, 0.155, 0.185, 0.055, 0.15, -1);
  egg(jaw, BELLY, 0.095, -0.035, 0, 0.19, 0.05, 0.215);
  egg(jaw, SKIN, 0.095, -0.012, 0, 0.196, 0.024, 0.222);
  egg(jaw, GUM, 0.095, 0.002, 0, 0.168, 0.022, 0.192);
  teeth(jaw, 13, 0.095, 0.0, 0.18, 0.205, 0.088, 0.5, 0.85);
  // Limbs lie along +x and are the same on both sides; pose() aims them.
  egg(thigh, SKIN, 0.1, 0, 0, 0.135, 0.062, 0.058);
  for (const x of [0.06, 0.14]) egg(thigh, SKIN_DARK, x, 0.012, 0, 0.018, 0.056, 0.058);
  limb(shin, [0, 0, 0], [0.27, 0, 0], 0.038, 0.021, SKIN, 7);
  egg(shin, SKIN_DARK, 0.12, 0.004, 0, 0.016, 0.034, 0.034);
  limb(foot, [0, 0, 0], [0.12, 0, 0], 0.024, 0.02, SKIN_LIGHT);
  foot.add(new THREE.CylinderGeometry(0.082, 0.02, 0.12, 8).rotateZ(-Math.PI / 2), SKIN_DARK, 0.165, 0, 0, 0, 0, 0, [1, 0.12, 1]);
  for (const k of [-1, 0, 1]) { limb(foot, [0.11, 0.004, k * 0.012], [0.225, 0.004, k * 0.075], 0.015, 0.012, SKIN_LIGHT, 5); limb(foot, [0.225, 0.004, k * 0.075], [0.262, -0.004, k * 0.09], 0.011, 0.002, TOOTH, 4); }
  limb(arm, [0, 0, 0], [0.2, 0, 0], 0.036, 0.023, SKIN);
  for (const k of [-1, 0, 1]) limb(arm, [0.192, 0, 0], [0.206, 0.072, k * 0.05], 0.014, 0.005, SKIN_LIGHT, 5);
  return { body, head, jaw, eyes, warts, thigh, shin, foot, arm };
}

// Where limbs join, and which way each segment points when folded to sit,
// thrown out behind in a hop, and limp. z is mirrored for the other side.
const MOUTH = [0.1, 0.2, 0], HIP = [-0.17, 0.17, 0.115], SHOULDER = [0.08, 0.15, 0.15];
const LONG = { thigh: 0.22, shin: 0.27 };
const LEG = {
  sit: { thigh: [0.62, 0.42, 0.66], shin: [-0.62, -0.78, 0.02], foot: [0.84, -0.06, 0.54] },
  fly: { thigh: [-0.9, -0.1, 0.42], shin: [-0.96, -0.16, 0.2], foot: [-0.94, -0.26, 0.2] },
  limp: { thigh: [-0.25, 0.1, 0.96], shin: [-0.8, -0.12, -0.35], foot: [-0.7, 0.05, 0.7] },
};
const ARM = { sit: [0.36, -0.73, 0.56], tuck: [-0.6, -0.4, 0.62], reach: [0.82, -0.42, 0.36], limp: [0.35, 0.1, 0.93] };
const UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const ease = (v) => { const k = Math.max(0, Math.min(1, v)); return k * k * (3 - 2 * k); };

// Point a limb from `at` along `dir` (mirrored for side -1), keeping its top up.
function aim(out, at, dir, side) {
  X.set(dir[0], dir[1], dir[2] * side).normalize();
  Z.crossVectors(X, UP).normalize();
  Y.crossVectors(Z, X);
  return out.makeBasis(X, Y, Z).setPosition(at[0], at[1], at[2] * side);
}
// The far end of that limb, still unmirrored.
const tip = (at, dir, len) => { const k = len / Math.hypot(...dir); return at.map((v, i) => v + dir[i] * k); };

export class HarrowsView {
  constructor(max = 150, dead = 260) {
    this.max = max;
    this.DEAD = dead;
    this.CUT = 90;
    this.group = new THREE.Group();
    const parts = harrowParts();
    const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.02 });
    const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
    // Darker than the living, so the eye goes to what still moves.
    const cold = new THREE.MeshStandardMaterial({ vertexColors: true, color: '#625c5a', roughness: 0.85 });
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
    const lit = new Set(['eyes', 'warts']), pairs = new Set(['thigh', 'shin', 'foot', 'arm']);
    this.live = Object.fromEntries(Object.entries(parts).map(([k, b]) => [k, inst(b.geometry(), lit.has(k) ? glow : skin, pairs.has(k) ? max * 2 : max, !lit.has(k) && k !== 'arm')]));

    // Carcasses are the same parts, posed limp and merged. A cut one is sorted
    // into front and back halves.
    const limp = new Batch(), m = new THREE.Matrix4();
    const lay = (b, matrix) => b.parts.forEach((g) => limp.parts.push(g.clone().applyMatrix4(matrix)));
    const hinge = (rz) => new THREE.Matrix4().makeRotationZ(rz).setPosition(...MOUTH);
    lay(parts.body, m.identity()); lay(parts.head, hinge(0.4)); lay(parts.jaw, hinge(-0.3));
    for (const side of [-1, 1]) {
      const { thigh, shin, foot } = LEG.limp, knee = tip(HIP, thigh, LONG.thigh), ankle = tip(knee, shin, LONG.shin);
      lay(parts.thigh, aim(m, HIP, thigh, side)); lay(parts.shin, aim(m, knee, shin, side)); lay(parts.foot, aim(m, ankle, foot, side));
      lay(parts.arm, aim(m, SHOULDER, ARM.limp, side));
    }
    const half = (sign) => { const b = new Batch(); b.parts = limp.parts.map((g) => g.clone()).filter((g) => { g.computeBoundingSphere(); return Math.sign(g.boundingSphere.center.x - 0.03) === sign; }); return b.geometry(); };
    this.dead = inst(limp.geometry(), cold, dead, false);
    this.front = inst(half(1), cold, this.CUT, false);
    this.back = inst(half(-1), cold, this.CUT, false);
    this.fallen = { dead: 0, cut: 0 };

    this.o = new THREE.Object3D();
    this.o.rotation.order = 'YXZ'; // heading, then roll about the spine
    this.p = new THREE.Object3D();
    this.p.rotation.order = 'YXZ';
    this.l = new THREE.Matrix4();
    this.w = new THREE.Matrix4();
    this.e = new THREE.Euler();
    this.col = new THREE.Color();
    for (const mesh of Object.values(this.live)) for (let i = 0; i < mesh.instanceMatrix.count; i++) mesh.setColorAt(i, this.col.setScalar(1));
  }

  update(dt, sim, t) {
    const { live, p, l, w, e, col } = this;
    const n = Math.min(this.max, sim.harrows.length);
    for (let i = 0; i < n; i++) {
      const h = sim.harrows[i], stunned = h.stun > 0;
      const up = h.rise > 0 ? 1 - h.rise / 0.75 : 1, flying = h.air > 0;
      const u = flying ? 1 - h.air / h.flight : 0; // 0 as it leaves the ground, 1 as it lands
      const out = h.rise > 0 ? 0.7 * (1 - up) : flying ? ease(u / 0.22) * (1 - 0.9 * ease((u - 0.58) / 0.42)) * (h.aware ? 1 : 0.7) : stunned ? 0.45 : 0;
      // Squash on landing, and again just before the next spring.
      const squash = flying || h.rise > 0 ? 0 : Math.max(Math.exp(-h.still * 13), h.want && h.rest < 0.1 ? 1 - Math.max(0, h.rest) / 0.1 : 0);
      const breath = Math.sin(t * (h.aware ? 9 : 3) + h.id * 1.7) * 0.025, size = h.size;
      p.position.set(h.x, (up - 1) * 0.45 + (flying ? 4 * h.top * u * (1 - u) : 0) + (h.rise > 0 ? Math.sin(up * Math.PI) * 0.3 : 0), h.y);
      p.rotation.set(stunned ? Math.sin(h.stun * 11) * 0.8 : 0, -h.a, h.rise > 0 ? 1.1 * (1 - up) : flying ? 0.5 - u * 0.95 : 0);
      p.scale.set(size * (1 + squash * 0.1), size * (1 - squash * 0.26 + breath + (flying ? 0.05 : 0)), size * (1 + squash * 0.12 + breath));
      p.updateMatrix();
      const put = (mesh, k) => mesh.setMatrixAt(k, w.multiplyMatrices(p.matrix, l));

      l.identity();
      put(live.body, i);
      put(live.warts, i);

      // Mouth: a crack at rest, wide on the way to a bite, shut just after one.
      const bit = h.aware && h.cool > 0.6, open = bit ? 0 : h.lunge > 0 ? 1.1 : h.aware ? 0.3 + (flying ? 0.35 : Math.max(0, Math.sin(t * 13 + h.id)) * 0.18) : 0.05;
      const look = h.aware ? 0 : Math.sin(t * 0.9 + h.id * 1.7) * 0.28;
      l.makeRotationFromEuler(e.set(0, look, open * 0.55)).setPosition(...MOUTH);
      put(live.head, i);
      put(live.eyes, i);
      l.makeRotationFromEuler(e.set(0, look, -open * 0.4)).setPosition(...MOUTH);
      put(live.jaw, i);

      const thigh = mix(LEG.sit.thigh, LEG.fly.thigh, out), shin = mix(LEG.sit.shin, LEG.fly.shin, out), foot = mix(LEG.sit.foot, LEG.fly.foot, out);
      const arm = flying ? mix(mix(ARM.sit, ARM.tuck, ease(u / 0.25)), ARM.reach, ease((u - 0.5) / 0.35)) : ARM.sit;
      const knee = tip(HIP, thigh, LONG.thigh), ankle = tip(knee, shin, LONG.shin);
      for (let side = 0; side < 2; side++) {
        const s = side ? 1 : -1, k = i * 2 + side;
        aim(l, HIP, thigh, s); put(live.thigh, k);
        aim(l, knee, shin, s); put(live.shin, k);
        aim(l, ankle, foot, s); put(live.foot, k);
        aim(l, SHOULDER, arm, s); put(live.arm, k);
      }

      col.setScalar(1 + h.hit * 3);
      for (const k of ['body', 'head', 'jaw']) live[k].setColorAt(i, col);
      for (const k of ['thigh', 'shin', 'foot', 'arm']) { live[k].setColorAt(i * 2, col); live[k].setColorAt(i * 2 + 1, col); }
      col.setScalar((h.aware ? 2.3 + Math.sin(t * 9 + h.id) * 0.4 : 1.3 + Math.sin(t * 2 + h.id) * 0.3) + h.hit * 3);
      live.warts.setColorAt(i, col);
      live.eyes.setColorAt(i, col.multiplyScalar(0.8));
    }
    for (const m of Object.values(live)) { m.count = m.instanceMatrix.count > this.max ? n * 2 : n; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }

  // Carcasses stay, oldest replaced first. Most end up on their backs.
  drop(x, y, a, size, cut, dir = 0) {
    const { o } = this, r = Math.random, over = r() < 0.6;
    const set = (mesh, i, ox, oz, tilt = 0) => {
      o.position.set(x + ox, (over ? 0.27 : -0.05) * size, y + oz);
      o.rotation.set((over ? Math.PI : 0) + (r() - 0.5) * 0.5 + tilt, -a, 0);
      o.scale.setScalar(size);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.instanceMatrix.needsUpdate = true;
      mesh.count = Math.max(mesh.count, i + 1);
    };
    if (cut) {
      const i = this.fallen.cut++ % this.CUT, d = 0.1 + r() * 0.16;
      set(this.front, i, Math.cos(a) * d, Math.sin(a) * d);
      set(this.back, i, -Math.cos(a) * d, -Math.sin(a) * d, 0.2);
    } else set(this.dead, this.fallen.dead++ % this.DEAD, Math.cos(dir) * 0.3, Math.sin(dir) * 0.3);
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
