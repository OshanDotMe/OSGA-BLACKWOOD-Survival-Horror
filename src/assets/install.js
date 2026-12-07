import * as THREE from 'three';
import { AssetManager } from './AssetManager.js';

const $ = id => document.getElementById(id);

// Plugs the local GLB assets into the running game without touching core modules:
//  - places scattered props (collision boxes come from the manifest's measured size)
//  - swaps the placeholder creature for the GLB when it spawns, animating its named limb nodes
// Every step is isolated: a missing or broken asset keeps its procedural placeholder and never stops the game.
export async function installAssets(game) {
  const label = $('loading').querySelector('p');
  const buttons = ['btnNew', 'btnContinue'].map($);
  buttons.forEach(b => { b.disabled = true; });
  game.ui.loading(true);
  const assets = new AssetManager();
  game.assets = assets;
  try {
    const n = await assets.init((d, t) => { label.textContent = `Loading assets ${d}/${t}`; });
    if (n > 0) {
      try { placeProps(game, assets); } catch (e) { console.error('[assets] prop placement failed', e); }
      try { hookEnemy(game, assets); } catch (e) { console.error('[assets] creature hook failed', e); }
      console.info(`[assets] ${n} asset(s) installed`);
    }
  } catch (e) {
    console.error('[assets] install failed, continuing with placeholders', e);
  } finally {
    label.textContent = 'Loading Blackwood…';
    game.ui.loading(false);
    $('btnNew').disabled = false; game.ui.refreshMenu();
  }
}

function placeProps(game, assets) {
  const cols = game.world.colliders || [];
  const overlaps = (x, z, r) => cols.some(c => c.h >= 0.5 && x > c.minX - r && x < c.maxX + r && z > c.minZ - r && z < c.maxZ + r);
  for (const [id, a] of Object.entries(assets.manifest.assets)) {
    if (a.kind !== 'prop' || !a.placements.length || !assets.has(id)) continue;
    const rad = a.collision ? Math.max(a.collision.size[0], a.collision.size[2]) * 0.5 : 0.5;
    for (const pl of a.placements) {
      try {
        let { x, z } = pl;   // safety net: if something (a tree, a lamp post) already stands here, nudge the prop aside or skip it
        if (overlaps(x, z, rad)) {
          let found = false;
          for (let r = 0.5; r <= 4 && !found; r += 0.5) for (let k = 0; k < 16 && !found; k++) { const nx = pl.x + Math.cos(k / 16 * 6.283) * r, nz = pl.z + Math.sin(k / 16 * 6.283) * r; if (!overlaps(nx, nz, rad)) { x = nx; z = nz; found = true; } }
          if (!found) continue;
        }
        const inst = assets.instance(id);
        inst.position.set(x, 0, z); inst.rotation.y = pl.ry || 0;
        game.scene.add(inst);
        if (a.collision) {   // axis-aligned footprint of the (possibly rotated) collision box
          const [bw, bh, bd] = a.collision.size, c = Math.abs(Math.cos(pl.ry || 0)), sn = Math.abs(Math.sin(pl.ry || 0));
          game.world.addCollider(x, z, bw * c + bd * sn, bw * sn + bd * c, bh);
          if (game.world.blob) game.world.blob(x, z, bw * 1.4, bd * 1.4, pl.ry || 0, 0.5);   // contact shadow
        }
      } catch (e) { console.warn(`[assets] could not place ${id}`, e); }
    }
  }
}

function hookEnemy(game, assets) {
  if (!assets.has('listener')) return;
  const spawn = game.spawnStalker.bind(game);
  game.spawnStalker = () => {
    const had = game.enemies.length;
    spawn();
    if (!had && game.enemies[0]) { try { attachModel(game.enemies[0], assets); } catch (e) { console.warn('[assets] creature model failed, keeping placeholder', e); } }
  };
  const clock = new THREE.Clock();
  const tick = () => {
    const dt = clock.getDelta(), t = clock.elapsedTime;
    for (const e of game.enemies) { if (e.model) { try { animate(e, t, dt); } catch { /* never let animation break the loop */ } } }
    requestAnimationFrame(tick);
  };
  tick();
}

const NODES = ['legL', 'legR', 'shinL', 'shinR', 'torso', 'chest', 'neck', 'head', 'faceL', 'faceR', 'armL', 'armR', 'foreL', 'foreR'];
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// The creature is a static model whose joints are named pivot nodes, so no skeleton is needed.
function attachModel(enemy, assets) {
  const info = assets.info('listener');
  const model = assets.instance('listener');
  const rig = {}; NODES.forEach(n => { rig[n] = []; });
  model.traverse(o => { if (rig[o.name]) { rig[o.name].push(o); o.userData.rest = o.rotation.clone(); } });
  const pivot = new THREE.Group();
  pivot.rotation.y = info.facing === '-z' ? 0 : Math.PI;   // enemy forward is -Z in the world
  pivot.add(model);
  enemy.mesh.children.slice().forEach(c => { c.visible = false; });   // hide the placeholder body
  enemy.mesh.add(pivot);
  enemy.model = model; enemy.rig = rig; enemy.anim = { open: 0, turn: 0, yaw: enemy.yaw };
}

// Model space faces +Z: a negative rotation.x swings a limb forward, a positive one leans the torso forward and swings a foot back.
function animate(e, t, dt) {
  const m = e.model, rig = e.rig;
  if (!rig.legL.length) {   // a downloaded model with no named joints: sway only
    m.rotation.z = Math.sin(t * 1.7 + e.stepPh * 0.1) * 0.04;
    m.rotation.x += ((e.state === 'chase' ? 0.28 : 0.06) - m.rotation.x) * 0.1;
    m.position.y = e.speedNow > 0 ? Math.abs(Math.sin(e.stepPh)) * 0.05 : 0; return;
  }
  const A = e.anim, chase = e.state === 'chase', run = e.speedNow > 3.5, walk = e.speedNow > 0 && !run;
  const atk = e.atk > 0 ? 1 - e.atk / 0.45 : -1, amp = run ? 1 : walk ? 0.6 : 0;
  const ph = e.stepPh, sw = Math.sin(ph), cs = Math.cos(ph), br = Math.sin(t * (run ? 5 : 1.8));
  const set = (list, axis, v) => list.forEach(o => { o.rotation[axis] = o.userData.rest[axis] + v; });

  // legs: long strides, knees fold while the leg swings forward
  set(rig.legL, 'x', amp * 0.8 * sw); set(rig.legR, 'x', -amp * 0.8 * sw);
  set(rig.shinL, 'x', amp * (run ? 1.2 : 0.7) * Math.max(0, -cs)); set(rig.shinR, 'x', amp * (run ? 1.2 : 0.7) * Math.max(0, cs));
  // arms: dangle and drag at idle, trail when walking, reach forward when hunting, rear up and strike on attack
  const armBase = atk >= 0 ? -(1.2 + 0.9 * Math.min(1, atk * 2.5)) : run ? -0.7 : 0.05, armSwing = atk >= 0 ? 0 : amp * (run ? 0.3 : 0.55);
  set(rig.armL, 'x', armBase - armSwing * sw); set(rig.armR, 'x', armBase + armSwing * sw);
  const elbow = atk >= 0 ? -0.5 : -0.12 - amp * 0.3;
  set(rig.foreL, 'x', elbow * (0.7 + 0.3 * (1 - sw) / 2)); set(rig.foreR, 'x', elbow * (0.7 + 0.3 * (1 + sw) / 2));
  // spine: hunch deepens when hunting, twists against the stride, lunges on attack, breathes always
  set(rig.torso, 'x', (run ? 0.3 : walk ? 0.08 : 0) + (atk >= 0 ? 0.35 * Math.sin(Math.min(1, atk) * Math.PI / 2) : 0));
  set(rig.torso, 'y', amp * 0.1 * sw); set(rig.chest, 'y', -amp * 0.12 * sw); set(rig.chest, 'x', 0.02 * br);
  rig.chest.forEach(o => o.scale.set(1 + 0.025 * br, 1 + 0.04 * br, 1 + 0.025 * br));
  // head: slow searching drift, sudden twitches, lags behind turns, snaps forward to bite
  const dyaw = wrap(e.yaw - A.yaw) / Math.max(dt, 1e-3); A.yaw = e.yaw;
  A.turn += (clamp(dyaw * 0.12, -0.7, 0.7) - A.turn) * Math.min(1, dt * 6);
  const jerk = Math.max(0, Math.sin(t * 2.7) * Math.sin(t * 1.3 + 0.7) - 0.72) * 3;
  set(rig.head, 'y', -A.turn + (chase ? 0 : 0.4 * Math.sin(t * 0.6) * Math.sin(t * 0.23)));
  set(rig.head, 'z', 0.12 * Math.sin(t * 0.5) + jerk * 0.2);
  set(rig.head, 'x', (run ? 0.15 : 0) + (atk >= 0 ? 0.4 : 0) + 0.03 * br); set(rig.neck, 'x', (chase ? 0.1 : 0) + 0.03 * br);
  // the face splits open: barely at rest (it breathes), wide when hunting, fully on attack
  const open = atk >= 0 ? 0.9 : chase ? 0.3 : 0.03 + 0.05 * (0.5 + 0.5 * Math.sin(t * 0.8));
  A.open += (open - A.open) * Math.min(1, dt * 10);
  set(rig.faceL, 'y', -A.open); set(rig.faceR, 'y', A.open);
  m.position.y = amp ? Math.abs(sw) * (run ? 0.1 : 0.04) : 0;
  m.position.z = atk >= 0 ? 0.7 * Math.sin(Math.min(1, atk) * Math.PI / 2) : 0;
}