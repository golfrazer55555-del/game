// 효과음 (Web Audio 합성, 음원 파일 없음)
export class Audio {
  constructor() { this.ctx = null; this.vol = 0.5; this.muted = false; }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.vol;
    this.master.connect(this.ctx.destination);
  }
  tone(freq, dur, type = 'square', vol = 0.2, slide = 0, delay = 0, vib = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    if (vib) {
      const l = this.ctx.createOscillator(), lg = this.ctx.createGain();
      l.frequency.value = vib; lg.gain.value = freq * 0.06;
      l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur);
    }
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur, vol = 0.2, freq = 800) {
    if (!this.ctx || this.muted) return;
    const n = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = this.ctx.createBufferSource(); s.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start();
  }
  play(name) {
    switch (name) {
      case 'dig': this.noise(0.08, 0.25, 600); break;
      case 'break': this.noise(0.18, 0.35, 900); break;
      case 'place': this.noise(0.07, 0.3, 400); this.tone(140, 0.06, 'sine', 0.15); break;
      case 'till': this.noise(0.12, 0.3, 500); break;
      case 'water': this.noise(0.3, 0.12, 2500); break;
      case 'plant': this.tone(500, 0.06, 'sine', 0.12); this.tone(700, 0.06, 'sine', 0.1, 0, 0.05); break;
      case 'pickup': this.tone(880, 0.06, 'square', 0.08); this.tone(1320, 0.08, 'square', 0.07, 0, 0.05); break;
      case 'coin': this.tone(990, 0.07, 'square', 0.08); this.tone(1480, 0.15, 'square', 0.08, 0, 0.07); break;
      case 'heart': this.tone(660, 0.1, 'sine', 0.12); this.tone(880, 0.14, 'sine', 0.12, 0, 0.08); break;
      case 'tame': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.14, 0, i * 0.09)); break;
      case 'birth': [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.13, 0, i * 0.1)); break;
      case 'quest': [523, 784, 1046].forEach((f, i) => this.tone(f, 0.2, 'square', 0.07, 0, i * 0.1)); break;
      case 'chicken': this.tone(1100, 0.07, 'square', 0.05, 300); this.tone(1200, 0.09, 'square', 0.05, -200, 0.09); break;
      case 'sheep': this.tone(340, 0.5, 'sawtooth', 0.05, -40, 0, 14); break;
      case 'cow': this.tone(130, 0.8, 'sawtooth', 0.07, -30, 0, 3); break;
      case 'deny': this.tone(200, 0.12, 'square', 0.07, -60); break;
      case 'click': this.tone(700, 0.03, 'square', 0.05); break;
      case 'chat': this.tone(880, 0.05, 'sine', 0.08); this.tone(1175, 0.08, 'sine', 0.07, 0, 0.06); break;
      case 'bark': this.tone(560, 0.07, 'sawtooth', 0.09, -260); this.noise(0.05, 0.12, 1200); this.tone(520, 0.09, 'sawtooth', 0.08, -260, 0.15); break;
      case 'splash': this.noise(0.3, 0.28, 1800); this.tone(260, 0.12, 'sine', 0.06, -120); break;
      case 'cast': this.noise(0.12, 0.12, 3000); this.tone(900, 0.12, 'sine', 0.05, -500); break;
      case 'bite': this.tone(1400, 0.05, 'square', 0.08); this.tone(1400, 0.05, 'square', 0.08, 0, 0.09); break;
      case 'fish': [659, 880, 1175].forEach((f, i) => this.tone(f, 0.12, 'triangle', 0.12, 0, i * 0.07)); break;
      case 'sizzle': this.noise(0.6, 0.12, 5000); this.tone(220, 0.3, 'triangle', 0.05, 0, 0.1); break;
    }
  }
}
