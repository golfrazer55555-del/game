// 0.26: '목장 발전'(코인으로 사는 영구 강화)은 없앴다 — 효율 강화가 키우고 교배하는 재미를 흐리기 때문.
// 예전 저장 파일에 남은 단계만큼 쓴 코인을 돌려주려고 값 표만 남겨 둔다.
const PAID = {
  feed: [5000, 30000], grow: [8000, 40000], crop: [10000, 60000], breed: [15000, 80000],
  prod: [20000, 120000, 500000], fee: [25000, 150000], mutate: [60000, 300000, 1500000],
};
// village.up = { id: 단계 } → 그 단계까지 쓴 코인 합
export function upgradeRefund(up) {
  let sum = 0;
  for (const [id, lv] of Object.entries(up || {})) {
    const p = PAID[id];
    if (p) for (let i = 0; i < Math.min(p.length, lv | 0); i++) sum += p[i];
  }
  return sum;
}
