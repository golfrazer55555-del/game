// 유전: 멘델식 유전자(색·무늬) + 다유전자 수치(크기·생산량·온순함)
// 그래픽과 무관한 순수 로직이라 테스트에서 바로 불러 쓴다.
import { clamp, gauss, weighted, pick } from './util.js';
import { ANIMAL } from './config.js';
import { MUTANTS, MUTANT } from './mutants.js';

// dom이 클수록 우성.
// rare: 희귀도 (0 흔함, 1 귀함, 2 희귀, 3 아주 희귀, 4 전설, 5 신화)
// mutant: 돌연변이로만 생기는 색 (mutants.js의 목록). 글자는 저장 파일에 들어가므로 바꾸지 말 것.
function colors(list, gold) {
  const out = {};
  let dom = list.length + 1;
  for (const [k, n, hex, rare = 0] of list) out[k] = { n, dom: dom--, hex, rare };
  MUTANTS.forEach((m, i) => {
    out[m.k] = { n: m.n, dom: -i, hex: m.k === 'G' ? gold : m.hex, rare: m.rare, mut: m.mut, boost: m.boost, mutant: true };
  });
  return out;
}
function patterns(spot, band) {
  return {
    N: { n: '', dom: 2, rare: 0 },
    S: { n: spot, dom: 1, rare: 0 },
    T: { n: band, dom: 0, rare: 1 },
  };
}

export const SPECIES = {
  chicken: {
    name: '닭',
    loci: {
      color: colors([['W', '흰', 0xf4f1e8], ['B', '갈색', 0xa8683a], ['K', '검은', 0x2b2a2e], ['L', '라벤더', 0xb4a6d6, 1]], 0xf2c230),
      pattern: patterns('점박이', '줄무늬'),
    },
    likes: ['seed_wheat', 'clover', 'wheat', 'bread'],
    tame: 'seed_wheat',
  },
  sheep: {
    name: '양',
    loci: {
      color: colors([['W', '흰', 0xeeebe2], ['K', '검은', 0x343238], ['B', '갈색', 0x8a5a36], ['P', '분홍', 0xf3a9c4, 1]], 0xf0c02a),
      pattern: patterns('얼룩', '띠'),
    },
    likes: ['clover', 'wheat', 'carrot', 'apple'],
    tame: 'clover',
  },
  cow: {
    name: '소',
    loci: {
      color: colors([['B', '갈색', 0x7a4a2a], ['K', '검은', 0x29272b], ['W', '흰', 0xe9e4d8], ['U', '푸른빛', 0x7f93a8, 1]], 0xe9b52a),
      pattern: patterns('얼룩', '띠'),
    },
    likes: ['carrot', 'wheat', 'clover', 'apple'],
    tame: 'carrot',
  },
  pig: {
    name: '돼지',
    loci: {
      color: colors([['P', '분홍', 0xeea4a4], ['K', '검은', 0x332c2e], ['O', '적갈색', 0xa4502c], ['C', '크림', 0xf1e2bd, 1]], 0xeec03a),
      pattern: patterns('얼룩', '띠'),
    },
    likes: ['apple', 'carrot', 'wheat', 'bread'],
    tame: 'apple',
  },
  rabbit: {
    name: '토끼',
    loci: {
      color: colors([['B', '갈색', 0x9a7250], ['W', '흰', 0xf3f0ea], ['K', '검은', 0x2e2b2c], ['A', '은회색', 0xa9adb5, 1]], 0xf0c440),
      pattern: patterns('얼룩', '띠'),
    },
    likes: ['carrot', 'clover', 'apple'],
    tame: 'carrot',
  },
  duck: {
    name: '오리',
    loci: {
      color: colors([['M', '청둥', 0x8a7a66], ['W', '흰', 0xf6f4ee], ['K', '검은', 0x2a2a30], ['U', '하늘빛', 0x9cc4e4, 1]], 0xf2c638),
      pattern: patterns('얼룩', '줄무늬'),
    },
    likes: ['bread', 'seed_wheat', 'clover'],
    tame: 'bread',
  },
};
// 아무 동물이나 먹는 특별한 먹이 (직접 먹여야 한다)
// 네잎클로버 먹이의 힘: add 돌연변이 배수에 더하는 값, favor 잘 나오게 하는 색 (먹은 부모 하나마다)
export const CLOVER4 = {
  clover4: { add: 5 },
  ...Object.fromEntries(MUTANTS.map((m) => [`clover4_${m.v}`, { add: [0, 0, 8, 11, 15, 20][m.rare], favor: m.k }])),
};
export const FAVOR = 6; // 색 네잎클로버: 돌연변이가 생길 때 그 색이 나올 무게 배수
export const TREATS = [...Object.keys(CLOVER4), 'cake'];
// 아무 동물이나 먹는 보통 먹이 (여물통에도 넣는다)
export const UNIVERSAL = ['feed'];

export const LOCI = ['color', 'pattern'];
export const TRAITS = { size: '크기', yld: '생산량', temper: '온순함' };
export const RARE_NAME = ['', '귀함', '희귀', '아주 희귀', '전설', '신화'];

export function expressed(species, locus, pair) {
  const al = SPECIES[species].loci[locus];
  return al[pair[0]].dom >= al[pair[1]].dom ? pair[0] : pair[1];
}

function look(species, color, pattern) {
  const sp = SPECIES[species];
  const c = sp.loci.color[color], p = sp.loci.pattern[pattern];
  const rare = Math.max(c.rare, p.rare);
  return {
    color, pattern, key: color + pattern, label: [c.n, p.n, sp.name].filter(Boolean).join(' '),
    rare, crare: c.rare, mutant: c.rare >= 2, hex: c.hex,
  };
}

export function phenotype(species, g) {
  return look(species, expressed(species, 'color', g.color), expressed(species, 'pattern', g.pattern));
}

// 도감에 실을 수 있는 모든 겉모습
export function allPhenotypes(species) {
  const sp = SPECIES[species];
  const out = [];
  for (const c in sp.loci.color) for (const p in sp.loci.pattern) out.push(look(species, c, p));
  return out;
}

// 숨은(겉으로 안 드러난) 유전자 목록 ['color:G', ...]
export function carriers(species, g) {
  const out = [];
  for (const locus of LOCI) {
    const ex = expressed(species, locus, g[locus]);
    for (const a of g[locus]) if (a !== ex && !out.includes(locus + ':' + a)) out.push(locus + ':' + a);
  }
  return out;
}

export const stars = (v) => 1 + Math.min(4, Math.floor(v * 5));

// 돌연변이로 나올 색과 무게. boostRare: 희귀 동물끼리 짝지을 때 (더 희귀한 쪽으로, 은하수는 이때만)
// favor: 색 네잎클로버로 잘 나오게 할 색들 (은하수처럼 보통은 안 나오는 색도 나올 수 있다)
function mutTable(species, locus, boostRare, favor) {
  const al = SPECIES[species].loci[locus];
  const t = {};
  for (const k in al) {
    if (!al[k].mutant) continue;
    let w = boostRare ? (al[k].boost ?? al[k].mut * (al[k].rare >= 3 ? 3 : 1)) : al[k].mut;
    if (favor && favor.includes(k)) w = Math.max(w, 0.5) * FAVOR * favor.filter((f) => f === k).length;
    if (w > 0) t[k] = w;
  }
  return Object.keys(t).length ? t : null;
}

// opts: { mutation: 확률 배수, rareBoost: 더 희귀한 쪽으로, size, yld, temper: 치우침 }
export function breed(species, a, b, r, opts = {}) {
  const mut = ANIMAL.MUTATION * (opts.mutation ?? 1);
  const child = { mutated: false };
  for (const locus of LOCI) {
    const pair = [pick(r, a[locus]), pick(r, b[locus])];
    const table = mutTable(species, locus, opts.rareBoost, opts.favor);
    const al = SPECIES[species].loci[locus];
    for (let i = 0; i < 2; i++) {
      if (!table || r() >= mut) continue;
      // 돌연변이는 물려받은 유전자를 더 흔한 색으로 바꾸지 않는다 (네잎클로버가 부모의 은하수를 지우지 않게).
      // 색 네잎클로버로 바라던 색을 이미 물려받았으면 그대로 둔다.
      const cur = pair[i];
      if (opts.favor && opts.favor.includes(cur)) continue;
      const k = weighted(r, table);
      if (k !== cur && al[k].rare >= al[cur].rare) { pair[i] = k; child.mutated = true; }
    }
    child[locus] = pair;
  }
  for (const t in TRAITS) {
    const m = (a[t] + b[t]) / 2;
    child[t] = round2(clamp(m + gauss(r) * 0.07 + (opts[t] || 0), 0.02, 1));
  }
  return child;
}

// 야생 동물. pool: { color: {W:8,K:1,...}, pattern: {...}, carrier: 희귀 유전자 보인자 확률, base: 수치 평균 }
// 야생에서 숨어 있을 수 있는 돌연변이는 희귀(황금·은빛·루비)와 가끔 아주 희귀. 전설·신화는 번식으로만 생긴다.
export const WILD_CARRIER = { G: 10, V: 7, Y: 6, R: 1, E: 0.8, Q: 0.8, D: 0.6 };
export function wild(species, r, pool = {}) {
  const g = {};
  for (const locus of LOCI) {
    const al = SPECIES[species].loci[locus];
    const table = (pool[locus]) || Object.fromEntries(Object.keys(al).filter((k) => !al[k].mutant).map((k) => [k, 1]));
    g[locus] = [weighted(r, table), weighted(r, table)];
  }
  if (r() < (pool.carrier || 0)) g.color[1] = weighted(r, WILD_CARRIER);
  const base = pool.base ?? 0.35;
  for (const t in TRAITS) g[t] = round2(clamp(base + gauss(r) * 0.12, 0.05, 0.85));
  return g;
}

function round2(v) { return Math.round(v * 100) / 100; }

export function validGenes(species, g) {
  if (!g || !SPECIES[species]) return false;
  for (const locus of LOCI) {
    const al = SPECIES[species].loci[locus];
    if (!Array.isArray(g[locus]) || g[locus].length !== 2 || !al[g[locus][0]] || !al[g[locus][1]]) return false;
  }
  for (const t in TRAITS) if (typeof g[t] !== 'number') return false;
  return true;
}

// ───── 생산물 ─────
// how: drop(바닥에 떨어뜨림) | shear(가위) | milk(양동이)
export const PRODUCE = {
  chicken: { item: 'egg', how: 'drop', time: 150, label: '알' },
  duck: { item: 'duck_egg', how: 'drop', time: 170, label: '알' },
  pig: { item: 'truffle', how: 'drop', time: 260, label: '송로버섯' },
  rabbit: { item: 'clover4', how: 'drop', time: 280, label: '네잎클로버' },
  sheep: { item: 'wool', how: 'shear', time: 210, label: '털' },
  cow: { item: 'milk', how: 'milk', time: 180, label: '우유' },
};
export const VARIANT = Object.fromEntries(MUTANTS.map((m) => [m.k, m.v]));
export { MUTANTS, MUTANT };

// 이 동물이 내놓는 생산물 아이템 id (색에 따라 달라진다)
export function productOf(species, color) {
  const p = PRODUCE[species];
  if (p.item === 'wool') return 'wool_' + color.toLowerCase();
  return VARIANT[color] ? `${p.item}_${VARIANT[color]}` : p.item;
}

// ───── 값 ─────
// 다 자란 동물의 값: 종류 × 수치(크기·생산량·온순함) × 색의 희귀도 × 무늬
export function animalValue(species, genes) {
  const ph = phenotype(species, genes);
  const q = 0.6 + genes.size * 0.5 + genes.yld * 0.7 + genes.temper * 0.2;
  const rare = ANIMAL.RARE_MUL[ph.crare] || 1;
  const pat = { S: 1.15, T: 1.5 }[ph.pattern] || 1;
  return Math.max(1, Math.round(ANIMAL.PRICE[species] * q * rare * pat));
}
// 숨은 유전자의 값 (알아보는 사람에게는 더 값지다)
export function hiddenValue(species, genes) {
  const sp = SPECIES[species];
  let v = 0;
  for (const c of carriers(species, genes)) {
    const [locus, k] = c.split(':');
    const al = sp.loci[locus][k];
    if (locus === 'color' && al.rare) v += ANIMAL.PRICE[species] * ANIMAL.RARE_MUL[al.rare] * 0.35;
    if (locus === 'pattern' && al.rare) v += ANIMAL.PRICE[species] * 0.3;
  }
  return Math.round(v);
}

const NAMES = ['몽글이', '보리', '콩이', '구름', '솜사탕', '단추', '호두', '모카', '쿠키', '라떼', '까미', '두부', '찹쌀', '누룽지',
  '밤톨', '깨비', '토리', '방울', '달래', '나비', '하늘', '봄이', '여름', '가을', '겨울', '별이', '다롱', '꼬미', '짱아', '복실',
  '맹이', '뭉치', '초코', '감자', '고구마', '땅콩', '자두', '앵두', '오디', '머루', '살구', '포도', '망고', '보송', '푸딩', '버터',
  '말랑', '꽁이', '도토리', '연두', '솔이', '미르', '보노', '치즈', '꿀떡', '쑥떡', '단비', '새벽', '노을', '은하'];
export function randomName(r) { return pick(r, NAMES); }
