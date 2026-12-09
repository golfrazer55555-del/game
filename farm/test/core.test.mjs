import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/world.js';
import { B } from '../src/blocks.js';
import { generate, ISLANDS, randomSpot } from '../src/terrain.js';
import { meshChunk } from '../src/mesher.js';
import { findPath, moveBody, standable } from '../src/physics.js';
import { breed, wild, phenotype, validGenes, SPECIES, allPhenotypes } from '../src/genetics.js';
import { rng } from '../src/util.js';
import { Inventory, ITEMS } from '../src/items.js';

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
  assert.equal(allPhenotypes('sheep').length, Object.keys(SPECIES.sheep.loci.color).length * 3);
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

test('유전: 돌연변이 색은 보통 색에 열성이고 앞의 것이 우성, 돌연변이는 황금이 가장 흔하다', async () => {
  const { productOf, carriers, MUTANTS } = await import('../src/genetics.js');
  for (const sp in SPECIES) {
    const cols = Object.keys(SPECIES[sp].loci.color);
    const plain = cols.filter((c) => !SPECIES[sp].loci.color[c].mutant);
    // 보통 색은 어떤 돌연변이 색보다도 우성
    for (const c of plain) for (const m of MUTANTS) assert.equal(phenotype(sp, { color: [m.k, c], pattern: ['N', 'N'] }).color, c, sp + c + m.k);
    // 돌연변이끼리는 목록 앞의 것이 보인다 (황금 > … > 별빛 > 오로라 > 불꽃 > 은하수)
    for (let i = 0; i + 1 < MUTANTS.length; i++) assert.equal(phenotype(sp, { color: [MUTANTS[i + 1].k, MUTANTS[i].k], pattern: ['N', 'N'] }).color, MUTANTS[i].k);
    assert.equal(phenotype(sp, { color: ['X', 'X'], pattern: ['T', 'T'] }).rare, 4);
    assert.equal(phenotype(sp, { color: ['I', 'I'], pattern: ['N', 'N'] }).rare, 5);
    assert.equal(allPhenotypes(sp).length, (4 + MUTANTS.length) * 3);
    // 생산물 아이템이 모두 있다
    for (const c of cols) assert.ok(ITEMS[productOf(sp, c)], sp + c + productOf(sp, c));
  }
  const r = rng(5);
  const a = { color: ['W', 'W'], pattern: ['N', 'N'], size: 0.5, yld: 0.5, temper: 0.5 };
  const n = { G: 0, R: 0, X: 0 };
  for (let i = 0; i < 6000; i++) { const c = breed('sheep', a, a, r, { mutation: 10 }); for (const k of c.color) if (n[k] !== undefined) n[k]++; }
  assert.ok(n.G > n.R && n.R > n.X && n.X > 0, JSON.stringify(n));
  assert.deepEqual(carriers('pig', { color: ['P', 'C'], pattern: ['N', 'T'] }), ['color:C', 'pattern:T']);
});

test('게시판: 주문이 생기고, 조건에 맞는 동물만 보낼 수 있다', async () => {
  const { Board, makeOrder, fits, orderText, contestScore } = await import('../src/board.js');
  const r = rng(3);
  const info = { tamed: { sheep: 3, chicken: 2 }, adults: { sheep: 3, chicken: 2 }, colors: { sheep: ['W', 'G'], chicken: ['W'] }, best: { sheep: { size: 3, yld: 2, temper: 4 }, chicken: { size: 2, yld: 2, temper: 2 } }, dex: { sheep: ['WN', 'GN'], chicken: ['WN'] } };
  const kinds = new Set();
  for (let i = 0; i < 300; i++) {
    const o = makeOrder(info, r, i);
    kinds.add(o.kind);
    assert.ok(o.reward > 0 && o.n > 0, JSON.stringify(o));
    assert.ok(orderText(o).length > 2);
    if (o.type === 'item') assert.ok(ITEMS[o.item], o.item);
    else assert.ok(SPECIES[o.species]);
  }
  assert.deepEqual([...kinds].sort(), ['challenge', 'crop', 'look', 'product', 'stat']);
  const sheep = { tamed: true, age: 1, species: 'sheep', genes: { size: 0.9, yld: 0.2, temper: 0.5 }, ph: phenotype('sheep', { color: ['W', 'K'], pattern: ['S', 'T'] }) };
  assert.ok(fits({ type: 'animal', species: 'sheep', trait: 'size', stars: 5 }, sheep));
  assert.ok(!fits({ type: 'animal', species: 'sheep', trait: 'yld', stars: 3 }, sheep));
  assert.ok(fits({ type: 'animal', species: 'sheep', color: 'W', pattern: 'S' }, sheep));
  assert.ok(!fits({ type: 'animal', species: 'sheep', color: 'W', pattern: 'S' }, { ...sheep, age: 0.5 }));
  // 품평회: 상대보다 높으면 1등, 다시 나갈 수 없다
  const b = new Board();
  b.update(0, info, r);
  assert.equal(b.orders.length, 3);
  b.contest.species = 'sheep'; b.contest.theme = 'size';
  b.contest.rivals = [{ name: 'a', score: 80 }, { name: 'b', score: 70 }, { name: 'c', score: 60 }];
  const res = b.enter(sheep);
  assert.equal(res.place, 1);
  assert.equal(contestScore('size', sheep), 90);
  assert.equal(b.enter(sheep), null);
  // 다음 날: 끝낸 주문 자리만 새로
  b.orders[0].done = true;
  const keep = b.orders[1].id;
  b.update(1, info, r);
  assert.equal(b.orders.length, 3);
  assert.ok(b.orders.some((o) => o.id === keep));
  const b2 = Board.from(JSON.parse(JSON.stringify(b.toJSON())));
  assert.equal(b2.orders.length, 3);
  assert.equal(b2.trophies[0], 1);
});

test('상자 저장, 비에 젖는 밭, 풀 번짐', () => {
  const w = new World();
  for (let x = 0; x < 8; x++) for (let z = 0; z < 8; z++) w.set(x, 20, z, B.DIRT);
  w.set(3, 21, 3, B.CHEST);
  w.chest(3, 21, 3).add('egg', 70);
  w.set(1, 20, 1, B.FARM); w.set(5, 20, 5, B.FARM);
  w.set(5, 25, 5, B.STONE); // 지붕
  assert.equal(w.rain(0), 1);
  assert.equal(w.get(1, 20, 1), B.FARM_WET);
  assert.equal(w.get(5, 20, 5), B.FARM);
  const w2 = new World();
  w2.load(JSON.parse(JSON.stringify(w.serialize())));
  assert.equal(w2.chest(3, 21, 3).count('egg'), 70);
  assert.ok(w2.farms.has(w2.idx(1, 20, 1)));
  // 풀 하나에서 시작해 흙이 풀로 번진다
  w.set(0, 20, 0, B.GRASS);
  let r = rng(1), grass = 0;
  for (let t = 0; t < 4000; t++) w.spreadGrass(1, r);
  for (let x = 0; x < 8; x++) for (let z = 0; z < 8; z++) if (w.get(x, 20, z) === B.GRASS) grass++;
  assert.ok(grass > 20, String(grass));
  // 상자 아래 흙은 풀이 되지 않는다
  assert.equal(w.get(3, 20, 3), B.DIRT);
});

test('예전 세계에 새 섬을 더해도 지은 블록은 그대로', async () => {
  const { addIslands } = await import('../src/terrain.js');
  const w = new World();
  w.set(66, 25, 99, B.BRICK); // 연못섬 자리 안에 플레이어가 놓은 블록
  const added = addIslands(w, 1);
  assert.deepEqual(added.sort(), ['hill', 'orchard', 'pond', 'step2']);
  assert.equal(w.get(66, 25, 99), B.BRICK);
  let water = 0, apple = 0;
  for (const v of w.blocks) { if (v === B.WATER) water++; if (v === B.APPLE_LEAVES) apple++; }
  assert.ok(water > 20 && apple > 50, water + ' ' + apple);
  const r = rng(2);
  for (const is of ISLANDS) if (is.v === 2 && is.kind !== 'step') {
    const [x, y, z] = randomSpot(w, is, r);
    assert.ok(standable(w, Math.floor(x), y, Math.floor(z), 1), is.id);
  }
});

test('게시판은 플레이어가 선 자리를 피하고, 블록 속에 갇힌 몸은 빠져나온다', async () => {
  const { placeBoard } = await import('../src/terrain.js');
  const { escape, collides } = await import('../src/physics.js');
  const flat = () => {
    const w = new World();
    for (let x = 0; x < 24; x++) for (let z = 0; z < 24; z++) w.set(x, 20, z, B.GRASS);
    w.set(10, 21, 10, B.SHIPBOX);
    return w;
  };
  // 아무도 없으면 출하 상자 2칸 옆, 플레이어가 그 자리에 서 있으면 다른 곳
  const w1 = flat();
  assert.deepEqual(placeBoard(w1), [12, 21, 10]);
  const w2 = flat();
  const at = placeBoard(w2, [[12.5, 21, 10.5]]);
  assert.ok(at && !(Math.abs(at[0] - 12) <= 1 && Math.abs(at[2] - 10) <= 1), String(at));
  // 게시판 속에 갇힌 플레이어 → 가까운 빈 땅으로
  const body = { pos: [12.5, 21, 10.5], vel: [1, 0, 0], hw: 0.3, h: 1.8 };
  assert.ok(collides(w1, ...body.pos, body.hw, body.h));
  assert.equal(escape(body, w1), true);
  assert.ok(!collides(w1, ...body.pos, body.hw, body.h));
  assert.ok(Math.hypot(body.pos[0] - 12.5, body.pos[2] - 10.5) <= 1.01 && body.pos[1] === 21, String(body.pos));
  // 사방이 막힌 땅속이면 위로
  const deep = { pos: [5.5, 15, 5.5], vel: [0, 0, 0], hw: 0.3, h: 1.8 };
  for (let y = 10; y <= 20; y++) for (let x = 0; x < 12; x++) for (let z = 0; z < 12; z++) w1.set(x, y, z, B.STONE);
  escape(deep, w1);
  assert.ok(!collides(w1, ...deep.pos, deep.hw, deep.h) && deep.pos[1] >= 21, String(deep.pos));
  // 끼지 않았으면 그대로
  const free = { pos: [15.5, 21, 15.5], vel: [0, 0, 0], hw: 0.3, h: 1.8 };
  assert.equal(escape(free, w1), false);
  assert.deepEqual(free.pos, [15.5, 21, 15.5]);
});
