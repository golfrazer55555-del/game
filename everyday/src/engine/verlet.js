// 버렛 적분 입자 + 거리 제약. 흐물흐물한 팔, 치약 줄, 넘어지는 몸에 쓴다
import * as THREE from 'three';

export class Particle {
  constructor(p, radius = 0.01, invMass = 1) {
    this.p = p.clone();
    this.prev = p.clone();
    this.f = new THREE.Vector3();   // 이번 스텝 가속도
    this.r = radius;
    this.w = invMass;               // 0 이면 고정
    this.alive = true;
    this.tag = 0;
    this.data = null;
  }
  velocity(dt, out = new THREE.Vector3()) { return out.subVectors(this.p, this.prev).divideScalar(dt); }
  setVelocity(v, dt) { this.prev.copy(this.p).addScaledVector(v, -dt); }
  pin(pos) { this.p.copy(pos); this.prev.copy(pos); }
}

export class Link {
  constructor(a, b, rest, k = 1) { this.a = a; this.b = b; this.rest = rest; this.k = k; this.broken = false; this.breakAt = Infinity; }
}

const _d = new THREE.Vector3();

export class Verlet {
  constructor() {
    this.ps = [];
    this.links = [];
    this.gravity = new THREE.Vector3(0, -9.8, 0);
    this.damping = 0.995;   // 스텝마다 속도에 곱함
    this.iterations = 6;
    this.collide = null;    // (particle, dt) => void
    this.onBreak = null;
  }
  add(p) { this.ps.push(p); return p; }
  link(a, b, k = 1, rest = null) { const l = new Link(a, b, rest ?? a.p.distanceTo(b.p), k); this.links.push(l); return l; }

  step(dt) {
    const g = this.gravity, dmp = this.damping, dt2 = dt * dt;
    for (const q of this.ps) {
      if (!q.alive || q.w === 0) { q.f.set(0, 0, 0); continue; }
      const vx = (q.p.x - q.prev.x) * dmp, vy = (q.p.y - q.prev.y) * dmp, vz = (q.p.z - q.prev.z) * dmp;
      q.prev.copy(q.p);
      q.p.x += vx + (g.x + q.f.x) * dt2;
      q.p.y += vy + (g.y + q.f.y) * dt2;
      q.p.z += vz + (g.z + q.f.z) * dt2;
      q.f.set(0, 0, 0);
    }
    for (let it = 0; it < this.iterations; it++) {
      for (const l of this.links) {
        if (l.broken) continue;
        const a = l.a, b = l.b, ws = a.w + b.w;
        if (ws === 0) continue;
        _d.subVectors(b.p, a.p);
        const len = _d.length();
        if (len < 1e-9) continue;
        if (len > l.breakAt) { l.broken = true; if (this.onBreak) this.onBreak(l); continue; }
        const diff = ((len - l.rest) / (len * ws)) * l.k;
        a.p.addScaledVector(_d, diff * a.w);
        b.p.addScaledVector(_d, -diff * b.w);
      }
      if (this.collide) for (const q of this.ps) if (q.alive && q.w > 0) this.collide(q, dt);
    }
  }

  clearBroken() { this.links = this.links.filter((l) => !l.broken); }
}
