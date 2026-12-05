// 복셀 세계: 블록 배열 + 작물 + 젖은 밭
import { WORLD, CROP } from './config.js';
import { B, BLOCKS } from './blocks.js';
import { bytesToB64, b64ToBytes } from './util.js';

const { SX, SY, SZ, CHUNK } = WORLD;
export const CX = SX / CHUNK, CY = SY / CHUNK, CZ = SZ / CHUNK;

export class World {
  constructor() {
    this.blocks = new Uint8Array(SX * SY * SZ);
    this.crops = new Map();   // idx → { kind, stage, t }
    this.wet = new Map();     // idx → 마르는 시각(게임 초)
    this.troughs = new Map(); // idx → { 아이템: 개수 }  (여물통에 든 먹이)
    this.dirty = new Set();   // 다시 그려야 할 청크 번호
  }
  idx(x, y, z) { return (y * SZ + z) * SX + x; }
  inside(x, y, z) { return x >= 0 && y >= 0 && z >= 0 && x < SX && y < SY && z < SZ; }
  get(x, y, z) {
    if (x < 0 || y < 0 || z < 0 || x >= SX || y >= SY || z >= SZ) return B.AIR;
    return this.blocks[(y * SZ + z) * SX + x];
  }
  solidAt(x, y, z) { return BLOCKS[this.get(x, y, z)].solid; }
  set(x, y, z, v) {
    if (!this.inside(x, y, z)) return false;
    const i = this.idx(x, y, z);
    if (this.blocks[i] === v) return true;
    this.blocks[i] = v;
    if (v !== B.CROP) this.crops.delete(i);
    if (v !== B.FARM_WET) this.wet.delete(i);
    if (v !== B.TROUGH) this.troughs.delete(i);
    else if (!this.troughs.has(i)) this.troughs.set(i, {});
    this.markDirty(x, y, z);
    return true;
  }
  markDirty(x, y, z) {
    const cx = (x / CHUNK) | 0, cy = (y / CHUNK) | 0, cz = (z / CHUNK) | 0;
    this.dirty.add(chunkId(cx, cy, cz));
    // 경계 블록이면 옆 청크도 (면 가림·그늘이 바뀐다)
    const lx = x % CHUNK, ly = y % CHUNK, lz = z % CHUNK;
    if (lx === 0 && cx > 0) this.dirty.add(chunkId(cx - 1, cy, cz));
    if (lx === CHUNK - 1 && cx < CX - 1) this.dirty.add(chunkId(cx + 1, cy, cz));
    if (ly === 0 && cy > 0) this.dirty.add(chunkId(cx, cy - 1, cz));
    if (ly === CHUNK - 1 && cy < CY - 1) this.dirty.add(chunkId(cx, cy + 1, cz));
    if (lz === 0 && cz > 0) this.dirty.add(chunkId(cx, cy, cz - 1));
    if (lz === CHUNK - 1 && cz < CZ - 1) this.dirty.add(chunkId(cx, cy, cz + 1));
  }
  markAllDirty() { for (let i = 0; i < CX * CY * CZ; i++) this.dirty.add(i); }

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

  xyz(i) { const x = i % SX, z = ((i / SX) | 0) % SZ, y = (i / (SX * SZ)) | 0; return [x, y, z]; }

  // 작물 자라기, 밭 마르기. 바뀐 것이 있으면 true
  tick(dt, now) {
    let changed = false;
    for (const [i, until] of this.wet) {
      if (now >= until) {
        const [x, y, z] = this.xyz(i);
        this.set(x, y, z, B.FARM);
        changed = true;
      }
    }
    for (const [i, c] of this.crops) {
      if (c.stage >= 3) continue;
      if (this.blocks[i - SX * SZ] !== B.FARM_WET) continue;
      c.t += dt;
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
      blocks: bytesToB64(Uint8Array.from(out)),
      crops: [...this.crops].map(([k, c]) => [k, c.kind, c.stage, Math.round(c.t)]),
      wet: [...this.wet].map(([k, t]) => [k, Math.round(t)]),
      troughs: [...this.troughs].map(([k, t]) => [k, t]),
    };
  }
  load(o) {
    const bytes = b64ToBytes(o.blocks);
    let p = 0, i = 0;
    const b = this.blocks;
    while (p < bytes.length && i < b.length) {
      const v = bytes[p++];
      let n = 0, s = 0, c;
      do { c = bytes[p++]; n |= (c & 0x7f) << s; s += 7; } while (c & 0x80);
      b.fill(v, i, Math.min(b.length, i + n));
      i += n;
    }
    if (i !== b.length) throw new Error('세계 데이터 길이가 맞지 않습니다');
    this.crops.clear(); this.wet.clear(); this.troughs.clear();
    for (const [k, kind, stage, t] of o.crops || []) if (b[k] === B.CROP && CROP[kind]) this.crops.set(k, { kind, stage, t });
    for (const [k, t] of o.wet || []) if (b[k] === B.FARM_WET) this.wet.set(k, t);
    for (const [k, t] of o.troughs || []) if (b[k] === B.TROUGH && t && typeof t === 'object') this.troughs.set(k, t);
    for (let k = 0; k < b.length; k++) if (b[k] === B.TROUGH && !this.troughs.has(k)) this.troughs.set(k, {});
    // 작물 정보가 없는 작물 블록은 지운다
    for (let k = 0; k < b.length; k++) if (b[k] === B.CROP && !this.crops.has(k)) b[k] = B.AIR;
    this.markAllDirty();
  }
}

export function chunkId(cx, cy, cz) { return (cy * CZ + cz) * CX + cx; }
export function chunkXYZ(id) { return [id % CX, (id / (CX * CZ)) | 0, ((id / CX) | 0) % CZ]; }
