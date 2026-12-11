// 0.7: 타는 농기계, 감정 표현, 목장개, 장식, 낚시·요리, 개발자용 세계
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { World } from '../src/world.js';
import { B, BLOCKS } from '../src/blocks.js';
import { ITEMS } from '../src/items.js';
import { meshChunk } from '../src/mesher.js';
import { SHOP, SHOP_MACHINE, SHOP_PET, SHOP_DECOR, SHOP_FACILITY, PRICES, RECIPES } from '../src/config.js';
import { ALL_SHOP, RPC, PROTO, encodeArgs, decodeArgs } from '../src/net/rpc.js';
import { FISH, FISH_BY, ANY_FISH, FISHING, fishTable, fishRoll, biteWait, BUFFS, DISHES, addBuffs, tickBuffs, buffTime } from '../src/fishing.js';
import { VEHICLES, VEHICLE, vehicleIndex, vehicleAt } from '../src/vehicles.js';
import { EMOTES, EMOTE, EMOTE_KEYS, emotePose } from '../src/emotes.js';
import { Dogs, BREEDS, BREED_OF, DOG, FETCH, fetchRoll, MODE_NAME } from '../src/dogs.js';
import { RANGE } from '../src/range.js';
import { DEV_PASSWORD, DEV_COINS } from '../src/devtools.js';
import { rng } from '../src/util.js';

const flat = (w, x0, x1, z0, z1, y = 10, id = B.GRASS) => { for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) w.set(x, y, z, id); };

test('낚시: 밤·비에만 나오는 물고기, 귀한 물고기는 낚시 기운으로 잘 낚인다', () => {
  const day = fishTable({}).map(([f]) => f.id);
  assert.ok(!day.includes('fish_catfish') && !day.includes('fish_star') && !day.includes('fish_rainbow'));
  assert.ok(day.includes('fish_gold') && day.includes('boot'));
  assert.ok(fishTable({ night: true }).some(([f]) => f.id === 'fish_star'));
  assert.ok(fishTable({ rain: true }).some(([f]) => f.id === 'fish_rainbow'));
  // 끝값도 표 안에서
  assert.equal(fishRoll(0, {}).id, FISH[0].id);
  assert.ok(FISH_BY[fishRoll(1, { night: true, rain: true }).id]);
  // 많이 낚아 보기: 낚시 기운이 있으면 귀한 것이 늘고 장화가 준다
  const count = (buff) => { const r = rng(7), c = {}; for (let i = 0; i < 40000; i++) { const f = fishRoll(r(), { night: true, buff }); c[f.id] = (c[f.id] | 0) + 1; } return c; };
  const a = count(false), b = count(true);
  assert.ok(a.fish_crucian > a.fish_trout && a.fish_trout > a.fish_carp, '흔한 순서');
  assert.ok(b.fish_star > a.fish_star * 2 && b.fish_gold > a.fish_gold * 2, '귀한 것');
  assert.ok(b.boot < a.boot * 0.5, '장화');
  assert.ok(a.fish_gold > 0 && a.fish_gold < 400, '황금잉어는 아주 드물다');
  // 입질 시간
  assert.equal(biteWait(0, false), FISHING.WAIT[0]);
  assert.equal(biteWait(1, false), FISHING.WAIT[1]);
  assert.ok(biteWait(0.5, true) < biteWait(0.5, false));
  assert.ok(FISHING.BITE >= 0.8, '탭할 틈이 너무 짧지 않게');
});

test('낚시·요리 아이템: 값이 있고, 낚싯대·조리대는 상점에서 산다', () => {
  for (const f of FISH) { assert.ok(ITEMS[f.id], f.id); assert.equal(PRICES[f.id], f.price); assert.equal(ITEMS[f.id].kind, 'fish'); }
  assert.ok(!ANY_FISH.includes('boot'), '장화는 요리 재료가 아니다');
  assert.deepEqual(ANY_FISH, [...ANY_FISH].sort((x, y) => PRICES[x] - PRICES[y]), '싼 물고기부터 쓴다');
  for (const d of DISHES) {
    assert.equal(ITEMS[d.id].kind, 'dish');
    assert.ok(PRICES[d.id] > 0);
    for (const k in d.buff || {}) assert.ok(BUFFS[k], k);
  }
  assert.equal(ITEMS.fishing_rod.stack, 1);
  assert.equal(ITEMS.kitchen.block, B.KITCHEN);
  assert.equal(BLOCKS[B.KITCHEN].drop, 'kitchen');
  assert.ok(SHOP.some((e) => e.id === 'fishing_rod') && SHOP.some((e) => e.id === 'kitchen'));
  assert.ok(RECIPES.some((r) => r.out === 'kitchen' && !r.req), '조리대는 만들 수도 있다');
});

test('요리: 조리대에서만, 값이 오르지만 상점 재료만으로는 만들 수 없다', () => {
  const kitchen = RECIPES.filter((r) => r.req === 'kitchen');
  assert.equal(kitchen.length, DISHES.length);
  const shopIds = new Set(ALL_SHOP.map((e) => e.id));
  const unit = (k) => (k === 'fish' ? PRICES[ANY_FISH[0]] : PRICES[k]);
  for (const r of kitchen) {
    assert.ok(Object.keys(r.need).some((k) => k === 'fish' || !shopIds.has(k)), `${r.out}: 낚거나 기른 재료가 들어간다`);
    const cost = Object.entries(r.need).reduce((s, [k, n]) => s + unit(k) * n, 0);
    assert.ok(PRICES[r.out] > cost, `${r.out}: 요리하면 값이 오른다 (${cost} → ${PRICES[r.out]})`);
  }
});

test('기운: 더하면 긴 쪽, 시간이 지나면 사라진다', () => {
  let b = addBuffs({}, { fish: 120 });
  b = addBuffs(b, { fish: 60, speed: 30, nope: 99 });
  assert.deepEqual(b, { fish: 120, speed: 30 });
  tickBuffs(b, 40);
  assert.deepEqual(b, { fish: 80 });
  tickBuffs(b, 100);
  assert.deepEqual(b, {});
  assert.equal(tickBuffs(undefined, 1), undefined);
  assert.equal(buffTime(125.2), '5시간'); // 0.20: 게임 속 시간 (하루 600초 = 24시간)
  assert.equal(buffTime(-3), '1분');
  assert.ok(BUFFS.speed.mul > 1);
});

test('농기계: 타는 기계 정보가 상점과 맞고, 같이하기 번호가 오간다', () => {
  assert.deepEqual(VEHICLES, SHOP_MACHINE.map((e) => e.id));
  for (const id of VEHICLES) {
    const v = VEHICLE[id];
    assert.ok(v.speed > 0 && v.cam > 3 && v.hw > 0, id);
    assert.equal(vehicleAt(vehicleIndex(id)), id);
    assert.equal(ITEMS[id].stack, 1, '여러 개 살 일이 없다');
  }
  assert.equal(vehicleIndex('hoe'), 0);
  assert.equal(vehicleAt(0), null);
  assert.ok(VEHICLE.skyfarmer.fly && !VEHICLE.tractor.fly);
});

test('한꺼번에 사기는 쌓이는 물건만: 농기계·개·장식·낚싯대는 하나씩', () => {
  for (const e of [...SHOP_MACHINE, ...SHOP_PET, ...SHOP_DECOR]) assert.equal(ITEMS[e.id].stack, 1, e.id);
  assert.ok(ITEMS.fishing_rod.stack < 16 && ITEMS.kitchen.stack < 16);
  for (const e of SHOP_FACILITY) if (e.id !== 'sprinkler') assert.ok(ITEMS[e.id].stack < 16, e.id); // 스프링클러는 넓은 밭에 여러 개 쓴다
  assert.ok(ITEMS.sprinkler.stack >= 16);
  assert.ok(ITEMS.seed_wheat.stack >= 16);
});

test('범위가 있는 시설은 모두 미리 보기가 있다', () => {
  for (const id of [B.SPRINKLER, B.HARVESTER, B.FEEDER, B.NURSERY, B.COLLECTOR]) {
    const r = RANGE[id];
    assert.ok(r && r.r > 0 && /칸/.test(r.text), BLOCKS[id].name);
  }
  assert.equal(RANGE[B.SPRINKLER].shape, 'square');
  assert.equal(RANGE[B.FEEDER].shape, 'circle');
});

test('감정 표현: 8가지 이상, 숫자 키, 몸짓은 늘 유한한 값', () => {
  assert.ok(EMOTES.length >= 8);
  assert.equal(EMOTE_KEYS.length, EMOTES.length);
  assert.equal(new Set(EMOTES.map((e) => e.id)).size, EMOTES.length);
  const part = () => new THREE.Object3D();
  const a = { armL: part(), armR: part(), legL: part(), legR: part(), head: part(), upper: part(), person: part() };
  for (const e of EMOTES) {
    assert.ok(e.time > 1 && e.n, e.id);
    for (const t of [0, 0.3, 1, 2.9]) {
      const bob = emotePose(a, e.id, t);
      assert.ok(Number.isFinite(bob), e.id);
      for (const k in a) for (const ax of ['x', 'y', 'z']) assert.ok(Number.isFinite(a[k].rotation[ax]));
    }
  }
  assert.equal(EMOTE.dance.id, 'dance');
});

test('목장개: 상점 아이템, 물어 오는 물건, 저장', () => {
  for (const [k, br] of Object.entries(BREEDS)) { assert.equal(BREED_OF[br.item], k); assert.equal(ITEMS[br.item].kind, 'dog'); assert.ok(SHOP_PET.some((e) => e.id === br.item)); }
  assert.ok(BREEDS.collie.herd > BREEDS.corgi.herd, '양치기개가 더 넓게 몬다');
  const r = rng(3), seen = new Set();
  for (let i = 0; i < 2000; i++) { const [id, n] = fetchRoll(r); assert.ok(ITEMS[id] && n >= 1); seen.add(id); }
  assert.equal(seen.size, FETCH.length);
  const dogs = new Dogs(new THREE.Scene());
  const d = dogs.add({ breed: 'shiba', name: '보리', owner: 'p1', pos: [5, 11, 5] });
  dogs.add({ breed: 'nope', owner: 'p2', pos: [1, 11, 1] });
  assert.equal(dogs.list[1].breed, 'collie', '모르는 품종은 콜리로');
  assert.ok(dogs.command(d, 'herd'));
  assert.equal(d.mode, 'herd');
  assert.ok(!dogs.command(d, 'fly'));
  const saved = JSON.parse(JSON.stringify(dogs.toJSON()));
  assert.equal(saved[0].mode, 'follow', '몰기는 저장하지 않는다');
  const d2 = new Dogs(new THREE.Scene());
  d2.load([...saved, { breed: 'x', pos: [0, 0, 0] }, { breed: 'corgi', pos: [NaN, 0, 0] }, null]);
  assert.equal(d2.list.length, 2);
  assert.equal(d2.byId(d.id).name, '보리');
  assert.equal(d2.ownedBy('p1').length, 1);
  assert.equal(MODE_NAME[d2.byId(d.id).mode], '따라오기');
});

test('목장개: 주인을 따라오고, 기다리기는 멈추고, 몰기는 동물을 부르고, 멀면 곁으로', () => {
  const w = new World();
  flat(w, 0, 60, 0, 60);
  const dogs = new Dogs(new THREE.Scene());
  const a = dogs.add({ breed: 'collie', owner: 'p1', pos: [10.5, 11, 10.5], fetchT: 9999 });
  const s = dogs.add({ breed: 'corgi', owner: 'p1', pos: [12.5, 11, 10.5], mode: 'stay', fetchT: 9999 });
  const own = { pos: [20.5, 11, 10.5] };
  let herd = 0, fetched = 0;
  const ctx = { world: w, owner: (id) => (id === 'p1' ? own : null), herd: () => herd++, fetch: () => fetched++, sound: () => {}, r: rng(1), spawn: [5, 11, 5] };
  for (let i = 0; i < 120; i++) dogs.update(1 / 30, ctx);
  assert.ok(Math.hypot(own.pos[0] - a.pos[0], own.pos[2] - a.pos[2]) < 4, '따라왔다');
  assert.ok(Math.abs(s.pos[0] - 12.5) < 0.2, '기다린다');
  dogs.command(a, 'herd');
  for (let i = 0; i < 60; i++) dogs.update(1 / 30, ctx);
  assert.ok(herd >= 3, '몰기: 동물을 부른다');
  dogs.command(a, 'follow');
  own.pos = [55.5, 11, 55.5];
  dogs.update(1 / 30, ctx);
  assert.ok(Math.hypot(own.pos[0] - a.pos[0], own.pos[2] - a.pos[2]) < 3, '멀어지면 곁으로 온다');
  // 낭떠러지로는 가지 않는다
  const w2 = new World();
  flat(w2, 0, 10, 0, 10);
  const d3 = new Dogs(new THREE.Scene());
  const c = d3.add({ breed: 'golden', owner: 'p1', pos: [9.5, 11, 5.5], fetchT: 9999 });
  const ctx2 = { ...ctx, world: w2, owner: () => ({ pos: [14.5, 11, 5.5] }) };
  for (let i = 0; i < 60; i++) d3.update(1 / 30, ctx2);
  assert.ok(c.pos[0] < 11 && c.pos[1] > 10, '섬 끝에서 멈춘다');
});

test('장식물: 메시가 장식 목록을 내고, 울타리 옆 아치는 돈다', () => {
  const w = new World();
  flat(w, 0, 15, 0, 15);
  w.set(3, 11, 3, B.STATUE_GOLD);
  w.set(8, 11, 8, B.ARCH); w.set(8, 11, 9, B.FENCE); w.set(8, 11, 7, B.FENCE);
  w.set(12, 11, 12, B.ARCH); w.set(13, 11, 12, B.FENCE);
  const m = meshChunk(w, 0, 0, 0);
  const by = Object.fromEntries(m.decor.map((d) => [`${d[0]},${d[2]}`, d]));
  assert.equal(by['3,3'][3], 'gold');
  assert.equal(by['8,8'][3], 'arch');
  assert.equal(by['8,8'][4], 1, '울타리가 z쪽이면 돈다');
  assert.equal(by['12,12'][4], 0);
  for (const id of ['scarecrow', 'arch', 'fountain', 'windmill', 'statue_gold', 'statue_rainbow', 'crystal']) {
    const it = ITEMS[id];
    assert.equal(it.stack, 1);
    assert.ok(BLOCKS[it.block].decor, id);
    assert.equal(BLOCKS[it.block].drop, id, '캐면 돌려받는다');
    assert.ok(SHOP_DECOR.some((e) => e.id === id));
  }
  assert.ok(SHOP_DECOR.find((e) => e.id === 'statue_gold').price >= 100000, '큰돈 쓸 곳');
  assert.ok(!BLOCKS[B.ARCH].solid, '아치 아래로 지나간다');
});

test('같이하기 0.7: 새 부탁과 판 번호', () => {
  assert.ok(PROTO >= 4, '0.6 앱과는 같이할 수 없다');
  for (const m of ['driveWork', 'dogCmd', 'catchFish', 'eat']) assert.ok(RPC[m], m);
  const fake = {};
  assert.deepEqual(decodeArgs(fake, RPC.catchFish, encodeArgs(RPC.catchFish, [[3, 10, 4], 2])), [[3, 10, 4], 2]);
  assert.equal(decodeArgs(fake, RPC.catchFish, [[3, 10.5, 4], 2]), null, '정수 자리만');
  assert.deepEqual(decodeArgs(fake, RPC.dogCmd, [7, 'name:보리']), [7, 'name:보리']);
  for (const e of [...SHOP_PET, ...SHOP_DECOR]) assert.ok(ALL_SHOP.includes(e));
  assert.ok(ALL_SHOP.some((e) => e.id === 'fishing_rod'));
});

test('개발자용 세계: 비밀번호와 큰돈', () => {
  assert.equal(DEV_PASSWORD, '3690');
  assert.ok(DEV_COINS >= 1000000);
});
