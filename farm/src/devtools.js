// 개발자용 세계: 시험할 때 빨리 돌려 보는 도구 (시작 화면 오른쪽 아래 '개발자용' → 비밀번호)
// 혼자 하기·같이하기와 따로 저장된다 (저장 칸 'dev').
import { ITEMS } from './items.js';
import { TIME, VILLAGE } from './config.js';
import { SPECIES, allPhenotypes, randomName } from './genetics.js';
import { B } from './blocks.js';
import { fashionRound, daysToFashion } from './fashion.js';
import { WEAR } from './wear.js';

export const DEV_PASSWORD = '3690';
export const DEV_COINS = 10000000;

// 새 개발 세계: 큰돈, 마을 건물, 처음 안내는 건너뛰기, 시험용 물건
export function devSetup(g) {
  g.coins = DEV_COINS;
  g.tips.welcome = 1;
  for (const v of VILLAGE) if (!g.village.built[v.id]) { g.village.give[v.id] = v.cost; g.buildVillage(v.id); }
  for (const id of DEV_KIT) if (ITEMS[id]) g.give(id, Math.min(ITEMS[id].stack, 16));
}
// 처음 받는 시험용 물건 (없는 아이템은 건너뛴다)
const DEV_KIT = ['tractor', 'sprinkler', 'harvester', 'seed_wheat', 'carrot', 'fishing_rod', 'kitchen', 'dog_collie'];

// 시간을 sec초 앞으로 (작물이 자라고 동물이 먹고 자란다)
export function devSkip(g, sec) {
  for (let t = 0; t < sec; t += 5) { const dt = Math.min(5, sec - t); g.time += dt; g.world.tick(dt, g.time); }
  g.animals.fastForward(sec);
  g.updateAuction(0, true);
}


export function devAction(g, act, arg) {
  const w = g.world, pos = g.player.body.pos;
  switch (act) {
    case 'coins': g.coins = Math.max(0, arg === 0 ? 0 : g.coins + arg); return `코인: ${g.coins.toLocaleString()}`;
    case 'hour': {
      const day = Math.floor(g.time / TIME.DAY);
      g.time = day * TIME.DAY + (arg / 24) * TIME.DAY;
      return `${arg}시로 바꿨어요`;
    }
    case 'fashion': {
      // 다음 꾸미기 대회가 열리는 아침으로 (이미 열려 있으면 그대로)
      const day = g.boardDay();
      if (fashionRound(day) < 0) { const d = daysToFashion(day); g.time = (Math.floor(g.time / TIME.DAY - 0.25) + d + 0.26) * TIME.DAY; }
      g.updateBoard();
      return '꾸미기 대회가 열렸어요';
    }
    case 'wear': { for (const id in WEAR) g.give(id, 2); return '옷·장식 모두 2개씩'; }
    case 'skip': devSkip(g, arg); return `${Math.round(arg / TIME.DAY * 24)}시간 지났어요`;
    case 'speed': g.timeScale = arg; return `세계 빠르기 ×${arg}`;
    case 'rain': g.weather.rain = !!arg; g.weather.t = 600; if (arg) w.rain(g.time); return arg ? '비가 와요' : '맑아요';
    case 'ripe': {
      let n = 0;
      for (const [i, c] of w.crops) if (c.stage < 3) { c.stage = 3; c.t = 0; const [x, y, z] = w.xyz(i); w.markDirty(x, y, z); n++; }
      return `작물 ${n}개가 다 자랐어요`;
    }
    case 'wet': { let n = 0; for (const i of [...w.farms]) { const [x, y, z] = w.xyz(i); if (w.water(x, y, z, g.time)) n++; } return `밭 ${n}칸을 적셨어요`; }
    case 'grown': {
      let n = 0;
      for (const a of g.animals.list) if (a.tamed) { a.age = 1; a.hunger = 100; a.cooldown = 0; a.affection = 100; g.animals.applyDims(a); g.animals.rebuild(a); n++; }
      return `길들인 동물 ${n}마리: 어른·배부름·번식 바로`;
    }
    case 'animal': {
      const { species, color, pattern } = arg;
      if (!SPECIES[species]) return '';
      const yaw = g.player.yaw;
      const a = g.animals.create({
        species, genes: { color: [color, color], pattern: [pattern, pattern], size: 0.85, yld: 0.85, temper: 0.85 }, tamed: true, affection: 100, hunger: 100, age: 1,
        name: randomName(g.r), pos: [pos[0] - Math.sin(yaw) * 2, pos[1] + 0.2, pos[2] - Math.cos(yaw) * 2],
      });
      g.addDex(a);
      return `${a.ph.label}를 만들었어요`;
    }
    case 'item': { const it = ITEMS[arg.id]; if (!it) return ''; g.give(arg.id, arg.n); return `${it.name} ${arg.n}개`; }
    case 'village': { for (const v of VILLAGE) if (!g.village.built[v.id]) g.buildVillage(v.id); return '마을 건물을 모두 지었어요'; }
    case 'dex': {
      let n = 0;
      for (const sp in SPECIES) { const got = (g.dex[sp] ||= []); for (const p of allPhenotypes(sp)) if (!got.includes(p.key)) { got.push(p.key); n++; } }
      return `도감 ${n}칸을 채웠어요`;
    }
    case 'fly': g.player.fly = !g.player.fly; g.player.body.vel[1] = 0; return g.player.fly ? '날기: 켜짐 (점프 ↑ · 웅크리기 ↓)' : '날기: 꺼짐';
    case 'clearAnimals': {
      const wildOnly = arg === 'wild';
      let n = 0;
      for (const a of [...g.animals.list]) if (wildOnly ? !a.tamed : (a.tamed && !a.named)) { g.animals.remove(a); n++; }
      return `동물 ${n}마리를 없앴어요`;
    }
    case 'flat': {
      // 발밑 둘레 21×21칸을 평평한 풀밭으로 (시험용 밭)
      const cx = Math.floor(pos[0]), cz = Math.floor(pos[2]), y = Math.floor(pos[1]) - 1;
      for (let x = cx - 10; x <= cx + 10; x++) for (let z = cz - 10; z <= cz + 10; z++) {
        if (!w.inside(x, y, z)) continue;
        w.set(x, y, z, B.GRASS);
        for (let k = 1; k <= 6; k++) if (w.get(x, y + k, z) !== B.AIR) w.set(x, y + k, z, B.AIR);
        for (let k = 1; k <= 3; k++) if (w.get(x, y - k, z) === B.AIR) w.set(x, y - k, z, B.DIRT);
      }
      return '둘레 21×21칸을 평평한 풀밭으로 만들었어요';
    }
    default: return '';
  }
}
