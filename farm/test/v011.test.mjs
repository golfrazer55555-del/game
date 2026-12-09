// 0.11: 구름 정류장 없앰, 색 네잎클로버 먹이기, 클로버 교환, 가방 칸 합치기
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Inventory, ITEMS } from '../src/items.js';
import { RECIPES, PRICES, VILLAGE, CLOVER_COST } from '../src/config.js';
import { MUTANTS } from '../src/mutants.js';
import { CLOVER4, TREATS, breed, wild } from '../src/genetics.js';
import { RPC } from '../src/net/rpc.js';
import { QUESTS } from '../src/quests.js';
import { rng } from '../src/util.js';

test('가방: 같은 물건 칸끼리는 합친다', () => {
  const inv = new Inventory();
  inv.slots[0] = { id: 'clover', n: 26 }; inv.slots[5] = { id: 'clover', n: 2 };
  assert.equal(inv.moveTo(5, 0), 'merge');
  assert.deepEqual(inv.slots[0], { id: 'clover', n: 28 }); assert.equal(inv.slots[5], null);
  // 넘치면 남은 것은 제자리
  inv.slots[1] = { id: 'clover', n: 50 };
  assert.equal(inv.moveTo(1, 0), 'merge');
  assert.equal(inv.slots[0].n, 64); assert.equal(inv.slots[1].n, 14);
  // 꽉 찬 칸으로는 자리 바꾸기, 다른 물건도 자리 바꾸기
  assert.equal(inv.moveTo(1, 0), 'swap'); assert.equal(inv.slots[0].n, 14);
  inv.slots[2] = { id: 'wheat', n: 3 };
  assert.equal(inv.moveTo(2, 0), 'swap'); assert.equal(inv.slots[0].id, 'wheat');
  // 한 칸에 하나뿐인 물건은 합쳐지지 않는다
  inv.slots[3] = { id: 'hoe', n: 1 }; inv.slots[4] = { id: 'hoe', n: 1 };
  assert.equal(inv.moveTo(3, 4), 'swap');
});

test('구름 정류장이 없어졌다', () => {
  assert.ok(!VILLAGE.some((v) => v.id === 'station'));
  assert.equal(RPC.buyIsland, undefined);
  assert.equal(RPC.expandIsland, undefined);
  assert.ok(!QUESTS.some((q) => q.ev === 'island'));
  assert.ok(QUESTS.some((q) => q.ev === 'place' && q.match('dirt') && q.need >= 8));
});

test('색 네잎클로버: 먹일 수 있고 네잎클로버보다 세다', () => {
  for (const m of MUTANTS) {
    const id = `clover4_${m.v}`;
    assert.ok(ITEMS[id].food && ITEMS[id].treat, id);
    assert.ok(TREATS.includes(id), id);
    assert.ok(CLOVER4[id].add > CLOVER4.clover4.add, id);
    assert.equal(CLOVER4[id].favor, m.k);
  }
  // 더 희귀한 색일수록 더 세다
  const add = (k) => CLOVER4[`clover4_${MUTANTS.find((m) => m.k === k).v}`].add;
  assert.ok(add('G') < add('R') && add('R') < add('X') && add('X') < add('I'));
});

test('색 네잎클로버: 그 색이 훨씬 잘 나온다 (은하수도)', () => {
  const r = rng(7);
  const p = wild('chicken', rng(1)), q = wild('chicken', rng(2));
  p.color = ['W', 'W']; q.color = ['W', 'W'];
  const count = (opts) => { let gold = 0, galaxy = 0, mut = 0; for (let i = 0; i < 4000; i++) { const c = breed('chicken', p, q, r, opts); if (c.mutated) mut++; gold += c.color.filter((k) => k === 'G').length; galaxy += c.color.filter((k) => k === 'I').length; } return { gold, galaxy, mut }; };
  const plain = count({ mutation: 1 + 5 + 5 });
  const golden = count({ mutation: 1 + 8 + 8, favor: ['G', 'G'] });
  const galaxy = count({ mutation: 1 + 20 + 20, favor: ['I', 'I'] });
  assert.ok(golden.mut > plain.mut, '돌연변이가 더 잘');
  assert.ok(golden.gold > plain.gold * 3, `황금이 훨씬 잘 (${plain.gold} → ${golden.gold})`);
  assert.equal(plain.galaxy, 0, '보통은 은하수가 안 나온다');
  assert.ok(galaxy.galaxy > 50, `은하수 네잎클로버면 나온다 (${galaxy.galaxy})`);
});

test('클로버 교환: 네잎클로버부터 은하수까지, 팔아서 남지 않게', () => {
  const ex = RECIPES.filter((r) => r.req === 'clover');
  assert.equal(ex.length, 1 + MUTANTS.length);
  for (const r of ex) {
    assert.deepEqual(Object.keys(r.need), ['clover']);
    assert.ok(r.need.clover * PRICES.clover >= PRICES[r.out] * r.n, `${r.out}: 클로버 ${r.need.clover}개 → ${PRICES[r.out]}코인`);
  }
  assert.equal(ex.find((r) => r.out === 'clover4').need.clover, CLOVER_COST[0]);
  const g = ex.find((r) => r.out === 'clover4_galaxy'), go = ex.find((r) => r.out === 'clover4_gold');
  assert.ok(g.need.clover > go.need.clover);
});
