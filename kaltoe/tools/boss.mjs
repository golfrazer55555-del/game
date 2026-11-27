#!/usr/bin/env node
// 보스전(5-3)을 정말 이길 수 있는지 확인한다.
// 한 번에 끝까지 찾기엔 길어서, "부장님 체력이 하나 줄 때까지"를 한 구간으로 끊어 차례로 탐색한다.
//   node tools/boss.mjs [--max 600000]
import { load, solveSegment, beamSegment, packInputs, writeDemoJs } from './solve.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const max = args.includes('--max') ? +args[args.indexOf('--max') + 1] : 500000;
const KT = load();
const C = KT.core;
const W = C.W;
const ri = KT.rooms.findIndex((r) => r.id === '5-3');
let state = C.initRoom(ri, {});
const inputs = [];
const boss = (s) => s.ents.find((e) => e.t === 'boss');
const t0 = Date.now();
for (let hp = 3; hp > 0; hp--) {
  const res = beamSegment(KT, state, { width: +(args[args.indexOf('--width') + 1]) || 1200, K: 4, steps: 600 },
    (s) => {
      const b = boss(s), p = s.p, px = p.x + p.w / 2, py = p.y + p.h;
      if (b.st === 'stun') return 1000 - Math.hypot(px - (b.x + b.w / 2), py - b.y);
      let sc = Math.min(110, Math.abs(px - (b.x + b.w / 2))) + (p.y < 120 ? 20 : 0);
      for (const e of s.ents) if (e.t === 'proj') sc -= Math.max(0, 45 - Math.hypot(e.x + e.w / 2 - px, e.y + e.h / 2 - (p.y + 11))) * 1.5;
      return sc;
    },
    (s) => { const b = boss(s); return b && b.hp < hp; });
  if (!res.ok) { console.log(`체력 ${hp}에서 실패 (탐색 ${res.expanded}, 단계 ${res.at})`); process.exit(1); }
  inputs.push(...res.inputs);
  state = res.state;
  console.log(`부장님 체력 ${hp} → ${hp - 1}  (${(inputs.length / 60).toFixed(1)}초, 탐색 ${res.expanded})`);
}
// 쓰러진 뒤 나오는 방문까지
const res = beamSegment(KT, state, { width: 300, K: 4, steps: 200 },
  (s) => { const d = s.ents.find((e) => e.t === 'door'); const p = s.p; const [gx, gy] = d ? [d.x + 8, d.y + 16] : [W / 2, 180]; return -Math.hypot(p.x + 5 - gx, p.y + 11 - gy); },
  (s) => !!s.done);
if (!res.ok) { console.log('문까지 가지 못함'); process.exit(1); }
inputs.push(...res.inputs);
// 처음부터 다시 돌려 확인
const s = C.initRoom(ri, {});
let ok = false;
for (const i of inputs) { C.step(s, i); if (s.dead) break; if (s.done) { ok = true; break; } }
console.log(`보스전 ${ok ? '클리어 확인' : '재생 실패'}: ${(inputs.length / 60).toFixed(1)}초, ${Date.now() - t0}ms`);
if (args.includes('--save')) {
  const p = path.join(here, 'solutions.json');
  const sols = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : {};
  sols['5-3'] = packInputs(inputs);
  fs.writeFileSync(p, JSON.stringify(sols, null, 1) + '\n');
  writeDemoJs(sols);
}
process.exit(ok ? 0 : 1);
