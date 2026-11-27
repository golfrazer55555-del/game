// 칼퇴 — 게임 틀: 화면, 입력, 흐름(타이틀 → 이야기 → 스테이지 → 엔딩), 저장.
(function () {
'use strict';
const KT = window.KT, C = KT.core, A = KT.art, AU = KT.audio, X = KT.text;
const { T, W, H } = C;
const $ = (id) => document.getElementById(id);

// ── 캔버스 ──────────────────────────────────────────────
const view = $('view'), vx = view.getContext('2d');
const buf = document.createElement('canvas'); buf.width = W; buf.height = H;
const g = buf.getContext('2d');
const bgc = document.createElement('canvas'); bgc.width = W; bgc.height = H;
const bgx = bgc.getContext('2d');
const dark = document.createElement('canvas'); dark.width = W; dark.height = H;
const dx = dark.getContext('2d');
let layout = { sc: 3, ox: 0, oy: 0, cw: 0, ch: 0, dpr: 1 };

// ── 저장 ────────────────────────────────────────────────
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 저장 불가 */ } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { /* 저장 불가 */ } },
};
const OPT_KEY = 'kaltoe-opt-v1', SAVE_KEY = 'kaltoe-save-v1', BEST_KEY = 'kaltoe-best-v1';
const opt = Object.assign({ music: 0.6, sfx: 0.8, tts: true, shake: true, touch: 'auto' }, store.get(OPT_KEY, {}));
AU.setVol(opt.music, opt.sfx); AU.tts = opt.tts;
let save = store.get(SAVE_KEY, null);

// ── 게임 상태 ───────────────────────────────────────────
const G = {
  mode: 'title', ri: 0, s: null, deaths: 0, ms: 0, roomDeaths: {}, perm: {},
  fx: [], bubbles: [], kakao: [], banner: null, deathMsg: null, shake: 0, t: 0,
  fade: 0, fadeTo: null, card: null, deathT: 0, fakeSeen: new Set(), bgKey: '', lastSay: 0, cleared: false,
  floaters: [], hint: null,
};
KT.G = G;

// ── 입력 ────────────────────────────────────────────────
const held = new Set();
const KEYMAP = {
  ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'j', KeyW: 'j', KeyZ: 'j', Space: 'j', KeyK: 'j', KeyX: 'j', KeyC: 'j',
  ArrowDown: 'd', KeyS: 'd',
};
const touch = { l: false, r: false, j: false, d: false };
let padPrev = {};
function readPad() {
  const out = { l: false, r: false, j: false, d: false, start: false };
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const p of pads) {
    if (!p) continue;
    const ax = p.axes[0] || 0, ay = p.axes[1] || 0, b = (i) => p.buttons[i] && p.buttons[i].pressed;
    if (ax < -0.4 || b(14)) out.l = true;
    if (ax > 0.4 || b(15)) out.r = true;
    if (ay > 0.6 || b(13)) out.d = true;
    if (b(0) || b(1) || b(12)) out.j = true;
    if (b(9)) out.start = true;
  }
  return out;
}
// 시범 플레이: 저장된 입력 묶음("rj12 l4 ...")을 풀어서 한 프레임씩 넣는다
function unpackDemo(str) {
  const out = [];
  for (const tok of str.split(' ')) {
    const m = /^([lrjd-]+?)(\d+)$/.exec(tok);
    if (!m) continue;
    const i = { l: m[1].includes('l'), r: m[1].includes('r'), j: m[1].includes('j'), d: m[1].includes('d') };
    for (let k = 0; k < +m[2]; k++) out.push(i);
  }
  return out;
}
function input() {
  if (G.demo) {
    const p = readPad();
    if ((held.size || touch.j || touch.l || touch.r || p.j) && G.demo.i > 20) { stopDemo(); return { l: false, r: false, j: false, d: false }; }
    return G.demo.list[G.demo.i++] || { l: false, r: false, j: false, d: false };
  }
  const p = readPad();
  if (p.start && !padPrev.start) togglePause();
  if (G.mode !== 'play' && p.j && !padPrev.j) anyKey();
  padPrev = p;
  return {
    l: held.has('l') || touch.l || p.l, r: held.has('r') || touch.r || p.r,
    j: held.has('j') || touch.j || p.j, d: held.has('d') || touch.d || p.d,
  };
}
addEventListener('keydown', (e) => {
  AU.unlock();
  const k = KEYMAP[e.code];
  if (k) { held.add(k); e.preventDefault(); }
  if (e.repeat) return;
  if (e.code === 'Escape' || e.code === 'KeyP') { togglePause(); e.preventDefault(); }
  else if (e.code === 'KeyR' && G.mode === 'play' && G.s && !G.s.dead) restartRoom();
  else if (e.code === 'KeyM') { opt.music = opt.music ? 0 : 0.6; AU.setVol(opt.music, opt.sfx); store.set(OPT_KEY, opt); syncOpt(); }
  else if (k === 'j' || e.code === 'Enter') anyKey();
});
addEventListener('keyup', (e) => { const k = KEYMAP[e.code]; if (k) held.delete(k); });
addEventListener('blur', () => { held.clear(); for (const k in touch) touch[k] = false; });

// 터치 버튼: 손가락마다 어떤 버튼 위에 있는지 계속 추적 (미끄러지듯 옮겨도 동작)
const tbtn = [...document.querySelectorAll('[data-key]')];
const fingers = new Map();
function refreshTouch() {
  for (const k in touch) touch[k] = false;
  for (const k of fingers.values()) if (k) touch[k] = true;
  for (const b of tbtn) b.classList.toggle('on', !!touch[b.dataset.key]);
}
function keyAt(x, y) {
  for (const b of tbtn) {
    const r = b.getBoundingClientRect(), pad = 14;
    if (x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad) return b.dataset.key;
  }
  return null;
}
const pad = $('pad');
function onTouch(e) {
  AU.unlock();
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (e.type === 'touchend' || e.type === 'touchcancel') fingers.delete(t.identifier);
    else fingers.set(t.identifier, keyAt(t.clientX, t.clientY));
  }
  refreshTouch();
}
for (const ev of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) pad.addEventListener(ev, onTouch, { passive: false });
let usingTouch = false;
addEventListener('touchstart', () => { if (!usingTouch) { usingTouch = true; syncTouch(); } }, { passive: true });
function syncTouch() {
  const show = opt.touch === 'on' || (opt.touch === 'auto' && (usingTouch || matchMedia('(pointer: coarse)').matches));
  document.body.classList.toggle('touch', show && G.mode === 'play');
  resize();
}
$('btn-pause').addEventListener('click', () => togglePause());
view.addEventListener('pointerdown', () => { AU.unlock(); if (G.mode !== 'play') anyKey(); });

// ── 화면 크기 ────────────────────────────────────────────
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const cw = Math.round(innerWidth * dpr), ch = Math.round(innerHeight * dpr);
  if (view.width !== cw || view.height !== ch) { view.width = cw; view.height = ch; }
  const portrait = innerHeight > innerWidth * 1.1;
  // 가로 화면에서 터치 버튼이 보이면 양옆에 버튼 자리를 비워 둔다
  const reserve = document.body.classList.contains('touch') && !portrait ? Math.min(150 * dpr, cw * 0.2) : 0;
  let sc = Math.min((cw - reserve * 2) / W, ch / H);
  if (sc >= 2) sc = Math.floor(sc);
  const ox = Math.floor((cw - W * sc) / 2);
  const oy = portrait ? Math.floor(Math.min((ch - H * sc) / 2, ch * 0.12)) : Math.floor((ch - H * sc) / 2);
  layout = { sc, ox, oy, cw, ch, dpr, portrait };
  document.documentElement.style.setProperty('--gbot', ((oy + H * sc) / dpr).toFixed(0) + 'px');
  document.documentElement.style.setProperty('--gside', (ox / dpr).toFixed(0) + 'px');
}
addEventListener('resize', resize);
resize();

// ── 방 흐름 ──────────────────────────────────────────────
const room = () => KT.rooms[G.ri];
function loadRoom(ri, keepPerm) {
  G.ri = ri;
  if (!keepPerm) G.perm = {};
  G.s = C.initRoom(ri, G.perm);
  G.perm = G.s.perm;
  G.bubbles = G.bubbles.filter((b) => b.keep);
  G.fakeSeen = new Set();
  G.bgKey = '';
  G.deathT = 0;
  G.banner = null;
  const R = room();
  AU.music(R.music || KT.stages[R.stage].music);
}
function restartRoom() { loadRoom(G.ri, true); }
function startDemo() {
  const R = room(), d = KT.demos && KT.demos[R.id];
  if (!d) return;
  G.demo = { list: unpackDemo(d), i: 0, deaths: G.deaths, ms: G.ms, perm: G.perm };
  G.perm = {};
  loadRoom(G.ri, false);
  held.clear();
  G.bubbles.push({ text: '인턴: 선배님 이렇게 하시면 돼요~ (저는 이미 퇴근했어요)', who: 'npc', t: 0, dur: 200, at: [W / 2, 70] });
}
function stopDemo() {
  if (!G.demo) return;
  const d = G.demo; G.demo = null;
  G.deaths = d.deaths; G.ms = d.ms; G.perm = d.perm;
  loadRoom(G.ri, true);
}

function startGame(fresh) {
  if (fresh || !save) {
    save = { ri: 0, deaths: 0, ms: 0, roomDeaths: {}, started: Date.now() };
  }
  G.deaths = save.deaths; G.ms = save.ms; G.roomDeaths = save.roomDeaths || {};
  hideScreens();
  if (fresh) story(X.intro, () => enterRoom(0, true));
  else enterRoom(save.ri, true);
}
function writeSave() {
  save = { ri: G.ri, deaths: G.deaths, ms: G.ms, roomDeaths: G.roomDeaths, started: save ? save.started : Date.now() };
  store.set(SAVE_KEY, save);
}
function enterRoom(ri, showCard) {
  const R = KT.rooms[ri];
  const prev = KT.rooms[G.ri];
  const newStage = showCard || !prev || prev.stage !== R.stage || ri === 0;
  loadRoom(ri);
  writeSave();
  G.mode = 'play';
  syncTouch();
  if (newStage && !R.ending) { G.card = { t: 0, stage: R.stage }; AU.music(KT.stages[R.stage].music); }
  else G.card = null;
  G.roomCard = { t: 0 };
}
function roomDone(how) {
  AU.sfx('door');
  if (G.demo) { G.floaters.push({ x: W / 2, y: 90, text: '시범 끝! 이제 직접 해 보세요', t: -40 }); setTimeout(stopDemo, 900); return; }
  const R = room();
  if (R.ending || how === 'bed') { ending(); return; }
  G.fadeTo = () => {
    if (G.ri + 1 >= KT.rooms.length) { ending(); return; }
    enterRoom(G.ri + 1, false);
  };
}

// ── 죽음 ────────────────────────────────────────────────
function pick(list, salt) { return list[(Math.floor(Math.random() * 1e6) + (salt || 0)) % list.length]; }
function onDeath(cause) {
  if (G.demo) { AU.sfx('die'); burst(G.s.p.x + 5, G.s.p.y + 11, 1); return; }
  G.deaths++;
  const id = room().id;
  G.roomDeaths[id] = (G.roomDeaths[id] || 0) + 1;
  writeSave();
  let m = X.milestone[G.deaths];
  if (!m) {
    const pool = X.death[cause] || [];
    m = pool.length && Math.random() < 0.8 ? pick(pool) : pick(X.generic);
  }
  G.deathMsg = { who: m[0], text: m[1], t: 0 };
  if (m[0] === 'bujang' || m[0] === 'mom') AU.say(m[1].replace(/^엄마: /, ''), m[0]);
  AU.sfx('die');
  if (opt.shake) G.shake = 6;
  const s = G.s, p = s.p;
  burst(p.x + p.w / 2, p.y + p.h / 2, p.face);
  G.floaters.push({ x: p.x + p.w / 2, y: p.y - 4, text: '+5분', t: 0 });
}

// ── 파티클 ──────────────────────────────────────────────
function fx(k, x, y, o) {
  o = o || {};
  const add = (n, f) => { for (let i = 0; i < n; i++) G.fx.push(f(i)); };
  const R = Math.random;
  switch (k) {
    case 'dust': add(4, () => ({ x: x + (R() - 0.5) * 8, y, vx: (R() - 0.5) * 1.2 + (o.dir || 0) * 0.8, vy: -R() * 0.6, g: 0.02, life: 18, c: 'rgba(230,230,230,0.8)', s: 2 })); break;
    case 'land': add(6, (i) => ({ x: x + (i - 2.5) * 2, y, vx: (i - 2.5) * 0.4, vy: -R() * 0.5, g: 0.02, life: 16, c: 'rgba(230,230,230,0.8)', s: 2 })); break;
    case 'steam': add(6, () => ({ x: x + (R() - 0.5) * 8, y: y - 4, vx: (R() - 0.5) * 0.8, vy: R() * 0.8, g: -0.01, life: 22, c: '#c99a6b', s: 2 })); break;
    case 'sparkle': add(8, (i) => { const a = i / 8 * Math.PI * 2; return { x, y, vx: Math.cos(a) * 1.4, vy: Math.sin(a) * 1.4, g: 0, life: 16, c: '#ffe14d', s: 1 }; }); break;
    case 'pop': add(6, (i) => { const a = i / 6 * Math.PI * 2; return { x, y, vx: Math.cos(a), vy: Math.sin(a), g: 0, life: 12, c: '#ffffff', s: 1 }; }); break;
    case 'crumble': add(6, () => ({ x: x + (R() - 0.5) * 12, y: y + (R() - 0.5) * 8, vx: (R() - 0.5) * 1, vy: -R(), g: 0.25, life: 30, c: '#9a8e76', s: 3 })); break;
    case 'smash': add(10, () => ({ x, y: y - 3, vx: (R() - 0.5) * 3, vy: -R() * 3, g: 0.25, life: 34, c: o.spr === 'brick' ? '#c0553a' : o.spr === 'lamp' ? '#fffbe0' : '#5b5f6a', s: 2 })); break;
    case 'splat': case 'poop': add(5, () => ({ x, y, vx: (R() - 0.5) * 2, vy: -R() * 1.5, g: 0.2, life: 20, c: '#f2f2ea', s: 2 })); break;
    case 'paper': add(6, () => ({ x, y, vx: (R() - 0.5) * 2, vy: -R() * 2, g: 0.05, life: 40, c: '#fbfbf5', s: 3 })); break;
    case 'glass': add(8, () => ({ x, y, vx: (R() - 0.5) * 3, vy: -R() * 2.5, g: 0.25, life: 26, c: R() > 0.5 ? '#3fae5a' : '#bdf0c9', s: 2 })); break;
    case 'stars': add(10, (i) => { const a = i / 10 * Math.PI * 2; return { x, y, vx: Math.cos(a) * 2, vy: Math.sin(a) * 2 - 1, g: 0.05, life: 30, c: '#ffe14d', s: 2 }; }); break;
    case 'popspike': add(6, () => ({ x, y, vx: (R() - 0.5) * 2, vy: -R() * 2, g: 0.15, life: 18, c: '#dfe3ea', s: 1 })); break;
  }
}
function burst(x, y, f) {
  const R = Math.random;
  const pieces = [
    { c: '#f7cfa6', s: 5, kind: 'head' }, { c: '#e23a3f', s: 3 }, { c: '#8a5a2c', s: 4 }, { c: '#2d3a66', s: 3 }, { c: '#f5f5f0', s: 4 },
    { c: '#16131d', s: 2 }, { c: '#2b2233', s: 3 },
  ];
  for (const pc of pieces) G.fx.push({ x, y, vx: (R() - 0.5) * 4, vy: -2 - R() * 3, g: 0.22, life: 80, c: pc.c, s: pc.s, bounce: true, kind: pc.kind });
  for (let i = 0; i < 10; i++) G.fx.push({ x, y, vx: (R() - 0.5) * 3, vy: -1 - R() * 3, g: 0.06, life: 70, c: '#fbfbf5', s: 3, paper: true, rot: R() * 6 });
}
function updateFx() {
  for (const p of G.fx) {
    p.vy += p.g; p.x += p.vx; p.y += p.vy; p.life--;
    if (p.paper) { p.vx *= 0.97; p.vy = Math.min(p.vy, 0.8); p.rot += 0.15; }
    if (p.bounce && G.s && C.solidAtPx(G.s, p.x, p.y + p.s)) { p.y -= p.vy; p.vy *= -0.45; p.vx *= 0.7; }
  }
  G.fx = G.fx.filter((p) => p.life > 0);
  if (G.fx.length > 400) G.fx.splice(0, G.fx.length - 400);
}

// ── 시뮬레이션 사건 처리 ─────────────────────────────────
function handleEvents(s) {
  for (const e of s.events) {
    switch (e.e) {
      case 'sfx': AU.sfx(e.n); break;
      case 'fx': fx(e.k, e.x, e.y, e); break;
      case 'die': onDeath(e.cause); break;
      case 'say': {
        G.bubbles = G.bubbles.filter((b) => b.who !== e.who || b.at !== undefined);
        G.bubbles.push({ text: e.text, who: e.who, at: e.at, t: 0, dur: e.dur || 110 });
        if ((e.who === 'boss' || e.who === 'bujang') && G.t - G.lastSay > 60) { AU.say(e.text, 'boss'); G.lastSay = G.t; }
        break;
      }
      case 'kakao': G.kakao.push({ from: e.from, text: e.text, t: 0 }); if (G.kakao.length > 3) G.kakao.shift(); break;
      case 'banner': G.banner = { text: e.text, sub: e.sub, t: 0, dur: e.dur || 90 }; break;
      case 'shake': if (opt.shake) G.shake = Math.max(G.shake, e.a || 3); break;
      case 'music': AU.music(e.name === 'none' ? null : e.name); break;
      case 'reveal': fx('pop', e.c * T + 8, e.r * T + 8); G.floaters.push({ x: e.c * T + 8, y: e.r * T - 2, text: 'ㅋㅋ', t: 0 }); break;
      case 'exit': break;
      case 'revolve': AU.sfx('revolve'); break;
    }
  }
}

// ── 한 틱 ───────────────────────────────────────────────
function tick() {
  G.t++;
  const inp = input();
  if (G.fadeTo) {
    G.fade = Math.min(1, G.fade + 0.09);
    if (G.fade >= 1) { const f = G.fadeTo; G.fadeTo = null; f(); }
  } else if (G.fade > 0) G.fade = Math.max(0, G.fade - 0.07);

  if (G.mode === 'play' && G.s) {
    if (G.card) { G.card.t++; if (G.card.t > 120 || (G.card.t > 30 && inp.j && !G.card.held)) G.card = null; G.card && (G.card.held = inp.j); }
    if (G.roomCard) { G.roomCard.t++; if (G.roomCard.t > 150) G.roomCard = null; }
    const s = G.s;
    if (!G.card && !G.fadeTo) {
      if (s.dead) {
        G.deathT++;
        if (G.deathT === 1) for (let i = 0; i < 2; i++) C.step(s, {});
        if (G.deathT >= 44) { if (G.demo) stopDemo(); else loadRoom(G.ri, true); }
      } else if (!s.done) {
        C.step(s, inp);
        G.ms += 1000 / 60;
        handleEvents(s);
        if (s.done) roomDone(s.done);
        // 가짜 벽을 지나가면 들킨다
        const p = s.p;
        for (let r = Math.floor(p.y / T); r <= Math.floor((p.y + p.h) / T); r++) for (let c = Math.floor(p.x / T); c <= Math.floor((p.x + p.w) / T); c++) {
          if (C.tileAt(s, c, r) === 'F' && !G.fakeSeen.has(c + ',' + r)) { G.fakeSeen.add(c + ',' + r); G.floaters.push({ x: c * T + 8, y: r * T, text: '훼이크!', t: 0 }); }
        }
      }
    }
    if (G.ms % 5000 < 17) writeSave();
  }
  updateFx();
  for (const b of G.bubbles) b.t++;
  G.bubbles = G.bubbles.filter((b) => b.t < b.dur);
  for (const k of G.kakao) k.t++;
  G.kakao = G.kakao.filter((k) => k.t < 220);
  for (const f of G.floaters) f.t++;
  G.floaters = G.floaters.filter((f) => f.t < 50);
  if (G.banner) { G.banner.t++; if (G.banner.t > G.banner.dur) G.banner = null; }
  if (G.deathMsg) { G.deathMsg.t++; if (G.deathMsg.t > 150) G.deathMsg = null; }
  if (G.shake > 0) G.shake = Math.max(0, G.shake - 0.4);
  if (G.mode === 'title') titleTick();
}

// ── 그리기 ──────────────────────────────────────────────
function clockMin() { return 18 * 60 + G.deaths * 5 + Math.floor(G.ms / 1000 / 60 * 6); }
function clockStr(m) {
  const day = Math.floor((m - 0) / (24 * 60)), hh = Math.floor(m / 60) % 24, mm = m % 60;
  return (day > 0 ? `+${day}일 ` : '') + String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
}

function drawWorld(s, R, t) {
  const key = G.ri + ':' + s.gver;
  if (G.bgKey !== key) {
    bgx.clearRect(0, 0, W, H);
    A.staticTexts.length = 0; A.textTarget = A.staticTexts;
    A.drawBgLayer(bgx, s, R, { t, clockMin: clockMin() });
    A.drawTileLayer(bgx, s, R);
    A.textTarget = A.frameTexts;
    G.bgKey = key;
  }
  g.drawImage(bgc, 0, 0);
  A.drawLive(g, s, R, t);
  A.drawLiveDeco(g, s, R, { t, clockMin: clockMin() });
  // 가짜 벽 (들킨 것은 반투명)
  for (const k of G.fakeSeen) {
    const [c, r] = k.split(',').map(Number);
    g.fillStyle = 'rgba(20,18,28,0.55)'; g.fillRect(c * T, r * T, T, T);
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.strokeRect(c * T + 0.5, r * T + 0.5, T - 1, T - 1);
  }
  // 부장님 시야
  for (const e of s.ents) if (e.t === 'watcher' && e.looking) drawCone(e, s);
  for (const e of s.ents) drawEnt(e, s, t);
  A.drawLiveTiles(g, s, R, t);
  if (!s.dead) drawPlayer(s, t);
  for (const e of s.ents) if (e.t === 'flood') A.drawFlood(g, e, t);
  for (const p of G.fx) {
    g.fillStyle = p.c;
    if (p.paper) { g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillRect(-2, -1.5, 4, 3); g.restore(); }
    else if (p.kind === 'head') { g.fillRect(Math.round(p.x) - 3, Math.round(p.y) - 3, 6, 6); g.fillStyle = '#2b2233'; g.fillRect(Math.round(p.x) - 3, Math.round(p.y) - 3, 6, 2); }
    else g.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
  }
  if (R.dark) drawDark(s, t);
  const mg = s.ents.find((e) => e.t === 'mugung');
  if (mg && mg.ph === 'look') { g.fillStyle = `rgba(200,0,30,${0.12 + Math.sin(t * 0.3) * 0.04})`; g.fillRect(0, 0, W, H); }
}

function drawCone(e, s) {
  const ex = e.x + 7 + e.dir * 3, ey = e.y + 7;
  g.fillStyle = s.dead && s.dead.who === e.id ? 'rgba(255,60,60,0.35)' : 'rgba(255,230,90,0.2)';
  g.beginPath(); g.moveTo(ex, ey);
  const half = Math.atan(e.fov) + 0.06;
  for (let i = 0; i <= 24; i++) {
    const a = (e.dir > 0 ? 0 : Math.PI) + (-half + (2 * half * i) / 24) * (e.dir > 0 ? 1 : -1);
    let d = 0;
    while (d < e.range) { d += 3; if (C.solidAtPx(s, ex + Math.cos(a) * d, ey + Math.sin(a) * d)) break; }
    g.lineTo(ex + Math.cos(a) * d, ey + Math.sin(a) * d);
  }
  g.closePath(); g.fill();
}

function drawDark(s, t) {
  const flick = (t % 260) < 7 || ((t % 260) > 12 && (t % 260) < 16);
  dx.globalCompositeOperation = 'source-over';
  dx.clearRect(0, 0, W, H);
  dx.fillStyle = flick ? 'rgba(5,6,12,0.35)' : 'rgba(5,6,12,0.96)';
  dx.fillRect(0, 0, W, H);
  dx.globalCompositeOperation = 'destination-out';
  const hole = (x, y, r, a) => {
    const gr = dx.createRadialGradient(x, y, r * 0.3, x, y, r);
    gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    dx.fillStyle = gr; dx.beginPath(); dx.arc(x, y, r, 0, 7); dx.fill();
  };
  const p = s.p;
  if (!s.dead) hole(p.x + p.w / 2, p.y + p.h / 2, 58, 1);
  for (const e of s.ents) if (e.t === 'door' || e.t === 'sign') hole(e.x + e.w / 2, e.y + e.h / 2, 22, 0.8);
  for (const d of room().deco || []) if (d.k === 'exitsign') hole(d.c * T + 12, d.r * T + 7, 26, 0.9);
  dx.globalCompositeOperation = 'source-over';
  g.drawImage(dark, 0, 0);
}

function drawEnt(e, s, t) {
  switch (e.t) {
    case 'coffee': A.drawCoffee(g, e, t); break;
    case 'spring': A.drawSpring(g, e); break;
    case 'door': A.drawDoor(g, e, t, room()); break;
    case 'sign': A.drawSign(g, e); break;
    case 'npc': A.drawNpc(g, e.x + 7, e.y + e.h, e.dir, e.spr, t, false); break;
    case 'watcher': {
      const mode = s.dead && s.dead.who === e.id ? 'caught' : e.turn > 0 ? 'look' : e.dir === 0 ? 'phone' : 'look';
      A.drawBujang(g, e.x + 7, e.y + e.h, e.face || -1, mode, t);
      if (e.turn > 0) A.text(g, '?', e.x + 7, e.y - 12, '#ffe14d', 11, 0.5, true, '#16131d');
      if (s.dead && s.dead.who === e.id) A.text(g, '!', e.x + 7, e.y - 13, '#ff4040', 16, 0.5, true, '#16131d');
      break;
    }
    case 'mugung': {
      const back = e.ph === 'chant' || e.ph === 'back' && e.tm < 4;
      const f = back ? e.face : -e.face;
      A.drawBujang(g, e.x + 7, e.y + e.h, f, back ? 'back' : (s.dead && s.dead.who === e.id) ? 'caught' : 'angry', t);
      if (e.ph === 'turn' || e.ph === 'look') A.text(g, '!', e.x + 7, e.y - 13, '#ff4040', 16, 0.5, true, '#16131d');
      break;
    }
    case 'pigeon': A.drawPigeon(g, e, t); break;
    case 'proj': A.drawProj(g, e, t); break;
    case 'mover': A.drawMover(g, e, t); break;
    case 'faller': A.drawFaller(g, e, t); break;
    case 'crusher': A.drawCrusher(g, e, t); break;
    case 'laser': A.drawLaser(g, e, t); break;
    case 'plat': A.drawPlatEnt(g, e, t); break;
    case 'soju': A.drawSoju(g, e); break;
    case 'key': A.drawKey(g, e); break;
    case 'boss': A.drawBoss(g, e, t); break;
    case 'bed': A.drawBed(g, e); break;
  }
}

function drawPlayer(s, t) {
  const p = s.p;
  const cx = p.x + p.w / 2, by = p.y + p.h;
  const run = p.ground && Math.abs(p.vx) > 0.2 ? p.anim * 0.32 : 0;
  const near = s.ents.some((e) => (e.t === 'watcher' && e.looking) || (e.t === 'mugung' && (e.ph === 'look' || e.ph === 'turn')));
  A.drawKim(g, cx, by, p.face, {
    run, air: !p.ground, vy: p.vy, slide: p.sliding, speed: Math.abs(p.vx), panic: p.vy > 4 || near, sweat: p.sliding || near,
    drunk: s.drunk, coffee: p.air > 0, t, blink: (t % 180) < 6, bob: p.ground && !run && (t % 60) < 30 ? 0 : 0,
  });
  if (s.drunk && t % 40 < 20) A.text(g, '♪', cx + 6, by - 32, '#ff7a8a', 11, 0.5);
}

// 화면 위 글자 (고해상도, 게임 좌표 기준)
function uiFont(size, bold) { return `${bold ? 'bold ' : ''}${size}px ${A.font}`; }
function uiText(str, x, y, size, color, align, bold, shadow) {
  vx.font = uiFont(size, bold); vx.textAlign = align || 'left'; vx.textBaseline = 'top';
  if (shadow) { vx.fillStyle = shadow; vx.fillText(str, x + size * 0.09, y + size * 0.09); }
  vx.fillStyle = color; vx.fillText(str, x, y);
}
function wrap(str, maxW, size) {
  vx.font = uiFont(size);
  const out = [];
  for (const para of String(str).split('\n')) {
    let line = '';
    for (const ch of para) {
      const test = line + ch;
      if (vx.measureText(test).width > maxW && line) {
        const sp = line.lastIndexOf(' ');
        if (sp > line.length * 0.5) { out.push(line.slice(0, sp)); line = line.slice(sp + 1) + ch; }
        else { out.push(line); line = ch; }
      } else line = test;
    }
    out.push(line);
  }
  return out;
}
function panel(x, y, w, h, bg, edge) {
  vx.fillStyle = '#16131d'; vx.fillRect(x - 1, y - 1, w + 2, h + 2);
  vx.fillStyle = bg; vx.fillRect(x, y, w, h);
  if (edge) { vx.fillStyle = edge; vx.fillRect(x, y + h - 1.2, w, 1.2); }
}
const WHO = {
  me: { name: '김대리', bg: '#ffffff', ink: '#1f1d2b', tag: '#3d7be0' },
  bujang: { name: '부장님', bg: '#fff1e8', ink: '#5a1d12', tag: '#d63a3a' },
  boss: { name: '부장님', bg: '#fff1e8', ink: '#5a1d12', tag: '#d63a3a' },
  mom: { name: '엄마', bg: '#fff4fa', ink: '#5a1d3a', tag: '#e57ab8' },
  sys: { name: '', bg: '#1f2433', ink: '#e8f1ff', tag: '#7bd3ff' },
  door: { name: '문', bg: '#fff8e1', ink: '#3a2a10', tag: '#a8743f' },
  npc: { name: '', bg: '#ffffff', ink: '#1f1d2b', tag: '#7a8288' },
};

let placed = [];
function bubble(text, ax, ay, who, alpha) {
  const st = WHO[who] || WHO.npc;
  const size = 7, lines = wrap(text, 130, size), lh = size + 2;
  vx.font = uiFont(size);
  let w = 0; for (const l of lines) w = Math.max(w, vx.measureText(l).width);
  w = Math.ceil(w) + 8; const h = lines.length * lh + 5;
  let x = Math.round(ax - w / 2), y = Math.round(ay - h - 6);
  x = Math.max(3, Math.min(W - w - 3, x)); if (y < 3) y = 3;
  for (let tries = 0; tries < 6; tries++) {
    const hit = placed.find((r) => x < r.x + r.w + 2 && x + w + 2 > r.x && y < r.y + r.h + 2 && y + h + 2 > r.y);
    if (!hit) break;
    y = hit.y - h - 4;
    if (y < 3) { y = hit.y + hit.h + 4; }
  }
  placed.push({ x, y, w, h });
  vx.globalAlpha = alpha;
  panel(x, y, w, h, st.bg, st.tag);
  vx.fillStyle = '#16131d'; vx.fillRect(Math.round(ax) - 2, y + h, 4, 3);
  vx.fillStyle = st.bg; vx.fillRect(Math.round(ax) - 1, y + h - 1, 2, 3);
  lines.forEach((l, i) => uiText(l, x + 4, y + 3 + i * lh, size, st.ink));
  vx.globalAlpha = 1;
}

function drawOverlay(s, R, t) {
  placed = [];
  // 표지판 글
  for (const e of s.ents) if (e.t === 'sign' && e.near && e.text) bubble(e.text, e.x + 8, e.y - 2, 'npc', 1);
  // 말풍선
  for (const b of G.bubbles) {
    const a = Math.min(1, (b.dur - b.t) / 15, b.t / 4);
    let ax, ay;
    if (b.at) { ax = b.at[0]; ay = b.at[1]; }
    else if (b.who === 'sys') { ax = W / 2; ay = 60; }
    else { const p = s.p; ax = p.x + p.w / 2; ay = p.y - 2; }
    bubble(b.text, ax, ay, b.who, a);
  }
  // 무궁화 노래
  for (const e of s.ents) if (e.t === 'mugung') {
    let str = '';
    if (e.ph === 'chant') for (let i = 0; i < e.syl; i++) str += KT.ENT.mugung.SYL[i];
    else if (e.ph === 'turn' || e.ph === 'look') str = '무궁화 꽃이 피었습니다!';
    if (str) bubble(str.trim(), e.x + 7, e.y - 2, 'bujang', 1);
  }
  for (const f of G.floaters) uiText(f.text, f.x, f.y - f.t * 0.4, 7, f.t > 35 ? 'rgba(255,225,77,0.5)' : '#ffe14d', 'center', true, '#16131d');

  // 위쪽 정보줄
  const st = KT.stages[R.stage];
  panel(4, 4, 116, 13, 'rgba(22,19,29,0.82)');
  uiText(`${R.id}  ${R.name}`, 8, 6.5, 7, '#f4efe3', 'left', true);
  const cm = clockMin();
  panel(W - 92, 4, 88, 13, 'rgba(22,19,29,0.82)');
  uiText('🕕', W - 89, 6, 7, '#fff');
  uiText(clockStr(cm), W - 79, 6.5, 7, cm < 19 * 60 ? '#7dff9a' : cm < 24 * 60 ? '#ffe14d' : '#ff6b6b', 'left', true);
  uiText(`야근 ${G.deaths}회`, W - 8, 6.5, 7, '#f4efe3', 'right');
  if (s.p.air > 0 && !s.dead) { panel(4, 20, 50, 11, 'rgba(22,19,29,0.82)'); uiText('☕ 카페인 충전', 7, 21.5, 6, '#e0bb93'); }
  if (s.drunk && !s.dead) { panel(4, 33, 64, 11, 'rgba(22,19,29,0.82)'); uiText('🍶 방향 거꾸로!', 7, 34.5, 6, '#ff9aa8'); }
  if (s.vars.code !== undefined && R.id === '5-2') {
    panel(W / 2 - 40, 20, 80, 13, '#1d2a35'); uiText('입력: ' + ((s.vars.code || '').replace(/./g, '*') || '----'), W / 2, 22.5, 7, '#7bd3ff', 'center', true);
  }

  // 메신저 알림
  G.kakao.forEach((k, i) => {
    const slide = Math.min(1, k.t / 10) * Math.min(1, (220 - k.t) / 12);
    const w = 150, x = W - (w + 6) * slide, y = 22 + i * 30;
    panel(x, y, w, 26, '#fff7cc', '#f2c12e');
    vx.fillStyle = '#ffe14d'; vx.fillRect(x + 3, y + 3, 12, 12); uiText('톡', x + 9, y + 5, 6, '#3a2a10', 'center', true);
    uiText(k.from, x + 19, y + 3, 6, '#7a5a10', 'left', true);
    uiText('지금', x + w - 4, y + 3, 5, '#a08a50', 'right');
    uiText(k.text.length > 26 ? k.text.slice(0, 25) + '…' : k.text, x + 19, y + 12, 6.5, '#2b2410');
  });

  // 큰 글씨 (가짜 클리어 등)
  if (G.banner) {
    const b = G.banner, k = Math.min(1, b.t / 8);
    vx.globalAlpha = Math.min(1, (b.dur - b.t) / 10);
    uiText(b.text, W / 2, 70 - (1 - k) * 20, 26, '#ffe14d', 'center', true, '#16131d');
    if (b.sub) uiText(b.sub, W / 2, 100, 9, '#ffffff', 'center', false, '#16131d');
    vx.globalAlpha = 1;
  }

  // 죽었을 때 한마디
  if (G.deathMsg) {
    const m = G.deathMsg, st2 = WHO[m.who] || WHO.me, a = Math.min(1, m.t / 5, (150 - m.t) / 20);
    vx.globalAlpha = a;
    const size = 8, lines = wrap(m.text, 230, size);
    const w = 250, h = 18 + lines.length * 10, x = W / 2 - w / 2, y = 30 - (m.t < 8 ? (8 - m.t) * 2 : 0);
    panel(x, y, w, h, st2.bg, st2.tag);
    if (st2.name) { vx.fillStyle = st2.tag; vx.fillRect(x, y - 9, vx.measureText ? 34 : 34, 10); uiText(st2.name, x + 4, y - 8, 6.5, '#fff', 'left', true); }
    lines.forEach((l, i) => uiText(l, W / 2, y + 5 + i * 10, size, st2.ink, 'center', m.who !== 'me'));
    uiText(`야근 +5분  ·  총 ${G.deaths}회`, W / 2, y + h - 10, 6, '#8a8494', 'center');
    vx.globalAlpha = 1;
  }

  if (G.demo) {
    panel(W / 2 - 70, H - 22, 140, 14, 'rgba(22,19,29,0.85)', '#ffe14d');
    uiText('▶ 인턴의 시범 중 · 아무 키나 누르면 중단', W / 2, H - 19, 6.5, '#ffe14d', 'center', true);
  }
  // 방 이름 카드
  if (G.roomCard && !G.card) {
    const k = G.roomCard.t, a = Math.min(1, k / 10, (150 - k) / 20);
    vx.globalAlpha = Math.max(0, a);
    uiText(R.name, W / 2, 30, 12, '#ffffff', 'center', true, '#16131d');
    vx.globalAlpha = 1;
  }
}

function drawCard(t) {
  const st = KT.stages[G.card.stage];
  vx.fillStyle = '#14121c'; vx.fillRect(0, 0, W, H);
  const k = G.card.t;
  uiText(`STAGE ${G.card.stage + 1}`, W / 2, 62, 10, '#ffe14d', 'center', true);
  uiText(st.name, W / 2, 80, 22, '#f4efe3', 'center', true);
  uiText(`"${st.sub}"`, W / 2, 112, 9, '#a9a3b8', 'center');
  uiText(clockStr(clockMin()), W / 2, 140, 12, '#7dff9a', 'center', true);
  if (k > 30 && (k >> 4) % 2) uiText('점프 키로 시작', W / 2, 186, 7, '#6d6780', 'center');
}

function render() {
  resize();
  const { sc, ox, oy, cw, ch } = layout;
  vx.setTransform(1, 0, 0, 1, 0, 0);
  vx.imageSmoothingEnabled = false;
  vx.fillStyle = '#0d0b12'; vx.fillRect(0, 0, cw, ch);
  const t = G.t;
  const s = G.s, R = s ? room() : null;
  A.frameTexts.length = 0; A.textTarget = A.frameTexts;
  let sx = 0, sy = 0;
  if (G.shake > 0) { sx = Math.round((Math.random() - 0.5) * G.shake) * sc; sy = Math.round((Math.random() - 0.5) * G.shake) * sc; }
  if (G.mode === 'title' || G.mode === 'menu') {
    drawTitleScene(t);
    vx.drawImage(buf, ox, oy, W * sc, H * sc);
  } else if (G.mode === 'story' || G.mode === 'ending') {
    drawStoryScene(t);
    vx.drawImage(buf, ox, oy, W * sc, H * sc);
  } else if (s && R) {
    g.save();
    drawWorld(s, R, t);
    g.restore();
    if (R.drunk || s.drunk) {
      // 술 취하면 화면이 출렁
      const k = Math.sin(t * 0.05) * 2;
      for (let y = 0; y < H; y += 4) vx.drawImage(buf, 0, y, W, 4, ox + sx + Math.round(Math.sin(t * 0.07 + y * 0.05) * k) * sc, oy + sy + y * sc, W * sc, 4 * sc);
    } else vx.drawImage(buf, ox + sx, oy + sy, W * sc, H * sc);
  }
  vx.setTransform(sc, 0, 0, sc, ox + sx, oy + sy);
  if (G.mode === 'title' || G.mode === 'menu' || G.mode === 'story' || G.mode === 'ending') A.flushTexts(vx, A.frameTexts);
  else if (s && R && !(G.mode === 'play' && G.card)) {
    const p = s.p;
    const fade = R.dark ? (q) => Math.max(0, Math.min(1, 1.6 - Math.hypot(q.x - (p.x + 5), q.y - (p.y + 11)) / 50)) : null;
    A.flushTexts(vx, A.staticTexts, fade);
    A.flushTexts(vx, A.frameTexts, fade);
  }
  vx.setTransform(sc, 0, 0, sc, ox, oy);
  if (G.mode === 'play' && s) {
    if (G.card) drawCard(t);
    else drawOverlay(s, R, t);
  } else if (G.mode === 'story' || G.mode === 'ending') drawStory(t);
  if (G.fade > 0) { vx.fillStyle = `rgba(13,11,18,${G.fade})`; vx.fillRect(-ox / sc, -oy / sc, cw / sc, ch / sc); }
  vx.setTransform(1, 0, 0, 1, 0, 0);
}

// ── 타이틀 장면 (캔버스 뒤 배경) ─────────────────────────
const titleRoom = { s: null };
function drawTitleScene(t) {
  if (!titleRoom.s) titleRoom.s = C.initRoom(0, {});
  const s = titleRoom.s, R = KT.rooms[0];
  bgx.clearRect(0, 0, W, H);
  A.drawBgLayer(bgx, s, R, { t, clockMin: 17 * 60 + 59 });
  A.drawTileLayer(bgx, s, R);
  g.drawImage(bgc, 0, 0);
  A.drawLiveDeco(g, s, R, { t, clockMin: 17 * 60 + 59 + (t % 240 > 200 ? 1 : 0) });
  const bx = 300 + Math.sin(t * 0.01) * 30;
  A.drawBujang(g, bx, 208, Math.cos(t * 0.01) > 0 ? 1 : -1, (t >> 7) % 3 === 0 ? 'phone' : 'look', t);
  const kx = 120 + ((t * 0.6) % 220);
  A.drawKim(g, kx, 208, 1, { run: t * 0.32, speed: 2, t, sweat: true, panic: true });
  g.fillStyle = 'rgba(13,11,18,0.35)'; g.fillRect(0, 0, W, H);
}
function titleTick() { }

// ── 이야기 / 엔딩 (글자가 한 글자씩) ──────────────────────
let storyState = null;
function story(lines, done, opts) {
  storyState = { lines, i: 0, t: 0, done, opts: opts || {} };
  G.mode = opts && opts.ending ? 'ending' : 'story';
  syncTouch();
  AU.music(opts && opts.music ? opts.music : 'title');
}
function storyAdvance() {
  if (!storyState) return;
  const cur = storyState.lines[storyState.i];
  const shown = Math.floor(storyState.t / 2);
  if (shown < cur.length) { storyState.t = cur.length * 2; return; }
  storyState.i++; storyState.t = 0;
  if (storyState.opts.onLine) storyState.opts.onLine(storyState.i);
  if (storyState.i >= storyState.lines.length) { const d = storyState.done; storyState = null; d(); }
}
// 이야기 뒤에 깔리는 장면 (저해상도 버퍼에 그린다)
function drawStoryScene(t) {
  if (!storyState) return;
  const i = storyState.i;
  g.clearRect(0, 0, W, H);
  if (storyState.opts.ending) {
    const R = KT.rooms.find((r) => r.id === '5-4'), s0 = C.initRoom(KT.rooms.indexOf(R), {});
    A.drawBgLayer(g, s0, R, { t });
    A.drawTileLayer(g, s0, R);
    const bed = s0.ents.find((e) => e.t === 'bed');
    A.drawBed(g, bed);
    if (i >= 1) A.drawSleeping(g, bed.x + 4, bed.y - 8, t); else A.drawKim(g, bed.x - 30, 208, 1, { t, sweat: true });
    if (i >= 2) {
      A.drawDoor(g, { x: 340, y: 176, w: 16, h: 32, spr: 'bedroom', label: '' }, t);
      if (i === 2) A.drawNpc(g, 330, 208, -1, 'guard', t, false);
      A.drawChicken(g, 300, 196, i >= 4 ? 0 : t);
    }
    g.fillStyle = `rgba(13,11,18,${i >= 4 ? 0.55 : 0.35})`; g.fillRect(0, 0, W, H);
  } else {
    const R = KT.rooms[2], s0 = C.initRoom(2, {});
    A.drawBgLayer(g, s0, R, { t, clockMin: 17 * 60 + 59 });
    A.drawTileLayer(g, s0, R);
    A.drawBujang(g, 12 * 16 + 8, 208, -1, i >= 3 ? 'angry' : 'phone', t);
    A.drawKim(g, 48, 208, 1, { t, sweat: i >= 3, panic: i >= 3, happy: i === 2 });
    if (i === 2) {
      // 머릿속 치킨
      g.fillStyle = '#ffffff'; g.fillRect(56, 140, 40, 24); g.fillRect(50, 168, 4, 4); g.fillRect(46, 176, 3, 3);
      g.fillStyle = OUTC; g.fillRect(56, 140, 40, 1); g.fillRect(56, 163, 40, 1); g.fillRect(56, 140, 1, 24); g.fillRect(95, 140, 1, 24);
      A.drawChicken(g, 66, 146, t);
    }
    g.fillStyle = 'rgba(13,11,18,0.55)'; g.fillRect(0, 0, W, H);
  }
}
const OUTC = '#16131d';
function drawStory(t) {
  if (!storyState) { vx.fillStyle = '#0d0b12'; vx.fillRect(0, 0, W, H); return; }
  storyState.t++;
  const cur = storyState.lines[storyState.i] || '';
  const n = Math.min(cur.length, Math.floor(storyState.t / 2));
  if (n < cur.length && storyState.t % 4 === 0 && cur[n] !== ' ' && cur[n] !== '\n') AU.sfx('type');
  const text = cur.slice(0, n);
  const lines = text.split('\n');
  const total = cur.split('\n').length;
  panel(W / 2 - 150, 52 - (total - 1) * 8, 300, total * 16 + 14, 'rgba(13,11,18,0.82)', '#ffe14d');
  lines.forEach((l, i) => uiText(l, W / 2, 60 + i * 16 - (total - 1) * 8, 11, '#f4efe3', 'center', false, '#000'));
  if (n >= cur.length && (t >> 4) % 2) uiText('▼', W / 2, 170, 8, '#ffe14d', 'center');
  uiText('점프 키 / 터치로 넘기기', W - 6, H - 12, 6, '#5d576b', 'right');
}

function anyKey() {
  if (G.mode === 'story' || G.mode === 'ending') { AU.unlock(); storyAdvance(); }
}

// ── 엔딩 ────────────────────────────────────────────────
function ending() {
  writeSave();
  const final = { deaths: G.deaths, ms: G.ms, mins: clockMin(), roomDeaths: G.roomDeaths };
  store.del(SAVE_KEY); save = null;
  const best = store.get(BEST_KEY, null);
  if (!best || final.mins < best.mins) store.set(BEST_KEY, { mins: final.mins, deaths: final.deaths, at: Date.now() });
  G.fadeTo = () => {
    G.s = null;
    story(X.ending, () => showEnd(final), {
      ending: true, music: 'ending',
      onLine: (i) => { if (i === 2) AU.sfx('door'); if (i === 4) { AU.music(null); } },
    });
  };
}
function showEnd(final) {
  AU.sfx('wake');
  G.mode = 'menu';
  const [rank, desc] = X.rank(final.mins);
  let worst = null;
  for (const id in final.roomDeaths) if (!worst || final.roomDeaths[id] > final.roomDeaths[worst]) worst = id;
  const wr = worst ? KT.rooms.find((r) => r.id === worst) : null;
  const sec = Math.floor(final.ms / 1000);
  $('end-time').textContent = clockStr(final.mins);
  $('end-deaths').textContent = final.deaths + '회';
  $('end-play').textContent = `${Math.floor(sec / 60)}분 ${sec % 60}초`;
  $('end-worst').textContent = wr ? `${wr.id} ${wr.name} (${final.roomDeaths[worst]}회)` : '없음 (?!)';
  $('end-rank').textContent = rank;
  $('end-desc').textContent = desc;
  $('end-kakao').textContent = X.endingKakao[1];
  showScreen('end');
}

// ── DOM 화면들 ───────────────────────────────────────────
const screens = ['title', 'settings', 'pause', 'end', 'easy'];
function hideScreens() { for (const id of screens) $(id).hidden = true; }
function showScreen(id) { hideScreens(); $(id).hidden = false; const f = $(id).querySelector('button:not([disabled])'); if (f && !usingTouch) f.focus(); syncTouch(); }
function toTitle() {
  G.mode = 'title'; G.s = null; G.card = null; G.deathMsg = null; G.kakao = []; G.bubbles = [];
  save = store.get(SAVE_KEY, null);
  const cont = $('btn-continue');
  cont.disabled = !save;
  if (save) {
    const r = KT.rooms[save.ri];
    $('cont-info').textContent = r ? `${r.id} ${r.name} · 야근 ${save.deaths}회` : '';
  } else $('cont-info').textContent = '저장된 퇴근 기록 없음';
  const best = store.get(BEST_KEY, null);
  $('best').textContent = best ? `최고 퇴근 기록: ${clockStr(best.mins)} (야근 ${best.deaths}회)` : '아직 퇴근에 성공한 적 없음';
  showScreen('title');
  AU.music('title');
}
function togglePause() {
  if (G.demo) { stopDemo(); return; }
  if (G.mode === 'play') {
    G.mode = 'pause';
    const n = G.roomDeaths[room().id] || 0, has = KT.demos && KT.demos[room().id];
    const b = $('btn-demo');
    b.hidden = !has;
    b.disabled = n < 10;
    $('demo-info').textContent = n < 10 ? `이 방에서 ${10 - n}번 더 죽으면 열림` : '컴퓨터가 찾은 정답 경로';
    showScreen('pause'); AU.sfx('select');
  }
  else if (G.mode === 'pause') resume();
}
function resume() { hideScreens(); G.mode = 'play'; syncTouch(); held.clear(); }

$('btn-new').addEventListener('click', () => { AU.unlock(); AU.sfx('confirm'); showScreen('easy'); });
$('btn-easy').addEventListener('click', () => {
  AU.sfx('buzz');
  const m = $('easy-msg'); m.textContent = X.easy; m.classList.remove('shake'); void m.offsetWidth; m.classList.add('shake');
  $('btn-easy').disabled = true;
  setTimeout(() => { $('btn-easy').disabled = false; m.textContent = ''; startGame(true); }, 1400);
});
$('btn-hard').addEventListener('click', () => { AU.sfx('confirm'); startGame(true); });
$('btn-continue').addEventListener('click', () => { AU.unlock(); AU.sfx('confirm'); startGame(false); });
$('btn-settings').addEventListener('click', () => { AU.unlock(); AU.sfx('select'); settingsFrom = 'title'; showScreen('settings'); });
let quitN = 0;
$('btn-quit').addEventListener('click', () => {
  AU.unlock(); AU.sfx('buzz');
  const m = $('quit-msg'); m.textContent = X.quit[quitN++ % X.quit.length];
  m.classList.remove('shake'); void m.offsetWidth; m.classList.add('shake');
  const b = $('btn-quit'); b.style.transform = `translate(${(Math.random() - 0.5) * 60}px, ${(Math.random() - 0.5) * 16}px) rotate(${(Math.random() - 0.5) * 10}deg)`;
});
$('btn-resume').addEventListener('click', resume);
$('btn-retry').addEventListener('click', () => { resume(); restartRoom(); });
$('btn-demo').addEventListener('click', () => { resume(); startDemo(); });
$('btn-p-settings').addEventListener('click', () => { settingsFrom = 'pause'; showScreen('settings'); });
$('btn-totitle').addEventListener('click', () => { writeSave(); toTitle(); });
$('btn-again').addEventListener('click', () => { AU.sfx('confirm'); showScreen('easy'); });
$('btn-end-title').addEventListener('click', () => toTitle());
let settingsFrom = 'title';
$('btn-s-back').addEventListener('click', () => { if (settingsFrom === 'pause') showScreen('pause'); else toTitle(); });

function syncOpt() {
  $('o-music').value = Math.round(opt.music * 100); $('o-sfx').value = Math.round(opt.sfx * 100);
  $('o-tts').checked = opt.tts; $('o-shake').checked = opt.shake; $('o-touch').value = opt.touch;
  $('o-tts').disabled = !AU.hasVoice();
  $('tts-note').textContent = AU.hasVoice() ? '브라우저 한국어 음성으로 부장님이 직접 말합니다' : '이 기기에는 한국어 음성이 없어 글로만 나옵니다';
}
for (const id of ['o-music', 'o-sfx', 'o-tts', 'o-shake', 'o-touch']) {
  $(id).addEventListener('input', () => {
    opt.music = $('o-music').value / 100; opt.sfx = $('o-sfx').value / 100; opt.tts = $('o-tts').checked; opt.shake = $('o-shake').checked; opt.touch = $('o-touch').value;
    AU.setVol(opt.music, opt.sfx); AU.tts = opt.tts; store.set(OPT_KEY, opt); syncTouch();
    if (id === 'o-sfx') AU.sfx('coffee');
  });
}
$('btn-reset').addEventListener('click', () => {
  const b = $('btn-reset');
  if (b.dataset.armed) { store.del(SAVE_KEY); store.del(BEST_KEY); b.textContent = '지웠습니다'; delete b.dataset.armed; save = null; }
  else { b.dataset.armed = '1'; b.textContent = '정말요? 한 번 더 누르면 지웁니다'; }
});
setTimeout(syncOpt, 300);

// ── 시작 ────────────────────────────────────────────────
let last = performance.now(), acc = 0;
const STEP = 1000 / 60;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = now - last; last = now;
  if (dt > 250) dt = STEP;
  acc += dt;
  let n = 0;
  while (acc >= STEP && n < 4) { if (G.mode !== 'pause') tick(); acc -= STEP; n++; }
  if (n === 4) acc = 0;
  render();
}

// 테스트·디버그용 손잡이 (콘솔에서 KT.debug.go('3-2') 등)
KT.debug = {
  go: (id) => { const ri = KT.rooms.findIndex((r) => r.id === id); if (ri >= 0) { if (!save) save = { ri, deaths: 0, ms: 0, roomDeaths: {} }; hideScreens(); G.deaths = save.deaths; enterRoom(ri, false); G.card = null; } },
  step: (n, inp) => { for (let i = 0; i < (n || 1); i++) tick(); },
  demo: () => startDemo(),
  render,
  G,
};

function boot() {
  $('boot').hidden = true;
  toTitle();
  requestAnimationFrame(frame);
}
if (document.fonts && document.fonts.load) {
  Promise.race([Promise.all([document.fonts.load(`11px ${A.font}`), document.fonts.load(`bold 11px ${A.font}`)]), new Promise((r) => setTimeout(r, 2500))]).then(boot, boot);
} else boot();
})();
