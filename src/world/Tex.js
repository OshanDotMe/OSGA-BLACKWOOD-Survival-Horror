import * as THREE from 'three';

export function canvasTex(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
export function noiseTex(base, spread, rx, ry, streaks = false) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) {
      const v = Math.floor(Math.random() * spread);
      g.fillStyle = `rgba(${v},${v},${v},0.18)`;
      g.fillRect(Math.random() * w, Math.random() * h, 2, streaks ? 14 : 2);
    }
  }, rx, ry);
}
// '#rrggbb' -> linear [r,g,b] for vertex colours
export const hex = h => new THREE.Color(h).toArray().slice(0, 3);
export function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
