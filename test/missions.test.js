// The bot has to be able to finish the campaign, and every checkpoint in it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS, afterword } from '../src/sim/missions.js';
import { CAST } from '../src/sim/cast.js';
import { Sim } from '../src/sim/sim.js';
import { Flow } from '../src/sim/map.js';
import { play } from './bot.js';

for (const m of MISSIONS) {
  test(`${m.name}: can be won on Recruit and Regular`, () => {
    for (const difficulty of ['recruit', 'regular']) {
      const tries = [1, 2, 3].map((seed) => play(m, { seed, difficulty }, 500).sim.over);
      assert.ok(tries.filter((r) => r === 'won').length >= 2, `${difficulty}: ${tries}`);
    }
  });

  test(`${m.name}: every checkpoint can be finished from cold`, () => {
    m.stages.forEach((s, stage) => {
      const { sim } = play(m, { stage, difficulty: 'recruit', seed: 5 }, 500);
      assert.equal(sim.over, 'won', `from "${s.goal}"`);
    });
  });

  test(`${m.name}: starts, markers and pickups are on reachable ground`, () => {
    m.stages.forEach((s, stage) => {
      const sim = new Sim(m, { stage }), flow = new Flow(sim.map);
      flow.build([sim.leader]);
      for (const q of sim.marines) assert.ok(sim.map.free(q.x, q.y, 0.3), `${q.who.name} is inside something at "${s.goal}"`);
      const near = (x, y) => [-2, -1, 0, 1, 2].some((i) => [-2, -1, 0, 1, 2].some((j) => flow.distance(x + i, y + j) < 60000));
      for (const p of sim.pickups) assert.ok(flow.distance(p.x, p.y) < 60000, `${p.what} at ${p.x},${p.y} in "${s.goal}"`);
      for (const [x, y] of sim.marks()) assert.ok(near(x, y), `marker ${x},${y} in "${s.goal}"`);
    });
  });

  test(`${m.name}: everyone who speaks is in the cast`, () => {
    for (const [who] of [...m.brief, ...afterword(m, 'people'), ...afterword(m, 'harvest')]) assert.ok(CAST[who], who);
  });
}
