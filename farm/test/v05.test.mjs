// 0.5: 같이하기 가방 따로, 채팅
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Inventory, starterInventory, STARTER, SLOTS } from '../src/items.js';
import { cleanChat, CHAT_MAX, PROTO } from '../src/net/rpc.js';

test('채팅 글 다듬기: 줄바꿈·제어 문자를 빼고 80자까지', () => {
  assert.equal(cleanChat('  안녕\n하세요\t!  '), '안녕 하세요 !');
  assert.equal(cleanChat(null), '');
  assert.equal(cleanChat(12), '12');
  assert.equal(cleanChat('‮거꾸로​'), '거꾸로');
  assert.equal(cleanChat('가'.repeat(200)).length, CHAT_MAX);
  // 이모지가 반으로 잘리지 않는다
  const em = cleanChat('🐑'.repeat(100));
  assert.equal(Array.from(em).length, CHAT_MAX);
  assert.ok(!/[\ud800-\udbff]$/.test(em));
  // 화면에는 글자로만 넣으므로 꺾쇠는 그대로 둔다
  assert.equal(cleanChat('<3'), '<3');
  assert.ok(PROTO >= 2, '0.4 앱과는 같이할 수 없다 (가방을 함께 쓰던 판)');
});

test('가방 따로: 처음 받는 물건과 사람마다 저장한 가방', () => {
  const a = starterInventory(), b = starterInventory();
  for (const [id, n] of STARTER) assert.equal(a.count(id), n);
  a.remove('planks', 10);
  assert.equal(a.count('planks'), 14);
  assert.equal(b.count('planks'), 24, '다른 사람 가방은 그대로');
  // 저장했다 불러도 그대로 (늘린 가방 크기도)
  a.grow(SLOTS + 9); a.add('wheat', 5); a.sel = 3;
  const back = Inventory.from(JSON.parse(JSON.stringify(a.toJSON())), SLOTS + 9);
  assert.equal(back.size, SLOTS + 9);
  assert.equal(back.count('wheat'), 5);
  assert.equal(back.sel, 3);
});

test('0.6 돌연변이: 은하수는 희귀 동물끼리 짝지을 때만, 새 색마다 생산물·양털·블록이 있다', async () => {
  const { breed, SPECIES: SP, productOf, MUTANTS } = await import('../src/genetics.js');
  const { ITEMS: IT } = await import('../src/items.js');
  const { BLOCKS } = await import('../src/blocks.js');
  const { PRICES } = await import('../src/config.js');
  const { rng } = await import('../src/util.js');
  const r = rng(11);
  const a = { color: ['W', 'W'], pattern: ['N', 'N'], size: 0.5, yld: 0.5, temper: 0.5 };
  const count = (opts) => { const n = {}; for (let i = 0; i < 20000; i++) for (const k of breed('sheep', a, a, r, opts).color) n[k] = (n[k] || 0) + 1; return n; };
  const plain = count({ mutation: 20 });
  assert.ok(!plain.I, '보통 짝짓기에서는 은하수가 나오지 않는다');
  for (const k of ['G', 'V', 'Y', 'R', 'E', 'Q', 'D', 'X']) assert.ok(plain[k] > 0, k);
  assert.ok(plain.G > plain.V && plain.V > plain.R && plain.R > plain.X, JSON.stringify(plain));
  const boosted = count({ mutation: 20, rareBoost: true });
  assert.ok(boosted.I > 0, '희귀 동물끼리면 은하수가 나온다');
  for (const sp in SP) for (const m of MUTANTS) {
    const id = productOf(sp, m.k);
    assert.ok(IT[id] && PRICES[id] > 0, `${sp} ${m.k} ${id}`);
  }
  for (const m of MUTANTS) {
    const c = m.k.toLowerCase();
    assert.ok(IT['woolblock_' + c] && BLOCKS[IT['woolblock_' + c].block], c);
    assert.ok(PRICES['wool_' + c] > PRICES.wool_p, c);
  }
});
