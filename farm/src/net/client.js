// 같이하기 참가자: 세계는 방장 폰에서 받아 그리고, 내 몸만 여기서 움직인다.
// 쓰기·캐기·사고팔기는 방장 폰에 부탁하고(RPC), 바뀐 결과를 다시 받는다.
import { lan } from './lan.js';
import { RPC, PROTO, encodeArgs, cleanChat } from './rpc.js';
import { Inventory } from '../items.js';
import { Quests } from '../quests.js';
import { Board } from '../board.js';
import { THEMES as FASHION_THEMES } from '../fashion.js';
import { Auction } from '../auction.js';
import { Trader } from '../trader.js';
import { setExtraIslands } from '../terrain.js';
import { setExtraWild } from '../animals.js';
import { chunkXYZ, chunkId, chunkOk } from '../world.js';
import { vehicleIndex } from '../vehicles.js';

const r2 = (v) => Math.round(v * 100) / 100;

export class NetClient {
  constructor(g) {
    this.g = g;
    this.ready = false;
    this.parts = null;
    this.calls = new Map();
    this.nextId = 1;
    this.posT = 0; this.lastPos = '';
    this.drops = new Map(); // 번호 → { id, pos, sprite, age }
    this.bye = null;
  }

  // 방에 들어가 첫 세계를 받을 때까지 기다린다
  connect(room) {
    return new Promise((resolve, reject) => {
      this.wait = { resolve, reject };
      this.waitTimer = setTimeout(() => this.fail('방장 폰이 대답하지 않아요.'), 25000);
      lan.join(room.host, room.port, { msg: (o) => this.onMsg(o), close: (r) => this.onClose(r) })
        .then(() => lan.csend({ t: 'hello', pid: this.g.profile.id, name: this.g.myName, proto: PROTO }))
        .catch((e) => this.fail(e && e.message ? e.message : String(e)));
    });
  }
  fail(msg) {
    if (!this.wait) return;
    clearTimeout(this.waitTimer);
    const w = this.wait;
    this.wait = null;
    w.reject(new Error(msg));
  }

  async stop() {
    this.stopping = true;
    this.ready = false;
    const g = this.g;
    for (const m of Object.keys(RPC)) delete g[m];
    for (const f of this.calls.values()) f(null);
    this.calls.clear();
    for (const d of this.drops.values()) g.scene.remove(d.sprite);
    this.drops.clear();
    g.avatars.clear();
    await lan.leave();
  }

  onClose(reason) {
    if (this.stopping) return;
    const kicked = (this.bye && this.bye.reason === 'kick') || reason === 'kick';
    if (this.wait) { this.fail(kicked ? '방장이 들어오지 못하게 했어요.' : '연결이 끊겼어요.'); return; }
    this.g.leaveGame(kicked ? '방장이 방에서 내보냈어요.' : '방이 닫혔거나 연결이 끊겼어요.');
  }

  // ───── 받기 ─────
  onMsg(o) {
    if (!o || typeof o !== 'object') return;
    if (o.t === 'part') {
      if (o.i === 0) this.parts = [];
      if (!this.parts) return;
      this.parts.push(o.s);
      if (this.parts.length === o.n) {
        const text = this.parts.join('');
        this.parts = null;
        let m = null;
        try { m = JSON.parse(text); } catch { this.fail('세계를 받지 못했어요.'); return; }
        this.onMsg(m);
      }
      return;
    }
    if (o.t === 'reject') { this.fail(o.reason || '들어갈 수 없어요.'); return; }
    if (o.t === 'bye') { this.bye = o; return; }
    if (o.t === 'init') {
      if (this.ready) return;
      try { this.init(o.s); } catch (e) { console.error(e); this.fail('세계를 받지 못했어요: ' + (e.message || e)); }
      return;
    }
    if (!this.ready) return;
    switch (o.t) {
      case 's': this.snap(o); break;
      case 'c': this.chunks(o.c); break;
      case 'ad': this.g.animals.netApply(o.l, o.x); this.g.ui.netRefresh(true); break;
      case 'st': this.state(o.s); break;
      case 'ev': this.event(o); break;
      case 'chat': this.g.onChat(o); break;
      case 'emote': if (o.id !== this.g.me.id) this.g.avatars.emote(String(o.id), String(o.e)); break;
      case 'ret': { const f = this.calls.get(o.id); if (f) { this.calls.delete(o.id); f(o.r); } break; }
      default: break;
    }
  }

  init(s) {
    const g = this.g;
    g.mode = 'client';
    g.hostId = s.hostId;
    const plist = s.plist || [];
    delete s.players;
    g.load(s);
    g.world.net = null;
    this.applyPlayers(plist);
    this.setDrops(s.dropList || []);
    for (const m of Object.keys(RPC)) g[m] = (...args) => this.call(m, args);
    g.rebuildChunks();
    this.ready = true;
    clearTimeout(this.waitTimer);
    const w = this.wait;
    this.wait = null;
    if (w) w.resolve();
  }

  snap(o) {
    const g = this.g;
    // 시계는 조금씩 맞추고, 크게 어긋나면(밤이 지나갔으면) 바로 맞춘다
    const d = o.tm - g.time;
    if (Math.abs(d) > 3) g.time = o.tm; else g.time += d * 0.3;
    const ids = new Set();
    for (const [id, x, y, z, yaw, pitch, crouch, veh, held, sw] of o.p || []) {
      if (id === g.me.id) continue;
      const P = g.players.get(id);
      if (!P) continue;
      ids.add(id);
      g.avatars.set(id, P.name, P.color | 0, [x, y, z], yaw, pitch, crouch, veh | 0, held, sw);
    }
    g.avatars.keep(ids);
    if (o.a) g.animals.netMove(o.a);
    if (o.g) g.dogs.netMove(o.g);
    if (o.d) this.setDrops(o.d);
    if (o.f) this.playFx(o.f);
  }

  chunks(list) {
    const w = this.g.world;
    for (const e of list) {
      w.unpackChunk(e);
      // 경계의 면이 바뀌었을 수 있어 옆 청크도 다시 그린다
      const [cx, cy, cz] = chunkXYZ(e[0]);
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        const x = cx + dx, y = cy + dy, z = cz + dz;
        if (chunkOk(x, y, z)) w.dirty.add(chunkId(x, y, z));
      }
    }
    const s = this.g.ui.sheet;
    if (s && s.kind === 'chest') this.g.ui.netRefresh();
  }

  state(s) {
    const g = this.g;
    // 내 가방만 온다 (가방은 사람마다 따로)
    if (s.bagLevel != null) g.me.bagLevel = s.bagLevel | 0;
    if (s.inv) g.me.inv.slots = Inventory.from({ slots: s.inv.slots }, s.inv.size).slots;
    if (s.quests) { g.quests = Quests.from(s.quests); g.ui.quest(g.quests.cur, g.quests.prog); }
    if (s.dex) g.dex = s.dex;
    if (s.board) {
      g.board = Board.from(s.board);
      // 방장 세계에 꾸미기 대회가 새로 열렸으면 알려 준다
      const f = g.board.fashion, r = f ? f.round : null;
      if (f && this.fSeen !== undefined && r !== this.fSeen) g.toast(`👗 꾸미기 대회가 열렸어요! 주제: 「${FASHION_THEMES[f.theme].name}」 · 게시판 → 대회`, 'gold', 6);
      this.fSeen = r;
    }
    if (s.auction) g.auction = Auction.from(s.auction);
    if (s.village) g.village = s.village;
    if (s.trader) g.trader = Trader.from(s.trader);
    if (s.weather) g.weather.rain = !!s.weather.rain;
    if (Number.isInteger(s.cal)) g.cal0 = s.cal;
    if (s.extraIslands) {
      g.extraIslands = s.extraIslands;
      setExtraIslands(g.extraIslands); setExtraWild(g.extraIslands);
      g.ui.buildCompass();
    }
    if (s.stats) g.stats = s.stats;
    if (s.players) { this.applyPlayers(s.players); g.ui.players(); }
    if (s.dogs) g.dogs.netMeta(s.dogs);
    g.ui.netRefresh();
  }

  applyPlayers(list) {
    const g = this.g, seen = new Set();
    for (const p of list) {
      seen.add(p.id);
      if (p.id === g.me.id) { g.me.buffs = p.buffs || {}; g.me.coins = p.coins | 0; g.me.bed = p.bed || null; g.me.color = p.color | 0; g.me.asleep = !!p.asleep; g.me.name = p.name; continue; }
      let P = g.players.get(p.id);
      if (!P) { P = { id: p.id, local: false }; g.players.set(p.id, P); }
      Object.assign(P, { name: p.name, coins: p.coins | 0, color: p.color | 0, online: !!p.online, asleep: !!p.asleep, bed: p.bed || null });
    }
    for (const id of [...g.players.keys()]) if (!seen.has(id) && id !== g.me.id) g.players.delete(id);
  }

  event(o) {
    const g = this.g;
    switch (o.k) {
      case 'toast': g.ui.toast(o.msg, o.cls, o.time); break;
      case 'sound': g.audio.play(o.name); break;
      case 'swing': g.ui.swing(); break;
      case 'tip': g.tip(o.key, o.title, o.html); break;
      case 'open': {
        let data = o.data;
        if (data && data.animal != null) {
          const a = g.animals.list.find((x) => x.id === data.animal);
          if (!a) break;
          data = { ...data, animal: a };
        }
        if (g.ui.isOpen) g.ui.close();
        g.ui.open(o.kind, o.tab || undefined, data || undefined);
        break;
      }
      case 'sleepwait': g.showSleep(true, o.n, o.all); break;
      case 'sleep': g.sleepDark(); break;
      case 'wake': g.wakeUp(o.text); break;
      default: break;
    }
  }

  // 효과 다시 그리기 (방장 폰에서 일어난 것)
  playFx(list) {
    const g = this.g, fx = g.fx;
    for (const [k, ...a] of list) {
      if (k === 'h') { const an = g.animals.list.find((x) => x.id === a[0]); if (an) fx.hearts(an, a[1]); }
      else if (k === 's') fx.sparkle(a[0], a[1], a[2], a[3]);
      else if (k === 'w') fx.water(a[0], a[1], a[2]);
      else if (k === 'b') fx.burst(a[0], a[1], a[2], a[3], a[4]);
    }
  }

  setDrops(list) {
    const g = this.g, keep = new Set();
    for (const [nid, id, x, y, z] of list) {
      keep.add(nid);
      let d = this.drops.get(nid);
      if (!d) {
        const sprite = g.dropSprite(id);
        if (!sprite) continue;
        d = { id, pos: [x, y, z], sprite, age: Math.random() * 3 };
        this.drops.set(nid, d);
      }
      d.pos = [x, y, z];
    }
    for (const [nid, d] of [...this.drops]) if (!keep.has(nid)) { g.scene.remove(d.sprite); this.drops.delete(nid); }
  }
  drawDrops(dt) {
    for (const d of this.drops.values()) {
      d.age += dt;
      d.sprite.position.set(d.pos[0], d.pos[1] + Math.sin(d.age * 3) * 0.06, d.pos[2]);
    }
  }

  // ───── 보내기 ─────
  update(dt) {
    if (!this.ready) return;
    this.posT -= dt;
    if (this.posT > 0) return;
    this.posT = 0.1;
    const p = this.g.player;
    const d = this.g.drive;
    const m = { t: 'pos', p: p.body.pos.map(r2), y: r2(p.yaw), pi: r2(p.pitch), sel: this.g.inv.sel, c: p.sneak ? 1 : 0, v: d ? vehicleIndex(d.id) : 0, sw: this.g.swingN | 0 };
    const sig = JSON.stringify(m);
    if (sig === this.lastPos && this.posQuiet > 0) { this.posQuiet--; return; }
    this.lastPos = sig; this.posQuiet = 10; // 가만히 있어도 1초에 한 번은 보낸다
    lan.csend(m);
  }
  use(t) {
    const b = t.block;
    lan.csend({ t: 'use', a: t.animal ? t.animal.id : null, b: b ? { x: b.x, y: b.y, z: b.z, prev: b.prev } : null, s: t.sneak ? 1 : 0, sel: this.g.inv.sel, f: Number.isInteger(t.f) ? t.f : null });
  }
  breakAt(x, y, z) { lan.csend({ t: 'break', x, y, z }); }
  emote(e) { lan.csend({ t: 'emote', e }); }
  chat(text) { const m = cleanChat(text); if (m) lan.csend({ t: 'chat', m }); }
  call(m, args) {
    const id = this.nextId++;
    lan.csend({ t: 'call', id, m, a: encodeArgs(RPC[m], args) });
    return new Promise((resolve) => {
      const timer = setTimeout(() => { this.calls.delete(id); resolve(null); }, 8000);
      this.calls.set(id, (r) => { clearTimeout(timer); resolve(r); });
    });
  }
}
