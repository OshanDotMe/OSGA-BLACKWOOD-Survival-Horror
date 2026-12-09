# BLACKWOOD progress

Stack: Vite + Three.js r160, vanilla JS. Run: `npm install`, `npm run assets:setup` (once), `npm run dev`. Build: `npm run build`.
Say "CONTINUE BLACKWOOD" to resume at the next stage below.

## Architecture (needed to continue)
- `src/core/Game.js` state machine (menu/playing/reading/inventory/hidden/paused/dead), input, interactions, story flags, saves, enemy update loop.
- `src/world/World.js` scene build (ground, road, gate, `hollow()` enterable buildings with hinged doors + optional wall `mat`, generator, police station), lights, rain, `colliders` (AABB list, `h` = blocking height), `interactables` (kinds: pickup/doc/car/door/generator/hide), `blob()` contact shadow, `setQuality(q)`, lightning/thunder. Town and forest are delegated: `buildTown` -> Houses.js, `buildForest` -> Vegetation.js (forest is built LAST so it avoids everything).
- `src/world/Roads.js` road network data (`ROADS`: main/road/lane/trail), ribbon meshes with layered priorities, lamps, utility poles + wires, signs, creek with two bridges, `distToRoad()` / `ZONES` / `roadSamples()` for vegetation and scares. `src/world/Places.js` the 9 expansion places. `NavSystem` (Nav.js) = coarse 1 m outdoor grid + fine 0.25 m patches (town block and every enterable building), bridged through the coarse grid.
- `src/world/Houses.js` exterior dressing (`dress`: roofs gable/hip/flat/lean, windows glass/broken/boarded/open, porch, chimney, decals, fake boarded door on solid houses) and furnished interiors via local-frame layouts (`ENTER` specs; `H.f/wall/floor/decal/wdecal/item`). `SPECS`, `HIDING` exports. `dressHale()` furnishes the Hale house around its existing objects. Add a house = add an entry to `ENTER` (or `SOLID`).
- `src/world/Furniture.js` `Merger` (merges parts per material, bakes vertex-colour grime) and `CAT` furniture catalog. `Vegetation.js` tree/bush/grass variants, instanced per 64 m cell. `Tex.js` shared canvas texture helpers.
- `src/player/Player.js` controller, stamina, flashlight (SpotLight + cookie, `setQuality`, battery flicker).
- `src/enemies/` Enemy (state machine patrol/investigate/chase/search with A* goTo and search plans), Nav (LOS, pushOut, NavGrid A*), Hiding (wardrobes, locker), Director (intensity, spawn, relocation, patrol picks). `src/world/Scares.js` scare director, `src/audio/Ambience.js` positional ambient sounds + silence.
- `src/assets/` AssetManager (manifest + LOD GLBs) and install.js (props, creature GLB swap, named-limb animation).
- `tools/` free offline asset pipeline (`make-procedural.mjs`, Blender optimizer for licensed CC0 downloads). Story/objectives in `src/story/Story.js` (objectives derived from flags).
- Tuning constants: `HEMI`, `MOON` at top of World.js; exposure in Game.js constructor; flashlight base intensity 650 in Player.update.

## Stage 1 (graphics/lighting): DONE, not browser-tested
- Exposure 1.1 -> 1.3; fog lighter and thinner (exp2 0.027) with slow density breathing; sky/fog colour matched.
- Hemisphere light up, moon directional light with player-following snapped shadow frustum (shimmer-free); shadows off on Low.
- Procedural night-sky environment map (PMREM) for soft reflections/fill; wet-road material.
- Bump relief on walls/wood/floor; ground has 96x96 vertex-colour patches + bump.
- Contact-shadow blobs under car, generator and placed props.
- Street lamps brighter, longer reach (physically based units).
- Flashlight: stronger cookie spot (core + soft edge), shadows, eased on/off, battery sag/flicker/death stages, range shrinks with battery, beam lag + walking sway.
- Distant lightning flashes with delayed thunder.

## Files changed in Stage 1
World.js, Player.js, Game.js (4 small edits), install.js (1 line), this file.

## Known risks / bugs
- Brightness values were set without running a browser: verify and tune HEMI/MOON/exposure/flashlight 650.
- Moon shadow + flashlight shadow + env map cost GPU time; use Settings > Graphics Low/Medium if FPS drops.
- Phase 3 placeholder creature arms swing backward when chasing (cosmetic, Enemy.js).
- No medkits/weapons yet; health never regenerates.

## Stage 2 (environment and interiors): DONE, not browser-tested
- Vegetation: 3 pine, 2 oak, 2 birch, 3 dead-tree variants (branches, roots, broken tops), bushes, dead shrubs, ~2,600 grass tufts; random scale/rotation/tint; instanced per cell; trunk colliders only.
- Town: all 12 houses now differ (6 wall tints, 4 roof types, porches, chimneys, broken/boarded/open windows, damaged boarded front doors, peeling/crack/stain decals, grimy skirting).
- Interiors: 6 enterable houses (Hale + 5 new), each with its own layout, partitions, floors (tile/carpet), 20+ furniture types, blood trails, handprints, scratches, scattered papers/toys, fallen chairs.
- New clues: documents kitchenNote, childDiary, lectureNotes, polaroid, radioLog (link to Hale journal/brother); 5 extra batteries; 2 extra wardrobe hiding spots (4 total hiding places).
- Files changed: World.js (hooks, hollow `mat`), Hiding.js (+HIDING), Story.js (+5 docs). New: Tex.js, Furniture.js, Vegetation.js, Houses.js.
- Headless checks passed: every item/door/hiding exit reachable (flood fill, all doors open), docs exist, 6 distinct interiors, 243 static meshes (~41k tris) + 118 instanced meshes (~200k instanced tris).

## Known risks / bugs (Stage 2)
- Never viewed in a browser: check tree look, interior darkness, grass alpha edges, FPS (grass/bushes are the first thing to cut: lower counts in Vegetation.js `spawn`/NG).
- All houses share a 9x11 footprint (variety is roof/colour/porch/damage/interior, not floor plan). No curtains yet. Interiors are dark by design (flashlight; no interior lights).
- Solid houses (6) still cannot be entered (fake boarded door). Trees from Phase 4 GLB `deadtree` props still placed along the road.
- Enemy waypoints are street-only; it does not patrol inside houses yet (Stage 4).

## Stage 3 (items and The Listener): DONE, not browser-tested
- Items (`src/world/Items.js`): modelled D-cell battery, battery pack, brass key, glass fuse, medkit, papers, polaroid. Each pickup has a soft pulsing glow (brighter when looked at, culled beyond 12 m), a spark burst and a suitable sound on pickup.
- Gameplay added: battery pack (+2 batteries, 1 in police office), medkits (2 placed: bathroom sink in house r2, police desk) used from the inventory for +40 health. `inv.medkits` is saved/loaded.
- The Listener redesign (`buildListener` in tools/make-procedural.mjs, 3.2 m tall = 1.9x the player): arms reach the ankles, exposed ribs/spine, wounds and stitches, bone spurs, clawed hands, no eyes, face splits open down the middle with teeth. 4,498/2,214/1,152 tris (LOD0/1/2). 14 named joint nodes (legL shinL legR shinR torso chest neck head faceL faceR armL foreL armR foreR).
- Animation (`animate()` in src/assets/install.js, procedural, no skeleton): breathing, idle head drift and twitches, walk and run cycles with knee/elbow folding, spine twist, head lag when turning, face opening (wider when hunting), attack lunge with arms rearing up. Falls back to simple sway for downloaded models without named joints.
- Reach: `attackRange: 2.0` set in Game.spawnStalker. Files changed: World.js (addItem, highlight/spark, glow update, police items), Houses.js (+medkit), Game.js (pickups, medkit, pickupFx, highlight), UI.js (medkit button), install.js (rig), tools/make-procedural.mjs, tools/assets.config.json (height 3.2), listener GLBs + manifest. New: Items.js.
- Tests: 33 headless checks (models, node presence per LOD, item meshes, glow/sparks, pickup + medkit logic, inventory button, animation states) plus all earlier suites pass; npm run build passes.

## Known risks / bugs (Stage 3)
- Never viewed in a browser: check creature silhouette/scale, item readability in the dark, glow strength, FPS.
- The placeholder creature in Enemy.js (used only if the GLB fails to load) is unchanged and shorter.
- The creature is taller than 2.4 m doorways: it can clip door frames visually (it only patrols streets so far).
- Items are small (battery ~14 cm): rely on the glow to be found in the dark.
- Health still never regenerates except via medkits.

## Stage 4 (AI, scares, audio): DONE, not browser-tested
- Navigation (`NavGrid` in src/enemies/Nav.js): 0.25 m walkable grid over the town, A* with string-pulling, flood-filled reachable region (goals snap into it, unreachable goals rejected instantly), doors the creature cannot open (key/power locks) block their doorway cells (`Game.syncNavDoors`). Paths avg ~2-5 ms, worst ~30 ms in the headless benchmark.
- Creature AI (src/enemies/Enemy.js): patrols 27 nodes (street, outside + inside of every enterable house, generator, police office) via A*, opens ordinary doors, follows you through doorways, heads for your last known spot plus a little along your last direction (never your exact position), search plan = last known spot -> nearby wardrobes/lockers (inspects them, finds a hidden player ~45-80% of the time, always if it saw you hide) -> random reachable points.
- Director (src/enemies/Director.js): intensity 0.2 -> 1 from story flags + time; scales chase speed 4.3-5.0, hearing x0.85-1.25, search time 9-18 s, vision. Spawns the creature ~25 s after the gate. If it has been away 110 s (45 s late) it is relocated 30-58 m from you out of sight, or sent your way with a vague target if you are beyond the town / it is visible far away. Never placed on top of you.
- Noise: sprinting, doors, pickups, torch clicks, generator, falling objects and now creaking floors inside houses (about 1 step in 5, loud when sprinting) all alert it.
- Scares (src/world/Scares.js): window figures, street apparition, passing figure, door opens/slams, falling object (crash noise attracts the creature), whisper-then-figure behind you, blackout, sudden silence then slam. Cooldown 100 s -> 45 s with intensity, per-type fatigue, never one of the last two types, never while hunted. Apparitions vanish when looked at, approached or after a few seconds; they never hurt.
- Audio (src/audio/Ambience.js + EnemyAudio): positional knocking, scratching, creaks, distant footsteps, screams, whispers, breathing, slams, crashes; screams/whispers/breathing only as intensity rises; sudden silence mutes the ambient bus (`audio.amb`) with a faint ring.
- Storytelling: blood trail and abandoned suitcase, shoe and teddy bear near the gate (`streetClues` in Houses.js), on top of Stage 2 interior clues.
- Files changed: Nav.js, Enemy.js, Game.js, World.js (blackout), Houses.js (WINDOWS, HOUSES, inAnyHouse, streetClues), AudioSys.js (ambient bus). New: Director.js, Scares.js, Ambience.js.
- Tests: 33 headless checks (reachability of all patrol nodes, locked-door blocking, hunting into a closed house, hiding-spot search statistics, director ramp/spawn/relocation, 4 simulated hours of scares, ambient scheduling, Game integration) pass 20/20 runs; all earlier suites and npm run build pass.

## Known risks / bugs (Stage 4)
- Never played in a browser. All sounds are synthesised and unheard by me: tune volumes/timbres (Ambience.js), scare timing (Scares.js cooldown) and difficulty (Director.js numbers) by playing.
- Apparitions use the static Listener model (or a plain black figure if the GLB is missing); the "passing" scare is a moving figure, not a cast shadow.
- Creature state is not saved: loading a save re-spawns it at a patrol node; it only spawns after the gate. The creature does not patrol before the gate.
- Creature is taller than doorways (visual clipping). Players outside the town grid (back at the car) are chased by straight-line steering only.
- Difficulty levels from the original brief are not implemented (Director constants are the single place to add them).


## Roadmap (new, from the user's brief): Stages 5-9
5 Expand the world (DONE) - 6 Building variety & exploration - 7 Loot, medicine & health - 8 Graphics, settings & performance (brightness slider, Low/Medium/High/Ultra) - 9 Expanded story & final ending.
Rules: one stage per execution, minimal edits, no full-file prints, run npm run build + relevant tests, update this file.

## Stage 5 (expand the world): DONE, not browser-tested
- World grew from ~200x170 m to ~350x380 m (bounds x +-176, z -282..98). Original town, road and all earlier systems untouched.
- Road network (Roads.js): 20 roads/trails, one connected system with junctions and 4+ independent loops (alternative routes). Main street junctions with a cross road at z=0; West/East Back Roads and a North Street loop the town; 4 alleys cut through between houses; Hospital Road (N), Mill Road (W), Quarry Road (E, crosses a creek on a bridge), Church Lane (NW), gravel lanes, forest trails (hunter's cabin loop, camp, bunker). South arrival road extended to the checkpoint at z=82.
- Creek (x=74, N-S, 356 m) with colliders, a road bridge and a footbridge: splits the east side into a bridged area (camp, quarry road, container yard).
- 9 places (Places.js), each with clearing, patrol nodes, clue/loot: military checkpoint, gas station (+enterable shop), sawmill (+office), church (enterable, pews, confessional hiding place) + graveyard with open grave, hunter's cabin (hidden, wardrobe hiding place), scout camp, container yard (maze corridors), locked hospital (interior reserved for a later chapter, needs `hospitalKey`), bunker hatch (Lazarus Shaft 3).
- 4 new enterable buildings (church, gasShop, millOffice, cabin) via `enterable()` in Houses.js (reuses exterior dressing + interior layouts); 8 new documents; 6 batteries, 1 battery pack.
- Vegetation now covers the whole map, avoids roads/trails/clearings, grass grows along roads; trees/bushes cells 110 m (274 instanced meshes). 40 GLB prop placements along roads/places (config); install.js nudges a prop aside or skips it if something already stands there.
- Navigation: `NavSystem` replaces the single grid; creature reaches all 83 patrol nodes, every item and every place from the arrival road (paths avg ~1.5 ms, max ~30 ms headless). Director spawn/relocation use the larger map; scares' street apparition works on any road.
- Files created: Roads.js, Places.js. Modified: World.js, Houses.js (exports, `enterable`, `registerBuilding`, `BUILDINGS`), Vegetation.js, Nav.js (`NavSystem`, lazy region fix), Enemy/Director/Scares/Game (nav + spawn tweaks), Player.js (bounds), install.js, Story.js (+8 docs), tools/assets.config.json (+28 placements), manifest.json.
- Tests: s6 (new, 16 checks: road connectivity/loops, vegetation off roads, places, bounds, navigation reach of all nodes/items/places, prop placements) + all earlier suites updated for the bigger world (s2 8, s3 33, s4 33, smoke 14, itest 15) pass; npm run build passes. Bugs found and fixed on the way: lazy reachable-region snapping returned nothing for the first path; south road overshot the bounds; bunker trail was unconnected; 6 bad prop placements.

## Known risks / bugs (Stage 5)
- Never viewed in a browser. 274 instanced meshes + 369 static meshes: watch FPS (Stage 8 adds LOD/quality tiers). First thing to cut: counts in Vegetation.js (`spawn` calls, `NG`).
- The world is flat (no terrain height); the creek is a flat strip with colliders. Roads use polygon offset for layering: check for z-fighting at junctions from a distance.
- New buildings are mostly single-room placeholders (Stage 6 adds variety); hospital interior and bunker are story hooks for Stage 9. Signposts/places are not yet tied to objectives.
- Creature relocation band (30-58 m) and patrol picks were tuned for the town; on the big map it can be far from you for long stretches (the director sends it your way after 45-110 s).
- Fine nav patches exist only for the town and enterable buildings; props placed at runtime by install.js are not in the nav grids (they are small).

## Stage 6 (building variety & exploration): DONE, not browser-tested
- Floor heights (new): `world.surfaces` + `World.floorY(x,z,y)` (ramps and slabs, step-up limit 0.75 m); `Player.ground` follows stairs and floors and falls off edges; colliders may carry `y0` (base height): the player ignores colliders above/below him, the creature ignores `y0 > 1` colliders (NavGrid, pushOut, hasLOS) and cannot see or hit a player at y > 1.4 (it still hears him and investigates below).
- Houses.js: `buildStorey` (upper-floor slab with stairwell, 14-step staircase, banister, railings, walkable surfaces), `H.level(base)` to furnish upper floors, partitions stop under the floor above, second window row when `storeys === 2`, `H.pos`/`H.interact`, `FLOOR = 3.1`.
- Buildings.js (new): 9 buildings along West/East Back Road, doors facing the road: general store, pharmacy (locked), Marsh two-storey house, garage (locked), small cottage (west); diner, doctor's house (large, multi-room, locked), Keller two-storey house, radio shack (east). Footprints 6x5 to 14x10, flat/hip/gable/lean roofs, porches, tints; every interior differs; 9 new furniture types in `CAT` (stool, booth, register, workbench, metal shelf, tyres, drum, radio, medicine cabinet, car). Short driveway lanes (`drive_*`) join them to the roads; scout trail rerouted between the east buildings.
- Locks and puzzles: diner register -> `pharmacyKey` -> pharmacy (`doctorKey`, 2 medkits, battery pack, log) -> doctor's house (file with the Lazarus/Subject 31 story hook, medkit). Keller house upstairs -> `garageKey` -> garage (battery pack, mechanic's log). Radio shack: the radio needs one of YOUR batteries (consumed once, remembered in `taken`), plays `radioMessage` and its noise (radius 28) draws the creature. Hospital stays locked (no `hospitalKey` exists yet).
- Content: 9 new documents, 3 keys (with models/names/glow), 10 batteries, 2 battery packs, 3 medkits, 3 more hiding wardrobes (Marsh, doctor's house, Keller; ground floor only).
- Tests: s7 (new, 22 checks): variety, no building on a road/overlapping, stairs rise 0 -> 3.1, real Player climbs/descends smoothly and is kept in by railings, collider base heights, creature below cannot see or hit a player upstairs, all upstairs items reachable from the landing, stair foot reachable from the road, key chain solves in order, radio logic. Earlier suites updated for the bigger world and pass (s6 16, s4 33, s3 33, s2 8, smoke 14, itest 15); npm run build passes. Bug found and fixed: TV stands blocked the stair entrances.
- Files created: Buildings.js. Modified: Game.js (radio), Enemy.js, Nav.js, Player.js, Story.js (9 docs + key names), Houses.js, Items.js (key models), Places.js, Roads.js, World.js (floorY), tools/assets.config.json (one sedan moved), manifest.json.

## Known risks / bugs (Stage 6)
- Not seen in a browser. Static meshes grew from 369 to 578 (each building adds exterior/interior/wall meshes): the first thing for Stage 8 to profile (merge hollow walls, LOD, culling).
- The creature stays on the ground floor, so upper floors act as a partial refuge (it hears you and waits below). If that feels too safe: let it follow onto stairs (needs vertical navigation) or add a noise penalty upstairs.
- Loot (batteries, packs, medkits) was placed by hand for exploration; Stage 7 must rebalance it.
- Upstairs rooms are all reached through one staircase per house; no attic/basement, no second storey on shops.
- Long paths now peak at ~50 ms (headless) for far cross-map routes.

## Next: STAGE 7 - Loot, medicine & health system
Add survival items with recognizable 3D models (medical kits already exist: `inv.medkits`, +40 health via `Game.useMedkit`; add bandages, pain relief, other health supplies, more battery/supply types), balanced loot spawning (not random everywhere; reuse the placed item points and loot tables per building type), healing amounts per item type, useful pickup feedback (reuse `pickupFx`, toasts, glow), prevention of over-healing and inventory exploits, full integration with the existing inventory, UI (`UI.showInventory`) and save/load (`Game.save`, `inv` object). Do not create a second inventory or health system.