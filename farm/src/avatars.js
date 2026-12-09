// 같이하기: 다른 사람의 모습 (블록 사람 + 이름표)
import * as THREE from 'three';
import { PLAYER } from './config.js';
import { VEHICLE, vehicleAt, vehicleModel, animateVehicle, shadeVehicle, disposeVehicle } from './vehicles.js';
import { EMOTE, emoteSprite, emotePose } from './emotes.js';
import { itemIcon } from './atlas.js';
import { ITEMS } from './items.js';

// 사람마다 다른 옷 색 (들어온 순서대로)
export const PLAYER_COLORS = [0x4a8fe0, 0xe0584a, 0x4ab86a, 0xe0b23c, 0xa05ae0, 0x3cc4c4, 0xe07ab4, 0x8a8a8a];
const SKIN = 0xf0c8a0, PANTS = 0x3a4a6a, HAIR = 0x5a3a22;

function nameTag(text) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const font = 'bold 28px sans-serif';
  g.font = font;
  const w = Math.ceil(g.measureText(text).width) + 20;
  c.width = w; c.height = 40;
  g.font = font;
  g.fillStyle = 'rgba(0,0,0,0.5)';
  g.fillRect(0, 0, w, 40);
  g.fillStyle = '#fff';
  g.textBaseline = 'middle';
  g.fillText(text, 10, 21);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false }));
  s.scale.set((w / 40) * 0.32, 0.32, 1);
  return s;
}

// 채팅 말풍선: 흰 바탕, 세 줄까지, 아래 꼬리
function bubble(text) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const font = '26px sans-serif', maxW = 360, lh = 32, pad = 12, tail = 10;
  g.font = font;
  const lines = [];
  let cur = '';
  for (const ch of Array.from(text)) {
    if (cur && g.measureText(cur + ch).width > maxW) { lines.push(cur); cur = ch === ' ' ? '' : ch; }
    else cur += ch;
  }
  if (cur) lines.push(cur);
  if (lines.length > 3) { lines.length = 3; lines[2] = Array.from(lines[2]).slice(0, -1).join('') + '…'; }
  const w = Math.ceil(Math.max(...lines.map((l) => g.measureText(l).width))) + pad * 2;
  const h = lines.length * lh + pad + tail;
  c.width = w; c.height = h;
  g.fillStyle = 'rgba(255,255,255,0.94)';
  g.fillRect(0, 0, w, h - tail);
  g.beginPath(); g.moveTo(w / 2 - 9, h - tail); g.lineTo(w / 2, h); g.lineTo(w / 2 + 9, h - tail); g.fill();
  g.font = font;
  g.fillStyle = '#222';
  g.textBaseline = 'middle';
  lines.forEach((l, i) => g.fillText(l, pad, pad / 2 + lh * i + lh / 2 + 1));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false }));
  s.center.set(0.5, 0); // 아래 가운데가 머리 위에 오게
  s.scale.set((w / 40) * 0.26, (h / 40) * 0.26, 1);
  s.renderOrder = 2;
  return s;
}

function box(w, h, d, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

export class Avatars {
  constructor(scene) {
    this.scene = scene;
    this.map = new Map(); // id → { root, parts, mats, target, … }
  }

  make(id, name, color) {
    const shirt = PLAYER_COLORS[color % PLAYER_COLORS.length];
    const mats = [[new THREE.MeshBasicMaterial(), SKIN], [new THREE.MeshBasicMaterial(), shirt], [new THREE.MeshBasicMaterial(), PANTS], [new THREE.MeshBasicMaterial(), HAIR]];
    const [skin, body, pants, hair] = mats.map((m) => m[0]);
    const root = new THREE.Group();
    // 사람 몸은 따로 묶는다 (농기계에 타면 의자 자리로 옮긴다)
    const person = new THREE.Group();
    root.add(person);
    const H = PLAYER.HEIGHT; // 1.8 정도
    const legH = H * 0.4, bodyH = H * 0.36, headS = H * 0.24;
    // 다리와 팔은 어깨·엉덩이를 축으로 흔든다
    const pivot = (y, x, parent = person) => { const g = new THREE.Group(); g.position.set(x, y, 0); parent.add(g); return g; };
    const legL = pivot(legH, -0.11), legR = pivot(legH, 0.11);
    legL.add(box(0.2, legH, 0.22, pants, 0, -legH / 2, 0));
    legR.add(box(0.2, legH, 0.22, pants, 0, -legH / 2, 0));
    // 윗몸 (웅크리면 엉덩이를 축으로 앞으로 숙인다). 안의 자리는 엉덩이 기준
    const upper = pivot(legH, 0);
    upper.add(box(0.44, bodyH, 0.24, body, 0, bodyH / 2, 0));
    const armL = pivot(bodyH - 0.04, -0.3, upper), armR = pivot(bodyH - 0.04, 0.3, upper);
    armL.add(box(0.16, bodyH, 0.18, body, 0, -bodyH / 2 + 0.02, 0));
    armR.add(box(0.16, bodyH, 0.18, body, 0, -bodyH / 2 + 0.02, 0));
    const head = new THREE.Group();
    head.position.set(0, bodyH, 0);
    head.add(box(headS, headS, headS, skin, 0, headS / 2, 0));
    head.add(box(headS + 0.02, headS * 0.28, headS + 0.02, hair, 0, headS * 0.88, 0));
    // 눈 (앞은 -z)
    const eye = new THREE.MeshBasicMaterial({ color: 0x222222 });
    head.add(box(0.05, 0.05, 0.01, eye, -0.06, headS * 0.55, -headS / 2 - 0.006));
    head.add(box(0.05, 0.05, 0.01, eye, 0.06, headS * 0.55, -headS / 2 - 0.006));
    mats.push([eye, 0x222222]);
    upper.add(head);
    const tag = nameTag(name);
    tag.position.set(0, H + 0.35, 0);
    root.add(tag);
    this.scene.add(root);
    return { root, person, legH, bodyH, upper, head, legL, legR, armL, armR, tag, mats, name, color, pos: null, yaw: 0, pitch: 0, target: null, walk: 0, speed: 0, seen: 0, crouch: false, cr: 0, veh: 0, vm: null, heldId: '', heldS: null };
  }
  // 농기계에 타기/내리기 (veh: vehicles.js의 번호, 0이면 걸어 다님)
  ride(a, veh) {
    if (a.veh === veh) return;
    if (a.vm) { a.root.remove(a.vm.root); disposeVehicle(a.vm); a.vm = null; }
    a.veh = veh;
    const id = vehicleAt(veh);
    if (id) { a.vm = vehicleModel(id); a.root.add(a.vm.root); }
    const seat = id ? VEHICLE[id].seat : [0, a.legH, 0];
    a.person.position.set(seat[0], seat[1] - a.legH, seat[2]);
    a.seatY = seat[1] - a.legH;
  }

  // pos: 발 위치, yaw: 바라보는 쪽 (플레이어와 같은 뜻)
  // held: 손에 든 물건 (아이템 이름, 없으면 '')
  // sw: 팔 휘두른 횟수 (바뀌면 한 번 휘두른다)
  set(id, name, color, pos, yaw, pitch, crouch, veh = 0, held = '', sw) {
    let a = this.map.get(id);
    if (a && (a.name !== name || a.color !== color)) { this.remove(id); a = null; }
    if (!a) { a = this.make(id, name, color); this.map.set(id, a); }
    if (!a.pos) { a.pos = pos.slice(); a.yaw = yaw; }
    a.target = pos.slice(); a.tyaw = yaw; a.pitch = pitch || 0; a.crouch = !!crouch && !veh;
    this.ride(a, veh | 0);
    this.hold(a, veh ? '' : held);
    if (Number.isInteger(sw)) { if (Number.isInteger(a.swN) && sw !== a.swN && !veh) a.swingT = 0.28; a.swN = sw; }
    return a;
  }
  // 손에 든 물건: 아이콘 그림을 오른손에 붙인다 (농기계를 타면 감춘다)
  hold(a, id) {
    id = typeof id === 'string' && ITEMS[id] ? id : '';
    if (a.heldId === id) return;
    if (a.heldS) {
      a.armR.remove(a.heldS);
      a.mats = a.mats.filter(([m]) => m !== a.heldS.material);
      a.heldS.material.map.dispose(); a.heldS.material.dispose(); a.heldS = null;
    }
    a.heldId = id;
    if (!id) return;
    const t = new THREE.CanvasTexture(itemIcon(id));
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t }));
    s.scale.set(0.42, 0.42, 1);
    s.position.set(0, -a.bodyH + 0.04, -0.18);
    a.armR.add(s);
    a.heldS = s;
    a.mats.push([s.material, 0xffffff]);
  }
  // 이 목록에 없는 사람은 지운다
  keep(ids) { for (const id of [...this.map.keys()]) if (!ids.has(id)) this.remove(id); }
  remove(id) {
    const a = this.map.get(id);
    if (!a) return;
    this.scene.remove(a.root);
    this.ride(a, 0);
    this.hold(a, '');
    this.unemote(a);
    a.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
    this.map.delete(id);
  }
  clear() { for (const id of [...this.map.keys()]) this.remove(id); }
  // 채팅 말풍선을 머리 위에 6초 동안
  say(id, text) {
    const a = this.map.get(id);
    if (!a) return;
    this.unsay(a);
    a.bubble = bubble(text);
    a.bubble.position.set(0, PLAYER.HEIGHT + 0.6, 0);
    a.root.add(a.bubble);
    a.bubbleT = 6;
  }
  // 감정 표현: 몸짓과 머리 위 그림
  emote(id, e) {
    const a = this.map.get(id);
    if (!a || !EMOTE[e]) return;
    this.unemote(a);
    a.em = e; a.emT = 0;
    a.emSprite = emoteSprite(e);
    a.root.add(a.emSprite);
  }
  unemote(a) {
    if (a.emSprite) { a.root.remove(a.emSprite); a.emSprite.material.map.dispose(); a.emSprite.material.dispose(); a.emSprite = null; }
    a.em = null;
  }
  unsay(a) {
    if (!a.bubble) return;
    a.root.remove(a.bubble);
    a.bubble.material.map.dispose(); a.bubble.material.dispose();
    a.bubble = null;
  }

  update(dt, daylight) {
    const k = 1 - Math.exp(-dt * 14);
    const dl = Math.max(0.35, daylight);
    for (const a of this.map.values()) {
      if (a.bubble && (a.bubbleT -= dt) <= 0) this.unsay(a);
      if (!a.target) continue;
      const dx = a.target[0] - a.pos[0], dy = a.target[1] - a.pos[1], dz = a.target[2] - a.pos[2];
      if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 8) { a.pos = a.target.slice(); }
      else { a.pos[0] += dx * k; a.pos[1] += dy * k; a.pos[2] += dz * k; }
      const sp = a.live != null ? a.live : Math.hypot(dx, dz) * k / Math.max(dt, 1e-3); // live: 내 모습은 몸의 실제 빠르기
      a.speed = a.speed * 0.8 + Math.min(6, sp) * 0.2;
      let d = a.tyaw - a.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      a.yaw += d * Math.min(1, dt * 12);
      a.walk += dt * a.speed * 3.2;
      const sw = a.veh ? 0 : Math.sin(a.walk) * Math.min(0.8, a.speed * 0.25);
      // 웅크리기: 윗몸을 숙이고 무릎을 굽혀 낮아진다 (이름표도 내려가고 흐려진다)
      a.cr += ((a.crouch ? 1 : 0) - a.cr) * Math.min(1, dt * 12);
      const cr = a.cr;
      a.upper.rotation.x = -0.5 * cr;
      a.upper.position.z = 0.06 * cr;
      a.legL.rotation.x = sw + 0.25 * cr; a.legR.rotation.x = -sw + 0.25 * cr;
      a.armL.rotation.x = -sw - 0.3 * cr; a.armR.rotation.x = sw - 0.3 * cr;
      if (a.swingT > 0) { a.swingT -= dt; a.armR.rotation.x = -1.5 * Math.sin(Math.max(0, a.swingT) / 0.28 * Math.PI); } // 쓰기·캐기 팔 휘두르기
      if (a.veh) {
        // 앉아서 운전: 다리는 앞으로, 팔은 핸들로
        a.legL.rotation.x = a.legR.rotation.x = 1.45;
        a.armL.rotation.x = a.armR.rotation.x = 0.95;
        animateVehicle(a.vm, dt, a.vspeed !== undefined ? a.vspeed : a.speed, a.working !== false);
        shadeVehicle(a.vm, dl);
      }
      const lift = a.veh ? a.seatY : 0;
      // 감정 표현 몸짓 (걷기 자세 위에 덮어쓴다)
      a.armL.rotation.z = a.armR.rotation.z = a.head.rotation.z = a.upper.rotation.z = a.person.rotation.y = a.legL.rotation.z = a.legR.rotation.z = 0;
      let bob = 0;
      if (a.em) {
        a.emT += dt;
        if (a.emT > EMOTE[a.em].time) this.unemote(a);
        else {
          bob = emotePose(a, a.em, a.emT);
          a.emSprite.position.y = PLAYER.HEIGHT + 0.62 + lift + Math.sin(a.emT * 4) * 0.05 + (a.bubble ? 0.9 : 0);
        }
      }
      a.person.position.y = lift + bob;
      a.tag.position.y = PLAYER.HEIGHT + 0.35 - 0.32 * cr + lift;
      a.tag.material.opacity = 1 - 0.5 * cr;
      if (a.bubble) a.bubble.position.y = PLAYER.HEIGHT + 0.6 - 0.32 * cr + lift;
      a.root.position.set(a.pos[0], a.pos[1] - 0.12 * cr, a.pos[2]);
      a.root.rotation.y = a.yaw;
      if (!a.em) a.head.rotation.x = Math.max(-0.8, Math.min(0.8, a.pitch));
      for (const [m, c] of a.mats) m.color.setHex(c).multiplyScalar(dl);
    }
  }
}
