// 예전 저장 파일 고치기
// 0.13: 없앤 돌연변이 색(은빛·루비·에메랄드·사파이어·노을·오로라·불꽃)을 같은 희귀도의 남은 색으로 바꾼다.
//   동물 유전자, 경매 물건·의뢰, 도감, 가방·상자 속 물건 이름까지 모두. 세계에 놓인 양털 블록은 blocks.js가 맞춰 그린다.
import { OLD_MUTANT, OLD_VARIANT } from './mutants.js';

const VARIANT_RE = new RegExp(`^(.+)_(${Object.keys(OLD_VARIANT).join('|')})$`);
const WOOL_RE = new RegExp(`^(wool|woolblock)_([${Object.keys(OLD_MUTANT).join('').toLowerCase()}])$`);

// 물건 이름 하나
export function migrateItemId(id) {
  if (typeof id !== 'string') return id;
  let m = VARIANT_RE.exec(id);
  if (m) return `${m[1]}_${OLD_VARIANT[m[2]]}`;
  m = WOOL_RE.exec(id);
  if (m) return `${m[1]}_${OLD_MUTANT[m[2].toUpperCase()].toLowerCase()}`;
  return id;
}

const geneOf = (k) => OLD_MUTANT[k] || k;

// 저장 파일 전체를 훑어 바꾼다 (제자리에서 고치고 돌려준다)
export function migrateSave(s) {
  if (!s || typeof s !== 'object') return s;
  walk(s, 0);
  if (s.dex && typeof s.dex === 'object') {
    for (const sp in s.dex) {
      const list = s.dex[sp];
      if (!Array.isArray(list)) continue;
      const out = [];
      for (const key of list) {
        const k = typeof key === 'string' && key.length ? geneOf(key[0]) + key.slice(1) : key;
        if (!out.includes(k)) out.push(k);
      }
      s.dex[sp] = out;
    }
  }
  return s;
}

function walk(o, depth) {
  if (!o || typeof o !== 'object' || depth > 12) return;
  if (Array.isArray(o)) {
    for (let i = 0; i < o.length; i++) {
      const v = o[i];
      if (typeof v === 'string') o[i] = migrateItemId(v);
      else walk(v, depth + 1);
    }
    return;
  }
  // 유전자: { color: ['G','V'], pattern: [...] }
  if (Array.isArray(o.color) && Array.isArray(o.pattern)) o.color = o.color.map(geneOf);
  // 경매 의뢰처럼 종과 색 글자를 함께 가진 것
  else if (typeof o.color === 'string' && o.color.length === 1 && 'species' in o) o.color = geneOf(o.color);
  for (const key of Object.keys(o)) {
    const v = o[key];
    if (typeof v === 'string') o[key] = migrateItemId(v);
    else walk(v, depth + 1);
    // 물건 이름이 열쇠인 모음 (수량 등)
    const nk = migrateItemId(key);
    if (nk !== key) {
      const cur = o[nk];
      o[nk] = typeof cur === 'number' && typeof o[key] === 'number' ? cur + o[key] : (cur ?? o[key]);
      delete o[key];
    }
  }
}
