// 감정 표현: 몸짓 + 머리 위 그림 (같이하기에서는 모두에게 보인다)
import * as THREE from 'three';

export const EMOTES = [
  { id: 'wave', n: '손 흔들기', time: 2.4 },
  { id: 'clap', n: '박수', time: 2.4 },
  { id: 'heart', n: '하트', time: 2.6 },
  { id: 'dance', n: '춤', time: 3.2 },
  { id: 'laugh', n: '웃음', time: 2.4 },
  { id: 'wow', n: '놀람', time: 2.0 },
  { id: 'what', n: '궁금', time: 2.4 },
  { id: 'sleep', n: '잘 자', time: 3.0 },
  { id: 'peace', n: '브이', time: 2.6 },
  { id: 'cheer', n: '만세', time: 2.6 },
  { id: 'bow', n: '인사', time: 2.4 },
  { id: 'sit', n: '앉기', time: 4.5 },
];
export const EMOTE = Object.fromEntries(EMOTES.map((e) => [e.id, e]));
export const EMOTE_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'];
export const EMOTE_KEY_NAMES = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];

// 12×12 픽셀 그림. 글자 하나가 한 칸 (. 은 빈칸)
const PAL = { k: '#2a2230', w: '#ffffff', s: '#f0c8a0', S: '#c89870', r: '#ff4d6a', R: '#c42a48', p: '#ffb3c4', y: '#ffd84a', Y: '#e8a020', b: '#5ab0ff', B: '#2a6ad0', g: '#7cd860', o: '#ff9a3c', l: '#d8ecff' };
export const ART = {
  wave: [
    '....s.s.....', '...sSsSs....', '...sSsSs.s..', '...sSsSsSs..', '.s.sSsSsSs..', '.ssssssss...',
    '..sssssss.k.', '..ssssss..k.', '...sssss.k..', '...ssss.....', '....ss..k.k.', '........k...'],
  clap: [
    '..y.....y...', '...y...y....', '.y..ss..y...', '...ssss.....', '..sSssSs....', '..sSssSs....',
    '..sSssSs....', '..ssssss....', '...ssss.....', '...ssss.....', '....ss......', '............'],
  heart: [
    '............', '.RRR...RRR..', 'RrrrR.RrrrR.', 'RrwrrRrrrrR.', 'RrwrrrrrrrR.', 'RrrrrrrrrrR.',
    '.RrrrrrrrR..', '..RrrrrrR...', '...RrrrR....', '....RrR.....', '.....R......', '............'],
  dance: [
    '.....BBBBB..', '.....BbbbB..', '.....B...B..', '.....B...B..', '.....B...B..', '.....B...B..',
    '..BBBB..BBB.', '.BbbbB.BbbB.', '.BbbbB.BbbB.', '..BBB...BB..', '............', '............'],
  laugh: [
    '...YYYYYY...', '..YyyyyyyY..', '.YyykyykyyY.', '.YykkyykkyY.', '.YyyyyyyyyY.', '.YykkkkkkyY.',
    '.YykrrrrkyY.', '.YyykrrkyyY.', '..YyykkyyY..', '...YYYYYY...', '............', '............'],
  wow: [
    '....RRRR....', '....RyyR....', '....RyyR....', '....RyyR....', '....RyyR....', '....RyyR....',
    '....RyyR....', '.....RR.....', '............', '....RRRR....', '....RyyR....', '....RRRR....'],
  what: [
    '...BBBBBB...', '..BbbbbbbB..', '..BbB..BbB..', '.......BbB..', '......BbbB..', '.....BbbB...',
    '....BbbB....', '....BbB.....', '....BBB.....', '............', '....BbB.....', '....BBB.....'],
  sleep: [
    '......BBBBBB', '......BllllB', '.........BlB', '........BlB.', '.......BlB..', '......BllllB',
    'BBBBB.BBBBBB', 'BlllB.......', '..BlB.......', '.BlB........', 'BlllB.......', 'BBBBB.......'],
  peace: [
    '..S...S.....', '.SsS.SsS....', '.SsS.SsS....', '.SsS.SsS....', '..SsSsS.....', '..SsssSSS...',
    '.SssssSsS...', '.SsssssSs...', '.Sssssssss..', '..SssssssS..', '...SsssS....', '....SSS.....'],
  cheer: [
    '.....y......', '....yYy.....', '....yYy.....', 'yyyyyYyyyyy.', '.yYYYYYYYy..', '..yYYYYYy...',
    '...yYYYy....', '..yYYyYYy...', '..yYy.yYy...', '.yYy...yYy..', '.yy.....yy..', '............'],
  bow: [
    '...YYYYYY...', '..YyyyyyyY..', '.YyyyyyyyyY.', '.YyyyyyyyyY.', '.YkykyykykY.', '.YyyyyyyyyY.',
    '.YpyyyyyypY.', '.YyyykkyyyY.', '..YyyyyyyY..', '...YYYYYY...', '..g......g..', '.ggg....ggg.'],
  sit: [
    '...l...l....', '....l...l...', '...l...l....', '............', '.wwwwwwww...', '.wSSSSSSwww.',
    '.wSSSSSSw.w.', '.wSSSSSSw.w.', '.wSSSSSSwww.', '..wwwwww....', 'gggggggggggg', '.gggggggggg.'],
};

const iconCache = new Map();
// 그림 캔버스 (선택 창에도 쓰고, 머리 위 그림의 바탕도 된다)
export function emoteCanvas(id, px = 4) {
  const key = id + px;
  if (iconCache.has(key)) return iconCache.get(key);
  const art = ART[id];
  const c = document.createElement('canvas');
  c.width = c.height = 12 * px;
  const g = c.getContext('2d');
  art.forEach((row, y) => { for (let x = 0; x < 12; x++) { const col = PAL[row[x]]; if (col) { g.fillStyle = col; g.fillRect(x * px, y * px, px, px); } } });
  iconCache.set(key, c);
  return c;
}

// 머리 위 말풍선 모양 그림
export function emoteSprite(id) {
  const px = 4, pad = 6, s = 12 * px + pad * 2, tail = 8;
  const c = document.createElement('canvas');
  c.width = s; c.height = s + tail;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(255,255,255,0.95)';
  g.fillRect(0, 0, s, s);
  g.beginPath(); g.moveTo(s / 2 - 7, s); g.lineTo(s / 2, s + tail); g.lineTo(s / 2 + 7, s); g.fill();
  g.drawImage(emoteCanvas(id, px), pad, pad);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false }));
  sp.center.set(0.5, 0);
  sp.scale.set(0.62, 0.62 * (s + tail) / s, 1);
  sp.renderOrder = 3;
  return sp;
}

// 몸짓: 사람 모형(avatars.js)의 팔·다리·머리를 움직인다. t: 시작하고 지난 시간
export function emotePose(a, id, t) {
  const sn = Math.sin;
  let bob = 0;
  switch (id) {
    case 'wave':
      a.armR.rotation.x = Math.PI - 0.25; a.armR.rotation.z = 0.35 + sn(t * 12) * 0.45;
      break;
    case 'clap': {
      const c = Math.abs(sn(t * 11));
      a.armL.rotation.x = a.armR.rotation.x = 1.35;
      a.armL.rotation.z = -0.55 * c; a.armR.rotation.z = 0.55 * c;
      break;
    }
    case 'heart':
      a.armL.rotation.x = a.armR.rotation.x = Math.PI - 0.35;
      a.armL.rotation.z = -0.55; a.armR.rotation.z = 0.55;
      bob = Math.abs(sn(t * 5)) * 0.05;
      break;
    case 'dance':
      a.upper.rotation.z = sn(t * 8) * 0.18;
      a.armL.rotation.x = Math.PI * 0.5 + sn(t * 8) * 1.2; a.armR.rotation.x = Math.PI * 0.5 - sn(t * 8) * 1.2;
      a.legL.rotation.x = Math.max(0, sn(t * 8)) * 0.6; a.legR.rotation.x = Math.max(0, -sn(t * 8)) * 0.6;
      a.person.rotation.y = sn(t * 4) * 0.6;
      bob = Math.abs(sn(t * 8)) * 0.12;
      break;
    case 'laugh':
      a.head.rotation.x = -0.45 + sn(t * 22) * 0.06;
      a.upper.rotation.x = 0.12 + sn(t * 22) * 0.04;
      a.armL.rotation.x = a.armR.rotation.x = 0.4;
      a.armL.rotation.z = -0.35; a.armR.rotation.z = 0.35;
      break;
    case 'wow':
      bob = t < 0.45 ? sn((t / 0.45) * Math.PI) * 0.35 : 0;
      a.armL.rotation.z = -1.2; a.armR.rotation.z = 1.2;
      a.head.rotation.x = -0.2;
      break;
    case 'what':
      a.head.rotation.z = 0.35;
      a.armR.rotation.x = 2.5; a.armR.rotation.z = -0.5;
      break;
    case 'peace':
      a.armR.rotation.x = Math.PI - 0.5; a.armR.rotation.z = -0.35;
      a.armL.rotation.z = -0.25;
      a.head.rotation.z = -0.18 + sn(t * 3) * 0.04;
      bob = Math.abs(sn(t * 3)) * 0.03;
      break;
    case 'cheer': {
      const u = Math.abs(sn(t * 6));
      a.armL.rotation.x = a.armR.rotation.x = Math.PI - 0.1;
      a.armL.rotation.z = -0.3 - u * 0.15; a.armR.rotation.z = 0.3 + u * 0.15;
      a.head.rotation.x = -0.25;
      bob = u * 0.16;
      break;
    }
    case 'bow': {
      // 천천히 숙였다가 일어난다
      const k = t < 0.5 ? t / 0.5 : t < 1.4 ? 1 : Math.max(0, 1 - (t - 1.4) / 0.6);
      const e = k * k * (3 - 2 * k);
      a.upper.rotation.x = -0.75 * e;
      a.head.rotation.x = 0.25 * e;
      a.armL.rotation.x = a.armR.rotation.x = 0.35 * e;
      a.armL.rotation.z = 0.12 * e; a.armR.rotation.z = -0.12 * e;
      break;
    }
    case 'sit': {
      // 땅에 앉아 다리를 앞으로 뻗고, 팔은 뒤로 짚는다
      const k = Math.min(1, t / 0.35);
      a.legL.rotation.x = a.legR.rotation.x = 1.5 * k;
      a.legL.rotation.z = -0.12 * k; a.legR.rotation.z = 0.12 * k;
      a.person.rotation.y = 0.55 * k; // 비스듬히 앉아 옆모습이 보이게
      a.armL.rotation.x = a.armR.rotation.x = -0.55 * k;
      a.armL.rotation.z = -0.25 * k; a.armR.rotation.z = 0.25 * k;
      a.upper.rotation.x = 0.12 * k;
      a.head.rotation.z = sn(t * 1.5) * 0.08;
      bob = -((a.legH ?? 0.62) - 0.04) * k;
      break;
    }
    case 'sleep':
      a.head.rotation.x = 0.55;
      a.upper.rotation.x = 0.18;
      a.armL.rotation.x = a.armR.rotation.x = 0.25;
      bob = -0.03 * (1 + sn(t * 2));
      break;
  }
  return bob;
}
