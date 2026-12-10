// 0.12: 돌연변이가 물려받은 귀한 색을 지우지 않는다 (네잎클로버·은하수 네잎클로버)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { breed, wild, CLOVER4 } from '../src/genetics.js';
import { rng } from '../src/util.js';
import { PROTO } from '../src/net/rpc.js';

const N = 6000;
function rate(A, B, opts, seed) {
  const r = rng(seed);
  let show = 0;
  for (let i = 0; i < N; i++) { const c = breed('chicken', A, B, r, opts).color; if (c[0] === 'I' && c[1] === 'I') show++; }
  return show / N;
}
const base = wild('chicken', rng(1));
const par = (c) => ({ ...base, color: c });

test('은하수 닭끼리: 무엇을 먹여도 새끼는 모두 은하수', () => {
  const II = par(['I', 'I']);
  for (const opts of [{}, { mutation: 11 }, { mutation: 41, odds: CLOVER4.clover4_galaxy.odds }, { mutation: 17, odds: CLOVER4.clover4_gold.odds }]) assert.equal(rate(II, II, opts, 3), 1, JSON.stringify(opts));
});

test('숨은 은하수끼리: 먹이 없음 ≤ 네잎클로버 < 은하수 네잎클로버', () => {
  const IW = par(['I', 'W']);
  const none = rate(IW, IW, {}, 5), c4 = rate(IW, IW, { mutation: 11 }, 6), gal = rate(IW, IW, { mutation: 41, odds: CLOVER4.clover4_galaxy.odds }, 7);
  assert.ok(c4 > none - 0.02, `네잎클로버가 은하수를 지우지 않는다 (${none} → ${c4})`);
  assert.ok(gal > c4 + 0.03, `은하수 네잎클로버가 더 잘 (${c4} → ${gal})`);
  assert.ok(none > 0.2 && none < 0.3, '4마리 중 1마리꼴');
});

test('돌연변이는 더 흔한 색으로 바꾸지 않는다 (황금은 흰색이 되지 않음)', () => {
  const r = rng(9);
  const GG = par(['G', 'G']);
  for (let i = 0; i < 3000; i++) {
    const c = breed('chicken', GG, GG, r, { mutation: 30 }).color;
    for (const k of c) assert.ok(!['W', 'B', 'K', 'L'].includes(k), k);
  }
});

test('같이하기 판 번호', () => { assert.ok(PROTO >= 9); });
