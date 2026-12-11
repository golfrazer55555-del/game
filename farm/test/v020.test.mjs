import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dateOf, dateText, todayEpoch, calStartFor, seasonOfMonth, SEASONS, EVENTS, SEASON_ITEMS, ALL_SEASON_ITEMS, nextEvents, daysToNextSeason, gameDur, GAME_DAY } from '../src/season.js';
import { TIME, VILLAGE, RECIPES, PRICES } from '../src/config.js';
import { ITEMS } from '../src/items.js';
import { WEAR } from '../src/wear.js';
import { B, BLOCKS } from '../src/blocks.js';
import { World } from '../src/world.js';
import { CROP } from '../src/config.js';
import { ALL_SHOP, PROTO } from '../src/net/rpc.js';
import { decorModel, facingToward } from '../src/decor.js';
import { zfights, describe } from './zfight.mjs';
import { buildIsle, isleLayout, isleLots, ISLE } from '../src/isle.js';
import { VEHICLE as VEHICLES } from '../src/vehicles.js';
import { buffTime } from '../src/fishing.js';

const ep = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / 86400000);

test('0.20 달력: 게임 하루 = 달력 하루, 실제 달 길이·요일·윤년', () => {
  assert.equal(TIME.DAY, GAME_DAY);
  const cal0 = ep(2026, 12, 11);
  const d = dateOf(cal0, 0.3 * TIME.DAY);
  assert.deepEqual([d.y, d.m, d.d, d.w, d.season], [2026, 12, 11, 5, 'winter']);
  assert.equal(dateText(d), '12월 11일 (금)');
  const n = dateOf(cal0, 21 * TIME.DAY);
  assert.deepEqual([n.y, n.m, n.d], [2027, 1, 1]);
  assert.equal(n.event.id, 'newyear');
  // 2028년은 윤년: 2월 29일이 있다
  const l = dateOf(ep(2028, 2, 28), TIME.DAY + 1);
  assert.deepEqual([l.m, l.d], [2, 29]);
  // 예전 저장: 지금 게임 날이 실제 오늘
  const now = Date.UTC(2026, 11, 11, 12);
  const c = calStartFor(57.4 * TIME.DAY, now);
  assert.equal(dateOf(c, 57.4 * TIME.DAY).ep, todayEpoch(now));
});

test('0.20 계절: 실제처럼 3~5월 봄 … 12~2월 겨울, 겨울엔 하늘 뚫린 밭이 느리다', () => {
  assert.deepEqual([1, 2, 3, 5, 6, 8, 9, 11, 12].map(seasonOfMonth), ['winter', 'winter', 'spring', 'spring', 'summer', 'summer', 'autumn', 'autumn', 'winter']);
  assert.ok(SEASONS.winter.crop < 1 && SEASONS.autumn.crop > 1);
  assert.equal(daysToNextSeason(ep(2026, 12, 11), 0), 80); // 3월 1일까지
  const w = new World();
  for (const x of [10, 12]) { w.set(x, 20, 10, B.FARM_WET); w.set(x, 21, 10, B.CROP); w.crops.set(w.idx(x, 21, 10), { kind: 'wheat', stage: 0, t: 0 }); }
  w.set(12, 25, 10, B.GLASS); // 온실 지붕
  w.cropMul = SEASONS.winter.crop;
  w.tick(10, 0);
  const open = w.crops.get(w.idx(10, 21, 10)), roof = w.crops.get(w.idx(12, 21, 10));
  assert.ok(Math.abs(open.t - 10 * SEASONS.winter.crop) < 1e-6 && Math.abs(roof.t - 10) < 1e-6, JSON.stringify([open, roof]));
  void CROP;
});

test('0.20 행사: 해마다 같은 날, 선물은 있는 물건', () => {
  for (const e of EVENTS) {
    for (const k of Object.keys(e.gift.items || {})) assert.ok(ITEMS[k], `${e.id}: ${k}`);
    assert.ok(e.m >= 1 && e.m <= 12 && e.d >= 1 && e.d <= 31);
  }
  const nx = nextEvents(ep(2026, 12, 11), 0, 2);
  assert.deepEqual(nx.map((e) => [e.id, e.inDays]), [['christmas', 14], ['newyear', 21]]);
});

test('0.20 계절 한정 물건: 그 계절 상점에만, 장식 모형은 깜빡이지 않는다', () => {
  for (const s of Object.keys(SEASONS)) for (const e of SEASON_ITEMS[s]) {
    assert.equal(ITEMS[e.id].season, s, e.id);
    assert.ok(ALL_SHOP.includes(e), e.id + ' 같이하기로 살 수 있게');
  }
  assert.ok(ALL_SEASON_ITEMS.length >= 8);
  for (const id of ['witch_hat', 'santa_hat']) assert.ok(WEAR[id] && WEAR[id].season && PRICES[id] > 0);
  for (const kind of ['shop', 'board', 'podium', 'gate', 'cherry', 'maple', 'parasol', 'jack', 'snowman', 'xmas']) {
    for (const r of [0, 1, 2, 3]) {
      const m = decorModel(kind, r);
      assert.ok(m, kind);
      if (m.anim) m.anim(1.3, 0.016, [m.root.position.x, 0, m.root.position.z]);
      assert.deepEqual(describe(zfights(m.root)), [], `${kind} ${r}`);
    }
  }
  for (const id of ['cherry_tree', 'parasol', 'pumpkin_lantern', 'maple_tree', 'snowman', 'xmas_tree']) assert.ok(BLOCKS[ITEMS[id].block].decor, id);
});

test('0.20 상점·게시판은 모양 블록, 방앗간은 없어지고 (0.21) 사료·케이크도 없다', () => {
  assert.equal(BLOCKS[B.SHIPBOX].decor, 'shop');
  assert.equal(BLOCKS[B.SHIPBOX].name, '상점');
  assert.equal(ITEMS.shipbox.name, '상점');
  assert.equal(BLOCKS[B.BOARD].decor, 'board');
  assert.ok(!VILLAGE.some((v) => v.id === 'mill'));
  for (const id of ['feed', 'cake']) assert.ok(!RECIPES.find((r) => r.out === id) && !ITEMS[id], id);
  assert.equal(facingToward('shop', 0), 2); // 북쪽(-z)을 보는 사람을 마주 본다
  assert.ok(PROTO >= 15);
});

test('0.20 경매장 섬: 울타리 8칸, 경매대·구름 문, 다시 지으면 그대로', () => {
  const w = new World();
  const L = buildIsle(w, null);
  assert.equal(w.get(...L.podium), B.AUCTION_DESK);
  assert.equal(w.facingAt(...L.podium), 2);
  assert.equal(w.get(...L.gate), B.CLOUD_GATE);
  assert.equal(L.pens.length, ISLE.PENS);
  for (const [px, pz] of L.pens) {
    assert.equal(w.get(px + 2, L.y, pz), B.FENCE);
    assert.equal(w.get(px, L.y, pz), B.AIR);
    assert.equal(w.get(px, ISLE.top, pz), B.GRASS);
  }
  assert.ok(w.get(Math.floor(L.arrive[0]), ISLE.top, Math.floor(L.arrive[2])) !== B.AIR, '도착 자리에 땅');
  assert.equal(buildIsle(w, L), L);
  assert.deepEqual(isleLayout().podium, L.podium);
  // 남의 블록이 있으면 비켜 짓는다
  const w2 = new World();
  w2.set(ISLE.cx, ISLE.top, ISLE.cz, B.STONE);
  const L2 = buildIsle(w2, null);
  assert.notEqual(L2.c[0], ISLE.cx);
  // 열린 경매만, 마감 순, 8마리까지
  const lots = Array.from({ length: 12 }, (_, i) => ({ id: i, state: i === 3 ? 'won' : 'open', end: 100 - i }));
  const shown = isleLots({ lots });
  assert.equal(shown.length, 8);
  assert.ok(!shown.some((l) => l.id === 3));
  assert.equal(shown[0].id, 11);
});

test('0.20 농기계 시야가 넓다, 남은 시간은 게임 시간으로', () => {
  assert.ok(VEHICLES.tiller.cam >= 8 && VEHICLES.combine.cam >= 12 && VEHICLES.skyfarmer.cam >= 12);
  assert.equal(gameDur(600), '1일');
  assert.equal(gameDur(25), '1시간');
  assert.equal(gameDur(240), '9시간 30분');
  assert.equal(buffTime(600), '1일');
});
