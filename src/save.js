// Progress and settings, kept in this browser. Works without storage too.
import { noUpgrades } from './sim/upgrades.js';
import { unhurt } from './sim/toll.js';
const KEY = 'abandoned-world/1';
const phone = matchMedia('(pointer: coarse)').matches;

const fresh = () => ({ open: 0, at: null, choice: null, parts: 0, kills: 0, upgrades: noUpgrades(), wounds: unhurt(), rests: 0, best: {}, settings: { volume: 0.7, music: 0.6, bright: 1.1, shake: 1, quality: phone ? 'low' : 'high', difficulty: 'regular' } });

export function load() {
  const base = fresh();
  try {
    const s = JSON.parse(localStorage.getItem(KEY)) ?? {};
    return { ...base, ...s, upgrades: { ...base.upgrades, ...s.upgrades }, settings: { ...base.settings, ...s.settings } };
  } catch { return base; }
}
export function store(save) { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private window */ } }
export function restart(save) { const f = fresh(); Object.assign(save, { open: save.open, at: null, choice: null, parts: 0, kills: 0, upgrades: f.upgrades, wounds: f.wounds, rests: 0 }); }
