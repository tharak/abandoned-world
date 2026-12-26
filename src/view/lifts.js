// The two cargo lifts at Highfield, and whatever the player brings up on one.
import * as THREE from 'three';
import { Batch, grime } from './batch.js';

const ease = (a, b, v) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
const STEEL = '#6c666a', DARK = '#33292f', SAFETY = '#d08a2c', PALE = '#e6d9c2';
const DOORS = [0, 1.4], RISE = [1.2, 5.2]; // seconds after the choice
const OUT = { x: 37.5, z: 60.9 }; // where people step off the deck
const CROWD = 40, PACE = 1.55, FIRST = 5.8, GAP = 0.36;

const metal = () => grime(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.35 }), 0.5);

export class LiftsView {
  constructor(items) {
    this.group = new THREE.Group();
    this.lifts = items.map((it) => this.build(it));
    this.crowd = null;
  }

  build(it) {
    const x = it.x + it.w / 2, z = it.y + it.h / 2, W = it.w - 0.5, H = it.h - 0.5, g = new THREE.Group();
    g.position.set(x, 0, z);
    this.group.add(g);

    const frame = new Batch();
    for (const s of [-1, 1]) {
      frame.box(it.w, 0.34, 0.3, STEEL, 0, 0, s * (it.h / 2 - 0.15)).box(0.3, 0.34, it.h, STEEL, s * (it.w / 2 - 0.15), 0, 0);
      for (let i = -2; i <= 2; i++) frame.box(0.42, 0.02, 0.3, i % 2 ? DARK : SAFETY, i * 0.9, 0.34, s * (it.h / 2 - 0.15)).box(0.3, 0.02, 0.42, i % 2 ? DARK : SAFETY, s * (it.w / 2 - 0.15), 0.34, i * 0.9);
      for (const k of [-1, 1]) frame.box(0.34, 1.1, 0.34, DARK, s * (it.w / 2 - 0.15), 0, k * (it.h / 2 - 0.15));
    }
    // The lever stands on the side that faces the beacon.
    const side = it.cargo === 'people' ? 1 : -1;
    frame.box(0.3, 1, 0.5, SAFETY, side * (it.w / 2 + 0.1), 0, 0).box(0.08, 0.5, 0.08, DARK, side * (it.w / 2 + 0.1), 1, 0, 0, 0, side * -0.5);
    g.add(frame.mesh(metal()));

    const lamp = new THREE.MeshBasicMaterial({ color: '#241d22' }), caps = new Batch();
    for (const s of [-1, 1]) for (const k of [-1, 1]) caps.box(0.24, 0.16, 0.24, '#ffffff', s * (it.w / 2 - 0.15), 1.1, k * (it.h / 2 - 0.15));
    caps.box(0.06, 0.14, 0.3, '#ffffff', side * (it.w / 2 + 0.27), 0.72, 0);
    g.add(caps.mesh(lamp, { cast: false, receive: false }));

    // Firelight at the bottom of the shaft.
    const fire = new THREE.Mesh(new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#1a0907' }));
    fire.position.y = 0.03;
    g.add(fire);

    const doors = [-1, 1].map((s) => {
      const leaf = new Batch(), hinge = new THREE.Group();
      leaf.box(W / 2 - 0.03, 0.12, H, STEEL, -s * W / 4, 0, 0).box(W / 2 - 0.2, 0.03, 0.12, DARK, -s * W / 4, 0.12, H * 0.44).box(W / 2 - 0.2, 0.03, 0.12, DARK, -s * W / 4, 0.12, -H * 0.44);
      this.emblem(leaf, it.cargo, -s * W / 4);
      hinge.position.set(s * W / 2, 0.18, 0);
      hinge.add(leaf.mesh(metal()));
      g.add(hinge);
      return { hinge, s };
    });

    const cargo = new THREE.Group(), deck = new Batch();
    deck.box(W - 0.1, 0.16, H - 0.1, '#5b5559', 0, 0, 0);
    if (it.cargo === 'harvest') this.grain(deck);
    cargo.add(deck.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })));
    g.add(cargo);
    return { it, x, z, lamp, fire, doors, cargo, puff: 0 };
  }

  // Painted on the doors, so each lift can be told apart from above.
  emblem(b, cargo, x) {
    const y = 0.13;
    if (cargo === 'people') {
      b.tube(0.27, 0.27, 0.02, PALE, x, y, -0.95, 14).box(0.72, 0.02, 0.85, PALE, x, y, -0.12).box(0.27, 0.02, 0.95, PALE, x - 0.17, y, 0.75).box(0.27, 0.02, 0.95, PALE, x + 0.17, y, 0.75);
    } else {
      b.box(0.09, 0.02, 2.5, '#f0bf55', x, y, 0.15);
      for (let i = 0; i < 5; i++) for (const s of [-1, 1]) b.box(0.22, 0.02, 0.46, '#f0bf55', x + s * 0.2, y, -0.95 + i * 0.36, s * -0.6);
      b.box(0.18, 0.02, 0.46, '#f0bf55', x, y, -1.25);
    }
  }

  grain(b) {
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      const x = i * 1.08, z = j * 1.08;
      for (const s of [-1, 1]) b.box(1.9, 1.05, 0.09, '#7d5a3a', x, 0.16, z + s * 0.9).box(0.09, 1.05, 1.9, '#7d5a3a', x + s * 0.9, 0.16, z);
      b.box(1.74, 0.86, 1.74, '#d79d35', x, 0.16, z);
      b.add(new THREE.ConeGeometry(1.02, 0.62, 18), '#eeb648', x, 1.3, z);
      b.add(new THREE.ConeGeometry(0.6, 0.36, 14), '#f8ca66', x + 0.22, 1.46, z - 0.14);
    }
    for (const [x, z, r] of [[0, 0, 0.3], [0.1, 1.9, 1.2], [-0.1, -1.9, 0.4]]) b.add(new THREE.SphereGeometry(0.34, 10, 8), '#b59a72', x, 1.32, z, 0, r, 0, [1, 0.55, 0.7]);
  }

  // People in work coats, in a loose line from the shelter to the road.
  gather(lift) {
    const parts = { coat: new Batch(), head: new Batch(), hair: new Batch(), leg: new Batch() };
    parts.coat.tube(0.27, 0.17, 0.78, '#ffffff', 0, 0.62, 0, 8).box(0.2, 0.16, 0.46, '#ffffff', 0, 1.26, 0);
    for (const s of [-1, 1]) parts.coat.add(new THREE.CylinderGeometry(0.05, 0.065, 0.6, 6), '#d8d8d8', 0.05, 1.08, s * 0.25, s * 0.12, 0, 0.2);
    parts.head.ball(0.135, '#ffffff', 0.02, 1.56, 0, [1, 1.12, 0.92], 2);
    parts.hair.ball(0.15, '#ffffff', -0.03, 1.61, 0, [1, 0.95, 1], 2);
    parts.leg.box(0.14, 0.7, 0.13, '#3a3036', 0, -0.7, 0).box(0.24, 0.09, 0.14, '#241d22', 0.05, -0.72, 0);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
    const make = (b, n = CROWD) => { const m = new THREE.InstancedMesh(b.geometry(), mat, n); m.castShadow = true; m.frustumCulled = false; this.group.add(m); return m; };
    const meshes = { coat: make(parts.coat), head: make(parts.head), hair: make(parts.hair), leg: make(parts.leg, CROWD * 2) };

    const coats = ['#8a5a3c', '#5d7a78', '#7d6f78', '#a08a5a', '#6a4a52', '#4f6474', '#94694a'], skins = ['#e0b596', '#c08a68', '#8d5f45', '#5e3d2c', '#d4a27e'], hairs = ['#2a1f1d', '#4a3226', '#8f8b88', '#6b4a2c', '#b9975e'];
    const c = new THREE.Color(), rnd = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
    const people = Array.from({ length: CROWD }, (_, i) => {
      meshes.coat.setColorAt(i, c.set(coats[Math.floor(rnd(i, 1) * coats.length)]));
      meshes.head.setColorAt(i, c.set(skins[Math.floor(rnd(i, 2) * skins.length)]));
      meshes.hair.setColorAt(i, c.set(hairs[Math.floor(rnd(i, 3) * hairs.length)]));
      // The front row, nearest the way out, leaves first.
      const row = Math.floor(i / 7), col = i % 7;
      return { x: lift.x + 1.8 - row * 0.68 + (rnd(i, 4) - 0.5) * 0.2, z: lift.z + 1.8 - col * 0.6 + (rnd(i, 5) - 0.5) * 0.2, size: i % 5 === 2 ? 0.6 + rnd(i, 6) * 0.12 : 0.92 + rnd(i, 6) * 0.14, side: (rnd(i, 7) - 0.5) * 1.8, ph: rnd(i, 8) * 6 };
    });
    const way = new THREE.CatmullRomCurve3([[OUT.x, OUT.z], [39.6, 61.9], [42.2, 65], [43, 70], [43, 77], [43, 84]].map(([x, z]) => new THREE.Vector3(x, 0, z)));
    return { meshes, people, way, long: way.getLength() };
  }

  walk(k, sim, t, height) {
    const { meshes, people, way, long } = this.crowd, o = new THREE.Object3D(), p = new THREE.Vector3(), d = new THREE.Vector3();
    const shy = [...sim.marines.map((m) => [m.x, m.y, 0.75]), ...sim.gleaners.map((g) => [g.x, g.y, 1.1])];
    people.forEach((q, i) => {
      let x = q.x, z = q.z, y = height + 0.16, a = Math.PI / 2, going = 0;
      const since = k - FIRST - i * GAP, off = Math.hypot(OUT.x - q.x, OUT.z - q.z) / PACE;
      if (since > 0 && since < off) { // off the deck
        const f = since / off;
        a = Math.atan2(OUT.z + q.side * 0.5 - q.z, OUT.x - q.x);
        x += (OUT.x - q.x) * f; z += (OUT.z + q.side * 0.5 - q.z) * f; going = 1;
        if (x > 36.9) y = 0;
      } else if (since >= off) {
        const u = Math.min(1, ((since - off) * PACE) / long);
        way.getPointAt(u, p); way.getTangentAt(u, d);
        const wide = q.side * (0.5 + Math.min(1, u * 5) * 0.5);
        x = p.x - d.z * wide; z = p.z + d.x * wide; y = 0; a = Math.atan2(d.z, d.x); going = u < 1 ? 1 : 0;
      }
      if (going) for (const [sx, sz, r] of shy) { const l = Math.hypot(x - sx, z - sz); if (l < r && l > 0.01) { x += ((x - sx) / l) * (r - l); z += ((z - sz) / l) * (r - l); } }
      const step = t * 7.5 + q.ph, s = since > off && (since - off) * PACE >= long ? 0 : q.size; // gone aboard
      o.position.set(x, y + (going ? Math.abs(Math.sin(step)) * 0.04 : Math.sin(t * 1.6 + q.ph) * 0.008), z);
      o.rotation.set(0, -a, 0);
      o.scale.setScalar(s);
      o.updateMatrix();
      for (const n of ['coat', 'head', 'hair']) meshes[n].setMatrixAt(i, o.matrix);
      const px = o.position.x, py = o.position.y, pz = o.position.z;
      for (const k2 of [0, 1]) {
        const w = (k2 ? 1 : -1) * 0.09 * s;
        o.position.set(px - Math.sin(a) * w, py + 0.74 * s, pz + Math.cos(a) * w);
        o.rotation.set(0, -a, going * Math.sin(step + k2 * Math.PI) * 0.5, 'YXZ');
        o.updateMatrix();
        meshes.leg.setMatrixAt(i * 2 + k2, o.matrix);
      }
      o.rotation.order = 'XYZ';
    });
    for (const m of Object.values(meshes)) m.instanceMatrix.needsUpdate = true;
  }

  update(dt, t, sim, fx) {
    const since = sim.choice ? sim.t - sim.chosenAt : -1;
    for (const l of this.lifts) {
      const mine = sim.choice === l.it.cargo, lost = sim.choice && !mine, live = !!sim.vars.lifts?.some((u) => u.on);
      const open = mine ? ease(...DOORS, since) : 0, up = mine ? ease(...RISE, since) : 0;
      for (const { hinge, s } of l.doors) hinge.rotation.z = -s * open * 1.85;
      l.cargo.visible = open > 0;
      l.cargo.position.y = -3 + up * 3.1;
      const flick = 0.75 + 0.25 * Math.sin(t * 13 + l.x) * Math.sin(t * 7.7);
      l.fire.material.color.setRGB(1.5 * flick, 0.42 * flick, 0.1);
      const pulse = 0.55 + 0.45 * Math.sin(t * 3.2);
      if (mine) l.lamp.color.setRGB(1.4, 3, 1.8);
      else if (lost && since < 9) l.lamp.color.setRGB(Math.sin(t * 21) > -0.2 ? 3 * (1 - since / 9) + 0.1 : 0.1, 0.12, 0.08);
      else if (live) l.lamp.color.setRGB(0.4 + 3.2 * pulse, 0.25 + 1.9 * pulse, 0.1 + 0.5 * pulse);
      else l.lamp.color.set('#241d22');

      // Smoke finds the seams while there is a fire below.
      const burn = lost ? Math.max(0.12, 1.6 - since * 0.12) : live || sim.vars.knocking || mine ? 0.4 : 0;
      l.puff += dt * burn * 9;
      while (l.puff > 1) {
        l.puff--;
        const along = (Math.random() - 0.5) * (l.it.h - 0.8);
        fx.puff(l.x + (Math.random() - 0.5) * 0.3, 0.3, l.z + along, 1, [0.13, 0.11, 0.12], { speed: 0.4, s0: 0.35, s1: 2.2, a: 0.34, life: 2.6, rise: 1.7 });
        if (lost && since < 9) fx.sparks(l.x, 0.35, l.z + along, 2, [2.4, 0.8, 0.25], 2.2, 0.9, 0.09);
      }
      if (mine && l.it.cargo === 'harvest' && up > 0.5 && Math.random() < dt * 16) fx.hot.add({ x: l.x + (Math.random() - 0.5) * 4.6, y: 1.7, z: l.z + (Math.random() - 0.5) * 4.6, vx: 0.3, vy: 0.35, vz: 0.1, drag: 0, life: 2.6, r: 1, gr: 0.7, b: 0.25, a: 0.8, s0: 0.07, s1: 0.03 });
      if (mine && l.it.cargo === 'people') { this.crowd ??= this.gather(l); this.walk(since, sim, t, l.cargo.position.y); }
    }
  }
}
