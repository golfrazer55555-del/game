'use strict';
/* =========================================================================
 * 두부멘탈 — gfx.js
 * 캔버스 2D 렌더러. 그림 파일 없이 전부 코드로 그린다.
 * 월드 좌표(1칸=16)를 화면 픽셀로 바꿔 반올림하므로 확대해도 이음매가 안 생긴다.
 * ========================================================================= */
const GFX = (() => {
  const { TS, VW, VH, T, ENT, BOSS, isSolidTile } = DUBU_WORLD;
  const F_BODY = '"Jua", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';
  const F_HEAD = '"Black Han Sans", "Jua", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  const F_MONO = '"Nanum Gothic Coding", "D2Coding", monospace';

  let ctx = null, S = 1, OX = 0, OY = 0, camX = 0, camY = 0, now = 0;
  let mobile = false;
  const parts = [];
  let darkCv = null, darkCtx = null;

  const sx = x => Math.round(OX + (x - camX) * S);
  const sy = y => Math.round(OY + (y - camY) * S);
  function R(x, y, w, h, c) {
    const x0 = sx(x), y0 = sy(y), x1 = sx(x + w), y1 = sy(y + h);
    if (x1 <= x0 || y1 <= y0) return;
    ctx.fillStyle = c; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  }
  function circ(x, y, r, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(OX + (x - camX) * S, OY + (y - camY) * S, Math.max(0.5, r * S), 0, Math.PI * 2); ctx.fill(); }
  function poly(pts, c, stroke, lw) {
    ctx.beginPath();
    pts.forEach((p, i) => { const X = OX + (p[0] - camX) * S, Y = OY + (p[1] - camY) * S; i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); });
    ctx.closePath();
    if (c) { ctx.fillStyle = c; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = (lw || 1) * S; ctx.stroke(); }
  }
  function text(str, x, y, size, color, o = {}) {
    ctx.font = `${o.weight || ''} ${Math.max(6, size * S)}px ${o.font || F_BODY}`;
    ctx.textAlign = o.align || 'center';
    ctx.textBaseline = o.base || 'middle';
    const X = OX + (x - camX) * S, Y = OY + (y - camY) * S;
    if (o.stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = (o.sw || 2) * S; ctx.strokeStyle = o.stroke; ctx.strokeText(str, X, Y); }
    ctx.fillStyle = color; ctx.fillText(str, X, Y);
  }
  function wrap(str, maxW, size, font) {
    ctx.font = `${Math.max(6, size * S)}px ${font || F_BODY}`;
    const lim = maxW * S;
    const words = str.split(' ');
    const lines = []; let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (ctx.measureText(t).width <= lim) { cur = t; continue; }
      if (cur) lines.push(cur);
      // 한 단어가 너무 길면 글자 단위로 자른다
      if (ctx.measureText(w).width > lim) {
        let piece = '';
        for (const ch of w) { if (ctx.measureText(piece + ch).width > lim) { lines.push(piece); piece = ch; } else piece += ch; }
        cur = piece;
      } else cur = w;
    }
    if (cur) lines.push(cur);
    return lines;
  }
  function measure(str, size, font) { ctx.font = `${Math.max(6, size * S)}px ${font || F_BODY}`; return ctx.measureText(str).width / S; }

  /* ---------- 테마 ---------- */
  const TH = {
    kitchen: { bg: '#e6eee4', bg2: '#dbe6d8', grout: '#c9d6c5', wall: '#8794a0', hi: '#b3c0c9', lo: '#5d6a75', top: '#d3dde3', alt: '#7f8c98', deco: 'kitchen' },
    night:   { bg: '#1c1a31', bg2: '#211e39', grout: '#2a2645', wall: '#4b4770', hi: '#6e69a3', lo: '#2f2c4a', top: '#8f8ac6', alt: '#45416a', deco: 'night' },
    fridge:  { bg: '#d4e9f4', bg2: '#c7e0ee', grout: '#b4d2e3', wall: '#eef7fb', hi: '#ffffff', lo: '#a7c5d7', top: '#ffffff', alt: '#e4f1f7', deco: 'fridge' },
    loading: { bg: '#0b0b0e', bg2: '#0b0b0e', grout: null, wall: '#e8e8ea', hi: '#ffffff', lo: '#a9a9b0', top: '#ffffff', alt: '#dedee2', deco: 'loading' },
    desktop: { bg: '#2a7f80', bg2: '#2a7f80', grout: null, wall: '#c4c4c4', hi: '#ffffff', lo: '#7a7a7a', top: '#e6e6e6', alt: '#bcbcbc', deco: 'desktop' },
    stove:   { bg: '#2b1712', bg2: '#321b15', grout: '#3b221b', wall: '#3d3d44', hi: '#62626c', lo: '#202024', top: '#7b7b86', alt: '#37373e', deco: 'stove' },
    credits: { bg: '#0e0c16', bg2: '#0e0c16', grout: null, wall: '#3a3550', hi: '#5c5680', lo: '#221f31', top: '#7a73a8', alt: '#35304a', deco: 'stars' },
  };

  /* ---------- 배경 ---------- */
  function hash(n) {
    n = Math.imul(n | 0, 0x9E3779B1); n ^= n >>> 15; n = Math.imul(n, 0x85EBCA77); n ^= n >>> 13; n = Math.imul(n, 0xC2B2AE3D); n ^= n >>> 16;
    return (n >>> 0) / 4294967296;
  }
  function hashStr(str) { let h = 7; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h; }

  function drawBG(L, th) {
    ctx.fillStyle = th.bg;
    ctx.fillRect(OX, OY, Math.ceil(VW * S), Math.ceil(VH * S));
    const d = th.deco;
    if (d === 'kitchen' || d === 'night' || d === 'fridge' || d === 'stove') {
      // 벽 타일 (16x8 벽돌, 줄눈)
      const px = 0.5;
      const ox = camX * px, oy = camY * px;
      const x0 = Math.floor(ox / 16) - 1, x1 = x0 + Math.ceil(VW / 16) + 3;
      const y0 = Math.floor(oy / 8) - 1, y1 = y0 + Math.ceil(VH / 8) + 3;
      const save = [camX, camY]; camX = ox; camY = oy;
      for (let y = y0; y <= y1; y++) {
        R(x0 * 16, y * 8, (x1 - x0) * 16, 1, th.grout);
        const off = (y & 1) * 8;
        for (let x = x0; x <= x1; x++) {
          R(x * 16 + off, y * 8, 1, 8, th.grout);
          if (hash(x * 131 + y * 977) < 0.07) R(x * 16 + off + 1, y * 8 + 1, 15, 7, th.bg2);
        }
      }
      camX = save[0]; camY = save[1];
      drawProps(L, th, 0.6);
    } else if (d === 'loading') {
      drawLoadingBG(L);
    } else if (d === 'desktop') {
      drawDesktopBG(L);
    } else if (d === 'stars') {
      for (let i = 0; i < 90; i++) {
        const x = hash(i * 17) * VW, yy = hash(i * 91 + 3) * VH * 3;
        const y = ((yy - camY * 0.3) % (VH * 3) + VH * 3) % (VH * 3);
        if (y > VH) continue;
        const tw = 0.5 + 0.5 * Math.sin(now * 2 + i);
        ctx.fillStyle = `rgba(255,240,200,${0.25 + tw * 0.6})`;
        ctx.fillRect(Math.round(OX + x * S), Math.round(OY + y * S), Math.max(1, Math.round(S)), Math.max(1, Math.round(S)));
      }
    }
  }

  // 시차 소품: 선반, 국자, 포스터, 창문…
  const POSTERS = ['오늘의 메뉴: 된장찌개', '두부 신선도: 매우 나쁨', '가스 밸브 잠그기!', '손 씻기 30초', '주방 내 뛰지 마시오', '콩 한 쪽도 나눠 먹자', '간 보다가 다 먹지 말 것', '이번 달 사망 0건 (거짓)'];
  function drawProps(L, th, px) {
    const save = [camX, camY];
    camX = save[0] * px; camY = save[1] * px * 0.8;
    const span = 150;
    const i0 = Math.floor(camX / span) - 1, i1 = i0 + Math.ceil(VW / span) + 2;
    const night = th.deco === 'night', fridge = th.deco === 'fridge', stove = th.deco === 'stove';
    const base = hashStr(L.def.id || 'x');
    for (let i = i0; i <= i1; i++) {
      const r = hash(i * 7919 + base);
      const x = i * span + r * 50;
      const kind = Math.floor(hash(i * 104729 + base * 3) * 6);
      const yb = 40 + hash(i * 3 + base) * 30;
      ctx.globalAlpha = night ? 0.55 : 0.9;
      if (fridge) {
        // 냉장고 선반 칸 + 반찬통
        R(x - 10, yb + 40, 120, 3, '#b9d4e3');
        if (kind % 2) { R(x, yb + 18, 34, 22, '#f5d7a1'); R(x, yb + 14, 34, 5, '#e05555'); text('김치', x + 17, yb + 30, 8, '#8a3b2b'); }
        else { for (let k = 0; k < 4; k++) { circ(x + 8 + k * 12, yb + 34, 5, '#fff7e6'); } R(x - 2, yb + 36, 52, 4, '#e8d6b0'); }
      } else if (kind === 0) {
        // 선반 + 양념통
        R(x, yb + 28, 70, 3, night ? '#5a4d6a' : '#9b7a55');
        R(x + 4, yb + 10, 12, 18, night ? '#7a3c48' : '#c9473d'); R(x + 5, yb + 7, 10, 4, '#333');
        R(x + 22, yb + 14, 10, 14, night ? '#6d6a40' : '#d8b44a'); R(x + 23, yb + 11, 8, 3, '#333');
        R(x + 38, yb + 6, 14, 22, night ? '#3f5a45' : '#6aa35c');
        text('고추장', x + 10, yb + 22, 4, '#fff');
      } else if (kind === 1) {
        // 걸려 있는 국자
        R(x + 20, yb - 10, 2, 40, night ? '#6b6b78' : '#9aa3ab');
        circ(x + 21, yb + 34, 7, night ? '#6b6b78' : '#9aa3ab'); circ(x + 21, yb + 32, 5, night ? '#4d4d58' : '#c6ced4');
        R(x + 40, yb - 10, 2, 30, night ? '#6b6b78' : '#9aa3ab');
        R(x + 34, yb + 20, 14, 10, night ? '#6b6b78' : '#9aa3ab');
      } else if (kind === 2) {
        // 포스터
        const msg = POSTERS[Math.floor(hash(i * 31 + base) * POSTERS.length)];
        R(x, yb, 64, 40, night ? '#3d3a56' : '#fffaf0'); R(x, yb, 64, 6, night ? '#7d3b4f' : '#d7332b');
        const lines = wrap(msg, 56, 7);
        lines.slice(0, 3).forEach((ln, k) => text(ln, x + 32, yb + 15 + k * 9, 7, night ? '#c9c5e6' : '#3a2a1e'));
      } else if (kind === 3) {
        // 창문
        R(x, yb - 6, 56, 44, night ? '#5a5680' : '#a7b4ba');
        R(x + 3, yb - 3, 50, 38, night ? '#0d0c1d' : '#bfe3f5');
        if (night) { circ(x + 40, yb + 6, 5, '#f8f1c8'); circ(x + 38, yb + 5, 5, '#0d0c1d'); }
        else { circ(x + 14, yb + 8, 6, '#fff'); circ(x + 22, yb + 9, 7, '#fff'); }
        R(x + 27, yb - 3, 2, 38, night ? '#5a5680' : '#a7b4ba'); R(x + 3, yb + 15, 50, 2, night ? '#5a5680' : '#a7b4ba');
      } else if (kind === 4) {
        // 벽시계
        circ(x + 20, yb + 14, 13, night ? '#5a5680' : '#3a3a3a'); circ(x + 20, yb + 14, 11, night ? '#2b2846' : '#fff');
        const a = now * 0.5 + i, b = now * 6 + i;
        poly([[x + 20, yb + 14], [x + 20 + Math.cos(a) * 6, yb + 14 + Math.sin(a) * 6], [x + 21, yb + 15]], null, night ? '#c9c5e6' : '#222', 1.5);
        poly([[x + 20, yb + 14], [x + 20 + Math.cos(b) * 9, yb + 14 + Math.sin(b) * 9], [x + 21, yb + 15]], null, '#d7332b', 1);
      } else {
        // 프라이팬
        circ(x + 18, yb + 18, 14, night ? '#2a2838' : '#333');
        circ(x + 18, yb + 18, 11, night ? '#36334a' : '#4a4a4a');
        R(x + 30, yb + 16, 26, 4, night ? '#4f3b2e' : '#7a4a2a');
      }
      if (stove) ctx.globalAlpha = 0.35;
      ctx.globalAlpha = 1;
    }
    camX = save[0]; camY = save[1];
  }

  function drawLoadingBG(L) {
    const pct = Math.floor(L.loadPct || 0);
    const save = [camX, camY]; camX = 0; camY = 0;
    text('로딩 중' + '.'.repeat(1 + Math.floor(now * 2) % 3), VW / 2, 40, 22, '#2a2a33', { font: F_HEAD });
    text(pct + '%', VW / 2, 82, 46, pct >= 99 && !L.flags.f5 ? '#5a1f22' : '#1f1f27', { font: F_HEAD });
    const tips = ['팁: 죽으면 다시 시작합니다', '팁: 이 게임엔 쉬움 모드가 없습니다', '팁: 99%는 100%가 아닙니다', '팁: F5는 만능입니다', '팁: 화면을 쓰다듬어도 소용없습니다'];
    text(tips[Math.floor(now / 3) % tips.length], VW / 2, 252, 9, '#55555f');
    camX = save[0]; camY = save[1];
  }

  function drawDesktopBG(L) {
    const save = [camX, camY];
    camX = 0; camY = save[1] * 0.25;
    const icons = [['내 두부', '#f0e6c8'], ['휴지통', '#9aa0a6'], ['찌개 레시피.txt', '#ffffff'], ['멘탈.exe', '#d7332b'], ['진짜 숙제', '#f2c94c']];
    icons.forEach((ic, i) => {
      const x = 24 + (i % 2) * 412, y = 20 + Math.floor(i / 2) * 120 + (i % 2) * 40;
      R(x, y, 20, 18, ic[1]); R(x, y, 20, 3, '#00000033');
      text(ic[0], x + 10, y + 26, 7, '#ffffff', { stroke: '#1a4f50', sw: 2 });
    });
    camX = save[0]; camY = save[1];
  }

  /* ---------- 타일 ---------- */
  function solidLike(L, tx, ty) { const t = L.tile(tx, ty); return isSolidTile(t) || t === T.FAKE; }

  function drawTiles(L, th) {
    const x0 = Math.max(0, Math.floor(camX / TS)), x1 = Math.min(L.w - 1, Math.floor((camX + VW) / TS));
    const y0 = Math.max(0, Math.floor(camY / TS)), y1 = Math.min(L.h - 1, Math.floor((camY + VH) / TS));
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const t = L.tile(tx, ty);
        if (t === T.EMPTY || t === T.HIDDEN) continue;
        const x = tx * TS, y = ty * TS;
        switch (t) {
          case T.SOLID: case T.FAKE: case T.HIDDEN_ON: solidTile(L, th, tx, ty, x, y, t); break;
          case T.ICE: iceTile(L, tx, ty, x, y); break;
          case T.ONEWAY: shelf(L, th, tx, ty, x, y); break;
          case T.SPIKE_U: case T.FAKESPIKE: spikes(x, y, 'u', th); break;
          case T.SPIKE_D: spikes(x, y, 'd', th); break;
          case T.SPIKE_L: spikes(x, y, 'l', th); break;
          case T.SPIKE_R: spikes(x, y, 'r', th); break;
          case T.GRAV_UP: case T.GRAV_DOWN: gravTile(x, y, t === T.GRAV_UP); break;
          case T.SPRING: case T.SPRING_D: sponge(x, y, t === T.SPRING_D, L); break;
          case T.CHILI: chili(x + 8, y + 8 + Math.sin(now * 3 + tx) * 1.5, L.eaten.has(ty * L.w + tx)); break;
        }
      }
    }
  }

  function solidTile(L, th, tx, ty, x, y, t) {
    const up = solidLike(L, tx, ty - 1), dn = solidLike(L, tx, ty + 1), lf = solidLike(L, tx - 1, ty), rt = solidLike(L, tx + 1, ty);
    const d = th.deco;
    if (d === 'loading') {
      R(x, y, TS, TS, '#e8e8ea');
      if (!up) R(x, y, TS, 1, '#ffffff');
      R(x, y + TS - 1, TS, 1, '#cfcfd4');
      return;
    }
    if (d === 'desktop') {
      R(x, y, TS, TS, th.wall);
      if (!up) R(x, y, TS, 2, th.hi);
      if (!lf) R(x, y, 2, TS, th.hi);
      if (!dn) R(x, y + TS - 2, TS, 2, th.lo);
      if (!rt) R(x + TS - 2, y, 2, TS, th.lo);
      if ((tx + ty) % 2 === 0) R(x + 6, y + 6, 4, 4, th.alt);
      return;
    }
    R(x, y, TS, TS, (tx + ty) & 1 ? th.wall : th.alt);
    // 스테인리스 줄무늬
    R(x + 3, y + 5, 10, 1, th.hi + '55');
    if (!up) { R(x, y, TS, 3, th.top); R(x, y + 3, TS, 1, th.hi); }
    if (!dn) R(x, y + TS - 2, TS, 2, th.lo);
    if (!lf) R(x, y, 1, TS, th.hi);
    if (!rt) R(x + TS - 1, y, 1, TS, th.lo);
    if (t === T.HIDDEN_ON) {
      R(x + 1, y + 1, TS - 2, TS - 2, '#f2c94c');
      text('ㅋ', x + 8, y + 8.5, 11, '#7a4a12', { font: F_HEAD });
    }
  }
  function iceTile(L, tx, ty, x, y) {
    const up = L.tile(tx, ty - 1) === T.EMPTY;
    R(x, y, TS, TS, '#bfe9fb');
    R(x, y + 10, TS, 6, '#9fd6ef');
    if (up) R(x, y, TS, 2, '#ffffff');
    R(x + 3, y + 4, 5, 1, '#ffffff'); R(x + 9, y + 7, 3, 1, '#e8f8ff');
  }
  function shelf(L, th, tx, ty, x, y) {
    const d = th.deco;
    if (d === 'desktop') { R(x, y, TS, 4, '#000080'); R(x, y + 4, TS, 1, '#000040'); return; }
    if (d === 'loading') { R(x, y, TS, 2, '#ffffff'); return; }
    R(x, y, TS, 4, d === 'fridge' ? '#ffffff' : d === 'night' ? '#6b5a7e' : '#a77b4f');
    R(x, y + 4, TS, 1, d === 'fridge' ? '#9fc0d3' : d === 'night' ? '#3f3352' : '#6e4c2c');
    if (L.tile(tx - 1, ty) !== T.ONEWAY) R(x + 2, y + 5, 2, 4, '#555');
    if (L.tile(tx + 1, ty) !== T.ONEWAY) R(x + TS - 4, y + 5, 2, 4, '#555');
  }
  function spikes(x, y, dir, th) {
    const c = th.deco === 'loading' ? '#ffffff' : th.deco === 'fridge' ? '#7fc4e6' : '#d9dee2';
    const e = th.deco === 'night' ? '#2a2738' : '#4a5258';
    for (let k = 0; k < 2; k++) {
      let pts;
      const o = k * 8;
      if (dir === 'u') pts = [[x + o, y + 16], [x + o + 4, y + 6], [x + o + 8, y + 16]];
      else if (dir === 'd') pts = [[x + o, y], [x + o + 4, y + 10], [x + o + 8, y]];
      else if (dir === 'l') pts = [[x + 16, y + o], [x + 6, y + o + 4], [x + 16, y + o + 8]];
      else pts = [[x, y + o], [x + 10, y + o + 4], [x, y + o + 8]];
      poly(pts, c, e, 0.8);
    }
  }
  function gravTile(x, y, up) {
    const c = up ? 'rgba(180,110,255,' : 'rgba(255,170,60,';
    R(x + 2, y, 12, TS, c + '0.18)');
    const ph = ((now * 30) % 16) * (up ? -1 : 1);
    const yy = y + ((ph % 16) + 16) % 16;
    const a = up ? [[x + 4, yy + 4], [x + 8, yy], [x + 12, yy + 4]] : [[x + 4, yy], [x + 8, yy + 4], [x + 12, yy]];
    poly(a, null, c + '0.9)', 1.4);
  }
  let springSquash = 0;
  function sponge(x, y, flip, L) {
    const sq = springSquash > 0 ? 3 : 0;
    if (!flip) {
      R(x, y + 5 + sq, TS, 11 - sq, '#f2d24b');
      R(x, y + 1 + sq, TS, 5, '#3f9d4a');
      R(x + 2, y + 9 + sq, 2, 2, '#d9b52f'); R(x + 9, y + 12, 2, 2, '#d9b52f'); R(x + 12, y + 8 + sq, 2, 1, '#d9b52f');
    } else {
      R(x, y, TS, 11 - sq, '#f2d24b');
      R(x, y + 10 - sq, TS, 5, '#3f9d4a');
    }
  }
  function chili(x, y, ghost) {
    if (ghost) { ctx.globalAlpha = 0.25; }
    poly([[x - 2, y - 4], [x + 3, y - 3], [x + 4, y + 1], [x + 1, y + 6], [x - 1, y + 5], [x - 3, y]], '#e2312b', '#7a1612', 0.7);
    R(x - 2, y - 6, 3, 2, '#3f9d4a'); R(x, y - 8, 1, 3, '#3f9d4a');
    R(x - 1, y - 2, 1, 3, '#ff8a80');
    ctx.globalAlpha = 1;
  }

  /* ---------- 두부 ---------- */
  function tofu(x, y, w, h, vis, o = {}) {
    // x,y,w,h: 히트박스. 그림은 12x11
    const cx = x + w / 2, by = vis.flip ? y : y + h;
    const sxs = vis.sx || 1, sys = vis.sy || 1;
    const W2 = 12 * sxs, H2 = 11 * sys;
    const left = cx - W2 / 2;
    const top = vis.flip ? by : by - H2;
    const pale = vis.face === 'danger';
    const body = o.ghost ? 'rgba(255,250,235,0.35)' : pale ? '#dfe9f2' : '#f7f2e2';
    const edge = o.ghost ? 'rgba(160,140,110,0.3)' : pale ? '#8fa3b6' : '#a99878';
    // 그림자
    if (!o.ghost && !vis.flip) R(left + 1, by, W2 - 2, 1, 'rgba(0,0,0,0.15)');
    R(left, top, W2, H2, edge);
    R(left + 1, top + 1, W2 - 2, H2 - 2, body);
    if (!o.ghost) {
      R(left + 1, top + H2 - 3, W2 - 2, 2, pale ? '#c8d6e3' : '#e6dcc2');
      R(left + 2, top + 1, W2 - 5, 1, '#ffffff');
    }
    // 파 (대시 표시)
    const leaf = o.ghost ? 'rgba(90,180,80,0.3)' : vis.dash ? '#4fb548' : '#9b8f74';
    const leaf2 = o.ghost ? 'rgba(90,180,80,0.2)' : vis.dash ? '#7fd36f' : '#b5aa8e';
    const sway = (vis.sway || 0);
    if (!vis.flip) {
      R(cx - 1 + sway * 0.5, top - 3, 2, 3, leaf);
      R(cx - 3 + sway, top - 5, 2, 3, leaf2);
      R(cx + 1 + sway, top - 6, 2, 4, leaf);
    } else {
      R(cx - 1 + sway * 0.5, top + H2, 2, 3, leaf);
      R(cx - 3 + sway, top + H2 + 2, 2, 3, leaf2);
      R(cx + 1 + sway, top + H2 + 2, 2, 4, leaf);
    }
    if (o.ghost) return;
    // 얼굴
    const f = vis.face || 'idle';
    const fx = left + W2 / 2 + (vis.look || 0), fy = top + H2 * (vis.flip ? 0.55 : 0.45);
    const ink = '#2b211a';
    if (f === 'dead') {
      R(fx - 4, fy - 1, 1, 1, ink); R(fx - 3, fy, 1, 1, ink); R(fx - 2, fy - 1, 1, 1, ink); R(fx - 4, fy + 1, 1, 1, ink); R(fx - 2, fy + 1, 1, 1, ink);
      R(fx + 2, fy - 1, 1, 1, ink); R(fx + 3, fy, 1, 1, ink); R(fx + 4, fy - 1, 1, 1, ink); R(fx + 2, fy + 1, 1, 1, ink); R(fx + 4, fy + 1, 1, 1, ink);
      return;
    }
    if (f === 'danger') {
      R(fx - 4, fy - 2, 2, 3, ink); R(fx + 2, fy - 2, 2, 3, ink);
      R(fx - 1, fy + 2, 2, 2, ink);
      R(left + W2 - 2, top + 1, 1, 2, '#6ec6ff'); R(left + W2 - 3, top + 3, 2, 1, '#6ec6ff');
      return;
    }
    if (f === 'dash') {
      R(fx - 4, fy - 1, 2, 1, ink); R(fx - 3, fy, 1, 1, ink);
      R(fx + 2, fy - 1, 2, 1, ink); R(fx + 2, fy, 1, 1, ink);
      R(fx - 1, fy + 2, 3, 1, ink);
    } else if (f === 'happy') {
      R(fx - 4, fy, 1, 1, ink); R(fx - 3, fy - 1, 1, 1, ink); R(fx - 2, fy, 1, 1, ink);
      R(fx + 2, fy, 1, 1, ink); R(fx + 3, fy - 1, 1, 1, ink); R(fx + 4, fy, 1, 1, ink);
      R(fx - 1, fy + 2, 3, 1, '#c0392b'); R(fx, fy + 3, 1, 1, '#c0392b');
    } else {
      const blink = vis.blink ? 1 : 2;
      R(fx - 3, fy - 1 + (2 - blink), 1, blink, ink); R(fx + 2, fy - 1 + (2 - blink), 1, blink, ink);
      if (f === 'slide') { R(fx - 1, fy + 2, 2, 1, ink); }
      else { R(fx - 1, fy + 2, 1, 1, ink); R(fx, fy + 2, 1, 1, ink); R(fx - 2, fy + 1, 1, 1, ink); R(fx + 1, fy + 1, 1, 1, ink); }
    }
    R(fx - 5, fy + 1, 2, 1, '#f3a7a0'); R(fx + 3, fy + 1, 2, 1, '#f3a7a0');
  }

  /* ---------- 엔티티 ---------- */
  const DRAW = {};
  DRAW.crumble = (e) => {
    if (e.state === 2) {
      const k = 2.4 - e.t;
      if (k < 0.6) { ctx.globalAlpha = 1 - k / 0.6; cracker(e.ox, e.oy + k * k * 300, 0); ctx.globalAlpha = 1; }
      else if (e.t < 0.4) { ctx.globalAlpha = 0.3; cracker(e.ox, e.oy, 0); ctx.globalAlpha = 1; }
      return;
    }
    const sh = e.state === 1 ? (Math.random() - 0.5) * 2 : 0;
    cracker(e.x + sh, e.y, e.state === 1);
  };
  function cracker(x, y, cracked) {
    R(x, y, TS, TS, '#c98d3f'); R(x + 1, y + 1, TS - 2, TS - 2, '#e2a955');
    for (const [a, b] of [[4, 4], [11, 4], [7, 8], [4, 12], [11, 12]]) R(x + a, y + b, 1, 1, '#9a6526');
    if (cracked) { R(x + 7, y + 1, 1, 6, '#6b4218'); R(x + 8, y + 6, 1, 5, '#6b4218'); }
  }
  DRAW.checkpoint = (e) => {
    const x = e.x, y = e.y;
    R(x + 1, y + 6, 12, 5, '#f5f5f0'); R(x, y + 5, 14, 2, '#ffffff'); R(x + 3, y + 10, 8, 2, '#d0cfc8');
    if (e.on) { R(x + 2, y + 6, 10, 2, '#4a2612'); R(x + 4, y + 6, 3, 1, '#7a4422'); }
    // 깃발 (젓가락 + 종이)
    R(x + 10, y - 10, 1, 16, '#b07a3c');
    const wave = Math.sin(now * 5) * 1.5;
    poly([[x + 11, y - 10], [x + 19 + wave, y - 8], [x + 11, y - 5]], e.on ? '#4fb548' : '#cfc7b4', '#5a4630', 0.6);
  };
  DRAW.goal = (e, L) => {
    if (e.final) { finalPot(e); return; }
    pot(e.x, e.y, e.locked);
  };
  function pot(x, y, locked, legs, hop) {
    const by = y + 14;
    if (legs) {
      const k = Math.sin(hop || 0) * 3;
      R(x + 5, by - 1, 2, 4 + k * legs, '#7a5a2a'); R(x + 13, by - 1, 2, 4 - k * legs, '#7a5a2a');
      y -= 3 * legs;
    }
    // 양은냄비
    R(x + 1, y + 4, 18, 10, '#d9a520'); R(x + 2, y + 5, 16, 8, '#f2c23c');
    R(x + 3, y + 6, 3, 6, '#ffe07a');
    R(x - 2, y + 6, 3, 2, '#b8860b'); R(x + 19, y + 6, 3, 2, '#b8860b');
    R(x + 1, y + 2, 18, 3, '#e0b030'); R(x + 8, y, 4, 2, '#6b4b10');
    if (locked) {
      R(x + 6, y + 5, 8, 7, '#333'); R(x + 7, y + 2, 6, 4, '#333'); R(x + 8, y + 3, 4, 3, '#f2c23c'); R(x + 9, y + 7, 2, 3, '#f2c23c');
    } else {
      for (let i = 0; i < 3; i++) {
        const t = (now * 0.7 + i / 3) % 1;
        ctx.globalAlpha = 0.6 * (1 - t);
        circ(x + 6 + i * 4 + Math.sin(t * 6 + i) * 2, y - 2 - t * 14, 2 + t * 2, '#ffffff');
      }
      ctx.globalAlpha = 1;
    }
  }
  function finalPot(e) {
    const x = e.x - 8, y = e.y - 10;
    // 가스레인지
    R(x - 6, y + 22, 48, 6, '#2b2b2b'); R(x - 4, y + 21, 44, 2, '#555');
    for (let i = 0; i < 6; i++) {
      const fl = Math.sin(now * 20 + i) * 1.5;
      poly([[x + 4 + i * 6, y + 22], [x + 6 + i * 6, y + 16 + fl], [x + 8 + i * 6, y + 22]], '#4aa3ff');
    }
    // 뚝배기
    R(x + 2, y + 6, 32, 15, '#5a3424'); R(x + 3, y + 7, 30, 13, '#6e4230');
    R(x + 1, y + 4, 34, 4, '#3d2318');
    R(x + 4, y + 4, 28, 3, '#b8762f');
    for (let i = 0; i < 4; i++) { const b = (now * 2 + i * 0.3) % 1; circ(x + 8 + i * 6, y + 5 - b * 2, 1 + b, '#d9a05a'); }
    R(x + 9, y + 4, 4, 2, '#f7f2e2'); R(x + 20, y + 5, 4, 2, '#f7f2e2'); R(x + 15, y + 3, 2, 2, '#4fb548');
    for (let i = 0; i < 4; i++) {
      const t = (now * 0.6 + i / 4) % 1;
      ctx.globalAlpha = 0.5 * (1 - t);
      circ(x + 8 + i * 7 + Math.sin(t * 5 + i) * 3, y - t * 22, 3 + t * 3, '#ffffff');
    }
    ctx.globalAlpha = 1;
    text('된장찌개', x + 18, y - 30 + Math.sin(now * 3) * 2, 9, '#ffe9a8', { font: F_HEAD, stroke: '#4a2612', sw: 3 });
  }
  DRAW.runpot = (e) => {
    pot(e.x, e.y, false, e.legs, e.hop);
    if (e.legs > 0.5) { R(e.x + 6, e.y + 6, 2, 2, '#2b211a'); R(e.x + 12, e.y + 6, 2, 2, '#2b211a'); }
  };
  DRAW.sign = (e, L, p) => {
    const x = e.x, y = e.y;
    R(x + 7, y + 6, 2, 10, '#7a5230');
    R(x + 1, y, 14, 8, '#c9955c'); R(x + 2, y + 1, 12, 6, '#deae74');
    R(x + 7, y + 2, 2, 3, '#5a3a1e'); R(x + 7, y + 6, 2, 1, '#5a3a1e');
    const near = p && Math.abs(p.x + 5 - (x + 8)) < 56 && Math.abs(p.y - y) < 48;
    e.show = (e.show || 0) + ((near ? 1 : 0) - (e.show || 0)) * 0.2;
    if (e.show > 0.05) bubble(x + 8, y - 4, (mobile && e.mtext) || e.text, e.show);
  };
  function bubble(x, y, str, a) {
    const lines = wrap(str, 150, 8);
    let w = 0; for (const l of lines) w = Math.max(w, measure(l, 8));
    w += 12; const h = lines.length * 11 + 8;
    let bx = x - w / 2;
    bx = Math.max(camX + 4, Math.min(camX + VW - w - 4, bx));
    const by = y - h - 4;
    ctx.globalAlpha = a;
    R(bx - 1, by - 1, w + 2, h + 2, '#2b211a');
    R(bx, by, w, h, '#fffdf4');
    poly([[x - 4, by + h], [x + 4, by + h], [x, by + h + 5]], '#fffdf4', '#2b211a', 1);
    R(x - 3, by + h - 1, 7, 2, '#fffdf4');
    lines.forEach((l, i) => text(l, bx + w / 2, by + 9.5 + i * 11, 8, '#2b211a'));
    ctx.globalAlpha = 1;
  }
  DRAW.dropper = (e) => {
    const x = e.x, y = e.y;
    if (e.state < 2) R(x + e.w / 2 - 1, y - 60, 2, 60, '#8a7a5a');
    const sh = e.state === 1 ? (Math.random() - 0.5) * 2 : 0;
    R(x + sh, y + 2, e.w, e.h - 2, '#6f6f73'); R(x + 1 + sh, y + 3, e.w - 2, 7, '#8b8b90');
    R(x + 1 + sh, y + 11, e.w - 2, e.h - 12, '#77777c'); R(x + sh, y + 10, e.w, 1, '#4d4d52');
    R(x + e.w / 2 - 2 + sh, y, 4, 3, '#4d4d52');
    R(x + e.w - 3 + sh, y + 4, 8, 3, '#7a5230');
    text('맷돌', x + e.w / 2 + sh, y + 16, 6, '#3d3d42');
  };
  DRAW.popspike = (e, L, p, th) => {
    if (e.ext <= 0.01) { R(e.x + 2, e.y + 14, e.w - 4, 1, 'rgba(0,0,0,0.25)'); return; }
    const save = ctx.save(); void save;
    ctx.save();
    const clipY = sy(e.y + TS);
    ctx.beginPath(); ctx.rect(sx(e.x), sy(e.y - 2), sx(e.x + e.w) - sx(e.x), clipY - sy(e.y - 2)); ctx.clip();
    for (let i = 0; i < e.n; i++) spikes(e.x + i * TS, e.y + (1 - e.ext) * 10, 'u', th);
    ctx.restore();
  };
  DRAW.saw = (e) => {
    const r = e.r;
    circ(e.cx, e.cy, r, '#5b6066');
    const n = 10;
    const pts = [];
    for (let i = 0; i < n * 2; i++) {
      const a = e.spin + i * Math.PI / n;
      const rr = i % 2 ? r + 2.5 : r - 0.5;
      pts.push([e.cx + Math.cos(a) * rr, e.cy + Math.sin(a) * rr]);
    }
    poly(pts, '#c7cdd3', '#4a4f55', 0.7);
    circ(e.cx, e.cy, r * 0.65, '#9ea6ad');
    for (let i = 0; i < 5; i++) { const a = -e.spin * 0.5 + i * 1.256; circ(e.cx + Math.cos(a) * r * 0.38, e.cy + Math.sin(a) * r * 0.38, 1.2, '#4a4f55'); }
    circ(e.cx, e.cy, 2, '#33363a');
  };
  DRAW.mover = (e) => {
    R(e.x, e.y, e.w, e.h, '#a8733f'); R(e.x, e.y, e.w, 2, '#d09a5e'); R(e.x, e.y + e.h - 2, e.w, 2, '#7a5028');
    R(e.x + e.w - 9, e.y + 3, 5, 2, '#5a3a1e');
    for (let i = 6; i < e.w - 12; i += 7) R(e.x + i, e.y + 3, 3, 1, '#c08850');
  };
  DRAW.burner = (e) => {
    const x = e.x, y = e.y;
    const by = e.down ? y + TS : y;
    R(x + 1, by - 2, 14, 3, '#222'); R(x + 3, by - 3, 10, 1, '#555');
    if (e.state === 'warn') {
      for (let i = 0; i < 3; i++) if (Math.random() < 0.7) R(x + 4 + i * 3, by - 5, 2, 3, '#5fb3ff');
    } else if (e.state === 'on') {
      const H = e.len * TS;
      for (let i = 0; i < 4; i++) {
        const w = 10 - i * 2, f = Math.sin(now * 30 + i) * 2;
        const hh = H * (1 - i * 0.18) + f;
        const col = ['#ff6a2b', '#ff9b3a', '#ffd25a', '#fff3c0'][i];
        R(x + 8 - w / 2, by - hh, w, hh, col);
      }
      R(x + 3, by - 6, 10, 4, '#5fb3ff');
    }
  };
  DRAW.spinner = (e) => {
    const balls = ENT.spinner.balls(e);
    balls.forEach((b, i) => { ctx.globalAlpha = 0.4 + 0.6 * (i + 1) / balls.length; circ(b[0], b[1], e.br, '#ffffff'); });
    ctx.globalAlpha = 1;
  };
  DRAW.tipplat = (e, L, p, th) => {
    if (e.vis <= 0) {
      ctx.globalAlpha = 0.12; R(e.x, e.y + e.h - 2, e.w, 1, '#ffffff'); ctx.globalAlpha = 1;
      return;
    }
    ctx.globalAlpha = e.vis;
    R(e.x, e.y + e.h - 2, e.w, 2, '#ffffff');
    const tw = e.spikes ? e.spikes[0] * TS - 4 : e.w - 4;
    const size = Math.min(8, tw / Math.max(1, measure(e.text, 8)) * 8);
    text(e.text, e.x + 2 + tw / 2, e.y + 4, size, '#ffffff');
    if (e.spikes) for (let i = e.spikes[0]; i < e.spikes[1]; i++) spikes(e.x + i * TS, e.y - 8, 'u', th);
    ctx.globalAlpha = 1;
  };
  DRAW.bar = (e, L) => {
    const warn = e.warn && Math.floor(now * 8) % 2;
    R(e.x - 2, e.y - 2, e.maxW + 4, e.h + 4, '#3a3a44');
    R(e.x - 1, e.y - 1, e.maxW + 2, e.h + 2, '#0b0b0e');
    R(e.x, e.y, e.w, e.h, warn ? '#ff5b5b' : '#6ee7a8');
    R(e.x, e.y, e.w, 2, warn ? '#ffb0b0' : '#c6ffe0');
    // 줄무늬
    for (let i = -8; i < e.w; i += 8) {
      const o = (now * 20) % 8;
      if (i + o + 3 < e.w && i + o >= 0) R(e.x + i + o, e.y + 3, 3, e.h - 3, warn ? '#e04444' : '#4fcf8e');
    }
  };
  DRAW.f5key = (e) => {
    const d = e.pressed > 0 ? 3 : 0;
    R(e.x, e.y + d, e.w, e.h - d, '#3a3a40');
    R(e.x + 1, e.y + d, e.w - 2, e.h - d - 3, '#f2f2f2'); R(e.x + 1, e.y + d, e.w - 2, 2, '#ffffff');
    text('F5', e.x + e.w / 2, e.y + d + 4.5, 7, '#222', { font: F_HEAD });
    if (!e.pressed) text('↓', e.x + e.w / 2, e.y - 8 + Math.sin(now * 6) * 2, 9, '#6ee7a8', { font: F_HEAD });
  };
  DRAW.popup = (e) => {
    let x = e.x, y = e.y, w = e.w, h = e.h;
    if (e.closing > 0) { const k = e.closing / 0.35; const cw = w * k, ch = h * k; x += (w - cw) / 2; y += (h - ch) / 2; w = cw; h = ch; }
    R(x, y, w, h, '#000000');
    R(x, y, w - 1, h - 1, '#ffffff');
    R(x + 1, y + 1, w - 2, h - 2, '#c4c4c4');
    R(x + 3, y + 3, w - 6, 9, e.bouncy ? '#7a1f86' : '#14287a');
    if (w > 30 && h > 20) {
      text(e.title, x + 5, y + 7.5, 6.5, '#ffffff', { align: 'left' });
      R(x + w - 11, y + 4, 7, 7, '#c4c4c4'); text('×', x + w - 7.5, y + 7.5, 7, '#000');
      const lines = wrap(e.body, w - 22, 6);
      lines.slice(0, 2).forEach((l, i) => text(l, x + 20, y + 19 + i * 7.5, 6, '#000', { align: 'left' }));
      circ(x + 11, y + 21, 5, e.bouncy ? '#7a1f86' : '#d7332b'); text('!', x + 11, y + 21.5, 7, '#fff', { font: F_HEAD });
      const bw = 26, bxx = x + w / 2 - bw / 2;
      R(bxx, y + h - 11, bw, 8, '#000'); R(bxx, y + h - 11, bw - 1, 7, '#fff'); R(bxx + 1, y + h - 10, bw - 2, 6, e.bouncy ? '#e2b8ea' : '#c4c4c4');
      text(e.bouncy ? '점프!' : '확인', x + w / 2, y + h - 7, 5.5, '#000');
    }
  };
  DRAW.popspawner = (e) => {
    if (!e.active || !e.next || e.t > 0.75) return;
    const blink = Math.floor(now * 10) % 2;
    const x = e.next[0] * TS, w = e.next[1] * TS;
    R(x, camY + 3, w, 4, blink ? 'rgba(255,80,80,0.95)' : 'rgba(255,80,80,0.45)');
    text('!', x + w / 2, camY + 14, 10, '#ff5b5b', { font: F_HEAD, stroke: '#000', sw: 2 });
  };
  DRAW.cursor = (e) => {
    if (!e.active) return;
    const x = e.cx, y = e.cy;
    const col = e.state === 'lock' ? (Math.floor(now * 16) % 2 ? '#ff4d4d' : '#ffffff') : e.state === 'click' ? '#ff4d4d' : '#ffffff';
    if (e.state === 'lock' || e.state === 'click') {
      ctx.globalAlpha = 0.35; circ(x, y, 7 + (e.state === 'click' ? 4 : 0), '#ff4d4d'); ctx.globalAlpha = 1;
    }
    poly([[x, y], [x, y + 17], [x + 4, y + 13], [x + 7, y + 19], [x + 9, y + 18], [x + 6, y + 12], [x + 11, y + 12]], col, '#000', 1);
  };
  DRAW.icicle = (e) => {
    const sh = e.state === 1 ? (Math.random() - 0.5) * 1.5 : 0;
    poly([[e.x + sh, e.y], [e.x + 8 + sh, e.y], [e.x + 4 + sh, e.y + e.h]], '#d9f3ff', '#7fbfdf', 0.7);
    R(e.x + 2 + sh, e.y + 1, 1, 6, '#ffffff');
  };
  DRAW.textplat = (e, L, p, th, G) => {
    const role = e.role, who = e.who.replace('{deaths}', String(G.deaths || 0));
    R(e.x, e.y + e.h - 2, e.w, 2, 'rgba(255,233,168,0.6)');
    const full = role + '  ' + who;
    const avail = e.spikes ? e.spikes[0] * TS - 4 : e.w - 2;
    const size = Math.min(8.5, avail / Math.max(1, measure(full, 8.5)) * 8.5);
    const wr = measure(role + '  ', size), ww = measure(who, size, F_HEAD);
    const x0 = e.x + avail / 2 - (wr + ww) / 2 + (e.spikes ? 2 : 1);
    text(role, x0, e.y + 3.5, size * 0.85, '#a59fc9', { align: 'left' });
    text(who, x0 + wr, e.y + 3.5, size, '#fff4d6', { align: 'left', font: F_HEAD });
    if (e.spikes) for (let i = e.spikes[0]; i < e.spikes[1]; i++) spikes(e.x + i * TS, e.y - 8, 'u', th);
  };
  DRAW.drop = (e) => {
    if (e.warn > 0) {
      const k = 1 - e.warn / 0.65;
      circ(e.x + 3, 6 + k * 2, 1 + k * 2.5, '#3b1f12');
      if (Math.floor(now * 10) % 2) text('!', e.x + 3, 18, 8, '#ff5b5b', { font: F_HEAD });
      return;
    }
    poly([[e.x + 3, e.y - 3], [e.x + 6, e.y + 4], [e.x + 3, e.y + 8], [e.x, e.y + 4]], '#3b1f12', '#1a0d07', 0.5);
    R(e.x + 2, e.y + 3, 1, 2, '#7a4a2a');
  };
  DRAW.bullet = (e) => {
    const a = now * 12 + e.x;
    poly([[e.x + 3 + Math.cos(a) * 3, e.y + 3 + Math.sin(a) * 3], [e.x + 3 + Math.cos(a + 2) * 2, e.y + 3 + Math.sin(a + 2) * 2], [e.x + 3 + Math.cos(a + 3.5) * 3, e.y + 3 + Math.sin(a + 3.5) * 3]], '#ff3b2f', '#8a1209', 0.5);
  };
  DRAW.wave = (e) => {
    const dir = Math.sign(e.vx);
    poly([[e.x, e.y + e.h], [e.x + e.w / 2 + dir * 3, e.y], [e.x + e.w, e.y + e.h]], 'rgba(255,220,170,0.9)', '#ff9b3a', 1);
  };
  DRAW.boss = (e, L, p) => {
    if (e.state === 'wait' || e.state === 'gone') return;
    // 조준선
    if (e.state === 'track' || e.state === 'windup') {
      const a = e.state === 'windup' ? 0.85 : 0.35 + 0.15 * Math.sin(now * 12);
      ctx.globalAlpha = a;
      for (let y = e.tipY + 6; y < BOSS.floorY; y += 10) R(e.x - 1, y, 2, 5, '#ff4d4d');
      R(e.x - 18, BOSS.floorY - 2, 36, 2, '#ff4d4d');
      ctx.globalAlpha = 1;
    }
    if (e.state === 'dying' && e.pieces) {
      for (const q of e.pieces) {
        ctx.save();
        const X = OX + (q.x + 3 - camX) * S, Y = OY + (q.y + q.h / 2 - camY) * S;
        ctx.translate(X, Y); ctx.rotate(q.rot);
        ctx.fillStyle = '#c9ced4'; ctx.fillRect(-3 * S, -q.h / 2 * S, 6 * S, q.h * S);
        ctx.fillStyle = '#8f969d'; ctx.fillRect(1 * S, -q.h / 2 * S, 2 * S, q.h * S);
        ctx.restore();
      }
      return;
    }
    const sh = e.shake > 0 ? (Math.random() - 0.5) * 3 : 0;
    const flash = e.hitFlash > 0 && Math.floor(now * 30) % 2;
    const rods = ENT.boss.rods(e);
    for (const r of rods) {
      const x = r[0] + sh, top = r[1], len = r[3];
      // 쇠젓가락: 위는 굵고 끝은 가늘게
      poly([[x - 1, top], [x + 7, top], [x + 5, top + len], [x + 1, top + len]], flash ? '#ffffff' : '#cdd3d9', '#59616a', 0.8);
      R(x + 4, top, 1, len - 4, flash ? '#ffffff' : '#eef2f5');
      for (let k = 0; k < 6; k++) R(x - 1, top + len - 120 - k * 6, 8, 2, '#8b939b');
    }
    // 얼굴판
    const fy = e.tipY - 98, fx = e.x + sh;
    R(fx - 26, fy - 14, 52, 26, '#2b2b30'); R(fx - 25, fy - 13, 50, 24, flash ? '#fff' : '#9ba3ab');
    const angry = e.phase >= 2 || e.state === 'rage';
    R(fx - 16, fy - 6, 8, 2, '#1a1a1d'); R(fx + 8, fy - 6, 8, 2, '#1a1a1d');
    if (angry) { poly([[fx - 18, fy - 11], [fx - 6, fy - 7], [fx - 6, fy - 9]], '#1a1a1d'); poly([[fx + 18, fy - 11], [fx + 6, fy - 7], [fx + 6, fy - 9]], '#1a1a1d'); }
    R(fx - 14, fy - 4, 4, 4, '#ff3b2f'); R(fx + 10, fy - 4, 4, 4, '#ff3b2f');
    R(fx - 8, fy + 4, 16, 2, '#1a1a1d');
    if (e.state === 'stuck') R(fx - 6, fy + 2, 12, 5, '#1a1a1d');
    if (!e.weak) text('대마왕', fx, fy + 15, 6, '#ffd25a', { font: F_HEAD, stroke: '#1a1a1d', sw: 2 });
    // 약점
    if (e.weak) {
      const w = ENT.boss.weakRect(e);
      const k = 0.5 + 0.5 * Math.sin(now * 14);
      ctx.globalAlpha = 0.35 + 0.3 * k;
      circ(w[0] + 11, w[1] + 11, 13 + k * 3, '#ffd25a');
      ctx.globalAlpha = 1;
      circ(w[0] + 11, w[1] + 11, 6, '#fff6c8');
      R(w[0] + 2, w[1] + 10, 18, 2, '#ff8a3a');
      text('약점!', w[0] + 36, w[1] + 11, 7, '#ffd25a', { font: F_HEAD, stroke: '#1a1a1d', sw: 2 });
    }
  };

  /* ---------- 파티클 ---------- */
  function spawn(o) { parts.push(Object.assign({ vx: 0, vy: 0, g: 0, life: 0.6, t: 0, size: 2, col: '#fff', drag: 0, kind: 'sq' }, o)); if (parts.length > 900) parts.splice(0, parts.length - 900); }
  function burst(kind, x, y, n = 1, extra = {}) {
    const rnd = Math.random;
    switch (kind) {
      case 'dust':
        for (let i = 0; i < 6 * n; i++) spawn({ x: x + (rnd() - 0.5) * 8, y, vx: (rnd() - 0.5) * 60, vy: -rnd() * 30, life: 0.35 + rnd() * 0.2, size: 2 + rnd() * 2, col: extra.col || 'rgba(230,225,210,0.9)', kind: 'c' });
        break;
      case 'tofu':
        for (let i = 0; i < 26; i++) { const a = rnd() * Math.PI * 2, s = 60 + rnd() * 190; spawn({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 90, g: 700, life: 0.8 + rnd() * 0.6, size: 1.5 + rnd() * 3, col: rnd() < 0.8 ? '#f7f2e2' : '#e0d4b2', drag: 0.5 }); }
        for (let i = 0; i < 5; i++) spawn({ x, y, vx: (rnd() - 0.5) * 120, vy: -100 - rnd() * 80, g: 700, life: 1.2, size: 2, col: '#4fb548' });
        break;
      case 'spark':
        for (let i = 0; i < 10 * n; i++) { const a = rnd() * Math.PI * 2, s = 40 + rnd() * 90; spawn({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.4 + rnd() * 0.3, size: 1.5, col: extra.col || '#ffe58a' }); }
        break;
      case 'confetti':
        for (let i = 0; i < 70; i++) { const a = -Math.PI / 2 + (rnd() - 0.5) * 2.2, s = 120 + rnd() * 220; spawn({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 300, life: 1.6 + rnd(), size: 2 + rnd() * 2, col: ['#ff5b5b', '#ffd25a', '#6ee7a8', '#6ec6ff', '#c58cff'][i % 5], drag: 1.2 }); }
        break;
      case 'crumble':
        for (let i = 0; i < 8; i++) spawn({ x: x + rnd() * 16, y: y + rnd() * 16, vx: (rnd() - 0.5) * 70, vy: -rnd() * 60, g: 800, life: 0.9, size: 2 + rnd() * 3, col: extra.col || '#8794a0' });
        break;
      case 'ice':
        for (let i = 0; i < 10; i++) spawn({ x, y, vx: (rnd() - 0.5) * 140, vy: -rnd() * 120, g: 800, life: 0.7, size: 1.5 + rnd() * 2, col: '#d9f3ff' });
        break;
      case 'splash':
        for (let i = 0; i < 6; i++) spawn({ x, y, vx: (rnd() - 0.5) * 80, vy: -rnd() * 80, g: 700, life: 0.5, size: 1.5, col: '#3b1f12' });
        break;
      case 'boom':
        for (let i = 0; i < 40; i++) { const a = rnd() * Math.PI * 2, s = 50 + rnd() * 200; spawn({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.6 + rnd() * 0.6, size: 2 + rnd() * 3, col: rnd() < 0.5 ? '#ffd25a' : '#ff6a2b', drag: 1.5, kind: 'c' }); }
        break;
      case 'chili':
        for (let i = 0; i < 12; i++) { const a = rnd() * Math.PI * 2, s = 40 + rnd() * 70; spawn({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.45, size: 2, col: i % 2 ? '#ff3b2f' : '#ffb03a' }); }
        break;
      case 'steam':
        spawn({ x, y, vx: (rnd() - 0.5) * 10, vy: -20 - rnd() * 10, life: 1.2, size: 3 + rnd() * 2, col: 'rgba(255,255,255,0.5)', kind: 'c' });
        break;
      case 'ring':
        spawn({ x, y, life: 0.35, size: 4, col: extra.col || '#ffffff', kind: 'ring' });
        break;
      case 'text':
        spawn({ x, y, vy: -30, life: 1.0, size: extra.size || 9, col: extra.col || '#fff', kind: 'txt', str: extra.str, stroke: extra.stroke || '#2b211a' });
        break;
    }
  }
  function updateParts(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const q = parts[i];
      q.t += dt;
      if (q.t >= q.life) { parts.splice(i, 1); continue; }
      q.vy += q.g * dt;
      if (q.drag) { q.vx *= 1 - q.drag * dt; q.vy *= 1 - q.drag * dt * 0.5; }
      q.x += q.vx * dt; q.y += q.vy * dt;
    }
  }
  function drawParts() {
    for (const q of parts) {
      const k = 1 - q.t / q.life;
      if (q.kind === 'txt') {
        ctx.globalAlpha = Math.min(1, k * 2);
        text(q.str, q.x, q.y, q.size, q.col, { font: F_HEAD, stroke: q.stroke, sw: 2.5 });
      } else if (q.kind === 'ring') {
        ctx.globalAlpha = k;
        ctx.strokeStyle = q.col; ctx.lineWidth = 1.5 * S;
        ctx.beginPath(); ctx.arc(OX + (q.x - camX) * S, OY + (q.y - camY) * S, (q.size + (1 - k) * 14) * S, 0, Math.PI * 2); ctx.stroke();
      } else if (q.kind === 'c') {
        ctx.globalAlpha = Math.min(1, k * 1.5);
        circ(q.x, q.y, q.size * (0.6 + k * 0.4), q.col);
      } else {
        ctx.globalAlpha = Math.min(1, k * 2);
        R(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size, q.col);
      }
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- 두부 얼룩 (죽은 자리) ---------- */
  function drawStains(stains) {
    for (const s of stains) {
      if (s.x < camX - 20 || s.x > camX + VW + 20 || s.y < camY - 20 || s.y > camY + VH + 20) continue;
      ctx.globalAlpha = 0.55;
      R(s.x - s.r, s.y - 1, s.r * 2, 2, '#efe6cc');
      R(s.x - s.r * 0.6, s.y - 2, s.r * 1.2, 1, '#f7f2e2');
      R(s.x + s.r * 0.7, s.y - 3, 2, 2, '#efe6cc');
      R(s.x - s.r * 0.9, s.y - 4, 1, 1, '#efe6cc');
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- 어둠 (냉장고) ---------- */
  function drawDark(L, p, cw, ch) {
    if (L.dark <= 0.01) return;
    if (!darkCv) { darkCv = document.createElement('canvas'); darkCtx = darkCv.getContext('2d'); }
    if (darkCv.width !== cw || darkCv.height !== ch) { darkCv.width = cw; darkCv.height = ch; }
    const d = darkCtx;
    d.globalCompositeOperation = 'source-over';
    d.clearRect(0, 0, cw, ch);
    d.fillStyle = `rgba(4,10,22,${0.97 * L.dark})`;
    d.fillRect(0, 0, cw, ch);
    d.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r) => {
      const X = OX + (x - camX) * S, Y = OY + (y - camY) * S, RR = r * S;
      const g = d.createRadialGradient(X, Y, RR * 0.2, X, Y, RR);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = g; d.beginPath(); d.arc(X, Y, RR, 0, Math.PI * 2); d.fill();
    };
    if (!p.dead) hole(p.x + p.w / 2, p.y + p.h / 2, 58 + Math.sin(now * 3) * 2);
    for (let ty = Math.floor(camY / TS); ty <= Math.floor((camY + VH) / TS); ty++)
      for (let tx = Math.floor(camX / TS); tx <= Math.floor((camX + VW) / TS); tx++)
        if (L.tile(tx, ty) === T.CHILI && !L.eaten.has(ty * L.w + tx)) hole(tx * TS + 8, ty * TS + 8, 20);
    for (const e of L.ents) if (e.type === 'goal' || e.type === 'checkpoint') hole(e.x + 8, e.y + 4, 26);
    ctx.drawImage(darkCv, 0, 0);
  }

  /* ---------- 한 프레임 ---------- */
  function frame(c, G) {
    ctx = c.ctx; S = c.S; OX = c.OX; OY = c.OY; now = G.now; mobile = G.mobile;
    const L = G.L;
    const th = TH[L.theme] || TH.kitchen;
    camX = G.camX; camY = G.camY;
    springSquash = Math.max(0, (G.springT || 0));
    ctx.save();
    ctx.beginPath(); ctx.rect(OX, OY, Math.ceil(VW * S), Math.ceil(VH * S)); ctx.clip();
    // 거울/뒤집기 (화면만)
    if (L.mirror || G.flipV) {
      const cx = OX + VW * S / 2, cy = OY + VH * S / 2;
      ctx.translate(cx, cy);
      ctx.scale(L.mirror ? -1 : 1, G.flipV ? -1 : 1);
      ctx.translate(-cx, -cy);
    }
    drawBG(L, th);
    drawStains(G.stains || []);
    const p = L.player;
    for (const e of L.ents) if (e.type === 'sign') DRAW.sign(e, L, p, th, G);
    drawTiles(L, th);
    for (const e of L.ents) { const d = DRAW[e.type]; if (d && e.type !== 'sign') d(e, L, p, th, G); }
    // 잔상
    for (const a of G.trail || []) { ctx.globalAlpha = a.a; tofu(a.x, a.y, p.w, p.h, a.vis, { ghost: true }); }
    ctx.globalAlpha = 1;
    if (!p.dead && !G.hidePlayer) tofu(G.px != null ? G.px : p.x, G.py != null ? G.py : p.y, p.w, p.h, G.vis);
    drawParts();
    // 사인 말풍선은 맨 위에
    for (const e of L.ents) if (e.type === 'sign' && e.show > 0.05) bubble(e.x + 8, e.y - 4, (mobile && e.mtext) || e.text, e.show);
    ctx.restore();
    ctx.save();
    ctx.beginPath(); ctx.rect(OX, OY, Math.ceil(VW * S), Math.ceil(VH * S)); ctx.clip();
    drawDark(L, p, c.W, c.H);
    // 화면 밖 팝업 경고
    for (const e of L.ents) {
      if (e.type === 'popup' && !e.landed && e.y + e.h < camY && e.y > camY - 600) {
        const X = e.x + e.w / 2;
        const k = Math.floor(now * 8) % 2;
        const save = [camX, camY]; camY = 0; camX = save[0];
        R(e.x, 2, e.w, 3, k ? 'rgba(255,80,80,0.9)' : 'rgba(255,80,80,0.4)');
        text('!', X, 12, 9, '#ff5b5b', { font: F_HEAD, stroke: '#000', sw: 2 });
        camX = save[0]; camY = save[1];
      }
    }
    if (L.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${L.flash})`; ctx.fillRect(OX, OY, VW * S, VH * S); }
    ctx.restore();
  }

  return { frame, burst, updateParts, tofu, TH, F_BODY, F_HEAD, F_MONO, parts, clearParts() { parts.length = 0; } };
})();
