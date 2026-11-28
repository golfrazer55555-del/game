// 07:00 알람 끄기 — 흐물흐물한 팔로, 부르르 떨며 도망가는 폰의 [해제] 버튼 누르기
import * as THREE from 'three';
import { Stage } from '../engine/stage.js';
import { Verlet, Particle } from '../engine/verlet.js';
import { DynamicTube, smoothPoints, makePointBuffer } from '../engine/tube.js';
import { M, mesh, rbox, makePhone, makePointingHand } from '../engine/props.js';
import { canvasTexture, roundRect, FONT, clamp, rand, choice, smoothstep, aimOnPlane, damp, Noise1 } from '../engine/util.js';

const TOP = 0.6;                       // 협탁 윗면 높이
const TABLE = { x0: 0.12, x1: 0.54, z0: -0.30, z1: 0.20 };
const PH = { hw: 0.0375, hl: 0.0775, h: 0.009 };
const SHOULDER = new THREE.Vector3(-0.3, 0.6, 0.27);
const LAMP = { x: 0.46, z: -0.22, r: 0.065, top: 0.95 };
const N = 15;                          // 팔 마디 수 (0 = 어깨, N-1 = 손끝)
const SEG = 0.074, TIPSEG = 0.085;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _t = new THREE.Vector3(), _a = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class AlarmStage extends Stage {
  static meta = {
    id: 'alarm', clock: '07:00', icon: '⏰', title: '알람 끄기', sub: '스누즈는 함정이다',
    quote: '"5분만… 아니, 끄기만 하면 돼. 손가락 하나면 되잖아."',
    goal: '부르르 떨며 도망가는 폰에서 <b>작은 [해제]</b> 버튼을 누르세요. 큰 [다시 알림]은 함정! 폰이 떨어지면 끝.',
    controls: [
      { mouse: '마우스 이동', touch: '왼쪽 화면 끌기', desc: '흐물흐물한 팔 움직이기' },
      { mouse: '<kbd>클릭</kbd> 누르고 있기', touch: '<kbd>꾹</kbd> 버튼', desc: '손가락 내리기 (누르기)' },
      { mouse: '<kbd>Space</kbd>', touch: '<kbd>번쩍</kbd> 버튼', desc: '정신 차리기 (팔이 움찔함)' },
    ],
    actions: [
      { id: 'press', label: '꾹', mouse: 0, keys: ['KeyJ', 'Enter'] },
      { id: 'wake', label: '번쩍', keys: ['Space'], mouse: 2, cls: 'alt' },
    ],
    normal: 1.5,
    aimStart: [0.1, -0.2],
  };

  build() {
    this.baseFov = 52;
    const cam = this.camera;
    cam.position.set(-0.4, 1.13, 0.16);
    cam.lookAt(0.3, 0.56, -0.05);
    this.camBase = cam.quaternion.clone();
    this.camPos = cam.position.clone();
    this.scene.background = new THREE.Color(0x1b1d33);
    this.scene.environmentIntensity = 0.22;
    this.audio.ambience('birds');

    this.buildRoom();
    this.buildPhone();
    this.buildArm();

    this.target = new THREE.Vector3(0.0, TOP + 0.1, 0.1);
    this.drowse = 0.25;
    this.asleep = false;
    this.snoozes = 0;
    this.maxSnooze = 3;
    this.ringing = true;
    this.driftDir = rand(-0.9, 0.9);
    this.snoozeT = 0;
    this.tapArmed = true;
    this.minute = 0;
    this.wakes = 0;
    this.sleeps = 0;
    this.phoneTravel = 0;
    this.glassDown = false;
    this.ringT = 0;
    this.waveT = 0;
    this.noise = new Noise1(rand(0, 900));
    this.buzzLoop = this.loop('buzz');
    this.stopScale = 1;
    this.placeStopButton();
    this.drawScreen();
    this.ui.setMeters([
      { id: 'drowse', label: '😪 졸음', color: '#8a7cf0' },
      { id: 'snooze', label: '💤 스누즈', kind: 'text' },
    ]);
    this.ui.meter('snooze', `0 / ${this.maxSnooze}`);
    this.onInputMode();
  }

  onInputMode() {
    this.ui.hint(this.input.isTouch
      ? '왼쪽을 끌어서 팔 · <kbd>꾹</kbd> 누르기 · <kbd>번쩍</kbd> 잠 깨기'
      : '마우스: 팔 · <kbd>클릭 유지</kbd> 누르기 · <kbd>Space</kbd> 번쩍!');
  }

  begin() {
    super.begin();
    this.input.showReticle(true);
    this.say('으으… 5분만…', 2);
  }

  // ───────────────────────── 방 ─────────────────────────
  buildRoom() {
    const s = this.scene;
    // 바닥
    const floorTex = canvasTexture(512, 512, (c, w, h) => {
      for (let i = 0; i < 8; i++) {
        const l = 120 + Math.random() * 30;
        c.fillStyle = `rgb(${l + 40},${l + 5},${l - 40})`; c.fillRect(0, i * 64, w, 64);
        c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(0, i * 64, w, 3);
        c.fillRect(Math.random() * w, i * 64, 3, 64);
      }
    }, { repeat: [3, 3] });
    const floor = mesh(new THREE.PlaneGeometry(6, 6), M(0xffffff, { rough: 0.7, extra: { map: floorTex } }), { cast: false });
    floor.rotation.x = -Math.PI / 2; s.add(floor);
    // 벽 (창문 쪽 벽은 그림자를 만들지 않아 햇빛이 블라인드 틈으로만 들어온다)
    const wallMat = M(0xf1dccb, { rough: 0.95 });
    const wall = mesh(new THREE.PlaneGeometry(4, 3), wallMat, { cast: false });
    wall.position.set(0.63, 1.5, 0); wall.rotation.y = -Math.PI / 2; s.add(wall);
    const wall2 = mesh(new THREE.PlaneGeometry(4, 3), wallMat, { cast: false });
    wall2.position.set(-1.2, 1.5, -1.0); s.add(wall2);
    // 창문 + 블라인드
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.62), new THREE.MeshBasicMaterial({ color: 0xffe3b8 }));
    sky.position.set(0.625, 1.16, -0.05); sky.rotation.y = -Math.PI / 2; s.add(sky);
    this.sky = sky;
    const frameMat = M(0xfafafa, { rough: 0.5 });
    const fr = [[0.86, 0.035, 0, 1.485], [0.86, 0.035, 0, 0.835], [0.035, 0.68, -0.43, 1.16], [0.035, 0.68, 0.33, 1.16]];
    for (const [w, h, z, y] of fr) { const f = mesh(rbox(0.04, h, w, 0.008), frameMat); f.position.set(0.61, y, z === 0 ? -0.05 : z); s.add(f); }
    const slatGeo = rbox(0.004, 0.022, 0.8, 0.002);
    const slats = new THREE.InstancedMesh(slatGeo, M(0xf4efe2, { rough: 0.6 }), 15);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.55));
    for (let i = 0; i < 15; i++) { m4.compose(new THREE.Vector3(0.595, 0.87 + i * 0.041, -0.05), q, new THREE.Vector3(1, 1, 1)); slats.setMatrixAt(i, m4); }
    slats.castShadow = true; s.add(slats);
    // 햇빛
    const sun = this.sun = new THREE.SpotLight(0xffc98a, 9, 6, 0.42, 0.35, 1.2);
    sun.position.set(1.9, 2.05, -0.15);
    sun.target.position.set(0.25, 0.55, 0.0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    sun.shadow.camera.near = 0.5; sun.shadow.camera.far = 5;
    s.add(sun, sun.target);
    s.add(this.hemi = new THREE.HemisphereLight(0xb9c2ff, 0x4a3026, 0.6));

    // 협탁
    const wood = M(0xb9835a, { rough: 0.55 });
    const top = mesh(rbox(TABLE.x1 - TABLE.x0, 0.03, TABLE.z1 - TABLE.z0, 0.008), wood);
    top.position.set((TABLE.x0 + TABLE.x1) / 2, TOP - 0.015, (TABLE.z0 + TABLE.z1) / 2); s.add(top);
    const body = mesh(rbox(TABLE.x1 - TABLE.x0 - 0.02, TOP - 0.03, TABLE.z1 - TABLE.z0 - 0.02, 0.01), M(0xa06f4b, { rough: 0.6 }));
    body.position.set((TABLE.x0 + TABLE.x1) / 2, (TOP - 0.03) / 2, (TABLE.z0 + TABLE.z1) / 2); s.add(body);
    const drawer = mesh(rbox(0.01, 0.2, 0.42, 0.004), M(0xc8936a, { rough: 0.5 }));
    drawer.position.set(TABLE.x0 - 0.001, 0.42, (TABLE.z0 + TABLE.z1) / 2); s.add(drawer);
    const knob = mesh(new THREE.SphereGeometry(0.014, 12, 8), M(0xe9d7a8, { metal: 0.6, rough: 0.3 }));
    knob.position.set(TABLE.x0 - 0.012, 0.42, (TABLE.z0 + TABLE.z1) / 2); s.add(knob);
    // 스탠드
    const lamp = new THREE.Group();
    const base = mesh(new THREE.CylinderGeometry(0.05, 0.065, 0.025, 24), M(0xece4d6, { rough: 0.3 }));
    base.position.y = 0.0125; lamp.add(base);
    const pole = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.22, 10), M(0xd8c9a8, { metal: 0.7, rough: 0.3 }));
    pole.position.y = 0.13; lamp.add(pole);
    const shade = mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.12, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0xfff1d6, roughness: 0.9, side: THREE.DoubleSide }));
    shade.position.y = 0.27; lamp.add(shade);
    lamp.position.set(LAMP.x, TOP, LAMP.z); s.add(lamp);
    // 물컵
    const glass = this.glass = new THREE.Group();
    const gmesh = mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.1, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0xeaf6ff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
    gmesh.position.y = 0.05; glass.add(gmesh);
    const water = mesh(new THREE.CylinderGeometry(0.029, 0.027, 0.06, 20), new THREE.MeshStandardMaterial({ color: 0x9fd4ff, roughness: 0.05, transparent: true, opacity: 0.55 }));
    water.position.y = 0.032; glass.add(water);
    glass.position.set(0.44, TOP, 0.13); s.add(glass);
    this.glassState = { x: 0.44, z: 0.13, fall: 0, dir: new THREE.Vector3(), down: false };
    this.puddle = new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshStandardMaterial({ color: 0xa8d8ff, roughness: 0.02, metalness: 0.2, transparent: true, opacity: 0.6 }));
    this.puddle.rotation.x = -Math.PI / 2; this.puddle.scale.setScalar(0.001); this.puddle.visible = false; s.add(this.puddle);

    // 침대
    const bed = mesh(rbox(2.6, 0.24, 2.0, 0.06), M(0xf4f1ff, { rough: 0.9 }));
    bed.position.set(-1.2, 0.5 - 0.12, 0.0); s.add(bed);
    const frame = mesh(rbox(2.7, 0.26, 2.1, 0.02), M(0x8a6a52, { rough: 0.6 }));
    frame.position.set(-1.2, 0.13, 0.0); s.add(frame);
    const blanketTex = canvasTexture(256, 256, (c, w, h) => {
      c.fillStyle = '#ffd98a'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#ffc260';
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2 === 0) c.fillRect(x * 32, y * 32, 32, 32);
      c.fillStyle = 'rgba(255,255,255,.6)';
      for (let i = 0; i < 40; i++) { c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 4, 0, 7); c.fill(); }
    }, { repeat: [3, 3] });
    const bg = new THREE.SphereGeometry(1, 48, 24);
    const p = bg.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const n = Math.sin(x * 7 + z * 3) * 0.05 + Math.sin(z * 9 - x * 2) * 0.04;
      p.setXYZ(i, x * (1 + n), y * (1 + n * 2), z * (1 + n));
    }
    bg.computeVertexNormals();
    const blanket = mesh(bg, M(0xffffff, { rough: 0.95, extra: { map: blanketTex } }));
    blanket.scale.set(0.75, 0.16, 0.85);
    blanket.position.set(-0.9, 0.53, 0.62); blanket.rotation.y = 0.35; s.add(blanket);
    const pillow = mesh(rbox(0.6, 0.14, 0.42, 0.07, 4), M(0xffffff, { rough: 0.9 }));
    pillow.position.set(-0.85, 0.57, -0.4); pillow.rotation.y = 0.2; s.add(pillow);
    // 어깨를 덮는 이불 끝자락
    const fold = mesh(new THREE.CapsuleGeometry(0.09, 0.6, 6, 16), M(0xffffff, { rough: 0.95, extra: { map: blanketTex } }));
    fold.rotation.set(0, 0.25, Math.PI / 2); fold.position.set(-0.42, 0.58, 0.42); fold.scale.set(1, 1, 0.7); s.add(fold);

    // 햇살 속 먼지
    const n = 160, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = rand(-0.4, 0.6); pos[i * 3 + 1] = rand(0.55, 1.4); pos[i * 3 + 2] = rand(-0.5, 0.5); }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffe9c0, size: 0.004, transparent: true, opacity: 0.7, depthWrite: false }));
    s.add(this.dust);
  }

  // ───────────────────────── 폰 ─────────────────────────
  buildPhone() {
    this.screenTex = canvasTexture(256, 512, () => {});
    this.phoneObj = makePhone(this.screenTex, PH.hw * 2, PH.hl * 2, PH.h);
    this.scene.add(this.phoneObj);
    this.phone = { x: 0.31, z: -0.03, a: -Math.PI / 2 + rand(-0.25, 0.25), vx: 0, vz: 0, w: 0, fall: false, fy: TOP, fvy: 0, frx: 0 };
    this.phoneLight = new THREE.PointLight(0x9fb4ff, 0.25, 0.7, 2);
    this.scene.add(this.phoneLight);
    // 진동 물결
    this.waves = [];
    for (let i = 0; i < 3; i++) {
      const w = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
      w.rotation.x = -Math.PI / 2; w.userData.t = 1; this.scene.add(w); this.waves.push(w);
    }
  }

  placeStopButton() {
    const w = Math.round(92 * this.stopScale), h = Math.round(58 * this.stopScale);
    const spots = [[18, 440], [256 - 18 - w, 440], [18, 222], [256 - 18 - w, 222], [(256 - w) / 2, 452], [18, 30], [256 - 18 - w, 30]];
    let s = choice(spots);
    if (this.stopBtn && spots.length > 1) while (s[0] === this.stopBtn.x && s[1] === this.stopBtn.y) s = choice(spots);
    this.stopBtn = { x: s[0], y: s[1], w, h };
    this.snoozeBtn = { x: 18, y: 300, w: 220, h: 118 };
  }

  drawScreen() {
    const c = this.screenTex.userData.ctx, W = 256, H = 512;
    const hh = 7, mm = this.minute;
    const timeStr = `${hh}:${String(mm).padStart(2, '0')}`;
    if (this.won) {
      const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#ffcf7a'); g.addColorStop(1, '#ff8f6b');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = `86px ${FONT}`; c.fillText(timeStr, W / 2, 150);
      c.font = `40px ${FONT}`; c.fillText('좋은 아침!', W / 2, 260);
      c.font = `80px ${FONT}`; c.fillText('☀', W / 2, 360);
    } else if (this.ringing) {
      const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#2e3270'); g.addColorStop(1, '#7a4f9a');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = `92px ${FONT}`; c.fillText(timeStr, W / 2, 128);
      c.font = `28px ${FONT}`; c.fillStyle = '#d6d2ff'; c.fillText(this.snoozes ? `알람 (스누즈 ${this.snoozes}회째)` : '알람 · 기상!', W / 2, 186);
      const sb = this.snoozeBtn;
      c.fillStyle = '#ffb648'; roundRect(c, sb.x, sb.y, sb.w, sb.h, 36); c.fill();
      c.fillStyle = '#1d2340'; c.font = `46px ${FONT}`; c.fillText('다시 알림', W / 2, sb.y + sb.h / 2 - 8);
      c.font = `22px ${FONT}`; c.fillText('5분 후', W / 2, sb.y + sb.h / 2 + 30);
      const b = this.stopBtn;
      c.fillStyle = '#e8e6f5'; roundRect(c, b.x, b.y, b.w, b.h, 14); c.fill();
      c.fillStyle = '#e5484d'; c.font = `${Math.round(30 * this.stopScale)}px ${FONT}`; c.fillText('해제', b.x + b.w / 2, b.y + b.h / 2 + 2);
    } else {
      c.fillStyle = '#0b0c18'; c.fillRect(0, 0, W, H);
      c.fillStyle = '#5a5c80'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = `70px ${FONT}`; c.fillText(timeStr, W / 2, 150);
      c.font = `30px ${FONT}`; c.fillText(`다시 알림 ${Math.ceil(this.snoozeT)}…`, W / 2, 240);
      c.font = `60px ${FONT}`; c.fillText('💤', W / 2, 340);
    }
    this.screenTex.needsUpdate = true;
  }

  // ───────────────────────── 팔 ─────────────────────────
  buildArm() {
    const v = this.verlet = new Verlet();
    v.gravity.set(0, -5.5, 0);
    v.damping = 0.992;
    v.iterations = 8;
    this.nodes = [];
    const end = new THREE.Vector3(0.12, TOP + 0.05, 0.08);
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      const p = new THREE.Vector3().lerpVectors(SHOULDER, end, t);
      p.y += Math.sin(t * Math.PI) * 0.06;
      const r = i === N - 1 ? 0.011 : 0.038 - t * 0.01;
      const q = new Particle(p, r, i === 0 ? 0 : 1);
      this.nodes.push(v.add(q));
    }
    for (let i = 1; i < N; i++) v.link(this.nodes[i - 1], this.nodes[i], 1, i === N - 1 ? TIPSEG : SEG);
    for (let i = 2; i < N - 1; i++) v.link(this.nodes[i - 2], this.nodes[i], 0.05, SEG * 1.95);
    v.collide = (q) => this.collideNode(q);

    const tex = canvasTexture(64, 512, (c, w, h) => {
      // 아래 = 어깨, 위 = 손목. 파자마 줄무늬 → 소매 끝 → 피부
      c.fillStyle = '#f3c6a5'; c.fillRect(0, 0, w, h);
      const sleeve = h * 0.58;
      for (let y = 0; y < sleeve; y += 24) { c.fillStyle = (y / 24) % 2 ? '#8fb6ea' : '#e9f1ff'; c.fillRect(0, h - y - 24, w, 24); }
      c.fillStyle = '#5f86c8'; c.fillRect(0, h - sleeve - 18, w, 18);
    });
    tex.wrapT = THREE.ClampToEdgeWrapping;
    this.armTube = new DynamicTube(64, 14, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 }));
    this.armTube.castShadow = true;
    this.armTube.receiveShadow = true;
    this.armTube.uvScale = 1 / (SEG * (N - 2));
    this.scene.add(this.armTube);
    this.armPts = makePointBuffer(64);
    this.hand = makePointingHand();
    this.hand.scale.setScalar(0.85);
    this.hand.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.scene.add(this.hand);
  }

  collideNode(q) {
    const r = q.r, p = q.p;
    if (p.y < r) { p.y = r; q.prev.x = p.x; q.prev.z = p.z; }
    // 침대
    if (p.x < 0.08 && p.y < 0.5 + r) { p.y = 0.5 + r; q.prev.x += (p.x - q.prev.x) * 0.4; q.prev.z += (p.z - q.prev.z) * 0.4; }
    if (p.x > 0.63 - r) p.x = 0.63 - r;
    // 협탁 (구 vs 상자)
    const cx = clamp(p.x, TABLE.x0, TABLE.x1), cy = clamp(p.y, 0, TOP), cz = clamp(p.z, TABLE.z0, TABLE.z1);
    let dx = p.x - cx, dy = p.y - cy, dz = p.z - cz;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < r * r) {
      if (d2 < 1e-10) { p.y = TOP + r; }
      else {
        const d = Math.sqrt(d2), k = (r - d) / d;
        p.x += dx * k; p.y += dy * k; p.z += dz * k;
        if (dy > 0.5 * d) { q.prev.x += (p.x - q.prev.x) * 0.25; q.prev.z += (p.z - q.prev.z) * 0.25; }
      }
    }
    // 스탠드
    this.pushCylinder(q, LAMP.x, LAMP.z, LAMP.r, LAMP.top);
    // 물컵
    const g = this.glassState;
    if (!g.down) {
      const hit = this.pushCylinder(q, g.x, g.z, 0.034, TOP + 0.1);
      if (hit) {
        const v = q.velocity(this.h, _a);
        const sp = Math.hypot(v.x, v.z);
        if (sp > 0.35 && this.playing) this.knockGlass(v);
      }
    }
    // 폰
    if (!this.phone.fall) this.collidePhone(q);
  }

  pushCylinder(q, x, z, rad, top) {
    const p = q.p;
    if (p.y > top + q.r || p.y < TOP - 0.05) return false;
    const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), m = rad + q.r;
    if (d >= m) return false;
    if (p.y > top) { p.y = top + q.r; return false; }
    const k = (m - d) / Math.max(d, 1e-6);
    p.x += dx * k; p.z += dz * k;
    return true;
  }

  collidePhone(q) {
    const ph = this.phone, p = q.p, r = q.r;
    const top = TOP + PH.h;
    if (p.y - r > top) return;
    const ca = Math.cos(ph.a), sa = Math.sin(ph.a);
    const dx = p.x - ph.x, dz = p.z - ph.z;
    const lx = dx * ca - dz * sa, lz = dx * sa + dz * ca;
    const ex = PH.hw + r - Math.abs(lx), ez = PH.hl + r - Math.abs(lz);
    if (ex <= 0 || ez <= 0) return;
    const ey = top + r - p.y;
    const h = this.h;
    const isTip = q === this.nodes[N - 1];
    if (ey < Math.min(ex, ez) + 0.004 || (isTip && Math.abs(lx) < PH.hw && Math.abs(lz) < PH.hl)) {
      p.y = top + r;
      // 마찰: 손가락이 폰을 끌고 간다
      const vx = (p.x - q.prev.x) / h, vz = (p.z - q.prev.z) / h;
      const cf = isTip && this.pressing ? 22 : 5;
      const k = 1 - Math.exp(-cf * h);
      ph.vx += (vx - ph.vx) * k * 0.6; ph.vz += (vz - ph.vz) * k * 0.6;
      q.prev.x += (p.x - q.prev.x) * k * 0.6; q.prev.z += (p.z - q.prev.z) * k * 0.6;
      if (isTip) { this.tipOnPhone = true; this.tipLocal.set(lx, lz); }
    } else {
      // 옆구리를 밀었다 → 폰이 밀려남
      let nx, nz, pen;
      if (ex < ez) { pen = ex; nx = Math.sign(lx) * ca; nz = -Math.sign(lx) * sa; }
      else { pen = ez; nx = Math.sign(lz) * sa; nz = Math.sign(lz) * ca; }
      p.x += nx * pen * 0.5; p.z += nz * pen * 0.5;
      ph.x -= nx * pen * 0.5; ph.z -= nz * pen * 0.5;
      ph.vx -= (nx * pen * 0.5 / h) * 0.35; ph.vz -= (nz * pen * 0.5 / h) * 0.35;
      // 회전 (접촉점이 중심에서 벗어난 만큼)
      const torque = (dx * -nz - dz * -nx);
      ph.w += torque * pen * 900;
      this.bumped = Math.max(this.bumped || 0, pen);
    }
  }

  knockGlass(v) {
    const g = this.glassState;
    g.down = true;
    g.dir.set(v.x, 0, v.z).normalize();
    this.glassDown = true;
    this.audio.play('clink');
    this.after(0.2, () => this.audio.play('splat'));
    this.pop(this.glass.position.clone().add(new THREE.Vector3(0, 0.15, 0)), '앗 물컵!', { color: '#7fd0ff', size: 28 });
    this.say('아… 물 쏟았다. 일단 알람부터…', 2.2);
  }

  // ───────────────────────── 진행 ─────────────────────────
  snooze() {
    this.snoozes++;
    this.audio.play('tap');
    this.ui.meter('snooze', `${this.snoozes} / ${this.maxSnooze}`, { warn: this.snoozes >= this.maxSnooze });
    if (this.snoozes > this.maxSnooze) {
      this.ringing = false;
      this.minute += 5;
      this.ui.header(`07:${String(this.minute).padStart(2, '0')}`, '알람 끄기');
      this.drawScreen();
      this.fail('스누즈를 네 번이나 눌렀다.<br>지금은 07:20… 지각 확정.', { icon: '🛌', comment: '"다시 알림" 버튼은 언제나 "해제"보다 크고 가깝습니다. 그게 함정이에요.' });
      return;
    }
    this.ringing = false;
    this.snoozeT = 5;
    this.minute += 5;
    this.ui.header(`07:${String(this.minute).padStart(2, '0')}`, '알람 끄기');
    this.pop(this.phoneObj.position.clone().add(new THREE.Vector3(0, 0.06, 0)), '다시 알림 😴', { color: '#ffb648', size: 30 });
    this.say(choice(['…5분만 더 자자', '스누즈 눌렀다… 망했다', '어? 이게 아닌데']), 2.2);
    this.drawScreen();
  }

  stopAlarm() {
    this.won = true;
    this.ringing = false;
    this.drawScreen();
    this.audio.play('ding');
    this.pop(this.phoneObj.position.clone().add(new THREE.Vector3(0, 0.07, 0)), '해제!', { color: '#3bb273', size: 40, cls: 'big' });
    this.say('…일어났다. 대단해, 나.', 2);
    const t = this.time, s = this.snoozes;
    const stars = s === 0 && t <= 15 ? 3 : s <= 1 && t <= 35 ? 2 : 1;
    const comment = s >= 2 ? '"다시 알림"은 왜 항상 "해제"보다 클까요? 스마트폰 회사의 음모입니다.'
      : this.glassDown ? '알람은 껐지만 협탁이 물바다입니다.'
        : t < 8 ? '오, 아침형 인간이시군요. 수상합니다.' : '엄지 하나면 1초에 끝날 일이었습니다.';
    this.after(0.7, () => this.win({
      stars, comment,
      title: '알람 해제 성공!',
      stats: [`스누즈 ${s}회`, `졸다 잠듦 ${this.sleeps}번`, `번쩍 ${this.wakes}번`, `폰 이동 ${Math.round(this.phoneTravel * 100)}cm`, this.glassDown ? '물컵 쏟음' : '물컵 무사'],
    }));
  }

  update(dt) {
    const steps = 4, h = this.h = dt / steps;
    const inp = this.input, live = this.playing && !this.over;

    // 졸음
    if (live) {
      const rate = this.ringing ? 0.028 : 0.13;
      this.drowse = clamp(this.drowse + rate * dt, 0, 1.05);
      if (inp.pressed('wake')) {
        this.drowse = Math.max(0, this.drowse - (this.asleep ? 0.3 : 0.5));
        this.wakes++;
        this.audio.play('wake');
        this.ui.pop('번쩍!', innerWidth * rand(0.35, 0.65), innerHeight * rand(0.25, 0.4), { color: '#ffe17a', size: 46, cls: 'big' });
        for (let i = 3; i < N; i++) this.nodes[i].setVelocity(_v.set(rand(-1, 1), rand(0.2, 1), rand(-1, 1)).multiplyScalar(0.9 * (i / N)), h);
        this.shake(0.25);
      }
      if (!this.asleep && this.drowse >= 1) {
        this.asleep = true; this.sleeps++;
        this.audio.play('snore');
        this.say('쿨… 쿨…', 1.6);
      }
      if (this.asleep && this.drowse < 0.75) { this.asleep = false; this.audio.play('boing'); this.say(choice(['헉! 잠들었었다', '어디까지 했더라', '깜짝이야']), 1.6); }
      if (this.asleep && this.ringing && this.ringT % 3 < dt) this.drowse -= 0.12; // 시끄러워서 조금씩 깸
      if (this.asleep && Math.random() < dt * 0.6) this.audio.play('snore', { vol: 0.6 });
    }
    const lid = this.won ? 0 : smoothstep(0.5, 1.0, this.drowse);
    this.ui.lids(lid, smoothstep(0.6, 1.0, this.drowse) * 4);
    this.ui.meter('drowse', this.drowse, { warn: this.drowse > 0.75 });

    // 조준 → 팔 목표
    this.pressing = live && inp.down('press') && !this.asleep;
    aimOnPlane(this.camera, inp.aim, UP, _t.set(0, TOP + PH.h, 0), _v);
    _v.x = clamp(_v.x, -0.2, 0.6); _v.z = clamp(_v.z, -0.42, 0.42);
    _w.subVectors(_v, SHOULDER); _w.y = 0;
    if (_w.length() > 1.0) _w.setLength(1.0);
    const ty = this.pressing ? TOP + PH.h - 0.006 : TOP + 0.075 + Math.sin(this.clock * 2.1) * 0.01;
    const sleepy = 1 - smoothstep(0.55, 1.0, this.drowse) * 0.8;
    // 졸리면 손이 둥둥 헤맨다
    const wander = (1 - sleepy) * 0.06 + 0.012;
    _v.set(SHOULDER.x + _w.x + this.noise.fbm(this.clock * 0.7) * wander, ty, SHOULDER.z + _w.z + this.noise.fbm(this.clock * 0.6 + 40) * wander);
    if (live || !this.playing) this.target.lerp(_v, 1 - Math.exp(-9 * dt));

    // 폰 진동
    const ph = this.phone;
    if (this.ringing && !this.won) {
      this.ringT += dt;
      const beat = this.ringT % 1.1;
      this.buzzing = beat < 0.35 || (beat > 0.5 && beat < 0.85);
      const pat = this.ringT % 0.8;
      if (pat < dt && this.playing) for (let i = 0; i < 4; i++) this.after(i * 0.12, () => this.ringing && !this.over && this.audio.tone({ type: 'square', f: 2050, dur: 0.07, vol: 0.05 + this.snoozes * 0.03, filter: { type: 'lowpass', f: 4500 } }));
    } else {
      this.buzzing = false;
      if (!this.won && live) {
        this.snoozeT -= dt;
        if (Math.ceil(this.snoozeT) !== Math.ceil(this.snoozeT + dt)) this.drawScreen();
        if (this.snoozeT <= 0) {
          this.ringing = true; this.ringT = 0;
          this.driftDir = Math.random() < 0.25 ? Math.PI + rand(-0.5, 0.5) : rand(-1.2, 1.2);
          this.stopScale = Math.max(0.62, this.stopScale * 0.88);
          this.placeStopButton();
          this.drawScreen();
          this.drowse = Math.max(0.45, this.drowse - 0.35);
          if (this.asleep) { this.asleep = false; this.drowse = 0.6; }
          this.say(choice(['으악 또 울린다!', '해제 버튼 어디 갔어?!', '왜 자리를 바꾸는데!']), 2);
          this.shake(0.3);
        }
      }
    }
    this.buzzLoop.set(this.buzzing && this.playing ? 0.1 + this.snoozes * 0.04 : 0);

    // 물리
    const sup = this.asleep ? 0.05 : 0.9 * sleepy + 0.1;
    const drive = this.asleep ? 0.0 : live || !this.playing ? sleepy : 0.3;
    const tip = this.nodes[N - 1], wrist = this.nodes[N - 2];
    const ox = ph.x, oz = ph.z;
    this.tipLocal = this.tipLocal || new THREE.Vector2();
    let touched = false;
    for (let s = 0; s < steps; s++) {
      this.tipOnPhone = false;
      // 근육: 중력 일부를 버티고, 손끝·손목을 목표로 당긴다
      for (let i = 1; i < N; i++) { const k = i / (N - 1); this.nodes[i].f.set(0, 5.5 * sup * (0.25 + 0.75 * k * k), 0); }
      if (drive > 0) {
        tip.velocity(h, _a);
        _v.subVectors(this.target, tip.p).multiplyScalar(95 * drive).addScaledVector(_a, -6.5);
        if (_v.length() > 34) _v.setLength(34);
        tip.f.add(_v);
        _w.copy(this.target); _w.y += 0.07; _w.x -= 0.03;
        wrist.velocity(h, _a);
        _v.subVectors(_w, wrist.p).multiplyScalar(55 * drive).addScaledVector(_a, -5);
        if (_v.length() > 20) _v.setLength(20);
        wrist.f.add(_v);
      }
      this.verlet.step(h);
      this.stepPhone(h);
      if (this.tipOnPhone) touched = true;
    }
    if (ph.fall) { /* 떨어지는 중 */ } else this.phoneTravel += Math.hypot(ph.x - ox, ph.z - oz);

    // 화면 터치 판정
    if (!this.pressing) this.tapArmed = true;
    if (live && this.pressing && touched && this.tapArmed && this.ringing && !this.won) {
      this.tapArmed = false;
      this.handleTap();
    } else if (live && this.pressing && touched && this.tapArmed && !this.ringing) {
      this.tapArmed = false; this.audio.play('tap', { vol: 0.5 });
    }
    if (live && this.pressing && !touched && this.tapArmed && tip.p.y < TOP + tip.r + 0.004) {
      this.tapArmed = false; this.audio.play('jolt', { vol: 0.4 }); // 협탁을 콕
    }
    if (this.bumped > 0.004 && live) { this.audio.play('jolt', { vol: 0.5 }); if (Math.random() < 0.5) this.pop(this.phoneObj.position, choice(['툭', '드륵', '밀렸다!']), { size: 24 }); }
    this.bumped = 0;

    this.render(dt);
  }

  handleTap() {
    const u = this.tipLocal.x / (PH.hw * 2 * 0.9) + 0.5;
    const v = 0.5 - this.tipLocal.y / (PH.hl * 2 * 0.92);
    const X = u * 256, Y = (1 - v) * 512;
    const inR = (b, pad = 4) => X > b.x - pad && X < b.x + b.w + pad && Y > b.y - pad && Y < b.y + b.h + pad;
    if (inR(this.stopBtn, 6)) this.stopAlarm();
    else if (inR(this.snoozeBtn, 0)) this.snooze();
    else { this.audio.play('tap', { vol: 0.5 }); this.pop(this.phoneObj.position.clone().add(new THREE.Vector3(0, 0.05, 0)), choice(['빗나감', '거기 아냐', '톡?']), { size: 22 }); }
  }

  stepPhone(h) {
    const ph = this.phone;
    if (ph.fall) {
      ph.fvy -= 9.8 * h; ph.fy += ph.fvy * h; ph.x += ph.vx * h; ph.z += ph.vz * h; ph.frx += ph.w * h * 3;
      const floorY = ph.gap ? 0.25 : 0.0;
      if (ph.fy < floorY) { ph.fy = floorY; if (Math.abs(ph.fvy) > 0.5) { this.audio.play('thud', { vol: 0.5 }); this.shake(0.3); } ph.fvy *= -0.25; ph.vx *= 0.5; ph.vz *= 0.5; ph.w *= 0.5; }
      return;
    }
    if (this.buzzing && this.playing) {
      const amp = 1.3 + this.snoozes * 0.5;
      const bias = 0.035 + this.snoozes * 0.02;
      ph.vx += (rand(-1, 1) * amp + Math.cos(this.driftDir) * bias) * h;
      ph.vz += (rand(-1, 1) * amp + Math.sin(this.driftDir) * bias) * h;
      ph.w += rand(-1, 1) * amp * h * 18;
    }
    ph.x += ph.vx * h; ph.z += ph.vz * h; ph.a += ph.w * h;
    const fr = Math.exp(-5 * h);
    ph.vx *= fr; ph.vz *= fr; ph.w *= Math.exp(-7 * h);
    // 스탠드·물컵에 막힘
    const blockers = [[LAMP.x, LAMP.z, LAMP.r + 0.04]];
    if (!this.glassState.down) blockers.push([this.glassState.x, this.glassState.z, 0.075]);
    for (const [cx, cz, cr] of blockers) {
      const dx = ph.x - cx, dz = ph.z - cz, d = Math.hypot(dx, dz);
      if (d < cr) { ph.x = cx + (dx / d) * cr; ph.z = cz + (dz / d) * cr; ph.vx *= 0.3; ph.vz *= 0.3; }
    }
    // 가장자리 → 추락
    const m = 0.008;
    if (ph.x < TABLE.x0 - m || ph.x > TABLE.x1 + m || ph.z < TABLE.z0 - m || ph.z > TABLE.z1 + m) {
      ph.fall = true; ph.fy = TOP; ph.fvy = 0;
      ph.gap = ph.x < TABLE.x0;
      if (ph.gap) { ph.vx = -0.05; }
      ph.w = rand(-4, 4);
      if (this.playing && !this.over) {
        this.audio.play('whoosh');
        this.after(0.35, () => this.audio.play('thud'));
        this.pop(this.phoneObj.position.clone().add(new THREE.Vector3(0, 0.1, 0)), '안 돼애애!', { color: '#ff7a59', size: 38, cls: 'big' });
        this.game.slowmo(0.35, 0.8);
        const reason = ph.gap ? '폰이 침대와 협탁 사이 틈으로 빨려 들어갔다.' : '폰이 협탁에서 떨어졌다.';
        this.fail(reason + '<br>알람은 바닥에서 계속 울린다…', { icon: '📱💨', comment: ph.gap ? '침대 틈새는 우주의 블랙홀입니다. 리모컨도 거기 있어요.' : '진동 알람의 진짜 목표는 협탁 탈출입니다.' });
      }
    }
  }

  // ───────────────────────── 그리기 ─────────────────────────
  render(dt) {
    const ph = this.phone, o = this.phoneObj;
    if (ph.fall) {
      o.position.set(ph.x, ph.fy, ph.z);
      o.rotation.set(ph.frx, ph.a, ph.frx * 0.6);
    } else {
      const j = this.buzzing && this.playing ? 0.0015 : 0;
      o.position.set(ph.x + rand(-j, j), TOP, ph.z + rand(-j, j));
      o.rotation.set(0, ph.a + rand(-j, j) * 8, 0);
    }
    this.phoneLight.position.set(ph.x, (ph.fall ? ph.fy : TOP) + 0.08, ph.z);
    this.phoneLight.intensity = this.won ? 0.3 : this.ringing ? 0.22 + Math.sin(this.clock * 12) * 0.08 : 0.04;
    this.phoneLight.color.set(this.won ? 0xffc080 : 0x9fb4ff);

    // 진동 물결
    this.waveT -= dt;
    if (this.buzzing && this.playing && this.waveT <= 0 && !ph.fall) {
      this.waveT = 0.28;
      const w = this.waves.find((x) => x.userData.t >= 1);
      if (w) { w.userData.t = 0; }
    }
    for (const w of this.waves) {
      w.userData.t = Math.min(1, w.userData.t + dt * 1.6);
      const t = w.userData.t;
      w.position.set(ph.x, TOP + 0.004, ph.z);
      w.scale.setScalar(0.08 + t * 0.09);
      w.material.opacity = t >= 1 ? 0 : (1 - t) * 0.45;
    }

    // 팔
    const n = smoothPoints(this.nodes.map((q) => q.p), N - 1, 4, this.armPts);
    this.armTube.update(this.armPts, n, (i, t) => 0.042 - t * 0.012 + (i === 0 ? -0.004 : 0));
    const tip = this.nodes[N - 1].p, wrist = this.nodes[N - 2].p;
    _w.subVectors(wrist, tip).normalize();
    _v.set(0, -1, 0).addScaledVector(_w, _w.y).normalize();
    _a.crossVectors(_w, _v);
    this.hand.matrix.makeBasis(_a, _w, _v);
    this.hand.quaternion.setFromRotationMatrix(this.hand.matrix);
    this.hand.position.copy(tip).addScaledVector(_w, -0.004);

    // 물컵 쓰러짐
    const g = this.glassState;
    if (g.down && g.fall < 1) {
      g.fall = Math.min(1, g.fall + dt * 4);
      const ax = _a.set(g.dir.z, 0, -g.dir.x).normalize();
      this.glass.quaternion.setFromAxisAngle(ax, g.fall * Math.PI / 2);
      this.puddle.visible = true;
      this.puddle.position.set(g.x + g.dir.x * 0.08, TOP + 0.001, g.z + g.dir.z * 0.08);
    }
    if (g.down) this.puddle.scale.setScalar(Math.min(0.12, this.puddle.scale.x + dt * 0.1));

    // 햇빛: 이기면 환해진다
    const bright = this.won ? 1 : 0;
    this.sunGlow = damp(this.sunGlow || 0, bright, 2, dt);
    this.sun.intensity = 9 + this.sunGlow * 14;
    this.hemi.intensity = 0.55 + this.sunGlow * 0.5;
    this.dust.rotation.y = this.clock * 0.03;
    this.dust.position.y = Math.sin(this.clock * 0.4) * 0.02;

    // 숨쉬는 카메라
    const br = Math.sin(this.clock * 1.4) * 0.004;
    this.camera.position.copy(this.camPos).add(_v.set(0, br, 0));
    const tilt = smoothstep(0.7, 1.0, this.drowse) * 0.05;
    this.camera.quaternion.copy(this.camBase);
    this.camera.rotateZ(tilt * Math.sin(this.clock * 0.5));
    this.camera.rotateX(-tilt);
  }
}
