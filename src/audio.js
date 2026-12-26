// Every sound is made here at run time; there are no audio files.
const R = Math.random;

export class Sound {
  constructor() { this.volume = 0.7; this.music = 0.6; this.ctx = null; this.tension = 0; this.last = {}; }

  // Browsers only allow sound after a click or key press.
  wake() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.out = c.createGain();
    const squash = c.createDynamicsCompressor();
    squash.threshold.value = -16; squash.ratio.value = 5; squash.attack.value = 0.004; squash.release.value = 0.16;
    this.out.connect(squash).connect(c.destination);
    this.sfx = c.createGain(); this.sfx.connect(this.out);
    this.mus = c.createGain(); this.mus.connect(this.out);
    // A short dark room.
    const len = c.sampleRate * 1.7, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (R() * 2 - 1) * (1 - i / len) ** 3.2; }
    this.room = c.createConvolver(); this.room.buffer = ir;
    const wet = c.createGain(); wet.gain.value = 0.2;
    this.room.connect(wet).connect(this.out);
    this.sfx.connect(this.room);
    const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), nd = n.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = R() * 2 - 1;
    this.noise = n;
    this.level();
    this.beds();
  }

  level() { if (!this.ctx) return; this.out.gain.value = this.volume; this.mus.gain.value = this.music; }

  #env(g, at, peak, hold, tail) { g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + 0.004); g.gain.setValueAtTime(peak, at + 0.004 + hold); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.004 + hold + tail); }

  hiss({ freq = 1200, to = freq, q = 0.8, type = 'bandpass', peak = 0.3, hold = 0, tail = 0.1, pan = 0, delay = 0, bus = this.sfx }) {
    const c = this.ctx, at = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner();
    s.buffer = this.noise; s.loop = true;
    f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, at); f.frequency.exponentialRampToValueAtTime(Math.max(30, to), at + hold + tail);
    p.pan.value = pan;
    this.#env(g, at, peak, hold, tail);
    s.connect(f).connect(g).connect(p).connect(bus);
    s.start(at, R() * 1.5); s.stop(at + hold + tail + 0.05);
  }

  tone({ freq = 220, to = freq, type = 'sine', peak = 0.2, hold = 0, tail = 0.2, pan = 0, delay = 0, bus = this.sfx, cut = 0 }) {
    const c = this.ctx, at = c.currentTime + delay, o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner();
    o.type = type; o.frequency.setValueAtTime(freq, at); o.frequency.exponentialRampToValueAtTime(Math.max(18, to), at + hold + tail);
    p.pan.value = pan;
    this.#env(g, at, peak, hold, tail);
    let head = o;
    if (cut) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; head = o.connect(f); }
    head.connect(g).connect(p).connect(bus);
    o.start(at); o.stop(at + hold + tail + 0.05);
  }

  // Skip a sound that has just played, so a swarm does not become noise.
  ready(key, gap) { const now = this.ctx.currentTime; if (now - (this.last[key] ?? -9) < gap) return false; this.last[key] = now; return true; }

  // e: sim event. ear: the leader, for distance and direction.
  on(e, ear) {
    if (!this.ctx) return;
    const dx = (e.x ?? ear.x) - ear.x, d = Math.hypot(dx, (e.y ?? ear.y) - ear.y);
    const pan = Math.max(-0.8, Math.min(0.8, dx / 16)), near = Math.max(0, 1 - d / 34) ** 1.5;
    switch (e.type) {
      case 'shot':
        if (!this.ready('shot' + (e.mine ? 'm' : e.index), 0.045)) return;
        { const k = e.mine ? 1 : 0.34 * near;
          if (e.gun === 'revolver') { // a crack, a thump and a tail
            this.hiss({ freq: 3400, to: 240, q: 0.4, peak: 0.85 * k, hold: 0.01, tail: 0.24, pan });
            this.tone({ freq: 150, to: 34, type: 'triangle', peak: 0.9 * k, tail: 0.26, pan });
          } else if (e.gun === 'minigun') { // short and dull, so a stream of them stays bearable
            this.hiss({ freq: 1700 + R() * 300, to: 380, q: 0.6, peak: 0.34 * k, tail: 0.05, pan });
            this.tone({ freq: 128 + R() * 12, to: 62, type: 'sawtooth', peak: 0.26 * k, tail: 0.05, pan, cut: 700 });
          } else {
            this.hiss({ freq: 3000 + R() * 500, to: 600, q: 0.6, peak: 0.42 * k, tail: 0.06, pan });
            this.tone({ freq: 235 + R() * 25, to: 70, type: 'triangle', peak: 0.42 * k, tail: 0.06, pan });
            if (e.mine) this.hiss({ freq: 5200, q: 1.5, peak: 0.06, tail: 0.03, delay: 0.04 });
          }
          if (e.hit === 'harrow' && e.mine) this.hiss({ freq: 900, to: 260, q: 1.4, peak: 0.16, tail: 0.06, pan, delay: 0.02 }); }
        break;
      case 'kill':
        if (!this.ready('kill', 0.05)) return;
        this.hiss({ freq: 1500, to: 180, q: 1.8, peak: 0.34 * near, tail: 0.2, pan });
        this.tone({ freq: 430 + R() * 190, to: 85, type: 'sawtooth', peak: 0.13 * near, tail: 0.24, pan, cut: 1500 });
        break;
      case 'erupt': case 'dive':
        if (!this.ready('erupt', 0.09)) return;
        this.hiss({ freq: 160, to: 620, q: 0.8, peak: 0.42 * near, tail: 0.42, pan });
        this.croak(near * 0.8, pan, 0.18);
        break;
      case 'alert': if (this.ready('alert', 0.4)) this.croak(near, pan); break;
      case 'lunge': if (this.ready('lunge', 0.12)) this.croak(near * 0.8, pan); break;
      case 'croak': if (this.ready('croak', 0.5)) this.croak(near * 0.95, pan); break;
      case 'land': if (near > 0.15 && this.ready('land', 0.05)) this.hiss({ freq: 380 + R() * 160, to: 130, q: 0.9, peak: 0.13 * near, tail: 0.05, pan }); break;
      case 'bite':
        if (!this.ready('bite', 0.08)) return;
        for (const d of [0, 0.035]) this.hiss({ freq: 3400, to: 1900, q: 3, peak: 0.26 * near, tail: 0.025, pan, delay: d });
        this.hiss({ freq: 700, to: 190, q: 1.1, peak: 0.42 * near, tail: 0.13, pan });
        this.tone({ freq: 118, to: 48, type: 'square', peak: 0.2 * near, tail: 0.12, pan, cut: 700 });
        break;
      case 'boom':
        this.hiss({ freq: 900, to: 45, q: 0.4, type: 'lowpass', peak: 1.1 * near + 0.1, hold: 0.03, tail: 1.15, pan });
        this.tone({ freq: 92, to: 24, peak: 0.95 * near + 0.1, tail: 0.85, pan });
        break;
      case 'collapse': this.hiss({ freq: 320, to: 50, type: 'lowpass', peak: 0.9, hold: 0.4, tail: 2 }); break;
      case 'sweep': this.hiss({ freq: 2200, to: 40, type: 'lowpass', peak: 1.3, hold: 0.3, tail: 3.6 }); this.tone({ freq: 70, to: 20, peak: 1, hold: 0.4, tail: 3 }); break;
      case 'flare': this.hiss({ freq: 3600, to: 2300, q: 0.9, peak: 0.24 * near, hold: 0.5, tail: 1.6, pan }); break;
      case 'throw': this.hiss({ freq: 600, to: 1700, q: 1.2, peak: 0.12, tail: 0.18 }); break;
      case 'shove': this.hiss({ freq: 380, to: 120, q: 0.7, peak: 0.55, tail: 0.17 }); break;
      case 'slash': {
        const k = e.mine ? 1 : 0.4 * near;
        this.hiss({ freq: 1500, to: 5200, q: 2.2, peak: 0.3 * k, tail: 0.13, pan });
        if (e.hits) { this.hiss({ freq: 2600, to: 420, q: 1.3, peak: 0.42 * k, tail: 0.1, pan, delay: 0.05 }); this.tone({ freq: 2350, to: 2100, type: 'triangle', peak: 0.06 * k, tail: 0.35, pan, delay: 0.05 }); }
        break;
      }
      case 'spin': { const k = e.index === ear.index ? 1 : 0.4 * near; this.tone({ freq: 60, to: 330, type: 'sawtooth', peak: 0.13 * k, hold: 0.3, tail: 0.3, pan, cut: 1100 }); break; }
      case 'brace': if (e.index === ear.index) { this.click(0, e.on ? 620 : 900); this.click(0.09, e.on ? 420 : 1300); if (e.on) this.tone({ freq: 95, to: 48, peak: 0.3, tail: 0.14 }); } break;
      case 'made': this.click(0, 1700); this.click(0.08, 2300); break;
      case 'wave': this.hiss({ freq: 90, to: 260, type: 'lowpass', peak: 0.6, hold: 0.9, tail: 1.3 }); this.tone({ freq: 58, to: 41, type: 'sawtooth', peak: 0.2, hold: 0.8, tail: 1.2, cut: 260 }); break;
      case 'reload': if (e.index === ear.index) {
        // The clicks fill the time each weapon takes.
        if (e.gun === 'revolver') { this.click(0, 1300); for (let i = 0; i < 6; i++) this.click(0.35 + i * 0.2, 1500 + i * 60); this.click(1.78, 900); }
        else if (e.gun === 'minigun') { this.click(0, 700); for (let i = 0; i < 14; i++) this.click(0.6 + i * 0.13, 1000 + (i % 2) * 260); this.click(2.75, 620); this.click(2.9, 480); }
        else { this.click(0, 1500); this.click(0.5, 950); this.click(1.18, 1900); this.click(1.28, 1200); }
      } break;
      case 'empty': this.click(0, 700); break;
      case 'lamps': this.click(0, e.on ? 2300 : 1100); this.tone({ freq: e.on ? 900 : 500, to: e.on ? 1100 : 300, peak: 0.04, tail: 0.08 }); break;
      case 'hold': case 'lead': this.tone({ freq: 640, peak: 0.07, tail: 0.06 }); this.tone({ freq: e.on === false ? 520 : 860, peak: 0.07, tail: 0.09, delay: 0.07 }); break;
      case 'pickup': [523, 784, 1047].forEach((f, i) => this.tone({ freq: f, type: 'triangle', peak: 0.1, tail: 0.16, delay: i * 0.055 })); break;
      case 'windup': if (e.on === 'marine' || near > 0.5) { this.tone({ freq: 260, to: 1700, type: 'sawtooth', peak: 0.15 * near + 0.02, hold: 0.22, tail: 0.24, pan, cut: 3200 }); } break;
      case 'warn': [620, 465, 620].forEach((f, i) => this.tone({ freq: f, to: f * 0.98, type: 'square', peak: 0.1, hold: 0.07, tail: 0.06, delay: i * 0.15, pan, cut: 1500 })); break;
      case 'provoked': [196, 185, 131].forEach((f, i) => this.tone({ freq: f, to: f * 0.7, type: 'sawtooth', peak: 0.22, hold: 0.12, tail: 0.5, delay: i * 0.13, pan, cut: 900 })); break;
      case 'calmed': [330, 440].forEach((f, i) => this.tone({ freq: f, type: 'triangle', peak: 0.09, hold: 0.1, tail: 0.6, delay: i * 0.16 })); break;
      case 'strike': this.hiss({ freq: 7600, to: 1100, q: 3, peak: 0.55 * near, tail: 0.28, pan }); this.tone({ freq: 2100, to: 320, peak: 0.2 * near, tail: 0.35, pan }); break;
      case 'spark': if (this.ready('spark', 0.06)) this.tone({ freq: 1900 + R() * 900, to: 1300, type: 'triangle', peak: 0.12 * near, tail: 0.16, pan }); break;
      case 'cloak': this.tone({ freq: 1500, to: 190, peak: 0.12 * near, tail: 0.75, pan }); break;
      case 'gleanerDie': [1240, 1660, 2210, 2930].forEach((f, i) => this.tone({ freq: f, to: f * 0.55, type: 'triangle', peak: 0.14 * near + 0.03, tail: 1.2, delay: i * 0.05, pan })); break;
      case 'down': this.tone({ freq: 330, to: 110, type: 'square', peak: 0.16, tail: 0.6, cut: 1100 }); this.tone({ freq: 880, peak: 0.09, hold: 0.1, tail: 0.1, delay: 0.5 }); this.tone({ freq: 880, peak: 0.09, hold: 0.1, tail: 0.1, delay: 0.8 }); break;
      case 'revived': [392, 587].forEach((f, i) => this.tone({ freq: f, type: 'triangle', peak: 0.15, tail: 0.25, delay: i * 0.1 })); break;
      case 'power': if (e.on) { this.tone({ freq: 48, to: 118, type: 'sawtooth', peak: 0.32, hold: 0.7, tail: 1.1, cut: 600 }); this.hiss({ freq: 4200, q: 4, peak: 0.12, tail: 0.3, delay: 0.7 }); } break;
      case 'beacon': this.tone({ freq: 55, to: 220, type: 'sawtooth', peak: 0.5, hold: 1.2, tail: 2, cut: 900 }); break;
      case 'knock': [0, 0.34, 0.68].forEach((delay, i) => { this.tone({ freq: 128 - i * 5, to: 58, peak: 0.5 * e.k * near, tail: 0.16, pan, delay }); this.hiss({ freq: 520, to: 160, q: 1.4, peak: 0.3 * e.k * near, tail: 0.07, pan, delay }); }); break;
      case 'choice': // the motor takes the load, runs, and stops against the frame
        this.hiss({ freq: 900, to: 300, q: 2, peak: 0.4, tail: 0.25 });
        this.tone({ freq: 46, to: 74, type: 'sawtooth', peak: 0.3, hold: 4.2, tail: 0.6, cut: 420, delay: 0.3 });
        this.hiss({ freq: 240, to: 190, type: 'lowpass', peak: 0.4, hold: 3.9, tail: 0.5, delay: 1 });
        this.tone({ freq: 150, to: 52, type: 'square', peak: 0.24, tail: 0.5, cut: 700, delay: 5.1 });
        break;
      case 'gate': this.hiss({ freq: 210, to: 90, type: 'lowpass', peak: 0.8, hold: 2.4, tail: 1.8 }); this.tone({ freq: 62, to: 44, type: 'sawtooth', peak: 0.3, hold: 2.2, tail: 1.6, cut: 300 }); break;
      case 'used': this.tone({ freq: 740, type: 'triangle', peak: 0.12, tail: 0.1 }); this.tone({ freq: 1110, type: 'triangle', peak: 0.12, tail: 0.2, delay: 0.1 }); break;
      case 'stage': this.tone({ freq: 294, type: 'triangle', peak: 0.1, tail: 0.3 }); this.tone({ freq: 440, type: 'triangle', peak: 0.1, tail: 0.5, delay: 0.16 }); break;
      case 'truce': [220, 277, 330, 440].forEach((f, i) => this.tone({ freq: f, peak: 0.12, hold: 1, tail: 2.6, delay: i * 0.22 })); break;
      case 'radio': this.hiss({ freq: 2300, q: 2.2, peak: 0.1, hold: 0.03, tail: 0.07 }); this.tone({ freq: e.who === 'gleaner' ? 140 : 1250, peak: 0.05, hold: 0.03, tail: 0.05, delay: 0.08 }); break;
    }
  }

  click(delay, freq) { this.hiss({ freq, q: 5, peak: 0.3, tail: 0.035, delay }); }

  // A small throat, rattling: quick low pulses that swell and rise.
  croak(k, pan, delay = 0) {
    if (k < 0.03) return;
    const base = 120 + R() * 90, n = 6 + Math.floor(R() * 5), gap = 0.022 + R() * 0.01;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1), peak = k * (0.06 + 0.1 * Math.sin(Math.PI * (0.2 + u * 0.7)));
      this.tone({ freq: base * (1 + u * 0.35), to: base * 0.85, type: 'sawtooth', peak, tail: 0.026, pan, delay: delay + i * gap, cut: 850 + u * 700 });
    }
  }

  ui(kind = 'tap') { if (!this.ctx) return; kind === 'go' ? [330, 495].forEach((f, i) => this.tone({ freq: f, type: 'triangle', peak: 0.14, tail: 0.25, delay: i * 0.08 })) : this.tone({ freq: 620, type: 'triangle', peak: 0.07, tail: 0.05 }); }

  // Wind, a low drone, and the hiss that means a gleaner is near.
  beds() {
    const c = this.ctx;
    const loop = (freq, q, type, gain, bus) => { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain; s.connect(f).connect(g).connect(bus); s.start(); return { f, g }; };
    this.windBed = loop(330, 1.6, 'bandpass', 0.05, this.sfx);
    this.static = loop(3100, 0.7, 'bandpass', 0, this.sfx);
    this.drone = [36.7, 55, 73.6].map((f, i) => { const o = c.createOscillator(), g = c.createGain(), l = c.createBiquadFilter(); o.type = i === 2 ? 'triangle' : 'sawtooth'; o.frequency.value = f; l.type = 'lowpass'; l.frequency.value = 170; g.gain.value = 0.1; o.connect(l).connect(g).connect(this.mus); o.start(); return { o, g, l }; });
    this.beat = 0;
    this.nextBeat = c.currentTime + 0.4;
  }

  // Called every frame. tension 0..1 brings the drums in; ghost 0..1 the static.
  update(dt, { tension = 0, ghost = 0, calm = false }) {
    if (!this.ctx) return;
    const c = this.ctx, now = c.currentTime;
    this.tension += (tension - this.tension) * Math.min(1, dt * (tension > this.tension ? 1.6 : 0.35));
    const k = this.tension;
    this.windBed.g.gain.value = 0.045 + Math.sin(now * 0.31) * 0.02;
    this.windBed.f.frequency.value = 340 + Math.sin(now * 0.23) * 130;
    this.static.g.gain.value = ghost * ghost * (0.09 + (Math.sin(now * 23) > 0.4 ? 0.07 : 0));
    this.drone.forEach((d, i) => { d.l.frequency.value = 130 + k * 430 + Math.sin(now * 0.2 + i) * 40; d.g.gain.value = 0.085 + k * 0.05; d.o.detune.value = Math.sin(now * 0.13 + i * 2) * 9 + ghost * 45 * Math.sin(now * 5); });
    if (now < this.nextBeat - 0.12) return;
    const step = this.beat++ % 32, at = Math.max(0, this.nextBeat - now), S = 0.158;
    this.nextBeat = Math.max(now, this.nextBeat) + S;
    const m = this.mus, root = [36.7, 36.7, 43.65, 34.65][Math.floor((this.beat % 128) / 32)];
    if (k > 0.16) {
      if (step % 8 === 0) this.tone({ freq: 105, to: 36, peak: 0.55 * k, tail: 0.24, delay: at, bus: m });
      if (k > 0.35 && [3, 6, 11, 14, 19, 22, 27, 30].includes(step)) this.tone({ freq: root * 2, to: root * 1.96, type: 'sawtooth', peak: 0.24 * k, tail: 0.17, delay: at, bus: m, cut: 260 + k * 620 });
      if (k > 0.5 && step % 8 === 4) this.hiss({ freq: 1500, to: 600, q: 0.7, peak: 0.24 * k, tail: 0.15, delay: at, bus: m });
      if (k > 0.65 && step % 2 === 1) this.hiss({ freq: 7600, q: 2, peak: 0.07 * k, tail: 0.035, delay: at, bus: m });
    }
    // Sparse bell line, in D minor, when nothing is happening.
    if ((k < 0.25 || calm) && step % 8 === 0 && R() < 0.42) { const f = [146.8, 174.6, 220, 233.1, 293.7, 349.2][Math.floor(R() * 6)]; this.tone({ freq: f, peak: 0.075, tail: 2.6, delay: at, bus: m }); this.tone({ freq: f * 2.01, peak: 0.022, tail: 1.5, delay: at, bus: m }); }
  }
}
