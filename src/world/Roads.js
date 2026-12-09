import * as THREE from 'three';
import { Merger, addParts } from './Furniture.js';
import { canvasTex, noiseTex, hex } from './Tex.js';

// Road network of the expanded world. Types: main (lined asphalt, 7 m), road (plain asphalt, 6 m), lane (gravel, 4.5 m), trail (dirt, 2.4 m).
// 'old' is the original straight strip (already rendered by World.buildRoad); it only takes part in distance queries.
const WIDTH = { main: 7, road: 6, lane: 4.5, trail: 2.4 };
export const ROADS = [
  { id: 'old', type: 'main', render: false, pts: [[0, -110], [0, 60]] },
  { id: 'south', type: 'main', pts: [[0, 60], [0, 98]] },
  { id: 'cross0', type: 'road', pts: [[-34, 0], [0, 0], [34, 0]] },
  { id: 'westBack', type: 'road', pts: [[-34, 0], [-34, -60], [-34, -118]] },
  { id: 'eastBack', type: 'road', pts: [[34, 0], [34, -60], [34, -118]] },
  { id: 'north', type: 'road', pts: [[-34, -118], [0, -118], [34, -118]] },
  { id: 'hospital', type: 'main', pts: [[0, -118], [0, -150], [8, -176], [26, -200], [32, -228], [16, -248], [14, -258]] },
  { id: 'mill', type: 'main', pts: [[-34, 0], [-62, 5], [-92, 16], [-124, 10]] },
  { id: 'quarry', type: 'main', pts: [[34, 0], [60, 0], [90, 0], [106, -26], [112, -62], [108, -100], [106, -124]] },
  { id: 'church', type: 'lane', pts: [[-34, -118], [-56, -126], [-68, -142], [-66, -160], [-64, -168]] },
  { id: 'gasLane', type: 'lane', pts: [[50, 3], [50, 11]] },
  { id: 'alleyW1', type: 'lane', pts: [[-3, -48], [-34, -48]] }, { id: 'alleyW2', type: 'lane', pts: [[-3, -80], [-34, -80]] },
  { id: 'alleyE1', type: 'lane', pts: [[3, -48], [34, -48]] }, { id: 'alleyE2', type: 'lane', pts: [[3, -80], [34, -80]] },
  { id: 'trailHunter', type: 'trail', pts: [[-34, -60], [-56, -62], [-76, -72], [-102, -70]] },
  { id: 'trailLoop', type: 'trail', pts: [[-110, -62], [-112, -34], [-108, 10]] },
  { id: 'trailCamp', type: 'trail', pts: [[34, -26], [52, -28], [72, -40], [84, -46]] },
  { id: 'trailCampN', type: 'trail', pts: [[84, -46], [96, -80], [104, -114]] },
  { id: 'drive_store', type: 'lane', pts: [[-35.5, -14], [-41.4, -14]] },
  { id: 'drive_pharmacy', type: 'lane', pts: [[-35.5, -32], [-41.4, -32]] },
  { id: 'drive_marsh', type: 'lane', pts: [[-35.5, -54], [-41.4, -54]] },
  { id: 'drive_garage', type: 'lane', pts: [[-35.5, -78], [-41.4, -78]] },
  { id: 'drive_cottage', type: 'lane', pts: [[-35.5, -98], [-41.4, -98]] },
  { id: 'drive_diner', type: 'lane', pts: [[35.5, -14], [41.4, -14]] },
  { id: 'drive_doctor', type: 'lane', pts: [[35.5, -38], [41.4, -38]] },
  { id: 'drive_keller', type: 'lane', pts: [[35.5, -64], [41.4, -64]] },
  { id: 'drive_radio', type: 'lane', pts: [[35.5, -86], [41.4, -86]] },
  { id: 'trailBunker', type: 'trail', pts: [[-64, -170], [-66, -182], [-86, -184], [-104, -186], [-118, -188]] }
];
export const ZONES = [];          // clearings that vegetation keeps out of: { x, z, r }
const SEG = [];                    // sampled segments for distance queries
export const CREEK_X = 74;

export function sample(r) {
  const P = r.pts.map(p => new THREE.Vector3(p[0], 0, p[1]));
  if (P.length === 2) { const n = Math.max(1, Math.round(P[0].distanceTo(P[1]) / 3)); return Array.from({ length: n + 1 }, (_, i) => P[0].clone().lerp(P[1], i / n)); }
  const c = new THREE.CatmullRomCurve3(P, false, 'centripetal'); return c.getSpacedPoints(Math.max(2, Math.round(c.getLength() / 3)));
}
// distance from (x, z) to the nearest road EDGE (negative = on a road)
export function distToRoad(x, z) {
  let best = 1e9;
  for (const s of SEG) {
    const dx = s.bx - s.ax, dz = s.bz - s.az, t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz || 1)));
    const d = Math.hypot(x - (s.ax + dx * t), z - (s.az + dz * t)) - s.hw; if (d < best) best = d;
  }
  return best;
}
export function roadSamples() { return SEG; }

function ribbon(pts, w, vRepeat) {
  const pos = [], uv = [], idx = []; let dist = 0;
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1, nx = -tz / l, nz = tx / l;
    if (i) dist += p.distanceTo(pts[i - 1]);
    pos.push(p.x + nx * w / 2, 0.02, p.z + nz * w / 2, p.x - nx * w / 2, 0.02, p.z - nz * w / 2); uv.push(0, dist / vRepeat, 1, dist / vRepeat);
    if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  if (g.attributes.normal.getY(0) < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}

function materials() {
  const m = (tex, pr, rough = .55) => { const x = new THREE.MeshStandardMaterial({ map: tex, roughness: rough, polygonOffset: true, polygonOffsetFactor: -pr, polygonOffsetUnits: -pr * 2 }); x.userData.noShadow = true; return x; };
  const speck = (g, w, h, n, a) => { for (let i = 0; i < n; i++) { const v = Math.random() * 60 | 0; g.fillStyle = `rgba(${v},${v},${v},${a})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } };
  const lined = canvasTex(128, 256, (g, w, h) => { g.fillStyle = '#111312'; g.fillRect(0, 0, w, h); speck(g, w, h, 2500, .2); g.fillStyle = '#4a4636'; g.fillRect(w / 2 - 2, 10, 4, 100); g.fillRect(w / 2 - 2, 138, 4, 100); g.fillStyle = 'rgba(120,120,110,.35)'; g.fillRect(6, 0, 3, h); g.fillRect(w - 9, 0, 3, h); });
  const plain = canvasTex(128, 256, (g, w, h) => { g.fillStyle = '#121413'; g.fillRect(0, 0, w, h); speck(g, w, h, 2800, .22); g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 1.5; for (let i = 0; i < 5; i++) { let x = Math.random() * w, y = Math.random() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (Math.random() - .5) * 20; y += 8 + Math.random() * 12; g.lineTo(x, y); } g.stroke(); } });
  const gravel = noiseTex('#4a463c', 80, 1, 1), dirt = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#2a2118'; g.fillRect(0, 0, w, h); speck(g, w, h, 1800, .25); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(w * .28, 0, 7, h); g.fillRect(w * .66, 0, 7, h); });
  return { main: m(lined, 3, .35), road: m(plain, 3.5, .4), lane: m(gravel, 2, .95), trail: m(dirt, 1, 1) };
}

// instanced poles: one merged geometry, many placements
function instancedPoles(scene, geo, list, shadow) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, metalness: .5 }), m = new THREE.InstancedMesh(geo, mat, list.length), tm = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  list.forEach((p, i) => { q.setFromEuler(e.set(p.tx || 0, p.ry || 0, p.tz || 0)); tm.compose(new THREE.Vector3(p.x, 0, p.z), q, new THREE.Vector3(1, 1, 1)); m.setMatrixAt(i, tm); });
  m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); return m;
}

function sign(world, x, z, yaw, lines, color = '#1d3a2c') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, 256, 96); g.strokeStyle = '#c8c4b0'; g.lineWidth = 3; g.strokeRect(4, 4, 248, 88);
  g.fillStyle = '#d8d4c0'; g.font = 'bold 26px Georgia'; g.textAlign = 'center'; lines.forEach((t, i) => g.fillText(t, 128, 36 + i * 32));
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const plate = new THREE.Mesh(new THREE.BoxGeometry(2.2, .85, .08), new THREE.MeshStandardMaterial({ map: tex, roughness: .6 })), pole = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 3, 6), new THREE.MeshStandardMaterial({ color: 0x2a2a28, metalness: .6, roughness: .6 }));
  const grp = new THREE.Group(); plate.position.y = 2.6; pole.position.y = 1.5; grp.add(plate, pole); grp.position.set(x, 0, z); grp.rotation.y = yaw; plate.castShadow = true; world.scene.add(grp); world.addCollider(x, z, .3, .3, 3);
}

export function buildRoads(world) {
  const M = new Merger(world.scene), mats = materials(); world.patrolNodes = world.patrolNodes || [];
  const lamps = [], utility = [], wires = [];
  for (const r of ROADS) {
    const pts = sample(r), w = WIDTH[r.type];
    for (let i = 1; i < pts.length; i++) SEG.push({ ax: pts[i - 1].x, az: pts[i - 1].z, bx: pts[i].x, bz: pts[i].z, hw: w / 2 });
    if (r.render === false) continue;
    M.add(ribbon(pts, w, r.type === 'trail' ? 8 : 16), mats[r.type]);
    if (r.type === 'trail' || r.id.startsWith('alley') || r.id.startsWith('drive') || r.id === 'gasLane') continue;
    const mid = pts[pts.length >> 1], end = pts[pts.length - 1];
    world.patrolNodes.push([pts[0].x, pts[0].z, 2], [mid.x, mid.z, 2], [end.x, end.z, 2]);
    let acc = 0, side = 1;   // lamp posts every ~30 m, alternating sides; utility poles every ~42 m on the long roads
    for (let i = 1; i < pts.length; i++) {
      acc += pts[i].distanceTo(pts[i - 1]);
      if (acc > 30 && !(Math.abs(pts[i].x) < 30 && pts[i].z < -8 && pts[i].z > -112)) {
        const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l, off = w / 2 + 1 + 0.4 * side;
        lamps.push({ x: b.x + nx * off * side, z: b.z + nz * off * side, ry: Math.atan2(side * nz, -side * nx), tz: (Math.random() < .25 ? (Math.random() - .5) * .25 : 0) }); acc = 0; side = -side;
      }
    }
    if (['mill', 'quarry', 'hospital'].includes(r.id)) for (let d = 20; d < pts.length * 3 - 10; d += 42) {
      const p = pts[Math.min(pts.length - 1, Math.round(d / 3))], q = pts[Math.min(pts.length - 1, Math.round(d / 3) + 1)], l = Math.hypot(q.x - p.x, q.z - p.z) || 1, nx = -(q.z - p.z) / l, nz = (q.x - p.x) / l;
      utility.push({ x: p.x + nx * (w / 2 + 3), z: p.z + nz * (w / 2 + 3), ry: Math.atan2(q.x - p.x, q.z - p.z) });
    }
  }
  M.flush('roads');

  const L = new Merger(world.scene), metal = { vertexColors: true }, pg = k => { const g = L.toGeometry(metal); L.b.clear(); return g; };
  addParts(L, metal, [['c', [.07, .1, 6, 6], [0, 3, 0], hex('#25272a')], ['b', [1.1, .14, .35], [.45, 6, 0], hex('#25272a')], ['b', [.5, .1, .3], [.9, 5.9, 0], hex('#3a3a30')]]);
  if (lamps.length) { instancedPoles(world.scene, pg(), lamps, true); lamps.forEach(l => world.addCollider(l.x, l.z, .3, .3, 6)); }
  addParts(L, metal, [['c', [.13, .17, 9, 6], [0, 4.5, 0], hex('#2a2218')], ['b', [2.4, .12, .12], [0, 8.4, 0], hex('#2a2218')], ['b', [1.6, .1, .1], [0, 7.6, 0], hex('#2a2218')]]);
  if (utility.length) {
    instancedPoles(world.scene, pg(), utility, true); utility.forEach(u => world.addCollider(u.x, u.z, .4, .4, 9));
    const pos = []; for (let i = 1; i < utility.length; i++) { const a = utility[i - 1], b = utility[i]; if (Math.hypot(a.x - b.x, a.z - b.z) > 60) continue;
      for (const dx of [-1.1, 1.1]) { const sx = Math.cos(a.ry) * dx, sz = -Math.sin(a.ry) * dx, tx = Math.cos(b.ry) * dx, tz = -Math.sin(b.ry) * dx; let px = a.x + sx, pz = a.z + sz, py = 8.4;
        for (let k = 1; k <= 6; k++) { const t = k / 6, nx = a.x + sx + (b.x + tx - a.x - sx) * t, nz = a.z + sz + (b.z + tz - a.z - sz) * t, ny = 8.4 - Math.sin(t * Math.PI) * 1.1; pos.push(px, py, pz, nx, ny, nz); px = nx; pz = nz; py = ny; } } }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); world.scene.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x0a0a0a })));
  }
  sign(world, 4.9, 4.6, 0, ['QUARRY RD  >', '< MILL RD', 'BLACKWOOD ^']);
  sign(world, 5.8, -113.4, 0, ['HOSPITAL ^ 160m', '< CHURCH LN'], '#1c2a44');
  buildCreek(world);
}

// North-south creek with two crossings (road bridge, footbridge). Colliders keep players and the creature out of the water.
function buildCreek(world) {
  const X = CREEK_X, scene = world.scene, noShadow = o => { o.userData.noShadow = true; return o; };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 356), new THREE.MeshStandardMaterial({ color: 0x0b161a, roughness: .06, metalness: .75, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -3 }));
  water.rotation.x = -Math.PI / 2; water.position.set(X, .016, -72); scene.add(water);
  const mud = new THREE.Mesh(new THREE.PlaneGeometry(9, 356), new THREE.MeshStandardMaterial({ map: noiseTex('#1a1610', 60, 1, 40), roughness: 1, polygonOffset: true, polygonOffsetFactor: -.5, polygonOffsetUnits: -1 })); mud.rotation.x = -Math.PI / 2; mud.position.set(X, .012, -72); mud.receiveShadow = true; scene.add(mud);
  for (const [z0, z1] of [[3.6, 104], [-39.2, -3.6], [-250, -43]]) world.addCollider(X, (z0 + z1) / 2, 4.4, Math.abs(z1 - z0), 20);
  const B = new Merger(scene), D = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 }), wood = hex('#33261a'), rail = hex('#2a2018');
  const bridge = (z, len, wid) => {   // deck across the creek with rails along both sides
    addParts(B, D, [['b', [len, .16, wid], [X, .08, z], wood], ['b', [len, .9, .14], [X, .6, z - wid / 2], rail], ['b', [len, .9, .14], [X, .6, z + wid / 2], rail], ...[-len / 2 + .2, 0, len / 2 - .2].flatMap(dx => [['b', [.14, 1.1, .14], [X + dx, .55, z - wid / 2], rail], ['b', [.14, 1.1, .14], [X + dx, .55, z + wid / 2], rail]])]);
    for (const s of [-1, 1]) world.addCollider(X, z + s * (wid / 2 + .05), len, .2, 2);
  };
  bridge(0, 8, 7); bridge(-41, 6, 3);
  B.flush('bridges');
  world.patrolNodes.push([X - 6, 0, 2], [X + 6, 0, 2], [X - 5, -41, 2], [X + 5, -43, 2]);
}