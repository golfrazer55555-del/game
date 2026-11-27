// 칼퇴 — 시뮬레이션 핵심.
// 화면(DOM)을 전혀 쓰지 않고, 같은 입력이면 늘 같은 결과가 나온다(결정론적).
// 그래서 브라우저와 Node(방마다 깰 수 있는지 확인하는 tools/solve.mjs) 양쪽에서 똑같이 돈다.
(function (KT) {
'use strict';

const T = 16, COLS = 24, ROWS = 14, W = COLS * T, H = ROWS * T;

// 움직임 수치 (1프레임 = 1/60초, 단위 px)
const PH = {
  pw: 10, ph: 22,
  run: 2.1, accG: 0.36, decG: 0.55, accA: 0.24, decA: 0.1,
  gUp: 0.24, g: 0.45, maxFall: 6.2,
  jumpV: 5.2, cut: 0.4,
  coyote: 6, buffer: 6,
  slide: 1.4, wjX: 2.4, wjY: 4.8, wjLock: 8,
  airJumpV: 4.7, spring: 8.6,
  iceAcc: 0.05, iceDec: 0.018, conv: 1.1,
  crumbleT: 22, crumbleBack: 150,
};

// ── 작은 도구 ─────────────────────────────────────────
const approach = (v, t, d) => (v < t ? Math.min(v + d, t) : Math.max(v - d, t));
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function rnd(s) { // mulberry32, 상태는 s.seed에
  let t = (s.seed = (s.seed + 0x6D2B79F5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function ev(s, e, o) { const x = o || {}; x.e = e; s.events.push(x); }
const sfx = (s, n) => ev(s, 'sfx', { n });

// ── 타일 ──────────────────────────────────────────────
// # 벽  % 칸막이벽  I 빙판  { } 컨베이어  X 무너지는 블록  R 나타난 블록
// = 한쪽 발판  ^ v < > 압정  F 가짜 벽  ? 숨은 블록  x 무너진 자리  . 빈칸
const isSolidCh = (ch) => ch === '#' || ch === '%' || ch === 'I' || ch === '{' || ch === '}' || ch === 'X' || ch === 'R';
const isSpikeCh = (ch) => ch === '^' || ch === 'v' || ch === '<' || ch === '>';

function openSide(s, side) { const o = KT.rooms[s.ri].open; return !!o && o.indexOf(side) >= 0; }

function tileAt(s, c, r) {
  if (c < 0) return openSide(s, 'L') ? '.' : '#';
  if (c >= COLS) return openSide(s, 'R') ? '.' : '#';
  if (r < 0) return openSide(s, 'T') ? '.' : '#';
  if (r >= ROWS) return '.';
  return s.grid[r][c];
}

function setTile(s, c, r, ch) {
  if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return;
  const row = s.grid[r];
  if (row[c] === ch) return;
  s.grid[r] = row.slice(0, c) + ch + row.slice(c + 1);
  s.gver++;
}

function spikeRect(ch, c, r) {
  const x = c * T, y = r * T;
  if (ch === '^') return { x: x + 2, y: y + 9, w: 12, h: 7 };
  if (ch === 'v') return { x: x + 2, y: y, w: 12, h: 7 };
  if (ch === '<') return { x: x + 9, y: y + 2, w: 7, h: 12 };
  return { x: x, y: y + 2, w: 7, h: 12 };
}

function solidAtPx(s, x, y) { return isSolidCh(tileAt(s, Math.floor(x / T), Math.floor(y / T))); }

// 시야: 두 점 사이에 벽이 있나 (4px 간격으로 훑는다)
function los(s, x0, y0, x1, y1) {
  const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 4);
  for (let i = 1; i < n; i++) {
    const k = i / n;
    if (solidAtPx(s, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k)) return false;
  }
  return true;
}

// ── 플레이어 ──────────────────────────────────────────
function newPlayer(x, y) {
  return {
    x, y, w: PH.pw, h: PH.ph, vx: 0, vy: 0, face: 1,
    ground: true, gch: '#', coy: 0, buf: 0, jumping: false, prevJump: true,
    lock: 0, lockDir: 0, wall: 0, sliding: false, air: 0, onEnt: 0, drop: 0,
    anim: 0, fallMax: 0,
  };
}

const hurtbox = (p) => ({ x: p.x + 2, y: p.y + 3, w: p.w - 4, h: p.h - 5 });

function wallAt(s, p, dir) {
  const x = dir < 0 ? p.x - 1 : p.x + p.w + 0.5;
  const c = Math.floor(x / T);
  const r0 = Math.floor((p.y + 3) / T), r1 = Math.floor((p.y + p.h - 3) / T);
  for (let r = r0; r <= r1; r++) if (isSolidCh(tileAt(s, c, r))) return true;
  const probe = { x: dir < 0 ? p.x - 1 : p.x + p.w, y: p.y + 3, w: 1, h: p.h - 6 };
  for (const e of s.ents) if (e.solid && overlap(probe, e)) return true;
  return false;
}

function moveX(s, p, dx) {
  if (!dx) return false;
  p.x += dx;
  const r0 = Math.floor(p.y / T), r1 = Math.floor((p.y + p.h - 0.001) / T);
  let hit = false;
  if (dx > 0) {
    const c = Math.floor((p.x + p.w - 0.001) / T);
    for (let r = r0; r <= r1; r++) if (isSolidCh(tileAt(s, c, r))) { p.x = c * T - p.w; hit = true; break; }
  } else {
    const c = Math.floor(p.x / T);
    for (let r = r0; r <= r1; r++) if (isSolidCh(tileAt(s, c, r))) { p.x = (c + 1) * T; hit = true; break; }
  }
  for (const e of s.ents) {
    if (!e.solid || !overlap(p, e)) continue;
    p.x = dx > 0 ? e.x - p.w : e.x + e.w; hit = true;
  }
  if (hit) p.vx = 0;
  return hit;
}

function moveY(s, p, dy) {
  if (!dy) return false;
  const pTop = p.y, pBot = p.y + p.h;
  p.y += dy;
  const c0 = Math.floor(p.x / T), c1 = Math.floor((p.x + p.w - 0.001) / T);
  let hit = false;
  if (dy > 0) {
    const r = Math.floor((p.y + p.h - 0.001) / T), top = r * T;
    for (let c = c0; c <= c1; c++) {
      const ch = tileAt(s, c, r);
      if (isSolidCh(ch) || (ch === '=' && pBot <= top + 0.01 && p.drop <= 0)) {
        if (!hit || p.gch === 'I') p.gch = ch;
        hit = true;
        if (ch === 'X') touchCrumble(s, c, r);
      }
    }
    if (hit) { p.y = top - p.h; p.ground = true; }
  } else {
    const r = Math.floor(p.y / T), bot = (r + 1) * T;
    for (let c = c0; c <= c1; c++) {
      const ch = tileAt(s, c, r);
      if (isSolidCh(ch)) hit = true;
      else if (ch === '?' && pTop >= bot - 0.01) { setTile(s, c, r, 'R'); hit = true; ev(s, 'reveal', { c, r }); sfx(s, 'bonk'); }
    }
    if (hit) { p.y = bot; ev(s, 'bonk'); }
  }
  for (const e of s.ents) {
    if (!e.solid || !overlap(p, e)) continue;
    if (dy > 0) { p.y = e.y - p.h; p.ground = true; p.gch = '#'; p.onEnt = e.id; }
    else { p.y = e.y + e.h; const d = KT.ENT[e.t]; if (d && d.bonk) d.bonk(e, s); }
    hit = true;
  }
  if (hit) p.vy = 0;
  return hit;
}

function touchCrumble(s, c, r) {
  const k = r * COLS + c;
  if (!s.crumb[k]) { s.crumb[k] = { t: 0, gone: false }; sfx(s, 'crack'); }
}

function updateCrumble(s) {
  for (const key in s.crumb) {
    const k = +key, cb = s.crumb[key], c = k % COLS, r = (k / COLS) | 0;
    cb.t++;
    if (!cb.gone && cb.t >= PH.crumbleT) {
      setTile(s, c, r, 'x'); cb.gone = true; cb.t = 0;
      ev(s, 'fx', { k: 'crumble', x: c * T + 8, y: r * T + 8 });
    } else if (cb.gone && cb.t >= PH.crumbleBack && !overlap(s.p, { x: c * T, y: r * T, w: T, h: T })) {
      setTile(s, c, r, 'X'); delete s.crumb[key];
    }
  }
}

function updatePlayer(s, inp) {
  const p = s.p;
  let dir = (inp.r ? 1 : 0) - (inp.l ? 1 : 0);
  if (s.drunk) dir = -dir;
  const jp = !!inp.j && !p.prevJump;
  p.prevJump = !!inp.j;
  if (p.lock > 0) { p.lock--; dir = p.lockDir; }
  if (p.drop > 0) p.drop--;

  // 가로
  const ice = p.ground && p.gch === 'I';
  let acc, dec;
  if (p.ground) { acc = ice ? PH.iceAcc : PH.accG; dec = ice ? PH.iceDec : PH.decG; }
  else { acc = PH.accA; dec = PH.decA; }
  if (dir !== 0) {
    const target = dir * PH.run;
    if (Math.abs(p.vx) > PH.run && Math.sign(p.vx) === dir) p.vx = approach(p.vx, target, dec);
    else p.vx = approach(p.vx, target, p.vx * dir < 0 ? acc + dec : acc);
    p.face = dir;
  } else p.vx = approach(p.vx, 0, dec);

  // 아래로 내려가기 (책상 같은 한쪽 발판)
  if (inp.d && p.ground && p.gch === '=') { p.drop = 10; p.y += 1; p.ground = false; }

  // 점프 (코요테 타임 + 입력 버퍼)
  if (jp) p.buf = PH.buffer; else if (p.buf > 0) p.buf--;
  if (p.ground) p.coy = PH.coyote; else if (p.coy > 0) p.coy--;
  p.wall = 0;
  if (!p.ground) { if (wallAt(s, p, -1)) p.wall = -1; else if (wallAt(s, p, 1)) p.wall = 1; }
  if (p.buf > 0) {
    let kind = '';
    if (p.coy > 0) { p.vy = -PH.jumpV; kind = 'jump'; }
    else if (p.wall) { p.vy = -PH.wjY; p.vx = -p.wall * PH.wjX; p.lock = PH.wjLock; p.lockDir = -p.wall; p.face = -p.wall; kind = 'wall'; }
    else if (p.air > 0) { p.air--; p.vy = -PH.airJumpV; kind = 'air'; }
    if (kind) {
      p.buf = 0; p.coy = 0; p.jumping = true; p.ground = false;
      sfx(s, kind === 'air' ? 'airjump' : 'jump');
      ev(s, 'fx', { k: kind === 'air' ? 'steam' : 'dust', x: p.x + p.w / 2, y: p.y + p.h, dir: p.wall || 0 });
    }
  }
  if (p.jumping && !inp.j && p.vy < 0) { p.vy *= PH.cut; p.jumping = false; }
  if (p.vy >= 0) p.jumping = false;

  // 세로
  p.vy += (p.jumping && inp.j && p.vy < 0) ? PH.gUp : PH.g;
  p.sliding = false;
  if (p.wall && dir === p.wall && p.vy > PH.slide) { p.vy = PH.slide; p.sliding = true; }
  if (p.vy > PH.maxFall) p.vy = PH.maxFall;

  let carry = 0;
  if (p.ground) { if (p.gch === '{') carry = -PH.conv; else if (p.gch === '}') carry = PH.conv; }

  moveX(s, p, p.vx + carry);
  const wasGround = p.ground, vy0 = p.vy;
  p.ground = false; p.onEnt = 0;
  moveY(s, p, p.vy);
  if (p.ground && !wasGround && vy0 > 2.5) { ev(s, 'fx', { k: 'land', x: p.x + p.w / 2, y: p.y + p.h }); sfx(s, 'land'); }
  if (p.ground || p.vy < 0) p.fallMax = 0; else p.fallMax += p.vy;
  p.anim += p.ground ? Math.abs(p.vx) : 0;
}

function checkSpikes(s) {
  const hb = hurtbox(s.p);
  const c0 = Math.floor(hb.x / T), c1 = Math.floor((hb.x + hb.w) / T);
  const r0 = Math.floor(hb.y / T), r1 = Math.floor((hb.y + hb.h) / T);
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    const ch = tileAt(s, c, r);
    if (isSpikeCh(ch) && overlap(hb, spikeRect(ch, c, r))) { die(s, 'spike'); return; }
  }
}

function die(s, cause, extra) {
  if (s.dead || s.done) return;
  s.dead = Object.assign({ cause, t: 0, x: s.p.x, y: s.p.y, vx: s.p.vx, vy: s.p.vy }, extra || {});
  ev(s, 'die', { cause });
}

// ── 방 만들기 ─────────────────────────────────────────
const MARK = { o: 'coffee', d: 'decaf', s: 'spring', D: 'door', B: 'watcher', G: 'pigeon', j: 'soju' };

function addEnt(s, def) {
  const e = Object.assign({}, def);
  e.id = s.nid++;
  if (e.c !== undefined) e.x = e.c * T;
  if (e.r !== undefined) e.y = e.r * T;
  if (e.x === undefined) e.x = 0;
  if (e.y === undefined) e.y = 0;
  const d = KT.ENT[e.t];
  if (!d) throw new Error('모르는 물체: ' + e.t);
  if (d.make) d.make(e, s);
  s.ents.push(e);
  return e;
}

function initRoom(ri, perm) {
  const R = KT.rooms[ri];
  const s = {
    ri, t: 0, seed: R.seed || 7 + ri * 101, grid: [], p: null, ents: [], flags: {}, perm: perm || {},
    crumb: {}, events: [], dead: null, done: false, drunk: !!R.drunk, nid: 1, gver: 0, spawn: null,
    vars: {},
  };
  let spawn = null;
  const markers = [];
  R.map.forEach((line, r) => {
    if (line.length !== COLS) throw new Error(`${R.id} ${r}번째 줄 길이 ${line.length}`);
    let row = '';
    for (let c = 0; c < COLS; c++) {
      const ch = line[c];
      if (ch === 'P') { spawn = [c, r]; row += '.'; }
      else if (MARK[ch]) { markers.push([ch, c, r]); row += '.'; }
      else row += ch;
    }
    s.grid.push(row);
  });
  if (R.map.length !== ROWS) throw new Error(`${R.id} 줄 수 ${R.map.length}`);
  if (!spawn) throw new Error(`${R.id}: 시작 위치(P)가 없다`);
  const extra = R.marks || {};
  for (const [ch, c, r] of markers) {
    const key = `${c},${r}`;
    const def = Object.assign({ t: MARK[ch], c, r }, ch === 'd' ? { decaf: true } : null, extra[key] || null);
    if (ch === 'd') def.t = 'coffee';
    addEnt(s, def);
  }
  (R.ents || []).forEach((d) => addEnt(s, d));
  s.spawn = { x: spawn[0] * T + (T - PH.pw) / 2, y: (spawn[1] + 1) * T - PH.ph };
  s.p = newPlayer(s.spawn.x, s.spawn.y);
  s.p.face = R.face || 1;
  if (R.init) R.init(s, API);
  return s;
}

// ── 한 프레임 ─────────────────────────────────────────
function step(s, inp) {
  s.events.length = 0;
  s.t++;
  if (s.dead) { s.dead.t++; return; }
  if (s.done) return;
  const R = KT.rooms[s.ri];

  for (const e of s.ents) { const d = KT.ENT[e.t]; if (d.move) d.move(e, s); }
  if (!s.dead) updatePlayer(s, inp);
  if (!s.dead) {
    for (const e of s.ents) {
      const d = KT.ENT[e.t];
      if (d.update && !e.gone) d.update(e, s);
      if (s.dead || s.done) break;
    }
    if (s.ents.some((e) => e.gone)) s.ents = s.ents.filter((e) => !e.gone);
  }
  if (!s.dead && !s.done) updateCrumble(s);
  if (!s.dead && !s.done) checkSpikes(s);
  if (!s.dead && !s.done && R.trig) {
    for (const tr of R.trig) {
      const bag = tr.perm ? s.perm : s.flags;
      if (bag[tr.id]) continue;
      if (tr.when(s, s.p, API)) { bag[tr.id] = 1; tr.run(s, API); }
      if (s.dead || s.done) break;
    }
  }
  if (!s.dead && !s.done && R.update) R.update(s, API);
  if (s.dead || s.done) return;

  const p = s.p;
  if (p.y > H + 4) { if (openSide(s, 'B')) exit(s, 'B'); else die(s, 'fall'); }
  else if (p.x + p.w < 0 && openSide(s, 'L')) exit(s, 'L');
  else if (p.x > W && openSide(s, 'R')) exit(s, 'R');
  else if (p.y + p.h < 0 && openSide(s, 'T')) exit(s, 'T');
}

function exit(s, how) { if (!s.done) { s.done = how || true; ev(s, 'exit'); } }

// ── 방 스크립트에서 쓰는 도구 ──────────────────────────
const API = {
  T, COLS, ROWS, W, H, PH,
  set: setTile,
  tile: tileAt,
  spawn: addEnt,
  ent: (s, name) => s.ents.find((e) => e.name === name),
  say: (s, text, who, dur, at) => ev(s, 'say', { text, who: who || 'me', dur: dur || 120, at }),
  kakao: (s, from, text) => { ev(s, 'kakao', { from, text }); sfx(s, 'kakao'); },
  banner: (s, text, sub, dur) => ev(s, 'banner', { text, sub, dur: dur || 90 }),
  sfx,
  shake: (s, a) => ev(s, 'shake', { a: a || 4 }),
  fx: (s, k, x, y, o) => ev(s, 'fx', Object.assign({ k, x, y }, o || {})),
  music: (s, name) => ev(s, 'music', { name }),
  kill: die,
  exit,
  rnd,
  // 플레이어가 타일 사각형 (c, r, 너비, 높이) 안에 있나
  inTiles: (p, c, r, w, h) => overlap(p, { x: c * T, y: r * T, w: (w || 1) * T, h: (h || 1) * T }),
  px: (p) => (p.x + p.w / 2) / T, // 플레이어 중심 (타일 단위)
  py: (p) => (p.y + p.h / 2) / T,
  overlap, hurtbox, los, clamp, die, sfxEv: sfx, ev,
};

// 빠른 복제: 물체 안의 경로·패턴 배열은 바뀌지 않으므로 같이 쓰고, 바뀌는 것만 새로 만든다.
function snapshot(s) {
  const n = Object.assign({}, s);
  n.grid = s.grid.slice();
  n.p = Object.assign({}, s.p);
  n.ents = s.ents.map((e) => { const c = Object.assign({}, e); if (e.mv) c.mv = Object.assign({}, e.mv); return c; });
  n.flags = Object.assign({}, s.flags);
  n.perm = Object.assign({}, s.perm);
  n.vars = Object.assign({}, s.vars);
  n.crumb = {};
  for (const k in s.crumb) n.crumb[k] = Object.assign({}, s.crumb[k]);
  n.events = [];
  if (s.dead) n.dead = Object.assign({}, s.dead);
  return n;
}

KT.core = { T, COLS, ROWS, W, H, PH, initRoom, step, snapshot, tileAt, setTile, isSolidCh, isSpikeCh, spikeRect, overlap, hurtbox, newPlayer, rnd, ev, sfx, die, los, solidAtPx, moveX, moveY, clamp, approach, exit, API };
})(typeof window !== 'undefined' ? (window.KT = window.KT || {}) : (globalThis.KT = globalThis.KT || {}));
