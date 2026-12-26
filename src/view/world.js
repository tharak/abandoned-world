// Turns a GameMap into scenery.
import * as THREE from 'three';
import { Batch, grime } from './batch.js';
import { groundTexture } from './textures.js';
import { makeRng } from '../sim/rng.js';

const WALLS = ['#8f8079', '#a08a72', '#767f82', '#96706a'];
const ROOFS = ['#5b4a52', '#6e4a3e', '#4a5358', '#5f5448'];
const BOXES = ['#a8552f', '#5d7a78', '#b58d42', '#7d6f78'];

export class WorldView {
  constructor(map, quality = 'high', sharpness = 8) {
    this.map = map;
    this.group = new THREE.Group();
    this.rng = makeRng(17);
    this.gates = [];
    this.heads = [];
    this.spin = [];
    this.lifts = [];
    this.wind = { value: 0 };
    this.solid = new Batch();
    this.shine = new Batch(); // self-lit bits

    const tex = groundTexture(map, quality === 'low' ? 2048 : 4096, sharpness);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(map.w, map.h),
      grime(new THREE.MeshStandardMaterial({ map: tex.color, bumpMap: tex.color, bumpScale: 1.4, roughness: 0.95 }), 0.22, 0.6),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(map.w / 2, 0, map.h / 2);
    ground.receiveShadow = true;
    this.group.add(ground);
    const beyond = new THREE.Mesh(new THREE.PlaneGeometry(map.w + 120, map.h + 120), new THREE.MeshStandardMaterial({ color: '#2a1b1c', roughness: 1 }));
    beyond.rotation.x = -Math.PI / 2;
    beyond.position.set(map.w / 2, -0.06, map.h / 2);
    this.group.add(beyond);

    for (const it of map.items) this[it.t]?.(it);
    this.group.add(this.solid.mesh(grime(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.12 }), 0.6)));
    this.group.add(this.shine.mesh(new THREE.MeshBasicMaterial({ vertexColors: true }), { cast: false, receive: false }));
    this.plant();
    this.poles();
  }

  mid(it) { return [it.x + it.w / 2, it.y + it.h / 2]; }

  wall(it) {
    const [x, z] = this.mid(it), b = this.solid;
    b.box(it.w, it.tall, it.h, WALLS[it.tint % 4], x, 0, z);
    b.box(it.w + 0.14, 0.14, it.h + 0.14, '#3a3036', x, it.tall, z);
    b.box(it.w + 0.1, 0.34, it.h + 0.1, '#4a3f42', x, 0, z);
    const long = it.w > it.h, len = Math.max(it.w, it.h);
    for (let i = 2; i < len - 1; i += 3) {
      if (long) b.box(0.22, it.tall - 0.1, it.h + 0.16, '#57494c', it.x + i, 0, z);
      else b.box(it.w + 0.16, it.tall - 0.1, 0.22, '#57494c', x, 0, it.y + i);
    }
  }

  house(it) {
    const [x, z] = this.mid(it), b = this.solid, t = it.tall, roof = ROOFS[it.tint % 4];
    b.box(it.w, t, it.h, WALLS[it.tint % 4], x, 0, z);
    b.box(it.w + 0.1, 0.4, it.h + 0.1, '#4a3f42', x, 0, z);
    // Low pitched roof: two slabs and a ridge, laid along the long side.
    const wide = it.w >= it.h, span = wide ? it.h : it.w, run = (wide ? it.w : it.h) + 0.7, tilt = 0.3, half = span / 2 / Math.cos(tilt) + 0.35;
    for (const s of [-1, 1]) {
      if (wide) b.box(run, 0.16, half, roof, x, t + span * 0.077, z + s * span * 0.25, 0, s * tilt);
      else b.box(half, 0.16, run, roof, x + s * span * 0.25, t + span * 0.077, z, 0, 0, -s * tilt);
      for (let i = -run / 2 + 0.5; i < run / 2; i += 1) {
        if (wide) b.box(0.07, 0.24, half, '#3d3238', x + i, t + span * 0.077, z + s * span * 0.25, 0, s * tilt);
        else b.box(half, 0.24, 0.07, '#3d3238', x + s * span * 0.25, t + span * 0.077, z + i, 0, 0, -s * tilt);
      }
    }
    b.box(wide ? run : 0.4, 0.2, wide ? 0.4 : run, '#3a3036', x, t + span * 0.155 + 0.05, z);
    b.box(0.8, 1, 0.8, '#57494c', x + it.w * 0.28, t + 0.3, z - it.h * 0.15);
    // Front door and dark windows on the side the camera sees.
    b.box(1.2, 2.1, 0.12, '#33262a', x - it.w * 0.2, 0, it.y + it.h + 0.03);
    b.box(1.5, 0.12, 0.5, '#4a3f42', x - it.w * 0.2, 2.15, it.y + it.h + 0.2);
    for (const k of [0.08, 0.32]) {
      b.box(1, 0.9, 0.1, '#1d191f', x + it.w * k, 1.2, it.y + it.h + 0.03);
      b.box(1.16, 0.1, 0.18, '#3a3036', x + it.w * k, 1.1, it.y + it.h + 0.06);
    }
  }

  container(it) {
    const [x, z] = this.mid(it), b = this.solid, col = BOXES[it.tint % 4], h = 2.5;
    b.box(it.w - 0.12, h, it.h - 0.12, col, x, 0.12, z);
    const long = it.w >= it.h, len = Math.max(it.w, it.h);
    for (let i = 0.3; i < len; i += 0.42) long ? b.box(0.16, h - 0.3, it.h, col, it.x + i, 0.25, z) : b.box(it.w, h - 0.3, 0.16, col, x, 0.25, it.y + i);
    for (const i of [0.06, len - 0.06]) long ? b.box(0.14, h + 0.12, it.h + 0.04, '#3d3034', it.x + i, 0.08, z) : b.box(it.w + 0.04, h + 0.12, 0.14, '#3d3034', x, 0.08, it.y + i);
    b.box(long ? 1.4 : it.w * 0.5, 0.05, long ? it.h * 0.4 : 1.4, '#d8c7a8', x, h + 0.13, z);
  }

  crate(it) {
    const b = this.solid;
    b.box(0.94, 0.9, 0.94, '#8a6a48', it.x + 0.5, 0, it.y + 0.5, it.turn);
    b.box(1, 0.1, 1, '#4d3a32', it.x + 0.5, 0.1, it.y + 0.5, it.turn);
    b.box(1, 0.1, 1, '#4d3a32', it.x + 0.5, 0.78, it.y + 0.5, it.turn);
    if (it.n > 1) { b.box(0.7, 0.62, 0.7, '#9c7b52', it.x + 0.46, 0.9, it.y + 0.52, -it.turn * 2); b.box(0.74, 0.08, 0.74, '#4d3a32', it.x + 0.46, 1.36, it.y + 0.52, -it.turn * 2); }
  }

  bags(it) {
    const long = it.w >= it.h, len = Math.max(it.w, it.h);
    for (let row = 0; row < 3; row++) for (let i = 0; i < len / 0.7; i++) {
      const at = i * 0.7 + (row % 2) * 0.35 + 0.3;
      if (at > len) continue;
      const tone = this.rng.pick(['#a08f70', '#927f62', '#b09d7c']);
      const x = long ? it.x + at : it.x + 0.5, z = long ? it.y + 0.5 : it.y + at;
      this.solid.ball(0.36, tone, x, 0.16 + row * 0.27, z, long ? [1.12, 0.46, 1.15 - row * 0.18] : [1.15 - row * 0.18, 0.46, 1.12]);
    }
  }

  fence(it) {
    const long = it.dir === 'h', len = Math.max(it.w, it.h);
    for (let i = 0; i <= len; i += 2) this.solid.box(0.13, 1.2, 0.13, '#6d574a', it.x + (long ? i : 0.5), 0, it.y + (long ? 0.5 : i), 0, 0, this.rng.range(-0.1, 0.1));
    for (const y of [0.45, 0.95]) long ? this.solid.box(len, 0.1, 0.06, '#8a7160', it.x + len / 2, y, it.y + 0.5, 0, 0, this.rng.range(-0.015, 0.015)) : this.solid.box(0.06, 0.1, len, '#8a7160', it.x + 0.5, y, it.y + len / 2);
  }

  silo(it) {
    const b = this.solid;
    b.tube(it.r, it.r, it.tall, '#9c9189', it.x, 0, it.y, 20);
    b.tube(it.r + 0.08, 0.3, it.r * 0.55, '#7a4c3c', it.x, it.tall, it.y, 20);
    for (let y = 1; y < it.tall; y += 1.2) b.tube(it.r + 0.06, it.r + 0.06, 0.12, '#5d5254', it.x, y, it.y, 20);
    b.box(0.5, it.tall, 0.12, '#4a3f42', it.x + it.r * 0.3, 0, it.y + it.r * 0.98);
  }

  rock(it) {
    const g = new THREE.IcosahedronGeometry(it.r, 1), p = g.attributes.position, r = makeRng(Math.floor(it.x * 31 + it.y * 17));
    const seen = {};
    for (let i = 0; i < p.count; i++) {
      const k = `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`;
      const s = (seen[k] ??= r.range(0.78, 1.16));
      p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s);
    }
    g.computeVertexNormals();
    this.solid.add(g, r.pick(['#6d5350', '#5f4a4c', '#7a5d52']), it.x, it.r * 0.22, it.y, 0, it.turn, 0, [1.05, it.squash, 1.05]);
  }

  tree(it) {
    const b = this.solid, s = it.size, r = makeRng(Math.floor(it.x * 13 + it.y * 7));
    b.tube(0.2 * s, 0.1 * s, 2.6 * s, '#4c3a38', it.x, 0, it.y, 6);
    for (let i = 0; i < 6; i++) {
      const a = it.turn + i * 1.1, up = 0.6 + r() * 0.5, len = (1.1 + r()) * s;
      const limb = new THREE.CylinderGeometry(0.025 * s, 0.075 * s, len, 5).translate(0, len / 2, 0).rotateZ(-up).rotateY(a);
      b.add(limb, '#4c3a38', it.x, (1.3 + i * 0.22) * s, it.y);
    }
  }

  truck(it) {
    const [x, z] = this.mid(it), g = new Batch(), ry = it.dir === 'h' ? 0 : Math.PI / 2;
    g.box(4.7, 0.35, 1.7, '#3a3036', 0, 0.55, 0).box(2.9, 1.3, 1.85, '#b0893f', -0.85, 0.9, 0).box(1.3, 1.5, 1.75, '#c9b99c', 1.55, 0.7, 0).box(0.5, 0.6, 1.5, '#1d191f', 2, 1.45, 0).box(0.8, 0.5, 1.6, '#c9b99c', 2.2, 0.7, 0);
    for (const wx of [-1.7, -0.6, 1.7]) for (const s of [-1, 1]) g.tube(0.48, 0.48, 0.34, '#241d22', wx, 0.31, s * 0.86, 12, Math.PI / 2);
    this.solid.add(g.geometry(), '#ffffff', x, 0, z, 0, ry);
    this.tint(g);
  }

  // `Batch.add` paints one colour; nested batches keep their own.
  tint(b) {
    const g = this.solid.parts.at(-1), src = b.parts, out = g.attributes.color.array;
    let o = 0;
    for (const p of src) { out.set(p.attributes.color.array, o); o += p.attributes.color.array.length; }
  }

  lander(it) {
    const [x, z] = this.mid(it), b = this.solid;
    // A squat ship: hull, side pods, open ramp toward the road.
    b.tube(2.5, 2.1, 1.7, '#8b8580', x - 0.2, 0.9, z, 8).tube(2.1, 1.1, 0.8, '#6c666a', x - 0.2, 2.6, z, 8);
    for (const s of [-1, 1]) {
      b.tube(0.75, 0.75, 3.4, '#5b5559', x - 0.4, -0.35, z + s * 2.75, 12, 0, 0, Math.PI / 2).tube(0.9, 0.7, 0.6, '#33292f', x - 2.3, 1.05, z + s * 2.75, 12, 0, 0, Math.PI / 2);
      b.box(1.8, 0.18, 0.5, '#c2632f', x - 0.2, 2.1, z + s * 2.75);
      for (const k of [-1.4, 1.2]) b.box(0.22, 1.4, 0.22, '#33292f', x + k, 0, z + s * 2.2, 0, s * 0.2);
    }
    b.box(1.8, 0.14, 2, '#57494c', x + 2.7, 0.35, z, 0, 0, -0.42);
    this.shine.box(0.1, 0.12, 1.5, '#ffdcae', x + 2.02, 2.1, z).box(0.3, 0.1, 0.3, '#ff5b3a', x - 0.2, 3.42, z);
  }

  tram(it) {
    const [x, z] = this.mid(it), b = this.solid;
    b.box(it.w, 2.2, it.h - 0.6, '#a65a38', x, 0.5, z).box(it.w + 0.2, 0.3, it.h - 0.2, '#3a3036', x, 0.3, z).box(it.w - 0.4, 0.3, it.h - 1, '#d3c2a4', x, 2.7, z);
    for (let i = 1; i < it.w - 0.5; i += 1.6) b.box(1.1, 0.8, 0.1, '#1d191f', it.x + i + 0.3, 1.4, it.y + 0.28);
    for (const s of [0.6, 1.9]) b.box(it.w + 16, 0.1, 0.12, '#8d8583', x - 4, 0, it.y + s + 0.3);
  }

  generator(it) {
    const [x, z] = this.mid(it), b = this.solid;
    b.box(it.w, 0.3, it.h, '#3a3036', x, 0, z).tube(1.15, 1.15, it.w - 1.4, '#9a6a37', x - 0.3, -0.35, z, 14, 0, 0, Math.PI / 2);
    b.parts.at(-1).translate(0, 0, 0);
    b.box(1.1, 2.1, it.h - 0.5, '#6c666a', it.x + it.w - 0.7, 0.3, z).tube(0.22, 0.22, 1.6, '#4a3f42', it.x + 1, 1.8, z - 0.5, 8);
    this.shine.box(0.5, 0.16, 0.06, '#ff5b3a', it.x + it.w - 0.7, 1.6, it.y + it.h - 0.2);
  }

  console(it) {
    const [x, z] = this.mid(it);
    this.solid.box(it.w, 0.9, it.h * 0.8, '#5b5559', x, 0, z).box(it.w, 0.5, 0.2, '#3a3036', x, 0.9, z - it.h * 0.25);
    const wide = it.w > it.h;
    this.shine.box(wide ? it.w - 0.4 : 0.3, 0.03, wide ? 0.34 : it.h - 0.5, '#79e0a8', x, 0.91, z + (wide ? 0.12 : 0));
  }

  breaker(it) {
    const [x, z] = this.mid(it);
    this.solid.box(it.w, 2, 0.5, '#b0893f', x, 0, z - 0.1).box(0.3, 0.5, 0.16, '#33292f', x + 0.4, 1, z + 0.2);
    this.shine.box(0.7, 0.16, 0.05, '#ff5b3a', x - 0.3, 1.5, z + 0.17);
  }

  desk(it) {
    const [x, z] = this.mid(it);
    this.solid.box(it.w, 0.1, it.h * 0.8, '#8a6a48', x, 0.75, z).box(0.1, 0.75, 0.6, '#4d3a32', it.x + 0.15, 0, z).box(0.1, 0.75, 0.6, '#4d3a32', it.x + it.w - 0.15, 0, z);
    this.shine.box(0.34, 0.12, 0.22, '#79e0a8', x, 0.86, z);
  }

  mast(it) {
    const [x, z] = this.mid(it), b = this.solid;
    b.box(it.w, 0.5, it.h, '#5b5559', x, 0, z);
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(0.14, 8, 0.14, '#8d8583', x + i * 0.75, 0.5, z + j * 0.75, 0, -j * 0.08, i * 0.08);
    for (let y = 1.6; y < 8; y += 1.4) b.box(1.6 - y * 0.12, 0.08, 1.6 - y * 0.12, '#6c666a', x, y, z);
    this.shine.box(0.24, 0.24, 0.24, '#ff5b3a', x, 8.6, z);
  }

  press(it) {
    const [x, z] = this.mid(it), b = this.solid;
    b.box(it.w, 1.1, it.h, '#5b5559', x, 0, z).box(it.w * 0.5, 1.4, it.h * 0.8, '#7d6f4a', x - it.w * 0.18, 1.1, z).box(it.w * 0.24, 0.8, it.h * 0.6, '#8d8583', x + it.w * 0.28, 1.1, z);
    for (let i = 0.8; i < it.w; i += 1.3) b.tube(0.2, 0.2, it.h + 0.1, '#33292f', it.x + i, 0.85 - it.h / 2, z, 8, Math.PI / 2);
    b.box(0.5, 0.5, it.h * 0.9, '#c2632f', x + it.w * 0.45, 0.3, z);
  }

  crusher(it) {
    const [x, z] = this.mid(it), b = this.solid;
    b.box(it.w, 1.2, it.h, '#5b5559', x, 0, z).tube(1.1, 1.9, 1.7, '#a65a38', x, 1.2, z, 4, 0, Math.PI / 4).box(it.w + 2, 0.3, 1, '#33292f', x + 1, 1.3, z, 0, 0, -0.15);
  }

  hatch(it) {
    const [x, z] = this.mid(it);
    this.solid.box(it.w, 0.3, it.h, '#b0893f', x, 0, z).tube(0.75, 0.75, 0.2, '#33292f', x, 0.3, z, 16);
    this.shine.box(0.5, 0.06, 0.1, '#79e0a8', x, 0.5, z);
  }

  beacon(it) {
    const [x, z] = this.mid(it), b = this.solid;
    b.tube(3, 2.5, 1.4, '#6c666a', x, 0, z, 12).tube(1.5, 0.9, 6, '#8d8583', x, 1.4, z, 10);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; b.box(0.25, 5.4, 0.7, '#5b5559', x + Math.cos(a) * 1.7, 1.2, z + Math.sin(a) * 1.7, -a, 0, 0.2); }
    b.tube(1.7, 1.7, 0.4, '#3a3036', x, 7.4, z, 12);
    this.beaconLamp = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 1.5, 12), new THREE.MeshBasicMaterial({ color: '#3b3136' }));
    this.beaconLamp.position.set(x, 8.6, z);
    this.group.add(this.beaconLamp);
  }

  lift(it) { this.lifts.push(it); } // moving parts: see lifts.js

  gate(it) {
    const [x, z] = this.mid(it), b = new Batch(), long = it.w >= it.h;
    b.box(it.w, 3.8, long ? 0.8 : it.h, '#8b8580', 0, 0, 0);
    for (let i = -2; i <= 2; i++) b.box(0.3, 3.8, 1, '#5b5559', i * (it.w / 5), 0, 0);
    b.box(it.w * 0.8, 0.35, 1.04, '#c2632f', 0, 1.7, 0);
    const mesh = b.mesh(grime(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.4 }), 0.5));
    mesh.position.set(x, 0, z);
    this.group.add(mesh);
    this.gates.push({ gate: it.gate, mesh });
  }

  pole(it) {
    const b = this.solid;
    b.box(0.5, 0.3, 0.5, '#3a3036', it.x, 0, it.y).tube(0.09, 0.07, 4.6, '#7d7472', it.x, 0.2, it.y, 6).box(1.1, 0.16, 0.4, '#3a3036', it.x, 4.7, it.y);
    this.heads.push(it);
  }

  poles() {
    this.bulbs = this.heads.map((it) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 0.32), new THREE.MeshBasicMaterial({ color: '#241d22' }));
      m.position.set(it.x, 4.62, it.y);
      this.group.add(m);
      return { lamp: it.lamp, mesh: m };
    });
  }

  // Dead crops: thousands of bent stalks, swaying.
  plant() {
    const fields = this.map.items.filter((i) => i.t === 'crops');
    const spots = [];
    for (const f of fields) for (let j = 0.5; j < f.h; j += 0.9) for (let i = 0.3; i < f.w; i += 0.62) {
      if (this.rng() > f.density) continue;
      const x = f.x + (f.dir === 'h' ? i : j) + this.rng.range(-0.15, 0.15), z = f.y + (f.dir === 'h' ? j : i) + this.rng.range(-0.12, 0.12);
      if (this.map.at(x, z) !== 0 || this.map.paint.some((p) => p.t !== 'furrow' && x > p.x - 0.4 && z > p.y - 0.4 && x < p.x + (p.w ?? 0) + 0.4 && z < p.y + (p.h ?? 0) + 0.4)) continue;
      if (this.map.paint.some((p) => p.t === 'churn' && Math.hypot(p.x - x, p.y - z) < p.r)) continue;
      spots.push([x, z]);
    }
    if (!spots.length) return;
    const b = new Batch();
    // A tuft: five thin stems leaning apart, each with a drooping blade and a seed head.
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26 + 0.4, lean = 0.12 + (i % 3) * 0.1, tall = 0.95 + (i % 2) * 0.35;
      const at = [Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08];
      b.add(new THREE.CylinderGeometry(0.009, 0.02, tall, 3).translate(0, tall / 2, 0).rotateZ(-lean).rotateY(-a), i % 2 ? '#8f7046' : '#7b5c3a', ...at);
      b.add(new THREE.ConeGeometry(0.035, 0.26, 4).translate(0, tall + 0.08, 0).rotateZ(-lean).rotateY(-a), '#a98552', ...at);
      const blade = new THREE.BufferGeometry();
      blade.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0.4, -0.016, 0, 0.4, 0.016, 0.26, 0.6, 0, 0.26, 0.6, 0, 0, 0.4, 0.016, 0.48, 0.34, 0]), 3));
      blade.computeVertexNormals();
      b.add(blade.rotateY(-a - 0.7), '#6e5534', ...at);
    }
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
    mat.onBeforeCompile = (s) => {
      s.uniforms.wind = this.wind;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float wind;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          { float ph = instanceMatrix[3].x * 0.35 + instanceMatrix[3].z * 0.22;
            transformed.x += (sin(wind * 1.3 + ph) * 0.13 + sin(wind * 3.1 + ph * 2.7) * 0.04) * position.y * position.y; }`);
    };
    const mesh = new THREE.InstancedMesh(b.geometry(), mat, spots.length);
    const o = new THREE.Object3D(), c = new THREE.Color();
    spots.forEach(([x, z], i) => {
      o.position.set(x, 0, z);
      o.rotation.set(this.rng.range(-0.25, 0.25), this.rng() * 6.28, this.rng.range(-0.25, 0.25));
      const s = this.rng.range(0.65, 1.25);
      o.scale.set(s, s * this.rng.range(0.8, 1.15), s);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, c.setHSL(0.08, 0.25, this.rng.range(0.4, 0.8)));
    });
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.frustumCulled = false;
    this.group.add(mesh);
  }

  update(dt, t, sim) {
    this.wind.value = t;
    for (const { gate, mesh } of this.gates) if (gate.open && mesh.position.y > -4.2) mesh.position.y -= dt * 0.9;
    for (const { lamp, mesh } of this.bulbs) {
      const out = lamp.flicker && Math.sin(t * 17 + lamp.x) + Math.sin(t * 7.3 + lamp.y) > 0.9;
      lamp.live = lamp.on && !out ? 1 : 0;
      mesh.material.color.set(lamp.live ? 0xffe6bd : 0x241d22);
      if (lamp.live) mesh.material.color.multiplyScalar(2.2);
    }
    if (this.beaconLamp && sim.vars.beacon) this.beaconLamp.material.color.setRGB(5, 4.4, 3.2);
  }

  dispose() { this.group.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose?.(); }); }
}
