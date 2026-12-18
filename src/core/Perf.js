// Rolling performance statistics for the in-game readout (F3 or Settings > Show performance stats).
// Pure (no DOM / three.js) so it can be unit-tested. Frame time = the real interval between frames; cpu = time spent inside frame().
export class PerfStats {
  constructor(size = 240) { this.size = size; this.dts = []; this.cpus = []; }
  record(dtSeconds, cpuMs) {
    if (!(dtSeconds > 0) || dtSeconds > 1) return;   // ignore the first frame, tab switches and long hitches that are not rendering cost
    this.dts.push(dtSeconds * 1000); this.cpus.push(cpuMs);
    if (this.dts.length > this.size) { this.dts.shift(); this.cpus.shift(); }
  }
  reset() { this.dts = []; this.cpus = []; }
  snapshot() {
    const n = this.dts.length; if (!n) return null;
    const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
    const sorted = [...this.dts].sort((a, b) => b - a);   // slowest first
    const worst = sorted.slice(0, Math.max(1, Math.ceil(n * 0.01)));   // slowest 1% of frames
    const ms = avg(this.dts);
    return { frames: n, fps: 1000 / ms, ms, cpuMs: avg(this.cpus), low1Fps: 1000 / avg(worst), maxMs: sorted[0] };
  }
}
export function formatPerf(s, info, gfx) {
  if (!s) return 'measuring...';
  const i = info || {};
  return `${s.fps.toFixed(0)} fps  ${s.ms.toFixed(1)} ms  (1% low ${s.low1Fps.toFixed(0)} fps, worst ${s.maxMs.toFixed(0)} ms)\n` +
    `cpu ${s.cpuMs.toFixed(1)} ms/frame   calls ${i.calls ?? '-'}   tris ${i.triangles != null ? (i.triangles / 1000).toFixed(0) + 'k' : '-'}   geo ${i.geometries ?? '-'}   tex ${i.textures ?? '-'}\n` +
    `preset ${gfx || '-'}   [F3] hide`;
}