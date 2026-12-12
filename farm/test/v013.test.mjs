// 0.13: 돌연변이 색 정리 · 네잎클로버 확률 · 동물 옷
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MUTANTS, OLD_MUTANT } from '../src/mutants.js';
import { SPECIES, CLOVER4, mutOdds, cloverChance, babyMutChance, breed, wild, WILD_CARRIER, validGenes } from '../src/genetics.js';
import { migrateSave, migrateItemId } from '../src/migrate.js';
import { ITEMS } from '../src/items.js';
import { B, BLOCKS } from '../src/blocks.js';
import { PRICES, SHOP_WEAR } from '../src/config.js';
import { WEAR, wearHead, wearNeck, wearBack, wearFoot, cleanWear } from '../src/wear.js';
import { RPC, ALL_SHOP, PROTO } from '../src/net/rpc.js';
import { rng } from '../src/util.js';

test('돌연변이 색은 황금·무지개·별빛·은하수 넷', () => {
  assert.deepEqual(MUTANTS.map((m) => m.k), ['G', 'R', 'X', 'I']);
  for (const k of Object.keys(OLD_MUTANT)) {
    assert.ok(!SPECIES.chicken.loci.color[k], k);
    assert.ok(!ITEMS['wool_' + k.toLowerCase()], k);
  }
  for (const k in WILD_CARRIER) assert.ok(SPECIES.sheep.loci.color[k], k);
  for (const id of ['egg_silver', 'clover4_ruby', 'milk_aurora', 'truffle_flame', 'duck_egg_sunset']) assert.ok(!ITEMS[id], id);
});

test('예전 저장 파일: 없앤 색은 같은 희귀도의 남은 색으로', () => {
  assert.equal(migrateItemId('egg_silver'), 'egg_gold');
  assert.equal(migrateItemId('duck_egg_sapphire'), 'duck_egg_rainbow');
  assert.equal(migrateItemId('clover4_flame'), 'clover4_star');
  assert.equal(migrateItemId('wool_z'), 'wool_x');
  assert.equal(migrateItemId('woolblock_d'), 'woolblock_r');
  assert.equal(migrateItemId('wool_w'), 'wool_w');
  assert.equal(migrateItemId('egg_gold'), 'egg_gold');
  const genes = { color: ['V', 'Z'], pattern: ['N', 'T'], size: 0.5, yld: 0.5, temper: 0.5 };
  const s = {
    v: 1,
    inv: { slots: [{ id: 'egg_ruby', n: 3 }, { id: 'woolblock_q', n: 2 }, null] },
    players: { p2: { inv: { slots: [{ id: 'clover4_aurora', n: 1 }] } } },
    world: { chests: [[123, [{ id: 'wool_e', n: 4 }]]] },
    animals: [{ species: 'sheep', genes }],
    auction: { lots: [{ species: 'cow', genes: { color: ['F', 'W'], pattern: ['N', 'N'] } }], requests: [{ species: 'pig', color: 'D', pattern: 'N' }] },
    dex: { sheep: ['VN', 'GN', 'ZT'], cow: ['FN', 'XN'] },
    stats: { sold: { egg_silver: 2, egg_gold: 1 } },
  };
  migrateSave(s);
  assert.deepEqual(s.inv.slots.map((x) => x && x.id), ['egg_gold', 'woolblock_r', null]);
  assert.equal(s.players.p2.inv.slots[0].id, 'clover4_star');
  assert.equal(s.world.chests[0][1][0].id, 'wool_r');
  assert.deepEqual(s.animals[0].genes.color, ['G', 'X']);
  assert.ok(validGenes('sheep', s.animals[0].genes));
  assert.deepEqual(s.auction.lots[0].genes.color, ['X', 'W']);
  assert.equal(s.auction.requests[0].color, 'R');
  assert.deepEqual(s.dex.sheep, ['GN', 'XT']);
  assert.deepEqual(s.dex.cow, ['XN']);
  assert.deepEqual(s.stats.sold, { egg_gold: 3 });
});

test('예전 세계의 없앤 색 양털 블록도 그려지고 남은 색으로 캐진다', () => {
  for (const [k, to] of Object.entries(OLD_MUTANT)) {
    const d = BLOCKS[B['WOOL_' + k]];
    assert.ok(d, k);
    assert.equal(d.drop, 'woolblock_' + to.toLowerCase());
    assert.ok(ITEMS[d.drop]);
  }
});

test('네잎클로버: 귀할수록 더 희귀한 색 쪽으로, 확률을 보여 줄 수 있다', () => {
  const ids = ['clover4', 'clover4_gold', 'clover4_rainbow', 'clover4_star', 'clover4_galaxy'];
  const al = SPECIES.chicken.loci.color;
  let prevAvg = 0, prevChance = 0;
  for (const id of ids) {
    const o = mutOdds('chicken', false, CLOVER4[id].odds);
    const sum = Object.values(o).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 100) < 1e-6, id);
    const avg = Object.entries(o).reduce((s, [k, v]) => s + al[k].rare * v, 0) / 100;
    assert.ok(avg > prevAvg, `${id} 평균 희귀도 ${avg}`);
    prevAvg = avg;
    const c = cloverChance(id, 1);
    assert.ok(c > prevChance && cloverChance(id, 2) > c, id);
    prevChance = c;
    assert.match(ITEMS[id].desc, /새끼 돌연변이 확률/);
    assert.match(ITEMS[id].desc, /%/);
  }
  assert.ok(babyMutChance(1) < cloverChance('clover4', 1));
  // 황금 네잎클로버라고 황금만 잘 나오지 않는다: 보통 네잎클로버보다 황금 비율이 낮다
  assert.ok(mutOdds('chicken', false, CLOVER4.clover4_gold.odds).G < mutOdds('chicken', false, null).G);
  // 희귀 동물끼리면 더 좋은 쪽 (황금 네잎클로버보다 희귀 짝짓기 표가 더 희귀하면 그것)
  const boost = mutOdds('chicken', true, null), both = mutOdds('chicken', true, CLOVER4.clover4_gold.odds);
  assert.deepEqual(both, boost);
});

test('실제 번식도 표와 맞는다 (은하수 네잎클로버)', () => {
  const r = rng(3);
  const p = { ...wild('chicken', rng(1)), color: ['W', 'W'] };
  const n = { G: 0, R: 0, X: 0, I: 0 };
  for (let i = 0; i < 20000; i++) for (const k of breed('chicken', p, p, r, { mutation: 41, odds: CLOVER4.clover4_galaxy.odds }).color) if (k in n) n[k]++;
  const t = n.G + n.R + n.X + n.I;
  const odds = CLOVER4.clover4_galaxy.odds;
  for (const k in n) assert.ok(Math.abs((n[k] / t) * 100 - odds[k]) < 3, `${k} ${(n[k] / t) * 100}`);
});

test('동물 옷: 아이템·상점·값·그림', () => {
  assert.ok(Object.keys(WEAR).length >= 8);
  for (const id in WEAR) {
    assert.equal(ITEMS[id].kind, 'wear', id);
    if (WEAR[id].unique) {
      assert.ok(!SHOP_WEAR.some((e) => e.id === id) && !PRICES[id], `${id} 상점·팔기 없음`);
    } else if (WEAR[id].shop === 'tailor') { // 0.26 옷 가게에서만
      assert.ok(!SHOP_WEAR.some((e) => e.id === id) && ALL_SHOP.some((e) => e.id === id && e.need === 'tailor'), id);
    } else if (WEAR[id].season) { // 0.20 계절 한정: 그 계절 상점에만
      assert.ok(!SHOP_WEAR.some((e) => e.id === id) && ALL_SHOP.some((e) => e.id === id), id);
    } else {
      assert.ok(SHOP_WEAR.some((e) => e.id === id && e.price === WEAR[id].price), id);
      assert.ok(ALL_SHOP.some((e) => e.id === id), id);
      assert.ok(PRICES[id] > 0 && PRICES[id] < WEAR[id].price, id);
    }
    for (const sp in SPECIES) {
      const boxes = [];
      const box = (...a) => { assert.equal(a.length, 7); for (const v of a) assert.ok(Number.isFinite(v)); boxes.push(a); };
      const sl = WEAR[id].slot;
      if (sl === 'head') wearHead(id, sp, box, 3);
      else if (sl === 'neck') { wearNeck(id, sp, false, box); wearNeck(id, sp, true, box, 5); }
      else if (sl === 'back') { wearBack(id, sp, false, box); wearBack(id, sp, true, box, 5); }
      else wearFoot(id, { min: [-0.05, -0.3, -0.05], max: [0.05, 0, 0.05] }, box, 2);
      assert.ok(boxes.length > 0, `${id} ${sp}`);
    }
  }
  assert.deepEqual(cleanWear({ head: 'crown', neck: 'scarf' }), { head: 'crown', neck: 'scarf' });
  assert.deepEqual(cleanWear({ head: 'scarf', neck: 'bell', x: 'crown' }), { neck: 'bell' });
  assert.equal(cleanWear({ head: 'nope' }), undefined);
  assert.equal(cleanWear(null), undefined);
});

test('같이하기 0.13: 벗기기 부탁, 판 번호', () => {
  assert.deepEqual(RPC.undress, ['animal', 'str']);
  assert.ok(PROTO >= 10);
});
