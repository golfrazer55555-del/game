// 앱 아이콘(PNG) 생성: 32×32 픽셀 그림을 키운다. 외부 도구 없이 zlib로 PNG를 만든다.
//   npm run icons   (android/ 폴더가 있으면 안드로이드 아이콘도 함께 만든다)
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync, existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'assets', 'icons');
mkdirSync(out, { recursive: true });

const SKY = [143, 205, 246];
const C = {
  g1: [104, 176, 70], g2: [80, 150, 56], d1: [134, 96, 66], d2: [108, 76, 52], s1: [126, 128, 134], s2: [98, 100, 106],
  w1: [246, 244, 236], w2: [220, 216, 206], face: [58, 51, 48], cl: [255, 255, 255], cl2: [226, 240, 252], eye: [250, 250, 250],
};

// 섬 + 양 그림 (투명 배경)
function art() {
  const W = 32, px = new Array(W * W).fill(null);
  const set = (x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < W) px[y * W + x] = c; };
  const rect = (x0, y0, x1, y1, c) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, c); };
  // 섬: 윗면 풀, 아래로 갈수록 좁아지는 흙과 돌
  for (let y = 17; y <= 30; y++) {
    const half = y <= 18 ? 13 : Math.max(1, Math.round(13 - (y - 18) * 1.05));
    for (let x = 16 - half; x < 16 + half; x++) {
      let c = y <= 18 ? ((x + y) % 3 ? C.g1 : C.g2) : y <= 21 ? ((x * 7 + y) % 4 ? C.d1 : C.d2) : ((x * 5 + y * 3) % 4 ? C.s1 : C.s2);
      if (y === 19 && (x % 3 === 0)) c = C.g2;
      set(x, y, c);
    }
  }
  // 양
  rect(9, 10, 20, 16, C.w1); rect(10, 9, 19, 9, C.w1); rect(9, 16, 20, 16, C.w2);
  for (const x of [10, 13, 16, 19]) rect(x, 9, x + 1, 9, C.w2);
  rect(19, 8, 24, 13, C.face); rect(18, 7, 23, 8, C.w1);
  set(21, 10, C.eye); set(23, 10, C.eye);
  rect(10, 17, 11, 17, C.face); rect(18, 17, 19, 17, C.face);
  // 작은 구름
  rect(3, 4, 8, 5, C.cl); rect(4, 3, 6, 3, C.cl); rect(3, 6, 9, 6, C.cl2);
  rect(24, 2, 28, 3, C.cl); rect(25, 1, 27, 1, C.cl); rect(24, 4, 29, 4, C.cl2);
  return px;
}

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, getPixel) { return pngRect(size, size, getPixel); }
function pngRect(W, H, getPixel) {
  const size = W;
  const raw = Buffer.alloc((size * 4 + 1) * H);
  for (let y = 0; y < H; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a = 255] = getPixel(x, y);
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const px = art();
// scale: 그림이 차지하는 비율(1 = 꽉 참), bg: 배경 (null이면 투명), round: 원형으로 자르기
function icon(size, { scale = 0.9, bg = SKY, round = false } = {}) {
  const art = Math.floor(size * scale), off = Math.floor((size - art) / 2);
  return png(size, (x, y) => {
    if (round) { const dx = x - size / 2 + 0.5, dy = y - size / 2 + 0.5; if (dx * dx + dy * dy > (size / 2) ** 2) return [0, 0, 0, 0]; }
    const ax = Math.floor(((x - off) / art) * 32), ay = Math.floor(((y - off) / art) * 32);
    const c = ax >= 0 && ay >= 0 && ax < 32 && ay < 32 ? px[ay * 32 + ax] : null;
    if (c) return c;
    return bg ? bg : [0, 0, 0, 0];
  });
}

writeFileSync(path.join(out, 'icon-192.png'), icon(192));
writeFileSync(path.join(out, 'icon-512.png'), icon(512));
console.log('assets/icons 완료');

const res = path.join(root, 'android', 'app', 'src', 'main', 'res');
if (existsSync(res)) {
  const dens = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
  for (const [d, s] of Object.entries(dens)) {
    const dir = path.join(res, 'mipmap-' + d);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'ic_launcher.png'), icon(s, { scale: 0.86 }));
    writeFileSync(path.join(dir, 'ic_launcher_round.png'), icon(s, { scale: 0.8, round: true }));
    // 적응형 아이콘 전경: 108dp 중 가운데 66dp가 안전 영역
    writeFileSync(path.join(dir, 'ic_launcher_foreground.png'), icon(Math.round(s * 108 / 48), { scale: 0.6, bg: null }));
  }
  const vals = path.join(res, 'values');
  mkdirSync(vals, { recursive: true });
  writeFileSync(path.join(vals, 'ic_launcher_background.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#8FCDF6</color>\n</resources>\n`);
  // 시작 화면(스플래시): 기존 파일 크기 그대로, 하늘색 바탕 + 가운데 그림
  for (const d of readdirSync(res)) {
    const f = path.join(res, d, 'splash.png');
    if (!d.startsWith('drawable') || !existsSync(f)) continue;
    const head = readFileSync(f);
    const w = head.readUInt32BE(16), h = head.readUInt32BE(20);
    const a = Math.floor(Math.min(w, h) * 0.42), ox = Math.floor((w - a) / 2), oy = Math.floor((h - a) / 2);
    writeFileSync(f, pngRect(w, h, (x, y) => {
      const ax = Math.floor(((x - ox) / a) * 32), ay = Math.floor(((y - oy) / a) * 32);
      return (ax >= 0 && ay >= 0 && ax < 32 && ay < 32 && px[ay * 32 + ax]) || SKY;
    }));
  }
  // Capacitor 기본 로고 벡터는 쓰지 않는다
  for (const f of ['drawable-v24/ic_launcher_foreground.xml', 'drawable/ic_launcher_background.xml']) rmSync(path.join(res, f), { force: true });
  console.log('android 아이콘·스플래시 완료');
}
