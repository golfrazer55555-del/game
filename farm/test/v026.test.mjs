// 0.26: 해외 무역상·새 동물 4종, 동물 전시장 섬, 마을 새 가게, 특수 효과·명가 혈통, 최고급 수집가 경매
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/world.js';
import { B, BLOCKS } from '../src/blocks.js';
import { ITEMS } from '../src/items.js';
import { ANIMAL, PRICES, PRODUCT_PRICE, VILLAGE, VILLAGE_BY, ANIMAL_FX, BLOODLINE, EXPO, COLLECTOR, AUCTION, SHOP_WEAR, SHOP_FLORIST, SHOP_TAILOR, TIME } from '../src/config.js';
import { SPECIES, EXOTIC, NATIVE, PRODUCE, wild, phenotype, allPhenotypes, animalValue, PATTERN_MUL } from '../src/genetics.js';
import { Trader, TRADER, traderVisit, traderNext, traderLeft, traderStock } from '../src/trader.js';
import { Auction } from '../src/auction.js';
import { expoScore, expoRank, penPrice, newExpo, cleanExpo, buildExpoIsle, expoLayout, animalPts, reaction } from '../src/expo.js';
import { WEAR } from '../src/wear.js';
import { ALL_SHOP, PROTO, RPC, decodeArgs } from '../src/net/rpc.js';
import { decorModel } from '../src/decor.js';
import { buildAnimal } from '../src/models.js';
import { fashionScore, THEME_IDS } from '../src/fashion.js';
import { rng } from '../src/util.js';
import { zfights, describe } from './zfight.mjs';

const G = (o = {}) => ({ color: ['W', 'W'], pattern: ['N', 'N'], size: 0.5, yld: 0.5, temper: 0.5, ...o });

test('0.26 새 동물 4종: 바다 건너 온 동물, 생산물·값이 있다', () => {
  assert.deepEqual([...EXOTIC].sort(), ['alpaca', 'goat', 'goose', 'peacock']);
  for (const sp of EXOTIC) {
    assert.ok(SPECIES[sp].exotic && !NATIVE.includes(sp), sp);
    assert.ok(ANIMAL.PRICE[sp] > 0, sp);
    const P = PRODUCE[sp];
    assert.ok(P && ITEMS[P.item] && PRODUCT_PRICE[P.item] > 0, sp);
    assert.ok(allPhenotypes(sp).length >= 4, sp);
  }
  assert.equal(PRODUCE.alpaca.how, 'shear');
  assert.equal(PRODUCE.goat.how, 'milk');
  // 비쌀수록 귀한 동물
  assert.ok(TRADER.PRICE.alpaca < TRADER.PRICE.goat && TRADER.PRICE.goat < TRADER.PRICE.goose && TRADER.PRICE.goose < TRADER.PRICE.peacock);
  assert.equal(TRADER.PRICE.peacock, 20000000);
});

test('0.26 무역상: 이레마다 이틀, 종마다 한 쌍, 등대가 있으면 귀한 색 하나 더', () => {
  const here = [];
  for (let d = 0; d < 14; d++) if (traderVisit(d) >= 0) here.push(d);
  assert.deepEqual(here, [3, 4, 10, 11]);
  assert.equal(traderNext(0), 3); assert.equal(traderNext(3), 0);
  assert.equal(traderLeft(3), 2); assert.equal(traderLeft(4), 1);
  const r = rng(5);
  const st = traderStock(1, r);
  assert.equal(st.length, EXOTIC.length * 2);
  for (const sp of EXOTIC) assert.equal(st.filter((s) => s.species === sp).length, 2);
  for (const s of st) assert.equal(s.price, TRADER.PRICE[s.species]);
  const lh = traderStock(1, rng(5), true);
  assert.equal(lh.length, EXOTIC.length * 2 + 1);
  const rare = lh.find((s) => s.rare);
  assert.ok(phenotype(rare.species, rare.genes).crare >= 1, '귀한 색');
  assert.equal(rare.price, Math.round(TRADER.PRICE[rare.species] * 1.5));
  // 오면 새 물건, 머무는 동안은 그대로, 떠나면 비운다
  const t = new Trader();
  assert.equal(t.update(3, rng(1), false), true);
  const ids = t.stock.map((s) => s.id);
  assert.equal(t.update(4, rng(2), false), false);
  assert.deepEqual(t.stock.map((s) => s.id), ids);
  assert.ok(t.here(4));
  const got = t.take(ids[0]);
  assert.ok(got && got.sold);
  assert.equal(t.take(ids[0]), null, '두 번은 못 산다');
  const t2 = Trader.from(JSON.parse(JSON.stringify(t.toJSON())));
  assert.equal(t2.stock.find((s) => s.id === ids[0]).sold, true);
  t.update(5, rng(3), false);
  assert.equal(t.stock.length, 0); assert.ok(!t.here(5));
});

test('0.26 새 동물은 들판·보통 경매·의뢰에 없고, 하트무늬는 저절로 생기지 않는다', () => {
  const r = rng(9);
  for (let i = 0; i < 400; i++) for (const sp of NATIVE) assert.ok(!wild(sp, r).pattern.includes('H'), sp);
  for (const sp of Object.keys(SPECIES)) assert.ok(!allPhenotypes(sp).some((p) => p.pattern === 'H'), sp);
  assert.ok(allPhenotypes('pig', true).some((p) => p.pattern === 'H'));
  const au = new Auction();
  for (let d = 0; d < 6; d++) au.update((d + 0.25) * TIME.DAY, d, r); // 특별 경매 날(6) 전까지
  for (const l of au.lots) { assert.ok(NATIVE.includes(l.species), l.species); assert.ok(!l.genes.pattern.includes('H')); }
  assert.equal(au.request({ species: 'goat', color: 'W', pattern: 'N', trait: null, stars: 0 }, 1).ok, false);
  assert.equal(au.request({ species: 'pig', color: 'P', pattern: 'H', trait: null, stars: 0 }, 1).ok, false);
  // 하트무늬는 아주 비싸다
  assert.ok(animalValue('pig', G({ color: ['P', 'P'], pattern: ['H', 'H'] })) > animalValue('pig', G({ color: ['P', 'P'] })) * 10);
  assert.equal(PATTERN_MUL.H, 20);
});

test('0.26 최고급 수집가 경매: 특별 경매 날에 하트무늬·전설 돌연변이를 숨긴 동물이 수백만~수천만', () => {
  const r = rng(21);
  const au = new Auction();
  const day = AUCTION.SPECIAL_DAYS - 1;
  au.update((day + 0.25) * TIME.DAY, day, r);
  const col = au.lots.filter((l) => l.collector);
  assert.equal(col.length, COLLECTOR.LOTS);
  const [a, b] = col.sort((x, y) => x.collector - y.collector);
  assert.deepEqual(a.genes.pattern, ['H', 'H']);
  assert.equal(phenotype(a.species, a.genes).pattern, 'H');
  assert.ok(b.genes.pattern.includes('H') && phenotype(b.species, b.genes).pattern !== 'H', '하트무늬를 숨겼다');
  assert.ok(phenotype(b.species, b.genes).crare < 4, '겉으론 수수하다');
  for (const l of col) {
    assert.ok(l.bidders.every((x) => x.max >= COLLECTOR.VALUE[l.collector - 1][0] * 0.3 * 0.7), '입찰자는 수백만');
    assert.ok(l.start >= 1000000, `${l.start}`);
  }
});

test('0.26 명가 혈통: 경매에서 수집가가 더 쳐준다', () => {
  const r1 = rng(4), r2 = rng(4);
  const au = new Auction();
  const g = G({ color: ['P', 'P'] });
  const a = au.makeLot('npc', 'pig', g, 0, 100, r1);
  const b = au.makeLot('npc', 'pig', g, 0, 100, r2, { animal: { line: '구름목장' } });
  const top = (l) => Math.max(...l.bidders.map((x) => x.max));
  assert.ok(top(b) > top(a), `${top(b)} > ${top(a)}`);
  assert.ok(BLOODLINE.PRICE === 10000000 && BLOODLINE.AUCTION_MUL > 1);
  assert.deepEqual(RPC.registerLine, ['animal', 'str']);
});

test('0.26 특수 효과: 보기만 예쁘고, 꾸미기 대회 점수만 조금', () => {
  const ids = Object.keys(ANIMAL_FX);
  assert.deepEqual(ids, ['petals', 'hearts', 'fireflies', 'cloud']);
  assert.equal(ANIMAL_FX.petals.price, 500000); assert.equal(ANIMAL_FX.cloud.price, 5000000);
  const base = { species: 'sheep', genes: G(), wear: { head: 'beret' } };
  const v0 = fashionScore(THEME_IDS[0], base).score, v1 = fashionScore(THEME_IDS[0], { ...base, fx: 'cloud' }).score;
  assert.ok(v1 > v0 && v1 - v0 <= 10, `${v0} → ${v1}`);
  // 모형: 구름·반딧불이를 달아도 깜빡이지 않는다
  for (const fx of ids) {
    const m = buildAnimal({ id: 1, species: 'sheep', wool: true, fx, genes: G() });
    m.inner.remove(m.far);
    assert.deepEqual(describe(zfights(m.root)), [], fx);
  }
});

test('0.26 마을 새 가게: 기부로 짓고, 블록·아이템·모형이 있다', () => {
  const want = { florist: 1000000, cafe: 1500000, tailor: 2000000, expo: 3000000, lighthouse: 5000000, plaza: 10000000 };
  for (const [id, cost] of Object.entries(want)) {
    assert.equal(VILLAGE_BY[id].cost, cost, id);
    assert.ok(VILLAGE.includes(VILLAGE_BY[id]));
  }
  for (const it of ['florist_shop', 'cafe_shop', 'tailor_shop', 'expo_hall', 'lighthouse', 'plaza']) {
    assert.equal(ITEMS[it].kind, 'block', it);
    assert.ok(!PRICES[it], `${it}는 팔 수 없다`);
  }
  for (const id of [B.FLORIST, B.CAFE, B.TAILOR, B.EXPO, B.LIGHTHOUSE, B.PLAZA, B.EXPO_DESK, B.TULIP_BED, B.FLOWER_CART, B.SUNFLOWER, B.EXPO_STATUE, B.EXPO_ARCH]) {
    const d = BLOCKS[id];
    assert.ok(d && d.decor, id);
    for (const r of [0, 1, 2, 3]) {
      const m = decorModel(d.decor, r);
      assert.ok(m && m.root, d.decor);
      assert.deepEqual(describe(zfights(m.root)), [], `${d.decor} ${r}`);
    }
  }
  // 꽃집·옷 가게 물건은 그 가게가 있어야 산다
  for (const e of SHOP_FLORIST) assert.equal(e.need, 'florist');
  for (const e of SHOP_TAILOR) { assert.equal(e.need, 'tailor'); assert.ok(!SHOP_WEAR.some((x) => x.id === e.id)); }
  assert.ok(SHOP_TAILOR.length >= 7);
  for (const e of [...SHOP_FLORIST, ...SHOP_TAILOR]) assert.ok(ALL_SHOP.includes(e), e.id);
  // 옷 가게 계절 신상: 계절마다 하나
  for (const ss of ['spring', 'summer', 'autumn', 'winter']) assert.equal(SHOP_TAILOR.filter((e) => WEAR[e.id].season === ss).length, 1, ss);
});

test('0.26 동물 전시장: 점수·등급, 울타리 늘리기, 섬 짓기, 저장', () => {
  const ex = newExpo();
  assert.equal(ex.pens.length, EXPO.PENS);
  assert.equal(expoScore(ex).total, 0);
  assert.equal(expoRank(0), 0);
  const plain = { name: '몽이', species: 'pig', genes: G({ color: ['P', 'P'] }) };
  const fancy = { name: '별이', species: 'peacock', genes: G({ color: ['V', 'V'], pattern: ['H', 'H'] }), line: '구름목장', fx: 'cloud', wear: { head: 'beret' } };
  assert.ok(animalPts(fancy) > animalPts(plain) * 3, `${animalPts(fancy)} vs ${animalPts(plain)}`);
  ex.pens[0].a = plain;
  const s1 = expoScore(ex).total;
  ex.pens[1].a = fancy;
  ex.pens[1].deco = { lamp: 1, flowers: 1 };
  const sc = expoScore(ex);
  assert.ok(sc.total > s1 && sc.species === 2 && sc.deco === EXPO.DECO.lamp.pts + EXPO.DECO.flowers.pts);
  assert.ok(reaction(fancy).length > 0);
  // 등급은 점수 순서대로, 보상은 있는 물건
  for (let i = 1; i < EXPO.RANKS.length; i++) {
    assert.ok(EXPO.RANKS[i].pts > EXPO.RANKS[i - 1].pts);
    assert.equal(expoRank(EXPO.RANKS[i].pts), i);
    for (const id in EXPO.RANKS[i].reward || {}) assert.ok(ITEMS[id], id);
  }
  assert.equal(penPrice(EXPO.PENS), EXPO.PEN_PRICES[0]);
  assert.equal(EXPO.PENS + EXPO.PEN_PRICES.length, EXPO.MAX);
  // 저장했다 읽어도 그대로, 이상한 것은 버린다
  const back = cleanExpo(JSON.parse(JSON.stringify({ ...ex, best: 2 })));
  assert.equal(back.pens[1].a.name, '별이'); assert.equal(back.best, 2);
  assert.equal(cleanExpo({ pens: [{ a: { species: 'dragon' } }] }).pens[0].a, null);
  assert.equal(cleanExpo(null).pens.length, EXPO.PENS);
  // 섬: 안내대·구름 문, 연 울타리만
  const w = new World();
  const L = buildExpoIsle(w, null, 5);
  assert.equal(w.get(...L.desk), B.EXPO_DESK);
  assert.equal(w.get(...L.gate), B.CLOUD_GATE);
  assert.equal(L.pens.length, EXPO.MAX);
  const fenced = (i) => w.get(L.pens[i][0] - 2, L.c[1] + 1, L.pens[i][1] - 2) === B.FENCE;
  assert.ok(fenced(0) && fenced(4) && !fenced(5));
  assert.equal(buildExpoIsle(w, L, 6), L, '다시 지으면 그대로');
  assert.ok(fenced(5), '울타리를 늘리면 세운다');
  assert.ok(w.get(Math.floor(L.arrive[0]), L.c[1], Math.floor(L.arrive[2])) !== B.AIR, '도착 자리에 땅');
  assert.deepEqual(expoLayout().desk, L.desk);
});

test('0.26 같이하기: 새 부탁과 판 번호', () => {
  assert.ok(PROTO >= 21);
  for (const k of ['buyExotic', 'expoPut', 'expoTake', 'expoBuyPen', 'expoBuyDeco', 'setAnimalFx', 'registerLine']) assert.ok(RPC[k], k);
  const g = { animals: { list: [{ id: 7 }] } };
  assert.deepEqual(decodeArgs(g, RPC.expoPut, [2, 7]), [2, g.animals.list[0]]);
  assert.equal(decodeArgs(g, RPC.expoPut, [2, 99]), null);
});

test('0.27 무역상의 배: 고향섬 옆 빈 하늘에, 모형은 깜빡이지 않는다', async () => {
  const { shipSpot, shipModel, ShipView } = await import('../src/ship.js');
  const { ISLANDS } = await import('../src/terrain.js');
  const H = ISLANDS.find((i) => i.id === 'home');
  const w = new World();
  const sp = shipSpot(w);
  const d = Math.hypot(sp.pos[0] - H.cx, sp.pos[2] - H.cz);
  assert.ok(d > H.r + 3 && d < H.r + 22, `${d}`);
  // 그 자리를 막으면 다른 자리
  for (let x = -3; x <= 3; x++) w.set(Math.floor(sp.pos[0]) + x, H.top, Math.floor(sp.pos[2]), B.STONE);
  const sp2 = shipSpot(w);
  assert.notDeepEqual(sp2.pos, sp.pos);
  const m = shipModel();
  assert.deepEqual(describe(zfights(m.root)), []);
  const scene = { children: [], add(o) { this.children.push(o); }, remove(o) { this.children = this.children.filter((c) => c !== o); } };
  const v = new ShipView(scene);
  v.update(0.1, true, w); assert.equal(scene.children.length, 1);
  v.update(0.1, false, w); assert.equal(scene.children.length, 0);
});

test('0.27 명가 혈통 가계도: 대수가 이어지고, 기록은 남는다', async () => {
  const { babyGen, addToLine, cleanLines, lineGens, LINEAGE } = await import('../src/lineage.js');
  const lines = { 구름: { species: 'pig', founder: '몽이', day: 2, tree: [] } };
  const f = { id: 1, name: '몽이', species: 'pig', genes: G({ color: ['P', 'P'] }), line: '구름', gen: 1 };
  addToLine(lines, f, 2);
  const mate = { id: 2, name: '돌이', species: 'pig', genes: G({ color: ['P', 'P'] }) };
  assert.equal(babyGen(f, mate, '구름'), 2);
  const c = { id: 3, name: '꼬마', species: 'pig', genes: G({ color: ['P', 'P'] }), line: '구름', gen: 2, parents: ['몽이', '돌이'] };
  addToLine(lines, c, 5);
  assert.equal(babyGen(c, f, '구름'), 3);
  // 이름을 바꿔도 같은 줄, 태어난 날은 그대로
  addToLine(lines, { ...c, name: '왕꼬마' }, 9);
  const gens = lineGens(lines.구름);
  assert.deepEqual(gens.map((x) => [x.gen, x.list.map((e) => e.name)]), [[1, ['몽이']], [2, ['왕꼬마']]]);
  assert.equal(gens[1].list[0].day, 5);
  assert.equal(addToLine(lines, { id: 9, name: 'x', species: 'pig', genes: G({ color: ['P', 'P'] }), line: '없음' }, 1), null);
  // 기록 수 제한: 창시자는 남는다
  for (let i = 0; i < LINEAGE.MAX + 20; i++) addToLine(lines, { id: 100 + i, name: 'n' + i, species: 'pig', genes: G({ color: ['P', 'P'] }), line: '구름', gen: 3 }, 10);
  assert.equal(lines.구름.tree.length, LINEAGE.MAX);
  assert.ok(lines.구름.tree.some((e) => e.gen === 1));
  // 0.26 저장 (기록 없음): 살아 있는 혈통 동물로 채운다
  const old = cleanLines({ 별: { species: 'pig', founder: '별님', day: 1 } }, [{ id: 5, name: '별님', species: 'pig', genes: G({ color: ['P', 'P'] }), line: '별' }, { id: 6, name: '아기', species: 'pig', genes: G({ color: ['P', 'P'] }), line: '별' }]);
  assert.deepEqual(old.별.tree.map((e) => [e.name, e.gen]), [['별님', 1], ['아기', 2]]);
  assert.deepEqual(cleanLines(null), {});
});
