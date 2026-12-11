// 농기계: 한 번 탭으로 넓은 밭을 거두고 · 갈고 · 물 주고 · 씨 뿌린다
import { B, isReplaceable } from './blocks.js';
import { ITEMS } from './items.js';
import { cropYield, SEED_OF } from './world.js';
import { SEASON_CROPS, seedOfCrop } from './season.js';

// 농기계가 일하는 땅
export const MACHINE_GROUND = new Set([B.GRASS, B.DIRT, B.FARM, B.FARM_WET]);
const isFarm = (id) => id === B.FARM || id === B.FARM_WET;

// (gx,gy,gz) 둘레 R칸에서 일할 땅 칸들: 같은 높이를 먼저, 없으면 한 칸 위·아래
export function machineCells(w, gx, gy, gz, R) {
  const out = [];
  for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) {
    const x = gx + dx, z = gz + dz;
    for (const dy of [0, 1, -1]) {
      const y = gy + dy, id = w.get(x, y, z);
      if (MACHINE_GROUND.has(id) && !w.solidAt(x, y + 1, z) && w.get(x, y + 1, z) !== B.WATER) { out.push([x, y, z]); break; }
    }
  }
  return out;
}

// 농기계가 할 일 (여러 개를 함께 고를 수 있다)
export const TASK = { HARVEST: 1, TILL: 2, WATER: 4, PLANT: 8 };
export const TASK_ALL = 15;
export const TASKS = [[TASK.HARVEST, '거두기'], [TASK.TILL, '갈기'], [TASK.WATER, '물주기'], [TASK.PLANT, '심기']];
// 심을 수 있는 씨앗 (고르기 차례)
export const MACHINE_SEEDS = ['seed_wheat', 'carrot', 'seed_clover', ...Object.keys(SEASON_CROPS).map(seedOfCrop)];
export const cleanTasks = (t) => (Number.isFinite(+t) ? (+t | 0) & TASK_ALL : TASK_ALL);
export const cleanSeed = (s) => (MACHINE_SEEDS.includes(s) ? s : '');

// 심을 씨앗: pick(고른 씨앗)이 있으면 그것만 (없으면 null), 아니면 prefer(거둔 작물), 아니면 가방에서 처음 나오는 씨앗 (단축바부터)
export function machineSeed(inv, prefer, pick = '') {
  if (pick) return inv.count(pick) > 0 ? pick : null;
  if (prefer && inv.count(prefer) > 0) return prefer;
  const s = inv.slots.find((sl) => sl && ITEMS[sl.id].kind === 'seed');
  return s ? s.id : null;
}

// 가리킨 곳에서 할 일 세기 (안내 문구용)
export function machinePlan(w, inv, gx, gy, gz, R) {
  let ripe = 0, grass = 0, dry = 0, empty = 0;
  for (const [x, y, z] of machineCells(w, gx, gy, gz, R)) {
    const id = w.get(x, y, z), up = w.get(x, y + 1, z), c = up === B.CROP && w.crop(x, y + 1, z);
    if (c && c.stage >= 3) ripe++;
    if (id === B.GRASS || id === B.DIRT) { if (isReplaceable(up)) grass++; } else if (id === B.FARM) dry++;
    if (isFarm(id) && up === B.AIR) empty++;
  }
  return { ripe, grass, dry, empty, seed: machineSeed(inv) };
}

// 한 번에 일하기. give(id, n): 거둔 것을 받는 곳 (넘치면 바닥에)
// opts: { tasks: 할 일(TASK 합), seed: 고른 씨앗 ('' = 거둔 자리엔 같은 작물, 빈 밭엔 가방의 첫 씨앗) }
// 돌려주는 것: { cells, reaped: [[x,y,z,종류]], tilled: [[x,y,z]], wet, sown, bare }
export function machineWork(w, inv, gx, gy, gz, R, now, r = Math.random, give = (id, n) => inv.add(id, n), opts = {}) {
  const tasks = cleanTasks(opts.tasks ?? TASK_ALL), pick = cleanSeed(opts.seed);
  const cells = machineCells(w, gx, gy, gz, R);
  const gains = {}, was = new Map(), reaped = [], tilled = [];
  let wet = 0, sown = 0;
  // 1) 다 자란 작물 거두기
  for (const [x, y, z] of cells) {
    if (!(tasks & TASK.HARVEST)) break;
    if (w.get(x, y + 1, z) !== B.CROP) continue;
    const c = w.crop(x, y + 1, z);
    if (!c || c.stage < 3) continue;
    w.set(x, y + 1, z, B.AIR);
    for (const [id, n] of cropYield(c.kind, r)) gains[id] = (gains[id] || 0) + n;
    was.set(w.idx(x, y, z), c.kind);
    reaped.push([x, y + 1, z, c.kind]);
  }
  for (const id in gains) give(id, gains[id]);
  // 2) 갈기 → 물 주기 → 씨 뿌리기 (고른 씨앗, 안 골랐으면 거둔 자리엔 같은 작물)
  for (const [x, y, z] of cells) {
    let id = w.get(x, y, z);
    const up = w.get(x, y + 1, z);
    if ((tasks & TASK.TILL) && (id === B.GRASS || id === B.DIRT) && isReplaceable(up)) {
      if (up !== B.AIR) w.set(x, y + 1, z, B.AIR);
      w.set(x, y, z, B.FARM); id = B.FARM;
      tilled.push([x, y, z]);
    }
    if (!isFarm(id)) continue;
    if ((tasks & TASK.WATER) && w.water(x, y, z, now)) wet++;
    if (!(tasks & TASK.PLANT) || w.get(x, y + 1, z) !== B.AIR) continue;
    const kind = was.get(w.idx(x, y, z));
    const seed = machineSeed(inv, kind && SEED_OF[kind], pick);
    if (!seed) continue;
    inv.remove(seed, 1);
    w.plant(x, y + 1, z, ITEMS[seed].crop);
    sown++;
  }
  const bare = !!(tasks & TASK.PLANT) && cells.some(([x, y, z]) => isFarm(w.get(x, y, z)) && w.get(x, y + 1, z) === B.AIR);
  return { cells, reaped, tilled, wet, sown, bare };
}
