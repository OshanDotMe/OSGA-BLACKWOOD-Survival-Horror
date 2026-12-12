import { Save } from '../save/Save.js';
import { SUPPLY, supplyCount } from '../core/Supplies.js';

const $ = id => document.getElementById(id);

export class UI {
  constructor(game) {
    this.g = game; this.settingsFrom = 'menu';
    $('btnNew').onclick = () => game.start(false);
    $('btnContinue').onclick = () => game.start(true);
    $('btnSettings').onclick = () => this.openSettings('menu');
    $('btnResume').onclick = () => game.resume();
    $('btnSave').onclick = () => { this.toast(game.save() ? 'Game saved' : 'Save failed'); };
    $('btnPSettings').onclick = () => this.openSettings('pause');
    $('btnQuit').onclick = () => game.quitToMenu();
    $('btnBack').onclick = () => { this.show('settings', false); this.show(this.settingsFrom, true); };
    $('btnFull').onclick = () => {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen().catch(() => this.toast('Fullscreen was blocked by the browser'));
    };
    const s = game.settings;
    $('setSens').value = s.sens; $('setVol').value = s.vol; $('setGfx').value = s.gfx;
    $('setSens').oninput = e => { s.sens = +e.target.value; this.apply(); };
    $('setVol').oninput = e => { s.vol = +e.target.value; this.apply(); };
    $('setGfx').onchange = e => { s.gfx = e.target.value; this.apply(); };
    this.refreshMenu();
    const c = document.createElement('canvas'); c.width = c.height = 160;
    const g = c.getContext('2d'), d = g.createImageData(160, 160);
    for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0);
    $('grain').style.backgroundImage = `url(${c.toDataURL()})`;
  }

  apply() { Save.saveSettings(this.g.settings); this.g.applySettings(); }
  refreshMenu() { $('btnContinue').disabled = !Save.hasSave(); }
  show(id, on) { $(id).classList.toggle('hidden', !on); }
  openSettings(from) { this.settingsFrom = from; this.show(from, false); this.show('settings', true); }

  showMenu() { ['pause', 'settings', 'hud', 'doc', 'inventory'].forEach(i => this.show(i, false)); this.refreshMenu(); this.show('menu', true); }
  showPause(on) { this.show('pause', on); if (!on) this.show('settings', false); }
  showHud(on) { this.show('hud', on); }
  loading(on) { this.show('loading', on); }

  card(title, sub) {
    const el = $('card'); el.querySelector('h1').textContent = title; el.querySelector('p').textContent = sub;
    el.classList.remove('hidden'); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    clearTimeout(this._ct); this._ct = setTimeout(() => el.classList.add('hidden'), 5000);
  }
  toast(msg) { const t = $('toast'); t.textContent = msg; clearTimeout(this._tt); this._tt = setTimeout(() => t.textContent = '', 2600); }
  prompt(msg) { $('prompt').textContent = msg ? `[E] ${msg}` : ''; }

  // Objective tracker: completed entries stay visible but struck through and dimmed
  objectives(list) {
    const box = $('objective'); box.innerHTML = '';
    list.slice(-4).forEach(o => {
      const d = document.createElement('div');
      d.textContent = o.t;
      d.style.margin = '0 0 4px';
      if (o.d) { d.style.textDecoration = 'line-through'; d.style.opacity = '0.4'; }
      box.appendChild(d);
    });
  }

  hud(p) {
    $('hp').style.width = p.health + '%'; $('st').style.width = p.stamina + '%'; $('bt').style.width = p.battery + '%';
    this.supplyHud();
  }

  supplyHud() {   // always-visible supply counts (from SUPPLY and game.inv); redrawn only when something changed
    const inv = this.g.inv; if (!inv) return;
    const key = Object.keys(SUPPLY).map(id => supplyCount(inv, id)).join(',') + '|' + inv.batteries;
    if (key === this._sk) return; this._sk = key;
    const box = $('supplies'); box.innerHTML = '';
    for (const [id, sp] of Object.entries(SUPPLY)) {
      const n = supplyCount(inv, id), sEl = document.createElement('span');
      sEl.textContent = `${sp.name} ${n}`; if (!n) sEl.className = 'none'; box.appendChild(sEl);
    }
    const h = document.createElement('small'); h.textContent = '[H] heal  [Tab] inventory'; box.appendChild(h);
  }

  refreshInventory() { if (this._inv) this.showInventory(true, ...this._inv); }   // keeps the open inventory in step after using a supply

  showDoc(doc) { if (doc) { $('doc').querySelector('h2').textContent = doc.title; $('doc').querySelector('p').textContent = doc.text; } this.show('doc', !!doc); }

  showInventory(on, inv, docs, itemNames) {
    this.show('inventory', on);
    if (!on) { this._inv = null; return; }
    this._inv = [inv, docs, itemNames];
    const items = $('invItems'); items.innerHTML = '';
    const b = document.createElement('button');
    b.textContent = `Battery x${inv.batteries} (use)`; b.disabled = inv.batteries < 1 || this.g.player.battery > 95;
    b.onclick = () => { this.g.useBattery(); this.showInventory(true, inv, docs, itemNames); };
    items.appendChild(b);
    for (const [id, sp] of Object.entries(SUPPLY)) {   // one button per supply type, straight from the SUPPLY table
      const n = supplyCount(inv, id), mk = document.createElement('button');
      mk.textContent = `${sp.name} x${n}/${sp.cap} (use, ${sp.desc})`;
      mk.disabled = n < 1 || 100 - this.g.player.health < sp.minMissing || !!(sp.over && this.g.regen);
      mk.onclick = () => { this.g.useSupply(id); };
      items.appendChild(mk);
    }
    inv.items.forEach(id => {
      const x = document.createElement('button'); x.textContent = itemNames[id] || id; x.disabled = true;
      items.appendChild(x);
    });
    const dd = $('invDocs'); dd.innerHTML = ''; $('invText').textContent = inv.docs.length ? '' : 'No documents yet.';
    inv.docs.forEach(id => {
      const x = document.createElement('button'); x.textContent = docs[id].title;
      x.onclick = () => { $('invText').textContent = docs[id].text; };
      dd.appendChild(x);
    });
  }
}