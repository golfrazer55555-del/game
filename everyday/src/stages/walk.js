// 08:10 출근길 — 왼발, 오른발을 따로 조종해서 빙판길을 지나 버스 타기
import * as THREE from 'three';
import { Stage } from '../engine/stage.js';
import { Verlet, Particle } from '../engine/verlet.js';
import { M, mesh, rbox, makeSneaker, SKIN } from '../engine/props.js';
import { canvasTexture, clamp, rand, choice, aimOnPlane, damp, smoothstep, FONT, roundRect, lerp } from '../engine/util.js';

const G = 9.8, H = 1.0;
const REACH = 0.8;
const GOAL_X = 13.6;
const BUS_LEAVE = 70;
const THIGH = 0.43, SHIN = 0.43, ANKLE = 0.075;
const UP = new THREE.Vector3(0, 1, 0);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4();
const V2 = THREE.Vector2;
const JOINTS = ['head', 'neck', 'chest', 'pelvis', 'shL', 'shR', 'elL', 'elR', 'haL', 'haR', 'hipL', 'hipR', 'knL', 'knR', 'ftL', 'ftR'];

function closestOnSeg(p, a, b, out) {
  const abx = b.x - a.x, aby = b.y - a.y, l2 = abx * abx + aby * aby;
  const t = l2 > 1e-8 ? clamp(((p.x - a.x) * abx + (p.y - a.y) * aby) / l2, 0, 1) : 0;
  return out.set(a.x + abx * t, a.y + aby * t);
}

export class WalkStage extends Stage {
  static meta = {
    id: 'walk', clock: '08:10', icon: '🚶', title: '출근길 걷기', sub: '오늘 아침 기온 영하 12도',
    quote: '"버스 정류장까지 15미터. 걷기만 하면 돼. 왼발, 오른발… 근데 어떻게 하는 거였지?"',
    goal: '왼발·오른발을 <b>하나씩</b> 들어서 옮기세요. 몸이 기우는 쪽으로 발을 내디뎌야 안 넘어져요. 반짝이는 곳은 <b>빙판</b>! 버스가 떠나기 전에 정류장까지.',
    controls: [
      { mouse: '마우스 이동', touch: '왼쪽 화면 끌기', desc: '발 디딜 곳 조준' },
      { mouse: '<kbd>왼쪽 클릭</kbd> 또는 <kbd>A</kbd>', touch: '<kbd>왼발</kbd> 누르고 있기', desc: '왼발 들기 → 떼면 내려놓기' },
      { mouse: '<kbd>오른쪽 클릭</kbd> 또는 <kbd>D</kbd>', touch: '<kbd>오른발</kbd> 누르고 있기', desc: '오른발 들기 → 떼면 내려놓기' },
    ],
    actions: [
      { id: 'right', label: '오른발', mouse: 2, keys: ['KeyD', 'ArrowRight', 'KeyL'] },
      { id: 'left', label: '왼발', mouse: 0, keys: ['KeyA', 'ArrowLeft', 'KeyJ'] },
    ],
    normal: 12,
    aimStart: [0.25, -0.1],
  };

  build() {
    this.baseFov = 50;
    this.scene.background = new THREE.Color(0xc9d6e6);
    this.scene.fog = new THREE.Fog(0xc9d6e6, 9, 30);
    this.scene.environmentIntensity = 0.55;
    this.audio.ambience('street');

    this.buildStreet();
    this.buildBody();
    this.buildBus();
    this.buildPigeons();
    this.buildUI3D();

    // 균형 모형 상태
    this.c = new V2(0, 0);          // 무게중심 (xz)
    this.cv = new V2(0, 0);
    this.feet = {
      L: { name: 'L', pos: new V2(0, -0.13), planted: true, lift: 0, unload: 0, slide: new V2(), ice: false, target: new V2(0, -0.13), held: false },
      R: { name: 'R', pos: new V2(0, 0.13), planted: true, lift: 0, unload: 0, slide: new V2(), ice: false, target: new V2(0, 0.13), held: false },
    };
    this.facing = 0;                 // 0 = +x
    this.hipY = 0.86;
    this.falls = 0;
    this.steps = 0;
    this.slips = 0;
    this.state = 'stand';            // stand | fall | getup | board
    this.fallT = 0;
    this.panic = 0;
    this.armPhase = 0;
    this.wobble = new V2();
    this.gust = 0; this.gustDir = 1;
    this.J = {}; for (const k of JOINTS) this.J[k] = new THREE.Vector3();
    this.pose(0);
    this.camPos = new THREE.Vector3(-2.0, 2.6, 2.6);
    this.camLook = new THREE.Vector3(1.3, 0.3, -0.2);
    this.updateCamera(1);
    this.ui.setMeters([
      { id: 'bal', label: '⚖ 기우뚱', color: '#ffb648' },
      { id: 'bus', label: '🚌 버스 출발까지', kind: 'text' },
      { id: 'dist', label: '📍 정류장까지', kind: 'text' },
      { id: 'falls', label: '🍑 엉덩방아', kind: 'text' },
    ]);
    this.ui.meter('falls', '0번');
    this.onInputMode();
  }

  onInputMode() {
    this.ui.hint(this.input.isTouch
      ? '왼쪽 끌기: 조준 · <kbd>왼발</kbd>/<kbd>오른발</kbd> 누르고 있다가 떼기'
      : '마우스: 조준 · <kbd>왼클릭</kbd> 왼발 · <kbd>오른클릭</kbd> 오른발 (A/D 도 됨) · 누른 채 옮기고 떼기');
  }

  begin() {
    super.begin();
    this.input.showReticle(false);
    this.say('정류장까지 15미터… 빙판 조심…', 2.2);
  }

  // ───────────────────────── 거리 ─────────────────────────
  buildStreet() {
    const s = this.scene;
    const pave = canvasTexture(256, 256, (c, w, h) => {
      c.fillStyle = '#8f8a86'; c.fillRect(0, 0, w, h);
      const cols = ['#b8a49a', '#a8958c', '#c2b2a8', '#9c8b84'];
      for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
        c.fillStyle = cols[(x * 3 + y * 5) % 4];
        c.fillRect(x * 64 + (y % 2) * 32 + 2, y * 32 + 2, 60, 28);
      }
    }, { repeat: [24, 3] });
    const walk = mesh(new THREE.PlaneGeometry(40, 2.5), new THREE.MeshStandardMaterial({ map: pave, roughness: 0.85 }), { cast: false });
    walk.rotation.x = -Math.PI / 2; walk.position.set(10, 0, -0.1); s.add(walk);
    // 점자 블록
    const tact = mesh(new THREE.PlaneGeometry(40, 0.3), M(0xf2c230, { rough: 0.7 }), { cast: false });
    tact.rotation.x = -Math.PI / 2; tact.position.set(10, 0.002, -0.95); s.add(tact);
    // 연석과 도로
    const curb = mesh(new THREE.BoxGeometry(40, 0.14, 0.2), M(0xc9c4bd, { rough: 0.8 }));
    curb.position.set(10, 0.0, 1.2); s.add(curb);
    const road = mesh(new THREE.PlaneGeometry(40, 8), M(0x3d4048, { rough: 0.9 }), { cast: false });
    road.rotation.x = -Math.PI / 2; road.position.set(10, -0.07, 5.3); s.add(road);
    for (let i = 0; i < 14; i++) {
      const ln = mesh(new THREE.PlaneGeometry(1.6, 0.12), M(0xf2f2f2, { rough: 0.6 }), { cast: false });
      ln.rotation.x = -Math.PI / 2; ln.position.set(-8 + i * 3, -0.068, 4.6); s.add(ln);
    }
    // 눈 더미
    const snowM = M(0xffffff, { rough: 0.95 });
    for (let i = 0; i < 24; i++) {
      const sp = mesh(new THREE.SphereGeometry(rand(0.25, 0.5), 14, 10), snowM);
      sp.scale.y = 0.35; sp.position.set(-4 + i * 1.1 + rand(-0.3, 0.3), 0.0, i % 2 ? -1.35 : 1.45 + rand(0, 0.2)); s.add(sp);
    }
    // 가게들
    const shops = [['편의점', '#2e9b5a'], ['치킨', '#e5484d'], ['PC방', '#4d4dd6'], ['약국', '#3bb273'], ['카페', '#7a4a2a'], ['떡볶이', '#ff7a59'], ['부동산', '#2f6fb0'], ['빵집', '#d99a2b']];
    for (let i = 0; i < 9; i++) {
      const [name, col] = shops[i % shops.length];
      const x = -3 + i * 3.2;
      const b = mesh(new THREE.BoxGeometry(3.1, 4.2, 1.2), M(new THREE.Color().setHSL(rand(0.05, 0.12), 0.18, rand(0.62, 0.78)), { rough: 0.9 }));
      b.position.set(x, 2.1, -2.0); s.add(b);
      const win = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.4), new THREE.MeshStandardMaterial({ color: 0xffe6b0, emissive: 0xffd28a, emissiveIntensity: 0.35, roughness: 0.2 }));
      win.position.set(x, 1.0, -1.395); s.add(win);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.6), new THREE.MeshStandardMaterial({ map: canvasTexture(512, 128, (c, w, h) => {
        c.fillStyle = col; roundRect(c, 0, 0, w, h, 18); c.fill();
        c.fillStyle = '#fff'; c.font = `84px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name, w / 2, h / 2 + 4);
      }), emissive: 0xffffff, emissiveIntensity: 0.15, roughness: 0.5 }));
      sign.position.set(x, 2.3, -1.39); s.add(sign);
    }
    // 가로등
    for (let i = 0; i < 5; i++) {
      const p = mesh(new THREE.CylinderGeometry(0.05, 0.07, 4, 10), M(0x5a6270, { metal: 0.6, rough: 0.4 }));
      p.position.set(-2 + i * 5, 2, 1.05); s.add(p);
      const hd = mesh(rbox(0.6, 0.12, 0.25, 0.04), M(0x5a6270, { metal: 0.6, rough: 0.4 })); hd.position.set(-2 + i * 5 + 0.25, 4, 1.05); s.add(hd);
    }
    // 정류장
    const st = new THREE.Group();
    const glass = new THREE.MeshStandardMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.35, roughness: 0.05 });
    const back = mesh(new THREE.BoxGeometry(2.6, 2.1, 0.04), glass); back.position.set(0, 1.25, -0.3); st.add(back);
    const roof = mesh(rbox(2.9, 0.1, 1.0, 0.03), M(0x2f6fb0, { rough: 0.4 })); roof.position.set(0, 2.35, 0.1); st.add(roof);
    for (const x of [-1.3, 1.3]) { const pl = mesh(new THREE.BoxGeometry(0.08, 2.35, 0.08), M(0x9aa4b2, { metal: 0.6 })); pl.position.set(x, 1.17, -0.3); st.add(pl); }
    const bench = mesh(rbox(1.6, 0.06, 0.35, 0.02), M(0xc89a6a)); bench.position.set(0, 0.45, -0.12); st.add(bench);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.5), new THREE.MeshStandardMaterial({ map: canvasTexture(256, 128, (c, w, h) => {
      c.fillStyle = '#2f6fb0'; roundRect(c, 0, 0, w, h, 14); c.fill();
      c.fillStyle = '#fff'; c.font = `44px ${FONT}`; c.textAlign = 'center'; c.fillText('🚌 정류장', w / 2, 62); c.font = `30px ${FONT}`; c.fillText('143 · 472', w / 2, 104);
    }), emissive: 0xffffff, emissiveIntensity: 0.2 }));
    sign.position.set(0, 2.0, 0.65); st.add(sign);
    const pole = mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 8), M(0x9aa4b2)); pole.position.set(0, 1.0, 0.65); st.add(pole);
    st.position.set(GOAL_X + 1.0, 0, 0.6); st.rotation.y = 0; s.add(st);
    const goal = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.2), new THREE.MeshBasicMaterial({ color: 0x3bb273, transparent: true, opacity: 0.25, depthWrite: false }));
    goal.rotation.x = -Math.PI / 2; goal.position.set(GOAL_X + 0.8, 0.004, 0.0); s.add(goal);
    this.goalMark = goal;

    // 빙판
    this.ices = [];
    const iceTex = canvasTexture(128, 128, (c, w, h) => {
      const g = c.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(230,245,255,0.95)'); g.addColorStop(0.8, 'rgba(200,230,255,0.8)'); g.addColorStop(1, 'rgba(200,230,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 2;
      for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(rand(20, 108), rand(20, 108)); c.lineTo(rand(20, 108), rand(20, 108)); c.stroke(); }
    });
    const iceMat = new THREE.MeshStandardMaterial({ map: iceTex, transparent: true, roughness: 0.04, metalness: 0.35, depthWrite: false, envMapIntensity: 2 });
    const spots = [[2.6, -0.1], [5.2, 0.35], [7.6, -0.4], [9.6, 0.2], [11.8, -0.15]];
    for (const [x, z] of spots) {
      const rx = rand(0.55, 0.85), rz = rand(0.4, 0.65);
      const ice = new THREE.Mesh(new THREE.CircleGeometry(1, 28), iceMat);
      ice.rotation.x = -Math.PI / 2; ice.position.set(x + rand(-0.3, 0.3), 0.003, z); ice.scale.set(rx, rz, 1);
      s.add(ice);
      this.ices.push({ x: ice.position.x, z, rx: rx * 0.85, rz: rz * 0.85 });
    }

    // 눈 내림
    const n = 1400, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = rand(-6, 6); pos[i * 3 + 1] = rand(0, 6); pos[i * 3 + 2] = rand(-4, 5); }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.snow = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.035, transparent: true, opacity: 0.9, depthWrite: false }));
    this.snow.frustumCulled = false;
    s.add(this.snow);

    // 빛
    const sun = this.sun = new THREE.DirectionalLight(0xfff2e0, 2.0);
    sun.position.set(-3, 7, 4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera; sc.left = -4; sc.right = 4; sc.top = 4; sc.bottom = -4; sc.near = 1; sc.far = 20;
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
    s.add(sun, sun.target);
    s.add(new THREE.HemisphereLight(0xdde8ff, 0x7a7068, 1.3));
  }

  onIce(p) {
    for (const i of this.ices) { const dx = (p.x - i.x) / i.rx, dz = (p.y - i.z) / i.rz; if (dx * dx + dz * dz < 1) return true; }
    return false;
  }

  // ───────────────────────── 몸 ─────────────────────────
  buildBody() {
    const g = this.body = new THREE.Group();
    const coatTex = canvasTexture(64, 256, (c, w, h) => {
      c.fillStyle = '#2b2f45'; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(0,0,0,.35)'; for (let y = 0; y < h; y += 26) c.fillRect(0, y, w, 3);
      c.fillStyle = 'rgba(255,255,255,.06)'; for (let y = 8; y < h; y += 26) c.fillRect(0, y, w, 8);
    });
    coatTex.wrapS = coatTex.wrapT = THREE.RepeatWrapping;
    const coat = new THREE.MeshStandardMaterial({ map: coatTex, roughness: 0.55 });
    const coatPlain = M(0x2b2f45, { rough: 0.55 });
    const jeans = M(0x3d5a8a, { rough: 0.8 });
    const skin = M(SKIN, { rough: 0.6 });
    const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 14);
    const add = (geo, mat) => { const m = mesh(geo, mat); g.add(m); return m; };
    this.parts = {
      coat: add(new THREE.CylinderGeometry(0.19, 0.24, 1, 22), coat),
      shoulders: add(new THREE.SphereGeometry(0.2, 20, 14), coatPlain),
      hood: add(new THREE.TorusGeometry(0.12, 0.06, 10, 20), coatPlain),
      scarf: add(new THREE.TorusGeometry(0.1, 0.045, 10, 20), M(0xe5484d, { rough: 0.9 })),
      upL: add(unitCyl, coatPlain), upR: add(unitCyl, coatPlain),
      loL: add(unitCyl, coatPlain), loR: add(unitCyl, coatPlain),
      elL: add(new THREE.SphereGeometry(0.065, 12, 8), coatPlain), elR: add(new THREE.SphereGeometry(0.065, 12, 8), coatPlain),
      mitL: add(new THREE.SphereGeometry(0.06, 12, 10), M(0xffb648, { rough: 0.9 })), mitR: add(new THREE.SphereGeometry(0.06, 12, 10), M(0xffb648, { rough: 0.9 })),
      thL: add(unitCyl, jeans), thR: add(unitCyl, jeans),
      shinL: add(unitCyl, jeans), shinR: add(unitCyl, jeans),
      knL: add(new THREE.SphereGeometry(0.068, 12, 8), jeans), knR: add(new THREE.SphereGeometry(0.068, 12, 8), jeans),
    };
    // 머리
    const head = this.head = new THREE.Group();
    head.add(mesh(new THREE.SphereGeometry(0.125, 24, 18), skin));
    const beanie = mesh(new THREE.SphereGeometry(0.13, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), M(0xff7a59, { rough: 0.95 }));
    beanie.position.y = 0.025; head.add(beanie);
    const brim = mesh(new THREE.TorusGeometry(0.12, 0.022, 8, 24), M(0xffd0c0, { rough: 0.95 })); brim.rotation.x = Math.PI / 2; brim.position.y = 0.045; head.add(brim);
    const pom = mesh(new THREE.SphereGeometry(0.045, 12, 10), M(0xffffff, { rough: 1 })); pom.position.y = 0.17; head.add(pom);
    this.eyes = [];
    for (const z of [-1, 1]) {
      const e = mesh(new THREE.SphereGeometry(0.022, 12, 10), M(0xffffff, { rough: 0.2 })); e.position.set(0.11, 0.0, z * 0.045); head.add(e);
      const p = mesh(new THREE.SphereGeometry(0.011, 10, 8), M(0x111111)); p.position.set(0.13, 0.0, z * 0.045); head.add(p);
      this.eyes.push(e, p);
    }
    const blush = M(0xff9aa2, { rough: 1 });
    for (const z of [-1, 1]) { const b = mesh(new THREE.SphereGeometry(0.02, 10, 8), blush); b.scale.set(0.4, 0.7, 1); b.position.set(0.112, -0.035, z * 0.07); head.add(b); }
    this.mouth = mesh(new THREE.TorusGeometry(0.018, 0.006, 8, 14), M(0x7a2a2a)); this.mouth.position.set(0.12, -0.055, 0); this.mouth.rotation.y = Math.PI / 2; head.add(this.mouth);
    const breath = this.breath = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
    breath.position.set(0.2, -0.05, 0); head.add(breath);
    g.add(head);
    // 신발
    this.shoeL = makeSneaker(0xff7a59); this.shoeR = makeSneaker(0xff7a59);
    this.shoeL.scale.setScalar(0.95); this.shoeR.scale.setScalar(0.95);
    g.add(this.shoeL, this.shoeR);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.scene.add(g);
  }

  // ───────────────────────── 버스 ─────────────────────────
  buildBus() {
    const b = this.bus = new THREE.Group();
    const blue = M(0x2f7de1, { rough: 0.35, metal: 0.2 });
    const body = mesh(rbox(9, 2.6, 2.4, 0.25), blue); body.position.y = 1.65; b.add(body);
    const side = canvasTexture(1024, 256, (c, w, h) => {
      c.fillStyle = '#2f7de1'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#1b2a40'; for (let i = 0; i < 6; i++) c.fillRect(30 + i * 165, 30, 145, 110);
      c.fillStyle = '#fff'; c.fillRect(0, 170, w, 16);
      c.font = `64px ${FONT}`; c.fillText('143', 40, 240); c.font = `40px ${FONT}`; c.fillText('간선버스', 180, 236);
    });
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 2.2), new THREE.MeshStandardMaterial({ map: side, roughness: 0.3 }));
    panel.position.set(0, 1.75, -1.21); panel.rotation.y = Math.PI; b.add(panel);
    const door = this.busDoor = mesh(new THREE.BoxGeometry(1.0, 2.0, 0.05), M(0x1b2a40, { rough: 0.2 }));
    door.position.set(2.6, 1.35, -1.23); b.add(door);
    const front = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.4), M(0x1b2a40, { rough: 0.1 })); front.position.set(4.51, 2.1, 0); front.rotation.y = Math.PI / 2; b.add(front);
    for (const x of [-3, 3]) for (const z of [-1.15, 1.15]) {
      const wh = mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 18), M(0x222222)); wh.rotation.x = Math.PI / 2; wh.position.set(x, 0.45, z); b.add(wh);
    }
    b.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    b.position.set(-40, -0.07, 2.6);
    this.scene.add(b);
    this.busState = 'away';
    this.busEngine = this.loop('engine');
  }

  // ───────────────────────── 비둘기 ─────────────────────────
  buildPigeons() {
    this.pigeons = [];
    const grey = M(0x8a93a6, { rough: 0.8 }), neck = M(0x5b8a7a, { rough: 0.3, metal: 0.4 }), dark = M(0x4a5060, { rough: 0.8 });
    for (let i = 0; i < 6; i++) {
      const p = new THREE.Group();
      const body = mesh(new THREE.SphereGeometry(0.1, 14, 10), grey); body.scale.set(1.3, 0.85, 0.9); body.position.y = 0.12; p.add(body);
      const hd = new THREE.Group(); hd.position.set(0.11, 0.2, 0);
      hd.add(mesh(new THREE.SphereGeometry(0.05, 12, 10), dark));
      const nk = mesh(new THREE.SphereGeometry(0.055, 12, 10), neck); nk.position.set(-0.03, -0.04, 0); hd.add(nk);
      const bk = mesh(new THREE.ConeGeometry(0.012, 0.04, 8), M(0xe8c070)); bk.rotation.z = -Math.PI / 2; bk.position.set(0.06, 0, 0); hd.add(bk);
      for (const z of [-1, 1]) { const e = mesh(new THREE.SphereGeometry(0.009, 8, 6), M(0xff7a2a)); e.position.set(0.035, 0.015, z * 0.03); hd.add(e); }
      p.add(hd);
      const wings = [];
      for (const z of [-1, 1]) { const w = mesh(new THREE.SphereGeometry(0.1, 10, 8), dark); w.scale.set(1, 0.25, 0.6); w.position.set(-0.02, 0.14, z * 0.07); p.add(w); wings.push(w); }
      const tail = mesh(new THREE.BoxGeometry(0.1, 0.02, 0.07), dark); tail.position.set(-0.15, 0.1, 0); tail.rotation.z = 0.3; p.add(tail);
      p.position.set(rand(1.5, 13), 0, rand(-0.9, 0.8));
      p.rotation.y = rand(0, Math.PI * 2);
      p.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      this.scene.add(p);
      this.pigeons.push({ g: p, hd, wings, state: 'walk', t: rand(0, 3), dir: rand(0, 6.28), vy: 0, home: p.position.clone() });
    }
  }

  buildUI3D() {
    const ring = (r, col, op) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(r * 0.8, r, 32), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.renderOrder = 3; this.scene.add(m); return m;
    };
    this.aimRing = ring(0.13, 0xffffff, 0.9);
    this.reachRing = ring(REACH, 0xffffff, 0.18);
    this.comDot = new THREE.Mesh(new THREE.CircleGeometry(0.07, 20), new THREE.MeshBasicMaterial({ color: 0x3bb273, transparent: true, opacity: 0.75, depthWrite: false }));
    this.comDot.rotation.x = -Math.PI / 2; this.comDot.renderOrder = 3; this.scene.add(this.comDot);
    const lg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.supLine = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xffe17a, transparent: true, opacity: 0.85 }));
    this.scene.add(this.supLine);
    this.ghost = makeSneaker(0xffffff);
    this.ghost.traverse((o) => { if (o.isMesh) { o.material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }); o.castShadow = false; } });
    this.scene.add(this.ghost);
  }

  // ───────────────────────── 균형 물리 ─────────────────────────
  support(out) {
    const L = this.feet.L, R = this.feet.R;
    const lp = L.planted && L.unload < 1, rp = R.planted && R.unload < 1;
    if (lp && rp) return { n: 2, S: closestOnSeg(this.c, L.pos, R.pos, out) };
    if (lp) return { n: 1, S: out.copy(L.pos), foot: L };
    if (rp) return { n: 1, S: out.copy(R.pos), foot: R };
    return { n: 0, S: out.copy(this.c) };
  }

  stepBalance(h) {
    const L = this.feet.L, R = this.feet.R;
    const S = new V2(); const sup = this.support(S);
    const c = this.c, v = this.cv;
    let B, kp, kd;
    if (sup.n === 2) {
      const mid = new V2().addVectors(L.pos, R.pos).multiplyScalar(0.5);
      B = new V2().lerpVectors(S, mid, 0.5);
      // 한 발에서 힘을 빼는 중이면 다른 발 위로 체중 이동
      kp = 15; kd = 5.5;
      for (const [f, o] of [[L, R], [R, L]]) if (f.unload > 0) { B.lerp(o.pos, Math.min(1, f.unload * 1.3)); kp = 32; kd = 9; }
    } else if (sup.n === 1) { B = S.clone(); kp = 6.8; kd = 2.2; } else { B = c.clone(); kp = 0; kd = 0; }
    const ax = (G / H) * (c.x - S.x) + kp * (B.x - c.x) - kd * v.x + this.wobble.x;
    const az = (G / H) * (c.y - S.y) + kp * (B.y - c.y) - kd * v.y + this.wobble.y;
    v.x += ax * h; v.y += az * h;
    c.x += v.x * h; c.y += v.y * h;
    // 빙판 위에 디딘 발은 미끄러진다: 몸 반대쪽으로
    for (const f of [L, R]) {
      if (!f.planted) continue;
      f.ice = this.onIce(f.pos);
      if (f.ice) {
        const dx = f.pos.x - c.x, dz = f.pos.y - c.y, d = Math.hypot(dx, dz) || 1;
        const load = sup.n === 1 ? 1.4 : 0.8;
        f.slide.x += ((dx / d) * 1.1 * load + rand(-0.6, 0.6)) * h;
        f.slide.y += ((dz / d) * 1.1 * load + rand(-0.6, 0.6)) * h;
        f.slide.multiplyScalar(Math.exp(-0.5 * h));
        if (!f.slipSaid && f.slide.length() > 0.25) { f.slipSaid = true; this.slips++; this.audio.play('slip'); this.pop(this.footWorld(f), choice(['미끄덩!', '어어어?!', '쭈욱']), { color: '#9ad0ff', size: 32 }); }
      } else { f.slide.multiplyScalar(Math.exp(-25 * h)); f.slipSaid = false; }
      f.pos.addScaledVector(f.slide, h);
    }
    this.lastSup = sup; this.lastS = S;
  }

  footWorld(f) { return new THREE.Vector3(f.pos.x, 0.1, f.pos.y); }

  checkFall() {
    const sup = this.lastSup, S = this.lastS;
    const L = this.feet.L, R = this.feet.R;
    const off = Math.hypot(this.c.x - S.x, this.c.y - S.y);
    const lim = sup.n === 2 ? 0.44 : 0.38;
    this.danger = clamp(off / lim, 0, 1);
    if (off > lim) { this.fall(new V2(this.c.x - S.x, this.c.y - S.y).normalize(), sup.n === 2 && (L.ice || R.ice) ? '빙판에서 미끄러졌다' : '균형을 잃었다'); return; }
    const span = L.pos.distanceTo(R.pos);
    if (L.planted && R.planted && span > 1.2) { this.fall(new V2(rand(-1, 1), rand(-1, 1)).normalize(), '다리가 찢어졌다', true); return; }
  }

  fall(dir, why, split = false) {
    if (this.state !== 'stand') return;
    this.state = 'fall'; this.fallT = 0; this.falls++;
    this.ui.meter('falls', `${this.falls}번`, { warn: this.falls >= 3 });
    this.audio.play('whoosh');
    this.after(0.45, () => { this.audio.play('thud'); this.shake(0.55); });
    this.pop(new THREE.Vector3(this.c.x, 1.9, this.c.y), choice(['으아악!', '꽈당!', '엉덩방아!', '아이고!']), { color: '#ff7a59', size: 42, cls: 'big' });
    this.say(choice([`${why}… 아무도 안 봤겠지?`, '괜찮아요… 괜찮습니다…', '롱패딩이 쿠션이 되어 줬다', '(지나가던 비둘기가 쳐다본다)']), 2.4);
    this.makeRagdoll(dir, split);
    for (const f of Object.values(this.feet)) { f.held = false; }
  }

  makeRagdoll(dir, split) {
    const v = this.rag = new Verlet();
    v.gravity.set(0, -G, 0); v.damping = 0.99; v.iterations = 10;
    const P = {};
    const r = { head: 0.13, chest: 0.17, pelvis: 0.16, neck: 0.08 };
    const vel = new THREE.Vector3(this.cv.x, 0, this.cv.y);
    for (const k of JOINTS) {
      P[k] = v.add(new Particle(this.J[k], r[k] ?? 0.06, 1));
      const up = this.J[k].y;
      // 윗몸은 넘어지는 쪽으로, 발은 반대로
      const push = new THREE.Vector3(dir.x, 0, dir.y).multiplyScalar(k.startsWith('ft') ? -0.9 : up * 1.5);
      if (split && k.startsWith('ft')) push.set(0, 0, k === 'ftL' ? -1.2 : 1.2);
      P[k].setVelocity(push.add(vel), 1 / 240);
    }
    const L = (a, b, k = 1) => v.link(P[a], P[b], k);
    [['head', 'neck'], ['neck', 'chest'], ['chest', 'pelvis'], ['shL', 'chest'], ['shR', 'chest'], ['shL', 'shR'], ['shL', 'neck', 0.6], ['shR', 'neck', 0.6],
      ['hipL', 'pelvis'], ['hipR', 'pelvis'], ['hipL', 'hipR'], ['shL', 'hipL'], ['shR', 'hipR'], ['shL', 'hipR', 0.8], ['shR', 'hipL', 0.8], ['head', 'chest', 0.4],
      ['shL', 'elL'], ['elL', 'haL'], ['shR', 'elR'], ['elR', 'haR'], ['hipL', 'knL'], ['knL', 'ftL'], ['hipR', 'knR'], ['knR', 'ftR']].forEach(([a, b, k]) => L(a, b, k ?? 1));
    v.collide = (q) => { if (q.p.y < q.r) { q.p.y = q.r; q.prev.x += (q.p.x - q.prev.x) * 0.15; q.prev.z += (q.p.z - q.prev.z) * 0.15; } };
    this.ragP = P;
  }

  getUp() {
    // 넘어진 자리에서 다시 일어선다
    const p = this.ragP.pelvis.p;
    this.c.set(p.x, clamp(p.z, -0.9, 0.9)); this.cv.set(0, 0);
    this.feet.L.pos.set(p.x, this.c.y - 0.13); this.feet.R.pos.set(p.x, this.c.y + 0.13);
    for (const f of Object.values(this.feet)) { f.planted = true; f.lift = 0; f.unload = 0; f.slide.set(0, 0); f.held = false; }
    this.state = 'getup'; this.fallT = 0;
    this.from = {}; for (const k of JOINTS) this.from[k] = this.J[k].clone();
    this.audio.play('boing');
  }

  // ───────────────────────── 매 프레임 ─────────────────────────
  update(dt) {
    const inp = this.input, live = this.playing && !this.over;
    const busLeft = BUS_LEAVE - this.time;

    if (this.state === 'stand') {
      // 조준점 (땅)
      aimOnPlane(this.camera, inp.aim, UP, _v.set(0, 0, 0), _w);
      this.aim = new V2(_w.x, _w.z);
      for (const [id, f, o] of [['left', this.feet.L, this.feet.R], ['right', this.feet.R, this.feet.L]]) {
        const want = live && inp.down(id);
        if (want && !f.held && o.planted && o.unload === 0 && f.planted) { f.held = true; f.unload = 0.001; }
        if (!want && f.held) {
          f.held = false;
          if (!f.planted) this.plant(f, o);
          else f.unload = 0;
        }
      }
    }

    // 칼바람
    this.gustT = (this.gustT ?? rand(8, 11)) - (live ? dt : 0);
    if (this.gustT <= 0) {
      this.gustT = rand(9, 14); this.gust = 1.3; this.gustDir = Math.random() < 0.5 ? -1 : 1;
      this.windLoop = this.windLoop || this.loop('wind');
      this.say(choice(['칼바람!!', '으으 바람…', '날아가겠다!']), 1.4);
    }
    if (this.gust > 0) this.gust -= dt;
    if (this.windLoop) this.windLoop.set(this.gust > 0 ? 0.25 * Math.sin((1 - this.gust / 1.3) * Math.PI) : 0);
    const steps = 4, h = dt / steps;
    if (this.state === 'stand') {
      for (let s = 0; s < steps; s++) {
        for (const [f, o] of [[this.feet.L, this.feet.R], [this.feet.R, this.feet.L]]) {
          if (f.held && f.planted) {
            f.unload = Math.min(1, f.unload + h / 0.5);
            const over = Math.hypot(this.c.x - o.pos.x, this.c.y - o.pos.y) < 0.09;
            if (f.unload >= 1 || (f.unload > 0.25 && over)) { f.planted = false; f.unload = 1; f.lift = 0; this.audio.play('step', { vol: 0.4 }); }
          }
          if (!f.planted) {
            // 들린 발은 조준점으로 (닿는 범위 안에서)
            const tgt = f.target.copy(this.aim || f.pos);
            const dx = tgt.x - this.c.x, dz = tgt.y - this.c.y, d = Math.hypot(dx, dz);
            if (d > REACH) tgt.set(this.c.x + (dx / d) * REACH, this.c.y + (dz / d) * REACH);
            const mx = tgt.x - f.pos.x, mz = tgt.y - f.pos.y, md = Math.hypot(mx, mz), sp = 2.6 * h;
            if (md > sp) f.pos.add(new V2(mx / md * sp, mz / md * sp)); else f.pos.copy(tgt);
            f.lift = Math.min(1, f.lift + h * 7);
          }
        }
        const gust = this.gust > 0 ? Math.sin((1 - this.gust / 1.3) * Math.PI) * 1.1 : 0;
        this.wobble.set(Math.sin(this.clock * 1.7) * 0.15 + gust * 0.3, Math.sin(this.clock * 2.3 + 1) * 0.15 + gust * this.gustDir);
        this.stepBalance(h);
      }
      if (live) this.checkFall();
    } else if (this.state === 'fall') {
      this.fallT += dt;
      for (let s = 0; s < steps; s++) this.rag.step(h);
      for (const k of JOINTS) this.J[k].copy(this.ragP[k].p);
      if (this.fallT > 2.1 && live) this.getUp();
    } else if (this.state === 'getup') {
      this.fallT += dt;
      const k = smoothstep(0, 0.6, this.fallT);
      this.pose(dt, true);
      for (const j of JOINTS) this.J[j].lerpVectors(this.from[j], this.J[j], k);
      if (this.fallT > 0.6) { this.state = 'stand'; this.say(choice(['다시 가자…', '하나, 둘…', '이번엔 진짜 조심']), 1.4); }
    }
    if (this.state === 'stand') this.pose(dt);

    // 도착?
    if (live && this.state === 'stand' && this.c.x > GOAL_X && Math.abs(this.c.y) < 1.1) {
      if (this.busState === 'waiting' || this.busState === 'arriving') this.board();
      else if (this.busState === 'away') { this.board(); }
    }
    this.updateBus(dt, busLeft);
    this.updatePigeons(dt);

    // HUD
    if (live) {
      this.ui.meter('bal', this.state === 'stand' ? this.danger || 0 : 1, { warn: (this.danger || 0) > 0.7, color: (this.danger || 0) > 0.7 ? '#e5484d' : '#ffb648' });
      this.ui.meter('bus', busLeft > 0 ? `${Math.ceil(busLeft)}초` : '떠남', { warn: busLeft < 12 });
      this.ui.meter('dist', `${Math.max(0, GOAL_X - this.c.x).toFixed(1)}m`);
      if (busLeft <= 0 && this.state !== 'board') this.missBus();
      if (this.state === 'board') this.ui.meter('dist', '도착!');
    }

    this.render(dt);
  }

  plant(f, o) {
    f.planted = true; f.unload = 0; f.lift = 0;
    this.steps++;
    this.audio.play('step', { vol: 1, pan: clamp((f.pos.y - this.c.y) * 2, -1, 1) });
    // 다리 꼬임: 왼발이 오른발보다 오른쪽(+z)에 디뎌짐
    const L = this.feet.L.pos, R = this.feet.R.pos;
    if (L.y - R.y > 0.06) { this.fall(new V2(rand(-0.5, 0.5), f === this.feet.L ? 1 : -1).normalize(), '다리가 꼬였다'); return; }
    if (this.onIce(f.pos)) this.pop(this.footWorld(f), '반짝…?', { color: '#bfe6ff', size: 24 });
    // 비둘기 밟기
    for (const p of this.pigeons) {
      if (p.state !== 'walk') continue;
      const d = Math.hypot(p.g.position.x - f.pos.x, p.g.position.z - f.pos.y);
      if (d < 0.22) {
        this.audio.play('coo', { vol: 2 }); this.audio.play('flap');
        this.pop(p.g.position.clone().add(_v.set(0, 0.4, 0)), '꾸룩!!', { color: '#fff', size: 34, cls: 'big' });
        this.cv.x += rand(-1, 1) * 0.6; this.cv.y += rand(-1, 1) * 0.6;
        this.say('비둘기 밟을 뻔!', 1.4);
        this.scare(p);
      } else if (d < 0.9) this.scare(p);
    }
  }

  scare(p) { if (p.state === 'walk') { p.state = 'fly'; p.t = 0; p.vy = 2.2; p.dir = Math.atan2(p.g.position.z - this.c.y, p.g.position.x - this.c.x) + rand(-0.5, 0.5); this.audio.play('flap', { vol: 0.6 }); } }

  board() {
    if (this.state === 'board') return;
    this.state = 'board';
    this.boardTime = this.time;
    if (this.busState === 'away') {
      // 일찍 도착했으면 버스가 곧 온다
      this.busState = 'arriving'; this.bus.position.x = GOAL_X + 1.2 - 45; this.busFast = true;
      this.audio.play('horn', { pan: -0.6 });
      this.say('정류장 도착! 마침 버스가 온다!', 2);
    } else this.say('탔다…! 출근 성공…!', 2);
  }

  finishBoard() {
    const t = this.boardTime;
    this.time = t;
    const stars = this.falls === 0 && t <= 35 ? 3 : this.falls <= 2 && t <= 55 ? 2 : 1;
    const comment = this.falls >= 4 ? '롱패딩이 아니었다면 큰일 날 뻔했습니다.'
      : this.slips >= 3 ? '빙판 위에서 피겨 스케이팅을 하셨네요.'
        : this.falls === 0 ? '한 번도 안 넘어지다니! 펭귄 출신이신가요?' : '오늘도 무사히(?) 출근 버스에 탔습니다.';
    this.win({ stars, comment, title: '버스 탑승 성공!', stats: [`엉덩방아 ${this.falls}번`, `미끄러짐 ${this.slips}번`, `걸음 ${this.steps}걸음`, `버스 출발 ${Math.max(0, BUS_LEAVE - t).toFixed(0)}초 전`] });
  }

  missBus() {
    this.busState = 'leaving';
    this.fail('버스가 떠났다.<br>다음 버스는 23분 뒤… 지각 확정.', { icon: '🚌💨', comment: `정류장까지 ${Math.max(0, GOAL_X - this.c.x).toFixed(1)}m 남았었습니다. 몸이 기우는 쪽으로 발을 내디뎌 보세요.`, delay: 2300 });
  }

  updateBus(dt, left) {
    const b = this.bus, stopX = GOAL_X + 1.2;
    if (this.busState === 'away' && left < 13) { this.busState = 'arriving'; b.position.x = stopX - 70; this.audio.play('horn', { pan: -0.6 }); this.say('저기 버스 온다!!', 1.6); }
    if (this.busState === 'arriving') {
      b.position.x = damp(b.position.x, stopX, this.busFast ? 1.6 : 0.9, dt);
      if (stopX - b.position.x < 0.3) { this.busState = 'waiting'; this.busDoorOpen = true; this.audio.play('ding'); }
    }
    if (this.state === 'board' && !this.over && this.busState === 'waiting' && !this.boardDone) { this.boardDone = true; this.after(0.7, () => this.finishBoard()); }
    if (this.busState === 'waiting' && left <= 0) { this.busState = 'leaving'; this.audio.play('horn'); }
    if (this.busState === 'leaving' || (this.state === 'board' && this.over && this.clock > (this.boardAt ??= this.clock + 1.2))) {
      if (this.state === 'board' && this.busState !== 'leaving') { this.busState = 'leaving'; }
      this.busV = (this.busV || 0) + dt * 3;
      b.position.x += this.busV * dt;
      this.busDoorOpen = false;
    }
    this.busDoor.position.x = damp(this.busDoor.position.x, this.busDoorOpen ? 1.6 : 2.6, 4, dt);
    const near = Math.max(0, 1 - Math.abs(b.position.x - this.c.x) / 25);
    this.busEngine.set(this.busState === 'away' ? 0 : 0.08 * near + 0.02, this.busState === 'leaving' ? 1 : 0.3);
  }

  updatePigeons(dt) {
    for (const p of this.pigeons) {
      p.t += dt;
      const g = p.g;
      if (p.state === 'walk') {
        if (Math.sin(p.t * 2) > 0.3) { g.position.x += Math.cos(p.dir) * 0.15 * dt; g.position.z += Math.sin(p.dir) * 0.15 * dt; }
        if (Math.random() < dt * 0.4) p.dir += rand(-1.5, 1.5);
        if (g.position.distanceTo(p.home) > 1.2) p.dir = Math.atan2(p.home.z - g.position.z, p.home.x - g.position.x);
        g.rotation.y = -p.dir;
        p.hd.position.x = 0.11 + Math.max(0, Math.sin(p.t * 9)) * 0.03;
        p.hd.position.y = 0.2 - Math.max(0, Math.sin(p.t * 3.5)) * 0.08;
        if (Math.random() < dt * 0.05 && this.playing) this.audio.play('coo', { vol: 0.4, pan: clamp((g.position.x - this.c.x) / 5, -1, 1) });
        if (this.state === 'stand') for (const f of Object.values(this.feet)) if (!f.planted && Math.hypot(g.position.x - f.pos.x, g.position.z - f.pos.y) < 0.45) this.scare(p);
      } else if (p.state === 'fly') {
        p.vy -= 1.2 * dt;
        g.position.x += Math.cos(p.dir) * 2.2 * dt; g.position.z += Math.sin(p.dir) * 2.2 * dt; g.position.y += Math.max(0.6, p.vy) * dt;
        g.rotation.y = -p.dir;
        p.wings.forEach((w, i) => { w.rotation.x = (i ? 1 : -1) * Math.sin(p.t * 30) * 0.9; });
        if (p.t > 5) { p.state = 'walk'; g.position.set(p.home.x + rand(-1, 1), 0, clamp(p.home.z + rand(-0.5, 0.5), -0.9, 0.9)); p.wings.forEach((w) => { w.rotation.x = 0; }); }
      }
    }
  }

  // ───────────────────────── 자세 (관절 위치 계산) ─────────────────────────
  pose(dt, keepState = false) {
    const J = this.J, L = this.feet.L, R = this.feet.R, c = this.c;
    const S = this.lastS || c;
    const lean = new V2(c.x - S.x, c.y - S.y).multiplyScalar(1.7).add(new V2(this.cv.x, this.cv.y).multiplyScalar(0.22));
    if (lean.length() > 0.7) lean.setLength(0.7);
    // 바라보는 방향: 앞(+x) 쪽, 속도로 조금 틀어짐
    const want = Math.atan2(this.cv.y * 0.4, 1 + this.cv.x * 0.3);
    this.facing = damp(this.facing, want, 3, dt || 0.016);
    const f = new THREE.Vector3(Math.cos(this.facing), 0, Math.sin(this.facing));
    const right = new THREE.Vector3(-f.z, 0, f.x);
    // 골반 높이: 디딘 발에 다리가 닿도록
    let hip = 0.88;
    for (const ft of [L, R]) {
      if (!ft.planted) continue;
      const d = Math.hypot(ft.pos.x - c.x, ft.pos.y - c.y);
      hip = Math.min(hip, Math.sqrt(Math.max(0.2, (THIGH + SHIN - 0.02) ** 2 - d * d)) + ANKLE);
    }
    this.hipY = damp(this.hipY, hip, 14, dt || 0.016);
    J.pelvis.set(c.x, this.hipY, c.y);
    J.hipL.copy(J.pelvis).addScaledVector(right, -0.1);
    J.hipR.copy(J.pelvis).addScaledVector(right, 0.1);
    const tilt = new THREE.Vector3(lean.x, 1, lean.y).normalize();
    J.chest.copy(J.pelvis).addScaledVector(tilt, 0.46);
    const hw = new THREE.Vector3(lean.x * 0.6 + Math.sin(this.clock * 3) * 0.03, 1, lean.y * 0.6).normalize();
    J.neck.copy(J.chest).addScaledVector(hw, 0.1);
    J.head.copy(J.neck).addScaledVector(hw, 0.16);
    J.shL.copy(J.chest).addScaledVector(right, -0.21).addScaledVector(tilt, -0.04);
    J.shR.copy(J.chest).addScaledVector(right, 0.21).addScaledVector(tilt, -0.04);
    // 팔: 불안할수록 허우적
    const danger = this.danger || 0;
    this.panic = damp(this.panic, clamp(danger * 1.4 - 0.2 + (L.planted && R.planted ? 0 : 0.35), 0, 1), 6, dt || 0.016);
    this.armPhase += (dt || 0) * (4 + this.panic * 12);
    for (const [side, sh, el, ha] of [[-1, J.shL, J.elL, J.haL], [1, J.shR, J.elR, J.haR]]) {
      const spread = 0.25 + this.panic * 1.2;
      const swing = Math.sin(this.armPhase + (side > 0 ? 0 : Math.PI)) * (0.2 + this.panic * 1.3);
      const d = new THREE.Vector3().copy(UP).multiplyScalar(-Math.cos(spread)).addScaledVector(right, side * Math.sin(spread)).addScaledVector(f, Math.sin(swing) * 0.9).normalize();
      el.copy(sh).addScaledVector(d, 0.28);
      const d2 = d.clone().addScaledVector(f, 0.5).addScaledVector(UP, this.panic * 0.6).normalize();
      ha.copy(el).addScaledVector(d2, 0.26);
    }
    // 다리 (2관절 IK, 무릎은 앞으로)
    for (const [ft, hipJ, kn, an] of [[L, J.hipL, J.knL, J.ftL], [R, J.hipR, J.knR, J.ftR]]) {
      const lift = ft.planted ? 0 : Math.sin(Math.min(1, ft.lift) * Math.PI * 0.5) * 0.14;
      an.set(ft.pos.x, ANKLE + lift, ft.pos.y);
      const dvec = new THREE.Vector3().subVectors(an, hipJ);
      let d = dvec.length();
      const maxL = THIGH + SHIN - 0.005;
      if (d > maxL) { dvec.setLength(maxL); an.copy(hipJ).add(dvec); d = maxL; }
      const dir = dvec.clone().normalize();
      const a = (THIGH * THIGH - SHIN * SHIN + d * d) / (2 * d);
      const hh = Math.sqrt(Math.max(0, THIGH * THIGH - a * a));
      const bend = f.clone().addScaledVector(dir, -f.dot(dir)).normalize();
      kn.copy(hipJ).addScaledVector(dir, a).addScaledVector(bend, hh);
    }
  }

  // ───────────────────────── 그리기 ─────────────────────────
  limb(m, a, b, r) {
    _v.subVectors(b, a); const len = _v.length();
    m.position.addVectors(a, b).multiplyScalar(0.5);
    if (len > 1e-5) m.quaternion.setFromUnitVectors(UP, _v.multiplyScalar(1 / len));
    m.scale.set(r, len, r);
  }

  render(dt) {
    const J = this.J, P = this.parts;
    // 외투: 가슴에서 무릎 근처까지
    _a.subVectors(J.chest, J.pelvis).normalize();
    _b.copy(J.pelvis).addScaledVector(_a, -0.42);
    _v.subVectors(J.chest, _b); const len = _v.length();
    P.coat.position.addVectors(J.chest, _b).multiplyScalar(0.5);
    P.coat.quaternion.setFromUnitVectors(UP, _v.normalize());
    P.coat.scale.set(1, len, 1);
    P.shoulders.position.copy(J.chest);
    P.shoulders.quaternion.copy(P.coat.quaternion);
    P.shoulders.scale.set(1.12, 0.75, 1.0);
    P.hood.position.copy(J.neck).addScaledVector(_a, -0.02); P.hood.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), _a);
    P.scarf.position.copy(J.neck).addScaledVector(_a, 0.02); P.scarf.quaternion.copy(P.hood.quaternion);
    this.limb(P.upL, J.shL, J.elL, 0.065); this.limb(P.upR, J.shR, J.elR, 0.065);
    this.limb(P.loL, J.elL, J.haL, 0.058); this.limb(P.loR, J.elR, J.haR, 0.058);
    P.elL.position.copy(J.elL); P.elR.position.copy(J.elR);
    P.mitL.position.copy(J.haL); P.mitR.position.copy(J.haR);
    this.limb(P.thL, J.hipL, J.knL, 0.07); this.limb(P.thR, J.hipR, J.knR, 0.07);
    this.limb(P.shinL, J.knL, J.ftL, 0.062); this.limb(P.shinR, J.knR, J.ftR, 0.062);
    P.knL.position.copy(J.knL); P.knR.position.copy(J.knR);
    // 머리 방향
    _a.subVectors(J.head, J.neck).normalize();
    const fwd = this.state === 'fall' || this.state === 'getup'
      ? _b.subVectors(J.shR, J.shL).cross(_a).normalize().negate()
      : _b.set(Math.cos(this.facing), 0, Math.sin(this.facing));
    if (this.state === 'fall' || this.state === 'getup') fwd.negate();
    const x = fwd.clone().addScaledVector(_a, -fwd.dot(_a)).normalize();
    const z = new THREE.Vector3().crossVectors(x, _a);
    _m.makeBasis(x, _a, z);
    this.head.position.copy(J.head);
    this.head.quaternion.setFromRotationMatrix(_m);
    const scared = this.state === 'fall' || this.panic > 0.6;
    this.mouth.scale.set(scared ? 1.4 : 0.8, scared ? 1.6 : 0.5, 1);
    this.eyes.forEach((e) => { e.scale.setScalar(scared ? 1.3 : 1); });
    // 입김
    const bt = (this.clock % 2.4) / 2.4;
    this.breath.material.opacity = bt < 0.4 ? Math.sin((bt / 0.4) * Math.PI) * 0.45 : 0;
    this.breath.scale.setScalar(0.6 + bt * 2);
    // 신발
    for (const [shoe, an, kn, ft] of [[this.shoeL, J.ftL, J.knL, this.feet.L], [this.shoeR, J.ftR, J.knR, this.feet.R]]) {
      shoe.position.copy(an).add(_v.set(0, -ANKLE, 0));
      if (this.state === 'fall') {
        _a.subVectors(kn, an).normalize();
        shoe.quaternion.setFromUnitVectors(UP, _a);
      } else {
        shoe.rotation.set(0, -this.facing, ft.planted ? 0 : -0.25);
        shoe.position.addScaledVector(_b.set(Math.cos(this.facing), 0, Math.sin(this.facing)), 0.05);
      }
    }

    // 조준·균형 표시
    const standing = this.state === 'stand' && this.playing && !this.over;
    const lifted = [this.feet.L, this.feet.R].find((f) => !f.planted);
    this.aimRing.visible = standing && !!this.aim;
    if (this.aim) this.aimRing.position.set(this.aim.x, 0.01, this.aim.y);
    this.ghost.visible = standing && !!lifted;
    if (lifted) { this.ghost.position.set(lifted.target.x, 0.005, lifted.target.y); this.ghost.rotation.set(0, -this.facing, 0); }
    this.reachRing.visible = standing && !!lifted;
    this.reachRing.position.set(this.c.x, 0.008, this.c.y);
    this.comDot.visible = this.state === 'stand';
    this.comDot.position.set(this.c.x, 0.012, this.c.y);
    const dg = this.danger || 0;
    this.comDot.material.color.setRGB(lerp(0.23, 0.9, dg), lerp(0.7, 0.28, dg), lerp(0.45, 0.3, dg));
    const pl = [this.feet.L, this.feet.R].filter((f) => f.planted);
    this.supLine.visible = this.state === 'stand' && pl.length === 2;
    if (pl.length === 2) {
      const pa = this.supLine.geometry.attributes.position;
      pa.setXYZ(0, pl[0].pos.x, 0.015, pl[0].pos.y); pa.setXYZ(1, pl[1].pos.x, 0.015, pl[1].pos.y); pa.needsUpdate = true;
    }

    // 눈
    const sp = this.snow.geometry.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      let y = sp.getY(i) - dt * 0.6;
      let xx = sp.getX(i) + Math.sin(this.clock + i) * dt * 0.2 - dt * 0.3 + (this.gust > 0 ? dt * 3 : 0);
      if (this.gust > 0) sp.setZ(i, ((sp.getZ(i) + dt * 3 * (this.gustDir || 1) + 4) % 9 + 9) % 9 - 4);
      if (y < 0) y += 6;
      if (xx < -6) xx += 12;
      sp.setY(i, y); sp.setX(i, xx);
    }
    sp.needsUpdate = true;
    this.snow.position.set(this.c.x, 0, this.c.y);
    this.goalMark.material.opacity = 0.2 + Math.sin(this.clock * 4) * 0.1;
    this.updateCamera(dt);
  }

  updateCamera(dt) {
    const tgt = _v.set(this.state === 'fall' ? this.J.pelvis.x : this.c.x, 0, this.state === 'fall' ? this.J.pelvis.z : this.c.y);
    const k = 1 - Math.exp(-3 * Math.min(dt, 0.1));
    this.camFocus = this.camFocus || tgt.clone();
    this.camFocus.lerp(tgt, dt >= 1 ? 1 : k);
    this.camera.position.copy(this.camFocus).add(this.camPos);
    this.camera.lookAt(_w.copy(this.camFocus).add(this.camLook));
    this.sun.position.set(this.camFocus.x - 3, 7, this.camFocus.z + 4);
    this.sun.target.position.copy(this.camFocus);
  }
}
