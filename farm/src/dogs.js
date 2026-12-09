// 목장개: 주인을 따라다니고, 기다리고, 동물을 주인 쪽으로 몰고, 가끔 물건을 물어 온다
// 방장(혼자 하기) 폰이 움직이고, 참가자 폰은 받은 자리를 그린다
import * as THREE from 'three';
import { moveBody, collides } from './physics.js';
import { PLAYER } from './config.js';

export const BREEDS = {
  collie: { n: '보더콜리', item: 'dog_collie', herd: 32, legH: 0.3, len: 0.7, w: 0.3, main: 0x26262b, light: 0xf2f0ea, ears: 'fold' },
  corgi: { n: '웰시코기', item: 'dog_corgi', herd: 22, legH: 0.15, len: 0.64, w: 0.3, main: 0xe0913a, light: 0xf6f0e6, ears: 'big' },
  shiba: { n: '시바견', item: 'dog_shiba', herd: 22, legH: 0.25, len: 0.56, w: 0.28, main: 0xd88a3a, light: 0xf4e2c4, ears: 'up', curl: true },
  golden: { n: '골든 리트리버', item: 'dog_golden', herd: 24, legH: 0.34, len: 0.78, w: 0.32, main: 0xdcab58, light: 0xf0d49a, ears: 'flop' },
};
export const BREED_OF = Object.fromEntries(Object.entries(BREEDS).map(([k, b]) => [b.item, k]));
export const DOG = {
  WALK: 4.6, RUN: 7.4, FOLLOW: 2.6, TELEPORT: 26, HERD_T: 16, FETCH: [300, 480], MAX: 4, // 사람마다 데리고 있을 수 있는 수
  GAP: 0.95, PUSH: 3.2, // 개끼리 이만큼은 떨어져 있는다 (가까우면 서로 비켜선다)
};
export const DOG_NAMES = ['바둑이', '초코', '보리', '콩이', '해피', '두부', '마루', '별이', '구름', '누룽지', '호두', '까미'];
// 물어 오는 것: [아이템, 개수, 무게]
export const FETCH = [['seed_wheat', 4, 30], ['carrot', 2, 22], ['apple', 2, 22], ['seed_clover', 3, 14], ['bread', 1, 8], ['clover4', 1, 4]];
export function fetchRoll(r) {
  const total = FETCH.reduce((s, f) => s + f[2], 0);
  let x = r() * total;
  for (const f of FETCH) { if ((x -= f[2]) < 0) return [f[0], f[1]]; }
  return [FETCH[0][0], FETCH[0][1]];
}
export const MODE_NAME = { follow: '따라오기', stay: '기다리기', herd: '동물 몰기' };

function mat(hex, mats) { const m = new THREE.MeshBasicMaterial({ color: hex }); mats.push([m, hex]); return m; }
function box(parent, w, h, d, m, x, y, z) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); parent.add(b); return b; }

// 블록 개 모형 (앞은 -z, 원점은 발바닥 가운데)
export function dogModel(breed) {
  const B = BREEDS[breed] || BREEDS.collie, mats = [];
  const main = mat(B.main, mats), light = mat(B.light, mats), dark = mat(0x1a1416, mats), pink = mat(0xe88a9a, mats);
  const root = new THREE.Group();
  // 몸은 앞다리(어깨)를 축으로 기운다: 앉으면 엉덩이가 내려간다
  const fz = -B.len / 2 + 0.16;
  const body = new THREE.Group();
  body.position.set(0, B.legH, fz);
  root.add(body);
  const bh = 0.3;
  box(body, B.w, bh, B.len, main, 0, bh / 2, B.len / 2 - 0.16);
  // 겉에 붙이는 조각은 바탕 면보다 조금 나오게 둔다 (같은 자리에 면이 겹치면 화면에서 깜빡인다)
  box(body, B.w * 0.8, bh * 0.7, 0.12, light, 0, bh * 0.4, -0.11); // 가슴
  const head = new THREE.Group();
  head.position.set(0, bh * 0.9, -0.2);
  body.add(head);
  box(head, 0.28, 0.26, 0.26, main, 0, 0.1, -0.08);
  box(head, 0.16, 0.12, 0.14, light, 0, 0.04, -0.27); // 주둥이
  box(head, 0.06, 0.05, 0.04, dark, 0, 0.08, -0.34); // 코
  for (const s of [-1, 1]) box(head, 0.04, 0.04, 0.02, dark, s * 0.07, 0.15, -0.215); // 눈
  const tongue = box(head, 0.06, 0.03, 0.05, pink, 0, -0.035, -0.31);
  const ears = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Group();
    e.position.set(s * 0.1, 0.22, -0.06);
    head.add(e);
    if (B.ears === 'up') box(e, 0.08, 0.12, 0.05, main, 0, 0.06, 0);
    else if (B.ears === 'big') box(e, 0.1, 0.16, 0.05, main, 0, 0.08, 0);
    else if (B.ears === 'fold') { box(e, 0.08, 0.08, 0.05, main, 0, 0.04, 0); box(e, 0.08, 0.05, 0.05, main, 0, 0.06, -0.05); }
    else { e.position.set(s * 0.15, 0.18, -0.04); box(e, 0.05, 0.16, 0.1, main, 0, -0.08, 0); }
    ears.push(e);
  }
  const legs = [];
  for (const [x, z] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) {
    const l = new THREE.Group();
    l.position.set(x * (B.w / 2 - 0.05), B.legH, z ? B.len / 2 - 0.08 : fz);
    root.add(l);
    box(l, 0.09, B.legH - 0.02, 0.09, main, 0, -(B.legH - 0.02) / 2, 0); // 발 속에서 끝난다
    box(l, 0.096, Math.min(0.06, B.legH * 0.4), 0.1, light, 0, -B.legH + 0.03, 0); // 발: 앉아서 접어도 몸 옆면과 겹치지 않는 폭
    legs.push(l);
  }
  const tail = new THREE.Group();
  tail.position.set(0, bh * 0.85, B.len - 0.16);
  body.add(tail);
  if (B.curl) { box(tail, 0.08, 0.16, 0.08, main, 0, 0.08, 0); box(tail, 0.09, 0.08, 0.12, light, 0, 0.16, -0.06); }
  else if (breed === 'corgi') box(tail, 0.08, 0.06, 0.08, main, 0, 0.02, 0.04);
  else { box(tail, 0.07, 0.07, 0.3, main, 0, 0, 0.15); box(tail, 0.08, 0.08, 0.08, light, 0, 0, 0.3); }
  // 앉는 각도: 엉덩이가 땅에 닿을 만큼만 (다리가 짧으면 조금)
  const reach = B.len - 0.24;
  const sitA = Math.min(0.5, Math.asin(Math.min(1, (B.legH - 0.02) / reach)));
  return { root, body, head, legs, tail, tongue, ears, mats, legH: B.legH, sitA, drop: reach * Math.sin(sitA) };
}

export class Dogs {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
    this.nextId = 1;
  }
  add(o) {
    const breed = BREEDS[o.breed] ? o.breed : 'collie';
    const d = {
      id: o.id || this.nextId, breed, name: String(o.name || BREEDS[breed].n).slice(0, 10), owner: String(o.owner || ''), mode: MODE_NAME[o.mode] ? o.mode : 'follow',
      pos: (o.pos || [0, 0, 0]).slice(), yaw: +o.yaw || 0, fetchT: o.fetchT || 200, herdT: 0, herdA: 0, pushT: 0, barkT: 0, stuck: 0, idleT: 0,
      state: 0, speed: 0, walk: 0, wag: 0, happyT: 0, sitK: 0,
    };
    d.id = Math.max(1, d.id | 0);
    this.nextId = Math.max(this.nextId, d.id + 1);
    d.body = { pos: d.pos, vel: [0, 0, 0], hw: 0.25, h: 0.7, onGround: false };
    d.model = dogModel(breed);
    this.scene.add(d.model.root);
    this.list.push(d);
    return d;
  }
  remove(d) {
    this.scene.remove(d.model.root);
    d.model.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    for (const [m] of d.model.mats) m.dispose();
    this.list = this.list.filter((x) => x !== d);
  }
  clear() { for (const d of [...this.list]) this.remove(d); this.nextId = 1; }
  byId(id) { return this.list.find((d) => d.id === id) || null; }
  ownedBy(pid) { return this.list.filter((d) => d.owner === pid); }

  toJSON() { return this.list.map((d) => ({ id: d.id, breed: d.breed, name: d.name, owner: d.owner, mode: d.mode === 'herd' ? 'follow' : d.mode, pos: d.pos.map((v) => +v.toFixed(2)), yaw: +d.yaw.toFixed(2), fetchT: Math.round(d.fetchT) })); }
  load(arr) {
    this.clear();
    for (const o of Array.isArray(arr) ? arr : []) if (o && BREEDS[o.breed] && Array.isArray(o.pos) && o.pos.length === 3 && o.pos.every(Number.isFinite)) this.add(o);
  }

  // ───── 방장·혼자: 움직이기 ─────
  // ctx: { world, owner(id) → {pos} | null, herd(pos, R), fetch(d), sound(name, pos), r, spawn }
  update(dt, ctx) {
    const w = ctx.world;
    for (const d of this.list) {
      const b = d.body, own = ctx.owner(d.owner);
      let goal = null, speed = DOG.WALK;
      d.state = 0;
      d.happyT = Math.max(0, d.happyT - dt);
      if (d.mode === 'stay' || !own) d.state = 1;
      else if (d.mode === 'herd') {
        d.herdT -= dt;
        d.herdA += dt * 1.4;
        const R = 5 + Math.sin(d.herdA * 0.5) * 1.5;
        goal = [own.pos[0] + Math.cos(d.herdA) * R, own.pos[1], own.pos[2] + Math.sin(d.herdA) * R];
        speed = DOG.RUN;
        d.pushT -= dt;
        if (d.pushT <= 0) { d.pushT = 0.5; ctx.herd(own.pos, BREEDS[d.breed].herd); }
        d.barkT -= dt;
        if (d.barkT <= 0) { d.barkT = 2.2 + ctx.r() * 2.5; ctx.sound('bark', d.pos); }
        if (d.herdT <= 0) d.mode = 'follow';
        if (Math.hypot(own.pos[0] - d.pos[0], own.pos[2] - d.pos[2]) > DOG.TELEPORT) this.toOwner(d, own, w);
      } else {
        const dist = Math.hypot(own.pos[0] - d.pos[0], own.pos[2] - d.pos[2]), dy = own.pos[1] - d.pos[1];
        if (dist > DOG.TELEPORT || Math.abs(dy) > 10 || (d.stuck > 2.5 && dist > 5)) this.toOwner(d, own, w);
        else if (dist > DOG.FOLLOW + 0.6) { goal = own.pos; speed = dist > 8 ? DOG.RUN : DOG.WALK; d.idleT = 0; }
        else { d.idleT += dt; if (d.idleT > 6) d.state = 1; }
        d.fetchT -= dt;
        if (d.fetchT <= 0 && dist < 10) { d.fetchT = DOG.FETCH[0] + ctx.r() * (DOG.FETCH[1] - DOG.FETCH[0]); ctx.fetch(d); }
      }
      // 움직이기
      let vx = 0, vz = 0;
      if (goal) {
        const gx = goal[0] - d.pos[0], gz = goal[2] - d.pos[2], l = Math.hypot(gx, gz);
        if (l > 0.3) { vx = (gx / l) * speed; vz = (gz / l) * speed; d.yaw = Math.atan2(-gx, -gz); }
      }
      // 다른 개와 겹치지 않게 비켜선다
      const [sx, sz] = this.apart(d);
      vx += sx * DOG.PUSH; vz += sz * DOG.PUSH;
      const k = Math.min(1, dt * 10);
      b.vel[0] += (vx - b.vel[0]) * k; b.vel[2] += (vz - b.vel[2]) * k;
      b.vel[1] -= PLAYER.GRAVITY * dt;
      if (b.vel[1] < -40) b.vel[1] = -40;
      const ox = b.pos[0], oz = b.pos[2], was = b.onGround;
      moveBody(b, dt, w, false);
      // 낭떠러지로는 가지 않는다
      if (was && !this.ground(w, b.pos, 3)) { b.pos[0] = ox; b.pos[2] = oz; b.vel[0] = b.vel[2] = 0; }
      // 한 칸 턱은 뛰어오른다
      if (was && b.hitWall && goal) {
        const l = Math.hypot(vx, vz) || 1, ax = b.pos[0] + (vx / l) * 0.45, az = b.pos[2] + (vz / l) * 0.45;
        if (collides(w, ax, b.pos[1], az, 0.22, 0.6, true) && !collides(w, ax, b.pos[1] + 1.05, az, 0.22, b.h, true)) b.vel[1] = 8;
      }
      const moved = Math.hypot(b.pos[0] - ox, b.pos[2] - oz);
      if (goal && moved < speed * dt * 0.2) d.stuck += dt; else d.stuck = 0;
      d.speed = moved / Math.max(dt, 1e-3);
      if (b.pos[1] < PLAYER.VOID_Y) { if (own) this.toOwner(d, own, w); else { b.pos[0] = ctx.spawn[0]; b.pos[1] = ctx.spawn[1] + 1; b.pos[2] = ctx.spawn[2]; } }
    }
  }
  // 가까운 개에게서 멀어지는 쪽 (가까울수록 세게). 딱 겹치면 번호에 따라 정한 쪽으로
  apart(d) {
    let sx = 0, sz = 0;
    for (const e of this.list) {
      if (e === d || Math.abs(e.pos[1] - d.pos[1]) > 0.9) continue;
      const dx = d.pos[0] - e.pos[0], dz = d.pos[2] - e.pos[2], l = Math.hypot(dx, dz);
      if (l >= DOG.GAP) continue;
      const k = (DOG.GAP - l) / DOG.GAP;
      if (l < 1e-3) { const a = (d.id - e.id) * 2.39996; sx += Math.cos(a) * k; sz += Math.sin(a) * k; }
      else { sx += (dx / l) * k; sz += (dz / l) * k; }
    }
    return [sx, sz];
  }
  ground(w, pos, max) {
    const x = Math.floor(pos[0]), z = Math.floor(pos[2]), y0 = Math.floor(pos[1] + 0.01) - 1;
    for (let y = y0; y >= y0 - max; y--) if (w.solidAt(x, y, z)) return true;
    return false;
  }
  // 주인 곁으로 (멀어지거나 막혔을 때)
  toOwner(d, own, w) {
    const b = d.body;
    const taken = (x, z) => this.list.some((e) => e !== d && Math.hypot(e.pos[0] - x, e.pos[2] - z) < DOG.GAP);
    for (const pass of [0, 1]) {
      for (const [dx, dz] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [0, 1.5], [1.5, 0], [0, -1.5], [-1.5, 0], [0, 0]]) {
        const x = own.pos[0] + dx, z = own.pos[2] + dz, y = own.pos[1] + 0.05;
        if (!pass && taken(x, z)) continue; // 다른 개가 있는 자리는 되도록 피한다
        if (!collides(w, x, y, z, b.hw, b.h, true) && this.ground(w, [x, y, z], 2)) { b.pos[0] = x; b.pos[1] = y; b.pos[2] = z; b.vel = [0, 0, 0]; d.stuck = 0; return; }
      }
    }
  }
  // 주인이 시킨 일
  command(d, cmd) {
    if (cmd === 'follow' || cmd === 'stay') { d.mode = cmd; d.idleT = 0; return true; }
    if (cmd === 'herd') { d.mode = 'herd'; d.herdT = DOG.HERD_T; d.herdA = Math.atan2(d.pos[2], d.pos[0]); d.pushT = 0; d.barkT = 0; return true; }
    if (cmd === 'pet') { d.happyT = 2.5; return true; }
    return false;
  }

  // ───── 같이하기 (참가자) ─────
  // 0.1초마다: [id, x, y, z, yaw, 상태]
  snapList() { return this.list.map((d) => [d.id, Math.round(d.pos[0] * 100), Math.round(d.pos[1] * 100), Math.round(d.pos[2] * 100), Math.round(d.yaw * 100), d.state + (d.happyT > 0 ? 2 : 0)]); }
  meta() { return this.list.map((d) => ({ id: d.id, breed: d.breed, name: d.name, owner: d.owner, mode: d.mode })); }
  netMeta(list) {
    if (!Array.isArray(list)) return;
    const keep = new Set();
    for (const o of list) {
      if (!o || !BREEDS[o.breed]) continue;
      keep.add(o.id);
      let d = this.byId(o.id);
      if (d && d.breed !== o.breed) { this.remove(d); d = null; }
      if (!d) d = this.add({ ...o, pos: [0, -100, 0] });
      d.name = String(o.name || '').slice(0, 10); d.owner = String(o.owner || ''); d.mode = MODE_NAME[o.mode] ? o.mode : 'follow';
    }
    for (const d of [...this.list]) if (!keep.has(d.id)) this.remove(d);
  }
  netMove(list) {
    for (const [id, x, y, z, yaw, st] of list || []) {
      const d = this.byId(id);
      if (!d) continue;
      const p = [x / 100, y / 100, z / 100];
      if (!d.tgt || d.pos[1] < -50) d.pos.splice(0, 3, ...p);
      d.tgt = p; d.tyaw = yaw / 100; d.state = st & 1; d.happyT = st & 2 ? 1 : 0;
    }
  }
  remoteUpdate(dt) {
    const k = 1 - Math.exp(-dt * 12);
    for (const d of this.list) {
      if (!d.tgt) continue;
      const ox = d.pos[0], oz = d.pos[2];
      if (Math.hypot(d.tgt[0] - d.pos[0], d.tgt[2] - d.pos[2]) > 6) d.pos.splice(0, 3, ...d.tgt);
      else for (let i = 0; i < 3; i++) d.pos[i] += (d.tgt[i] - d.pos[i]) * k;
      let dy = d.tyaw - d.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      d.yaw += dy * k;
      d.speed = d.speed * 0.8 + (Math.hypot(d.pos[0] - ox, d.pos[2] - oz) / Math.max(dt, 1e-3)) * 0.2;
    }
  }

  // ───── 그리기 (모두) ─────
  animate(dt, daylight) {
    const dl = Math.max(0.35, daylight);
    for (const d of this.list) {
      const m = d.model;
      const sit = d.state === 1 && d.speed < 0.5;
      d.sitK += ((sit ? 1 : 0) - d.sitK) * Math.min(1, dt * 8);
      d.walk += dt * Math.min(8, d.speed) * 3.4;
      const sw = Math.sin(d.walk) * Math.min(0.9, d.speed * 0.3) * (1 - d.sitK);
      m.legs[0].rotation.x = sw; m.legs[1].rotation.x = -sw; m.legs[2].rotation.x = -sw; m.legs[3].rotation.x = sw;
      // 앉기: 앞다리는 그대로, 엉덩이가 내려가고 뒷다리를 앞으로 접는다
      m.body.rotation.x = m.sitA * d.sitK;
      m.legs[2].rotation.x += 1.3 * d.sitK; m.legs[3].rotation.x += 1.3 * d.sitK;
      m.legs[2].position.y = m.legs[3].position.y = m.legH - m.drop * d.sitK;
      m.head.rotation.x = -m.sitA * d.sitK;
      const happy = d.happyT > 0 || d.mode === 'herd';
      d.wag += dt * (happy ? 22 : 8);
      m.tail.rotation.y = Math.sin(d.wag) * (happy ? 0.7 : 0.25);
      m.tail.rotation.x = -0.5 + (happy ? -0.3 : 0);
      m.tongue.visible = happy || d.speed > 3;
      m.root.position.set(d.pos[0], d.pos[1], d.pos[2]);
      m.root.rotation.y = d.yaw;
      for (const [mt, c] of m.mats) mt.color.setHex(c).multiplyScalar(dl);
    }
  }
}
