// 돌연변이 색: 번식할 때 돌연변이로만 생긴다 (모든 동물이 같은 목록).
// 글자(k)는 저장 파일에 들어가므로 바꾸지 말 것. 보통 색 글자(W,B,K,L,P,U,O,C,A,M)·무늬 글자(N,S,T)와 겹치지 않게.
// 목록에서 앞에 있을수록 우성 (두 돌연변이를 함께 가지면 앞의 것이 보인다). 보통 색보다는 모두 열성.
//
// rare: 2 희귀 · 3 아주 희귀 · 4 전설 · 5 신화
// mut: 돌연변이로 생길 때의 무게
// boost: 희귀 동물끼리 짝지을 때의 무게 (없으면 mut, 아주 희귀 이상은 mut×3). 은하수는 이때만 생긴다
// v: 생산물 이름 꼬리 (egg_gold)   mul: 생산물 값 배수   wool: 양털 값
// look: 몸 그리기 — shine 금속 광택 | gem 보석 반짝임 | stripes 무지개 띠 | bands 앞에서 뒤로 바뀌는 색 | stars 밤하늘 별 | galaxy 은하
// cols: 띠 색 (stripes·bands·galaxy)   glow: 둘레 빛   text: 숨은 유전자 글씨 (CSS 색이나 그러데이션)   shadow: 글씨 빛
export const RAINBOW = [0xf05454, 0xfaa63c, 0xf6e04e, 0x5cc86e, 0x5a96f0, 0xaa6ee6];

export const MUTANTS = [
  { k: 'G', n: '황금', rare: 2, mut: 10, v: 'gold', mul: 16, wool: 220, hex: 0xf0c02a, look: 'shine', glow: 0xffe066, text: '#ffd23c' },
  { k: 'R', n: '무지개', rare: 3, mut: 3, v: 'rainbow', mul: 30, wool: 450, hex: 0xff6fb0, look: 'stripes', cols: RAINBOW, glow: 0xff9ad0,
    text: 'linear-gradient(90deg,#ff6b6b,#ffb347,#ffe96b,#6fdc7f,#6fa8ff,#c08bff)' },
  { k: 'X', n: '별빛', rare: 4, mut: 1, v: 'star', mul: 80, wool: 1200, hex: 0x1d2350, look: 'stars', glow: 0x9fb4ff, text: '#d0dbff', shadow: '#6f80ff' },
  { k: 'I', n: '은하수', rare: 5, mut: 0, boost: 1, v: 'galaxy', mul: 220, wool: 3000, hex: 0x2a1858, look: 'galaxy', cols: [0x2a1858, 0x6a2c9a, 0xd06ac8, 0x4a6ee0], glow: 0xd8a8ff,
    text: 'linear-gradient(90deg,#a98bff,#ff8be0,#8cbcff,#f0dcff)', shadow: '#b070ff' },
];
// 0.13에서 없앤 색 → 같은 희귀도의 남은 색 (예전 저장 파일을 고칠 때)
export const OLD_MUTANT = { V: 'G', Y: 'G', E: 'R', Q: 'R', D: 'R', Z: 'X', F: 'X' };
export const OLD_VARIANT = { silver: 'gold', ruby: 'gold', emerald: 'rainbow', sapphire: 'rainbow', sunset: 'rainbow', aurora: 'star', flame: 'star' };
export const MUTANT = Object.fromEntries(MUTANTS.map((m) => [m.k, m]));
// 생산물 꼬리 → 돌연변이 (gold → 황금)
export const BY_VARIANT = Object.fromEntries(MUTANTS.map((m) => [m.v, m]));

export const rgb = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
export const css = (hex) => '#' + hex.toString(16).padStart(6, '0');

// 색 견본·글씨 (CSS)
export function swatchCSS(m) {
  if (m.look === 'stripes' || m.look === 'bands') return `linear-gradient(90deg,${m.cols.map(css).join(',')})`;
  if (m.look === 'stars') return `radial-gradient(circle at 30% 30%, #ffe58a 1px, transparent 2px), radial-gradient(circle at 70% 60%, #fff 1px, transparent 2px), ${css(m.hex)}`;
  if (m.look === 'galaxy') return `radial-gradient(circle at 25% 35%, #fff 1px, transparent 2px), radial-gradient(circle at 72% 65%, #ffd0f4 1px, transparent 2px), linear-gradient(135deg,${m.cols.map(css).join(',')})`;
  return css(m.hex);
}
