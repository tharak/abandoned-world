// What salvage buys between missions. Three levels each. `late` replaces `text`
// once the player knows what a gleaner is.
export const UPGRADES = [
  { id: 'rifle', name: 'Hardened rounds', text: 'Weapon damage +15% per level, blade included' },
  { id: 'mag', name: 'Long magazines', text: '+20% rounds in every weapon per level' },
  { id: 'plate', name: 'Ceramic plate', text: 'Damage taken −12% per level' },
  { id: 'lamp', name: 'Wide lamps', text: 'Lamp reach +14% per level', late: 'Lamp reach +14% per level, and gleaners show sooner' },
  { id: 'pouch', name: 'Deep pouches', text: 'Start with +1 bomb and +1 flare per level' },
  { id: 'medic', name: 'Field medicine', text: 'Faster revives and better recovery' },
];
export const blurb = (u, known) => (known.gleaners && u.late) || u.text;
export const COSTS = [60, 130, 220];
export const noUpgrades = () => Object.fromEntries(UPGRADES.map((u) => [u.id, 0]));
