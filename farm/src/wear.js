// 동물 옷·장식 (0.13). 출하 상자 → 꾸미기에서 사서, 들고 동물을 탭하면 입혀요.
// 자리(slot): head 머리 · neck 목. 한 자리에 하나씩. 저장: a.wear = { head: 'hat_straw', neck: 'scarf' }
// 모양은 작은 상자들로 그린다: box(w, h, d, x, y, z, 색)
export const WEAR = {
  hat_straw: { slot: 'head', name: '밀짚모자', price: 300, desc: '햇볕 가리는 동그란 밀짚모자.' },
  ribbon: { slot: 'head', name: '리본', price: 250, desc: '머리 위에 다는 분홍 리본.' },
  flower_crown: { slot: 'head', name: '꽃 화관', price: 600, desc: '들꽃을 엮은 화관.' },
  party_hat: { slot: 'head', name: '고깔모자', price: 400, desc: '생일 잔치 같은 알록달록 고깔모자.' },
  crown: { slot: 'head', name: '왕관', price: 5000, desc: '반짝이는 금 왕관. 품평회 1등에게 딱!' },
  scarf: { slot: 'neck', name: '스카프', price: 350, desc: '목에 두르는 빨간 스카프.' },
  bowtie: { slot: 'neck', name: '나비넥타이', price: 300, desc: '멋쟁이 파란 나비넥타이.' },
  bell: { slot: 'neck', name: '방울 목걸이', price: 500, desc: '걸을 때마다 딸랑일 것 같은 금방울 목걸이.' },
};
export const WEAR_SLOTS = { head: '머리', neck: '목' };
export const isWear = (id) => !!WEAR[id];

// 종마다 붙일 자리
// head: 머리(머리 모델 안쪽 좌표) 윗면 높이 t, 폭 w, 앞뒤 z
// neck: 몸 좌표에서 목 앞쪽 y, z, 폭 w (sheared: 털 깎은 양)
const FIT = {
  chicken: { head: { t: 0.27, w: 0.24, z: -0.02 }, neck: { y: 0.6, z: 0.27, w: 0.24 } },
  sheep: { head: { t: 0.25, w: 0.36, z: -0.04 }, neck: { y: 0.74, z: 0.54, w: 0.4 }, sheared: { y: 0.72, z: 0.46, w: 0.36 } },
  pig: { head: { t: 0.22, w: 0.44, z: -0.04 }, neck: { y: 0.5, z: 0.52, w: 0.46 } },
  rabbit: { head: { t: 0.12, w: 0.24, z: 0.04 }, neck: { y: 0.27, z: 0.24, w: 0.22 } },
  duck: { head: { t: 0.14, w: 0.2, z: -0.02 }, neck: { y: 0.5, z: 0.18, w: 0.16 } },
  cow: { head: { t: 0.23, w: 0.42, z: -0.04 }, neck: { y: 0.98, z: 0.68, w: 0.5 } },
};

const STRAW = 0xe8c86a, STRAW_D = 0xc8a048, RED = 0xd83a3a, GOLD = 0xf2c230, GOLD_D = 0xc89a18;

// 머리에 쓰는 것 (머리 좌표). 돌려준 상자 목록을 머리 모양에 붙인다
export function wearHead(id, species, box) {
  const f = FIT[species] && FIT[species].head;
  if (!f || !WEAR[id] || WEAR[id].slot !== 'head') return;
  const { t, w, z } = f;
  if (id === 'hat_straw') {
    box(w * 1.6, 0.03, w * 1.6, 0, t + 0.015, z, STRAW);
    box(w * 0.86, 0.12, w * 0.86, 0, t + 0.09, z, STRAW);
    box(w * 0.9, 0.035, w * 0.9, 0, t + 0.05, z, RED);
    box(w * 0.7, 0.02, w * 0.7, 0, t + 0.16, z, STRAW_D);
  } else if (id === 'ribbon') {
    const s = Math.max(0.16, w * 0.6), x = w * 0.18;
    box(s * 0.28, s * 0.3, s * 0.22, x, t + s * 0.16, z, 0xe85a8a);
    box(s * 0.5, s * 0.46, s * 0.14, x - s * 0.38, t + s * 0.2, z, 0xf47eaa);
    box(s * 0.5, s * 0.46, s * 0.14, x + s * 0.38, t + s * 0.2, z, 0xf47eaa);
  } else if (id === 'flower_crown') {
    box(w * 1.0, 0.04, w * 1.0, 0, t + 0.02, z, 0x5a9a48);
    const cols = [0xf47eaa, 0xffe066, 0xffffff, 0xa07ae8, 0xff9a5a, 0x7ac0ff];
    const r = w * 0.5, d = 0.05;
    let i = 0;
    for (const [px, pz] of [[-r, -r], [0, -r], [r, -r], [r, 0], [r, r], [0, r], [-r, r], [-r, 0]]) {
      box(d, d, d, px, t + 0.05, z + pz, cols[i++ % cols.length]);
    }
  } else if (id === 'party_hat') {
    const cols = [0xf47eaa, 0xffe066, 0x6ab8ff, 0xf47eaa];
    const s = Math.min(w, 0.3);
    [[0.62, 0.07], [0.46, 0.07], [0.3, 0.07], [0.16, 0.06]].forEach(([k, h], i) => box(s * k, h, s * k, 0, t + 0.035 + i * 0.07, z, cols[i]));
    box(0.06, 0.06, 0.06, 0, t + 0.31, z, 0xffffff);
  } else if (id === 'crown') {
    const s = Math.min(w, 0.36) * 0.8;
    box(s, 0.07, s, 0, t + 0.035, z, GOLD);
    for (const [px, pz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(0.05, 0.07, 0.05, px * (s / 2 - 0.025), t + 0.1, z + pz * (s / 2 - 0.025), GOLD_D);
    for (const [px, pz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) box(0.04, 0.05, 0.04, px * (s / 2 - 0.02), t + 0.09, z + pz * (s / 2 - 0.02), GOLD);
    box(0.05, 0.04, 0.012, 0, t + 0.035, z + s / 2 + 0.006, 0xe03050);
  }
}

// 목에 하는 것 (몸 좌표)
export function wearNeck(id, species, sheared, box) {
  const F = FIT[species];
  if (!F || !WEAR[id] || WEAR[id].slot !== 'neck') return;
  const { y, z, w } = (sheared && F.sheared) || F.neck;
  const band = (c) => { box(w + 0.04, 0.06, 0.1, 0, y, z, c); };
  if (id === 'scarf') {
    band(RED);
    box(w * 0.3, 0.16, 0.05, -w * 0.22, y - 0.1, z + 0.05, RED);
    box(w * 0.3, 0.03, 0.052, -w * 0.22, y - 0.14, z + 0.05, 0xf2f2f2);
  } else if (id === 'bowtie') {
    const s = Math.max(0.12, w * 0.42);
    box(s * 0.26, s * 0.26, 0.05, 0, y, z + 0.06, 0x2a4aa8);
    box(s * 0.42, s * 0.42, 0.04, -s * 0.32, y, z + 0.055, 0x3a6ae0);
    box(s * 0.42, s * 0.42, 0.04, s * 0.32, y, z + 0.055, 0x3a6ae0);
  } else if (id === 'bell') {
    band(0x8a5a34);
    const s = Math.max(0.07, w * 0.26);
    box(s, s, s, 0, y - s * 0.6, z + 0.05 + s * 0.3, GOLD);
    box(s * 0.4, s * 0.2, s * 0.4, 0, y - s * 1.15, z + 0.05 + s * 0.3, GOLD_D);
  }
}

// 저장 파일에서 읽은 a.wear 다듬기 (모르는 것·자리가 틀린 것은 버린다)
export function cleanWear(w) {
  if (!w || typeof w !== 'object') return undefined;
  const out = {};
  for (const slot in WEAR_SLOTS) if (WEAR[w[slot]] && WEAR[w[slot]].slot === slot) out[slot] = w[slot];
  return Object.keys(out).length ? out : undefined;
}
