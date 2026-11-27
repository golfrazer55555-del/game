// claude.ai 아티팩트로 올릴 페이지를 만든다: index.html에서 <html>/<head>/<body> 껍데기만 걷어낸다.
//   node tools/artifact.mjs <출력 파일>
// 스크립트(js/*.js)와 글꼴(fonts/*)은 같은 상대 경로로 함께 올린다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2] || path.join(root, 'dist-artifact.html');
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
html = html
  .replace(/<!doctype html>\s*/i, '')
  .replace(/<html[^>]*>\s*/i, '').replace(/<\/html>\s*/i, '')
  .replace(/<head>\s*/i, '').replace(/<\/head>\s*/i, '')
  .replace(/<body>\s*/i, '').replace(/<\/body>\s*/i, '')
  .replace(/<meta charset="utf-8">\s*/i, '')
  .replace(/<meta name="viewport"[^>]*>\s*/i, '');
fs.writeFileSync(out, html);
const files = ['js/core.js', 'js/ents.js', 'js/levels.js', 'js/text.js', 'js/demos.js', 'js/art.js', 'js/audio.js', 'js/main.js', 'fonts/Galmuri11.woff2', 'fonts/Galmuri11-Bold.woff2'];
console.log(JSON.stringify({ page: out, files: Object.fromEntries(files.map((f) => [f, path.join(root, f)])) }, null, 1));
