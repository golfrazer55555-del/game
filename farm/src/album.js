// 사진첩: 찍은 기념사진을 이 기기에 모아 둔다 (IndexedDB, 세계와 따로).
// 사진은 테두리 없이(raw) 저장하고, 테두리·날짜 도장은 볼 때마다 다시 입힌다. 그래서 나중에 테두리를 바꿀 수 있다.
export const ALBUM_MAX = 60;
export const FRAMES = [
  { id: 'band', n: '띠' },
  { id: 'none', n: '없음' },
  { id: 'wood', n: '나무' },
  { id: 'cloud', n: '구름' },
  { id: 'flower', n: '꽃' },
  { id: 'film', n: '즉석 사진' },
];
export const FRAME = Object.fromEntries(FRAMES.map((f) => [f.id, f]));

// ───── 저장소 ─────
let dbp = null;
function db() {
  if (!dbp) {
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open('cloudisle-album', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id' });
      r.onsuccess = () => res(r.result);
      r.onerror = () => { dbp = null; rej(r.error); };
    });
  }
  return dbp;
}
function run(mode, fn) {
  return db().then((d) => new Promise((res, rej) => {
    const t = d.transaction('photos', mode);
    const req = fn(t.objectStore('photos'));
    t.oncomplete = () => res(req ? req.result : undefined);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  }));
}
// 새 것부터
export const albumAll = () => run('readonly', (s) => s.getAll()).then((l) => (l || []).sort((a, b) => b.id - a.id));
export const albumPut = (p) => run('readwrite', (s) => s.put(p));
export const albumDel = (id) => run('readwrite', (s) => s.delete(id));
export const albumCount = () => run('readonly', (s) => s.count());

export function loadImage(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}

// ───── 테두리 입히기 ─────
// src: 캔버스나 그림. o: { frame, stamp, who, day, date(ms) }. scale: 1보다 작으면 작은 그림(사진첩 목록용)
export function composePhoto(src, o, scale = 1) {
  const sw = src.width, sh = src.height;
  const w0 = Math.round(sw * scale), h0 = Math.round(sh * scale);
  const s = h0 / 360; // 글씨·무늬 크기의 기준
  const fr = FRAME[o.frame] ? o.frame : 'band';
  const border = fr === 'band' || fr === 'none' ? 0 : Math.round(14 * s);
  const bottom = fr === 'film' ? Math.round(64 * s) : border ? Math.round(30 * s) : 0;
  const c = document.createElement('canvas');
  c.width = w0 + border * 2; c.height = h0 + border + bottom;
  const x = c.getContext('2d');
  const W = c.width, H = c.height;
  const title = '구름섬 목장', sub = `${o.who || '농부'} · ${o.day || 1}일차`;
  x.imageSmoothingEnabled = scale < 1;
  const font = (px) => `bold ${Math.max(6, Math.round(px * s))}px Galmuri11, sans-serif`;
  const sq = (cx, cy, k, col) => { x.fillStyle = col; x.fillRect(Math.round(cx), Math.round(cy), k, k); };

  if (fr === 'wood') {
    x.fillStyle = '#8a5a32'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#7a4c28';
    for (let y = Math.round(3 * s); y < H; y += Math.round(7 * s)) x.fillRect(0, y, W, Math.max(1, Math.round(2 * s)));
    x.strokeStyle = '#c08a52'; x.lineWidth = Math.max(1, Math.round(2 * s)); x.strokeRect(x.lineWidth / 2, x.lineWidth / 2, W - x.lineWidth, H - x.lineWidth);
    x.fillStyle = '#4a2e16'; x.fillRect(border - Math.round(3 * s), border - Math.round(3 * s), w0 + Math.round(6 * s), h0 + Math.round(6 * s));
  } else if (fr === 'cloud') {
    x.fillStyle = '#9fd4ff'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#ffffff';
    const r = 9 * s, step = 26 * s;
    const puff = (px, py) => { x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.arc(px + r * 0.9, py - r * 0.35, r * 0.8, 0, Math.PI * 2); x.arc(px - r * 0.9, py - r * 0.2, r * 0.7, 0, Math.PI * 2); x.fill(); };
    for (let px = step / 2; px < W; px += step) { puff(px, border * 0.35); puff(px + step / 3, H - bottom * 0.25); }
    for (let py = step; py < H - bottom; py += step) { puff(border * 0.2, py); puff(W - border * 0.2, py); }
  } else if (fr === 'flower') {
    x.fillStyle = '#ffe6ee'; x.fillRect(0, 0, W, H);
    const k = Math.max(1, Math.round(3 * s)), cols = ['#ff8fb3', '#ffd84a', '#b9a4ff', '#ff9a5a'];
    const flower = (cx, cy, i) => {
      const p = cols[i % cols.length];
      sq(cx, cy - k, k, p); sq(cx, cy + k, k, p); sq(cx - k, cy, k, p); sq(cx + k, cy, k, p); sq(cx, cy, k, '#fff6c8');
      sq(cx + k * 2, cy + k * 2, k, '#7cc95a');
    };
    let i = 0;
    const step = 34 * s;
    for (let px = border * 0.4; px < W - k * 3; px += step) { flower(px, border * 0.45, i++); flower(px + step / 2, H - bottom * 0.2, i++); }
    for (let py = step; py < H - bottom - k * 3; py += step) { flower(border * 0.3, py, i++); flower(W - border * 0.65, py + step / 2, i++); }
  } else if (fr === 'film') {
    x.fillStyle = '#fbf8f0'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#e6dfd0'; x.fillRect(border - 1, border - 1, w0 + 2, h0 + 2);
  }

  x.drawImage(src, 0, 0, sw, sh, border, border, w0, h0);

  x.textBaseline = 'middle';
  if (fr === 'band') {
    const bar = Math.round(26 * s);
    x.fillStyle = 'rgba(30, 22, 14, 0.55)'; x.fillRect(0, H - bar, W, bar);
    x.font = font(13); x.textAlign = 'left'; x.fillStyle = '#f6c443'; x.fillText(title, 10 * s, H - bar / 2);
    x.textAlign = 'right'; x.fillStyle = '#f6eedc'; x.fillText(sub, W - 10 * s, H - bar / 2);
  } else if (fr === 'film') {
    x.textAlign = 'center';
    x.font = font(15); x.fillStyle = '#5a4630'; x.fillText(title, W / 2, H - bottom * 0.62);
    x.font = font(11); x.fillStyle = '#8a7a64'; x.fillText(sub, W / 2, H - bottom * 0.3);
  } else if (border) {
    const ink = { wood: ['#ffd98a', '#f6eedc'], cloud: ['#2a6ad0', '#3d5a80'], flower: ['#c4587a', '#8a5a6a'] }[fr];
    const y = H - bottom / 2 + Math.round(1 * s);
    x.font = font(13); x.textAlign = 'left'; x.fillStyle = ink[0]; x.fillText(title, border, y);
    x.font = font(11); x.textAlign = 'right'; x.fillStyle = ink[1]; x.fillText(sub, W - border, y);
  }

  // 날짜 도장: 옛날 필름 사진기처럼 사진 오른쪽 아래에 주황 숫자
  if (o.stamp) {
    const d = new Date(o.date || Date.now()), z = (n) => String(n).padStart(2, '0');
    const t = `'${z(d.getFullYear() % 100)} ${z(d.getMonth() + 1)} ${z(d.getDate())}`;
    const by = border + h0 - (fr === 'band' ? 34 : 12) * s;
    x.font = font(14); x.textAlign = 'right';
    x.shadowColor = '#ff5a1f'; x.shadowBlur = 6 * s;
    x.fillStyle = '#ffb347'; x.fillText(t, border + w0 - 12 * s, by);
    x.shadowBlur = 0;
  }
  return c;
}

// 파일 이름: cloudisle-20261209-153012.png
export function photoFileName(ms, ext = 'png') {
  const d = new Date(ms), z = (n) => String(n).padStart(2, '0');
  return `cloudisle-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}.${ext}`;
}
