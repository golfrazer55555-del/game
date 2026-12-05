// 동물 블록 모델 (유전자에 따라 색·무늬·크기가 달라진다)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { phenotype } from './genetics.js';
import { rng } from './util.js';

export const animalMat = new THREE.MeshLambertMaterial({ vertexColors: true });

const RAINBOW = [0xf05454, 0xfaa63c, 0xf6e04e, 0x5cc86e, 0x5a96f0, 0xaa6ee6];

function boxGeo(w, h, d, x, y, z, color) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function part(list) {
  const m = new THREE.Mesh(mergeGeometries(list), animalMat);
  for (const g of list) g.dispose();
  return m;
}

function shade(hex, k) { const c = new THREE.Color(hex); c.multiplyScalar(k); return c.getHex(); }

// 몸통 상자를 색 띠(무지개)나 얼룩으로 꾸민다
function coat(list, w, h, d, x, y, z, ph, seed, spotBase) {
  if (ph.color === 'R') {
    const n = RAINBOW.length;
    for (let i = 0; i < n; i++) list.push(boxGeo(w, h, d / n + 0.001, x, y, z - d / 2 + d / n * (i + 0.5), RAINBOW[i]));
  } else {
    list.push(boxGeo(w, h, d, x, y, z, ph.hex));
  }
  if (ph.pattern === 'S') {
    const r = rng(seed);
    const spot = spotBase ?? (ph.color === 'W' ? 0x2c2a2e : 0xf1ede4);
    for (let i = 0; i < 6; i++) {
      const sw = w * (0.25 + r() * 0.25), sd = d * (0.15 + r() * 0.2), sh = h * (0.25 + r() * 0.3);
      const side = r() < 0.5 ? -1 : 1;
      const zz = z + (r() - 0.5) * (d - sd);
      const yy = y + (r() - 0.3) * (h - sh) * 0.8;
      if (r() < 0.35) list.push(boxGeo(sw, 0.02, sd, x + (r() - 0.5) * (w - sw), y + h / 2 + 0.005, zz, spot));
      else list.push(boxGeo(0.02, sh, sd, x + side * (w / 2 + 0.005), yy, zz, spot));
    }
  }
}

export function buildAnimal(a) {
  const ph = phenotype(a.species, a.genes);
  const root = new THREE.Group();
  const inner = new THREE.Group();
  root.add(inner);
  const legs = [];
  let head, body;
  const seed = a.id * 7919;

  if (a.species === 'chicken') {
    const c = ph.hex;
    const bl = [];
    coat(bl, 0.38, 0.34, 0.5, 0, 0.48, 0, ph, seed, 0x2a2826);
    bl.push(boxGeo(0.06, 0.24, 0.32, -0.21, 0.5, -0.02, shade(c, 0.85)));
    bl.push(boxGeo(0.06, 0.24, 0.32, 0.21, 0.5, -0.02, shade(c, 0.85)));
    bl.push(boxGeo(0.26, 0.22, 0.12, 0, 0.68, -0.28, shade(c, 0.92)));
    body = part(bl);
    const hl = [];
    hl.push(boxGeo(0.24, 0.3, 0.22, 0, 0.12, 0, c));
    hl.push(boxGeo(0.12, 0.07, 0.12, 0, 0.08, 0.16, 0xf0a020));
    hl.push(boxGeo(0.08, 0.1, 0.06, 0, 0.0, 0.12, 0xd83a2e));
    hl.push(boxGeo(0.06, 0.1, 0.16, 0, 0.3, 0.0, 0xd83a2e));
    hl.push(boxGeo(0.26, 0.05, 0.05, 0, 0.17, 0.09, 0x111111));
    head = part(hl);
    head.position.set(0, 0.7, 0.26);
    for (const x of [-0.09, 0.09]) {
      const leg = part([boxGeo(0.05, 0.31, 0.05, 0, -0.155, 0, 0xf0a020), boxGeo(0.12, 0.03, 0.14, 0, -0.3, 0.03, 0xf0a020)]);
      leg.position.set(x, 0.31, 0);
      legs.push(leg);
    }
  } else if (a.species === 'sheep') {
    const skin = 0xe8d2bc, face = 0x3a3330;
    const bl = [];
    if (a.wool) coat(bl, 0.72, 0.6, 0.98, 0, 0.78, 0, ph, seed);
    else bl.push(boxGeo(0.56, 0.46, 0.86, 0, 0.74, 0, skin));
    body = part(bl);
    const hl = [];
    hl.push(boxGeo(0.34, 0.36, 0.36, 0, 0, 0, face));
    if (a.wool) hl.push(boxGeo(0.38, 0.14, 0.3, 0, 0.18, -0.04, ph.color === 'R' ? RAINBOW[0] : ph.hex));
    hl.push(boxGeo(0.36, 0.06, 0.04, 0, 0.04, 0.17, 0x111111));
    hl.push(boxGeo(0.08, 0.06, 0.04, -0.1, 0.04, 0.185, 0xf2f2f2));
    hl.push(boxGeo(0.08, 0.06, 0.04, 0.1, 0.04, 0.185, 0xf2f2f2));
    hl.push(boxGeo(0.14, 0.1, 0.1, -0.22, 0.06, -0.06, face));
    hl.push(boxGeo(0.14, 0.1, 0.1, 0.22, 0.06, -0.06, face));
    head = part(hl);
    head.position.set(0, 1.0, 0.56);
    for (const [x, z] of [[-0.2, 0.32], [0.2, 0.32], [-0.2, -0.32], [0.2, -0.32]]) {
      const leg = part([boxGeo(0.15, 0.5, 0.15, 0, -0.25, 0, face), boxGeo(0.16, 0.2, 0.16, 0, -0.08, 0, a.wool ? ph.hex : skin)]);
      leg.position.set(x, 0.5, z);
      legs.push(leg);
    }
  } else {
    const c = ph.hex;
    const bl = [];
    coat(bl, 0.82, 0.68, 1.3, 0, 1.0, 0, ph, seed);
    bl.push(boxGeo(0.3, 0.14, 0.3, 0, 0.6, -0.15, 0xf0b0b8)); // 젖
    bl.push(boxGeo(0.06, 0.5, 0.06, 0, 0.95, -0.68, shade(c, 0.8))); // 꼬리
    body = part(bl);
    const hl = [];
    hl.push(boxGeo(0.5, 0.46, 0.4, 0, 0, 0, c));
    hl.push(boxGeo(0.4, 0.2, 0.08, 0, -0.12, 0.22, 0xe8a0a8));
    hl.push(boxGeo(0.52, 0.06, 0.04, 0, 0.06, 0.2, 0x111111));
    hl.push(boxGeo(0.08, 0.16, 0.08, -0.2, 0.3, -0.04, 0xf2ead8));
    hl.push(boxGeo(0.08, 0.16, 0.08, 0.2, 0.3, -0.04, 0xf2ead8));
    hl.push(boxGeo(0.14, 0.08, 0.1, -0.3, 0.14, -0.08, shade(c, 0.85)));
    hl.push(boxGeo(0.14, 0.08, 0.1, 0.3, 0.14, -0.08, shade(c, 0.85)));
    head = part(hl);
    head.position.set(0, 1.28, 0.78);
    for (const [x, z] of [[-0.26, 0.45], [0.26, 0.45], [-0.26, -0.45], [0.26, -0.45]]) {
      const leg = part([boxGeo(0.2, 0.66, 0.2, 0, -0.33, 0, shade(c, 0.9)), boxGeo(0.21, 0.08, 0.21, 0, -0.62, 0, 0x2a2420)]);
      leg.position.set(x, 0.66, z);
      legs.push(leg);
    }
  }
  inner.add(body, head, ...legs);
  // 멀리 있을 때 쓰는 한 덩어리 모델 (그리기 1번, 다리·머리 움직임 없음)
  const parts = [];
  for (const m of [body, head, ...legs]) {
    m.updateMatrix();
    const g = m.geometry.clone();
    g.applyMatrix4(m.matrix);
    parts.push(g);
  }
  const far = new THREE.Mesh(mergeGeometries(parts), animalMat);
  for (const g of parts) g.dispose();
  far.visible = false;
  inner.add(far);
  let glow = null;
  if (ph.mutant) {
    // 희귀 개체: 은은하게 빛나는 둘레
    glow = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 6), new THREE.MeshBasicMaterial({ color: ph.color === 'R' ? 0xff9ad0 : 0xffe066, transparent: true, opacity: 0.12, depthWrite: false }));
    glow.position.y = 0.6;
    inner.add(glow);
  }
  return { root, inner, head, body, legs, far, glow, isFar: false, headBase: head.position.clone() };
}

export function disposeAnimal(m) {
  m.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material !== animalMat) o.material.dispose(); });
}

// 가까움/멀리 모델 바꾸기
export function setFar(m, far) {
  if (m.isFar === far) return;
  m.isFar = far;
  m.far.visible = far;
  m.body.visible = m.head.visible = !far;
  for (const l of m.legs) l.visible = !far;
  if (m.glow) m.glow.visible = !far;
}
