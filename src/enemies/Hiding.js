import * as THREE from 'three';
import { HIDING } from '../world/Houses.js';

// Wardrobe in the Hale house and a locker in the constable's lobby. Each is a solid box the player can crawl into.
export function buildHiding(world) {
  const spots = [];
  const add = (id, x, z, w, d, exit, label) => {
    world.box(x, 1.1, z, w, 2.2, d, world.woodMat, true, 2.2);
    const pos = new THREE.Vector3(x, 1.45, z);
    const dx = exit.x - x, dz = exit.z - z;
    const spot = { id, pos, exit, yaw: Math.atan2(-dx, -dz) };
    const fx = x + Math.sign(dx || 1) * w / 2 * (Math.abs(dx) > Math.abs(dz) ? 1 : 0);
    world.addInteractable({ id: 'hide_' + id, kind: 'hide', spot, label, pos: new THREE.Vector3(fx + Math.sign(dx || 1) * 0.1, 1.2, z), range: 2.6 });
    spots.push(spot);
  };
  add('wardrobe', -19.8, -20.2, 0.9, 1.6, { x: -18.6, z: -20.2 }, 'Hide in the wardrobe');
  add('locker', -6.3, -101.5, 0.7, 0.9, { x: -5.4, z: -101.5 }, 'Hide in the locker');
  for (const h of HIDING) add(h.id, h.x, h.z, h.w, h.d, h.exit, h.label);
  return spots;
}