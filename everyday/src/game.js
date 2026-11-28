// 게임 전체 흐름: 타이틀 → 일과표 → 스테이지 소개 → 플레이 → 결과 → (하루 모드면 다음) → 엔딩
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons';
import { Input } from './engine/input.js';
import { Sound } from './engine/audio.js';
import { UI } from './engine/ui.js';
import { fmtTime, rand } from './engine/util.js';
import { STAGES } from './stages/index.js';
import { TitleScene } from './stages/title.js';

const REC = 'everyday.records.v1';
const QUAL = 'everyday.pixelRatio';

export class Game {
  constructor() {
    this.canvas = document.getElementById('c');
    this.ui = new UI();
    this.audio = new Sound();
    this.input = new Input(this.canvas);
    this.stage = null;
    this.title = null;
    this.state = 'boot';
    this.story = null;
    this.timeScale = 1;
    this.slowT = 0;
    this.trauma = 0;
    this.records = this.loadRecords();
    this.frameAvg = 16;
    this.slowFrames = 0;
    document.body.classList.toggle('touch', this.input.isTouch);
  }

  async boot() {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    let pr = Math.min(devicePixelRatio || 1, 2);
    try { const q = parseFloat(localStorage.getItem(QUAL)); if (q > 0) pr = Math.min(pr, q); } catch { /* */ }
    this.pixelRatio = pr;
    r.setPixelRatio(pr);
    r.setSize(innerWidth, innerHeight);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.localClippingEnabled = true;

    const pmrem = new THREE.PMREMGenerator(r);
    this.envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.envMap.userData.shared = true;
    pmrem.dispose();

    try { await Promise.race([document.fonts.load('40px Jua', '가나다ABC'), new Promise((res) => setTimeout(res, 2500))]); } catch { /* 글꼴 없이 */ }

    this.input.onKey = (code) => this.onKey(code);
    this.input.onModeChange = () => this.stage && this.stage.onInputMode && this.stage.onInputMode();
    addEventListener('resize', () => this.resize());
    this.resize();

    document.getElementById('btn-pause').onclick = () => this.pause();
    document.getElementById('btn-retry').onclick = () => this.state === 'play' && this.retry();
    document.getElementById('btn-mute').onclick = () => this.toggleMute();
    this.refreshMute();
    document.getElementById('rotate').onclick = () => document.body.classList.add('rot-ok');
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'play') this.pause(); });

    this.title = new TitleScene(this);
    this.showTitle();

    this.last = performance.now();
    this.renderer.setAnimationLoop((t) => this.frame(t));
    document.getElementById('boot').classList.add('gone');
    window.__game = this; // 디버그·자동 테스트용
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h);
    document.body.classList.toggle('portrait', h > w);
    if (this.stage) this.stage.resize(w / h);
    if (this.title) this.title.resize(w / h);
  }

  // ───────── 루프 ─────────
  frame(now) {
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (!(dt > 0)) dt = 1 / 60;
    this.watchPerformance(dt);
    dt = Math.min(dt, 1 / 24);
    if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.timeScale = 1; }
    const sdt = dt * this.timeScale;

    this.audio.tick(dt);
    this.ui.tick(dt);

    let scene, cam;
    if (this.stage && this.state !== 'title' && this.state !== 'select') {
      const s = this.stage;
      if (this.state !== 'paused') {
        s.step(sdt);
        if (this.state === 'play' && !s.over) this.ui.timer(s.time);
      }
      scene = s.scene; cam = s.camera;
    } else if (this.title) {
      this.title.update(dt);
      scene = this.title.scene; cam = this.title.camera;
    }
    if (scene) {
      // 화면 흔들림
      this.trauma = Math.max(0, this.trauma - dt * 1.6);
      const k = this.trauma * this.trauma;
      const ox = cam.rotation.x, oy = cam.rotation.y, oz = cam.rotation.z;
      if (k > 0.0001 && this.state !== 'paused') {
        cam.rotation.x += rand(-1, 1) * 0.03 * k; cam.rotation.y += rand(-1, 1) * 0.03 * k; cam.rotation.z += rand(-1, 1) * 0.04 * k;
      }
      this.renderer.render(scene, cam);
      cam.rotation.set(ox, oy, oz);
    }
    this.input.endFrame();
  }

  watchPerformance(dt) {
    if (this.state !== 'play') return;
    this.frameAvg += (dt * 1000 - this.frameAvg) * 0.05;
    if (this.frameAvg > 26 && this.pixelRatio > 1) {
      this.slowFrames++;
      if (this.slowFrames > 150) {
        this.pixelRatio = Math.max(1, this.pixelRatio - 0.25);
        this.renderer.setPixelRatio(this.pixelRatio);
        this.resize();
        try { localStorage.setItem(QUAL, String(this.pixelRatio)); } catch { /* */ }
        this.slowFrames = 0; this.frameAvg = 16;
      }
    } else this.slowFrames = Math.max(0, this.slowFrames - 1);
  }

  shake(a) { this.trauma = Math.min(1, this.trauma + a); }
  slowmo(scale, dur) { this.timeScale = scale; this.slowT = dur; }

  // ───────── 키 ─────────
  onKey(code) {
    if (code === 'KeyM') { this.toggleMute(); return true; }
    if (this.ui.handleKey(code)) return true;
    if (this.state === 'play') {
      if (code === 'Escape' || code === 'KeyP') { this.pause(); return true; }
      if (code === 'KeyR') { this.retry(); return true; }
    } else if (this.state === 'paused' && (code === 'Escape' || code === 'KeyP')) { this.resume(); return true; }
    return false;
  }

  toggleMute() { this.audio.setMuted(!this.audio.muted); this.refreshMute(); }
  refreshMute() { document.getElementById('btn-mute').classList.toggle('off', this.audio.muted); }

  // ───────── 기록 ─────────
  loadRecords() { try { return JSON.parse(localStorage.getItem(REC)) || {}; } catch { return {}; } }
  saveRecords() { try { localStorage.setItem(REC, JSON.stringify(this.records)); } catch { /* */ } }
  rec(id) { return (this.records[id] ||= { best: null, stars: 0, clears: 0, fails: 0 }); }

  // ───────── 화면 ─────────
  setPlaying(v) {
    document.body.classList.toggle('playing', v);
    this.input.enabled = v;
    if (!v) this.input.releaseAll();
  }

  clearStage() {
    if (this.stage) { this.stage.dispose(); this.stage = null; }
    this.audio.stopLoops();
    this.audio.ambience(null);
    this.ui.lids(0, 0);
    this.ui.clearStamp();
    this.ui.fade(0);
    document.getElementById('dark').style.opacity = 0;
    this.timeScale = 1; this.slowT = 0;
  }

  showTitle() {
    this.clearStage();
    this.state = 'title';
    this.setPlaying(false);
    this.ui.showHud(false);
    this.audio.ambience('birds');
    const done = STAGES.filter((S) => this.rec(S.meta.id).clears > 0).length;
    const allBest = STAGES.every((S) => this.rec(S.meta.id).best != null);
    const bestSum = allBest ? STAGES.reduce((a, S) => a + this.rec(S.meta.id).best, 0) : null;
    this.ui.card(`
      <div class="logo"><span>그게</span> <span style="animation-delay:-.4s">그렇게</span><br><span style="animation-delay:-.8s">어려워</span><span class="q">?</span></div>
      <div class="tagline">평범한 하루 · <b style="color:#e5484d;font-weight:normal">극악 난이도</b></div>`,
    [
      { label: '☀ 하루 시작하기', cls: 'primary', key: 'Enter', code: ['Enter', 'Space'], keyLabel: 'Enter', onClick: () => this.startStory() },
      { label: '📋 일과표 (골라 하기)', onClick: () => this.showSelect() },
    ], 'title-card');
    if (done) {
      const line = document.createElement('div');
      line.className = 'best-line';
      line.textContent = `깬 일과 ${done}/${STAGES.length}` + (bestSum != null ? ` · 최고 기록 합계 ${fmtTime(bestSum)}` : '');
      document.querySelector('#screen .card').appendChild(line);
    }
  }

  showSelect() {
    this.clearStage();
    this.state = 'select';
    this.setPlaying(false);
    this.ui.showHud(false);
    const items = STAGES.map((S, i) => {
      const m = S.meta, r = this.rec(m.id);
      const st = r.stars ? '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars) : '';
      return `<li data-i="${i}"><span class="time">${m.clock}</span><span class="ic">${m.icon}</span>
        <span class="nm">${m.title}<small>${m.sub}</small></span>
        <span class="rec">${r.best != null ? `<span class="st">${st}</span><br>${fmtTime(r.best)}` : r.fails ? `실패 ${r.fails}회` : '아직 안 함'}</span></li>`;
    }).join('');
    const card = this.ui.card(`<h2>📋 오늘의 일과표</h2><p class="sub">보통 사람은 합쳐서 30초면 끝나는 일들입니다.</p><ul class="schedule">${items}</ul>`,
      [{ label: '← 처음으로', cls: 'small', key: 'Escape', code: ['Escape'], keyLabel: 'Esc', onClick: () => this.showTitle() }]);
    card.querySelectorAll('.schedule li').forEach((li) => li.addEventListener('click', () => { this.story = null; this.loadStage(+li.dataset.i); }));
  }

  startStory() {
    this.story = { index: 0, times: [], fails: 0, retries: 0 };
    this.loadStage(0);
  }

  loadStage(i, skipIntro = false) {
    this.clearStage();
    const S = STAGES[i];
    this.stageIndex = i;
    this.ui.showHud(false);
    this.ui.header(S.meta.clock, S.meta.title);
    this.ui.timer(0);
    this.ui.hint('');
    this.ui.clearCaption();
    this.input.bind(S.meta.actions || []);
    this.input.resetAim(...(S.meta.aimStart || [0, 0]));
    this.input.showReticle(false);
    const st = this.stage = new S(this);
    st.resize(innerWidth / innerHeight);
    st.build();
    this.renderer.toneMappingExposure = st.exposure ?? 1;
    if (skipIntro) { this.begin(); return; }
    this.state = 'intro';
    this.setPlaying(false);
    this.showIntro(S);
  }

  showIntro(S) {
    const m = S.meta;
    const ctl = m.controls.map((c) => `<span class="k mouse-only">${c.mouse}</span><span class="mouse-only">${c.desc}</span>`
      + `<span class="touch-only"><span class="k">${c.touch}</span><span>${c.desc}</span></span>`).join('');
    const prog = this.story ? `<span class="tag">하루 ${this.story.index + 1}/${STAGES.length}</span>` : '';
    this.ui.card(`
      <div>${prog}<span class="tag">${m.clock}</span></div>
      <h1>${m.icon} ${m.title}</h1>
      <div class="quote">${m.quote}</div>
      <div class="goal">🎯 ${m.goal}</div>
      <div class="ctl-list">${ctl}</div>
      <div class="normal">보통 사람이 걸리는 시간: <b>${m.normal}초</b></div>`,
    [
      { label: '시작!', cls: 'primary', key: 'Enter', code: ['Enter', 'Space'], keyLabel: 'Space', onClick: () => this.begin() },
      { label: '일과표', cls: 'small', onClick: () => this.showSelect() },
    ]);
  }

  begin() {
    this.ui.closeCard();
    this.state = 'play';
    this.ui.showHud(true);
    this.setPlaying(true);
    this.input.releaseAll();
    document.body.classList.add('fresh');
    clearTimeout(this.freshT);
    this.freshT = setTimeout(() => document.body.classList.remove('fresh'), 5000);
    this.stage.begin();
  }

  retry() {
    if (this.story) this.story.retries++;
    this.loadStage(this.stageIndex, true);
  }

  pause() {
    if (this.state !== 'play') return;
    this.state = 'paused';
    this.setPlaying(false);
    this.ui.card(`<h2>❚❚ 잠깐 멈춤</h2><p class="sub">${this.stage.meta.title} · ${fmtTime(this.stage.time)} 지남</p>`, [
      { label: '계속하기', cls: 'primary', key: 'Esc', code: ['Escape', 'Enter', 'Space'], onClick: () => this.resume() },
      { label: '다시 하기', key: 'R', onClick: () => this.retry() },
      { label: '일과표', onClick: () => this.showSelect() },
    ]);
  }

  resume() {
    this.ui.closeCard();
    this.state = 'play';
    this.setPlaying(true);
  }

  // ───────── 승패 ─────────
  onWin(stage, result) {
    this.setPlaying(false);
    this.state = 'over';
    const m = stage.meta, t = stage.time;
    const stars = Math.max(1, Math.min(3, result.stars ?? 1));
    const r = this.rec(m.id);
    const isBest = r.best == null || t < r.best;
    if (isBest) r.best = t;
    r.stars = Math.max(r.stars, stars);
    r.clears++;
    this.saveRecords();
    if (this.story) this.story.times[this.stageIndex] = t;
    this.audio.play('win');
    this.ui.stamp(result.stamp || '성공!', 'win');
    setTimeout(() => this.showResult(stage, result, stars, isBest), 1500);
  }

  showResult(stage, result, stars, isBest) {
    if (this.stage !== stage) return;
    this.ui.clearStamp();
    const m = stage.meta, t = stage.time, ratio = t / m.normal;
    const starHtml = [0, 1, 2].map((i) => `<span class="${i < stars ? 'on' : ''}">★</span>`).join('');
    const stats = (result.stats || []).map((s) => `<span>${s}</span>`).join('');
    const last = this.story && this.stageIndex === STAGES.length - 1;
    const next = this.story ? (last ? '하루 마무리 →' : '다음 일과 →') : '일과표 →';
    this.ui.card(`
      <h1 style="text-align:center">${result.title || m.title + ' 성공!'}</h1>
      <div class="stars" style="text-align:center">${starHtml}</div>
      <div class="vs"><div><div class="lbl">보통 사람</div><div class="val">${m.normal}초</div></div>
        <div class="you"><div class="lbl">당신${isBest ? ' (최고 기록!)' : ''}</div><div class="val">${fmtTime(t)}</div></div></div>
      <div class="ratio">보통 사람보다 <b>${ratio < 1 ? '빨라요?!' : ratio.toFixed(1) + '배'}</b> ${ratio < 1 ? '' : '오래 걸렸습니다'}</div>
      <div class="stats">${stats}</div>
      <div class="comment">${result.comment || ''}</div>`,
    [
      { label: '다시', key: 'R', onClick: () => this.retry() },
      { label: next, cls: 'primary', key: 'Enter', code: ['Enter', 'Space'], keyLabel: 'Enter', onClick: () => this.next() },
    ]);
  }

  next() {
    if (!this.story) { this.showSelect(); return; }
    if (this.stageIndex < STAGES.length - 1) { this.story.index = this.stageIndex + 1; this.loadStage(this.stageIndex + 1); }
    else this.showEnding();
  }

  onFail(stage, reason, extra) {
    this.setPlaying(false);
    this.state = 'over';
    const r = this.rec(stage.meta.id);
    r.fails++;
    this.saveRecords();
    if (this.story) this.story.fails++;
    this.audio.play('fail');
    this.ui.stamp(extra.stamp || '실패', 'fail');
    setTimeout(() => {
      if (this.stage !== stage) return;
      this.ui.clearStamp();
      this.ui.card(`
        <div class="fail-big">${extra.icon || '😵'}</div>
        <div class="fail-reason">${reason}</div>
        <p class="comment">${extra.comment || ''}</p>
        <p class="sub" style="text-align:center">이번 일과 실패 ${r.fails}회째</p>`,
      [
        { label: '다시 하기', cls: 'primary', key: 'R', code: ['KeyR', 'Enter', 'Space'], onClick: () => this.retry() },
        { label: '일과표', onClick: () => this.showSelect() },
      ]);
    }, extra.delay ?? 1700);
  }

  showEnding() {
    const s = this.story;
    this.clearStage();
    this.state = 'ending';
    this.setPlaying(false);
    this.ui.showHud(false);
    this.audio.ambience('night');
    this.audio.play('win');
    const total = s.times.reduce((a, b) => a + (b || 0), 0);
    const normal = STAGES.reduce((a, S) => a + S.meta.normal, 0);
    const ratio = total / normal;
    const rank = ratio < 4 ? ['🕴', '위장 잠입한 보통 사람', '혹시 진짜 사람이세요?'] : ratio < 10 ? ['🐙', '인간 흉내를 잘 내는 문어', '조금만 더 연습하면 들키지 않을 거예요.'] : ratio < 25 ? ['🦒', '갓 태어난 기린', '다리가 네 개인 것 치고는 잘했어요.'] : ['👽', '지구 적응 중인 외계인', '모선에 "지구인은 대단하다"고 보고하세요.'];
    const rows = STAGES.map((S, i) => `<tr><td>${S.meta.clock} ${S.meta.icon} ${S.meta.title}</td><td>${fmtTime(s.times[i] || 0)} <small style="color:#6b6a7a">/ ${S.meta.normal}초</small></td></tr>`).join('');
    this.ui.card(`
      <h2 style="text-align:center">🌙 오늘도 무사히(?) 하루가 끝났습니다</h2>
      <div class="fail-big">${rank[0]}</div>
      <div class="rank">${rank[1]}</div>
      <p class="comment">${rank[2]}</p>
      <table class="ending-table">${rows}<tr><td><b>합계</b></td><td><b>${fmtTime(total)}</b> / ${normal.toFixed(1)}초</td></tr></table>
      <div class="stats"><span>보통 사람의 ${ratio.toFixed(1)}배</span><span>실패 ${s.fails}회</span><span>다시 하기 ${s.retries}회</span></div>
      <p class="comment">내일도 출근입니다. 😇</p>`,
    [
      { label: '처음으로', cls: 'primary', key: 'Enter', code: ['Enter', 'Space'], keyLabel: 'Enter', onClick: () => this.showTitle() },
      { label: '일과표', onClick: () => this.showSelect() },
    ]);
  }
}
