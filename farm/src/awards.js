// 도감·대회 보상 (0.18): 다 모으면 한 번만 받는다. 특별 장식은 돈으로 살 수 없다.
import { SPECIES, allPhenotypes } from './genetics.js';
import { FISH } from './fishing.js';
import { THEME_IDS, THEMES as FASHION_THEMES } from './fashion.js';

// 돈으로 살 수 없는 보상 장식 (떨어뜨려 섬 밖으로 빠져도 되돌아온다)
import { EV_TROPHY } from './blocks.js';
export const AWARD_DECOR = ['expo_statue', 'expo_arch', 'hall_of_fame', 'honor_monument', 'dex_trophy', 'fish_fountain', 'star_stage', 'event_trophy', ...EV_TROPHY.map((e) => 'trophy_' + e)];

// key: stats.awards에 적는 이름 · prog(g) → [모은 수, 모두] · reward: { coins, items }
export const AWARDS = [
  ...Object.keys(SPECIES).map((sp) => ({
    key: 'sp_' + sp,
    name: `${SPECIES[sp].name} 품종 모두`,
    prog: (s) => { const all = allPhenotypes(sp); const got = (s.dex && s.dex[sp]) || []; return [all.filter((p) => got.includes(p.key)).length, all.length]; },
    reward: { coins: 500, items: { clover4: 1 } },
  })),
  {
    key: 'dex_all', name: '품종 도감 완성 (기본 동물 6종)',
    prog: (s) => { let n = 0, t = 0; for (const sp in SPECIES) { if (SPECIES[sp].exotic) continue; const all = allPhenotypes(sp), got = (s.dex && s.dex[sp]) || []; t += all.length; n += all.filter((p) => got.includes(p.key)).length; } return [n, t]; },
    reward: { coins: 3000, items: { dex_trophy: 1 } },
  },
  {
    key: 'fish_all', name: '물고기 도감 완성',
    prog: (s) => { const log = s.fishLog || {}; return [FISH.filter((f) => log[f.id]).length, FISH.length]; },
    reward: { coins: 2000, items: { fish_fountain: 1 } },
  },
  {
    key: 'fashion_all', name: '꾸미기 대회 모든 주제 우승',
    prog: (s) => { const w = s.fashionWins || {}; return [THEME_IDS.filter((t) => w[t] > 0).length, THEME_IDS.length]; },
    reward: { coins: 3000, items: { star_stage: 1 } },
  },
];
export const AWARD = Object.fromEntries(AWARDS.map((a) => [a.key, a]));

// s: { dex, fishLog, fashionWins } · got: 이미 받은 것 {key: 1}. 새로 받을 보상 목록
export function newAwards(s, got = {}) {
  return AWARDS.filter((a) => { if (got[a.key]) return false; const [n, t] = a.prog(s); return t > 0 && n >= t; });
}

// 대회 주제 이름 (보상 설명용)
export const fashionThemeNames = () => THEME_IDS.map((t) => FASHION_THEMES[t].name);
