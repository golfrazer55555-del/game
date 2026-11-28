// 수학·보간·노이즈 같은 작은 도구들
import * as THREE from 'three';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp((v - a) / (b - a), 0, 1);
export const smoothstep = (a, b, v) => { const t = invLerp(a, b, v); return t * t * (3 - 2 * t); };
/** 프레임 속도와 상관없이 일정하게 따라가는 지수 감쇠 보간 */
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const choice = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const sign = (v) => (v < 0 ? -1 : 1);
export const TAU = Math.PI * 2;
export const deg = (d) => (d * Math.PI) / 180;

export function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr;
}

export const easeOutBack = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/** 1차원 값 노이즈 (부드러운 흔들림용). seed 마다 다른 곡선 */
export class Noise1 {
  constructor(seed = Math.random() * 1000) {
    this.p = new Float32Array(256);
    let s = Math.floor(seed * 9301 + 49297) % 233280;
    for (let i = 0; i < 256; i++) { s = (s * 9301 + 49297) % 233280; this.p[i] = (s / 233280) * 2 - 1; }
  }
  at(x) {
    const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
    return lerp(this.p[i & 255], this.p[(i + 1) & 255], u);
  }
  /** 여러 옥타브를 섞은 노이즈, 대략 -1..1 */
  fbm(x, oct = 3) {
    let a = 0.5, s = 0, n = 0;
    for (let o = 0; o < oct; o++) { s += this.at(x) * a; n += a; x *= 2.03; a *= 0.5; }
    return s / n;
  }
}

/** 2차 스프링: 목표값을 출렁이며 따라간다 (f: 진동수 Hz, z: 감쇠비) */
export class Spring {
  constructor(value = 0, f = 3, z = 0.5) { this.x = value; this.v = 0; this.f = f; this.z = z; }
  update(target, dt) {
    const w = TAU * this.f;
    const a = w * w * (target - this.x) - 2 * this.z * w * this.v;
    this.v += a * dt; this.x += this.v * dt;
    return this.x;
  }
}

/** Vector3 스프링 */
export class Spring3 {
  constructor(v = new THREE.Vector3(), f = 3, z = 0.5) { this.x = v.clone(); this.v = new THREE.Vector3(); this.f = f; this.z = z; this._a = new THREE.Vector3(); }
  update(target, dt) {
    const w = TAU * this.f;
    this._a.subVectors(target, this.x).multiplyScalar(w * w).addScaledVector(this.v, -2 * this.z * w);
    this.v.addScaledVector(this._a, dt); this.x.addScaledVector(this.v, dt);
    return this.x;
  }
}

/** 화면 비율이 16:9 보다 좁아져도 가로 시야가 유지되도록 세로 FOV 를 넓힌다 */
export function fitFov(camera, baseFov, refAspect = 16 / 9) {
  const aspect = camera.aspect;
  if (aspect >= refAspect) { camera.fov = baseFov; }
  else {
    const h = 2 * Math.atan(Math.tan(deg(baseFov) / 2) * refAspect);
    camera.fov = clamp((2 * Math.atan(Math.tan(h / 2) / aspect) * 180) / Math.PI, baseFov, 100);
  }
  camera.updateProjectionMatrix();
}

/** 광선을 평면에 투영 (평면: 법선 n, 점 p) */
const _ray = new THREE.Raycaster();
const _plane = new THREE.Plane();
export function aimOnPlane(camera, ndc, normal, point, out = new THREE.Vector3()) {
  _ray.setFromCamera(ndc, camera);
  _plane.setFromNormalAndCoplanarPoint(normal, point);
  const hit = _ray.ray.intersectPlane(_plane, out);
  if (!hit) out.copy(point);
  return out;
}

export function fmtTime(s) {
  if (!isFinite(s)) return '--';
  if (s < 60) return s.toFixed(1) + '초';
  const m = Math.floor(s / 60), r = s - m * 60;
  return `${m}분 ${r.toFixed(0)}초`;
}

/** 캔버스 텍스처 만들기 도우미 */
export function canvasTexture(w, h, draw, opts = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opts.repeat[0], opts.repeat[1]); }
  t.userData.canvas = c; t.userData.ctx = g;
  return t;
}

export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export const FONT = "'Jua', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";

/** 씬 안의 지오메트리·재질·텍스처를 모두 해제 */
export function disposeScene(root) {
  const mats = new Set(), geos = new Set(), texs = new Set();
  root.traverse((o) => {
    if (o.geometry) geos.add(o.geometry);
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => mats.add(m));
    if (o.dispose && o.isReflector) o.dispose();
    if (o.shadow && o.shadow.map) o.shadow.map.dispose();
  });
  mats.forEach((m) => {
    for (const k in m) { const v = m[k]; if (v && v.isTexture && !v.userData.shared) texs.add(v); }
    m.dispose();
  });
  geos.forEach((g) => g.dispose());
  texs.forEach((t) => t.dispose());
}
