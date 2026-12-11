// 낚시와 요리: 물고기 표, 낚는 운, 조리대 요리, 먹으면 생기는 기운
import { gameDur } from './season.js';
// (그림 없이 숫자만 다루므로 단위 시험에서 바로 부를 수 있다)

// w: 낚일 무게(가능성). night: 밤에만, rain: 비 올 때만, rare: 귀한 것 (낚시 기운을 받으면 더 잘 낚인다), junk: 쓰레기
export const FISH = [
  { id: 'fish_crucian', name: '붕어', price: 6, w: 40, desc: '어느 물에서나 잘 낚이는 물고기.' },
  { id: 'fish_trout', name: '송어', price: 10, w: 26, desc: '맑은 연못에 사는 날쌘 물고기.' },
  { id: 'fish_carp', name: '잉어', price: 16, w: 15, desc: '크고 힘센 물고기.' },
  { id: 'fish_catfish', name: '메기', price: 26, w: 16, night: true, desc: '밤에만 나오는 수염 난 물고기.' },
  { id: 'fish_rainbow', name: '무지개송어', price: 42, w: 12, rain: true, desc: '비 오는 날에만 낚이는 빛깔 고운 송어.' },
  { id: 'fish_star', name: '별빛 물고기', price: 160, w: 2.2, night: true, rare: true, desc: '별이 뜬 밤에만 아주 가끔 낚여요. 몸이 반짝반짝 빛나요.' },
  { id: 'fish_gold', name: '황금잉어', price: 600, w: 0.5, rare: true, desc: '전설의 황금빛 잉어. 낚으면 큰 행운!' },
  { id: 'boot', name: '낡은 장화', price: 1, w: 7, junk: true, desc: '누가 연못에 버렸을까요…' },
];
export const FISH_BY = Object.fromEntries(FISH.map((f) => [f.id, f]));
// 요리 재료로 쓰는 '아무 물고기' (장화는 빼고, 싼 것부터 쓴다)
export const ANY_FISH = FISH.filter((f) => !f.junk).sort((a, b) => a.price - b.price).map((f) => f.id);

export const FISHING = {
  RANGE: 14,          // 찌를 던질 수 있는 거리
  WAIT: [3, 10],      // 입질까지 기다리는 시간(초) 범위
  BITE: 1.15,         // 입질: 이 시간 안에 탭해야 낚인다
  MIN_GAP: 2,         // 방장: 한 사람이 두 번 낚는 사이의 가장 짧은 시간 (빨리 낚기 막기)
  BUFF_WAIT: 0.55,    // 낚시 기운: 기다리는 시간 배수
  BUFF_RARE: 3,       // 낚시 기운: 귀한 물고기 무게 배수
  BUFF_JUNK: 0.3,     // 낚시 기운: 장화 무게 배수
};

// 지금 낚일 수 있는 것과 그 무게
export function fishTable({ night = false, rain = false, buff = false } = {}) {
  const out = [];
  for (const f of FISH) {
    if (f.night && !night) continue;
    if (f.rain && !rain) continue;
    let w = f.w;
    if (buff && f.rare) w *= FISHING.BUFF_RARE;
    if (buff && f.junk) w *= FISHING.BUFF_JUNK;
    out.push([f, w]);
  }
  return out;
}
// r: 0~1 사이 수 하나
export function fishRoll(r, ctx) {
  const t = fishTable(ctx);
  let s = t.reduce((a, [, w]) => a + w, 0) * Math.min(0.999999, Math.max(0, r));
  for (const [f, w] of t) { s -= w; if (s < 0) return f; }
  return t[t.length - 1][0];
}
export function biteWait(r, buff) {
  const [a, b] = FISHING.WAIT;
  return (a + (b - a) * r) * (buff ? FISHING.BUFF_WAIT : 1);
}

// 먹으면 생기는 기운 (초). 사람마다 따로
export const BUFFS = {
  speed: { name: '빠른 걸음', desc: '걸음과 달리기가 빨라져요', mul: 1.3 },
  fish: { name: '낚시 기운', desc: '입질이 빨리 오고 귀한 물고기가 잘 낚여요' },
};

// 조리대 요리. need의 'fish'는 아무 물고기
export const DISHES = [
  { id: 'dish_grilled', name: '생선구이', price: 24, need: { fish: 1 }, buff: { fish: 120 }, desc: '노릇노릇 구운 생선. 먹으면 2분 동안 낚시 기운이 나요.' },
  { id: 'dish_soup', name: '당근 수프', price: 42, need: { carrot: 3, milk: 1 }, buff: { speed: 180 }, desc: '따끈한 당근 수프. 먹으면 3분 동안 걸음이 빨라져요.' },
  { id: 'dish_omelet', name: '오믈렛', price: 46, need: { egg: 3, milk: 1 }, buff: { speed: 120 }, desc: '폭신한 오믈렛. 먹으면 2분 동안 걸음이 빨라져요.' },
  { id: 'dish_pie', name: '사과파이', price: 64, need: { apple: 3, wheat: 2, egg: 1 }, desc: '달콤한 사과파이. 비싸게 팔려요.' },
  { id: 'dish_stew', name: '생선 매운탕', price: 75, need: { fish: 2, carrot: 2 }, buff: { fish: 300 }, desc: '얼큰한 매운탕. 먹으면 5분 동안 낚시 기운이 나요.' },
  { id: 'dish_risotto', name: '송로버섯 리조또', price: 120, need: { truffle: 1, milk: 1, wheat: 2 }, desc: '향긋한 송로버섯 리조또. 아주 비싸게 팔려요.' },
  { id: 'dish_hashbrown', name: '감자전', price: 40, need: { potato: 3, egg: 1 }, desc: '바삭한 감자전. 그냥 팔아도 좋아요.' },
  { id: 'dish_tomatostew', name: '토마토 스튜', price: 72, need: { tomato: 2, potato: 2, carrot: 1 }, buff: { speed: 240 }, desc: '새콤한 토마토 스튜. 먹으면 4분 동안 걸음이 빨라져요.' },
  { id: 'dish_strawmilk', name: '딸기 우유', price: 52, need: { strawberry: 3, milk: 1 }, buff: { speed: 120 }, desc: '달콤한 딸기 우유. 먹으면 2분 동안 걸음이 빨라져요.' },
  { id: 'dish_porridge', name: '호박죽', price: 70, need: { pumpkin: 1, milk: 1 }, buff: { fish: 240 }, desc: '따끈한 호박죽. 먹으면 4분 동안 낚시 기운이 나요.' },
  { id: 'dish_goldcarp', name: '황금잉어 찜', price: 1500, need: { fish_gold: 1, carrot: 2 }, buff: { fish: 600, speed: 600 }, desc: '전설의 요리. 먹으면 10분 동안 낚시 기운과 빠른 걸음이 함께 나요.' },
];
export const DISH_BY = Object.fromEntries(DISHES.map((d) => [d.id, d]));

// 기운 남은 시간 → '2:05'
// 0.20: 현실 초가 아니라 게임 속 시간으로 (하루 = 24시간)
export function buffTime(s) { return gameDur(s); }
for (const d of DISHES) d.desc = d.desc.replace(/(\d+)분 동안/, (_, m) => `게임 시간 ${gameDur(m * 60)} 동안`);
// 기운 더하기: 같은 기운은 더 긴 쪽으로
export function addBuffs(buffs, add) {
  const out = { ...(buffs || {}) };
  for (const [k, s] of Object.entries(add || {})) if (BUFFS[k]) out[k] = Math.max(out[k] || 0, s);
  return out;
}
// 시간 흐르기: 다 된 기운은 지운다
export function tickBuffs(buffs, dt) {
  if (!buffs) return buffs;
  for (const k of Object.keys(buffs)) { buffs[k] -= dt; if (!(buffs[k] > 0)) delete buffs[k]; }
  return buffs;
}
