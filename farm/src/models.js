// 동물 블록 모델 (유전자에 따라 색·무늬·크기가 달라진다)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { phenotype } from './genetics.js';
import { MUTANT, RAINBOW } from './mutants.js';
import { rng } from './util.js';
import { wearHead, wearNeck, wearBack, wearFoot } from './wear.js';

export const animalMat = new THREE.MeshLambertMaterial({ vertexColors: true });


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

const NAVY = 0x1d2350;
const light = (hex) => { const c = new THREE.Color(hex); return c.r * 0.3 + c.g * 0.59 + c.b * 0.11 > 0.5; };

// 몸 겉에 붙이는 작은 점 (별·보석 반짝임). cs: 색 목록에서 고른다
// 점끼리 겹쳐도 깜빡이지 않게 점마다 조금씩 더 띄운다 (얼룩·은하 띠보다 바깥)
function dots(list, r, n, w, h, d, x, y, z, cs) {
  for (let i = 0; i < n; i++) {
    const side = (i % 3) - 1, s2 = 0.035 + r() * 0.03, lift = 0.0105 + i * 0.0005;
    const zz = z + (r() - 0.5) * (d - 0.06), c = cs[(r() * cs.length) | 0];
    if (side === 0) list.push(boxGeo(s2, 0.012, s2, x + (r() - 0.5) * (w - 0.06), y + h / 2 + lift, zz, c));
    else list.push(boxGeo(0.012, s2, s2, x + side * (w / 2 + lift), y + (r() - 0.5) * (h - 0.06), zz, c));
  }
}
// 동물 겉 색 (머리·다리): 띠 색 동물은 가운데 색
export function mutantCols(ph) { const m = MUTANT[ph.color]; return m && m.cols ? (m.look === 'stripes' ? RAINBOW : m.cols) : null; }

// 몸통 상자를 돌연변이 색(띠·별·보석·은하)과 얼룩·띠무늬로 꾸민다
// band: 'belt'(가운데 넓은 띠 하나) | 'bars'(가는 줄 여러 개)
function coat(list, w, h, d, x, y, z, ph, seed, spotBase, band = 'belt') {
  const r = rng(seed);
  const m = MUTANT[ph.color], look = m ? m.look : null;
  if (look === 'stripes' || look === 'bands') {
    // 무지개·노을·오로라·불꽃: 앞에서 뒤로 색 띠
    const cs = mutantCols(ph), n = cs.length;
    for (let i = 0; i < n; i++) list.push(boxGeo(w, h, d / n + 0.001, x, y, z - d / 2 + d / n * (i + 0.5), cs[i]));
  } else {
    list.push(boxGeo(w, h, d, x, y, z, ph.hex));
  }
  if (look === 'stars') dots(list, r, 14, w, h, d, x, y, z, [0xffffff, 0xffe58a, 0xffe58a]); // 별빛: 남색 몸에 작은 별
  else if (look === 'galaxy') {
    // 은하수: 비스듬한 빛 띠(분홍·파랑)와 하얀 별
    for (let i = 0; i < 7; i++) {
      const t = i / 6, zz = z - d / 2 + d * (0.1 + t * 0.8), yy = y - h * 0.3 + h * 0.6 * t;
      for (const sg of [-1, 1]) list.push(boxGeo(0.012, h * 0.22, d * 0.125, x + sg * (w / 2 + 0.005), yy, zz, m.cols[2 + (i % 2)]));
    }
    list.push(boxGeo(w * 0.7, 0.012, d * 0.7, x, y + h / 2 + 0.005, z, m.cols[1]));
    dots(list, r, 16, w, h, d, x, y, z, [0xffffff, 0xffd0f4, 0xffffff]);
  } else if (look === 'gem') dots(list, r, 10, w, h, d, x, y, z, [0xffffff, shade(ph.hex, 1.8)]); // 보석: 하얗게 반짝이는 면
  else if (look === 'shine') list.push(boxGeo(w * 0.42, 0.012, d * 0.86, x - w * 0.16, y + h / 2 + 0.006, z, shade(ph.hex, 1.3))); // 금속: 등에 빛 줄
  const mark = spotBase ?? (light(ph.hex) ? 0x2c2a2e : 0xf1ede4);
  if (ph.pattern === 'S') {
    for (let i = 0; i < 6; i++) {
      const sw = w * (0.25 + r() * 0.25), sd = d * (0.15 + r() * 0.2), sh = h * (0.25 + r() * 0.3);
      const side = r() < 0.5 ? -1 : 1;
      const zz = z + (r() - 0.5) * (d - sd);
      const yy = y + (r() - 0.3) * (h - sh) * 0.8;
      if (r() < 0.35) list.push(boxGeo(sw, 0.02, sd, x + (r() - 0.5) * (w - sw), y + h / 2 + 0.005, zz, mark));
      else list.push(boxGeo(0.02, sh, sd, x + side * (w / 2 + 0.005), yy, zz, mark));
    }
  } else if (ph.pattern === 'T') {
    if (band === 'belt') list.push(boxGeo(w + 0.02, h + 0.02, d * 0.26, x, y, z + d * 0.04, mark));
    else for (let i = 0; i < 4; i++) list.push(boxGeo(w + 0.02, h + 0.02, d * 0.07, x, y, z - d * 0.3 + i * d * 0.2, mark));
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
    coat(bl, 0.38, 0.34, 0.5, 0, 0.48, 0, ph, seed, ph.color === 'K' ? 0xf1ede4 : 0x2a2826, 'bars');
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
    if (a.wool) hl.push(boxGeo(0.38, 0.14, 0.3, 0, 0.18, -0.04, mutantCols(ph) ? mutantCols(ph)[0] : ph.hex));
    hl.push(boxGeo(0.36, 0.06, 0.04, 0, 0.04, 0.17, 0x111111));
    hl.push(boxGeo(0.08, 0.05, 0.04, -0.1, 0.04, 0.185, 0xf2f2f2));
    hl.push(boxGeo(0.08, 0.05, 0.04, 0.1, 0.04, 0.185, 0xf2f2f2));
    hl.push(boxGeo(0.14, 0.1, 0.1, -0.22, 0.06, -0.06, face));
    hl.push(boxGeo(0.14, 0.1, 0.1, 0.22, 0.06, -0.06, face));
    head = part(hl);
    head.position.set(0, 1.0, 0.56);
    for (const [x, z] of [[-0.2, 0.32], [0.2, 0.32], [-0.2, -0.32], [0.2, -0.32]]) {
      const leg = part([boxGeo(0.15, 0.5, 0.15, 0, -0.25, 0, face), boxGeo(0.16, 0.2, 0.16, 0, -0.08, 0, a.wool ? ph.hex : skin)]);
      leg.position.set(x, 0.5, z);
      legs.push(leg);
    }
  } else if (a.species === 'pig') {
    const c = ph.hex;
    const bl = [];
    coat(bl, 0.7, 0.56, 1.0, 0, 0.62, 0, ph, seed);
    bl.push(boxGeo(0.06, 0.12, 0.06, 0, 0.8, -0.53, shade(c, 0.85))); // 꼬리
    body = part(bl);
    const hl = [];
    hl.push(boxGeo(0.5, 0.44, 0.4, 0, 0, 0, c));
    hl.push(boxGeo(0.26, 0.18, 0.08, 0, -0.06, 0.23, ph.color === 'P' ? 0xf5b8bd : shade(c, 1.25)));
    hl.push(boxGeo(0.05, 0.06, 0.02, -0.06, -0.06, 0.275, 0x4a2a2a));
    hl.push(boxGeo(0.05, 0.06, 0.02, 0.06, -0.06, 0.275, 0x4a2a2a));
    hl.push(boxGeo(0.46, 0.05, 0.04, 0, 0.08, 0.19, 0x111111));
    hl.push(boxGeo(0.14, 0.12, 0.06, -0.17, 0.25, 0.04, shade(c, 0.9)));
    hl.push(boxGeo(0.14, 0.12, 0.06, 0.17, 0.25, 0.04, shade(c, 0.9)));
    head = part(hl);
    head.position.set(0, 0.74, 0.62);
    for (const [x, z] of [[-0.2, 0.32], [0.2, 0.32], [-0.2, -0.32], [0.2, -0.32]]) {
      const leg = part([boxGeo(0.16, 0.32, 0.16, 0, -0.16, 0, shade(c, 0.92)), boxGeo(0.17, 0.06, 0.17, 0, -0.31, 0, 0x3a2a24)]);
      leg.position.set(x, 0.34, z);
      legs.push(leg);
    }
  } else if (a.species === 'rabbit') {
    const c = ph.hex;
    const bl = [];
    coat(bl, 0.32, 0.3, 0.46, 0, 0.27, -0.02, ph, seed);
    bl.push(boxGeo(0.12, 0.12, 0.08, 0, 0.33, -0.28, 0xf6f4ef)); // 꼬리
    body = part(bl);
    const hl = [];
    hl.push(boxGeo(0.26, 0.24, 0.24, 0, 0, 0, c));
    for (const x of [-0.07, 0.07]) {
      hl.push(boxGeo(0.07, 0.3, 0.05, x, 0.26, -0.03, c));
      hl.push(boxGeo(0.04, 0.22, 0.012, x, 0.25, 0.0, 0xf2b0bc));
    }
    hl.push(boxGeo(0.27, 0.05, 0.05, 0, 0.03, 0.07, 0x111111));
    hl.push(boxGeo(0.06, 0.04, 0.03, 0, -0.04, 0.125, 0xf090a0));
    head = part(hl);
    head.position.set(0, 0.42, 0.22);
    for (const [x, z, back] of [[-0.08, 0.14, 0], [0.08, 0.14, 0], [-0.1, -0.14, 1], [0.1, -0.14, 1]]) {
      const leg = part([back ? boxGeo(0.09, 0.13, 0.17, 0, -0.065, 0.03, shade(c, 0.92)) : boxGeo(0.07, 0.13, 0.07, 0, -0.065, 0, c)]);
      leg.position.set(x, 0.13, z);
      legs.push(leg);
    }
  } else if (a.species === 'duck') {
    const c = ph.hex;
    const mallard = ph.color === 'M';
    const bl = [];
    coat(bl, 0.34, 0.28, 0.5, 0, 0.33, 0, ph, seed, undefined, 'bars');
    bl.push(boxGeo(0.2, 0.08, 0.12, 0, 0.445, -0.28, shade(c, 0.8))); // 꼬리 (몸 윗면보다 조금 높게)
    for (const x of [-0.18, 0.18]) bl.push(boxGeo(0.04, 0.18, 0.3, x, 0.36, -0.03, mallard ? 0x6a5e52 : shade(c, 0.88)));
    if (mallard) bl.push(boxGeo(0.3, 0.2, 0.06, 0, 0.33, 0.24, 0x7a4a32)); // 갈색 가슴
    body = part(bl);
    const hc = mallard ? 0x2e7a3e : c;
    const hl = [];
    hl.push(boxGeo(0.12, 0.2, 0.12, 0, -0.12, -0.03, hc));
    if (mallard) hl.push(boxGeo(0.13, 0.03, 0.13, 0, -0.13, -0.03, 0xf4f4f0));
    hl.push(boxGeo(0.2, 0.2, 0.22, 0, 0.04, 0, hc));
    hl.push(boxGeo(0.14, 0.05, 0.14, 0, -0.01, 0.16, 0xf0a020));
    hl.push(boxGeo(0.21, 0.04, 0.04, 0, 0.08, 0.06, 0x111111));
    head = part(hl);
    head.position.set(0, 0.62, 0.2);
    for (const x of [-0.08, 0.08]) {
      const leg = part([boxGeo(0.04, 0.18, 0.04, 0, -0.09, 0, 0xf0a020), boxGeo(0.12, 0.02, 0.14, 0, -0.18, 0.03, 0xf0a020)]);
      leg.position.set(x, 0.19, 0);
      legs.push(leg);
    }
  } else if (a.species === 'alpaca') {
    // 0.26 알파카: 긴 목, 털이 자라면 몸이 복슬복슬해진다
    const c = ph.hex, f = a.wool ? 0.08 : 0, skin = shade(c, 0.92);
    const bl = [];
    coat(bl, 0.56 + f, 0.52 + f, 0.92 + f, 0, 1.0, 0, ph, seed);
    bl.push(boxGeo(0.24 + f * 0.6, 0.62, 0.24 + f * 0.6, 0, 1.5, 0.36, mutantCols(ph) ? mutantCols(ph)[0] : c)); // 목
    bl.push(boxGeo(0.12, 0.16, 0.1, 0, 1.2, -0.5 - f / 2, shade(c, 0.9))); // 꼬리
    body = part(bl);
    const hl = [];
    hl.push(boxGeo(0.28, 0.28, 0.3, 0, 0, 0, c));
    hl.push(boxGeo(0.2, 0.16, 0.18, 0, -0.05, 0.2, light(c) ? shade(c, 0.88) : shade(c, 1.25)));
    hl.push(boxGeo(0.08, 0.04, 0.02, 0, -0.02, 0.3, 0x2a2020));
    hl.push(boxGeo(0.29, 0.05, 0.04, 0, 0.05, 0.14, 0x111111));
    for (const x of [-0.1, 0.1]) hl.push(boxGeo(0.07, 0.18, 0.06, x, 0.22, -0.04, shade(c, 0.9)));
    if (a.wool) hl.push(boxGeo(0.22, 0.08, 0.2, 0, 0.18, -0.01, shade(c, 1.06))); // 앞머리 털
    head = part(hl);
    head.position.set(0, 1.92, 0.42);
    for (const [x, z] of [[-0.18, 0.3], [0.18, 0.3], [-0.18, -0.3], [0.18, -0.3]]) {
      const ll = [boxGeo(0.14, 0.74, 0.14, 0, -0.37, 0, skin), boxGeo(0.15, 0.06, 0.17, 0, -0.73, 0.01, 0x3a2e28)];
      if (a.wool) ll.push(boxGeo(0.19, 0.22, 0.19, 0, -0.13, 0, c));
      const leg = part(ll);
      leg.position.set(x, 0.76, z);
      legs.push(leg);
    }
  } else if (a.species === 'goat') {
    // 0.26 염소: 뿔과 턱수염
    const c = ph.hex;
    const bl = [];
    coat(bl, 0.46, 0.42, 0.8, 0, 0.78, 0, ph, seed);
    bl.push(boxGeo(0.2, 0.3, 0.2, 0, 0.98, 0.36, mutantCols(ph) ? mutantCols(ph)[0] : c)); // 목
    bl.push(boxGeo(0.08, 0.14, 0.06, 0, 1.03, -0.42, shade(c, 0.85))); // 꼬리
    body = part(bl);
    const hl = [];
    hl.push(boxGeo(0.26, 0.28, 0.3, 0, 0, 0, c));
    hl.push(boxGeo(0.2, 0.16, 0.14, 0, -0.08, 0.2, shade(c, 0.9)));
    hl.push(boxGeo(0.27, 0.05, 0.04, 0, 0.05, 0.14, 0x111111));
    for (const x of [-0.08, 0.08]) {
      hl.push(boxGeo(0.06, 0.2, 0.06, x, 0.22, -0.08, 0xb8a888));
      hl.push(boxGeo(0.05, 0.05, 0.12, x, 0.3, -0.16, 0xa89878));
    }
    for (const x of [-0.18, 0.18]) hl.push(boxGeo(0.12, 0.05, 0.08, x, 0.04, -0.02, shade(c, 0.88)));
    hl.push(boxGeo(0.08, 0.14, 0.06, 0, -0.22, 0.17, shade(c, 0.8))); // 턱수염
    head = part(hl);
    head.position.set(0, 1.12, 0.46);
    for (const [x, z] of [[-0.15, 0.28], [0.15, 0.28], [-0.15, -0.28], [0.15, -0.28]]) {
      const leg = part([boxGeo(0.11, 0.57, 0.11, 0, -0.285, 0, shade(c, 0.94)), boxGeo(0.12, 0.06, 0.12, 0, -0.56, 0, 0x3a302a)]);
      leg.position.set(x, 0.59, z);
      legs.push(leg);
    }
  } else if (a.species === 'goose') {
    // 0.26 거위: 오리보다 크고 목이 길다
    const c = ph.hex;
    const bl = [];
    coat(bl, 0.42, 0.36, 0.62, 0, 0.46, 0, ph, seed, undefined, 'bars');
    bl.push(boxGeo(0.24, 0.1, 0.14, 0, 0.6, -0.36, shade(c, 0.85))); // 꼬리
    for (const x of [-0.23, 0.23]) bl.push(boxGeo(0.04, 0.22, 0.38, x, 0.5, -0.04, shade(c, 0.9)));
    body = part(bl);
    const nc = mutantCols(ph) ? mutantCols(ph)[0] : c;
    const hl = [];
    hl.push(boxGeo(0.12, 0.38, 0.12, 0, -0.22, -0.02, nc)); // 목
    hl.push(boxGeo(0.18, 0.18, 0.22, 0, 0.04, 0, nc));
    hl.push(boxGeo(0.12, 0.07, 0.14, 0, 0, 0.17, 0xf08a20));
    hl.push(boxGeo(0.19, 0.04, 0.04, 0, 0.07, 0.06, 0x111111));
    head = part(hl);
    head.position.set(0, 0.96, 0.3);
    for (const x of [-0.1, 0.1]) {
      const leg = part([boxGeo(0.05, 0.28, 0.05, 0, -0.14, 0, 0xf08a20), boxGeo(0.14, 0.02, 0.16, 0, -0.27, 0.03, 0xf08a20)]);
      leg.position.set(x, 0.28, 0);
      legs.push(leg);
    }
  } else if (a.species === 'peacock') {
    // 0.26 공작: 등 뒤로 펼친 꽁지깃 (눈알 무늬)
    const c = ph.hex;
    const bl = [];
    coat(bl, 0.34, 0.32, 0.5, 0, 0.62, 0, ph, seed, undefined, 'bars');
    const mc = mutantCols(ph);
    const fan = ph.color === 'U' || ph.color === 'N' ? 0x2f8a5a : mc ? mc[0] : shade(c, 0.95);
    const ring = ph.color === 'W' ? 0xe8e4d8 : 0xd8b040, mid = ph.color === 'W' ? 0xf8f8f4 : mc ? mc[mc.length - 1] : ph.color === 'V' ? 0xc8a0f0 : 0x2a62b8;
    const fanBoxes = [[0.9, 0.5, 0.95], [0.66, 0.2, 1.3], [0.36, 0.14, 1.47]];
    fanBoxes.forEach(([w, h, y], i) => bl.push(boxGeo(w, h, 0.04, 0, y, -0.3, mc && i === 0 ? mc[1 % mc.length] : fan)));
    for (const [x, y] of [[-0.32, 0.85], [0, 0.82], [0.32, 0.85], [-0.18, 1.08], [0.18, 1.08], [-0.24, 1.3], [0.24, 1.3], [0, 1.32]]) {
      bl.push(boxGeo(0.12, 0.12, 0.008, x, y, -0.276, ring));
      bl.push(boxGeo(0.07, 0.07, 0.01, x, y, -0.266, mid));
    }
    body = part(bl);
    const nc = mc ? mc[0] : c;
    const hl = [];
    hl.push(boxGeo(0.1, 0.3, 0.1, 0, -0.18, -0.02, nc)); // 목
    hl.push(boxGeo(0.14, 0.14, 0.18, 0, 0.02, 0, nc));
    hl.push(boxGeo(0.06, 0.04, 0.08, 0, 0, 0.12, 0xd0c090));
    hl.push(boxGeo(0.15, 0.03, 0.03, 0, 0.04, 0.06, 0x111111));
    for (const x of [-0.03, 0, 0.03]) { hl.push(boxGeo(0.015, 0.12, 0.015, x, 0.15, -0.02, nc)); hl.push(boxGeo(0.035, 0.035, 0.035, x, 0.22, -0.02, ring)); }
    head = part(hl);
    head.position.set(0, 1.0, 0.2);
    for (const x of [-0.08, 0.08]) {
      const leg = part([boxGeo(0.05, 0.46, 0.05, 0, -0.23, 0, 0x9a8a7a), boxGeo(0.12, 0.02, 0.14, 0, -0.45, 0.03, 0x9a8a7a)]);
      leg.position.set(x, 0.46, 0);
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
      const leg = part([boxGeo(0.2, 0.64, 0.2, 0, -0.32, 0, shade(c, 0.9)), boxGeo(0.21, 0.08, 0.21, 0, -0.62, 0, 0x2a2420)]);
      leg.position.set(x, 0.66, z);
      legs.push(leg);
    }
  }
  // 옷·장식: 머리 것은 머리에, 목 것은 몸에 붙여 한 덩어리로 (멀리 모델에도 함께 들어간다)
  if (a.wear) {
    const add = (mesh, list) => {
      if (!list.length) return;
      const g = mergeGeometries([mesh.geometry, ...list]);
      mesh.userData.bare = mesh.geometry; // 0.23: 빛 테두리는 옷 없는 몸으로 (옷을 덮어 가리지 않게)
      for (const x of list) x.dispose();
      mesh.geometry = g;
    };
    const hl = [], nl = [], dye = a.dye || {}, sheared = (a.species === 'sheep' || a.species === 'alpaca') && !a.wool;
    const into = (list) => (w, h, d, x, y, z, c) => list.push(boxGeo(w, h, d, x, y, z, c));
    if (a.wear.head) wearHead(a.wear.head, a.species, into(hl), dye.head);
    if (a.wear.neck) wearNeck(a.wear.neck, a.species, sheared, into(nl), dye.neck);
    if (a.wear.back) wearBack(a.wear.back, a.species, sheared, into(nl), dye.back);
    add(head, hl); add(body, nl);
    if (a.wear.feet) for (const leg of legs) {
      leg.geometry.computeBoundingBox();
      const b = leg.geometry.boundingBox, fl = [];
      wearFoot(a.wear.feet, { min: [b.min.x, b.min.y, b.min.z], max: [b.max.x, b.max.y, b.max.z] }, into(fl), dye.feet);
      add(leg, fl);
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
  // 0.20: 돌연변이는 공 모양 빛 대신 몸 테두리를 따라 반투명한 빛 테두리 (몸·머리·다리마다 붙어 같이 움직인다)
  const glow = ph.mutant ? addAura([body, head, ...legs], ph) : null;
  // 0.26 특수 효과 (모델에 붙는 것: 반딧불이·작은 구름)
  let fxObj = null;
  if (a.fx === 'fireflies' || a.fx === 'cloud') {
    body.geometry.computeBoundingBox();
    const top = body.geometry.boundingBox.max.y, hy = head.position.y + 0.3;
    fxObj = buildFx(a.fx, Math.max(top, hy));
    inner.add(fxObj.g);
  }
  return { root, inner, head, body, legs, far, glow, fxObj, isFar: false, headBase: head.position.clone() };
}

const fxMats = {};
const fxMat = (k, make) => (fxMats[k] ||= make());
function buildFx(kind, top) {
  const g = new THREE.Group();
  const bits = [];
  if (kind === 'fireflies') {
    const m = fxMat('fly', () => new THREE.MeshBasicMaterial({ color: 0xfff27a, fog: true }));
    const geo = fxMat('flyGeo', () => new THREE.BoxGeometry(0.06, 0.06, 0.06));
    for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(geo, m); b.userData.sharedGeo = true; g.add(b); bits.push(b); }
    g.position.y = top * 0.55;
  } else {
    const m = fxMat('cloud', () => new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x9aa4b4 }));
    for (const [w, h, d, x, y, z] of [[0.42, 0.14, 0.26, 0, 0, 0], [0.22, 0.12, 0.2, -0.12, 0.09, 0.01], [0.2, 0.14, 0.2, 0.1, 0.1, -0.01], [0.16, 0.1, 0.16, 0.24, 0.02, 0]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b);
    }
    const bow = [0xff6a6a, 0xffc04a, 0x7ad870, 0x6ab0ff].map((c) => fxMat('bow' + c, () => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.75, fog: true })));
    const rb = new THREE.Group();
    bow.forEach((mm, i) => { const b = new THREE.Mesh(new THREE.BoxGeometry(0.5 - i * 0.08, 0.025, 0.02), mm); b.position.set(0, 0.2 + i * -0.03 + 0.1, -0.02); rb.add(b); });
    rb.visible = false;
    g.add(rb); bits.push(rb);
    g.position.y = top + 0.45;
  }
  g.traverse((o) => { if (o.material && !o.userData.shared) o.userData.shared = true; });
  return { g, kind, bits, y0: g.position.y };
}
// 반딧불이는 둘레를 맴돌고, 구름은 둥실 (가끔 무지개)
export function fxAnimate(o, t, seed = 0) {
  if (o.kind === 'fireflies') {
    o.bits.forEach((b, i) => {
      const a = t * (0.7 + i * 0.13) + i * 1.7 + seed;
      b.position.set(Math.cos(a) * (0.45 + (i % 3) * 0.12), Math.sin(t * 1.3 + i) * 0.25 + (i % 2) * 0.2, Math.sin(a) * (0.45 + (i % 2) * 0.15));
      b.visible = Math.sin(t * 3 + i * 2.1) > -0.6;
    });
  } else {
    o.g.position.y = o.y0 + Math.sin(t * 1.4 + seed) * 0.05;
    o.bits[0].visible = Math.sin(t * 0.21 + seed) > 0.55;
  }
}

// 빛 테두리: 부분마다 같은 모양을 조금 크게(사방으로 t칸) 뒤집어 그린다 — 안쪽은 몸에 가려 테두리만 보인다
function addAura(parts, ph) {
  const m = MUTANT[ph.color];
  const gc = (m && m.glow) || 0xffe066;
  const rare = ph.crare | 0;
  const mat = new THREE.MeshBasicMaterial({ color: gc, transparent: true, opacity: 0.5, side: THREE.BackSide, depthWrite: false, fog: true });
  const t = rare >= 5 ? 0.075 : rare >= 4 ? 0.06 : 0.045;
  for (const p of parts) {
    const geo = p.userData.bare || p.geometry;
    geo.computeBoundingBox();
    const b = geo.boundingBox, c = new THREE.Vector3(), sz = new THREE.Vector3();
    b.getCenter(c); b.getSize(sz);
    const h = new THREE.Mesh(geo, mat);
    h.scale.set((sz.x + 2 * t) / Math.max(0.01, sz.x), (sz.y + 2 * t) / Math.max(0.01, sz.y), (sz.z + 2 * t) / Math.max(0.01, sz.z));
    h.position.set(c.x * (1 - h.scale.x), c.y * (1 - h.scale.y), c.z * (1 - h.scale.z));
    h.renderOrder = 1;
    h.userData.aura = true;
    p.add(h);
  }
  // 무지개·은하수는 색이 천천히 바뀐다
  const cols = m && m.v === 'rainbow' ? RAINBOW : m && m.cols && m.v === 'galaxy' ? m.cols.slice(1) : null;
  return { material: mat, base: rare >= 4 ? 0.55 : 0.42, cols: cols ? cols.map((x) => new THREE.Color(x)) : null, base0: new THREE.Color(gc) };
}

// 빛 테두리 숨쉬기 (t: 초)
export function auraTick(g, t, phase = 0) {
  if (!g) return;
  g.material.opacity = g.base + Math.sin(t * 2.2 + phase) * 0.12;
  if (g.cols) {
    const n = g.cols.length, f = ((t * 0.35 + phase) % n + n) % n, i = Math.floor(f);
    g.material.color.copy(g.cols[i]).lerp(g.cols[(i + 1) % n], f - i);
  }
}

export function disposeAnimal(m) {
  m.root.traverse((o) => { if (o.geometry && !o.userData.sharedGeo) o.geometry.dispose(); if (o.userData.bare) o.userData.bare.dispose(); if (o.material && o.material !== animalMat && !o.userData.shared) o.material.dispose(); });
}

// 가까움/멀리 모델 바꾸기
export function setFar(m, far) {
  if (m.isFar === far) return;
  m.isFar = far;
  m.far.visible = far;
  m.body.visible = m.head.visible = !far;
  for (const l of m.legs) l.visible = !far;
}
