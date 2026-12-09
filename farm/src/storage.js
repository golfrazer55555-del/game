// 저장소
// - 앱(안드로이드): 앱 전용 파일(save.json)에 쓰고, 바로 전 저장본을 save.prev.json으로 남긴다.
//   웹 저장소(localStorage)에도 한 벌 더 적어 둔다. 읽을 때는 셋 중 멀쩡하고 가장 최근 것을 쓴다.
// - 웹 브라우저: localStorage 두 칸(본/전 저장본)을 쓴다.
// 앱 전용 파일은 안드로이드 자동 백업(구글 드라이브) 대상이라 폰을 바꿔도 이어질 수 있다.
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';

// 저장 칸: 혼자 하기(single)와 같이하기(multi, 방장 폰에만 저장), 개발자용(dev)은 따로 둔다
const SLOTS = {
  single: { key: 'cloudisle.save.v1', keyPrev: 'cloudisle.save.prev.v1', file: 'cloudisle/save.json', filePrev: 'cloudisle/save.prev.json' },
  multi: { key: 'cloudisle.multi.v1', keyPrev: 'cloudisle.multi.prev.v1', file: 'cloudisle/multi.json', filePrev: 'cloudisle/multi.prev.json' },
  // 개발자용 세계 (시작 화면 오른쪽 아래, 비밀번호)
  dev: { key: 'cloudisle.dev.v1', keyPrev: 'cloudisle.dev.prev.v1', file: 'cloudisle/dev.json', filePrev: 'cloudisle/dev.prev.json' },
};
const DIR = Directory.Data;

const native = () => { try { return Capacitor.isNativePlatform(); } catch { return false; } };

function parse(text) {
  if (!text) return null;
  try {
    const o = JSON.parse(text);
    return o && o.v === 1 && o.world ? o : null;
  } catch { return null; }
}

async function readFile(path) {
  try {
    const r = await Filesystem.readFile({ path, directory: DIR, encoding: Encoding.UTF8 });
    return typeof r.data === 'string' ? r.data : null;
  } catch { return null; }
}

// 멀쩡한 저장본 후보를 최근 순으로
export async function loadCandidates(slot = 'single') {
  const S = SLOTS[slot];
  const texts = [];
  if (native()) texts.push(await readFile(S.file), await readFile(S.filePrev));
  try { texts.push(localStorage.getItem(S.key), localStorage.getItem(S.keyPrev)); } catch { /* 무시 */ }
  const list = texts.map(parse).filter(Boolean);
  list.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  return list;
}

let writing = Promise.resolve();
const lastText = { single: null, multi: null };

export function writeSave(obj, slot = 'single') {
  const S = SLOTS[slot];
  const text = JSON.stringify(obj);
  // 웹 저장소: 바로 전 것을 옮겨 두고 새로 쓴다
  try {
    const cur = localStorage.getItem(S.key);
    if (cur) localStorage.setItem(S.keyPrev, cur);
    localStorage.setItem(S.key, text);
  } catch (e) {
    if (!native()) throw e; // 앱에서는 파일 저장이 본이므로 넘어간다
  }
  if (!native()) return Promise.resolve();
  // 앱 파일: 이전 쓰기가 끝난 뒤 차례로 (겹쳐 쓰다 깨지지 않게)
  const prevText = lastText[slot];
  lastText[slot] = text;
  writing = writing.then(async () => {
    try {
      if (prevText) await Filesystem.writeFile({ path: S.filePrev, directory: DIR, data: prevText, encoding: Encoding.UTF8, recursive: true });
      await Filesystem.writeFile({ path: S.file, directory: DIR, data: text, encoding: Encoding.UTF8, recursive: true });
    } catch (e) { console.warn('파일 저장 실패', e); }
  });
  return writing;
}

export async function clearSave(slot = 'single') {
  const S = SLOTS[slot];
  lastText[slot] = null;
  try { localStorage.removeItem(S.key); localStorage.removeItem(S.keyPrev); } catch { /* 무시 */ }
  if (native()) {
    await writing;
    for (const path of [S.file, S.filePrev]) { try { await Filesystem.deleteFile({ path, directory: DIR }); } catch { /* 없으면 그만 */ } }
  }
}

// 처음 읽은 저장본을 '바로 전 것'으로 기억해 둔다 (다음 저장 때 save.prev.json이 된다)
export function rememberLoaded(obj, slot = 'single') { lastText[slot] = obj ? JSON.stringify(obj) : null; }

// 기념사진 저장 (PNG data URL). 앱: 사진 폴더(Pictures/구름섬 목장), 안 되면 문서 폴더. 웹: 내려받기.
// 어디에 저장했는지 글로 돌려준다 (실패하면 던진다)
export async function savePicture(name, dataUrl) {
  if (!native()) {
    const a = document.createElement('a');
    a.href = dataUrl; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    return '내려받기 폴더';
  }
  const data = dataUrl.slice(dataUrl.indexOf(',') + 1);
  try { await Filesystem.requestPermissions(); } catch { /* 안드로이드 11 이상은 묻지 않는다 */ }
  try {
    await Filesystem.writeFile({ path: `Pictures/구름섬 목장/${name}`, directory: Directory.ExternalStorage, data, recursive: true });
    return '사진 › Pictures › 구름섬 목장';
  } catch {
    await Filesystem.writeFile({ path: `구름섬 목장/${name}`, directory: Directory.Documents, data, recursive: true });
    return '파일 › Documents › 구름섬 목장';
  }
}
