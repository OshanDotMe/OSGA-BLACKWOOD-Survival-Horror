// Blackwood regression tests (Stage 7 completion). Run: node tests/regression.mjs
// Pure Node, no browser: supplies rules, loot economy, inventory UI + heal pulse (fake DOM), wiring and import graph.
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), SRC = path.join(ROOT, 'src');
let pass = 0, fail = 0;
const test = async (name, fn) => { try { await fn(); pass++; console.log('  ok   ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + (e && e.message)); } };
const eq = (a, b, m = '') => { if (a !== b) throw new Error(`${m} expected ${b}, got ${a}`); };
const ok = (c, m = 'assertion failed') => { if (!c) throw new Error(m); };
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

// ---- fake DOM (just enough for UI.js and Overlay.js) ----
class El {
  constructor(tag = 'div') { this.tag = tag; this.children = []; this.style = { cssText: '' }; this.dataset = {}; this._text = ''; this.classes = new Set(); this.disabled = false; this.onclick = null;
    this.classList = { add: c => this.classes.add(c), remove: c => this.classes.delete(c), toggle: (c, f) => { (f === undefined ? !this.classes.has(c) : f) ? this.classes.add(c) : this.classes.delete(c); }, contains: c => this.classes.has(c) }; }
  set innerHTML(v) { this.children = []; this._text = ''; } get innerHTML() { return ''; }
  set textContent(v) { this._text = String(v); } get textContent() { return this._text; }
  appendChild(c) { this.children.push(c); return c; } append(...c) { c.forEach(x => this.children.push(x)); }
  querySelector() { return new El(); } focus() {} addEventListener() {} setAttribute() {}
}
const els = {};
globalThis.document = { getElementById: id => els[id] || (els[id] = new El()), createElement: t => new El(t), body: new El('body'), exitPointerLock() {}, documentElement: new El() };
globalThis.requestAnimationFrame = f => f();
globalThis.window = globalThis;

const S = await import(pathToFileURL(path.join(SRC, 'core/Supplies.js')).href);
const { SUPPLY, BATTERY_CAP, migrateInv, canCarry, addSupply, useSupply, quickHeal, whyNot, supplyCount, tick } = S;

// minimal game double with the same shape Supplies.js expects
const mkGame = (over = {}) => {
  const toasts = [], g = { state: 'playing', inv: migrateInv({}), regen: null, useCd: 0, noiseBoost: 0, player: { health: 50, stamina: 50 },
    audio: { burst() {}, }, overlay: { n: 0, heal() { this.n++; } }, ui: { toast: m => toasts.push(m), hud() {}, refreshInventory() { g.refreshed = (g.refreshed || 0) + 1; } }, toasts, ...over };
  return g;
};

console.log('Supplies');
await test('SUPPLY table has bandage, painkillers, cannedFood, medkit with sane fields', () => {
  eq(Object.keys(SUPPLY).sort().join(), 'bandage,cannedFood,medkit,painkillers');
  for (const [id, s] of Object.entries(SUPPLY)) { ok(s.name && s.desc && s.heal > 0 && s.cap > 0 && s.minMissing > 0 && s.cd > 0, id); ok(Array.isArray(s.sound), id + ' sound'); }
  eq(SUPPLY.medkit.heal, 50); eq(SUPPLY.bandage.heal, 15); eq(SUPPLY.painkillers.over, 12); eq(SUPPLY.cannedFood.stamina, 40);
});
await test('migrateInv: old medkit count moves to supplies, clamps to caps, drops unknown supplies', () => {
  const m = migrateInv({ medkits: 2, batteries: 99, supplies: { bandage: 50, bogus: 3, painkillers: -2 }, items: ['x'], docs: ['d'] });
  eq(m.supplies.medkit, 2); eq(m.supplies.bandage, SUPPLY.bandage.cap); eq(m.supplies.bogus, undefined); eq(m.supplies.painkillers, 0);
  eq(m.batteries, BATTERY_CAP); eq(m.items[0], 'x'); eq(m.docs[0], 'd'); eq(m.medkits, undefined, 'old medkits field must be gone');
  eq(migrateInv(undefined).batteries, 1); eq(migrateInv({ medkits: 99 }).supplies.medkit, SUPPLY.medkit.cap);
});
await test('carry caps: supplies stop at cap, batteries at BATTERY_CAP, packs need room for 2', () => {
  const inv = migrateInv({});
  for (const id of Object.keys(SUPPLY)) { for (let i = 0; i < SUPPLY[id].cap; i++) ok(addSupply(inv, id), id); ok(!canCarry(inv, id), id + ' at cap'); ok(!addSupply(inv, id), id + ' over cap'); eq(supplyCount(inv, id), SUPPLY[id].cap); }
  inv.batteries = BATTERY_CAP; ok(!canCarry(inv, 'battery')); inv.batteries = BATTERY_CAP - 1; ok(canCarry(inv, 'battery')); ok(!canCarry(inv, 'batteryPack')); inv.batteries = BATTERY_CAP - 2; ok(canCarry(inv, 'batteryPack'));
  ok(canCarry(inv, 'houseKey'), 'story items are never capped'); ok(!addSupply(inv, 'nonsense'));
});
await test('each supply heals by its amount, is consumed, clamps at 100, plays feedback and adds noise', () => {
  for (const id of ['bandage', 'cannedFood', 'medkit']) {
    const g = mkGame(); g.player.health = 40; g.inv.supplies[id] = 2;
    ok(useSupply(g, id), id); eq(g.player.health, 40 + SUPPLY[id].heal, id + ' health'); eq(g.inv.supplies[id], 1, id + ' count'); eq(g.overlay.n, 1, id + ' pulse'); ok(g.useCd > 0); ok(g.noiseBoost >= SUPPLY[id].noise);
  }
});
await test('healing never exceeds 100 and nothing is used when it would be wasted', () => {
  const g = mkGame(); g.player.health = 80; g.inv.supplies.medkit = 1; g.inv.supplies.bandage = 1;
  ok(!useSupply(g, 'medkit'), 'medkit at 80 hp is blocked (needs 25 missing)'); eq(g.inv.supplies.medkit, 1);
  g.player.health = 96; ok(!useSupply(g, 'bandage'), 'bandage at 96 hp is blocked (needs 5 missing)'); eq(g.player.health, 96);
  g.player.health = 90; ok(useSupply(g, 'bandage')); eq(g.player.health, 100); eq(g.inv.supplies.bandage, 0);
  g.player.health = 100; g.inv.supplies.medkit = 1; ok(!useSupply(g, 'medkit')); eq(g.inv.supplies.medkit, 1);
});
await test('cannot use what you do not have; counts never go negative', () => {
  const g = mkGame(); g.player.health = 10; ok(!useSupply(g, 'medkit')); eq(supplyCount(g.inv, 'medkit'), 0); ok(!useSupply(g, 'nope')); ok(whyNot(g, 'medkit'));
});
await test('use cooldown blocks a second use until it expires', () => {
  const g = mkGame(); g.player.health = 10; g.inv.supplies.bandage = 3;
  ok(useSupply(g, 'bandage')); ok(!useSupply(g, 'bandage'), 'blocked by cooldown'); tick(g, 3); ok(useSupply(g, 'bandage'));
});
await test('canned food restores stamina too (clamped at 100)', () => {
  const g = mkGame(); g.player.health = 50; g.player.stamina = 80; g.inv.supplies.cannedFood = 1; useSupply(g, 'cannedFood'); eq(g.player.stamina, 100); eq(g.player.health, 60);
});
await test('painkillers: heal over time, do not stack, wear off, stop at 100', () => {
  const g = mkGame(); g.player.health = 40; g.inv.supplies.painkillers = 3;
  ok(useSupply(g, 'painkillers')); eq(g.player.health, 40, 'no instant heal'); ok(g.regen);
  tick(g, 6); ok(Math.abs(g.player.health - 55) < 0.01, 'half after 6 s: ' + g.player.health);
  g.useCd = 0; ok(!useSupply(g, 'painkillers'), 'no stacking'); eq(g.inv.supplies.painkillers, 2);
  tick(g, 6.5); ok(Math.abs(g.player.health - 70) < 0.01); eq(g.regen, null); ok(g.toasts.some(t => /wear off/.test(t)));
  g.refreshed = 0; g.player.health = 40; g.useCd = 0; useSupply(g, 'painkillers'); tick(g, 12.5); ok(g.refreshed >= 1, 'inventory refreshed when regen ends');
  const h = mkGame(); h.player.health = 95; h.regen = { rate: 2.5, left: 12 }; tick(h, 5); eq(h.player.health, 100); eq(h.regen, null, 'regen ends at full health');
});
await test('nothing works when paused, dead, in the menu or reading; works while playing/inventory/hidden', () => {
  for (const st of ['paused', 'dead', 'menu', 'reading']) { const g = mkGame({ state: st }); g.player.health = 10; g.inv.supplies.bandage = 1; ok(!useSupply(g, 'bandage'), st); eq(g.player.health, 10); }
  for (const st of ['playing', 'inventory', 'hidden']) { const g = mkGame({ state: st }); g.player.health = 10; g.inv.supplies.bandage = 1; ok(useSupply(g, 'bandage'), st); }
});
await test('quickHeal picks the biggest heal that does not overshoot, else the smallest', () => {
  const full = () => { const g = mkGame(); g.inv.supplies = { bandage: 1, cannedFood: 1, painkillers: 1, medkit: 1 }; return g; };
  let g = full(); g.player.health = 40; quickHeal(g); eq(g.inv.supplies.medkit, 0, '60 missing -> medkit');
  g = full(); g.player.health = 70; quickHeal(g); eq(g.inv.supplies.painkillers, 0, '30 missing -> painkillers (heal 30)');
  g = full(); g.player.health = 85; quickHeal(g); eq(g.inv.supplies.bandage, 0, '15 missing -> bandage');
  g = full(); g.player.health = 92; quickHeal(g); ok(g.inv.supplies.cannedFood === 0 || g.inv.supplies.bandage === 0, '8 missing -> smallest usable'); ok(g.player.health <= 100);
  g = mkGame(); g.player.health = 40; ok(!quickHeal(g)); ok(g.toasts.some(t => /nothing to heal/.test(t)));
  g = full(); g.player.health = 100; ok(!quickHeal(g)); ok(g.toasts.some(t => /not hurt/.test(t)));
});

console.log('Loot');
const lootSrc = ['world/Houses.js', 'world/Buildings.js', 'world/Places.js'].map(f => ['src/' + f, read('src/' + f)]);
const slots = []; { let n = 0; for (const [f, s] of lootSrc) {
  for (const m of s.matchAll(/H\.loot\(\s*'([a-z]+)'/g)) slots.push({ group: f + ':' + Math.floor(n++ / 3), cat: m[1], x: n, y: 0.18, z: n });
  for (const m of s.matchAll(/world\.lootSlot\(\s*([^,]+),\s*'([a-z]+)'/g)) slots.push({ group: f + ':' + m[1], cat: m[2], x: n, y: 0.18, z: n++ }); } }
const L = await import(pathToFileURL(path.join(SRC, 'world/Loot.js')).href);
const lootSlotCats = new Set(slots.map(s => s.cat));
await test('source declares loot slots, every category has a table', () => { ok(slots.length >= 40, 'slots found: ' + slots.length); for (const c of lootSlotCats) ok(L.TABLES[c], 'no table for ' + c); });
await test('tables only reference known item ids; budgets and minimums are consistent', () => {
  const valid = new Set([...Object.keys(SUPPLY), 'battery', 'batteryPack', 'nothing']);
  for (const [c, t] of Object.entries(L.TABLES)) for (const k of Object.keys(t)) ok(valid.has(k), `${c}: ${k}`);
  for (const [k, n] of Object.entries(L.MIN)) ok(L.BUDGET[k] >= n, 'min above budget for ' + k);
  const cap = { bandage: 16, painkillers: 8, cannedFood: 12, medkit: 3, battery: 10, batteryPack: 3 };   // design ceilings: medicine must stay scarce
  for (const [k, n] of Object.entries(cap)) ok(L.BUDGET[k] <= n, `budget for ${k} is ${L.BUDGET[k]}, above ${n}`);
});
const res = L.resolveLoot(slots), count = {}; res.forEach(r => r.item && (count[r.item] = (count[r.item] || 0) + 1));
await test('loot is deterministic for a given seed and differs between seeds', () => {
  eq(JSON.stringify(L.resolveLoot(slots).map(r => r.item)), JSON.stringify(res.map(r => r.item)));
  ok(JSON.stringify(L.resolveLoot(slots, 99).map(r => r.item)) !== JSON.stringify(res.map(r => r.item)));
});
await test('global budgets are never exceeded and guaranteed minimums are met', () => {
  for (const [k, n] of Object.entries(count)) ok(n <= L.BUDGET[k], `${k} ${n} > ${L.BUDGET[k]}`);
  for (const [k, n] of Object.entries(L.MIN)) ok((count[k] || 0) >= n, `${k} ${count[k] || 0} < min ${n}`);
});
await test('no building holds more than 2 healing items, across many seeds', () => {
  for (let seed = 1; seed <= 60; seed++) { const med = {}; for (const r of L.resolveLoot(slots, seed)) if (r.item && ['bandage', 'painkillers', 'medkit'].includes(r.item)) { med[r.slot.group] = (med[r.slot.group] || 0) + 1; ok(med[r.slot.group] <= 2, `seed ${seed} ${r.slot.group}`); } }
});
await test('economy: total healing in the world stays in a sensible band', () => {
  let hp = 0; for (const [k, n] of Object.entries(count)) if (SUPPLY[k]) hp += SUPPLY[k].heal * n;
  ok(hp > 200 && hp < 900, 'total loot healing ' + hp);
});
await test('buildLoot adds one item per filled slot with unique ids and labels', () => {
  const added = []; const r = L.buildLoot({ lootSlots: slots, addItem: o => added.push(o) });
  eq(added.length, r.filter(x => x.item).length); eq(new Set(added.map(a => a.id)).size, added.length); ok(added.every(a => a.label && a.item));
});

console.log('Inventory UI and healing feedback');
const { UI } = await import(pathToFileURL(path.join(SRC, 'ui/UI.js')).href);
const { Overlay } = await import(pathToFileURL(path.join(SRC, 'ui/Overlay.js')).href);
const mkUI = g => { const ui = Object.create(UI.prototype); ui.g = g; return ui; };
const buttons = () => els.invItems.children;
await test('inventory shows a button per SUPPLY type plus battery, no old medkit text', () => {
  const g = mkGame(); g.player.battery = 50; g.player.health = 30; g.inv.supplies = { bandage: 2, medkit: 1 }; g.inv.batteries = 3; g.inv.items = ['houseKey'];
  const ui = mkUI(g); ui.showInventory(true, g.inv, {}, { houseKey: 'House key' });
  const t = buttons().map(b => b.textContent);
  eq(t.length, 1 + Object.keys(SUPPLY).length + 1, 'battery + supplies + key');
  ok(/Battery x3/.test(t[0]));
  for (const s of Object.values(SUPPLY)) ok(t.some(x => x.startsWith(s.name) && x.includes(s.desc)), 'missing button for ' + s.name);
  ok(t.some(x => /Bandage x2\/6/.test(x))); ok(!t.some(x => /\+40/.test(x)), 'old +40 text must be gone'); ok(t.includes('House key'));
});
await test('buttons are disabled when empty, when not hurt enough, and while painkillers work', () => {
  const g = mkGame(); g.player.battery = 100; g.player.health = 90; g.inv.supplies = { bandage: 1, medkit: 1, painkillers: 1, cannedFood: 0 };
  const ui = mkUI(g); ui.showInventory(true, g.inv, {}, {}); const by = n => buttons().find(b => b.textContent.startsWith(n));
  ok(by('Bandage').disabled === false, 'bandage usable at 90'); ok(by('Medkit').disabled, 'medkit needs 25 missing'); ok(by('Painkillers').disabled === false); ok(by('Canned food').disabled, 'none left');
  g.regen = { rate: 2.5, left: 5 }; ui.showInventory(true, g.inv, {}, {}); ok(by('Painkillers').disabled, 'disabled while regen runs');
});
await test('clicking a supply button calls game.useSupply with that id', () => {
  const g = mkGame(); const used = []; g.useSupply = id => used.push(id); g.player.battery = 100; g.player.health = 20; g.inv.supplies = { bandage: 1, painkillers: 1, cannedFood: 1, medkit: 1 };
  mkUI(g).showInventory(true, g.inv, {}, {}); buttons().forEach(b => b.onclick && !b.disabled && b.onclick());
  for (const id of Object.keys(SUPPLY)) ok(used.includes(id), 'no click handler for ' + id);
});
await test('refreshInventory re-renders the open inventory after use and does nothing when closed', () => {
  const g = mkGame(); g.player.battery = 100; g.player.health = 40; g.inv.supplies = { bandage: 2 }; const ui = mkUI(g);
  ui.showInventory(true, g.inv, {}, {}); ok(/Bandage x2\//.test(buttons().find(b => /^Bandage/.test(b.textContent)).textContent));
  g.inv.supplies.bandage = 1; ui.refreshInventory(); ok(/Bandage x1\//.test(buttons().find(b => /^Bandage/.test(b.textContent)).textContent));
  ui.showInventory(false); els.invItems.children = []; ui.refreshInventory(); eq(buttons().length, 0, 'closed inventory must not re-render');
});
await test('HUD supply strip: one entry per SUPPLY, dimmed when empty, redrawn only on change', () => {
  const g = mkGame(); g.player.battery = 100; g.inv.supplies = { bandage: 2 }; g.player.stamina = 100; const ui = mkUI(g);
  ui.hud(g.player); const box = els.supplies; eq(box.children.length, Object.keys(SUPPLY).length + 1, 'entries + hint');
  ok(/Bandage 2/.test(box.children[0].textContent) && box.children[0].className !== 'none'); ok(box.children.some(c => c.className === 'none'), 'empty ones dimmed'); ok(/\[H\]/.test(box.children[box.children.length - 1].textContent));
  const first = box.children[0]; ui.hud(g.player); ok(box.children[0] === first, 'no redraw when nothing changed');
  g.inv.supplies.bandage = 3; ui.hud(g.player); ok(/Bandage 3/.test(box.children[0].textContent), 'redrawn on change');
});
await test('index.html and styles define the supply strip', () => { ok(/id="supplies"/.test(read('index.html'))); ok(/#supplies\{/.test(read('src/styles.css'))); });
await test('starter supplies near the arrival road, and supply glows are enlarged', () => {
  const w = read('src/world/World.js'); ok(/id: 'start_bandage', item: 'bandage'/.test(w)); ok(/id: 'start_food', item: 'cannedFood'/.test(w));
  ok(/const big = !!SUPPLY\[item\]/.test(w)); ok(/g\.big \? 20 : 12/.test(w), 'longer glow range');
  for (const m of w.matchAll(/id: 'start_[a-z]+', item: '(\w+)', x: (-?[\d.]+), y: [\d.]+, z: (-?[\d.]+)/g)) { ok(SUPPLY[m[1]]); ok(Math.hypot(+m[2], +m[3] - 44) < 30, 'starter item must be close to the spawn'); }
});

await test('Overlay.heal exists, shows a pulse that fades, and reset clears it', () => {
  const ov = new Overlay({ start() {}, quitToMenu() {} }); ok(typeof ov.heal === 'function');
  ov.heal(); ok(ov.healEl.style.transition.includes('opacity'), 'fade transition set'); eq(ov.healEl.style.opacity, '0', 'faded out after the frame');
  ov.healEl.style.opacity = '1'; ov.reset(); eq(ov.healEl.style.opacity, '0');
});
await test('Game wiring: wrappers refresh the inventory, H key, tick, death reset, save/load', () => {
  const g = read('src/core/Game.js');
  ok(/useSupply\(id\) \{[^}]*refreshInventory/.test(g), 'useSupply refresh'); ok(/quickHeal\(\) \{[^}]*refreshInventory/.test(g), 'quickHeal refresh');
  ok(/KeyH/.test(g)); ok(/supplyTick\(this, dt\)/.test(g)); ok(/this\.state = 'dead'; this\.regen = null/.test(g)); ok(/migrateInv\(data\.inv\)/.test(g)); ok(/regen: this\.regen/.test(g));
  ok(/canCarry\(this\.inv, it\.item\)/.test(g), 'pickup respects caps'); ok(/addSupply\(this\.inv, it\.item\)/.test(g));
});
await test('no leftover references to the old inv.medkits structure in UI or Game', () => {
  for (const f of ['src/ui/UI.js', 'src/core/Game.js']) ok(!/inv\.medkits/.test(read(f)), f);
});
await test('every supply has a 3D model branch, a glow colour and (via loot) a pickup label', () => {
  const it = read('src/world/Items.js'); for (const id of Object.keys(SUPPLY)) { ok(new RegExp(`['"]${id}['"]|\\b${id}\\s*:`).test(it), 'Items.js ' + id); ok(new RegExp(`${id}\\s*:\\s*'#`).test(it), 'GLOW ' + id); }
});

console.log('Stage 8: graphics settings');
const G = await import(pathToFileURL(path.join(SRC, 'core/Graphics.js')).href);
await test('presets are complete, valid and ordered by cost; defaults equal the medium preset', () => {
  for (const [n, p] of Object.entries(G.PRESETS)) for (const k of G.GFX_KEYS) ok(G.OPTIONS[k].includes(p[k]), `${n}.${k}`);
  ok(G.PRESETS.low.resolution <= G.PRESETS.medium.resolution && G.PRESETS.medium.resolution <= G.PRESETS.high.resolution);
  ok(G.RAIN_COUNT[G.PRESETS.low.rain] <= G.RAIN_COUNT[G.PRESETS.high.rain]); ok(G.SHADOW[G.PRESETS.high.shadows].moonSize >= G.SHADOW[G.PRESETS.medium.shadows].moonSize);
  const d = G.defaultSettings(); eq(d.gfx, 'medium'); for (const k of G.GFX_KEYS) eq(d[k], G.PRESETS.medium[k], k); eq(d.brightness, 1); eq(d.sens, 1); eq(d.vol, 0.8);
});
await test('old saved settings {sens, vol, gfx} migrate to a full valid object (every old preset)', () => {
  for (const gfx of ['low', 'medium', 'high']) { const m = G.normalizeSettings({ sens: 1.7, vol: 0.3, gfx }); eq(m.gfx, gfx); eq(m.sens, 1.7); eq(m.vol, 0.3); for (const k of G.GFX_KEYS) eq(m[k], G.PRESETS[gfx][k], gfx + '.' + k); }
});
await test('corrupt, partial or hostile settings fall back to safe values and are clamped', () => {
  for (const bad of [null, undefined, 5, 'x', [], { gfx: 'ultra' }, { shadows: 'ultra', viewDist: 5, resolution: 'big', rain: 7, grain: 'yes' }]) { const m = G.normalizeSettings(bad); for (const k of G.GFX_KEYS) ok(G.OPTIONS[k].includes(m[k]), k); ok(['low', 'medium', 'high', 'custom'].includes(m.gfx)); }
  const m = G.normalizeSettings({ brightness: 99, sens: -4, vol: 9 }); eq(m.brightness, 1.6); eq(m.sens, 0.3); eq(m.vol, 1); eq(G.normalizeSettings({ brightness: 'abc' }).brightness, 1); eq(G.normalizeSettings({ brightness: 0 }).brightness, 0.6);
});
await test('changing one option makes the preset "custom"; applyPreset keeps sens, volume and brightness', () => {
  const m = G.normalizeSettings({ gfx: 'high', shadows: 'low' }); eq(m.gfx, 'custom'); eq(m.shadows, 'low'); eq(m.viewDist, 150);
  const a = G.applyPreset({ ...m, sens: 2, vol: 0.1, brightness: 1.4 }, 'low'); eq(a.gfx, 'low'); eq(a.sens, 2); eq(a.vol, 0.1); eq(a.brightness, 1.4); eq(a.shadows, 'off');
  eq(G.applyPreset(m, 'nope').shadows, 'low'); eq(G.normalizeSettings(G.normalizeSettings(m)).gfx, 'custom', 'idempotent');
});
await test('Save.loadSettings / saveSettings round-trip through localStorage, migrate old data, survive garbage', async () => {
  const store = {}; globalThis.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => delete store[k] };
  const { Save } = await import(pathToFileURL(path.join(SRC, 'save/Save.js')).href);
  eq(Save.loadSettings().gfx, 'medium', 'defaults with empty storage');
  store.blackwood_settings_v1 = JSON.stringify({ sens: 1.2, vol: 0.5, gfx: 'low' }); const old = Save.loadSettings(); eq(old.shadows, 'off'); eq(old.sens, 1.2); eq(old.brightness, 1);
  const mine = G.normalizeSettings({ gfx: 'high', brightness: 1.25, rain: 'light', grain: false }); Save.saveSettings(mine); const back = Save.loadSettings(); eq(JSON.stringify(back), JSON.stringify(mine));
  store.blackwood_settings_v1 = '{not json'; eq(Save.loadSettings().gfx, 'medium'); eq(store.blackwood_save_v1, undefined, 'settings never touch the game save key');
});
await test('Game/World/Player/UI consume the settings: exposure, far plane, pixel ratio, shadows, rain, fog, lightning, grain', () => {
  const g = read('src/core/Game.js'), w = read('src/world/World.js'), p = read('src/player/Player.js'), u = read('src/ui/UI.js');
  ok(/toneMappingExposure = BASE_EXPOSURE \* s\.brightness/.test(g)); ok(/camera\.far = s\.viewDist/.test(g)); ok(/setPixelRatio\(Math\.min\(window\.devicePixelRatio, s\.resolution\)\)/.test(g));
  ok(/this\.player\.setQuality\(s\); this\.world\.setQuality\(s\)/.test(g)); ok(/getElementById\('grain'\)/.test(g));
  ok(/m\.castShadow = sh\.moon/.test(w) && /f\.castShadow = sh\.flash/.test(p)); ok(/this\.rainActive = RAIN_COUNT/.test(w) && /setDrawRange/.test(w)); ok(/if \(this\.fogFull\)/.test(w)); ok(/this\.lightningOn && !this\.bolt/.test(w));
  ok(/f\.map = s\.lighting === 'full'/.test(p));
  for (const id of ['btnApply', 'btnReset', 'setBright', 'setShadows', 'setLighting', 'setRes', 'setDist', 'setFog', 'setRain', 'setGrain', 'setBolt']) { ok(read('index.html').includes(`id="${id}"`), 'html ' + id); ok(u.includes(`'${id}'`), 'ui ' + id); }
});
await test('vegetation shadow distance: Medium limits it, High is unlimited, off/low tiers are consistent, World applies it', () => {
  eq(G.SHADOW.high.vegDist, Infinity); ok(G.SHADOW.medium.vegDist > 0 && G.SHADOW.medium.vegDist < G.SHADOW.medium.ext, 'inside the shadow box'); ok(G.SHADOW.medium.vegDist <= G.SHADOW.high.vegDist);
  for (const k of Object.keys(G.SHADOW)) ok(typeof G.SHADOW[k].vegDist === 'number', k);
  const w = read('src/world/World.js'); ok(/collectShadowCasters\(\) \{/.test(w) && /this\.collectShadowCasters\(\);/.test(w) && /updateShadowCells\(dt, p\) \{/.test(w));
  ok(w.indexOf('this.collectShadowCasters();') > w.indexOf('this.buildForest();'), 'collected after vegetation is built'); ok(/this\.updateShadowCells\(dt, p\);/.test(w)); ok(/this\.vegDist = sh\.vegDist/.test(w));
  ok(/d === Infinity \|\| Math\.hypot/.test(w), 'High restores every cell');
});

const PF = await import(pathToFileURL(path.join(SRC, 'core/Perf.js')).href);
await test('PerfStats: averages, 1% low, ring buffer, and it ignores hitches / first frame / bad input', () => {
  const ps = new PF.PerfStats(100); eq(ps.snapshot(), null); ps.record(0, 5); ps.record(-1, 5); ps.record(NaN, 5); ps.record(2.5, 5); eq(ps.snapshot(), null, 'invalid frames ignored');
  for (let i = 0; i < 99; i++) ps.record(0.010, 4); ps.record(0.100, 9);
  const s = ps.snapshot(); eq(s.frames, 100); ok(Math.abs(s.ms - 10.9) < 0.01, 'avg ms ' + s.ms); ok(Math.abs(s.fps - 1000 / 10.9) < 0.01); ok(Math.abs(s.low1Fps - 10) < 0.01, '1% low = the one 100 ms frame: ' + s.low1Fps); eq(Math.round(s.maxMs), 100); ok(Math.abs(s.cpuMs - 4.05) < 0.01);
  for (let i = 0; i < 300; i++) ps.record(0.020, 1); eq(ps.snapshot().frames, 100, 'ring buffer capped'); eq(Math.round(ps.snapshot().fps), 50); ps.reset(); eq(ps.snapshot(), null);
});
await test('formatPerf shows fps, frame time, cpu, calls, triangles and the preset; tolerates missing info', () => {
  const ps = new PF.PerfStats(); for (let i = 0; i < 10; i++) ps.record(1 / 60, 3.2);
  const t = PF.formatPerf(ps.snapshot(), { calls: 574, triangles: 297448, geometries: 700, textures: 36 }, 'medium');
  ok(/60 fps/.test(t) && /16\.7 ms/.test(t) && /cpu 3\.2 ms/.test(t) && /calls 574/.test(t) && /tris 297k/.test(t) && /preset medium/.test(t) && /\[F3\]/.test(t), t);
  eq(PF.formatPerf(null), 'measuring...'); ok(/calls -/.test(PF.formatPerf(ps.snapshot())));
});
await test('perf readout setting: persisted boolean, not part of any preset, F3 and checkbox wired, frame() records it', () => {
  eq(G.normalizeSettings({}).perf, false); eq(G.normalizeSettings({ perf: true }).perf, true); eq(G.normalizeSettings({ perf: 'yes' }).perf, false);
  eq(G.normalizeSettings({ gfx: 'high', perf: true }).gfx, 'high', 'perf does not turn a preset into custom'); eq(G.applyPreset(G.normalizeSettings({ perf: true }), 'low').perf, true);
  const g = read('src/core/Game.js'); ok(/e\.code === 'F3'/.test(g) && /this\.settings\.perf/.test(g) && /formatPerf\(/.test(g) && /rawDt/.test(g)); ok(read('index.html').includes('id="perf"') && read('index.html').includes('id="setPerf"')); ok(read('src/ui/UI.js').includes("'setPerf'"));
});

await test('rain update no longer allocates a temporary array per drop', () => { const w = read('src/world/World.js'); ok(!/a\.set\(\[x, y, z/.test(w)); });

console.log('Project integrity');
await test('all relative imports resolve and imported names are exported; no unreachable modules', () => {
  const files = []; (function w(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? w(p) : p.endsWith('.js') && files.push(p); } })(SRC);
  const src = {}, exp = {}; for (const f of files) { const s = fs.readFileSync(f, 'utf8'); src[f] = s; const e = new Set();
    for (const m of s.matchAll(/export\s+(?:async\s+)?(?:function\*?|class|const|let|var)\s+([\w$]+)/g)) e.add(m[1]);
    for (const m of s.matchAll(/export\s*\{([^}]*)\}/g)) for (const n of m[1].split(',')) e.add(n.trim().split(/\s+as\s+/).pop()); exp[f] = e; }
  const probs = [];
  for (const f of files) for (const m of src[f].matchAll(/import\s+(?:([\s\S]*?)\s+from\s+)?['"]([^'"]+)['"]/g)) {
    if (!m[2].startsWith('.')) continue; const t = path.normalize(path.join(path.dirname(f), m[2])); const tt = fs.existsSync(t) && t.endsWith('.js') ? t : t + '.js';
    if (!fs.existsSync(tt)) { probs.push('missing ' + path.relative(ROOT, f) + ' -> ' + m[2]); continue; }
    const br = m[1] && m[1].match(/\{([\s\S]*)\}/); if (br) for (const n of br[1].split(',')) { const nm = n.trim().split(/\s+as\s+/)[0]; if (nm && !exp[tt].has(nm)) probs.push(`no export ${nm} in ${path.relative(ROOT, tt)}`); } }
  const reach = new Set([path.join(SRC, 'main.js')]), q = [...reach];
  while (q.length) { const f = q.pop(); for (const m of src[f].matchAll(/['"](\.[^'"]+)['"]/g)) { const t = path.normalize(path.join(path.dirname(f), m[1])); const tt = fs.existsSync(t) && t.endsWith('.js') ? t : t + '.js'; if (src[tt] && !reach.has(tt)) { reach.add(tt); q.push(tt); } } }
  for (const f of files) if (!reach.has(f)) probs.push('unreachable ' + path.relative(ROOT, f));
  eq(probs.join('; '), '');
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);