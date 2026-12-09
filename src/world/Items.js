import * as THREE from 'three';
import { Merger, addParts } from './Furniture.js';
import { hex } from './Tex.js';

// Recognisable collectible models (battery, battery pack, key, fuse, medkit, papers, photo). One merged mesh each, sized for the hand.
const MET = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .4, metalness: .6 });
const MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, metalness: 0 });
const COPPER = hex('#b87333'), STEEL = hex('#8a8f90'), BRASS = hex('#b59a4a');

export const GLOW = { battery: '#7dff9a', batteryPack: '#7dff9a', bandage: '#e8e0c0', painkillers: '#ffb060', cannedFood: '#c8a860', houseKey: '#ffd36b', pharmacyKey: '#ffd36b', doctorKey: '#ffd36b', garageKey: '#ffd36b', fuse: '#8ac8ff', medkit: '#ff6b6b', doc: '#ffffff' };

export function makeItem(kind, doc) {
  const M = new Merger({ add() {} });
  let S = 1, lie = false;
  const met = parts => addParts(M, MET, parts), mat = parts => addParts(M, MAT, parts);
  if (kind === 'battery') {   // D cell: dark body, yellow band, copper top, steel nub
    S = 1.4; lie = true;
    met([['c', [.03, .03, .085, 14], [0, .0425, 0], hex('#1b1b1b')], ['c', [.0305, .0305, .02, 14], [0, .045, 0], hex('#c8b020')], ['c', [.03, .03, .016, 14], [0, .093, 0], COPPER], ['c', [.012, .012, .01, 8], [0, .106, 0], STEEL], ['c', [.03, .03, .005, 14], [0, .003, 0], STEEL]]);
  } else if (kind === 'batteryPack') {
    S = 1.3;
    met([['b', [.16, .045, .09], [0, .0225, 0], hex('#2a2e2a')], ['b', [.03, .047, .092], [0, .0235, 0], hex('#0b0b0b')], ['c', [.01, .01, .014, 8], [-.045, .052, -.025], COPPER], ['c', [.01, .01, .014, 8], [.045, .052, -.025], COPPER], ['b', [.01, .004, .01], [.058, .048, .03], hex('#40ff60')]]);
    mat([['b', [.11, .005, .06], [-.01, .0475, .005], hex('#3a5a3a')], ['b', [.07, .006, .008], [-.01, .051, .01], hex('#c8c8b0')]]);
  } else if (/Key$/.test(kind)) {   // old brass key lying flat: ring, shaft, bit with teeth
    S = 1.8;
    M.add(new THREE.TorusGeometry(.022, .006, 6, 14), MET, { p: [-.05, .008, 0], r: [Math.PI / 2, 0, 0], color: BRASS });
    met([['b', [.1, .008, .008], [.02, .008, 0], BRASS], ['b', [.012, .008, .026], [.062, .008, .01], BRASS], ['b', [.012, .008, .018], [.044, .008, .008], BRASS], ['b', [.008, .01, .01], [-.025, .008, 0], BRASS]]);
  } else if (kind === 'fuse') {   // glass cartridge with metal end caps and a visible filament
    S = 2; lie = true;
    met([['c', [.011, .011, .05, 10], [0, .025, 0], hex('#8aa0a0')], ['c', [.0125, .0125, .009, 10], [0, .005, 0], STEEL], ['c', [.0125, .0125, .009, 10], [0, .045, 0], STEEL], ['c', [.0012, .0012, .045, 4], [0, .025, 0], hex('#c0b090')]]);
  } else if (kind === 'bandage') {   // roll of gauze with a strip of tape
    S = 1.8; lie = true;
    mat([['c', [.03, .03, .05, 14], [0, .025, 0], hex('#b8b2a0')], ['c', [.0305, .0305, .012, 14], [0, .03, 0], hex('#8a7a5a')], ['c', [.012, .012, .052, 8], [0, .025, 0], hex('#201c18')]]);
  } else if (kind === 'painkillers') {   // amber pill bottle, white cap, label with a red stripe
    S = 1.8;
    mat([['c', [.022, .022, .07, 12], [0, .035, 0], hex('#8a4a14')], ['c', [.024, .024, .015, 12], [0, .077, 0], hex('#b8b4a0')], ['c', [.0225, .0225, .032, 12], [0, .04, 0], hex('#c8c4b0')], ['c', [.0227, .0227, .006, 12], [0, .048, 0], hex('#7a1a1a')]]);
  } else if (kind === 'cannedFood') {   // tin can with a paper label
    S = 1.5;
    met([['c', [.04, .04, .1, 14], [0, .05, 0], STEEL], ['c', [.042, .042, .006, 14], [0, .003, 0], STEEL], ['c', [.042, .042, .006, 14], [0, .097, 0], STEEL]]);
    mat([['c', [.0405, .0405, .06, 14], [0, .05, 0], hex('#7a3a1a')], ['c', [.0408, .0408, .012, 14], [0, .05, 0], hex('#c8b070')]]);
  } else if (kind === 'medkit') {
    met([['b', [.03, .02, .012], [0, .165, .0], hex('#3a3a3a')], ['b', [.03, .03, .012], [.1, .1, .056], hex('#555a58')]]);
    mat([['b', [.28, .17, .1], [0, .085, 0], hex('#9a968a')], ['b', [.07, .02, .004], [0, .1, .052], hex('#6a0f0f')], ['b', [.02, .07, .004], [0, .1, .052], hex('#6a0f0f')], ['b', [.28, .004, .1], [0, .09, 0], hex('#6a665c')]]);
  } else if (doc === 'polaroid') {   // instant photo: white border, dark picture, small figure
    mat([['b', [.12, .004, .105], [0, .002, 0], hex('#a8a28c'), [0, .3, 0]], ['b', [.1, .0012, .075], [0, .0045, -.006], hex('#22303a'), [0, .3, 0]], ['b', [.03, .0015, .05], [.005, .0052, -.004], hex('#0a0e10'), [0, .3, 0]]]);
  } else {   // loose papers: three sheets, ruled lines, a folded corner
    mat([['b', [.21, .006, .15], [0, .003, 0], hex('#9a9480'), [0, .1, 0]], ['b', [.21, .006, .15], [.01, .009, -.01], hex('#a8a28c'), [0, -.25, 0]], ['b', [.21, .006, .15], [-.005, .012, .008], hex('#b0aa94'), [0, .4, 0]],
      ...[-.045, -.02, .005, .03, .052].map((z, i) => ['b', [.13 - (i % 2) * .03, .001, .005], [-.01, .0155, z], hex('#201c18'), [0, .4, 0]]), ['b', [.04, .002, .04], [.08, .014, .05], hex('#8a846f'), [0, .4, .0]]]);
  }
  const g = new THREE.Group();
  for (const m of M.flush('item')) { m.castShadow = true; m.receiveShadow = true; g.add(m); }
  g.scale.setScalar(S);
  if (lie) { g.rotation.z = Math.PI / 2; g.position.set(.05 * S, .03 * S, 0); }
  const root = new THREE.Group(); root.add(g);
  return root;
}

let glowTex = null;
export function glowSprite(color) {
  if (!glowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.35, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    glowTex = new THREE.CanvasTexture(c); glowTex.colorSpace = THREE.SRGBColorSpace;
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .25 }));
  s.scale.set(.55, .55, 1); return s;
}