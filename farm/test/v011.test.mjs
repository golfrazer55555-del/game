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
    assert.equal(CLOVER4[id].tier, m.rare);
  }
  // 더 희귀한 색일수록 더 세다
  const add = (k) => CLOVER4[`clover4_${MUTANTS.find((m) => m.k === k).v}`].add;
  assert.ok(add('G') < add('R') && add('R') < add('X') && add('X') < add('I'));
});

test('색 네잎클로버: 귀한 클로버일수록 더 희귀한 색이 잘 나온다 (0.13)', () => {
  const r = rng(7);
  const p = wild('chicken', rng(1)), q = wild('chicken', rng(2));
  p.color = ['W', 'W']; q.color = ['W', 'W'];
  const count = (opts) => { const n = { G: 0, R: 0, X: 0, I: 0, mut: 0 }; for (let i = 0; i < 4000; i++) { const c = breed('chicken', p, q, r, opts); if (c.mutated) n.mut++; for (const k of c.color) if (k in n) n[k]++; } return n; };
  const opt = (id, n = 2) => ({ mutation: 1 + CLOVER4[id].add * n, odds: CLOVER4[id].odds });
  const plain = count(opt('clover4'));
  const golden = count(opt('clover4_gold'));
  const galaxy = count(opt('clover4_galaxy'));
  assert.ok(golden.mut > plain.mut, '돌연변이가 더 잘');
  assert.equal(plain.I, 0, '보통 네잎클로버는 은하수가 안 나온다');
  assert.ok(golden.I > 0, '황금 네잎클로버도 아주 가끔 은하수');
  // 황금 네잎클로버라고 황금이 늘지는 않는다: 비율은 오히려 희귀한 쪽으로
  const share = (n, k) => n[k] / (n.G + n.R + n.X + n.I);
  assert.ok(share(golden, 'G') < share(plain, 'G'), '황금 비율은 줄고');
  assert.ok(share(galaxy, 'X') + share(galaxy, 'I') > share(golden, 'X') + share(golden, 'I') + 0.2, '은하수 클로버면 전설 이상이 훨씬 잘');
  assert.ok(galaxy.I > 300, `은하수 (${galaxy.I})`);
});

test('클로버 교환: 클로버 → 네잎클로버만 (0.12), 팔아서 남지 않게', () => {
  const ex = RECIPES.filter((r) => r.req === 'clover');
  assert.equal(ex.length, 1);
  assert.equal(ex[0].out, 'clover4');
  assert.deepEqual(ex[0].need, { clover: CLOVER_COST });
  assert.ok(CLOVER_COST * PRICES.clover >= PRICES.clover4);
  for (const m of MUTANTS) assert.ok(!RECIPES.some((r) => r.out === `clover4_${m.v}` && r.req !== 'medal'), m.v); // 0.24: 메달 교환은 따로
});
