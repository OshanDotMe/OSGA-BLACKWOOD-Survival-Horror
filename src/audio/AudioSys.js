// Procedural audio. Generated/recorded samples replace these in the asset phase.
export class AudioSys {
  constructor() { this.ctx = null; this.vol = 0.8; this.nextCreak = 0; this.humNode = null; }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    this.ctx = new C();
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = this.vol; this.master.connect(c.destination);
    this.amb = c.createGain(); this.amb.connect(this.master);   // wind, rain and drone go through here so they can be muted together
    this.noiseBuf = this.makeNoise(2);

    const wind = c.createBufferSource(); wind.buffer = this.noiseBuf; wind.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.6;
    const wg = c.createGain(); wg.gain.value = 0.12;
    const lfo = c.createOscillator(); lfo.frequency.value = 0.12;
    const lfoG = c.createGain(); lfoG.gain.value = 0.07;
    lfo.connect(lfoG); lfoG.connect(wg.gain); lfo.start();
    wind.connect(bp); bp.connect(wg); wg.connect(this.amb); wind.start();

    const rain = c.createBufferSource(); rain.buffer = this.noiseBuf; rain.loop = true;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3000;
    const rg = c.createGain(); rg.gain.value = 0.05;
    rain.connect(hp); hp.connect(rg); rg.connect(this.amb); rain.start();

    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = 48;
    const og = c.createGain(); og.gain.value = 0.06; o.connect(og); og.connect(this.amb); o.start();

    this.panner = this.makePanner();
  }

  makePanner() {
    const p = this.ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse';
    p.refDistance = 8; p.rolloffFactor = 1.2; p.connect(this.master); return p;
  }

  makeNoise(sec) {
    const c = this.ctx, b = c.createBuffer(1, c.sampleRate * sec, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; }

  burst(freq, dur, gain) {
    if (!this.ctx) return;
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
    const g = c.createGain(); g.gain.setValueAtTime(gain, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(0, Math.random() * 1.5, dur + 0.05);
  }

  step(sprint, crouch) { this.burst(sprint ? 900 : 600, crouch ? 0.07 : 0.11, crouch ? 0.08 : sprint ? 0.3 : 0.2); }
  click() { this.burst(2500, 0.03, 0.25); }
  pickup() { this.burst(1800, 0.2, 0.2); }
  locked() { this.burst(1500, 0.05, 0.3); setTimeout(() => this.burst(1200, 0.05, 0.3), 120); }

  // Door creak: a falling saw tone through a band-pass
  creak() {
    if (!this.ctx) return;
    const c = this.ctx, o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(140, c.currentTime); o.frequency.exponentialRampToValueAtTime(70, c.currentTime + 0.9);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 8;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.18, c.currentTime + 0.15); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 1);
    o.connect(f); f.connect(g); g.connect(this.master); o.start(); o.stop(c.currentTime + 1.05);
  }

  // Generator hum, positioned in the world
  hum(on, pos) {
    if (!this.ctx) return;
    if (!on) { if (this.humNode) { try { this.humNode.stop(); } catch (e) {} this.humNode = null; } return; }
    if (this.humNode) return;
    const c = this.ctx, p = this.makePanner();
    p.refDistance = 4;
    p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z;
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 55;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220;
    const g = c.createGain(); g.gain.value = 0.35;
    o.connect(f); f.connect(g); g.connect(p); o.start(); this.humNode = o;
  }

  clang(x, y, z) {
    if (!this.ctx) return;
    const c = this.ctx;
    this.panner.positionX.value = x; this.panner.positionY.value = y; this.panner.positionZ.value = z;
    const o = c.createOscillator(); o.type = 'square'; o.frequency.value = 180 + Math.random() * 120;
    const g = c.createGain(); g.gain.setValueAtTime(0.35, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 1.6);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 6;
    o.connect(f); f.connect(g); g.connect(this.panner); o.start(); o.stop(c.currentTime + 1.7);
  }

  update(camera, t, playerPos) {
    if (!this.ctx) return;
    const l = this.ctx.listener, p = camera.position, e = camera.matrixWorld.elements;
    if (l.positionX) {
      l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z;
      l.forwardX.value = -e[8]; l.forwardY.value = -e[9]; l.forwardZ.value = -e[10];
      l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
    }
    if (t > this.nextCreak) {
      this.nextCreak = t + 18 + Math.random() * 25;
      const a = Math.random() * Math.PI * 2, r = 25 + Math.random() * 30;
      this.clang(playerPos.x + Math.cos(a) * r, 2, playerPos.z + Math.sin(a) * r);
    }
  }
}