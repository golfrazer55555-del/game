// 화면 표시: HUD, 단축바, 창(가방·상점·도감·메뉴·도움말)
import { ITEMS, HOTBAR } from './items.js';
import { THEMES, orderText, fits, contestScore, EVENT_PRIZE } from './board.js';
import { itemIcon } from './atlas.js';
import { PRICES, SHOP, SHOP_BUILD, SHOP_FACILITY, SHOP_MACHINE, SHOP_PET, SHOP_DECOR, SHOP_WEAR, SHOP_FLORIST, SHOP_TAILOR, ANIMAL_FX, BLOODLINE, EXPO, VILLAGE_BY, BAG, RECIPES, TIME, ANIMAL, BOARD, CONTEST_TIERS, VILLAGE, AUCTION, CLOVER_COST, MEDAL, CROP } from './config.js';
import { cropYield } from './world.js';
import { PRODUCE, productOf, animalValue } from './genetics.js';
import { SPECIES, TRAITS, allPhenotypes, stars, carriers, LOCI, RARE_NAME, phenotype, expressed, CLOVER4, mutOdds, cloverChance, babyMutChance, hiddenValue } from './genetics.js';
import { MUTANTS, MUTANT, swatchCSS, css } from './mutants.js';
import { WEAR, WEAR_SLOTS, PALETTE } from './wear.js';
import { THEMES as FASHION_THEMES, THEME_IDS, FASHION, fashionRound, daysToFashion, fashionScore, themeHint } from './fashion.js';
import { minBid, step as bidStep, requestQuote, lotValue, auctionValue } from './auction.js';
import { ISLANDS } from './terrain.js';
import { j } from './util.js';
import { lan } from './net/lan.js';
import { loadCandidates, savePicture } from './storage.js';
import { PLAYER_COLORS } from './avatars.js';
import { EMOTES, EMOTE_KEY_NAMES, emoteCanvas } from './emotes.js';
import { FRAMES, FRAME, ALBUM_MAX, albumAll, albumPut, albumDel, composePhoto, loadImage, photoFileName } from './album.js';
import { BREEDS, MODE_NAME, DOG } from './dogs.js';
import { FISH, BUFFS, buffTime } from './fishing.js';
import { dateOf, dateText, SEASONS, WEEK, EVENTS, SEASON_ITEMS, SEASON_SEEDS, nextEvents, daysToNextSeason, gameDur } from './season.js';
import { TASKS, TASK } from './machines.js';
import { FLY, VEHICLE } from './vehicles.js';
import { AWARDS, AWARD } from './awards.js';
import { skyText } from './delivery.js';
import { TRADER, traderNext, traderLeft } from './trader.js';
import { lineGens } from './lineage.js';
import { expoScore, expoRank, penPrice, animalPts } from './expo.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function starHTML(v) {
  const n = stars(v);
  return `<span class="stars">${'★'.repeat(n)}<span class="off">${'★'.repeat(5 - n)}</span></span>`;
}

function iconCanvas(id) {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  if (id) c.getContext('2d').drawImage(itemIcon(id), 0, 0);
  return c;
}

export function geneText(a) {
  const sp = SPECIES[a.species];
  const g = a.genes;
  const col = g.color.map((k) => sp.loci.color[k].n).join('/');
  const pat = g.pattern.map((k) => sp.loci.pattern[k].n || '민무늬').join('/');
  return `색 ${col} · 무늬 ${pat}`;
}

export function hiddenText(a) {
  const sp = SPECIES[a.species];
  const hid = carriers(a.species, a.genes).map((s) => { const [l, k] = s.split(':'); return sp.loci[l][k].n || '민무늬'; });
  return hid.length ? `숨은 유전자: ${hid.join(', ')}` : '';
}
// 유전자 이름 하나 (HTML). 유전자 줄은 회색 그대로, 숨은 돌연변이 색은 그 색으로 강조 (glow)
function geneName(sp, locus, k, plain) {
  const name = esc(sp.loci[locus][k].n || '민무늬');
  if (glowOk(plain, locus, k)) return `<span class="gm gm-${k}">${name}</span>`;
  return plain ? name : `<span class="gn">${name}</span>`;
}
const glowOk = (plain, locus, k) => !plain && locus === 'color' && MUTANT[k];
// 겉모습 이름 (HTML): 황금 점박이 닭 — 눈에 보이는 돌연변이 색 글씨를 그 색으로 강조
export function lookHTML(a) {
  const sp = SPECIES[a.species], ph = a.ph;
  const c = sp.loci.color[ph.color], p = sp.loci.pattern[ph.pattern];
  const col = c && c.n ? (MUTANT[ph.color] ? `<span class="gm gm-${ph.color}">${esc(c.n)}</span>` : esc(c.n)) : '';
  return [col, p && p.n ? esc(p.n) : '', esc(sp.name)].filter(Boolean).join(' ');
}
// 색 흰/황금 · 무늬 점박이/민무늬
export function geneHTML(a) {
  const sp = SPECIES[a.species], g = a.genes;
  return `색 ${g.color.map((k) => geneName(sp, 'color', k, true)).join('/')} · 무늬 ${g.pattern.map((k) => geneName(sp, 'pattern', k, true)).join('/')}`;
}
// 숨은 유전자: 황금, 점박이 (돌연변이 색은 그 색, 흔한 것은 회색)
export function hiddenHTML(a) {
  const sp = SPECIES[a.species];
  const hid = carriers(a.species, a.genes).map((s) => { const [l, k] = s.split(':'); return geneName(sp, l, k, false); });
  return hid.length ? `<span class="hid">숨은 유전자:</span> ${hid.join(', ')}` : '';
}
// 돌연변이 글씨 꾸미기 (mutants.js의 text·shadow로 만든다)
(function mutantStyle() {
  if (typeof document === 'undefined') return;
  const st = document.createElement('style');
  st.textContent = MUTANTS.map((m) => {
    const grad = m.text.startsWith('linear');
    const glow = m.shadow ? (grad ? `filter: drop-shadow(0 0 2px ${m.shadow});` : `text-shadow: 0 0 5px ${m.shadow};`) : '';
    return `.gm-${m.k} { font-weight: bold; ${grad ? `background: ${m.text}; -webkit-background-clip: text; background-clip: text; color: transparent;` : `color: ${m.text};`} ${glow} }`;
  }).join('\n');
  document.head.appendChild(st);
}());

// 희귀도 표시 (귀함·희귀·아주 희귀·전설)
export function rareTag(ph) { return ph.rare ? ` <span class="rare r${ph.rare}">${RARE_NAME[ph.rare]}</span>` : ''; }

// 색 견본 (돌연변이는 띠·별·은하 무늬로)
function swatch(color, hex) {
  const m = MUTANT[color];
  if (m && m.look !== 'shine' && m.look !== 'gem') return swatchCSS(m);
  return css(hex);
}

// 종류 거르기 버튼 (가진 종류만)
function speciesBar(list, cur) {
  const cnt = (sp) => list.filter((a) => sp === 'all' || a.species === sp).length;
  const sps = ['all', ...Object.keys(SPECIES).filter((sp) => cnt(sp) > 0)];
  return sps.map((sp) => `<button class="px-btn small${cur === sp ? ' primary' : ''}" data-f="${sp}">${sp === 'all' ? '전체' : SPECIES[sp].name} ${cnt(sp)}</button>`).join('');
}
// 꾹 누르면 되풀이: 누르자마자 한 번, 조금 뒤부터 점점 빠르게. step()이 false를 주거나 손을 떼면 멈추고 done(횟수)
function holdRepeat(btn, step, done) {
  let on = false, t = 0, n = 0;
  const stop = () => { if (!on) return; on = false; clearTimeout(t); if (done) done(n); };
  const run = async (delay) => {
    if (!on) return;
    const ok = await step();
    if (ok) n++;
    if (!ok || !on) { stop(); return; }
    t = setTimeout(() => run(Math.max(50, delay * 0.8)), delay);
  };
  btn.classList.add('hold');
  btn.addEventListener('pointerdown', (e) => {
    if (btn.disabled || on || (e.button && e.button !== 0)) return;
    e.preventDefault(); // 창의 pointerdown(누르는 중 표시)까지는 올라가게 둔다
    on = true; n = 0;
    try { btn.setPointerCapture(e.pointerId); } catch { /* 무시 */ }
    run(380);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(ev, stop);
  btn.addEventListener('click', (e) => e.stopPropagation());
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
}
// 0.23: 줄을 목록 가운데로. scrollIntoView는 overflow:hidden인 창·화면까지 밀어 올려서(화면이 위로 밀림) 쓰지 않는다
function centerIn(el) {
  let box = el.parentElement;
  while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
  if (!box) return;
  const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
  box.scrollTop += r.top - b.top - (box.clientHeight - r.height) / 2;
}
// 창 제목 옆 ? : 지금 보는 창(탭)에 대한 짧은 설명. 'kind/tab'이 없으면 'kind'
const QUICK_HELP = {
  'bag/items': '칸을 누르면 고르고 오른쪽에 설명이 나와요. 다른 칸을 누르면 서로 바뀌고, 같은 물건이면 합쳐져요. 맨 윗줄 9칸이 단축바예요.',
  'bag/craft': '재료가 있으면 \'만들기\'를 눌러요. <b>꾹 누르면</b> 재료가 떨어질 때까지 계속 만들어요. 맨 위 <b>클로버 교환</b>에서 클로버로 네잎클로버를 바꿔요.',
  'bag/gift': '같이 있는 사람을 고르고, 줄 물건과 개수를 골라요. 코인도 줄 수 있어요.',
  'shop/sell': '줄을 눌러 팔 물건을 고르고 \'팔기\'를 눌러요. <b>− +</b>로 개수를 정하고(처음에는 모두), 위의 갈래로 걸러 볼 수 있어요.',
  'shop/animals': '팔 동물을 눌러 고르고 \'팔기\'. <b>등급</b> 버튼은 그 등급을 한꺼번에 고르고 다시 누르면 빼요. 이름표 단 동물은 직접 골라야 해요.',
  'shop/buy': '위의 갈래를 골라 사요. 여러 개 쌓이는 물건은 \'여러 개\'로 한꺼번에 살 수 있어요. 목장이 커지면 <b>꾸미기 · 개 · 농기계</b> 갈래가 새로 생겨요. 씨앗·도구 맨 위에는 <b>계절 작물 씨앗</b>, 장식·꾸미기 맨 위에는 <b>이 계절에만 파는 물건</b>이 있어요.',
  'dex/dex': '모은 품종이에요. 아직 못 본 색은 ?로 보여요. 돌연변이 색은 번식할 때만 나와요. 맨 위 <b>🏆 보상</b>에서 다 모으면 받는 것을 봐요.',
  'dex/mine': '내 동물 목록이에요. <b>✨ 특별</b>에서 특수 효과와 명가 혈통을 정해요. \'찾기\'는 나침반에 ♥로 표시하고, \'꾸미기\'에서 옷 색을 고르거나 벗겨요. <b>👗 꾸민 동물만</b>으로 옷 입은 동물만 보고, <b>✋ 모두 기다리기</b>로 따라오던 동물을 한 번에 세워요.',
  'dex/fishlog': '낚은 물고기 기록이에요. 낚싯대를 들고 물을 탭해 낚아요. 겨울에는 얼음에 구멍을 뚫어 낚아요 (산천어는 얼음낚시로만).',
  'dex/guide': '색은 두 유전자로 정해져요. 겉으로 안 보이는 <b>숨은 유전자</b>도 새끼에게 갈 수 있어요.',
  'dex/album': '찍은 사진이에요. 표현(☺) → 사진에서 찍어요.',
  'board/orders': '마을 사람들의 주문이에요. 작물·생산물을 모아 건네면 코인을 받아요. 기념일에는 <b>기념일 주문</b>이 맨 위에 붙어요. 아래 <b>하늘 배달</b>은 구름 농사선을 타고 하늘의 작은 배달 섬에 내려앉으면 건네져요.',
  'menu/backup': '목장 전체를 파일 하나로 만들어 두었다가 다시 불러와요. 폰을 바꾸거나 앱을 지우기 전에 만들어 두세요. 불러오기는 혼자 하기에서만 돼요.',
  'board/contest': '기념일에는 맨 위에 <b>기념 대회</b>(어떤 동물이든, 참가비 없음)가 열려요. 1등은 <b>🏆 기념 트로피</b>를 받고, 맨 아래 <b>기념 대회 기록</b>에 남아요. <b>품평회</b>: 주제에 맞는 동물을 내보내 등수를 받아요. 1등을 하면 다음 단계가 열려요. <b>꾸미기 대회</b>는 며칠마다 열리고, 주제에 어울리게 입힐수록 점수가 높아요.',
  'board/medal': '대회(품평회·꾸미기·기념 대회)에서 받은 <b>🏅 명예 메달</b>을 돈으로 살 수 없는 것과 바꿔요. <b>별가루</b>는 들고 다 자란 동물을 탭해 뿌리면 그 동물의 다음 새끼에게 돌연변이가 잘 생겨요 (은하수 별가루는 반드시).',
  'dex/lines': '등록한 가문의 가계도예요. 혈통 동물이 새끼를 낳을 때마다 한 줄씩 이어지고, 떠난 동물은 흐리게 남아요.',
  'dex/income': '동물 한 마리·밭 한 칸이 하루에 버는 돈과 내 목장의 하루 예상 수입이에요.',
  'board/village': '코인을 기부해 마을 건물(경매장·꽃집·카페·옷 가게·전시장·등대·축제 광장)을 지어요. 조금씩 나눠 내도 돼요. 다 지으면 <b>경매장 문</b>이 생겨요. 걸어서 지나가면 경매장 섬으로 가요.',
  'auction/lots': '마을 사람들이 내놓은 동물에 값을 불러요. 마감 때 가장 높게 부른 사람이 가져가요. 섬의 울타리에서 동물을 직접 보고 탭해도 열려요.',
  'shop/trader': '바다 건너 온 동물을 사요. 무역상은 이틀만 머물러요. 종마다 한 쌍이라 짝지어 새끼를 볼 수 있어요.',
  'expo/expo': '울타리를 골라 내 동물을 전시하고, 언제든 데려와요. 귀하고 다양할수록 전시 점수가 올라요.',
  'expo/expodeco': '울타리마다 팻말·하얀 울타리·꽃·조명을 달아 꾸며요. 꾸밈 점수가 오르고 섬에서 바로 보여요.',
  florist: '목장을 꽃으로 꾸미는 장식을 사요. 길게 눌러 캐면 가방으로 돌아와요.',
  cafe: '마을 사람들의 소문이에요. 귀한 야생 동물이 어디 있는지, 다음 수집가 경매와 무역상 소식을 들려줘요.',
  tailor: '옷 가게에서만 파는 동물 옷이에요. 계절마다 신상이 하나씩 들어와요.',
  'auction/request': '원하는 동물을 의뢰하면 며칠 뒤 경매에 올라와요.',
  'auction/listing': '내 동물을 경매에 올려요. 마감 때 팔리면 코인이 들어와요.',
  kitchen: '물고기와 목장 재료로 요리해요. 요리를 들고 탭하면 먹어서 잠깐 기운이 생겨요.',
  chest: '칸을 누르면 그 묶음이 가방과 상자 사이를 옮겨 가요.',
  dog: '개에게 할 일을 정해요. 따라오기 · 기다리기 · 동물 몰기를 할 수 있어요.',
  'menu/menu': '소리 · 감도 · 화질 같은 설정이에요. <b>목장 최대 동물 수</b>(기본 200)를 400이나 제한 없음으로 늘릴 수 있지만, 많을수록 폰이 느려질 수 있어요. 저장은 저절로 돼요.',
};
// 0.21: 상점·경매장 주인의 얼굴 (섬에 서 있는 모형과 같은 모습의 도트 그림)
const NPC_FACE = {
  // 상점 주인 하나: 밀짚모자, 갈색 머리, 초록 옷에 앞치마
  shop: { rows: [
    '....HHHHHHHH....',
    '....HHHHHHHH....',
    '....hhhhhhhh....',
    '.BBBBBBBBBBBBBB.',
    '...rrrrrrrrrr...',
    '...rSSSSSSSSr...',
    '...SSSSSSSSSS...',
    '...SSeSSSSeSS...',
    '...SSeSSSSeSS...',
    '...SpSSSSSSpS...',
    '...SSSSmmSSSS...',
    '...SSSSSSSSSS...',
    '......SSSS......',
    '..GGGGAAAAGGGG..',
    '.GGGGGAAAAGGGGG.',
    '.GGGGGAAAAGGGGG.'],
    pal: { H: '#e0b450', h: '#c08e30', B: '#d8a840', r: '#5a3a20', S: '#f0c8a0', e: '#2a2020', p: '#f0a8a0', m: '#c0504a', G: '#5a9a48', A: '#f2e6c8' } },
  // 경매사 두리: 빨간 띠 실크해트, 검은 옷, 흰 셔츠와 나비넥타이
  auction: { rows: [
    '.....KKKKKK.....',
    '.....KKKKKK.....',
    '.....KKKKKK.....',
    '.....RRRRRR.....',
    '..KKKKKKKKKKKK..',
    '...dddddddddd...',
    '...dSSSSSSSSd...',
    '...SSSSSSSSSS...',
    '...SSeSSSSeSS...',
    '...SpSSSSSSpS...',
    '...SSSddddSSS...',
    '...SSSSmmSSSS...',
    '......SSSS......',
    '..KKKKWRRWKKKK..',
    '.KKKKKWWWWKKKKK.',
    '.KKKKKWWWWKKKKK.'],
    pal: { K: '#1a1a22', R: '#b02a3a', d: '#2a2018', S: '#f0c8a0', e: '#2a2020', p: '#f0a8a0', m: '#c0504a', W: '#f2f2f2' } },
};
const npcFaces = {};
function npcFace(kind) {
  if (npcFaces[kind]) return npcFaces[kind];
  const f = NPC_FACE[kind], c = document.createElement('canvas');
  c.width = c.height = 16;
  const g = c.getContext('2d');
  f.rows.forEach((row, y) => [...row].forEach((ch, x) => { if (f.pal[ch]) { g.fillStyle = f.pal[ch]; g.fillRect(x, y, 1, 1); } }));
  return (npcFaces[kind] = c.toDataURL());
}
// 상점 → 사기 안의 갈래. unlock: 처음에는 숨겼다가 때가 되면 보인다 (game.unlocked)
const BUY_CATS = [['seed', '씨앗·도구'], ['build', '건축'], ['facility', '시설'], ['decor', '장식'], ['wear', '꾸미기', 'wear'], ['pet', '개', 'pet'], ['machine', '농기계', 'machine']];
// 목장 동물 수 글자: 12/200 · 제한 없음이면 12마리
const ranchText = (g, n) => { const m = g.ranchMax(); return m === Infinity ? `${n}마리` : `${n}/${m}`; };
// 물건 팔기의 종류 거르기
const SELL_KINDS = [['product', '생산물'], ['crop', '작물·먹이'], ['fish', '물고기'], ['dish', '요리'], ['wear', '옷']];
const SELL_KIND = { product: 'product', food: 'crop', seed: 'crop', fish: 'fish', dish: 'dish', wear: 'wear' };
const SELL_SAFE = ['product', 'fish', 'dish']; // 팔려고 모으는 것 (나머지는 팔 때 한 번 더 알려 준다)
// 동물이 바뀌면 다시 그릴 창
const ANIMAL_SHEETS = ['animals', 'mine', 'orders', 'contest', 'listing'];
// 채팅에서 바로 보낼 수 있는 말
const QUICK_CHAT = ['안녕!', '이리 와!', '여기 봐!', '고마워!', '좋아!', '잠깐만!', '잘 자!'];
// 사람 색을 조금 밝게 (어두운 채팅 바탕에서 잘 보이게)
function hexColor(c, lift = 0) {
  const ch = (s) => Math.round(((c >> s) & 255) + (255 - ((c >> s) & 255)) * lift);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}
const SORTS = {
  low: ['점수 낮은 순', (an) => (a, b) => an.score(a) - an.score(b) || an.price(a) - an.price(b)],
  high: ['점수 높은 순', (an) => (a, b) => an.score(b) - an.score(a) || an.price(b) - an.price(a)],
  price: ['비싼 순', (an) => (a, b) => an.price(b) - an.price(a)],
  rare: ['희귀한 순', (an) => (a, b) => b.ph.rare - a.ph.rare || an.price(b) - an.price(a)],
  kind: ['종류별', (an) => (a, b) => a.species.localeCompare(b.species) || an.score(a) - an.score(b)],
  name: ['이름순', () => (a, b) => a.name.localeCompare(b.name, 'ko')],
};
function sortSelect(id, cur) {
  return `<select id="${id}" class="px-select">${Object.entries(SORTS).map(([k, [label]]) => `<option value="${k}"${cur === k ? ' selected' : ''}>${label}</option>`).join('')}</select>`;
}
// 동물 한 줄 설명: 이름 · 겉모습 · 별 · 유전자(숨은 것 포함)
function animalLine(a, extraTags = []) {
  const t = Object.keys(TRAITS).map((k) => `${TRAITS[k].slice(0, 2)}${starHTML(a.genes[k])}`).join(' ');
  const tags = [a.age < 1 ? '새끼' : '', a.named ? '이름표' : '', a.trophy ? `🏆${CONTEST_TIERS[a.trophyTier || 0].name} ${a.trophy}등` : '', a.line ? `📜${esc(a.line)} 가문` : '', a.fx && ANIMAL_FX[a.fx] ? ANIMAL_FX[a.fx].icon + ANIMAL_FX[a.fx].name : '', ...extraTags].filter(Boolean).join(' · ');
  const hid = hiddenHTML(a);
  return `<b>${esc(a.name)}</b> · ${lookHTML(a)}${rareTag(a.ph)}${tags ? ` <span class="gl">(${tags})</span>` : ''}<br><span style="font-size:11px">${t}</span><br><span class="gene">${geneHTML(a)}${hid ? ` · ${hid}` : ''}</span>`;
}

export class UI {
  constructor(game) {
    this.g = game;
    this.el = {
      hud: $('hud'), clock: $('clock'), coins: $('coins'), buffs: $('buffs'), quest: $('quest'), cross: $('cross'), target: $('target'), toasts: $('toasts'),
      banner: $('banner'), hotbar: $('hotbar'), hotName: $('hotbar-name'), held: $('held'), compass: $('compass-strip'),
      layer: $('sheet-layer'), title: $('sheet-title'), tabs: $('sheet-tabs'), body: $('sheet-body'), playHint: $('play-hint'),
      touch: $('touch-ui'), stick: $('stick'), knob: $('knob'), jumpBtn: $('b-jump'), sneakBtn: $('b-sneak'), runBtn: $('b-run'),
    };
    this.slots = [];
    for (let i = 0; i < HOTBAR; i++) {
      const b = document.createElement('button');
      b.className = 'slot';
      b.appendChild(iconCanvas(null));
      const n = document.createElement('span'); n.className = 'n'; b.appendChild(n);
      b.addEventListener('click', () => { this.g.selectSlot(i); });
      b.addEventListener('touchstart', (e) => { e.preventDefault(); this.g.selectSlot(i); }, { passive: false });
      this.el.hotbar.appendChild(b);
      this.slots.push(b);
    }
    this.heldCanvas = iconCanvas(null);
    this.el.held.appendChild(this.heldCanvas);
    this.hotSig = '';
    this.sheet = null;
    $('sheet-close').addEventListener('click', () => this.close());
    $('sheet-q').addEventListener('click', () => { if (this.sheet) { this.sheet.qhelp = !this.sheet.qhelp; this.sheet.keepScroll = true; this.render(); } });
    // 창 안을 누르고 있는 동안에는 경매 줄을 바꿔 끼우지 않는다 (누르던 단추가 사라지지 않게)
    this.el.body.addEventListener('pointerdown', () => { this.pressing = true; });
    // 같이하기: 잠 화면의 '일어나기', 왼쪽 위 사람 수
    document.querySelector('#sleep .sleep-wait button').addEventListener('click', () => this.g.leaveBed());
    $('mp').addEventListener('click', () => { if (this.isOpen) this.close(); this.open('menu', 'room'); });
    $('dev-chip').addEventListener('click', () => { if (this.isOpen) this.close(); this.open('menu', 'dev'); });
    $('b-emote').addEventListener('click', () => this.emotePick(!this.emoteOpen));
    $('b-view').addEventListener('click', () => this.g.cycleView());
    // 기념사진: 표현 창의 '기념사진'을 켜고 표현을 고르면 찍는다
    this.photoPick = false;
    $('ep-photo').addEventListener('click', () => this.setPhotoPick(!this.photoPick));
    $('ep-plain').addEventListener('click', () => this.g.photo(null));
    $('photo-close').addEventListener('click', () => this.g.photoEnd());
    $('photo-again').addEventListener('click', () => this.g.photoAgain());
    $('photo-save').addEventListener('click', async () => {
      const b = $('photo-save');
      if (b.disabled) return;
      b.disabled = true;
      const r = await this.g.photoSave();
      $('photo-msg').textContent = r ? r.msg : '';
      b.disabled = !!(r && r.ok);
      if (r && r.ok) b.textContent = '저장했어요';
    });
    // 채팅 (같이하기)
    this.chatLines = []; this.chatOpen = false;
    $('b-chat').addEventListener('click', () => this.openChat());
    $('sleep-chat').addEventListener('click', () => this.openChat());
    $('chat-close').addEventListener('click', () => this.closeChat());
    $('chat-form').addEventListener('submit', (e) => { e.preventDefault(); this.sendChat($('chat-in').value); });
    for (const t of QUICK_CHAT) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'px-btn small'; b.textContent = t;
      b.addEventListener('click', () => this.sendChat(t));
      $('chat-quick').appendChild(b);
    }
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { this.pressing = false; }, true);
    this.el.layer.addEventListener('click', (e) => { if (e.target === this.el.layer) this.close(); });
    $('b-bag').addEventListener('click', () => this.open('bag'));
    $('b-dex').addEventListener('click', () => this.open('dex'));
    $('b-menu').addEventListener('click', () => this.open('menu'));
    this.buildCompass();
    this.nameT = 0;
  }

  // ───── HUD ─────
  hotbar() {
    const inv = this.g.inv;
    const sig = inv.sel + '|' + inv.slots.slice(0, HOTBAR).map((s) => (s ? s.id + s.n : '-')).join(',');
    if (sig === this.hotSig) return;
    const prevSel = this.hotSig.split('|')[0];
    this.hotSig = sig;
    for (let i = 0; i < HOTBAR; i++) {
      const s = inv.slots[i], b = this.slots[i];
      const cv = b.firstChild, ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, 32, 32);
      if (s) ctx.drawImage(itemIcon(s.id), 0, 0);
      b.lastChild.textContent = s && s.n > 1 ? s.n : '';
      b.classList.toggle('sel', i === inv.sel);
    }
    const h = inv.held;
    const hc = this.heldCanvas.getContext('2d');
    hc.clearRect(0, 0, 32, 32);
    if (h) hc.drawImage(itemIcon(h.id), 0, 0);
    if (String(inv.sel) !== prevSel) {
      this.el.hotName.textContent = h ? ITEMS[h.id].name : '맨손';
      this.el.hotName.style.opacity = 1;
      this.nameT = 1.6;
    }
  }
  tick(dt) {
    this.unlockT = (this.unlockT || 0) - dt;
    if (this.unlockT <= 0) { this.unlockT = 1; this.g.checkUnlocks(); this.g.checkAwards(); }
    if (this.nameT > 0) { this.nameT -= dt; if (this.nameT <= 0) this.el.hotName.style.opacity = 0; }
    // 같이하기에서 바뀐 것을 받으면 다시 그린다 (누르거나 적는 중이면 끝난 뒤에)
    if (this.netDirty) {
      const s = this.sheet;
      if (!s) { this.netDirty = false; return; }
      const act = document.activeElement;
      const typing = act && (act.tagName === 'INPUT' || act.tagName === 'SELECT') && act.type !== 'range' && this.el.body.contains(act);
      if (this.pressing || typing) return;
      const only = this.netDirty === 'animals';
      this.netDirty = false;
      if (s.kind === 'auction') this.auctionRefresh();
      else if (!only || ANIMAL_SHEETS.includes(s.tab)) this.refresh();
    }
  }
  // animals: 동물 정보만 바뀌었다 (동물을 보여 주는 창만 다시 그린다)
  netRefresh(animals) { if (this.sheet && this.netDirty !== true) this.netDirty = animals ? 'animals' : true; }
  // 왼쪽 위: 같이하는 사람 수
  players() {
    const g = this.g, el = $('mp');
    $('b-chat').hidden = g.mode === 'single';
    if (g.mode === 'single') { el.hidden = true; return; }
    const on = [...g.players.values()].filter((P) => P.online);
    el.hidden = false;
    el.innerHTML = `${on.map((P) => `<span class="pl-dot" style="background:#${PLAYER_COLORS[(P.color | 0) % PLAYER_COLORS.length].toString(16).padStart(6, '0')}"></span>`).join('')}${on.length}명`;
    el.title = on.map((P) => P.name).join(', ');
    if (this.sheet && this.sheet.kind === 'menu' && this.sheet.tab === 'room') this.netRefresh();
  }
  swing() {
    this.g.swingN = (this.g.swingN | 0) + 1; // 같이하기: 다른 사람 화면에서도 내 팔을 휘두른다
    // 3인칭·2인칭: 내 모습도 팔을 휘두른다
    const me = this.g.selfAv && this.g.selfAv.map.get('me');
    if (me) me.swingT = 0.28;
    const h = this.el.held;
    h.classList.add('swing');
    clearTimeout(this.swingT);
    this.swingT = setTimeout(() => h.classList.remove('swing'), 110);
  }

  clock(time) {
    const day = Math.floor(time / TIME.DAY) + 1;
    const tod = (time / TIME.DAY) % 1;
    const mins = Math.floor(tod * 24 * 60);
    const hh = String(Math.floor(mins / 60)).padStart(2, '0'), mm = String(Math.floor(mins % 60 / 10) * 10).padStart(2, '0');
    // 0.20: 달력 날짜와 계절 (게임 하루 = 달력 하루)
    const g = this.g, d = g.cal0 != null ? dateOf(g.cal0, time) : null;
    const txt = d ? `${SEASONS[d.season].icon} ${d.m}월 ${d.d}일(${WEEK[d.w]}) ${hh}:${mm}${d.event ? ' ' + d.event.icon : ''}` : `${day}일차 ${hh}:${mm}`;
    if (this.el.clock.textContent !== txt) this.el.clock.textContent = txt;
  }
  coins(n) {
    const t = String(n);
    if (this.el.coins.lastChild.textContent !== t) this.el.coins.lastChild.textContent = t;
  }
  // 먹고 생긴 기운: 남은 시간
  buffs(b) {
    const el = this.el.buffs;
    if (!el) return;
    const t = Object.keys(BUFFS).filter((k) => b && b[k] > 0).map((k) => `${BUFFS[k].name} ${buffTime(b[k])}`).join(' · ');
    if (el.textContent !== t) { el.textContent = t; el.hidden = !t; }
  }
  quest(q, prog, flash) {
    const el = this.el.quest;
    if (!q) { el.querySelector('.qt').textContent = '모든 목표를 이뤘어요!'; el.querySelector('.qh').textContent = '자유롭게 목장을 꾸며 보세요.'; el.querySelector('.qbar i').style.width = '100%'; return; }
    el.querySelector('.qt').textContent = `목표: ${q.text} (${Math.min(prog, q.need)}/${q.need})`;
    el.querySelector('.qh').textContent = q.hint || '';
    el.querySelector('.qbar i').style.width = `${Math.min(100, (prog / q.need) * 100)}%`;
    if (flash) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
  }

  // 날씨 표시 (시계 옆)
  weather(rain) {
    const k = rain ? (this.g.curSeason === 'winter' ? '눈' : '비') : '';
    if (this.rainShown === k) return;
    this.rainShown = k;
    $('weather').hidden = !rain;
    if (rain) $('weather').textContent = k;
  }

  // 찾는 동물: 나침반 위 표시. m = { ang(도), dist, name } 또는 null
  trackMark(m) {
    const el = $('compass-mark');
    if (!m) { if (!el.hidden) el.hidden = true; return; }
    let deg = ((-this.g.player.yaw * 180) / Math.PI) % 360;
    if (deg < 0) deg += 360;
    let off = ((m.ang - deg + 540) % 360) - 180; // -180~180
    const edge = Math.abs(off) > 52;
    off = Math.max(-52, Math.min(52, off));
    el.hidden = false;
    // 화면 밖이면 나침반 가장자리에 붙인다
    el.style.left = edge ? (off < 0 ? '3px' : '217px') : `${110 + off * 2}px`;
    el.style.transform = edge ? (off < 0 ? 'none' : 'translateX(-100%)') : 'translateX(-50%)';
    const txt = `${edge ? (off < 0 ? '◀ ' : '') : (m.icon || '♥') + ' '}${m.name} ${m.dist}m${edge && off > 0 ? ' ▶' : ''}`;
    if (el.textContent !== txt) el.textContent = txt;
  }

  // 처음 하는 사람을 위한 안내 카드 (여러 개면 차례로)
  tip(title, html) {
    this.tipQ = this.tipQ || [];
    this.tipQ.push([title, html]);
    if (!this.tipOn) this.nextTip();
  }
  nextTip() {
    const el = $('tip');
    const t = this.tipQ.shift();
    clearTimeout(this.tipT);
    if (!t) { el.hidden = true; this.tipOn = false; return; }
    this.tipOn = true;
    el.querySelector('.tt').textContent = t[0];
    el.querySelector('.tb').innerHTML = t[1];
    el.hidden = false;
    el.classList.remove('in'); void el.offsetWidth; el.classList.add('in');
    el.querySelector('button').onclick = () => this.nextTip();
    this.tipT = setTimeout(() => this.nextTip(), 16000);
  }

  toast(msg, cls = '', time = 3.4) {
    const d = document.createElement('div');
    d.className = 'toast ' + cls;
    d.textContent = msg;
    this.el.toasts.appendChild(d);
    while (this.el.toasts.children.length > 4) this.el.toasts.firstChild.remove();
    setTimeout(() => d.remove(), time * 1000);
  }
  banner(title, sub = '') {
    const b = this.el.banner;
    b.innerHTML = `${esc(title)}${sub ? `<small>${esc(sub)}</small>` : ''}`;
    b.classList.add('show');
    clearTimeout(this.bannerT);
    this.bannerT = setTimeout(() => b.classList.remove('show'), 2200);
  }

  progress(p) {
    const c = this.el.cross;
    if (p > 0) { c.classList.add('prog'); c.style.setProperty('--p', Math.round(p * 100)); }
    else c.classList.remove('prog');
  }

  // 시설 놓기 확인 막대. text가 null이면 숨긴다
  // 감정 표현 고르기 (작은 창, 게임은 계속 흐른다)
  emotePick(open) {
    const el = $('emote-pick');
    this.emoteOpen = !!open;
    el.hidden = !open;
    $('b-emote').classList.toggle('on', !!open);
    if (!open) { if (this.photoPick) this.setPhotoPick(false); return; }
    const grid = el.querySelector('.eg');
    if (!grid.children.length) {
      EMOTES.forEach((e, i) => {
        const b = document.createElement('button');
        b.className = 'px-btn small';
        b.appendChild(emoteCanvas(e.id, 3).cloneNode());
        b.firstChild.getContext('2d').drawImage(emoteCanvas(e.id, 3), 0, 0);
        const t = document.createElement('span'); t.textContent = `${EMOTE_KEY_NAMES[i]} ${e.n}`; b.appendChild(t);
        b.addEventListener('click', () => (this.photoPick ? this.g.photo(e.id) : this.g.emote(e.id)));
        grid.appendChild(b);
      });
    }
    this.setPhotoPick(false);
  }
  // 표현 창: 기념사진 고르기를 켜고 끄기 (켜면 표현을 고를 때 사진을 찍는다)
  setPhotoPick(on) {
    this.photoPick = !!on;
    const el = $('emote-pick');
    el.classList.toggle('photo', this.photoPick);
    $('ep-plain').hidden = !this.photoPick;
    const touch = this.g.input.touch;
    el.querySelector('.ek').textContent = this.photoPick
      ? (touch ? '찍을 때 할 표현이나 포즈를 골라요. 앞에서 나를 찍어요' : '찍을 때 할 표현을 1~9 · 0 · - · = 로 골라요 · N: 표현 없이 · P: 그만')
      : (touch ? '누르면 내 모습을 잠깐 앞에서 보여 줘요' : '1~9 · 0 · - · = 로 골라요 · P: 기념사진 · V로 닫기');
  }
  // 기념사진: 셋·둘·하나 (빈 글이면 감춘다)
  photoCount(t) {
    const el = $('photo-count');
    if (el.textContent !== t) el.textContent = t;
    el.hidden = !t;
  }
  // 찍은 사진 보기 (null이면 닫는다)
  photoShow(url) {
    const v = $('photo-view');
    v.hidden = !url;
    if (!url) { $('photo-img').removeAttribute('src'); return; }
    $('photo-img').src = url;
    const m = this.g.photoMode || {};
    const where = this.g.input.touch ? '폰에 저장하면 사진 앱의 「구름섬 목장」 폴더에서 볼 수 있어요' : '폰에 저장: 내려받기 폴더에 PNG로';
    $('photo-msg').textContent = m.albumMsg ? `${m.albumMsg} · ${where}` : where;
    const b = $('photo-save'); b.disabled = false; b.textContent = '폰에 저장';
    frameButtons($('photo-frames'), m.frame, m.stamp, (f, st) => this.g.photoStyle(f, st));
  }
  sneakLabel(t) { const sb = this.el.sneakBtn; if (sb && sb.textContent !== t) sb.textContent = t; }
  // 농기계 운전 중 위쪽 막대: 이름 · 한 일 · 일하기 켜고 끄기 · 내리기
  driveBar(d) {
    const b = $('drive-bar');
    const sb = this.el.sneakBtn;
    if (sb) sb.textContent = !d ? '웅크리기' : VEHICLE[d.id].fly && !this.g.player.body.onGround ? '▼ 내려가기' : '내리기';
    if (!d) { b.hidden = true; return; }
    b.hidden = false;
    const it = ITEMS[d.id], n = d.area * 2 + 1;
    b.querySelector('.dn').textContent = `${it.name} ${n}×${n}`;
    const c = d.n, pc = !this.g.input.touch;
    const names = TASKS.filter(([bit]) => d.tasks & bit).map(([, n]) => n);
    b.querySelector('.ds').textContent = !d.work ? `일하기가 꺼져 있어요 · ${pc ? 'F' : '일하기 단추'}로 켜요` : !names.length ? '아래에서 할 일을 하나 이상 골라요'
      : d.high ? `너무 높아요: 땅에서 ${FLY.WORK}칸 안으로 내려가면 일해요 (${pc ? 'Shift' : '▼'})`
      : c.reaped + c.tilled + c.sown ? `거두기 ${c.reaped} · 갈기 ${c.tilled} · 심기 ${c.sown}` : `지나가는 자리를 ${names.join(' · ')}`;
    const wk = $('drive-work');
    wk.textContent = d.work ? '일하기 켜짐' : '일하기 꺼짐';
    wk.classList.toggle('on', d.work);
    wk.onclick = () => this.g.toggleWork();
    $('drive-off').onclick = () => this.g.dismount();
    $('drive-zin').onclick = () => this.g.zoomDrive(-0.15);
    $('drive-zout').onclick = () => this.g.zoomDrive(0.15);
    // 할 일 (여러 개 고르기) · 심을 씨앗
    b.querySelectorAll('#drive-tasks .dt').forEach((el, i) => {
      const bit = +el.dataset.t, name = TASKS.find(([t]) => t === bit)[1];
      el.innerHTML = `${pc ? `<span class="k">${i + 1}</span>` : ''}${name}`;
      el.classList.toggle('on', !!(d.tasks & bit));
      el.onclick = () => this.g.toggleDriveTask(bit);
    });
    const sd = $('drive-seed'), inv = this.g.inv;
    const seedName = d.seed ? `${ITEMS[d.seed].name} ${inv.count(d.seed)}` : '자동';
    sd.innerHTML = `${pc ? '<span class="k">5</span>' : ''}씨앗: ${seedName}`;
    sd.classList.toggle('bad', !!d.seed && !inv.count(d.seed));
    sd.disabled = !(d.tasks & TASK.PLANT);
    sd.onclick = () => this.g.cycleDriveSeed();
  }
  placeBar(text, ok, touch, rot = false) {
    const b = document.getElementById('place-bar');
    document.body.classList.toggle('placing', !!text);
    if (!text) { b.hidden = true; return; }
    b.hidden = false;
    b.classList.toggle('bad', !ok);
    b.querySelector('.pt').textContent = text;
    b.querySelector('.pk').textContent = ok ? (touch ? (rot ? '돌리기로 방향을 바꿔요 · 같은 곳을 다시 탭해도 놓아져요' : '같은 곳을 다시 탭해도 놓아져요') : (rot ? 'Q: 돌리기 · 같은 곳을 다시 오른쪽 클릭 또는 Enter · 취소 Esc' : '같은 곳을 다시 오른쪽 클릭 또는 Enter · 취소 Esc')) : '다른 곳을 탭해 보세요';
    const rb = document.getElementById('place-rot');
    rb.hidden = !rot;
    rb.innerHTML = touch ? '돌리기' : '<span class="k">Q</span>돌리기';
    rb.onclick = () => this.g.rotatePlace();
    const okBtn = document.getElementById('place-ok');
    okBtn.hidden = !ok;
    okBtn.onclick = () => this.g.confirmPlace();
    document.getElementById('place-no').onclick = () => this.g.cancelPlace();
  }

  target(html) {
    const t = this.el.target;
    if (!html) { if (!t.hidden) t.hidden = true; return; }
    if (t.innerHTML !== html) t.innerHTML = html;
    t.hidden = false;
  }

  buildCompass() {
    const marks = [['북', 0, true], ['북동', 45], ['동', 90, true], ['남동', 135], ['남', 180, true], ['남서', 225], ['서', 270, true], ['북서', 315]];
    const items = [];
    for (const is of ISLANDS) {
      if (is.id === 'home' || is.kind === 'step') continue;
      const ang = (Math.atan2(is.cx - 64, -(is.cz - 64)) * 180) / Math.PI;
      items.push([is.name, (ang + 360) % 360, false, true]);
    }
    let html = '';
    for (let rep = -1; rep <= 1; rep++) {
      for (const [n, a, big, isle] of [...marks, ...items]) html += `<span class="${big ? 'big' : ''}${isle ? ' isle' : ''}" style="left:${(a + rep * 360) * 2}px">${n}</span>`;
    }
    this.el.compass.innerHTML = html;
  }
  compass(yaw) {
    // 화면 정면 방위(도). yaw=0 → -z(북)
    let deg = ((-yaw * 180) / Math.PI) % 360;
    if (deg < 0) deg += 360;
    this.el.compass.style.transform = `translateX(${100 - deg * 2}px)`;
  }

  // ───── 창 ─────
  get isOpen() { return !!this.sheet; }
  open(kind, tab, data) {
    if (this.chatOpen) this.closeChat(true);
    this.g.audio.play('click');
    const defs = {
      bag: { title: '가방', tabs: this.g.mode === 'single' ? [['items', '물건'], ['craft', '만들기']] : [['items', '물건'], ['craft', '만들기'], ['gift', '주기']] },
      shop: { title: '상점', tabs: [['sell', '팔기'], ['animals', '동물 팔기'], ['buy', '사기'], ...(this.g.trader && this.g.trader.here(this.g.boardDay()) ? [['trader', '🚢 무역상']] : [])] },
      dog: { title: '개', tabs: [['dog', '개']] },
      dex: { title: '도감', tabs: [['dex', '품종 도감'], ['mine', '내 동물'], ['lines', '📜 혈통'], ['income', '수입'], ['fishlog', '물고기'], ['guide', '유전 안내'], ['album', '사진첩']] },
      menu: { title: '메뉴', tabs: this.g.dev ? [['menu', '설정'], ['backup', '백업'], ['dev', '개발자'], ['help', '도움말']] : this.g.mode === 'single' ? [['menu', '설정'], ['backup', '백업'], ['help', '도움말']] : this.g.mode === 'host' ? [['menu', '설정'], ['room', '같이하기'], ['backup', '백업'], ['help', '도움말']] : [['menu', '설정'], ['room', '같이하기'], ['help', '도움말']] },
      devlogin: { title: '개발자용', tabs: [['devlogin', '개발자용']] },
      lan: { title: '같이하기', tabs: [['lan', '같이하기']] },
      help: { title: '도움말', tabs: [['help', '도움말']] },
      name: { title: '이름표', tabs: [['name', '이름 짓기']] },
      board: { title: '게시판', tabs: [['orders', '주문'], ['contest', '대회'], ['medal', '🏅 메달'], ['village', '마을']] },
      chest: { title: '상자', tabs: [['chest', '상자']] },
      auction: { title: '경매장', tabs: [['lots', '경매'], ['request', '의뢰'], ['listing', '출품']] },
      kitchen: { title: '조리대', tabs: [['kitchen', '요리']] },
      florist: { title: '💐 꽃집', tabs: [['florist', '꽃집']] },
      cafe: { title: '☕ 카페', tabs: [['cafe', '소문']] },
      tailor: { title: '🧵 옷 가게', tabs: [['tailor', '옷']] },
      lighthouse: { title: '🗼 등대', tabs: [['lighthouse', '등대']] },
      plaza: { title: '🎪 축제 광장', tabs: [['plaza', '광장']] },
      expo: { title: '🏛 동물 전시장', tabs: [['expo', '전시'], ['expodeco', '꾸미기']] },
    };
    const d = defs[kind];
    // 예전 탭 이름 (0.15.2까지): 사기 안의 갈래 · 대회 · 만들기로 옮겨 갔다
    let bc;
    if (kind === 'shop' && BUY_CATS.some((c) => c[0] === tab)) { bc = tab; tab = 'buy'; }
    if (kind === 'bag' && tab === 'clover') tab = 'craft';
    if (kind === 'board' && tab === 'fashion') tab = 'contest';
    this.sheet = { kind, tab: tab || d.tabs[0][0], pick: -1, data, bc };
    this.el.title.textContent = (data && data.title) || d.title;
    this.el.tabs.innerHTML = '';
    for (const [id, label] of d.tabs) {
      const b = document.createElement('button');
      b.textContent = label;
      b.addEventListener('click', () => { this.sheet.tab = id; this.render(); });
      b.dataset.tab = id;
      this.el.tabs.appendChild(b);
    }
    this.el.tabs.hidden = d.tabs.length < 2;
    // 처음 화면에서 연 창(도움말·같이하기)은 처음 화면보다 위에
    this.el.layer.style.zIndex = this.g.playing ? '' : '30';
    this.el.layer.hidden = false;
    this.g.onSheet(true);
    this.render();
  }
  close() {
    if (!this.sheet) return;
    if (this.sheet.kind === 'lan') this.stopFind();
    this.sheet = null;
    this.el.layer.hidden = true;
    this.g.onSheet(false);
  }
  // ───── 채팅 (같이하기) ─────
  openChat() {
    const g = this.g;
    if (g.mode === 'single' || !g.playing || this.chatOpen) return;
    if (this.isOpen) this.close();
    this.chatOpen = true;
    document.body.classList.add('chat-open');
    $('chatbar').hidden = false;
    this.renderChatHist();
    if (document.pointerLockElement) document.exitPointerLock();
    const inp = g.input;
    inp.enabled = false; inp.breaking = false; inp.useHeld = false; inp.useQueued = false; inp.keys.clear();
    $('chat-in').value = '';
    // 휴대폰은 글자판이 바로 뜨지 않게 (자주 쓰는 말만 누를 수도 있다)
    if (!inp.touch) $('chat-in').focus();
    g.updatePlayHint();
  }
  // quiet: 다른 창을 열면서 닫을 때 (그 창이 입력을 맡는다)
  closeChat(quiet) {
    if (!this.chatOpen) return;
    this.chatOpen = false;
    document.body.classList.remove('chat-open');
    $('chatbar').hidden = true;
    $('chat-in').blur();
    const g = this.g;
    if (!quiet) {
      g.input.enabled = g.playing && !this.isOpen;
      if (g.playing && !this.isOpen && !g.sleeping && !g.input.touch) g.input.requestLock();
    }
    g.updatePlayHint();
  }
  sendChat(text) {
    if (this.g.sendChat(text)) $('chat-in').value = '';
    this.closeChat();
  }
  chatLine(l) {
    const d = document.createElement('div');
    d.className = 'cl' + (l.me ? ' me' : '');
    const b = document.createElement('b');
    b.style.color = hexColor(PLAYER_COLORS[(l.color | 0) % PLAYER_COLORS.length], 0.35);
    b.textContent = l.name;
    d.append(b, document.createTextNode(l.m));
    return d;
  }
  chatAdd(l) {
    this.chatLines.push(l);
    if (this.chatLines.length > 50) this.chatLines.shift();
    // 왼쪽 위: 최근 5줄이 10초 동안 보였다가 사라진다
    const log = $('chatlog'), el = this.chatLine(l);
    log.appendChild(el);
    while (log.children.length > 5) log.firstChild.remove();
    setTimeout(() => el.remove(), 10200);
    if (this.chatOpen) this.renderChatHist();
  }
  renderChatHist() {
    const h = $('chat-hist');
    h.replaceChildren(...this.chatLines.map((l) => this.chatLine(l)));
    h.scrollTop = h.scrollHeight;
  }
  chatReset() {
    this.closeChat(true);
    this.chatLines = [];
    $('chatlog').replaceChildren();
    $('chat-hist').replaceChildren();
  }

  // 가진 것이 바뀌어 다시 그릴 때는 보던 자리를 그대로 둔다
  refresh() { if (this.sheet) { this.sheet.keepScroll = true; this.render(); } }

  render() {
    const s = this.sheet;
    for (const b of this.el.tabs.children) b.classList.toggle('on', b.dataset.tab === s.tab);
    const body = this.el.body;
    // 스크롤 위치는 지우기 전에 읽어야 한다. 내용을 비우면 브라우저가 곧바로 0으로 되돌린다
    const top = body.scrollTop;
    body.innerHTML = '';
    const fn = {
      name: this.renderName, items: this.renderItems, gift: this.renderGift, clover: this.renderClover, craft: this.renderCraft, sell: this.renderSell, animals: this.renderAnimals, buy: this.renderShop, dex: this.renderDex, mine: this.renderMine,
      menu: this.renderMenu, backup: this.renderBackup, help: this.renderHelp, orders: this.renderOrders, contest: this.renderContests, fashion: this.renderFashion, chest: this.renderChest, build: this.renderBuild, facility: this.renderFacility, machine: this.renderMachine, pet: this.renderPet, decor: this.renderDecor, wear: this.renderWear, dog: this.renderDog,
      village: this.renderVillage, medal: this.renderMedal, income: this.renderIncome, lots: this.renderLots, request: this.renderRequest, listing: this.renderListing, kitchen: this.renderKitchen, fishlog: this.renderFishLog, guide: this.renderGuide, album: this.renderAlbum,
      trader: this.renderTrader, lines: this.renderLines, florist: this.renderFlorist, cafe: this.renderCafe, tailor: this.renderTailor, lighthouse: this.renderLighthouse, plaza: this.renderPlaza, expo: this.renderExpo, expodeco: this.renderExpoDeco,
      lan: this.renderLan, room: this.renderRoom, devlogin: this.renderDevLogin, dev: this.renderDev,
    }[s.tab];
    fn.call(this, body);
    // 0.20: 상점 주인·경매사와 이야기 (창 맨 위 말풍선)
    const npc = this.npcLine(s);
    if (npc) body.insertAdjacentHTML('afterbegin', npc);
    // ? : 이 창 설명 (누르면 위에 붙였다 뗐다)
    const qh = QUICK_HELP[s.kind + '/' + s.tab] || QUICK_HELP[s.kind];
    const qb = $('sheet-q');
    qb.hidden = !qh; qb.classList.toggle('on', !!(qh && s.qhelp));
    if (qh && s.qhelp) { const d = document.createElement('div'); d.className = 'qhelp'; d.innerHTML = qh; const st = body.querySelector(':scope > .sticky'); if (st) st.after(d); else body.prepend(d); }
    // 같은 화면을 고쳐 그릴 때는 보던 자리, 탭·화면이 바뀔 때는 맨 위
    body.scrollTop = s.keepScroll ? top : 0;
    s.keepScroll = false;
    // 0.23: 밀려 올라간 창·화면이 있으면 제자리로 (overflow:hidden 상자도 스크롤될 수 있다)
    for (let e = body.parentElement; e; e = e.parentElement) if (e.scrollTop) e.scrollTop = 0;
    if (window.scrollY) window.scrollTo(0, 0);
    if (s.kind === 'auction') s.shape = this.auctionShape();
  }

  // 0.20: 상점 주인 하나 · 경매사 두리의 한마디 (탭마다 한 번 고르고, 창을 다시 그려도 그대로)
  npcLine(s) {
    const who = s.kind === 'shop' ? { name: '상점 주인 하나', face: 'shop' } : s.kind === 'auction' ? { name: '경매사 두리', face: 'auction' } : null;
    if (!who) return '';
    s.npc = s.npc || {};
    if (!s.npc[s.tab]) {
      const g = this.g, d = g.date(), tod = g.tod(), lines = [];
      const S = SEASONS[d.season];
      if (d.event) lines.push(`${d.event.icon} 오늘은 ${d.event.n}이에요! ${d.event.text}`, `${d.event.icon} ${d.event.n} 축하해요!`);
      const nx = nextEvents(g.cal0, g.time, 2).find((e) => e.inDays > 0 && e.inDays <= 5);
      if (nx) lines.push(`${nx.icon} ${nx.inDays}일 뒤(${nx.m}월 ${nx.d}일)는 ${nx.n}이에요. 그날 오시면 선물을 드릴게요!`);
      if (s.kind === 'shop') {
        lines.push(tod < 0.45 ? '좋은 아침이에요! 오늘도 목장 일 힘내요.' : tod < 0.75 ? '어서 오세요! 천천히 둘러보세요.' : '늦게까지 고생 많아요. 따뜻한 밤 보내요.');
        lines.push({ spring: '🌸 벚꽃이 예쁘죠? 봄 한정 벚꽃나무를 들여놨어요.', summer: '☀️ 덥죠? 여름 한정 비치 파라솔 하나 어때요?', autumn: '🍁 가을엔 밭이 쑥쑥 자라요. 호박 등불·단풍나무·마녀 모자도 있어요!', winter: '❄️ 추워요! 눈사람·크리스마스 트리·산타 모자가 들어왔어요. 겨울엔 지붕 아래 밭이 잘 자라요.' }[d.season]);
        if (s.tab === 'sell') lines.push('뭘 팔러 오셨어요? 좋은 값 쳐 드릴게요.', '신선한 걸 가져오셨네요!');
        if (s.tab === 'animals') lines.push('정든 동물을 보내기 아쉽죠… 좋은 집으로 보낼게요.');
        if (s.tab === 'buy') lines.push(`${S.icon} ${S.n} 한정 물건은 장식·꾸미기에 있어요.`, `${S.icon} ${S.n} 작물 씨앗이 들어왔어요! ${SEASON_SEEDS[d.season].map((e) => ITEMS[e.id].name).join(' · ')}`);
      } else {
        lines.push('어서 오세요! 울타리 안 동물을 직접 보고 값을 불러 보세요.', '오늘의 동물들, 다들 튼튼해요. 마감 전에 서두르세요!');
        if (s.tab === 'request') lines.push('찾는 동물이 있으면 말만 하세요. 며칠 안에 구해 올게요.');
        if (s.tab === 'listing') lines.push('내 동물을 올리면 마을 사람들이 값을 불러요.');
      }
      s.npc[s.tab] = lines[Math.floor(Math.random() * lines.length)];
    }
    return `<div class="npc"><img class="npc-face" alt="" src="${npcFace(who.face)}"><div class="npc-say"><b>${who.name}</b>${esc(s.npc[s.tab])}</div></div>`;
  }

  // 같이하기: 같이 있는 사람에게 물건·코인 주기
  renderGift(body) {
    const g = this.g, s = this.sheet, inv = g.inv;
    const others = [...g.players.values()].filter((P) => P.online && P.id !== g.me.id);
    if (!others.length) { body.innerHTML = '<div class="dim">지금 같이 있는 사람이 없어요. 친구가 들어오면 물건이나 코인을 줄 수 있어요.</div>'; return; }
    if (!others.some((P) => P.id === s.to)) s.to = others[0].id;
    const P = others.find((x) => x.id === s.to);
    const top = document.createElement('div');
    top.innerHTML = `<div class="dim">누구에게 줄까요?</div><div class="toolbar gift-to"></div>`;
    for (const o of others) {
      const b = document.createElement('button');
      b.className = 'px-btn small' + (o.id === s.to ? ' on' : '');
      b.innerHTML = `<span class="pl-dot" style="background:#${PLAYER_COLORS[(o.color | 0) % PLAYER_COLORS.length].toString(16).padStart(6, '0')}"></span>${esc(o.name)}`;
      b.dataset.to = o.id;
      b.addEventListener('click', () => { s.to = o.id; s.gpick = -1; this.render(); });
      top.querySelector('.gift-to').appendChild(b);
    }
    body.appendChild(top);
    const wrap = document.createElement('div');
    wrap.className = 'cols bag-cols';
    const left = document.createElement('div');
    left.innerHTML = '<div class="dim">줄 물건을 고르세요.</div>';
    const grid = document.createElement('div');
    grid.className = 'grid'; grid.style.marginTop = '6px';
    if (!(s.gpick >= 0 && inv.slots[s.gpick])) s.gpick = -1;
    for (let i = 0; i < inv.slots.length; i++) {
      const it = inv.slots[i];
      const b = document.createElement('button');
      b.className = 'slot' + (i === s.gpick ? ' pick' : '');
      b.appendChild(iconCanvas(it && it.id));
      const n = document.createElement('span'); n.className = 'n'; n.textContent = it && it.n > 1 ? it.n : ''; b.appendChild(n);
      b.disabled = !it;
      b.addEventListener('click', () => { s.gpick = i; this.render(); });
      grid.appendChild(b);
      if (i === HOTBAR - 1) { const sep = document.createElement('div'); sep.style.gridColumn = '1 / -1'; sep.style.height = '4px'; grid.appendChild(sep); }
    }
    left.appendChild(grid);
    const right = document.createElement('div');
    right.className = 'list bag-info';
    const done = (r) => { if (r && r.msg) this.toast(r.msg, r.ok ? 'good' : null); this.refresh(); };
    const it = s.gpick >= 0 ? inv.slots[s.gpick] : null;
    if (it) {
      const amounts = [...new Set([1, 10, it.n].filter((k) => k <= it.n))];
      right.innerHTML = `<div class="row"><span class="grow"><b>${esc(ITEMS[it.id].name)}</b> ×${it.n}<br><span class="dim">${esc(P.name)}님에게 줘요</span></span></div><div class="toolbar gift-n"></div>`;
      for (const k of amounts) {
        const b = document.createElement('button');
        b.className = 'px-btn small primary';
        b.textContent = k === it.n && k > 1 ? `모두 (${k}개)` : `${k}개 주기`;
        b.addEventListener('click', async () => { const slot = s.gpick; s.gpick = -1; done(await g.giftItem(P.id, slot, k)); });
        right.querySelector('.gift-n').appendChild(b);
      }
    } else right.innerHTML = '<div class="dim">왼쪽에서 물건을 고르면 줄 개수를 고를 수 있어요.</div>';
    const coins = document.createElement('div');
    coins.className = 'row';
    coins.innerHTML = `<span class="grow"><b>코인 주기</b><br><span class="dim">내 코인 ${g.coins.toLocaleString()}</span></span><span class="toolbar gift-c"></span>`;
    for (const k of [100, 1000, 10000]) {
      const b = document.createElement('button');
      b.className = 'px-btn small';
      b.textContent = `${k.toLocaleString()}`;
      b.disabled = g.coins < k;
      b.addEventListener('click', async () => done(await g.giftCoins(P.id, k)));
      coins.querySelector('.gift-c').appendChild(b);
    }
    right.appendChild(coins);
    wrap.append(left, right);
    body.appendChild(wrap);
  }

  renderItems(body) {
    const inv = this.g.inv, s = this.sheet;
    const wrap = document.createElement('div');
    wrap.className = 'cols bag-cols';
    const hint = document.createElement('div');
    hint.className = 'dim';
    hint.textContent = '칸을 누르면 고르고, 다른 칸을 누르면 서로 바뀝니다. 같은 물건이면 하나로 합쳐져요. 맨 윗줄이 단축바예요.';
    body.appendChild(hint);
    const left = document.createElement('div');
    const grid = document.createElement('div');
    grid.className = 'grid';
    grid.style.marginTop = '6px';
    for (let i = 0; i < inv.slots.length; i++) {
      const it = inv.slots[i];
      const b = document.createElement('button');
      b.className = 'slot' + (i === s.pick ? ' pick' : '') + (i === inv.sel ? ' sel' : '');
      if (i === HOTBAR) b.style.marginTop = '0';
      b.appendChild(iconCanvas(it && it.id));
      const n = document.createElement('span'); n.className = 'n'; n.textContent = it && it.n > 1 ? it.n : ''; b.appendChild(n);
      b.addEventListener('click', () => {
        if (s.pick < 0) { s.pick = i; if (i < HOTBAR) inv.sel = i; }
        else { const a = s.pick; s.pick = -1; if (a !== i) { this.g.swapSlots(a, i); if (this.g.mode === 'client') { inv.moveTo(a, i); } } }
        this.render();
      });
      grid.appendChild(b);
      if (i === HOTBAR - 1) { const sep = document.createElement('div'); sep.style.gridColumn = '1 / -1'; sep.style.height = '4px'; grid.appendChild(sep); }
    }
    left.appendChild(grid);
    const right = document.createElement('div');
    right.className = 'list bag-info';
    const p = s.pick >= 0 ? inv.slots[s.pick] : inv.held;
    if (p) {
      const it = ITEMS[p.id];
      const price = PRICES[p.id];
      const w = WEAR[p.id];
      const tags = w ? `<div class="bag-tags"><span>입는 자리: <b>${WEAR_SLOTS[w.slot]}</b></span><span>${w.dye ? '물들이기 <b>가능</b> (12색)' : '물들이기 안 돼요'}</span>${w.unique ? `<span class="gm-uniq">★ ${w.medal ? '명예 메달 교환품' : '꾸미기 대회 상품'} · 돈으로 살 수 없어요</span>` : ''}</div>` : '';
      right.innerHTML = `<div class="row"><span class="grow"><b>${esc(it.name)}</b> × ${p.n}<br><span class="dim">${esc(it.desc || describe(p.id))}</span>${tags}${price ? `<br><span class="coin"></span>${price}코인에 팔려요` : (w && w.unique) || it.unique ? `${it.unique && !w ? '<div class="bag-tags"><span class="gm-uniq">★ 보상 장식 · 돈으로 살 수 없어요</span></div>' : ''}<span class="dim">팔 수 없어요</span>` : ''}</span></div>`;
      right.querySelector('.row').prepend(iconCanvas(p.id));
    } else right.innerHTML = '<div class="dim">빈 칸</div>';
    wrap.append(left, right);
    body.appendChild(wrap);
  }

  renderCraft(body, only, brief) {
    const list = document.createElement('div');
    list.className = 'list two';
    const season = this.g.season();
    const recipes = RECIPES.filter((r) => (only ? r.req === only : !r.req) && (!r.season || r.season === season));
    let made = 0;
    for (const r of recipes) {
      const ok = Object.entries(r.need).every(([k, n]) => this.g.countNeed(k) >= n) && (!r.req || r.req === 'kitchen' || r.req === 'clover' || r.req === 'medal' || this.g.village.built[r.req]);
      const row = document.createElement('div');
      row.className = 'row';
      row.appendChild(iconCanvas(r.out));
      const need = () => Object.entries(r.need).map(([k, n]) => `${k === 'wool' ? '양털(아무 색)' : k === 'fish' ? '물고기(아무거나)' : ITEMS[k].name} ${n}개 (가진 것 ${this.g.countNeed(k)})`).join(', ');
      row.insertAdjacentHTML('beforeend', `<span class="grow"><b>${r.season ? `${SEASONS[r.season].icon} ${SEASONS[r.season].n} 한정 · ` : ''}${ITEMS[r.out].name} ${r.n}개</b><br><span class="dim need">${need()}</span>${only && !brief ? `<br><span class="dim">${esc(ITEMS[r.out].desc || '')}</span>` : ''}</span>`);
      const b = document.createElement('button');
      const verb = only === 'medal' ? '바꾸기' : '만들기';
      b.className = 'px-btn small green'; b.textContent = verb; b.disabled = !ok;
      b.title = '꾹 누르고 있으면 계속 만들어요';
      b.dataset.out = r.out;
      // 꾹 누르면 재료가 떨어질 때까지 계속 만든다 (손을 떼면 멈춤). 누르는 동안에는 창을 다시 그리지 않고 글자만 고친다
      holdRepeat(b, async () => {
        if (!Object.entries(r.need).every(([k, n]) => this.g.countNeed(k) >= n)) return false;
        const res = await this.g.craft(r);
        if (!res) return false;
        made++;
        b.textContent = `${verb} ×${made}`;
        row.querySelector('.need').textContent = need();
        return true;
      }, () => { made = 0; this.refresh(); });
      row.appendChild(b);
      list.appendChild(row);
    }
    // 만들기 탭 맨 위에 클로버 교환 (0.16: 따로 있던 탭을 합쳤다)
    if (!only) { body.insertAdjacentHTML('beforeend', '<h3 class="part-h" style="margin-top:0">🍀 클로버 교환</h3>'); this.renderClover(body, true); body.insertAdjacentHTML('beforeend', '<h3 class="part-h">🔨 만들기</h3>'); }
    body.appendChild(list);
  }
  // 클로버 교환: 클로버 여러 개 → 네잎클로버 · 색 네잎클로버
  renderClover(body, brief) {
    const have = this.g.countNeed('clover');
    if (brief) body.insertAdjacentHTML('beforeend', `<div class="dim" style="margin-bottom:6px">클로버 ${CLOVER_COST}개 → <b>네잎클로버</b> 1개. 먹이고 짝지으면 새끼에게 돌연변이가 잘 생겨요. 가진 클로버: <b>${have}개</b></div>`);
    else body.insertAdjacentHTML('beforeend', `<div class="dim" style="margin-bottom:6px">밭에서 기른 <b>클로버</b> ${CLOVER_COST}개를 <b>네잎클로버</b> 1개로 바꿔요. 네잎클로버를 먹이고 짝지으면 새끼에게 돌연변이가 잘 생겨요. <b>황금 네잎클로버</b> 같은 색 네잎클로버는 바꿀 수 없고, 그 색 <b>토끼</b>만 찾아 와요. 가진 클로버: <b>${have}개</b></div>`);
    this.renderCraft(body, 'clover', brief);
  }
  // 0.25 수입 확인: 동물·작물이 하루(${TIME.DAY}초)에 버는 돈, 내 목장 하루 예상 수입
  renderIncome(body) {
    const g = this.g, an = g.animals, DAY = TIME.DAY;
    const fmt = (n) => Math.round(n).toLocaleString();
    // 내 목장
    let total = 0, n = 0;
    const bySp = {};
    for (const a of an.list) {
      if (!a.tamed || a.age < 1) continue;
      const item = productOf(a.species, a.ph.color), per = (PRICES[item] || 0) * (DAY / an.prodTime(a));
      total += per; n++;
      bySp[a.species] = (bySp[a.species] || 0) + per;
    }
    const spSum = Object.entries(bySp).sort((x, y) => y[1] - x[1]).map(([k, c]) => `${SPECIES[k].name} ${fmt(c)}`).join(' · ');
    body.insertAdjacentHTML('beforeend', `<div class="contest-head"><b>🏡 내 목장 하루 예상 수입: <span class="coin"></span>${fmt(total)}코인</b><br><span class="dim">다 자란 내 동물 ${n}마리가 생산물을 하루(게임 속 하루 = ${DAY / 60}분) 동안 내놓아 모두 팔면. 배가 고프면 생산이 멈춰요.${spSum ? '<br>' + spSum : ''}</span></div>`);
    // 동물별 (보통 능력치)
    const cols = [null, ...MUTANTS];
    const head = `<tr><th>동물</th><th>생산물</th><th>하루 횟수</th>${cols.map((m) => `<th>${m ? `<span class="gm gm-${m.k}">${m.n}</span>` : '보통'}</th>`).join('')}</tr>`;
    const rows = Object.keys(PRODUCE).map((sp) => {
      const per = DAY / (PRODUCE[sp].time / (0.5 + 0.5));
      const base = Object.keys(SPECIES[sp].loci.color).find((k) => !SPECIES[sp].loci.color[k].mutant && SPECIES[sp].loci.color[k].rare === 0);
      const cell = (m) => { const item = productOf(sp, m ? m.k : base); return `<td>${fmt((PRICES[item] || 0) * per)}</td>`; };
      return `<tr><td><b>${SPECIES[sp].exotic ? '🚢 ' : ''}${SPECIES[sp].name}</b></td><td>${ITEMS[productOf(sp, base)].name}</td><td>${per.toFixed(1)}</td>${cols.map(cell).join('')}</tr>`;
    }).join('');
    body.insertAdjacentHTML('beforeend', `<h3 class="part-h">🐾 동물 한 마리 하루 수입 (코인)</h3><div class="dim">생산량 ★★★ 보통 동물 기준. 생산량이 좋을수록 최대 1.5배까지 빨라져요.</div><div class="inc-wrap"><table class="inc">${head}${rows}</table></div>`);
    // 동물 값 (팔 때·경매 시작가 바탕)
    const vrow = Object.keys(PRODUCE).map((sp) => {
      const base = Object.keys(SPECIES[sp].loci.color).find((k) => !SPECIES[sp].loci.color[k].mutant && SPECIES[sp].loci.color[k].rare === 0);
      const val = (c) => animalValue(sp, { color: [c, c], pattern: ['N', 'N'], size: 0.5, yld: 0.5, temper: 0.5 });
      return `<tr><td><b>${SPECIES[sp].exotic ? '🚢 ' : ''}${SPECIES[sp].name}</b></td>${cols.map((m) => `<td>${fmt(val(m ? m.k : base))}</td>`).join('')}</tr>`;
    }).join('');
    body.insertAdjacentHTML('beforeend', `<h3 class="part-h">💰 동물 값 (상점에 팔 때, 보통 능력치)</h3><div class="inc-wrap"><table class="inc"><tr><th>동물</th>${cols.map((m) => `<th>${m ? `<span class="gm gm-${m.k}">${m.n}</span>` : '보통'}</th>`).join('')}</tr>${vrow}</table></div><div class="dim">경매에서는 숨은 유전자 값과 생산물 값이 더해져 더 비싸게 팔려요.</div>`);
    // 0.27 바다 건너 온 동물: 무역상 값과 하루 수입을 나란히
    const ex = Object.keys(SPECIES).filter((sp) => SPECIES[sp].exotic && PRODUCE[sp]).map((sp) => {
      const per = DAY / PRODUCE[sp].time;
      const base = Object.keys(SPECIES[sp].loci.color).find((k) => !SPECIES[sp].loci.color[k].mutant && SPECIES[sp].loci.color[k].rare === 0);
      const inc = (c) => (PRICES[productOf(sp, c)] || 0) * per;
      const mine = an.list.filter((a) => a.tamed && a.species === sp).length;
      return `<tr><td><b>🚢 ${SPECIES[sp].name}</b>${mine ? ` <span class="dim">(${mine}마리)</span>` : ''}</td><td>${fmt(TRADER.PRICE[sp])}</td><td>${ITEMS[productOf(sp, base)].name}</td><td>${fmt(inc(base))}</td><td>${fmt(inc('I'))}</td><td>${fmt(animalValue(sp, { color: [base, base], pattern: ['N', 'N'], size: 0.5, yld: 0.5, temper: 0.5 }))}</td></tr>`;
    }).join('');
    if (ex) body.insertAdjacentHTML('beforeend', `<h3 class="part-h">🚢 바다 건너 온 동물</h3><div class="dim">해외 무역상에게서 사는 동물이에요. 돈벌이보다는 <b>모으고, 짝지어 새 색을 찾고, 전시하는</b> 동물이에요. 무역상 값은 크게 들지만, 한 번 사면 새끼는 얼마든지 낳을 수 있어요.</div>
      <div class="inc-wrap"><table class="inc"><tr><th>동물</th><th>무역상 값</th><th>생산물</th><th>하루 수입 (보통)</th><th>하루 수입 (<span class="gm gm-I">은하수</span>)</th><th>팔 때 값 (보통)</th></tr>${ex}</table></div>`);
    // 작물 (밭 한 칸)
    const crows = Object.keys(CROP).filter((k) => CROP[k] && CROP[k].stage).map((k) => {
      let s = 0.5, got = 0;
      const r = () => (s = (s + 0.6180339887) % 1);
      for (let i = 0; i < 200; i++) for (const [id, c] of cropYield(k, r)) if (id === k) got += c;
      const avg = got / 200, grow = CROP[k].stage * 3, per = avg * (PRICES[k] || 0) * (DAY / grow);
      return { k, avg, grow, per };
    }).sort((a, b) => b.per - a.per);
    const season = g.season();
    body.insertAdjacentHTML('beforeend', `<h3 class="part-h">🌱 밭 한 칸 하루 수입 (코인)</h3><div class="dim">젖은 밭에서 심고 거두기를 쉬지 않고 했을 때. 계절 작물은 그 계절(또는 지붕 아래)에만 자라요.</div>
      <div class="inc-wrap"><table class="inc"><tr><th>작물</th><th>자라는 시간</th><th>한 번 거두면</th><th>하루</th></tr>${crows.map((c) => { const sc = CROP[c.k].season; return `<tr${sc && sc !== season ? ' class="off"' : ''}><td><b>${ITEMS[c.k].name}</b>${sc ? ` ${SEASONS[sc].icon}` : ''}</td><td>${gameDur(c.grow)}</td><td>${c.avg.toFixed(1)}개 · ${fmt(c.avg * (PRICES[c.k] || 0))}</td><td><b>${fmt(c.per)}</b></td></tr>`; }).join('')}</table></div>`);
  }
  // 0.27 명가 혈통 가계도: 가문마다 대대로 태어난 동물
  renderLines(body) {
    const g = this.g, s = this.sheet, lines = g.village.lines || {};
    const names = Object.keys(lines);
    if (!names.length) { body.innerHTML = `<div class="dim">아직 등록한 가문이 없어요. <b>도감 → 내 동물 → ✨ 특별</b>에서 다 자란 동물을 <b>명가 혈통</b>(${(BLOODLINE.PRICE / 10000).toLocaleString()}만)으로 등록하면, 그 동물의 새끼와 손주가 태어날 때마다 여기에 가계도가 이어져요.</div>`; return; }
    if (!names.includes(s.line)) s.line = names[0];
    const L = lines[s.line];
    // 지금 어디 있나: 목장 · 전시장 · 떠남
    const here = new Map();
    for (const a of g.animals.list) if (a.tamed) here.set(a.id, a.line === s.line ? '목장' : null);
    for (const p of (g.village.expo && g.village.expo.pens) || []) if (p.a) here.set(p.a.id, '전시 중');
    const gens = lineGens(L);
    const alive = (L.tree || []).filter((e) => here.get(e.id)).length;
    const top = document.createElement('div');
    top.className = 'sticky';
    top.innerHTML = `<div class="toolbar">${names.map((n) => `<button class="px-btn small${n === s.line ? ' primary' : ''}" data-line="${esc(n)}">📜 ${esc(n)}</button>`).join('')}</div>`;
    body.appendChild(top);
    top.querySelectorAll('[data-line]').forEach((b) => b.addEventListener('click', () => { s.line = b.dataset.line; this.render(); }));
    body.insertAdjacentHTML('beforeend', `<div class="contest-head"><b>📜 ${esc(s.line)} 가문</b> · ${SPECIES[L.species] ? SPECIES[L.species].name : ''}<br><span class="dim">창시자 <b>${esc(L.founder || '?')}</b> · ${(L.day | 0) + 1}일차에 등록 · ${gens.length}대까지 · 기록 ${(L.tree || []).length}마리 · 지금 함께 ${alive}마리</span></div>`);
    if (!gens.length) { body.insertAdjacentHTML('beforeend', '<div class="dim">아직 기록이 없어요. 새끼가 태어나면 여기에 이어져요.</div>'); return; }
    const box = document.createElement('div');
    box.className = 'lineage';
    for (const { gen, list } of gens) {
      const row = document.createElement('div');
      row.className = 'gen-row';
      row.innerHTML = `<div class="gen-h">${gen === 1 ? '👑 1대 (창시자)' : `${gen}대`} <span class="dim">${list.length}마리</span></div><div class="gen-list">${list.map((e) => {
        const where = here.get(e.id);
        return `<div class="gen-card${where ? '' : ' gone'}"><b>${esc(e.name)}</b>${e.crare >= 1 ? ` <span class="rare r${Math.min(5, e.crare)}">${RARE_NAME[e.crare] || ''}</span>` : ''}<br><span>${esc(e.look)}</span><br><span class="dim">${e.parents ? `${esc(e.parents[0])} × ${esc(e.parents[1])}` : '창시자'} · ${(e.day | 0) + 1}일차</span><br><span class="dim">${where ? (where === '전시 중' ? '🏛 전시 중' : '🏡 목장') : '떠났어요'}</span></div>`;
      }).join('')}</div>`;
      box.appendChild(row);
    }
    body.appendChild(box);
    body.insertAdjacentHTML('beforeend', '<div class="dim" style="margin-top:6px">혈통 동물이 새끼를 낳으면 가계도에 한 줄씩 이어져요. 팔거나 보낸 동물도 기록은 남아요 (흐리게). 대수는 혈통을 가진 부모 가운데 가장 큰 대수 + 1이에요.</div>');
  }
  // 0.24: 명예 메달 교환 — 돈으로 살 수 없는 것
  renderMedal(body) {
    const have = this.g.inv.count('medal');
    const c = MEDAL.contest;
    body.insertAdjacentHTML('beforeend', `<div class="dim" style="margin-bottom:6px">가진 명예 메달: <b style="color:#ffe066">🏅 ${have}개</b><br>
      메달은 <b>대회</b>에서만 받아요 (1·2·3등): 품평회 동네 ${c[0].join('·')} / 지역 ${c[1].join('·')} / 전국 ${c[2].join('·')} / 세계 ${c[3].join('·')}개 · 꾸미기 대회 ${MEDAL.fashion.join('·')}개 · 기념 대회 ${MEDAL.event.join('·')}개.<br>
      메달로는 <b>돈으로 살 수 없는 것</b>을 받아요. 별가루를 동물에게 뿌리면 다음 새끼에게 돌연변이가 잘 생겨요. 계절 한정 교환품은 계절마다 바뀌어요.</div>`);
    this.renderCraft(body, 'medal');
  }
  renderKitchen(body) {
    body.insertAdjacentHTML('beforeend', '<div class="dim" style="margin-bottom:6px">낚은 물고기와 목장의 달걀·우유·당근으로 요리해요. 요리를 들고 탭하면 <b>먹어요</b>: 잠깐 <b>낚시 기운</b>(입질이 빠르고 귀한 물고기가 잘 낚여요)이나 <b>빠른 걸음</b>이 생겨요. 팔면 재료보다 조금 비싸요.</div>');
    this.renderCraft(body, 'kitchen');
  }
  // 유전 안내: 그림으로 보는 유전 규칙 (닭을 예로)
  renderGuide(body) {
    const sp = SPECIES.chicken, C = sp.loci.color;
    const sw = (k) => `<i class="gsw" style="background:${swatch(k, C[k].hex)}"></i>`;
    const gene = (k) => `<span class="gg">${sw(k)}${MUTANT[k] ? `<span class="gm gm-${k}">${C[k].n}</span>` : C[k].n}</span>`;
    const pair = (a, b) => `<span class="gp">${gene(a)}${gene(b)}</span>`;
    const chick = (k) => `<span class="gc">${sw(k)}<b>${MUTANT[k] ? `<span class="gm gm-${k}">${C[k].n}</span>` : C[k].n} 닭</b></span>`;
    const order = Object.keys(C).filter((k) => !C[k].mutant).sort((a, b) => C[b].dom - C[a].dom);
    const mut = MUTANTS.slice(0, 4).map((m) => m.k);
    body.innerHTML = `<div class="guide">
      <div class="gcard"><h3>① 유전자는 두 개씩</h3>
        동물마다 <b>색 유전자 두 개</b>, <b>무늬 유전자 두 개</b>가 있어요. 겉으로는 둘 중 <b>더 센 쪽</b> 하나만 보여요.
        <div class="grow2">${pair('W', 'G')}<span class="ga">→ 겉모습</span>${chick('W')}</div>
        <div class="dim">「색 흰/황금」이라고 적혀 있으면 흰색과 황금 유전자를 하나씩 가진 거예요. 이 닭은 흰 닭으로 보여요.</div></div>
      <div class="gcard"><h3>② 어느 쪽이 더 셀까</h3>
        왼쪽일수록 세요. ${order.map(gene).join('<span class="gt">›</span>')}<span class="gt">›</span>${gene(mut[0])}<span class="gt">›</span>${gene(mut[1])}<span class="gt">›</span>…
        <div class="dim">돌연변이 색은 모두 <b>약해요</b>. 그래서 두 유전자가 <b>둘 다 돌연변이</b>여야 겉으로 보여요. 돌연변이끼리는 덜 희귀한 쪽이 이겨요. 예를 들어 「황금/무지개」는 황금 닭으로 보이고, 무지개는 숨어 있어요.</div></div>
      <div class="gcard"><h3>③ 숨은 유전자</h3>
        겉으로 안 보이는 쪽이 <b>숨은 유전자</b>예요. 동물 정보에 <span class="hid">숨은 유전자:</span> <span class="gm gm-G">황금</span>처럼 보여요. 돌연변이 색은 그 색으로 빛나는 글씨라서 바로 눈에 띄어요.
        <div class="grow2">${pair('W', 'G')}<span class="ga">=</span>${chick('W')}<span class="ga">+ 숨은</span>${gene('G')}</div></div>
      <div class="gcard"><h3>④ 새끼는 부모에게서 하나씩</h3>
        엄마와 아빠가 두 유전자 중 하나씩을 아무거나 물려줘요. 숨은 황금을 가진 두 마리를 짝지으면:
        <table class="gpun"><tr><td></td><th>${gene('W')}</th><th>${gene('G')}</th></tr>
          <tr><th>${gene('W')}</th><td>${chick('W')}</td><td>${chick('W')}<br><small>숨은 황금</small></td></tr>
          <tr><th>${gene('G')}</th><td>${chick('W')}<br><small>숨은 황금</small></td><td class="hit">${chick('G')}</td></tr></table>
        <div class="dim">4마리 중 1마리꼴로 황금 닭이 나와요. 2마리는 숨은 황금을 가진 흰 닭이에요. 황금 닭끼리 짝지으면 새끼는 모두 황금이에요.</div></div>
      <div class="gcard"><h3>⑤ 돌연변이</h3>
        새끼가 태어날 때 아주 드물게 부모에게 없던 <b>새 색 유전자</b>가 생겨요. 처음에는 숨은 유전자로 숨어 있는 일이 많아요.
        <div class="dim"><b>클로버</b>를 먹여 짝지으면 돌연변이가 잘 생기고, <b>네잎클로버</b>는 아주 잘 생겨요. <b>황금 네잎클로버</b>처럼 색 네잎클로버(그 색 토끼가 찾아 와요)는 더 잘 생기고, 귀한 클로버일수록 <b>더 희귀한 색</b>이 잘 나와요. 돌연변이는 부모에게 물려받은 귀한 색을 더 흔한 색으로 바꾸지 않아요. 희귀한 동물(황금 이상)끼리 짝지으면 더 희귀한 색이 잘 나와요. 새 섬의 야생 동물은 숨은 돌연변이를 가진 경우가 많아요.</div>
        <div class="grow2">${mut.map(gene).join(' ')} …</div></div>
      <div class="gcard"><h3>⑤-2 네잎클로버 확률표</h3>${cloverTableHTML()}</div>
      <div class="gcard"><h3>⑥ 무늬</h3>
        무늬도 색과 같아요. 민무늬 › 점박이 › 줄무늬 순서로 세요. 줄무늬는 귀해서 두 유전자가 모두 줄무늬여야 보여요.</div>
      <div class="gcard"><h3>⑦ 크기 · 생산량 · 온순함</h3>
        별 수치는 부모 둘의 <b>가운데쯤</b>에서 조금씩 흔들려요. 좋은 동물끼리 짝지을수록 좋아져요.
        <div class="dim"><b>당근</b>을 먹여 짝지으면 몸집이, <b>밀</b>을 먹이면 생산량이 커지기 쉬워요.</div></div>
      <div class="gcard"><h3>⑧ 희귀도</h3>${rarityHTML()}</div>
    </div>`;
  }

  // 사진첩: 찍은 사진 모아 보기 (이 기기에만, 세계와 따로)
  renderAlbum(body) {
    const s = this.sheet;
    body.innerHTML = '<div class="dim">사진을 불러오는 중…</div>';
    const ticket = (this.albumTicket = (this.albumTicket | 0) + 1);
    albumAll().then((list) => {
      if (ticket !== this.albumTicket || !this.sheet || this.sheet.tab !== 'album') return;
      if (s.albumSel && !list.some((p) => p.id === s.albumSel)) s.albumSel = null;
      if (s.albumSel) this.albumOne(body, list, s.albumSel);
      else this.albumGrid(body, list);
    }).catch(() => { body.innerHTML = '<div class="dim">사진첩을 열지 못했어요.</div>'; });
  }
  albumGrid(body, list) {
    body.innerHTML = `<div class="dim">기념사진을 찍으면 여기에 모여요 (${list.length}/${ALBUM_MAX}장). 사진은 이 기기에만 있어요. 오래 간직하려면 <b>폰에 저장</b>하세요.<br>찍는 법: <b>표현</b> 단추 › <b>기념사진</b> › 표현 고르기.</div>`;
    if (!list.length) { body.insertAdjacentHTML('beforeend', '<div class="album-empty">아직 사진이 없어요 📷</div>'); return; }
    const grid = document.createElement('div');
    grid.className = 'album-grid';
    for (const p of list) {
      const b = document.createElement('button');
      b.className = 'album-th'; b.dataset.id = p.id;
      b.innerHTML = `<img src="${p.thumb}" alt=""><span>${new Date(p.date).toLocaleDateString('ko-KR')} · ${p.day}일차</span>`;
      b.addEventListener('click', () => { this.sheet.albumSel = p.id; this.render(); });
      grid.appendChild(b);
    }
    body.appendChild(grid);
  }
  albumOne(body, list, id) {
    const i = list.findIndex((p) => p.id === id), p = list[i];
    body.innerHTML = `<div class="album-one"><div class="pb"><button class="px-btn small" data-a="back">‹ 목록</button><span class="dim grow">${i + 1}/${list.length} · ${new Date(p.date).toLocaleString('ko-KR')} · ${esc(p.who)} · ${p.day}일차</span>
      <button class="px-btn small" data-a="prev" ${i <= 0 ? 'disabled' : ''}>◀</button><button class="px-btn small" data-a="next" ${i >= list.length - 1 ? 'disabled' : ''}>▶</button></div>
      <img class="album-big" alt="기념사진"><div class="pb pf"></div><div class="dim pm"></div>
      <div class="pb"><button class="px-btn primary" data-a="save">폰에 저장</button><button class="px-btn" data-a="del">지우기</button></div></div>`;
    const img = body.querySelector('.album-big'), msg = body.querySelector('.pm');
    let raw = null;
    const draw = () => { if (raw) img.src = composePhoto(raw, p).toDataURL('image/png'); frameButtons(body.querySelector('.pf'), p.frame, p.stamp, restyle); };
    const restyle = (f, st) => {
      if (f) p.frame = f;
      if (st != null) p.stamp = st;
      if (raw) p.thumb = composePhoto(raw, p, 200 / raw.height).toDataURL('image/jpeg', 0.8);
      albumPut(p).catch(() => {});
      draw();
    };
    loadImage(p.raw).then((im) => { raw = im; draw(); }).catch(() => { msg.textContent = '사진을 열지 못했어요.'; });
    draw();
    body.querySelector('.album-one').addEventListener('click', async (e) => {
      const a = e.target.closest('[data-a]');
      if (!a || a.disabled) return;
      const go = (k) => { this.sheet.albumSel = list[i + k].id; this.render(); };
      if (a.dataset.a === 'back') { this.sheet.albumSel = null; this.render(); }
      else if (a.dataset.a === 'prev') go(-1);
      else if (a.dataset.a === 'next') go(1);
      else if (a.dataset.a === 'del') {
        if (!confirm('이 사진을 사진첩에서 지울까요? 폰에 저장한 사진은 그대로 남아요.')) return;
        await albumDel(p.id).catch(() => {});
        this.sheet.albumSel = list[i + 1] ? list[i + 1].id : list[i - 1] ? list[i - 1].id : null;
        this.render();
      } else if (a.dataset.a === 'save') {
        if (!raw) return;
        a.disabled = true;
        try { const where = await savePicture(photoFileName(p.date), composePhoto(raw, p).toDataURL('image/png')); msg.textContent = `저장했어요: ${where}`; a.textContent = '저장했어요'; }
        catch { msg.textContent = '저장하지 못했어요. 저장 공간이나 권한을 확인해 주세요.'; a.disabled = false; }
      }
    });
  }

  renderFishLog(body) {
    const log = (this.g.stats && this.g.stats.fishLog) || {};
    const got = FISH.filter((f) => log[f.id]).length;
    body.insertAdjacentHTML('beforeend', `<div class="dim">낚싯대(상점 → 사기)를 들고 물을 탭해 낚아요. 낚은 물고기: <b>${got}/${FISH.length}</b> · 모두 ${(this.g.stats && this.g.stats.fish) | 0}번 낚았어요.<br>🏆 모두 낚으면(낡은 장화까지) <b>황금 잉어 분수</b> 장식과 2,000코인: ${this.g.stats && this.g.stats.awards && this.g.stats.awards.fish_all ? '<b>받았어요 ✓</b>' : `${got}/${FISH.length}`}</div>`);
    const list = document.createElement('div');
    list.className = 'list two';
    for (const f of FISH) {
      const n = log[f.id] | 0;
      const row = document.createElement('div');
      row.className = 'row' + (n ? '' : ' no');
      if (n) row.appendChild(iconCanvas(f.id));
      else row.insertAdjacentHTML('beforeend', '<span class="q-icon">?</span>');
      const when = [f.season ? `${SEASONS[f.season].icon} ${SEASONS[f.season].n}에만` : '', f.ice ? '🧊 얼음낚시로만' : '', f.night ? '밤에만' : '', f.rain ? '비 올 때만' : '', f.rare ? '아주 드물게' : ''].filter(Boolean).join(' · ');
      row.insertAdjacentHTML('beforeend', `<span class="grow"><b>${n ? esc(f.name) : '???'}</b>${n ? ` <span class="dim">${n}마리</span>` : ''}<br><span class="dim">${n ? esc(f.desc) : when || '어디서나'}${n ? ` · ${PRICES[f.id]}코인` : ''}</span></span>`);
      list.appendChild(row);
    }
    body.appendChild(list);
  }

  // 물건 팔기: 동물 팔기처럼 골라서 한 번에 판다. 고른 물건마다 팔 개수를 − + 로 정한다 (꾹 누르면 빠르게)
  renderSell(body) {
    const g = this.g, inv = g.inv, s = this.sheet;
    if (!s.isel) { s.isel = new Set(); s.ik = 'all'; s.iq = {}; }
    const ids = Object.keys(PRICES).filter((k) => PRICES[k] > 0 && inv.count(k) > 0);
    for (const k of [...s.isel]) if (!ids.includes(k)) s.isel.delete(k);
    const cnt = (c) => ids.filter((k) => c === 'all' || SELL_KIND[ITEMS[k].kind] === c).length;
    if (s.ik !== 'all' && !cnt(s.ik)) s.ik = 'all';
    const shown = ids.filter((k) => s.ik === 'all' || SELL_KIND[ITEMS[k].kind] === s.ik);
    if (!ids.length) { body.innerHTML = '<div class="dim">팔 물건이 없어요. 달걀·우유·양털·작물을 팔 수 있어요. 희귀한 색일수록 비싸요!</div>'; return; }
    // 팔 개수: 정하지 않았으면 가진 것 모두
    const qty = (k) => { const n = inv.count(k), q = s.iq[k]; return q > 0 && q <= n ? q : n; };

    const top = document.createElement('div');
    top.className = 'sticky';
    const kinds = ['all', ...SELL_KINDS.map((x) => x[0]).filter((c) => cnt(c) > 0)];
    top.innerHTML = `
      <div class="toolbar">${kinds.map((c) => `<button class="px-btn small${s.ik === c ? ' primary' : ''}" data-k="${c}">${c === 'all' ? '전체' : SELL_KINDS.find((x) => x[0] === c)[1]} ${cnt(c)}</button>`).join('')}</div>
      <div class="toolbar"><button class="px-btn small" id="i-all">모두 선택</button><button class="px-btn small" id="i-none">해제</button>
        <b id="i-sum" class="push"></b><button class="px-btn small primary" id="i-sell">팔기</button></div>`;
    body.appendChild(top);
    const list = document.createElement('div');
    list.className = 'list two';
    list.innerHTML = '<div class="dim wide">줄을 누르면 고르고, 다시 누르면 빼요. 고른 물건은 <b>− +</b>로 팔 개수를 정해요 (처음에는 모두, 꾹 누르면 빠르게).</div>';
    const sumEl = top.querySelector('#i-sum'), sellBtn = top.querySelector('#i-sell');
    const summary = () => {
      const sel = ids.filter((k) => s.isel.has(k));
      const total = sel.reduce((t, k) => t + qty(k) * PRICES[k], 0);
      sumEl.innerHTML = `선택 ${sel.length}가지 · <span class="coin"></span>${total.toLocaleString()}`;
      sellBtn.disabled = !sel.length;
    };
    for (const k of shown) {
      const n = inv.count(k);
      const row = document.createElement('div');
      row.className = 'row pick-row' + (s.isel.has(k) ? ' on' : '');
      row.innerHTML = `<span class="ck"></span>`;
      row.appendChild(iconCanvas(k));
      row.insertAdjacentHTML('beforeend', `<span class="grow"><b>${esc(ITEMS[k].name)}</b> × ${n}<br><span class="dim">하나에 ${PRICES[k]}코인 · <span class="coin"></span><span class="iv">${(qty(k) * PRICES[k]).toLocaleString()}</span></span></span>
        <span class="qty"><button class="px-btn small" data-d="-1">−</button><b class="qn"></b><button class="px-btn small" data-d="1">+</button></span>`);
      const qn = row.querySelector('.qn'), iv = row.querySelector('.iv');
      const show = () => { const q = qty(k); qn.textContent = q === n ? `모두 ${q}` : `${q}`; iv.textContent = (q * PRICES[k]).toLocaleString(); };
      show();
      for (const btn of row.querySelectorAll('[data-d]')) {
        const d = +btn.dataset.d;
        // 꾹 누르면 1개씩 → 오래 누를수록 크게 (10개 넘게 누르면 5개씩)
        let held = 0;
        holdRepeat(btn, () => {
          const q = qty(k), step = held++ >= 10 ? 5 : 1;
          const nq = Math.max(1, Math.min(n, q + d * step));
          if (nq === q) return false;
          s.iq[k] = nq;
          if (!s.isel.has(k)) { s.isel.add(k); row.classList.add('on'); }
          show(); summary();
          return true;
        }, () => { held = 0; });
      }
      row.addEventListener('click', () => {
        if (s.isel.has(k)) s.isel.delete(k); else s.isel.add(k);
        row.classList.toggle('on', s.isel.has(k));
        summary();
      });
      list.appendChild(row);
    }
    body.appendChild(list);
    summary();
    top.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => { s.ik = b.dataset.k; this.render(); }));
    top.querySelector('#i-all').addEventListener('click', () => { for (const k of shown) s.isel.add(k); s.keepScroll = true; this.render(); });
    top.querySelector('#i-none').addEventListener('click', () => { s.isel.clear(); s.iq = {}; s.keepScroll = true; this.render(); });
    sellBtn.addEventListener('click', async () => {
      const sel = ids.filter((k) => s.isel.has(k)).map((k) => [k, qty(k)]);
      if (!sel.length) return;
      const total = sel.reduce((t, [k, q]) => t + q * PRICES[k], 0);
      const keep = sel.filter(([k]) => !SELL_SAFE.includes(SELL_KIND[ITEMS[k].kind]) || k.startsWith('clover4')).map(([k]) => ITEMS[k].name);
      const lines = sel.slice(0, 5).map(([k, q]) => `${ITEMS[k].name} ${q}개`).join(', ') + (sel.length > 5 ? ` 외 ${sel.length - 5}가지` : '');
      if (!confirm(`${lines}\n모두 ${total.toLocaleString()}코인에 팔까요?${keep.length ? `\n먹이·씨앗·네잎클로버·옷이 들어 있어요: ${keep.slice(0, 6).join(', ')}${keep.length > 6 ? ' 등' : ''}` : ''}`)) return;
      sellBtn.disabled = true;
      s.isel.clear(); s.iq = {};
      for (const [k, q] of sel) { const n = Math.min(q, inv.count(k)); if (n > 0) await g.sell(k, n); }
      this.refresh();
    });
  }

  // 동물 팔기: 종류 거르기, 정렬, 여러 마리 골라 한 번에 팔기 (숨은 유전자도 보인다)
  renderAnimals(body) {
    const g = this.g, an = g.animals, s = this.sheet;
    if (!s.sel) { s.sel = new Set(); s.af = 'all'; s.as = 'low'; }
    const mine = an.list.filter((a) => a.tamed);
    for (const id of [...s.sel]) if (!mine.some((a) => a.id === id)) s.sel.delete(id);
    if (s.af !== 'all' && !mine.some((a) => a.species === s.af)) s.af = 'all';
    const shown = mine.filter((a) => s.af === 'all' || a.species === s.af);
    shown.sort(SORTS[s.as][1](an));

    // 희귀 등급별 고르기 (보통 · 귀함 · 희귀 · 아주 희귀 · 전설 · 신화). 이름표 단 동물은 빼고, 다시 누르면 그 등급을 모두 뺀다
    const byTier = (t) => shown.filter((a) => (a.ph.rare | 0) === t && !a.named);
    const tiers = [0, 1, 2, 3, 4, 5].filter((t) => byTier(t).length);
    const tierOn = (t) => byTier(t).every((a) => s.sel.has(a.id));
    const top = document.createElement('div');
    top.className = 'sticky';
    top.innerHTML = `
      <div class="toolbar">${speciesBar(mine, s.af)}${sortSelect('a-sort', s.as)}<span class="dim push">목장 ${ranchText(this.g, mine.length)}</span></div>
      <div class="toolbar rare-bar"><button class="px-btn small" id="a-all">모두 선택</button><button class="px-btn small" id="a-none">해제</button><span class="dim">등급</span>${tiers.map((t) => `<button class="px-btn small${tierOn(t) ? ' on' : ''}" data-r="${t}">${t ? RARE_NAME[t] : '보통'} ${byTier(t).length}</button>`).join('')}
        <b id="a-sum" class="push"></b><button class="px-btn small primary" id="a-sell">팔기</button></div>`;
    body.appendChild(top);

    const list = document.createElement('div');
    list.className = 'list two';
    list.innerHTML = shown.length ? `<div class="dim wide">'모두 선택'은 지금 보이는 동물 중 이름표를 단 동물과 희귀 동물(황금 이상 돌연변이)을 빼고 골라요. <b>등급</b> 버튼(보통·귀함·희귀·아주 희귀·전설·신화)은 그 등급을 모두 고르고, 다시 누르면 빼요(이름표 단 동물은 빼고). <span class="hid">숨은 유전자</span> 가운데 돌연변이 색은 그 색 글씨로, 흔한 것은 <span class="gn">회색</span>으로 보여요.</div>` : '<div class="dim wide">길들인 동물이 없어요.</div>';
    const sumEl = top.querySelector('#a-sum'), sellBtn = top.querySelector('#a-sell');
    const summary = () => {
      const sel = mine.filter((a) => s.sel.has(a.id));
      const total = sel.reduce((t, a) => t + an.price(a), 0);
      sumEl.innerHTML = `선택 ${sel.length}마리 · <span class="coin"></span>${total}`;
      sellBtn.disabled = !sel.length;
    };
    for (const a of shown) {
      const row = document.createElement('div');
      row.className = 'row pick-row' + (s.sel.has(a.id) ? ' on' : '');
      row.innerHTML = `<span class="ck"></span><span class="grow">${animalLine(a, [a.follow ? '따라오는 중' : ''])}</span><span class="money"><span class="coin"></span>${an.price(a)}</span>`;
      row.addEventListener('click', () => {
        if (s.sel.has(a.id)) s.sel.delete(a.id); else s.sel.add(a.id);
        row.classList.toggle('on', s.sel.has(a.id));
        summary();
      });
      list.appendChild(row);
    }
    body.appendChild(list);
    summary();

    top.querySelectorAll('[data-f]').forEach((b) => b.addEventListener('click', () => { s.af = b.dataset.f; this.render(); }));
    top.querySelector('#a-sort').addEventListener('change', (e) => { s.as = e.target.value; this.render(); });
    top.querySelector('#a-all').addEventListener('click', () => { for (const a of shown) if (!a.named && !a.ph.mutant) s.sel.add(a.id); s.keepScroll = true; this.render(); });
    top.querySelector('#a-none').addEventListener('click', () => { s.sel.clear(); s.keepScroll = true; this.render(); });
    top.querySelectorAll('[data-r]').forEach((btn) => btn.addEventListener('click', () => {
      const t = +btn.dataset.r, on = tierOn(t);
      for (const a of byTier(t)) if (on) s.sel.delete(a.id); else s.sel.add(a.id);
      s.keepScroll = true; this.render();
    }));
    sellBtn.addEventListener('click', () => {
      const sel = mine.filter((a) => s.sel.has(a.id));
      if (!sel.length) return;
      const total = sel.reduce((t, a) => t + an.price(a), 0);
      const special = sel.filter((a) => a.named || a.ph.mutant).length;
      if (!confirm(`${sel.length}마리를 ${total}코인에 팔까요?${special ? `\n이름표·희귀 동물 ${special}마리가 들어 있어요.` : ''}\n판 동물은 되돌릴 수 없어요.`)) return;
      sellBtn.disabled = true;
      s.sel.clear();
      Promise.resolve(g.sellAnimals(sel)).then(() => this.refresh());
    });
  }

  // 사기: 위에 갈래 버튼, 아래에 그 갈래의 물건
  renderShop(body) {
    const g = this.g, s = this.sheet;
    const cats = BUY_CATS.filter((c) => !c[2] || g.unlocked(c[2]));
    if (!cats.some((c) => c[0] === s.bc)) s.bc = 'seed';
    const top = document.createElement('div');
    top.className = 'sticky';
    const bar = document.createElement('div');
    bar.className = 'toolbar buy-cats';
    top.appendChild(bar);
    bar.innerHTML = cats.map(([id, label]) => `<button class="px-btn small${s.bc === id ? ' primary' : ''}${g.unlockNew && g.unlockNew[id] ? ' new' : ''}" data-bc="${id}">${label}</button>`).join('');
    bar.querySelectorAll('[data-bc]').forEach((b) => b.addEventListener('click', () => { s.bc = b.dataset.bc; if (g.unlockNew) delete g.unlockNew[s.bc]; this.render(); }));
    body.appendChild(top);
    if (g.unlockNew) delete g.unlockNew[s.bc];
    const fn = { seed: this.renderSeeds, build: this.renderBuild, facility: this.renderFacility, decor: this.renderDecor, wear: this.renderWear, pet: this.renderPet, machine: this.renderMachine }[s.bc];
    fn.call(this, body);
  }
  // 0.20: 이 계절에만 파는 물건 (kind: 'block' 장식 · 'wear' 옷)
  seasonShop(kind) {
    const d = this.g.date(), S = SEASONS[d.season];
    const list = kind === 'seed' ? SEASON_SEEDS[d.season] : SEASON_ITEMS[d.season].filter((e) => ITEMS[e.id].kind === kind);
    const left = daysToNextSeason(this.g.cal0, this.g.time);
    const what = kind === 'seed' ? `${S.n} 작물` : `${S.n} 한정`;
    return { list, note: list.length ? `<b>${S.icon} ${what}</b>: ${list.map((e) => ITEMS[e.id].name).join(' · ')} (${j(S.n, '이/가')} 끝나기까지 ${left}일). ` : '' };
  }
  renderSeeds(body) {
    const sw = this.seasonShop('seed');
    this.renderBuy(body, [...sw.list, ...SHOP], sw.note + '계절 작물은 하늘이 뚫린 밭에서 그 계절에만 자라요 (지붕 아래 온실은 언제나).');
  }
  // 대회: 꾸미기 대회(열렸을 때는 위에) + 품평회
  renderContests(body) {
    const g = this.g, bd = g.board, f = bd.fashion;
    const fashionOn = g.unlocked('fashion');
    const live = fashionOn && f && fashionRound(g.boardDay()) === f.round && !f.entered;
    const part = (fn, title) => { const d = document.createElement('div'); d.className = 'contest-part'; if (title) d.innerHTML = `<h3 class="part-h">${title}</h3>`; fn.call(this, d); return d; };
    const parts = [part(this.renderContest, fashionOn || bd.evContest ? '🏆 품평회' : '')];
    if (bd.evContest) parts.unshift(part(this.renderEventContest, `${bd.evContest.icon} ${esc(bd.evContest.name)} 기념 대회`));
    if (fashionOn) parts[live ? 'unshift' : 'push'](part(this.renderFashion, '👗 꾸미기 대회'));
    if (bd.evWins && bd.evWins.length) parts.push(part(this.renderEventLog, '📜 기념 대회 기록'));
    body.append(...parts);
  }

  renderBuy(body, items = SHOP, note = '') {
    const g = this.g, s = this.sheet;
    const list = document.createElement('div');
    list.className = 'list two';
    list.innerHTML = `<div class="dim wide">가진 돈: <span class="coin"></span>${g.coins.toLocaleString()}${note ? ` · ${note}` : ''}${items.some(bulkOK) ? "<br>값 단추는 한 묶음, <b>여러 개</b>는 수량이나 'n코인어치'로 한꺼번에 사요." : ''}</div>`;
    for (const e of items) {
      const row = document.createElement('div');
      const open = s.buyOpen === e.id;
      row.className = 'row buy-row' + (open ? ' open' : '');
      row.appendChild(iconCanvas(e.id));
      row.insertAdjacentHTML('beforeend', `<span class="grow"><b>${ITEMS[e.id].name} ${e.n}개</b><br><span class="dim">${esc(describe(e.id))}</span></span>`);
      const b = document.createElement('button');
      b.className = 'px-btn small primary'; b.innerHTML = `<span class="coin"></span>${e.price.toLocaleString()}`;
      b.disabled = g.coins < e.price;
      b.addEventListener('click', async () => { b.disabled = true; await g.buy(e); this.refresh(); });
      row.appendChild(b);
      // 여러 개 사기는 한 칸에 많이 쌓이는 것만 (농기계·침대·큰 시설은 하나씩)
      if (bulkOK(e)) {
        const more = document.createElement('button');
        more.className = 'px-btn small more'; more.textContent = open ? '닫기' : '여러 개';
        more.addEventListener('click', () => { s.buyOpen = open ? null : e.id; s.buyQty = 1; this.refresh(); });
        row.appendChild(more);
        if (open) row.appendChild(this.bulkPanel(e));
      }
      list.appendChild(row);
    }
    body.appendChild(list);
    return list;
  }
  // 한꺼번에 사기: 묶음 수를 고르거나, 'n코인어치'를 적으면 그만큼
  bulkPanel(e) {
    const g = this.g, s = this.sheet, it = ITEMS[e.id];
    const byCoin = Math.floor(g.coins / e.price), byRoom = Math.floor(g.inv.room(e.id) / e.n);
    const max = Math.max(0, Math.min(999, byCoin, byRoom));
    const p = document.createElement('div');
    p.className = 'bulk';
    const chips = [100, 500, 1000, 5000, 10000, 50000, 100000, 500000].filter((c) => c >= e.price).slice(0, 4);
    const kn = (c) => (c >= 10000 ? `${c / 10000}만` : c >= 1000 ? `${c / 1000}천` : `${c}`);
    p.innerHTML = `<div class="bulk-line"><button class="px-btn small" data-d="-10">−10</button><button class="px-btn small" data-d="-1">−</button><input class="bq" type="number" min="1" max="999" inputmode="numeric" aria-label="묶음 수"><span class="dim">묶음</span><button class="px-btn small" data-d="1">+</button><button class="px-btn small" data-d="10">+10</button><button class="px-btn small" data-max="1">최대</button></div>`
      + `<div class="bulk-line"><input class="bc" type="number" min="0" inputmode="numeric" placeholder="얼마치?" aria-label="코인어치"><span class="dim">코인어치</span>${chips.map((c) => `<button class="px-btn small" data-c="${c}">${kn(c)}</button>`).join('')}</div>`
      + `<div class="bulk-line"><span class="grow bs"></span><button class="px-btn small primary bb">사기</button></div>`;
    const q = p.querySelector('.bq'), cIn = p.querySelector('.bc'), sum = p.querySelector('.bs'), go = p.querySelector('.bb');
    const set = (v, typing) => {
      s.buyQty = Math.max(1, Math.min(999, v | 0));
      if (!typing) q.value = s.buyQty;
      const n = s.buyQty, total = n * e.price;
      const why = n > byCoin ? '돈이 모자라요' : n > byRoom ? `가방 자리가 모자라요 (최대 ${byRoom}묶음)` : '';
      sum.innerHTML = `${esc(it.name)} <b>${(n * e.n).toLocaleString()}개</b> · <span class="coin"></span>${total.toLocaleString()}${why ? ` <span class="bad">${why}</span>` : ''}`;
      go.disabled = !!why;
    };
    set(s.buyQty || 1);
    p.addEventListener('click', (ev) => ev.stopPropagation());
    p.querySelectorAll('[data-d]').forEach((b) => b.addEventListener('click', () => { cIn.value = ''; set(s.buyQty + +b.dataset.d); }));
    p.querySelector('[data-max]').addEventListener('click', () => { cIn.value = ''; set(max || 1); });
    p.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { cIn.value = b.dataset.c; set(Math.floor(+b.dataset.c / e.price)); }));
    q.addEventListener('input', () => { cIn.value = ''; set(+q.value || 1, true); });
    q.addEventListener('change', () => set(+q.value || 1));
    cIn.addEventListener('input', () => set(Math.floor((+cIn.value || 0) / e.price)));
    go.addEventListener('click', async () => {
      go.disabled = true;
      const got = await g.buyMany(e, s.buyQty);
      if (got) s.buyOpen = null;
      this.refresh();
    });
    return p;
  }
  renderMachine(body) { this.renderBuy(body, SHOP_MACHINE, '들고 탭하면 올라타요. 운전하며 지나가는 넓은 땅을 거두고·갈고·물 주고·씨 뿌려요.'); }
  renderWear(body) { const sw = this.seasonShop('wear'); this.renderBuy(body, [...sw.list, ...SHOP_WEAR], sw.note + '동물에게 입히는 옷과 장식이에요. 들고 길들인 동물을 탭하면 입혀요 (머리·목·등·발에 하나씩). 색 고르기와 벗기기는 도감 → 내 동물 → 꾸미기에서 해요. 동물을 팔면 입던 것은 가방으로 돌아와요. 꾸미기 대회 우승 상품은 여기서 살 수 없어요.'); }
  renderDecor(body) { const sw = this.seasonShop('block'); this.renderBuy(body, [...sw.list, ...SHOP_DECOR], sw.note + '목장을 꾸미는 장식물이에요. 길게 눌러 캐면 다시 가방으로 돌아와요.'); }
  renderPet(body) { this.renderBuy(body, SHOP_PET, `목장개는 따라다니고, 길들인 동물을 내 쪽으로 몰아오고, 가끔 물건을 물어 와요. 한 사람이 ${DOG.MAX}마리까지 데리고 있을 수 있어요.`); }
  // 개 창: 쓰다듬기 · 따라오기 · 기다리기 · 동물 몰기 · 이름 · 가방에 넣기
  renderDog(body) {
    const g = this.g, s = this.sheet;
    const d = g.dogs.byId(s.data && s.data.id);
    if (!d) { body.innerHTML = '<div class="dim">개가 떠났어요.</div>'; return; }
    const mine = d.owner === g.me.id, P = g.players.get(d.owner), br = BREEDS[d.breed];
    this.el.title.textContent = d.name;
    const icon = iconCanvas(br.item);
    body.innerHTML = `<div class="row"><span class="ic"></span><span class="grow"><b>${esc(d.name)}</b> · ${br.n}<br><span class="dim">${mine ? '내 개' : `${esc(P ? P.name : '누군가')}의 개`} · 지금: <b>${MODE_NAME[d.mode]}</b>${d.mode === 'herd' ? ' (둘레의 동물을 모으는 중)' : ''}</span></span></div>
      <div class="menu-col" style="margin-top:10px;width:auto;grid-template-columns:repeat(2,1fr)">
        <button class="px-btn primary" data-c="pet">쓰다듬기</button>
        ${mine ? `<button class="px-btn ${d.mode === 'follow' ? 'on' : ''}" data-c="follow">따라오기</button>
        <button class="px-btn ${d.mode === 'stay' ? 'on' : ''}" data-c="stay">여기서 기다리기</button>
        <button class="px-btn ${d.mode === 'herd' ? 'on' : ''}" data-c="herd">동물 몰기 (둘레 ${br.herd}칸)</button>
        <button class="px-btn" data-c="bag">가방에 넣기</button>` : ''}
      </div>
      ${mine ? `<form class="setting" id="dog-name" style="margin-top:10px" autocomplete="off"><span>이름</span><input class="px-select" maxlength="10" value="${esc(d.name)}" style="width:140px"><button class="px-btn small" type="submit">바꾸기</button></form>` : ''}
      <div class="dim" style="margin-top:8px">따라다니는 개는 가끔 씨앗·사과·당근 같은 것을 물어 와요. 아주 가끔은 네잎클로버도요!</div>`;
    body.querySelector('.ic').appendChild(icon);
    const run = async (cmd) => {
      const r = await g.dogCmd(d.id, cmd);
      if (r && r.msg) this.toast(r.msg, r.ok ? 'good' : '');
      if (cmd === 'bag' && r && r.ok) { this.close(); return; }
      if (cmd === 'pet' || cmd === 'herd') { this.close(); return; }
      setTimeout(() => { if (this.sheet === s) { s.keepScroll = true; this.render(); } }, g.mode === 'client' ? 450 : 0);
    };
    for (const b of body.querySelectorAll('[data-c]')) b.addEventListener('click', () => run(b.dataset.c));
    const f = body.querySelector('#dog-name');
    if (f) f.addEventListener('submit', (e) => { e.preventDefault(); run('name:' + f.querySelector('input').value); });
  }
  renderBuild(body) { this.renderBuy(body, SHOP_BUILD, '유리·문·반 블록·랜턴으로 집과 목장을 꾸며 보세요. 양털 블록은 양털 2개로 만들어요.'); }
  renderFacility(body) {
    const g = this.g;
    const list = this.renderBuy(body, SHOP_FACILITY, '목장 일을 덜어 주는 시설이에요.');
    const price = BAG.PRICES[g.bagLevel];
    const row = document.createElement('div');
    row.className = 'row';
    row.appendChild(iconCanvas('chest'));
    row.insertAdjacentHTML('beforeend', `<span class="grow"><b>가방 늘리기</b> (지금 ${g.inv.size}칸)<br><span class="dim">${price === undefined ? '가방을 가장 크게 늘렸어요.' : `가방이 ${BAG.STEP}칸 늘어나요 (${g.bagLevel + 1}/${BAG.PRICES.length}단계).`}</span></span>`);
    if (price !== undefined) {
      const b = document.createElement('button');
      b.className = 'px-btn small primary'; b.innerHTML = `<span class="coin"></span>${price}`;
      b.disabled = g.coins < price;
      b.addEventListener('click', async () => { b.disabled = true; await g.buyBag(); this.refresh(); });
      row.appendChild(b);
    }
    list.appendChild(row);
  }

  renderDex(body) {
    const dex = this.g.dex;
    let total = 0, have = 0;
    for (const sp in SPECIES) {
      const got = dex[sp] || [];
      // 0.26: 하트무늬(수집가 경매에만)는 모았을 때만 덤으로 보인다
      const all = allPhenotypes(sp, true).filter((p) => !SPECIES[sp].loci.pattern[p.pattern].special || got.includes(p.key));
      const base = allPhenotypes(sp);
      const n = base.filter((p) => got.includes(p.key)).length;
      if (!SPECIES[sp].exotic) { total += base.length; have += n; }
      const h = document.createElement('h3');
      h.style.margin = '8px 0 4px';
      h.textContent = `${SPECIES[sp].exotic ? '🚢 ' : ''}${SPECIES[sp].name} (${n}/${base.length})`;
      body.appendChild(h);
      const grid = document.createElement('div');
      grid.className = 'dex-grid';
      for (const p of all) {
        const known = got.includes(p.key);
        const d = document.createElement('div');
        d.className = 'dex' + (known ? '' : ' no') + (p.rare ? ' r' + p.rare : '');
        d.innerHTML = `<i style="background:${known ? swatch(p.color, p.hex) : '#555'}"></i><span>${known ? esc(p.label) : '???'}${p.rare ? ` <span class="stars">${'★'.repeat(p.rare)}</span>` : ''}</span>`;
        grid.appendChild(d);
      }
      body.appendChild(grid);
    }
    body.insertAdjacentHTML('afterbegin', `<div class="dim">길들이거나 태어난 동물의 겉모습이 기록돼요. 모은 수: <b>${have}/${total}</b> (🚢 해외 동물은 따로).<br>
      ${rarityHTML()}</div>${this.awardsHTML()}`);
  }

  // 도감·대회 보상 (0.18): 다 모으면 한 번만 받는다
  awardsHTML() {
    const g = this.g, got = (g.stats && g.stats.awards) || {};
    const st = { dex: g.dex, fishLog: g.stats && g.stats.fishLog, fashionWins: g.board.fashionWins };
    const rows = AWARDS.map((a) => {
      const [n, t] = a.prog(st), done = !!got[a.key];
      const items = Object.entries(a.reward.items || {}).map(([k, c]) => `${ITEMS[k].unique ? '★' : ''}${ITEMS[k].name}${c > 1 ? ' ' + c : ''}`).join(' · ');
      return `<div class="aw${done ? ' got' : ''}"><b>${esc(a.name)}</b> <span class="dim">${done ? '받았어요 ✓' : `${n}/${t}`}</span><br><span class="dim">${a.reward.coins.toLocaleString()}코인 · ${esc(items)}</span></div>`;
    }).join('');
    return `<details class="awards"${Object.keys(got).length ? '' : ' open'}><summary>🏆 도감·대회 보상 <span class="dim">(${Object.keys(got).filter((k) => AWARD[k]).length}/${AWARDS.length})</span></summary><div class="aw-grid">${rows}</div><div class="dim">★ 장식은 돈으로 살 수 없어요. 같이하기에서는 들어와 있는 모두가 받아요.</div></details>`;
  }

  // 내 동물: 거르기·정렬·찾기
  renderMine(body) {
    const g = this.g, an = g.animals, s = this.sheet;
    if (!s.mf) { s.mf = 'all'; s.ms = 'kind'; }
    const mine = an.list.filter((a) => a.tamed);
    if (!mine.length) { body.innerHTML = '<div class="dim">아직 길들인 동물이 없어요.</div>'; return; }
    if (s.mf !== 'all' && !mine.some((a) => a.species === s.mf)) s.mf = 'all';
    const dressed = (a) => !!(a.wear && Object.values(a.wear).some(Boolean));
    const shown = mine.filter((a) => (s.mf === 'all' || a.species === s.mf) && (!s.mw || dressed(a))).sort(SORTS[s.ms][1](an));
    const nFollow = mine.filter((a) => a.follow && (g.mode === 'single' || !a.followWho || a.followWho === g.me.id)).length;
    const top = document.createElement('div');
    top.className = 'sticky';
    top.innerHTML = `<div class="toolbar">${speciesBar(mine, s.mf)}${sortSelect('m-sort', s.ms)}<span class="dim push">목장 ${ranchText(this.g, mine.length)}</span></div>
      <div class="toolbar"><button class="px-btn small${s.mw ? ' primary' : ''}" id="m-dressed">👗 꾸민 동물만 ${mine.filter(dressed).length}</button><button class="px-btn small" id="m-stay"${nFollow ? '' : ' disabled'}>✋ 모두 기다리기${nFollow ? ` (${nFollow})` : ''}</button></div>`;
    body.appendChild(top);
    top.querySelector('#m-dressed').addEventListener('click', () => { s.mw = !s.mw; this.render(); });
    top.querySelector('#m-stay').addEventListener('click', async () => { const r = await g.stayAll(); if (r && r.n) this.toast(`따라오던 동물 ${r.n}마리가 그 자리에서 기다려요.`, 'good'); s.keepScroll = true; this.refresh(); });
    const list = document.createElement('div');
    list.className = 'list two';
    list.innerHTML = `<div class="dim wide">'찾기'를 누르면 나침반에 그 동물이 있는 곳이 표시돼요. 숨은 유전자끼리 만나면 겉으로 드러나요.${s.mw && !shown.length ? '<br><b>꾸민 동물이 없어요.</b> 상점 → 꾸미기에서 옷을 사서 들고 동물을 탭해 입혀요.' : ''}</div>`;
    for (const a of shown) {
      const row = document.createElement('div');
      row.className = 'row';
      const worn = a.wear ? Object.keys(WEAR_SLOTS).filter((k) => a.wear[k]).map((k) => (a.dye && a.dye[k] !== undefined ? `${PALETTE[a.dye[k]].n} ` : '') + ITEMS[a.wear[k]].name).join(' · ') : '';
      row.innerHTML = `<span class="grow">${animalLine(a)}${worn ? `<br><span class="dim">입은 것: ${esc(worn)}</span>` : ''}</span>`;
      const col = document.createElement('div');
      col.className = 'btn-col';
      if (worn) {
        const u = document.createElement('button');
        u.className = 'px-btn small' + (s.dressId === a.id ? ' primary' : ''); u.textContent = '꾸미기'; u.dataset.dress = a.id;
        u.addEventListener('click', () => { s.dressId = s.dressId === a.id ? null : a.id; s.keepScroll = true; this.render(); });
        col.appendChild(u);
      }
      const sp = document.createElement('button');
      sp.className = 'px-btn small' + (s.specId === a.id ? ' primary' : ''); sp.textContent = '✨ 특별';
      sp.addEventListener('click', () => { s.specId = s.specId === a.id ? null : a.id; s.keepScroll = true; this.render(); });
      col.appendChild(sp);
      const f = document.createElement('button');
      f.className = 'px-btn small' + (g.track === a.id ? ' primary' : ''); f.textContent = g.track === a.id ? '찾는 중' : '찾기';
      f.addEventListener('click', () => { if (g.track === a.id) { g.track = null; s.keepScroll = true; this.render(); } else { g.findAnimal(a); this.close(); } });
      const b = document.createElement('button');
      b.className = 'px-btn small'; b.textContent = a.follow ? '따라오는 중' : '기다리는 중';
      b.addEventListener('click', async () => { await g.toggleFollowAnimal(a); this.refresh(); });
      col.append(f, b);
      row.appendChild(col);
      list.appendChild(row);
      if (worn && s.dressId === a.id) list.appendChild(this.dressPanel(a));
      if (s.specId === a.id) list.appendChild(this.specialPanel(a));
    }
    body.appendChild(list);
    top.querySelectorAll('[data-f]').forEach((b) => b.addEventListener('click', () => { s.mf = b.dataset.f; this.render(); }));
    top.querySelector('#m-sort').addEventListener('change', (e) => { s.ms = e.target.value; this.render(); });
  }

  // 내 동물 → 꾸미기: 입은 것마다 색 고르기 · 벗기기
  dressPanel(a) {
    const g = this.g, s = this.sheet;
    const box = document.createElement('div');
    box.className = 'row wide dress-panel';
    const again = () => { s.keepScroll = true; this.refresh(); };
    let html = '<div class="grow">';
    for (const slot of Object.keys(WEAR_SLOTS)) {
      const id = a.wear && a.wear[slot];
      if (!id) continue;
      const w = WEAR[id], cur = a.dye ? a.dye[slot] : undefined;
      html += `<div class="dress-row"><b>${WEAR_SLOTS[slot]}</b> ${esc(ITEMS[id].name)}${w.unique ? ' <span class="rare r4">대회 상품</span>' : ''}
        <span class="sw-row">${w.dye ? `<button class="sw base${cur === undefined ? ' on' : ''}" data-slot="${slot}" data-c="-1" title="본디 색">본디</button>` + PALETTE.map((p, i) => `<button class="sw${cur === i ? ' on' : ''}" data-slot="${slot}" data-c="${i}" title="${p.n}" style="background:${css(p.hex)}"></button>`).join('') : '<span class="dim">색을 바꿀 수 없어요</span>'}</span>
        <button class="px-btn small" data-off="${slot}">벗기기</button></div>`;
    }
    html += `<div class="dim">색은 공짜로 바꿀 수 있어요. 벗기면 색은 처음으로 돌아가요.</div></div><button class="px-btn small" data-undress="${a.id}">모두 벗기기</button>`;
    box.innerHTML = html;
    box.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', async () => { await g.dyeWear(a, b.dataset.slot, +b.dataset.c); again(); }));
    box.querySelectorAll('[data-off]').forEach((b) => b.addEventListener('click', async () => { b.disabled = true; await g.undress(a, b.dataset.off); again(); }));
    box.querySelector('[data-undress]').addEventListener('click', async (e) => { e.target.disabled = true; await g.undress(a, ''); s.dressId = null; again(); });
    return box;
  }

  // ───── 게시판: 주문 ─────
  renderOrders(body) {
    const g = this.g, s = this.sheet, bd = g.board;
    if (s.pickOrder) {
      const o = bd.orders.find((x) => x.id === s.pickOrder && !x.done);
      if (o) { this.renderOrderPick(body, o); return; }
      s.pickOrder = null;
    }
    body.insertAdjacentHTML('beforeend', `<div class="dim">마을 사람들의 주문이에요. 들어준 자리에는 <b>다음 날 아침</b>에 새 주문이 와요. 지금까지 들어준 주문: <b>${bd.done}</b>개</div>`);
    const list = document.createElement('div');
    list.className = 'list';
    list.style.marginTop = '6px';
    for (const o of bd.orders) {
      const row = document.createElement('div');
      row.className = 'row order' + (o.done ? ' done' : '') + (o.kind === 'challenge' || o.kind === 'event' ? ' challenge' : '');
      if (o.type === 'item') row.appendChild(iconCanvas(o.item));
      else row.insertAdjacentHTML('beforeend', `<span class="oi">${o.kind === 'challenge' ? '★' : '♥'}</span>`);
      const extra = Object.entries(o.extra || {}).map(([k, n]) => ` + ${ITEMS[k].name} ${n}`).join('');
      let status = '';
      if (o.done) status = o.kind === 'event' ? '완료!' : o.discarded ? '거절했어요 · 내일 아침 새 주문' : '완료! · 내일 아침 새 주문';
      else if (o.type === 'item') status = `가진 것 ${g.inv.count(o.item)}/${o.n}`;
      else { const n = g.animals.list.filter((a) => fits(o, a)).length; status = n ? `보낼 수 있는 동물 ${n}마리` : (o.trait ? '조건에 맞는 다 자란 동물이 없어요' : '아직 없어요 · 숨은 유전자를 살펴 짝지어 보세요'); }
      row.insertAdjacentHTML('beforeend', `<span class="grow"><span class="dim">${esc(o.who)}${o.kind === 'challenge' ? ' · 도전 주문' : ''}${o.kind === 'event' ? ` · <b>기념일 주문</b> (${Math.max(0, o.until - g.boardDay()) ? `${o.until - g.boardDay() + 1}일 남음` : '오늘까지'})` : ''}</span><br><b>${esc(orderText(o))}</b><br><span class="dim">${status}</span></span><span class="money"><span class="coin"></span>${o.reward}${extra}</span>`);
      if (!o.done) {
        const col = document.createElement('div');
        col.className = 'btn-col';
        const b = document.createElement('button');
        b.className = 'px-btn small primary';
        if (o.type === 'item') {
          b.textContent = '건네기';
          b.disabled = g.inv.count(o.item) < o.n;
          b.addEventListener('click', async () => { b.disabled = true; await g.deliverItem(o); this.refresh(); });
        } else {
          b.textContent = '동물 고르기';
          b.disabled = !g.animals.list.some((a) => fits(o, a));
          b.addEventListener('click', () => { s.pickOrder = o.id; this.render(); });
        }
        const x = document.createElement('button');
        x.className = 'px-btn small'; x.textContent = '거절';
        x.addEventListener('click', async () => { if (confirm('이 주문을 거절할까요? 내일 아침에 새 주문이 와요.')) { await g.discardOrder(o); this.refresh(); } });
        col.append(b, x);
        row.appendChild(col);
      }
      list.appendChild(row);
    }
    body.appendChild(list);
    this.renderSky(body);
  }
  // 하늘 배달 (0.18): 구름 농사선으로 하늘의 배달 섬까지 날아가 건넨다
  renderSky(body) {
    const g = this.g, bd = g.board, sky = bd.sky || [];
    if (!sky.length) return;
    const hasShip = g.inv.count('skyfarmer') > 0;
    body.insertAdjacentHTML('beforeend', `<h3 class="part-h" style="margin-top:12px">☁ 하늘 배달</h3><div class="dim">하늘에 떠 있는 <b>작은 배달 섬</b>(이름표와 빛기둥이 보여요)까지 <b>구름 농사선</b>을 타고 날아가 섬 위 노란 착륙 자리에 내려앉으면, 가방의 물건을 건네고 보상을 받아요. 농사선을 타면 나침반이 가장 가까운 배달 섬을 가리켜요. 끝낸 자리에는 다음 날 아침 새 배달이 와요. 지금까지: <b>${bd.skyDone | 0}</b>번${hasShip ? '' : '<br><b>구름 농사선</b>(상점 → 사기 → 농기계)이 있어야 해요.'}</div>`);
    const list = document.createElement('div');
    list.className = 'list';
    list.style.marginTop = '6px';
    const p = g.player.body.pos;
    for (const o of sky) {
      const row = document.createElement('div');
      row.className = 'row order sky' + (o.done ? ' done' : '');
      row.appendChild(iconCanvas(o.item));
      const extra = Object.entries(o.extra || {}).map(([k, n]) => ` + ${ITEMS[k].name} ${n}`).join('');
      const d = Math.round(Math.hypot(o.pos[0] - p[0], o.pos[2] - p[2])), h = Math.round(o.pos[1] - p[1]);
      const status = o.done ? '배달했어요! · 내일 아침 새 배달' : `가진 것 ${g.inv.count(o.item)}/${o.n} · ${d}m 떨어짐 · ${h > 0 ? `${h}칸 위` : '거의 같은 높이'}`;
      row.insertAdjacentHTML('beforeend', `<span class="grow"><span class="dim">${esc(o.who)} · 하늘 배달</span><br><b>${esc(skyText(o))}</b><br><span class="dim">${status}</span></span><span class="money"><span class="coin"></span>${o.reward}${extra}</span>`);
      list.appendChild(row);
    }
    body.appendChild(list);
  }
  renderOrderPick(body, o) {
    const g = this.g, s = this.sheet, an = g.animals;
    const cand = an.list.filter((a) => fits(o, a)).sort((a, b) => an.price(a) - an.price(b));
    body.innerHTML = `<div class="toolbar"><button class="px-btn small" id="o-back">← 주문으로</button><span><b>${esc(orderText(o))}</b> · 보상 <span class="coin"></span>${o.reward}</span></div>
      <div class="dim" style="margin:6px 0">보낼 동물을 고르세요. 보낸 동물은 돌아오지 않아요. (싼 동물부터)</div>`;
    const list = document.createElement('div');
    list.className = 'list two';
    for (const a of cand) {
      const row = document.createElement('div');
      row.className = 'row';
      row.innerHTML = `<span class="grow">${animalLine(a)}</span>`;
      const b = document.createElement('button');
      b.className = 'px-btn small primary'; b.textContent = '보내기';
      b.addEventListener('click', () => {
        if ((a.named || a.ph.mutant) && !confirm(`${a.named ? '이름표를 단' : '희귀한'} ${j(a.name, '을/를')} 정말 보낼까요?`)) return;
        b.disabled = true;
        Promise.resolve(g.deliverAnimal(o, a)).then((ok) => { if (ok) s.pickOrder = null; if (this.sheet === s) this.render(); });
      });
      row.appendChild(b);
      list.appendChild(row);
    }
    body.appendChild(list);
    body.querySelector('#o-back').addEventListener('click', () => { s.pickOrder = null; this.render(); });
  }

  // ───── 게시판: 품평회 (동네 · 지역 · 전국) ─────
  // 0.21 기념일 대회: 아무 종이나 한 마리, 참가비 없음, 사흘 동안
  renderEventContest(body) {
    const g = this.g, c = g.board.evContest;
    const left = c.until - g.boardDay();
    body.insertAdjacentHTML('beforeend', `<div class="contest-head"><b>${THEMES[c.theme]} 동물 뽑기</b> · 어떤 동물이든 한 마리<br>
      <span class="dim">참가비 없음 · 상금 1등 ${EVENT_PRIZE[0][0].toLocaleString()}코인 + 네잎클로버 ${EVENT_PRIZE[0][1]} + 🏅 메달 ${MEDAL.event[0]} + 🏆 기념 트로피 · 2등 ${EVENT_PRIZE[1][0].toLocaleString()} · 3등 ${EVENT_PRIZE[2][0]} · ${left > 0 ? `${left + 1}일 남음` : '오늘까지'} · 한 번만 나갈 수 있어요</span></div>`);
    body.insertAdjacentHTML('beforeend', '<div class="list">' + '<div class="dim">다른 목장의 출전 동물</div>' + c.rivals.map((r, i) => `<div class="row"><span class="grow">${i + 1}. ${esc(r.name)}</span><b>${r.score}점</b></div>`).join('') + '</div>');
    if (c.entered) {
      const e = c.entered;
      body.insertAdjacentHTML('beforeend', `<div class="result p${e.place}">${e.place <= 3 ? ['🥇 1등', '🥈 2등', '🥉 3등'][e.place - 1] : `${e.place}등`} · ${esc(e.name)} (${esc(e.label)}) ${e.score}점</div>`);
      return;
    }
    const cand = g.animals.list.filter((a) => a.tamed && a.age >= 1).sort((a, b) => contestScore(c.theme, b) - contestScore(c.theme, a));
    const list = document.createElement('div');
    list.className = 'list two';
    list.style.marginTop = '8px';
    list.innerHTML = cand.length ? '<div class="dim wide">내보낼 동물을 고르세요 (동물은 그대로 내 목장에 남아요)</div>' : '<div class="dim wide">다 자란 길들인 동물이 없어요.</div>';
    for (const a of cand.slice(0, 30)) {
      const sc = contestScore(c.theme, a), place = 1 + c.rivals.filter((r) => r.score > sc).length;
      const row = document.createElement('div');
      row.className = 'row';
      row.innerHTML = `<span class="grow">${animalLine(a)}</span><span class="money">${sc}점<br><span class="dim">예상 ${place}등</span></span>`;
      const b = document.createElement('button');
      b.className = 'px-btn small primary'; b.textContent = '출전';
      b.addEventListener('click', async () => {
        if (!confirm(`${j(a.name, '을/를')} ${c.name} 기념 대회에 내보낼까요? (${sc}점, 예상 ${place}등)\n한 번만 나갈 수 있어요.`)) return;
        b.disabled = true;
        const res = await g.enterEvent(a);
        if (res) this.toast(`${c.icon} ${c.name} 기념 대회: ${res.place <= 3 ? ['🥇 1등!', '🥈 2등!', '🥉 3등!'][res.place - 1] : res.place + '등'} ${res.score}점 · 상금 ${res.reward.coins.toLocaleString()}코인${res.reward.items.clover4 ? ` + 네잎클로버 ${res.reward.items.clover4}` : ''}${res.reward.items.medal ? ` + 🏅 메달 ${res.reward.items.medal}` : ''}${Object.keys(res.reward.items).filter((k) => k === 'event_trophy' || k.startsWith('trophy_')).map((k) => ` + 🏆 ${ITEMS[k].name} (가방에 넣었어요)`).join('')}`, res.place === 1 ? 'gold' : 'good', 6);
        if (this.sheet) this.refresh();
      });
      row.appendChild(b);
      list.appendChild(row);
    }
    body.appendChild(list);
  }
  // 0.22: 지난 기념 대회 기록. 1등은 기념 트로피를 받았다
  renderEventLog(body) {
    const log = this.g.board.evWins || [];
    const wins = log.filter((w) => w.place === 1).length;
    body.insertAdjacentHTML('beforeend', `<div class="dim">기념일 대회에 나간 기록이에요. 1등을 하면 <b>🏆 기념 트로피</b> 장식을 받아요. 우승 <b>${wins}번</b> · 출전 ${log.length}번</div>`);
    const list = document.createElement('div');
    list.className = 'list';
    for (const w of log) {
      const yr = (/-(\d+)$/.exec(w.key) || [])[1];
      const medal = ['🏆', '🥈', '🥉'][w.place - 1] || `${w.place}등`;
      list.insertAdjacentHTML('beforeend', `<div class="row${w.place === 1 ? ' ev-win' : ''}"><span class="grow">${medal} <b>${esc(w.icon || '')} ${esc(w.name)}</b>${yr ? ` <span class="dim">${yr}년</span>` : ''}<br><span class="dim">${esc(w.animal)} (${esc(w.label)}) · ${THEMES[w.theme] || ''} ${w.score}점</span></span><b>${w.place}등</b></div>`);
    }
    body.appendChild(list);
  }
  renderContest(body) {
    const g = this.g, bd = g.board, an = g.animals, s = this.sheet;
    if (s.tier === undefined) s.tier = 0;
    const bar = document.createElement('div');
    bar.className = 'toolbar';
    bar.style.marginBottom = '8px';
    CONTEST_TIERS.forEach((t, i) => {
      const b = document.createElement('button');
      const lock = !bd.unlocked(i);
      b.className = 'px-btn small' + (s.tier === i ? ' primary' : '');
      b.textContent = `${t.name}${lock ? ' 🔒' : ''}`;
      b.addEventListener('click', () => { s.tier = i; this.render(); });
      bar.appendChild(b);
    });
    body.appendChild(bar);
    const tier = s.tier, T = CONTEST_TIERS[tier], c = bd.contests[tier];
    if (!bd.unlocked(tier)) {
      body.insertAdjacentHTML('beforeend', `<div class="contest-head"><b>${T.name} 품평회</b><br><span class="dim">${CONTEST_TIERS[tier - 1].name} 품평회에서 <b>1등</b>을 하면 열려요. 참가비 ${T.fee.toLocaleString()}코인 · 1등 상금 ${T.prize[0][0].toLocaleString()}코인 + 네잎클로버 ${T.prize[0][1]}개 + 🏅 메달 ${MEDAL.contest[tier][0]}개</span></div>`);
      return;
    }
    if (!c) { body.insertAdjacentHTML('beforeend', '<div class="dim">품평회 준비 중이에요.</div>'); return; }
    const sp = SPECIES[c.species];
    const day = Math.floor(g.time / TIME.DAY - 0.25);
    const left = (c.period + 1) * BOARD.CONTEST_DAYS - day;
    const tr = bd.cups[tier];
    const md = MEDAL.contest[tier] || [];
    const prize = (T.prize ? `상금 1등 ${T.prize[0][0].toLocaleString()} · 2등 ${T.prize[1][0].toLocaleString()} · 3등 ${T.prize[2][0].toLocaleString()}코인` : '') + (md[0] ? `${T.prize ? ' · ' : ''}🏅 메달 ${md.filter(Boolean).join('·')}` : '');
    body.insertAdjacentHTML('beforeend', `<div class="contest-head"><b>${T.name} · ${THEMES[c.theme]} ${esc(sp.name)} 품평회</b><br>
      <span class="dim">${c.theme === 'beauty' ? '희귀한 색과 무늬, 별이 많을수록 점수가 높아요.' : `${j(TRAITS[c.theme], '이/가')} 높을수록 점수가 높아요 (100점 만점).`} · ${left > 1 ? `${left}일 뒤` : '내일 아침'} 새 품평회 · 한 번만 나갈 수 있어요</span><br>
      <span class="dim">${T.fee ? `참가비 <span class="coin"></span>${T.fee.toLocaleString()} · ${prize}` : `참가비 없음${prize ? ' · ' + prize : ''}`} · 받은 트로피: 🥇${tr[0]} 🥈${tr[1]} 🥉${tr[2]}</span></div>`);
    const rv = document.createElement('div');
    rv.className = 'list';
    rv.innerHTML = '<div class="dim">다른 목장의 출전 동물</div>' + c.rivals.map((r, i) => `<div class="row"><span class="grow">${i + 1}. ${esc(r.name)}의 ${esc(sp.name)}</span><b>${r.score}점</b></div>`).join('');
    body.appendChild(rv);
    if (c.entered) {
      const e = c.entered;
      body.insertAdjacentHTML('beforeend', `<div class="result p${e.place}">${e.place <= 3 ? ['🥇 1등', '🥈 2등', '🥉 3등'][e.place - 1] : `${e.place}등`} · ${esc(e.name)} (${esc(e.label)}) ${e.score}점<br><span class="dim">다음 품평회를 기다려 주세요.</span></div>`);
      return;
    }
    const cand = an.list.filter((a) => a.tamed && a.age >= 1 && a.species === c.species).sort((a, b) => contestScore(c.theme, b) - contestScore(c.theme, a));
    const list = document.createElement('div');
    list.className = 'list two';
    list.style.marginTop = '8px';
    list.innerHTML = cand.length ? `<div class="dim wide">내보낼 동물을 고르세요 (동물은 그대로 내 목장에 남아요)${T.fee && g.coins < T.fee ? ` · <b>참가비 ${T.fee}코인이 모자라요</b>` : ''}</div>` : `<div class="dim wide">다 자란 ${esc(j(sp.name, '이/가'))} 없어요. ${esc(j(sp.name, '을/를'))} 길들이거나 키워 보세요.</div>`;
    for (const a of cand.slice(0, 40)) {
      const sc = contestScore(c.theme, a);
      const place = 1 + c.rivals.filter((r) => r.score > sc).length;
      const row = document.createElement('div');
      row.className = 'row';
      row.innerHTML = `<span class="grow">${animalLine(a)}</span><span class="money">${sc}점<br><span class="dim">예상 ${place}등</span></span>`;
      const b = document.createElement('button');
      b.className = 'px-btn small primary'; b.textContent = '출전';
      b.disabled = g.coins < T.fee;
      b.addEventListener('click', async () => {
        if (!confirm(`${j(a.name, '을/를')} ${T.name} 품평회에 내보낼까요? (${sc}점, 예상 ${place}등)${T.fee ? `\n참가비 ${T.fee}코인을 내요.` : ''}\n이번 품평회에는 한 번만 나갈 수 있어요.`)) return;
        b.disabled = true;
        const res = await g.enterContest(a, tier);
        if (res) {
          const items = Object.entries(res.reward.items).map(([k, n]) => ` + ${ITEMS[k].name} ${n}`).join('');
          this.toast(`${T.name} 품평회 결과: ${res.place <= 3 ? ['🥇 1등!', '🥈 2등!', '🥉 3등!'][res.place - 1] : res.place + '등'} ${res.score}점 · 상금 ${res.reward.coins}코인${items}`, res.place === 1 ? 'gold' : 'good', 5);
        }
        if (this.sheet) this.refresh();
      });
      row.appendChild(b);
      list.appendChild(row);
    }
    body.appendChild(list);
  }

  // ───── 게시판: 꾸미기 대회 (가끔 열리는 이벤트) ─────
  renderFashion(body) {
    const g = this.g, bd = g.board, day = g.boardDay(), f = bd.fashion;
    const open = f && fashionRound(day) === f.round;
    const prizes = THEME_IDS.map((t) => { const id = FASHION_THEMES[t].prize, n = (bd.fashionWins || {})[t] || 0; return `<span class="fz${n ? ' got' : ''}" title="${esc(FASHION_THEMES[t].name)}">${esc(ITEMS[id].name)}${n ? ' ✓' : ''}</span>`; }).join('');
    const [fw, ft] = AWARD.fashion_all.prog({ fashionWins: bd.fashionWins }), fdone = g.stats.awards && g.stats.awards.fashion_all;
    const coll = `<div class="dim" style="margin-top:8px">우승 상품 모음 (돈으로 살 수 없어요): ${prizes}<br>🏆 모든 주제에서 1등을 하면 <b>별빛 무대</b> 장식: ${fdone ? '<b>받았어요 ✓</b>' : `<b>${fw}/${ft}</b>`}</div>`;
    if (!open) {
      const d = daysToFashion(day);
      body.insertAdjacentHTML('beforeend', `<div class="contest-head"><b>👗 꾸미기 대회</b><br><span class="dim">지금은 열리지 않았어요. 다음 대회는 <b>${d === 1 ? '내일 아침' : `${d}일 뒤`}</b> 열려요 (${FASHION.EVERY}일마다 ${FASHION.DAYS}일 동안). 주제에 어울리는 옷을 미리 모아 두세요!</span></div>`);
      if (f && f.entered) body.insertAdjacentHTML('beforeend', `<div class="dim">지난 대회 「${esc(FASHION_THEMES[f.theme].name)}」: ${esc(f.entered.name)} ${f.entered.place}등 (${f.entered.score}점)</div>`);
      body.insertAdjacentHTML('beforeend', coll);
      return;
    }
    const T = FASHION_THEMES[f.theme], hint = themeHint(f.theme), left = f.until - day;
    const pr = FASHION.PRIZE;
    body.insertAdjacentHTML('beforeend', `<div class="contest-head"><b>👗 꾸미기 대회 · 주제 「${esc(T.name)}」</b> <span class="dim">${esc(T.desc)}</span><br>
      <span class="dim">잘 어울리는 옷: <b>${hint.items.map(esc).join(' · ')}</b> (★ 아주 잘 어울림) · 어울리는 색: <b>${hint.colors.join(' · ')}</b></span><br>
      <span class="dim">주제에 맞는 옷을 여러 자리(머리·목·등·발)에 입히고, 어울리는 색으로 물들일수록 점수가 높아요. 안 어울리는 옷은 점수가 깎여요. 참가비 없음 · 한 번만 · ${left > 1 ? `${left}일 뒤` : '내일 아침'} 끝나요</span><br>
      <span class="dim">상품: 🥇 <b class="gm-uniq">${esc(ITEMS[T.prize].name)}</b>(돈으로 살 수 없음) + ${pr[0][0]}코인 · 🥈 ${pr[1][0]}코인 + 네잎클로버 · 🥉 ${pr[2][0]}코인</span></div>`);
    const rv = document.createElement('div');
    rv.className = 'list';
    rv.innerHTML = '<div class="dim">다른 목장의 출전 동물</div>' + f.rivals.map((r, i) => `<div class="row"><span class="grow">${i + 1}. ${esc(r.name)}</span><b>${r.score}점</b></div>`).join('');
    body.appendChild(rv);
    if (f.entered) {
      const e = f.entered;
      body.insertAdjacentHTML('beforeend', `<div class="result p${e.place}">${e.place <= 3 ? ['🥇 1등', '🥈 2등', '🥉 3등'][e.place - 1] : `${e.place}등`} · ${esc(e.name)} (${esc(e.label)}) ${e.score}점<br><span class="dim">다음 꾸미기 대회를 기다려 주세요.</span></div>`);
      body.insertAdjacentHTML('beforeend', coll);
      return;
    }
    const cand = g.animals.list.filter((a) => a.tamed && a.age >= 1).map((a) => ({ a, sc: fashionScore(f.theme, a) })).sort((x, y) => y.sc.score - x.sc.score);
    const list = document.createElement('div');
    list.className = 'list two';
    list.style.marginTop = '8px';
    list.innerHTML = cand.length ? '<div class="dim wide">내보낼 동물을 고르세요 (옷은 그대로 입고 있어요). 옷 입히기·색 바꾸기는 도감 → 내 동물 → 꾸미기.</div>' : '<div class="dim wide">다 자란 길들인 동물이 없어요.</div>';
    for (const { a, sc } of cand.slice(0, 30)) {
      const place = 1 + f.rivals.filter((r) => r.score > sc.score).length;
      const worn = a.wear ? Object.keys(WEAR_SLOTS).filter((k) => a.wear[k]).map((k) => ITEMS[a.wear[k]].name).join(' · ') : '아무것도 안 입음';
      const row = document.createElement('div');
      row.className = 'row';
      row.innerHTML = `<span class="grow">${animalLine(a)}<br><span class="dim">${esc(worn)}<br>옷 ${Math.round(sc.item)} · 색 ${sc.color} · 차림 ${sc.full} · 동물 ${sc.look}${sc.fx ? ` · 효과 ${sc.fx}` : ''}${sc.off ? ` · 안 어울림 −${sc.off}` : ''}</span></span><span class="money">${sc.score}점<br><span class="dim">예상 ${place}등</span></span>`;
      const b = document.createElement('button');
      b.className = 'px-btn small primary'; b.textContent = '출전'; b.dataset.fashion = a.id;
      b.addEventListener('click', async () => {
        if (!confirm(`${j(a.name, '을/를')} 꾸미기 대회 「${T.name}」에 내보낼까요? (${sc.score}점, 예상 ${place}등)\n이번 대회에는 한 번만 나갈 수 있어요.`)) return;
        b.disabled = true;
        const res = await g.enterFashion(a);
        if (res) {
          const items = Object.entries(res.reward.items).map(([k, n]) => ` + ${ITEMS[k].name}${n > 1 ? ' ' + n : ''}`).join('');
          this.toast(`꾸미기 대회 결과: ${res.place <= 3 ? ['🥇 1등!', '🥈 2등!', '🥉 3등!'][res.place - 1] : res.place + '등'} ${res.score}점 · ${res.reward.coins}코인${items}`, res.place === 1 ? 'gold' : 'good', 6);
        }
        if (this.sheet) this.refresh();
      });
      row.appendChild(b);
      list.appendChild(row);
    }
    body.appendChild(list);
    body.insertAdjacentHTML('beforeend', coll);
  }

  // ───── 게시판: 구름마을 발전 ─────
  renderVillage(body) {
    const g = this.g, v = g.village;
    body.insertAdjacentHTML('beforeend', `<div class="dim">코인을 기부해 마을 건물을 지어요. 조금씩 나눠 기부해도 돼요. 다 지으면 상점 옆에 생기고, 캐서 원하는 곳으로 옮길 수 있어요. 경매장을 탭하면 <b>경매장 섬</b>으로 순간이동해요. 가진 돈: <span class="coin"></span>${g.coins}</div>`);
    const list = document.createElement('div');
    list.className = 'list';
    list.style.marginTop = '6px';
    for (const b of VILLAGE) {
      const have = v.give[b.id] || 0, built = !!v.built[b.id];
      const row = document.createElement('div');
      row.className = 'row';
      row.innerHTML = `<span class="grow"><b>${esc(b.name)}</b>${built ? ' <span class="rare r2">완성</span>' : ''}<br><span class="dim">${esc(b.desc)}</span><br>
        <span class="pbar"><i style="width:${Math.min(100, (have / b.cost) * 100)}%"></i></span> <span class="dim">${(built ? b.cost : have).toLocaleString()}/${b.cost.toLocaleString()}</span></span>`;
      const col = document.createElement('div');
      col.className = 'btn-col';
      if (built) {
        const o = document.createElement('button');
        o.className = 'px-btn small primary'; o.textContent = '열기';
        o.addEventListener('click', () => { this.close(); g.openBuilding(b.id); });
        col.appendChild(o);
      } else {
        const left = b.cost - have;
        for (const [label, n] of [['+1천', 1000], ['+1만', 10000], ['+10만', 100000], ['+100만', 1000000], [`남은 ${left.toLocaleString()}`, left]]) {
          if (n >= left && n !== left) continue;
          const d = document.createElement('button');
          d.className = 'px-btn small' + (n === left ? ' primary' : '');
          d.innerHTML = `${label}`;
          d.disabled = g.coins < Math.min(n, left) || g.coins <= 0;
          d.addEventListener('click', async () => { d.disabled = true; await g.donate(b.id, n); this.refresh(); });
          col.appendChild(d);
        }
      }
      row.appendChild(col);
      list.appendChild(row);
    }
    body.appendChild(list);
  }

  // ───── 0.26 해외 무역상 (상점 → 무역상) ─────
  renderTrader(body) {
    const g = this.g, t = g.trader, day = g.boardDay();
    if (!t || !t.here(day)) { body.innerHTML = `<div class="dim">🚢 무역상의 배는 지금 바다 위에 있어요. ${traderNext(day)}일 뒤 아침에 와요.</div>`; return; }
    const left = traderLeft(day);
    body.insertAdjacentHTML('beforeend', `<div class="dim">🚢 <b>${TRADER.NAME}</b>가 바다 건너에서 이 섬에 없는 동물을 데려왔어요. ${left > 1 ? `${left}일 더` : '<b>오늘까지</b>'} 머물러요. 종마다 한 쌍씩이라 짝지어 새끼를 볼 수 있어요. 숨은 유전자를 가진 동물도 섞여 있어요.${g.village.built.lighthouse ? ' 🗼 등대 덕분에 <b>귀한 색</b> 동물도 한 마리 더 왔어요.' : ''} 가진 돈: <span class="coin"></span>${g.coins.toLocaleString()}</div>`);
    const list = document.createElement('div');
    list.className = 'list two';
    list.style.marginTop = '6px';
    for (const st of t.stock) {
      const a = { ...st, age: 1, ph: phenotype(st.species, st.genes) };
      const row = document.createElement('div');
      row.className = 'row' + (st.sold ? ' done' : '');
      const P = PRODUCE[st.species];
      row.innerHTML = `<span class="grow">${st.rare ? '<span class="rare r3">🗼 귀한 색</span> ' : ''}<b>${SPECIES[st.species].name}</b> · ${animalLine(a)}<br><span class="dim">${P ? `${ITEMS[P.item].name}을(를) 얻어요 · ` : ''}${st.sold ? '팔렸어요' : ''}</span></span>`;
      const b = document.createElement('button');
      b.className = 'px-btn small primary';
      b.innerHTML = st.sold ? '팔림' : `<span class="coin"></span>${st.price.toLocaleString()}`;
      b.disabled = st.sold || g.coins < st.price;
      b.addEventListener('click', async () => { b.disabled = true; const r = await g.buyExotic(st.id); if (r && !r.ok) this.toast(r.msg); this.refresh(); });
      row.appendChild(b);
      list.appendChild(row);
    }
    body.appendChild(list);
  }
  // ───── 0.26 마을 가게 ─────
  renderFlorist(body) { this.renderBuy(body, SHOP_FLORIST, '목장을 꽃으로 꾸미는 장식이에요. 길게 눌러 캐면 다시 가방으로 돌아와요.'); }
  renderTailor(body) {
    const S = SEASONS[this.g.season()];
    const list = SHOP_TAILOR.filter((e) => !ITEMS[e.id].season || ITEMS[e.id].season === this.g.season());
    this.renderBuy(body, list, `옷 가게에서만 파는 동물 옷이에요. 계절마다 <b>신상</b>이 하나씩 들어와요 (지금은 ${S.icon} ${S.n} 신상). 들고 길들인 동물을 탭하면 입혀요.`);
  }
  // 카페: 마을 사람들의 소문 (귀한 동물이 어디 있는지). 하루에 한 번 바뀐다
  cafeRumors() {
    const g = this.g, day = g.boardDay(), out = [];
    const dir = (p) => { const dx = p[0] - g.spawn[0], dz = p[2] - g.spawn[2]; const ns = dz < -12 ? '북' : dz > 12 ? '남' : '', ew = dx > 12 ? '동' : dx < -12 ? '서' : ''; return ns + ew ? `${ns}${ew}쪽` : '집 가까이'; };
    const wild = g.animals.list.filter((a) => !a.tamed && a.age >= 1);
    const rareWild = wild.map((a) => ({ a, ph: phenotype(a.species, a.genes), hid: carriers(a.species, a.genes) })).filter((x) => x.ph.crare >= 1 || x.hid.length);
    const seed = (n) => (((day + 7) * 9301 + n * 49297) % 233280) / 233280;
    rareWild.sort((x, y) => seed(x.a.id) - seed(y.a.id));
    for (const x of rareWild.slice(0, 3)) {
      const sp = SPECIES[x.a.species].name;
      if (x.ph.crare >= 1) out.push(`🐾 ${dir(x.a.body.pos)} 들판에 ${x.ph.label} 야생 ${sp}가 돌아다닌대요. 먹이를 주면 길들일 수 있을지도!`);
      else out.push(`🤫 ${dir(x.a.body.pos)}에 사는 평범해 보이는 야생 ${sp}가… 사실 귀한 유전자를 숨기고 있다는 소문이 있어요.`);
    }
    const au = g.auction;
    const myst = au.open ? au.open().filter((l) => l.mystery && l.src !== 'mine') : [];
    if (myst.length) out.push(`🎩 오늘 경매에 나온 ${myst.map((l) => esc(l.name)).slice(0, 2).join('·')}… 겉보기와 다르게 숨은 유전자가 있을지도 모른대요.`);
    const coll = au.open ? au.open().filter((l) => l.collector) : [];
    if (coll.length) out.push('👑 지금 경매장에 <b>최고급 수집가 경매</b>가 열렸대요! 다른 데서는 절대 못 구하는 동물이래요.');
    else {
      const k = AUCTION.SPECIAL_DAYS, d = (k - 1 - (day % k) + k) % k;
      out.push(`👑 ${d ? `${d}일 뒤` : '오늘'} 특별 경매 날에 <b>최고급 수집가</b>들이 하트무늬나 전설의 돌연변이를 가진 동물을 내놓는대요.`);
    }
    const tn = traderNext(day);
    out.push(tn ? `🚢 ${tn}일 뒤 아침에 해외 무역상 마르코의 배가 들어온대요.` : '🚢 지금 항구에 해외 무역상이 와 있어요! 상점 → 무역상에서 볼 수 있어요.');
    if (!g.village.built.lighthouse) out.push('🗼 등대가 있으면 무역상 배가 귀한 색 동물을 더 싣고 온대요.');
    out.push('☕ 하트무늬는 아주 드문 유전자라, 하트무늬끼리 짝지어야 새끼에게 드러난대요.', '☕ 혈통을 등록한 집안 동물은 경매에서 수집가들이 더 쳐준대요.');
    return out;
  }
  renderCafe(body) {
    const lines = this.cafeRumors();
    body.insertAdjacentHTML('beforeend', `<div class="dim">카페에 모인 마을 사람들이 소문을 들려줘요. 소문은 매일 아침 바뀌어요.</div><div class="list" style="margin-top:6px">${lines.map((l) => `<div class="row"><span class="grow">${l}</span></div>`).join('')}</div>`);
  }
  renderLighthouse(body) {
    const g = this.g, day = g.boardDay(), tn = traderNext(day);
    body.innerHTML = `<div class="dim">🗼 밤이면 등대 불빛이 바다를 비춰요. 덕분에 해외 무역상 배가 길을 잘 찾아 <b>귀한 색</b> 동물을 한 마리 더 데려와요 (값은 1.5배).</div>
      <div class="row" style="margin-top:8px"><span class="grow"><b>🚢 ${TRADER.NAME}</b><br><span class="dim">${tn ? `${tn}일 뒤 아침에 와요.` : `지금 와 있어요! (${traderLeft(day)}일 머물러요)`} 이레마다 이틀 머물러요.</span></span></div>`;
  }
  renderPlaza(body) {
    const g = this.g, on = g.festive();
    const d = g.date().w, wk = d === 0 || d === 6;
    body.innerHTML = `<div class="dim">🎪 마을 사람들이 모이는 광장이에요. <b>기념일과 주말(토·일요일) 밤</b>에는 광장 위로 불꽃놀이가 열려요.</div>
      <div class="row" style="margin-top:8px"><span class="grow"><b>${on ? '🎆 오늘 밤 불꽃놀이가 열려요!' : '오늘은 조용한 날이에요.'}</b><br><span class="dim">${on ? (wk ? '주말이에요.' : '기념일이에요.') : `다음 주말까지 ${6 - d}일.`}</span></span></div>`;
  }

  // ───── 0.26 동물 전시장 ─────
  renderExpo(body) {
    const g = this.g, s = this.sheet, ex = g.village.expo;
    if (!ex) { body.innerHTML = '<div class="dim">전시장을 준비하는 중이에요.</div>'; return; }
    const sc = expoScore(ex), rk = expoRank(sc.total), R = EXPO.RANKS[rk], N = EXPO.RANKS[rk + 1];
    body.insertAdjacentHTML('beforeend', `<div class="row"><span class="grow"><b>🏛 ${R.title}</b> · 전시 점수 <b>${sc.total}</b>${N ? ` <span class="dim">(다음 '${N.title}'까지 ${N.pts - sc.total}점)</span>` : ''}<br>
      <span class="pbar"><i style="width:${N ? Math.min(100, ((sc.total - R.pts) / (N.pts - R.pts)) * 100) : 100}%"></i></span><br>
      <span class="dim">동물 ${sc.rare}점 · 여러 종류 ${sc.variety}점 (${sc.species}종 · 겉모습 ${sc.looks}가지) · 꾸밈 ${sc.deco}점</span></span></div>
      <div class="dim">전시한 동물은 목장을 떠나 이곳에서 지내요 (목장 자리를 차지하지 않아요). 귀한 색·무늬·능력·바다 건너 온 동물·혈통·옷·효과가 점수를 올리고, 종류가 다양할수록 좋아요. 구경 온 마을 사람이 동물을 보고 감탄해요.</div>`);
    if (s.expoPick != null) { this.renderExpoPick(body, s.expoPick); return; }
    const list = document.createElement('div');
    list.className = 'list two';
    list.style.marginTop = '6px';
    ex.pens.forEach((p, i) => {
      const row = document.createElement('div');
      row.className = 'row';
      const deco = Object.keys(EXPO.DECO).filter((k) => p.deco[k]).map((k) => EXPO.DECO[k].icon).join('');
      if (p.a) {
        const a = { ...p.a, ph: phenotype(p.a.species, p.a.genes) };
        row.innerHTML = `<span class="grow"><span class="dim">${i + 1}번 울타리 ${deco}</span><br>${animalLine(a)}<br><span class="dim">이 동물 ${animalPts(p.a)}점</span></span>`;
        const b = document.createElement('button');
        b.className = 'px-btn small'; b.textContent = '데려오기';
        b.addEventListener('click', async () => { b.disabled = true; const r = await g.expoTake(i); if (r && !r.ok) this.toast(r.msg); this.refresh(); });
        row.appendChild(b);
      } else {
        row.innerHTML = `<span class="grow"><span class="dim">${i + 1}번 울타리 ${deco}</span><br><b>비어 있어요</b></span>`;
        const b = document.createElement('button');
        b.className = 'px-btn small primary'; b.textContent = '전시하기';
        b.addEventListener('click', () => { s.expoPick = i; this.render(); });
        row.appendChild(b);
      }
      list.appendChild(row);
    });
    if (ex.pens.length < EXPO.MAX) {
      const price = penPrice(ex.pens.length);
      const row = document.createElement('div');
      row.className = 'row';
      row.innerHTML = `<span class="grow"><b>울타리 늘리기</b> (${ex.pens.length}/${EXPO.MAX})<br><span class="dim">전시장 섬에 울타리를 하나 더 세워요.</span></span>`;
      const b = document.createElement('button');
      b.className = 'px-btn small primary'; b.innerHTML = `<span class="coin"></span>${price.toLocaleString()}`;
      b.disabled = g.coins < price;
      b.addEventListener('click', async () => { b.disabled = true; const r = await g.expoBuyPen(); if (r && !r.ok) this.toast(r.msg); this.refresh(); });
      row.appendChild(b);
      list.appendChild(row);
    }
    body.appendChild(list);
    body.insertAdjacentHTML('beforeend', `<div class="dim" style="margin-top:8px">등급: ${EXPO.RANKS.map((k, i) => `${i <= (ex.best | 0) ? '✅' : '▫️'} ${k.title} ${k.pts}점${k.reward ? ` (${Object.entries(k.reward).map(([id, n]) => ITEMS[id].name + (n > 1 ? ` ${n}개` : '')).join(', ')})` : ''}`).join(' · ')}</div>`);
  }
  renderExpoPick(body, i) {
    const g = this.g, s = this.sheet;
    const mine = g.animals.list.filter((a) => a.tamed && a.age >= 1).sort((a, b) => animalPts(b) - animalPts(a));
    const top = document.createElement('div');
    top.className = 'toolbar';
    top.style.marginTop = '6px';
    top.innerHTML = `<b>${i + 1}번 울타리에 전시할 동물</b><button class="px-btn small push" id="ep-back">돌아가기</button>`;
    body.appendChild(top);
    top.querySelector('#ep-back').addEventListener('click', () => { s.expoPick = null; this.render(); });
    const list = document.createElement('div');
    list.className = 'list two';
    if (!mine.length) list.innerHTML = '<div class="dim">전시할 다 자란 동물이 없어요.</div>';
    for (const a of mine) {
      const row = document.createElement('div');
      row.className = 'row';
      row.innerHTML = `<span class="grow">${animalLine(a)}<br><span class="dim">전시 점수 ${animalPts(a)}점</span></span>`;
      const b = document.createElement('button');
      b.className = 'px-btn small primary'; b.textContent = '전시';
      b.addEventListener('click', async () => { b.disabled = true; const r = await g.expoPut(i, a); if (r && !r.ok) this.toast(r.msg); else s.expoPick = null; this.refresh(); });
      row.appendChild(b);
      list.appendChild(row);
    }
    body.appendChild(list);
  }
  renderExpoDeco(body) {
    const g = this.g, ex = g.village.expo;
    if (!ex) return;
    body.insertAdjacentHTML('beforeend', `<div class="dim">울타리마다 꾸밈을 달아요. 꾸밈 점수가 오르고, 전시장 섬에서 바로 보여요. 가진 돈: <span class="coin"></span>${g.coins.toLocaleString()}</div>`);
    const list = document.createElement('div');
    list.className = 'list';
    list.style.marginTop = '6px';
    ex.pens.forEach((p, i) => {
      const row = document.createElement('div');
      row.className = 'row';
      row.innerHTML = `<span class="grow"><b>${i + 1}번 울타리</b> <span class="dim">${p.a ? esc(p.a.name) : '비어 있음'}</span></span>`;
      const col = document.createElement('div');
      col.className = 'toolbar';
      for (const [k, d] of Object.entries(EXPO.DECO)) {
        const b = document.createElement('button');
        b.className = 'px-btn small' + (p.deco[k] ? ' primary' : '');
        b.innerHTML = p.deco[k] ? `${d.icon} ${d.name} ✓` : `${d.icon} ${d.name} <span class="coin"></span>${(d.price / 10000).toLocaleString()}만`;
        b.title = d.desc;
        b.disabled = !!p.deco[k] || g.coins < d.price;
        b.addEventListener('click', async () => { b.disabled = true; const r = await g.expoBuyDeco(i, k); if (r && !r.ok) this.toast(r.msg); this.refresh(); });
        col.appendChild(b);
      }
      row.appendChild(col);
      list.appendChild(row);
    });
    body.appendChild(list);
    body.insertAdjacentHTML('beforeend', `<div class="dim" style="margin-top:6px">${Object.values(EXPO.DECO).map((d) => `${d.icon} ${d.name} +${d.pts}점: ${d.desc}`).join('<br>')}</div>`);
  }

  // ───── 0.26 내 동물 → ✨ 특별: 특수 효과 · 명가 혈통 ─────
  specialPanel(a) {
    const g = this.g, s = this.sheet;
    const box = document.createElement('div');
    box.className = 'row wide dress-panel';
    const again = () => { s.keepScroll = true; this.refresh(); };
    const fx = Object.entries(ANIMAL_FX).map(([k, f]) => `<button class="px-btn small${a.fx === k ? ' primary' : ''}" data-fx="${k}" title="${esc(f.desc)}"${a.fx === k || g.coins < f.price ? ' disabled' : ''}>${f.icon} ${f.name} ${a.fx === k ? '✓' : `<span class="coin"></span>${(f.price / 10000).toLocaleString()}만`}</button>`).join('');
    box.innerHTML = `<div class="grow">
      <div><b>✨ 특수 효과</b> <span class="dim">한 마리에 하나. 보기만 예쁜 효과예요 (꾸미기 대회 점수가 조금 올라요). 다른 효과로 바꾸면 새로 사요.</span></div>
      <div class="toolbar">${fx}${a.fx ? '<button class="px-btn small" data-fx="">효과 없애기</button>' : ''}</div>
      <div class="dim">${Object.values(ANIMAL_FX).map((f) => `${f.icon} ${f.name}: ${f.desc}`).join('<br>')}</div>
      <div style="margin-top:8px"><b>📜 명가 혈통</b> <span class="dim">가문 이름을 지어 등록하면 이 동물의 새끼·손주에게 이름이 이어져요. 경매에서 수집가들이 혈통 동물을 ${Math.round((BLOODLINE.AUCTION_MUL - 1) * 100)}% 더 쳐줘요.</span></div>
      ${a.line ? `<div><b>${esc(a.line)}</b> 가문이에요.</div>` : a.age < 1 ? '<div class="dim">다 자라면 등록할 수 있어요.</div>' : `<div class="toolbar"><input class="px-select" style="width:150px" id="ln-in" maxlength="${BLOODLINE.MAX}" placeholder="가문 이름 (${BLOODLINE.MIN}~${BLOODLINE.MAX}글자)"><button class="px-btn small primary" id="ln-go"${g.coins < BLOODLINE.PRICE ? ' disabled' : ''}><span class="coin"></span>${(BLOODLINE.PRICE / 10000).toLocaleString()}만 등록</button></div>`}
    </div>`;
    box.querySelectorAll('[data-fx]').forEach((b) => b.addEventListener('click', async () => {
      const k = b.dataset.fx;
      if (k && a.fx && !confirm(`지금 효과(${ANIMAL_FX[a.fx].name})는 없어지고 새로 사요. 바꿀까요?`)) return;
      b.disabled = true; const r = await g.setAnimalFx(a, k); if (r && !r.ok) this.toast(r.msg); again();
    }));
    const go = box.querySelector('#ln-go');
    if (go) go.addEventListener('click', async () => {
      const name = box.querySelector('#ln-in').value.trim();
      if (!confirm(`'${name}' 가문으로 등록할까요? ${BLOODLINE.PRICE.toLocaleString()}코인이 들고, 이름은 바꿀 수 없어요.`)) return;
      go.disabled = true; const r = await g.registerLine(a, name); if (r && !r.ok) this.toast(r.msg); again();
    });
    return box;
  }

  // ───── 경매장 ─────
  // 경매 창을 보는 동안에도 경매는 흘러간다. 창을 통째로 다시 그리면 스크롤이 맨 위로 튀고,
  // 누르던 단추와 적던 숫자도 사라진다. 그래서 줄이 생기거나 없어지거나 순서가 바뀔 때만 통째로 그리고,
  // 값만 바뀐 줄은 그 자리에서 바꿔 끼운다.
  auctionShape() {
    const g = this.g, au = g.auction, s = this.sheet;
    let k = s.tab + '/' + au.day;
    if (s.tab === 'lots') k += '/' + this.shownLots().map((l) => l.id + l.state).join(',');
    else if (s.tab === 'listing') k += '/' + au.lots.filter((l) => l.src === 'mine').map((l) => l.id + l.state).join(',') + '/' + g.animals.list.length;
    else if (s.tab === 'request') k += '/' + au.requests.map((r) => r.id).join(',');
    return k;
  }
  lotKey(l) { return `${l.price}:${l.leader}:${l.pid}:${l.auto}:${l.autoPid}:${l.end}:${l.bids.length}:${this.g.coins}`; }
  // 내가 1등인가 (같이하기에서는 우리 목장의 다른 사람이 1등일 수도 있다)
  myLead(l) { return l.leader === 'me' && (!l.pid || l.pid === this.g.me.id); }
  pname(pid) { const P = this.g.playerById(pid); return P ? P.name : '우리 목장'; }
  // 경매 창이 열려 있는 동안 0.5초마다, 그리고 경매에 일이 생길 때마다
  auctionRefresh() {
    const s = this.sheet;
    if (!s || s.kind !== 'auction') return;
    const g = this.g, body = this.el.body, act = document.activeElement;
    const typing = act && act.tagName === 'INPUT' && body.contains(act);
    if (this.auctionShape() !== s.shape) {
      // 누르는 중이거나 숫자를 적는 중이면 끝난 다음에 그린다
      if (!this.pressing && !typing) { s.keepScroll = true; this.render(); }
      return;
    }
    if (this.pressing) return;
    for (const el of body.querySelectorAll('[data-lot]')) {
      const l = g.auction.lots.find((x) => x.id === +el.dataset.lot);
      if (!l || el.dataset.k === this.lotKey(l)) continue;
      el.replaceWith(s.tab === 'lots' ? this.lotItem(l) : this.lotRow(l));
      const f = body.querySelector(`[data-form="${l.id}"]`);
      if (f) { const m = minBid(l); f.querySelector('[data-m]').textContent = m; f.querySelector('input').min = m; }
    }
    const head = body.querySelector('[data-head]');
    if (head) { const h = this.lotsHead(); if (h !== s.head) { head.innerHTML = h; s.head = h; } }
  }
  auctionTick() {
    const s = this.sheet;
    if (!s || s.kind !== 'auction') return;
    const now = performance.now();
    if (now - (this.aucT || 0) < 500) return;
    this.aucT = now;
    this.auctionRefresh();
    for (const el of this.el.body.querySelectorAll('[data-end]')) el.textContent = leftText(+el.dataset.end - this.g.time);
  }
  lotRow(l) {
    const g = this.g;
    const a = { name: l.name, species: l.species, genes: l.genes, ph: phenotype(l.species, l.genes), age: 1 };
    const tags = [l.src === 'req' ? '의뢰한 동물' : '', l.collector ? '👑 최고급 수집가 경매' : l.special ? '특별 경매' : '', l.collector === 2 ? '숨은 유전자: 전설급 돌연변이 색 · 하트무늬' : ''];
    let line;
    if (!l.mystery) line = animalLine(a, tags);
    else {
      const sp = SPECIES[l.species];
      const t = Object.keys(TRAITS).map((k) => `${TRAITS[k].slice(0, 2)}${starHTML(a.genes[k])}`).join(' ');
      const col = sp.loci.color[expressed(l.species, 'color', l.genes.color)].n, pat = sp.loci.pattern[expressed(l.species, 'pattern', l.genes.pattern)].n || '민무늬';
      line = `<b>${esc(l.name)}</b> · ${lookHTML(a)}${rareTag(a.ph)} <span class="gl">(${['수수께끼', ...tags].filter(Boolean).join(' · ')})</span><br><span style="font-size:11px">${t}</span><br><span class="gene">색 ${esc(col)}/? · 무늬 ${esc(pat)}/? · <span class="hid">숨은 유전자: ???</span></span>`;
    }
    const row = document.createElement('div');
    const lead = this.myLead(l);
    row.className = 'row lot' + (lead ? ' lead' : '') + (l.special ? ' special' : '') + (l.state !== 'open' ? ' closed' : '');
    row.dataset.lot = l.id;
    row.dataset.k = this.lotKey(l);
    let st;
    if (l.state === 'open') {
      const who = lead ? '<b style="color:#8fe07a">내가 1등</b>' : l.leader === 'me' ? `<b style="color:#8fc8ff">${esc(this.pname(l.pid))} 1등</b>` : l.leader ? esc(l.leader) : '아직 아무도 안 불렀어요';
      const auto = l.auto && l.autoPid === g.me.id ? ` · 자동 ${l.auto}까지` : '';
      st = `현재 <span class="coin"></span><b>${l.price}</b> · ${who} · <span data-end="${l.end}">${leftText(l.end - g.time)}</span>${auto}`;
    } else if (l.state === 'won') st = `<b style="color:#8fe07a">낙찰받았어요!</b>${g.mode !== 'single' && l.pid ? ` ${esc(this.pname(l.pid))}` : ''} <span class="coin"></span>${l.price}`;
    else if (l.state === 'sold') st = `<b style="color:#8fe07a">팔렸어요!</b> ${esc(l.leader)} · <span class="coin"></span>${l.price}`;
    else if (l.state === 'lost') st = `${esc(l.leader)}에게 낙찰 · <span class="coin"></span>${l.price}`;
    else st = l.src === 'mine' ? '아무도 사지 않아 돌아왔어요' : '아무도 사지 않았어요';
    const hv = l.mystery ? 0 : hiddenValue(l.species, l.genes);
    if (hv && l.state === 'open') st += ` · <span style="color:#ffd23c">숨은 유전자 값 +${hv.toLocaleString()}</span>`;
    const last = l.bids.slice(-2).reverse().map(([w, p, , pid]) => `${w === 'me' ? (pid && pid !== g.me.id ? esc(this.pname(pid)) : '나') : esc(w)} ${p}`).join(' ← ');
    row.innerHTML = `<span class="grow">${line}<br><span class="dim">${st}${last && l.state === 'open' ? `<br>최근: ${last}` : ''}</span></span>`;
    return row;
  }
  shownLots() {
    return this.g.auction.lots.filter((l) => l.src !== 'mine').sort((a, b) => (a.state !== 'open') - (b.state !== 'open') || a.end - b.end);
  }
  lotsHead() {
    const g = this.g, au = g.auction;
    const special = au.lots.some((l) => l.special && l.state === 'open');
    const held = au.open().filter((l) => this.myLead(l)).reduce((t, l) => t + l.mine, 0);
    return `매일 아침 6시에 새 동물이 올라오고, 마감 때 가장 높은 값을 부른 사람이 가져가요. 다른 사람이 더 부르면 맡긴 돈은 돌려받아요. ${AUCTION.SPECIAL_DAYS}일마다 황금 이상만 나오는 <b>특별 경매</b>가 열려요.<br>
      가진 돈: <span class="coin"></span>${g.coins}${held ? ` · 맡긴 돈 <span class="coin"></span>${held}` : ''} · 낙찰받은 동물 ${au.sold}마리${special ? ' · <b style="color:#ffe066">오늘은 특별 경매날!</b>' : ''}`;
  }
  // 경매 한 줄 + 부르기 단추
  lotItem(l) {
    const g = this.g, s = this.sheet;
    const row = this.lotRow(l);
    if (l.state !== 'open') return row;
    const col = document.createElement('div');
    col.className = 'btn-col';
    const m = minBid(l), big = m + bidStep(m) * 4;
    const mk = (label, amount, cls) => {
      const b = document.createElement('button');
      b.className = 'px-btn small ' + cls; b.innerHTML = label;
      b.disabled = this.myLead(l) || g.coins < amount;
      b.addEventListener('click', async () => { b.disabled = true; const r = await g.bidLot(l, amount); if (r && !r.ok) this.toast(r.msg); this.refresh(); });
      return b;
    };
    col.append(mk(`<span class="coin"></span>${m} 부르기`, m, 'primary'), mk(`<span class="coin"></span>${big}`, big, ''));
    const auto = document.createElement('button');
    const myAuto = l.auto && l.autoPid === g.me.id;
    auto.className = 'px-btn small'; auto.textContent = myAuto ? `자동 ${l.auto}` : '자동 입찰';
    auto.addEventListener('click', () => { s.autoFor = s.autoFor === l.id ? null : l.id; s.keepScroll = true; this.render(); });
    col.appendChild(auto);
    row.appendChild(col);
    return row;
  }
  autoForm(l) {
    const g = this.g, s = this.sheet;
    const m = minBid(l);
    const f = document.createElement('div');
    f.className = 'row';
    f.dataset.form = l.id;
    const def = (l.autoPid === g.me.id && l.auto) || Math.max(m, Math.round(auctionValue(l.species, l.genes, l.mystery) * 0.9));
    f.innerHTML = `<span class="grow dim">이 값까지는 다른 사람이 부를 때마다 알아서 한 호가씩 더 불러요. 지금 내가 1등이 아니면 바로 <span data-m>${m}</span>코인을 불러요.</span>
      <input class="num-input" type="number" min="${m}" step="1" value="${def}"><button class="px-btn small primary">정하기</button>`;
    f.querySelector('button').addEventListener('click', async () => {
      const max = Math.round(+f.querySelector('input').value || 0);
      f.querySelector('input').blur();
      const r = await g.setAuto(l, max);
      if (r && !r.ok) { this.toast(r.msg); if (r.msg && r.msg.includes('이상으로')) return; }
      s.autoFor = null; this.refresh();
    });
    return f;
  }
  renderLots(body) {
    const s = this.sheet;
    s.head = this.lotsHead();
    body.insertAdjacentHTML('beforeend', `<div class="dim" data-head>${s.head}</div>`);
    const lots = this.shownLots();
    const list = document.createElement('div');
    list.className = 'list';
    list.style.marginTop = '6px';
    if (!lots.length) list.innerHTML = '<div class="dim">지금은 올라온 동물이 없어요. 내일 아침 6시에 새 동물이 올라와요.</div>';
    for (const l of lots) {
      list.appendChild(this.lotItem(l));
      if (l.state === 'open' && s.autoFor === l.id) list.appendChild(this.autoForm(l));
    }
    body.appendChild(list);
    // 0.20: 경매장 섬에서 동물을 탭해 열었으면 그 동물로 (한 번만)
    const f = s.data && s.data.focus;
    if (f != null) {
      s.data = { ...s.data, focus: null };
      const row = list.querySelector(`[data-lot="${f}"]`);
      if (row) { row.classList.add('focus'); setTimeout(() => centerIn(row), 0); }
    }
  }
  renderRequest(body) {
    const g = this.g, au = g.auction, s = this.sheet;
    if (!s.rq) s.rq = { species: 'sheep', color: 'P', pattern: 'N', trait: '', stars: 3 };
    const rq = s.rq, sp = SPECIES[rq.species];
    const cols = Object.keys(sp.loci.color).filter((k) => sp.loci.color[k].rare < 2);
    if (!cols.includes(rq.color)) rq.color = cols[0];
    const spec = { species: rq.species, color: rq.color, pattern: rq.pattern, trait: rq.trait || null, stars: rq.trait ? rq.stars : 0 };
    const q = requestQuote(spec);
    const look = phenotype(rq.species, { color: [rq.color, rq.color], pattern: [rq.pattern, rq.pattern] });
    const btn = (key, val, label, on, extra = '') => `<button class="px-btn small${on ? ' primary' : ''}" data-k="${key}" data-v="${val}">${extra}${label}</button>`;
    body.innerHTML = `<div class="dim">원하는 동물을 마을 사람에게 구해 달라고 맡겨요. 며칠 뒤 아침 경매에 올라오고, <b>경매에서 이겨야</b> 가져올 수 있어요. 황금 이상은 구할 수 없어요. (한 번에 ${AUCTION.MAX_REQ}개)</div>
      <div class="toolbar" style="margin-top:8px">${Object.keys(SPECIES).filter((k) => !SPECIES[k].exotic).map((k) => btn('species', k, SPECIES[k].name, k === rq.species)).join('')}</div>
      <div class="toolbar" style="margin-top:6px"><span class="dim">색</span>${cols.map((c) => btn('color', c, sp.loci.color[c].n, c === rq.color, `<i class="swatch" style="background:#${sp.loci.color[c].hex.toString(16).padStart(6, '0')}"></i> `)).join('')}</div>
      <div class="toolbar" style="margin-top:6px"><span class="dim">무늬</span>${Object.keys(sp.loci.pattern).filter((p) => !sp.loci.pattern[p].special).map((p) => btn('pattern', p, sp.loci.pattern[p].n || '민무늬', p === rq.pattern)).join('')}</div>
      <div class="toolbar" style="margin-top:6px"><span class="dim">능력</span>${btn('trait', '', '상관없음', !rq.trait)}${Object.keys(TRAITS).map((t) => btn('trait', t, TRAITS[t], rq.trait === t)).join('')}
        ${rq.trait ? `<span class="dim">별</span>${[2, 3, 4, 5].map((n) => btn('stars', n, '★' + n, rq.stars === n)).join('')}` : ''}</div>
      <div class="row" style="margin-top:8px"><span class="grow"><b>${esc(look.label)}</b>${rareTag(look)}${rq.trait ? ` · ${TRAITS[rq.trait]} ★${rq.stars} 이상` : ''}<br>
        <span class="dim">의뢰비 <span class="coin"></span>${q.fee} · ${q.days}일 뒤 아침 경매에 올라와요 · 경매 예상가 <span class="coin"></span>${Math.round(q.value * 0.6)}~${Math.round(q.value * 1.3)}</span></span>
        <button class="px-btn primary" id="rq-go"${g.coins < q.fee || au.requests.length >= AUCTION.MAX_REQ ? ' disabled' : ''}><span class="coin"></span>${q.fee} 맡기기</button></div>`;
    if (au.requests.length) {
      body.insertAdjacentHTML('beforeend', '<div class="dim" style="margin-top:8px">맡긴 의뢰</div>' + au.requests.map((r) => {
        const p = phenotype(r.species, { color: [r.color, r.color], pattern: [r.pattern, r.pattern] });
        return `<div class="row"><span class="grow"><b>${esc(p.label)}</b>${r.trait ? ` · ${TRAITS[r.trait]} ★${r.stars} 이상` : ''}<br><span class="dim">${r.day + 1}일차 아침 경매에 올라와요</span></span></div>`;
      }).join(''));
    }
    body.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.k, v = b.dataset.v;
      rq[k] = k === 'stars' ? +v : v;
      s.keepScroll = true; this.render();
    }));
    body.querySelector('#rq-go').addEventListener('click', async (e) => {
      e.currentTarget.disabled = true;
      const r = await g.requestAnimal(spec);
      if (r) this.toast(r.ok ? `의뢰를 맡겼어요! ${r.req.day + 1}일차 아침 경매에 올라와요.` : r.msg, r.ok ? 'good' : '');
      this.refresh();
    });
  }
  renderListing(body) {
    const g = this.g, au = g.auction, s = this.sheet, an = g.animals;
    const hours = Math.round(AUCTION.LIST_TIME * 24);
    body.insertAdjacentHTML('beforeend', `<div class="dim">내 동물을 경매에 올려요. <b>${hours}시간 뒤</b>에 마감하고, 팔리면 수수료 ${Math.round(AUCTION.FEE * 100)}%를 떼고 받아요. 아무도 최저가 이상을 부르지 않으면 돌아와요. 황금 이상 동물은 상점보다 훨씬 비싸게 팔려요. (한 번에 ${AUCTION.MAX_LIST}마리)</div>`);
    const mine = au.lots.filter((l) => l.src === 'mine');
    if (mine.length && g.mode !== 'single') body.insertAdjacentHTML('beforeend', '<div class="dim" style="margin-top:4px">우리 목장이 올린 동물이에요. 팔린 돈은 올린 사람이 받아요.</div>');
    if (mine.length) {
      const ml = document.createElement('div');
      ml.className = 'list';
      ml.style.marginTop = '6px';
      for (const l of mine) ml.appendChild(this.lotRow(l));
      body.appendChild(ml);
    }
    if (!s.lf) s.lf = 'all';
    const adults = an.list.filter((a) => a.tamed && a.age >= 1);
    if (s.lf !== 'all' && !adults.some((a) => a.species === s.lf)) s.lf = 'all';
    const shown = adults.filter((a) => s.lf === 'all' || a.species === s.lf).sort((a, b) => auctionValue(b.species, b.genes) - auctionValue(a.species, a.genes));
    const full = au.mineOpen().length >= AUCTION.MAX_LIST;
    body.insertAdjacentHTML('beforeend', `<div class="toolbar" style="margin-top:8px">${speciesBar(adults, s.lf)}</div>`);
    body.querySelectorAll('[data-f]').forEach((b) => b.addEventListener('click', () => { s.lf = b.dataset.f; this.render(); }));
    const list = document.createElement('div');
    list.className = 'list two';
    list.style.marginTop = '6px';
    if (!shown.length) list.innerHTML = '<div class="dim wide">올릴 수 있는 다 자란 동물이 없어요.</div>';
    for (const a of shown.slice(0, 40)) {
      const row = document.createElement('div');
      row.className = 'row';
      const base = an.price(a);
      const est = auctionValue(a.species, a.genes), hv = hiddenValue(a.species, a.genes);
      row.innerHTML = `<span class="grow">${animalLine(a)}<br><span class="dim">상점 값 ${base}코인 · 경매 값 약 ${est.toLocaleString()}${hv ? ` <span style="color:#ffd23c">(숨은 유전자 +${hv.toLocaleString()})</span>` : ''}</span></span>`;
      const col = document.createElement('div');
      col.className = 'btn-col';
      col.innerHTML = `<span class="dim" style="font-size:11px">최저가</span><input class="num-input" type="number" min="1" step="1" value="${base}"><button class="px-btn small primary"${full ? ' disabled' : ''}>올리기</button>`;
      col.querySelector('button').addEventListener('click', async (e) => {
        const min = Math.max(1, Math.round(+col.querySelector('input').value || 1));
        if ((a.named || a.ph.mutant) && !confirm(`${a.named ? '이름표를 단' : '희귀한'} ${j(a.name, '을/를')} 최저가 ${min}코인에 올릴까요?`)) return;
        e.currentTarget.disabled = true;
        col.querySelector('input').blur();
        const r = await g.listAnimal(a, min);
        if (r) this.toast(r.ok ? `${j(a.name, '을/를')} 경매에 올렸어요. ${hours}시간 뒤에 마감해요.` : r.msg, r.ok ? 'good' : '');
        this.refresh();
      });
      row.appendChild(col);
      list.appendChild(row);
    }
    body.appendChild(list);
  }

  // ───── 상자 ─────
  renderChest(body) {
    const g = this.g, d = this.sheet.data;
    const chest = d && g.world.chest(d.x, d.y, d.z);
    if (!chest) { this.close(); return; }
    const inv = g.inv, pos = [d.x, d.y, d.z];
    const move = async (from, i) => { await g.chestMove(pos, from, i); this.refresh(); };
    const grid = (store, other, label, from) => {
      const wrap = document.createElement('div');
      wrap.innerHTML = `<div class="dim">${label}</div>`;
      const gr = document.createElement('div');
      gr.className = 'grid';
      gr.style.marginTop = '4px';
      for (let i = 0; i < store.slots.length; i++) {
        const it = store.slots[i];
        const b = document.createElement('button');
        b.className = 'slot' + (from === 'bag' && i === inv.sel ? ' sel' : '');
        b.appendChild(iconCanvas(it && it.id));
        const n = document.createElement('span'); n.className = 'n'; n.textContent = it && it.n > 1 ? it.n : ''; b.appendChild(n);
        if (it) b.title = ITEMS[it.id].name;
        b.addEventListener('click', () => move(from, i));
        gr.appendChild(b);
        if (from === 'bag' && i === HOTBAR - 1) { const sep = document.createElement('div'); sep.style.gridColumn = '1 / -1'; sep.style.height = '4px'; gr.appendChild(sep); }
      }
      wrap.appendChild(gr);
      return wrap;
    };
    body.innerHTML = `<div class="toolbar"><span class="dim">칸을 누르면 그 묶음이 반대쪽으로 옮겨 가요.</span>
      <button class="px-btn small push" id="c-in">가방 → ${esc(d.title || '상자')} (단축바 빼고)</button><button class="px-btn small" id="c-out">꺼내기</button></div>`;
    const cols = document.createElement('div');
    cols.className = 'cols';
    cols.style.marginTop = '8px';
    const nm = (d.title || '상자');
    cols.append(grid(chest, inv, nm, 'chest'), grid(inv, chest, '가방', 'bag'));
    body.appendChild(cols);
    body.querySelector('#c-in').addEventListener('click', async () => { await g.chestAll(pos, 'in'); this.refresh(); });
    body.querySelector('#c-out').addEventListener('click', async () => { await g.chestAll(pos, 'out'); this.refresh(); });
  }

  renderName(body) {
    const a = this.sheet.data && this.sheet.data.animal;
    if (!a) { this.close(); return; }
    body.innerHTML = `<div class="dim">${esc(a.ph.label)} 「${esc(a.name)}」에게 새 이름을 지어 주세요. (최대 10글자, 이름표 1개를 써요)</div>
      <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
        <input class="name-input" id="n-input" maxlength="10" value="${esc(a.name)}" autocomplete="off" enterkeyhint="done">
        <button class="px-btn primary" id="n-ok">이름 짓기</button>
      </div>`;
    const input = body.querySelector('#n-input');
    const ok = async () => { input.blur(); if (await this.g.rename(a, input.value)) this.close(); };
    body.querySelector('#n-ok').addEventListener('click', ok);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ok(); } });
    setTimeout(() => { input.focus({ preventScroll: true }); input.select(); }, 50);
  }

  renderMenu(body) {
    const g = this.g;
    body.innerHTML = `
      <div class="setting"><span>시선 감도</span><input type="range" id="s-sens" min="0.3" max="2.5" step="0.1" value="${g.settings.sens}"><span id="s-sens-v">${g.settings.sens.toFixed(1)}</span></div>
      <div class="setting"><label><input type="checkbox" id="s-auto" ${g.settings.autoJump ? 'checked' : ''}> 자동 점프 (턱에 막히면 저절로 올라가기)</label></div>
      <div class="setting"><label><input type="checkbox" id="s-sound" ${g.settings.sound ? 'checked' : ''}> 소리</label></div>
      ${[['sfxVol', '효과음'], ['musicVol', '음악'], ['ambVol', '자연 소리 (새·풀벌레·비)']].map(([k, n]) => `<div class="setting"><span>${n}</span><input type="range" class="s-vol" data-k="${k}" min="0" max="1" step="0.05" value="${g.settings[k]}"><span class="dim">${Math.round(g.settings[k] * 100)}</span></div>`).join('')}
      <div class="setting"><label><input type="checkbox" id="s-hq" ${g.settings.hq ? 'checked' : ''}> 선명한 화면 (느린 휴대폰에서는 끄세요)</label></div>
      <div class="setting"><span>목장 최대 동물 수</span><select id="s-rmax" class="px-select" ${g.mode === 'client' ? 'disabled' : ''}>${[[200, '200마리 (기본)'], [400, '400마리'], [0, '제한 없음']].map(([v, n]) => `<option value="${v}" ${(g.ranchMax() === Infinity ? 0 : g.ranchMax()) === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div class="dim" style="margin:-2px 0 6px">${g.mode === 'client' ? '같이하기에서는 방장이 정해요.' : '동물이 많을수록 폰이 느려지거나 뜨거워질 수 있어요. 이 목장(세계)에 저장돼요.'}</div>
      <div class="setting"><span>시점</span><select id="s-view" class="px-select">${['1인칭', '3인칭 (뒤에서)', '2인칭 (앞에서)'].map((n, i) => `<option value="${i}" ${g.camMode === i ? 'selected' : ''}>${n}</option>`).join('')}</select><span class="dim">${g.input.touch ? '오른쪽 아래 시점 단추' : 'C 키'}로도 바꿔요</span></div>
      <div class="menu-col" style="margin-top:12px">
        <button class="px-btn primary" id="m-resume">계속하기</button>
        ${g.mode === 'client' ? '' : '<button class="px-btn" id="m-save">지금 저장하기</button>'}
        <button class="px-btn" id="m-tips">처음 안내 다시 보기</button>
        <button class="px-btn" id="m-title">${{ single: '처음 화면으로', host: '방 닫고 처음 화면으로', client: '방에서 나가기' }[g.mode]}</button>
      </div>
      <div class="dim" style="margin-top:8px">${g.mode === 'client' ? '같이하기 세계는 방장 폰에 저장돼요.' : '게임은 30초마다, 그리고 앱을 내릴 때 저절로 저장돼요.'}</div>`;
    body.querySelector('#s-sens').addEventListener('input', (e) => { g.settings.sens = +e.target.value; body.querySelector('#s-sens-v').textContent = g.settings.sens.toFixed(1); g.applySettings(); });
    body.querySelector('#s-auto').addEventListener('change', (e) => { g.settings.autoJump = e.target.checked; g.applySettings(); });
    body.querySelector('#s-sound').addEventListener('change', (e) => { g.settings.sound = e.target.checked; g.applySettings(); });
    for (const r of body.querySelectorAll('.s-vol')) r.addEventListener('input', () => { g.settings[r.dataset.k] = +r.value; r.nextElementSibling.textContent = Math.round(r.value * 100); g.audio.unlock(); g.applySettings(); if (r.dataset.k === 'sfxVol') g.audio.play('coin'); });
    body.querySelector('#s-hq').addEventListener('change', (e) => { g.settings.hq = e.target.checked; g.applySettings(); });
    body.querySelector('#s-rmax').addEventListener('change', (e) => {
      const v = +e.target.value, cur = g.ranchMax() === Infinity ? 0 : g.ranchMax();
      const up = v === 0 ? cur !== 0 : cur !== 0 && v > cur; // 늘릴 때만 묻는다
      const warn = up && !confirm(`목장 최대 동물 수를 ${v ? v + '마리로' : '제한 없음으로'} 바꿀까요?\n동물이 수백 마리를 넘으면 폰이 느려지거나 뜨거워질 수 있어요.${g.mode === 'host' ? '\n같이하기에서는 방장 폰(이 폰)이 가장 힘들어요.' : ''}`);
      if (warn) { e.target.value = String(cur); return; }
      g.setRanchMax(v);
      const n = g.animals.tamedCount();
      this.toast(v && n > v ? `최대 ${v}마리로 바꿨어요. 지금 ${n}마리라 팔아서 ${v}마리 아래가 될 때까지 새로 늘지 않아요.` : `목장 최대 동물 수: ${v ? v + '마리' : '제한 없음'}`, 'good');
    });
    body.querySelector('#s-view').addEventListener('change', (e) => { const v = +e.target.value; while (g.camMode !== v) g.cycleView(); });
    body.querySelector('#m-resume').addEventListener('click', () => this.close());
    const sv = body.querySelector('#m-save');
    if (sv) sv.addEventListener('click', () => { g.save(); this.toast('저장했어요.', 'good'); });
    body.querySelector('#m-tips').addEventListener('click', () => { g.tips = {}; this.close(); this.toast('처음 안내를 다시 보여 줄게요.', 'good'); g.tip('welcome', '구름섬 목장 안내', '왼쪽 위 <b>목표</b>를 하나씩 따라가 보세요. 새로운 것을 처음 만나면 이런 안내가 다시 나와요.'); });
    body.querySelector('#m-title').addEventListener('click', () => this.leaveAsk());
  }
  // ───── 목장 백업 (0.18) ─────
  renderBackup(body) {
    const g = this.g, single = g.mode === 'single';
    body.innerHTML = `<div class="dim">목장 전체(땅·동물·가방·코인·도감)를 <b>파일 하나</b>로 만들어 두었다가, 폰을 바꾸거나 앱을 지웠을 때 다시 불러올 수 있어요.<br>
      ${g.input.touch ? '파일은 <b>파일 › Documents › 구름섬 목장 › 백업</b> 폴더에 생겨요. 앱을 지워도 남아요. 새 폰으로 옮기려면 이 파일을 카카오톡·드라이브 등으로 보내 두세요.' : '파일은 내려받기 폴더에 생겨요.'}</div>
      <div class="menu-col" style="margin-top:10px">
        <button class="px-btn primary" id="bk-make">백업 파일 만들기</button>
        <button class="px-btn" id="bk-pick" ${single ? '' : 'disabled'}>백업 파일 골라서 불러오기</button>
        <input type="file" id="bk-file" accept=".json,application/json,text/plain" hidden>
      </div>
      <div id="bk-msg" class="dim" style="margin-top:6px">${single ? '' : '불러오기는 혼자 하기에서만 돼요 (방을 닫고 혼자 하기에서).'}</div>
      <div id="bk-list" style="margin-top:8px"></div>`;
    const msg = body.querySelector('#bk-msg');
    const ask = async (obj, label) => {
      if (!obj) { msg.textContent = '구름섬 목장 백업 파일이 아니에요 (깨졌거나 다른 파일).'; return; }
      const day = Math.floor((obj.time || 0) / TIME.DAY) + 1, n = Array.isArray(obj.animals) ? obj.animals.filter((a) => a.tamed).length : 0;
      const when = obj.savedAt ? new Date(obj.savedAt).toLocaleString() : '알 수 없음';
      if (!confirm(`「${label}」 백업을 불러올까요?\n${day}일차 · 동물 ${n}마리 · ${(obj.coins | 0).toLocaleString()}코인 (${when} 저장)\n\n지금 목장은 이 백업으로 바뀌어요. 지금 목장도 남기고 싶으면 먼저 '백업 파일 만들기'를 눌러 두세요.`)) return;
      const r = await g.importBackup(obj);
      msg.textContent = r.msg;
      this.toast(r.msg, r.ok ? 'good' : undefined, 4);
    };
    body.querySelector('#bk-make').addEventListener('click', async (e) => {
      e.target.disabled = true; msg.textContent = '만드는 중…';
      const r = await g.exportBackup();
      msg.textContent = r.msg; e.target.disabled = false;
      if (r.ok) this.toast('백업 파일을 만들었어요.', 'good');
      fill();
    });
    const file = body.querySelector('#bk-file');
    body.querySelector('#bk-pick').addEventListener('click', () => file.click());
    file.addEventListener('change', () => {
      const f = file.files && file.files[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = () => ask(g.parseBackup(String(rd.result || '')), f.name);
      rd.onerror = () => { msg.textContent = '파일을 읽지 못했어요.'; };
      rd.readAsText(f);
      file.value = '';
    });
    // 이 폰에 만든 백업 (앱에서만)
    const list = body.querySelector('#bk-list');
    const fill = async () => {
      const files = (await g.listBackups()).slice(0, 8);
      if (!files.length) { list.innerHTML = ''; return; }
      list.innerHTML = `<h3 class="part-h">이 폰의 백업 파일</h3><div class="list">${files.map((f, i) => `<div class="row"><span class="grow">${esc(f.name)}${f.mtime ? `<br><span class="dim">${new Date(f.mtime).toLocaleString()}</span>` : ''}</span><button class="px-btn small" data-bk="${i}" ${single ? '' : 'disabled'}>불러오기</button></div>`).join('')}</div>`;
      list.querySelectorAll('[data-bk]').forEach((b) => b.addEventListener('click', async () => {
        const f = files[+b.dataset.bk];
        let obj = null;
        try { obj = await g.readBackupFile(f.name); } catch { /* 아래에서 알린다 */ }
        ask(obj, f.name);
      }));
    };
    fill();
  }
  // ───── 개발자 월드 ─────
  renderDevLogin(body) {
    body.innerHTML = `<div class="dim">시험용 세계예요. 혼자 하기 세계와 따로 저장되고, 코인이 아주 많고 시간·날씨·동물을 마음대로 바꿀 수 있어요.</div>
      <form id="dev-form" class="setting" style="margin-top:10px" autocomplete="off">
        <span>비밀번호</span><input id="dev-pw" type="password" inputmode="numeric" maxlength="8" class="px-select" style="width:120px">
        <button class="px-btn primary" type="submit">들어가기</button>
      </form><div id="dev-err" class="dim" style="color:#ff8a80;margin-top:6px"></div>`;
    const pw = body.querySelector('#dev-pw');
    body.querySelector('#dev-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const ok = await this.g.startDev(pw.value.trim());
      if (!ok) { body.querySelector('#dev-err').textContent = '비밀번호가 맞지 않아요.'; pw.value = ''; pw.focus(); }
    });
    setTimeout(() => pw.focus({ preventScroll: true }), 50);
  }
  renderDev(body) {
    const g = this.g, s = this.sheet;
    const dv = (s.dev ||= { sp: 'sheep', look: 0, item: 'wheat' });
    const btn = (act, arg, label) => `<button class="px-btn small" data-act="${act}" data-arg='${JSON.stringify(arg)}'>${label}</button>`;
    const row = (title, html) => `<div class="setting" style="flex-wrap:wrap"><span style="min-width:64px">${title}</span>${html}</div>`;
    const looks = allPhenotypes(dv.sp);
    if (dv.look >= looks.length) dv.look = 0;
    const items = Object.entries(ITEMS).map(([id, it]) => `<option value="${id}" ${id === dv.item ? 'selected' : ''}>${esc(it.name)}</option>`).join('');
    body.innerHTML = `<div class="dim">개발자 월드에서만 보여요. 처음 화면으로 나가면 혼자 하기 세계로 돌아가요.</div>
      ${row('코인', btn('coins', 100000, '+10만') + btn('coins', 1000000, '+100만') + btn('coins', 10000000, '+1000만') + btn('coins', 0, '0으로'))}
      ${row('시각', btn('hour', 6, '아침 6시') + btn('hour', 12, '낮 12시') + btn('hour', 18, '저녁 6시') + btn('hour', 22, '밤 10시') + btn('skip', 150, '6시간 뒤') + btn('skip', 600, '하루 뒤'))}
      ${row('빠르기', [1, 3, 10].map((k) => btn('speed', k, (g.timeScale || 1) === k ? `<b>×${k}</b>` : `×${k}`)).join(''))}
      ${row('날씨', btn('rain', 1, '비') + btn('rain', 0, '맑음'))}
      ${row('밭', btn('ripe', 0, '작물 다 자라기') + btn('wet', 0, '밭 모두 적시기') + btn('flat', 0, '발밑 평평하게'))}
      ${row('동물', btn('grown', 0, '모두 어른·배부르게') + btn('clearAnimals', 'wild', '야생 없애기'))}
      ${row('만들기', `<select id="dv-sp" class="px-select">${Object.keys(SPECIES).map((k) => `<option value="${k}" ${k === dv.sp ? 'selected' : ''}>${SPECIES[k].name}</option>`).join('')}</select>
        <select id="dv-look" class="px-select">${looks.map((p, i) => `<option value="${i}" ${i === dv.look ? 'selected' : ''}>${esc(p.label)}${p.rare >= 2 ? ' ★' : ''}</option>`).join('')}</select>
        <button class="px-btn small primary" id="dv-make">길들인 어른 만들기</button>`)}
      ${row('물건', `<select id="dv-item" class="px-select">${items}</select><button class="px-btn small" id="dv-give1">1개</button><button class="px-btn small" id="dv-give">한 묶음</button>`)}
      ${row('세계', btn('village', 0, '마을 건물 모두') + btn('dex', 0, '도감 채우기'))}
      ${row('꾸미기', btn('fashion', 0, '꾸미기 대회 열기') + btn('wear', 0, '옷 모두 받기'))}
      ${row('몸', btn('fly', 0, g.player.fly ? '<b>날기 끄기</b>' : '날기 켜기'))}
      ${row('초기화', '<button class="px-btn small" id="dv-reset" style="background:#a8433a">맵 처음으로 되돌리기</button><span class="dim">섬·동물·가방·코인이 모두 새 개발 세계로 바뀌어요 (혼자 하기·같이하기 세계는 그대로)</span>')}`;
    body.querySelector('#dv-reset').addEventListener('click', () => { if (confirm('개발자 세계를 처음 상태로 되돌릴까요? 지금 개발 세계의 섬·동물·물건이 모두 지워져요.')) g.resetDev(); });
    for (const b of body.querySelectorAll('[data-act]')) b.addEventListener('click', () => { g.devDo(b.dataset.act, JSON.parse(b.dataset.arg)); s.keepScroll = true; this.render(); });
    body.querySelector('#dv-sp').addEventListener('change', (e) => { dv.sp = e.target.value; dv.look = 0; s.keepScroll = true; this.render(); });
    body.querySelector('#dv-look').addEventListener('change', (e) => { dv.look = +e.target.value; });
    body.querySelector('#dv-make').addEventListener('click', () => { const p = allPhenotypes(dv.sp)[dv.look]; g.devDo('animal', { species: dv.sp, color: p.color, pattern: p.pattern }); });
    body.querySelector('#dv-item').addEventListener('change', (e) => { dv.item = e.target.value; });
    body.querySelector('#dv-give1').addEventListener('click', () => g.devDo('item', { id: dv.item, n: 1 }));
    body.querySelector('#dv-give').addEventListener('click', () => g.devDo('item', { id: dv.item, n: ITEMS[dv.item].stack }));
  }
  leaveAsk() {
    const g = this.g;
    const others = [...g.players.values()].filter((P) => P.online && P !== g.me).length;
    if (g.mode === 'host' && others && !confirm(`방을 닫으면 함께하던 ${others}명도 나가게 돼요. 세계는 이 폰에 저장돼요. 닫을까요?`)) return;
    this.close();
    g.toTitle();
  }

  // ───── 같이하기: 메뉴의 방 정보 ─────
  renderRoom(body) {
    const g = this.g, net = g.net;
    const host = g.mode === 'host';
    const list = g.playerList().sort((a, b) => b.online - a.online || (b.host ? 1 : 0) - (a.host ? 1 : 0));
    let head = '';
    if (host && net) {
      const addr = net.addresses.length ? net.addresses.map((a) => `<b>${esc(a)}</b>`).join(', ') : '알 수 없음';
      head = `<div class="dim">방 이름: <b>${esc(net.roomName)}</b><br>같은 Wi-Fi의 친구가 <b>같이하기 → 방 찾기</b>에서 이 방을 고르면 들어와요. 목록에 안 보이면 <b>주소로 들어가기</b>에 이 폰의 주소를 적어 주세요: ${addr}${net.port && net.port !== 47615 && lan.mode === 'app' ? ` (포트 ${net.port})` : ''}</div>`;
    } else head = '<div class="dim">방장 폰과 같은 Wi-Fi에 있어야 해요. 세계는 방장 폰에 저장되고, 내 코인과 침대 자리도 방장 폰이 기억해요.</div>';
    body.innerHTML = `${head}<div class="dim" style="margin-top:6px">동물·밭·상자·목표는 함께 쓰고, <b>가방과 코인은 사람마다 따로</b>예요. 물건은 상자에 넣어 나눠 가져요. 밤에는 들어와 있는 사람이 <b>모두 잠들어야</b> 아침이 와요.</div>`;
    const box = document.createElement('div');
    box.className = 'list';
    box.style.marginTop = '8px';
    for (const p of list) {
      const row = document.createElement('div');
      row.className = 'row';
      const dot = `<span class="pl-dot" style="background:#${PLAYER_COLORS[p.color % PLAYER_COLORS.length].toString(16).padStart(6, '0')}"></span>`;
      const tags = [p.host ? '방장' : '', p.id === g.me.id ? '나' : '', p.online ? (p.asleep ? '자는 중' : '') : '나가 있음'].filter(Boolean).join(' · ');
      row.innerHTML = `<span class="grow">${dot}<b>${esc(p.name)}</b> <span class="dim">${tags}</span></span><span class="money"><span class="coin"></span>${p.coins}</span>`;
      if (host && p.online && p.id !== g.me.id) {
        const k = document.createElement('button');
        k.className = 'px-btn small'; k.textContent = '내보내기';
        k.addEventListener('click', () => { if (confirm(`${p.name}님을 방에서 내보낼까요?`)) { net.kick(g.playerById(p.id)); } });
        row.appendChild(k);
      }
      box.appendChild(row);
    }
    body.appendChild(box);
    const out = document.createElement('button');
    out.className = 'px-btn'; out.style.marginTop = '10px';
    out.textContent = host ? '방 닫고 처음 화면으로' : '방에서 나가기';
    out.addEventListener('click', () => this.leaveAsk());
    body.appendChild(out);
  }

  // ───── 같이하기: 방 만들기 · 찾기 (처음 화면) ─────
  renderLan(body) {
    const g = this.g, s = this.sheet;
    body.innerHTML = `<div class="dim">같은 Wi-Fi에 연결된 휴대폰끼리 함께 해요. 인터넷 서버 없이 <b>방장 폰이 방</b>이 돼요. 같이하기 세계는 혼자 하기 세계와 따로 있고, <b>방장 폰에만</b> 저장돼요.</div>
      <div class="toolbar" style="margin-top:8px"><span>내 별명</span><input class="name-input" id="l-name" maxlength="10" placeholder="농부" value="${esc(g.profile.name || '')}" autocomplete="off" style="width:160px"><button class="px-btn small" id="l-name-ok">바꾸기</button></div>
      <div id="l-body" style="margin-top:8px"><div class="dim">같이하기를 준비하는 중…</div></div>`;
    const nameIn = body.querySelector('#l-name');
    const saveName = () => {
      const v = nameIn.value.replace(/[<>&"]/g, '').trim().slice(0, 10);
      g.profile.name = v; g.saveProfile();
      nameIn.blur();
      this.toast(`별명: ${g.myName}`, 'good');
    };
    body.querySelector('#l-name-ok').addEventListener('click', saveName);
    nameIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saveName(); } });
    lan.detect().then(async (mode) => {
      if (this.sheet !== s) return;
      const el = body.querySelector('#l-body');
      if (!mode) {
        el.innerHTML = '<div class="dim"><b>같이하기는 안드로이드 앱에서 할 수 있어요.</b> 웹 브라우저는 다른 폰과 바로 이야기할 수 없어요.</div>';
        return;
      }
      const saved = (await loadCandidates('multi'))[0];
      if (this.sheet !== s) return;
      const info = saved ? `${Math.floor(saved.time / TIME.DAY) + 1}일차 · 동물 ${(saved.animals || []).filter((a) => a.tamed).length}마리` : '';
      el.innerHTML = `<h3 style="margin:4px 0">방 만들기</h3>
        <div class="toolbar">${saved ? `<button class="px-btn primary" id="l-cont">이어서 방 열기 <span class="dim">(${esc(info)})</span></button>` : ''}<button class="px-btn${saved ? '' : ' primary'}" id="l-new">새 세계로 방 열기</button></div>
        <h3 style="margin:12px 0 4px">방 찾기</h3>
        <div class="dim">같은 Wi-Fi에 열린 방이 여기에 나타나요.</div>
        <div class="list" id="l-rooms" style="margin-top:6px"></div>
        ${mode === 'app' ? `<div class="toolbar" style="margin-top:8px"><span class="dim">목록에 안 보이면</span><input class="name-input" id="l-ip" placeholder="192.168.0.10" inputmode="decimal" autocomplete="off" style="width:170px"><button class="px-btn small" id="l-ip-go">주소로 들어가기</button></div>` : ''}
        <div class="dim" id="l-msg" style="margin-top:6px"></div>`;
      const busy = (msg) => { for (const b of el.querySelectorAll('button')) b.disabled = !!msg; el.querySelector('#l-msg').textContent = msg || ''; };
      const cont = el.querySelector('#l-cont');
      if (cont) cont.addEventListener('click', () => { busy('방을 여는 중…'); g.hostGame(false).then((ok) => { if (!ok && this.sheet === s) busy(''); }); });
      el.querySelector('#l-new').addEventListener('click', () => {
        if (saved && !confirm('같이하기 세계를 새로 만들까요? 지금까지의 같이하기 세계는 지워져요. (혼자 하기 세계는 그대로예요)')) return;
        busy('방을 여는 중…');
        g.hostGame(true).then((ok) => { if (!ok && this.sheet === s) busy(''); });
      });
      const join = (room) => { busy(`${room.name || room.host}에 들어가는 중…`); g.joinGame(room).then((ok) => { if (!ok && this.sheet === s) busy(''); }); };
      const ipGo = el.querySelector('#l-ip-go');
      if (ipGo) ipGo.addEventListener('click', () => {
        const v = el.querySelector('#l-ip').value.trim();
        const m = /^([\w.-]+)(?::(\d+))?$/.exec(v);
        if (!m) { this.toast('주소를 확인해 주세요. 예) 192.168.0.10'); return; }
        el.querySelector('#l-ip').blur();
        join({ host: m[1], port: m[2] ? +m[2] : 47615, name: m[1] });
      });
      // 찾은 방: 몇 초 동안 소식이 없으면 지운다
      const rooms = new Map();
      const draw = () => {
        const box = el.querySelector('#l-rooms');
        if (!box) return;
        const now = Date.now();
        for (const [k, r] of rooms) if (now - r.seen > 4500) rooms.delete(k);
        const sig = [...rooms.values()].map((r) => `${r.host}:${r.port}:${r.name}:${r.players}:${r.info}`).join('|');
        if (sig === box.dataset.sig) return;
        box.dataset.sig = sig;
        box.innerHTML = rooms.size ? '' : '<div class="dim">찾는 중… 방장 폰에서 방을 열고, 두 폰이 같은 Wi-Fi인지 확인해 주세요.</div>';
        for (const r of rooms.values()) {
          const row = document.createElement('div');
          row.className = 'row room-row';
          row.innerHTML = `<span class="grow"><b>${esc(r.name || '이름 없는 방')}</b><br><span class="dim">${esc(r.info || '')} · ${r.players + 1}명${r.host !== 'relay' ? ` · ${esc(r.host)}` : ''}</span></span>`;
          const b = document.createElement('button');
          b.className = 'px-btn small primary'; b.textContent = '들어가기';
          b.addEventListener('click', () => join(r));
          row.appendChild(b);
          box.appendChild(row);
        }
      };
      this.findTimer = setInterval(draw, 1000);
      draw();
      if (!(await lan.permission())) { el.querySelector('#l-msg').textContent = '근처 기기 권한을 허락해야 방을 찾을 수 있어요.'; return; }
      if (this.sheet !== s) return;
      lan.find((r) => { rooms.set(`${r.host}:${r.port}`, { ...r, seen: Date.now() }); });
    });
  }
  stopFind() { clearInterval(this.findTimer); this.findTimer = null; lan.stopFind(); }

  renderHelp(body) {
    body.innerHTML = `<div class="help">
      <h3>조작</h3>
      <table>
        <tr><td><b>휴대폰</b></td><td>왼쪽 아래 끌기: 이동 · 오른쪽 끌기: 둘러보기<br>짧게 탭: 쓰기/놓기/먹이 주기 · 길게 누르기: 블록 캐기<br>▲: 점프 · 웅크리기: 가장자리에서 안 떨어짐 · 달리기: 켜면 빨리 걸어요 · 표현: 감정 표현 고르기(아래 <b>기념사진</b>)<br>시점: 1인칭 → 3인칭(뒤에서) → 2인칭(앞에서 나를 봄) · 장식을 놓을 때 <b>돌리기</b>로 방향 고르기<br>농기계: 위 막대에서 할 일(여러 개)·씨앗 고르기 · 구름 농사선은 ▲ 누르고 있기: 오르기, ▼ 누르고 있기: 내려가기</td></tr>
        <tr><td><b>PC</b></td><td>WASD: 이동 · W 두 번 빠르게(누르고 있기) 또는 R: 달리기 · 마우스: 둘러보기 · 스페이스: 점프 · Shift: 웅크리기<br>왼쪽 클릭(누르고 있기): 캐기 · 오른쪽 클릭: 쓰기/놓기<br>1~9, 휠: 단축바 · E: 가방 · G: 도감 · V: 감정 표현(그다음 1~8, P: 기념사진) · Esc: 메뉴<br>C: 시점(1인칭 → 3인칭 → 2인칭) · Q: 장식 돌리기(놓기 전 미리 보기에서) · Enter·F: 여기에 놓기<br>농기계 운전: W·S 앞뒤 · A·D·마우스 방향 · 1~4 할 일(거두기·갈기·물주기·심기) 켜고 끄기 · 5 심을 씨앗 · F 일하기 켜고 끄기 · Shift 내리기<br>구름 농사선: 스페이스 오르기 · Shift 누르고 있기 내려가기 · 땅에서 Shift 한 번 더: 내리기</td></tr>
      </table>
      <h3>농사</h3>
      괭이로 풀밭을 갈고 → 씨앗을 심고 → 물뿌리개로 물을 줍니다. <b>젖은 밭에서만</b> 자라고, 하루가 지나면 말라요.<br>
      다 자란 작물(밀은 노랗게, 당근은 주황 뿌리, 클로버는 꽃)을 탭하면 거둡니다.<br>
      <b>계절 작물</b>(상점 → 사기 → 씨앗·도구 맨 위, 그 계절에만 팔아요): 🌸봄 <b>완두콩 · 양배추</b> · ☀️여름 <b>수박 · 옥수수</b> · 🍁가을 <b>고구마 · 배추</b> · ❄️겨울 <b>시금치 · 무</b>. 하늘이 뚫린 밭에서는 <b>그 계절에만</b> 자라고, 계절이 지나면 멈춰요. 블록 지붕 아래(온실)에서는 언제나 자라요. 밀·당근·클로버는 사계절 내내 자라요.<br>
      계절 작물로 조리대에서 양배추 샐러드·수박화채·버터 옥수수·김치(배추+무)·시금치나물·뭇국을 만들어요. 거둔 작물은 오래 두어도 상하지 않으니 철이 지나도 요리할 수 있어요.
      <h3>동물</h3>
      야생 동물은 좋아하는 먹이로 길들여요: <b>닭 → 밀 씨앗 · 양 → 클로버 · 소 → 당근 · 돼지 → 사과 · 토끼 → 당근 · 오리 → 빵</b>.<br>
      사과는 나뭇잎(특히 과수원섬의 사과나무)을 캐면 나오고, 사과나무 아래에 가끔 떨어져요. 빵은 밀 3개로 만들어요.<br>
      먹이를 들고 있으면 동물이 따라와요. 길들인 동물을 맨손으로 탭하면 따라오기/기다리기가 바뀝니다.<br>
      다 큰 동물 두 마리를 배부르게 하면 ♥가 뜨고, 가까이 있으면 새끼가 태어나요.<br>
      생산물: 닭 → 달걀 · 오리 → 오리알 · 돼지 → 송로버섯 · 토끼 → 네잎클로버 (땅에 떨어뜨려요) · 양 → 털(가위) · 소 → 우유(양동이)
      <h3>여물통 · 침대 · 이름표 · 상자</h3>
      <b>여물통</b>(판자 5개로 만들기): 먹이를 들고 탭하면 한 묶음을 통째로 넣어요. 근처(12칸)의 길들인 동물이 배고프면 알아서 와서 먹어요. 여물통으로는 번식하지 않으니, 새끼를 원하면 직접 먹이를 주세요.<br>
      <b>침대</b>(판자 3 + 아무 색 양털 3): 밤(저녁 7시 이후)에 탭하면 아침까지 자요. 자는 동안에도 작물은 자라고 동물은 여물통에서 먹어요. 마지막으로 쓴 침대가 다시 시작하는 곳이 돼요.<br>
      <b>이름표</b>(상점): 길들인 동물에게 쓰면 원하는 이름을 지어 줄 수 있어요.<br>
      <b>상자</b>(판자 8개): 탭하면 열려요. 칸을 누르면 묶음이 가방과 상자 사이를 옮겨 가요. 블록을 든 채 웅크리고 탭하면 상자 위에 블록을 놓아요.<br>
      <b>물건 팔기</b>: 상점의 '팔기'에서 줄을 눌러 팔 물건을 고르고 '팔기'를 눌러요. '모두 선택'은 지금 보이는 물건을 전부(먹이·옷 포함) 고르고, '해제'로 모두 뺄 수 있어요. 생산물·작물·먹이·물고기·요리·옷으로 걸러 볼 수 있어요. 고른 물건은 <b>− +</b>로 팔 개수를 정해요(처음에는 모두, 꾹 누르면 빠르게). 남는 <b>씨앗</b>도 '작물' 칸에서 팔 수 있어요(산 값의 절반쯤).<br>
      <b>꾹 누르기</b>: 만들기·클로버 교환·요리의 '만들기'를 꾹 누르고 있으면 재료가 떨어질 때까지 계속 만들어요. 손을 떼면 멈춰요.<br>
      <b>동물 팔기</b>: 상점의 '동물 팔기'에서 여러 마리를 골라 한 번에 팔 수 있어요. <b>등급</b> 버튼(보통 · 귀함 · 희귀 · 아주 희귀 · 전설 · 신화)으로 그 등급을 한꺼번에 고르거나 뺄 수 있어요(이름표 단 동물은 빼고). 숨은 유전자도 보여요. 값은 크기·생산량·온순함과 색의 희귀도에 따라 달라요. 목장에는 길들인 동물을 기본 ${ANIMAL.MAX}마리까지 키울 수 있어요(메뉴 → 설정에서 400마리나 제한 없음으로 바꿀 수 있어요).<br>
      <b>동물 찾기</b>: 도감 → 내 동물에서 '찾기'를 누르면 나침반에 ♥로 표시돼요.
      <h3>게시판 (주문 · 대회)</h3>
      상점 옆 게시판에는 마을 사람들의 <b>주문</b>이 3개씩 걸려요. 작물·생산물을 모아 건네면 보상을 받아요 (그 계절 작물도 주문해요). 들어준 자리에는 다음 날 아침에 새 주문이 와요.<br>
      <b>기념일</b>에는 사흘 동안 <b>기념일 주문</b>(보상이 크고 네잎클로버도)과 <b>기념 대회</b>(어떤 동물이든 한 마리, 참가비 없음, 1등 ${EVENT_PRIZE[0][0].toLocaleString()}코인 + 행사 트로피)가 열려요.<br>
      <b>품평회</b>는 사흘마다 주제(크기·생산량·온순함·아름다움)와 동물이 바뀌어요. 한 번 내보낼 수 있고, 동물은 그대로 남아요. 이길수록 다른 목장도 강해져요.<br>
      품평회는 <b>동네 → 지역 → 전국 → 세계</b> 네 등급이에요. 아래 등급에서 1등을 하면 다음 등급이 열려요. 지역(참가비 ${CONTEST_TIERS[1].fee})·전국(참가비 ${CONTEST_TIERS[2].fee})·<b>세계</b>(참가비 ${CONTEST_TIERS[3].fee.toLocaleString()}, 1등 ${CONTEST_TIERS[3].prize[0][0].toLocaleString()}코인) 품평회는 상대가 강한 대신 상금과 메달이 커요.
      <h3>🏅 명예 메달 (게시판 → 메달)</h3>
      <b>명예 메달</b>은 <b>대회에서만</b> 받아요 (1·2·3등): 품평회 동네 ${MEDAL.contest[0].join('·')} · 지역 ${MEDAL.contest[1].join('·')} · 전국 ${MEDAL.contest[2].join('·')} · 세계 ${MEDAL.contest[3].join('·')}개, 꾸미기 대회 ${MEDAL.fashion.join('·')}개, 기념 대회 ${MEDAL.event.join('·')}개. 메달은 팔 수 없고, <b>게시판 → 메달</b>에서 <b>돈으로 살 수 없는 것</b>과 바꿔요: 색 네잎클로버(황금·무지개·별빛) · <b>행운의 별가루</b>(다음 새끼에게 돌연변이가 아주 잘) · <b>은하수 별가루</b>(다음 새끼는 반드시 돌연변이) · 명예 메달 목걸이 · 황금 월계관 · 명예 망토 · 명예의 기념비 · <b>명예의 전당</b>, 그리고 <b>계절 한정</b>(봄 벚꽃 화관 · 여름 꽃 목걸이 · 가을 도토리 모자 · 겨울 털 귀마개).<br>
      별가루는 들고 다 자란 내 동물을 탭해 뿌려요. 짝 중 하나만 뿌려도 되고, 새끼를 낳으면 사라져요. 뿌린 동물을 보면 ✨ 표시가 떠요.
      <h3>🚢 해외 무역상 · 새 동물</h3>
      이레마다 이틀(그 주 넷째·다섯째 날) <b>${TRADER.NAME}</b>의 배가 고향섬 옆 하늘에 와요. 그동안 <b>배를 탭하거나 상점 → 🚢 무역상</b>에서 이 섬에 없는 동물을 사요: 알파카 ${(TRADER.PRICE.alpaca / 10000).toLocaleString()}만 · 염소 ${(TRADER.PRICE.goat / 10000).toLocaleString()}만 · 거위 ${(TRADER.PRICE.goose / 10000).toLocaleString()}만 · 공작 ${(TRADER.PRICE.peacock / 10000).toLocaleString()}만. 종마다 <b>한 쌍</b>이라 짝지어 새끼를 볼 수 있어요.<br>
      생산물: 알파카 → 알파카 털(가위) · 염소 → 산양유(양동이) · 거위 → 거위알 · 공작 → 공작 깃털. 새 동물마다 품종 도감이 따로 있어요(🚢). 들판·보통 경매·의뢰에는 나오지 않아요.
      <h3>🏛 동물 전시장 섬</h3>
      마을에 전시장을 지으면 <b>전시장 문</b>이 생겨요. 걸어서 지나가면 전시장 섬으로 가요. <b>안내대</b>(큐레이터 소라)를 탭해 내 동물을 울타리에 <b>전시</b>하고, 울타리마다 팻말·하얀 울타리·꽃·조명으로 <b>꾸며요</b>. 전시한 동물은 목장 자리를 차지하지 않고 언제든 데려와요.<br>
      귀한 색·무늬·능력·바다 건너 온 동물·혈통·옷·효과, 그리고 <b>여러 종류</b>를 전시할수록 <b>전시 점수</b>가 올라요. 점수가 오르면 칭호와 선물(로제트 · 별 조각상 · 별가루 · 황금 아치 · 은하수 별가루)을 받고, 구경 오는 마을 사람이 늘어요.
      <h3>🏘 마을 가게</h3>
      게시판 → 마을에서 기부로 지어요. <b>💐 꽃집</b>(튤립 화단·해바라기·꽃수레) · <b>☕ 카페</b>(귀한 야생 동물이 어디 있는지, 다음 수집가 경매·무역상 소문) · <b>🧵 옷 가게</b>(옷 가게에서만 파는 옷과 계절 신상) · <b>🗼 등대</b>(무역상이 귀한 색 동물을 한 마리 더) · <b>🎪 축제 광장</b>(기념일·주말 밤 불꽃놀이). 가게를 탭하면 열려요.
      <h3>✨ 특수 효과 · 📜 명가 혈통 (도감 → 내 동물 → ✨ 특별)</h3>
      <b>특수 효과</b>: 한 마리에 하나, 보기만 예쁜 효과예요. ${Object.values(ANIMAL_FX).map((f) => `${f.icon} ${f.name} ${(f.price / 10000).toLocaleString()}만`).join(' · ')}. 꾸미기 대회 점수가 조금 올라요.<br>
      <b>명가 혈통</b>(${(BLOODLINE.PRICE / 10000).toLocaleString()}만): 가문 이름을 지어 등록하면 그 동물의 <b>새끼와 손주에게 이름이 이어져요</b>. 경매에서 수집가들이 더 쳐주고, 전시 점수도 올라요.
      <b>가계도</b>(도감 → 📜 혈통): 가문마다 1대(창시자)부터 대대로 태어난 동물을 대수별로 봐요. 팔거나 보낸 동물도 기록은 흐리게 남아요.
      <h3>👑 최고급 수집가 경매</h3>
      7일마다 열리는 특별 경매 날에 수집가들이 두 마리를 더 내놓아요: <b>하트무늬</b> 동물(다른 데서는 안 나오는 아주 드문 무늬, 하트무늬끼리 짝지어야 새끼에게 드러나요)과, 겉은 수수해도 <b>전설·신화 돌연변이 색과 하트무늬를 숨긴</b> 동물. 값은 수백만~수천만 코인이에요.
      <h3>📊 수입 확인 (도감 → 수입)</h3>
      <b>도감 → 수입</b>에서 동물 한 마리·밭 한 칸이 하루에 버는 돈과 <b>내 목장 하루 예상 수입</b>을 봐요.
      <h3>건축 · 시설</h3>
      상점 → 사기 → <b>건축</b>에서 유리·문·반 블록·랜턴·화분을 살 수 있어요(문·반 블록·유리는 만들 수도 있어요). <b>문</b>은 탭하면 열리고 닫혀요. 닫힌 문은 동물이 못 지나가요. 랜턴은 밤에도 밝아요. 양털 2개로 <b>양털 블록</b>을 만들어요.<br>
      <b>시설</b> 탭: <b>스프링클러</b>(둘레 5×5 밭이 늘 젖음) · <b>자동 급식기</b>(먹이를 넣어 두면 둘레 ${8}칸 여물통을 채움) · <b>육아방</b>(둘레 새끼가 두 배 빨리 자람) · <b>생산물 수거함</b>(둘레 바닥에 떨어진 생산물을 모음) · <b>자동 수확기</b>(둘레 9×9칸 다 자란 작물을 거두어 모으고 다시 심음) · <b>가방 늘리기</b>(${BAG.STEP}칸씩, ${BAG.PRICES.length}단계).<br>
      범위가 있는 시설(스프링클러·급식기·육아방·수거함·자동 수확기)은 놓을 곳을 탭하면 <b>닿는 넓이가 선으로</b> 보여요. 같은 곳을 다시 탭하거나 <b>여기에 놓기</b>를 누르면 놓아요.<br>
      <b>농기계</b>(상점 → 사기, 코인이 3000개 모이면 생겨요): <b>경운기</b>(3×3) · <b>트랙터</b>(5×5) · <b>콤바인</b>(7×7) · <b>구름 농사선</b>(9×9). 들고 탭하면 <b>올라타서 운전</b>해요(뒤에서 보는 화면). 지나가는 자리를 거두고·갈고·물 주고·씨 뿌려요. 운전하면서 위 막대에서 <b>할 일</b>(거두기·갈기·물주기·심기, 여러 개 함께)과 <b>심을 씨앗</b>을 골라요. 씨앗이 '자동'이면 빈 밭엔 가방에서 처음 나오는 씨앗을, 거둔 자리엔 같은 작물을 심어요. 고른 것은 다음에 탈 때도 그대로예요. 운전하면서 <b>🔍+ / 🔍−</b> 단추, 마우스 휠, 두 손가락 벌리기·오므리기로 <b>시야를 가까이·멀리</b> 해요. 탈 때는 <b>일하기가 꺼져</b> 있어서 그냥 달리고, <b>일하기</b>(PC: F)를 켜야 일해요. 구름 농사선은 섬 사이 하늘을 날고, 땅에서 ${FLY.WORK}칸 안으로 내려가야 일해요.<br>
      상점에서 <b>여러 개</b>를 누르면 묶음 수를 고르거나 'n코인어치'를 적어 한꺼번에 살 수 있어요 (씨앗·블록처럼 많이 쌓이는 것만).
      <h3>목장개 · 장식</h3>
      상점 → 사기 → <b>개</b>(길들인 동물이 5마리가 되면 생겨요)에서 보더콜리·웰시코기·시바견·골든 리트리버를 사요. 들고 땅을 탭하면 나와서 따라다녀요(한 사람이 ${DOG.MAX}마리까지). 개를 탭하면 <b>쓰다듬기 · 따라오기 · 기다리기 · 동물 몰기</b>(둘레의 길들인 동물을 내 쪽으로 몰아와요, 보더콜리가 가장 넓게) · 이름 바꾸기 · 가방에 넣기. 가끔 씨앗·사과·네잎클로버 같은 걸 물어 와요.<br>
      <b>장식</b> 탭: 허수아비 · 꽃 아치(아래로 지나감) · 분수 · 풍차 · <b>황금 동상</b> · 무지개 동상 · <b>은하수 수정탑</b>. 놓을 곳을 탭하면 <b>반투명한 모습</b>이 보이고, <b>돌리기</b>(PC: Q)로 방향을 골라 같은 곳을 다시 탭하거나 <b>여기에 놓기</b>로 놓아요. 놓은 장식은 탭해도 돌지 않아요: 방향은 <b>놓을 때만</b> 고르고, 바꾸려면 캐서(돌려받아요) 다시 놓아요. <b>🏆 기념 트로피</b>는 기념 대회 1등 상품이에요 (행사마다 모양이 달라요). 큰 장식은 보이는 모습 어디를 눌러도 돼요.
      <h3>동물 꾸미기</h3>
      상점 → 사기 → <b>꾸미기</b>(길들인 동물이 3마리가 되면 생겨요)에서 옷과 장식을 사요. <b>머리</b>(밀짚모자 · 리본 · 꽃 화관 · 고깔모자 · 왕관), <b>목</b>(스카프 · 나비넥타이 · 방울 목걸이), <b>등</b>(망토 · 안장 · 작은 날개), <b>발</b>(장화 · 줄무늬 양말). 들고 <b>길들인 동물을 탭</b>하면 입혀요. 가방에서 옷을 고르면 입는 자리 · 물들이기 가능 여부 · 대회 상품인지 보여요. 자리마다 하나씩, 다른 것을 입히면 입던 것은 가방으로 돌아와요.<br>
      <b>도감 → 내 동물 → 꾸미기</b>: 입은 것마다 <b>색 12가지</b>를 공짜로 골라요(벗기면 색은 처음으로). 자리별 벗기기 · 모두 벗기기도 여기서. 동물을 팔거나 경매·주문으로 보내면 입던 것은 가방으로 돌아와요.
      <h3>하늘 배달 (게시판 → 주문 아래)</h3>
      하늘 높이 떠 있는 <b>작은 배달 섬</b>(멀리서 빛기둥이 보여요)으로 물건을 배달해요. 게시판에 늘 2개씩 걸리고, 끝낸 자리에는 다음 날 아침 새 배달이 와요. <b>구름 농사선</b>을 타고 날아가 필요한 물건을 가방에 넣은 채 섬 위에 내려앉으면(가까이 가면) 저절로 건네고 보상을 받아요(가끔 네잎클로버도). 농사선을 타면 나침반에 <b>☁ 표시</b>로 가장 가까운 배달 섬이 나와요(↑ 숫자는 몇 칸 더 올라가야 하는지).<br>
      <h3>도감·대회 보상</h3>
      도감 → 품종 도감 맨 위 <b>🏆 도감·대회 보상</b>에서 모은 정도를 봐요. 다 모으면 한 번만 받아요: 품종 하나의 색을 모두 모으면 500코인과 네잎클로버, <b>품종 도감 완성</b> → ★도감 황금 트로피, <b>물고기 도감 완성</b>(낡은 장화까지) → ★황금 잉어 분수, <b>꾸미기 대회의 모든 주제에서 1등</b> → ★별빛 무대. ★ 장식은 돈으로 살 수 없고 팔 수도 없어요. 같이하기에서는 들어와 있는 모두가 받아요.<br>
      <h3>목장 백업 (메뉴 → 백업)</h3>
      <b>백업 파일 만들기</b>를 누르면 목장 전체가 파일 하나로 저장돼요(앱: 파일 › Documents › 구름섬 목장 › 백업, 앱을 지워도 남아요). 폰을 바꿀 때는 이 파일을 새 폰으로 보내 두고, 새 폰에서 <b>백업 파일 골라서 불러오기</b>로 열어요. 불러오면 지금 목장이 바뀌니 먼저 백업해 두세요. 같이하기 세계는 방장 폰에서 백업하고, 불러오기는 혼자 하기에서만 돼요.<br>
      <h3>꾸미기 대회 (게시판 → 대회)</h3>
      ${FASHION.EVERY}일마다 ${FASHION.DAYS}일 동안 열리는 이벤트예요. 열리면 알림이 떠요. 매번 <b>주제</b>(여름 바닷가 · 왕실 무도회 · 생일 잔치 · 겨울 눈꽃 · 봄 소풍 · 천사의 정원 · 목장 일꾼)가 정해지고, 주제에 <b>어울리는 옷</b>을 여러 자리에 입히고 <b>어울리는 색</b>으로 물들일수록 점수가 높아요. 동물의 색이 주제와 어울리면 조금 더. 안 어울리는 옷은 점수가 깎여요. 참가비 없이 한 번 나갈 수 있어요.<br>
      <b>1등 상품</b>은 주제마다 다른, 돈으로 살 수 없는 장식이에요: 수박 모자 · 별빛 왕관 · 풍선 다발 · 눈꽃 망토 · 나비 날개 · 천사의 후광 · 황금 장화. 이길수록 다른 목장도 더 잘 꾸며 와요. 상품은 섬 밖으로 떨어져도 처음 자리로 돌아와요.
      <h3>마을 건물 옮기기</h3>
      <b>상점 · 게시판 · 경매장</b>도 길게 눌러 캐면 가방에 들어오고, 원하는 곳에 놓아 옮길 수 있어요. 건물 옆에 블록을 붙이려면 웅크리고 탭하세요. 잃어버려도(어디에도 없으면) 다음 날 아침 마을 사람들이 다시 놓아 줘요.<br>
      <h3>낚시 · 요리</h3>
      <b>낚싯대</b>(상점)를 들고 물을 탭하면 찌를 던져요. 찌가 잠기고 <b>!</b>가 뜨면 얼른 탭! 메기·별빛 물고기는 <b>밤</b>에만, 무지개송어는 <b>비</b> 올 때만, 황금잉어는 아주 드물게 낚여요. <b>계절 물고기</b>: 봄 쏘가리·벚꽃 송어 · 여름 은어·장어(밤) · 가을 연어·단풍 잉어 · 겨울 빙어·얼음 송어. 도감 → 물고기에서 낚은 것을 봐요.<br>
      <b>얼음낚시</b>(겨울): 연못이 얼어 위를 걸을 수 있어요. 낚싯대로 얼음을 탭하면 <b>구멍</b>을 뚫고, 한 번 더 탭하면 구멍으로 찌를 내려요. 겨울 물고기가 더 잘 물고, 얼음낚시로만 <b>산천어</b>가 낚여요. 구멍은 하루 뒤 다시 얼어요.<br>
      <b>조리대</b>(상점, 또는 판자 6 + 돌 3)를 놓고 탭하면 요리해요. 요리는 재료보다 조금 비싸게 팔리고, 들고 탭하면 먹어요: <b>낚시 기운</b>(입질이 빠르고 귀한 물고기가 잘 낚임 — 생선구이·매운탕) · <b>빠른 걸음</b>(당근 수프·오믈렛). 남은 시간은 왼쪽 위에 보여요.
      <h3>감정 표현</h3>
      오른쪽 위 <b>표현</b>(PC: V 다음 1~9 · 0 · - · =)에서 손 흔들기·박수·하트·춤·웃음·놀람·궁금·잘 자와 포즈(브이·만세·인사·앉기)를 골라요. 같이하기에서는 모두에게 보이고, 가까운 길들인 동물이 반가워해요.<br>
      <b>기념사진</b>: 표현 창에서 <b>기념사진</b>을 누르고(PC: V 다음 P) 표현이나 포즈를 고르면(PC: N은 표현 없이), 사진기가 앞에서 나를 비추고 셋·둘·하나 뒤 그 모습을 찍어요. 찍은 사진에 <b>테두리</b>(띠·없음·나무·구름·꽃·즉석 사진)와 <b>날짜 도장</b>을 고를 수 있어요. <b>폰에 저장</b>을 누르면 휴대폰은 사진 앱의 「구름섬 목장」 폴더에, PC는 내려받기 폴더에 저장돼요.<br>
      <b>사진첩</b>(도감 → 사진첩): 찍은 사진이 저절로 모여요(${ALBUM_MAX}장까지, 이 기기에만). 크게 보고, 테두리를 바꾸고, 폰에 저장하거나 지울 수 있어요. <b>다시 찍기</b>를 누르면 방금 사진은 사진첩에서 빠져요.
      <h3>같이하기: 물건 주기</h3>
      <b>가방 → 주기</b>에서 받을 사람을 고르고, 가방의 물건을 골라 1개·10개·모두를 주거나 코인(100·1,000·10,000)을 줘요. 받는 사람의 가방에 자리가 없으면 들어가는 만큼만 가요. 받은 사람에게는 🎁 알림이 떠요.
      <h3>소리</h3>
      잔잔한 음악이 가끔 흐르고(밤에는 더 느리고 조용하게), 낮에는 새소리, 밤에는 풀벌레 소리, 비 오는 날은 빗소리가 들려요. 설정에서 <b>효과음 · 음악 · 자연 소리</b> 크기를 따로 맞춰요.
      <h3>구름마을 (게시판 → 마을)</h3>
      코인을 기부해 마을 건물을 지어요. 다 지으면 상점 옆에 생기고, 탭해서 열어요.<br>
      <b>경매장 섬</b>: <b>경매장 문</b>을 걸어서 지나가면 경매장 섬으로 순간 이동해요 (탭해서는 가지 않아요). 문 위 간판에 경매 중인 동물 수와 다음 마감까지 남은 시간이 떠요. 울타리 안에 오늘 경매에 나온 동물이 있고, 머리 위에 이름과 지금 값이 떠요. 동물을 탭하면 그 동물의 경매가 열려요. 가운데 <b>경매대</b>(경매사 두리)를 탭하면 의뢰·출품, 뒤쪽 <b>구름 문</b>을 걸어서 지나가면 집(경매장 문 앞)으로 돌아와요. 섬에는 값을 부르는 마을 사람 7명이 돌아다녀요. 누가 값을 부르면 그 동물 울타리 앞으로 가서 손을 들고 외쳐요.<br>
      <b>경매장</b>: 매일 아침 6시에 동물이 올라오고 정해진 시각에 마감해요. 가장 높은 값을 부른 사람이 가져가요. 다른 사람이 더 부르면 맡긴 돈은 돌려받아요. <b>자동 입찰</b>을 정해 두면 그 값까지 알아서 불러요. 숨은 유전자를 알 수 없는 '수수께끼' 동물도 있어요. ${AUCTION.SPECIAL_DAYS}일마다 황금 이상만 나오는 특별 경매가 열려요.<br>
      · <b>의뢰</b>: 원하는 겉모습(과 능력)의 동물을 의뢰비를 내고 맡기면 며칠 뒤 경매에 올라와요. · <b>출품</b>: 내 동물을 최저가를 정해 올려요. 팔리면 수수료(${Math.round(AUCTION.FEE * 100)}%)를 떼요. 시작가와 마을 사람들이 부르는 값에는 <b>숨은 유전자</b>의 값도 들어가요(수수께끼 동물은 빼고).<br>
      <b>섬 넓히기</b>: 섬 가장자리 옆면에 <b>흙</b>을 붙여 놓으면 땅이 넓어져요. 풀 옆에 놓은 흙은 시간이 지나면 풀이 돼요. 흙은 상점 → 건축에서 16개씩 사요. 세계는 고향섬에서 사방으로 약 250칸까지 넓힐 수 있어요.<br>
      <b>방앗간</b>은 0.20에서, <b>사료 · 케이크</b>는 0.21에서 없어졌어요.<br>
      <h3>유전과 품종 개량</h3>
      동물마다 <b>색·무늬 유전자 두 개</b>와 <b>크기·생산량·온순함</b> 수치가 있어요. 새끼는 부모에게서 하나씩 물려받아요.<br>
      겉으로 안 보이는 <b>숨은 유전자</b>도 있어요. 숨은 돌연변이 색은 그 색으로 빛나는 글씨로, 흔한 것은 회색 글씨로 보여요. 이름 옆 겉모습 색도 돌연변이면 그 색으로 빛나요. 그림으로 된 설명은 <b>도감 → 유전 안내</b>에 있어요. 같은 숨은 유전자를 가진 두 마리를 짝지으면 4마리 중 1마리꼴로 그 모습이 나와요.<br>
      희귀도: ${rarityHTML()} 은하수는 희귀 동물(황금 이상)끼리 짝지을 때만 생겨요.<br>
      <b>네잎클로버</b> 얻는 법: 길들인 <b>토끼</b>가 가끔 찾아 와요(황금 토끼는 황금 네잎클로버) · 게시판 <b>동물 수집가</b> 주문 보상 · <b>품평회</b> 1~2등 상품 · 몇몇 <b>목표</b> 보상. · <b>가방 → 만들기 → 클로버 교환</b>에서 클로버 ${CLOVER_COST}개로 네잎클로버 1개.<br>
      <b>색 네잎클로버</b>(황금·무지개·별빛·은하수): 그 색 <b>토끼</b>만 찾아 와요. 먹이면 네잎클로버보다 돌연변이가 더 잘 생기고, 귀한 클로버일수록 <b>더 희귀한 색</b>이 잘 나와요. 돌연변이는 부모에게 물려받은 귀한 색을 더 흔한 색으로 바꾸지 않아요. 정확한 확률은 <b>도감 → 유전 안내</b>의 확률표에 있어요.<br>
      먹이에 따라 새끼가 달라져요: <b>클로버</b> → 돌연변이가 잘 생김 · <b>네잎클로버</b> → 돌연변이가 아주 잘 생김 · <b>당근</b> → 몸집이 커짐 · <b>밀</b> → 생산량이 늘어남. 희귀 동물끼리 짝지으면 더 희귀한 돌연변이가 잘 나와요.<br>
      생산량이 높을수록 생산물이 많이, 자주 나와요. 희귀 색 동물의 생산물은 아주 비싸게 팔려요.
      <h3>날짜 · 계절 · 기념일</h3>
      게임 하루(10분)가 달력 하루예요. 새 목장은 오늘 실제 날짜에서 시작하고, 위 시계에 계절·날짜·요일이 보여요. 계절은 달력을 따라요: 3~5월 🌸봄 · 6~8월 ☀️여름 · 9~11월 🍁가을 · 12~2월 ❄️겨울. 계절마다 풀과 잎 색이 바뀌고, 겨울에는 비 대신 눈이 와요.<br>
      <b>작물 빠르기</b>: 봄 1.15배 · 여름 1배 · 가을 1.25배 · 겨울 0.6배. 지붕(블록) 아래 밭은 계절을 타지 않아요.<br>
      <b>기념일</b>: 설날 · 밸런타인데이 · 벚꽃 축제 · 어린이날 · 여름 축제 · 추석 · 핼러윈 · 크리스마스에는 아침에 선물이 와요 (한 해에 한 번, 같이하기에서는 모두에게).<br>
      <b>계절 물건</b>: 상점 → 사기 → 장식·꾸미기 맨 위에 그 계절에만 파는 장식과 옷이 있어요 (벚나무, 파라솔, 호박 등불, 단풍나무, 눈사람, 크리스마스 트리, 마녀 모자, 산타 모자).<br>
      <b>남은 시간</b>: 번식 대기·자라기·요리 기운은 게임 시간으로 보여요 (게임 1시간 = 실제 25초). 자고 일어나면 그만큼 지나 있어요.<br>
      <h3>날씨 · 풀</h3>
      가끔 비가 와요. 비가 오면 하늘이 뚫린 밭은 저절로 젖어요. 풀 옆에 놓은 흙은 시간이 지나면 풀이 돼요.
      <h3>섬</h3>
      고향섬 둘레에 <b>초원섬(동쪽, 양)</b>, <b>숲섬(북쪽, 소·야생 당근)</b>, <b>바위섬(남서쪽, 닭)</b>, <b>과수원섬(북동쪽, 돼지·사과나무)</b>, <b>연못섬(남쪽, 오리)</b>, <b>언덕섬(서쪽, 토끼·야생 당근)</b>이 떠 있어요. 블록으로 다리를 놓아 건너가세요. 언덕섬 가는 길에는 징검돌이 있어요.<br>
      떨어져도 고향섬에서 다시 시작해요. 가진 물건은 그대로예요.
    </div>`;
    // 0.16: 주제마다 접어 두고, 처음 하는 법만 펼쳐 둔다
    const help = body.querySelector('.help');
    const nodes = [...help.childNodes];
    help.innerHTML = `<details open><summary>처음 하는 법</summary>
      ① 괭이로 풀밭을 갈고 씨앗을 심은 뒤 물뿌리개로 물을 줘요. 다 자라면 탭해서 거둬요.<br>
      ② 야생 동물에게 좋아하는 먹이를 주면 길들여져요 (닭은 밀 씨앗, 양은 클로버, 소·토끼는 당근).<br>
      ③ 달걀·우유·양털·작물·남는 씨앗은 <b>상점 → 팔기</b>에서 팔고, 같은 곳 <b>사기</b>에서 씨앗과 물건을 사요.<br>
      ④ 길들인 동물 둘이 가까이 있으면 새끼를 낳아요. 드물게 <b>돌연변이 색</b>이 나와요.<br>
      ⑤ 게시판의 주문과 대회로 코인을 벌어요. 하다 보면 새 물건과 대회가 하나씩 열려요.<br>
      창마다 제목 옆 <b>?</b>를 누르면 그 창에 대한 짧은 설명이 나와요.</details>`;
    let cur = null;
    for (const n of nodes) {
      if (n.nodeName === 'H3') { cur = document.createElement('details'); cur.innerHTML = `<summary>${n.innerHTML}</summary>`; help.appendChild(cur); }
      else (cur || help).appendChild(n);
    }
  }
}

// 테두리 고르기 단추 + 날짜 도장 (사진 보기 창, 사진첩에서 함께 쓴다)
function frameButtons(el, frame, stamp, pick) {
  el.innerHTML = '';
  for (const f of FRAMES) {
    const b = document.createElement('button');
    b.className = 'px-btn small' + (f.id === frame ? ' on' : ''); b.textContent = f.n; b.dataset.frame = f.id;
    b.addEventListener('click', () => pick(f.id, null));
    el.appendChild(b);
  }
  const st = document.createElement('button');
  st.className = 'px-btn small stamp' + (stamp ? ' on' : ''); st.textContent = stamp ? '날짜 도장 ✓' : '날짜 도장'; st.dataset.frame = 'stamp';
  st.addEventListener('click', () => pick(null, !stamp));
  el.appendChild(st);
}

// 상점에서 '여러 개'로 살 수 있는 것: 한 칸에 16개 이상 쌓이는 것
export const bulkOK = (e) => ITEMS[e.id].stack >= 16;

// 네잎클로버 확률표: 먹은 부모 수에 따른 새끼 돌연변이 확률과, 돌연변이가 생길 때 나오는 색의 비율
export function cloverTableHTML() {
  const ids = Object.keys(CLOVER4);
  const cols = MUTANTS.map((m) => m.k);
  const p = (v) => (v > 0 && v < 10 ? (Math.round(v * 10) / 10) : Math.round(v)) + '%';
  const rows = ids.map((id) => {
    const o = mutOdds('chicken', false, CLOVER4[id].odds);
    return `<tr><th>${esc(ITEMS[id].name)}</th><td>${p(cloverChance(id, 1) * 100)}</td><td>${p(cloverChance(id, 2) * 100)}</td>${cols.map((k) => `<td>${o[k] ? p(o[k]) : '-'}</td>`).join('')}</tr>`;
  }).join('');
  return `<div class="ctab-wrap"><table class="gpun ctab"><tr><th rowspan="2">먹이</th><th colspan="2">새끼 돌연변이</th><th colspan="${cols.length}">나오는 색</th></tr>
    <tr><th>한 부모</th><th>두 부모</th>${cols.map((k) => `<th><span class="gm gm-${k}">${MUTANT[k].n}</span></th>`).join('')}</tr>${rows}</table></div>
    <div class="dim">아무것도 안 먹이면 새끼 돌연변이 ${p(babyMutChance(1) * 100)}예요. 두 부모가 서로 다른 네잎클로버를 먹으면 확률은 더해지고, 색은 더 귀한 클로버를 따라요. 희귀 동물(황금 이상)끼리 짝지으면 클로버 없이도 더 희귀한 색이 잘 나오고, 그쪽이 더 좋으면 그걸 써요. 돌연변이는 이미 가진 귀한 색을 더 흔한 색으로 바꾸지 않아요.</div>`;
}

// 희귀도 설명 (돌연변이 목록에서)
function rarityHTML() {
  const names = (r) => MUTANTS.filter((m) => m.rare === r).map((m) => `<span class="gm gm-${m.k}">${m.n}</span>`).join('·');
  return `★ 귀함(야생의 숨은 유전자) · ★★ 희귀 ${names(2)} · ★★★ 아주 희귀 ${names(3)} · ★★★★ 전설 ${names(4)} · ★★★★★ 신화 ${names(5)}. 희귀 이상은 돌연변이로 생겨요.`;
}

// 남은 시간 (게임 시계로)
function leftText(sec) {
  if (sec <= 0) return '마감 중';
  const h = (sec / TIME.DAY) * 24;
  if (h < 1) return '곧 마감!';
  return `마감까지 약 ${Math.round(h)}시간`;
}

function describe(id) {
  const it = ITEMS[id];
  if (it.desc) return it.desc;
  if (it.kind === 'block') return '놓을 수 있는 블록';
  if (it.kind === 'seed') return '밭에 심을 수 있어요' + (it.food ? ' · 먹이로도 써요' : '');
  if (it.kind === 'food') return '동물 먹이';
  if (it.kind === 'fish') return '상점에서 팔거나 조리대에서 요리해요';
  return '상점에서 팔 수 있어요';
}
export { esc, LOCI };
