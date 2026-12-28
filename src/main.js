// Ties the simulation, the view, the sound and the screens together.
import { Engine } from './view/engine.js';
import { View } from './view/view.js';
import { Sim, TICK, blankInput } from './sim/sim.js';
import { MISSIONS } from './sim/missions.js';
import { COSTS } from './sim/upgrades.js';
import { Sound } from './audio.js';
import { Hud } from './ui/hud.js';
import { Input } from './ui/input.js';
import * as screens from './ui/screens.js';
import { after, rest, toll } from './sim/toll.js';
import { load, store, restart } from './save.js';

const canvas = document.getElementById('stage'), hudRoot = document.getElementById('hud');
const save = load(), set = save.settings;
// A checkpoint saved by an older version may point at a stage that is gone.
if (save.at && !MISSIONS[save.at.mission]?.stages[save.at.stage]) save.at = MISSIONS[save.at.mission] ? { mission: save.at.mission, stage: 0, time: 0 } : null;
const engine = new Engine(canvas), sound = new Sound(), hud = new Hud(hudRoot), input = new Input(canvas, document.getElementById('touch'));

let sim = null, view = null, index = 0, before = [], mode = 'menu', lag = 0, overAt = 0, last = performance.now(), now = 0;

for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => { sound.wake(); applySound(); });
const applySound = () => { sound.volume = set.volume; sound.music = set.music; sound.level(); };
document.getElementById('screen').addEventListener('click', (e) => { if (e.target.closest('button')) sound.ui(e.target.closest('.go') ? 'go' : 'tap'); });
hud.onLine = (l) => sound.on({ type: 'radio', who: l.who }, sim.leader);

function build(mission, options) {
  view?.dispose();
  if (engine.quality !== set.quality) engine.setQuality(set.quality);
  sim = new Sim(MISSIONS[mission], options);
  view = new View(engine, sim, { quality: set.quality });
  view.bright = set.bright;
  lag = 0;
}

function setMode(m) {
  mode = m;
  const playing = m === 'play';
  hudRoot.hidden = !(playing || m === 'over');
  canvas.classList.toggle('aim', playing);
  input.setActive(playing);
  if (playing) screens.clear();
}

// Behind the title: the squad on the landing pad, eyes in the field.
function toMenu() {
  index = 0;
  build(0, { seed: 4 });
  sim.mission = { ...MISSIONS[0], stages: [{ goal: '', tick: () => false }] };
  sim.stage = 0;
  sim.timers.length = sim.queue.length = 0;
  sim.marines.forEach((m, i) => { m.x = [27, 25.4, 25.2, 23.4][i]; m.y = [28.2, 26.6, 30, 28][i]; m.a = [-0.35, -0.9, 0.7, 0.15][i]; });
  for (let i = 0; i < 26; i++) { const h = sim.addHarrow(29 + (i * 7.3) % 11, i % 2 ? 17 + (i * 3.1) % 6 : 33.5 + (i * 2.3) % 6); h.homeX = h.x; h.homeY = h.y; }
  engine.jump(23.5, 28.5);
  setMode('menu');
  screens.title(save, menuActions);
}

const back = () => { screens.title(save, menuActions); };
const menuActions = {
  // Before the first checkpoint there is still time to rest.
  resume: () => (save.at.stage ? begin(save.at.mission, save.at.stage) : brief(save.at.mission)),
  fresh: () => screens.difficulty(set.difficulty, { back, pick(d) { set.difficulty = d; restart(save); store(save); brief(0); } }),
  missions: () => screens.missions(save, { back, play: (i) => brief(Number(i)) }),
  controls: () => screens.controls(save, { back }),
  settings: () => screens.settings(set, { back, change }),
};

function change(id, value) {
  set[id] = value;
  applySound();
  if (view) view.bright = set.bright;
  store(save);
}

const restDay = () => { const ok = rest(save); if (ok) store(save); return ok; };
function brief(i) { index = i; mode = 'menu'; screens.briefing(i, save, { back, go: () => begin(i, 0), rest: restDay }); }

function begin(i, stage, again = false) {
  index = i;
  // The ending only matters to a checkpoint that comes after the choice.
  const past = MISSIONS[i].stages.slice(0, stage).some((s) => s.choice);
  build(i, { difficulty: set.difficulty, upgrades: save.upgrades, wounds: save.wounds, rests: save.rests, stage, seed: (Date.now() % 9973) + 1, choice: past ? save.choice : null, again });
  hud.begin(sim);
  // The clock carries on from the checkpoint, so best times stay honest. So does whatever happened to the squad.
  const at = stage && save.at?.mission === i && save.at.stage === stage ? save.at : null, so = stage === 0 ? 0 : at ? at.time : null;
  before = at?.toll ?? [];
  sim.stats.time = so ?? 0;
  sim.timed = so != null && !again;
  save.at = { mission: i, stage, time: so, toll: before };
  store(save);
  setMode('play');
  hud.shout(MISSIONS[i].name);
}

function pause() {
  if (mode !== 'play') return;
  setMode('pause');
  const again = () => screens.pause(sim, {
    resume: () => setMode('play'), retry: () => begin(index, sim.stage), back: toMenu,
    controls: () => screens.controls(save, { back: again }), settings: () => screens.settings(set, { back: again, change }),
  });
  again();
}
input.onPause = pause;
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

function finish() {
  if (sim.over === 'lost') { screens.lost(sim, { retry: () => begin(index, sim.stage), restart: () => begin(index, 0), back: toMenu }); setMode('ended'); return; }
  const id = MISSIONS[index].id, lastOne = index === MISSIONS.length - 1;
  save.parts += sim.stats.parts;
  save.kills += sim.stats.kills;
  save.wounds = after(save.wounds, sim.marines, before);
  save.open = Math.max(save.open, Math.min(index + 1, MISSIONS.length - 1));
  if (sim.timed) save.best[id] = Math.min(save.best[id] ?? Infinity, Math.round(sim.stats.time));
  save.at = lastOne ? null : { mission: index + 1, stage: 0 };
  store(save);
  setMode('ended');
  screens.debrief(index, sim, save, {
    back: toMenu,
    next: () => (lastOne ? screens.ending(save, sim.choice, { back: toMenu, again: () => begin(index, MISSIONS[index].stages.findIndex((s) => s.choice), true) }) : brief(index + 1)),
    rest: restDay,
    buy(u) {
      const cost = COSTS[save.upgrades[u]];
      if (!(cost <= save.parts)) return false;
      save.parts -= cost; save.upgrades[u]++; store(save);
      return true;
    },
  });
}

function drain() {
  for (const e of sim.events) {
    view.on(e);
    if (mode === 'menu') continue;
    if (e.type === 'radio') { hud.say(e.who, e.text); continue; }
    sound.on(e, sim.leader);
    if (e.type === 'choice') { save.choice = e.choice; store(save); }
    if (e.type === 'stage' && sim.stageTime < 0.1) { save.at = { mission: index, stage: e.index, time: sim.timed ? sim.stats.time : null, toll: toll(sim.marines, before) }; store(save); if (e.index) hud.shout(e.goal); }
    if (e.type === 'warn') hud.shout('Hold fire. It is not after you');
    if (e.type === 'provoked') hud.shout('They are fighting back. Stop shooting them');
    if (e.type === 'calmed') hud.shout('They have let it go');
    if (e.type === 'truce') hud.shout('The gleaners stand with you');
    if (e.type === 'out') hud.say('wren', `${sim.marines[e.index].who.name} is out. Medevac has the beacon. Keep moving.`);
  }
  sim.events.length = 0;
}

const idle = blankInput();
function frame(t) {
  requestAnimationFrame(frame);
  const ms = t - last, dt = Math.min(0.1, ms / 1000);
  last = t;
  if (!sim || document.hidden) return;
  now += dt;
  if (mode === 'play') {
    const cmd = input.read(engine, sim);
    view.aim = cmd.aim;
    for (lag += dt; lag >= TICK && !sim.over; lag -= TICK) sim.step(TICK, cmd);
    drain();
    hud.update(now, sim, engine, input.pointer);
    if (sim.over) { overAt = now + (sim.over === 'won' ? 1.6 : 2.2); setMode('over'); }
    engine.watch(ms);
  } else if (mode === 'over') { drain(); if (now > overAt) finish(); } else if (mode === 'menu') {
    // Scenery only: wander, sweep, no fighting.
    for (const h of sim.harrows) h.aware = false;
    sim.lampsOn = true;
    sim.marines.forEach((m, i) => { m.a += Math.sin(now * 0.5 + i * 2) * dt * 0.16; });
    for (const h of sim.harrows) { h.think = 1; sim.stepHarrow(h, dt); }
    sim.events.length = 0;
    view.aim = { x: sim.leader.x - 14, y: sim.leader.y + 2 };
  }
  engine.shake *= set.shake;
  view.draw(mode === 'pause' ? 0 : dt);
  const close = sim.harrows.filter((h) => h.aware && Math.hypot(h.x - sim.leader.x, h.y - sim.leader.y) < 24).length;
  sound.update(dt, { tension: mode === 'play' ? Math.min(1, close / 11 + (sim.meter ? 0.35 : 0)) : 0, ghost: mode === 'play' ? view.near : 0, calm: mode !== 'play' });
}

toMenu();
requestAnimationFrame(frame);

// For the browser test and for poking at things from the console.
window.game = { get sim() { return sim; }, get view() { return view; }, get mode() { return mode; }, engine, input, save, begin, drain, brief, toMenu };
