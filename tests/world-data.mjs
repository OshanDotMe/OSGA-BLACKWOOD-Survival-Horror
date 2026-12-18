// World-data safety net: roads, buildings, doors, locks, items and navigation of the REAL world built headlessly.
// Run: node tests/world-data.mjs   (also part of `npm test`). Guards the visual overhaul: material, road, building and
// Listener work must not silently change where things are or whether the creature and the player can get there.
import fs from 'fs';
import { buildWorld, SRC } from './helpers/headless.mjs';
let pass = 0, fail = 0; const known = [];
const test = async (name, fn) => { try { await fn(); pass++; console.log('  ok   ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + (e && e.message)); } };
const eq = (a, b, m = '') => { if (a !== b) throw new Error(`${m} expected ${b}, got ${a}`); };
const ok = (c, m = 'assertion failed') => { if (!c) throw new Error(m); };
const t0 = performance.now();
const { world, H, R, nav } = await buildWorld();
console.log(`world built headless in ${Math.round(performance.now() - t0)} ms: ${world.colliders.length} colliders, ${world.interactables.length} interactables, ${Object.keys(world.doors).length} doors, ${R.ROADS.length} roads`);
const WIDTH = { main: 7, road: 6, lane: 4.5, trail: 2.4 };
const roads = R.ROADS, play = roads.filter(r => r.render !== false || r.id === 'old');
const polylines = new Map(roads.map(r => [r.id, R.sample(r)]));

console.log('Roads');
await test('road ids are unique, types are known, points are finite, no zero-length segments', () => {
  eq(new Set(roads.map(r => r.id)).size, roads.length, 'duplicate road ids');
  for (const r of roads) { ok(WIDTH[r.type], `${r.id}: unknown type ${r.type}`); const p = polylines.get(r.id); ok(p.length >= 2, `${r.id}: too few points`);
    for (let i = 0; i < p.length; i++) { ok(Number.isFinite(p[i].x) && Number.isFinite(p[i].z), `${r.id}: non-finite point`); if (i) ok(p[i].distanceTo(p[i - 1]) > 1e-6, `${r.id}: zero-length segment`); } }
});
const distPtSeg = (px, pz, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / l2)); return Math.hypot(px - (a.x + t * dx), pz - (a.z + t * dz)); };
const distToRoadPoly = (px, pz, id) => { const p = polylines.get(id); let d = 1e9; for (let i = 1; i < p.length; i++) d = Math.min(d, distPtSeg(px, pz, p[i - 1], p[i])); return d; };
await test('the road network is one connected piece (every road touches another within its own width)', () => {
  const ids = play.map(r => r.id), adj = new Map(ids.map(i => [i, new Set()]));
  for (const A of play) for (const B of play) { if (A.id === B.id) continue; const lim = WIDTH[A.type] / 2 + WIDTH[B.type] / 2 + 0.75, pa = polylines.get(A.id);
    if ([pa[0], pa[pa.length - 1]].some(e => distToRoadPoly(e.x, e.z, B.id) <= lim)) { adj.get(A.id).add(B.id); adj.get(B.id).add(A.id); } }
  const seen = new Set(['old']), q = ['old']; while (q.length) { const c = q.pop(); for (const n of adj.get(c)) if (!seen.has(n)) { seen.add(n); q.push(n); } }
  const lost = ids.filter(i => !seen.has(i)); eq(lost.join(','), '', 'disconnected roads');
});
await test('distToRoad: zero on the centre line, grows with distance, spawn is on the main road', () => {
  ok(R.distToRoad(0, 44) < 0.5, 'spawn not on the road'); ok(R.distToRoad(0, -60) < 0.5); ok(R.distToRoad(0, -150) < 4, 'hospital road');
  ok(R.distToRoad(30, 44) > 20); const a = R.distToRoad(12, 0), b = R.distToRoad(20, 0); ok(b >= a, 'distance must not shrink moving away');
  ok(R.roadSamples().length > 100, 'segment samples');
});
await test('exports the old road code and vegetation depend on are still there', () => {
  for (const k of ['ROADS', 'ZONES', 'CREEK_X', 'sample', 'distToRoad', 'roadSamples', 'buildRoads']) ok(k in R, 'missing export ' + k);
  ok(R.ZONES.every(z => Number.isFinite(z.x) && Number.isFinite(z.z) && z.r > 0), 'zones');
});
await test('baseline: the road list has not changed unintentionally', () => {
  eq(roads.map(r => r.id).sort().join(','), ['alleyE1', 'alleyE2', 'alleyW1', 'alleyW2', 'church', 'cross0', 'drive_cottage', 'drive_diner', 'drive_doctor', 'drive_garage', 'drive_keller', 'drive_marsh', 'drive_pharmacy', 'drive_radio', 'drive_store', 'eastBack', 'gasLane', 'hospital', 'mill', 'north', 'old', 'quarry', 'south', 'trailBunker', 'trailCamp', 'trailCampN', 'trailHunter', 'trailLoop', 'westBack'].join(','), 'road ids');
});
{ const old = roads.find(r => r.id === 'old'), south = roads.find(r => r.id === 'south'); known.push(`KNOWN ISSUE (road continuity): the original main road is drawn as an 8 m plane in World.buildRoad but the ribbons joined to it are ${WIDTH[south.type]} m wide (${old.id}/${south.id}); roads are separate overlapping strips at junctions. Phase 2 fixes this.`); }

console.log('Buildings and doors');
const BU = H.BUILDINGS, HO = H.HOUSES.filter(h => !BU.some(b => b.id === h.id));   // HOUSES also lists the 13 special buildings; HO = the 5 original town houses
await test('every building and house has a unique id and a door of the same id', () => {
  const ids = [...BU, ...HO].map(b => b.id); eq(new Set(ids).size, ids.length, 'duplicate building ids');
  for (const id of ids) ok(world.doors[id], 'no door for ' + id);
  eq(BU.length, 13, 'building count'); eq(HO.length, 5, 'house count'); eq(Object.keys(world.doors).length, 21, 'door count (18 buildings + hale, police, hospital)');
});
const rectDist = (x, z, b) => Math.hypot(Math.max(b.cx - b.w / 2 - x, 0, x - (b.cx + b.w / 2)), Math.max(b.cz - b.d / 2 - z, 0, z - (b.cz + b.d / 2)));
await test('building footprints do not overlap each other or lie on a road', () => {
  for (let i = 0; i < BU.length; i++) for (let j = i + 1; j < BU.length; j++) { const a = BU[i], b = BU[j];
    ok(!(Math.abs(a.cx - b.cx) < (a.w + b.w) / 2 && Math.abs(a.cz - b.cz) < (a.d + b.d) / 2), `${a.id} overlaps ${b.id}`); }
  for (const b of BU) for (const r of play) { const p = polylines.get(r.id), hw = WIDTH[r.type] / 2;
    for (let i = 1; i < p.length; i++) for (let s = 0; s <= 1; s += 0.05) { const x = p[i - 1].x + (p[i].x - p[i - 1].x) * s, z = p[i - 1].z + (p[i].z - p[i - 1].z) * s;
      ok(rectDist(x, z, b) >= hw - 0.05 || r.id.startsWith('drive') || r.id === 'gasLane', `${b.id} lies on road ${r.id}`); } }
});
await test('houses: inAnyHouse() is true inside every house and false on the main road', () => {
  for (const h of HO) ok(H.inAnyHouse(h.cx, h.cz), `inAnyHouse false in ${h.id}`);
  for (const z of [40, 0, -60, -100]) ok(!H.inAnyHouse(0, z), 'road counted as a house at z=' + z);
});
await test('every door has finite geometry and sits on its building wall', () => {
  for (const [id, d] of Object.entries(world.doors)) { const c = d.collider; ok(c && c.minX < c.maxX && c.minZ < c.maxZ && [c.minX, c.maxX, c.minZ, c.maxZ].every(Number.isFinite), `${id}: bad collider`); ok(d.pivot && Number.isFinite(d.pivot.position.x), `${id}: bad pivot`); ok(Number.isFinite(d.openAngle) && d.openAngle !== 0, `${id}: openAngle`); }
  for (const b of BU) { const d = world.doors[b.id].pivot.position, wallX = b.cx + (b.door === 'e' ? 1 : -1) * b.w / 2; ok(Math.abs(d.x - wallX) < 1.6 && Math.abs(d.z - b.cz) < b.d / 2 + 0.6, `${b.id}: door ${d.x.toFixed(1)},${d.z.toFixed(1)} is not on its ${b.door} wall (x=${wallX})`); }
  for (const h of HO) { const d = world.doors[h.id].pivot.position; ok(Math.hypot(d.x - h.cx, d.z - h.cz) < 9, `${h.id}: door too far from the house centre`); }
});
await test('doors start closed; locked doors list only known lock kinds, and every key item exists in the world or the story', () => {
  const keys = new Set(); for (const [id, d] of Object.entries(world.doors)) { ok(d.open === false, id + ' starts open'); if (d.lock) { ok(d.lock.key || d.lock.power, id + ': empty lock'); if (d.lock.key) keys.add(d.lock.key); } }
  eq([...keys].sort().join(','), 'doctorKey,garageKey,hospitalKey,houseKey,pharmacyKey', 'lock keys');
  const text = ['story/Story.js', 'core/Game.js', 'world/World.js', 'world/Places.js', 'world/Buildings.js', 'world/Houses.js'].map(f => fs.readFileSync(`${SRC}/${f}`, 'utf8')).join('\n');
  const pick = new Set(world.interactables.filter(i => i.kind === 'pickup').map(i => i.item));
  for (const k of keys) ok(pick.has(k) || new RegExp(`['"]${k}['"]`).test(text), `key ${k} is never given`);
  eq([...keys].filter(k => pick.has(k)).length >= 4, true, 'at least four keys are placed as pickups');
});
await test('every locked door has a door interactable pointing at it, and ids are unique', () => {
  const ids = world.interactables.map(i => i.id); eq(new Set(ids).size, ids.length, 'duplicate interactable ids');
  for (const id of Object.keys(world.doors)) ok(world.interactables.some(i => i.kind === 'door' && i.doorId === id), 'no interact for door ' + id);
});

console.log('Navigation');
await test('collision boxes are sane and nothing blocks the spawn or the main road', () => {
  for (const c of world.colliders) ok([c.minX, c.maxX, c.minZ, c.maxZ, c.h].every(Number.isFinite) && c.minX < c.maxX && c.minZ < c.maxZ && c.h > 0, 'bad collider ' + JSON.stringify(c));
  const blocked = (x, z) => world.colliders.some(c => x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ && c.h > 0.4 && !Object.values(world.doors).some(d => d.collider === c));
  ok(!blocked(0, 44) && !blocked(0, 40), 'spawn blocked');
});
await test('spawn and the town centre are walkable and connected', () => {
  ok(nav.canReach(0, 44), 'spawn'); ok(nav.canReach(0, -60), 'town centre'); const p = nav.findPath(0, 44, 0, -60); ok(p && p.length, 'no path spawn -> town');
});
await test('every building and house can be entered: outside the door reaches inside', () => {
  const bad = [];
  for (const b of BU) { const e = b.door === 'e' ? 1 : -1; if (!nav.findPath(b.cx + e * (b.w / 2 + 4), b.cz, b.cx, b.cz)) bad.push(b.id); }
  for (const h of HO) { const e = h.door === 'e' ? 1 : -1; if (!nav.findPath(h.cx + e * 6, h.cz, h.cx, h.cz)) bad.push(h.id); }
  eq(bad.join(','), '', 'buildings with no path from the door to the inside');
});
await test('the creature can walk from the spawn road to every building door', () => {
  const bad = []; for (const b of BU) { const e = b.door === 'e' ? 1 : -1; if (!nav.findPath(0, 44, b.cx + e * (b.w / 2 + 4), b.cz)) bad.push(b.id); }
  eq(bad.join(','), '', 'unreachable from spawn');
});
await test('every ground-floor item and every patrol node is reachable', () => {
  const miss = world.interactables.filter(i => i.pos.y < 2.5 && i.kind !== 'door' && !nav.canReach(i.pos.x, i.pos.z)).map(i => i.id);
  eq(miss.join(','), '', 'unreachable items'); const pm = world.patrolNodes.filter(p => !nav.canReach(p[0], p[1])); eq(pm.length, 0, 'unreachable patrol nodes');
  ok(world.patrolNodes.length >= 40, 'patrol nodes ' + world.patrolNodes.length);
});
await test('items: ids unique, inside the world, sane height, loot present', () => {
  for (const i of world.interactables) ok(Number.isFinite(i.pos.x) && Math.abs(i.pos.x) < 200 && i.pos.z < 110 && i.pos.z > -290 && i.pos.y > -0.5 && i.pos.y < 6, `${i.id} out of range ${i.pos.toArray()}`);
  ok(world.interactables.filter(i => /^loot_/.test(i.id)).length >= 30, 'loot items'); ok(world.interactables.some(i => i.id === 'start_bandage'));
});

console.log('Materials in the real world');
const MT = await import('file://' + SRC + '/world/Materials.js');
await test('the built world uses the material library: ground, roads, walls, roofs and interiors, with world-space UVs', () => {
  const slots = new Set(); let withFlag = 0, noUV = 0;
  world.scene.traverse(o => { if (o.isMesh && !Array.isArray(o.material) && o.material.userData && o.material.userData.slot) { slots.add(o.material.userData.slot); withFlag++; if (!o.geometry.attributes.uv) noUV++; } });
  for (const k of ['grass', 'asphalt', 'gravel', 'dirt', 'plaster', 'brick', 'concrete', 'wood', 'roof']) ok(slots.has(k), 'slot not used anywhere: ' + k);
  ok(withFlag > 200, 'meshes using library materials: ' + withFlag); eq(noUV, 0, 'library meshes without uv'); ok(world.uvStats && world.uvStats.meshes > 200, 'world uv pass: ' + JSON.stringify(world.uvStats));
  const st = MT.materials.stats(); ok(st.slots >= 9 && st.estimatedMB < 80, JSON.stringify(st)); console.log('       (library: ' + JSON.stringify(st) + ')');
});
await test('ground and roads: the ground uses the grass material with vertex colours; main roads have a paint overlay; roads never cast shadows', () => {
  let ground = null, marks = 0, roadMeshes = 0;
  world.scene.traverse(o => { if (!o.isMesh) return; const m = o.material; if (m && m.userData && m.userData.slot === 'grass' && m.vertexColors) ground = o; if (m && m.transparent && m.map && m.polygonOffsetFactor === -4) marks++; if (m && m.userData && m.userData.slot === 'asphalt') { roadMeshes++; ok(m.userData.noShadow, 'asphalt must be noShadow'); } });
  ok(ground, 'ground mesh'); ok(marks >= 2, 'paint overlays (old road + ribbons): ' + marks); ok(roadMeshes >= 2, 'asphalt meshes');
  const g = ground.geometry.attributes.uv; ok(g && Math.abs(g.getX(1) - g.getX(0)) < 20, 'ground uv is world-scaled, not 0..1 stretched over 400 m ... got ' + (g.getX(1) - g.getX(0)).toFixed(1));
});
await test('the world is still navigable and unchanged after the material change (counts and colliders)', () => {
  eq(world.colliders.length, 1489, 'colliders'); eq(world.interactables.length, 127, 'interactables'); eq(Object.keys(world.doors).length, 21, 'doors');
});

console.log('\nKnown issues recorded (not failures):'); known.forEach(k => console.log('  - ' + k));
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);