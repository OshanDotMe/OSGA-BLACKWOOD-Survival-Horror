import './styles.css';
import { Game } from './core/Game.js';
import { installAssets } from './assets/install.js';
import { materials } from './world/Materials.js';

(async () => {
  // Installed CC0 photo textures (npm run textures:import) are loaded BEFORE the world is built, so a slot that has a photo set never
  // spends start-up time generating its procedural fallback. No manifest / offline / a failed file simply keeps the procedural texture.
  const t0 = performance.now();
  try { const n = await materials.loadPhotoSets(); if (n) console.info('BLACKWOOD: ' + n + ' CC0 photo texture sets loaded in ' + Math.round(performance.now() - t0) + ' ms'); }
  catch (err) { console.warn('Photo textures skipped', err); }
  try {
    const t1 = performance.now();
    window.game = new Game(); window.bwMaterials = materials;   // bwMaterials: debug handle (materials.stats())
    console.info('BLACKWOOD: world ready in ' + Math.round(performance.now() - t1) + ' ms, materials ' + JSON.stringify(materials.stats()));
    installAssets(window.game).catch(err => console.error('Asset install failed', err));
  } catch (err) {
    console.error(err);
    document.body.insertAdjacentHTML('beforeend',
      '<div class="screen"><h2>Could not start</h2><p>Your browser could not start WebGL. Enable hardware acceleration and reload.</p></div>');
  }
})();