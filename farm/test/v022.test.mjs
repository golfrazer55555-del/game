import { test } from 'node:test';
import assert from 'node:assert/strict';
import { B, BLOCKS, setIce } from '../src/blocks.js';
import { ITEMS } from '../src/items.js';
import { PRICES } from '../src/config.js';
import { fishTable, fishRoll, FISH, FISHING } from '../src/fishing.js';
import { Board, EVENT_LOG_MAX } from '../src/board.js';
import { AWARD_DECOR } from '../src/awards.js';
import { ALL_SHOP, PROTO } from '../src/net/rpc.js';
import { decorModel } from '../src/decor.js';
import { zfights, describe } from './zfight.mjs';

test('0.22 경매장은 걸어서 지나가는 문 (막히지 않는 장식), 구름 문도', () => {
  for (const id of [B.AUCTION, B.CLOUD_GATE]) {
    assert.equal(BLOCKS[id].solid, false);
    assert.ok(BLOCKS[id].decor);
  }
  assert.equal(BLOCKS[B.AUCTION].decor, 'aucgate');
  assert.equal(BLOCKS[B.AUCTION].drop, 'auction_hall');
  for (const r of [0, 1, 2, 3]) {
    const m = decorModel('aucgate', r);
    m.anim && m.anim(1.3, 0.016);
    assert.deepEqual(describe(zfights(m.root)), [], `aucgate ${r}`);
  }
});

test('0.22 겨울 얼음: 물이 얼면 막히고, 풀리면 다시 물', () => {
  assert.equal(BLOCKS[B.WATER].solid, false);
  assert.equal(setIce(true), true);
  assert.equal(BLOCKS[B.WATER].solid, true);
  assert.equal(BLOCKS[B.WATER].name, '얼음');
  assert.equal(setIce(true), false, '이미 얼었으면 바뀌지 않는다');
  assert.equal(setIce(false), true);
  assert.equal(BLOCKS[B.WATER].solid, false);
  assert.equal(BLOCKS[B.WATER].name, '물');
});

test('0.22 얼음낚시: 산천어는 얼음 구멍으로만, 겨울 물고기가 더 잘 문다', () => {
  const ids = (ctx) => fishTable(ctx).map(([f]) => f.id);
  assert.ok(ITEMS.fish_masu && PRICES.fish_masu > 0);
  assert.ok(!ids({ season: 'winter' }).includes('fish_masu'));
  assert.ok(ids({ season: 'winter', ice: true }).includes('fish_masu'));
  assert.ok(!ids({ season: 'summer', ice: true }).includes('fish_masu'), '겨울에만');
  const wOf = (ctx, id) => fishTable(ctx).find(([f]) => f.id === id)[1];
  assert.equal(wOf({ season: 'winter', ice: true }, 'fish_smelt'), wOf({ season: 'winter' }, 'fish_smelt') * FISHING.ICE_MUL);
  assert.equal(wOf({ season: 'winter', ice: true }, 'fish_crucian'), wOf({ season: 'winter' }, 'fish_crucian'));
  assert.ok(fishRoll(0.5, { season: 'winter', ice: true }));
  assert.ok(FISH.find((f) => f.id === 'fish_masu').ice);
  assert.ok(FISHING.HOLE_DAYS > 0);
});

test('0.22 기념 대회 기록과 기념 트로피', () => {
  const it = ITEMS.event_trophy;
  assert.ok(it && it.kind === 'block' && BLOCKS[it.block].decor === 'evtrophy' && BLOCKS[it.block].drop === 'event_trophy');
  assert.equal(PRICES.event_trophy, undefined, '팔 수 없다');
  assert.ok(!ALL_SHOP.some((s) => s.id === 'event_trophy'), '살 수 없다');
  assert.ok(AWARD_DECOR.includes('event_trophy'));
  for (const r of [0, 1, 2, 3]) assert.deepEqual(describe(zfights(decorModel('evtrophy', r).root)), [], `evtrophy ${r}`);

  const mk = (key) => ({ key, ev: 'christmas', name: '크리스마스', icon: '🎄', theme: 'size', rivals: [{ name: 'x', score: 50 }, { name: 'y', score: 40 }, { name: 'z', score: 30 }], entered: null, until: 9 });
  const b = new Board();
  const strong = { id: 1, name: '음매', tamed: true, age: 1, species: 'cow', genes: { size: 0.99, yld: 0.99, temper: 0.99 }, ph: { crare: 4, pattern: 'T', label: '별빛 소' } };
  b.evContest = mk('christmas-2026');
  b.evContest.rivals = [{ name: 'x', score: 1 }, { name: 'y', score: 1 }, { name: 'z', score: 1 }];
  const res = b.enterEvent(strong);
  assert.equal(res.place, 1);
  assert.equal(res.reward.items.trophy_christmas, 1, '1등은 그 행사 트로피 (0.23)');
  assert.equal(b.evWins.length, 1);
  assert.equal(b.evWins[0].place, 1); assert.equal(b.evWins[0].animal, '음매'); assert.equal(b.evWins[0].key, 'christmas-2026');
  // 4등은 트로피 없이 기록만
  b.evContest = mk('chuseok-2026');
  b.evContest.rivals = [{ name: 'x', score: 999 }, { name: 'y', score: 998 }, { name: 'z', score: 997 }];
  const r2 = b.enterEvent(strong);
  assert.equal(r2.place, 4); assert.ok(!Object.keys(r2.reward.items).some((k) => k.includes('trophy')));
  assert.deepEqual(b.evWins.map((w) => w.place), [4, 1], '새것부터');
  // 저장해도 남고, 너무 많으면 오래된 것부터 버린다
  const b2 = Board.from(JSON.parse(JSON.stringify(b.toJSON())));
  assert.deepEqual(b2.evWins.map((w) => w.key), ['chuseok-2026', 'christmas-2026']);
  assert.deepEqual(Board.from({}).evWins, []);
  const many = Array.from({ length: EVENT_LOG_MAX + 5 }, (_, i) => ({ key: 'k-' + i, place: 1 }));
  assert.equal(Board.from({ evWins: many }).evWins.length, EVENT_LOG_MAX);
  assert.equal(Board.from({ evWins: [{ key: 3 }, null] }).evWins.length, 0, '이상한 기록은 버린다');
});

test('0.22 판 번호', () => { assert.ok(PROTO >= 17); });
