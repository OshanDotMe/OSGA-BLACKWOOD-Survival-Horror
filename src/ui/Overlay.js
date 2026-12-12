import { Save } from '../save/Save.js';

// Damage flash, threat vignette, hiding slats and the death screen. Built in JS so no markup changes are needed.
export class Overlay {
  constructor(game) {
    this.g = game;
    const mk = css => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;pointer-events:none;' + css; document.body.appendChild(d); return d; };
    this.threatEl = mk('z-index:4;opacity:0;background:radial-gradient(ellipse at center,transparent 40%,rgba(90,0,0,.8) 100%)');
    this.flashEl = mk('z-index:6;opacity:0;background:rgba(150,10,10,.55)');
    this.healEl = mk('z-index:5;opacity:0;background:radial-gradient(ellipse at center,rgba(90,200,120,.10) 30%,rgba(70,190,110,.45) 100%)');
    this.slats = mk('z-index:3;display:none;background:repeating-linear-gradient(90deg,rgba(0,0,0,.93) 0 14px,transparent 14px 20px)');
    this.death = mk('z-index:40;display:none;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:rgba(0,0,0,.93);pointer-events:auto');
    const h = document.createElement('h1'); h.textContent = 'You did not make it out.'; h.style.fontSize = 'clamp(30px,5vw,60px)';
    const p = document.createElement('p'); p.style.cssText = 'color:#8d8a80;font-style:italic;margin:0 0 20px'; p.textContent = 'Something in Blackwood heard you.';
    const btn = (label, fn) => { const b = document.createElement('button'); b.textContent = label; b.onclick = fn; this.death.appendChild(b); return b; };
    this.death.append(h, p);
    this.retry = btn('Retry from checkpoint', () => game.start(Save.hasSave()));
    btn('Quit to Menu', () => game.quitToMenu());
  }

  setThreat(v) { this.threatEl.style.opacity = String(Math.min(1, v)); }
  setHidden(on) { this.slats.style.display = on ? 'block' : 'none'; }
  flash() {
    const e = this.flashEl; e.style.transition = 'none'; e.style.opacity = '1';
    requestAnimationFrame(() => { e.style.transition = 'opacity .7s'; e.style.opacity = '0'; });
  }
  heal() {   // soft green pulse when a supply is used
    const e = this.healEl; e.style.transition = 'none'; e.style.opacity = '1';
    requestAnimationFrame(() => { e.style.transition = 'opacity .9s ease-out'; e.style.opacity = '0'; });
  }
  showDeath() { this.death.style.display = 'flex'; this.retry.focus(); }
  reset() { this.death.style.display = 'none'; this.slats.style.display = 'none'; this.threatEl.style.opacity = '0'; this.flashEl.style.opacity = '0'; this.healEl.style.opacity = '0'; }
}