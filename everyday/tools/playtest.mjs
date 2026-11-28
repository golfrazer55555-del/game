// 자동 플레이 테스트: 각 스테이지를 봇이 실제 입력(조준·버튼)으로 플레이해서 깰 수 있는지 확인한다.
//   npm i -D playwright && npx playwright install chromium   (처음 한 번)
//   node tools/playtest.mjs [반복 횟수]
// 화면을 그리지 않고 1/60초씩 시뮬레이션만 돌리므로 빠르다.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRequire } from 'node:module';

let chromium;
try { ({ chromium } = await import('playwright')); }
catch {
  try { ({ chromium } = createRequire(import.meta.url)('playwright')); }
  catch { console.error('playwright 가 필요합니다:  npm i -D playwright && npx playwright install chromium'); process.exit(1); }
}

const root = normalize(join(dirname(fileURLToPath(import.meta.url)), '..'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  let url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (url.endsWith('/')) url += 'index.html';
  const file = normalize(join(root, url));
  if (!file.startsWith(root + sep)) { res.writeHead(403).end(); return; }
  try { await stat(file); res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' }); res.end(await readFile(file)); }
  catch { res.writeHead(404).end(); }
}).listen(0);
const port = server.address().port;

const runs = Number(process.argv[2] || 3);
const plan = [['alarm', 60], ['toothpaste', 60], ['coffee', 60], ['walk', 80], ['doorlock', 60]];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${port}/`);
await page.waitForFunction(() => window.__game && window.__game.state === 'title', null, { timeout: 30000 });

let failed = 0;
for (const [i, [name, secs]] of plan.entries()) {
  const src = await readFile(join(root, 'tools/bots', name + '.js'), 'utf8');
  const results = [];
  for (let r = 0; r < runs; r++) {
    results.push(await page.evaluate(({ i, src, secs }) => {
      const g = window.__game;
      g.renderer.setAnimationLoop(null);
      g.story = null; g.loadStage(i); g.begin();
      const s = g.stage, I = g.input, dt = 1 / 60, mem = {};
      mem.press = (id, v) => { const a = I.actions.get(id); if (a) I._set(a, v); };
      const bot = new Function('s', 'g', 'I', 't', 'dt', 'mem', src);
      let t = 0;
      while (t < secs && !s.over) { bot(s, g, I, t, dt, mem); s.step(dt); I.endFrame(); t += dt; }
      for (let k = 0; k < 240 && s.timers.length; k++) { s.step(dt); I.endFrame(); }
      const won = !!document.querySelector('#stamp.win');
      return { won, time: s.time };
    }, { i, src, secs }));
  }
  const wins = results.filter((x) => x.won);
  const avg = wins.length ? wins.reduce((a, b) => a + b.time, 0) / wins.length : NaN;
  if (!wins.length) failed++;
  console.log(`${name.padEnd(11)} 성공 ${wins.length}/${runs}  평균 ${isNaN(avg) ? '-' : avg.toFixed(1) + '초'}`);
}
console.log(errors.length ? '페이지 오류:\n' + errors.join('\n') : '페이지 오류 없음');
await browser.close();
server.close();
process.exit(failed || errors.length ? 1 : 0);
