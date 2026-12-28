// The whole game without a screen: positions in metres, time in seconds.
// The view reads this state and drains `events`; nothing here touches the DOM,
// so tests can play full missions in Node.
import { GameMap, Flow, HIGH, castRay, sees, walksTo, moveCircle } from './map.js';
import { makeRng } from './rng.js';
import { noUpgrades } from './upgrades.js';
import { BREED, healthOf } from './toll.js';

export const TICK = 1 / 60;
export const MAX_HARROWS = 140;

// Metres per second. Harrows outrun a walking marine; a sprint just beats them.
// A harrow's figure is its average over whole hops, rests included.
export const PACE = {
  walk: 3.5, firing: 2.9, sprint: 5.1, regroup: 4.2,
  harrow: [3.9, 4.7], lunge: 8.4,
  stalk: 3.3, evade: 4.8, close: 5.4, hunt: 5.4, fade: 5.6,
};
const HOP = { flight: 0.34, rest: [0.11, 0.21] }; // seconds in the air, seconds between
const BODY = 0.26; // harrow radius
const PATIENCE = 60; // damage a gleaner forgives before it fights back
const GRUDGE = 10; // seconds it stays angry after the last attack
const LURE = [0.55, 1.2]; // how much of a wave comes to a dark squad, and to a lit one
const PACK = 2.3; // small animals, so more of them

export const DIFFICULTY = {
  recruit: { name: 'Recruit', hurt: 0.55, tough: 0.85, count: 0.75 },
  regular: { name: 'Regular', hurt: 1, tough: 1, count: 1 },
  veteran: { name: 'Veteran', hurt: 1.2, tough: 1.1, count: 1.12 },
};

// Four people, four jobs. `skill` is what their one special button does.
export const SQUAD = [
  { id: 'okafor', name: 'Okafor', rank: 'Sergeant', color: 0xffc46b, role: 'Scout', weapon: 'smg', skill: 'flare' },
  { id: 'brandt', name: 'Brandt', rank: 'Corporal', color: 0xff7d5c, role: 'Demolition', weapon: 'revolver', skill: 'bomb' },
  { id: 'yun', name: 'Yun', rank: 'Private', color: 0x7fe0c3, role: 'Heavy', weapon: 'minigun', skill: 'brace', pace: 0.88 },
  { id: 'vale', name: 'Vale', rank: 'Private', color: 0xb9a5ff, role: 'Samurai', weapon: 'sword', skill: 'shove', pace: 1.12, armour: 0.75 },
];

// gap: seconds between shots. spread: resting, and added by a hot barrel.
// pace: walking speed while firing, against a plain walk.
// slow: how much longer a squadmate waits between shots than the player does.
export const WEAPONS = {
  smg: { name: 'Submachine gun', mag: 45, reload: 1.4, gap: 0.083, dmg: 8.6, spread: [0.022, 0.05], heat: 0.1, pace: 1, pierce: 1, noise: 15 },
  revolver: { name: 'Revolver', mag: 6, reload: 1.9, gap: 0.42, dmg: 84, spread: [0.006, 0.02], heat: 0.4, pace: 0.9, pierce: 3, noise: 20, slow: 2.4 },
  minigun: { name: 'Minigun', mag: 200, reload: 3.2, gap: 0.05, dmg: 8.4, spread: [0.05, 0.05], heat: 0.04, pace: 0.55, pierce: 1, noise: 22, spin: 0.5, slow: 1.7 },
  sword: { name: 'Sword', mag: 0, gap: 0.38, dmg: 72, reach: 2.7, arc: 1.15, pace: 1.1, noise: 0, slow: 2.4 },
};
const RESTOCK = 20; // seconds to make a new bomb or flare, up to two

const SLOTS = [[-1.7, -1.6], [-1.7, 1.6], [-3.1, 0]];
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const turnTo = (a, b) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};

export const blankInput = () => ({
  mx: 0, my: 0, // move, length 0..1
  aim: null, // {x, y} world point, or null to face the way you walk
  fire: false, sprint: false, use: false,
  skill: false, reload: false, // one-shot; the skill is whatever the leader does
  lamps: false, hold: false, swap: -1, next: false, // one-shot
});

export class Sim {
  constructor(mission, { difficulty = 'regular', upgrades = noUpgrades(), stage = 0, seed = 11, choice = null, again = false, wounds = [], rests = 0 } = {}) {
    this.mission = mission;
    this.choice = choice; // how the campaign ends: 'people' | 'harvest'
    this.chosenAt = -5; // resuming after the choice: the lift is already up
    this.again = again; // back to choose the other way
    this.level = { ...DIFFICULTY[difficulty] };
    this.level.count *= PACK * (mission.swarm ?? 1) * (1 + BREED * rests);
    this.wounds = wounds; // what each marine carries from earlier missions
    this.up = { ...noUpgrades(), ...upgrades };
    this.rng = makeRng(seed + stage * 101);
    this.map = new GameMap(mission.size[0], mission.size[1], mission.seed ?? 7);
    this.events = [];
    this.t = 0;
    this.over = null; // 'won' | 'lost'
    this.timers = [];
    this.nextId = 1;

    this.marines = [];
    this.harrows = [];
    this.gleaners = [];
    this.grenades = [];
    this.flares = [];
    this.burrows = [];
    this.pickups = [];
    this.uses = []; // things you hold E on
    this.queue = []; // harrows still digging their way up
    this.bodies = []; // scenery corpses, for the view
    this.vars = {};
    this.truce = false;
    this.lampsOn = true;
    this.holding = false;
    this.meter = null; // {label, value 0..1}
    this.press = null; // the endless waves, once they start
    this.glow = 1; // how much of the time since the last wave the lamps were on
    this.prompt = null;
    this.loud = -9; // last time the player fired
    this.stats = { kills: 0, gleaners: 0, shots: 0, hits: 0, downs: 0, parts: 0, time: 0, waves: 0 };

    this.flowMarines = new Flow(this.map);
    this.flowLeader = new Flow(this.map);
    this.flowFlares = new Flow(this.map);
    this.flowHarrows = new Flow(this.map);
    this.flowClock = 0;

    mission.build(this.map, this);
    const start = mission.stages[stage].at ?? mission.start;
    this.spawnSquad(start[0], start[1]);
    for (let i = 0; i < stage; i++) mission.stages[i].pass?.(this);
    this.stage = -1;
    this.enterStage(stage);
    this.refreshFlows(true);
  }

  // ---------------------------------------------------------------- helpers
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  say(who, text) { this.emit('radio', { who, text }); }
  after(seconds, fn) { this.timers.push({ at: this.t + seconds, fn }); }
  once(key) { if (this.vars[key]) return false; this.vars[key] = true; return true; }
  get leader() { return this.marines[this.lead]; }
  up_() { return this.marines.filter((m) => m.state === 'up'); }
  near(x, y, r) { return this.marines.some((m) => m.state === 'up' && Math.hypot(m.x - x, m.y - y) < r); }
  harrowsLeft() { return this.harrows.length + this.queue.length; }

  enterStage(i) {
    this.stage = i;
    this.stageTime = 0;
    this.meter = null;
    const s = this.mission.stages[i];
    this.emit('stage', { index: i, goal: s.goal });
    s.enter?.(this);
  }

  marks() {
    const s = this.mission.stages[this.stage];
    const m = typeof s.mark === 'function' ? s.mark(this) : s.mark;
    if (!m?.length) return [];
    return Array.isArray(m[0]) ? m : [m];
  }

  // ---------------------------------------------------------------- spawning
  spawnSquad(x, y) {
    SQUAD.forEach((who, i) => {
      const hp = healthOf(this.wounds[i]);
      const off = i === 0 ? [0, 0] : SLOTS[i - 1];
      const m = {
        kind: 'marine', id: this.nextId++, who, index: i, x: x + off[0], y: y + off[1], a: 0, vx: 0, vy: 0, step: 0,
        hp, max: hp, state: 'up', bleed: 0, revive: 0, ammo: this.magazine(who), reload: 0, spin: 0, trigger: false, braced: false, side: 1, swing: 0, cool: 0, heat: 0,
        stamina: 1, sprinting: false, hurt: 0, quiet: 9, shove: 0, look: 0, burst: 0, stuck: 0, kills: 0, medic: null, fell: false,
      };
      moveCircle(this.map, m, 0, 0, 0.42);
      this.marines.push(m);
    });
    this.lead = 0;
    this.nades = this.flareCount = 2 + this.up.pouch;
    this.craft = { bomb: 0, flare: 0 };
    this.heading = 0;
  }

  magazine(who = this.leader.who) { return Math.round(WEAPONS[who.weapon].mag * (1 + this.up.mag * 0.2)); }
  lampReach() { return 14 * (1 + this.up.lamp * 0.14); }

  addHarrow(x, y, o = {}) {
    const { rng } = this;
    const max = 34 * this.level.tough;
    const h = {
      kind: 'harrow', id: this.nextId++, x, y, a: rng.range(0, TAU), vx: 0, vy: 0, hp: max, max,
      rise: o.erupt ? 0.75 : 0, aware: !!o.aware, homeX: x, homeY: y, wander: rng.range(0, 3), goal: null,
      speed: rng.range(...PACE.harrow), cool: rng.range(0, 0.5), lunge: 0, lungeCool: rng.range(0.5, 2.5), think: rng.range(0, 0.25),
      // Hopping: air counts down a jump, rest the pause after it.
      air: 0, flight: 1, top: 0, jx: 0, jy: 0, rest: rng.range(0, 0.6), next: 0.2, still: 1, want: false,
      hit: 0, px: 0, py: 0, size: rng.range(0.86, 1.14), flee: o.flee ?? null,
    };
    this.harrows.push(h);
    if (o.erupt) this.emit('erupt', { x, y });
    return h;
  }

  // A sleeping group. Count follows difficulty.
  pack(x, y, n, o = {}) {
    const total = Math.max(1, Math.round(n * (o.exact ? 1 : this.level.count)));
    for (let i = 0; i < total; i++) {
      const p = this.openNear(x, y, o.r ?? 1 + Math.sqrt(total) * 0.9);
      if (this.harrows.length < MAX_HARROWS) this.addHarrow(p.x, p.y, o);
      else this.queue.push({ at: this.t + 1, x: p.x, y: p.y, o: { ...o, erupt: true } });
    }
  }

  // A hunting group that digs up over `over` seconds from any of `points`.
  wave(points, n, over = 3) {
    const total = Math.min(Math.max(1, Math.round(n * this.level.count)), MAX_HARROWS - this.harrowsLeft());
    for (let i = 0; i < total; i++) {
      const [x, y] = points[i % points.length];
      this.queue.push({ at: this.t + (i / total) * over, x, y, o: { erupt: true, aware: true } });
    }
  }

  // The swarm never runs out. Waves keep coming, each larger than the last,
  // until the squad leaves. Closing burrows thins them.
  siege({ first = 8, size = 5, from = null } = {}) {
    if (!this.press) { this.press = { wave: 0, clock: first, size, from }; return; }
    Object.assign(this.press, { size: Math.max(size, this.press.size), from, clock: Math.min(first, this.press.clock) });
  }

  stepSiege(dt) {
    const p = this.press;
    if (!p) return;
    this.glow += ((this.lampsOn ? 1 : 0) - this.glow) * Math.min(1, dt / 6);
    if ((p.clock -= dt) > 0) return;
    p.clock = Math.max(9, 18 - p.wave);
    this.stats.waves = p.wave; // outlasted, and paid for
    this.stats.parts += 3 * p.wave;
    p.wave++;
    const open = this.burrows.length ? 0.4 + (0.6 * this.burrows.filter((b) => b.alive).length) / this.burrows.length : 1;
    this.wave(p.from ?? this.breaches(3), (p.size + p.wave * 2.4 + p.wave ** 2 * 0.15) * open * (LURE[0] + (LURE[1] - LURE[0]) * this.glow), 4);
    if (p.wave === 2 && this.glow > 0.6) this.say('sorley', 'It is your lamps. Put them out and fewer will find you.');
    this.emit('wave', { n: p.wave });
  }

  // Places round the squad where harrows can dig up and walk in from.
  breaches(n) {
    const l = this.leader, out = [];
    for (let i = 0; i < 80 && out.length < n; i++) {
      const a = this.rng() * TAU, d = this.rng.range(13, 20), x = l.x + Math.cos(a) * d, y = l.y + Math.sin(a) * d;
      if (this.map.free(x, y, 0.6) && this.flowLeader.distance(x, y) < 45 && !this.near(x, y, 10)) out.push([x, y]);
    }
    if (!out.length) { const q = this.openNear(l.x, l.y, 12); out.push([q.x, q.y]); }
    return out;
  }

  openNear(x, y, r) {
    for (let i = 0; i < 40; i++) {
      const a = this.rng() * TAU, d = Math.sqrt(this.rng()) * (r + i * 0.1);
      const p = { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d };
      if (this.map.free(p.x, p.y, 0.5)) return p;
    }
    return { x, y };
  }

  addBurrow(x, y, o = {}) {
    const b = { id: this.nextId++, x, y, hp: 540, alive: true, rate: o.rate ?? 4, cap: o.cap ?? 9, clock: this.rng.range(1, 3), wake: o.wake ?? 24, awake: false };
    this.burrows.push(b);
    b.use = this.addUse(x, y, {
      label: 'Set the charge', time: 2.4, r: 2.9, expert: 'bomb',
      done: () => {
        this.emit('armed', { x, y });
        this.say(this.leader.who.id, 'Charge set. Back off!');
        this.after(3.2, () => { this.explode(x, y, 5.5, 200); this.collapse(b); });
      },
    });
    return b;
  }

  collapse(b) {
    if (!b.alive) return;
    b.alive = false;
    this.stats.parts += 40;
    b.use.on = false;
    this.emit('collapse', { x: b.x, y: b.y });
  }

  addGleaner(x, y, o = {}) {
    const max = 430 * this.level.tough;
    const g = {
      kind: 'gleaner', id: this.nextId++, x, y, a: 0, vx: 0, vy: 0, hp: max, max, mode: 'stalk', clock: 0,
      show: 0, lit: 0, nerve: this.rng.range(3, 7), side: this.rng.sign(), step: 0, target: null, cool: o.wait ?? 1.5, calm: !!o.calm, swing: 0,
      sore: 0, angry: 0, warned: 0, pain: 0,
    };
    this.gleaners.push(g);
    return g;
  }

  addUse(x, y, { label, time = 1.5, r = 2.2, done, on = true }) {
    const u = { id: this.nextId++, x, y, label, time, r, done, on, value: 0 };
    this.uses.push(u);
    return u;
  }

  // Scattered rocks can land on a crate's spot, so step aside if need be.
  addPickup(x, y, what) {
    const p = this.map.free(x, y, 0.4) ? { x, y } : this.openNear(x, y, 0.5);
    this.pickups.push({ id: this.nextId++, x: p.x, y: p.y, what });
  }
  addBody(x, y, cut = false) { this.bodies.push({ x, y, cut, a: this.rng() * TAU }); }
  addBodies(x, y, n, r = 4) { for (let i = 0; i < n; i++) { const p = this.openNear(x, y, r); this.addBody(p.x, p.y, true); } }

  setLamps(group, on) {
    for (const l of this.map.lamps) if (l.group === group) l.on = on;
    this.emit('power', { on });
  }

  // There is power for one lift, once.
  choose(what) {
    if (this.choice) return;
    this.choice = what;
    this.chosenAt = this.t;
    for (const u of this.vars.lifts ?? []) u.on = false;
    this.emit('choice', { choice: what });
  }

  openGate(id) { if (this.map.openGate(id)) { this.emit('gate', { id }); this.flowClock = 0; } }

  // ---------------------------------------------------------------- tick
  step(dt, input) {
    if (this.over) return;
    this.t += dt;
    this.stageTime += dt;
    this.stats.time += dt;
    for (let i = this.timers.length - 1; i >= 0; i--)
      if (this.timers[i].at <= this.t) this.timers.splice(i, 1)[0].fn();

    this.refreshFlows();
    this.command(input);
    for (const m of this.marines) this.stepMarine(m, dt, input);
    this.stepUses(dt, input);
    this.restock(dt);
    this.stepThrown(dt);
    this.stepBurrows(dt);
    this.stepSiege(dt);
    this.stepQueue();
    this.crowd();
    for (const h of this.harrows) this.stepHarrow(h, dt);
    for (const g of this.gleaners) this.stepGleaner(g, dt);
    this.harrows = this.harrows.filter((h) => h.hp > 0);
    this.gleaners = this.gleaners.filter((g) => g.hp > 0 && !g.gone);
    this.stepPickups();

    if (!this.marines.some((m) => m.state === 'up')) { this.over = 'lost'; this.emit('lost'); return; }
    const s = this.mission.stages[this.stage];
    if (s.tick(this, dt)) {
      s.pass?.(this);
      if (this.stage + 1 < this.mission.stages.length) this.enterStage(this.stage + 1);
      else { this.over = 'won'; this.emit('won'); }
    }
  }

  refreshFlows(force = false) {
    if (!force && this.t < this.flowClock) return;
    this.flowClock = this.t + 0.2;
    this.flowMarines.build(this.up_());
    this.flowLeader.build([this.leader]);
    if (this.flares.length) this.flowFlares.build(this.flares.filter((f) => f.down));
    if (this.gleaners.length) this.flowHarrows.build(this.harrows);
  }

  command(input) {
    const lead = this.leader;
    if (lead.state !== 'up') this.promote();
    if (input.swap >= 0 && this.marines[input.swap]?.state === 'up') this.setLead(input.swap);
    if (input.next) {
      for (let k = 1; k <= 4; k++) {
        const i = (this.lead + k) % 4;
        if (this.marines[i].state === 'up') { this.setLead(i); break; }
      }
    }
    if (input.lamps) { this.lampsOn = !this.lampsOn; this.emit('lamps', { on: this.lampsOn }); }
    if (input.hold) {
      this.holding = !this.holding;
      for (const m of this.marines) { m.postX = m.x; m.postY = m.y; }
      this.emit('hold', { on: this.holding });
    }
    const m = this.leader;
    if (m.state !== 'up') return;
    if (input.skill) this.useSkill(m, input);
    if (input.reload && m.reload <= 0 && m.ammo < this.magazine()) this.startReload(m);
    input.skill = input.reload = input.lamps = input.hold = input.next = false;
    input.swap = -1;
  }

  useSkill(m, input) {
    const { skill } = m.who;
    if (skill === 'bomb') this.throwThing(m, input, 'grenade');
    else if (skill === 'flare') this.throwThing(m, input, 'flare');
    else if (skill === 'shove') this.shoveFrom(m);
    else this.brace(m, !m.braced);
  }

  // Yun plants the gun: tighter fire, always spun up, harder to hurt, rooted.
  brace(m, on) {
    if (m.braced === on) return;
    m.braced = on;
    m.planted = 0;
    this.emit('brace', { index: m.index, x: m.x, y: m.y, on });
  }

  setLead(i) {
    if (i === this.lead) return;
    this.lead = i;
    this.flowClock = 0;
    this.emit('lead', { index: i });
  }

  promote() {
    const old = this.leader;
    const next = this.up_().sort((a, b) => dist(a, old) - dist(b, old))[0];
    if (next) this.setLead(next.index);
  }

  // Brandt and Okafor make their own supplies, if slowly.
  restock(dt) {
    for (const [skill, what] of [['bomb', 'nades'], ['flare', 'flareCount']]) {
      const maker = this.marines.find((m) => m.who.skill === skill);
      if (this[what] >= 2 || maker.state !== 'up') { this.craft[skill] = 0; continue; }
      this.craft[skill] += dt / RESTOCK;
      if (this.craft[skill] >= 1) { this.craft[skill] = 0; this[what]++; this.emit('made', { skill, index: maker.index }); }
    }
  }

  // ---------------------------------------------------------------- marines
  stepMarine(m, dt, input) {
    m.hurt = Math.max(0, m.hurt - dt * 2.5);
    if (m.state === 'down') {
      if (!m.helped) { m.bleed -= dt; m.revive = Math.max(0, m.revive - dt * 0.5); }
      m.helped = false;
      if (m.bleed <= 0) { m.state = 'out'; this.emit('out', { index: m.index }); }
      return;
    }
    if (m.state !== 'up') return;
    m.cool -= dt;
    m.shove -= dt;
    m.quiet += dt;
    m.heat = Math.max(0, m.heat - dt * 2.2);
    if (m.reload > 0) {
      m.reload -= dt;
      if (m.reload <= 0) { m.ammo = this.magazine(m.who); this.emit('reloaded', { index: m.index }); }
    }
    const cap = Math.min(m.max, 45 + this.up.medic * 15);
    if (m.quiet > 5 && m.hp < cap) m.hp = Math.min(cap, m.hp + dt * (4 + this.up.medic * 2));
    m.swing = Math.max(0, m.swing - dt / 0.26);
    m.trigger = false;
    if (m === this.leader) this.driveLeader(m, dt, input);
    else this.driveMate(m, dt);
    const { spin } = WEAPONS[m.who.weapon];
    if (spin) {
      const turning = m.reload <= 0 && (m.trigger || m.braced);
      if (turning && m.spin === 0) this.emit('spin', { index: m.index, x: m.x, y: m.y });
      m.spin = clamp(m.spin + (turning ? dt / spin : -dt / 0.7), 0, 1);
    }
    m.step += Math.hypot(m.vx, m.vy) * dt;
  }

  walk(m, wx, wy, dt, grip = 14) {
    const k = Math.min(1, dt * grip);
    m.vx += (wx - m.vx) * k;
    m.vy += (wy - m.vy) * k;
    moveCircle(this.map, m, m.vx * dt, m.vy * dt, 0.42);
  }

  driveLeader(m, dt, input) {
    let l = Math.hypot(input.mx, input.my);
    const mx = l > 1 ? input.mx / l : input.mx, my = l > 1 ? input.my / l : input.my;
    l = Math.min(1, l);
    m.sprinting = input.sprint && l > 0.3 && m.stamina > 0.02 && (!input.fire || m.who.weapon === 'sword');
    m.stamina = clamp(m.stamina + (m.sprinting ? -dt / 3.2 : dt / 4.5), 0, 1);
    const w = WEAPONS[m.who.weapon];
    if (m.braced) {
      // Get up once the player clearly means to move.
      m.planted = l > 0.3 ? m.planted + dt : 0;
      if (m.planted > 0.18) this.brace(m, false);
    }
    const speed = m.braced ? 0 : (m.sprinting ? PACE.sprint : input.fire ? PACE.walk * w.pace : PACE.walk) * (m.who.pace ?? 1);
    this.walk(m, mx * speed, my * speed, dt);
    if (l > 0.2) this.heading += turnTo(this.heading, Math.atan2(my, mx)) * Math.min(1, dt * 3);
    let want = m.a;
    if (input.aim) want = Math.atan2(input.aim.y - m.y, input.aim.x - m.x);
    else if (l > 0.2) want = Math.atan2(my, mx);
    m.a += turnTo(m.a, want) * Math.min(1, dt * 22);
    if (input.fire && (w.reach || !m.sprinting)) {
      if (!w.reach) this.loud = this.t; // a blade gives nothing away
      this.attack(m, 1);
    }
  }

  driveMate(m, dt) {
    const lead = this.leader;
    // Pick someone who needs a hand, if it is safe enough to give it.
    const down = this.marines.find((d) => d.state === 'down' && (!d.medic || d.medic === m || d.medic.state !== 'up' || d.medic === lead)
      && dist(d, m) < 16 && this.closestTo(d) === m);
    const foe = this.pickTarget(m);
    const blade = m.who.weapon === 'sword', home = this.holding ? { x: m.postX ?? m.x, y: m.postY ?? m.y } : lead;
    // Weapons free with the lamps on, or once the player has made a noise.
    const free = this.lampsOn || this.t - this.loud < 3 || (foe && (foe.aware || foe.kind === 'gleaner' || dist(foe, m) < 4));
    // The blade steps out to meet what is closing in, but never strays far.
    const meet = blade && foe && free && !down && dist(foe, home) < (this.holding ? 4.5 : 6.5);
    let gx, gy, stop = 0.35;
    if (down && (!foe || dist(foe, m) > 5)) {
      down.medic = m;
      gx = down.x; gy = down.y; stop = 1.1;
      if (dist(m, down) < 1.4) this.help(down, dt * 0.8);
    } else if (meet) {
      gx = foe.x; gy = foe.y; stop = 1.4;
    } else if (this.holding) {
      gx = home.x; gy = home.y;
    } else {
      const slot = SLOTS[(m.index - this.lead + 4) % 4 - 1];
      const c = Math.cos(this.heading), s = Math.sin(this.heading);
      gx = lead.x + slot[0] * c - slot[1] * s;
      gy = lead.y + slot[0] * s + slot[1] * c;
      if (!this.map.free(gx, gy, 0.4) || castRay(this.map, lead.x, lead.y, gx, gy, 1) < 1) { gx = lead.x; gy = lead.y; stop = 1.5; }
    }
    let wx = 0, wy = 0;
    const gap = Math.hypot(gx - m.x, gy - m.y);
    if (gap > stop) {
      const straight = walksTo(this.map, m, { x: gx, y: gy });
      const way = straight ? { x: (gx - m.x) / gap, y: (gy - m.y) / gap } : down || this.holding ? null : this.flowLeader.dir(m.x, m.y);
      const sp = meet ? PACE.regroup * 1.1 : gap > 7 ? PACE.sprint * 1.08 : gap > 3 ? PACE.regroup : Math.min(PACE.walk, 1.2 + gap * 2);
      if (way) { wx = way.x * sp; wy = way.y * sp; }
    }
    // Give ground to anything biting, and keep out of each other's boots.
    if (foe && dist(foe, m) < 2.6 && !down && !blade) {
      const d = dist(foe, m) || 1;
      wx += ((m.x - foe.x) / d) * 2.4; wy += ((m.y - foe.y) / d) * 2.4;
    }
    for (const o of this.marines) {
      if (o === m || o.state !== 'up') continue;
      const d = dist(o, m);
      if (d < 1.1 && d > 0.01) { wx += ((m.x - o.x) / d) * 2.4; wy += ((m.y - o.y) / d) * 2.4; }
    }
    if (m.who.skill === 'brace') this.brace(m, this.holding && gap < 0.6 && !down);
    if (m.braced) wx = wy = 0;
    this.walk(m, wx, wy, dt, 10);
    // Left behind, with nothing going on: catch up off screen.
    m.stuck = !this.holding && dist(m, lead) > 24 ? m.stuck + dt : 0;
    if (m.stuck > 3 && !foe) { const p = this.openNear(lead.x, lead.y, 2.5); m.x = p.x; m.y = p.y; m.stuck = 0; }

    if (foe && free) {
      const d = dist(foe, m), ahead = blade ? 0 : d / 90;
      const want = Math.atan2(foe.y + foe.vy * ahead - m.y, foe.x + foe.vx * ahead - m.x);
      const off = turnTo(m.a, want);
      m.a += clamp(off, -dt * 10, dt * 10);
      if (blade) {
        if (d < WEAPONS.sword.reach * 0.95 && Math.abs(off) < 0.6) this.attack(m, 0.75);
        if (m.shove <= 0 && this.harrows.filter((h) => h.rise <= 0 && dist(h, m) < 2.2).length >= 3) this.shoveFrom(m);
      } else if (m.who.weapon === 'minigun') {
        m.trigger = true;
        if (Math.abs(off) < 0.2) this.attack(m, 0.6);
      } else if (Math.abs(off) < 0.14) {
        m.burst += dt;
        if (m.burst % 0.95 < 0.62) this.attack(m, 0.6);
      }
    } else {
      // Nothing to shoot: sweep the lamp over a share of the dark.
      m.look -= dt;
      if (m.look <= 0) {
        m.look = this.rng.range(1.2, 2.8);
        const side = [0, -0.9, 0.9, Math.PI][(m.index - this.lead + 4) % 4];
        m.scan = this.heading + side + this.rng.range(-0.6, 0.6);
      }
      m.a += clamp(turnTo(m.a, m.scan ?? 0), -dt * 3, dt * 3);
      if (m.ammo < this.magazine(m.who) * 0.4 && m.reload <= 0) this.startReload(m);
    }
  }

  closestTo(d) {
    let best = null, bd = Infinity;
    for (const m of this.marines) {
      if (m.state !== 'up' || m === this.leader) continue;
      const q = dist(m, d);
      if (q < bd) { bd = q; best = m; }
    }
    return best;
  }

  pickTarget(m) {
    let best = null, bs = Infinity;
    const reach = this.lampsOn ? 16 : 11;
    const consider = (e, bias) => {
      const d = dist(e, m) + bias;
      if (d < bs && d < reach && sees(this.map, m, e)) { bs = d; best = e; }
    };
    for (const h of this.harrows) if (h.rise < 0.3) consider(h, h.aware ? 0 : 3);
    if (!this.truce) for (const g of this.gleaners) if (g.angry > 0 && g.show > 0.55 && !g.calm) consider(g, -3);
    return best;
  }

  startReload(m) { m.reload = WEAPONS[m.who.weapon].reload; this.emit('reload', { index: m.index, gun: m.who.weapon }); }

  // `power` is 1 for the player and less for the rest of the squad.
  attack(m, power) {
    m.trigger = true;
    if (WEAPONS[m.who.weapon].reach) this.slash(m, power);
    else this.tryFire(m, power);
  }

  tryFire(m, power = 1, still = false) {
    const w = WEAPONS[m.who.weapon];
    if (m.cool > 1e-6 || m.reload > 0) return;
    if (m.ammo <= 0) { this.startReload(m); return; }
    if (w.spin && m.spin < 1) return;
    const { rng, map } = this, mine = m === this.leader, pierce = mine ? w.pierce : Math.min(2, w.pierce);
    m.cool = w.gap * (mine ? 1 : w.slow ?? 1);
    m.ammo--;
    m.heat = Math.min(1, m.heat + w.heat);
    const spread = still ? 0 : (w.spread[0] + m.heat * w.spread[1] + (mine ? 0 : 0.045)) * (m.braced ? 0.45 : 1);
    const a = m.a + (rng() + rng() - 1) * spread;
    const x0 = m.x + Math.cos(m.a) * 0.75 - Math.sin(m.a) * 0.22, y0 = m.y + Math.sin(m.a) * 0.75 + Math.cos(m.a) * 0.22;
    const RANGE = 24;
    const dx = Math.cos(a), dy = Math.sin(a);
    const wall = castRay(map, m.x, m.y, m.x + dx * RANGE, m.y + dy * RANGE, HIGH) * RANGE, struck = [];
    const test = (e, r) => {
      const ex = e.x - m.x, ey = e.y - m.y;
      const along = ex * dx + ey * dy;
      if (along >= 0 && along <= wall + r && Math.abs(ex * dy - ey * dx) < r) struck.push({ e, along: Math.min(along, wall) });
    };
    for (const h of this.harrows) if (h.hp > 0 && h.rise < 0.4) test(h, 0.45);
    // The squad never hits one that is not a threat. The player can.
    if (!this.truce) for (const g of this.gleaners) if (g.hp > 0 && !g.calm && (mine || g.angry > 0)) test(g, 0.55);
    struck.sort((p, q) => p.along - q.along);
    // A round stops in its last victim. Only the revolver has more than one.
    const n = struck.findIndex((q) => q.e.kind === 'gleaner'), hits = struck.slice(0, n < 0 ? pierce : Math.min(pierce, n + 1));
    const last = hits.length === pierce || hits.at(-1)?.e.kind === 'gleaner' ? hits.at(-1) : null, reach = last ? last.along : wall;
    if (mine) { this.stats.shots++; if (hits.length) this.stats.hits++; }
    this.emit('shot', { x: x0, y: y0, x1: m.x + dx * reach, y1: m.y + dy * reach, hit: last?.e.kind ?? (wall < RANGE - 0.1 ? 'wall' : null), struck: hits.length > 0, mine, index: m.index, gun: m.who.weapon });
    if (w.gap > 0.2 || m.ammo % 3 === 0) this.noise(m.x, m.y, w.noise);
    const dmg = w.dmg * (1 + this.up.rifle * 0.15) * power;
    for (const { e } of hits) {
      if (e.kind === 'harrow') this.hurtHarrow(e, dmg, a, m);
      else this.hurtGleaner(e, Math.min(dmg, 26), m, mine ? Math.min(dmg, 22) : 0); // one heavy round is still one stray round
    }
    if (m.ammo <= 0) this.startReload(m);
  }

  // A wide cut. No ammunition and no noise: what it kills never warns the rest.
  slash(m, power) {
    if (m.cool > 0) return;
    const w = WEAPONS.sword, mine = m === this.leader, dmg = w.dmg * (1 + this.up.rifle * 0.15) * power;
    m.cool = w.gap * (mine ? 1 : w.slow);
    m.side = -m.side;
    m.swing = 1;
    let hits = 0;
    for (const h of this.harrows) {
      const d = dist(h, m);
      if (h.hp <= 0 || h.rise > 0.4 || d > w.reach + 0.2) continue;
      const a = Math.atan2(h.y - m.y, h.x - m.x);
      if (d > 0.6 && Math.abs(turnTo(m.a, a)) > w.arc) continue;
      if (!sees(this.map, m, h)) continue;
      hits++;
      this.hurtHarrow(h, dmg, a, m);
    }
    if (!this.truce) for (const g of this.gleaners) {
      if (g.hp <= 0 || g.calm || dist(g, m) > w.reach + 0.4 || !(mine || g.angry > 0)) continue;
      // A peaceful one is only cut by a player facing straight at it.
      if (Math.abs(turnTo(m.a, Math.atan2(g.y - m.y, g.x - m.x))) > (g.angry > 0 ? w.arc : 0.4)) continue;
      hits++;
      this.hurtGleaner(g, Math.min(dmg, 34), m, mine ? 25 : 0);
    }
    this.emit('slash', { x: m.x, y: m.y, a: m.a, side: m.side, index: m.index, hits, mine });
  }

  shoveFrom(m) {
    if (m.shove > 0) return;
    m.shove = 1.2;
    this.emit('shove', { x: m.x, y: m.y, a: m.a });
    for (const h of this.harrows) {
      const d = dist(h, m);
      if (d > 3.4 || h.rise > 0) continue;
      const a = Math.atan2(h.y - m.y, h.x - m.x);
      if (d > 0.8 && Math.abs(turnTo(m.a, a)) > 1.7) continue;
      h.vx = Math.cos(a) * 18; h.vy = Math.sin(a) * 18; h.stun = 0.8; h.lunge = h.air = 0;
      this.hurtHarrow(h, 9, a, m);
    }
    if (!this.truce) for (const g of this.gleaners)
      if (g.angry > 0 && dist(g, m) < 3 && g.mode === 'windup') { this.hurtGleaner(g, 25, m); this.fade(g); }
  }

  throwThing(m, input, kind) {
    if (kind === 'grenade' ? this.nades <= 0 : this.flareCount <= 0) { this.emit('empty', { kind }); return; }
    if (kind === 'grenade') this.nades--; else this.flareCount--;
    const tx = input.aim?.x ?? m.x + Math.cos(m.a) * 8, ty = input.aim?.y ?? m.y + Math.sin(m.a) * 8;
    const a = Math.atan2(ty - m.y, tx - m.x);
    const want = clamp(Math.hypot(tx - m.x, ty - m.y), 2, 14);
    const go = Math.max(0.5, castRay(this.map, m.x, m.y, m.x + Math.cos(a) * want, m.y + Math.sin(a) * want, HIGH) * want - 0.4);
    const time = 0.35 + go * 0.04;
    const o = { id: this.nextId++, kind, x: m.x, y: m.y, z: 1.3, x0: m.x, y0: m.y, x1: m.x + Math.cos(a) * go, y1: m.y + Math.sin(a) * go, t: 0, time, down: false };
    if (kind === 'grenade') this.grenades.push(o);
    else { o.life = 9 + this.up.lamp; this.flares.push(o); }
    this.emit('throw', { kind, x: m.x, y: m.y });
  }

  stepThrown(dt) {
    const fly = (o) => {
      o.t += dt;
      const k = Math.min(1, o.t / o.time);
      o.x = o.x0 + (o.x1 - o.x0) * k;
      o.y = o.y0 + (o.y1 - o.y0) * k;
      o.z = 1.3 * (1 - k) + Math.sin(k * Math.PI) * 2.2 + 0.12;
      return k >= 1;
    };
    this.grenades = this.grenades.filter((g) => {
      if (!fly(g)) return true;
      if (g.t < g.time + 0.35) return true;
      this.explode(g.x, g.y, 4.4, 150);
      return false;
    });
    this.flares = this.flares.filter((f) => {
      if (!f.down) { if (fly(f)) { f.down = true; this.flowClock = 0; this.emit('flare', { x: f.x, y: f.y }); } return true; }
      f.life -= dt;
      return f.life > 0;
    });
  }

  explode(x, y, r, dmg) {
    this.emit('boom', { x, y, r });
    this.noise(x, y, 26);
    for (const h of this.harrows) {
      const d = Math.hypot(h.x - x, h.y - y);
      if (d < r + 0.5) { const a = Math.atan2(h.y - y, h.x - x); h.vx += Math.cos(a) * 9; h.vy += Math.sin(a) * 9; this.hurtHarrow(h, dmg * (1.15 - d / r * 0.6), a, this.bomber()); }
    }
    if (!this.truce) for (const g of this.gleaners) {
      const d = dist(g, { x, y });
      if (d < r + 0.5 && !g.calm) this.hurtGleaner(g, dmg * 0.75 * (1.1 - d / r * 0.6), this.leader, PATIENCE * 0.7);
    }
    for (const b of this.burrows) if (b.alive && Math.hypot(b.x - x, b.y - y) < r) { b.hp -= dmg * 1.25; if (b.hp <= 0) this.collapse(b); }
  }

  bomber() { return this.marines.find((m) => m.who.skill === 'bomb'); }

  noise(x, y, r) {
    for (const h of this.harrows) if (!h.aware && !h.flee && Math.hypot(h.x - x, h.y - y) < r) h.aware = true;
    for (const b of this.burrows) if (b.alive && Math.hypot(b.x - x, b.y - y) < b.wake) b.awake = true;
  }

  hurtMarine(m, dmg, from) {
    if (m.state !== 'up') return;
    dmg *= this.level.hurt * (1 - this.up.plate * 0.12) * (m === this.leader ? 1 : 0.65) * (m.who.armour ?? 1) * (m.braced ? 0.55 : 1);
    m.hp -= dmg;
    m.hurt = 1;
    m.quiet = 0;
    this.emit('bite', { x: m.x, y: m.y, index: m.index, by: from.kind, dmg });
    if (m.hp > 0) return;
    m.hp = 0;
    m.state = 'down';
    m.fell = true;
    m.bleed = 32;
    m.revive = 0;
    m.medic = null;
    m.vx = m.vy = 0;
    m.reload = m.spin = m.swing = 0;
    this.brace(m, false);
    this.stats.downs++;
    this.emit('down', { index: m.index, x: m.x, y: m.y });
    if (m === this.leader) this.promote();
  }

  help(d, amount) {
    d.helped = true;
    d.revive += amount * (1 + this.up.medic * 0.35);
    if (d.revive < 2.6) return;
    d.state = 'up';
    d.hp = Math.min(d.max, 45 + this.up.medic * 12);
    d.quiet = 0;
    d.medic = null;
    d.ammo = this.magazine(d.who);
    this.emit('revived', { index: d.index });
  }

  stepUses(dt, input) {
    const m = this.leader;
    this.prompt = null;
    if (m.state !== 'up') return;
    const down = this.marines.filter((d) => d.state === 'down' && dist(d, m) < 1.9).sort((a, b) => dist(a, m) - dist(b, m))[0];
    if (down) {
      if (input.use) this.help(down, dt);
      this.prompt = { label: `Revive ${down.who.name}`, value: down.revive / 2.6, x: down.x, y: down.y };
      return;
    }
    let best = null, bd = Infinity;
    for (const u of this.uses) {
      const d = dist(u, m);
      if (u.on && d < u.r && d < bd) { best = u; bd = d; }
    }
    for (const u of this.uses) if (u !== best || !input.use) u.value = Math.max(0, u.value - dt * 0.8);
    if (!best) return;
    if (input.use) {
      best.value += (dt / best.time) * (best.expert === m.who.skill ? 3 : 1);
      if (best.value >= 1) { best.on = false; best.used = true; this.emit('used', { x: best.x, y: best.y, label: best.label }); best.done?.(this); return; }
    }
    this.prompt = { label: best.label, value: best.value, x: best.x, y: best.y };
  }

  stepPickups() {
    this.pickups = this.pickups.filter((p) => {
      if (!this.near(p.x, p.y, 1.3)) return true;
      if (p.what === 'med') {
        if (this.marines.every((m) => m.state !== 'up' || m.hp > m.max * 0.92)) return true;
        for (const m of this.marines) if (m.state === 'up') m.hp = Math.min(m.max, m.hp + 50);
      } else if (p.what === 'nades') this.nades = Math.min(9, this.nades + 2);
      else if (p.what === 'flares') this.flareCount = Math.min(9, this.flareCount + 2);
      else this.stats.parts += 30;
      this.emit('pickup', { what: p.what, x: p.x, y: p.y });
      return false;
    });
  }

  // ---------------------------------------------------------------- harrows
  stepBurrows(dt) {
    for (const b of this.burrows) {
      if (!b.alive) continue;
      if (!b.awake) { if (this.near(b.x, b.y, 15)) b.awake = true; continue; }
      b.clock -= dt;
      if (b.clock > 0) continue;
      b.clock = b.rate / this.level.count;
      const mine = this.harrows.filter((h) => h.from === b.id).length;
      if (mine >= b.cap || this.harrows.length >= MAX_HARROWS) continue;
      const p = this.openNear(b.x, b.y, 3);
      this.addHarrow(p.x, p.y, { erupt: true, aware: true }).from = b.id;
    }
  }

  stepQueue() {
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const q = this.queue[i];
      if (q.at > this.t || this.harrows.length >= MAX_HARROWS) continue;
      this.queue.splice(i, 1);
      const p = this.openNear(q.x, q.y, 2.5);
      this.addHarrow(p.x, p.y, q.o);
    }
  }

  // Push bodies apart so a pack reads as a pack and not one animal.
  crowd() {
    const list = this.harrows, cell = 1, grid = new Map();
    for (const h of list) {
      const k = Math.floor(h.x / cell) * 4096 + Math.floor(h.y / cell);
      (grid.get(k) ?? grid.set(k, []).get(k)).push(h);
    }
    for (const h of list) {
      const cx = Math.floor(h.x / cell), cy = Math.floor(h.y / cell);
      h.px = 0; h.py = 0;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const near = grid.get((cx + i) * 4096 + cy + j);
        if (near) for (const o of near) {
          if (o === h) continue;
          const dx = h.x - o.x, dy = h.y - o.y, d = Math.hypot(dx, dy);
          if (d > 0.68) continue;
          if (d < 0.01) { h.px += this.rng() - 0.5; h.py += this.rng() - 0.5; continue; }
          h.px += (dx / d) * (0.68 - d); h.py += (dy / d) * (0.68 - d);
        }
      }
    }
  }

  stepHarrow(h, dt) {
    if (h.hp <= 0) return;
    h.hit = Math.max(0, h.hit - dt * 6);
    if (h.rise > 0) { h.rise -= dt; return; }
    h.cool -= dt;
    h.lungeCool -= dt;
    h.think -= dt;
    if (h.stun > 0) {
      h.stun -= dt;
      h.vx *= 1 - dt * 6; h.vy *= 1 - dt * 6;
      moveCircle(this.map, h, h.vx * dt, h.vy * dt, BODY);
      return;
    }
    if (h.think <= 0) {
      h.think = 0.18 + this.rng() * 0.1;
      this.thinkHarrow(h);
      if (this.tunnel(h)) return;
    }

    // Decide where to go; hop() does the travelling.
    let wx = 0, wy = 0;
    const o = { pace: h.speed, flight: HOP.flight, rest: HOP.rest, gap: Infinity, bend: false, hold: false };
    const prey = h.prey;
    if (h.flee) {
      const d = Math.hypot(h.flee[0] - h.x, h.flee[1] - h.y);
      if (d < 1.2) { h.flee = null; h.aware = true; } else { wx = (h.flee[0] - h.x) / d; wy = (h.flee[1] - h.y) / d; o.pace *= 1.25; }
    } else if (h.lure) {
      const d = dist(h, h.lure);
      const ix = (h.lure.x - h.x) / (d || 1), iy = (h.lure.y - h.y) / (d || 1), direct = walksTo(this.map, h, h.lure);
      if (d < 2.2) {
        // Mill about: round the flare, and inwards when drifting off.
        const pull = d > 1.3 ? 0.7 : 0, n = Math.hypot(1, pull);
        wx = (iy + ix * pull) / n; wy = (-ix + iy * pull) / n;
        o.pace = 1.7; o.flight = 0.28; o.rest = [0.12, 0.4];
      } else {
        const way = direct ? { x: ix, y: iy } : this.flowFlares.dir(h.x, h.y);
        if (way) { wx = way.x; wy = way.y; }
        if (direct) o.gap = Math.max(0.4, d - 1.2); else o.bend = true;
      }
    } else if (prey) {
      const d = dist(h, prey), reach = prey.kind === 'gleaner' ? 1.15 : 0.95;
      if (d < reach) {
        o.hold = true;
        this.bite(h, prey, h.lunge > 0 ? 1.3 : 1);
        if (h.lunge > 0) { h.next = 0.3; this.land(h); }
      }
      const direct = walksTo(this.map, h, prey);
      const way = direct ? { x: (prey.x - h.x) / (d || 1), y: (prey.y - h.y) / (d || 1) } : this.flowMarines.dir(h.x, h.y);
      if (way) { wx = way.x; wy = way.y; }
      o.bend = !direct;
      if (direct) o.gap = Math.max(0.3, d - reach * 0.7);
      if (direct && d > 2 && d < 4.3 && h.lungeCool <= 0 && h.air <= 0 && h.rest <= 0) {
        h.lungeCool = this.rng.range(2.2, 4.5);
        h.a = Math.atan2(wy, wx);
        h.lunge = clamp((d - 0.4) / PACE.lunge, 0.26, 0.42);
        h.next = 0.32;
        this.spring(h, wx, wy, PACE.lunge, h.lunge, 0.55);
        this.emit('lunge', { x: h.x, y: h.y });
        return;
      }
    } else if (h.aware) {
      const way = this.flowMarines.dir(h.x, h.y);
      if (way) { wx = way.x; wy = way.y; }
      o.bend = true;
    } else {
      h.wander -= dt;
      if (h.wander <= 0) {
        h.wander = this.rng.range(1.5, 4);
        const p = this.openNear(h.homeX, h.homeY, 3.5);
        h.goal = this.rng() < 0.6 ? p : null;
        if (this.rng() < 0.3) this.emit('croak', { x: h.x, y: h.y });
      }
      if (h.goal) {
        const d = dist(h, h.goal);
        if (d < 0.4) h.goal = null; else { wx = (h.goal.x - h.x) / d; wy = (h.goal.y - h.y) / d; o.gap = d; }
      }
      o.pace = 1.6; o.flight = 0.26; o.rest = [0.35, 1.5];
    }
    this.hop(h, dt, wx, wy, o);
  }

  // Harrows travel only by hopping. On the ground they turn, gather and can be
  // shoved about; in the air they hold their line, unless they are following a
  // path round corners (`bend`).
  hop(h, dt, wx, wy, { pace, flight, rest, gap, bend, hold }) {
    const go = wx !== 0 || wy !== 0;
    if (h.air > 0) {
      h.air -= dt;
      h.lunge = Math.max(0, h.lunge - dt);
      if (bend && go) {
        const v = Math.hypot(h.jx, h.jy), k = Math.min(1, dt * 10);
        h.jx += (wx * v - h.jx) * k; h.jy += (wy * v - h.jy) * k;
        h.a += turnTo(h.a, Math.atan2(h.jy, h.jx)) * k;
      }
      const k = Math.min(1, dt * 14);
      h.vx += (h.jx + h.px * 3 - h.vx) * k;
      h.vy += (h.jy + h.py * 3 - h.vy) * k;
      moveCircle(this.map, h, h.vx * dt, h.vy * dt, BODY);
      if (h.air <= 0) this.land(h);
      return;
    }
    const k = Math.min(1, dt * 9);
    h.still += dt;
    h.rest -= dt;
    h.vx += (h.px * 7 - h.vx) * k;
    h.vy += (h.py * 7 - h.vy) * k;
    moveCircle(this.map, h, h.vx * dt, h.vy * dt, BODY);
    h.want = go && !hold;
    if (!go) return;
    const off = turnTo(h.a, Math.atan2(wy, wx));
    h.a += off * Math.min(1, dt * 14);
    if (!h.want || h.rest > 0 || Math.abs(off) > 0.7) return;
    const full = pace * (flight + (HOP.rest[0] + HOP.rest[1]) / 2), len = Math.min(full, gap);
    const time = flight * Math.max(0.6, Math.sqrt(len / full));
    h.next = this.rng.range(...rest);
    this.spring(h, wx, wy, len / time, time, h.aware ? 0.4 : 0.22);
  }

  spring(h, wx, wy, speed, time, top) {
    h.vx = h.jx = wx * speed; h.vy = h.jy = wy * speed;
    h.air = h.flight = time;
    h.top = top;
  }

  land(h) {
    h.air = h.lunge = h.still = 0;
    h.vx *= 0.15; h.vy *= 0.15;
    h.rest = h.next;
    if (h.aware) this.emit('land', { x: h.x, y: h.y });
  }

  // An awake harrow that is getting nowhere digs down and comes up closer.
  tunnel(h) {
    if (!h.aware || h.lure || h.flee || (h.prey && dist(h, h.prey) < 3)) { h.lost = 0; h.ox = h.x; h.oy = h.y; return false; }
    const far = !h.prey && Math.hypot(h.x - this.leader.x, h.y - this.leader.y) > 34;
    if (Math.hypot(h.x - (h.ox ?? 0), h.y - (h.oy ?? 0)) > 2.5) { h.ox = h.x; h.oy = h.y; h.lost = far ? (h.lost ?? 0) + 0.2 : 0; } else h.lost = (h.lost ?? 0) + 0.23;
    if (h.lost < 5) return false;
    const p = this.nearSquad(9, 14);
    if (!p) { h.lost = 3; return false; }
    this.emit('dive', { x: h.x, y: h.y });
    h.x = h.ox = p.x; h.y = h.oy = p.y;
    h.vx = h.vy = h.lost = h.air = h.lunge = 0;
    h.rise = 0.75;
    this.emit('erupt', { x: h.x, y: h.y });
    return true;
  }

  // Open ground at a distance from the leader that can be walked from.
  nearSquad(min, max) {
    const l = this.leader;
    for (let i = 0; i < 24; i++) {
      const a = this.rng() * TAU, d = this.rng.range(min, max);
      const x = l.x + Math.cos(a) * d, y = l.y + Math.sin(a) * d;
      if (this.map.free(x, y, 0.6) && this.flowMarines.distance(x, y) < max * 2.5) return { x, y };
    }
    return null;
  }

  thinkHarrow(h) {
    // Light first: that is what they were bred for.
    h.lure = null;
    let near = null, nd = Infinity;
    for (const m of this.marines) {
      if (m.state !== 'up') continue;
      const d = dist(m, h);
      if (d < nd) { nd = d; near = m; }
    }
    if (h.flee) return;
    if (nd > 2.4) for (const f of this.flares) if (f.down && dist(f, h) < 24) { h.lure = f; h.aware = true; }
    if (!h.aware && near) {
      const seen = this.lampsOn ? 15 : 6;
      if (nd < 2.5 || (nd < seen && sees(this.map, h, near))) {
        h.aware = true;
        this.emit('alert', { x: h.x, y: h.y });
        for (const o of this.harrows) if (!o.aware && dist(o, h) < 7) o.aware = true;
      }
    }
    h.prey = h.aware && nd < 18 ? near : null;
    for (const g of this.gleaners) {
      const d = dist(g, h);
      if (d < 4.5 && d < nd && g.show > 0.3) { h.prey = g; nd = d; h.aware = true; }
    }
  }

  bite(h, prey, power) {
    if (h.cool > 0) return;
    h.cool = this.rng.range(0.7, 0.95);
    if (prey.kind === 'gleaner') { prey.hp -= 6 * power; prey.show = 1; if (prey.hp <= 0) this.killGleaner(prey, null); } else this.hurtMarine(prey, 7 * power, h);
  }

  hurtHarrow(h, dmg, a, by) {
    if (h.hp <= 0) return;
    h.hp -= dmg;
    h.aware = true;
    h.flee = null;
    h.hit = 1;
    h.vx += Math.cos(a) * 1.6; h.vy += Math.sin(a) * 1.6;
    if (h.hp > 0) return;
    this.emit('kill', { x: h.x, y: h.y, a: h.a, dir: a, size: h.size, cut: by?.kind === 'gleaner' });
    if (by?.kind === 'marine') { this.stats.kills++; by.kills++; this.stats.parts++; }
  }

  // ---------------------------------------------------------------- gleaners
  // They came for the harrows. They pay the squad no mind, beyond watching it,
  // unless the player keeps shooting at them.
  stepGleaner(g, dt) {
    if (g.hp <= 0) return;
    g.clock += dt;
    g.cool -= dt;
    g.swing = Math.max(0, g.swing - dt * 3);
    g.sore = Math.max(0, g.sore - dt * 10);
    g.warned = Math.max(0, g.warned - dt);
    if (g.angry > 0 && (g.angry -= dt) <= 0) {
      g.angry = g.sore = 0;
      this.fade(g);
      if (!this.gleaners.some((o) => o.angry > 0)) this.emit('calmed', { x: g.x, y: g.y });
    }
    const angry = g.angry > 0;

    // How visible is it? Lamps and flares strip the cloak.
    let light = 0;
    if (this.lampsOn) for (const m of this.marines) {
      if (m.state !== 'up') continue;
      const d = dist(m, g);
      if (d < this.lampReach() * 0.85 && Math.abs(turnTo(m.a, Math.atan2(g.y - m.y, g.x - m.x))) < 0.4 && sees(this.map, m, g)) light = 1;
    }
    for (const f of this.flares) if (f.down && dist(f, g) < 7) light = 1;
    for (const l of this.map.lamps) if (l.on && Math.hypot(l.x - g.x, l.y - g.y) < 6) light = Math.max(light, 0.8);
    g.lit = light;
    if (g.calm || this.truce) g.show += (0.75 - g.show) * Math.min(1, dt * 2);
    else if (g.mode === 'windup' || g.warned > 0) g.show = Math.min(1, g.show + dt * 5);
    else if (g.mode === 'fade') g.show = Math.max(light > 0 ? 0.6 : 0.25, g.show - dt * 0.7);
    else if (light > 0) g.show = Math.min(1, g.show + dt * 1.25 * light * (1 + this.up.lamp * 0.3));
    else g.show = Math.max(0, g.show - dt * 0.9);
    if (g.calm) return;

    const t = (g.target = this.pickPrey(g));
    let wx = 0, wy = 0, sp = PACE.stalk, face = null;
    if (g.mode === 'windup') {
      sp = 0;
      if (t && g.clock < 0.3) g.a += turnTo(g.a, Math.atan2(t.y - g.y, t.x - g.x)) * dt * 6;
      if (g.clock >= (t?.kind === 'harrow' ? 0.25 : 0.46)) this.strike(g, t?.kind);
    } else if (g.mode === 'fade') {
      const from = t ?? this.leader, away = Math.atan2(g.y - from.y, g.x - from.x) + g.side * 0.6;
      wx = Math.cos(away); wy = Math.sin(away);
      sp = PACE.fade;
      if (g.clock > 1.5) { g.mode = 'stalk'; g.nerve = this.rng.range(0.4, 1.8); g.cool = this.rng.range(0.3, 0.9); g.show = Math.min(g.show, 0.35); this.emit('cloak', { x: g.x, y: g.y }); }
    } else if (t) {
      const d = dist(g, t);
      g.nerve -= dt;
      const clear = walksTo(this.map, g, t);
      const way = clear ? { x: (t.x - g.x) / (d || 1), y: (t.y - g.y) / (d || 1) }
        : (t.kind === 'harrow' ? this.flowHarrows : this.flowMarines).dir(g.x, g.y) ?? { x: 0, y: 0 };
      wx = way.x; wy = way.y;
      if (t.kind === 'harrow') sp = PACE.hunt;
      else if (clear && d < 11 && g.nerve > 0) {
        // Circle out of the lamp until its nerve runs out.
        const facing = Math.abs(turnTo(t.a, Math.atan2(g.y - t.y, g.x - t.x)));
        const pull = facing > 1.7 && light === 0 ? 1 : d > 6.5 ? 0.25 : -0.45;
        const tx = -way.y * g.side, ty = way.x * g.side;
        wx = way.x * pull + tx; wy = way.y * pull + ty;
        const l = Math.hypot(wx, wy) || 1;
        wx /= l; wy /= l;
        if (light > 0) sp = PACE.evade;
      } else if (d < 9) sp = PACE.close;
      if (d < 2.4) {
        if (t.kind === 'harrow') sp = 1; // plant itself and cut
        if (g.cool <= 0) {
          g.mode = 'windup';
          g.clock = 0;
          g.a = Math.atan2(t.y - g.y, t.x - g.x);
          this.emit('windup', { x: g.x, y: g.y, on: t.kind });
        }
      }
    } else {
      // Nothing to cut: keep the squad in sight, and keep out of its way.
      const l = this.leader, d = dist(g, l);
      if (d > 11) { const way = walksTo(this.map, g, l) ? { x: (l.x - g.x) / d, y: (l.y - g.y) / d } : this.flowMarines.dir(g.x, g.y); if (way) { wx = way.x; wy = way.y; } } else if (d < 5) { wx = (g.x - l.x) / (d || 1); wy = (g.y - l.y) / (d || 1); face = l; } else face = l;
    }
    for (const o of this.gleaners) {
      const d = dist(o, g);
      if (o !== g && d < 2.5 && d > 0.01) { wx += (g.x - o.x) / d * 0.6; wy += (g.y - o.y) / d * 0.6; }
    }
    // Step round marines rather than through them.
    if (!angry) for (const m of this.marines) {
      const d = dist(m, g);
      if (d < 1.8 && d > 0.01) { wx += (g.x - m.x) / d; wy += (g.y - m.y) / d; }
    }
    const k = Math.min(1, dt * 8), bx = g.x, by = g.y;
    g.vx += (wx * sp - g.vx) * k;
    g.vy += (wy * sp - g.vy) * k;
    moveCircle(this.map, g, g.vx * dt, g.vy * dt, 0.45);
    if (g.mode === 'stalk' && Math.hypot(g.x - bx, g.y - by) < sp * dt * 0.2 && this.rng() < 0.05) g.side *= -1;
    g.step += Math.hypot(g.vx, g.vy) * dt;
    if (face || g.warned > 0) { const l = face ?? this.leader; g.a += turnTo(g.a, Math.atan2(l.y - g.y, l.x - g.x)) * Math.min(1, dt * 5); }
    else if (g.mode !== 'windup' && (wx || wy)) g.a += turnTo(g.a, Math.atan2(g.vy, g.vx)) * Math.min(1, dt * 7);
  }

  // Harrows near the squad, always. Marines, only for an angry gleaner.
  pickPrey(g) {
    let best = null, bs = Infinity;
    const angry = g.angry > 0 && !this.truce, l = this.leader;
    for (const h of this.harrows) {
      if (h.rise > 0 || (!this.truce && dist(h, l) > 24)) continue;
      const d = dist(h, g) * (angry ? 1.8 : 1);
      if (d < bs) { bs = d; best = h; }
    }
    if (angry) for (const m of this.marines) {
      if (m.state !== 'up') continue;
      let d = dist(m, g);
      for (const o of this.marines) if (o !== m && o.state === 'up' && dist(o, m) < 3.5) d += 1.2; // the lonely one
      if (d < bs) { bs = d; best = m; }
    }
    return best;
  }

  strike(g, on) {
    g.swing = 1;
    this.emit('strike', { x: g.x, y: g.y, a: g.a });
    for (const h of this.harrows) {
      if (h.rise > 0 || dist(h, g) > 3.1) continue;
      const a = Math.atan2(h.y - g.y, h.x - g.x);
      if (Math.abs(turnTo(g.a, a)) < 1.5) this.hurtHarrow(h, 999, a, g);
    }
    if (g.angry > 0 && !this.truce) for (const m of this.marines) {
      if (m.state !== 'up' || dist(m, g) > 2.9) continue;
      if (Math.abs(turnTo(g.a, Math.atan2(m.y - g.y, m.x - g.x))) < 1.05) this.hurtMarine(m, 64, g);
    }
    if (on === 'marine') this.fade(g); else { g.mode = 'stalk'; g.cool = this.truce ? 0.35 : 1; g.clock = 0; }
  }

  fade(g) { g.mode = 'fade'; g.clock = g.pain = 0; g.side = this.rng.sign(); }

  // `blame` is how much of this the player did on purpose, as far as it can
  // tell. A stray round gets a warning. More than that and it fights back,
  // with every other gleaner in earshot, until it has been left alone a while.
  hurtGleaner(g, dmg, by, blame = 0) {
    if (g.hp <= 0) return;
    // Shots that catch it while it is in among harrows were meant for them.
    // It knows that, and its shell sheds most of it.
    if (g.angry <= 0 && this.harrows.some((h) => h.hp > 0 && dist(h, g) < 4.5)) { dmg *= 0.3; blame *= 0.12; }
    dmg *= g.mode === 'fade' ? 0.3 : 1;
    g.hp -= dmg;
    g.pain += dmg;
    g.show = Math.max(g.show, 0.7);
    this.emit('spark', { x: g.x, y: g.y });
    if (blame > 0) {
      g.sore += blame;
      if (g.angry > 0) g.angry = GRUDGE;
      else if (g.sore >= PATIENCE || g.hp <= 0) this.provoke(g);
      else if (g.warned <= 0) { g.warned = 1.6; this.emit('warn', { x: g.x, y: g.y }); }
    }
    if (g.hp <= 0) this.killGleaner(g, by);
    else if (g.angry > 0 && g.mode === 'stalk' && g.pain > g.max * 0.4) this.fade(g); // hurt badly: break off, come back
  }

  provoke(g) {
    const first = !this.gleaners.some((o) => o.angry > 0);
    this.feud = true; // the script asks whether the player started one
    for (const o of this.gleaners) if (!o.calm && o.hp > 0 && dist(o, g) < 20) {
      if (o.angry <= 0) { o.mode = 'stalk'; o.nerve = this.rng.range(0.8, 2.5); o.cool = Math.max(o.cool, 0.6); }
      o.angry = GRUDGE;
    }
    if (first) this.emit('provoked', { x: g.x, y: g.y });
  }

  killGleaner(g, by) {
    g.hp = 0;
    this.emit('gleanerDie', { x: g.x, y: g.y, a: g.a });
    if (by) this.stats.gleaners++; // and no salvage for it
  }

  // They stand with the squad from here on. Nothing either side does counts
  // as an attack any more.
  makeTruce() {
    this.truce = true;
    for (const g of this.gleaners) { g.calm = false; g.angry = 0; g.mode = 'stalk'; g.clock = 0; }
    this.emit('truce');
  }
}
