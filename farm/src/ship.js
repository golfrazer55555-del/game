// 0.27 무역상의 배: 무역상이 와 있는 동안 고향섬 가장자리 하늘에 떠 있다. 탭하면 무역상 창.
// 블록이 아니라 보여 주기용 모형 (세계를 바꾸지 않는다). 자리는 둘레에서 블록이 없는 쪽을 고른다.
import * as THREE from 'three';
import { ISLANDS } from './terrain.js';
import { makeVillager } from './isle.js';

export const MARCO_LOOK = { shirt: 0x2a5a8a, pants: 0xe8e0d0, hair: 0x3a2214, skin: 0xe0b088, hat: 0x1a2a4a };
export const SHIP = { LEN: 7, W: 2.6 }; // 고르는 자리 크기 (배 길이·폭, 칸)

// 고향섬 둘레에서 배가 들어갈 빈 하늘 (배 머리는 섬 쪽을 따라 옆으로 댄다)
export function shipSpot(world) {
  const H = ISLANDS.find((i) => i.id === 'home');
  for (let d = H.r + 5; d <= H.r + 20; d += 3) {
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2 + 0.4;
      const cx = H.cx + Math.cos(a) * d, cz = H.cz + Math.sin(a) * d;
      const yaw = -a; // 배 길이 방향이 섬 둘레를 따라 (반지름에 수직)
      const ux = -Math.sin(a), uz = Math.cos(a);
      let free = true;
      for (let s = -SHIP.LEN / 2 - 1; s <= SHIP.LEN / 2 + 1 && free; s += 1) for (let w = -2; w <= 2 && free; w++) {
        const x = Math.floor(cx + ux * s + Math.cos(a) * w), z = Math.floor(cz + uz * s + Math.sin(a) * w);
        for (let y = H.top - 3; y <= H.top + 7; y++) if (world.get(x, y, z)) { free = false; break; }
      }
      if (free) return { pos: [cx, H.top - 1, cz], yaw };
    }
  }
  return { pos: [H.cx + H.r + 8, H.top - 1, H.cz], yaw: 0 };
}

const freeObj = (o) => o.traverse((c) => { if (c.geometry) c.geometry.dispose(); if (c.material) (Array.isArray(c.material) ? c.material : [c.material]).forEach((m) => m.dispose()); });

export function shipModel() {
  const root = new THREE.Group(), hull = new THREE.Group();
  root.add(hull);
  const mat = (c, glow) => (glow ? new THREE.MeshBasicMaterial({ color: c }) : new THREE.MeshLambertMaterial({ color: c }));
  const box = (p, w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); p.add(b); return b; };
  const wood = mat(0x8a5a30), wood2 = mat(0x6a4020), deck = mat(0xc8985a), red = mat(0xc83a3a), white = mat(0xf6f2e8), gold = mat(0xf2c230, true), cloud = mat(0xffffff), rope = mat(0xd8c8a0);
  // 배 몸통 (길이는 x 방향): 아래로 갈수록 좁다
  box(hull, 6.0, 0.5, 2.2, wood, 0, 0.25, 0);
  box(hull, 5.0, 0.5, 1.7, wood2, 0, -0.25, 0);
  box(hull, 3.6, 0.4, 1.1, wood, 0, -0.7, 0);
  box(hull, 1.0, 0.7, 1.4, wood, 3.4, 0.45, 0); // 뱃머리
  box(hull, 0.6, 0.5, 0.9, wood2, 4.1, 0.65, 0);
  box(hull, 1.2, 1.1, 2.0, wood2, -2.7, 0.95, 0); // 고물 선실
  box(hull, 1.3, 0.12, 2.1, red, -2.7, 1.56, 0);
  for (const sz of [-1, 1]) for (const x of [-1.6, -0.4, 0.8, 2.0]) box(hull, 0.1, 0.35, 0.1, wood2, x, 0.67, sz * 1.0);
  for (const sz of [-1, 1]) box(hull, 5.2, 0.08, 0.08, rope, 0.2, 0.86, sz * 1.0);
  box(hull, 5.8, 0.06, 1.9, deck, 0.1, 0.54, 0);
  for (const sz of [-1, 1]) box(hull, 5.2, 0.12, 0.04, gold, 0.1, 0.12, sz * 1.12);
  // 돛대와 돛
  box(hull, 0.16, 4.2, 0.16, wood2, 0.4, 2.62, 0);
  box(hull, 0.12, 2.6, 0.12, wood2, 2.4, 1.85, 0);
  const sail = box(hull, 0.06, 2.0, 2.6, white, 0.5, 3.0, 0);
  box(hull, 0.07, 0.4, 2.62, red, 0.5, 2.3, 0);
  const sail2 = box(hull, 0.06, 1.3, 1.7, white, 2.5, 2.3, 0);
  box(hull, 0.1, 0.1, 3.0, wood2, 0.4, 4.05, 0);
  box(hull, 0.1, 0.1, 3.0, wood2, 0.4, 1.95, 0);
  const flag = box(hull, 0.04, 0.4, 0.7, red, 0.4, 4.85, 0.38);
  box(hull, 0.05, 0.12, 0.2, gold, 0.4, 4.85, 0.38).position.x = 0.43;
  // 동물 우리와 짐
  for (const [x, z] of [[1.4, -0.5], [1.4, 0.5]]) box(hull, 0.6, 0.5, 0.6, mat(0xb08850), x, 0.81, z);
  box(hull, 0.5, 0.4, 0.5, mat(0x7a5a8a), -1.3, 0.76, 0.6);
  box(hull, 0.4, 0.3, 0.4, mat(0x4a8a6a), -1.3, 0.71, -0.6);
  // 배 밑 구름 (하늘을 떠다닌다)
  const puffs = [];
  for (let i = 0; i < 7; i++) { const s = 0.9 + (i % 3) * 0.3; const p = box(root, s, s * 0.6, s, cloud, -3 + i * 1.0, -1.1 - (i % 2) * 0.2, (i % 2 ? 0.5 : -0.4)); puffs.push(p); }
  // 뱃전 등불
  const lamp = box(hull, 0.2, 0.25, 0.2, mat(0xffe080, true), 3.9, 1.1, 0);
  // 무역상 마르코 (갑판 위, 섬 쪽을 본다)
  const v = makeVillager(MARCO_LOOK);
  v.root.position.set(-0.8, 0.56, 0.5);
  v.root.rotation.y = Math.PI;
  hull.add(v.root);
  const anim = (t) => {
    hull.position.y = Math.sin(t * 0.8) * 0.12;
    hull.rotation.x = Math.sin(t * 0.6) * 0.03;
    sail.scale.z = 1 + Math.sin(t * 1.3) * 0.03; sail2.scale.z = 1 + Math.sin(t * 1.3 + 1) * 0.03;
    flag.rotation.y = Math.sin(t * 3) * 0.3;
    v.arms[0].rotation.x = Math.sin(t * 1.5) > 0.6 ? -2.4 : 0; // 가끔 손을 흔든다
    puffs.forEach((p, i) => { p.position.y = -1.1 - (i % 2) * 0.2 + Math.sin(t * 0.7 + i) * 0.08; });
    lamp.visible = true;
  };
  return { root, anim };
}

export class ShipView {
  constructor(scene) { this.scene = scene; this.m = null; this.spot = null; this.t = 0; }
  clear() { if (this.m) { this.scene.remove(this.m.root); freeObj(this.m.root); this.m = null; } this.spot = null; }
  // here: 무역상이 와 있나
  update(dt, here, world) {
    this.t += dt;
    if (!here) { if (this.m) this.clear(); return; }
    if (!this.m) {
      this.spot = shipSpot(world);
      this.m = shipModel();
      this.m.root.position.set(...this.spot.pos);
      this.m.root.rotation.y = this.spot.yaw;
      this.scene.add(this.m.root);
    }
    this.m.anim(this.t);
  }
  // 바라보는 배 (거리) 또는 null. 배 둘레를 대충 상자 하나로
  hit(eye, dir, rayBox, max) {
    if (!this.m) return null;
    const [x, y, z] = this.spot.pos;
    const t = rayBox(eye, dir, x - 3.6, y - 1.4, z - 3.6, x + 3.6, y + 5, z + 3.6);
    return t !== null && t < max ? { t } : null;
  }
}
