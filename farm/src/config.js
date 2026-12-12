// 밸런스 값은 되도록 이 파일 한 곳에서 조정한다.
import { MUTANTS } from './mutants.js';
import { WEAR } from './wear.js';
import { FISH, DISHES } from './fishing.js';
import { GAME_DAY, SEASON_CROPS, seedOfCrop } from './season.js';
// 세계 크기 (0.19: 128×128 → 512×512). OX·OZ: 원래 세계(0~127)가 가운데에 오도록 밀어 둔 칸 수.
// 바깥에서 쓰는 좌표는 그대로이고 -OX ~ SX-OX-1 까지 쓸 수 있다 (고향섬 64,64에서 사방으로 250칸쯤)
export const WORLD = { SX: 512, SY: 64, SZ: 512, CHUNK: 16, OX: 192, OZ: 192 };
// 0.18까지의 세계 크기 (예전 저장 파일 읽기)
export const OLD_WORLD = { SX: 128, SY: 64, SZ: 128, OX: 0, OZ: 0 };

export const TIME = {
  DAY: GAME_DAY,       // 하루 길이(초) = 600
  START: 0.3,          // 첫날 시작 시각 (0=자정, 0.25=아침, 0.5=정오)
};

export const PLAYER = {
  WIDTH: 0.6, HEIGHT: 1.8, EYE: 1.62,
  WALK: 4.3, SNEAK: 1.7, RUN: 6.6, JUMP: 8.6, GRAVITY: 28,
  REACH: 5.5,
  VOID_Y: -24,
};

export const CROP = {
  // 단계별 성장 시간(초, 젖은 밭에서). 0~3단계, 3단계가 다 자란 상태
  wheat: { stage: 40 },
  carrot: { stage: 55 },
  clover: { stage: 35 },
  // 0.21: 감자·토마토·딸기·호박 대신 계절 작물 (season.js SEASON_CROPS)
  ...Object.fromEntries(Object.entries(SEASON_CROPS).map(([k, c]) => [k, { stage: c.stage, season: c.season }])),
  WET_TIME: 600,       // 물 준 밭이 젖어 있는 시간
};

export const ANIMAL = {
  MAX: 200,                // 길들인 동물 상한 (야생은 따로 섬마다 몇 마리)
  FAR: 22,                 // 이보다 멀면 간단한 모델로 그리고 덜 자주 생각한다
  TAME_NEED: 100,          // 길들이기에 필요한 호감도
  LOVE_TIME: 30,           // 사랑 상태 유지 시간
  BREED_COOLDOWN: 240,     // 번식 뒤 다시 번식하기까지
  GROW_TIME: 300,          // 새끼가 다 자라는 시간
  HUNGER_DECAY: 100 / 900, // 초당 배고픔 감소 (가득 → 0 까지 15분)
  LURE_RANGE: 9,
  MUTATION: 0.02,          // 유전자 하나가 돌연변이를 일으킬 확률
  // 동물 값의 바탕 (종류별), 희귀도(0~4)별 배수
  PRICE: { chicken: 12, duck: 14, rabbit: 18, sheep: 28, pig: 32, cow: 40, goose: 60, goat: 70, alpaca: 90, peacock: 200 },
  RARE_MUL: [1, 1.8, 25, 50, 120, 400], // 0.24: 돌연변이는 하루 생산보다 비싸게 (0.25: 황금·무지개 더 올림)
};

// 생산물의 바탕값. 돌연변이 색(황금·무지개·별빛…)의 생산물은 배수만큼 비싸다 (mutants.js)
export const PRODUCT_PRICE = { egg: 6, duck_egg: 7, truffle: 18, clover4: 14, milk: 12, goose_egg: 14, goat_milk: 18, fleece: 26, peacock_feather: 45 };
export const VARIANT_MUL = Object.fromEntries(MUTANTS.map((m) => [m.v, m.mul]));
export const PRICES = {
  wool_w: 12, wool_k: 12, wool_b: 12, wool_p: 22,
  // 씨앗 (0.16.2): 산 값의 절반쯤 (되팔아 남지 않게)
  seed_wheat: 1, seed_clover: 1,
  wheat: 3, carrot: 4, clover: 3, apple: 4, bread: 12,
};
for (const [k, c] of Object.entries(SEASON_CROPS)) {
  PRICES[k] = c.price;
  if (c.seed) PRICES[c.seed] = Math.max(1, Math.floor(c.pack[1] / c.pack[0] / 2));
}
// 0.21에서 없어진 물건: 예전 저장에 남아 있으면 이 값으로 돌려준다
export const REMOVED_ITEMS = {
  potato: 5, seed_tomato: 2, tomato: 6, seed_strawberry: 2, strawberry: 8, seed_pumpkin: 6, pumpkin: 18,
  feed: 1, cake: 30, dish_hashbrown: 40, dish_tomatostew: 72, dish_strawmilk: 52, dish_porridge: 70,
  // 0.24: 팔기만 하던 요리 (먹어도 기운이 없던 것)
  dish_pie: 64, dish_risotto: 120, dish_peasrice: 40, dish_matang: 46,
};
export { seedOfCrop };
for (const m of MUTANTS) PRICES['wool_' + m.k.toLowerCase()] = m.wool;
for (const k in WEAR) if (!WEAR[k].unique) PRICES[k] = Math.round(WEAR[k].price / 2);
for (const f of FISH) PRICES[f.id] = f.price;
for (const d of DISHES) PRICES[d.id] = d.price;
for (const k in PRODUCT_PRICE) {
  PRICES[k] = PRODUCT_PRICE[k];
  for (const v in VARIANT_MUL) PRICES[`${k}_${v}`] ??= Math.round(PRODUCT_PRICE[k] * VARIANT_MUL[v]);
}

export const SHOP = [
  { id: 'seed_wheat', n: 5, price: 6 },
  { id: 'carrot', n: 3, price: 12 },
  { id: 'seed_clover', n: 5, price: 14 },
  { id: 'apple', n: 3, price: 14 },
  { id: 'bread', n: 2, price: 26 },
  { id: 'dirt', n: 16, price: 8 },
  { id: 'planks', n: 16, price: 20 },
  { id: 'fence', n: 8, price: 18 },
  { id: 'nametag', n: 1, price: 10 },
  { id: 'trough', n: 1, price: 15 },
  { id: 'bed', n: 1, price: 40 },
  { id: 'fishing_rod', n: 1, price: 120 },
  { id: 'kitchen', n: 1, price: 120 },
];

// 목장개 (상점 → 개)
export const SHOP_PET = [
  { id: 'dog_collie', n: 1, price: 1200 },
  { id: 'dog_corgi', n: 1, price: 800 },
  { id: 'dog_shiba', n: 1, price: 800 },
  { id: 'dog_golden', n: 1, price: 1000 },
];

// 장식 (상점 → 장식): 돈이 많을 때 목장을 꾸미는 큰 장식물
export const SHOP_DECOR = [
  { id: 'scarecrow', n: 1, price: 600 },
  { id: 'arch', n: 1, price: 2500 },
  { id: 'fountain', n: 1, price: 12000 },
  { id: 'windmill', n: 1, price: 35000 },
  { id: 'statue_gold', n: 1, price: 100000 },
  { id: 'statue_rainbow', n: 1, price: 250000 },
  { id: 'crystal', n: 1, price: 500000 },
];

// 동물 옷·장식 (상점 → 꾸미기, 0.13)
export const SHOP_WEAR = Object.keys(WEAR).filter((id) => !WEAR[id].unique && !WEAR[id].season && !WEAR[id].shop).map((id) => ({ id, n: 1, price: WEAR[id].price }));

// 0.26 마을 가게: 지어야 살 수 있다 (need: 마을 건물)
export const SHOP_FLORIST = [
  { id: 'tulip_bed', n: 1, price: 30000, need: 'florist' },
  { id: 'sunflower', n: 1, price: 50000, need: 'florist' },
  { id: 'flower_cart', n: 1, price: 80000, need: 'florist' },
];
export const SHOP_TAILOR = Object.keys(WEAR).filter((id) => WEAR[id].shop === 'tailor').map((id) => ({ id, n: 1, price: WEAR[id].price, need: 'tailor' }));

// 건축·장식 (상점 → 건축)
export const SHOP_BUILD = [
  { id: 'glass', n: 8, price: 30 },
  { id: 'door', n: 1, price: 25 },
  { id: 'slab_stone', n: 8, price: 16 },
  { id: 'slab_planks', n: 8, price: 14 },
  { id: 'stone_brick', n: 16, price: 24 },
  { id: 'lantern', n: 2, price: 30 },
  { id: 'pot', n: 2, price: 18 },
  { id: 'sand', n: 16, price: 10 },
];
// 시설 (상점 → 시설). bag: 가방 9칸 늘리기 (단계별 값)
export const SHOP_FACILITY = [
  { id: 'sprinkler', n: 1, price: 250 },
  { id: 'feeder', n: 1, price: 600 },
  { id: 'nursery', n: 1, price: 900 },
  { id: 'collector', n: 1, price: 1800 },
  { id: 'harvester', n: 1, price: 12000 },
];
// 농기계 (상점 → 농기계). 한 번 탭으로 넓은 밭을 갈고·물 주고·심고·거둔다
export const SHOP_MACHINE = [
  { id: 'tiller', n: 1, price: 3000 },
  { id: 'tractor', n: 1, price: 20000 },
  { id: 'combine', n: 1, price: 80000 },
  { id: 'skyfarmer', n: 1, price: 150000 },
];
export const BAG = { STEP: 9, PRICES: [500, 1500, 5000, 15000] };
export const FACILITY = {
  SPRINKLER_R: 2,      // 스프링클러: 둘레 칸 수 (2면 5×5)
  FEEDER_R: 8,         // 자동 급식기: 여물통을 채우는 거리
  FEEDER_FILL: 32,     // 여물통이 이보다 적으면 채운다
  NURSERY_R: 8,        // 육아방: 새끼가 빨리 자라는 거리
  NURSERY_MUL: 2,
  COLLECTOR_R: 7,      // 수거함: 떨어진 물건을 모으는 거리
  HARVESTER_R: 4,      // 자동 수확기: 둘레 칸 수 (4면 9×9)
  HARVESTER_DY: [-2, 1],
  HARVESTER_T: 3,      // 몇 초마다 살펴보는가
};

export const TROUGH = {
  MAX: 64,        // 여물통 하나에 넣을 수 있는 먹이 수
  RANGE: 12,      // 이 거리 안의 동물이 먹으러 온다
  HUNGRY: 55,     // 배고픔이 이보다 낮으면 먹으러 간다
};

// 양털 색 (보통 색 + 돌연변이 색). 양털 2개로 같은 색 양털 블록을 만든다
export const WOOL_COLORS = ['w', 'k', 'b', 'p', ...MUTANTS.map((m) => m.k.toLowerCase())];

// 클로버 교환: 클로버 몇 개로 네잎클로버 하나 (색 네잎클로버는 색 토끼만 찾아 온다)
export const CLOVER_COST = 6;
export const RECIPES = [
  { out: 'planks', n: 4, need: { log: 1 } },
  { out: 'fence', n: 2, need: { planks: 3 } },
  { out: 'stone_brick', n: 4, need: { stone: 4 } },
  { out: 'trough', n: 1, need: { planks: 5 } },
  { out: 'chest', n: 1, need: { planks: 8 } },
  { out: 'bread', n: 1, need: { wheat: 3 } },
  // wool: 아무 색 양털
  { out: 'bed', n: 1, need: { planks: 3, wool: 3 } },
  { out: 'door', n: 1, need: { planks: 6 } },
  { out: 'slab_planks', n: 6, need: { planks: 3 } },
  { out: 'slab_stone', n: 6, need: { stone: 3 } },
  { out: 'glass', n: 2, need: { sand: 3 } },
  { out: 'kitchen', n: 1, need: { planks: 6, stone: 3 } },
  ...WOOL_COLORS.map((c) => ({ out: 'woolblock_' + c, n: 1, need: { ['wool_' + c]: 2 } })),
  // 조리대 곁에서 만든다 (fish: 아무 물고기)
  ...DISHES.map((d) => ({ out: d.id, n: 1, need: d.need, req: 'kitchen' })),
  // 클로버 교환 (가방 → 클로버 교환): 팔아도 클로버값보다 싸게 (클로버 3코인)
  { out: 'clover4', n: 1, need: { clover: CLOVER_COST }, req: 'clover' },
  // 0.24: 메달 교환 (게시판 → 메달). 돈으로 살 수 없는 것
  { out: 'clover4_gold', n: 1, need: { medal: 3 }, req: 'medal' },
  { out: 'star_dust', n: 1, need: { medal: 8 }, req: 'medal' },
  { out: 'medal_ribbon', n: 1, need: { medal: 15 }, req: 'medal' },
  { out: 'laurel', n: 1, need: { medal: 25 }, req: 'medal' },
  { out: 'galaxy_dust', n: 1, need: { medal: 40 }, req: 'medal' },
  { out: 'honor_monument', n: 1, need: { medal: 60 }, req: 'medal' },
  // 0.25: 더 늘린 교환품
  { out: 'clover4_rainbow', n: 1, need: { medal: 8 }, req: 'medal' },
  { out: 'clover4_star', n: 1, need: { medal: 20 }, req: 'medal' },
  { out: 'medal_cape', n: 1, need: { medal: 30 }, req: 'medal' },
  { out: 'hall_of_fame', n: 1, need: { medal: 150 }, req: 'medal' },
  // 0.25: 계절 한정 (그 계절에만 바꿀 수 있어요)
  { out: 'sakura_crown', n: 1, need: { medal: 20 }, req: 'medal', season: 'spring' },
  { out: 'flower_lei', n: 1, need: { medal: 20 }, req: 'medal', season: 'summer' },
  { out: 'acorn_hat', n: 1, need: { medal: 20 }, req: 'medal', season: 'autumn' },
  { out: 'earmuffs', n: 1, need: { medal: 20 }, req: 'medal', season: 'winter' },
];

// 0.24: 명예 메달 — 돈이 많아져도 주문·대회를 할 까닭
// contest: 품평회 [동네, 지역, 전국]의 1~3등 · fashion·event: 1~3등
// 0.25: 메달은 대회(품평회·꾸미기·기념)에서만. contest: [동네, 지역, 전국, 세계]의 1~3등
export const MEDAL = { contest: [[2, 1, 0], [4, 2, 1], [8, 4, 2], [15, 8, 4]], fashion: [4, 2, 1], event: [10, 5, 3] };

export const WEATHER = {
  RAIN_CHANCE: 0.35,          // 맑음이 끝날 때 비가 올 확률
  RAIN: [70, 180],            // 비 오는 시간(초) 범위
  CLEAR: [200, 460],          // 맑은 시간(초) 범위
};

export const BOARD = {
  ORDERS: 3,                  // 게시판에 걸리는 주문 수
  CONTEST_DAYS: 3,            // 품평회 주제가 바뀌는 날 수
};

// 품평회 등급: 동네 → 지역 → 전국. 아래 등급에서 1등을 해야 다음 등급이 열린다
// top: 경쟁자 1등 점수 [바탕, 오를 때마다 더할 값, 최대]
export const CONTEST_TIERS = [
  { name: '동네', fee: 0, top: [42, 5, 94] },
  { name: '지역', fee: 200, top: [66, 3, 96], prize: [[700, 3], [320, 1], [120, 0]] },
  { name: '전국', fee: 1000, top: [82, 2, 99], prize: [[5000, 6], [2000, 2], [700, 0]] },
  // 0.25: 세계 품평회 (전국 1등 뒤에 열림). 상대가 아주 강하다
  { name: '세계', fee: 5000, top: [91, 1, 99], prize: [[20000, 10], [8000, 4], [3000, 0]] },
];

// 구름마을 발전: 코인을 기부해 건물을 짓는다
export const VILLAGE = [
  { id: 'auction', name: '경매장', cost: 1200, desc: '마을 사람들과 동물을 사고팔아요. 원하는 동물을 의뢰할 수도 있어요.' },
  // 0.26: 큰 기부로 짓는 마을 가게 (목장을 꾸미고 동물을 뽐내는 곳. 일을 빨리 해 주는 것은 없다)
  { id: 'florist', name: '꽃집', cost: 1000000, icon: '💐', desc: '꽃 장식(튤립 화단·꽃수레·해바라기)을 팔아요.' },
  { id: 'cafe', name: '카페', cost: 1500000, icon: '☕', desc: '마을 사람들이 모여 귀한 동물 소문을 나눠요. 숨은 유전자를 가진 야생 동물·경매 동물 이야기를 들을 수 있어요.' },
  { id: 'tailor', name: '옷 가게', cost: 2000000, icon: '🧵', desc: '새 동물 옷을 팔고, 계절마다 신상이 들어와요.' },
  { id: 'expo', name: '동물 전시장', cost: 3000000, icon: '🏛', desc: '내 동물을 전시하는 섬. 구경 온 마을 사람들이 감탄하고, 전시 점수로 등급과 칭호·장식을 받아요.' },
  { id: 'lighthouse', name: '등대', cost: 5000000, icon: '🗼', desc: '밤바다를 비추는 등대. 해외 무역상이 길을 잘 찾아 귀한 색 동물을 한 마리 더 데려와요.' },
  { id: 'plaza', name: '축제 광장', cost: 10000000, icon: '🎪', desc: '마을 사람들이 모여 춤추는 광장. 기념일과 주말 밤에는 불꽃놀이가 열려요.' },
];
export const VILLAGE_BY = Object.fromEntries(VILLAGE.map((v) => [v.id, v]));

// 0.26 동물 특수 효과: 한 마리에 하나 (값을 다시 내면 바꿀 수 있다). 꾸미기 대회 점수가 조금 오른다
export const ANIMAL_FX = {
  petals: { name: '꽃잎 발자국', icon: '🌸', price: 500000, fashion: 3, desc: '걸을 때마다 꽃잎이 흩날려요.' },
  hearts: { name: '하트 방울', icon: '💗', price: 1000000, fashion: 4, desc: '머리 위로 하트가 몽글몽글 피어올라요.' },
  fireflies: { name: '반딧불이', icon: '✨', price: 2000000, fashion: 6, desc: '반딧불이가 둘레를 맴돌아요. 밤에 더 예뻐요.' },
  cloud: { name: '작은 구름', icon: '☁️', price: 5000000, fashion: 8, desc: '머리 위에 작은 구름이 따라다녀요. 가끔 무지개도 떠요.' },
};

// 0.26 명가 혈통: 이름을 지어 등록하면 그 동물의 새끼·손주에게 혈통 이름이 이어진다 ('구름목장 은하수 돼지')
export const BLOODLINE = { PRICE: 10000000, MIN: 2, MAX: 8, AUCTION_MUL: 1.3 };

// 0.26 동물 전시장
export const EXPO = {
  PENS: 4, MAX: 12,                       // 처음 울타리 4칸, 12칸까지 늘린다
  PEN_PRICES: [500000, 700000, 1000000, 1300000, 1600000, 2000000, 2500000, 3000000],
  DECO: {
    sign: { name: '이름 팻말', icon: '🪧', price: 200000, pts: 4, desc: '동물 이름과 혈통을 적은 팻말.' },
    flowers: { name: '꽃 장식', icon: '🌷', price: 400000, pts: 6, desc: '울타리 둘레에 꽃 화분.' },
    fence: { name: '하얀 울타리', icon: '🤍', price: 300000, pts: 5, desc: '울타리를 하얗게 칠해요.' },
    lamp: { name: '전시 조명', icon: '💡', price: 600000, pts: 8, desc: '밤에도 동물을 환하게 비춰요.' },
  },
  // 전시 점수로 오르는 등급: 칭호와 보상 (한 번만)
  RANKS: [
    { pts: 0, title: '작은 전시장' },
    { pts: 120, title: '동네 구경거리', reward: { expo_rosette: 1 } },
    { pts: 300, title: '마을 명소', reward: { expo_statue: 1 } },
    { pts: 600, title: '지역 명소', reward: { star_dust: 3 } },
    { pts: 1000, title: '전국 명소', reward: { expo_arch: 1 } },
    { pts: 1600, title: '세계적인 동물원', reward: { galaxy_dust: 2 } },
  ],
};

// 0.26 최고급 수집가 경매 (특별 경매 날에 함께 열린다): 다른 데서는 못 구하는 동물
export const COLLECTOR = { LOTS: 2, VALUE: [[4000000, 15000000], [8000000, 30000000]] };

// 경매장
export const AUCTION = {
  LOTS: 4,                    // 매일 아침 올라오는 동물 수
  SPECIAL_DAYS: 7,            // 이 날마다 황금 이상만 나오는 특별 경매
  END: [0.30, 0.55],          // 아침 6시부터 마감까지 (하루 비율)
  LIST_TIME: 0.35,            // 내 동물 출품 기간 (하루 비율)
  SNIPE: 30,                  // 마감 직전 입찰이 들어오면 이만큼(초) 늘린다
  FEE: 0.05,                  // 내 동물이 팔리면 떼는 수수료
  MAX_LIST: 3,                // 한 번에 올릴 수 있는 내 동물 수
  MAX_REQ: 2,                 // 한 번에 맡길 수 있는 의뢰 수
  MYSTERY: 0.2,               // 숨은 유전자를 알 수 없는 동물의 비율
};

// 예전(0.10까지) 구름 정류장에서 띄운 섬. 0.11부터 새로 띄울 수 없고, 이미 띄운 섬은 그대로 남는다
// (흙을 놓아 스스로 땅을 넓힌다)
export const ISLAND_SHOP = {
  PRICES: [1000, 2500, 5000, 9000, 15000, 22000, 30000, 40000],
  SLOTS: [[87, 84], [41, 104], [110, 84], [91, 107], [30, 21], [18, 104], [114, 107], [114, 18]],
  R: 8,
  // 넓히기: 단계마다 반지름과 값 (빈 하늘에만 평평한 땅을 더한다)
  EXPAND: [{ r: 11, price: 15000 }, { r: 14, price: 40000 }, { r: 17, price: 100000 }, { r: 20, price: 250000 }],
  KINDS: {
    field: { name: '들판섬', desc: '평평한 빈 섬. 목장을 넓히기 좋아요.' },
    flower: { name: '꽃섬', desc: '꽃이 가득하고, 은회색·띠무늬 유전자를 가진 야생 토끼가 살아요.' },
    lake: { name: '호수섬', desc: '맑은 호수가 있고, 하늘빛 유전자를 가진 야생 오리가 살아요.' },
    grove: { name: '숲속섬', desc: '사과나무와 나무가 많고, 크림색 유전자를 가진 야생 돼지가 살아요.' },
  },
};
