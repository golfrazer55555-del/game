// 하늘섬 생성
import { B } from './blocks.js';
import { fbm2, rng } from './util.js';
import { ISLAND_SHOP } from './config.js';

// kind 'step'은 이름 없는 징검돌 (나침반·안내에 나오지 않는다)
export const ISLANDS = [
  { id: 'home', name: '고향섬', cx: 64, cz: 64, r: 11, top: 30, hill: 1, kind: 'home' },
  { id: 'meadow', name: '초원섬', cx: 98, cz: 61, r: 10, top: 32, hill: 3, kind: 'meadow' },
  { id: 'forest', name: '숲섬', cx: 57, cz: 29, r: 12, top: 28, hill: 3, kind: 'forest' },
  { id: 'rock', name: '바위섬', cx: 29, cz: 82, r: 9, top: 34, hill: 4, kind: 'rock' },
  { id: 'step', name: '징검돌', cx: 46, cz: 73, r: 3, top: 31, hill: 0, kind: 'step' },
  // 두 번째 업데이트에서 늘어난 섬 (예전 저장 파일에는 addIslands로 더한다)
  { id: 'orchard', name: '과수원섬', cx: 93, cz: 30, r: 9, top: 31, hill: 2, kind: 'orchard', v: 2 },
  { id: 'pond', name: '연못섬', cx: 66, cz: 99, r: 10, top: 29, hill: 1, kind: 'pond', v: 2 },
  { id: 'hill', name: '언덕섬', cx: 25, cz: 45, r: 9, top: 33, hill: 4, kind: 'hill', v: 2 },
  { id: 'step2', name: '징검돌', cx: 44, cz: 54, r: 3, top: 31, hill: 0, kind: 'step', v: 2 },
];
export const WORLD_VERSION = 2;

// 섬마다 나오는 문구
export const ISLAND_SUB = {
  home: '나의 목장', meadow: '야생 양이 사는 들판', forest: '야생 소와 당근이 있는 숲', rock: '야생 닭이 사는 바위섬',
  orchard: '사과나무와 야생 돼지', pond: '연못과 야생 오리', hill: '꽃이 핀 언덕과 야생 토끼',
};

// 구름 정류장에서 띄운 섬. list: [{ id, kind, cx, cz, top }] (저장 파일에 들어간다)
export function extraIsland(e, n) {
  const k = ISLAND_SHOP.KINDS[e.kind] || ISLAND_SHOP.KINDS.field;
  return { id: e.id, name: k.name + (n > 1 ? ' ' + n : ''), cx: e.cx, cz: e.cz, r: e.r || ISLAND_SHOP.R, top: e.top, hill: e.kind === 'field' ? 1 : 2, kind: e.kind, extra: true };
}
export function setExtraIslands(list) {
  for (let i = ISLANDS.length - 1; i >= 0; i--) if (ISLANDS[i].extra) { delete ISLAND_SUB[ISLANDS[i].id]; ISLANDS.splice(i, 1); }
  const count = {};
  for (const e of list) {
    count[e.kind] = (count[e.kind] || 0) + 1;
    const is = extraIsland(e, count[e.kind]);
    ISLANDS.push(is);
    ISLAND_SUB[is.id] = { field: '내가 띄운 들판', flower: '꽃밭과 야생 토끼', lake: '호수와 야생 오리', grove: '숲과 야생 돼지' }[e.kind] || '';
  }
}
// 새 섬을 세계에 만든다 (빈 칸에만 블록을 놓는다)
export function raiseIsland(world, e, seed = 20261204) {
  const is = ISLANDS.find((i) => i.id === e.id) || extraIsland(e, 1);
  carve(world, is, seed, true);
  decorate(world, is, rng(seed + is.cx * 31 + is.cz));
  return is;
}

// 띄운 섬 넓히기: 반지름 e.r 안의 빈 하늘에만 평평한 땅을 더한다.
// 원래 땅·지은 것·다리·다른 섬이 있는 기둥은 건드리지 않는다. 늘어난 칸 수
export function expandIsland(world, e, seed = 20261204) {
  const r = e.r || ISLAND_SHOP.R, top = e.top;
  const s = seed + e.cx * 13 + e.cz * 7;
  const rand = rng(s + r * 101);
  const R = Math.ceil(r * 1.15);
  const flowerP = e.kind === 'flower' ? 0.25 : 0.01, grassP = e.kind === 'field' ? 0.03 : 0.07;
  let n = 0;
  for (let x = e.cx - R; x <= e.cx + R; x++) for (let z = e.cz - R; z <= e.cz + R; z++) {
    if (!world.inside(x, top, z)) continue;
    const d = Math.hypot(x - e.cx, z - e.cz) / r + (fbm2(x * 0.16, z * 0.16, s + 9) - 0.5) * 0.22;
    if (d >= 1) continue;
    const t = 1 - d;
    const depth = Math.round(3 + Math.pow(t, 0.8) * r * 0.45 * (0.6 + 0.6 * fbm2(x * 0.3, z * 0.3, s + 3)));
    let empty = true;
    for (let y = Math.max(0, top - depth - 2); y <= top + 3 && empty; y++) if (world.get(x, y, z) !== B.AIR) empty = false;
    if (!empty) continue;
    for (let y = Math.max(1, top - depth); y <= top; y++) world.set(x, y, z, y === top ? B.GRASS : y > top - 3 ? B.DIRT : B.STONE);
    const v = rand();
    if (v < flowerP) world.set(x, top + 1, z, B.FLOWER);
    else if (v < flowerP + grassP) world.set(x, top + 1, z, B.TALLGRASS);
    n++;
  }
  return n;
}

export function islandAt(x, z) {
  let best = null, bd = Infinity;
  for (const is of ISLANDS) {
    const d = Math.hypot(x - is.cx, z - is.cz) / is.r;
    if (d < 1.3 && d < bd) { bd = d; best = is; }
  }
  return best;
}

export function generate(world, seed = 1234) {
  const r = rng(seed);
  for (const is of ISLANDS) carve(world, is, seed);
  for (const is of ISLANDS) decorate(world, is, r);

  // 출하 상자와 게시판
  const home = ISLANDS[0];
  const bx = home.cx + 3, bz = home.cz - 3;
  world.set(bx, world.topY(bx, bz) + 1, bz, B.SHIPBOX);
  placeBoard(world);

  const sx = home.cx, sz = home.cz + 2;
  return { spawn: [sx + 0.5, world.topY(sx, sz) + 1, sz + 0.5], shipbox: [bx, world.topY(bx, bz), bz] };
}

// 예전 세계에 새 섬을 더한다. 빈 칸에만 블록을 놓아 플레이어가 지은 것은 건드리지 않는다
// avoid: 게시판을 놓지 않을 자리 (플레이어가 서 있는 곳 등) [[x,y,z], ...]
export function addIslands(world, fromVersion, seed = 20261204, avoid = []) {
  const add = ISLANDS.filter((is) => (is.v || 1) > fromVersion);
  const r = rng(seed + 99);
  for (const is of add) carve(world, is, seed, true);
  for (const is of add) decorate(world, is, r);
  placeBoard(world, avoid);
  return add.map((is) => is.id);
}

// 마을 건물·게시판을 올려놓을 수 있는 땅 (다른 건물·울타리·밭 위는 안 된다)
const GROUND = new Set([B.GRASS, B.DIRT, B.STONE, B.SAND, B.PLANKS, B.BRICK]);

// 게시판: 출하 상자 옆 빈 땅 (이미 있으면 그대로). avoid 둘레 한 칸은 비워 둔다
export function placeBoard(world, avoid = []) { return placeNear(world, B.BOARD, avoid, 5); }

// 출하 상자 둘레 빈 땅에 id 블록을 하나 놓는다 (이미 있으면 null). 놓은 자리를 돌려준다
export function placeNear(world, id, avoid = [], maxD = 7) {
  let box = null;
  const b = world.blocks;
  for (let i = 0; i < b.length; i++) {
    if (b[i] === id) return null;
    if (b[i] === B.SHIPBOX && !box) box = world.xyz(i);
  }
  if (!box) return null;
  const [x0, y0, z0] = box;
  for (let d = 2; d <= maxD; d++) for (const [dx, dz] of [[d, 0], [0, -d], [-d, 0], [0, d], [d, -d], [-d, -d], [d, d], [-d, d]]) {
    for (const dy of [0, 1, -1]) {
      const x = x0 + dx, y = y0 + dy, z = z0 + dz;
      const here = world.get(x, y, z);
      if (avoid.some(([ax, ay, az]) => Math.abs(Math.floor(ax) - x) <= 1 && Math.abs(Math.floor(az) - z) <= 1 && y >= Math.floor(ay) - 1 && y <= Math.floor(ay) + 2)) continue;
      if ((here === B.AIR || here === B.TALLGRASS || here === B.FLOWER) && GROUND.has(world.get(x, y - 1, z)) && !world.solidAt(x, y + 1, z)) {
        world.set(x, y, z, id);
        return [x, y, z];
      }
    }
  }
  return null;
}

function carve(world, is, seed, onlyAir = false) {
  const R = Math.ceil(is.r * 1.4);
  const s = seed + is.cx * 13 + is.cz * 7;
  for (let x = is.cx - R; x <= is.cx + R; x++) for (let z = is.cz - R; z <= is.cz + R; z++) {
    let d = Math.hypot(x - is.cx, z - is.cz) / is.r;
    d += (fbm2(x * 0.16, z * 0.16, s) - 0.5) * 0.5;
    if (d >= 1) continue;
    const t = 1 - d;
    const surface = is.top + Math.round((fbm2(x * 0.09, z * 0.09, s + 7) - 0.5) * is.hill * 2 * Math.min(1, t * 2));
    const depth = Math.round(2 + Math.pow(t, 0.8) * is.r * (0.55 + 0.6 * fbm2(x * 0.3, z * 0.3, s + 3)));
    for (let y = surface - depth; y <= surface; y++) {
      if (onlyAir && world.get(x, y, z) !== B.AIR) continue;
      let id = B.STONE;
      if (y === surface) id = topBlock(is, x, z, d, s);
      else if (y > surface - 3 && is.kind !== 'rock') id = B.DIRT;
      world.set(x, y, z, id);
    }
  }
}

function topBlock(is, x, z, d, s) {
  if (is.kind === 'rock') {
    if (d > 0.78) return B.SAND;
    return fbm2(x * 0.25, z * 0.25, s + 11) > 0.52 ? B.GRASS : B.STONE;
  }
  if (is.kind === 'step') return B.STONE;
  if (is.kind === 'meadow' && d > 0.85 && fbm2(x * 0.3, z * 0.3, s + 5) > 0.6) return B.SAND;
  return B.GRASS;
}

function surfaceCells(world, is, maxD) {
  const out = [];
  for (let x = is.cx - is.r; x <= is.cx + is.r; x++) for (let z = is.cz - is.r; z <= is.cz + is.r; z++) {
    if (Math.hypot(x - is.cx, z - is.cz) > is.r * maxD) continue;
    const y = world.topY(x, z);
    if (y > 0 && world.get(x, y, z) === B.GRASS && world.get(x, y + 1, z) === B.AIR) out.push([x, y, z]);
  }
  return out;
}

function decorate(world, is, r) {
  if (is.kind === 'pond' || is.kind === 'lake') pond(world, is, r);
  const cells = surfaceCells(world, is, 0.85);
  const trees = { home: 2, forest: 11, meadow: 0, rock: 1, step: 0, orchard: 5, pond: 2, hill: 1, field: 0, flower: 1, lake: 1, grove: 6 }[is.kind] || 0;
  let placed = 0;
  const trunks = [];
  const gap = { orchard: 4, grove: 3 }[is.kind] || 0; // 과수원은 나무 사이를 띄워 줄지어 심는다
  for (let tries = 0; placed < trees && tries < 200; tries++) {
    const [x, y, z] = cells[(r() * cells.length) | 0] || [];
    if (x === undefined) break;
    if (is.kind === 'home' && Math.hypot(x - is.cx, z - is.cz) < 5) continue; // 시작 지점은 비워 둔다
    if (world.get(x, y, z) !== B.GRASS || world.get(x, y + 1, z) !== B.AIR) continue;
    if (gap && trunks.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < gap)) continue;
    const leaf = is.kind === 'orchard' || (is.kind === 'grove' && r() < 0.5) ? B.APPLE_LEAVES : B.LEAVES;
    tree(world, x, y + 1, z, r, leaf);
    trunks.push([x, z]);
    placed++;
  }
  const grassP = { home: 0.05, meadow: 0.16, forest: 0.08, rock: 0.05, step: 0, orchard: 0.08, pond: 0.14, hill: 0.1, field: 0.04, flower: 0.08, lake: 0.12, grove: 0.1 }[is.kind] || 0;
  const flowerP = { home: 0.01, meadow: 0.07, forest: 0.01, rock: 0, step: 0, orchard: 0.02, pond: 0.02, hill: 0.12, field: 0.01, flower: 0.32, lake: 0.03, grove: 0.02 }[is.kind] || 0;
  const carrotP = is.kind === 'forest' ? 0.035 : is.kind === 'hill' ? 0.025 : 0;
  for (const [x, y, z] of surfaceCells(world, is, 1.2)) {
    if (world.get(x, y + 1, z) !== B.AIR) continue;
    const v = r();
    if (v < carrotP) world.plant(x, y + 1, z, 'carrot', 3);
    else if (v < carrotP + flowerP) world.set(x, y + 1, z, B.FLOWER);
    else if (v < carrotP + flowerP + grassP) world.set(x, y + 1, z, B.TALLGRASS);
  }
}

// 연못: 섬 가운데 땅을 한 칸 파서 물을 채우고, 둘레는 모래
function pond(world, is, r) {
  const R = 4.2;
  for (let x = is.cx - 6; x <= is.cx + 6; x++) for (let z = is.cz - 6; z <= is.cz + 6; z++) {
    const d = Math.hypot(x - is.cx, (z - is.cz) * 1.3) + (fbm2(x * 0.4, z * 0.4, 31) - 0.5) * 1.6;
    const y = world.topY(x, z);
    if (y < 0 || world.get(x, y, z) !== B.GRASS) continue;
    if (d < R) {
      world.set(x, y, z, B.WATER);
      // 바닥은 원래 땅일 때만 바꾼다 (예전 세계에 더할 때 지은 블록을 지키려고)
      const below = world.get(x, y - 1, z);
      if (below === B.DIRT || below === B.STONE || below === B.GRASS) world.set(x, y - 1, z, d < R - 1.5 ? B.SAND : B.DIRT);
    } else if (d < R + 1.1) world.set(x, y, z, B.SAND);
  }
}

function tree(world, x, y, z, r, leaf = B.LEAVES) {
  const h = 4 + ((r() * 2) | 0);
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let k = h - 2; k <= h + 1; k++) {
    const rad = k >= h ? 1 : 2;
    if (Math.abs(i) > rad || Math.abs(j) > rad) continue;
    if (Math.abs(i) === rad && Math.abs(j) === rad && (k === h + 1 || r() < 0.6)) continue;
    if (world.get(x + i, y + k, z + j) === B.AIR) world.set(x + i, y + k, z + j, leaf);
  }
  for (let k = 0; k < h; k++) world.set(x, y + k, z, B.LOG);
}

// 섬 위에서 동물이 설 수 있는 무작위 지점 (물속은 피한다)
export function randomSpot(world, is, r) {
  for (let t = 0; t < 60; t++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * is.r * 0.7;
    const x = Math.floor(is.cx + Math.cos(a) * d), z = Math.floor(is.cz + Math.sin(a) * d);
    const y = world.topY(x, z);
    if (y < 0) continue;
    const top = world.get(x, y, z);
    if (top === B.LEAVES || top === B.APPLE_LEAVES || top === B.LOG || top === B.FENCE) continue;
    if (world.get(x, y + 1, z) === B.WATER) continue;
    if (world.solidAt(x, y + 1, z) || world.solidAt(x, y + 2, z)) continue;
    return [x + 0.5, y + 1, z + 0.5];
  }
  return [is.cx + 0.5, world.topY(is.cx, is.cz) + 1, is.cz + 0.5];
}
