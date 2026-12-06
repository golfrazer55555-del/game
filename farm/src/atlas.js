// 픽셀 텍스처를 코드로 그린다 (이미지 파일 없음)
import { T } from './blocks.js';
import { rng, clamp } from './util.js';

const S = 16;

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

class Px {
  constructor(img, ox, oy, r) { this.img = img; this.ox = ox; this.oy = oy; this.r = r; }
  set(x, y, c, a = 255) {
    if (x < 0 || y < 0 || x >= S || y >= S) return;
    const i = ((this.oy + y) * this.img.width + this.ox + x) * 4;
    this.img.data[i] = clamp(c[0], 0, 255); this.img.data[i + 1] = clamp(c[1], 0, 255);
    this.img.data[i + 2] = clamp(c[2], 0, 255); this.img.data[i + 3] = a;
  }
  jit(c, j) { const d = (this.r() - 0.5) * 2 * j; return [c[0] + d, c[1] + d, c[2] + d]; }
  fill(c, j = 10) { for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) this.set(x, y, this.jit(c, j)); }
  speck(c, p, j = 8) { for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (this.r() < p) this.set(x, y, this.jit(c, j)); }
  line(x0, y0, x1, y1, c, j = 0) {
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, this.jit(c, j));
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
  rect(x0, y0, x1, y1, c, j = 0) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, this.jit(c, j)); }
  ellipse(cx, cy, rx, ry, c, j = 0) {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1) this.set(x, y, this.jit(c, j));
    }
  }
}

const GRASS = [96, 164, 64], DIRT = [134, 96, 66], STONE = [126, 128, 134], WOOD = [178, 138, 84];

const TILES = {
  [T.GRASS_TOP]: (p) => { p.fill(GRASS, 10); p.speck([70, 135, 50], 0.12, 6); p.speck([130, 190, 80], 0.06, 6); },
  [T.GRASS_SIDE]: (p) => {
    p.fill(DIRT, 10); p.speck([105, 74, 50], 0.15, 6);
    for (let x = 0; x < S; x++) { const h = 3 + ((p.r() * 3) | 0); for (let y = 0; y < h; y++) p.set(x, y, p.jit(GRASS, 10)); }
  },
  [T.DIRT]: (p) => { p.fill(DIRT, 10); p.speck([105, 74, 50], 0.18, 6); p.speck([160, 120, 86], 0.06, 6); },
  [T.STONE]: (p) => {
    p.fill(STONE, 8);
    for (let k = 0; k < 6; k++) { const x = (p.r() * S) | 0, y = (p.r() * S) | 0; p.line(x, y, x + ((p.r() * 4) | 0) - 2, y + ((p.r() * 3) | 0), [96, 98, 104], 4); }
    p.speck([150, 152, 158], 0.05, 4);
  },
  [T.SAND]: (p) => { p.fill([220, 204, 150], 8); p.speck([196, 178, 124], 0.12, 5); },
  [T.LOG_SIDE]: (p) => {
    for (let x = 0; x < S; x++) { const c = x % 4 === 0 ? [74, 54, 34] : [104, 78, 48]; for (let y = 0; y < S; y++) p.set(x, y, p.jit(c, 7)); }
    p.speck([60, 44, 28], 0.05, 4);
  },
  [T.LOG_TOP]: (p) => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const d = Math.hypot(x - 7.5, y - 7.5);
      const c = d > 6.5 ? [96, 72, 44] : (Math.floor(d) % 2 ? [182, 146, 92] : [160, 124, 76]);
      p.set(x, y, p.jit(c, 6));
    }
  },
  [T.LEAVES]: (p) => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      if (p.r() < 0.1) p.set(x, y, [0, 0, 0], 0);
      else p.set(x, y, p.jit(p.r() < 0.3 ? [46, 110, 40] : [66, 140, 52], 10));
    }
  },
  [T.PLANKS]: (p) => {
    p.fill(WOOD, 8);
    for (let y = 0; y < S; y += 4) { for (let x = 0; x < S; x++) p.set(x, y + 3, p.jit([120, 88, 50], 4)); const sx = ((y / 4) % 2) ? 5 : 12; p.line(sx, y, sx, y + 2, [128, 94, 54]); }
  },
  [T.FARM]: (p) => { p.fill([112, 78, 52], 6); for (let y = 1; y < S; y += 4) for (let x = 0; x < S; x++) { p.set(x, y, p.jit([84, 58, 38], 5)); p.set(x, y + 1, p.jit([92, 64, 42], 5)); } },
  [T.FARM_WET]: (p) => { p.fill([72, 50, 34], 5); for (let y = 1; y < S; y += 4) for (let x = 0; x < S; x++) { p.set(x, y, p.jit([50, 34, 24], 4)); p.set(x, y + 1, p.jit([58, 40, 28], 4)); } },
  [T.FENCE]: (p) => { p.fill([194, 154, 98], 8); p.speck([160, 122, 72], 0.1, 5); },
  [T.BOX_SIDE]: (p) => {
    p.fill([170, 120, 70], 8);
    p.rect(0, 0, 15, 1, [96, 64, 36]); p.rect(0, 14, 15, 15, [96, 64, 36]); p.rect(0, 0, 1, 15, [96, 64, 36]); p.rect(14, 0, 15, 15, [96, 64, 36]);
    p.line(2, 2, 13, 13, [120, 82, 46]); p.line(13, 2, 2, 13, [120, 82, 46]);
  },
  [T.BOX_TOP]: (p) => {
    p.fill([186, 136, 80], 8);
    p.rect(0, 0, 15, 1, [96, 64, 36]); p.rect(0, 14, 15, 15, [96, 64, 36]); p.rect(0, 0, 1, 15, [96, 64, 36]); p.rect(14, 0, 15, 15, [96, 64, 36]);
    p.rect(6, 6, 9, 9, [242, 183, 5]);
  },
  [T.FLOWER]: (p) => { clear(p); clover(p, 3, true); },
  [T.TALLGRASS]: (p) => {
    clear(p);
    for (let k = 0; k < 7; k++) { const x = 2 + ((p.r() * 12) | 0), h = 5 + ((p.r() * 9) | 0); p.line(x, 15, x + ((p.r() * 3) | 0) - 1, 15 - h, p.r() < 0.5 ? [80, 150, 56] : [104, 172, 70], 8); }
  },
  [T.BRICK]: (p) => {
    p.fill([140, 142, 148], 6);
    for (let y = 0; y < S; y += 4) { for (let x = 0; x < S; x++) p.set(x, y + 3, [92, 94, 100]); const o = (y / 4) % 2 ? 0 : 4; for (let x = o; x < S; x += 8) p.line(x, y, x, y + 2, [92, 94, 100]); }
  },
};
TILES[T.TROUGH] = (p) => {
  p.fill([150, 108, 64], 7);
  for (let y = 0; y < S; y += 5) for (let x = 0; x < S; x++) p.set(x, y, p.jit([110, 78, 44], 4));
  p.rect(0, 0, 0, 15, [96, 66, 38]); p.rect(15, 0, 15, 15, [96, 66, 38]);
};
TILES[T.HAY] = (p) => {
  p.fill([214, 182, 84], 10);
  for (let k = 0; k < 22; k++) { const x = (p.r() * 14) | 0, y = (p.r() * 15) | 0; p.line(x, y, x + 2, y + ((p.r() * 3) | 0) - 1, p.r() < 0.5 ? [180, 146, 60] : [236, 208, 112], 6); }
};
TILES[T.CARROT_PILE] = (p) => {
  p.fill([120, 86, 50], 6);
  for (let k = 0; k < 9; k++) { const x = 1 + ((p.r() * 12) | 0), y = 1 + ((p.r() * 12) | 0); p.rect(x, y, x + 2, y + 1, [236, 128, 40], 10); p.set(x, y - 1, [80, 160, 60]); }
};
TILES[T.CLOVER_PILE] = (p) => {
  p.fill([76, 140, 56], 10);
  for (let k = 0; k < 10; k++) { const x = (p.r() * 15) | 0, y = (p.r() * 15) | 0; p.set(x, y, [110, 190, 84]); p.set(x + 1, y, [110, 190, 84]); }
  for (let k = 0; k < 4; k++) { const x = 1 + ((p.r() * 13) | 0), y = 1 + ((p.r() * 13) | 0); p.set(x, y, [244, 226, 240]); }
};
TILES[T.BED_TOP] = (p) => {
  p.fill([200, 58, 58], 8);                     // 이불
  for (let y = 0; y < S; y += 4) for (let x = 0; x < S; x++) if ((x + y) % 8 < 2) p.set(x, y, [230, 96, 90]);
  p.rect(1, 0, 14, 4, [244, 242, 236], 4);      // 베개
  p.rect(0, 5, 15, 5, [160, 40, 44]);
  p.rect(0, 0, 0, 15, [150, 110, 64]); p.rect(15, 0, 15, 15, [150, 110, 64]);
};
TILES[T.BED_SIDE] = (p) => {
  clear(p);
  p.rect(0, 7, 15, 11, [200, 58, 58], 8);        // 이불 옆 (아래 9줄만 보인다)
  p.rect(0, 12, 15, 15, [150, 110, 64], 6);      // 나무 틀
  p.rect(0, 12, 15, 12, [110, 78, 44]);
};
TILES[T.LEAVES_APPLE] = (p) => {
  TILES[T.LEAVES](p);
  for (const [x, y] of [[3, 3], [10, 2], [6, 9], [12, 11], [2, 12]]) { p.rect(x, y, x + 1, y + 1, [220, 50, 44]); p.set(x, y, [255, 130, 120]); }
};
TILES[T.WATER] = (p) => {
  p.fill([58, 120, 200], 6);
  for (let k = 0; k < 7; k++) { const x = (p.r() * 12) | 0, y = (p.r() * 15) | 0; p.line(x, y, x + 3, y, [110, 170, 236], 6); }
};
const CHEST_EDGE = [92, 62, 34];
TILES[T.CHEST_TOP] = (p) => {
  p.fill([160, 112, 60], 7);
  for (let y = 0; y < S; y += 5) for (let x = 0; x < S; x++) p.set(x, y + 4, p.jit([132, 90, 48], 4));
  p.rect(0, 0, 15, 0, CHEST_EDGE); p.rect(0, 15, 15, 15, CHEST_EDGE); p.rect(0, 0, 0, 15, CHEST_EDGE); p.rect(15, 0, 15, 15, CHEST_EDGE);
};
TILES[T.CHEST_SIDE] = (p) => {
  p.fill([160, 112, 60], 7);
  for (let y = 0; y < S; y += 5) for (let x = 0; x < S; x++) p.set(x, y + 4, p.jit([132, 90, 48], 4));
  p.rect(0, 0, 15, 0, CHEST_EDGE); p.rect(0, 15, 15, 15, CHEST_EDGE); p.rect(0, 0, 0, 15, CHEST_EDGE); p.rect(15, 0, 15, 15, CHEST_EDGE);
  p.rect(0, 5, 15, 5, CHEST_EDGE);
  p.rect(6, 4, 9, 8, [200, 200, 206]); p.rect(7, 6, 8, 7, [70, 70, 76]);
};
TILES[T.BOARD] = (p) => {
  TILES[T.PLANKS](p);
  p.rect(0, 0, 15, 0, [96, 66, 38]); p.rect(0, 15, 15, 15, [96, 66, 38]); p.rect(0, 0, 0, 15, [96, 66, 38]); p.rect(15, 0, 15, 15, [96, 66, 38]);
  for (const [x, y, w, h] of [[2, 2, 5, 5], [9, 3, 5, 4], [3, 9, 4, 5], [9, 9, 5, 5]]) {
    p.rect(x, y, x + w - 1, y + h - 1, [244, 238, 220], 4);
    for (let k = 1; k < h - 1; k += 2) p.line(x + 1, y + k, x + w - 2, y + k, [150, 140, 126]);
    p.set(x + (w >> 1), y, [210, 60, 60]);
  }
};
TILES[T.APPLE_PILE] = (p) => {
  p.fill([120, 86, 50], 6);
  for (let k = 0; k < 7; k++) { const x = 1 + ((p.r() * 12) | 0), y = 1 + ((p.r() * 12) | 0); p.rect(x, y, x + 2, y + 2, [214, 52, 46], 10); p.set(x + 1, y - 1, [90, 60, 30]); p.set(x, y, [250, 140, 130]); }
};
TILES[T.BREAD_PILE] = (p) => {
  p.fill([120, 86, 50], 6);
  for (let k = 0; k < 5; k++) { const x = 1 + ((p.r() * 10) | 0), y = 1 + ((p.r() * 12) | 0); p.rect(x, y, x + 4, y + 2, [206, 150, 76], 8); p.line(x + 1, y, x + 3, y, [236, 190, 110]); }
};
for (let s = 0; s < 4; s++) {
  TILES[T.WHEAT + s] = (p) => wheat(p, s);
  TILES[T.CARROT + s] = (p) => carrot(p, s);
  TILES[T.CLOVER + s] = (p) => { clear(p); clover(p, s, s === 3); };
}

function clear(p) { for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) p.set(x, y, [0, 0, 0], 0); }

function wheat(p, s) {
  clear(p);
  const h = [3, 7, 11, 14][s];
  const stem = s === 3 ? [196, 166, 70] : [92, 160, 58];
  for (let x = 1; x < S; x += 3) {
    const hh = h - ((p.r() * 3) | 0);
    p.line(x, 15, x, 15 - hh, stem, 10);
    if (s >= 2) p.set(x + 1, 15 - hh + 3, p.jit(stem, 10));
    if (s === 3) { p.rect(x, 15 - hh, x + 1, 15 - hh + 3, [226, 190, 80], 14); }
  }
}

function carrot(p, s) {
  clear(p);
  const h = [3, 6, 9, 11][s];
  for (let x = 2; x < S - 1; x += 4) {
    for (let k = -1; k <= 1; k++) p.line(x + 1, 15, x + 1 + k * 2, 15 - h + Math.abs(k) * 2, [70, 150, 60], 12);
    if (s === 3) { p.rect(x, 14, x + 2, 15, [236, 128, 40], 10); }
  }
}

function clover(p, s, flower) {
  const n = [3, 5, 7, 9][s];
  for (let k = 0; k < n; k++) {
    const x = 2 + ((p.r() * 12) | 0), top = 15 - (2 + ((p.r() * (3 + s * 3)) | 0));
    p.line(x, 15, x, top, [70, 140, 50], 6);
    p.set(x - 1, top, p.jit([90, 176, 70], 10)); p.set(x + 1, top, p.jit([90, 176, 70], 10)); p.set(x, top - 1, p.jit([90, 176, 70], 10));
    if (flower && k % 2 === 0) { p.rect(x - 1, top - 3, x + 1, top - 2, [244, 226, 240], 10); p.set(x, top - 3, [236, 150, 200]); }
  }
}

let atlasCanvas = null;
export function makeAtlas() {
  if (atlasCanvas) return atlasCanvas;
  const c = canvas(256, 256);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(256, 256);
  for (const k in TILES) {
    const t = +k;
    TILES[k](new Px(img, (t % 16) * S, ((t / 16) | 0) * S, rng(1000 + t)));
  }
  ctx.putImageData(img, 0, 0);
  atlasCanvas = c;
  return c;
}

// ───── 아이템 아이콘 ─────
const icons = new Map();
const ICON_TILES = {
  dirt: [T.DIRT, T.DIRT], stone: [T.STONE, T.STONE], sand: [T.SAND, T.SAND], log: [T.LOG_TOP, T.LOG_SIDE],
  planks: [T.PLANKS, T.PLANKS], stone_brick: [T.BRICK, T.BRICK], chest: [T.CHEST_TOP, T.CHEST_SIDE],
};
const WOOLC = { wool_w: [238, 235, 226], wool_k: [58, 56, 62], wool_b: [138, 90, 54], wool_p: [243, 169, 196], wool_g: [240, 192, 42] };
// 생산물 그림 (색을 받아 그린다) + 희귀 색
const GOLD = [240, 192, 44], NAVY = [44, 50, 116];
const PRODUCT_DRAW = {
  egg: [(p, c) => { p.ellipse(8, 9, 4.5, 5.5, c); p.set(6, 6, [255, 255, 250]); }, [246, 236, 214]],
  duck_egg: [(p, c) => { p.ellipse(8, 9, 4, 5.2, c); p.set(6, 6, [255, 255, 250]); p.set(9, 11, [170, 200, 190]); }, [204, 232, 222]],
  truffle: [(p, c) => {
    for (const [x, y, r] of [[7, 9, 4], [10, 8, 3], [6, 6, 2.6], [9, 11, 3]]) p.ellipse(x, y, r, r, c, 8);
    p.speck([Math.min(255, c[0] + 50), Math.min(255, c[1] + 40), Math.min(255, c[2] + 30)], 0.08, 4);
  }, [92, 64, 46]],
  clover4: [(p, c) => {
    p.line(8, 15, 8, 9, [70, 140, 50]);
    for (const [x, y] of [[5.5, 5.5], [10.5, 5.5], [5.5, 10], [10.5, 10]]) p.ellipse(x, y, 2.6, 2.6, c);
    p.set(8, 8, [60, 120, 40]);
  }, [96, 186, 76]],
  milk: [(p, c) => bucket(p, c), [250, 250, 246]],
};
const VARIANT_COLOR = { gold: GOLD, rainbow: [255, 255, 255], star: NAVY };

const ICON_DRAW = {
  hoe: (p) => { p.line(3, 13, 11, 5, [140, 100, 56]); p.line(4, 13, 12, 5, [112, 80, 44]); p.rect(9, 2, 13, 3, [170, 174, 180]); p.rect(12, 4, 13, 5, [140, 144, 150]); },
  can: (p) => { p.rect(3, 7, 10, 13, [80, 140, 200]); p.rect(3, 7, 10, 7, [120, 180, 230]); p.line(10, 9, 14, 5, [80, 140, 200]); p.line(10, 10, 14, 6, [60, 110, 170]); p.line(4, 6, 6, 3, [60, 110, 170]); p.line(6, 3, 9, 6, [60, 110, 170]); },
  shears: (p) => { p.line(4, 2, 9, 9, [190, 194, 200]); p.line(10, 2, 5, 9, [160, 164, 170]); p.ellipse(4.5, 12, 2.5, 2.5, [210, 60, 60]); p.ellipse(10.5, 12, 2.5, 2.5, [210, 60, 60]); p.ellipse(4.5, 12, 1, 1, [90, 24, 24]); p.ellipse(10.5, 12, 1, 1, [90, 24, 24]); },
  bucket: (p) => bucket(p, null),
  wheat: (p) => { for (let k = 0; k < 4; k++) { p.line(5 + k * 2, 14, 7 + k, 3, [196, 166, 70]); p.rect(6 + k, 2, 7 + k, 5, [230, 196, 86]); } p.rect(5, 10, 11, 10, [150, 110, 50]); },
  carrot: (p) => { for (let k = 0; k < 5; k++) p.line(8, 6 - k, 4 + k * 2, 13 - k * 2, [236, 128, 40]); p.ellipse(7.5, 9, 2.5, 5, [236, 128, 40]); p.line(7, 4, 5, 1, [70, 150, 60]); p.line(8, 4, 8, 0, [80, 170, 70]); p.line(9, 4, 11, 1, [70, 150, 60]); },
  clover: (p) => { p.line(8, 15, 8, 8, [70, 140, 50]); p.ellipse(5.5, 6, 2.5, 2.5, [90, 176, 70]); p.ellipse(10.5, 6, 2.5, 2.5, [90, 176, 70]); p.ellipse(8, 3, 2.5, 2.5, [100, 190, 80]); },
  seed_wheat: (p) => seeds(p, [214, 180, 90]),
  nametag: (p) => { p.line(2, 2, 5, 5, [90, 90, 96]); p.rect(5, 5, 13, 11, [232, 214, 170]); p.rect(5, 5, 13, 5, [250, 238, 206]); p.rect(4, 6, 4, 10, [232, 214, 170]); p.set(6, 7, [90, 70, 50]); p.line(8, 8, 12, 8, [120, 96, 70]); p.line(8, 10, 11, 10, [120, 96, 70]); },
  trough: (p) => { p.rect(1, 7, 14, 13, [150, 108, 64]); p.rect(2, 7, 13, 9, [214, 182, 84]); p.rect(1, 6, 14, 6, [110, 78, 44]); p.rect(1, 13, 14, 13, [96, 66, 38]); p.rect(2, 14, 3, 15, [96, 66, 38]); p.rect(12, 14, 13, 15, [96, 66, 38]); },
  bed: (p) => { p.rect(1, 6, 14, 11, [200, 58, 58]); p.rect(1, 6, 5, 9, [244, 242, 236]); p.rect(1, 12, 14, 13, [150, 110, 64]); p.rect(1, 14, 2, 15, [110, 78, 44]); p.rect(13, 14, 14, 15, [110, 78, 44]); p.rect(6, 6, 14, 6, [230, 96, 90]); },
  seed_clover: (p) => seeds(p, [110, 180, 80]),
  apple: (p) => { p.ellipse(8, 9.5, 5, 4.8, [214, 52, 46]); p.ellipse(6, 8, 1.4, 1.6, [250, 140, 130]); p.line(8, 5, 9, 2, [100, 70, 36]); p.rect(10, 2, 12, 3, [90, 170, 70]); },
  bread: (p) => { p.ellipse(8, 9, 6.5, 4, [206, 150, 76]); p.ellipse(8, 8, 5.5, 2.8, [226, 176, 98]); for (const x of [5, 8, 11]) p.line(x - 1, 9, x + 1, 7, [170, 116, 52]); },
  wool_x: (p) => { wool(p, NAVY); p.__stars = true; },
  wool_r: (p) => { const cs = [[240, 80, 80], [250, 170, 60], [250, 230, 80], [90, 200, 110], [90, 150, 240], [170, 110, 230]]; wool(p, [255, 255, 255]); p.__rainbow = cs; },
};
for (const k in WOOLC) ICON_DRAW[k] = (p) => wool(p, WOOLC[k]);

function bucket(p, fillc) {
  for (let y = 5; y <= 13; y++) { const i = (y - 5) >> 2; p.rect(3 + i, y, 12 - i, y, [150, 154, 162]); }
  p.rect(3, 5, 12, 5, [190, 194, 200]);
  if (fillc) p.rect(4, 5, 11, 6, fillc);
  p.line(3, 5, 5, 2, [120, 124, 130]); p.line(5, 2, 10, 2, [120, 124, 130]); p.line(10, 2, 12, 5, [120, 124, 130]);
}
function seeds(p, c) {
  p.ellipse(8, 10, 5, 4.5, [170, 130, 80]); p.rect(6, 4, 10, 6, [150, 110, 64]);
  for (let k = 0; k < 5; k++) p.set(6 + ((k * 3) % 5), 9 + (k % 3), c);
}
function wool(p, c) {
  for (const [x, y, r] of [[5, 9, 3.2], [10, 9, 3.2], [7.5, 6, 3.2], [8, 11, 3]]) p.ellipse(x, y, r, r, c, 6);
}

export function itemIcon(id) {
  if (icons.has(id)) return icons.get(id);
  const c = canvas(32, 32);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  if (ICON_TILES[id] || id === 'fence') {
    isoCube(ctx, id);
  } else {
    const small = canvas(S, S);
    const sctx = small.getContext('2d');
    const img = sctx.createImageData(S, S);
    const p = new Px(img, 0, 0, rng(id.length * 31 + id.charCodeAt(0)));
    (ICON_DRAW[id] || productIcon(id) || ((q) => q.rect(4, 4, 11, 11, [255, 0, 255])))(p);
    if (p.__stars) { // 별빛: 남색 위에 반짝이는 점
      const r = rng(id.length * 7);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const i = (y * S + x) * 4;
        if (img.data[i + 3] && r() < 0.16) { img.data[i] = 255; img.data[i + 1] = 236; img.data[i + 2] = 140; }
      }
    }
    if (p.__rainbow) { // 무지개 양털: 줄무늬로 다시 칠하기
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const i = (y * S + x) * 4;
        if (img.data[i + 3]) { const cc = p.__rainbow[Math.min(5, (y / 2.7) | 0)]; img.data[i] = cc[0]; img.data[i + 1] = cc[1]; img.data[i + 2] = cc[2]; }
      }
    }
    // 테두리 그림자
    const out = sctx.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      if (img.data[i + 3]) { out.data.set(img.data.subarray(i, i + 4), i); continue; }
      const nb = [[1, 0], [0, 1], [-1, 0], [0, -1]].some(([dx, dy]) => { const xx = x - dx, yy = y - dy; return xx >= 0 && yy >= 0 && xx < S && yy < S && img.data[(yy * S + xx) * 4 + 3]; });
      if (nb) { out.data[i] = 20; out.data[i + 1] = 18; out.data[i + 2] = 16; out.data[i + 3] = 150; }
    }
    sctx.putImageData(out, 0, 0);
    ctx.drawImage(small, 0, 0, 32, 32);
  }
  icons.set(id, c);
  return c;
}

// egg_gold, milk_star 같은 생산물 아이콘
function productIcon(id) {
  const m = /^(.+?)(?:_(gold|rainbow|star))?$/.exec(id);
  const d = m && PRODUCT_DRAW[m[1]];
  if (!d) return null;
  const v = m[2];
  return (p) => {
    d[0](p, v ? VARIANT_COLOR[v] : d[1]);
    if (v === 'rainbow') p.__rainbow = [[240, 80, 80], [250, 170, 60], [250, 230, 80], [90, 200, 110], [90, 150, 240], [170, 110, 230]];
    if (v === 'star') p.__stars = true;
  };
}

function isoCube(ctx, id) {
  const atlas = makeAtlas();
  if (id === 'fence') {
    const t = T.FENCE, sx = (t % 16) * S, sy = ((t / 16) | 0) * S;
    ctx.drawImage(atlas, sx, sy, 4, 16, 7, 6, 4, 22);
    ctx.drawImage(atlas, sx, sy, 4, 16, 21, 6, 4, 22);
    ctx.drawImage(atlas, sx, sy, 16, 3, 7, 11, 18, 3);
    ctx.drawImage(atlas, sx, sy, 16, 3, 7, 19, 18, 3);
    return;
  }
  const [top, side] = ICON_TILES[id];
  const tile = (t) => [(t % 16) * S, ((t / 16) | 0) * S];
  const [tx, ty] = tile(top), [sx, sy] = tile(side);
  // 윗면
  ctx.save(); ctx.setTransform(0.9, 0.45, -0.9, 0.45, 16, 2); ctx.drawImage(atlas, tx, ty, S, S, 0, 0, S, S); ctx.restore();
  // 왼쪽
  ctx.save(); ctx.setTransform(0.9, 0.45, 0, 1, 1.6, 9.2); ctx.drawImage(atlas, sx, sy, S, S, 0, 0, S, S);
  ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(0, 0, S, S); ctx.restore();
  // 오른쪽
  ctx.save(); ctx.setTransform(0.9, -0.45, 0, 1, 16, 16.4); ctx.drawImage(atlas, sx, sy, S, S, 0, 0, S, S);
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(0, 0, S, S); ctx.restore();
}
