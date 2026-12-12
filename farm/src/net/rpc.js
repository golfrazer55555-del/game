// 같이하기: 참가자 폰이 방장 폰에 부탁하는 일 (가방·코인·경매처럼 세계를 바꾸는 것)
// 방장과 참가자가 같은 표를 쓴다. 동물·주문·경매는 번호로, 상점 물건·만들기는 목록 칸으로 보낸다.
import { SHOP, SHOP_BUILD, SHOP_FACILITY, SHOP_MACHINE, SHOP_PET, SHOP_DECOR, SHOP_WEAR, SHOP_FLORIST, SHOP_TAILOR, RECIPES, PRICES } from '../config.js';
import { ITEMS } from '../items.js';
import { ALL_SEASON_ITEMS } from '../season.js';

export const PROTO = 22;          // 주고받는 말의 판. 다르면 들어올 수 없다 (2: 가방 따로, 채팅 · 3: 웅크리기, 새 돌연변이·농기계 · 4: 타는 농기계, 감정 표현, 개, 낚시·요리, 장식 · 5: 장식 방향, 농기계 할 일·씨앗, 손에 든 물건 · 6: 팔 휘두르기, 새 작물, 기념사진 · 7: 물건 주기, 새 감정 표현 · 8: 정류장 없앰, 클로버 교환 · 9: 클로버 교환은 네잎클로버만 · 10: 돌연변이 색 정리, 동물 옷 · 11: 옷 색·등·발, 꾸미기 대회, 마을 건물 옮기기 · 12: 씨앗 팔기 · 13: 하늘 배달, 도감 보상 장식 · 14: 세계 512×512 · 15: 상점·게시판 모양, 경매장 섬, 달력·계절 · 16: 계절 작물·물고기, 기념일 대회, 사료·케이크 없앰 · 17: 경매장 문, 얼음낚시, 기념 트로피 · 18: 행사별 트로피, 모두 기다리기, 하늘 배달 섬 · 19: 명예 메달, 별가루, 요리 정리 · 20: 세계 품평회, 목장 발전, 메달은 대회로만 · 21: 목장 발전 없앰, 무역상·새 동물, 전시장, 새 가게, 특수 효과, 혈통, 수집가 경매 · 22: 혈통 대수·가계도, 무역상의 배)
export const MAX_PLAYERS = 6;    // 방장 포함

// 채팅 글: 줄바꿈·제어 문자·방향 바꾸는 보이지 않는 문자를 빼고 80자까지
export const CHAT_MAX = 80;
export function cleanChat(s) {
  const t = String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim();
  return Array.from(t).slice(0, CHAT_MAX).join('').trim(); // 이모지가 반으로 잘리지 않게
}

export const ALL_SHOP = [...SHOP, ...SHOP_BUILD, ...SHOP_FACILITY, ...SHOP_MACHINE, ...SHOP_PET, ...SHOP_DECOR, ...SHOP_WEAR, ...ALL_SEASON_ITEMS, ...SHOP_FLORIST, ...SHOP_TAILOR];

// 이름 → 인자 꼴
export const RPC = {
  sell: ['item', 'int'], sellAnimals: ['animals'], buy: ['shop'], buyMany: ['shop', 'int'], craft: ['recipe'],
  deliverItem: ['order'], deliverAnimal: ['order', 'animal'], discardOrder: ['order'],
  enterContest: ['animal', 'int'], enterEvent: ['animal'], donate: ['str', 'int'],
  bidLot: ['lot', 'int'], setAuto: ['lot', 'int'], requestAnimal: ['spec'], listAnimal: ['animal', 'int'],
  buyBag: [], rename: ['animal', 'str'],
  swapSlots: ['int', 'int'], chestMove: ['pos', 'str', 'int'], chestAll: ['pos', 'str'],
  toggleFollowAnimal: ['animal'], stayAll: [], visitIsland: ['str'], getUp: [],
  driveWork: ['pos', 'int', 'str'], dogCmd: ['int', 'str'], catchFish: ['pos', 'int'], eat: ['int'],
  turnDecor: ['pos'], giftItem: ['str', 'int', 'int'], giftCoins: ['str', 'int'], undress: ['animal', 'str'], dyeWear: ['animal', 'str', 'int'], enterFashion: ['animal'], deliverSky: ['sky'],
  buyExotic: ['int'], expoPut: ['int', 'animal'], expoTake: ['int'], expoBuyPen: [], expoBuyDeco: ['int', 'str'], setAnimalFx: ['animal', 'str'], registerLine: ['animal', 'str'],
};

// 참가자: 보낼 꼴로
export function encodeArgs(kinds, args) {
  return kinds.map((k, i) => {
    const v = args[i];
    if (v == null) return null;
    switch (k) {
      case 'animal': case 'order': case 'lot': case 'sky': return v.id;
      case 'animals': return v.map((a) => a.id);
      case 'shop': return ALL_SHOP.indexOf(v);
      case 'recipe': return RECIPES.indexOf(v);
      default: return v;
    }
  });
}

const int = (v) => (Number.isFinite(+v) ? Math.round(+v) : 0);

// 방장: 받은 것을 세계의 물건으로. 없어진 것이 있으면 null (부탁을 들어주지 않는다)
export function decodeArgs(g, kinds, raw) {
  if (!Array.isArray(raw)) raw = [];
  const out = [];
  for (let i = 0; i < kinds.length; i++) {
    const v = raw[i];
    let x;
    switch (kinds[i]) {
      case 'int': x = int(v); break;
      case 'str': x = String(v == null ? '' : v).slice(0, 40); break;
      case 'item': x = typeof v === 'string' && ITEMS[v] && PRICES[v] !== undefined ? v : null; break;
      case 'animal': x = g.animals.list.find((a) => a.id === v) || null; break;
      case 'animals': x = Array.isArray(v) ? g.animals.list.filter((a) => v.includes(a.id)) : null; break;
      case 'order': x = g.board.orders.find((o) => o.id === v) || null; break;
      case 'lot': x = g.auction.lots.find((l) => l.id === v) || null; break;
      case 'sky': x = (g.board.sky || []).find((o) => o.id === v) || null; break;
      case 'shop': x = ALL_SHOP[int(v)] || null; break;
      case 'recipe': x = RECIPES[int(v)] || null; break;
      case 'pos': x = Array.isArray(v) && v.length === 3 && v.every(Number.isInteger) ? v.slice() : null; break;
      case 'spec': x = v && typeof v === 'object' ? { species: String(v.species), color: String(v.color), pattern: String(v.pattern), trait: v.trait ? String(v.trait) : null, stars: int(v.stars) } : null; break;
      default: x = null;
    }
    if (x === null) return null;
    out.push(x);
  }
  return out;
}

// 돌려줄 값 (JSON으로 보낼 수 있게)
export function plain(r) {
  if (r === undefined) return null;
  try { return JSON.parse(JSON.stringify(r)); } catch { return r && typeof r === 'object' ? { ok: !!r.ok, msg: r.msg } : null; }
}
