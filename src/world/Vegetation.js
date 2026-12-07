import * as THREE from 'three';
import { Merger } from './Furniture.js';
import { canvasTex, hex, mulberry } from './Tex.js';
import { distToRoad, ZONES, roadSamples } from './Roads.js';

// Detailed, varied vegetation: each variant is one merged geometry with vertex colours; instances are grouped by map cell so
// frustum culling works per cell. Trunk colliders only; bushes and grass are walk-through.
const VC = { vertexColors: true };
const jc = (r, c, v = 0.12) => c.map(x => Math.max(0, x * (1 + (r() - 0.5) * 2 * v)));
const cone = (r, h, s) => new THREE.ConeGeometry(r, h, s);
const cyl = (a, b, h, s) => new THREE.CylinderGeometry(a, b, h, s);
const ico = (r, d) => new THREE.IcosahedronGeometry(r, d);
const BARK = hex('#2b2118'), BARK2 = hex('#1f1812'), DEAD = hex('#352c24'), PALE = hex('#7a766a');
const GREENS = [hex('#0f2216'), hex('#14301c'), hex('#1b2f14'), hex('#22301a')];

function pine(r, H, R) {
  const M = new Merger(); const n = 6 + (r() * 3 | 0);
  M.add(cyl(.14 * H / 10, .3 * H / 10, H * .92, 6), VC, { p: [0, H * .46, 0], color: BARK });
  for (let i = 0; i < 4; i++) { const a = r() * 6.28, y = H * (.12 + r() * .25); M.add(cyl(.02, .05, 1.1, 4), VC, { p: [Math.cos(a) * .5, y, Math.sin(a) * .5], r: [Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2], color: BARK2 }); }
  for (let i = 0; i < n; i++) {
    if (i > 1 && r() < .14) continue;                                      // missing tiers break up the silhouette
    const t = i / n, rad = R * (1 - t * .88) * (.8 + r() * .4), hh = H * (.16 + r() * .06), y = H * (.2 + t * .68);
    M.add(cone(rad, hh, 7), VC, { p: [0, y + hh / 2, 0], r: [(r() - .5) * .3, r() * 6.28, (r() - .5) * .3], s: [1 + (r() - .5) * .3, 1, 1 + (r() - .5) * .3], color: jc(r, GREENS[(r() * 4) | 0]), jitter: rad * .14 });
  }
  M.add(cone(.12, H * .12, 5), VC, { p: [(r() - .5) * .3, H * .93, 0], r: [(r() - .5) * .5, 0, (r() - .5) * .5], color: BARK2 });
  return M.toGeometry(VC);
}

function oak(r) {
  const M = new Merger(), H = 4 + r() * 1.2;
  M.add(cyl(.25, .46, H, 8), VC, { p: [0, H / 2, 0], color: BARK, jitter: .06 });
  for (let i = 0; i < 3; i++) { const a = i * 2.1 + r(), up = .55 + r() * .25; M.add(cyl(.09, .2, 2.2, 5), VC, { p: [Math.cos(a) * .7, H - .3 + up, Math.sin(a) * .7], r: [Math.sin(a) * .8, 0, -Math.cos(a) * .8], color: BARK }); }
  const cols = [hex('#1d2c12'), hex('#26301a'), hex('#2f2a16'), hex('#3a2c14')], base = cols[(r() * 4) | 0], k = 7 + (r() * 3 | 0);
  for (let i = 0; i < k; i++) { const a = r() * 6.28, d = r() * 2.1, rad = 1.1 + r() * .9; M.add(ico(rad, 1), VC, { p: [Math.cos(a) * d, H + .8 + r() * 1.6, Math.sin(a) * d], s: [1, .8 + r() * .3, 1], color: jc(r, base, .18), jitter: .3 }); }
  return M.toGeometry(VC);
}

function birch(r) {
  const M = new Merger(), H = 6 + r() * 1.4;
  M.add(cyl(.1, .17, H, 6), VC, { p: [0, H / 2, 0], color: PALE });
  for (let i = 0; i < 7; i++) M.add(cyl(.178, .178, .05, 6), VC, { p: [0, .6 + i * (H / 8), 0], color: hex('#15110d') });
  for (let i = 0; i < 4; i++) { const a = r() * 6.28, y = H * (.5 + r() * .4); M.add(cyl(.02, .05, 1.6, 4), VC, { p: [Math.cos(a) * .6, y + .4, Math.sin(a) * .6], r: [Math.sin(a) * .9, 0, -Math.cos(a) * .9], color: PALE }); }
  for (let i = 0; i < 4; i++) M.add(ico(.55 + r() * .4, 1), VC, { p: [(r() - .5) * 1.8, H * .75 + r() * 1.4, (r() - .5) * 1.8], color: jc(r, hex('#3a3a1c'), .2), jitter: .2 });
  return M.toGeometry(VC);
}

function dead(r, broken) {
  const M = new Merger(), up = new THREE.Vector3(0, 1, 0), maxD = broken ? 1 : 3;
  const limb = (p0, dir, len, r0, r1) => {
    const d = dir.clone().normalize(), mid = p0.clone().addScaledVector(d, len / 2), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d));
    M.add(cyl(r1, r0, len, 6), VC, { p: mid.toArray(), r: [e.x, e.y, e.z], color: jc(r, DEAD, .15), jitter: .04 });
    return p0.clone().addScaledVector(d, len);
  };
  const branch = (p, dir, len, rr, depth) => {
    const end = limb(p, dir, len, rr, rr * .6); if (depth <= 0) return;
    for (let i = 0; i < 2; i++) { const nd = dir.clone().applyAxisAngle(new THREE.Vector3(r() - .5, 0, r() - .5).normalize(), (.45 + r() * .6) * (i ? -1 : 1)); if (nd.y < .1) nd.y = .1; branch(end, nd, len * .72, rr * .6, depth - 1); }
  };
  const lean = (r() - .5) * .35;
  branch(new THREE.Vector3(0, 0, 0), new THREE.Vector3(lean, 1, lean * .5), broken ? 2.6 + r() : 3.4 + r(), .32, maxD);
  if (!broken) for (const [y, a] of [[1.6, .6], [2.3, 3.7], [2.8, 2.2]]) branch(new THREE.Vector3(0, y, 0), new THREE.Vector3(Math.cos(a), .55, Math.sin(a)), 1.2, .09, 1);
  for (let i = 0; i < 4; i++) { const a = i * 1.6 + r(); limb(new THREE.Vector3(0, .1, 0), new THREE.Vector3(Math.cos(a), .05, Math.sin(a)), .8, .15, .04); }
  return M.toGeometry(VC);
}

function bush(r) {
  const M = new Merger(), c = jc(r, GREENS[(r() * 4) | 0], .2);
  for (let i = 0; i < 4 + (r() * 3 | 0); i++) { const rad = .35 + r() * .35; M.add(ico(rad, 0), VC, { p: [(r() - .5) * 1, rad * .6, (r() - .5) * 1], s: [1, .75, 1], color: jc(r, c, .15), jitter: .12 }); }
  return M.toGeometry(VC);
}
function deadShrub(r) {
  const M = new Merger();
  for (let i = 0; i < 9; i++) { const a = r() * 6.28, t = .5 + r() * .6; M.add(cyl(.008, .03, 1.2, 3), VC, { p: [Math.cos(a) * .25, .55, Math.sin(a) * .25], r: [Math.sin(a) * t, 0, -Math.cos(a) * t], color: jc(r, DEAD, .2) }); }
  return M.toGeometry(VC);
}

function grassGeo() {
  const a = new THREE.PlaneGeometry(.7, .55).translate(0, .27, 0), b = a.clone().rotateY(Math.PI / 2), c = a.clone().rotateY(Math.PI / 4);
  return [a, b, c];
}
const grassTex = () => canvasTex(128, 128, (g, w, h) => {
  const cols = ['#2f3e22', '#3a4a28', '#27331c', '#4a4a2a'];
  for (let i = 0; i < 26; i++) {
    const x = 6 + Math.random() * (w - 12), hh = 50 + Math.random() * 70, lean = (Math.random() - .5) * 26;
    g.strokeStyle = cols[i % 4]; g.lineWidth = 2 + Math.random() * 2; g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x + lean * .3, h - hh * .5, x + lean, h - hh); g.stroke();
  }
});

export function buildVegetation(world, count = 1) {
  const r = mulberry(1337), scene = world.scene;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const variants = {
    pine: [pine(r, 11, 2.4), pine(r, 13, 2.1), pine(r, 9, 2.8)], oak: [oak(r), oak(r)], birch: [birch(r), birch(r)],
    dead: [dead(r, false), dead(r, false), dead(r, true)], bush: [bush(r), bush(r), bush(r)], shrub: [deadShrub(r), deadShrub(r)]
  };
  const blocked = (x, z, pad = 0.6) => world.colliders.some(c => c.h > 0.5 && x > c.minX - pad && x < c.maxX + pad && z > c.minZ - pad && z < c.maxZ + pad);
  const inTown = (x, z) => Math.abs(x) < 26 && z < -10 && z > -112;
  const cells = new Map(), CELL = 110;
  const put = (geo, x, z, s, ry, tint, shadow) => {
    const k = `${variantId.get(geo)}_${Math.floor(x / CELL)}_${Math.floor(z / CELL)}`;
    if (!cells.has(k)) cells.set(k, { geo, items: [], shadow });
    cells.get(k).items.push({ x, z, s, ry, tint });
  };
  const variantId = new Map(); let vid = 0; Object.values(variants).flat().forEach(g => variantId.set(g, vid++));
  const pick = a => a[(r() * a.length) | 0];
  const spawn = (type, n, area, ok, trunk) => {
    let made = 0, tries = 0;
    while (made < n && tries++ < n * 40) {
      const x = area.x0 + r() * (area.x1 - area.x0), z = area.z0 + r() * (area.z1 - area.z0);
      if (distToRoad(x, z) < (type === 'bush' || type === 'shrub' ? 0.8 : 2.6) || ZONES.some(q => Math.hypot(x - q.x, z - q.z) < q.r)) continue;   // keep roads, trails and the clearings of the places free
      if (inTown(x, z) || (Math.abs(x - 10) < 6 && z > -12 && z < -3) || !ok(x, z)) continue;
      const s = (type === 'bush' || type === 'shrub') ? .7 + r() * .9 : .75 + r() * .6;
      put(pick(variants[type]), x, z, s, r() * 6.28, [.85 + r() * .3, .85 + r() * .3, .85 + r() * .3], !(type === 'bush' || type === 'shrub'));
      if (trunk) world.addCollider(x, z, .6 * s, .6 * s);
      made++;
    }
  };
  const W = { x0: -185, x1: 185, z0: -283, z1: 100 }, free = (x, z) => !blocked(x, z, 1.2);
  spawn('pine', 480 * count, W, free, true); spawn('oak', 170 * count, W, free, true);
  spawn('birch', 140 * count, W, free, true); spawn('dead', 190 * count, W, free, true);
  spawn('bush', 650 * count, W, (x, z) => !blocked(x, z, 1), false);
  spawn('shrub', 190 * count, W, (x, z) => !blocked(x, z, 1), false);

  const tm = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
  for (const { geo, items, shadow } of cells.values()) {
    const m = new THREE.InstancedMesh(geo, mat, items.length);
    items.forEach((it, i) => {
      q.setFromEuler(e.set((r() - .5) * .06, it.ry, (r() - .5) * .06));
      tm.compose(new THREE.Vector3(it.x, 0, it.z), q, new THREE.Vector3(it.s * (.92 + r() * .16), it.s * (.9 + r() * .2), it.s * (.92 + r() * .16)));
      m.setMatrixAt(i, tm); m.setColorAt(i, col.setRGB(...it.tint));
    });
    m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m);
  }

  // grass tufts around the road and the town only (cheap alpha-tested crossed quads)
  const gg = new THREE.BufferGeometry(), parts = grassGeo();
  const gm = new Merger(); const gmat = new THREE.MeshStandardMaterial({ map: grassTex(), alphaTest: .45, side: THREE.DoubleSide, roughness: 1 });
  parts.forEach(p => gm.add(p, gmat));
  const grassGeometry = gm.toGeometry(gmat), gcells = new Map();
  let g = 0, tries = 0; const NG = 4200 * count, segs = roadSamples();
  while (g < NG && tries++ < NG * 6) {
    const s = segs[(r() * segs.length) | 0], t = r(), off = (s.hw + 0.4 + r() * 6) * (r() < .5 ? -1 : 1), L = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1;   // grass grows along roads and trails
    const x = s.ax + (s.bx - s.ax) * t - (s.bz - s.az) / L * off, z = s.az + (s.bz - s.az) * t + (s.bx - s.ax) / L * off;
    if (distToRoad(x, z) < 0.3 || blocked(x, z, .3) || Math.abs(x) > 175 || z > 100 || z < -283) continue;
    const k = `${Math.floor(x / 48)}_${Math.floor(z / 48)}`; if (!gcells.has(k)) gcells.set(k, []);
    gcells.get(k).push([x, z, .7 + r() * .9, r() * 6.28, .8 + r() * .35]); g++;
  }
  for (const list of gcells.values()) {
    const m = new THREE.InstancedMesh(grassGeometry, gmat, list.length);
    list.forEach(([x, z, s, ry, t], i) => { q.setFromEuler(e.set(0, ry, 0)); tm.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s, s)); m.setMatrixAt(i, tm); m.setColorAt(i, col.setRGB(t, t, t * .9)); });
    m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m);
  }
  return { instancedMeshes: cells.size + gcells.size, trees: [...cells.values()].reduce((a, c) => a + (c.shadow ? c.items.length : 0), 0) };
}