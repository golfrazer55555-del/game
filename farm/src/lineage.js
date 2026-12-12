// 0.27 명가 혈통 가계도: 혈통이 있는 동물이 태어날 때마다 그 가문 기록에 한 줄씩 남긴다.
// 동물을 팔거나 보내도 기록은 남아 대대로 이어진 모습을 볼 수 있다. 순수 로직 (테스트에서 바로 쓴다)
import { phenotype } from './genetics.js';

export const LINEAGE = { MAX: 300 }; // 가문마다 남기는 기록 수 (오래된 것부터 지운다, 창시자는 남긴다)

export function lineEntry(a, day, gen) {
  const ph = phenotype(a.species, a.genes);
  return { id: a.id, name: a.name, gen, species: a.species, look: ph.label, crare: ph.crare | 0, pattern: ph.pattern, parents: a.parents || null, day };
}
// 새끼의 대수: 혈통을 가진 부모 가운데 가장 큰 대수 + 1
export function babyGen(a, b, line) {
  const g = [a, b].filter((p) => p && p.line === line).map((p) => p.gen | 0 || 1);
  return (g.length ? Math.max(...g) : 0) + 1;
}
export function addToLine(lines, a, day) {
  const L = a.line && lines && lines[a.line];
  if (!L) return null;
  if (!Array.isArray(L.tree)) L.tree = [];
  const e = lineEntry(a, day, a.gen | 0 || 1);
  const old = L.tree.findIndex((x) => x.id === a.id);
  if (old >= 0) { e.day = L.tree[old].day; e.gen = L.tree[old].gen; L.tree[old] = e; } else L.tree.push(e);
  while (L.tree.length > LINEAGE.MAX) { const i = L.tree.findIndex((x) => x.gen > 1); L.tree.splice(i < 0 ? 0 : i, 1); }
  return e;
}
// 0.26에 등록한 가문은 기록이 없다: 지금 살아 있는 혈통 동물로 채운다 (창시자는 1대, 나머지는 2대로 어림)
export function cleanLines(lines, animals = []) {
  const out = lines && typeof lines === 'object' ? lines : {};
  for (const [name, L] of Object.entries(out)) {
    if (!L || typeof L !== 'object') { delete out[name]; continue; }
    if (Array.isArray(L.tree)) continue;
    L.tree = [];
    for (const a of animals) {
      if (a.line !== name || !a.genes) continue;
      if (!a.gen) a.gen = a.name === L.founder ? 1 : 2;
      L.tree.push(lineEntry(a, L.day | 0, a.gen));
    }
  }
  return out;
}
// 대수별로 묶기 [{gen, list}] (1대부터)
export function lineGens(L) {
  const by = new Map();
  for (const e of (L && L.tree) || []) { if (!by.has(e.gen)) by.set(e.gen, []); by.get(e.gen).push(e); }
  return [...by.keys()].sort((x, y) => x - y).map((gen) => ({ gen, list: by.get(gen) }));
}
