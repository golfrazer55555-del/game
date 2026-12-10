// 0.14.1: 기본 물건 설명 · '전부 팔기'는 팔려고 모은 것만
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, sellAllOk } from '../src/items.js';
import { PRICES } from '../src/config.js';

test('팔 수 있거나 놓을 수 있는 물건은 모두 설명이 있다', () => {
  const none = Object.entries(ITEMS).filter(([, it]) => !it.desc).map(([id]) => id);
  assert.deepEqual(none, []);
});

test('전부 팔기: 생산물·물고기·요리만, 먹이·씨앗·네잎클로버·옷은 빼고', () => {
  for (const id of ['egg', 'milk', 'wool_w', 'truffle', 'fish_carp', 'dish_soup', 'egg_galaxy']) assert.ok(sellAllOk(id), id);
  for (const id of ['wheat', 'clover', 'carrot', 'feed', 'cake', 'bread', 'potato', 'clover4', 'clover4_galaxy', 'crown', 'boots']) assert.ok(!sellAllOk(id), id);
  // 전부 팔기에 들어가는 것은 모두 값이 있다
  for (const id of Object.keys(PRICES)) if (sellAllOk(id)) assert.ok(PRICES[id] > 0, id);
});
