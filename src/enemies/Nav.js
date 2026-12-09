// 2D (xz) line-of-sight helpers against the world's axis-aligned colliders.
function segHitsAABB(x0, z0, x1, z1, c) {
  let t0 = 0, t1 = 1;
  const dx = x1 - x0, dz = z1 - z0;
  const axes = [[x0, dx, c.minX, c.maxX], [z0, dz, c.minZ, c.maxZ]];
  for (const [p, q, mn, mx] of axes) {
    if (Math.abs(q) < 1e-9) { if (p < mn || p > mx) return false; }
    else {
      let a = (mn - p) / q, b = (mx - p) / q;
      if (a > b) { const t = a; a = b; b = t; }
      t0 = Math.max(t0, a); t1 = Math.min(t1, b);
      if (t0 > t1) return false;
    }
  }
  return true;
}

// Only tall colliders (walls, trees, closed doors) block sight; furniture and open doors do not.
export function hasLOS(colliders, ax, az, bx, bz) {
  const minX = Math.min(ax, bx), maxX = Math.max(ax, bx), minZ = Math.min(az, bz), maxZ = Math.max(az, bz);
  for (const c of colliders) {
    if (c.h < 1.8 || c.y0 > 1) continue;
    if (minX > c.maxX || maxX < c.minX || minZ > c.maxZ || maxZ < c.minZ) continue;
    if (segHitsAABB(ax, az, bx, bz, c)) return false;
  }
  return true;
}

// Push a circle out of every blocking collider (same rule the player uses).
export function pushOut(pos, r, colliders, minH = 0.5) {
  for (const c of colliders) {
    if (c.h < minH || c.y0 > 1) continue;   // upper-floor colliders do not exist for a creature on the ground floor
    const nx = Math.max(c.minX, Math.min(pos.x, c.maxX));
    const nz = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
    const dx = pos.x - nx, dz = pos.z - nz, d2 = dx * dx + dz * dz;
    if (d2 < r * r) {
      if (d2 > 1e-8) { const d = Math.sqrt(d2), push = r - d; pos.x += dx / d * push; pos.z += dz / d * push; }
      else {
        const l = pos.x - c.minX, rr = c.maxX - pos.x, t = pos.z - c.minZ, b = c.maxZ - pos.z, m = Math.min(l, rr, t, b);
        if (m === l) pos.x = c.minX - r; else if (m === rr) pos.x = c.maxX + r;
        else if (m === t) pos.z = c.minZ - r; else pos.z = c.maxZ + r;
      }
    }
  }
}

// Walkable grid over the town (0.25 m cells, colliders inflated by the creature's radius) with A* that routes through
// doorways. Doors are not part of the static grid: setRectBlocked() closes the doorway cells of doors the creature cannot open.
export class NavGrid {
  constructor(colliders, o = {}) {
    const { x0 = -34, x1 = 34, z0 = -114, z1 = 14, cell = 0.25, radius = 0.36, skip = new Set() } = o;
    this.x0 = x0; this.z0 = z0; this.cell = cell; this.nx = Math.ceil((x1 - x0) / cell); this.nz = Math.ceil((z1 - z0) / cell);
    const n = this.nx * this.nz;
    this.blocked = new Uint8Array(n); this.dyn = new Uint8Array(n);
    this.g = new Float32Array(n); this.came = new Int32Array(n); this.stamp = new Int32Array(n); this.closed = new Int32Array(n); this.gen = 0;
    for (const c of colliders) { if (c.h >= 0.5 && !(c.y0 > 1) && !skip.has(c)) this.cells(c, radius, i => { this.blocked[i] = 1; }); }
    this.main = new Uint8Array(n); this.dirty = true;
  }
  // the connected walkable region around the road: goals are snapped into it, so unreachable furniture pockets never trap a search
  computeMain(sx = this.seed ? this.seed[0] : 0, sz = this.seed ? this.seed[1] : -12) {
    this.main.fill(0); this.dirty = false;
    const s = this.nearestFree(sx, sz, 2, false); if (!s) return;
    const [ci, cj] = this.cellOf(s[0], s[1]), nz = this.nz, q = new Int32Array(this.main.length); let h = 0, t = 0;
    q[t++] = ci * nz + cj; this.main[ci * nz + cj] = 1;
    while (h < t) {
      const cur = q[h++], i = Math.floor(cur / nz), j = cur % nz;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ni = i + a, nj = j + b; if (this.free(ni, nj) && !this.main[ni * nz + nj]) { this.main[ni * nz + nj] = 1; q[t++] = ni * nz + nj; } }
    }
  }
  cells(c, r, fn) {
    const { x0, z0, cell, nx, nz } = this;
    for (let i = Math.max(0, Math.floor((c.minX - r - x0) / cell)); i <= Math.min(nx - 1, Math.floor((c.maxX + r - x0) / cell)); i++) {
      for (let j = Math.max(0, Math.floor((c.minZ - r - z0) / cell)); j <= Math.min(nz - 1, Math.floor((c.maxZ + r - z0) / cell)); j++) {
        const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell, px = Math.max(c.minX, Math.min(x, c.maxX)), pz = Math.max(c.minZ, Math.min(z, c.maxZ));
        if ((x - px) ** 2 + (z - pz) ** 2 < r * r) fn(i * nz + j);
      }
    }
  }
  setRectBlocked(c, on) { this.cells(c, 0.3, i => { this.dyn[i] = Math.max(0, this.dyn[i] + (on ? 1 : -1)); }); this.dirty = true; }
  free(i, j) { return i >= 0 && j >= 0 && i < this.nx && j < this.nz && !this.blocked[i * this.nz + j] && !this.dyn[i * this.nz + j]; }
  cellOf(x, z) { return [Math.floor((x - this.x0) / this.cell), Math.floor((z - this.z0) / this.cell)]; }
  center(i, j) { return [this.x0 + (i + 0.5) * this.cell, this.z0 + (j + 0.5) * this.cell]; }
  nearestFree(x, z, maxR = 3, inMain = false) {
    if (inMain && this.dirty) this.computeMain();   // the reachable region is computed lazily; snapping into it needs it
    const [ci, cj] = this.cellOf(x, z), R = Math.ceil(maxR / this.cell); let best = null, bd = 1e9;
    const ok = (i, j) => this.free(i, j) && (!inMain || this.main[i * this.nz + j]);
    if (ok(ci, cj)) return this.center(ci, cj);
    for (let k = 1; k <= R && !best; k++) for (let a = -k; a <= k; a++) for (let b = -k; b <= k; b++) {
      if (Math.max(Math.abs(a), Math.abs(b)) !== k || !ok(ci + a, cj + b)) continue;
      const d = a * a + b * b; if (d < bd) { bd = d; best = [ci + a, cj + b]; }
    }
    return best ? this.center(best[0], best[1]) : null;
  }
  // can a creature standing in the open street walk to here? (instant: uses the flood-filled region)
  canReach(x, z) { if (this.dirty) this.computeMain(); return !!this.nearestFree(x, z, 3, true); }
  randomFree(x, z, r) {
    for (let t = 0; t < 24; t++) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r, p = this.nearestFree(x + Math.cos(a) * d, z + Math.sin(a) * d, 0.5); if (p) return p; }
    return null;
  }
  lineFree(i0, j0, i1, j1) {
    const n = Math.max(Math.abs(i1 - i0), Math.abs(j1 - j0)) * 2 || 1;
    for (let k = 0; k <= n; k++) if (!this.free(Math.round(i0 + (i1 - i0) * k / n), Math.round(j0 + (j1 - j0) * k / n))) return false;
    return true;
  }
  // returns [[x,z], ...] or null
  findPath(sx, sz, tx, tz) {
    if (this.dirty) this.computeMain();
    const s = this.nearestFree(sx, sz, 1.5), t = this.nearestFree(tx, tz, 3, true) || this.nearestFree(tx, tz, 3); if (!s || !t) return null;
    const inMain = p => { const [i, j] = this.cellOf(p[0], p[1]); return !!this.main[i * this.nz + j]; };
    if (inMain(s) && !inMain(t)) return null;   // goal is walled off from where we are: no search needed
    const [si, sj] = this.cellOf(s[0], s[1]), [ti, tj] = this.cellOf(t[0], t[1]), nz = this.nz, gen = ++this.gen;
    const heapI = [], heapF = [], push = (i, f) => { let k = heapI.length; heapI.push(i); heapF.push(f); while (k > 0) { const p = (k - 1) >> 1; if (heapF[p] <= heapF[k]) break; [heapF[p], heapF[k]] = [heapF[k], heapF[p]]; [heapI[p], heapI[k]] = [heapI[k], heapI[p]]; k = p; } };
    const pop = () => { const top = heapI[0], li = heapI.pop(), lf = heapF.pop(); if (heapI.length) { heapI[0] = li; heapF[0] = lf; let k = 0; for (;;) { let l = 2 * k + 1, r = l + 1, m = k; if (l < heapI.length && heapF[l] < heapF[m]) m = l; if (r < heapI.length && heapF[r] < heapF[m]) m = r; if (m === k) break; [heapF[m], heapF[k]] = [heapF[k], heapF[m]]; [heapI[m], heapI[k]] = [heapI[k], heapI[m]]; k = m; } } return top; };
    const h = (i, j) => { const dx = Math.abs(i - ti), dz = Math.abs(j - tj); return 1.3 * ((dx + dz) + (1.414 - 2) * Math.min(dx, dz)); };   // weighted: far fewer expansions, slightly longer routes (smoothed afterwards)
    const start = si * nz + sj, goal = ti * nz + tj; this.g[start] = 0; this.stamp[start] = gen; this.came[start] = -1; push(start, h(si, sj));
    const D = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]]; let exp = 0, done = false;
    while (heapI.length && exp++ < 220000) {
      const cur = pop(), ci = Math.floor(cur / nz), cj = cur % nz;
      if (this.closed[cur] === gen) continue; this.closed[cur] = gen;   // each cell is expanded once
      if (cur === goal) { done = true; break; }
      for (const [a, b, w] of D) {
        const ni = ci + a, nj = cj + b; if (!this.free(ni, nj)) continue;
        if (a && b && (!this.free(ci + a, cj) || !this.free(ci, cj + b))) continue;   // no corner cutting
        const k = ni * nz + nj, g = this.g[cur] + w;
        if (this.stamp[k] !== gen || g < this.g[k]) { this.stamp[k] = gen; this.g[k] = g; this.came[k] = cur; push(k, g + h(ni, nj)); }
      }
    }
    if (!done) return null;
    const cells = []; for (let k = goal; k !== -1; k = this.came[k]) cells.push([Math.floor(k / nz), k % nz]);
    cells.reverse();
    const out = []; let a = 0;   // string-pulling: keep only the corners that are really needed
    while (a < cells.length - 1) { let b = cells.length - 1; while (b > a + 1 && !this.lineFree(cells[a][0], cells[a][1], cells[b][0], cells[b][1])) b--; out.push(this.center(cells[b][0], cells[b][1])); a = b; }
    if (!out.length) out.push(this.center(ti, tj));
    return out;
  }
}

// Navigation for the whole world: a coarse 1 m grid for outdoors plus fine 0.25 m "patches" wherever interiors matter
// (the original town block and every enterable building). Paths that start or end in a patch are bridged through the coarse grid.
export class NavSystem {
  constructor(colliders, { skip = new Set(), patches = [], world = { x0: -176, x1: 176, z0: -284, z1: 100 } } = {}) {
    this.coarse = new NavGrid(colliders, { ...world, cell: 1, radius: 0.55, skip }); this.coarse.seed = [0, 60];
    this.patches = patches.map(p => { const grid = new NavGrid(colliders, { x0: p.box[0], x1: p.box[1], z0: p.box[2], z1: p.box[3], skip }); grid.seed = p.seed; return { box: p.box, grid }; });
  }
  patchAt(x, z) { return this.patches.find(p => x >= p.box[0] && x <= p.box[1] && z >= p.box[2] && z <= p.box[3]) || null; }
  gridAt(x, z) { const p = this.patchAt(x, z); return p ? p.grid : this.coarse; }
  nearestFree(x, z, r, inMain) { return this.gridAt(x, z).nearestFree(x, z, r, inMain); }
  randomFree(x, z, r) { return this.gridAt(x, z).randomFree(x, z, r); }
  canReach(x, z) { return this.gridAt(x, z).canReach(x, z); }
  setRectBlocked(c, on) { for (const p of this.patches) if (c.maxX > p.box[0] && c.minX < p.box[1] && c.maxZ > p.box[2] && c.minZ < p.box[3]) p.grid.setRectBlocked(c, on); }
  findPath(sx, sz, tx, tz) {
    const pS = this.patchAt(sx, sz), pG = this.patchAt(tx, tz);
    if (pS && pS === pG) return pS.grid.findPath(sx, sz, tx, tz);
    let a = [sx, sz], b = [tx, tz], head = [], tail = [];
    if (pS) { const c = this.coarse.nearestFree(sx, sz, 10, true); if (!c) return null; head = pS.grid.findPath(sx, sz, c[0], c[1]); if (!head) return null; a = c; }
    if (pG) { const c = this.coarse.nearestFree(tx, tz, 10, true); if (!c) return null; tail = pG.grid.findPath(c[0], c[1], tx, tz); if (!tail) return null; b = c; }
    const mid = this.coarse.findPath(a[0], a[1], b[0], b[1]); if (!mid) return null;
    return [...head, ...mid, ...tail];
  }
}