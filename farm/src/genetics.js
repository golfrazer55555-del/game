// 유전: 멘델식 유전자(색·무늬) + 다유전자 수치(크기·생산량·온순함)
// 그래픽과 무관한 순수 로직이라 테스트에서 바로 불러 쓴다.
import { clamp, gauss, weighted, pick } from './util.js';
import { ANIMAL } from './config.js';

// dom이 클수록 우성. mut: 돌연변이로만 생기는 희귀 유전자
export const SPECIES = {
  chicken: {
    name: '닭',
    loci: {
      color: {
        W: { n: '흰', dom: 3, hex: 0xf4f1e8 },
        B: { n: '갈색', dom: 2, hex: 0xa8683a },
        K: { n: '검은', dom: 1, hex: 0x2b2a2e },
        G: { n: '황금', dom: 0, hex: 0xf2c230, mut: true },
      },
      pattern: {
        N: { n: '', dom: 1 },
        S: { n: '점박이', dom: 0 },
      },
    },
    likes: ['seed_wheat', 'clover', 'wheat'],
    tame: 'seed_wheat',
  },
  sheep: {
    name: '양',
    loci: {
      color: {
        W: { n: '흰', dom: 3, hex: 0xeeebe2 },
        K: { n: '검은', dom: 2, hex: 0x343238 },
        B: { n: '갈색', dom: 1, hex: 0x8a5a36 },
        G: { n: '황금', dom: 0, hex: 0xf0c02a, mut: true },
        R: { n: '무지개', dom: -1, hex: 0xff6fb0, mut: true },
      },
      pattern: {
        N: { n: '', dom: 1 },
        S: { n: '얼룩', dom: 0 },
      },
    },
    likes: ['clover', 'wheat', 'carrot'],
    tame: 'clover',
  },
  cow: {
    name: '소',
    loci: {
      color: {
        B: { n: '갈색', dom: 3, hex: 0x7a4a2a },
        K: { n: '검은', dom: 2, hex: 0x29272b },
        W: { n: '흰', dom: 1, hex: 0xe9e4d8 },
        G: { n: '황금', dom: 0, hex: 0xe9b52a, mut: true },
      },
      pattern: {
        N: { n: '', dom: 1 },
        S: { n: '얼룩', dom: 0 },
      },
    },
    likes: ['carrot', 'wheat', 'clover'],
    tame: 'carrot',
  },
};

export const LOCI = ['color', 'pattern'];
export const TRAITS = { size: '크기', yld: '생산량', temper: '온순함' };

export function expressed(species, locus, pair) {
  const al = SPECIES[species].loci[locus];
  return al[pair[0]].dom >= al[pair[1]].dom ? pair[0] : pair[1];
}

export function phenotype(species, g) {
  const sp = SPECIES[species];
  const color = expressed(species, 'color', g.color);
  const pattern = expressed(species, 'pattern', g.pattern);
  const c = sp.loci.color[color], p = sp.loci.pattern[pattern];
  const label = [c.n, p.n, sp.name].filter(Boolean).join(' ');
  return { color, pattern, key: color + pattern, label, mutant: !!c.mut, hex: c.hex };
}

// 도감에 실을 수 있는 모든 겉모습
export function allPhenotypes(species) {
  const sp = SPECIES[species];
  const out = [];
  for (const c in sp.loci.color) for (const p in sp.loci.pattern) {
    const cc = sp.loci.color[c], pp = sp.loci.pattern[p];
    out.push({ key: c + p, color: c, pattern: p, label: [cc.n, pp.n, sp.name].filter(Boolean).join(' '), mutant: !!cc.mut, hex: cc.hex });
  }
  return out;
}

// 숨은(겉으로 안 드러난) 유전자 목록
export function carriers(species, g) {
  const out = [];
  for (const locus of LOCI) {
    const ex = expressed(species, locus, g[locus]);
    for (const a of g[locus]) if (a !== ex && !out.includes(a)) out.push(locus + ':' + a);
  }
  return out;
}

export const stars = (v) => 1 + Math.min(4, Math.floor(v * 5));

function mutants(species, locus) {
  const al = SPECIES[species].loci[locus];
  return Object.keys(al).filter((k) => al[k].mut);
}

// opts: { mutation: 확률 배수, size, yld, temper: 치우침 }
export function breed(species, a, b, r, opts = {}) {
  const mut = ANIMAL.MUTATION * (opts.mutation || 1);
  const child = { mutated: false };
  for (const locus of LOCI) {
    const pair = [pick(r, a[locus]), pick(r, b[locus])];
    const ms = mutants(species, locus);
    for (let i = 0; i < 2; i++) {
      if (ms.length && r() < mut) { pair[i] = pick(r, ms); child.mutated = true; }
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
export function wild(species, r, pool = {}) {
  const g = {};
  for (const locus of LOCI) {
    const al = SPECIES[species].loci[locus];
    const table = (pool[locus]) || Object.fromEntries(Object.keys(al).filter((k) => !al[k].mut).map((k) => [k, 1]));
    g[locus] = [weighted(r, table), weighted(r, table)];
  }
  if (r() < (pool.carrier || 0)) {
    const ms = mutants(species, 'color');
    if (ms.length) g.color[1] = pick(r, ms);
  }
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

const NAMES = ['몽글이', '보리', '콩이', '구름', '솜사탕', '단추', '호두', '모카', '쿠키', '라떼', '까미', '두부', '찹쌀', '누룽지',
  '밤톨', '깨비', '토리', '방울', '달래', '나비', '하늘', '봄이', '여름', '가을', '겨울', '별이', '다롱', '꼬미', '짱아', '복실',
  '맹이', '뭉치', '초코', '감자', '고구마', '땅콩', '자두', '앵두', '오디', '머루', '살구', '포도', '망고', '보송', '푸딩', '버터'];
export function randomName(r) { return pick(r, NAMES); }
