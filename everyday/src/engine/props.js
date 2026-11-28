// 여러 스테이지에서 같이 쓰는 소품·재질
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons';
import { canvasTexture, roundRect, FONT } from './util.js';

export function M(color, o = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.6, metalness: o.metal ?? 0, ...o.extra });
}

export const SKIN = 0xf3c6a5;

export function rbox(w, h, d, r = 0.01, seg = 3) { return new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2)); }

export function mesh(geo, mat, { cast = true, recv = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast; m.receiveShadow = recv;
  return m;
}

/** 캡슐을 두 점 사이에 놓기 */
const _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();
export function placeBetween(obj, a, b, radius = null) {
  _d.subVectors(b, a);
  const len = _d.length();
  obj.position.addVectors(a, b).multiplyScalar(0.5);
  if (len > 1e-6) obj.quaternion.setFromUnitVectors(_up, _d.multiplyScalar(1 / len));
  obj.scale.set(radius ?? obj.scale.x, len, radius ?? obj.scale.z);
}

/** 손가락 하나 편 손. 손끝이 원점, 손목 쪽이 +Y */
export function makePointingHand(skin = SKIN) {
  const g = new THREE.Group();
  const mat = M(skin, { rough: 0.55 });
  const finger = mesh(new THREE.CapsuleGeometry(0.0105, 0.048, 4, 10), mat);
  finger.position.set(0, 0.034, 0);
  g.add(finger);
  const palm = mesh(new THREE.SphereGeometry(1, 20, 14), mat);
  palm.scale.set(0.037, 0.05, 0.024);
  palm.position.set(0.006, 0.098, 0.004);
  g.add(palm);
  for (let i = 0; i < 3; i++) {
    const f = mesh(new THREE.CapsuleGeometry(0.0098, 0.022, 4, 8), mat);
    f.position.set(0.012 + i * 0.0002, 0.062 + i * 0.004, 0.014 - i * 0.001);
    f.position.x = -0.006 + i * 0.016;
    f.rotation.x = 1.25;
    f.position.z = 0.018;
    g.add(f);
  }
  const thumb = mesh(new THREE.CapsuleGeometry(0.011, 0.03, 4, 8), mat);
  thumb.position.set(-0.03, 0.085, 0.01); thumb.rotation.z = -0.7; thumb.rotation.x = 0.4;
  g.add(thumb);
  const nail = mesh(new THREE.SphereGeometry(0.0075, 10, 6), M(0xf7dccb, { rough: 0.25 }));
  nail.scale.set(1, 1.2, 0.4); nail.position.set(0, 0.008, -0.009);
  g.add(nail);
  g.userData.mat = mat;
  return g;
}

/** 무언가를 쥔 주먹. 쥔 막대는 로컬 X 축 방향 */
export function makeGripHand(skin = SKIN) {
  const g = new THREE.Group();
  const mat = M(skin, { rough: 0.55 });
  const palm = mesh(new THREE.SphereGeometry(1, 20, 14), mat);
  palm.scale.set(0.045, 0.04, 0.03);
  palm.position.set(0, 0.0, 0.03);
  g.add(palm);
  for (let i = 0; i < 4; i++) {
    const f = mesh(new THREE.TorusGeometry(0.019, 0.0095, 8, 14, Math.PI * 1.15), mat);
    f.position.set(-0.027 + i * 0.018, 0, 0);
    f.rotation.y = Math.PI / 2; f.rotation.z = Math.PI * 0.95;
    g.add(f);
  }
  const thumb = mesh(new THREE.CapsuleGeometry(0.011, 0.03, 4, 8), mat);
  thumb.position.set(0.03, 0.018, -0.005); thumb.rotation.z = 1.3;
  g.add(thumb);
  const wrist = mesh(new THREE.CapsuleGeometry(0.03, 0.08, 4, 12), mat);
  wrist.position.set(0.0, -0.01, 0.085); wrist.rotation.x = Math.PI / 2;
  g.add(wrist);
  g.userData.mat = mat;
  return g;
}

export function makeMug(text = '월요일 싫어', color = 0xffffff) {
  const g = new THREE.Group();
  const outer = new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(0.043, 0), new THREE.Vector2(0.045, 0.004), new THREE.Vector2(0.046, 0.094), new THREE.Vector2(0.044, 0.097), new THREE.Vector2(0.040, 0.095), new THREE.Vector2(0.040, 0.008), new THREE.Vector2(0, 0.008)], 40);
  const body = mesh(outer, new THREE.MeshStandardMaterial({ color, roughness: 0.25 }));
  g.add(body);
  // 글씨 띠 (앞쪽 반 바퀴)
  const tex = canvasTexture(512, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#e5484d'; c.font = `58px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, w / 2, h * 0.56);
  });
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.0464, 0.0464, 0.05, 40, 1, true, -Math.PI * 0.5, Math.PI),
    new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -1 }));
  label.position.y = 0.05;
  g.add(label);
  g.userData.label = label;
  const handle = mesh(new THREE.TorusGeometry(0.026, 0.007, 10, 24, Math.PI * 1.2), M(color, { rough: 0.25 }));
  handle.position.set(0.046, 0.05, 0); handle.rotation.z = -Math.PI * 0.6;
  g.add(handle);
  return g;
}

export function makeToothbrush(color = 0x4d8cf5) {
  const g = new THREE.Group();
  const handle = mesh(new THREE.CapsuleGeometry(0.0075, 0.17, 4, 10), new THREE.MeshStandardMaterial({ color, roughness: 0.2, transparent: true, opacity: 0.85 }));
  handle.rotation.z = Math.PI / 2; handle.position.x = -0.1;
  g.add(handle);
  const head = mesh(rbox(0.075, 0.012, 0.024, 0.005), M(color, { rough: 0.3 }));
  head.position.set(0.0, 0, 0);
  g.add(head);
  // 칫솔모
  const bristle = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.016, 6), M(0xf4f7ff, { rough: 0.7 }), 3 * 12);
  const m4 = new THREE.Matrix4();
  let k = 0;
  for (let i = 0; i < 12; i++) for (let j = 0; j < 3; j++) {
    m4.makeTranslation(-0.031 + i * 0.0056, 0.013, -0.007 + j * 0.007);
    bristle.setMatrixAt(k++, m4);
  }
  bristle.castShadow = true;
  g.add(bristle);
  const tip = mesh(rbox(0.012, 0.016, 0.022, 0.004), M(0x7fe0c8, { rough: 0.6 }));
  tip.position.set(0.032, 0.013, 0);
  g.add(tip);
  return g;
}

export function makeSneaker(color = 0xff7a59) {
  const g = new THREE.Group();
  const sole = mesh(rbox(0.28, 0.035, 0.1, 0.017), M(0xffffff, { rough: 0.8 }));
  sole.position.y = 0.017;
  g.add(sole);
  const upper = mesh(new THREE.SphereGeometry(1, 22, 14), M(color, { rough: 0.7 }));
  upper.scale.set(0.135, 0.06, 0.048); upper.position.set(-0.01, 0.045, 0);
  g.add(upper);
  const toe = mesh(new THREE.SphereGeometry(1, 16, 10), M(0xffffff, { rough: 0.8 }));
  toe.scale.set(0.05, 0.035, 0.045); toe.position.set(0.1, 0.04, 0);
  g.add(toe);
  const collar = mesh(new THREE.TorusGeometry(0.035, 0.012, 8, 18), M(0x1d2340, { rough: 0.8 }));
  collar.rotation.x = Math.PI / 2; collar.position.set(-0.06, 0.09, 0);
  g.add(collar);
  return g;
}

/** 휴대폰. 화면은 넘겨 준 텍스처 (세로형) */
export function makePhone(screenTex, w = 0.075, l = 0.155, h = 0.009) {
  const g = new THREE.Group();
  const body = mesh(rbox(w, h, l, 0.008), M(0x23252b, { rough: 0.35, metal: 0.4 }));
  body.position.y = h / 2;
  g.add(body);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.9, l * 0.92), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
  scr.rotation.x = -Math.PI / 2; scr.position.y = h + 0.0004;
  g.add(scr);
  const cam = mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.001, 12), M(0x0, { rough: 0.1 }));
  cam.position.set(0, h + 0.0005, -l * 0.47);
  g.add(cam);
  g.userData.screen = scr;
  return g;
}

/** 노란 포스트잇 같은 캔버스 글자판 */
export function labelTexture(lines, { w = 512, h = 256, bg = '#ffe17a', fg = '#1d2340', size = 64 } = {}) {
  return canvasTexture(w, h, (c) => {
    c.fillStyle = bg; roundRect(c, 0, 0, w, h, 24); c.fill();
    c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `${size}px ${FONT}`;
    lines.forEach((l, i) => c.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.15));
  });
}
