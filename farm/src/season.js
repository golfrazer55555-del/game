// 0.20: 달력과 계절 (그래픽과 무관한 순수 로직)
// - 게임 하루(TIME.DAY초)가 지나면 달력도 하루 넘어간다. 달마다 실제 날 수(윤년 포함)와 요일이 있다
// - 새 목장은 실제 오늘 날짜에서 시작하고, 예전 저장은 '지금 날'이 실제 오늘이 되게 맞춘다
// - 계절은 실제처럼: 3~5월 봄, 6~8월 여름, 9~11월 가을, 12~2월 겨울
// (config.js가 이 파일을 쓰므로 여기서는 아무것도 가져오지 않는다)
export const GAME_DAY = 600; // 게임 하루(초) = config TIME.DAY
const TIME = { DAY: GAME_DAY };

const DAY_MS = 86400000;
export const WEEK = ['일', '월', '화', '수', '목', '금', '토'];

export const SEASONS = {
  spring: { n: '봄', icon: '🌸', crop: 1.15, desc: '벚꽃이 피고 작물이 조금 빨리 자라요.' },
  summer: { n: '여름', icon: '☀️', crop: 1.0, desc: '비가 자주 와요. 바닷가 파라솔이 어울려요.' },
  autumn: { n: '가을', icon: '🍁', crop: 1.25, desc: '나뭇잎이 물들고, 수확의 계절이라 작물이 잘 자라요.' },
  winter: { n: '겨울', icon: '❄️', crop: 0.6, desc: '눈이 와요. 하늘이 뚫린 밭의 작물은 느리게 자라요 (온실·지붕 아래는 그대로).' },
};
export const SEASON_ORDER = ['spring', 'summer', 'autumn', 'winter'];
export function seasonOfMonth(m) { return m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter'; }

// 계절 행사: 그날 아침 모두에게 선물 (해마다 한 번)
// gift: { coins, items: { id: n } }
export const EVENTS = [
  { id: 'newyear', m: 1, d: 1, n: '새해 첫날', icon: '🎍', text: '새해 복 많이 받으세요!', gift: { coins: 1000, items: { clover4: 3 } }, order: ['radish', 6, '떡국집 할머니'] },
  { id: 'valentine', m: 2, d: 14, n: '밸런타인데이', icon: '💝', text: '사랑하는 동물에게 리본을 달아 주세요.', gift: { items: { ribbon: 1, clover4: 2 } }, order: ['milk', 8, '초콜릿 가게'] },
  { id: 'sakura', m: 4, d: 5, n: '벚꽃 축제', icon: '🌸', text: '봄맞이 벚꽃나무를 심어 보세요.', gift: { items: { cherry_tree: 1 } }, order: ['pea', 15, '벚꽃 도시락집'] },
  { id: 'children', m: 5, d: 5, n: '어린이날', icon: '🎈', text: '동물 친구들과 신나는 하루!', gift: { coins: 500, items: { party_hat: 1, clover4: 1 } }, order: ['egg', 10, '소풍 김밥집'] },
  { id: 'summerfest', m: 8, d: 1, n: '여름 축제', icon: '🏖️', text: '시원한 바닷가 파라솔을 선물로 드려요.', gift: { items: { parasol: 1 } }, order: ['watermelon', 6, '수박화채 가게'] },
  { id: 'chuseok', m: 9, d: 15, n: '한가위', icon: '🌕', text: '풍성한 한가위 보내세요!', gift: { coins: 2000, items: { sweetpotato: 10 } }, order: ['sweetpotato', 15, '차례상 준비하는 이장님'] },
  { id: 'halloween', m: 10, d: 31, n: '할로윈', icon: '🎃', text: '호박 등불과 마녀 모자를 드려요.', gift: { items: { pumpkin_lantern: 1, witch_hat: 1 } }, order: ['apple', 20, '사탕 사과 가게'] },
  { id: 'christmas', m: 12, d: 25, n: '크리스마스', icon: '🎄', text: '메리 크리스마스!', gift: { coins: 1000, items: { santa_hat: 1, xmas_tree: 1 } }, order: ['bread', 10, '크리스마스 빵집'] },
];

// 0.21: 기념일 주문·대회는 그날부터 사흘 동안 (그날 + 2일)
export const EVENT_DAYS = 3;

// 0.21: 계절 작물 — 그 계절에만 씨앗을 팔고, 하늘이 뚫린 밭에서는 그 계절에만 자란다 (온실·지붕 아래는 언제나)
// stage: 단계별 성장 시간(초), price: 거둔 것 값, seed: 씨앗 아이템(없으면 거둔 것을 그대로 심는다)
// pack: 상점 [개수, 값], yield: [기본 개수, 하나 더 나올 확률, 씨앗 개수]
export const SEASON_CROPS = {
  pea: { season: 'spring', n: '완두콩', stage: 45, price: 6, seed: 'seed_pea', seedN: '완두콩 씨앗', pack: [5, 20], yield: [3, 0.4, 1], col: 0x78c050, desc: '봄에 자라는 동글동글 완두콩.' },
  cabbage: { season: 'spring', n: '양배추', stage: 60, price: 18, seed: 'seed_cabbage', seedN: '양배추 씨앗', pack: [5, 40], yield: [1, 0.3, 1], col: 0xa8d878, desc: '봄 양배추. 아삭하고 달아요.' },
  watermelon: { season: 'summer', n: '수박', stage: 80, price: 32, seed: 'seed_watermelon', seedN: '수박씨', pack: [3, 45], yield: [1, 0, 2], col: 0x2e8a3a, desc: '여름의 맛, 커다란 수박. 오래 자라는 만큼 비싸요.' },
  corn: { season: 'summer', n: '옥수수', stage: 50, price: 7, seed: 'seed_corn', seedN: '옥수수 씨앗', pack: [5, 24], yield: [2, 0.5, 1], col: 0xf0c840, desc: '키 큰 여름 옥수수.' },
  sweetpotato: { season: 'autumn', n: '고구마', stage: 55, price: 7, seed: null, pack: [3, 18], yield: [2, 0.6, 0], col: 0xa0405a, desc: '가을 고구마. 그대로 심으면 다시 자라요.' },
  napa: { season: 'autumn', n: '배추', stage: 65, price: 18, seed: 'seed_napa', seedN: '배추 씨앗', pack: [5, 45], yield: [1, 0.2, 1], col: 0xd8e8a0, desc: '김장철 배추. 김치를 담가요.' },
  spinach: { season: 'winter', n: '시금치', stage: 40, price: 5, seed: 'seed_spinach', seedN: '시금치 씨앗', pack: [5, 16], yield: [3, 0.3, 1], col: 0x2e7a34, desc: '추위에 강한 겨울 시금치.' },
  radish: { season: 'winter', n: '무', stage: 55, price: 12, seed: 'seed_radish', seedN: '무 씨앗', pack: [5, 28], yield: [1, 0.5, 1], col: 0xf2f2ea, desc: '겨울 무. 시원한 국물 맛을 내요.' },
};
export const seedOfCrop = (k) => SEASON_CROPS[k].seed || k;
// 계절 씨앗 상점 목록
export const SEASON_SEEDS = Object.fromEntries(SEASON_ORDER.map((s) => [s, Object.entries(SEASON_CROPS).filter(([, c]) => c.season === s).map(([k, c]) => ({ id: seedOfCrop(k), n: c.pack[0], price: c.pack[1] }))]));

// 계절 한정 물건 (상점 → 장식·꾸미기에 그 계절에만 나온다)
export const SEASON_ITEMS = {
  spring: [{ id: 'cherry_tree', n: 1, price: 3000 }],
  summer: [{ id: 'parasol', n: 1, price: 1500 }],
  autumn: [{ id: 'pumpkin_lantern', n: 1, price: 800 }, { id: 'maple_tree', n: 1, price: 3000 }, { id: 'witch_hat', n: 1, price: 900 }],
  winter: [{ id: 'snowman', n: 1, price: 1200 }, { id: 'xmas_tree', n: 1, price: 5000 }, { id: 'santa_hat', n: 1, price: 900 }],
};
export const ALL_SEASON_ITEMS = [...SEASON_ORDER.flatMap((s) => SEASON_ITEMS[s]), ...SEASON_ORDER.flatMap((s) => SEASON_SEEDS[s])];

// 실제 오늘(이 기기 시계)의 날 번호 (1970-01-01 = 0)
export function todayEpoch(now = Date.now()) {
  const d = new Date(now);
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS);
}
// 저장에 달력 시작이 없으면: 지금 게임 날이 오늘이 되게
export function calStartFor(time, now = Date.now()) { return todayEpoch(now) - Math.floor(time / TIME.DAY); }

// 게임 시간 → 날짜
export function dateOf(cal0, time) {
  const day = Math.floor(time / TIME.DAY);
  const ep = (cal0 | 0) + day;
  const d = new Date(ep * DAY_MS);
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, dd = d.getUTCDate(), w = d.getUTCDay();
  const season = seasonOfMonth(m);
  return { y, m, d: dd, w, season, ep, day, event: EVENTS.find((e) => e.m === m && e.d === dd) || null };
}
// 0.21: 지금 열려 있는 기념일 (그날부터 EVENT_DAYS일 동안). ago: 며칠 지났는가
export function activeEvent(cal0, time) {
  for (let k = 0; k < EVENT_DAYS; k++) {
    const d = dateOf(cal0, time - k * TIME.DAY);
    if (d.event) return { ev: d.event, key: `${d.event.id}-${d.y}`, ago: k };
  }
  return null;
}
export const dateText = (dt, year = false) => `${year ? dt.y + '년 ' : ''}${dt.m}월 ${dt.d}일 (${WEEK[dt.w]})`;

// 다음 행사까지 (오늘 포함)
export function nextEvents(cal0, time, n = 3) {
  const out = [];
  const t = dateOf(cal0, time);
  for (let k = 0; k < 400 && out.length < n; k++) {
    const d = new Date((t.ep + k) * DAY_MS), m = d.getUTCMonth() + 1, dd = d.getUTCDate();
    const e = EVENTS.find((x) => x.m === m && x.d === dd);
    if (e) out.push({ ...e, inDays: k, y: d.getUTCFullYear() });
  }
  return out;
}
// 다음 계절까지 며칠
export function daysToNextSeason(cal0, time) {
  const t = dateOf(cal0, time);
  for (let k = 1; k < 120; k++) { const m = new Date((t.ep + k) * DAY_MS).getUTCMonth() + 1; if (seasonOfMonth(m) !== t.season) return k; }
  return 0;
}
// 게임 시간(초)을 '게임 속 시간'으로: 하루 TIME.DAY초 = 24시간
export function gameDur(sec) {
  const mins = Math.max(0, Math.round((sec / TIME.DAY) * 24 * 60));
  if (mins < 60) return `${Math.max(1, mins)}분`;
  const h = Math.floor(mins / 60), m = mins % 60;
  if (h < 24) return m >= 10 ? `${h}시간 ${Math.floor(m / 10) * 10}분` : `${h}시간`;
  const dd = Math.floor(h / 24), hh = h % 24;
  return hh ? `${dd}일 ${hh}시간` : `${dd}일`;
}
