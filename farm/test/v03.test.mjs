// 0.3: 경매장, 품평회 등급, 시설, 새 섬, 목표 이어하기
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/world.js';
import { B, BLOCKS } from '../src/blocks.js';
import { generate, ISLANDS, setExtraIslands, raiseIsland, placeNear, islandAt } from '../src/terrain.js';
import { collides } from '../src/physics.js';
import { phenotype, SPECIES, animalValue } from '../src/genetics.js';
import { rng } from '../src/util.js';
import { Inventory, ITEMS } from '../src/items.js';
import { Auction, minBid, requestQuote, makeGenes, lotValue } from '../src/auction.js';
import { Board } from '../src/board.js';
import { Quests, QUESTS } from '../src/quests.js';
import { ISLAND_SHOP, TIME, AUCTION, CONTEST_TIERS, RECIPES, PRICES } from '../src/config.js';

const G = (o = {}) => ({ color: ['W', 'W'], pattern: ['N', 'N'], size: 0.5, yld: 0.5, temper: 0.5, ...o });

test('경매: 맡긴 돈은 밀리면 돌려받고, 마감 때 1등이면 낙찰', () => {
  const r = rng(11);
  const au = new Auction();
  const day = 3, morning = (day + 0.25) * TIME.DAY;
  let ev = au.update(morning, day, r);
  assert.equal(ev[0].type, 'lineup');
  assert.equal(au.open().length, AUCTION.LOTS);
  const lot = au.open()[0];
  // 최소 호가보다 적으면 안 된다, 돈이 모자라도 안 된다
  assert.equal(au.bid(lot, minBid(lot) - 1, morning, 1e6, r).ok, false);
  assert.equal(au.bid(lot, minBid(lot), morning, 0, r).ok, false);
  let coins = 100000;
  const first = au.bid(lot, minBid(lot), morning, coins, r);
  assert.ok(first.ok);
  coins -= first.cost;
  assert.equal(lot.leader, 'me');
  assert.equal(au.bid(lot, minBid(lot), morning, coins, r).ok, false, '이미 1등이면 또 부르지 않는다');
  // 마을 사람이 더 부르면 맡긴 돈이 돌아온다. 끝까지 따라 부르면 낙찰
  let won = false, refunds = 0;
  for (let t = morning; t < lot.end + 40 && !won; t += 1) {
    for (const e of au.update(t, day, r)) {
      if (e.type === 'outbid' && e.lot === lot) {
        coins += e.refund; refunds++;
        const res = au.bid(lot, minBid(lot), t, coins, r);
        if (res.ok) coins -= res.cost;
      }
      if (e.type === 'won' && e.lot === lot) won = true;
    }
  }
  assert.ok(won, '끝까지 따라 부르면 낙찰받는다');
  assert.ok(refunds > 0, '한 번은 밀렸다가 돌려받는다');
  assert.equal(coins, 100000 - lot.price, '낸 돈은 낙찰가와 같다');
  assert.equal(lot.state, 'won');
  assert.equal(au.sold, 1);
  // 마감 직전에 부르면 마감이 늘어난다
  const l2 = au.open()[0];
  if (l2) {
    const t = l2.end - 5;
    au.bid(l2, minBid(l2), t, 1e7, r);
    assert.ok(l2.end >= t + AUCTION.SNIPE - 1e-6);
  }
  // 다음 날 아침: 끝난 경매는 치우고 새로 연다
  ev = au.update((day + 1.25) * TIME.DAY, day + 1, r);
  assert.ok(ev.some((e) => e.type === 'lineup'));
  assert.ok(!au.lots.includes(lot));
});

test('경매: 출품한 동물은 팔리면 수수료를 떼고, 아무도 안 사면 돌아온다', () => {
  const r = rng(5);
  const au = new Auction();
  au.update(0.3 * TIME.DAY, 0, r);
  const now = 0.3 * TIME.DAY;
  const gold = { species: 'sheep', name: '몽글이', genes: G({ color: ['G', 'G'] }) };
  const res = au.list(gold, 10, now, r);
  assert.ok(res.ok);
  assert.equal(au.bid(res.lot, 9999, now, 1e6, r).ok, false, '내 동물에는 부를 수 없다');
  const cheap = au.list({ species: 'chicken', name: '삐약', genes: G() }, 99999, now, r);
  assert.ok(cheap.ok);
  assert.equal(au.list({ species: 'cow', name: '셋', genes: G() }, 1, now, r).ok, true);
  assert.equal(au.list({ species: 'cow', name: '넷', genes: G() }, 1, now, r).ok, false, `한 번에 ${AUCTION.MAX_LIST}마리까지`);
  const evs = [];
  for (let t = now; t < now + TIME.DAY * AUCTION.LIST_TIME + 60; t += 2) evs.push(...au.update(t, 0, r));
  const sold = evs.find((e) => e.type === 'sold' && e.lot === res.lot);
  assert.ok(sold, '황금 양은 팔린다');
  assert.equal(sold.coins, Math.round(res.lot.price * (1 - AUCTION.FEE)));
  assert.ok(res.lot.price > animalValue('sheep', gold.genes), '황금 동물은 출하 상자보다 비싸게 팔린다');
  const back = evs.find((e) => e.type === 'unsold' && e.lot === cheap.lot);
  assert.ok(back, '최저가가 너무 높으면 돌아온다');
  assert.equal(back.lot.animal.name, '삐약');
});

test('경매: 의뢰는 정한 날 아침에 올라오고, 황금 이상은 받지 않는다', () => {
  const r = rng(2);
  const au = new Auction();
  au.update(0.3 * TIME.DAY, 0, r);
  const spec = { species: 'cow', color: 'U', pattern: 'T', trait: 'size', stars: 4 };
  const q = requestQuote(spec);
  assert.ok(q.fee > 30 && q.days >= 2);
  const res = au.request(spec, 0);
  assert.ok(res.ok);
  assert.equal(au.request({ species: 'cow', color: 'G', pattern: 'N' }, 0).ok, false);
  assert.equal(au.request({ species: 'cow', color: 'W', pattern: 'N' }, 0).ok, true);
  assert.equal(au.request({ species: 'cow', color: 'W', pattern: 'N' }, 0).ok, false, `의뢰는 ${AUCTION.MAX_REQ}개까지`);
  for (let d = 1; d < res.req.day; d++) {
    au.update((d + 0.25) * TIME.DAY, d, r);
    assert.ok(!au.lots.some((l) => l.reqId === res.req.id), `${d}일에는 아직 없다`);
  }
  au.update((res.req.day + 0.25) * TIME.DAY, res.req.day, r);
  const lot = au.lots.find((l) => l.reqId === res.req.id);
  assert.ok(lot, '정한 날 올라온다');
  const ph = phenotype('cow', lot.genes);
  assert.equal(ph.color, 'U'); assert.equal(ph.pattern, 'T');
  assert.ok(lot.genes.size >= 0.6, '크기 ★4 이상');
  // 저장하고 불러와도 그대로
  const back = Auction.from(JSON.parse(JSON.stringify(au.toJSON())));
  assert.equal(back.lots.length, au.lots.length);
  assert.equal(back.lots.find((l) => l.reqId === res.req.id).price, lot.price);
  assert.ok(back.lots.every((l) => typeof l.nextAct === 'number'));
});

test('경매: 희귀도별 유전자와 값', () => {
  const r = rng(9);
  for (const sp of Object.keys(SPECIES)) {
    for (let tier = 0; tier <= 4; tier++) {
      const g = makeGenes(sp, tier, r);
      const ph = phenotype(sp, g);
      if (tier >= 2) assert.ok(ph.mutant && ph.crare === tier, `${sp} ${tier} ${ph.color}`);
      else assert.ok(ph.crare <= 1);
    }
  }
  // 황금 이상은 생산물 값까지 쳐 준다
  assert.ok(lotValue('pig', G({ color: ['G', 'G'], pattern: ['N', 'N'] })) > animalValue('pig', G({ color: ['G', 'G'] })) * 2);
  assert.equal(lotValue('pig', G({ color: ['P', 'P'] })), animalValue('pig', G({ color: ['P', 'P'] })));
});

test('품평회 등급: 아래 등급에서 1등을 해야 열리고, 예전 저장 파일도 읽는다', () => {
  const r = rng(4);
  const b = new Board();
  const info = { tamed: { cow: 2 }, adults: { cow: 2 }, colors: { cow: ['B'] }, best: { cow: { size: 3, yld: 2, temper: 2 } }, dex: {} };
  b.update(0, info, r);
  assert.equal(b.contests.length, CONTEST_TIERS.length);
  assert.ok(b.contests.every((c) => c && c.species === 'cow'));
  assert.ok(b.contests[2].rivals[0].score > b.contests[0].rivals[0].score, '전국 품평회 상대가 더 강하다');
  const champ = { id: 1, species: 'cow', tamed: true, age: 1, name: '황소', genes: G({ size: 1, yld: 1, temper: 1, color: ['G', 'G'], pattern: ['T', 'T'] }) };
  champ.ph = phenotype('cow', champ.genes);
  assert.equal(b.enter(champ, 1), null, '지역 품평회는 아직 잠겨 있다');
  const res0 = b.enter(champ, 0);
  assert.equal(res0.place, 1);
  assert.ok(b.unlocked(1));
  const res1 = b.enter(champ, 1);
  assert.equal(res1.place, 1);
  assert.equal(res1.reward.coins, CONTEST_TIERS[1].prize[0][0]);
  assert.equal(b.enter(champ, 1), null, '한 번만 나간다');
  const back = Board.from(JSON.parse(JSON.stringify(b.toJSON())));
  assert.deepEqual(back.cups, b.cups);
  assert.equal(back.contests[1].entered.place, 1);
  // 0.2 저장 파일 (품평회 하나)
  const old = Board.from({ orders: [], day: 5, contest: { period: 1, species: 'sheep', theme: 'size', rivals: [{ name: 'a', score: 50 }], entered: null }, level: 7, trophies: [2, 1, 0] });
  assert.equal(old.contest.species, 'sheep');
  assert.equal(old.levels[0], 7);
  assert.deepEqual(old.trophies, [2, 1, 0]);
  assert.ok(old.unlocked(1) && !old.unlocked(2));
  old.update(5, info, r);
  assert.equal(old.contests[0].species, 'sheep', '같은 기간이면 그대로');
  assert.ok(old.contests[1] && old.contests[2]);
});

test('목표: 예전 저장 파일은 새 목표부터 하고, 끝낸 목표는 건너뛴다', () => {
  const at = QUESTS.findIndex((q) => q.ev === 'facility');
  assert.ok(at > 0);
  // 0.2에서 '도감 30종'(예전 22번)을 하던 중
  let q = Quests.from({ idx: 22, prog: 12 });
  assert.equal(q.cur.ev, 'facility');
  // 0.2에서 모든 목표를 끝낸 경우 (예전 24개)
  q = Quests.from({ idx: 24, prog: 0 });
  assert.equal(q.cur.ev, 'facility');
  for (const ev of ['facility', 'build', 'auction_won', 'contest_win']) {
    const data = { build: 'auction', contest_win: 1 }[ev];
    assert.ok(q.event(ev, data), ev);
  }
  // 0.11: '섬 띄우기' 대신 '흙 16개 놓기'
  for (let i = 0; i < 15; i++) assert.ok(!q.event('place', 'dirt'));
  assert.ok(q.event('place', 'dirt'), '흙 16개');
  assert.equal(q.cur, null, '예전에 끝낸 도감·전설 목표는 다시 하지 않는다');
  // 새 저장 파일은 그대로
  q = Quests.from(JSON.parse(JSON.stringify(new Quests().toJSON())));
  assert.equal(q.idx, 0);
  q = Quests.from({ v: 2, idx: 23, prog: 0, skip: [] });
  assert.equal(q.idx, 23);
  // 동네 품평회 1등은 지역 품평회 목표를 채우지 않는다
  q = Quests.from({ v: 2, idx: QUESTS.findIndex((x) => x.ev === 'contest_win' && x.match) });
  assert.equal(q.event('contest_win', 0), null);
  assert.ok(q.event('contest_win', 1));
});

test('가방 늘리기: 칸이 늘고 저장해도 그대로', () => {
  const inv = new Inventory();
  assert.equal(inv.size, 27);
  inv.add('stone', 64 * 27);
  assert.equal(inv.add('stone', 1), 1, '가득 찼다');
  inv.grow(36);
  assert.equal(inv.size, 36);
  assert.equal(inv.add('stone', 1), 0);
  const back = Inventory.from(JSON.parse(JSON.stringify(inv.toJSON())), 36);
  assert.equal(back.size, 36);
  assert.equal(back.count('stone'), 64 * 27 + 1);
  // 예전 저장 파일은 기본 크기
  assert.equal(Inventory.from({ slots: [{ id: 'dirt', n: 3 }] }).size, 27);
});

test('시설: 스프링클러는 둘레 밭을 적시고, 급식기는 여물통을 채운다', () => {
  const w = new World();
  for (let x = 0; x < 12; x++) for (let z = 0; z < 12; z++) w.set(x, 10, z, B.FARM);
  w.set(5, 11, 5, B.SPRINKLER);
  assert.equal(w.sprinklers.size, 1);
  w.tick(0.5, 100);
  assert.equal(w.get(5, 10, 5), B.FARM_WET, '바로 아래');
  assert.equal(w.get(7, 10, 7), B.FARM_WET, '두 칸 떨어진 모서리');
  assert.equal(w.get(8, 10, 5), B.FARM, '세 칸은 닿지 않는다');
  // 급식기: 먹이(간식은 빼고)를 여물통에 옮긴다
  w.set(20, 11, 20, B.FEEDER);
  w.set(24, 11, 20, B.TROUGH);
  w.set(40, 11, 40, B.TROUGH); // 너무 멀다
  const inv = w.chest(20, 11, 20);
  assert.ok(inv instanceof Inventory);
  inv.add('wheat', 40); inv.add('clover4', 2); inv.add('carrot', 10);
  w.feed();
  const t = w.trough(24, 11, 20);
  assert.ok(t.wheat > 0 && t.carrot > 0);
  assert.ok(!t.clover4, '네잎클로버(간식)는 넣지 않는다');
  assert.deepEqual(w.trough(40, 11, 40), {});
  // 저장하면 급식기 안의 물건과 위치도 남는다
  const w2 = new World();
  w2.load(JSON.parse(JSON.stringify(w.serialize())));
  assert.equal(w2.feeders.size, 1); assert.equal(w2.sprinklers.size, 1);
  assert.equal(w2.chest(20, 11, 20).count('clover4'), 2);
  // 블록을 치우면 목록에서도 빠진다
  w.set(5, 11, 5, B.AIR);
  assert.equal(w.sprinklers.size, 0);
  w.set(30, 11, 30, B.NURSERY);
  assert.deepEqual(w.nearest(w.nurseries, 33.5, 11, 30.5, 8), [30, 11, 30]);
  assert.equal(w.nearest(w.nurseries, 45, 11, 30, 8), null);
});

test('문: 닫히면 막히고, 열리면 지나간다. 반 블록은 반 칸 높이', () => {
  const w = new World();
  for (let x = 0; x < 6; x++) for (let z = 0; z < 6; z++) w.set(x, 9, z, B.STONE);
  w.set(2, 10, 2, B.DOOR); w.set(2, 11, 2, B.DOOR);
  assert.ok(collides(w, 2.5, 10, 2.5, 0.3, 1.8));
  w.set(2, 10, 2, B.DOOR_OPEN); w.set(2, 11, 2, B.DOOR_OPEN);
  assert.ok(!collides(w, 2.5, 10, 2.5, 0.3, 1.8));
  w.set(4, 10, 4, B.SLAB_STONE);
  assert.ok(!collides(w, 4.5, 10.5, 4.5, 0.3, 1.8), '반 블록 위에 설 수 있다');
  assert.ok(collides(w, 4.5, 10.4, 4.5, 0.3, 1.8));
  // 새 블록은 모두 아이템과 짝이 맞는다
  for (const b of BLOCKS) if (b && b.drop) assert.ok(ITEMS[b.drop], b.name);
  for (const it of Object.values(ITEMS)) if (it.kind === 'block') assert.ok(BLOCKS[it.block], it.name);
  for (const r of RECIPES) { assert.ok(ITEMS[r.out], r.out); for (const k in r.need) assert.ok(k === 'wool' || k === 'fish' || ITEMS[k], k); }
  // 방앗간 조리법으로 코인을 불릴 수 없다 (조리대 요리는 값을 더하지만, 상점에서 사지 못하는 재료가 꼭 들어간다: 0.7 시험)
  for (const r of RECIPES.filter((x) => x.req === 'mill')) {
    const cost = Object.entries(r.need).reduce((s, [k, n]) => s + PRICES[k] * n, 0);
    assert.ok(PRICES[r.out] * r.n <= cost, r.out);
  }
});

test('구름 정류장: 새 섬 자리는 서로, 그리고 원래 섬과 겹치지 않는다', () => {
  const base = ISLANDS.filter((i) => !i.extra);
  const slots = ISLAND_SHOP.SLOTS.map(([cx, cz]) => ({ cx, cz, r: ISLAND_SHOP.R }));
  for (const [i, a] of slots.entries()) {
    assert.ok(a.cx - a.r * 1.4 >= 0 && a.cx + a.r * 1.4 < 128 && a.cz - a.r * 1.4 >= 0 && a.cz + a.r * 1.4 < 128, `${i}번 자리는 세계 안`);
    for (const b of [...base, ...slots.slice(i + 1)]) {
      assert.ok(Math.hypot(a.cx - b.cx, a.cz - b.cz) > (a.r + b.r) * 1.25, `${i}번 자리와 (${b.cx},${b.cz})`);
    }
  }
  assert.equal(ISLAND_SHOP.PRICES.length, ISLAND_SHOP.SLOTS.length);
  // 띄우기: 지은 블록은 그대로, 섬 목록과 나침반 정보가 생긴다
  const w = new World();
  generate(w, 20261204);
  const [cx, cz] = ISLAND_SHOP.SLOTS[0];
  w.set(cx, 29, cz, B.PLANKS); // 그 자리에 놓아 둔 다리
  const list = [{ id: 'isle0', kind: 'lake', cx, cz, top: 29 }, { id: 'isle1', kind: 'flower', cx: ISLAND_SHOP.SLOTS[1][0], cz: ISLAND_SHOP.SLOTS[1][1], top: 30 }];
  setExtraIslands(list);
  for (const e of list) raiseIsland(w, e);
  assert.equal(w.get(cx, 29, cz), B.PLANKS);
  assert.equal(islandAt(cx, cz).id, 'isle0');
  assert.equal(islandAt(cx, cz).name, '호수섬');
  let water = 0;
  for (let x = cx - 6; x <= cx + 6; x++) for (let z = cz - 6; z <= cz + 6; z++) if (w.get(x, w.topY(x, z), z) === B.SAND && w.get(x, w.topY(x, z) + 1, z) === B.WATER) water++;
  assert.ok(water > 5, '호수섬에는 호수가 있다');
  let flowers = 0;
  const [fx, fz] = ISLAND_SHOP.SLOTS[1];
  for (let x = fx - 8; x <= fx + 8; x++) for (let z = fz - 8; z <= fz + 8; z++) if (w.get(x, w.topY(x, z) + 1, z) === B.FLOWER) flowers++;
  assert.ok(flowers > 15, '꽃섬에는 꽃이 많다');
  setExtraIslands([]);
  assert.ok(!ISLANDS.some((i) => i.extra), '목록을 비우면 사라진다');
});

test('마을 건물은 출하 상자 둘레에 하나씩, 서 있는 자리는 피해서', () => {
  const w = new World();
  generate(w, 20261204);
  const p1 = placeNear(w, B.AUCTION);
  assert.ok(p1);
  assert.equal(w.get(...p1), B.AUCTION);
  assert.equal(placeNear(w, B.AUCTION), null, '이미 있으면 놓지 않는다');
  const p2 = placeNear(w, B.STATION, [[p1[0] + 3.5, p1[1], p1[2] + 0.5]]);
  assert.ok(p2 && (p2[0] !== p1[0] || p2[2] !== p1[2]));
  const p3 = placeNear(w, B.MILL);
  assert.ok(p3);
  assert.equal(BLOCKS[B.MILL].drop, 'mill_house', '0.14: 캐서 옮길 수 있다');
});
