# BLACKWOOD progress

Stack: Vite + Three.js r160, vanilla JS. Run: `npm install`, `npm run assets:setup` (once), `npm run dev`. Build: `npm run build`.
Say "CONTINUE BLACKWOOD" to resume at the next stage below.

## Architecture (needed to continue)
- `src/core/Game.js` state machine (menu/playing/reading/inventory/hidden/paused/dead), input, interactions, story flags, saves, enemy update loop.
- `src/world/World.js` scene build (ground, road, gate, `hollow()` enterable buildings with hinged doors + optional wall `mat`, generator, police station), lights, rain, `colliders` (AABB list, `h` = blocking height), `interactables` (kinds: pickup/doc/car/door/generator/hide), `blob()` contact shadow, `setQuality(q)`, lightning/thunder. Town and forest are delegated: `buildTown` -> Houses.js, `buildForest` -> Vegetation.js (forest is built LAST so it avoids everything).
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

## Next
All four stages are implemented. Suggested: playtest and tune, then difficulty settings, weapons/killable enemy type, Chapter 3 (hospital), save of director state.