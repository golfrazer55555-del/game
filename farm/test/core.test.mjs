import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/world.js';
import { B } from '../src/blocks.js';
import { generate, ISLANDS, randomSpot } from '../src/terrain.js';
import { meshChunk } from '../src/mesher.js';
import { findPath, moveBody, standable } from '../src/physics.js';
import { breed, wild, phenotype, validGenes, SPECIES, allPhenotypes } from '../src/genetics.js';
import { rng } from '../src/util.js';
import { Inventory } from '../src/items.js';

test('블록 하나는 면 6개', () => {
  const w = new World();
  w.set(5, 5, 5, B.STONE);
  const m = meshChunk(w, 0, 0, 0);
  assert.equal(m.solid.n, 24);
  assert.equal(m.solid.idx.length, 36);
});

test('맞붙은 두 블록은 사이 면을 그리지 않는다', () => {
  const w = new World();
  w.set(5, 5, 5, B.STONE); w.set(6, 5, 5, B.DIRT);
  assert.equal(meshChunk(w, 0, 0, 0).solid.n, 40);
});

test('세계 저장과 불러오기', () => {
  const w = new World();
  generate(w, 7);
  w.plant(64, 40, 64, 'wheat', 2);
  w.set(64, 39, 64, B.FARM);
  w.water(64, 39, 64, 10);
  const s = JSON.parse(JSON.stringify(w.serialize()));
  const w2 = new World();
  w2.load(s);
  assert.deepEqual(w2.blocks, w.blocks);
  assert.equal(w2.crop(64, 40, 64).stage, 2);
  assert.equal(w2.get(64, 39, 64), B.FARM_WET);
});

test('젖은 밭에서만 작물이 자라고, 밭은 마른다', () => {
  const w = new World();
  w.set(1, 1, 1, B.FARM); w.plant(1, 2, 1, 'wheat');
  w.set(3, 1, 1, B.FARM); w.plant(3, 2, 1, 'wheat');
  w.water(1, 1, 1, 0);
  for (let t = 0; t < 200; t++) w.tick(1, t);
  assert.equal(w.crop(1, 2, 1).stage, 3);
  assert.equal(w.crop(3, 2, 1).stage, 0);
  w.tick(1, 10000);
  assert.equal(w.get(1, 1, 1), B.FARM);
});

test('섬이 생기고 동물이 설 자리가 있다', () => {
  const w = new World();
  const info = generate(w, 1234);
  assert.ok(w.solidAt(Math.floor(info.spawn[0]), info.spawn[1] - 1, Math.floor(info.spawn[2])));
  const r = rng(3);
  for (const is of ISLANDS) {
    const [x, y, z] = randomSpot(w, is, r);
    assert.ok(standable(w, Math.floor(x), y, Math.floor(z), 1), is.id);
  }
});

test('길찾기: 다리를 건너고, 길이 없으면 가까운 곳까지', () => {
  const w = new World();
  for (let x = 0; x < 30; x++) for (let z = 0; z < 5; z++) if (x < 10 || x > 20 || z === 2) w.set(x, 10, z, B.STONE);
  const p = findPath(w, [2, 11, 2], [25, 11, 2], 1, 2000, 0.5);
  assert.deepEqual(p.at(-1), [25, 11, 2]);
  for (const [x, y, z] of p) assert.ok(standable(w, x, y, z, 1));
  w.set(15, 10, 2, B.AIR);
  const p2 = findPath(w, [2, 11, 2], [25, 11, 2], 1, 2000, 0.5);
  assert.equal(p2.at(-1)[0], 14);
});

test('몸은 바닥에 서고 벽에 막힌다', () => {
  const w = new World();
  for (let x = 0; x < 10; x++) for (let z = 0; z < 10; z++) w.set(x, 5, z, B.STONE);
  w.set(6, 6, 5, B.STONE); w.set(6, 7, 5, B.STONE);
  const b = { pos: [3.5, 8, 5.5], vel: [0, 0, 0], hw: 0.3, h: 1.8 };
  for (let i = 0; i < 60; i++) { b.vel[1] -= 28 / 60; moveBody(b, 1 / 60, w); }
  assert.ok(b.onGround);
  assert.ok(Math.abs(b.pos[1] - 6) < 0.01);
  for (let i = 0; i < 60; i++) { b.vel[0] = 4; moveBody(b, 1 / 60, w); }
  assert.ok(b.pos[0] <= 5.7 + 1e-3 && b.pos[0] > 5.6);
});

test('웅크리면 가장자리에서 떨어지지 않는다', () => {
  const w = new World();
  for (let x = 0; x < 5; x++) w.set(x, 5, 0, B.STONE);
  const b = { pos: [2.5, 6, 0.5], vel: [0, 0, 0], hw: 0.3, h: 1.8, wasGround: true };
  for (let i = 0; i < 120; i++) { b.vel[0] = 2; b.vel[1] -= 0.5; moveBody(b, 1 / 60, w, true); }
  assert.ok(b.pos[1] > 5.9, '떨어지지 않음');
  assert.ok(b.pos[0] < 5.4);
});

test('울타리는 동물에게만 1.5칸 높이', () => {
  const w = new World();
  for (let x = 0; x < 10; x++) w.set(x, 5, 0, B.STONE);
  w.set(5, 6, 0, B.FENCE);
  const run = (tall) => {
    const b = { pos: [3.5, 7.4, 0.5], vel: [3, 0, 0], hw: 0.3, h: 0.9, tallFence: tall };
    moveBody(b, 0.5, w);
    return b.pos[0];
  };
  assert.ok(run(true) < 4.71);
  assert.ok(run(false) > 4.71);
});

test('유전: 열성 황금 유전자는 두 개가 있어야 드러난다', () => {
  const r = rng(9);
  const a = { color: ['W', 'G'], pattern: ['N', 'N'], size: 0.5, yld: 0.5, temper: 0.5 };
  assert.equal(phenotype('sheep', a).color, 'W');
  let gold = 0;
  for (let i = 0; i < 4000; i++) if (phenotype('sheep', breed('sheep', a, a, r, { mutation: 0 })).color === 'G') gold++;
  assert.ok(gold > 850 && gold < 1150, String(gold));
});

test('유전: 수치는 부모 평균 근처, 돌연변이는 가끔', () => {
  const r = rng(11);
  const a = wild('cow', r), b = wild('cow', r);
  let sum = 0, mut = 0;
  for (let i = 0; i < 2000; i++) {
    const c = breed('cow', a, b, r);
    assert.ok(validGenes('cow', c));
    sum += c.size; if (c.mutated) mut++;
  }
  assert.ok(Math.abs(sum / 2000 - (a.size + b.size) / 2) < 0.02);
  assert.ok(mut > 40 && mut < 130, String(mut));
  assert.equal(allPhenotypes('sheep').length, Object.keys(SPECIES.sheep.loci.color).length * 2);
});

test('가방: 쌓기와 빼기', () => {
  const inv = new Inventory();
  assert.equal(inv.add('planks', 100), 0);
  assert.equal(inv.count('planks'), 100);
  assert.ok(inv.remove('planks', 70));
  assert.equal(inv.count('planks'), 30);
  assert.equal(inv.add('hoe', 2), 0);
  assert.equal(inv.slots.filter((s) => s && s.id === 'hoe').length, 2);
});

test('여물통: 넣기·꺼내기·저장, 반 칸 높이 위에 서기', () => {
  const w = new World();
  for (let x = 0; x < 6; x++) w.set(x, 4, 0, B.STONE);
  w.set(2, 5, 0, B.TROUGH);
  assert.equal(w.troughAdd(2, 5, 0, 'wheat', 50, 64), 50);
  assert.equal(w.troughAdd(2, 5, 0, 'carrot', 50, 64), 14);
  const i = w.idx(2, 5, 0);
  assert.equal(w.troughTake(i, ['clover', 'carrot']), 'carrot');
  const w2 = new World();
  w2.load(JSON.parse(JSON.stringify(w.serialize())));
  assert.deepEqual(w2.trough(2, 5, 0), { wheat: 50, carrot: 13 });
  // 여물통 위에 떨어지면 반 칸 높이에 선다
  const b = { pos: [2.5, 7, 0.5], vel: [0, 0, 0], hw: 0.3, h: 1.8 };
  for (let k = 0; k < 90; k++) { b.vel[1] -= 0.5; moveBody(b, 1 / 60, w); }
  assert.ok(Math.abs(b.pos[1] - 5.5) < 0.01, String(b.pos[1]));
  // 블록을 바꾸면 내용물 정보도 사라진다
  w.set(2, 5, 0, B.AIR);
  assert.equal(w.troughs.size, 0);
});

test('조금 파묻힌 몸은 꺼내진다', async () => {
  const { unstick, collides } = await import('../src/physics.js');
  const w = new World();
  for (let x = 0; x < 6; x++) w.set(x, 4, 0, B.STONE);
  w.set(3, 5, 0, B.STONE);
  const b = { pos: [2.705, 5, 0.5], vel: [0, 0, 0], hw: 0.3, h: 1.8 };
  assert.ok(collides(w, b.pos[0], b.pos[1], b.pos[2], b.hw, b.h));
  assert.ok(unstick(b, w));
  assert.ok(!collides(w, b.pos[0], b.pos[1], b.pos[2], b.hw, b.h));
  assert.ok(Math.abs(b.pos[0] - 2.705) < 0.06);
});
