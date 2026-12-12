import * as THREE from 'three';
import { SHADOW, asSettings } from '../core/Graphics.js';

const BOUNDS = { minX: -176, maxX: 176, minZ: -282, maxZ: 98 };

// Light cookie: bright centre, soft falloff, slight irregularity, like a real torch beam
function makeCookie() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), gr = g.createRadialGradient(128, 128, 8, 128, 128, 128);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.45, '#f2ece0'); gr.addColorStop(0.8, '#8a8478'); gr.addColorStop(1, '#2a2824');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  g.globalAlpha = 0.05;
  for (let i = 0; i < 400; i++) { g.fillStyle = Math.random() < 0.5 ? '#000' : '#fff'; g.fillRect(Math.random() * 256, Math.random() * 256, 6, 6); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Player {
  constructor(camera, colliders) {
    this.cam = camera;
    this.colliders = colliders;
    this.pos = new THREE.Vector3(0, 0, 44);   // feet position
    this.yaw = Math.PI; this.pitch = 0;
    this.vy = 0; this.onGround = true;
    this.health = 100; this.stamina = 100; this.battery = 100;
    this.exhausted = false; this.crouch = false; this.sprinting = false;
    this.flashOn = false; this.sens = 1;
    this.keys = {}; this.bob = 0; this.eye = 1.7; this.stepPhase = 0;
    this.onStep = null; this.radius = 0.35;

    this.flash = new THREE.SpotLight(0xfff0d8, 0, 55, Math.PI / 5.5, 0.85, 1.6);
    this.flash.castShadow = true;
    this.flash.shadow.mapSize.set(1024, 1024);
    this.flash.shadow.camera.near = 0.3; this.flash.shadow.camera.far = 60;
    this.flash.shadow.bias = -0.0006; this.flash.shadow.normalBias = 0.02;
    this.cookie = makeCookie(); this.flash.map = this.cookie;
    this.rig = new THREE.Group(); camera.add(this.rig);   // the beam lags slightly behind the view, like a hand-held torch
    this.rig.add(this.flash); this.rig.add(this.flash.target);
    this.flash.position.set(0.18, -0.12, 0);
    this.flash.target.position.set(0, 0, -6);
    this.flashLevel = 0; this.sy = this.yaw; this.sp = 0;
  }

  setQuality(q) {
    const s = asSettings(q), sh = SHADOW[s.shadows], f = this.flash;
    f.castShadow = sh.flash; f.map = s.lighting === 'full' ? this.cookie : null;
    f.shadow.mapSize.set(sh.flashSize, sh.flashSize);
    if (f.shadow.map) { f.shadow.map.dispose(); f.shadow.map = null; }
  }

  look(dx, dy) {
    this.yaw -= dx * 0.0022 * this.sens;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy * 0.0022 * this.sens));
  }

  toggleFlash() {
    if (this.battery <= 0) return false;
    this.flashOn = !this.flashOn;
    return true;
  }

  update(dt, t) {
    const k = this.keys;
    this.crouch = !!k.ControlLeft || !!k.ControlRight;
    const fwd = (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0);
    const str = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
    const moving = fwd !== 0 || str !== 0;

    if (this.stamina <= 0) this.exhausted = true;
    if (this.stamina > 25) this.exhausted = false;
    this.sprinting = moving && fwd > 0 && !!k.ShiftLeft && !this.crouch && !this.exhausted && this.onGround;

    const speed = this.crouch ? 1.7 : this.sprinting ? 5.8 : 3.3;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    let mx = (-sin * fwd + cos * str), mz = (-cos * fwd - sin * str);
    const len = Math.hypot(mx, mz) || 1;
    mx = mx / len * speed * dt; mz = mz / len * speed * dt;
    if (moving) { this.pos.x += mx; this.pos.z += mz; this.collide(); }

    // stamina
    if (this.sprinting) this.stamina = Math.max(0, this.stamina - 18 * dt);
    else this.stamina = Math.min(100, this.stamina + (moving ? 8 : 14) * dt);

    // jump and gravity; ground height comes from the world (stairs and upper floors), 0 outdoors
    const gy = this.ground ? this.ground(this.pos.x, this.pos.z, this.pos.y) : 0;
    if (this.pos.y - gy > 0.6) this.onGround = false;
    else if (this.onGround && this.pos.y > gy) this.pos.y = gy;   // stay on the stairs on the way down
    if (k.Space && this.onGround && !this.crouch && this.stamina >= 10 && !this.exhausted) {
      this.vy = 4.6; this.onGround = false; this.stamina -= 10;
    }
    this.vy -= 14 * dt;
    this.pos.y += this.vy * dt;
    if (this.pos.y <= gy) { this.pos.y = gy; this.vy = 0; this.onGround = true; }

    // head bob and footsteps
    const targetEye = this.crouch ? 1.05 : 1.7;
    this.eye += (targetEye - this.eye) * Math.min(1, dt * 10);
    let bobY = 0, bobX = 0;
    if (moving && this.onGround) {
      const rate = this.sprinting ? 11 : this.crouch ? 5 : 7.5;
      const prev = Math.floor(this.stepPhase / Math.PI);
      this.stepPhase += rate * dt;
      bobY = Math.sin(this.stepPhase) * (this.sprinting ? 0.075 : 0.04);
      bobX = Math.cos(this.stepPhase * 0.5) * 0.03;
      if (Math.floor(this.stepPhase / Math.PI) !== prev && this.onStep) this.onStep(this.sprinting, this.crouch);
    }

    // flashlight: eased on/off, battery sag and flicker, beam lag and walking sway
    if (this.flashOn) this.battery = Math.max(0, this.battery - dt * 0.4);
    if (this.battery <= 0) this.flashOn = false;
    this.flashLevel += ((this.flashOn ? 1 : 0) - this.flashLevel) * Math.min(1, dt * 18);
    const b = this.battery;
    let fk = 0.55 + 0.45 * Math.min(1, b / 35);
    if (b < 30) fk *= 0.88 + 0.12 * Math.sin(t * 3.1);
    if (b < 20 && Math.sin(t * 17) * Math.sin(t * 5.3) > 0.5) fk *= 0.35;
    if (b < 10) fk *= Math.sin(t * 43) > -0.2 ? 1 : 0.08;
    if (b < 4) fk *= Math.sin(t * 71) > 0.1 ? 1 : 0;
    this.flash.intensity = this.flashLevel < 0.01 ? 0 : 650 * this.flashLevel * fk;
    this.flash.distance = 36 + 24 * Math.min(1, b / 50);
    const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
    this.sy += wrap(this.yaw - this.sy) * Math.min(1, dt * 11); this.sp += (this.pitch - this.sp) * Math.min(1, dt * 11);
    this.rig.rotation.set(this.sp - this.pitch + bobY * 0.5, this.sy - this.yaw + bobX * 0.3, 0);

    this.cam.position.set(this.pos.x + bobX * cos, this.pos.y + this.eye + bobY, this.pos.z - bobX * sin);
    this.cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  collide() {
    const p = this.pos, r = this.radius;
    p.x = Math.max(BOUNDS.minX, Math.min(BOUNDS.maxX, p.x));
    p.z = Math.max(BOUNDS.minZ, Math.min(BOUNDS.maxZ, p.z));
    for (const c of this.colliders) {
      if (p.y > c.h || p.y < (c.y0 || 0) - 0.4) continue;   // y0: base height of upper-floor colliders
      const nx = Math.max(c.minX, Math.min(p.x, c.maxX));
      const nz = Math.max(c.minZ, Math.min(p.z, c.maxZ));
      const dx = p.x - nx, dz = p.z - nz, d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        if (d2 > 1e-8) { const d = Math.sqrt(d2), push = r - d; p.x += dx / d * push; p.z += dz / d * push; }
        else {
          const l = p.x - c.minX, rr = c.maxX - p.x, t = p.z - c.minZ, b = c.maxZ - p.z, m = Math.min(l, rr, t, b);
          if (m === l) p.x = c.minX - r; else if (m === rr) p.x = c.maxX + r;
          else if (m === t) p.z = c.minZ - r; else p.z = c.maxZ + r;
        }
      }
    }
  }
}