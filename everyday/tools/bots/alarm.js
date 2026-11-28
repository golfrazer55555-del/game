// 자동 플레이 봇 (tools/playtest.mjs 가 함수 본문으로 실행)
// 인자: s = 스테이지, g = 게임, I = 입력, t = 경과 초, dt = 프레임 간격, mem = 봇 메모리 (mem.press(id, 눌림))
// 알람 봇: [해제] 버튼 위로 손을 옮기고 누른다 (사람처럼 보면서 보정)
const V3 = s.target.constructor;
const ph = s.phone;
const b = s.stopBtn;
const X = b.x + b.w / 2, Y = b.y + b.h / 2;
const u = X / 256, v = 1 - Y / 512;
const lx = (u - 0.5) * 0.075 * 0.9, lz = (0.5 - v) * 0.155 * 0.92;
const ca = Math.cos(ph.a), sa = Math.sin(ph.a);
const wx = ph.x + lx * ca + lz * sa, wz = ph.z - lx * sa + lz * ca;
const tip = s.nodes[s.nodes.length - 1].p;
mem.ox = mem.ox || 0; mem.oz = mem.oz || 0;
const ex = wx - tip.x, ez = wz - tip.z;
const err = Math.hypot(ex, ez);
if (!mem.hold) { mem.ox += ex * 3 * dt; mem.oz += ez * 3 * dt; }
mem.ox = Math.max(-0.05, Math.min(0.05, mem.ox)); mem.oz = Math.max(-0.05, Math.min(0.05, mem.oz));
const p = new V3(wx + mem.ox, 0.609, wz + mem.oz).project(s.camera);
I.aim.set(p.x, p.y);
mem.hold = mem.hold || 0;
mem.press('wake', s.drowse > 0.62);
mem.taps = mem.taps || 0;
if (mem.hold > 0) { mem.hold -= dt; mem.press('press', true); if (mem.hold <= 0) mem.press('press', false); }
else if (err < 0.005) { mem.hold = 0.3; mem.taps++; }
mem.info = { snoozes: s.snoozes, err: +err.toFixed(4), taps: mem.taps, ph: [+ph.x.toFixed(3), +ph.z.toFixed(3)], drowse: +s.drowse.toFixed(2), sleeps: s.sleeps, wakes: s.wakes };
