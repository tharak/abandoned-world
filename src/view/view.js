// Draws a Sim. Owns the scene for one mission; reacts to its events.
import * as THREE from 'three';
import { WorldView } from './world.js';
import { HarrowsView, GleanerView } from './actors.js';
import { MarineView } from './marines.js';
import { LiftsView } from './lifts.js';
import { Fx } from './fx.js';
import { castRay } from '../sim/map.js';

// Lamp beams: length, half angle, and how many rays feel for walls across each.
const BEAM = 11, SPREAD = Math.atan(4.2 / BEAM), RAYS = 17;

const EMBER = [2.4, 0.75, 0.3], PEARL = [1.5, 1.1, 2.1], DUST = [0.3, 0.21, 0.18];
const ICHOR = ['#5e1f12', '#4a1a14', '#6e2a14'];

export class View {
  constructor(engine, sim, { quality = 'high' } = {}) {
    this.engine = engine;
    this.sim = sim;
    this.quality = quality;
    this.t = 0;
    const scene = (this.scene = new THREE.Scene());
    scene.background = new THREE.Color('#120c12');
    scene.fog = new THREE.FogExp2('#171018', 0.007);

    scene.add((this.sky = new THREE.HemisphereLight('#8a93c4', '#4a2c26', 0.85)));
    const moon = (this.moon = new THREE.DirectionalLight('#9fb0e6', 0.85));
    moon.castShadow = quality === 'high';
    moon.shadow.mapSize.set(2048, 2048);
    Object.assign(moon.shadow.camera, { left: -26, right: 26, top: 22, bottom: -22, near: 1, far: 70 });
    moon.shadow.bias = -0.0008;
    moon.shadow.normalBias = 0.04;
    scene.add(moon, moon.target);

    this.world = new WorldView(sim.map, quality, engine.renderer.capabilities.getMaxAnisotropy());
    this.lifts = new LiftsView(this.world.lifts);
    this.world.group.add(this.lifts.group);
    this.fx = new Fx();
    this.harrows = new HarrowsView();
    this.gleaners = new Map();
    this.marines = sim.marines.map((m) => new MarineView(m.who));
    scene.add(this.world.group, this.fx.group, this.harrows.group, ...this.marines.map((m) => m.group));

    // Shoulder lamps. Only as many cast shadows as the machine can afford.
    const casters = quality === 'high' ? 4 : 1;
    this.lamps = sim.marines.map((m, i) => {
      const l = new THREE.SpotLight('#ffe9c6', 0, 26, 0.44, 0.6, 0.75);
      l.castShadow = i < casters;
      const crisp = quality === 'low' ? 1024 : i ? 1024 : 2048;
      l.shadow.mapSize.set(crisp, crisp);
      l.shadow.camera.near = 0.5;
      l.shadow.bias = -0.002;
      l.shadow.normalBias = 0.03;
      scene.add(l, l.target);
      return l;
    });
    this.cones = sim.marines.map(() => {
      const g = new THREE.ConeGeometry(4.2, BEAM, 26, 1, true).translate(0, -BEAM / 2, 0).rotateZ(Math.PI / 2);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        uniforms: { k: { value: 0 }, reach: { value: new Float32Array(RAYS).fill(BEAM) } },
        vertexShader: 'varying vec3 n, v, p; void main(){ p = position; vec4 w = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); v = normalize(-w.xyz); gl_Position = projectionMatrix * w; }',
        fragmentShader: `
          uniform float k, reach[${RAYS}]; varying vec3 n, v, p;
          void main(){
            float at = clamp(atan(p.z, p.x) / ${SPREAD.toFixed(5)} * 0.5 + 0.5, 0.0, 1.0) * ${(RAYS - 1).toFixed(1)};
            int i = int(min(floor(at), ${(RAYS - 2).toFixed(1)}));
            float wall = mix(reach[i], reach[i + 1], at - float(i));
            float f = pow(abs(dot(normalize(n), normalize(v))), 1.6) * (1.0 - smoothstep(wall - 0.25, wall, length(p.xz)));
            gl_FragColor = vec4(vec3(1.0, 0.88, 0.7) * f * pow(1.0 - clamp(p.x / ${BEAM.toFixed(1)}, 0.0, 1.0), 1.8) * k, 1.0);
          }`,
      }));
      m.renderOrder = 6;
      scene.add(m);
      return m;
    });

    // A fixed pool of point lights; shaders never recompile mid-fight.
    const point = (color, reach) => { const l = new THREE.PointLight(color, 0, reach, 1.6); scene.add(l); return l; };
    this.flash = [point('#ffb765', 11), point('#ffb765', 9)];
    this.blast = point('#ff8a48', 24);
    this.flareLights = [point('#7dffb2', 20), point('#7dffb2', 20)];
    this.poleLights = Array.from({ length: quality === 'low' ? 2 : 4 }, () => point('#ffd9a0', 17));
    this.beacon = point('#fff0cc', 90);
    this.beacon.decay = 0.9;
    this.beacon.position.set(43, 13, 41);
    this.halo = point('#cfd4ff', 9); // so your own feet are never pitch black

    this.shells = new Map();
    this.shellMesh = (kind) => new THREE.Mesh(kind === 'grenade' ? new THREE.IcosahedronGeometry(0.16, 0) : new THREE.CylinderGeometry(0.06, 0.06, 0.42, 6), new THREE.MeshBasicMaterial({ color: kind === 'grenade' ? '#c9b58a' : new THREE.Color(1.6, 4, 2.4) }));
    this.pickups = new Map();
    this.burrows = new Map();
    for (const b of sim.bodies) this.body(b);
    this.lead = null;
    this.look = new THREE.Vector3();
    this.near = 0; // how close the nearest cloaked gleaner is, 0..1
    this.hurt = 0;
    engine.swap(scene);
    engine.jump(sim.leader.x, sim.leader.y);
  }

  body(b) { b.drawn = true; this.harrows.drop(b.x, b.y, b.a, 1, b.cut, 0, true); this.fx.splat(b.x, b.y, 1.3, ICHOR[0], 1e6); }

  on(e) {
    const { fx, engine } = this;
    switch (e.type) {
      case 'shot': {
        const big = e.gun === 'revolver';
        fx.tracer(e.x, e.y, e.x1, e.y1, e.mine, e.gun);
        this.marines[e.index].fired();
        if (big && e.mine) engine.shake = Math.min(1, engine.shake + 0.16);
        const l = this.flash[e.mine ? 0 : 1];
        l.position.set(e.x, 1.4, e.y);
        l.intensity = (e.mine ? 34 : 18) * (big ? 1.7 : e.gun === 'minigun' ? 0.8 : 1);
        const a = Math.atan2(e.y1 - e.y, e.x1 - e.x);
        fx.hot.add({ x: e.x + Math.cos(a) * 0.6, y: 1.24, z: e.y + Math.sin(a) * 0.6, vx: 0, vy: 0, vz: 0, life: 0.05, r: 2.2, gr: 1.4, b: 0.6, a: 1, s0: big ? 1.25 : 0.7, s1: 0.4 });
        if (e.hit === 'harrow') { fx.sparks(e.x1, 0.26, e.y1, 5, EMBER, 5, 0.4, 0.13, a, 1.6); if (Math.random() < 0.35) fx.splat(e.x1 + Math.cos(a) * 0.8, e.y1 + Math.sin(a) * 0.8, 0.7 + Math.random() * 0.7, ICHOR[1]); }
        else if (e.hit === 'gleaner') fx.sparks(e.x1, 1.7, e.y1, 6, PEARL, 7, 0.35, 0.13, a + Math.PI, 2);
        else if (e.hit === 'wall') { fx.sparks(e.x1, 1, e.y1, 3, [1.8, 1.2, 0.7], 4, 0.22, 0.09, a + Math.PI, 2.2); fx.puff(e.x1, 1, e.y1, 1, [0.42, 0.36, 0.34], { s0: 0.2, s1: 0.8, a: 0.3, life: 0.5 }); }
        if (e.mine) engine.shake = Math.min(1, engine.shake + 0.09);
        break;
      }
      case 'kill':
        this.harrows.drop(e.x, e.y, e.a, e.size, e.cut, e.dir);
        fx.splat(e.x + Math.cos(e.dir) * 0.5, e.y + Math.sin(e.dir) * 0.5, 0.95 + Math.random() * 0.7, ICHOR[Math.floor(Math.random() * 3)]);
        fx.sparks(e.x, 0.3, e.y, e.cut ? 18 : 11, e.cut ? PEARL : EMBER, 6, 0.55, 0.16, e.dir, 3.4);
        fx.puff(e.x, 0.25, e.y, 2, [0.3, 0.12, 0.09], { s0: 0.3, s1: 1, a: 0.4, life: 0.6 });
        break;
      case 'erupt': case 'dive':
        fx.puff(e.x, 0.1, e.y, 9, DUST, { speed: 2.6, s0: 0.45, s1: 1.5, a: 0.5, life: 1.1, rise: 2.4 });
        fx.sparks(e.x, 0.1, e.y, 9, [0.42, 0.28, 0.2], 5, 0.7, 0.16);
        fx.splat(e.x, e.y, 1.3, '#24171a');
        break;
      case 'boom':
        this.blast.position.set(e.x, 1.8, e.y); this.blast.intensity = 420;
        engine.shake = Math.min(1.5, engine.shake + 0.95);
        fx.sparks(e.x, 0.6, e.y, 46, [3, 1.7, 0.7], 13, 0.7, 0.2);
        for (let i = 0; i < 14; i++) { const a = Math.random() * 6.28, v = Math.random() * 5; fx.hot.add({ x: e.x, y: 0.8, z: e.y, vx: Math.cos(a) * v, vy: 2 + Math.random() * 3, vz: Math.sin(a) * v, drag: 3, life: 0.35 + Math.random() * 0.25, r: 2.4, gr: 1.05, b: 0.35, a: 0.9, s0: 1.4, s1: 3 }); }
        fx.puff(e.x, 0.8, e.y, 16, [0.16, 0.12, 0.13], { speed: 4, s0: 1.2, s1: 4.4, a: 0.55, life: 1.9, rise: 2.2 });
        fx.ring(e.x, e.y, e.r * 1.25, '#ffb070');
        fx.splat(e.x, e.y, e.r * 1.6, '#140d10');
        break;
      case 'collapse': {
        const b = this.burrows.get(`${e.x},${e.y}`);
        if (b) b.closing = 1;
        fx.puff(e.x, 0.5, e.y, 34, DUST, { speed: 6, s0: 1.4, s1: 5, a: 0.6, life: 2.6, rise: 3 });
        engine.shake = 1.5;
        break;
      }
      case 'bite':
        fx.sparks(e.x, 1.1, e.y, 6, [1.3, 0.12, 0.08], 4, 0.4, 0.13);
        if (e.index === this.sim.lead) { this.hurt = Math.min(1, this.hurt + e.dmg / 28); engine.shake = Math.min(1.2, engine.shake + e.dmg / 40); }
        if (Math.random() < 0.4) fx.splat(e.x, e.y, 0.9, '#5a0f12');
        break;
      case 'down': fx.splat(e.x, e.y, 1.9, '#5a0f12'); break;
      case 'shove': fx.ring(e.x + Math.cos(e.a), e.y + Math.sin(e.a), 2.4, '#ffe2b8', 0.28); engine.shake = Math.min(1, engine.shake + 0.35); break;
      case 'slash': if (e.mine && e.hits) engine.shake = Math.min(1, engine.shake + 0.14); break;
      case 'brace': if (e.on) fx.puff(e.x, 0.1, e.y, 6, DUST, { speed: 1.8, s0: 0.3, s1: 1.1, a: 0.4, life: 0.7 }); break;
      case 'strike': fx.sparks(e.x + Math.cos(e.a) * 2, 1, e.y + Math.sin(e.a) * 2, 12, PEARL, 8, 0.3, 0.12, e.a + 1.4, 1.2); engine.shake = Math.min(1.2, engine.shake + 0.3); break;
      case 'spark': { for (const [g, v] of this.gleaners) if (Math.hypot(g.x - e.x, g.y - e.y) < 0.1) v.mat.uniforms.flash.value = 0.7; break; }
      case 'cloak': for (let i = 0; i < 16; i++) fx.hot.add({ x: e.x + (Math.random() - 0.5) * 0.8, y: Math.random() * 3, z: e.y + (Math.random() - 0.5) * 0.8, vx: 0, vy: 0.8, vz: 0, life: 0.9, r: 0.9, gr: 0.65, b: 1.3, a: 0.8, s0: 0.12, s1: 0.02 }); break;
      case 'gleanerDie':
        fx.sparks(e.x, 1.8, e.y, 60, PEARL, 9, 1, 0.17);
        fx.ring(e.x, e.y, 4, '#d9b8ff', 0.7);
        fx.sparks(e.x, 1.4, e.y, 30, [1.6, 1.1, 0.6], 7, 0.8, 0.14);
        fx.puff(e.x, 1.4, e.y, 10, [0.2, 0.17, 0.24], { speed: 2.5, s0: 0.6, s1: 2.6, a: 0.5, life: 1.6, rise: 1.8 });
        fx.splat(e.x, e.y, 2.4, '#1c1824');
        for (let i = 0; i < 6; i++) fx.splat(e.x + (Math.random() - 0.5) * 2.6, e.y + (Math.random() - 0.5) * 2.6, 0.7, i % 2 ? '#8c8399' : '#3d3949');
        engine.shake = 1;
        break;
      case 'pickup': fx.ring(e.x, e.y, 1.6, '#9dffc4', 0.4); break;
      case 'sweep': this.blast.position.set(43, 6, 43); this.blast.intensity = 2600; engine.shake = 1.6; fx.ring(43, 43, 46, '#ffe6b8', 1.5); fx.ring(43, 43, 38, '#ffb070', 1.9); this.white = 1; break;
      case 'beacon': this.white = 0.8; break;
      case 'choice': engine.shake = 0.8; break;
      case 'knock': engine.shake = Math.max(engine.shake, 0.1 * e.k); break;
    }
  }

  draw(dt) {
    const { sim, engine, fx } = this;
    this.t += dt;
    const t = this.t, lead = sim.leader;
    for (const b of sim.bodies) if (!b.drawn) this.body(b);
    sim.marines.forEach((m, i) => this.marines[i].update(dt, m, i === sim.lead, sim.lampsOn));
    this.harrows.update(dt, sim, t);

    // Gleaners come and go; keep one model each.
    for (const g of sim.gleaners) if (!this.gleaners.has(g)) { const v = new GleanerView(); this.gleaners.set(g, v); this.scene.add(v.group); }
    let near = 0;
    for (const [g, v] of this.gleaners) {
      if (!sim.gleaners.includes(g)) { this.scene.remove(v.group); v.dispose(); this.gleaners.delete(g); continue; }
      v.update(dt, g, t);
      if (!sim.truce) near = Math.max(near, 1 - Math.hypot(g.x - lead.x, g.y - lead.y) / 15);
    }
    this.near += (Math.max(0, near) - this.near) * Math.min(1, dt * 3);

    // The leader's lamp uses the sharp shadow map, whoever leads.
    const order = [sim.lead, ...sim.marines.map((_, i) => i).filter((i) => i !== sim.lead)];
    if (engine.strain >= 1) for (const l of this.lamps.slice(1)) l.castShadow = false;
    if (engine.strain >= 2) this.moon.castShadow = false;
    order.forEach((who, slot) => {
      const m = sim.marines[who], l = this.lamps[slot], on = sim.lampsOn && m.state === 'up';
      const c = Math.cos(m.a), s = Math.sin(m.a);
      // A marine leaning on a wall must not push the lamp through it.
      const ox = c * 0.4 + s * 0.3, oy = s * 0.4 - c * 0.3, free = castRay(sim.map, m.x, m.y, m.x + ox * 1.3, m.y + oy * 1.3);
      l.position.set(m.x + ox * free, 1.95, m.y + oy * free);
      l.target.position.set(m.x + c * 9, 0.35, m.y + s * 9);
      const power = (slot ? 26 : 50) * (this.quality === 'low' ? 1.15 : 1);
      l.intensity += ((on ? power : 0) - l.intensity) * Math.min(1, dt * 18);
      l.distance = sim.lampReach() * 1.9;
      const cone = this.cones[slot];
      cone.position.copy(l.position).setY(1.5);
      cone.rotation.set(0, -m.a, -0.07);
      cone.material.uniforms.k.value = (l.intensity / 50) * 0.085;
      if (l.intensity > 0.5) for (let i = 0; i < RAYS; i++) {
        const a = m.a + ((i / (RAYS - 1)) * 2 - 1) * SPREAD, far = BEAM * 1.08, x = l.position.x, y = l.position.z;
        cone.material.uniforms.reach.value[i] = far * castRay(sim.map, x, y, x + Math.cos(a) * far, y + Math.sin(a) * far);
      }
    });
    this.halo.position.set(lead.x, 3.2, lead.y);
    this.halo.intensity = sim.lampsOn ? 5 : 8;

    for (const f of this.flash) f.intensity *= Math.exp(-dt * 26);
    this.blast.intensity *= Math.exp(-dt * 6.5);
    const lit = sim.flares.filter((f) => f.down);
    this.flareLights.forEach((l, i) => {
      const f = lit[lit.length - 1 - i];
      l.intensity = f ? (70 + Math.sin(t * 31) * 12 + Math.sin(t * 47) * 9) * Math.min(1, f.life) : 0;
      if (f) {
        l.position.set(f.x, 1.1, f.y);
        if (Math.random() < dt * 40) fx.sparks(f.x, 0.25, f.y, 1, [0.9, 3, 1.6], 3, 0.6, 0.12);
        if (Math.random() < dt * 9) fx.puff(f.x, 0.4, f.y, 1, [0.35, 0.62, 0.48], { s0: 0.4, s1: 2.6, a: 0.16, life: 2.2, rise: 1.6 });
      }
    });
    const poles = this.world.bulbs.filter((b) => b.lamp.live).map((b) => [b.lamp, Math.hypot(b.lamp.x - lead.x, b.lamp.y - lead.y)]).sort((a, b) => a[1] - b[1]);
    this.poleLights.forEach((l, i) => {
      const p = poles[i];
      l.intensity = p ? 46 * Math.max(0, Math.min(1, (34 - p[1]) / 8)) : 0;
      if (p) l.position.set(p[0].x, 4.3, p[0].y);
    });
    this.beacon.intensity += ((sim.vars.beacon ? 34 : 0) - this.beacon.intensity) * Math.min(1, dt * 1.6);

    this.syncThings(dt, t);
    this.world.update(dt, t, sim);
    this.lifts.update(dt, t, sim, fx);
    if (Math.random() < dt * 5) fx.hot.add({ x: lead.x + (Math.random() - 0.5) * 30, y: 0.5 + Math.random() * 3, z: lead.y + (Math.random() - 0.5) * 22, vx: 0.7, vy: 0.05, vz: 0.2, drag: 0, life: 5, r: 0.3, gr: 0.22, b: 0.16, a: 0.7, s0: 0.06, s1: 0.05, fadeIn: true });
    fx.update(dt, engine.h * engine.renderer.getPixelRatio());

    this.moon.position.set(lead.x - 15, 30, lead.y - 17);
    this.moon.target.position.set(lead.x, 0, lead.y);
    const aim = this.aim ?? lead;
    let ox = aim.x - lead.x, oy = aim.y - lead.y;
    const len = Math.hypot(ox, oy) || 1, k = Math.min(len, 14) * 0.24 / len;
    this.look.set(lead.x + ox * k, 0, lead.y + oy * k);
    engine.frame(dt, this.look);
    this.hurt = Math.max(0, this.hurt - dt * 1.5);
    this.white = Math.max(0, (this.white ?? 0) - dt * 0.9);
    const u = engine.grade.uniforms;
    u.hurt.value = Math.min(1, this.hurt + (lead.hp < 30 && lead.state === 'up' ? 0.25 + Math.sin(t * 6) * 0.1 : 0));
    u.near.value = this.near * (sim.gleaners.some((g) => g.angry > 0) ? 1 : 0.3); // the edge glows properly only in danger
    engine.renderer.toneMappingExposure = (this.bright ?? 1) * (1.15 + this.white * 3);
    engine.render();
  }

  syncThings(dt, t) {
    const { sim, scene } = this;
    const sync = (map, list, make, put) => {
      for (const [k, m] of map) if (!list.includes(k)) { scene.remove(m); map.delete(k); }
      for (const it of list) { if (!map.has(it)) { const m = make(it); map.set(it, m); scene.add(m); } put(map.get(it), it); }
    };
    sync(this.shells, [...sim.grenades, ...sim.flares], (o) => this.shellMesh(o.kind), (m, o) => { m.position.set(o.x, o.z ?? 0.12, o.y); m.rotation.set(o.t * 9, o.t * 5, 1.4); });
    const LOOK = { med: '#ff6f5a', nades: '#ffc46b', flares: '#7dffb2', parts: '#c9b8dd' };
    sync(this.pickups, sim.pickups, (p) => {
      const g = new THREE.Group(), c = new THREE.Color(LOOK[p.what]);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.36, 0.44), new THREE.MeshStandardMaterial({ color: '#6a6458', roughness: 0.6 }));
      box.position.y = 0.2; box.castShadow = true;
      const lid = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.06, 0.16), new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(1.5) }));
      lid.position.y = 0.4;
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.68, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.5, depthWrite: false }));
      ring.position.y = 0.03;
      g.add(box, lid, ring);
      if (p.what === 'med') { const x = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.4), lid.material); x.position.y = 0.4; g.add(x); }
      g.position.set(p.x, 0, p.y);
      g.rotation.y = p.id;
      return g;
    }, (m) => m.children[2].scale.setScalar(1 + Math.sin(t * 3 + m.position.x) * 0.12));
    for (const b of sim.burrows) {
      const key = `${b.x},${b.y}`;
      if (!this.burrows.has(key)) {
        const g = new THREE.Group();
        const mound = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.75, 7, 22).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#4d332d', roughness: 1, flatShading: true }));
        mound.scale.y = 0.75; mound.receiveShadow = true; mound.castShadow = true;
        const p = mound.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * (0.7 + Math.abs(Math.sin(i * 12.9)) * 0.8));
        mound.geometry.computeVertexNormals();
        const hole = new THREE.Mesh(new THREE.CircleGeometry(1.75, 26).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#0b0608' }));
        hole.position.y = 0.05;
        const glow = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.5, 26).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 0.45, 0.15), transparent: true, opacity: 0.6, depthWrite: false }));
        glow.position.y = 0.07;
        g.add(mound, hole, glow);
        g.position.set(b.x, 0, b.y);
        g.glow = glow;
        this.burrows.set(key, g);
        scene.add(g);
      }
      const g = this.burrows.get(key);
      g.glow.material.opacity = b.alive ? 0.35 + Math.sin(t * 3.3 + b.x) * 0.25 : 0;
      if (g.closing > 0) { g.closing = Math.max(0, g.closing - dt * 0.8); g.children[0].scale.set(0.55 + g.closing * 0.45, 0.4 + g.closing * 0.35, 0.55 + g.closing * 0.45); g.children[1].visible = g.closing > 0.4; }
    }
  }

  dispose() {
    this.world.dispose();
    this.scene.traverse((o) => { o.geometry?.dispose(); if (o.material && !Array.isArray(o.material)) { o.material.map?.dispose(); o.material.dispose(); } o.shadow?.map?.dispose(); });
  }
}
