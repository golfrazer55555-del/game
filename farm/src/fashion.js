// 꾸미기 대회 (0.14): 가끔 열리는 이벤트. 주제(컨셉)에 어울리게 입힐수록 점수가 높다.
// 1등 상품은 돈으로 살 수 없는 그 주제만의 장식 (wear.js의 unique).
import { WEAR, wearColor, PALETTE } from './wear.js';
import { clamp, pick } from './util.js';
import { ANIMAL_FX } from './config.js';

export const FASHION = {
  EVERY: 5,        // 며칠마다 열리나
  DAYS: 3,         // 열려 있는 날 수
  PRIZE: [[600, 0], [300, 1], [150, 0]], // 1~3등: [코인, 네잎클로버] (1등은 주제 상품도)
  MEDAL: [4, 2, 1], // 0.24: 명예 메달 (0.25: 늘림)
};

// items: 어울리는 옷과 어울림 (3 아주 · 2 잘 · 1 조금) · colors: 어울리는 물감 번호 · animal: 어울리는 동물 색 글자(겉모습)
export const THEMES = {
  summer: { name: '여름 바닷가', desc: '햇살 아래 시원한 바닷가 나들이', items: { hat_straw: 3, melon_hat: 3, flower_crown: 2, scarf: 2, saddle: 2, boots: 2, socks: 1 }, colors: [2, 5, 1], animal: ['W', 'G', 'U', 'C'], prize: 'melon_hat' },
  royal: { name: '왕실 무도회', desc: '반짝이는 왕궁의 밤 무도회', items: { crown: 3, star_crown: 3, cape: 3, bowtie: 2, bell: 1, boots: 1, gold_boots: 2 }, colors: [7, 2, 0], animal: ['G', 'X', 'I', 'K'], prize: 'star_crown' },
  party: { name: '생일 잔치', desc: '모두 모여 축하하는 생일 파티', items: { party_hat: 3, balloons: 3, ribbon: 2, bell: 2, bowtie: 1, wings: 2, socks: 2 }, colors: [8, 2, 5], animal: ['P', 'R', 'W'], prize: 'balloons' },
  winter: { name: '겨울 눈꽃', desc: '포근하게 껴입은 눈 오는 날', items: { scarf: 3, snow_cape: 3, cape: 2, boots: 2, socks: 2, ribbon: 1, bell: 1 }, colors: [9, 5, 0], animal: ['W', 'U', 'K'], prize: 'snow_cape' },
  spring: { name: '봄 소풍', desc: '꽃이 핀 언덕으로 봄 소풍', items: { flower_crown: 3, butterfly_wings: 3, ribbon: 2, scarf: 1, saddle: 2, socks: 2, hat_straw: 1 }, colors: [3, 8, 2], animal: ['W', 'P', 'B', 'L'], prize: 'butterfly_wings' },
  angel: { name: '천사의 정원', desc: '구름 위 하얀 천사들의 정원', items: { wings: 3, halo: 3, flower_crown: 2, ribbon: 1, bell: 1, socks: 1 }, colors: [9, 2, 5], animal: ['W', 'I', 'X'], prize: 'halo' },
  farmer: { name: '목장 일꾼', desc: '부지런한 목장 일꾼 차림', items: { hat_straw: 2, scarf: 2, bell: 2, saddle: 2, boots: 3, gold_boots: 3 }, colors: [11, 0, 4], animal: ['B', 'M', 'K', 'O'], prize: 'gold_boots' },
};
export const THEME_IDS = Object.keys(THEMES);

const RIVALS = ['솔빛 목장', '바람언덕', '꼬마 농부', '해님 목장', '단풍 농원', '별똥별 목장', '구름다리', '포근 농장'];

// 점수 (100점 만점)와 무엇이 점수가 됐는지
export function fashionScore(themeId, a) {
  const T = THEMES[themeId];
  const out = { score: 0, item: 0, color: 0, full: 0, look: 0, off: 0, fx: 0 };
  if (!T || !a) return out;
  const wear = a.wear || {}, dye = a.dye || {};
  let fit = 0, colors = 0, off = 0, n = 0;
  for (const slot in wear) {
    const id = wear[slot];
    n++;
    const w = T.items[id] || 0;
    if (w) fit += w; else off++;
    if (T.colors.includes(wearColor(id, dye[slot]))) colors++;
  }
  out.item = Math.min(52, fit * 5.5);
  out.color = Math.min(24, colors * 6);
  out.full = n * 3;
  out.off = off * 5;
  out.look = (T.animal.includes(a.ph && a.ph.color) ? 6 : 0) + Math.round(((a.affection || 0) / 100) * 4);
  out.fx = (ANIMAL_FX[a.fx] && ANIMAL_FX[a.fx].fashion) || 0; // 0.26 특수 효과는 조금
  out.score = clamp(Math.round(out.item + out.color + out.full + out.look + out.fx - out.off), 0, 100);
  return out;
}

// 열려 있는 대회 번호 (안 열렸으면 -1)
export const fashionRound = (day) => (day >= FASHION.EVERY && day % FASHION.EVERY < FASHION.DAYS ? Math.floor(day / FASHION.EVERY) : -1);
// 다음 대회까지 남은 날
export function daysToFashion(day) {
  for (let d = 1; d <= FASHION.EVERY + 2; d++) if (fashionRound(day + d) >= 0 && fashionRound(day + d) !== fashionRound(day)) return d;
  return FASHION.EVERY;
}

export function makeFashion(round, r, level, last) {
  const ids = THEME_IDS.filter((t) => t !== last);
  const theme = pick(r, ids);
  const top = clamp(58 + level * 3, 58, 93);
  const names = [...RIVALS], rivals = [];
  for (let i = 0; i < 3; i++) {
    const name = names.splice((r() * names.length) | 0, 1)[0];
    rivals.push({ name, score: clamp(Math.round(top - i * 8 + (r() - 0.5) * 8), 20, 97) });
  }
  rivals.sort((x, y) => y.score - x.score);
  return { round, theme, rivals, entered: null, until: round * FASHION.EVERY + FASHION.DAYS };
}

export function fashionReward(themeId, place) {
  const p = FASHION.PRIZE[place - 1];
  if (!p) return { coins: 20, items: {} };
  const items = {};
  if (p[1]) items.clover4 = p[1];
  if (place === 1) items[THEMES[themeId].prize] = 1;
  if (FASHION.MEDAL[place - 1]) items.medal = FASHION.MEDAL[place - 1]; // 0.24
  return { coins: p[0], items };
}

// 대회 설명 한 줄: 어울리는 옷과 색
export function themeHint(themeId) {
  const T = THEMES[themeId];
  const best = Object.entries(T.items).filter(([id]) => !WEAR[id].unique).sort((a, b) => b[1] - a[1]).map(([id, w]) => `${WEAR[id].name}${w >= 3 ? '★' : ''}`);
  return { items: best, colors: T.colors.map((c) => PALETTE[c].n) };
}
