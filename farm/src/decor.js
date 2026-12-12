// 장식물의 위쪽 모양 (블록 메시 위에 따로 그린다): 허수아비 · 꽃 아치 · 분수 · 풍차 · 황금/무지개 동상 · 은하수 수정탑
// 청크를 다시 그릴 때 그 청크의 장식 목록을 받아 늘리고 줄인다
import * as THREE from 'three';
import { buildAnimal, disposeAnimal, auraTick } from './models.js';
import { allPhenotypes } from './genetics.js';

function statueAnimal(species, color, scale) {
  const ph = allPhenotypes(species).find((p) => p.color === color) || allPhenotypes(species)[0];
  const m = buildAnimal({ id: 7, species, genes: { color: [ph.color, ph.color], pattern: [ph.pattern, ph.pattern], size: 0.9, yld: 0.5, temper: 0.5 } });
  m.root.scale.setScalar(scale);
  if (m.far) m.far.visible = false;
  return m;
}

// 0.23 동상: 동물 모양의 색을 바꿔 칠한다 (빛 테두리는 없앤다). f(원래 색, 면 방향, 위치) → 새 색
// 돌려주는 값: 칠한 부분마다 { geometry, ys(정점 높이), sh(면 밝기) } — 움직이는 색에 쓴다
function recolor(a, material, f) {
  const out = [], n = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
  a.root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(a.root.matrixWorld).invert();
  const drop = [];
  a.root.traverse((m) => {
    if (!m.isMesh) return;
    if (m.userData.aura) { drop.push(m); return; }
    const g = m.geometry, col = g.attributes.color, nor = g.attributes.normal, pos = g.attributes.position;
    if (!col || !nor) return;
    const rel = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld), nm = new THREE.Matrix3().getNormalMatrix(rel);
    const ys = new Float32Array(col.count), sh = new Float32Array(col.count);
    for (let i = 0; i < col.count; i++) {
      c.setRGB(col.getX(i), col.getY(i), col.getZ(i));
      n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
      p.fromBufferAttribute(pos, i).applyMatrix4(rel);
      const k = f(c, n, p);
      col.setXYZ(i, k.r, k.g, k.b);
      ys[i] = p.y; sh[i] = n.y > 0.5 ? 1 : n.y < -0.5 ? 0.6 : 0.85;
    }
    col.needsUpdate = true;
    m.material = material;
    out.push({ geometry: g, ys, sh });
  });
  for (const m of drop) m.parent.remove(m);
  a.glow = null;
  return out;
}

// 다섯 꼭지 별 (납작하게 뽑은 모양)
function starGeo(r, depth = 0.07) {
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2, rr = i % 2 ? r * 0.45 : r;
    if (i) sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false });
  g.translate(0, 0, -depth / 2);
  return g;
}

// 한 장식: { root, mats: [[mat, hex, glow]], anim(t, dt), animal? }
// 0.23 행사별 기념 트로피: 컵·테두리·리본 색과 꼭대기 장식 (top: 컵 위 무리에 붙인다, y=0이 컵 위)
const ball = (g, r, m, x, y, z, seg = 10) => { const b = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(6, seg - 2)), m); b.position.set(x, y, z); g.add(b); return b; };
const EV_STYLE = {
  '': { cup: 0xf2c33a, rim: 0xfff2b0, ribbon: 0xdc3c50, top: (g, mat) => { const st = new THREE.Mesh(starGeo(0.14), mat(0xfff2b0, true)); st.position.y = 0.24; g.add(st); } },
  // 새해: 붉은 컵에 대나무 세 대와 솔잎
  newyear: { cup: 0xc83040, rim: 0xf2c33a, ribbon: 0xf2c33a, spin: 0.4, top: (g, mat, box) => {
    const bam = mat(0x5aa04a), cut = mat(0xd8e8b0);
    [[-0.09, 0.5], [0.09, 0.4], [0, 0.6]].forEach(([x, h], i) => { box(g, 0.07, h, 0.07, bam, x, h / 2, i === 2 ? 0.06 : -0.03); box(g, 0.075, 0.02, 0.075, cut, x, h + 0.01, i === 2 ? 0.06 : -0.03); });
    for (const s of [-1, 1]) box(g, 0.2, 0.05, 0.12, mat(0x2e6a3a), s * 0.12, 0.06, 0.12);
  } },
  // 밸런타인: 분홍 컵 위 빨간 하트
  valentine: { cup: 0xf4a6c0, rim: 0xffe0ea, ribbon: 0xd02848, top: (g, mat) => {
    const h = mat(0xe0284a, true);
    ball(g, 0.1, h, -0.07, 0.26, 0); ball(g, 0.1, h, 0.07, 0.26, 0);
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.2, 4), h); c.rotation.z = Math.PI; c.rotation.y = Math.PI / 4; c.position.y = 0.15; g.add(c);
  } },
  // 벚꽃: 연분홍 컵 위 다섯 잎 벚꽃
  sakura: { cup: 0xf8c8d8, rim: 0xffffff, ribbon: 0xe07898, spin: 0.8, top: (g, mat) => {
    const pet = mat(0xf6b0c8, true);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const p = ball(g, 0.075, pet, Math.cos(a) * 0.1, 0.22, Math.sin(a) * 0.1, 8); p.scale.set(1, 0.45, 1); }
    ball(g, 0.045, mat(0xffe070, true), 0, 0.235, 0, 8);
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.2, 5), mat(0x6a4a30)); st.position.y = 0.1; g.add(st);
  } },
  // 어린이날: 하늘색 컵 위 알록달록 풍선 셋
  children: { cup: 0x7ac8f0, rim: 0xffffff, ribbon: 0xf2c33a, spin: 0.5, top: (g, mat) => {
    const str = mat(0xf0f0f0);
    [[0xf05050, -0.1, 0.42], [0xf2c33a, 0.1, 0.38], [0x5aa0f0, 0, 0.5]].forEach(([c, x, y], i) => {
      const b = ball(g, 0.085, mat(c, true), x, y, i === 2 ? -0.05 : 0.04); b.scale.set(1, 1.2, 1);
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, y - 0.08, 4), str); s.position.set(x / 2, (y - 0.08) / 2, i === 2 ? -0.025 : 0.02); s.rotation.z = -x * 0.8; g.add(s);
    });
  } },
  // 여름 축제: 파란 컵 위 해와 비치볼
  summerfest: { cup: 0x3a90d8, rim: 0xfff2b0, ribbon: 0xf08a30, spin: 0.9, top: (g, mat) => {
    const bb = ball(g, 0.13, mat(0xffffff), 0, 0.15, 0, 12);
    for (let i = 0; i < 3; i++) { const sl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8, i * (Math.PI * 2 / 3), Math.PI / 3), mat([0xf05050, 0xf2c33a, 0x3a90d8][i])); bb.add(sl); }
    const sun = new THREE.Mesh(starGeo(0.1, 0.04), mat(0xffd040, true)); sun.position.set(0, 0.42, 0); g.add(sun);
  } },
  // 한가위: 금빛 컵 위 보름달과 토끼
  chuseok: { cup: 0xe0b040, rim: 0xfff2b0, ribbon: 0x8a3a8a, spin: 0, top: (g, mat, box) => {
    const moon = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 20), mat(0xfff0a0, true)); moon.rotation.x = Math.PI / 2; moon.position.y = 0.28; g.add(moon);
    const w = mat(0xf4f4f4);
    box(g, 0.1, 0.08, 0.03, w, 0.02, 0.22, -0.04); box(g, 0.06, 0.06, 0.03, w, -0.06, 0.28, -0.04);
    box(g, 0.02, 0.08, 0.03, w, -0.07, 0.35, -0.04); box(g, 0.02, 0.08, 0.03, w, -0.04, 0.35, -0.04);
  } },
  // 할로윈: 보라 컵 위 호박 등불
  halloween: { cup: 0x7a4ab8, rim: 0xf08a30, ribbon: 0x2a2030, spin: 0.6, top: (g, mat, box) => {
    const pk = ball(g, 0.15, mat(0xf08a30), 0, 0.15, 0, 12); pk.scale.set(1.15, 0.85, 1.15);
    const glow = mat(0xffe070, true);
    for (const s of [-1, 1]) box(g, 0.05, 0.04, 0.02, glow, s * 0.06, 0.19, -0.165);
    box(g, 0.14, 0.03, 0.02, glow, 0, 0.1, -0.165);
    box(g, 0.04, 0.07, 0.04, mat(0x4a7a30), 0, 0.3, 0);
  } },
  // 크리스마스: 초록 컵 위 트리와 별
  christmas: { cup: 0x2e8a4a, rim: 0xf2c33a, ribbon: 0xd02838, spin: 0.7, top: (g, mat) => {
    const tr = mat(0x2a7a3a);
    [[0.18, 0.18, 0.1], [0.14, 0.16, 0.22], [0.09, 0.14, 0.33]].forEach(([r, h, y]) => { const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), tr); c.position.y = y; g.add(c); });
    const st = new THREE.Mesh(starGeo(0.07, 0.03), mat(0xffe070, true)); st.position.y = 0.45; g.add(st);
    [[0xf04040, 0.1, 0.1, 0.06], [0xf2c33a, -0.09, 0.18, 0.05], [0x4aa0f0, 0.05, 0.27, -0.06]].forEach(([c, x, y, z]) => ball(g, 0.025, mat(c, true), x, y, z, 6));
  } },
};
export function decorModel(kind, rot) {
  const root = new THREE.Group(), mats = [];
  const mat = (hex, glow = false, opts = {}) => { const m = new THREE.MeshBasicMaterial({ color: hex, ...opts }); mats.push([m, hex, glow]); return m; };
  const box = (parent, w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); parent.add(b); return b; };
  const o = { root, mats, anim: null, animal: null };
  if (kind === 'scarecrow') {
    const wood = mat(0x8a6034), shirt = mat(0xc8463c), check = mat(0x3c5aa8), sack = mat(0xe8d2a0), straw = mat(0xe0b450), dark = mat(0x2a2020);
    box(root, 0.12, 0.9, 0.12, wood, 0, 1.45, 0);
    box(root, 1.3, 0.1, 0.1, wood, 0, 1.55, 0);
    box(root, 0.52, 0.6, 0.3, shirt, 0, 1.4, 0);
    box(root, 0.54, 0.1, 0.32, check, 0, 1.5, 0); box(root, 0.54, 0.1, 0.32, check, 0, 1.25, 0);
    for (const s of [-1, 1]) { box(root, 0.36, 0.2, 0.22, shirt, s * 0.42, 1.56, 0); box(root, 0.12, 0.14, 0.12, straw, s * 0.66, 1.52, 0); }
    box(root, 0.38, 0.38, 0.36, sack, 0, 1.92, 0);
    box(root, 0.06, 0.06, 0.02, dark, -0.08, 1.96, -0.185); box(root, 0.06, 0.06, 0.02, dark, 0.08, 1.96, -0.185);
    box(root, 0.18, 0.03, 0.02, dark, 0, 1.84, -0.185);
    box(root, 0.7, 0.05, 0.7, straw, 0, 2.12, 0); box(root, 0.36, 0.2, 0.36, straw, 0, 2.24, 0);
    box(root, 0.37, 0.05, 0.37, mat(0xc83c3c), 0, 2.17, 0);
    const lean = root.children.slice(2);
    o.anim = (t) => { for (const c of lean) c.rotation.z = Math.sin(t * 1.3) * 0.02; };
  } else if (kind === 'arch') {
    const leaf = mat(0x5aa04a), leaf2 = mat(0x7cc060), wood = mat(0xf0ece2);
    const cols = [0xff8fb8, 0xfff0a0, 0xffffff, 0xff6070, 0xc8a0ff].map((h) => mat(h));
    const g = new THREE.Group();
    root.add(g);
    for (const s of [-1, 1]) { box(g, 0.14, 2.3, 0.14, wood, s * 0.44, 1.15, 0); box(g, 0.22, 2.0, 0.22, leaf, s * 0.44, 1.01, 0); }
    // 둥근 윗부분: 조각으로
    const N = 9;
    for (let i = 0; i <= N; i++) {
      const a = Math.PI * (i / N), x = -Math.cos(a) * 0.44, y = 2.3 + Math.sin(a) * 0.45;
      box(g, 0.24, i % 2 ? 0.22 : 0.23, i % 2 ? 0.24 : 0.25, i % 2 ? leaf : leaf2, x, y, 0); // 이웃 조각과 면이 겹치지 않게 크기를 번갈아
    }
    let k = 0;
    for (let i = 0; i < 18; i++) {
      const top = i >= 10, a = Math.PI * ((i - 10) / 7);
      const x = top ? -Math.cos(a) * 0.44 : (i % 2 ? 0.44 : -0.44) + (i % 3 - 1) * 0.05;
      const y = top ? 2.32 + Math.sin(a) * 0.45 + 0.1 : 0.35 + (i >> 1) * 0.42;
      box(g, 0.1, 0.1, 0.1, cols[k++ % cols.length], x, y, (i % 2 ? 1 : -1) * 0.12);
    }
  } else if (kind === 'fountain') {
    const stone = mat(0xa8acb4), stone2 = mat(0xc4c8d0), water = mat(0x58b4f0, false, { transparent: true, opacity: 0.75 });
    box(root, 0.86, 0.04, 0.86, water, 0, 0.3, 0);
    box(root, 0.18, 0.7, 0.18, stone, 0, 0.55, 0);
    box(root, 0.5, 0.08, 0.5, stone2, 0, 0.92, 0);
    box(root, 0.4, 0.03, 0.4, water, 0, 0.965, 0);
    box(root, 0.1, 0.25, 0.1, stone, 0, 1.06, 0);
    // 물방울: 솟았다가 떨어진다
    const dropM = mat(0x9ad8ff, true, { transparent: true, opacity: 0.85 });
    const drops = [];
    for (let i = 0; i < 14; i++) { const d = box(root, 0.06, 0.06, 0.06, dropM, 0, 1.2, 0); drops.push({ d, ph: i / 14, a: (i / 14) * Math.PI * 2 * 3 }); }
    o.anim = (t) => {
      for (const q of drops) {
        const u = (t * 0.7 + q.ph) % 1;
        const r = u * (q.ph > 0.5 ? 0.42 : 0.24);
        q.d.position.set(Math.cos(q.a) * r, 1.2 + u * 1.3 - u * u * 1.95, Math.sin(q.a) * r);
      }
    };
  } else if (kind === 'windmill') {
    const wall = mat(0xc06450), roof = mat(0x6a4630), white = mat(0xf2eee4), cloth = mat(0xe8dcc0), door = mat(0x5a3c24), win = mat(0xffe8a0);
    box(root, 0.8, 1.0, 0.8, wall, 0, 1.5, 0);
    box(root, 0.66, 0.6, 0.66, wall, 0, 2.3, 0);
    for (let i = 0; i < 4; i++) box(root, 0.8 - i * 0.2, 0.16, 0.8 - i * 0.2, roof, 0, 2.68 + i * 0.16, 0);
    box(root, 0.3, 0.5, 0.04, door, 0, 0.25 + 0.0, -0.43);
    box(root, 0.16, 0.16, 0.04, win, 0, 1.6, -0.41);
    const hub = new THREE.Group();
    hub.position.set(0, 2.35, -0.5);
    root.add(hub);
    box(hub, 0.16, 0.16, 0.16, roof, 0, 0, 0);
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group();
      arm.rotation.z = (i * Math.PI) / 2;
      hub.add(arm);
      box(arm, 0.06, 1.5, 0.05, white, 0, 0.8, 0);
      box(arm, 0.26, 1.1, 0.02, cloth, 0.15, 0.95, 0.02);
    }
    o.anim = (t, dt) => { hub.rotation.z -= dt * 1.2; };
  } else if (kind === 'gold') {
    // 0.23 황금 동상: 빛 테두리 대신 몸 전체가 진한 황금 (윗면은 밝게, 옆·아랫면은 짙게 — 금속처럼)
    const a = statueAnimal('sheep', 'G', 1.35);
    const gm = mat(0xffffff, false, { vertexColors: true });
    const deep = new THREE.Color(0x4a2c00), mid = new THREE.Color(0xa86c08), hi = new THREE.Color(0xf6c836);
    recolor(a, gm, (c, n) => {
      const lum = 0.3 * c.r + 0.59 * c.g + 0.11 * c.b;
      const face = n.y > 0.5 ? 0.95 : n.y < -0.5 ? 0.12 : Math.abs(n.x) > 0.5 ? 0.42 : 0.62;
      const k = Math.min(1, face * (0.8 + lum * 0.25));
      return k < 0.5 ? deep.clone().lerp(mid, k / 0.5) : mid.clone().lerp(hi, (k - 0.5) / 0.5);
    });
    a.root.position.y = 0.5;
    root.add(a.root);
    o.animal = a;
    // 반짝이는 빛 점 셋
    const tw = mat(0xfffbe0, true), glints = [0, 1, 2].map(() => box(root, 0.06, 0.06, 0.06, tw, 0, 1.2, 0));
    o.anim = (t) => {
      a.root.rotation.y = Math.sin(t * 0.3) * 0.25;
      glints.forEach((g, i) => { const ph = (t * 0.7 + i / 3) % 1; g.visible = ph < 0.35; g.scale.setScalar(Math.sin((ph / 0.35) * Math.PI) * 1.6 + 0.01); g.position.set(Math.sin(i * 2.1) * 0.45, 1.0 + i * 0.35, Math.cos(i * 2.1) * 0.55); g.rotation.set(t, t * 1.3, 0); });
    };
  } else if (kind === 'rainbow') {
    // 0.23 무지개 동상: 몸에 무지개 띠가 위아래로 천천히 흐르는 유리 소, 등 뒤에 무지개 아치와 구름
    const a = statueAnimal('cow', 'R', 1.1);
    const rm = mat(0xffffff, false, { vertexColors: true });
    const hues = [0xf05050, 0xf09a30, 0xf2d040, 0x5ac05a, 0x4a9af0, 0x6a5ad0, 0xb05ad0].map((h) => new THREE.Color(h));
    const band = (y) => { const f = ((y % 7) + 7) % 7, i = Math.floor(f); return hues[i].clone().lerp(hues[(i + 1) % 7], f - i); };
    const parts = recolor(a, rm, (c, n, p) => band(p.y * 6).multiplyScalar(n.y > 0.5 ? 1 : n.y < -0.5 ? 0.6 : 0.85));
    a.root.position.y = 0.5;
    root.add(a.root);
    o.animal = a;
    const arch = new THREE.Group(); arch.position.set(0, 0.5, 0.62); root.add(arch);
    hues.slice(0, 6).forEach((h, i) => { const r = new THREE.Mesh(new THREE.TorusGeometry(1.42 - i * 0.07, 0.035, 5, 24, Math.PI), mat(h.getHex(), true)); r.position.z = i * 0.002; arch.add(r); });
    const cl = mat(0xffffff);
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16 - i * 0.03, 0), cl); b.position.set(sx * (1.25 + i * 0.12), 0.08 + i * 0.05, (i - 1) * 0.12); arch.add(b); }
    let last = -1;
    o.anim = (t) => {
      a.root.rotation.y = Math.sin(t * 0.3) * 0.25;
      if (t - last < 0.1) return; // 띠 흐름은 1초에 10번만 고친다
      last = t;
      for (const q of parts) {
        const col = q.geometry.attributes.color, pos = q.ys;
        for (let i = 0; i < col.count; i++) { const c = band(pos[i] * 6 - t * 0.8).multiplyScalar(q.sh[i]); col.setXYZ(i, c.r, c.g, c.b); }
        col.needsUpdate = true;
      }
    };
  } else if (kind === 'crystal') {
    const cr = mat(0xb48cff, true, { transparent: true, opacity: 0.9 }), core = mat(0xf0e6ff, true), star = mat(0xfff0a0, true);
    const halo = mat(0x8060ff, true, { transparent: true, opacity: 0.18, depthWrite: false });
    const g = new THREE.Group();
    g.position.y = 1.25;
    root.add(g);
    const oct = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), cr);
    oct.scale.set(0.8, 1.4, 0.8);
    g.add(oct);
    const inner = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), core);
    inner.scale.set(0.8, 1.4, 0.8);
    g.add(inner);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.85, 10, 8), halo);
    g.add(glow);
    const stars = [];
    for (let i = 0; i < 6; i++) { const s = box(root, 0.07, 0.07, 0.07, star, 0, 1.2, 0); stars.push(s); }
    o.anim = (t) => {
      g.rotation.y = t * 0.8; g.position.y = 1.25 + Math.sin(t * 1.6) * 0.08;
      halo.opacity = 0.14 + Math.sin(t * 2.2) * 0.06;
      stars.forEach((s, i) => { const a = t * 1.3 + (i / 6) * Math.PI * 2; s.position.set(Math.cos(a) * 0.7, 1.2 + Math.sin(t * 2 + i) * 0.3, Math.sin(a) * 0.7); s.rotation.set(t * 2, t * 3, 0); });
    };
  } else if (kind === 'evtrophy' || kind.startsWith('evtrophy_')) {
    // 0.22 기념 트로피: 나무 받침, 은빛 기둥, 컵, 앞에 리본. 0.23: 행사마다 컵 색·리본·꼭대기 장식이 다르다
    const ev = kind.slice(9);
    const S = EV_STYLE[ev] || EV_STYLE[''];
    const wood = mat(0x8a5c34), silver = mat(0xd8dae4), cupM = mat(S.cup), shine = mat(S.rim, true), ribbon = mat(S.ribbon);
    box(root, 0.62, 0.3, 0.62, wood, 0, 0.15, 0);
    box(root, 0.7, 0.05, 0.7, mat(0x6a4426), 0, 0.32, 0);
    box(root, 0.12, 0.34, 0.12, silver, 0, 0.5, 0);
    box(root, 0.26, 0.05, 0.26, silver, 0, 0.68, 0);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.14, 0.4, 12), cupM);
    bowl.position.y = 0.9; root.add(bowl);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.03, 6, 16), shine);
    rim.rotation.x = Math.PI / 2; rim.position.y = 1.1; root.add(rim);
    for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.03, 6, 10, Math.PI * 1.3), cupM); h.position.set(s * 0.31, 0.92, 0); h.rotation.z = s > 0 ? -Math.PI * 0.65 : Math.PI * 0.35; root.add(h); }
    box(root, 0.3, 0.12, 0.03, ribbon, 0, 0.16, -0.32);
    for (const s of [-1, 1]) box(root, 0.07, 0.18, 0.03, ribbon, s * 0.08, 0.02, -0.33);
    const top = new THREE.Group(); top.position.y = 1.14; root.add(top);
    S.top(top, mat, box);
    o.anim = (t) => { top.rotation.y = t * (S.spin ?? 1.2); top.position.y = 1.14 + Math.sin(t * 2) * 0.03; };
  } else if (kind === 'honor') {
    // 0.24 명예의 기념비: 돌 받침 위 대리석 기둥, 빨강·파랑 리본에 매달린 큰 금메달이 천천히 돈다
    const marble = mat(0xe8e6e0), marbleD = mat(0xbfbcb4), gold = mat(0xf2c33a), goldD = mat(0xb8860b), shine = mat(0xfff2b0, true);
    box(root, 0.86, 0.06, 0.86, marbleD, 0, 0.4, 0);
    box(root, 0.3, 0.5, 0.3, marble, 0, 0.68, 0);
    box(root, 0.42, 0.06, 0.42, marbleD, 0, 0.95, 0);
    const md = new THREE.Group(); md.position.y = 1.55; root.add(md);
    box(md, 0.12, 0.4, 0.04, mat(0x3a6ae0), -0.08, 0.24, 0);
    box(md, 0.12, 0.4, 0.04, mat(0xd83a3a), 0.08, 0.24, 0);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.08, 20), gold);
    disc.rotation.x = Math.PI / 2; md.add(disc);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.035, 6, 20), goldD); md.add(rim);
    for (const s of [-1, 1]) { const st = new THREE.Mesh(starGeo(0.17, 0.04), shine); st.position.z = s * 0.05; md.add(st); }
    const sp = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.05), shine); root.add(m); return m; });
    o.anim = (t) => {
      md.rotation.y = t * 0.7; md.position.y = 1.55 + Math.sin(t * 1.5) * 0.05;
      sp.forEach((m, i) => { const a = t * 1.1 + (i / 4) * Math.PI * 2; m.position.set(Math.cos(a) * 0.55, 1.4 + Math.sin(t * 2 + i) * 0.15, Math.sin(a) * 0.55); m.rotation.y = t * 3; });
    };
  } else if (kind === 'hall') {
    // 0.25 명예의 전당: 계단 받침, 하얀 기둥 넷, 금빛 지붕, 안에서 빛나며 도는 황금 트로피
    const marble = mat(0xecebe6), marbleD = mat(0xc4c1b8), gold = mat(0xf2c33a), goldD = mat(0xb8860b), shine = mat(0xfff2b0, true);
    box(root, 1.0, 0.06, 1.0, marbleD, 0, 0.22, 0);
    for (const [x, z] of [[-0.4, -0.4], [0.4, -0.4], [0.4, 0.4], [-0.4, 0.4]]) {
      box(root, 0.14, 0.06, 0.14, marbleD, x, 0.285, z);
      box(root, 0.1, 1.04, 0.1, marble, x, 0.82, z);
      box(root, 0.14, 0.06, 0.14, marbleD, x, 1.345, z);
    }
    box(root, 1.08, 0.1, 1.08, gold, 0, 1.415, 0);
    box(root, 0.86, 0.1, 0.86, goldD, 0, 1.505, 0);
    box(root, 0.6, 0.1, 0.6, gold, 0, 1.595, 0);
    box(root, 0.3, 0.1, 0.3, goldD, 0, 1.685, 0);
    const st = new THREE.Mesh(starGeo(0.12, 0.05), shine); st.position.y = 1.9; root.add(st);
    const cup = new THREE.Group(); cup.position.y = 0.3; root.add(cup);
    box(cup, 0.24, 0.06, 0.24, goldD, 0, 0.03, 0);
    box(cup, 0.07, 0.24, 0.07, gold, 0, 0.18, 0);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.09, 0.26, 10), gold); bowl.position.y = 0.43; cup.add(bowl);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.02, 6, 14), shine); rim.rotation.x = Math.PI / 2; rim.position.y = 0.565; cup.add(rim);
    o.anim = (t) => { cup.rotation.y = t * 0.6; st.rotation.y = t * 1.4; st.position.y = 1.9 + Math.sin(t * 1.8) * 0.04; };
  } else if (kind === 'trophy') {
    // 도감 황금 트로피: 받침 위 큰 황금 컵, 손잡이 둘, 위에서 도는 별, 둘레를 도는 동물 색 구슬
    const gold = mat(0xf2c33a), goldD = mat(0xc89418), shine = mat(0xfff2b0, true), star = mat(0xfff0a0, true);
    const cup = new THREE.Group(); cup.position.y = 0.5; root.add(cup);
    box(cup, 0.5, 0.08, 0.5, goldD, 0, 0.04, 0);
    box(cup, 0.14, 0.4, 0.14, gold, 0, 0.28, 0);
    box(cup, 0.3, 0.06, 0.3, goldD, 0, 0.5, 0);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.2, 0.55, 12), gold);
    bowl.position.y = 0.8; cup.add(bowl);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.035, 6, 16), shine);
    rim.rotation.x = Math.PI / 2; rim.position.y = 1.08; cup.add(rim);
    for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.035, 6, 10, Math.PI * 1.3), gold); h.position.set(s * 0.42, 0.85, 0); h.rotation.z = s > 0 ? -Math.PI * 0.65 : Math.PI * 0.35; cup.add(h); }
    box(cup, 0.2, 0.14, 0.03, mat(0x7a4ad8), 0, 0.78, -0.31);
    const st = new THREE.Group(); st.position.y = 1.95; root.add(st);
    st.add(new THREE.Mesh(starGeo(0.26), star));
    const beads = [0xffffff, 0xb48cff, 0xc88a50, 0xf4a6b8, 0xa8d8f0, 0x8ff0a0].map((h, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), mat(h, true)); root.add(m); return { m, i }; });
    o.anim = (t) => {
      st.rotation.y = t * 1.2; st.position.y = 1.95 + Math.sin(t * 1.8) * 0.06;
      for (const { m, i } of beads) { const a = t * 0.9 + (i / beads.length) * Math.PI * 2; m.position.set(Math.cos(a) * 0.62, 1.2 + Math.sin(t * 2 + i) * 0.08, Math.sin(a) * 0.62); }
    };
  } else if (kind === 'carp') {
    // 황금 잉어 분수: 물 위로 뛰어오르는 황금 잉어가 입으로 물을 뿜는다
    const stone = mat(0xa8acb4), water = mat(0x58b4f0, false, { transparent: true, opacity: 0.75 });
    const gold = mat(0xf2b828), goldL = mat(0xffd860), fin = mat(0xe8862a), eye = mat(0x222222), white = mat(0xffffff);
    box(root, 0.86, 0.04, 0.86, water, 0, 0.3, 0);
    box(root, 0.3, 0.3, 0.3, stone, 0, 0.42, 0);
    // 잉어: 꼬리를 물에 담그고 머리를 하늘로 (매끈한 몸, 큰 눈, 주황 지느러미, 수염)
    const fish = new THREE.Group(); fish.position.set(0, 0.55, 0); root.add(fish);
    const ball = (r, m, x, y, z, sx, sy, sz) => { const o2 = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), m); o2.position.set(x, y, z); o2.scale.set(sx, sy, sz); fish.add(o2); return o2; };
    ball(0.2, gold, 0, 0.42, 0, 1, 1.9, 0.85);       // 몸
    ball(0.16, goldL, 0, 0.42, -0.07, 0.9, 1.6, 0.6); // 배
    ball(0.15, gold, 0, 0.78, 0, 1, 1.05, 0.95);      // 머리
    ball(0.08, fin, 0, 0.92, -0.05, 1, 0.6, 0.9);     // 입
    for (const s2 of [-1, 1]) {
      ball(0.05, white, s2 * 0.12, 0.82, -0.06, 0.5, 1, 1);
      ball(0.03, eye, s2 * 0.145, 0.82, -0.08, 0.5, 1, 1);
      const wh = box(fish, 0.02, 0.02, 0.18, fin, s2 * 0.06, 0.88, -0.14); wh.rotation.x = 0.6; // 수염
      const pf = box(fish, 0.16, 0.03, 0.12, fin, s2 * 0.2, 0.55, -0.04); pf.rotation.z = s2 * 0.5; // 가슴지느러미
    }
    const dor = box(fish, 0.03, 0.34, 0.12, fin, 0, 0.45, 0.17); dor.rotation.x = 0.15; // 등지느러미
    for (let i = 0; i < 4; i++) ball(0.035, goldL, 0.185, 0.3 + i * 0.09, 0.02 + (i % 2) * 0.05, 0.4, 1, 1); // 비늘
    const tail = new THREE.Group(); tail.position.set(0, 0.06, 0); fish.add(tail);
    for (const s2 of [-1, 1]) { const tb = box(tail, 0.03, 0.3, 0.16, fin, 0, -0.08, s2 * 0.08); tb.rotation.x = s2 * 0.55; }
    const dropM = mat(0x9ad8ff, true, { transparent: true, opacity: 0.85 });
    const drops = [];
    for (let i = 0; i < 12; i++) { const d = box(root, 0.06, 0.06, 0.06, dropM, 0, 1, 0); drops.push({ d, ph: i / 12 }); }
    o.anim = (t) => {
      fish.position.y = 0.55 + Math.sin(t * 1.4) * 0.04; fish.rotation.y = Math.sin(t * 0.4) * 0.4;
      tail.rotation.y = Math.sin(t * 6) * 0.35;
      const fy = fish.rotation.y;
      for (const q of drops) {
        const u = (t * 0.8 + q.ph) % 1, sp = (q.ph - 0.5) * 0.3;
        const fwd = u * 0.55;
        q.d.position.set(-Math.sin(fy) * (fwd + 0.08) + Math.cos(fy) * sp * u, 1.5 + u * 0.6 - u * u * 1.6, -Math.cos(fy) * (fwd + 0.08) - Math.sin(fy) * sp * u);
      }
    };
  } else if (kind === 'stage') {
    // 별빛 무대: 붉은 막, 금빛 틀, 오색 조명, 위에서 도는 큰 별
    const red = mat(0xc8283c), redD = mat(0x8a1a2a), gold = mat(0xf2c33a), floor = mat(0xe8d4b0), star = mat(0xfff0a0, true);
    box(root, 0.9, 0.02, 0.9, floor, 0, 0.26, 0);
    for (const s of [-1, 1]) {
      box(root, 0.08, 1.68, 0.08, gold, s * 0.46, 1.11, 0.42);
      box(root, 0.22, 1.5, 0.06, red, s * 0.34, 1.05, 0.4);
      for (let i = 0; i < 3; i++) box(root, 0.03, 1.46, 0.07, redD, s * (0.26 + i * 0.06), 1.05, 0.4);
    }
    box(root, 1.0, 0.12, 0.1, gold, 0, 1.98, 0.42);
    box(root, 0.92, 0.18, 0.07, red, 0, 1.84, 0.41);
    const lights = [0xff6a8a, 0x8ad8ff, 0xffe070, 0xa8ff8a].map((h, i) => { const m = box(root, 0.1, 0.1, 0.1, mat(h, true), -0.33 + i * 0.22, 1.72, 0.32); return m; });
    const glowM = mat(0xfff6c0, true, { transparent: true, opacity: 0.16, depthWrite: false });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.36, 1.4, 10, 1, true), glowM);
    beam.position.set(0, 1.0, 0.05); root.add(beam);
    const st = new THREE.Group(); st.position.set(0, 2.35, 0.42); root.add(st);
    st.add(new THREE.Mesh(starGeo(0.32, 0.08), star));
    const sparks = [];
    for (let i = 0; i < 8; i++) sparks.push(box(root, 0.05, 0.05, 0.05, star, 0, 1, 0));
    o.anim = (t) => {
      st.rotation.y = t * 1.5;
      lights.forEach((m, i) => { m.visible = Math.sin(t * 3 + i * 1.7) > -0.3; });
      glowM.opacity = 0.12 + Math.sin(t * 2.4) * 0.05;
      sparks.forEach((s, i) => { const a = t * 0.8 + (i / 8) * Math.PI * 2, u = (t * 0.5 + i / 8) % 1; s.position.set(Math.cos(a) * 0.4, 0.3 + u * 1.6, Math.sin(a) * 0.3); });
    };
  } else if (kind === 'shop') {
    // 0.20 상점: 계산대 + 줄무늬 차양 + 상점 주인 하나 (가까이 오면 손을 흔든다)
    const wood = mat(0x8a6034), top = mat(0xd8b078), red = mat(0xd84a4a), white = mat(0xf6f0e4), sign = mat(0xf2e2b8), gold = mat(0xf2c230);
    box(root, 1.08, 0.06, 0.72, top, 0, 0.655, 0);
    for (const sx of [-1, 1]) { box(root, 0.08, 1.35, 0.08, wood, sx * 0.48, 1.36, -0.32); box(root, 0.08, 2.03, 0.08, wood, sx * 0.48, 1.015, 1.0); }
    for (let i = 0; i < 6; i++) {
      const x = -0.54 + 0.09 + i * 0.18, m = i % 2 ? white : red;
      box(root, 0.18, 0.06, 1.5, m, x, 2.06, 0.25);
      box(root, 0.18, 0.08, 0.04, m, x, 1.99, -0.48);
    }
    box(root, 0.6, 0.16, 0.04, sign, 0, 2.2, -0.5);
    box(root, 0.12, 0.1, 0.02, gold, 0, 2.2, -0.53);
    // 계산대 위 물건
    const crate = mat(0xa0703a), apple = mat(0xd8382c), carrot = mat(0xf08a30), egg = mat(0xf6eedc);
    box(root, 0.3, 0.12, 0.24, crate, -0.28, 0.745, -0.05);
    for (const [x, z] of [[-0.36, -0.1], [-0.27, 0.0], [-0.19, -0.11]]) box(root, 0.08, 0.08, 0.08, apple, x, 0.845, z);
    box(root, 0.26, 0.1, 0.2, crate, 0.3, 0.735, -0.04);
    for (const x of [0.22, 0.3, 0.38]) box(root, 0.05, 0.05, 0.16, carrot, x, 0.81, -0.04 + (x - 0.3) * 0.2);
    box(root, 0.09, 0.11, 0.07, egg, 0.05, 0.74, 0.12);
    const n = npc(root, mat, box, { shirt: 0x5a9a48, pants: 0x4a3a2a, apron: 0xf2e6c8, hair: 0x5a3a20, hat: 0xe0b450 }, 0.62);
    o.anim = (t, dt, near) => npcAnim(n, root, t, near);
  } else if (kind === 'board') {
    // 0.20 게시판: 기둥 두 개 + 코르크 판에 붙은 쪽지 + 작은 지붕
    const wood = mat(0x6a4e30), cork = mat(0xc89a5a), frame = mat(0x5a3a20), roofM = mat(0xa04030), roof2 = mat(0x7a2e24), plank = mat(0xe8c890), ink = mat(0x5a5a6a), pin = mat(0xd83a3a);
    for (const sx of [-1, 1]) box(root, 0.125, 1.1, 0.125, wood, sx * 0.375, 1.55, 0);
    box(root, 1.0, 0.72, 0.06, cork, 0, 1.42, 0);
    box(root, 1.08, 0.06, 0.1, frame, 0, 1.81, 0); box(root, 1.08, 0.06, 0.1, frame, 0, 1.05, 0);
    for (const sx of [-1, 1]) box(root, 0.06, 0.84, 0.1, frame, sx * 0.53, 1.42, 0);
    const papers = [[-0.28, 1.5, 0.26, 0.3, 0xffffff], [0.02, 1.55, 0.24, 0.22, 0xfff0a0], [0.27, 1.42, 0.2, 0.3, 0xffc8d8], [-0.05, 1.24, 0.3, 0.16, 0xd0e8ff], [0.3, 1.16, 0.12, 0.12, 0xe0ffd0]];
    for (const [x, y, w, h, c] of papers) {
      box(root, w, h, 0.01, mat(c), x, y, -0.035);
      for (let k = 0; k < Math.floor(h / 0.08); k++) box(root, w * 0.7, 0.02, 0.005, ink, x, y + h / 2 - 0.07 - k * 0.06, -0.0425);
      box(root, 0.04, 0.04, 0.02, pin, x, y + h / 2 - 0.03, -0.05);
    }
    box(root, 1.3, 0.06, 0.4, roofM, 0, 2.13, 0);
    box(root, 1.34, 0.08, 0.14, roof2, 0, 2.2, 0);
    box(root, 0.5, 0.12, 0.03, plank, 0, 1.92, -0.03);
    box(root, 0.06, 0.06, 0.01, pin, 0, 1.92, -0.05);
  } else if (kind === 'podium') {
    // 0.20 경매장 섬의 경매대 + 경매사 두리
    const wood2 = mat(0x7a4a28), red = mat(0xb02a3a), gold = mat(0xf2c230), wood = mat(0x9a6a3a);
    box(root, 0.96, 0.05, 0.96, wood2, 0, 0.775, 0);
    box(root, 0.7, 0.4, 0.02, red, 0, 0.45, -0.445);
    box(root, 0.74, 0.04, 0.025, gold, 0, 0.67, -0.4475);
    box(root, 0.04, 0.04, 0.2, wood, 0.22, 0.82, 0.02);
    box(root, 0.07, 0.07, 0.13, wood2, 0.22, 0.84, -0.12);
    box(root, 0.1, 0.06, 0.1, gold, -0.25, 0.83, -0.1);
    const n = npc(root, mat, box, { shirt: 0x2a2a36, pants: 0x2a2a36, apron: 0xf2f2f2, hair: 0x2a2018, hat: 0x1a1a22, tall: true }, 0.75);
    o.anim = (t, dt, near) => npcAnim(n, root, t, near);
  } else if (kind === 'gate') {
    // 0.20 구름 문: 지나가면(탭하면) 집으로
    const cloud = mat(0xffffff), cloud2 = mat(0xe4eef8), glowM = mat(0x9fd8ff, true, { transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    const puff = (r, m, x, y, z) => { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), m); b.position.set(x, y, z); root.add(b); return b; };
    for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) puff(0.26 - i * 0.015, i % 2 ? cloud2 : cloud, sx * 0.66, 0.2 + i * 0.5, 0);
    for (let i = 0; i <= 6; i++) { const a = Math.PI * (i / 6); puff(0.28, i % 2 ? cloud : cloud2, -Math.cos(a) * 0.66, 2.3 + Math.sin(a) * 0.4, 0); }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.62, 24), glowM);
    disc.position.set(0, 1.35, 0); root.add(disc);
    const swirl = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.5, 24, 1, 0, Math.PI * 1.2), mat(0xffffff, true, { transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }));
    swirl.position.set(0, 1.35, -0.01); root.add(swirl);
    o.anim = (t) => { swirl.rotation.z = -t * 2; glowM.opacity = 0.45 + Math.sin(t * 2) * 0.12; };
  } else if (kind === 'aucgate') {
    // 0.22 경매장 문: 빨간 기둥 두 개, 금빛 간판, 가운데 금빛 소용돌이. 걸어서 지나가면 경매장 섬으로
    const red = mat(0xb02830), red2 = mat(0x8a1e26), gold = mat(0xf0c040, true), wood = mat(0x6a4a30);
    const glowM = mat(0xffd36a, true, { transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
    for (const sx of [-1, 1]) {
      box(root, 0.22, 2.24, 0.22, red, sx * 0.62, 1.27, 0);
      box(root, 0.32, 0.14, 0.32, gold, sx * 0.62, 0.07, 0);
      box(root, 0.3, 0.1, 0.3, gold, sx * 0.62, 2.45, 0);
    }
    box(root, 1.7, 0.18, 0.3, red2, 0, 2.6, 0);
    box(root, 1.9, 0.08, 0.36, gold, 0, 2.72, 0);
    box(root, 0.9, 0.34, 0.06, wood, 0, 2.3, -0.12);
    box(root, 0.78, 0.24, 0.02, gold, 0, 2.3, -0.16);
    box(root, 0.12, 0.08, 0.02, red2, -0.18, 2.32, -0.175); box(root, 0.04, 0.16, 0.02, red2, -0.18, 2.24, -0.175); // 망치
    box(root, 0.3, 0.04, 0.02, red2, 0.12, 2.36, -0.175); box(root, 0.3, 0.04, 0.02, red2, 0.12, 2.26, -0.175);
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 2.0), glowM);
    disc.position.set(0, 1.12, 0); root.add(disc);
    const swirl = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.42, 24, 1, 0, Math.PI * 1.3), mat(0xfff4c0, true, { transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false }));
    swirl.position.set(0, 1.2, -0.01); root.add(swirl);
    o.anim = (t) => { swirl.rotation.z = t * 2; glowM.opacity = 0.4 + Math.sin(t * 2.2) * 0.12; };
  } else if (kind === 'cherry' || kind === 'maple') {
    // 0.20 계절 나무: 벚꽃(봄) · 단풍(가을). 꽃잎·잎이 살랑살랑 떨어진다
    const bark = mat(0x6a4a30);
    const cols = kind === 'cherry' ? [0xf6b0c8, 0xfad0de, 0xee98b6] : [0xd8502c, 0xf09a30, 0xc8382c, 0xf2c240];
    box(root, 0.25, 1.1, 0.25, bark, 0, 1.55, 0);
    box(root, 0.5, 0.1, 0.1, bark, 0.2, 1.8, 0);
    const blobs = [[0, 2.5, 0, 0.75], [0.5, 2.2, 0.2, 0.5], [-0.45, 2.25, -0.15, 0.55], [0.1, 2.3, -0.5, 0.5], [-0.15, 2.35, 0.5, 0.5], [0.2, 2.95, 0.1, 0.45]];
    blobs.forEach(([x, y, z, r], i) => { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mat(cols[i % cols.length])); b.position.set(x, y, z); root.add(b); });
    const petals = [];
    const pm = mat(cols[0], false, { side: THREE.DoubleSide });
    for (let i = 0; i < 8; i++) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.08), pm); root.add(p); petals.push(p); }
    o.anim = (t) => petals.forEach((p, i) => {
      const u = (t * 0.18 + i / 8) % 1, a = i * 2.4;
      p.position.set(Math.cos(a) * (0.5 + 0.3 * Math.sin(i)) + Math.sin(t + i) * 0.2, 2.2 - u * 2.2, Math.sin(a) * 0.6);
      p.rotation.set(t * 2 + i, t * 1.3 + i, 0);
    });
  } else if (kind === 'parasol') {
    // 0.20 여름: 줄무늬 파라솔 + 비치 의자
    const pole = mat(0xf2f2f2), red = mat(0xe85a4a, false, { side: THREE.DoubleSide }), white = mat(0xfaf6ee, false, { side: THREE.DoubleSide }), chair = mat(0x6ab8ff), frameM = mat(0xe8e0d0);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.1, 6), pole); p.position.set(0, 1.05, 0); root.add(p);
    for (let i = 0; i < 8; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(1.0, 0.4, 1, 1, true, (i / 8) * Math.PI * 2, Math.PI / 4), i % 2 ? white : red); c.position.y = 2.1; root.add(c); }
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), pole); tip.position.y = 2.32; root.add(tip);
    box(root, 0.36, 0.05, 0.62, chair, 0.5, 0.25, 0.15);
    const back = box(root, 0.36, 0.05, 0.45, chair, 0.5, 0.42, -0.28); back.rotation.x = -0.9;
    for (const [x, z] of [[0.34, 0.42], [0.66, 0.42], [0.34, -0.12], [0.66, -0.12]]) box(root, 0.04, 0.22, 0.04, frameM, x, 0.11, z);
  } else if (kind === 'jack') {
    // 0.20 가을: 호박 등불 (밤에 눈·입이 빛난다)
    const orange = mat(0xe8781e), orange2 = mat(0xd0641a), stem = mat(0x4a6a2a), face = mat(0xffd040, true);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 8), orange); body.scale.set(1.1, 0.85, 1.1); body.position.y = 0.34; root.add(body);
    for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), orange2); r.scale.set(0.9, 1.45, 0.9); const a = (i / 4) * Math.PI * 2 + Math.PI / 4; r.position.set(Math.cos(a) * 0.26, 0.34, Math.sin(a) * 0.26); root.add(r); }
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.16, 6), stem); st.position.y = 0.7; st.rotation.z = 0.2; root.add(st);
    for (const sx of [-1, 1]) { box(root, 0.1, 0.08, 0.03, face, sx * 0.13, 0.44, -0.415); box(root, 0.05, 0.04, 0.03, face, sx * 0.13, 0.5, -0.41); }
    box(root, 0.08, 0.06, 0.03, face, 0, 0.35, -0.43);
    box(root, 0.3, 0.06, 0.03, face, 0, 0.24, -0.42); box(root, 0.06, 0.04, 0.03, face, -0.08, 0.2, -0.425); box(root, 0.06, 0.04, 0.03, face, 0.08, 0.2, -0.425);
    o.anim = (t) => { face.color.setHex(0xffd040).multiplyScalar(0.85 + Math.sin(t * 7) * 0.08 + Math.sin(t * 13) * 0.05); };
  } else if (kind === 'snowman') {
    // 0.20 겨울: 눈사람
    const snow = mat(0xf6f8fc), coal = mat(0x2a2a30), carrot = mat(0xf08a30), scarf = mat(0xd83a3a), hat = mat(0x2a2a36), twig = mat(0x6a4a30);
    for (const [r, y] of [[0.42, 0.4], [0.32, 1.0], [0.24, 1.48]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), snow); b.position.y = y; root.add(b); }
    for (const sx of [-1, 1]) box(root, 0.05, 0.05, 0.03, coal, sx * 0.08, 1.54, -0.225);
    for (const y of [0.9, 1.04, 1.18]) box(root, 0.05, 0.05, 0.03, coal, 0, y, y > 1.1 ? -0.235 : -0.31);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.2, 6), carrot); nose.rotation.x = -Math.PI / 2; nose.position.set(0, 1.47, -0.33); root.add(nose);
    const sc = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 6, 16), scarf); sc.rotation.x = Math.PI / 2; sc.position.y = 1.27; root.add(sc);
    box(root, 0.08, 0.3, 0.04, scarf, 0.14, 1.1, -0.2);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 12), hat); brim.position.y = 1.68; root.add(brim);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.26, 12), hat); crown.position.y = 1.83; root.add(crown);
    for (const sx of [-1, 1]) { const arm = box(root, 0.5, 0.04, 0.04, twig, sx * 0.5, 1.12, 0); arm.rotation.z = sx * 0.5; }
  } else if (kind === 'xmas') {
    // 0.20 겨울: 크리스마스 트리 (꼬마전구가 깜빡이고 별이 돈다)
    const green = mat(0x2a7a3a), green2 = mat(0x3a8a4a), bark = mat(0x6a4a30), starM = mat(0xffe066, true);
    for (const [r, h, y, m] of [[0.75, 0.9, 0.7, green], [0.6, 0.8, 1.25, green2], [0.42, 0.7, 1.75, green]]) { const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), m); c.position.y = y; root.add(c); }
    const lights = [];
    const lc = [0xff5a5a, 0xffe066, 0x6ab8ff, 0x8fe07a, 0xf47eaa];
    for (let i = 0; i < 18; i++) {
      const y = 0.4 + (i / 18) * 1.6, r = 0.7 * (1 - (y - 0.3) / 1.9) + 0.06, a = i * 2.3;
      const m = mat(lc[i % lc.length], true);
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 4), m); b.position.set(Math.cos(a) * r, y, Math.sin(a) * r); root.add(b); lights.push(b);
    }
    const star = new THREE.Mesh(starGeo(0.16), starM); star.position.y = 2.22; root.add(star);
    const gift = (w, h, c, rb, x, z) => { box(root, w, h, w, mat(c), x, h / 2, z); box(root, 0.06, h + 0.005, w + 0.01, mat(rb), x, 0.005 + (h + 0.005) / 2, z); };
    gift(0.26, 0.2, 0xd83a3a, 0xf2c230, -0.42, -0.36);
    gift(0.22, 0.16, 0x3a6ae0, 0xf2f2f2, 0.42, -0.3);
    o.anim = (t) => { star.rotation.y = t * 1.2; lights.forEach((b, i) => { b.visible = Math.sin(t * 2.5 + i * 1.3) > -0.4; }); };
    void bark;
  } else if (kind === 'florist' || kind === 'cafe' || kind === 'tailor') {
    // 0.26 마을 가게: 줄무늬 차양 노점 + 가게마다 다른 물건과 주인
    const C = {
      florist: { a: 0xf08ab0, b: 0xfff4f8, sign: 0xfff0f6, mark: 0xe85a8a, npc: { shirt: 0xf0a0c0, pants: 0x6a8a4a, apron: 0xfaf0e0, hair: 0x3a2214, hat: 0xf6d6e4 } },
      cafe: { a: 0x8a5a3a, b: 0xf6e8d0, sign: 0xf6ead6, mark: 0x6a3a20, npc: { shirt: 0x3a3a3a, pants: 0x2a2a30, apron: 0x7a4a2a, hair: 0x2a1a14, hat: 0x2a2a2a } },
      tailor: { a: 0x2a3a7a, b: 0xf4f0e8, sign: 0xe8ecf8, mark: 0xd8b030, npc: { shirt: 0x7a4ab0, pants: 0x2a2a36, apron: 0xe8e0d0, hair: 0x6a6a6a, hat: 0x2a3a7a } },
    }[kind];
    const wood = mat(0x8a6034), top = mat(0xd8b078), A = mat(C.a), Bm = mat(C.b), sign = mat(C.sign), mark = mat(C.mark);
    box(root, 1.08, 0.06, 0.72, top, 0, 0.655, 0);
    box(root, 1.0, 0.6, 0.64, wood, 0, 0.32, 0);
    for (const sx of [-1, 1]) { box(root, 0.08, 1.35, 0.08, wood, sx * 0.48, 1.36, -0.32); box(root, 0.08, 2.03, 0.08, wood, sx * 0.48, 1.015, 1.0); }
    for (let i = 0; i < 6; i++) {
      const x = -0.54 + 0.09 + i * 0.18, m = i % 2 ? Bm : A;
      box(root, 0.18, 0.06, 1.5, m, x, 2.06, 0.25);
      box(root, 0.18, 0.08, 0.04, m, x, 1.99, -0.48);
    }
    box(root, 0.7, 0.2, 0.04, sign, 0, 2.22, -0.5);
    if (kind === 'florist') {
      box(root, 0.08, 0.1, 0.02, mark, -0.06, 2.22, -0.53); box(root, 0.08, 0.1, 0.02, mark, 0.06, 2.22, -0.53); box(root, 0.04, 0.06, 0.02, mat(0x5a9a48), 0, 2.15, -0.53);
      const cols = [0xe84a5a, 0xf6d040, 0xf6f0f8, 0xb07ae0, 0xf08a30, 0xf08ab0];
      [[-0.34, -0.12], [-0.14, -0.14], [0.06, -0.1], [0.26, -0.14], [-0.24, 0.12], [0.16, 0.12]].forEach(([x, z], i) => {
        box(root, 0.14, 0.12, 0.14, mat(0x6a8ab0), x, 0.74, z);
        box(root, 0.04, 0.12, 0.04, mat(0x4a8a3a), x, 0.86, z);
        box(root, 0.12, 0.08, 0.12, mat(cols[i]), x, 0.96, z);
      });
    } else if (kind === 'cafe') {
      box(root, 0.1, 0.08, 0.02, mark, 0, 2.23, -0.53); box(root, 0.03, 0.05, 0.02, mark, 0.07, 2.23, -0.53);
      const cup = mat(0xf6f6f2), coffee = mat(0x5a3420), cake = mat(0xf6e0b0), cream = mat(0xfff8f0), berry = mat(0xd8283a);
      for (const x of [-0.3, -0.12]) { box(root, 0.09, 0.08, 0.09, cup, x, 0.73, -0.12); box(root, 0.07, 0.01, 0.07, coffee, x, 0.775, -0.12); }
      box(root, 0.18, 0.1, 0.18, cake, 0.24, 0.735, -0.08); box(root, 0.19, 0.03, 0.19, cream, 0.24, 0.8, -0.08); box(root, 0.04, 0.04, 0.04, berry, 0.24, 0.835, -0.08);
      box(root, 0.3, 0.3, 0.2, mat(0x9a9aa4), 0.3, 0.84, 0.2); box(root, 0.06, 0.08, 0.06, mat(0x2a2a30), 0.3, 0.725, 0.07);
    } else {
      box(root, 0.16, 0.03, 0.02, mark, 0, 2.24, -0.53); box(root, 0.03, 0.12, 0.02, mark, 0, 2.19, -0.53);
      [[0xd83a3a, -0.32], [0x3a7ad8, -0.18], [0xf2c230, -0.04], [0x5aa84a, 0.1]].forEach(([c, x]) => { box(root, 0.12, 0.12, 0.4, mat(c), x, 0.75, -0.04); });
      const dummy = mat(0xe8dcc8);
      box(root, 0.05, 0.4, 0.05, wood, 0.32, 0.88, 0.0); box(root, 0.22, 0.28, 0.16, dummy, 0.32, 1.22, 0.0); box(root, 0.24, 0.12, 0.18, mat(0xb04a8a), 0.32, 1.15, 0.0);
    }
    const n = npc(root, mat, box, C.npc, 0.62);
    o.anim = (t, dt, near) => npcAnim(n, root, t, near);
  } else if (kind === 'lighthouse') {
    // 0.26 등대: 빨강·하양 줄무늬 탑, 밤에 불빛이 빙글빙글
    const red = mat(0xd83a3a), white = mat(0xf6f4ee), stone = mat(0x8a8a92), dark = mat(0x3a3a44), lamp = mat(0xfff0a0, true);
    box(root, 1.0, 0.3, 1.0, stone, 0, 0.15, 0);
    for (let i = 0; i < 8; i++) { const w = 0.8 - i * 0.04; box(root, w, 0.5, w, i % 2 ? white : red, 0, 0.55 + i * 0.5, 0); }
    box(root, 0.7, 0.08, 0.7, dark, 0, 4.34, 0);
    for (const [x, z] of [[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28]]) box(root, 0.05, 0.42, 0.05, dark, x, 4.59, z);
    box(root, 0.3, 0.3, 0.3, lamp, 0, 4.56, 0);
    box(root, 0.72, 0.08, 0.72, red, 0, 4.84, 0); box(root, 0.4, 0.16, 0.4, red, 0, 4.96, 0);
    box(root, 0.24, 0.36, 0.04, mat(0x6a4a30), 0, 0.68, -0.41);
    const beamM = mat(0xfff4b0, true, { transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide });
    const beam = new THREE.Group(); beam.position.y = 4.56; root.add(beam);
    for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.9, 5, 10, 1, true), beamM); c.rotation.z = (s * Math.PI) / 2; c.position.x = s * 2.6; beam.add(c); }
    o.anim = (t) => { beam.rotation.y = t * 0.9; beamM.opacity = DECOR_STATE.night ? 0.16 : 0; lamp.color.setHex(DECOR_STATE.night ? 0xfff0a0 : 0xd8d0a0); };
  } else if (kind === 'plaza') {
    // 0.26 축제 광장: 둥근 무대, 깃발 줄, 등불. 기념일·주말 밤에는 불꽃놀이
    const stone = mat(0xd8ccb4), stone2 = mat(0xbcae94), wood = mat(0x8a6034), gold = mat(0xf2c230, true);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.5, 0.2, 16), stone); disc.position.y = 0.1; root.add(disc);
    const disc2 = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.06, 16), stone2); disc2.position.y = 0.23; root.add(disc2);
    box(root, 0.12, 3.2, 0.12, wood, 0, 1.8, 0);
    box(root, 0.3, 0.3, 0.3, gold, 0, 3.5, 0);
    const flagCols = [0xe84a5a, 0xf6d040, 0x4ab0e8, 0x6ad06a, 0xb07ae0];
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const px = Math.cos(a) * 1.3, pz = Math.sin(a) * 1.3;
      box(root, 0.08, 1.8, 0.08, wood, px, 1.1, pz);
      box(root, 0.16, 0.16, 0.16, mat(0xffd070, true), px, 2.08, pz);
      for (let i = 1; i < 6; i++) { const u = i / 6; box(root, 0.1, 0.12, 0.02, mat(flagCols[(i + k) % 5]), px * (1 - u), 3.2 - (3.2 - 1.95) * u - Math.sin(u * Math.PI) * 0.25, pz * (1 - u)); }
    }
    const sparks = [];
    const fwCols = [0xff6a6a, 0xffd04a, 0x7ae0ff, 0xb08aff, 0x8aff9a].map((c) => mat(c, true, { transparent: true, opacity: 1, depthWrite: false }));
    const geo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(geo, fwCols[i % fwCols.length]); m.visible = false; m.position.set(0, -20 - i, 0); root.add(m); sparks.push({ m, v: [0, 0, 0], life: 0 }); }
    let next = 0;
    o.anim = (t, dt) => {
      if (DECOR_STATE.festive && DECOR_STATE.night && t > next) {
        next = t + 1.6 + Math.random() * 1.4;
        const cx = (Math.random() - 0.5) * 6, cy = 9 + Math.random() * 5, cz = (Math.random() - 0.5) * 6, c = (Math.random() * 5) | 0;
        let k = 0;
        for (const p of sparks) { if (p.life > 0 || k >= 14) continue; k++; const a = Math.random() * 6.28, b = Math.random() * 3.14; p.m.material = fwCols[c]; p.m.position.set(cx, cy, cz); p.v = [Math.cos(a) * Math.sin(b) * 4, Math.cos(b) * 4, Math.sin(a) * Math.sin(b) * 4]; p.life = 1.4; p.m.visible = true; }
      }
      for (const p of sparks) {
        if (p.life <= 0) continue;
        p.life -= dt; p.v[1] -= 3 * dt;
        p.m.position.x += p.v[0] * dt; p.m.position.y += p.v[1] * dt; p.m.position.z += p.v[2] * dt;
        p.m.scale.setScalar(Math.max(0.05, p.life / 1.4));
        if (p.life <= 0) p.m.visible = false;
      }
    };
  } else if (kind === 'expogate') {
    // 0.26 동물 전시장 문: 하얀 기둥과 초록 덩굴. 걸어서 지나가면 전시장 섬으로
    const white = mat(0xf4f0e6), vine = mat(0x4a9a4a), gold = mat(0xf0c040, true), rose = mat(0xe85a7a);
    const glowM = mat(0xa8f0b8, true, { transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
    for (const sx of [-1, 1]) {
      box(root, 0.24, 2.3, 0.24, white, sx * 0.62, 1.15, 0);
      box(root, 0.34, 0.14, 0.34, white, sx * 0.62, 0.07, 0);
      for (let i = 0; i < 5; i++) box(root, 0.27, 0.08, 0.27, vine, sx * 0.62, 0.35 + i * 0.45, 0);
      box(root, 0.1, 0.1, 0.1, rose, sx * 0.62 + sx * 0.13, 1.1, -0.1);
    }
    box(root, 1.7, 0.22, 0.32, white, 0, 2.41, 0);
    box(root, 1.0, 0.3, 0.05, gold, 0, 2.7, -0.05);
    box(root, 0.7, 0.18, 0.02, mat(0x2a5a3a), 0, 2.7, -0.085);
    box(root, 0.1, 0.1, 0.02, gold, 0, 2.7, -0.1);
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.1), glowM);
    disc.position.set(0, 1.12, 0); root.add(disc);
    o.anim = (t) => { glowM.opacity = 0.38 + Math.sin(t * 2.0) * 0.12; };
  } else if (kind === 'curator') {
    // 0.26 전시장 안내대 + 큐레이터 소라
    const wood2 = mat(0xe8dcc0), green = mat(0x2a6a4a), gold = mat(0xf2c230);
    box(root, 0.96, 0.05, 0.96, wood2, 0, 0.775, 0);
    box(root, 0.7, 0.4, 0.02, green, 0, 0.45, -0.445);
    box(root, 0.74, 0.04, 0.025, gold, 0, 0.67, -0.4475);
    box(root, 0.3, 0.02, 0.22, mat(0xf6f6f2), -0.18, 0.81, -0.1);
    const n = npc(root, mat, box, { shirt: 0x2a6a4a, pants: 0x2a2a36, apron: 0xf2f2f2, hair: 0x3a2214, hat: 0x2a6a4a }, 0.75);
    o.anim = (t, dt, near) => npcAnim(n, root, t, near);
  } else if (kind === 'tulips') {
    // 0.26 꽃집: 튤립 화단
    const soil = mat(0x6a4a30), frame = mat(0xb08a5a), stem = mat(0x4a9a3a), cols = [0xe84a5a, 0xf6d040, 0xf08ab0, 0xf6f6f2, 0xb07ae0];
    box(root, 1.0, 0.24, 1.0, frame, 0, 0.12, 0);
    box(root, 0.88, 0.04, 0.88, soil, 0, 0.26, 0);
    let k = 0;
    for (let x = -0.3; x <= 0.31; x += 0.2) for (let z = -0.3; z <= 0.31; z += 0.2) {
      box(root, 0.03, 0.28, 0.03, stem, x, 0.42, z);
      box(root, 0.1, 0.12, 0.1, mat(cols[k++ % cols.length]), x, 0.62, z);
    }
  } else if (kind === 'flowercart') {
    // 0.26 꽃집: 꽃수레
    const wood = mat(0xa0703a), wood2 = mat(0x7a5230), wheel = mat(0x4a3a2a), cols = [0xe84a5a, 0xf6d040, 0xf08ab0, 0xb07ae0, 0xf6f6f2, 0xf08a30];
    box(root, 0.9, 0.3, 0.6, wood, 0, 0.55, 0);
    box(root, 0.92, 0.04, 0.62, wood2, 0, 0.72, 0);
    for (const sx of [-1, 1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 12), wheel); w.rotation.z = Math.PI / 2; w.position.set(sx * 0.49, 0.26, 0.05); root.add(w); }
    box(root, 0.05, 0.05, 0.6, wood2, 0.3, 0.5, -0.6);
    box(root, 0.05, 0.05, 0.6, wood2, -0.3, 0.5, -0.6);
    for (let i = 0; i < 12; i++) box(root, 0.14, 0.14, 0.14, mat(cols[i % cols.length]), -0.33 + (i % 4) * 0.22, 0.82 + ((i * 7) % 3) * 0.04, -0.18 + Math.floor(i / 4) * 0.18);
  } else if (kind === 'sunflower') {
    // 0.26 꽃집: 키 큰 해바라기
    const stem = mat(0x4a9a3a), leaf = mat(0x5aac48), petal = mat(0xf6c830), center = mat(0x6a4020);
    box(root, 0.08, 1.6, 0.08, stem, 0, 0.8, 0);
    box(root, 0.3, 0.04, 0.14, leaf, 0.19, 0.7, 0); box(root, 0.3, 0.04, 0.14, leaf, -0.19, 1.0, 0);
    const head = new THREE.Group(); head.position.set(0, 1.7, -0.06); root.add(head);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; box(head, 0.16, 0.16, 0.03, petal, Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0.005 * (i % 2)); }
    box(head, 0.28, 0.28, 0.06, center, 0, 0, -0.02);
    o.anim = (t) => { head.rotation.z = Math.sin(t * 0.7) * 0.08; };
  } else if (kind === 'expostatue') {
    // 0.26 전시장 보상: 받침대 위 금빛 별
    const stone = mat(0xe8e4dc), gold = mat(0xf2c230, true), green = mat(0x2a6a4a);
    box(root, 0.8, 0.2, 0.8, stone, 0, 0.1, 0);
    box(root, 0.6, 0.7, 0.6, stone, 0, 0.55, 0);
    box(root, 0.64, 0.1, 0.64, green, 0, 0.95, 0);
    box(root, 0.4, 0.12, 0.02, gold, 0, 0.55, -0.31);
    const st = new THREE.Mesh(starGeo(0.32, 0.12), gold); st.position.y = 1.45; root.add(st);
    o.anim = (t) => { st.rotation.y = t * 0.8; };
  } else if (kind === 'exparch') {
    // 0.26 전시장 보상: 황금 아치 (지나갈 수 있다)
    const gold = mat(0xf2c230, true), gold2 = mat(0xd8a020), green = mat(0x2a6a4a), rose = mat(0xe85a7a);
    for (const sx of [-1, 1]) { box(root, 0.16, 2.2, 0.16, gold2, sx * 0.62, 1.1, 0); for (let i = 0; i < 4; i++) box(root, 0.08, 0.08, 0.08, rose, sx * 0.62 + sx * 0.13, 0.4 + i * 0.5, -0.1); }
    for (let i = 0; i <= 8; i++) { const a = Math.PI * (i / 8); box(root, 0.18, 0.18, 0.2 + (i % 2) * 0.02, i % 2 ? gold : green, -Math.cos(a) * 0.62, 2.2 + Math.sin(a) * 0.42, 0); }
    const st = new THREE.Mesh(starGeo(0.2, 0.08), gold); st.position.set(0, 2.9, 0); root.add(st);
    o.anim = (t) => { st.rotation.y = t; };
  } else return null;
  root.rotation.y = ((rot | 0) & 3) * (Math.PI / 2); // 놓을 때 고른 쪽으로 (90도씩)
  return o;
}
// 0.20 마을 사람 (상점 주인·경매사): 계산대 뒤 z에 선다. c: 옷 색
function npc(root, mat, box, c, z) {
  const skin = mat(0xf0c8a0), dark = mat(0x2a2020), shirt = mat(c.shirt), pants = mat(c.pants);
  for (const sx of [-1, 1]) box(root, 0.12, 0.5, 0.14, pants, sx * 0.08, 0.25, z);
  box(root, 0.36, 0.42, 0.22, shirt, 0, 0.71, z);
  box(root, 0.3, 0.36, 0.02, mat(c.apron), 0, 0.68, z - 0.12);
  const head = new THREE.Group(); head.position.set(0, 0.92, z); root.add(head);
  box(head, 0.3, 0.3, 0.28, skin, 0, 0.15, 0);
  for (const sx of [-1, 1]) box(head, 0.05, 0.05, 0.02, dark, sx * 0.07, 0.17, -0.15);
  box(head, 0.1, 0.03, 0.02, mat(0xc0504a), 0, 0.07, -0.15);
  box(head, 0.32, 0.08, 0.3, mat(c.hair), 0, 0.32, 0.02);
  const hat = mat(c.hat);
  if (c.tall) { box(head, 0.4, 0.03, 0.38, hat, 0, 0.375, 0.02); box(head, 0.26, 0.24, 0.26, hat, 0, 0.51, 0.02); box(head, 0.27, 0.05, 0.27, mat(0xb02a3a), 0, 0.43, 0.02); }
  else { box(head, 0.46, 0.03, 0.44, hat, 0, 0.375, 0.02); box(head, 0.3, 0.1, 0.28, hat, 0, 0.44, 0.02); }
  const arms = [-1, 1].map((sx) => {
    const g = new THREE.Group(); g.position.set(sx * 0.23, 0.9, z); root.add(g);
    box(g, 0.1, 0.36, 0.12, shirt, 0, -0.16, 0); box(g, 0.08, 0.08, 0.1, skin, 0, -0.38, 0);
    return g;
  });
  return { head, arms };
}
// 가까이(5칸) 오면 오른손을 흔들고 고개를 끄덕인다
function npcAnim(n, root, t, near) {
  let close = false;
  if (near) { const p = root.position; close = Math.hypot(near[0] - p.x, near[2] - p.z) < 5 && Math.abs(near[1] - p.y) < 4; }
  const arm = n.arms[1];
  arm.rotation.z = close ? 2.5 + Math.sin(t * 9) * 0.35 : arm.rotation.z * 0.9;
  n.head.rotation.x = close ? Math.sin(t * 3) * 0.08 : Math.sin(t * 0.8) * 0.03;
  n.head.rotation.y = Math.sin(t * 0.5) * 0.15;
}

// 장식의 앞(얼굴)이 r=0일 때 바라보는 쪽: 대부분 -z, 동상(동물)은 +z라서 반 바퀴 더 돈다
export const DECOR_FRONT = { gold: 2, rainbow: 2 };
// 놓는 사람을 바라보게 하는 방향 (yaw: 그 사람이 보는 쪽)
export function facingToward(kind, yaw) {
  const q = Math.round((yaw + Math.PI) / (Math.PI / 2));
  return ((((q + (DECOR_FRONT[kind] || 0)) % 4) + 4) % 4);
}

function dispose(o) {
  if (o.animal) disposeAnimal(o.animal);
  o.root.traverse((c) => { if (c.geometry) c.geometry.dispose(); });
  for (const [m] of o.mats) m.dispose();
}

// 0.26: 밤인가, 축제인가 (등대 불빛·광장 불꽃놀이)
export const DECOR_STATE = { night: false, festive: false };

export class DecorView {
  constructor(scene) {
    this.scene = scene;
    this.chunks = new Map(); // 청크 번호 → Map(자리 → 장식)
    this.t = 0;
  }
  // list: [[x, y, z, kind, rot]] (세계 좌표)
  setChunk(cid, list) {
    let m = this.chunks.get(cid);
    if (!m && !list.length) return;
    if (!m) { m = new Map(); this.chunks.set(cid, m); }
    const want = new Set();
    for (const [x, y, z, kind, rot] of list) {
      const k = `${x},${y},${z},${kind},${rot}`;
      want.add(k);
      if (m.has(k)) continue;
      const o = decorModel(kind, rot);
      if (!o) continue;
      o.root.position.set(x + 0.5, y, z + 0.5);
      this.scene.add(o.root);
      m.set(k, o);
    }
    for (const [k, o] of m) if (!want.has(k)) { this.scene.remove(o.root); dispose(o); m.delete(k); }
    if (!m.size) this.chunks.delete(cid);
  }
  clear() {
    for (const m of this.chunks.values()) for (const o of m.values()) { this.scene.remove(o.root); dispose(o); }
    this.chunks.clear();
  }
  count() { let n = 0; for (const m of this.chunks.values()) n += m.size; return n; }
  update(dt, daylight) {
    this.t += dt;
    DECOR_STATE.night = daylight < 0.4;
    const dl = Math.max(0.3, daylight);
    for (const m of this.chunks.values()) for (const o of m.values()) {
      if (o.anim) o.anim(this.t, dt, this.near);
      for (const [mt, hex, glow] of o.mats) if (!glow) mt.color.setHex(hex).multiplyScalar(dl);
    }
  }
}
