# Blackwood

    npm install
    npm run dev          # open the printed localhost URL, click New Game

Controls: WASD, mouse, Shift sprint, Ctrl crouch, Space jump, E interact / hide, F flashlight, Tab inventory, Esc pause.

## Asset pipeline (fal.ai -> Blender -> Three.js)

The game runs without any generated assets (procedural placeholders). Generated assets replace them automatically.
Your fal.ai key lives only in `.env` and is only used by the Node scripts in `tools/`; the browser never sees it.

1. `copy .env.example .env` and set `FAL_KEY` (also `BLENDER_PATH` if Blender is not on your PATH). Needs Node 18+ and Blender 3.6+.
2. **Concepts:** `npm run assets:concepts` (all) or `npm run assets:concepts -- --only listener,sedan --variants 3`.
   PNGs land in `assets-src/concepts/`. Look at them. Replace or regenerate (`--force`) any you do not like; the next step uses whatever PNG is there.
3. **3D models:** `npm run assets:models` (image-to-3D, raw GLBs in `assets-src/raw/`). Change `modelEndpoint` in `tools/assets.config.json` to try
   `tripo3d/h3.1/image-to-3d`, `fal-ai/hunyuan-3d/v3.1/pro/image-to-3d` or `fal-ai/hyper3d/rodin/v2.5`.
4. **Blender:** `npm run assets:finish` runs Blender headless on each raw GLB (merge, clean, scale to real height, origin at feet, UVs,
   texture shrink, LOD0/1/2 via Decimate, export) and then builds `public/assets/manifest.json`.
5. `npm run dev`. Props appear at the positions in `assets.config.json` (with collision boxes) and the creature model replaces the placeholder.

Costs money per call, so start with `--only listener,sedan`. Anything that fails is logged and skipped.

### Manual Blender work (not automated)
- **Retopology:** Decimate is fine for props. For the creatures, retopologise by hand (or Quad Remesher) before decimating.
- **Rigging/animation:** the generated creature is static and is animated by sway and lean in code. Rig it (Rigify or Mixamo), export clips in the GLB,
  and play them with `THREE.AnimationMixer` in `src/assets/install.js`.
- **Draco/KTX2 compression** can be enabled later for smaller downloads.
