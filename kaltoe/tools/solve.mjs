#!/usr/bin/env node
// 방마다 "정말 깰 수 있나"를 컴퓨터가 직접 찾아본다.
// 시뮬레이션이 결정론적이라서, 입력을 조금씩 바꿔 가며 가중 A* 탐색으로 문까지 가는 길을 찾는다.
//   node tools/solve.mjs            모든 방
//   node tools/solve.mjs 1-3 2-1    고른 방만
//   --max 600000                    탐색할 상태 수 한도
//   --save                          찾은 입력을 tools/solutions.json 에 저장 (시범 플레이 재생용)
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');

export function load() {
  globalThis.KT = {};
  for (const f of ['core.js', 'ents.js', 'levels.js']) vm.runInThisContext(fs.readFileSync(path.join(root, 'js', f), 'utf8'), { filename: f });
  return globalThis.KT;
}

// 한 번에 K프레임 동안 유지하는 입력 묶음
const ACTS = [
  { r: 1, j: 1 }, { l: 1, j: 1 }, { j: 1 }, { r: 1 }, { l: 1 }, {},
];
const ACT_DOWN = { d: 1 };

class Heap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(n) {
    const a = this.a; a.push(n);
    let i = a.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (a[p].f <= a[i].f) break; [a[p], a[i]] = [a[i], a[p]]; i = p; }
  }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last; let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1; let m = i;
        if (l < a.length && a[l].f < a[m].f) m = l;
        if (r < a.length && a[r].f < a[m].f) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]]; i = m;
      }
    }
    return top;
  }
}

function goal(KT, s) {
  const { W, H, T } = KT.core;
  const R = KT.rooms[s.ri];
  if (R.solveGoal) {
    const g = R.solveGoal(s);
    if (g) return [g[0] * T, g[1] * T];
  }
  const d = s.ents.find((e) => e.t === 'door' && e.kind !== 'mimic' && e.kind !== 'fake');
  if (d) return [d.x + d.w / 2, d.y + d.h / 2];
  const o = R.open || '';
  const p = s.p;
  if (o.includes('R')) return [W + 20, p.y];
  if (o.includes('B')) return [p.x, H + 30];
  if (o.includes('L')) return [-20, p.y];
  if (o.includes('T')) return [p.x, -30];
  return [p.x, p.y];
}

function entSig(e) {
  switch (e.t) {
    case 'sign': case 'npc': case 'flood': return '';
    case 'coffee': return e.on ? 'c1' : 'c' + Math.floor(e.cd / 8);
    case 'door': return `${e.x | 0},${e.y | 0},${e.runs || 0},${e.mv ? e.mv.t : ''}`;
    case 'popspike': return e.popped ? 'p1' : 'p0';
    case 'watcher': return `${e.pi},${e.pt >> 3},${e.turn >> 2}`;
    case 'mugung': return `${e.ph}${e.tm >> 2}`;
    case 'boss': return `${e.st}${e.tm >> 2},${e.x | 0},${e.y | 0},${e.hp}`;
    case 'key': return '';
    case 'soju': return 'j';
    default: return `${e.st || ''}${e.x | 0},${e.y | 0}`;
  }
}

let CO = 2;
function key(s, tq) {
  const p = s.p;
  let k = `${Math.round(p.x / CO)},${Math.round(p.y / CO)},${Math.round(p.vx * 2)},${Math.round(p.vy)},${p.ground ? 1 : 0}${p.air}${p.lock}${p.jumping ? 1 : 0}${p.prevJump ? 1 : 0}${p.buf > 0 ? 1 : 0}${s.drunk ? 1 : 0},${s.gver}`;
  for (const e of s.ents) k += '|' + entSig(e);
  for (const c in s.crumb) { const cb = s.crumb[c]; k += `#${c}${cb.gone ? 'g' : ''}${cb.t >> 3}`; }
  for (const f in s.flags) k += '!' + f;
  for (const f in s.perm) k += '~' + f;
  if (s.vars.code) k += '$' + s.vars.code;
  for (const v in s.vars) if (v !== 'code') k += '&' + v + s.vars[v];
  if (tq) k += '@' + (Math.floor(s.t / 4) % tq);
  return k;
}

// 한 구간 탐색: start 상태에서 시작해 done(s)가 참이 되는 입력을 찾는다
function search(KT, start, cfg, acts, goalFn, doneFn) {
  const C = KT.core;
  const h = (s) => { const [gx, gy] = goalFn(s); return Math.hypot(gx - (s.p.x + s.p.w / 2), gy - (s.p.y + s.p.h / 2)) / C.PH.run; };
  const heap = new Heap();
  const seen = new Set([key(start, cfg.tq)]);
  heap.push({ s: start, par: null, a: -1, g: 0, f: h(start) * cfg.w });
  let expanded = 0, best = Infinity;
  while (heap.size && expanded < cfg.max) {
    const node = heap.pop();
    expanded++;
    for (let ai = 0; ai < acts.length; ai++) {
      const s = C.snapshot(node.s);
      let dead = false, used = 0, hit = false;
      const nf = acts[ai].n || cfg.K;
      for (let k = 0; k < nf; k++) {
        C.step(s, acts[ai]); used++;
        if (s.dead) { dead = true; break; }
        if (doneFn(s)) { hit = true; break; }
        if (s.done) break;
      }
      if (dead) continue;
      const child = { s, par: node, a: ai, g: node.g + used, n: used };
      if (hit) {
        const seq = [];
        for (let n = child; n.par; n = n.par) seq.push([n.a, n.n]);
        seq.reverse();
        const inputs = [];
        for (const [a, n] of seq) for (let i = 0; i < n; i++) inputs.push(acts[a]);
        return { ok: true, inputs, expanded, state: s };
      }
      if (s.done) continue;
      const kk = key(s, cfg.tq);
      if (seen.has(kk)) continue;
      seen.add(kk);
      const hh = h(s);
      if (hh < best) best = hh;
      child.f = child.g + hh * cfg.w;
      heap.push(child);
    }
    node.s = null;
  }
  return { ok: false, expanded, best: Math.round(best * C.PH.run) };
}

// 상태 하나에서 시작해 done(s)까지 가는 입력 찾기 (보스전처럼 따로 쪼갤 때)
export function solveSegment(KT, start, opt, goalFn, doneFn) {
  const cfg = Object.assign({ K: 4, tq: 0, w: 2.5, max: 400000, co: 2 }, opt || {});
  CO = cfg.co;
  let acts = ACTS;
  if (cfg.wait) acts = acts.concat([{ n: cfg.wait }]);
  return search(KT, start, cfg, acts, goalFn, doneFn);
}

// 빔 탐색: 모든 후보가 같은 시각에 함께 전진하고, 매 단계 점수 좋은 상태만 width개 남긴다.
// 보스전처럼 길고 시간에 따라 상황이 바뀌는 구간에 쓴다.
export function beamSegment(KT, start, opt, scoreFn, doneFn) {
  const C = KT.core;
  const cfg = Object.assign({ width: 1500, K: 4, steps: 400 }, opt || {});
  const acts = ACTS.concat([{ d: 1 }]);
  let beam = [{ s: start, par: null, a: -1, n: 0 }];
  let expanded = 0;
  for (let step = 0; step < cfg.steps; step++) {
    const next = new Map();
    for (const node of beam) {
      for (let ai = 0; ai < acts.length; ai++) {
        const s = C.snapshot(node.s);
        let dead = false, hit = false, used = 0;
        for (let k = 0; k < cfg.K; k++) { C.step(s, acts[ai]); used++; if (s.dead) { dead = true; break; } if (doneFn(s)) { hit = true; break; } }
        expanded++;
        if (dead) continue;
        const child = { s, par: node, a: ai, n: used };
        if (hit) {
          const seq = [];
          for (let n = child; n.par; n = n.par) seq.push([n.a, n.n]);
          seq.reverse();
          const inputs = [];
          for (const [a, n] of seq) for (let i = 0; i < n; i++) inputs.push(acts[a]);
          return { ok: true, inputs, expanded, state: s };
        }
        const p = s.p;
        const k = `${Math.round(p.x / 3)},${Math.round(p.y / 3)},${Math.sign(Math.round(p.vx))},${Math.round(p.vy)},${p.ground ? 1 : 0}${p.prevJump ? 1 : 0}`;
        child.sc = scoreFn(s);
        const old = next.get(k);
        if (!old || old.sc < child.sc) next.set(k, child);
      }
      node.s = node.par ? null : node.s;
    }
    beam = [...next.values()].sort((a, b) => b.sc - a.sc).slice(0, cfg.width);
    if (!beam.length) return { ok: false, expanded, at: step };
  }
  return { ok: false, expanded, at: cfg.steps };
}

export function solve(KT, ri, opt = {}) {
  const C = KT.core;
  const R = KT.rooms[ri];
  const cfg = Object.assign({ K: 4, tq: 0, w: 2.5, max: 400000, down: false, co: 2, way: [] }, R.solve || {}, opt);
  CO = cfg.co;
  let acts = cfg.down ? ACTS.concat([ACT_DOWN]) : ACTS;
  if (cfg.wait) acts = acts.concat([{ n: cfg.wait }]);
  let state = C.initRoom(ri, opt.perm || {});
  const inputs = [];
  let expanded = 0;
  // 중간 지점 (발 위치, 타일 단위)
  for (const w of cfg.way) {
    // [열, 줄] = 발이 그 자리에 닿기 / { c, r, code } = 도어락 번호가 code가 되기
    const wc = Array.isArray(w) ? w[0] : w.c, wr = Array.isArray(w) ? w[1] : w.r;
    const wx = wc * C.T, wy = wr * C.T;
    const done = Array.isArray(w)
      ? (s) => s.p.ground && Math.abs(s.p.x + s.p.w / 2 - wx) < 10 && Math.abs(s.p.y + s.p.h - wy) < 4
      : w.flag ? (s) => !!s.perm[w.flag]
      : (s) => (s.vars.code || '') === w.code || (w.code === '8282' && s.vars.unlocked);
    const res = search(KT, state, cfg, acts, () => [wx, wy - 11], done);
    expanded += res.expanded;
    if (!res.ok) return { ok: false, expanded, best: res.best, at: `중간지점 ${JSON.stringify(w)}` };
    inputs.push(...res.inputs);
    state = res.state;
  }
  const res = search(KT, state, cfg, acts, (s) => goal(KT, s), (s) => !!s.done);
  expanded += res.expanded;
  if (!res.ok) return { ok: false, expanded, best: res.best };
  inputs.push(...res.inputs);
  return { ok: true, frames: inputs.length, expanded, inputs, how: res.state.done };
}

// 찾은 입력을 처음부터 다시 돌려서 정말 문까지 가는지 확인
export function replay(KT, ri, inputs, perm) {
  const C = KT.core;
  const s = C.initRoom(ri, perm || {});
  for (const inp of inputs) { C.step(s, inp); if (s.dead) return { ok: false, dead: s.dead.cause, t: s.t }; if (s.done) return { ok: true, t: s.t }; }
  return { ok: false, t: s.t, end: [s.p.x, s.p.y] };
}

// 입력을 짧게 적는다: "r j 12" 같은 묶음
export function packInputs(inputs) {
  const out = [];
  let prev = null, n = 0;
  const code = (i) => (i.l ? 'l' : '') + (i.r ? 'r' : '') + (i.j ? 'j' : '') + (i.d ? 'd' : '') || '-';
  for (const i of inputs) {
    const c = code(i);
    if (c === prev) n++;
    else { if (prev !== null) out.push(prev + n); prev = c; n = 1; }
  }
  if (prev !== null) out.push(prev + n);
  return out.join(' ');
}

// 게임이 읽는 시범 플레이 파일 (js/demos.js)
export function writeDemoJs(sols) {
  const body = Object.keys(sols).sort().map((k) => `  '${k}': '${sols[k]}',`).join('\n');
  fs.writeFileSync(path.join(root, 'js', 'demos.js'), `// 자동 생성: node tools/solve.mjs --save (손으로 고치지 마세요)\n// 방마다 컴퓨터가 찾은 클리어 입력. "인턴의 시범"에서 그대로 재생한다.\nwindow.KT.demos = {\n${body}\n};\n`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const opt = {};
  const ids = [];
  let save = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--max') opt.max = +args[++i];
    else if (args[i] === '--w') opt.w = +args[++i];
    else if (args[i] === '--co') opt.co = +args[++i];
    else if (args[i] === '--save') save = true;
    else ids.push(args[i]);
  }
  const KT = load();
  const list = KT.rooms.map((r, i) => i).filter((i) => !ids.length || ids.includes(KT.rooms[i].id));
  const solPath = path.join(here, 'solutions.json');
  const sols = save && fs.existsSync(solPath) ? JSON.parse(fs.readFileSync(solPath, 'utf8')) : {};
  let fail = 0;
  for (const ri of list) {
    const R = KT.rooms[ri];
    if (R.solve && R.solve.skip) { console.log(`${R.id.padEnd(5)} ${R.name.padEnd(12)} 건너뜀 (${R.solve.skip})`); continue; }
    const t0 = Date.now();
    const res = solve(KT, ri, opt);
    const ms = Date.now() - t0;
    if (res.ok) {
      const rp = replay(KT, ri, res.inputs);
      const sec = (res.frames / 60).toFixed(1);
      console.log(`${R.id.padEnd(5)} ${R.name.padEnd(12)} 성공  ${sec}초  탐색 ${res.expanded}  ${ms}ms  재생:${rp.ok ? '확인' : '실패 ' + JSON.stringify(rp)}`);
      if (save) sols[R.id] = packInputs(res.inputs);
      if (!rp.ok) fail++;
    } else {
      fail++;
      console.log(`${R.id.padEnd(5)} ${R.name.padEnd(12)} 실패  탐색 ${res.expanded}  남은 거리 ${res.best}px ${res.at || ''} ${ms}ms`);
    }
  }
  if (save) {
    fs.writeFileSync(solPath, JSON.stringify(sols, null, 1) + '\n');
    writeDemoJs(sols);
  }
  process.exit(fail ? 1 : 0);
}
