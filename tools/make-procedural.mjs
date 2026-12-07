// Free, offline procedural model generator. Builds Blackwood's own props and The Listener from plain geometry and
// writes real GLB files with LOD0/1/2 (fewer segments and fewer detail parts per level). No Blender, GPU, network or key needed.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hasDownload } from './lib/licenses.mjs';

// GLTFExporter uses the browser FileReader to assemble binary output
if (!globalThis.FileReader) {
  globalThis.FileReader = class {
    readAsArrayBuffer(b) { b.arrayBuffer().then(r => { this.result = r; this.onloadend && this.onloadend(); }); }
    readAsDataURL(b) { b.arrayBuffer().then(r => { this.result = 'data:application/octet-stream;base64,' + Buffer.from(r).toString('base64'); this.onloadend && this.onloadend(); }); }
  };
}

const OUT = 'public/assets/models';
const hash = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); };
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const MAT = new Map();
const mat = (name, [r, g, b], rough = 0.8, metal = 0) => {
  if (!MAT.has(name)) MAT.set(name, new THREE.MeshStandardMaterial({ name, color: new THREE.Color().setRGB(r, g, b), roughness: rough, metalness: metal }));
  return MAT.get(name);
};
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, seg = 12, hs = 1, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, hs, open);
const sph = (r, ws = 12, hs = 8) => new THREE.SphereGeometry(r, ws, hs);
const tor = (R, r, rs = 6, ts = 16) => new THREE.TorusGeometry(R, r, rs, ts);

// Collects parts, bakes a grime gradient into vertex colours (darker near the ground, noisy), merges per material.
class Builder {
  constructor(L, H, yBase = 0) { this.L = L; this.q = [1, 0.5, 0.3][L]; this.H = H; this.yb = yBase; this.map = new Map(); this.tris = 0; }
  s(n, min = 3) { return Math.max(min, Math.round(n * this.q)); }
  add(geo, m, o = {}) {
    const { p = [0, 0, 0], r = [0, 0, 0], sc = [1, 1, 1] } = o;
    const g = geo.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...sc)));
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const t = Math.min(1, Math.max(0, (y + this.yb) / this.H));
      col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = (0.55 + 0.45 * t) * (0.78 + 0.22 * hash(x * 9.1, y * 7.7, z * 8.3));
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.tris += g.index.count / 3;
    if (!this.map.has(m)) this.map.set(m, []);
    this.map.get(m).push(g);
    return this;
  }
  group(name) {
    const grp = new THREE.Group(); grp.name = name;
    for (const [m, list] of this.map) {
      const geo = mergeGeometries(list, false);
      if (!geo) throw new Error('geometry merge failed in ' + name);
      const mesh = new THREE.Mesh(geo, m); mesh.name = `${name}_${m.name}`; grp.add(mesh);
    }
    return grp;
  }
}

// ---------- assets (all modelled facing +Z, Y up, metres) ----------
function buildSedan(L) {
  const B = new Builder(L, 1.5);
  const paint = mat('paint', [0.30, 0.09, 0.08], 0.55, 0.35), glass = mat('glass', [0.03, 0.04, 0.04], 0.15, 0.2);
  const tyre = mat('tyre', [0.03, 0.03, 0.03], 0.95), rust = mat('rustmetal', [0.28, 0.2, 0.15], 0.7, 0.6), lamp = mat('lamp', [0.6, 0.6, 0.5], 0.2);
  B.add(box(1.8, 0.5, 4.4), paint, { p: [0, 0.55, 0] });
  B.add(box(1.74, 0.08, 1.1), paint, { p: [0, 0.84, 1.5] });
  B.add(box(1.74, 0.08, 0.9), paint, { p: [0, 0.84, -1.6] });
  B.add(box(1.62, 0.55, 2.0), paint, { p: [0, 1.12, -0.15] });
  B.add(box(1.5, 0.06, 1.8), paint, { p: [0, 1.43, -0.15] });
  for (const x of [-0.82, 0.82]) B.add(box(0.02, 0.4, 1.7), glass, { p: [x, 1.14, -0.15] });
  B.add(box(1.4, 0.4, 0.02), glass, { p: [0, 1.14, 0.9], r: [-0.45, 0, 0] });
  B.add(box(1.4, 0.38, 0.02), glass, { p: [0, 1.14, -1.2] });
  for (const z of [2.2, -2.2]) B.add(box(1.85, 0.18, 0.2), rust, { p: [0, 0.38, z] });
  [[-0.82, 1.4], [0.82, 1.4], [-0.82, -1.4], [0.82, -1.4]].forEach(([x, z], i) => {
    const flat = i === 0;
    B.add(cyl(0.32, 0.32, 0.22, B.s(16, 8)), tyre, { p: [x, flat ? 0.27 : 0.32, z], r: [0, 0, Math.PI / 2], sc: flat ? [0.82, 1, 1.05] : [1, 1, 1] });
    if (L < 2) B.add(cyl(0.12, 0.12, 0.24, B.s(10, 6)), rust, { p: [x, flat ? 0.27 : 0.32, z], r: [0, 0, Math.PI / 2] });
  });
  if (L < 2) {
    for (const x of [-0.6, 0.6]) B.add(cyl(0.1, 0.1, 0.06, B.s(10, 6)), lamp, { p: [x, 0.62, 2.2], r: [Math.PI / 2, 0, 0] });
    B.add(box(1.2, 0.15, 0.03), tyre, { p: [0, 0.6, 2.21] });
    B.add(box(0.04, 0.5, 0.95), paint, { p: [-1.1, 0.8, 0.5], r: [0, 0.55, 0] });   // driver door left ajar
  }
  return B.group('sedan');
}

function buildCrate(L) {
  const B = new Builder(L, 0.9);
  const wood = mat('wood', [0.36, 0.26, 0.17], 0.9), dark = mat('woodDark', [0.22, 0.16, 0.11], 0.95), metal = mat('metal', [0.3, 0.27, 0.24], 0.6, 0.6);
  const n = [4, 2, 1][L], ph = 0.8 / n, y0 = 0.07;
  for (let i = 0; i < n; i++) {
    const y = y0 + ph * (i + 0.5);
    for (const z of [-0.43, 0.43]) B.add(box(0.9, ph * 0.94, 0.04), wood, { p: [0, y, z] });
    for (const x of [-0.43, 0.43]) B.add(box(0.04, ph * 0.94, 0.9), wood, { p: [x, y, 0] });
  }
  B.add(box(0.9, 0.04, 0.9), wood, { p: [0, 0.88, 0] });
  B.add(box(0.86, 0.06, 0.86), dark, { p: [0, 0.03, 0] });
  if (L < 2) for (const x of [-0.43, 0.43]) for (const z of [-0.43, 0.43]) B.add(box(0.07, 0.86, 0.07), dark, { p: [x, 0.45, z] });
  if (L < 1) for (const x of [-0.44, 0.44]) for (const z of [-0.44, 0.44]) B.add(box(0.1, 0.1, 0.1), metal, { p: [x, 0.84, z] });
  return B.group('crate');
}

function buildBarrel(L) {
  const B = new Builder(L, 1.0);
  const steel = mat('steel', [0.12, 0.17, 0.16], 0.55, 0.55), ring = mat('ring', [0.1, 0.12, 0.11], 0.5, 0.7), haz = mat('hazard', [0.5, 0.42, 0.06], 0.7);
  const prof = [[0.01, 0], [0.26, 0], [0.3, 0.12], [0.32, 0.5], [0.3, 0.88], [0.26, 1.0], [0.01, 1.0]].map(([x, y]) => new THREE.Vector2(x, y));
  B.add(new THREE.LatheGeometry(prof, B.s(18, 8)), steel);
  B.add(cyl(0.325, 0.325, 0.08, B.s(18, 8), 1, true), haz, { p: [0, 0.62, 0] });
  if (L < 2) for (const y of [0.2, 0.5, 0.8]) B.add(tor(y === 0.5 ? 0.325 : 0.305, 0.014, 5, B.s(18, 8)), ring, { p: [0, y, 0], r: [Math.PI / 2, 0, 0] });
  if (L < 1) { B.add(cyl(0.04, 0.04, 0.04, 8), ring, { p: [0.12, 1.01, 0.08] }); B.add(cyl(0.04, 0.04, 0.04, 8), ring, { p: [-0.1, 1.01, -0.06] }); }
  return B.group('barrel');
}

function buildDeadTree(L) {
  const B = new Builder(L, 6);
  const bark = mat('bark', [0.16, 0.12, 0.09], 1);
  const rng = mulberry32(7), up = new THREE.Vector3(0, 1, 0), maxD = [3, 2, 1][L];
  const limb = (p0, dir, len, r0, r1) => {
    const d = dir.clone().normalize(), mid = p0.clone().addScaledVector(d, len / 2);
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d));
    B.add(cyl(r1, r0, len, B.s(9, 4)), bark, { p: mid.toArray(), r: [e.x, e.y, e.z] });
    return p0.clone().addScaledVector(d, len);
  };
  const branch = (p, dir, len, r, depth) => {
    const end = limb(p, dir, len, r, r * 0.62);
    if (depth <= 0) return;
    for (let i = 0; i < 2; i++) {
      const axis = new THREE.Vector3(rng() - 0.5, 0, rng() - 0.5).normalize();
      const nd = dir.clone().applyAxisAngle(axis, (0.45 + rng() * 0.5) * (i ? -1 : 1));
      if (nd.y < 0.1) nd.y = 0.1;
      branch(end, nd, len * 0.72, r * 0.62, depth - 1);
    }
  };
  branch(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.05, 1, 0.03), 3.3, 0.36, maxD);
  if (maxD >= 2) for (const [y, a] of [[1.7, 0.6], [2.4, 3.6], [2.9, 2.1]]) {
    branch(new THREE.Vector3(0, y, 0), new THREE.Vector3(Math.cos(a), 0.55, Math.sin(a)), 1.2, 0.09, maxD - 2);
  }
  const roots = [3, 4, 5][L === 0 ? 2 : L === 1 ? 1 : 0];
  for (let i = 0; i < roots; i++) {
    const a = (i / roots) * Math.PI * 2 + 0.4;
    limb(new THREE.Vector3(0, 0.12, 0), new THREE.Vector3(Math.cos(a), 0.05, Math.sin(a)), 0.9, 0.16, 0.04);
  }
  return B.group('deadtree');
}

function buildGurney(L) {
  const B = new Builder(L, 1.0);
  const frame = mat('frame', [0.55, 0.55, 0.52], 0.5, 0.7), mattress = mat('mattress', [0.55, 0.5, 0.42], 1), strap = mat('strap', [0.12, 0.07, 0.04], 0.8), wheel = mat('wheel', [0.04, 0.04, 0.04], 0.9);
  B.add(box(0.62, 0.1, 1.85), mattress, { p: [0, 0.85, 0] });
  B.add(box(0.5, 0.06, 0.3), mattress, { p: [0, 0.93, -0.7], r: [0.15, 0, 0] });   // pillow end
  for (const x of [-0.27, 0.27]) B.add(box(0.04, 0.04, 1.8), frame, { p: [x, 0.78, 0] });
  for (const z of [-0.7, 0.7]) B.add(box(0.58, 0.04, 0.04), frame, { p: [0, 0.78, z] });
  for (const x of [-0.27, 0.27]) for (const z of [-0.7, 0.7]) {
    B.add(cyl(0.02, 0.02, 0.5, B.s(6, 4)), frame, { p: [x, 0.52, z] });
    B.add(cyl(0.06, 0.06, 0.04, B.s(10, 6)), wheel, { p: [x, 0.07, z], r: [0, 0, Math.PI / 2] });
    B.add(cyl(0.015, 0.015, 0.4, 4), frame, { p: [x, 0.27, z] });
  }
  for (const x of [-0.33, 0.33]) { B.add(box(0.03, 0.03, 1.4), frame, { p: [x, 1.0, 0] }); if (L < 2) for (const z of [-0.6, 0.6]) B.add(box(0.03, 0.18, 0.03), frame, { p: [x, 0.92, z] }); }
  if (L < 2) for (const z of [-0.2, 0.25, 0.6]) B.add(box(0.66, 0.015, 0.08), strap, { p: [0, 0.906, z] });
  return B.group('gurney');
}

function buildMedkit(L) {
  const B = new Builder(L, 0.2);
  const white = mat('kitWhite', [0.62, 0.6, 0.55], 0.6), red = mat('kitRed', [0.45, 0.03, 0.03], 0.6), grey = mat('kitMetal', [0.25, 0.25, 0.25], 0.5, 0.6);
  B.add(box(0.28, 0.17, 0.1), white, { p: [0, 0.085, 0] });
  for (const z of [0.052, -0.052]) { B.add(box(0.07, 0.02, 0.004), red, { p: [0, 0.095, z] }); B.add(box(0.02, 0.07, 0.004), red, { p: [0, 0.095, z] }); }
  B.add(box(0.1, 0.02, 0.06), grey, { p: [0, 0.18, 0] });
  if (L < 2) B.add(box(0.03, 0.03, 0.012), grey, { p: [0, 0.14, 0.056] });
  return B.group('medkit');
}

function buildWardrobe(L) {
  const B = new Builder(L, 2.2);
  const wood = mat('wardWood', [0.27, 0.17, 0.1], 0.8), inner = mat('wardInner', [0.05, 0.03, 0.02], 1), brass = mat('brass', [0.45, 0.33, 0.1], 0.4, 0.8);
  const W = 1.1, D = 0.55, H = 2.1;
  for (const x of [-W / 2 + 0.02, W / 2 - 0.02]) B.add(box(0.04, H, D), wood, { p: [x, 0.1 + H / 2, 0] });
  B.add(box(W, H, 0.03), inner, { p: [0, 0.1 + H / 2, -D / 2 + 0.015] });
  B.add(box(W, 0.05, D), wood, { p: [0, 0.1 + H - 0.025, 0] });
  B.add(box(W, 0.05, D), wood, { p: [0, 0.125, 0] });
  B.add(box(W - 0.04, 0.02, D - 0.04), inner, { p: [0, 0.16, 0] });
  if (L < 2) for (const x of [-W / 2 + 0.05, W / 2 - 0.05]) for (const z of [-D / 2 + 0.05, D / 2 - 0.05]) B.add(box(0.06, 0.1, 0.06), wood, { p: [x, 0.05, z] });
  if (L < 1) B.add(box(W + 0.08, 0.08, D + 0.06), wood, { p: [0, 2.2 - 0.04, 0] });
  B.add(box(0.52, H - 0.08, 0.03), wood, { p: [-W / 4 - 0.01, 0.1 + H / 2, D / 2 - 0.015] });   // left door, closed
  if (L < 2) B.add(box(0.025, 0.14, 0.03), brass, { p: [-0.04, 1.1, D / 2 + 0.02] });
  const g = B.group('wardrobe');
  // right door as its own node so gameplay can open and close it later; it is saved ajar
  const D2 = new Builder(L, 2.2);
  D2.add(box(0.52, H - 0.08, 0.03), wood, { p: [-0.26, 1.04, 0] });
  if (L < 2) D2.add(box(0.025, 0.14, 0.03), brass, { p: [-0.48, 1.0, 0.02] });
  const door = D2.group('doorR'); door.position.set(W / 2 - 0.03, 0.1, D / 2 - 0.015); door.rotation.y = 0.9;
  g.add(door);
  g.userData.tris = B.tris + D2.tris;
  return g;
}

// The Listener (v2): over 3 m tall, emaciated, hunched, with arms that reach its ankles, exposed ribs and spine, stitched wounds,
// and no eyes: its face is two halves that split open down the middle, ringed with teeth. Every joint is a named pivot node
// (legL shinL legR shinR torso chest neck head faceL faceR armL foreL armR foreR) so the game animates it without a skeleton.
function buildListener(L) {
  const skin = mat('skin', [0.55, 0.58, 0.52], 0.8), flesh = mat('flesh', [0.3, 0.05, 0.05], 0.45), bone = mat('boneRidge', [0.72, 0.68, 0.58], 0.6);
  const voidM = mat('void', [0.01, 0.01, 0.01], 0.4), gown = mat('gown', [0.5, 0.5, 0.46], 1), teeth = mat('teeth', [0.75, 0.72, 0.6], 0.4), thread = mat('thread', [0.02, 0.02, 0.02], 0.9);
  const HH = 4.0, PI2 = Math.PI / 2, cone = (r, h, sg = 5) => new THREE.ConeGeometry(r, h, sg);
  const node = (B, name, pos, rot = [0, 0, 0]) => { const g = B.group(name); g.position.set(...pos); g.rotation.set(...rot); return g; };
  const root = new THREE.Group(); root.name = 'listener';

  for (const [name, sn, x] of [['legL', 'shinL', -0.16], ['legR', 'shinR', 0.16]]) {
    const T = new Builder(L, HH, 1.72);
    T.add(cyl(.1, .07, .8, T.s(10, 5)), skin, { p: [0, -.4, 0] });
    T.add(sph(.075, T.s(10, 5), T.s(8, 4)), bone, { p: [0, -.8, .005] });
    if (L < 2) T.add(cone(.028, .08), bone, { p: [0, -.8, .075], r: [PI2, 0, 0] });
    if (L < 1) T.add(sph(.05, 8, 6), flesh, { p: [x > 0 ? .05 : -.05, -.38, .075], sc: [1, 1.5, .35] });
    const S = new Builder(L, HH, .92);
    S.add(cyl(.065, .04, .85, S.s(8, 4)), skin, { p: [0, -.425, 0] });
    S.add(sph(.045, 8, 6), bone, { p: [0, -.85, 0] });
    S.add(box(.09, .04, .3), skin, { p: [0, -.9, .1] });
    if (L < 2) for (const tx of [-.03, 0, .03]) S.add(cyl(.012, .007, .15, 4), bone, { p: [tx, -.905, .27], r: [PI2, 0, 0] });
    const leg = node(T, name, [x, 1.72, 0], [-.15, 0, 0]); leg.add(node(S, sn, [0, -.8, 0], [.35, 0, 0])); root.add(leg);
  }

  const T = new Builder(L, HH, 1.72);
  T.add(box(.4, .2, .24), skin, { p: [0, .05, 0] });
  T.add(cyl(.13, .15, .62, T.s(12, 6)), skin, { p: [0, .36, 0] });
  T.add(sph(.08, 8, 6), flesh, { p: [.02, .3, .13], sc: [1.2, 1.8, .35] });
  if (L < 1) for (let i = 0; i < 5; i++) T.add(box(.11, .008, .008), thread, { p: [.02, .18 + i * .065, .145], r: [0, 0, i % 2 ? .5 : -.5] });
  if (L < 2) for (const [x, z, rz] of [[-.1, .1, .06], [.08, .11, -.05], [0, -.11, 0], [.12, -.05, -.07], [-.12, -.06, .08]]) T.add(box(.07, .5, .012), gown, { p: [x, -.12, z], r: [0, 0, rz] });
  const torso = node(T, 'torso', [0, 1.72, 0], [.26, 0, 0]);

  const C = new Builder(L, HH, 2.4), rAt = y => .14 + .08 * (y / .85);
  C.add(cyl(.22, .14, .85, C.s(12, 6)), skin, { p: [0, .425, 0] });
  if (L < 2) { const n = L === 0 ? 7 : 4; for (let i = 0; i < n; i++) { const y = .12 + i * (.66 / (n - 1)); C.add(tor(rAt(y) + .012, .014, 4, C.s(14, 6)), bone, { p: [0, y, 0], r: [PI2, 0, 0], sc: [1, .9, 1] }); } }
  if (L < 1) for (let i = 0; i < 7; i++) C.add(sph(.03, 6, 4), bone, { p: [0, .1 + i * .11, -(rAt(.1 + i * .11) + .01)] });
  if (L < 2) { C.add(cyl(.03, .03, .62, 6), bone, { p: [0, .82, .03], r: [0, 0, PI2] }); for (const [x, y, sz] of [[.09, .5, .06], [-.1, .25, .05]]) C.add(sph(sz, 8, 6), flesh, { p: [x, y, rAt(y) + .01], sc: [1, 1.3, .3] }); }
  const chest = node(C, 'chest', [0, .65, 0], [.18, 0, 0]); torso.add(chest);

  for (const [name, fn, sx] of [['armL', 'foreL', -1], ['armR', 'foreR', 1]]) {
    const A = new Builder(L, HH, 2.4);
    A.add(cyl(.055, .04, .95, A.s(8, 4)), skin, { p: [0, -.475, 0] }); A.add(sph(.05, 8, 6), bone, { p: [0, -.95, 0] });
    if (L < 2) { A.add(cone(.03, .1), bone, { p: [sx * .04, .04, 0], r: [0, 0, -sx] }); A.add(cone(.025, .09), bone, { p: [0, -.95, -.06], r: [-PI2, 0, 0] }); }
    if (L < 1) A.add(sph(.04, 8, 6), flesh, { p: [0, -.4, .05], sc: [1, 1.6, .3] });
    const Fo = new Builder(L, HH, 1.4);
    Fo.add(cyl(.04, .025, 1.1, Fo.s(8, 4)), skin, { p: [0, -.55, 0] }); Fo.add(sph(.03, 6, 4), bone, { p: [0, -1.1, 0] }); Fo.add(box(.08, .16, .03), skin, { p: [0, -1.18, 0] });
    if (L < 2) { for (let i = 0; i < 4; i++) { const fx = -.03 + i * .02; Fo.add(cyl(.01, .008, .22, 4), bone, { p: [fx, -1.36, .02], r: [-.2, 0, 0] }); Fo.add(cyl(.008, .004, .2, 4), bone, { p: [fx, -1.54, .07], r: [-.8, 0, 0] }); if (L < 1) Fo.add(cone(.01, .05, 4), bone, { p: [fx, -1.63, .15], r: [-1.6, 0, 0] }); }
      Fo.add(cyl(.011, .008, .2, 4), bone, { p: [sx * .055, -1.3, .03], r: [-.6, 0, sx * .5] }); }
    const arm = node(A, name, [sx * .29, .8, 0], [0, 0, sx * .1]); arm.add(node(Fo, fn, [0, -.95, 0], [-.2, 0, 0])); chest.add(arm);
  }

  const N = new Builder(L, HH, 3.3);
  N.add(cyl(.04, .06, .45, N.s(8, 4)), skin, { p: [0, .225, 0] });
  if (L < 1) for (const x of [-.025, 0, .025]) N.add(cyl(.007, .01, .4, 4), flesh, { p: [x, .22, .045] });
  const neck = node(N, 'neck', [0, .86, .02], [.55, 0, 0]); chest.add(neck);

  const Hd = new Builder(L, HH, 3.7);
  Hd.add(sph(.1, 8, 6), flesh, { p: [0, .26, .02], sc: [.6, 1.3, .7] });   // the dark red inside, seen when the face opens
  if (L < 1) for (let i = 0; i < 6; i++) Hd.add(cyl(.003, .004, .45, 3), voidM, { p: [(i - 2.5) * .03, .12, -.13], r: [i % 2 ? .1 : -.1, 0, (i - 2.5) * .04] });
  const head = node(Hd, 'head', [0, .45, 0], [-.45, 0, 0]); neck.add(head);
  for (const [name, sx] of [['faceL', -1], ['faceR', 1]]) {
    const Fc = new Builder(L, HH, 3.7);
    Fc.add(new THREE.SphereGeometry(.15, Fc.s(12, 6), Fc.s(10, 5), sx < 0 ? -PI2 : PI2, Math.PI), skin, { p: [0, 0, .1], sc: [.8, 1.5, .85] });
    Fc.add(box(.004, .4, .26), flesh, { p: [0, 0, .1] });
    Fc.add(sph(.03, 8, 6), voidM, { p: [sx * .05, .07, .2] });   // sunken, empty eye socket
    if (L < 2) Fc.add(box(.08, .02, .03), bone, { p: [sx * .05, .14, .2] });
    const nt = L === 0 ? 9 : 4;
    if (L < 2) for (let i = 0; i < nt; i++) { const y = -.19 + i * (.38 / (nt - 1)), z = .1 + .1275 * Math.sqrt(Math.max(0, 1 - (y / .225) ** 2)); Fc.add(cone(.011, .05, 4), teeth, { p: [sx * .004, y, z], r: [0, 0, sx * PI2] }); }
    head.add(node(Fc, name, [0, .26, -.1]));
  }
  root.add(torso);
  return root;
}

const BUILDERS = { listener: buildListener, sedan: buildSedan, crate: buildCrate, barrel: buildBarrel, deadtree: buildDeadTree, gurney: buildGurney, medkit: buildMedkit, wardrobe: buildWardrobe };

function triCount(obj) { let t = 0; obj.traverse(o => { if (o.isMesh) t += o.geometry.index.count / 3; }); return t; }

async function exportGLB(obj) {
  return Buffer.from(await new GLTFExporter().parseAsync(obj, { binary: true, onlyVisible: true }));
}

export async function generate(config, only = null) {
  fs.mkdirSync(OUT, { recursive: true });
  const report = [];
  for (const a of config.assets) {
    if (only && !only.includes(a.id)) continue;
    if (!BUILDERS[a.id]) { report.push({ id: a.id, status: 'no procedural builder' }); continue; }
    if (hasDownload(a.id)) { report.push({ id: a.id, status: 'skipped: a downloaded GLB exists, use assets:optimize' }); continue; }
    let norm = null, size = null; const tris = [];
    for (let L = 0; L < 3; L++) {
      const root = BUILDERS[a.id](L);
      if (L === 0) {   // normalise from LOD0 so every LOD shares the same scale and origin (feet at y=0, centred on x/z)
        root.updateMatrixWorld(true);
        const b = new THREE.Box3().setFromObject(root), sz = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
        const s = a.height / sz.y;
        norm = { s, pos: [-c.x * s, -b.min.y * s, -c.z * s] };
        size = [sz.x * s, sz.y * s, sz.z * s].map(v => Math.round(v * 1000) / 1000);
      }
      root.scale.setScalar(norm.s); root.position.set(...norm.pos);
      if (L > 0) {   // simplified LODs can be shorter or float (fewer branches, no feet): match LOD0's height and ground contact so they do not pop
        root.updateMatrixWorld(true);
        let bb = new THREE.Box3().setFromObject(root);
        const k = a.height / (bb.max.y - bb.min.y);
        if (Math.abs(k - 1) > 0.02) { root.scale.y = norm.s * k; root.updateMatrixWorld(true); bb = new THREE.Box3().setFromObject(root); }
        root.position.y -= bb.min.y;
      }
      tris.push(triCount(root));
      fs.writeFileSync(path.join(OUT, `${a.id}_lod${L}.glb`), await exportGLB(root));
    }
    fs.writeFileSync(path.join(OUT, `${a.id}.meta.json`), JSON.stringify({ size, source: 'procedural', tris }));
    report.push({ id: a.id, status: 'generated', tris, size });
  }
  return report;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cfg = JSON.parse(fs.readFileSync('tools/assets.config.json', 'utf8'));
  const only = process.argv[2] === '--only' ? process.argv[3].split(',') : null;
  for (const r of await generate(cfg, only)) console.log(`${r.id.padEnd(10)} ${r.status}${r.tris ? `  tris LOD0/1/2: ${r.tris.join('/')}  size: ${r.size.join(' x ')} m` : ''}`);
}