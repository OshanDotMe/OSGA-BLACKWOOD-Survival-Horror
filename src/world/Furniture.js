import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hex } from './Tex.js';

const hash = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); };

export const mkGeo = (k, d) => k === 'b' ? new THREE.BoxGeometry(...d) : k === 'c' ? new THREE.CylinderGeometry(d[0], d[1], d[2], d[3] || 8) : new THREE.SphereGeometry(d[0], 8, 6);

// Collects many small parts and merges them per material into a few meshes (few draw calls, bakes vertex-colour grime).
export class Merger {
  constructor(scene) { this.scene = scene; this.b = new Map(); this.tris = 0; }
  add(geo, mat, { m = null, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], color = null, jitter = 0 } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    const mx = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s));
    if (m) mx.premultiply(m);
    g.applyMatrix4(mx);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    const pos = g.attributes.position;
    if (jitter) for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      pos.setXYZ(i, x + (hash(x, y, z) - 0.5) * jitter, y + (hash(y, z, x) - 0.5) * jitter, z + (hash(z, x, y) - 0.5) * jitter);
    }
    if (mat.vertexColors) {
      const c = color || [0.5, 0.5, 0.5], col = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const v = 0.82 + 0.18 * hash(pos.getX(i) * 9.1, pos.getY(i) * 7.7, pos.getZ(i) * 8.3);
        col[i * 3] = c[0] * v; col[i * 3 + 1] = c[1] * v; col[i * 3 + 2] = c[2] * v;
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    this.tris += pos.count / 3;
    if (!this.b.has(mat)) this.b.set(mat, []);
    this.b.get(mat).push(g);
  }
  toGeometry(mat) { return mergeGeometries(this.b.get(mat), false); }
  flush(name = 'merged') {
    const out = [];
    for (const [mat, list] of this.b) {
      const geo = mergeGeometries(list, false);
      if (!geo) throw new Error('merge failed: ' + name);
      const mesh = new THREE.Mesh(geo, mat); mesh.name = name;
      const solid = !mat.transparent;
      mesh.castShadow = solid && !mat.userData.noShadow; mesh.receiveShadow = true;
      this.scene.add(mesh); out.push(mesh);
    }
    this.b.clear();
    return out;
  }
}

export const addParts = (M, mat, parts, m) => { for (const [k, d, p, color, r] of parts) M.add(mkGeo(k, d), mat, { m, p, r: r || [0, 0, 0], color }); };

// ---- furniture catalog: origin at floor centre, front faces +z, [kind, dims, pos, colour, rot] ----
const K = {
  wood: hex('#4a3626'), dark: hex('#2a1e16'), pale: hex('#8a8574'), metal: hex('#555a58'), black: hex('#0b0b0b'), paper: hex('#a8a28c'),
  red: hex('#4a1a1a'), white: hex('#9a968a'), tile: hex('#6a665c')
};
const BOOKS = ['#5a2a2a', '#2a3a4a', '#4a4a2a', '#3a2a3a', '#5a4a2a', '#2a4a3a'].map(hex);
const legs = (w, d, h, t, y, c) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => ['b', [t, h, t], [a * (w / 2 - t), y, b * (d / 2 - t)], c]);

export const CAT = {
  bed: o => ({ size: [1, 0.75, 2], parts: [['b', [1, .22, 2], [0, .2, 0], K.wood], ['b', [.92, .16, 1.9], [0, .4, 0], K.pale], ['b', [.6, .12, .35], [0, .52, -.72], K.pale], ['b', [1, .75, .06], [0, .6, -.97], K.dark], ['b', [.9, .07, 1], [.04, .5, .35], o.c || K.red, [0, .06, 0]]] }),
  bedChild: o => ({ size: [.8, .6, 1.6], parts: [['b', [.8, .2, 1.6], [0, .2, 0], K.wood], ['b', [.74, .14, 1.5], [0, .37, 0], K.pale], ['b', [.8, .55, .05], [0, .5, -.77], K.dark], ['b', [.7, .06, .9], [0, .45, .3], o.c || hex('#2a4a5a'), [0, -.05, 0]]] }),
  sofa: o => { const c = o.c || hex('#4a3a30'), c2 = hex('#5a4a3a'); return { size: [2, .95, .9], parts: [['b', [2, .4, .9], [0, .2, 0], c], ['b', [2, .55, .25], [0, .67, -.33], c], ['b', [.2, .3, .9], [.9, .55, 0], c], ['b', [.2, .3, .9], [-.9, .55, 0], c], ['b', [.85, .14, .6], [-.45, .47, .1], c2], ['b', [.85, .14, .6], [.45, .47, .1], c2, [0, .12, 0]]] }; },
  armchair: o => { const c = o.c || hex('#3a4034'); return { size: [.9, .95, .9], parts: [['b', [.9, .4, .9], [0, .2, 0], c], ['b', [.9, .55, .22], [0, .67, -.33], c], ['b', [.15, .3, .9], [.38, .55, 0], c], ['b', [.15, .3, .9], [-.38, .55, 0], c], ['b', [.6, .13, .6], [0, .47, .1], hex('#4a4a3a')]] }; },
  table: o => { const w = o.w || 1.4, d = o.d || .9; return { size: [w, .78, d], parts: [['b', [w, .06, d], [0, .75, 0], K.wood], ...legs(w, d, .72, .07, .36, K.dark)] }; },
  chair: () => ({ size: [.45, .95, .45], parts: [['b', [.45, .05, .45], [0, .45, 0], K.wood], ['b', [.45, .5, .05], [0, .72, -.2], K.wood], ...legs(.45, .45, .43, .05, .21, K.dark)] }),
  desk: () => ({ size: [1.4, .78, .7], parts: [['b', [1.4, .05, .7], [0, .75, 0], K.wood], ['b', [.4, .7, .6], [.45, .35, 0], K.dark], ['b', [.4, .7, .6], [-.45, .35, 0], K.dark], ['b', [.04, .12, .03], [.45, .55, .31], K.metal]] }),
  drawer: o => { const w = o.w || .9, d = o.d || .5; return { size: [w, .9, d], parts: [['b', [w, .9, d], [0, .45, 0], K.wood], ['b', [.12, .03, .03], [-w / 4, .6, d / 2 + .015], K.metal], ['b', [.12, .03, .03], [w / 4, .6, d / 2 + .015], K.metal], ['b', [w - .04, .01, .01], [0, .45, d / 2 + .005], K.dark]] }; },
  cabinet: () => ({ size: [1, 1.9, .45], parts: [['b', [1, 1.9, .45], [0, .95, 0], K.wood], ['b', [.02, 1.8, .02], [0, .95, .23], K.dark], ['b', [.03, .12, .03], [-.07, .95, .24], K.metal], ['b', [.03, .12, .03], [.07, .95, .24], K.metal]] }),
  bookshelf: () => {
    const parts = [['b', [.05, 2, .35], [-.575, 1, 0], K.wood], ['b', [.05, 2, .35], [.575, 1, 0], K.wood], ['b', [1.2, 2, .03], [0, 1, -.16], K.dark]];
    [.02, .45, .85, 1.25, 1.65, 1.98].forEach(y => parts.push(['b', [1.15, .04, .33], [0, y, 0], K.wood]));
    [.45, .85, 1.25, 1.65].forEach((y, si) => { let x = -.5; for (let i = 0; i < 7; i++) { const w = .05 + ((i * 7 + si * 3) % 5) * .012, h = .22 + ((i + si) % 3) * .05; if ((i + si) % 5 === 4) { x += .1; continue; } parts.push(['b', [w, h, .2], [x + w / 2, y - .02 + h / 2 + .02, .02], BOOKS[(i + si) % 6], [0, 0, ((i * si) % 3 === 2 ? .18 : 0)]]); x += w + .01; } });
    return { size: [1.2, 2, .35], parts };
  },
  fridge: o => ({ size: [.7, 1.8, .7], parts: [['b', [.7, 1.8, .7], [0, .9, 0], hex('#8d8a80')], ['b', [.03, .5, .03], [.3, 1.2, .37], K.metal], ...(o.open ? [['b', [.04, 1.8, .66], [.5, .9, .62], hex('#8d8a80'), [0, .9, 0]]] : [])] }),
  counter: o => ({ size: [1.8, .96, .6], parts: [['b', [1.8, .9, .6], [0, .45, 0], hex('#5a5448')], ['b', [1.85, .04, .65], [0, .92, 0], hex('#2a2a28')], ...(o.sink ? [['b', [.5, .03, .4], [.3, .94, 0], K.black], ['c', [.02, .02, .25, 6], [.3, 1.05, -.2], K.metal]] : [])] }),
  stove: () => ({ size: [.7, .92, .6], parts: [['b', [.7, .9, .6], [0, .45, 0], K.white], ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => ['c', [.1, .1, .02, 10], [a * .15, .91, b * .12], K.black])] }),
  bathtub: o => ({ size: [1.7, .55, .75], parts: [['b', [1.7, .55, .75], [0, .275, 0], K.white], ['b', [1.5, .05, .6], [0, .54, 0], o.stain ? hex('#3a0c0c') : K.tile], ['c', [.02, .02, .2, 6], [.7, .65, -.3], K.metal]] }),
  toilet: () => ({ size: [.4, .85, .7], parts: [['c', [.18, .14, .4, 8], [0, .2, .05], K.white], ['b', [.38, .35, .15], [0, .55, -.25], K.white], ['b', [.38, .04, .42], [0, .42, .08], K.pale]] }),
  bathsink: () => ({ size: [.5, .9, .4], parts: [['c', [.1, .08, .7, 8], [0, .35, 0], K.white], ['b', [.5, .12, .4], [0, .8, 0], K.white], ['c', [.02, .02, .15, 6], [0, .93, -.12], K.metal]] }),
  mirror: () => ({ size: [.7, 1, .03], collide: false, parts: [['b', [.8, 1.1, .03], [0, 1.5, .015], K.dark], ['b', [.7, 1, .03], [0, 1.5, .03], hex('#5a6a6a')], ['b', [.04, .6, .01], [.1, 1.5, .05], hex('#202828'), [0, 0, .5]]] }),
  clock: o => ({ size: [.3, .3, .05], collide: false, parts: [['c', [.2, .2, .04, 14], [0, 1.9, .03], hex('#a09a88'), [Math.PI / 2, 0, 0]], ['b', [.02, .14, .01], [0, 1.93, .055], K.black], ['b', [.02, .1, .01], [.04, 1.9, .055], K.black, [0, 0, 1.2]]] }),
  frame: () => ({ size: [.5, .4, .03], collide: false, parts: [['b', [.5, .4, .03], [0, 1.6, .015], K.dark], ['b', [.42, .32, .03], [0, 1.6, .03], hex('#5a6a5a')]] }),
  lamp: () => ({ size: [.3, 1.7, .3], parts: [['c', [.12, .14, .03, 10], [0, .015, 0], K.dark], ['c', [.015, .015, 1.4, 6], [0, .72, 0], K.metal], ['c', [.2, .28, .3, 10], [0, 1.5, 0], hex('#9a8a6a')]] }),
  tvstand: () => ({ size: [1, 1.1, .45], parts: [['b', [1, .5, .45], [0, .25, 0], K.wood], ['b', [.9, .55, .08], [0, .8, 0], K.black], ['b', [.82, .47, .01], [0, .8, .045], hex('#101616')]] }),
  crib: () => { const p = [['b', [1.2, .15, .7], [0, .4, 0], K.wood], ['b', [1.1, .1, .62], [0, .5, 0], K.pale], ['b', [1.2, .04, .04], [0, .98, .33], K.wood], ['b', [1.2, .04, .04], [0, .98, -.33], K.wood], ['b', [.04, .04, .7], [.58, .98, 0], K.wood], ['b', [.04, .04, .7], [-.58, .98, 0], K.wood]];
    for (const a of [-1, 1]) for (const b of [-1, 1]) p.push(['b', [.05, .95, .05], [a * .58, .5, b * .33], K.wood]);
    for (let i = -2; i <= 2; i++) { p.push(['b', [.02, .45, .02], [i * .22, .75, .33], K.wood]); p.push(['b', [.02, .45, .02], [i * .22, .75, -.33], K.wood]); }
    return { size: [1.2, 1, .7], parts: p }; },
  rocker: () => ({ size: [.55, 1, .7], parts: [['b', [.5, .06, .5], [0, .4, 0], K.wood], ['b', [.5, .6, .05], [0, .7, -.23], K.wood], ['b', [.04, .06, .7], [.25, .1, 0], K.dark], ['b', [.04, .06, .7], [-.25, .1, 0], K.dark], ['b', [.04, .3, .04], [.25, .25, .15], K.dark], ['b', [.04, .3, .04], [-.25, .25, .15], K.dark], ['b', [.04, .3, .04], [.25, .25, -.15], K.dark], ['b', [.04, .3, .04], [-.25, .25, -.15], K.dark]] }),
  rug: o => ({ size: [o.w || 2, .02, o.d || 1.5], collide: false, parts: [['b', [o.w || 2, .02, o.d || 1.5], [0, .012, 0], o.color || hex('#4a2424')]] }),
  papers: o => ({ size: [.6, .02, .5], collide: false, parts: [['b', [.28, .004, .2], [0, o.y || .02, 0], K.paper, [0, .3, 0]], ['b', [.28, .004, .2], [.25, o.y || .02, .1], K.paper, [0, -.5, 0]], ['b', [.28, .004, .2], [-.2, o.y || .02, .12], K.paper, [0, 1.1, 0]], ['b', [.28, .004, .2], [.05, (o.y || .02) + .004, -.15], K.paper, [0, .1, 0]]] }),
  toys: () => ({ size: [.6, .2, .5], collide: false, parts: [['b', [.15, .15, .15], [0, .1, 0], hex('#7a3a2a')], ['s', [.09], [.2, .09, .1], hex('#3a5a7a')], ['b', [.3, .08, .08], [-.2, .05, .2], hex('#8a7a3a'), [0, .8, 0]]] })
};
