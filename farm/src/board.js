// 게시판: 마을 사람들의 주문과 품평회 (그래픽과 무관한 순수 로직)
import { SPECIES, TRAITS, PRODUCE, productOf, allPhenotypes, stars, VARIANT } from './genetics.js';
import { PRICES, ANIMAL, BOARD, CONTEST_TIERS, MEDAL } from './config.js';
import { ITEMS } from './items.js';
import { pick, clamp } from './util.js';
import { SEASON_CROPS, SEASONS, EVENT_DAYS } from './season.js';
import { makeSky, skyOk, SKY } from './delivery.js';
import { fashionRound, makeFashion, fashionScore, fashionReward, THEMES as FASHION_THEMES } from './fashion.js';

const CROPS = ['wheat', 'carrot', 'clover', 'bread', 'apple'];
// 0.21: 그 계절 작물과 요리 재료도 주문한다 (철 지난 작물은 주문하지 않는다)
const cropsFor = (season) => [...CROPS, ...Object.keys(SEASON_CROPS).filter((k) => SEASON_CROPS[k].season === season)];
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
  // 0.21: 동물을 보내는 주문은 없앴다 (작물·생산물만)
  const kinds = { crop: 5 };
  if (species.length) kinds.product = 3;
  const kind = weightedPick(r, kinds);
  const o = { id, kind };
  if (kind === 'crop') {
    const item = pick(r, cropsFor(info.season));
    o.type = 'item'; o.item = item;
    o.n = clamp(Math.round((30 + r() * 50) / PRICES[item]), 3, 24);
    o.reward = Math.round(PRICES[item] * o.n * 1.7 + 8);
    o.who = item === 'bread' || item === 'wheat' ? '빵집 할머니' : SEASON_CROPS[item] ? `${SEASONS[SEASON_CROPS[item].season].icon} 제철 채소 가게` : '시장 상인';
    return o;
  }
  const sp = pick(r, species);
  const spec = SPECIES[sp];
  if (kind === 'product') {
    const colors = (info.colors || {})[sp] || [];
    const rareCols = colors.filter((c) => spec.loci.color[c].rare >= 2 || ((sp === 'sheep' || sp === 'alpaca') && spec.loci.color[c].rare >= 1));
    let color = pick(r, colors.filter((c) => spec.loci.color[c].rare < 2)) || colors[0];
    if (rareCols.length && r() < 0.3) color = pick(r, rareCols);
    const item = productOf(sp, color);
    const price = PRICES[item] || 5;
    o.type = 'item'; o.item = item;
    o.n = clamp(Math.round((40 + r() * 80) / price), 1, 30);
    o.reward = Math.round(price * o.n * 1.7 + 10);
    o.who = { wool: '털실 가게', milk: '치즈 공방', egg: '빵집 할머니', duck_egg: '요리사 민지', truffle: '요리사 민지', clover4: '행운 수집가', fleece: '털실 가게', goat_milk: '치즈 공방', goose_egg: '빵집 할머니', peacock_feather: '모자 장인' }[PRODUCE[sp].item];
    return o;
  }
  return o;
}

// 0.21: 기념일 주문 (그날부터 EVENT_DAYS일 동안, 보상이 크다)
export function makeEventOrder(ev, key, day, id) {
  const [item, n, who] = ev.order;
  return { id, kind: 'event', type: 'item', item, n, who: `${ev.icon} ${who}`, ev: key, until: day + EVENT_DAYS - 1,
    reward: Math.round((PRICES[item] || 5) * n * 3 + 200), extra: { clover4: 2 } };
}
// 0.21: 기념일 대회 — 아무 종이나 한 마리, 참가비 없음
export const EVENT_PRIZE = [[1500, 3], [700, 1], [300, 0]]; // 0.24: 줄였다 (1등은 행사 트로피가 큰 상)
export const EVENT_LOG_MAX = 40; // 0.22: 남겨 두는 기념 대회 기록 수
export function makeEventContest(ev, key, day, r) {
  const theme = pick(r, Object.keys(THEMES));
  const names = [...RIVALS];
  const rivals = [];
  for (let i = 0; i < 3; i++) {
    const name = names.splice((r() * names.length) | 0, 1)[0];
    rivals.push({ name, score: clamp(Math.round(78 - i * 10 + (r() - 0.5) * 10), 20, 95) });
  }
  rivals.sort((a, b) => b.score - a.score);
  return { key, ev: ev.id, name: ev.n, icon: ev.icon, theme, rivals, entered: null, until: day + EVENT_DAYS - 1 };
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
    return Math.min(100, Math.round(25 + a.ph.crare * 12 + ({ S: 5, T: 10, H: 18 }[a.ph.pattern] || 0) + st * 2.2));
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

// 0.24: 품평회 상에 명예 메달을 더한다
export function contestReward(place, level, tier = 0) {
  const rw = contestPrize(place, level, tier);
  const md = (MEDAL.contest[tier] || [])[place - 1];
  if (md) rw.items.medal = md;
  return rw;
}
function contestPrize(place, level, tier) {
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
    this.evContest = null;     // 기념일 대회 (0.21)
    this.evWins = [];          // 0.22: 기념 대회 기록 (새것부터)
    this.evDone = [];          // 열었던 기념일 ('id-해')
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
      this.orders = this.orders.filter((o) => !o.done && !(o.until < day));
      const plain = () => this.orders.filter((o) => o.kind !== 'event').length;
      while (plain() < BOARD.ORDERS) this.orders.push(makeOrder(info, r, this.nextId++));
      this.sky = this.sky.filter((o) => !o.done);
      while (this.sky.length < SKY.N) this.sky.push(makeSky(r, this.nextId++, undefined, info.season));
      if (this.evContest && this.evContest.until < day) this.evContest = null;
      changed = true;
    }
    // 기념일: 그날 아침부터 사흘 동안 특별 주문과 대회 (한 해에 한 번)
    const ev = info.event;
    if (ev && ev.order && !this.evDone.includes(info.eventKey)) {
      const d0 = info.eventDay ?? day;
      this.evDone.push(info.eventKey);
      if (this.evDone.length > 20) this.evDone.shift();
      this.orders.unshift(makeEventOrder(ev, info.eventKey, d0, this.nextId++));
      this.evContest = makeEventContest(ev, info.eventKey, d0, r);
      this.evNew = ev;
      changed = true;
    }
    if (!this.sky.length) { while (this.sky.length < SKY.N) this.sky.push(makeSky(r, this.nextId++, undefined, info.season)); changed = true; } // 예전 저장 파일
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
  // 기념일 대회 나가기 (0.21): 아무 종이나, 참가비 없음
  enterEvent(a) {
    const c = this.evContest;
    if (!c || c.entered || !a || !a.tamed || a.age < 1) return null;
    const score = contestScore(c.theme, a);
    const place = 1 + c.rivals.filter((v) => v.score > score).length;
    const p = EVENT_PRIZE[place - 1];
    const reward = p ? { coins: p[0], items: p[1] ? { clover4: p[1] } : {} } : { coins: 100, items: {} };
    c.entered = { id: a.id, name: a.name, label: a.ph.label, score, place, species: a.species };
    // 0.22: 기념 대회 기록 (1등이면 기념 트로피)
    if (MEDAL.event[place - 1]) reward.items.medal = MEDAL.event[place - 1];
    if (place === 1) reward.items[ITEMS['trophy_' + c.ev] ? 'trophy_' + c.ev : 'event_trophy'] = 1; // 0.23: 행사마다 다른 모양
    this.evWins.unshift({ key: c.key, ev: c.ev, name: c.name, icon: c.icon, theme: c.theme, place, animal: a.name, label: a.ph.label, species: a.species, score });
    if (this.evWins.length > EVENT_LOG_MAX) this.evWins.length = EVENT_LOG_MAX;
    return { score, place, reward };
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
  toJSON() { return { orders: this.orders, nextId: this.nextId, day: this.day, contests: this.contests, levels: this.levels, cups: this.cups, done: this.done, fashion: this.fashion, fashionLevel: this.fashionLevel, fashionWins: this.fashionWins, sky: this.sky, skyDone: this.skyDone, evContest: this.evContest, evDone: this.evDone, evWins: this.evWins }; }
  static from(o) {
    const b = new Board();
    if (!o) return b;
    const okItem = (id) => !!ITEMS[id];
    const okC = (c) => (c && SPECIES[c.species] && Array.isArray(c.rivals) ? c : null);
    b.orders = (o.orders || []).filter((x) => x.type === 'item' && okItem(x.item)); // 0.21: 동물 주문은 없앴다
    b.evContest = o.evContest && Array.isArray(o.evContest.rivals) && THEMES[o.evContest.theme] ? o.evContest : null;
    b.evDone = Array.isArray(o.evDone) ? o.evDone.filter((k) => typeof k === 'string') : [];
    b.evWins = Array.isArray(o.evWins) ? o.evWins.filter((w) => w && typeof w.key === 'string' && Number.isInteger(w.place)).slice(0, EVENT_LOG_MAX) : [];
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
