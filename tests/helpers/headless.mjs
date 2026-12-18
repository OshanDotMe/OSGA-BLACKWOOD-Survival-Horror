// Builds the real BLACKWOOD world in Node (no browser): a stub stands in for the 2D canvas used by the procedural textures.
// Everything else (roads, houses, buildings, doors, items, colliders, loot, vegetation, navigation) is the real code.
import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const SRC = path.join(ROOT, 'src');
const mk = () => new Proxy(function () {}, { get: (t, k) => (k === 'canvas' ? {} : k === Symbol.toPrimitive ? () => 0 : mk()), apply: () => mk(), set: () => true });
export function installStubs() {
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => mk(), style: {} }), getElementById: () => null, body: {} };
  globalThis.window = globalThis;
  if (!globalThis.localStorage) globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
}
const imp = f => import(pathToFileURL(path.join(SRC, f)).href);
export async function buildWorld() {
  installStubs();
  const THREE = await import(pathToFileURL(path.join(ROOT, 'node_modules/three/build/three.module.js')).href);
  const { World } = await imp('world/World.js'), H = await imp('world/Houses.js'), R = await imp('world/Roads.js'), { NavSystem } = await imp('enemies/Nav.js');
  const world = new World(new THREE.Scene(), null);
  // the same navigation set-up Game.ensureNav() uses
  const patches = [{ box: [-40, 40, -122, 14], seed: [0, -12] }];
  for (const b of H.BUILDINGS) { const e = b.door === 'e' ? 1 : -1; patches.push({ box: [b.cx - b.w / 2 - 14, b.cx + b.w / 2 + 14, b.cz - b.d / 2 - 14, b.cz + b.d / 2 + 14], seed: [b.cx + e * (b.w / 2 + 4), b.cz] }); }
  const nav = new NavSystem(world.colliders, { skip: new Set(Object.values(world.doors).map(d => d.collider)), patches });
  return { THREE, world, H, R, nav, ROOT };
}