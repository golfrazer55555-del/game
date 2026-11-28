// 07:10 치약 짜기 — 뚜껑 돌려 열고, 제멋대로인 치약을 졸린 칫솔 위에 한 줄로
import * as THREE from 'three';
import { Reflector } from 'three/addons';
import { Stage } from '../engine/stage.js';
import { Verlet, Particle } from '../engine/verlet.js';
import { DynamicTube } from '../engine/tube.js';
import { M, mesh, rbox, makeToothbrush, makeGripHand, placeBetween, SKIN } from '../engine/props.js';
import { canvasTexture, clamp, rand, choice, aimOnPlane, Spring3, Noise1, FONT, roundRect, smoothstep, damp } from '../engine/util.js';

const COUNTER = 0.85;
const BOWL = { x: 0, z: -0.02, r: 0.19, depth: 0.105, rim: 0.97, zs: 0.8 };
const MIRROR_Z = -0.355;
const PR = 0.0052, PD = 0.006;          // 치약 굵기, 마디 간격
const BRISTLE = { x: 0.034, z: 0.012, top: 0.021 };
const BINS = 14;
const CAPACITY = 130;                     // 튜브 안 치약 (마디 수)
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _a = new THREE.Vector3(), _m = new THREE.Matrix4(), _mi = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);

export class ToothpasteStage extends Stage {
  static meta = {
    id: 'toothpaste', clock: '07:10', icon: '🪥', title: '치약 짜기', sub: '왼손은 아직 자는 중',
    quote: '"치약 짜는 데 무슨 기술이 필요해. …뚜껑은 어느 쪽으로 돌리더라?"',
    goal: '뚜껑을 <b>시계 반대 방향</b>으로 돌려 열고, 꾸벅꾸벅 조는 칫솔모의 <b>80% 이상</b>을 치약으로 덮으세요.',
    controls: [
      { mouse: '마우스로 원 그리기', touch: '화면에 원 그리기', desc: '뚜껑 돌리기 (↺ 반시계 = 열림)' },
      { mouse: '마우스 이동', touch: '왼쪽 화면 끌기', desc: '치약 튜브(오른손) 움직이기' },
      { mouse: '<kbd>클릭</kbd> 누르고 있기', touch: '<kbd>짜기</kbd>', desc: '꾹 짜기 (떼도 조금 더 나옴!)' },
      { mouse: '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>', touch: '—', desc: '졸린 왼손(칫솔) 붙잡기' },
    ],
    actions: [{ id: 'squeeze', label: '짜기', mouse: 0, keys: ['KeyJ', 'Space', 'Enter'] }],
    normal: 2,
    aimStart: [0.1, -0.1],
  };

  build() {
    this.baseFov = 54;
    this.exposure = 0.85;
    const cam = this.camera;
    cam.position.set(0, 1.42, 0.44);
    cam.lookAt(0, 1.245, -0.25);
    this.camBase = cam.quaternion.clone();
    this.camPos = cam.position.clone();
    this.scene.background = new THREE.Color(0xdfeef0);
    this.scene.environmentIntensity = 0.35;
    this.audio.ambience('bathroom');

    this.buildBathroom();
    this.buildBrush();
    this.buildTube();
    this.buildFace();
    this.buildPaste();

    this.phase = 'cap';
    this.capProg = 0;
    this.capAngle = 0;
    this.lastDir = null;
    this.tickAcc = 0;
    this.pressure = 0;
    this.noFlowT = 2;
    this.plug = true;
    this.burstT = 0;
    this.extruded = 0;
    this.flowAcc = 0;
    this.used = 0;
    this.sputters = 0;
    this.coverage = 0;
    this.yawnT = rand(6, 9); this.yawn = 0; this.yawns = 0;
    this.assist = new THREE.Vector3();
    this.noise = Array.from({ length: 6 }, (_, i) => new Noise1(rand(0, 900)));
    this.expr = 'sleepy'; this.exprT = 0;
    this.ui.setMeters([{ id: 'cap', label: '🔄 뚜껑 열기 (↺ 반시계)', color: '#4d8cf5' }]);
    this.onInputMode();
  }

  onInputMode() {
    if (this.phase === 'cap') this.ui.hint(this.input.isTouch ? '↺ 화면을 <b>시계 반대 방향</b>으로 빙글빙글 끌어서 뚜껑 열기' : '↺ 마우스로 <b>시계 반대 방향</b> 원을 그려서 뚜껑 열기');
    else this.ui.hint(this.input.isTouch ? '왼쪽 끌기: 튜브 · <kbd>짜기</kbd> 누르는 만큼 나옴 (떼도 조금 더 나옴)' : '마우스: 튜브 · <kbd>클릭 유지</kbd> 짜기 · <kbd>WASD</kbd> 칫솔 붙잡기');
  }

  begin() {
    super.begin();
    this.input.showReticle(false);
    this.say('치약 뚜껑이… 왜 이렇게 꽉 잠겼어', 2.2);
  }

  // ───────────────────────── 욕실 ─────────────────────────
  buildBathroom() {
    const s = this.scene;
    const tile = canvasTexture(256, 256, (c, w, h) => {
      c.fillStyle = '#b9c9c6'; c.fillRect(0, 0, w, h);
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { c.fillStyle = `hsl(170, 30%, ${90 + rand(-2, 2)}%)`; c.fillRect(x * 64 + 2, y * 64 + 2, 60, 60); }
    }, { repeat: [10, 6] });
    const wall = mesh(new THREE.PlaneGeometry(3, 2.2), new THREE.MeshStandardMaterial({ map: tile, roughness: 0.35 }), { cast: false });
    wall.position.set(0, 1.4, -0.37); s.add(wall);
    // 세면대 상판
    const top = mesh(rbox(1.3, 0.05, 0.62, 0.012), M(0xf7f3ee, { rough: 0.35 }));
    top.position.set(0, COUNTER - 0.025, -0.06); s.add(top);
    const cab = mesh(rbox(1.26, 0.6, 0.56, 0.01), M(0x9c7a5c, { rough: 0.6 }));
    cab.position.set(0, COUNTER - 0.35, -0.08); s.add(cab);
    // 그릇형 세면대 (안쪽 면이 치약 충돌면과 같은 포물면)
    const prof = [];
    for (let i = 0; i <= 16; i++) { const r = (i / 16) * BOWL.r; prof.push(new THREE.Vector2(r, 0.012 + BOWL.depth * (r / BOWL.r) ** 2)); }
    prof.push(new THREE.Vector2(BOWL.r + 0.012, BOWL.rim - COUNTER + 0.004), new THREE.Vector2(BOWL.r + 0.016, 0.1), new THREE.Vector2(BOWL.r * 0.6, 0.0));
    const bowl = mesh(new THREE.LatheGeometry(prof, 56), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12, side: THREE.DoubleSide }));
    bowl.position.set(BOWL.x, COUNTER, BOWL.z); bowl.scale.z = BOWL.zs; s.add(bowl);
    const drain = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.004, 24), M(0xb8bcc4, { metal: 0.9, rough: 0.25 }));
    drain.position.set(BOWL.x, COUNTER + 0.012, BOWL.z); s.add(drain);
    // 수도꼭지
    const chrome = M(0xdfe4ea, { metal: 1, rough: 0.12 });
    const fb = mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.2, 20), chrome); fb.position.set(0, COUNTER + 0.1, -0.27); s.add(fb);
    const spout = mesh(new THREE.TorusGeometry(0.06, 0.012, 12, 24, Math.PI), chrome); spout.position.set(0, COUNTER + 0.2, -0.21); spout.rotation.y = Math.PI / 2; s.add(spout);
    const lever = mesh(rbox(0.012, 0.012, 0.08, 0.005), chrome); lever.position.set(0, COUNTER + 0.215, -0.3); lever.rotation.x = -0.4; s.add(lever);
    // 소품: 컵, 비누, 고무오리
    const cup = mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.1, 20), M(0xffb3c1, { rough: 0.3 })); cup.position.set(0.36, COUNTER + 0.05, -0.2); s.add(cup);
    const soap = mesh(rbox(0.06, 0.12, 0.06, 0.02), M(0x9ad0b0, { rough: 0.2 })); soap.position.set(-0.36, COUNTER + 0.06, -0.22); s.add(soap);
    const pump = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.04, 10), M(0xffffff)); pump.position.set(-0.36, COUNTER + 0.14, -0.22); s.add(pump);
    const duck = new THREE.Group();
    const db = mesh(new THREE.SphereGeometry(0.04, 16, 12), M(0xffd23f, { rough: 0.4 })); db.scale.set(1.2, 0.85, 1); duck.add(db);
    const dh = mesh(new THREE.SphereGeometry(0.026, 16, 12), M(0xffd23f, { rough: 0.4 })); dh.position.set(0.03, 0.04, 0); duck.add(dh);
    const bk = mesh(new THREE.ConeGeometry(0.01, 0.025, 10), M(0xff8a2a)); bk.rotation.z = -Math.PI / 2; bk.position.set(0.06, 0.037, 0); duck.add(bk);
    for (const z of [-1, 1]) { const e = mesh(new THREE.SphereGeometry(0.004, 8, 6), M(0x111111)); e.position.set(0.048, 0.05, z * 0.012); duck.add(e); }
    duck.position.set(0.42, COUNTER + 0.035, 0.05); duck.rotation.y = 2.4; s.add(duck);
    // 거울 (실제 반사)
    const mw = 0.84, mh = 0.58, pr = Math.min(devicePixelRatio || 1, 1.5);
    this.mirror = new Reflector(new THREE.PlaneGeometry(mw, mh), { clipBias: 0.003, textureWidth: Math.round(innerWidth * pr * 0.5), textureHeight: Math.round(innerHeight * pr * 0.5), color: 0xc7ccd2 });
    this.mirror.position.set(0, 1.36, MIRROR_Z);
    s.add(this.mirror);
    const frame = mesh(rbox(mw + 0.05, mh + 0.05, 0.02, 0.012), M(0xf2efe9, { rough: 0.4 }));
    frame.position.set(0, 1.36, MIRROR_Z - 0.012); s.add(frame);
    this.mirrorSplats = new THREE.Group(); s.add(this.mirrorSplats);
    // 조명
    const lamp = mesh(rbox(0.5, 0.05, 0.06, 0.02), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff1d6, emissiveIntensity: 2 }));
    lamp.position.set(0, 1.72, -0.32); s.add(lamp);
    const key = new THREE.SpotLight(0xfff0dc, 8, 4, 0.8, 0.6, 1.4);
    key.position.set(0.05, 1.9, 0.25); key.target.position.set(0, COUNTER, -0.05);
    key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0004;
    s.add(key, key.target);
    s.add(new THREE.HemisphereLight(0xf2fbff, 0x8a7a6a, 0.65));
  }

  // ───────────────────────── 칫솔 (왼손) ─────────────────────────
  buildBrush() {
    this.brush = makeToothbrush(0x4d8cf5);
    this.brush.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.scene.add(this.brush);
    const h = this.leftHand = makeGripHand();
    h.position.set(-0.15, 0.0, 0.004);
    h.rotation.set(-0.3, 0, 0);
    h.scale.setScalar(0.9);
    this.brush.add(h);
    this.leftArm = mesh(new THREE.CylinderGeometry(1, 1, 1, 14), M(0xa8c8f0, { rough: 0.9 }));
    this.scene.add(this.leftArm);
    this.brushPose = { pos: new THREE.Vector3(0.03, 1.11, -0.06), yaw: 0, roll: 0 };
    this.brushVel = new THREE.Vector3();
    this.brushPrev = new THREE.Vector3();
  }

  // ───────────────────────── 치약 튜브 (오른손) ─────────────────────────
  buildTube() {
    const g = this.tube = new THREE.Group();          // 원점 = 주둥이 끝, +Y = 몸통 방향
    const tex = canvasTexture(512, 256, (c, w, h) => {
      c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#2f7de1'; c.fillRect(0, 0, w, 70);
      c.fillStyle = '#e5484d'; c.fillRect(0, 70, w, 14);
      c.fillStyle = '#2f7de1'; c.font = `68px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('치카치카', w * 0.25, 150); c.fillText('치카치카', w * 0.75, 150);
      c.font = `34px ${FONT}`; c.fillStyle = '#3bb3a0'; c.fillText('쿨민트 · 상쾌함 200%', w * 0.25, 205); c.fillText('쿨민트 · 상쾌함 200%', w * 0.75, 205);
    });
    const geo = new THREE.CylinderGeometry(0.022, 0.022, 0.15, 28, 10, false);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), t = (y + 0.075) / 0.15;       // 0 = 주둥이 쪽, 1 = 끝
      p.setX(i, p.getX(i) * (1 + 0.45 * t)); p.setZ(i, p.getZ(i) * (1 - 0.88 * t));
    }
    geo.computeVertexNormals();
    this.tubeBody = mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 }));
    this.tubeBody.position.y = 0.032 + 0.075;
    g.add(this.tubeBody);
    const crimp = mesh(rbox(0.066, 0.012, 0.006, 0.002), M(0xe8e8e8, { rough: 0.4 }));
    crimp.position.y = 0.032 + 0.153; g.add(crimp);
    const shoulder = mesh(new THREE.CylinderGeometry(0.022, 0.008, 0.016, 28), M(0x2f7de1, { rough: 0.35 }));
    shoulder.position.y = 0.024; g.add(shoulder);
    const nozzle = mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.016, 16), M(0xffffff, { rough: 0.4 }));
    nozzle.position.y = 0.008; g.add(nozzle);
    const cap = this.cap = new THREE.Group();
    const cb = mesh(new THREE.CylinderGeometry(0.0125, 0.0125, 0.022, 24), M(0xff6b6b, { rough: 0.4 }));
    cap.add(cb);
    for (let i = 0; i < 12; i++) {
      const rib = mesh(new THREE.BoxGeometry(0.002, 0.02, 0.003), M(0xe04f4f));
      const a = (i / 12) * Math.PI * 2; rib.position.set(Math.cos(a) * 0.0127, 0, Math.sin(a) * 0.0127); rib.rotation.y = -a; cap.add(rib);
    }
    cap.position.y = 0.006;
    g.add(cap);
    const h = this.rightHand = makeGripHand();
    h.rotation.set(0, Math.PI, Math.PI / 2);
    h.position.set(0, 0.085, 0.0);
    h.scale.setScalar(0.95);
    g.add(h);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.scene.add(g);
    this.rightArm = mesh(new THREE.CylinderGeometry(1, 1, 1, 14), M(0xa8c8f0, { rough: 0.9 }));
    this.scene.add(this.rightArm);
    this.tubeSpring = new Spring3(new THREE.Vector3(0.08, 1.22, 0.02), 3.2, 0.6);
    this.nozzle = new THREE.Vector3();
    this.nozzleVel = new THREE.Vector3();
    this.tubeQ = new THREE.Quaternion();
    // 짜는 자세: 주둥이가 아래, 몸통은 오른쪽 위
    this.qPour = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2, 0, -0.4));
    this.qCap = new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(0.55, 0.35, -0.75).normalize());
  }

  // ───────────────────────── 거울 속 내 얼굴 (레이어 1) ─────────────────────────
  buildFace() {
    const f = this.face = new THREE.Group();
    const skin = M(SKIN, { rough: 0.6 });
    const hairM = M(0x3a2a22, { rough: 0.8 });
    const head = mesh(new THREE.SphereGeometry(0.105, 28, 20), skin); head.scale.set(1, 1.08, 1); f.add(head);
    for (let i = 0; i < 16; i++) {
      const tuft = mesh(new THREE.SphereGeometry(rand(0.04, 0.06), 12, 8), hairM);
      const a = rand(-Math.PI, Math.PI), b = rand(0.25, 1.2);
      tuft.position.set(Math.sin(a) * Math.cos(b) * 0.1, Math.sin(b) * 0.1 + 0.03, Math.cos(a) * Math.cos(b) * 0.1);
      if (tuft.position.z < -0.04 && tuft.position.y < 0.08) tuft.position.y += 0.05;
      f.add(tuft);
    }
    for (let i = 0; i < 5; i++) {
      const sp = mesh(new THREE.ConeGeometry(0.018, 0.08, 8), hairM);
      sp.position.set(rand(-0.05, 0.05), 0.15, rand(-0.02, 0.06)); sp.rotation.set(rand(-0.8, 0.8), 0, rand(-0.9, 0.9)); f.add(sp);
    }
    this.lids = [];
    for (const x of [-1, 1]) {
      const eye = mesh(new THREE.SphereGeometry(0.022, 16, 12), M(0xffffff, { rough: 0.2 })); eye.position.set(x * 0.04, 0.012, -0.09); f.add(eye);
      const pupil = mesh(new THREE.SphereGeometry(0.01, 12, 8), M(0x2a1a10, { rough: 0.1 })); pupil.position.set(x * 0.04, 0.008, -0.109); f.add(pupil);
      const lid = mesh(new THREE.SphereGeometry(0.0235, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), skin);
      lid.position.copy(eye.position); f.add(lid); this.lids.push(lid);
      const bag = mesh(new THREE.TorusGeometry(0.018, 0.004, 6, 12, Math.PI), M(0xc99a85)); bag.position.set(x * 0.04, -0.008, -0.098); bag.rotation.set(0, 0, Math.PI); f.add(bag);
      const brow = mesh(rbox(0.035, 0.008, 0.01, 0.003), hairM); brow.position.set(x * 0.04, 0.05, -0.1); brow.rotation.z = x * 0.15; f.add(brow);
    }
    const nose = mesh(new THREE.SphereGeometry(0.016, 12, 8), skin); nose.position.set(0, -0.015, -0.108); f.add(nose);
    this.mouth = mesh(new THREE.TorusGeometry(0.016, 0.005, 8, 16), M(0x8a3a3a, { rough: 0.5 }));
    this.mouth.position.set(0, -0.05, -0.098); f.add(this.mouth);
    const drool = mesh(new THREE.CapsuleGeometry(0.003, 0.012, 4, 6), M(0xcfe8ff, { rough: 0.05 })); drool.position.set(0.014, -0.066, -0.098); f.add(drool);
    const neck = mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 16), skin); neck.position.set(0, -0.14, 0.01); f.add(neck);
    const torso = mesh(new THREE.CapsuleGeometry(0.15, 0.25, 6, 18), M(0xa8c8f0, { rough: 0.9 })); torso.position.set(0, -0.36, 0.03); torso.scale.set(1.3, 1, 0.7); f.add(torso);
    f.traverse((o) => o.layers.set(1));
    this.scene.add(f);
    const rc = this.mirror.getReflectionCamera(this.camera);
    rc.layers.enable(1);
  }

  setExpr(e, dur = 1.2) { this.expr = e; this.exprT = dur; }

  // ───────────────────────── 치약 ─────────────────────────
  buildPaste() {
    const v = this.verlet = new Verlet();
    v.gravity.set(0, -9.8, 0);
    v.damping = 0.985;
    v.iterations = 6;
    v.collide = (q) => this.collidePaste(q);
    v.onBreak = (l) => { if (this.playing && Math.random() < 0.5) this.audio.play('squish', { vol: 0.25 }); };
    const tex = canvasTexture(64, 64, (c, w, h) => {
      c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#56c3e8'; c.fillRect(0, 0, 14, h); c.fillStyle = '#ff7a8a'; c.fillRect(32, 0, 10, h);
    });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    this.pasteMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 });
    this.tubes = [];
    for (let i = 0; i < 24; i++) {
      const t = new DynamicTube(130, 8, this.pasteMat);
      t.castShadow = true; t.uvScale = 12;
      this.scene.add(t); this.tubes.push(t);
    }
    this.blobs = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), this.pasteMat, 60);
    this.blobs.count = 0; this.blobs.frustumCulled = false; this.blobs.castShadow = true;
    this.scene.add(this.blobs);
    this.head = null;
  }

  brushLocal(p, out) { return out.copy(p).applyMatrix4(_mi); }

  collidePaste(q) {
    const p = q.p;
    if (q.kind === 'drop' && p.z < MIRROR_Z + 0.004 && p.y > 1.07 && p.y < 1.65) { this.stick(q, 'mirror'); return; }
    // 칫솔모 윗면에 닿으면 붙는다
    const l = this.brushLocal(p, _a);
    if (Math.abs(l.x) < BRISTLE.x + 0.002 && Math.abs(l.z) < BRISTLE.z + 0.003 && l.y < BRISTLE.top + PR && l.y > BRISTLE.top - 0.03) {
      if (Math.abs(this.brushPose.roll) < 0.65) {
        q.w = 0; q.state = 'brush'; q.local = new THREE.Vector3(l.x, BRISTLE.top + PR * 0.7, clamp(l.z, -BRISTLE.z, BRISTLE.z));
        if (!this.firstStick) { this.firstStick = true; this.audio.play('squish', { vol: 0.5 }); }
        return;
      }
    }
    // 칫솔 머리·손잡이 옆면은 밀어낸다
    if (Math.abs(l.x) < 0.04 && Math.abs(l.z) < 0.015 && l.y < BRISTLE.top && l.y > -0.01) {
      const push = l.z >= 0 ? 0.015 - l.z : -0.015 - l.z;
      l.z += push; p.copy(l.applyMatrix4(_m));
    }
    // 세면대
    const dx = p.x - BOWL.x, dz = (p.z - BOWL.z) / BOWL.zs, r = Math.hypot(dx, dz);
    if (r < BOWL.r) {
      const ys = COUNTER + 0.012 + BOWL.depth * (r / BOWL.r) ** 2;
      if (p.y < ys + PR) { p.y = ys + PR; this.stick(q, r < 0.03 ? 'drain' : 'bowl'); return; }
    } else if (r < BOWL.r + 0.02 && p.y < BOWL.rim + PR) { p.y = BOWL.rim + PR; this.stick(q, 'bowl'); return; }
    if (p.y < COUNTER + PR) { p.y = COUNTER + PR; this.stick(q, 'counter'); return; }
  }

  stick(q, where) {
    q.w = 0; q.state = 'waste'; q.where = where;
    q.prev.copy(q.p);
    if (q.kind !== 'drop' && this.playing) this.wasted = (this.wasted || 0) + 1;
    if (where === 'mirror') {
      const sp = new THREE.Mesh(new THREE.CircleGeometry(rand(0.006, 0.012), 10), this.pasteMat);
      sp.position.set(q.p.x, q.p.y, MIRROR_Z + 0.002); this.mirrorSplats.add(sp);
      q.alive = false;
      this.audio.play('splat', { vol: 0.4 });
    }
  }

  spawnHead() {
    const q = new Particle(this.nozzle, PR, 0);
    q.state = 'head';
    this.verlet.add(q);
    this.head = q;
    return q;
  }

  extrude(speed) {
    // 주둥이 끝에 고정된 머리를 풀어 주고 새 머리를 만든다
    const old = this.head;
    _v.set(0, -1, 0).applyQuaternion(this.tubeQ);
    old.w = 1; old.state = 'free';
    old.setVelocity(_w.copy(_v).multiplyScalar(speed).add(this.nozzleVel), this.h);
    old.p.addScaledVector(_v, PD * 0.5);
    const nh = this.spawnHead();
    const ln = this.verlet.link(old, nh, 0.9, PD); ln.breakAt = PD * 2.4;
    if (old.prevLink && !old.prevLink.broken) {
      const prev = old.prevLink.a;
      const bend = this.verlet.link(prev, nh, 0.12, PD * 2); bend.breakAt = PD * 4; bend.bend = true;
    }
    nh.prevLink = ln;
    this.used++;
  }

  sputter() {
    this.sputters++;
    this.audio.play('fart');
    this.setExpr('shock', 1.4);
    this.pop(this.nozzle.clone().add(_v.set(0, 0.03, 0)), choice(['푸슉!', '뿌직!', '부왁!']), { color: '#56c3e8', size: 36, cls: 'big' });
    this.say(choice(['공기 방울이…!', '거울에 튀었다', '아침부터 이게 뭐야']), 1.8);
    for (let i = 0; i < 7; i++) {
      const q = new Particle(this.nozzle, PR * 0.7, 1);
      q.kind = 'drop'; q.state = 'free';
      q.setVelocity(_v.set(rand(-1, 1), rand(-0.2, 1.4), rand(-1.6, -0.4)).multiplyScalar(rand(0.6, 1.1)), this.h);
      this.verlet.add(q);
    }
  }

  // ───────────────────────── 진행 ─────────────────────────
  update(dt) {
    const inp = this.input, live = this.playing && !this.over;
    const t = this.clock;
    // ── 칫솔: 졸린 왼손이 제멋대로 움직인다
    const n = this.noise;
    if (live && this.phase === 'paste') {
      const sp = 0.16;
      if (inp.key('KeyA') || inp.key('ArrowLeft')) this.assist.x -= sp * dt;
      if (inp.key('KeyD') || inp.key('ArrowRight')) this.assist.x += sp * dt;
      if (inp.key('KeyW') || inp.key('ArrowUp')) this.assist.z -= sp * dt;
      if (inp.key('KeyS') || inp.key('ArrowDown')) this.assist.z += sp * dt;
      this.assist.clampScalar(-0.07, 0.07);
      this.yawnT -= dt;
      if (this.yawnT <= 0 && this.yawn <= 0) {
        this.yawn = 1.4; this.yawns++; this.yawnT = rand(7, 11);
        this.audio.tone({ type: 'sawtooth', curve: [180, 260, 240, 140], dur: 1.1, vol: 0.06, attack: 0.2, filter: { type: 'lowpass', f: 700 } });
        this.say(choice(['하아아아암~', '하… 하품이…', '흐아아암']), 1.4);
        this.setExpr('yawn', 1.4);
      }
    }
    if (this.yawn > 0) this.yawn -= dt;
    const yw = this.yawn > 0 ? Math.sin((1 - this.yawn / 1.4) * Math.PI) : 0;
    const drift = this.phase === 'paste' ? 1 : 0.3;
    const bp = this.brushPose;
    bp.pos.set(0.03 + n[0].fbm(t * 0.22) * 0.07 * drift + this.assist.x, 1.11 + n[1].fbm(t * 0.3) * 0.02 * drift - yw * 0.03, -0.06 + n[2].fbm(t * 0.25) * 0.05 * drift + this.assist.z);
    bp.yaw = n[3].fbm(t * 0.2) * 0.3 * drift;
    bp.roll = n[4].fbm(t * 0.35) * 0.22 * drift + yw * 0.85;
    this.brush.position.copy(bp.pos);
    this.brush.rotation.set(bp.roll, bp.yaw, 0, 'YXZ');
    this.brush.updateMatrixWorld(true);
    _m.copy(this.brush.matrixWorld); _mi.copy(_m).invert();

    // ── 튜브 (오른손)
    let target;
    if (this.phase === 'cap') {
      target = _w.set(0.08, 1.22, 0.02);
      this.tubeQ.slerp(this.qCap, 1 - Math.exp(-8 * dt));
      if (live) this.updateCap(dt);
    } else {
      aimOnPlane(this.camera, inp.aim, UP, _v.set(0, bp.pos.y + BRISTLE.top + 0.07, 0), _w);
      _w.x = clamp(_w.x, -0.3, 0.35); _w.z = clamp(_w.z, -0.25, 0.2);
      _w.x += n[5].fbm(t * 5) * 0.003; _w.z += n[5].fbm(t * 4 + 7) * 0.003;
      target = _w;
      this.tubeQ.slerp(this.qPour, 1 - Math.exp(-6 * dt));
    }
    const prevN = _a.copy(this.tubeSpring.x);
    this.tubeSpring.update(target, dt);
    this.nozzleVel.subVectors(this.tubeSpring.x, prevN).divideScalar(dt);
    this.tube.position.copy(this.tubeSpring.x);
    this.tube.quaternion.copy(this.tubeQ);
    this.nozzle.copy(this.tube.position);

    // ── 압력과 흐름
    let speed = 0;
    if (this.phase === 'paste') {
      const sq = live && inp.down('squeeze') && this.used < CAPACITY;
      this.pressure = sq ? Math.min(1.6, this.pressure + 1.35 * dt) : Math.max(0, this.pressure - 2.3 * dt);
      const thr = this.plug ? 0.6 : 0.3;
      if (this.pressure > thr && this.used < CAPACITY) {
        speed = (this.pressure - thr) * 0.2;
        if (this.plug) { this.plug = false; this.burstT = 0.2; this.audio.play('squish'); this.pop(this.nozzle.clone().add(_v.set(0.03, 0.02, 0)), '뿌직!', { color: '#56c3e8', size: 32 }); this.setExpr('shock', 0.8); }
        if (this.burstT > 0) { this.burstT -= dt; speed *= 3.2; }
        this.noFlowT = 0;
        if (live && Math.random() < dt * 0.11 && this.used > 8) this.sputter();
      } else this.noFlowT += dt;
      if (this.noFlowT > 1.3) this.plug = true;
      if (!this.head) this.spawnHead();
      // 짜기를 멈추고 잠시 지나면 주둥이에서 '뚝' 끊긴다
      const hl = this.head.prevLink;
      if (hl && !hl.broken && this.noFlowT > 0.45 && (this.noFlowT > 0.9 || this.nozzleVel.length() > 0.12)) {
        hl.broken = true; this.head.prevLink = null;
        this.verlet.links.forEach((l) => { if (l.bend && l.b === this.head) l.broken = true; });
        this.audio.play('squish', { vol: 0.2 });
      }
    }
    this.tubeBody.scale.set(1 - this.pressure * 0.12, 1, 1 - this.pressure * 0.18);
    this.rightHand.scale.setScalar(0.95 - this.pressure * 0.03);

    // ── 물리 (작은 스텝)
    const steps = 4, h = this.h = dt / steps;
    for (let s = 0; s < steps; s++) {
      if (this.head) this.head.pin(_v.copy(this.nozzle).addScaledVector(this.tubeSpring.v, h * s));
      if (speed > 0) {
        this.flowAcc += speed * h;
        while (this.flowAcc >= PD && this.used < CAPACITY) { this.flowAcc -= PD; this.extrude(speed); }
      }
      // 칫솔에 붙은 치약은 칫솔을 따라간다
      for (const q of this.verlet.ps) {
        if (q.state === 'brush') {
          q.p.copy(q.local).applyMatrix4(_m); q.prev.copy(q.p);
          if (Math.abs(bp.roll) > 0.72 && Math.random() < h * 1.5) { q.w = 1; q.state = 'free'; this.audio.play('splat', { vol: 0.2 }); }
        }
      }
      this.verlet.step(h);
    }
    // 정리
    if (this.verlet.links.some((l) => l.broken)) this.verlet.clearBroken();
    if (this.verlet.ps.some((q) => !q.alive)) {
      this.verlet.ps = this.verlet.ps.filter((q) => q.alive);
      this.verlet.links = this.verlet.links.filter((l) => l.a.alive && l.b.alive);
    }

    // ── 판정
    const bins = new Array(BINS).fill(false);
    let onBrush = 0, free = 0;
    for (const q of this.verlet.ps) {
      if (q.state === 'brush') { onBrush++; const b = Math.floor(((q.local.x + BRISTLE.x) / (2 * BRISTLE.x)) * BINS); if (b >= 0 && b < BINS) bins[b] = true; }
      else if (q.w > 0 && q.p.distanceTo(q.prev) / this.h > 0.05) free++;   // 아직 움직이는 치약
    }
    this.coverage = bins.filter(Boolean).length / BINS;
    this.onBrush = onBrush;
    if (this.phase === 'paste') {
      this.ui.meter('cover', this.coverage, { good: this.coverage >= 0.8 });
      this.ui.meter('left', 1 - this.used / CAPACITY, { warn: this.used > CAPACITY * 0.8 });
      this.ui.meter('waste', `${Math.round((this.wasted || 0) * PD * 100)}cm`);
    }
    if (live && this.phase === 'paste') {
      if (this.coverage >= 0.8 && this.noFlowT > 0.7 && free === 0) this.finish();
      else if (this.coverage >= 0.8 && this.noFlowT > 2.5 && free > 0 && !this.hinted) { this.hinted = true; this.say('튜브를 쓱 들어서 끊어야지', 2); }
      else if (this.used >= CAPACITY && free === 0 && this.coverage < 0.8) this.fail('치약을 끝까지 다 짰다.<br>칫솔엔 조금, 세면대엔 잔뜩.', { icon: '🧴', comment: `칫솔모 ${Math.round(this.coverage * 100)}% 덮음. 튜브를 칫솔 방향으로 천천히 움직이며 짜 보세요.` });
    }

    this.updateFace(dt);
    this.render(dt);
  }

  updateCap(dt) {
    // 마우스(손가락) 움직임의 회전 방향을 누적한다
    const d = this.input.aimDelta, asp = innerWidth / innerHeight;
    const dx = d.x * asp, dy = d.y;
    const len = Math.hypot(dx, dy);
    if (len > 0.004) {
      const dir = Math.atan2(dy, dx);
      if (this.lastDir !== null) {
        let ch = dir - this.lastDir;
        while (ch > Math.PI) ch -= Math.PI * 2;
        while (ch < -Math.PI) ch += Math.PI * 2;
        if (Math.abs(ch) < 1.3) {
          const turns = 2.2;
          this.capProg = clamp(this.capProg + ch / (Math.PI * 2 * turns), 0, 1);
          this.capAngle += ch;
          this.tickAcc += ch;
          if (Math.abs(this.tickAcc) > 0.5) { this.tickAcc = 0; this.audio.play(ch > 0 ? 'tick' : 'click', { vol: 0.8 }); }
          if (ch < 0 && this.capProg <= 0.001 && Math.random() < 0.03) { this.pop(this.tube.position.clone().add(_v.set(-0.05, 0.02, 0.03)), '꽉!', { color: '#ff7a59', size: 30 }); this.say('반대야 반대!', 1.2); }
        }
      }
      this.lastDir = dir;
    }
    this.cap.rotation.y = -this.capAngle * 0.6;
    this.cap.position.y = 0.006 - this.capProg * 0.006;
    this.ui.meter('cap', this.capProg, { good: this.capProg > 0.95 });
    if (this.capProg >= 1) this.popCap();
  }

  popCap() {
    this.phase = 'paste';
    this.audio.play('pop');
    const wp = new THREE.Vector3(); this.cap.getWorldPosition(wp);
    this.tube.remove(this.cap); this.scene.add(this.cap); this.cap.position.copy(wp);
    this.capBody = { v: new THREE.Vector3(rand(-0.2, 0.2), 0.6, rand(0, 0.2)), w: rand(-15, 15), rolled: 0 };
    this.pop(wp, '퐁!', { color: '#ff6b6b', size: 36, cls: 'big' });
    this.say('열렸다! 이제 짜기만 하면…', 1.8);
    this.ui.setMeters([
      { id: 'cover', label: '🪥 칫솔모 덮기 (80%↑)', band: [0.8, 1], color: '#3bb3c7' },
      { id: 'left', label: '🧴 치약 남은 양', color: '#9ad0ff' },
      { id: 'waste', label: '🗑 버린 치약', kind: 'text' },
    ]);
    this.ui.meter('left', 1); this.ui.meter('waste', '0cm');
    this.input.showReticle(true);
    this.input.resetAim(0.05, -0.05);
    this.onInputMode();
  }

  stepCap(dt) {
    const b = this.capBody, c = this.cap;
    if (!b || b.gone) return;
    b.v.y -= 9.8 * dt;
    c.position.addScaledVector(b.v, dt);
    c.rotation.x += b.w * dt; c.rotation.z += b.w * 0.6 * dt;
    const dx = c.position.x - BOWL.x, dz = (c.position.z - BOWL.z) / BOWL.zs, r = Math.hypot(dx, dz);
    if (r < BOWL.r) {
      const ys = COUNTER + 0.012 + BOWL.depth * (r / BOWL.r) ** 2 + 0.01;
      if (c.position.y < ys) {
        c.position.y = ys;
        if (b.v.y < -0.4) this.audio.play('tick', { vol: 1.5 });
        b.v.y *= -0.3;
        // 그릇 경사를 따라 가운데로 굴러간다
        b.v.x += -dx * 9 * dt; b.v.z += -dz * 9 * dt;
        b.v.x *= 0.985; b.v.z *= 0.985;
        b.rolled += dt;
        if (r < 0.022 && b.rolled > 0.3) {
          b.gone = true; c.visible = false;
          this.audio.play('plop');
          this.pop(c.position, '퐁당', { color: '#9ad0ff', size: 28 });
          this.after(0.6, () => this.say('…뚜껑은 배수구로 떠났다', 1.8));
          this.capLost = true;
        }
      }
    } else if (c.position.y < COUNTER + 0.012) { c.position.y = COUNTER + 0.012; b.v.multiplyScalar(0.4); b.v.y = Math.abs(b.v.y) * 0.3; }
  }

  finish() {
    const t = this.time, w = Math.round((this.wasted || 0) * PD * 100);
    const big = this.onBrush > 34;
    const stars = t <= 22 && w <= 6 && !big ? 3 : t <= 45 && w <= 20 ? 2 : 1;
    const comment = big ? '치약 산을 쌓았습니다. 입안이 상쾌함 200%가 아니라 2000%.'
      : this.sputters ? '거울에 튄 치약은 내일의 내가 닦을 겁니다.'
        : this.capLost ? '뚜껑은 배수구로 떠났습니다. 치약은 이제 매일 열려 있겠네요.'
          : '광고에 나오는 그 모양이네요! 사진 찍어 두세요.';
    this.setExpr('happy', 5);
    this.win({
      stars, comment, title: '치약 성공!',
      stats: [`칫솔모 ${Math.round(this.coverage * 100)}%`, `버린 치약 ${w}cm`, `푸슉 ${this.sputters}번`, `하품 ${this.yawns}번`, this.capLost ? '뚜껑 실종' : '뚜껑 무사'],
    });
  }

  updateFace(dt) {
    // 카메라(눈) 위치에 얼굴을 붙인다 → 거울에만 보인다
    this.face.position.copy(this.camera.position).add(_v.set(0, -0.01, 0.07));
    this.face.rotation.set(0, Math.sin(this.clock * 0.6) * 0.06, Math.sin(this.clock * 0.4) * 0.04);
    if (this.exprT > 0) { this.exprT -= dt; if (this.exprT <= 0) this.expr = 'sleepy'; }
    const open = this.expr === 'shock' ? 1 : this.expr === 'happy' ? 0.75 : this.expr === 'yawn' ? 0.05 : 0.3 + Math.sin(this.clock * 0.5) * 0.08;
    for (const l of this.lids) {
      l.rotation.x = damp(l.rotation.x, -Math.PI / 2 + (1 - open) * 1.4 - 0.1, 10, dt);
    }
    const ms = this.expr === 'shock' ? [1.3, 1.6] : this.expr === 'yawn' ? [1.6, 2.6] : this.expr === 'happy' ? [1.4, 0.5] : [0.8, 0.6];
    this.mouth.scale.x = damp(this.mouth.scale.x, ms[0], 10, dt);
    this.mouth.scale.y = damp(this.mouth.scale.y, ms[1], 10, dt);
  }

  // ───────────────────────── 그리기 ─────────────────────────
  render(dt) {
    this.stepCap(dt);
    // 치약 줄: 연결된 덩어리마다 관 하나
    const ps = this.verlet.ps;
    const next = new Map();
    const hasPrev = new Set();
    for (const l of this.verlet.links) { if (l.broken || l.bend) continue; next.set(l.a, l.b); hasPrev.add(l.b); }
    let ti = 0, bi = 0;
    const tmp = new THREE.Matrix4(), q0 = new THREE.Quaternion(), sc = new THREE.Vector3();
    for (const q of ps) {
      if (hasPrev.has(q)) continue;
      const chain = [q.p];
      let c = q;
      while (next.has(c) && chain.length < 130) { c = next.get(c); chain.push(c.p); }
      if (chain.length >= 2 && ti < this.tubes.length) {
        this.tubes[ti].visible = true;
        this.tubes[ti].update(chain, chain.length, (i, u) => PR * (i === 0 || i === chain.length - 1 ? 0.75 : 1));
        ti++;
      } else if (chain.length === 1 && q.state !== 'head' && bi < 60) {
        sc.setScalar(q.r * (q.kind === 'drop' ? 1 : 1.1));
        tmp.compose(q.p, q0, sc); this.blobs.setMatrixAt(bi++, tmp);
      }
    }
    for (let i = ti; i < this.tubes.length; i++) this.tubes[i].visible = false;
    this.blobs.count = bi; this.blobs.instanceMatrix.needsUpdate = true;

    // 팔
    this.leftHand.getWorldPosition(_v);
    placeBetween(this.leftArm, _v, _w.copy(_v).add(_a.set(-0.5, -0.22, 0.3)), 0.03);
    this.rightHand.getWorldPosition(_v);
    placeBetween(this.rightArm, _v, _w.copy(_v).add(_a.set(0.55, -0.12, 0.22)), 0.03);

    // 졸린 카메라
    this.camera.position.copy(this.camPos).add(_v.set(Math.sin(this.clock * 0.5) * 0.004, Math.sin(this.clock * 0.9) * 0.003, 0));
    this.camera.quaternion.copy(this.camBase);
    this.camera.rotateZ(Math.sin(this.clock * 0.37) * 0.01);
  }
}
