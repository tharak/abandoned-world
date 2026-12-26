// node tools/balance.mjs [seeds] [difficulty,...] [mission-id]
// AS=2 plays one marine throughout; STAY=6 outlasts six waves before leaving.
// Lets the test bot play every mission and prints win rates. One process per
// mission and difficulty, a few at a time.
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { MISSIONS } from '../src/sim/missions.js';
import { play } from '../test/bot.js';

const [seeds = '4', levels = 'recruit,regular,veteran', only = '', worker = ''] = process.argv.slice(2);
if (worker) {
  const m = MISSIONS.find((x) => x.id === only);
  let won = 0, time = 0, downs = 0, cuts = 0;
  const fails = [];
  for (let seed = 1; seed <= Number(seeds); seed++) {
    const { sim, cut } = play(m, { seed, difficulty: levels, as: process.env.AS ? Number(process.env.AS) : null, stay: Number(process.env.STAY ?? 0) }, 600);
    if (sim.over === 'won') won++; else fails.push(`${sim.over ?? 'timeout'}@${sim.stage + 1}`);
    time += sim.t; downs += sim.stats.downs; cuts += cut;
  }
  const avg = (v) => (v / Number(seeds)).toFixed(1).padStart(5);
  console.log(`${levels.padEnd(8)} ${m.id.padEnd(16)} won ${won}/${seeds}  ${avg(time)}s  downs ${avg(downs)}  gleaner hits ${avg(cuts)}  ${fails.join(' ')}`);
} else {
  const jobs = levels.split(',').flatMap((d) => MISSIONS.filter((m) => !only || m.id === only).map((m) => [d, m.id]));
  const run = async () => {
    for (let j; (j = jobs.shift());) await new Promise((ok) => fork(fileURLToPath(import.meta.url), [seeds, j[0], j[1], '1']).on('exit', ok));
  };
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 1) }, run));
}
