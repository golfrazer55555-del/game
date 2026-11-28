'use strict';
/* =========================================================================
 * 두부멘탈 — world.js
 * 물리 · 타일 충돌 · 엔티티 · 보스 로직.
 * DOM도 캔버스도 쓰지 않는다. 그래서 tools/check.mjs 가 Node에서 같은 코드로
 * "모든 스테이지가 실제로 깰 수 있는지"를 자동 탐색으로 확인한다.
 * ========================================================================= */

const TS = 16;          // 타일 한 칸 (월드 px)
const VW = 480;         // 화면 가로 (월드 px)
const VH = 270;         // 화면 세로
const DT = 1 / 120;     // 고정 시간 간격

const PHYS = {
  RUN: 138, ACC_G: 1500, DEC_G: 1900, ACC_A: 1050, DEC_A: 650,
  ICE_ACC: 260, ICE_DEC: 60,
  GRAV: 1450, JUMP_V: 405, CUT: 0.42, APEX_V: 70, APEX_G: 0.55, MAXFALL: 390,
  COYOTE: 0.09, BUFFER: 0.13,
  DASH_V: 335, DASH_T: 0.15, DASH_END_X: 190, DASH_END_Y: 150, DASH_CD: 0.2,
  WALL_SLIDE: 62, WJ_VX: 165, WJ_VY: 385, WJ_LOCK: 0.13, WALL_COYOTE: 0.08,
  SPRING_V: 610,
  SPLAT: 9 * TS + 4,          // 이만큼(9칸) 넘게 떨어지면 으깨진다
};

const T = {
  EMPTY: 0, SOLID: 1, ONEWAY: 2,
  SPIKE_U: 3, SPIKE_D: 4, SPIKE_L: 5, SPIKE_R: 6,
  FAKE: 7, HIDDEN: 8, HIDDEN_ON: 9, ICE: 10, FAKESPIKE: 11,
  GRAV_UP: 12, GRAV_DOWN: 13, SPRING: 14, SPRING_D: 15, CHILI: 16,
};
const TILE_CHARS = {
  '.': T.EMPTY, ' ': T.EMPTY, '#': T.SOLID, '=': T.ONEWAY,
  '^': T.SPIKE_U, 'v': T.SPIKE_D, '<': T.SPIKE_L, '>': T.SPIKE_R,
  'x': T.FAKE, '?': T.HIDDEN, 'I': T.ICE, 'f': T.FAKESPIKE,
  'U': T.GRAV_UP, 'D': T.GRAV_DOWN, 'B': T.SPRING, 'b': T.SPRING_D, '*': T.CHILI,
};
const ENT_CHARS = { '~': 'crumble', 'C': 'checkpoint', 'G': 'goal' };
const isSolidTile = t => t === T.SOLID || t === T.HIDDEN_ON || t === T.ICE || t === T.SPRING || t === T.SPRING_D;
const isSpike = t => t >= T.SPIKE_U && t <= T.SPIKE_R;

function spikeRect(t, tx, ty) {
  const x = tx * TS, y = ty * TS;
  switch (t) {
    case T.SPIKE_U: return [x + 2, y + 8, 12, 8];
    case T.SPIKE_D: return [x + 2, y, 12, 8];
    case T.SPIKE_L: return [x + 8, y + 2, 8, 12];   // 오른쪽에 붙어서 왼쪽을 찌른다
    case T.SPIKE_R: return [x, y + 2, 8, 12];
  }
  return null;
}

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const approach = (v, t, d) => v < t ? Math.min(v + d, t) : Math.max(v - d, t);
const ov = (ax, ay, aw, ah, bx, by, bw, bh) => ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
const ovE = (a, b) => ov(a.x, a.y, a.w, a.h, b.x, b.y, b.w, b.h);
function circleRect(cx, cy, r, x, y, w, h) {
  const nx = clamp(cx, x, x + w), ny = clamp(cy, y, y + h);
  const dx = cx - nx, dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/* ---------- 맵 빌더: 스테이지 데이터는 이걸로 그린다 ---------- */
class MapBuilder {
  constructor(w, h) {
    this.w = w; this.h = h;
    this.c = Array.from({ length: h }, () => Array(w).fill('.'));
    this.ents = [];
  }
  put(x, y, ch) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.c[y][x] = ch; return this; }
  fill(x0, y0, x1, y1, ch) {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) this.put(x, y, ch);
    return this;
  }
  str(x, y, s) { for (let i = 0; i < s.length; i++) if (s[i] !== ' ') this.put(x + i, y, s[i]); return this; }
  ent(type, props) { this.ents.push(Object.assign({ type }, props)); return this; }
  rows() { return this.c.map(r => r.join('')); }
}

/* ---------- 플레이어 ---------- */
function makePlayer(x, y) {
  return {
    x, y, w: 10, h: 11, vx: 0, vy: 0, facing: 1,
    onGround: false, groundEnt: null, onIce: false, coyote: 0, jumpBuf: 0, jumpHeld: false,
    dashes: 1, dashT: 0, dashDX: 0, dashDY: 0, dashCD: 0, dashGrace: 0,
    wallDir: 0, lastWall: 0, wallCoyote: 0, wallLock: 0, wallLockDir: 0, sliding: false,
    fallStart: y, danger: false, dangerT: 0, dead: false, cause: null, alive: 0, lastVy: 0,
    savedFall: false,
  };
}

/* ---------- 엔티티 정의 레지스트리 ---------- */
const ENT = {};
function defEnt(name, o) { ENT[name] = o; }

/* ---------- 레벨 ---------- */
class Level {
  constructor(def, persist, opts = {}) {
    this.def = def;
    this.persist = persist || { cp: -1, cpState: null, deaths: 0, flags: {} };
    this.headless = !!opts.headless;
    this.staticOnly = !!opts.staticOnly;
    this.events = [];
    this.time = 0;
    this.grav = 1;
    this.invert = false; this.swap = false; this.mirror = false; this.flipV = false;
    this.dark = 0; this.flash = 0;
    this.won = false;
    this.theme = def.theme || 'kitchen';
    this.music = def.music || 'kitchen';
    this.forceCam = null;
    this.flags = {};
    this.eaten = new Map();
    this.rng = mulberry32(def.seed || 1234);
    this.cpCount = 0;

    const mb = def.build();
    const rows = mb.rows();
    this.h = rows.length; this.w = rows[0].length;
    this.tiles = new Uint8Array(this.w * this.h);
    this.ents = [];
    let spawn = { x: 2 * TS, y: 2 * TS };
    const pending = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const ch = rows[y][x];
        if (ch in TILE_CHARS) this.tiles[y * this.w + x] = TILE_CHARS[ch];
        else if (ch === 'P') spawn = { x: x * TS + 3, y: y * TS + TS - 11 };
        else if (ch in ENT_CHARS) pending.push({ type: ENT_CHARS[ch], x, y });
        else throw new Error(`${def.id}: 모르는 타일 '${ch}' (${x},${y})`);
      }
    }
    for (const e of pending.concat(mb.ents)) this.addEnt(e);
    this.spawnAt = spawn;

    // 체크포인트에서 부활
    if (this.persist.cp >= 0) {
      const cp = this.ents.find(e => e.type === 'checkpoint' && e.idx === this.persist.cp);
      if (cp) {
        spawn = { x: cp.x + 2, y: cp.y + cp.h - 11 };
        const st = this.persist.cpState;
        if (st) { this.grav = st.grav; this.invert = st.invert; this.swap = st.swap; this.mirror = st.mirror; Object.assign(this.flags, st.flags || {}); }
      }
    }
    for (const e of this.ents) if (e.type === 'checkpoint' && e.idx <= this.persist.cp) e.on = true;
    this.player = makePlayer(spawn.x, spawn.y);
    if (this.grav < 0) this.player.y = spawn.y - (TS - 11);
    this.triggers = (def.triggers || []).map(t => Object.assign({ fired: false }, t));
    if (def.init) def.init(this);
  }

  addEnt(d) {
    const e = Object.assign({}, d);
    const k = ENT[e.type];
    if (!k) throw new Error('모르는 엔티티: ' + e.type);
    e.solid = false; e.oneway = false; e.dead = false;
    if (e.tile !== false) { e.tx = e.x; e.ty = e.y; e.x = e.x * TS; e.y = e.y * TS; }
    e.w = e.w || TS; e.h = e.h || TS;
    if (k.init) k.init(e, this);
    if (this.staticOnly && k.dynamic) return null;
    this.ents.push(e);
    return e;
  }
  spawnEnt(d) { d.tile = false; return this.addEnt(d); }

  emit(type, data) { if (!this.headless) this.events.push(Object.assign({ type }, data)); }
  say(text, o) { this.emit('say', Object.assign({ text }, o)); }
  banner(text, sub, color) { this.emit('banner', { text, sub, color }); }

  tile(tx, ty) {
    if (tx < 0 || tx >= this.w) return T.SOLID;
    if (ty < 0 || ty >= this.h) return T.EMPTY;
    return this.tiles[ty * this.w + tx];
  }
  setTile(tx, ty, t) { if (tx >= 0 && ty >= 0 && tx < this.w && ty < this.h) this.tiles[ty * this.w + tx] = t; }

  /* 충돌: (x,y,w,h)가 막히는지. 막히면 가장 바깥 경계를 돌려준다.
   * o.dirY: 세로로 움직이는 중이면 +1(아래)/-1(위) — 한쪽 발판 판정에 쓴다
   * o.prevB: 움직이기 전 바닥 y,  o.reveal: 숨은 블록을 드러낼지,  o.ex: 무시할 엔티티 */
  hit(x, y, w, h, o) {
    let r = null;
    const add = (bx, by, bw, bh) => {
      if (!r) r = { l: bx, r: bx + bw, t: by, b: by + bh };
      else { r.l = Math.min(r.l, bx); r.r = Math.max(r.r, bx + bw); r.t = Math.min(r.t, by); r.b = Math.max(r.b, by + bh); }
    };
    const e1 = 1e-6;
    const tx0 = Math.floor(x / TS), tx1 = Math.floor((x + w - e1) / TS);
    const ty0 = Math.floor(y / TS), ty1 = Math.floor((y + h - e1) / TS);
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const t = this.tile(tx, ty);
        if (isSolidTile(t)) add(tx * TS, ty * TS, TS, TS);
        else if (t === T.HIDDEN && o && o.reveal) {
          this.setTile(tx, ty, T.HIDDEN_ON);
          this.emit('reveal', { x: tx * TS, y: ty * TS });
          add(tx * TS, ty * TS, TS, TS);
        } else if (t === T.ONEWAY && o && o.dirY > 0 && o.prevB !== undefined && o.prevB <= ty * TS + 0.01) {
          add(tx * TS, ty * TS, TS, TS);
        }
      }
    }
    for (let i = 0; i < this.ents.length; i++) {
      const e = this.ents[i];
      if (!e.solid || e === (o && o.ex)) continue;
      if (!ov(x, y, w, h, e.x, e.y, e.w, e.h)) continue;
      if (e.oneway) {
        if (o && o.dirY > 0 && o.prevB !== undefined && o.prevB <= e.y + 0.01) add(e.x, e.y, e.w, e.h);
      } else add(e.x, e.y, e.w, e.h);
    }
    return r;
  }

  /* 플레이어 이동 (축 분리, 4px씩 쪼개서) */
  movePX(dx, ex) {
    const p = this.player;
    if (!dx) return 0;
    const n = Math.ceil(Math.abs(dx) / 4), st = dx / n;
    for (let i = 0; i < n; i++) {
      p.x += st;
      const h = this.hit(p.x, p.y, p.w, p.h, { reveal: true, ex });
      if (h) {
        // 턱 보정: 대시 중 모서리에 살짝 걸리면 위로 밀어 올려 준다
        if (p.dashT > 0 && p.dashDY === 0) {
          for (let k = 1; k <= 3; k++) {
            const ny = p.y - k * this.grav;
            if (!this.hit(p.x, ny, p.w, p.h, { ex })) { p.y = ny; h.nudged = true; break; }
          }
          if (h.nudged) continue;
        }
        p.x = st > 0 ? h.l - p.w : h.r;
        p.vx = 0;
        return st > 0 ? 1 : -1;
      }
    }
    return 0;
  }
  movePY(dy, ex) {
    const p = this.player;
    if (!dy) return 0;
    const n = Math.ceil(Math.abs(dy) / 4), st = dy / n;
    for (let i = 0; i < n; i++) {
      const prevB = p.y + p.h;
      p.y += st;
      const h = this.hit(p.x, p.y, p.w, p.h, { reveal: true, dirY: st > 0 ? 1 : -1, prevB, ex });
      if (h) {
        // 머리 모서리 보정: 천장 모서리에 3px 이내로 걸리면 옆으로 비켜 준다
        const againstGrav = st * this.grav < 0;
        if (againstGrav) {
          let moved = false;
          for (let k = 1; k <= 3 && !moved; k++) {
            for (const s of [1, -1]) {
              if (!this.hit(p.x + k * s, p.y, p.w, p.h, { dirY: st > 0 ? 1 : -1, prevB, ex })) { p.x += k * s; moved = true; break; }
            }
          }
          if (moved) continue;
        }
        p.y = st > 0 ? h.t - p.h : h.b;
        p.lastVy = p.vy;
        p.vy = 0;
        return st > 0 ? 1 : -1;
      }
    }
    return 0;
  }

  probeGround() {
    const p = this.player, g = this.grav;
    const y = g > 0 ? p.y + 1 : p.y - 1;
    const h = this.hit(p.x, y, p.w, p.h, { dirY: g > 0 ? 1 : -1, prevB: p.y + p.h });
    if (!h) return null;
    const res = { ent: null, ice: false, spring: false };
    // 발밑 타일 종류
    const ty = g > 0 ? Math.floor((p.y + p.h + 1) / TS) : Math.floor((p.y - 1) / TS);
    const tx0 = Math.floor(p.x / TS), tx1 = Math.floor((p.x + p.w - 1e-6) / TS);
    let solidTiles = 0, iceTiles = 0;
    for (let tx = tx0; tx <= tx1; tx++) {
      const t = this.tile(tx, ty);
      if (t === T.ICE) iceTiles++;
      if (isSolidTile(t) || t === T.ONEWAY) solidTiles++;
      if ((g > 0 && t === T.SPRING) || (g < 0 && t === T.SPRING_D)) res.spring = true;
    }
    res.ice = iceTiles > 0 && iceTiles === solidTiles;
    for (const e of this.ents) {
      if (!e.solid) continue;
      if (p.x + p.w <= e.x || p.x >= e.x + e.w) continue;
      if (g > 0 ? Math.abs(p.y + p.h - e.y) < 0.75 : Math.abs(p.y - (e.y + e.h)) < 0.75) {
        if (e.oneway && g < 0) continue;
        res.ent = e;
        if (e.bouncy) res.spring = true;
        break;
      }
    }
    return res;
  }

  wallAt(dir) {
    const p = this.player;
    const h = this.hit(p.x + dir * 2, p.y + 1, p.w, p.h - 2, {});
    return !!h;
  }

  kill(cause) {
    const p = this.player;
    if (p.dead || this.won) return;
    if (this.def.godMode) return;
    p.dead = true; p.cause = cause;
    this.emit('death', { cause, x: p.x + p.w / 2, y: p.y + p.h / 2 });
  }

  setGrav(g) {
    if (this.grav === g) return;
    const p = this.player;
    this.grav = g; p.fallStart = p.y; p.vy *= 0.3; p.onGround = false; p.coyote = 0;
    this.emit('grav', { g });
  }

  /* 움직이는 단단한 엔티티: 태우고 있으면 같이 옮기고, 밀어붙이면 밀고, 못 밀면 압사 */
  moveSolid(e, dx, dy) {
    const p = this.player;
    const riding = !p.dead && p.groundEnt === e;
    e.x += dx; e.y += dy;
    if (p.dead) return;
    if (riding) {
      if (dx) this.movePX(dx, e);
      if (dy) this.movePY(dy, e);
      if (e.solid && ovE(p, e) && !e.oneway) this.kill('crush');
    } else if (e.solid && !e.oneway && ovE(p, e)) {
      this.pushOut(e, dx, dy);
    }
  }
  pushOut(e, dx, dy) {
    const p = this.player;
    if (dx === 0 && dy === 0) {
      // 크기가 변한 경우: 가장 얕은 쪽으로
      const pen = [
        [p.x + p.w - e.x, -1, 0], [e.x + e.w - p.x, 1, 0],
        [p.y + p.h - e.y, 0, -1], [e.y + e.h - p.y, 0, 1]];
      pen.sort((a, b) => a[0] - b[0]);
      dx = pen[0][1]; dy = pen[0][2];
    }
    if (Math.abs(dy) >= Math.abs(dx)) p.y = dy > 0 ? e.y + e.h : e.y - p.h;
    else p.x = dx > 0 ? e.x + e.w : e.x - p.w;
    if (dy > 0 && this.grav > 0) p.vy = Math.max(p.vy, 0);
    if (this.hit(p.x, p.y, p.w, p.h, { ex: e }) || ovE(p, e)) this.kill('crush');
  }
  /* 엔티티 자신의 세로 이동을 타일·(선택)다른 엔티티에 맞춰 자른다 */
  sweepEntY(e, dy, withEnts, withOneway) {
    if (dy <= 0) return dy;
    const x0 = Math.floor((e.x + 0.5) / TS), x1 = Math.floor((e.x + e.w - 0.5) / TS);
    const bottom = e.y + e.h;
    let limit = dy;
    const ty0 = Math.floor(bottom / TS), ty1 = Math.floor((bottom + dy) / TS);
    outer:
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const t = this.tile(tx, ty);
        if (isSolidTile(t) || (withOneway && t === T.ONEWAY)) {
          if (ty * TS >= bottom - 0.01) { limit = Math.min(limit, ty * TS - bottom); break outer; }
        }
      }
    }
    if (withEnts) {
      for (const o of this.ents) {
        if (o === e || !o.solid || !o.stackable) continue;
        if (e.x + e.w <= o.x + 0.5 || e.x >= o.x + o.w - 0.5) continue;
        if (o.y >= bottom - 0.01 && o.y < bottom + limit) limit = o.y - bottom;
      }
    }
    return Math.max(0, limit);
  }

  /* ---------- 한 틱 ---------- */
  step(inp, dt) {
    this.time += dt;
    const p = this.player;
    if (this.def.update) this.def.update(this, dt);
    for (let i = 0; i < this.ents.length; i++) {
      const e = this.ents[i];
      const k = ENT[e.type];
      if (k.update) k.update(e, this, dt);
    }
    if (!this.won) this.stepPlayer(inp, dt);
    if (!p.dead && !this.won) {
      for (const t of this.triggers) {
        if (t.fired && t.once !== false) continue;
        const inside = ov(p.x, p.y, p.w, p.h, t.x * TS, t.y * TS, t.w * TS, t.h * TS);
        if (inside && !t.inside) { t.fired = true; t.fn(this, t); }
        t.inside = inside;
      }
      for (let i = 0; i < this.ents.length; i++) {
        const e = this.ents[i];
        const k = ENT[e.type];
        if (k.post && !p.dead) k.post(e, this, p);
      }
    }
    if (this.ents.some(e => e.dead)) this.ents = this.ents.filter(e => !e.dead);
    for (const [k, t] of this.eaten) if (this.time > t) this.eaten.delete(k);
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt);
  }

  stepPlayer(inp, dt) {
    const p = this.player, P = PHYS, g = this.grav;
    if (p.dead) return;
    p.alive += dt;
    let jumpHeld = inp.jump, jumpPressed = inp.jumpPressed, dashPressed = inp.dashPressed;
    if (this.swap) { jumpHeld = inp.dash; jumpPressed = inp.dashPressed; dashPressed = inp.jumpPressed; }
    let mx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    const my = (inp.down ? 1 : 0) - (inp.up ? 1 : 0);
    if (this.invert) mx = -mx;

    p.coyote -= dt; p.jumpBuf -= dt; p.wallLock -= dt; p.dashCD -= dt; p.wallCoyote -= dt; p.dashGrace -= dt;
    if (jumpPressed) p.jumpBuf = P.BUFFER;
    const steer = p.wallLock > 0 ? p.wallLockDir : mx;
    if (mx) p.facing = mx;

    if (p.onGround && p.dashT <= 0 && p.dashes < 1) { p.dashes = 1; this.emit('refill', {}); }

    // --- 대시 ---
    if (dashPressed && p.dashes > 0 && p.dashCD <= 0) {
      let dx = mx, dy = my;
      if (!dx && !dy) dx = p.facing;
      if (p.onGround && dy === g && dx === 0) { dy = 0; dx = p.facing; }
      if (p.onGround && dy === g) dy = 0;
      const l = Math.hypot(dx, dy);
      p.dashDX = dx / l; p.dashDY = dy / l;
      p.dashT = P.DASH_T; p.dashes--; p.dashCD = P.DASH_CD; p.dashGrace = P.DASH_T + 0.1;
      if (p.danger) p.savedFall = true;
      p.fallStart = p.y; p.jumpHeld = false; p.onGround = false;
      if (dx) p.facing = Math.sign(dx);
      this.emit('dash', { x: p.x + p.w / 2, y: p.y + p.h / 2, dx: p.dashDX, dy: p.dashDY });
    }

    if (p.dashT > 0) {
      p.dashT -= dt;
      p.vx = p.dashDX * P.DASH_V; p.vy = p.dashDY * P.DASH_V;
      if (p.dashT <= 0) {
        p.vx = p.dashDX * P.DASH_END_X; p.vy = p.dashDY * P.DASH_END_Y;
        p.fallStart = p.y;
      }
    } else {
      // --- 좌우 ---
      const ice = p.onGround && p.onIce;
      const acc = p.onGround ? (ice ? P.ICE_ACC : P.ACC_G) : P.ACC_A;
      const dec = p.onGround ? (ice ? P.ICE_DEC : P.DEC_G) : P.DEC_A;
      const target = steer * P.RUN;
      if (steer !== 0 && (Math.abs(p.vx) <= P.RUN || Math.sign(p.vx) !== steer)) p.vx = approach(p.vx, target, acc * dt);
      else p.vx = approach(p.vx, target, dec * dt);
      // --- 중력 ---
      let gr = P.GRAV;
      if (Math.abs(p.vy) < P.APEX_V && jumpHeld) gr *= P.APEX_G;
      p.vy += g * gr * dt;
      if (p.vy * g > P.MAXFALL) p.vy = P.MAXFALL * g;
    }

    // --- 벽 ---
    p.wallDir = 0;
    if (!p.onGround) {
      if (this.wallAt(1)) p.wallDir = 1; else if (this.wallAt(-1)) p.wallDir = -1;
      if (p.wallDir) { p.wallCoyote = P.WALL_COYOTE; p.lastWall = p.wallDir; }
    }
    p.sliding = false;
    if (p.dashT <= 0 && p.wallDir && mx === p.wallDir && p.vy * g > 0) {
      if (p.vy * g > P.WALL_SLIDE) p.vy = P.WALL_SLIDE * g;
      p.sliding = true;
      if (p.danger) p.savedFall = true;
      p.fallStart = p.y;
    }

    // --- 점프 ---
    if (p.jumpBuf > 0) {
      if (p.onGround || p.coyote > 0) {
        if (p.dashT > 0 && p.dashDY === 0) p.vx = Math.sign(p.vx) * Math.max(P.RUN, Math.abs(p.vx) * 0.72);
        p.dashT = 0;
        p.vy = -P.JUMP_V * g; p.jumpBuf = 0; p.coyote = 0; p.onGround = false; p.jumpHeld = true;
        p.fallStart = p.y;
        this.emit('jump', { x: p.x + p.w / 2, y: p.y + p.h });
      } else if (p.wallCoyote > 0) {
        const d = -p.lastWall;
        p.dashT = 0;
        p.vx = d * P.WJ_VX; p.vy = -P.WJ_VY * g; p.wallLock = P.WJ_LOCK; p.wallLockDir = d;
        p.jumpBuf = 0; p.wallCoyote = 0; p.jumpHeld = true; p.facing = d;
        p.fallStart = p.y;
        this.emit('walljump', { x: p.x + (d > 0 ? 0 : p.w), y: p.y + p.h / 2, d });
      }
    }
    if (p.jumpHeld && !jumpHeld && p.vy * g < 0) { p.vy *= P.CUT; p.jumpHeld = false; }
    if (p.vy * g >= 0) p.jumpHeld = false;

    // --- 이동 ---
    const preVy = p.vy;
    this.movePX(p.vx * dt);
    this.movePY(p.vy * dt);
    if (p.dead) return;

    // --- 착지 ---
    const gp = this.probeGround();
    const was = p.onGround;
    p.onGround = !!gp && preVy * g >= -1;
    if (p.onGround) {
      if (!was) {
        const dist = (p.y - p.fallStart) * g;
        if (dist > P.SPLAT && !gp.spring) { this.kill('fall'); return; }
        if (preVy * g > 40) this.emit('land', { x: p.x + p.w / 2, y: g > 0 ? p.y + p.h : p.y, v: Math.abs(preVy) });
        if (p.savedFall) { p.savedFall = false; this.emit('savedfall', {}); }
      }
      p.coyote = P.COYOTE; p.fallStart = p.y; p.groundEnt = gp.ent; p.onIce = gp.ice;
      if (gp.spring && p.dashT <= 0) {
        p.vy = -P.SPRING_V * g; p.onGround = false; p.dashes = Math.max(p.dashes, 1);
        p.fallStart = p.y; p.coyote = 0; p.jumpHeld = false;
        if (gp.ent && gp.ent.onBounce) gp.ent.onBounce(gp.ent, this);
        this.emit('spring', { x: p.x + p.w / 2, y: p.y + p.h });
      }
    } else {
      p.groundEnt = null;
      p.fallStart = g > 0 ? Math.min(p.fallStart, p.y) : Math.max(p.fallStart, p.y);
    }
    p.danger = !p.onGround && p.dashT <= 0 && (p.y - p.fallStart) * g > P.SPLAT;
    if (p.danger) p.dangerT += dt; else p.dangerT = 0;

    // --- 타일 위험물 · 아이템 ---
    const x0 = Math.floor(p.x / TS), x1 = Math.floor((p.x + p.w - 1e-6) / TS);
    const y0 = Math.floor(p.y / TS), y1 = Math.floor((p.y + p.h - 1e-6) / TS);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const t = this.tile(tx, ty);
        if (isSpike(t)) {
          const r = spikeRect(t, tx, ty);
          if (ov(p.x + 1, p.y + 1, p.w - 2, p.h - 2, r[0], r[1], r[2], r[3])) { this.kill('spike'); return; }
        } else if (t === T.GRAV_UP || t === T.GRAV_DOWN) {
          const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
          if (Math.floor(cx / TS) === tx && Math.floor(cy / TS) === ty) this.setGrav(t === T.GRAV_UP ? -1 : 1);
        } else if (t === T.CHILI) {
          const k = ty * this.w + tx;
          if (p.dashes < 1 && !this.eaten.has(k) && ov(p.x, p.y, p.w, p.h, tx * TS + 3, ty * TS + 3, 10, 10)) {
            p.dashes = 1; this.eaten.set(k, this.time + 2.5);
            this.emit('chili', { x: tx * TS + 8, y: ty * TS + 8 });
          }
        }
      }
    }
    // --- 떨어짐 ---
    if (g > 0 && p.y > this.h * TS + 24) this.kill('pit');
    if (g < 0 && p.y < -48) this.kill('pit');
  }
}

/* =========================================================================
 * 엔티티들
 * ========================================================================= */

// 무너지는 블록
defEnt('crumble', {
  init(e) { e.solid = true; e.state = 0; e.t = 0; e.ox = e.x; e.oy = e.y; },
  update(e, L, dt) {
    const p = L.player;
    if (e.state === 0) {
      if (p.groundEnt === e && !p.dead) { e.state = 1; e.t = 0.38; L.emit('sfx', { name: 'crack' }); }
    } else if (e.state === 1) {
      e.t -= dt;
      if (e.t <= 0) { e.state = 2; e.solid = false; e.t = 2.4; L.emit('fx', { kind: 'crumble', x: e.x, y: e.y }); }
    } else {
      e.t -= dt;
      if (e.t <= 0 && !ovE(p, e)) { e.state = 0; e.solid = true; }
    }
  },
});

// 체크포인트 (간장 종지)
defEnt('checkpoint', {
  init(e, L) { e.idx = L.cpCount++; e.w = 14; e.h = 12; e.x += 1; e.y += 4; e.on = false; },
  post(e, L, p) {
    if (e.on || !ovE(p, e)) return;
    e.on = true;
    L.persist.cp = e.idx;
    L.persist.cpState = { grav: L.grav, invert: L.invert, swap: L.swap, mirror: L.mirror, flags: Object.assign({}, L.flags) };
    for (const o of L.ents) if (o.type === 'checkpoint' && o.idx < e.idx) o.on = true;
    L.emit('checkpoint', { x: e.x + 7, y: e.y });
  },
});

// 골 (냄비)
defEnt('goal', {
  init(e) { e.w = 20; e.h = 14; e.x -= 2; e.y += 2; e.locked = !!e.locked; },
  post(e, L, p) {
    if (e.locked || L.won || !ovE(p, e)) return;
    L.won = true;
    L.emit('goal', { x: e.x + 10, y: e.y, final: !!e.final });
  },
});

// 표지판 (그림 전용)
defEnt('sign', { init(e) { e.w = 16; e.h = 16; } });

// 꾸밈 (그림 전용)
defEnt('deco', { init(e) { } });

// 바닥 붕괴 트랩: 트리거 영역에 들어가면 지정 영역 타일이 사라진다
defEnt('collapse', {
  dynamic: true,
  init(e) { e.armed = true; e.t = -1; },
  update(e, L, dt) {
    const p = L.player;
    if (e.armed && !p.dead && ov(p.x, p.y, p.w, p.h, e.trig[0] * TS, e.trig[1] * TS, e.trig[2] * TS, e.trig[3] * TS)) {
      e.armed = false; e.t = e.delay || 0.12;
      L.emit('sfx', { name: 'rumble' });
    }
    if (e.t > 0) {
      e.t -= dt;
      if (e.t <= 0) {
        for (let y = e.ty; y < e.ty + e.th; y++) for (let x = e.tx; x < e.tx + e.tw; x++) {
          if (isSolidTile(L.tile(x, y))) L.emit('fx', { kind: 'crumble', x: x * TS, y: y * TS });
          L.setTile(x, y, e.spikes && y === e.ty + e.th - 1 ? T.SPIKE_U : T.EMPTY);
        }
        L.emit('shake', { amt: 4 });
        L.emit('sfx', { name: 'crash' });
        if (e.say) L.say(e.say);
      }
    }
  },
});

// 떨어지는 맷돌: 밑을 지나가면 떨어진다
defEnt('dropper', {
  dynamic: true,
  init(e) { e.w = e.pw || 28; e.h = e.ph || 22; e.x += (TS * 2 - e.w) / 2; e.solid = true; e.state = 0; e.vy = 0; e.t = 0; },
  update(e, L, dt) {
    const p = L.player;
    if (e.state === 0) {
      const a = e.trig ? e.trig[0] * TS : e.x - 4, b = e.trig ? e.trig[1] * TS : e.x + e.w + 4;
      if (!p.dead && p.x + p.w > a && p.x < b && p.y > e.y) { e.state = 1; e.t = e.wait || 0.1; L.emit('sfx', { name: 'creak' }); }
    } else if (e.state === 1) {
      e.t -= dt; if (e.t <= 0) e.state = 2;
    } else if (e.state === 2) {
      e.vy = Math.min(e.vy + 2200 * dt, 520);
      const want = e.vy * dt;
      const dy = L.sweepEntY(e, want, false, false);
      L.moveSolid(e, 0, dy);
      if (dy < want - 0.001) { e.state = 3; L.emit('shake', { amt: 5 }); L.emit('sfx', { name: 'thud' }); L.emit('fx', { kind: 'dust', x: e.x + e.w / 2, y: e.y + e.h }); }
    }
  },
});

// 튀어나오는 가시
defEnt('popspike', {
  dynamic: true,
  init(e) { e.n = e.n || 1; e.w = e.n * TS; e.h = TS; e.ext = 0; e.state = 0; e.t = 0; },
  update(e, L, dt) {
    const p = L.player;
    const d = (e.dist === undefined ? 1 : e.dist) * TS;
    const near = !p.dead && p.x + p.w > e.x - d && p.x < e.x + e.w + d && Math.abs((p.y + p.h) - (e.y + TS)) < TS * 1.6;
    if (e.state === 0 && near) { e.state = 1; e.t = e.delay || 0.2; }
    else if (e.state === 1) { e.t -= dt; e.ext = 0.15; if (e.t <= 0) { e.state = 2; e.t = e.hold || 0.8; L.emit('sfx', { name: 'shing' }); } }
    else if (e.state === 2) { e.ext = Math.min(1, e.ext + dt * 16); e.t -= dt; if (e.t <= 0) { e.state = 3; } }
    else if (e.state === 3) { e.ext = Math.max(0, e.ext - dt * 4); if (e.ext <= 0) { e.state = 4; e.t = 0.35; } }
    else if (e.state === 4) { e.t -= dt; if (e.t <= 0) e.state = 0; }
  },
  post(e, L, p) {
    if (e.ext < 0.5) return;
    const top = e.y + TS - 10 * e.ext;
    if (ov(p.x + 1, p.y + 1, p.w - 2, p.h - 2, e.x + 2, top + 2, e.w - 4, e.y + TS - top - 2)) L.kill('spike');
  },
});

// 강판 톱니 (원형 위험물). path(타일 좌표)를 왕복(loop면 순환)하거나 orbit [cx, cy, 반지름px, 속도]로 돈다
defEnt('saw', {
  dynamic: true,
  init(e) {
    e.r = e.r || 10; e.spin = 0;
    e.pts = (e.path || [[e.tx + 0.5, e.ty + 0.5]]).map(q => [q[0] * TS, q[1] * TS]);
    if (e.loop && e.pts.length > 1) e.pts.push(e.pts[0]);
    e.lens = []; e.total = 0;
    for (let i = 1; i < e.pts.length; i++) { const l = Math.hypot(e.pts[i][0] - e.pts[i - 1][0], e.pts[i][1] - e.pts[i - 1][1]); e.lens.push(l); e.total += l; }
    e.s = (e.offset || 0) * e.total;
    ENT.saw.place(e);
  },
  place(e) {
    if (e.orbit) {
      const a = (e.phase || 0) + e.s;
      e.cx = e.orbit[0] * TS + Math.cos(a) * e.orbit[2];
      e.cy = e.orbit[1] * TS + Math.sin(a) * e.orbit[2];
      return;
    }
    if (e.total <= 0) { e.cx = e.pts[0][0]; e.cy = e.pts[0][1]; return; }
    let d = e.loop ? e.s % e.total : e.s % (2 * e.total);
    if (!e.loop && d > e.total) d = 2 * e.total - d;
    for (let i = 0; i < e.lens.length; i++) {
      if (d <= e.lens[i] || i === e.lens.length - 1) {
        const k = e.lens[i] ? Math.min(1, d / e.lens[i]) : 0;
        e.cx = e.pts[i][0] + (e.pts[i + 1][0] - e.pts[i][0]) * k;
        e.cy = e.pts[i][1] + (e.pts[i + 1][1] - e.pts[i][1]) * k;
        return;
      }
      d -= e.lens[i];
    }
  },
  update(e, L, dt) {
    e.spin += dt * 14;
    e.s += (e.orbit ? e.orbit[3] : (e.speed || 60)) * dt;
    ENT.saw.place(e);
  },
  post(e, L, p) { if (circleRect(e.cx, e.cy, e.r - 2, p.x, p.y, p.w, p.h)) L.kill('saw'); },
});

// 움직이는 도마 (발판)
defEnt('mover', {
  dynamic: true,
  init(e) {
    e.w = (e.tw || 3) * TS; e.h = 8; e.solid = true; e.oneway = !!e.thin;
    e.pts = e.path.map(q => [q[0] * TS, q[1] * TS]);
    e.x = e.pts[0][0]; e.y = e.pts[0][1];
    e.seg = 0; e.dir = 1; e.wait = 0;
  },
  update(e, L, dt) {
    if (e.wait > 0) { e.wait -= dt; return; }
    const b = e.pts[e.seg + e.dir];
    if (!b) { e.dir = -e.dir; e.wait = e.pause || 0.4; return; }
    const dx = b[0] - e.x, dy = b[1] - e.y, dist = Math.hypot(dx, dy);
    const step = (e.speed || 50) * dt;
    let mx, my;
    if (dist <= step) { mx = dx; my = dy; e.seg += e.dir; if (e.seg <= 0 || e.seg >= e.pts.length - 1) { e.dir = e.seg <= 0 ? 1 : -1; e.wait = e.pause || 0.4; } }
    else { mx = dx / dist * step; my = dy / dist * step; }
    L.moveSolid(e, mx, my);
  },
});

// 가스레인지 불꽃: on/off 주기
defEnt('burner', {
  dynamic: true,
  init(e) { e.len = e.len || 3; e.on = e.on || 1.2; e.off = e.off || 1.6; e.offset = e.offset || 0; e.state = 'off'; e.k = 0; },
  update(e, L) {
    const per = e.on + e.off;
    const t = ((L.time + e.offset) % per + per) % per;
    e.k = t;
    if (t < e.off - 0.55) e.state = 'off';
    else if (t < e.off) e.state = 'warn';
    else e.state = 'on';
  },
  post(e, L, p) {
    if (e.state !== 'on') return;
    const hgt = e.len * TS;
    if (e.down) { if (ov(p.x + 1, p.y + 1, p.w - 2, p.h - 2, e.x + 3, e.y + TS, 10, hgt)) L.kill('fire'); }
    else if (ov(p.x + 1, p.y + 1, p.w - 2, p.h - 2, e.x + 3, e.y - hgt, 10, hgt)) L.kill('fire');
  },
});

// 로딩 스피너: 공 n개가 원을 그리며 돈다
defEnt('spinner', {
  dynamic: true,
  init(e) { e.cx = e.tx * TS + 8; e.cy = e.ty * TS + 8; e.r = e.r || 30; e.n = e.n || 6; e.speed = e.speed || 2; e.br = e.br || 5; e.ang = e.phase || 0; e.gapN = e.gapN || 0; },
  update(e, L, dt) { e.ang += e.speed * dt; },
  balls(e) {
    const out = [];
    for (let i = 0; i < e.n; i++) {
      if (i < e.gapN) continue;
      const a = e.ang + i * Math.PI * 2 / e.n;
      out.push([e.cx + Math.cos(a) * e.r, e.cy + Math.sin(a) * e.r]);
    }
    return out;
  },
  post(e, L, p) {
    for (const b of ENT.spinner.balls(e)) if (circleRect(b[0], b[1], e.br - 1, p.x, p.y, p.w, p.h)) { L.kill('spinner'); return; }
  },
});

// 팁 발판: 글자가 발판이다. 주기적으로 사라질 수 있다
defEnt('tipplat', {
  init(e) {
    e.w = (e.tw || 6) * TS; e.h = 10; e.y += 3; e.solid = true; e.oneway = e.oneway !== false;
    e.vis = 1; e.cyc = !!e.on;
    if (e.cyc) e.dynamicCycle = true;
  },
  update(e, L) {
    if (!e.cyc) return;
    const per = e.on + e.off;
    const t = ((L.time + (e.offset || 0)) % per + per) % per;
    let solid;
    if (t < e.on - 0.7) { e.vis = 1; solid = true; }
    else if (t < e.on) { e.vis = (Math.floor(t * 12) % 2) ? 0.35 : 1; solid = true; }
    else { e.vis = 0; solid = false; }
    if (solid && !e.solid && ovE(L.player, e)) solid = false;
    e.solid = solid;
  },
  post(e, L, p) {
    if (!e.spikes || !e.solid) return;
    const sx = e.x + e.spikes[0] * TS, sw = (e.spikes[1] - e.spikes[0]) * TS;
    if (ov(p.x + 1, p.y + 1, p.w - 2, p.h - 2, sx + 2, e.y - 7, sw - 4, 7)) L.kill('spike');
  },
});

// 로딩 바: L.loadPct(0~100)에 따라 늘었다 줄었다
defEnt('bar', {
  init(e) { e.maxW = (e.tw || 40) * TS; e.w = 1; e.h = 8; e.solid = true; },
  update(e, L) {
    const nw = Math.max(1, e.maxW * clamp(L.loadPct || 0, 0, 100) / 100);
    const old = e.w;
    e.w = nw;
    const p = L.player;
    if (nw > old && !p.dead && ovE(p, e)) L.pushOut(e, 0, 0);
    e.warn = !!L.barWarn;
  },
});

// F5 키: 밟으면 로딩 100%
defEnt('f5key', {
  init(e) { e.w = 2 * TS; e.h = 12; e.y += 4; e.solid = true; e.pressed = 0; },
  update(e, L, dt) {
    const p = L.player;
    if (p.groundEnt === e && !L.flags.f5) {
      L.flags.f5 = true; e.pressed = 1;
      L.emit('sfx', { name: 'click' });
      if (L.def.onF5) L.def.onF5(L);
    }
    if (e.pressed > 0) e.pressed = Math.max(0.3, e.pressed - dt);
  },
});

// 팝업 창: 위에서 떨어져 쌓이고, 일정 시간 뒤 닫힌다. 깔리면 압사
defEnt('popup', {
  init(e) {
    e.solid = true; e.stackable = true; e.vy = 0; e.landed = false; e.life = e.life || 7.5; e.closing = 0; e.age = 0;
    e.bouncy = !!e.bouncy;
  },
  update(e, L, dt) {
    e.age += dt;
    if (e.closing > 0) {
      e.closing -= dt;
      if (e.closing <= 0) { e.dead = true; e.solid = false; }
      return;
    }
    const want = Math.max(0.0001, (e.vy = Math.min(e.vy + 900 * dt, 330)) * dt);
    const dy = L.sweepEntY(e, want, true, true);
    if (dy > 0.0001) {
      L.moveSolid(e, 0, dy);
      if (dy < want - 0.001) { if (!e.landed) { e.landed = true; L.emit('sfx', { name: 'thud' }); L.emit('shake', { amt: 2 }); } e.vy = 0; }
      else e.landed = false;
    } else {
      if (!e.landed) { e.landed = true; L.emit('sfx', { name: 'thud' }); L.emit('shake', { amt: 2 }); }
      e.vy = 0;
    }
    if (e.landed) { e.life -= dt; if (e.life <= 0) { e.closing = 0.35; L.emit('sfx', { name: 'close' }); } }
    if (e.y > L.h * TS + 40) e.dead = true;
  },
});

// 팝업 생성기: 정해진 순서대로 계속 떨어뜨린다 (매번 같은 패턴이라 외울 수 있다)
const POPUP_TEXTS = [
  ['경고', '두부.exe가 응답하지 않습니다'],
  ['업데이트', '업데이트 설치 중 (1/9999)'],
  ['광고', '근처의 싱글 두부를 만나보세요'],
  ['바이러스 검사', '위협 발견: 당신'],
  ['확인', '정말 종료하시겠습니까? 안 됩니다'],
  ['오류', '오류가 발생했습니다. 이유는 없습니다'],
  ['알림', '점심 메뉴: 두부조림 (잔인)'],
  ['설치 마법사', '콩 드라이버를 설치합니다'],
  ['메모리 부족', '멘탈 용량이 부족합니다'],
  ['축하합니다!', '당신은 100번째 방문자! (거짓말)'],
];
defEnt('popspawner', {
  dynamic: true,
  init(e) { e.t = e.delay || 0.6; e.i = 0; e.active = e.active !== false; e.next = e.seq[0]; },
  update(e, L, dt) {
    if (!e.active) return;
    e.t -= dt;
    e.next = e.seq[e.i % e.seq.length];
    if (e.t > 0) return;
    if (e.stopAbove !== undefined && L.player.y < e.stopAbove * TS) { e.t = 0.5; return; }
    const s = e.next;
    e.i++;
    e.t = s[2] || e.every || 1.2;
    const w = s[1] * TS;
    const txt = POPUP_TEXTS[(e.i * 7 + s[0]) % POPUP_TEXTS.length];
    // 두부가 보는 화면 바로 위에서 떨어진다 (맵 맨 위에서 떨어뜨리면 위쪽 선반에만 쌓여서 긴장감이 없다)
    const y = Math.max(-48, Math.min(L.player.y - 250, L.h * TS - 200));
    L.spawnEnt({ type: 'popup', x: s[0] * TS, y, w, h: 40, title: txt[0], body: txt[1], bouncy: !!s[3], life: e.life });
  },
});

// 마우스 커서: 두부를 쫓아와서 클릭한다
defEnt('cursor', {
  dynamic: true,
  init(e) { e.w = 12; e.h = 18; e.cx = e.x; e.cy = e.y; e.state = 'idle'; e.t = 0; e.active = !!e.active; e.vx = 0; e.vy = 0; },
  update(e, L, dt) {
    if (!e.active) return;
    const p = L.player;
    const tx = p.x + p.w / 2, ty = p.y + p.h / 2;
    e.t -= dt;
    if (e.state === 'idle') { e.state = 'chase'; e.t = 1.5; }
    if (e.state === 'chase') {
      const dx = tx - e.cx, dy = ty - e.cy, d = Math.hypot(dx, dy) || 1;
      const sp = e.speed || 85;
      e.vx = approach(e.vx, dx / d * sp, 260 * dt); e.vy = approach(e.vy, dy / d * sp, 260 * dt);
      e.cx += e.vx * dt; e.cy += e.vy * dt;
      if (e.t <= 0) { e.state = 'lock'; e.t = 0.45; L.emit('sfx', { name: 'tick' }); }
    } else if (e.state === 'lock') {
      if (e.t <= 0) { e.state = 'click'; e.t = 0.12; L.emit('sfx', { name: 'mouseclick' }); }
    } else if (e.state === 'click') {
      if (!p.dead && ov(p.x, p.y, p.w, p.h, e.cx - 7, e.cy - 7, 14, 14)) L.kill('cursor');
      if (e.t <= 0) { e.state = 'chase'; e.t = 1.4; e.vx *= 0.2; e.vy *= 0.2; }
    }
  },
});

// 고드름
defEnt('icicle', {
  dynamic: true,
  init(e) { e.w = 8; e.h = 14; e.x += 4; e.state = 0; e.vy = 0; e.t = 0; e.oy = e.y; },
  update(e, L, dt) {
    const p = L.player;
    if (e.state === 0) {
      if (!p.dead && p.x + p.w > e.x - (e.reach || 12) && p.x < e.x + e.w + (e.reach || 12) && p.y > e.y) { e.state = 1; e.t = 0.32; L.emit('sfx', { name: 'creak' }); }
    } else if (e.state === 1) { e.t -= dt; if (e.t <= 0) e.state = 2; }
    else if (e.state === 2) {
      e.vy = Math.min(e.vy + 1600 * dt, 480);
      e.y += e.vy * dt;
      const tx = Math.floor((e.x + 4) / TS), ty = Math.floor((e.y + e.h) / TS);
      if (isSolidTile(L.tile(tx, ty)) || L.tile(tx, ty) === T.ONEWAY || e.y > L.h * TS) {
        e.state = 3; e.dead = true;
        L.emit('fx', { kind: 'ice', x: e.x + 4, y: ty * TS });
        L.emit('sfx', { name: 'shatter' });
      }
    }
  },
  post(e, L, p) { if (e.state === 2 && ov(p.x, p.y, p.w, p.h, e.x + 1, e.y + 2, 6, e.h - 2)) L.kill('ice'); },
});

// 도망가는 가짜 냄비: 다가가면 다리가 나서 도망간다. 도착하면 진짜 골이 된다
defEnt('runpot', {
  init(e) {
    e.w = 20; e.h = 14; e.x -= 2; e.y += 2; e.state = 0; e.pts = e.path.map(q => [q[0] * TS - 2, q[1] * TS + 2]); e.seg = 0; e.hop = 0; e.legs = 0;
  },
  update(e, L, dt) {
    const p = L.player;
    if (e.state === 0) {
      if (!p.dead && Math.abs(p.x - e.x) < (e.near || 4) * TS && Math.abs(p.y - e.y) < 3 * TS) {
        e.state = 1; e.legs = 0;
        L.emit('sfx', { name: 'boing' });
        if (e.say) L.say(e.say, { prio: 2 });
      }
    } else if (e.state === 1) {
      e.legs = Math.min(1, e.legs + dt * 4);
      const b = e.pts[e.seg];
      if (!b) { e.state = 2; return; }
      const dx = b[0] - e.x, dy = b[1] - e.y, d = Math.hypot(dx, dy);
      const st = (e.speed || 150) * dt;
      if (d <= st) { e.x = b[0]; e.y = b[1]; e.seg++; }
      else { e.x += dx / d * st; e.y += dy / d * st; }
      e.hop += dt * 18;
    } else {
      e.legs = Math.max(0, e.legs - dt * 2);
    }
  },
  post(e, L, p) {
    if (e.state !== 2 || L.won || !ovE(p, e)) return;
    L.won = true; L.emit('goal', { x: e.x + 10, y: e.y });
  },
});

// 크레딧 글자 발판 (한쪽 발판)
defEnt('textplat', {
  init(e) { e.w = (e.tw || 6) * TS; e.h = 10; e.y += 3; e.solid = true; e.oneway = true; },
  post(e, L, p) {
    if (!e.spikes) return;
    const sx = e.x + e.spikes[0] * TS, sw = (e.spikes[1] - e.spikes[0]) * TS;
    if (ov(p.x + 1, p.y + 1, p.w - 2, p.h - 2, sx + 2, e.y - 7, sw - 4, 7)) L.kill('spike');
  },
});

/* ---------- 보스: 젓가락 대마왕 ---------- */
// 간장 방울
defEnt('drop', {
  dynamic: true,
  init(e) { e.w = 6; e.h = 8; e.vy = 0; e.warn = e.warn || 0.65; },
  update(e, L, dt) {
    if (e.warn > 0) { e.warn -= dt; return; }
    e.vy = Math.min(e.vy + 900 * dt, 330);
    e.y += e.vy * dt;
    if (e.y + e.h >= (e.floor || 14 * TS)) { e.dead = true; L.emit('fx', { kind: 'splash', x: e.x + 3, y: e.y + e.h }); L.emit('sfx', { name: 'drip' }); }
  },
  post(e, L, p) { if (e.warn <= 0 && ov(p.x + 1, p.y + 1, p.w - 2, p.h - 2, e.x, e.y, e.w, e.h)) L.kill('soy'); },
});
// 고춧가루 탄
defEnt('bullet', {
  dynamic: true,
  init(e) { e.w = 6; e.h = 6; e.life = 5; },
  update(e, L, dt) {
    e.x += e.vx * dt; e.y += e.vy * dt; e.life -= dt;
    const t = L.tile(Math.floor((e.x + 3) / TS), Math.floor((e.y + 3) / TS));
    if (e.life <= 0 || isSolidTile(t)) e.dead = true;
  },
  post(e, L, p) { if (ov(p.x + 1, p.y + 1, p.w - 2, p.h - 2, e.x + 1, e.y + 1, 4, 4)) L.kill('pepper'); },
});
// 충격파
defEnt('wave', {
  dynamic: true,
  init(e) { e.w = 10; e.h = 12; },
  update(e, L, dt) {
    e.x += e.vx * dt;
    if (e.x < TS || e.x + e.w > L.w * TS - TS) e.dead = true;
  },
  post(e, L, p) { if (ov(p.x + 1, p.y + 1, p.w - 2, p.h - 2, e.x + 1, e.y + 3, e.w - 2, e.h - 3)) L.kill('wave'); },
});

const BOSS = {
  floorY: 14 * TS, hoverY: 116, gap: 30, rodLen: 230,
  track: [0, 1.45, 1.05, 0.85], stuck: [0, 2.1, 1.7, 1.45], speed: [0, 175, 205, 235],
};
defEnt('boss', {
  dynamic: true,
  init(e) {
    e.hp = 9; e.phase = 1; e.state = 'wait'; e.t = 1.0; e.x = VW / 2; e.tipY = -80; e.open = 1; e.vy = 0;
    e.cycle = 0; e.hitFlash = 0; e.shake = 0; e.weak = false; e.w = 0; e.h = 0;
    e.fake = false; e.faked = false; e.pieces = null;
  },
  rods(e) {
    const half = BOSS.gap / 2 * (0.25 + 0.75 * e.open);
    return [[e.x - half - 3, e.tipY - BOSS.rodLen, 6, BOSS.rodLen], [e.x + half - 3, e.tipY - BOSS.rodLen, 6, BOSS.rodLen]];
  },
  weakRect(e) { return [e.x - 11, BOSS.floorY - 73, 22, 22]; },
  update(e, L, dt) {
    const p = L.player, B = BOSS, ph = e.phase;
    e.t -= dt;
    if (e.hitFlash > 0) e.hitFlash -= dt;
    if (e.shake > 0) e.shake -= dt;
    const pcx = p.x + p.w / 2;
    switch (e.state) {
      case 'wait':
        if (e.t <= 0) { e.state = 'enter'; e.t = 1.3; L.emit('sfx', { name: 'boss' }); }
        break;
      case 'enter':
        e.tipY += (B.hoverY - e.tipY) * Math.min(1, dt * 3);
        if (e.t <= 0) { e.state = 'idle'; e.t = 0.6; L.emit('bossIntro', {}); }
        break;
      case 'idle':
        e.tipY += (B.hoverY - e.tipY) * Math.min(1, dt * 6);
        e.open = approach(e.open, 1, dt * 3);
        if (e.t <= 0) {
          e.cycle++;
          if (ph >= 2 && e.cycle % 2 === 0) { e.state = 'volley'; e.t = 1.5; e.shots = 0; }
          else { e.state = 'track'; e.t = B.track[ph]; }
          e.fake = ph >= 2 && e.cycle % 3 === 1; e.faked = false;
          const drops = ph === 1 ? 2 : ph === 2 ? 3 : 4;
          for (let i = 0; i < drops; i++) {
            const dx = ph === 3 && i === 0 ? pcx + (L.rng() - 0.5) * 40 : 2 * TS + L.rng() * (VW - 4 * TS);
            L.spawnEnt({ type: 'drop', x: dx, y: 6, warn: 0.6 + i * 0.35 });
          }
        }
        break;
      case 'volley':
        e.tipY += (B.hoverY - 10 - e.tipY) * Math.min(1, dt * 6);
        if (e.t < 1.2 - e.shots * 0.4 && e.shots < 3) {
          e.shots++;
          const ang = Math.atan2(p.y - e.tipY, pcx - e.x);
          for (let k = -2; k <= 2; k++) {
            const a = ang + k * 0.28 + (e.shots % 2 ? 0.14 : 0);
            L.spawnEnt({ type: 'bullet', x: e.x - 3, y: e.tipY, vx: Math.cos(a) * 92, vy: Math.sin(a) * 92 });
          }
          L.emit('sfx', { name: 'shoot' });
        }
        if (e.t <= 0) { e.state = 'track'; e.t = B.track[ph]; }
        break;
      case 'track': {
        const dx = pcx - e.x;
        e.x += clamp(dx, -B.speed[ph] * dt, B.speed[ph] * dt);
        e.x = clamp(e.x, 2 * TS, VW - 2 * TS);
        e.tipY += (B.hoverY + Math.sin(L.time * 6) * 4 - e.tipY) * Math.min(1, dt * 6);
        if (e.t <= 0) { e.state = 'windup'; e.t = ph === 3 ? 0.26 : 0.32; L.emit('sfx', { name: 'windup' }); }
        break;
      }
      case 'windup':
        e.tipY -= dt * 50;
        if (e.t <= 0) { e.state = 'stab'; e.vy = 0; }
        break;
      case 'stab': {
        e.vy = Math.min(e.vy + 2900 * dt, 1150);
        e.tipY += e.vy * dt;
        if (e.fake && !e.faked && e.tipY > B.floorY - 95) {
          e.faked = true; e.tipY = B.floorY - 95; e.state = 'feint'; e.t = 0.38; e.vy = 0;
          L.say('페이크다 이 두부야!', { prio: 1, short: true });
          break;
        }
        if (e.tipY >= B.floorY + 6) {
          e.tipY = B.floorY + 6; e.open = 0.15;
          L.emit('shake', { amt: 7 }); L.emit('sfx', { name: 'thunk' });
          L.emit('fx', { kind: 'dust', x: e.x, y: B.floorY });
          if (!p.dead && ov(p.x, p.y, p.w, p.h, e.x - B.gap / 2 - 3, B.floorY - 26, B.gap + 6, 26)) L.kill('chopsticks');
          if (ph === 3) {
            L.spawnEnt({ type: 'wave', x: e.x - 22, y: B.floorY - 12, vx: -165 });
            L.spawnEnt({ type: 'wave', x: e.x + 12, y: B.floorY - 12, vx: 165 });
          }
          e.state = 'stuck'; e.t = B.stuck[ph]; e.weak = true;
        }
        break;
      }
      case 'feint':
        if (e.t <= 0) { e.state = 'stab'; e.vy = 300; }
        break;
      case 'stuck':
        e.shake = 0.05;
        if (e.t <= 0) { e.weak = false; e.state = 'pull'; e.t = 0.5; }
        break;
      case 'hurt':
        e.tipY += (B.hoverY - 20 - e.tipY) * Math.min(1, dt * 5);
        e.open = approach(e.open, 1, dt * 4);
        if (e.t <= 0) {
          if (e.hp <= 0) { e.state = 'dying'; e.t = 3.0; L.emit('bossDying', {}); }
          else if (e.hp % 3 === 0) {
            e.phase++; e.state = 'rage'; e.t = 2.0;
            L.emit('bossPhase', { phase: e.phase });
            if (e.phase === 3) L.flipV = true;
          } else { e.state = 'idle'; e.t = 0.7; }
        }
        break;
      case 'pull':
        e.tipY += (B.hoverY - e.tipY) * Math.min(1, dt * 7);
        e.open = approach(e.open, 1, dt * 3);
        if (e.t <= 0) { e.state = 'idle'; e.t = ph === 3 ? 0.35 : 0.55; }
        break;
      case 'rage':
        e.shake = 0.1;
        e.tipY += (B.hoverY - 30 - e.tipY) * Math.min(1, dt * 4);
        if (e.t <= 0) { e.state = 'idle'; e.t = 0.4; }
        break;
      case 'dying':
        e.shake = 0.1;
        if (!e.pieces && e.t < 1.8) {
          e.pieces = [];
          for (const r of ENT.boss.rods(e)) {
            e.pieces.push({ x: r[0], y: r[1] + 40, w: 6, h: r[3] * 0.5, vx: -60 + L.rng() * 120, vy: -150, rot: 0, vr: -3 + L.rng() * 6 });
            e.pieces.push({ x: r[0], y: r[1] + r[3] * 0.5, w: 6, h: r[3] * 0.5, vx: -60 + L.rng() * 120, vy: -100, rot: 0, vr: -3 + L.rng() * 6 });
          }
          L.emit('sfx', { name: 'snap' }); L.emit('shake', { amt: 10 }); L.emit('fx', { kind: 'boom', x: e.x, y: e.tipY - 80 });
        }
        if (e.pieces) for (const q of e.pieces) { q.vy += 900 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt; }
        if (e.t <= 0) {
          e.state = 'gone';
          L.flipV = false;
          for (const o of L.ents) if (o.type === 'drop' || o.type === 'bullet' || o.type === 'wave') o.dead = true;
          L.spawnEnt({ type: 'goal', x: VW / 2 - 8, y: B.floorY - 16 });
          L.emit('bossDead', {});
        }
        break;
    }
  },
  post(e, L, p) {
    if (e.state === 'stab' || e.state === 'feint') {
      for (const r of ENT.boss.rods(e)) if (ov(p.x + 1, p.y + 1, p.w - 2, p.h - 2, r[0], r[1], r[2], r[3])) { L.kill('chopsticks'); return; }
    }
    if (e.weak && e.state === 'stuck') {
      const w = ENT.boss.weakRect(e);
      if ((p.dashT > 0 || p.dashGrace > 0) && ov(p.x, p.y, p.w, p.h, w[0], w[1], w[2], w[3])) {
        e.hp--; e.weak = false; e.state = 'hurt'; e.t = 0.8; e.hitFlash = 0.5;
        p.dashT = 0; p.dashGrace = 0; p.dashes = 1;
        p.vx = (p.x + p.w / 2 < e.x ? -1 : 1) * 210; p.vy = -300 * L.grav; p.fallStart = p.y;
        L.emit('bossHit', { hp: e.hp, x: e.x, y: w[1] + 11 });
        if (e.phase === 3 && L.flipV) { L.flipV = false; L.say('멀미 나시죠? 화면은 돌려 드릴게요. 착하죠?', { prio: 2 }); }
      }
    }
  },
});

if (typeof globalThis !== 'undefined') {
  globalThis.DUBU_WORLD = { TS, VW, VH, DT, PHYS, T, TILE_CHARS, MapBuilder, Level, ENT, BOSS, ov, circleRect, clamp, isSolidTile, isSpike, spikeRect, mulberry32 };
}
