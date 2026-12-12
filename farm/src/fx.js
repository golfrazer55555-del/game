// 파티클: 하트, 반짝이, 블록 부스러기
import * as THREE from 'three';

function spriteTex(draw) {
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const g = c.getContext('2d');
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const HEART = ['..XX..XX..', '.XXXXXXXX.', 'XXXXXXXXXX', 'XXXXXXXXXX', '.XXXXXXXX.', '..XXXXXX..', '...XXXX...', '....XX....'];

export class FX {
  constructor(scene) {
    this.scene = scene;
    const heart = spriteTex((g) => { HEART.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === 'X') { g.fillStyle = y < 2 && x < 4 ? '#ff9ab4' : '#e8436a'; g.fillRect(x + 3, y + 4, 1, 1); } })); });
    const spark = spriteTex((g) => { g.fillStyle = '#fff6b0'; g.fillRect(7, 2, 2, 12); g.fillRect(2, 7, 12, 2); g.fillStyle = '#ffd84a'; g.fillRect(6, 6, 4, 4); });
    const drop = spriteTex((g) => { g.fillStyle = '#7ec4ff'; g.fillRect(6, 4, 4, 8); g.fillRect(5, 7, 6, 4); g.fillStyle = '#d6efff'; g.fillRect(6, 6, 1, 2); });
    const petal = spriteTex((g) => { g.fillStyle = '#f8b4cc'; g.fillRect(5, 5, 6, 5); g.fillRect(6, 4, 4, 7); g.fillStyle = '#ffe0ea'; g.fillRect(6, 5, 2, 2); });
    this.mats = {
      petal: new THREE.SpriteMaterial({ map: petal, depthWrite: false }),
      heart: new THREE.SpriteMaterial({ map: heart, depthWrite: false }),
      spark: new THREE.SpriteMaterial({ map: spark, depthWrite: false }),
      drop: new THREE.SpriteMaterial({ map: drop, depthWrite: false }),
    };
    this.sprites = [];
    // 부스러기: 인스턴스 상자
    const N = 160;
    this.deb = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), new THREE.MeshBasicMaterial(), N);
    this.deb.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.deb.frustumCulled = false;
    this.deb.count = 0;
    this.debs = [];
    this.debN = N;
    scene.add(this.deb);
    this.tmp = new THREE.Object3D();
  }

  sprite(kind, x, y, z, vy, life, size = 0.35, spread = 0.4) {
    if (this.sprites.length > 90) return;
    const s = new THREE.Sprite(this.mats[kind]);
    s.position.set(x + (Math.random() - 0.5) * spread, y, z + (Math.random() - 0.5) * spread);
    s.scale.setScalar(size);
    this.scene.add(s);
    this.sprites.push({ s, vy, life, max: life, size, vx: (Math.random() - 0.5) * 0.4, vz: (Math.random() - 0.5) * 0.4, g: kind === 'drop' ? -9 : kind === 'petal' ? -0.3 : 0 });
  }

  hearts(a, n) {
    const top = a.pos[1] + a.body.h + 0.2;
    for (let i = 0; i < n; i++) this.sprite('heart', a.pos[0], top + Math.random() * 0.3, a.pos[2], 0.8 + Math.random() * 0.5, 1.3);
  }
  sparkle(x, y, z, n = 6) { for (let i = 0; i < n; i++) this.sprite('spark', x, y + Math.random() * 0.6, z, 0.5 + Math.random(), 1, 0.3, 0.9); }
  water(x, y, z) { for (let i = 0; i < 10; i++) this.sprite('drop', x, y + 0.8, z, 1 + Math.random(), 0.6, 0.18, 1.6); }

  burst(x, y, z, color, n = 10) {
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      if (this.debs.length >= this.debN) this.debs.shift();
      this.debs.push({ p: [x + Math.random(), y + Math.random(), z + Math.random()], v: [(Math.random() - 0.5) * 3, Math.random() * 4, (Math.random() - 0.5) * 3], life: 0.6 + Math.random() * 0.4, c: c.clone().multiplyScalar(0.75 + Math.random() * 0.4) });
    }
  }

  update(dt) {
    for (let i = this.sprites.length - 1; i >= 0; i--) {
      const p = this.sprites[i];
      p.life -= dt;
      p.vy += p.g * dt;
      p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt; p.s.position.z += p.vz * dt;
      p.s.scale.setScalar(p.size * Math.min(1, p.life / (p.max * 0.4)));
      if (p.life <= 0) { this.scene.remove(p.s); this.sprites.splice(i, 1); }
    }
    let n = 0;
    for (let i = this.debs.length - 1; i >= 0; i--) {
      const d = this.debs[i];
      d.life -= dt;
      if (d.life <= 0) { this.debs.splice(i, 1); continue; }
      d.v[1] -= 18 * dt;
      d.p[0] += d.v[0] * dt; d.p[1] += d.v[1] * dt; d.p[2] += d.v[2] * dt;
    }
    for (const d of this.debs) {
      this.tmp.position.set(d.p[0], d.p[1], d.p[2]);
      this.tmp.scale.setScalar(Math.min(1, d.life * 2));
      this.tmp.updateMatrix();
      this.deb.setMatrixAt(n, this.tmp.matrix);
      this.deb.setColorAt(n, d.c);
      n++;
    }
    this.deb.count = n;
    this.deb.instanceMatrix.needsUpdate = true;
    if (this.deb.instanceColor) this.deb.instanceColor.needsUpdate = true;
  }
}

// 비: 카메라 둘레 상자 안의 빗줄기 (세계에 고정, 지붕 아래에는 내리지 않는다)
export class Rain {
  constructor(scene) {
    const N = 900;
    this.N = N; this.W = 44; this.H = 26;
    this.drops = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { this.drops[i * 3] = Math.random() * this.W; this.drops[i * 3 + 1] = Math.random() * this.H; this.drops[i * 3 + 2] = Math.random() * this.W; }
    this.pos = new Float32Array(N * 6);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mat = new THREE.LineBasicMaterial({ color: 0xc8d8f0, transparent: true, opacity: 0, depthWrite: false });
    this.mesh = new THREE.LineSegments(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.tops = new Map(); this.topsT = 0;
    this.snow = false; // 0.20: 겨울에는 눈 (천천히 흩날린다)
  }
  setSnow(on) { if (this.snow === on) return; this.snow = on; this.mat.color.setHex(on ? 0xffffff : 0xc8d8f0); }
  // 지붕 높이 (자주 다시 재지 않는다)
  roof(world, x, z) {
    const k = x * 4096 + z;
    let v = this.tops.get(k);
    if (v === undefined) { v = world.topY(x, z); this.tops.set(k, v); }
    return v;
  }
  update(dt, cam, amt, world) {
    const on = amt > 0.02;
    this.mesh.visible = on;
    if (!on) return;
    this.mat.opacity = (this.snow ? 0.95 : 0.5) * amt;
    const sp = this.snow ? 2.4 : 20, len = this.snow ? 0.09 : 0.55, t = performance.now() / 1000;
    this.topsT -= dt;
    if (this.topsT <= 0) { this.topsT = 1; this.tops.clear(); }
    const n = Math.floor(this.N * Math.min(1, amt * 1.2));
    const { W, H, drops, pos } = this;
    const base = cam.y - 10;
    for (let i = 0; i < n; i++) {
      let y = drops[i * 3 + 1] - dt * sp;
      if (y < 0) y += H;
      drops[i * 3 + 1] = y;
      const x = cam.x + ((((drops[i * 3] - cam.x) % W) + W * 1.5) % W) - W / 2 + (this.snow ? Math.sin(t * 0.8 + i) * 0.4 : 0);
      const z = cam.z + ((((drops[i * 3 + 2] - cam.z) % W) + W * 1.5) % W) - W / 2;
      const yy = base + y;
      const o = i * 6;
      if (world && yy < this.roof(world, Math.floor(x), Math.floor(z)) + 1) { pos[o] = pos[o + 3] = x; pos[o + 1] = pos[o + 4] = -999; pos[o + 2] = pos[o + 5] = z; continue; }
      pos[o] = x; pos[o + 1] = yy; pos[o + 2] = z;
      pos[o + 3] = x + (this.snow ? 0.07 : 0.04); pos[o + 4] = yy + len; pos[o + 5] = z;
    }
    this.mesh.geometry.setDrawRange(0, n * 2);
    this.mesh.geometry.attributes.position.needsUpdate = true;
  }
}
