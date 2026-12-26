// Mouse and keyboard, gamepad and touch, all boiled down to one input object.
import { blankInput } from '../sim/sim.js';

const KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyE: 'use' };
const TAPS = { Space: 'skill', KeyQ: 'skill', KeyG: 'skill', KeyF: 'lamps', KeyC: 'hold', KeyR: 'reload', Tab: 'next' };

export class Input {
  constructor(canvas, touchRoot) {
    this.state = blankInput();
    this.held = {};
    this.pointer = { x: innerWidth / 2, y: innerHeight / 2, touch: false, pad: false };
    this.active = false;
    this.onPause = () => {};
    this.touchRoot = touchRoot;
    this.sticks = {};
    this.padWas = [];

    addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); this.onPause(); return; }
      if (KEYS[e.code]) { this.held[KEYS[e.code]] = true; e.preventDefault(); }
      if (TAPS[e.code]) { if (!e.repeat) this.state[TAPS[e.code]] = true; e.preventDefault(); }
      if (/^Digit[1-4]$/.test(e.code)) this.state.swap = Number(e.code[5]) - 1;
      this.mode('keys');
    });
    addEventListener('keyup', (e) => { if (KEYS[e.code]) this.held[KEYS[e.code]] = false; });
    addEventListener('blur', () => { this.release(); if (this.active) this.onPause(); });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { this.pointer.x = e.clientX; this.pointer.y = e.clientY; if (e.movementX || e.movementY) this.mode('keys'); } });
    // Any touch, menus included, brings the touch controls up before play starts.
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.mode('touch'); }, true);
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      this.pointer.x = e.clientX; this.pointer.y = e.clientY;
      if (e.button === 0) this.held.fire = true;
      if (e.button === 2) this.state.skill = true;
      if (e.button === 1) { this.state.next = true; e.preventDefault(); }
    });
    addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse' && e.button === 0) this.held.fire = false; });
    this.buildTouch();
  }

  mode(kind) {
    const touch = kind === 'touch', pad = kind === 'pad';
    if (this.pointer.touch === touch && this.pointer.pad === pad) return;
    this.pointer.touch = touch; this.pointer.pad = pad;
    this.show();
  }

  show() {
    this.touchRoot.hidden = !(this.active && this.pointer.touch);
    document.body.classList.toggle('touching', this.pointer.touch);
  }

  setActive(on) { this.active = on; if (!on) this.release(); this.show(); }
  release() { this.held = {}; this.sticks = {}; this.touchRoot.querySelectorAll('.stick').forEach((s) => s.remove()); this.state = blankInput(); this.touchUse = false; }

  buildTouch() {
    const root = this.touchRoot;
    root.innerHTML = `<div class="pads"><button data-tap="skill" id="skillbtn">Flare</button><button data-hold="use">Use</button></div>
      <div class="pads left"><button data-tap="lamps">Lamps</button><button data-tap="hold">Hold</button></div><button id="pausebtn" aria-label="Pause">II</button>`;
    root.querySelector('#pausebtn').addEventListener('click', () => this.onPause());
    root.querySelectorAll('[data-tap]').forEach((b) => b.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.state[b.dataset.tap] = true; }));
    root.querySelectorAll('[data-hold]').forEach((b) => {
      b.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.touchUse = true; });
      for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => { this.touchUse = false; });
    });
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    root.addEventListener('pointerdown', (e) => {
      if (e.target !== root) return;
      // The names on the left are buttons too: tap one to become them.
      const pick = [...document.querySelectorAll('.mate')].findIndex((m) => { const r = m.getBoundingClientRect(); return e.clientX >= r.left - 6 && e.clientX <= r.right + 6 && e.clientY >= r.top - 2 && e.clientY <= r.bottom + 2; });
      if (pick >= 0) { this.state.swap = pick; return; }
      const side = e.clientX < innerWidth / 2 ? 'move' : 'aim';
      if (this.sticks[side]) return;
      const node = document.createElement('div');
      node.className = 'stick'; node.innerHTML = '<i></i>';
      node.style.left = `${e.clientX}px`; node.style.top = `${e.clientY}px`;
      root.appendChild(node);
      this.sticks[side] = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, node };
      try { root.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer */ }
    });
    root.addEventListener('pointermove', (e) => {
      const s = Object.values(this.sticks).find((k) => k.id === e.pointerId);
      if (!s) return;
      const dx = e.clientX - s.x, dy = e.clientY - s.y, l = Math.hypot(dx, dy) || 1, c = Math.min(1, l / 48);
      s.dx = (dx / l) * c; s.dy = (dy / l) * c;
      s.node.firstChild.style.transform = `translate(${s.dx * 46}px, ${s.dy * 46}px)`;
    });
    const end = (e) => { for (const [k, s] of Object.entries(this.sticks)) if (s.id === e.pointerId) { s.node.remove(); delete this.sticks[k]; } };
    root.addEventListener('pointerup', end);
    root.addEventListener('pointercancel', end);
  }

  // Fill `state` for this frame. Returns it.
  read(engine, sim) {
    const s = this.state, h = this.held, lead = sim.leader;
    s.mx = (h.right ? 1 : 0) - (h.left ? 1 : 0);
    s.my = (h.down ? 1 : 0) - (h.up ? 1 : 0);
    s.fire = !!h.fire;
    s.sprint = !!h.sprint;
    s.use = !!h.use;
    this.readPad(s, sim, engine);
    if (this.pointer.touch) {
      const { move, aim } = this.sticks;
      s.mx = move?.dx ?? 0; s.my = move?.dy ?? 0;
      s.use = this.touchUse;
      s.aim = null;
      if (aim && Math.hypot(aim.dx, aim.dy) > 0.25) { this.aimAt(s, lead, aim.dx, aim.dy, engine); s.fire = Math.hypot(aim.dx, aim.dy) > 0.6; }
      // Pushing the left stick to its edge, with no aim, is a run.
      s.sprint = !aim && !!move && Math.hypot(move.dx, move.dy) > 0.97;
    } else if (!this.pointer.pad) s.aim = engine.toWorld(this.pointer.x, this.pointer.y);
    return s;
  }

  aimAt(s, lead, dx, dy, engine) {
    const reach = 5 + Math.hypot(dx, dy) * 5, l = Math.hypot(dx, dy) || 1;
    s.aim = { x: lead.x + (dx / l) * reach, y: lead.y + (dy / l) * reach };
    const at = engine.toScreen(s.aim.x, s.aim.y, 0.9);
    this.pointer.x = at.x; this.pointer.y = at.y;
  }

  readPad(s, sim, engine) {
    const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected);
    if (!pad) return;
    const ax = pad.axes.map((v) => (Math.abs(v) < 0.18 ? 0 : v)), on = (i) => !!pad.buttons[i]?.pressed, hit = (i) => on(i) && !this.padWas[i];
    if (ax.some(Boolean) || pad.buttons.some((b) => b.pressed)) this.mode('pad');
    if (this.pointer.pad) {
      s.mx = ax[0] ?? 0; s.my = ax[1] ?? 0;
      s.aim = null;
      if (Math.hypot(ax[2] ?? 0, ax[3] ?? 0) > 0.25) this.aimAt(s, sim.leader, ax[2], ax[3], engine);
      else { const at = engine.toScreen(sim.leader.x + Math.cos(sim.leader.a) * 7, sim.leader.y + Math.sin(sim.leader.a) * 7, 0.9); this.pointer.x = at.x; this.pointer.y = at.y; }
      s.fire = on(7); s.sprint = on(6) || on(10); s.use = on(2);
      if (hit(5) || hit(4) || hit(1) || hit(11)) s.skill = true;
      if (hit(3)) s.lamps = true;
      if (hit(0)) s.reload = true;
      if (hit(12)) s.hold = true;
      if (hit(15) || hit(14)) s.next = true;
      if (hit(9)) this.onPause();
    }
    this.padWas = pad.buttons.map((b) => b.pressed);
  }
}
