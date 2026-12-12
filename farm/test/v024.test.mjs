import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BLOCKS } from '../src/blocks.js';
import { ITEMS } from '../src/items.js';
import { PRICES, RECIPES, MEDAL, ANIMAL, CONTEST_TIERS, SHOP, SHOP_MACHINE, REMOVED_ITEMS, PRODUCT_PRICE } from '../src/config.js';
import { MUTANTS } from '../src/mutants.js';
import { DISHES } from '../src/fishing.js';
import { Board, contestReward, EVENT_PRIZE } from '../src/board.js';
import { fashionReward } from '../src/fashion.js';
import { breed, animalValue, PRODUCE, SPECIES } from '../src/genetics.js';
import { WEAR } from '../src/wear.js';
import { AWARD_DECOR } from '../src/awards.js';
import { ALL_SHOP, PROTO } from '../src/net/rpc.js';
import { decorModel } from '../src/decor.js';
import { zfights, describe } from './zfight.mjs';

test('0.24 밸런스: 돌연변이 동물은 하루 생산보다 비싸고, 생산물 값은 배수대로', () => {
  assert.deepEqual(ANIMAL.RARE_MUL, [1, 1.8, 25, 50, 120, 400]); // 0.25
  const g = { color: ['G', 'G'], pattern: ['N', 'N'], size: 0.5, yld: 0.5, temper: 0.5 };
  const day = 600 / PRODUCE.pig.time; // 보통 능력치 하루 몇 번
  assert.ok(animalValue('pig', g) > PRICES.truffle_gold * day * 0.6, '황금 돼지 값');
  for (const m of MUTANTS) {
    assert.equal(PRICES['milk_' + m.v], Math.round(PRODUCT_PRICE.milk * m.mul), m.v);
    assert.equal(PRICES['egg_' + m.v], Math.round(PRODUCT_PRICE.egg * m.mul), m.v);
  }
  assert.equal(PRICES.wool_w, 12);
  assert.deepEqual(MUTANTS.map((m) => PRICES['wool_' + m.k.toLowerCase()]), [220, 450, 1200, 3000]);
  assert.equal(PRICES.truffle, 18); assert.equal(PRICES.egg, 6);
  assert.equal(PRICES.watermelon, 32); assert.equal(PRICES.radish, 12); assert.equal(PRICES.cabbage, 18);
  assert.equal(SHOP.find((s) => s.id === 'kitchen').price, 120);
  assert.equal(SHOP_MACHINE.find((s) => s.id === 'skyfarmer').price, 150000);
  assert.equal(EVENT_PRIZE[0][0], 1500);
  assert.equal(CONTEST_TIERS[2].prize[0][0], 5000);
});

test('0.24 팔기만 하던 요리는 없애고, 예전 저장은 값으로 돌려준다', () => {
  for (const id of ['dish_pie', 'dish_risotto', 'dish_peasrice', 'dish_matang']) {
    assert.ok(!ITEMS[id] && !DISHES.some((d) => d.id === id) && !RECIPES.some((r) => r.out === id), id);
    assert.ok(REMOVED_ITEMS[id] > 0, id);
  }
  for (const d of DISHES) assert.ok(d.buff, '남은 요리는 모두 먹으면 기운이 난다: ' + d.id);
  assert.equal(PRICES.dish_stew, 55);
});

test('0.24 명예 메달: 대회에서 받고, 팔 수 없고, 돈으로 못 사는 것과 바꾼다', () => {
  assert.ok(ITEMS.medal && !PRICES.medal && !ALL_SHOP.some((s) => s.id === 'medal'));
  assert.equal(contestReward(1, 0, 2).items.medal, MEDAL.contest[2][0]);
  assert.equal(contestReward(1, 3, 0).items.medal, MEDAL.contest[0][0]);
  assert.ok(!contestReward(4, 0, 2).items.medal);
  assert.equal(fashionReward('summer', 1).items.medal, 4); // 0.25
  const b = new Board();
  b.evContest = { key: 'chuseok-2026', ev: 'chuseok', name: '추석', icon: '🌕', theme: 'size', rivals: [{ name: 'x', score: 1 }, { name: 'y', score: 1 }, { name: 'z', score: 1 }], entered: null, until: 9 };
  const r = b.enterEvent({ id: 1, name: '달', tamed: true, age: 1, species: 'cow', genes: { size: 0.99, yld: 0.99, temper: 0.99 }, ph: { crare: 0, label: '소' } });
  assert.equal(r.reward.items.medal, MEDAL.event[0]); assert.equal(r.reward.items.trophy_chuseok, 1);
  const ex = RECIPES.filter((x) => x.req === 'medal');
  assert.ok(ex.length >= 5);
  for (const x of ex) {
    assert.deepEqual(Object.keys(x.need), ['medal']);
    assert.ok(ITEMS[x.out], x.out);
    assert.ok(!ALL_SHOP.some((s) => s.id === x.out), '상점에 없다: ' + x.out);
  }
  for (const id of ['laurel', 'medal_ribbon']) { assert.ok(WEAR[id].unique && WEAR[id].medal); assert.equal(PRICES[id], undefined); }
  assert.ok(AWARD_DECOR.includes('honor_monument'));
  assert.equal(BLOCKS[ITEMS.honor_monument.block].decor, 'honor');
  assert.ok(PROTO >= 19);
});

test('0.24 은하수 별가루: 새끼는 반드시 돌연변이 색, 행운의 별가루는 자주', () => {
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const p = { color: ['W', 'W'], pattern: ['N', 'N'], size: 0.5, yld: 0.5, temper: 0.5 };
  const C = SPECIES.chicken.loci.color;
  let star = 0;
  for (let i = 0; i < 200; i++) {
    const c = breed('chicken', p, p, r, { mutation: 100, rareBoost: true });
    assert.ok(c.color.every((k) => C[k].mutant), c.color.join());
    const d = breed('chicken', p, p, r, { mutation: 9, rareBoost: true });
    if (d.mutated) star++;
  }
  assert.ok(star > 40 && star < 110, '행운의 별가루 ' + star);
});

test('0.24 명예의 기념비: 깜빡이지 않는다', () => {
  for (const rot of [0, 1, 2, 3]) {
    const m = decorModel('honor', rot);
    m.anim && m.anim(1.3, 0.016);
    assert.deepEqual(describe(zfights(m.root)), [], 'honor ' + rot);
  }
});
