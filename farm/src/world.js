// 복셀 세계: 블록 배열 + 작물 + 젖은 밭
import { WORLD, OLD_WORLD, CROP, FACILITY, TROUGH, REMOVED_ITEMS } from './config.js';
import { B, BLOCKS, isStore } from './blocks.js';
import { bytesToB64, b64ToBytes } from './util.js';
import { Inventory, ITEMS } from './items.js';
import { SEASON_CROPS, seedOfCrop } from './season.js';

// 위치를 따로 모아 두는 시설 블록
const FAC = { [B.SPRINKLER]: 'sprinklers', [B.FEEDER]: 'feeders', [B.NURSERY]: 'nurseries', [B.COLLECTOR]: 'collectors', [B.HARVESTER]: 'harvesters' };

// 작물을 거두면 나오는 것 [[아이템, 개수]] (다 자랐을 때)
export const SEED_OF = { wheat: 'seed_wheat', carrot: 'carrot', clover: 'seed_clover' };
export const CROP_NAME = { wheat: '밀', carrot: '당근', clover: '클로버' };
export const CROP_COL = { wheat: 0xe0bc50, carrot: 0xec8028, clover: 0x6ab050 };
// 0.21: 계절 작물
for (const [k, c] of Object.entries(SEASON_CROPS)) { SEED_OF[k] = seedOfCrop(k); CROP_NAME[k] = c.n; CROP_COL[k] = c.col; }
// 이 작물이 지금 계절에 하늘 아래에서 자랄 수 있는가 (계절 작물이 아니면 언제나)
export const cropInSeason = (kind, season) => { const c = SEASON_CROPS[kind]; return !c || !season || c.season === season; };
export function cropYield(kind, r = Math.random) {
  if (kind === 'wheat') return [['wheat', 1 + (r() < 0.3 ? 1 : 0)], ['seed_wheat', 1 + (r() < 0.6 ? 1 : 0)]];
  if (kind === 'carrot') return [['carrot', 2 + (r() < 0.5 ? 1 : 0)]];
  if (kind === 'clover') return [['clover', 2], ['seed_clover', 1 + (r() < 0.3 ? 1 : 0)]];
  const c = SEASON_CROPS[kind];
  if (c) {
    const out = [[kind, c.yield[0] + (r() < c.yield[1] ? 1 : 0)]];
    if (c.seed && c.yield[2]) out.push([c.seed, c.yield[2]]);
    return out;
  }
  return [];
}

const { SX, SY, SZ, CHUNK, OX, OZ } = WORLD;
const GRASS_RATE = 2000 / (128 * 128); // 넓이 한 칸당 초당 살피는 칸 수 (흙 한 칸이 풀이 되기까지 평균 5분쯤)
export const CX = SX / CHUNK, CY = SY / CHUNK, CZ = SZ / CHUNK;
const OCX = OX / CHUNK, OCZ = OZ / CHUNK;
// 바깥 좌표 범위 (x: X0 이상 X1 미만)
export const X0 = -OX, X1 = SX - OX, Z0 = -OZ, Z1 = SZ - OZ;
const fl = Math.floor;
const md = (v) => ((v % CHUNK) + CHUNK) % CHUNK;

export class World {
  constructor() {
    this.blocks = new Uint8Array(SX * SY * SZ);
    this.crops = new Map();   // idx → { kind, stage, t }
    this.wet = new Map();     // idx → 마르는 시각(게임 초)
    this.troughs = new Map(); // idx → { 아이템: 개수 }  (여물통에 든 먹이)
    this.chests = new Map();  // idx → Inventory (상자·급식기·수거함에 든 물건)
    this.facing = new Map();  // idx → 0~3 (장식이 바라보는 쪽, 90도씩. 없으면 예전처럼 저절로)
    this.sprinklers = new Set(); this.feeders = new Set(); this.nurseries = new Set(); this.collectors = new Set(); this.harvesters = new Set();
    this.farms = new Set();   // 밭 블록 위치 (비가 오면 젖는다)
    this.fruit = new Set();   // 사과나무 잎 위치 (가끔 사과가 떨어진다)
    this.dirty = new Set();   // 다시 그려야 할 청크 번호
    this.net = null;          // 같이하기 방장: 참가자에게 보내야 할 청크 번호 (Set)
  }
  idx(x, y, z) { return (y * SZ + z + OZ) * SX + x + OX; }
  inside(x, y, z) { return x >= X0 && y >= 0 && z >= Z0 && x < X1 && y < SY && z < Z1; }
  get(x, y, z) {
    if (x < X0 || y < 0 || z < Z0 || x >= X1 || y >= SY || z >= Z1) return B.AIR;
    return this.blocks[(y * SZ + z + OZ) * SX + x + OX];
  }
  solidAt(x, y, z) { return BLOCKS[this.get(x, y, z)].solid; }
  set(x, y, z, v) {
    if (!this.inside(x, y, z)) return false;
    const i = this.idx(x, y, z);
    const old = this.blocks[i];
    if (old === v) return true;
    this.blocks[i] = v;
    this.facing.delete(i);
    if (FAC[old]) this[FAC[old]].delete(i);
    if (FAC[v]) this[FAC[v]].add(i);
    if (v !== B.CROP) this.crops.delete(i);
    if (v !== B.FARM_WET) this.wet.delete(i);
    if (v !== B.TROUGH) this.troughs.delete(i);
    else if (!this.troughs.has(i)) this.troughs.set(i, {});
    if (!isStore(v)) this.chests.delete(i);
    else if (!this.chests.has(i)) this.chests.set(i, new Inventory());
    if (v === B.FARM || v === B.FARM_WET) this.farms.add(i); else this.farms.delete(i);
    if (v === B.APPLE_LEAVES) this.fruit.add(i); else this.fruit.delete(i);
    if (v !== B.AIR) this.grow(x, z);
    this.markDirty(x, y, z);
    return true;
  }
  // 무언가 놓인 넓이 (풀 퍼지기를 이 안에서만 살핀다)
  grow(x, z) {
    const b = this.bounds || (this.bounds = [x, x, z, z]);
    if (x < b[0]) b[0] = x; if (x > b[1]) b[1] = x; if (z < b[2]) b[2] = z; if (z > b[3]) b[3] = z;
  }
  // 장식이 바라보는 쪽 (r: 0~3, 90도씩). 장식 블록에만
  setFacing(x, y, z, r) {
    if (!this.inside(x, y, z) || !BLOCKS[this.get(x, y, z)].decor) return false;
    this.facing.set(this.idx(x, y, z), (((r | 0) % 4) + 4) % 4);
    this.markDirty(x, y, z);
    return true;
  }
  facingAt(x, y, z) { const f = this.inside(x, y, z) ? this.facing.get(this.idx(x, y, z)) : undefined; return f === undefined ? null : f; }
  markDirty(x, y, z) {
    const cx = fl(x / CHUNK), cy = fl(y / CHUNK), cz = fl(z / CHUNK);
    this.dirty.add(chunkId(cx, cy, cz));
    if (this.net) this.net.add(chunkId(cx, cy, cz));
    // 경계 블록이면 옆 청크도 (면 가림·그늘이 바뀐다)
    const lx = md(x), ly = md(y), lz = md(z);
    const near = (a, b, c) => { if (chunkOk(a, b, c)) this.dirty.add(chunkId(a, b, c)); };
    if (lx === 0) near(cx - 1, cy, cz);
    if (lx === CHUNK - 1) near(cx + 1, cy, cz);
    if (ly === 0) near(cx, cy - 1, cz);
    if (ly === CHUNK - 1) near(cx, cy + 1, cz);
    if (lz === 0) near(cx, cy, cz - 1);
    if (lz === CHUNK - 1) near(cx, cy, cz + 1);
  }
  // 모양은 그대로인데 속(상자에 든 물건 등)이 바뀐 칸: 같이하기 참가자에게만 알린다
  touch(x, y, z) {
    if (this.net && this.inside(x, y, z)) this.net.add(chunkId(fl(x / CHUNK), fl(y / CHUNK), fl(z / CHUNK)));
  }

  // ───── 같이하기: 청크를 보낼 꼴로 묶고 풀기 ─────
  // [청크 번호, 블록(런 렝스 → base64), 작물 [[칸, 종류, 단계]], 여물통 [[칸, {…}]], 상자 [[칸, 칸들]], 장식 방향 [[칸, 0~3]]]
  packChunks(ids) {
    const want = new Map();
    for (const id of ids) want.set(id, [id, '', [], [], [], []]);
    const cidOf = (i) => { const [x, y, z] = this.xyz(i); return chunkId(fl(x / CHUNK), fl(y / CHUNK), fl(z / CHUNK)); };
    for (const [i, c] of this.crops) { const e = want.get(cidOf(i)); if (e) e[2].push([i, c.kind, c.stage]); }
    for (const [i, t] of this.troughs) { const e = want.get(cidOf(i)); if (e) e[3].push([i, t]); }
    for (const [i, c] of this.chests) { const e = want.get(cidOf(i)); if (e && c.slots.some(Boolean)) e[4].push([i, c.slots]); }
    for (const [i, r] of this.facing) { const e = want.get(cidOf(i)); if (e) e[5].push([i, r]); }
    for (const [id, e] of want) {
      const [cx, cy, cz] = chunkXYZ(id);
      const out = [];
      let prev = -1, n = 0;
      const flush = () => { if (n) { out.push(prev); let v = n; while (v >= 0x80) { out.push((v & 0x7f) | 0x80); v >>>= 7; } out.push(v); } };
      for (let y = cy * CHUNK; y < (cy + 1) * CHUNK; y++) for (let z = cz * CHUNK; z < (cz + 1) * CHUNK; z++) for (let x = cx * CHUNK; x < (cx + 1) * CHUNK; x++) {
        const v = this.blocks[this.idx(x, y, z)];
        if (v === prev) n++; else { flush(); prev = v; n = 1; }
      }
      flush();
      e[1] = bytesToB64(Uint8Array.from(out));
    }
    return [...want.values()];
  }
  unpackChunk([id, b64, crops, troughs, chests, facing = []]) {
    const [cx, cy, cz] = chunkXYZ(id);
    const bytes = b64ToBytes(b64);
    let p = 0, v = 0, left = 0;
    const inChunk = (i) => { const [x, y, z] = this.xyz(i); return fl(x / CHUNK) === cx && fl(y / CHUNK) === cy && fl(z / CHUNK) === cz; };
    for (let y = cy * CHUNK; y < (cy + 1) * CHUNK; y++) for (let z = cz * CHUNK; z < (cz + 1) * CHUNK; z++) for (let x = cx * CHUNK; x < (cx + 1) * CHUNK; x++) {
      if (left <= 0) {
        v = bytes[p++];
        let n = 0, sh = 0, c;
        do { c = bytes[p++]; n |= (c & 0x7f) << sh; sh += 7; } while (c & 0x80);
        left = n;
      }
      this.blocks[this.idx(x, y, z)] = v;
      left--;
    }
    for (const m of [this.crops, this.troughs, this.chests, this.facing]) for (const i of [...m.keys()]) if (inChunk(i)) m.delete(i);
    for (const [i, kind, stage] of crops) this.crops.set(i, { kind, stage, t: 0 });
    for (const [i, r] of facing) if (Number.isInteger(i) && inChunk(i) && BLOCKS[this.blocks[i]].decor) this.facing.set(i, r & 3);
    for (const [i, t] of troughs) this.troughs.set(i, t);
    for (const [i, slots] of chests) this.chests.set(i, Inventory.from({ slots }));
    // 빈 상자·여물통도 열 수 있게
    for (let y = cy * CHUNK; y < (cy + 1) * CHUNK; y++) for (let z = cz * CHUNK; z < (cz + 1) * CHUNK; z++) for (let x = cx * CHUNK; x < (cx + 1) * CHUNK; x++) {
      const i = this.idx(x, y, z), b = this.blocks[i];
      if (b === B.TROUGH && !this.troughs.has(i)) this.troughs.set(i, {});
      else if (isStore(b) && !this.chests.has(i)) this.chests.set(i, new Inventory());
    }
    this.dirty.add(id);
  }
  // 블록이 있는 청크만 (빈 하늘 청크는 그릴 것이 없다). 넓이(bounds)도 다시 잰다
  markAllDirty() {
    const b = this.blocks, n = SX * SZ;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < b.length; i++) {
      if (!b[i]) continue;
      const ix = i % SX, iz = ((i / SX) | 0) % SZ, iy = (i / n) | 0;
      this.dirty.add((((iy / CHUNK) | 0) * CZ + ((iz / CHUNK) | 0)) * CX + ((ix / CHUNK) | 0));
      if (ix < x0) x0 = ix; if (iz < z0) z0 = iz; if (iz > z1) z1 = iz;
      const end = ix - (ix % CHUNK) + CHUNK - 1; // 같은 청크 줄의 나머지는 건너뛴다
      if (end > x1) x1 = end;
      i += end - ix;
    }
    this.bounds = x0 <= x1 ? [x0 - OX, x1 - OX, z0 - OZ, z1 - OZ] : null;
  }

  crop(x, y, z) { return this.get(x, y, z) === B.CROP ? this.crops.get(this.idx(x, y, z)) : null; }
  plant(x, y, z, kind, stage = 0) {
    this.set(x, y, z, B.CROP);
    this.crops.set(this.idx(x, y, z), { kind, stage, t: 0 });
    this.markDirty(x, y, z);
  }
  water(x, y, z, now) {
    const id = this.get(x, y, z);
    if (id !== B.FARM && id !== B.FARM_WET) return false;
    this.set(x, y, z, B.FARM_WET);
    this.wet.set(this.idx(x, y, z), now + CROP.WET_TIME);
    return true;
  }
  // ───── 여물통 ─────
  trough(x, y, z) { return this.get(x, y, z) === B.TROUGH ? this.troughs.get(this.idx(x, y, z)) : null; }
  troughTotal(t) { let n = 0; for (const k in t) n += t[k]; return n; }
  // 넣은 개수를 돌려준다
  troughAdd(x, y, z, item, n, max) {
    const t = this.trough(x, y, z);
    if (!t) return 0;
    const k = Math.max(0, Math.min(n, max - this.troughTotal(t)));
    if (k > 0) { t[item] = (t[item] || 0) + k; this.markDirty(x, y, z); }
    return k;
  }
  // 좋아하는 먹이 중 하나를 꺼낸다 (없으면 null)
  troughTake(i, likes) {
    const t = this.troughs.get(i);
    if (!t) return null;
    for (const item of likes) if (t[item] > 0) {
      if (--t[item] <= 0) delete t[item];
      const [x, y, z] = this.xyz(i);
      this.markDirty(x, y, z);
      return item;
    }
    return null;
  }

  // 물건을 넣는 블록(상자·급식기·수거함)의 Inventory
  chest(x, y, z) { return isStore(this.get(x, y, z)) ? this.chests.get(this.idx(x, y, z)) : null; }

  // set 안에서 (x,y,z)에 가장 가까운, 거리 r 안·높이 차 dy 안의 위치 [x,y,z] (없으면 null)
  nearest(set, x, y, z, r, dy = 4) {
    let best = null, bd = r;
    for (const i of set) {
      const [bx, by, bz] = this.xyz(i);
      if (Math.abs(by - y) > dy) continue;
      const d = Math.hypot(bx + 0.5 - x, bz + 0.5 - z);
      if (d <= bd) { bd = d; best = [bx, by, bz]; }
    }
    return best;
  }

  // 스프링클러: 둘레 밭에 물을 준다. 물 준 칸 수
  sprinkle(now) {
    const R = FACILITY.SPRINKLER_R;
    let n = 0;
    for (const i of this.sprinklers) {
      const [x, y, z] = this.xyz(i);
      for (let dy = -2; dy <= 0; dy++) for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) {
        if (this.get(x + dx, y + dy, z + dz) === B.FARM && this.water(x + dx, y + dy, z + dz, now)) n++;
      }
    }
    return n;
  }

  // 자동 수확기: 둘레의 다 자란 작물을 거두어 안에 모으고, 거둔 씨앗(안에 든 씨앗)으로 그 자리에 다시 심는다.
  // 거둔 자리 [[x, y, z, 종류]] (this.harvested에도 쌓아 둔다: 화면 효과용)
  harvestAuto(dt, r = Math.random) {
    this.harvestT = (this.harvestT || 0) + dt;
    if (this.harvestT < FACILITY.HARVESTER_T) return [];
    this.harvestT = 0;
    const R = FACILITY.HARVESTER_R, [dy0, dy1] = FACILITY.HARVESTER_DY;
    const done = [];
    for (const hi of this.harvesters) {
      const inv = this.chests.get(hi);
      if (!inv) continue;
      const [hx, hy, hz] = this.xyz(hi);
      for (let dy = dy0; dy <= dy1; dy++) for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) {
        const x = hx + dx, y = hy + dy, z = hz + dz;
        if (this.get(x, y, z) !== B.CROP) continue;
        const c = this.crops.get(this.idx(x, y, z));
        if (!c || c.stage < 3) continue;
        const out = cropYield(c.kind, r);
        if (out.some(([id, n]) => inv.room(id) < n)) continue; // 가득 차면 거두지 않는다
        for (const [id, n] of out) inv.add(id, n);
        const below = this.get(x, y - 1, z);
        const seed = SEED_OF[c.kind];
        if ((below === B.FARM || below === B.FARM_WET) && inv.remove(seed, 1)) this.plant(x, y, z, c.kind);
        else this.set(x, y, z, B.AIR);
        this.touch(hx, hy, hz);
        done.push([x, y, z, c.kind]);
      }
    }
    if (done.length) (this.harvested ||= []).push(...done);
    return done;
  }

  // 자동 급식기: 안에 든 먹이로 둘레 여물통을 채운다. 옮긴 개수
  feed() {
    let moved = 0;
    for (const fi of this.feeders) {
      const inv = this.chests.get(fi);
      if (!inv || !inv.slots.some((sl) => sl && ITEMS[sl.id].food && !ITEMS[sl.id].treat)) continue;
      const [fx, fy, fz] = this.xyz(fi);
      for (const [ti, t] of this.troughs) {
        const [tx, ty, tz] = this.xyz(ti);
        if (Math.abs(ty - fy) > 3 || Math.hypot(tx - fx, tz - fz) > FACILITY.FEEDER_R) continue;
        if (this.troughTotal(t) >= FACILITY.FEEDER_FILL) continue;
        // 먹이 종류마다 조금씩 섞어 넣는다 (여러 동물이 함께 먹도록)
        for (let k = 0; k < inv.slots.length; k++) {
          const sl = inv.slots[k];
          if (!sl || !ITEMS[sl.id].food || ITEMS[sl.id].treat) continue;
          const put = this.troughAdd(tx, ty, tz, sl.id, Math.min(sl.n, 16), TROUGH.MAX);
          if (!put) break;
          sl.n -= put; moved += put;
          if (sl.n <= 0) inv.slots[k] = null;
          this.touch(fx, fy, fz);
        }
      }
    }
    return moved;
  }

  // 하늘이 뚫린 밭은 비에 젖는다. 젖은 칸 수를 돌려준다
  rain(now) {
    let n = 0;
    for (const i of this.farms) {
      const [x, y, z] = this.xyz(i);
      let open = true;
      for (let yy = y + 1; yy < SY && open; yy++) if (BLOCKS[this.blocks[this.idx(x, yy, z)]].solid) open = false;
      if (!open) continue;
      if (this.blocks[i] !== B.FARM_WET) n++;
      this.water(x, y, z, now);
    }
    return n;
  }

  // 풀 번짐: 풀 옆의 흙은 천천히 풀이 되고, 덮인 풀은 흙이 된다 (무작위로 몇 칸씩 살핀다)
  spreadGrass(dt, r = Math.random) {
    const Y0 = 16, Y1 = 52;
    const bd = this.bounds;
    if (!bd) return 0;
    // 무언가 놓인 넓이(둘레 한 칸 더)만 살핀다: 세계가 넓어져도 풀이 자라는 빠르기는 같다
    const bx = bd[0] - 1, bz = bd[2] - 1, w = bd[1] - bd[0] + 3, d = bd[3] - bd[2] + 3;
    const n = Math.min(20000, Math.round(dt * GRASS_RATE * w * d));
    let changed = 0;
    for (let k = 0; k < n; k++) {
      const x = bx + ((r() * w) | 0), y = Y0 + ((r() * (Y1 - Y0)) | 0), z = bz + ((r() * d) | 0);
      if (!this.inside(x, y, z)) continue;
      const id = this.blocks[this.idx(x, y, z)];
      if (id !== B.DIRT && id !== B.GRASS) continue;
      const above = BLOCKS[this.get(x, y + 1, z)];
      if (id === B.GRASS) { if (above.opaque) { this.set(x, y, z, B.DIRT); changed++; } continue; }
      if (above.opaque || above.shape === 'water') continue;
      let grass = false;
      for (let dy = -1; dy <= 1 && !grass; dy++) for (let dx = -1; dx <= 1 && !grass; dx++) for (let dz = -1; dz <= 1; dz++) {
        if ((dx || dz) && this.get(x + dx, y + dy, z + dz) === B.GRASS) { grass = true; break; }
      }
      if (grass) { this.set(x, y, z, B.GRASS); changed++; }
    }
    return changed;
  }

  xyz(i) { const x = i % SX, z = ((i / SX) | 0) % SZ, y = (i / (SX * SZ)) | 0; return [x - OX, y, z - OZ]; }

  // 작물 자라기, 밭 마르기. 바뀐 것이 있으면 true
  // 위쪽 몇 칸 안에 막는 블록이 있는가 (지붕·온실)
  roofed(x, y, z) { for (let yy = y + 1; yy < Math.min(SY, y + 12); yy++) { const b = this.get(x, yy, z); if (b !== B.AIR && BLOCKS[b].solid) return true; } return false; }
  tick(dt, now) {
    let changed = this.spreadGrass(dt) > 0;
    if (this.sprinklers.size && this.sprinkle(now)) changed = true;
    if (this.feeders.size && this.feed()) changed = true;
    if (this.harvesters.size && this.harvestAuto(dt).length) changed = true;
    for (const [i, until] of this.wet) {
      if (now >= until) {
        const [x, y, z] = this.xyz(i);
        this.set(x, y, z, B.FARM);
        changed = true;
      }
    }
    const dt0 = dt;
    dt = dt0 * (this.upCrop || 1); // 0.25 목장 발전: 기름진 밭
    for (const [i, c] of this.crops) {
      if (c.stage >= 3) continue;
      if (this.blocks[i - SX * SZ] !== B.FARM_WET) continue;
      // 0.20 계절: 하늘이 뚫린 밭만 계절을 탄다 (지붕·온실 아래는 그대로)
      const mul = this.cropMul;
      const off = !cropInSeason(c.kind, this.season); // 0.21: 철 지난 계절 작물은 지붕 아래에서만 자란다
      if (off || (mul && mul !== 1)) {
        const [x, y, z] = this.xyz(i);
        if (this.roofed(x, y, z)) c.t += dt;
        else if (!off) c.t += dt * mul;
      } else c.t += dt;
      if (c.t >= CROP[c.kind].stage) {
        c.t = 0; c.stage++;
        const [x, y, z] = this.xyz(i);
        this.markDirty(x, y, z);
        changed = true;
      }
    }
    return changed;
  }

  // 가장 높은 단단한 블록의 y (없으면 -1)
  topY(x, z) {
    for (let y = SY - 1; y >= 0; y--) if (BLOCKS[this.get(x, y, z)].solid) return y;
    return -1;
  }

  // 저장: 런 렝스 + 가변 길이 정수 → base64
  serialize() {
    const out = [];
    const push = (v) => { while (v >= 0x80) { out.push((v & 0x7f) | 0x80); v >>>= 7; } out.push(v); };
    const b = this.blocks;
    let i = 0;
    while (i < b.length) {
      const v = b[i]; let n = 1;
      while (i + n < b.length && b[i + n] === v) n++;
      out.push(v); push(n);
      i += n;
    }
    return {
      dims: [SX, SY, SZ, OX, OZ], // 0.19: 세계 크기 (없으면 0.18까지의 128×64×128)
      blocks: bytesToB64(Uint8Array.from(out)),
      crops: [...this.crops].map(([k, c]) => [k, c.kind, c.stage, Math.round(c.t)]),
      wet: [...this.wet].map(([k, t]) => [k, Math.round(t)]),
      troughs: [...this.troughs].map(([k, t]) => [k, t]),
      chests: [...this.chests].filter(([, c]) => c.slots.some(Boolean)).map(([k, c]) => [k, c.slots]),
      facing: [...this.facing],
    };
  }
  load(o) {
    const bytes = b64ToBytes(o.blocks);
    // 저장된 세계 크기: 지금과 다르면 (예전 128×128 세계) 같은 바깥 좌표에 옮겨 담는다
    const dm = Array.isArray(o.dims) && o.dims.length === 5 ? o.dims : [OLD_WORLD.SX, OLD_WORLD.SY, OLD_WORLD.SZ, OLD_WORLD.OX, OLD_WORLD.OZ];
    const [sx, sy, sz, ox, oz] = dm;
    const same = sx === SX && sy === SY && sz === SZ && ox === OX && oz === OZ;
    if (!same && (sy > SY || -ox < X0 || -oz < Z0 || sx - ox > X1 || sz - oz > Z1)) throw new Error('저장된 세계가 지금 세계보다 커요');
    const src = same ? this.blocks : new Uint8Array(sx * sy * sz);
    let p = 0, i = 0;
    while (p < bytes.length && i < src.length) {
      const v = bytes[p++];
      let n = 0, s = 0, c;
      do { c = bytes[p++]; n |= (c & 0x7f) << s; s += 7; } while (c & 0x80);
      src.fill(v, i, Math.min(src.length, i + n));
      i += n;
    }
    if (i !== src.length) throw new Error('세계 데이터 길이가 맞지 않습니다');
    const b = this.blocks;
    let conv = (k) => k;
    if (!same) {
      b.fill(0);
      for (let y = 0; y < sy; y++) for (let z = 0; z < sz; z++) {
        const from = (y * sz + z) * sx, to = this.idx(-ox, y, z - oz);
        b.set(src.subarray(from, from + sx), to);
      }
      conv = (k) => { const x = k % sx, z = ((k / sx) | 0) % sz, y = (k / (sx * sz)) | 0; return this.idx(x - ox, y, z - oz); };
      for (const key of ['crops', 'wet', 'troughs', 'chests', 'facing']) if (Array.isArray(o[key])) o = { ...o, [key]: o[key].map((e) => [conv(e[0]), ...e.slice(1)]) };
    }
    this.crops.clear(); this.wet.clear(); this.troughs.clear(); this.chests.clear(); this.farms.clear(); this.fruit.clear(); this.facing.clear();
    for (const k of Object.values(FAC)) this[k].clear();
    for (const [k, kind, stage, t] of o.crops || []) if (b[k] === B.CROP && CROP[kind]) this.crops.set(k, { kind, stage, t });
    for (const [k, t] of o.wet || []) if (b[k] === B.FARM_WET) this.wet.set(k, t);
    this.refund = 0; // 0.21: 없어진 물건(사료·케이크·감자…)의 값
    for (const [k, t] of o.troughs || []) {
      if (b[k] !== B.TROUGH || !t || typeof t !== 'object') continue;
      for (const id of Object.keys(t)) if (!ITEMS[id]) { this.refund += (REMOVED_ITEMS[id] || 0) * (t[id] | 0); delete t[id]; }
      this.troughs.set(k, t);
    }
    for (const [k, slots] of o.chests || []) if (isStore(b[k])) { const inv = Inventory.from({ slots }); this.refund += inv.refund || 0; this.chests.set(k, inv); }
    for (const [k, r] of o.facing || []) if (BLOCKS[b[k]] && BLOCKS[b[k]].decor) this.facing.set(k, r & 3);
    this.markAllDirty(); // 블록이 있는 넓이(bounds)를 잰다: 아래는 그 안만 살핀다 (세계가 넓어도 빠르게)
    const bd = this.bounds;
    if (bd) for (let y = 0; y < SY; y++) for (let z = bd[2]; z <= bd[3]; z++) {
      const row = this.idx(0, y, z);
      for (let x = bd[0]; x <= bd[1]; x++) {
        const k = row + x, v = b[k];
        if (!v) continue;
        if (FAC[v]) this[FAC[v]].add(k);
        if (v === B.TROUGH && !this.troughs.has(k)) this.troughs.set(k, {});
        else if (isStore(v) && !this.chests.has(k)) this.chests.set(k, new Inventory());
        else if (v === B.FARM || v === B.FARM_WET) this.farms.add(k);
        else if (v === B.APPLE_LEAVES) this.fruit.add(k);
        else if (v === B.CROP && !this.crops.has(k)) b[k] = B.AIR; // 작물 정보가 없는 작물 블록은 지운다
      }
    }
  }
}

// 청크 좌표는 바깥 좌표 기준 (음수일 수 있다). 번호는 0부터
export function chunkId(cx, cy, cz) { return (cy * CZ + cz + OCZ) * CX + cx + OCX; }
export function chunkXYZ(id) { return [(id % CX) - OCX, (id / (CX * CZ)) | 0, (((id / CX) | 0) % CZ) - OCZ]; }
export const chunkOk = (cx, cy, cz) => cx >= -OCX && cx < CX - OCX && cy >= 0 && cy < CY && cz >= -OCZ && cz < CZ - OCZ;
