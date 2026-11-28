// 자동 플레이 봇 (tools/playtest.mjs 가 함수 본문으로 실행)
// 인자: s = 스테이지, g = 게임, I = 입력, t = 경과 초, dt = 프레임 간격, mem = 봇 메모리 (mem.press(id, 눌림))
// 도어락 봇: 키 위에서 손끝이 안정되면 짧게 누른다
const V = s.camera.position.constructor;
const LAB = [['1','2','3'],['4','5','6'],['7','8','9'],['*','0','#']];
const keyPos = (lab) => { for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) if (LAB[r][c] === lab) return new V(0.3 + [-0.028, 0, 0.028][c], 1.08 + 0.06 + [0.057, 0.019, -0.019, -0.057][r], 0.08); };
let want;
if (s.state === 'sleep') want = '5';
else if (s.state === 'awake') {
  const e = s.entered;
  if (e.length < 2) { const left = s.dummyLeft(); want = left[0]; if (e.length === 1 && !s.dummy.includes(e[0])) want = '#'; }
  else if (e.length < 6) { want = s.password[e.length - 2]; if (e.slice(2) !== s.password.slice(0, e.length - 2)) want = '#'; }
  else want = e.slice(2) === s.password ? '*' : '#';
} else want = null;
mem.ox = mem.ox || 0; mem.oy = mem.oy || 0;
if (want !== mem.want) { mem.want = want; mem.hold = 0; mem.cool = 0.3; mem.ox *= 0.5; mem.oy *= 0.5; }
if (want) {
  const kp = keyPos(want);
  const tip = s.tip.x;
  const ex = kp.x - tip.x, ey = kp.y - tip.y;
  if (!mem.hold) { mem.ox += ex * 2.5 * dt; mem.oy += ey * 2.5 * dt; }
  const p = new V(kp.x + mem.ox, kp.y + mem.oy, 0.08).project(s.camera); I.aim.set(p.x, p.y);
  const err = Math.hypot(ex, ey), sp = s.tip.v.length();
  mem.hold = Math.max(0, (mem.hold || 0) - dt);
  mem.cool = Math.max(0, (mem.cool || 0) - dt);
  if (!mem.hold && !mem.cool && err < 0.006 && sp < 0.08) { mem.hold = 0.22; mem.cool = 0.25; }
  mem.press('press', mem.hold > 0);
} else mem.press('press', false);
mem.press('stomp', s.lightT <= 0 && Math.random() < 0.05);
mem.info = { state: s.state, entered: s.entered, pw: s.password, dummy: s.dummy.join(''), errors: s.errors, slides: s.slides, stomps: s.stomps };
