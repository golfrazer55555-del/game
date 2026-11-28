// 두부멘탈 한 파일 배포본 만들기.
//   node tools/bundle.mjs              → dist/index.html  (HTML 한 장. 웹 게임 포털 업로드용)
//   node tools/bundle.mjs --fragment   → dist/fragment.html (문서 껍데기 없이 본문만. 다른 페이지에 끼워 넣는 용도)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let html = readFileSync(join(root, 'index.html'), 'utf8');

html = html.replace(/<script src="(js\/[\w.-]+\.js)"><\/script>/g, (_, src) => {
  const code = readFileSync(join(root, src), 'utf8');
  if (code.includes('</script')) throw new Error(`${src} 안에 </script 문자열이 있어서 인라인할 수 없음`);
  return `<script>/* ${src} */\n${code}</script>`;
});

const fragment = process.argv.includes('--fragment');
if (fragment) {
  html = html
    .replace(/<!doctype html>\s*/i, '')
    .replace(/<html[^>]*>\s*/i, '').replace(/<\/html>\s*/i, '')
    .replace(/<head>\s*/i, '').replace(/<\/head>\s*/i, '')
    .replace(/<body>\s*/i, '').replace(/<\/body>\s*/i, '')
    .replace(/<meta charset="utf-8">\s*/i, '')
    .replace(/<meta name="viewport"[^>]*>\s*/i, '');
}

mkdirSync(join(root, 'dist'), { recursive: true });
const out = join(root, 'dist', fragment ? 'fragment.html' : 'index.html');
writeFileSync(out, html);
console.log(`${out}  ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB`);
