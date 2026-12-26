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
// A very old, very small person asleep in glass, and the tall machine that has
// kept them alive since before there were marines. Three jointed legs, a caged
// capsule fed by tubes, bellows that breathe for it, a ring of slow-turning
// modules, and one arm that throws a cutting wire. Lights are violet at peace
// and red when provoked.
const SHELL = '#a9a2a6', SHELL_DARK = '#5f5a6b', METAL = '#2c2a35', STEEL = '#94733f', TUBE = '#6d4a50', FLESH = '#8b7f86';
const LAMP = new THREE.Color(4, 4, 4); // brighter than any paint: the shader reads it as a light

const hullShader = () => new THREE.ShaderMaterial({
  transparent: true, vertexColors: true,
  uniforms: { show: { value: 0 }, time: { value: 0 }, flash: { value: 0 }, lit: { value: 0 }, anger: { value: 0 }, base: { value: new THREE.Vector3() } },
  vertexShader: `varying vec3 vN, vV, vP, vC;
    void main(){ vC = color; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = mat3(modelMatrix) * normal; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform float show, time, flash, lit, anger; uniform vec3 base; varying vec3 vN, vV, vP, vC;
    float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
    float soft(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
    void main(){
      vec3 N = normalize(vN), V = normalize(vV), at = vP - base;
      float rim = pow(1.0 - abs(dot(N, V)), 2.2);
      vec3 light = mix(vec3(0.66, 0.42, 1.0), vec3(1.0, 0.16, 0.1), anger);
      // The cloak drops cell by cell, from the feet up.
      float order = h(floor(at * 12.0)) * 0.7 + clamp(at.y / 3.3, 0.0, 1.0) * 0.3, s = min(show / 0.7, 1.0) * 1.12 - 0.05;
      float solid = smoothstep(order - 0.03, order + 0.03, s), edge = solid * (1.0 - smoothstep(order + 0.03, order + 0.16, s));
      vec3 L = normalize(vec3(0.35, 0.9, 0.3));
      float key = max(dot(N, L), 0.0), eye = max(dot(N, V), 0.0);
      // Age: stains, and fine seams between plates.
      float worn = 0.72 + 0.4 * soft(at * 5.0), seam = 1.0 - 0.3 * smoothstep(0.42, 0.5, abs(fract(at.y * 4.5) - 0.5));
      vec3 c = vC * worn * seam * (vec3(0.13, 0.12, 0.21) + key * vec3(0.46, 0.42, 0.52) + lit * (0.15 + 0.85 * eye) * vec3(0.4, 0.35, 0.27));
      c += pow(max(dot(reflect(-L, N), V), 0.0), 28.0) * 0.3 + light * rim * 0.22;
      c = mix(c, light * (1.9 + 0.5 * sin(time * 2.0)), step(1.5, vC.r));
      c += light * edge * 1.5 + flash * vec3(1.1, 1.0, 1.2);
      float ghost = rim * (0.09 + 0.05 * sin(at.y * 14.0 - time * 5.0)) + 0.012;
      gl_FragColor = vec4(mix(light * 0.9, c, solid), clamp(mix(ghost, 1.0, solid) + flash * 0.4, 0.0, 1.0));
    }`,
});

const glassShader = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { show: { value: 0 }, anger: { value: 0 }, pulse: { value: 0 } },
  vertexShader: 'varying vec3 vN, vV; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vN = mat3(modelMatrix) * normal; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `uniform float show, anger, pulse; varying vec3 vN, vV;
    void main(){ vec3 N = normalize(vN), V = normalize(vV); float rim = pow(1.0 - abs(dot(N, V)), 1.8);
      vec3 light = mix(vec3(0.7, 0.5, 1.0), vec3(1.0, 0.25, 0.16), anger);
      float shine = pow(max(dot(reflect(-normalize(vec3(0.35, 0.9, 0.3)), N), V), 0.0), 60.0);
      gl_FragColor = vec4(light * (0.55 + pulse * 0.4) + rim * 0.5 + shine * 2.0, (0.035 + pulse * 0.04 + rim * 0.5 + shine) * smoothstep(0.35, 0.8, show)); }`,
});

// Shapes are built once and shared by every gleaner.
const KNEE = [0.72, 0.36, 0], HIPS_UP = 1.62, CAP = [0.03, 2.32, 0];
let shapes = null;
function gleanerShapes() {
  if (shapes) return shapes;
  const hull = new Batch(), pilot = new Batch(), upper = new Batch(), lower = new Batch(), halo = new Batch(), arm = new Batch(), bellows = new Batch();
  const tube = (b, r, color, ...pts) => b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 12, r, 6), color);
  // Hips
  hull.add(new THREE.CylinderGeometry(0.25, 0.15, 0.24, 6), METAL, 0, 1.6, 0);
  hull.add(new THREE.CylinderGeometry(0.33, 0.29, 0.08, 6), SHELL, 0, 1.76, 0);
  hull.add(new THREE.TorusGeometry(0.29, 0.016, 5, 24), LAMP, 0, 1.7, 0, Math.PI / 2);
  // Cradle, cage and crown round the capsule
  hull.add(new THREE.SphereGeometry(0.44, 16, 8, 0, Math.PI * 2, Math.PI * 0.6, Math.PI * 0.4), SHELL, CAP[0], CAP[1], 0, 0, 0, 0, [1, 1.12, 1]);
  hull.add(new THREE.TorusGeometry(0.42, 0.035, 6, 22), STEEL, CAP[0], CAP[1] - 0.15, 0, Math.PI / 2);
  for (const k of [0, 1, 2]) hull.add(new THREE.TorusGeometry(0.415, 0.016, 5, 18, Math.PI), k ? STEEL : SHELL_DARK, CAP[0], CAP[1] - 0.06, 0, 0, k * 1.047 + 0.52, 0, [1, 1.38, 1]);
  hull.add(new THREE.CylinderGeometry(0.075, 0.13, 0.09, 8), METAL, CAP[0], CAP[1] + 0.52, 0);
  hull.add(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 8), LAMP, CAP[0], CAP[1] + 0.575, 0);
  for (const s of [-1, 1]) limb(hull, [CAP[0] - 0.05, CAP[1] + 0.52, s * 0.05], [CAP[0] - 0.32, CAP[1] + 0.86, s * 0.15], 0.014, 0.005, STEEL, 5);
  // Life support on its back, and the tubes that run from it
  hull.box(0.24, 0.64, 0.46, SHELL_DARK, -0.47, 1.9, 0, 0, 0, 0.1);
  hull.box(0.1, 0.5, 0.36, METAL, -0.62, 1.96, 0, 0, 0, 0.1);
  for (const k of [0, 1, 2, 3]) hull.box(0.03, 0.03, 0.3, k === 3 ? LAMP : STEEL, -0.685 + k * -0.012, 2.04 + k * 0.1, 0);
  for (const s of [-1, 1]) {
    tube(hull, 0.028, TUBE, [-0.45, 2.5, s * 0.12], [-0.42, 2.84, s * 0.14], [-0.16, 2.98, s * 0.09], [CAP[0], 2.86, s * 0.04]);
    tube(hull, 0.022, METAL, [-0.5, 2.4, s * 0.2], [-0.3, 2.42, s * 0.5], [0.05, 2.2, s * 0.52], [0.2, 2.05, s * 0.36]);
    hull.add(new THREE.SphereGeometry(0.095, 10, 8), METAL, 0.02, 1.96, s * 0.42);
  }
  // The other arm: small, folded, for fine work
  limb(hull, [0.02, 1.96, -0.42], [0.3, 1.76, -0.6], 0.036, 0.028, SHELL_DARK);
  limb(hull, [0.3, 1.76, -0.6], [0.58, 1.98, -0.46], 0.028, 0.02, STEEL);
  for (const k of [-1, 0, 1]) limb(hull, [0.58, 1.98, -0.46], [0.72, 1.97 + (k ? -0.03 : 0.07), -0.43 + k * 0.06], 0.012, 0.003, METAL, 4);
  // Who it is all for: withered, upright, long-skulled, wired in
  const X = CAP[0];
  egg(pilot, FLESH, X - 0.07, 2.6, 0, 0.2, 0.1, 0.1, -0.5); // skull swept back
  egg(pilot, FLESH, X + 0.06, 2.53, 0, 0.075, 0.1, 0.07, 0.15); // narrow face
  limb(pilot, [X, 2.47, 0], [X - 0.05, 2.34, 0], 0.028, 0.034, FLESH, 6);
  limb(pilot, [X - 0.05, 2.36, 0], [X - 0.06, 2.06, 0], 0.1, 0.055, FLESH, 8);
  for (const k of [0, 1, 2, 3]) pilot.add(new THREE.TorusGeometry(0.094 - k * 0.009, 0.008, 4, 14), METAL, X - 0.052, 2.32 - k * 0.055, 0, Math.PI / 2);
  for (const s of [-1, 1]) {
    egg(pilot, METAL, X + 0.115, 2.55, s * 0.036, 0.02, 0.018, 0.024);
    pilot.add(new THREE.SphereGeometry(0.009, 6, 5), LAMP, X + 0.132, 2.55, s * 0.036);
    // Long arms laid along the rests, long legs folded under
    limb(pilot, [X - 0.05, 2.33, s * 0.1], [X - 0.02, 2.13, s * 0.2], 0.026, 0.017, FLESH, 6); limb(pilot, [X - 0.02, 2.13, s * 0.2], [X + 0.21, 2.11, s * 0.16], 0.017, 0.011, FLESH, 6);
    for (const k of [-1, 0, 1]) limb(pilot, [X + 0.21, 2.11, s * 0.16], [X + 0.29, 2.08, s * 0.16 + k * 0.022], 0.007, 0.004, FLESH, 4);
    limb(pilot, [X - 0.05, 2.06, s * 0.05], [X + 0.18, 2.03, s * 0.09], 0.03, 0.02, FLESH, 6);
    tube(pilot, 0.011, TUBE, [X - 0.2, 2.68, s * 0.03], [X - 0.27, 2.74, s * 0.08], [X - 0.3, 2.6, s * 0.12]);
    tube(pilot, 0.011, TUBE, [X - 0.12, 2.3, s * 0.05], [X - 0.22, 2.34, s * 0.1], [X - 0.32, 2.24, s * 0.09]);
  }
  // Legs: hip to knee is a braced strut with a piston, knee to foot a long shin.
  for (const z of [-0.05, 0.05]) limb(upper, [0, 0, z], [KNEE[0], KNEE[1], z], 0.034, 0.028, STEEL);
  upper.add(new THREE.BoxGeometry(0.56, 0.05, 0.17), SHELL, 0.4, 0.26, 0, 0, 0, 0.464);
  limb(upper, [0.1, -0.06, 0], [0.44, 0.11, 0], 0.036, 0.036, METAL); limb(upper, [0.44, 0.11, 0], [0.7, 0.26, 0], 0.017, 0.017, SHELL_DARK);
  lower.add(new THREE.CylinderGeometry(0.095, 0.095, 0.2, 12), METAL, 0, 0, 0, Math.PI / 2);
  for (const z of [-0.105, 0.105]) lower.add(new THREE.CylinderGeometry(0.048, 0.048, 0.012, 10), LAMP, 0, 0, z, Math.PI / 2);
  limb(lower, [0, 0, 0], [0.25, -1.86, 0], 0.04, 0.026, STEEL);
  limb(lower, [0.035, -0.1, 0], [0.15, -1.05, 0], 0.088, 0.045, SHELL, 5);
  limb(lower, [-0.05, -0.3, 0], [0.1, -1.0, 0], 0.024, 0.018, METAL);
  lower.add(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 8), LAMP, 0.157, -1.13, 0, 0, 0, 0.13);
  lower.add(new THREE.SphereGeometry(0.055, 8, 6), METAL, 0.25, -1.86, 0);
  for (const [x, z] of [[0.42, 0], [0.18, 0.14], [0.18, -0.14]]) limb(lower, [0.25, -1.86, 0], [x, -1.97, z], 0.03, 0.012, SHELL_DARK, 5);
  // Ring of modules
  halo.add(new THREE.TorusGeometry(0.72, 0.014, 5, 48), STEEL, 0, 0, 0, Math.PI / 2);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, c = Math.cos(a) * 0.72, d = Math.sin(a) * 0.72;
    halo.add(new THREE.BoxGeometry(0.09, 0.085, i % 2 ? 0.17 : 0.26), i % 2 ? SHELL_DARK : SHELL, c, 0, d, 0, -a);
    halo.add(new THREE.BoxGeometry(0.02, 0.03, i % 2 ? 0.08 : 0.17), LAMP, Math.cos(a) * 0.773, 0, Math.sin(a) * 0.773, 0, -a);
  }
  // Cutting arm, along +x from the hips
  limb(arm, [0, 0, 0], [0.42, 0.02, 0], 0.05, 0.042, METAL, 8);
  arm.add(new THREE.BoxGeometry(0.4, 0.12, 0.13), SHELL, 0.52, 0.03, 0);
  arm.add(new THREE.BoxGeometry(0.22, 0.02, 0.05), LAMP, 0.52, 0.098, 0);
  for (const z of [-0.05, 0.05]) limb(arm, [0.7, 0.02, z], [0.98, 0.02, z * 0.7], 0.022, 0.008, STEEL, 5);
  arm.add(new THREE.SphereGeometry(0.03, 8, 6), LAMP, 0.76, 0.02, 0);
  // One lung, standing on its base
  bellows.add(new THREE.CylinderGeometry(0.082, 0.082, 0.36, 10), STEEL, 0, 0.18, 0);
  for (const k of [0, 1, 2, 3]) bellows.add(new THREE.TorusGeometry(0.084, 0.018, 5, 14), METAL, 0, 0.05 + k * 0.088, 0, Math.PI / 2);
  shapes = Object.fromEntries(Object.entries({ hull, pilot, upper, lower, halo, arm, bellows }).map(([k, b]) => [k, b.geometry()]));
  shapes.glass = new THREE.SphereGeometry(0.385, 20, 16).scale(1, 1.36, 1);
  return shapes;
}

export class GleanerView {
  constructor() {
    const geo = gleanerShapes();
    this.group = new THREE.Group();
    this.mat = hullShader();
    this.glass = glassShader();
    this.solid = [];
    const add = (g, parent, mat = this.mat) => { const m = new THREE.Mesh(g, mat); m.renderOrder = mat === this.mat ? 3 : 4; parent.add(m); if (mat === this.mat) this.solid.push(m); return m; };
    this.body = new THREE.Group();
    this.group.add(this.body);
    add(geo.hull, this.body);
    const pilot = add(geo.pilot, this.body);
    add(geo.glass, this.body, this.glass).position.set(...CAP);
    this.lungs = [-1, 1].map((s) => { const m = add(geo.bellows, this.body); m.position.set(-0.6, 2.42, s * 0.13); return m; });
    this.halo = add(geo.halo, this.body);
    this.inner = new Set([pilot, ...this.lungs]);
    this.halo.position.set(CAP[0], 2.3, 0);
    this.legs = [0, 1, 2].map((i) => {
      const hip = new THREE.Group(), thigh = new THREE.Group();
      hip.rotation.y = -((i / 3) * Math.PI * 2 + Math.PI / 3);
      hip.position.y = HIPS_UP;
      this.group.add(hip);
      hip.add(thigh);
      thigh.position.x = 0.16;
      add(geo.upper, thigh);
      const shin = add(geo.lower, thigh);
      shin.position.set(...KNEE);
      return { thigh, shin };
    });
    this.arm = new THREE.Group();
    this.arm.position.set(0, 1.9, 0);
    add(geo.arm, this.arm);
    this.wire = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2, 5).rotateZ(Math.PI / 2).translate(1, 0, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }));
    this.wire.position.set(0.94, 0.02, 0);
    this.arm.add(this.wire);
    this.group.add(this.arm);
    // The cut itself: a thin bright sector.
    this.arc = new THREE.Mesh(new THREE.RingGeometry(1.1, 3, 40, 1, -1.25, 2.5), new THREE.MeshBasicMaterial({ color: 0xf0d0ff, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.arc.rotation.x = -Math.PI / 2;
    this.arc.position.y = 0.6;
    this.group.add(this.arc);
  }

  update(dt, g, t) {
    this.group.position.set(g.x, 0, g.y);
    this.group.rotation.y = -g.a;
    const u = this.mat.uniforms, v = this.glass.uniforms, k = Math.min(1, dt * 6), breath = Math.sin(t * 1.5 + g.id);
    u.show.value = v.show.value = g.show;
    u.time.value = t;
    u.base.value.copy(this.group.position);
    u.lit.value += (g.lit - u.lit.value) * k;
    u.anger.value += ((g.angry > 0 ? 1 : g.warned > 0 ? 0.5 + 0.5 * Math.sign(Math.sin(t * 22)) : 0) - u.anger.value) * Math.min(1, dt * 14);
    v.anger.value = u.anger.value;
    v.pulse.value = 0.5 + 0.5 * breath;
    u.flash.value = Math.max(0, u.flash.value - dt * 7);
    this.mat.depthWrite = g.show > 0.5;
    for (const m of this.solid) m.castShadow = g.show > 0.5 && !this.inner.has(m);
    // Three legs, one off the ground at a time.
    const go = Math.min(1, Math.hypot(g.vx, g.vy) / 2);
    this.legs.forEach(({ thigh, shin }, i) => {
      const ph = g.step * 2 + i * 2.094, lift = Math.max(0, Math.sin(ph)) * go, reach = Math.cos(ph) * go;
      thigh.rotation.z = lift * 0.3;
      thigh.rotation.y = reach * 0.12;
      shin.rotation.z = -lift * 0.42 + reach * 0.07;
    });
    this.body.position.y = breath * 0.025 + Math.abs(Math.sin(g.step * 3)) * go * 0.03;
    this.arm.position.y = 1.9 + this.body.position.y;
    this.lungs.forEach((m, i) => { m.scale.y = 1 + breath * (i ? 0.16 : -0.16); });
    this.halo.rotation.set(Math.sin(t * 0.7 + g.id) * 0.07, t * (0.35 + u.anger.value * 2.2), 0.05);
    const wind = g.mode === 'windup' ? Math.min(1, g.clock / 0.46) : 0, out = Math.max(wind, g.swing), hot = u.anger.value;
    this.wire.material.opacity = out;
    this.wire.material.color.setRGB(1.6 + wind * 3, 1 + wind * 1.6 - hot * 0.6, 2 + wind * 3 - hot * 1.6);
    this.wire.scale.x = 0.15 + 0.85 * out;
    this.arm.rotation.set(0, g.swing > 0 ? 1.25 - g.swing * 2.5 : 0.75 + wind * 0.5, wind * 0.12);
    this.arc.material.opacity = g.swing * g.swing * 0.9;
  }

  dispose() { this.mat.dispose(); this.glass.dispose(); this.wire.material.dispose(); this.wire.geometry.dispose(); this.arc.material.dispose(); this.arc.geometry.dispose(); }
}
