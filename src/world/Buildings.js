import { CAT } from './Furniture.js';
import { hex } from './Tex.js';
import { enterable, HIDING, FLOOR } from './Houses.js';
import { ZONES } from './Roads.js';

// Stage 6: nine distinct buildings along the back roads (doors face the road): shops, a garage, small and large houses, two two-storey houses
// with real upper floors, a radio shack with a battery puzzle. A key chain gates three of them: diner -> pharmacy -> doctor's house, and the
// Keller house (upstairs) -> garage. Layouts are in each building's door-side local frame (+x towards the door, z along the wall).
const PI = Math.PI, UP = FLOOR;
const K = { red: hex('#5a1a1a'), metal: hex('#555a58'), dark: hex('#1d1a14'), wood: hex('#3a2a1c'), white: hex('#8a8880'), glass: hex('#101a1c'), blue: hex('#2a3a4a'), bottle: hex('#3a5a3a') };

CAT.stool = () => ({ size: [.4, .7, .4], parts: [['c', [.18, .18, .06, 10], [0, .68, 0], K.red], ['c', [.03, .03, .64, 6], [0, .33, 0], K.metal], ['c', [.2, .2, .04, 8], [0, .02, 0], K.metal]] });
CAT.booth = () => ({ size: [1.8, .95, 1.6], parts: [['b', [.9, .06, .8], [0, .74, 0], K.wood], ['b', [.1, .7, .1], [0, .36, 0], K.dark], ['b', [.6, .45, 1.6], [-.75, .3, 0], K.red], ['b', [.6, .45, 1.6], [.75, .3, 0], K.red], ['b', [.1, .9, 1.6], [-1.05, .75, 0], K.red], ['b', [.1, .9, 1.6], [1.05, .75, 0], K.red]] });
CAT.register = () => ({ size: [.5, .4, .4], collide: false, parts: [['b', [.45, .2, .35], [0, 1.06, 0], K.metal], ['b', [.4, .08, .3], [0, 1.22, -.04], K.dark, [.4, 0, 0]]] });
CAT.workbench = () => ({ size: [2, .95, .8], parts: [['b', [2, .08, .8], [0, .9, 0], K.wood], ['b', [.08, .86, .7], [-.9, .43, 0], K.dark], ['b', [.08, .86, .7], [.9, .43, 0], K.dark], ['b', [.5, .12, .3], [.5, 1, .1], K.metal], ['b', [.2, .15, .2], [-.6, 1, 0], K.red]] });
CAT.metalShelf = () => { const p = [['b', [.05, 2, .05], [-.65, 1, -.2], K.metal], ['b', [.05, 2, .05], [.65, 1, -.2], K.metal], ['b', [.05, 2, .05], [-.65, 1, .2], K.metal], ['b', [.05, 2, .05], [.65, 1, .2], K.metal]];
  [.3, .8, 1.3, 1.8].forEach((y, i) => { p.push(['b', [1.4, .04, .5], [0, y, 0], K.metal]); p.push(['b', [.3 + (i % 2) * .2, .25, .3], [-.3 + i * .15, y + .15, 0], i % 2 ? K.wood : K.red]); }); return { size: [1.4, 2, .5], parts: p }; };
CAT.tyres = () => ({ size: [.8, .8, .8], parts: [0, 1, 2].map(i => ['c', [.35, .35, .22, 12], [0, .12 + i * .22, 0], K.dark]) });
CAT.drum = () => ({ size: [.6, .9, .6], parts: [['c', [.3, .3, .9, 10], [0, .45, 0], hex('#4a2a1c')]] });
CAT.radio = () => ({ size: [.4, .3, .25], collide: false, parts: [['b', [.4, .22, .2], [0, .89, 0], K.dark], ['c', [.05, .05, .03, 8], [-.1, .9, .11], K.metal, [PI / 2, 0, 0]], ['b', [.18, .06, .02], [.08, .92, .11], hex('#6a6a30')], ['c', [.01, .01, .6, 4], [.15, 1.2, 0], K.metal]] });
CAT.medCab = () => { const p = [['b', [1.2, 1.9, .4], [0, .95, 0], K.white], ['b', [1.1, 1.8, .02], [0, .95, .2], K.glass]]; [.3, .7, 1.1, 1.5].forEach((y, i) => { p.push(['b', [1, .03, .35], [0, y, 0], K.metal]); for (let k = 0; k < 4; k++) p.push(['c', [.04, .04, .16, 6], [-.35 + k * .22, y + .1, 0], k % 2 ? K.bottle : hex('#6a4a1c')]); }); return { size: [1.2, 1.9, .4], parts: p }; };
CAT.car = () => ({ size: [4.2, 1.5, 1.9], parts: [['b', [4.2, .6, 1.9], [0, .65, 0], K.blue], ['b', [2.2, .6, 1.7], [-.2, 1.25, 0], K.glass], ['b', [2.1, .08, 1.6], [-.2, 1.58, 0], K.blue], ...[[-1.4, -.9], [1.4, -.9], [-1.4, .9], [1.4, .9]].map(([x, z]) => ['c', [.32, .32, .22, 12], [x, .32, z], K.dark, [PI / 2, 0, 0]]), ['b', [.1, .55, 1.8], [2.1, .7, 0], K.metal]] });

const zone = (b, r) => ZONES.push({ x: b.cx, z: b.cz, r: r || Math.max(b.w, b.d) / 2 + 6 });
const hide = (b, id, lx, lz, w, d, ex, ez) => { const s = b.door === 'e' ? 1 : -1; HIDING.push({ id, x: b.cx + s * lx, z: b.cz + lz, w, d, exit: { x: b.cx + s * ex, z: b.cz + ez }, label: 'Hide in the wardrobe' }); };
const W = (w) => -41.5 - w / 2, E = (w) => 41.5 + w / 2;   // x centre so that the door sits 41.5 m from the middle of the town

export const BUILDING_SPECS = [
  { id: 'store', cz: -14, w: 10, d: 9, h: 4, door: 'e', tint: 3, roof: 'flat', seed: 11, lay: H => {
    H.f('counter', 3, -2.2, PI / 2); H.f('register', 3, -2.2, PI / 2);
    for (const lx of [-.5, -2.7, -4.55]) for (const lz of [-2.6, 0, 2.6]) H.f('bookshelf', lx, lz, PI / 2);
    H.f('fridge', .3, -3.95, 0); H.f('fridge', 1.1, -3.95, 0, { open: true }); H.f('bookshelf', 1.2, 3.2, .5, { fall: true });
    H.f('papers', 1.5, 1); H.f('papers', 2, -.4); H.decal('blood', 1.5, 2.5, .3, 1, .7); H.decal('blood', 2.8, 1, 1.1, .9, .6);
    H.item('storeLedger', 'doc', 'storeLedger', 3, .98, -1.55, 'Read the ledger'); H.item('b_store1', 'battery', null, -1.6, .18, .9, 'Pick up battery'); H.item('b_store2', 'battery', null, 2.2, .18, -3.5, 'Pick up battery'); H.loot('store', -1.6, .18, -1.9); H.loot('store', -1.6, .18, 2); H.loot('store', 3, .98, -2.8); H.loot('store', -3.6, .18, 1.3);
  } },
  { id: 'pharmacy', cz: -32, w: 9, d: 8, h: 3.6, door: 'e', tint: 0, roof: 'hip', seed: 12, lock: { key: 'pharmacyKey' }, lay: H => {
    for (const lz of [-2.6, 0, 2.6]) H.f('medCab', -4, lz, PI / 2);
    H.f('counter', 1.2, -1.1, PI / 2); H.f('counter', 1.2, 2.2, PI / 2); H.f('fridge', -1.5, -3.4, 0); H.f('chair', -1.5, 1.2, 2.4, { fall: true }); H.f('papers', -.5, 2); H.f('papers', 2.5, -2.5);
    H.decal('blood', .5, .5, .5, 1, .7); H.decal('blood', -1, 1.5, 1.7, .9, .6); H.wdecal('scratch', 'front', 2.4, 1.2, .8, 1.1);
    H.item('doctorKey', 'doctorKey', null, 1.2, .98, -1.5, "Take the doctor's house key"); H.item('pharmacyLog', 'doc', 'pharmacyLog', 1.2, .98, -.6, 'Read the log');
    H.item('mk_pharm1', 'medkit', null, 1.2, .98, 1.7, 'Take the medkit'); H.item('pack_pharm', 'batteryPack', null, 1.2, .98, 2.2, 'Take the battery pack'); H.item('mk_pharm2', 'medkit', null, 1.2, .98, 2.7, 'Take the medkit'); H.loot('pharmacy', -2.4, .18, -1); H.loot('pharmacy', 3, .18, 2.5);
  } },
  { id: 'marsh', cz: -54, w: 9, d: 8, h: 6.4, door: 'e', tint: 4, roof: 'gable', seed: 13, storeys: 2, porch: true, chimney: true, hide: [['wardrobe_marsh', -3.7, 1.5, .9, 1.6, -2.5, 1.5]], lay: H => {
    H.f('sofa', -1, 3.05, PI, { c: hex('#3d4a3a') }); H.f('table', 1.2, .8, 0, { w: 1.4, d: .9 }); H.f('chair', 1.2, -.1, 0); H.f('chair', .2, 1.6, PI / 2); H.f('counter', 2.9, 3.1, PI, { sink: true }); H.f('stove', 1.3, 3.2, PI); H.f('fridge', 3.9, 1.6, -PI / 2);
    H.f('tvstand', 3, -1.7, -PI / 2); H.f('rug', .8, .8, 0, { w: 2.4, d: 1.6 }); H.f('lamp', -3.9, 3.3); H.f('chair', 2.5, -1, .6, { fall: true }); H.decal('blood', 1.8, -1.6, .4, 1, .7); H.decal('blood', 1, -.8, 1.2, .9, .6);
    H.item('b_marsh', 'battery', null, 1.2, .86, .8, 'Pick up battery'); H.loot('kitchen', 3.3, .98, 3.1); H.loot('residential', -3, .18, -.4);
    H.level(UP); H.wall(-4.35, .4, 1, .4, -1.5);
    H.f('bedChild', -3.2, -1.2, PI / 2); H.f('toys', -1, -1.5); H.f('toys', -.2, -.6); H.f('drawer', .2, -2.35, 0, { w: .9, d: .5 });
    H.f('bed', -2.8, 2.4, PI / 2, { c: hex('#4a3a5a') }); H.f('drawer', -.8, 3.6, PI, { w: .5, d: .4 }); H.f('lamp', -4, 3.5); H.f('cabinet', .4, 3.6, PI); H.f('rug', -1.5, 2, 0, { w: 1.8, d: 1.2 });
    H.f('bookshelf', 4.15, 1.5, -PI / 2); H.decal('blood', 3, 0, .6, 1, .7); H.decal('blood', 2.4, 1, 1.4, .8, .6);
    H.item('marshDiary', 'doc', 'marshDiary', .2, 4.04, -2.35, 'Read the diary'); H.item('b_marsh2', 'battery', null, -2.8, 3.75, 2.4, 'Pick up battery'); H.loot('bedroom', -.8, 4.04, 3.6);
  } },
  { id: 'garage', cz: -78, w: 12, d: 9, h: 4.4, door: 'e', tint: 5, roof: 'gable', ridge: 'x', seed: 14, lock: { key: 'garageKey' }, lay: H => {
    H.f('car', -1.5, .3, 0); H.f('workbench', 3, -3.8, 0); H.f('metalShelf', -5.55, -2, PI / 2); H.f('metalShelf', -5.55, 2, PI / 2); H.f('tyres', 3.5, 3.4); H.f('tyres', 4.6, 3.4); H.f('drum', -3.8, 3.6); H.f('papers', 2, 1);
    H.decal('blood', 1.2, .3, .2, 1.2, .8); H.decal('blood', 2.4, -.2, 1, 1, .7); H.decal('blood', -3.9, .4, .5, 1, .7);
    H.item('garageLog', 'doc', 'garageLog', 3, .98, -3.8, 'Read the log'); H.item('pack_garage', 'batteryPack', null, 3.9, .98, -3.8, 'Take the battery pack'); H.item('b_garage', 'battery', null, 4.8, .18, 1.8, 'Pick up battery'); H.loot('garage', 3.5, .18, .8); H.loot('garage', -4.6, .18, 0);
  } },
  { id: 'cottage', cz: -98, w: 6, d: 5, h: 3, door: 'e', tint: 2, roof: 'hip', seed: 15, porch: true, lay: H => {
    H.f('bed', -1.8, -1.3, PI / 2, { c: hex('#3a4a3a') }); H.f('counter', -2.4, 1.5, PI / 2); H.f('table', .4, 1.2, 0, { w: .9, d: .7 }); H.f('chair', .4, .3, 0); H.f('drawer', 1.8, -2, 0, { w: .7, d: .4 }); H.f('rug', .6, -.6, 0, { w: 1.4, d: 1 });
    H.item('cottageNote', 'doc', 'cottageNote', .4, .86, 1.2, 'Read the note'); H.item('b_cottage', 'battery', null, 1.7, .18, -1.2, 'Pick up battery'); H.loot('residential', 1.8, .18, 1.4); H.loot('bedroom', 1.8, .94, -2);
  } },
  { id: 'diner', cz: -14, w: 12, d: 8, h: 3.8, door: 'w', tint: 1, roof: 'flat', seed: 16, lay: H => {
    for (const lz of [-2.7, -.9, 2.7]) H.f('counter', -1.6, lz, PI / 2); H.f('register', -1.6, -.9, PI / 2);
    for (const lz of [-2.9, -1.7, -.5]) H.f('stool', -.7, lz); H.f('stool', -.6, 2.8, 0, { fall: true });
    H.f('stove', -5.4, -2, PI / 2); H.f('counter', -5.4, .3, PI / 2, { sink: true }); H.f('fridge', -5.4, 2.8, PI / 2); H.f('table', -3.8, .5, 0, { w: 1.6, d: .8 });
    for (const [lx, lz] of [[2.8, -2.9], [2.8, 2.9], [4.8, -2.9], [4.8, 2.9]]) H.f('booth', lx, lz, 0);
    [[4.5, .5], [3, .8], [1.5, 1], [0, .9], [-3.5, .5]].forEach(([x, z], i) => H.decal('blood', x, z, i * 1.2, .9, .6));
    H.item('pharmacyKey', 'pharmacyKey', null, -1.6, .98, -.5, 'Take the pharmacy key'); H.item('dinerNote', 'doc', 'dinerNote', 2.8, .86, -2.9, 'Read the note'); H.item('b_diner', 'battery', null, -4.2, .18, -3, 'Pick up battery'); H.loot('kitchen', -1.6, .98, 2.5); H.loot('kitchen', -4.2, .18, 1.8); H.loot('kitchen', 4.8, .86, 2.9);
  } },
  { id: 'doctorHouse', cz: -38, w: 14, d: 10, h: 4.4, door: 'w', tint: 2, roof: 'gable', ridge: 'x', seed: 17, porch: true, lock: { key: 'doctorKey' }, hide: [['wardrobe_doctor', -6.3, 3, .9, 1.6, -5, 3]], lay: H => {
    H.wall(0, -4.85, 0, 4.85, -.5); H.wall(-6.85, .5, 0, .5, -3.5);
    H.f('sofa', 2.5, 4.2, PI, { c: hex('#44352c') }); H.f('desk', 4, -4.35, 0); H.f('chair', 4, -3.3, PI); H.f('bookshelf', 1.4, -4.55, 0); H.f('armchair', 5.9, 3.9, PI); H.f('rug', 3.5, .8, 0, { w: 3, d: 1.8 }); H.f('papers', 3.5, 1);
    H.f('bed', -3, -2.6, PI / 2, { c: hex('#6a665c') }); H.f('medCab', -6.55, -3.2, PI / 2); H.f('medCab', -6.55, -1.4, PI / 2); H.f('fridge', -1, -4.4, 0); H.f('cabinet', -5, -4.55, 0);
    H.decal('blood', -3, -1.5, .3, 1.4, 1); H.decal('blood', -3.8, -2.5, 1.1, 1.2, .8); H.wdecal('hand', 'back', -2, 1.3, .6, .6); H.wdecal('scratch', 'back', -4.2, 1.2, .8, 1.1);
    H.f('bed', -3.5, 3.9, PI / 2, { c: hex('#3a3a4a') }); H.f('desk', -1.5, 4.4, PI); H.f('chair', -1.5, 3.4, 0); H.f('lamp', -.5, 2.2);
    H.item('doctorFile', 'doc', 'doctorFile', -1.5, .83, 4.4, 'Read the file'); H.item('mk_doctor', 'medkit', null, -3, .62, -2.6, 'Take the medkit'); H.item('b_doctor', 'battery', null, 5.5, .18, -1, 'Pick up battery'); H.loot('residential', 5.5, .18, 1.8); H.loot('pharmacy', -4.8, .18, -2); H.loot('bedroom', -2.3, .18, 2.2);
  } },
  { id: 'keller', cz: -64, w: 10, d: 9, h: 6.4, door: 'w', tint: 3, roof: 'hip', seed: 18, storeys: 2, hide: [['wardrobe_keller', -4.3, 1.8, .9, 1.6, -3, 1.8]], lay: H => {
    H.f('table', -1, .6, 0, { w: 1.6, d: .9 }); H.f('chair', -1, -.3, 0); H.f('chair', 0.3, .6, PI / 2); H.f('counter', -2.5, 3.9, PI, { sink: true }); H.f('stove', -.6, 3.9, PI); H.f('fridge', 1, 3.95, PI);
    H.f('sofa', 3, 3.5, PI, { c: hex('#3a4a40') }); H.f('armchair', 1.8, -2.2, 0); H.f('tvstand', 3.4, -1.9, -PI / 2); H.f('rug', 2, .5, 0, { w: 2.2, d: 1.6 }); H.f('lamp', -4, 3.8); H.f('chair', 1.2, -1.8, 1.9, { fall: true });
    H.decal('blood', 3, -.5, .5, 1, .7); H.item('b_keller', 'battery', null, -1, .86, .6, 'Pick up battery'); H.loot('kitchen', -2.5, .98, 3.9); H.loot('residential', 3.6, .18, .9);
    H.level(UP); H.wall(-4.85, .6, 1, .6, -2);
    H.f('desk', -2.5, -2.2, 0); H.f('chair', -2.5, -1.2, PI); H.f('bookshelf', -4.7, -.4, PI / 2); H.f('lamp', 0, -2.4);
    H.f('bed', -3, 2.6, PI / 2, { c: hex('#5a3030') }); H.f('drawer', -1, 3.9, PI, { w: .6, d: .4 }); H.f('cabinet', .6, 3.8, PI); H.f('rug', -2, 2, 0, { w: 2, d: 1.4 }); H.decal('blood', -.5, 1.4, .8, .9, .6);
    H.item('kellerLetter', 'doc', 'kellerLetter', -3.2, 3.92, -2.2, 'Read the letter'); H.item('garageKey', 'garageKey', null, -1.9, 3.92, -2.2, 'Take the garage key'); H.item('b_keller2', 'battery', null, -3, 3.75, 2.6, 'Pick up battery'); H.loot('bedroom', -1, 4.04, 3.9); H.loot('office', .8, 3.16, -1.3);
  } },
  { id: 'radioShack', cz: -86, w: 7, d: 6, h: 3.2, door: 'w', tint: 0, roof: 'lean', seed: 19, lay: H => {
    H.f('desk', -2.4, 0, PI / 2); H.f('radio', -2.4, 0, PI / 2); H.f('chair', -1.4, 0, -PI / 2); H.f('bookshelf', -1, -2.6, 0); H.f('bookshelf', .4, -2.6, 0); H.f('bedChild', .6, 2, 0); H.f('drawer', 2.3, -2.4, 0, { w: .9, d: .5 }); H.f('papers', -1, 1.2); H.decal('blood', 1.5, 0, .4, .9, .6);
    H.interact({ id: 'radio_shack', kind: 'radio', lx: -2.4, lz: 0, y: .95, label: 'Use the radio' }); H.loot('office', 1.2, .18, -1);
  } }
];

export function buildBuildings(world) {
  for (const b of BUILDING_SPECS) {
    b.cx = b.door === 'e' ? W(b.w) : E(b.w);
    const hide = b.hide; delete b.hide;
    enterable(world, b); zone(b);
    for (const [id, lx, lz, w, d, ex, ez] of hide || []) { const s = b.door === 'e' ? 1 : -1; HIDING.push({ id, x: b.cx + s * lx, z: b.cz + lz, w, d, exit: { x: b.cx + s * ex, z: b.cz + ez }, label: 'Hide in the wardrobe' }); }
    world.patrolNodes.push([b.cx + (b.door === 'e' ? 1 : -1) * (b.w / 2 + 3), b.cz, 3]);
  }
}
