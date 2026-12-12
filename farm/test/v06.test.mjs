// 0.6: 농기계, 자동 수확기, 섬 넓히기, 한꺼번에 사기
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, cropYield } from '../src/world.js';
import { B, BLOCKS } from '../src/blocks.js';
import { Inventory, ITEMS, buyable } from '../src/items.js';
import { machineWork, machineCells, machinePlan, machineSeed } from '../src/machines.js';
import { expandIsland, extraIsland, setExtraIslands, ISLANDS, islandAt } from '../src/terrain.js';
import { SHOP, SHOP_MACHINE, SHOP_FACILITY, ISLAND_SHOP, BAG } from '../src/config.js';
import { ALL_SHOP, RPC, encodeArgs, decodeArgs } from '../src/net/rpc.js';
import { rng } from '../src/util.js';

const flat = (w, x0, x1, z0, z1, y = 10, id = B.GRASS) => { for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) w.set(x, y, z, id); };

test('농기계: 넓이만큼 갈고, 물 주고, 가방 첫 씨앗을 심는다', () => {
  const w = new World();
  flat(w, 0, 20, 0, 20);
  w.set(10, 11, 10, B.TALLGRASS);
  w.set(12, 11, 12, B.FENCE); // 울타리 아래는 갈지 않는다
  const inv = new Inventory();
  inv.add('carrot', 3); inv.add('seed_wheat', 40); // 앞 칸 씨앗(당근)부터
  assert.equal(machineSeed(inv), 'carrot');
  for (const [id, R] of [['tiller', 1], ['tractor', 2], ['combine', 3], ['skyfarmer', 4]]) assert.equal(ITEMS[id].area, R);
  const res = machineWork(w, inv, 10, 10, 10, 2, 100, rng(1));
  assert.equal(res.cells.length, 24, '5×5에서 울타리 한 칸 빼고');
  assert.equal(res.tilled.length, 24);
  assert.equal(res.wet, 24);
  assert.equal(res.sown, 24);
  assert.equal(w.get(12, 10, 12), B.GRASS, '울타리 아래');
  assert.equal(w.get(8, 10, 8), B.FARM_WET);
  assert.equal(w.get(13, 10, 13), B.GRASS, '넓이 밖');
  assert.equal(inv.count('carrot'), 0);
  assert.equal(inv.count('seed_wheat'), 40 - 21);
  assert.equal(w.crop(8, 11, 8).kind, 'carrot');
  assert.equal(w.crop(12, 11, 11).kind, 'wheat');
  // 씨앗이 모자라면 빈 밭이 남는다
  const inv2 = new Inventory(); inv2.add('seed_clover', 2);
  const r2 = machineWork(w, inv2, 3, 10, 3, 1, 100, rng(2));
  assert.equal(r2.sown, 2); assert.ok(r2.bare);
});

test('농기계: 다 자란 작물은 거두고 같은 작물을 다시 심는다. 높이가 한 칸 달라도', () => {
  const w = new World();
  flat(w, 0, 10, 0, 10, 10, B.FARM_WET);
  flat(w, 6, 10, 0, 10, 11, B.FARM_WET); // 한 칸 높은 밭
  for (let x = 0; x <= 10; x++) for (let z = 0; z <= 10; z++) {
    const y = x >= 6 ? 12 : 11;
    w.plant(x, y, z, x % 2 ? 'carrot' : 'wheat', z < 5 ? 3 : 1);
  }
  const inv = new Inventory();
  inv.add('seed_clover', 50); // 빈 밭에 심을 씨앗 (거둔 자리는 같은 작물이 먼저)
  const before = w.crops.size;
  const plan = machinePlan(w, inv, 5, 10, 2, 2);
  assert.equal(plan.ripe, 25);
  const res = machineWork(w, inv, 5, 10, 2, 2, 100, rng(3));
  assert.equal(res.reaped.length, 25, '5×5 모두 다 자란 작물 (오른쪽 두 줄은 한 칸 높다)');
  assert.equal(res.sown, 25);
  assert.equal(w.crops.size, before);
  for (const [x, y, z, kind] of res.reaped) { const c = w.crop(x, y, z); assert.equal(c.kind, kind); assert.equal(c.stage, 0); }
  assert.ok(inv.count('wheat') >= 3 * 5 - 5 && inv.count('carrot') >= 0);
  assert.equal(inv.count('seed_clover'), 50, '거둔 씨앗으로 다시 심었다');
  // 자라는 중인 작물은 건드리지 않는다
  assert.equal(w.crop(5, 11, 8).stage, 1);
});

test('자동 수확기: 둘레 작물을 거두어 안에 모으고, 거둔 씨앗으로 다시 심는다', () => {
  const w = new World();
  flat(w, 0, 20, 0, 20, 10, B.FARM_WET);
  for (let x = 0; x <= 20; x++) for (let z = 0; z <= 20; z++) w.plant(x, 11, z, 'wheat', 3);
  w.set(10, 11, 10, B.HARVESTER);
  assert.equal(w.harvesters.size, 1);
  assert.ok(BLOCKS[B.HARVESTER].store && ITEMS.harvester.block === B.HARVESTER);
  assert.ok(SHOP_FACILITY.some((e) => e.id === 'harvester'));
  const inv = w.chest(10, 11, 10);
  assert.deepEqual(w.harvestAuto(1), [], '몇 초마다 한 번');
  const done = w.harvestAuto(5, rng(4));
  assert.equal(done.length, 80, '9×9에서 수확기 자리 빼고');
  assert.ok(inv.count('wheat') >= 80);
  assert.equal(w.crop(6, 11, 6).stage, 0, '다시 심었다');
  assert.equal(w.crop(5, 11, 5).stage, 3, '넓이 밖은 그대로');
  // 가득 차면 거두지 않는다 (작물도 그대로)
  for (let i = 0; i < inv.size; i++) inv.slots[i] = { id: 'stone', n: 64 };
  for (const [x, , z] of done) w.plant(x, 11, z, 'wheat', 3);
  assert.deepEqual(w.harvestAuto(5), []);
  assert.equal(w.crop(6, 11, 6).stage, 3);
  // 저장했다 불러도 수확기 목록이 남는다
  const w2 = new World();
  w2.load(JSON.parse(JSON.stringify(w.serialize())));
  assert.equal(w2.harvesters.size, 1);
  w.set(10, 11, 10, B.AIR);
  assert.equal(w.harvesters.size, 0);
  // 거둔 것은 손으로 거둘 때와 같은 표
  for (let i = 0; i < 50; i++) {
    const out = Object.fromEntries(cropYield('wheat', Math.random));
    assert.ok(out.wheat >= 1 && out.wheat <= 2 && out.seed_wheat >= 1 && out.seed_wheat <= 2);
  }
});

test('섬 넓히기: 빈 하늘에만 평평한 땅을 더하고, 지은 것은 그대로', () => {
  const w = new World();
  const e = { id: 'isle0', kind: 'field', cx: 87, cz: 84, top: 29 };
  setExtraIslands([e]);
  assert.equal(extraIsland(e, 1).r, ISLAND_SHOP.R);
  // 원래 섬 (반지름 8) 대신 가운데만 땅으로 두고, 다리 한 줄
  flat(w, 82, 92, 79, 89, 29, B.GRASS);
  for (let x = 70; x <= 82; x++) w.set(x, 29, 84, B.PLANKS);
  w.set(85, 30, 85, B.CHEST);
  const step = ISLAND_SHOP.EXPAND[0];
  e.lv = 1; e.r = step.r;
  const n = expandIsland(w, e);
  assert.ok(n > 100, `늘어난 칸 ${n}`);
  assert.equal(w.get(87 + step.r - 2, 29, 84), B.GRASS, '새 땅은 같은 높이의 풀밭');
  assert.equal(w.get(87 + step.r - 2, 28, 84), B.DIRT);
  assert.equal(w.get(76, 29, 84), B.PLANKS, '다리는 그대로');
  assert.equal(w.get(85, 30, 85), B.CHEST, '지은 것은 그대로');
  assert.equal(w.get(87 + step.r + 3, 29, 84), B.AIR, '반지름 밖');
  // 다시 넓혀도 이미 있는 땅은 건드리지 않는다
  const n2 = expandIsland(w, e);
  assert.equal(n2, 0);
  // 섬 목록·나침반의 반지름도 커진다
  setExtraIslands([e]);
  assert.equal(ISLANDS.find((i) => i.id === 'isle0').r, step.r);
  assert.equal(islandAt(87 + step.r - 1, 84).id, 'isle0');
  setExtraIslands([]);
  // 단계는 점점 넓어지고 비싸진다 (큰돈 쓸 곳)
  const E = ISLAND_SHOP.EXPAND;
  for (let i = 1; i < E.length; i++) assert.ok(E[i].r > E[i - 1].r && E[i].price > E[i - 1].price);
  assert.ok(E[E.length - 1].price >= 200000);
  assert.ok(SHOP_MACHINE[SHOP_MACHINE.length - 1].price >= 100000); // 0.24: 하늘 농부 15만
  assert.ok(BAG.PRICES.length >= 4);
});

test('한꺼번에 사기: 가진 돈과 가방 빈자리만큼만', () => {
  const seed = SHOP.find((e) => e.id === 'seed_wheat');
  const inv = new Inventory();
  assert.equal(inv.room('seed_wheat'), 27 * 64);
  assert.equal(buyable(seed, 10, 1000, inv), 10);
  assert.equal(buyable(seed, 10, 30, inv), 5, '돈만큼');
  assert.equal(buyable(seed, 5000, 1e9, inv), Math.min(999, Math.floor((27 * 64) / seed.n)));
  for (let i = 0; i < 26; i++) inv.slots[i] = { id: 'stone', n: 64 };
  inv.slots[26] = { id: 'seed_wheat', n: 60 };
  assert.equal(inv.room('seed_wheat'), 4);
  assert.equal(buyable(seed, 3, 1000, inv), 0, '한 묶음(5개)도 들어가지 않는다');
  // 농기계는 한 칸에 하나
  const tr = SHOP_MACHINE.find((e) => e.id === 'tractor');
  const inv2 = new Inventory();
  inv2.add('tractor', 1);
  assert.equal(inv2.room('tractor'), 26);
  assert.equal(buyable(tr, 3, tr.price * 2, inv2), 2);
  // 같이하기 부탁: 상점 물건과 묶음 수
  assert.deepEqual(RPC.buyMany, ['shop', 'int']);
  assert.ok(ALL_SHOP.includes(tr));
  const raw = encodeArgs(RPC.buyMany, [tr, 7]);
  const back = decodeArgs({}, RPC.buyMany, JSON.parse(JSON.stringify(raw)));
  assert.equal(back[0], tr); assert.equal(back[1], 7);
  assert.equal(RPC.expandIsland, undefined, '0.11: 구름 정류장(섬 넓히기)이 없어졌다');
});
