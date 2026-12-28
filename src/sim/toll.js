// What a mission leaves behind for the next one: wounds that do not heal by themselves,
// and the days a squad spends healing them while the swarm breeds.
import { SQUAD } from './sim.js';

export const WORST = 3; // wounds one marine can carry, and still land
export const WOUND = 22; // health each of them takes away
export const BREED = 0.12; // how much larger every pack and wave gets for each day of rest

export const unhurt = () => SQUAD.map(() => 0);
export const healthOf = (wounds) => 100 - WOUND * Math.min(WORST, wounds || 0);

/** Each marine's wounds after a mission: one more for whoever went down, two for whoever was carried out. */
export const after = (wounds, marines) => marines.map((m, i) => Math.min(WORST, (wounds[i] || 0) + (m.state === 'out' ? 2 : m.fell ? 1 : 0)));

/** A day in orbit. One wound heals on everyone, and there are more harrows from now on. */
export function rest(save) {
  if (!save.wounds.some((w) => w > 0)) return false;
  save.wounds = save.wounds.map((w) => Math.max(0, w - 1));
  save.rests++;
  return true;
}
