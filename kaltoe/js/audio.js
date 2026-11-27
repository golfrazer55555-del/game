// 칼퇴 — 소리. 음원 파일 없이 Web Audio로 효과음과 8비트 음악을 만든다. 부장님 목소리는 브라우저 음성 합성(있을 때만).
(function (KT) {
'use strict';
const S = (KT.audio = { musicVol: 0.5, sfxVol: 0.7, tts: true, ready: false, cur: null });
let ac = null, master, musicBus, sfxBus, noiseBuf;

S.unlock = function () {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try { ac = new AC(); } catch (e) { return; }
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4;
  master = ac.createGain(); master.gain.value = 0.9;
  musicBus = ac.createGain(); sfxBus = ac.createGain();
  musicBus.gain.value = S.musicVol * 0.45; sfxBus.gain.value = S.sfxVol * 0.6;
  musicBus.connect(master); sfxBus.connect(master); master.connect(comp); comp.connect(ac.destination);
  noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  S.ready = true;
  if (S.want) S.music(S.want, true);
};
S.setVol = function (m, f) {
  S.musicVol = m; S.sfxVol = f;
  if (musicBus) { musicBus.gain.value = m * 0.45; sfxBus.gain.value = f * 0.6; }
};

const NOTE = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
function freq(n) {
  if (typeof n === 'number') return 440 * Math.pow(2, (n - 69) / 12);
  const m = /^([a-g])(#|b)?(\d)$/.exec(n);
  if (!m) return 0;
  const semi = NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (+m[3] + 1) * 12;
  return 440 * Math.pow(2, (semi - 69) / 12);
}
const midi = (n) => { const m = /^([a-g])(#|b)?(\d)$/.exec(n); return NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (+m[3] + 1) * 12; };

// ── 기본 소리 조각 ─────────────────────────────────────
function tone(o) {
  if (!ac) return;
  const t0 = (o.at || ac.currentTime) + (o.delay || 0);
  const osc = ac.createOscillator(), g = ac.createGain();
  osc.type = o.type || 'square';
  const f0 = o.f || 440, f1 = o.f1 || f0, dur = o.dur || 0.1;
  osc.frequency.setValueAtTime(f0, t0);
  if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
  if (o.vib) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = o.vib; lg.gain.value = o.vibAmt || 12; l.connect(lg); lg.connect(osc.frequency); l.start(t0); l.stop(t0 + dur + 0.05); }
  const v = o.vol === undefined ? 0.3 : o.vol;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(v, t0 + (o.atk || 0.005));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  let node = osc;
  if (o.lp) { const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = o.lp; node.connect(fl); node = fl; }
  node.connect(g); g.connect(o.bus || sfxBus);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}
function noise(o) {
  if (!ac) return;
  const t0 = (o.at || ac.currentTime) + (o.delay || 0), dur = o.dur || 0.1;
  const src = ac.createBufferSource(); src.buffer = noiseBuf;
  const fl = ac.createBiquadFilter(); fl.type = o.ft || 'bandpass';
  fl.frequency.setValueAtTime(o.f || 1200, t0);
  if (o.f1) fl.frequency.exponentialRampToValueAtTime(o.f1, t0 + dur);
  fl.Q.value = o.q || 1;
  const g = ac.createGain(), v = o.vol === undefined ? 0.3 : o.vol;
  g.gain.setValueAtTime(v, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(fl); fl.connect(g); g.connect(o.bus || sfxBus);
  src.start(t0, Math.random() * 0.5); src.stop(t0 + dur + 0.02);
}

// ── 효과음 ─────────────────────────────────────────────
const FX = {
  jump: () => tone({ f: 330, f1: 660, dur: 0.09, vol: 0.12, type: 'square' }),
  airjump: () => { tone({ f: 520, f1: 1300, dur: 0.12, vol: 0.12, type: 'triangle' }); noise({ f: 3000, dur: 0.12, vol: 0.06, ft: 'highpass' }); },
  land: () => noise({ f: 300, dur: 0.06, vol: 0.18, ft: 'lowpass' }),
  die: () => {
    tone({ f: 700, f1: 60, dur: 0.5, vol: 0.22, type: 'square' });
    tone({ f: 380, f1: 90, dur: 0.45, vol: 0.12, type: 'sawtooth', delay: 0.04, vib: 18, vibAmt: 30 });
    noise({ f: 800, f1: 120, dur: 0.35, vol: 0.2 });
  },
  coffee: () => { tone({ f: freq('e6'), dur: 0.09, vol: 0.14, type: 'triangle' }); tone({ f: freq('b6'), dur: 0.16, vol: 0.14, type: 'triangle', delay: 0.08 }); },
  sad: () => { ['g4', 'f#4', 'f4'].forEach((n, i) => tone({ f: freq(n), dur: 0.28, vol: 0.14, type: 'sawtooth', lp: 900, delay: i * 0.3, vib: 6, vibAmt: 6 })); tone({ f: freq('e4'), f1: freq('d4'), dur: 0.7, vol: 0.14, type: 'sawtooth', lp: 800, delay: 0.9, vib: 5, vibAmt: 10 }); },
  boing: () => tone({ f: 180, f1: 820, dur: 0.28, vol: 0.16, type: 'sine', vib: 22, vibAmt: 50 }),
  bonk: () => { tone({ f: 200, f1: 120, dur: 0.08, vol: 0.18, type: 'square' }); noise({ f: 1500, dur: 0.05, vol: 0.1 }); },
  crack: () => noise({ f: 2500, dur: 0.05, vol: 0.12, q: 4 }),
  pop: () => { tone({ f: 260, f1: 1400, dur: 0.18, vol: 0.14, type: 'sine', vib: 30, vibAmt: 80 }); },
  kakao: () => { tone({ f: freq('a5'), dur: 0.06, vol: 0.12, type: 'triangle' }); tone({ f: freq('e6'), dur: 0.12, vol: 0.12, type: 'triangle', delay: 0.07 }); },
  door: () => ['c5', 'e5', 'g5', 'c6'].forEach((n, i) => tone({ f: freq(n), dur: 0.12, vol: 0.13, type: 'square', delay: i * 0.06 })),
  smash: () => { noise({ f: 1800, dur: 0.22, vol: 0.25, q: 0.7 }); tone({ f: 120, f1: 50, dur: 0.18, vol: 0.2, type: 'sine' }); },
  slam: () => { tone({ f: 90, f1: 35, dur: 0.3, vol: 0.32, type: 'sine' }); noise({ f: 500, dur: 0.2, vol: 0.2, ft: 'lowpass' }); },
  zap: () => tone({ f: 1500, f1: 300, dur: 0.12, vol: 0.06, type: 'sawtooth' }),
  whoosh: () => noise({ f: 400, f1: 3000, dur: 0.35, vol: 0.16 }),
  tick: () => tone({ f: 1800, dur: 0.02, vol: 0.05, type: 'square' }),
  chant: () => tone({ f: freq(['e5', 'g5', 'a5', 'c6'][Math.floor(Math.random() * 4)]), dur: 0.09, vol: 0.1, type: 'square' }),
  chantEnd: () => { tone({ f: freq('e6'), dur: 0.2, vol: 0.14, type: 'square' }); },
  turn: () => { ['c4', 'f#4', 'c5'].forEach((n) => tone({ f: freq(n), dur: 0.35, vol: 0.1, type: 'sawtooth', lp: 1800 })); noise({ f: 600, dur: 0.15, vol: 0.12 }); },
  coo: () => tone({ f: 320, f1: 240, dur: 0.25, vol: 0.1, type: 'sine', vib: 18, vibAmt: 25 }),
  splat: () => noise({ f: 700, f1: 200, dur: 0.12, vol: 0.18, q: 2 }),
  honk: () => { tone({ f: 400, dur: 0.22, vol: 0.08, type: 'square' }); tone({ f: 505, dur: 0.22, vol: 0.08, type: 'square' }); },
  gulp: () => [0, 1, 2].forEach((i) => tone({ f: 500 - i * 80, f1: 200, dur: 0.08, vol: 0.12, type: 'sine', delay: i * 0.09 })),
  beep: () => tone({ f: 1250, dur: 0.07, vol: 0.12, type: 'square' }),
  buzz: () => { tone({ f: 130, dur: 0.35, vol: 0.18, type: 'sawtooth' }); tone({ f: 137, dur: 0.35, vol: 0.14, type: 'sawtooth' }); },
  unlock: () => ['c6', 'e6', 'g6', 'c7'].forEach((n, i) => tone({ f: freq(n), dur: 0.1, vol: 0.1, type: 'triangle', delay: i * 0.08 })),
  alarm: () => { for (let i = 0; i < 4; i++) tone({ f: i % 2 ? 660 : 880, dur: 0.2, vol: 0.1, type: 'square', delay: i * 0.2 }); },
  fanfare: () => ['c5', 'e5', 'g5', 'c6', 'g5', 'c6'].forEach((n, i) => tone({ f: freq(n), dur: i === 5 ? 0.5 : 0.12, vol: 0.13, type: 'square', delay: i * 0.1 })),
  throw: () => noise({ f: 900, f1: 2500, dur: 0.12, vol: 0.1 }),
  dash: () => { noise({ f: 300, f1: 1600, dur: 0.3, vol: 0.18 }); tone({ f: 150, f1: 300, dur: 0.3, vol: 0.1, type: 'sawtooth' }); },
  stomp: () => { tone({ f: 160, f1: 60, dur: 0.15, vol: 0.3, type: 'square' }); tone({ f: 500, f1: 900, dur: 0.15, vol: 0.12, type: 'triangle', delay: 0.05 }); },
  clink: () => tone({ f: 2200, f1: 1900, dur: 0.08, vol: 0.08, type: 'triangle' }),
  whistle: () => tone({ f: 1800, f1: 500, dur: 0.6, vol: 0.06, type: 'sine' }),
  select: () => tone({ f: 880, dur: 0.05, vol: 0.1, type: 'square' }),
  confirm: () => { tone({ f: 660, dur: 0.06, vol: 0.12, type: 'square' }); tone({ f: 990, dur: 0.1, vol: 0.12, type: 'square', delay: 0.06 }); },
  type: () => tone({ f: 1400 + Math.random() * 300, dur: 0.02, vol: 0.04, type: 'square' }),
  revolve: () => noise({ f: 500, f1: 2000, dur: 0.5, vol: 0.12 }),
  wake: () => { for (let i = 0; i < 8; i++) tone({ f: i % 2 ? 1760 : 1320, dur: 0.08, vol: 0.12, type: 'square', delay: i * 0.12 }); },
};
S.sfx = function (n) { if (!ac || !S.sfxVol) return; const f = FX[n]; if (f) try { f(); } catch (e) { /* 소리 하나쯤 */ } };

// ── 음악 (16분음표 단위 시퀀서) ─────────────────────────────
// 각 줄: 마디마다 16칸. '-' 쉼, 음 이름은 c5 같은 식
function bassLine(roots, style) {
  const out = [];
  for (const r of roots) {
    const lo = r + '2', hi = r + '3';
    if (style === 'walk') out.push(lo, '-', hi, '-', lo, '-', hi, '-', lo, '-', hi, '-', lo, hi, lo, '-');
    else if (style === 'pump') out.push(lo, lo, hi, lo, lo, lo, hi, lo, lo, lo, hi, lo, lo, lo, hi, hi);
    else if (style === 'slow') out.push(lo, '-', '-', '-', hi, '-', '-', '-', lo, '-', '-', '-', hi, '-', lo, '-');
    else out.push(lo, '-', '-', hi, '-', '-', lo, '-', lo, '-', '-', hi, '-', hi, lo, '-');
  }
  return out;
}
const split = (s) => s.trim().split(/\s+/);
const SONGS = {
  title: { bpm: 104, lead: split(`
    e5 - - g5 - - b5 - a5 - g5 - e5 - - -   d5 - - f5 - - a5 - g5 - f5 - d5 - - -
    c5 - - e5 - - g5 - b5 - a5 - g5 - e5 -  d5 - e5 - g5 - - - - - - - - - - -`),
    bass: bassLine(['c', 'd', 'a', 'g'], 'slow'), drum: split('k - - h - - s - - h k - s - h -'), wave: 'triangle' },
  office: { bpm: 138, lead: split(`
    e5 - g5 - c6 - b5 a5 g5 - e5 - d5 - c5 -   c5 - e5 - a5 - g5 - e5 - c5 - d5 e5 d5 -
    f5 - a5 - c6 - a5 - f5 - g5 a5 g5 - f5 -   g5 - b5 - d6 - b5 - g5 - - - d5 - g4 -`),
    bass: bassLine(['c', 'a', 'f', 'g'], 'walk'), drum: split('k - h - s - h - k k h - s - h h') },
  stairs: { bpm: 146, lead: split(`
    a4 - c5 - e5 - a5 - g5 - e5 - c5 - d5 -   e5 - - - b4 - - - e5 - d5 - c5 - b4 -
    f5 - - e5 - - d5 - c5 - d5 - e5 - - -     e5 - d5 - c5 - b4 - g#4 - - - - - - -`),
    bass: bassLine(['a', 'e', 'f', 'e'], 'pump'), drum: split('k - h k s - h - k - h k s - h s') },
  street: { bpm: 120, lead: split(`
    g4 - a#4 - c5 - - d5 - c5 - a#4 - g4 - -   f4 - g4 - a#4 - - c5 - a#4 - g4 - - - -
    g4 - a#4 - c5 - d5 - f5 - d5 - c5 - a#4 -  c5 - - - a#4 - - - g4 - - - - - - -`),
    bass: bassLine(['g', 'f', 'd#', 'f'], 'funk'), drum: split('k - h - s - h k - k h - s - h -') },
  subway: { bpm: 156, lead: split(`
    d5 d5 - f5 - d5 - a5 - g5 f5 - e5 - d5 -   c5 c5 - e5 - c5 - g5 - f5 e5 - d5 - c5 -
    a#4 - d5 - f5 - a#5 - a5 - f5 - d5 - - -   a4 - c#5 - e5 - a5 - g5 - e5 - c#5 - a4 -`),
    bass: bassLine(['d', 'c', 'a#', 'a'], 'pump'), drum: split('k h s h k h s h k h s h k k s s') },
  home: { bpm: 112, lead: split(`
    g5 - - e5 - - c5 - d5 - e5 - - - - -   a5 - - f5 - - d5 - e5 - f5 - - - - -
    e5 - - c5 - - a4 - b4 - c5 - d5 - - -  c5 - - - g4 - - - c5 - - - - - - -`),
    bass: bassLine(['c', 'f', 'a', 'g'], 'slow'), drum: split('k - - - s - - - k - k - s - - -'), wave: 'triangle' },
  boss: { bpm: 168, lead: split(`
    e5 - e5 f5 - e5 - d5 - c5 - b4 - c5 d5 -   e5 - e5 f5 - e5 - g5 - f5 - e5 - d5 - -
    a5 - g5 - f5 - e5 - f5 - e5 - d5 - c5 -    b4 - c5 - d5 - e5 - g#5 - - - e5 - - -`),
    bass: bassLine(['a', 'a', 'f', 'e'], 'pump'), drum: split('k h s h k k s h k h s h k k s k') },
  ending: { bpm: 84, lead: split(`
    c5 - - - e5 - - - g5 - - - e5 - - -   f5 - - - a5 - - - g5 - - - - - - -
    e5 - - - d5 - - - c5 - - - a4 - - -   b4 - - - d5 - - - c5 - - - - - - -`),
    bass: bassLine(['c', 'f', 'a', 'g'], 'slow'), drum: split('- - - - - - - - - - - - - - - -'), wave: 'triangle' },
};

let seq = null;
S.music = function (name, force) {
  S.want = name;
  if (!ac) return;
  if (!force && seq && seq.name === name) return;
  if (seq) { seq.stop = true; seq = null; }
  if (!name || name === 'none' || !SONGS[name]) return;
  const song = SONGS[name];
  seq = { name, step: 0, next: ac.currentTime + 0.08, song, stop: false };
  const me = seq;
  const dt = 60 / song.bpm / 4;
  function pump() {
    if (me.stop) return;
    while (me.next < ac.currentTime + 0.15) {
      const i = me.step;
      const ln = song.lead[i % song.lead.length];
      if (ln && ln !== '-') {
        tone({ at: me.next, f: freq(ln), dur: dt * 1.7, vol: 0.12, type: song.wave || 'square', bus: musicBus, atk: 0.004 });
        tone({ at: me.next + dt * 0.5, f: freq(ln) * 2, dur: dt * 0.8, vol: 0.02, type: 'square', bus: musicBus });
      }
      const bn = song.bass[i % song.bass.length];
      if (bn && bn !== '-') tone({ at: me.next, f: freq(bn), dur: dt * 1.4, vol: 0.16, type: 'triangle', bus: musicBus });
      const dn = song.drum[i % song.drum.length];
      if (dn === 'k') tone({ at: me.next, f: 140, f1: 45, dur: 0.12, vol: 0.28, type: 'sine', bus: musicBus });
      else if (dn === 's') noise({ at: me.next, f: 1800, dur: 0.09, vol: 0.12, bus: musicBus, q: 0.8 });
      else if (dn === 'h') noise({ at: me.next, f: 7000, dur: 0.03, vol: 0.05, ft: 'highpass', bus: musicBus });
      me.next += dt; me.step++;
    }
    setTimeout(pump, 40);
  }
  pump();
};

// ── 부장님 목소리 ───────────────────────────────────────
let koVoice = null;
function pickVoice() {
  try {
    const vs = window.speechSynthesis ? speechSynthesis.getVoices() : [];
    koVoice = vs.find((v) => /^ko/i.test(v.lang)) || null;
  } catch (e) { koVoice = null; }
}
if (typeof window !== 'undefined' && window.speechSynthesis) {
  pickVoice();
  try { speechSynthesis.onvoiceschanged = pickVoice; } catch (e) { /* 없음 */ }
}
S.hasVoice = () => !!koVoice;
S.say = function (text, who) {
  if (!S.tts || !koVoice || !window.speechSynthesis) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/[~♪!?.…]+$/g, '').replace(/[()]/g, ' '));
    u.voice = koVoice; u.lang = koVoice.lang;
    u.pitch = who === 'boss' || who === 'bujang' ? 0.55 : who === 'mom' ? 1.4 : 1;
    u.rate = 1.12; u.volume = Math.min(1, S.sfxVol + 0.2);
    speechSynthesis.speak(u);
  } catch (e) { /* 음성 실패 무시 */ }
};
})(window.KT);
