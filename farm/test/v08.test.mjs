// 0.8: 장식 방향, 개 깜빡임·겹침, 구름 농사선 오르내리기, 시점, 농기계 할 일·씨앗 고르기
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { World, chunkId } from '../src/world.js';
import { B, BLOCKS } from '../src/blocks.js';
import { Inventory } from '../src/items.js';
import { meshChunk, decorFacing } from '../src/mesher.js';
import { decorModel, facingToward, DECOR_FRONT } from '../src/decor.js';
import { Dogs, BREEDS, DOG, dogModel } from '../src/dogs.js';
import { buildAnimal } from '../src/models.js';
import { allPhenotypes, SPECIES } from '../src/genetics.js';
import { vehicleModel, VEHICLES, FLY } from '../src/vehicles.js';
import { machineWork, machineSeed, TASK, TASK_ALL, TASKS, MACHINE_SEEDS, cleanTasks, cleanSeed } from '../src/machines.js';
import { RPC, PROTO, decodeArgs } from '../src/net/rpc.js';
import { rng } from '../src/util.js';
import { zfights, describe } from './zfight.mjs';

const flat = (w, x0, x1, z0, z1, y = 10, id = B.GRASS) => { for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) w.set(x, y, z, id); };
const DECOR = ['scarecrow', 'arch', 'fountain', 'windmill', 'gold', 'rainbow', 'crystal'];

test('깜빡임: 개·농기계·장식 모형에는 같은 자리에 겹친 면이 없다', () => {
  for (const b of Object.keys(BREEDS)) {
    const m = dogModel(b);
    assert.deepEqual(describe(zfights(m.root)), [], b);
    // 앉아서 뒷다리를 접어도 (발바닥이 앞을 본다): animate()의 앉은 자세 그대로
    m.body.rotation.x = m.sitA; m.head.rotation.x = -m.sitA;
    m.legs[2].rotation.x = m.legs[3].rotation.x = 1.3;
    m.legs[2].position.y = m.legs[3].position.y = m.legH - m.drop;
    assert.deepEqual(describe(zfights(m.root)), [], b + ' 앉기');
    m.legs[2].rotation.x = m.legs[3].rotation.x = 0;
    for (const sw of [-0.9, -0.4, 0.4, 0.9]) { m.legs[0].rotation.x = sw; m.legs[1].rotation.x = -sw; assert.deepEqual(describe(zfights(m.root)), [], b + ' 걷기'); }
  }
  for (const v of VEHICLES) assert.deepEqual(describe(zfights(vehicleModel(v).root)), [], v);
  for (const k of DECOR) for (const r of [0, 1, 2, 3]) assert.deepEqual(describe(zfights(decorModel(k, r).root)), [], `${k} ${r}`);
});

test('깜빡임: 동물 모형 (발굽·눈·꼬리·은하 띠·반짝이 점)', () => {
  let n = 0, bad = 0;
  const legs = [];
  for (const sp of Object.keys(SPECIES)) for (const ph of allPhenotypes(sp)) for (const id of [1, 2]) for (const wool of [true, false]) {
    if (!wool && sp !== 'sheep' && id === 2) continue;
    const m = buildAnimal({ id, species: sp, wool, genes: { color: [ph.color, ph.color], pattern: [ph.pattern, ph.pattern], size: 0.9, yld: 0.5, temper: 0.5 } });
    m.inner.remove(m.far);
    const z = zfights(m.root);
    n++;
    if (z.length) bad++;
    // 발바닥(땅에 닿는 면)이 겹치는 것은 하나도 없어야 한다
    for (const [A] of z) if (A.a === 1 && Math.abs(A.d) < 1e-3) legs.push(`${sp} ${ph.color}${ph.pattern}`);
  }
  assert.deepEqual(legs, []);
  // 무작위로 놓는 반짝이 점이 드물게 다른 무늬와 스칠 수만 있다
  assert.ok(bad / n < 0.03, `${bad}/${n}`);
});

test('목장개: 같은 자리에서 출발해도 서로 비켜서고, 곁으로 올 때 빈 자리를 고른다', () => {
  const w = new World();
  flat(w, 0, 40, 0, 40);
  const dogs = new Dogs(new THREE.Scene());
  for (const b of Object.keys(BREEDS)) dogs.add({ breed: b, owner: 'p1', pos: [10.5, 11, 10.5], fetchT: 9999 });
  const st = dogs.add({ breed: 'collie', owner: 'p2', pos: [10.5, 11, 10.5], fetchT: 9999, mode: 'stay' });
  const own = { pos: [20.5, 11, 10.5] };
  const ctx = { world: w, owner: (id) => (id === 'p1' ? own : null), herd: () => {}, fetch: () => {}, sound: () => {}, r: rng(1), spawn: [5, 11, 5] };
  const minGap = () => { let m = 99; for (const a of dogs.list) for (const b of dogs.list) if (a !== b) m = Math.min(m, Math.hypot(a.pos[0] - b.pos[0], a.pos[2] - b.pos[2])); return m; };
  assert.equal(minGap(), 0);
  for (let i = 0; i < 90; i++) dogs.update(1 / 30, ctx);
  assert.ok(minGap() > DOG.GAP * 0.85, `벌어졌다 ${minGap()}`);
  for (let i = 0; i < 150; i++) dogs.update(1 / 30, ctx);
  assert.ok(minGap() > DOG.GAP * 0.85, `따라온 뒤에도 ${minGap()}`);
  assert.ok(dogs.list.filter((d) => d.owner === 'p1').every((d) => Math.hypot(own.pos[0] - d.pos[0], own.pos[2] - d.pos[2]) < 5), '주인 곁');
  assert.ok(Math.hypot(st.pos[0] - 10.5, st.pos[2] - 10.5) < 1.2, '기다리는 개는 거의 그 자리');
  // 멀리 가면 곁으로: 이미 개가 있는 자리는 피한다
  own.pos = [35.5, 11, 35.5];
  for (const d of dogs.list) if (d.owner === 'p1') dogs.toOwner(d, own, w);
  assert.ok(minGap() > 0.9, `곁으로 와도 겹치지 않는다 ${minGap()}`);
});

test('장식 방향: 블록이 바뀌면 지워지고, 청크로 보내고 저장해도 남는다', () => {
  const w = new World();
  flat(w, 0, 15, 0, 15);
  w.set(3, 11, 3, B.STATUE_GOLD);
  w.set(5, 11, 5, B.FENCE);
  assert.equal(w.facingAt(3, 11, 3), null, '고르지 않았으면 없음');
  assert.ok(w.setFacing(3, 11, 3, 6));
  assert.equal(w.facingAt(3, 11, 3), 2, '0~3으로');
  assert.ok(!w.setFacing(5, 11, 5, 1), '장식이 아니면 안 된다');
  assert.ok(w.setFacing(3, 11, 3, -1));
  assert.equal(w.facingAt(3, 11, 3), 3);
  // 같이하기 청크
  const [pk] = w.packChunks([chunkId(0, 0, 0)]);
  assert.deepEqual(pk[5], [[w.idx(3, 11, 3), 3]]);
  const w2 = new World();
  w2.unpackChunk(pk);
  assert.equal(w2.facingAt(3, 11, 3), 3);
  w2.unpackChunk(w.packChunks([chunkId(0, 0, 0)])[0].slice(0, 5)); // 방향 목록이 없는 옛 꼴도 받는다
  assert.equal(w2.facingAt(3, 11, 3), null);
  // 저장
  const w3 = new World();
  w3.load(JSON.parse(JSON.stringify(w.serialize())));
  assert.equal(w3.facingAt(3, 11, 3), 3);
  // 캐면 지워진다
  w.set(3, 11, 3, B.AIR); w.set(3, 11, 3, B.STATUE_GOLD);
  assert.equal(w.facingAt(3, 11, 3), null);
});

test('장식 방향: 메시가 고른 쪽을 쓰고, 예전 것은 아치·풍차만 울타리를 따라 돈다', () => {
  const w = new World();
  flat(w, 0, 15, 0, 15);
  w.set(8, 11, 8, B.ARCH); w.set(8, 11, 9, B.FENCE);
  w.set(3, 11, 3, B.STATUE_GOLD); w.set(3, 11, 4, B.FENCE);
  w.set(12, 11, 12, B.WINDMILL); w.setFacing(12, 11, 12, 3);
  const by = Object.fromEntries(meshChunk(w, 0, 0, 0).decor.map((d) => [`${d[0]},${d[2]}`, d[4]]));
  assert.equal(by['8,8'], 1, '예전 아치');
  assert.equal(by['3,3'], 0, '동상은 저절로 돌지 않는다');
  assert.equal(by['12,12'], 3, '고른 쪽');
  w.setFacing(8, 11, 8, 0);
  assert.equal(decorFacing(w, 8, 11, 8, 'arch'), 0, '고르면 그쪽');
  // 모형이 돈다
  for (const k of DECOR) for (const r of [0, 1, 2, 3]) assert.ok(Math.abs(decorModel(k, r).root.rotation.y - r * Math.PI / 2) < 1e-9, `${k} ${r}`);
});

test('장식 방향: 처음에는 놓는 사람을 바라본다', () => {
  // 앞이 -z인 모형(풍차): 북쪽(-z)을 보는 사람(yaw 0)은 장식의 +z 쪽에 있다 → 반 바퀴
  assert.equal(facingToward('windmill', 0), 2);
  assert.equal(facingToward('windmill', Math.PI / 2), 3);
  assert.equal(facingToward('windmill', -Math.PI / 2), 1);
  assert.equal(facingToward('windmill', Math.PI), 0);
  assert.equal(facingToward('windmill', 0.6), 2, '가까운 쪽으로');
  // 동상은 앞이 +z
  assert.equal(DECOR_FRONT.gold, 2);
  assert.equal(facingToward('gold', 0), 0);
  for (const k of DECOR) for (let y = -7; y <= 7; y += 0.37) { const r = facingToward(k, y); assert.ok(Number.isInteger(r) && r >= 0 && r <= 3); }
  // 실제로 바라보는지: 모형 앞(-z, 동상은 +z)을 돌리면 사람 쪽을 가리킨다
  for (const k of ['windmill', 'gold']) for (const yaw of [0, 0.5, 1.6, 2.9, -1.2]) {
    const r = facingToward(k, yaw), a = r * Math.PI / 2, s = DECOR_FRONT[k] ? 1 : -1;
    const fx = s * Math.sin(a), fz = s * Math.cos(a); // 돌린 앞 방향
    const px = Math.sin(yaw), pz = Math.cos(yaw);      // 장식에서 사람 쪽
    assert.ok(fx * px + fz * pz > 0.7, `${k} ${yaw}`);
  }
});

test('농기계: 할 일을 골라서 (여러 개 함께), 고른 씨앗만 심는다', () => {
  const ripe = () => {
    const w = new World();
    flat(w, 0, 10, 0, 10, 10, B.FARM_WET);
    flat(w, 0, 10, 12, 20, 10, B.GRASS);
    for (let x = 0; x <= 10; x++) for (let z = 0; z <= 10; z++) w.plant(x, 11, z, 'wheat', 3);
    return w;
  };
  assert.equal(TASK_ALL, TASK.HARVEST | TASK.TILL | TASK.WATER | TASK.PLANT);
  assert.deepEqual(TASKS.map(([, n]) => n), ['거두기', '갈기', '물주기', '심기']);
  assert.equal(cleanTasks(99), 99 & 15); assert.equal(cleanTasks('x'), TASK_ALL); assert.equal(cleanTasks(0), 0);
  assert.equal(cleanSeed('carrot'), 'carrot'); assert.equal(cleanSeed('wheat'), ''); assert.equal(cleanSeed(null), '');
  // 거두기만: 다시 심지 않는다
  let w = ripe(), inv = new Inventory(); inv.add('seed_wheat', 50);
  let r = machineWork(w, inv, 5, 10, 5, 1, 100, rng(1), undefined, { tasks: TASK.HARVEST });
  assert.equal(r.reaped.length, 9); assert.equal(r.sown, 0); assert.ok(!r.bare, '심기를 안 골랐으면 빈 밭 안내도 없다');
  assert.equal(w.get(5, 11, 5), B.AIR);
  assert.ok(inv.count('wheat') >= 9);
  // 심기만: 거두지 않는다 (다 자란 밀은 그대로), 빈 곳에만
  w = ripe(); w.set(5, 11, 5, B.AIR);
  r = machineWork(w, inv, 5, 10, 5, 1, 100, rng(1), undefined, { tasks: TASK.PLANT, seed: 'carrot' });
  assert.equal(r.reaped.length, 0); assert.equal(r.sown, 0, '당근이 없으면 심지 않는다 (다른 씨앗으로 바꾸지 않는다)');
  assert.ok(r.bare);
  inv.add('carrot', 5);
  r = machineWork(w, inv, 5, 10, 5, 1, 100, rng(1), undefined, { tasks: TASK.PLANT, seed: 'carrot' });
  assert.equal(r.sown, 1); assert.equal(w.crop(5, 11, 5).kind, 'carrot'); assert.equal(w.crop(4, 11, 4).stage, 3);
  // 거두기 + 심기 + 고른 씨앗: 거둔 자리에도 고른 작물
  w = ripe();
  r = machineWork(w, inv, 5, 10, 5, 1, 100, rng(1), undefined, { tasks: TASK.HARVEST | TASK.PLANT, seed: 'carrot' });
  assert.equal(r.reaped.length, 9); assert.equal(r.sown, 4, '당근 4개뿐');
  assert.equal([...w.crops.values()].filter((c) => c.kind === 'carrot').length, 4);
  // 갈기만 (물·씨 없이)
  w = ripe();
  r = machineWork(w, inv, 5, 10, 15, 1, 100, rng(1), undefined, { tasks: TASK.TILL });
  assert.equal(r.tilled.length, 9); assert.equal(r.wet, 0); assert.equal(r.sown, 0);
  assert.equal(w.get(5, 10, 15), B.FARM);
  // 물주기만
  r = machineWork(w, inv, 5, 10, 15, 1, 100, rng(1), undefined, { tasks: TASK.WATER });
  assert.equal(r.wet, 9); assert.equal(w.get(5, 10, 15), B.FARM_WET);
  // 아무것도 안 고르면 아무 일도 안 한다
  w = ripe();
  r = machineWork(w, inv, 5, 10, 5, 1, 100, rng(1), undefined, { tasks: 0 });
  assert.equal(r.reaped.length + r.tilled.length + r.wet + r.sown, 0);
  // 고르지 않으면 예전처럼 모두 (옛 부름)
  w = ripe();
  r = machineWork(w, inv, 5, 10, 5, 1, 100, rng(1));
  assert.equal(r.reaped.length, 9); assert.equal(r.sown, 9);
  // 씨앗 고르기 차례와 고른 씨앗 찾기
  assert.deepEqual(MACHINE_SEEDS.slice(0, 3), ['seed_wheat', 'carrot', 'seed_clover']);
  const i2 = new Inventory(); i2.add('carrot', 1); i2.add('seed_wheat', 1);
  assert.equal(machineSeed(i2), 'carrot');
  assert.equal(machineSeed(i2, null, 'seed_wheat'), 'seed_wheat');
  assert.equal(machineSeed(i2, null, 'seed_clover'), null);
});

test('구름 농사선·같이하기: 오르내리는 빠르기와 주고받는 꼴', () => {
  assert.ok(FLY.UP > 2 && FLY.DOWN > 2 && FLY.WORK === 5);
  assert.ok(PROTO >= 5);
  assert.deepEqual(RPC.driveWork, ['pos', 'int', 'str']);
  assert.deepEqual(RPC.turnDecor, ['pos']);
  const g = { animals: { list: [] }, board: { orders: [] }, auction: { lots: [] } };
  assert.deepEqual(decodeArgs(g, RPC.driveWork, [[1, 2, 3], 6, 'carrot']), [[1, 2, 3], 6, 'carrot']);
  assert.deepEqual(decodeArgs(g, RPC.driveWork, [[1, 2, 3]]), [[1, 2, 3], 0, ''], '빠진 값');
  assert.equal(decodeArgs(g, RPC.turnDecor, [[1, 2.5, 3]]), null, '정수 자리만');
});
