// 동물: 행동, 길들이기, 번식, 생산
import { ANIMAL, PLAYER, TROUGH, FACILITY } from './config.js';
import { cleanWear, cleanDye } from './wear.js';
import { SPECIES, TREATS, CLOVER4, UNIVERSAL, PRODUCE, productOf, breed, phenotype, wild, randomName, validGenes, stars, animalValue } from './genetics.js';
import { ITEMS } from './items.js';
import { moveBody, findPath, standable, collides, hasSupport } from './physics.js';
import { ISLANDS, randomSpot } from './terrain.js';
import { buildAnimal, disposeAnimal, setFar, auraTick, fxAnimate } from './models.js';
import { j } from './util.js';
import { babyGen } from './lineage.js';
import { B } from './blocks.js';

const B_WATER = B.WATER;

export const BODY = {
  chicken: { hw: 0.22, h: 0.85, cells: 1, speed: 1.7, eye: 0.75 },
  sheep: { hw: 0.38, h: 1.25, cells: 2, speed: 1.5, eye: 1.05 },
  cow: { hw: 0.45, h: 1.6, cells: 2, speed: 1.4, eye: 1.35 },
  pig: { hw: 0.4, h: 0.98, cells: 2, speed: 1.5, eye: 0.8 },
  rabbit: { hw: 0.19, h: 0.62, cells: 1, speed: 2.1, eye: 0.45 },
  duck: { hw: 0.2, h: 0.78, cells: 1, speed: 1.6, eye: 0.65 },
  alpaca: { hw: 0.36, h: 1.7, cells: 2, speed: 1.5, eye: 1.5 },
  goat: { hw: 0.3, h: 1.2, cells: 1, speed: 1.8, eye: 1.0 },
  goose: { hw: 0.24, h: 1.0, cells: 1, speed: 1.5, eye: 0.85 },
  peacock: { hw: 0.26, h: 1.15, cells: 1, speed: 1.5, eye: 0.9 },
};

// 섬별 야생 동물 유전자 풀. 귀한 색(라벤더·분홍 등)과 띠무늬는 숨은 유전자로 가끔 섞여 있다
export const WILD = {
  meadow: { species: 'sheep', count: 5, min: 3, pool: { color: { W: 8, K: 2, B: 2, P: 1 }, pattern: { N: 6, S: 1, T: 0.6 }, carrier: 0.3 } },
  forest: { species: 'cow', count: 4, min: 2, pool: { color: { B: 6, K: 2, W: 2, U: 0.8 }, pattern: { N: 3, S: 2, T: 0.6 }, carrier: 0.25 } },
  rock: { species: 'chicken', count: 4, min: 2, pool: { color: { W: 3, B: 3, K: 2, L: 0.7 }, pattern: { N: 4, S: 2, T: 0.8 }, carrier: 0.3 } },
  orchard: { species: 'pig', count: 4, min: 2, pool: { color: { P: 6, K: 2, O: 2, C: 0.8 }, pattern: { N: 4, S: 2, T: 0.8 }, carrier: 0.25 } },
  hill: { species: 'rabbit', count: 5, min: 3, pool: { color: { B: 5, W: 3, K: 2, A: 0.8 }, pattern: { N: 4, S: 2, T: 0.8 }, carrier: 0.25 } },
  pond: { species: 'duck', count: 4, min: 2, pool: { color: { M: 6, W: 3, K: 1, U: 0.8 }, pattern: { N: 5, S: 1, T: 0.8 }, carrier: 0.25 } },
};
// 구름 정류장에서 띄운 섬의 야생 동물: 귀한 색과 띠무늬가 훨씬 흔하다
const EXTRA_WILD = {
  flower: { species: 'rabbit', count: 4, min: 2, pool: { color: { B: 3, W: 3, K: 1, A: 2.5 }, pattern: { N: 3, S: 2, T: 2 }, carrier: 0.45 } },
  lake: { species: 'duck', count: 4, min: 2, pool: { color: { M: 4, W: 3, K: 1, U: 2.5 }, pattern: { N: 4, S: 2, T: 1.5 }, carrier: 0.45 } },
  grove: { species: 'pig', count: 4, min: 2, pool: { color: { P: 4, K: 2, O: 2, C: 2.5 }, pattern: { N: 4, S: 2, T: 1.5 }, carrier: 0.45 } },
};
// 띄운 섬 목록에 맞춰 WILD를 고친다 (list: [{ id, kind }])
export function setExtraWild(list) {
  for (const k of Object.keys(WILD)) if (WILD[k].extra) delete WILD[k];
  for (const e of list) if (EXTRA_WILD[e.kind]) WILD[e.id] = { ...EXTRA_WILD[e.kind], extra: true };
}

// 방장이 참가자에게 보내는 동물 정보 (위치 말고)
const NET_FIELDS = ['name', 'tamed', 'affection', 'hunger', 'age', 'cooldown', 'prod', 'wool', 'ready', 'follow', 'home', 'named', 'trophy', 'trophyTier', 'parents', 'love', 'eatT', 'followWho', 'wear', 'dye', 'lucky', 'fx', 'line', 'gen'];

export class Animals {
  constructor(scene, ctx) {
    this.scene = scene;
    this.ctx = ctx;
    this.list = [];
    this.nextId = 1;
    this.respawnT = 0;
  }

  get world() { return this.ctx.world; }

  create(o) {
    const a = Object.assign({
      id: this.nextId++, species: 'chicken', genes: null, name: '', tamed: false, affection: 0, hunger: 70,
      age: 1, love: 0, cooldown: 0, prod: 0, wool: true, ready: false, follow: false, home: 'home',
      pos: [0, 0, 0], yaw: Math.random() * 6.28, born: this.ctx.now(),
    }, o);
    a.id = Math.max(a.id, 1);
    a.wear = cleanWear(a.wear);
    a.dye = cleanDye(a.dye, a.wear);
    this.nextId = Math.max(this.nextId, a.id + 1);
    a.body = { pos: a.pos, vel: [0, 0, 0], hw: 0.3, h: 1, tallFence: true, onGround: false };
    a.path = []; a.think = Math.random() * 2; a.target = null; a.walk = 0; a.repath = 0; a.stuck = 0; a.heartT = 0;
    this.applyDims(a);
    this.rebuild(a);
    this.list.push(a);
    return a;
  }

  applyDims(a) {
    const d = BODY[a.species];
    const s = this.scale(a);
    a.body.hw = Math.max(0.15, d.hw * s);
    a.body.h = d.h * s;
  }
  scale(a) { return (0.8 + 0.45 * a.genes.size) * (0.55 + 0.45 * a.age); }

  rebuild(a) {
    if (a.model) { this.scene.remove(a.model.root); disposeAnimal(a.model); }
    a.model = buildAnimal(a);
    this.scene.add(a.model.root);
    a.ph = phenotype(a.species, a.genes);
    a.builtScale = -1;
  }

  remove(a) {
    this.scene.remove(a.model.root); disposeAnimal(a.model);
    this.list.splice(this.list.indexOf(a), 1);
  }

  spawnWild(islandId) {
    const w = WILD[islandId];
    const is = ISLANDS.find((i) => i.id === islandId);
    if (!w || !is) return null;
    const r = this.ctx.r;
    return this.create({ species: w.species, genes: wild(w.species, r, w.pool), home: islandId, pos: randomSpot(this.world, is, r), hunger: 60 });
  }

  populate() {
    const r = this.ctx.r;
    for (const id in WILD) for (let i = 0; i < WILD[id].count; i++) this.spawnWild(id);
    const home = ISLANDS[0];
    const hens = [
      { color: ['W', 'G'], pattern: ['N', 'S'], size: 0.42, yld: 0.5, temper: 0.6 },
      { color: ['B', 'K'], pattern: ['N', 'N'], size: 0.5, yld: 0.4, temper: 0.5 },
    ];
    const names = ['꼬꼬', '삐약'];
    hens.forEach((g, i) => this.create({ species: 'chicken', genes: g, tamed: true, affection: 100, hunger: 80, name: names[i], home: 'home', pos: randomSpot(this.world, home, r) }));
  }

  // ───── 상호작용 ─────
  likes(a, item) { return SPECIES[a.species].likes.includes(item) || TREATS.includes(item) || UNIVERSAL.includes(item); }
  // 여물통에서 먹는 순서: 좋아하는 것 → 사료
  eats(a) { return [...SPECIES[a.species].likes, ...UNIVERSAL]; }

  // 목장 최대 동물 수 (게임이 정한다, 없으면 기본값)
  limit() { return this.ctx && this.ctx.limit ? this.ctx.limit() : ANIMAL.MAX; }
  feed(a, item) {
    const sp = SPECIES[a.species];
    const ctx = this.ctx;
    if (!this.likes(a, item)) return { ok: false, msg: `${j(sp.name, '은/는')} ${j(ITEMS[item].name, '을/를')} 먹지 않아요. 좋아하는 것: ${sp.likes.map((k) => ITEMS[k].name).join(', ')}` };
    if (!a.tamed) {
      if (this.tamedCount() >= this.limit()) return { ok: false, msg: `목장이 가득 찼어요 (최대 ${this.limit()}마리). 상점에서 동물을 팔거나, 메뉴 → 설정에서 최대 수를 늘릴 수 있어요.` };
      if (item !== sp.tame) return { ok: false, msg: `야생 ${j(sp.name, '은/는')} 경계하고 있어요. ${j(ITEMS[sp.tame].name, '으로/로')} 길들일 수 있어요.` };
      a.affection += 14 + a.genes.temper * 34 + ctx.r() * 10;
      ctx.fx.hearts(a, 2);
      if (a.affection >= ANIMAL.TAME_NEED) {
        a.tamed = true; a.affection = 100; a.hunger = 100; a.name = randomName(ctx.r); a.home = 'home'; a.follow = true; a.followWho = ctx.actorId ? ctx.actorId() : undefined;
        ctx.fx.hearts(a, 8);
        ctx.event('tame', a);
        return { ok: true, msg: `${j(sp.name, '을/를')} 길들였어요! 이름은 「${a.name}」. 지금은 당신을 따라옵니다.` };
      }
      return { ok: true, msg: `${j(sp.name, '이/가')} 조금 마음을 열었어요 (${Math.min(99, Math.round(a.affection))}%)` };
    }
    if (a.age < 1) {
      a.age = Math.min(1, a.age + 0.12); a.hunger = 100;
      ctx.fx.hearts(a, 1);
      return { ok: true, msg: `${j(a.name, '이가/가')} 맛있게 먹고 쑥쑥 자라요.` };
    }
    a.hunger = 100;
    a.affection = Math.min(100, a.affection + 5);
    ctx.event('feed', a);
    if (a.cooldown > 0) { ctx.fx.hearts(a, 1); return { ok: true, msg: `${j(a.name, '이가/가')} 배불러요. 다시 번식하려면 ${Math.ceil(a.cooldown)}초 기다려야 해요.` }; }
    a.love = ANIMAL.LOVE_TIME; a.loveFood = item;
    ctx.fx.hearts(a, 5);
    return { ok: true, msg: `${j(a.name, '이가/가')} 짝을 찾고 있어요 ♥ 가까이에 같은 동물에게도 먹이를 주세요.` };
  }

  shear(a) {
    if (PRODUCE[a.species].how !== 'shear') return null;
    const nm = SPECIES[a.species].name;
    if (!a.tamed) return { ok: false, msg: `길들인 ${nm}만 털을 깎을 수 있어요.` };
    if (a.age < 1) return { ok: false, msg: `새끼 ${nm}는 아직 털을 깎을 수 없어요.` };
    if (!a.wool) return { ok: false, msg: `털이 다시 자라는 중이에요 (${Math.round(this.prodPct(a) * 100)}%)` };
    a.wool = false; a.prod = 0;
    const item = productOf(a.species, a.ph.color);
    const n = 1 + Math.round(a.genes.yld * 2);
    this.ctx.give(item, n);
    this.rebuild(a);
    this.ctx.event('shear', a);
    return { ok: true, msg: `${ITEMS[item].name} ${n}개를 얻었어요.` };
  }

  milk(a) {
    if (PRODUCE[a.species].how !== 'milk') return null;
    if (!a.tamed) return { ok: false, msg: `길들인 ${SPECIES[a.species].name}만 젖을 짤 수 있어요.` };
    if (a.age < 1) return { ok: false, msg: '새끼는 젖을 짤 수 없어요.' };
    if (!a.ready) return { ok: false, msg: `아직 젖이 차지 않았어요 (${Math.round(this.prodPct(a) * 100)}%). 배부르게 해 주면 더 빨라요.` };
    a.ready = false; a.prod = 0;
    const item = productOf(a.species, a.ph.color);
    const n = 1 + Math.round(a.genes.yld * 1.5);
    this.ctx.give(item, n);
    this.ctx.event('milk', a);
    return { ok: true, msg: `${ITEMS[item].name} ${n}개를 짰어요.` };
  }

  // 0.23: 나를 따라오는 동물을 모두 그 자리에서 기다리게 (who: 부른 사람, 없으면 모두)
  stayAll(who) {
    let n = 0;
    for (const a of this.list) {
      if (!a.tamed || !a.follow || (who && a.followWho && a.followWho !== who)) continue;
      a.follow = false; a.followWho = undefined; a.path = []; a.body.vel[0] = 0; a.body.vel[2] = 0;
      n++;
    }
    return n;
  }
  toggleFollow(a) {
    if (!a.tamed) return { ok: false, msg: `야생 ${j(SPECIES[a.species].name, '이에요/예요')}. ${j(ITEMS[SPECIES[a.species].tame].name, '으로/로')} 길들여 보세요.` };
    a.follow = !a.follow;
    a.followWho = a.follow && this.ctx.actorId ? this.ctx.actorId() : undefined;
    a.path = [];
    this.ctx.fx.hearts(a, 1);
    return { ok: true, msg: a.follow ? `${j(a.name, '이가/가')} 따라옵니다.` : `${j(a.name, '이가/가')} 여기서 기다립니다.` };
  }

  tamedCount() { let n = 0; for (const a of this.list) if (a.tamed) n++; return n; }

  // 동물 값: 종류 × 수치(크기·생산량·온순함) × 색의 희귀도 × 무늬 × 나이
  price(a) {
    const age = a.age < 1 ? 0.4 + 0.6 * a.age : 1;
    return Math.max(1, Math.round(animalValue(a.species, a.genes) * age));
  }
  // 겉으로 드러난 점수 (별 합, 3~15)
  score(a) { return stars(a.genes.size) + stars(a.genes.yld) + stars(a.genes.temper); }

  prodPct(a) { return Math.min(1, a.prod / this.prodTime(a)); }
  prodTime(a) { return PRODUCE[a.species].time / (0.5 + a.genes.yld); }
  // 0.25 목장 발전 효과 (없으면 1)

  // ───── 매 프레임 ─────
  // 가장 가까운 사람 (같이하기에서는 여러 명). players: [{ id, pos, held }]
  nearest(a, players) {
    let best = players[0], bd = Infinity;
    for (const p of players) {
      const d = Math.hypot(p.pos[0] - a.pos[0], p.pos[2] - a.pos[2]) + Math.abs(p.pos[1] - a.pos[1]) * 0.5;
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  update(dt) {
    const ctx = this.ctx;
    const players = ctx.players();
    const night = ctx.daylight() < 0.35;

    this.respawnT -= dt;
    if (this.respawnT <= 0) {
      this.respawnT = 45;
      for (const id in WILD) {
        const n = this.list.filter((a) => !a.tamed && a.home === id).length;
        if (n < WILD[id].min) this.spawnWild(id); // 야생은 섬마다 몇 마리뿐이라 상한과 따로
      }
    }

    this.frameN = (this.frameN || 0) + 1;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const a = this.list[i];
      // 멀리 있고 바쁘지 않은 동물은 3프레임에 한 번, 모아 둔 시간만큼 계산한다 (동물이 많을 때 성능)
      a.acc = (a.acc || 0) + dt;
      // 따라가는 동물은 부른 사람을, 아니면 가장 가까운 사람을 본다
      const who = (a.follow && a.followWho && players.find((p) => p.id === a.followWho)) || this.nearest(a, players);
      const ppos = who.pos;
      const dP = Math.hypot(a.pos[0] - ppos[0], a.pos[2] - ppos[2]);
      if (dP > ANIMAL.FAR * 1.6 && !a.follow && a.love <= 0 && (this.frameN + a.id) % 3 !== 0) continue;
      this.step(a, Math.min(a.acc, 0.25), ppos, who.held, night);
      a.acc = 0;
    }
    this.separate(dt);
    this.breedPairs();
  }

  step(a, dt, ppos, held, night) {
    const ctx = this.ctx;
    // 상태 수치
    if (a.tamed) a.hunger = Math.max(0, a.hunger - ANIMAL.HUNGER_DECAY * dt);
    if (a.age < 1) {
      a.age = Math.min(1, a.age + (dt * this.growMul(a, dt)) / ANIMAL.GROW_TIME);
      this.applyDims(a);
      if (a.age >= 1) ctx.event('grown', a);
    }
    a.cooldown = Math.max(0, a.cooldown - dt);
    if (a.eatT > 0) a.eatT -= dt;
    if (a.love > 0) { a.love -= dt; a.heartT -= dt; if (a.heartT <= 0) { a.heartT = 1.2; ctx.fx.hearts(a, 1); } }
    if (a.tamed && a.age >= 1 && a.hunger > 0) this.produce(a, dt);

    this.think(a, dt, ppos, held, night);
    this.move(a, dt);

    if (a.pos[1] < PLAYER.VOID_Y) {
      const is = ISLANDS.find((s) => s.id === (a.tamed ? 'home' : a.home)) || ISLANDS[0];
      const p = randomSpot(this.world, is, ctx.r);
      a.pos[0] = p[0]; a.pos[1] = p[1]; a.pos[2] = p[2];
      a.body.vel = [0, 0, 0]; a.path = []; a.follow = false;
      if (a.tamed) ctx.toast(`${j(a.name, '이가/가')} 섬 아래로 떨어졌다가 ${j(is.name, '으로/로')} 돌아왔어요.`);
    }
    this.sync(a, dt);
  }

  // 육아방 근처의 새끼는 빨리 자란다 (몇 초에 한 번만 찾아본다)
  growMul(a, dt = 0) {
    const w = this.world;
    if (!w.nurseries.size) return 1;
    a.nurT = (a.nurT || 0) - dt;
    if (a.nurT <= 0 || a.nurMul === undefined) {
      a.nurT = 2;
      a.nurMul = w.nearest(w.nurseries, a.pos[0], a.pos[1], a.pos[2], FACILITY.NURSERY_R) ? FACILITY.NURSERY_MUL : 1;
    }
    return a.nurMul;
  }

  // 겹친 동물끼리 살짝 밀어낸다. 벽 안이나 낭떠러지 밖으로는 밀지 않는다.
  separate(dt) {
    // 2칸 격자로 나눠 가까운 동물끼리만 비교한다
    const L = this.list, k = Math.min(1, dt * 8), C = 2;
    const cell = (v) => Math.floor(v / C) + 64;
    const grid = new Map();
    for (const a of L) {
      const key = (cell(a.pos[0]) & 0xff) | ((cell(a.pos[2]) & 0xff) << 8);
      let arr = grid.get(key);
      if (!arr) grid.set(key, (arr = []));
      arr.push(a);
    }
    for (const a of L) {
      const cx = cell(a.pos[0]), cz = cell(a.pos[2]);
      for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
      const arr = grid.get(((cx + ox) & 0xff) | (((cz + oz) & 0xff) << 8));
      if (!arr) continue;
      for (const b of arr) {
        if (b.id <= a.id) continue;
        if (Math.abs(a.pos[1] - b.pos[1]) > Math.min(a.body.h, b.body.h)) continue;
        const dx = b.pos[0] - a.pos[0], dz = b.pos[2] - a.pos[2];
        const min = (a.body.hw + b.body.hw) * 0.95;
        const d = Math.hypot(dx, dz);
        if (d >= min) continue;
        const push = (min - d) * 0.5 * k;
        let nx, nz;
        if (d < 1e-4) { const ang = (a.id * 2.399 + b.id) % 6.283; nx = Math.cos(ang); nz = Math.sin(ang); } // 똑같은 자리면 아무 쪽으로
        else { nx = dx / d; nz = dz / d; }
        this.nudge(a, -nx * push, -nz * push);
        this.nudge(b, nx * push, nz * push);
      }
      }
    }
  }
  nudge(a, dx, dz) {
    const b = a.body, w = this.world;
    const x = a.pos[0] + dx, z = a.pos[2] + dz;
    if (collides(w, x, a.pos[1], z, b.hw, b.h, true)) return;
    // 지금 발밑이 있으면 밀린 뒤에도 발밑이 있어야 한다
    if (b.onGround && !hasSupport(w, x, a.pos[1], z, b.hw)) return;
    a.pos[0] = x; a.pos[2] = z;
  }

  produce(a, dt) {
    const speed = a.hunger > 50 ? 1.3 : 1;
    const how = PRODUCE[a.species].how;
    if (how === 'drop') {
      a.prod += dt * speed;
      if (a.prod >= this.prodTime(a)) {
        a.prod = 0;
        this.ctx.drop(productOf(a.species, a.ph.color), [a.pos[0], a.pos[1] + 0.3, a.pos[2]]);
      }
    } else if (how === 'shear') {
      if (!a.wool) { a.prod += dt * speed; if (a.prod >= this.prodTime(a)) { a.wool = true; a.prod = 0; this.rebuild(a); } }
    } else if (!a.ready) {
      a.prod += dt * speed;
      if (a.prod >= this.prodTime(a)) { a.ready = true; a.prod = 0; }
    }
  }

  think(a, dt, ppos, held, night) {
    a.think -= dt;
    a.repath -= dt;
    a.pathCool = (a.pathCool || 0) - dt;
    a.troughCool = (a.troughCool || 0) - dt;
    const dP = Math.hypot(ppos[0] - a.pos[0], ppos[2] - a.pos[2]);
    const dy = Math.abs(ppos[1] - a.pos[1]);
    const lured = held && this.likes(a, held) && dP < ANIMAL.LURE_RANGE && dy < 4 && (a.tamed || held === SPECIES[a.species].tame);
    let goal = null, near = 1.2, urgent = false;

    if (a.love > 0) {
      const mate = this.findMate(a);
      if (mate) { goal = mate.pos; near = 0.8; urgent = true; }
    }
    // 목장개가 몰고 있으면 주인 쪽으로 모인다
    if (!goal && a.herdT > 0 && a.tamed && a.herdTo) {
      a.herdT -= dt;
      if (Math.hypot(a.herdTo[0] - a.pos[0], a.herdTo[2] - a.pos[2]) > 3.5) { goal = a.herdTo; near = 2.5; urgent = true; }
    }
    if (!goal && (lured || (a.follow && a.tamed)) && dP < 40) {
      if (dP > 2.2 || dy > 1.5) { goal = ppos; near = 1.8; urgent = true; }
      else { a.path = []; a.target = null; a.lookAt = ppos; return; }
    }
    a.lookAt = lured ? ppos : null;
    // 배고프면 여물통으로
    if (!goal && a.tamed && a.hunger < TROUGH.HUNGRY && !a.follow && a.love <= 0 && a.troughCool <= 0) {
      const tr = this.findTrough(a);
      if (tr) {
        const d = Math.hypot(tr.x + 0.5 - a.pos[0], tr.z + 0.5 - a.pos[2]);
        if (d < 1.15 + a.body.hw && Math.abs(tr.y - a.pos[1]) < 1.2) {
          const item = this.world.troughTake(tr.i, this.eats(a));
          if (item) { a.hunger = 100; a.affection = Math.min(100, a.affection + 1); a.eatT = 1.6; a.troughWait = 0; }
          a.path = []; a.target = null;
          a.yawT = Math.atan2(tr.x + 0.5 - a.pos[0], tr.z + 0.5 - a.pos[2]);
          return;
        }
        goal = [tr.x + 0.5, tr.y, tr.z + 0.5]; near = 1.5;
        // 오래 못 닿으면(울타리에 막힘 등) 잠시 포기
        a.troughWait = (a.troughWait || 0) + dt;
        if (a.troughWait > 12) { a.troughWait = 0; a.troughCool = 40; goal = null; }
      }
    }
    if (!goal && !a.tamed && dP < 2.6 && !lured && dy < 2) {
      // 야생: 가까이 오면 살짝 피한다
      if (a.think <= 0 || !a.path.length) {
        const ax = a.pos[0] - ppos[0], az = a.pos[2] - ppos[2], l = Math.hypot(ax, az) || 1;
        goal = [a.pos[0] + (ax / l) * 4, a.pos[1], a.pos[2] + (az / l) * 4];
        near = 1.5; a.think = 1.5;
      }
    }
    if (goal) {
      const moved = !a.target || Math.hypot(goal[0] - a.target[0], goal[2] - a.target[2]) > 1.5;
      // 길 끝까지 왔는데 목표에 못 닿았으면 잠깐 쉬었다 다시 찾는다 (매 프레임 길찾기 방지)
      if (moved || a.repath <= 0 || (!a.path.length && a.pathCool <= 0)) this.pathTo(a, goal, near, urgent);
      return;
    }
    if (a.think <= 0) {
      a.think = 3 + this.ctx.r() * 6;
      if (night || this.ctx.r() < 0.35) { a.path = []; a.target = null; return; }
      // 근처 아무 곳이나 거닐기 (낭떠러지는 길찾기가 알아서 피한다)
      const ang = this.ctx.r() * Math.PI * 2, dist = 2 + this.ctx.r() * 5;
      const gx = Math.floor(a.pos[0] + Math.cos(ang) * dist), gz = Math.floor(a.pos[2] + Math.sin(ang) * dist);
      for (let y = Math.floor(a.pos[1]) + 2; y >= Math.floor(a.pos[1]) - 2; y--) {
        if (standable(this.world, gx, y, gz, BODY[a.species].cells)) { this.pathTo(a, [gx, y, gz], 0.5, false); break; }
      }
    }
  }

  pathTo(a, goal, near, urgent) {
    const c = BODY[a.species].cells;
    const start = [Math.floor(a.pos[0]), Math.floor(a.pos[1] + 0.01), Math.floor(a.pos[2])];
    const g = [Math.floor(goal[0]), Math.floor(goal[1] + 0.01), Math.floor(goal[2])];
    a.path = findPath(this.world, start, g, c, urgent ? 900 : 300, near);
    a.target = goal.slice();
    a.repath = urgent ? 1.2 : 99;
    a.pathCool = 0.8;
    a.urgent = urgent;
  }

  move(a, dt) {
    const b = a.body;
    const sp = BODY[a.species].speed * (a.urgent ? 1.6 : 1) * (a.age < 1 ? 1.15 : 1);
    let wantX = 0, wantZ = 0;
    if (a.path.length) {
      const [nx, ny, nz] = a.path[0];
      const tx = nx + 0.5 - a.pos[0], tz = nz + 0.5 - a.pos[2];
      const l = Math.hypot(tx, tz);
      if (l < 0.25 && Math.abs(ny - a.pos[1]) < 0.6) { a.path.shift(); a.stuck = 0; }
      else {
        wantX = (tx / l) * sp; wantZ = (tz / l) * sp;
        if (ny > a.pos[1] + 0.4 && b.onGround) b.vel[1] = 8.2;
        a.yawT = Math.atan2(tx, tz);
        a.stuck += dt;
        if (a.stuck > 3) { a.path = []; a.stuck = 0; }
      }
    } else if (a.lookAt) {
      a.yawT = Math.atan2(a.lookAt[0] - a.pos[0], a.lookAt[2] - a.pos[2]);
    }
    const k = Math.min(1, dt * 10);
    b.vel[0] += (wantX - b.vel[0]) * k;
    b.vel[2] += (wantZ - b.vel[2]) * k;
    b.vel[1] -= 26 * dt;
    if (b.vel[1] < -40) b.vel[1] = -40;
    moveBody(b, dt, this.world);
    a.speedNow = Math.hypot(b.vel[0], b.vel[2]);
    if (a.yawT !== undefined) {
      let d = a.yawT - a.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      a.yaw += d * Math.min(1, dt * 8);
    }
  }

  // 좋아하는 먹이가 든 가장 가까운 여물통
  findTrough(a) {
    const likes = this.eats(a), w = this.world;
    let best = null, bd = TROUGH.RANGE;
    for (const [i, t] of w.troughs) {
      if (!likes.some((k) => t[k] > 0)) continue;
      const [x, y, z] = w.xyz(i);
      const d = Math.hypot(x + 0.5 - a.pos[0], z + 0.5 - a.pos[2]);
      if (d < bd && Math.abs(y - a.pos[1]) < 4) { bd = d; best = { i, x, y, z }; }
    }
    return best;
  }

  // 잠자는 동안 흐른 시간: 배고픔·여물통·성장·생산만 계산한다
  fastForward(sec) {
    for (const a of this.list) {
      a.love = 0; a.path = []; a.target = null;
      for (let left = sec; left > 0; left -= 5) {
        const dt = Math.min(5, left);
        if (a.tamed) a.hunger = Math.max(0, a.hunger - ANIMAL.HUNGER_DECAY * dt);
        if (a.tamed && a.hunger < TROUGH.HUNGRY) {
          const tr = this.findTrough(a);
          if (tr && this.world.troughTake(tr.i, this.eats(a))) a.hunger = 100;
        }
        if (a.age < 1) a.age = Math.min(1, a.age + (dt * this.growMul(a, 99)) / ANIMAL.GROW_TIME);
        a.cooldown = Math.max(0, a.cooldown - dt);
        if (a.tamed && a.age >= 1 && a.hunger > 0) this.produce(a, dt);
      }
      this.applyDims(a);
    }
  }

  findMate(a) {
    let best = null, bd = 12;
    for (const o of this.list) {
      if (o === a || o.species !== a.species || o.love <= 0 || o.age < 1) continue;
      const d = Math.hypot(o.pos[0] - a.pos[0], o.pos[2] - a.pos[2]);
      if (d < bd && Math.abs(o.pos[1] - a.pos[1]) < 3) { bd = d; best = o; }
    }
    return best;
  }

  breedPairs() {
    for (const a of this.list) {
      if (a.love <= 0) continue;
      const m = this.findMate(a);
      if (!m || m.id < a.id) continue;
      if (Math.hypot(m.pos[0] - a.pos[0], m.pos[2] - a.pos[2]) > 1.4) continue;
      this.birth(a, m);
    }
  }

  birth(a, b) {
    const ctx = this.ctx;
    a.love = b.love = 0;
    a.cooldown = b.cooldown = ANIMAL.BREED_COOLDOWN;
    if (this.tamedCount() >= this.limit()) { ctx.toast(`목장이 가득 찼어요 (최대 ${this.limit()}마리). 상점에서 동물을 팔거나, 메뉴 → 설정에서 최대 수를 늘릴 수 있어요.`); return; }
    const opts = {};
    // 희귀 동물끼리 짝지으면 돌연변이가 더 잘, 더 희귀한 쪽으로 생긴다
    if (a.ph.mutant && b.ph.mutant) { opts.mutation = 1.5; opts.rareBoost = true; }
    for (const f of [a.loveFood, b.loveFood]) {
      if (f === 'clover') opts.mutation = (opts.mutation || 1) + 1.5;
      const c4 = CLOVER4[f];
      if (c4) {
        opts.mutation = (opts.mutation || 1) + c4.add;
        if (c4.odds && c4.tier > (opts.tier || 0)) { opts.odds = c4.odds; opts.tier = c4.tier; }
      }
      if (f === 'carrot') opts.size = (opts.size || 0) + 0.025;
      if (f === 'wheat' || f === 'seed_wheat') opts.yld = (opts.yld || 0) + 0.02;
    }
    // 0.24: 별가루 (1 행운의 별가루: 돌연변이 아주 잘 · 희귀한 쪽으로, 2 은하수 별가루: 반드시 돌연변이)
    const luck = Math.max(a.lucky | 0, b.lucky | 0);
    if (luck === 1) { opts.mutation = (opts.mutation || 1) + 8; opts.rareBoost = true; }
    if (luck >= 2) { opts.mutation = 100; opts.rareBoost = true; }
    a.lucky = b.lucky = 0;
    const genes = breed(a.species, a.genes, b.genes, ctx.r, opts);
    const mutated = genes.mutated; delete genes.mutated;
    const pos = [(a.pos[0] + b.pos[0]) / 2, Math.max(a.pos[1], b.pos[1]) + 0.2, (a.pos[2] + b.pos[2]) / 2];
    // 0.26 명가 혈통: 부모 가운데 혈통이 있으면 새끼에게 이어진다 (둘 다 있으면 먼저 짝을 찾은 쪽)
    const line = a.line || b.line || undefined;
    const baby = this.create({ species: a.species, genes, tamed: true, affection: 80, hunger: 100, age: 0, name: randomName(ctx.r), home: 'home', pos, parents: [a.name, b.name], line, gen: line ? babyGen(a, b, line) : undefined });
    ctx.fx.hearts(baby, 10);
    ctx.event('birth', { baby, mutated, parents: [a, b] });
  }

  // 모델 위치·애니메이션
  sync(a, dt) {
    const m = a.model;
    // 오리는 물 위에 뜬다
    let lift = 0;
    if (a.species === 'duck' && this.world.get(Math.floor(a.pos[0]), Math.floor(a.pos[1] + 0.05), Math.floor(a.pos[2])) === B_WATER) lift = 0.6;
    m.root.position.set(a.pos[0], a.pos[1] + lift, a.pos[2]);
    m.root.rotation.y = a.yaw;
    const s = this.scale(a);
    if (Math.abs(s - a.builtScale) > 0.001) { m.inner.scale.setScalar(s); a.builtScale = s; }
    // 멀면 한 덩어리 모델 (움직임 없음)
    const c = this.ctx.camPos();
    const dc = Math.hypot(a.pos[0] - c.x, a.pos[1] - c.y, a.pos[2] - c.z);
    setFar(m, m.isFar ? dc > ANIMAL.FAR - 2 : dc > ANIMAL.FAR);
    if (m.isFar) return;
    // 새끼는 머리가 커 보이게
    const hs = a.age < 1 ? 1 + (1 - a.age) * 0.45 : 1;
    m.head.scale.setScalar(hs);
    a.walk += dt * (a.speedNow || 0) * 6;
    const sw = Math.sin(a.walk) * Math.min(0.7, (a.speedNow || 0) * 0.5);
    // 토끼는 깡충깡충
    if (a.species === 'rabbit') m.inner.position.y = (a.speedNow || 0) > 0.2 ? Math.abs(Math.sin(a.walk * 0.8)) * 0.22 : 0;
    // 돌연변이: 빛 테두리가 천천히 숨쉰다 (0.20: 반짝이 가루는 없앰 — 너무 어지러웠다)
    if (m.glow) auraTick(m.glow, this.ctx.now(), a.id * 0.7);
    if (a.fx) this.fxTick(a, m, dt);
    m.legs.forEach((l, i) => { l.rotation.x = (i % 2 === (i >> 1) % 2 ? 1 : -1) * sw; });
    const idle = this.ctx.now() * 1.3 + a.id;
    m.head.position.y = m.headBase.y + Math.sin(idle) * 0.015;
    // 풀 뜯기
    m.head.rotation.x = a.eatT > 0 ? 0.7 : (!a.speedNow || a.speedNow < 0.1) && Math.sin(idle * 0.37) > 0.75 && a.species !== 'chicken' && a.species !== 'duck' ? 0.7 : 0;
  }

  // 0.26 특수 효과: 꽃잎 발자국·하트 방울은 파티클, 반딧불이·구름은 모델에 붙어 움직인다
  fxTick(a, m, dt) {
    const t = this.ctx.now();
    if (m.fxObj) fxAnimate(m.fxObj, t, a.id);
    a.fxT = (a.fxT || 0) - dt;
    if (a.fxT > 0) return;
    const fx = this.ctx.fxLocal ? this.ctx.fxLocal() : this.ctx.fx;
    if (!fx || !fx.sprite) return;
    if (a.fx === 'petals') {
      if ((a.speedNow || 0) > 0.2) { fx.sprite('petal', a.pos[0], a.pos[1] + 0.08, a.pos[2], 0.15, 1.6, 0.2, 0.5); a.fxT = 0.22; } else a.fxT = 0.3;
    } else if (a.fx === 'hearts') {
      fx.sprite('heart', a.pos[0], a.pos[1] + a.body.h + 0.15, a.pos[2], 0.5, 1.6, 0.24, 0.3); a.fxT = 1.1 + Math.random() * 0.6;
    } else a.fxT = 5;
  }

  // ───── 저장 ─────
  // 한 마리의 저장용 정보 (경매에 올린 동물도 이것으로 맡겨 둔다)
  one(a) {
    return {
      id: a.id, species: a.species, genes: a.genes, name: a.name, tamed: a.tamed, affection: Math.round(a.affection), hunger: Math.round(a.hunger),
      age: +a.age.toFixed(3), cooldown: Math.round(a.cooldown), prod: Math.round(a.prod), wool: a.wool, ready: a.ready, follow: a.follow,
      home: a.home, named: !!a.named, pos: a.pos.map((v) => +v.toFixed(2)), yaw: +a.yaw.toFixed(2), parents: a.parents,
      trophy: a.trophy || undefined, trophyTier: a.trophyTier || undefined, followWho: a.followWho || undefined, wear: a.wear || undefined, dye: a.dye || undefined,
      lucky: a.lucky | 0, fx: a.fx || undefined, line: a.line || undefined, gen: a.gen || undefined,
    };
  }

  // ───── 같이하기: 참가자 화면 ─────
  // 방장이 보낸 동물 정보로 만들거나 고친다 (위치는 netMove로 따로 온다)
  netApply(list, del) {
    for (const id of del || []) { const a = this.list.find((x) => x.id === id); if (a) this.remove(a); }
    for (const o of list || []) {
      let a = this.list.find((x) => x.id === o.id);
      if (!a) {
        if (!SPECIES[o.species] || !validGenes(o.species, o.genes)) continue;
        a = this.create({ ...o, pos: o.pos ? o.pos.slice() : [0, 0, 0] });
        a.netPos = a.pos.slice(); a.netYaw = a.yaw;
        continue;
      }
      const wool = a.wool, age = a.age, wear = JSON.stringify([a.wear || null, a.dye || null, a.fx || null]);
      for (const k of NET_FIELDS) if (k in o) a[k] = o[k];
      if (!('wear' in o)) a.wear = undefined;
      if (!('dye' in o)) a.dye = undefined;
      a.wear = cleanWear(a.wear);
      a.dye = cleanDye(a.dye, a.wear);
      if (!('trophy' in o)) a.trophy = undefined;
      if (!('trophyTier' in o)) a.trophyTier = undefined;
      if (!('followWho' in o)) a.followWho = undefined;
      if (a.wool !== wool || JSON.stringify([a.wear || null, a.dye || null, a.fx || null]) !== wear) this.rebuild(a);
      if (a.age !== age) this.applyDims(a);
    }
  }
  // 위치: [[id, x, y, z, yaw] …] (100배 정수)
  netMove(arr) {
    if (!arr.length) return;
    const byId = new Map(this.list.map((a) => [a.id, a]));
    for (const [id, x, y, z, yaw] of arr) {
      const a = byId.get(id);
      if (!a) continue;
      a.netPos = [x / 100, y / 100, z / 100]; a.netYaw = yaw / 100;
    }
  }
  // 받은 위치로 부드럽게 옮기고 모습만 움직인다 (생각·번식은 방장 폰이 한다)
  remoteUpdate(dt) {
    const k = 1 - Math.exp(-dt * 12);
    for (const a of this.list) {
      if (a.netPos) {
        const dx = a.netPos[0] - a.pos[0], dy = a.netPos[1] - a.pos[1], dz = a.netPos[2] - a.pos[2];
        if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 6) { a.pos[0] = a.netPos[0]; a.pos[1] = a.netPos[1]; a.pos[2] = a.netPos[2]; }
        else { a.pos[0] += dx * k; a.pos[1] += dy * k; a.pos[2] += dz * k; }
        const sp = Math.hypot(dx, dz) * k / Math.max(dt, 1e-3);
        a.speedNow = (a.speedNow || 0) * 0.8 + Math.min(4, sp) * 0.2;
        let d = a.netYaw - a.yaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        a.yaw += d * Math.min(1, dt * 10);
      }
      if (a.eatT > 0) a.eatT -= dt;
      this.sync(a, dt);
    }
  }
  toJSON() { return this.list.map((a) => this.one(a)); }
  load(list) {
    for (const a of [...this.list]) this.remove(a);
    for (const o of list || []) {
      if (!SPECIES[o.species] || !validGenes(o.species, o.genes)) continue;
      this.create(o);
    }
  }
}
