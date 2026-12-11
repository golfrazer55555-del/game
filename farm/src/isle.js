// 0.20: 경매장 섬 — 경매장을 탭하면 순간이동해서, 울타리 안의 오늘 경매 동물을 직접 보고 값을 부른다
// - 섬은 방장(혼자 하기) 세계에 한 번 만든다 (블록이라 같이하기 친구에게도 그대로 간다)
// - 울타리 안 동물은 경매 목록으로 그때그때 그리는 '보여 주기용' 모형 (진짜 동물이 아니다)
import * as THREE from 'three';
import { B } from './blocks.js';
import { buildAnimal, disposeAnimal, auraTick } from './models.js';
import { WORLD } from './config.js';

export const ISLE = { cx: 64, cz: -110, top: 30, PENS: 8 };
const PEN_X = [-9, -3, 3, 9], PEN_Z = [-1, -7]; // 가까운 줄(경매대 쪽)부터

// 오늘 섬에 보여 줄 경매 (열린 것만, 마감이 가까운 순, 8마리까지)
export function isleLots(auction) {
  return auction.lots.filter((l) => l.state === 'open').sort((a, b) => a.end - b.end || a.id - b.id).slice(0, ISLE.PENS);
}

// 자리 정보 (블록을 놓지 않고 계산만)
export function isleLayout(cx = ISLE.cx, cz = ISLE.cz, top = ISLE.top) {
  const y = top + 1;
  const pens = [];
  for (const dz of PEN_Z) for (const dx of PEN_X) pens.push([cx + dx, cz + dz]);
  return { c: [cx, top, cz], arrive: [cx + 0.5, y, cz + 7.5], podium: [cx, y, cz + 4], gate: [cx, y, cz + 9], pens, y };
}

const inIsle = (dx, dz) => {
  const ax = Math.abs(dx), az = Math.abs(dz + 0.5);
  if (ax > 13 || az > 11) return false;
  const cx = Math.max(0, ax - 10), cz = Math.max(0, az - 8);
  return cx * cx + cz * cz <= 10;
};

// 섬 만들기 (이미 있으면 그대로). 자리에 남의 블록이 있으면 동쪽으로 비켜 짓는다
export function buildIsle(world, have) {
  if (have && world.get(...have.podium) === B.AUCTION_DESK) return have;
  let cx = ISLE.cx;
  for (let k = 0; k < 6; k++, cx += 40) {
    if (cx + 14 >= WORLD.SX - WORLD.OX) break;
    if (!busy(world, cx, ISLE.cz)) break;
  }
  const L = isleLayout(cx, ISLE.cz, ISLE.top);
  const top = ISLE.top, cz = ISLE.cz;
  // 땅: 위는 풀, 아래로 갈수록 좁아지는 흙·돌
  for (let dx = -14; dx <= 14; dx++) for (let dz = -12; dz <= 12; dz++) {
    if (!inIsle(dx, dz)) continue;
    const x = cx + dx, z = cz + dz;
    const edge = Math.max(Math.abs(dx) / 13, Math.abs(dz + 0.5) / 11);
    const depth = 2 + Math.round((1 - edge) * 6);
    for (let k = 0; k <= depth; k++) world.set(x, top - k, z, k === 0 ? B.GRASS : k < 3 ? B.DIRT : B.STONE);
  }
  // 울타리 (안쪽 3×3, 앞쪽 가운데는 열어 둔 채로 두지 않는다: 동물은 모형이라 도망가지 않지만 보기 좋게 닫는다)
  for (const [px, pz] of L.pens) {
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
      if (Math.abs(dx) < 2 && Math.abs(dz) < 2) { world.set(px + dx, top, pz + dz, B.GRASS); continue; }
      world.set(px + dx, top + 1, pz + dz, B.FENCE);
    }
    world.set(px, top, pz + 3, B.SAND); // 앞 길
  }
  // 길: 도착 자리에서 경매대까지, 울타리 줄 사이
  for (let dx = -12; dx <= 12; dx++) world.set(cx + dx, top, cz + 2, B.SAND);
  for (let dz = 2; dz <= 9; dz++) for (const dx of [-1, 0, 1]) world.set(cx + dx, top, cz + dz, B.SAND);
  for (let dx = -12; dx <= 12; dx++) world.set(cx + dx, top, cz - 4, B.SAND);
  // 경매대 (앞이 남쪽: 도착한 사람을 본다), 구름 문 (집으로), 등불
  world.set(...L.podium, B.AUCTION_DESK); world.setFacing(...L.podium, 2);
  world.set(...L.gate, B.CLOUD_GATE);
  for (const [dx, dz] of [[-3, 5], [3, 5], [-13, 2], [13, 2], [-2, 9], [2, 9]]) {
    if (inIsle(dx, dz)) world.set(cx + dx, top + 1, cz + dz, B.LANTERN);
  }
  for (const [dx, dz] of [[-6, 6], [6, 6], [-9, 4], [9, 4], [-5, 8], [5, 8]]) if (inIsle(dx, dz)) world.set(cx + dx, top + 1, cz + dz, B.FLOWER);
  return L;
}
function busy(world, cx, cz) {
  for (let dx = -14; dx <= 14; dx += 2) for (let dz = -12; dz <= 12; dz += 2) for (let y = ISLE.top - 8; y <= ISLE.top + 6; y += 2) {
    if (world.get(cx + dx, y, cz + dz) !== B.AIR) return true;
  }
  return false;
}

// 이름표 (두 줄)
function label(lines) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const font = 'bold 26px sans-serif';
  g.font = font;
  const w = Math.ceil(Math.max(...lines.map((t) => g.measureText(t).width))) + 22;
  c.width = w; c.height = 34 * lines.length + 8;
  g.font = font;
  g.fillStyle = 'rgba(40,24,10,0.72)';
  g.fillRect(0, 0, c.width, c.height);
  g.textBaseline = 'middle';
  lines.forEach((t, i) => { g.fillStyle = i ? '#ffe066' : '#fff'; g.fillText(t, 11, 21 + i * 34); });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false }));
  s.scale.set((c.width / 34) * 0.3, (c.height / 34) * 0.3, 1);
  return s;
}

// 울타리 안 모형 그리기
export class IsleView {
  constructor(scene) {
    this.scene = scene;
    this.items = new Map(); // 경매 번호 → { lot, m, tag, key, pen, pos, to, wait }
    this.t = 0;
  }
  clear() { for (const it of this.items.values()) this.drop(it); this.items.clear(); }
  drop(it) {
    this.scene.remove(it.m.root); disposeAnimal(it.m);
    if (it.tag) { this.scene.remove(it.tag); it.tag.material.map.dispose(); it.tag.material.dispose(); }
  }
  // isle: 마을에 적어 둔 섬 자리, eye: 내 자리
  update(dt, isle, auction, eye, daylight = 1) {
    this.t += dt;
    if (!isle || !auction || !eye || Math.hypot(eye[0] - isle.c[0], eye[2] - isle.c[2]) > 70) { if (this.items.size) this.clear(); return; }
    const lots = isleLots(auction);
    const keep = new Set(lots.map((l) => l.id));
    for (const [id, it] of this.items) if (!keep.has(id)) { this.drop(it); this.items.delete(id); }
    lots.forEach((l, i) => {
      let it = this.items.get(l.id);
      const pen = isle.pens[i];
      if (!pen) return;
      if (!it) {
        const m = buildAnimal({ id: l.id, species: l.species, genes: l.genes, age: 1, wool: true });
        if (m.far) m.far.visible = false;
        const s = 0.85 + (l.genes.size || 0.5) * 0.3;
        m.root.scale.setScalar(s);
        this.scene.add(m.root);
        const pos = [pen[0] + 0.5, isle.c[1] + 1, pen[1] + 0.5];
        it = { lot: l, m, tag: null, key: '', pen, pos, to: pos.slice(), wait: Math.random() * 2, yaw: Math.random() * 6, hw: 0.45 * s, h: 1.1 * s };
        this.items.set(l.id, it);
      }
      it.lot = l;
      if (it.pen !== pen) { it.pen = pen; it.pos = [pen[0] + 0.5, isle.c[1] + 1, pen[1] + 0.5]; it.to = it.pos.slice(); }
      // 이름표: 이름 · 지금 값
      const key = `${l.name}|${l.price}|${l.leader || ''}`;
      if (key !== it.key) {
        if (it.tag) { this.scene.remove(it.tag); it.tag.material.map.dispose(); it.tag.material.dispose(); }
        it.tag = label([`${l.special ? '★ ' : ''}${l.name}${l.mystery ? ' (수수께끼)' : ''}`, `${l.price.toLocaleString()}코인${l.leader === 'me' ? ' · 우리 1등' : l.leader ? '' : ' · 시작가'}`]);
        this.scene.add(it.tag);
        it.key = key;
      }
      // 울타리 안에서 어슬렁
      it.wait -= dt;
      const dx = it.to[0] - it.pos[0], dz = it.to[2] - it.pos[2], d = Math.hypot(dx, dz);
      if (d > 0.05) {
        const sp = Math.min(d, dt * 0.7);
        it.pos[0] += (dx / d) * sp; it.pos[2] += (dz / d) * sp;
        it.yaw = Math.atan2(dx, dz);
        it.walk = (it.walk || 0) + dt * 5;
      } else if (it.wait <= 0) {
        it.wait = 2 + Math.random() * 4;
        it.to = [pen[0] + 0.5 + (Math.random() - 0.5) * 1.6, it.pos[1], pen[1] + 0.5 + (Math.random() - 0.5) * 1.6];
      }
      const m = it.m;
      m.root.position.set(it.pos[0], it.pos[1], it.pos[2]);
      m.root.rotation.y = it.yaw;
      const sw = d > 0.05 ? Math.sin(it.walk) * 0.5 : 0;
      m.legs.forEach((leg, k) => { leg.rotation.x = (k % 2 === (k >> 1) % 2 ? 1 : -1) * sw; });
      if (m.glow) auraTick(m.glow, this.t, l.id * 0.7);
      it.tag.position.set(it.pos[0], it.pos[1] + it.h + 0.55, it.pos[2]);
      void daylight;
    });
  }
  // 조준한 모형 (가장 가까운 것의 경매 번호와 거리)
  hit(eye, dir, rayBox, max) {
    let best = null, bd = max;
    for (const [id, it] of this.items) {
      const p = it.pos;
      const t = rayBox(eye, dir, p[0] - it.hw, p[1], p[2] - it.hw, p[0] + it.hw, p[1] + it.h, p[2] + it.hw);
      if (t !== null && t < bd) { bd = t; best = id; }
    }
    return best === null ? null : { id: best, t: bd };
  }
}
