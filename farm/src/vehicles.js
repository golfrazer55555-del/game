// 타는 농기계: 생김새(블록 모형)와 운전 값
// 앞은 -z, 원점은 바닥 가운데. 사람은 seat 자리에 앉는다 (엉덩이 높이)
import * as THREE from 'three';

export const VEHICLES = ['tiller', 'tractor', 'combine', 'skyfarmer'];
// speed: 앞으로 최고 속도(칸/초), turn: 도는 빠르기(라디안/초), hw: 부딪는 몸 반너비, cam: 뒤에서 보는 거리
export const VEHICLE = {
  tiller: { speed: 3.6, turn: 2.4, hw: 0.45, cam: 5.5, seat: [0, 0.62, 0.55] },
  tractor: { speed: 4.6, turn: 2.0, hw: 0.45, cam: 7, seat: [0, 1.0, 0.3] },
  combine: { speed: 4.2, turn: 1.6, hw: 0.45, cam: 8.5, seat: [0, 1.75, -0.35] },
  skyfarmer: { speed: 6.0, turn: 2.2, hw: 0.45, cam: 8, seat: [0, 0.95, 0.15], fly: true },
};
// 나는 농기계가 오르내리는 빠르기 (칸/초)
export const FLY = { UP: 4.5, DOWN: 5, WORK: 5 }; // WORK: 땅에서 이만큼 안에서만 일한다
export const vehicleIndex = (id) => VEHICLES.indexOf(id) + 1; // 0: 걸어 다님
export const vehicleAt = (i) => VEHICLES[i - 1] || null;

function mat(hex, mats) {
  const m = new THREE.MeshBasicMaterial({ color: hex });
  mats.push([m, hex]);
  return m;
}
function box(parent, w, h, d, m, x, y, z) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  b.position.set(x, y, z);
  parent.add(b);
  return b;
}
// 바퀴: 축은 x. 돌릴 때는 바깥 묶음의 rotation.x
function wheel(parent, r, w, m, hub, x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 12), m);
  c.rotation.z = Math.PI / 2;
  g.add(c);
  // 바퀴살이 보여야 굴러가는 게 보인다
  box(g, w + 0.02, r * 1.5, r * 0.28, hub, 0, 0, 0);
  parent.add(g);
  return { g, r };
}

// { root, mats, wheels: [{g,r}], spin: [{o, axis, k}], light? }
export function vehicleModel(id) {
  const mats = [], root = new THREE.Group();
  const wheels = [], spin = [];
  const tire = mat(0x26262a, mats), hub = mat(0x9aa0a8, mats), seatM = mat(0x3a3028, mats), steel = mat(0x70767e, mats);
  if (id === 'tiller') {
    const red = mat(0xd8452e, mats), dark = mat(0x5a2a20, mats);
    box(root, 0.7, 0.5, 0.7, red, 0, 0.62, -0.55); // 엔진
    box(root, 0.5, 0.18, 0.5, dark, 0, 0.95, -0.55);
    box(root, 0.12, 0.4, 0.12, steel, 0.2, 1.12, -0.7); // 굴뚝
    wheels.push(wheel(root, 0.36, 0.18, tire, hub, -0.48, 0.36, -0.45), wheel(root, 0.36, 0.18, tire, hub, 0.48, 0.36, -0.45));
    // 손잡이 두 개가 뒤로 길게
    for (const s of [-1, 1]) { const h = box(root, 0.07, 0.07, 1.0, steel, s * 0.26, 0.95, 0.1); h.rotation.x = -0.35; }
    box(root, 0.6, 0.06, 0.06, steel, 0, 1.12, 0.55);
    // 뒤에 달린 짐수레와 의자
    box(root, 0.9, 0.12, 0.8, mat(0x8a6a44, mats), 0, 0.45, 0.6);
    box(root, 0.46, 0.12, 0.36, seatM, 0, 0.58, 0.62);
    wheels.push(wheel(root, 0.22, 0.12, tire, hub, -0.5, 0.22, 0.75), wheel(root, 0.22, 0.12, tire, hub, 0.5, 0.22, 0.75));
  } else if (id === 'tractor') {
    const green = mat(0x3f9a3a, mats), yel = mat(0xf0c93a, mats), glass = mat(0x9fd4ee, mats);
    box(root, 0.8, 0.55, 1.3, green, 0, 0.75, -0.55); // 보닛
    box(root, 0.82, 0.08, 0.2, steel, 0, 0.62, -1.22); // 앞 범퍼
    box(root, 0.1, 0.55, 0.1, steel, 0.25, 1.25, -0.9); // 굴뚝
    box(root, 1.0, 0.5, 0.9, green, 0, 0.75, 0.45); // 몸통
    box(root, 0.5, 0.14, 0.4, seatM, 0, 1.05, 0.4); // 의자
    box(root, 0.5, 0.5, 0.08, seatM, 0, 1.3, 0.62); // 등받이
    // 지붕 기둥과 지붕
    for (const [x, z] of [[-0.48, 0], [0.48, 0], [-0.48, 0.85], [0.48, 0.85]]) box(root, 0.07, 1.25, 0.07, steel, x, 1.6, z);
    box(root, 1.1, 0.08, 1.0, yel, 0, 2.24, 0.42);
    box(root, 0.9, 0.5, 0.04, glass, 0, 1.75, -0.02);
    box(root, 0.06, 0.2, 0.06, steel, 0, 1.25, 0.02); // 핸들 축
    box(root, 0.3, 0.04, 0.3, tire, 0, 1.36, 0.0);
    wheels.push(wheel(root, 0.6, 0.3, tire, yel, -0.68, 0.6, 0.45), wheel(root, 0.6, 0.3, tire, yel, 0.68, 0.6, 0.45));
    wheels.push(wheel(root, 0.34, 0.2, tire, yel, -0.52, 0.34, -0.85), wheel(root, 0.34, 0.2, tire, yel, 0.52, 0.34, -0.85));
    // 뒤에 단 써레
    box(root, 1.6, 0.14, 0.3, steel, 0, 0.32, 1.15);
    for (let i = -3; i <= 3; i++) box(root, 0.06, 0.3, 0.06, steel, i * 0.24, 0.16, 1.2);
  } else if (id === 'combine') {
    const yel = mat(0xe8b42a, mats), red = mat(0xc83a2a, mats), dark = mat(0x3a3a3e, mats);
    const glass = new THREE.MeshBasicMaterial({ color: 0x9fd4ee, transparent: true, opacity: 0.45, depthWrite: false }); // 운전하는 사람이 비쳐 보인다
    mats.push([glass, 0x9fd4ee]);
    box(root, 1.6, 1.3, 2.4, yel, 0, 1.25, 0.4); // 몸통
    box(root, 1.2, 0.7, 1.0, red, 0, 2.25, 0.9); // 곡물 통
    box(root, 1.0, 1.15, 0.9, glass, 0, 2.275, -0.36); // 운전석 유리: 앉은 사람 머리까지 덮는다 (몸통 앞면과 겹치지 않게 조금 앞으로)
    box(root, 1.1, 0.08, 1.0, yel, 0, 2.89, -0.35);
    box(root, 0.5, 0.14, 0.4, seatM, 0, 1.68, -0.2); // 의자: 윗면이 엉덩이 높이
    box(root, 0.16, 0.16, 1.4, yel, 0.75, 2.3, 1.2).rotation.x = 0.5; // 곡물 관
    // 무한궤도
    for (const s of [-1, 1]) { box(root, 0.36, 0.62, 2.4, dark, s * 0.86, 0.31, 0.35); }
    for (const s of [-1, 1]) for (const z of [-0.6, 0.35, 1.3]) wheels.push(wheel(root, 0.26, 0.4, tire, hub, s * 0.86, 0.3, z));
    // 앞 수확대와 돌아가는 얼레
    box(root, 2.8, 0.3, 0.8, red, 0, 0.35, -1.35);
    box(root, 2.8, 0.06, 0.06, steel, 0, 0.82, -1.0);
    const reel = new THREE.Group();
    reel.position.set(0, 0.85, -1.55);
    for (let i = 0; i < 4; i++) { const b = box(reel, 2.6, 0.06, 0.06, yel, 0, 0, 0.32); b.position.set(0, Math.sin(i * Math.PI / 2) * 0.32, Math.cos(i * Math.PI / 2) * 0.32); }
    box(reel, 2.7, 0.08, 0.08, steel, 0, 0, 0);
    root.add(reel);
    spin.push({ o: reel, axis: 'x', k: -3, work: true });
  } else { // skyfarmer: 떠다니는 원반 + 네 개의 날개
    const white = mat(0xe8eef6, mats), blue = mat(0x4aa8e8, mats), glow = mat(0x8ff0ff, mats), glass = mat(0xbfe6ff, mats);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 0.8, 0.32, 16), white);
    disc.position.set(0, 0.62, 0); root.add(disc);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.1, 16), glow);
    ring.position.set(0, 0.42, 0); root.add(ring);
    box(root, 0.5, 0.14, 0.4, seatM, 0, 0.85, 0.15);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), glass);
    dome.position.set(0, 0.8, -0.35); dome.scale.set(0.9, 0.7, 0.6); root.add(dome);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      box(root, 0.08, 0.08, 1.0, blue, x * 0.6, 0.7, z * 0.6).rotation.y = x * z > 0 ? -Math.PI / 4 : Math.PI / 4;
      const rot = new THREE.Group();
      rot.position.set(x * 0.95, 0.88, z * 0.95);
      box(rot, 0.9, 0.03, 0.12, blue, 0, 0, 0);
      box(rot, 0.12, 0.03, 0.9, blue, 0, 0, 0);
      box(rot, 0.1, 0.1, 0.1, steel, 0, -0.05, 0);
      root.add(rot);
      spin.push({ o: rot, axis: 'y', k: 18 * x * z });
    }
    // 물뿌리개 막대
    box(root, 2.0, 0.06, 0.06, steel, 0, 0.36, 0.5);
  }
  return { root, mats, wheels, spin, id };
}

// 바퀴는 간 거리만큼, 얼레·날개는 늘 돌린다
export function animateVehicle(v, dt, speed, working) {
  for (const w of v.wheels) w.g.rotation.x -= (speed * dt) / w.r;
  for (const s of v.spin) if (!s.work || working) s.o.rotation[s.axis] += s.k * dt;
}
export function shadeVehicle(v, dl) { for (const [m, c] of v.mats) m.color.setHex(c).multiplyScalar(dl); }
export function disposeVehicle(v) {
  v.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  for (const [m] of v.mats) m.dispose();
}
