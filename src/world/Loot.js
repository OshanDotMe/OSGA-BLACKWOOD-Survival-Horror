import { mulberry } from './Tex.js';

// Balanced loot. Hand-placed SLOTS (on counters, drawers, floors beside furniture) are resolved through per-location tables under
//  - global budgets per item (so medicine stays scarce),
//  - a cap of 2 healing items per building (so one house is never a pharmacy),
//  - minimum guarantees (so a thorough player always finds some food and bandages).
// Deterministic: the same world every run, so ids stay valid for saves. Story loot (keys, documents, hand-placed batteries/medkits) is untouched.
export const TABLES = {
  residential: { bandage: 30, painkillers: 12, cannedFood: 28, battery: 15, nothing: 15 },
  kitchen: { cannedFood: 55, bandage: 8, painkillers: 7, battery: 15, nothing: 15 },
  bathroom: { bandage: 40, painkillers: 30, medkit: 8, nothing: 22 },
  bedroom: { painkillers: 24, bandage: 24, battery: 18, cannedFood: 14, nothing: 20 },
  store: { cannedFood: 40, battery: 25, bandage: 12, painkillers: 8, batteryPack: 5, nothing: 10 },
  pharmacy: { bandage: 34, painkillers: 34, medkit: 12, nothing: 20 },
  garage: { battery: 40, batteryPack: 12, bandage: 10, cannedFood: 8, nothing: 30 },
  office: { cannedFood: 25, battery: 25, bandage: 15, painkillers: 15, nothing: 20 },
  outdoor: { cannedFood: 32, bandage: 22, battery: 22, painkillers: 12, nothing: 12 }
};
export const BUDGET = { bandage: 14, painkillers: 7, cannedFood: 10, medkit: 2, battery: 8, batteryPack: 2 };   // on top of hand-placed story loot
export const MIN = { bandage: 8, painkillers: 4, cannedFood: 6 };
const MEDICAL = ['bandage', 'painkillers', 'medkit'], LABEL = { bandage: 'Take the bandage', painkillers: 'Take the painkillers', cannedFood: 'Take the canned food', medkit: 'Take the medkit', battery: 'Pick up battery', batteryPack: 'Take the battery pack' };

export function resolveLoot(slots, seed = 7) {
  const rng = mulberry(seed), counts = {}, med = {}, out = slots.map(slot => ({ slot, item: null }));
  const allowed = (item, slot) => (counts[item] || 0) < BUDGET[item] && !(MEDICAL.includes(item) && (med[slot.group] || 0) >= 2);
  const put = (r, item) => { r.item = item; counts[item] = (counts[item] || 0) + 1; if (MEDICAL.includes(item)) med[r.slot.group] = (med[r.slot.group] || 0) + 1; };
  for (const r of out) {
    const entries = Object.entries(TABLES[r.slot.cat] || TABLES.residential).filter(([k]) => k === 'nothing' || allowed(k, r.slot));
    let roll = rng() * entries.reduce((s, [, w]) => s + w, 0);
    for (const [k, w] of entries) { roll -= w; if (roll <= 0) { if (k !== 'nothing') put(r, k); break; } }
  }
  for (const [item, min] of Object.entries(MIN)) for (const r of out) {   // top up to the guaranteed minimum using empty slots whose table can hold the item
    if ((counts[item] || 0) >= min) break;
    const t = TABLES[r.slot.cat]; if (!r.item && t && t[item] && allowed(item, r.slot)) put(r, item);
  }
  return out;
}

export function buildLoot(world, seed = 7) {
  const res = resolveLoot(world.lootSlots || [], seed);
  res.forEach((r, i) => { if (r.item) world.addItem({ id: `loot_${i}`, item: r.item, x: r.slot.x, y: r.slot.y, z: r.slot.z, label: LABEL[r.item] }); });
  return res;
}