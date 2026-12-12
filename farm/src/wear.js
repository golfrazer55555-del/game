// 동물 옷·장식 (0.13~). 상점 → 꾸미기에서 사서, 들고 동물을 탭하면 입혀요.
// 자리(slot): head 머리 · neck 목 · back 등 · feet 발. 한 자리에 하나씩.
// 저장: a.wear = { head: 'hat_straw', neck: 'scarf', … } · a.dye = { head: 3, … } (물감 번호, 없으면 본디 색)
// 모양은 작은 상자들로 그린다: box(w, h, d, x, y, z, 색)
// c: 본디 색이 어느 물감에 가까운지 (꾸미기 대회 색 점수) · dye: 물들일 수 있는가
// unique: 꾸미기 대회 1등 상품 (상점에 없고, 팔 수 없다)
export const WEAR = {
  hat_straw: { slot: 'head', name: '밀짚모자', price: 300, c: 2, dye: true, desc: '햇볕 가리는 동그란 밀짚모자.' },
  ribbon: { slot: 'head', name: '리본', price: 250, c: 8, dye: true, desc: '머리 위에 다는 리본.' },
  flower_crown: { slot: 'head', name: '꽃 화관', price: 600, c: 8, dye: true, desc: '들꽃을 엮은 화관.' },
  party_hat: { slot: 'head', name: '고깔모자', price: 400, c: 8, dye: true, desc: '생일 잔치 같은 알록달록 고깔모자.' },
  crown: { slot: 'head', name: '왕관', price: 5000, c: 2, dye: true, desc: '반짝이는 왕관. 품평회 1등에게 딱!' },
  scarf: { slot: 'neck', name: '스카프', price: 350, c: 0, dye: true, desc: '목에 두르는 스카프.' },
  bowtie: { slot: 'neck', name: '나비넥타이', price: 300, c: 6, dye: true, desc: '멋쟁이 나비넥타이.' },
  bell: { slot: 'neck', name: '방울 목걸이', price: 500, c: 11, dye: true, desc: '걸을 때마다 딸랑일 것 같은 금방울 목걸이.' },
  cape: { slot: 'back', name: '망토', price: 700, c: 0, dye: true, desc: '등에 두르는 폭신한 망토.' },
  saddle: { slot: 'back', name: '안장', price: 900, c: 11, dye: true, desc: '가죽 안장과 금빛 등자.' },
  wings: { slot: 'back', name: '작은 날개', price: 1500, c: 9, dye: true, desc: '등에 다는 깃털 날개.' },
  boots: { slot: 'feet', name: '장화', price: 450, c: 2, dye: true, desc: '네 발(두 발)에 신는 장화.' },
  socks: { slot: 'feet', name: '줄무늬 양말', price: 200, c: 9, dye: true, desc: '폭신한 줄무늬 양말.' },
  // ── 0.20 계절 한정 (그 계절에만 상점에 나와요) ──
  witch_hat: { slot: 'head', name: '마녀 모자', price: 900, c: 10, dye: true, season: 'autumn', desc: '가을 한정. 뾰족한 할로윈 마녀 모자.' },
  santa_hat: { slot: 'head', name: '산타 모자', price: 900, c: 0, dye: true, season: 'winter', desc: '겨울 한정. 하얀 방울이 달린 빨간 산타 모자.' },
  // ── 꾸미기 대회 1등 상품 (돈으로 살 수 없어요) ──
  melon_hat: { slot: 'head', name: '수박 모자', unique: true, c: 4, desc: '여름 바닷가 꾸미기 대회 우승 상품. 시원한 수박 껍질 모자.' },
  star_crown: { slot: 'head', name: '별빛 왕관', unique: true, c: 7, desc: '왕실 무도회 꾸미기 대회 우승 상품. 밤하늘 별이 박힌 왕관.' },
  halo: { slot: 'head', name: '천사의 후광', unique: true, c: 2, desc: '천사의 정원 꾸미기 대회 우승 상품. 머리 위에 둥실 떠 있어요.' },
  balloons: { slot: 'back', name: '풍선 다발', unique: true, c: 8, desc: '생일 잔치 꾸미기 대회 우승 상품. 등에 매단 알록달록 풍선.' },
  butterfly_wings: { slot: 'back', name: '나비 날개', unique: true, c: 7, desc: '봄 소풍 꾸미기 대회 우승 상품. 보랏빛 나비 날개.' },
  snow_cape: { slot: 'back', name: '눈꽃 망토', unique: true, c: 5, desc: '겨울 눈꽃 꾸미기 대회 우승 상품. 눈송이가 반짝이는 망토.' },
  // ── 0.24: 명예 메달로 바꾸는 것 (돈으로 살 수 없어요) ──
  laurel: { slot: 'head', name: '황금 월계관', unique: true, medal: true, c: 4, desc: '명예 메달로 받는 월계관. 초록 잎 사이로 금빛 열매가 반짝여요.' },
  medal_cape: { slot: 'back', name: '명예 망토', unique: true, medal: true, c: 6, desc: '명예 메달로 받는 짙푸른 망토. 금빛 테두리와 메달 무늬.' },
  // 0.25 계절 한정 메달 교환 (그 계절에만 바꿀 수 있어요)
  sakura_crown: { slot: 'head', name: '벚꽃 화관', unique: true, medal: true, c: 8, desc: '봄 한정 메달 교환품. 분홍 벚꽃을 엮은 화관.' },
  flower_lei: { slot: 'neck', name: '꽃 목걸이', unique: true, medal: true, c: 1, desc: '여름 한정 메달 교환품. 알록달록한 하와이 꽃 목걸이.' },
  acorn_hat: { slot: 'head', name: '도토리 모자', unique: true, medal: true, c: 11, desc: '가을 한정 메달 교환품. 반질반질한 도토리 깍정이 모자.' },
  earmuffs: { slot: 'head', name: '털 귀마개', unique: true, medal: true, c: 9, desc: '겨울 한정 메달 교환품. 폭신한 흰 털 귀마개.' },
  medal_ribbon: { slot: 'neck', name: '명예 메달 목걸이', unique: true, medal: true, c: 2, desc: '명예 메달로 받는 목걸이. 빨강·파랑 리본에 커다란 금메달.' },
  gold_boots: { slot: 'feet', name: '황금 장화', unique: true, c: 2, desc: '목장 일꾼 꾸미기 대회 우승 상품. 번쩍이는 황금 장화.' },
  // 0.26 옷 가게 (마을에 옷 가게를 지으면 그곳에서만 판다. 계절 신상은 그 계절에만)
  beret: { slot: 'head', name: '베레모', price: 60000, c: 0, dye: true, shop: 'tailor', desc: '옷 가게 신상. 비스듬히 얹은 화가의 베레모.' },
  pearl_necklace: { slot: 'neck', name: '진주 목걸이', price: 90000, c: 9, shop: 'tailor', desc: '옷 가게 신상. 하얀 진주를 꿴 목걸이.' },
  knit_vest: { slot: 'back', name: '니트 조끼', price: 120000, c: 3, dye: true, shop: 'tailor', desc: '옷 가게 신상. 줄무늬가 들어간 포근한 니트 조끼.' },
  tulip_hat: { slot: 'head', name: '튤립 모자', price: 150000, c: 0, dye: true, shop: 'tailor', season: 'spring', desc: '옷 가게 봄 신상. 튤립 꽃봉오리 모양 모자.' },
  sunglasses: { slot: 'head', name: '선글라스', price: 150000, c: 10, shop: 'tailor', season: 'summer', desc: '옷 가게 여름 신상. 머리 위에 척 올린 선글라스.' },
  leaf_scarf: { slot: 'neck', name: '단풍 목도리', price: 150000, c: 1, dye: true, shop: 'tailor', season: 'autumn', desc: '옷 가게 가을 신상. 단풍잎이 달랑이는 목도리.' },
  pompom_beanie: { slot: 'head', name: '방울 털모자', price: 150000, c: 6, dye: true, shop: 'tailor', season: 'winter', desc: '옷 가게 겨울 신상. 꼭대기에 털방울이 달린 털모자.' },
  // 0.26 동물 전시장 등급 보상
  expo_rosette: { slot: 'neck', name: '전시장 로제트', unique: true, c: 4, desc: '동물 전시장이 「동네 구경거리」가 되면 받는 금빛 로제트 배지.' },
};
export const WEAR_SLOTS = { head: '머리', neck: '목', back: '등', feet: '발' };
export const isWear = (id) => !!WEAR[id];

// 물감
export const PALETTE = [
  { n: '빨강', hex: 0xd83a3a }, { n: '주황', hex: 0xf08a30 }, { n: '노랑', hex: 0xf2c230 }, { n: '연두', hex: 0x8ac840 },
  { n: '초록', hex: 0x3a9a48 }, { n: '하늘', hex: 0x6ab8ff }, { n: '파랑', hex: 0x3a6ae0 }, { n: '보라', hex: 0x9a5ae0 },
  { n: '분홍', hex: 0xf47eaa }, { n: '흰색', hex: 0xf2f2f2 }, { n: '검정', hex: 0x34343c }, { n: '갈색', hex: 0x8a5a34 },
];
// 입은 것의 색 번호 (물들였으면 그 색, 아니면 본디 색)
export const wearColor = (id, dye) => (WEAR[id] && WEAR[id].dye && Number.isInteger(dye) && PALETTE[dye] ? dye : WEAR[id] ? WEAR[id].c : -1);

const shade = (hex, k) => {
  const r = Math.min(255, Math.round(((hex >> 16) & 255) * k)), g = Math.min(255, Math.round(((hex >> 8) & 255) * k)), b = Math.min(255, Math.round((hex & 255) * k));
  return (r << 16) | (g << 8) | b;
};

// 종마다 붙일 자리
// head: 머리(머리 모델 안쪽 좌표) 윗면 높이 t, 폭 w, 앞뒤 z
// neck: 몸 좌표에서 목 앞쪽 y, z, 폭 w (sheared: 털 깎은 양)
// back: 몸 좌표에서 등 윗면 높이 t, 몸 폭 w, 몸 길이 d, 가운데 z
const FIT = {
  chicken: { head: { t: 0.27, w: 0.24, z: -0.02 }, neck: { y: 0.6, z: 0.27, w: 0.24 }, back: { t: 0.65, w: 0.38, d: 0.5, z: 0 } },
  sheep: { head: { t: 0.25, w: 0.36, z: -0.04 }, neck: { y: 0.74, z: 0.54, w: 0.4 }, sheared: { y: 0.72, z: 0.46, w: 0.36 },
    back: { t: 1.08, w: 0.72, d: 0.98, z: 0 }, backSheared: { t: 0.97, w: 0.56, d: 0.86, z: 0 } },
  pig: { head: { t: 0.22, w: 0.44, z: -0.04 }, neck: { y: 0.5, z: 0.52, w: 0.46 }, back: { t: 0.9, w: 0.7, d: 1.0, z: 0 } },
  rabbit: { head: { t: 0.12, w: 0.24, z: 0.04 }, neck: { y: 0.27, z: 0.24, w: 0.22 }, back: { t: 0.42, w: 0.32, d: 0.46, z: -0.02 } },
  duck: { head: { t: 0.14, w: 0.2, z: -0.02 }, neck: { y: 0.5, z: 0.18, w: 0.16 }, back: { t: 0.47, w: 0.34, d: 0.5, z: 0 } },
  cow: { head: { t: 0.23, w: 0.42, z: -0.04 }, neck: { y: 0.98, z: 0.68, w: 0.5 }, back: { t: 1.34, w: 0.82, d: 1.3, z: 0 } },
  alpaca: { head: { t: 0.18, w: 0.28, z: -0.02 }, neck: { y: 1.34, z: 0.53, w: 0.3 }, sheared: { y: 1.34, z: 0.5, w: 0.26 },
    back: { t: 1.3, w: 0.64, d: 1.0, z: 0 }, backSheared: { t: 1.26, w: 0.56, d: 0.92, z: 0 } },
  goat: { head: { t: 0.14, w: 0.26, z: -0.02 }, neck: { y: 0.98, z: 0.47, w: 0.22 }, back: { t: 0.99, w: 0.46, d: 0.8, z: 0 } },
  goose: { head: { t: 0.13, w: 0.18, z: -0.02 }, neck: { y: 0.72, z: 0.34, w: 0.14 }, back: { t: 0.64, w: 0.42, d: 0.62, z: 0 } },
  peacock: { head: { t: 0.09, w: 0.14, z: -0.02 }, neck: { y: 0.86, z: 0.25, w: 0.12 }, back: { t: 0.78, w: 0.34, d: 0.5, z: 0 } },
};

const STRAW = 0xe8c86a, STRAW_D = 0xc8a048, RED = 0xd83a3a, GOLD = 0xf2c230, GOLD_D = 0xc89a18, WHITE = 0xf6f6f2;
// 물들인 색 (없으면 null)
const dyed = (id, dye) => (WEAR[id] && WEAR[id].dye && Number.isInteger(dye) && PALETTE[dye] ? PALETTE[dye].hex : null);

// 머리에 쓰는 것 (머리 좌표)
export function wearHead(id, species, box, dye) {
  const f = FIT[species] && FIT[species].head;
  if (!f || !WEAR[id] || WEAR[id].slot !== 'head') return;
  const { t, w, z } = f;
  const m = dyed(id, dye);
  if (id === 'hat_straw') {
    const body = m ?? STRAW, top = m ? shade(m, 0.85) : STRAW_D, band = m ? (m === 0xf2f2f2 ? RED : shade(m, 0.55)) : RED;
    box(w * 1.6, 0.03, w * 1.6, 0, t + 0.015, z, body);
    box(w * 0.86, 0.12, w * 0.86, 0, t + 0.09, z, body);
    box(w * 0.9, 0.035, w * 0.9, 0, t + 0.05, z, band);
    box(w * 0.7, 0.02, w * 0.7, 0, t + 0.16, z, top);
  } else if (id === 'ribbon') {
    const c = m ?? 0xf47eaa, s = Math.max(0.16, w * 0.6), x = w * 0.18;
    box(s * 0.28, s * 0.3, s * 0.22, x, t + s * 0.16, z, shade(c, 0.85));
    box(s * 0.5, s * 0.46, s * 0.14, x - s * 0.38, t + s * 0.2, z, c);
    box(s * 0.5, s * 0.46, s * 0.14, x + s * 0.38, t + s * 0.2, z, c);
  } else if (id === 'flower_crown') {
    box(w * 1.0, 0.04, w * 1.0, 0, t + 0.02, z, 0x5a9a48);
    const cols = m ? [m, 0xffffff, shade(m, 0.8), 0xffe066] : [0xf47eaa, 0xffe066, 0xffffff, 0xa07ae8, 0xff9a5a, 0x7ac0ff];
    const r = w * 0.5, d = 0.05;
    let i = 0;
    for (const [px, pz] of [[-r, -r], [0, -r], [r, -r], [r, 0], [r, r], [0, r], [-r, r], [-r, 0]]) box(d, d, d, px, t + 0.05, z + pz, cols[i++ % cols.length]);
  } else if (id === 'party_hat') {
    const cols = m ? [m, WHITE, m, WHITE] : [0xf47eaa, 0xffe066, 0x6ab8ff, 0xf47eaa];
    const s = Math.min(w, 0.3);
    [[0.62, 0.07], [0.46, 0.07], [0.3, 0.07], [0.16, 0.06]].forEach(([k, h], i) => box(s * k, h, s * k, 0, t + 0.035 + i * 0.07, z, cols[i]));
    box(0.06, 0.06, 0.06, 0, t + 0.31, z, m && m === 0xf2f2f2 ? 0xffe066 : 0xffffff);
  } else if (id === 'crown' || id === 'star_crown') {
    const star = id === 'star_crown';
    const c = star ? 0x232a6a : (m ?? GOLD), c2 = star ? 0x3a3f8a : shade(c, 0.82);
    const s = Math.min(w, 0.36) * 0.8, tall = star ? 0.11 : 0.07;
    box(s, 0.07, s, 0, t + 0.035, z, c);
    for (const [px, pz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(0.05, tall, 0.05, px * (s / 2 - 0.025), t + 0.07 + tall / 2, z + pz * (s / 2 - 0.025), c2);
    for (const [px, pz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) box(0.04, 0.05, 0.04, px * (s / 2 - 0.02), t + 0.09, z + pz * (s / 2 - 0.02), c);
    box(0.05, 0.04, 0.012, 0, t + 0.035, z + s / 2 + 0.006, star ? 0xfff0a0 : 0xe03050);
    if (star) {
      for (const [px, pz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(0.035, 0.035, 0.035, px * (s / 2 - 0.025), t + 0.07 + tall + 0.02, z + pz * (s / 2 - 0.025), 0xffe680);
      for (const [px, pz] of [[-0.25, 1], [0.25, 1], [1, 0.3], [-1, -0.3]]) box(0.018, 0.018, 0.014, px * s / 2, t + 0.05, z + pz * (s / 2 + 0.004), 0xffffff);
    }
  } else if (id === 'witch_hat') {
    const c = m ?? 0x34343c, band = m === 0xf2c230 ? 0x9a5ae0 : 0xf2c230, s = Math.min(w, 0.34);
    box(s * 1.7, 0.03, s * 1.7, 0, t + 0.015, z, c);
    [[0.8, 0.08], [0.62, 0.08], [0.44, 0.08], [0.28, 0.08], [0.14, 0.07]].forEach(([k, h], i) => box(s * k, h, s * k, i > 2 ? s * 0.06 * (i - 2) : 0, t + 0.07 + i * 0.08, z, i === 0 ? band : c));
  } else if (id === 'santa_hat') {
    const c = m ?? 0xd83a3a, s = Math.min(w, 0.34);
    box(s * 1.08, 0.06, s * 1.08, 0, t + 0.03, z, 0xf8f8f8);
    [[0.86, 0.08], [0.64, 0.08], [0.44, 0.07], [0.26, 0.07]].forEach(([k, h], i) => box(s * k, h, s * k, s * 0.08 * i, t + 0.1 + i * 0.075, z, c));
    box(0.07, 0.07, 0.07, s * 0.36, t + 0.37, z, 0xf8f8f8);
  } else if (id === 'melon_hat') {
    box(w * 0.98, 0.05, w * 0.98, 0, t + 0.025, z, 0x2c7a34);
    box(w * 0.9, 0.08, w * 0.9, 0, t + 0.09, z, 0x4caa44);
    for (const k of [-0.3, 0, 0.3]) box(0.03, 0.082, w * 0.91, k * w, t + 0.09, z, 0x2c7a34);
    box(w * 0.76, 0.03, w * 0.76, 0, t + 0.145, z, 0xe84a5a);
    for (const [px, pz] of [[-0.2, -0.15], [0.15, -0.2], [0.05, 0.15], [-0.15, 0.2], [0.22, 0.1]]) box(0.025, 0.012, 0.035, px * w, t + 0.165, z + pz * w, 0x222222);
  } else if (id === 'laurel') {
    // 0.24 황금 월계관: 초록 잎 고리 + 금빛 열매, 앞에 작은 금 매듭
    const r = Math.max(0.1, w * 0.46), y = t + 0.04, leaf = 0x3f9a4a, leafL = 0x6cc45a, berry = 0xf2c230;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, px = Math.cos(a) * r, pz = Math.sin(a) * r;
      box(0.06, 0.05, 0.06, px, y + (i % 2) * 0.02, z + pz, i % 2 ? leafL : leaf);
      if (i % 3 === 0) box(0.035, 0.035, 0.035, px * 1.08, y + 0.05, z + pz * 1.08, berry);
    }
    box(0.08, 0.05, 0.03, 0, y + 0.01, z + r + 0.02, GOLD);
  } else if (id === 'sakura_crown') {
    // 0.25 벚꽃 화관: 초록 고리 위 분홍 꽃 (가운데 노랑)
    box(w * 1.0, 0.04, w * 1.0, 0, t + 0.02, z, 0x6a9a48);
    const r = w * 0.5;
    for (const [px, pz] of [[-r, -r], [0, -r], [r, -r], [r, 0], [r, r], [0, r], [-r, r], [-r, 0]]) {
      box(0.07, 0.04, 0.07, px, t + 0.055, z + pz, 0xf6b0c8);
      box(0.03, 0.045, 0.03, px, t + 0.058, z + pz, 0xffe070);
    }
  } else if (id === 'acorn_hat') {
    // 0.25 도토리 모자: 갈색 깍정이 + 꼭지
    const s = Math.min(w, 0.34);
    box(s * 1.04, 0.05, s * 1.04, 0, t + 0.025, z, 0x7a5230);
    box(s * 0.92, 0.06, s * 0.92, 0, t + 0.075, z, 0x9a6a3c);
    for (const [px, pz] of [[-0.25, -0.25], [0.25, -0.25], [0.25, 0.25], [-0.25, 0.25], [0, 0]]) box(0.03, 0.062, 0.03, px * s, t + 0.077, z + pz * s, 0x6a4424);
    box(s * 0.6, 0.04, s * 0.6, 0, t + 0.125, z, 0x7a5230);
    box(0.035, 0.08, 0.035, 0, t + 0.18, z, 0x5a3a1c);
  } else if (id === 'earmuffs') {
    // 0.25 털 귀마개: 머리 위 띠 + 양옆 폭신한 털
    const c = 0xf4f2ee, bandC = 0xd83a3a, s = Math.max(0.09, w * 0.3);
    box(w * 1.06, 0.03, 0.05, 0, t + 0.02, z, bandC);
    for (const sx of [-1, 1]) {
      box(0.03, s * 0.8, 0.05, sx * (w * 0.53), t - s * 0.35, z, bandC);
      box(s * 0.55, s, s, sx * (w * 0.53 + s * 0.3), t - s * 0.8, z, c);
    }
  } else if (id === 'halo') {
    const r = Math.max(0.1, w * 0.42), y = t + 0.16, th = 0.035;
    box(r * 2, th, th, 0, y, z - r, 0xffe680); box(r * 2, th, th, 0, y, z + r, 0xffe680);
    box(th, th, r * 2, -r, y, z, 0xffe680); box(th, th, r * 2, r, y, z, 0xffe680);
    for (const [px, pz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(th * 1.2, th * 1.2, th * 1.2, px * r, y, z + pz * r, 0xfff6c8);
  } else if (id === 'beret') {
    const c = m ?? RED;
    box(w * 0.86, 0.035, w * 0.86, 0, t + 0.0175, z, shade(c, 0.7));
    box(w * 1.08, 0.05, w * 1.0, w * 0.08, t + 0.06, z, c);
    box(0.03, 0.04, 0.03, w * 0.08, t + 0.105, z, shade(c, 0.6));
  } else if (id === 'tulip_hat') {
    const c = m ?? RED, g = 0x4a9a3a;
    box(w * 0.78, 0.12, w * 0.78, 0, t + 0.06, z, c);
    for (const [px, pz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) box(px ? 0.04 : w * 0.34, 0.1, pz ? 0.04 : w * 0.34, px * w * 0.41, t + 0.15, z + pz * w * 0.41, c);
    box(0.03, 0.1, 0.03, 0, t + 0.17, z, g);
    box(0.08, 0.02, 0.04, 0.05, t + 0.19, z, g);
  } else if (id === 'sunglasses') {
    const lens = 0x1a1a24, rim = 0x34343c, s = Math.max(0.07, w * 0.32);
    for (const sx of [-1, 1]) box(s, 0.025, s * 0.8, sx * s * 0.62, t + 0.013, z + w * 0.12, lens);
    box(s * 0.4, 0.02, 0.02, 0, t + 0.012, z + w * 0.12, rim);
    for (const sx of [-1, 1]) box(0.02, 0.02, w * 0.5, sx * (s * 1.12 + 0.01), t + 0.012, z - w * 0.1, rim);
  } else if (id === 'pompom_beanie') {
    const c = m ?? 0x3a6ae0;
    box(w * 0.96, 0.14, w * 0.96, 0, t + 0.07, z, c);
    box(w * 1.02, 0.05, w * 1.02, 0, t + 0.015, z, shade(c, 1.25));
    for (let i = 0; i < 3; i++) box(w * 0.97, 0.012, w * 0.97, 0, t + 0.07 + i * 0.03, z, shade(c, 0.8));
    box(0.09, 0.09, 0.09, 0, t + 0.18, z, WHITE);
  }
}

// 목에 하는 것 (몸 좌표)
export function wearNeck(id, species, sheared, box, dye) {
  const F = FIT[species];
  if (!F || !WEAR[id] || WEAR[id].slot !== 'neck') return;
  const { y, z, w } = (sheared && F.sheared) || F.neck;
  const m = dyed(id, dye);
  const band = (c) => { box(w + 0.04, 0.06, 0.1, 0, y, z, c); };
  if (id === 'scarf') {
    const c = m ?? RED;
    band(c);
    box(w * 0.3, 0.16, 0.05, -w * 0.22, y - 0.1, z + 0.05, c);
    box(w * 0.3, 0.03, 0.052, -w * 0.22, y - 0.14, z + 0.05, m === 0xf2f2f2 ? RED : 0xf2f2f2);
  } else if (id === 'bowtie') {
    const c = m ?? 0x3a6ae0, s = Math.max(0.12, w * 0.42);
    box(s * 0.26, s * 0.26, 0.05, 0, y, z + 0.06, shade(c, 0.75));
    box(s * 0.42, s * 0.42, 0.04, -s * 0.32, y, z + 0.055, c);
    box(s * 0.42, s * 0.42, 0.04, s * 0.32, y, z + 0.055, c);
  } else if (id === 'medal_ribbon') {
    // 0.24 명예 메달 목걸이: 빨강·파랑 리본 + 큰 금메달
    band(0xd83a3a);
    const s = Math.max(0.09, w * 0.32);
    box(s * 0.32, s * 0.7, 0.03, -s * 0.2, y - s * 0.35, z + 0.06, 0x3a6ae0);
    box(s * 0.32, s * 0.7, 0.03, s * 0.2, y - s * 0.35, z + 0.06, 0xd83a3a);
    box(s, s, 0.04, 0, y - s * 0.95, z + 0.07, GOLD);
    box(s * 0.6, s * 0.6, 0.042, 0, y - s * 0.95, z + 0.075, GOLD_D);
    box(s * 0.25, s * 0.25, 0.044, 0, y - s * 0.95, z + 0.08, 0xfff0a0);
  } else if (id === 'flower_lei') {
    // 0.25 꽃 목걸이: 목 둘레에 빨강·노랑·분홍·흰 꽃
    const cols = [0xf05454, 0xf6e04e, 0xf47eaa, 0xffffff, 0xfaa63c];
    const n = 7, s = Math.max(0.05, w * 0.16);
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1) - 0.5, dy = (0.25 - k * k) * 0.25;
      box(s, s, s, k * (w + 0.04), y - dy, z + 0.05 + (0.25 - k * k) * 0.08, cols[i % cols.length]);
    }
  } else if (id === 'bell') {
    band(m ?? 0x8a5a34);
    const s = Math.max(0.07, w * 0.26);
    box(s, s, s, 0, y - s * 0.6, z + 0.05 + s * 0.3, GOLD);
    box(s * 0.4, s * 0.2, s * 0.4, 0, y - s * 1.15, z + 0.05 + s * 0.3, GOLD_D);
  } else if (id === 'pearl_necklace') {
    const n = 7;
    for (let i = 0; i < n; i++) { const u = i / (n - 1) - 0.5; box(0.045, 0.045, 0.045, u * (w + 0.02), y - 0.02 - (0.25 - u * u) * 0.12, z + 0.06, i % 2 ? 0xf6f2ea : 0xfffcf6); }
    box(0.06, 0.07, 0.04, 0, y - 0.1, z + 0.065, 0xf8f0ff);
  } else if (id === 'leaf_scarf') {
    const c = m ?? 0xf08a30;
    band(c);
    box(0.08, 0.16, 0.06, w * 0.22, y - 0.1, z + 0.03, c);
    box(0.09, 0.08, 0.03, w * 0.22 - 0.03, y - 0.2, z + 0.07, 0xd8402c);
    box(0.08, 0.07, 0.03, w * 0.22 + 0.04, y - 0.18, z + 0.075, 0xf2c240);
  } else if (id === 'expo_rosette') {
    box(w + 0.04, 0.04, 0.1, 0, y, z, 0x2a6a4a);
    const s = Math.max(0.1, w * 0.4);
    box(s * 0.3, s * 0.7, 0.02, -s * 0.18, y - s * 0.75, z + 0.07, 0x2a6a4a); box(s * 0.3, s * 0.7, 0.02, s * 0.18, y - s * 0.75, z + 0.07, 0x2a6a4a);
    box(s, s, 0.03, 0, y - s * 0.3, z + 0.085, GOLD);
    box(s * 0.5, s * 0.5, 0.03, 0, y - s * 0.3, z + 0.1, RED);
  }
}

// 등에 하는 것 (몸 좌표)
export function wearBack(id, species, sheared, box, dye) {
  const F = FIT[species];
  if (!F || !WEAR[id] || WEAR[id].slot !== 'back') return;
  const { t, w, d, z } = (sheared && F.backSheared) || F.back;
  const m = dyed(id, dye);
  if (id === 'cape' || id === 'snow_cape' || id === 'medal_cape') {
    const snow = id === 'snow_cape', med = id === 'medal_cape';
    const c = snow ? 0x9ad0ff : med ? 0x24307a : (m ?? RED), c2 = snow ? 0xffffff : med ? GOLD : shade(c, 0.78);
    const L = d * 0.72, zc = z - d * 0.1, drop = Math.min(0.32, d * 0.3);
    box(w * 0.92, 0.03, L, 0, t + 0.015, zc, c);
    for (const s of [-1, 1]) box(0.03, drop, L, s * (w / 2 + 0.015), t - drop / 2 + 0.02, zc, c);
    box(w * 0.92 + 0.06, drop * 0.8, 0.03, 0, t - drop * 0.4 + 0.02, zc - L / 2, c);
    box(w * 0.94, 0.06, 0.06, 0, t + 0.03, zc + L / 2, c2);
    if (med) {
      box(Math.min(0.16, w * 0.4), 0.012, Math.min(0.16, w * 0.4), 0, t + 0.034, zc - L * 0.1, GOLD);
      box(Math.min(0.08, w * 0.2), 0.016, Math.min(0.08, w * 0.2), 0, t + 0.036, zc - L * 0.1, 0xfff0a0);
    }
    if (snow) {
      const pts = [[-0.3, 0.2], [0.25, -0.1], [0, 0.35], [-0.1, -0.3], [0.3, 0.3], [-0.35, -0.05]];
      for (const [px, pz] of pts) box(0.04, 0.012, 0.04, px * w, t + 0.034, zc + pz * L, 0xffffff);
    }
  } else if (id === 'saddle') {
    const c = m ?? 0x8a5a34, c2 = shade(c, 0.7);
    const L = Math.max(0.16, d * 0.36);
    box(w * 0.62 + 0.02, 0.05, L, 0, t + 0.025, z, c);
    box(w * 0.66 + 0.02, 0.02, L * 1.1, 0, t + 0.005, z, c2);
    box(w * 0.3, 0.07, 0.05, 0, t + 0.08, z + L / 2 - 0.02, c2);
    box(w * 0.3, 0.05, 0.05, 0, t + 0.07, z - L / 2 + 0.02, c2);
    const strap = Math.min(0.3, t * 0.35);
    for (const s of [-1, 1]) {
      box(0.02, strap, 0.04, s * (w / 2 + 0.012), t - strap / 2, z, c2);
      box(0.03, 0.04, 0.06, s * (w / 2 + 0.018), t - strap, z, GOLD);
    }
  } else if (id === 'wings') {
    const c = m ?? WHITE, c2 = shade(c, 0.86);
    for (const s of [-1, 1]) {
      box(w * 0.36, 0.04, d * 0.36, s * (w * 0.3), t + 0.06, z + d * 0.05, c);
      box(w * 0.3, 0.04, d * 0.28, s * (w * 0.55), t + 0.11, z + d * 0.02, c2);
      box(w * 0.22, 0.04, d * 0.2, s * (w * 0.76), t + 0.16, z, c);
    }
  } else if (id === 'butterfly_wings') {
    for (const s of [-1, 1]) {
      box(w * 0.5, 0.03, d * 0.42, s * (w * 0.45), t + 0.12, z + d * 0.08, 0x8a5ae8);
      box(w * 0.34, 0.03, d * 0.3, s * (w * 0.36), t + 0.08, z - d * 0.2, 0xf47eaa);
      box(w * 0.12, 0.035, w * 0.12, s * (w * 0.5), t + 0.125, z + d * 0.1, 0xffe680);
      box(w * 0.08, 0.035, w * 0.08, s * (w * 0.38), t + 0.085, z - d * 0.22, 0xffffff);
    }
    box(0.05, 0.05, d * 0.4, 0, t + 0.03, z, 0x3a2a4a);
  } else if (id === 'balloons') {
    const cols = [0xf05a6a, 0x6ab8ff, 0xffd84a];
    const base = t + 0.02, h = Math.max(0.5, d * 0.7);
    box(0.08, 0.04, 0.08, 0, base, z - d * 0.15, 0xf2f2f2);
    [[-0.14, 0, 1], [0.12, 0.06, 0.85], [0, -0.1, 1.15]].forEach(([px, pz, k], i) => {
      const top = base + h * k;
      box(0.012, top - base, 0.012, px * 0.5, (base + top) / 2, z - d * 0.15 + pz * 0.5, 0xeeeeee);
      box(0.17, 0.2, 0.17, px, top + 0.1, z - d * 0.15 + pz, cols[i]);
      box(0.05, 0.05, 0.02, px - 0.04, top + 0.15, z - d * 0.15 + pz + 0.086, 0xffffff);
    });
  } else if (id === 'knit_vest') {
    const c = m ?? 0xf2c230, L = d * 0.62, drop = Math.min(0.22, d * 0.25);
    box(w * 0.98, 0.03, L, 0, t + 0.015, z + d * 0.05, c);
    for (const sx of [-1, 1]) box(0.03, drop, L, sx * (w / 2 + 0.015), t - drop / 2 + 0.02, z + d * 0.05, c);
    for (let i = 0; i < 3; i++) box(w * 0.9, 0.006, 0.04, 0, t + 0.033, z + d * 0.05 - L * 0.3 + i * L * 0.3, shade(c, 0.72));
  }
}

// 발에 신는 것: 다리 하나의 모양 상자(bb: {min, max})에 맞춰 (다리 좌표)
export function wearFoot(id, bb, box, dye) {
  if (!WEAR[id] || WEAR[id].slot !== 'feet') return;
  const m = dyed(id, dye);
  const sx = bb.max[0] - bb.min[0], sz = bb.max[2] - bb.min[2], h = bb.max[1] - bb.min[1];
  const cx = (bb.max[0] + bb.min[0]) / 2, cz = (bb.max[2] + bb.min[2]) / 2, y0 = bb.min[1];
  if (id === 'boots' || id === 'gold_boots') {
    const gold = id === 'gold_boots';
    const c = gold ? GOLD : (m ?? GOLD), hh = Math.max(0.06, h * 0.42);
    box(sx + 0.03, hh, sz + 0.03, cx, y0 + hh / 2, cz, c);
    box(sx + 0.045, 0.03, sz + 0.05, cx, y0 + 0.015, cz + 0.005, gold ? GOLD_D : shade(c, 0.6));
    box(sx + 0.04, 0.025, sz + 0.04, cx, y0 + hh - 0.012, cz, gold ? 0xfff2a0 : shade(c, 1.15));
  } else if (id === 'socks') {
    const c = m ?? WHITE, s = m === 0xf2f2f2 || !m ? RED : WHITE, hh = Math.max(0.06, h * 0.5);
    box(sx + 0.016, hh, sz + 0.016, cx, y0 + hh / 2, cz, c);
    box(sx + 0.022, Math.min(0.03, hh * 0.18), sz + 0.022, cx, y0 + hh * 0.7, cz, s);
    box(sx + 0.022, Math.min(0.03, hh * 0.18), sz + 0.022, cx, y0 + hh * 0.35, cz, s);
  }
}

// 저장 파일에서 읽은 a.wear 다듬기 (모르는 것·자리가 틀린 것은 버린다)
export function cleanWear(w) {
  if (!w || typeof w !== 'object') return undefined;
  const out = {};
  for (const slot in WEAR_SLOTS) if (WEAR[w[slot]] && WEAR[w[slot]].slot === slot) out[slot] = w[slot];
  return Object.keys(out).length ? out : undefined;
}
// a.dye 다듬기: 입은 자리, 물들일 수 있는 것, 물감 번호만
export function cleanDye(d, wear) {
  if (!d || typeof d !== 'object' || !wear) return undefined;
  const out = {};
  for (const slot in wear) if (WEAR[wear[slot]].dye && Number.isInteger(d[slot]) && PALETTE[d[slot]]) out[slot] = d[slot];
  return Object.keys(out).length ? out : undefined;
}
