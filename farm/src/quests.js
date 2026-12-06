// 목표(퀘스트): 하나씩 차례로
export const QUESTS = [
  { ev: 'till', need: 4, text: '괭이로 풀밭을 갈아 밭 4칸 만들기', hint: '괭이를 들고 풀을 탭(PC: 오른쪽 클릭)', reward: { coins: 10 } },
  { ev: 'plant', need: 4, text: '밭에 밀 씨앗 4개 심기', hint: '밀 씨앗을 들고 밭을 탭', reward: { coins: 10 } },
  { ev: 'water', need: 4, text: '물뿌리개로 밭 4칸에 물 주기', hint: '젖은 밭에서만 작물이 자라요', reward: { coins: 10 } },
  { ev: 'feed', need: 1, match: (d) => d.species === 'chicken', text: '닭에게 밀 씨앗 주기', hint: '씨앗을 들고 닭을 탭', reward: { coins: 5, items: { seed_wheat: 4 } } },
  { ev: 'birth', need: 1, text: '닭 두 마리에게 먹이를 줘서 병아리 얻기', hint: '둘 다 배부르면 ♥가 뜨고 서로 다가가요', reward: { coins: 20 } },
  { ev: 'harvest', need: 4, match: (d) => d === 'wheat', text: '다 자란 밀 4포기 수확하기', hint: '노랗게 익은 밀을 탭', reward: { coins: 15 } },
  { ev: 'sell', need: 1, text: '출하 상자에서 물건 팔기', hint: '노란 점이 있는 나무 상자를 탭', reward: { coins: 10 } },
  { ev: 'visit', need: 1, match: (d) => d === 'meadow', text: '판자로 다리를 놓아 동쪽 초원섬으로 건너가기', hint: '웅크리기(Shift/⬇)를 하면 가장자리에서 안 떨어져요', reward: { coins: 15, items: { planks: 16 } } },
  { ev: 'tame', need: 1, match: (d) => d.species === 'sheep', text: '클로버로 양 길들이기', hint: '초원섬의 클로버 꽃을 캐면 씨앗이 나와요. 상점에서도 팔아요', reward: { coins: 25 } },
  { ev: 'fence', need: 8, text: '울타리 8개로 목장 만들기', hint: '울타리는 동물이 넘지 못해요', reward: { coins: 20, items: { fence: 8 } } },
  { ev: 'tame', need: 1, match: (d) => d.species === 'cow', text: '북쪽 숲섬에서 당근으로 소 길들이기', hint: '숲섬에는 야생 당근이 자라요', reward: { coins: 30 } },
  { ev: 'shear', need: 1, text: '가위로 양털 깎기', hint: '길들인 다 큰 양에게 가위를 쓰세요', reward: { coins: 15 } },
  { ev: 'mutant', need: 1, text: '희귀 유전자(황금·무지개) 동물 얻기', hint: '숨은 유전자끼리 짝지으면 나와요. 클로버를 먹이면 돌연변이가 잘 생겨요', reward: { coins: 100 } },
  { ev: 'dex', need: 10, text: '도감 10종 채우기', hint: '여러 색과 무늬를 모아 보세요', reward: { coins: 150 }, count: true },
  // ── 새 섬과 게시판 ──
  { ev: 'order', need: 1, text: '게시판에서 주문 하나 들어주기', hint: '출하 상자 옆 게시판을 탭하세요', reward: { coins: 20, items: { nametag: 1 } } },
  { ev: 'place', need: 1, match: (d) => d === 'chest', text: '상자를 만들어 놓기', hint: '가방 → 만들기에서 판자 8개로 만들어요', reward: { coins: 15 } },
  { ev: 'tame', need: 1, match: (d) => d.species === 'pig', text: '과수원섬에서 사과로 돼지 길들이기', hint: '북동쪽 과수원섬. 사과나무 잎을 캐거나 떨어진 사과를 주워요', reward: { coins: 30 } },
  { ev: 'tame', need: 1, match: (d) => d.species === 'duck', text: '연못섬에서 빵으로 오리 길들이기', hint: '남쪽 연못섬. 빵은 밀 3개로 만들어요', reward: { coins: 30 } },
  { ev: 'tame', need: 1, match: (d) => d.species === 'rabbit', text: '언덕섬에서 당근으로 토끼 길들이기', hint: '서쪽 언덕섬. 징검돌을 지나 다리를 놓아요', reward: { coins: 30 } },
  { ev: 'contest', need: 1, text: '품평회에 동물 내보내기', hint: '게시판의 품평회 탭. 주제에 맞는 동물을 골라요', reward: { coins: 25 } },
  { ev: 'order', need: 5, text: '주문 5개 더 들어주기', hint: '도전 주문은 보상이 커요', reward: { coins: 80, items: { clover4: 2 } } },
  { ev: 'contest_win', need: 1, text: '품평회에서 1등 하기', hint: '좋은 부모끼리 짝지어 수치를 높여요', reward: { coins: 120 } },
  { ev: 'dex', need: 30, text: '도감 30종 채우기', hint: '귀한 색과 띠무늬는 야생 동물의 숨은 유전자에 있어요', reward: { coins: 250 }, count: true },
  { ev: 'legend', need: 1, text: '전설의 별빛 동물 얻기', hint: '희귀 동물끼리, 네잎클로버를 먹여 짝지으면 별빛이 잘 나와요', reward: { coins: 500 } },
];

export class Quests {
  constructor() { this.idx = 0; this.prog = 0; }
  get cur() { return QUESTS[this.idx] || null; }
  // 완료되면 끝낸 퀘스트를 돌려준다
  event(type, data, value) {
    const q = this.cur;
    if (!q || q.ev !== type) return null;
    if (q.match && !q.match(data)) return null;
    if (q.count) this.prog = value; else this.prog += value ?? 1;
    if (this.prog >= q.need) { this.idx++; this.prog = 0; return q; }
    return null;
  }
  toJSON() { return { idx: this.idx, prog: this.prog }; }
  static from(o) { const q = new Quests(); if (o) { q.idx = o.idx | 0; q.prog = o.prog | 0; } return q; }
}
