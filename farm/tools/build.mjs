// 배포본 만들기: dist/ 에 HTML + 번들 JS + 아이콘 + 글꼴 (앱 포장도 이 폴더를 쓴다)
//   npm run build
import { build } from 'esbuild';
import { readFile, writeFile, mkdir, rm, cp } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

const result = await build({
  entryPoints: [path.join(root, 'src/main.js')],
  bundle: true, minify: true, format: 'esm', target: 'es2020', legalComments: 'none', write: false, logLevel: 'warning',
});
const js = result.outputFiles[0].text;
const hash = createHash('sha256').update(js).digest('hex').slice(0, 10);
const jsName = `app.${hash}.js`;

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
await writeFile(path.join(dist, jsName), js);
let html = await readFile(path.join(root, 'index.html'), 'utf8');
html = html.replace(/<!-- build:js -->[\s\S]*?<!-- \/build:js -->/, `<script type="module" src="${jsName}"></script>`);
await writeFile(path.join(dist, 'index.html'), html);
await cp(path.join(root, 'manifest.webmanifest'), path.join(dist, 'manifest.webmanifest'));
await cp(path.join(root, 'assets'), path.join(dist, 'assets'), { recursive: true });
console.log(`dist/${jsName} ${(js.length / 1024).toFixed(0)} KB`);
