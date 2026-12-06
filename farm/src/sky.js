// 하늘: 낮과 밤, 해와 달, 구름 바다
import * as THREE from 'three';
import { clamp, rng } from './util.js';

const NIGHT = new THREE.Color(0x0c1430), DAWN = new THREE.Color(0xf2a27a), DAY = new THREE.Color(0x8fcdf6);
const GREY = new THREE.Color(0x8a96a6);

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.color = new THREE.Color();
    scene.background = this.color;
    scene.fog = new THREE.Fog(this.color, 40, 110);

    this.hemi = new THREE.HemisphereLight(0xdfefff, 0x6a5a40, 1.1);
    this.sun = new THREE.DirectionalLight(0xfff2d8, 1.4);
    scene.add(this.hemi, this.sun, this.sun.target);

    const sq = (c, s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ color: c, fog: false, depthWrite: false })); m.renderOrder = -1; return m; };
    this.sunMesh = sq(0xfff3b0, 14);
    this.moonMesh = sq(0xe8eef8, 9);
    scene.add(this.sunMesh, this.moonMesh);

    // 섬 아래 구름 바다 + 위쪽 뭉게구름
    this.clouds = new THREE.Group();
    const r = rng(77);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
    const geo = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 70; i++) {
      const m = new THREE.Mesh(geo, mat);
      const low = i < 45;
      m.scale.set(8 + r() * 16, low ? 2 + r() * 2 : 1.5, 6 + r() * 12);
      m.position.set(-40 + r() * 210, low ? 6 + r() * 6 : 50 + r() * 6, -40 + r() * 210);
      this.clouds.add(m);
    }
    scene.add(this.clouds);
    this.daylight = 1;
  }

  // tod: 0~1 (0.5 = 정오)
  update(tod, camPos, dt, rain = 0) {
    const a = (tod - 0.25) * Math.PI * 2;
    const h = Math.sin(a);
    this.daylight = clamp(0.22 + 0.78 * smooth(-0.12, 0.3, h), 0.22, 1) * (1 - 0.28 * rain);
    const dawn = clamp(1 - Math.abs(h) / 0.3, 0, 1) * (h > -0.25 ? 1 : 0);
    this.color.copy(NIGHT).lerp(DAY, smooth(-0.2, 0.35, h)).lerp(DAWN, dawn * 0.55 * (1 - rain));
    // 비: 잿빛 하늘, 가까운 안개
    if (rain > 0) { GREY.setScalar(0.58 * this.daylight + 0.05); this.color.lerp(GREY, rain * 0.75); }
    this.scene.fog.color.copy(this.color);
    this.scene.fog.near = 40 - 22 * rain; this.scene.fog.far = 110 - 40 * rain;
    const dir = new THREE.Vector3(Math.cos(a), h, 0.35).normalize();
    this.sunMesh.position.copy(camPos).addScaledVector(dir, 120);
    this.sunMesh.lookAt(camPos);
    this.moonMesh.position.copy(camPos).addScaledVector(dir, -120);
    this.moonMesh.lookAt(camPos);
    this.sunMesh.visible = this.moonMesh.visible = rain < 0.6;
    this.sun.position.copy(dir).multiplyScalar(50).add(new THREE.Vector3(64, 30, 64));
    this.sun.target.position.set(64, 30, 64);
    this.sun.intensity = 1.5 * smooth(-0.05, 0.25, h) * (1 - 0.6 * rain);
    this.hemi.intensity = 0.35 + 0.85 * this.daylight;
    for (const c of this.clouds.children) {
      c.position.x += dt * 0.6;
      if (c.position.x > 170) c.position.x -= 210;
    }
    this.clouds.children[0].material.color.setScalar((0.35 + 0.65 * this.daylight) * (1 - 0.35 * rain));
  }
}

function smooth(e0, e1, x) { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }
