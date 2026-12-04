// 하늘섬 생성
import { B } from './blocks.js';
import { fbm2, rng } from './util.js';

export const ISLANDS = [
  { id: 'home', name: '고향섬', cx: 64, cz: 64, r: 11, top: 30, hill: 1, kind: 'home' },
  { id: 'meadow', name: '초원섬', cx: 98, cz: 61, r: 10, top: 32, hill: 3, kind: 'meadow' },
  { id: 'forest', name: '숲섬', cx: 57, cz: 29, r: 12, top: 28, hill: 3, kind: 'forest' },
  { id: 'rock', name: '바위섬', cx: 29, cz: 82, r: 9, top: 34, hill: 4, kind: 'rock' },
  { id: 'step', name: '징검돌', cx: 46, cz: 73, r: 3, top: 31, hill: 0, kind: 'step' },
];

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

  // 출하 상자
  const home = ISLANDS[0];
  const bx = home.cx + 3, bz = home.cz - 3;
  world.set(bx, world.topY(bx, bz) + 1, bz, B.SHIPBOX);

  const sx = home.cx, sz = home.cz + 2;
  return { spawn: [sx + 0.5, world.topY(sx, sz) + 1, sz + 0.5], shipbox: [bx, world.topY(bx, bz), bz] };
}

function carve(world, is, seed) {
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
  const cells = surfaceCells(world, is, 0.85);
  const trees = { home: 2, forest: 11, meadow: 0, rock: 1, step: 0 }[is.kind];
  let placed = 0;
  for (let tries = 0; placed < trees && tries < 200; tries++) {
    const [x, y, z] = cells[(r() * cells.length) | 0] || [];
    if (x === undefined) break;
    if (is.kind === 'home' && Math.hypot(x - is.cx, z - is.cz) < 5) continue; // 시작 지점은 비워 둔다
    if (world.get(x, y, z) !== B.GRASS || world.get(x, y + 1, z) !== B.AIR) continue;
    tree(world, x, y + 1, z, r);
    placed++;
  }
  const grassP = { home: 0.05, meadow: 0.16, forest: 0.08, rock: 0.05, step: 0 }[is.kind];
  const flowerP = { home: 0.01, meadow: 0.07, forest: 0.01, rock: 0, step: 0 }[is.kind];
  const carrotP = is.kind === 'forest' ? 0.035 : 0;
  for (const [x, y, z] of surfaceCells(world, is, 1.2)) {
    if (world.get(x, y + 1, z) !== B.AIR) continue;
    const v = r();
    if (v < carrotP) world.plant(x, y + 1, z, 'carrot', 3);
    else if (v < carrotP + flowerP) world.set(x, y + 1, z, B.FLOWER);
    else if (v < carrotP + flowerP + grassP) world.set(x, y + 1, z, B.TALLGRASS);
  }
}

function tree(world, x, y, z, r) {
  const h = 4 + ((r() * 2) | 0);
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let k = h - 2; k <= h + 1; k++) {
    const rad = k >= h ? 1 : 2;
    if (Math.abs(i) > rad || Math.abs(j) > rad) continue;
    if (Math.abs(i) === rad && Math.abs(j) === rad && (k === h + 1 || r() < 0.6)) continue;
    if (world.get(x + i, y + k, z + j) === B.AIR) world.set(x + i, y + k, z + j, B.LEAVES);
  }
  for (let k = 0; k < h; k++) world.set(x, y + k, z, B.LOG);
}

// 섬 위에서 동물이 설 수 있는 무작위 지점
export function randomSpot(world, is, r) {
  for (let t = 0; t < 60; t++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * is.r * 0.7;
    const x = Math.floor(is.cx + Math.cos(a) * d), z = Math.floor(is.cz + Math.sin(a) * d);
    const y = world.topY(x, z);
    if (y < 0) continue;
    const top = world.get(x, y, z);
    if (top === B.LEAVES || top === B.LOG || top === B.FENCE) continue;
    if (world.solidAt(x, y + 1, z) || world.solidAt(x, y + 2, z)) continue;
    return [x + 0.5, y + 1, z + 0.5];
  }
  return [is.cx + 0.5, world.topY(is.cx, is.cz) + 1, is.cz + 0.5];
}
