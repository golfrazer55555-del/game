// 0.14: 옷 색 · 등·발 자리 · 꾸미기 대회 · 마을 건물 옮기기
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEAR, WEAR_SLOTS, PALETTE, cleanDye, wearColor, wearHead, wearBack } from '../src/wear.js';
import { THEMES, THEME_IDS, FASHION, fashionScore, fashionRound, daysToFashion, makeFashion, fashionReward, themeHint } from '../src/fashion.js';
import { Board } from '../src/board.js';
import { ITEMS } from '../src/items.js';
import { B, BLOCKS } from '../src/blocks.js';
import { PRICES, SHOP_WEAR } from '../src/config.js';
import { RPC, PROTO } from '../src/net/rpc.js';
import { rng } from '../src/util.js';

test('옷 자리는 머리·목·등·발, 등·발 옷이 상점에 있다', () => {
  assert.deepEqual(Object.keys(WEAR_SLOTS), ['head', 'neck', 'back', 'feet']);
  for (const sl of ['back', 'feet']) assert.ok(SHOP_WEAR.filter((e) => WEAR[e.id].slot === sl).length >= 2, sl);
});

test('물감: 물들일 수 있는 것만, 입은 자리만', () => {
  assert.equal(PALETTE.length, 12);
  assert.deepEqual(cleanDye({ head: 3, neck: 99, back: 2 }, { head: 'hat_straw', neck: 'scarf', back: 'balloons' }), { head: 3 });
  assert.equal(cleanDye({ head: 3 }, undefined), undefined);
  assert.equal(wearColor('scarf', 5), 5);
  assert.equal(wearColor('scarf', undefined), WEAR.scarf.c);
  assert.equal(wearColor('halo', 5), WEAR.halo.c, '대회 상품은 물들일 수 없다');
  // 물들이면 색이 바뀐다
  const cols = (dye) => { const c = []; wearHead('ribbon', 'pig', (...a) => c.push(a[6]), dye); return c; };
  assert.notDeepEqual(cols(undefined), cols(5));
  assert.ok(cols(5).includes(PALETTE[5].hex));
});

test('꾸미기 대회: 가끔 열리고 사흘 동안', () => {
  const open = [];
  for (let d = 0; d < 30; d++) if (fashionRound(d) >= 0) open.push(d);
  assert.ok(open.length >= 10 && open.length <= 18, JSON.stringify(open));
  assert.ok(!open.includes(0) && !open.includes(1), '처음 이틀은 안 열린다');
  for (let d = 0; d < 30; d++) if (fashionRound(d) < 0) assert.ok(fashionRound(d + daysToFashion(d)) >= 0, `${d}`);
});

test('꾸미기 대회: 주제에 어울릴수록 점수가 높다', () => {
  const mk = (wear, dye, color = 'W') => ({ tamed: true, age: 1, affection: 80, wear, dye, ph: { color } });
  const none = fashionScore('winter', mk(undefined));
  const one = fashionScore('winter', mk({ neck: 'scarf' }));
  const good = fashionScore('winter', mk({ neck: 'scarf', back: 'cape', feet: 'boots', head: 'hat_straw' }));
  const goodColor = fashionScore('winter', mk({ neck: 'scarf', back: 'cape', feet: 'boots' }, { neck: 9, back: 5, feet: 9 }));
  const wrong = fashionScore('winter', mk({ head: 'party_hat', back: 'saddle', neck: 'bowtie' }));
  assert.ok(none.score < one.score && one.score < goodColor.score, `${none.score} ${one.score} ${goodColor.score}`);
  assert.ok(wrong.score < one.score, `안 어울리는 옷 ${wrong.score}`);
  assert.ok(goodColor.color > 0);
  assert.ok(good.off > 0, '밀짚모자는 겨울에 안 어울린다');
  // 각 주제마다 상점 옷만으로 80점 넘게 만들 수 있다
  for (const t of THEME_IDS) {
    const T = THEMES[t], wear = {}, dye = {};
    for (const [id, w] of Object.entries(T.items).sort((a, b) => b[1] - a[1])) {
      if (WEAR[id].unique || wear[WEAR[id].slot]) continue;
      wear[WEAR[id].slot] = id; dye[WEAR[id].slot] = T.colors[0];
    }
    const sc = fashionScore(t, mk(wear, dye, T.animal[0]));
    assert.ok(sc.score >= 80, `${t} ${sc.score} ${JSON.stringify(wear)}`);
    assert.ok(WEAR[T.prize] && WEAR[T.prize].unique, t);
    assert.ok(themeHint(t).items.length >= 3);
  }
});

test('꾸미기 대회: 1등은 돈으로 살 수 없는 상품', () => {
  for (const t of THEME_IDS) {
    const r = fashionReward(t, 1);
    assert.equal(r.items[THEMES[t].prize], 1);
    assert.ok(!PRICES[THEMES[t].prize] && !SHOP_WEAR.some((e) => e.id === THEMES[t].prize));
    assert.ok(!fashionReward(t, 2).items[THEMES[t].prize]);
  }
  const prizes = new Set(THEME_IDS.map((t) => THEMES[t].prize));
  assert.equal(prizes.size, THEME_IDS.length, '주제마다 다른 상품');
});

test('게시판: 꾸미기 대회 열기·나가기·저장', () => {
  const b = new Board();
  const day = 10; // 10 % 5 = 0 → 열림
  b.update(day, { adults: { chicken: 1 } }, rng(4));
  assert.ok(b.fashion && b.fashion.round === fashionRound(day) && b.fashionNew);
  const theme = b.fashion.theme, T = THEMES[theme];
  const wear = {};
  for (const [id] of Object.entries(T.items).sort((x, y) => y[1] - x[1])) if (!wear[WEAR[id].slot]) wear[WEAR[id].slot] = id;
  const a = { id: 3, name: '꼬꼬', tamed: true, age: 1, affection: 100, wear, dye: Object.fromEntries(Object.keys(wear).map((k) => [k, T.colors[0]])), ph: { color: T.animal[0], label: '흰 닭' } };
  b.fashion.rivals = b.fashion.rivals.map((r) => ({ ...r, score: 30 }));
  const res = b.enterFashion(a, day);
  assert.equal(res.place, 1);
  assert.equal(res.reward.items[T.prize], 1);
  assert.equal(b.enterFashion(a, day), null, '한 번만');
  const c = Board.from(JSON.parse(JSON.stringify(b.toJSON())));
  assert.equal(c.fashion.entered.place, 1);
  assert.equal(c.fashionWins[theme], 1);
  // 대회가 끝난 날에는 나갈 수 없다
  const d = new Board(); d.update(10, {}, rng(1));
  assert.equal(d.enterFashion(a, 13), null);
  // 다음 대회는 다른 주제
  const f2 = makeFashion(3, rng(9), 0, theme);
  assert.notEqual(f2.theme, theme);
});

test('마을 건물: 캐면 아이템, 놓으면 블록 (팔 수 없다)', () => {
  for (const [b, id] of [[B.SHIPBOX, 'shipbox'], [B.BOARD, 'board'], [B.AUCTION, 'auction_hall'], [B.MILL, 'mill_house']]) {
    assert.ok(BLOCKS[b].hard < 10, id);
    assert.equal(BLOCKS[b].drop, id);
    assert.equal(ITEMS[id].kind, 'block');
    assert.equal(ITEMS[id].block, b);
    assert.ok(!PRICES[id], `${id} 팔 수 없다`);
  }
});

test('같이하기 0.14: 물들이기·꾸미기 대회 부탁, 판 번호', () => {
  assert.deepEqual(RPC.dyeWear, ['animal', 'str', 'int']);
  assert.deepEqual(RPC.enterFashion, ['animal']);
  assert.ok(PROTO >= 11);
  assert.ok(FASHION.EVERY > FASHION.DAYS);
  const boxes = []; wearBack('balloons', 'cow', false, (...x) => boxes.push(x));
  assert.ok(boxes.length > 3);
});
