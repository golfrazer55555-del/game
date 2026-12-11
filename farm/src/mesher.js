// 청크 메시 만들기 (three.js 없이 배열만 만든다 → 테스트 가능)
import { WORLD } from './config.js';
import { B, BLOCKS, T } from './blocks.js';

const { CHUNK } = WORLD;
const ATLAS = 16;            // 한 줄 타일 수
const TS = 1 / ATLAS;
const INSET = 0.5 / 256;

const SHADE = { px: 0.8, nx: 0.8, pz: 0.68, nz: 0.68, py: 1.0, ny: 0.52 };
const AO = [0.5, 0.68, 0.84, 1];

// 면 정의: n=법선, u/v=면 위의 두 축, corners=단위 정육면체 꼭짓점
const FACES = [
  { k: 'px', n: [1, 0, 0], u: 2, v: 1, corners: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
  { k: 'nx', n: [-1, 0, 0], u: 2, v: 1, corners: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]] },
  { k: 'py', n: [0, 1, 0], u: 0, v: 2, corners: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]] },
  { k: 'ny', n: [0, -1, 0], u: 0, v: 2, corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { k: 'pz', n: [0, 0, 1], u: 0, v: 1, corners: [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]] },
  { k: 'nz', n: [0, 0, -1], u: 0, v: 1, corners: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]] },
];
// 감김 방향을 법선에 맞춰 바로잡는다 (실수 방지)
for (const f of FACES) {
  const [a, b, c] = f.corners;
  const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  if (cr[0] * f.n[0] + cr[1] * f.n[1] + cr[2] * f.n[2] < 0) f.corners.reverse();
}
export { FACES };

const LEAFY = (id) => id === B.LEAVES || id === B.APPLE_LEAVES;
const CROP_TILE = { wheat: T.WHEAT, carrot: T.CARROT, clover: T.CLOVER, pea: T.PEA, cabbage: T.CABBAGE, watermelon: T.WATERMELON, corn: T.CORN, sweetpotato: T.SWEETPOTATO, napa: T.NAPA, spinach: T.SPINACH, radish: T.RADISH };

function tileUV(tile, u, v) {
  const tx = tile % ATLAS, ty = (tile / ATLAS) | 0;
  const uu = (tx + u) * TS, vv = 1 - (ty + 1 - v) * TS;
  return [uu + (u < 0.5 ? INSET : -INSET), vv + (v < 0.5 ? INSET : -INSET)];
}

class Buf {
  constructor() { this.pos = []; this.uv = []; this.col = []; this.idx = []; this.n = 0; }
  quad(p, uv, c, flip) {
    const b = this.n;
    for (let i = 0; i < 4; i++) {
      this.pos.push(p[i][0], p[i][1], p[i][2]);
      this.uv.push(uv[i][0], uv[i][1]);
      this.col.push(c[i], c[i], c[i]);
    }
    if (flip) this.idx.push(b + 1, b + 2, b + 3, b + 1, b + 3, b);
    else this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    this.n += 4;
  }
}

// 장식이 바라보는 쪽 (0~3, 90도씩): 놓을 때 고른 쪽. 예전에 놓은 것은
// 아치·풍차만 앞뒤(z)에 울타리나 벽이 있으면 그 줄을 따라 돌려 세운다
export function decorFacing(world, x, y, z, kind) {
  const f = world.facingAt ? world.facingAt(x, y, z) : null;
  if (f !== null) return f;
  if (kind !== 'arch' && kind !== 'windmill') return 0;
  const side = (dz) => { const n = world.get(x, y, z + dz); return n === B.FENCE || BLOCKS[n].solid; };
  return side(1) || side(-1) ? 1 : 0;
}

// 반환: { solid: Buf, cross: Buf, water: Buf, glow: Buf }  (좌표는 청크 기준)
// glow: 밤에도 어두워지지 않는 것 (랜턴)
export function meshChunk(world, cx, cy, cz) {
  const solid = new Buf(), cross = new Buf(), wbuf = new Buf(), glow = new Buf();
  const decor = []; // 장식물: [x, y, z, 모양, 방향] (세계 좌표, decor.js가 그린다)
  const ox = cx * CHUNK, oy = cy * CHUNK, oz = cz * CHUNK;
  const get = (x, y, z) => world.get(x, y, z);
  const opaq = (x, y, z) => BLOCKS[get(x, y, z)].opaque ? 1 : 0;

  for (let y = 0; y < CHUNK; y++) for (let z = 0; z < CHUNK; z++) for (let x = 0; x < CHUNK; x++) {
    const wx = ox + x, wy = oy + y, wz = oz + z;
    const id = get(wx, wy, wz);
    if (id === B.AIR) continue;
    const bd = BLOCKS[id];
    if (bd.shape === 'cube') cube(solid, world, id, bd, wx, wy, wz, x, y, z, get, opaq);
    else if (bd.shape === 'cross') plant(cross, world, id, bd, wx, wy, wz, x, y, z);
    else if (bd.shape === 'fence') fence(solid, get, wx, wy, wz, x, y, z);
    else if (bd.shape === 'trough') trough(solid, world, wx, wy, wz, x, y, z);
    else if (bd.shape === 'bed') box(solid, x, y, z, x + 1, y + 9 / 16, z + 1, bd.tiles);
    else if (bd.shape === 'water') water(wbuf, get, wx, wy, wz, x, y, z);
    else if (bd.shape === 'slab') box(solid, x, y, z, x + 1, y + 0.5, z + 1, bd.tiles);
    else if (bd.shape === 'door') door(solid, get, bd, wx, wy, wz, x, y, z);
    else if (bd.shape === 'model') {
      if (bd.decor) decor.push([wx, wy, wz, bd.decor, decorFacing(world, wx, wy, wz, bd.decor)]);
      for (const [x0, y0, z0, x1, y1, z1, t] of bd.boxes) box(bd.glow ? glow : solid, x + x0 / 16, y + y0 / 16, z + z0 / 16, x + x1 / 16, y + y1 / 16, z + z1 / 16, t);
      if (bd.plant !== undefined) smallPlant(cross, bd.plant, x, y + 6 / 16, z, 0.6);
    }
  }
  return { solid, cross, water: wbuf, glow, decor };
}

// 문이 어느 쪽으로 서 있는가: 양옆(x)이 막혀 있으면 x를 따라, 앞뒤(z)가 막혀 있으면 z를 따라
export function doorAxis(get, wx, wy, wz) {
  const isDoor = (id) => BLOCKS[id].shape === 'door';
  const by = isDoor(get(wx, wy - 1, wz)) ? wy - 1 : wy;
  const wall = (x, z) => { const id = get(x, by, z); return BLOCKS[id].solid && !isDoor(id); };
  const wx2 = wall(wx - 1, wz) || wall(wx + 1, wz), wz2 = wall(wx, wz - 1) || wall(wx, wz + 1);
  return wz2 && !wx2 ? 'z' : 'x';
}

function door(buf, get, bd, wx, wy, wz, x, y, z) {
  const top = BLOCKS[get(wx, wy - 1, wz)].shape === 'door';
  const tile = bd.tiles[top ? 1 : 0];
  const axis = doorAxis(get, wx, wy, wz);
  const a = 6.5 / 16, b = 9.5 / 16, t = 3 / 16;
  if (!bd.open) {
    if (axis === 'x') box(buf, x, y, z + a, x + 1, y + 1, z + b, tile);
    else box(buf, x + a, y, z, x + b, y + 1, z + 1, tile);
  } else if (axis === 'x') box(buf, x, y, z, x + t, y + 1, z + 1, tile); // 열리면 옆으로 젖혀진다
  else box(buf, x, y, z, x + 1, y + 1, z + t, tile);
}

// 화분 속 작은 꽃
function smallPlant(buf, tile, x, y, z, h) {
  const a = 0.28, b = 0.72;
  const col = [0.8, 1, 1, 0.8];
  const uv = [tileUV(tile, 0, 0), tileUV(tile, 0, 1), tileUV(tile, 1, 1), tileUV(tile, 1, 0)];
  buf.quad([[x + a, y, z + a], [x + a, y + h, z + a], [x + b, y + h, z + b], [x + b, y, z + b]], uv, col, false);
  buf.quad([[x + a, y, z + b], [x + a, y + h, z + b], [x + b, y + h, z + a], [x + b, y, z + a]], uv, col, false);
}

// 물: 물끼리나 가려진 면은 그리지 않고, 맨 위는 조금 낮게
function water(buf, get, wx, wy, wz, x, y, z) {
  const top = get(wx, wy + 1, wz) === B.WATER || BLOCKS[B.WATER].solid ? 1 : 0.86; // 겨울 얼음은 꽉 찬다
  for (const f of FACES) {
    const nb = get(wx + f.n[0], wy + f.n[1], wz + f.n[2]);
    if (nb === B.WATER || (BLOCKS[nb].opaque && f.k !== 'py')) continue;
    const pos = [], uv = [];
    for (const c of f.corners) {
      pos.push([x + c[0], y + (c[1] ? top : 0), z + c[2]]);
      uv.push(tileUV(T.WATER, c[f.u === 1 ? f.v : f.u], c[f.v]));
    }
    const s = SHADE[f.k];
    buf.quad(pos, uv, [s, s, s, s], false);
  }
}

function cube(buf, world, id, bd, wx, wy, wz, x, y, z, get, opaq) {
  for (const f of FACES) {
    const nx = wx + f.n[0], ny = wy + f.n[1], nz = wz + f.n[2];
    const nb = get(nx, ny, nz);
    if (BLOCKS[nb].opaque) continue;
    if (!bd.opaque && (nb === id || (LEAFY(id) && LEAFY(nb)))) continue; // 잎끼리 맞닿은 면
    const tile = f.k === 'py' ? bd.tiles[0] : f.k === 'ny' ? bd.tiles[2] : bd.tiles[1];
    const pos = [], uv = [], col = [];
    const ao = [];
    for (const c of f.corners) {
      pos.push([x + c[0], y + c[1], z + c[2]]);
      const uvp = tileUV(tile, f.u === 2 ? (f.n[0] > 0 ? 1 - c[2] : c[2]) : (f.n[2] < 0 ? 1 - c[0] : c[0]), c[f.v]);
      uv.push(uvp);
      // 꼭짓점 그늘(AO)
      const su = c[f.u] ? 1 : -1, sv = c[f.v] ? 1 : -1;
      const d = [0, 0, 0], e = [0, 0, 0];
      d[f.u] = su; e[f.v] = sv;
      const s1 = opaq(nx + d[0], ny + d[1], nz + d[2]);
      const s2 = opaq(nx + e[0], ny + e[1], nz + e[2]);
      const cc = opaq(nx + d[0] + e[0], ny + d[1] + e[1], nz + d[2] + e[2]);
      const a = s1 && s2 ? 0 : 3 - (s1 + s2 + cc);
      ao.push(a);
      col.push(AO[a] * SHADE[f.k]);
    }
    buf.quad(pos, uv, col, ao[0] + ao[2] < ao[1] + ao[3]);
  }
}

function plant(buf, world, id, bd, wx, wy, wz, x, y, z) {
  let tile = bd.tiles ? bd.tiles[0] : 0;
  if (id === B.CROP) {
    const c = world.crops.get(world.idx(wx, wy, wz));
    if (!c) return;
    tile = CROP_TILE[c.kind] + c.stage;
  }
  // 위치마다 살짝 흔들어 자연스럽게
  const j = ((wx * 7 + wz * 13) % 5) * 0.02;
  const a = 0.15 + j, b = 0.85 - j;
  const h = 0.98;
  const col = [0.78, 1, 1, 0.78];
  const uv = [tileUV(tile, 0, 0), tileUV(tile, 0, 1), tileUV(tile, 1, 1), tileUV(tile, 1, 0)];
  buf.quad([[x + a, y, z + a], [x + a, y + h, z + a], [x + b, y + h, z + b], [x + b, y, z + b]], uv, col, false);
  buf.quad([[x + a, y, z + b], [x + a, y + h, z + b], [x + b, y + h, z + a], [x + b, y, z + a]], uv, col, false);
}

function connects(id) { return id === B.FENCE || BLOCKS[id].opaque; }

function fence(buf, get, wx, wy, wz, x, y, z) {
  const p = 6 / 16, q = 10 / 16;
  box(buf, x + p, y, z + p, x + q, y + 1, z + q);
  const rails = [[0.38, 0.56], [0.75, 0.93]];
  const r0 = 7 / 16, r1 = 9 / 16;
  if (connects(get(wx + 1, wy, wz))) for (const [a, b] of rails) box(buf, x + q, y + a, z + r0, x + 1, y + b, z + r1);
  if (connects(get(wx - 1, wy, wz))) for (const [a, b] of rails) box(buf, x, y + a, z + r0, x + p, y + b, z + r1);
  if (connects(get(wx, wy, wz + 1))) for (const [a, b] of rails) box(buf, x + r0, y + a, z + q, x + r1, y + b, z + 1);
  if (connects(get(wx, wy, wz - 1))) for (const [a, b] of rails) box(buf, x + r0, y + a, z, x + r1, y + b, z + p);
}

// tile: 타일 번호 하나, 또는 [윗면, 옆면, 아랫면]
function box(buf, x0, y0, z0, x1, y1, z1, tile = T.FENCE) {
  const tiles = Array.isArray(tile) ? tile : [tile, tile, tile];
  const lo = [x0, y0, z0], hi = [x1, y1, z1];
  for (const f of FACES) {
    const pos = [], uv = [];
    for (const c of f.corners) {
      const pt = [c[0] ? hi[0] : lo[0], c[1] ? hi[1] : lo[1], c[2] ? hi[2] : lo[2]];
      pos.push(pt);
      const fu = pt[f.u] - Math.floor(lo[f.u]), fv = pt[f.v] - Math.floor(lo[f.v]);
      const t = f.k === 'py' ? tiles[0] : f.k === 'ny' ? tiles[2] : tiles[1];
      uv.push(tileUV(t, Math.min(1, Math.max(0, fu)), Math.min(1, Math.max(0, fv))));
    }
    const s = SHADE[f.k];
    buf.quad(pos, uv, [s, s, s, s], false);
  }
}

const PILE = { wheat: T.HAY, seed_wheat: T.HAY, carrot: T.CARROT_PILE, clover: T.CLOVER_PILE, apple: T.APPLE_PILE, bread: T.BREAD_PILE };

function trough(buf, world, wx, wy, wz, x, y, z) {
  const w = 2 / 16, h = 0.5;
  box(buf, x, y, z, x + 1, y + 2 / 16, z + 1, T.TROUGH);
  box(buf, x, y, z, x + 1, y + h, z + w, T.TROUGH);
  box(buf, x, y, z + 1 - w, x + 1, y + h, z + 1, T.TROUGH);
  box(buf, x, y, z + w, x + w, y + h, z + 1 - w, T.TROUGH);
  box(buf, x + 1 - w, y, z + w, x + 1, y + h, z + 1 - w, T.TROUGH);
  const t = world.troughs.get(world.idx(wx, wy, wz));
  if (!t) return;
  let total = 0, top = null, topN = 0;
  for (const k in t) { total += t[k]; if (t[k] > topN) { topN = t[k]; top = k; } }
  if (!total) return;
  const lv = 0.24 + 0.2 * Math.min(1, total / 64); // 조금만 들어 있어도 보이게
  box(buf, x + w, y + 2 / 16, z + w, x + 1 - w, y + lv, z + 1 - w, PILE[top] ?? T.HAY);
}
