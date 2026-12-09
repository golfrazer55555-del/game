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
  { k: 'G', n: '황금', rare: 2, mut: 10, v: 'gold', mul: 16, wool: 110, hex: 0xf0c02a, look: 'shine', glow: 0xffe066, text: '#ffd23c' },
  { k: 'V', n: '은빛', rare: 2, mut: 8, v: 'silver', mul: 12, wool: 90, hex: 0xc4ccd8, look: 'shine', glow: 0xeef4ff, text: '#e4ebf5', shadow: '#9fb0c8' },
  { k: 'Y', n: '루비', rare: 2, mut: 7, v: 'ruby', mul: 14, wool: 100, hex: 0xc81e3c, look: 'gem', glow: 0xff6a86, text: '#ff5f7c' },
  { k: 'R', n: '무지개', rare: 3, mut: 3, v: 'rainbow', mul: 30, wool: 160, hex: 0xff6fb0, look: 'stripes', cols: RAINBOW, glow: 0xff9ad0,
    text: 'linear-gradient(90deg,#ff6b6b,#ffb347,#ffe96b,#6fdc7f,#6fa8ff,#c08bff)' },
  { k: 'E', n: '에메랄드', rare: 3, mut: 3, v: 'emerald', mul: 26, wool: 150, hex: 0x18a864, look: 'gem', glow: 0x7cf0b0, text: '#45e595' },
  { k: 'Q', n: '사파이어', rare: 3, mut: 3, v: 'sapphire', mul: 26, wool: 150, hex: 0x2452c4, look: 'gem', glow: 0x88aaff, text: '#7aa2ff' },
  { k: 'D', n: '노을', rare: 3, mut: 2.5, v: 'sunset', mul: 32, wool: 170, hex: 0xf07a4a, look: 'bands', cols: [0xffcf5a, 0xf8914a, 0xe8606e, 0x9c4ea4], glow: 0xffa070,
    text: 'linear-gradient(90deg,#ffd166,#ff8c5a,#f05d7a,#c27ae0)' },
  { k: 'X', n: '별빛', rare: 4, mut: 1, v: 'star', mul: 80, wool: 420, hex: 0x1d2350, look: 'stars', glow: 0x9fb4ff, text: '#d0dbff', shadow: '#6f80ff' },
  { k: 'Z', n: '오로라', rare: 4, mut: 0.8, v: 'aurora', mul: 85, wool: 440, hex: 0x30c8a8, look: 'bands', cols: [0x2fe0a0, 0x38b8e8, 0x7468ec, 0xc46ee2], glow: 0x80ffd8,
    text: 'linear-gradient(90deg,#4ff0b0,#4cc8ff,#9a8cff,#e88cff)', shadow: '#40d8c0' },
  { k: 'F', n: '불꽃', rare: 4, mut: 0.8, v: 'flame', mul: 85, wool: 440, hex: 0xf05a20, look: 'bands', cols: [0xfff07a, 0xffae2e, 0xf25a1e, 0xb81e18], glow: 0xffa040,
    text: 'linear-gradient(90deg,#fff07a,#ffae2e,#ff6a2a,#ff3a3a)', shadow: '#ff7a20' },
  { k: 'I', n: '은하수', rare: 5, mut: 0, boost: 1, v: 'galaxy', mul: 220, wool: 1100, hex: 0x2a1858, look: 'galaxy', cols: [0x2a1858, 0x6a2c9a, 0xd06ac8, 0x4a6ee0], glow: 0xd8a8ff,
    text: 'linear-gradient(90deg,#a98bff,#ff8be0,#8cbcff,#f0dcff)', shadow: '#b070ff' },
];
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
