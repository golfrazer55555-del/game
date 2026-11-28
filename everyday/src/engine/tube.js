// 점들을 따라가는 굵은 관(팔, 치약, 꼬리 등)을 매 프레임 다시 그린다
import * as THREE from 'three';

const _t = new THREE.Vector3(), _n = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _tmp = new THREE.Vector3();

export class DynamicTube extends THREE.Mesh {
  /**
   * @param {number} maxPoints 최대 마디 수
   * @param {number} radial 둘레 분할 수
   */
  constructor(maxPoints, radial, material) {
    const geo = new THREE.BufferGeometry();
    const vc = maxPoints * (radial + 1);
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vc * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(vc * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vc * 2), 2).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < maxPoints - 1; i++) {
      for (let j = 0; j < radial; j++) {
        const a = i * (radial + 1) + j, b = a + radial + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    geo.setIndex(idx);
    super(geo, material);
    this.maxPoints = maxPoints;
    this.radial = radial;
    this.frustumCulled = false;
    this.uvScale = 1;
    this.prevN = new THREE.Vector3(1, 0, 0);
  }

  /**
   * @param {THREE.Vector3[]} pts 점 배열
   * @param {number} count 사용할 점 수
   * @param {number|function(i:number, t:number):number} radius
   */
  update(pts, count, radius) {
    count = Math.min(count, this.maxPoints);
    const geo = this.geometry;
    if (count < 2) { geo.setDrawRange(0, 0); return; }
    const pos = geo.attributes.position.array, nor = geo.attributes.normal.array, uv = geo.attributes.uv.array;
    const R = this.radial;
    let len = 0;
    // 시작 법선: 첫 접선에 수직인 아무 방향
    _t.subVectors(pts[1], pts[0]).normalize();
    _n.copy(this.prevN);
    if (Math.abs(_n.dot(_t)) > 0.9) _n.set(0, 1, 0);
    if (Math.abs(_n.dot(_t)) > 0.9) _n.set(0, 0, 1);
    _n.addScaledVector(_t, -_n.dot(_t)).normalize();
    this.prevN.copy(_n);
    for (let i = 0; i < count; i++) {
      const p = pts[i];
      if (i === 0) _t.subVectors(pts[1], pts[0]);
      else if (i === count - 1) _t.subVectors(pts[i], pts[i - 1]);
      else _t.subVectors(pts[i + 1], pts[i - 1]);
      if (_t.lengthSq() < 1e-12) _t.set(0, 1, 0);
      _t.normalize();
      // 평행 이동 프레임: 이전 법선에서 접선 성분 제거
      _n.addScaledVector(_t, -_n.dot(_t));
      if (_n.lengthSq() < 1e-8) { _n.set(0, 1, 0).addScaledVector(_t, -_t.y); if (_n.lengthSq() < 1e-8) _n.set(1, 0, 0); }
      _n.normalize();
      _b.crossVectors(_t, _n);
      if (i > 0) len += _tmp.subVectors(p, pts[i - 1]).length();
      const r = typeof radius === 'function' ? radius(i, i / (count - 1)) : radius;
      for (let j = 0; j <= R; j++) {
        const a = (j / R) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        _d.set(_n.x * ca + _b.x * sa, _n.y * ca + _b.y * sa, _n.z * ca + _b.z * sa);
        const k = (i * (R + 1) + j);
        pos[k * 3] = p.x + _d.x * r; pos[k * 3 + 1] = p.y + _d.y * r; pos[k * 3 + 2] = p.z + _d.z * r;
        nor[k * 3] = _d.x; nor[k * 3 + 1] = _d.y; nor[k * 3 + 2] = _d.z;
        uv[k * 2] = j / R; uv[k * 2 + 1] = len * this.uvScale;
      }
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.normal.needsUpdate = true;
    geo.attributes.uv.needsUpdate = true;
    geo.setDrawRange(0, (count - 1) * R * 6);
  }
}

/** Catmull-Rom 로 점 사이를 부드럽게 채운다. out 배열(Vector3)에 써 넣고 개수를 돌려준다 */
export function smoothPoints(pts, n, sub, out) {
  let k = 0;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)];
    for (let s = 0; s < sub; s++) {
      const t = s / sub, t2 = t * t, t3 = t2 * t;
      const o = out[k++];
      o.x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      o.y = 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
      o.z = 0.5 * ((2 * p1.z) + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3);
    }
  }
  out[k++].copy(pts[n - 1]);
  return k;
}

export function makePointBuffer(n) { return Array.from({ length: n }, () => new THREE.Vector3()); }
