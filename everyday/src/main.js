// 시작점
import { Game } from './game.js';

function fail(e) {
  console.error(e);
  const msg = document.getElementById('boot-msg');
  if (msg) msg.textContent = '시작하지 못했습니다: ' + (e && e.message ? e.message : e) + ' — WebGL 을 지원하는 최신 브라우저(크롬·사파리)에서 열어 주세요.';
}

try {
  const game = new Game();
  game.boot().catch(fail);
} catch (e) { fail(e); }

// GitHub Pages 에서만 오프라인 캐시를 켠다
if ('serviceWorker' in navigator && location.hostname.endsWith('github.io')) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { /* 오프라인 캐시 없이 동작 */ }));
}
