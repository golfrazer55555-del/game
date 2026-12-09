// 1인칭 플레이어
import { PLAYER } from './config.js';
import { moveBody, collides } from './physics.js';

export class Player {
  constructor(spawn) {
    this.body = { pos: spawn.slice(), vel: [0, 0, 0], hw: PLAYER.WIDTH / 2, h: PLAYER.HEIGHT, onGround: false };
    this.yaw = Math.PI; // -z를 보는 것이 0
    this.pitch = -0.15;
    this.sneak = false;
    this.running = false;
    this.autoJump = true;
    this.bob = 0;
    this.eyeOff = 0;
  }

  forward() { return [-Math.sin(this.yaw), -Math.cos(this.yaw)]; }

  update(dt, input, world) {
    const b = this.body;
    this.sneak = input.sneak && !this.fly;
    const [fx, fz] = this.forward();
    const rx = -fz, rz = fx; // 오른쪽
    let mx = input.move.x, my = input.move.y;
    const ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; }
    this.running = !!input.run && !this.sneak && ml > 0.1;
    const speed = (this.sneak ? PLAYER.SNEAK : this.running ? PLAYER.RUN : PLAYER.WALK) * (this.fly ? 2 : 1) * (this.speedMul || 1);
    const tx = (fx * my + rx * mx) * speed, tz = (fz * my + rz * mx) * speed;
    const k = Math.min(1, dt * (b.onGround || this.fly ? 14 : 4));
    b.vel[0] += (tx - b.vel[0]) * k;
    b.vel[2] += (tz - b.vel[2]) * k;
    if (this.fly) {
      // 개발자 월드: 날기 (점프 ↑, 웅크리기 ↓)
      const ty = input.jump ? 7 : input.sneak ? -7 : 0;
      b.vel[1] += (ty - b.vel[1]) * Math.min(1, dt * 10);
    } else {
      if (input.jump && b.onGround) { b.vel[1] = PLAYER.JUMP; b.onGround = false; }
      b.vel[1] -= PLAYER.GRAVITY * dt;
    }
    if (b.vel[1] < -50) b.vel[1] = -50;

    const wasGround = b.onGround;
    const want = [b.vel[0], b.vel[2]];
    moveBody(b, dt, world, this.sneak);

    // 자동 점프: 한 칸 턱에 막히면 올라간다
    if (this.autoJump && wasGround && b.hitWall && ml > 0.3 && !this.sneak) {
      const l = Math.hypot(want[0], want[1]) || 1;
      const ax = b.pos[0] + (want[0] / l) * 0.45, az = b.pos[2] + (want[1] / l) * 0.45;
      const blocked = collides(world, ax, b.pos[1], az, b.hw * 0.9, 0.9, false);
      const free = !collides(world, ax, b.pos[1] + 1.05, az, b.hw * 0.9, b.h, false);
      if (blocked && free) b.vel[1] = PLAYER.JUMP;
    }

    const hs = Math.hypot(b.vel[0], b.vel[2]);
    if (b.onGround && hs > 0.5) this.bob += dt * hs * 2.2; else this.bob *= 0.9;
    const targetOff = this.sneak ? -0.18 : 0;
    this.eyeOff += (targetOff - this.eyeOff) * Math.min(1, dt * 12);
  }

  eye() {
    const b = this.body;
    return [b.pos[0], b.pos[1] + PLAYER.EYE + this.eyeOff + Math.sin(this.bob * 2) * 0.035, b.pos[2]];
  }

  lookDir() {
    const cp = Math.cos(this.pitch);
    return [-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp];
  }
}
