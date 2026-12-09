// 0.10: 새 감정 표현·포즈, 물건 주기, 사진첩 테두리, 같이하기 판 번호
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { EMOTES, EMOTE, EMOTE_KEYS, EMOTE_KEY_NAMES, ART, emotePose } from '../src/emotes.js';
import { Inventory, moveItems, ITEMS } from '../src/items.js';
import { RPC, PROTO, decodeArgs } from '../src/net/rpc.js';
import { FRAMES, FRAME, ALBUM_MAX, photoFileName } from '../src/album.js';

test('감정 표현 12가지: 키·그림·몸짓이 모두 있다', () => {
  assert.equal(EMOTES.length, 12);
  assert.equal(EMOTE_KEYS.length, 12);
  assert.equal(EMOTE_KEY_NAMES.length, 12);
  assert.equal(new Set(EMOTE_KEYS).size, 12);
  for (const id of ['peace', 'cheer', 'bow', 'sit']) assert.ok(EMOTE[id], id);
  for (const e of EMOTES) {
    const art = ART[e.id];
    assert.equal(art.length, 12, e.id);
    for (const row of art) assert.equal(row.length, 12, `${e.id}: ${row}`);
  }
  const part = () => new THREE.Object3D();
  const a = { armL: part(), armR: part(), legL: part(), legR: part(), head: part(), upper: part(), person: part(), legH: 0.7 };
  // 앉기: 몸이 다리 길이만큼 내려가고 다리가 앞으로
  const bob = emotePose(a, 'sit', 1);
  assert.ok(bob < -0.5 && bob > -0.7);
  assert.ok(a.legL.rotation.x > 1.2);
  // 꾸벅 인사: 숙였다가 다시 선다
  emotePose(a, 'bow', 1); const down = a.upper.rotation.x;
  emotePose(a, 'bow', 2.3); const up = a.upper.rotation.x;
  assert.ok(Math.abs(down) > 0.5 && Math.abs(up) < 0.05);
});

test('물건 주기: 들어가는 만큼만 옮긴다', () => {
  const A = new Inventory(), B = new Inventory();
  A.add('wheat', 30);
  assert.equal(moveItems(A, B, 0, 10), 10);
  assert.equal(A.count('wheat'), 20); assert.equal(B.count('wheat'), 10);
  assert.equal(moveItems(A, B, 0, 999), 20);
  assert.equal(A.slots[0], null); assert.equal(B.count('wheat'), 30);
  assert.equal(moveItems(A, B, 0, 1), 0, '빈 칸');
  assert.equal(moveItems(A, B, 3, -2), 0);
  // 받는 가방이 꽉 찼으면 조금만 (또는 하나도) 못 간다
  const F = new Inventory();
  for (let i = 0; i < F.size; i++) F.slots[i] = { id: 'planks', n: ITEMS.planks.stack };
  F.slots[0] = { id: 'egg', n: ITEMS.egg.stack - 2 };
  const C = new Inventory(); C.add('egg', 5);
  assert.equal(moveItems(C, F, 0, 5), 2);
  assert.equal(C.count('egg'), 3);
  assert.equal(moveItems(C, F, 0, 3), 0);
});

test('같이하기: 주기 부탁의 꼴과 판 번호', () => {
  assert.ok(PROTO >= 7);
  assert.deepEqual(RPC.giftItem, ['str', 'int', 'int']);
  assert.deepEqual(RPC.giftCoins, ['str', 'int']);
  assert.deepEqual(decodeArgs({}, RPC.giftItem, ['p2', '3', 5.4]), ['p2', 3, 5]);
  assert.deepEqual(decodeArgs({}, RPC.giftCoins, ['p2', 'x']), ['p2', 0]);
});

test('사진첩: 테두리 목록과 파일 이름', () => {
  assert.ok(FRAMES.length >= 5);
  assert.equal(new Set(FRAMES.map((f) => f.id)).size, FRAMES.length);
  assert.ok(FRAME.band && FRAME.none);
  assert.ok(ALBUM_MAX >= 30);
  assert.match(photoFileName(new Date(2026, 11, 9, 15, 30, 5).getTime()), /^cloudisle-20261209-153005\.png$/);
});
