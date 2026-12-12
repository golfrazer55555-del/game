// 같이하기 방장: 이 폰이 세계를 흘리고(동물·작물·경매), 참가자에게 나눠 준다.
// 참가자는 자기 몸만 직접 움직이고, 쓰기·캐기·사고팔기는 이 폰에 부탁한다.
import { lan } from './lan.js';
import { RPC, PROTO, MAX_PLAYERS, decodeArgs, plain, cleanChat } from './rpc.js';
import { PLAYER, TIME } from '../config.js';
import { B, BLOCKS } from '../blocks.js';
import { PLAYER_COLORS } from '../avatars.js';
import { vehicleIndex } from '../vehicles.js';
import { EMOTE } from '../emotes.js';
import { starterInventory } from '../items.js';

const PART = 200000;     // 첫 세계는 이 글자 수씩 나눠 보낸다
const START_COINS = 20;  // 처음 들어온 사람의 코인
const r2 = (v) => Math.round(v * 100) / 100;
// 그 사람이 손에 든 물건 (다른 사람 모습에 그린다)
const heldOf = (P) => { const h = P.inv && P.inv.held; return h ? h.id : ''; };

export function cleanName(s) { return String(s || '').replace(/[<>&"\n\r]/g, '').trim().slice(0, 10) || '농부'; }

export class NetHost {
  constructor(g) {
    this.g = g;
    this.peers = new Map();  // 연결 번호 → 사람 (인사를 마친)
    this.snapT = 0; this.adT = 0; this.stT = 0; this.infoT = 0;
    this.sent = new Map();   // 동물 번호 → 마지막으로 보낸 정보
    this.stSig = {};
    this.fxq = [];
    this.dropSig = '';
    this.port = 0; this.addresses = [];
  }

  get roomName() { return `${this.g.myName}의 목장`; }
  info() { const g = this.g; return `${Math.floor(g.time / TIME.DAY) + 1}일차 · 동물 ${g.animals.tamedCount()}마리`; }

  async start() {
    const g = this.g;
    g.hostId = g.me.id;
    g.me.color = 0;
    for (const P of g.players.values()) if (P !== g.me) { P.online = false; P.peer = null; P.asleep = false; }
    g.world.net = new Set();
    this.patchFx();
    const r = await lan.host(this.roomName, this.info(), {
      join: () => {},
      msg: (peer, o) => this.onMsg(peer, o),
      leave: (peer) => this.onLeave(peer),
    });
    this.port = r.port;
    this.addresses = r.addresses || [];
  }

  async stop() {
    const g = this.g;
    if (g.fxRaw) { g.fx = g.fxRaw; g.fxRaw = null; }
    if (g.world) g.world.net = null;
    for (const P of g.players.values()) if (!P.local) { P.online = false; P.peer = null; P.asleep = false; }
    this.peers.clear();
    await lan.stopHost();
  }

  // 세계에서 일어난 반짝이·하트·부스러기를 참가자 화면에도 (방장 폰에만 보일 것은 fxRaw로 그린다)
  patchFx() {
    const g = this.g, real = g.fx;
    g.fxRaw = real;
    const rec = (e) => { if (this.peers.size && this.fxq.length < 200) this.fxq.push(e); };
    g.fx = {
      sprite: (...a) => real.sprite(...a),
      update: (dt) => real.update(dt),
      hearts: (a, n) => { real.hearts(a, n); rec(['h', a.id, n]); },
      sparkle: (x, y, z, n = 6) => { real.sparkle(x, y, z, n); rec(['s', r2(x), r2(y), r2(z), n]); },
      water: (x, y, z) => { real.water(x, y, z); rec(['w', r2(x), r2(y), r2(z)]); },
      burst: (x, y, z, c, n = 10) => { real.burst(x, y, z, c, n); rec(['b', x, y, z, c, n]); },
    };
  }

  // ───── 받기 ─────
  onMsg(peer, o) {
    if (!o || typeof o !== 'object') return;
    if (o.t === 'hello') { this.hello(peer, o); return; }
    const P = this.peers.get(peer);
    if (!P) return;
    if (o.t === 'pos') this.pos(P, o);
    else if (o.t === 'use') this.use(P, o);
    else if (o.t === 'break') this.brk(P, o);
    else if (o.t === 'call') this.call(P, peer, o);
    else if (o.t === 'chat') this.chat(P, o.m);
    else if (o.t === 'emote') this.emoteIn(P, o.e);
  }

  // 채팅: 다듬어서 모두에게 (보낸 사람에게도 돌려보내 잘 갔는지 알게 한다)
  chat(P, text) {
    const m = cleanChat(text);
    if (!m) return;
    const now = performance.now();
    if (P.chatAt && now - P.chatAt < 350) return; // 너무 빨리 여러 번은 받지 않는다
    P.chatAt = now;
    const msg = { t: 'chat', id: P.id, name: P.name, color: P.color | 0, m };
    if (this.peers.size) lan.broadcast(msg);
    this.g.onChat(msg);
  }

  // 감정 표현: 참가자가 보낸 것을 모두에게 (보낸 사람은 이미 제 폰에서 보고 있다)
  emoteIn(P, e) {
    if (!EMOTE[e] || !P.body) return;
    const now = performance.now();
    if (P.emAt && now - P.emAt < 500) return;
    P.emAt = now;
    this.emoteOut(P, e);
    this.g.emoteReact(P.body.pos, e);
  }
  emoteOut(P, e) {
    if (this.peers.size) lan.broadcast({ t: 'emote', id: P.id, e });
    if (P !== this.g.me) this.g.avatars.emote(P.id, e);
  }

  reject(peer, reason) {
    lan.send(peer, { t: 'reject', reason });
    setTimeout(() => lan.kick(peer), 400);
  }

  hello(peer, o) {
    const g = this.g;
    if (this.peers.has(peer)) return;
    if (o.proto !== PROTO) { this.reject(peer, '게임 버전이 달라요. 두 폰 모두 같은 버전으로 업데이트해 주세요.'); return; }
    const pid = String(o.pid || '').slice(0, 40);
    if (!pid || pid === g.me.id) { this.reject(peer, '자기 방에는 들어갈 수 없어요.'); return; }
    let P = g.players.get(pid);
    if (P && P.online) { this.reject(peer, '이미 이 방에 들어와 있어요.'); return; }
    const online = [...g.players.values()].filter((x) => x.online).length;
    if (online >= MAX_PLAYERS) { this.reject(peer, `방이 가득 찼어요 (최대 ${MAX_PLAYERS}명).`); return; }
    if (!P) {
      const used = new Set([...g.players.values()].map((x) => x.color | 0));
      let color = 1;
      while (used.has(color) && color < PLAYER_COLORS.length - 1) color++;
      P = { id: pid, coins: START_COINS, bed: null, color, inv: starterInventory(), bagLevel: 0, local: false, body: { pos: g.spawn.slice(), yaw: 0, pitch: 0, hw: PLAYER.WIDTH / 2, h: PLAYER.HEIGHT } };
      g.players.set(pid, P);
    }
    P.name = cleanName(o.name);
    P.online = true; P.peer = peer; P.asleep = false;
    if (!P.body) P.body = { pos: g.spawn.slice(), yaw: 0, pitch: 0, hw: PLAYER.WIDTH / 2, h: PLAYER.HEIGHT };
    if (!P.inv) P.inv = starterInventory();
    P.invSig = null;
    this.peers.set(peer, P);
    this.sendInit(peer, P);
    g.withActor(null, () => { g.toast(`${P.name}님이 들어왔어요.`, 'good'); g.sound('quest'); });
    g.sleepCount = -1;
    g.ui.players();
    g.ui.netRefresh();
  }

  // 지금 세계를 통째로 (저장 파일과 같은 꼴 + 그 사람의 코인·침대·가방·자리)
  sendInit(peer, P) {
    const g = this.g;
    const s = g.saveObject();
    s.coins = P.coins | 0; s.bed = P.bed;
    s.inv = P.inv.toJSON(); s.bagLevel = P.bagLevel | 0;
    s.player = { pos: P.body.pos.map(r2), yaw: r2(P.body.yaw || 0), pitch: 0 };
    s.tips = {}; s.drops = [];
    s.plist = g.playerList();
    s.hostId = g.me.id;
    s.dropList = this.dropList();
    const text = JSON.stringify({ t: 'init', s });
    const n = Math.ceil(text.length / PART);
    for (let i = 0; i < n; i++) lan.sendText(peer, JSON.stringify({ t: 'part', i, n, s: text.slice(i * PART, (i + 1) * PART) }));
  }

  pos(P, o) {
    const p = o.p;
    if (!Array.isArray(p) || p.length !== 3 || !p.every(Number.isFinite)) return;
    P.body.pos = p.slice();
    P.body.yaw = +o.y || 0; P.body.pitch = +o.pi || 0;
    P.crouch = !!o.c;
    P.veh = Number.isInteger(o.v) && o.v >= 0 && o.v <= 4 ? o.v : 0;
    if (Number.isInteger(o.sel) && o.sel >= 0 && o.sel < 9) P.inv.sel = o.sel;
    if (Number.isInteger(o.sw)) P.swingN = o.sw;
  }

  use(P, o) {
    const g = this.g;
    if (Number.isInteger(o.sel) && o.sel >= 0 && o.sel < 9) P.inv.sel = o.sel;
    let animal = null, block = null;
    if (o.a != null) { animal = g.animals.list.find((a) => a.id === o.a); if (!animal) return; }
    else if (o.b && typeof o.b === 'object') {
      const { x, y, z } = o.b;
      if (![x, y, z].every(Number.isInteger) || !g.world.inside(x, y, z)) return;
      const id = g.world.get(x, y, z);
      if (id === B.AIR || id === B.WATER) return;
      const pv = o.b.prev;
      block = { x, y, z, id, prev: Array.isArray(pv) && pv.length === 3 && pv.every(Number.isInteger) ? pv.slice() : null };
    } else return;
    g.withActor(P, () => g.use({ animal, block, sneak: !!o.s, f: Number.isInteger(o.f) ? o.f & 3 : undefined }));
    this.after();
  }

  brk(P, o) {
    const g = this.g, { x, y, z } = o;
    if (![x, y, z].every(Number.isInteger) || !g.world.inside(x, y, z)) return;
    const id = g.world.get(x, y, z);
    if (id === B.AIR || id === B.WATER || BLOCKS[id].hard >= 999) return;
    g.withActor(P, () => g.breakBlock(x, y, z));
    this.after();
  }

  call(P, peer, o) {
    const g = this.g;
    const kinds = Object.prototype.hasOwnProperty.call(RPC, o.m) ? RPC[o.m] : null;
    let r = null;
    if (kinds) {
      const args = decodeArgs(g, kinds, o.a);
      if (args) {
        try { r = g.withActor(P, () => g[o.m](...args)); } catch (e) { console.warn('부탁을 들어주지 못했어요', o.m, e); r = null; }
      }
    }
    this.after();
    lan.send(peer, { t: 'ret', id: o.id, r: plain(r) });
  }

  // 참가자가 무언가 바꾼 뒤: 바뀐 것을 바로 보내고 방장 화면도 고친다
  after() {
    if (!this.peers.size) return;
    this.chunks();
    this.state();
    this.g.ui.netRefresh();
  }

  onLeave(peer) {
    const g = this.g;
    const P = this.peers.get(peer);
    if (!P) return;
    this.peers.delete(peer);
    P.online = false; P.peer = null; P.asleep = false;
    g.avatars.remove(P.id);
    for (const a of g.animals.list) if (a.followWho === P.id) a.followWho = undefined;
    g.withActor(null, () => g.toast(`${P.name}님이 나갔어요.`));
    g.sleepCount = -1;
    g.ui.players();
    g.ui.netRefresh();
    g.save();
  }

  kick(P) {
    if (!P || !P.peer) return;
    const peer = P.peer;
    lan.send(peer, { t: 'bye', reason: 'kick' });
    setTimeout(() => { lan.kick(peer); this.onLeave(peer); }, 300);
  }

  // ───── 알리기 ─────
  // P가 null이면 모두에게
  event(P, ev) {
    if (!P) { if (this.peers.size) lan.broadcast({ t: 'ev', ...ev }); return; }
    if (P.online && P.peer) lan.send(P.peer, { t: 'ev', ...ev });
  }
  open(P, kind, tab, data) {
    let d = data || null;
    if (d && d.animal) d = { ...d, animal: d.animal.id };
    this.event(P, { k: 'open', kind, tab: tab || null, data: d });
  }

  // ───── 보내기 ─────
  update(dt) {
    const g = this.g;
    // 다른 사람 모습
    const ids = new Set();
    for (const P of g.players.values()) {
      if (P.local || !P.online || !P.body) continue;
      ids.add(P.id);
      g.avatars.set(P.id, P.name, P.color | 0, P.body.pos, P.body.yaw || 0, P.body.pitch || 0, P.crouch, P.veh | 0, heldOf(P), P.swingN | 0);
    }
    g.avatars.keep(ids);
    this.infoT -= dt;
    if (this.infoT <= 0) { this.infoT = 5; lan.setInfo(this.roomName, this.info()); }
    if (!this.peers.size) { this.fxq.length = 0; g.world.net.clear(); return; }
    this.snapT -= dt;
    if (this.snapT <= 0) { this.snapT = 0.1; this.snapshot(); this.chunks(); }
    this.adT -= dt;
    if (this.adT <= 0) { this.adT = 0.5; this.animalDetails(); }
    this.stT -= dt;
    if (this.stT <= 0) { this.stT = 0.3; this.state(); }
  }
  // 한꺼번에 바뀐 뒤 (밤이 지나간 뒤 등)
  sync() {
    if (!this.peers.size) return;
    this.chunks(); this.animalDetails(); this.state(); this.snapshot();
  }

  dropList() { return this.g.drops.map((d) => [d.nid, d.id, r2(d.pos[0]), r2(d.pos[1]), r2(d.pos[2])]); }

  // 0.1초마다: 시각, 사람 자리, 움직인 동물, 떨어진 물건, 효과
  snapshot() {
    const g = this.g;
    const msg = { t: 's', tm: Math.round(g.time * 10) / 10, p: [] };
    if (g.dogs.list.length) msg.g = g.dogs.snapList();
    for (const P of g.players.values()) {
      if (!P.online) continue;
      if (P.local) msg.p.push([P.id, r2(g.player.body.pos[0]), r2(g.player.body.pos[1]), r2(g.player.body.pos[2]), r2(g.player.yaw), r2(g.player.pitch), g.player.sneak ? 1 : 0, g.drive ? vehicleIndex(g.drive.id) : 0, heldOf(P), g.swingN | 0]);
      else if (P.body) msg.p.push([P.id, r2(P.body.pos[0]), r2(P.body.pos[1]), r2(P.body.pos[2]), r2(P.body.yaw || 0), r2(P.body.pitch || 0), P.crouch ? 1 : 0, P.veh | 0, heldOf(P), P.swingN | 0]);
    }
    const a = [];
    for (const an of g.animals.list) {
      const q = [an.id, Math.round(an.pos[0] * 100), Math.round(an.pos[1] * 100), Math.round(an.pos[2] * 100), Math.round(an.yaw * 100)];
      const l = an.netSent;
      if (l && l[1] === q[1] && l[2] === q[2] && l[3] === q[3] && l[4] === q[4]) continue;
      an.netSent = q;
      a.push(q);
    }
    if (a.length) msg.a = a;
    const dl = this.dropList(), sig = JSON.stringify(dl);
    if (sig !== this.dropSig) { this.dropSig = sig; msg.d = dl; }
    if (this.fxq.length) { msg.f = this.fxq; this.fxq = []; }
    lan.broadcast(msg);
  }

  chunks() {
    const net = this.g.world.net;
    if (!net || !net.size) return;
    const ids = [...net];
    net.clear();
    lan.broadcast({ t: 'c', c: this.g.world.packChunks(ids) });
  }

  // 0.5초마다: 바뀐 동물 정보 (새로 생긴 동물, 없어진 동물)
  animalDetails() {
    const g = this.g, out = [], seen = new Set();
    for (const a of g.animals.list) {
      seen.add(a.id);
      const o = g.animals.one(a);
      o.love = a.love > 0 ? Math.ceil(a.love) : 0;
      o.eatT = a.eatT > 0 ? 1 : 0;
      const { pos, yaw, ...rest } = o;
      const sig = JSON.stringify(rest);
      if (this.sent.get(a.id) === sig) continue;
      this.sent.set(a.id, sig);
      out.push(o);
    }
    const del = [];
    for (const id of this.sent.keys()) if (!seen.has(id)) { del.push(id); this.sent.delete(id); }
    if (out.length || del.length) lan.broadcast({ t: 'ad', l: out, x: del });
  }

  // 바뀐 것만: 목표, 도감, 게시판, 경매, 마을, 날씨, 띄운 섬, 사람들 (모두에게)
  // 가방은 사람마다 따로 그 사람에게만
  state() {
    const g = this.g;
    for (const P of this.peers.values()) {
      const v = { slots: P.inv.slots, size: P.inv.size }, j = JSON.stringify(v) + (P.bagLevel | 0);
      if (j === P.invSig) continue;
      P.invSig = j;
      lan.send(P.peer, { t: 'st', s: { inv: v, bagLevel: P.bagLevel | 0 } });
    }
    const sec = {
      quests: () => g.quests.toJSON(),
      dex: () => g.dex,
      board: () => g.board.toJSON(),
      auction: () => g.auction.toJSON(),
      village: () => g.village,
      trader: () => g.trader.toJSON(),
      weather: () => ({ rain: !!g.weather.rain }),
      cal: () => g.cal0,
      extraIslands: () => g.extraIslands,
      stats: () => g.stats,
      players: () => g.playerList(),
      dogs: () => g.dogs.meta(),
    };
    const out = {};
    let any = false;
    for (const k in sec) {
      const v = sec[k]();
      const j = JSON.stringify(v);
      if (j === this.stSig[k]) continue;
      this.stSig[k] = j; out[k] = v; any = true;
    }
    if (any) lan.broadcast({ t: 'st', s: out });
  }
}
