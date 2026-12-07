// 0.4: 같이하기 (청크 주고받기, 경매의 사람별 돈, 부탁 풀기, 저장 칸 나누기, 중계)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { World, CX, CY, CZ, chunkId } from '../src/world.js';
import { B } from '../src/blocks.js';
import { generate } from '../src/terrain.js';
import { rng } from '../src/util.js';
import { Inventory } from '../src/items.js';
import { Auction, minBid } from '../src/auction.js';
import { TIME, RECIPES } from '../src/config.js';
import { RPC, encodeArgs, decodeArgs, ALL_SHOP, plain } from '../src/net/rpc.js';
import { lanRelay } from '../tools/lanrelay.mjs';

test('청크 주고받기: 블록·작물·여물통·상자가 그대로 옮겨진다', () => {
  const host = new World();
  generate(host, 20261204);
  const guest = new World();
  guest.load(JSON.parse(JSON.stringify(host.serialize())));
  host.net = new Set();
  // 방장 쪽에서 바꾼다
  host.set(60, 40, 60, B.PLANKS);
  host.set(61, 40, 60, B.FARM_WET);
  host.plant(61, 41, 60, 'carrot');
  host.set(62, 40, 60, B.TROUGH);
  host.troughAdd(62, 40, 60, 'wheat', 5, 64);
  host.set(63, 40, 60, B.CHEST);
  host.chest(63, 40, 60).add('apple', 7);
  host.set(64, 40, 60, B.CHEST); // 빈 상자
  assert.ok(host.net.size > 0);
  const packed = host.packChunks([...host.net]);
  // 보낼 꼴은 JSON으로 오간다
  for (const e of JSON.parse(JSON.stringify(packed))) guest.unpackChunk(e);
  assert.equal(guest.serialize().blocks, host.serialize().blocks);
  assert.equal(guest.crop(61, 41, 60).kind, 'carrot');
  assert.deepEqual(guest.trough(62, 40, 60), { wheat: 5 });
  assert.equal(guest.chest(63, 40, 60).count('apple'), 7);
  assert.ok(guest.chest(64, 40, 60), '빈 상자도 열 수 있다');
  // 블록을 치우면 상자도 사라진다
  host.net.clear();
  host.set(63, 40, 60, B.AIR);
  for (const e of host.packChunks([...host.net])) guest.unpackChunk(e);
  assert.equal(guest.chest(63, 40, 60), null);
  // 속만 바뀐 칸(touch)도 보낼 목록에 든다
  host.net.clear();
  host.touch(64, 40, 60);
  assert.ok(host.net.has(chunkId((64 / 16) | 0, (40 / 16) | 0, (60 / 16) | 0)));
  assert.ok(CX * CY * CZ > 0);
});

test('경매: 같이하기에서는 부른 사람마다 돈을 맡기고, 밀리면 그 사람에게 돌려준다', () => {
  const r = rng(5);
  const au = new Auction();
  const day = 2, now = (day + 0.25) * TIME.DAY;
  au.update(now, day, r);
  const lot = au.open()[0];
  const a = au.bid(lot, minBid(lot), now, 1e6, r, 'A');
  assert.ok(a.ok);
  assert.equal(a.prev, null);
  assert.equal(lot.pid, 'A');
  // 1등인 사람은 또 부를 수 없지만, 다른 사람은 부를 수 있다
  assert.equal(au.bid(lot, minBid(lot), now, 1e6, r, 'A').ok, false);
  const m = minBid(lot);
  const b = au.bid(lot, m, now, 1e6, r, 'B');
  assert.ok(b.ok);
  assert.deepEqual(b.prev, { pid: 'A', refund: a.cost });
  assert.equal(lot.pid, 'B');
  assert.deepEqual(lot.bidPids, ['A', 'B']);
  assert.equal(lot.bids.at(-1)[3], 'B');
  // 마을 사람이 더 부르면 밀린 사람 번호가 소식에 담긴다
  lot.nextAct = 0;
  let out = null;
  for (let t = now; t < lot.end && !out; t += 5) out = au.update(t, day, r).find((e) => e.type === 'outbid');
  if (out) { assert.equal(out.pid, 'B'); assert.equal(out.refund, m); }
  // 내 동물 올리기: 올린 사람이 남는다
  const listed = au.list({ species: lot.species, genes: lot.genes, name: '몽글' }, 10, now, r, 'A');
  assert.equal(listed.lot.seller, 'A');
  // 저장했다 불러도 그대로
  const back = Auction.from(JSON.parse(JSON.stringify(au.toJSON())));
  const lb = back.lots.find((x) => x.id === lot.id);
  assert.equal(lb.pid, lot.pid);
  assert.deepEqual(lb.bidPids, lot.bidPids);
});

test('부탁(RPC): 동물·주문·경매는 번호로 보내고, 없어진 것은 들어주지 않는다', () => {
  const animal = { id: 7 }, order = { id: 3 }, lot = { id: 11 };
  const g = { animals: { list: [animal, { id: 8 }] }, board: { orders: [order] }, auction: { lots: [lot] } };
  // 보낼 꼴
  assert.deepEqual(encodeArgs(RPC.deliverAnimal, [order, animal]), [3, 7]);
  assert.deepEqual(encodeArgs(RPC.sellAnimals, [[animal]]), [[7]]);
  assert.deepEqual(encodeArgs(RPC.buy, [ALL_SHOP[2]]), [2]);
  assert.deepEqual(encodeArgs(RPC.craft, [RECIPES[1]]), [1]);
  // 풀기
  assert.deepEqual(decodeArgs(g, RPC.deliverAnimal, [3, 7]), [order, animal]);
  assert.deepEqual(decodeArgs(g, RPC.bidLot, [11, '120']), [lot, 120]);
  assert.equal(decodeArgs(g, RPC.buy, [2])[0], ALL_SHOP[2]);
  assert.equal(decodeArgs(g, RPC.craft, [1])[0], RECIPES[1]);
  assert.equal(decodeArgs(g, RPC.deliverAnimal, [3, 99]), null, '없는 동물');
  assert.equal(decodeArgs(g, RPC.bidLot, [12, 5]), null, '없는 경매');
  assert.equal(decodeArgs(g, RPC.sell, ['seed_wheat', 3]), null, '팔 수 없는 물건');
  assert.deepEqual(decodeArgs(g, RPC.sell, ['wheat', 2.6]), ['wheat', 3]);
  assert.equal(decodeArgs(g, RPC.chestMove, [[1, 2], 'bag', 0]), null, '잘못된 자리');
  assert.deepEqual(decodeArgs(g, RPC.sellAnimals, [[7, 99]]), [[animal]]);
  assert.deepEqual(decodeArgs(g, RPC.getUp, []), []);
  // 돌려줄 값
  assert.equal(plain(undefined), null);
  assert.deepEqual(plain({ ok: true, n: 1 }), { ok: true, n: 1 });
  const loop = { ok: false, msg: 'x' }; loop.self = loop;
  assert.deepEqual(plain(loop), { ok: false, msg: 'x' });
});

test('저장 칸: 혼자 하기와 같이하기는 따로 저장된다', async () => {
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  const { writeSave, loadCandidates, clearSave } = await import('../src/storage.js');
  await writeSave({ v: 1, savedAt: 1, coins: 5, world: {} }, 'single');
  await writeSave({ v: 1, savedAt: 2, coins: 9, world: {} }, 'multi');
  assert.equal((await loadCandidates('single'))[0].coins, 5);
  assert.equal((await loadCandidates('multi'))[0].coins, 9);
  await clearSave('multi');
  assert.equal((await loadCandidates('multi')).length, 0);
  assert.equal((await loadCandidates('single'))[0].coins, 5);
  delete globalThis.localStorage;
});

test('개발용 중계: 방을 열고, 찾고, 들어가 순서대로 주고받는다', async () => {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    if (!(await lanRelay(req, res, url, '10.0.0.5'))) res.writeHead(404).end();
  });
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  // SSE를 읽는 작은 손님
  const open = (sid) => new Promise((resolve) => {
    const evs = [];
    const req = http.get(`${base}/lan/sse?sid=${sid}`, (res) => {
      let buf = '';
      res.on('data', (c) => {
        buf += c;
        let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const line = buf.slice(0, i); buf = buf.slice(i + 2);
          if (line.startsWith('data: ')) evs.push(JSON.parse(line.slice(6)));
        }
      });
      resolve({ evs, close: () => req.destroy() });
    });
  });
  const post = async (path, sid, body) => (await fetch(`${base}/lan/${path}${path.includes('?') ? '&' : '?'}sid=${sid}`, { method: 'POST', body: JSON.stringify(body || {}) })).json();
  const until = async (f) => { for (let k = 0; k < 100 && !f(); k++) await new Promise((r) => setTimeout(r, 10)); assert.ok(f()); };
  const h = await open('h'), c = await open('c');
  const room = await post('host', 'h', { name: '방장의 목장', info: '1일차' });
  assert.deepEqual(room.addresses, ['10.0.0.5']);
  const rooms = await (await fetch(`${base}/lan/rooms`)).json();
  assert.equal(rooms[0].name, '방장의 목장');
  await post('connect', 'c', { port: rooms[0].port });
  await until(() => h.evs.some((e) => e.ev === 'hostJoin'));
  const peer = h.evs.find((e) => e.ev === 'hostJoin').peer;
  await post('send', 'c', ['a', 'b', 'c']);
  await until(() => h.evs.filter((e) => e.ev === 'hostMsg').length === 3);
  assert.deepEqual(h.evs.filter((e) => e.ev === 'hostMsg').map((e) => e.data), ['a', 'b', 'c']);
  await post('hostsend', 'h', [{ peer, data: 'x' }, { except: 0, data: 'y' }, { except: peer, data: 'z' }]);
  await until(() => c.evs.filter((e) => e.ev === 'clientMsg').length === 2);
  assert.deepEqual(c.evs.filter((e) => e.ev === 'clientMsg').map((e) => e.data), ['x', 'y']);
  await post(`kick?peer=${peer}`, 'h');
  await until(() => c.evs.some((e) => e.ev === 'clientClose' && e.reason === 'kick'));
  h.close(); c.close();
  await new Promise((r) => server.close(r));
  server.closeAllConnections && server.closeAllConnections();
});

test('상자 Inventory: 같이하기 청크 꼴(slots)에서 다시 만들 수 있다', () => {
  const inv = new Inventory();
  inv.add('wheat', 70);
  const back = Inventory.from({ slots: JSON.parse(JSON.stringify(inv.slots)) });
  assert.equal(back.count('wheat'), 70);
});
