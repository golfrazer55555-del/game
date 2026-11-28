// 모든 소스 파일의 문법 검사 (브라우저 없이)
import { readdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...await walk(p)); else if (p.endsWith('.js') || p.endsWith('.mjs')) out.push(p);
  }
  return out;
}
const files = [...await walk(join(root, 'src')), join(root, 'sw.js')];
let bad = 0;
for (const f of files) {
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); }
  catch (e) { bad++; console.error(String(e.stderr || e.message)); }
}
console.log(bad ? `문법 오류 ${bad}개` : `문법 OK (${files.length}개 파일)`);
process.exit(bad ? 1 : 0);
