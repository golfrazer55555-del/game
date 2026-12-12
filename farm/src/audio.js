// 소리 (Web Audio 합성, 음원 파일 없음). 잔잔한 힐링 게임이라 모든 소리는 부드럽고 작게.
// 세 갈래: 효과음 · 음악(천천히 흐르는 오르골·피아노 같은 소리) · 자연 소리(새·풀벌레·비)
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12); // MIDI 번호 → 주파수

// 음악: 낮에는 C장조 5음 음계, 밤에는 A단조 5음 음계를 낮게, 더 드문드문
const DAY_SCALE = [60, 62, 64, 67, 69, 72, 74, 76];
const NIGHT_SCALE = [57, 60, 62, 64, 67, 69, 72];
const DAY_CHORDS = [[48, 55, 64], [45, 52, 60], [41, 48, 57], [43, 50, 59], [48, 55, 64], [41, 48, 57], [43, 50, 62], [48, 55, 64]];
const NIGHT_CHORDS = [[45, 52, 60], [41, 48, 57], [48, 55, 64], [43, 50, 59]];

export class Audio {
  constructor() {
    this.ctx = null; this.muted = false;
    this.vol = { sfx: 0.7, music: 0.45, amb: 0.5 };
    this.musicT = 3; this.ambT = 2; this.bar = 0;
    this.env = { day: 1, rain: 0, playing: false };
  }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 1;
    // 너무 큰 소리가 갑자기 나지 않게
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 4;
    this.master.connect(comp); comp.connect(c.destination);
    this.sfx = c.createGain(); this.music = c.createGain(); this.amb = c.createGain();
    this.sfx.connect(this.master); this.music.connect(this.master); this.amb.connect(this.master);
    // 음악에 메아리 (멀리 퍼지는 느낌)
    const d = c.createDelay(1); d.delayTime.value = 0.42;
    const fb = c.createGain(); fb.gain.value = 0.32;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
    this.echo = c.createGain(); this.echo.gain.value = 0.5;
    this.echo.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(this.music);
    // 빗소리: 계속 흐르는 거른 소음
    const n = c.sampleRate * 2, buf = c.createBuffer(1, n, c.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    const rf = c.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 1400;
    this.rainG = c.createGain(); this.rainG.gain.value = 0;
    src.connect(rf); rf.connect(this.rainG); this.rainG.connect(this.amb);
    src.start();
    // 앱을 내리거나 다른 탭으로 가면 소리를 멈춘다
    document.addEventListener('visibilitychange', () => { if (document.hidden) c.suspend(); else c.resume(); });
    this.applyVol();
  }
  // vol: { sfx, music, amb } (0~1)
  setVolume(v, muted) {
    Object.assign(this.vol, v || {});
    if (muted !== undefined) this.muted = !!muted;
    this.applyVol();
  }
  applyVol() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : 1, t, 0.05);
    this.sfx.gain.setTargetAtTime(this.vol.sfx, t, 0.05);
    this.music.gain.setTargetAtTime(this.vol.music * 0.8, t, 0.3);
    this.amb.gain.setTargetAtTime(this.vol.amb, t, 0.3);
  }
  get live() { return this.ctx && !this.muted && this.ctx.state === 'running'; }

  // 소리 하나. o: { type, vol, slide, delay, vib, at(어택), bus, echo }
  tone(freq, dur, type = 'sine', vol = 0.2, slide = 0, delay = 0, vib = 0, bus = null, at = 0.01, echo = 0) {
    if (!this.live) return;
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    if (vib) {
      const l = c.createOscillator(), lg = c.createGain();
      l.frequency.value = vib; lg.gain.value = freq * 0.04;
      l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur);
    }
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + at);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(bus || this.sfx);
    if (echo) { const e = c.createGain(); e.gain.value = echo; g.connect(e); e.connect(this.echo); }
    o.start(t); o.stop(t + dur + 0.05);
  }
  noise(dur, vol = 0.2, freq = 800, delay = 0, bus = null, type = 'lowpass') {
    if (!this.live) return;
    const c = this.ctx, t = c.currentTime + delay;
    const n = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, n, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    const s = c.createBufferSource(); s.buffer = buf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = c.createGain(); g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(bus || this.sfx);
    s.start(t);
  }
  // 종소리처럼 맑은 음 (기본음 + 옅은 배음)
  bell(freq, delay = 0, vol = 0.08, dur = 0.9, bus = null) {
    this.tone(freq, dur, 'sine', vol, 0, delay, 0, bus, 0.006, 0.4);
    this.tone(freq * 2, dur * 0.5, 'sine', vol * 0.25, 0, delay, 0, bus, 0.004);
  }

  // 효과음. near: 0~1 (멀리 있는 동물은 작게)
  play(name, near = 1) {
    if (!this.live) return;
    switch (name) {
      case 'dig': this.noise(0.08, 0.18, 500); break;
      case 'break': this.noise(0.16, 0.22, 700); this.tone(180, 0.1, 'sine', 0.06, -60); break;
      case 'place': this.noise(0.06, 0.18, 380); this.tone(150, 0.08, 'sine', 0.1); break;
      case 'till': this.noise(0.12, 0.2, 450); break;
      case 'water': this.noise(0.35, 0.08, 2200); this.tone(900, 0.12, 'sine', 0.025, -300, 0.05); break;
      case 'plant': this.tone(520, 0.12, 'sine', 0.08); this.tone(780, 0.14, 'sine', 0.06, 0, 0.06); break;
      case 'pickup': this.bell(1046, 0, 0.05, 0.25); this.bell(1318, 0.06, 0.045, 0.3); break;
      case 'harvest': this.tone(392, 0.14, 'triangle', 0.07, 80); this.bell(784, 0.05, 0.05, 0.35); break;
      case 'coin': this.bell(1318, 0, 0.06, 0.3); this.bell(1760, 0.08, 0.05, 0.5); break;
      case 'heart': this.bell(659, 0, 0.06, 0.4); this.bell(880, 0.1, 0.06, 0.5); break;
      case 'tame': [523, 659, 784, 1046].forEach((f, i) => this.bell(f, i * 0.12, 0.06, 0.7)); break;
      case 'birth': [784, 988, 1175, 1568].forEach((f, i) => this.bell(f, i * 0.13, 0.055, 0.8)); break;
      case 'quest': [523, 659, 784, 1046].forEach((f, i) => this.bell(f, i * 0.1, 0.05, 0.6)); break;
      case 'gift': [784, 988, 1175].forEach((f, i) => this.bell(f, i * 0.09, 0.055, 0.7)); break;
      case 'shutter': this.noise(0.05, 0.12, 3000, 0, null, 'highpass'); this.noise(0.06, 0.1, 2500, 0.08, null, 'highpass'); break;
      case 'chicken': this.tone(900, 0.08, 'triangle', 0.035 * near, 200); this.tone(1000, 0.1, 'triangle', 0.035 * near, -150, 0.1); break;
      case 'duck': this.tone(420, 0.11, 'sawtooth', 0.012 * near, -80); this.tone(400, 0.12, 'sawtooth', 0.012 * near, -90, 0.16); break;
      case 'sheep': this.tone(330, 0.55, 'triangle', 0.045 * near, -30, 0, 9); break;
      case 'cow': this.tone(140, 0.9, 'triangle', 0.07 * near, -25, 0, 3); break;
      case 'pig': this.tone(180, 0.16, 'triangle', 0.05 * near, 60, 0, 25); this.tone(200, 0.12, 'triangle', 0.04 * near, 40, 0.2, 25); break;
      case 'rabbit': this.tone(1600, 0.05, 'sine', 0.02 * near, 300); break;
      case 'alpaca': this.tone(620, 0.35, 'sine', 0.03 * near, 120, 0, 6); break;
      case 'goat': this.tone(420, 0.45, 'triangle', 0.04 * near, -20, 0, 14); break;
      case 'goose': this.tone(520, 0.14, 'sawtooth', 0.014 * near, -60); this.tone(560, 0.14, 'sawtooth', 0.014 * near, -60, 0.18); break;
      case 'peacock': this.tone(1100, 0.22, 'triangle', 0.03 * near, 500); this.tone(1300, 0.3, 'triangle', 0.025 * near, 400, 0.26); break;
      case 'deny': this.tone(260, 0.14, 'sine', 0.07, -50); break;
      case 'click': this.tone(880, 0.04, 'sine', 0.04); break;
      case 'chat': this.bell(880, 0, 0.04, 0.25); this.bell(1175, 0.07, 0.035, 0.3); break;
      case 'bark': this.tone(520, 0.08, 'triangle', 0.07, -200); this.tone(500, 0.1, 'triangle', 0.06, -200, 0.16); break;
      case 'splash': this.noise(0.35, 0.16, 1500); this.tone(300, 0.14, 'sine', 0.04, -120); break;
      case 'cast': this.noise(0.12, 0.08, 2600); this.tone(900, 0.14, 'sine', 0.03, -400); break;
      case 'bite': this.bell(1175, 0, 0.06, 0.15); this.bell(1175, 0.12, 0.06, 0.2); break;
      case 'fish': [659, 880, 1175].forEach((f, i) => this.bell(f, i * 0.08, 0.06, 0.5)); break;
      case 'sizzle': this.noise(0.6, 0.06, 4500); this.tone(220, 0.3, 'sine', 0.03, 0, 0.1); break;
    }
  }

  // ───── 음악·자연 소리 (매 프레임) ─────
  // env: { day: 낮 밝기 0~1, rain: 0~1, playing }
  update(dt, env) {
    if (env) Object.assign(this.env, env);
    if (!this.live) return;
    const e = this.env, t = this.ctx.currentTime;
    this.rainG.gain.setTargetAtTime(e.rain * 0.05, t, 1.5);
    if (!e.playing) return;
    this.musicT -= dt;
    if (this.musicT <= 0) this.musicT = this.phrase();
    this.ambT -= dt;
    if (this.ambT <= 0) this.ambT = this.ambience();
  }
  // 음악 한 마디 (4박). 몇 마디 흐르고 나면 한동안 쉰다. 돌려주는 값: 다음까지 기다릴 초
  phrase() {
    const night = this.env.day < 0.45;
    const beat = night ? 0.95 : 0.78;
    const chords = night ? NIGHT_CHORDS : DAY_CHORDS, scale = night ? NIGHT_SCALE : DAY_SCALE;
    const ch = chords[this.bar % chords.length];
    const m = this.music, quiet = this.env.rain ? 0.7 : 1;
    // 받침 화음: 천천히 커졌다 사라지는 부드러운 소리
    ch.forEach((n, i) => this.tone(NOTE(n), beat * 4.6, 'sine', 0.035 * quiet, 0, i * 0.04, 0, m, 0.9, 0.3));
    // 가락: 오르골처럼 드문드문
    let last = scale.indexOf(ch[2] % 12 + 60) >= 0 ? scale.indexOf(ch[2] % 12 + 60) : 2;
    for (let b = 0; b < 8; b++) {
      if (Math.random() < (night ? 0.62 : 0.45)) continue;
      last = Math.max(0, Math.min(scale.length - 1, last + [-2, -1, -1, 0, 1, 1, 2][(Math.random() * 7) | 0]));
      this.bell(NOTE(scale[last] + (night ? 12 : 12)), b * beat / 2, 0.045 * quiet, 1.6, m);
    }
    this.bar++;
    // 8마디 흐르면 20~50초 쉰다 (조용한 때도 있어야 편하다)
    if (this.bar % 8 === 0) return beat * 4 + 20 + Math.random() * 30;
    return beat * 4;
  }
  // 낮: 새소리, 밤: 풀벌레. 비 오는 날은 쉰다
  ambience() {
    const e = this.env, a = this.amb;
    if (e.rain > 0.5) return 6;
    if (e.day > 0.6) {
      const f = 2600 + Math.random() * 1600, n = 2 + ((Math.random() * 3) | 0);
      for (let i = 0; i < n; i++) this.tone(f + (Math.random() - 0.5) * 300, 0.09, 'sine', 0.018, 700 * (Math.random() < 0.5 ? 1 : -1), i * 0.13, 0, a, 0.01);
      return 4 + Math.random() * 9;
    }
    if (e.day < 0.4) {
      for (let i = 0; i < 6; i++) this.tone(4300, 0.035, 'sine', 0.007, 0, i * 0.07, 0, a, 0.005);
      return 1.5 + Math.random() * 2.5;
    }
    return 5;
  }
}
