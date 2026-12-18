// Writes a contact sheet PNG of every procedural material (albedo on top, normal map below) so you can look at them without launching the game.
// Usage: node tools/preview-textures.mjs [outFile=docs/texture-preview.png] [cell=192] [sourceSize=512]
import fs from 'fs'; import zlib from 'zlib'; import path from 'path'; import { fileURLToPath } from 'url';
import { KINDS, generate } from '../src/world/ProcTex.js';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2] || path.join(root, 'docs', 'texture-preview.png'), cell = +process.argv[3] || 192, src = +process.argv[4] || 512;
const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = b => { let c = 0xFFFFFFFF; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
export function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h); for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1); }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const cols = 6, rows = Math.ceil(KINDS.length / cols) * 2, W = cols * cell, Hh = rows * cell, sheet = new Uint8ClampedArray(W * Hh * 4);
let t0 = performance.now();
KINDS.forEach((k, idx) => {
  const t = performance.now(), tex = generate(k, { size: src, seed: 7 }); console.log(k.padEnd(9), Math.round(performance.now() - t), 'ms');
  const gx = (idx % cols) * cell, gy = Math.floor(idx / cols) * 2 * cell;
  for (const [layer, data] of [[0, tex.albedo], [1, tex.normal]]) for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) {
    const sx = Math.floor(x / cell * src), sy = Math.floor(y / cell * src), s = (sy * src + sx) * 4, d = ((gy + layer * cell + y) * W + gx + x) * 4;
    sheet[d] = data[s]; sheet[d + 1] = data[s + 1]; sheet[d + 2] = data[s + 2]; sheet[d + 3] = 255;
  }
});
console.log('total', Math.round(performance.now() - t0), 'ms for', KINDS.length, 'kinds at', src, 'px');
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, png(W, Hh, sheet)); console.log('wrote', out);