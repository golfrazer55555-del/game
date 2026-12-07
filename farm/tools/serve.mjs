// 개발용 정적 서버. 같은 와이파이의 휴대폰에서도 접속할 수 있다.
//   npm start            → 소스 그대로 (http://localhost:8095)
//   npm run preview      → 빌드 결과(dist) 확인. localhost에서는 크롬 설치(PWA)도 시험할 수 있다.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, sep, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { lanRelay } from './lanrelay.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const dist = process.argv.includes('--dist');
const repo = process.argv.includes('--repo');
const root = normalize(join(here, '..', repo ? '..' : dist ? 'dist' : ''));
const port = Number(process.env.PORT) || (dist ? 8096 : 8095);
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8',
};

// 같은 와이파이 주소 (같이하기 시험용 중계가 알려 준다)
const lanAddr = Object.values(networkInterfaces()).flat().find((n) => n && n.family === 'IPv4' && !n.internal)?.address;

createServer(async (req, res) => {
  // 같이하기 중계 (브라우저에서 시험할 때만 쓴다. 앱은 폰끼리 직접 잇는다)
  if (await lanRelay(req, res, new URL(req.url, 'http://localhost'), lanAddr)) return;
  let url = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  // 개발용: 요청할 때마다 src/를 한 파일로 묶어서 보낸다 (배포본과 같은 방식)
  if (!dist && url === '/dev-bundle.js') {
    try {
      const r = await build({ entryPoints: [join(root, 'src/main.js')], bundle: true, format: 'esm', target: 'es2020', write: false, sourcemap: 'inline', logLevel: 'silent' });
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache' });
      res.end(r.outputFiles[0].text);
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end(String(e.message));
    }
    return;
  }
  if (url.endsWith('/')) url += 'index.html';
  const file = normalize(join(root, url));
  if (file !== root && !file.startsWith(root + sep)) { res.writeHead(403).end(); return; }
  try {
    const st = await stat(file);
    if (st.isDirectory()) { res.writeHead(302, { Location: url + '/' }).end(); return; }
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(port, '0.0.0.0', () => {
  console.log(`구름섬 목장 ${dist ? '빌드 미리보기' : '개발 서버'}: http://localhost:${port}`);
  for (const list of Object.values(networkInterfaces())) {
    for (const n of list || []) if (n.family === 'IPv4' && !n.internal) console.log(`휴대폰(같은 와이파이): http://${n.address}:${port}`);
  }
});
