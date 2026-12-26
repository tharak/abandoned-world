// A plain, slightly slow player. If this can finish a mission, a person can.
import { Flow, sees } from '../src/sim/map.js';
import { Sim, TICK, blankInput, turnTo } from '../src/sim/sim.js';

export class Bot {
  // as: play one marine only, by number. stay: waves to outlast before leaving.
  constructor(sim, { as = null, stay = 0 } = {}) {
    this.sim = sim;
    this.flow = new Flow(sim.map);
    Object.assign(this, { as, stay, clock: 0, goal: null, throwAt: 0, stuck: 0, last: { x: 0, y: 0 }, react: 0, eye: null, wobble: 0, wobbleAt: 0 });
  }

  // Writes this tick's decisions into `input`.
  drive(input) {
    const { sim, flow } = this, up = (i) => sim.marines[i].state === 'up';
    if (this.as != null && sim.lead !== this.as && up(this.as)) input.swap = this.as;
    const m = sim.leader, blade = m.who.weapon === 'sword';
    if (sim.t >= this.clock) {
      this.clock = sim.t + 0.25;
      const down = sim.marines.find((d) => d.state === 'down');
      const waiting = sim.mission.stages[sim.stage].escape && (sim.press?.wave ?? 0) < this.stay;
      const marks = waiting ? [] : sim.marks().filter((q) => !q[2]).map(([x, y]) => ({ x, y })).sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y));
      const idle = !this.goal; // it paces while it has nowhere to be
      this.goal = down ?? marks[0] ?? null;
      if (this.goal) flow.build([sim.map.free(this.goal.x, this.goal.y) ? this.goal : sim.openNear(this.goal.x, this.goal.y, 1.5)]);
      this.stuck = Math.hypot(m.x - this.last.x, m.y - this.last.y) < 0.3 ? this.stuck + 1 : 0;
      if ((idle && this.goal) || this.eye || this.stuck > 30) this.stuck = 0; // standing to fight is not being stuck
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
      input.fire = sharp && Math.abs(turnTo(m.a, Math.atan2(ey, ex))) < (blade ? 0.8 : 0.35) && (blade ? foe.d < 2.7 : foe.f.aware || foe.f.kind === 'gleaner' || foe.d < 12);
      if (blade) { if (foe.d > 1.8 && foe.d < 6) { input.mx = ex / foe.d; input.my = ey / foe.d; } } else if (foe.d < 3.5) { input.mx = -ex / foe.d; input.my = -ey / foe.d; }
      const bunch = foes.filter((o) => o.d > 4.5 && o.d < 12), close = foes.filter((o) => o.d < 2.6);
      if (blade && close.length >= 3) input.skill = m.shove <= 0;
      if (bunch.length >= 5 && sim.t > this.throwAt) {
        // Whoever has the right tool for a crowd. Switching takes a moment.
        const want = sim.nades > 0 && up(1) ? 1 : sim.flareCount > 0 && up(0) && foes.length > 12 ? 0 : -1;
        if (this.as == null && want >= 0 && sim.lead !== want) { input.swap = want; this.throwAt = sim.t + 0.25; }
        else if (want === sim.lead) { this.throwAt = sim.t + 4; input.aim = { x: bunch[2].f.x, y: bunch[2].f.y }; input.skill = true; }
      }
    }
    if (goal && (!foe || foe.d > 6)) {
      const way = Math.hypot(goal.x - m.x, goal.y - m.y) > 1.2 ? flow.dir(m.x, m.y) : null;
      if (way) { input.mx = way.x; input.my = way.y; }
    }
    // Leaving under fire: a person runs for it once the door is close.
    const out = sim.mission.stages[sim.stage].escape && goal && !sim.marines.some((d) => d.state === 'down');
    if (out && flow.distance(m.x, m.y) < 14 && Math.hypot(goal.x - m.x, goal.y - m.y) > 1.2) { const way = flow.dir(m.x, m.y); if (way) { input.mx = way.x; input.my = way.y; input.sprint = true; } }
    if (sim.prompt && sim.prompt.label !== 'Set the charge' && (!foe || foe.d > 4 || out)) { input.use = true; input.mx = input.my = 0; }
    if (this.stuck > 24 && !foe) { input.mx = sim.rng() - 0.5; input.my = sim.rng() - 0.5; }
    return input;
  }
}

export function play(mission, opts = {}, limit = 900) {
  const sim = new Sim(mission, opts), bot = new Bot(sim, opts), input = blankInput(), seen = {}, log = [];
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
