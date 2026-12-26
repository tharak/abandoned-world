// The four marines. All built facing +x, on one skeleton: legs, a torso that
// follows the aim, and `held`, which carries whatever is in their hands.
import * as THREE from 'three';
import { Batch } from './batch.js';

const SUIT = '#b9ad98', SUIT_DARK = '#7c7368', PLATE = '#4b484f', RUBBER = '#2b272d', IRON = '#38343b', STEEL = '#6a6570', BRASS = '#c99a4a';
const LACQUER = '#352c46', LACQUER_EDGE = '#5b4a7c', GOLD = '#d8ac55', BLADE = '#e6ebf5';
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function rod(b, from, to, r0, r1, color, sides = 7) {
  const a = V(...from), d = V(...to).sub(a), len = d.length();
  b.add(new THREE.CylinderGeometry(r1, r0, len, sides).translate(0, len / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())), color, ...from);
}
// Shoulder, elbow, hand.
function arm(b, s, e, h, upper = SUIT, lower = SUIT_DARK, r = 0.09) { rod(b, s, e, r, r * 0.88, upper); rod(b, e, h, r * 0.9, r * 0.72, lower); b.ball(r * 0.85, RUBBER, ...h); }

const trunk = (t, tag, suit = SUIT, plate = PLATE) => t
  .box(0.34, 0.2, 0.44, RUBBER, 0, 0.86, 0).box(0.4, 0.46, 0.52, suit, 0, 1.02, 0).box(0.2, 0.36, 0.44, plate, 0.16, 1.08, 0).box(0.09, 0.3, 0.09, tag, 0.24, 1.1, 0.13);
const helmet = (t, tag, suit = SUIT) => t
  .ball(0.215, suit, -0.01, 1.68, 0, [1.08, 1, 1], 2).box(0.16, 0.05, 0.36, SUIT_DARK, 0.17, 1.76, 0).tube(0.17, 0.19, 0.1, RUBBER, 0, 1.44, 0, 10).box(0.3, 0.035, 0.07, tag, -0.02, 1.885, 0);
const shoulders = (t, color = PLATE, w = 0.2) => { for (const s of [-1, 1]) t.box(0.24, 0.12, w, color, 0, 1.42, s * 0.31); };

const BUILD = {
  // Light and quick: small pack, radio mast, a rack of flares on each hip.
  okafor(t, held, tag) {
    trunk(t, tag); helmet(t, tag); shoulders(t);
    t.box(0.22, 0.44, 0.38, '#6a6458', -0.3, 1.04, 0).box(0.06, 0.3, 0.26, tag, -0.42, 1.1, 0);
    rod(t, [-0.34, 1.4, -0.15], [-0.4, 2.12, -0.17], 0.014, 0.008, IRON, 5);
    for (const s of [-1, 1]) for (const k of [0, 1, 2]) t.tube(0.034, 0.034, 0.26, '#5fe39c', -0.1 + k * 0.085, 0.86, s * 0.29, 7);
    for (const k of [-1, 0, 1]) t.tube(0.034, 0.034, 0.36, '#5fe39c', -0.36, 1.5 + (k ? 0 : 0.05), k * 0.1, 7, Math.PI / 2);
    arm(held, [0, 1.42, 0.31], [0.06, 1.13, 0.4], [0.3, 1.18, 0.25]); arm(held, [0, 1.42, -0.31], [0.26, 1.16, -0.24], [0.6, 1.19, 0.12]);
    held.box(0.44, 0.13, 0.09, IRON, 0.46, 1.19, 0.22).box(0.2, 0.05, 0.05, STEEL, 0.76, 1.235, 0.22).box(0.07, 0.3, 0.06, STEEL, 0.5, 0.92, 0.22, 0, 0, 0.12).box(0.14, 0.07, 0.05, tag, 0.42, 1.32, 0.22).box(0.2, 0.05, 0.05, RUBBER, 0.14, 1.24, 0.22);
  },
  // Broad, in a blast coat with a high collar, hung with bombs.
  brandt(t, held, tag) {
    const COAT = '#8a5640', DARK = '#5c3a30';
    trunk(t, tag, COAT, DARK);
    t.box(0.5, 0.42, 0.62, COAT, -0.02, 1.02, 0).box(0.46, 0.2, 0.66, DARK, -0.02, 0.8, 0).tube(0.26, 0.31, 0.2, DARK, -0.03, 1.42, 0, 9);
    t.ball(0.22, '#a89a82', -0.01, 1.7, 0, [1.08, 1, 1.05], 2).box(0.1, 0.17, 0.32, IRON, 0.19, 1.5, 0).box(0.34, 0.04, 0.12, tag, -0.03, 1.91, 0);
    for (const s of [-1, 1]) t.ball(0.17, DARK, 0, 1.42, s * 0.36, [1, 0.8, 0.9]);
    // Bandolier: over the left shoulder, round the chest and back.
    for (let i = 0; i < 4; i++) { const k = i / 3; t.ball(0.088, '#d9c08a', 0.27, 1.38 - k * 0.42, -0.24 + k * 0.46); t.ball(0.105, '#d9c08a', -0.33, 1.44 - k * 0.42, -0.24 + k * 0.46); t.box(0.05, 0.05, 0.05, '#ff7a3a', -0.33, 1.53 - k * 0.42, -0.24 + k * 0.46); }
    t.box(0.26, 0.3, 0.16, '#6a6458', -0.08, 0.74, -0.4);
    arm(held, [0.02, 1.42, 0.36], [0.24, 1.24, 0.36], [0.56, 1.28, 0.24], COAT, DARK, 0.105);
    arm(t, [0, 1.42, -0.36], [-0.02, 1.1, -0.46], [0.24, 0.98, -0.4], COAT, DARK, 0.105);
    t.ball(0.1, '#d9c08a', 0.3, 0.98, -0.41);
    // A revolver nobody issued.
    held.box(0.46, 0.09, 0.075, STEEL, 0.9, 1.33, 0.22).tube(0.085, 0.085, 0.17, IRON, 0.65, 1.29, 0.22, 6, 0, 0, Math.PI / 2).box(0.09, 0.2, 0.07, '#7a4a2a', 0.54, 1.14, 0.22, 0, 0, -0.25).box(0.05, 0.05, 0.03, tag, 1.1, 1.42, 0.22);
  },
  // The smallest of them under the biggest gun. The drum on the back feeds it.
  yun(t, held, tag, spinner) {
    trunk(t, tag); helmet(t, tag);
    t.tube(0.31, 0.31, 0.42, '#4d5a52', -0.44, 1.02, 0, 14).tube(0.32, 0.32, 0.05, tag, -0.44, 1.13, 0, 14).tube(0.2, 0.2, 0.06, IRON, -0.44, 1.44, 0, 12);
    for (const s of [-1, 1]) t.box(0.36, 0.1, 0.24, '#4d5a52', -0.02, 1.43, s * 0.34).box(0.5, 0.06, 0.07, RUBBER, 0, 1.4, s * 0.19);
    // The belt, from drum to breech.
    const belt = new THREE.CatmullRomCurve3([V(-0.44, 1.42, 0.22), V(-0.3, 1.34, 0.52), V(0.05, 1.05, 0.64), V(0.34, 1.02, 0.44)]);
    for (let i = 0; i <= 15; i++) { const p = belt.getPoint(i / 15), d = belt.getTangent(i / 15); t.box(0.045, 0.05, 0.15, i % 2 ? BRASS : '#a37a36', p.x, p.y, p.z, -Math.atan2(d.z, d.x)); }
    arm(held, [0, 1.4, 0.31], [-0.06, 1.12, 0.42], [0.16, 1.02, 0.28]); arm(held, [0, 1.4, -0.31], [0.24, 1.24, -0.28], [0.58, 1.24, 0.1]);
    held.box(0.46, 0.27, 0.27, '#4d5a52', 0.36, 0.9, 0.24).box(0.3, 0.06, 0.29, tag, 0.38, 1.17, 0.24).tube(0.03, 0.03, 0.26, IRON, 0.58, 1.2, 0.24, 6, Math.PI / 2).box(0.16, 0.1, 0.1, RUBBER, 0.08, 0.98, 0.24);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; spinner.add(new THREE.CylinderGeometry(0.033, 0.033, 0.78, 6).rotateZ(Math.PI / 2), i % 2 ? STEEL : '#8d8894', 0.39, Math.cos(a) * 0.092, Math.sin(a) * 0.092); }
    for (const x of [0.12, 0.62]) spinner.add(new THREE.CylinderGeometry(0.135, 0.135, 0.06, 12).rotateZ(Math.PI / 2), IRON, x, 0, 0);
  },
  // Lacquered plate over the suit, laced in violet. Nobody asks.
  vale(t, held, tag) {
    trunk(t, tag, LACQUER, LACQUER_EDGE);
    for (let i = 0; i < 4; i++) t.box(0.45, 0.075, 0.55 - i * 0.012, i % 2 ? LACQUER_EDGE : LACQUER, 0, 1.03 + i * 0.105, 0);
    // Shoulder boards: three overlapping slats on a slope.
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) t.box(0.4, 0.035, 0.17, i % 2 ? LACQUER_EDGE : LACQUER, -0.02, 1.47 - i * 0.075, s * (0.33 + i * 0.1), 0, s * 0.62).box(0.42, 0.02, 0.022, tag, -0.02, 1.455 - i * 0.075, s * (0.4 + i * 0.1), 0, s * 0.62);
    // Skirt plates hang from the belt.
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + 0.2; t.box(0.05, 0.34, 0.22, i % 2 ? LACQUER : LACQUER_EDGE, Math.cos(a) * 0.27, 0.6, Math.sin(a) * 0.32, -a, 0, 0.22 * Math.cos(a)); }
    t.box(0.48, 0.07, 0.58, GOLD, 0, 0.93, 0);
    // Flared helmet and crescent.
    t.tube(0.36, 0.23, 0.13, LACQUER, -0.06, 1.55, 0, 12).tube(0.375, 0.365, 0.025, tag, -0.06, 1.54, 0, 12).ball(0.225, LACQUER, -0.02, 1.71, 0, [1.08, 1, 1], 2).tube(0.05, 0.03, 0.05, GOLD, -0.02, 1.92, 0, 8).box(0.09, 0.13, 0.26, '#1f1a28', 0.18, 1.47, 0);
    for (const s of [-1, 1]) { rod(t, [0.2, 1.78, s * 0.04], [0.25, 1.94, s * 0.17], 0.028, 0.022, GOLD, 5); rod(t, [0.25, 1.94, s * 0.17], [0.22, 2.12, s * 0.21], 0.022, 0.006, GOLD, 5); }
    rod(t, [-0.12, 0.95, -0.3], [-0.78, 0.78, -0.42], 0.035, 0.03, '#1f1a28', 6); // empty scabbard
    arm(held, [0, 1.4, 0.3], [0.16, 1.14, 0.4], [0.42, 1.12, 0.2], LACQUER, LACQUER_EDGE); arm(held, [0, 1.4, -0.3], [0.2, 1.16, -0.26], [0.34, 1.1, 0.12], LACQUER, LACQUER_EDGE);
    held.box(0.32, 0.045, 0.05, tag, 0.38, 1.1, 0.17).tube(0.08, 0.08, 0.03, GOLD, 0.56, 1.11, 0.17, 8, 0, 0, Math.PI / 2);
  },
};
const FRAME = { okafor: [1, 1, 1], brandt: [1.1, 1, 1.12], yun: [0.94, 0.93, 0.94], vale: [1, 1.03, 1] };
const KICK = { smg: 0.55, revolver: 1.7, minigun: 0.4, sword: 0 };

export class MarineView {
  constructor(who) {
    this.group = new THREE.Group();
    this.weapon = who.weapon;
    const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: who.id === 'vale' ? 0.42 : 0.76, metalness: 0.1 });
    const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
    const tag = '#' + who.color.toString(16).padStart(6, '0'), dark = who.id === 'vale', coat = who.id === 'brandt';

    // Legs swing on their own; the torso follows the weapon.
    this.legs = [-1, 1].map((s) => {
      const b = new Batch();
      b.box(0.24, 0.46, 0.22, dark ? '#2a2433' : coat ? '#5c4a3e' : SUIT_DARK, 0, -0.46, 0).box(0.21, 0.42, 0.2, dark ? LACQUER : SUIT, 0.01, -0.84, 0).box(0.28, 0.14, 0.24, dark ? LACQUER_EDGE : PLATE, 0.03, -0.56, 0).box(0.38, 0.14, 0.24, RUBBER, 0.06, -0.92, 0);
      const m = b.mesh(cloth);
      m.position.set(0, 0.92, s * 0.15);
      return m;
    });
    this.hips = new THREE.Group();
    this.hips.add(...this.legs);

    const t = new Batch(), h = new Batch(), spin = new Batch();
    BUILD[who.id](t, h, tag, spin);
    this.torso = new THREE.Group();
    this.held = new THREE.Group();
    this.held.add(h.mesh(cloth));
    if (spin.parts.length) { this.barrels = spin.mesh(cloth); this.barrels.position.set(0.56, 1.04, 0.24); this.held.add(this.barrels); }
    if (who.weapon === 'sword') {
      // Flat side up and bent sideways, so it reads from above.
      const b = new Batch();
      let x = 0.58, z = 0.17;
      for (let i = 0; i < 9; i++) { const a = 0.05 + i * 0.028, w = i === 8 ? 0.045 : 0.075; b.box(0.165, 0.02, w, BLADE, x + Math.cos(a) * 0.075, 1.115, z + Math.sin(a) * 0.075, -a); x += Math.cos(a) * 0.15; z += Math.sin(a) * 0.15; }
      this.held.add(b.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0.35, emissive: '#8f86b8', emissiveIntensity: 0.35 })));
      // The sweep it leaves behind, bright at the leading edge.
      const g = new THREE.RingGeometry(1, 2.75, 26, 3, -1.15, 2.3).rotateX(-Math.PI / 2), p = g.attributes.position, c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const k = (Math.atan2(p.getZ(i), p.getX(i)) + 1.15) / 2.3, r = (Math.hypot(p.getX(i), p.getZ(i)) - 1) / 1.75, v = k ** 3 * r ** 2; c.set([v * 0.75, v * 0.62, v * 1.25], i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      this.arc = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      this.arc.position.y = 1.1;
      this.arc.visible = false;
      this.torso.add(this.arc);
    }
    const g = new Batch();
    if (dark) g.box(0.05, 0.05, 0.24, '#d9c8ff', 0.215, 1.63, 0); else g.box(0.05, 0.11, 0.3, '#ffe0a8', 0.2, 1.63, 0);
    this.lampFace = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 10).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.lampFace.position.set(0.2, 1.5, -0.3);
    this.torso.add(t.mesh(cloth), this.held, g.mesh(glow, { cast: false, receive: false }), this.lampFace);
    const body = new THREE.Group();
    body.scale.set(...FRAME[who.id]);
    body.add(this.hips, this.torso);
    this.group.add(body);

    // A ring on the ground, drawn over everything, so nobody is lost behind a wall.
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.7, 40), new THREE.MeshBasicMaterial({ color: who.color, transparent: true, opacity: 0.5, depthTest: false, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.04;
    this.ring.renderOrder = 5;
    this.group.add(this.ring);
    this.pose = this.kick = this.heading = this.crouch = this.turned = 0;
  }

  fired() { this.kick = KICK[this.weapon]; }

  update(dt, m, lead, lampsOn) {
    this.group.visible = m.state !== 'out';
    this.group.position.set(m.x, 0, m.y);
    const fall = m.state === 'down' ? 1 : 0;
    this.pose += (fall - this.pose) * Math.min(1, dt * 7);
    this.crouch += ((m.braced ? 1 : 0) - this.crouch) * Math.min(1, dt * 10);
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
    this.legs[0].rotation.z = swing + this.crouch * 0.6;
    this.legs[1].rotation.z = -swing - this.crouch * 0.6;
    this.hips.position.y = -this.crouch * 0.16;
    this.torso.position.y = Math.abs(Math.cos(m.step * 2.7)) * Math.min(1, speed / 5) * 0.06 - 0.02 - this.crouch * 0.2;
    this.torso.rotation.z = m.sprinting ? -0.16 : 0;
    this.held.position.x = -this.kick * 0.12;
    this.held.rotation.set(0, 0, (m.reload > 0 ? 0.35 * Math.sin(Math.min(1, m.reload) * Math.PI) : 0) + (this.weapon === 'revolver' ? this.kick * 0.1 : 0));
    if (this.barrels) { this.turned += dt * m.spin * 34; this.barrels.rotation.x = this.turned; }
    if (this.arc) {
      // Swings across the body, then settles on the side it ended on.
      const k = m.swing, u = 1 - k, sweep = (1 - (1 - u) ** 3) * 2.4 - 1.2, idle = m.sprinting ? -1.7 : -0.5;
      const at = k > 0 ? -sweep * m.side : idle;
      this.at = (this.at ?? idle) + (at - (this.at ?? idle)) * Math.min(1, dt * (k > 0 ? 45 : 9));
      this.held.rotation.y = this.at;
      this.arc.visible = k > 0.02;
      this.arc.scale.z = m.side;
      this.arc.material.opacity = Math.min(1, k * 1.4) * 0.55;
    }
    this.group.rotation.set(0, 0, 0);
    if (this.pose > 0.01) { this.group.rotation.z = this.pose * 1.45; this.group.position.y = this.pose * 0.25; }
    this.lampFace.material.color.setScalar(lampsOn && m.state === 'up' ? 4 : 0.12);
    this.ring.rotation.y = -this.group.rotation.z;
    this.ring.material.opacity = m.state === 'down' ? 0.55 + Math.sin(performance.now() / 130) * 0.35 : lead || m.braced ? 0.75 : 0.22;
    this.ring.scale.setScalar(m.state === 'down' ? 1.6 : m.braced ? 1.3 : lead ? 1.12 : 1);
  }
}
