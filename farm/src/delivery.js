// 하늘 배달 (0.18): 하늘에 떠 있는 배달 자리(0.23부터 작은 섬)에 구름 농사선을 타고 닿으면, 가방의 물건을 건네고 보상을 받는다.
// 게시판(board.js)에 걸리고, 고리 그림은 DeliveryView가 그린다. 그래픽과 무관한 부분은 위쪽에.
import * as THREE from 'three';
import { PRICES, WORLD } from './config.js';
import { ITEMS } from './items.js';
import { SEASON_CROPS } from './season.js';
import { label } from './isle.js';

export const SKY = {
  N: 2,            // 한 번에 걸리는 하늘 배달 수
  R: 3.2,          // 고리 가운데에서 이만큼 안에 들어오면 건넨다
  Y: [42, 50],     // 고리 높이 (섬보다 훨씬 위: 나는 농기계로만 닿는다)
  MIN_D: 32,       // 고향섬에서 적어도 이만큼 떨어진 곳
  MAX_D: 90,       // 가장 먼 곳
  TOP: -2.0,       // 0.23: 작은 섬의 풀밭 높이 (배달 자리 가운데보다 아래: 섬에 내려앉으면 닿는다)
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

// ───── 배달 섬 그림 ─────
export class DeliveryView {
  constructor(scene) {
    this.scene = scene;
    this.items = new Map(); // id → { g, ring, mats }
    this.t = 0;
  }
  // 0.23: 노란 고리 대신 작은 떠 있는 섬. 섬 위(가운데 착륙 자리)에 내려앉으면 건넨다
  make(o) {
    const g = new THREE.Group();
    const mats = [];
    const m = (hex, op = 1) => { const x = new THREE.MeshBasicMaterial({ color: hex, transparent: op < 1, opacity: op, depthWrite: op >= 1 }); mats.push(x); return x; };
    const k = Math.max(0, PLACES.indexOf(o.place)), roofC = [0xd8564a, 0x4a7ad8, 0xe0a030, 0x8a5ad0, 0x4aa060, 0xf090b0, 0x40a8b8, 0xf07a30][k % 8];
    const isle = new THREE.Group(); isle.position.y = SKY.TOP; g.add(isle);
    const add = (geo, mt, x, y, z) => { const me = new THREE.Mesh(geo, mt); me.position.set(x, y, z); isle.add(me); return me; };
    // 계단처럼 좁아지는 땅: 풀 → 흙 → 돌 (위쪽 면이 y=0)
    const grass = m(0x6ab04a), dirt = m(0x86603f), stone = m(0x8a8c92), stone2 = m(0x74767c);
    add(new THREE.CylinderGeometry(3.2, 3.2, 0.5, 8), grass, 0, -0.25, 0);
    add(new THREE.CylinderGeometry(3.1, 2.7, 0.9, 8), dirt, 0, -0.95, 0);
    add(new THREE.CylinderGeometry(2.6, 1.9, 1.1, 8), stone, 0, -1.95, 0);
    add(new THREE.CylinderGeometry(1.8, 0.9, 1.2, 7), stone2, 0, -3.1, 0);
    add(new THREE.CylinderGeometry(0.8, 0.15, 1.1, 6), stone, 0, -4.25, 0);
    // 착륙 자리 (연한 노란 원)
    const pad = add(new THREE.CylinderGeometry(1.2, 1.2, 0.06, 20), m(0xffe78a), 0, 0.03, 0);
    add(new THREE.CylinderGeometry(0.9, 0.9, 0.08, 20), m(0xfff6d0), 0, 0.04, 0);
    // 작은 집
    const wall = m(0xf2e6cc), roof = m(roofC), door = m(0x6b4426), win = m(0x9fd8ff);
    add(new THREE.BoxGeometry(1.4, 1.1, 1.2), wall, -1.7, 0.55, -1.0);
    const rf = add(new THREE.ConeGeometry(1.15, 0.8, 4), roof, -1.7, 1.5, -1.0); rf.rotation.y = Math.PI / 4;
    add(new THREE.BoxGeometry(0.36, 0.62, 0.04), door, -1.7, 0.31, -0.38);
    add(new THREE.BoxGeometry(0.3, 0.26, 0.04), win, -2.12, 0.66, -0.38);
    add(new THREE.BoxGeometry(0.22, 0.4, 0.22), m(0xa05040), -1.35, 1.75, -1.2); // 굴뚝
    // 나무 두 그루
    const trunk = m(0x6a4e30), leaf = m(0x4a9a3a), leaf2 = m(0x5ab048);
    for (const [x, z, h] of [[1.9, -1.3, 1.0], [2.1, 0.9, 0.8]]) { add(new THREE.BoxGeometry(0.22, h, 0.22), trunk, x, h / 2, z); add(new THREE.BoxGeometry(0.9, 0.8, 0.9), x > 2 ? leaf2 : leaf, x, h + 0.35, z); }
    // 우체통과 깃발
    add(new THREE.BoxGeometry(0.1, 0.8, 0.1), m(0x6b4426), 1.4, 0.4, 1.6);
    add(new THREE.BoxGeometry(0.46, 0.36, 0.34), m(0xe8564a), 1.4, 0.98, 1.6);
    add(new THREE.BoxGeometry(0.5, 0.06, 0.38), m(0xf0c75a), 1.4, 1.19, 1.6);
    add(new THREE.BoxGeometry(0.06, 1.6, 0.06), m(0xe8e8e8), -0.6, 0.8, 2.3);
    const flag = add(new THREE.BoxGeometry(0.55, 0.32, 0.03), m(roofC), -0.32, 1.42, 2.3);
    // 섬 아래 구름
    const cloud = m(0xffffff), cloud2 = m(0xdbe6f2);
    for (let i = 0; i < 7; i++) {
      const sph = new THREE.Mesh(new THREE.SphereGeometry(0.7 + (i % 3) * 0.18, 10, 7), i % 2 ? cloud2 : cloud);
      const ang = (i / 7) * Math.PI * 2;
      sph.position.set(Math.cos(ang) * 2.2, -2.2 - (i % 2) * 0.5, Math.sin(ang) * 2.2); sph.scale.y = 0.55; isle.add(sph);
    }
    // 이름표와 멀리서도 보이는 빛기둥
    const tag = label([`📮 ${o.place}`, `${ITEMS[o.item] ? ITEMS[o.item].name : ''} ${o.n}개`]);
    tag.position.set(0, 3.0, 0); isle.add(tag);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 40, 8, 1, true), m(0xfff6a0, 0.22));
    beam.position.y = 20 + SKY.TOP; g.add(beam);
    g.position.set(o.pos[0], o.pos[1], o.pos[2]);
    this.scene.add(g);
    return { g, isle, pad, flag, tag, mats };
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
    v.g.traverse((c) => { if (c.geometry) c.geometry.dispose(); if (c.isSprite && c.material.map) { c.material.map.dispose(); c.material.dispose(); } });
    for (const m of v.mats) m.dispose();
    this.items.delete(id);
  }
  clear() { for (const [id, v] of this.items) this.drop(id, v); }
  update(dt, yaw) {
    this.t += dt;
    for (const v of this.items.values()) {
      v.isle.position.y = SKY.TOP + Math.sin(this.t * 0.8 + v.g.position.x) * 0.12; // 둥실둥실
      v.flag.rotation.y = Math.sin(this.t * 3) * 0.25;
      void yaw;
    }
  }
}
