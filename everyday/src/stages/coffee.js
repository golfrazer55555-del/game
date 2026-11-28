// 07:20 커피 따르기 — 덜덜 떨리는 손, 꿀렁이는 포트, 그리고 머그를 밀어내는 고양이
import * as THREE from 'three';
import { Stage } from '../engine/stage.js';
import { DynamicTube, makePointBuffer } from '../engine/tube.js';
import { M, mesh, rbox, makeMug, makeGripHand, placeBetween, SKIN } from '../engine/props.js';
import { canvasTexture, clamp, rand, choice, aimOnPlane, Spring, Noise1, deg, smoothstep, damp, lerp } from '../engine/util.js';

const TOP = 0.9;                 // 조리대 높이
const EDGE = 0.55;               // 조리대 오른쪽 끝
const MUG = { rOut: 0.046, rIn: 0.04, h: 0.095, bottom: 0.008 };
const MUG_CAP = 0.42;            // 머그 용량 (포트 단위)
const POT_PIVOT = new THREE.Vector3(0, 0.1, 0);      // 포트 로컬: 쥐고 돌리는 점
const SPOUT = new THREE.Vector3(-0.071, 0.157, 0);   // 포트 로컬: 주둥이
const SPOUT_DIR = new THREE.Vector3(-1, 0.22, 0).normalize();
const MAXP = 520;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3();
const _Y = new THREE.Vector3(0, 1, 0), _Z = new THREE.Vector3(0, 0, 1);

export class CoffeeStage extends Stage {
  static meta = {
    id: 'coffee', clock: '07:20', icon: '☕', title: '커피 따르기', sub: '고양이는 중력을 사랑한다',
    quote: '"커피만 따르면 정신이 들 거야. 근데 손이 왜 이렇게 떨리지…"',
    goal: '머그를 <b>70~100%</b> 채우고 포트를 세우세요. 넘치거나, 너무 흘리거나, 고양이가 머그를 떨어뜨리면 끝.',
    controls: [
      { mouse: '마우스 이동', touch: '왼쪽 화면 끌기', desc: '커피포트 움직이기' },
      { mouse: '<kbd>클릭</kbd> 누르고 있기', touch: '<kbd>기울이기</kbd>', desc: '포트 기울이기 (떼면 세움)' },
      { mouse: '<kbd>Space</kbd>', touch: '<kbd>쉿!</kbd>', desc: '고양이 혼내기 (손이 휘청)' },
    ],
    actions: [
      { id: 'tilt', label: '기울이기', mouse: 0, keys: ['KeyJ', 'Enter'] },
      { id: 'hiss', label: '쉿!', keys: ['Space'], mouse: 2, cls: 'alt' },
    ],
    normal: 5,
    aimStart: [0.15, 0.25],
  };

  build() {
    this.baseFov = 40;
    const cam = this.camera;
    cam.position.set(0.12, 1.26, 0.8);
    cam.lookAt(0.12, 1.0, 0);
    this.camBase = cam.quaternion.clone();
    this.scene.background = new THREE.Color(0xf6e6d0);
    this.scene.environmentIntensity = 0.45;
    this.audio.ambience('kitchen');

    this.buildKitchen();
    this.buildMug();
    this.buildPot();
    this.buildCat();
    this.buildFluid();

    this.potV = 0.78;
    this.mugV = 0;
    this.spill = 0;
    this.flow = 0;
    this.noFlowT = 0;
    this.tiltTarget = 0;
    this.tilt = new Spring(0, 2.0, 0.42);
    this.slosh = 0; this.sloshV = 0;
    this.prevTiltV = 0;
    this.potPos = new THREE.Vector3(0.16, 1.22, 0);
    this.potVel = new THREE.Vector3();
    this.prevPotVel = new THREE.Vector3();
    this.aimT = new THREE.Vector3().copy(this.potPos);
    this.noise = new Noise1(rand(0, 900)); this.noise2 = new Noise1(rand(0, 900));
    this.emitAcc = 0;
    this.hissCD = 0; this.hisses = 0;
    this.lidOff = false; this.overTilt = 0;
    this.catWet = 0; this.pushes = 0;
    this.glugT = 0;
    this.pourLoop = this.loop('pour');
    this.ui.setMeters([
      { id: 'fill', label: '☕ 머그 채움 (70~100%)', band: [0.7, 1.0], color: '#7a4a2a' },
      { id: 'pot', label: '🫖 포트에 남은 커피', color: '#b07a4f' },
      { id: 'spill', label: '💦 흘린 양', color: '#e5484d' },
    ]);
    this.onInputMode();
  }

  onInputMode() {
    this.ui.hint(this.input.isTouch
      ? '왼쪽을 끌어서 포트 · <kbd>기울이기</kbd> 누르는 동안 기울어짐 · <kbd>쉿!</kbd> 고양이'
      : '마우스: 포트 · <kbd>클릭 유지</kbd> 기울이기 · <kbd>Space</kbd> 쉿!');
  }

  begin() {
    super.begin();
    this.input.showReticle(true);
    this.say('커피… 커피가 필요해…', 2);
    this.catT = -0.6;
  }

  // ───────────────────────── 부엌 ─────────────────────────
  buildKitchen() {
    const s = this.scene;
    const marble = canvasTexture(512, 256, (c, w, h) => {
      c.fillStyle = '#f4f1ec'; c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(150,140,130,.35)'; c.lineWidth = 1.5;
      for (let i = 0; i < 14; i++) { c.beginPath(); let x = Math.random() * w, y = Math.random() * h; c.moveTo(x, y); for (let k = 0; k < 8; k++) { x += rand(-20, 60); y += rand(-25, 25); c.lineTo(x, y); } c.stroke(); }
    });
    const top = mesh(rbox(2.2, 0.04, 0.68, 0.01), new THREE.MeshStandardMaterial({ map: marble, roughness: 0.25 }));
    top.position.set(EDGE - 1.1, TOP - 0.02, -0.03); s.add(top);
    const cab = mesh(rbox(2.16, TOP - 0.04, 0.6, 0.01), M(0x6f9a8d, { rough: 0.6 }));
    cab.position.set(EDGE - 1.1 - 0.01, (TOP - 0.04) / 2, -0.06); s.add(cab);
    for (let i = 0; i < 4; i++) {
      const door = mesh(rbox(0.5, 0.7, 0.02, 0.01), M(0x7fae9f, { rough: 0.55 }));
      door.position.set(EDGE - 0.28 - i * 0.54, 0.43, 0.245); s.add(door);
      const hd = mesh(rbox(0.12, 0.016, 0.02, 0.006), M(0xd9c7a0, { metal: 0.8, rough: 0.3 }));
      hd.position.set(EDGE - 0.28 - i * 0.54, 0.72, 0.265); s.add(hd);
    }
    // 바닥
    const floorTex = canvasTexture(256, 256, (c, w, h) => {
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { c.fillStyle = (x + y) % 2 ? '#e9dccb' : '#d8c6b0'; c.fillRect(x * 64, y * 64, 64, 64); }
    }, { repeat: [8, 8] });
    const floor = mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.5 }), { cast: false });
    floor.rotation.x = -Math.PI / 2; s.add(floor);
    // 타일 벽
    const tile = canvasTexture(256, 256, (c, w, h) => {
      c.fillStyle = '#cfc6ba'; c.fillRect(0, 0, w, h);
      for (let y = 0; y < 8; y++) for (let x = -1; x < 4; x++) {
        c.fillStyle = `hsl(${185 + rand(-4, 4)}, 35%, ${86 + rand(-3, 3)}%)`;
        c.fillRect(x * 64 + (y % 2) * 32 + 2, y * 32 + 2, 60, 28);
      }
    }, { repeat: [6, 3] });
    const wall = mesh(new THREE.PlaneGeometry(4, 1.6), new THREE.MeshStandardMaterial({ map: tile, roughness: 0.3 }), { cast: false });
    wall.position.set(-0.3, TOP + 0.8, -0.37); s.add(wall);
    const wall2 = mesh(new THREE.PlaneGeometry(6, 3), M(0xf1e4d2, { rough: 0.9 }), { cast: false });
    wall2.position.set(0, 1.5, -0.38); wall2.position.z = -0.39; s.add(wall2);
    // 창문
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.5), new THREE.MeshBasicMaterial({ color: 0xcfeaff }));
    win.position.set(-0.75, 1.42, -0.365); s.add(win);
    const wf = mesh(rbox(0.76, 0.56, 0.03, 0.01), M(0xffffff));
    wf.position.set(-0.75, 1.42, -0.38); s.add(wf);
    const mull = mesh(rbox(0.02, 0.5, 0.02, 0.005), M(0xffffff)); mull.position.set(-0.75, 1.42, -0.36); s.add(mull);
    // 커피 머신
    const cm = new THREE.Group();
    const base = mesh(rbox(0.26, 0.04, 0.26, 0.01), M(0x2b2d33, { rough: 0.4 })); base.position.y = 0.02; cm.add(base);
    const back = mesh(rbox(0.26, 0.38, 0.1, 0.02), M(0x2b2d33, { rough: 0.4 })); back.position.set(0, 0.19, -0.08); cm.add(back);
    const head = mesh(rbox(0.26, 0.08, 0.24, 0.02), M(0x2b2d33, { rough: 0.4 })); head.position.set(0, 0.36, 0.0); cm.add(head);
    const led = new THREE.Mesh(new THREE.CircleGeometry(0.008, 12), new THREE.MeshBasicMaterial({ color: 0xff5040 })); led.position.set(0.08, 0.36, 0.121); cm.add(led);
    const plate = mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.008, 24), M(0x555555, { metal: 0.8, rough: 0.3 })); plate.position.y = 0.044; cm.add(plate);
    cm.position.set(-0.62, TOP, -0.12); s.add(cm);
    // 화분
    const pot = mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.1, 20), M(0xd9825b)); pot.position.set(-0.95, TOP + 0.05, -0.15); s.add(pot);
    for (let i = 0; i < 7; i++) {
      const lf = mesh(new THREE.SphereGeometry(1, 10, 6), M(0x5b9b5a, { rough: 0.7 }));
      lf.scale.set(0.02, 0.07, 0.035); const a = (i / 7) * Math.PI * 2;
      lf.position.set(-0.95 + Math.cos(a) * 0.03, TOP + 0.16, -0.15 + Math.sin(a) * 0.03); lf.rotation.set(Math.sin(a) * 0.5, a, Math.cos(a) * 0.5); s.add(lf);
    }
    // 빛
    const sun = new THREE.DirectionalLight(0xffe6c4, 2.6);
    sun.position.set(-1.2, 2.6, 1.4); sun.target.position.set(0.1, TOP, 0);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera; sc.left = -1; sc.right = 1; sc.top = 1; sc.bottom = -1; sc.near = 0.5; sc.far = 6;
    sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.01;
    s.add(sun, sun.target);
    s.add(new THREE.HemisphereLight(0xfff4e6, 0x8a6f5a, 1.0));
  }

  buildMug() {
    this.mug = makeMug('월요일 싫어');
    this.mug.rotation.y = -0.5;
    this.mug.userData.label.rotation.y = 0.5;
    this.scene.add(this.mug);
    this.mugX = 0.0; this.mugVx = 0; this.mugFall = null;
    const coffee = new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.15 });
    const crema = new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.25 });
    this.mugLiquid = mesh(new THREE.CylinderGeometry(MUG.rIn - 0.001, MUG.rIn - 0.002, 1, 28), [coffee, crema, coffee], { cast: false });
    this.mugLiquid.visible = false;
    this.mug.add(this.mugLiquid);
  }

  buildPot() {
    const g = this.pot = new THREE.Group();
    const glass = new THREE.MeshStandardMaterial({ color: 0xeaf6ff, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6 });
    const prof = [[0, 0], [0.06, 0], [0.067, 0.006], [0.069, 0.05], [0.065, 0.1], [0.057, 0.136], [0.055, 0.155], [0.058, 0.16]].map(([x, y]) => new THREE.Vector2(x, y));
    const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 40), glass);
    body.renderOrder = 2;
    g.add(body);
    // 주둥이
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.03, 16, 1, true, 0, Math.PI), glass);
    sp.rotation.set(0, 0, Math.PI / 2 + 0.3); sp.position.set(-0.062, 0.153, 0); sp.renderOrder = 2;
    g.add(sp);
    // 뚜껑 + 손잡이
    const dark = M(0x1f1f24, { rough: 0.35 });
    const lid = this.lid = mesh(new THREE.CylinderGeometry(0.05, 0.056, 0.022, 28), dark);
    lid.position.set(0.006, 0.168, 0);
    const knob = mesh(new THREE.SphereGeometry(0.016, 14, 10), dark); knob.position.y = 0.016; lid.add(knob);
    g.add(lid);
    const collar = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 28, 1, true), dark); collar.position.y = 0.145; g.add(collar);
    const handle = mesh(new THREE.TorusGeometry(0.048, 0.011, 10, 24, Math.PI * 1.05), dark);
    handle.position.set(0.062, 0.09, 0); handle.rotation.z = -Math.PI / 2 - 0.02; g.add(handle);
    // 안의 커피 (수평 절단면이 수면이 된다)
    const lprof = [[0, 0.004], [0.057, 0.004], [0.063, 0.01], [0.065, 0.05], [0.061, 0.1], [0.053, 0.135], [0.051, 0.152], [0, 0.152]].map(([x, y]) => new THREE.Vector2(x, y));
    this.clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1);
    const lm = new THREE.MeshStandardMaterial({ color: 0x2a170c, roughness: 0.12, side: THREE.DoubleSide, clippingPlanes: [this.clip] });
    lm.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif (!gl_FrontFacing) gl_FragColor.rgb = vec3(0.16, 0.085, 0.04);');
    };
    this.potLiquid = new THREE.Mesh(new THREE.LatheGeometry(lprof, 36), lm);
    this.potLiquid.renderOrder = 1;
    g.add(this.potLiquid);
    // 손 + 팔
    this.hand = makeGripHand();
    this.hand.position.set(0.112, 0.09, 0.0);
    this.hand.rotation.set(0, Math.PI / 2, Math.PI / 2);
    this.hand.scale.setScalar(0.9);
    g.add(this.hand);
    this.arm = mesh(new THREE.CylinderGeometry(1, 0.85, 1, 16), M(0xe9e4f5, { rough: 0.9 }));
    this.scene.add(this.arm);
    this.scene.add(g);
    g.traverse((o) => { if (o.isMesh && o.material !== glass) o.castShadow = true; });
  }

  // ───────────────────────── 고양이 ─────────────────────────
  buildCat() {
    const c = this.cat = new THREE.Group();
    const furTex = canvasTexture(256, 128, (g, w, h) => {
      g.fillStyle = '#f2a04a'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#d97b26';
      for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(i * 30 + 10, h / 2, 7, h * 0.55, 0, 0, 7); g.fill(); }
    });
    const fur = new THREE.MeshStandardMaterial({ map: furTex, roughness: 0.85 });
    const white = M(0xfff8ee, { rough: 0.9 });
    const pink = M(0xff9db0, { rough: 0.6 });
    const black = M(0x111111, { rough: 0.2 });
    const body = mesh(new THREE.SphereGeometry(1, 24, 16), fur); body.scale.set(0.072, 0.085, 0.066); body.position.set(-0.012, 0.078, 0); body.rotation.z = -0.25; c.add(body);
    const chest = mesh(new THREE.SphereGeometry(1, 16, 12), white); chest.scale.set(0.04, 0.06, 0.048); chest.position.set(0.032, 0.085, 0); c.add(chest);
    for (const z of [-0.04, 0.04]) { const hb = mesh(new THREE.SphereGeometry(1, 16, 12), fur); hb.scale.set(0.05, 0.04, 0.03); hb.position.set(-0.035, 0.035, z); c.add(hb); }
    // 머리
    const head = this.catHead = new THREE.Group();
    head.position.set(0.03, 0.172, 0);
    const skull = mesh(new THREE.SphereGeometry(0.056, 24, 18), fur); skull.scale.set(1, 0.9, 1.05); head.add(skull);
    this.ears = [];
    for (const z of [-1, 1]) {
      const ear = new THREE.Group();
      const e = mesh(new THREE.ConeGeometry(0.022, 0.042, 12), fur); ear.add(e);
      const ei = mesh(new THREE.ConeGeometry(0.013, 0.028, 10), pink); ei.position.set(0.006, -0.003, 0); ear.add(ei);
      ear.position.set(-0.004, 0.044, z * 0.03); ear.rotation.x = -z * 0.35;
      head.add(ear); this.ears.push(ear);
    }
    this.eyes = [];
    for (const z of [-1, 1]) {
      const eye = mesh(new THREE.SphereGeometry(0.0115, 14, 10), black); eye.position.set(0.047, 0.012, z * 0.022); eye.scale.set(0.6, 1.25, 1);
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff })); hl.position.set(0.006, 0.004, 0.003); eye.add(hl);
      head.add(eye); this.eyes.push(eye);
    }
    for (const z of [-1, 1]) { const mz = mesh(new THREE.SphereGeometry(0.016, 12, 10), white); mz.position.set(0.046, -0.016, z * 0.011); head.add(mz); }
    const nose = mesh(new THREE.SphereGeometry(0.006, 10, 8), pink); nose.position.set(0.06, -0.006, 0); head.add(nose);
    const wm = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const z of [-1, 1]) for (let k = 0; k < 3; k++) {
      const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.0006, 0.0006, 0.055, 4), wm);
      wh.position.set(0.05, -0.015 + k * 0.006, z * 0.04); wh.rotation.set(z * (1.35 + k * 0.1), 0, 0.1 - k * 0.12); head.add(wh);
    }
    c.add(head);
    // 앞발: 왼발(고정), 오른발(미는 발)
    const legGeo = new THREE.CapsuleGeometry(0.0155, 0.07, 4, 10);
    const leftLeg = mesh(legGeo, fur); leftLeg.position.set(0.04, 0.045, -0.03); c.add(leftLeg);
    const lp = mesh(new THREE.SphereGeometry(0.018, 12, 8), white); lp.position.set(0.045, 0.008, -0.03); lp.scale.set(1.2, 0.6, 1); c.add(lp);
    const sh = this.paw = new THREE.Group(); sh.position.set(0.04, 0.1, 0.032);
    const rleg = mesh(legGeo, fur); rleg.position.y = -0.05; sh.add(rleg);
    const rp = this.pawTip = mesh(new THREE.SphereGeometry(0.018, 12, 8), white); rp.position.y = -0.092; rp.scale.set(1.2, 0.6, 1); sh.add(rp);
    c.add(sh);
    // 꼬리
    this.tail = new DynamicTube(14, 10, fur);
    this.tail.castShadow = true;
    this.tailPts = makePointBuffer(14);
    this.scene.add(this.tail);
    c.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.scene.add(c);
    this.catState = 'sit';
    this.catT = 99;
    this.catX = this.mugX - 0.17;
    this.catY = 0; this.catAway = 0;
    this.reach = 0;
    this.blink = 0;
  }

  buildFluid() {
    const mat = new THREE.MeshStandardMaterial({ color: 0x3a2112, roughness: 0.1 });
    this.drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), mat, MAXP);
    this.drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.drops.count = 0;
    this.drops.frustumCulled = false;
    this.scene.add(this.drops);
    this.ps = [];
    const pm = new THREE.MeshStandardMaterial({ color: 0x3a2112, roughness: 0.05, transparent: true, opacity: 0.92, polygonOffset: true, polygonOffsetFactor: -2 });
    this.puddleMesh = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20), pm, 160);
    this.puddleMesh.count = 0;
    this.puddleMesh.frustumCulled = false;
    this.puddleMesh.receiveShadow = true;
    this.scene.add(this.puddleMesh);
    this.puddles = [];
    this.shards = [];
  }

  // ───────────────────────── 물리 ─────────────────────────
  emit(pos, vel, dv) {
    if (this.ps.length >= MAXP) { this.spill += dv; return; }
    this.ps.push({ p: pos.clone(), v: vel.clone(), prevY: pos.y, life: 0, dv });
  }

  spillAt(x, y, z, dv, onFloor) {
    this.spill += dv;
    let best = null, bd = 1e9;
    for (const pd of this.puddles) {
      if (pd.floor !== onFloor) continue;
      const d = Math.hypot(pd.x - x, pd.z - z);
      if (d < pd.r + 0.012 && d < bd) { best = pd; bd = d; }
    }
    const area = dv * 0.035;
    if (best) { best.r = Math.sqrt(best.r * best.r + area / Math.PI); best.x = lerp(best.x, x, 0.1); best.z = lerp(best.z, z, 0.1); }
    else if (this.puddles.length < 160) this.puddles.push({ x, y, z, r: Math.sqrt(area / Math.PI) + 0.004, floor: onFloor });
    if (Math.random() < 0.15) this.audio.play('splat', { vol: 0.3 });
  }

  stepParticles(dt) {
    const mx = this.mugX, mugTop = TOP + MUG.h;
    const catBody = _s.set(this.catX, TOP + 0.1 + this.catY, -0.03);
    const keep = [];
    for (const d of this.ps) {
      d.life += dt;
      d.prevY = d.p.y;
      d.v.y -= 9.8 * dt;
      d.p.addScaledVector(d.v, dt);
      const dx = d.p.x - mx, dz = d.p.z, rh = Math.hypot(dx, dz);
      // 머그 입구를 지났나
      if (!this.mugFall && d.prevY >= mugTop && d.p.y < mugTop) {
        if (rh < MUG.rIn) { this.mugV += d.dv; this.rippleT = 0.25; continue; }
        if (rh < MUG.rOut + 0.004) {
          if (Math.random() < 0.5) { this.mugV += d.dv; continue; }
          d.v.y *= -0.15; d.v.x += Math.sign(dx || 1) * 0.18; d.p.y = mugTop + 0.001;
        }
      }
      // 머그 옆면
      if (!this.mugFall && d.p.y < mugTop && d.p.y > TOP && rh < MUG.rOut + 0.003 && rh > MUG.rIn) {
        const k = (MUG.rOut + 0.003) / Math.max(rh, 1e-4);
        d.p.x = mx + dx * k; d.p.z = dz * k; d.v.x *= -0.2; d.v.z *= -0.2;
      }
      // 고양이
      if (this.catAway <= 0 && this.catState !== 'wet' && d.p.distanceTo(catBody) < 0.065) { this.hitCat(); this.spillAt(d.p.x, TOP + 0.0006, d.p.z, d.dv, false); continue; }
      // 조리대
      if (d.p.y < TOP && d.prevY >= TOP - 0.01 && d.p.x < EDGE && d.p.z < 0.3) { this.spillAt(d.p.x, TOP + 0.0006, d.p.z, d.dv, false); continue; }
      if (d.p.y < 0.001) { this.spillAt(d.p.x, 0.0015, d.p.z, d.dv, true); continue; }
      if (d.life > 4) continue;
      keep.push(d);
    }
    this.ps = keep;
  }

  hitCat() {
    this.catHits = (this.catHits || 0) + 1;
    if (this.catHits === 1) { this.audio.play('meow', { vol: 0.5 }); this.pop(this.cat.position.clone().add(_v.set(0, 0.25, 0)), '냥?', { size: 26 }); }
    if (this.catHits >= 5) this.wetCat();
  }

  wetCat() {
    if (this.catState === 'wet') return;
    this.catState = 'wet'; this.catT = 0; this.catWet++;
    this.audio.play('meow', { vol: 1.3 }); this.audio.play('cathiss');
    this.pop(this.cat.position.clone().add(_v.set(0, 0.25, 0)), '냐아앙!!', { color: '#ffb648', size: 40, cls: 'big' });
    this.say(choice(['앗… 미안해 나비야', '고양이에게 커피를…', '(고양이가 나를 영원히 기억할 것이다)']), 2.2);
  }

  hiss() {
    this.hissCD = 2.2; this.hisses++;
    this.audio.play('shh');
    this.ui.pop('쉿!', innerWidth * 0.5, innerHeight * 0.3, { color: '#fff', size: 52, cls: 'big' });
    // 소리 지르다 손이 휘청
    this.potVel.x += rand(-0.35, 0.35); this.potVel.y += rand(0.1, 0.35);
    this.tilt.v += rand(-1.5, 2.5);
    this.shake(0.2);
    if (this.catAway <= 0 && this.catState !== 'wet' && this.catState !== 'scared') {
      this.catState = 'scared'; this.catT = 0;
      this.after(0.15, () => this.audio.play('cathiss', { vol: 0.8 }));
      this.pop(this.cat.position.clone().add(_v.set(0.02, 0.26, 0)), '하악', { color: '#ff7a59', size: 30 });
    }
  }

  update(dt) {
    const inp = this.input, live = this.playing && !this.over;
    // ── 포트 조종
    aimOnPlane(this.camera, inp.aim, _Z, _v.set(0, 0, 0), this.aimT);
    this.aimT.x = clamp(this.aimT.x, -0.45, 0.62);
    this.aimT.y = clamp(this.aimT.y, TOP + 0.2, 1.5);
    const shakeAmp = 0.0045 + Math.min(0.006, this.time * 0.00015);
    const t = this.clock;
    _v.set(this.noise.fbm(t * 3.1) * shakeAmp * 2.2, this.noise2.fbm(t * 2.7) * shakeAmp * 2.2, 0);
    _w.copy(this.aimT).add(_v);
    // 포트는 무겁다: 스프링으로 따라감
    const k = 70, c = 13;
    this.prevPotVel.copy(this.potVel);
    this.potVel.addScaledVector(_w.sub(this.potPos), k * dt).multiplyScalar(Math.exp(-c * dt));
    this.potPos.addScaledVector(this.potVel, dt);

    if (live) {
      if (inp.down('tilt')) this.tiltTarget = Math.min(deg(140), this.tiltTarget + deg(62) * dt);
      else this.tiltTarget = Math.max(0, this.tiltTarget - deg(110) * dt);
      this.hissCD -= dt;
      if (inp.pressed('hiss') && this.hissCD <= 0) this.hiss();
    } else if (this.over) this.tiltTarget = Math.max(0, this.tiltTarget - deg(110) * dt);
    const tremTilt = this.noise.fbm(t * 4.3 + 9) * deg(2.2);
    const prevTV = this.tilt.v;
    const ang = this.tilt.update(this.tiltTarget + tremTilt, dt);
    const angAcc = (this.tilt.v - prevTV) / dt;

    this.pot.position.copy(this.potPos);
    this.pot.rotation.set(0, 0, ang);
    this.pot.updateMatrix();
    // 회전 중심이 손잡이 근처가 되도록 보정
    _v.copy(POT_PIVOT).applyQuaternion(this.pot.quaternion);
    this.pot.position.sub(_v);
    this.keepPotAbove();
    this.pot.updateMatrixWorld(true);

    // ── 출렁임
    const ax = (this.potVel.x - this.prevPotVel.x) / dt;
    const w = 2 * Math.PI * 2.4, z = 0.13;
    this.sloshV += (-w * w * this.slosh - 2 * z * w * this.sloshV - angAcc * 0.75 - ax * 9) * dt;
    this.slosh = clamp(this.slosh + this.sloshV * dt, -0.6, 0.6);

    // ── 흐름
    const hL = 0.004 + this.potV * 0.146;
    const C = _v.set(0, hL, 0).applyMatrix4(this.pot.matrixWorld);
    const S = _w.copy(SPOUT).applyMatrix4(this.pot.matrixWorld);
    const head = C.y - S.y + this.slosh * 0.045;
    let Q = 0;
    if (this.potV > 0 && head > 0) Q = 13.5 * Math.pow(head, 1.5) * (this.lidOff ? 3 : 1);
    if (this.lidOff && ang > deg(60)) Q = Math.max(Q, 0.9);
    Q = Math.min(Q, this.potV / dt);
    this.flow = Q;
    if (Q > 0) {
      const dV = Q * dt;
      this.potV -= dV;
      this.emitAcc += dV;
      const dir = _s.copy(SPOUT_DIR).applyQuaternion(this.pot.quaternion);
      const speed = Math.sqrt(2 * 9.8 * Math.max(head, 0.003)) * 0.75 + 0.04;
      const dv = 0.0016;
      let n = 0;
      while (this.emitAcc >= dv && n < 40) {
        this.emitAcc -= dv; n++;
        const vel = new THREE.Vector3().copy(dir).multiplyScalar(speed).add(this.potVel);
        vel.x += rand(-0.03, 0.03); vel.y += rand(-0.03, 0.03); vel.z += rand(-0.02, 0.02);
        const pos = S.clone().addScaledVector(dir, 0.004);
        pos.z += rand(-0.004, 0.004);
        this.emit(pos, vel, dv);
      }
      this.noFlowT = 0;
      this.glugT -= dt;
      if (this.glugT <= 0) { this.audio.play('glug', { vol: 0.6 + Q * 2 }); this.glugT = rand(0.12, 0.35); }
    } else this.noFlowT += dt;
    this.pourLoop.set(Math.min(0.32, this.flow * 1.6 + this.ps.length * 0.0004), Math.min(1, this.flow * 4));

    // 수면 (절단면)
    _s.set(Math.sin(this.slosh * 0.6), -Math.cos(this.slosh * 0.6), 0).normalize();
    this.clip.setFromNormalAndCoplanarPoint(_s, C);
    this.potLiquid.visible = this.potV > 0.004;

    this.stepParticles(dt);

    // ── 머그 넘침
    if (this.mugV > MUG_CAP) {
      const over = this.mugV - MUG_CAP;
      this.mugV = MUG_CAP;
      this.overflowAcc = (this.overflowAcc || 0) + over;
      while (this.overflowAcc > 0.0016) {
        this.overflowAcc -= 0.0016;
        const a = rand(0, Math.PI * 2);
        const pos = new THREE.Vector3(this.mugX + Math.cos(a) * (MUG.rOut + 0.002), TOP + MUG.h, Math.sin(a) * (MUG.rOut + 0.002));
        this.emit(pos, new THREE.Vector3(Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12), 0.0016);
      }
      if (live && !this.overflowed) {
        this.overflowed = true;
        this.pop(this.mug.position.clone().add(_v.set(0, 0.14, 0)), '넘친다!!', { color: '#ff7a59', size: 38, cls: 'big' });
        this.after(0.8, () => this.fail('커피가 넘쳤다. 머그도, 조리대도, 내 바지도 커피색.', { icon: '☕💦', comment: '포트는 생각보다 늦게 멈춥니다. 출렁임까지 계산해야 해요.' }));
      }
    }

    this.updateCat(dt);
    this.updateMug(dt);

    // ── 뚜껑
    if (ang > deg(118) && !this.lidOff && live) {
      this.overTilt += dt;
      if (this.overTilt > 0.3) this.dropLid();
    } else this.overTilt = 0;
    if (this.lidBody) this.stepLid(dt);

    // ── 승패
    if (live) {
      const fill = this.mugV / MUG_CAP;
      if (fill >= 0.7 && this.noFlowT > 1.0 && ang < deg(15) && this.ps.length === 0 && !this.overflowed) this.finish();
      else if (this.spill > 0.3) this.fail('흘린 커피가 머그보다 많다.<br>부엌 바닥이 카페가 되었다.', { icon: '🌊', comment: '포트를 머그 바로 위에서 기울여 보세요. 줄기는 포물선을 그립니다.' });
      else if (this.potV < 0.003 && this.ps.length === 0 && fill < 0.7) this.fail('포트가 텅 비었다.<br>커피는 다 어디 갔지?', { icon: '🫗', comment: `머그에 ${Math.round(fill * 100)}%… 나머지는 조리대가 마셨습니다.` });
    }

    this.ui.meter('fill', this.mugV / MUG_CAP, { good: this.mugV / MUG_CAP >= 0.7, warn: this.mugV / MUG_CAP > 0.96 });
    this.ui.meter('pot', this.potV / 0.78);
    this.ui.meter('spill', this.spill / 0.3, { warn: this.spill > 0.2 });

    this.render(dt);
  }

  keepPotAbove() {
    // 포트 아랫부분이 조리대·머그를 뚫지 않게 들어 올린다
    let lift = 0;
    const m = this.pot;
    m.updateMatrixWorld(true);
    for (const [x, y] of [[-0.067, 0.0], [0.067, 0.0], [-0.069, 0.05], [0.069, 0.05], [0, 0], [-0.07, 0.157]]) {
      _v.set(x, y, 0).applyMatrix4(m.matrixWorld);
      let floor = TOP + 0.004;
      if (!this.mugFall && Math.abs(_v.x - this.mugX) < MUG.rOut + 0.005) floor = TOP + MUG.h + 0.004;
      lift = Math.max(lift, floor - _v.y);
    }
    if (lift > 0) { this.potPos.y += lift; m.position.y += lift; if (this.potVel.y < 0) this.potVel.y = 0; }
  }

  dropLid() {
    this.lidOff = true;
    this.lid.updateMatrixWorld(true);
    const wp = new THREE.Vector3(); this.lid.getWorldPosition(wp);
    const wq = new THREE.Quaternion(); this.lid.getWorldQuaternion(wq);
    this.pot.remove(this.lid);
    this.scene.add(this.lid);
    this.lid.position.copy(wp); this.lid.quaternion.copy(wq);
    this.lidBody = { v: new THREE.Vector3(-0.3, 0.2, 0.1), w: new THREE.Vector3(rand(-8, 8), rand(-4, 4), rand(-8, 8)) };
    this.audio.play('pop');
    this.pop(wp, '뚜껑이!!', { color: '#ff7a59', size: 40, cls: 'big' });
    this.shake(0.4);
    this.after(1.1, () => this.fail('너무 기울였다. 뚜껑이 빠지면서 커피가 콸콸.', { icon: '🫖💥', comment: '120도 넘게 기울이면 뚜껑이 버티지 못합니다.' }));
  }

  stepLid(dt) {
    const b = this.lidBody, l = this.lid;
    b.v.y -= 9.8 * dt;
    l.position.addScaledVector(b.v, dt);
    l.rotation.x += b.w.x * dt; l.rotation.y += b.w.y * dt; l.rotation.z += b.w.z * dt;
    const floor = l.position.x < EDGE && l.position.z < 0.3 ? TOP + 0.012 : 0.012;
    if (l.position.y < floor) { l.position.y = floor; if (b.v.y < -0.5) this.audio.play('jolt'); b.v.y *= -0.35; b.v.x *= 0.6; b.v.z *= 0.6; b.w.multiplyScalar(0.6); }
  }

  updateMug(dt) {
    if (this.mugFall) {
      const f = this.mugFall;
      f.vy -= 9.8 * dt; f.y += f.vy * dt; f.x += f.vx * dt; f.rot += f.w * dt;
      this.mug.position.set(f.x, f.y, 0);
      this.mug.rotation.set(0, -0.5, -f.rot);
      if (f.y < 0.02 && !f.broken) {
        f.broken = true; this.mug.visible = false;
        this.audio.play('crash'); this.shake(0.6);
        for (let i = 0; i < 12; i++) {
          const sh = mesh(new THREE.TetrahedronGeometry(rand(0.01, 0.025)), M(0xffffff, { rough: 0.3 }));
          sh.position.set(f.x, 0.03, 0); this.scene.add(sh);
          this.shards.push({ m: sh, v: new THREE.Vector3(rand(-1, 1), rand(1, 2.4), rand(-1, 1)), w: new THREE.Vector3(rand(-20, 20), rand(-20, 20), rand(-20, 20)) });
        }
        if (this.mugV > 0.01) this.spillAt(f.x, 0.0015, 0.05, this.mugV, true);
        this.mugV = 0;
      }
      for (const s of this.shards) {
        s.v.y -= 9.8 * dt; s.m.position.addScaledVector(s.v, dt);
        s.m.rotation.x += s.w.x * dt; s.m.rotation.y += s.w.y * dt;
        if (s.m.position.y < 0.01) { s.m.position.y = 0.01; s.v.y *= -0.3; s.v.x *= 0.7; s.v.z *= 0.7; s.w.multiplyScalar(0.7); }
      }
      return;
    }
    this.mugX += this.mugVx * dt;
    this.mugVx *= Math.exp(-7 * dt);
    if (this.mugX > EDGE - 0.004) {
      this.mugFall = { x: this.mugX, y: TOP, vx: Math.max(0.15, this.mugVx), vy: 0, rot: 0, w: 5 };
      this.audio.play('whoosh');
      this.pop(this.mug.position.clone().add(_v.set(0, 0.15, 0)), '안 돼!!!', { color: '#ff7a59', size: 44, cls: 'big' });
      this.game.slowmo(0.3, 1.0);
      if (!this.over) this.fail('고양이가 머그를 조리대 밖으로 밀어 버렸다.', { icon: '🐈💥', comment: this.hisses ? '쉿! 은 잠깐뿐입니다. 고양이는 포기하지 않아요.' : '고양이를 쉿! 하고 혼내 보세요 (Space).', delay: 2200 });
      return;
    }
    this.mug.position.set(this.mugX, TOP, 0);
    // 액체
    const fill = this.mugV / MUG_CAP;
    const h = Math.max(0.0005, fill * (MUG.h - MUG.bottom - 0.003));
    this.mugLiquid.visible = fill > 0.004;
    this.mugLiquid.scale.set(1, h, 1);
    this.mugLiquid.position.y = MUG.bottom + h / 2;
  }

  updateCat(dt) {
    const c = this.cat, live = this.playing && !this.over;
    this.catT += dt;
    // 머그 왼쪽 뒤에 자리를 잡는다
    const want = this.mugX - 0.165;
    if (this.catState !== 'wet' && this.catState !== 'scared' && !this.mugFall) {
      const d = want - this.catX;
      if (Math.abs(d) > 0.01) this.catX += clamp(d, -0.25 * dt, 0.25 * dt);
    }
    this.blink -= dt;
    if (this.blink < -3) this.blink = rand(0.1, 0.15);
    const eyeS = this.blink > 0 ? 0.15 : 1.25;
    this.eyes.forEach((e) => { e.scale.y = eyeS; });
    let reach = 0, crouch = 1, earBack = 0, lookCam = 0;
    switch (this.catState) {
      case 'sit':
        lookCam = Math.sin(this.catT * 0.8) > 0.6 ? 1 : 0;
        if (live && this.catT > (this.nextPush ??= rand(2.0, 3.6))) { this.catState = 'reach'; this.catT = 0; this.nextPush = null; }
        break;
      case 'reach':
        reach = smoothstep(0, 0.55, this.catT);
        if (this.catT > 0.55) { this.catState = 'push'; this.catT = 0; this.pushCat(); }
        break;
      case 'push':
        reach = 1 + Math.sin(Math.min(1, this.catT / 0.18) * Math.PI) * 0.25;
        if (this.catT > 0.25) { this.catState = 'back'; this.catT = 0; }
        break;
      case 'back':
        reach = 1 - smoothstep(0, 0.4, this.catT);
        lookCam = 1;
        if (this.catT > 0.5) { this.catState = 'sit'; this.catT = 0; }
        break;
      case 'scared': {
        crouch = 0.8; earBack = 1;
        const hop = this.catT < 0.25 ? Math.sin((this.catT / 0.25) * Math.PI) * 0.05 : 0;
        this.catY = hop;
        if (this.catT < 0.25) this.catX -= 0.3 * dt;
        if (this.catT > 3.8) { this.catState = 'sit'; this.catT = 0; this.catY = 0; }
        break;
      }
      case 'wet': {
        earBack = 1;
        if (this.catT < 0.6) { this.catY = Math.sin((this.catT / 0.6) * Math.PI) * 0.25; this.catX -= 1.4 * dt; }
        else if (this.catT < 6.5) { this.catAway = 1; this.catY = -2; }
        else { this.catAway = 0; this.catY = 0; this.catX = this.mugX - 0.7; this.catState = 'sit'; this.catT = 0; this.say('…고양이가 돌아왔다', 1.6); }
        break;
      }
      default: break;
    }
    if (this.catState !== 'wet') this.catAway = 0;
    this.reach = reach;
    c.visible = this.catY > -1;
    c.position.set(this.catX, TOP + Math.max(0, this.catY), -0.03);
    c.scale.set(1, crouch, 1);
    this.paw.rotation.z = reach * 1.25;
    this.paw.scale.y = 1 + reach * 0.35;
    this.catHead.rotation.y = damp(this.catHead.rotation.y, lookCam ? -0.9 : 0, 6, dt);
    this.catHead.rotation.z = Math.sin(this.clock * 1.3) * 0.08;
    this.ears.forEach((e, i) => { e.rotation.z = earBack * 0.9; e.rotation.x = (i ? -1 : 1) * (0.35 + earBack * 0.5); });
    // 꼬리
    const base = _v.set(this.catX - 0.07, TOP + 0.03 + Math.max(0, this.catY), -0.03);
    const wag = this.catState === 'scared' || this.catState === 'wet' ? 3.2 : 1.4;
    const up = this.catState === 'scared' ? 1 : 0;
    for (let i = 0; i < 14; i++) {
      const u = i / 13;
      // 몸을 감싸고 끝만 까딱
      const a = Math.PI + u * 1.9 * (1 - up) + Math.sin(this.clock * wag + u * 2) * 0.12 * u;
      const r = 0.07 + u * 0.005;
      this.tailPts[i].set(this.catX - 0.005 + Math.cos(a) * r * (1 - up * 0.5), base.y - 0.015 + u * u * u * 0.07 + up * u * 0.18, -0.03 + Math.sin(a) * r * (1 - up));
    }
    this.tail.visible = c.visible;
    this.tail.update(this.tailPts, 14, (i, u) => (u > 0.95 ? 0.009 : 0.015 * (1 - u * 0.35)));
  }

  pushCat() {
    // 발끝이 머그에 닿아 있으면 민다
    const pawX = this.catX + 0.04 + 0.12;
    if (this.mugFall) return;
    if (pawX > this.mugX - MUG.rOut - 0.03) {
      const imp = rand(0.22, 0.4) * (this.pushes > 3 ? 1.15 : 1);
      this.mugVx += imp; this.pushes++;
      this.audio.play('tap', { vol: 1.2 });
      this.pop(this.mug.position.clone().add(_v.set(-0.03, 0.13, 0)), choice(['툭', '툭', '톡', '스윽']), { size: 30 });
      if (this.mugV / MUG_CAP > 0.8) {
        for (let i = 0; i < 4; i++) { const a = rand(-0.6, 0.6); this.emit(new THREE.Vector3(this.mugX - MUG.rOut * Math.cos(a), TOP + MUG.h, Math.sin(a) * MUG.rOut), new THREE.Vector3(-0.2, 0.3, rand(-0.1, 0.1)), 0.002); }
        this.mugV -= 0.008;
      }
      if (Math.random() < 0.4) this.after(0.3, () => this.audio.play('meow', { vol: 0.5 }));
      if (this.pushes === 1) this.say('야… 하지 마…', 1.6);
    }
  }

  finish() {
    const fill = this.mugV / MUG_CAP, t = this.time, sp = this.spill;
    const stars = fill >= 0.75 && fill <= 0.92 && sp < 0.03 && t <= 22 ? 3 : sp < 0.1 && t <= 45 ? 2 : 1;
    const comment = this.catWet ? '고양이에게 커피를 부었습니다. 고양이는 다 기억합니다.'
      : sp > 0.12 ? '커피 반, 조리대 반. 행주는 어디 있더라…'
        : fill > 0.95 ? '찰랑찰랑. 한 걸음만 걸어도 넘칩니다.'
          : this.hisses > 3 ? '아침부터 고양이랑 싸웠습니다.' : '향긋하네요. 아직 한 모금도 안 마셨지만.';
    this.audio.play('yay');
    this.win({
      stars, comment, title: '커피 완성!',
      stats: [`머그 ${Math.round(fill * 100)}%`, `흘린 양 ${Math.round(sp / 0.78 * 100)}%`, `고양이 툭 ${this.pushes}번`, `쉿! ${this.hisses}번`, this.catWet ? '고양이 젖음 😾' : '고양이 무사'],
    });
  }

  // ───────────────────────── 그리기 ─────────────────────────
  render(dt) {
    // 커피 방울: 속도 방향으로 늘린다
    const n = this.ps.length;
    for (let i = 0; i < n; i++) {
      const d = this.ps[i];
      const sp = d.v.length();
      _q.setFromUnitVectors(_Y, _v.copy(d.v).divideScalar(sp || 1));
      const r = 0.0052;
      _s.set(r, r * (1 + Math.min(3.5, sp * 2.2)), r);
      _m.compose(d.p, _q, _s);
      this.drops.setMatrixAt(i, _m);
    }
    this.drops.count = n;
    this.drops.instanceMatrix.needsUpdate = true;
    // 웅덩이
    const pn = this.puddles.length;
    for (let i = 0; i < pn; i++) {
      const p = this.puddles[i];
      _q.setFromAxisAngle(_v.set(1, 0, 0), -Math.PI / 2);
      _m.compose(_w.set(p.x, p.y, p.z), _q, _s.set(p.r, p.r * 0.85, 1));
      this.puddleMesh.setMatrixAt(i, _m);
    }
    this.puddleMesh.count = pn;
    this.puddleMesh.instanceMatrix.needsUpdate = true;
    // 팔 (손에서 화면 밖으로)
    this.hand.getWorldPosition(_v);
    _w.copy(_v).add(_s.set(0.45, 0.45, 0.35));
    placeBetween(this.arm, _v, _w, 0.042);
    this.arm.scale.x = this.arm.scale.z = 0.042;
    // 카메라 미세 흔들림
    this.camera.quaternion.copy(this.camBase);
    this.camera.rotateZ(Math.sin(this.clock * 0.7) * 0.004);
  }
}
