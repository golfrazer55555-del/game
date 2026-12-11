// 모형 검사: 같은 방향을 보는 면이 같은 자리에 겹치면(색이 다르면) 화면에서 깜빡인다 (z-fighting)
// 상자 모형만 다룬다: 축에 나란한 면만 보고, 돌아간 면은 건너뛴다
import * as THREE from 'three';

export function faces(root) {
  root.updateMatrixWorld(true);
  const out = [];
  const p = [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector3());
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color();
  root.traverse((o) => {
    if (!o.isMesh || o.userData.aura) return; // 돌연변이 빛 테두리: 안쪽 면만 그려서 몸과 겹치지 않는다
    const g = o.geometry, pos = g.attributes.position, idx = g.index, col = g.attributes.color;
    if (g.type && g.type !== 'BoxGeometry' && g.type !== 'BufferGeometry') return; // 원통 등은 건너뛴다
    const count = idx ? idx.count : pos.count;
    for (let t = 0; t + 6 <= count; t += 6) { // 상자 면 하나 = 삼각형 두 개
      for (let k = 0; k < 6; k++) p[k].fromBufferAttribute(pos, idx ? idx.getX(t + k) : t + k).applyMatrix4(o.matrixWorld);
      n.crossVectors(e1.subVectors(p[1], p[0]), e2.subVectors(p[2], p[0]));
      if (n.lengthSq() < 1e-14) continue;
      n.normalize();
      const ab = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)], a = ab.indexOf(Math.max(...ab));
      if (ab[a] < 0.9999) continue;
      const u = (a + 1) % 3, w = (a + 2) % 3;
      const us = p.map((v) => v.getComponent(u)), ws = p.map((v) => v.getComponent(w));
      let hex;
      if (col) hex = c.fromBufferAttribute(col, idx ? idx.getX(t) : t).getHex();
      else hex = o.material.color ? o.material.color.getHex() : 0;
      out.push({ a, s: Math.sign(n.getComponent(a)), d: p[0].getComponent(a), u0: Math.min(...us), u1: Math.max(...us), w0: Math.min(...ws), w1: Math.max(...ws), hex, mat: o.material, mesh: o });
    }
  });
  return out;
}

// 겹쳐서 깜빡이는 면 짝 (min: 이보다 얇게 겹치는 건 이음매라서 뺀다)
export function zfights(root, min = 0.002) {
  const f = faces(root), bad = [];
  for (let i = 0; i < f.length; i++) {
    for (let j = i + 1; j < f.length; j++) {
      const A = f[i], B = f[j];
      if (A.a !== B.a || A.s !== B.s || Math.abs(A.d - B.d) > 1e-5) continue;
      if (A.mesh === B.mesh && !A.mesh.geometry.attributes.color) continue; // 한 상자 안
      if (A.hex === B.hex) continue; // 같은 색이면 깜빡여도 안 보인다
      const ou = Math.min(A.u1, B.u1) - Math.max(A.u0, B.u0), ow = Math.min(A.w1, B.w1) - Math.max(A.w0, B.w0);
      if (ou > min && ow > min) bad.push([A, B, ou, ow]);
    }
  }
  return bad;
}
export const describe = (b) => b.map(([A, B, ou, ow]) => `${'xyz'[A.a]}${A.s > 0 ? '+' : '-'}=${A.d.toFixed(3)} #${A.hex.toString(16)} / #${B.hex.toString(16)} (${ou.toFixed(3)}×${ow.toFixed(3)})`);
