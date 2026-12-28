// Full-page screens: title, briefing, debrief, settings and the rest.
import { CAST } from '../sim/cast.js';
import { MISSIONS, afterword } from '../sim/missions.js';
import { UPGRADES, COSTS, blurb } from '../sim/upgrades.js';
import { known, listed } from '../sim/known.js';
import { DIFFICULTY, SQUAD } from '../sim/sim.js';
import { GameMap } from '../sim/map.js';
import { portrait } from './portraits.js';
import { BREED, WORST, healthOf } from '../sim/toll.js';

const root = document.getElementById('screen');
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// Only move focus for people who are using a keyboard.
let keys = false;
addEventListener('keydown', () => { keys = true; }, true);
addEventListener('pointerdown', () => { keys = false; }, true);

function show(html, actions = {}) {
  root.innerHTML = html;
  root.scrollTop = 0;
  root.onclick = (e) => {
    const b = e.target.closest('[data-do]');
    if (!b || b.disabled) return;
    const [name, arg] = b.dataset.do.split(':');
    actions[name]?.(arg);
  };
  if (keys) root.querySelector('[data-first]')?.focus({ preventScroll: true });
}
export const clear = () => { root.innerHTML = ''; root.onclick = null; };

const talk = (lines) => lines.map(([who, text], i) => `<div class="line" style="animation-delay:${(i * 0.5).toFixed(1)}s">${portrait(who)}<div><b>${CAST[who].name} <span>${CAST[who].role}</span></b><p>${text}</p></div></div>`).join('');

export function title(save, act) {
  const at = save.at && MISSIONS[save.at.mission];
  show(`<div class="title"><div><h1>Abandoned<br>World</h1><p class="lede">Eleven thousand people farmed Fallow. Nineteen days ago the planet stopped answering. You have four marines, four lamps and one ship.</p></div>
    <nav class="menu">
      ${at ? `<button data-do="resume" data-first>Continue<small>${at.name}, ${at.stages[save.at.stage].goal.toLowerCase()}</small></button>` : `<button data-do="fresh" data-first>Start the campaign</button>`}
      ${at ? '<button data-do="fresh">New campaign</button>' : ''}
      <button data-do="missions">Missions</button><button data-do="controls">How to play</button><button data-do="settings">Settings</button>
    </nav></div>`, act);
}

export function difficulty(current, act) {
  const text = { recruit: 'Fewer enemies, lighter wounds. For the story.', regular: 'The way it is meant to feel. Expect to lose people and go back for them.', veteran: 'More of everything. Buy upgrades and use the dark.' };
  show(`<div class="sheet veil"><header><h2>New campaign</h2></header><main><div class="list">${Object.entries(DIFFICULTY).map(([id, d]) => `<button data-do="pick:${id}" ${id === current ? 'data-first' : ''}><div><b>${d.name}</b><span>${text[id]}</span></div></button>`).join('')}</div></main><footer><button class="go quiet" data-do="back">Back</button></footer></div>`, act);
}

export function missions(save, act) {
  show(`<div class="sheet veil"><header><h2>Missions</h2></header><main><div class="list">${MISSIONS.map((m, i) => `<button data-do="play:${i}" ${i > save.open ? 'disabled' : ''}><div><b>${m.name}</b><span>${i > save.open ? 'Finish the mission before this one' : m.place}</span></div><span>${save.best[m.id] ? `Best ${clock(save.best[m.id])}` : ''}</span></button>`).join('')}</div></main><footer><button class="go quiet" data-do="back">Back</button></footer></div>`, act);
}

/** Who is fit and who is not. */
const roll = (save) => SQUAD.map((m, i) => { const w = save.wounds[i]; return `<div class="${w ? 'hurt' : ''}">${portrait(m.id)}<div><b>${m.name}</b><span>${w ? `${w === 1 ? 'Wounded' : w < WORST ? 'Badly wounded' : 'Barely standing'}, ${healthOf(w)} health` : 'Fit, 100 health'}</span><i><u style="width:${healthOf(w)}%"></u></i></div></div>`; }).join('');
/** The same, with a day of rest for those who are not. */
const health = (save) => { const need = save.wounds.some((w) => w > 0); return `<div class="roll">${roll(save)}</div><div class="rest"><p>${need ? `Wounds stay until you rest. A day in orbit heals one wound on everyone, and gives the swarm a day to breed: ${Math.round(BREED * 100)}% more harrows from here on.` : 'Nobody needs a day of rest. Whoever goes down on the ground carries the wound into the next mission.'} ${bred(save)}</p><button class="go quiet" data-do="rest" ${need ? '' : 'disabled'}>Rest a day</button></div>`; };
const resting = (save, act) => () => { if (act.rest()) root.querySelector('#health').innerHTML = health(save); };
const bred = (save) => (save.rests ? `${save.rests} ${save.rests === 1 ? 'day' : 'days'} of rest so far: ${Math.round(save.rests * BREED * 100)}% more harrows.` : '');

export function briefing(index, save, act) {
  const m = MISSIONS[index];
  show(`<div class="sheet"><header><div><p>Mission ${index + 1} of ${MISSIONS.length}, ${m.place}</p><h2>${m.name}</h2></div></header>
    <main class="brief"><div class="talk">${talk(m.brief)}</div><div class="scan"><canvas width="900" height="620" aria-label="Map of the area"></canvas><ol>${listed(m).map((goal) => `<li>${goal}</li>`).join('')}</ol>${save.wounds.some((w) => w) || save.rests ? `<div id="health">${health(save)}</div>` : ''}</div></main>
    <footer><button class="go quiet" data-do="back">Main menu</button><button class="go" data-do="go" data-first>Land the squad</button></footer></div>`, { ...act, rest: resting(save, act) });
  drawScan(root.querySelector('canvas'), m);
}

// The briefing map is the real level, read straight off the grid.
function drawScan(cv, mission) {
  const map = new GameMap(...mission.size, mission.seed);
  mission.build(map);
  const g = cv.getContext('2d'), k = Math.min(cv.width / map.w, cv.height / map.h);
  cv.width = map.w * k; cv.height = map.h * k;
  g.fillStyle = '#24161a'; g.fillRect(0, 0, cv.width, cv.height);
  const tone = { road: '#5d4a48', slab: '#4a3a3c', furrow: '#38231f' };
  for (const p of map.paint) if (tone[p.t]) { g.fillStyle = tone[p.t]; g.fillRect(p.x * k, p.y * k, p.w * k, p.h * k); }
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const c = map.cells[y * map.w + x];
    if (!c) continue;
    g.fillStyle = c === 2 ? '#c9b497' : '#8a7261';
    g.fillRect(x * k, y * k, k + 0.5, k + 0.5);
    if (c === 2 && map.at(x, y + 1) !== 2) { g.fillStyle = '#7a6355'; g.fillRect(x * k, (y + 0.65) * k, k + 0.5, k * 0.35); }
  }
  const [sx, sy] = mission.start;
  g.fillStyle = '#8dffba'; g.beginPath(); g.arc(sx * k, sy * k, 11, 0, 7); g.fill();
  g.strokeStyle = '#8dffba'; g.lineWidth = 3; g.beginPath(); g.arc(sx * k, sy * k, 21, 0, 7); g.stroke();
  g.font = '600 28px Narrow, sans-serif'; g.fillStyle = '#f0e5d3'; g.shadowColor = '#000'; g.shadowBlur = 8;
  const label = 'Lantern', w = g.measureText(label).width;
  g.fillText(label, Math.min(cv.width - w - 12, sx * k + 30), sy * k + 9);
}

export function debrief(index, sim, save, act) {
  const m = MISSIONS[index], s = sim.stats, last = index === MISSIONS.length - 1;
  const shop = () => UPGRADES.map((u) => {
    const lvl = save.upgrades[u.id], cost = COSTS[lvl];
    return `<button data-do="buy:${u.id}" ${lvl >= 3 || save.parts < cost ? 'disabled' : ''}><b>${u.name}<span class="pips">${[0, 1, 2].map((i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</span></b><p>${blurb(u, known(save))}</p><span class="cost">${lvl >= 3 ? 'Complete' : `${cost} salvage`}</span></button>`;
  }).join('');
  show(`<div class="sheet"><header><div><p>${m.place}</p><h2>${m.name}: you got out</h2></div></header><main>
    <div class="tally"><div><b>${s.kills}</b><span>harrows killed</span></div>${s.gleaners ? `<div><b>${s.gleaners}</b><span>gleaners killed</span></div>` : ''}${s.waves ? `<div><b>${s.waves}</b><span>waves outlasted</span></div>` : ''}${s.shots ? `<div><b>${Math.round((s.hits / s.shots) * 100)}%</b><span>your accuracy</span></div>` : ''}<div><b>${s.downs}</b><span>marines downed</span></div><div><b>${clock(s.time)}</b><span>on the ground</span></div></div>
    <div class="talk">${talk(afterword(m, sim.choice))}</div>
    ${last ? '' : `<div><div class="section"><h3>The squad</h3></div><div id="health">${health(save)}</div></div>
    <div><div class="section"><h3>Spend salvage on the squad</h3><span id="parts">${save.parts} salvage</span></div><div class="shop">${shop()}</div></div>`}
    </main><footer><button class="go quiet" data-do="back">Main menu</button><button class="go" data-do="next" data-first>${last ? 'Leave Fallow' : `Next: ${MISSIONS[index + 1].name}`}</button></footer></div>`, {
    ...act,
    rest: resting(save, act),
    buy(id) { if (act.buy(id)) { root.querySelector('.shop').innerHTML = shop(); root.querySelector('#parts').textContent = `${save.parts} salvage`; } },
  });
}

export function lost(sim, act) {
  show(`<div class="ending"><h2 style="font:800 clamp(48px,9vw,120px)/.85 Stencil,Impact,sans-serif;text-transform:uppercase">Lantern<br>went dark</h2><p style="max-width:28em;font-size:19px">The whole squad is down. You had got as far as: ${sim.mission.stages[sim.stage].goal.toLowerCase()}.</p><div style="display:flex;gap:14px;flex-wrap:wrap"><button class="go" data-do="retry" data-first>Try again from here</button><button class="go quiet" data-do="restart">Restart the mission</button><button class="go quiet" data-do="back">Main menu</button></div></div>`, act);
}

const ENDINGS = {
  people: ['Four hundred<br>and twelve', [
    'They came up blinking and walked to the ship holding on to each other\'s coats. The rest of the eleven thousand went up as names, read out one at a time.',
    'Caldera Ring went hungry that winter. Letters reached Lantern Squad for years. Some were from the people they had saved. Some were not.',
  ]],
  harvest: ['The last<br>harvest', [
    'Caldera Ring ate that winter, all nine hundred thousand of them, and the bread was good.',
    'Eleven thousand names went up from Fallow, read out one at a time. The last four hundred and twelve took the longest. Yun\'s sister wrote to say thank you. Yun has not written back.',
  ]],
};

export function ending(save, choice, act) {
  const [head, text] = ENDINGS[choice] ?? ENDINGS.people;
  show(`<div class="ending"><h2 style="font:800 clamp(48px,9vw,120px)/.85 Stencil,Impact,sans-serif;text-transform:uppercase">${head}</h2>${text.map((p) => `<p style="max-width:32em;font-size:19px">${p}</p>`).join('')}<p style="max-width:32em;font-size:19px">Then the squad drew a new heading: the second of forty-one worlds, where every light was still on.</p><p style="color:var(--dust)">${save.kills} harrows killed over the campaign.</p><div style="display:flex;gap:14px;flex-wrap:wrap"><button class="go" data-do="back" data-first>Main menu</button><button class="go quiet" data-do="again">Go back and choose again</button></div></div>`, act);
}

export function pause(sim, act) {
  show(`<div class="sheet veil"><header><div><p>${sim.mission.name}</p><h2>Paused</h2></div></header><main><div class="list"><button data-do="resume" data-first><b>Resume</b></button><button data-do="retry"><b>Restart from the last checkpoint</b></button><button data-do="controls"><b>How to play</b></button><button data-do="settings"><b>Settings</b></button><button data-do="back"><b>Leave to the main menu</b></button></div></main><footer></footer></div>`, act);
}

const JOBS = {
  okafor: ['Submachine gun and flares', 'Fires on the move without slowing down. A flare lights the ground and pulls attention away from the squad. For open ground, and for getting out.'],
  brandt: ['Revolver and bombs', 'One round goes through whatever is in front of it, and what is behind that. Bombs clear a wide area, and nobody sets a charge faster. For tight groups.'],
  yun: ['Minigun', 'Needs a moment to spin up and is slow to carry. Brace to plant it: tighter fire, less hurt, no moving. For holding ground.'],
  vale: ['Sword and shove', 'Never needs ammunition, and makes no noise. Quick, and armoured. For the dark, and for close quarters.'],
};
const squad = SQUAD.map((m) => `<div>${portrait(m.id)}<div><h3>${m.name}, ${m.role.toLowerCase()}</h3><p><b>${JOBS[m.id][0]}.</b> ${JOBS[m.id][1]}</p></div></div>`).join('');

// Only explains what the player has already run into.
const tips = (k) => [
  k.harrows
    ? ['Harrows follow light', 'With lamps on they spot you from across a field. With lamps off you can walk to within a few metres. A flare pulls every harrow nearby, so Okafor can throw one and Brandt can throw a bomb after it.']
    : ['Light works both ways', 'With lamps on you see further, and you can be seen from across a field. With lamps off you can get much closer to whatever is out there. A thrown flare draws attention away from you.'],
  k.gleaners && ['Leave the gleaners alone', 'They hunt harrows, not you, and hide until a lamp or a flare finds them. A stray round earns a warning. Keep shooting and every gleaner nearby turns on you until you stop.'],
  k.stalker && !k.gleaners && ['Something else is here', 'It is almost invisible until a lamp or a flare finds it. When the radio hisses, it is close. It has not touched anyone yet, so think before you shoot at it.'],
  ['The dark thins them out', 'Once the waves start, your lamps bring them. With the lamps out only about half as many find you, and you can see far less.'],
  ['Wounds stay', 'Whoever goes down starts the next mission with less health. You can rest between missions, but the swarm grows while you do.'],
  ['You decide when to leave', 'Once the way out is open, nothing makes you take it. Staying pays more salvage, and gets harder by the minute. Walk to the exit and hold Use when you have had enough.'],
  ['Nobody is lost at once', 'A downed marine has 32 seconds. Hold Use beside them, or let the squad do it. If you go down you take over whoever is still standing.'],
].filter(Boolean).map(([head, text]) => `<div><h3>${head}</h3><p>${text}</p></div>`).join('');

export function controls(save, act) {
  const rows = [['W A S D', 'Move'], ['Mouse', 'Aim, left button fires'], ['1 to 4, Tab', 'Switch marine'], ['Right button or Space', 'Their special'], ['F', 'Squad lamps on or off'], ['Shift', 'Sprint'], ['E (hold)', 'Use, revive, set charges'], ['C', 'Squad holds or follows'], ['R', 'Reload'], ['Esc', 'Pause']];
  show(`<div class="sheet veil"><header><h2>How to play</h2></header><main>
    <div class="squad">${squad}</div>
    <div class="tips">${tips(known(save))}</div>
    <div class="keys">${rows.map(([k, v]) => `<div><b>${k}</b><span>${v}</span></div>`).join('')}</div>
    <p style="color:var(--dust);max-width:46em">On a gamepad: sticks move and aim, right trigger fires, left trigger sprints, bumpers or B use the special, X uses things, Y toggles lamps, D-pad sideways switches marine. On a touch screen: drag on the left half to move and on the right half to aim and fire, and tap a name to switch to them.</p>
    </main><footer><button class="go" data-do="back" data-first>Back</button></footer></div>`, act);
}

export function settings(s, act) {
  const range = (id, label, min, max) => `<label for="${id}">${label}<input id="${id}" type="range" min="${min}" max="${max}" step="0.05" value="${s[id]}"></label>`;
  show(`<div class="sheet veil"><header><h2>Settings</h2></header><main><div class="form">
    ${range('volume', 'Volume', 0, 1)}${range('music', 'Music', 0, 1)}${range('bright', 'Brightness', 0.7, 2)}${range('shake', 'Screen shake', 0, 1)}
    <label for="quality">Graphics<select id="quality">${[['low', 'Low: fewest shadows, for phones'], ['medium', 'Medium'], ['high', 'High: every lamp casts shadows']].map(([v, t]) => `<option value="${v}" ${s.quality === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label for="difficulty">Difficulty<select id="difficulty">${Object.entries(DIFFICULTY).map(([v, d]) => `<option value="${v}" ${s.difficulty === v ? 'selected' : ''}>${d.name}</option>`).join('')}</select></label>
    <p style="color:var(--dust)">Graphics and difficulty change at the next checkpoint or mission.</p></div></main><footer><button class="go" data-do="back" data-first>Back</button></footer></div>`, act);
  root.querySelectorAll('input,select').forEach((e) => e.addEventListener('input', () => act.change(e.id, e.type === 'range' ? Number(e.value) : e.value)));
}
