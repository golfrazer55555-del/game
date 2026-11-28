'use strict';
/* =========================================================================
 * 두부멘탈 — game.js
 * 게임 흐름 · 입력(키보드/터치/게임패드) · 카메라 · 내레이터 · 업적 · 저장 · 메뉴
 * ========================================================================= */
(() => {
  const { TS, VW, VH, DT, Level, MapBuilder } = DUBU_WORLD;
  const LEVELS = DUBU_LEVELS;
  const $ = (s) => document.querySelector(s);
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const params = new URLSearchParams(location.search);

  /* ---------------- 저장 ---------------- */
  const SAVE_KEY = 'dubu-mental-v1';
  const DEFAULT_SET = { music: true, sfx: true, tts: true, shake: true, timer: true };
  const save = (() => {
    const d = { unlocked: 0, deaths: 0, time: 0, best: {}, ach: {}, clears: 0, set: Object.assign({}, DEFAULT_SET), stains: {} };
    try {
      const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
      if (s && typeof s === 'object') { Object.assign(d, s); d.set = Object.assign({}, DEFAULT_SET, s.set || {}); d.stains = s.stains || {}; d.best = s.best || {}; d.ach = s.ach || {}; }
    } catch (e) { /* 저장소 막힘: 메모리로만 */ }
    return d;
  })();
  let saveTimer = 0;
  function writeSave(now) {
    if (!now) { saveTimer = 1; return; }
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* 무시 */ }
  }

  /* ---------------- 상태 ---------------- */
  const G = {
    mode: 'boot', L: null, idx: 0, persist: null, deaths: 0, runTime: 0, stageTime: 0, stageDeaths: 0,
    mental: 100, mentalBroke: false, camX: 0, camY: 0, shake: 0, hitstop: 0, respawnT: 0, clearT: 0,
    trail: [], trailT: 0, now: 0, flipV: false, springT: 0, idleT: 0, idleSaid: 0,
    vis: { sx: 1, sy: 1, face: 'idle', dash: true, blink: false, blinkT: 2, look: 0, sway: 0, flip: false },
    mobile: false, title: null, endingShown: false, introT: 0, clearAnim: null, deathHere: 0, runStart: 0,
  };
  window.__dubu = { G, LEVELS, save };

  /* ---------------- 캔버스 ---------------- */
  const cv = $('#cv');
  const ctx = cv.getContext('2d');
  const C = { ctx, S: 1, OX: 0, OY: 0, W: 0, H: 0, cssS: 1 };
  const frameEl = $('#frame');
  function resize() {
    const st = $('#stage');
    const portraitTouch = G.mobile && window.innerHeight > window.innerWidth * 1.05;
    document.body.classList.toggle('portrait', window.innerHeight > window.innerWidth * 1.05);
    // 세로 화면 폰: 게임은 위쪽에 16:9로 딱 맞추고, 아래는 조작 패널
    st.style.height = portraitTouch ? Math.round(window.innerWidth * VH / VW) + 'px' : '';
    const w = st.clientWidth, h = st.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    cv.width = Math.max(1, Math.round(w * dpr)); cv.height = Math.max(1, Math.round(h * dpr));
    C.W = cv.width; C.H = cv.height;
    const s = Math.min(w / VW, h / VH);
    C.cssS = s;
    C.S = s * dpr;
    const gw = VW * s, gh = VH * s;
    const ox = (w - gw) / 2, oy = (h - gh) / 2;
    C.OX = Math.round(ox * dpr); C.OY = Math.round(oy * dpr);
    Object.assign(frameEl.style, { left: ox + 'px', top: oy + 'px', width: gw + 'px', height: gh + 'px' });
    document.documentElement.style.setProperty('--gw', gw + 'px');
    ctx.imageSmoothingEnabled = false;
    // 내레이터 위치: 세로 폰이면 게임 화면 바로 아래(조작 패널 위쪽), 아니면 게임 화면 왼쪽 위
    const n = $('#narr');
    if (portraitTouch) Object.assign(n.style, { left: '10px', top: (st.offsetTop + h + 10) + 'px', maxWidth: (window.innerWidth - 130) + 'px' });
    else Object.assign(n.style, { left: (ox + 10) + 'px', top: (st.offsetTop + oy + Math.max(36, gh * 0.085) + 4) + 'px', maxWidth: Math.min(gw * 0.6, 540) + 'px' });
  }
  window.addEventListener('resize', () => { resize(); setTimeout(resize, 120); });

  /* ---------------- 입력 ---------------- */
  const kb = { left: false, right: false, up: false, down: false, jump: false, dash: false };
  const tc = { left: false, right: false, up: false, down: false, jump: false, dash: false };
  const gp = { left: false, right: false, up: false, down: false, jump: false, dash: false, prev: {} };
  const pend = { jump: false, dash: false };
  const KEYS = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
    KeyZ: 'jump', Space: 'jump', KeyK: 'jump', KeyC: 'jump', KeyX: 'dash', ShiftLeft: 'dash', ShiftRight: 'dash', KeyJ: 'dash', KeyL: 'dash',
  };
  function anyInput() { G.idleT = 0; }
  window.addEventListener('keydown', (e) => {
    unlockAudio();
    const k = KEYS[e.code];
    if (k && (G.mode === 'play' || G.mode === 'dead' || G.mode === 'intro')) e.preventDefault();
    if (e.repeat) { if (k) return; }
    anyInput();
    if (k) {
      if (!kb[k] && (k === 'jump' || k === 'dash')) pend[k] = true;
      kb[k] = true;
    }
    if (e.code === 'Escape' || e.code === 'KeyP') { if (G.mode === 'play' || G.mode === 'dead') { e.preventDefault(); openPause(); } else if (G.mode === 'pause') { e.preventDefault(); closeMenu(); } }
    if (e.code === 'KeyR' && (G.mode === 'play' || G.mode === 'dead')) restartStage(true);
    if (e.code === 'KeyM') toggleSetting('music');
  });
  window.addEventListener('keyup', (e) => { const k = KEYS[e.code]; if (k) kb[k] = false; });
  window.addEventListener('blur', () => { for (const k in kb) kb[k] = false; });

  // 터치
  const touchEl = $('#touch');
  function isTouch() { return matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window; }
  function setupTouch() {
    G.mobile = isTouch();
    document.body.classList.toggle('touch', G.mobile);
    touchEl.hidden = !G.mobile;
    if (G.mobile) $('#keysHint').textContent = '왼쪽 원으로 이동 · 점프 / 대시 버튼 (대시는 방향과 함께) · 가로 화면 추천';
    const pad = $('#pad'), knob = $('#knob');
    let padId = null;
    const padMove = (e) => {
      const r = pad.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2);
      const len = Math.hypot(dx, dy);
      if (len > 1) { dx /= len; dy /= len; }
      knob.style.transform = `translate(${dx * 34}px, ${dy * 34}px)`;
      const dead = 0.32;
      tc.left = dx < -dead && Math.abs(dx) > Math.abs(dy) * 0.45;
      tc.right = dx > dead && Math.abs(dx) > Math.abs(dy) * 0.45;
      tc.up = dy < -dead && Math.abs(dy) > Math.abs(dx) * 0.45;
      tc.down = dy > dead && Math.abs(dy) > Math.abs(dx) * 0.45;
    };
    pad.addEventListener('pointerdown', (e) => { e.preventDefault(); unlockAudio(); anyInput(); padId = e.pointerId; pad.setPointerCapture(e.pointerId); padMove(e); });
    pad.addEventListener('pointermove', (e) => { if (e.pointerId === padId) padMove(e); });
    const padEnd = (e) => { if (e.pointerId !== padId) return; padId = null; tc.left = tc.right = tc.up = tc.down = false; knob.style.transform = ''; };
    pad.addEventListener('pointerup', padEnd); pad.addEventListener('pointercancel', padEnd);
    const bind = (el, k) => {
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); unlockAudio(); anyInput(); el.setPointerCapture(e.pointerId); if (!tc[k]) pend[k] = true; tc[k] = true; el.classList.add('on'); });
      const up = () => { tc[k] = false; el.classList.remove('on'); };
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    };
    bind($('#bJump'), 'jump'); bind($('#bDash'), 'dash');
    $('#bPause').addEventListener('pointerdown', (e) => { e.preventDefault(); if (G.mode === 'play' || G.mode === 'dead') openPause(); });
    $('#bRestart').addEventListener('pointerdown', (e) => { e.preventDefault(); if (G.mode === 'play' || G.mode === 'dead') restartStage(true); });
  }
  // 게임패드
  function pollPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let p = null;
    for (const q of pads) if (q && q.connected) { p = q; break; }
    if (!p) { gp.left = gp.right = gp.up = gp.down = gp.jump = gp.dash = false; return; }
    const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
    const b = (i) => !!(p.buttons[i] && p.buttons[i].pressed);
    gp.left = ax < -0.4 || b(14); gp.right = ax > 0.4 || b(15); gp.up = ay < -0.5 || b(12); gp.down = ay > 0.5 || b(13);
    const j = b(0) || b(3), d = b(1) || b(2) || b(5) || b(7);
    if (j && !gp.jump) { pend.jump = true; anyInput(); }
    if (d && !gp.dash) { pend.dash = true; anyInput(); }
    gp.jump = j; gp.dash = d;
    const st = b(9), sel = b(8);
    if (st && !gp.prev.st) { if (G.mode === 'play' || G.mode === 'dead') openPause(); else if (G.mode === 'pause') closeMenu(); }
    if (sel && !gp.prev.sel && (G.mode === 'play' || G.mode === 'dead')) restartStage(true);
    gp.prev.st = st; gp.prev.sel = sel;
    if (gp.left || gp.right || gp.up || gp.down) anyInput();
  }
  function buildInput() {
    const o = {
      left: kb.left || tc.left || gp.left, right: kb.right || tc.right || gp.right,
      up: kb.up || tc.up || gp.up, down: kb.down || tc.down || gp.down,
      jump: kb.jump || tc.jump || gp.jump, dash: kb.dash || tc.dash || gp.dash,
      jumpPressed: pend.jump, dashPressed: pend.dash,
    };
    pend.jump = pend.dash = false;
    return o;
  }
  const NOINPUT = { left: false, right: false, up: false, down: false, jump: false, dash: false, jumpPressed: false, dashPressed: false };

  let audioUnlocked = false;
  function unlockAudio() {
    if (!AUDIO.init()) return;
    AUDIO.resume();
    if (!audioUnlocked) {
      audioUnlocked = true;
      applySettings();
      if (G.mode === 'title') AUDIO.music('title');
      else if (G.L) AUDIO.music(G.L.music);
    }
  }
  window.addEventListener('pointerdown', unlockAudio, { capture: true });

  /* ---------------- 내레이터 ---------------- */
  const narrEl = $('#narr'), narrTxt = $('#narrTxt');
  const N = { cur: null, shown: 0, t: 0, hold: 0, prio: -1, blipT: 0, spoke: false };
  function say(text, prio = 0, o = {}) {
    if (!text) return;
    if (N.cur && N.prio > prio && N.t < N.hold) return;
    N.cur = text; N.shown = 0; N.t = 0; N.prio = prio; N.blipT = 0;
    N.hold = Math.max(2.4, text.length * 0.075 + 1.4) * (o.short ? 0.7 : 1);
    narrEl.hidden = false; narrEl.classList.remove('out'); narrEl.classList.add('talk');
    narrTxt.textContent = '';
    N.spoke = !o.silent && AUDIO.speak(text);
  }
  function updateNarr(dt) {
    if (!N.cur) return;
    N.t += dt;
    const target = Math.min(N.cur.length, Math.floor(N.t * 32));
    if (target > N.shown) {
      N.shown = target;
      narrTxt.textContent = N.cur.slice(0, N.shown);
      if (!N.spoke) { N.blipT -= 1; if (N.blipT <= 0) { AUDIO.sfx('blip', 420 + Math.random() * 180); N.blipT = 2; } }
    }
    if (N.shown >= N.cur.length && !(N.spoke && AUDIO.speaking)) narrEl.classList.remove('talk');
    if (N.t > N.hold && !(N.spoke && AUDIO.speaking)) {
      narrEl.classList.add('out');
      if (N.t > N.hold + 0.3) { narrEl.hidden = true; N.cur = null; N.prio = -1; }
    }
  }
  function hushNarr() { N.cur = null; N.prio = -1; narrEl.hidden = true; AUDIO.hush(); }

  const DEATH = {
    any: [
      '두부가 으깨졌습니다. 콩에게 사과하세요.', '방금 건 연습이었죠? 그렇다고 해 드릴게요.', '이 정도면 순두부찌개 재료로 납품 가능.',
      '괜찮아요. 두부는 원래 부서지는 겁니다.', '엄마가 보고 계십니다.', '제 계산으로는 다음 판도 죽습니다.',
      '키보드 탓 아닙니다. 확인했습니다.', '방금 그건 예술이었습니다. 나쁜 의미로.', '두부 한 모 추가 주문 들어갑니다.',
      '멘탈 -1. 아, 원래 없었구나.', '죽음은 끝이 아닙니다. 리스폰입니다.', '빠르다… 죽는 속도가.',
      '당신의 두부는 오늘도 콩으로 돌아갑니다.', '포기하면 편해요. 근데 포기 버튼은 없어요.', '두부는 죄가 없습니다. 손가락이 죄지.',
      '재밌다. 저는요.', '이 장면 하이라이트에 넣겠습니다.', '두부 장례식은 생략하겠습니다. 너무 자주라서.',
      '혹시 눈 감고 하세요?', '와… 방금 그건 저도 예상 못 했어요.', '다시 해 보세요. 어차피 또 죽겠지만.',
      '두부 공장에 비상이 걸렸습니다. 재고 부족.', '숨 쉬세요. 두부도 숨은 쉽니다.', '방금 콩 한 알이 울었습니다.',
    ],
    spike: ['가시는 거짓말을 안 합니다. 진짜로 아파요.', '가시: 나 아까부터 여기 있었는데?', '뾰족한 건 피하라고 유치원에서 배웠잖아요.', '꼬치 두부 완성.'],
    fall: ['높은 데서 떨어지면 으깨진다고 써 있었는데요.', '중력 1승 추가.', '낙법을 배우세요. 얼굴 하얘지면 공중 대시!', '철퍽. 이 소리 좋아요.'],
    crush: ['납작 두부 완성.', '위를 보세요. 가끔은 하늘이 무너집니다.', '압착 두부. 기름 짜면 되겠네요.'],
    fire: ['구운 두부가 됐네요. 간장 찍어 먹으면 맛있겠다.', '앗 뜨거. 두부 스테이크 완성.', '불 조절 실패.'],
    pit: ['바닥이 없는 곳으로 가셨네요. 용감하다.', '그 밑엔 아무것도 없어요. 이제 알았죠?', '두부가 우주로 떠났습니다.'],
    cursor: ['클릭당했습니다. 드래그 앤 드롭으로 휴지통 행.', '더블클릭은 안 해서 다행이에요.'],
    ice: ['얼린 두부는 식감이 쫄깃해집니다. 정보 감사.', '고드름은 장식이 아닙니다.'],
    saw: ['강판에 갈렸습니다. 두부 퓨레 완성.', '톱니는 원래 돌아갑니다. 몰랐어요?'],
    spinner: ['로딩 스피너에 맞아 죽는 건 처음 봐요.', '로딩이 당신을 로딩했습니다.'],
    chopsticks: ['집혔다! 반찬 확정.', '젓가락질 잘해야만 밥을 먹나요? 네.', '쇠젓가락의 맛. 차갑죠?'],
    soy: ['간장 맞았습니다. 간이 딱 맞네요.', '짜다…'],
    pepper: ['고춧가루 맞으면 매워요. 상식.', '매운 두부. 마파두부 직전.'],
    wave: ['충격파는 점프로 넘어요. 다들 알던데.', '파도타기 실패.'],
    credits: ['크레딧이 당신을 버렸습니다.', '엔딩에서 죽는 사람 처음 봐요.', '스크롤이 기다려 주지 않습니다.'],
  };
  const MILESTONE = {
    1: '첫 으깨짐! 축하… 할 일은 아니군요.', 10: '10번째. 이제 몸 좀 풀렸죠?', 25: '25번. 콩 한 되가 사라졌습니다.',
    50: '50번째 으깨짐. 업적 드릴게요. 위로 차원에서.', 100: '100번! 두부 공장에서 당신을 VIP로 모시고 싶대요.',
    200: '200번. 제가 다 미안해지네요. 거짓말이에요.', 300: '300번. 스파르타도 이렇게 많이 죽진 않았어요.',
    500: '500번… 이쯤 되면 그냥 순두부로 사세요.', 1000: '1000번. 진심으로 존경합니다. 진짜로.',
  };
  const recent = [];
  function deathLine(cause) {
    const total = save.deaths;
    if (MILESTONE[total]) return MILESTONE[total];
    const pool = (DEATH[cause] && Math.random() < 0.55) ? DEATH[cause] : DEATH.any;
    let pick = null;
    for (let i = 0; i < 8; i++) { const c = pool[Math.floor(Math.random() * pool.length)]; if (!recent.includes(c)) { pick = c; break; } }
    pick = pick || pool[0];
    recent.push(pick); if (recent.length > 8) recent.shift();
    return pick;
  }

  /* ---------------- 업적 ---------------- */
  const ACH = [
    ['first', '첫 으깨짐', '시작이 반이다. 근데 넌 반도 못 왔다'],
    ['d10', '두부 부침 입문', '10번 으깨짐'],
    ['d50', '순두부 수련생', '50번 으깨짐'],
    ['d100', '두부 공장장', '100번 으깨짐'],
    ['d300', '콩의 저주', '300번 으깨짐'],
    ['tut3', '튜토리얼이 제일 어려웠어요', '튜토리얼에서 3번 넘게 으깨짐'],
    ['sign', '표지판을 믿은 자', '"가짜"라던 가시에 찔림'],
    ['hidden', 'ㅋ', '숨은 블록에 머리를 박음'],
    ['button', '버튼 사냥꾼', '도망가는 시작 버튼을 잡음'],
    ['easy', '쉬운 길은 없다', '쉬움 모드를 고르려 함'],
    ['pause', '도망치려는 자', '일시정지를 누름'],
    ['savedfall', '낙법의 달인', '하얗게 질린 채로 대시해서 살아남음'],
    ['nodeath', '이게 되네?', '한 번도 안 죽고 스테이지 클리어'],
    ['cabbage', '배추 세는 사람', '"포기하시겠습니까?"에 "예"를 누름'],
    ['zen', '명상하는 두부', '30초 동안 아무것도 안 함'],
    ['boss', '젓가락 부러뜨림', '젓가락 대마왕 격파'],
    ['ending', '맛있게 먹혔습니다', '된장찌개에 입수'],
    ['iron', '강철 두부', '엔딩까지 30번 이하로 으깨짐'],
  ];
  const toastsEl = $('#toasts');
  function achieve(id) {
    if (save.ach[id]) return;
    const a = ACH.find(x => x[0] === id);
    if (!a) return;
    save.ach[id] = Date.now(); writeSave();
    AUDIO.sfx('achieve');
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = '<div class="cup">업</div><div><b></b><small></small></div>';
    el.querySelector('b').textContent = '업적: ' + a[1];
    el.querySelector('small').textContent = a[2];
    toastsEl.appendChild(el);
    setTimeout(() => el.classList.add('out'), 3600);
    setTimeout(() => el.remove(), 4100);
  }

  /* ---------------- HUD ---------------- */
  const hudEl = $('#hud'), deathEl = $('#deathN'), deathBox = $('#deathBox');
  function fmtTime(t) {
    const m = Math.floor(t / 60), s = t % 60;
    return String(m).padStart(2, '0') + ':' + s.toFixed(2).padStart(5, '0');
  }
  function updateHud() {
    deathEl.textContent = G.deaths;
    $('#mentalFill').style.width = G.mental + '%';
    $('#mentalFill').style.backgroundPosition = (100 - G.mental) + '% 0';
    $('#mentalTxt').textContent = Math.round(G.mental);
    $('#timer').hidden = !save.set.timer;
  }
  function updateBadges() {
    const L = G.L; const b = [];
    if (L) {
      if (L.invert) b.push(['좌우반전', '']);
      if (L.swap) b.push(['점프↔대시', 'b-swap']);
      if (L.mirror) b.push(['거울 모드', 'b-mirror']);
      if (L.grav < 0) b.push(['중력 ↑', 'b-grav']);
      if (L.flipV) b.push(['뒤집힘', 'b-flip']);
    }
    const key = b.map(x => x[0]).join(',');
    if (key === updateBadges.k) return;
    updateBadges.k = key;
    $('#badges').innerHTML = b.map(x => `<span class="badge ${x[1]}">${x[0]}</span>`).join('');
  }
  const bannerEl = $('#banner');
  let bannerT = 0;
  function banner(big, sub, color) {
    bannerEl.hidden = false;
    bannerEl.className = 'passive c-' + (color || 'gold');
    const b = $('#bannerBig'), s = $('#bannerSub');
    b.textContent = big; s.textContent = sub || ''; s.hidden = !sub;
    b.style.animation = 'none'; s.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; s.style.animation = '';
    bannerT = 2.4;
  }
  function updateBanner(dt) {
    if (bannerT <= 0) return;
    bannerT -= dt;
    if (bannerT < 0.35) bannerEl.classList.add('out');
    if (bannerT <= 0) bannerEl.hidden = true;
  }

  /* ---------------- 스테이지 ---------------- */
  function startStage(i, o = {}) {
    G.idx = clamp(i, 0, LEVELS.length - 1);
    const def = LEVELS[G.idx];
    G.persist = { cp: -1, cpState: null, deaths: 0, flags: {}, };
    G.stageTime = 0; G.stageDeaths = 0; G.flipV = false;
    G.stains = (save.stains[def.id] || []).slice();
    G.L = new Level(def, G.persist);
    if (params.has('god')) G.L.def = Object.assign({}, def, { godMode: true });
    snapCamera();
    resetVis();
    GFX.clearParts();
    hideScreens();
    hudEl.hidden = false;
    $('#stNum').textContent = def.num; $('#stName').textContent = def.name;
    $('#bossBar').hidden = def.id !== 'boss';
    if (def.id === 'boss') $('#bossFill').style.width = '100%';
    updateHud(); updateBadges();
    AUDIO.music(def.music);
    // 스테이지 카드
    const card = $('#card');
    $('#cardNum').textContent = 'STAGE ' + def.num;
    $('#cardName').textContent = def.name;
    $('#cardSub').textContent = def.sub;
    card.hidden = false; card.classList.remove('out');
    for (const el of card.querySelectorAll('.name, .sub')) { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; }
    G.mode = 'intro'; G.introT = o.quick ? 0.6 : 1.7;
    hushNarr();
    setTimeout(() => { if (G.L && G.L.def.id === def.id) say(def.intro, 1); }, o.quick ? 200 : 700);
  }
  function respawn() {
    const def = LEVELS[G.idx];
    G.L = new Level(G.L.def, G.persist);
    G.flipV = false;
    resetVis();
    snapCamera(true);
    G.mode = 'play';
    updateBadges();
    if (def.id === 'boss') $('#bossFill').style.width = '100%';
  }
  function restartStage(byKey) {
    if (G.mode === 'dead') { G.respawnT = 0; return; }
    if (byKey && G.L && !G.L.player.dead && !G.L.won) {
      // R키 = 자폭. 그래도 으깨짐으로 친다 (병맛)
      G.L.kill('self');
      say('자폭 버튼이군요. 으깨짐 +1. 정직하게 세겠습니다.', 0, { short: true });
    }
  }
  function nextStage() {
    const n = G.idx + 1;
    if (n >= LEVELS.length) { showEnding(); return; }
    startStage(n);
  }
  function resetVis() {
    Object.assign(G.vis, { sx: 1, sy: 1, face: 'idle', dash: true, blink: false, blinkT: 2, look: 0, sway: 0, flip: false });
    G.trail = [];
  }

  /* ---------------- 카메라 ---------------- */
  let camTX = 0, camTY = 0, look = 0;
  function camTarget() {
    const L = G.L, p = L.player;
    if (L.forceCam) return [L.forceCam.x, L.forceCam.y];
    look += ((p.facing || 1) * 34 - look) * 0.04;
    let tx = p.x + p.w / 2 + look - VW / 2;
    let ty = p.y + p.h / 2 - VH / 2 - (L.grav > 0 ? 18 : -18);
    const mw = L.w * TS, mh = L.h * TS;
    tx = mw <= VW ? (mw - VW) / 2 : clamp(tx, 0, mw - VW);
    ty = mh <= VH ? (mh - VH) / 2 : clamp(ty, 0, mh - VH);
    return [tx, ty];
  }
  function snapCamera(keepX) {
    look = (G.L.player.facing || 1) * 34;
    const [x, y] = camTarget();
    G.camX = x; G.camY = y;
    void keepX;
  }
  function updateCamera(dt) {
    const [tx, ty] = camTarget();
    const L = G.L;
    if (L.forceCam) { G.camX = tx; G.camY = ty; return; }
    const kx = 1 - Math.exp(-dt * 7), ky = 1 - Math.exp(-dt * 5);
    G.camX += (tx - G.camX) * kx;
    G.camY += (ty - G.camY) * ky;
  }

  /* ---------------- 이벤트 처리 ---------------- */
  function handle(ev) {
    const L = G.L, p = L.player, v = G.vis;
    switch (ev.type) {
      case 'death': onDeath(ev); break;
      case 'jump': AUDIO.sfx('jump'); GFX.burst('dust', ev.x, L.grav > 0 ? ev.y : p.y); v.sx = 0.75; v.sy = 1.3; break;
      case 'walljump': AUDIO.sfx('walljump'); GFX.burst('dust', ev.x, ev.y); v.sx = 0.75; v.sy = 1.25; break;
      case 'dash':
        AUDIO.sfx('dash'); G.hitstop = Math.max(G.hitstop, 0.035); addShake(1.6);
        GFX.burst('ring', ev.x, ev.y, 1, { col: '#ffffff' });
        v.sx = ev.dx ? 1.35 : 0.75; v.sy = ev.dx ? 0.75 : 1.35;
        break;
      case 'land': AUDIO.sfx('land', ev.v); GFX.burst('dust', ev.x, ev.y, ev.v > 300 ? 2 : 1); { const k = clamp(ev.v / 420, 0.2, 1); v.sx = 1 + 0.45 * k; v.sy = 1 - 0.4 * k; } break;
      case 'spring': AUDIO.sfx('spring'); G.springT = 0.12; GFX.burst('spark', ev.x, ev.y, 1, { col: '#f2d24b' }); v.sx = 0.7; v.sy = 1.4; break;
      case 'reveal': AUDIO.sfx('reveal'); GFX.burst('text', ev.x + 8, ev.y - 4, 1, { str: 'ㅋ', col: '#ffd25a' }); achieve('hidden'); break;
      case 'checkpoint': AUDIO.sfx('checkpoint'); GFX.burst('text', ev.x, ev.y - 10, 1, { str: '저장!', col: '#7ff0bf' }); GFX.burst('spark', ev.x, ev.y, 1, { col: '#7ff0bf' }); break;
      case 'chili': AUDIO.sfx('chili'); GFX.burst('chili', ev.x, ev.y); GFX.burst('text', ev.x, ev.y - 12, 1, { str: '맵다!', col: '#ff7a6b', size: 7 }); break;
      case 'refill': break;
      case 'goal': onGoal(ev); break;
      case 'say': say(ev.text, ev.prio || 1, ev); break;
      case 'banner': banner(ev.text, ev.sub, ev.color); break;
      case 'status': updateBadges(); break;
      case 'shake': addShake(ev.amt); break;
      case 'sfx': AUDIO.sfx(ev.name); break;
      case 'fx': GFX.burst(ev.kind, ev.x, ev.y, 1, { col: ev.kind === 'crumble' ? (GFX.TH[L.theme] || GFX.TH.kitchen).wall : undefined }); break;
      case 'grav': AUDIO.sfx('grav'); updateBadges(); break;
      case 'savedfall': achieve('savedfall'); GFX.burst('text', p.x + 5, p.y - 8, 1, { str: '낙법!', col: '#8fd0ff' }); AUDIO.sfx('savedfall'); break;
      case 'bossIntro': banner('젓가락 대마왕', '쇠젓가락 두 짝 · 미혼 · 성격 나쁨', 'red'); break;
      case 'bossHit':
        AUDIO.sfx('bossHit'); addShake(8); G.hitstop = 0.12; GFX.burst('spark', ev.x, ev.y, 3); GFX.burst('text', ev.x, ev.y - 14, 1, { str: '깡!', col: '#ffd25a', size: 12 });
        $('#bossFill').style.width = (ev.hp / 9 * 100) + '%';
        say(['아야! 쇠젓가락도 아프대요.', '좋아요! 그 각도 그대로!', '대마왕이 휘청합니다!', '젓가락이 휘었어요. 반품 불가.', '한 번 더!'][Math.floor(Math.random() * 5)], 1, { short: true });
        break;
      case 'bossPhase':
        if (ev.phase === 2) { banner('2페이즈', '젓가락이 화났습니다. 고춧가루 주의', 'red'); say('2페이즈입니다. 고춧가루를 뿌리기 시작했어요. 페이크도 써요.', 2); }
        else { banner('3페이즈', '화면이 뒤집혔다?! (한 대 때리면 돌아옴)', 'purple'); say('3페이즈! 멀미 주의. 충격파는 점프로 넘으세요.', 2); }
        updateBadges();
        break;
      case 'bossDying': say('쇠젓가락인데 왜 부러져?! …두부의 멘탈이 쇠보다 강했습니다.', 3); break;
      case 'bossDead': banner('격파!!', '젓가락 대마왕이 설거지통으로 갔습니다', 'gold'); achieve('boss'); G.flipV = false; updateBadges(); break;
    }
  }
  function addShake(a) { if (save.set.shake) G.shake = Math.max(G.shake, a); }

  function onDeath(ev) {
    const L = G.L, def = L.def;
    G.deaths++; G.stageDeaths++; save.deaths++;
    G.persist.deaths++;
    AUDIO.sfx('death');
    addShake(7); G.hitstop = 0.09;
    GFX.burst('tofu', ev.x, ev.y);
    GFX.burst('text', ev.x, ev.y - 16, 1, { str: '으깨짐 +1', col: '#ffffff', size: 9 });
    // 얼룩
    const st = { x: Math.round(ev.x), y: Math.round(findFloor(ev.x, ev.y)), r: 4 + Math.random() * 4 };
    G.stains.push(st); if (G.stains.length > 80) G.stains.shift();
    save.stains[def.id] = G.stains.slice(-60);
    G.vis.face = 'dead';
    deathBox.classList.remove('bump'); void deathBox.offsetWidth; deathBox.classList.add('bump');
    G.mental = Math.max(0, G.mental - 7);
    updateHud();
    writeSave();
    // 업적
    if (save.deaths >= 1) achieve('first');
    if (save.deaths >= 10) achieve('d10');
    if (save.deaths >= 50) achieve('d50');
    if (save.deaths >= 100) achieve('d100');
    if (save.deaths >= 300) achieve('d300');
    if (def.id === 'tut' && G.stageDeaths > 3) achieve('tut3');
    if (def.id === 'spike' && ev.cause === 'spike' && ev.x > 27 * TS && ev.x < 31 * TS) { achieve('sign'); say('표지판을 믿으셨군요. 순수하다.', 2); }
    else if (ev.cause === 'self') { /* 자폭 대사는 이미 함 */ }
    else if (def.id === 'tut' && ev.cause === 'spike' && !G.persist.flags.trollSaid && ev.x > 34 * TS && ev.x < 41 * TS) { G.persist.flags.trollSaid = 1; say('함정 없다고 한 건 표지판이에요. 저 아니에요. 진짜로.', 2); }
    else say(deathLine(ev.cause), 0, { short: true });
    G.mode = 'dead';
    G.respawnT = 0.62;
  }
  function findFloor(x, y) {
    const L = G.L;
    const tx = Math.floor(x / TS);
    for (let ty = Math.floor(y / TS); ty < Math.min(L.h, Math.floor(y / TS) + 4); ty++) {
      const t = L.tile(tx, ty);
      if (DUBU_WORLD.isSolidTile(t)) return ty * TS;
    }
    return y + 5;
  }

  function onGoal(ev) {
    const L = G.L, def = L.def;
    G.mode = 'clear';
    G.clearT = 0;
    G.clearAnim = { x0: L.player.x, y0: L.player.y, tx: ev.x - L.player.w / 2, ty: ev.y - 2, final: !!ev.final };
    AUDIO.sfx('goal');
    GFX.burst('confetti', ev.x, ev.y);
    G.mental = Math.min(100, G.mental + 30);
    updateHud();
    // 기록
    const b = save.best[def.id] || {};
    if (b.deaths === undefined || G.stageDeaths < b.deaths) b.deaths = G.stageDeaths;
    if (b.time === undefined || G.stageTime < b.time) b.time = G.stageTime;
    save.best[def.id] = b;
    save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length - 1, G.idx + 1));
    writeSave();
    if (G.stageDeaths === 0 && def.id !== 'credits') achieve('nodeath');
    if (ev.final) { say('입수!!! 축하합니다. 당신은 맛있게 먹혔습니다.', 3); AUDIO.sfx('splash'); }
    else if (def.clear) say(def.clear, 2);
    banner(ev.final ? '입수!!' : '클리어!', ev.final ? '두부가 된장찌개가 되었습니다' : `이번 스테이지 으깨짐 ${G.stageDeaths}번`, ev.final ? 'gold' : 'mint');
  }

  /* ---------------- 게임 루프 ---------------- */
  let acc = 0, last = performance.now();
  function loop(t) {
    const dt = Math.min(0.1, Math.max(0, (t - last) / 1000));
    last = t;
    G.now += dt;
    pollPad();
    try { update(dt); render(); } catch (e) { console.error(e); }
    if (saveTimer > 0) { saveTimer -= dt; if (saveTimer <= 0) writeSave(true); }
    requestAnimationFrame(loop);
  }

  function stepWorld(inp) {
    const L = G.L;
    L.step(inp, DT);
    const evs = L.events; L.events = [];
    for (const ev of evs) { handle(ev); if (G.L !== L) break; }
    // 잔상
    const p = L.player;
    if (p.dashT > 0 && !p.dead) {
      G.trailT -= DT;
      if (G.trailT <= 0) { G.trailT = 0.022; G.trail.push({ x: p.x, y: p.y, a: 0.5, vis: Object.assign({}, G.vis) }); }
    }
  }

  function update(dt) {
    updateNarr(dt);
    updateBanner(dt);
    GFX.updateParts(dt);
    if (G.springT > 0) G.springT -= dt;
    for (const a of G.trail) a.a -= dt * 2.2;
    G.trail = G.trail.filter(a => a.a > 0);
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 30);

    if (G.mode === 'title') { updateTitle(dt); return; }
    if (!G.L) return;
    if (G.mode === 'intro') {
      G.introT -= dt;
      updateCamera(dt);
      if (G.introT <= 0) { $('#card').classList.add('out'); setTimeout(() => { if (G.mode !== 'intro') $('#card').hidden = true; }, 400); G.mode = 'play'; }
      updateVis(dt);
      return;
    }
    if (G.mode === 'pause' || G.mode === 'dialog' || G.mode === 'ending' || G.mode === 'menu') return;

    if (G.mode === 'play') {
      G.stageTime += dt; G.runTime += dt; save.time += dt;
      G.idleT += dt;
      if (G.idleT > 15 && G.idleSaid === 0) { G.idleSaid = 1; say('자니…?', 1); }
      if (G.idleT > 30 && G.idleSaid === 1) { G.idleSaid = 2; say('두부가 굳어 가고 있어요. 아, 원래 굳은 거구나.', 1); achieve('zen'); }
      if (G.idleT < 1) G.idleSaid = 0;
      if (G.mental <= 0 && !G.mentalBroke) { G.mentalBroke = true; openMentalBreak(); return; }
    }
    if (G.hitstop > 0) { G.hitstop -= dt; }
    else {
      acc += dt;
      let n = 0;
      while (acc >= DT && n < 12) {
        const inp = G.mode === 'play' ? buildInput() : NOINPUT;
        stepWorld(inp);
        acc -= DT; n++;
        if (G.mode !== 'play' && G.mode !== 'dead' && G.mode !== 'clear') break;
      }
      if (n >= 12) acc = 0;
    }
    if (G.L.flipV !== G.flipV) { G.flipV = G.L.flipV; updateBadges(); }

    if (G.mode === 'dead') {
      G.respawnT -= dt;
      if (G.respawnT <= 0) respawn();
    }
    if (G.mode === 'clear') {
      G.clearT += dt;
      if (G.clearT > (G.clearAnim.final ? 3.2 : 2.3)) {
        if (G.clearAnim.final) showEnding(); else nextStage();
      }
    }
    updateCamera(dt);
    updateVis(dt);
    $('#timer').textContent = fmtTime(G.runTime);
  }

  function updateVis(dt) {
    const L = G.L, p = L.player, v = G.vis;
    const k = Math.min(1, dt * 13);
    v.sx += (1 - v.sx) * k; v.sy += (1 - v.sy) * k;
    v.blinkT -= dt;
    if (v.blinkT <= 0) { v.blink = !v.blink; v.blinkT = v.blink ? 0.12 : 1.5 + Math.random() * 2.5; }
    v.face = p.dead ? 'dead' : L.won ? 'happy' : p.danger ? 'danger' : p.dashT > 0 ? 'dash' : p.sliding ? 'slide' : 'idle';
    v.dash = p.dashes > 0;
    v.flip = L.grav < 0;
    v.look = p.facing > 0 ? 1 : -1;
    v.sway += (clamp(-p.vx / 70, -2, 2) - v.sway) * Math.min(1, dt * 10);
  }

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#17110d';
    ctx.fillRect(0, 0, C.W, C.H);
    if (!G.L) return;
    let sx = 0, sy = 0;
    if (G.shake > 0) { sx = (Math.random() - 0.5) * G.shake; sy = (Math.random() - 0.5) * G.shake; }
    const p = G.L.player;
    const view = {
      L: G.L, camX: G.camX + sx, camY: G.camY + sy, now: G.now, vis: G.vis, trail: G.trail, stains: G.stains,
      deaths: G.deaths, mobile: G.mobile, flipV: G.flipV, springT: G.springT, px: null, py: null, hidePlayer: false,
    };
    if (p.danger) { view.px = p.x + (Math.random() - 0.5) * 1.2; view.py = p.y; }
    if (G.mode === 'clear' && G.clearAnim) {
      // 냄비로 쏙 들어가는 연출
      const a = G.clearAnim, t = Math.min(1, G.clearT / 0.7);
      const e = t * t * (3 - 2 * t);
      view.px = a.x0 + (a.tx - a.x0) * e;
      view.py = a.y0 + (a.ty - a.y0) * e - Math.sin(e * Math.PI) * 40;
      if (G.clearT > 0.75) view.hidePlayer = true;
      if (G.clearT > 0.75 && G.clearT < 0.8 && !a.splashed) { a.splashed = true; GFX.burst('spark', a.tx + 5, a.ty + 4, 2, { col: '#ffe9a8' }); AUDIO.sfx(a.final ? 'splash' : 'boing'); }
    }
    GFX.frame(C, view);
  }

  /* ---------------- 타이틀 ---------------- */
  const titleDef = {
    id: 'title', theme: 'kitchen', music: 'title', seed: 5,
    build() {
      const m = new MapBuilder(30, 17);
      m.fill(0, 14, 29, 16, '#');
      m.fill(0, 0, 0, 16, '#'); m.fill(29, 0, 29, 16, '#');
      m.fill(22, 11, 25, 13, '#');
      m.put(6, 13, 'P');
      m.ent('goal', { x: 24, y: 10 });
      m.ent('deco', { x: 0, y: 0 });
      return m;
    },
  };
  function enterTitle() {
    G.mode = 'title';
    G.L = new Level(titleDef, null);
    G.L.forceCam = { x: 0, y: 0 };
    G.camX = 0; G.camY = 0;
    G.title = { t: 0, plan: 0, hop: 0 };
    resetVis();
    hideScreens();
    hudEl.hidden = true; $('#bossBar').hidden = true; $('#card').hidden = true; bannerEl.hidden = true;
    $('#title').hidden = false;
    const cont = $('#contBtn');
    cont.hidden = save.unlocked <= 0;
    if (save.unlocked > 0) cont.textContent = `이어하기 (${LEVELS[save.unlocked].num} ${LEVELS[save.unlocked].name})`;
    $('#titleStat').textContent = save.deaths > 0 ? `지금까지 으깨진 두부: ${save.deaths.toLocaleString('ko-KR')}모 · 엔딩 ${save.clears}회` : '아직 아무 두부도 으깨지지 않았습니다. 아직은.';
    resetRunBtn();
    if (audioUnlocked) AUDIO.music('title');
    hushNarr();
  }
  function updateTitle(dt) {
    const L = G.L, T = G.title;
    T.t += dt;
    // 두부가 혼자 뛰어논다
    const p = L.player;
    const cyc = T.t % 6;
    const inp = Object.assign({}, NOINPUT);
    if (cyc < 2.2) inp.right = true; else if (cyc > 3 && cyc < 5.2) inp.left = true;
    if (Math.abs(cyc - 1.2) < 0.01 || Math.abs(cyc - 4.0) < 0.01) inp.jumpPressed = true;
    inp.jump = (cyc > 1.2 && cyc < 1.5) || (cyc > 4 && cyc < 4.3);
    if (Math.floor(T.t * 120) % 720 === 300) inp.dashPressed = true;
    acc += dt;
    while (acc >= DT) {
      if (Math.abs((T.t % 6) - 1.2) < DT || Math.abs((T.t % 6) - 4.0) < DT) inp.jumpPressed = true;
      L.step(inp, DT); acc -= DT; inp.jumpPressed = false; inp.dashPressed = false;
      const evs = L.events; L.events = [];
      for (const ev of evs) {
        if (ev.type === 'jump') { G.vis.sx = 0.75; G.vis.sy = 1.3; GFX.burst('dust', ev.x, ev.y); }
        if (ev.type === 'land') { G.vis.sx = 1.3; G.vis.sy = 0.7; GFX.burst('dust', ev.x, ev.y); }
        if (ev.type === 'goal') { /* 타이틀 냄비는 장식 */ }
      }
      if (p.x > 20 * TS) p.x = 20 * TS;
    }
    if (L.won) L.won = false;
    updateVis(dt);
  }

  // 도망가는 시작 버튼
  const runBtn = $('#runBtn');
  const RUN_TEXT = ['시작하기', '잡아 보시든가', '어림없지 ㅋ', '알았어 알았어'];
  let runN = 0;
  function resetRunBtn() { runN = 0; runBtn.textContent = RUN_TEXT[0]; runBtn.classList.remove('loose'); runBtn.style.left = runBtn.style.top = ''; }
  function flee() {
    if (runN >= 3) return;
    runN++;
    const r = runBtn.getBoundingClientRect();
    const W = window.innerWidth, H = window.innerHeight;
    if (!runBtn.classList.contains('loose')) { runBtn.classList.add('loose'); runBtn.style.left = r.left + 'px'; runBtn.style.top = r.top + 'px'; void runBtn.offsetWidth; }
    let nx, ny;
    for (let i = 0; i < 12; i++) {
      nx = 16 + Math.random() * Math.max(10, W - r.width - 32);
      ny = 16 + Math.random() * Math.max(10, H - r.height - 32);
      if (Math.hypot(nx - r.left, ny - r.top) > 160) break;
    }
    runBtn.style.left = nx + 'px'; runBtn.style.top = ny + 'px';
    runBtn.textContent = RUN_TEXT[runN];
    AUDIO.sfx('ui');
    if (runN === 3) say('알았어요 알았어. 누르세요. 후회하실 거예요.', 1);
  }
  runBtn.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && G.mode === 'title') flee(); });
  runBtn.addEventListener('click', (e) => {
    if (G.mode !== 'title') return;
    if (runN === 0 && G.mobile) { flee(); return; }
    if (runN > 0) achieve('button');
    AUDIO.sfx('uiOk');
    if (save.unlocked > 0) openConfirm('처음부터 할까요?', '스테이지 1-1부터 다시 시작합니다. 지금까지 깬 스테이지는 그대로 남아요.', '처음부터', () => openDifficulty(), '취소', () => closeMenu());
    else openDifficulty();
  });
  $('#contBtn').addEventListener('click', () => { AUDIO.sfx('uiOk'); newRun(save.unlocked); });
  $('#selBtn').addEventListener('click', () => { AUDIO.sfx('ui'); openSelect(); });
  $('#achBtn').addEventListener('click', () => { AUDIO.sfx('ui'); openAch(); });
  $('#setBtn').addEventListener('click', () => { AUDIO.sfx('ui'); openSettings(); });

  function newRun(i) {
    G.deaths = 0; G.runTime = 0; G.mental = 100; G.mentalBroke = false; G.runStart = i;
    G.endingShown = false;
    startStage(i);
  }

  /* ---------------- 메뉴 ---------------- */
  const menuEl = $('#menu'), menuCard = $('#menuCard');
  let menuBack = null;
  function hideScreens() { $('#title').hidden = true; menuEl.hidden = true; $('#ending').hidden = true; }
  function openMenu(html, mode, back) {
    menuCard.innerHTML = html;
    menuEl.hidden = false;
    menuBack = back || null;
    if (mode) { G.prevMode = G.mode === 'pause' || G.mode === 'menu' || G.mode === 'dialog' ? G.prevMode : G.mode; G.mode = mode; }
    const f = menuCard.querySelector('button:not([disabled])');
    if (f) setTimeout(() => f.focus({ preventScroll: true }), 30);
    for (const k in kb) kb[k] = false;
  }
  function closeMenu() {
    menuEl.hidden = true;
    if (menuBack) { const b = menuBack; menuBack = null; b(); return; }
    if (G.mode === 'pause' || G.mode === 'menu' || G.mode === 'dialog') G.mode = G.prevMode || 'play';
    if (G.mode === 'title') $('#title').hidden = false;
    last = performance.now();
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  function on(sel, fn) { const el = menuCard.querySelector(sel); if (el) el.addEventListener('click', (e) => { AUDIO.sfx('ui'); fn(e); }); }

  function openDifficulty() {
    $('#title').hidden = true;
    openMenu(`<h2>난이도를 고르세요</h2><p>신중하게 고르세요. 바꿀 수 없습니다.</p>
      <button class="btn" id="dEasy">쉬움</button>
      <button class="btn" id="dNorm">보통</button>
      <button class="btn red" id="dHard">두부멘탈</button>
      <button class="btn small" id="dBack">뒤로</button>`, 'menu', () => { G.mode = 'title'; $('#title').hidden = false; });
    on('#dEasy', (e) => {
      const b = e.currentTarget; b.disabled = true; b.textContent = '쉬움 (2077년 출시 예정)';
      AUDIO.sfx('nope'); say('쉬움 모드는 유료 DLC입니다. 가격은 당신의 자존심.', 2); achieve('easy');
    });
    on('#dNorm', (e) => {
      const b = e.currentTarget; b.disabled = true; b.textContent = '보통 → 두부멘탈 (자동 변경)';
      AUDIO.sfx('nope'); say('보통 같은 소리 하시네요. 두부멘탈로 자동 변경되었습니다.', 2);
      setTimeout(() => { if (!menuEl.hidden) { menuBack = null; menuEl.hidden = true; newRun(0); } }, 1400);
    });
    on('#dHard', () => { AUDIO.sfx('fanfare'); menuBack = null; menuEl.hidden = true; say('훌륭한 선택입니다. 사실 다른 선택지는 없었어요.', 2); setTimeout(() => newRun(0), 50); });
    on('#dBack', () => closeMenu());
  }
  function openConfirm(title, body, yes, onYes, no, onNo) {
    openMenu(`<h2>${esc(title)}</h2><p>${esc(body)}</p><div class="row"><button class="btn red" id="cYes">${esc(yes)}</button><button class="btn" id="cNo">${esc(no)}</button></div>`, 'menu', null);
    on('#cYes', () => { menuEl.hidden = true; onYes(); });
    on('#cNo', () => { menuEl.hidden = true; onNo(); });
  }
  function openPause() {
    if (G.mode !== 'play' && G.mode !== 'dead') return;
    achieve('pause');
    AUDIO.hush();
    const def = G.L.def;
    openMenu(`<h2>일시정지</h2><p>${esc(['도망치려는 거죠? 다 보여요.', '잠깐 쉬어 가세요. 두부는 기다려 줍니다. 저는 아니고요.', '화장실 다녀오세요. 두부는 안 갑니다.'][Math.floor(Math.random() * 3)])}</p>
      <p style="font-family:var(--f-mono);font-size:13px">${esc(def.num)} ${esc(def.name)} · 이번 판 으깨짐 ${G.deaths} · ${fmtTime(G.runTime)}</p>
      <button class="btn hot" id="pRes">계속하기</button>
      <button class="btn" id="pRestart">이 스테이지 처음부터</button>
      <button class="btn" id="pSet">설정</button>
      <button class="btn" id="pTitle">타이틀로</button>`, 'pause', null);
    on('#pRes', () => closeMenu());
    on('#pRestart', () => { menuEl.hidden = true; G.mode = 'play'; startStage(G.idx, { quick: true }); });
    on('#pSet', () => openSettings(() => { G.mode = 'play'; openPause(); }));
    on('#pTitle', () => openConfirm('정말요?', `지금까지 ${G.deaths}번 으깨진 게 아깝지 않아요? 깬 스테이지는 저장되어 있어요.`, '타이틀로', () => enterTitle(), '계속할래요', () => { G.mode = 'play'; openPause(); }));
  }
  function openSettings(back) {
    const s = save.set;
    const row = (k, label, extra) => `<button class="toggle ${s[k] ? 'on' : ''}" data-k="${k}"><span>${label}${extra ? `<br><small style="color:#7a6a52">${extra}</small>` : ''}</span><span class="v">${s[k] ? '켬' : '끔'}</span></button>`;
    const fromTitle = G.mode === 'title';
    openMenu(`<h2>설정</h2>
      ${row('music', '음악')}${row('sfx', '효과음')}
      ${row('tts', '내레이터 목소리', AUDIO.hasVoice ? '브라우저의 한국어 음성으로 읽어 줍니다' : '이 브라우저엔 한국어 음성이 없어서 삑삑 소리로 대신해요')}
      ${row('shake', '화면 흔들림')}${row('timer', '타이머 표시')}
      <button class="btn small" id="sReset" style="background:#f3d9d2">기록 지우기</button>
      <button class="btn hot" id="sBack">확인</button>`, 'menu', back || (fromTitle ? () => { G.mode = 'title'; $('#title').hidden = false; } : null));
    if (fromTitle) $('#title').hidden = true;
    for (const b of menuCard.querySelectorAll('.toggle')) b.addEventListener('click', () => { toggleSetting(b.dataset.k); b.classList.toggle('on', !!save.set[b.dataset.k]); b.querySelector('.v').textContent = save.set[b.dataset.k] ? '켬' : '끔'; AUDIO.sfx('ui'); });
    on('#sBack', () => closeMenu());
    on('#sReset', () => {
      const back2 = menuBack;
      openConfirm('기록을 지울까요?', '깬 스테이지, 업적, 으깨진 횟수, 바닥의 두부 자국까지 전부 사라집니다.', '지우기', () => {
        Object.assign(save, { unlocked: 0, deaths: 0, time: 0, best: {}, ach: {}, clears: 0, stains: {} });
        writeSave(true);
        enterTitle();
      }, '취소', () => openSettings(back2));
    });
  }
  function toggleSetting(k) { save.set[k] = !save.set[k]; applySettings(); writeSave(); }
  function applySettings() {
    AUDIO.setMusicVol(save.set.music ? 0.55 : 0);
    AUDIO.setSfxVol(save.set.sfx ? 0.8 : 0);
    AUDIO.set.tts = save.set.tts;
    if (!save.set.tts) AUDIO.hush();
    if (G.mode !== 'boot') updateHud();
  }
  function openSelect() {
    $('#title').hidden = true;
    const items = LEVELS.map((d, i) => {
      const lock = i > save.unlocked;
      const b = save.best[d.id];
      const s = b ? `${b.deaths}번 으깨짐<br>${fmtTime(b.time)}` : lock ? '잠김' : '미클리어';
      return `<button class="item ${lock ? 'locked' : ''}" data-i="${i}" ${lock ? 'disabled' : ''}><span class="n">${d.num}</span><span class="t"><b>${lock ? '???' : esc(d.name)}</b><small>${lock ? '앞 스테이지를 깨면 열려요' : esc(d.sub)}</small></span><span class="s">${s}</span></button>`;
    }).join('');
    openMenu(`<h2>스테이지 선택</h2><div class="list">${items}</div><button class="btn" id="slBack">뒤로</button>`, 'menu', () => { G.mode = 'title'; $('#title').hidden = false; });
    for (const b of menuCard.querySelectorAll('.item:not(.locked)')) b.addEventListener('click', () => { AUDIO.sfx('uiOk'); menuBack = null; menuEl.hidden = true; newRun(Number(b.dataset.i)); });
    on('#slBack', () => closeMenu());
  }
  function openAch() {
    $('#title').hidden = true;
    const n = ACH.filter(a => save.ach[a[0]]).length;
    const items = ACH.map(a => `<div class="ach ${save.ach[a[0]] ? 'on' : ''}"><span class="cup">${save.ach[a[0]] ? '업' : '?'}</span><span><b>${esc(a[1])}</b><small>${esc(a[2])}</small></span></div>`).join('');
    openMenu(`<h2>업적 ${n} / ${ACH.length}</h2><div>${items}</div><button class="btn" id="aBack">뒤로</button>`, 'menu', () => { G.mode = 'title'; $('#title').hidden = false; });
    on('#aBack', () => closeMenu());
  }
  function openMentalBreak() {
    AUDIO.sfx('nope');
    openMenu(`<h2>멘탈이 붕괴되었습니다</h2><p>멘탈 게이지가 0이 되었습니다. 포기하시겠습니까?</p>
      <div class="row"><button class="btn red" id="mbYes">예</button><button class="btn hot" id="mbNo">아니오</button></div>`, 'dialog', null);
    on('#mbYes', () => { achieve('cabbage'); G.mental = 50; updateHud(); closeMenu(); say('포기는 배추 셀 때나 쓰는 말입니다. 멘탈 50 충전해 드릴게요.', 3); G.mentalBroke = false; });
    on('#mbNo', () => { G.mental = 50; updateHud(); closeMenu(); say('그 정신 좋습니다. 멘탈 50 충전!', 3); G.mentalBroke = false; });
  }
  menuEl.addEventListener('keydown', (e) => { if (e.code === 'Escape' && G.mode !== 'pause') { e.stopPropagation(); closeMenu(); } });

  /* ---------------- 엔딩 ---------------- */
  function rankOf(d) {
    if (d <= 30) return ['강철두부', '혹시 치트 썼어요? 존경합니다.'];
    if (d <= 100) return ['부침두부', '단단한 멘탈. 프라이팬에 올려도 안 부서짐.'];
    if (d <= 250) return ['찌개두부', '적당히 으깨진 아주 맛있는 상태입니다.'];
    if (d <= 500) return ['연두부', '흐물흐물. 그래도 끝까지 왔어요.'];
    return ['순두부', '멘탈 액체화 완료. 그래도 엔딩 본 당신이 승리자.'];
  }
  function showEnding() {
    if (G.endingShown) return;
    G.endingShown = true;
    G.mode = 'ending';
    save.clears++;
    achieve('ending');
    if (G.runStart === 0 && G.deaths <= 30) achieve('iron');
    writeSave(true);
    AUDIO.music('ending');
    const [rk, rd] = rankOf(G.deaths);
    const fullRun = G.runStart === 0;
    const el = $('#ending');
    el.innerHTML = `<div class="big">맛있게 먹혔습니다</div>
      <div class="tagline">두부는 된장찌개가 되었습니다. 엔딩 ${save.clears}회차</div>
      <div class="stats"><div><b>${G.deaths}</b><small>이번 판 으깨짐</small></div><div><b>${fmtTime(G.runTime)}</b><small>걸린 시간</small></div><div><b>${save.deaths.toLocaleString('ko-KR')}</b><small>평생 으깨짐</small></div></div>
      <div class="rank">멘탈 등급: <b>${rk}</b> — ${esc(rd)}${fullRun ? '' : '<br><small style="color:#7a6a52">(중간 스테이지부터 시작한 기록이에요)</small>'}</div>
      <div class="row" style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center">
        <button class="btn hot" id="eAgain">처음부터 다시</button><button class="btn" id="eTitle">타이틀로</button>
      </div>
      <div class="hint">만든 이: Claude · 그림·음악·목소리 전부 코드로 만들었습니다 · 모든 스테이지는 자동 탐색 로봇이 깰 수 있다는 걸 확인했어요</div>`;
    el.hidden = false;
    hudEl.hidden = true; $('#bossBar').hidden = true;
    el.querySelector('#eAgain').addEventListener('click', () => { AUDIO.sfx('uiOk'); newRun(0); });
    el.querySelector('#eTitle').addEventListener('click', () => { AUDIO.sfx('ui'); enterTitle(); });
    setTimeout(() => el.querySelector('#eAgain').focus({ preventScroll: true }), 50);
    say(`엔딩 축하드려요. 총 ${G.deaths}번 으깨지셨네요. 등급은 ${rk}입니다.`, 3);
  }

  /* ---------------- 탭 전환 ---------------- */
  const baseTitle = document.title;
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt = performance.now();
      document.title = '두부가 기다려요 ㅠㅠ';
      if (G.mode === 'play' || G.mode === 'dead') openPause();
    } else {
      document.title = baseTitle;
      last = performance.now();
      if (performance.now() - hiddenAt > 4000 && G.mode === 'pause') say('어디 갔다 왔어요? 두부 혼자 무서웠잖아요.', 2);
    }
  });

  /* ---------------- 시작 ---------------- */
  function start(data) {
    resize();
    setupTouch();
    resize();
    applySettings();
    updateHud();
    const qs = params.get('stage');
    if (data && typeof data.idx === 'number' && data.mode && data.mode !== 'title') {
      G.deaths = data.deaths || 0; G.runTime = data.runTime || 0; G.mental = data.mental ?? 100;
      startStage(data.idx, { quick: true });
    } else if (qs !== null && !isNaN(Number(qs))) {
      newRun(clamp(Number(qs), 0, LEVELS.length - 1));
    } else enterTitle();
    requestAnimationFrame((t) => { last = t; loop(t); });
  }
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) {
    try { hot.snapshot(() => ({ idx: G.idx, mode: G.mode, deaths: G.deaths, runTime: G.runTime, mental: G.mental })); } catch (e) { /* 없음 */ }
  }
  Object.assign(window.__dubu, { startStage, newRun, enterTitle, showEnding, say, achieve });
  if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
})();
