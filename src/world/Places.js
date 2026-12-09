import * as THREE from 'three';
import { Merger, addParts, CAT } from './Furniture.js';
import { hex } from './Tex.js';
import { style, enterable, HIDING } from './Houses.js';
import { ZONES } from './Roads.js';
import { buildBuildings } from './Buildings.js';

// Explorable places of the expanded world. Each is placed off the road network (see Roads.js), keeps vegetation out of its clearing,
// adds patrol nodes for the creature and carries its own story clue (documents live in Story.js).
const PI = Math.PI;
const C = { conc: hex('#6a665c'), olive: hex('#3a4128'), steel: hex('#3a3f42'), white: hex('#8a8880'), rust: hex('#4a2a1c'), wood: hex('#3a2a1c'), dark: hex('#1d1a14'), red: hex('#5a1414'), bark: hex('#2a2018'), black: hex('#060606'), grey: hex('#4a4d4c') };
const BOOKS = [hex('#5a2a2a'), hex('#2a3a4a'), hex('#3a4a2a')];

CAT.pew = () => ({ size: [.6, .95, 3.6], parts: [['b', [.5, .08, 3.6], [0, .45, 0], C.wood], ['b', [.08, .55, 3.6], [-.25, .72, 0], C.wood], ['b', [.5, .45, .08], [0, .22, -1.7], C.dark], ['b', [.5, .45, .08], [0, .22, 1.7], C.dark]] });
CAT.candles = () => ({ size: [.4, .5, .3], collide: false, parts: [['c', [.025, .025, .3, 6], [-.2, .93, 0], hex('#a8a28c')], ['c', [.025, .025, .22, 6], [0, .89, .1], hex('#a8a28c')], ['c', [.025, .025, .34, 6], [.2, .95, -.05], hex('#a8a28c')]] });
CAT.cross = () => ({ size: [.7, 1.2, .1], collide: false, parts: [['b', [.15, 1.3, .08], [0, 3.1, .04], C.wood], ['b', [.7, .15, .08], [0, 3.4, .04], C.wood]] });

const zone = (x, z, r) => ZONES.push({ x, z, r });
const node = (w, x, z, t = 3) => w.patrolNodes.push([x, z, t]);
function plate(world, lines, x, y, z, w, h, yaw, bg = '#1c2a44') {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 512, 128); g.fillStyle = '#d8d4c0'; g.textAlign = 'center'; g.font = 'bold 44px Georgia';
  lines.forEach((t, i) => g.fillText(t, 256, 54 + i * 52 - (lines.length - 1) * 20)); const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, .15), new THREE.MeshStandardMaterial({ map: tex, roughness: .7 })); m.position.set(x, y, z); m.rotation.y = yaw; world.scene.add(m);
}
const kit = (world, st) => { const M = new Merger(world.scene); return { M, P: p => addParts(M, st.detail, p), col: (...a) => world.addCollider(...a), done: n => M.flush(n) }; };
const pile = (K, x, z, len) => { for (let j = 0; j < 3; j++) for (let i = 0; i < 4 - j; i++) K.P([['c', [.32, .32, len, 8], [x + (j % 2 ? .1 : 0), .32 + j * .55, z + (i - (3 - j) / 2) * .64], C.bark, [0, 0, PI / 2]]]); K.col(x, z, len, 2.6, 1.6); };

function checkpoint(world, st) {
  const K = kit(world, st);
  for (let i = -4; i <= 4; i++) { const x = i * 2.1; K.P([['b', [2, 1, .5], [x, .5, 82], C.conc, [0, i % 2 ? .06 : -.05, 0]]]); K.col(x, 82, 2.1, .6, 1); }
  K.P([['b', [5, 1.8, 2.2], [-4, 1.1, 77], C.white, [0, .2, .3]], ['b', [.1, .6, 2], [-1.5, 1.4, 77.2], C.dark], ['c', [.35, .35, .3, 10], [-6.4, .35, 75.5], C.dark, [0, 0, PI / 2]]]); K.col(-4, 77, 5.4, 2.8, 2.2);
  for (const [x, z] of [[-14, 77], [14, 79]]) { K.P([['c', [0, 2.6, 2.2, 4], [x, 1.1, z], C.olive, [0, PI / 4, 0]]]); K.col(x, z, 3.4, 3.4, 2); }
  for (const [dx, dz] of [[-.8, -.8], [.8, -.8], [-.8, .8], [.8, .8]]) K.P([['c', [.07, .07, 6, 5], [10 + dx, 3, 70 + dz], C.steel]]);
  K.P([['b', [2, .15, 2], [10, 6, 70], C.steel], ['b', [.7, .4, .3], [9.4, 6.4, 71], C.steel], ['b', [.7, .4, .3], [10.6, 6.4, 71], C.steel]]); K.col(10, 70, 2, 2, 6);
  for (const [x, z] of [[-12, 76], [-10.9, 76.6], [12, 76], [-12.2, 74.9]]) { K.P([['b', [.9, .9, .9], [x, .45, z], C.wood, [0, x * .3, 0]]]); K.col(x, z, 1, 1, .9); }
  for (let i = 0; i < 8; i++) K.P([['b', [.7, .35, .35], [-4 + i * .75, .18 + (i % 2) * .02, 84.8 + Math.sin(i * .8) * .3], hex('#5a5240'), [0, i * .2, 0]]]);
  for (const [x, z] of [[6, 78], [6.7, 78.8], [5.9, 79.6]]) { K.P([['c', [.3, .3, .9, 10], [x, .45, z], C.rust]]); K.col(x, z, .6, .6, .9); }
  K.done('checkpoint');
  world.addItem({ id: 'checkpointLog', item: 'doc', doc: 'checkpointLog', x: -12, y: .95, z: 76, label: 'Read the log' });
  world.addItem({ id: 'b_check', item: 'battery', x: 12, y: .18, z: 80.6, label: 'Pick up battery' });
  world.lootSlot('checkpoint', 'outdoor', -10.9, .95, 76.6); world.lootSlot('checkpoint', 'outdoor', 10.5, .18, 79);
  zone(0, 80, 22); node(world, 0, 74);
}

function gasStation(world, st) {
  const K = kit(world, st);
  for (const [x, z] of [[45.8, 10.4], [54.2, 10.4], [45.8, 17.6], [54.2, 17.6]]) { K.P([['c', [.2, .2, 4.2, 8], [x, 2.1, z], C.white]]); K.col(x, z, .5, .5, 4.2); }
  K.P([['b', [9.6, .4, 7.6], [50, 4.4, 14], C.steel], ['b', [9.7, .18, 7.7], [50, 4.2, 14], C.red], ['b', [4, .15, 1], [50, .08, 14], C.conc]]);
  for (const x of [47.5, 52.5]) { K.P([['b', [.7, 1.5, .5], [x, .75, 14], C.red], ['b', [.5, .4, .06], [x, 1.2, 14.28], C.dark], ['c', [.03, .03, 1.2, 4], [x + .4, 1, 14], C.dark]]); K.col(x, 14, .9, .8, 1.5); }
  K.P([['c', [.1, .1, 7, 6], [44, 3.5, 5], C.steel], ['b', [1.9, 1.6, .2], [44, 7, 5], C.red]]); K.col(44, 5, .3, .3, 7);
  K.done('gas');
  plate(world, ['FUEL', '$1.89'], 44, 7, 5.12, 1.7, 1.4, 0, '#5a1414');
  enterable(world, { id: 'gasShop', cx: 62, cz: 22, w: 9, d: 7, h: 3.6, door: 'w', tint: 2, roof: 'flat', seed: 2, lay: H => {
    H.f('counter', -3.3, -1.3, PI / 2); H.f('counter', -3.3, .5, PI / 2); H.f('fridge', -3.8, 2.6, PI / 2, { open: true });
    H.f('bookshelf', .5, -3, 0); H.f('bookshelf', 2, -3, 0); H.f('bookshelf', 1.2, 3, PI); H.f('papers', 2, 1, 0); H.f('rug', 0, 0, 0, { w: 1.5, d: 1, color: hex('#2a2a24') });
    H.decal('blood', 2, 1.4, .3, 1, .7); H.decal('blood', 3.2, .2, 1.2, .8, .6);
    H.item('receipt', 'doc', 'receipt', -3.3, .98, -1.3, 'Read the receipt'); H.item('pack_gas', 'batteryPack', null, -3.3, .98, .5, 'Take the battery pack'); H.item('b_gas', 'battery', null, 1, .18, .7, 'Pick up battery');
  } });
  world.lootSlot('gas', 'outdoor', 52, .18, 16.8);
  zone(50, 18, 26); node(world, 50, 14); node(world, 56, 22);
}

function sawmill(world, st) {
  const K = kit(world, st);
  for (const x of [-137, -130, -123]) for (const z of [22, 30]) { K.P([['c', [.15, .15, 4.5, 6], [x, 2.25, z], C.wood]]); K.col(x, z, .35, .35, 4.5); }
  K.P([['b', [15, .25, 9.6], [-130, 4.55, 26], C.rust, [.1, 0, 0]], ['b', [3, .9, 1.2], [-130, .45, 26], C.steel], ['c', [.8, .8, .05, 16], [-130, 1.1, 26], C.steel, [PI / 2, 0, 0]]]); K.col(-130, 26, 3, 1.2, 1.2);
  pile(K, -116, 28, 4); pile(K, -142, 33, 4); pile(K, -108, 22, 4);
  K.P([['c', [.35, .35, .9, 10], [-121, .45, 17], C.rust]]); K.col(-121, 17, .7, .7, .9);
  K.done('sawmill');
  enterable(world, { id: 'millOffice', cx: -118, cz: -8, w: 7, d: 6, h: 3.2, door: 'w', tint: 5, roof: 'lean', seed: 3, lay: H => {
    H.f('desk', -1.8, -.5, PI / 2); H.f('chair', -1, -.5, -PI / 2); H.f('cabinet', -2.9, 1.9, PI / 2); H.f('bookshelf', .5, -2.55, 0); H.f('papers', 0, 1, 0); H.f('papers', -1.5, 1.3, 0.4);
    H.decal('blood', -.4, 1.1, .5, .9, .6); H.item('foremanNote', 'doc', 'foremanNote', -1.8, .83, -.5, 'Read the note'); H.item('b_mill', 'battery', null, 1.4, .18, 1.2, 'Pick up battery');
  } });
  world.lootSlot('sawmill', 'outdoor', -118, .18, 21);
  zone(-128, 18, 28); node(world, -125, -8); node(world, -130, 26); node(world, -112, 16);
}

function church(world, st) {
  enterable(world, { id: 'church', cx: -80, cz: -168, w: 18, d: 10, h: 6.5, door: 'e', tint: 4, roof: 'gable', ridge: 'x', seed: 4, lay: H => {
    for (const lx of [5.5, 4, 2.5, 1, -.5, -2]) for (const lz of [-2.7, 2.7]) H.f('pew', lx, lz, lx === -.5 && lz < 0 ? .35 : 0);
    H.f('table', -8, 0, PI / 2, { w: 2.2, d: .7 }); H.f('candles', -8, -.8, 0); H.f('candles', -8, .8, 0); H.f('drawer', -7.6, -2.8, PI / 2, { w: .6, d: .5 }); H.f('cross', -8.8, 0, PI / 2);
    H.f('rug', 6, 0, 0, { w: 4, d: 1.2, color: hex('#3a1818') });
    for (let k = 0; k < 8; k++) H.decal('blood', 7.5 - k * 2.1, (k % 2 ? .3 : -.3), k * .9, .9, .6);
    H.decal('blood', -7, 0, .4, 1.6, 1.2); H.item('churchRegister', 'doc', 'churchRegister', -8, .85, 0, 'Read the register'); H.item('b_church', 'battery', null, -6.8, .18, 3.3, 'Pick up battery'); H.loot('residential', -5.5, .18, 2.5);
  } });
  const K = kit(world, st), cx = -80, cz = -168, stone = hex('#5a5850');
  K.P([['b', [3.2, 12, 3.2], [cx + 6, 6, cz - 6.7], stone], ['c', [0, 2.6, 4.6, 4], [cx + 6, 14.3, cz - 6.7], C.dark, [0, PI / 4, 0]]]); K.col(cx + 6, cz - 6.7, 3.2, 3.2, 12);
  K.P([['b', [1.2, 2, 1.2], [cx - 6.5, 1, cz - 3.9], C.wood]]); K.col(cx - 6.5, cz - 3.9, 1.3, 1.3, 2);   // confessional (hiding place, see below)
  const gx0 = -110, gx1 = -86, gz0 = -152, gz1 = -130;   // graveyard
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
    const x = gx0 + 2.5 + i * 4 + Math.sin(i * 7 + j) * .5, z = gz0 + 2.5 + j * 3.5 + Math.cos(j * 5 + i) * .4, t = (i * 3 + j * 5) % 3, tilt = Math.sin(i * 3 + j * 2) * .14;
    if (Math.hypot(x + 96, z + 145) < 2.4) continue;   // keep the open grave clear
    K.P(t === 0 ? [['b', [.7, 1.1, .18], [x, .55, z], stone, [0, 0, tilt]]] : t === 1 ? [['b', [.14, 1.3, .14], [x, .65, z], stone, [0, 0, tilt]], ['b', [.6, .14, .14], [x, 1, z], stone, [0, 0, tilt]]] : [['b', [.6, .7, .16], [x, .35, z], stone, [0, 0, tilt]], ['c', [.3, .3, .16, 8], [x, .75, z], stone, [PI / 2, 0, tilt]]]);
    K.col(x, z, .8, .3, 1);
  }
  K.P([['b', [1.1, .03, 2.3], [-96, .04, -145], C.black], ['b', [1.3, .55, 2.4], [-94.4, .27, -145], hex('#2a2018')], ['b', [.2, .5, .1], [-96.9, .3, -143.8], C.dark, [0, 0, .5]]]);   // freshly opened grave
  for (const [x0, z0, x1z, len, alongX] of [[gx0, gz0, 0, gx1 - gx0, true], [gx0, gz1, 0, gx1 - gx0, true], [gx0, gz0, 0, gz1 - gz0, false]]) {
    K.P([['b', alongX ? [len, 1.3, .08] : [.08, 1.3, len], alongX ? [x0 + len / 2, .65, z0] : [x0, .65, z0 + len / 2], C.dark]]); alongX ? K.col(x0 + len / 2, z0, len, .2, 1.3) : K.col(x0, z0 + len / 2, .2, len, 1.3);
  }
  for (const [z0, z1] of [[gz0, -144.2], [-137.8, gz1]]) { K.P([['b', [.08, 1.3, z1 - z0], [gx1, .65, (z0 + z1) / 2], C.dark]]); K.col(gx1, (z0 + z1) / 2, .2, z1 - z0, 1.3); }   // east fence with a gate gap
  K.done('church');
  plate(world, ['ST. AGNES', 'Sunday 9 am'], cx + 9.3, 2.4, cz + 6.2, 2.2, 1.1, PI / 2, '#2a2218');
  HIDING.push({ id: 'confessional', x: cx - 6.5, z: cz - 3.9, w: 1.2, d: 1.2, exit: { x: cx - 5.2, z: cz - 3.9 }, label: 'Hide in the confessional' });
  world.lootSlot('church', 'outdoor', -84, .18, -150);
  zone(-80, -162, 40); zone(-98, -141, 18); node(world, -64, -168); node(world, -98, -141);
}

function cabin(world, st) {
  enterable(world, { id: 'cabin', cx: -110, cz: -70, w: 6, d: 5, h: 3.2, door: 'e', tint: 1, roof: 'gable', seed: 5, lay: H => {
    H.f('bed', -1.9, -1.35, PI / 2, { c: hex('#3a3a2a') }); H.f('counter', -2.4, 1.5, PI / 2); H.f('table', .4, 1.2, 0, { w: 1, d: .8 }); H.f('chair', .4, .2, 0); H.f('drawer', 1.8, -2.1, 0, { w: .8, d: .45 });
    H.f('rug', .5, -.4, 0, { w: 1.6, d: 1.1, color: hex('#2a3a2a') }); H.f('papers', .4, 1.2, 0, { y: .8 }); H.decal('blood', 2.2, .1, .6, .9, .6);
    H.item('hunterJournal', 'doc', 'hunterJournal', .4, .83, 1.2, 'Read the journal'); H.item('b_cabin', 'battery', null, 1.3, .18, -.8, 'Pick up battery'); H.loot('residential', 1.8, .18, 1.9);
  } });
  HIDING.push({ id: 'wardrobe_cabin', x: -110.2, z: -71.85, w: 1.6, d: .9, exit: { x: -110.2, z: -70.8 }, label: 'Hide in the wardrobe' });
  zone(-108, -70, 14); node(world, -100, -70);
}

function camp(world, st) {
  const K = kit(world, st), cx = 84, cz = -46;
  [[78, -52, '#6a4a1c'], [90, -50, '#3a4a5a'], [86, -39.5, '#4a3a5a']].forEach(([x, z, c]) => { K.P([['c', [0, 2, 1.7, 4], [x, .85, z], hex(c), [0, PI / 4, 0]]]); K.col(x, z, 3, 3, 1.7); });
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; K.P([['b', [.25, .2, .25], [cx + Math.cos(a) * .7, .1, cz + Math.sin(a) * .7], C.conc, [0, a, 0]]]); }
  K.P([['c', [.12, .12, 1, 6], [cx - .1, .12, cz], C.black, [0, .5, PI / 2]], ['c', [.12, .12, 1, 6], [cx + .1, .12, cz + .1], C.black, [0, 1.8, PI / 2]]]);
  K.P([['b', [.7, .45, .45], [88, .22, -44], hex('#3a5a7a')], ['c', [.3, .3, .45, 8], [81.5, .22, -44.5], C.wood], ['c', [.3, .3, .45, 8], [87, .22, -48.4], C.wood], ['c', [.3, .3, .45, 8], [80.6, .22, -48], C.wood], ['b', [.5, .6, .3], [91.5, .3, -45], hex('#4a3a1a'), [0, .5, .6]]]);
  K.col(88, -44, .8, .5, .45); K.done('camp');
  world.addItem({ id: 'campNote', item: 'doc', doc: 'campNote', x: 81.5, y: .5, z: -44.5, label: 'Read the notebook' });
  world.addItem({ id: 'b_camp', item: 'battery', x: 88, y: .55, z: -44, label: 'Pick up battery' });
  world.lootSlot('camp', 'outdoor', 87, .5, -48.4); world.lootSlot('camp', 'outdoor', 80, .18, -49.6);
  zone(cx, cz, 18); node(world, cx, cz);
}

function containerYard(world, st) {
  const K = kit(world, st), cols = [hex('#4a2a1c'), hex('#2a3a4a'), hex('#2a4034'), hex('#4a4a40'), hex('#5a3a1c')];
  [[96, -132, 0], [114, -132, 0], [96, -139, 0], [114, -139, 0], [105, -146, 0], [92, -152, 1], [120, -152, 1], [106, -156, 0], [100, -164, 1], [112, -164, 1]].forEach(([x, z, r], i) => {
    const w = r ? 2.6 : 12, d = r ? 12 : 2.6, c = cols[i % 5];
    K.P([['b', [w, 2.6, d], [x, 1.3, z], c], ['b', [r ? .08 : w, .1, r ? d : .08], [x, 2.62, z], C.dark], ['b', [r ? .06 : .06, 2.4, r ? .06 : 2.4], [x + (r ? 0 : 5.9), 1.3, z + (r ? 5.9 : 0)], C.dark]]); K.col(x, z, w, d, 2.6);
  });
  K.P([['b', [1.2, .1, 1.2], [105, .05, -150.5], C.wood], ['b', [1.2, 1.2, 2.2], [94, .7, -142.5], hex('#5a5a1c')], ['b', [.12, 2.4, .12], [94, 1.5, -141.3], C.dark]]); K.col(94, -142.5, 1.3, 2.3, 1.4);
  K.done('containers');
  world.addItem({ id: 'manifest', item: 'doc', doc: 'manifest', x: 105, y: .2, z: -150.5, label: 'Read the manifest' });
  world.addItem({ id: 'b_yard', item: 'battery', x: 96, y: .18, z: -144.5, label: 'Pick up battery' });
  world.lootSlot('yard', 'outdoor', 98, .18, -135.5); world.lootSlot('yard', 'outdoor', 108, .18, -151);
  zone(106, -146, 30); node(world, 105, -128); node(world, 105, -142);
}

function hospital(world, st) {
  const cx = 14, cz = -272, w = 36, d = 16, h = 11, K = kit(world, st);
  world.hollow({ id: 'hospital', x: cx, z: cz, w, d, h, side: 's', doorW: 2.6, lock: { key: 'hospitalKey' }, mat: st.walls[0] });   // locked: its interior belongs to a later chapter
  const frame = hex('#7a7a70'), voidc = hex('#020202');
  for (let i = 0; i < 8; i++) for (const y of [3, 6.5, 9]) {
    const x = cx - 14 + i * 4; if (Math.abs(x - cx) < 3) continue;
    for (const [z, f] of [[cz + d / 2, 1], [cz - d / 2, -1]]) K.P([['b', [1.7, 1.9, .1], [x, y, z + f * .02], frame], ['b', [1.3, 1.5, .12], [x, y, z + f * .04], voidc]]);
  }
  K.P([['b', [7, .3, 4], [cx, 4.2, cz + d / 2 + 2], C.steel], ['c', [.1, .1, 4.2, 6], [cx - 3.2, 2.1, cz + d / 2 + 3.6], C.steel], ['c', [.1, .1, 4.2, 6], [cx + 3.2, 2.1, cz + d / 2 + 3.6], C.steel],
    ['b', [1.8, .5, .1], [cx, 9.4, cz + d / 2 + .1], C.red], ['b', [.5, 1.8, .1], [cx, 9.4, cz + d / 2 + .1], C.red]]);
  K.col(cx - 3.2, cz + d / 2 + 3.6, .4, .4, 4.2); K.col(cx + 3.2, cz + d / 2 + 3.6, .4, .4, 4.2);
  for (let i = 0; i < 6; i++) for (const sx of [-1, 1]) { const x = cx + sx * (6 + i * 2.8); K.P([['b', [.1, .01, 5], [x, .03, cz + d / 2 + 4.5], hex('#9a9a90')]]); }
  for (const [x, z, ry] of [[4, -258, .05], [26, -260, -.1]]) { K.P([['b', [2.4, 2.2, 5.2], [x, 1.3, z], hex('#8a8880'), [0, ry, 0]], ['b', [2.42, .3, 5.22], [x, 1.5, z], C.red, [0, ry, 0]], ['b', [2.3, .8, .1], [x, 1.9, z + 2.6], C.dark, [0, ry, 0]]]); K.col(x, z, 2.6, 5.4, 2.2); }
  K.done('hospital'); plate(world, ['BLACKWOOD', 'GENERAL HOSPITAL'], cx, 7.4, cz + d / 2 + .1, 8, 1.6, 0, '#1c2a44');
  world.lootSlot('hospital', 'outdoor', 9, .18, -256);
  zone(cx, -262, 40); node(world, cx, -254);
}

function bunker(world, st) {
  const K = kit(world, st), x = -122, z = -190;
  K.P([['b', [3.4, .08, 3.4], [x, .04, z], C.conc], ['c', [.85, .85, .14, 12], [x, .14, z], C.steel], ['c', [.72, .72, .08, 12], [x + .3, .3, z], C.rust, [0, 0, .5]], ['b', [3.4, .02, .3], [x, .09, z + 1.4], hex('#7a6a1a')]]);
  for (const [dx, dz] of [[-1.9, -1.9], [1.9, -1.9], [-1.9, 1.9], [1.9, 1.9]]) { K.P([['c', [.05, .05, 1.2, 5], [x + dx, .6, z + dz], C.steel]]); }
  K.col(x, z, 1.7, 1.7, .4); K.done('bunker');
  world.addItem({ id: 'bunkerPlaque', item: 'doc', doc: 'bunkerPlaque', x: x + 1.1, y: .36, z: z + 1.1, label: 'Read the plaque' });
  zone(x, z, 10);
}

export function buildPlaces(world) {
  const st = style();
  for (const f of [checkpoint, gasStation, sawmill, church, cabin, camp, containerYard, hospital, bunker]) f(world, st);
  buildBuildings(world);   // Stage 6: shops, garage, houses with upper floors along the back roads
}