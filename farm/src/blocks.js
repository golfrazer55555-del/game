// 블록 정의. id는 저장 파일에 들어가므로 순서를 바꾸지 말 것.
import { MUTANTS, OLD_MUTANT } from './mutants.js';
import { EVENTS } from './season.js';

export const B = {
  AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, SAND: 4, LOG: 5, LEAVES: 6, PLANKS: 7,
  FARM: 8, FARM_WET: 9, FENCE: 10, SHIPBOX: 11, CROP: 12, FLOWER: 13, TALLGRASS: 14, BRICK: 15,
  TROUGH: 16, BED: 17, WATER: 18, CHEST: 19, BOARD: 20, APPLE_LEAVES: 21,
  // 0.3: 건축·장식, 시설, 마을 건물
  GLASS: 22, DOOR: 23, DOOR_OPEN: 24, SLAB_STONE: 25, SLAB_PLANKS: 26, LANTERN: 27, POT: 28,
  WOOL_W: 29, WOOL_K: 30, WOOL_B: 31, WOOL_P: 32, WOOL_G: 33, WOOL_R: 34, WOOL_X: 35,
  SPRINKLER: 36, FEEDER: 37, NURSERY: 38, COLLECTOR: 39, AUCTION: 40, STATION: 41, MILL: 42,
  // 0.6: 새 돌연변이 양털 블록, 자동 수확기 (V·Y·E·Q·D·Z·F는 0.13에서 없앤 색: 남은 색으로 그린다)
  WOOL_V: 43, WOOL_Y: 44, WOOL_E: 45, WOOL_Q: 46, WOOL_D: 47, WOOL_Z: 48, WOOL_F: 49, WOOL_I: 50,
  HARVESTER: 51,
  // 0.7: 장식 (위쪽 모양은 decor.js가 따로 그린다)
  SCARECROW: 52, ARCH: 53, FOUNTAIN: 54, WINDMILL: 55, STATUE_GOLD: 56, STATUE_RAINBOW: 57, CRYSTAL: 58, KITCHEN: 59,
  // 0.18: 도감·대회 보상 장식 (돈으로 살 수 없다)
  DEX_TROPHY: 60, FISH_FOUNTAIN: 61, STAR_STAGE: 62,
  // 0.20: 경매장 섬(경매대·구름 문), 계절 장식
  AUCTION_DESK: 63, CLOUD_GATE: 64, CHERRY_TREE: 65, PARASOL: 66, PUMPKIN_LANTERN: 67, MAPLE_TREE: 68, SNOWMAN: 69, XMAS_TREE: 70,
  // 0.22: 기념 대회 우승 트로피
  EVENT_TROPHY: 71,
  // 0.23: 행사마다 다른 기념 트로피 (72~79, EV_TROPHY 차례)
  // 0.24: 명예 메달로 바꾸는 기념비
  HONOR: 80,
  // 0.25: 명예의 전당 (메달 150)
  HALL_OF_FAME: 81,
  // 0.26: 마을 가게(꽃집·카페·옷 가게·등대·축제 광장), 동물 전시장 문·안내대, 꽃 장식, 전시장 보상 장식
  FLORIST: 82, CAFE: 83, TAILOR: 84, EXPO: 85, LIGHTHOUSE: 86, PLAZA: 87, EXPO_DESK: 88,
  TULIP_BED: 89, FLOWER_CART: 90, SUNFLOWER: 91, EXPO_STATUE: 92, EXPO_ARCH: 93,
};

// 아틀라스 타일 번호 (atlas.js와 짝)
export const T = {
  GRASS_TOP: 0, GRASS_SIDE: 1, DIRT: 2, STONE: 3, SAND: 4, LOG_SIDE: 5, LOG_TOP: 6, LEAVES: 7, PLANKS: 8,
  FARM: 9, FARM_WET: 10, FENCE: 11, BOX_SIDE: 12, BOX_TOP: 13, FLOWER: 14, TALLGRASS: 15,
  WHEAT: 16, CARROT: 20, CLOVER: 24, BRICK: 28,
  TROUGH: 29, HAY: 30, BED_TOP: 31, BED_SIDE: 32, CARROT_PILE: 33, CLOVER_PILE: 34,
  WATER: 35, CHEST_TOP: 36, CHEST_SIDE: 37, BOARD: 38, APPLE_PILE: 39, BREAD_PILE: 40, LEAVES_APPLE: 41,
  GLASS: 42, DOOR_LOW: 43, DOOR_TOP: 44, LANTERN: 45, POT: 46,
  WOOL_W: 47, WOOL_K: 48, WOOL_B: 49, WOOL_P: 50, WOOL_G: 51, WOOL_R: 52, WOOL_X: 53,
  METAL: 54, FEEDER_TOP: 55, FEEDER_SIDE: 56, NURSERY_TOP: 57, NURSERY_SIDE: 58, COLLECTOR_TOP: 59, COLLECTOR_SIDE: 60,
  AUCTION_TOP: 61, AUCTION_SIDE: 62, STATION_TOP: 63, STATION_SIDE: 64, MILL_TOP: 65, MILL_SIDE: 66, FEED_PILE: 67,
  WOOL_V: 68, WOOL_Y: 69, WOOL_E: 70, WOOL_Q: 71, WOOL_D: 72, WOOL_Z: 73, WOOL_F: 74, WOOL_I: 75,
  HARVESTER_TOP: 76, HARVESTER_SIDE: 77,
  KITCHEN_TOP: 78, KITCHEN_SIDE: 79,
  TOMATO: 80, POTATO: 84, PUMPKIN: 88, STRAWBERRY: 92, // 작물: 4단계씩
  PEA: 96, CABBAGE: 100, WATERMELON: 104, CORN: 108, SWEETPOTATO: 112, NAPA: 116, SPINACH: 120, RADISH: 124, // 0.21 계절 작물
};

// shape: cube | cross | fence | trough | bed | water | door | slab | model | none
// model: boxes [[x0,y0,z0,x1,y1,z1(16분의 1), 타일]] 로 그리는 작은 물건. glow면 밤에도 밝다
// height: 몸이 부딪히는 높이 (여물통·침대는 반 칸)
// solid: 몸이 막히는가   opaque: 옆 면을 가리는가
// hard: 맨손으로 캐는 시간(초)   drop: 캤을 때 얻는 아이템
export const BLOCKS = [];
function def(id, o) {
  BLOCKS[id] = Object.assign({ id, shape: 'cube', solid: true, opaque: true, height: 1, hard: 0.6, drop: null, name: '' }, o);
}
def(B.AIR, { shape: 'none', solid: false, opaque: false, hard: 0, name: '공기' });
def(B.GRASS, { tiles: [T.GRASS_TOP, T.GRASS_SIDE, T.DIRT], hard: 0.6, drop: 'dirt', name: '풀' });
def(B.DIRT, { tiles: [T.DIRT, T.DIRT, T.DIRT], hard: 0.5, drop: 'dirt', name: '흙' });
def(B.STONE, { tiles: [T.STONE, T.STONE, T.STONE], hard: 1.6, drop: 'stone', name: '돌' });
def(B.SAND, { tiles: [T.SAND, T.SAND, T.SAND], hard: 0.5, drop: 'sand', name: '모래' });
def(B.LOG, { tiles: [T.LOG_TOP, T.LOG_SIDE, T.LOG_TOP], hard: 1.2, drop: 'log', name: '통나무' });
def(B.LEAVES, { tiles: [T.LEAVES, T.LEAVES, T.LEAVES], opaque: false, hard: 0.2, drop: null, name: '나뭇잎' });
def(B.PLANKS, { tiles: [T.PLANKS, T.PLANKS, T.PLANKS], hard: 0.9, drop: 'planks', name: '판자' });
def(B.FARM, { tiles: [T.FARM, T.DIRT, T.DIRT], hard: 0.5, drop: 'dirt', name: '밭' });
def(B.FARM_WET, { tiles: [T.FARM_WET, T.DIRT, T.DIRT], hard: 0.5, drop: 'dirt', name: '젖은 밭' });
def(B.FENCE, { shape: 'fence', opaque: false, tiles: [T.FENCE, T.FENCE, T.FENCE], hard: 0.8, drop: 'fence', name: '울타리' });
// 0.20: 상점 → 상점 (계산대 + 주인 NPC, 위쪽은 decor.js)
def(B.SHIPBOX, { shape: 'model', solid: true, opaque: false, hard: 1.2, drop: 'shipbox', name: '상점', decor: 'shop',
  boxes: [[0, 0, 3, 16, 10, 13, T.PLANKS]] });
def(B.CROP, { shape: 'cross', solid: false, opaque: false, hard: 0, name: '작물' });
def(B.FLOWER, { shape: 'cross', solid: false, opaque: false, tiles: [T.FLOWER], hard: 0, name: '클로버 꽃' });
def(B.TALLGRASS, { shape: 'cross', solid: false, opaque: false, tiles: [T.TALLGRASS], hard: 0, name: '풀숲' });
def(B.BRICK, { tiles: [T.BRICK, T.BRICK, T.BRICK], hard: 1.6, drop: 'stone_brick', name: '돌벽돌' });
// 여물통: 먹이를 넣어 두면 근처의 길들인 동물이 배고플 때 먹으러 온다
def(B.TROUGH, { shape: 'trough', height: 0.5, opaque: false, tiles: [T.TROUGH, T.TROUGH, T.TROUGH], hard: 0.8, drop: 'trough', name: '여물통' });
// 침대: 밤에 자면 아침이 되고, 다시 시작하는 곳이 된다
def(B.BED, { shape: 'bed', height: 9 / 16, opaque: false, tiles: [T.BED_TOP, T.BED_SIDE, T.PLANKS], hard: 0.6, drop: 'bed', name: '침대' });

// 물: 연못섬에만 있다. 지나갈 수 있고, 캘 수 없다
def(B.WATER, { shape: 'water', solid: false, opaque: false, tiles: [T.WATER, T.WATER, T.WATER], hard: 9999, name: '물' });
// 상자: 물건을 넣어 두는 곳
def(B.CHEST, { tiles: [T.CHEST_TOP, T.CHEST_SIDE, T.CHEST_TOP], hard: 0.9, drop: 'chest', name: '상자' });
// 게시판: 주문과 품평회
// 0.20: 기둥 두 개에 판이 달린 게시판 (판·지붕은 decor.js)
def(B.BOARD, { shape: 'model', solid: true, opaque: false, hard: 1.2, drop: 'board', name: '게시판', decor: 'board',
  boxes: [[1, 0, 7, 3, 16, 9, T.LOG_SIDE], [13, 0, 7, 15, 16, 9, T.LOG_SIDE]] });
// 사과나무 잎: 과수원섬에 있다. 가끔 사과가 떨어지고, 캐면 사과가 잘 나온다
def(B.APPLE_LEAVES, { tiles: [T.LEAVES_APPLE, T.LEAVES_APPLE, T.LEAVES_APPLE], opaque: false, hard: 0.2, drop: null, name: '사과나무 잎' });

// ───── 0.3: 건축·장식 ─────
def(B.GLASS, { tiles: [T.GLASS, T.GLASS, T.GLASS], opaque: false, hard: 0.4, drop: 'glass', name: '유리' });
// 문: 두 칸 높이. 닫히면 막히고, 열리면 지나갈 수 있다 (탭해서 여닫기)
def(B.DOOR, { shape: 'door', opaque: false, tiles: [T.DOOR_LOW, T.DOOR_TOP], hard: 0.8, drop: 'door', name: '문' });
def(B.DOOR_OPEN, { shape: 'door', solid: false, opaque: false, tiles: [T.DOOR_LOW, T.DOOR_TOP], hard: 0.8, drop: 'door', name: '열린 문', open: true });
def(B.SLAB_STONE, { shape: 'slab', height: 0.5, opaque: false, tiles: [T.STONE, T.STONE, T.STONE], hard: 1.2, drop: 'slab_stone', name: '돌 반 블록' });
def(B.SLAB_PLANKS, { shape: 'slab', height: 0.5, opaque: false, tiles: [T.PLANKS, T.PLANKS, T.PLANKS], hard: 0.7, drop: 'slab_planks', name: '판자 반 블록' });
def(B.LANTERN, { shape: 'model', solid: false, opaque: false, glow: true, hard: 0.2, drop: 'lantern', name: '랜턴',
  boxes: [[5, 0, 5, 11, 8, 11, T.LANTERN], [6, 8, 6, 10, 9, 10, T.METAL], [7, 9, 7, 9, 11, 9, T.METAL]] });
def(B.POT, { shape: 'model', solid: false, opaque: false, hard: 0.2, drop: 'pot', name: '화분', plant: T.FLOWER,
  boxes: [[5, 0, 5, 11, 6, 11, T.POT]] });
const WOOL_NAME = { W: '흰', K: '검은', B: '갈색', P: '분홍', ...Object.fromEntries(MUTANTS.map((m) => [m.k, m.n])) };
for (const c of Object.keys(WOOL_NAME)) {
  def(B['WOOL_' + c], { tiles: [T['WOOL_' + c], T['WOOL_' + c], T['WOOL_' + c]], hard: 0.4, drop: 'woolblock_' + c.toLowerCase(), name: WOOL_NAME[c] + ' 양털 블록' });
}
// 0.13에서 없앤 색의 양털 블록: 예전 세계에 놓인 것은 같은 희귀도의 남은 색으로 보이고 그 색으로 캐진다
for (const [c, to] of Object.entries(OLD_MUTANT)) {
  def(B['WOOL_' + c], { tiles: [T['WOOL_' + to], T['WOOL_' + to], T['WOOL_' + to]], hard: 0.4, drop: 'woolblock_' + to.toLowerCase(), name: WOOL_NAME[to] + ' 양털 블록' });
}

// ───── 0.3: 시설 ─────
// 스프링클러: 둘레 5×5 밭을 늘 젖게 한다
def(B.SPRINKLER, { shape: 'model', solid: false, opaque: false, hard: 0.5, drop: 'sprinkler', name: '스프링클러',
  boxes: [[3, 0, 3, 13, 2, 13, T.METAL], [7, 2, 7, 9, 10, 9, T.METAL], [5, 10, 5, 11, 12, 11, T.METAL]] });
// 자동 급식기: 안에 넣은 먹이를 근처 여물통에 채워 준다 (상자처럼 연다)
def(B.FEEDER, { tiles: [T.FEEDER_TOP, T.FEEDER_SIDE, T.PLANKS], hard: 0.9, drop: 'feeder', name: '자동 급식기', store: true });
// 육아방: 근처 새끼가 두 배 빨리 자란다
def(B.NURSERY, { tiles: [T.NURSERY_TOP, T.NURSERY_SIDE, T.PLANKS], hard: 0.9, drop: 'nursery', name: '육아방' });
// 생산물 수거함: 근처 바닥에 떨어진 생산물을 모아 둔다 (상자처럼 연다)
def(B.COLLECTOR, { tiles: [T.COLLECTOR_TOP, T.COLLECTOR_SIDE, T.PLANKS], hard: 0.9, drop: 'collector', name: '생산물 수거함', store: true });
// 0.6 자동 수확기: 둘레의 다 자란 작물을 거두고 다시 심어, 거둔 것을 안에 모은다 (상자처럼 연다)
def(B.HARVESTER, { tiles: [T.HARVESTER_TOP, T.HARVESTER_SIDE, T.PLANKS], hard: 0.9, drop: 'harvester', name: '자동 수확기', store: true });

// ───── 0.7: 장식 (decor: decor.js의 모양 이름) ─────
def(B.SCARECROW, { shape: 'model', solid: false, opaque: false, hard: 0.5, drop: 'scarecrow', name: '허수아비', decor: 'scarecrow',
  boxes: [[7, 0, 7, 9, 16, 9, T.LOG_SIDE]] });
def(B.ARCH, { shape: 'model', solid: false, opaque: false, hard: 0.6, drop: 'arch', name: '꽃 아치', decor: 'arch', boxes: [] });
def(B.FOUNTAIN, { shape: 'model', solid: true, opaque: false, height: 6 / 16, hard: 1.2, drop: 'fountain', name: '분수', decor: 'fountain',
  boxes: [[0, 0, 0, 16, 6, 2, T.STONE], [0, 0, 14, 16, 6, 16, T.STONE], [0, 0, 2, 2, 6, 14, T.STONE], [14, 0, 2, 16, 6, 14, T.STONE], [2, 0, 2, 14, 2, 14, T.STONE]] });
def(B.WINDMILL, { shape: 'model', solid: true, opaque: false, hard: 1.2, drop: 'windmill', name: '풍차', decor: 'windmill',
  boxes: [[2, 0, 2, 14, 16, 14, T.BRICK]] });
def(B.STATUE_GOLD, { shape: 'model', solid: true, opaque: false, hard: 1.2, drop: 'statue_gold', name: '황금 동상', decor: 'gold',
  boxes: [[1, 0, 1, 15, 7, 15, T.STONE], [0, 7, 0, 16, 8, 16, T.METAL]] });
def(B.STATUE_RAINBOW, { shape: 'model', solid: true, opaque: false, hard: 1.2, drop: 'statue_rainbow', name: '무지개 동상', decor: 'rainbow',
  boxes: [[1, 0, 1, 15, 7, 15, T.STONE], [0, 7, 0, 16, 8, 16, T.METAL]] });
def(B.CRYSTAL, { shape: 'model', solid: true, opaque: false, height: 6 / 16, hard: 1.2, drop: 'crystal', name: '은하수 수정탑', decor: 'crystal',
  boxes: [[2, 0, 2, 14, 4, 14, T.STONE], [4, 4, 4, 12, 6, 12, T.METAL]] });
// 0.18 보상 장식
def(B.EVENT_TROPHY, { shape: 'model', solid: true, opaque: false, hard: 1.2, drop: 'event_trophy', name: '기념 트로피', decor: 'evtrophy',
  boxes: [[3, 0, 3, 13, 5, 13, T.PLANKS]] });
// 0.23: 행사마다 다른 모양의 기념 트로피 (아이템 trophy_행사, 모양 evtrophy_행사)
export const EV_TROPHY = ['newyear', 'valentine', 'sakura', 'children', 'summerfest', 'chuseok', 'halloween', 'christmas'];
EV_TROPHY.forEach((ev, i) => {
  B['TROPHY_' + ev.toUpperCase()] = 72 + i;
  const e = EVENTS.find((x) => x.id === ev);
  def(72 + i, { shape: 'model', solid: true, opaque: false, hard: 1.2, drop: 'trophy_' + ev, name: `${e ? e.n : ev} 트로피`, decor: 'evtrophy_' + ev,
    boxes: [[3, 0, 3, 13, 5, 13, T.PLANKS]] });
});
def(B.HONOR, { shape: 'model', solid: true, opaque: false, hard: 1.2, drop: 'honor_monument', name: '명예의 기념비', decor: 'honor',
  boxes: [[1, 0, 1, 15, 6, 15, T.STONE]] });
def(B.HALL_OF_FAME, { shape: 'model', solid: true, opaque: false, hard: 1.2, drop: 'hall_of_fame', name: '명예의 전당', decor: 'hall',
  boxes: [[0, 0, 0, 16, 3, 16, T.STONE]] });
def(B.DEX_TROPHY, { shape: 'model', solid: true, opaque: false, hard: 1.2, drop: 'dex_trophy', name: '도감 황금 트로피', decor: 'trophy',
  boxes: [[1, 0, 1, 15, 7, 15, T.STONE], [0, 7, 0, 16, 8, 16, T.METAL]] });
def(B.FISH_FOUNTAIN, { shape: 'model', solid: true, opaque: false, height: 6 / 16, hard: 1.2, drop: 'fish_fountain', name: '황금 잉어 분수', decor: 'carp',
  boxes: [[0, 0, 0, 16, 6, 2, T.STONE], [0, 0, 14, 16, 6, 16, T.STONE], [0, 0, 2, 2, 6, 14, T.STONE], [14, 0, 2, 16, 6, 14, T.STONE], [2, 0, 2, 14, 2, 14, T.STONE]] });
def(B.STAR_STAGE, { shape: 'model', solid: true, opaque: false, height: 4 / 16, hard: 1.2, drop: 'star_stage', name: '별빛 무대', decor: 'stage',
  boxes: [[0, 0, 0, 16, 4, 16, T.PLANKS]] });
// 0.20: 경매장 섬 — 경매대(탭하면 경매 창), 구름 문(탭하면 집으로)
def(B.AUCTION_DESK, { shape: 'model', solid: true, opaque: false, hard: 9999, name: '경매대', decor: 'podium',
  boxes: [[1, 0, 1, 15, 12, 15, T.PLANKS]] });
def(B.CLOUD_GATE, { shape: 'model', solid: false, opaque: false, hard: 9999, name: '구름 문', decor: 'gate', boxes: [] });
// 0.20: 계절 장식 (그 계절에만 상점에서 판다)
const TRUNK = [[6, 0, 6, 10, 16, 10, T.LOG_SIDE]];
def(B.CHERRY_TREE, { shape: 'model', solid: true, opaque: false, hard: 1, drop: 'cherry_tree', name: '벚꽃나무', decor: 'cherry', boxes: TRUNK });
def(B.PARASOL, { shape: 'model', solid: false, opaque: false, hard: 0.5, drop: 'parasol', name: '비치 파라솔', decor: 'parasol', boxes: [] });
def(B.PUMPKIN_LANTERN, { shape: 'model', solid: true, opaque: false, height: 12 / 16, hard: 0.5, drop: 'pumpkin_lantern', name: '호박 등불', decor: 'jack', boxes: [] });
def(B.MAPLE_TREE, { shape: 'model', solid: true, opaque: false, hard: 1, drop: 'maple_tree', name: '단풍나무', decor: 'maple', boxes: TRUNK });
def(B.SNOWMAN, { shape: 'model', solid: true, opaque: false, hard: 0.5, drop: 'snowman', name: '눈사람', decor: 'snowman', boxes: [] });
def(B.XMAS_TREE, { shape: 'model', solid: true, opaque: false, hard: 1, drop: 'xmas_tree', name: '크리스마스 트리', decor: 'xmas', boxes: [[6, 0, 6, 10, 4, 10, T.LOG_SIDE]] });
// 조리대: 탭하면 요리 창 (낚시·요리)
def(B.KITCHEN, { tiles: [T.KITCHEN_TOP, T.KITCHEN_SIDE, T.PLANKS], hard: 0.9, drop: 'kitchen', name: '조리대' });

// ───── 0.3: 마을 건물 (기부로 짓는다. 캘 수 없다) ─────
// 0.22: 경매장은 걸어서 지나가는 문 (지나가면 경매장 섬으로)
def(B.AUCTION, { shape: 'model', solid: false, opaque: false, hard: 1.5, drop: 'auction_hall', name: '경매장 문', decor: 'aucgate', boxes: [] });
// 0.26: 마을 가게 (탭하면 가게 창). 전시장은 걸어서 지나가는 문
def(B.FLORIST, { shape: 'model', solid: true, opaque: false, hard: 1.5, drop: 'florist_shop', name: '꽃집', decor: 'florist', boxes: [[0, 0, 0, 16, 10, 16, T.PLANKS]] });
def(B.CAFE, { shape: 'model', solid: true, opaque: false, hard: 1.5, drop: 'cafe_shop', name: '카페', decor: 'cafe', boxes: [[0, 0, 0, 16, 10, 16, T.PLANKS]] });
def(B.TAILOR, { shape: 'model', solid: true, opaque: false, hard: 1.5, drop: 'tailor_shop', name: '옷 가게', decor: 'tailor', boxes: [[0, 0, 0, 16, 10, 16, T.PLANKS]] });
def(B.EXPO, { shape: 'model', solid: false, opaque: false, hard: 1.5, drop: 'expo_hall', name: '동물 전시장 문', decor: 'expogate', boxes: [] });
def(B.LIGHTHOUSE, { shape: 'model', solid: true, opaque: false, hard: 1.5, drop: 'lighthouse', name: '등대', decor: 'lighthouse', boxes: [[0, 0, 0, 16, 5, 16, T.STONE]] });
def(B.PLAZA, { shape: 'model', solid: false, opaque: false, hard: 1.5, drop: 'plaza', name: '축제 광장', decor: 'plaza', boxes: [] });
def(B.EXPO_DESK, { shape: 'model', solid: true, opaque: false, hard: 9999, name: '전시장 안내대', decor: 'curator', boxes: [[1, 0, 1, 15, 12, 15, T.PLANKS]] });
def(B.TULIP_BED, { shape: 'model', solid: true, opaque: false, height: 6 / 16, hard: 0.5, drop: 'tulip_bed', name: '튤립 화단', decor: 'tulips', boxes: [] });
def(B.FLOWER_CART, { shape: 'model', solid: true, opaque: false, hard: 0.8, drop: 'flower_cart', name: '꽃수레', decor: 'flowercart', boxes: [] });
def(B.SUNFLOWER, { shape: 'model', solid: false, opaque: false, hard: 0.3, drop: 'sunflower', name: '해바라기', decor: 'sunflower', boxes: [] });
def(B.EXPO_STATUE, { shape: 'model', solid: true, opaque: false, hard: 1.2, drop: 'expo_statue', name: '전시장 별 조각상', decor: 'expostatue', boxes: [] });
def(B.EXPO_ARCH, { shape: 'model', solid: false, opaque: false, hard: 1.2, drop: 'expo_arch', name: '전시장 황금 아치', decor: 'exparch', boxes: [] });
def(B.STATION, { tiles: [T.STATION_TOP, T.STATION_SIDE, T.STONE], hard: 9999, name: '구름 정류장' });
def(B.MILL, { tiles: [T.MILL_TOP, T.MILL_SIDE, T.PLANKS], hard: 1.5, drop: 'mill_house', name: '방앗간' });
def(B.CHEST, Object.assign(BLOCKS[B.CHEST], { store: true }));

export const isSolid = (id) => BLOCKS[id].solid;
// 물건을 넣어 두는 블록 (상자·급식기·수거함)
export const isStore = (id) => !!BLOCKS[id].store;
export const isDoor = (id) => id === B.DOOR || id === B.DOOR_OPEN;
export const isOpaque = (id) => BLOCKS[id].opaque;
// 위에 놓을 수 있는 땅 (작물·풀은 비켜 감)
// 0.22: 겨울에는 물이 얼어 위를 걸어 다닌다 (계절이 바뀔 때 부른다). 바뀌었으면 true
export function setIce(on) {
  const b = BLOCKS[B.WATER];
  if (b.solid === !!on) return false;
  b.solid = !!on; b.name = on ? '얼음' : '물';
  return true;
}
export const isReplaceable = (id) => id === B.AIR || id === B.TALLGRASS || id === B.FLOWER || id === B.WATER;
