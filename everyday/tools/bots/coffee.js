// 자동 플레이 봇 (tools/playtest.mjs 가 함수 본문으로 실행)
// 인자: s = 스테이지, g = 게임, I = 입력, t = 경과 초, dt = 프레임 간격, mem = 봇 메모리 (mem.press(id, 눌림))
const V3 = s.potPos.constructor;
const fill = s.mugV / 0.42;
const p = new V3(s.mugX + 0.105 + (mem.dx || 0), 0.9 + 0.235, 0).project(s.camera);
I.aim.set(p.x, p.y);
if (fill < 0.76) {
  if (s.flow < 0.04) mem.press('tilt', true);
  else if (s.flow > 0.1) mem.press('tilt', false);
} else mem.press('tilt', false);
// 줄기가 머그 밖에 떨어지면 보정
if (s.spill > (mem.lastSpill || 0)) { mem.dx = (mem.dx || 0) + (Math.random() - 0.5) * 0.01; }
mem.lastSpill = s.spill;
mem.press('hiss', s.catState === 'reach' && s.hissCD <= 0);
mem.info = { fill: +fill.toFixed(2), potV: +s.potV.toFixed(2), spill: +s.spill.toFixed(3), mugX: +s.mugX.toFixed(3), pushes: s.pushes, hisses: s.hisses, cat: s.catState, tilt: +(s.tilt.x * 57.3).toFixed(0) };
