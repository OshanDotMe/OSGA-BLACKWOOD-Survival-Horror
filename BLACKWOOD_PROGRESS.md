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
Rules: one stage per execution, minimal edits, no full-file prints, run npm run build + `node tests/regression.mjs`, update this file.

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

## Stage 7 (loot, medicine & health): DONE (completed after a source audit), not browser-tested
- One supplies table (`src/core/Supplies.js`) drives everything: bandage +15, painkillers +30 over 12 s, canned food +10 health and +40 stamina, medkit +50 (was +40). Stored in `inv.supplies`; the old plain `inv.medkits` was removed and old saves migrate (`migrateInv`).
- Anti-exploit rules: carry caps (bandage 6, painkillers 4, food 6, medkit 3, batteries 8); at the cap an item stays in the world; nothing is used when it would be wasted (`minMissing`: 5/10/5/25 health); use cooldowns (1.2-2.5 s); painkillers do not stack; healing clamps at 100; nothing works when paused/dead/in menus; using supplies makes a little noise (2-4) that the creature can hear; regeneration is saved and reset on death/new game.
- Use: inventory (Tab) lists every supply with count and effect (greyed out when unusable); **H** quick-heals with the supply that fits the missing health best (largest heal that does not overshoot, else the smallest).
- Models and feedback: new 3D models for bandage (gauze roll), painkillers (pill bottle), canned food (tin) plus the existing medkit; each has its own glow colour and pickup sound; pickup toast shows effect, count/cap and the H hint; a green screen pulse on use (`Overlay.heal`); toast when painkillers wear off.
- Balanced loot (`src/world/Loot.js`): 47 hand-placed slots (counters, drawers, floors, outdoor crates) in every building and place are resolved through per-location tables (residential, kitchen, bathroom, bedroom, store, pharmacy, garage, office, outdoor) under global budgets (bandage 14, painkillers 7, food 10, extra medkit 2, battery 8, pack 2), a cap of 2 healing items per building, and minimum guarantees (8 bandages, 4 painkillers, 6 food). Deterministic seed (same loot every run, saves stay valid). Currently 38 items placed (~790 health of healing in the whole world, about 26 creature hits). Story loot (keys, documents, hand-placed batteries/medkits) is untouched.
- Inventory (Tab): `UI.showInventory` builds one button per entry of the SUPPLY table (bandage, painkillers, canned food, medkit; text `Name xN/cap (use, effect)`), greyed out when none left, not hurt enough (`minMissing`) or painkillers still working. `UI.refreshInventory()` re-renders the open inventory; `Game.useSupply`/`quickHeal` call it, and `Supplies.tick` calls it when painkillers wear off.
- Healing feedback: `Overlay.heal()` (soft green vignette pulse, cleared by `Overlay.reset`) is called by `useSupply`.
- `tests/regression.mjs` (new, 27 checks, pure Node, fake DOM, no browser): SUPPLY table, `migrateInv`, caps, heal/clamp/minMissing/cooldown, painkiller regen (no stacking, wear-off, no overshoot), stamina from food, blocked states, `quickHeal`, loot budgets/minimums/determinism/2-healing-items-per-building/economy band, inventory buttons and disabled states, click handlers, refresh, `Overlay.heal`, Game wiring, no `inv.medkits` left, item models/glow, import graph and unreachable modules. Mutation-checked: breaking minMissing, caps, `Overlay.heal`, the button handler, the H refresh, loot budgets and regen overshoot each makes it fail.
- Files created: src/core/Supplies.js, src/world/Loot.js, tests/regression.mjs. Modified: Game.js, UI.js, Overlay.js, Items.js, Houses.js (H.loot + slots), Buildings.js, Places.js, World.js (lootSlot + buildLoot call).
- Stage 7 completion fix (audit): UI.js (supply buttons, `refreshInventory`), Overlay.js (`heal`), Game.js (2 wrappers), Supplies.js (regen cannot overshoot on a long frame; refresh on wear-off), new tests/regression.mjs. Removed unused duplicate files src/enemies/Scares.js (broken import) and src/enemies/Ambience.js (the live ones are src/world/Scares.js and src/audio/Ambience.js). Supplies.js, Loot.js and the test are now tracked in git.

- Gameplay-integration check (headless Chromium against the built game, GPU drawing switched off in the page because the sandbox's software WebGL crashes the tab): world builds with 47 loot slots and 35 supply pickups (12 bandage, 10 canned food, 7 painkillers, 6 medkit) with visible meshes; facing one shows `[E] Take the bandage`; a real keydown E collects it (toast, `inv.supplies` updated); Tab opens the inventory panel (visible, 5 buttons); H heals and refreshes the panel; the HUD strip updates. Finding: the nearest loot is 34 m from the spawn (inside a building) and most is 59-150 m away, the item glow was faint (0.16-0.26 opacity, 12 m range) and nothing on screen showed supplies, so it was easy to see none of it.
- Discoverability fixes: starter supplies `start_bandage` and `start_food` (existing item types) next to the first battery on the arrival road (World.js); supply glows are larger (1.0 vs 0.55), brighter and visible from 20 m (was 12 m); always-visible HUD strip (bottom right, `#supplies`, drawn by `UI.supplyHud`) showing each supply count (dimmed at 0) and the `[H] heal [Tab] inventory` hint.
- Could NOT be verified: how the 3D scene looks (screenshots time out in the sandbox), whether pressing E crashes the tab with real rendering (it crashed the software-GL headless tab twice; the same pickup effect code is used for batteries, and with drawing off the pickup worked), audio, pointer lock, real mouse/keyboard feel.

## Known risks / bugs (Stage 7)
- Not seen in a browser: check the inventory layout (4 supply buttons + battery + key items) and the new bottom-right HUD strip, the green pulse, H feel, and whether the loot feels too generous or too scarce (tune `BUDGET`/`TABLES` in Loot.js and `SUPPLY` in Supplies.js).
- Medkit healing was raised from +40 to +50 to differentiate it from the new items.
- Battery cap of 8 is new (it was unlimited): extra batteries stay on the floor. The hand-placed batteries (about 30) were not reduced.
- Health regeneration (painkillers) has no HUD icon, only toasts. The green pulse colour/strength is untuned (Overlay.js `healEl`). Loot is resolved once at world build; it does not respawn.
- Item pickup distance and the glow are unchanged; small items on furniture rely on the glow.

## Stage 8 (graphics, settings & performance): PARTIAL - settings system done and verified, performance work small and unmeasured on a GPU

### Baseline (headless Chromium, 1-core sandbox, Medium preset, BEFORE changes; no GPU frame time possible, real renders crash the sandbox's software WebGL)
- Scene: 1,939 objects, 1,269 meshes (275 instanced, 6,056 instances), ~697k triangles in the whole scene, 959 shadow casters, 135 materials, 720 geometries, 36 textures, 147 transparent meshes, 7 lights (4 point), 1 shadow-casting scene light plus the flashlight spot.
- CPU: `game.frame()` game logic about 1.1-2.7 ms (sandbox speed varies between runs by up to 2x); full-scene `updateMatrixWorld` about 3-7 ms.
- Draw calls and triangles were measured in a later step (table below). FPS / GPU frame time still NOT measured: run the console snippet from the chat on the RTX 2050 at spawn / town / forest.

### Done and verified in a real page (rendering switched off in the page, real UI events, real game loop)
- New `src/core/Graphics.js` (pure, unit-tested): presets Low/Medium/High, option lists, `normalizeSettings` (validates, clamps, migrates old `{sens,vol,gfx}` saves), `matchPreset` (shows "Custom"), `applyPreset`, shadow/rain tables.
- Settings screen (index.html, UI.js, styles.css): brightness slider (0.6-1.6, live preview), preset, shadows (Off / Low = flashlight only / Medium / High), flashlight lighting (Simple / Full beam texture), render resolution, view distance (90 / 110 / 150 m), fog (Simple steady / Full drifting), rain (Off / Light / Full), film grain, lightning, Apply, Reset to defaults, fullscreen, Back. Graphics choices are staged until Apply; sensitivity and volume still apply live; Back drops an unapplied brightness preview.
- Settings really change the game (checked by reading the live objects): `renderer.toneMappingExposure`, `camera.far`, pixel ratio, moon and flashlight `castShadow`/map size, flashlight cookie, rain count and `drawRange`, fog animation, lightning, grain overlay.
- Persistence: `blackwood_settings_v1` (same key). Verified at startup in the real game: an old-format save migrates (low -> all low fields), a new-format custom save is applied exactly, corrupt JSON falls back to Medium. Reset writes Medium to storage. Saves of the game itself are untouched.
- Rain loop: no more per-drop array allocation (Node micro-benchmark of the loop: 0.074 ms -> 0.0095 ms per frame for 1,800 drops; 0.0048 ms at Light). Small, but it also removes 1,800 temporary arrays per frame.
- View distance: camera far plane 150 -> 110 on Medium (90 on Low). FogExp2 0.027 leaves under 0.02% of the scene colour past 100 m, so the visible image should not change. Objects whose bounding sphere is within range (distance only, not frustum-adjusted, instanced cells counted whole): start 1,202 -> 901 (110 m) -> 740 (90 m); town 1,317 -> 1,173 -> 1,030; forest 1,109 -> 577 -> 386, forest triangles in range 667k -> 104k -> 79k. Real draw-call and FPS gain NOT measured.
- Tried and removed: freezing static objects' matrices (`matrixAutoUpdate=false` on 1,191 objects). No frozen object moved during a play simulation, but the A/B timing showed no measurable gain (3.9 ms vs 4.1 ms vs 3.2 ms in one run, 7.0 / 7.7 / 7.1 in another), so it was removed rather than kept as an unproven risk.

### Measured renderer.info (real WebGL render in headless Chromium with software GL, 160x100 viewport, one frame incl. shadow passes; +/-3% run-to-run noise from rain/enemies)
| Preset / view | Spawn (0,44) | Town (0,-60) | Forest (-60,-120) |
|---|---|---|---|
| Stage 7 Medium (view 150 m, full veg shadows) | 837 calls / 578,650 tris | 731 / 539,583 | 288 / 443,784 |
| Medium with 110 m view only | 627 / 472,088 | 700 / 481,682 | 272 / 449,682 |
| **Medium now (110 m view + 24 m vegetation shadows)** | **574 / 297,448** | **624 / 285,608** | **200 / 244,855** |
| Low | 371 / 260,162 | 229 / 203,182 | 116 / 196,030 |
| High (150 m, unlimited vegetation shadows) | 894-914 / 581k-596k | 779 / 539,197 | not measured |
Medium before to now: spawn -31% calls / -49% triangles, town -15% / -47%, forest -31% / -45%.
- Where the cost is (Medium, town): no shadows 261 calls / 214k tris, flashlight shadow only 350 / 265k, full 700 / 481k, so the moon shadow pass is about half of all draw calls. At the spawn, instanced vegetation cells are about 97% of shadow-caster triangles (419k of 431k, whole-cell upper bound); in town the shadow casters are mostly big single meshes (walls) and sub-0.3 m props are only about 34 of 256 caster calls, so culling small props would not pay.
- Change made from that: `SHADOW[...].vegDist` (Medium/Low 24 m, High unlimited). `World.collectShadowCasters()` records every instanced shadow caster once after the forest is built and `World.updateShadowCells()` (every 0.2 s) stops casting for cells more than vegDist from the player. Trees/bushes beyond 24 m no longer put shadows on the ground (the moon shadow box is 36 m, flashlight reach is shorter). Look at it in game: shadows of distant trees should not visibly pop at the edge; if they do, raise `vegDist` for Medium in Graphics.js.

### In-game performance readout (added so real GPU numbers can be captured without console snippets)
- Press **F3** (or Settings > "Show performance stats (F3)") for a top-left overlay: average FPS and frame time over the last 240 frames, 1% low FPS and worst frame, CPU ms spent inside `frame()`, draw calls, triangles, geometries, textures, and the preset. The choice is saved with the other settings; hitches over 1 s and the first frame are ignored. Code: `src/core/Perf.js` (unit-tested), wiring in Game.js / UI.js / index.html / styles.css.
- Verified in a real page: F3 toggles and saves, the checkbox shows it, the text renders with correct formatting from driven frames (fake 60 fps clock, so the values in that test are synthetic). NOT verified: the numbers on real hardware (the sandbox cannot render a live loop).
- To measure: stand at spawn, in the town centre and in the forest edge, wait ~10 s each, and note fps / 1% low / cpu ms / calls for Low, Medium and High. cpu ms near the frame time means CPU-bound (JS or draw-call submission); cpu ms far below the frame time with low FPS means GPU-bound (pixels, shadows, resolution).
- Extra main-pass finding (town, no shadows, 261 calls / 214k tris): sprites and rain cost about nothing; instanced vegetation is 79 calls and 161k of the 214k triangles; everything else is 182 calls / 54k triangles. A GPU like the RTX 2050 should not be limited by this triangle count, so further geometry work is not justified until the readout shows what the bottleneck is.

### Changed defaults (visible differences to Stage 7)
- Medium view distance is now 110 m (was 150); Low is 90 m. Medium and Low vegetation shadows stop at 24 m from the player. Low now also hides film grain, uses simple fog, 900 rain lines and the flashlight without its beam texture (was already no shadows). High and Medium keep every effect.

### NOT verified - needs a manual browser test
- Everything about how it looks and runs on a real GPU: FPS, frame times, whether the 110 m view distance is visually identical, shadow quality differences, rain look at Light, flashlight beam change when switching Simple/Full at runtime (three.js may need a reload to rebuild the spot-light shader; if the beam looks wrong after switching, restart the game), fullscreen (browser-blocked in automation), antialiasing (still fixed at creation, not a setting).
- Not done: vegetation density settings, merging static meshes, removing the 4 street-lamp point lights from the shader, shadow-caster reduction. No evidence was gathered that these are the bottleneck; measure with the console snippet first.
- Regression tests: 41 checks (Node, fake DOM). They cover the settings logic, migration, persistence functions and wiring, not rendering.

## Visual overhaul (started 13 Dec 2026; Stage 9 story work is deferred until the visual foundation is done)
Decisions: free only, no Blender; keep the world flat for now; Listener to about 2.3 m with a redesigned silhouette (not a scaled mannequin) fixing door clipping; slightly more ambient visibility but still dark; 10-15 CC0 1K texture sets downloaded by the user (ambientCG).

### Phase 0 (audit): done. See Blackwood-phase0-audit/BLACKWOOD_PHASE0_AUDIT.md.

### Step 0.5 (safety net): done, 20 checks, `node tests/world-data.mjs` (part of `npm test`)
- `tests/helpers/headless.mjs` builds the REAL world in Node (a canvas stub replaces the 2D canvas used by decal textures) plus the same NavSystem set-up as Game.ensureNav().
- Checks: road ids/types/finite points, one connected road network, distToRoad and exports, road-list baseline, 13 buildings + 5 houses (ids, doors, no footprint overlap, none on a road), door geometry on the right wall, locks/keys exist, interactable ids, colliders sane, spawn and town walkable, every building enterable from outside, every building reachable from the spawn, every ground-floor item and patrol node reachable, item ranges, material usage in the world.
- Mutation-checked: disconnecting a road, moving a building onto another, removing the UV pass, breaking texture tiling, sRGB loss and accepting DirectX normal maps each make a test fail.
- Known issue recorded, not fixed (Phase 2): main road is an 8 m plane, joined ribbons are 7 m, junction strips overlap.

### Phase 1 (material foundation): done and tested; look NOT yet seen on the RTX 2050; photo sets NOT yet downloaded
- New: `src/world/ProcTex.js` (12 seeded seamless procedural PBR kinds: asphalt, grass, forest, dirt, gravel, concrete, brick, plaster, wood, metal, roof, stone), `src/world/Materials.js` (cached material library, photo-set upgrade, world-space UVs, anti-tiling for ground), `tools/import-textures.mjs` + `tools/texture-slots.json` (CC0 import, manifest, licence ledger), `tools/preview-textures.mjs` (contact sheet), `docs/MATERIALS.md`, `docs/texture-preview.png`.
- Changed: `World.js` (ground, old road, interior wall/wood/floor materials, UV pass, ambient), `Houses.js` (6 wall tints and 4 roof tints now plaster/brick/concrete/wood and roof materials), `Roads.js` (asphalt, gravel, dirt, creek mud, paint overlay for main roads), `main.js` (photo sets are awaited before the world is built; debug handle `window.bwMaterials`), `package.json` (scripts: test, textures:check, textures:import, textures:preview), `.gitignore`.
- Slots used by the world now: grass (ground), asphalt, gravel (lanes), dirt (trails, creek mud), plaster, brick, concrete, wood (siding, interior wood, floors), roof. Slots `forest`, `metal`, `stone` exist but nothing uses them yet (Phase 2 terrain and Phase 3 props / foundations).
- Geometry, collisions, navigation, doors, saves, loot and the Listener were not touched: `world-data` baseline counts are unchanged (1,489 colliders, 127 interactables, 21 doors, 29 roads).
- Tests: `npm test` = 52 regression checks + 20 world-data checks, all passing.

Measured (software WebGL, headless Chromium; not the RTX 2050):
- renderer.info, Medium, one frame including shadows (before Phase 1 / after): spawn 574 calls, 297k tris / 599, 301k (the paint overlay ribbons add draw calls); town 624, 286k / 626, 286k; forest 200, 245k / 198, 245k. Shader programs 15-16 (unchanged); textures in view 34-46.
- World build in the browser without texture generation: 0.6-0.7 s before and after. Procedural generation is new start-up work: 12 kinds at 512 px took 1.2-1.6 s in Node here; in the sandbox's slow headless browser 9 kinds took 3.6-4.6 s. Unknown on your PC. It disappears for every slot that has an imported photo set (photo sets load before the world; 3 synthetic sets loaded in 120-200 ms).
- Ambient (decision 4): hemisphere 0.4 to 1.3 with a lighter sky colour (0x3d5566 to 0x5a7a92), moon 0.6 to 0.7, ground vertex colours x1.25. Mean luminance of the same frames (Medium, flashlight off): junction +16%, house +5%, town +24%, average +15%; the 95th-percentile brightness did not rise (highlights unchanged), the share of near-black pixels stayed about 2-3%. The hemisphere light alone barely mattered (it is about 5% of the lighting), which is why its factor is so large.
- Procedural texture speed per kind 60-160 ms at 512 px (Node).

Verified by looking at software-rendered frames (640x360, flashlight off, exposure 1.6): spawn road, junction, town street, house exterior (wood siding), close-up wall. NOT verified: interiors, roofs close up, brick/concrete buildings, wet-road look under real lighting, the Medium preset on your GPU, real FPS.
Pipeline test used SYNTHETIC JPEGs (never shipped) to prove manifest -> loader -> world materials in a real page. NOT verified: unzipping with Windows `tar`, the real file names inside the ambientCG zips, how the real photos look.

Known weak points of the procedural fallback (visible in docs/texture-preview.png): grass has green/earth blotches like camouflage; concrete has a visible formwork line; roof is dark. Photo sets are the intended final look.

## Next
1. Commit the current state (git), `npm test`, `npm run build`.
2. Download the 8 "needed now" ambientCG sets (docs/MATERIALS.md), `npm run textures:check`, `npm run textures:import`, play, then send screenshots and F3 numbers (Low/Medium/High at spawn, town, forest).
3. Phase 2a: continuous road mesh (the junction/width problem above) with the world-data tests as the guard. Do NOT start Stage 9.