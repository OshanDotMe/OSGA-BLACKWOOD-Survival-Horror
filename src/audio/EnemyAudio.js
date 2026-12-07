// Positional enemy sounds, heartbeat and breathing. Procedural placeholders until recorded/generated samples exist.
export class EnemyAudio {
  constructor(audio) { this.a = audio; this.panner = null; this.bg = null; this.nextBeat = 0; this.t = 0; this.breathSrc = null; }

  ensure() {
    const a = this.a;
    if (!a.ctx || this.panner) return;
    const c = a.ctx;
    this.panner = a.makePanner(); this.panner.refDistance = 3;
    this.breathSrc = c.createBufferSource(); this.breathSrc.buffer = a.noiseBuf; this.breathSrc.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 280; bp.Q.value = 1.2;
    this.bg = c.createGain(); this.bg.gain.value = 0;
    this.breathSrc.connect(bp); bp.connect(this.bg); this.bg.connect(this.panner); this.breathSrc.start();
  }

  setPos(p) {
    if (!this.panner) return;
    this.panner.positionX.value = p.x; this.panner.positionY.value = 1.5; this.panner.positionZ.value = p.z;
  }

  thump(freq, dur, gain) {
    const c = this.a.ctx; if (!c) return;
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(freq, c.currentTime);
    o.frequency.exponentialRampToValueAtTime(freq * 0.5, c.currentTime + dur);
    const g = c.createGain(); g.gain.setValueAtTime(gain, c.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    o.connect(g); g.connect(this.a.master); o.start(); o.stop(c.currentTime + dur + 0.02);
  }

  roar() {
    const c = this.a.ctx; if (!c || !this.panner) return;
    const o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(110, c.currentTime); o.frequency.exponentialRampToValueAtTime(38, c.currentTime + 1.2);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.7, c.currentTime + 0.1); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 1.3);
    o.connect(f); f.connect(g); g.connect(this.panner); o.start(); o.stop(c.currentTime + 1.4);
  }

  step() {
    const c = this.a.ctx; if (!c || !this.panner) return;
    const s = c.createBufferSource(); s.buffer = this.a.noiseBuf;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 350;
    const g = c.createGain(); g.gain.setValueAtTime(0.9, c.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.18);
    s.connect(f); f.connect(g); g.connect(this.panner); s.start(0, Math.random() * 1.5, 0.2);
  }

  hit() { this.thump(70, 0.35, 0.9); this.a.burst(900, 0.2, 0.5); }

  // enemy: nearest Enemy or null; threat: 0..1
  update(dt, enemy, threat) {
    this.ensure();
    const c = this.a.ctx; if (!c) return;
    this.t += dt;
    if (enemy) {
      this.setPos(enemy.pos);
      const d = Math.hypot(enemy.pos.x - this.a.lx, enemy.pos.z - this.a.lz);
      const base = enemy.state === 'chase' ? 0.5 : 0.18;
      this.bg.gain.value = d < 30 ? base * (0.6 + 0.4 * Math.sin(this.t * (enemy.state === 'chase' ? 6 : 2.2))) : 0;
    } else if (this.bg) this.bg.gain.value = 0;
    if (threat > 0.05 && this.t > this.nextBeat) {
      const bpm = 55 + threat * 95, g = 0.15 + threat * 0.45;
      this.thump(60, 0.14, g); setTimeout(() => this.thump(50, 0.12, g * 0.6), 170);
      this.nextBeat = this.t + 60 / bpm;
    }
  }

  reset() { if (this.bg) this.bg.gain.value = 0; }
}
