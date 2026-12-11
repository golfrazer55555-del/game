// 게시판: 마을 사람들의 주문과 품평회 (그래픽과 무관한 순수 로직)
import { SPECIES, TRAITS, PRODUCE, productOf, allPhenotypes, stars, VARIANT } from './genetics.js';
import { PRICES, ANIMAL, BOARD, CONTEST_TIERS } from './config.js';
import { ITEMS } from './items.js';
import { pick, clamp } from './util.js';
import { makeSky, skyOk, SKY } from './delivery.js';
import { fashionRound, makeFashion, fashionScore, fashionReward, THEMES as FASHION_THEMES } from './fashion.js';

const CROPS = ['wheat', 'carrot', 'clover', 'bread', 'apple', 'potato', 'tomato', 'strawberry', 'pumpkin'];
const RIVALS = ['이웃 목장 철수', '언덕 너머 영희', '바닷가 할아버지', '도시에서 온 지훈', '꽃집 수아', '방앗간 아저씨', '구름마을 이장님'];
export const THEMES = { size: '가장 큰', yld: '생산량이 가장 좋은', temper: '가장 온순한', beauty: '가장 아름다운' };

// 동물 한 마리의 대략적인 값 (주문 보상 계산용)
function estPrice(species, color, pattern, st = 2) {
  const c = SPECIES[species].loci.color[color];
  const q = 0.6 + st * 0.14;
  return ANIMAL.PRICE[species] * q * (ANIMAL.RARE_MUL[c ? c.rare : 0] || 1) * ({ S: 1.15, T: 1.5 }[pattern] || 1);
}

// info: { tamed: {종: 수}, adults: {종: 수}, colors: {종: [가진 색]}, best: {종: {특성: 최고 별}}, dex: {종: [key]} }
export function makeOrder(info, r, id) {
  const species = Object.keys(info.adults || {}).filter((k) => info.adults[k] > 0);
  const kinds = { crop: 3 };
  if (species.length) { kinds.product = 4; kinds.look = 3; kinds.stat = 3; kinds.challenge = 1.5; }
  let kind = weightedPick(r, kinds);
  const o = { id, kind };
  if (kind === 'crop') {
    const item = pick(r, CROPS);
    o.type = 'item'; o.item = item;
    o.n = clamp(Math.round((30 + r() * 50) / PRICES[item]), 3, 24);
    o.reward = Math.round(PRICES[item] * o.n * 1.7 + 8);
    o.who = item === 'bread' || item === 'wheat' ? '빵집 할머니' : '시장 상인';
    return o;
  }
  const sp = pick(r, species);
  const spec = SPECIES[sp];
  if (kind === 'product') {
    const colors = info.colors[sp] || [];
    const rareCols = colors.filter((c) => spec.loci.color[c].rare >= 2 || (sp === 'sheep' && spec.loci.color[c].rare >= 1));
    let color = pick(r, colors.filter((c) => spec.loci.color[c].rare < 2)) || colors[0];
    if (rareCols.length && r() < 0.3) color = pick(r, rareCols);
    const item = productOf(sp, color);
    const price = PRICES[item] || 5;
    o.type = 'item'; o.item = item;
    o.n = clamp(Math.round((40 + r() * 80) / price), 1, 30);
    o.reward = Math.round(price * o.n * 1.7 + 10);
    o.who = { wool: '털실 가게', milk: '치즈 공방', egg: '빵집 할머니', duck_egg: '요리사 민지', truffle: '요리사 민지', clover4: '행운 수집가' }[PRODUCE[sp].item];
    return o;
  }
  o.type = 'animal'; o.species = sp; o.n = 1;
  if (kind === 'stat') {
    const trait = pick(r, Object.keys(TRAITS));
    const best = (info.best[sp] && info.best[sp][trait]) || 1;
    o.trait = trait;
    o.stars = clamp(best + (r() < 0.45 ? 1 : 0), 2, 5);
    o.reward = Math.round(ANIMAL.PRICE[sp] * (0.9 + o.stars * 0.45) * 2 + 12);
    o.who = '이웃 목장';
    return o;
  }
  const dex = (info.dex && info.dex[sp]) || [];
  const looks = allPhenotypes(sp);
  if (kind === 'challenge') {
    // 아직 도감에 없는 겉모습 (돌연변이 색은 빼고)
    const cand = looks.filter((p) => !dex.includes(p.key) && !p.mutant);
    if (cand.length) {
      const p = pick(r, cand);
      o.color = p.color; o.pattern = p.pattern;
      o.reward = Math.round(estPrice(sp, p.color, p.pattern) * 3 + 40);
      o.extra = { clover4: 2 };
      o.who = '동물 수집가';
      return o;
    }
    kind = o.kind = 'look';
  }
  const have = looks.filter((p) => dex.includes(p.key));
  const p = pick(r, have.length ? have : looks.filter((q) => q.rare === 0));
  o.color = p.color; o.pattern = p.pattern;
  o.reward = Math.round(estPrice(sp, p.color, p.pattern) * 2.2 + 15);
  o.who = '이웃 목장';
  return o;
}

function weightedPick(r, table) {
  let t = 0;
  for (const k in table) t += table[k];
  let x = r() * t;
  for (const k in table) { x -= table[k]; if (x <= 0) return k; }
  return Object.keys(table)[0];
}

export function orderText(o) {
  if (o.type === 'item') return `${ITEMS[o.item].name} ${o.n}개`;
  const sp = SPECIES[o.species];
  if (o.trait) return `${TRAITS[o.trait]} ★${o.stars} 이상인 ${sp.name} ${o.n}마리`;
  const c = sp.loci.color[o.color], p = sp.loci.pattern[o.pattern];
  return `${[c.n, p.n, sp.name].filter(Boolean).join(' ')} ${o.n}마리`;
}

// 이 동물을 주문에 보낼 수 있는가 (다 자란 길들인 동물만)
export function fits(o, a) {
  if (o.type !== 'animal' || !a.tamed || a.age < 1 || a.species !== o.species) return false;
  if (o.trait) return stars(a.genes[o.trait]) >= o.stars;
  return a.ph.color === o.color && a.ph.pattern === o.pattern;
}

// ───── 품평회 ─────
export function contestScore(theme, a) {
  if (theme === 'beauty') {
    const st = stars(a.genes.size) + stars(a.genes.yld) + stars(a.genes.temper);
    return Math.min(100, Math.round(25 + a.ph.crare * 12 + ({ S: 5, T: 10 }[a.ph.pattern] || 0) + st * 2.2));
  }
  return Math.round(a.genes[theme] * 100);
}

// tier: 0 동네, 1 지역, 2 전국 (CONTEST_TIERS). 높을수록 상대가 강하다
export function makeContest(period, info, r, level, tier = 0) {
  const species = Object.keys(info.adults || {}).filter((k) => info.adults[k] > 0);
  const sp = species.length ? pick(r, species) : 'chicken';
  const theme = pick(r, Object.keys(THEMES));
  const [base, inc, max] = CONTEST_TIERS[tier].top;
  const top = clamp(base + level * inc, base, max);
  const names = [...RIVALS];
  const rivals = [];
  for (let i = 0; i < 3; i++) {
    const name = names.splice((r() * names.length) | 0, 1)[0];
    rivals.push({ name, score: clamp(Math.round(top - i * 9 + (r() - 0.5) * 8), 15, 99) });
  }
  rivals.sort((a, b) => b.score - a.score);
  return { period, species: sp, theme, rivals, entered: null, tier };
}

export function contestReward(place, level, tier = 0) {
  const prize = CONTEST_TIERS[tier].prize;
  if (prize) {
    const p = prize[place - 1];
    return p ? { coins: p[0], items: p[1] ? { clover4: p[1] } : {} } : { coins: 0, items: {} };
  }
  if (place === 1) return { coins: Math.min(260, 45 + level * 15), items: { clover4: 2 } };
  if (place === 2) return { coins: Math.min(140, 22 + level * 8), items: { clover4: 1 } };
  if (place === 3) return { coins: Math.min(70, 10 + level * 4), items: {} };
  return { coins: 4, items: {} };
}

export class Board {
  constructor() {
    this.orders = [];
    this.nextId = 1;
    this.day = -1;        // 마지막으로 주문을 채운 날
    const n = CONTEST_TIERS.length;
    this.contests = new Array(n).fill(null);      // 등급별 품평회
    this.levels = new Array(n).fill(0);           // 등급별 상대의 실력 (나갈수록, 이길수록 오른다)
    this.cups = CONTEST_TIERS.map(() => [0, 0, 0]); // 등급별 금·은·동 트로피
    this.done = 0;
    this.fashion = null;       // 꾸미기 대회 (가끔 열린다)
    this.fashionLevel = 0;
    this.fashionWins = {};     // 주제별 우승 횟수
    this.sky = [];             // 하늘 배달 (0.18)
    this.skyDone = 0;
  }
  // 예전 코드와 맞추기: 동네 품평회
  get contest() { return this.contests[0]; }
  get trophies() { return this.cups[0]; }
  // 아래 등급에서 1등을 한 번 해야 열린다
  unlocked(tier) { return tier === 0 || this.cups[tier - 1][0] > 0; }
  // 아침마다 빈 주문 자리를 채우고, 품평회 기간이 바뀌면 새 품평회를 연다
  update(day, info, r) {
    let changed = false;
    if (day !== this.day) {
      this.day = day;
      this.orders = this.orders.filter((o) => !o.done);
      while (this.orders.length < BOARD.ORDERS) this.orders.push(makeOrder(info, r, this.nextId++));
      this.sky = this.sky.filter((o) => !o.done);
      while (this.sky.length < SKY.N) this.sky.push(makeSky(r, this.nextId++));
      changed = true;
    }
    if (!this.sky.length) { while (this.sky.length < SKY.N) this.sky.push(makeSky(r, this.nextId++)); changed = true; } // 예전 저장 파일
    const fr = fashionRound(day);
    if (fr >= 0 && (!this.fashion || this.fashion.round !== fr)) {
      this.fashion = makeFashion(fr, r, this.fashionLevel, this.fashion && this.fashion.theme);
      this.fashionNew = true; // 열렸다는 알림 (부르는 쪽에서 지운다)
      changed = true;
    }
    const period = Math.floor(day / BOARD.CONTEST_DAYS);
    for (let t = 0; t < this.contests.length; t++) {
      if (this.contests[t] && this.contests[t].period === period) continue;
      this.contests[t] = makeContest(period, info, r, this.levels[t], t);
      changed = true;
    }
    return changed;
  }
  // 품평회에 나가기 (참가비는 부르는 쪽에서 낸다): 순위와 보상을 돌려준다
  enter(a, tier = 0) {
    const c = this.contests[tier];
    if (!c || c.entered || !this.unlocked(tier) || a.species !== c.species || !a.tamed || a.age < 1) return null;
    const score = contestScore(c.theme, a);
    const place = 1 + c.rivals.filter((v) => v.score > score).length;
    const reward = contestReward(place, this.levels[tier], tier);
    c.entered = { id: a.id, name: a.name, label: a.ph.label, score, place };
    this.levels[tier] += place === 1 ? 2 : 1;
    if (place <= 3) this.cups[tier][place - 1]++;
    return { score, place, reward, tier };
  }
  // 꾸미기 대회 나가기: 열려 있고 아직 안 나갔을 때만
  fashionOpen(day) { const f = this.fashion; return !!f && fashionRound(day) === f.round && !f.entered; }
  enterFashion(a, day) {
    const f = this.fashion;
    if (!this.fashionOpen(day) || !a || !a.tamed || a.age < 1) return null;
    const sc = fashionScore(f.theme, a);
    const place = 1 + f.rivals.filter((v) => v.score > sc.score).length;
    const reward = fashionReward(f.theme, place);
    f.entered = { id: a.id, name: a.name, label: a.ph.label, score: sc.score, place, wear: { ...(a.wear || {}) } };
    this.fashionLevel += place === 1 ? 2 : 1;
    if (place === 1) this.fashionWins[f.theme] = (this.fashionWins[f.theme] || 0) + 1;
    return { score: sc.score, place, reward, theme: f.theme };
  }
  toJSON() { return { orders: this.orders, nextId: this.nextId, day: this.day, contests: this.contests, levels: this.levels, cups: this.cups, done: this.done, fashion: this.fashion, fashionLevel: this.fashionLevel, fashionWins: this.fashionWins, sky: this.sky, skyDone: this.skyDone }; }
  static from(o) {
    const b = new Board();
    if (!o) return b;
    const okItem = (id) => !!ITEMS[id];
    const okC = (c) => (c && SPECIES[c.species] && Array.isArray(c.rivals) ? c : null);
    b.orders = (o.orders || []).filter((x) => (x.type === 'item' ? okItem(x.item) : SPECIES[x.species]));
    b.nextId = o.nextId || 1; b.day = o.day ?? -1; b.done = o.done || 0;
    b.fashion = o.fashion && FASHION_THEMES[o.fashion.theme] && Array.isArray(o.fashion.rivals) ? o.fashion : null;
    b.sky = Array.isArray(o.sky) ? o.sky.filter(skyOk) : []; b.skyDone = o.skyDone || 0;
    b.fashionLevel = o.fashionLevel || 0; b.fashionWins = o.fashionWins && typeof o.fashionWins === 'object' ? o.fashionWins : {};
    if (Array.isArray(o.contests)) {
      b.contests = b.contests.map((_, t) => okC(o.contests[t]));
      b.levels = b.levels.map((_, t) => (o.levels && o.levels[t]) || 0);
      b.cups = b.cups.map((c, t) => (o.cups && Array.isArray(o.cups[t]) ? o.cups[t].slice(0, 3) : c));
    } else { // 0.2까지: 품평회가 하나뿐
      b.contests[0] = okC(o.contest);
      b.levels[0] = o.level || 0;
      if (Array.isArray(o.trophies)) b.cups[0] = o.trophies.slice(0, 3);
    }
    return b;
  }
}
export { VARIANT };
