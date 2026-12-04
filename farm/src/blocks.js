// 블록 정의. id는 저장 파일에 들어가므로 순서를 바꾸지 말 것.
export const B = {
  AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, SAND: 4, LOG: 5, LEAVES: 6, PLANKS: 7,
  FARM: 8, FARM_WET: 9, FENCE: 10, SHIPBOX: 11, CROP: 12, FLOWER: 13, TALLGRASS: 14, BRICK: 15,
};

// 아틀라스 타일 번호 (atlas.js와 짝)
export const T = {
  GRASS_TOP: 0, GRASS_SIDE: 1, DIRT: 2, STONE: 3, SAND: 4, LOG_SIDE: 5, LOG_TOP: 6, LEAVES: 7, PLANKS: 8,
  FARM: 9, FARM_WET: 10, FENCE: 11, BOX_SIDE: 12, BOX_TOP: 13, FLOWER: 14, TALLGRASS: 15,
  WHEAT: 16, CARROT: 20, CLOVER: 24, BRICK: 28,
};

// shape: cube | cross | fence | none
// solid: 몸이 막히는가   opaque: 옆 면을 가리는가
// hard: 맨손으로 캐는 시간(초)   drop: 캤을 때 얻는 아이템
export const BLOCKS = [];
function def(id, o) {
  BLOCKS[id] = Object.assign({ id, shape: 'cube', solid: true, opaque: true, hard: 0.6, drop: null, name: '' }, o);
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
def(B.SHIPBOX, { tiles: [T.BOX_TOP, T.BOX_SIDE, T.BOX_SIDE], hard: 9999, drop: null, name: '출하 상자' });
def(B.CROP, { shape: 'cross', solid: false, opaque: false, hard: 0, name: '작물' });
def(B.FLOWER, { shape: 'cross', solid: false, opaque: false, tiles: [T.FLOWER], hard: 0, name: '클로버 꽃' });
def(B.TALLGRASS, { shape: 'cross', solid: false, opaque: false, tiles: [T.TALLGRASS], hard: 0, name: '풀숲' });
def(B.BRICK, { tiles: [T.BRICK, T.BRICK, T.BRICK], hard: 1.6, drop: 'stone_brick', name: '돌벽돌' });

export const isSolid = (id) => BLOCKS[id].solid;
export const isOpaque = (id) => BLOCKS[id].opaque;
// 위에 놓을 수 있는 땅 (작물·풀은 비켜 감)
export const isReplaceable = (id) => id === B.AIR || id === B.TALLGRASS || id === B.FLOWER;
