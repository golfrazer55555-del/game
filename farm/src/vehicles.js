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
function white2(mats) { return mat(0xeef3fa, mats); }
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
  } else { // skyfarmer: 구름을 타고 나는 나무 배. 구름 돛, 날개 풍차, 뒤 프로펠러, 배 밑 물뿌리개
    const wood = mat(0xa8743f, mats), woodD = mat(0x6b4426, mats), plank = mat(0xd2a46a, mats);
    const gold = mat(0xf0c75a, mats), sky = mat(0x5bb6ec, mats), skyD = mat(0x2f7fbf, mats);
    const cloudA = mat(0xffffff, mats), cloudB = mat(0xdbe6f2, mats), glow = mat(0x8ff0ff, mats);
    const soil = mat(0x6a4a2e, mats), leaf = mat(0x58c04a, mats), red = mat(0xe8564a, mats);
    const ball = (parent, r, m, x, y, z, sx = 1, sy = 1, sz = 1) => {
      const o = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 7), m);
      o.position.set(x, y, z); o.scale.set(sx, sy, sz); parent.add(o); return o;
    };
    // 배 밑 구름: 천천히 돈다
    const clouds = new THREE.Group();
    clouds.position.set(0, 0.32, 0.05);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2, r = 0.78 + (i % 2) * 0.18;
      ball(clouds, 0.34 + (i % 3) * 0.05, i % 2 ? cloudB : cloudA, Math.cos(a) * r * 0.85, (i % 3) * 0.04, Math.sin(a) * r * 1.25, 1, 0.7, 1);
    }
    ball(clouds, 0.55, cloudB, 0, -0.05, 0, 1.2, 0.55, 1.6);
    root.add(clouds);
    spin.push({ o: clouds, axis: 'y', k: 0.5 });
    // 배 몸통: 아래로 갈수록 좁은 나무 배 (뱃머리는 앞 -z로 뾰족)
    box(root, 0.7, 0.16, 1.9, woodD, 0, 0.5, 0.05); // 용골
    box(root, 1.0, 0.16, 2.1, wood, 0, 0.62, 0.05);
    box(root, 1.24, 0.18, 2.2, wood, 0, 0.77, 0.08);
    for (const [w, y, z, l] of [[0.72, 0.62, -1.05, 0.42], [0.86, 0.77, -1.1, 0.5], [0.5, 0.62, -1.3, 0.3], [0.56, 0.77, -1.38, 0.36]]) box(root, w, y === 0.62 ? 0.16 : 0.18, l, wood, 0, y, z);
    box(root, 0.08, 0.08, 0.8, woodD, 0, 0.98, -1.75).rotation.x = 0.35; // 뱃머리 막대 (앞으로 비스듬히)
    box(root, 0.12, 0.12, 0.12, gold, 0, 1.12, -2.12);
    box(root, 1.16, 0.04, 2.1, plank, 0, 0.87, 0.08); // 갑판
    for (let i = -4; i <= 4; i++) box(root, 1.17, 0.012, 0.02, woodD, 0, 0.895, 0.08 + i * 0.23);
    // 금빛 뱃전과 난간
    for (const s of [-1, 1]) {
      box(root, 0.07, 0.08, 2.24, gold, s * 0.62, 0.88, 0.08);
      box(root, 0.05, 0.05, 1.7, woodD, s * 0.6, 1.08, 0.2);
      for (const z of [-0.6, -0.1, 0.4, 0.9]) box(root, 0.04, 0.2, 0.04, woodD, s * 0.6, 0.98, z);
    }
    box(root, 1.28, 0.06, 0.06, gold, 0, 0.88, 1.19); // 고물
    // 갑판의 작은 밭 (뒤)
    box(root, 0.9, 0.16, 0.42, woodD, 0, 0.95, 0.88);
    box(root, 0.82, 0.04, 0.34, soil, 0, 1.03, 0.88);
    for (const x of [-0.28, 0, 0.28]) { box(root, 0.06, 0.14, 0.06, leaf, x, 1.11, 0.88); box(root, 0.16, 0.04, 0.06, leaf, x, 1.17, 0.88); }
    box(root, 0.08, 0.08, 0.08, red, 0.28, 1.2, 0.9);
    // 앉는 자리 (윗면이 엉덩이 높이)
    box(root, 0.5, 0.08, 0.4, seatM, 0, 0.91, 0.15);
    box(root, 0.5, 0.36, 0.06, seatM, 0, 1.1, 0.38);
    // 앞 갑판: 조종대와 등불
    box(root, 0.06, 0.34, 0.06, woodD, 0, 1.05, -0.4);
    const helm = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.025, 6, 12), gold);
    helm.position.set(0, 1.24, -0.38); root.add(helm);
    box(root, 0.04, 0.3, 0.04, woodD, 0, 1.24, -0.38); box(root, 0.3, 0.04, 0.04, woodD, 0, 1.24, -0.38);
    box(root, 0.05, 0.5, 0.05, woodD, 0, 1.15, -1.25);
    box(root, 0.16, 0.18, 0.16, glow, 0, 1.45, -1.25);
    box(root, 0.2, 0.04, 0.2, gold, 0, 1.56, -1.25);
    // 돛대와 구름 돛 (사람 뒤가 아니라 앞쪽에 낮게: 뒤에서 보는 눈을 가리지 않게)
    box(root, 0.07, 1.25, 0.07, woodD, 0, 1.5, -0.85);
    box(root, 0.9, 0.04, 0.04, woodD, 0, 2.0, -0.85);
    const sail = new THREE.Group();
    sail.position.set(0, 1.64, -0.85); sail.scale.set(1.25, 1.2, 1.4);
    for (const [x, y, r] of [[-0.3, 0.1, 0.22], [0, 0.18, 0.28], [0.3, 0.1, 0.22], [-0.16, -0.12, 0.22], [0.16, -0.12, 0.22]]) ball(sail, r, cloudA, x, y, 0, 1, 1, 0.35);
    root.add(sail);
    // 깃발
    box(root, 0.3, 0.16, 0.02, sky, 0.15, 2.05, -0.85);
    // 양 날개 + 날개 끝 풍차
    for (const s of [-1, 1]) {
      const wing = box(root, 0.7, 0.05, 0.46, sky, s * 0.96, 0.78, 0.15);
      wing.rotation.z = s * 0.12;
      box(root, 0.7, 0.03, 0.08, skyD, s * 0.96, 0.79, -0.08).rotation.z = s * 0.12;
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.44, 10), white2(mats));
      pod.rotation.x = Math.PI / 2; pod.position.set(s * 1.32, 0.86, 0.12); root.add(pod);
      box(root, 0.08, 0.08, 0.06, glow, s * 1.32, 0.86, 0.36);
      const fan = new THREE.Group();
      fan.position.set(s * 1.32, 0.86, -0.13);
      box(fan, 0.48, 0.07, 0.02, gold, 0, 0, 0);
      box(fan, 0.07, 0.48, 0.02, gold, 0, 0, 0);
      box(fan, 0.08, 0.08, 0.05, woodD, 0, 0, 0);
      root.add(fan);
      spin.push({ o: fan, axis: 'z', k: 14 * s });
    }
    // 고물의 큰 프로펠러와 꼬리 날개
    box(root, 0.08, 0.08, 0.3, woodD, 0, 0.78, 1.32);
    const prop = new THREE.Group();
    prop.position.set(0, 0.78, 1.48);
    box(prop, 0.95, 0.12, 0.03, wood, 0, 0, 0);
    box(prop, 0.12, 0.95, 0.03, wood, 0, 0, 0);
    box(prop, 0.15, 0.15, 0.08, gold, 0, 0, 0);
    root.add(prop);
    spin.push({ o: prop, axis: 'z', k: 12 });
    box(root, 0.04, 0.4, 0.34, sky, 0, 1.1, 1.08);
    // 배 밑 물뿌리개: 빛나는 꼭지 줄
    box(root, 1.5, 0.05, 0.05, mat(0x70767e, mats), 0, 0.46, 0.55);
    for (let i = -3; i <= 3; i++) box(root, 0.07, 0.07, 0.07, glow, i * 0.22, 0.41, 0.55);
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
