// 자동 플레이 봇 (tools/playtest.mjs 가 함수 본문으로 실행)
// 인자: s = 스테이지, g = 게임, I = 입력, t = 경과 초, dt = 프레임 간격, mem = 봇 메모리 (mem.press(id, 눌림))
// 걷기 봇: 빙판을 피해서 뒷발을 앞발보다 0.45m 앞에 놓는다
const V3 = s.camera.position.constructor;
const L = s.feet.L, R = s.feet.R;
mem.phase = mem.phase || 'wait';
mem.wait = (mem.wait || 0) - dt;
mem.lane = mem.lane ?? 0;
const proj = (x, z) => { const p = new V3(x, 0, z).project(s.camera); I.aim.set(p.x, p.y); };
const iceAt = (x, z) => s.onIce({ x, y: z });
if (s.state !== 'stand') { mem.press('left', false); mem.press('right', false); mem.phase = 'wait'; mem.wait = 0.4; return; }
if (mem.phase === 'wait') {
  if (mem.wait <= 0 && L.planted && R.planted && (s.danger || 0) < 0.35 && Math.hypot(s.cv.x, s.cv.y) < 0.25) {
    mem.foot = L.pos.x <= R.pos.x ? 'left' : 'right';
    const o = mem.foot === 'left' ? R : L;
    const tx = o.pos.x + 0.45;
    // 다음 두 걸음 앞에 빙판이 있으면 차선을 바꾼다
    for (const lane of [mem.lane, 0, -0.55, 0.55, -0.85, 0.85]) {
      if (!iceAt(tx, lane - 0.13) && !iceAt(tx, lane + 0.13) && !iceAt(tx + 0.45, lane) ) { mem.lane = lane; break; }
    }
    // 차선 변경은 한 걸음에 최대 0.25
    const cz = (L.pos.y + R.pos.y) / 2;
    const oz = o.pos.y; let tz = Math.max(cz - 0.25, Math.min(cz + 0.25, mem.lane)) + (mem.foot === "left" ? -0.13 : 0.13); if (mem.foot === "left") tz = Math.max(oz - 0.45, Math.min(oz - 0.15, tz)); else tz = Math.min(oz + 0.45, Math.max(oz + 0.15, tz)); mem.tz = tz;
    mem.tx = tx;
    mem.phase = 'lift';
  }
} else if (mem.phase === 'lift') {
  const f = mem.foot === 'left' ? L : R;
  proj(mem.tx, mem.tz);
  mem.press(mem.foot, true);
  const d = Math.hypot(f.pos.x - mem.tx, f.pos.y - mem.tz);
  if ((!f.planted && d < 0.04) || (!f.planted && (s.danger || 0) > 0.8)) { mem.press(mem.foot, false); mem.phase = 'wait'; mem.wait = 0.1; }
}
mem.info = { x: +s.c.x.toFixed(2), falls: s.falls, steps: s.steps, slips: s.slips, state: s.state };
