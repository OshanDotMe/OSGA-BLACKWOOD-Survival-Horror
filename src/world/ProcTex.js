// Procedural, seeded, seamlessly tiling PBR texture generators (free, offline, no canvas needed, runs in the browser and in Node).
// Every kind returns { size, albedo, normal, rough, metal } as RGBA Uint8ClampedArray (metal is null for non-metals):
//   albedo: sRGB colour, normal: tangent-space OpenGL (+Y up) normal map, rough: roughness in the G channel (grey), metal: metalness in B.
// Tileability comes from wrapping every noise lattice, so edges match; generation is deterministic for a given seed.

export const KINDS = ['asphalt', 'grass', 'forest', 'dirt', 'gravel', 'concrete', 'brick', 'plaster', 'wood', 'metal', 'roof', 'stone'];

const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash2 = (a, b, seed) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(seed | 0, 2246822519)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// tileable value noise on a px x py lattice, returns Float32Array(size*size) in 0..1
export function noise(size, px, py, seed) {
  const r = rng(seed), lat = new Float32Array(px * py); for (let i = 0; i < lat.length; i++) lat[i] = r();
  const out = new Float32Array(size * size), sx = px / size, sy = py / size;
  for (let y = 0; y < size; y++) {
    const fy = y * sy, y0 = Math.floor(fy), ty = fy - y0, wy = ty * ty * (3 - 2 * ty), ra = (y0 % py) * px, rb = ((y0 + 1) % py) * px;
    for (let x = 0; x < size; x++) {
      const fx = x * sx, x0 = Math.floor(fx), tx = fx - x0, wx = tx * tx * (3 - 2 * tx), xa = x0 % px, xb = (x0 + 1) % px;
      const top = lat[ra + xa] + (lat[ra + xb] - lat[ra + xa]) * wx, bot = lat[rb + xa] + (lat[rb + xb] - lat[rb + xa]) * wx;
      out[y * size + x] = top + (bot - top) * wy;
    }
  }
  return out;
}
// fractal noise: octave k has period base*2^k, so it still tiles. sx/sy stretch the lattice (streaks)
export function fbm(size, base, octaves, seed, gain = 0.5, sx = 1, sy = 1) {
  const out = new Float32Array(size * size); let amp = 1, tot = 0;
  for (let o = 0; o < octaves; o++) {
    const n = noise(size, Math.max(1, Math.round(base * sx * (1 << o))), Math.max(1, Math.round(base * sy * (1 << o))), seed + o * 101);
    for (let i = 0; i < out.length; i++) out[i] += n[i] * amp; tot += amp; amp *= gain;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot; return out;
}
// tileable Voronoi: f1/f2 distances in cell units, id = random 0..1 of the nearest cell
export function voronoi(size, cells, seed, wx = null, wy = null, amt = 0) {   // wx/wy: optional warp fields (0..1) displacing the lookup by up to `amt` cells so cracks meander
  const r = rng(seed), jx = new Float32Array(cells * cells), jy = new Float32Array(cells * cells), jid = new Float32Array(cells * cells);
  for (let i = 0; i < jx.length; i++) { jx[i] = 0.15 + 0.7 * r(); jy[i] = 0.15 + 0.7 * r(); jid[i] = r(); }
  const f1 = new Float32Array(size * size), f2 = new Float32Array(size * size), id = new Float32Array(size * size), k = cells / size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const wi0 = y * size + x, u = x * k + (wx ? (wx[wi0] - 0.5) * 2 * amt : 0), v = y * k + (wy ? (wy[wi0] - 0.5) * 2 * amt : 0), cx = Math.floor(u), cy = Math.floor(v); let d1 = 9, d2 = 9, best = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const gx = cx + dx, gy = cy + dy, wi = (((gy % cells) + cells) % cells) * cells + (((gx % cells) + cells) % cells);
      const ex = gx + jx[wi] - u, ey = gy + jy[wi] - v, d = ex * ex + ey * ey;
      if (d < d1) { d2 = d1; d1 = d; best = wi; } else if (d < d2) d2 = d;
    }
    const i = y * size + x; f1[i] = Math.sqrt(d1); f2[i] = Math.sqrt(d2); id[i] = jid[best];
  }
  return { f1, f2, id };
}
// height -> tangent-space normal (wraps at the edges so the normal map tiles too)
export function heightToNormal(h, size, strength) {
  const out = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ym = ((y - 1 + size) % size) * size, yp = ((y + 1) % size) * size, yc = y * size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size, xp = (x + 1) % size;
      const dx = (h[yc + xp] - h[yc + xm]) * strength, dy = (h[yp + x] - h[ym + x]) * strength;
      const l = 1 / Math.sqrt(dx * dx + dy * dy + 1), i = (yc + x) * 4;
      out[i] = (-dx * l * 0.5 + 0.5) * 255; out[i + 1] = (-dy * l * 0.5 + 0.5) * 255; out[i + 2] = (l * 0.5 + 0.5) * 255; out[i + 3] = 255;
    }
  }
  return out;
}

function pack(size, R, G, B, rough, height, normalStrength, metal = null) {
  const n = size * size, albedo = new Uint8ClampedArray(n * 4), r = new Uint8ClampedArray(n * 4);
  let m = null; if (metal) { m = new Uint8ClampedArray(n * 4); }
  for (let i = 0; i < n; i++) {
    const j = i * 4; albedo[j] = R[i] * 255; albedo[j + 1] = G[i] * 255; albedo[j + 2] = B[i] * 255; albedo[j + 3] = 255;
    const q = clamp01(rough[i]) * 255; r[j] = q; r[j + 1] = q; r[j + 2] = q; r[j + 3] = 255;
    if (m) { const v = clamp01(metal[i]) * 255; m[j] = v; m[j + 1] = v; m[j + 2] = v; m[j + 3] = 255; }
  }
  return { size, albedo, normal: heightToNormal(height, size, normalStrength), rough: r, metal: m };
}
const arrs = n => [new Float32Array(n), new Float32Array(n), new Float32Array(n), new Float32Array(n), new Float32Array(n)];   // R,G,B,rough,height

const GEN = {
  // ---- road surface: dark aggregate, tar patches, pale flecks, a network of cracks
  asphalt(size, s) {
    const n = size * size, [R, G, B, Ro, H] = arrs(n);
    const low = fbm(size, 4, 5, s + 1), patch = fbm(size, 3, 4, s + 2), fine = noise(size, 170, 170, s + 3), grain = noise(size, 64, 64, s + 4), warp = fbm(size, 8, 3, s + 6), wx = fbm(size, 6, 4, s + 7), wy = fbm(size, 6, 4, s + 8), v = voronoi(size, 4, s + 5, wx, wy, 0.7);
    for (let i = 0; i < n; i++) {
      const tar = sstep(0.55, 0.72, patch[i]), fleck = sstep(0.8, 0.96, fine[i]);
      let b = 0.22 + 0.07 * (low[i] - 0.5) - 0.04 * tar + 0.15 * fleck + 0.06 * (grain[i] - 0.5);
      const edge = v.f2[i] - v.f1[i], w = 0.028 + (warp[i] - 0.5) * 0.04, crack = v.id[i] > 0.62 ? 1 - sstep(w * 0.4, w, edge) : 0;
      b *= 1 - 0.65 * crack;
      R[i] = b * 0.98; G[i] = b; B[i] = b * 1.04;
      Ro[i] = 0.9 - 0.22 * tar - 0.06 * fleck + 0.07 * crack;
      H[i] = 0.5 + 0.1 * (fine[i] - 0.5) + 0.09 * fleck + 0.08 * (low[i] - 0.5) - 0.4 * crack;
    }
    return pack(size, R, G, B, Ro, H, 5);
  },
  // ---- overgrown ground: dead grass, green, moss and bare earth patches with blade streaks
  grass(size, s) {
    const n = size * size, [R, G, B, Ro, H] = arrs(n);
    const a = fbm(size, 5, 5, s + 1), b = fbm(size, 9, 4, s + 2), blade = noise(size, 230, 36, s + 3), blade2 = noise(size, 120, 20, s + 4), fine = noise(size, 140, 140, s + 5), tuft = fbm(size, 24, 3, s + 6);
    for (let i = 0; i < n; i++) {
      const earth = sstep(0.68, 0.82, a[i]), green = sstep(0.42, 0.62, b[i]), moss = sstep(0.6, 0.74, b[i] * 0.55 + a[i] * 0.45);
      let r = mix(0.25, 0.17, green), g = mix(0.24, 0.23, green), bl = mix(0.13, 0.10, green);
      r = mix(r, 0.14, moss * 0.4); g = mix(g, 0.20, moss * 0.4); bl = mix(bl, 0.10, moss * 0.4);
      r = mix(r, 0.17, earth * 0.8); g = mix(g, 0.135, earth * 0.8); bl = mix(bl, 0.09, earth * 0.8);
      const k = 0.7 + 0.55 * blade[i] * 0.55 + 0.3 * blade2[i] * 0.45 + 0.25 * (tuft[i] - 0.5) + 0.12 * (fine[i] - 0.5);
      R[i] = r * k; G[i] = g * k; B[i] = bl * k; Ro[i] = 0.93 - 0.05 * earth;
      H[i] = 0.4 + 0.3 * blade[i] + 0.15 * blade2[i] + 0.2 * tuft[i] - 0.12 * earth;
    }
    return pack(size, R, G, B, Ro, H, 4);
  },
  // ---- forest floor: leaf litter cells, dark soil, sticks, moss
  forest(size, s) {
    const n = size * size, [R, G, B, Ro, H] = arrs(n);
    const wx = fbm(size, 10, 4, s + 7), wy = fbm(size, 10, 4, s + 8), v = voronoi(size, 13, s + 1, wx, wy, 0.55), v2 = voronoi(size, 28, s + 2, wy, wx, 0.5), a = fbm(size, 4, 4, s + 3), fine = noise(size, 150, 150, s + 4), stick = noise(size, 14, 160, s + 5), stick2 = noise(size, 150, 12, s + 6);
    const pal = [[0.30, 0.17, 0.07], [0.22, 0.14, 0.06], [0.19, 0.16, 0.08], [0.26, 0.20, 0.09], [0.15, 0.12, 0.07]];
    for (let i = 0; i < n; i++) {
      const c = pal[Math.floor(v.id[i] * 4.999)], leaf = 1 - sstep(0.32, 0.5, v.f1[i]), leaf2 = 1 - sstep(0.3, 0.46, v2.f1[i]);
      const soil = 0.55 + 0.3 * a[i]; let r = mix(0.11 * soil, c[0], leaf * 0.7), g = mix(0.085 * soil, c[1], leaf * 0.7), b = mix(0.055 * soil, c[2], leaf * 0.7);
      r = mix(r, v2.id[i] * 0.2 + 0.15, leaf2 * 0.25); g = mix(g, 0.1 + v2.id[i] * 0.1, leaf2 * 0.2);
      const st = sstep(0.8, 0.92, stick[i]) + sstep(0.82, 0.93, stick2[i]); r = mix(r, 0.18, Math.min(1, st) * 0.7); g = mix(g, 0.12, Math.min(1, st) * 0.7); b = mix(b, 0.07, Math.min(1, st) * 0.7);
      const moss = sstep(0.62, 0.8, a[i]); r = mix(r, 0.10, moss * 0.5); g = mix(g, 0.18, moss * 0.5); b = mix(b, 0.07, moss * 0.5);
      const k = 0.85 + 0.3 * (fine[i] - 0.5);
      R[i] = r * k; G[i] = g * k; B[i] = b * k; Ro[i] = 0.95 - 0.1 * moss;
      H[i] = 0.3 + 0.35 * leaf + 0.15 * leaf2 + 0.2 * Math.min(1, st) + 0.1 * (fine[i] - 0.5);
    }
    return pack(size, R, G, B, Ro, H, 5);
  },
  // ---- mud / bare earth: wet dark patches, pebbles, tyre-rut-like ripples
  dirt(size, s) {
    const n = size * size, [R, G, B, Ro, H] = arrs(n);
    const a = fbm(size, 3, 5, s + 1), wet = fbm(size, 4, 4, s + 2), v = voronoi(size, 22, s + 3), fine = noise(size, 160, 160, s + 4), rip = noise(size, 3, 24, s + 5);
    for (let i = 0; i < n; i++) {
      const w = sstep(0.5, 0.68, wet[i]), peb = 1 - sstep(0.16, 0.3, v.f1[i]);
      let r = mix(0.24, 0.13, w) * (0.8 + 0.4 * a[i]), g = mix(0.18, 0.1, w) * (0.8 + 0.4 * a[i]), b = mix(0.12, 0.07, w) * (0.8 + 0.4 * a[i]);
      const pg = 0.22 + 0.18 * v.id[i]; r = mix(r, pg, peb * 0.55 * (1 - w * 0.6)); g = mix(g, pg * 0.95, peb * 0.55 * (1 - w * 0.6)); b = mix(b, pg * 0.85, peb * 0.55 * (1 - w * 0.6));
      const k = 0.88 + 0.24 * (fine[i] - 0.5); R[i] = r * k; G[i] = g * k; B[i] = b * k;
      Ro[i] = mix(0.92, 0.42, w) - 0.1 * peb; H[i] = 0.35 + 0.3 * peb + 0.12 * rip[i] + 0.1 * a[i] - 0.1 * w;
    }
    return pack(size, R, G, B, Ro, H, 5);
  },
  // ---- gravel (lanes): dense small stones
  gravel(size, s) {
    const n = size * size, [R, G, B, Ro, H] = arrs(n);
    const v = voronoi(size, 36, s + 1), v2 = voronoi(size, 60, s + 2), a = fbm(size, 4, 4, s + 3), fine = noise(size, 170, 170, s + 4);
    for (let i = 0; i < n; i++) {
      const st = 1 - sstep(0.22, 0.42, v.f1[i]), st2 = 1 - sstep(0.2, 0.4, v2.f1[i]);
      const g = 0.20 + 0.3 * v.id[i] * st + 0.2 * v2.id[i] * st2 * (1 - st), dust = 0.55 + 0.4 * a[i], k = (0.8 + 0.3 * (fine[i] - 0.5)) * dust;
      R[i] = (g + 0.02) * k; G[i] = (g + 0.005) * k; B[i] = (g - 0.02) * k; Ro[i] = 0.92;
      H[i] = 0.25 + 0.45 * st * (1 - v.f1[i]) + 0.3 * st2 * (1 - v2.f1[i]) + 0.05 * a[i];
    }
    return pack(size, R, G, B, Ro, H, 6);
  },
  // ---- concrete: pitted, stained with rain streaks, hairline cracks, formwork seam
  concrete(size, s) {
    const n = size * size, [R, G, B, Ro, H] = arrs(n);
    const low = fbm(size, 3, 5, s + 1), fine = noise(size, 180, 180, s + 2), streak = fbm(size, 5, 4, s + 3, 0.5, 1, 0.12), warp = fbm(size, 7, 3, s + 5), pit = noise(size, 90, 90, s + 6), wx = fbm(size, 5, 4, s + 7), wy = fbm(size, 5, 4, s + 8), v = voronoi(size, 3, s + 4, wx, wy, 0.8);
    for (let i = 0; i < n; i++) {
      const y = (i / size | 0) / size, seam = 1 - sstep(0.0, 0.006, Math.abs(((y * 2) % 1) - 0.5) - 0.494);
      const stain = sstep(0.45, 0.72, streak[i]), p = sstep(0.86, 0.95, pit[i]);
      const edge = v.f2[i] - v.f1[i], w = 0.035 + (warp[i] - 0.5) * 0.05, crack = v.id[i] > 0.7 ? 1 - sstep(w * 0.35, w, edge) : 0;
      let b = 0.47 + 0.1 * (low[i] - 0.5) + 0.05 * (fine[i] - 0.5) - 0.13 * stain - 0.17 * p - 0.25 * crack - 0.1 * seam;
      R[i] = b * 1.0; G[i] = b * 0.99; B[i] = b * 0.96; Ro[i] = 0.88 + 0.06 * p; H[i] = 0.5 + 0.08 * (fine[i] - 0.5) - 0.3 * p - 0.35 * crack - 0.15 * seam;
    }
    return pack(size, R, G, B, Ro, H, 4);
  },
  // ---- brick: running bond, colour variation per brick, mortar, soot and moisture staining
  brick(size, s) {
    const n = size * size, [R, G, B, Ro, H] = arrs(n), cols = 4, rows = 12;
    const dirt = fbm(size, 4, 5, s + 1), streak = fbm(size, 8, 3, s + 2, 0.5, 1, 0.15), fine = noise(size, 200, 200, s + 3), pitN = noise(size, 120, 120, s + 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x, row = Math.floor(y / size * rows), u = x / size * cols + (row & 1 ? 0.5 : 0), col = Math.floor(u), fx = u - col, fy = y / size * rows - row;
      const dx = Math.min(fx, 1 - fx) * 3.0, dy = Math.min(fy, 1 - fy), ed = Math.min(dx, dy), brickMask = sstep(0.045, 0.085, ed);
      const idv = hash2(((col % cols) + cols) % cols, row, s), tone = 0.78 + 0.45 * idv, soot = sstep(0.4, 0.8, streak[i]), d = 0.72 + 0.4 * dirt[i];
      const br = [0.40, 0.17, 0.11], mo = [0.36, 0.35, 0.31], gr = 0.9 + 0.2 * (fine[i] - 0.5);
      R[i] = mix(mo[0] * d, br[0] * tone * d * (1 - 0.35 * soot), brickMask) * gr; G[i] = mix(mo[1] * d, br[1] * tone * d * (1 - 0.35 * soot), brickMask) * gr; B[i] = mix(mo[2] * d, br[2] * tone * d * (1 - 0.3 * soot), brickMask) * gr;
      Ro[i] = mix(0.97, 0.88, brickMask) - 0.05 * pitN[i]; H[i] = mix(0.18, 0.62, brickMask) + 0.08 * (fine[i] - 0.5) + 0.06 * (idv - 0.5) * brickMask - 0.06 * sstep(0.85, 0.95, pitN[i]);
    }
    return pack(size, R, G, B, Ro, H, 5);
  },
  // ---- painted plaster: mottled paint, peeling patches down to bare plaster, rain streaks, hairline cracks
  plaster(size, s) {
    const n = size * size, [R, G, B, Ro, H] = arrs(n);
    const low = fbm(size, 3, 5, s + 1), peelN = fbm(size, 7, 5, s + 2), streak = fbm(size, 7, 4, s + 3, 0.5, 1, 0.1), fine = noise(size, 200, 200, s + 4), warp = fbm(size, 9, 3, s + 6), wx = fbm(size, 6, 4, s + 7), wy = fbm(size, 6, 4, s + 8), v = voronoi(size, 4, s + 5, wx, wy, 0.8);
    for (let i = 0; i < n; i++) {
      const peel = sstep(0.725, 0.745, peelN[i]), rim = sstep(0.70, 0.725, peelN[i]) * (1 - peel), st = sstep(0.5, 0.8, streak[i]);
      const edge = v.f2[i] - v.f1[i], w = 0.03 + (warp[i] - 0.5) * 0.04, crack = v.id[i] > 0.72 ? 1 - sstep(w * 0.3, w, edge) : 0;
      let b = 0.74 + 0.16 * (low[i] - 0.5) + 0.06 * (fine[i] - 0.5) - 0.16 * st - 0.28 * crack;
      const under = 0.6 + 0.1 * (low[i] - 0.5);   // bare plaster / old paint beneath (close to the paint, so patches read as wear, not as spots)
      const L = mix(b, under, peel) * (1 - 0.18 * rim);
      R[i] = L * mix(1.0, 0.95, peel); G[i] = L * mix(0.99, 0.9, peel); B[i] = L * mix(0.95, 0.82, peel);
      Ro[i] = mix(0.78, 0.96, peel) + 0.08 * (fine[i] - 0.5); H[i] = 0.55 - 0.28 * peel + 0.07 * (fine[i] - 0.5) + 0.04 * rim - 0.3 * crack;
    }
    return pack(size, R, G, B, Ro, H, 4);
  },
  // ---- weathered planks: vertical boards, grain, gaps, knots, silvered patches
  wood(size, s) {
    const n = size * size, [R, G, B, Ro, H] = arrs(n), boards = 4, r = rng(s + 9), knots = [];
    for (let k = 0; k < 7; k++) knots.push([r(), r(), 0.012 + 0.018 * r()]);
    const grain = noise(size, 110, 5, s + 1), grain2 = noise(size, 40, 3, s + 2), warp = fbm(size, 3, 4, s + 3), silver = fbm(size, 4, 5, s + 4), fine = noise(size, 200, 40, s + 5);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x, u = x / size * boards, b = Math.floor(u), fx = u - b, tone = 0.75 + 0.4 * hash2(b, 3, s), gap = 1 - sstep(0.012, 0.04, Math.min(fx, 1 - fx));
      let knot = 0; for (const k of knots) { let dx = Math.abs(x / size - k[0]); dx = Math.min(dx, 1 - dx); let dy = Math.abs(y / size - k[1]); dy = Math.min(dy, 1 - dy); const d = Math.hypot(dx * 1.0, dy * 1.6) / k[2]; if (d < 2.2) knot = Math.max(knot, (0.5 + 0.5 * Math.cos(d * 9)) * (1 - d / 2.2)); }
      const g = 0.55 * grain[i] + 0.45 * grain2[i], sv = sstep(0.45, 0.7, silver[i]);
      let L = (0.3 + 0.13 * (g - 0.5) + 0.05 * (warp[i] - 0.5)) * tone - 0.07 * knot;
      R[i] = mix(L * 1.18, 0.4, sv * 0.5) * (1 - 0.8 * gap); G[i] = mix(L * 0.95, 0.38, sv * 0.5) * (1 - 0.8 * gap); B[i] = mix(L * 0.72, 0.34, sv * 0.5) * (1 - 0.8 * gap);
      Ro[i] = 0.86 - 0.05 * sv + 0.05 * (fine[i] - 0.5); H[i] = 0.55 + 0.25 * (g - 0.5) + 0.1 * (fine[i] - 0.5) - 0.5 * gap - 0.1 * knot;
    }
    return pack(size, R, G, B, Ro, H, 4);
  },
  // ---- rusted steel: bluish metal worn through to orange rust, scratches, pits (patchy metalness)
  metal(size, s) {
    const n = size * size, [R, G, B, Ro, H] = arrs(n), Mt = new Float32Array(n);
    const a = fbm(size, 3, 6, s + 1), b = fbm(size, 7, 4, s + 2), fine = noise(size, 180, 180, s + 3), scr = noise(size, 3, 420, s + 4), scr2 = noise(size, 420, 3, s + 5);
    for (let i = 0; i < n; i++) {
      const rust = sstep(0.46, 0.66, a[i] * 0.75 + b[i] * 0.25), deep = sstep(0.62, 0.8, a[i]), pit = sstep(0.86, 0.95, fine[i]);
      const sc = Math.max(sstep(0.93, 0.985, scr[i]), sstep(0.95, 0.99, scr2[i])) * 0.8, m0 = 0.3 + 0.08 * (b[i] - 0.5) + 0.12 * sc;
      const rr = mix(0.36, 0.2, deep) * (0.8 + 0.4 * b[i]), rg = mix(0.16, 0.08, deep) * (0.8 + 0.4 * b[i]), rb = mix(0.06, 0.04, deep);
      R[i] = mix(m0 * 0.95, rr, rust); G[i] = mix(m0 * 1.0, rg, rust); B[i] = mix(m0 * 1.08, rb, rust);
      Mt[i] = 1 - rust * 0.92; Ro[i] = mix(0.4 + 0.15 * (fine[i] - 0.5), 0.88, rust); H[i] = 0.5 + 0.15 * (fine[i] - 0.5) + 0.2 * rust * (b[i] - 0.5) - 0.3 * pit * rust - 0.1 * sc;
    }
    return pack(size, R, G, B, Ro, H, 4, Mt);
  },
  // ---- roof shingles: staggered rows, per-shingle tone, shadowed lower edges, moss
  roof(size, s) {
    const n = size * size, [R, G, B, Ro, H] = arrs(n), rows = 10, cols = 6;
    const moss = fbm(size, 4, 5, s + 1), fine = noise(size, 190, 190, s + 2), dirt = fbm(size, 3, 4, s + 3);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x, row = Math.floor(y / size * rows), u = x / size * cols + (row & 1 ? 0.5 : 0), col = Math.floor(u), fx = u - col, fy = y / size * rows - row;
      const idv = hash2(((col % cols) + cols) % cols, row, s), gap = 1 - sstep(0.02, 0.06, Math.min(fx, 1 - fx)), under = sstep(0.82, 1.0, fy), lit = sstep(0.0, 0.5, fy);
      const m = sstep(0.55, 0.75, moss[i] * (0.6 + 0.6 * fy)), tone = 0.7 + 0.5 * idv, d = 0.75 + 0.4 * dirt[i];
      let L = 0.19 * tone * d * (0.8 + 0.3 * lit) * (1 - 0.55 * under) * (1 - 0.8 * gap);
      R[i] = mix(L * 1.05, 0.10, m * 0.55 * (1 - gap)); G[i] = mix(L * 1.0, 0.17, m * 0.55 * (1 - gap)); B[i] = mix(L * 0.95, 0.07, m * 0.55 * (1 - gap));
      R[i] *= 0.9 + 0.2 * (fine[i] - 0.5); G[i] *= 0.9 + 0.2 * (fine[i] - 0.5); B[i] *= 0.9 + 0.2 * (fine[i] - 0.5);
      Ro[i] = 0.93; H[i] = 0.35 + 0.4 * fy * (1 - gap) - 0.3 * gap - 0.2 * under + 0.06 * (fine[i] - 0.5) + 0.05 * (idv - 0.5);
    }
    return pack(size, R, G, B, Ro, H, 6);
  },
  // ---- rubble stone wall: domed stones, dark mortar, moss in the low spots
  stone(size, s) {
    const n = size * size, [R, G, B, Ro, H] = arrs(n);
    const v = voronoi(size, 6, s + 1), a = fbm(size, 4, 5, s + 2), fine = noise(size, 170, 170, s + 3), moss = fbm(size, 5, 4, s + 4);
    for (let i = 0; i < n; i++) {
      const edge = v.f2[i] - v.f1[i], mortar = 1 - sstep(0.06, 0.2, edge), dome = 1 - sstep(0.0, 0.62, v.f1[i]);
      const tone = 0.7 + 0.55 * v.id[i], g = (0.34 + 0.12 * (a[i] - 0.5)) * tone * (0.85 + 0.3 * (fine[i] - 0.5)), mo = sstep(0.58, 0.78, moss[i]) * (0.4 + 0.6 * mortar);
      let r = mix(g * 1.04, 0.15, mortar * 0.8), gg = mix(g, 0.14, mortar * 0.8), b = mix(g * 0.94, 0.12, mortar * 0.8);
      r = mix(r, 0.10, mo * 0.5); gg = mix(gg, 0.2, mo * 0.5); b = mix(b, 0.08, mo * 0.5);
      R[i] = r; G[i] = gg; B[i] = b; Ro[i] = mix(0.86, 0.97, mortar); H[i] = 0.2 + 0.55 * dome * (1 - mortar) + 0.1 * (fine[i] - 0.5) + 0.05 * (a[i] - 0.5);
    }
    return pack(size, R, G, B, Ro, H, 7);
  },
};

export function generate(kind, { size = 512, seed = 1 } = {}) {
  if (!GEN[kind]) throw new Error('unknown procedural texture kind: ' + kind);
  return GEN[kind](size, seed * 1000 + KINDS.indexOf(kind) * 37 + 11);
}
// how far apart opposite edges are compared with neighbouring pixels (about 1 = seamless, much more = visible seam)
export function seamRatio(rgba, size) {
  let edge = 0, inner = 0, cnt = 0;
  for (let k = 0; k < size; k++) for (let c = 0; c < 3; c++) {
    edge += Math.abs(rgba[(k * size) * 4 + c] - rgba[(k * size + size - 1) * 4 + c]) + Math.abs(rgba[k * 4 + c] - rgba[((size - 1) * size + k) * 4 + c]);
    inner += Math.abs(rgba[(k * size + size / 2) * 4 + c] - rgba[(k * size + size / 2 - 1) * 4 + c]) + Math.abs(rgba[(size / 2 * size + k) * 4 + c] - rgba[((size / 2 - 1) * size + k) * 4 + c]); cnt++;
  }
  return (edge / cnt) / Math.max(1e-6, inner / cnt);
}