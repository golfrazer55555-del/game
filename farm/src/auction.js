// 경매장: 마을 사람(NPC)들과 동물을 사고판다 (그래픽과 무관한 순수 로직)
// - 매일 아침 동물 몇 마리가 올라오고, 정해진 시각에 마감한다
// - 입찰한 돈은 맡겨 두고, 다른 사람이 더 부르면 돌려받는다
// - 의뢰: 원하는 겉모습(과 능력치)의 동물을 며칠 뒤 경매에 올려 준다
// - 출품: 내 동물을 최저가를 정해 올린다. 팔리면 수수료를 뗀다
import { SPECIES, NATIVE, TRAITS, phenotype, stars, randomName, animalValue, hiddenValue, carriers, productOf } from './genetics.js';
import { AUCTION, TIME, PRICES, COLLECTOR, BLOODLINE } from './config.js';
import { clamp, gauss, weighted, pick } from './util.js';

// 입찰자: like에 따라 동물을 보는 눈이 다르다
export const BIDDERS = [
  { name: '수집가 미르', like: 'rare' },
  { name: '바닷가 할아버지', like: 'rare' },
  { name: '목장주 보람', like: 'stats' },
  { name: '언덕 너머 영희', like: 'stats' },
  { name: '품평회꾼 하준', like: 'best' },
  { name: '상인 덕배', like: 'cheap' },
  { name: '부자 금동', like: 'rich' },
];
// 0.26 최고급 수집가 경매에만 오는 부자 수집가들 (수백만~수천만 코인을 부른다)
export const COLLECTORS = [
  { name: '대부호 로렌초', like: 'collector' },
  { name: '백작 부인 이사벨', like: 'collector' },
  { name: '왕실 수집가 하람', like: 'collector' },
];
const TIER_W = { 0: 55, 1: 30, 2: 11, 3: 3.5, 4: 0.5 };
const SPECIAL_W = { 2: 70, 3: 24, 4: 6 };

// 다음 호가 (지금 값에서 약 6%)
export const step = (p) => Math.max(1, Math.ceil(p * 0.06));
export function minBid(lot) { return lot.leader ? lot.price + step(lot.price) : lot.start; }

function colorsOf(species) { return SPECIES[species].loci.color; }

// 경매에서 보는 값: 동물 값 + (황금 이상이면) 비싼 생산물을 내놓는 값
export function lotValue(species, genes) {
  const ph = phenotype(species, genes);
  let v = animalValue(species, genes);
  if (ph.crare >= 2) v += Math.round((PRICES[productOf(species, ph.color)] || 0) * 4 * (0.5 + genes.yld));
  return v;
}

// 0.25: 경매에서 매기는 값 = 겉모습 값 + 숨은 유전자 값 (수수께끼 동물은 숨은 유전자를 모르니 빼고)
export function auctionValue(species, genes, mystery = false) {
  return lotValue(species, genes) + (mystery ? 0 : hiddenValue(species, genes));
}

// 희귀도 단계(0 흔함, 1 귀함, 2 희귀, 3 아주 희귀, 4 전설)에 맞는 유전자 만들기
export function makeGenes(species, tier, r, opts = {}) {
  const sp = SPECIES[species];
  const col = colorsOf(species);
  const keys = Object.keys(col);
  let color = opts.color, pattern = opts.pattern;
  if (!color) {
    if (tier >= 2) {
      // 그 희귀도의 돌연변이 색 가운데 하나 (흔히 생기는 것일수록 자주)
      const ms = keys.filter((k) => col[k].mutant && col[k].rare === tier);
      color = ms.length ? weighted(r, Object.fromEntries(ms.map((k) => [k, col[k].mut || 0.2]))) : 'G';
    }
    else {
      const want = tier === 1 && r() < 0.6 ? 1 : 0;
      const pool = keys.filter((k) => col[k].rare === want && !col[k].mutant);
      color = pick(r, pool.length ? pool : keys.filter((k) => !col[k].mutant));
    }
  }
  if (!pattern) pattern = tier === 1 && col[color].rare === 0 ? 'T' : weighted(r, { N: 6, S: 3, T: tier >= 2 ? 1 : 0.3 });
  // 겉모습이 color가 되도록 짝 유전자를 고른다 (우성이면 열성을 숨길 수 있다)
  const hideP = opts.mystery ? 0.3 : 0.12;
  const pair = (al, ex) => {
    const lower = Object.keys(al).filter((k) => al[k].dom <= al[ex].dom && k !== ex && (!al[k].special || opts.special));
    if (!lower.length || r() > 0.55) return [ex, ex];
    const rare = lower.filter((k) => al[k].rare > 0);
    const other = rare.length && r() < hideP ? weighted(r, Object.fromEntries(rare.map((k) => [k, al[k].mutant ? (al[k].mut || 0.1) : 4]))) : pick(r, lower);
    return r() < 0.5 ? [ex, other] : [other, ex];
  };
  const g = { color: pair(col, color), pattern: pair(sp.loci.pattern, pattern) };
  const base = 0.42 + tier * 0.05;
  for (const t in TRAITS) g[t] = round2(clamp(base + gauss(r) * 0.13, 0.08, 0.95));
  if (opts.trait && opts.stars) g[opts.trait] = Math.max(g[opts.trait], round2(Math.min(1, (opts.stars - 1) / 5 + 0.03 + r() * 0.12)));
  return g;
}
function round2(v) { return Math.round(v * 100) / 100; }

// 입찰자가 낼 수 있는 가장 큰 값
export function bidderMax(b, species, genes, mystery, r) {
  const ph = phenotype(species, genes);
  const v = auctionValue(species, genes, mystery);
  const score = stars(genes.size) + stars(genes.yld) + stars(genes.temper);
  const best = Math.max(genes.size, genes.yld, genes.temper);
  const hidRare = mystery ? 0 : carriers(species, genes).filter((c) => c.startsWith('color:') && colorsOf(species)[c.slice(6)].rare >= 2).length;
  let f;
  if (b.like === 'rare') f = 0.75 + ph.crare * 0.3 + hidRare * 0.25;
  else if (b.like === 'stats') f = 0.7 + (score / 15) * 0.7;
  else if (b.like === 'best') f = 0.7 + best * 0.6;
  else if (b.like === 'cheap') f = 0.7;
  else f = 0.95 + (r() < 0.2 ? 0.7 : 0);
  return Math.max(1, Math.round(v * f * (0.85 + r() * 0.4)));
}

// 의뢰비와 걸리는 날 수
export function requestQuote(spec) {
  const g = makeGenes(spec.species, 0, () => 0.5, { color: spec.color, pattern: spec.pattern, trait: spec.trait, stars: spec.stars });
  const v = animalValue(spec.species, g);
  const c = colorsOf(spec.species)[spec.color];
  const days = 1 + (c.rare >= 2 ? 1 : 0) + (c.rare >= 3 ? 1 : 0) + (spec.stars >= 4 ? 1 : 0);
  return { fee: Math.round(30 + v * 0.25), days, value: v };
}

export class Auction {
  constructor() {
    this.lots = [];
    this.requests = [];
    this.day = -1;
    this.nextId = 1;
    this.sold = 0;   // 낙찰받은 수
  }

  open() { return this.lots.filter((l) => l.state === 'open'); }
  mineOpen() { return this.lots.filter((l) => l.state === 'open' && l.src === 'mine'); }

  makeLot(src, species, genes, now, end, r, extra = {}) {
    const mystery = !!extra.mystery;
    const v = auctionValue(species, genes, mystery); // 0.25: 시작가에도 숨은 유전자 값
    const n = 3 + ((r() * 3) | 0);
    const names = BIDDERS.slice().sort(() => r() - 0.5).slice(0, n);
    // 0.26: 명가 혈통 동물은 수집가들이 더 쳐준다
    const mul = (src === 'req' ? 0.9 : 1) * (extra.animal && extra.animal.line ? BLOODLINE.AUCTION_MUL : 1);
    const bidders = names.map((b) => ({ name: b.name, max: Math.round(bidderMax(b, species, genes, mystery, r) * mul) }));
    const start = extra.start ?? Math.max(5, Math.round(v * (src === 'req' ? 0.55 : 0.45)));
    const lot = {
      id: this.nextId++, src, species, genes, name: extra.name || randomName(r), mystery, start, price: start, leader: null, mine: 0,
      end, bidders, bids: [], nextAct: now + 20 + r() * 60, state: 'open', iBid: false, ...extra,
    };
    lot.start = start; lot.price = start;
    this.lots.push(lot);
    return lot;
  }

  // 아침 장 열기: 지난 결과를 치우고 새 동물과 의뢰한 동물을 올린다
  lineup(day, now, r) {
    this.day = day;
    this.lots = this.lots.filter((l) => l.state === 'open');
    const morning = (day + 0.25) * TIME.DAY;
    const endAt = () => Math.max(now + 0.15 * TIME.DAY, morning + TIME.DAY * (AUCTION.END[0] + r() * (AUCTION.END[1] - AUCTION.END[0])));
    const special = day % AUCTION.SPECIAL_DAYS === AUCTION.SPECIAL_DAYS - 1;
    const species = NATIVE; // 0.26: 해외 동물은 무역상에게서만
    for (let i = 0; i < AUCTION.LOTS; i++) {
      const tier = +weighted(r, special ? SPECIAL_W : TIER_W);
      const mystery = r() < AUCTION.MYSTERY;
      const sp = pick(r, species);
      this.makeLot('npc', sp, makeGenes(sp, tier, r, { mystery }), now, endAt(), r, { mystery, special });
    }
    if (special) for (let i = 0; i < COLLECTOR.LOTS; i++) this.makeCollectorLot(i, now, endAt(), r);
    for (const q of this.requests) {
      if (q.done || q.day > day) continue;
      q.done = true;
      const g = makeGenes(q.species, 0, r, { color: q.color, pattern: q.pattern, trait: q.trait, stars: q.stars });
      this.makeLot('req', q.species, g, now, endAt(), r, { reqId: q.id });
    }
    this.requests = this.requests.filter((q) => !q.done);
    this.lots.sort((a, b) => a.end - b.end);
  }

  // 0.26 최고급 수집가 경매: 0 하트무늬가 보이는 동물 · 1 겉은 수수해도 전설급 돌연변이 색과 하트무늬를 숨긴 동물
  makeCollectorLot(kind, now, end, r) {
    const sp = pick(r, Object.keys(SPECIES));
    const col = colorsOf(sp);
    const normal = Object.keys(col).filter((k) => !col[k].mutant);
    let g;
    if (kind === 0) {
      g = makeGenes(sp, +weighted(r, { 0: 5, 1: 3, 2: 2 }), r, { pattern: 'H', special: true });
      g.pattern = ['H', 'H'];
    } else {
      g = makeGenes(sp, 1, r, { color: pick(r, normal), pattern: 'N' });
      const legend = Object.keys(col).filter((k) => col[k].mutant && col[k].rare >= 4);
      g.color = [g.color[0], pick(r, legend.length ? legend : ['G'])];
      g.pattern = [g.pattern[0], 'H'];
    }
    for (const t in TRAITS) g[t] = round2(clamp(g[t] + 0.15, 0.3, 0.98));
    const [lo, hi] = COLLECTOR.VALUE[kind];
    const v = Math.round(lo + (hi - lo) * (0.3 + r() * 0.4));
    const bidders = COLLECTORS.map((b) => ({ name: b.name, max: Math.round(v * (0.7 + r() * 0.55)) }));
    const start = Math.round((v * 0.3) / 10000) * 10000;
    const lot = {
      id: this.nextId++, src: 'npc', species: sp, genes: g, name: randomName(r), mystery: false, start, price: start, leader: null, mine: 0,
      end, bidders, bids: [], nextAct: now + 20 + r() * 60, state: 'open', iBid: false, special: true, collector: kind + 1,
    };
    this.lots.push(lot);
    return lot;
  }

  // 의뢰 맡기기 (의뢰비는 부르는 쪽에서 낸다)
  request(spec, day) {
    if (this.requests.length >= AUCTION.MAX_REQ) return { ok: false, msg: `의뢰는 한 번에 ${AUCTION.MAX_REQ}개까지 맡길 수 있어요.` };
    const c = SPECIES[spec.species] && colorsOf(spec.species)[spec.color];
    if (!c || c.rare >= 2 || SPECIES[spec.species].exotic || !SPECIES[spec.species].loci.pattern[spec.pattern] || SPECIES[spec.species].loci.pattern[spec.pattern].special) return { ok: false, msg: '그런 동물은 구해 줄 수 없어요.' };
    const q = requestQuote(spec);
    const req = { id: this.nextId++, species: spec.species, color: spec.color, pattern: spec.pattern, trait: spec.trait || null, stars: spec.stars || 0, fee: q.fee, day: day + q.days, done: false };
    this.requests.push(req);
    return { ok: true, req, fee: q.fee };
  }

  // 내 동물 올리기. animal: 저장용 동물 정보, seller: 올린 사람(같이하기에서 판 돈을 받는 사람)
  list(animal, min, now, r, seller) {
    if (this.mineOpen().length >= AUCTION.MAX_LIST) return { ok: false, msg: `한 번에 ${AUCTION.MAX_LIST}마리까지 올릴 수 있어요.` };
    const lot = this.makeLot('mine', animal.species, animal.genes, now, now + AUCTION.LIST_TIME * TIME.DAY, r, { name: animal.name, start: Math.max(1, Math.round(min)), animal, seller });
    return { ok: true, lot };
  }

  // 우리 목장 사람이 값 부르기. 돈은 맡겨 둔다 (cost만큼 내야 한다)
  // pid: 부른 사람 (같이하기에서는 여러 명). 다른 사람이 1등이었으면 prev로 돌려줄 돈을 알려 준다
  bid(lot, amount, now, coins, r, pid) {
    if (!lot || lot.state !== 'open' || now >= lot.end) return { ok: false, msg: '이미 끝난 경매예요.' };
    if (lot.src === 'mine') return { ok: false, msg: '우리 목장이 올린 동물에는 값을 부를 수 없어요.' };
    if (lot.leader === 'me' && (lot.pid || null) === (pid || null)) return { ok: false, msg: '지금 내가 가장 높은 값을 불렀어요.' };
    amount = Math.round(amount);
    if (amount < minBid(lot)) return { ok: false, msg: `${minBid(lot)}코인 이상 불러야 해요.` };
    if (coins < amount) return { ok: false, msg: '코인이 모자라요.' };
    const prev = lot.leader === 'me' ? { pid: lot.pid, refund: lot.mine } : null;
    lot.leader = 'me'; lot.pid = pid; lot.price = amount; lot.mine = amount; lot.iBid = true;
    if (pid) { lot.bidPids = lot.bidPids || []; if (!lot.bidPids.includes(pid)) lot.bidPids.push(pid); }
    lot.bids.push(pid ? ['me', amount, Math.round(now), pid] : ['me', amount, Math.round(now)]);
    if (lot.bids.length > 12) lot.bids.shift();
    if (lot.end - now < AUCTION.SNIPE) lot.end = now + AUCTION.SNIPE;
    lot.nextAct = now + 3 + r() * 5;
    return { ok: true, cost: amount, prev };
  }

  // 마을 사람 한 명이 값을 부른다. 부를 사람이 없으면 false
  npcAct(lot, t, r, events) {
    const need = minBid(lot);
    const cand = lot.bidders.filter((b) => b.max >= need && b.name !== lot.leader);
    if (!cand.length) { lot.nextAct = Infinity; return false; }
    const b = cand[weightedIdx(r, cand.map((c) => c.max - need + 1))];
    // 낼 수 있는 값까지 여유가 많을수록 크게 올려 부른다
    const amount = Math.min(b.max, need + Math.floor(r() * 0.4 * (b.max - need)));
    const wasMe = lot.leader === 'me';
    if (wasMe) { events.push({ type: 'outbid', lot, who: b.name, price: amount, refund: lot.mine, pid: lot.pid }); lot.mine = 0; }
    lot.leader = b.name; lot.price = amount;
    lot.bids.push([b.name, amount, Math.round(t)]);
    if (lot.bids.length > 12) lot.bids.shift();
    if (lot.end - t < AUCTION.SNIPE) lot.end = t + AUCTION.SNIPE;
    lot.nextAct = t + (wasMe ? 3 + r() * 6 : 10 + r() * 30);
    return true;
  }

  // 시간이 흐른 만큼 입찰을 진행하고, 마감한 경매를 정리한다. 일어난 일 목록을 돌려준다
  update(now, day, r) {
    const events = [];
    if (day !== this.day) { this.lineup(day, now, r); events.push({ type: 'lineup' }); }
    for (const lot of this.lots) {
      if (lot.state !== 'open') continue;
      let guard = 0;
      while (lot.nextAct <= Math.min(now, lot.end) && guard++ < 400) this.npcAct(lot, lot.nextAct, r, events);
      if (now < lot.end) continue;
      if (lot.src === 'mine') {
        if (lot.leader) { lot.state = 'sold'; events.push({ type: 'sold', lot, coins: Math.round(lot.price * (1 - (this.fee ?? AUCTION.FEE))) }); }
        else { lot.state = 'unsold'; events.push({ type: 'unsold', lot }); }
      } else if (lot.leader === 'me') { lot.state = 'won'; this.sold++; events.push({ type: 'won', lot }); }
      else { lot.state = lot.leader ? 'lost' : 'unsold'; if (lot.iBid) events.push({ type: 'lost', lot }); }
    }
    return events;
  }

  toJSON() { return { lots: this.lots, requests: this.requests, day: this.day, nextId: this.nextId, sold: this.sold }; }
  static from(o) {
    const a = new Auction();
    if (!o) return a;
    const okLot = (l) => l && SPECIES[l.species] && l.genes && Array.isArray(l.bidders);
    a.lots = (o.lots || []).filter(okLot).map((l) => ({ ...l, nextAct: l.nextAct ?? Infinity }));
    a.requests = (o.requests || []).filter((q) => SPECIES[q.species]);
    a.day = o.day ?? -1; a.nextId = o.nextId || 1; a.sold = o.sold || 0;
    return a;
  }
}

function weightedIdx(r, ws) {
  let t = 0;
  for (const w of ws) t += w;
  let x = r() * t;
  for (let i = 0; i < ws.length; i++) { x -= ws[i]; if (x <= 0) return i; }
  return ws.length - 1;
}
