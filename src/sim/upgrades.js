// What salvage buys between missions. Three levels each.
export const UPGRADES = [
  { id: 'rifle', name: 'Hardened rounds', text: 'Rifle damage +15% per level' },
  { id: 'mag', name: 'Long magazines', text: '+10 rounds per level' },
  { id: 'plate', name: 'Ceramic plate', text: 'Damage taken −12% per level' },
  { id: 'lamp', name: 'Wide lamps', text: 'Lamps reach further and expose gleaners faster' },
  { id: 'pouch', name: 'Deep pouches', text: '+1 grenade and +1 flare per level' },
  { id: 'medic', name: 'Field medicine', text: 'Faster revives and better recovery' },
];
export const COSTS = [60, 130, 220];
export const noUpgrades = () => Object.fromEntries(UPGRADES.map((u) => [u.id, 0]));
