// 칼퇴 — 그림. 저해상도(384x224) 캔버스에 사각형으로 픽셀 그림을 그린다. 그림 파일은 하나도 없다.
(function (KT) {
'use strict';
const { T, COLS, ROWS, W, H } = KT.core;
const A = (KT.art = {});
const OUT = '#16131d';

// ── 공통 ──────────────────────────────────────────────
function rect(ctx, x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); }
A.rect = rect;

// 부품 목록을 외곽선 → 색 순서로 그린다. f=-1이면 좌우 반전 (cx 기준)
function parts(ctx, cx, by, f, list, outline) {
  ctx.fillStyle = outline || OUT;
  for (const q of list) {
    if (q[5] === 0) continue;
    const x = f > 0 ? q[0] : -q[0] - q[2];
    ctx.fillRect(Math.round(cx + x - 1), Math.round(by + q[1] - 1), q[2] + 2, q[3] + 2);
  }
  for (const q of list) {
    if (!q[4]) continue;
    const x = f > 0 ? q[0] : -q[0] - q[2];
    ctx.fillStyle = q[4];
    ctx.fillRect(Math.round(cx + x), Math.round(by + q[1]), q[2], q[3]);
  }
}
// 외곽선 없는 작은 점들
function dots(ctx, cx, by, f, list) {
  for (const q of list) {
    const x = f > 0 ? q[0] : -q[0] - q[2];
    ctx.fillStyle = q[4];
    ctx.fillRect(Math.round(cx + x), Math.round(by + q[1]), q[2], q[3]);
  }
}

// ── 글자: 저해상도 캔버스에 그리면 뭉개지므로, 목록에 모아 두었다가 확대한 뒤 고해상도로 그린다 ──
A.font = "'Galmuri11', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";
A.TS = 0.58; // 예전 크기(저해상도 px) → 게임 좌표 글자 크기
A.staticTexts = []; A.frameTexts = []; A.textTarget = A.frameTexts;
let measureCtx = null;
A.textW = function (text, size, bold) {
  if (typeof document === 'undefined') return 0;
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
  measureCtx.font = `${bold ? 'bold ' : ''}${(size || 11) * A.TS}px ${A.font}`;
  let w = 0;
  for (const l of String(text).split('\n')) w = Math.max(w, measureCtx.measureText(l).width);
  return Math.ceil(w);
};
// align: 0 왼쪽, 0.5 가운데, 1 오른쪽
A.text = function (ctx, text, x, y, color, size, align, bold, shadow) {
  A.textTarget.push({ text: String(text), x, y, color: color || '#fff', size: (size || 11) * A.TS, align: align || 0, bold: !!bold, shadow });
  return A.textW(text, size, bold);
};
// 고해상도 캔버스(게임 좌표로 변환된 상태)에 모아 둔 글자를 그린다
A.flushTexts = function (vx, list, alphaAt) {
  vx.textBaseline = 'top';
  for (const q of list) {
    const lines = q.text.split('\n'), lh = q.size * 1.18;
    vx.font = `${q.bold ? 'bold ' : ''}${q.size}px ${A.font}`;
    vx.textAlign = q.align === 0.5 ? 'center' : q.align === 1 ? 'right' : 'left';
    const a = alphaAt ? alphaAt(q) : 1;
    if (a <= 0.02) continue;
    vx.globalAlpha = a;
    lines.forEach((l, i) => {
      if (q.shadow) { vx.fillStyle = q.shadow; vx.fillText(l, q.x + 0.7, q.y + 0.7 + i * lh); }
      vx.fillStyle = q.color; vx.fillText(l, q.x, q.y + i * lh);
    });
    vx.globalAlpha = 1;
  }
};

// ── 테마 색 ────────────────────────────────────────────
const TH = {
  office: { bg: '#d9dee8', bg2: '#ccd3df', base: '#8891a6', solid: '#5f6880', top: '#959fb6', dark: '#3d4355', fake: '#5f6880',
    part: '#7d93a8', partTop: '#c5d1de', plat: '#c98f57', platFront: '#93643a', leg: '#5a3d24', sky: ['#ffb36b', '#ff7c7c', '#8f5fa8'], city: '#4a3a68' },
  stairs: { bg: '#aab2ab', bg2: '#4f7d68', base: '#e9e5d1', solid: '#767d7a', top: '#a4aba7', dark: '#4a504e',
    part: '#5d6663', partTop: '#8d9592', plat: '#c9b458', platFront: '#8d7c33', leg: '#3e3b30', stripe: true },
  lobby: { bg: '#ebe5d6', bg2: '#ddd4c0', base: '#b59a62', solid: '#a69e8f', top: '#d6cfc0', dark: '#6f685c',
    part: '#8f8778', partTop: '#c2baa9', plat: '#c8a35a', platFront: '#8e7135', leg: '#4b3d22' },
  street: { bg: '#141b36', bg2: '#2a2550', base: '#3a3550', solid: '#6b5a55', top: '#9a8a7f', dark: '#3d322f', brick: true,
    part: '#5a4b46', partTop: '#8a7b70', plat: '#a0703f', platFront: '#6e4a26', leg: '#2b2b30', sky: ['#0f1631', '#1e2148', '#3a2e5c'], city: '#0b0f22', night: true },
  subway: { bg: '#e6eaec', bg2: '#cfd6da', base: '#3cb44a', solid: '#8d959b', top: '#b9c1c6', dark: '#5a6166',
    part: '#7a8288', partTop: '#a9b1b6', plat: '#a7afb4', platFront: '#6b7378', leg: '#3b4045', tiles: true },
  train: { bg: '#d6dcdf', bg2: '#b9c2c7', base: '#5f6870', solid: '#68717a', top: '#9099a2', dark: '#40474e',
    part: '#4c5560', partTop: '#7b8590', plat: '#c0c7cc', platFront: '#80888e', leg: '#3b4045' },
  apt: { bg: '#e3d6bd', bg2: '#bba27e', base: '#8c7656', solid: '#9b8a72', top: '#c4b49b', dark: '#665a48', stripe: true,
    part: '#85755e', partTop: '#b1a28a', plat: '#b0915e', platFront: '#7a5f36', leg: '#4d3b22' },
  living: { bg: '#f0e1c6', bg2: '#e3cfae', base: '#9a6a43', solid: '#8a5b37', top: '#b8835a', dark: '#5a3a22',
    part: '#7a5233', partTop: '#a87a52', plat: '#d9b07a', platFront: '#9a7046', leg: '#5a3a22', wallpaper: true },
  bedroom: { bg: '#2f3557', bg2: '#262b48', base: '#4a5180', solid: '#5a5f86', top: '#7c82ad', dark: '#363a5c',
    part: '#4a4f75', partTop: '#6c719a', plat: '#8f7a5a', platFront: '#5f4f37', leg: '#3a3026', sky: ['#0d1230', '#1b2150', '#2d2a5e'], night: true },
};
A.TH = TH;

const TACK = ['#e2463f', '#3d7be0', '#f2c12e', '#3fae5a', '#e57ab8'];

// ── 배경 (방마다 한 번 그려서 저장) ─────────────────────────
function hash2(a, b) { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

function skyGrad(ctx, x, y, w, h, cols) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, cols[0]); g.addColorStop(0.55, cols[1]); g.addColorStop(1, cols[2]);
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
}

function cityscape(ctx, x, y, w, h, th, seed, night) {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  skyGrad(ctx, x, y, w, h, th.sky || TH.office.sky);
  if (night) for (let i = 0; i < w * h / 120; i++) { const sx = x + hash2(seed, i) * w, sy = y + hash2(i, seed) * h * 0.6; rect(ctx, sx, sy, 1, 1, hash2(i, i) > 0.7 ? '#fff6c8' : '#8f97c9'); }
  else { // 노을 해
    ctx.fillStyle = '#ffe39a'; ctx.beginPath(); ctx.arc(x + w * 0.7, y + h * 0.62, 7, 0, Math.PI * 2); ctx.fill();
    rect(ctx, x + w * 0.2, y + h * 0.3, 14, 2, '#ffc79a'); rect(ctx, x + w * 0.5, y + h * 0.2, 10, 2, '#ffd0a8');
  }
  // 빌딩 두 겹
  for (let layer = 0; layer < 2; layer++) {
    let bx = x - 4;
    const col = layer === 0 ? (night ? '#1b2245' : '#7b5a8a') : (th.city || '#4a3a68');
    while (bx < x + w) {
      const bw = 8 + Math.floor(hash2(bx, seed + layer) * 14), bh = (layer === 0 ? 0.35 : 0.2) * h + hash2(seed + layer, bx) * h * (layer === 0 ? 0.45 : 0.4);
      rect(ctx, bx, y + h - bh, bw, bh, col);
      if (layer === 1) for (let wy = y + h - bh + 3; wy < y + h - 2; wy += 4) for (let wx = bx + 2; wx < bx + bw - 2; wx += 3) {
        if (hash2(wx * 7, wy * 3 + seed) > (night ? 0.55 : 0.75)) rect(ctx, wx, wy, 1, 2, night ? '#f6d36b' : '#ffe08a');
      }
      bx += bw + (layer === 0 ? 1 : 2);
    }
  }
  ctx.restore();
}

function drawWindow(ctx, d, th) {
  const x = d.c * T, y = d.r * T, w = (d.w || 3) * T, h = (d.h || 2) * T;
  rect(ctx, x - 2, y - 2, w + 4, h + 4, '#7a8194');
  cityscape(ctx, x, y, w, h, th, d.c * 13 + d.r, th.night);
  for (let i = 1; i < (d.w || 3); i++) rect(ctx, x + i * T - 1, y, 2, h, '#7a8194');
  rect(ctx, x, y + h - 2, w, 2, 'rgba(255,255,255,0.25)');
  rect(ctx, x + 3, y + 2, 2, h - 6, 'rgba(255,255,255,0.18)');
}

function wallBackground(ctx, R, th, theme) {
  const t = theme;
  if (t === 'street' || t === 'bedroom') {
    cityscape(ctx, 0, 0, W, H, th, R.id.charCodeAt(0) * 7 + R.id.charCodeAt(2), true);
    if (t === 'bedroom') { rect(ctx, 0, 0, W, H, 'rgba(30,34,70,0.0)'); }
    return;
  }
  rect(ctx, 0, 0, W, H, th.bg);
  if (t === 'office' || t === 'lobby') {
    for (let x = 0; x < W; x += 32) rect(ctx, x, 0, 1, H, th.bg2);
    rect(ctx, 0, 14, W, 3, th.bg2);
    for (let x = 24; x < W; x += 72) { rect(ctx, x, 17, 28, 3, '#f7f7f2'); rect(ctx, x, 20, 28, 1, '#b8bfcc'); }
    if (t === 'lobby') { rect(ctx, 0, H - 40, W, 2, th.base); for (let x = 0; x < W; x += 48) rect(ctx, x, 30, 2, H, '#e0d6bf'); }
  } else if (t === 'stairs' || t === 'apt') {
    rect(ctx, 0, H * 0.55, W, H * 0.45, th.bg2);
    rect(ctx, 0, H * 0.55 - 2, W, 2, th.base);
    for (let i = 0; i < 70; i++) rect(ctx, hash2(i, 3) * W, hash2(4, i) * H, 1, 1, 'rgba(0,0,0,0.08)');
  } else if (t === 'subway') {
    for (let y = 0; y < H; y += 8) rect(ctx, 0, y, W, 1, th.bg2);
    for (let x = 0; x < W; x += 8) rect(ctx, x, 0, 1, H, th.bg2);
    rect(ctx, 0, 56, W, 10, th.base); rect(ctx, 0, 66, W, 2, '#2a8a37');
  } else if (t === 'train') {
    rect(ctx, 0, 0, W, 18, '#c2c9ce');
    for (let x = 16; x < W - 16; x += 96) {
      rect(ctx, x, 40, 64, 52, '#8a939a');
      rect(ctx, x + 2, 42, 60, 48, '#11161c');
    }
    rect(ctx, 0, 118, W, 4, '#3cb44a');
  } else if (t === 'living') {
    for (let y = 8; y < H; y += 16) for (let x = (y / 16 % 2) * 8; x < W; x += 16) rect(ctx, x, y, 2, 2, th.bg2);
    rect(ctx, 0, H - 52, W, 4, th.base);
  }
}

// 움직이는 배경 (지하철 창밖, 네온 깜박임 등)
A.drawLive = function (ctx, s, R, t) {
  const theme = R.theme;
  if (theme === 'train') {
    for (let x = 16; x < W - 16; x += 96) {
      ctx.save(); ctx.beginPath(); ctx.rect(x + 2, 42, 60, 48); ctx.clip();
      for (let i = 0; i < 4; i++) { const lx = x + 2 + ((i * 37 - t * 6) % 120 + 120) % 120 - 30; rect(ctx, lx, 50 + i * 9, 24, 1, i % 2 ? '#f6d36b' : '#6f7c8a'); }
      ctx.restore();
    }
  }
};

// ── 소품 ───────────────────────────────────────────────
const DECO = {
  window: (ctx, d, th) => drawWindow(ctx, d, th),
  clock: (ctx, d, th, o) => {
    const x = d.c * T + 8, y = d.r * T + 8;
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(x, y, 8, 0, 7); ctx.fill();
    ctx.fillStyle = '#fbfaf3'; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fill();
    const mins = o && o.clockMin !== undefined ? o.clockMin : 18 * 60;
    const hA = ((mins / 60) % 12) / 12 * Math.PI * 2 - Math.PI / 2, mA = (mins % 60) / 60 * Math.PI * 2 - Math.PI / 2;
    ctx.strokeStyle = OUT; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(hA) * 4, y + Math.sin(hA) * 4); ctx.stroke();
    ctx.strokeStyle = '#e2463f'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(mA) * 6, y + Math.sin(mA) * 6); ctx.stroke();
  },
  board: (ctx, d) => {
    const x = d.c * T, y = d.r * T, w = d.w * T, h = d.h * T;
    rect(ctx, x - 1, y - 1, w + 2, h + 2, '#8e95a3'); rect(ctx, x, y, w, h, '#fbfcfd');
    A.text(ctx, d.text, x + w / 2, y + 3, '#2e5fc9', 11, 0.5);
  },
  monitor: (ctx, d) => {
    const x = d.c * T + 2, y = d.r * T + 4;
    rect(ctx, x, y, 12, 9, OUT); rect(ctx, x + 1, y + 1, 10, 7, '#3e6fcf');
    for (let i = 0; i < 3; i++) rect(ctx, x + 2, y + 2 + i * 2, 8, 1, '#a9c6ff');
    rect(ctx, x + 5, y + 9, 2, 2, OUT); rect(ctx, x + 3, y + 11, 6, 1, OUT);
  },
  plant: (ctx, d) => {
    const x = d.c * T + 4, y = d.r * T + 4;
    rect(ctx, x + 1, y + 7, 7, 5, '#b5652e'); rect(ctx, x, y + 6, 9, 2, '#d07a3a');
    rect(ctx, x + 3, y - 2, 3, 8, '#3f9a4b'); rect(ctx, x, y, 3, 5, '#58b863'); rect(ctx, x + 6, y + 1, 3, 4, '#58b863'); rect(ctx, x + 4, y - 4, 2, 3, '#7dd67f');
  },
  cooler: (ctx, d) => {
    const x = d.c * T + 3, y = d.r * T - 8;
    rect(ctx, x, y, 10, 9, '#9fd6f2'); rect(ctx, x + 1, y + 1, 8, 3, '#d8f1ff'); rect(ctx, x - 1, y + 9, 12, 15, '#e9edf1'); rect(ctx, x + 2, y + 12, 2, 2, '#3d7be0'); rect(ctx, x + 6, y + 12, 2, 2, '#e2463f');
  },
  poster: (ctx, d) => {
    const x = d.c * T, y = d.r * T;
    rect(ctx, x - 1, y - 1, 30, 20, OUT); rect(ctx, x, y, 28, 18, '#fff4d6');
    A.text(ctx, d.text, x + 14, y + 2, '#c0392b', 11, 0.5, true);
  },
  nameplate: (ctx, d) => {
    const x = d.c * T, y = d.r * T, w = A.textW(d.text, 11) + 8;
    rect(ctx, x - 1, y - 1, w + 2, 14, '#5a3d24'); rect(ctx, x, y, w, 12, '#d8b56a'); A.text(ctx, d.text, x + 4, y + 1, '#3b2a14', 11);
  },
  bossdesk: (ctx, d) => {
    const x = d.c * T - 4, y = d.r * T + 10;
    rect(ctx, x, y, 56, 4, '#7a4a28'); rect(ctx, x + 2, y + 4, 52, 18, '#5f3a1f'); rect(ctx, x + 4, y + 6, 14, 6, '#4b2d17');
    rect(ctx, x + 36, y - 6, 12, 6, '#2b2b30'); rect(ctx, x + 37, y - 5, 10, 4, '#62b0ff');
  },
  exitsign: (ctx, d) => {
    const x = d.c * T, y = d.r * T + 2;
    rect(ctx, x - 1, y - 1, 26, 12, OUT); rect(ctx, x, y, 24, 10, '#2fbf5a');
    rect(ctx, x + 3, y + 2, 2, 2, '#fff'); rect(ctx, x + 3, y + 4, 3, 3, '#fff'); rect(ctx, x + 2, y + 7, 2, 2, '#fff'); rect(ctx, x + 6, y + 6, 2, 2, '#fff');
    rect(ctx, x + 12, y + 2, 9, 7, '#e9fff0'); rect(ctx, x + 14, y + 4, 5, 5, '#2fbf5a');
  },
  floornum: (ctx, d, th) => { A.text(ctx, d.text, d.c * T, d.r * T, th.night ? '#5b6387' : '#e9e4cf', 26, 0, true, 'rgba(0,0,0,0.18)'); },
  vending: (ctx, d) => {
    const x = d.c * T, y = d.r * T;
    rect(ctx, x - 1, y - 1, 26, 34, OUT); rect(ctx, x, y, 24, 32, '#d63a3a'); rect(ctx, x + 2, y + 2, 14, 18, '#ffe7d4');
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) rect(ctx, x + 4 + j * 6, y + 4 + i * 6, 3, 4, ['#6b3d1e', '#3d7be0', '#3fae5a'][i]);
    rect(ctx, x + 18, y + 6, 4, 8, '#2b2b30'); rect(ctx, x + 3, y + 24, 12, 4, '#2b2b30');
  },
  rail: (ctx, d) => { rect(ctx, d.c * T, d.r * T + 2, d.w * T, 2, '#d6d2bf'); for (let i = 0; i <= d.w; i += 2) rect(ctx, d.c * T + i * T, d.r * T + 2, 1, 14, '#bdb9a6'); },
  bucket: (ctx, d) => {
    const x = d.c * T + 2, y = d.r * T + 6;
    rect(ctx, x, y, 11, 10, '#f2c12e'); rect(ctx, x + 1, y + 1, 9, 2, '#6fb9e8'); rect(ctx, x + 8, y - 12, 2, 14, '#9a7b4f'); rect(ctx, x + 6, y - 14, 6, 3, '#e8e2d2');
  },
  lobbysign: (ctx, d) => {
    const w = A.textW(d.text, 18, true) + 14, x = d.c * T, y = d.r * T;
    rect(ctx, x - 1, y - 1, w + 2, 16, '#8e7135'); rect(ctx, x, y, w, 14, '#2c2a28'); A.text(ctx, d.text, x + 7, y + 2, '#e5c46b', 18, 0, true);
  },
  statue: (ctx, d) => {
    const x = d.c * T, y = d.r * T;
    rect(ctx, x - 2, y - 2, 36, 4, '#9b9384');
    const g = '#8e9a8f', g2 = '#6f7b70';
    rect(ctx, x + 11, y - 30, 10, 10, g); rect(ctx, x + 12, y - 33, 8, 4, g2);
    rect(ctx, x + 9, y - 20, 14, 18, g); rect(ctx, x + 22, y - 26, 3, 10, g); rect(ctx, x + 24, y - 28, 4, 3, g);
    rect(ctx, x + 9, y - 2, 5, 2, g2); rect(ctx, x + 18, y - 2, 5, 2, g2);
    rect(ctx, x + 13, y - 33, 2, 1, '#f2f2f2'); rect(ctx, x + 18, y - 31, 1, 2, '#f2f2f2');
  },
  streetlamp: (ctx, d, th, o) => {
    const x = d.c * T + 7, y = d.r * T;
    rect(ctx, x, y + 4, 2, H - y, '#2c2f3c'); rect(ctx, x - 4, y, 10, 4, '#3a3e4e');
    const g = ctx.createRadialGradient(x + 1, y + 4, 1, x + 1, y + 4, 40);
    g.addColorStop(0, 'rgba(255,224,140,0.45)'); g.addColorStop(1, 'rgba(255,224,140,0)');
    ctx.fillStyle = g; ctx.fillRect(x - 40, y - 30, 80, 80);
    rect(ctx, x - 3, y + 4, 8, 2, '#ffe9a6');
  },
  neon: (ctx, d, th, o) => {
    const t = o ? o.t : 0, on = Math.floor(t / 7 + d.c) % 37 !== 0;
    const w = A.textW(d.text, 18, true) + 10, x = d.c * T, y = d.r * T;
    rect(ctx, x, y, w, 15, '#1b1430'); rect(ctx, x, y + 14, w, 1, on ? ['#ff5fa2', '#5ff2ff', '#ffe45f'][d.c % 3] : '#4a3d5c');
    A.text(ctx, d.text, x + 5, y + 2, on ? ['#ff5fa2', '#5ff2ff', '#ffe45f'][d.c % 3] : '#4a3d5c', 18, 0, true);
  },
  crane: (ctx, d) => {
    const x = d.c * T, y = d.r * T, c = '#d6a32b';
    rect(ctx, x, y, 4, H, c); for (let i = 0; i < H; i += 8) rect(ctx, x, y + i, 4, 1, '#8a6a1c');
    rect(ctx, x - 10, y, 120, 3, c); rect(ctx, x + 90, y + 3, 1, 30, '#444'); rect(ctx, x + 86, y + 33, 9, 4, '#555');
  },
  cone: (ctx, d) => { const x = d.c * T + 4, y = d.r * T + 4; rect(ctx, x + 3, y, 2, 2, '#ff7a2e'); rect(ctx, x + 2, y + 2, 4, 4, '#ff7a2e'); rect(ctx, x + 2, y + 4, 4, 1, '#fff'); rect(ctx, x + 1, y + 6, 6, 4, '#ff7a2e'); rect(ctx, x, y + 10, 8, 2, '#2b2b30'); },
  tape: (ctx, d) => { const x = d.c * T, y = d.r * T + 6; for (let i = 0; i < d.w * T; i += 8) { rect(ctx, x + i, y, 4, 3, '#f2c12e'); rect(ctx, x + i + 4, y, 4, 3, '#1f1f24'); } },
  tent: (ctx, d) => {
    const x = d.c * T - 2, y = d.r * T - 6;
    for (let i = 0; i < 70; i += 10) { rect(ctx, x + i, y, 10, 10, i % 20 ? '#e0662f' : '#f08a4a'); }
    rect(ctx, x, y + 10, 70, 2, '#a3421c');
    rect(ctx, x + 6, y + 13, 34, 9, '#3a1a10'); A.text(ctx, '포장마차', x + 23, y + 14, '#ffe18a', 11, 0.5, true);
    rect(ctx, x + 50, y + 16, 6, 8, 'rgba(255,190,90,0.9)');
  },
  crosswalk: (ctx, d) => { for (let i = 0; i < d.w; i++) rect(ctx, d.c * T + i * T + 2, d.r * T + 15, 10, 1, 'rgba(255,255,255,0.8)'); },
  trafficlight: (ctx, d, th, o) => {
    const x = d.c * T + 6, y = d.r * T, t = o ? o.t : 0;
    rect(ctx, x + 1, y + 16, 2, 48, '#2c2f3c'); rect(ctx, x - 2, y, 8, 16, '#1d1f28');
    const green = Math.floor(t / 150) % 2 === 0;
    rect(ctx, x, y + 2, 4, 4, green ? '#3a1c1c' : '#ff3b3b'); rect(ctx, x, y + 9, 4, 4, green ? '#4dff7a' : '#1c3a24');
  },
  station: (ctx, d) => {
    const w = A.textW(d.text, 14, true) + 22, x = d.c * T, y = d.r * T;
    rect(ctx, x - 1, y - 1, w + 2, 14, '#25303a'); rect(ctx, x, y, w, 12, '#fdfdfb');
    ctx.fillStyle = '#3cb44a'; ctx.beginPath(); ctx.arc(x + 7, y + 6, 4.5, 0, 7); ctx.fill(); A.text(ctx, '2', x + 7, y + 2, '#fff', 11, 0.5, true);
    A.text(ctx, d.text, x + 15, y + 2, '#25303a', 14, 0, true);
  },
  ad: (ctx, d) => {
    const x = d.c * T, y = d.r * T;
    rect(ctx, x - 1, y - 1, 42, 22, '#59636b'); rect(ctx, x, y, 40, 20, '#fff3c2'); A.text(ctx, d.text, x + 20, y + 3, '#d0392b', 11, 0.5, true);
  },
  train: (ctx, d) => {
    const x = d.c * T, y = d.r * T;
    rect(ctx, x, y, W - x, 6 * T, '#d4dade'); rect(ctx, x, y + 10, W - x, 6, '#3cb44a');
    for (let i = 0; i < 4; i++) rect(ctx, x + 12 + i * 34, y + 22, 18, 18, '#253038');
  },
  seat: (ctx, d) => { const x = d.c * T, y = d.r * T + 2; rect(ctx, x, y, d.w * T, 8, '#3f62a8'); rect(ctx, x, y + 8, d.w * T, 4, '#2c4677'); rect(ctx, x, y - 12, d.w * T, 12, '#5577bf'); },
  handles: (ctx, d) => { rect(ctx, d.c * T, d.r * T, d.w * T, 2, '#b9c0c5'); for (let i = 0; i < d.w; i += 2) { rect(ctx, d.c * T + i * T + 7, d.r * T + 2, 1, 8, '#8b9297'); rect(ctx, d.c * T + i * T + 5, d.r * T + 10, 5, 5, '#f2f2f2'); rect(ctx, d.c * T + i * T + 6, d.r * T + 11, 3, 3, '#d6dade'); } },
  goal: (ctx, d) => {
    const x = d.c * T, y = d.r * T;
    rect(ctx, x, y, 2, 32, '#3b3b44'); rect(ctx, x + 2, y, 30, 14, '#ff4d6d'); A.text(ctx, 'GOAL', x + 17, y + 3, '#fff', 13, 0.5, true);
  },
  aptdoor: (ctx, d) => {
    const x = d.c * T, y = d.r * T;
    rect(ctx, x - 1, y - 1, 26, 50, '#6e5a3e'); rect(ctx, x, y, 24, 48, '#a18666'); rect(ctx, x + 4, y + 4, 16, 18, '#947859');
    A.text(ctx, d.text, x + 12, y + 26, '#3c2d18', 12, 0.5, true); rect(ctx, x + 18, y + 30, 3, 6, '#ddd');
  },
  postit: (ctx, d) => {
    const x = d.c * T, y = d.r * T, w = A.textW(d.text, 11) + 8;
    rect(ctx, x + 1, y + 1, w, 26, 'rgba(0,0,0,0.2)'); rect(ctx, x, y, w, 26, '#ffe873'); rect(ctx, x, y, w, 3, '#f2d24f');
    A.text(ctx, d.text, x + 4, y + 4, '#5a4b12', 11);
  },
  keypadframe: (ctx, d) => {
    const x = d.c * T + 4, y = d.r * T + 4;
    rect(ctx, x - 2, y - 2, 120, 132, '#3b4048'); rect(ctx, x, y, 116, 128, '#262a30');
    A.text(ctx, 'DOOR LOCK', x + 58, y + 3, '#7bd3ff', 11, 0.5, true);
  },
  tv: (ctx, d, th, o) => {
    const x = d.c * T, y = d.r * T, t = o ? o.t : 0;
    rect(ctx, x - 1, y - 1, 50, 30, OUT); rect(ctx, x, y, 48, 28, '#20242c');
    rect(ctx, x + 2, y + 2, 44, 24, ['#3b6bd6', '#d63b6b', '#3bd6a0'][Math.floor(t / 90) % 3]);
    A.text(ctx, ['9시 뉴스', '야근 특집', '불금'][Math.floor(t / 90) % 3], x + 24, y + 10, '#fff', 13, 0.5, true);
    rect(ctx, x + 20, y + 28, 8, 4, '#3a3a40');
  },
  sofa: (ctx, d) => { const x = d.c * T, y = d.r * T; rect(ctx, x, y, 64, 18, '#7b4b8f'); rect(ctx, x, y - 10, 64, 12, '#8f5ca5'); rect(ctx, x - 4, y - 4, 6, 22, '#6a3f7c'); rect(ctx, x + 62, y - 4, 6, 22, '#6a3f7c'); },
  frame: (ctx, d) => { const x = d.c * T, y = d.r * T; rect(ctx, x - 2, y - 2, 44, 32, '#8a5b37'); rect(ctx, x, y, 40, 28, '#fbf6ea'); A.text(ctx, d.text, x + 20, y + 3, '#2b2b30', 11, 0.5, true); },
};

A.drawBgLayer = function (ctx, s, R, o) {
  const th = TH[R.theme] || TH.office;
  wallBackground(ctx, R, th, R.theme);
  for (const d of R.deco || []) if (!d.front && !LIVE_K[d.k] && DECO[d.k]) DECO[d.k](ctx, d, th, o);
  for (const d of R.deco || []) if (d.k === 'statue' || d.k === 'tent' || d.k === 'goal') DECO[d.k](ctx, d, th, o);
};
const LIVE_K = { clock: 1, trafficlight: 1, neon: 1, tv: 1, statue: 1, tent: 1, goal: 1 };
// 시계·신호등·네온처럼 계속 바뀌는 소품
A.drawLiveDeco = function (ctx, s, R, o) {
  const th = TH[R.theme] || TH.office;
  for (const d of R.deco || []) if (d.k === 'clock' || d.k === 'trafficlight' || d.k === 'neon' || d.k === 'tv') DECO[d.k](ctx, d, th, o);
};

// ── 타일 ───────────────────────────────────────────────
const solidish = (ch) => ch === '#' || ch === '%' || ch === 'F' || ch === 'I' || ch === '{' || ch === '}' || ch === 'R' || ch === 'X';

function drawSpike(ctx, ch, x, y, c) {
  for (let k = 0; k < 2; k++) {
    const col = TACK[(c * 2 + k) % TACK.length];
    const o = k === 0 ? 3 : 10;
    if (ch === '^') { rect(ctx, x + o, y + 8, 2, 5, '#dfe3ea'); rect(ctx, x + o + 1, y + 8, 1, 5, '#8f96a3'); rect(ctx, x + o - 2, y + 12, 6, 3, OUT); rect(ctx, x + o - 1, y + 12, 4, 2, col); rect(ctx, x + o - 2, y + 15, 6, 1, OUT); }
    else if (ch === 'v') { rect(ctx, x + o, y + 3, 2, 5, '#dfe3ea'); rect(ctx, x + o + 1, y + 3, 1, 5, '#8f96a3'); rect(ctx, x + o - 2, y, 6, 3, OUT); rect(ctx, x + o - 1, y + 1, 4, 2, col); }
    else if (ch === '<') { rect(ctx, x + 3, y + o, 5, 2, '#dfe3ea'); rect(ctx, x + 3, y + o + 1, 5, 1, '#8f96a3'); rect(ctx, x + 8, y + o - 2, 3, 6, OUT); rect(ctx, x + 8, y + o - 1, 2, 4, col); }
    else { rect(ctx, x + 8, y + o, 5, 2, '#dfe3ea'); rect(ctx, x + 8, y + o + 1, 5, 1, '#8f96a3'); rect(ctx, x + 5, y + o - 2, 3, 6, OUT); rect(ctx, x + 6, y + o - 1, 2, 4, col); }
  }
}

function drawSolid(ctx, s, th, ch, c, r, x, y) {
  const g = s.grid, at = (cc, rr) => (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS) ? '#' : g[rr][cc];
  const up = !solidish(at(c, r - 1)), dn = !solidish(at(c, r + 1)), lf = !solidish(at(c - 1, r)), rt = !solidish(at(c + 1, r));
  if (ch === '%') {
    rect(ctx, x, y, T, T, th.part);
    for (let i = 2; i < T; i += 4) for (let j = (i % 8 ? 1 : 3); j < T; j += 4) rect(ctx, x + j, y + i, 1, 1, th.partTop);
    if (up) { rect(ctx, x, y, T, 3, th.partTop); rect(ctx, x, y + 3, T, 1, th.dark); }
    if (lf) rect(ctx, x, y, 1, T, th.dark);
    if (rt) rect(ctx, x + T - 1, y, 1, T, th.dark);
    return;
  }
  rect(ctx, x, y, T, T, th.solid);
  if (th.brick) {
    for (let i = 0; i < 4; i++) { rect(ctx, x, y + i * 4 + 3, T, 1, th.dark); rect(ctx, x + ((i + r) % 2 ? 4 : 12), y + i * 4, 1, 3, th.dark); }
  } else if (th.tiles) {
    rect(ctx, x + 7, y, 1, T, th.dark); rect(ctx, x, y + 7, T, 1, th.dark);
  } else {
    if (hash2(c, r) > 0.6) rect(ctx, x + 3 + (hash2(r, c) * 8 | 0), y + 6 + (hash2(c * 3, r) * 6 | 0), 2, 1, th.dark);
    if (hash2(r * 7, c) > 0.8) rect(ctx, x + 9, y + 3, 1, 1, th.top);
  }
  if (up) {
    rect(ctx, x, y, T, 3, th.top); rect(ctx, x, y + 3, T, 1, th.dark);
    if (th.stripe) for (let i = 0; i < T; i += 4) rect(ctx, x + i, y, 2, 2, '#f2c230');
  }
  if (dn) rect(ctx, x, y + T - 2, T, 2, th.dark);
  if (lf) rect(ctx, x, y, 1, T, th.dark);
  if (rt) rect(ctx, x + T - 1, y, 1, T, th.dark);
}

function drawPlat(ctx, s, th, R, c, r, x, y) {
  const g = s.grid[r];
  const l = c > 0 && g[c - 1] === '=', rr = c < COLS - 1 && g[c + 1] === '=';
  rect(ctx, x, y, T, 4, th.plat); rect(ctx, x, y + 4, T, 2, th.platFront); rect(ctx, x, y, T, 1, 'rgba(255,255,255,0.35)');
  if (!l) { rect(ctx, x + 1, y + 6, 2, R.theme === 'office' ? 10 : 6, th.leg); rect(ctx, x, y, 1, 6, OUT); }
  if (!rr) { rect(ctx, x + T - 3, y + 6, 2, R.theme === 'office' ? 10 : 6, th.leg); rect(ctx, x + T - 1, y, 1, 6, OUT); }
  rect(ctx, x, y + 6, T, 1, OUT);
}

// 바뀌지 않는 타일을 한 장에 그려 둔다 (X·컨베이어는 매 프레임 따로)
A.drawTileLayer = function (ctx, s, R) {
  const th = TH[R.theme] || TH.office;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const ch = s.grid[r][c], x = c * T, y = r * T;
    if (ch === '#' || ch === '%' || ch === 'F') drawSolid(ctx, s, th, ch === 'F' ? '#' : ch, c, r, x, y);
    else if (ch === '=') drawPlat(ctx, s, th, R, c, r, x, y);
    else if (ch === '^' || ch === 'v' || ch === '<' || ch === '>') drawSpike(ctx, ch, x, y, c + r);
    else if (ch === 'I') {
      rect(ctx, x, y, T, T, '#8ec8e2'); rect(ctx, x, y, T, 3, '#e8f7ff'); rect(ctx, x, y + 3, T, 1, '#5b9fbf');
      rect(ctx, x + ((c * 5) % 10), y + 6, 4, 1, '#d4f0ff'); rect(ctx, x + ((c * 7) % 9) + 3, y + 10, 3, 1, '#d4f0ff');
    } else if (ch === 'R') {
      rect(ctx, x, y, T, T, OUT); rect(ctx, x + 1, y + 1, T - 2, T - 2, '#f6b93b'); rect(ctx, x + 1, y + 1, T - 2, 2, '#ffd97a');
      A.text(ctx, 'ㅋ', x + 8, y + 3, '#7a3d00', 14, 0.5, true);
    } else if (ch === 'x') {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      for (let i = 0; i < T; i += 4) { ctx.fillRect(x + i, y, 2, 1); ctx.fillRect(x + i, y + T - 1, 2, 1); ctx.fillRect(x, y + i, 1, 2); ctx.fillRect(x + T - 1, y + i, 1, 2); }
    }
  }
};

A.drawLiveTiles = function (ctx, s, R, t) {
  const th = TH[R.theme] || TH.office;
  for (let r = 0; r < ROWS; r++) {
    const row = s.grid[r];
    for (let c = 0; c < COLS; c++) {
      const ch = row[c];
      if (ch === 'X') {
        const cb = s.crumb[r * COLS + c];
        const sh = cb && !cb.gone ? ((cb.t >> 1) % 2 ? 1 : -1) : 0;
        const x = c * T + sh, y = r * T;
        rect(ctx, x, y, T, T, th.dark); rect(ctx, x + 1, y + 1, T - 2, T - 2, th.top); rect(ctx, x + 1, y + 1, T - 2, 3, '#f2e6c9');
        rect(ctx, x + 4, y + 5, 1, 5, th.dark); rect(ctx, x + 5, y + 9, 4, 1, th.dark); rect(ctx, x + 9, y + 9, 1, 4, th.dark); rect(ctx, x + 11, y + 4, 2, 1, th.dark);
      } else if (ch === '{' || ch === '}') {
        const x = c * T, y = r * T, d = ch === '}' ? 1 : -1;
        rect(ctx, x, y, T, T, '#3a3f47'); rect(ctx, x, y, T, 4, '#24282e');
        const off = ((t * 1.1 * d) % 8 + 8) % 8;
        for (let i = -8; i < T + 8; i += 8) {
          const xx = x + i + off;
          if (xx < x - 2 || xx > x + T - 2) continue;
          rect(ctx, xx, y + 1, 2, 1, '#f2c230'); rect(ctx, xx + d, y + 2, 2, 1, '#f2c230');
        }
        rect(ctx, x, y + 5, T, 1, '#5a616b');
      }
    }
  }
};

// ── 사람 그리기 ────────────────────────────────────────
const SKIN = '#f7cfa6', SKIN2 = '#e2a882';

// 김대리. cx: 발 가운데, by: 발바닥
A.drawKim = function (ctx, cx, by, f, o) {
  o = o || {};
  const run = o.run || 0, air = !!o.air, vy = o.vy || 0;
  const sw = Math.round(Math.sin(run) * 2.4), lift = Math.max(0, Math.round(Math.cos(run) * 2));
  let la = [-3 + sw, -7, 3, 6], lb = [0 - sw, -7 + (run ? 0 : 0), 3, 6];
  let armF = [3, -14, 2, 5], armB = [-5, -14, 2, 5];
  const bob = o.bob || 0;
  if (air) {
    if (vy < 0) { la = [0, -9, 3, 5]; lb = [-4, -7, 3, 5]; armF = [3, -18, 2, 5]; armB = [-6, -16, 2, 4]; }
    else { la = [1, -7, 3, 6]; lb = [-4, -8, 3, 6]; armF = [4, -19, 2, 5]; armB = [-6, -19, 2, 5]; }
  } else if (run) { armF = [3 - sw, -14, 2, 5]; armB = [-5 + sw, -14, 2, 5]; if (lift) lb[1] -= 1; }
  if (o.slide) { armF = [-6, -20, 2, 6]; armB = [3, -15, 2, 5]; la = [-3, -7, 3, 6]; lb = [0, -8, 3, 5]; }
  const y0 = bob;
  const caseX = armF[0] + 1, caseY = armF[1] + armF[3];
  const list = [
    [lb[0], lb[1], lb[2], lb[3], '#25305a'], [lb[0], -2, 4, 2, '#141218'],
    [armB[0], armB[1] + y0, armB[2], armB[3], '#d7dbe5'],
    [la[0], la[1], la[2], la[3], '#2d3a66'], [la[0] + 1, la[1] + la[3] - 1, 4, 2, '#141218'],
    [-4, -15 + y0, 8, 9, '#f5f5f0'],
    [-5, -24 + y0, 10, 9, SKIN],
    [armF[0], armF[1] + y0, armF[2], armF[3], '#f5f5f0'],
  ];
  if (!o.slide) list.push([caseX, caseY + y0, 6, 4, '#8a5a2c']);
  parts(ctx, cx, by, f, list);
  const tieFlap = air || Math.abs(run) > 0 ? (o.speed > 1.2 ? 2 : 1) : 0;
  const det = [
    [-4, -15 + y0, 2, 9, '#c9cdd8'],
    [0, -15 + y0, 2, 2, '#b42b31'], [0, -13 + y0, 2, 5, '#e23a3f'], [0, -8 + y0, 1, 1, '#e23a3f'],
    [-5, -24 + y0, 10, 3, '#2b2233'], [-5, -21 + y0, 3, 4, '#2b2233'], [3, -24 + y0, 3, 1, '#2b2233'],
    [-1, -20 + y0, 3, 1, OUT], [3, -20 + y0, 2, 1, OUT], [2, -20 + y0, 1, 1, OUT],
    [-1, -19 + y0, 3, 2, o.blink ? SKIN : '#e9f4ff'], [3, -19 + y0, 2, 2, o.blink ? SKIN : '#e9f4ff'],
    [0, -19 + y0, 1, 1, OUT], [4, -19 + y0, 1, 1, OUT],
    [-5, -18 + y0, 1, 2, SKIN2],
    [armF[0], armF[1] + armF[3] - 1 + y0, 2, 1, SKIN], [armB[0], armB[1] + armB[3] - 1 + y0, 2, 1, SKIN],
  ];
  if (tieFlap) det.push([-1 - tieFlap, -12 + y0 - (air ? 1 : 0), 1 + tieFlap, 2, '#e23a3f']);
  if (!o.slide) det.push([caseX + 2, caseY + y0, 2, 1, '#f2c14e'], [caseX, caseY + 2 + y0, 6, 1, '#6a3f1c']);
  if (o.panic) det.push([1, -17 + y0, 3, 2, OUT], [2, -17 + y0, 1, 1, '#e23a3f']);
  else if (o.happy) det.push([1, -17 + y0, 3, 1, OUT], [1, -18 + y0, 1, 1, OUT], [3, -18 + y0, 1, 1, OUT]);
  else det.push([2, -17 + y0, 2, 1, OUT]);
  if (o.drunk) det.push([-2, -17 + y0, 2, 1, '#ff7a8a'], [4, -17 + y0, 1, 1, '#ff7a8a']);
  if (o.sweat) det.push([-7, -22 + y0, 1, 2, '#7fd1ff'], [-7, -20 + y0, 2, 1, '#7fd1ff']);
  dots(ctx, cx, by, f, det);
  if (o.coffee) { rect(ctx, cx - 1 + (f > 0 ? -1 : 1), by - 28 + Math.sin(o.t * 0.2) * 1, 1, 2, '#c99a6b'); rect(ctx, cx + 1, by - 30 + Math.sin(o.t * 0.2 + 1), 1, 2, '#e0bb93'); }
};

// 부장님. mode: look | phone | turn | back | caught | angry
A.drawBujang = function (ctx, cx, by, f, mode, t) {
  const back = mode === 'back';
  const list = [
    [-5, -6, 4, 5, '#4a3a2c'], [1, -6, 4, 5, '#4a3a2c'],
    [-6, -2, 5, 2, '#141218'], [1, -2, 5, 2, '#141218'],
    [-7, -17, 13, 12, '#5b4636'], [5, -14, 2, 6, '#5b4636'],
    [-6, -28, 11, 11, '#f0c49e'],
  ];
  if (mode === 'phone') list.push([3, -18, 2, 7, '#5b4636']);
  else if (back) list.push([-8, -21, 2, 6, '#5b4636'], [5, -21, 2, 6, '#5b4636']);
  else list.push([-8, -16, 2, 8, '#5b4636'], [5, -16, 2, 8, '#5b4636']);
  parts(ctx, cx, by, f, list);
  const det = [];
  if (back) {
    det.push([-6, -24, 11, 4, '#8a8a8a'], [-5, -28, 9, 1, '#fde3c8'], [-8, -16, 2, 2, SKIN], [5, -16, 2, 2, SKIN]);
    det.push([-3, -15, 6, 10, '#4b3a2c']);
  } else {
    det.push([-6, -24, 2, 4, '#8a8a8a'], [-3, -28, 6, 1, '#fde3c8'], [-4, -27, 7, 1, '#6b6b6b']);
    det.push([0, -17, 3, 7, '#f5f5f0'], [1, -16, 1, 6, '#2b3d7a']);
    const red = mode === 'caught' || mode === 'angry';
    if (red) det.push([-2, -26, 7, 8, '#f2907a']);
    if (mode === 'phone') {
      det.push([0, -22, 2, 1, OUT], [3, -22, 2, 1, OUT], [0, -21, 2, 1, '#9fb0bd'], [3, -21, 2, 1, '#9fb0bd']);
      det.push([4, -20, 3, 4, OUT], [5, -19, 1, 2, '#62b0ff']);
      det.push([1, -18, 3, 1, '#5b3b2b']);
    } else {
      det.push([-1, -23, 3, 3, OUT], [2, -22, 1, 1, OUT], [3, -23, 3, 3, OUT]);
      det.push([0, -22, 1, 1, red ? '#ff4040' : '#ffffff'], [4, -22, 1, 1, red ? '#ff4040' : '#ffffff']);
      det.push([-1, -25, 3, 1, OUT], [3, -25, 3, 1, OUT]);
      if (red) det.push([-1, -26, 2, 1, OUT], [4, -26, 2, 1, OUT]);
      det.push([1, -19, 4, 1, '#3b3030'], [2, -18, 2, 1, mode === 'caught' ? '#c0392b' : '#3b3030']);
    }
    det.push([-8, -9, 2, 2, SKIN], [5, -9, 2, 2, SKIN]);
  }
  dots(ctx, cx, by, f, det);
};

// 큰 부장님 (보스)
A.drawBoss = function (ctx, e, t) {
  const cx = e.x + e.w / 2 + (e.shakeX || 0), by = e.y + e.h, f = e.dir;
  const st = e.st;
  if (st === 'down') {
    parts(ctx, cx, by, 1, [[-16, -10, 30, 10, '#5b4636'], [12, -12, 10, 10, '#f0c49e']]);
    dots(ctx, cx, by, 1, [[15, -9, 2, 2, OUT], [18, -9, 2, 2, OUT], [14, -12, 8, 1, '#8a8a8a']]);
    A.text(ctx, 'zZ', cx + 22, by - 26 - Math.sin(t * 0.08) * 2, '#ffffff', 11, 0, true, OUT);
    return;
  }
  const flash = e.inv > 0 && (t >> 2) % 2 === 0;
  const run = st === 'charge' ? Math.sin(t * 0.6) * 3 : 0;
  const list = [
    [-7 + run, -8, 6, 7, '#4a3a2c'], [1 - run, -8, 6, 7, '#4a3a2c'],
    [-8 + run, -2, 7, 2, '#141218'], [1 - run, -2, 7, 2, '#141218'],
    [-10, -24, 19, 17, '#5b4636'], [8, -20, 3, 10, '#5b4636'],
    [-8, -36, 15, 13, flash ? '#ffffff' : (st === 'chargeWarn' || st === 'charge' ? '#f29a80' : '#f0c49e')],
  ];
  if (st === 'throw' || st === 'soju' || st === 'kakao') list.push([7, -34, 3, 10, '#5b4636']);
  else list.push([-12, -22, 3, 12, '#5b4636'], [8, -22, 3, 12, '#5b4636']);
  parts(ctx, cx, by, f, list);
  const det = [
    [-8, -31, 3, 5, '#8a8a8a'], [-4, -36, 8, 1, '#fde3c8'], [-6, -35, 11, 1, '#6b6b6b'],
    [0, -24, 4, 11, '#f5f5f0'], [1, -23, 2, 9, '#c0392b'],
  ];
  if (st === 'stun') {
    det.push([0, -31, 1, 1, OUT], [2, -31, 1, 1, OUT], [1, -30, 1, 1, OUT], [0, -29, 1, 1, OUT], [2, -29, 1, 1, OUT]);
    det.push([4, -31, 1, 1, OUT], [6, -31, 1, 1, OUT], [5, -30, 1, 1, OUT], [4, -29, 1, 1, OUT], [6, -29, 1, 1, OUT]);
    det.push([1, -26, 5, 2, OUT]);
  } else {
    det.push([-1, -32, 4, 4, OUT], [4, -32, 4, 4, OUT], [3, -31, 1, 1, OUT]);
    det.push([0, -31, 2, 2, '#ffffff'], [5, -31, 2, 2, '#ffffff']);
    det.push([-1, -34, 4, 1, OUT], [4, -34, 4, 1, OUT], [2, -27, 6, 2, '#3b3030']);
    if (st === 'charge' || st === 'chargeWarn') det.push([-1, -35, 3, 1, OUT], [6, -35, 2, 1, OUT], [3, -25, 3, 2, '#c0392b']);
  }
  if (st === 'throw') det.push([7, -36, 4, 3, '#fbfbf5']);
  if (st === 'soju') det.push([7, -38, 3, 6, '#3fae5a']);
  if (st === 'kakao') det.push([6, -37, 5, 4, '#ffe14d']);
  dots(ctx, cx, by, f, det);
  if (st === 'stun') for (let i = 0; i < 3; i++) { const a = t * 0.15 + i * 2.1; A.star(ctx, cx + Math.cos(a) * 10, by - 40 + Math.sin(a) * 3, '#ffe14d'); }
  if (st === 'chargeWarn' && t % 6 < 3) { rect(ctx, cx - 6, by - 42, 2, 3, '#ffffff'); rect(ctx, cx + 4, by - 43, 2, 3, '#ffffff'); }
};

A.star = function (ctx, x, y, c) { rect(ctx, x - 1, y, 3, 1, c); rect(ctx, x, y - 1, 1, 3, c); };

// 지나가는 사람들
const NPC = {
  cleaner: { hair: '#5b3b2b', top: '#ff8fb3', bot: '#5a5f86', apron: '#fff1f6', extra: 'mop', scarf: '#ffb84d' },
  guard: { hair: '#2b2233', top: '#2f4f8f', bot: '#22345e', cap: '#22345e', extra: 'badge' },
  grandpa: { hair: '#d9d9d9', top: '#8a6a4a', bot: '#5a5a5a', cap: '#6b4a2b', extra: 'cane' },
  imo: { hair: '#6b2b2b', top: '#e55b5b', bot: '#3b3b55', apron: '#f2f2f2', perm: true },
  commuter: { hair: '#2b2233', top: '#3b4a6b', bot: '#2b3047', extra: 'phone' },
  commuter2: { hair: '#6b4a2b', top: '#7b5a8a', bot: '#3a3048', extra: 'bag', perm: true },
};
A.drawNpc = function (ctx, cx, by, f, kind, t, walk) {
  const k = NPC[kind] || NPC.commuter;
  const sw = walk ? Math.round(Math.sin(t * 0.3) * 2) : 0;
  const list = [
    [-3 + sw, -7, 3, 6, k.bot], [0 - sw, -7, 3, 6, k.bot], [-3 + sw, -2, 4, 2, '#141218'], [0 - sw, -2, 4, 2, '#141218'],
    [-4, -15, 8, 9, k.top], [-5, -24, 10, 9, SKIN], [-6, -14, 2, 6, k.top], [4, -14, 2, 6, k.top],
  ];
  parts(ctx, cx, by, f, list);
  const det = [[-5, -24, 10, 3, k.hair], [-5, -21, 2, 3, k.hair], [1, -20, 1, 2, OUT], [3, -20, 1, 2, OUT], [1, -17, 2, 1, '#a85a4a']];
  if (k.perm) det.push([-6, -25, 12, 2, k.hair], [-6, -23, 2, 5, k.hair], [4, -23, 2, 3, k.hair]);
  if (k.cap) det.push([-5, -25, 10, 2, k.cap], [3, -24, 4, 1, k.cap]);
  if (k.scarf) det.push([-5, -25, 10, 2, k.scarf]);
  if (k.apron) det.push([-3, -13, 6, 7, k.apron]);
  if (k.extra === 'badge') det.push([-3, -13, 2, 2, '#f2c14e']);
  if (k.extra === 'phone') det.push([4, -16, 2, 3, '#62b0ff']);
  if (k.extra === 'bag') det.push([-7, -12, 4, 5, '#c94f4f']);
  dots(ctx, cx, by, f, det);
  if (k.extra === 'mop') { rect(ctx, cx + f * 6, by - 22, 1, 21, '#9a7b4f'); rect(ctx, cx + f * 6 - 2, by - 2, 5, 2, '#e8e2d2'); }
  if (k.extra === 'cane') rect(ctx, cx + f * 6, by - 12, 1, 12, '#6b4a2b');
};

A.drawPigeon = function (ctx, e, t) {
  const x = Math.round(e.x), y = Math.round(e.y), f = e.dir || 1, flap = (t >> 2) % 2;
  const cx = x + 6;
  const dive = e.mode === 'dive' && e.go;
  parts(ctx, cx, y + 9, f, [[-5, -6, 8, 5, '#8d93a0'], [2, -9, 4, 4, '#8d93a0']]);
  dots(ctx, cx, y + 9, f, [
    [2, -6, 2, 2, '#5d8f7a'], [3, -7, 1, 1, '#7c5f99'], [4, -8, 1, 1, '#e0303a'], [6, -7, 2, 1, '#e8b04a'],
    [-5, -3, 3, 1, '#5d616b'], [-1, -1, 1, 1, '#e8803a'], [1, -1, 1, 1, '#e8803a'],
  ]);
  const wy = dive ? -7 : flap ? -10 : -5;
  parts(ctx, cx, y + 9, f, [[-3, wy, 5, 2, '#6f7480']]);
};

// 날아가는 것들
A.drawProj = function (ctx, e, t) {
  const x = e.x, y = e.y;
  switch (e.spr) {
    case 'poop': rect(ctx, x, y + 2, 4, 3, '#f2f2ea'); rect(ctx, x + 1, y, 2, 2, '#f2f2ea'); rect(ctx, x + 1, y + 3, 2, 1, '#8a6a3a'); break;
    case 'paper': {
      ctx.save(); ctx.translate(x + 4, y + 4); ctx.rotate(e.rot); rect(ctx, -5, -4, 10, 8, OUT); rect(ctx, -4, -3, 8, 6, '#fbfbf5'); rect(ctx, -3, -2, 6, 1, '#9aa'); rect(ctx, -3, 0, 4, 1, '#9aa'); ctx.restore();
      break;
    }
    case 'soju': {
      ctx.save(); ctx.translate(x + 3, y + 6); ctx.rotate(e.rot); rect(ctx, -3, -6, 6, 12, OUT); rect(ctx, -2, -3, 4, 8, '#3fae5a'); rect(ctx, -1, -6, 2, 3, '#3fae5a'); rect(ctx, -2, 0, 4, 2, '#e9f7ec'); ctx.restore();
      break;
    }
    case 'wave': rect(ctx, x, y + 4, e.w, 6, 'rgba(255,230,120,0.85)'); rect(ctx, x + 2, y, e.w - 4, 4, 'rgba(255,255,255,0.7)'); break;
    case 'kakao':
      rect(ctx, x - 1, y - 1, 16, 12, OUT); rect(ctx, x, y, 14, 10, '#ffe14d'); rect(ctx, x + 2, y + 10, 3, 2, '#ffe14d');
      A.text(ctx, 'TALK', x + 7, y + 2.5, '#3a2a10', 8, 0.5, true);
      if (e.y < 60) { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x + 2, 204, 10, 3); }
      break;
    default: rect(ctx, x, y, e.w, e.h, '#fff');
  }
};

A.drawMover = function (ctx, e, t) {
  const x = Math.round(e.x), y = Math.round(e.y), f = e.face || 1;
  switch (e.spr) {
    case 'stapler': {
      const open = (t >> 3) % 2;
      parts(ctx, x + 6, y + 10, f, [[-6, -4, 12, 4, '#2b2b30'], [-6, -8 - open * 2, 11, 3, '#d63a3a']]);
      dots(ctx, x + 6, y + 10, f, [[3, -4 - open, 2, 1, '#dfe3ea']]);
      break;
    }
    case 'truck': {
      parts(ctx, x + 20, y + 20, f, [[-20, -16, 26, 14, '#e9e4d6'], [6, -12, 14, 10, '#d63a3a']]);
      dots(ctx, x + 20, y + 20, f, [[10, -11, 7, 5, '#bfe6ff'], [-18, -14, 22, 2, '#c9c2ae'], [18, -5, 2, 2, '#fff5a0']]);
      A.text(ctx, '이사', x + 20 - f * 7, y + 6, '#d63a3a', 12, 0.5, true);
      parts(ctx, x + 20, y + 20, 1, [[-15, -2, 6, 2, '#141218'], [8, -2, 6, 2, '#141218']]);
      break;
    }
    case 'car': case 'car2': case 'car3': {
      const body = e.spr === 'car' ? '#3d7be0' : e.spr === 'car3' ? '#e9edf1' : '#e8a33a';
      parts(ctx, x + 15, y + 10, f, [[-15, -6, 30, 5, body], [-8, -10, 14, 4, body]]);
      dots(ctx, x + 15, y + 10, f, [[-6, -9, 5, 3, '#bfe6ff'], [0, -9, 5, 3, '#bfe6ff'], [13, -5, 2, 2, '#fff5a0'], [-15, -5, 2, 2, '#ff4040']]);
      parts(ctx, x + 15, y + 10, 1, [[-11, -1, 5, 2, '#141218'], [6, -1, 5, 2, '#141218']]);
      break;
    }
    case 'bike': {
      parts(ctx, x + 8, y + 14, f, [[-7, -3, 4, 3, '#141218'], [3, -3, 4, 3, '#141218'], [-5, -7, 10, 4, '#d63a3a'], [-8, -13, 6, 6, '#f2f2f2'], [0, -14, 5, 7, '#2b2b30']]);
      dots(ctx, x + 8, y + 14, f, [[-7, -12, 4, 2, '#d63a3a'], [1, -16, 4, 3, '#ffe14d'], [6, -8, 2, 2, '#fff5a0']]);
      A.text(ctx, '배달', x + 8 - f * 3, y + 1, '#d63a3a', 9, 0.5, true);
      break;
    }
    default: rect(ctx, x, y, e.w, e.h, '#d63a3a');
  }
};

A.drawPlatEnt = function (ctx, e, t) {
  const x = Math.round(e.x), y = Math.round(e.y);
  switch (e.spr) {
    case 'commuter': case 'commuter2': A.drawNpc(ctx, x + e.w / 2, y + e.h, e.face || -1, e.spr, t, true); break;
    case 'sdoor': {
      rect(ctx, x, y, e.w, e.h, '#6b7378'); rect(ctx, x + 2, y + 2, e.w - 4, e.h - 4, 'rgba(180,220,240,0.55)'); rect(ctx, x + 3, y + 4, 2, e.h - 12, 'rgba(255,255,255,0.6)');
      rect(ctx, x, y + e.h - 4, e.w, 4, '#f2c230');
      rect(ctx, x + 4, y - 200, 8, 200, '#4a5258');
      break;
    }
    case 'bus': {
      rect(ctx, x - 1, y - 1, e.w + 2, e.h + 2, OUT); rect(ctx, x, y, e.w, e.h - 6, '#2fa05a'); rect(ctx, x, y + 4, e.w, 3, '#ffe14d');
      for (let i = 0; i < 4; i++) rect(ctx, x + 6 + i * 18, y + 9, 12, 10, '#bfe6ff');
      A.text(ctx, '퇴근버스', x + e.w / 2, y + 22, '#fff', 11, 0.5, true);
      rect(ctx, x + 8, y + e.h - 6, 10, 6, '#141218'); rect(ctx, x + e.w - 18, y + e.h - 6, 10, 6, '#141218');
      break;
    }
    default: rect(ctx, x, y, e.w, e.h, '#7a8288'); rect(ctx, x, y, e.w, 2, '#c3cbd0');
  }
};

A.drawDoor = function (ctx, e, t, R) {
  const x = Math.round(e.x), y = Math.round(e.y);
  const spr = e.spr || 'door';
  if (spr === 'elevator') {
    const op = e.open || 0, gap = Math.round(op * 14);
    rect(ctx, x - 2, y - 4, e.w + 4, e.h + 4, '#7a8194');
    rect(ctx, x, y, e.w, e.h, '#22252c');
    if (op > 0.05) {
      A.drawBujang(ctx, x + 10, y + e.h, 1, 'angry', t); A.drawBujang(ctx, x + 22, y + e.h, -1, 'look', t);
    }
    rect(ctx, x, y, 16 - gap, e.h, '#b9c1cc'); rect(ctx, x + 16 + gap, y, 16 - gap, e.h, '#b9c1cc');
    rect(ctx, x + 15 - gap, y, 1, e.h, '#8e96a3'); rect(ctx, x + 16 + gap, y, 1, e.h, '#8e96a3');
    rect(ctx, x + 12, y - 4, 8, 3, '#2b2b30'); A.text(ctx, '1F', x + 16, y - 4, '#ff6a3a', 7, 0.5, true);
    rect(ctx, x + e.w + 3, y + 12, 3, 6, '#2b2b30'); rect(ctx, x + e.w + 4, y + 13, 1, 1, op > 0 ? '#ffe14d' : '#888');
    return;
  }
  if (spr === 'revolve') {
    rect(ctx, x - 6, y - 2, 28, 34, 'rgba(180,220,240,0.35)'); rect(ctx, x - 6, y - 4, 28, 3, '#8e7135');
    const a = t * 0.05;
    for (let i = 0; i < 2; i++) { const w = Math.round(Math.cos(a + i * Math.PI / 2) * 12); rect(ctx, x + 8 + Math.min(0, w), y, Math.abs(w) + 1, 32, 'rgba(120,160,190,0.7)'); }
    rect(ctx, x + 7, y, 2, 32, '#8e7135');
    rect(ctx, x - 2, y - 12, 20, 9, OUT); A.text(ctx, 'EXIT', x + 8, y - 11, '#2fbf5a', 11, 0.5, true);
    return;
  }
  // 보통 문 / 미믹 / 집 문
  const col = spr === 'homedoor' ? '#8f5a3a' : spr === 'traindoor' ? '#c9d0d5' : spr === 'exitdoor' ? '#3a9a5a' : spr === 'bedroom' ? '#b07a4f' : '#a8743f';
  const dark = spr === 'traindoor' ? '#7d868c' : '#6b4424';
  rect(ctx, x - 2, y - 2, e.w + 4, e.h + 2, OUT);
  rect(ctx, x, y, e.w, e.h, col);
  if (spr === 'traindoor') { rect(ctx, x + 3, y + 4, 10, 10, '#253038'); rect(ctx, x, y + 20, e.w, 2, '#3cb44a'); }
  else { rect(ctx, x + 2, y + 3, e.w - 4, 11, dark); rect(ctx, x + 2, y + 17, e.w - 4, 12, dark); rect(ctx, x + 3, y + 4, e.w - 6, 9, col); rect(ctx, x + 3, y + 18, e.w - 6, 10, col); }
  rect(ctx, x + e.w - 4, y + 17, 2, 2, '#f2c14e');
  if (spr === 'homedoor') {
    const ok = e.kind !== 'locked';
    rect(ctx, x + e.w - 6, y + 10, 4, 8, '#2b2b30'); rect(ctx, x + e.w - 5, y + 11, 2, 2, ok ? '#4dff7a' : '#ff4040');
  }
  if (e.kind === 'mimic') {
    const op = e.open || 0;
    if (op > 0.05) {
      const m = Math.round(op * 8);
      rect(ctx, x + 1, y + 14, e.w - 2, m + 2, '#5a0f1a');
      for (let i = 0; i < e.w - 2; i += 3) { rect(ctx, x + 1 + i, y + 14, 2, 3, '#fff'); rect(ctx, x + 1 + i, y + 14 + m - 1, 2, 3, '#fff'); }
      rect(ctx, x + 4, y + 16 + Math.round(m / 2), 8, 2, '#ff5f7a');
      rect(ctx, x + 3, y + 6, 3, 3, '#fff'); rect(ctx, x + 10, y + 6, 3, 3, '#fff'); rect(ctx, x + 4, y + 7, 1, 1, OUT); rect(ctx, x + 11, y + 7, 1, 1, OUT);
    } else rect(ctx, x + 6, y + e.h - 3, 1, 2, '#9fd6f2');
  }
  const label = e.label !== undefined ? e.label : spr === 'traindoor' ? (e.kind === 'mimic' ? '회송' : '탑승') : spr === 'homedoor' ? '2302' : spr === 'bedroom' ? '안방' : '퇴근';
  if (label) {
    const w = A.textW(label, 11, true) + 6;
    rect(ctx, x + e.w / 2 - w / 2 - 1, y - 11, w + 2, 10, OUT);
    rect(ctx, x + e.w / 2 - w / 2, y - 10, w, 8, spr === 'traindoor' && e.kind === 'mimic' ? '#d63a3a' : '#2fbf5a');
    A.text(ctx, label, x + e.w / 2, y - 9.5, '#fff', 11, 0.5, true);
  }
};

A.drawCoffee = function (ctx, e, t) {
  const x = Math.round(e.x), y = Math.round(e.y) + Math.round(Math.sin(t * 0.08 + e.id) * 1.5);
  if (!e.on) { ctx.globalAlpha = 0.25; }
  rect(ctx, x + 1, y + 2, 10, 12, OUT); rect(ctx, x + 2, y + 3, 8, 10, '#fbfbf5'); rect(ctx, x, y + 1, 12, 3, OUT); rect(ctx, x + 1, y + 2, 10, 1, '#efefe8');
  rect(ctx, x + 2, y + 6, 8, 4, e.decaf ? '#7f9a6b' : '#8a5a2c');
  if (e.decaf) rect(ctx, x + 5, y + 7, 2, 2, '#e9f7ec'); else rect(ctx, x + 4, y + 7, 4, 2, '#f2c14e');
  if (e.on) { const k = (t >> 3) % 3; rect(ctx, x + 3 + k, y - 3, 1, 3, 'rgba(255,255,255,0.7)'); rect(ctx, x + 8 - k, y - 4, 1, 3, 'rgba(255,255,255,0.5)'); }
  ctx.globalAlpha = 1;
};

A.drawSpring = function (ctx, e) {
  const x = Math.round(e.x), y = Math.round(e.y), sq = e.anim > 6 ? 3 : 0;
  rect(ctx, x + 3, y + 3 - (e.anim > 0 && e.anim <= 6 ? 4 : 0), 10, 5 - sq, '#9aa1ab');
  for (let i = 0; i < 3; i++) rect(ctx, x + 3, y + 4 + i * 1 - sq, 10, 1, i % 2 ? '#c3c8d0' : '#6c727c');
  const ty = y - 1 + sq - (e.anim > 0 && e.anim <= 6 ? 4 : 0);
  rect(ctx, x, ty, 16, 4, OUT); rect(ctx, x + 1, ty + 1, 14, 2, '#3b6bd6'); rect(ctx, x + 6, ty - 1, 4, 2, '#dfe3ea');
};

A.drawSign = function (ctx, e) {
  const x = Math.round(e.x), y = Math.round(e.y);
  rect(ctx, x + 7, y + 6, 2, 10, '#6b4424'); rect(ctx, x + 1, y, 14, 9, OUT); rect(ctx, x + 2, y + 1, 12, 7, '#e9c98f');
  rect(ctx, x + 4, y + 3, 8, 1, '#8a6a3a'); rect(ctx, x + 4, y + 5, 6, 1, '#8a6a3a');
  if (e.near) rect(ctx, x + 6, y - 5, 4, 3, '#ffe14d');
};

A.drawFaller = function (ctx, e, t) {
  const x = Math.round(e.x + (e.st === 'arm' ? ((e.wob >> 1) % 2 ? 1 : -1) : 0)), y = Math.round(e.y);
  if (e.spr === 'lamp') { rect(ctx, x, y, e.w, e.h, OUT); rect(ctx, x + 1, y + 1, e.w - 2, e.h - 3, '#fffbe0'); if (e.st === 'wait') { rect(ctx, x + 3, y - 8, 1, 8, '#555'); rect(ctx, x + e.w - 4, y - 8, 1, 8, '#555'); } }
  else if (e.spr === 'brick') { rect(ctx, x, y, e.w, e.h, OUT); rect(ctx, x + 1, y + 1, e.w - 2, e.h - 2, '#c0553a'); rect(ctx, x + 5, y + 1, 1, e.h - 2, '#8a3a26'); if (e.st === 'wait') rect(ctx, x + 5, y - 16, 1, 16, '#444'); }
  else { rect(ctx, x, y, e.w, e.h, OUT); rect(ctx, x + 1, y + 1, e.w - 2, e.h - 2, '#5b5f6a'); }
};

A.drawCrusher = function (ctx, e, t) {
  const x = Math.round(e.x + (e.st === 'warn' ? ((t >> 1) % 2 ? 1 : -1) : 0)), y = Math.round(e.y);
  rect(ctx, x + e.w / 2 - 1, 0, 2, y, '#3b3b44');
  rect(ctx, x, y, e.w, e.h, OUT); rect(ctx, x + 1, y + 1, e.w - 2, e.h - 2, '#6b7280');
  for (let i = 0; i < e.w; i += 8) { rect(ctx, x + 1 + i, y + e.h - 5, 4, 4, '#f2c230'); rect(ctx, x + 5 + i, y + e.h - 5, 4, 4, '#1f1f24'); }
};

A.drawLaser = function (ctx, e, t) {
  const v = e.vert;
  if (e.spr === 'turnstile') {
    rect(ctx, e.x + 2, e.y + e.h, 12, 2, '#3b4048');
    if (e.st === 'on') { rect(ctx, e.x - 4, e.y + e.h - 10, 24, 4, '#d63a3a'); rect(ctx, e.x - 4, e.y + e.h - 10, 24, 1, '#ff8a8a'); }
    else { rect(ctx, e.x + 6, e.y + e.h - 20, 4, 20, '#9aa1ab'); if (e.st === 'warn' && t % 8 < 4) rect(ctx, e.x + 5, e.y + e.h - 24, 6, 4, '#ffe14d'); }
    if (e.st === 'on') { rect(ctx, e.x + 5, e.y, 6, e.h, 'rgba(255,60,60,0.35)'); }
    return;
  }
  if (v) { rect(ctx, e.x + 3, e.y - 3, 10, 4, '#2b2f3a'); rect(ctx, e.x + 3, e.y + e.h - 1, 10, 4, '#2b2f3a'); }
  else { rect(ctx, e.x - 3, e.y + 3, 4, 10, '#2b2f3a'); rect(ctx, e.x + e.w - 1, e.y + 3, 4, 10, '#2b2f3a'); }
  if (e.st === 'on') {
    const flick = (t >> 1) % 2;
    if (v) { rect(ctx, e.x + 5, e.y, 6, e.h, 'rgba(255,60,80,0.35)'); rect(ctx, e.x + 7, e.y, 2, e.h, flick ? '#ff6b7a' : '#ffd0d6'); }
    else { rect(ctx, e.x, e.y + 5, e.w, 6, 'rgba(255,60,80,0.35)'); rect(ctx, e.x, e.y + 7, e.w, 2, flick ? '#ff6b7a' : '#ffd0d6'); }
  } else if (e.st === 'warn' && t % 6 < 3) {
    if (v) for (let yy = 0; yy < e.h; yy += 6) rect(ctx, e.x + 7, e.y + yy, 2, 2, '#ff6b7a');
    else for (let xx = 0; xx < e.w; xx += 6) rect(ctx, e.x + xx, e.y + 7, 2, 2, '#ff6b7a');
  }
};

A.drawFlood = function (ctx, e, t) {
  if (e.level >= H) return;
  const y = e.level;
  rect(ctx, 0, y, W, H - y, 'rgba(110,72,30,0.88)');
  for (let x = 0; x < W; x += 8) rect(ctx, x, y - 1 + Math.round(Math.sin(t * 0.1 + x * 0.3) * 1.5), 8, 3, '#8a5a24');
  for (let i = 0; i < 6; i++) {
    const bx = (i * 67 + t * 0.3) % W, by = y + 6 + ((i * 13) % 20);
    if (by < H) { rect(ctx, bx, by, 5, 2, '#6b3d12'); rect(ctx, bx + 1, by - 2, 3, 2, '#6b3d12'); rect(ctx, bx + 2, by - 3, 1, 1, '#6b3d12'); }
  }
};

A.drawSoju = function (ctx, e) {
  const x = Math.round(e.x), y = Math.round(e.y);
  rect(ctx, x + 1, y + 4, 8, 10, OUT); rect(ctx, x + 2, y + 5, 6, 8, '#3fae5a'); rect(ctx, x + 3, y, 4, 5, OUT); rect(ctx, x + 4, y + 1, 2, 4, '#3fae5a');
  rect(ctx, x + 2, y + 8, 6, 3, '#e9f7ec'); rect(ctx, x + 3, y + 6, 1, 6, 'rgba(255,255,255,0.4)');
};

A.drawKey = function (ctx, e) {
  const x = e.x, y = e.y, on = e.flash > 0;
  rect(ctx, x, y, T, T, OUT); rect(ctx, x + 1, y + 1, T - 2, T - 2, on ? '#7bd3ff' : '#4a515c'); rect(ctx, x + 1, y + 1, T - 2, 2, on ? '#c9efff' : '#6b7480');
  A.text(ctx, e.digit, x + 8, y + 3.5, on ? '#0b2a3a' : '#e9f4ff', 14, 0.5, true);
};

// 이야기 장면용 소품
A.drawChicken = function (ctx, x, y, t) {
  rect(ctx, x - 1, y - 1, 22, 14, OUT); rect(ctx, x, y, 20, 12, '#f2c14e'); rect(ctx, x, y, 20, 3, '#d63a3a');
  A.text(ctx, '치킨', x + 10, y + 3.5, '#7a2a10', 10, 0.5, true);
  if (t !== undefined && t > 0) { const k = (t >> 3) % 3; rect(ctx, x + 5 + k, y - 5, 1, 3, 'rgba(255,255,255,0.6)'); rect(ctx, x + 13 - k, y - 6, 1, 3, 'rgba(255,255,255,0.5)'); }
};
A.drawSleeping = function (ctx, x, y, t) {
  // 침대 위에 누운 김대리 (x, y = 베개 위치)
  rect(ctx, x - 1, y - 1, 12, 10, OUT); rect(ctx, x, y, 10, 8, SKIN); rect(ctx, x, y, 10, 3, '#2b2233'); rect(ctx, x + 6, y + 4, 3, 1, OUT);
  rect(ctx, x + 10, y + 1, 26, 9, '#5b7fd6'); rect(ctx, x + 10, y + 1, 26, 2, '#7d9ae6'); rect(ctx, x + 12, y + 3, 4, 3, '#e23a3f');
  const z = (t >> 5) % 3;
  A.text(ctx, 'z'.repeat(z + 1), x + 4, y - 10 - z * 2, '#cfd6ff', 12, 0, true, OUT);
};

A.drawBed = function (ctx, e) {
  const x = e.x, y = e.y;
  rect(ctx, x - 2, y - 14, 4, 32, '#6b4424'); rect(ctx, x + 46, y - 4, 4, 22, '#6b4424');
  rect(ctx, x, y + 4, 48, 10, '#8a5a2c'); rect(ctx, x, y - 2, 48, 8, '#f2f2ee'); rect(ctx, x + 14, y - 4, 34, 10, '#5b7fd6'); rect(ctx, x + 14, y - 4, 34, 2, '#7d9ae6');
  rect(ctx, x + 2, y - 6, 12, 6, '#ffffff');
};
})(typeof window !== 'undefined' ? window.KT : globalThis.KT);
