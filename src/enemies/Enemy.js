import * as THREE from 'three';
import { hasLOS, pushOut } from './Nav.js';

const turnTo = (cur, tgt, step) => {
  let d = ((tgt - cur + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return cur + Math.max(-step, Math.min(step, d));
};

// "The Listener": cannot be killed. It hunts by sound first and sight second.
export class Enemy {
  constructor(scene, colliders, o) {
    this.scene = scene; this.colliders = colliders;
    this.cfg = { patrol: 1.6, investigate: 2.7, chase: 4.8, view: 20, dark: 9, fovCos: 0.42, attackRange: 1.4, damage: 30, hear: 1, searchTime: 12, findChance: 0.6, ...o };
    this.pos = new THREE.Vector3(o.x, 0, o.z);
    this.yaw = 0; this.state = 'patrol';
    this.wp = o.waypoints; this.wi = 0; this.wait = 0;
    this.target = new THREE.Vector3(); this.lastKnown = new THREE.Vector3();
    this.lost = 0; this.searchT = 0; this.searchPick = 0; this.cool = 0; this.atk = 0;
    this.stepPh = 0; this.speedNow = 0; this.doorT = 0; this.hideChecked = false; this.determined = false;
    this.path = null; this.pathGoal = [0, 0]; this.pathT = 0; this.pi = 0; this.plan = null; this.inspectT = 0; this.prevP = null; this.lastVel = [0, 0];
    this.stuckT = 0; this.nudge = 0; this.lastPos = this.pos.clone(); this.lastPosT = 0;
    this.build();
  }

  build() {
    const skin = new THREE.MeshStandardMaterial({ color: 0x1d1715, emissive: 0x140808, roughness: 0.85 });
    const eye = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xff3322, emissiveIntensity: 1.6 });
    const g = new THREE.Group();
    const limb = (len, r, y) => {
      const p = new THREE.Group(); p.position.y = y;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.7, len, 6), skin); m.position.y = -len / 2; m.castShadow = true;
      p.add(m); return p;
    };
    this.torso = new THREE.Group(); this.torso.position.y = 0.85;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 1.1, 8), skin); body.position.y = 0.55; body.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), skin); head.scale.set(0.9, 1.35, 0.9); head.position.set(0, 1.45, -0.06);
    for (const x of [-0.07, 0.07]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), eye); e.position.set(x, 1.5, -0.22); this.torso.add(e); }
    this.armL = limb(1.35, 0.06, 1.05); this.armL.position.x = -0.34;
    this.armR = limb(1.35, 0.06, 1.05); this.armR.position.x = 0.34;
    this.torso.add(body, head, this.armL, this.armR);
    this.legL = limb(0.9, 0.09, 0.9); this.legL.position.x = -0.13;
    this.legR = limb(0.9, 0.09, 0.9); this.legR.position.x = 0.13;
    g.add(this.torso, this.legL, this.legR);
    this.mesh = g; this.scene.add(g);
  }

  dispose() { this.scene.remove(this.mesh); }

  // Something audible happened at (x, z): go and look, unless already hunting.
  hear(x, z) {
    if (this.state === 'chase') return;
    this.state = 'investigate'; this.target.set(x, 0, z);
  }

  // Player ducked into a hiding place; if we watched it happen, we know exactly where they are.
  sawHide(spotPos) {
    this.state = 'search'; this.searchT = 25; this.determined = true; this.target.set(spotPos.x, 0, spotPos.z);
  }

  moveToward(tx, tz, speed, dt) {
    const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.05) { this.speedNow = 0; return d; }
    let ang = Math.atan2(-dx, -dz);
    if (this.nudge > 0) { ang += 1.2 * Math.sign(this.stuckSign || 1); this.nudge -= dt; }
    this.yaw = turnTo(this.yaw, ang, dt * 6);
    const step = Math.min(speed * dt, d);
    this.pos.x += -Math.sin(this.yaw) * step; this.pos.z += -Math.cos(this.yaw) * step;
    pushOut(this.pos, 0.4, this.colliders);
    this.speedNow = speed;
    this.lastPosT += dt;
    if (this.lastPosT > 0.6) {
      if (this.pos.distanceTo(this.lastPos) < speed * 0.6 * 0.25) { this.nudge = 0.7; this.stuckSign = Math.random() < 0.5 ? -1 : 1; }
      this.lastPos.copy(this.pos); this.lastPosT = 0;
    }
    return d;
  }

  // Navigate with A* over the town grid (through doorways); falls back to straight steering if there is no grid or no path.
  // Returns the remaining walking distance to the goal.
  goTo(tx, tz, speed, dt) {
    const d = Math.hypot(tx - this.pos.x, tz - this.pos.z);
    if (!this.nav || d < 1.2) { this.noPath = false; return this.moveToward(tx, tz, speed, dt); }
    this.pathT -= dt;
    if (!this.path || this.pathT <= 0 || Math.hypot(tx - this.pathGoal[0], tz - this.pathGoal[1]) > 1.5) {
      this.path = this.nav.findPath(this.pos.x, this.pos.z, tx, tz); this.pathGoal = [tx, tz]; this.pathT = 4; this.pi = 0;   // repath when the goal moves, or every few seconds (doors, being pushed off course)
    }
    this.noPath = !(this.path && this.path.length);
    if (this.noPath) return this.moveToward(tx, tz, speed, dt) + 3;   // no route: head straight, never "arrive"
    while (this.pi < this.path.length - 1 && Math.hypot(this.path[this.pi][0] - this.pos.x, this.path[this.pi][1] - this.pos.z) < 0.6) this.pi++;
    const w = this.path[this.pi]; this.moveToward(w[0], w[1], speed, dt);
    let rem = Math.hypot(w[0] - this.pos.x, w[1] - this.pos.z);
    for (let k = this.pi; k < this.path.length - 1; k++) rem += Math.hypot(this.path[k + 1][0] - this.path[k][0], this.path[k + 1][1] - this.path[k][1]);
    return rem;
  }

  // what to check while searching: the last known spot, hiding places near it, then a few reachable points around it
  buildPlan(c, intensityHides = 2) {
    const plan = [], t = this.target, hides = (c.hideSpots || []).filter(h => Math.hypot(h.pos.x - t.x, h.pos.z - t.z) < 16).sort((a, b) => Math.hypot(a.pos.x - t.x, a.pos.z - t.z) - Math.hypot(b.pos.x - t.x, b.pos.z - t.z));
    if (this.determined && hides.length) return [{ x: hides[0].exit.x, z: hides[0].exit.z, hide: hides[0] }];
    const snap = this.nav ? this.nav.nearestFree(t.x, t.z, 3) : [t.x, t.z]; if (snap) plan.push({ x: snap[0], z: snap[1] });
    hides.slice(0, intensityHides).forEach(h => plan.push({ x: h.exit.x, z: h.exit.z, hide: h }));
    for (let i = 0; i < 2; i++) { const p = this.nav ? this.nav.randomFree(t.x, t.z, 9) : null; if (p) plan.push({ x: p[0], z: p[1] }); }
    return plan;
  }

  // c: { player, hidden, hideSpot, flashOn, crouch, noise, doors, canOpen(door), openDoor(door) }
  update(dt, c) {
    const out = { hit: 0, alert: false, found: false };
    const p = c.player, cfg = this.cfg;
    const dx = p.x - this.pos.x, dz = p.z - this.pos.z, dist = Math.hypot(dx, dz);
    this.cool -= dt; this.atk = Math.max(0, this.atk - dt);
    this.speedNow = 0;

    const upstairs = p.y > 1.4, los = !upstairs && hasLOS(this.colliders, this.pos.x, this.pos.z, p.x, p.z);   // it cannot see through a floor
    let sees = false, heard = false;
    if (!c.hidden && los) {
      const range = (c.flashOn ? cfg.view : cfg.dark) * (c.crouch ? 0.6 : 1);
      const dot = dist > 0.01 ? (dx * -Math.sin(this.yaw) + dz * -Math.cos(this.yaw)) / dist : 1;
      if (dist < 2.2 || (dist < range && dot > cfg.fovCos)) sees = true;
    }
    if (c.noise > 0 && dist < c.noise * cfg.hear * (los ? 1 : 0.6)) heard = true;

    if (sees) {
      if (this.state !== 'chase') out.alert = true;
      if (this.prevP && dt > 0) this.lastVel = [(p.x - this.prevP.x) / dt, (p.z - this.prevP.z) / dt];
      this.state = 'chase'; this.lost = 0; this.lastKnown.copy(p); this.target.copy(p); this.determined = false; this.plan = null;
    } else if (heard && this.state !== 'chase' && !this.determined) {
      this.state = 'investigate'; this.target.copy(p);
    }

    this.prevP = this.prevP || { x: p.x, z: p.z }; this.prevP.x = p.x; this.prevP.z = p.z;
    switch (this.state) {
      case 'patrol': {
        if (this.wait > 0) { this.wait -= dt; break; }
        const w = this.wp[this.wi];
        if (this.goTo(w[0], w[1], cfg.patrol, dt) < 1.2) { this.wi = this.pick ? this.pick(this) : (this.wi + 1) % this.wp.length; this.wait = (w[2] ?? 1.5) + Math.random() * 2.5; this.path = null; }
        if (this.noPath && this.pick) { this.wi = this.pick(this); this.wait = 0.4; }   // that node is unreachable (locked door): choose another
        break;
      }
      case 'investigate':
        if (this.goTo(this.target.x, this.target.z, cfg.investigate, dt) < 1.2) { this.state = 'search'; this.searchT = cfg.searchTime * 0.8; this.plan = null; }
        break;
      case 'chase': {
        if (!sees) {
          this.lost += dt;   // it does not know where you are: it heads for the last known spot, a little further along your last direction
          const L = Math.min(1, this.lost), tx = this.lastKnown.x + this.lastVel[0] * L * 0.8, tz = this.lastKnown.z + this.lastVel[1] * L * 0.8;
          this.target.set(tx, 0, tz);
          if (this.lost > 3.5) { this.state = 'search'; this.searchT = cfg.searchTime; this.plan = null; break; }
        }
        this.goTo(this.target.x, this.target.z, cfg.chase, dt);
        if (!c.hidden && dist < cfg.attackRange && this.cool <= 0 && p.y < 1.4) { this.cool = 1.6; this.atk = 0.45; out.hit = cfg.damage; }
        break;
      }
      case 'search': {
        this.searchT -= dt;
        if (!this.plan) this.plan = this.buildPlan(c, cfg.searchTime > 14 ? 3 : 2);
        const st = this.plan[0];
        if (st && this.inspectT > 0) { this.inspectT -= dt; if (this.inspectT <= 0) this.plan.shift(); }
        else if (st && this.goTo(st.x, st.z, cfg.investigate, dt) < 1.0) {
          this.inspectT = st.hide ? 1.6 : 0.8 + Math.random();
          if (st.hide) {
            out.inspect = st.hide;   // opens the wardrobe / locker door
            const here = c.hidden && c.hideSpot && Math.hypot(c.hideSpot.x - st.hide.pos.x, c.hideSpot.z - st.hide.pos.z) < 0.5;
            if (here && (this.determined || Math.random() < cfg.findChance)) { out.found = true; this.state = 'chase'; this.lost = 0; this.determined = false; this.plan = null; }
          }
        }
        if (this.state === 'search' && (this.searchT <= 0 || !this.plan || !this.plan.length)) {
          this.state = 'patrol'; this.determined = false; this.plan = null; this.path = null;
          let best = 0, bd = 1e9; this.wp.forEach((w, i) => { const d = Math.hypot(w[0] - this.pos.x, w[1] - this.pos.z); if (d < bd) { bd = d; best = i; } });
          this.wi = best;
        }
        break;
      }
    }

    // opens ordinary closed doors that are in the way, but cannot bypass locks
    {
      for (const d of c.doors) {
        if (d.open || d.collider.h < 0 || !c.canOpen(d)) continue;
        const cx = (d.collider.minX + d.collider.maxX) / 2, cz = (d.collider.minZ + d.collider.maxZ) / 2;
        if (Math.hypot(cx - this.pos.x, cz - this.pos.z) < 1.7) {
          this.doorT += dt;
          if (this.doorT > 1.2) { c.openDoor(d); this.doorT = 0; }
          break;
        }
      }
    }

    // animation
    this.stepPh += this.speedNow * dt * 1.9;
    const sw = Math.sin(this.stepPh), k = this.speedNow > 0 ? 1 : 0, chase = this.state === 'chase';
    this.legL.rotation.x = sw * 0.6 * k; this.legR.rotation.x = -sw * 0.6 * k;
    const lean = chase ? 0.35 : 0.08;
    this.torso.rotation.x = -lean + (this.atk > 0 ? -0.25 : 0);
    const armBase = this.atk > 0 ? -1.6 : chase ? -0.9 : 0.15;
    this.armL.rotation.x = armBase - sw * 0.35 * k; this.armR.rotation.x = armBase + sw * 0.35 * k;
    this.mesh.position.set(this.pos.x, 0, this.pos.z); this.mesh.rotation.y = this.yaw;
    out.stepNow = k && Math.floor(this.stepPh / Math.PI) !== this._lastStep;
    this._lastStep = Math.floor(this.stepPh / Math.PI);
    return out;
  }
}