// 아이템 정의
import { B, EV_TROPHY } from './blocks.js';
import { MUTANTS } from './mutants.js';
import { cloverOddsText } from './genetics.js';
import { WEAR, WEAR_SLOTS } from './wear.js';
import { FISH, DISHES } from './fishing.js';
import { SEASON_CROPS, SEASONS, EVENTS } from './season.js';
import { j } from './util.js';
import { REMOVED_ITEMS } from './config.js';

// kind: tool | block | seed | food | product | fish | dish | dog
// block: 놓을 때의 블록   crop: 심었을 때 자라는 작물   food: 먹이로 쓸 수 있는가
export const ITEMS = {
  hoe:        { name: '괭이', kind: 'tool', stack: 1, desc: '풀이나 흙을 갈아 밭을 만듭니다.' },
  can:        { name: '물뿌리개', kind: 'tool', stack: 1, desc: '밭에 물을 줍니다. 젖은 밭에서만 작물이 자랍니다.' },
  shears:     { name: '가위', kind: 'tool', stack: 1, desc: '털이 자란 양의 털을 깎습니다.' },
  bucket:     { name: '양동이', kind: 'tool', stack: 1, desc: '소의 젖을 짭니다.' },
  fishing_rod:{ name: '낚싯대', kind: 'tool', stack: 1, desc: '들고 물을 탭하면 찌를 던져요. 찌가 쑥 잠기고 「!」가 뜨면 얼른 탭해서 낚아요. 밤·비 오는 날에만 낚이는 물고기도 있어요.' },
  nametag:    { name: '이름표', kind: 'tool', stack: 16, desc: '길들인 동물에게 쓰면 이름을 새로 지어 줄 수 있어요. 한 번 쓰면 없어져요.' },

  dirt:       { name: '흙', kind: 'block', block: B.DIRT, desc: '섬을 넓히거나 다리를 놓을 때 써요. 괭이로 갈면 밭이 돼요.' },
  stone:      { name: '돌', kind: 'block', block: B.STONE, desc: '돌 4개로 돌벽돌 4개를 만들어요. 조리대 재료이기도 해요.' },
  sand:       { name: '모래', kind: 'block', block: B.SAND, desc: '모래 3개로 유리 2개를 만들어요.' },
  log:        { name: '통나무', kind: 'block', block: B.LOG, desc: '통나무 1개로 판자 4개를 만들어요. 나무를 부수면 나와요.' },
  planks:     { name: '판자', kind: 'block', block: B.PLANKS, desc: '울타리·여물통·상자·침대·문 같은 것을 만드는 기본 재료예요.' },
  fence:      { name: '울타리', kind: 'block', block: B.FENCE, desc: '동물이 넘지 못해요. 목장 둘레에 둘러 주세요.' },
  stone_brick:{ name: '돌벽돌', kind: 'block', block: B.BRICK, desc: '튼튼해 보이는 돌 블록이에요. 집이나 길을 지을 때 써요.' },
  trough:     { name: '여물통', kind: 'block', block: B.TROUGH, stack: 16, desc: '먹이를 들고 탭하면 넣을 수 있어요. 근처의 길들인 동물이 배고플 때 와서 먹어요.' },
  bed:        { name: '침대', kind: 'block', block: B.BED, stack: 1, desc: '밤에 탭하면 아침까지 잡니다. 떨어지면 침대에서 다시 시작해요.' },
  kitchen:    { name: '조리대', kind: 'block', block: B.KITCHEN, stack: 4, desc: '놓고 탭하면 요리를 해요. 물고기·달걀·우유·당근으로 비싸게 팔리는 요리와 먹으면 기운이 나는 요리를 만들어요.' },
  chest:      { name: '상자', kind: 'block', block: B.CHEST, stack: 16, desc: '놓고 탭하면 물건을 27칸까지 넣어 둘 수 있어요. 캐면 안에 든 물건도 함께 돌려받아요.' },
  // 건축·장식
  glass:      { name: '유리', kind: 'block', block: B.GLASS, desc: '속이 비쳐 보이는 블록이에요. 창문을 만들어 보세요.' },
  door:       { name: '문', kind: 'block', block: B.DOOR, stack: 16, desc: '두 칸 높이 문이에요. 탭하면 열리고 닫혀요. 닫힌 문은 동물이 지나가지 못해요.' },
  slab_stone: { name: '돌 반 블록', kind: 'block', block: B.SLAB_STONE, desc: '반 칸 높이 블록. 계단이나 낮은 담을 만들 때 좋아요.' },
  slab_planks:{ name: '판자 반 블록', kind: 'block', block: B.SLAB_PLANKS, desc: '반 칸 높이 블록. 계단이나 낮은 담을 만들 때 좋아요.' },
  lantern:    { name: '랜턴', kind: 'block', block: B.LANTERN, desc: '밤에도 환하게 빛나요.' },
  pot:        { name: '화분', kind: 'block', block: B.POT, desc: '꽃이 핀 작은 화분이에요.' },
  // 시설
  sprinkler:  { name: '스프링클러', kind: 'block', block: B.SPRINKLER, stack: 16, desc: '둘레 5×5칸의 밭을 늘 젖게 해 줘요. 밭과 같은 높이나 한 칸 위에 놓으세요.' },
  feeder:     { name: '자동 급식기', kind: 'block', block: B.FEEDER, stack: 4, desc: '탭해서 먹이를 넣어 두면 둘레 8칸 안의 여물통을 알아서 채워요.' },
  nursery:    { name: '육아방', kind: 'block', block: B.NURSERY, stack: 4, desc: '둘레 8칸 안의 새끼가 두 배 빨리 자라요.' },
  collector:  { name: '생산물 수거함', kind: 'block', block: B.COLLECTOR, stack: 4, desc: '둘레 7칸 안 바닥에 떨어진 달걀·송로버섯 같은 생산물을 모아 둬요. 탭해서 꺼내요.' },
  harvester:  { name: '자동 수확기', kind: 'block', block: B.HARVESTER, stack: 4, desc: '둘레 9×9칸의 다 자란 작물을 저절로 거두어 안에 모아 둬요. 안에 씨앗을 넣어 두면 거둔 자리에 다시 심어요.' },
  // 농기계: 한 번 탭으로 넓은 밭을 갈고, 물 주고, 씨 뿌리고, 거둔다 (area: 둘레 칸 수)
  scarecrow:  { name: '허수아비', kind: 'block', block: B.SCARECROW, stack: 1, desc: '밭을 지키는 밀짚모자 허수아비.' },
  arch:       { name: '꽃 아치', kind: 'block', block: B.ARCH, stack: 1, desc: '꽃이 핀 아치. 아래로 지나갈 수 있어요. 옆에 울타리가 있으면 울타리를 따라 서요.' },
  fountain:   { name: '분수', kind: 'block', block: B.FOUNTAIN, stack: 1, desc: '물줄기가 퐁퐁 솟는 돌 분수.' },
  windmill:   { name: '풍차', kind: 'block', block: B.WINDMILL, stack: 1, desc: '날개가 빙글빙글 도는 커다란 풍차.' },
  statue_gold:    { name: '황금 동상', kind: 'block', block: B.STATUE_GOLD, stack: 1, desc: '번쩍이는 황금 양 동상. 부자 목장의 자랑!' },
  statue_rainbow: { name: '무지개 동상', kind: 'block', block: B.STATUE_RAINBOW, stack: 1, desc: '빛깔이 흐르는 무지개 소 동상.' },
  event_trophy:  { name: '기념 트로피', kind: 'block', block: B.EVENT_TROPHY, stack: 1, unique: true, desc: '기념일 대회에서 1등을 하면 받는 트로피. 받침에 행사 리본이 달려 있어요. 돈으로 살 수 없어요.' },
  // 0.24: 명예 메달 (주문·하늘 배달·대회에서 받아 게시판 → 메달에서 돈으로 못 사는 것과 바꾼다)
  medal:         { name: '명예 메달', kind: 'token', stack: 999, desc: '주문·하늘 배달·대회에서 받는 메달. 게시판 → 메달에서 돈으로 살 수 없는 물건과 바꿔요. 팔 수 없어요.' },
  star_dust:     { name: '행운의 별가루', kind: 'dust', luck: 1, stack: 16, desc: '들고 다 자란 내 동물을 탭해 뿌려요. 그 동물이 다음에 낳는 새끼에게 돌연변이가 아주 잘 생기고, 더 희귀한 색이 잘 나와요. (한 번 쓰면 사라져요)' },
  galaxy_dust:   { name: '은하수 별가루', kind: 'dust', luck: 2, stack: 16, desc: '들고 다 자란 내 동물을 탭해 뿌려요. 그 동물이 다음에 낳는 새끼는 반드시 돌연변이 색으로 태어나요 (드물게 은하수도!).' },
  honor_monument:{ name: '명예의 기념비', kind: 'block', block: B.HONOR, stack: 1, unique: true, desc: '명예 메달 60개로 받는 황금 메달 기념비. 돈으로 살 수 없어요.' },
  hall_of_fame:  { name: '명예의 전당', kind: 'block', block: B.HALL_OF_FAME, stack: 1, unique: true, desc: '명예 메달 150개로 받는 작은 신전. 금빛 지붕 아래 트로피가 빛나요. 돈으로 살 수 없어요.' },
  dex_trophy:    { name: '도감 황금 트로피', kind: 'block', block: B.DEX_TROPHY, stack: 1, unique: true, desc: '품종 도감을 모두 채운 목장만 받는 황금 트로피. 돈으로 살 수 없어요.' },
  fish_fountain: { name: '황금 잉어 분수', kind: 'block', block: B.FISH_FOUNTAIN, stack: 1, unique: true, desc: '물고기 도감을 모두 채우면 받는 분수. 황금 잉어가 물을 뿜어요. 돈으로 살 수 없어요.' },
  star_stage:    { name: '별빛 무대', kind: 'block', block: B.STAR_STAGE, stack: 1, unique: true, desc: '꾸미기 대회의 모든 주제에서 1등을 하면 받는 무대. 별이 돌고 조명이 반짝여요. 돈으로 살 수 없어요.' },
  // 0.20: 계절 장식 (그 계절에만 상점에서 팔고, 행사 날 선물로도 받는다)
  cherry_tree:     { name: '벚꽃나무', kind: 'block', block: B.CHERRY_TREE, stack: 1, season: 'spring', desc: '봄 한정. 분홍 꽃잎이 살랑살랑 떨어지는 벚꽃나무.' },
  parasol:         { name: '비치 파라솔', kind: 'block', block: B.PARASOL, stack: 1, season: 'summer', desc: '여름 한정. 줄무늬 파라솔과 비치 의자.' },
  pumpkin_lantern: { name: '호박 등불', kind: 'block', block: B.PUMPKIN_LANTERN, stack: 1, season: 'autumn', desc: '가을 한정. 밤이면 눈과 입이 빛나는 호박 등불.' },
  maple_tree:      { name: '단풍나무', kind: 'block', block: B.MAPLE_TREE, stack: 1, season: 'autumn', desc: '가을 한정. 빨갛고 노랗게 물든 단풍나무.' },
  snowman:         { name: '눈사람', kind: 'block', block: B.SNOWMAN, stack: 1, season: 'winter', desc: '겨울 한정. 당근 코에 목도리를 두른 눈사람.' },
  xmas_tree:       { name: '크리스마스 트리', kind: 'block', block: B.XMAS_TREE, stack: 1, season: 'winter', desc: '겨울 한정. 꼬마전구가 반짝이는 트리. 꼭대기에 별이 빛나요.' },
  crystal:    { name: '은하수 수정탑', kind: 'block', block: B.CRYSTAL, stack: 1, desc: '밤에도 빛나며 떠서 도는 은하수 수정. 가장 귀한 장식.' },
  dog_collie: { name: '보더콜리', kind: 'dog', stack: 1, desc: '똑똑한 양치기개. 둘레 32칸의 길들인 동물을 몰아와요. 땅을 탭하면 나와요.' },
  dog_corgi:  { name: '웰시코기', kind: 'dog', stack: 1, desc: '짧은 다리로 열심히 뛰는 목장개. 땅을 탭하면 나와요.' },
  dog_shiba:  { name: '시바견', kind: 'dog', stack: 1, desc: '꼬리가 말린 씩씩한 개. 땅을 탭하면 나와요.' },
  dog_golden: { name: '골든 리트리버', kind: 'dog', stack: 1, desc: '물어 오기를 좋아하는 다정한 개. 땅을 탭하면 나와요.' },
  tiller:     { name: '경운기', kind: 'tool', stack: 1, area: 1, desc: '올라타서 운전해요. 지나가는 자리 3×3칸의 풀밭은 갈고, 마른 밭엔 물을 주고, 빈 밭엔 가방의 씨앗을 심고, 다 자란 작물은 거두어 다시 심어요.' },
  tractor:    { name: '트랙터', kind: 'tool', stack: 1, area: 2, desc: '올라타서 운전해요. 지나가는 자리 5×5칸을 갈고·물 주고·씨 뿌리고·거둬요.' },
  combine:    { name: '콤바인', kind: 'tool', stack: 1, area: 3, desc: '올라타서 운전해요. 지나가는 자리 7×7칸을 갈고·물 주고·씨 뿌리고·거둬요. 앞의 얼레가 빙빙 돌아요.' },
  skyfarmer:  { name: '구름 농사선', kind: 'tool', stack: 1, area: 4, desc: '하늘을 나는 꿈의 농기계. 섬과 섬 사이를 날아 건너고, 지나가는 자리 9×9칸을 갈고, 물 주고, 심고, 거둬요.' },
  // 마을 건물 (0.14): 캐서 옮길 수 있다. 하나뿐이라 팔 수 없다
  shipbox:    { name: '상점', kind: 'block', block: B.SHIPBOX, stack: 1, desc: '상점 주인 하나가 물건을 사고팔아요. 원하는 곳에 놓아 옮겨요.' },
  board:      { name: '게시판', kind: 'block', block: B.BOARD, stack: 1, desc: '주문·품평회·꾸미기 대회·마을이 있는 게시판. 원하는 곳에 놓아 옮겨요.' },
  auction_hall: { name: '경매장', kind: 'block', block: B.AUCTION, stack: 1, desc: '동물을 사고파는 경매장. 원하는 곳에 놓아 옮겨요.' },
  // 0.26 마을 가게 (기부로 짓는다. 캐서 옮길 수 있다)
  florist_shop: { name: '꽃집', kind: 'block', block: B.FLORIST, stack: 1, desc: '꽃 장식을 파는 꽃집. 원하는 곳에 놓아 옮겨요.' },
  cafe_shop:  { name: '카페', kind: 'block', block: B.CAFE, stack: 1, desc: '마을 사람들이 귀한 동물 소문을 나누는 카페. 원하는 곳에 놓아 옮겨요.' },
  tailor_shop: { name: '옷 가게', kind: 'block', block: B.TAILOR, stack: 1, desc: '동물 옷 신상을 파는 옷 가게. 원하는 곳에 놓아 옮겨요.' },
  expo_hall:  { name: '동물 전시장 문', kind: 'block', block: B.EXPO, stack: 1, desc: '걸어서 지나가면 동물 전시장 섬으로 가요. 원하는 곳에 놓아 옮겨요.' },
  lighthouse: { name: '등대', kind: 'block', block: B.LIGHTHOUSE, stack: 1, desc: '밤바다를 비추는 등대. 원하는 곳에 놓아 옮겨요.' },
  plaza:      { name: '축제 광장', kind: 'block', block: B.PLAZA, stack: 1, desc: '마을 사람들이 모이는 광장. 기념일·주말 밤에는 불꽃놀이가 열려요. 원하는 곳에 놓아 옮겨요.' },
  // 0.26 꽃집 장식 · 전시장 보상
  tulip_bed:  { name: '튤립 화단', kind: 'block', block: B.TULIP_BED, stack: 16, desc: '꽃집에서 파는 알록달록 튤립 화단.' },
  sunflower:  { name: '해바라기', kind: 'block', block: B.SUNFLOWER, stack: 16, desc: '꽃집에서 파는 키 큰 해바라기. 바람에 살랑여요.' },
  flower_cart:{ name: '꽃수레', kind: 'block', block: B.FLOWER_CART, stack: 1, desc: '꽃집에서 파는, 꽃을 가득 실은 수레.' },
  expo_statue:{ name: '전시장 별 조각상', kind: 'block', block: B.EXPO_STATUE, stack: 1, unique: true, desc: '동물 전시장이 「마을 명소」가 되면 받는 별 조각상. 돈으로 살 수 없어요.' },
  expo_arch:  { name: '전시장 황금 아치', kind: 'block', block: B.EXPO_ARCH, stack: 1, unique: true, desc: '동물 전시장이 「전국 명소」가 되면 받는 황금 아치. 지나갈 수 있어요. 돈으로 살 수 없어요.' },
  mill_house: { name: '방앗간', kind: 'block', block: B.MILL, stack: 1, desc: '0.20에서 없어진 방앗간이에요.' },

  seed_wheat: { name: '밀 씨앗', kind: 'seed', crop: 'wheat', food: true, desc: '밭에 심으면 밀이 자라요. 닭은 이걸로 길들이고, 오리도 좋아해요.' },
  seed_clover:{ name: '클로버 씨앗', kind: 'seed', crop: 'clover', desc: '밭에 심으면 클로버가 자라요. 양을 길들이는 먹이예요.' },
  carrot:     { name: '당근', kind: 'seed', crop: 'carrot', food: true, sell: true, desc: '소와 토끼를 길들여요. 양·돼지도 좋아하고, 밭에 심으면 다시 자라요.' },
  wheat:      { name: '밀', kind: 'food', food: true, sell: true, desc: '닭·양·소·돼지의 먹이예요. 3개로 빵을 만들어요.' },
  clover:     { name: '클로버', kind: 'food', food: true, sell: true, desc: '양을 길들여요. 닭·소·토끼·오리도 좋아해요. 6개로 네잎클로버를 바꿔요.' },
  apple:      { name: '사과', kind: 'food', food: true, sell: true, desc: '나뭇잎을 캐면 가끔 나와요. 돼지가 좋아해요.' },
  bread:      { name: '빵', kind: 'food', food: true, sell: true, desc: '밀 3개로 만들어요. 오리를 길들일 수 있어요.' },

  wool_w:     { name: '흰 양털', kind: 'product', sell: true, desc: '양에게서 깎은 털이에요. 2개로 양털 블록, 3개로 침대를 만들어요.' },
  wool_k:     { name: '검은 양털', kind: 'product', sell: true, desc: '검은 양에게서 깎은 털이에요. 2개로 양털 블록을 만들어요.' },
  wool_b:     { name: '갈색 양털', kind: 'product', sell: true, desc: '갈색 양에게서 깎은 털이에요. 2개로 양털 블록을 만들어요.' },
  wool_p:     { name: '분홍 양털', kind: 'product', sell: true, desc: '분홍 양에게서 깎은 털이에요. 흔치 않아 조금 더 비싸요.' },
};
// 0.21 계절 작물: 씨앗(그 계절에만 상점에서 팔아요)과 거둔 것
for (const [k, c] of Object.entries(SEASON_CROPS)) {
  const sn = SEASONS[c.season].n;
  const cook = DISHES.some((d) => d.need[k]) ? ' 요리 재료예요.' : ' 팔거나 주문에 내요.';
  if (c.seed) {
    ITEMS[c.seed] = { name: c.seedN, kind: 'seed', crop: k, season: c.season, desc: `${sn}에만 상점에서 팔아요. 밭에 심으면 ${j(c.n, '이/가')} 자라요. 하늘이 뚫린 밭에서는 ${sn}에만 자라고, 지붕 아래(온실)에서는 언제나 자라요.` };
    ITEMS[k] = { name: c.n, kind: 'food', sell: true, stack: c.price >= 15 ? 32 : undefined, desc: `${c.desc}${cook}` };
  } else {
    ITEMS[k] = { name: c.n, kind: 'seed', crop: k, sell: true, season: c.season, desc: `${c.desc}${cook} ${sn}에만 상점에서 팔고, 하늘이 뚫린 밭에서는 ${sn}에만 자라요 (지붕 아래는 언제나).` };
  }
  ITEMS[k].seasonCrop = c.season;
}
// 물고기 (낚시) · 요리 (조리대)
// 0.23: 행사마다 다른 기념 트로피 (기념 대회 1등 상품)
for (const ev of EV_TROPHY) {
  const e = EVENTS.find((x) => x.id === ev);
  ITEMS['trophy_' + ev] = { name: `${e.n} 트로피`, kind: 'block', block: B['TROPHY_' + ev.toUpperCase()], stack: 1, unique: true, desc: `${e.icon} ${e.n} 기념 대회에서 1등을 하면 받는 트로피. ${e.n}에 어울리는 모양이에요. 돈으로 살 수 없어요.` };
}
for (const f of FISH) ITEMS[f.id] = { name: f.name, kind: 'fish', sell: true, fish: !f.junk, desc: f.desc };
for (const d of DISHES) ITEMS[d.id] = { name: d.name, kind: 'dish', sell: true, stack: 16, buff: d.buff || null, desc: d.desc };
// 돌연변이 양털 (황금·은빛·…·은하수)
for (const m of MUTANTS) ITEMS['wool_' + m.k.toLowerCase()] = { name: `${m.n} 양털`, kind: 'product', sell: true, mutant: m.k, desc: `${m.n} 양이 내놓는 귀한 양털이에요. 비싸게 팔려요.` };
// 생산물과 그 돌연변이 색 (황금·무지개·별빛…)
const PRODUCTS = {
  egg: ['달걀', '닭이 낳아요.'],
  duck_egg: ['오리알', '오리가 낳아요.'],
  truffle: ['송로버섯', '돼지가 땅에서 찾아내는 귀한 버섯이에요.'],
  clover4: ['네잎클로버', '토끼가 찾아 와요. 아무 동물에게나 먹일 수 있고, 먹고 태어난 새끼는 돌연변이가 아주 잘 생겨요.'],
  milk: ['우유', '소의 젖을 짜서 얻어요.'],
  fleece: ['알파카 털', '알파카의 털을 깎아 얻어요. 아주 부드러워요.'],
  goat_milk: ['산양유', '염소의 젖을 짜서 얻어요.'],
  goose_egg: ['거위알', '거위가 낳는 커다란 알이에요.'],
  peacock_feather: ['공작 깃털', '공작이 떨어뜨리는 눈알 무늬 깃털이에요.'],
};
for (const [k, [name, desc]] of Object.entries(PRODUCTS)) {
  ITEMS[k] = { name, kind: 'product', sell: true, desc };
  for (const m of MUTANTS) ITEMS[`${k}_${m.v}`] = { name: `${m.n} ${name}`, kind: 'product', sell: true, base: k, variant: m.v, mutant: m.k, desc: `${m.n}색 동물만 내놓아요. 비싸게 팔려요.` };
}
// 네잎클로버·케이크는 아무 동물이나 먹는 특별한 먹이 (여물통에는 넣지 않는다)
ITEMS.clover4.food = true;
ITEMS.clover4.treat = true;
ITEMS.clover4.desc += ' ' + cloverOddsText('clover4');
// 색 네잎클로버: 네잎클로버보다 돌연변이가 더 잘 생기고, 귀한 클로버일수록 더 희귀한 색이 잘 나온다
for (const m of MUTANTS) {
  const it = ITEMS[`clover4_${m.v}`];
  it.food = true; it.treat = true;
  it.desc = `${m.n} 토끼만 찾아 와요. 아무 동물에게나 먹이면 새끼에게 돌연변이가 네잎클로버보다 더 잘 생기고, 더 희귀한 색이 잘 나와요. ` + cloverOddsText(`clover4_${m.v}`);
}
// 양털 블록 (양털 2개로 만든다)
const WOOL_NAME = { w: '흰', k: '검은', b: '갈색', p: '분홍', ...Object.fromEntries(MUTANTS.map((m) => [m.k.toLowerCase(), m.n])) };
for (const [c, n] of Object.entries(WOOL_NAME)) ITEMS['woolblock_' + c] = { name: `${n} 양털 블록`, kind: 'block', block: B['WOOL_' + c.toUpperCase()], desc: `${n} 양털 2개로 만들어요. 집과 장식에 써요.` };
// 동물 옷·장식: 들고 길들인 동물을 탭하면 입혀요
for (const [k, w] of Object.entries(WEAR)) ITEMS[k] = { name: w.name, kind: 'wear', slot: w.slot, stack: 16, sell: !w.unique, unique: !!w.unique, season: w.season, desc: `${w.desc} 들고 길들인 동물을 탭하면 ${WEAR_SLOTS[w.slot]}에 입혀요.${w.dye ? ' 색은 도감 → 내 동물 → 꾸미기에서 골라요.' : ''}${w.unique ? ' 돈으로 살 수 없는 귀한 장식이에요.' : ''}` };
for (const k in ITEMS) {
  const it = ITEMS[k];
  it.id = k;
  if (!it.stack) it.stack = 64;
}

// 상점: k묶음 가운데 실제로 살 수 있는 묶음 수 (가진 돈·가방 빈자리만큼, 한 번에 999묶음까지)
export function buyable(e, k, coins, inv) {
  return Math.max(0, Math.min(Math.max(1, Math.min(999, k | 0)), Math.floor(coins / e.price), Math.floor(inv.room(e.id) / e.n)));
}

export const SLOTS = 27;     // 가방 기본 크기 (앞 9칸이 단축바). 상점에서 9칸씩 늘릴 수 있다
export const HOTBAR = 9;

// 처음 받는 물건 (새 세계, 같이하기에 처음 들어온 사람)
export const STARTER = [['hoe', 1], ['can', 1], ['seed_wheat', 8], ['planks', 24], ['fence', 8], ['shears', 1], ['bucket', 1]];
export function starterInventory() { const inv = new Inventory(); for (const [id, n] of STARTER) inv.add(id, n); return inv; }

// 가방 칸 i에서 n개를 다른 가방으로 옮긴다 (받는 쪽에 들어가는 만큼만). 옮긴 개수를 돌려준다
export function moveItems(from, to, i, n) {
  const s = from.slots[i];
  n = Math.floor(n);
  if (!s || !(n >= 1)) return 0;
  n = Math.min(n, s.n);
  const k = n - to.add(s.id, n);
  s.n -= k;
  if (s.n <= 0) from.slots[i] = null;
  return k;
}

export class Inventory {
  constructor(size = SLOTS) {
    this.slots = new Array(size).fill(null); // { id, n }
    this.sel = 0;
  }
  get size() { return this.slots.length; }
  // 칸 수를 늘린다 (줄이지는 않는다)
  grow(size) { while (this.slots.length < size) this.slots.push(null); }
  get held() { return this.slots[this.sel]; }
  count(id) { let n = 0; for (const s of this.slots) if (s && s.id === id) n += s.n; return n; }
  // id를 몇 개 더 넣을 수 있는가
  room(id) { const max = ITEMS[id].stack; let n = 0; for (const s of this.slots) n += !s ? max : s.id === id ? Math.max(0, max - s.n) : 0; return n; }
  // 넣지 못한 개수를 돌려준다
  add(id, n = 1) {
    const max = ITEMS[id].stack;
    for (const s of this.slots) {
      if (n <= 0) break;
      if (s && s.id === id && s.n < max) { const k = Math.min(max - s.n, n); s.n += k; n -= k; }
    }
    for (let i = 0; i < this.slots.length && n > 0; i++) {
      if (!this.slots[i]) { const k = Math.min(max, n); this.slots[i] = { id, n: k }; n -= k; }
    }
    return n;
  }
  remove(id, n = 1) {
    if (this.count(id) < n) return false;
    for (let i = this.slots.length - 1; i >= 0 && n > 0; i--) {
      const s = this.slots[i];
      if (s && s.id === id) { const k = Math.min(s.n, n); s.n -= k; n -= k; if (s.n <= 0) this.slots[i] = null; }
    }
    return true;
  }
  // 고른 칸에서 하나 쓰기
  useHeld() {
    const s = this.slots[this.sel];
    if (!s) return;
    s.n--;
    if (s.n <= 0) this.slots[this.sel] = null;
  }
  swap(a, b) { const t = this.slots[a]; this.slots[a] = this.slots[b]; this.slots[b] = t; }
  // 칸 a를 칸 b로: 같은 물건이면 b에 들어가는 만큼 합치고(남은 것은 a에), 다르면 자리를 바꾼다
  moveTo(a, b) {
    const x = this.slots[a], y = this.slots[b];
    if (x && y && x.id === y.id && y.n < ITEMS[y.id].stack) {
      const k = Math.min(x.n, ITEMS[y.id].stack - y.n);
      y.n += k; x.n -= k;
      if (x.n <= 0) this.slots[a] = null;
      return 'merge';
    }
    this.swap(a, b);
    return 'swap';
  }
  toJSON() { return { slots: this.slots, sel: this.sel }; }
  static from(o, size = SLOTS) {
    const inv = new Inventory(Math.max(size, SLOTS, (o && Array.isArray(o.slots) && o.slots.length) || 0));
    if (o && Array.isArray(o.slots)) for (let i = 0; i < inv.slots.length; i++) {
      const s = o.slots[i];
      inv.slots[i] = s && ITEMS[s.id] && s.n > 0 ? { id: s.id, n: s.n } : null;
      if (s && !ITEMS[s.id] && REMOVED_ITEMS[s.id]) inv.refund = (inv.refund || 0) + REMOVED_ITEMS[s.id] * (s.n | 0); // 0.21: 없어진 물건은 값으로 돌려준다
    }
    inv.sel = (o && o.sel) | 0;
    return inv;
  }
}
