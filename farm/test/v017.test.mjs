import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRICES, SHOP } from '../src/config.js';
import { SEASON_SEEDS } from '../src/season.js';

test('0.17: 씨앗도 팔리고, 사서 되팔면 남지 않는다', () => {
  const all = [...SHOP, ...Object.values(SEASON_SEEDS).flat()];
  for (const id of ['seed_wheat', 'seed_clover', 'seed_pea', 'seed_cabbage', 'seed_watermelon', 'seed_corn', 'seed_napa', 'seed_spinach', 'seed_radish']) {
    assert.ok(PRICES[id] > 0, id);
    const s = all.find((x) => x.id === id);
    assert.ok(s && PRICES[id] < s.price / s.n, `${id} ${PRICES[id]} < ${s && s.price / s.n}`);
  }
});
