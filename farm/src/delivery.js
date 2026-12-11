// 하늘 배달 (0.18): 하늘에 떠 있는 배달 고리를 구름 농사선을 타고 지나가면, 가방의 물건을 건네고 보상을 받는다.
// 게시판(board.js)에 걸리고, 고리 그림은 DeliveryView가 그린다. 그래픽과 무관한 부분은 위쪽에.
import * as THREE from 'three';
import { PRICES, WORLD } from './config.js';
import { ITEMS } from './items.js';
import { SEASON_CROPS } from './season.js';

export const SKY = {
  N: 2,            // 한 번에 걸리는 하늘 배달 수
  R: 3.2,          // 고리 가운데에서 이만큼 안에 들어오면 건넨다
  Y: [42, 50],     // 고리 높이 (섬보다 훨씬 위: 나는 농기계로만 닿는다)
  MIN_D: 32,       // 고향섬에서 적어도 이만큼 떨어진 곳
  MAX_D: 90,       // 가장 먼 곳
};
const PLACES = ['구름 등대', '바람 우체국', '무지개 다리 쉼터', '별빛 정거장', '하늘 과수원 오두막', '솜사탕 구름집', '새털 마을', '해돋이 전망대'];
const WHO = ['등대지기 할머니', '우체부 비둘기 아저씨', '쉼터 주인 하늘이', '정거장 역무원', '오두막 꼬마', '구름집 요리사', '새털 마을 촌장님', '전망대 사진사'];
// [물건, 최소, 최대]
const GOODS = [['wheat', 12, 24], ['carrot', 8, 16], ['egg', 6, 12], ['milk', 3, 6], ['wool_w', 4, 8], ['bread', 3, 6], ['apple', 6, 12],
  ['fish_crucian', 3, 5], ['fish_trout', 2, 4]];
// 0.21: 그 계절 작물도 (철 지난 것은 구하기 어려우니 빼고)
const SEASON_GOODS = { pea: [10, 20], cabbage: [3, 6], watermelon: [2, 4], corn: [8, 16], sweetpotato: [8, 16], napa: [3, 6], spinach: [10, 20], radish: [4, 8] };
export const SKY_GOODS = [...GOODS.map((g) => g[0]), ...Object.keys(SEASON_GOODS)];
const goodsFor = (season) => [...GOODS, ...Object.entries(SEASON_GOODS).filter(([k]) => SEASON_CROPS[k].season === season).map(([k, [a, b]]) => [k, a, b])];

// 고향섬 가운데 (64, 64)
export function makeSky(r, id, home = [64, 64], season = null) {
  const k = (r() * PLACES.length) | 0;
  const goods = goodsFor(season);
  const [item, a, b] = goods[(r() * goods.length) | 0];
  const n = a + ((r() * (b - a + 1)) | 0);
  let x = 64, z = 64;
  // 고향섬 둘레 SKY.MIN_D~SKY.MAX_D 칸 (0.19: 세계가 넓어져 거리로 정한다)
  const ang = r() * Math.PI * 2, dd = SKY.MIN_D + r() * (SKY.MAX_D - SKY.MIN_D);
  x = Math.round(home[0] + Math.cos(ang) * dd); z = Math.round(home[1] + Math.sin(ang) * dd);
  x = Math.max(-WORLD.OX + 8, Math.min(WORLD.SX - WORLD.OX - 9, x)); z = Math.max(-WORLD.OZ + 8, Math.min(WORLD.SZ - WORLD.OZ - 9, z));
  const y = SKY.Y[0] + Math.floor(r() * (SKY.Y[1] - SKY.Y[0] + 1));
  const dist = Math.hypot(x - home[0], z - home[1]);
  const reward = Math.round((PRICES[item] * n * 2.5 + 150 + dist * 4) / 10) * 10;
  const extra = r() < 0.3 ? { clover4: 1 } : {};
  return { id, place: PLACES[k], who: WHO[k], item, n, pos: [x + 0.5, y + 0.5, z + 0.5], reward, extra, done: false };
}
export const skyText = (o) => `${ITEMS[o.item].name} ${o.n}개를 ${o.place}에`;
export const skyOk = (o) => !!(o && ITEMS[o.item] && Array.isArray(o.pos) && o.pos.length === 3 && o.pos.every(Number.isFinite) && o.n > 0);
export const nearSky = (o, p) => Math.hypot(o.pos[0] - p[0], o.pos[1] - (p[1] + 0.8), o.pos[2] - p[2]) <= SKY.R;

// ───── 고리 그림 ─────
export class DeliveryView {
  constructor(scene) {
    this.scene = scene;
    this.items = new Map(); // id → { g, ring, mats }
    this.t = 0;
  }
  make(o) {
    const g = new THREE.Group();
    const mats = [];
    const m = (hex, op = 1) => { const x = new THREE.MeshBasicMaterial({ color: hex, transparent: op < 1, opacity: op, depthWrite: op >= 1 }); mats.push(x); return x; };
    const ring = new THREE.Mesh(new THREE.TorusGeometry(SKY.R * 0.8, 0.14, 8, 32), m(0xffe14a));
    g.add(ring);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(SKY.R * 0.8 - 0.3, 0.05, 6, 32), m(0xffffff, 0.8));
    ring.add(inner);
    // 구름 받침과 우체통
    const cloud = m(0xffffff), cloud2 = m(0xdbe6f2);
    for (let i = 0; i < 6; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.5 + (i % 3) * 0.12, 10, 7), i % 2 ? cloud2 : cloud);
      const a = (i / 6) * Math.PI * 2;
      s.position.set(Math.cos(a) * 0.8, -SKY.R - 0.3, Math.sin(a) * 0.6); s.scale.y = 0.6; g.add(s);
    }
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 0.12), m(0x6b4426)); post.position.set(0, -SKY.R + 0.3, 0); g.add(post);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.36), m(0xe8564a)); box.position.set(0, -SKY.R + 0.9, 0); g.add(box);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.06, 0.4), m(0xf0c75a)); lid.position.set(0, -SKY.R + 1.13, 0); g.add(lid);
    // 멀리서도 보이는 빛기둥
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 40, 8, 1, true), m(0xfff6a0, 0.22));
    beam.position.y = 20 + SKY.R; g.add(beam);
    g.position.set(o.pos[0], o.pos[1], o.pos[2]);
    this.scene.add(g);
    return { g, ring, mats };
  }
  // list: 아직 안 끝난 하늘 배달
  sync(list) {
    const want = new Set();
    for (const o of list) {
      if (o.done) continue;
      want.add(o.id);
      if (!this.items.has(o.id)) this.items.set(o.id, this.make(o));
    }
    for (const [id, v] of this.items) if (!want.has(id)) this.drop(id, v);
  }
  drop(id, v) {
    this.scene.remove(v.g);
    v.g.traverse((c) => { if (c.geometry) c.geometry.dispose(); });
    for (const m of v.mats) m.dispose();
    this.items.delete(id);
  }
  clear() { for (const [id, v] of this.items) this.drop(id, v); }
  update(dt, yaw) {
    this.t += dt;
    for (const v of this.items.values()) {
      v.ring.rotation.y = yaw; // 늘 나를 향해 (통과하기 쉽게)
      v.ring.rotation.z = this.t * 0.6;
    }
  }
}
