// 아이템 정의
import { B } from './blocks.js';

// kind: tool | block | seed | food | product
// block: 놓을 때의 블록   crop: 심었을 때 자라는 작물   food: 먹이로 쓸 수 있는가
export const ITEMS = {
  hoe:        { name: '괭이', kind: 'tool', stack: 1, desc: '풀이나 흙을 갈아 밭을 만듭니다.' },
  can:        { name: '물뿌리개', kind: 'tool', stack: 1, desc: '밭에 물을 줍니다. 젖은 밭에서만 작물이 자랍니다.' },
  shears:     { name: '가위', kind: 'tool', stack: 1, desc: '털이 자란 양의 털을 깎습니다.' },
  bucket:     { name: '양동이', kind: 'tool', stack: 1, desc: '소의 젖을 짭니다.' },
  nametag:    { name: '이름표', kind: 'tool', stack: 16, desc: '길들인 동물에게 쓰면 이름을 새로 지어 줄 수 있어요. 한 번 쓰면 없어져요.' },

  dirt:       { name: '흙', kind: 'block', block: B.DIRT, desc: '섬을 넓히거나 다리를 놓을 때 써요. 괭이로 갈면 밭이 돼요.' },
  stone:      { name: '돌', kind: 'block', block: B.STONE },
  sand:       { name: '모래', kind: 'block', block: B.SAND },
  log:        { name: '통나무', kind: 'block', block: B.LOG },
  planks:     { name: '판자', kind: 'block', block: B.PLANKS },
  fence:      { name: '울타리', kind: 'block', block: B.FENCE },
  stone_brick:{ name: '돌벽돌', kind: 'block', block: B.BRICK },
  trough:     { name: '여물통', kind: 'block', block: B.TROUGH, stack: 16, desc: '먹이를 들고 탭하면 넣을 수 있어요. 근처의 길들인 동물이 배고플 때 와서 먹어요.' },
  bed:        { name: '침대', kind: 'block', block: B.BED, stack: 1, desc: '밤에 탭하면 아침까지 잡니다. 떨어지면 침대에서 다시 시작해요.' },

  seed_wheat: { name: '밀 씨앗', kind: 'seed', crop: 'wheat', food: true },
  seed_clover:{ name: '클로버 씨앗', kind: 'seed', crop: 'clover' },
  carrot:     { name: '당근', kind: 'seed', crop: 'carrot', food: true, sell: true },
  wheat:      { name: '밀', kind: 'food', food: true, sell: true },
  clover:     { name: '클로버', kind: 'food', food: true, sell: true },

  egg:        { name: '달걀', kind: 'product', sell: true },
  egg_gold:   { name: '황금 달걀', kind: 'product', sell: true },
  milk:       { name: '우유', kind: 'product', sell: true },
  milk_gold:  { name: '황금 우유', kind: 'product', sell: true },
  wool_w:     { name: '흰 양털', kind: 'product', sell: true },
  wool_k:     { name: '검은 양털', kind: 'product', sell: true },
  wool_b:     { name: '갈색 양털', kind: 'product', sell: true },
  wool_g:     { name: '황금 양털', kind: 'product', sell: true },
  wool_r:     { name: '무지개 양털', kind: 'product', sell: true },
};
for (const k in ITEMS) {
  const it = ITEMS[k];
  it.id = k;
  if (!it.stack) it.stack = 64;
}

export const SLOTS = 27;     // 가방 전체 (앞 9칸이 단축바)
export const HOTBAR = 9;

export class Inventory {
  constructor() {
    this.slots = new Array(SLOTS).fill(null); // { id, n }
    this.sel = 0;
  }
  get held() { return this.slots[this.sel]; }
  count(id) { let n = 0; for (const s of this.slots) if (s && s.id === id) n += s.n; return n; }
  // 넣지 못한 개수를 돌려준다
  add(id, n = 1) {
    const max = ITEMS[id].stack;
    for (const s of this.slots) {
      if (n <= 0) break;
      if (s && s.id === id && s.n < max) { const k = Math.min(max - s.n, n); s.n += k; n -= k; }
    }
    for (let i = 0; i < SLOTS && n > 0; i++) {
      if (!this.slots[i]) { const k = Math.min(max, n); this.slots[i] = { id, n: k }; n -= k; }
    }
    return n;
  }
  remove(id, n = 1) {
    if (this.count(id) < n) return false;
    for (let i = SLOTS - 1; i >= 0 && n > 0; i--) {
      const s = this.slots[i];
      if (s && s.id === id) { const k = Math.min(s.n, n); s.n -= k; n -= k; if (s.n <= 0) this.slots[i] = null; }
    }
    return true;
  }
  // 고른 칸에서 하나 쓰기
  useHeld() {
    const s = this.slots[this.sel];
    if (!s) return;
    s.n--;
    if (s.n <= 0) this.slots[this.sel] = null;
  }
  swap(a, b) { const t = this.slots[a]; this.slots[a] = this.slots[b]; this.slots[b] = t; }
  toJSON() { return { slots: this.slots, sel: this.sel }; }
  static from(o) {
    const inv = new Inventory();
    if (o && Array.isArray(o.slots)) for (let i = 0; i < SLOTS; i++) {
      const s = o.slots[i];
      inv.slots[i] = s && ITEMS[s.id] && s.n > 0 ? { id: s.id, n: s.n } : null;
    }
    inv.sel = (o && o.sel) | 0;
    return inv;
  }
}
