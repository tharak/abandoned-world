// The level grid. One cell is one metre. `cells` drives movement, sight and
// shots; `items`, `paint` and `lamps` tell the view what to draw there.
import { makeRng } from './rng.js';

export const OPEN = 0; // walkable
export const LOW = 1; // stops feet, not bullets or sight (crates, fences)
export const HIGH = 2; // stops everything (walls, silos, rock)

export class GameMap {
  constructor(w, h, seed = 7) {
    this.w = w;
    this.h = h;
    this.cells = new Uint8Array(w * h);
    this.items = [];
    this.paint = [];
    this.lamps = [];
    this.gates = {};
    this.rng = makeRng(seed);
  }

  at(x, y) {
    const cx = Math.floor(x), cy = Math.floor(y);
    if (cx < 0 || cy < 0 || cx >= this.w || cy >= this.h) return HIGH;
    return this.cells[cy * this.w + cx];
  }

  fill(x, y, w, h, kind) {
    for (let j = Math.max(0, y); j < Math.min(this.h, y + h); j++)
      for (let i = Math.max(0, x); i < Math.min(this.w, x + w); i++)
        this.cells[j * this.w + i] = kind;
  }

  disc(x, y, r, kind) {
    for (let j = Math.floor(y - r); j <= y + r; j++)
      for (let i = Math.floor(x - r); i <= x + r; i++) {
        if (i < 0 || j < 0 || i >= this.w || j >= this.h) continue;
        if (Math.hypot(i + 0.5 - x, j + 0.5 - y) <= r) this.cells[j * this.w + i] = kind;
      }
  }

  free(x, y, r = 0) {
    for (let j = Math.floor(y - r); j <= Math.floor(y + r); j++)
      for (let i = Math.floor(x - r); i <= Math.floor(x + r); i++)
        if (this.at(i, j) !== OPEN) return false;
    return true;
  }

  // --- ground paint (no collision) ---
  road(x, y, w, h) { this.paint.push({ t: 'road', x, y, w, h }); return this; }
  slab(x, y, w, h) { this.paint.push({ t: 'slab', x, y, w, h }); return this; }
  churn(x, y, r) { this.paint.push({ t: 'churn', x, y, r }); return this; }
  field(x, y, w, h, { crops = 0.5, dir = 'h' } = {}) {
    this.paint.push({ t: 'furrow', x, y, w, h, dir });
    if (crops > 0) this.items.push({ t: 'crops', x, y, w, h, dir, density: crops });
    return this;
  }

  // --- solid things ---
  house(x, y, w, h, o = {}) {
    this.fill(x, y, w, h, HIGH);
    this.items.push({ t: 'house', x, y, w, h, tall: o.tall ?? 3.4, tint: o.tint ?? 0, lit: o.lit ?? false });
    return this;
  }

  // An open-topped building you can walk into. doors: [side, offset, width]
  room(x, y, w, h, doors = [], o = {}) {
    this.slab(x, y, w, h);
    const runs = {
      n: this.#cut(w, doors, 'n'), s: this.#cut(w, doors, 's'),
      w: this.#cut(h, doors, 'w'), e: this.#cut(h, doors, 'e'),
    };
    for (const [a, len] of runs.n) this.wall(x + a, y, len, 1, o);
    for (const [a, len] of runs.s) this.wall(x + a, y + h - 1, len, 1, o);
    for (const [a, len] of runs.w) this.wall(x, y + a, 1, len, o);
    for (const [a, len] of runs.e) this.wall(x + w - 1, y + a, 1, len, o);
    return this;
  }

  #cut(len, doors, side) {
    const holes = doors.filter((d) => d[0] === side).sort((a, b) => a[1] - b[1]);
    const runs = [];
    let from = 0;
    for (const [, at, width] of holes) {
      if (at > from) runs.push([from, at - from]);
      from = at + width;
    }
    if (from < len) runs.push([from, len - from]);
    return runs;
  }

  wall(x, y, w, h, o = {}) {
    this.fill(x, y, w, h, HIGH);
    this.items.push({ t: 'wall', x, y, w, h, tall: o.tall ?? 2.6, tint: o.tint ?? 0 });
    return this;
  }

  box(x, y, w, h, o = {}) {
    this.fill(x, y, w, h, HIGH);
    this.items.push({ t: 'container', x, y, w, h, tint: o.tint ?? this.rng.int(0, 3) });
    return this;
  }

  crate(x, y, n = 1) {
    this.fill(x, y, 1, 1, LOW);
    this.items.push({ t: 'crate', x, y, w: 1, h: 1, n, turn: this.rng.range(-0.3, 0.3) });
    return this;
  }

  bags(x, y, w, h) {
    this.fill(x, y, w, h, LOW);
    this.items.push({ t: 'bags', x, y, w, h });
    return this;
  }

  fence(x, y, len, dir = 'h') {
    const w = dir === 'h' ? len : 1, h = dir === 'h' ? 1 : len;
    this.fill(x, y, w, h, LOW);
    this.items.push({ t: 'fence', x, y, w, h, dir });
    return this;
  }

  silo(x, y, r, o = {}) {
    this.disc(x, y, r, HIGH);
    this.items.push({ t: 'silo', x, y, r, tall: o.tall ?? 6 });
    return this;
  }

  rock(x, y, r) {
    this.disc(x, y, r, HIGH);
    this.items.push({ t: 'rock', x, y, r, turn: this.rng.range(0, 6.28), squash: this.rng.range(0.6, 1) });
    return this;
  }

  tree(x, y) {
    this.fill(x, y, 1, 1, LOW);
    this.items.push({ t: 'tree', x: x + 0.5, y: y + 0.5, turn: this.rng.range(0, 6.28), size: this.rng.range(0.8, 1.3) });
    return this;
  }

  truck(x, y, dir = 'h') {
    const w = dir === 'h' ? 5 : 2, h = dir === 'h' ? 2 : 5;
    this.fill(x, y, w, h, HIGH);
    this.items.push({ t: 'truck', x, y, w, h, dir });
    return this;
  }

  // Scenery with a footprint: 'lander', 'generator', 'console', 'mast', 'beacon'...
  prop(t, x, y, w, h, o = {}) {
    this.fill(x, y, w, h, o.kind ?? HIGH);
    this.items.push({ t, x, y, w, h, ...o });
    return this;
  }

  // Floodlight. `group` lets a mission switch a set on or off.
  pole(x, y, o = {}) {
    this.fill(x, y, 1, 1, LOW);
    const lamp = { x: x + 0.5, y: y + 0.5, on: o.on ?? true, group: o.group ?? '', color: o.color ?? 0xffd9a0, flicker: o.flicker ?? false };
    this.lamps.push(lamp);
    this.items.push({ t: 'pole', x: x + 0.5, y: y + 0.5, lamp });
    return this;
  }

  gate(id, x, y, w, h) {
    this.fill(x, y, w, h, HIGH);
    this.gates[id] = { id, x, y, w, h, open: false };
    this.items.push({ t: 'gate', x, y, w, h, gate: this.gates[id] });
    return this;
  }

  openGate(id) {
    const g = this.gates[id];
    if (!g || g.open) return false;
    g.open = true;
    this.fill(g.x, g.y, g.w, g.h, OPEN);
    return true;
  }

  // Rock rim, so nobody walks off the world.
  rim(depth = 2) {
    const { w, h, rng } = this;
    this.fill(0, 0, w, depth, HIGH);
    this.fill(0, h - depth, w, depth, HIGH);
    this.fill(0, 0, depth, h, HIGH);
    this.fill(w - depth, 0, depth, h, HIGH);
    const stone = (x, y) => this.items.push({ t: 'rock', x, y, r: rng.range(1.5, 2.6), turn: rng.range(0, 6.28), squash: rng.range(0.7, 1.3) });
    for (let x = 0; x <= w; x += 2.4) { stone(x, depth - 1.9); stone(x, h - depth + 1.9); }
    for (let y = 2; y < h; y += 2.4) { stone(depth - 1.9, y); stone(w - depth + 1.9, y); }
    return this;
  }

  // Scatter props on ground that is still open, away from the listed points.
  scatter(kind, n, avoid = [], gap = 5) {
    const { rng } = this;
    for (let k = 0, tries = 0; k < n && tries < n * 30; tries++) {
      const x = rng.int(4, this.w - 5), y = rng.int(4, this.h - 5);
      if (!this.free(x + 0.5, y + 0.5, 2)) continue;
      if (this.paint.some((p) => p.t === 'road' && x > p.x - 1 && x < p.x + p.w && y > p.y - 1 && y < p.y + p.h)) continue;
      if (avoid.some(([ax, ay]) => Math.hypot(ax - x, ay - y) < gap)) continue;
      if (kind === 'rock') this.rock(x + 0.5, y + 0.5, rng.range(0.7, 1.6));
      else if (kind === 'tree') this.tree(x, y);
      else this.crate(x, y, rng.int(1, 2));
      k++;
    }
    return this;
  }
}

// Distance along a segment (0..1) to the first cell of at least `kind`.
export function castRay(map, x0, y0, x1, y1, kind = HIGH) {
  const dx = x1 - x0, dy = y1 - y0;
  let cx = Math.floor(x0), cy = Math.floor(y0);
  const ex = Math.floor(x1), ey = Math.floor(y1);
  const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
  const tdx = dx === 0 ? Infinity : Math.abs(1 / dx);
  const tdy = dy === 0 ? Infinity : Math.abs(1 / dy);
  let tx = dx === 0 ? Infinity : (dx > 0 ? cx + 1 - x0 : x0 - cx) * tdx;
  let ty = dy === 0 ? Infinity : (dy > 0 ? cy + 1 - y0 : y0 - cy) * tdy;
  let t = 0;
  for (let n = 0; n < 400; n++) {
    if (map.at(cx, cy) >= kind) return t;
    if (cx === ex && cy === ey) return 1;
    if (tx < ty) { t = tx; tx += tdx; cx += sx; } else { t = ty; ty += tdy; cy += sy; }
    if (t > 1) return 1;
  }
  return 1;
}

export const sees = (map, a, b) => castRay(map, a.x, a.y, b.x, b.y, HIGH) >= 1;
export const walksTo = (map, a, b) => castRay(map, a.x, a.y, b.x, b.y, LOW) >= 1;

// Move a circle and slide it along whatever it hits.
export function moveCircle(map, e, dx, dy, r) {
  e.x += dx;
  e.y += dy;
  for (let pass = 0; pass < 2; pass++) {
    for (let j = Math.floor(e.y - r); j <= Math.floor(e.y + r); j++)
      for (let i = Math.floor(e.x - r); i <= Math.floor(e.x + r); i++) {
        if (map.at(i, j) === OPEN) continue;
        const px = Math.max(i, Math.min(e.x, i + 1)), py = Math.max(j, Math.min(e.y, j + 1));
        const ox = e.x - px, oy = e.y - py;
        const d = Math.hypot(ox, oy);
        if (d >= r) continue;
        if (d > 1e-5) {
          e.x += (ox / d) * (r - d);
          e.y += (oy / d) * (r - d);
        } else {
          // Centre is inside the cell: leave by the nearest open side.
          const exits = [[i - r, e.y, i - 1, j], [i + 1 + r, e.y, i + 1, j], [e.x, j - r, i, j - 1], [e.x, j + 1 + r, i, j + 1]]
            .filter((q) => map.at(q[2], q[3]) === OPEN)
            .sort((a, b) => Math.hypot(a[0] - e.x, a[1] - e.y) - Math.hypot(b[0] - e.x, b[1] - e.y));
          if (exits[0]) { e.x = exits[0][0]; e.y = exits[0][1]; }
        }
      }
  }
}

const FAR = 65535;

// Breadth-first distance to the nearest source: everyone chasing the same
// thing shares one of these.
export class Flow {
  constructor(map) {
    this.map = map;
    this.dist = new Uint16Array(map.w * map.h).fill(FAR);
    this.queue = new Int32Array(map.w * map.h);
    this.ready = false;
  }

  build(sources) {
    const { map, dist, queue } = this;
    const { w, h, cells } = map;
    dist.fill(FAR);
    let head = 0, tail = 0;
    for (const s of sources) {
      const x = Math.floor(s.x), y = Math.floor(s.y);
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const i = y * w + x;
      if (dist[i] === 0) continue;
      dist[i] = 0;
      queue[tail++] = i;
    }
    while (head < tail) {
      const i = queue[head++], d = dist[i] + 1, x = i % w;
      if (x > 0 && dist[i - 1] === FAR && cells[i - 1] === OPEN) { dist[i - 1] = d; queue[tail++] = i - 1; }
      if (x < w - 1 && dist[i + 1] === FAR && cells[i + 1] === OPEN) { dist[i + 1] = d; queue[tail++] = i + 1; }
      if (i >= w && dist[i - w] === FAR && cells[i - w] === OPEN) { dist[i - w] = d; queue[tail++] = i - w; }
      if (i < w * (h - 1) && dist[i + w] === FAR && cells[i + w] === OPEN) { dist[i + w] = d; queue[tail++] = i + w; }
    }
    this.ready = tail > 0;
  }

  distance(x, y) {
    const { map, dist } = this;
    const cx = Math.floor(x), cy = Math.floor(y);
    if (cx < 0 || cy < 0 || cx >= map.w || cy >= map.h) return FAR;
    return dist[cy * map.w + cx];
  }

  // Unit vector downhill from (x, y), or null when there is no way.
  dir(x, y) {
    const { map, dist } = this;
    const { w, h } = map;
    const cx = Math.floor(x), cy = Math.floor(y);
    let best = this.distance(x, y), bx = 0, by = 0;
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        if (!i && !j) continue;
        const nx = cx + i, ny = cy + j;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const d = dist[ny * w + nx];
        if (d >= best) continue;
        if (i && j && (map.at(cx + i, cy) !== OPEN || map.at(cx, cy + j) !== OPEN)) continue;
        best = d; bx = i; by = j;
      }
    if (!bx && !by) return null;
    const dx = cx + bx + 0.5 - x, dy = cy + by + 0.5 - y;
    const l = Math.hypot(dx, dy) || 1;
    return { x: dx / l, y: dy / l };
  }
}
