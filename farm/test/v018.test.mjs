import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AWARDS, AWARD, newAwards, AWARD_DECOR } from '../src/awards.js';
import { SPECIES, allPhenotypes } from '../src/genetics.js';
import { FISH } from '../src/fishing.js';
import { THEME_IDS } from '../src/fashion.js';
import { ITEMS } from '../src/items.js';
import { BLOCKS } from '../src/blocks.js';
import { PRICES } from '../src/config.js';
import { ALL_SHOP } from '../src/net/rpc.js';
import { decorModel } from '../src/decor.js';
import { zfights, describe } from './zfight.mjs';

const fullDex = () => Object.fromEntries(Object.keys(SPECIES).map((sp) => [sp, allPhenotypes(sp).map((p) => p.key)]));

test('0.18 보상: 다 모았을 때만, 한 번만', () => {
  assert.deepEqual(newAwards({ dex: {}, fishLog: {}, fashionWins: {} }), []);
  const dex = { sheep: allPhenotypes('sheep').map((p) => p.key) };
  assert.deepEqual(newAwards({ dex }).map((a) => a.key), ['sp_sheep']);
  assert.deepEqual(newAwards({ dex }, { sp_sheep: 1 }), []);
  const all = newAwards({ dex: fullDex(), fishLog: Object.fromEntries(FISH.map((f) => [f.id, 1])), fashionWins: Object.fromEntries(THEME_IDS.map((t) => [t, 1])) }).map((a) => a.key);
  for (const k of ['dex_all', 'fish_all', 'fashion_all']) assert.ok(all.includes(k), k);
  assert.equal(all.length, Object.keys(SPECIES).length + 3);
  // 하나라도 빠지면 안 된다
  const w = Object.fromEntries(THEME_IDS.slice(1).map((t) => [t, 3]));
  assert.ok(!newAwards({ fashionWins: w }).some((a) => a.key === 'fashion_all'));
  assert.deepEqual(AWARD.fashion_all.prog({ fashionWins: w }), [THEME_IDS.length - 1, THEME_IDS.length]);
});

test('0.18 보상 장식: 블록·이름·그림이 있고, 사고팔 수 없고, 깜빡이지 않는다', () => {
  for (const id of AWARD_DECOR) {
    const it = ITEMS[id];
    assert.ok(it && it.kind === 'block' && it.unique && it.desc, id);
    const bd = BLOCKS[it.block];
    assert.ok(bd && bd.decor && bd.drop === id, id);
    assert.equal(PRICES[id], undefined, id + ' 팔 수 없다');
    assert.ok(!ALL_SHOP.some((s) => s.id === id), id + ' 살 수 없다');
    for (const r of [0, 1, 2, 3]) {
      const m = decorModel(bd.decor, r);
      assert.ok(m, id);
      m.anim && m.anim(1.3, 0.016);
      assert.deepEqual(describe(zfights(m.root)), [], `${id} ${r}`);
    }
  }
  for (const a of AWARDS) for (const k of Object.keys(a.reward.items || {})) assert.ok(ITEMS[k], k);
});

import { makeSky, nearSky, SKY, skyOk } from '../src/delivery.js';
import { Board } from '../src/board.js';
import { rng } from '../src/util.js';
import { RPC, decodeArgs } from '../src/net/rpc.js';

test('0.18 하늘 배달: 하늘 높이, 고향섬에서 멀리, 저장해도 그대로', () => {
  const r = rng(7);
  for (let i = 0; i < 200; i++) {
    const o = makeSky(r, i);
    assert.ok(skyOk(o) && o.reward > 0 && o.n > 0);
    assert.ok(o.pos[1] >= SKY.Y[0] && o.pos[1] <= SKY.Y[1] + 1, 'y');
    const dd = Math.hypot(o.pos[0] - 64.5, o.pos[2] - 64.5);
    assert.ok(dd >= SKY.MIN_D - 1 && dd <= SKY.MAX_D + 1, 'distance ' + dd);
    assert.ok(nearSky(o, [o.pos[0], o.pos[1] - 0.8, o.pos[2]]) && !nearSky(o, [o.pos[0], o.pos[1] - 10, o.pos[2]]));
  }
  const b = new Board();
  b.update(3, { tamed: {}, adults: {}, colors: {}, best: {}, dex: {} }, rng(1));
  assert.equal(b.sky.length, SKY.N);
  const b2 = Board.from(JSON.parse(JSON.stringify(b.toJSON())));
  assert.deepEqual(b2.sky, b.sky);
  // 예전 저장 파일 (하늘 배달 없음): 같은 날이어도 채운다
  const old = Board.from({ ...b.toJSON(), sky: undefined });
  old.update(3, { tamed: {}, adults: {}, colors: {}, best: {}, dex: {} }, rng(2));
  assert.equal(old.sky.length, SKY.N);
  const g = { board: b2 };
  assert.deepEqual(decodeArgs(g, RPC.deliverSky, [b2.sky[1].id]), [b2.sky[1]]);
  assert.equal(decodeArgs(g, RPC.deliverSky, [9999]), null);
});
