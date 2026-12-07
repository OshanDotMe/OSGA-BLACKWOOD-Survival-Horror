import { HOUSES } from '../world/Houses.js';
import { hasLOS } from './Nav.js';

const lerp = (a, b, t) => a + (b - a) * t;
const ALERT = ['chase', 'investigate', 'search'];

// Paces the hunt. The creature never knows where you are: the director only sends it towards the general area of the player
// when it has been away too long, and ramps its senses and speed up as the story progresses.
export class Director {
  constructor(game) { this.g = game; this._routes = null; this.reset(); }
  reset() { this.t = 0; this.intensity = 0.2; this.spawnIn = null; this.lastEnc = 0; }
  onGate() { if (this.spawnIn === null && !this.g.enemies.length) this.spawnIn = 25; }

  // places worth patrolling: the street, the outside and inside of every enterable house, the generator, the police office
  routes() {
    if (this._routes) return this._routes;
    const R = [[0, -22, 2], [-3, -45, 3], [3, -62, 2], [0, -80, 3], [-2, -92, 3], [10, -7, 2], [-22, -27, 4], [0, -93, 2], [0, -99.5, 3]];
    for (const h of [{ cx: -16, cz: -24, door: 'e' }, ...HOUSES]) {
      const s = h.door === 'e' ? 1 : -1;
      R.push([h.cx + s * ((h.w || 9) / 2 + 2.2), h.cz, 2], [h.cx + s * 1.2, h.cz - 2.5, 3], [h.cx - s * 2.2, h.cz + 2.8, 3]);
    }
    for (const n of (this.g.world && this.g.world.patrolNodes) || []) R.push(n);   // road junctions, places, bridges
    return (this._routes = R);
  }

  spawnPoint() {
    const p = this.g.player.pos, far = this.routes().filter(w => { const d = Math.hypot(w[0] - p.x, w[1] - p.z); return d > 50 && d < 150 && !hasLOS(this.g.world.colliders, w[0], w[1], p.x, p.z); });
    const w = far.length ? far[(Math.random() * far.length) | 0] : [0, -88]; return [w[0], w[1]];
  }

  // next patrol node: often one near the player's area (it is hunting by habit, not by knowing), otherwise anywhere; only reachable nodes
  pick(e) {
    const g = this.g, p = g.player.pos, R = this.routes(), n = R.length, I = this.intensity;
    for (let tries = 0; tries < 6; tries++) {
      let idx;
      if (Math.random() < 0.3 + 0.4 * I) {
        const near = R.map((w, i) => [i, Math.hypot(w[0] - p.x, w[1] - p.z)]).filter(([i, d]) => d < 45 && i !== e.wi).sort(() => Math.random() - 0.5);
        idx = near.length ? near[0][0] : (Math.random() * n) | 0;
      } else idx = (Math.random() * n) | 0;
      if (idx === e.wi) continue;
      if (!g.nav || g.nav.canReach(R[idx][0], R[idx][1])) return idx;
    }
    return (e.wi + 1) % n;
  }

  update(dt) {
    const g = this.g; this.t += dt;
    const f = g.story.flags;
    const target = Math.min(1, (f.gate ? 0.2 : 0) + (f.key ? 0.1 : 0) + (f.fuse ? 0.15 : 0) + (f.power ? 0.25 : 0) + (f.lobby ? 0.15 : 0) + Math.min(0.15, this.t / 1200));
    this.intensity += (target - this.intensity) * Math.min(1, dt * 0.2);
    const I = this.intensity;
    if (this.spawnIn !== null && !g.enemies.length) { this.spawnIn -= dt; if (this.spawnIn <= 0) { this.spawnIn = null; g.spawnStalker(); this.lastEnc = this.t; } }
    const p = g.player.pos;
    for (const e of g.enemies) {
      const c = e.cfg; c.chase = 4.3 + 0.7 * I; c.hear = 0.85 + 0.4 * I; c.searchTime = 9 + 9 * I; c.findChance = 0.45 + 0.35 * I; c.view = 16 + 6 * I; c.dark = 7 + 3 * I;
      if (ALERT.includes(e.state)) { this.lastEnc = this.t; continue; }
      if (this.t - this.lastEnc < lerp(110, 45, I)) continue;
      const d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z);
      if (d > 55 && !hasLOS(g.world.colliders, e.pos.x, e.pos.z, p.x, p.z)) {   // far away and unseen: come back into the player's neighbourhood
        const R = this.routes().map((w, i) => [i, Math.hypot(w[0] - p.x, w[1] - p.z)]).filter(([i, dd]) => dd > 30 && dd < 58 && !hasLOS(g.world.colliders, this.routes()[i][0], this.routes()[i][1], p.x, p.z));
        if (R.length) { const [i] = R[(Math.random() * R.length) | 0], w = this.routes()[i]; e.pos.set(w[0], 0, w[1]); e.path = null; e.wi = i; e.state = 'patrol'; }
        else e.hear(p.x + (Math.random() - 0.5) * 24, p.z + (Math.random() - 0.5) * 24);   // player is beyond the town (e.g. back at the car): just send it their way
      } else e.hear(p.x + (Math.random() - 0.5) * 24, p.z + (Math.random() - 0.5) * 24);   // near, or far but in plain view: it walks over with a vague idea, never the exact spot
      this.lastEnc = this.t - lerp(110, 45, I) * 0.4;
    }
  }
}