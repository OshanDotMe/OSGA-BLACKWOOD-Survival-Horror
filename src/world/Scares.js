import * as THREE from 'three';
import { WINDOWS, inAnyHouse } from './Houses.js';
import { hasLOS } from '../enemies/Nav.js';
import { distToRoad } from './Roads.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, t) => a + (b - a) * t;
const ALERT = ['chase', 'investigate', 'search'];

// Varied, non-repeating scares. They never hurt: they unsettle. A cooldown (shorter as the story intensifies), a per-type fatigue
// weight and a "not the last two" rule stop any one scare from repeating; nothing fires while the creature is hunting you.
export class Scares {
  constructor(game) { this.g = game; this.mat = new THREE.MeshBasicMaterial({ color: 0x030405 }); this.reset(); }

  reset() {
    this.clear(); this.cd = 55; this.last = []; this.count = {}; this.timers = []; this.log = [];
  }
  clear() {
    for (const a of this.items || []) this.g.scene.remove(a.mesh);
    for (const o of this.drops || []) this.g.scene.remove(o.mesh);
    this.items = []; this.drops = [];
  }

  fwd() { const y = this.g.player.yaw; return [-Math.sin(y), -Math.cos(y)]; }
  figure() {
    const g = this.g, grp = new THREE.Group();
    if (g.assets && g.assets.has('listener')) { const inst = g.assets.instance('listener'); grp.add(inst); return grp; }
    const add = (geo, x, y, z) => { const m = new THREE.Mesh(geo, this.mat); m.position.set(x, y, z); grp.add(m); };
    add(new THREE.CylinderGeometry(0.14, 0.2, 1.2, 8), 0, 2.1, 0); add(new THREE.SphereGeometry(0.17, 8, 6), 0, 2.9, 0.05);
    add(new THREE.CylinderGeometry(0.07, 0.05, 1.6, 6), -0.35, 1.9, 0); add(new THREE.CylinderGeometry(0.07, 0.05, 1.6, 6), 0.35, 1.9, 0);
    add(new THREE.CylinderGeometry(0.08, 0.05, 1.5, 6), -0.15, 0.75, 0); add(new THREE.CylinderGeometry(0.08, 0.05, 1.5, 6), 0.15, 0.75, 0);
    return grp;
  }
  // tall figure standing or passing at (x, z); it turns to face you and vanishes when looked at, approached, or after its life
  apparition(x, z, o = {}) {
    const mesh = this.figure(); mesh.position.set(x, 0, z); this.g.scene.add(mesh);
    this.items.push({ mesh, x, z, vx: o.vx || 0, vz: o.vz || 0, t: 0, life: o.life || 6, watch: o.watch || 0.6, minDist: o.minDist || 12, seen: 0, kind: o.kind || 'stand' });
  }
  windowFigure(w) {
    if (!this.paneTex) {
      const c = document.createElement('canvas'); c.width = 96; c.height = 128; const x = c.getContext('2d');
      const gr = x.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#26343a'); gr.addColorStop(1, '#0e171b'); x.fillStyle = gr; x.fillRect(0, 0, 96, 128);
      x.fillStyle = '#020303'; x.beginPath(); x.ellipse(48, 34, 9, 15, 0, 0, 6.28); x.fill(); x.fillRect(42, 46, 12, 22); x.beginPath(); x.moveTo(34, 52); x.lineTo(62, 52); x.lineTo(72, 128); x.lineTo(24, 128); x.fill();
      x.fillRect(20, 54, 6, 70); x.fillRect(70, 54, 6, 70);
      this.paneTex = new THREE.CanvasTexture(c); this.paneTex.colorSpace = THREE.SRGBColorSpace;
    }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.5), new THREE.MeshBasicMaterial({ map: this.paneTex, polygonOffset: true, polygonOffsetFactor: -4 }));
    m.position.set(w.x + w.nx * 0.07, w.y, w.z + w.nz * 0.07); m.rotation.y = Math.atan2(w.nx, w.nz); this.g.scene.add(m);
    this.items.push({ mesh: m, x: w.x, z: w.z, vx: 0, vz: 0, t: 0, life: 2.6, watch: 0.5, minDist: 3, seen: 0, kind: 'window', win: true });
  }

  // ---- scare kinds: each returns a context if it can fire right now, else null ----
  kinds() {
    const g = this.g, p = g.player.pos, f = this.fwd(), outside = !inAnyHouse(p.x, p.z), I = g.director.intensity;
    const K = {};
    K.window = { w: 1, can: () => {
      if (!outside) return null;
      const c = WINDOWS.filter(w => { const dx = w.x - p.x, dz = w.z - p.z, d = Math.hypot(dx, dz); return d > 8 && d < 20 && (dx * f[0] + dz * f[1]) / d > 0.35 && hasLOS(g.world.colliders, p.x, p.z, w.x + w.nx * 0.5, w.z + w.nz * 0.5); });
      return c.length ? c[(Math.random() * c.length) | 0] : null; },
      run: w => { this.windowFigure(w); g.ambience.play('scratch', w.x, w.y, w.z); } };
    K.street = { w: 0.8 + I, can: () => {
      if (!outside) return null; const d = rnd(26, 38), x = p.x + f[0] * d, z = p.z + f[1] * d;
      return distToRoad(x, z) < -0.5 && hasLOS(g.world.colliders, p.x, p.z, x, z) ? { x, z } : null; },
      run: c => { this.apparition(c.x, c.z, { life: 7, watch: 0.7, minDist: 13 }); } };
    K.pass = { w: 1, can: () => {
      if (!outside) return null; const d = rnd(14, 20), s = Math.random() < 0.5 ? -1 : 1, lx = -f[1] * s, lz = f[0] * s, x = p.x + f[0] * d - lx * 12, z = p.z + f[1] * d - lz * 12;
      return { x, z, vx: lx * 7, vz: lz * 7 }; },
      run: c => { this.apparition(c.x, c.z, { vx: c.vx, vz: c.vz, life: 3.4, watch: 99, minDist: 3, kind: 'pass' }); g.ambience.play('steps', c.x, 0.1, c.z, { n: 5, dx: c.vx * 0.55, dz: c.vz * 0.55, gain: 0.9 }); } };
    K.door = { w: 1, can: () => {
      const ds = Object.values(g.world.doors).filter(d => { const cx = (d.collider.minX + d.collider.maxX) / 2, cz = (d.collider.minZ + d.collider.maxZ) / 2, dd = Math.hypot(cx - p.x, cz - p.z); return dd > 4 && dd < 18 && ((cx - p.x) * f[0] + (cz - p.z) * f[1]) / dd < 0.25 && !g.doorBlocked(d); });
      return ds.length ? ds[(Math.random() * ds.length) | 0] : null; },
      run: d => { const cx = (d.collider.minX + d.collider.maxX) / 2, cz = (d.collider.minZ + d.collider.maxZ) / 2;
        if (d.open) { g.world.setDoor(d.id, false); g.opened.delete(d.id); g.ambience.play('slam', cx, 1.2, cz); } else { g.world.setDoor(d.id, true); g.opened.add(d.id); g.ambience.play('creak', cx, 1.2, cz); } } };
    K.fall = { w: 1, can: () => ({}), run: () => {
      const a = Math.atan2(f[0], f[1]) + Math.PI + rnd(-1.2, 1.2), d = rnd(3, 6), x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.3, 0.2), new THREE.MeshStandardMaterial({ color: 0x3a3228, roughness: 0.8 })); mesh.position.set(x, 3, z); mesh.castShadow = true; g.scene.add(mesh);
      this.drops.push({ mesh, vy: 0, x, z, t: 0 }); } };
    K.behind = { w: 0.6 + I, can: () => {
      const d = 8.5, x = p.x - f[0] * d, z = p.z - f[1] * d; return hasLOS(g.world.colliders, p.x, p.z, x, z) ? { x, z } : null; },
      run: c => { g.ambience.play('whisper', p.x - f[0] * 2.5, 1.5, p.z - f[1] * 2.5); this.timers.push({ t: 1.8, fn: () => { const q = g.player.pos, f2 = this.fwd(), x = q.x - f2[0] * 8.5, z = q.z - f2[1] * 8.5; if (hasLOS(g.world.colliders, q.x, q.z, x, z)) this.apparition(x, z, { life: 5, watch: 0.5, minDist: 4 }); } }); } };
    K.blackout = { w: 0.5 + I, can: () => ({}), run: () => { g.world.blackout(3.5); g.ambience.silence(3.5); g.ambience.play('scream', p.x - f[0] * 70, 5, p.z - f[1] * 70); } };
    K.silence = { w: 1, can: () => ({}), run: () => { g.ambience.silence(5.5); this.timers.push({ t: 5.6, fn: () => { const q = g.player.pos, a = rnd(0, 6.28); g.ambience.play('slam', q.x + Math.cos(a) * 7, 1, q.z + Math.sin(a) * 7); } }); } };
    return K;
  }

  fire() {
    const K = this.kinds(), cand = [];
    for (const [name, k] of Object.entries(K)) {
      if (this.last.slice(-2).includes(name)) continue;
      const ctx = k.can(); if (!ctx) continue;
      cand.push({ name, ctx, w: k.w / (1 + (this.count[name] || 0) * 1.5) });
    }
    if (!cand.length) return false;
    let r = Math.random() * cand.reduce((s, c) => s + c.w, 0), pick = cand[0];
    for (const c of cand) { r -= c.w; if (r <= 0) { pick = c; break; } }
    K[pick.name].run(pick.ctx);
    this.last.push(pick.name); this.count[pick.name] = (this.count[pick.name] || 0) + 1; this.log.push(pick.name);
    return true;
  }

  update(dt) {
    const g = this.g, p = g.player.pos, cam = g.camera.position, f = this.fwd();
    this.timers = this.timers.filter(t => { t.t -= dt; if (t.t <= 0) { t.fn(); return false; } return true; });
    for (let i = this.drops.length - 1; i >= 0; i--) {   // falling objects: land with a crash that carries (the creature may hear it)
      const o = this.drops[i]; o.vy -= 14 * dt; o.mesh.position.y += o.vy * dt; o.mesh.rotation.x += dt * 5; o.t += dt;
      if (o.mesh.position.y <= 0.15 && !o.landed) { o.landed = true; o.mesh.position.y = 0.15; g.ambience.play('crash', o.x, 0.2, o.z); g.makeNoise(o.x, o.z, 16); }
      if (o.t > 10) { g.scene.remove(o.mesh); this.drops.splice(i, 1); }
    }
    for (let i = this.items.length - 1; i >= 0; i--) {
      const a = this.items[i]; a.t += dt; a.x += a.vx * dt; a.z += a.vz * dt;
      const dx = a.x - cam.x, dz = a.z - cam.z, dist = Math.hypot(dx, dz) || 1, dot = (dx * f[0] + dz * f[1]) / dist;
      if (!a.win) { a.mesh.position.set(a.x, 0, a.z); a.mesh.rotation.y = Math.atan2(-dx, -dz) + Math.PI; }
      const looked = dot > (a.win ? 0.96 : 0.9) && hasLOS(g.world.colliders, cam.x, cam.z, a.x, a.z);
      a.seen = looked ? a.seen + dt : Math.max(0, a.seen - dt * 0.5);
      if (a.seen > a.watch || dist < a.minDist || a.t > a.life) {
        if (a.seen > a.watch && a.kind === 'window') g.ambience.play('knock', a.x, 2.7, a.z, { n: 2 });
        else if (a.seen > a.watch && Math.random() < 0.5) g.ambience.play('whisper', a.x, 1.5, a.z);
        g.scene.remove(a.mesh); this.items.splice(i, 1);
      }
    }
    if (g.state !== 'playing' || !g.story.flags.gate) return;
    this.cd -= dt; if (this.cd > 0) return;
    const busy = this.items.length || this.drops.some(d => !d.landed) || this.timers.length;
    const hunted = g.enemies.some(e => ALERT.includes(e.state) && Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < 70);
    if (busy || hunted) { this.cd = 4; return; }
    if (this.fire()) this.cd = rnd(0.7, 1.3) * lerp(100, 45, g.director.intensity); else this.cd = 6;
  }
}