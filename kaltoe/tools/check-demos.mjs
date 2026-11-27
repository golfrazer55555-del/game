#!/usr/bin/env node
// js/demos.js 에 저장된 "인턴의 시범"이 지금 방 구조에서도 그대로 깨지는지 다시 돌려 본다 (몇 초).
//   node tools/check-demos.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { load, replay } from './solve.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const KT = load();
globalThis.window = { KT };
vm.runInThisContext(fs.readFileSync(path.join(root, 'js', 'demos.js'), 'utf8'));
const demos = KT.demos || {};
function unpack(str) {
  const out = [];
  for (const tok of str.split(' ')) {
    const m = /^([lrjd-]+?)(\d+)$/.exec(tok);
    if (!m) continue;
    const i = { l: m[1].includes('l'), r: m[1].includes('r'), j: m[1].includes('j'), d: m[1].includes('d') };
    for (let k = 0; k < +m[2]; k++) out.push(i);
  }
  return out;
}
let bad = 0;
KT.rooms.forEach((R, ri) => {
  const d = demos[R.id];
  if (!d) { console.log(`${R.id.padEnd(5)} 시범 없음`); bad++; return; }
  const r = replay(KT, ri, unpack(d));
  console.log(`${R.id.padEnd(5)} ${R.name.padEnd(12)} ${r.ok ? `통과 (${(r.t / 60).toFixed(1)}초)` : '실패 ' + JSON.stringify(r)}`);
  if (!r.ok) bad++;
});
process.exit(bad ? 1 : 0);
