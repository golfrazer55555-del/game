// 자동 플레이 봇 (tools/playtest.mjs 가 함수 본문으로 실행)
// 인자: s = 스테이지, g = 게임, I = 입력, t = 경과 초, dt = 프레임 간격, mem = 봇 메모리 (mem.press(id, 눌림))
// 치약 봇: 원 그려서 뚜껑 열고, 칫솔을 따라가며 한 줄 짜기
const V = s.brush.position.constructor;
if (s.phase === 'cap') {
  const a = t * 7; const x = Math.cos(a) * 0.2, y = Math.sin(a) * 0.3;
  I.aimDelta.set(x - I.aim.x, y - I.aim.y); I.aim.set(x, y);
  return;
}
mem.k = mem.k || 0;
if (mem.k === 0) { mem.k = 1; mem.t0 = t; }
const tt = t - mem.t0;
// 앞쪽 끝에서 뒤쪽 끝으로 2.2초 동안
const lx = s.coverage >= 0.8 ? 0.0 : -0.036 + Math.min(1, Math.max(0, (tt - 0.8) / 2.2)) * 0.072;
const b = new V(lx, 0.021, 0).applyMatrix4(s.brush.matrixWorld);
b.y += s.coverage >= 0.8 ? 0.16 : 0.07;
const v = b.project(s.camera); I.aim.set(v.x, v.y);
const want = s.coverage < 0.8 && tt > 0.6 && tt < 2.8;
mem.press('squeeze', want);
if (tt > 3.2 && s.coverage < 0.8) { mem.t0 = t - 0.5; }
mem.info = { phase: s.phase, cov: +s.coverage.toFixed(2), used: s.used, onBrush: s.onBrush, wasted: s.wasted || 0, sputters: s.sputters, yawns: s.yawns };
