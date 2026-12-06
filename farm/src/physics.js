// 몸(상자) 이동과 충돌, 동물 길찾기
import { B, BLOCKS } from './blocks.js';

// body: { pos:[x,y,z](발 가운데), vel:[...], hw(반폭), h, onGround, tallFence }
export function collides(world, x, y, z, hw, h, tallFence) {
  const x0 = Math.floor(x - hw), x1 = Math.floor(x + hw - 1e-6);
  const z0 = Math.floor(z - hw), z1 = Math.floor(z + hw - 1e-6);
  const y0 = Math.floor(y) - 1, y1 = Math.floor(y + h - 1e-6);
  for (let yy = y0; yy <= y1; yy++) for (let zz = z0; zz <= z1; zz++) for (let xx = x0; xx <= x1; xx++) {
    const id = world.get(xx, yy, zz);
    if (!BLOCKS[id].solid) continue;
    const top = yy + (id === B.FENCE && tallFence ? 1.5 : BLOCKS[id].height);
    if (top > y + 1e-6 && yy < y + h - 1e-6) return true;
  }
  return false;
}

// 블록에 아주 조금 파묻힌 몸을 가장 가까운 빈 곳으로 꺼낸다
export function unstick(b, world) {
  if (!collides(world, b.pos[0], b.pos[1], b.pos[2], b.hw, b.h, b.tallFence)) return false;
  for (const d of [0.012, 0.025, 0.05]) {
    for (const [ax, sg] of [[1, 1], [0, 1], [0, -1], [2, 1], [2, -1], [1, -1]]) {
      const p = b.pos.slice();
      p[ax] += d * sg;
      if (!collides(world, p[0], p[1], p[2], b.hw, b.h, b.tallFence)) { b.pos[0] = p[0]; b.pos[1] = p[1]; b.pos[2] = p[2]; return true; }
    }
  }
  return false;
}

// 블록 속에 깊이 갇힌 몸을 가장 가까운, 발을 디딜 수 있는 빈 곳으로 옮긴다
// (불러올 때 그 자리에 블록이 생겼거나, 어떤 이유로든 끼었을 때)
export function escape(b, world, maxR = 5) {
  const [px, py, pz] = b.pos;
  if (!collides(world, px, py, pz, b.hw, b.h, b.tallFence)) return false;
  if (unstick(b, world)) return true;
  const bx = Math.floor(px), by = Math.floor(py), bz = Math.floor(pz);
  let best = null, bd = Infinity;
  for (let dy = -2; dy <= maxR; dy++) for (let dx = -maxR; dx <= maxR; dx++) for (let dz = -maxR; dz <= maxR; dz++) {
    const x = bx + dx + 0.5, y = by + dy, z = bz + dz + 0.5;
    // 옆으로 비키는 것을 위로 올라서는 것보다 조금 더 좋아한다
    const d = (x - px) ** 2 + (z - pz) ** 2 + (y - py) ** 2 * 1.5;
    if (d >= bd) continue;
    if (collides(world, x, y, z, b.hw, b.h, b.tallFence) || !hasSupport(world, x, y, z, b.hw)) continue;
    best = [x, y, z]; bd = d;
  }
  if (!best) { // 둘레가 다 막혔으면 위로 뚫린 곳까지 올린다
    let y = by + 1;
    while (y < by + 64 && collides(world, px, y, pz, b.hw, b.h, b.tallFence)) y++;
    best = [px, y, pz];
  }
  b.pos[0] = best[0]; b.pos[1] = best[1]; b.pos[2] = best[2];
  b.vel[0] = b.vel[1] = b.vel[2] = 0;
  return true;
}

export function hasSupport(world, x, y, z, hw) {
  return collides(world, x, y - 0.06, z, hw, 0.05, false);
}

export function moveBody(b, dt, world, sneakGuard = false) {
  b.onGround = false;
  b.hitWall = false;
  for (const axis of [1, 0, 2]) {
    const d = b.vel[axis] * dt;
    if (d === 0) continue;
    const steps = Math.max(1, Math.ceil(Math.abs(d) / 0.3));
    const sd = d / steps;
    for (let s = 0; s < steps; s++) {
      const old = b.pos[axis];
      b.pos[axis] = old + sd;
      if (collides(world, b.pos[0], b.pos[1], b.pos[2], b.hw, b.h, b.tallFence)) {
        // 닿는 지점까지 이분 탐색
        let lo = 0, hi = 1;
        for (let k = 0; k < 8; k++) {
          const m = (lo + hi) / 2;
          b.pos[axis] = old + sd * m;
          if (collides(world, b.pos[0], b.pos[1], b.pos[2], b.hw, b.h, b.tallFence)) hi = m; else lo = m;
        }
        b.pos[axis] = old + sd * lo;
        if (axis === 1 && d < 0) b.onGround = true;
        if (axis !== 1) b.hitWall = true;
        b.vel[axis] = 0;
        break;
      }
      // 웅크리기: 가장자리에서 떨어지지 않게
      if (sneakGuard && axis !== 1 && b.wasGround && !hasSupport(world, b.pos[0], b.pos[1], b.pos[2], b.hw)) {
        b.pos[axis] = old;
        b.vel[axis] = 0;
        break;
      }
    }
  }
  if (!b.onGround && b.vel[1] <= 0 && hasSupport(world, b.pos[0], b.pos[1], b.pos[2], b.hw)) b.onGround = true;
  b.wasGround = b.onGround;
}

// ───── 길찾기 (A*) ─────
export function standable(world, x, y, z, h) {
  const below = world.get(x, y - 1, z);
  // 울타리·여물통·침대 위에는 올라서지 않는다
  if (!BLOCKS[below].solid || below === B.FENCE || below === B.TROUGH || below === B.BED) return false;
  for (let k = 0; k < h; k++) if (BLOCKS[world.get(x, y + k, z)].solid) return false;
  return true;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

// start/goal: 정수 칸. 목표에 못 가면 가장 가까이 간 곳까지의 길을 돌려준다.
export function findPath(world, start, goal, h = 1, maxNodes = 700, near = 1.5) {
  const key = (x, y, z) => (y * 256 + z) * 256 + x;
  const hfn = (x, y, z) => Math.hypot(x - goal[0], z - goal[2]) + Math.abs(y - goal[1]) * 0.5;
  const open = [];
  const came = new Map();
  const g = new Map();
  const sk = key(...start);
  g.set(sk, 0);
  open.push({ k: sk, p: start, f: hfn(...start) });
  let best = { k: sk, p: start, h: hfn(...start) };
  let count = 0;
  while (open.length && count < maxNodes) {
    // 작은 열린 목록 → 단순 선형 탐색이 충분히 빠르다
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
    const cur = open[bi];
    open[bi] = open[open.length - 1]; open.pop();
    count++;
    const [x, y, z] = cur.p;
    const hh = hfn(x, y, z);
    if (hh < best.h) best = { k: cur.k, p: cur.p, h: hh };
    if (Math.hypot(x - goal[0], z - goal[2]) <= near && Math.abs(y - goal[1]) <= 1) { best = { k: cur.k, p: cur.p }; break; }
    const gc = g.get(cur.k);
    for (const [dx, dz] of DIRS) {
      const diag = dx && dz;
      for (const dy of [0, 1, -1, -2]) {
        const nx = x + dx, ny = y + dy, nz = z + dz;
        if (!standable(world, nx, ny, nz, h)) continue;
        if (dy > 0 && BLOCKS[world.get(x, y + h, z)].solid) continue; // 점프할 머리 공간
        if (dy < 0) { let ok = true; for (let k = 0; k < h - dy; k++) if (BLOCKS[world.get(nx, ny + k, nz)].solid) ok = false; if (!ok) continue; }
        if (diag) { // 모서리 끼임 방지
          if (dy !== 0) continue;
          if (!standable(world, x + dx, y, z, h) || !standable(world, x, y, z + dz, h)) continue;
        }
        const nk = key(nx, ny, nz);
        const ng = gc + (diag ? 1.414 : 1) + (dy > 0 ? 0.6 : 0) + (dy < -1 ? 1 : 0);
        if (g.has(nk) && g.get(nk) <= ng) continue;
        g.set(nk, ng);
        came.set(nk, cur.k);
        open.push({ k: nk, p: [nx, ny, nz], f: ng + hfn(nx, ny, nz) });
        break; // 한 방향에서는 가장 먼저 되는 높이 하나만
      }
    }
  }
  const path = [];
  let k = best.k;
  // 키 → 좌표 복원
  const unkey = (kk) => [kk % 256, Math.floor(kk / 65536), Math.floor(kk / 256) % 256];
  while (k !== undefined && k !== sk) { path.push(unkey(k)); k = came.get(k); }
  path.reverse();
  return path;
}
