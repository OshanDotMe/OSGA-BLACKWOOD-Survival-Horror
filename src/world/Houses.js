import * as THREE from 'three';
import { canvasTex, noiseTex, hex, mulberry } from './Tex.js';
import { Merger, CAT, mkGeo, addParts } from './Furniture.js';
import { materials as lib } from './Materials.js';

// Unique house exteriors (roof types, damaged windows/doors, porches, decals) and furnished interiors with their own layouts.
// Interiors are written in a local frame: +x points at the front door, z runs along the wall, inner bounds x +-4.35, z +-5.35.

const PI = Math.PI;
export const WINDOWS = [];   // outer windows (not boarded) for window scares
let S = null;   // shared styles, created once
export function style() {
  if (S) return S;
  const dm = (tex, rough = .9) => { const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, roughness: rough }); m.userData.noShadow = true; return m; };
  const rn = () => Math.random(), D = {};
  D.stain = canvasTex(128, 128, (g, w, h) => { for (let i = 0; i < 14; i++) { const x = rn() * w, len = 30 + rn() * 90, gr = g.createLinearGradient(x, 0, x, len); gr.addColorStop(0, 'rgba(15,12,8,.55)'); gr.addColorStop(1, 'rgba(15,12,8,0)'); g.fillStyle = gr; g.fillRect(x, 0, 3 + rn() * 6, len); } });
  D.crack = canvasTex(128, 128, (g, w, h) => { g.strokeStyle = 'rgba(0,0,0,.85)'; g.lineWidth = 2; for (let b = 0; b < 2; b++) { let x = 30 + rn() * 70, y = 4; g.beginPath(); g.moveTo(x, y); while (y < h - 6) { x += (rn() - .5) * 24; y += 8 + rn() * 14; g.lineTo(x, y); } g.stroke(); g.lineWidth = 1; } });
  D.peel = canvasTex(128, 128, (g) => { for (let i = 0; i < 6; i++) { const cx = 20 + rn() * 90, cy = 20 + rn() * 90, rad = 10 + rn() * 16; g.beginPath(); for (let a = 0; a < 12; a++) { const rr = rad * (.6 + rn() * .6); g.lineTo(cx + Math.cos(a / 12 * 6.28) * rr, cy + Math.sin(a / 12 * 6.28) * rr); } g.closePath(); g.fillStyle = 'rgba(185,175,145,.85)'; g.fill(); g.strokeStyle = 'rgba(40,30,20,.7)'; g.lineWidth = 2; g.stroke(); } });
  D.blood = canvasTex(128, 128, (g) => { g.fillStyle = 'rgba(72,6,6,.92)'; for (let i = 0; i < 10; i++) { g.beginPath(); g.arc(64 + (rn() - .5) * 70, 64 + (rn() - .5) * 70, 6 + rn() * 22, 0, 6.28); g.fill(); } });
  D.hand = canvasTex(128, 128, (g) => { g.fillStyle = 'rgba(84,8,8,.88)'; g.beginPath(); g.ellipse(64, 80, 26, 30, 0, 0, 6.28); g.fill(); [[40, 40, -.25], [54, 28, -.08], [68, 26, .05], [82, 34, .22]].forEach(([x, y, r]) => { g.save(); g.translate(x, y); g.rotate(r); g.fillRect(-6, 0, 12, 46); g.restore(); }); g.save(); g.translate(98, 76); g.rotate(1); g.fillRect(-6, 0, 12, 34); g.restore(); });
  D.scratch = canvasTex(128, 128, (g) => { for (let i = 0; i < 4; i++) { g.strokeStyle = 'rgba(14,10,8,.92)'; g.lineWidth = 4; g.beginPath(); g.moveTo(30 + i * 20, 6); g.lineTo(44 + i * 20, 122); g.stroke(); g.strokeStyle = 'rgba(205,195,170,.4)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(33 + i * 20, 6); g.lineTo(47 + i * 20, 122); g.stroke(); } });
  const tile = canvasTex(64, 64, (g) => { g.fillStyle = '#6a665c'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#3c3a34'; g.fillRect(0, 0, 32, 32); g.fillRect(32, 32, 32, 32); });
  S = {
    detail: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, metalness: .05 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x04080a, roughness: .1, metalness: .5 }),
    decal: Object.fromEntries(Object.entries(D).map(([k, t]) => [k, dm(t, k === 'blood' || k === 'hand' ? .25 : .9)])),
    // exterior walls: painted plaster x3, brick, concrete, weathered wood (same six tints/slots as before, now real PBR materials; tint = colour multiplier)
    walls: [lib.material('plaster', { tint: '#9b9272' }), lib.material('plaster', { tint: '#7f9378' }), lib.material('plaster', { tint: '#86979f' }),
      lib.material('brick', { tint: '#d6cdc4' }), lib.material('concrete', { tint: '#b8b19f' }), lib.material('wood', { tint: '#d6c0a4' })],
    roofs: ['#d2c9c0', '#b9bec6', '#dab9a8', '#bac6b2'].map(c => lib.material('roof', { tint: c })),
    tile: new THREE.MeshStandardMaterial({ map: tile, roughness: .4 }),
    carpet: new THREE.MeshStandardMaterial({ map: noiseTex('#3a2c30', 50, 3, 3), roughness: 1 })
  };
  S.tile.map.repeat.set(6, 6);
  return S;
}

const C = { frame: hex('#8a8472'), void: hex('#020202'), wood: hex('#3a2a1c'), dark: hex('#1d1a14'), brick: hex('#3a2a24') };
export const tfm = (x, y, z, yaw) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), new THREE.Vector3(1, 1, 1));
const yawOf = (nx, nz) => Math.atan2(nx, nz);

// a flat decal on a wall face: face centre (cx,cz), outward normal (nx,nz), tangent offset, height
function wallDecal(M, st, kind, cx, cz, nx, nz, off, y, w, h) {
  const yaw = yawOf(nx, nz), tx = Math.cos(yaw), tz = -Math.sin(yaw);
  M.add(new THREE.PlaneGeometry(w, h), st.decal[kind], { m: tfm(cx + tx * off + nx * .015, y, cz + tz * off + nz * .015, yaw) });
}
function floorDecal(M, st, kind, x, z, w, d, rot, y0 = 0) { M.add(new THREE.PlaneGeometry(w, d), st.decal[kind], { p: [x, .05 + y0, z], r: [-PI / 2, 0, rot] }); }

function windowUnit(M, st, type, cx, cz, nx, nz, off, y) {
  const yaw = yawOf(nx, nz), m = tfm(cx + Math.cos(yaw) * off, y, cz - Math.sin(yaw) * off, yaw);
  addParts(M, st.detail, [['b', [1.5, .1, .12], [0, .7, .06], C.frame], ['b', [1.5, .1, .12], [0, -.7, .06], C.frame], ['b', [.1, 1.5, .12], [-.7, 0, .06], C.frame], ['b', [.1, 1.5, .12], [.7, 0, .06], C.frame], ['b', [1.75, .08, .24], [0, -.78, .12], C.frame]], m);
  if (type === 'glass') M.add(new THREE.BoxGeometry(1.3, 1.3, .03), st.glass, { m, p: [0, 0, .02] });
  else {
    addParts(M, st.detail, [['b', [1.3, 1.3, .02], [0, 0, .005], C.void]], m);
    if (type === 'broken') for (const [px, py, rz, s] of [[-.45, .5, .4, .45], [.5, .45, -.6, .35], [-.4, -.55, 1.1, .3]]) M.add(new THREE.BoxGeometry(s, s * 1.3, .02), st.glass, { m, p: [px, py, .03], r: [0, 0, rz] });
    if (type === 'boarded') addParts(M, st.detail, [['b', [1.7, .2, .05], [0, .35, .1], C.wood, [0, 0, .09]], ['b', [1.7, .2, .05], [0, -.05, .11], C.wood, [0, 0, -.07]], ['b', [1.7, .2, .05], [0, -.45, .1], C.wood, [0, 0, .05]]], m);
  }
}

function roof(M, st, sp, rr) {
  const { cx, cz, w, d, h } = sp, mat = st.roofs[sp.roofMat % 4], rh = 2.4 + rr() * 1.6;
  const prism = (shape, depth) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
  if (sp.roof === 'gable') {
    const alongX = sp.ridge === 'x', hw = (alongX ? d : w) / 2 + .35, D = (alongX ? w : d) + .7;
    const sh = new THREE.Shape([new THREE.Vector2(-hw, 0), new THREE.Vector2(hw, 0), new THREE.Vector2(0, rh)]);
    M.add(prism(sh, D), mat, { p: [cx, h, cz], r: [0, alongX ? PI / 2 : 0, 0] });
  } else if (sp.roof === 'hip') M.add(new THREE.ConeGeometry(.5, 1, 4), mat, { p: [cx, h + rh * .5, cz], r: [0, PI / 4, 0], s: [(w + .9) / .707, rh, (d + .9) / .707] });
  else if (sp.roof === 'lean') {
    const hw = w / 2 + .35, sh = new THREE.Shape([new THREE.Vector2(-hw, 0), new THREE.Vector2(hw, 0), new THREE.Vector2(hw, rh * .8)]);
    M.add(prism(sh, d + .7), mat, { p: [cx, h, cz], r: [0, sp.front > 0 ? 0 : PI, 0] });
  } else {
    M.add(new THREE.BoxGeometry(w + .4, .25, d + .4), mat, { p: [cx, h + .12, cz] });
    for (const [px, pz, sx, sz] of [[0, -d / 2 - .1, w + .5, .2], [0, d / 2 + .1, w + .5, .2], [-w / 2 - .1, 0, .2, d], [w / 2 + .1, 0, .2, d]]) M.add(new THREE.BoxGeometry(sx, .5, sz), mat, { p: [cx + px, h + .45, cz + pz] });
  }
  if (sp.chimney) M.add(new THREE.BoxGeometry(.8, 2.8, .8), mat, { p: [cx - sp.front * 2, h + 1.2, cz + 2.6] });
}

// all exterior dressing for one house
export function dress(world, sp, rr) {
  const st = style(), M = new Merger(world.scene), { cx, cz, w, d, front: nx } = sp;
  const faces = [{ n: [nx, 0], c: [cx + nx * w / 2, cz], len: d, f: true }, { n: [-nx, 0], c: [cx - nx * w / 2, cz], len: d }, { n: [0, -1], c: [cx, cz - d / 2], len: w }, { n: [0, 1], c: [cx, cz + d / 2], len: w }];
  for (const f of faces) {
    const offs = f.len > 10 ? [-3.2, 3.2] : f.len > 6 ? [-2.2, 2.2] : [0];
    const ys = sp.storeys === 2 ? [2.7, 5.9] : [2.7];
    for (const o of offs) for (const wy of ys) {
      if (rr() < .12) continue;
      const t = rr(), type = t < .2 ? 'glass' : t < .55 ? 'broken' : t < .8 ? 'boarded' : 'open';
      windowUnit(M, st, type, f.c[0], f.c[1], f.n[0], f.n[1], o, wy);
      if (type !== 'boarded') { const yw = yawOf(f.n[0], f.n[1]); WINDOWS.push({ x: f.c[0] + Math.cos(yw) * o, y: wy, z: f.c[1] - Math.sin(yw) * o, nx: f.n[0], nz: f.n[1] }); }
      if (sp.shell && !f.f) windowUnit(M, st, type, f.c[0] - f.n[0] * .3, f.c[1] - f.n[1] * .3, -f.n[0], -f.n[1], -o, wy);   // inner side
    }
    addParts(M, st.detail, [['b', [f.len, .5, .06], [0, .25, .03], C.dark]], tfm(f.c[0] + f.n[0] * 0, 0, f.c[1] + f.n[1] * 0, yawOf(f.n[0], f.n[1])));   // grimy skirting
    const kinds = ['stain', 'crack', 'peel', 'stain'];
    for (let i = 0; i < 4; i++) wallDecal(M, st, kinds[(i + sp.seed) % 4], f.c[0], f.c[1], f.n[0], f.n[1], (rr() - .5) * (f.len - 3), 1.9 + rr() * 1.5, 1.4 + rr() * 1.2, 2.2 + rr() * 1.4);
  }
  const fc = faces[0], yaw = yawOf(nx, 0), fm = (z) => tfm(fc.c[0], 0, fc.c[1], yaw);
  if (!sp.shell) {   // kicked-in, boarded front door on houses that cannot be entered
    addParts(M, st.detail, [['b', [1.1, 2.1, .04], [0, 1.05, .02], C.void], ['b', [.95, 2.05, .08], [.2, 1.05, .1], C.wood, [0, .5, .08]], ['b', [1.4, .18, .05], [0, .9, .14], C.wood, [0, 0, .12]], ['b', [1.4, .18, .05], [0, 1.5, .14], C.wood, [0, 0, -.1]]], fm());
  }
  if (sp.porch) {
    addParts(M, st.detail, [['b', [3.4, .14, 1.8], [0, .07, .9], C.wood], ['c', [.07, .07, 2.5, 6], [-1.5, 1.25, 1.6], C.frame], ['c', [.07, .07, 2.5, 6], [1.5, 1.25, 1.6], C.frame], ['b', [3.8, .1, 2.2], [0, 2.5, 1], C.dark, [.07, 0, .03]]], fm());
    for (const sgn of [-1, 1]) world.addCollider(fc.c[0] + nx * 1.6, fc.c[1] + sgn * 1.5, .25, .25, 2.5);
  }
  if (sp.roof) roof(M, st, sp, rr);
  M.flush('house');
}

// ---- interiors ----
export function interior(world, sp) {
  const st = style(), F = new Merger(world.scene), Dd = new Merger(world.scene), { cx, cz, door } = sp, s = door === 'e' ? 1 : -1;
  const W = (lx, lz) => [cx + s * lx, cz + lz], hx = sp.w / 2 - 0.15, hz = sp.d / 2 - 0.15;
  let base = 0;   // height of the floor being furnished (0, or the upper floor)
  const H = {
    level(b) { base = b; },
    pos: (lx, lz) => W(lx, lz),
    loot(cat, lx, y, lz) { const [x, z] = W(lx, lz); world.lootSlot(sp.id || 'hale', cat, x, y, z); },   // y is absolute
    interact(o) { const [x, z] = W(o.lx, o.lz); world.addInteractable({ id: o.id, kind: o.kind, label: o.label, pos: new THREE.Vector3(x, o.y, z), range: 2.4 }); },   // a non-item interaction point (e.g. the radio)
    f(type, lx, lz, ry = 0, o = {}) {
      const def = CAT[type](o), [wx, wz] = W(lx, lz), wry = s * ry;
      let m = tfm(wx, .03 + base, wz, wry);
      if (o.fall) m = m.multiply(new THREE.Matrix4().makeRotationZ(PI / 2).setPosition(0, .25, 0));
      addParts(F, st.detail, def.parts, m);
      if (def.collide !== false && !o.fall) { const c = Math.abs(Math.cos(wry)), n = Math.abs(Math.sin(wry)), cc = world.addCollider(wx, wz, def.size[0] * c + def.size[2] * n, def.size[0] * n + def.size[2] * c, base + def.size[1]); if (base) cc.y0 = base; }
    },
    wall(lx0, lz0, lx1, lz1, gap = null) {
      const alongZ = lx0 === lx1, a0 = alongZ ? lz0 : lx0, a1 = alongZ ? lz1 : lx1, th = .15, gw = .55;
      const top = (sp.floorH && base === 0) ? sp.floorH - 0.05 : sp.h, h = top - base, colH = (sp.floorH || base) ? top : 20;   // ground-floor partitions stop at the floor above
      const seg = (s0, s1, y0, hh, col) => {
        if (s1 - s0 < .02) return;
        const mid = (s0 + s1) / 2, len = s1 - s0, [x, z] = alongZ ? W(lx0, mid) : W(mid, lz0);
        const b = new THREE.Mesh(new THREE.BoxGeometry(alongZ ? th : len, hh, alongZ ? len : th), world.wallMat);
        b.position.set(x, y0 + hh / 2, z); b.castShadow = b.receiveShadow = true; world.scene.add(b);
        if (col) { const c = world.addCollider(x, z, alongZ ? th : len, alongZ ? len : th, colH); if (base) c.y0 = base; }
      };
      if (gap === null) seg(a0, a1, base, h, true);
      else { seg(a0, gap - gw, base, h, true); seg(gap + gw, a1, base, h, true); seg(gap - gw, gap + gw, base + 2.3, h - 2.3, false); }
    },
    floor(kind, lx, lz, w, d) {
      const [x, z] = W(lx, lz), m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), kind === 'tile' ? st.tile : st.carpet);
      m.rotation.x = -PI / 2; m.position.set(x, .04 + base, z); m.receiveShadow = true; world.scene.add(m);
    },
    decal(kind, lx, lz, ry = 0, w = 1, d = 1) { const [x, z] = W(lx, lz); floorDecal(Dd, st, kind, x, z, w, d, ry, base); },
    // face: 'back' (far wall) | 'front' (door wall) | 'n' | 's'
    wdecal(kind, face, along, y, w = .6, h = .6) {
      const t = { back: [-hx, along, 1, 0], front: [hx, along, -1, 0], n: [along, -hz, 0, 1], s: [along, hz, 0, -1] }[face];
      const [x, z] = W(t[0], t[1]); wallDecal(Dd, st, kind, x, z, s * t[2], t[3], 0, y + base, w, h);
    },
    item(id, item, doc, lx, y, lz, label) { const [x, z] = W(lx, lz); world.addItem({ id, item, doc, x, y, z, label }); }
  };
  sp.lay(H);
  F.flush('furniture'); Dd.flush('decals');
}

export const SPECS = [];
const ENTER = [
  { id: 'r0', i: 0, side: 1, lay: H => {
    H.wall(-.8, -5.35, -.8, 5.35, -2.5); H.floor('tile', -2.6, 0, 3.5, 10.6);
    H.f('counter', -4.05, -4.3, PI / 2); H.f('counter', -4.05, -2.5, PI / 2, { sink: true }); H.f('stove', -4.05, -.6, PI / 2); H.f('fridge', -4, 3.2, PI / 2, { open: true });
    H.f('table', -2, 1.6, PI / 2, { w: 1.4, d: .9 }); H.f('chair', -2.95, 1.2, PI / 2); H.f('chair', -2.95, 2.1, PI / 2); H.f('chair', -1.4, .4, 2.2, { fall: true });
    H.f('papers', -2, 1.3, 0, { y: .8 });
    H.f('sofa', 2, 4.75, PI, { c: hex('#5a3a30') }); H.f('tvstand', 2, -4.85, 0); H.f('rug', 1.8, 0, 0, { w: 2.6, d: 2 }); H.f('armchair', 3.7, -2.9, -PI / 2); H.f('lamp', 3.8, 3.2); H.f('clock', -.7, 4.2, -PI / 2);
    [[-3.4, 3], [-3, 1.9], [-2.5, .6], [-1.6, -1.6], [-.8, -2.5], [.5, -2], [2, -1], [3.6, -.2]].forEach(([x, z], i) => H.decal('blood', x, z, i * 1.3, .9, .6));
    H.wdecal('hand', 'back', 2.4, 1.3, .6, .6); H.wdecal('stain', 'back', -1, 1.8, 1.2, 2.4);
    H.item('kitchenNote', 'doc', 'kitchenNote', -2, .84, 1.6, 'Read the note'); H.item('b_r0', 'battery', null, -4.05, .98, -3.1, 'Pick up battery'); H.loot('residential', 3.2, .18, 1.2); H.loot('kitchen', -3, .18, -1.6);
  } },
  { id: 'l2', i: 2, side: -1, lay: H => {
    H.wall(-4.35, .5, 1.6, .5, -2.4);
    H.f('bed', -3.3, 3.9, PI / 2, { c: hex('#4a3a5a') }); H.f('drawer', -3.3, 5.0, PI, { w: .5, d: .4 }); H.f('rug', -2, 3, 0, { w: 2, d: 1.4 }); H.f('lamp', -.4, 4.9); H.f('papers', -.6, 3.3);
    H.item('b_l2', 'battery', null, -3.3, .96, 5.0, 'Pick up battery');
    H.f('bedChild', -3.4, -4.5, PI / 2); H.f('rug', -1.5, -2.5, 0, { w: 1.8, d: 1.4, color: hex('#2a3a4a') }); H.f('toys', -1.8, -3.6); H.f('toys', -2.6, -.9);
    H.f('drawer', -.8, -5, 0, { w: .9, d: .5 }); H.f('frame', -4.33, -2.5, PI / 2);
    H.item('childDiary', 'doc', 'childDiary', -.8, .94, -5, 'Read the diary'); H.loot('bedroom', -1.2, .18, 3); H.loot('bedroom', -2.5, .18, -3);
    H.wdecal('scratch', 'back', 1.8, 1.2, .8, 1.2); H.wdecal('scratch', 'back', 2.4, 1.1, .8, 1.2); H.decal('blood', -2.4, .9, .8, 1, .7); H.decal('blood', -2.5, -.5, 2, .8, .6);
  }, hide: { id: 'wardrobe_l2', lx: -3.85, lz: 2.1, ex: -2.6 } },
  { id: 'r2', i: 2, side: 1, lay: H => {
    H.wall(-1.2, -5.35, -1.2, 5.35, 2.0); H.floor('tile', -2.8, 0, 3.1, 10.6);
    H.f('bathtub', -3, -4.6, 0, { stain: true }); H.f('toilet', -3.9, .2, PI / 2); H.f('bathsink', -3.9, 3.4, PI / 2); H.f('mirror', -4.32, 3.4, PI / 2); H.wdecal('scratch', 'back', 4.4, 1.4, .8, 1.1); H.decal('blood', -3, -3.5, .4, 1.2, .8);
    H.f('bookshelf', 3, -5.1, 0); H.f('bookshelf', 1.6, -5.1, 0); H.f('bookshelf', .2, -5.1, 0); H.f('desk', 2.4, 4.3, PI); H.f('chair', 2.4, 3.3, 0); H.f('armchair', 3.6, -1.8, -PI / 2); H.f('rug', 1.2, .5, 0, { w: 2.4, d: 1.8, color: hex('#2a3a2a') });
    H.f('papers', 2.4, 4.3, 0, { y: .8 }); H.f('papers', 1, 2.4); H.f('papers', 2.9, 3.6);
    H.item('lectureNotes', 'doc', 'lectureNotes', 2.4, .83, 4.3, 'Read the notes'); H.item('mk_r2', 'medkit', null, -3.9, .96, 3.4, 'Take the medkit'); H.loot('bathroom', -2, .18, -3.2); H.loot('office', .8, .18, 3.2); H.item('b_r2', 'battery', null, 1.9, .83, 4.4, 'Pick up battery');
  } },
  { id: 'l4', i: 4, side: -1, lay: H => {
    H.wall(-.5, -5.35, -.5, 5.35, -1.5);
    H.f('crib', -3.7, -3.8, PI / 2); H.f('rocker', -2.4, -2.2, PI * .6); H.f('rug', -2.5, 2, 0, { w: 2.4, d: 1.8, color: hex('#3b4a5a') }); H.f('toys', -2.6, 2.2); H.f('toys', -1.8, -.6);
    H.f('drawer', -4, 2.5, PI / 2); H.f('clock', -4.32, 0, PI / 2); H.f('lamp', -3.9, 4.8); H.wdecal('hand', 'back', -3, 1.2, .6, .6); H.decal('blood', -3.7, -2.6, .3, 1, .7);
    H.f('sofa', 2.3, 4.75, PI, { c: hex('#33403a') }); H.f('table', 2.3, 2.6, 0, { w: 1, d: .7 }); H.f('armchair', 3.7, -3.2, -PI / 2); H.f('bookshelf', .8, -5.1, 0); H.f('papers', 2.3, 2.6, 0, { y: .8 });
    H.item('polaroid', 'doc', 'polaroid', -3.7, 1.04, -3.8, 'Look at the polaroid'); H.item('b_l4', 'battery', null, -4, .93, 2.5, 'Pick up battery'); H.loot('bedroom', -1.4, .18, 3.6); H.loot('residential', 3.4, .18, 1.4);
  } },
  { id: 'r4', i: 4, side: 1, lay: H => {
    H.f('sofa', 1, 4.75, PI, { c: hex('#44352c') }); H.f('cabinet', -4.1, -3, PI / 2); H.f('cabinet', -4.1, -1.2, PI / 2);
    H.f('table', -1.2, -3.6, 0, { w: 1.6, d: .9 }); H.f('chair', .3, -1.5, 2.2, { fall: true }); H.f('chair', -2.4, -2.4, PI / 4);
    H.f('bookshelf', 2, -5.1, 0); H.f('tvstand', 3.3, -4.85, 0); H.f('armchair', -1.2, 3.4, PI * .9); H.f('rug', .5, .5, 0, { w: 3, d: 2.2 }); H.f('lamp', 3.8, 4.8); H.f('papers', -.5, 1.6);
    H.wdecal('hand', 'back', -1.2, 1.3, .6, .6); H.wdecal('hand', 'back', -.4, 1.6, .6, .6); H.wdecal('scratch', 'front', 1.5, 1.2, .8, 1.2); H.decal('blood', -2.5, 2.4, 1.1, 1.2, .8);
    H.item('radioLog', 'doc', 'radioLog', -1.2, .84, -3.6, 'Read the radio log'); H.item('b_r4', 'battery', null, -1.8, .84, -3.4, 'Pick up battery'); H.loot('residential', 3, .18, .8); H.loot('kitchen', -3, .18, .4);
  }, hide: { id: 'wardrobe_r4', lx: -3.85, lz: 3.7, ex: -2.6 } }
];
const SOLID = [{ i: 1, side: -1 }, { i: 3, side: -1 }, { i: 5, side: -1 }, { i: 1, side: 1 }, { i: 3, side: 1 }, { i: 5, side: 1 }];
const ROOFS = ['gable', 'hip', 'flat', 'lean', 'gable', 'hip', 'gable', 'flat', 'lean', 'hip', 'gable', 'hip'];
const HEIGHTS = [5.6, 6.4, 5.2, 6.0, 6.6, 5.4, 5.8, 6.2, 5.3, 6.5, 5.7, 6.1];
const spec = (i, side, k) => ({ cx: side * 16, cz: -24 - i * 16, w: 9, d: 11, h: HEIGHTS[k % 12], front: -side, door: side < 0 ? 'e' : 'w', tint: (k * 5 + i) % 6, roof: ROOFS[k % 12], roofMat: k, ridge: k % 3 === 1 ? 'x' : 'z', porch: k % 2 === 0, chimney: k % 3 !== 2, seed: k });

// door positions in world space for hiding spots (used by Hiding.js)
export const HIDING = [];
const ENT = ENTER.map((e, k) => ({ ...e, ...spec(e.i, e.side, k + 1), shell: true }));
export const HOUSES = ENT.map(e => ({ id: e.id, cx: e.cx, cz: e.cz, door: e.door }));
const RECTS = [{ cx: -16, cz: -24 }, ...ENT.map(e => ({ cx: e.cx, cz: e.cz }))];
export function inAnyHouse(x, z) { return RECTS.some(r => Math.abs(x - r.cx) < (r.hw || 4.6) && Math.abs(z - r.cz) < (r.hd || 5.6)); }
export const BUILDINGS = [];   // enterable buildings added by the world expansion (outside the original town block)
export function registerBuilding(b) { BUILDINGS.push(b); HOUSES.push(b); RECTS.push({ cx: b.cx, cz: b.cz, hw: b.w / 2 + 0.1, hd: b.d / 2 + 0.1 }); }

export const FLOOR = 3.1;
// Upper floor with an open stairwell and a straight staircase along the north wall (local frame, +x towards the door).
// The walkable heights go into world.surfaces (see World.floorY); railings are colliders with a base height (y0).
export function buildStorey(world, sp) {
  const { cx, cz, w, d, door } = sp, s = door === 'e' ? 1 : -1, hx = w / 2 - 0.15, hz = d / 2 - 0.15, SW = 1.2, RUN = 5.2, N = 14;
  const lxTop = -hx + 0.9, lxBot = lxTop + RUN, L = (lx, lz) => [cx + s * lx, cz + lz], st = style(), M = new Merger(world.scene), wood = hex('#3a2a1c');
  const rect = (a0, a1, b0, b1) => { const p = L(a0, b0), q = L(a1, b1); return { x0: Math.min(p[0], q[0]), x1: Math.max(p[0], q[0]), z0: Math.min(p[1], q[1]), z1: Math.max(p[1], q[1]) }; };
  for (const [a0, a1, b0, b1] of [[-hx, lxTop, -hz, hz], [lxTop, hx, -hz + SW, hz], [lxBot, hx, -hz, -hz + SW]]) {
    const r = rect(a0, a1, b0, b1), m = new THREE.Mesh(new THREE.BoxGeometry(r.x1 - r.x0, 0.25, r.z1 - r.z0), world.floorMat);
    m.position.set((r.x0 + r.x1) / 2, FLOOR - 0.125, (r.z0 + r.z1) / 2); m.castShadow = m.receiveShadow = true; world.scene.add(m);
    world.surfaces.push({ ...r, h0: FLOOR });
  }
  world.surfaces.push({ ...rect(lxTop, lxBot, -hz, -hz + SW), ramp: 'x', a: L(lxBot, 0)[0], b: L(lxTop, 0)[0], h0: 0, h1: FLOOR });
  for (let i = 0; i < N; i++) { const hh = FLOOR * (i + 0.6) / N, c = L(lxBot - (i + 0.5) * RUN / N, -hz + SW / 2); M.add(new THREE.BoxGeometry(RUN / N, hh, SW), st.detail, { p: [c[0], hh / 2, c[1]], color: wood }); }
  const ang = Math.atan2(FLOOR, RUN), zs = cz - hz + SW, xm = L((lxTop + lxBot) / 2, 0)[0];
  M.add(new THREE.BoxGeometry(Math.hypot(RUN, FLOOR), 0.06, 0.06), st.detail, { p: [xm, FLOOR / 2 + 0.95, zs], r: [0, 0, -s * ang], color: wood });
  for (let i = 1; i < N; i += 3) { const c = L(lxBot - (i + 0.5) * RUN / N, 0), y = FLOOR * (i + 0.6) / N; M.add(new THREE.BoxGeometry(0.05, 0.95, 0.05), st.detail, { p: [c[0], y + 0.47, zs], color: wood }); }
  const e1 = L(lxBot, 0)[0]; M.add(new THREE.BoxGeometry(0.06, 0.06, SW), st.detail, { p: [e1, FLOOR + 0.9, cz - hz + SW / 2], color: wood });   // upstairs rail at the open end
  M.add(new THREE.BoxGeometry(RUN, 0.06, 0.06), st.detail, { p: [xm, FLOOR + 0.9, zs], color: wood });                                               // upstairs rail along the stairwell
  M.flush('stairs');
  const col = (a0, a1, b0, b1, y0, top) => { const r = rect(a0, a1, b0, b1), c = world.addCollider((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2, r.x1 - r.x0, r.z1 - r.z0, top); c.y0 = y0; };
  col(lxTop, lxBot, -hz + SW - 0.06, -hz + SW + 0.06, 0, FLOOR + 1.2);                 // open side of the staircase, at every height
  col(lxBot - 0.06, lxBot + 0.06, -hz, -hz + SW, FLOOR - 0.3, FLOOR + 1.2);            // upstairs: no stepping off into the stairwell
}

// A complete enterable building: walls and hinged door, exterior dressing, furnished interior (layout in the door-side local frame)
export function enterable(world, o) {
  const st = style(), sp = { tint: 0, roof: 'gable', roofMat: o.seed || 0, ridge: 'z', porch: false, chimney: false, seed: 1, ...o, front: o.door === 'e' ? 1 : -1, shell: true };
  world.hollow({ id: o.id, x: o.cx, z: o.cz, w: o.w, d: o.d, h: o.h, side: o.door, doorW: o.doorW || 1.4, mat: st.walls[sp.tint % 6], lock: o.lock || null });
  if (sp.storeys === 2) { sp.floorH = FLOOR; buildStorey(world, sp); }
  dress(world, sp, mulberry(sp.seed * 131 + 5)); interior(world, sp);
  registerBuilding({ id: o.id, cx: o.cx, cz: o.cz, w: o.w, d: o.d, door: o.door });
}
ENT.forEach(e => { if (e.hide) { const s = e.door === 'e' ? 1 : -1, h = e.hide; HIDING.push({ id: h.id, x: e.cx + s * h.lx, z: e.cz + h.lz, w: .9, d: 1.6, exit: { x: e.cx + s * h.ex, z: e.cz + h.lz }, label: 'Hide in the wardrobe' }); } });

export function buildTown(world) {
  const st = style();
  SOLID.forEach((o, k) => {
    const sp = { ...spec(o.i, o.side, k + 7), shell: false }, rr = mulberry(sp.seed * 97 + 3);
    world.box(sp.cx, sp.h / 2, sp.cz, sp.w, sp.h, sp.d, st.walls[sp.tint], true, 20);
    dress(world, sp, rr);
  });
  ENT.forEach(sp => {
    world.hollow({ id: sp.id, x: sp.cx, z: sp.cz, w: sp.w, d: sp.d, h: sp.h, side: sp.door, doorW: 1.4, mat: st.walls[sp.tint] });
    dress(world, sp, mulberry(sp.seed * 131 + 5)); interior(world, sp);
  });
  streetClues(world);
}

// belongings and a blood trail near the gate: someone was dragged from the road to the first house on the right
function streetClues(world) {
  const st = style(), D = new Merger(world.scene), F = new Merger(world.scene);
  [[2.5, -14.5], [4.2, -16.4], [6, -18.3], [7.8, -20.2], [9.4, -22.2], [10.6, -23.8]].forEach(([x, z], i) => floorDecal(D, st, 'blood', x, z, 1, 0.7, i * 1.1));
  addParts(F, st.detail, [['b', [.7, .22, .45], [0, .11, 0], hex('#3a2a20')], ['b', [.2, .03, .03], [0, .24, 0], hex('#555a58')], ['b', [.02, .22, .46], [.2, .11, 0], hex('#1d1a14')]], tfm(-2.6, .02, -13, .6));    // suitcase
  addParts(F, st.detail, [['b', [.1, .07, .26], [0, .045, 0], hex('#1d1a14')], ['b', [.1, .07, .26], [.2, .045, .1], hex('#1d1a14'), [0, .5, 0]]], tfm(-1.4, .02, -18, 0.3));      // one shoe lost, one nearby
  addParts(F, st.detail, [['s', [.12], [0, .12, 0], hex('#5a4030')], ['s', [.08], [0, .3, 0], hex('#5a4030')], ['s', [.03], [-.05, .34, .06], hex('#050505')], ['s', [.03], [.05, .34, .06], hex('#050505')], ['c', [.025, .03, .12, 5], [-.1, .1, .04], hex('#5a4030'), [0, 0, 1.2]]], tfm(3.2, .02, -15.6, 1));   // teddy bear
  F.flush('clues'); D.flush('clues');
}

// Hale house already exists as a shell (World.buildHaleHouse): add exterior damage and furnish around its existing objects
export function dressHale(world) {
  const sp = { cx: -16, cz: -24, w: 9, d: 11, h: 5.8, front: 1, door: 'e', roof: null, porch: true, chimney: false, seed: 3, shell: true,
    lay: H => {
      H.f('bed', -2.2, -4.3, 0, { c: hex('#5a3030') }); H.f('sofa', 2.5, 4.7, PI, { c: hex('#3d4a3a') }); H.f('rug', .2, 1.5, 0, { w: 2.8, d: 2 }); H.f('lamp', 3.8, -4.8);
      H.f('drawer', -4.0, .2, PI / 2); H.f('chair', .8, 3.2, .6, { fall: true }); H.f('clock', -4.32, 2, PI / 2); H.f('frame', -4.32, -.8, PI / 2); H.f('papers', -.4, 1.2); H.f('papers', 1.2, -1);
      H.wdecal('hand', 'back', .6, 1.3, .6, .6); H.decal('blood', 1.5, .3, .5, 1, .7); H.loot('residential', .5, .18, -.2);
    } };
  dress(world, sp, mulberry(77)); interior(world, sp);
}