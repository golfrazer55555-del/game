// 범위 보여 주기: 시설을 놓기 전 (또는 놓은 시설을 볼 때) 닿는 넓이를 땅 위에 가상의 선으로 그린다
import * as THREE from 'three';
import { B, BLOCKS } from './blocks.js';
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
  constructor(scene, getWorld = null) {
    this.scene = scene;
    this.getWorld = getWorld;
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
    // 칸마다 실제 땅 높이를 찾아 그 위에 그린다 (예전엔 밭 한 칸 아래에 그려져 땅속에 묻힌 듯 보였다)
    const skip = ghost ? null : [x, y, z];
    const H = (cx2, cz2) => this.surface(cx2, cz2, y - 1, skip) + 0.05;
    const cx = x + 0.5, cz = z + 0.5;
    const gy = H(x, z);
    const grid = [], fills = [];
    const cell = (ix, iz) => {
      const h = H(ix, iz);
      grid.push(ix, h, iz, ix + 1, h, iz, ix + 1, h, iz, ix + 1, h, iz + 1, ix + 1, h, iz + 1, ix, h, iz + 1, ix, h, iz + 1, ix, h, iz);
      fills.push(ix, h, iz, ix, h, iz + 1, ix + 1, h, iz + 1, ix, h, iz, ix + 1, h, iz + 1, ix + 1, h, iz);
      return h;
    };
    if (info.shape === 'square') {
      const r = info.r, h = r + 0.5;
      const hs = new Map();
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) hs.set(`${i},${j}`, cell(x + i, z + j));
      const ht = (i, j) => hs.get(`${i},${j}`);
      // 테두리: 칸마다 그 칸 높이로 (계단이 져도 땅에 붙는다)
      const loop = [];
      for (let i = -r; i <= r; i++) loop.push([x + i, ht(i, -r), z - r], [x + i + 1, ht(i, -r), z - r]);
      for (let j = -r; j <= r; j++) loop.push([x + r + 1, ht(r, j), z + j], [x + r + 1, ht(r, j), z + j + 1]);
      for (let i = r; i >= -r; i--) loop.push([x + i + 1, ht(i, r), z + r + 1], [x + i, ht(i, r), z + r + 1]);
      for (let j = r; j >= -r; j--) loop.push([x - r, ht(-r, j), z + j + 1], [x - r, ht(-r, j), z + j]);
      this.band(loop);
      // 네 귀퉁이 기둥: 멀리서도 넓이가 보이게
      if (!depth) for (const [i, j, px, pz] of [[-r, -r, cx - h, cz - h], [r, -r, cx + h, cz - h], [r, r, cx + h, cz + h], [-r, r, cx - h, cz + h]]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.2, 0.1), this.bandMat);
        post.position.set(px, ht(i, j) + 0.6, pz);
        this.group.add(post);
      }
    } else {
      const r = info.r, R = Math.ceil(r);
      for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) if (Math.hypot(i, j) <= r) cell(x + i, z + j);
      const N = 72, ring = [];
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2, px = cx + Math.cos(a) * r, pz = cz + Math.sin(a) * r;
        ring.push([px, H(Math.floor(px), Math.floor(pz)), pz]);
      }
      this.band(ring);
      for (let i = 0; i < 8; i++) {
        const [px, py, pz] = ring[i * 9];
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.2, 0.1), this.bandMat);
        post.position.set(px, py + 0.6, pz);
        this.group.add(post);
      }
      // 높이도 조금 보여 준다 (위아래 몇 칸까지 닿는지): 같은 원을 흐리게 위·아래에
      for (const dy of [-2, 2]) {
        const pts = [];
        for (const [px, , pz] of ring) pts.push(px, gy + dy, pz);
        const g2 = new THREE.BufferGeometry();
        g2.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        this.group.add(new THREE.LineLoop(g2, this.gridMat));
      }
    }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(grid, 3));
    this.group.add(new THREE.LineSegments(gg, this.gridMat));
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(fills, 3));
    this.group.add(new THREE.Mesh(fg, this.fillMat));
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

  // 닫힌 선을 따라 땅 위에 굵은 띠 (어두운 테 + 밝은 띠). pts: [[x, y, z], ...]
  band(pts) {
    for (const [mat, w, dy] of [[this.shadeMat, 0.26, 0], [this.bandMat, 0.12, 0.01]]) {
      const v = [];
      const n = pts.length;
      for (let i = 0; i < n; i++) {
        const [ax, ay, az] = pts[i], [bx, by, bz] = pts[(i + 1) % n];
        const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz);
        if (l < 1e-6) continue; // 계단 자리
        const nx = (-dz / l) * w / 2, nz = (dx / l) * w / 2;
        // 이음매가 비지 않게 양 끝을 띠 너비 절반만큼 늘린다
        const ex = (dx / l) * w / 2, ez = (dz / l) * w / 2;
        const A = ay + dy, Bv = by + dy;
        const p0 = [ax - ex + nx, A, az - ez + nz], p1 = [ax - ex - nx, A, az - ez - nz], p2 = [bx + ex - nx, Bv, bz + ez - nz], p3 = [bx + ex + nx, Bv, bz + ez + nz];
        v.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      const m = new THREE.Mesh(g, mat);
      m.renderOrder = mat === this.bandMat ? 12 : 11;
      this.group.add(m);
    }
  }

  // (x, z) 칸의 땅 윗면 높이: y0(땅으로 짐작되는 칸) 둘레에서 가장 높은 단단한 블록. skip: 시설 자신
  surface(x, z, y0, skip) {
    const w = this.getWorld && this.getWorld();
    if (!w) return y0 + 1;
    for (let y = y0 + 2; y >= y0 - 3; y--) {
      if (skip && x === skip[0] && y === skip[1] && z === skip[2]) continue;
      const b = BLOCKS[w.get(x, y, z)];
      if (b && b.solid) return y + Math.min(1, b.height || 1);
    }
    return y0 + 1;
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
