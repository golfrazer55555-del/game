import { test } from 'node:test';
import assert from 'node:assert/strict';
import { B, BLOCKS, EV_TROPHY } from '../src/blocks.js';
import { ITEMS } from '../src/items.js';
import { PRICES } from '../src/config.js';
import { EVENTS } from '../src/season.js';
import { Board } from '../src/board.js';
import { AWARD_DECOR } from '../src/awards.js';
import { ALL_SHOP, RPC, PROTO } from '../src/net/rpc.js';
import { decorModel } from '../src/decor.js';
import { zfights, describe } from './zfight.mjs';

test('0.23 행사마다 다른 기념 트로피', () => {
  assert.deepEqual([...EV_TROPHY].sort(), EVENTS.map((e) => e.id).sort(), '모든 행사에 트로피');
  const ids = new Set();
  for (const ev of EV_TROPHY) {
    const id = 'trophy_' + ev, it = ITEMS[id];
    assert.ok(it && it.kind === 'block' && it.unique, id);
    const bd = BLOCKS[it.block];
    assert.ok(bd && bd.decor === 'evtrophy_' + ev && bd.drop === id, id);
    assert.ok(it.block > 71 && it.block < 256 && !ids.has(it.block)); ids.add(it.block);
    assert.equal(PRICES[id], undefined); assert.ok(!ALL_SHOP.some((s) => s.id === id)); assert.ok(AWARD_DECOR.includes(id));
    for (const r of [0, 1, 2, 3]) {
      const m = decorModel(bd.decor, r);
      m.anim && m.anim(1.3, 0.016);
      assert.deepEqual(describe(zfights(m.root)), [], `${id} ${r}`);
    }
  }
  // 1등은 그 행사 트로피
  const b = new Board();
  b.evContest = { key: 'halloween-2026', ev: 'halloween', name: '할로윈', icon: '🎃', theme: 'size', rivals: [{ name: 'x', score: 1 }, { name: 'y', score: 1 }, { name: 'z', score: 1 }], entered: null, until: 9 };
  const a = { id: 1, name: '호박', tamed: true, age: 1, species: 'cow', genes: { size: 0.99, yld: 0.99, temper: 0.99 }, ph: { crare: 0, label: '소' } };
  const r = b.enterEvent(a);
  assert.equal(r.place, 1); assert.equal(r.reward.items.trophy_halloween, 1); assert.ok(!r.reward.items.event_trophy);
});

test('0.23 모두 기다리기 RPC, 판 번호', () => {
  assert.ok(RPC.stayAll);
  assert.ok(PROTO >= 18);
});

test('0.23 황금·무지개 동상: 빛 테두리 없이 칠하고, 깜빡이지 않는다', () => {
  for (const k of ['gold', 'rainbow']) for (const r of [0, 1, 2, 3]) {
    const m = decorModel(k, r);
    m.anim && m.anim(1.3, 0.016); m.anim && m.anim(2.6, 0.016);
    let aura = 0; m.root.traverse((o) => { if (o.userData.aura) aura++; });
    assert.equal(aura, 0, k);
    assert.deepEqual(describe(zfights(m.root)), [], `${k} ${r}`);
  }
});
