// The in-mission overlay. Builds once, then only touches what changed.
import { CAST } from '../sim/cast.js';
import { WEAPONS } from '../sim/sim.js';
import { portrait } from './portraits.js';

const SKILL = { flare: 'Flares', bomb: 'Bombs', brace: 'Brace', shove: 'Shove' }, SHORT = { smg: 'SMG', revolver: 'Revolver', minigun: 'Minigun', sword: 'Sword' };
const TOUCH = { flare: 'Flare', bomb: 'Bomb', brace: 'Brace', shove: 'Shove' };
const el = (cls, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
const set = (node, text) => { if (node.textContent !== text) node.textContent = text; };
const width = (node, k) => { const w = `${Math.round(Math.max(0, Math.min(1, k)) * 100)}%`; if (node.style.width !== w) node.style.width = w; };

export class Hud {
  constructor(root) {
    this.root = root;
    root.innerHTML = '';
    const add = (e) => root.appendChild(e);
    this.goal = add(el('goal', '<p></p><span></span>'));
    this.meter = add(el('meter', '<span></span><div><i></i></div>'));
    this.team = add(el('team'));
    this.kit = add(el('kit', '<div class="ammo"><b></b><small></small></div><div class="stam"><i></i></div><div class="row skill"><span></span><b></b></div><div class="row"><span></span><span></span></div>'));
    this.radio = add(el('radio', '<div></div><div><b></b><p></p></div>'));
    this.ask = add(el('ask', '<span><kbd>E</kbd><em style="font-style:normal"></em></span><div><i></i></div>'));
    this.cross = add(el('', '<svg viewBox="-22 -22 44 44" fill="none" stroke="#ffd9a0" stroke-width="2"><g><path d="M0-9v-7M0 9v7M-9 0h-7M9 0h7"/></g><circle r="1.600" fill="#ffd9a0" stroke="none"/><circle class="load" r="17" stroke-width="3" pathLength="100" stroke-dasharray="0 100" transform="rotate(-90)"/></svg>'));
    this.cross.id = 'cross';
    this.marks = [];
    this.lines = [];
    this.radio.hidden = this.ask.hidden = this.meter.hidden = true;
    this.until = 0;
  }

  begin(sim) {
    this.lines = [];
    this.until = 0;
    this.radio.hidden = true;
    this.team.innerHTML = '';
    this.mates = sim.marines.map((m, i) => {
      const e = el('mate', `${portrait(m.who.id)}<div><div class="n"><span><i>${i + 1}</i>${m.who.name}</span><span></span></div><div class="bar"><i></i></div></div>`);
      e.style.setProperty('--c', '#' + m.who.color.toString(16).padStart(6, '0'));
      this.team.appendChild(e);
      return { e, note: e.querySelectorAll('.n span')[1], bar: e.querySelector('.bar i') };
    });
  }

  shout(text) { this.root.querySelector('.shout')?.remove(); const e = el('shout'); e.textContent = text; this.root.appendChild(e); setTimeout(() => e.remove(), 3100); }

  say(who, text) { this.lines.push({ who, text }); if (this.lines.length > 5) this.lines.shift(); }

  update(now, sim, engine, pointer) {
    const lead = sim.leader, stage = sim.mission.stages[sim.stage];
    set(this.goal.children[0], stage.goal);
    const wave = sim.press?.wave ?? 0;
    set(this.goal.children[1], stage.hint ? (pointer.touch ? 'Tap a name to switch marine' : 'Press 1 to 4 to switch marine')
      : stage.escape ? (wave ? `Wave ${wave}. Stay for salvage, or go` : 'Leave whenever you like') : stage.note ?? (wave ? `Wave ${wave}` : ''));
    this.meter.hidden = !sim.meter;
    if (sim.meter) { set(this.meter.children[0], sim.meter.label); width(this.meter.querySelector('i'), sim.meter.value); this.meter.classList.toggle('bad', !!sim.meter.bad); }

    sim.marines.forEach((m, i) => {
      const v = this.mates[i];
      const cls = `mate${i === sim.lead ? ' lead' : ''}${m.state === 'up' ? '' : ' ' + m.state}`;
      if (v.e.className !== cls) v.e.className = cls;
      set(v.note, m.state === 'down' ? `${Math.ceil(m.bleed)} s` : m.state === 'out' ? 'Out' : m.reload > 0 ? 'Reloading' : m.who.skill === 'bomb' ? `Bombs ${sim.nades}` : m.who.skill === 'flare' ? `Flares ${sim.flareCount}` : m.braced ? 'Braced' : SHORT[m.who.weapon]);
      width(v.bar, m.state === 'down' ? m.bleed / 32 : m.hp / m.max);
    });

    const [ammo, stam, row1, row2] = this.kit.children, { weapon, skill } = lead.who, blade = weapon === 'sword';
    set(ammo.children[0], blade ? 'Sword' : String(lead.ammo));
    set(ammo.children[1], blade ? '' : ` / ${sim.magazine()} ${SHORT[weapon]}`);
    ammo.classList.toggle('blade', blade);
    ammo.classList.toggle('low', !blade && lead.ammo <= sim.magazine() * 0.2);
    width(stam.children[0], lead.stamina);
    const count = skill === 'bomb' ? sim.nades : skill === 'flare' ? sim.flareCount : null;
    set(row1.children[0], SKILL[skill]);
    set(row1.children[1], count != null ? String(count) : skill === 'brace' ? (lead.braced ? 'on' : 'off') : lead.shove > 0 ? 'wait' : 'ready');
    row1.classList.toggle('off', count === 0 || (skill === 'shove' && lead.shove > 0));
    const pad = document.getElementById('skillbtn');
    if (pad) set(pad, TOUCH[skill]);
    set(row2.children[0], sim.lampsOn ? 'Lamps on' : 'Lamps off');
    set(row2.children[1], sim.holding ? 'Squad holding' : 'Squad following');
    row2.children[0].className = sim.lampsOn ? '' : 'off';

    // Radio, one line at a time.
    if (now > this.until) {
      const l = this.lines.shift();
      if (l) {
        this.until = now + 1.7 + l.text.length * 0.052;
        this.radio.children[0].innerHTML = portrait(l.who);
        set(this.radio.children[1].children[0], CAST[l.who].name);
        set(this.radio.children[1].children[1], l.text);
        this.radio.className = `radio ${l.who}`;
        this.radio.hidden = false;
        this.onLine?.(l);
      } else if (!this.radio.hidden) this.radio.hidden = true;
    }

    const p = sim.prompt;
    this.ask.hidden = !p;
    if (p) {
      const s = engine.toScreen(p.x, p.y, 2.5);
      this.ask.style.left = `${s.x}px`; this.ask.style.top = `${Math.max(90, s.y)}px`;
      set(this.ask.querySelector('em'), pointer.touch ? `${p.label}: hold Use` : `${p.label} (hold)`);
      this.ask.querySelector('kbd').hidden = pointer.touch;
      set(this.ask.querySelector('kbd'), pointer.pad ? 'X' : 'E');
      width(this.ask.querySelector('i'), p.value);
    }

    this.cross.hidden = pointer.touch;
    if (!pointer.touch) {
      this.cross.style.transform = `translate(${pointer.x}px, ${pointer.y}px)`;
      this.cross.querySelector('g').setAttribute('transform', `scale(${(1 + lead.heat * 0.45).toFixed(2)})`);
      this.cross.querySelector('.load').setAttribute('stroke-dasharray', `${lead.reload > 0 ? Math.round((1 - lead.reload / WEAPONS[weapon].reload) * 100) : lead.spin > 0 && lead.spin < 1 ? Math.round(lead.spin * 100) : 0} 100`);
    }
    this.markers(sim, engine, lead, pointer.touch ? 88 : 58);
  }

  // Where the panels are, measured now and then. Arrows at the edge keep off them.
  panels() {
    const now = performance.now();
    if (!this.rects || now - this.rectsAt > 700) {
      this.rectsAt = now;
      this.rects = [this.goal, this.kit, ...document.querySelectorAll('.team, #touch .pads')].map((e) => e.getBoundingClientRect()).filter((r) => r.width);
    }
    return this.rects;
  }

  markers(sim, engine, lead, pad) {
    // A mark with a name is something the player may do, not must.
    const spots = sim.marks().slice(0, 6).map(([x, y, extra]) => ({ x, y, extra }));
    for (const m of sim.marines) if (m.state === 'down' && m !== lead) spots.push({ x: m.x, y: m.y, help: true });
    while (this.marks.length < spots.length) { const e = el('mark', '<svg viewBox="-17 -17 34 34"><path/></svg><span></span>'); this.root.appendChild(e); this.marks.push(e); }
    this.marks.forEach((e, i) => {
      const s = spots[i];
      e.hidden = !s;
      if (!s) return;
      const at = engine.toScreen(s.x, s.y, 0.4), d = Math.hypot(s.x - lead.x, s.y - lead.y);
      const inside = at.x > pad && at.x < engine.w - pad && at.y > pad && at.y < engine.h - pad;
      if (d < 2) { e.hidden = true; return; }
      let { x, y } = at, turn = 0;
      if (!inside) {
        const cx = engine.w / 2, cy = engine.h / 2, dx = s.x - lead.x, dy = (s.y - lead.y) * 0.85, k = Math.min((cx - pad) / Math.abs(dx || 1e-6), (cy - pad) / Math.abs(dy || 1e-6));
        x = cx + dx * k; y = cy + dy * k; turn = (Math.atan2(dy, dx) * 180) / Math.PI;
        for (const r of this.panels()) {
          const [l, t, right, b] = [r.left - 34, r.top - 48, r.right + 34, r.bottom + 24]; // room for the arrow and its label
          if (x <= l || x >= right || y <= t || y >= b) continue;
          // Out by the shortest way that stays on the screen.
          const ways = [[l, y], [right, y], [x, t], [x, b]].filter(([u, v]) => u > 20 && u < engine.w - 20 && v > 20 && v < engine.h - 40);
          [x, y] = ways.sort((p, q) => Math.abs(p[0] - x) + Math.abs(p[1] - y) - Math.abs(q[0] - x) - Math.abs(q[1] - y))[0] ?? [x, y];
        }
      }
      e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      const path = e.querySelector('path');
      path.setAttribute('d', inside ? 'M0-12 11 0 0 12-11 0zM0-5 5 0 0 5-5 0z' : 'M14 0-8-11-3 0-8 11z');
      path.setAttribute('fill', s.help ? '#ff5b3a' : s.extra ? '#9d8f86' : '#ffd9a0');
      path.setAttribute('fill-rule', 'evenodd');
      path.setAttribute('transform', `rotate(${turn.toFixed(0)})`);
      set(e.querySelector('span'), s.help ? 'Revive' : s.extra ?? `${Math.round(d)} m`);
    });
  }
}
