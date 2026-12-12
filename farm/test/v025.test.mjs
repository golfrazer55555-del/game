import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BLOCKS } from '../src/blocks.js';
import { ITEMS } from '../src/items.js';
import { PRICES, RECIPES, MEDAL, CONTEST_TIERS, AUCTION } from '../src/config.js';
import { Board, contestReward } from '../src/board.js';
import { WEAR } from '../src/wear.js';
import { AWARD_DECOR } from '../src/awards.js';
import { ALL_SHOP, PROTO, RPC } from '../src/net/rpc.js';
import { decorModel } from '../src/decor.js';
import { auctionValue, lotValue, Auction } from '../src/auction.js';
import { hiddenValue } from '../src/genetics.js';
import { UPGRADES, UP, upLevel, upEff, upNext, upTotal } from '../src/upgrades.js';
import { zfights, describe } from './zfight.mjs';

test('0.25 메달은 대회에서만: 세계 품평회까지 1~3등이 메달을 받는다', () => {
  assert.equal(MEDAL.order, undefined); assert.equal(MEDAL.sky, undefined);
  assert.equal(CONTEST_TIERS.length, 4);
  assert.equal(CONTEST_TIERS[3].name, '세계');
  assert.ok(CONTEST_TIERS[3].fee > CONTEST_TIERS[2].fee && CONTEST_TIERS[3].prize[0][0] > CONTEST_TIERS[2].prize[0][0]);
  for (let t = 0; t < 4; t++) {
    assert.equal(contestReward(1, 0, t).items.medal, MEDAL.contest[t][0]);
    assert.ok(MEDAL.contest[t][0] > (MEDAL.contest[t - 1] || [0])[0], '위 등급일수록 메달이 많다');
  }
  // 세계 품평회는 전국 1등 뒤에 열린다
  const b = new Board();
  assert.equal(b.contests.length, 4);
  assert.ok(!b.unlocked(3));
  b.cups[2][0] = 1;
  assert.ok(b.unlocked(3));
  // 예전 저장(등급 셋)을 불러와도 네 등급
  const o = JSON.parse(JSON.stringify(b.toJSON()));
  o.cups = o.cups.slice(0, 3); o.levels = o.levels.slice(0, 3); o.contests = o.contests.slice(0, 3);
  const b2 = Board.from(o);
  assert.equal(b2.cups.length, 4); assert.equal(b2.levels.length, 4); assert.equal(b2.contests.length, 4);
});

test('0.25 메달 교환품: 늘었고, 계절 한정은 계절마다 하나씩', () => {
  const ex = RECIPES.filter((r) => r.req === 'medal');
  assert.ok(ex.length >= 14);
  for (const r of ex) assert.ok(ITEMS[r.out] && !ALL_SHOP.some((s) => s.id === r.out), r.out);
  const seas = ex.filter((r) => r.season).map((r) => r.season).sort();
  assert.deepEqual(seas, ['autumn', 'spring', 'summer', 'winter']);
  for (const id of ['medal_cape', 'sakura_crown', 'flower_lei', 'acorn_hat', 'earmuffs']) {
    assert.ok(WEAR[id] && WEAR[id].unique && WEAR[id].medal, id); assert.equal(PRICES[id], undefined, id);
  }
  assert.ok(AWARD_DECOR.includes('hall_of_fame'));
  assert.equal(BLOCKS[ITEMS.hall_of_fame.block].decor, 'hall');
  for (const r of [0, 1, 2, 3]) {
    const m = decorModel('hall', r); m.anim && m.anim(1.1, 0.016);
    assert.deepEqual(describe(zfights(m.root)), [], 'hall ' + r);
  }
});

test('0.25 경매: 숨은 유전자 값이 시작가에 들어간다 (수수께끼는 빼고)', () => {
  const genes = { color: ['P', 'G'], pattern: ['N', 'N'], size: 0.5, yld: 0.5, temper: 0.5 };
  const hv = hiddenValue('pig', genes);
  assert.ok(hv > 0);
  assert.equal(auctionValue('pig', genes), lotValue('pig', genes) + hv);
  assert.equal(auctionValue('pig', genes, true), lotValue('pig', genes));
  let s = 3; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const au = new Auction();
  const a = au.makeLot('npc', 'pig', genes, 0, 100, r);
  const m = au.makeLot('npc', 'pig', genes, 0, 100, r, { mystery: true });
  assert.ok(a.start > m.start, `${a.start} > ${m.start}`);
  assert.equal(a.start, Math.max(5, Math.round(auctionValue('pig', genes) * 0.45)));
});

test('0.25 목장 발전: 단계마다 비싸지고, 수천부터 백만 넘게까지', () => {
  assert.ok(UPGRADES.length >= 7);
  const all = UPGRADES.flatMap((u) => u.prices);
  assert.ok(Math.min(...all) <= 5000 && Math.max(...all) >= 1000000);
  assert.ok(all.filter((p) => p >= 20000 && p <= 300000).length >= 6, '그 사이에도 쓸 곳');
  for (const u of UPGRADES) {
    assert.equal(u.eff.length, u.prices.length + 1, u.id);
    for (let i = 1; i < u.prices.length; i++) assert.ok(u.prices[i] > u.prices[i - 1]);
  }
  const v = { up: {} };
  assert.equal(upEff(v, 'fee'), AUCTION.FEE);
  assert.equal(upNext(v, 'prod'), UP.prod.prices[0]);
  v.up.prod = 99;
  assert.equal(upLevel(v, 'prod'), UP.prod.prices.length);
  assert.equal(upNext(v, 'prod'), 0);
  assert.equal(upEff(v, 'prod'), UP.prod.eff[UP.prod.eff.length - 1]);
  assert.ok(upTotal() > 2000000);
  assert.ok(RPC.buyUpgrade);
  assert.ok(PROTO >= 20);
});
