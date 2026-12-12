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
export function label(lines) {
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

// ───── 0.21: 경매장 섬을 돌아다니며 값을 부르는 마을 사람들 (auction.js BIDDERS와 이름이 같다) ─────
export const VILLAGER_LOOK = {
  '수집가 미르': { shirt: 0x7a4ab0, pants: 0x3a2a50, hair: 0x1a1414, skin: 0xf0c8a0, hat: 0x2a1a3a, glasses: true },
  '바닷가 할아버지': { shirt: 0x3a7ac0, pants: 0xe8e0c8, hair: 0xe8e8e8, skin: 0xe0b088, hat: 0xe8d090, beard: true },
  '목장주 보람': { shirt: 0xc83c3c, pants: 0x3a5aa0, hair: 0x6a4020, skin: 0xf0c8a0, hat: 0xe0b450 },
  '언덕 너머 영희': { shirt: 0xf0a0c0, pants: 0x6a8a4a, hair: 0x3a2214, skin: 0xf4d0b0, long: true },
  '품평회꾼 하준': { shirt: 0x2a8a6a, pants: 0x2a2a36, hair: 0x1a1414, skin: 0xe8c098, cap: 0x2a8a6a },
  '상인 덕배': { shirt: 0xe0a030, pants: 0x5a3a20, hair: 0x2a2018, skin: 0xe0b088, hat: 0x8a6034 },
  '부자 금동': { shirt: 0xd8b030, pants: 0x2a2a36, hair: 0x2a2018, skin: 0xf0c8a0, hat: 0x1a1a22, tall: true },
  // 0.26 최고급 수집가 경매에만 오는 수집가
  '대부호 로렌초': { shirt: 0x1a1a2a, pants: 0x1a1a2a, hair: 0x8a8a8a, skin: 0xe8c098, hat: 0x1a1a22, tall: true, glasses: true },
  '백작 부인 이사벨': { shirt: 0x8a1a3a, pants: 0x5a1028, hair: 0xd8b860, skin: 0xf4d8c0, long: true, hat: 0xf0e0f0 },
  '왕실 수집가 하람': { shirt: 0x2a3a8a, pants: 0xe8e0c8, hair: 0x1a1414, skin: 0xe0b088, cap: 0xd8b030 },
};
export { makeVillager };
function makeVillager(look) {
  const root = new THREE.Group(), mats = [];
  const mat = (hex) => { const m = new THREE.MeshLambertMaterial({ color: hex }); mats.push(m); return m; };
  const box = (parent, w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); parent.add(b); return b; };
  const skin = mat(look.skin), dark = mat(0x2a2020), shirt = mat(look.shirt), pants = mat(look.pants), hair = mat(look.hair);
  const legs = [-1, 1].map((sx) => { const g = new THREE.Group(); g.position.set(sx * 0.08, 0.5, 0); root.add(g); box(g, 0.12, 0.5, 0.14, pants, 0, -0.25, 0); return g; });
  box(root, 0.36, 0.42, 0.22, shirt, 0, 0.71, 0);
  const head = new THREE.Group(); head.position.set(0, 0.92, 0); root.add(head);
  box(head, 0.3, 0.3, 0.28, skin, 0, 0.15, 0);
  for (const sx of [-1, 1]) box(head, 0.05, 0.05, 0.02, dark, sx * 0.07, 0.17, -0.15);
  box(head, 0.1, 0.03, 0.02, mat(0xc0504a), 0, 0.07, -0.15);
  box(head, 0.32, 0.08, 0.3, hair, 0, 0.32, 0.02);
  if (look.long) box(head, 0.32, 0.3, 0.06, hair, 0, 0.14, 0.15);
  if (look.beard) box(head, 0.22, 0.08, 0.04, hair, 0, 0.02, -0.14);
  if (look.glasses) box(head, 0.24, 0.04, 0.02, mat(0xd8c060), 0, 0.17, -0.165);
  if (look.cap) { box(head, 0.32, 0.08, 0.3, mat(look.cap), 0, 0.37, 0.02); box(head, 0.3, 0.03, 0.14, mat(look.cap), 0, 0.33, -0.2); }
  else if (look.hat) {
    const hat = mat(look.hat);
    if (look.tall) { box(head, 0.4, 0.03, 0.38, hat, 0, 0.375, 0.02); box(head, 0.26, 0.24, 0.26, hat, 0, 0.51, 0.02); box(head, 0.27, 0.05, 0.27, mat(0xb02a3a), 0, 0.43, 0.02); }
    else { box(head, 0.46, 0.03, 0.44, hat, 0, 0.375, 0.02); box(head, 0.3, 0.1, 0.28, hat, 0, 0.44, 0.02); }
  }
  const arms = [-1, 1].map((sx) => {
    const g = new THREE.Group(); g.position.set(sx * 0.23, 0.9, 0); root.add(g);
    box(g, 0.1, 0.36, 0.12, shirt, 0, -0.16, 0); box(g, 0.08, 0.08, 0.1, skin, 0, -0.38, 0);
    return g;
  });
  return { root, head, arms, legs, mats };
}
function freeObj(root) { root.traverse((c) => { if (c.geometry) c.geometry.dispose(); }); }
function freeSprite(s) { if (s) { s.parent && s.parent.remove(s); s.material.map.dispose(); s.material.dispose(); } }

// 걸어 다닐 수 있는 길 (섬 가운데 기준): 앞줄(경매대 쪽) z=+2.5, 뒷줄 사이 z=-3.5, 두 줄을 잇는 틈 x
const ROW_Z = [2.5, -3.5], CROSS_X = [-11.5, -5.5, 0.5, 6.5, 12.5];
// 경매 i번째 울타리 앞에 서는 자리 (울타리를 바라본다: -z)
export function standFor(i) {
  const row = i < 4 ? 0 : 1;
  return [PEN_X[i % 4] + 0.5, ROW_Z[row]];
}
// a(섬 기준 [x, z])에서 b까지 길 따라 가는 점들
export function routeOnIsle(a, b) {
  const ra = a[1] > -0.5 ? 0 : 1, rb = b[1] > -0.5 ? 0 : 1;
  if (ra === rb) return [[b[0], ROW_Z[rb]]];
  const x = CROSS_X.reduce((best, cx) => (Math.abs(cx - a[0]) + Math.abs(cx - b[0]) < Math.abs(best - a[0]) + Math.abs(best - b[0]) ? cx : best), CROSS_X[0]);
  return [[x, ROW_Z[ra]], [x, ROW_Z[rb]], [b[0], ROW_Z[rb]]];
}
// 새로 생긴 마을 사람의 값 부르기: [{ lot, name, price, i }] (now: 게임 시각, 오래된 것은 빼고)
export function newBids(lots, seen, now, fresh = 30) {
  const out = [];
  lots.forEach((l, i) => {
    const n = seen.get(l.id);
    const bids = l.bids || [];
    if (n !== undefined) for (const b of bids.slice(n)) if (b[0] !== 'me' && VILLAGER_LOOK[b[0]] && !(b[2] < now - fresh)) out.push({ lot: l.id, name: b[0], price: b[1], i });
    seen.set(l.id, bids.length);
  });
  return out;
}

// 울타리 안 모형 그리기
export class IsleView {
  constructor(scene) {
    this.scene = scene;
    this.items = new Map(); // 경매 번호 → { lot, m, tag, key, pen, pos, to, wait }
    this.folk = new Map();  // 이름 → 마을 사람 { v, pos, path, yaw, wait, say, sayT, walk }
    this.seen = new Map();  // 경매 번호 → 본 값 부르기 수
    this.t = 0;
  }
  clear() {
    for (const it of this.items.values()) this.drop(it); this.items.clear();
    for (const f of this.folk.values()) { this.scene.remove(f.v.root); freeObj(f.v.root); for (const m of f.v.mats) m.dispose(); freeSprite(f.say); }
    this.folk.clear(); this.seen.clear();
  }
  drop(it) {
    this.scene.remove(it.m.root); disposeAnimal(it.m);
    if (it.tag) { this.scene.remove(it.tag); it.tag.material.map.dispose(); it.tag.material.dispose(); }
  }
  // isle: 마을에 적어 둔 섬 자리, eye: 내 자리
  update(dt, isle, auction, eye, daylight = 1, now = 0) {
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
        it.tag = label([`${l.collector ? '👑 ' : l.special ? '★ ' : ''}${l.name}${l.mystery ? ' (수수께끼)' : ''}`, `${l.price.toLocaleString()}코인${l.leader === 'me' ? ' · 우리 1등' : l.leader ? '' : ' · 시작가'}`]);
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
    this.updateFolk(dt, isle, lots, now);
  }
  // 마을 사람: 길을 따라 어슬렁, 값을 부르면 그 울타리 앞으로 가서 손을 들고 외친다
  updateFolk(dt, isle, lots, now) {
    const [cx, y, cz] = isle.c;
    if (!this.folk.size) {
      let k = 0;
      for (const [name, look] of Object.entries(VILLAGER_LOOK)) {
        const v = makeVillager(look);
        this.scene.add(v.root);
        const x = CROSS_X[k % CROSS_X.length] + (k > 4 ? 3 : 0), z = ROW_Z[k % 2];
        this.folk.set(name, { name, v, pos: [x, z], path: [], yaw: Math.PI, wait: 1 + Math.random() * 4, say: null, sayT: 0, walk: 0, cheer: 0, face: null });
        k++;
      }
    }
    for (const b of newBids(lots, this.seen, now)) {
      const f = this.folk.get(b.name);
      if (!f) continue;
      const st = standFor(b.i);
      f.path = routeOnIsle(f.pos, [st[0] + (Math.random() - 0.5) * 1.2, st[1]]);
      f.face = 0; // 울타리(-z)를 본다
      f.pending = b; f.wait = 6;
    }
    for (const f of this.folk.values()) {
      const tgt = f.path[0];
      let moving = false;
      if (tgt) {
        const dx = tgt[0] - f.pos[0], dz = tgt[1] - f.pos[1], d = Math.hypot(dx, dz);
        const sp = f.pending ? 2.6 : 1.1;
        if (d < 0.05) f.path.shift();
        else { const m = Math.min(d, dt * sp); f.pos[0] += (dx / d) * m; f.pos[1] += (dz / d) * m; f.yaw = Math.atan2(-dx, -dz); moving = true; f.walk += dt * (f.pending ? 11 : 6); }
      }
      if (!moving && !f.path.length) {
        if (f.pending) { // 도착: 값 부르기
          freeSprite(f.say);
          f.say = label([f.name, `${f.pending.price.toLocaleString()}코인!`]);
          f.say.scale.multiplyScalar(0.85);
          this.scene.add(f.say);
          f.sayT = 3.2; f.cheer = 3.2; f.pending = null;
          if (f.face != null) f.yaw = f.face;
        }
        f.wait -= dt;
        if (f.wait <= 0 && f.sayT <= 0) {
          f.wait = 3 + Math.random() * 7;
          const i = (Math.random() * ISLE.PENS) | 0, st = standFor(i);
          f.path = routeOnIsle(f.pos, [st[0] + (Math.random() - 0.5) * 2, st[1]]);
          f.face = 0;
        }
      }
      if (f.sayT > 0) { f.sayT -= dt; if (f.sayT <= 0) { freeSprite(f.say); f.say = null; } }
      f.cheer = Math.max(0, f.cheer - dt);
      const v = f.v;
      v.root.position.set(cx + f.pos[0], y + 1, cz + f.pos[1]);
      v.root.rotation.y = f.yaw;
      const sw = moving ? Math.sin(f.walk) * 0.6 : 0;
      v.legs[0].rotation.x = sw; v.legs[1].rotation.x = -sw;
      v.arms[0].rotation.x = -sw * 0.7;
      v.arms[1].rotation.x = f.cheer > 0 ? 0 : sw * 0.7;
      v.arms[1].rotation.z = f.cheer > 0 ? 2.6 + Math.sin(this.t * 10) * 0.25 : 0;
      v.head.rotation.x = f.cheer > 0 ? -0.15 : 0;
      if (f.say) f.say.position.set(cx + f.pos[0], y + 2.75, cz + f.pos[1]);
    }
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
