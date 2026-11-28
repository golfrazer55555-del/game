// 23:40 도어락 열기 — 회식 후 귀가. 꺼지는 센서등, 랜덤 숫자, 딸꾹질, 굵은 손가락
import * as THREE from 'three';
import { Stage } from '../engine/stage.js';
import { M, mesh, rbox, makePointingHand, makeGripHand, placeBetween } from '../engine/props.js';
import { canvasTexture, clamp, rand, choice, shuffle, aimOnPlane, Spring3, damp, FONT, roundRect, smoothstep } from '../engine/util.js';

const LOCK = new THREE.Vector3(0.3, 1.08, 0.0);   // 도어락 몸통 중심 (문 표면 기준)
const FACE_Z = 0.031;                               // 키패드 표면
const PAD = { cx: 0, cy: 0.06, w: 0.09, h: 0.17 };  // 몸통 기준 키패드 판
const COLS = [-0.028, 0, 0.028], ROWS = [0.057, 0.019, -0.019, -0.057];
const LABELS = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['*', '0', '#']];
const HOVER_Z = 0.08;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _a = new THREE.Vector3(), _m = new THREE.Matrix4();
const ZN = new THREE.Vector3(0, 0, 1);

export class DoorlockStage extends Stage {
  static meta = {
    id: 'doorlock', clock: '23:40', icon: '🔐', title: '도어락 열기', sub: '회식 끝나고 귀가',
    quote: '"한 잔만 한다더니… 집에만 들어가면 된다. 비밀번호 네 자리. 쉽다, 쉬워."',
    goal: '키패드를 터치해 깨우고, <b>반짝이는 숫자 2개</b>를 먼저 → 비밀번호 4자리 → <b>*</b> 를 누르세요. 센서등이 꺼지면 발을 쿵! 3번 틀리면 끝.',
    controls: [
      { mouse: '마우스 이동', touch: '왼쪽 화면 끌기', desc: '손가락 움직이기 (취해서 흔들림)' },
      { mouse: '<kbd>클릭</kbd>', touch: '<kbd>꾹</kbd>', desc: '누르기 (누른 채 미끄러지면 옆 숫자도 눌림!)' },
      { mouse: '<kbd>Space</kbd>', touch: '<kbd>쿵!</kbd>', desc: '발 구르기 → 센서등 켜기 (손이 흔들림)' },
      { mouse: '', touch: '', desc: '<kbd>#</kbd> = 입력 지우기' },
    ],
    actions: [
      { id: 'press', label: '꾹', mouse: 0, keys: ['KeyJ', 'Enter'] },
      { id: 'stomp', label: '쿵!', keys: ['Space'], mouse: 2, cls: 'alt' },
    ],
    normal: 3,
    aimStart: [0.0, 0.0],
  };

  build() {
    this.baseFov = 50;
    const cam = this.camera;
    cam.position.set(0.24, 1.3, 0.5);
    cam.lookAt(0.3, 1.12, 0);
    this.camBase = cam.quaternion.clone();
    this.camPos = cam.position.clone();
    this.scene.background = new THREE.Color(0x07080c);
    this.scene.environmentIntensity = 0.0;
    this.audio.ambience('night');

    this.password = Array.from({ length: 4 }, () => String(Math.floor(Math.random() * 10))).join('');
    this.state = 'sleep';
    this.entered = '';
    this.dummy = [];
    this.errors = 0;
    this.sleepT = 0;
    this.lightT = 0;          // 0 = 꺼짐
    this.lightLevel = 0;
    this.flicker = 0;
    this.stomps = 0;
    this.hiccups = 0;
    this.hiccupT = rand(5, 8);
    this.contactKey = null;
    this.inContact = false;
    this.slides = 0;
    this.flash = 0; this.flashKey = null;
    this.blink = 0;
    this.msg = ''; this.msgT = 0;

    this.buildHall();
    this.buildLock();
    this.buildHands();
    this.drawPad();

    this.ui.setMeters([
      { id: 'pw', label: '🔑 우리 집 비밀번호', kind: 'text' },
      { id: 'typed', label: '⌨ 누른 번호', kind: 'text' },
      { id: 'light', label: '💡 센서등', color: '#f2b705' },
      { id: 'err', label: '❌ 틀림', kind: 'text' },
    ]);
    this.ui.meter('pw', `${this.password.split('').join(' ')}  *`);
    this.ui.meter('typed', '-');
    this.ui.meter('err', '0 / 3');
    this.onInputMode();
  }

  onInputMode() {
    this.ui.hint(this.input.isTouch
      ? '왼쪽 끌기: 손가락 · <kbd>꾹</kbd> 누르기 · <kbd>쿵!</kbd> 센서등'
      : '마우스: 손가락 · <kbd>클릭</kbd> 누르기 · <kbd>Space</kbd> 쿵! (센서등) · <kbd>#</kbd> 지우기');
  }

  begin() {
    super.begin();
    this.input.showReticle(true);
    this.lightOn();
    this.say('딸꾹… 비밀번호가… 뭐였더라… 아 메모 있지', 2.4);
  }

  // ───────────────────────── 복도 ─────────────────────────
  buildHall() {
    const s = this.scene;
    const wallM = M(0xd8cdbb, { rough: 0.9 });
    const wall = mesh(new THREE.PlaneGeometry(4, 3), wallM, { cast: false }); wall.position.set(0, 1.4, -0.06); s.add(wall);
    const side = mesh(new THREE.PlaneGeometry(3, 3), wallM, { cast: false }); side.position.set(1.0, 1.4, 1); side.rotation.y = -Math.PI / 2; s.add(side);
    const floor = mesh(new THREE.PlaneGeometry(4, 4), M(0x5a5450, { rough: 0.6 }), { cast: false }); floor.rotation.x = -Math.PI / 2; s.add(floor);
    const ceil = mesh(new THREE.PlaneGeometry(4, 4), M(0xe8e2d8, { rough: 0.9 }), { cast: false }); ceil.rotation.x = Math.PI / 2; ceil.position.y = 2.45; s.add(ceil);
    // 문
    const frame = mesh(rbox(1.08, 2.2, 0.08, 0.01), M(0x4a4038, { rough: 0.5, metal: 0.3 })); frame.position.set(0, 1.1, -0.04); s.add(frame);
    this.doorPivot = new THREE.Group(); this.doorPivot.position.set(-0.475, 0, 0); s.add(this.doorPivot);
    const door = mesh(rbox(0.95, 2.1, 0.05, 0.01), M(0x7a2f2a, { rough: 0.45, metal: 0.35 }));
    door.position.set(0.475, 1.05, -0.025); this.doorPivot.add(door);
    // 문에 붙은 전단지 스티커들 (한국 아파트의 국룰)
    const stick = (txt, bg, x, y, w = 0.09, h = 0.05, rot = 0) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: canvasTexture(256, 140, (c, W, H) => {
        c.fillStyle = bg; roundRect(c, 0, 0, W, H, 18); c.fill();
        c.fillStyle = '#fff'; c.font = `46px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
        txt.split('\n').forEach((l, i, a) => c.fillText(l, W / 2, H / 2 + (i - (a.length - 1) / 2) * 52));
      }), roughness: 0.6 }));
      m.position.set(x, y, 0.002); m.rotation.z = rot; this.doorPivot.add(m);
    };
    stick('🍗 치킨\n1588-XXXX', '#e5484d', 0.62, 1.42, 0.1, 0.06, 0.1);
    stick('짜장 짬뽕\n배달', '#2b2f45', 0.82, 1.32, 0.1, 0.06, -0.15);
    stick('24시 열쇠\n도어락', '#f2b705', 0.68, 0.78, 0.1, 0.06, 0.08);
    stick('가스 점검\n안내', '#3b82d6', 0.33, 1.62, 0.1, 0.06, -0.05);
    // 호수
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.07), new THREE.MeshStandardMaterial({ map: canvasTexture(256, 112, (c, W, H) => {
      c.fillStyle = '#c9a85a'; roundRect(c, 0, 0, W, H, 10); c.fill(); c.fillStyle = '#2b2218'; c.font = `78px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('1204', W / 2, H / 2 + 4);
    }), metalness: 0.6, roughness: 0.3 }));
    plate.position.set(0.475, 1.85, 0.003); this.doorPivot.add(plate);
    const peep = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.01, 16), M(0xc9a85a, { metal: 0.9, rough: 0.2 })); peep.rotation.x = Math.PI / 2; peep.position.set(0.475, 1.55, 0.005); this.doorPivot.add(peep);
    // 집 안 (문이 열리면 보이는 따뜻한 빛)
    const inside = new THREE.Mesh(new THREE.PlaneGeometry(1, 2.1), new THREE.MeshBasicMaterial({ color: 0xffd9a0 }));
    inside.position.set(0, 1.05, -0.3); s.add(inside);
    this.homeLight = new THREE.PointLight(0xffc98a, 0, 3, 1.5); this.homeLight.position.set(0, 1.4, -0.2); s.add(this.homeLight);
    // 비상구 표시등 (초록 빛)
    const exit = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.13), new THREE.MeshBasicMaterial({ map: canvasTexture(256, 96, (c, W, H) => {
      c.fillStyle = '#19c45a'; c.fillRect(0, 0, W, H); c.fillStyle = '#fff'; c.font = `52px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('🏃 비상구', W / 2, H / 2 + 3);
    }), toneMapped: false }));
    exit.position.set(-0.85, 2.15, -0.05); s.add(exit);
    const exitLight = new THREE.PointLight(0x3dff7a, 0.22, 2.5, 2); exitLight.position.set(-0.8, 2.0, 0.3); s.add(exitLight);
    // 센서등
    const fixture = mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.05, 28), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0d0, emissiveIntensity: 0 }));
    fixture.position.set(0.2, 2.43, 0.6); s.add(fixture); this.fixture = fixture;
    const L = this.sensor = new THREE.PointLight(0xfff1dc, 0, 5, 1.2);
    L.position.set(0.2, 2.3, 0.6); L.castShadow = true; L.shadow.mapSize.set(512, 512); L.shadow.bias = -0.002; s.add(L);
    this.amb = new THREE.HemisphereLight(0x8090b0, 0x302820, 0.05); s.add(this.amb);
    // 시야를 가리는 어둠
    this.darkEl = document.getElementById('dark');
  }

  // ───────────────────────── 도어락 ─────────────────────────
  buildLock() {
    const g = this.lock = new THREE.Group();
    g.position.copy(LOCK);
    const body = mesh(rbox(0.11, 0.34, 0.03, 0.012), M(0x26282e, { rough: 0.25, metal: 0.6 }));
    body.position.z = 0.015; g.add(body);
    this.padTex = canvasTexture(256, 484, () => {});
    const pad = this.padMesh = new THREE.Mesh(new THREE.PlaneGeometry(PAD.w, PAD.h), new THREE.MeshBasicMaterial({ map: this.padTex, toneMapped: false }));
    pad.position.set(PAD.cx, PAD.cy, FACE_Z + 0.0005); g.add(pad);
    const lever = mesh(rbox(0.13, 0.026, 0.03, 0.01), M(0xb8bcc4, { metal: 0.9, rough: 0.2 }));
    lever.position.set(-0.04, -0.11, 0.05); g.add(lever); this.lever = lever;
    const boss = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.03, 18), M(0xb8bcc4, { metal: 0.9, rough: 0.2 })); boss.rotation.x = Math.PI / 2; boss.position.set(0.0, -0.11, 0.035); g.add(boss);
    this.doorPivot.add(g); g.position.x += 0.475;
    this.padLight = new THREE.PointLight(0x7fd8ff, 0, 0.45, 2);
    this.padLight.position.set(LOCK.x, LOCK.y + 0.06, 0.08); this.scene.add(this.padLight);
  }

  keyWorld(c, r, out) { return out.set(LOCK.x + PAD.cx + COLS[c], LOCK.y + PAD.cy + ROWS[r], FACE_Z); }

  keyAt(x, y) {
    const lx = x - (LOCK.x + PAD.cx), ly = y - (LOCK.y + PAD.cy);
    let best = null, bd = 1e9;
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
      const dx = (lx - COLS[c]) / 0.014, dy = (ly - ROWS[r]) / 0.019;
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = { r, c, label: LABELS[r][c] }; }
    }
    if (best) best.d = bd;
    return bd < 1.6 ? best : null;
  }

  keyDist(label, x, y) {
    const lx = x - (LOCK.x + PAD.cx), ly = y - (LOCK.y + PAD.cy);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) if (LABELS[r][c] === label) { const dx = (lx - COLS[c]) / 0.014, dy = (ly - ROWS[r]) / 0.019; return dx * dx + dy * dy; }
    return 99;
  }

  onPad(x, y) { const lx = x - (LOCK.x + PAD.cx), ly = y - (LOCK.y + PAD.cy); return Math.abs(lx) < PAD.w / 2 && Math.abs(ly) < PAD.h / 2; }

  drawPad() {
    const c = this.padTex.userData.ctx, W = 256, H = 484;
    c.fillStyle = '#05070c'; c.fillRect(0, 0, W, H);
    const awake = this.state === 'awake' || this.state === 'open';
    const err = this.state === 'error';
    // LED 점
    for (let i = 0; i < 8; i++) {
      c.fillStyle = awake && i < this.entered.length ? '#7fd8ff' : err ? '#ff4040' : '#1a1e28';
      c.beginPath(); c.arc(W / 2 - 84 + i * 24, 26, 6, 0, 7); c.fill();
    }
    if (this.state === 'open') { c.fillStyle = '#3bff8a'; c.font = `40px ${FONT}`; c.textAlign = 'center'; c.fillText('OPEN', W / 2, 74); }
    if (!awake && !err) { this.padTex.needsUpdate = true; return; }
    for (let r = 0; r < 4; r++) for (let col = 0; col < 3; col++) {
      const x = W / 2 + (COLS[col] / PAD.w) * W, y = H / 2 - (ROWS[r] / PAD.h) * H;
      const label = LABELS[r][col];
      const isDummy = this.dummy.includes(label) && this.dummyLeft().includes(label);
      const flashing = this.flashKey === label && this.flash > 0;
      if (isDummy && this.blink % 2 === 0) { c.strokeStyle = '#ffe14a'; c.lineWidth = 7; c.beginPath(); c.arc(x, y, 36, 0, 7); c.stroke(); }
      c.fillStyle = flashing ? '#ffffff' : err ? '#ff6060' : isDummy ? '#ffe14a' : '#7fd8ff';
      c.font = `${label === '*' ? 60 : 48}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.shadowColor = c.fillStyle; c.shadowBlur = flashing ? 30 : 14;
      c.fillText(label, x, y + (label === '*' ? 10 : 2));
      c.shadowBlur = 0;
    }
    this.padTex.needsUpdate = true;
  }

  dummyLeft() {
    // 아직 안 누른 랜덤 숫자
    const first = this.entered.slice(0, 2).split('');
    return this.dummy.filter((d) => !first.includes(d));
  }

  // ───────────────────────── 손 ─────────────────────────
  buildHands() {
    this.hand = makePointingHand();
    this.hand.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.scene.add(this.hand);
    this.sleeve = mesh(new THREE.CylinderGeometry(1, 1, 1, 16), M(0x3c4048, { rough: 0.8 }));
    this.cuff = mesh(new THREE.CylinderGeometry(1, 1, 1, 16), M(0xf2f2f2, { rough: 0.7 }));
    this.scene.add(this.sleeve, this.cuff);
    this.tip = new Spring3(new THREE.Vector3(0.25, 1.05, HOVER_Z), 4.2, 0.5);
    this.tipPrev = this.tip.x.clone();
    // 왼손의 편의점 봉지
    const bag = this.bag = new THREE.Group();
    const lh = makeGripHand(); lh.rotation.set(0, 0, Math.PI / 2); lh.scale.setScalar(0.9); bag.add(lh);
    const sack = mesh(new THREE.SphereGeometry(0.11, 18, 14), new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.55, transparent: true, opacity: 0.88 }));
    sack.scale.set(1, 1.25, 0.8); sack.position.y = -0.17; bag.add(sack);
    const bottle = mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.2, 14), new THREE.MeshStandardMaterial({ color: 0x2e8b57, roughness: 0.1, transparent: true, opacity: 0.85 }));
    bottle.position.set(0.03, -0.1, 0.02); bottle.rotation.z = 0.2; bag.add(bottle);
    const cup = mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.07, 16), M(0xe5484d)); cup.position.set(-0.04, -0.09, 0.03); cup.rotation.z = -0.3; bag.add(cup);
    for (const x of [-1, 1]) { const strap = mesh(new THREE.TorusGeometry(0.03, 0.006, 6, 12, Math.PI), M(0xf4f4f0)); strap.position.set(x * 0.015, -0.03, 0); bag.add(strap); }
    this.scene.add(bag);
    this.bagAng = 0; this.bagVel = 0;
  }

  // ───────────────────────── 진행 ─────────────────────────
  lightOn() {
    if (this.lightT <= 0) { this.flicker = 0.45; this.audio.play('lighton'); }
    this.lightT = 5;
  }

  wake() {
    this.state = 'awake';
    this.entered = '';
    const pool = shuffle('0123456789'.split('').filter((d) => !this.password.includes(d)));
    this.dummy = pool.slice(0, 2);
    this.audio.play('chime');
    this.sleepT = 7;
    this.drawPad();
    if (!this.dummyHinted) { this.dummyHinted = true; this.say('반짝이는 숫자 두 개부터 눌러야지…', 2); }
  }

  press(label) {
    this.sleepT = 7;
    this.flashKey = label; this.flash = 0.18;
    this.audio.play('beep');
    if (label === '#') { this.entered = ''; this.pop(this.lock.getWorldPosition(_v).add(_w.set(0.08, 0.1, 0.05)), '지움', { size: 22, color: '#7fd8ff' }); }
    else if (label === '*') { this.submit(); return; }
    else this.entered += label;
    if (this.entered.length > 12) this.entered = this.entered.slice(-12);
    this.drawPad();
  }

  submit() {
    const e = this.entered;
    const first = e.slice(0, 2).split('').sort().join(''), want = [...this.dummy].sort().join('');
    const ok = e.length === 6 && first === want && e.slice(2) === this.password;
    if (ok) { this.unlock(); return; }
    this.errors++;
    this.state = 'error';
    this.audio.play('error');
    this.drawPad();
    const why = first !== want ? '반짝이던 숫자 두 개를 먼저 눌러야 해요' : e.slice(2) !== this.password ? '비밀번호가 틀렸습니다' : '';
    this.pop(this.lock.getWorldPosition(_v).add(_w.set(0, 0.2, 0.05)), '삐삐삐삐!', { color: '#ff6060', size: 38, cls: 'big' });
    this.say(`"${why || '비밀번호가 틀렸습니다'}"`, 2.2);
    this.ui.meter('err', `${this.errors} / 3`, { warn: this.errors >= 2 });
    this.shake(0.2);
    if (this.errors >= 3) {
      this.after(1.0, () => {
        this.audio.play('error');
        this.fail('도어락이 잠겼다. "3분 후에 다시 시도하세요."<br>옆집 문이 끼익 열린다… "누구세요?"', { icon: '🚪🔒', comment: '천천히! 손가락이 멈췄을 때 꾹 누르세요. 누른 채로 움직이면 옆 숫자까지 눌립니다.' });
      });
    } else this.after(1.1, () => { this.state = 'sleep'; this.entered = ''; this.drawPad(); });
  }

  unlock() {
    this.state = 'open';
    this.drawPad();
    this.audio.play('unlock');
    this.pop(this.lock.getWorldPosition(_v).add(_w.set(0, 0.22, 0.05)), '띠리리링♪', { color: '#3bff8a', size: 40, cls: 'big' });
    this.say('집이다…!!!', 2);
    this.opening = 0.001;
    this.after(0.6, () => this.audio.play('creak'));
    const t = this.time;
    const stars = this.errors === 0 && t <= 22 ? 3 : this.errors <= 1 && t <= 45 ? 2 : 1;
    const comment = this.stomps >= 5 ? '층간 소음으로 관리사무소에 민원이 들어왔습니다.'
      : this.slides >= 3 ? '손가락이 키패드 위에서 스케이트를 탔습니다.'
        : this.hiccups >= 4 ? '딸꾹질 멈추는 법: 집에 들어가서 물 마시기.' : '오늘 하루도 수고 많으셨습니다. 🍺';
    this.after(1.3, () => this.win({ stars, comment, title: '귀가 성공!', stats: [`틀림 ${this.errors}번`, `발 구르기 ${this.stomps}번`, `딸꾹 ${this.hiccups}번`, `미끄러진 손가락 ${this.slides}번`], stamp: '집이다!' }));
  }

  update(dt) {
    const inp = this.input, live = this.playing && !this.over;
    const t = this.clock;
    // ── 센서등
    if (live && inp.pressed('stomp')) this.stomp();
    if (this.lightT > 0) {
      this.lightT -= dt;
      if (this.lightT <= 0) { this.audio.play('lightoff'); if (live && !this.darkSaid) { this.darkSaid = true; this.say('어? 불 꺼졌다… 발을 쿵! 해야지', 2); } }
    }
    if (this.flicker > 0) this.flicker -= dt;
    let on = this.lightT > 0 ? 1 : 0;
    if (this.flicker > 0) on = Math.sin(this.flicker * 70) > 0.2 ? 1 : 0.15;
    if (this.state === 'open') on = 1;
    this.lightLevel = damp(this.lightLevel, on, 30, dt);
    this.sensor.intensity = this.lightLevel * 6.5;
    this.fixture.material.emissiveIntensity = this.lightLevel * 2;
    this.amb.intensity = 0.04 + this.lightLevel * 0.35;
    this.scene.environmentIntensity = this.lightLevel * 0.25;
    this.ui.meter('light', Math.max(0, this.lightT) / 5, { warn: this.lightT > 0 && this.lightT < 1.5 });

    // ── 딸꾹질
    if (live) {
      this.hiccupT -= dt;
      if (this.hiccupT <= 0) {
        this.hiccupT = rand(4.5, 8); this.hiccups++;
        this.audio.play('hiccup');
        this.tip.v.y += 0.55; this.tip.v.x += rand(-0.2, 0.2);
        this.shake(0.18);
        this.ui.pop('딸꾹!', innerWidth * rand(0.3, 0.7), innerHeight * rand(0.55, 0.7), { color: '#ffb648', size: 40, cls: 'big' });
      }
    }

    // ── 손가락: 조준 + 술기운 흔들림
    aimOnPlane(this.camera, inp.aim, ZN, _v.set(0, 0, HOVER_Z), _w);
    _w.x = clamp(_w.x, 0.05, 0.6); _w.y = clamp(_w.y, 0.8, 1.45);
    const drunk = 1 + Math.min(0.5, this.time * 0.008);
    _w.x += (Math.sin(t * 0.83) * 0.024 + Math.sin(t * 2.1 + 1) * 0.009) * drunk;
    _w.y += (Math.sin(t * 1.13 + 2) * 0.018 + Math.sin(t * 2.9) * 0.007) * drunk;
    // 손을 크게 휘저으면 센서등이 켜진다 (딸꾹질·흔들림은 제외)
    if (this.lastAim) { const mv = this.lastAim.distanceTo(_w) / dt; if (live && mv > 0.9) this.lightOn(); }
    (this.lastAim ||= new THREE.Vector3()).copy(_w);
    const pressing = live && inp.down('press') && this.state !== 'open';
    _w.z = pressing ? FACE_Z - 0.006 : HOVER_Z;
    this.tipPrev.copy(this.tip.x);
    this.tip.update(_w, dt);
    if (this.tip.x.z < FACE_Z && this.onPad(this.tip.x.x, this.tip.x.y) || this.tip.x.z < FACE_Z && Math.abs(this.tip.x.x - LOCK.x) < 0.055 && Math.abs(this.tip.x.y - LOCK.y) < 0.17) { this.tip.x.z = FACE_Z; if (this.tip.v.z < 0) this.tip.v.z = 0; }
    if (this.tip.x.z < 0.004) { this.tip.x.z = 0.004; this.tip.v.z = 0; }

    // ── 접촉
    const touching = this.tip.x.z <= FACE_Z + 0.0025;
    if (live && touching && this.onPad(this.tip.x.x, this.tip.x.y)) {
      const k = this.keyAt(this.tip.x.x, this.tip.x.y);
      if (!this.inContact) {
        this.inContact = true;
        if (this.state === 'sleep') { this.wake(); this.contactKey = k ? k.label : null; }
        else if (this.state === 'awake' && k) { this.contactKey = k.label; this.press(k.label); }
        else this.contactKey = k ? k.label : null;
      } else if (this.state === 'awake' && k && k.label !== this.contactKey && k.d < 0.45 && this.keyDist(this.contactKey, this.tip.x.x, this.tip.x.y) > 1.3) {
        // 누른 채로 미끄러져 옆 키까지
        this.contactKey = k.label; this.slides++;
        this.press(k.label);
        this.pop(this.tip.x.clone().add(_v.set(0, 0.03, 0.02)), '앗 미끌', { size: 22, color: '#ffb648' });
      }
    } else if (!touching) { this.inContact = false; this.contactKey = null; }
    if (live && touching && !this.onPad(this.tip.x.x, this.tip.x.y) && !this.tapSaid) { this.tapSaid = true; this.audio.play('jolt', { vol: 0.4 }); }
    if (!touching) this.tapSaid = false;

    // ── 키패드 잠들기 / 깜빡임
    if (this.state === 'awake') {
      this.sleepT -= dt;
      if (this.sleepT <= 0) { this.state = 'sleep'; this.entered = ''; this.audio.play('lightoff'); this.drawPad(); if (live) this.say('키패드가 꺼졌다… 다시 터치', 1.6); }
    }
    const nb = Math.floor(t * 4);
    if (nb !== this.blink) { this.blink = nb; if (this.state === 'awake') this.drawPad(); }
    if (this.flash > 0) { this.flash -= dt; if (this.flash <= 0) this.drawPad(); }
    this.padLight.intensity = this.state === 'awake' ? 0.5 : this.state === 'error' ? 0.4 : this.state === 'open' ? 0.4 : 0;
    this.padLight.color.set(this.state === 'error' ? 0xff4040 : this.state === 'open' ? 0x3bff8a : 0x7fd8ff);
    this.ui.meter('typed', this.entered ? this.entered.split('').join(' ') : '-');

    // ── 문 열기
    if (this.opening > 0) {
      this.opening = Math.min(1, this.opening + dt * 0.6);
      this.lever.rotation.z = -Math.min(1, this.opening * 4) * 0.5;
      this.doorPivot.rotation.y = smoothstep(0.25, 1, this.opening) * 0.55;
      this.homeLight.intensity = this.opening * 4;
    }

    this.render(dt);
  }

  stomp() {
    this.stomps++;
    this.audio.play('stomp');
    this.shake(0.45);
    this.tip.v.x += rand(-0.35, 0.35); this.tip.v.y += rand(-0.35, 0.35);
    this.lightOn();
    this.ui.pop('쿵!', innerWidth * 0.5, innerHeight * 0.85, { color: '#fff', size: 54, cls: 'big' });
    this.bagVel += rand(-4, 4);
    if (this.stomps === 4) this.after(0.8, () => { this.say('(아랫집) "아 좀 조용히 좀 해요!!"', 2.4); this.audio.play('error', { vol: 0.4 }); });
    if (this.stomps === 8) this.after(0.8, () => this.say('(경비실) "1204호 무슨 일 있으세요?"', 2.4));
  }

  render(dt) {
    // 손: 손끝 + 손목은 오른쪽 아래 앞쪽
    const tip = this.tip.x;
    _w.set(0.28, -0.42, 1).normalize();                  // 손끝→손목
    _v.set(0, -1, 0).addScaledVector(_w, _w.y).normalize();
    _a.crossVectors(_w, _v);
    _m.makeBasis(_a, _w, _v);
    this.hand.quaternion.setFromRotationMatrix(_m);
    this.hand.position.copy(tip);
    const wrist = _v.copy(tip).addScaledVector(_w, 0.13);
    const elbow = _a.copy(wrist).add(new THREE.Vector3(0.35, -0.45, 0.55));
    placeBetween(this.cuff, wrist, wrist.clone().addScaledVector(_w, 0.04), 0.036);
    placeBetween(this.sleeve, wrist.clone().addScaledVector(_w, 0.035), elbow, 0.045);
    // 봉지: 흔들리는 진자
    const camSwayAcc = Math.sin(this.clock * 0.9) * 0.6;
    this.bagVel += (-12 * Math.sin(this.bagAng) - camSwayAcc - this.bagVel * 0.8) * dt;
    this.bagAng += this.bagVel * dt;
    if (Math.abs(this.bagVel) > 2.5 && Math.random() < dt * 4) this.audio.play('clink');
    // 화면 왼쪽 아래에 늘 보이도록 카메라 기준으로 놓는다
    _v.set(-0.86, -0.92, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    this.bag.position.copy(this.camera.position).addScaledVector(_v, 0.62);
    this.bag.rotation.set(0, 0.4, this.bagAng);
    // 술 취한 카메라
    const t = this.clock;
    this.camera.position.copy(this.camPos).add(_v.set(Math.sin(t * 0.7) * 0.012, Math.sin(t * 1.1) * 0.008, 0));
    this.camera.quaternion.copy(this.camBase);
    this.camera.rotateZ(Math.sin(t * 0.55) * 0.035);
    this.camera.rotateX(Math.sin(t * 0.8) * 0.01);
    // 어둠 (DOM 오버레이로 살짝 더)
    this.darkEl.style.opacity = this.playing ? (1 - this.lightLevel) * 0.35 : 0;
  }

  dispose() {
    this.darkEl.style.opacity = 0;
    super.dispose();
  }
}
