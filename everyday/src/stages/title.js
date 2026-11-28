// 타이틀 뒤에 둥둥 떠다니는 일상 물건들
import * as THREE from 'three';
import { canvasTexture, fitFov, FONT, roundRect } from '../engine/util.js';
import { makeMug, makeToothbrush, makeSneaker, makePhone, M, mesh, rbox } from '../engine/props.js';

export class TitleScene {
  constructor(game) {
    this.scene = new THREE.Scene();
    this.scene.environment = game.envMap;
    this.scene.environmentIntensity = 0.7;
    this.scene.background = canvasTexture(16, 512, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#ffb38a'); gr.addColorStop(0.55, '#ff8f8f'); gr.addColorStop(1, '#6f6bd8');
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
    });
    this.camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.05, 50);
    this.camera.position.set(0, 0, 2.4);
    this.t = 0;
    const sun = new THREE.DirectionalLight(0xfff1dd, 2.2);
    sun.position.set(1, 2, 2);
    this.scene.add(sun, new THREE.HemisphereLight(0xffe8f0, 0x5a4aa0, 1.2));

    const phoneTex = canvasTexture(256, 512, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3b3f8f'); gr.addColorStop(1, '#ff9a7a');
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = `92px ${FONT}`; c.fillText('7:00', w / 2, 170);
      c.font = `30px ${FONT}`; c.fillText('알람', w / 2, 220);
      c.fillStyle = '#ffb648'; roundRect(c, 24, 330, w - 48, 90, 40); c.fill();
      c.fillStyle = '#1d2340'; c.font = `40px ${FONT}`; c.fillText('다시 알림', w / 2, 390);
    });
    const items = [];
    const phone = makePhone(phoneTex); phone.scale.setScalar(2.6); items.push([phone, -0.85, 0.32, 0]);
    const mug = makeMug(); mug.scale.setScalar(3.2); items.push([mug, 0.82, 0.3, 0.1]);
    const brush = makeToothbrush(); brush.scale.setScalar(2.6); items.push([brush, -0.7, -0.42, 0.2]);
    const shoe = makeSneaker(); shoe.scale.setScalar(1.7); items.push([shoe, 0.75, -0.45, 0]);
    // 도어락
    const lock = new THREE.Group();
    const body = mesh(rbox(0.09, 0.2, 0.03, 0.012), M(0x2a2d36, { rough: 0.3, metal: 0.6 }));
    lock.add(body);
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.12), new THREE.MeshBasicMaterial({ toneMapped: false, map: canvasTexture(128, 220, (c, w, h) => {
      c.fillStyle = '#0d1020'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#7fd8ff'; c.font = `30px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      const k = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
      k.forEach((s, i) => c.fillText(s, 22 + (i % 3) * 42, 30 + Math.floor(i / 3) * 52));
    }) }));
    pad.position.set(0, 0.01, 0.0155); lock.add(pad);
    lock.scale.setScalar(2.2);
    items.push([lock, 0.02, -0.62, -0.2]);
    this.items = items.map(([o, x, y, z], i) => {
      o.position.set(x, y, z);
      this.scene.add(o);
      return { o, x, y, z, ph: i * 1.7, sp: 0.4 + i * 0.07 };
    });
    // 반짝이 먼지
    const n = 120, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 4; pos[i * 3 + 1] = (Math.random() - 0.5) * 2.4; pos[i * 3 + 2] = (Math.random() - 0.5) * 1.5; }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xfff4d0, size: 0.012, transparent: true, opacity: 0.8 }));
    this.scene.add(this.dust);
    this.resize(innerWidth / innerHeight);
  }

  resize(aspect) {
    this.camera.aspect = aspect;
    fitFov(this.camera, 40);
  }

  update(dt) {
    this.t += dt;
    for (const it of this.items) {
      it.o.position.y = it.y + Math.sin(this.t * it.sp * 2 + it.ph) * 0.04;
      it.o.rotation.y = Math.sin(this.t * it.sp + it.ph) * 0.6 + this.t * 0.15;
      it.o.rotation.x = Math.sin(this.t * it.sp * 0.7 + it.ph) * 0.3 + 0.3;
      it.o.rotation.z = Math.sin(this.t * it.sp * 0.5 + it.ph * 2) * 0.2;
    }
    this.dust.rotation.y = this.t * 0.02;
    this.dust.position.y = Math.sin(this.t * 0.3) * 0.05;
  }
}
