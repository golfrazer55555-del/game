import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, cropInSeason, cropYield, SEED_OF } from '../src/world.js';
import { B } from '../src/blocks.js';
import { ITEMS, Inventory } from '../src/items.js';
import { CROP, PRICES, RECIPES, REMOVED_ITEMS, SHOP } from '../src/config.js';
import { SEASON_CROPS, SEASON_SEEDS, EVENTS, activeEvent, todayEpoch, GAME_DAY } from '../src/season.js';
import { fishTable, FISH, DISHES } from '../src/fishing.js';
import { Board, makeOrder } from '../src/board.js';
import { makeSky } from '../src/delivery.js';
import { MACHINE_SEEDS } from '../src/machines.js';
import { RPC, PROTO } from '../src/net/rpc.js';
import { newBids, routeOnIsle, standFor, VILLAGER_LOOK } from '../src/isle.js';
import { BIDDERS, COLLECTORS } from '../src/auction.js';

const rng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

test('0.21 감자·토마토·딸기·호박과 사료·케이크는 없고, 계절마다 작물 둘', () => {
  for (const id of ['potato', 'tomato', 'strawberry', 'pumpkin', 'seed_tomato', 'seed_strawberry', 'seed_pumpkin', 'feed', 'cake']) {
    assert.ok(!ITEMS[id], id);
    assert.ok(REMOVED_ITEMS[id] > 0, id);
    assert.ok(!SHOP.some((e) => e.id === id), id);
    assert.ok(!RECIPES.some((r) => r.out === id || r.need[id]), id);
  }
  for (const s of ['spring', 'summer', 'autumn', 'winter']) {
    const ks = Object.keys(SEASON_CROPS).filter((k) => SEASON_CROPS[k].season === s);
    assert.equal(ks.length, 2, s);
    assert.equal(SEASON_SEEDS[s].length, 2);
    for (const k of ks) {
      assert.ok(CROP[k].stage > 0 && PRICES[k] > 0 && ITEMS[k] && ITEMS[SEED_OF[k]].crop === k, k);
      assert.equal(ITEMS[SEED_OF[k]].season, s);
      assert.ok(MACHINE_SEEDS.includes(SEED_OF[k]));
      assert.ok(cropYield(k, () => 0.1).some(([id]) => id === k));
      // 0.24: 팔기만 하던 요리(완두콩밥·맛탕)를 없애 완두콩·고구마는 요리 재료가 아니다
      if (!['pea', 'sweetpotato'].includes(k)) assert.ok(DISHES.some((d) => d.need[k]), '요리 재료: ' + k);
    }
  }
});

test('0.21 계절 작물은 하늘 아래에선 그 계절에만, 지붕 아래에선 언제나 자란다', () => {
  assert.ok(cropInSeason('wheat', 'winter') && cropInSeason('spinach', 'winter') && !cropInSeason('pea', 'winter'));
  const w = new World();
  for (const [x, k] of [[0, 'pea'], [2, 'spinach'], [4, 'wheat'], [6, 'pea']]) { w.set(x, 20, 0, B.FARM_WET); w.plant(x, 21, 0, k); }
  w.set(6, 24, 0, B.STONE); // 온실 지붕
  w.season = 'winter'; w.cropMul = 0.6;
  for (let i = 0; i < 200; i++) w.tick(1, 1);
  const st = (x) => w.crop(x, 21, 0).stage;
  assert.equal(st(0), 0, '겨울 하늘 아래 완두콩은 멈춘다');
  assert.ok(st(2) >= 2, '시금치는 겨울에 자란다');
  assert.ok(st(4) >= 2, '밀은 언제나');
  assert.ok(st(6) >= 2, '지붕 아래 완두콩은 자란다');
});

test('0.21 계절 물고기', () => {
  const ids = (season) => fishTable({ season }).map(([f]) => f.id);
  for (const [s, id] of [['spring', 'fish_mandarin'], ['summer', 'fish_sweetfish'], ['autumn', 'fish_salmon'], ['winter', 'fish_smelt']]) {
    assert.ok(ids(s).includes(id), s);
    assert.ok(!ids(s === 'winter' ? 'spring' : 'winter').includes(id));
  }
  assert.equal(FISH.filter((f) => f.season && !f.ice).length, 8);
  assert.ok(fishTable({ season: 'summer', night: true }).some(([f]) => f.id === 'fish_eel'));
});

test('0.21 주문은 작물·생산물만, 기념일 주문과 대회는 사흘', () => {
  const info = { tamed: { sheep: 2 }, adults: { sheep: 2 }, colors: { sheep: ['W'] }, best: {}, dex: {}, season: 'summer' };
  const r = rng(5);
  for (let i = 0; i < 300; i++) {
    const o = makeOrder(info, r, i);
    assert.equal(o.type, 'item');
    const c = SEASON_CROPS[o.item];
    assert.ok(!c || c.season === 'summer', o.item);
  }
  for (let i = 0; i < 50; i++) { const o = makeSky(r, i, [64, 64], 'winter'); const c = SEASON_CROPS[o.item]; assert.ok(!c || c.season === 'winter', o.item); }
  for (const e of EVENTS) assert.ok(e.order && ITEMS[e.order[0]], e.id);
  // 크리스마스 아침 (실제 2026-12-25)
  const cal0 = Math.round(Date.UTC(2026, 11, 25) / 86400000);
  const ae = activeEvent(cal0, GAME_DAY * 0.5);
  assert.equal(ae.ev.id, 'christmas');
  assert.equal(activeEvent(cal0, GAME_DAY * 2.5).ago, 2);
  assert.equal(activeEvent(cal0, GAME_DAY * 3.5), null);
  const b = new Board();
  b.update(0, { ...info, event: ae.ev, eventKey: ae.key, eventDay: 0 }, r);
  const eo = b.orders.find((o) => o.kind === 'event');
  assert.ok(eo && eo.item === 'bread' && eo.reward > PRICES.bread * eo.n * 2 && eo.until === 2);
  assert.equal(b.orders.filter((o) => o.kind !== 'event').length, 3);
  assert.ok(b.evContest && b.evNew);
  // 아무 종이나 나갈 수 있고 한 번만
  const a = { id: 1, name: '음매', tamed: true, age: 1, species: 'cow', genes: { size: 0.99, yld: 0.99, temper: 0.99 }, ph: { crare: 4, pattern: 'T', label: '별빛 소' } };
  b.evContest.rivals = [{ name: 'x', score: 10 }, { name: 'y', score: 9 }, { name: 'z', score: 8 }];
  const res = b.enterEvent(a);
  assert.equal(res.place, 1); assert.equal(res.reward.coins, 1500); // 0.24
  assert.equal(b.enterEvent(a), null);
  // 같은 해에 다시 열리지 않고, 저장해도 남는다
  b.update(1, { ...info, event: ae.ev, eventKey: ae.key, eventDay: 0 }, r);
  assert.equal(b.orders.filter((o) => o.kind === 'event').length, 1);
  const b2 = Board.from(JSON.parse(JSON.stringify(b.toJSON())));
  assert.equal(b2.evContest.entered.place, 1); assert.deepEqual(b2.evDone, [ae.key]);
  b2.update(3, info, r);
  assert.equal(b2.orders.filter((o) => o.kind === 'event').length, 0, '사흘 뒤 없어진다');
  assert.equal(b2.evContest, null);
  // 예전 동물 주문은 불러올 때 빠진다
  const b3 = Board.from({ orders: [{ id: 1, type: 'animal', species: 'cow', n: 1, reward: 9 }, { id: 2, type: 'item', item: 'wheat', n: 3, reward: 9 }] });
  assert.deepEqual(b3.orders.map((o) => o.id), [2]);
  assert.ok(RPC.enterEvent && PROTO >= 16);
  void todayEpoch;
});

test('0.21 예전 저장: 없어진 물건은 값으로 돌려준다', () => {
  const inv = Inventory.from({ slots: [{ id: 'potato', n: 10 }, { id: 'cake', n: 2 }, { id: 'wheat', n: 5 }] });
  assert.equal(inv.refund, 10 * 5 + 2 * 30);
  assert.equal(inv.count('wheat'), 5);
  const w = new World();
  w.set(1, 20, 1, B.CHEST); w.set(3, 20, 1, B.TROUGH);
  const o = JSON.parse(JSON.stringify(w.serialize()));
  o.chests = [[w.idx(1, 20, 1), [{ id: 'pumpkin', n: 3 }]]];
  o.troughs = o.troughs.map(([k]) => [k, { feed: 20, wheat: 4 }]);
  const w2 = new World(); w2.load(o);
  assert.equal(w2.refund, 3 * 18 + 20 * 1);
  assert.deepEqual(w2.trough(3, 20, 1), { wheat: 4 });
});

test('0.21 경매장 섬 마을 사람: 값을 부르면 그 울타리 앞으로', () => {
  assert.deepEqual(Object.keys(VILLAGER_LOOK).sort(), [...BIDDERS, ...COLLECTORS].map((b) => b.name).sort());
  const seen = new Map();
  const lots = [{ id: 1, bids: [['상인 덕배', 10, 0]] }, { id: 2, bids: [] }];
  assert.deepEqual(newBids(lots, seen, 100), [], '처음 본 것은 외치지 않는다');
  lots[0].bids.push(['부자 금동', 20, 100]); lots[1].bids.push(['me', 30, 100, 'p1']); lots[1].bids.push(['수집가 미르', 40, 50]);
  assert.deepEqual(newBids(lots, seen, 100).map((b) => [b.name, b.price, b.i]), [['부자 금동', 20, 0]], '내 값과 오래된 것은 빼고');
  // 앞줄에서 뒷줄로는 틈을 지나 간다
  const path = routeOnIsle([-8.5, 2.5], standFor(5));
  assert.equal(path.length, 3);
  assert.equal(path[0][1], 2.5); assert.equal(path[2][1], -3.5);
  assert.deepEqual(routeOnIsle([0, 2.5], standFor(2)), [[3.5, 2.5]]);
});
