// 칼퇴 — 방 안의 물체들. 상태는 전부 평범한 데이터라서 그대로 복제(스냅샷)할 수 있다.
// 함수는 여기 ENT 표에만 있고 물체 자체에는 넣지 않는다.
(function (KT) {
'use strict';
const C = KT.core;
const { T, W, H, PH, overlap, hurtbox, die, ev, sfx, setTile, solidAtPx, los, rnd } = C;
const ENT = (KT.ENT = {});
const hb = (s) => hurtbox(s.p);
const say = (s, text, who, dur, at) => ev(s, 'say', { text, who, dur: dur || 110, at });

function pathInit(e) {
  e.pts = e.path.map(([c, r]) => [c * T + (e.ox || 0), r * T + (e.oy || 0)]);
  const st = e.start || 0;
  e.x = e.pts[st][0]; e.y = e.pts[st][1];
  e.i = (st + 1) % e.pts.length; e.back = false;
  e.wt = e.delay || 0; e.spd = e.spd || 1; e.mode = e.mode || 'ping'; e.vx = 0; e.vy = 0;
}

// 경로를 따라 한 프레임 이동. 새 위치를 돌려준다(아직 적용 안 함)
function pathStep(e) {
  if (e.wt > 0) { e.wt--; return [e.x, e.y]; }
  const [tx, ty] = e.pts[e.i];
  const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy);
  if (d <= e.spd) {
    e.wt = e.wait || 0;
    const n = e.pts.length;
    let nx = tx, ny = ty;
    if (e.mode === 'loop') e.i = (e.i + 1) % n;
    else if (e.mode === 'wrap') { if (e.i === n - 1) { nx = e.pts[0][0]; ny = e.pts[0][1]; e.i = 1 % n; } else e.i++; }
    else if (!e.back) { if (e.i === n - 1) { e.back = true; e.i = Math.max(0, e.i - 1); } else e.i++; }
    else { if (e.i === 0) { e.back = false; e.i = 1 % n; } else e.i--; }
    return [nx, ny];
  }
  e.vx = (dx / d) * e.spd; e.vy = (dy / d) * e.spd;
  return [e.x + e.vx, e.y + e.vy];
}

function playerInSolid(s) {
  const p = s.p, x0 = p.x + 1, x1 = p.x + p.w - 1, y0 = p.y + 1, y1 = p.y + p.h - 1;
  for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1], [x0, (y0 + y1) / 2], [x1, (y0 + y1) / 2]]) if (solidAtPx(s, x, y)) return true;
  const ib = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  for (const e of s.ents) if (e.solid && overlap(ib, e)) return true;
  return false;
}

// ── 커피: 공중에서 한 번 더 뛸 수 있다. 디카페인은... ─────
ENT.coffee = {
  make(e) { e.x += 2; e.y += 2; e.w = 12; e.h = 14; e.on = true; e.cd = 0; },
  update(e, s) {
    if (!e.on) { if (--e.cd <= 0) { e.on = true; ev(s, 'fx', { k: 'pop', x: e.x + 6, y: e.y + 7 }); } return; }
    if (!overlap(s.p, e)) return;
    if (e.decaf) {
      e.on = false; e.cd = 200; sfx(s, 'sad');
      say(s, e.line || '디카페인...?!', 'me', 90); ev(s, 'decaf');
    } else if (s.p.air < 1) {
      s.p.air = 1; e.on = false; e.cd = e.cool || 140; sfx(s, 'coffee');
      ev(s, 'fx', { k: 'sparkle', x: e.x + 6, y: e.y + 7 });
    }
  },
};

// ── 결재판 스프링 ──────────────────────────────────────
ENT.spring = {
  make(e) { e.y += 8; e.w = 16; e.h = 8; e.anim = 0; },
  update(e, s) {
    if (e.anim > 0) e.anim--;
    const p = s.p;
    if (p.vy >= 0 && overlap(p, e) && p.y + p.h <= e.y + e.h + 0.01) {
      p.y = e.y - p.h; p.vy = -(e.power || PH.spring); p.jumping = false; p.ground = false; p.coy = 0; p.buf = 0;
      e.anim = 12; sfx(s, 'boing'); ev(s, 'fx', { k: 'dust', x: e.x + 8, y: e.y });
    }
  },
};

// ── 문 (퇴근 문 / 도망가는 문 / 미믹 / 회전문 / 잠긴 문) ─────
ENT.door = {
  make(e) { e.y -= T; e.w = e.wide ? 32 : 16; e.h = 32; e.kind = e.kind || 'exit'; e.open = 0; },
  update(e, s) {
    const p = s.p;
    if (e.mv) {
      const m = e.mv; m.t++;
      const k = Math.min(1, m.t / m.n);
      e.x = m.fx + (m.tx - m.fx) * k;
      e.y = m.fy + (m.ty - m.fy) * k - Math.sin(k * Math.PI) * m.hop;
      if (k >= 1) { e.mv = null; sfx(s, 'land'); ev(s, 'fx', { k: 'land', x: e.x + 8, y: e.y + e.h }); }
      return;
    }
    const dx = Math.abs(p.x + p.w / 2 - (e.x + e.w / 2)), dy = Math.abs(p.y + p.h - (e.y + e.h));
    if (e.run && (e.runs || 0) < e.run.length) {
      const r = e.run[e.runs || 0];
      if (dx < (r.dist || 40) && dy < (r.dy || 40)) {
        e.runs = (e.runs || 0) + 1;
        e.mv = { fx: e.x, fy: e.y, tx: r.c * T, ty: (r.r - 1) * T, t: 0, n: r.n || 22, hop: r.hop === undefined ? 26 : r.hop };
        sfx(s, 'boing');
        if (r.say) say(s, r.say, 'door', 90, [e.x + 8, e.y - 6]);
        return;
      }
    }
    e.near = dx < 30 + e.w / 2 && dy < 40;
    if (e.kind === 'mimic') e.open = e.near ? Math.min(1, e.open + 0.15) : Math.max(0, e.open - 0.1);
    const box = { x: e.x + 3, y: e.y + 8, w: e.w - 6, h: 24 };
    if (!overlap(p, box)) return;
    if (e.kind === 'mimic') { die(s, 'mimic'); return; }
    if (e.kind === 'locked') return;
    if (e.kind === 'revolve' && !s.perm.revolved) {
      s.perm.revolved = 1; sfx(s, 'whoosh');
      const keep = s.p.air;
      s.p = C.newPlayer(s.spawn.x, s.spawn.y); s.p.air = keep;
      ev(s, 'revolve');
      say(s, '회전문이 한 바퀴 돌았다...', 'me', 140);
      return;
    }
    C.exit(s, 'door');
  },
};

// ── 표지판 (가까이 가면 글이 보인다) ─────────────────────
ENT.sign = {
  make(e) { e.w = 16; e.h = 16; },
  update(e, s) { const p = s.p; e.near = Math.abs(p.x + p.w / 2 - (e.x + 8)) < (e.reach || 44) && Math.abs(p.y + p.h / 2 - (e.y + 8)) < 56; },
};

// ── 지나가는 사람 (말 한마디) ───────────────────────────
ENT.npc = {
  make(e) { e.w = 14; e.h = 24; e.y += T - 24; e.x += 1; e.dir = e.dir || -1; },
  update(e, s) {
    const p = s.p;
    const near = Math.abs(p.x + p.w / 2 - (e.x + 7)) < (e.reach || 48) && Math.abs(p.y - e.y) < 48;
    if (near && !e.said && e.text) { e.said = true; say(s, e.text, e.who || 'npc', e.dur || 150, [e.x + 7, e.y - 4]); }
    if (e.face) e.dir = p.x > e.x ? 1 : -1;
  },
};

// ── 부장님 (시야에 들어가면 끝) ─────────────────────────
// pat: [[방향, 프레임], ...]  방향 -1 왼쪽, 1 오른쪽, 0 휴대폰 보는 중(안 봄)
ENT.watcher = {
  make(e) {
    e.w = 14; e.h = 26; e.x += 1; e.y += T - 26;
    e.pat = e.pat || [[-1, 120], [1, 120]];
    e.pi = 0; e.pt = e.ofs || 0; e.dir = e.pat[0][0]; e.turn = 0; e.looking = e.dir !== 0;
    e.range = (e.range || 11) * T; e.fov = e.fov || 0.55;
  },
  update(e, s) {
    e.pt++;
    if (e.pt >= e.pat[e.pi][1]) {
      e.pi = (e.pi + 1) % e.pat.length; e.pt = 0;
      if (e.pat[e.pi][0] !== e.dir) { e.turn = 12; sfx(s, 'tick'); }
    }
    const want = e.pat[e.pi][0];
    if (e.turn > 0) { e.turn--; if (e.turn === 6) e.dir = want; e.looking = false; }
    else { e.dir = want; e.looking = want !== 0; }
    if (e.dir !== 0) e.face = e.dir;
    const p = s.p;
    if (overlap(hb(s), e)) { die(s, 'bujang', { who: e.id }); return; }
    if (!e.looking) return;
    const ex = e.x + 7 + e.dir * 3, ey = e.y + 7;
    for (const [px, py] of [[p.x + p.w / 2, p.y + 4], [p.x + p.w / 2, p.y + p.h - 4], [p.x + 2, p.y + p.h / 2], [p.x + p.w - 2, p.y + p.h / 2]]) {
      const dx = px - ex, dy = py - ey;
      if (dx * e.dir <= 0) continue;
      if (Math.hypot(dx, dy) > e.range) continue;
      if (Math.abs(dy) > Math.abs(dx) * e.fov + 10) continue;
      if (los(s, ex, ey, px, py)) { e.saw = [px, py]; die(s, 'bujang', { who: e.id }); return; }
    }
  },
};

// ── 무궁화 꽃이 피었습니다 (돌아볼 때 움직이면 끝) ─────────
const SYL = ['무', '궁', '화', ' 꽃', '이', ' 피', '었', '습', '니', '다'];
function planChant(e, s) {
  const m = rnd(s), d = [];
  if (e.first) { e.first = false; for (let i = 0; i < 10; i++) d.push(e.firstSyl || 13); }
  else if (m < 0.3) { const b = 8 + Math.floor(rnd(s) * 6); for (let i = 0; i < 10; i++) d.push(b); }
  else if (m < 0.6) { for (let i = 0; i < 10; i++) d.push(i < 6 ? 15 + Math.floor(rnd(s) * 4) : 4); }
  else if (m < 0.8) { for (let i = 0; i < 10; i++) d.push(i === 4 ? 70 : 6); }
  else { for (let i = 0; i < 10; i++) d.push(5); }
  e.sched = []; let acc = 0;
  for (const x of d) { acc += x; e.sched.push(acc); }
  e.len = acc + 6; e.syl = 0;
}
ENT.mugung = {
  make(e, s) {
    e.w = 14; e.h = 26; e.x += 1; e.y += T - 26; e.face = e.face || 1;
    e.ph = 'chant'; e.tm = -(e.wait || 40); e.first = true; e.look = e.look || 80; e.grace = e.grace || 11;
    planChant(e, s);
  },
  update(e, s) {
    e.tm++;
    const p = s.p;
    if (e.ph === 'chant') {
      let n = 0; while (n < 10 && e.sched[n] <= e.tm) n++;
      if (n > e.syl) { e.syl = n; sfx(s, n === 10 ? 'chantEnd' : 'chant'); }
      if (e.tm >= e.len) { e.ph = 'turn'; e.tm = 0; sfx(s, 'turn'); }
    } else if (e.ph === 'turn') {
      if (e.tm >= e.grace) { e.ph = 'look'; e.tm = 0; }
    } else if (e.ph === 'look') {
      if (Math.abs(p.vx) > 0.15 || Math.abs(p.vy) > 0.5 || !p.ground) { die(s, 'mugung', { who: e.id }); return; }
      if (e.tm >= e.look) { e.ph = 'back'; e.tm = 0; }
    } else if (e.ph === 'back') {
      if (e.tm >= 8) { e.ph = 'chant'; e.tm = 0; planChant(e, s); }
    }
    if (overlap(hb(s), e)) die(s, 'bujang', { who: e.id });
  },
  SYL,
};

// ── 비둘기 ─────────────────────────────────────────────
ENT.pigeon = {
  make(e) {
    e.w = 12; e.h = 9; e.y += 3; e.x += 2; e.x0 = e.x; e.y0 = e.y;
    e.mode = e.mode || 'patrol'; e.dir = e.dir || 1; e.spd = e.spd || 0.8;
    e.range = (e.range === undefined ? 3 : e.range) * T; e.ph = e.ph || 0;
    if (e.poop) e.pt = e.poopOfs || e.poop;
  },
  update(e, s) {
    const p = s.p;
    if (e.mode === 'patrol') {
      e.x += e.dir * e.spd;
      if (e.x > e.x0 + e.range) { e.x = e.x0 + e.range; e.dir = -1; }
      else if (e.x < e.x0 - e.range) { e.x = e.x0 - e.range; e.dir = 1; }
      e.y = e.y0 + Math.sin((s.t + e.ph) * 0.07) * (e.bob === undefined ? 5 : e.bob);
    } else if (e.mode === 'circle') {
      const a = s.t * e.spd * 0.02 + e.ph;
      e.x = e.x0 + Math.cos(a) * e.range; e.y = e.y0 + Math.sin(a) * e.range * (e.squash || 1);
      e.dir = Math.sin(a) > 0 ? -1 : 1;
    } else if (e.mode === 'dive') {
      if (!e.go) {
        const pc = p.x + p.w / 2;
        if (Math.abs(pc - (e.x + 6)) < (e.trig || 40) && p.y > e.y) {
          e.go = true; sfx(s, 'coo');
          const dx = pc - (e.x + 6), dy = p.y + p.h / 2 - (e.y + 4), d = Math.hypot(dx, dy) || 1;
          e.vx = (dx / d) * (e.dspd || 3); e.vy = (dy / d) * (e.dspd || 3); e.dir = e.vx > 0 ? 1 : -1;
        }
      } else {
        e.x += e.vx; e.y += e.vy;
        if (e.x < -20 || e.x > W + 20 || e.y > H + 20 || e.y < -20) { e.gone = true; return; }
      }
    }
    if (e.poop && --e.pt <= 0) {
      e.pt = e.poop;
      KT.core.API.spawn(s, { t: 'proj', x: e.x + 4, y: e.y + 8, w: 4, h: 5, vy: 0.6, g: 0.12, spr: 'poop', cause: 'poop', splat: 'poop' });
    }
    if (overlap(hb(s), e)) die(s, 'pigeon');
  },
};

// ── 날아가는 것 (비둘기 똥, 서류, 소주병, 충격파...) ──────────
ENT.proj = {
  make(e) {
    e.w = e.w || 6; e.h = e.h || 6; e.vx = e.vx || 0; e.vy = e.vy || 0; e.g = e.g || 0;
    e.life = e.life || 600; e.cause = e.cause || 'poop'; e.rot = 0;
  },
  update(e, s) {
    e.vy += e.g; e.x += e.vx; e.y += e.vy; e.rot += e.spin || 0;
    if (--e.life <= 0 || e.y > H + 20 || e.x < -40 || e.x > W + 40 || e.y < -120) { e.gone = true; return; }
    if (!e.ghost) {
      const hitFloor = solidAtPx(s, e.x + e.w / 2, e.y + e.h);
      if (e.bounce && hitFloor && e.vy > 0) {
        e.y = Math.floor((e.y + e.h) / T) * T - e.h; e.vy = -e.vy * e.bounce; e.bn = (e.bn || 0) + 1; sfx(s, 'clink');
        if (e.bn > 2) { e.gone = true; ev(s, 'fx', { k: e.splat || 'splat', x: e.x + e.w / 2, y: e.y + e.h }); return; }
      } else if (solidAtPx(s, e.x + e.w / 2, e.y + e.h / 2) || (e.vy > 0 && hitFloor && !e.bounce)) {
        e.gone = true; ev(s, 'fx', { k: e.splat || 'splat', x: e.x + e.w / 2, y: e.y + e.h / 2 });
        if (e.splat === 'poop') sfx(s, 'splat');
        return;
      }
    }
    if (overlap(hb(s), e)) die(s, e.cause);
  },
};

// ── 경로를 따라 움직이는 위험물 (스테이플러, 오토바이...) ─────
ENT.mover = {
  make(e) { e.w = e.w || 14; e.h = e.h || 14; pathInit(e); e.face = 1; },
  update(e, s) {
    const [nx, ny] = pathStep(e);
    if (nx !== e.x) e.face = nx > e.x ? 1 : -1;
    e.x = nx; e.y = ny;
    if (e.honk && e.x > -10 && e.x < W && !e.honked) { e.honked = true; sfx(s, e.honk); }
    if (e.x < -30 || e.x > W + 30) e.honked = false;
    const ins = e.inset === undefined ? 1 : e.inset;
    if (overlap(hb(s), { x: e.x + ins, y: e.y + ins, w: e.w - ins * 2, h: e.h - ins * 2 })) die(s, e.cause || 'stapler');
  },
};

// ── 떨어지는 것 (모니터, 화분) ───────────────────────────
ENT.faller = {
  make(e) {
    e.w = e.w || 12; e.h = e.h || 12; e.x += (T - e.w) / 2; e.y += e.top ? 0 : T - e.h;
    e.st = 'wait'; e.vy = 0; e.trig = e.trig === undefined ? 18 : e.trig; e.delay = e.delay || 0;
  },
  update(e, s) {
    const p = s.p, pc = p.x + p.w / 2;
    if (e.st === 'wait') {
      if (pc > e.x - e.trig && pc < e.x + e.w + e.trig && p.y > e.y) { e.st = 'arm'; e.tm = e.delay; }
    } else if (e.st === 'arm') {
      e.wob = (e.wob || 0) + 1;
      if (--e.tm <= 0) { e.st = 'fall'; sfx(s, 'whistle'); }
    } else if (e.st === 'fall') {
      e.vy = Math.min(e.vy + 0.45, 7); e.y += e.vy;
      if (solidAtPx(s, e.x + 2, e.y + e.h) || solidAtPx(s, e.x + e.w - 2, e.y + e.h) || e.y > H) {
        e.gone = true; ev(s, 'fx', { k: 'smash', x: e.x + e.w / 2, y: e.y + e.h, spr: e.spr }); sfx(s, 'smash'); ev(s, 'shake', { a: 3 });
        return;
      }
      if (overlap(hb(s), e)) die(s, e.cause || 'monitor');
    }
  },
};

// ── 내려찍는 천장 (복사기, 서류 더미...) ───────────────────
ENT.crusher = {
  make(e, s) {
    e.w = (e.tw || 2) * T; e.h = (e.th || 1) * T; e.y0 = e.y; e.st = 'up'; e.tm = e.delay || 0; e.vy = 0;
    let y = e.y + e.h;
    while (y < H && !solidAtPx(s, e.x + 2, y) && !solidAtPx(s, e.x + e.w - 2, y)) y++;
    e.yMax = y - e.h;
  },
  update(e, s) {
    const p = s.p;
    switch (e.st) {
      case 'up':
        if (e.auto) { if (--e.tm <= 0) { e.st = 'warn'; e.tm = e.warn === undefined ? 10 : e.warn; } }
        else if (p.x + p.w > e.x - (e.lead || 0) && p.x < e.x + e.w + (e.lead || 0) && p.y > e.y) { e.st = 'warn'; e.tm = e.warn === undefined ? 10 : e.warn; }
        break;
      case 'warn': if (--e.tm <= 0) { e.st = 'drop'; e.vy = 1; } break;
      case 'drop':
        e.vy = Math.min(e.vy + 0.9, 9); e.y += e.vy;
        if (e.y >= e.yMax) { e.y = e.yMax; e.st = 'down'; e.tm = e.hold || 40; sfx(s, 'slam'); ev(s, 'shake', { a: 4 }); }
        break;
      case 'down': if (--e.tm <= 0) e.st = 'rise'; break;
      case 'rise':
        e.y -= e.rise || 1.2;
        if (e.y <= e.y0) { e.y = e.y0; e.st = 'up'; e.tm = e.period || 30; }
        break;
    }
    if (overlap(hb(s), e)) die(s, e.cause || 'crush');
  },
};

// ── 레이저 (보안 게이트, PT 레이저 포인터) ──────────────────
ENT.laser = {
  make(e) {
    e.w = (e.tw || 1) * T; e.h = (e.th || 1) * T; e.vert = e.h > e.w;
    e.on = e.on || 60; e.off = e.off || 60; e.ofs = e.ofs || 0; e.st = 'off';
  },
  update(e, s) {
    const cyc = (s.t + e.ofs) % (e.on + e.off);
    const st = cyc < e.off - 24 ? 'off' : cyc < e.off ? 'warn' : 'on';
    if (st === 'on' && e.st !== 'on' && !e.quiet) sfx(s, 'zap');
    e.st = st;
    if (st !== 'on') return;
    const beam = e.vert ? { x: e.x + 5, y: e.y, w: 6, h: e.h } : { x: e.x, y: e.y + 5, w: e.w, h: 6 };
    if (overlap(hb(s), beam)) die(s, e.cause || 'laser');
  },
};

// ── 움직이는 발판 / 밀고 다니는 사람 (단단함) ───────────────
ENT.plat = {
  make(e) {
    e.solid = true;
    e.w = e.wpx || (e.tw || 2) * T; e.h = e.hpx || (e.th ? e.th * T : 8);
    pathInit(e); e.dx = 0; e.dy = 0; e.face = 1;
  },
  move(e, s) {
    const [nx, ny] = pathStep(e);
    const dx = nx - e.x, dy = ny - e.y;
    e.dx = dx; e.dy = dy;
    if (!dx && !dy) return;
    if (dx) e.face = dx > 0 ? 1 : -1;
    const p = s.p;
    if (Math.abs(dx) > 32 || Math.abs(dy) > 32) { e.x = nx; e.y = ny; if (p.onEnt === e.id) p.onEnt = 0; return; } // 화면 반대쪽으로 순간이동
    const riding = p.onEnt === e.id && !e.noRide;
    e.solid = false;
    e.x = nx; e.y = ny;
    if (riding) {
      C.moveX(s, p, dx);
      p.y += dy;
    } else if (overlap(p, e)) {
      if (dy < 0 && p.y + p.h - e.y < 8) { p.y = e.y - p.h; if (p.vy > 0) p.vy = 0; }
      else if (dx) p.x = dx > 0 ? e.x + e.w : e.x - p.w;
      else if (dy > 0) p.y = e.y + e.h;
      else p.y = e.y - p.h;
    }
    e.solid = true;
    if (playerInSolid(s)) die(s, e.cause || 'squish');
  },
};

// ── 튀어나오는 압정 ─────────────────────────────────────
ENT.popspike = {
  make(e) {
    e.n = e.n || 1; e.popped = false; e.dist = e.dist === undefined ? 20 : e.dist; e.ch = e.ch || '^';
    e.vert = !!e.vert; e.w = e.vert ? T : e.n * T; e.h = e.vert ? e.n * T : T;
  },
  update(e, s) {
    if (e.popped) return;
    const p = s.p, pc = p.x + p.w / 2, pcy = p.y + p.h / 2;
    const hit = e.vert
      ? (Math.abs(pc - (e.x + 8)) < e.dist + 8 && pcy > e.y - 4 && pcy < e.y + e.h + 4)
      : (pc > e.x - e.dist && pc < e.x + e.w + e.dist && Math.abs(p.y + p.h - (e.y + (e.ch === 'v' ? 40 : T))) < (e.vdist || 20));
    if (!hit) return;
    e.popped = true;
    for (let i = 0; i < e.n; i++) setTile(s, e.c + (e.vert ? 0 : i), e.r + (e.vert ? i : 0), e.ch);
    sfx(s, 'pop'); ev(s, 'fx', { k: 'popspike', x: e.x + e.w / 2, y: e.y + e.h / 2 });
  },
};

// ── 차오르는 물 (스프링클러 오작동) ────────────────────────
ENT.flood = {
  make(e) { e.level = e.y; e.spd = e.spd || 0.3; e.active = !e.wait; e.x = 0; e.w = W; e.h = 0; },
  update(e, s) {
    if (!e.active) return;
    e.level = Math.max(e.min || 0, e.level - e.spd);
    if (s.p.y + s.p.h * 0.55 > e.level) die(s, e.cause || 'flood');
  },
};

// ── 소주 (마시면 방향이 거꾸로) ───────────────────────────
ENT.soju = {
  make(e) { e.x += 3; e.y += 2; e.w = 10; e.h = 14; },
  update(e, s) {
    if (!overlap(s.p, e)) return;
    s.drunk = !s.drunk; e.gone = true; sfx(s, 'gulp');
    ev(s, 'fx', { k: 'sparkle', x: e.x + 5, y: e.y + 7 });
    say(s, s.drunk ? (e.line || '크으~ 딱 한 잔만...') : '술이 깼다!', 'me', 110);
  },
};

// ── 도어락 번호 블록 (아래에서 머리로 친다) ─────────────────
ENT.key = {
  make(e) { e.w = T; e.h = T; e.solid = true; e.flash = 0; },
  bonk(e, s) {
    if (s.vars.unlocked) return;
    s.vars.code = (s.vars.code || '') + e.digit; e.flash = 12; sfx(s, 'beep');
    ev(s, 'fx', { k: 'pop', x: e.x + 8, y: e.y + 8 });
  },
  update(e) { if (e.flash > 0) e.flash--; },
};

// ── 침대 (엔딩) ──────────────────────────────────────
ENT.bed = {
  make(e) { e.w = 48; e.h = 18; e.y += T - 18; },
  update(e, s) { if (overlap(s.p, e)) C.exit(s, 'bed'); },
};

// ── 최종 보스: 부장님 (회식 모드) ──────────────────────────
// 돌진하다 벽에 부딪혀 어지러워할 때 머리를 밟는다. 세 번.
const BOSS_LINES = {
  intro: '김대리~ 퇴근해? 회식 가야지!',
  hit1: '아야! 김대리 지금 상사를 밟은 거야?!',
  hit2: '좋아... 2차는 노래방이다!!',
  hit3: '김대리... 내일... 보자...',
  throw: '이 서류 내일까지!',
  charge: '으라차차! 회식은 의무야!',
  slam: '전원 집합!!',
  kakao: '단톡방 초대했다~',
  soju: '자, 한 잔 받아!',
};
ENT.boss = {
  make(e) {
    e.w = 22; e.h = 34; e.y += T - 34; e.hp = 3; e.st = 'wait'; e.tm = 0; e.dir = -1;
    e.vx = 0; e.vy = 0; e.inv = 0; e.phase = 0; e.seq = 0; e.floorY = e.y;
  },
  update(e, s) {
    const p = s.p;
    e.tm++;
    if (e.inv > 0) e.inv--;
    const face = () => { e.dir = p.x + p.w / 2 < e.x + e.w / 2 ? -1 : 1; };
    const line = (k) => say(s, BOSS_LINES[k], 'boss', 100, [e.x + e.w / 2, e.y - 6]);
    const ground = () => {
      e.vy = Math.min(e.vy + 0.5, 8); e.y += e.vy;
      if (e.y >= e.floorY) { e.y = e.floorY; const hard = e.vy > 3; e.vy = 0; return hard ? 2 : 1; }
      return 0;
    };
    const atWall = () => solidAtPx(s, e.dir > 0 ? e.x + e.w + 1 : e.x - 1, e.y + e.h - 6);
    switch (e.st) {
      case 'wait': if (e.tm > 30) { e.st = 'intro'; e.tm = 0; line('intro'); ev(s, 'music', { name: 'boss' }); } break;
      case 'intro': face(); if (e.tm > 100) { e.st = 'idle'; e.tm = 0; } break;
      case 'idle': {
        face();
        if (e.tm > 34 - e.phase * 8) {
          const list = [['throw', 'charge', 'slam'], ['kakao', 'charge', 'throw', 'slam'], ['soju', 'charge', 'kakao', 'slam']][e.phase];
          const pick = list[e.seq % list.length]; e.seq++;
          // 돌진은 꼭 들어가게: 세 번째마다 돌진
          e.st = e.seq % 3 === 0 ? 'chargeWarn' : pick === 'charge' ? 'chargeWarn' : pick; e.tm = 0; e.n = 0;
          if (e.st === 'chargeWarn') line('charge'); else line(e.st);
        }
        break;
      }
      case 'throw': {
        face();
        const gap = 22 - e.phase * 4;
        if (e.tm % gap === 1 && e.n < 3 + e.phase) {
          e.n++;
          const tx = p.x + p.w / 2 + (e.n - 2) * 22, sx = e.x + e.w / 2, sy = e.y + 6;
          const tt = 46, vx = (tx - sx) / tt, vy = -(0.18 * tt) / 2 - 1.5;
          KT.core.API.spawn(s, { t: 'proj', x: sx, y: sy, w: 8, h: 8, vx, vy, g: 0.18, spr: 'paper', spin: 0.3, cause: 'paper', splat: 'paper' });
          sfx(s, 'throw');
        }
        if (e.tm > gap * (3 + e.phase) + 20) { e.st = 'idle'; e.tm = 0; }
        break;
      }
      case 'chargeWarn': face(); e.shakeX = (e.tm % 4 < 2 ? 1 : -1); if (e.tm > 36 - e.phase * 6) { e.st = 'charge'; e.tm = 0; e.shakeX = 0; sfx(s, 'dash'); } break;
      case 'charge':
        e.x += e.dir * (3.0 + e.phase * 0.55);
        if (e.tm % 6 === 0) ev(s, 'fx', { k: 'dust', x: e.x + e.w / 2, y: e.y + e.h });
        if (atWall()) {
          e.x = e.dir > 0 ? Math.floor((e.x + e.w) / T) * T - e.w : Math.ceil(e.x / T) * T;
          e.st = 'stun'; e.tm = 0; sfx(s, 'slam'); ev(s, 'shake', { a: 6 });
          e.vy = -3.5; e.x -= e.dir * 4;
        }
        break;
      case 'stun': ground(); if (e.tm > 120 - e.phase * 15) { e.st = 'idle'; e.tm = 0; } break;
      case 'slam':
        if (e.tm === 1) { e.vy = -7.5; sfx(s, 'jump'); }
        if (e.tm > 2) {
          e.y += e.vy; e.vy += 0.4;
          if (e.y >= e.floorY && e.vy > 0) {
            e.y = e.floorY; e.vy = 0; sfx(s, 'slam'); ev(s, 'shake', { a: 6 });
            for (const d of [-1, 1]) KT.core.API.spawn(s, { t: 'proj', x: e.x + e.w / 2 - 6 + d * 10, y: e.floorY + e.h - 10, w: 12, h: 10, vx: d * (2.3 + e.phase * 0.35), ghost: true, spr: 'wave', cause: 'wave', life: 200 });
            e.st = e.n < e.phase ? 'slam' : 'idle'; e.n++; e.tm = 0;
          }
        }
        break;
      case 'kakao':
        if (e.tm % 14 === 1 && e.n < 6 + e.phase) {
          e.n++;
          const x = 24 + rnd(s) * (W - 64);
          KT.core.API.spawn(s, { t: 'proj', x, y: -20, w: 14, h: 10, vy: 1.2, g: 0.06, spr: 'kakao', cause: 'kakao', splat: 'pop', ghost: true, life: 300 });
          sfx(s, 'kakao');
        }
        if (e.tm > 14 * (6 + e.phase) + 30) { e.st = 'idle'; e.tm = 0; }
        break;
      case 'soju':
        face();
        if (e.tm % 26 === 1 && e.n < 3) {
          e.n++;
          KT.core.API.spawn(s, { t: 'proj', x: e.x + e.w / 2, y: e.y + 4, w: 6, h: 12, vx: e.dir * (1.6 + e.n * 0.5), vy: -4, g: 0.2, bounce: 0.75, spr: 'soju', spin: 0.25, cause: 'soju', splat: 'glass' });
          sfx(s, 'throw');
        }
        if (e.tm > 26 * 3 + 30) { e.st = 'idle'; e.tm = 0; }
        break;
      case 'hurt':
        if (e.tm === 1) { e.vy = -5; }
        e.y += e.vy; e.vy += 0.35;
        e.x += (W / 2 - e.w / 2 - e.x) * 0.06;
        if (e.y >= e.floorY && e.vy > 0) { e.y = e.floorY; e.vy = 0; }
        if (e.tm > 70) { e.st = 'idle'; e.tm = 0; e.phase = Math.min(2, e.phase + 1); e.seq = 0; }
        break;
      case 'down':
        ground();
        if (e.tm === 120) { s.vars.bossDown = true; ev(s, 'bossDown'); }
        return;
    }
    // 밟기 / 닿기
    if (e.st === 'down' || e.inv > 0) return;
    if (overlap(p, e)) {
      const stomp = p.vy > 0 && p.y + p.h - p.vy <= e.y + 10;
      if (e.st === 'stun' && stomp) {
        e.hp--; e.inv = 60; p.vy = -6; p.jumping = false; p.y = e.y - p.h;
        sfx(s, 'stomp'); ev(s, 'shake', { a: 5 }); ev(s, 'fx', { k: 'stars', x: e.x + e.w / 2, y: e.y });
        if (e.hp <= 0) { e.st = 'down'; e.tm = 0; line('hit3'); ev(s, 'music', { name: 'none' }); }
        else { e.st = 'hurt'; e.tm = 0; line(e.hp === 2 ? 'hit1' : 'hit2'); }
      } else if (e.st !== 'stun') die(s, 'boss');
      else if (stomp === false && p.vy >= 0) { /* 어지러운 부장님은 밀기만 한다 */ p.x += p.x < e.x ? -1 : 1; }
    }
  },
};
})(typeof window !== 'undefined' ? window.KT : globalThis.KT);
