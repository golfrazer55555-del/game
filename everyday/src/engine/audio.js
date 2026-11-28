// 효과음: 음원 파일 없이 Web Audio 로 전부 합성한다
import { rand, choice } from './util.js';

const LS = 'everyday.muted';

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    try { this.muted = localStorage.getItem(LS) === '1'; } catch { /* 저장 불가 */ }
    this.amb = null;
    this.loops = new Set();
    const unlock = () => this.unlock();
    addEventListener('pointerdown', unlock, { capture: true });
    addEventListener('keydown', unlock, { capture: true });
  }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2;
    this.master.connect(comp).connect(ctx.destination);
    // 백색 소음 / 갈색 소음 버퍼
    const len = ctx.sampleRate * 2;
    this.white = ctx.createBuffer(1, len, ctx.sampleRate);
    this.brown = ctx.createBuffer(1, len, ctx.sampleRate);
    const w = this.white.getChannelData(0), b = this.brown.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      w[i] = Math.random() * 2 - 1;
      last = (last + 0.02 * w[i]) / 1.02; b[i] = last * 3.5;
    }
  }

  setMuted(m) {
    this.muted = m;
    try { localStorage.setItem(LS, m ? '1' : '0'); } catch { /* */ }
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.05);
  }

  get now() { return this.ctx ? this.ctx.currentTime : 0; }

  _out(pan) {
    if (!pan || !this.ctx.createStereoPanner) return this.master;
    const p = this.ctx.createStereoPanner(); p.pan.value = pan; p.connect(this.master); return p;
  }

  /** 음 하나. f→f2 로 미끄러지고 선택적으로 비브라토·필터 */
  tone({ type = 'sine', f = 440, f2 = null, curve = null, dur = 0.2, vol = 0.3, attack = 0.005, release = null, delay = 0, vib = null, filter = null, pan = 0 } = {}) {
    if (!this.ctx) return;
    vol = Math.max(vol, 0.0002);
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (curve) o.frequency.setValueCurveAtTime(new Float32Array(curve), t, dur);
    else if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(1, f2), t + dur);
    const g = c.createGain();
    const rel = release ?? dur * 0.6;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.setValueAtTime(vol, t + Math.max(attack, dur - rel));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = o;
    if (vib) {
      const l = c.createOscillator(), lg = c.createGain();
      l.frequency.value = vib.rate; lg.gain.value = vib.depth;
      l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + dur + 0.05);
    }
    if (filter) {
      const fl = c.createBiquadFilter(); fl.type = filter.type || 'lowpass';
      fl.frequency.setValueAtTime(filter.f, t); fl.Q.value = filter.q ?? 1;
      if (filter.f2) fl.frequency.exponentialRampToValueAtTime(filter.f2, t + dur);
      node.connect(fl); node = fl;
    }
    node.connect(g).connect(this._out(pan));
    o.start(t); o.stop(t + dur + 0.05);
  }

  noise({ dur = 0.2, vol = 0.3, attack = 0.005, release = null, delay = 0, filter = { type: 'lowpass', f: 2000 }, brown = false, pan = 0 } = {}) {
    if (!this.ctx) return;
    vol = Math.max(vol, 0.0002);
    const c = this.ctx, t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = brown ? this.brown : this.white;
    s.playbackRate.value = rand(0.9, 1.1);
    const fl = c.createBiquadFilter(); fl.type = filter.type || 'lowpass';
    fl.frequency.setValueAtTime(filter.f, t); fl.Q.value = filter.q ?? 1;
    if (filter.f2) fl.frequency.exponentialRampToValueAtTime(filter.f2, t + dur);
    const g = c.createGain();
    const rel = release ?? dur * 0.7;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.setValueAtTime(vol, t + Math.max(attack, dur - rel));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl).connect(g).connect(this._out(pan));
    s.start(t, rand(0, 1.5)); s.stop(t + dur + 0.05);
  }

  play(name, o = {}) {
    if (!this.ctx || this.muted) return;
    const v = o.vol ?? 1, p = o.pan ?? 0;
    switch (name) {
      case 'tap': this.tone({ f: 1100, f2: 700, dur: 0.06, vol: 0.25 * v, pan: p }); break;
      case 'click': this.noise({ dur: 0.03, vol: 0.3 * v, filter: { type: 'highpass', f: 2500 } }); this.tone({ type: 'square', f: 1400, dur: 0.02, vol: 0.06 * v }); break;
      case 'pop': this.tone({ f: 380, f2: 1000, dur: 0.09, vol: 0.35 * v, pan: p }); break;
      case 'boing': this.tone({ type: 'triangle', f: 340, f2: 110, dur: 0.4, vol: 0.3 * v, vib: { rate: 18, depth: 30 } }); break;
      case 'wake': this.tone({ type: 'triangle', f: 700, f2: 1500, dur: 0.14, vol: 0.25 * v }); this.tone({ f: 2100, dur: 0.25, vol: 0.12 * v, delay: 0.06 }); break;
      case 'squish': this.noise({ dur: 0.22, vol: 0.35 * v, filter: { type: 'lowpass', f: 1600, f2: 260, q: 4 } }); this.tone({ f: 200, f2: 80, dur: 0.2, vol: 0.15 * v }); break;
      case 'fart': this.tone({ type: 'sawtooth', f: rand(85, 110), f2: rand(55, 70), dur: rand(0.35, 0.6), vol: 0.32 * v, vib: { rate: rand(20, 32), depth: 18 }, filter: { type: 'lowpass', f: 700, q: 3 } }); break;
      case 'splat': this.noise({ dur: 0.14, vol: 0.3 * v, filter: { type: 'lowpass', f: 1100, f2: 200 }, pan: p }); break;
      case 'plop': this.tone({ f: 450, f2: 1300, dur: 0.11, vol: 0.3 * v }); break;
      case 'drip': this.tone({ f: 1500, f2: 800, dur: 0.07, vol: 0.08 * v, pan: p }); break;
      case 'crash':
        this.noise({ dur: 0.6, vol: 0.5 * v, filter: { type: 'bandpass', f: 3200, q: 0.7 } });
        for (let i = 0; i < 9; i++) this.tone({ f: rand(1800, 5200), dur: rand(0.08, 0.3), vol: 0.09 * v, delay: rand(0, 0.25) });
        break;
      case 'meow': {
        const base = rand(480, 620);
        this.tone({ type: 'sawtooth', curve: [base, base * 1.5, base * 1.65, base * 1.2, base * 0.8], dur: 0.6, vol: 0.18 * v, attack: 0.05, filter: { type: 'bandpass', f: 1300, q: 2.5 }, pan: p });
        this.tone({ type: 'triangle', curve: [base, base * 1.5, base * 1.6, base * 1.1, base * 0.8], dur: 0.6, vol: 0.08 * v, attack: 0.05, pan: p });
        break;
      }
      case 'cathiss': this.noise({ dur: 0.7, vol: 0.25 * v, attack: 0.03, filter: { type: 'bandpass', f: 3500, q: 1.5 }, pan: p }); break;
      case 'shh': this.noise({ dur: 0.55, vol: 0.32 * v, attack: 0.06, filter: { type: 'highpass', f: 3500 } }); break;
      case 'step': this.noise({ dur: 0.09, vol: 0.2 * v, filter: { type: 'bandpass', f: rand(1400, 2600), q: 1.2 }, pan: p }); this.noise({ dur: 0.05, vol: 0.12 * v, delay: 0.03, filter: { type: 'bandpass', f: rand(2500, 4000), q: 2 }, pan: p }); break;
      case 'slip': this.tone({ curve: [700, 1700, 1900, 500], dur: 0.5, vol: 0.18 * v, type: 'sine' }); break;
      case 'thud': this.tone({ f: 110, f2: 38, dur: 0.35, vol: 0.55 * v }); this.noise({ dur: 0.16, vol: 0.3 * v, filter: { type: 'lowpass', f: 500 } }); break;
      case 'whoosh': this.noise({ dur: 0.35, vol: 0.2 * v, attack: 0.1, filter: { type: 'bandpass', f: 400, f2: 1800, q: 1 } }); break;
      case 'beep': this.tone({ type: 'square', f: 1950, dur: 0.07, vol: 0.07 * v, filter: { type: 'lowpass', f: 4000 } }); break;
      case 'chime': this.tone({ f: 1046, dur: 0.12, vol: 0.12 * v }); this.tone({ f: 1568, dur: 0.25, vol: 0.12 * v, delay: 0.09 }); break;
      case 'error': for (let i = 0; i < 4; i++) this.tone({ type: 'square', f: 880, dur: 0.11, vol: 0.08 * v, delay: i * 0.16, filter: { type: 'lowpass', f: 3000 } }); break;
      case 'unlock': [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => this.tone({ type: 'triangle', f, dur: 0.12, vol: 0.14 * v, delay: i * 0.075 })); this.noise({ dur: 0.12, vol: 0.3 * v, delay: 0.55, filter: { type: 'bandpass', f: 900, q: 2 } }); break;
      case 'win':
        [523, 659, 784, 1046].forEach((f, i) => this.tone({ type: 'triangle', f, dur: 0.16, vol: 0.2 * v, delay: i * 0.1 }));
        [1046, 1318, 1568].forEach((f) => this.tone({ type: 'triangle', f, dur: 0.7, vol: 0.12 * v, delay: 0.42, vib: { rate: 6, depth: 6 } }));
        break;
      case 'fail': {
        const notes = [293.7, 277.2, 261.6, 246.9];
        notes.forEach((f, i) => {
          const last = i === 3;
          this.tone({ type: 'sawtooth', f, dur: last ? 1.3 : 0.42, vol: 0.2 * v, delay: i * 0.48, attack: 0.04, vib: last ? { rate: 5.5, depth: 9 } : null, filter: { type: 'lowpass', f: 380, f2: last ? 1400 : 1100, q: 6 } });
        });
        break;
      }
      case 'stomp': this.tone({ f: 80, f2: 32, dur: 0.3, vol: 0.7 * v }); this.noise({ dur: 0.12, vol: 0.4 * v, filter: { type: 'lowpass', f: 350 } }); break;
      case 'lighton': this.noise({ dur: 0.03, vol: 0.25 * v, filter: { type: 'highpass', f: 2000 } }); this.tone({ type: 'square', f: 120, dur: 0.18, vol: 0.04 * v, delay: 0.02, filter: { type: 'lowpass', f: 800 } }); break;
      case 'lightoff': this.noise({ dur: 0.03, vol: 0.2 * v, filter: { type: 'bandpass', f: 1200 } }); break;
      case 'horn': this.tone({ type: 'sawtooth', f: 330, dur: 0.6, vol: 0.14 * v, filter: { type: 'lowpass', f: 1400 }, pan: p }); this.tone({ type: 'sawtooth', f: 415, dur: 0.6, vol: 0.14 * v, filter: { type: 'lowpass', f: 1400 }, pan: p }); break;
      case 'coo': this.tone({ curve: [400, 440, 380, 430], dur: 0.45, vol: 0.1 * v, vib: { rate: 22, depth: 25 }, pan: p }); break;
      case 'flap': for (let i = 0; i < 7; i++) this.noise({ dur: 0.04, vol: 0.15 * v, delay: i * 0.06, filter: { type: 'bandpass', f: 900, q: 0.8 }, pan: p }); break;
      case 'snore': this.noise({ dur: 1.1, vol: 0.22 * v, attack: 0.6, filter: { type: 'lowpass', f: 420, q: 6 }, brown: true }); this.tone({ type: 'sawtooth', f: 55, f2: 70, dur: 1.0, vol: 0.06 * v, attack: 0.5, filter: { type: 'lowpass', f: 300 } }); break;
      case 'hiccup': this.tone({ f: 500, f2: 1500, dur: 0.09, vol: 0.22 * v }); this.noise({ dur: 0.04, vol: 0.2 * v, filter: { type: 'bandpass', f: 1500 } }); break;
      case 'clink': this.tone({ f: rand(2300, 2700), dur: 0.25, vol: 0.08 * v }); this.tone({ f: rand(3300, 3700), dur: 0.18, vol: 0.06 * v, delay: 0.03 }); break;
      case 'creak': this.tone({ type: 'sawtooth', curve: [180, 230, 160, 210, 150], dur: 0.7, vol: 0.06 * v, filter: { type: 'bandpass', f: 900, q: 4 } }); break;
      case 'ding': this.tone({ f: 1318, dur: 0.5, vol: 0.15 * v }); this.tone({ f: 1975, dur: 0.4, vol: 0.06 * v }); break;
      case 'tick': this.tone({ f: 1250, dur: 0.03, vol: 0.06 * v }); break;
      case 'glug': this.tone({ f: rand(160, 260), f2: rand(500, 800), dur: 0.08, vol: 0.12 * v }); break;
      case 'jolt': this.noise({ dur: 0.08, vol: 0.25 * v, filter: { type: 'lowpass', f: 900 } }); break;
      case 'type': this.tone({ type: 'square', f: rand(600, 900), dur: 0.02, vol: 0.03 * v }); break;
      case 'yay': [784, 988, 1175].forEach((f, i) => this.tone({ type: 'triangle', f, dur: 0.12, vol: 0.15 * v, delay: i * 0.07 })); break;
      case 'chirp': { const f = rand(2600, 3600); this.tone({ curve: [f, f * 1.3, f * 0.9], dur: 0.08, vol: 0.04 * v, pan: p }); this.tone({ curve: [f, f * 1.35, f], dur: 0.07, vol: 0.035 * v, delay: 0.11, pan: p }); break; }
      case 'car': this.noise({ dur: 2.2, vol: 0.12 * v, attack: 1.0, release: 1.1, filter: { type: 'bandpass', f: 500, f2: 260, q: 0.8 }, brown: true, pan: p }); break;
      case 'brr': this.tone({ type: 'sawtooth', f: 150, dur: 0.22, vol: 0.05 * v, filter: { type: 'lowpass', f: 420 }, vib: { rate: 30, depth: 20 } }); break;
      default: break;
    }
  }

  /** 계속 나는 소리. 반환값의 set(값 0..1, 변형)으로 크기 조절 */
  loop(kind) {
    if (!this.ctx) return { set() {}, stop() {} };
    const c = this.ctx;
    const g = c.createGain(); g.gain.value = 0; g.connect(this.master);
    let src, fl, osc;
    if (kind === 'pour' || kind === 'wind' || kind === 'rumble') {
      src = c.createBufferSource(); src.buffer = kind === 'rumble' ? this.brown : this.white; src.loop = true;
      fl = c.createBiquadFilter(); fl.type = kind === 'pour' ? 'bandpass' : 'lowpass';
      fl.frequency.value = kind === 'pour' ? 900 : kind === 'wind' ? 600 : 180; fl.Q.value = kind === 'pour' ? 1.4 : 0.7;
      src.connect(fl).connect(g); src.start();
    } else if (kind === 'buzz') {
      osc = c.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 145;
      fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 380;
      osc.connect(fl).connect(g); osc.start();
    } else if (kind === 'engine') {
      osc = c.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 42;
      fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 220;
      osc.connect(fl).connect(g); osc.start();
    }
    const h = {
      set: (level, mod = 0) => {
        const t = c.currentTime;
        g.gain.setTargetAtTime(this.muted ? 0 : level, t, 0.04);
        if (kind === 'pour') fl.frequency.setTargetAtTime(700 + mod * 900, t, 0.05);
        if (kind === 'engine' && osc) osc.frequency.setTargetAtTime(38 + mod * 30, t, 0.2);
      },
      stop: () => {
        g.gain.setTargetAtTime(0, c.currentTime, 0.05);
        setTimeout(() => { try { (src || osc).stop(); } catch { /* */ } g.disconnect(); }, 300);
        this.loops.delete(h);
      },
    };
    this.loops.add(h);
    return h;
  }

  stopLoops() { for (const h of [...this.loops]) h.stop(); }

  /** 배경 분위기 소리 */
  ambience(name) { this.amb = name ? { name, next: 0.5 } : null; }

  tick(dt) {
    if (!this.ctx || !this.amb || this.muted) return;
    const a = this.amb;
    a.next -= dt;
    if (a.next > 0) return;
    switch (a.name) {
      case 'birds': this.play('chirp', { pan: rand(-0.8, 0.8) }); a.next = rand(0.4, 2.2); break;
      case 'bathroom': this.play('drip', { pan: rand(-0.3, 0.3) }); a.next = rand(1.8, 4.5); break;
      case 'kitchen': this.play('tick'); a.next = 1.0; if (Math.random() < 0.08) this.play('chirp', { pan: 0.7 }); break;
      case 'street': this.play('car', { pan: choice([-0.7, 0.7]) }); a.next = rand(3, 7); break;
      case 'night': if (Math.random() < 0.3) this.play('brr'); a.next = rand(4, 9); break;
      default: a.next = 5;
    }
  }
}
