// 장식물의 위쪽 모양 (블록 메시 위에 따로 그린다): 허수아비 · 꽃 아치 · 분수 · 풍차 · 황금/무지개 동상 · 은하수 수정탑
// 청크를 다시 그릴 때 그 청크의 장식 목록을 받아 늘리고 줄인다
import * as THREE from 'three';
import { buildAnimal, disposeAnimal } from './models.js';
import { allPhenotypes } from './genetics.js';

function statueAnimal(species, color, scale) {
  const ph = allPhenotypes(species).find((p) => p.color === color) || allPhenotypes(species)[0];
  const m = buildAnimal({ id: 7, species, genes: { color: [ph.color, ph.color], pattern: [ph.pattern, ph.pattern], size: 0.9, yld: 0.5, temper: 0.5 } });
  m.root.scale.setScalar(scale);
  if (m.far) m.far.visible = false;
  return m;
}

// 한 장식: { root, mats: [[mat, hex, glow]], anim(t, dt), animal? }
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
  } else if (kind === 'gold' || kind === 'rainbow') {
    const a = kind === 'gold' ? statueAnimal('sheep', 'G', 1.35) : statueAnimal('cow', 'R', 1.1);
    a.root.position.y = 0.5;
    root.add(a.root);
    o.animal = a;
    o.anim = (t) => { a.root.rotation.y = Math.sin(t * 0.3) * 0.25; if (a.glow) a.glow.material.opacity = 0.18 + Math.sin(t * 2) * 0.06; };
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
  } else return null;
  root.rotation.y = ((rot | 0) & 3) * (Math.PI / 2); // 놓을 때 고른 쪽으로 (90도씩)
  return o;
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
    const dl = Math.max(0.3, daylight);
    for (const m of this.chunks.values()) for (const o of m.values()) {
      if (o.anim) o.anim(this.t, dt);
      for (const [mt, hex, glow] of o.mats) if (!glow) mt.color.setHex(hex).multiplyScalar(dl);
    }
  }
}
