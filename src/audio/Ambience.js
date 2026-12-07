// Positional ambient horror sounds (footsteps, knocking, scratching, creaks, screams, whispers, breathing, slams, crashes)
// plus sudden silence. All synthesised; replaced by recorded samples later if wanted.
const rnd = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, t) => a + (b - a) * t;

export class Ambience {
  constructor(audio) { this.a = audio; this.reset(); }
  reset() { this.next = 18; this.last = ''; }
  get ok() { return !!(this.a.ctx && this.a.noiseBuf); }

  P(x, y, z, ref = 4) {
    const p = this.a.ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = 1.3;
    p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; p.connect(this.a.master); return p;
  }
  noise(dest, { type = 'bandpass', freq = 800, q = 1, dur = 0.2, gain = 0.2, delay = 0, sweep = null, trem = 0 }) {
    const c = this.a.ctx, t0 = c.currentTime + delay, s = c.createBufferSource(); s.buffer = this.a.noiseBuf;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t0); if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t0 + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(0.03, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    if (trem) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = trem; lg.gain.value = gain * 0.6; l.connect(lg); lg.connect(g.gain); l.start(t0); l.stop(t0 + dur + 0.05); }
    s.connect(f); f.connect(g); g.connect(dest); s.start(t0, Math.random() * 1.5, dur + 0.05);
  }
  osc(dest, { wave = 'sine', f0 = 100, f1 = null, dur = 0.2, gain = 0.2, delay = 0, filt = null, vib = 0 }) {
    const c = this.a.ctx, t0 = c.currentTime + delay, o = c.createOscillator(); o.type = wave;
    o.frequency.setValueAtTime(f0, t0); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = vib; lg.gain.value = f0 * 0.04; l.connect(lg); lg.connect(o.frequency); l.start(t0); l.stop(t0 + dur + 0.05); }
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(0.08, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let node = o; if (filt) { const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = filt; f.Q.value = 3; o.connect(f); node = f; }
    node.connect(g); g.connect(dest); o.start(t0); o.stop(t0 + dur + 0.05);
  }

  play(type, x, y, z, o = {}) {
    if (!this.ok) return;
    const P = (ref) => this.P(x, y, z, ref);
    switch (type) {
      case 'knock': { const p = P(4), n = o.n || 2 + ((Math.random() * 3) | 0); for (let i = 0; i < n; i++) { const d = i * rnd(0.3, 0.45) + (i > 1 ? 0.3 : 0); this.osc(p, { f0: 150, f1: 70, dur: 0.12, gain: 0.7, delay: d }); this.noise(p, { type: 'lowpass', freq: 700, dur: 0.08, gain: 0.5, delay: d }); } break; }
      case 'scratch': this.noise(P(4), { freq: 2600, q: 4, dur: rnd(1.2, 2), gain: 0.3, trem: 15, sweep: 1700 }); break;
      case 'creak': { const p = P(3); this.osc(p, { wave: 'sawtooth', f0: rnd(110, 150), f1: rnd(60, 80), dur: rnd(0.5, 0.9), gain: 0.25, filt: 500 }); break; }
      case 'steps': { const p = P(6), n = o.n || 5, dx = o.dx || 0, dz = o.dz || 0, c = this.a.ctx; for (let i = 0; i < n; i++) { const t = c.currentTime + i * 0.55; p.positionX.setValueAtTime(x + dx * i, t); p.positionZ.setValueAtTime(z + dz * i, t); this.noise(p, { type: 'lowpass', freq: 420, dur: 0.14, gain: o.gain || 0.7, delay: i * 0.55 }); } break; }
      case 'scream': { const p = P(25), d = rnd(1.8, 2.6); this.osc(p, { wave: 'sawtooth', f0: 400, f1: 900, dur: d * 0.45, gain: 0.5, filt: 1000, vib: 7 }); this.osc(p, { wave: 'sawtooth', f0: 900, f1: 480, dur: d * 0.55, gain: 0.45, filt: 900, vib: 8, delay: d * 0.45 }); this.noise(p, { freq: 2200, q: 1, dur: d, gain: 0.12 }); break; }
      case 'whisper': { const p = P(2); this.noise(p, { freq: 3600, q: 2, dur: 1.6, gain: 0.22, trem: 9 }); this.noise(p, { freq: 2400, q: 2, dur: 1.2, gain: 0.15, trem: 6, delay: 0.5 }); break; }
      case 'breath': this.noise(P(2), { freq: 380, q: 1.2, dur: 2.4, gain: 0.4, trem: 0.7 }); break;
      case 'slam': { const p = P(5); this.osc(p, { f0: 90, f1: 35, dur: 0.4, gain: 1 }); this.noise(p, { type: 'lowpass', freq: 800, dur: 0.3, gain: 0.8 }); break; }
      case 'crash': { const p = P(5); this.noise(p, { type: 'highpass', freq: 1500, dur: 0.5, gain: 0.6 }); this.osc(p, { wave: 'square', f0: 240, f1: 160, dur: 0.6, gain: 0.25, filt: 900 }); this.noise(p, { type: 'lowpass', freq: 900, dur: 0.3, gain: 0.6 }); break; }
    }
  }

  // everything ambient drops away (wind, rain, drone), a thin ringing remains, then it all swells back
  silence(sec) {
    if (!this.ok || !this.a.amb) return;
    const c = this.a.ctx, g = this.a.amb.gain, t = c.currentTime;
    g.cancelScheduledValues(t); g.setTargetAtTime(0.02, t, 0.1); g.setTargetAtTime(1, t + sec, 0.7);
    this.osc(this.a.master, { f0: 6500, dur: sec, gain: 0.012 });
  }

  // x, z: player position; alert: creature is hunting; I: intensity 0..1; inside: player is in a house
  update(dt, x, z, alert, I, inside) {
    if (!this.ok) return;
    this.next -= dt; if (this.next > 0) return;
    if (alert) { this.next = 3; return; }
    this.next = rnd(0.6, 1.4) * lerp(28, 12, I);
    const W = { steps: 3, scratch: z < -12 ? 2 : 0.5, knock: z < -12 ? 2 : 0.5, creak: inside ? 4 : 1.5, scream: I > 0.3 ? 1.2 : 0, whisper: I > 0.4 ? 1 : 0, breath: I > 0.5 ? 0.8 : 0, slam: 1 };
    let tot = 0; for (const k in W) { if (k === this.last) W[k] = 0; tot += W[k]; }
    let r = Math.random() * tot, type = 'steps'; for (const k in W) { r -= W[k]; if (r <= 0) { type = k; break; } }
    this.last = type;
    const a = rnd(0, 6.283), dist = { steps: rnd(25, 40), scratch: rnd(6, 14), knock: rnd(6, 14), creak: rnd(3, 7), scream: rnd(60, 90), whisper: rnd(2, 4), breath: rnd(3, 6), slam: rnd(15, 25) }[type];
    const px = x + Math.cos(a) * dist, pz = z + Math.sin(a) * dist;
    this.play(type, px, type === 'scream' ? 5 : 1.5, pz, type === 'steps' ? { n: 4 + ((Math.random() * 4) | 0), dx: -Math.sin(a) * 1.2, dz: Math.cos(a) * 1.2, gain: 0.6 } : {});
  }
}
