// 0.14.1: 기본 물건 설명
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS } from '../src/items.js';

test('팔 수 있거나 놓을 수 있는 물건은 모두 설명이 있다', () => {
  const none = Object.entries(ITEMS).filter(([, it]) => !it.desc).map(([id]) => id);
  assert.deepEqual(none, []);
});
