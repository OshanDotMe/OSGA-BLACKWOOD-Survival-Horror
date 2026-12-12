import { BASE_EXPOSURE, normalizeSettings } from './Graphics.js';
import { PerfStats, formatPerf } from './Perf.js';
import * as THREE from 'three';
import { Player } from '../player/Player.js';
import { World } from '../world/World.js';
import { UI } from '../ui/UI.js';
import { Overlay } from '../ui/Overlay.js';
import { AudioSys } from '../audio/AudioSys.js';
import { EnemyAudio } from '../audio/EnemyAudio.js';
import { Enemy } from '../enemies/Enemy.js';
import { hasLOS, NavSystem } from '../enemies/Nav.js';
import { Director } from '../enemies/Director.js';
import { Ambience } from '../audio/Ambience.js';
import { Scares } from '../world/Scares.js';
import { inAnyHouse, BUILDINGS } from '../world/Houses.js';
import { buildHiding } from '../enemies/Hiding.js';
import { Save } from '../save/Save.js';
import { Story, DOCS, ITEMS, CHAPTERS } from '../story/Story.js';
import { GLOW } from '../world/Items.js';
import { SUPPLY, BATTERY_CAP, supplyCount, canCarry, addSupply, useSupply, quickHeal, migrateInv, tick as supplyTick } from './Supplies.js';

const LIVE = ['playing', 'reading', 'inventory', 'hidden'];

export class Game {
  constructor() {
    this.state = 'menu';   // menu | playing | reading | inventory | hidden | paused | dead
    this.settings = Save.loadSettings(); this.perf = new PerfStats(); this.perfT = 0;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = BASE_EXPOSURE;
    document.getElementById('game').appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.1, 150);
    this.scene.add(this.camera);
    this.world = new World(this.scene, this.renderer);
    buildHiding(this.world);
    this.player = new Player(this.camera, this.world.colliders);
    this.player.ground = (x, z, y) => this.world.floorY(x, z, y);
    this.audio = new AudioSys();
    this.enemyAudio = new EnemyAudio(this.audio);
    this.ambience = new Ambience(this.audio); this.director = new Director(this); this.scares = new Scares(this);
    this.nav = null; this.navDoor = {};
    this.story = new Story();
    this.inv = { batteries: 1, items: [], docs: [], supplies: {} };
    this.taken = new Set(); this.opened = new Set(); this.unlocked = new Set();
    this.enemies = []; this.hiddenIn = null; this.prePause = 'playing';
    this.noiseBoost = 0; this.threat = 0; this.shake = 0;
    this.clock = new THREE.Clock(); this.time = 0;
    this.ui = new UI(this);
    this.overlay = new Overlay(this);
    this.player.onStep = (s, c) => { this.audio.step(s, c); this.floorCreak(s, c); };
    this.applySettings();
    this.bindInput();
    addEventListener('resize', () => this.resize()); this.resize();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  applySettings() {
    const s = Object.assign(this.settings, normalizeSettings(this.settings));   // keep the same object (the UI holds a reference)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, s.resolution));
    this.renderer.toneMappingExposure = BASE_EXPOSURE * s.brightness;
    this.camera.far = s.viewDist;
    this.player.setQuality(s); this.world.setQuality(s);
    const perfEl = document.getElementById('perf'); if (perfEl) { perfEl.classList.toggle('hidden', !s.perf); this.perf.reset(); }
    const grain = document.getElementById('grain'); if (grain) grain.style.display = s.grain ? '' : 'none';
    this.player.sens = s.sens; this.audio.setVolume(s.vol); this.resize();
  }
  resize() { this.renderer.setSize(innerWidth, innerHeight); this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }

  bindInput() {
    const canvas = this.renderer.domElement;
    addEventListener('keydown', e => {
      if (['Tab', 'Space'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.player.keys[e.code] = true;
      if (e.code === 'KeyF' && this.state === 'playing' && this.player.toggleFlash()) { this.audio.click(); this.noiseBoost = Math.max(this.noiseBoost, 3); }
      if (e.code === 'F3') { e.preventDefault(); this.settings.perf = !this.settings.perf; Save.saveSettings(this.settings); this.applySettings(); if (this.ui.fillSettings && this.ui.draft) { this.ui.draft.perf = this.settings.perf; this.ui.fillSettings(); } }
      if (e.code === 'KeyE') this.onInteract();
      if (e.code === 'KeyH' && ['playing', 'inventory', 'hidden'].includes(this.state)) this.quickHeal();
      if (e.code === 'Tab') this.toggleInventory();
    });
    addEventListener('keyup', e => { this.player.keys[e.code] = false; });
    addEventListener('blur', () => { this.player.keys = {}; });
    addEventListener('mousemove', e => {
      if ((this.state === 'playing' || this.state === 'hidden') && document.pointerLockElement === canvas) this.player.look(e.movementX, e.movementY);
    });
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement) return;
      if (this.state === 'playing' || this.state === 'reading' || this.state === 'hidden') { this.ui.showDoc(null); this.pause(); }
    });
    canvas.addEventListener('click', () => { if ((this.state === 'playing' || this.state === 'hidden') && !document.pointerLockElement) canvas.requestPointerLock(); });
  }

  start(load) {
    this.ui.loading(true);
    this.audio.start(); this.enemyAudio.reset(); this.overlay.reset();
    const data = load ? Save.read() : null;
    this.clearEnemies(); this.ensureNav(); this.director.reset(); this.scares.reset(); this.ambience.reset();
    this.story.reset(); this.inv = { batteries: 1, items: [], docs: [], supplies: {} }; this.regen = null; this.useCd = 0;
    this.taken = new Set(); this.opened = new Set(); this.unlocked = new Set();
    this.hiddenIn = null; this.noiseBoost = 0; this.threat = 0;
    this.world.resetState(); this.audio.hum(false);
    const p = this.player;
    p.health = 100; p.stamina = 100; p.battery = 100; p.flashOn = false;
    p.pos.set(0, 0, 44); p.yaw = Math.PI; p.pitch = 0;
    if (data) {
      p.pos.set(...data.pos); p.yaw = data.yaw; p.health = data.health; p.battery = data.battery;
      this.inv = migrateInv(data.inv); this.regen = data.regen || null;
      this.story.load(data.story);
      (data.taken || []).forEach(id => { this.taken.add(id); this.world.setActive(id, false); });
      (data.opened || []).forEach(id => { this.opened.add(id); this.world.setDoor(id, true, true); });
      (data.unlocked || []).forEach(id => this.unlocked.add(id));
      if (this.story.flags.power) this.applyPower(true);
      if (this.story.flags.gate) this.spawnStalker();
      p.health = Math.max(p.health, 50);   // a retry never drops you back in at near-zero health
    }
    this.refreshObjectives();
    this.ui.show('menu', false); this.ui.show('pause', false); this.ui.loading(false); this.ui.showHud(true);
    this.state = 'playing';
    this.renderer.domElement.requestPointerLock();
    const ch = CHAPTERS[this.story.chapter];
    this.ui.card(ch.title, ch.sub);
  }

  save() {
    const p = this.player;
    return Save.write({
      pos: [p.pos.x, p.pos.y, p.pos.z], yaw: p.yaw, health: p.health, battery: p.battery,
      inv: this.inv, regen: this.regen, story: this.story.serialize(),
      taken: [...this.taken], opened: [...this.opened], unlocked: [...this.unlocked]
    });
  }

  refreshObjectives() { this.ui.objectives(this.story.objectives()); }
  applyPower(on) { this.world.setPower(on); this.audio.hum(on, this.world.genPos); }

  spawnStalker() {
    if (this.enemies.length) return;
    this.ensureNav();
    const sp = this.director.spawnPoint();
    const e = new Enemy(this.scene, this.world.colliders, { x: sp[0], z: sp[1], attackRange: 2.0, waypoints: this.director.routes() });   // taller creature, longer reach
    e.nav = this.nav; e.pick = ex => this.director.pick(ex);
    this.enemies.push(e);
  }
  clearEnemies() { this.enemies.forEach(e => e.dispose()); this.enemies = []; }

  // Something audible happened at (x, z) with the given reach
  makeNoise(x, z, r) {
    for (const e of this.enemies) if (Math.hypot(e.pos.x - x, e.pos.z - z) < r) e.hear(x, z);
  }

  pause() { this.prePause = this.state === 'reading' ? 'playing' : this.state; this.state = 'paused'; this.ui.prompt(''); this.ui.showPause(true); }
  resume() { this.ui.showPause(false); this.state = this.prePause; this.renderer.domElement.requestPointerLock(); }
  quitToMenu() {
    this.state = 'menu'; this.audio.hum(false); this.clearEnemies(); this.scares.clear(); this.enemyAudio.reset(); this.overlay.reset();
    this.ui.showPause(false); this.ui.showMenu();
  }

  toggleInventory() {
    if (this.state === 'playing') { this.state = 'inventory'; document.exitPointerLock(); this.ui.showInventory(true, this.inv, DOCS, ITEMS); }
    else if (this.state === 'inventory') { this.ui.showInventory(false); this.state = 'playing'; this.renderer.domElement.requestPointerLock(); }
  }

  pickupFx(it) {   // sparks in the item's colour plus a sound that suits it
    this.world.spark(it.pos.x, it.pos.y + 0.05, it.pos.z, GLOW[it.item || 'doc']);
    if (it.item === 'houseKey' || it.item === 'fuse') { this.audio.burst(3400, 0.1, 0.25); setTimeout(() => this.audio.burst(4200, 0.08, 0.2), 90); }
    else if (SUPPLY[it.item]) this.audio.burst(...SUPPLY[it.item].sound);
    else if (it.item === 'batteryPack') this.audio.burst(1400, 0.15, 0.3);
  }

  useSupply(id) { const ok = useSupply(this, id); this.ui.refreshInventory(); return ok; }
  quickHeal() { const ok = quickHeal(this); this.ui.refreshInventory(); return ok; }
  useMedkit() { return useSupply(this, 'medkit'); }

  useBattery() {
    if (this.inv.batteries < 1) return;
    this.inv.batteries--; this.player.battery = 100; this.audio.click(); this.ui.toast('Battery replaced');
  }

  // walkable grid for the creature, built once from every collider (including props placed by the asset installer)
  ensureNav() {
    if (this.nav) return;
    const patches = [{ box: [-40, 40, -122, 14], seed: [0, -12] }];   // the original town block, fine-grained so the creature can use interiors
    for (const b of BUILDINGS) { const e = b.door === 'e' ? 1 : -1; patches.push({ box: [b.cx - b.w / 2 - 14, b.cx + b.w / 2 + 14, b.cz - b.d / 2 - 14, b.cz + b.d / 2 + 14], seed: [b.cx + e * (b.w / 2 + 4), b.cz] }); }
    this.nav = new NavSystem(this.world.colliders, { skip: new Set(Object.values(this.world.doors).map(d => d.collider)), patches });
    this.navDoor = {};
  }
  // doors the creature cannot open (key lock, no power) block its doorway cells
  syncNavDoors() {
    if (!this.nav) return;
    for (const d of Object.values(this.world.doors)) {
      const want = !d.open && !!this.doorBlocked(d), prev = this.navDoor[d.id] || false;
      if (want !== prev) { this.nav.setRectBlocked(d.collider, want); this.navDoor[d.id] = want; }
    }
  }
  hideSpotList() { return (this._hs ||= this.world.interactables.filter(i => i.kind === 'hide').map(i => i.spot)); }
  // old floorboards: stepping inside a house sometimes creaks, and loudly if you sprint
  floorCreak(sprint, crouch) {
    const p = this.player.pos; if (!inAnyHouse(p.x, p.z)) return;
    if (Math.random() < (crouch ? 0.04 : sprint ? 0.45 : 0.2)) { this.ambience.play('creak', p.x, 0.1, p.z); this.noiseBoost = Math.max(this.noiseBoost, sprint ? 10 : crouch ? 2 : 6); }
  }

  nearest() {
    const dir = new THREE.Vector3(0, 0, -1).applyEuler(this.camera.rotation);
    let best = null, bd = 1e9;
    for (const it of this.world.interactables) {
      if (!it.active) continue;
      const to = it.pos.clone().sub(this.camera.position), d = to.length();
      if (d > it.range) continue;
      if (to.normalize().dot(dir) < 0.5) continue;
      if (d < bd) { bd = d; best = it; }
    }
    return best;
  }

  doorBlocked(door) {
    if (door.lock && door.lock.key && !this.unlocked.has(door.id)) return 'key';
    if (door.lock && door.lock.power && !this.story.flags.power) return 'power';
    return null;
  }

  labelFor(it) {
    if (it.kind === 'door') {
      const d = this.world.doors[it.doorId];
      if (d.open) return 'Close door';
      return this.doorBlocked(d) ? 'Locked door' : 'Open door';
    }
    if (it.kind === 'generator') return this.story.flags.power ? 'Generator (running)' : 'Start generator';
    return it.label;
  }

  readDoc(id) {
    if (!this.inv.docs.includes(id)) this.inv.docs.push(id);
    this.ui.showDoc(DOCS[id]); this.state = 'reading';
  }

  onInteract() {
    if (this.state === 'reading') { this.ui.showDoc(null); this.state = 'playing'; return; }
    if (this.state === 'hidden') { this.leaveHiding(false); return; }
    if (this.state !== 'playing') return;
    const it = this.nearest(); if (!it) return;
    const f = this.story.flags;
    switch (it.kind) {
      case 'pickup':
        if (!canCarry(this.inv, it.item)) { this.audio.locked(); this.ui.toast(SUPPLY[it.item] ? `You cannot carry any more ${SUPPLY[it.item].name.toLowerCase()}` : 'You cannot carry any more batteries'); return; }   // it stays where it is
        this.world.setActive(it.id, false); this.taken.add(it.id); this.audio.pickup(); this.noiseBoost = Math.max(this.noiseBoost, 5);
        if (it.item === 'battery') { this.inv.batteries++; this.ui.toast(`Picked up a battery (${this.inv.batteries}/${BATTERY_CAP})`); }
        else if (it.item === 'batteryPack') { this.inv.batteries += 2; this.ui.toast(`Picked up a battery pack (+2 batteries, ${this.inv.batteries}/${BATTERY_CAP})`); }
        else if (SUPPLY[it.item]) { const sp = SUPPLY[it.item]; addSupply(this.inv, it.item); this.ui.toast(`Picked up: ${sp.name} (${sp.desc}) [${supplyCount(this.inv, it.item)}/${sp.cap}] - press H to heal`); }
        else { this.inv.items.push(it.item); this.ui.toast('Picked up: ' + ITEMS[it.item]); }
        this.pickupFx(it);
        if (it.item === 'houseKey') f.key = true;
        if (it.item === 'fuse') { f.fuse = true; this.refreshObjectives(); this.save(); this.spawnStalker(); this.ui.toast('Something moves in the street...'); }
        this.refreshObjectives();
        break;
      case 'doc':
        this.world.setActive(it.id, false); this.taken.add(it.id); this.audio.pickup(); this.pickupFx(it);
        this.readDoc(it.doc);
        break;
      case 'car':
        this.world.setActive('car', false); this.taken.add('car'); this.audio.pickup();
        f.car = true; this.inv.docs.push('photo', 'tape');
        this.refreshObjectives(); this.ui.showDoc(DOCS.photo); this.state = 'reading';
        break;
      case 'door': this.useDoor(this.world.doors[it.doorId]); break;
      case 'generator': this.useGenerator(); break;
      case 'radio':   // a puzzle: the set is dead until you give it one of your batteries; the noise carries
        if (this.taken.has(it.id)) this.ui.toast('The radio only hisses now.');
        else if (this.inv.batteries > 0) { this.inv.batteries--; this.taken.add(it.id); this.audio.burst(3000, 0.5, 0.4); this.makeNoise(it.pos.x, it.pos.z, 28); this.readDoc('radioMessage'); }
        else { this.audio.locked(); this.ui.toast('The radio is dead. It needs a battery.'); }
        break;
      case 'hide': this.enterHiding(it.spot); break;
    }
  }

  useDoor(door) {
    const cx = (door.collider.minX + door.collider.maxX) / 2, cz = (door.collider.minZ + door.collider.maxZ) / 2;
    if (door.open) { this.world.setDoor(door.id, false); this.opened.delete(door.id); this.audio.creak(); this.makeNoise(cx, cz, 9); return; }
    const block = this.doorBlocked(door);
    if (block === 'key') {
      if (this.inv.items.includes(door.lock.key)) { this.unlocked.add(door.id); this.ui.toast('Unlocked with the ' + ITEMS[door.lock.key]); }
      else { this.audio.locked(); this.ui.toast('Locked. You need a key.'); return; }
    } else if (block === 'power') {
      this.audio.locked(); this.ui.toast('The electronic lock has no power.'); return;
    }
    this.world.setDoor(door.id, true); this.opened.add(door.id); this.audio.creak(); this.makeNoise(cx, cz, 9);
  }

  useGenerator() {
    const f = this.story.flags;
    if (f.power) { this.ui.toast('The generator is running.'); return; }
    const i = this.inv.items.indexOf('fuse');
    if (i < 0) { this.audio.locked(); this.ui.toast('The fuse box is empty. You need a fuse.'); return; }
    this.inv.items.splice(i, 1); f.power = true;
    this.applyPower(true); this.audio.click(); this.ui.toast('Power restored');
    this.makeNoise(this.world.genPos.x, this.world.genPos.z, 60);   // the engine roar carries across the whole town
    this.refreshObjectives(); this.save();
  }

  enterHiding(spot) {
    const p = this.player;
    p.flashOn = false; p.flash.intensity = 0;
    this.hiddenIn = spot; p.pos.set(spot.pos.x, 0, spot.pos.z); p.yaw = spot.yaw; p.pitch = 0;
    this.state = 'hidden'; this.overlay.setHidden(true); this.audio.creak(); this.ui.prompt('');
    // an enemy that watches you duck inside knows exactly where you are
    for (const e of this.enemies) {
      const d = Math.hypot(e.pos.x - spot.pos.x, e.pos.z - spot.pos.z);
      if (e.state === 'chase' && d < 8 && hasLOS(this.world.colliders, e.pos.x, e.pos.z, spot.exit.x, spot.exit.z)) e.sawHide(spot.pos);
    }
  }

  leaveHiding(forced) {
    const sp = this.hiddenIn; if (!sp) return;
    this.player.pos.set(sp.exit.x, 0, sp.exit.z);
    this.hiddenIn = null; this.state = 'playing'; this.overlay.setHidden(false); this.audio.creak();
    if (forced) { this.shake = 0.8; this.overlay.flash(); }
  }

  damage(n) {
    const p = this.player;
    p.health = Math.max(0, p.health - n);
    this.shake = 0.6; this.overlay.flash(); this.enemyAudio.hit();
    if (p.health <= 0) this.die();
  }

  die() {
    this.state = 'dead'; this.regen = null;
    this.ui.showDoc(null); this.ui.showInventory(false); this.ui.prompt(''); this.overlay.setHidden(false);
    document.exitPointerLock();
    this.overlay.showDeath();
  }

  noiseLevel() {
    if (this.state === 'hidden') return 0;
    const k = this.player.keys;
    const moving = k.KeyW || k.KeyA || k.KeyS || k.KeyD;
    let n = 0;
    if (moving) n = this.player.sprinting ? 16 : this.player.crouch ? 3 : 8;
    return Math.max(n, this.noiseBoost);
  }

  updateEnemies(dt) {
    const p = this.player;
    let nearest = null, nd = 1e9, threatTarget = 0;
    this.syncNavDoors();
    const ctx = {
      player: p.pos, hideSpots: this.hideSpotList(), hidden: this.state === 'hidden', hideSpot: this.hiddenIn ? this.hiddenIn.pos : null,
      flashOn: p.flashOn, crouch: p.crouch, noise: this.noiseLevel(), doors: Object.values(this.world.doors),
      canOpen: d => !this.doorBlocked(d),
      openDoor: d => { this.world.setDoor(d.id, true); this.opened.add(d.id); this.audio.creak(); }
    };
    for (const e of this.enemies) {
      const r = e.update(dt, ctx);
      if (r.inspect) this.audio.creak();   // it opens a wardrobe / locker
      if (r.alert) this.enemyAudio.roar();
      if (r.stepNow) this.enemyAudio.step();
      if (r.found && this.state === 'hidden') this.leaveHiding(true);
      if (r.hit && this.state !== 'dead') this.damage(r.hit);
      const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
      if (d < nd) { nd = d; nearest = e; }
      const t = e.state === 'chase' ? Math.max(0.4, 1 - d / 30)
        : (e.state === 'investigate' || e.state === 'search') ? Math.max(0, 0.6 * (1 - d / 25))
        : Math.max(0, 0.25 * (1 - d / 18));
      threatTarget = Math.max(threatTarget, t);
    }
    this.threat += (threatTarget - this.threat) * Math.min(1, dt * 2);
    this.overlay.setThreat(this.threat);
    this.enemyAudio.update(dt, nearest, this.threat);
  }

  checkStory() {
    const f = this.story.flags, p = this.player.pos;
    if (!f.gate && p.z < -11) {
      f.gate = true; this.story.chapter = 2; this.director.onGate();
      this.refreshObjectives(); this.ui.card(CHAPTERS[2].title, CHAPTERS[2].sub); this.save();
    }
    if (f.power && !f.lobby && Math.abs(p.x) < 6.5 && p.z < -97 && p.z > -103.5) {
      f.lobby = true; this.refreshObjectives(); this.ui.toast('Checkpoint saved'); this.save();
    }
  }

  frame() {
    const cpu0 = performance.now(), rawDt = this.clock.getDelta(), dt = Math.min(rawDt, 0.05); this.time += dt;
    this.noiseBoost = Math.max(0, this.noiseBoost - dt * 4);
    if (this.state === 'playing') {
      this.player.update(dt, this.time);
      this.checkStory();
      const it = this.nearest(); this.ui.prompt(it ? this.labelFor(it) : ''); this.world.highlight(it);
      this.ui.hud(this.player);
    } else if (this.state === 'hidden') {
      const pl = this.player, sp = this.hiddenIn;
      pl.yaw = sp.yaw + Math.max(-0.6, Math.min(0.6, pl.yaw - sp.yaw));
      pl.pitch = Math.max(-0.5, Math.min(0.5, pl.pitch));
      this.camera.position.copy(sp.pos); this.camera.rotation.set(pl.pitch, pl.yaw, 0, 'YXZ');
      this.ui.prompt('Leave hiding spot'); this.ui.hud(pl);
    }
    if (LIVE.includes(this.state)) {
      this.updateEnemies(dt); supplyTick(this, dt);
      this.director.update(dt); this.scares.update(dt);
      const hunting = this.enemies.some(e => e.state === 'chase' || e.state === 'investigate' || e.state === 'search');
      this.ambience.update(dt, this.player.pos.x, this.player.pos.z, hunting, this.director.intensity, inAnyHouse(this.player.pos.x, this.player.pos.z));
    }
    if (this.shake > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake * 0.12;
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.12;
      this.camera.rotation.z = (Math.random() - 0.5) * this.shake * 0.08;
      this.shake = Math.max(0, this.shake - dt * 1.4);
    }
    this.world.update(dt, this.player.pos, this.time);
    if (this.world.takeThunder(this.time)) this.audio.burst(180, 3.2, 0.55);   // distant thunder after lightning
    this.audio.lx = this.camera.position.x; this.audio.lz = this.camera.position.z;
    this.audio.update(this.camera, this.time, this.player.pos);
    this.renderer.render(this.scene, this.camera);
    if (this.settings.perf) {   // readout: frame interval from the clock, cpu time inside frame(), draw calls from the renderer
      this.perf.record(rawDt, performance.now() - cpu0); this.perfT -= rawDt;
      if (this.perfT <= 0) { this.perfT = 0.5; const i = this.renderer.info, el = document.getElementById('perf'); if (el) el.textContent = formatPerf(this.perf.snapshot(), { calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures }, this.settings.gfx); }
    }
  }
}