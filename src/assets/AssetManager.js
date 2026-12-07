import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// Loads the optimized GLBs listed in /assets/manifest.json and hands out LOD-ready instances.
// Every failure is non-fatal: a missing manifest or file just means the procedural placeholder stays in use.
export class AssetManager {
  constructor() { this.loader = new GLTFLoader(); this.manifest = { assets: {} }; this.cache = new Map(); this.failed = []; }

  async init(onProgress = () => {}) {
    try {
      const r = await fetch('/assets/manifest.json', { cache: 'no-cache' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      this.manifest = await r.json();
    } catch (e) {
      console.info('[assets] no manifest, using procedural placeholders:', e.message);
      return 0;
    }
    const files = [];
    for (const a of Object.values(this.manifest.assets || {})) for (const l of a.lods) files.push(l.file);
    let done = 0;
    await Promise.all(files.map(async f => {
      try { this.cache.set(f, (await this.loader.loadAsync(f)).scene); }
      catch (e) { console.warn('[assets] failed to load', f, e); this.failed.push(f); }
      onProgress(++done, files.length);
    }));
    return Object.keys(this.manifest.assets).filter(id => this.has(id)).length;
  }

  has(id) {
    const a = this.manifest.assets[id];
    return !!a && a.lods.some(l => this.cache.has(l.file));
  }

  info(id) { return this.manifest.assets[id]; }

  // A THREE.LOD whose levels share geometry and materials between instances
  instance(id) {
    const a = this.manifest.assets[id];
    const lod = new THREE.LOD();
    for (const l of a.lods) {
      const src = this.cache.get(l.file);
      if (!src) continue;
      const obj = src.clone(true);
      obj.traverse(o => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true;
        const m = o.material;
        if (m && m.map) m.map.anisotropy = 4;
      });
      lod.addLevel(obj, l.distance);
    }
    return lod;
  }
}
