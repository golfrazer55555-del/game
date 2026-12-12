// 0.25 목장 발전: 코인으로 사는 영구 강화 (목장 전체에 적용, 같이하기에서는 모두가 함께 누린다).
// 수천 코인부터 백만 코인 넘게까지, 돈이 모일 때마다 쓸 곳.
// eff: 단계별 효과 (0단계 = 강화 전) · prices: 다음 단계로 가는 값
export const UPGRADES = [
  { id: 'feed', icon: '🌾', name: '배부른 여물', eff: [1, 0.8, 0.6], prices: [5000, 30000], fmt: (e) => `배고파지는 속도 ×${e}` },
  { id: 'grow', icon: '🍼', name: '튼튼한 새끼', eff: [1, 1.3, 1.6], prices: [8000, 40000], fmt: (e) => `새끼 자라는 속도 ×${e}` },
  { id: 'crop', icon: '🌱', name: '기름진 밭', eff: [1, 1.15, 1.3], prices: [10000, 60000], fmt: (e) => `작물 자라는 속도 ×${e}` },
  { id: 'breed', icon: '💕', name: '사랑의 둥지', eff: [1, 0.8, 0.6], prices: [15000, 80000], fmt: (e) => `번식 뒤 기다리는 시간 ×${e}` },
  { id: 'prod', icon: '🥚', name: '부지런한 목장', eff: [1, 1.15, 1.3, 1.5], prices: [20000, 120000, 500000], fmt: (e) => `생산 속도 ×${e}` },
  { id: 'fee', icon: '🎩', name: '경매장 단골', eff: [0.05, 0.03, 0.01], prices: [25000, 150000], fmt: (e) => `경매 수수료 ${Math.round(e * 100)}%` },
  { id: 'mutate', icon: '✨', name: '돌연변이 연구', eff: [1, 1.25, 1.5, 2], prices: [60000, 300000, 1500000], fmt: (e) => `돌연변이 확률 ×${e}` },
];
export const UP = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));
export const upLevel = (village, id) => Math.min(UP[id] ? UP[id].prices.length : 0, (village && village.up && village.up[id]) | 0);
export const upEff = (village, id) => (UP[id] ? UP[id].eff[upLevel(village, id)] : 1);
// 다음 단계 값 (끝까지 올렸으면 0)
export const upNext = (village, id) => (UP[id] ? UP[id].prices[upLevel(village, id)] || 0 : 0);
export const upTotal = () => UPGRADES.reduce((s, u) => s + u.prices.reduce((a, b) => a + b, 0), 0);
