import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, chunkId, chunkXYZ, chunkOk, X0, X1, Z0, Z1 } from '../src/world.js';
import { WORLD } from '../src/config.js';
import { B } from '../src/blocks.js';
import { bytesToB64 } from '../src/util.js';
import { meshChunk } from '../src/mesher.js';

test('0.19 넓은 세계: 고향섬에서 사방으로 250칸쯤, 음수 좌표', () => {
  assert.ok(64 - X0 >= 250 && X1 - 64 >= 250 && 64 - Z0 >= 250 && Z1 - 64 >= 250);
  const w = new World();
  for (const [x, z] of [[-150, -150], [300, 300], [-191, 319], [0, 0]]) {
    assert.ok(w.set(x, 20, z, B.DIRT), `${x},${z}`);
    assert.equal(w.get(x, 20, z), B.DIRT);
    assert.deepEqual(w.xyz(w.idx(x, 20, z)), [x, 20, z]);
  }
  assert.ok(!w.set(X0 - 1, 20, 0, B.DIRT) && !w.set(X1, 20, 0, B.DIRT), '세계 끝');
  // 청크 번호 ↔ 좌표
  for (const c of [[-12, 0, -12], [19, 3, 19], [0, 1, 0], [-1, 2, 5]]) { assert.ok(chunkOk(...c)); assert.deepEqual(chunkXYZ(chunkId(...c)), c); }
  assert.ok(!chunkOk(-13, 0, 0) && !chunkOk(20, 0, 0));
  // 음수 쪽 경계 블록은 옆 청크도 다시 그린다
  w.dirty.clear(); w.set(-16, 20, 5, B.STONE);
  assert.ok(w.dirty.has(chunkId(-1, 1, 0)) && w.dirty.has(chunkId(-2, 1, 0)));
  // 같이하기 청크·저장
  w.plant(-150, 21, -150, 'wheat', 2);
  const pk = JSON.parse(JSON.stringify(w.packChunks([chunkId(-10, 1, -10)])));
  const w2 = new World(); for (const e of pk) w2.unpackChunk(e);
  assert.equal(w2.get(-150, 20, -150), B.DIRT); assert.equal(w2.crop(-150, 21, -150).stage, 2);
  const w3 = new World(); w3.load(JSON.parse(JSON.stringify(w.serialize())));
  assert.equal(w3.get(300, 20, 300), B.DIRT); assert.equal(w3.crop(-150, 21, -150).kind, 'wheat');
  // 그림: 음수 청크도 그린다
  const m = meshChunk(w3, -10, 1, -10);
  assert.ok(m.solid.n > 0);
});

test('0.19 예전(128×128) 저장 파일을 같은 자리에 옮겨 읽는다', () => {
  const SX = 128, SY = 64, SZ = 128;
  const old = new Uint8Array(SX * SY * SZ);
  const oi = (x, y, z) => (y * SZ + z) * SX + x;
  old[oi(64, 30, 64)] = B.GRASS; old[oi(10, 25, 120)] = B.CHEST; old[oi(127, 29, 0)] = B.FARM; old[oi(127, 30, 0)] = B.CROP;
  const out = []; let i = 0;
  while (i < old.length) { const v = old[i]; let n = 1; while (i + n < old.length && old[i + n] === v) n++; out.push(v); let k = n; while (k >= 0x80) { out.push((k & 0x7f) | 0x80); k >>>= 7; } out.push(k); i += n; }
  const save = { blocks: bytesToB64(Uint8Array.from(out)), crops: [[oi(127, 30, 0), 'carrot', 1, 5]], chests: [[oi(10, 25, 120), [{ id: 'wheat', n: 3 }]]], wet: [], troughs: [], facing: [] };
  const w = new World(); w.load(save);
  assert.equal(w.get(64, 30, 64), B.GRASS); assert.equal(w.get(10, 25, 120), B.CHEST); assert.equal(w.get(127, 29, 0), B.FARM);
  assert.equal(w.crop(127, 30, 0).kind, 'carrot');
  assert.equal(w.chests.get(w.idx(10, 25, 120)).count('wheat'), 3);
  assert.ok(w.farms.has(w.idx(127, 29, 0)));
  // 다시 저장하면 새 크기
  assert.deepEqual(w.serialize().dims, [WORLD.SX, WORLD.SY, WORLD.SZ, WORLD.OX, WORLD.OZ]);
});
