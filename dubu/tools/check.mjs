// 두부멘탈 자동 검증기.
// 게임과 똑같은 물리 코드(js/world.js)를 Node에서 돌려서, 각 스테이지의 시작점에서
// 골까지 실제로 갈 수 있는지 너비 우선 탐색(BFS)으로 확인한다.
//
//   node tools/check.mjs            전체 스테이지 검사
//   node tools/check.mjs fall       한 스테이지만
//   node tools/check.mjs fall --map 맵을 글자로 출력(탐색이 닿은 곳은 o)
//
// 탐색 단위(노드)는 "바닥에 서 있음 / 벽에 매달림 / 공중에서 대시가 다시 생김" 세 가지.
// 노드마다 [방향 × 점프 길이 × 대시 시점 × 대시 방향] 조합을 전부 시뮬레이션한다.
// 움직이는 위험물(톱니·불·팝업 등)은 빼고 지형만 본다. 즉 "지형상 깰 수 있는가"를 증명한다.
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const ctx = vm.createContext({ console, Math, Object, Array, Map, Set, Uint8Array, Error, JSON, Number });
for (const f of ['js/world.js', 'js/levels.js']) vm.runInContext(readFileSync(join(here, '..', f), 'utf8'), ctx, { filename: f });
const W = ctx.DUBU_WORLD;
const LEVELS = ctx.DUBU_LEVELS;
const { Level, DT, PHYS, TS, T } = W;

const args = process.argv.slice(2);
const only = args.find(a => !a.startsWith('--'));
const showMap = args.includes('--map');
const maxArg = args.find(a => a.startsWith('--max='));
const MAX_NODES = maxArg ? Number(maxArg.slice(6)) : 9000;

const NOI = { left: false, right: false, up: false, down: false, jump: false, jumpPressed: false, dash: false, dashPressed: false };
const DIRS8 = [[1, 0], [-1, 0], [0, -1], [0, 1], [1, -1], [-1, -1], [1, 1], [-1, 1]];

function makeLevel(def) {
  const L = new Level(def, null, { headless: true, staticOnly: true });
  const c = def.check || {};
  if (c.setup) c.setup(L);
  if (c.static) for (const [x, y, w] of c.static) for (let i = 0; i < w; i++) L.setTile(x + i, y, T.ONEWAY);
  return L;
}

function snap(L) {
  return {
    p: Object.assign({}, L.player), grav: L.grav, time: L.time, won: L.won,
    tiles: L.tiles.slice(), eaten: new Map(L.eaten),
    ents: L.ents.map(e => Object.assign({}, e)), entList: L.ents.slice(),
    trig: L.triggers.map(t => [t.fired, t.inside]),
    flags: Object.assign({}, L.flags), invert: L.invert, swap: L.swap, mirror: L.mirror,
  };
}
function restore(L, s) {
  L.ents = s.entList.slice();
  for (let i = 0; i < s.entList.length; i++) Object.assign(s.entList[i], s.ents[i]);
  Object.assign(L.player, s.p);
  L.grav = s.grav; L.time = s.time; L.won = s.won;
  L.tiles.set(s.tiles); L.eaten = new Map(s.eaten);
  L.triggers.forEach((t, i) => { t.fired = s.trig[i][0]; t.inside = s.trig[i][1]; });
  L.flags = Object.assign({}, s.flags); L.invert = s.invert; L.swap = s.swap; L.mirror = s.mirror;
}

// 행동 하나를 시뮬레이션. plan(f) → 입력. 결과: {kind, snap}
function simulate(L, plan, maxF, mode) {
  const p = L.player;
  let air = 0, slideF = 0, prevD = p.dashes, prevVy = p.vy;
  let wasDanger = p.danger;
  for (let f = 0; f < maxF; f++) {
    const inp = toPhysical(L, plan(f));
    L.step(inp, DT);
    if (p.dead) return { kind: 'dead' };
    if (L.won) return { kind: 'goal' };
    const g = L.grav;
    if (!p.onGround) air++;
    // 스펀지에 튕김 / 공중에서 고추 → 공중 노드
    const bounced = p.vy * g <= -PHYS.SPRING_V + 1 && prevVy * g > -PHYS.SPRING_V + 1;
    if (!p.onGround && f > 0 && (bounced || (prevD < 1 && p.dashes >= 1))) return { kind: 'air', snap: snap(L) };
    // 얼굴이 하얘진 순간(이대로 떨어지면 으깨짐) → 여기서 대시할지 고르는 공중 노드
    if (p.danger && !wasDanger && p.dashes > 0) return { kind: 'air', snap: snap(L) };
    wasDanger = p.danger;
    prevD = p.dashes; prevVy = p.vy;
    if (air > 2 && p.onGround) return { kind: 'ground', snap: snap(L) };
    if (p.sliding) slideF++; else slideF = 0;
    if (mode !== 'wall' && slideF >= 2 && f > 3) return { kind: 'wall', snap: snap(L) };
    if (mode === 'wall' && slideF >= 2 && f > 8) return { kind: 'wall', snap: snap(L) };
  }
  if (p.onGround) return { kind: 'ground', snap: snap(L) };
  return { kind: 'timeout' };
}

// 탐색 계획은 '의도'(오른쪽으로, 점프)로 짜고, 스테이지가 조작을 바꿔 놨으면 실제 버튼으로 바꿔 누른다
function toPhysical(L, o) {
  if (!L.invert && !L.swap) return o;
  const r = Object.assign({}, o);
  if (L.invert) { r.left = o.right; r.right = o.left; }
  if (L.swap) { r.jump = o.dash; r.jumpPressed = o.dashPressed; r.dash = o.jump; r.dashPressed = o.jumpPressed; }
  return r;
}
function inputFor(D, extra) { const o = Object.assign({}, NOI, extra || {}); if (D > 0) o.right = true; if (D < 0) o.left = true; return o; }

function plansGround() {
  const out = [];
  for (const D of [-1, 0, 1]) {
    for (const jump of ['none', 'short', 'full']) {
      if (jump === 'none' && D === 0) continue;
      for (const steer of D === 0 ? ['hold'] : ['hold', 'stop']) {
        const dashOpts = [null];
        for (const t of [5, 14, 26]) for (const d of DIRS8) dashOpts.push([t, d]);
        for (const dash of dashOpts) {
          if (jump === 'none' && steer === 'stop') continue;
          out.push({ D, jump, steer, dash });
        }
      }
    }
  }
  for (const D of [-1, 1]) for (const k of [10, 30, 80]) out.push({ D, walk: k });
  return out;
}
function plansWall() {
  const out = [];
  for (const D of [-1, 0, 1]) for (const jump of ['short', 'full']) {
    const dashOpts = [null];
    for (const t of [6, 14, 26]) for (const d of DIRS8) dashOpts.push([t, d]);
    for (const dash of dashOpts) out.push({ wj: true, D, jump, dash });
  }
  for (const k of [10, 30]) out.push({ slide: k });
  out.push({ drop: true });
  return out;
}
function plansAir() {
  const out = [];
  for (const D of [-1, 0, 1]) {
    out.push({ D, air: true, dash: null });
    for (const t of [0, 8, 18, 26, 36]) for (const d of DIRS8) out.push({ D, air: true, dash: [t, d] });
  }
  return out;
}
const PG = plansGround(), PW = plansWall(), PA = plansAir();

function runPlan(L, node, pl) {
  const p = L.player;
  if (pl.walk) {
    return simulate(L, f => inputFor(f < pl.walk ? pl.D : 0), pl.walk + 160, 'ground');
  }
  if (pl.slide) {
    const wd = p.wallDir || p.lastWall;
    return simulate(L, f => inputFor(f < pl.slide ? wd : 0), pl.slide + 4, 'wall');
  }
  if (pl.drop) {
    const wd = p.wallDir || p.lastWall;
    return simulate(L, () => inputFor(-wd), 200, 'wall');
  }
  if (node.kind === 'ground' && pl.D !== 0) p.vx = pl.D * PHYS.RUN;
  let tLeft = -1;
  return simulate(L, f => {
    let D = pl.D;
    if (pl.steer === 'stop' && f > 30) D = 0;
    const o = inputFor(D);
    if (pl.wj) { if (f === 0) o.jumpPressed = true; o.jump = f < (pl.jump === 'short' ? 4 : 70); }
    else if (!pl.air) {
      if (pl.jump !== 'none') { if (f === 0) o.jumpPressed = true; o.jump = f < (pl.jump === 'short' ? 4 : 70); }
    } else o.jump = true;
    if (pl.dash) {
      let t0 = 0;
      if (!pl.air && pl.jump === 'none') { if (tLeft < 0 && !p.onGround) tLeft = f; t0 = tLeft < 0 ? 1e9 : tLeft; }
      if (f === t0 + pl.dash[0]) {
        const [dx, dy] = pl.dash;
        o.left = dx < 0; o.right = dx > 0; o.up = dy < 0; o.down = dy > 0; o.dashPressed = true;
      }
    }
    return o;
  }, 220, node.kind === 'wall' ? 'wall' : 'ground');
}

function keyOf(kind, s) {
  const p = s.p;
  let k = `${kind}|${Math.round(p.x / 3)}|${Math.round(p.y / 3)}|${s.grav}|${p.dashes}`;
  if (kind === 'air') k += `|${Math.round(p.vx / 40)}|${Math.round(p.vy / 50)}`;
  if (kind === 'wall') k += `|${p.wallDir || p.lastWall}`;
  // 무너지는 블록/숨은 블록 상태도 구분
  return k;
}

// 우선순위 큐 (골에 가까운 노드부터 펼친다: 탐색이 훨씬 빨리 끝난다)
class Heap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(v, pr) {
    const a = this.a; a.push([pr, v]); let i = a.length - 1;
    while (i > 0) { const j = (i - 1) >> 1; if (a[j][0] <= a[i][0]) break; [a[i], a[j]] = [a[j], a[i]]; i = j; }
  }
  pop() {
    const a = this.a; const top = a[0]; const last = a.pop();
    if (a.length) {
      a[0] = last; let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1; let m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break; [a[i], a[m]] = [a[m], a[i]]; i = m;
      }
    }
    return top[1];
  }
}

function solve(def) {
  const L = makeLevel(def);
  const goal = L.ents.find(e => e.type === 'goal' || e.type === 'runpot');
  const gp = goal.type === 'runpot' ? goal.pts[goal.pts.length - 1] : [goal.x, goal.y];
  const start = { kind: 'ground', snap: snap(L) };
  restore(L, start.snap);
  for (let i = 0; i < 30; i++) L.step(NOI, DT);
  start.snap = snap(L);
  const seen = new Set([keyOf('ground', start.snap)]);
  const heap = new Heap();
  const pri = (n) => Math.hypot(n.snap.p.x - gp[0], (n.snap.p.y - gp[1]) * 1.3);
  heap.push(start, pri(start));
  const visited = [];
  let sims = 0, count = 1;
  const t0 = Date.now();
  while (heap.size && count < MAX_NODES) {
    const node = heap.pop();
    visited.push(node);
    const plans = node.kind === 'ground' ? PG : node.kind === 'wall' ? PW : PA;
    for (const pl of plans) {
      restore(L, node.snap);
      const r = runPlan(L, node, pl);
      sims++;
      if (r.kind === 'goal') return { ok: true, nodes: count, sims, ms: Date.now() - t0, visited, L };
      if (r.kind === 'ground' || r.kind === 'wall' || r.kind === 'air') {
        const k = keyOf(r.kind, r.snap);
        if (!seen.has(k)) { seen.add(k); count++; const n = { kind: r.kind, snap: r.snap }; heap.push(n, pri(n)); }
      }
    }
  }
  return { ok: false, nodes: count, sims, ms: Date.now() - t0, visited, L, capped: count >= MAX_NODES };
}

function dumpMap(L, visited) {
  const rows = [];
  const mark = new Set(visited.map(n => `${Math.floor((n.snap.p.x + 5) / TS)},${Math.floor((n.snap.p.y + 5) / TS)}`));
  const inv = {}; for (const [ch, t] of Object.entries(W.TILE_CHARS)) if (!(t in inv) && ch !== ' ') inv[t] = ch;
  inv[T.HIDDEN_ON] = '#';
  const ents = {};
  for (const e of L.ents) ents[`${Math.floor(e.x / TS)},${Math.floor(e.y / TS)}`] = ({ goal: 'G', checkpoint: 'C', crumble: '~', sign: 's', textplat: '_', tipplat: '_' })[e.type] || '';
  for (let y = 0; y < L.h; y++) {
    let s = '';
    for (let x = 0; x < L.w; x++) {
      const k = `${x},${y}`;
      if (mark.has(k)) s += 'o';
      else if (ents[k]) s += ents[k];
      else s += inv[L.tile(x, y)] || '.';
    }
    rows.push(String(y).padStart(3) + ' ' + s);
  }
  return rows.join('\n');
}

/* 보스 시뮬레이션: 약점이 대시로 닿는 높이인지, 패턴이 끝까지 돌아가는지 */
function bossCheck(def) {
  const L = new Level(def, null, { headless: true });
  L.def = Object.assign({}, def, { godMode: true });
  const p = L.player;
  const boss = L.ents.find(e => e.type === 'boss');
  let hits = 0, t = 0;
  // 간단한 봇: 젓가락이 박히면 약점 밑으로 가서 점프 후 위로 대시
  let plan = null, pf = 0;
  while (t < 240 && boss.state !== 'gone') {
    let inp = Object.assign({}, NOI);
    if (boss.state === 'stuck' && !plan) { plan = 'go'; pf = 0; }
    if (plan === 'go') {
      const onFloor = p.y > 200;
      const wx = onFloor ? boss.x : (p.x < 240 ? 9 * TS : 21 * TS);   // 선반 위면 먼저 바닥으로 내려간다
      const dx = wx - (p.x + p.w / 2);
      if (!onFloor || Math.abs(dx) > 18) { inp.right = dx > 0; inp.left = dx < 0; }
      else if (p.onGround) { plan = 'jump'; pf = 0; }
    }
    if (plan === 'jump') {
      inp.jump = true; if (pf === 0) inp.jumpPressed = true;
      if (pf === 14) { inp.dashPressed = true; inp.up = true; const dx = boss.x - (p.x + p.w / 2); inp.right = dx > 4; inp.left = dx < -4; }
      pf++;
      if (pf > 60) plan = null;
    }
    if (boss.state !== 'stuck' && plan !== 'jump') plan = null;
    const before = boss.hp;
    L.step(inp, DT); t += DT;
    if (boss.hp < before) hits++;
  }
  return { ok: boss.state === 'gone', hits, t: t.toFixed(1) };
}

let fail = 0;
for (const def of LEVELS) {
  if (only && def.id !== only) continue;
  if (def.id === 'boss') {
    const r = bossCheck(def);
    console.log(`${r.ok ? 'OK ' : 'NG '} ${def.num} ${def.name.padEnd(10)}  보스 봇이 ${r.hits}번 때려서 ${r.ok ? '격파' : '실패'} (${r.t}초)`);
    if (!r.ok) fail++;
    continue;
  }
  const r = solve(def);
  console.log(`${r.ok ? 'OK ' : 'NG '} ${def.num} ${def.name.padEnd(10)}  노드 ${String(r.nodes).padStart(5)} · 시뮬 ${String(r.sims).padStart(7)} · ${(r.ms / 1000).toFixed(1)}초${r.capped ? ' (노드 한도)' : ''}`);
  if (!r.ok) fail++;
  if (showMap || !r.ok) console.log(dumpMap(r.L, r.visited));
}
process.exit(fail ? 1 : 0);
