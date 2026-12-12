// 0.26 동물 전시장 섬: 내 동물을 울타리에 전시하고, 구경 온 마을 사람들이 감탄한다.
// - 전시한 동물은 목장을 떠나 전시장에서 지낸다 (언제든 데려올 수 있다. 생산·번식은 쉬어요)
// - 전시 점수 = 희귀함(색·무늬·혈통·꾸밈) + 다양함(종류·색) + 꾸밈(울타리 장식) → 등급(칭호와 보상 장식)
// - 섬은 방장(혼자 하기) 세계에 한 번 만든다 (블록이라 같이하기 친구에게도 그대로 간다)
import * as THREE from 'three';
import { B } from './blocks.js';
import { WORLD, EXPO, ANIMAL_FX } from './config.js';
import { SPECIES, phenotype, stars } from './genetics.js';
import { buildAnimal, disposeAnimal, auraTick, fxAnimate } from './models.js';
import { label, makeVillager, VILLAGER_LOOK } from './isle.js';

export const EXPO_ISLE = { cx: 64, cz: -160, top: 30 };
const PEN_X = [-15, -9, -3, 3, 9, 15], PEN_Z = [-1, -7]; // 앞줄(안내대 쪽)부터 6칸씩

// ───── 점수 ─────
const RARE_PTS = [6, 14, 30, 48, 70, 100];
// 전시한 동물 한 마리의 점수 (희귀함·꾸밈)
export function animalPts(a) {
  if (!a || !SPECIES[a.species]) return 0;
  const ph = phenotype(a.species, a.genes);
  let p = RARE_PTS[ph.crare] || 6;
  p += { S: 2, T: 6, H: 40 }[ph.pattern] || 0;
  p += Math.max(0, stars(a.genes.size) + stars(a.genes.yld) + stars(a.genes.temper) - 6);
  if (SPECIES[a.species].exotic) p += 10;
  if (a.line) p += 10;
  if (a.wear) p += Object.values(a.wear).filter(Boolean).length * 2;
  if (a.fx && ANIMAL_FX[a.fx]) p += 6;
  return p;
}
export function decoPts(deco) {
  let p = 0;
  for (const k in deco || {}) if (deco[k] && EXPO.DECO[k]) p += EXPO.DECO[k].pts;
  return p;
}
// 전시장 전체 점수
export function expoScore(expo) {
  const pens = (expo && expo.pens) || [];
  let rare = 0, deco = 0;
  const sp = new Set(), col = new Set();
  for (const p of pens) {
    deco += decoPts(p.deco);
    if (!p.a) continue;
    rare += animalPts(p.a);
    sp.add(p.a.species);
    col.add(p.a.species + phenotype(p.a.species, p.a.genes).color);
  }
  const variety = sp.size * 12 + col.size * 4;
  return { rare, variety, deco, total: rare + variety + deco, species: sp.size, looks: col.size };
}
export function expoRank(total) {
  let r = 0;
  EXPO.RANKS.forEach((k, i) => { if (total >= k.pts) r = i; });
  return r;
}
export const penPrice = (n) => EXPO.PEN_PRICES[n - EXPO.PENS] || 0;
export function newExpo() { return { pens: Array.from({ length: EXPO.PENS }, () => ({ a: null, deco: {} })), best: 0 }; }
export function cleanExpo(o) {
  const e = newExpo();
  if (!o || !Array.isArray(o.pens)) return e;
  e.pens = o.pens.slice(0, EXPO.MAX).map((p) => ({ a: p && p.a && SPECIES[p.a.species] ? p.a : null, deco: (p && p.deco) || {} }));
  while (e.pens.length < EXPO.PENS) e.pens.push({ a: null, deco: {} });
  e.best = o.best | 0;
  return e;
}

// ───── 섬 ─────
export function expoLayout(cx = EXPO_ISLE.cx, cz = EXPO_ISLE.cz, top = EXPO_ISLE.top) {
  const y = top + 1;
  const pens = [];
  for (const dz of PEN_Z) for (const dx of PEN_X) pens.push([cx + dx, cz + dz]);
  return { c: [cx, top, cz], arrive: [cx + 0.5, y, cz + 7.5], desk: [cx, y, cz + 4], gate: [cx, y, cz + 9], pens, y };
}
const inIsle = (dx, dz) => {
  const ax = Math.abs(dx), az = Math.abs(dz + 0.5);
  if (ax > 19 || az > 11) return false;
  const cx = Math.max(0, ax - 16), cz = Math.max(0, az - 8);
  return cx * cx + cz * cz <= 10;
};
function busy(world, cx, cz) {
  for (let dx = -20; dx <= 20; dx += 2) for (let dz = -12; dz <= 12; dz += 2) for (let y = EXPO_ISLE.top - 8; y <= EXPO_ISLE.top + 6; y += 2) {
    if (world.get(cx + dx, y, cz + dz) !== B.AIR) return true;
  }
  return false;
}
// 섬 만들기 (이미 있으면 그대로). n: 열린 울타리 수
export function buildExpoIsle(world, have, n = EXPO.PENS) {
  if (have && world.get(...have.desk) === B.EXPO_DESK) { expoPens(world, have, n); return have; }
  let cx = EXPO_ISLE.cx;
  for (let k = 0; k < 6; k++, cx += 46) {
    if (cx + 20 >= WORLD.SX - WORLD.OX) break;
    if (!busy(world, cx, EXPO_ISLE.cz)) break;
  }
  const L = expoLayout(cx, EXPO_ISLE.cz, EXPO_ISLE.top);
  const top = EXPO_ISLE.top, cz = EXPO_ISLE.cz;
  for (let dx = -20; dx <= 20; dx++) for (let dz = -12; dz <= 12; dz++) {
    if (!inIsle(dx, dz)) continue;
    const x = cx + dx, z = cz + dz;
    const edge = Math.max(Math.abs(dx) / 19, Math.abs(dz + 0.5) / 11);
    const depth = 2 + Math.round((1 - edge) * 6);
    for (let k = 0; k <= depth; k++) world.set(x, top - k, z, k === 0 ? B.GRASS : k < 3 ? B.DIRT : B.STONE);
  }
  // 길: 앞줄 앞, 두 줄 사이, 안내대까지
  for (let dx = -18; dx <= 18; dx++) { world.set(cx + dx, top, cz + 2, B.STONE); world.set(cx + dx, top, cz - 4, B.STONE); }
  for (let dz = 2; dz <= 9; dz++) for (const dx of [-1, 0, 1]) world.set(cx + dx, top, cz + dz, B.STONE);
  world.set(...L.desk, B.EXPO_DESK); world.setFacing(...L.desk, 2);
  world.set(...L.gate, B.CLOUD_GATE);
  for (const [dx, dz] of [[-3, 5], [3, 5], [-2, 9], [2, 9], [-18, 2], [18, 2]]) if (inIsle(dx, dz)) world.set(cx + dx, top + 1, cz + dz, B.LANTERN);
  for (const [dx, dz] of [[-6, 6], [6, 6], [-10, 5], [10, 5], [-14, 5], [14, 5], [-5, 8], [5, 8]]) if (inIsle(dx, dz)) world.set(cx + dx, top + 1, cz + dz, B.FLOWER);
  expoPens(world, L, n);
  return L;
}
// 열린 울타리만 세운다 (닫힌 자리는 빈 풀밭)
export function expoPens(world, L, n) {
  const top = L.c[1];
  L.pens.forEach(([px, pz], i) => {
    if (i >= n || world.get(px - 2, top + 1, pz - 2) === B.FENCE) return;
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
      if (Math.abs(dx) < 2 && Math.abs(dz) < 2) { world.set(px + dx, top, pz + dz, B.GRASS); continue; }
      world.set(px + dx, top + 1, pz + dz, B.FENCE);
    }
  });
}

// ───── 구경꾼의 한마디 ─────
export function reaction(a, r = Math.random) {
  if (!a) return '';
  const ph = phenotype(a.species, a.genes), sp = SPECIES[a.species].name;
  const lines = [];
  if (ph.crare >= 4) lines.push(`우와! ${ph.label}다!!`, '이런 동물은 처음 봐요…', '눈이 부셔요!');
  else if (ph.crare >= 2) lines.push(`${ph.label}! 반짝반짝해요`, '귀한 색이네요!');
  if (ph.pattern === 'H') lines.push('하트무늬라니! 너무 귀여워요');
  if (a.line) lines.push(`${a.line} 혈통이래요!`, `역시 ${a.line} 집안이에요`);
  if (SPECIES[a.species].exotic) lines.push(`${sp}는 바다 건너에서 왔대요`, `${sp} 처음 봐요!`);
  if (a.wear && Object.values(a.wear).some(Boolean)) lines.push('옷이 잘 어울려요~', '멋쟁이네요!');
  if (a.fx && ANIMAL_FX[a.fx]) lines.push(`${ANIMAL_FX[a.fx].icon} 반짝이는 게 신기해요`);
  lines.push(`귀여운 ${sp}예요`, `${a.name}! 이리 와 봐`, '사진 찍어야지!', '♥♥♥');
  return lines[(r() * lines.length) | 0];
}

// ───── 그리기 ─────
const FOLK = [
  { shirt: 0x4a8ad8, pants: 0x3a3a4a, hair: 0x2a1a14, skin: 0xf0c8a0, cap: 0xd84a4a },
  { shirt: 0xf0c040, pants: 0x5a7a3a, hair: 0x6a4020, skin: 0xf4d0b0, long: true },
  { shirt: 0x6ac08a, pants: 0x2a2a36, hair: 0x1a1414, skin: 0xe0b088 },
  { shirt: 0xe87a9a, pants: 0x4a4a6a, hair: 0x3a2214, skin: 0xf4d8c0, long: true, hat: 0xf6e0a0 },
  { shirt: 0x8a6ad0, pants: 0x3a3a3a, hair: 0xe8e8e8, skin: 0xe0b088, beard: true, hat: 0x6a4a30 },
  { shirt: 0xf08a30, pants: 0x3a5aa0, hair: 0x2a1a14, skin: 0xf0c8a0, cap: 0x3a5aa0 },
  ...Object.values(VILLAGER_LOOK).slice(0, 4),
];
const ROW_Z = [2.5, -3.5], CROSS_X = [-17.5, -11.5, -5.5, 0.5, 6.5, 12.5, 18.5];
const standFor = (i) => [PEN_X[i % 6] + 0.5, ROW_Z[i < 6 ? 0 : 1]];
function route(a, b) {
  const ra = a[1] > -0.5 ? 0 : 1, rb = b[1] > -0.5 ? 0 : 1;
  if (ra === rb) return [[b[0], ROW_Z[rb]]];
  const x = CROSS_X.reduce((best, cx) => (Math.abs(cx - a[0]) + Math.abs(cx - b[0]) < Math.abs(best - a[0]) + Math.abs(best - b[0]) ? cx : best), CROSS_X[0]);
  return [[x, ROW_Z[ra]], [x, ROW_Z[rb]], [b[0], ROW_Z[rb]]];
}
const freeObj = (o) => o.traverse((c) => { if (c.isSprite) { c.material.map && c.material.map.dispose(); c.material.dispose(); } else if (c.geometry) c.geometry.dispose(); });
const freeSprite = (s) => { if (s) { s.parent && s.parent.remove(s); s.material.map.dispose(); s.material.dispose(); } };

export class ExpoView {
  constructor(scene) {
    this.scene = scene;
    this.pens = new Map(); // 울타리 번호 → { key, m, tag, deco, pos, to, wait, yaw }
    this.folk = [];
    this.t = 0;
    this.mats = {
      white: new THREE.MeshLambertMaterial({ color: 0xf6f4ee }), wood: new THREE.MeshLambertMaterial({ color: 0x8a6034 }),
      lamp: new THREE.MeshBasicMaterial({ color: 0xfff0a0 }), pot: new THREE.MeshLambertMaterial({ color: 0xb0603a }),
      beam: new THREE.MeshBasicMaterial({ color: 0xfff6c0, transparent: true, opacity: 0.12, depthWrite: false }),
      fl: [0xe84a5a, 0xf6d040, 0xf08ab0, 0xb07ae0].map((c) => new THREE.MeshLambertMaterial({ color: c })),
    };
  }
  clear() {
    for (const p of this.pens.values()) this.dropPen(p);
    this.pens.clear();
    for (const f of this.folk) { this.scene.remove(f.v.root); freeObj(f.v.root); for (const m of f.v.mats) m.dispose(); freeSprite(f.say); }
    this.folk = [];
  }
  dropPen(p) {
    if (p.m) { this.scene.remove(p.m.root); disposeAnimal(p.m); }
    freeSprite(p.tag);
    if (p.deco) { this.scene.remove(p.deco); freeObj(p.deco); }
  }
  // 울타리 장식 (팻말·꽃·하얀 울타리·조명)
  buildDeco(pen, y, deco, a) {
    const g = new THREE.Group(), M = this.mats;
    const box = (w, h, d, m, x, yy, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, yy, z); g.add(b); return b; };
    const [px, pz] = pen, cx = px + 0.5, cz = pz + 0.5;
    if (deco.fence) {
      for (const s of [-1, 1]) {
        box(5.3, 0.08, 0.06, M.white, cx, y + 0.35, cz + s * 2.75); box(5.3, 0.08, 0.06, M.white, cx, y + 0.6, cz + s * 2.75);
        box(0.06, 0.08, 5.3, M.white, cx + s * 2.75, y + 0.35, cz); box(0.06, 0.08, 5.3, M.white, cx + s * 2.75, y + 0.6, cz);
        for (let k = -2; k <= 2; k++) { box(0.1, 0.8, 0.1, M.white, cx + k * 1.3, y + 0.4, cz + s * 2.75); box(0.1, 0.8, 0.1, M.white, cx + s * 2.75, y + 0.4, cz + k * 1.3); }
      }
    }
    if (deco.flowers) {
      [[-2.9, 2.9], [2.9, 2.9], [-2.9, -2.9], [2.9, -2.9]].forEach(([dx, dz], i) => {
        box(0.4, 0.3, 0.4, M.pot, cx + dx, y + 0.15, cz + dz);
        for (let k = 0; k < 3; k++) box(0.16, 0.16, 0.16, M.fl[(i + k) % 4], cx + dx + (k - 1) * 0.12, y + 0.42 + (k % 2) * 0.06, cz + dz + (k % 2 ? 0.08 : -0.06));
      });
    }
    if (deco.lamp) {
      for (const dx of [-2.9, 2.9]) {
        box(0.1, 2.4, 0.1, M.wood, cx + dx, y + 1.2, cz - 2.9);
        box(0.5, 0.06, 0.1, M.wood, cx + dx - Math.sign(dx) * 0.25, y + 2.4, cz - 2.9);
        box(0.22, 0.2, 0.22, M.lamp, cx + dx - Math.sign(dx) * 0.45, y + 2.27, cz - 2.9);
      }
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.0, 2.2, 12, 1, true), M.beam);
      cone.position.set(cx, y + 1.1, cz); g.add(cone);
      g.userData.beam = cone;
    }
    if (deco.sign && a) {
      box(0.08, 0.9, 0.08, M.wood, cx - 1.6, y + 0.45, cz + 2.9);
      const s = label([a.name, a.line ? `${a.line} 혈통` : phenotype(a.species, a.genes).label]);
      s.scale.multiplyScalar(0.7);
      s.position.set(cx - 1.6, y + 1.15, cz + 2.95);
      g.add(s);
    }
    return g;
  }
  // expo: 저장된 전시 정보, L: 섬 자리, eye: 내 자리
  update(dt, L, expo, eye, daylight = 1) {
    this.t += dt;
    if (!L || !expo || !eye || Math.hypot(eye[0] - L.c[0], eye[2] - L.c[2]) > 80) { if (this.pens.size || this.folk.length) this.clear(); return; }
    const y = L.c[1] + 1;
    expo.pens.forEach((p, i) => {
      const pen = L.pens[i];
      if (!pen) return;
      const a = p.a;
      const key = JSON.stringify([a && a.id, a && a.wear, a && a.dye, a && a.fx, a && a.line, a && a.name, p.deco]);
      let it = this.pens.get(i);
      if (it && it.key !== key) { this.dropPen(it); this.pens.delete(i); it = null; }
      if (!it) {
        it = { key, m: null, tag: null, deco: null, pos: [pen[0] + 0.5, y, pen[1] + 0.5], to: [pen[0] + 0.5, y, pen[1] + 0.5], wait: Math.random() * 2, yaw: Math.random() * 6 };
        if (a) {
          const m = buildAnimal({ ...a, age: 1, wool: true });
          if (m.far) m.far.visible = false;
          m.root.scale.setScalar(0.85 + (a.genes.size || 0.5) * 0.3);
          this.scene.add(m.root);
          it.m = m;
          it.h = 1.2;
          it.tag = label([`${a.line ? a.line + ' ' : ''}${a.name}`, phenotype(a.species, a.genes).label]);
          it.tag.scale.multiplyScalar(0.8);
          this.scene.add(it.tag);
        }
        it.deco = this.buildDeco(pen, y, p.deco || {}, a);
        this.scene.add(it.deco);
        this.pens.set(i, it);
      }
      if (it.deco.userData.beam) it.deco.userData.beam.visible = daylight < 0.45;
      if (!it.m) return;
      it.wait -= dt;
      const dx = it.to[0] - it.pos[0], dz = it.to[2] - it.pos[2], d = Math.hypot(dx, dz);
      if (d > 0.05) { const sp = Math.min(d, dt * 0.6); it.pos[0] += (dx / d) * sp; it.pos[2] += (dz / d) * sp; it.yaw = Math.atan2(dx, dz); it.walk = (it.walk || 0) + dt * 5; }
      else if (it.wait <= 0) { it.wait = 2 + Math.random() * 5; it.to = [pen[0] + 0.5 + (Math.random() - 0.5) * 1.6, y, pen[1] + 0.5 + (Math.random() - 0.5) * 1.6]; }
      const m = it.m;
      m.root.position.set(it.pos[0], it.pos[1], it.pos[2]);
      m.root.rotation.y = it.yaw;
      const sw = d > 0.05 ? Math.sin(it.walk) * 0.5 : 0;
      m.legs.forEach((leg, k) => { leg.rotation.x = (k % 2 === (k >> 1) % 2 ? 1 : -1) * sw; });
      if (m.glow) auraTick(m.glow, this.t, i * 0.7);
      if (m.fxObj) fxAnimate(m.fxObj, this.t, i);
      it.tag.position.set(it.pos[0], it.pos[1] + 2.1, it.pos[2]);
    });
    for (const [i, it] of this.pens) if (!expo.pens[i]) { this.dropPen(it); this.pens.delete(i); }
    this.updateFolk(dt, L, expo);
  }
  // 구경꾼: 점수가 높을수록 많이 온다. 울타리 앞에 서서 한마디
  updateFolk(dt, L, expo) {
    const [cx, y, cz] = L.c;
    const n = Math.min(FOLK.length, 3 + expoRank(expoScore(expo).total) * 2);
    while (this.folk.length < n) {
      const k = this.folk.length, v = makeVillager(FOLK[k % FOLK.length]);
      this.scene.add(v.root);
      this.folk.push({ v, pos: [CROSS_X[k % CROSS_X.length], ROW_Z[k % 2]], path: [], yaw: Math.PI, wait: Math.random() * 3, say: null, sayT: 0, walk: 0, at: -1 });
    }
    while (this.folk.length > n) { const f = this.folk.pop(); this.scene.remove(f.v.root); freeObj(f.v.root); for (const m of f.v.mats) m.dispose(); freeSprite(f.say); }
    const full = expo.pens.map((p, i) => (p.a ? i : -1)).filter((i) => i >= 0);
    for (const f of this.folk) {
      const tgt = f.path[0];
      let moving = false;
      if (tgt) {
        const dx = tgt[0] - f.pos[0], dz = tgt[1] - f.pos[1], d = Math.hypot(dx, dz);
        if (d < 0.05) f.path.shift();
        else { const m = Math.min(d, dt * 1.1); f.pos[0] += (dx / d) * m; f.pos[1] += (dz / d) * m; f.yaw = Math.atan2(-dx, -dz); moving = true; f.walk += dt * 6; }
      }
      if (!moving && !f.path.length) {
        if (f.at >= 0) { // 울타리 앞에 닿았다: 감탄
          const p = expo.pens[f.at];
          freeSprite(f.say);
          const text = p && p.a ? reaction(p.a) : '';
          if (text) { f.say = label([text]); f.say.scale.multiplyScalar(0.75); this.scene.add(f.say); f.sayT = 3.5; f.cheer = 2; }
          f.yaw = f.at < 6 ? 0 : Math.PI;
          f.at = -1;
          f.wait = 4 + Math.random() * 4;
        }
        f.wait -= dt;
        if (f.wait <= 0 && f.sayT <= 0) {
          const i = full.length ? full[(Math.random() * full.length) | 0] : (Math.random() * expo.pens.length) | 0;
          const st = standFor(i);
          f.path = route(f.pos, [st[0] + (Math.random() - 0.5) * 2, st[1]]);
          f.at = full.includes(i) ? i : -1;
          f.wait = 2;
        }
      }
      if (f.sayT > 0) { f.sayT -= dt; if (f.sayT <= 0) { freeSprite(f.say); f.say = null; } }
      f.cheer = Math.max(0, (f.cheer || 0) - dt);
      const v = f.v;
      v.root.position.set(cx + f.pos[0], y + 1, cz + f.pos[1]);
      v.root.rotation.y = f.yaw;
      const sw = moving ? Math.sin(f.walk) * 0.6 : 0;
      v.legs[0].rotation.x = sw; v.legs[1].rotation.x = -sw;
      v.arms[0].rotation.x = -sw * 0.7;
      v.arms[1].rotation.x = f.cheer > 0 ? 0 : sw * 0.7;
      v.arms[1].rotation.z = f.cheer > 0 ? 2.6 + Math.sin(this.t * 10) * 0.25 : 0;
      if (f.say) f.say.position.set(cx + f.pos[0], y + 2.75, cz + f.pos[1]);
    }
  }
}
