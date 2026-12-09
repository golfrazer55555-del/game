// 낚시 그림: 찌, 낚싯줄, 입질 표시(!)
import * as THREE from 'three';

function boxMesh(w, h, d, color, y = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color }));
  m.position.y = y;
  return m;
}
function bangSprite() {
  const c = document.createElement('canvas');
  c.width = 16; c.height = 32;
  const x = c.getContext('2d');
  x.fillStyle = '#2a1e14'; x.fillRect(4, 1, 8, 22); x.fillRect(4, 25, 8, 6);
  x.fillStyle = '#ffd23c'; x.fillRect(6, 3, 4, 18); x.fillRect(6, 27, 4, 2);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(0.32, 0.64, 1);
  s.renderOrder = 10;
  return s;
}

export class FishView {
  constructor(scene) {
    this.scene = scene;
    this.bob = new THREE.Group();
    this.bob.add(boxMesh(0.16, 0.1, 0.16, 0xf4f2ec, -0.02), boxMesh(0.16, 0.1, 0.16, 0xe03a30, 0.08), boxMesh(0.04, 0.14, 0.04, 0x2a2a2e, 0.18));
    this.bang = bangSprite();
    this.bang.position.y = 0.75;
    this.bob.add(this.bang);
    this.bob.visible = false;
    this.lineGeo = new THREE.BufferGeometry();
    this.linePos = new Float32Array(3 * 12);
    this.lineGeo.setAttribute('position', new THREE.BufferAttribute(this.linePos, 3));
    this.line = new THREE.Line(this.lineGeo, new THREE.LineBasicMaterial({ color: 0xf0f0f0, transparent: true, opacity: 0.85 }));
    this.line.frustumCulled = false;
    this.line.visible = false;
    scene.add(this.bob, this.line);
  }
  // f: { from:[x,y,z] 던진 곳, to:[x,y,z] 물 위, fly:0~1 날아가는 정도, state, t }
  update(f, tip, time) {
    if (!f) { this.bob.visible = false; this.line.visible = false; return; }
    const k = Math.min(1, f.fly);
    // 날아가는 동안은 포물선
    const x = f.from[0] + (f.to[0] - f.from[0]) * k, z = f.from[2] + (f.to[2] - f.from[2]) * k;
    let y = f.from[1] + (f.to[1] - f.from[1]) * k + Math.sin(k * Math.PI) * 1.6;
    if (k >= 1) y = f.to[1] + Math.sin(time * 2.4) * 0.025 + (f.state === 'bite' ? -0.12 + Math.sin(time * 30) * 0.05 : 0);
    this.bob.position.set(x, y, z);
    this.bob.visible = true;
    this.bang.visible = f.state === 'bite';
    // 줄: 끝에서 찌까지 살짝 처진 곡선
    const n = 12, sag = k >= 1 ? 0.6 : 0.1;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      this.linePos[i * 3] = tip[0] + (x - tip[0]) * u;
      this.linePos[i * 3 + 1] = tip[1] + (y + 0.14 - tip[1]) * u - Math.sin(u * Math.PI) * sag;
      this.linePos[i * 3 + 2] = tip[2] + (z - tip[2]) * u;
    }
    this.lineGeo.attributes.position.needsUpdate = true;
    this.line.visible = true;
  }
  hide() { this.bob.visible = false; this.line.visible = false; }
}
