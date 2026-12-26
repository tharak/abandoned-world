// The rules the game explains to the player, checked one at a time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PACE, Sim, TICK, blankInput } from '../src/sim/sim.js';
import { MISSIONS } from '../src/sim/missions.js';
import { UPGRADES, blurb } from '../src/sim/upgrades.js';
import { known, listed } from '../src/sim/known.js';

const field = (over = {}) => ({ id: 'field', name: 'Field', size: [60, 40], start: [15, 20], build: (m) => m.rim(), stages: [{ goal: '', tick: () => false }], ...over });
const run = (sim, seconds, input = blankInput()) => { for (let t = 0; t < seconds; t += TICK) sim.step(TICK, input); return sim; };
const still = (h) => { h.wander = 99; h.goal = null; return h; };

test('lamps on, a harrow notices from across a field; lamps off, it does not', () => {
  for (const [on, expected] of [[true, true], [false, false]]) {
    const sim = new Sim(field());
    sim.lampsOn = on;
    const h = still(sim.addHarrow(27, 20));
    run(sim, 0.6);
    assert.equal(h.aware, expected, `lamps ${on ? 'on' : 'off'}`);
  }
});

test('lamps off, the squad holds fire on a sleeping harrow until the player shoots', () => {
  const sim = new Sim(field());
  sim.lampsOn = false;
  still(sim.addHarrow(24, 20));
  run(sim, 1);
  assert.ok(!sim.events.some((e) => e.type === 'shot'));
  run(sim, 1, { ...blankInput(), fire: true, aim: { x: 24, y: 20 } });
  assert.ok(sim.events.some((e) => e.type === 'shot' && !e.mine));
});

test('a flare pulls harrows away from the squad', () => {
  const sim = new Sim(field());
  sim.lampsOn = false;
  const h = sim.addHarrow(30, 20, { aware: true });
  sim.flares.push({ x: 36, y: 30, down: true, life: 9, t: 0 });
  sim.refreshFlows(true);
  for (let i = 0; i < 480; i++) {
    sim.stepHarrow(h, TICK);
    if (i > 200) assert.ok(Math.hypot(h.x - 36, h.y - 30) < 3, `at ${h.x.toFixed(1)}, ${h.y.toFixed(1)} after ${(i * TICK).toFixed(1)} s`);
  }
});

test('a gleaner is hidden in the dark and shown by a lamp', () => {
  for (const [on, check] of [[false, (v) => v < 0.05], [true, (v) => v > 0.4]]) {
    const sim = new Sim(field());
    sim.lampsOn = on;
    const g = sim.addGleaner(21, 20, { wait: 99 });
    g.nerve = 99;
    for (let i = 0; i < 60; i++) { g.x = 21; g.y = 20; for (const m of sim.marines) m.a = 0; sim.stepGleaner(g, TICK); }
    assert.ok(check(g.show), `lamps ${on ? 'on' : 'off'}: ${g.show}`);
  }
});

test('gleaners kill harrows, and stop hurting marines after the truce', () => {
  const sim = new Sim(field());
  sim.addGleaner(24, 20, { wait: 0 });
  sim.makeTruce();
  sim.pack(30, 20, 6, { exact: true });
  run(sim, 12);
  assert.equal(sim.harrows.length, 0);
  assert.ok(sim.events.some((e) => e.type === 'kill' && e.cut));
  assert.ok(!sim.events.some((e) => e.type === 'bite' && e.by === 'gleaner'));
});

test('a downed marine can be revived, control passes on, and losing everyone ends it', () => {
  const sim = new Sim(field());
  const first = sim.leader;
  sim.hurtMarine(first, 999, { kind: 'harrow' });
  assert.equal(first.state, 'down');
  assert.notEqual(sim.leader, first);
  run(sim, 9);
  assert.equal(first.state, 'up');
  for (const m of sim.marines) sim.hurtMarine(m, 9999, { kind: 'harrow' });
  run(sim, 0.1);
  assert.equal(sim.over, 'lost');
});

test('grenades collapse burrows and walls stop bullets', () => {
  const sim = new Sim(field({ build: (m) => m.rim().wall(20, 10, 1, 20) }));
  const b = sim.addBurrow(40, 20);
  for (let i = 0; i < 3; i++) sim.explode(40, 20, 4.4, 150);
  assert.equal(b.alive, false);
  const h = still(sim.addHarrow(24, 20));
  sim.leader.a = 0;
  for (let i = 0; i < 20; i++) { sim.leader.cool = 0; sim.tryFire(sim.leader, 0, 1); }
  assert.equal(h.hp, h.max);
});

test('harrows travel only by hopping, faster than a walk and slower than a sprint', () => {
  const sim = new Sim(field({ size: [120, 40] }));
  const h = sim.addHarrow(100, 20, { aware: true });
  let hops = 0, onFoot = 0;
  const from = h.x, seconds = 5;
  for (let t = 0; t < seconds; t += TICK) {
    const was = h.air > 0, x = h.x;
    sim.step(TICK, blankInput());
    if (!was && h.air > 0) hops++;
    if (!was) onFoot += Math.abs(h.x - x);
  }
  const far = from - h.x, speed = far / seconds;
  assert.ok(speed > PACE.walk && speed < PACE.sprint, `average ${speed.toFixed(2)} m/s`);
  assert.ok(hops >= 8 && hops <= 14, `${hops} hops`);
  assert.ok(onFoot < far * 0.06, `slid ${onFoot.toFixed(2)} of ${far.toFixed(1)} m`);
});

test('a harrow that cannot reach anyone digs its way there', () => {
  const sim = new Sim(field({ build: (m) => m.rim().wall(40, 10, 12, 1).wall(40, 20, 12, 1).wall(40, 10, 1, 11).wall(51, 10, 1, 11) }));
  const h = sim.addHarrow(46, 15, { aware: true });
  run(sim, 8);
  assert.ok(h.hp <= 0 || h.x < 40, 'still walled in');
});

test('the same seed plays the same game', () => {
  const go = () => { const s = new Sim(field(), { seed: 42 }); s.pack(35, 20, 12, { aware: true }); run(s, 6); return JSON.stringify([s.stats, s.marines.map((m) => [m.x, m.hp])]); };
  assert.equal(go(), go());
});

test('menus name nothing the player has not met yet', () => {
  const names = /harrow|gleaner|hunting/i, before = known({ open: 0, at: null });
  assert.deepEqual(before, { harrows: false, stalker: false, gleaners: false });
  for (const u of UPGRADES) assert.doesNotMatch(blurb(u, before), names);
  // Harrows are named by the last message of mission 1, gleaners by the log of mission 4.
  for (const st of MISSIONS[0].stages) assert.doesNotMatch(st.goal, names);
  for (const m of MISSIONS.slice(0, 4)) for (const st of m.stages) assert.doesNotMatch(st.goal, /gleaner/i);
  for (const goal of listed(MISSIONS[3])) assert.doesNotMatch(goal, /hunting|gleaner/i);

  assert.deepEqual(known({ open: 1, at: { mission: 1, stage: 0 } }), { harrows: true, stalker: false, gleaners: false });
  assert.deepEqual(known({ open: 3, at: { mission: 3, stage: 0 } }), { harrows: true, stalker: false, gleaners: false });
  assert.deepEqual(known({ open: 3, at: { mission: 3, stage: 1 } }), { harrows: true, stalker: true, gleaners: false });
  const after = known({ open: 4, at: null });
  assert.deepEqual(after, { harrows: true, stalker: true, gleaners: true });
  assert.match(blurb(UPGRADES.find((u) => u.id === 'lamp'), after), /gleaners/);
});
