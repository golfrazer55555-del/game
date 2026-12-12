// 0.26 해외 무역상: 이레마다 이틀 배를 타고 와서, 이 섬에는 없는 동물(알파카·염소·거위·공작)을 판다.
// 값이 아주 비싼 대신, 새 동물마다 새 품종 도감·돌연변이 색·생산물이 생긴다 (교배할 거리가 늘어난다).
// 순수 로직이라 테스트에서 바로 불러 쓴다. 동물을 실제로 만드는 일은 game.js가 한다.
import { SPECIES, EXOTIC, wild, randomName } from './genetics.js';

// 보통 색은 고르게, 귀한 색(rare 1)은 가끔
const poolOf = (sp, carrier, base) => {
  const al = SPECIES[sp].loci.color;
  const color = Object.fromEntries(Object.keys(al).filter((k) => !al[k].mutant).map((k) => [k, al[k].rare ? 0.25 : 1]));
  return { color, pattern: { N: 5, S: 3, T: 0.6 }, carrier, base };
};

export const TRADER = {
  EVERY: 7,     // 이레마다
  STAY: 2,      // 이틀 머문다
  FROM: 3,      // 그 주의 넷째 날 아침에 온다 (boardDay % 7 === 3, 4)
  PRICE: { alpaca: 3000000, goat: 5000000, goose: 8000000, peacock: 20000000 },
  NAME: '해외 무역상 마르코',
};

// 이 날 무역상이 와 있나. 와 있으면 이번 방문 번호, 아니면 -1
export function traderVisit(day) {
  if (day < 0) return -1;
  const k = day % TRADER.EVERY;
  return k >= TRADER.FROM && k < TRADER.FROM + TRADER.STAY ? Math.floor(day / TRADER.EVERY) : -1;
}
// 다음에 오는 날까지 며칠 (와 있으면 0)
export function traderNext(day) {
  for (let d = 0; d <= TRADER.EVERY; d++) if (traderVisit(day + d) >= 0) return d;
  return TRADER.EVERY;
}
// 이번 방문에 남은 날 (오늘 포함)
export function traderLeft(day) {
  let n = 0;
  while (traderVisit(day + n) >= 0 && n < TRADER.STAY + 1) n++;
  return n;
}

// 데려오는 동물: 종마다 한 쌍 (짝지어 새끼를 볼 수 있게). 숨은 귀한 유전자가 섞여 있을 수 있다.
// lighthouse: 마을에 등대가 있으면 배가 길을 잘 찾아 '귀한 색' 동물을 한 마리 더 데려온다
export function traderStock(visit, r, lighthouse = false) {
  const out = [];
  let id = visit * 100 + 1;
  for (const sp of EXOTIC) {
    for (let i = 0; i < 2; i++) {
      const g = wild(sp, r, poolOf(sp, 0.35, 0.45));
      out.push({ id: id++, species: sp, genes: g, name: randomName(r), price: TRADER.PRICE[sp], sold: false });
    }
  }
  if (lighthouse) {
    const sp = EXOTIC[(r() * EXOTIC.length) | 0];
    const g = wild(sp, r, poolOf(sp, 0.6, 0.5));
    const rareC = { alpaca: 'C', goat: 'Y', goose: 'S', peacock: r() < 0.5 ? 'W' : 'V' }[sp];
    g.color = [rareC, rareC];
    out.push({ id: id++, species: sp, genes: g, name: randomName(r), price: Math.round(TRADER.PRICE[sp] * 1.5), sold: false, rare: true });
  }
  return out;
}

export class Trader {
  constructor() { this.visit = -1; this.stock = []; }
  static from(o) { const t = new Trader(); if (o) { t.visit = o.visit ?? -1; t.stock = Array.isArray(o.stock) ? o.stock : []; } return t; }
  toJSON() { return { visit: this.visit, stock: this.stock }; }
  // 날이 바뀌면 부른다. 새로 왔으면 true
  update(day, r, lighthouse) {
    const v = traderVisit(day);
    if (v < 0) { if (this.stock.length) this.stock = []; return false; }
    if (v === this.visit) return false;
    this.visit = v;
    this.stock = traderStock(v, r, lighthouse);
    return true;
  }
  here(day) { return traderVisit(day) >= 0 && this.visit === traderVisit(day); }
  // 사기 (돈 확인은 부르는 쪽에서). 성공하면 그 동물 정보
  take(id) {
    const s = this.stock.find((x) => x.id === id);
    if (!s || s.sold) return null;
    s.sold = true;
    return s;
  }
}
