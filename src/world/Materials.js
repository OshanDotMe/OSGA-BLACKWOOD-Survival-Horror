// BLACKWOOD material library (Phase 1).
// One shared PBR set per material slot (albedo + normal + roughness [+ metalness]); materials are cached and reused.
// Each slot starts with a procedural, seamlessly tiling set (ProcTex.js: free, offline, deterministic). If CC0 photo sets were
// installed with `npm run textures:import` (public/assets/textures/manifest.json) they replace the procedural ones at run time.
import * as THREE from 'three';
import { generate } from './ProcTex.js';

// mpt = metres of world that one texture tile covers (used for world-space UVs, so texture density is the same on every wall,
// roof, road and floor regardless of the size of the box it is drawn on). Photo sets are scaled to the same mpt.
export const SLOTS = {
  asphalt:  { kind: 'asphalt',  mpt: 3.2, photo: true },
  grass:    { kind: 'grass',    mpt: 3.6, photo: true, antiTile: true },
  forest:   { kind: 'forest',   mpt: 3.2, photo: true, antiTile: true },
  dirt:     { kind: 'dirt',     mpt: 2.8, photo: true },
  gravel:   { kind: 'gravel',   mpt: 2.2, photo: false },
  concrete: { kind: 'concrete', mpt: 2.4, photo: true },
  brick:    { kind: 'brick',    mpt: 1.2, photo: true },
  plaster:  { kind: 'plaster',  mpt: 3.0, photo: true },
  wood:     { kind: 'wood',     mpt: 2.0, photo: true },
  metal:    { kind: 'metal',    mpt: 1.6, photo: true },
  roof:     { kind: 'roof',     mpt: 1.8, photo: true },
  stone:    { kind: 'stone',    mpt: 1.6, photo: true },
};
export const textureBytes = (w, h = w, maps = 1) => Math.round(w * h * 4 * (4 / 3) * maps);   // RGBA8 with a full mip chain

function setup(t, srgb) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; return t;
}
function dataTex(rgba, size, srgb) {
  const t = new THREE.DataTexture(new Uint8Array(rgba.buffer, rgba.byteOffset, rgba.byteLength), size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  return setup(t, srgb);
}
// larger-scale colour variation on top of the base tiling, so a 400 m ground plane does not show its repeat
function patchAntiTile(m) {
  m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
      #ifdef USE_MAP
        vec4 sampledDiffuseColor = texture2D( map, vMapUv );
        vec4 sampledB = texture2D( map, vMapUv * 0.2137 + vec2( 0.37, 0.61 ) );
        float macro = 0.5 + 0.5 * sin( vMapUv.x * 0.31 + 1.7 * sin( vMapUv.y * 0.17 ) ) * sin( vMapUv.y * 0.27 + 1.3 * sin( vMapUv.x * 0.11 ) );
        sampledDiffuseColor.rgb = mix( sampledDiffuseColor.rgb, sampledB.rgb * 1.15, smoothstep( 0.35, 0.8, macro ) * 0.55 );
        sampledDiffuseColor.rgb *= 0.86 + 0.28 * macro;
        diffuseColor *= sampledDiffuseColor;
      #endif`);
  };
  m.customProgramCacheKey = () => 'bw-antitile';
}

export class MaterialLibrary {
  constructor({ size = 512, seed = 7 } = {}) { this.size = size; this.seed = seed; this.sets = new Map(); this.mats = new Map(); this.photoSlots = new Set(); this.manifest = null; this.genMs = 0; }
  // texture set of a slot (procedural unless a photo set replaced it)
  textures(slot) {
    if (!SLOTS[slot]) throw new Error('unknown material slot: ' + slot);
    let s = this.sets.get(slot); if (s) return s;
    const t0 = performance.now(), g = generate(SLOTS[slot].kind, { size: this.size, seed: this.seed });
    s = { source: 'procedural', size: g.size, albedo: dataTex(g.albedo, g.size, true), normal: dataTex(g.normal, g.size, false), rough: dataTex(g.rough, g.size, false), metal: g.metal ? dataTex(g.metal, g.size, false) : null, ao: null };
    this.genMs += performance.now() - t0; this.sets.set(slot, s); return s;
  }
  material(slot, { tint = 0xffffff, roughness = 1, normalScale = 1, side = THREE.FrontSide, polygonOffset = 0, transparent = false, vertexColors = false } = {}) {
    const key = [slot, new THREE.Color(tint).getHexString(), roughness, normalScale, side, polygonOffset, transparent, vertexColors].join('|');
    let m = this.mats.get(key); if (m) return m;
    const set = this.textures(slot);
    m = new THREE.MeshStandardMaterial({ map: set.albedo, normalMap: set.normal, roughnessMap: set.rough, aoMap: set.ao, color: tint, roughness, normalScale: new THREE.Vector2(normalScale, normalScale), metalness: set.metal ? 1 : 0, metalnessMap: set.metal, side, transparent, vertexColors });
    if (polygonOffset) { m.polygonOffset = true; m.polygonOffsetFactor = -polygonOffset; m.polygonOffsetUnits = -polygonOffset * 2; }
    m.userData.slot = slot; m.userData.worldUV = SLOTS[slot].mpt;
    if (SLOTS[slot].antiTile) patchAntiTile(m);
    this.mats.set(key, m); return m;
  }
  // replace procedural sets with installed CC0 photo sets (async; the game is playable before and after)
  async loadPhotoSets(baseUrl = 'assets/textures/') {
    let manifest; try { const r = await fetch(baseUrl + 'manifest.json'); if (!r.ok) return 0; manifest = await r.json(); } catch (e) { return 0; }
    this.manifest = manifest; const loader = new THREE.TextureLoader(); let n = 0;
    const load = (url, srgb) => new Promise(res => loader.load(url, t => res(setup(t, srgb)), undefined, () => res(null)));
    for (const [slot, e] of Object.entries(manifest.slots || {})) {
      if (!SLOTS[slot] || !SLOTS[slot].photo || !e.albedo) continue;
      const [albedo, normal, rough, ao, metal] = await Promise.all([load(baseUrl + e.albedo, true), e.normal ? load(baseUrl + e.normal, false) : null, e.rough ? load(baseUrl + e.rough, false) : null, e.ao ? load(baseUrl + e.ao, false) : null, e.metal ? load(baseUrl + e.metal, false) : null]);
      if (!albedo) continue;
      const old = this.sets.get(slot); if (old) for (const k of ['albedo', 'normal', 'rough', 'metal', 'ao']) if (old[k]) old[k].dispose();
      const set = { source: 'photo', size: albedo.image ? albedo.image.width : 0, albedo, normal, rough, metal, ao }; this.sets.set(slot, set); this.photoSlots.add(slot); n++;
      for (const m of this.mats.values()) if (m.userData.slot === slot) {
        m.map = albedo; m.normalMap = normal; m.roughnessMap = rough; m.aoMap = ao; m.aoMapIntensity = 0.8; m.metalnessMap = metal; m.metalness = metal ? 1 : 0; m.needsUpdate = true;
      }
    }
    return n;
  }
  stats() {
    let bytes = 0, tex = 0; for (const s of this.sets.values()) for (const k of ['albedo', 'normal', 'rough', 'metal', 'ao']) if (s[k]) { const w = s.size || this.size; bytes += textureBytes(w); tex++; }
    return { slots: this.sets.size, photoSlots: this.photoSlots.size, textures: tex, materials: this.mats.size, estimatedMB: +(bytes / 1048576).toFixed(1), proceduralMs: Math.round(this.genMs) };
  }
  dispose() { for (const s of this.sets.values()) for (const k of ['albedo', 'normal', 'rough', 'metal', 'ao']) if (s[k]) s[k].dispose(); for (const m of this.mats.values()) m.dispose(); this.sets.clear(); this.mats.clear(); }
}
export const materials = new MaterialLibrary();

// Rewrites the uv of every mesh whose material carries userData.worldUV (metres per tile) from world positions, using the
// dominant axis of the vertex normal (a box projection). Walls, roofs, floors, ground and roads then all get the same texel density.
export function applyWorldUVs(root) {
  root.updateMatrixWorld(true);
  const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(); let meshes = 0, verts = 0;
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const mpt = o.material && !Array.isArray(o.material) && o.material.userData && o.material.userData.worldUV; if (!mpt) return;
    let g = o.geometry; if (!g.attributes.uv || !g.attributes.normal) return;
    if (g.userData.worldUV) { g = o.geometry = g.clone(); }   // a geometry shared by several meshes must be unique before its uv is baked from this one's position
    g.userData.worldUV = true;
    const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv; nm.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); n.fromBufferAttribute(nor, i).applyMatrix3(nm);
      const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
      if (ay >= ax && ay >= az) uv.setXY(i, v.x / mpt, v.z / mpt); else if (ax >= az) uv.setXY(i, v.z / mpt, v.y / mpt); else uv.setXY(i, v.x / mpt, v.y / mpt);
    }
    uv.needsUpdate = true; meshes++; verts += pos.count;
  });
  return { meshes, verts };
}