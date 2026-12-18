import * as THREE from 'three';
import { buildTown as buildTownHouses, dressHale } from './Houses.js';
import { buildVegetation } from './Vegetation.js';
import { makeItem, glowSprite, GLOW } from './Items.js';
import { buildRoads } from './Roads.js';
import { buildPlaces } from './Places.js';
import { buildLoot } from './Loot.js';
import { SUPPLY } from '../core/Supplies.js';
import { SHADOW, RAIN_COUNT, asSettings } from '../core/Graphics.js';
import { materials as lib, applyWorldUVs } from './Materials.js';

function canvasTex(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function noiseTex(base, spread, rx, ry, streaks = false) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) {
      const v = Math.floor(Math.random() * spread);
      g.fillStyle = `rgba(${v},${v},${v},0.18)`;
      g.fillRect(Math.random() * w, Math.random() * h, 2, streaks ? 14 : 2);
    }
  }, rx, ry);
}
let seed = 1337;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
// lighting tuning (Stage 1): raise HEMI/MOON if the world is too dark, lower if too washed out
const HEMI = 1.3, MOON = 0.7;   // Phase 1: ambient fill raised (hemisphere was 0.4, moon 0.6; the hemisphere colour is very dim, so it needs a large factor to matter) - navigable by moonlight, still dark, flashlight stays essential

export class World {
  constructor(scene, renderer = null) {
    this.scene = scene;
    this.colliders = [];
    this.interactables = [];
    this.doors = {}; this.surfaces = [];
    this.power = false;
    this.genPos = new THREE.Vector3(-23.5, 0.8, -27);
    scene.background = new THREE.Color(0x0a0f12);
    scene.fog = new THREE.FogExp2(0x0a0f12, 0.027);
    this.hemi = new THREE.HemisphereLight(0x5a7a92, 0x1e1b15, HEMI);
    this.moon = new THREE.DirectionalLight(0x7f9bc0, MOON);
    scene.add(this.hemi, this.moon, this.moon.target);
    this.setQuality('medium');
    if (renderer) this.buildEnv(renderer);

    this.wallMat = lib.material('plaster', { tint: '#5a534a' });   // interior walls: darker than the outside, flashlight-lit
    this.woodMat = lib.material('wood', { tint: '#b59f87' });
    this.floorMat = lib.material('wood', { tint: '#5e4e40', roughness: 1 });

    this.buildGround(); this.buildRoad(); buildRoads(this); this.buildTown();
    this.buildGate(); this.buildCar(); this.buildStreetlights(); this.buildRain();
    this.buildGuardBooth(); this.buildHaleHouse(); this.buildGenerator(); this.buildPoliceStation();
    this.addItem({ id: 'b1', item: 'battery', x: -4.5, y: 0.18, z: 22, label: 'Pick up battery' });
    this.addItem({ id: 'b2', item: 'battery', x: 6, y: 0.18, z: -36, label: 'Pick up battery' });
    this.addItem({ id: 'b3', item: 'battery', x: -11.5, y: 0.18, z: -44, label: 'Pick up battery' });
    this.addItem({ id: 'start_bandage', item: 'bandage', x: -3.3, y: 0.18, z: 25, label: 'Take the bandage' });   // a first taste of medicine near the arrival road
    this.addItem({ id: 'start_food', item: 'cannedFood', x: -6.4, y: 0.18, z: 20.6, label: 'Take the canned food' });
    buildPlaces(this);   // church, gas station, sawmill, camp, containers, hospital...
    buildLoot(this);     // resolves every loot slot registered above through the loot tables
    this.buildForest();   // last: vegetation avoids everything built before it
    this.uvStats = applyWorldUVs(this.scene);   // texture density from world position for every material that asks for it
    this.collectShadowCasters();
  }

  addCollider(x, z, w, d, h = 20) {
    const c = { minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, h };
    this.colliders.push(c); return c;
  }

  box(x, y, z, w, h, d, mat, collide = false, ch) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; this.scene.add(m);
    if (collide) this.addCollider(x, z, w, d, ch ?? y + h / 2);
    return m;
  }

  buildGround() {
    const geo = new THREE.PlaneGeometry(400, 420, 128, 128), pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {   // large-scale mud / moss / dead-grass patches break up the tiling
      const x = pos.getX(i), y = pos.getY(i);
      const n = 0.5 + 0.25 * Math.sin(x * 0.07) * Math.sin(y * 0.05) + 0.15 * Math.sin(x * 0.19 + 1) * Math.sin(y * 0.17) + 0.1 * (rnd() - 0.5);
      col[i * 3] = n * 1.3; col[i * 3 + 1] = n * 1.43; col[i * 3 + 2] = n * 1.06;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.Mesh(geo, lib.material('grass', { vertexColors: true, tint: '#cfd6c4', normalScale: 1.1 }));   // zone tint comes from the vertex colours, relief from the normal map
    m.rotation.x = -Math.PI / 2; m.position.set(0, 0, -90); m.receiveShadow = true; this.scene.add(m);
  }

  buildRoad() {
    const asphalt = lib.material('asphalt', { roughness: 0.55, polygonOffset: 3 }); asphalt.userData.noShadow = true;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(8, 170), asphalt);
    road.rotation.x = -Math.PI / 2; road.position.set(0, 0.02, -25); road.receiveShadow = true; this.scene.add(road);
    // faded lane markings as a transparent overlay (the asphalt itself tiles by world position, the paint does not)
    const paint = canvasTex(128, 256, (g, w, h) => {
      g.fillStyle = '#4a4636'; g.fillRect(w / 2 - 2, 20, 4, 70); g.fillRect(w / 2 - 2, 150, 4, 70);
      g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(0,0,0,${0.25 + Math.random() * 0.5})`; g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 3, 2 + Math.random() * 6); }
    }, 1, 36);
    const marks = new THREE.Mesh(new THREE.PlaneGeometry(8, 170), new THREE.MeshStandardMaterial({ map: paint, transparent: true, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
    marks.material.userData.noShadow = true; marks.rotation.x = -Math.PI / 2; marks.position.set(0, 0.02, -25); this.scene.add(marks);
  }

  buildForest() { buildVegetation(this); }

  // Generic enterable building: four walls, one doorway (optionally with a hinged door), floor and ceiling.
  hollow(o) {
    const { id, x, z, w, d, h, side, doorW = 1.4, doorOff = 0, roof = 'flat', door = true, lock = null, mat = this.wallMat } = o, t = 0.3;
    const wall = (cx, cz, sx, sz, hh, y0, col) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, hh, sz), mat);
      m.position.set(cx, y0 + hh / 2, cz); m.castShadow = m.receiveShadow = true; this.scene.add(m);
      if (col) this.addCollider(cx, cz, sx, sz, 20);
    };
    const line = (alongZ, fixed, a0, a1, gap) => {
      const seg = (s, e, y0, hh, col) => {
        if (e - s < 0.01) return;
        const mid = (s + e) / 2, len = e - s;
        if (alongZ) wall(fixed, mid, t, len, hh, y0, col); else wall(mid, fixed, len, t, hh, y0, col);
      };
      if (gap === null) { seg(a0, a1, 0, h, true); return; }
      seg(a0, gap - doorW / 2, 0, h, true); seg(gap + doorW / 2, a1, 0, h, true); seg(gap - doorW / 2, gap + doorW / 2, 2.4, h - 2.4, false);
    };
    line(false, z - d / 2, x - w / 2, x + w / 2, side === 'n' ? x + doorOff : null);
    line(false, z + d / 2, x - w / 2, x + w / 2, side === 's' ? x + doorOff : null);
    line(true, x + w / 2, z - d / 2, z + d / 2, side === 'e' ? z + doorOff : null);
    line(true, x - w / 2, z - d / 2, z + d / 2, side === 'w' ? z + doorOff : null);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.floorMat);
    floor.rotation.x = -Math.PI / 2; floor.position.set(x, 0.03, z); floor.receiveShadow = true; this.scene.add(floor);
    this.box(x, h + 0.1, z, w + 0.4, 0.2, d + 0.4, mat);
    if (roof === 'pitch') {
      const r = new THREE.Mesh(new THREE.ConeGeometry(7.6, 3, 4), new THREE.MeshStandardMaterial({ color: 0x1a1412, roughness: 1 }));
      r.rotation.y = Math.PI / 4; r.position.set(x, h + 1.7, z); r.scale.z = 0.85; this.scene.add(r);
    }
    if (!door) return;

    const N = { e: [1, 0], w: [-1, 0], n: [0, -1], s: [0, 1] }[side];
    const A = (side === 'e' || side === 'w') ? [0, 1] : [1, 0];
    const gx = side === 'e' ? x + w / 2 : side === 'w' ? x - w / 2 : x + doorOff;
    const gz = side === 'n' ? z - d / 2 : side === 's' ? z + d / 2 : z + doorOff;
    const pivot = new THREE.Group();
    pivot.position.set(gx - A[0] * doorW / 2, 0, gz - A[1] * doorW / 2);
    const alongZ = A[1] === 1;
    const dm = new THREE.Mesh(new THREE.BoxGeometry(alongZ ? 0.1 : doorW - 0.04, 2.4, alongZ ? doorW - 0.04 : 0.1), this.woodMat);
    dm.position.set(alongZ ? 0 : doorW / 2, 1.2, alongZ ? doorW / 2 : 0); dm.castShadow = true;
    pivot.add(dm); this.scene.add(pivot);
    const col = alongZ ? this.addCollider(gx, gz, 0.3, doorW, 20) : this.addCollider(gx, gz, doorW, 0.3, 20);
    const openAngle = (A[1] === N[0] && -A[0] === N[1]) ? Math.PI / 2 : -Math.PI / 2;
    this.doors[id] = { id, pivot, collider: col, open: false, ang: 0, target: 0, openAngle, lock };
    this.addInteractable({ id: 'door_' + id, kind: 'door', doorId: id, pos: new THREE.Vector3(gx, 1.2, gz), range: 2.8 });
  }

  buildTown() { buildTownHouses(this); }

  buildHaleHouse() {
    this.hollow({ id: 'hale', x: -16, z: -24, w: 9, d: 11, h: 5.8, side: 'e', doorW: 1.4, roof: 'pitch', lock: { key: 'houseKey' } });
    this.box(-17.2, 0.45, -22.5, 2, 0.9, 1.1, this.woodMat, true, 0.9);             // table
    this.box(-20.1, 1, -27, 0.6, 2, 3, this.woodMat, true, 2);                      // shelf
    this.box(-14.5, 0.25, -26.5, 0.5, 0.5, 0.5, this.woodMat, true, 0.5);           // chair
    this.addItem({ id: 'journal', item: 'doc', doc: 'journal', x: -17.2, y: 0.93, z: -22.5, label: 'Read the journal' });
    this.addItem({ id: 'fuse', item: 'fuse', x: -19.85, y: 1.3, z: -27, label: 'Take the fuse' });
    dressHale(this);   // exterior damage and furniture around the existing objects
  }

  buildGuardBooth() {
    this.hollow({ id: 'booth', x: 10, z: -7, w: 3.4, d: 3.4, h: 2.8, side: 'w', doorW: 1.2, door: false });
    this.box(10.8, 0.45, -7, 0.7, 0.9, 2, this.woodMat, true, 0.9);
    this.addItem({ id: 'houseKey', item: 'houseKey', x: 10.8, y: 0.93, z: -6.4, label: 'Take the Hale house key' });
    this.addItem({ id: 'boothLog', item: 'doc', doc: 'boothLog', x: 10.8, y: 0.93, z: -7.6, label: 'Read the gate log' });
  }

  buildGenerator() {
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color: 0x3a3f2a, roughness: 0.6, metalness: 0.6 });
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1, 1), m); b.position.y = 0.5;
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.4, 12), m); t.rotation.z = Math.PI / 2; t.position.y = 1.2;
    g.add(b, t); g.position.set(this.genPos.x, 0, this.genPos.z);
    g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    this.scene.add(g);
    this.addCollider(this.genPos.x, this.genPos.z, 1.6, 1, 1.9);
    this.blob(this.genPos.x, this.genPos.z, 2.6, 1.8, 0, 0.55);
    this.addInteractable({ id: 'generator', kind: 'generator', pos: this.genPos, range: 3 });
  }

  buildPoliceStation() {
    this.hollow({ id: 'police', x: 0, z: -100, w: 14, d: 8, h: 4.5, side: 's', doorW: 1.8, lock: { power: true } });
    this.box(0, 0.45, -102.2, 3, 0.9, 1, this.woodMat, true, 0.9);
    this.addItem({ id: 'report', item: 'doc', doc: 'report', x: 0, y: 0.93, z: -102.2, label: 'Read the incident report' });
    this.addItem({ id: 'pack_police', item: 'batteryPack', x: 0.9, y: 0.95, z: -102.2, label: 'Take the battery pack' });
    this.addItem({ id: 'mk_police', item: 'medkit', x: -0.9, y: 0.95, z: -102.2, label: 'Take the medkit' });
    this.indicatorMat = new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xaa1111, emissiveIntensity: 1.4 });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), this.indicatorMat);
    lamp.position.set(0, 3.2, -95.75); this.scene.add(lamp);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(6, 0.7, 0.1), new THREE.MeshStandardMaterial({
      map: canvasTex(512, 64, (g, w, h) => { g.fillStyle = '#1b1d22'; g.fillRect(0, 0, w, h); g.fillStyle = '#9aa3b0'; g.font = '40px Georgia'; g.textAlign = 'center'; g.fillText('CONSTABLE', w / 2, 46); }), roughness: 0.9 }));
    sign.position.set(0, 3.8, -95.7); this.scene.add(sign);
  }

  buildGate() {
    const m = new THREE.MeshStandardMaterial({ color: 0x1f1f1d, roughness: 0.8, metalness: 0.5 });
    for (const x of [-5.5, 5.5]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.8, 5, 0.8), m); p.position.set(x, 2.5, -10); p.castShadow = true; this.scene.add(p);
      this.addCollider(x, -10, 0.8, 0.8);
    }
    const tex = canvasTex(512, 128, (g, w, h) => {
      g.fillStyle = '#2b2a24'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#b5ad98'; g.font = '56px Georgia'; g.textAlign = 'center'; g.fillText('BLACKWOOD', w / 2, 62);
      g.font = '22px Georgia'; g.fillText('Pop. 1,204 - Please drive carefully', w / 2, 100);
    });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(10, 1.6, 0.2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
    sign.position.set(0, 4.8, -10); sign.rotation.z = 0.03; this.scene.add(sign);
  }

  buildCar() {
    const g = new THREE.Group();
    const body = new THREE.MeshStandardMaterial({ color: 0x3a1c1a, roughness: 0.5, metalness: 0.5 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.3, metalness: 0.7 });
    const b = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.9, 1.9), body); b.position.y = 0.75;
    const c = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 1.7), dark); c.position.set(-0.2, 1.55, 0);
    g.add(b, c);
    for (const [x, z] of [[1.4, 0.95], [1.4, -0.95], [-1.4, 0.95], [-1.4, -0.95]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.3, 14), dark);
      w.rotation.x = Math.PI / 2; w.position.set(x, 0.38, z); g.add(w);
    }
    g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    g.position.set(3.2, 0, 38); g.rotation.y = 0.5; this.scene.add(g);
    this.addCollider(3.2, 38, 4.2, 3.2, 2);
    this.blob(3.2, 38, 6, 3.6, 0.5, 0.65);
    this.addInteractable({ id: 'car', kind: 'car', pos: new THREE.Vector3(3.2, 1, 38), range: 4, label: 'Search the car' });
  }

  buildStreetlights() {
    const m = new THREE.MeshStandardMaterial({ color: 0x1b1b19, roughness: 0.8, metalness: 0.6 });
    this.flicker = []; this.powerLights = []; this.lampMats = [];
    for (let i = 0; i < 8; i++) {
      const z = 20 - i * 14, x = i % 2 ? 5 : -5;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 6, 6), m); pole.position.set(x, 3, z); pole.castShadow = true;
      const lm = new THREE.MeshStandardMaterial({ color: 0x1b1b19, emissive: 0xffc880, emissiveIntensity: 0, roughness: 0.6 });
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.15, 0.4), lm); head.position.set(x * 0.8, 6, z);
      this.lampMats.push(lm);
      this.scene.add(pole, head);
      this.addCollider(x, z, 0.3, 0.3);
      if (i === 2 || i === 5 || i === 3 || i === 6) {
        const l = new THREE.PointLight(0xffc880, 0, 32, 2); l.position.set(x * 0.8, 5.7, z); this.scene.add(l);
        if (i === 2 || i === 5) this.flicker.push({ l, ph: rnd() * 10 }); else this.powerLights.push(l);
      }
    }
  }

  setPower(on) {
    this.power = on;
    this.lampMats.forEach(m => { m.emissiveIntensity = on ? 1.6 : 0; });
    this.powerLights.forEach(l => { l.intensity = on ? 55 : 0; });
    if (this.indicatorMat) {
      this.indicatorMat.emissive.set(on ? 0x22cc44 : 0xaa1111); this.indicatorMat.color.set(on ? 0x003311 : 0x330000);
    }
  }

  buildRain() {
    this.rainN = 1800;
    this.rainOff = new Float32Array(this.rainN * 3);
    for (let i = 0; i < this.rainN; i++) {
      this.rainOff[i * 3] = (rnd() - 0.5) * 36; this.rainOff[i * 3 + 1] = rnd() * 20; this.rainOff[i * 3 + 2] = (rnd() - 0.5) * 36;
    }
    this.rainPos = new Float32Array(this.rainN * 6);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x8aa0b0, transparent: true, opacity: 0.28, fog: true }));
    this.rain.frustumCulled = false; this.scene.add(this.rain);
  }

  // Moon shadows follow the player; quality sets resolution and range (off on Low)
  // Instanced vegetation cells are the heaviest shadow casters (measured: ~90% of the shadow-pass triangles at the spawn).
  // Cells farther than SHADOW[...].vegDist from the player stop casting; nearby ones keep their full shadows.
  collectShadowCasters() {
    this.scene.updateMatrixWorld(true);
    this.shadowCells = [];
    this.scene.traverse(o => {
      if (!o.isInstancedMesh || !o.castShadow) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const c = o.geometry.boundingSphere.center.clone().applyMatrix4(o.matrixWorld);
      this.shadowCells.push({ mesh: o, x: c.x, z: c.z, r: o.geometry.boundingSphere.radius });
    });
    this.shadowCullT = 0;
  }
  updateShadowCells(dt, p) {
    this.shadowCullT -= dt; if (this.shadowCullT > 0) return; this.shadowCullT = 0.2;
    const d = this.vegDist;
    for (const c of this.shadowCells) c.mesh.castShadow = d === Infinity || Math.hypot(c.x - p.x, c.z - p.z) - c.r <= d;
  }

  setQuality(q) {
    const s = asSettings(q), sh = SHADOW[s.shadows], m = this.moon, c = m.shadow.camera;
    this.shSize = sh.moonSize; this.shExt = sh.ext; this.vegDist = sh.vegDist; if (this.shadowCells) this.shadowCullT = 0;
    m.castShadow = sh.moon;
    m.shadow.mapSize.set(this.shSize, this.shSize);
    c.left = c.bottom = -this.shExt; c.right = c.top = this.shExt; c.near = 1; c.far = 160; c.updateProjectionMatrix();
    m.shadow.bias = -0.0004; m.shadow.normalBias = 0.06;
    if (m.shadow.map) { m.shadow.map.dispose(); m.shadow.map = null; }
    this.fogFull = s.fog === 'full'; this.lightningOn = s.lightning;
    if (!this.fogFull && this.scene.fog) this.scene.fog.density = 0.027;
    if (!this.lightningOn && this.bolt) { this.bolt = null; m.intensity = MOON; this.hemi.intensity = HEMI; }
    this.rainActive = RAIN_COUNT[s.rain];
    if (this.rain) { this.rain.visible = this.rainActive > 0; this.rain.geometry.setDrawRange(0, this.rainActive * 2); }
  }

  // Tiny procedural night-sky environment (baked once) so wet road, paint and metal pick up soft reflections and fill light
  buildEnv(renderer) {
    try {
      const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene();
      const g = new THREE.SphereGeometry(50, 24, 12), p = g.attributes.position, c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const t = p.getY(i) / 50, k = t > 0 ? [0.05 + 0.1 * (1 - t), 0.07 + 0.12 * (1 - t), 0.1 + 0.12 * (1 - t)] : [0.015, 0.015, 0.015];
        c[i * 3] = k[0]; c[i * 3 + 1] = k[1]; c[i * 3 + 2] = k[2];
      }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      es.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true })));
      const moon = new THREE.Mesh(new THREE.SphereGeometry(4, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 0.9, 1).multiplyScalar(5) }));
      moon.position.set(-30, 35, 20); es.add(moon);
      this.scene.environment = pm.fromScene(es, 0.04).texture; pm.dispose();
    } catch (e) { console.warn('[world] environment map skipped', e); }
  }

  // Soft fake contact shadow under a prop (one shared texture, no extra lights)
  blob(x, z, w, d, ry = 0, opacity = 0.5) {
    if (!this.blobTex) this.blobTex = canvasTex(64, 64, (g, wd, h) => {
      const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, wd, h);
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({
      map: this.blobTex, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    mesh.rotation.x = -Math.PI / 2; mesh.position.y = 0.03; mesh.renderOrder = 1;
    const grp = new THREE.Group(); grp.position.x = x; grp.position.z = z; grp.rotation.y = ry; grp.add(mesh); this.scene.add(grp);
  }

  blackout(sec) { this.blackoutT = sec; }

  // true once when thunder should be heard (a couple of seconds after a lightning flash)
  takeThunder(t) {
    if (this.thunderAt && t >= this.thunderAt) { this.thunderAt = 0; return true; }
    return false;
  }

  addInteractable(it) { it.active = true; this.interactables.push(it); return it; }

  // Collectables: detailed model + soft pulsing glow (brighter while looked at). y is roughly the surface height + a hand's width.
  addItem({ id, item, doc, x, y, z, label }) {
    const mesh = makeItem(item, doc), base = y < 0.3 ? 0.03 : y - 0.06;
    mesh.position.set(x, base, z); mesh.rotation.y = ((id.length * 37) % 100) / 100 * 6.28;
    const glow = glowSprite(GLOW[item] || '#ffffff'); glow.position.set(0, 0.08, 0); mesh.add(glow);
    const big = !!SUPPLY[item]; if (big) glow.scale.set(1.0, 1.0, 1);   // medicine and food are tiny: a larger, brighter, longer-range glow so they can be found
    this.scene.add(mesh);
    const it = this.addInteractable({ id, kind: item === 'doc' ? 'doc' : 'pickup', item, doc, mesh, pos: new THREE.Vector3(x, y, z), label, range: 2.4 });
    (this.glows ||= []).push({ it, glow, big, ph: Math.random() * 6 });
  }

  highlight(it) { this.hl = it; }

  // a place where loot may appear (resolved later by Loot.js): group = building/area id, cat = loot table
  lootSlot(group, cat, x, y, z) { (this.lootSlots ||= []).push({ group, cat, x, y, z }); }

  // short burst of sparks where something was picked up
  spark(x, y, z, color = '#ffffff') {
    const n = 18, pos = new Float32Array(n * 3), vel = [];
    for (let i = 0; i < n; i++) { pos.set([x, y, z], i * 3); vel.push([(Math.random() - .5) * 1.6, .6 + Math.random() * 1.4, (Math.random() - .5) * 1.6]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color, size: .06, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    pts.frustumCulled = false; this.scene.add(pts); (this.sparks ||= []).push({ pts, vel, life: .7 });
  }

  // Walkable heights: stairs (ramps) and upper floors. Highest surface under (x, z) that is at most a step above y, else 0 (outdoors).
  floorY(x, z, y) {
    let best = 0;
    for (const s of this.surfaces || []) {
      if (x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) continue;
      const h = s.ramp ? s.h0 + (s.h1 - s.h0) * Math.max(0, Math.min(1, ((s.ramp === 'x' ? x : z) - s.a) / (s.b - s.a))) : s.h0;
      if (h <= y + 0.75 && h > best) best = h;
    }
    return best;
  }

  setActive(id, on) {
    const it = this.interactables.find(o => o.id === id);
    if (!it) return;
    it.active = on; if (it.mesh) it.mesh.visible = on;
  }

  setDoor(id, open, instant = false) {
    const d = this.doors[id]; if (!d) return;
    d.open = open; d.target = open ? d.openAngle : 0; d.collider.h = open ? -1 : 20;
    if (instant) { d.ang = d.target; d.pivot.rotation.y = d.ang; }
  }

  resetState() {
    this.interactables.forEach(i => this.setActive(i.id, true));
    Object.values(this.doors).forEach(d => this.setDoor(d.id, false, true));
    this.setPower(false);
  }

  update(dt, p, t) {
    this.updateShadowCells(dt, p);
    if (this.moon.castShadow) {   // snap the shadow frustum to whole texels so shadows do not shimmer while moving
      const st = (2 * this.shExt / this.shSize) * 8, sx = Math.round(p.x / st) * st, sz = Math.round(p.z / st) * st;
      this.moon.target.position.set(sx, 0, sz); this.moon.position.set(sx - 48, 42, sz + 26);
    } else { this.moon.target.position.set(p.x, 0, p.z); this.moon.position.set(p.x - 48, 42, p.z + 26); }
    if (this.fogFull) this.scene.fog.density = 0.027 * (1 + 0.08 * Math.sin(t * 0.13) + 0.04 * Math.sin(t * 0.37));
    if (this.nextBolt === undefined) this.nextBolt = t + 20 + Math.random() * 25;
    if (this.lightningOn && !this.bolt && t > this.nextBolt) { this.bolt = { t0: t, n: 2 + (Math.random() * 2 | 0) }; this.nextBolt = t + 40 + Math.random() * 60; this.thunderAt = t + 0.8 + Math.random() * 3; }
    if (this.bolt) {   // distant lightning: a few quick flashes of the moon and sky light
      const e = t - this.bolt.t0;
      const on = e < 0.08 || (e > 0.16 && e < 0.22) || (this.bolt.n > 2 && e > 0.3 && e < 0.34);
      this.moon.intensity = on ? 5 : MOON; this.hemi.intensity = on ? 1.5 : HEMI;
      if (e > 0.5) this.bolt = null;
    }
    for (const g of this.glows || []) {   // only items near the player are drawn/animated
      const near = g.it.active && Math.hypot(g.it.pos.x - p.x, g.it.pos.z - p.z) < (g.big ? 20 : 12); g.glow.visible = near;
      if (near) g.glow.material.opacity = g.it === this.hl ? 0.9 : (g.big ? 0.32 : 0.16) + 0.1 * Math.sin(t * 2.2 + g.ph);
    }
    for (let i = (this.sparks || []).length - 1; i >= 0; i--) {
      const sp = this.sparks[i]; sp.life -= dt;
      const a = sp.pts.geometry.attributes.position;
      for (let k = 0; k < sp.vel.length; k++) { sp.vel[k][1] -= 2.5 * dt; a.setXYZ(k, a.getX(k) + sp.vel[k][0] * dt, a.getY(k) + sp.vel[k][1] * dt, a.getZ(k) + sp.vel[k][2] * dt); }
      a.needsUpdate = true; sp.pts.material.opacity = Math.max(0, sp.life / .7);
      if (sp.life <= 0) { this.scene.remove(sp.pts); sp.pts.geometry.dispose(); sp.pts.material.dispose(); this.sparks.splice(i, 1); }
    }
    for (const f of this.flicker) {
      if (this.power) { f.l.intensity = 52; continue; }
      const v = Math.sin(t * 3 + f.ph) * Math.sin(t * 17 + f.ph * 2);
      f.l.intensity = v > 0.2 ? 42 + Math.random() * 16 : v > -0.1 ? 8 : 0;
    }
    if (this.blackoutT > 0) {   // scare: every light goes out for a few seconds
      this.blackoutT -= dt;
      for (const f of this.flicker) f.l.intensity = 0;
      this.powerLights.forEach(l => { l.intensity = 0; }); this.lampMats.forEach(m => { m.emissiveIntensity = 0; });
      if (this.blackoutT <= 0) this.setPower(this.power);
    }
    for (const d of Object.values(this.doors)) {
      d.ang += (d.target - d.ang) * Math.min(1, dt * 4); d.pivot.rotation.y = d.ang;
    }
    if (this.rainActive > 0) {   // writes straight into the typed array (no per-drop allocations)
      const a = this.rainPos, o = this.rainOff;
      for (let i = 0; i < this.rainActive; i++) {
        const j = i * 3, k = i * 6;
        o[j + 1] -= 16 * dt; if (o[j + 1] < 0) o[j + 1] += 20;
        const x = p.x + o[j], y = o[j + 1], z = p.z + o[j + 2];
        a[k] = x; a[k + 1] = y; a[k + 2] = z; a[k + 3] = x - 0.04; a[k + 4] = y + 0.45; a[k + 5] = z;
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
    }
  }
}