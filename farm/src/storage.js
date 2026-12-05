// 저장소
// - 앱(안드로이드): 앱 전용 파일(save.json)에 쓰고, 바로 전 저장본을 save.prev.json으로 남긴다.
//   웹 저장소(localStorage)에도 한 벌 더 적어 둔다. 읽을 때는 셋 중 멀쩡하고 가장 최근 것을 쓴다.
// - 웹 브라우저: localStorage 두 칸(본/전 저장본)을 쓴다.
// 앱 전용 파일은 안드로이드 자동 백업(구글 드라이브) 대상이라 폰을 바꿔도 이어질 수 있다.
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';

const KEY = 'cloudisle.save.v1';
const KEY_PREV = 'cloudisle.save.prev.v1';
const DIR = Directory.Data;
const FILE = 'cloudisle/save.json';
const FILE_PREV = 'cloudisle/save.prev.json';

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
export async function loadCandidates() {
  const texts = [];
  if (native()) texts.push(await readFile(FILE), await readFile(FILE_PREV));
  try { texts.push(localStorage.getItem(KEY), localStorage.getItem(KEY_PREV)); } catch { /* 무시 */ }
  const list = texts.map(parse).filter(Boolean);
  list.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  return list;
}

let writing = Promise.resolve();
let lastText = null;

export function writeSave(obj) {
  const text = JSON.stringify(obj);
  // 웹 저장소: 바로 전 것을 옮겨 두고 새로 쓴다
  try {
    const cur = localStorage.getItem(KEY);
    if (cur) localStorage.setItem(KEY_PREV, cur);
    localStorage.setItem(KEY, text);
  } catch (e) {
    if (!native()) throw e; // 앱에서는 파일 저장이 본이므로 넘어간다
  }
  if (!native()) return Promise.resolve();
  // 앱 파일: 이전 쓰기가 끝난 뒤 차례로 (겹쳐 쓰다 깨지지 않게)
  const prevText = lastText;
  lastText = text;
  writing = writing.then(async () => {
    try {
      if (prevText) await Filesystem.writeFile({ path: FILE_PREV, directory: DIR, data: prevText, encoding: Encoding.UTF8, recursive: true });
      await Filesystem.writeFile({ path: FILE, directory: DIR, data: text, encoding: Encoding.UTF8, recursive: true });
    } catch (e) { console.warn('파일 저장 실패', e); }
  });
  return writing;
}

export async function clearSave() {
  lastText = null;
  try { localStorage.removeItem(KEY); localStorage.removeItem(KEY_PREV); } catch { /* 무시 */ }
  if (native()) {
    await writing;
    for (const path of [FILE, FILE_PREV]) { try { await Filesystem.deleteFile({ path, directory: DIR }); } catch { /* 없으면 그만 */ } }
  }
}

// 처음 읽은 저장본을 '바로 전 것'으로 기억해 둔다 (다음 저장 때 save.prev.json이 된다)
export function rememberLoaded(obj) { lastText = obj ? JSON.stringify(obj) : null; }
