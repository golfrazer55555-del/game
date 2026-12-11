// 0.9: 새 작물(감자·토마토·딸기·호박), 그 요리, 농기계 씨앗, 같이하기 판 번호
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CROP, PRICES, SHOP, RECIPES } from '../src/config.js';
import { ITEMS } from '../src/items.js';
import { SEED_OF, cropYield, CROP_NAME, CROP_COL, World } from '../src/world.js';
import { T, B } from '../src/blocks.js';
import { MACHINE_SEEDS, machineWork, TASK } from '../src/machines.js';
import { DISHES } from '../src/fishing.js';
import { PROTO } from '../src/net/rpc.js';
import { SEASON_SEEDS } from '../src/season.js';
import { Inventory } from '../src/items.js';

const NEW = ['pea', 'cabbage', 'watermelon', 'corn', 'sweetpotato', 'napa', 'spinach', 'radish']; // 0.21 계절 작물

test('새 작물: 씨앗·수확물·값·상점·이름·그림 칸이 모두 있다', () => {
  for (const k of [...NEW, 'wheat', 'carrot', 'clover']) {
    assert.ok(CROP[k] && CROP[k].stage > 0, k);
    const seed = SEED_OF[k];
    assert.equal(ITEMS[seed].kind, 'seed', seed);
    assert.equal(ITEMS[seed].crop, k);
    assert.ok(CROP_NAME[k] && CROP_COL[k], k);
    assert.ok(MACHINE_SEEDS.includes(seed), '농기계로 고를 수 있다: ' + seed);
    const out = cropYield(k, () => 0.99);
    assert.ok(out.length && out.every(([id, n]) => ITEMS[id] && n >= 1), k);
    assert.ok(out.some(([id]) => id === k || ITEMS[id].crop === k), '수확물: ' + k);
  }
  for (const k of NEW) {
    assert.ok(PRICES[k] > 0, k);
    assert.ok(Object.values(SEASON_SEEDS).flat().some((e) => e.id === SEED_OF[k]), '상점에서 씨앗을 산다: ' + k);
  }
  // 그림 칸은 4단계씩, 서로 겹치지 않고 아틀라스(256칸) 안
  const starts = [T.WHEAT, T.CARROT, T.CLOVER, T.PEA, T.CABBAGE, T.WATERMELON, T.CORN, T.SWEETPOTATO, T.NAPA, T.SPINACH, T.RADISH].sort((a, b) => a - b);
  for (let i = 1; i < starts.length; i++) assert.ok(starts[i] - starts[i - 1] >= 4);
  const used = Object.entries(T).filter(([k, v]) => !starts.includes(v) && !['TOMATO', 'POTATO', 'PUMPKIN', 'STRAWBERRY'].includes(k)).map(([, v]) => v);
  for (const s of starts) for (let k = 0; k < 4; k++) assert.ok(!used.includes(s + k) || starts.includes(s + k), `칸 ${s + k}`);
  assert.ok(Math.max(...starts) + 3 < 256);
  // 비싼 작물은 오래 자란다
  assert.ok(CROP.watermelon.stage > CROP.corn.stage && PRICES.watermelon > PRICES.corn);
});

test('새 작물 요리: 조리대에서, 새 작물이 들어간다', () => {
  for (const id of ['dish_peasrice', 'dish_salad', 'dish_hwachae', 'dish_corn', 'dish_matang', 'dish_kimchi', 'dish_namul', 'dish_radishsoup']) {
    const d = DISHES.find((x) => x.id === id);
    assert.ok(d && ITEMS[id] && PRICES[id] > 0, id);
    assert.ok(Object.keys(d.need).some((k) => NEW.includes(k)), id);
    assert.ok(RECIPES.some((r) => r.out === id && r.req === 'kitchen'), id);
  }
});

test('농기계: 고른 새 씨앗(수박씨)만 심는다', () => {
  const w = new World();
  for (let x = 10; x <= 14; x++) for (let z = 10; z <= 14; z++) w.set(x, 20, z, B.FARM_WET);
  const inv = new Inventory(36);
  inv.add('seed_wheat', 20); inv.add('seed_watermelon', 30);
  const r = machineWork(w, inv, 12, 21, 12, 2, 0, () => 0.5, (id, n) => inv.add(id, n), { tasks: TASK.PLANT, seed: 'seed_watermelon' });
  const kinds = new Set([...w.crops.values()].map((c) => c.kind));
  assert.equal(r.sown, 25);
  assert.deepEqual([...kinds], ['watermelon']);
  assert.equal(inv.count('seed_wheat'), 20);
});

test('같이하기 0.9: 팔 휘두르기·새 작물이 들어간 판', () => {
  assert.ok(PROTO >= 6);
});
