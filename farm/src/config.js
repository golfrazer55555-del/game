// 밸런스 값은 되도록 이 파일 한 곳에서 조정한다.
export const WORLD = { SX: 128, SY: 64, SZ: 128, CHUNK: 16 };

export const TIME = {
  DAY: 600,            // 하루 길이(초)
  START: 0.3,          // 첫날 시작 시각 (0=자정, 0.25=아침, 0.5=정오)
};

export const PLAYER = {
  WIDTH: 0.6, HEIGHT: 1.8, EYE: 1.62,
  WALK: 4.3, SNEAK: 1.7, JUMP: 8.6, GRAVITY: 28,
  REACH: 5.5,
  VOID_Y: -24,
};

export const CROP = {
  // 단계별 성장 시간(초, 젖은 밭에서). 0~3단계, 3단계가 다 자란 상태
  wheat: { stage: 40 },
  carrot: { stage: 55 },
  clover: { stage: 35 },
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
  PRICE: { chicken: 12, duck: 14, rabbit: 18, sheep: 28, pig: 32, cow: 40 },
  RARE_MUL: [1, 1.8, 6, 9, 20],
};

// 생산물의 바탕값. 희귀한 색(황금·무지개·별빛)의 생산물은 배수만큼 비싸다
export const PRODUCT_PRICE = { egg: 5, duck_egg: 7, truffle: 22, clover4: 14, milk: 12 };
export const VARIANT_MUL = { gold: 16, rainbow: 30, star: 80 };
export const PRICES = {
  egg_gold: 90, milk_gold: 120,
  wool_w: 8, wool_k: 12, wool_b: 12, wool_p: 22, wool_g: 110, wool_r: 160, wool_x: 420,
  wheat: 3, carrot: 4, clover: 3, apple: 4, bread: 12,
};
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
];

export const TROUGH = {
  MAX: 64,        // 여물통 하나에 넣을 수 있는 먹이 수
  RANGE: 12,      // 이 거리 안의 동물이 먹으러 온다
  HUNGRY: 55,     // 배고픔이 이보다 낮으면 먹으러 간다
};

export const RECIPES = [
  { out: 'planks', n: 4, need: { log: 1 } },
  { out: 'fence', n: 2, need: { planks: 3 } },
  { out: 'stone_brick', n: 4, need: { stone: 4 } },
  { out: 'trough', n: 1, need: { planks: 5 } },
  { out: 'chest', n: 1, need: { planks: 8 } },
  { out: 'bread', n: 1, need: { wheat: 3 } },
  // wool: 아무 색 양털
  { out: 'bed', n: 1, need: { planks: 3, wool: 3 } },
];

export const WEATHER = {
  RAIN_CHANCE: 0.35,          // 맑음이 끝날 때 비가 올 확률
  RAIN: [70, 180],            // 비 오는 시간(초) 범위
  CLEAR: [200, 460],          // 맑은 시간(초) 범위
};

export const BOARD = {
  ORDERS: 3,                  // 게시판에 걸리는 주문 수
  CONTEST_DAYS: 3,            // 품평회 주제가 바뀌는 날 수
};
