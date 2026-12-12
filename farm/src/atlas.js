// 픽셀 텍스처를 코드로 그린다 (이미지 파일 없음)
import { T } from './blocks.js';
import { rng, clamp } from './util.js';
import { MUTANTS, BY_VARIANT, rgb } from './mutants.js';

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
// ───── 0.3: 건축·장식 ─────
TILES[T.GLASS] = (p) => {
  clear(p);
  const fr = [196, 222, 234];
  p.rect(0, 0, 15, 0, fr); p.rect(0, 15, 15, 15, fr); p.rect(0, 0, 0, 15, fr); p.rect(15, 0, 15, 15, fr);
  for (const [x, y] of [[3, 5], [4, 4], [5, 3], [9, 12], [10, 11], [11, 10], [12, 9]]) p.set(x, y, [238, 248, 252]);
};
function doorBase(p) {
  for (let x = 0; x < S; x++) { const c = x % 5 === 0 ? [128, 88, 50] : [170, 122, 70]; for (let y = 0; y < S; y++) p.set(x, y, p.jit(c, 6)); }
  const e = [96, 64, 36];
  p.rect(0, 0, 0, 15, e); p.rect(15, 0, 15, 15, e);
}
TILES[T.DOOR_LOW] = (p) => { doorBase(p); p.rect(0, 15, 15, 15, [96, 64, 36]); p.rect(2, 6, 13, 6, [128, 88, 50]); p.rect(12, 1, 13, 2, [214, 190, 96]); };
TILES[T.DOOR_TOP] = (p) => {
  doorBase(p); p.rect(0, 0, 15, 0, [96, 64, 36]);
  for (const [x0, y0] of [[3, 3], [9, 3], [3, 9], [9, 9]]) for (let y = y0; y < y0 + 4; y++) for (let x = x0; x < x0 + 4; x++) p.set(x, y, [0, 0, 0], 0);
};
TILES[T.LANTERN] = (p) => {
  p.fill([255, 214, 110], 14); p.ellipse(8, 8, 4, 5, [255, 246, 196], 6);
  const f = [58, 52, 50];
  for (const x of [0, 7, 8, 15]) p.rect(x, 0, x, 15, f);
  p.rect(0, 0, 15, 1, f); p.rect(0, 14, 15, 15, f);
};
TILES[T.POT] = (p) => { p.fill([186, 98, 58], 8); p.rect(0, 0, 15, 2, [214, 126, 82]); p.speck([150, 76, 44], 0.08, 4); };
const WOOLB = { W: [236, 233, 224], K: [56, 54, 60], B: [138, 90, 54], P: [242, 168, 196], G: [238, 190, 46] };
function woolTex(p, c) {
  p.fill(c, 9);
  for (let k = 0; k < 18; k++) {
    const x = (p.r() * 14) | 0, y = (p.r() * 14) | 0;
    p.set(x, y, p.jit([c[0] + 18, c[1] + 18, c[2] + 18], 4)); p.set(x + 1, y + 1, p.jit([c[0] - 22, c[1] - 22, c[2] - 22], 4));
  }
}
for (const k in WOOLB) TILES[T['WOOL_' + k]] = (p) => woolTex(p, WOOLB[k]);
// 돌연변이 양털 블록
const lift = (c, d) => [c[0] + d, c[1] + d, c[2] + d];
function starDots(p, n, cs) {
  for (let k = 0; k < n; k++) { const x = 1 + ((p.r() * 14) | 0), y = 1 + ((p.r() * 14) | 0); p.set(x, y, cs[0]); if (k % 3 === 0) { p.set(x + 1, y, cs[1]); p.set(x, y + 1, cs[1]); } }
}
for (const m of MUTANTS) {
  if (m.k === 'G') continue; // 황금은 위에서 (WOOLB)
  const base = rgb(m.hex);
  TILES[T['WOOL_' + m.k]] = (p) => {
    if (m.look === 'stripes' || m.look === 'bands') {
      const cs = m.cols.map(rgb), n = cs.length;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) p.set(x, y, p.jit(cs[Math.min(n - 1, (((y + (x >> 3)) * n) / 17) | 0)], 8));
    } else if (m.look === 'stars') { woolTex(p, [40, 46, 108]); starDots(p, 9, [[255, 236, 150], [255, 250, 220]]); }
    else if (m.look === 'galaxy') {
      woolTex(p, base);
      for (let k = 0; k < 26; k++) { const x = (p.r() * 16) | 0, y = (x * 0.6 + 3 + p.r() * 6) | 0; p.set(x, y, p.jit(rgb(m.cols[1 + (k % 3)]), 14)); }
      starDots(p, 10, [[255, 255, 255], [255, 210, 244]]);
    } else {
      woolTex(p, base);
      // 보석·금속: 밝게 빛나는 점
      for (let k = 0; k < (m.look === 'gem' ? 7 : 4); k++) { const x = 1 + ((p.r() * 14) | 0), y = 1 + ((p.r() * 14) | 0); p.set(x, y, lift(base, 90)); p.set(x + 1, y, lift(base, 50)); }
    }
  };
}

// ───── 0.3: 시설·마을 건물 ─────
const WOODE = [96, 64, 36];
function frame(p, c = WOODE) { p.rect(0, 0, 15, 0, c); p.rect(0, 15, 15, 15, c); p.rect(0, 0, 0, 15, c); p.rect(15, 0, 15, 15, c); }
TILES[T.METAL] = (p) => { p.fill([150, 162, 178], 6); p.rect(0, 0, 15, 1, [190, 200, 212]); for (const [x, y] of [[2, 4], [13, 4], [2, 12], [13, 12]]) p.set(x, y, [96, 104, 116]); };
TILES[T.FEEDER_TOP] = (p) => { TILES[T.PLANKS](p); p.rect(3, 3, 12, 12, [214, 182, 84], 12); p.speck([180, 140, 60], 0.15, 6); frame(p); };
TILES[T.FEEDER_SIDE] = (p) => {
  TILES[T.PLANKS](p); frame(p);
  p.rect(3, 10, 12, 13, [60, 42, 28]); p.rect(4, 11, 11, 12, [214, 182, 84], 10);
  p.line(5, 3, 8, 7, [80, 140, 60]); p.line(10, 3, 8, 7, [80, 140, 60]); p.ellipse(8, 7.5, 2, 1.5, [236, 128, 40]);
};
TILES[T.NURSERY_TOP] = (p) => { p.fill([214, 182, 84], 12); for (let k = 0; k < 20; k++) { const x = (p.r() * 14) | 0, y = (p.r() * 15) | 0; p.line(x, y, x + 2, y, [180, 140, 60], 6); } frame(p, [150, 108, 64]); };
TILES[T.NURSERY_SIDE] = (p) => {
  TILES[T.PLANKS](p); frame(p);
  const h = [236, 110, 150];
  p.rect(5, 6, 6, 7, h); p.rect(9, 6, 10, 7, h); p.rect(4, 7, 11, 8, h); p.rect(5, 9, 10, 9, h); p.rect(6, 10, 9, 10, h); p.rect(7, 11, 8, 11, h);
};
function weave(p, a, b) { for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) p.set(x, y, p.jit(((x >> 2) + (y >> 2)) % 2 ? a : b, 6)); }
TILES[T.COLLECTOR_TOP] = (p) => { weave(p, [176, 132, 76], [150, 108, 60]); p.ellipse(6, 7, 2.4, 3, [246, 236, 214]); p.ellipse(10.5, 9, 2.4, 3, [204, 232, 222]); p.ellipse(9, 5, 2, 2.4, [240, 192, 44]); frame(p, [110, 78, 44]); };
TILES[T.COLLECTOR_SIDE] = (p) => { weave(p, [176, 132, 76], [150, 108, 60]); p.rect(0, 0, 15, 1, [110, 78, 44]); p.rect(0, 14, 15, 15, [110, 78, 44]); };
// 0.6 자동 수확기: 초록 철판에 밀 이삭, 옆은 돌아가는 날
TILES[T.HARVESTER_TOP] = (p) => {
  p.fill([92, 150, 84], 6); frame(p, [60, 96, 56]);
  for (let k = 0; k < 4; k++) { p.line(4 + k * 2, 13, 5 + k * 2, 5, [196, 166, 70]); p.rect(5 + k * 2, 3, 5 + k * 2, 6, [236, 200, 90]); }
};
TILES[T.HARVESTER_SIDE] = (p) => {
  p.fill([92, 150, 84], 6); p.rect(0, 0, 15, 1, [60, 96, 56]); p.rect(0, 14, 15, 15, [60, 96, 56]);
  p.ellipse(8, 8.5, 4.5, 4.5, [170, 180, 192]); p.ellipse(8, 8.5, 1.6, 1.6, [96, 104, 116]);
  for (const [x, y] of [[8, 4], [12, 8], [8, 13], [4, 9]]) p.set(x, y, [230, 236, 244]);
};
// 0.7 조리대: 위는 화구와 도마, 옆은 찬장 문
TILES[T.KITCHEN_TOP] = (p) => {
  p.fill([196, 160, 112], 6); frame(p, [140, 104, 64]);
  for (const [x, y] of [[4.5, 4.5], [11, 4.5]]) { p.ellipse(x, y, 2.6, 2.6, [60, 60, 66]); p.ellipse(x, y, 1.2, 1.2, [220, 90, 50]); }
  p.rect(3, 9, 12, 13, [230, 206, 160]); p.rect(3, 9, 12, 9, [246, 228, 190]); p.line(9, 10, 12, 12, [150, 150, 160]);
};
TILES[T.KITCHEN_SIDE] = (p) => {
  p.fill([170, 122, 70], 6); p.rect(0, 0, 15, 2, [220, 214, 200]); p.rect(0, 14, 15, 15, [110, 78, 44]);
  p.rect(1, 4, 7, 13, [150, 104, 58]); p.rect(8, 4, 14, 13, [150, 104, 58]); p.line(7, 4, 7, 13, [96, 64, 36]);
  p.rect(5, 8, 5, 9, [240, 210, 120]); p.rect(10, 8, 10, 9, [240, 210, 120]);
};
TILES[T.AUCTION_TOP] = (p) => { p.fill([176, 40, 48], 8); frame(p, [222, 182, 70]); p.ellipse(8, 8, 3, 3, [240, 196, 60]); p.ellipse(8, 8, 1.6, 1.6, [200, 150, 30]); };
TILES[T.AUCTION_SIDE] = (p) => {
  p.fill([110, 70, 40], 6); frame(p, [222, 182, 70]);
  p.rect(4, 4, 9, 7, [150, 104, 60]); p.rect(4, 4, 9, 4, [190, 140, 84]); p.line(7, 8, 11, 12, [120, 80, 44]); p.line(8, 8, 12, 12, [96, 64, 36]);
  p.rect(3, 12, 8, 13, [230, 190, 80]);
};
TILES[T.STATION_TOP] = (p) => { TILES[T.STONE](p); p.ellipse(8, 8, 6, 6, [120, 170, 230], 6); p.ellipse(8, 8, 3.5, 3.5, [244, 248, 252], 4); };
TILES[T.STATION_SIDE] = (p) => {
  p.fill([120, 170, 230], 8); frame(p, [80, 84, 92]);
  for (const [x, y, r] of [[5, 9, 3], [9, 8, 3.6], [12, 10, 2.4], [7, 11, 2.6]]) p.ellipse(x, y, r, r * 0.8, [250, 252, 255], 3);
  p.rect(2, 2, 13, 3, [244, 210, 90]);
};
TILES[T.MILL_TOP] = (p) => { TILES[T.PLANKS](p); frame(p); p.ellipse(8, 8, 4, 4, [236, 230, 214], 6); };
TILES[T.MILL_SIDE] = (p) => {
  TILES[T.PLANKS](p); frame(p);
  p.ellipse(8, 8, 6, 6, [96, 64, 36]); p.ellipse(8, 8, 5, 5, [190, 150, 96], 6);
  p.line(3, 8, 13, 8, [96, 64, 36]); p.line(8, 3, 8, 13, [96, 64, 36]); p.line(4, 4, 12, 12, [96, 64, 36]); p.line(12, 4, 4, 12, [96, 64, 36]);
  p.ellipse(8, 8, 1.5, 1.5, [60, 42, 28]);
};
TILES[T.FEED_PILE] = (p) => { p.fill([150, 110, 64], 6); for (let k = 0; k < 40; k++) { const x = (p.r() * 15) | 0, y = (p.r() * 15) | 0; p.set(x, y, p.jit([196, 156, 92], 10)); p.set(x + 1, y, p.jit([120, 86, 48], 8)); } };

for (let s = 0; s < 4; s++) {
  TILES[T.WHEAT + s] = (p) => wheat(p, s);
  TILES[T.CARROT + s] = (p) => carrot(p, s);
  TILES[T.CLOVER + s] = (p) => { clear(p); clover(p, s, s === 3); };
  // 0.21 계절 작물
  TILES[T.PEA + s] = (p) => pea(p, s);
  TILES[T.CABBAGE + s] = (p) => headCrop(p, s, [120, 186, 86], [176, 222, 130]);
  TILES[T.WATERMELON + s] = (p) => melon(p, s);
  TILES[T.CORN + s] = (p) => corn(p, s);
  TILES[T.SWEETPOTATO + s] = (p) => tuber(p, s, [120, 60, 90], [168, 64, 96]);
  TILES[T.NAPA + s] = (p) => napa(p, s);
  TILES[T.SPINACH + s] = (p) => spinach(p, s);
  TILES[T.RADISH + s] = (p) => radish(p, s);
}
// 완두콩: 지주대를 타는 덩굴, 하얀 꽃 → 초록 꼬투리
function pea(p, s) {
  clear(p);
  const h = [4, 7, 11, 13][s];
  for (const x of [3, 8, 13]) {
    if (s >= 1) p.line(x + 1, 15, x + 1, 15 - h - 1, [150, 112, 64]);
    for (let y = 15; y > 15 - h; y--) p.set(x + ((y >> 1) & 1), y, p.jit([84, 170, 66], 10));
    if (s >= 1) for (let y = 15 - h + 2; y < 15; y += 3) p.set(x - 1, y, p.jit([110, 190, 80], 10));
    if (s === 2) p.set(x, 15 - h + 3, [250, 250, 244]);
    if (s === 3) for (const y of [15 - h + 3, 15 - h + 8]) if (y < 14) p.rect(x - 1, y, x - 1, y + 2, [130, 206, 90]);
  }
}
// 양배추처럼 둥글게 모이는 잎
function headCrop(p, s, out, inn) {
  clear(p);
  const r = [2, 3.5, 5, 6.5][s];
  p.ellipse(8, 15 - r * 0.7, r, r * 0.75, out, 10);
  if (s >= 2) p.ellipse(8, 15 - r * 0.8, r * 0.6, r * 0.5, inn, 8);
  if (s >= 1) for (const x of [8 - r, 8 + r]) p.set(Math.round(x), 14, p.jit(out, 10));
}
// 수박: 땅을 기는 덩굴, 다 자라면 줄무늬 큰 수박
function melon(p, s) {
  clear(p);
  p.line(1, 15, 14, 15 - (s >= 1 ? 1 : 0), [70, 140, 52], 8);
  for (let k = 0; k <= s + 1; k++) { const x = 2 + k * 3; p.rect(x, 12 - (k % 2), x + 1, 13, [84, 160, 62], 12); }
  if (s === 2) p.ellipse(8, 13, 2.5, 2, [90, 170, 70]);
  if (s === 3) {
    p.ellipse(8, 11.5, 6, 4.2, [46, 138, 58], 6);
    for (const x of [4, 7, 10, 12]) p.line(x, 8, x - 1, 15, [24, 84, 34]);
    p.set(5, 9, [140, 210, 120]);
  }
}
// 옥수수: 키 큰 줄기, 다 자라면 노란 옥수수와 수염
function corn(p, s) {
  clear(p);
  const h = [5, 9, 13, 15][s];
  for (const x of [4, 11]) {
    p.line(x, 15, x, 15 - h, [96, 160, 60], 8);
    for (let y = 15 - h + 2; y < 15; y += 3) { p.line(x - 2, y + 1, x - 1, y, p.jit([110, 180, 70], 10)); p.line(x + 1, y, x + 2, y + 1, p.jit([110, 180, 70], 10)); }
    if (s === 3) { p.rect(x + 1, 6, x + 2, 10, [240, 200, 60], 10); p.set(x + 1, 5, [200, 150, 80]); p.rect(x + 1, 9, x + 2, 10, [110, 180, 70]); }
    if (s >= 2) p.set(x, 15 - h - 1, [220, 200, 120]);
  }
}
// 고구마·감자처럼 땅속 덩이
function tuber(p, s, stem, root) {
  clear(p);
  const n = [3, 5, 7, 8][s], h = [3, 5, 6, 7][s];
  for (let k = 0; k < n; k++) {
    const x = 1 + ((k * 7 + 3) % 14), top = 15 - h + ((p.r() * 2) | 0);
    p.line(x, 15, x, top, stem);
    p.rect(x - 1, top, x + 1, top + 1, p.jit([70, 150, 60], 12));
  }
  if (s === 3) for (const x of [3, 10]) p.rect(x, 14, x + 2, 15, root, 8);
}
// 배추: 위로 길쭉한 옅은 잎
function napa(p, s) {
  clear(p);
  const h = [3, 6, 9, 11][s], w = [2, 3, 4, 4][s];
  p.rect(8 - w, 15 - h, 7 + w, 15, [214, 232, 160], 10);
  p.rect(8 - w, 15 - h, 7 + w, 15 - h + Math.max(1, h >> 1), [110, 176, 70], 10);
  p.line(8, 15 - h + 1, 8, 15, [240, 244, 220]);
}
// 시금치: 낮고 짙은 잎
function spinach(p, s) {
  clear(p);
  const n = [3, 5, 7, 9][s];
  for (let k = 0; k < n; k++) {
    const x = 1 + ((k * 5 + 2) % 14), top = 15 - (2 + s + (k % 2));
    p.line(x, 15, x, top, [40, 110, 44]);
    p.rect(x - 1, top - 1, x + 1, top, p.jit([46, 128, 52], 10));
  }
}
// 무: 무성한 잎과 땅 위로 보이는 흰 뿌리
function radish(p, s) {
  clear(p);
  const h = [3, 6, 8, 10][s];
  for (const dx of [-3, -1, 1, 3]) p.line(8, 15 - Math.min(3, s), 8 + dx, 15 - h, p.jit([76, 156, 64], 10));
  if (s >= 2) p.rect(6, 15 - (s - 1), 9, 15, [244, 244, 236]);
  if (s === 3) p.rect(6, 12, 9, 12, [170, 210, 120]);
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

// ───── 0.20: 계절마다 풀·나뭇잎·긴 풀 색을 다시 칠한다 (여름은 원래 그림) ─────
const SEASON_TILE = {
  spring: { grass: [104, 178, 74], leaf: [[236, 160, 190], [250, 198, 216], [78, 146, 58]], leafP: [0.42, 0.3, 0.28], tall: [[96, 172, 66], [130, 194, 84]], dots: [[250, 170, 200], [255, 236, 120], [255, 255, 255]] },
  autumn: { grass: [150, 150, 66], leaf: [[208, 84, 40], [234, 152, 48], [176, 58, 42]], leafP: [0.4, 0.35, 0.25], tall: [[170, 150, 72], [196, 164, 84]], dots: [[214, 120, 50]] },
  winter: { grass: [238, 242, 248], snow: true, leaf: [[52, 92, 62], [238, 242, 248], [214, 224, 236]], leafP: [0.45, 0.35, 0.2], tall: [[196, 202, 188], [226, 230, 222]] },
};
export function paintSeason(season) {
  const c = makeAtlas(), ctx = c.getContext('2d');
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const st = SEASON_TILE[season];
  const tile = (t, f) => {
    const p = new Px(img, (t % 16) * S, ((t / 16) | 0) * S, rng(1000 + t));
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) p.set(x, y, [0, 0, 0], 0);
    if (!st) TILES[t](p); else f(p);
  };
  const pickLeaf = (p) => { let u = p.r(); for (let i = 0; i < st.leaf.length; i++) { u -= st.leafP[i]; if (u < 0) return st.leaf[i]; } return st.leaf[0]; };
  tile(T.GRASS_TOP, (p) => {
    p.fill(st.grass, st.snow ? 4 : 10);
    if (st.snow) p.speck([212, 222, 238], 0.1, 4);
    else { p.speck(st.grass.map((v) => v * 0.8), 0.12, 6); p.speck(st.grass.map((v) => v * 1.12), 0.06, 6); }
    if (st.dots) p.speck(st.dots[0], 0.025, 6), st.dots[1] && p.speck(st.dots[1], 0.015, 4);
  });
  tile(T.GRASS_SIDE, (p) => {
    p.fill(DIRT, 10); p.speck([105, 74, 50], 0.15, 6);
    for (let x = 0; x < S; x++) { const h = (st.snow ? 2 : 3) + ((p.r() * 3) | 0); for (let y = 0; y < h; y++) p.set(x, y, p.jit(st.grass, st.snow ? 4 : 10)); }
  });
  tile(T.LEAVES, (p) => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      if (p.r() < 0.1) p.set(x, y, [0, 0, 0], 0);
      else p.set(x, y, p.jit(pickLeaf(p), 10));
    }
  });
  tile(T.WATER, st && st.snow ? (p) => { // 0.22 겨울: 꽁꽁 언 얼음
    p.fill([196, 226, 244], 5); p.speck([226, 242, 252], 0.12, 4);
    for (let k = 0; k < 4; k++) { const x = (p.r() * 14) | 0, y = (p.r() * 14) | 0; p.line(x, y, x + 2 + ((p.r() * 3) | 0), y + ((p.r() * 3) | 0) - 1, [250, 252, 255]); }
  } : TILES[T.WATER]);
  tile(T.TALLGRASS, (p) => {
    for (let k = 0; k < 7; k++) { const x = 2 + ((p.r() * 12) | 0), h = (st.snow ? 3 : 5) + ((p.r() * (st.snow ? 5 : 9)) | 0); p.line(x, 15, x + ((p.r() * 3) | 0) - 1, 15 - h, p.r() < 0.5 ? st.tall[0] : st.tall[1], 8); }
    if (st.dots && !st.snow) for (let k = 0; k < 2; k++) p.set(2 + ((p.r() * 12) | 0), 4 + ((p.r() * 6) | 0), st.dots[k % st.dots.length]);
  });
  ctx.putImageData(img, 0, 0);
}

// ───── 아이템 아이콘 ─────
const icons = new Map();
const ICON_TILES = {
  dirt: [T.DIRT, T.DIRT], stone: [T.STONE, T.STONE], sand: [T.SAND, T.SAND], log: [T.LOG_TOP, T.LOG_SIDE],
  planks: [T.PLANKS, T.PLANKS], stone_brick: [T.BRICK, T.BRICK], chest: [T.CHEST_TOP, T.CHEST_SIDE],
  glass: [T.GLASS, T.GLASS], feeder: [T.FEEDER_TOP, T.FEEDER_SIDE], nursery: [T.NURSERY_TOP, T.NURSERY_SIDE], collector: [T.COLLECTOR_TOP, T.COLLECTOR_SIDE],
  slab_stone: [T.STONE, T.STONE, 0.5], slab_planks: [T.PLANKS, T.PLANKS, 0.5],
};
for (const c of ['w', 'k', 'b', 'p', ...MUTANTS.map((m) => m.k.toLowerCase())]) ICON_TILES['woolblock_' + c] = [T['WOOL_' + c.toUpperCase()], T['WOOL_' + c.toUpperCase()]];
ICON_TILES.harvester = [T.HARVESTER_TOP, T.HARVESTER_SIDE];
ICON_TILES.kitchen = [T.KITCHEN_TOP, T.KITCHEN_SIDE];
const WOOLC = { wool_w: [238, 235, 226], wool_k: [58, 56, 62], wool_b: [138, 90, 54], wool_p: [243, 169, 196] };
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
  fleece: [(p, c) => {
    for (const [x, y, r] of [[5, 9, 3.4], [9, 8, 3.8], [11, 11, 3], [7, 12, 3]]) p.ellipse(x, y, r, r, c, 8);
    p.speck([Math.min(255, c[0] + 30), Math.min(255, c[1] + 30), Math.min(255, c[2] + 30)], 0.15, 3);
  }, [236, 222, 200]],
  goat_milk: [(p, c) => { p.rect(5, 5, 10, 14, c); p.rect(6, 2, 9, 4, [120, 160, 200]); p.rect(5, 8, 10, 10, [200, 170, 110]); }, [250, 248, 236]],
  goose_egg: [(p, c) => { p.ellipse(8, 9, 5, 6.2, c); p.set(6, 5, [255, 255, 255]); p.set(5, 6, [255, 255, 255]); }, [250, 248, 238]],
  peacock_feather: [(p, c) => {
    p.line(4, 15, 9, 6, [200, 190, 150]);
    p.ellipse(10, 5, 3.6, 4.2, c);
    p.ellipse(10, 5, 2.2, 2.6, [216, 176, 64]);
    p.ellipse(10, 5, 1.1, 1.3, [42, 98, 184]);
  }, [47, 138, 90]],
};
// 돌연변이 색 꾸미기: 바탕색을 칠한 뒤 아이콘 전체를 다시 칠할 표시를 남긴다
function mutantPaint(p, m) {
  if (m.look === 'stripes' || m.look === 'bands') p.__bands = m.cols.map(rgb);
  else if (m.look === 'stars') p.__stars = true;
  else if (m.look === 'galaxy') { p.__galaxy = m.cols.map(rgb); p.__stars = true; }
  else if (m.look === 'gem' || m.look === 'shine') p.__gem = true;
}
const mutantBase = (m) => (m.k === 'G' ? GOLD : m.look === 'stars' ? NAVY : m.look === 'stripes' || m.look === 'bands' ? [255, 255, 255] : rgb(m.hex));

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
  seed_pea: (p) => seeds(p, [130, 200, 90]),
  seed_cabbage: (p) => seeds(p, [60, 50, 40]),
  seed_watermelon: (p) => seeds(p, [30, 30, 30]),
  seed_corn: (p) => seeds(p, [244, 210, 70]),
  seed_napa: (p) => seeds(p, [90, 60, 40]),
  seed_spinach: (p) => seeds(p, [120, 100, 60]),
  seed_radish: (p) => seeds(p, [200, 120, 110]),
  pea: (p) => { p.line(3, 12, 12, 5, [86, 160, 60]); p.ellipse(8, 8.5, 5.5, 2.6, [110, 190, 80]); for (const [x, y] of [[5, 10], [8, 8], [11, 6]]) p.ellipse(x, y, 1.3, 1.3, [160, 224, 110]); },
  cabbage: (p) => { p.ellipse(8, 9, 6, 5.5, [140, 200, 100], 8); p.ellipse(8, 9, 4, 3.6, [196, 234, 150], 6); p.line(8, 5, 8, 13, [230, 246, 210]); p.line(4, 7, 7, 10, [110, 170, 80]); },
  watermelon: (p) => { p.ellipse(8, 9, 6.5, 5.5, [46, 138, 58], 4); for (const x of [4, 7, 10, 13]) p.line(x, 4, x - 1, 14, [24, 84, 34]); p.set(6, 6, [150, 220, 130]); p.rect(7, 3, 8, 4, [120, 100, 50]); },
  corn: (p) => { p.ellipse(8, 8, 3, 6, [244, 206, 64], 10); for (let y = 4; y <= 12; y += 2) p.line(6, y, 10, y, [214, 170, 40]); p.line(3, 14, 7, 6, [110, 180, 70]); p.line(13, 14, 9, 6, [110, 180, 70]); p.line(8, 1, 8, 2, [200, 150, 80]); },
  sweetpotato: (p) => { p.ellipse(8, 9, 6, 3.6, [168, 64, 96], 8); p.ellipse(7, 8, 3, 1.4, [196, 96, 124]); p.set(2, 9, [120, 50, 70]); p.set(14, 9, [120, 50, 70]); },
  napa: (p) => { p.rect(5, 2, 10, 14, [226, 240, 180], 8); p.rect(4, 2, 11, 7, [116, 180, 72], 10); p.line(8, 3, 8, 14, [246, 248, 230]); },
  spinach: (p) => { for (const [x, y, a] of [[5, 7, -1], [8, 5, 0], [11, 7, 1]]) { p.ellipse(x, y, 2.6, 3.4, [46, 128, 52], 8); p.line(8, 14, x, y + 2, [180, 70, 80]); } },
  radish: (p) => { p.ellipse(8, 10, 3.6, 4.6, [246, 246, 238], 4); p.ellipse(8, 6.5, 3, 1.3, [176, 214, 130]); p.line(8, 15, 8, 14, [220, 220, 214]); for (const x of [6, 8, 10]) p.line(8, 5, x, 1, [76, 156, 64]); },
  apple: (p) => { p.ellipse(8, 9.5, 5, 4.8, [214, 52, 46]); p.ellipse(6, 8, 1.4, 1.6, [250, 140, 130]); p.line(8, 5, 9, 2, [100, 70, 36]); p.rect(10, 2, 12, 3, [90, 170, 70]); },
  bread: (p) => { p.ellipse(8, 9, 6.5, 4, [206, 150, 76]); p.ellipse(8, 8, 5.5, 2.8, [226, 176, 98]); for (const x of [5, 8, 11]) p.line(x - 1, 9, x + 1, 7, [170, 116, 52]); },
  door: (p) => {
    p.rect(4, 1, 11, 14, [170, 122, 70], 6); p.rect(4, 1, 4, 14, [96, 64, 36]); p.rect(11, 1, 11, 14, [96, 64, 36]); p.rect(4, 1, 11, 1, [96, 64, 36]); p.rect(4, 14, 11, 14, [96, 64, 36]);
    p.rect(6, 3, 9, 6, [150, 200, 230]); p.rect(4, 8, 11, 8, [128, 88, 50]); p.set(10, 10, [230, 200, 100]);
  },
  lantern: (p) => { p.rect(5, 5, 10, 13, [255, 214, 110]); p.ellipse(7.5, 9, 2, 3, [255, 248, 210]); p.rect(5, 5, 10, 5, [58, 52, 50]); p.rect(5, 13, 10, 13, [58, 52, 50]); p.rect(7, 2, 8, 4, [58, 52, 50]); p.rect(5, 5, 5, 13, [58, 52, 50]); p.rect(10, 5, 10, 13, [58, 52, 50]); },
  pot: (p) => { p.rect(4, 9, 11, 14, [186, 98, 58], 6); p.rect(3, 8, 12, 9, [214, 126, 82]); p.line(8, 8, 8, 3, [70, 140, 50]); p.ellipse(8, 3, 2, 2, [236, 150, 200]); p.ellipse(5.5, 5.5, 1.5, 1.2, [90, 176, 70]); p.ellipse(10.5, 5.5, 1.5, 1.2, [90, 176, 70]); },
  sprinkler: (p) => { p.rect(3, 12, 12, 14, [130, 140, 156]); p.rect(7, 5, 8, 12, [150, 162, 178]); p.rect(5, 4, 10, 5, [170, 180, 194]); for (const [x, y] of [[2, 2], [5, 1], [10, 1], [13, 2], [3, 0], [12, 0]]) p.set(x, y, [110, 180, 240]); },
  feed: (p) => { p.ellipse(8, 10, 5.5, 4.5, [214, 196, 150]); p.rect(6, 3, 10, 6, [200, 180, 134]); p.rect(6, 6, 10, 6, [150, 120, 80]); for (const [x, y] of [[6, 9], [9, 10], [7, 12], [10, 12], [8, 8]]) p.set(x, y, [150, 110, 64]); },
  cake: (p) => { p.rect(2, 8, 13, 13, [240, 226, 196]); p.rect(2, 7, 13, 8, [250, 250, 246]); p.rect(2, 11, 13, 11, [236, 120, 150]); for (const x of [4, 8, 12]) p.ellipse(x, 6.5, 1.2, 1.2, [220, 40, 60]); p.rect(2, 13, 13, 13, [200, 180, 150]); },
  // 장식
  scarecrow: (p) => {
    p.rect(7, 4, 8, 15, [120, 86, 50]); p.rect(2, 7, 13, 8, [140, 100, 60]);
    p.rect(5, 7, 10, 11, [200, 70, 60]); p.rect(5, 9, 10, 9, [70, 90, 170]); p.rect(6, 3, 9, 6, [236, 214, 160]);
    p.rect(4, 2, 11, 2, [214, 176, 80]); p.rect(6, 0, 9, 1, [214, 176, 80]); p.set(7, 4, [40, 30, 30]); p.set(8, 4, [40, 30, 30]);
    for (const x of [1, 14]) p.set(x, 8, [236, 206, 110]);
  },
  arch: (p) => {
    p.rect(2, 5, 3, 15, [120, 170, 90]); p.rect(12, 5, 13, 15, [120, 170, 90]);
    p.line(2, 5, 5, 2, [120, 170, 90]); p.line(13, 5, 10, 2, [120, 170, 90]); p.rect(5, 1, 10, 2, [120, 170, 90]);
    for (const [x, y, c] of [[3, 3, [250, 140, 180]], [7, 1, [250, 220, 90]], [11, 3, [250, 140, 180]], [2, 8, [255, 255, 255]], [13, 10, [250, 220, 90]], [3, 12, [250, 140, 180]], [12, 6, [255, 255, 255]]]) p.set(x, y, c);
  },
  fountain: (p) => {
    p.rect(1, 11, 14, 15, [150, 154, 162], 6); p.rect(2, 11, 13, 12, [90, 170, 240]); p.rect(6, 6, 9, 11, [170, 174, 182]); p.rect(4, 5, 11, 6, [170, 174, 182]);
    for (const [x, y] of [[7, 1], [8, 1], [5, 2], [10, 2], [4, 4], [11, 4], [7, 3], [8, 3]]) p.set(x, y, [130, 200, 250]);
  },
  windmill: (p) => {
    p.rect(5, 7, 10, 15, [190, 100, 80], 6); p.rect(6, 5, 9, 7, [140, 90, 60]); p.rect(7, 11, 8, 15, [90, 60, 40]);
    p.line(1, 1, 14, 14, [240, 236, 226]); p.line(14, 1, 1, 14, [240, 236, 226]); p.line(2, 1, 14, 13, [200, 196, 186]); p.ellipse(7.5, 7.5, 1.3, 1.3, [80, 70, 60]);
  },
  statue_gold: (p) => {
    p.rect(2, 11, 13, 15, [150, 154, 162], 6); p.rect(1, 10, 14, 11, [190, 194, 200]);
    p.ellipse(8, 6.5, 5.5, 3.6, [240, 196, 50]); p.ellipse(3.5, 5, 2, 2, [250, 220, 90]); p.rect(4, 8, 5, 9, [200, 150, 30]); p.rect(10, 8, 11, 9, [200, 150, 30]);
    p.set(9, 4, [255, 250, 200]); p.set(10, 5, [255, 250, 200]); p.set(13, 2, [255, 255, 220]);
  },
  statue_rainbow: (p) => {
    p.rect(2, 11, 13, 15, [150, 154, 162], 6); p.rect(1, 10, 14, 11, [190, 194, 200]);
    const rb = [[240, 80, 80], [250, 170, 60], [250, 230, 90], [100, 200, 110], [90, 150, 240], [160, 110, 230]];
    rb.forEach((c, i) => p.rect(3 + i * 2, 4, 4 + i * 2, 8, c)); p.rect(1, 3, 3, 6, [240, 80, 80]); p.rect(4, 9, 5, 9, [120, 90, 70]); p.rect(11, 9, 12, 9, [120, 90, 70]);
  },
  event_trophy: (p) => {
    p.rect(3, 13, 12, 15, [150, 104, 60]); p.rect(6, 11, 9, 12, [200, 200, 210]); p.rect(7, 9, 8, 10, [220, 222, 232]);
    for (let y = 3; y <= 8; y++) { const w = 3 - ((y - 3) >> 1); p.rect(8 - w - 1, y, 7 + w + 1, y, [240, 196, 50]); }
    p.rect(2, 4, 3, 5, [240, 196, 50]); p.rect(12, 4, 13, 5, [240, 196, 50]); p.rect(4, 3, 11, 3, [255, 240, 160]);
    p.rect(6, 13, 9, 14, [220, 60, 80]); p.set(5, 15, [220, 60, 80]); p.set(10, 15, [220, 60, 80]); p.set(7, 1, [255, 240, 150]); p.set(8, 0, [255, 255, 220]);
  },
  dex_trophy: (p) => {
    p.rect(4, 13, 11, 15, [150, 154, 162]); p.rect(6, 10, 9, 12, [200, 150, 30]); p.rect(7, 8, 8, 10, [240, 196, 50]);
    for (let y = 2; y <= 7; y++) { const w = 4 - ((y - 2) >> 1); p.rect(8 - w - 1, y, 7 + w + 1, y, [240, 196, 50]); }
    p.rect(1, 3, 2, 5, [240, 196, 50]); p.rect(13, 3, 14, 5, [240, 196, 50]); p.rect(4, 2, 11, 2, [255, 240, 160]);
    p.rect(7, 4, 8, 5, [122, 74, 216]); p.set(6, 3, [255, 255, 220]); p.set(14, 0, [255, 240, 150]); p.set(1, 0, [255, 240, 150]);
  },
  fish_fountain: (p) => {
    p.rect(1, 11, 14, 15, [168, 172, 180], 6); p.rect(2, 11, 13, 12, [88, 180, 240]);
    p.ellipse(8, 7, 2.6, 3.6, [242, 184, 40]); p.ellipse(8, 4.5, 1.8, 1.6, [255, 216, 96]); p.rect(6, 10, 9, 11, [232, 134, 42]);
    p.set(7, 4, [30, 30, 30]); p.set(9, 4, [30, 30, 30]); p.set(4, 1, [154, 216, 255]); p.set(11, 1, [154, 216, 255]); p.set(5, 2, [154, 216, 255]); p.set(10, 2, [154, 216, 255]);
  },
  star_stage: (p) => {
    p.rect(0, 12, 15, 15, [232, 212, 176], 6); p.rect(0, 12, 15, 12, [242, 195, 58]);
    p.rect(0, 4, 3, 12, [200, 40, 60]); p.rect(12, 4, 15, 12, [200, 40, 60]); p.rect(0, 3, 15, 4, [242, 195, 58]);
    p.rect(7, 0, 8, 2, [255, 240, 160]); p.rect(6, 1, 9, 1, [255, 240, 160]);
    for (const [x, c] of [[4, [255, 106, 138]], [7, [138, 216, 255]], [10, [255, 224, 112]]]) p.set(x, 5, c);
    p.ellipse(8, 10, 2.5, 1, [255, 246, 192]);
  },
  // 0.20: 상점·게시판·계절 장식
  auction_hall: (p) => {
    p.rect(2, 3, 3, 15, [176, 40, 48]); p.rect(12, 3, 13, 15, [176, 40, 48]); p.rect(1, 1, 14, 2, [140, 30, 38]); p.rect(1, 0, 14, 0, [240, 196, 60]);
    p.rect(5, 3, 10, 4, [240, 196, 60]); p.rect(4, 5, 11, 15, [255, 214, 106]); p.ellipse(7.5, 10, 2.2, 2.2, [255, 244, 192]);
    p.rect(2, 15, 3, 15, [240, 196, 60]); p.rect(12, 15, 13, 15, [240, 196, 60]);
  },
  shipbox: (p) => {
    for (let x = 1; x <= 14; x++) p.rect(x, 1, x, 4, (x >> 1) % 2 ? [246, 240, 228] : [216, 74, 74]);
    p.rect(1, 5, 1, 14, [138, 96, 52]); p.rect(14, 5, 14, 14, [138, 96, 52]);
    p.ellipse(8, 7.5, 2, 2, [240, 200, 160]); p.rect(6, 5, 10, 5, [90, 58, 32]); p.rect(6, 10, 10, 11, [90, 154, 72]);
    p.rect(1, 11, 14, 15, [170, 120, 70], 6); p.rect(1, 11, 14, 11, [216, 176, 120]); p.set(4, 10, [216, 56, 44]); p.set(5, 10, [216, 56, 44]); p.set(11, 10, [240, 138, 48]);
  },
  board: (p) => {
    p.rect(1, 1, 14, 2, [160, 64, 48]); p.rect(2, 3, 3, 15, [106, 78, 48]); p.rect(12, 3, 13, 15, [106, 78, 48]);
    p.rect(1, 4, 14, 11, [90, 58, 32]); p.rect(2, 5, 13, 10, [200, 154, 90], 6);
    p.rect(3, 6, 6, 9, [255, 255, 255]); p.rect(8, 5, 11, 7, [255, 240, 160]); p.rect(9, 8, 12, 10, [255, 200, 216]); p.set(4, 6, [216, 58, 58]); p.set(9, 5, [216, 58, 58]);
  },
  cherry_tree: (p) => {
    p.rect(7, 10, 8, 15, [106, 74, 48]); p.ellipse(8, 6, 6.5, 5, [246, 176, 200], 8); p.ellipse(5, 7, 3, 2.5, [250, 208, 222]); p.ellipse(11, 5, 2.5, 2, [238, 152, 182]);
    for (const [x, y] of [[2, 13], [13, 12], [4, 15]]) p.set(x, y, [250, 190, 210]);
  },
  maple_tree: (p) => {
    p.rect(7, 10, 8, 15, [106, 74, 48]); p.ellipse(8, 6, 6.5, 5, [216, 80, 44], 8); p.ellipse(5, 7, 3, 2.5, [240, 154, 48]); p.ellipse(11, 4.5, 2.5, 2, [242, 194, 64]);
    for (const [x, y] of [[2, 13], [13, 12]]) p.set(x, y, [230, 120, 40]);
  },
  parasol: (p) => {
    for (let y = 2; y <= 6; y++) { const w = y * 1.4; for (let x = Math.round(8 - w); x <= Math.round(7 + w); x++) p.set(x, y, (x >> 1) % 2 ? [250, 246, 238] : [232, 90, 74]); }
    p.rect(7, 7, 8, 15, [240, 240, 240]); p.set(7, 1, [240, 240, 240]); p.set(8, 1, [240, 240, 240]); p.rect(10, 12, 14, 13, [106, 184, 255]); p.rect(10, 14, 10, 15, [220, 210, 196]); p.rect(14, 14, 14, 15, [220, 210, 196]);
  },
  pumpkin_lantern: (p) => {
    p.ellipse(8, 9.5, 6.5, 5.5, [232, 120, 30], 8); p.rect(7, 2, 8, 4, [74, 106, 42]);
    p.rect(4, 7, 5, 8, [255, 208, 64]); p.rect(10, 7, 11, 8, [255, 208, 64]); p.rect(5, 11, 10, 12, [255, 208, 64]); p.set(6, 12, [200, 96, 26]); p.set(9, 12, [200, 96, 26]);
  },
  snowman: (p) => {
    p.ellipse(8, 12, 5, 3.6, [246, 248, 252]); p.ellipse(8, 7.5, 3.6, 3, [246, 248, 252]); p.ellipse(8, 4, 2.6, 2.3, [246, 248, 252]);
    p.rect(5, 0, 10, 1, [42, 42, 54]); p.rect(6, -1, 9, 0, [42, 42, 54]); p.set(7, 4, [42, 42, 48]); p.set(9, 4, [42, 42, 48]); p.set(10, 5, [240, 138, 48]);
    p.rect(5, 6, 11, 6, [216, 58, 58]); p.rect(10, 7, 10, 9, [216, 58, 58]);
  },
  xmas_tree: (p) => {
    for (let y = 2; y <= 13; y++) { const w = ((y - 1) % 4) + (y >> 2); p.rect(8 - w, y, 7 + w, y, [42, 122, 58], 6); }
    p.rect(7, 14, 8, 15, [106, 74, 48]); p.set(7, 1, [255, 224, 102]); p.set(8, 1, [255, 224, 102]); p.set(7, 0, [255, 240, 160]);
    for (const [x, y, c] of [[6, 5, [255, 90, 90]], [9, 7, [255, 224, 102]], [5, 10, [106, 184, 255]], [10, 11, [255, 90, 90]], [8, 9, [143, 224, 122]]]) p.set(x, y, c);
  },
  witch_hat: (p) => {
    p.ellipse(8, 12, 7.5, 2.2, [52, 52, 60]); for (let y = 2; y <= 11; y++) { const w = (y - 2) * 0.35 + 0.5; p.rect(Math.round(8 - w), y, Math.round(7 + w), y, [52, 52, 60]); }
    p.rect(5, 10, 10, 10, [242, 194, 48]); p.set(10, 1, [52, 52, 60]); p.set(11, 1, [52, 52, 60]);
  },
  santa_hat: (p) => {
    p.rect(3, 11, 12, 13, [248, 248, 248]); for (let y = 3; y <= 10; y++) { const w = (y - 2) * 0.55; p.rect(Math.round(8 - w + (10 - y) * 0.3), y, Math.round(7 + w + (10 - y) * 0.3), y, [216, 58, 58]); }
    p.ellipse(12.5, 3, 1.6, 1.6, [248, 248, 248]);
  },
  crystal: (p) => {
    p.rect(3, 13, 12, 15, [120, 124, 136]);
    for (let y = 1; y <= 11; y++) { const w = y <= 5 ? y - 1 : 11 - y; p.rect(8 - w, y, 7 + w, y, y < 6 ? [180, 140, 250] : [120, 80, 220]); }
    p.line(8, 2, 6, 6, [240, 230, 255]); for (const [x, y] of [[1, 2], [14, 4], [2, 10], [13, 11]]) p.set(x, y, [255, 240, 150]);
  },
  // 낚시
  fishing_rod: (p) => {
    p.line(2, 14, 13, 1, [150, 104, 58]); p.line(3, 14, 14, 1, [120, 82, 44]); p.rect(2, 12, 4, 14, [60, 52, 48]);
    p.ellipse(5, 11.5, 1.6, 1.6, [180, 184, 190]); p.line(14, 1, 14, 9, [235, 235, 235]); p.rect(13, 9, 15, 10, [224, 60, 50]); p.rect(13, 11, 15, 11, [246, 244, 236]);
  },
  fish_crucian: (p) => fishIcon(p, [150, 136, 92], [196, 184, 140]),
  fish_trout: (p) => { fishIcon(p, [120, 140, 120], [214, 220, 200]); for (const [x, y] of [[6, 7], [8, 6], [10, 7], [7, 9]]) p.set(x, y, [60, 70, 60]); },
  fish_carp: (p) => fishIcon(p, [200, 120, 60], [236, 180, 120], 1),
  fish_catfish: (p) => { fishIcon(p, [70, 74, 86], [130, 134, 146], 1); p.line(12, 9, 15, 12, [40, 40, 46]); p.line(12, 9, 15, 10, [40, 40, 46]); },
  fish_rainbow: (p) => { fishIcon(p, [110, 170, 200], [220, 230, 240]); p.rect(4, 8, 11, 8, [236, 110, 140]); p.rect(4, 9, 11, 9, [240, 180, 90]); },
  fish_star: (p) => { fishIcon(p, [40, 50, 110], [90, 100, 180], 1); for (const [x, y] of [[5, 7], [8, 6], [10, 9], [6, 10], [9, 8]]) p.set(x, y, [255, 236, 140]); },
  fish_mandarin: (p) => { fishIcon(p, [150, 140, 70], [220, 210, 150], 1); for (const [x, y] of [[5, 6], [8, 7], [10, 6], [7, 9], [10, 9]]) p.set(x, y, [60, 56, 30]); },
  fish_sakura: (p) => { fishIcon(p, [240, 160, 186], [252, 220, 230]); p.set(7, 6, [255, 240, 246]); p.set(10, 7, [255, 240, 246]); },
  fish_sweetfish: (p) => { fishIcon(p, [150, 170, 170], [230, 236, 230]); p.rect(9, 7, 10, 7, [240, 210, 80]); },
  fish_eel: (p) => { for (let x = 1; x <= 14; x++) p.rect(x, 7 + Math.round(Math.sin(x * 0.7) * 1.5), x, 9 + Math.round(Math.sin(x * 0.7) * 1.5), [70, 62, 50]); p.set(2, 7, [250, 250, 250]); },
  fish_salmon: (p) => { fishIcon(p, [160, 90, 96], [240, 150, 120], 1); p.rect(4, 7, 11, 7, [200, 110, 110]); },
  fish_maple: (p) => { fishIcon(p, [216, 70, 40], [250, 170, 90], 1); p.set(8, 6, [255, 220, 120]); },
  fish_smelt: (p) => { fishIcon(p, [190, 206, 214], [240, 246, 250]); p.line(4, 8, 11, 8, [150, 170, 190]); },
  fish_masu: (p) => { fishIcon(p, [120, 140, 120], [236, 226, 210], 0.5); for (const x of [4, 7, 10]) p.set(x, 7, [70, 80, 90]); p.line(4, 9, 10, 9, [220, 120, 140]); },
  fish_ice: (p) => { fishIcon(p, [170, 220, 240], [236, 250, 255], 1); p.set(6, 6, [255, 255, 255]); p.set(9, 9, [255, 255, 255]); },
  fish_gold: (p) => { fishIcon(p, [236, 186, 40], [255, 226, 110], 1); p.set(7, 6, [255, 255, 220]); p.set(9, 7, [255, 255, 220]); p.set(1, 2, [255, 250, 200]); },
  boot: (p) => { p.rect(5, 2, 10, 10, [110, 84, 56], 6); p.rect(5, 10, 14, 13, [110, 84, 56], 6); p.rect(5, 13, 14, 14, [60, 46, 34]); p.rect(5, 2, 10, 3, [140, 108, 74]); p.set(12, 9, [90, 160, 200]); p.set(3, 6, [90, 160, 200]); },
  // 요리
  dish_grilled: (p) => { plate(p); fishIcon(p, [196, 130, 60], [230, 176, 96], 0, 1); for (const x of [5, 7, 9]) p.line(x, 6, x + 1, 10, [120, 70, 30]); },
  dish_soup: (p) => { bowl(p, [236, 128, 40]); p.set(6, 7, [255, 200, 120]); p.set(9, 8, [250, 250, 240]); p.line(6, 1, 6, 3, [230, 230, 230]); p.line(9, 0, 9, 3, [230, 230, 230]); },
  dish_omelet: (p) => { plate(p); p.ellipse(8, 9, 5.5, 3, [250, 210, 70]); p.ellipse(8, 8, 4.5, 1.8, [255, 232, 120]); p.line(5, 9, 11, 9, [220, 60, 50]); },
  dish_stew: (p) => { bowl(p, [210, 60, 40]); p.set(6, 7, [240, 140, 60]); p.set(10, 7, [250, 240, 220]); p.set(8, 8, [90, 160, 70]); p.line(5, 1, 5, 3, [230, 230, 230]); p.line(10, 0, 10, 3, [230, 230, 230]); },
  dish_salad: (p) => { plate(p); p.ellipse(8, 9, 5.5, 3, [176, 222, 130], 10); for (const [x, y] of [[6, 8], [9, 9], [10, 8]]) p.set(x, y, [236, 128, 40]); },
  dish_hwachae: (p) => { bowl(p, [250, 200, 210]); for (const [x, y] of [[5, 7], [9, 6], [11, 7]]) p.rect(x, y, x + 1, y, [226, 60, 70]); p.set(7, 7, [250, 250, 250]); },
  dish_corn: (p) => { plate(p); p.ellipse(8, 9, 2.6, 5.5, [244, 206, 64], 10); for (let y = 5; y <= 12; y += 2) p.line(6, y, 10, y, [214, 170, 40]); p.rect(7, 6, 9, 7, [255, 240, 170]); },
  dish_kimchi: (p) => { plate(p); p.ellipse(8, 9, 5.5, 3.4, [214, 70, 40], 14); for (const [x, y] of [[5, 8], [9, 9], [11, 8]]) p.rect(x, y, x + 1, y, [246, 230, 200]); },
  dish_namul: (p) => { plate(p); p.ellipse(8, 9, 5, 2.8, [46, 128, 52], 14); for (const [x, y] of [[6, 8], [10, 9]]) p.set(x, y, [250, 240, 200]); },
  dish_radishsoup: (p) => { bowl(p, [236, 216, 180]); for (const [x, y] of [[5, 7], [9, 6], [11, 7]]) p.rect(x, y, x + 1, y, [250, 250, 244]); p.set(7, 7, [90, 160, 70]); p.line(6, 1, 6, 3, [230, 230, 230]); p.line(9, 0, 9, 3, [230, 230, 230]); },
  dish_goldcarp: (p) => { plate(p); fishIcon(p, [236, 186, 40], [255, 226, 110], 1, 1); p.set(1, 1, [255, 250, 200]); p.set(14, 2, [255, 250, 200]); p.line(4, 12, 6, 12, [236, 128, 40]); p.line(10, 12, 12, 12, [236, 128, 40]); },
  // 목장개 (얼굴)
  dog_collie: (p) => dogFace(p, [40, 40, 46], [242, 240, 234], 'fold'),
  dog_corgi: (p) => dogFace(p, [224, 145, 58], [246, 240, 230], 'big'),
  dog_shiba: (p) => dogFace(p, [216, 138, 58], [244, 226, 196], 'up'),
  dog_golden: (p) => dogFace(p, [220, 171, 88], [240, 212, 154], 'flop'),
  // 농기계
  tiller: (p) => {
    p.line(1, 3, 6, 8, [70, 70, 76]); p.line(1, 4, 6, 9, [90, 90, 96]); p.rect(0, 2, 2, 3, [40, 40, 44]);
    p.rect(5, 6, 11, 10, [214, 58, 48], 6); p.rect(6, 5, 10, 6, [236, 96, 80]); p.rect(9, 3, 10, 5, [80, 80, 86]);
    p.ellipse(9, 12, 3, 3, [40, 40, 44]); p.ellipse(9, 12, 1.2, 1.2, [150, 150, 156]);
    for (const x of [3, 5, 13, 15]) p.line(x, 11, x - 1, 15, [150, 154, 162]);
  },
  tractor: (p) => {
    p.rect(6, 3, 12, 8, [70, 168, 82], 6); p.rect(7, 4, 11, 6, [170, 220, 240]); p.rect(6, 2, 12, 2, [50, 130, 60]);
    p.rect(1, 7, 12, 10, [70, 168, 82], 6); p.rect(1, 7, 5, 8, [96, 196, 104]); p.rect(3, 4, 3, 7, [60, 60, 66]);
    p.ellipse(10, 11.5, 3.6, 3.6, [40, 40, 44]); p.ellipse(10, 11.5, 1.6, 1.6, [240, 200, 60]);
    p.ellipse(3.5, 12.5, 2.4, 2.4, [40, 40, 44]); p.ellipse(3.5, 12.5, 1, 1, [240, 200, 60]);
  },
  combine: (p) => {
    p.rect(5, 3, 14, 10, [238, 196, 48], 6); p.rect(10, 1, 14, 5, [238, 196, 48]); p.rect(11, 2, 13, 4, [170, 220, 240]);
    p.rect(0, 8, 5, 11, [210, 160, 40]); for (let x = 0; x <= 4; x += 2) p.line(x, 7, x, 12, [120, 90, 30]);
    p.ellipse(11, 12.5, 2.8, 2.8, [40, 40, 44]); p.ellipse(6.5, 13, 2, 2, [40, 40, 44]);
    p.line(5, 3, 2, 0, [150, 150, 156]); p.rect(5, 6, 14, 6, [200, 150, 30]);
  },
  skyfarmer: (p) => {
    // 구름 위의 나무 배: 구름 돛, 금빛 뱃전, 뒤 프로펠러
    for (const [x, y, r] of [[3, 13, 2.6], [7, 13.5, 3], [11, 13, 2.8], [14, 12.5, 1.8]]) p.ellipse(x, y, r, r * 0.8, [246, 248, 255], 4);
    p.rect(2, 9, 13, 10, [168, 116, 63]); p.rect(3, 11, 12, 11, [107, 68, 38]); p.rect(0, 8, 2, 9, [168, 116, 63]); p.set(0, 7, [107, 68, 38]);
    p.rect(1, 8, 13, 8, [240, 199, 90]);
    p.line(6, 1, 6, 8, [107, 68, 38]);
    for (const [x, y, r] of [[4.5, 4, 1.8], [7.5, 3, 2.2], [9.5, 5, 1.6], [6, 5.6, 1.6]]) p.ellipse(x, y, r, r, [255, 255, 255]);
    p.rect(6, 0, 8, 1, [91, 182, 236]);
    p.line(14, 6, 14, 10, [210, 164, 106]); p.line(13, 8, 15, 8, [210, 164, 106]);
    p.set(1, 6, [143, 240, 255]); p.set(10, 7, [88, 192, 74]); p.set(11, 7, [88, 192, 74]);
  },
};
// 동물 옷·장식 (0.13)
// 타원 안을 비운다 (고리 모양)
function hole(p, cx, cy, rx, ry) {
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry; if (dx * dx + dy * dy <= 1) p.set(x, y, [0, 0, 0], 0); }
}
Object.assign(ICON_DRAW, {
  hat_straw: (p) => { p.ellipse(8, 10, 7, 2.4, [232, 200, 106]); p.rect(4, 4, 11, 9, [232, 200, 106]); p.rect(4, 7, 11, 8, [216, 58, 58]); p.rect(5, 3, 10, 3, [200, 160, 72]); p.line(1, 10, 14, 10, [200, 160, 72]); },
  ribbon: (p) => { p.ellipse(4.5, 8, 3.5, 3, [244, 126, 170]); p.ellipse(11.5, 8, 3.5, 3, [244, 126, 170]); p.rect(7, 6, 9, 10, [232, 90, 138]); p.line(6, 10, 4, 14, [232, 90, 138]); p.line(10, 10, 12, 14, [232, 90, 138]); p.set(3, 7, [255, 200, 220]); },
  flower_crown: (p) => {
    p.ellipse(8, 9, 6.5, 3.5, [90, 154, 72]); hole(p, 8, 9, 4.5, 2);
    const cs = [[244, 126, 170], [255, 224, 102], [255, 255, 255], [160, 122, 232], [255, 154, 90], [122, 192, 255]];
    [[2, 9], [4, 6], [8, 5], [12, 6], [14, 9], [11, 12], [5, 12]].forEach(([x, y], i) => { p.rect(x - 1, y - 1, x, y, cs[i % cs.length]); });
  },
  party_hat: (p) => {
    for (let y = 2; y <= 14; y++) { const w = Math.floor((y - 2) / 2); p.rect(8 - w, y, 7 + w, y, (((y - 2) / 3) | 0) % 2 ? [255, 224, 102] : [244, 126, 170]); }
    p.ellipse(7.5, 1.5, 1.5, 1.5, [255, 255, 255]); for (const [x, y] of [[6, 9], [9, 12], [8, 6]]) p.set(x, y, [106, 184, 255]);
  },
  crown: (p) => {
    p.rect(2, 8, 13, 13, [242, 194, 48]); for (const x of [2, 7, 12]) p.rect(x, 4, x + 1, 8, [242, 194, 48]); p.rect(4, 6, 5, 8, [242, 194, 48]); p.rect(10, 6, 11, 8, [242, 194, 48]);
    p.rect(2, 13, 13, 13, [200, 154, 24]); p.rect(7, 10, 8, 11, [224, 48, 80]); p.set(4, 11, [90, 150, 240]); p.set(11, 11, [90, 200, 120]); p.set(3, 9, [255, 246, 190]);
  },
  scarf: (p) => { p.rect(1, 4, 14, 7, [216, 58, 58]); p.rect(3, 7, 6, 14, [216, 58, 58]); p.rect(3, 13, 6, 14, [242, 242, 242]); p.rect(1, 4, 14, 4, [240, 100, 96]); p.rect(3, 9, 6, 9, [180, 40, 40]); },
  bowtie: (p) => { for (let x = 0; x < 6; x++) { const h = 1 + ((x * 0.7) | 0); p.rect(1 + x, 8 - h, 1 + x, 7 + h, [58, 106, 224]); p.rect(14 - x, 8 - h, 14 - x, 7 + h, [58, 106, 224]); } p.rect(6, 5, 9, 10, [42, 74, 168]); p.set(3, 6, [140, 176, 255]); },
  cape: (p) => { p.rect(3, 2, 12, 3, [240, 100, 96]); for (let y = 3; y <= 14; y++) { const w = 4 + ((y - 3) >> 1); p.rect(8 - w, y, 7 + w, y, y % 4 === 0 ? [180, 40, 40] : [216, 58, 58]); } p.rect(7, 2, 8, 3, [242, 194, 48]); },
  saddle: (p) => { p.ellipse(8, 8, 6.5, 3.5, [138, 90, 52]); p.rect(3, 4, 5, 7, [100, 64, 36]); p.rect(11, 5, 12, 7, [100, 64, 36]); p.line(3, 10, 3, 14, [100, 64, 36]); p.line(13, 10, 13, 14, [100, 64, 36]); p.rect(2, 13, 4, 14, [242, 194, 48]); p.rect(12, 13, 14, 14, [242, 194, 48]); },
  wings: (p) => { for (let i = 0; i < 4; i++) { p.rect(1 + i, 4 + i * 2, 6, 5 + i * 2, [246, 246, 242]); p.rect(9, 4 + i * 2, 14 - i, 5 + i * 2, [246, 246, 242]); } p.line(1, 4, 6, 4, [200, 210, 220]); p.line(9, 4, 14, 4, [200, 210, 220]); p.rect(7, 6, 8, 11, [210, 200, 190]); },
  boots: (p) => { p.rect(2, 3, 6, 12, [242, 194, 48]); p.rect(2, 12, 8, 14, [242, 194, 48]); p.rect(9, 3, 13, 12, [242, 194, 48]); p.rect(9, 12, 15, 14, [242, 194, 48]); p.rect(2, 3, 6, 3, [255, 230, 140]); p.rect(9, 3, 13, 3, [255, 230, 140]); p.rect(2, 14, 8, 14, [150, 110, 20]); p.rect(9, 14, 15, 14, [150, 110, 20]); },
  socks: (p) => { for (const x of [2, 9]) { p.rect(x, 2, x + 4, 11, [246, 246, 242]); p.rect(x, 11, x + 6, 14, [246, 246, 242]); p.rect(x, 4, x + 4, 5, [216, 58, 58]); p.rect(x, 8, x + 4, 9, [216, 58, 58]); p.rect(x + 5, 12, x + 6, 14, [216, 58, 58]); } },
  melon_hat: (p) => { p.ellipse(8, 10, 7, 4.5, [44, 122, 52]); p.ellipse(8, 9.5, 6, 3.6, [76, 170, 68]); p.ellipse(8, 8, 4.8, 2.4, [232, 74, 90]); for (const [x, y] of [[6, 8], [9, 7], [10, 9], [7, 9]]) p.set(x, y, [30, 30, 30]); for (const x of [4, 8, 12]) p.line(x, 11, x, 13, [44, 122, 52]); },
  star_crown: (p) => { p.rect(2, 8, 13, 13, [35, 42, 106]); for (const x of [2, 7, 12]) p.rect(x, 3, x + 1, 8, [58, 63, 138]); for (const x of [2, 7, 12]) p.set(x, 2, [255, 230, 128]); p.rect(2, 13, 13, 13, [24, 28, 80]); for (const [x, y] of [[4, 10], [10, 11], [7, 10], [12, 9]]) p.set(x, y, [255, 255, 255]); p.rect(7, 11, 8, 12, [255, 240, 160]); },
  halo: (p) => { p.ellipse(8, 7, 7, 3.5, [255, 230, 128]); hole(p, 8, 7, 5, 2); for (const [x, y] of [[1, 2], [14, 3], [3, 12], [13, 12]]) p.set(x, y, [255, 246, 200]); },
  balloons: (p) => { p.line(8, 15, 4, 7, [220, 220, 220]); p.line(8, 15, 8, 6, [220, 220, 220]); p.line(8, 15, 12, 8, [220, 220, 220]); p.ellipse(4, 4.5, 3, 3.5, [240, 90, 106]); p.ellipse(11.5, 5.5, 3, 3.5, [106, 184, 255]); p.ellipse(8, 3, 2.6, 3, [255, 216, 74]); p.set(3, 3, [255, 255, 255]); p.set(10, 4, [255, 255, 255]); },
  butterfly_wings: (p) => { p.ellipse(4, 5, 3.6, 4, [138, 90, 232]); p.ellipse(12, 5, 3.6, 4, [138, 90, 232]); p.ellipse(4.5, 11, 3, 3, [244, 126, 170]); p.ellipse(11.5, 11, 3, 3, [244, 126, 170]); p.rect(7, 3, 8, 13, [58, 42, 74]); p.set(4, 5, [255, 230, 128]); p.set(12, 5, [255, 230, 128]); p.set(4, 11, [255, 255, 255]); p.set(11, 11, [255, 255, 255]); },
  snow_cape: (p) => { p.rect(3, 2, 12, 3, [255, 255, 255]); for (let y = 3; y <= 14; y++) { const w = 4 + ((y - 3) >> 1); p.rect(8 - w, y, 7 + w, y, [154, 208, 255]); } for (const [x, y] of [[5, 6], [10, 8], [7, 11], [3, 12], [12, 12], [8, 5]]) { p.set(x, y, [255, 255, 255]); p.set(x + 1, y, [220, 240, 255]); } },
  gold_boots: (p) => { p.rect(2, 3, 6, 12, [242, 194, 48]); p.rect(2, 12, 8, 14, [242, 194, 48]); p.rect(9, 3, 13, 12, [242, 194, 48]); p.rect(9, 12, 15, 14, [242, 194, 48]); p.rect(2, 3, 6, 3, [255, 246, 190]); p.rect(9, 3, 13, 3, [255, 246, 190]); p.rect(2, 14, 8, 14, [200, 154, 24]); p.rect(9, 14, 15, 14, [200, 154, 24]); for (const [x, y] of [[3, 6], [10, 7], [4, 10], [12, 5]]) p.set(x, y, [255, 255, 230]); },
  laurel: (p) => { for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; const x = 8 + Math.cos(a) * 6, y = 8 + Math.sin(a) * 4; p.rect(Math.round(x) - 1, Math.round(y), Math.round(x), Math.round(y), i % 2 ? [108, 196, 90] : [63, 154, 74]); } for (const [x, y] of [[2, 8], [14, 8], [8, 4], [5, 11], [11, 11]]) p.set(x, y, [242, 194, 48]); p.rect(7, 12, 9, 13, [242, 194, 48]); },
  medal_ribbon: (p) => { p.rect(4, 1, 6, 7, [58, 106, 224]); p.rect(9, 1, 11, 7, [216, 58, 58]); p.ellipse(8, 10.5, 4.2, 4.2, [242, 194, 48]); p.ellipse(8, 10.5, 2.6, 2.6, [200, 154, 24]); p.set(8, 10, [255, 240, 160]); p.set(6, 8, [255, 246, 190]); },
  medal: (p) => { p.rect(5, 0, 7, 6, [58, 106, 224]); p.rect(8, 0, 10, 6, [216, 58, 58]); p.ellipse(7.5, 10, 4.6, 4.6, [242, 194, 48]); p.ellipse(7.5, 10, 3, 3, [200, 154, 24]); p.rect(7, 8, 8, 12, [255, 240, 160]); p.set(5, 7, [255, 250, 210]); },
  star_dust: (p) => { p.rect(5, 6, 10, 14, [200, 220, 255]); p.rect(6, 4, 9, 5, [160, 120, 80]); p.rect(6, 8, 9, 13, [255, 224, 112]); for (const [x, y] of [[2, 2], [13, 3], [3, 9], [12, 10], [7, 10]]) p.set(x, y, [255, 255, 255]); p.set(8, 9, [255, 255, 200]); },
  galaxy_dust: (p) => { p.rect(5, 6, 10, 14, [200, 220, 255]); p.rect(6, 4, 9, 5, [160, 120, 80]); p.rect(6, 8, 9, 13, [106, 44, 154]); p.set(7, 9, [208, 106, 200]); p.set(8, 11, [74, 110, 224]); p.set(6, 12, [255, 255, 255]); for (const [x, y] of [[2, 2], [13, 3], [3, 9], [12, 10]]) p.set(x, y, [216, 168, 255]); },
  honor_monument: (p) => { p.rect(3, 12, 12, 15, [150, 154, 162]); p.rect(6, 7, 9, 12, [200, 200, 210]); p.ellipse(7.5, 5, 4.4, 4.4, [242, 194, 48]); p.ellipse(7.5, 5, 2.6, 2.6, [200, 154, 24]); p.set(7, 4, [255, 246, 190]); p.rect(3, 10, 5, 11, [216, 58, 58]); p.rect(10, 10, 12, 11, [58, 106, 224]); },
  medal_cape: (p) => { p.rect(3, 2, 12, 3, [242, 194, 48]); for (let y = 3; y <= 14; y++) { const w = 4 + ((y - 3) >> 1); p.rect(8 - w, y, 7 + w, y, [36, 48, 122]); } p.rect(1, 14, 14, 14, [242, 194, 48]); p.ellipse(7.5, 8, 2.4, 2.4, [242, 194, 48]); p.set(7, 8, [255, 240, 160]); },
  sakura_crown: (p) => { p.ellipse(8, 9, 6.5, 3, [106, 154, 72]); hole(p, 8, 9, 4.5, 1.5); for (const [x, y] of [[2, 8], [5, 6], [8, 5], [11, 6], [14, 8], [11, 11], [5, 11]]) { p.rect(x - 1, y - 1, x + 1, y + 1, [246, 176, 200]); p.set(x, y, [255, 224, 112]); } },
  flower_lei: (p) => { const c = [[240, 84, 84], [246, 224, 78], [244, 126, 170], [255, 255, 255], [250, 166, 60]]; for (let i = 0; i < 9; i++) { const a = Math.PI * (0.1 + 0.8 * (i / 8)); const x = Math.round(8 - Math.cos(a) * 6), y = Math.round(3 + Math.sin(a) * 9); p.rect(x - 1, y - 1, x, y, c[i % 5]); } },
  acorn_hat: (p) => { p.ellipse(8, 10, 6.5, 3.5, [122, 82, 48]); p.ellipse(8, 8, 5.5, 3, [154, 106, 60]); for (const [x, y] of [[5, 8], [8, 7], [11, 8], [6, 10], [10, 10]]) p.set(x, y, [106, 68, 36]); p.rect(7, 2, 8, 5, [90, 58, 28]); },
  earmuffs: (p) => { for (let x = 3; x <= 12; x++) { const y = 3 + Math.round(Math.abs(x - 7.5) * 0.5); p.set(x, y, [216, 58, 58]); p.set(x, y + 1, [216, 58, 58]); } p.ellipse(3, 10, 2.8, 3.5, [244, 242, 238]); p.ellipse(13, 10, 2.8, 3.5, [244, 242, 238]); p.set(2, 9, [255, 255, 255]); p.set(12, 9, [255, 255, 255]); },
  hall_of_fame: (p) => { p.rect(1, 13, 14, 15, [200, 200, 206]); for (const x of [2, 6, 9, 13]) p.rect(x, 6, x, 12, [236, 234, 228]); p.rect(1, 5, 14, 5, [242, 194, 48]); for (let y = 1; y <= 4; y++) p.rect(8 - (y + 2) * 1.6 | 0, y, 7 + (y + 2) * 1.6 | 0, y, [242, 194, 48]); p.set(7, 9, [255, 240, 160]); p.set(8, 9, [255, 240, 160]); p.rect(7, 10, 8, 12, [200, 154, 24]); },
  bell: (p) => { p.ellipse(8, 4, 6.5, 2.5, [138, 90, 52]); hole(p, 8, 4, 4.5, 1.2); p.ellipse(8, 10, 3.6, 3.6, [242, 194, 48]); p.rect(6, 13, 9, 14, [200, 154, 24]); p.set(8, 11, [90, 60, 20]); p.set(6, 8, [255, 246, 190]); },
});
// 0.26 마을 가게 · 꽃 장식 · 전시장 보상 · 옷 가게 옷
const stall = (p, roof, roof2, sign) => { p.rect(2, 8, 13, 14, [200, 164, 112]); p.rect(2, 14, 13, 15, [138, 96, 56]); for (let x = 1; x <= 14; x++) p.rect(x, 4, x, 7, ((x >> 1) % 2) ? roof : roof2); p.rect(5, 10, 10, 14, [90, 60, 34]); sign(p); };
Object.assign(ICON_DRAW, {
  florist_shop: (p) => stall(p, [240, 120, 160], [255, 255, 255], (q) => { for (const [x, y, c] of [[3, 12, [240, 84, 84]], [11, 12, [246, 224, 78]], [12, 11, [244, 126, 170]], [4, 11, [160, 122, 232]]]) q.set(x, y, c); }),
  cafe_shop: (p) => stall(p, [138, 90, 52], [240, 220, 180], (q) => { q.rect(6, 1, 9, 3, [255, 255, 255]); q.set(10, 2, [255, 255, 255]); q.rect(6, 1, 9, 1, [120, 74, 40]); }),
  tailor_shop: (p) => stall(p, [106, 122, 224], [255, 255, 255], (q) => { q.rect(3, 10, 4, 13, [216, 58, 58]); q.rect(11, 10, 12, 13, [242, 194, 48]); q.line(6, 1, 9, 3, [200, 200, 210]); q.line(9, 1, 6, 3, [200, 200, 210]); }),
  expo_hall: (p) => { p.rect(1, 4, 3, 15, [236, 234, 228]); p.rect(12, 4, 14, 15, [236, 234, 228]); p.rect(0, 2, 15, 4, [242, 194, 48]); p.rect(4, 5, 11, 15, [200, 230, 255]); p.rect(6, 0, 9, 1, [216, 58, 58]); p.set(7, 9, [255, 255, 255]); p.set(9, 11, [255, 255, 255]); },
  lighthouse: (p) => { for (let y = 4; y <= 14; y++) { const w = 2 + ((y - 4) >> 2); p.rect(8 - w, y, 7 + w, y, ((y - 4) >> 1) % 2 ? [216, 58, 58] : [246, 246, 242]); } p.rect(5, 1, 10, 3, [255, 240, 140]); p.rect(6, 0, 9, 0, [60, 60, 70]); p.rect(3, 15, 12, 15, [120, 120, 130]); },
  plaza: (p) => { p.rect(1, 11, 14, 15, [210, 200, 180]); p.rect(6, 4, 9, 11, [150, 150, 160]); p.ellipse(7.5, 3, 3, 2, [120, 190, 240]); for (const [x, y, c] of [[2, 2, [255, 120, 120]], [13, 1, [255, 224, 112]], [12, 6, [140, 200, 255]], [3, 7, [200, 140, 255]]]) { p.set(x, y, c); p.set(x + 1, y, c); p.set(x, y + 1, c); } },
  tulip_bed: (p) => { p.rect(1, 12, 14, 15, [120, 80, 48]); for (const [x, c] of [[2, [240, 84, 84]], [5, [246, 224, 78]], [8, [244, 126, 170]], [11, [160, 122, 232]], [13, [250, 166, 60]]]) { p.line(x, 7, x, 12, [76, 150, 64]); p.rect(x - 1, 4, x + 1, 7, c); p.set(x, 3, c); } },
  sunflower: (p) => { p.line(7, 8, 7, 15, [76, 150, 64]); p.rect(8, 11, 10, 12, [90, 170, 72]); p.ellipse(7.5, 5, 5, 5, [250, 210, 40]); p.ellipse(7.5, 5, 2.4, 2.4, [110, 70, 30]); p.set(7, 4, [150, 100, 50]); },
  flower_cart: (p) => { p.rect(2, 8, 13, 11, [170, 120, 70]); p.ellipse(4, 13, 2, 2, [80, 60, 40]); p.ellipse(11, 13, 2, 2, [80, 60, 40]); p.line(13, 9, 15, 6, [120, 80, 48]); for (const [x, y, c] of [[3, 6, [240, 84, 84]], [5, 5, [246, 224, 78]], [7, 6, [244, 126, 170]], [9, 5, [255, 255, 255]], [11, 6, [160, 122, 232]], [4, 7, [90, 170, 72]], [10, 7, [90, 170, 72]]]) p.rect(x, y, x + 1, y + 1, c); },
  expo_statue: (p) => { p.rect(3, 12, 12, 15, [150, 154, 162]); p.rect(6, 9, 9, 12, [200, 200, 210]); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i / 5) * Math.PI * 2; p.line(7.5, 5, Math.round(7.5 + Math.cos(a) * 4.5), Math.round(5 + Math.sin(a) * 4.5), [242, 194, 48]); } p.ellipse(7.5, 5, 2, 2, [255, 224, 112]); },
  expo_arch: (p) => { p.rect(1, 5, 3, 15, [242, 194, 48]); p.rect(12, 5, 14, 15, [242, 194, 48]); for (let x = 1; x <= 14; x++) { const y = Math.round(5 - Math.sin(((x - 1) / 13) * Math.PI) * 4); p.rect(x, y, x, y + 1, [242, 194, 48]); } p.set(7, 2, [255, 246, 190]); p.set(2, 8, [255, 246, 190]); },
  beret: (p) => { p.ellipse(8, 9, 7, 3.5, [200, 60, 70]); p.ellipse(7, 7.5, 5.5, 3, [220, 80, 90]); p.rect(7, 3, 8, 4, [150, 40, 50]); },
  pearl_necklace: (p) => { for (let i = 0; i < 11; i++) { const a = Math.PI * (0.05 + 0.9 * (i / 10)); const x = Math.round(8 - Math.cos(a) * 6), y = Math.round(3 + Math.sin(a) * 9); p.rect(x, y, x + 1, y + 1, [246, 242, 236]); p.set(x, y, [255, 255, 255]); } },
  knit_vest: (p) => { p.rect(3, 3, 12, 14, [230, 170, 90]); hole(p, 7.5, 3, 2, 3); for (let y = 5; y <= 13; y += 3) for (let x = 4; x <= 11; x += 2) p.set(x, y, [200, 130, 60]); p.rect(3, 14, 12, 14, [190, 120, 60]); },
  tulip_hat: (p) => { p.rect(3, 11, 12, 13, [90, 170, 72]); p.ellipse(7.5, 7, 4.5, 4.5, [244, 106, 140]); p.rect(5, 2, 6, 5, [244, 106, 140]); p.rect(9, 2, 10, 5, [244, 106, 140]); p.set(7, 6, [255, 190, 210]); },
  sunglasses: (p) => { p.line(1, 7, 14, 7, [40, 40, 48]); p.rect(2, 7, 6, 10, [30, 30, 40]); p.rect(9, 7, 13, 10, [30, 30, 40]); p.set(3, 8, [120, 160, 220]); p.set(10, 8, [120, 160, 220]); },
  leaf_scarf: (p) => { p.rect(1, 4, 14, 7, [216, 120, 48]); p.rect(3, 7, 6, 14, [216, 120, 48]); for (const [x, y] of [[2, 5], [6, 6], [10, 5], [13, 6], [4, 10], [5, 13]]) p.set(x, y, [240, 190, 60]); p.rect(1, 4, 14, 4, [190, 80, 40]); },
  pompom_beanie: (p) => { p.ellipse(8, 9, 6, 5, [90, 140, 220]); p.rect(2, 11, 13, 13, [240, 240, 240]); p.ellipse(8, 3, 2.4, 2.4, [255, 255, 255]); for (const x of [4, 7, 10]) p.line(x, 6, x, 10, [70, 110, 190]); },
  expo_rosette: (p) => { p.rect(5, 9, 7, 15, [58, 106, 224]); p.rect(8, 9, 10, 15, [216, 58, 58]); p.ellipse(7.5, 6, 5, 5, [242, 194, 48]); p.ellipse(7.5, 6, 3, 3, [255, 224, 112]); p.set(7, 5, [255, 255, 230]); },
});
// 0.23 행사별 기념 트로피 아이콘: 받침·컵은 같고, 컵 색·리본과 꼭대기 그림이 다르다
function evTrophy(p, cup, ribbon, top) {
  p.rect(3, 13, 12, 15, [150, 104, 60]); p.rect(6, 11, 9, 12, [200, 200, 210]); p.rect(7, 10, 8, 10, [220, 222, 232]);
  for (let y = 5; y <= 9; y++) { const w = 3 - ((y - 5) >> 1); p.rect(8 - w - 1, y, 7 + w + 1, y, cup); }
  p.rect(2, 6, 3, 7, cup); p.rect(12, 6, 13, 7, cup);
  p.rect(6, 13, 9, 14, ribbon);
  top(p);
}
const EVT_ICON = {
  newyear: [[200, 48, 64], [242, 195, 58], (p) => { p.rect(5, 0, 5, 4, [90, 160, 74]); p.rect(7, 0, 8, 4, [90, 160, 74]); p.rect(10, 1, 10, 4, [90, 160, 74]); p.set(5, 0, [216, 232, 176]); p.set(10, 1, [216, 232, 176]); }],
  valentine: [[244, 166, 192], [208, 40, 72], (p) => { p.rect(5, 1, 6, 2, [224, 40, 74]); p.rect(9, 1, 10, 2, [224, 40, 74]); p.rect(5, 2, 10, 3, [224, 40, 74]); p.rect(6, 4, 9, 4, [224, 40, 74]); p.rect(7, 5, 8, 5, [224, 40, 74]); }],
  sakura: [[248, 200, 216], [224, 120, 152], (p) => { for (const [x, y] of [[7, 0], [8, 0], [5, 2], [10, 2], [6, 4], [9, 4]]) p.set(x, y, [246, 176, 200]); p.rect(6, 1, 9, 3, [250, 198, 216]); p.rect(7, 2, 8, 2, [255, 224, 112]); }],
  children: [[122, 200, 240], [242, 195, 58], (p) => { p.rect(3, 0, 5, 2, [240, 80, 80]); p.rect(10, 0, 12, 2, [90, 160, 240]); p.rect(7, 1, 8, 3, [242, 195, 58]); p.set(4, 3, [240, 240, 240]); p.set(11, 3, [240, 240, 240]); p.set(7, 4, [240, 240, 240]); }],
  summerfest: [[58, 144, 216], [240, 138, 48], (p) => { p.ellipse(7.5, 2.5, 2.4, 2.4, [255, 255, 255]); p.rect(6, 0, 7, 4, [240, 80, 80]); p.rect(9, 1, 9, 4, [242, 195, 58]); }],
  chuseok: [[224, 176, 64], [138, 58, 138], (p) => { p.ellipse(7.5, 2.5, 3, 2.6, [255, 240, 160]); p.set(7, 2, [220, 210, 170]); p.set(8, 3, [220, 210, 170]); }],
  halloween: [[122, 74, 184], [42, 32, 48], (p) => { p.ellipse(7.5, 2.8, 3.2, 2.2, [240, 138, 48]); p.set(6, 2, [255, 224, 112]); p.set(9, 2, [255, 224, 112]); p.rect(6, 4, 9, 4, [255, 224, 112]); p.set(7, 0, [74, 122, 48]); }],
  christmas: [[46, 138, 74], [208, 40, 56], (p) => { p.set(7, 0, [255, 224, 112]); p.rect(6, 1, 8, 1, [42, 122, 58]); p.rect(5, 2, 9, 2, [42, 122, 58]); p.rect(4, 3, 10, 4, [42, 122, 58]); p.set(6, 3, [240, 64, 64]); p.set(9, 4, [242, 195, 58]); }],
};
for (const k in EVT_ICON) { const [c, r, t] = EVT_ICON[k]; ICON_DRAW['trophy_' + k] = (p) => evTrophy(p, c, r, t); }
for (const k in WOOLC) ICON_DRAW[k] = (p) => wool(p, WOOLC[k]);
for (const m of MUTANTS) ICON_DRAW['wool_' + m.k.toLowerCase()] = (p) => { wool(p, mutantBase(m)); mutantPaint(p, m); };

function bucket(p, fillc) {
  for (let y = 5; y <= 13; y++) { const i = (y - 5) >> 2; p.rect(3 + i, y, 12 - i, y, [150, 154, 162]); }
  p.rect(3, 5, 12, 5, [190, 194, 200]);
  if (fillc) p.rect(4, 5, 11, 6, fillc);
  p.line(3, 5, 5, 2, [120, 124, 130]); p.line(5, 2, 10, 2, [120, 124, 130]); p.line(10, 2, 12, 5, [120, 124, 130]);
}
// 개 얼굴 아이콘 (16×16)
function dogFace(p, main, light, ears) {
  if (ears === 'up') { p.rect(3, 1, 5, 4, main); p.rect(10, 1, 12, 4, main); p.set(4, 3, [240, 170, 170]); p.set(11, 3, [240, 170, 170]); }
  else if (ears === 'big') { p.rect(2, 0, 5, 5, main); p.rect(10, 0, 13, 5, main); p.rect(3, 2, 4, 4, [240, 170, 170]); p.rect(11, 2, 12, 4, [240, 170, 170]); }
  else if (ears === 'fold') { p.rect(2, 3, 5, 5, main); p.rect(10, 3, 13, 5, main); p.rect(2, 5, 3, 6, main); p.rect(12, 5, 13, 6, main); }
  else { p.rect(1, 4, 3, 10, main); p.rect(12, 4, 14, 10, main); }
  p.rect(3, 4, 12, 12, main);
  p.rect(5, 9, 10, 14, light); p.rect(4, 10, 11, 13, light);
  if (ears === 'fold') p.rect(7, 4, 8, 9, light);
  p.rect(5, 7, 5, 7, [26, 20, 22]); p.rect(10, 7, 10, 7, [26, 20, 22]);
  p.rect(7, 10, 8, 11, [26, 20, 22]);
  p.set(7, 13, [232, 120, 140]); p.set(8, 13, [232, 120, 140]);
}
// 물고기: 왼쪽을 보는 몸통 + 꼬리
function fishIcon(p, main, belly, big = 0, low = 0) {
  const cy = 8 - low;
  p.ellipse(7.5, cy, 5.5 + big * 0.6, 3.2 + big * 0.5, main);
  p.ellipse(7, cy + 1.4, 4.4, 1.4, belly);
  p.rect(12, cy - 3, 14, cy + 3, main); p.rect(14, cy - 4, 15, cy - 2, main); p.rect(14, cy + 2, 15, cy + 4, main);
  p.rect(13, cy - 1, 13, cy + 1, belly);
  p.set(4, cy - 1, [20, 20, 24]); p.set(3, cy - 1, [250, 250, 250]);
  p.line(6, cy - 3 - big, 9, cy - 3 - big, [Math.max(0, main[0] - 40), Math.max(0, main[1] - 40), Math.max(0, main[2] - 40)]);
}
function plate(p) { p.ellipse(8, 12, 7.5, 3, [236, 236, 230]); p.ellipse(8, 12, 5.5, 1.8, [214, 214, 208]); }
function bowl(p, soup) {
  for (let y = 7; y <= 13; y++) { const w = y < 10 ? 7 : 7 - (y - 9); p.rect(8 - w, y, 7 + w, y, [236, 236, 230]); }
  p.rect(2, 13, 13, 14, [200, 200, 194]);
  p.ellipse(8, 7, 6, 1.6, soup);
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
    const paint = (f) => { for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4; if (img.data[i + 3]) { const cc = f(x, y); if (cc) { img.data[i] = cc[0]; img.data[i + 1] = cc[1]; img.data[i + 2] = cc[2]; } } } };
    if (p.__bands) { const cs = p.__bands, n = cs.length; paint((x, y) => cs[Math.min(n - 1, ((y * n) / S) | 0)]); } // 무지개·노을·오로라·불꽃: 띠로 다시 칠하기
    if (p.__galaxy) { const cs = p.__galaxy; paint((x, y) => (Math.abs(y - x * 0.7 - 2) < 2.2 ? cs[2 + ((x >> 2) % 2)] : null)); } // 은하수: 비스듬한 빛 띠
    if (p.__stars) { // 별빛·은하수: 반짝이는 점
      const r = rng(id.length * 7), col = p.__galaxy ? [255, 255, 255] : [255, 236, 140];
      paint(() => (r() < 0.16 ? col : null));
    }
    if (p.__gem) { const r = rng(id.length * 13); paint(() => (r() < 0.07 ? [255, 255, 255] : null)); } // 보석·금속: 하얗게 빛나는 점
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
  let base = id, mu = null;
  const u = id.lastIndexOf('_');
  if (u > 0 && BY_VARIANT[id.slice(u + 1)]) { base = id.slice(0, u); mu = BY_VARIANT[id.slice(u + 1)]; }
  const d = PRODUCT_DRAW[base];
  if (!d) return null;
  return (p) => {
    d[0](p, mu ? mutantBase(mu) : d[1]);
    if (mu) mutantPaint(p, mu);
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
  const [top, side, half] = ICON_TILES[id];
  const tile = (t) => [(t % 16) * S, ((t / 16) | 0) * S];
  const [tx, ty] = tile(top), [sx, sy] = tile(side);
  // 윗면
  const sh = half ? S / 2 : S, oy = half ? S / 2 : 0;
  ctx.save(); ctx.setTransform(0.9, 0.45, -0.9, 0.45, 16, 2 + oy); ctx.drawImage(atlas, tx, ty, S, S, 0, 0, S, S); ctx.restore();
  // 왼쪽
  ctx.save(); ctx.setTransform(0.9, 0.45, 0, 1, 1.6, 9.2 + oy); ctx.drawImage(atlas, sx, sy, S, sh, 0, 0, S, sh);
  ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(0, 0, S, sh); ctx.restore();
  // 오른쪽
  ctx.save(); ctx.setTransform(0.9, -0.45, 0, 1, 16, 16.4 + oy); ctx.drawImage(atlas, sx, sy, S, sh, 0, 0, S, sh);
  ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(0, 0, S, sh); ctx.restore();
}
