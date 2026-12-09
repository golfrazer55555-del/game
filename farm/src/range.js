// 범위 보여 주기: 시설을 놓기 전 (또는 놓은 시설을 볼 때) 닿는 넓이를 땅 위에 가상의 선으로 그린다
import * as THREE from 'three';
import { B } from './blocks.js';
import { FACILITY } from './config.js';

// 범위가 있는 시설. square: 가운데에서 r칸씩 네모 · circle: 반지름 r
export const RANGE = {
  [B.SPRINKLER]: { shape: 'square', r: FACILITY.SPRINKLER_R, down: 1, text: `둘레 ${FACILITY.SPRINKLER_R * 2 + 1}×${FACILITY.SPRINKLER_R * 2 + 1}칸 밭이 늘 젖어요` },
  [B.HARVESTER]: { shape: 'square', r: FACILITY.HARVESTER_R, down: 1, text: `둘레 ${FACILITY.HARVESTER_R * 2 + 1}×${FACILITY.HARVESTER_R * 2 + 1}칸 작물을 거둬요` },
  [B.FEEDER]: { shape: 'circle', r: FACILITY.FEEDER_R, down: 0, text: `둘레 ${FACILITY.FEEDER_R}칸 안의 여물통을 채워요` },
  [B.NURSERY]: { shape: 'circle', r: FACILITY.NURSERY_R, down: 0, text: `둘레 ${FACILITY.NURSERY_R}칸 안의 새끼가 두 배 빨리 자라요` },
  [B.COLLECTOR]: { shape: 'circle', r: FACILITY.COLLECTOR_R, down: 0, text: `둘레 ${FACILITY.COLLECTOR_R}칸 안 바닥의 생산물을 모아요` },
};

export class RangeView {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.visible = false;
    this.group.renderOrder = 11;
    scene.add(this.group);
    this.lineMat = new THREE.LineBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.95, depthTest: false });
    this.gridMat = new THREE.LineBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.35, depthTest: false });
    this.fillMat = new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.13, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
    this.ghostMat = new THREE.MeshBasicMaterial({ color: 0xfff6c0, transparent: true, opacity: 0.38, depthWrite: false });
    this.ghostEdge = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false });
    // 굵은 테두리 (선은 1픽셀이라 휴대폰에서 잘 안 보인다): 어두운 바탕 위에 밝은 띠
    this.bandMat = new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
    this.shadeMat = new THREE.MeshBasicMaterial({ color: 0x1a1408, transparent: true, opacity: 0.45, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
    this.key = '';
  }

  clear() {
    for (const o of [...this.group.children]) { this.group.remove(o); if (o.geometry) o.geometry.dispose(); }
  }

  // kind: RANGE의 칸 · (x,y,z): 시설이 놓일 칸 · ghost: 놓을 자리에 반투명 블록 · bad: 놓을 수 없는 자리(빨강)
  // depth: 앞의 것에 가려지게 (운전할 때는 농기계가 선 위에 보여야 한다)
  show(info, x, y, z, ghost = false, bad = false, depth = false) {
    const key = `${info.shape}${info.r},${info.down},${x},${y},${z},${ghost},${bad},${depth}`;
    this.group.visible = true;
    for (const m of [this.lineMat, this.gridMat, this.fillMat, this.bandMat, this.shadeMat]) m.depthTest = depth;
    const col = bad ? 0xff5a4a : 0xffe14a;
    this.lineMat.color.setHex(col); this.gridMat.color.setHex(col); this.fillMat.color.setHex(col); this.bandMat.color.setHex(col);
    this.fillMat.opacity = 0.16;
    if (key === this.key) return;
    this.key = key;
    this.clear();
    const gy = y - info.down + 0.04; // 땅 위에 살짝
    const cx = x + 0.5, cz = z + 0.5;
    if (info.shape === 'square') {
      const h = info.r + 0.5;
      const pts = [];
      const n = info.r * 2 + 1;
      // 칸을 셀 수 있게 격자
      for (let i = 0; i <= n; i++) {
        const v = -h + i;
        pts.push(cx - h, gy, cz + v, cx + h, gy, cz + v, cx + v, gy, cz - h, cx + v, gy, cz + h);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      this.group.add(new THREE.LineSegments(g, this.gridMat));
      this.band([[cx - h, cz - h], [cx + h, cz - h], [cx + h, cz + h], [cx - h, cz + h]], gy);
      // 네 귀퉁이 기둥: 멀리서도 넓이가 보이게
      if (!depth) for (const [px, pz] of [[cx - h, cz - h], [cx + h, cz - h], [cx + h, cz + h], [cx - h, cz + h]]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.2, 0.1), this.bandMat);
        post.position.set(px, gy + 0.6, pz);
        this.group.add(post);
      }
      const fill = new THREE.Mesh(new THREE.PlaneGeometry(h * 2, h * 2), this.fillMat);
      fill.rotation.x = -Math.PI / 2; fill.position.set(cx, gy, cz);
      this.group.add(fill);
    } else {
      const pts = [], N = 72;
      for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2; pts.push(cx + Math.cos(a) * info.r, gy, cz + Math.sin(a) * info.r); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const ring = [];
      for (let i = 0; i < N; i++) ring.push([pts[i * 3], pts[i * 3 + 2]]);
      this.band(ring, gy);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.2, 0.1), this.bandMat);
        post.position.set(cx + Math.cos(a) * info.r, gy + 0.6, cz + Math.sin(a) * info.r);
        this.group.add(post);
      }
      // 높이도 조금 보여 준다 (위아래 몇 칸까지 닿는지): 같은 원을 흐리게 위·아래에
      for (const dy of [-2, 2]) {
        const g2 = g.clone();
        const p = g2.attributes.position;
        for (let i = 0; i < p.count; i++) p.setY(i, gy + dy);
        this.group.add(new THREE.LineLoop(g2, this.gridMat));
      }
      const fill = new THREE.Mesh(new THREE.CircleGeometry(info.r, 48), this.fillMat);
      fill.rotation.x = -Math.PI / 2; fill.position.set(cx, gy, cz);
      this.group.add(fill);
    }
    if (ghost) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.ghostMat);
      m.position.set(cx, y + 0.5, cz);
      this.ghostMat.color.setHex(bad ? 0xff8a7a : 0xfff6c0);
      this.group.add(m);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.01, 1.01, 1.01)), this.ghostEdge);
      e.position.copy(m.position);
      this.group.add(e);
    }
    for (const o of this.group.children) if (!o.renderOrder) o.renderOrder = 11;
  }

  // 닫힌 선을 따라 땅 위에 굵은 띠 (어두운 테 + 밝은 띠)
  band(pts, y) {
    for (const [mat, w, dy] of [[this.shadeMat, 0.26, 0], [this.bandMat, 0.12, 0.01]]) {
      const v = [];
      const n = pts.length;
      for (let i = 0; i < n; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % n];
        const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1;
        const nx = (-dz / l) * w / 2, nz = (dx / l) * w / 2;
        // 이음매가 비지 않게 양 끝을 띠 너비 절반만큼 늘린다
        const ex = (dx / l) * w / 2, ez = (dz / l) * w / 2;
        const p0 = [ax - ex + nx, az - ez + nz], p1 = [ax - ex - nx, az - ez - nz], p2 = [bx + ex - nx, bz + ez - nz], p3 = [bx + ex + nx, bz + ez + nz];
        v.push(p0[0], y + dy, p0[1], p1[0], y + dy, p1[1], p2[0], y + dy, p2[1], p0[0], y + dy, p0[1], p2[0], y + dy, p2[1], p3[0], y + dy, p3[1]);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      const m = new THREE.Mesh(g, mat);
      m.renderOrder = mat === this.bandMat ? 12 : 11;
      this.group.add(m);
    }
  }

  // 농기계: 몸 둘레 네모 (가운데 칸 기준 r칸씩)
  showSquare(r, x, y, z, on) {
    this.show({ shape: 'square', r, down: 0 }, x, y, z, false, false, true);
    this.lineMat.color.setHex(on ? 0xffe14a : 0xd0d4dc);
    this.gridMat.color.setHex(on ? 0xffe14a : 0xd0d4dc);
    this.fillMat.color.setHex(on ? 0xffe14a : 0xd0d4dc);
    this.bandMat.color.setHex(on ? 0xffe14a : 0xd0d4dc);
    this.fillMat.opacity = on ? 0.16 : 0.06;
  }

  hide() { this.group.visible = false; }
}
