// Survival supplies: ONE table drives pickup limits, use rules, healing amounts and the inventory buttons.
// Anti-exploit rules: carry caps (an item at the cap stays in the world), nothing can be used when it would be wasted
// (minMissing), a use cooldown, painkillers do not stack, healing is clamped to 100, nothing works when dead or paused.
export const SUPPLY = {
  bandage: { name: 'Bandage', heal: 15, over: 0, cap: 6, minMissing: 5, cd: 1.2, noise: 2, desc: '+15 health', sound: [2600, 0.12, 0.25] },
  painkillers: { name: 'Painkillers', heal: 30, over: 12, cap: 4, minMissing: 10, cd: 1.5, noise: 2, desc: '+30 health over 12 s', sound: [1800, 0.2, 0.2] },
  cannedFood: { name: 'Canned food', heal: 10, over: 0, stamina: 40, cap: 6, minMissing: 5, cd: 1.2, noise: 3, desc: '+10 health and stamina', sound: [900, 0.15, 0.3] },
  medkit: { name: 'Medkit', heal: 50, over: 0, cap: 3, minMissing: 25, cd: 2.5, noise: 4, desc: '+50 health', sound: [800, 0.3, 0.3] }
};
export const BATTERY_CAP = 8;

export const supplyCount = (inv, id) => (inv.supplies && inv.supplies[id]) || 0;

// inventory from a save (older saves had a plain medkit count); counts are clamped to the caps
export function migrateInv(raw = {}) {
  const supplies = { ...(raw.supplies || {}) };
  if (raw.medkits) supplies.medkit = (supplies.medkit || 0) + raw.medkits;
  for (const id of Object.keys(supplies)) { if (!SUPPLY[id]) delete supplies[id]; else supplies[id] = Math.max(0, Math.min(SUPPLY[id].cap, supplies[id] | 0)); }
  return { batteries: Math.max(0, Math.min(BATTERY_CAP, raw.batteries ?? 1)), items: raw.items || [], docs: raw.docs || [], supplies };
}

export function canCarry(inv, item) {
  if (SUPPLY[item]) return supplyCount(inv, item) < SUPPLY[item].cap;
  if (item === 'battery') return inv.batteries < BATTERY_CAP;
  if (item === 'batteryPack') return inv.batteries <= BATTERY_CAP - 2;
  return true;
}
export function addSupply(inv, id) {
  if (!SUPPLY[id] || !canCarry(inv, id)) return false;
  (inv.supplies ||= {})[id] = supplyCount(inv, id) + 1; return true;
}

// null when the supply can be used right now, otherwise the reason
export function whyNot(game, id) {
  const s = SUPPLY[id]; if (!s) return 'unknown supply';
  if (!['playing', 'inventory', 'hidden'].includes(game.state)) return 'not now';
  if (supplyCount(game.inv, id) < 1) return `You have no ${s.name.toLowerCase()}`;
  if (game.useCd > 0) return 'You are still busy';
  if (100 - game.player.health < s.minMissing) return 'You are not hurt enough';
  if (s.over && game.regen) return 'The painkillers are still working';
  return null;
}

export function useSupply(game, id) {
  const why = whyNot(game, id);
  if (why) { if (game.ui) game.ui.toast(why); return false; }
  const s = SUPPLY[id], p = game.player;
  game.inv.supplies[id]--;
  if (s.over) game.regen = { rate: s.heal / s.over, left: s.over };
  else p.health = Math.min(100, p.health + s.heal);
  if (s.stamina) p.stamina = Math.min(100, p.stamina + s.stamina);
  game.useCd = s.cd; game.noiseBoost = Math.max(game.noiseBoost || 0, s.noise);
  game.audio.burst(...s.sound); if (game.overlay && game.overlay.heal) game.overlay.heal();
  game.ui.toast(`Used ${s.name.toLowerCase()} (${s.desc}) - ${supplyCount(game.inv, id)} left`); game.ui.hud(p);
  return true;
}

// 'H': pick the supply that fits the missing health best without wasting it
export function quickHeal(game) {
  const missing = 100 - game.player.health, usable = Object.keys(SUPPLY).filter(id => !whyNot(game, id));
  if (!usable.length) { if (game.ui) game.ui.toast(missing < 5 ? 'You are not hurt enough' : 'You have nothing to heal with'); return false; }
  const fit = usable.filter(id => SUPPLY[id].heal <= missing).sort((a, b) => SUPPLY[b].heal - SUPPLY[a].heal);
  return useSupply(game, fit.length ? fit[0] : usable.sort((a, b) => SUPPLY[a].heal - SUPPLY[b].heal)[0]);
}

export function tick(game, dt) {
  if (game.useCd > 0) game.useCd -= dt;
  const r = game.regen; if (!r) return;
  const d = Math.min(dt, r.left);   // never heal more than the item's total, even on a long frame
  game.player.health = Math.min(100, game.player.health + r.rate * d); r.left -= dt;
  if (r.left <= 0 || game.player.health >= 100) { game.regen = null; if (game.ui) { game.ui.toast('The painkillers wear off'); if (game.ui.refreshInventory) game.ui.refreshInventory(); } }
}