// Everything painted at load time: ground, splats, soft dots.
import * as THREE from 'three';
import { makeRng } from '../sim/rng.js';

const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

// `most` caps the texture side; up to 36 pixels per metre keeps lines sharp.
export function groundTexture(map, most = 4096, anisotropy = 8) {
  const P = Math.min(36, Math.floor(most / Math.max(map.w, map.h)));
  const c = canvas(map.w * P, map.h * P), g = c.getContext('2d');
  const rng = makeRng(91);
  g.fillStyle = '#6b4a3c';
  g.fillRect(0, 0, c.width, c.height);
  // Soil: large soft patches, then grit.
  for (let i = 0; i < 260; i++) {
    const x = rng() * c.width, y = rng() * c.height, r = rng.range(1.5, 9) * P;
    const s = g.createRadialGradient(x, y, 0, x, y, r);
    const tone = rng.pick(['94,62,49', '122,86,66', '74,51,46', '138,98,70']);
    s.addColorStop(0, `rgba(${tone},.26)`);
    s.addColorStop(1, `rgba(${tone},0)`);
    g.fillStyle = s;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (const p of map.paint) if (p.t === 'furrow') {
    g.fillStyle = 'rgba(62,42,38,.5)';
    g.fillRect(p.x * P, p.y * P, p.w * P, p.h * P);
    const rows = p.dir === 'h' ? p.h : p.w;
    for (let i = 0; i < rows; i += 0.9) for (const [off, col, w] of [[0, 'rgba(40,27,27,.75)', 0.38], [0.4, 'rgba(148,106,76,.42)', 0.2]]) {
      g.strokeStyle = col;
      g.lineWidth = w * P;
      g.beginPath();
      const len = p.dir === 'h' ? p.w : p.h;
      for (let k = 0; k <= len; k += 1) {
        const wob = Math.sin(k * 0.7 + i * 3) * 0.09;
        const x = p.dir === 'h' ? p.x + k : p.x + i + off + wob, y = p.dir === 'h' ? p.y + i + off + wob : p.y + k;
        k ? g.lineTo(x * P, y * P) : g.moveTo(x * P, y * P);
      }
      g.stroke();
    }
  }
  for (const p of map.paint) if (p.t === 'road') {
    g.fillStyle = '#6e6462';
    g.fillRect(p.x * P, p.y * P, p.w * P, p.h * P);
    const across = p.w > p.h;
    g.fillStyle = 'rgba(50,43,45,.5)';
    for (const k of [0.22, 0.62]) across ? g.fillRect(p.x * P, (p.y + p.h * k) * P, p.w * P, 0.75 * P) : g.fillRect((p.x + p.w * k) * P, p.y * P, 0.75 * P, p.h * P);
    g.fillStyle = 'rgba(204,192,178,.42)';
    for (const k of [0.16, (across ? p.h : p.w) - 0.26]) across ? g.fillRect(p.x * P, (p.y + k) * P, p.w * P, 0.1 * P) : g.fillRect((p.x + k) * P, p.y * P, 0.1 * P, p.h * P);
    g.fillStyle = 'rgba(232,200,132,.75)';
    for (let k = 1; k < (across ? p.w : p.h) - 1; k += 4) across ? g.fillRect((p.x + k) * P, (p.y + p.h / 2 - 0.07) * P, 1.8 * P, 0.14 * P) : g.fillRect((p.x + p.w / 2 - 0.07) * P, (p.y + k) * P, 0.14 * P, 1.8 * P);
  }
  for (const p of map.paint) if (p.t === 'slab') {
    g.fillStyle = '#7a7170';
    g.fillRect(p.x * P, p.y * P, p.w * P, p.h * P);
    for (let j = 0; j < p.h; j += 3) for (let i = 0; i < p.w; i += 3) {
      g.fillStyle = `rgba(${rng() < 0.5 ? '40,34,38' : '168,156,146'},${rng.range(0.03, 0.15)})`;
      g.fillRect((p.x + i) * P, (p.y + j) * P, Math.min(3, p.w - i) * P, Math.min(3, p.h - j) * P);
    }
    for (const [off, col, w] of [[0.055, 'rgba(196,184,172,.28)', 0.035], [0, 'rgba(30,24,28,.8)', 0.06]]) {
      g.fillStyle = col;
      for (let i = 0; i <= p.w; i += 3) g.fillRect((p.x + i + off) * P, p.y * P, w * P, p.h * P);
      for (let j = 0; j <= p.h; j += 3) g.fillRect(p.x * P, (p.y + j + off) * P, p.w * P, w * P);
    }
    for (let i = 0; i < (p.w * p.h) / 110; i++) stain(g, rng, (p.x + rng() * p.w) * P, (p.y + rng() * p.h) * P, rng.range(0.4, 1.5) * P, '38,28,28', 0.35);
  }
  for (const p of map.paint) if (p.t === 'churn') {
    for (let i = 0; i < p.r * 14; i++) {
      const a = rng() * 6.28, d = Math.sqrt(rng()) * p.r, r = rng.range(0.4, 1.3);
      const x = (p.x + Math.cos(a) * d) * P, y = (p.y + Math.sin(a) * d) * P;
      g.strokeStyle = rng() < 0.6 ? 'rgba(48,32,31,.5)' : 'rgba(142,98,72,.3)';
      g.lineWidth = rng.range(0.1, 0.35) * P;
      g.beginPath();
      g.arc(x, y, r * P, a, a + rng.range(1, 3));
      g.stroke();
    }
  }
  // Cracks, drag marks and grit over the lot.
  for (let i = 0; i < 60; i++) {
    let x = rng() * c.width, y = rng() * c.height, a = rng() * 6.28;
    g.strokeStyle = 'rgba(30,21,24,.4)';
    g.lineWidth = rng.range(0.03, 0.08) * P;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 9; k++) { a += rng.range(-0.7, 0.7); x += Math.cos(a) * P * 0.5; y += Math.sin(a) * P * 0.5; g.lineTo(x, y); }
    g.stroke();
  }
  const img = g.getImageData(0, 0, c.width, c.height), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rng() - 0.5) * 5;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  const color = new THREE.CanvasTexture(c);
  color.colorSpace = THREE.SRGBColorSpace;
  color.anisotropy = anisotropy;
  return { color };
}

function stain(g, rng, x, y, r, rgb, alpha) {
  const s = g.createRadialGradient(x, y, 0, x, y, r);
  s.addColorStop(0, `rgba(${rgb},${alpha})`);
  s.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = s;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

// Four splat shapes in one sheet.
export function splatTexture() {
  const S = 512, c = canvas(S * 2, S * 2), g = c.getContext('2d'), rng = makeRng(5);
  for (let q = 0; q < 4; q++) {
    const ox = (q % 2) * S + S / 2, oy = Math.floor(q / 2) * S + S / 2;
    g.fillStyle = '#fff';
    const blob = (x, y, r) => {
      g.beginPath();
      for (let k = 0; k <= 22; k++) { const a = (k / 22) * 6.283, rr = r * (r > S * 0.1 ? 0.8 + 0.12 * Math.sin(a * 3 + q) + 0.08 * Math.sin(a * 7 + q * 2) + rng() * 0.1 : 0.95 + rng() * 0.08); g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
      g.fill();
    };
    blob(ox, oy, S * 0.2);
    for (let i = 0; i < 26; i++) { const a = rng() * 6.283, d = S * rng.range(0.14, 0.45); blob(ox + Math.cos(a) * d, oy + Math.sin(a) * d, S * rng.range(0.006, 0.045) * (1.4 - d / S)); }
  }
  const t = new THREE.CanvasTexture(c);
  return t;
}

export function dotTexture() {
  const c = canvas(64, 64), g = c.getContext('2d');
  const s = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  s.addColorStop(0, 'rgba(255,255,255,1)');
  s.addColorStop(0.35, 'rgba(255,255,255,.55)');
  s.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = s;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
