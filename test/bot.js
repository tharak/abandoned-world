// A plain, slightly slow player. If this can finish a mission, a person can.
import { Flow, sees } from '../src/sim/map.js';
import { Sim, TICK, blankInput, turnTo } from '../src/sim/sim.js';

export class Bot {
  constructor(sim) {
    this.sim = sim;
    this.flow = new Flow(sim.map);
    Object.assign(this, { clock: 0, goal: null, throwAt: 0, stuck: 0, last: { x: 0, y: 0 }, react: 0, eye: null, wobble: 0, wobbleAt: 0 });
  }

  // Writes this tick's decisions into `input`.
  drive(input) {
    const { sim, flow } = this, m = sim.leader;
    if (sim.t >= this.clock) {
      this.clock = sim.t + 0.25;
      const down = sim.marines.find((d) => d.state === 'down');
      const idle = !this.goal; // it paces while it has nowhere to be
      const marks = sim.marks().map(([x, y]) => ({ x, y })).sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y));
      this.goal = down ?? marks[0] ?? null;
      if (this.goal) flow.build([sim.map.free(this.goal.x, this.goal.y) ? this.goal : sim.openNear(this.goal.x, this.goal.y, 1.5)]);
      this.stuck = Math.hypot(m.x - this.last.x, m.y - this.last.y) < 0.3 ? this.stuck + 1 : 0;
      if (idle && this.goal) this.stuck = 0;
      this.last = { x: m.x, y: m.y };
    }
    const foes = [...sim.harrows.filter((h) => h.rise < 0.3), ...(sim.truce ? [] : sim.gleaners.filter((g) => g.angry > 0 && g.show > 0.4 && !g.calm))]
      .map((f) => ({ f, d: Math.hypot(f.x - m.x, f.y - m.y) })).filter((o) => o.d < 15 && sees(sim.map, m, o.f)).sort((a, b) => a.d - b.d);
    const foe = foes[0], goal = this.goal;
    // Human hands: a beat to notice a new target, and an aim that drifts.
    if (foe?.f !== this.eye) { this.eye = foe?.f; this.react = sim.t + 0.22; }
    if (sim.t > this.wobbleAt) { this.wobbleAt = sim.t + 0.3; this.wobble = (sim.rng() + sim.rng() - 1) * 0.16; }
    input.mx = input.my = 0;
    input.fire = input.use = input.sprint = false;
    input.aim = null;
    if (foe) {
      const c = Math.cos(this.wobble), n = Math.sin(this.wobble), ex = foe.f.x - m.x, ey = foe.f.y - m.y, sharp = sim.t > this.react;
      if (sharp) input.aim = { x: m.x + ex * c - ey * n, y: m.y + ex * n + ey * c };
      input.fire = sharp && Math.abs(turnTo(m.a, Math.atan2(ey, ex))) < 0.35 && (foe.f.aware || foe.f.kind === 'gleaner' || foe.d < 12);
      if (foe.d < 3.5) { input.mx = -ex / foe.d; input.my = -ey / foe.d; }
      if (foe.d < 1.9) input.shove = true;
      const bunch = foes.filter((o) => o.d > 4.5 && o.d < 12);
      if (bunch.length >= 5 && sim.t > this.throwAt && sim.nades > 0) { this.throwAt = sim.t + 4; input.aim = { x: bunch[2].f.x, y: bunch[2].f.y }; input.grenade = true; }
    }
    if (goal && (!foe || foe.d > 6)) {
      const way = Math.hypot(goal.x - m.x, goal.y - m.y) > 1.2 ? flow.dir(m.x, m.y) : null;
      if (way) { input.mx = way.x; input.my = way.y; }
    }
    if (sim.prompt && (!foe || foe.d > 4)) { input.use = true; input.mx = input.my = 0; }
    if (this.stuck > 24 && !foe) { input.mx = sim.rng() - 0.5; input.my = sim.rng() - 0.5; }
    return input;
  }
}

export function play(mission, opts = {}, limit = 900) {
  const sim = new Sim(mission, opts), bot = new Bot(sim), input = blankInput(), seen = {}, log = [];
  let cut = 0;
  while (!sim.over && sim.t < limit) {
    sim.step(TICK, bot.drive(input));
    for (const e of sim.events) {
      seen[e.type] = (seen[e.type] ?? 0) + 1;
      if (e.type === 'bite' && e.by === 'gleaner') cut++;
      if (e.type === 'stage') log.push(`${sim.t.toFixed(0)}s ${e.goal}`);
    }
    sim.events.length = 0;
  }
  return { sim, seen, log, cut };
}
