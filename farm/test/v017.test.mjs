import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRICES, SHOP } from '../src/config.js';

test('0.17: 씨앗도 팔리고, 사서 되팔면 남지 않는다', () => {
  for (const id of ['seed_wheat', 'seed_clover', 'seed_tomato', 'seed_strawberry', 'seed_pumpkin']) {
    assert.ok(PRICES[id] > 0, id);
    const s = SHOP.find((x) => x.id === id);
    assert.ok(s && PRICES[id] < s.price / s.n, `${id} ${PRICES[id]} < ${s && s.price / s.n}`);
  }
});
