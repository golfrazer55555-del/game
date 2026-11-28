'use strict';
/* =========================================================================
 * 두부멘탈 — audio.js
 * 소리 파일 없이 Web Audio로 전부 합성한다.
 *  - 효과음: 오실레이터 + 노이즈 + 엔벨로프
 *  - 음악: 16분음표 시퀀서. 뽕짝은 음 시작에 반음 아래에서 끌어올리는 '꺾기'와 비브라토를 넣는다
 *  - 내레이터: 브라우저 음성 합성(한국어 목소리가 있을 때만)
 * ========================================================================= */
const AUDIO = (() => {
  let ac = null, master, musicBus, sfxBus, delay, noiseBuf, waves = {};
  const set = { music: 0.55, sfx: 0.8, tts: true };
  let cur = null, nextT = 0, step = 0, timer = null, trackName = null;

  function init() {
    if (ac) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try { ac = new AC(); } catch (e) { return false; }
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    master = ac.createGain(); master.gain.value = 0.9;
    master.connect(comp); comp.connect(ac.destination);
    musicBus = ac.createGain(); musicBus.gain.value = set.music; musicBus.connect(master);
    sfxBus = ac.createGain(); sfxBus.gain.value = set.sfx; sfxBus.connect(master);
    // 음악용 에코
    delay = ac.createDelay(1); delay.delayTime.value = 0.27;
    const fb = ac.createGain(); fb.gain.value = 0.28;
    const wet = ac.createGain(); wet.gain.value = 0.22;
    delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(musicBus);
    // 노이즈
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 1.5, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // 펄스파 (12.5%, 25%)
    for (const [name, duty] of [['p12', 0.125], ['p25', 0.25]]) {
      const N = 40, re = new Float32Array(N), im = new Float32Array(N);
      for (let n = 1; n < N; n++) re[n] = 2 / (n * Math.PI) * Math.sin(n * Math.PI * duty);
      waves[name] = ac.createPeriodicWave(re, im);
    }
    return true;
  }
  function resume() { if (ac && ac.state === 'suspended') ac.resume(); }

  function osc(type, freq, t, dur, vol, bus, o = {}) {
    const g = ac.createGain();
    const s = ac.createOscillator();
    if (waves[type]) s.setPeriodicWave(waves[type]); else s.type = type;
    s.frequency.setValueAtTime(freq, t);
    if (o.to) s.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + (o.slide || dur));
    const a = o.a || 0.004;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + a);
    if (o.sus) { g.gain.setValueAtTime(vol, t + dur * 0.7); }
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(g);
    let out = g;
    if (o.lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; g.connect(f); out = f; }
    out.connect(bus || sfxBus);
    if (o.echo) out.connect(delay);
    if (o.vib) {
      const l = ac.createOscillator(), lg = ac.createGain();
      l.frequency.value = o.vib[0]; lg.gain.value = 0;
      lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(freq * o.vib[1], t + Math.min(dur * 0.6, 0.25));
      l.connect(lg); lg.connect(s.frequency); l.start(t); l.stop(t + dur + 0.05);
    }
    s.start(t); s.stop(t + dur + 0.05);
    return s;
  }
  function noise(t, dur, vol, o = {}) {
    const s = ac.createBufferSource(); s.buffer = noiseBuf;
    const f = ac.createBiquadFilter(); f.type = o.type || 'bandpass'; f.frequency.setValueAtTime(o.f || 1200, t);
    if (o.fTo) f.frequency.exponentialRampToValueAtTime(o.fTo, t + dur);
    f.Q.value = o.q || 1;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + (o.a || 0.003)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(o.bus || sfxBus);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }

  /* ---------- 효과음 ---------- */
  const SFX = {
    jump: t => { osc('p25', 330, t, 0.12, 0.13, null, { to: 690, slide: 0.07 }); },
    walljump: t => { osc('p25', 380, t, 0.12, 0.13, null, { to: 820, slide: 0.07 }); noise(t, 0.04, 0.15, { f: 3000 }); },
    dash: t => { noise(t, 0.18, 0.35, { f: 2600, fTo: 500, q: 0.8 }); osc('square', 150, t, 0.12, 0.08, null, { to: 70 }); },
    land: (t, v) => { osc('sine', 140, t, 0.09, Math.min(0.3, 0.06 + (v || 0) / 1500), null, { to: 50 }); noise(t, 0.05, 0.05, { f: 600, type: 'lowpass' }); },
    death: t => {
      noise(t, 0.28, 0.5, { f: 900, fTo: 200, type: 'lowpass' });
      osc('sine', 320, t, 0.3, 0.3, null, { to: 55 });
      osc('p25', 440, t + 0.12, 0.55, 0.09, null, { to: 105, slide: 0.5 });
    },
    spring: t => { osc('sine', 190, t, 0.32, 0.25, null, { to: 560, slide: 0.18, vib: [22, 0.08] }); },
    boing: t => { osc('sine', 260, t, 0.4, 0.2, null, { to: 700, slide: 0.25, vib: [18, 0.12] }); },
    chili: t => { [880, 1320, 1760].forEach((f, i) => osc('p12', f, t + i * 0.04, 0.09, 0.1)); },
    refill: t => { osc('sine', 1400, t, 0.06, 0.05); },
    checkpoint: t => { osc('triangle', 1318, t, 0.2, 0.2); osc('triangle', 1975, t + 0.1, 0.35, 0.2); },
    goal: t => { [523, 659, 784, 1046].forEach((f, i) => osc('p25', f, t + i * 0.09, 0.22, 0.13)); [523, 659, 784].forEach(f => osc('triangle', f, t + 0.4, 0.8, 0.12, null, { sus: true })); },
    reveal: t => { osc('square', 1046, t, 0.12, 0.1); osc('square', 1568, t + 0.05, 0.15, 0.08); },
    crack: t => { noise(t, 0.08, 0.25, { f: 3500, q: 2 }); },
    crash: t => { noise(t, 0.5, 0.5, { f: 500, fTo: 120, type: 'lowpass' }); osc('sine', 90, t, 0.4, 0.3, null, { to: 40 }); },
    rumble: t => { noise(t, 0.3, 0.25, { f: 200, type: 'lowpass' }); },
    thud: t => { osc('sine', 110, t, 0.2, 0.35, null, { to: 40 }); noise(t, 0.12, 0.2, { f: 400, type: 'lowpass' }); },
    creak: t => { osc('sawtooth', 90, t, 0.18, 0.08, null, { to: 70, lp: 600 }); },
    shing: t => { osc('square', 2100, t, 0.08, 0.05); osc('square', 3200, t, 0.06, 0.04); },
    fanfare: t => { [392, 523, 659, 784].forEach((f, i) => osc('sawtooth', f, t + i * 0.07, 0.18, 0.08, null, { lp: 2500 })); osc('sawtooth', 1046, t + 0.28, 0.4, 0.09, null, { lp: 2500, vib: [6, 0.02] }); },
    click: t => { osc('square', 1800, t, 0.03, 0.12); noise(t, 0.03, 0.2, { f: 4000 }); },
    close: t => { osc('square', 700, t, 0.05, 0.06); osc('square', 470, t + 0.05, 0.06, 0.06); },
    tick: t => { osc('square', 2400, t, 0.025, 0.06); },
    mouseclick: t => { noise(t, 0.02, 0.35, { f: 5000, q: 3 }); noise(t + 0.06, 0.02, 0.25, { f: 4500, q: 3 }); },
    shatter: t => { noise(t, 0.25, 0.3, { f: 6000, q: 1 }); for (let i = 0; i < 4; i++) osc('sine', 2000 + Math.random() * 2500, t + i * 0.02, 0.1, 0.04); },
    fridge: t => { osc('sine', 1568, t, 0.25, 0.08); osc('sine', 2093, t + 0.12, 0.3, 0.07); },
    boss: t => { osc('sawtooth', 55, t, 1.4, 0.25, null, { lp: 500, sus: true }); osc('sawtooth', 82, t + 0.1, 1.3, 0.18, null, { lp: 400, sus: true }); noise(t, 1.2, 0.12, { f: 150, type: 'lowpass' }); },
    windup: t => { osc('sawtooth', 220, t, 0.3, 0.07, null, { to: 880, lp: 2000 }); },
    thunk: t => { osc('sine', 80, t, 0.35, 0.45, null, { to: 35 }); noise(t, 0.2, 0.35, { f: 600, type: 'lowpass' }); osc('sine', 880, t, 0.5, 0.06); osc('sine', 1310, t, 0.4, 0.04); },
    shoot: t => { noise(t, 0.06, 0.15, { f: 2500 }); osc('square', 620, t, 0.08, 0.05, null, { to: 300 }); },
    drip: t => { osc('sine', 1300, t, 0.07, 0.12, null, { to: 420 }); },
    snap: t => { noise(t, 0.35, 0.6, { f: 2500, fTo: 400 }); osc('square', 300, t, 0.3, 0.1, null, { to: 60 }); },
    bossHit: t => { noise(t, 0.2, 0.4, { f: 1500 }); osc('square', 220, t, 0.2, 0.15, null, { to: 110 }); osc('p25', 660, t + 0.05, 0.25, 0.1, null, { to: 990 }); },
    achieve: t => { osc('p12', 988, t, 0.1, 0.1); osc('p12', 1319, t + 0.08, 0.25, 0.1); },
    ui: t => { osc('p25', 660, t, 0.05, 0.06); },
    uiOk: t => { osc('p25', 660, t, 0.06, 0.07); osc('p25', 990, t + 0.05, 0.08, 0.07); },
    nope: t => { osc('square', 180, t, 0.12, 0.09); osc('square', 140, t + 0.1, 0.18, 0.09); },
    grav: t => { osc('sine', 300, t, 0.3, 0.12, null, { to: 900, vib: [12, 0.05] }); },
    savedfall: t => { osc('triangle', 784, t, 0.1, 0.12); osc('triangle', 1175, t + 0.07, 0.18, 0.12); },
    splash: t => { noise(t, 0.6, 0.45, { f: 1200, fTo: 300 }); osc('sine', 400, t, 0.3, 0.15, null, { to: 120 }); },
    blip: (t, v) => { osc('p25', v || 520, t, 0.035, 0.035); },
  };
  function sfx(name, v) {
    if (!ac || set.sfx <= 0) return;
    const f = SFX[name];
    if (f) f(ac.currentTime + 0.005, v);
  }

  /* ---------- 음악 ---------- */
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function freqOf(tok, tr) {
    const m = /^([A-G])([#b]?)(-?\d)$/.exec(tok);
    if (!m) return 0;
    let n = NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12 + (tr || 0);
    return 440 * Math.pow(2, (n - 69) / 12);
  }
  // 8분음표 단위 문자열 → 16분음표 칸 배열
  function E8(str) { const out = []; for (const t of str.trim().split(/\s+/)) { if (t === '|') continue; out.push(t, '.'); } return out; }
  function S16(str) { return str.trim().split(/\s+/).filter(t => t !== '|'); }

  const TRACKS = {
    kitchen: {
      bpm: 136,
      ch: [
        { w: 'p25', v: 0.085, trot: true, n: E8(`A4 . C5 . E5 . D5 C5 | D5 . F5 E5 D5 . C5 . | G4 . B4 . D5 . C5 B4 | A4 . . . E4 . . . | E5 . . A5 G5 . E5 . | F5 E5 D5 . C5 . D5 . | E5 . D5 C5 B4 . G#4 . | A4 . . . . . - -`) },
        { w: 'triangle', v: 0.2, n: E8(`A2 - E3 - A2 - E3 - | D3 - A2 - D3 - A2 - | G2 - D3 - G2 - D3 - | A2 - E3 - E2 - B2 - | A2 - E3 - A2 - E3 - | F2 - C3 - D3 - A2 - | E2 - B2 - E2 - G#2 - | A2 - E3 - A2 - - -`) },
        { w: 'p12', v: 0.035, stab: true, n: E8(`- C4+E4 - C4+E4 - C4+E4 - C4+E4 | - D4+F4 - D4+F4 - D4+F4 - D4+F4 | - B3+D4 - B3+D4 - B3+D4 - B3+D4 | - C4+E4 - C4+E4 - B3+E4 - B3+E4 | - C4+E4 - C4+E4 - C4+E4 - C4+E4 | - C4+F4 - C4+F4 - D4+F4 - D4+F4 | - B3+E4 - B3+E4 - B3+G#4 - B3+G#4 | - C4+E4 - C4+E4 - C4+E4 - - -`) },
        { drum: true, n: S16(`k . h . k s h . k . h . k s h . `.repeat(8)) },
      ],
    },
    loading: {
      bpm: 104,
      ch: [
        { w: 'triangle', v: 0.16, echo: true, n: E8(`B4 . . G4 A4 . E4 . | D5 . C5 . B4 . . . | A4 . . F4 G4 . D4 . | C5 . B4 . A4 . . . | E5 . D5 C5 B4 . G4 . | A4 B4 C5 . D5 . . . | G4 . . E4 F4 . A4 . | G4 . . . - . . .`) },
        { w: 'triangle', v: 0.17, n: E8(`C3 . . G2 C3 . G2 . | A2 . . E2 A2 . E2 . | D3 . . A2 D3 . A2 . | G2 . . D2 G2 . B2 . | C3 . . G2 C3 . G2 . | F2 . . C3 F2 . C3 . | D3 . . A2 G2 . D3 . | C3 . . G2 C3 . . .`) },
        { w: 'p12', v: 0.025, n: E8(`E4+G4+B4 . . . . . . . | C4+E4+G4 . . . . . . . | F4+A4+C5 . . . . . . . | F4+B4+D5 . . . . . . . | E4+G4+B4 . . . . . . . | E4+A4+C5 . . . . . . . | F4+A4+C5 . . . F4+B4+D5 . . . | E4+G4+C5 . . . . . . .`) },
        { drum: true, n: S16(`r . h . h r h . r . h r h . h . `.repeat(8)) },
      ],
    },
    fridge: {
      bpm: 84,
      ch: [
        { w: 'triangle', v: 0.13, echo: true, n: S16(`D4 F4 A4 D5 A4 F4 D4 F4 A4 D5 A4 F4 D4 F4 A4 D5 | Bb3 D4 F4 Bb4 F4 D4 Bb3 D4 F4 Bb4 F4 D4 Bb3 D4 F4 Bb4 | G3 Bb3 D4 G4 D4 Bb3 G3 Bb3 D4 G4 D4 Bb3 G3 Bb3 D4 G4 | A3 C#4 E4 A4 E4 C#4 A3 C#4 E4 A4 E4 C#4 A3 C#4 E4 A4`) },
        { w: 'sine', v: 0.2, n: S16(`D2 . . . . . . . . . . . . . . . | Bb1 . . . . . . . . . . . . . . . | G1 . . . . . . . . . . . . . . . | A1 . . . . . . . . . . . . . . .`) },
        { drum: true, n: S16(`. . h . . . h . . . h . . . h h `.repeat(4)) },
      ],
    },
    desktop: {
      bpm: 124,
      ch: [
        { w: 'p12', v: 0.08, n: E8(`F5 . A5 . C6 . A5 . | G5 . . E5 C5 . . . | D5 . F5 . A5 . G5 F5 | E5 . . . C5 . . . | Bb5 . A5 . G5 . F5 . | G5 . A5 . F5 . D5 . | E5 . G5 . C6 . Bb5 . | A5 . . . F5 . . .`) },
        { w: 'triangle', v: 0.2, n: E8(`F2 . C3 . F2 . C3 . | C3 . G2 . C3 . G2 . | Bb2 . F3 . Bb2 . F3 . | C3 . G2 . C3 . E3 . | Bb2 . F3 . Bb2 . F3 . | G2 . D3 . G2 . D3 . | C3 . G2 . C3 . E3 . | F2 . C3 . F2 . . .`) },
        { w: 'p25', v: 0.03, stab: true, n: E8(`- A4+C5 - A4+C5 - A4+C5 - A4+C5 | - G4+C5 - G4+C5 - G4+C5 - G4+C5 | - Bb4+D5 - Bb4+D5 - Bb4+D5 - Bb4+D5 | - G4+C5 - G4+C5 - G4+Bb4 - G4+Bb4 | - Bb4+D5 - Bb4+D5 - Bb4+D5 - Bb4+D5 | - Bb4+D5 - Bb4+D5 - A4+D5 - A4+D5 | - G4+C5 - G4+C5 - G4+Bb4 - G4+Bb4 | - A4+C5 - A4+C5 - A4+C5 - - -`) },
        { drum: true, n: S16(`k . h . s . h . k k h . s . h h `.repeat(8)) },
      ],
    },
    hard: {
      bpm: 152,
      ch: [
        { w: 'p25', v: 0.08, trot: true, n: E8(`E5 . E5 G5 . E5 D5 . | B4 . . D5 . B4 A4 . | G4 . A4 B4 . D5 E5 . | F#5 . . . D#5 . . . | E5 . G5 . A5 . B5 . | C6 . B5 A5 G5 . F#5 . | E5 . D5 . B4 . D5 . | E5 . . . - . E4 .`) },
        { w: 'p12', v: 0.06, n: E8(`E2 E2 E3 E2 E2 E3 E2 E3 | G2 G2 G3 G2 G2 G3 G2 G3 | C3 C3 C4 C3 C3 C4 C3 C4 | B2 B2 B3 B2 B2 B3 B2 B3 | E2 E2 E3 E2 E2 E3 E2 E3 | A2 A2 A3 A2 A2 A3 A2 A3 | C3 C3 C4 C3 D3 D3 D4 D3 | E2 E2 E3 E2 E2 E3 E2 E3`) },
        { drum: true, n: S16(`k . h k s . h . k . h k s . h s `.repeat(8)) },
      ],
    },
    boss: {
      bpm: 168,
      ch: [
        { w: 'sawtooth', v: 0.05, lp: 2400, trot: true, n: E8(`D5 . D5 . A5 . D5 . | C6 . A5 . G5 . F5 . | E5 . F5 . G5 . A5 . | A5 . . . C#5 . . . | D5 . F5 . A5 . D6 . | C6 . Bb5 . A5 . G5 . | F5 . E5 . D5 . C#5 . | D5 . . . A4 . . .`) },
        { w: 'p12', v: 0.07, n: E8(`D2 D3 D2 D3 D2 D3 D2 D3 | F2 F3 F2 F3 F2 F3 F2 F3 | C2 C3 C2 C3 C2 C3 C2 C3 | A1 A2 A1 A2 A1 A2 A1 A2 | D2 D3 D2 D3 D2 D3 D2 D3 | Bb1 Bb2 Bb1 Bb2 Bb1 Bb2 Bb1 Bb2 | A1 A2 A1 A2 A1 A2 A1 A2 | D2 D3 D2 D3 D2 D3 D2 D3`) },
        { drum: true, n: S16(`k . h . s . h k k . h . s . h h `.repeat(8)) },
      ],
    },
    ending: {
      bpm: 76,
      ch: [
        { w: 'p25', v: 0.07, echo: true, trot: false, vib: true, n: E8(`E5 . . . D5 . C5 . | D5 . . . G4 . . . | C5 . . . B4 . A4 . | B4 . . . E4 . . . | A4 . . . G4 . F4 . | E4 . . . C5 . . . | D5 . . . G4 . B4 . | C5 . . . . . . .`) },
        { w: 'triangle', v: 0.12, echo: true, n: S16(`C3 G3 C4 E4 G3 C4 E4 G4 C3 G3 C4 E4 G3 C4 E4 G4 | G2 D3 G3 B3 D3 G3 B3 D4 G2 D3 G3 B3 D3 G3 B3 D4 | A2 E3 A3 C4 E3 A3 C4 E4 A2 E3 A3 C4 E3 A3 C4 E4 | E2 B2 E3 G3 B2 E3 G3 B3 E2 B2 E3 G3 B2 E3 G3 B3 | F2 C3 F3 A3 C3 F3 A3 C4 F2 C3 F3 A3 C3 F3 A3 C4 | C3 G3 C4 E4 G3 C4 E4 G4 C3 G3 C4 E4 G3 C4 E4 G4 | G2 D3 G3 B3 D3 G3 B3 D4 G2 D3 G3 B3 D3 G3 B3 D4 | C3 G3 C4 E4 G3 C4 E4 G4 C3 G3 C4 E4 G3 C4 E4 G4`) },
        { drum: true, n: S16(`k . . . h . . . s . . . h . . . `.repeat(8)) },
      ],
    },
  };
  TRACKS.kitchen2 = Object.assign({}, TRACKS.kitchen, { bpm: 146, tr: 3 });
  TRACKS.title = Object.assign({}, TRACKS.kitchen, { bpm: 120 });

  function drum(kind, t) {
    const b = musicBus;
    if (kind === 'k') { osc('sine', 150, t, 0.16, 0.5, b, { to: 45, slide: 0.12 }); }
    else if (kind === 's') { noise(t, 0.14, 0.28, { f: 1800, q: 0.7, bus: b }); osc('triangle', 220, t, 0.08, 0.12, b, { to: 140 }); }
    else if (kind === 'h') { noise(t, 0.04, 0.09, { f: 8000, q: 1.5, type: 'highpass', bus: b }); }
    else if (kind === 'r') { osc('square', 820, t, 0.03, 0.05, b); noise(t, 0.03, 0.08, { f: 3000, q: 4, bus: b }); }
  }

  function schedule() {
    if (!cur || !ac) return;
    const sp = 60 / cur.bpm / 4;
    while (nextT < ac.currentTime + 0.15) {
      for (const c of cur.ch) {
        const len = c.n.length;
        const tok = c.n[step % len];
        if (!tok || tok === '.' || tok === '-') continue;
        if (c.drum) { drum(tok, nextT); continue; }
        // 길이: 뒤따르는 '.' 개수
        let k = 1; while (k < 32 && c.n[(step + k) % len] === '.') k++;
        const dur = c.stab ? sp * 0.8 : sp * k * 0.95;
        for (const nt of tok.split('+')) {
          const f = freqOf(nt, cur.tr);
          if (!f) continue;
          const o = { a: 0.01, lp: c.lp, echo: c.echo, sus: !c.stab };
          if (c.trot && k >= 2) { o.vib = [5.5, 0.018]; }
          if (c.vib && k >= 2) o.vib = [5, 0.012];
          if (c.trot) {
            // 꺾기: 반음 아래에서 쭉 끌어올린다
            const s = osc(c.w, f * 0.944, nextT, dur, c.v, musicBus, o);
            s.frequency.setValueAtTime(f * 0.944, nextT);
            s.frequency.exponentialRampToValueAtTime(f, nextT + Math.min(0.07, dur * 0.4));
          } else osc(c.w, f, nextT, dur, c.v, musicBus, o);
        }
      }
      nextT += sp; step++;
    }
  }
  function music(name) {
    if (!ac) { trackName = name; return; }
    if (name === trackName && cur) return;
    trackName = name;
    cur = TRACKS[name] || null;
    step = 0; nextT = ac.currentTime + 0.08;
    if (!timer) timer = setInterval(schedule, 25);
  }
  function stopMusic() { cur = null; trackName = null; }
  function setMusicVol(v) { set.music = v; if (musicBus) musicBus.gain.setTargetAtTime(v, ac.currentTime, 0.05); }
  function setSfxVol(v) { set.sfx = v; if (sfxBus) sfxBus.gain.setTargetAtTime(v, ac.currentTime, 0.05); }
  function duck(on) { if (musicBus) musicBus.gain.setTargetAtTime(on ? set.music * 0.35 : set.music, ac.currentTime, 0.15); }

  /* ---------- 내레이터 목소리 ---------- */
  let voice = null, speaking = false;
  function pickVoice() {
    try {
      const vs = window.speechSynthesis ? speechSynthesis.getVoices() : [];
      voice = vs.find(v => /^ko/i.test(v.lang) && /google/i.test(v.name)) || vs.find(v => /^ko/i.test(v.lang)) || null;
    } catch (e) { voice = null; }
  }
  try { if (window.speechSynthesis) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; } } catch (e) { /* 없음 */ }
  function canSpeak() { return !!voice && set.tts; }
  function speak(text, onEnd) {
    if (!canSpeak()) return false;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text.replace(/[~^ㅋㅎ]+/g, ' '));
      u.voice = voice; u.lang = voice.lang; u.rate = 1.15; u.pitch = 0.45; u.volume = 0.95;
      u.onend = u.onerror = () => { speaking = false; duck(false); onEnd && onEnd(); };
      speaking = true; duck(true);
      speechSynthesis.speak(u);
      return true;
    } catch (e) { speaking = false; return false; }
  }
  function hush() { try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { /* 없음 */ } speaking = false; duck(false); }

  return {
    init, resume, sfx, music, stopMusic, setMusicVol, setSfxVol, set, speak, hush, canSpeak,
    get speaking() { return speaking; }, get hasVoice() { return !!voice; },
    get ready() { return !!ac; },
  };
})();
