// 게임 본체: 렌더링, 상호작용, 저장
import * as THREE from 'three';
import { WORLD, TIME, PLAYER, PRICES, ANIMAL, TROUGH, WEATHER, BOARD, BAG, VILLAGE, ISLAND_SHOP, CONTEST_TIERS, FACILITY } from './config.js';
import { B, BLOCKS, isReplaceable, isStore, isDoor } from './blocks.js';
import { ITEMS, Inventory, SLOTS, HOTBAR, starterInventory, buyable } from './items.js';
import { World, chunkXYZ, CX, CY, CZ, cropYield, SEED_OF } from './world.js';
import { generate, ISLANDS, islandAt, addIslands, WORLD_VERSION, ISLAND_SUB, setExtraIslands, raiseIsland, placeNear, expandIsland } from './terrain.js';
import { meshChunk } from './mesher.js';
import { unstick, escape, collides } from './physics.js';
import { makeAtlas, itemIcon } from './atlas.js';
import { Player } from './player.js';
import { Input } from './input.js';
import { Animals, BODY, WILD, setExtraWild } from './animals.js';
import { phenotype, SPECIES, TRAITS, PRODUCE, stars, carriers } from './genetics.js';
import { Board, fits, orderText } from './board.js';
import { Auction, requestQuote, minBid } from './auction.js';
import { Quests } from './quests.js';
import { FX, Rain } from './fx.js';
import { Sky } from './sky.js';
import { Audio } from './audio.js';
import { UI, starHTML, geneText, hiddenText, geneHTML, hiddenHTML, esc } from './ui.js';
import { rng, j } from './util.js';
import { RARE_NAME, MUTANTS } from './genetics.js';
import { loadCandidates, writeSave, clearSave, rememberLoaded } from './storage.js';
import { lan } from './net/lan.js';
import { NetHost, cleanName } from './net/host.js';
import { cleanChat } from './net/rpc.js';
import { NetClient } from './net/client.js';
import { Avatars } from './avatars.js';
import { machineWork, machinePlan, machineSeed, MACHINE_GROUND } from './machines.js';

const SET_KEY = 'cloudisle.settings.v1';
const PROFILE_KEY = 'cloudisle.profile.v1'; // 같이하기에서 쓰는 이 기기의 이름표 (id, 별명)
const MP_TIPS_KEY = 'cloudisle.mptips.v1';   // 같이하기 참가자로 본 안내
const { CHUNK } = WORLD;

export class Game {
  constructor() {
    this.canvas = document.getElementById('view');
    this.settings = Object.assign({ sens: 1, autoJump: true, sound: true, hq: true }, readJSON(SET_KEY));
    this.audio = new Audio();
    this.playing = false;
    // 이 기기의 이름표. id는 같이하기 월드에서 내 코인·침대를 찾는 데 쓴다
    this.profile = Object.assign({ id: '', name: '' }, readJSON(PROFILE_KEY));
    if (!this.profile.id) { this.profile.id = 'p' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); this.saveProfile(); }
    this.mode = 'single';   // 'single' 혼자 하기 · 'host' 같이하기 방장 · 'client' 같이하기 참가
    this.slot = 'single';   // 저장 칸
    this.net = null;
    this.actor = null;
    this.mpTips = readJSON(MP_TIPS_KEY) || {};
  }
  saveProfile() { writeJSON(PROFILE_KEY, this.profile); }
  get myName() { return this.profile.name || '농부'; }

  async boot() {
    const bar = document.getElementById('boot-bar');
    const step = (p, msg) => { bar.style.width = p + '%'; if (msg) document.getElementById('boot-msg').textContent = msg; return new Promise((r) => requestAnimationFrame(() => r())); };
    const touch = matchMedia('(pointer: coarse)').matches;
    this.touch = touch;
    const r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance' });
    r.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer = r;
    this.scene = new THREE.Scene();
    this.baseFov = touch ? 78 : 72;
    this.camera = new THREE.PerspectiveCamera(this.baseFov, 1, 0.05, 260);
    this.camera.rotation.order = 'YXZ';
    this.resize();
    addEventListener('resize', () => this.resize());

    await step(10, '텍스처를 그리는 중…');
    const tex = new THREE.CanvasTexture(makeAtlas());
    tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    this.matSolid = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, alphaTest: 0.5 });
    this.matCross = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide });
    this.matWater = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, opacity: 0.72, depthWrite: false });
    this.matGlow = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, alphaTest: 0.5 }); // 랜턴: 밤에도 밝다

    this.sky = new Sky(this.scene);
    this.fx = new FX(this.scene);
    this.rain = new Rain(this.scene);
    this.avatars = new Avatars(this.scene);
    this.ui = new UI(this);
    this.input = new Input(this.canvas, this.ui.el);
    this.input.onKey = (code) => this.onKey(code);
    this.input.onLockChange = (locked) => this.onLock(locked);

    const sel = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)), new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55 }));
    sel.visible = false;
    this.scene.add(sel);
    sel.renderOrder = 10;
    this.selBox = sel;
    this.chunks = new Map();
    this.drops = [];
    this.dropMats = new Map();

    await step(30, '섬을 띄우는 중…');
    // 멀쩡한 저장본 중 가장 최근 것부터 시도 (본 → 바로 전 저장본 → 웹 저장소)
    let ok = false;
    ok = await this.loadSlot('single');
    await step(60, '블록을 쌓는 중…');
    this.buildAllChunks();
    await step(100);

    document.getElementById('boot').hidden = true;
    this.hasSave = ok;
    this.showTitle();
    this.applySettings();
    this.last = performance.now();
    this.fpsT = 0; this.fpsN = 0;
    this.renderer.setAnimationLoop(() => this.frame());

    addEventListener('visibilitychange', () => { if (document.hidden && this.playing) this.save(); });
    addEventListener('pagehide', () => { if (this.playing) this.save(); });
    // 안드로이드 뒤로 가기 (MainActivity가 부른다). false면 앱을 닫는다.
    window.__onBack = () => {
      if (this.ui.isOpen) { this.ui.close(); return true; }
      if (this.playing) { this.ui.open('menu'); return true; }
      return false;
    };
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    const cap = this.touch ? (this.settings.hq ? 1.5 : 1) : (this.settings.hq ? 2 : 1.25);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, cap));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  applySettings() {
    this.input.sens = this.settings.sens;
    if (this.player) this.player.autoJump = this.settings.autoJump;
    this.audio.muted = !this.settings.sound;
    this.resize();
    localStorage.setItem(SET_KEY, JSON.stringify(this.settings));
  }

  // ───── 사람 (같이하기에서는 여러 명) ─────
  // 코인·침대·가방은 사람마다 따로, 동물·밭·상자는 모두 함께 쓴다
  makeMe(coins, bed) {
    const me = { id: this.profile.id, name: this.myName, coins: coins | 0, bed: Array.isArray(bed) ? bed : null, inv: null, bagLevel: 0, local: true, online: true, color: 0 };
    this.me = me;
    this.players = new Map([[me.id, me]]);
    this.actor = me;
    return me;
  }
  get coins() { return (this.actor || this.me).coins; }
  set coins(v) { (this.actor || this.me).coins = v; }
  get bed() { return (this.actor || this.me).bed; }
  set bed(v) { (this.actor || this.me).bed = v; }
  // 가방도 사람마다 (같이하기에서 동물·밭·상자는 함께 쓴다)
  get inv() { const a = this.actor || this.me; return a ? a.inv : null; }
  set inv(v) { (this.actor || this.me).inv = v; }
  get bagLevel() { const a = this.actor || this.me; return a ? a.bagLevel | 0 : 0; }
  set bagLevel(v) { (this.actor || this.me).bagLevel = v; }
  playerById(id) { return (id && this.players.get(id)) || null; }
  // 지금 행동하는 사람의 몸 (방장 폰에서 참가자 대신 일을 할 때는 그 사람)
  actorBody() { const a = this.actor; return a && !a.local && a.body ? a.body : this.player.body; }
  heldOf(P) { const inv = P.inv, sl = inv && inv.slots[inv.sel]; return sl ? sl.id : null; }
  // 동물이 바라보는 사람들
  simPlayers() {
    const out = [];
    for (const P of this.players.values()) {
      if (!P.online) continue;
      const pos = P.local ? this.player.body.pos : P.body && P.body.pos;
      if (pos) out.push({ id: P.id, pos, held: this.heldOf(P) });
    }
    if (!out.length) out.push({ id: this.me.id, pos: this.player.body.pos, held: this.heldOf(this.me) });
    return out;
  }
  // 참가자 대신 일하기: 그 사람의 코인·가방·몸으로 바꿔 두고 fn을 부른다
  withActor(P, fn) {
    const prevA = this.actor;
    this.actor = P;
    try { return fn(); } finally { this.actor = prevA; }
  }
  // 보여 주기: 하는 사람에게만. actor가 null(세계에서 저절로 일어난 일)이면 모두에게
  toast(msg, cls, time) {
    const a = this.actor;
    if (this.mode === 'host' && this.net && a !== this.me) { this.net.event(a, { k: 'toast', msg, cls, time }); if (a) return; }
    this.ui.toast(msg, cls, time);
  }
  sound(name) {
    const a = this.actor;
    if (this.mode === 'host' && this.net && a !== this.me) { this.net.event(a, { k: 'sound', name }); if (a) return; }
    this.audio.play(name);
  }
  swing() {
    const a = this.actor;
    if (this.mode === 'host' && this.net && a && a !== this.me) { this.net.event(a, { k: 'swing' }); return; }
    this.ui.swing();
  }
  openFor(kind, tab, data) {
    const a = this.actor;
    if (this.mode === 'host' && this.net && a && a !== this.me) { this.net.open(a, kind, tab, data); return; }
    this.ui.open(kind, tab, data);
  }

  // ───── 새 게임 / 불러오기 ─────
  setupCommon() {
    this.r = rng((Date.now() & 0xffffff) ^ 0x5a5a);
    if (this.animals) for (const a of [...this.animals.list]) this.animals.remove(a);
    for (const d of this.drops) this.scene.remove(d.sprite);
    this.drops = [];
    const self = this;
    this.animals = new Animals(this.scene, {
      get world() { return self.world; },
      get r() { return self.r; },
      get fx() { return self.fx; },
      fxLocal: () => this.fxRaw || this.fx,
      now: () => this.time,
      daylight: () => this.sky.daylight,
      camPos: () => this.camera.position,
      players: () => this.simPlayers(),
      actorId: () => (this.actor ? this.actor.id : undefined),
      give: (id, n) => this.give(id, n),
      drop: (id, pos) => this.spawnDrop(id, pos),
      event: (t, d) => this.event(t, d),
      toast: (m, c) => this.toast(m, c),
    });
    this.me.body = this.player.body;
    this.actor = this.me;
    if (this.avatars) this.avatars.clear();
    this.breakT = 0; this.breakKey = '';
    this.island = null;
    this.useRepeat = 0;
    this.worldTickT = 0;
    this.saveT = 30;
    this.soundT = 5;
    this.appleT = 20;
    this.rainT = 0;
    this.rainAmt = this.weather && this.weather.rain ? 1 : 0;
    this.track = null;
    this.trackFx = 0;
    this.auctionT = 0;
    if (this.ui) this.ui.buildCompass(); // 띄운 섬이 나침반에 나오게
  }

  fresh() {
    this.extraIslands = [];
    setExtraIslands([]); setExtraWild([]);
    this.world = new World();
    const info = generate(this.world, 20261204);
    this.spawn = info.spawn;
    this.makeMe(20, null);
    this.time = TIME.START * TIME.DAY;
    this.inv = starterInventory();
    this.player = new Player(this.spawn);
    this.player.yaw = 0;
    this.quests = new Quests();
    this.dex = {};
    this.stats = {};
    this.board = new Board();
    this.tips = {};
    this.weather = { rain: false, t: 260 };
    this.worldVer = WORLD_VERSION;
    this.migrated = null;
    this.village = { give: {}, built: {}, pos: {} };
    this.auction = new Auction();
    this.bagLevel = 0;
    this.news03 = false;
    this.setupCommon();
    this.animals.populate();
    for (const a of this.animals.list) if (a.tamed) this.addDex(a, true);
    this.world.markAllDirty();
  }

  load(s) {
    if (!s || s.v !== 1) throw new Error('버전이 다릅니다');
    this.extraIslands = Array.isArray(s.extraIslands) ? s.extraIslands.filter((e) => e && ISLAND_SHOP.KINDS[e.kind]) : [];
    setExtraIslands(this.extraIslands); setExtraWild(this.extraIslands);
    const w = new World();
    w.load(s.world);
    this.world = w;
    this.spawn = s.spawn;
    this.makeMe(s.coins, s.bed);
    this.loadPlayers(s.players);
    this.time = s.time;
    this.bagLevel = Math.min(BAG.PRICES.length, s.bagLevel | 0);
    this.inv = Inventory.from(s.inv, SLOTS + BAG.STEP * this.bagLevel);
    this.player = new Player(s.player.pos);
    this.player.yaw = s.player.yaw; this.player.pitch = s.player.pitch;
    this.quests = Quests.from(s.quests);
    this.dex = s.dex || {};
    this.stats = s.stats || {};
    this.board = Board.from(s.board);
    this.tips = s.tips || (s.worldVer ? {} : { welcome: true }); // 예전부터 하던 사람에게는 첫 인사를 건너뛴다
    this.weather = s.weather && typeof s.weather.t === 'number' ? s.weather : { rain: false, t: 200 };
    this.worldVer = s.worldVer || 1;
    this.migrated = null;
    this.news03 = !s.village; // 0.2까지의 저장 파일: 새로 생긴 것을 한 번 알려 준다
    const v = s.village || {};
    this.village = { give: v.give || {}, built: v.built || {}, pos: v.pos || {} };
    this.auction = Auction.from(s.auction);
    // 0.3 저장 파일: 경매에서 부른 사람·올린 사람은 이 기기 주인
    for (const l of this.auction.lots) {
      if (l.leader === 'me' && !l.pid) l.pid = this.me.id;
      if (l.src === 'mine' && !l.seller) l.seller = this.me.id;
      if (l.auto && !l.autoPid) l.autoPid = this.me.id;
    }
    this.setupCommon();
    this.animals.load(s.animals);
    // 예전 세계: 새 섬과 게시판을 더하고 그 섬의 야생 동물을 풀어 놓는다
    if (this.worldVer < WORLD_VERSION) {
      const added = addIslands(w, this.worldVer, undefined, [this.player.body.pos, this.spawn, ...(this.bed ? [[this.bed[0], this.bed[1] + 1, this.bed[2]]] : [])].filter(Boolean));
      for (const id of added) if (WILD[id]) for (let i = 0; i < WILD[id].count; i++) this.animals.spawnWild(id);
      this.worldVer = WORLD_VERSION;
      this.migrated = added.filter((id) => ISLAND_SUB[id]);
    }
    for (const d of s.drops || []) if (ITEMS[d.id]) this.spawnDrop(d.id, d.pos);
    // 저장된 자리가 블록 속이면 (새 블록이 생겼거나 끼인 채 저장됐으면) 꺼낸다
    escape(this.player.body, w);
    for (const a of this.animals.list) escape(a.body, w);
  }

  // 저장할 것 전부 (같이하기 참가자에게 보내는 첫 세계도 이것으로 만든다)
  saveObject() {
    return {
        v: 1, savedAt: Date.now(), track: this.track, time: Math.round(this.time), coins: this.coins, spawn: this.spawn, bed: this.bed,
        world: this.world.serialize(), inv: this.inv.toJSON(),
        player: { pos: this.player.body.pos.map((v) => +v.toFixed(2)), yaw: +this.player.yaw.toFixed(3), pitch: +this.player.pitch.toFixed(3) },
        animals: this.animals.toJSON(), quests: this.quests.toJSON(), dex: this.dex, stats: this.stats,
        board: this.board.toJSON(), tips: this.tips, weather: { rain: this.weather.rain, t: Math.round(this.weather.t) }, worldVer: this.worldVer,
        village: this.village, auction: this.auction.toJSON(), bagLevel: this.bagLevel, extraIslands: this.extraIslands,
        drops: this.drops.map((d) => ({ id: d.id, pos: d.pos.map((v) => +v.toFixed(2)) })),
      };
  }
  save() {
    if (this.mode === 'client') return; // 같이하기 세계는 방장 폰에만 저장된다
    try {
      const s = this.saveObject();
      if (this.mode === 'host') s.players = this.savePlayers();
      writeSave(s, this.slot);
      this.hasSave = true;
    } catch (e) {
      console.warn(e);
      this.ui.toast('저장하지 못했어요: ' + e.message);
    }
  }
  // 같이하기 월드: 다른 사람들의 코인·침대·자리
  savePlayers() {
    const out = {};
    for (const P of this.players.values()) {
      if (P === this.me) continue;
      const b = P.body;
      out[P.id] = { name: P.name, coins: P.coins | 0, bed: P.bed, color: P.color | 0, inv: P.inv ? P.inv.toJSON() : null, bagLevel: P.bagLevel | 0, pos: b ? b.pos.map((v) => +v.toFixed(2)) : null, yaw: b ? +(b.yaw || 0).toFixed(2) : 0 };
    }
    return out;
  }
  loadPlayers(o) {
    for (const [id, p] of Object.entries(o || {})) {
      if (!p || id === this.me.id) continue;
      const bagLevel = Math.min(BAG.PRICES.length, p.bagLevel | 0);
      // 0.4.0 같이하기 세계: 가방을 함께 썼으므로 처음 받는 물건으로 시작한다
      const inv = p.inv ? Inventory.from(p.inv, SLOTS + BAG.STEP * bagLevel) : starterInventory();
      this.players.set(id, { id, name: String(p.name || '농부').slice(0, 10), coins: p.coins | 0, bed: Array.isArray(p.bed) ? p.bed : null, color: p.color | 0, inv, bagLevel, online: false, local: false,
        body: { pos: Array.isArray(p.pos) ? p.pos.slice() : this.spawn.slice(), yaw: +p.yaw || 0, pitch: 0, hw: PLAYER.WIDTH / 2, h: PLAYER.HEIGHT } });
    }
  }

  // 저장 칸 불러오기 (없거나 다 깨졌으면 새 세계). 불러왔으면 true
  async loadSlot(slot) {
    this.slot = slot;
    let ok = false;
    for (const saved of await loadCandidates(slot)) {
      try { this.load(saved); rememberLoaded(saved, slot); ok = true; break; } catch (e) { console.warn('저장 파일을 읽지 못했습니다', e); }
    }
    if (!ok) this.fresh();
    return ok;
  }
  // 세계를 통째로 바꾼 뒤 블록을 다시 그린다
  rebuildChunks() {
    for (const [, c] of this.chunks) this.disposeChunk(c);
    this.chunks.clear();
    this.buildAllChunks();
  }

  // ───── 화면 전환 ─────
  showTitle() {
    this.playing = false;
    document.getElementById('hud').hidden = true;
    const t = document.getElementById('title');
    t.hidden = false;
    const cont = document.getElementById('t-continue');
    cont.textContent = this.hasSave ? '이어하기' : '시작하기';
    const meta = document.getElementById('t-meta');
    meta.innerHTML = (this.titleNote ? `<b>${esc(this.titleNote)}</b><br>` : '') + (this.hasSave ? `${Math.floor(this.time / TIME.DAY) + 1}일차 · 동물 ${this.animals.list.filter((a) => a.tamed).length}마리 · <span class="coin"></span>${this.coins}` : '하늘에 뜬 섬을 넓히고, 동물을 길들이고, 나만의 품종을 만들어 보세요.');
    this.titleNote = '';
    cont.onclick = () => this.start();
    document.getElementById('t-multi').onclick = () => { this.audio.unlock(); this.ui.open('lan'); };
    document.getElementById('t-new').hidden = !this.hasSave;
    document.getElementById('t-new').onclick = () => {
      if (!confirm('지금까지의 목장이 지워지고 처음부터 시작합니다. 괜찮을까요?')) return;
      clearSave();
      for (const [, c] of this.chunks) this.disposeChunk(c);
      this.chunks.clear();
      this.fresh();
      this.buildAllChunks();
      this.hasSave = false;
      this.start();
    };
    document.getElementById('t-help').onclick = () => { this.audio.unlock(); this.ui.open('help'); };
  }
  toTitle() {
    if (this.mode !== 'single') { this.leaveGame(); return; }
    this.save(); if (document.pointerLockElement) document.exitPointerLock(); this.showTitle();
  }

  // ───── 같이하기 (같은 Wi-Fi, 방장 폰이 서버) ─────
  // 방 열기. fresh: 새 같이하기 세계로 시작
  async hostGame(fresh) {
    if (!(await lan.permission())) { this.ui.toast('근처 기기 권한을 허락해야 같이할 수 있어요.'); return false; }
    this.ui.close();
    this.mode = 'host';
    if (fresh) { await clearSave('multi'); this.slot = 'multi'; this.fresh(); }
    else await this.loadSlot('multi');
    this.rebuildChunks();
    this.net = new NetHost(this);
    try { await this.net.start(); } catch (e) {
      console.warn(e);
      await this.backToSingle('방을 열지 못했어요: ' + (e && e.message ? e.message : e));
      return false;
    }
    this.start();
    this.save();
    return true;
  }
  // 방에 들어가기. room: { host, port, name }
  async joinGame(room) {
    if (!(await lan.permission())) { this.ui.toast('근처 기기 권한을 허락해야 같이할 수 있어요.'); return false; }
    const net = new NetClient(this);
    this.net = net;
    try { await net.connect(room); } catch (e) {
      console.warn(e);
      await this.backToSingle('들어가지 못했어요: ' + (e && e.message ? e.message : e));
      return false;
    }
    this.ui.close();
    this.start();
    return true;
  }
  // 같이하기를 마치고 처음 화면(혼자 하기 세계)으로
  async leaveGame(note) {
    if (this.leaving) return;
    this.leaving = true;
    try {
      if (this.mode === 'host') this.save();
      await this.backToSingle(note);
    } finally { this.leaving = false; }
  }
  async backToSingle(note) {
    this.playing = false;
    if (document.pointerLockElement) document.exitPointerLock();
    const net = this.net;
    this.net = null;
    if (net) await net.stop();
    this.ui.close();
    this.ui.chatReset();
    if (this.sleeping) { const el = document.getElementById('sleep'); el.classList.remove('on'); el.hidden = true; this.sleeping = false; }
    this.passingNight = false;
    this.mode = 'single';
    this.avatars.clear();
    this.hasSave = await this.loadSlot('single');
    this.rebuildChunks();
    this.titleNote = note || '';
    this.showTitle();
  }
  // ───── 채팅 (같이하기) ─────
  sendChat(text) {
    const m = cleanChat(text);
    if (!m || !this.net) return false;
    if (this.mode === 'host') this.net.chat(this.me, m); else this.net.chat(m);
    return true;
  }
  // 방장이 나눠 준 채팅 한 줄 (내가 보낸 것도 돌아온다)
  onChat(o) {
    if (!o || typeof o.m !== 'string') return;
    const m = cleanChat(o.m);
    if (!m) return;
    const id = String(o.id || ''), mine = id === this.me.id;
    this.ui.chatAdd({ id, name: cleanName(o.name), color: o.color | 0, m, me: mine });
    if (!mine) { this.avatars.say(id, m); this.audio.play('chat'); }
  }

  // 들어와 있는 사람들 (같이하기 화면용)
  playerList() {
    return [...this.players.values()].map((P) => ({ id: P.id, name: P.name, coins: P.coins | 0, color: P.color | 0, online: !!P.online, asleep: !!P.asleep, host: P.id === this.hostId, bed: P.bed }));
  }

  start() {
    this.audio.unlock();
    document.getElementById('title').hidden = true;
    document.getElementById('hud').hidden = false;
    document.getElementById('touch-ui').hidden = !this.input.touch;
    document.body.classList.toggle('touch', this.input.touch);
    this.playing = true;
    this.input.enabled = true;
    this.player.autoJump = this.settings.autoJump;
    this.ui.hotSig = '';
    this.ui.quest(this.quests.cur, this.quests.prog);
    if (!this.input.touch) this.input.requestLock();
    this.ui.banner(this.mode === 'single' ? '구름섬 목장' : '같이하기', `${Math.floor(this.time / TIME.DAY) + 1}일차`);
    this.ui.players();
    setTimeout(() => {
      this.tip('welcome', '구름섬 목장에 온 걸 환영해요!', (this.input.touch ? '왼쪽 아래를 끌어 걷고, 오른쪽을 끌어 둘러봐요. 짧게 탭하면 쓰고, 길게 누르면 캐요.' : 'WASD로 걷고 마우스로 둘러봐요. 오른쪽 클릭으로 쓰고, 왼쪽 클릭을 누르고 있으면 캐요.') + ' 왼쪽 위 <b>목표</b>를 하나씩 따라가면 목장 일을 배울 수 있어요.');
      if (this.news03) this.tip('news03', '새로운 것이 생겼어요!', '출하 상자에 <b>건축</b>(유리·문·랜턴…)과 <b>시설</b>(스프링클러·자동 급식기·육아방·수거함·가방 늘리기) 탭이 생겼어요. 게시판의 <b>마을</b> 탭에서 코인을 기부하면 <b>경매장</b>·<b>구름 정류장</b>·<b>방앗간</b>을 지을 수 있어요. 품평회는 <b>지역·전국</b> 등급이 열렸어요.');
      const mpText = '<b>동물·밭·상자는 함께</b> 쓰고 <b>가방과 코인은 사람마다 따로</b>예요. 물건은 상자에 넣어 나눠 가져요. 밤에는 <b>모두 잠들어야</b> 아침이 와요. <b>채팅</b> 단추(PC: Enter)로 이야기해요.';
      if (this.mode === 'host') this.tip('mp_host2', '방을 열었어요', `같은 Wi-Fi에 있는 친구가 <b>같이하기 → 방 찾기</b>에서 들어올 수 있어요. ${mpText} 이 세계는 이 폰에만 저장돼요.`);
      if (this.mode === 'client') this.tip('mp_join2', '같이하기', `${mpText} 세계는 방장 폰에 저장돼요.`);
      if (this.migrated && this.migrated.length) this.tip('newisle', '새 섬이 생겼어요!', `<b>과수원섬</b>(북동쪽, 돼지), <b>연못섬</b>(남쪽, 오리), <b>언덕섬</b>(서쪽, 토끼)이 떠올랐어요. 출하 상자 옆에는 주문과 품평회가 열리는 <b>게시판</b>이 생겼어요.`);
    }, 800);
    this.save();
    try { if (this.input.touch && document.documentElement.requestFullscreen && !window.Capacitor) document.documentElement.requestFullscreen().catch(() => {}); } catch { /* 무시 */ }
  }

  onSheet(open) {
    if (open && document.pointerLockElement) document.exitPointerLock();
    document.body.classList.toggle('sheet-open', open);
    this.input.enabled = !open && this.playing;
    this.input.breaking = false;
    if (!open && this.playing && !this.input.touch) this.input.requestLock();
    this.updatePlayHint();
  }
  onLock(locked) { this.updatePlayHint(); }
  updatePlayHint() {
    const h = document.getElementById('play-hint');
    const show = this.playing && !this.input.touch && !this.input.locked && !this.ui.isOpen && !this.ui.chatOpen && !this.sleeping;
    h.hidden = !show;
    h.onclick = () => this.input.requestLock();
  }

  onKey(code) {
    if (!this.playing) return false;
    // 채팅 칸이 열려 있으면 Esc로 닫기만 한다
    if (this.ui.chatOpen) { if (code === 'Escape') { this.ui.closeChat(); return true; } return false; }
    if ((code === 'Enter' || code === 'NumpadEnter' || code === 'KeyT') && this.mode !== 'single' && !this.ui.isOpen) { this.ui.openChat(); return true; }
    if (code === 'Escape') {
      if (this.ui.isOpen) { this.ui.close(); return true; }
      this.ui.open('menu');
      return true;
    }
    if (code === 'KeyE' || code === 'KeyI') { if (this.ui.isOpen && this.ui.sheet.kind === 'bag') this.ui.close(); else { this.ui.close(); this.ui.open('bag'); } return true; }
    if (code === 'KeyG') { if (this.ui.isOpen && this.ui.sheet.kind === 'dex') this.ui.close(); else { this.ui.close(); this.ui.open('dex'); } return true; }
    if (this.ui.isOpen) return false;
    const m = /^Digit([1-9])$/.exec(code);
    if (m) { this.selectSlot(+m[1] - 1); return true; }
    return false;
  }

  selectSlot(i) { this.inv.sel = i; this.audio.play('click'); this.breakT = 0; }

  // ───── 청크 ─────
  buildAllChunks() {
    this.world.markAllDirty();
    this.flushChunks(Infinity);
  }
  flushChunks(limit) {
    if (!this.world.dirty.size) return;
    // 가까운 청크부터
    const p = this.player ? this.player.body.pos : [64, 30, 64];
    const ids = [...this.world.dirty];
    if (limit < ids.length) ids.sort((a, b) => cdist(a, p) - cdist(b, p));
    let n = 0;
    for (const id of ids) {
      if (n++ >= limit) break;
      this.world.dirty.delete(id);
      this.buildChunk(id);
    }
  }
  buildChunk(id) {
    const [cx, cy, cz] = chunkXYZ(id);
    const m = meshChunk(this.world, cx, cy, cz);
    let c = this.chunks.get(id);
    if (!c) { c = { solid: null, cross: null, water: null, glow: null }; this.chunks.set(id, c); }
    c.solid = this.setMesh(c.solid, m.solid, this.matSolid, cx, cy, cz);
    c.cross = this.setMesh(c.cross, m.cross, this.matCross, cx, cy, cz);
    c.water = this.setMesh(c.water, m.water, this.matWater, cx, cy, cz);
    c.glow = this.setMesh(c.glow, m.glow, this.matGlow, cx, cy, cz);
    if (c.water) c.water.renderOrder = 2;
  }
  setMesh(mesh, buf, mat, cx, cy, cz) {
    if (!buf.n) { if (mesh) { this.scene.remove(mesh); mesh.geometry.dispose(); } return null; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(buf.col, 3));
    g.setIndex(buf.idx);
    g.computeBoundingSphere();
    if (mesh) { mesh.geometry.dispose(); mesh.geometry = g; return mesh; }
    const m = new THREE.Mesh(g, mat);
    m.position.set(cx * CHUNK, cy * CHUNK, cz * CHUNK);
    m.matrixAutoUpdate = false; m.updateMatrix();
    this.scene.add(m);
    return m;
  }
  disposeChunk(c) { for (const m of [c.solid, c.cross, c.water, c.glow]) if (m) { this.scene.remove(m); m.geometry.dispose(); } }

  // ───── 매 프레임 ─────
  frame() {
    const now = performance.now();
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (dt > 0.1) dt = 0.1;

    const free = this.playing && !this.ui.isOpen && !this.sleeping;
    if (!this.playing) this.titleCam(dt);
    else if (this.mode === 'single') {
      if (free) { this.simStep(dt); this.step(dt); }
      else {
        this.fx.update(dt); // 혼자 할 때는 창이 열려 있으면 세계가 멈춘다
        // 경매장 창을 보고 있는 동안에는 경매가 계속 진행된다 (시계도 흐른다)
        if (this.ui.isOpen && this.ui.sheet.kind === 'auction' && !this.sleeping) {
          this.time += dt;
          this.updateAuction(dt);
          this.ui.auctionTick();
        }
      }
    } else {
      // 같이하기: 창을 열어도, 자고 있어도 세계는 흐른다
      if (this.mode === 'host') { if (!this.passingNight) this.simStep(dt); }
      else this.clientSim(dt);
      if (free) this.step(dt);
      else { this.fx.update(dt); this.ui.clock(this.time); this.ui.coins(this.coins); }
      if (this.ui.isOpen && this.ui.sheet.kind === 'auction') this.ui.auctionTick();
      this.avatars.update(dt, this.sky.daylight);
      if (this.net) this.net.update(dt);
    }

    this.flushChunks(this.playing ? 3 : 8);
    const eye = this.camera.position;
    this.sky.update((this.time / TIME.DAY) % 1, eye, dt, this.rainAmt || 0);
    const dl = this.sky.daylight;
    this.matSolid.color.setScalar(dl); this.matCross.color.setScalar(dl); this.matWater.color.setScalar(Math.max(0.35, dl));
    this.rain.update(dt, eye, this.rainAmt || 0, this.world);
    for (const m of this.dropMats.values()) m.color.setScalar(Math.max(0.5, dl));
    this.renderer.render(this.scene, this.camera);
    this.ui.tick(dt);
    this.autoQuality(dt);
  }

  autoQuality(dt) {
    if (!this.playing || this.qualityChecked) return;
    this.fpsT += dt; this.fpsN++;
    if (this.fpsT > 6) {
      this.qualityChecked = true;
      const fps = this.fpsN / this.fpsT;
      if (fps < 32 && this.settings.hq) { this.settings.hq = false; this.applySettings(); this.ui.toast('화면이 느려서 화질을 낮췄어요. 메뉴에서 바꿀 수 있어요.'); }
    }
  }

  titleCam(dt) {
    this.time += dt * 4;
    const t = performance.now() / 1000 * 0.06;
    this.camera.position.set(64 + Math.sin(t) * 34, 44, 64 + Math.cos(t) * 34);
    this.camera.lookAt(64, 28, 64);
    this.animals.update(dt);
    this.fx.update(dt);
  }

  // 세계 흐르기 (혼자 하기·방장). 이 안에서 일어난 일은 '모두에게' 알린다
  simStep(dt) {
    this.actor = null;
    try {
      this.time += dt;
      this.worldTickT += dt;
      if (this.worldTickT >= 0.5) { this.world.tick(this.worldTickT, this.time); this.worldTickT = 0; this.autoHarvestFx(); }
      this.animals.update(dt);
      this.updateDrops(dt);
      this.updateWeather(dt);
      this.updateBoard();
      this.updateAuction(dt);
      this.dropApples(dt);
      if (this.mode === 'host') this.checkSleepers();
      this.saveT -= dt;
      if (this.saveT <= 0) { this.saveT = 30; this.save(); }
    } finally { this.actor = this.me; }
  }
  // 참가자: 세계는 방장 폰이 흘리고, 여기서는 받은 것을 그린다
  clientSim(dt) {
    this.time += dt;
    this.animals.remoteUpdate(dt);
    if (this.net) this.net.drawDrops(dt);
    this.rainAmt += ((this.weather.rain ? 1 : 0) - this.rainAmt) * Math.min(1, dt * 0.4);
    this.ui.weather(this.weather.rain);
  }

  // 내 몸 움직이기, 둘러보기, 조준 (창이 닫혀 있을 때)
  step(dt) {
    const input = this.input, p = this.player;
    input.poll();
    const look = input.takeLook();
    p.yaw -= look.dx;
    p.pitch = Math.max(-1.55, Math.min(1.55, p.pitch - look.dy));
    const wh = input.takeWheel();
    if (wh) this.selectSlot((this.inv.sel + wh + 9) % 9);
    p.update(dt, input, this.world);
    // 블록 속에 끼어 움직일 수 없으면 잠깐 뒤 가까운 빈 곳으로 꺼낸다
    const pb = p.body;
    if (collides(this.world, pb.pos[0], pb.pos[1], pb.pos[2], pb.hw, pb.h, pb.tallFence)) {
      this.stuckT = (this.stuckT || 0) + dt;
      if (this.stuckT > 0.3) { escape(pb, this.world); this.stuckT = 0; }
    } else this.stuckT = 0;

    if (p.body.pos[1] < PLAYER.VOID_Y) this.respawn();

    const e = p.eye();
    this.camera.position.set(e[0], e[1], e[2]);
    this.camera.rotation.set(p.pitch, p.yaw, 0);
    // 달리면 시야가 조금 넓어진다
    const fov = this.baseFov + (p.running && Math.hypot(pb.vel[0], pb.vel[2]) > PLAYER.WALK * 0.9 ? 8 : 0);
    if (Math.abs(fov - this.camera.fov) > 0.05) { this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 8); this.camera.updateProjectionMatrix(); }

    this.fx.update(dt);
    this.aim(dt);
    this.checkIsland();
    this.animalSounds(dt);
    this.updateTrack(dt);
    this.watchTips();

    this.ui.hotbar();
    this.ui.clock(this.time);
    this.ui.coins(this.coins);
    this.ui.compass(p.yaw);
  }

  // ───── 날씨 ─────
  updateWeather(dt) {
    const w = this.weather;
    w.t -= dt;
    if (w.t <= 0) {
      const span = (a) => a[0] + this.r() * (a[1] - a[0]);
      if (w.rain) { w.rain = false; w.t = span(WEATHER.CLEAR); }
      else if (this.r() < WEATHER.RAIN_CHANCE) { w.rain = true; w.t = span(WEATHER.RAIN); this.tip('rain', '비가 와요', '비가 오면 하늘이 뚫린 밭은 <b>저절로 젖어요</b>. 물뿌리개를 쉬게 해도 돼요.'); }
      else w.t = span(WEATHER.CLEAR);
    }
    this.rainAmt += ((w.rain ? 1 : 0) - this.rainAmt) * Math.min(1, dt * 0.4);
    if (w.rain && this.rainAmt > 0.5) {
      this.rainT -= dt;
      if (this.rainT <= 0) { this.rainT = 2; this.world.rain(this.time); }
    }
    this.ui.weather(w.rain);
  }

  // ───── 게시판 ─────
  boardDay() { return Math.floor(this.time / TIME.DAY - 0.25); } // 아침 6시에 바뀐다
  boardInfo() {
    const tamed = {}, adults = {}, colors = {}, best = {};
    for (const a of this.animals.list) {
      if (!a.tamed) continue;
      const sp = a.species;
      tamed[sp] = (tamed[sp] || 0) + 1;
      if (a.age < 1) continue;
      adults[sp] = (adults[sp] || 0) + 1;
      (colors[sp] || (colors[sp] = [])).includes(a.ph.color) || colors[sp].push(a.ph.color);
      const b = best[sp] || (best[sp] = {});
      for (const k in TRAITS) b[k] = Math.max(b[k] || 0, stars(a.genes[k]));
    }
    return { tamed, adults, colors, best, dex: this.dex };
  }
  updateBoard() {
    const day = this.boardDay();
    const period = Math.floor(day / BOARD.CONTEST_DAYS);
    if (day === this.board.day && this.board.contests.every((c) => c && c.period === period)) return;
    const hadOrders = this.board.day >= 0;
    if (this.board.update(day, this.boardInfo(), this.r) && hadOrders && this.tips.board) this.toast('게시판에 새 주문이 걸렸어요.', 'good');
  }
  deliverItem(o) {
    if (o.done || o.type !== 'item' || !this.inv.remove(o.item, o.n)) return false;
    this.finishOrder(o);
    return true;
  }
  deliverAnimal(o, a) {
    if (o.done || !fits(o, a) || !this.animals.list.includes(a)) return false;
    if (this.track === a.id) this.track = null;
    this.animals.remove(a);
    this.finishOrder(o);
    return true;
  }
  finishOrder(o) {
    o.done = true;
    this.board.done++;
    this.coins += o.reward;
    for (const [k, n] of Object.entries(o.extra || {})) this.give(k, n);
    const extra = Object.entries(o.extra || {}).map(([k, n]) => ` + ${ITEMS[k].name} ${n}개`).join('');
    this.toast(`${o.who}: 고마워요! (${orderText(o)}) 보상 ${o.reward}코인${extra}`, 'good', 4.5);
    this.sound('quest');
    this.questEvent('order');
  }
  discardOrder(o) { o.done = true; o.discarded = true; }
  // 품평회 나가기 (tier: 0 동네, 1 지역, 2 전국). 참가비를 낸다
  enterContest(a, tier = 0) {
    const fee = CONTEST_TIERS[tier].fee;
    const c = this.board.contests[tier];
    if (!c || c.entered || !this.board.unlocked(tier)) return null;
    if (this.coins < fee) { this.toast(`참가비 ${fee}코인이 모자라요.`); return null; }
    const res = this.board.enter(a, tier);
    if (!res) return null;
    this.coins -= fee;
    this.coins += res.reward.coins;
    for (const [k, n] of Object.entries(res.reward.items)) this.give(k, n);
    if (res.place <= 3) {
      // 더 높은 등급, 더 좋은 순위를 남긴다
      const better = (a.trophyTier || 0) < tier || ((a.trophyTier || 0) === tier && res.place < (a.trophy || 9));
      if (better) { a.trophy = res.place; a.trophyTier = tier; }
      this.fx.sparkle(a.pos[0], a.pos[1] + a.body.h, a.pos[2], 12);
    }
    this.sound(res.place === 1 ? 'birth' : 'quest');
    this.questEvent('contest');
    if (res.place === 1) {
      this.questEvent('contest_win', tier);
      const next = CONTEST_TIERS[tier + 1];
      if (next && this.board.cups[tier][0] === 1) this.toast(`${next.name} 품평회가 열렸어요! (참가비 ${next.fee}코인)`, 'gold', 5);
    }
    return res;
  }

  // ───── 구름마을 발전 (기부) ─────
  donate(id, amount) {
    const v = VILLAGE.find((x) => x.id === id);
    if (!v || this.village.built[id]) return 0;
    const have = this.village.give[id] || 0;
    amount = Math.min(Math.floor(amount), v.cost - have, this.coins);
    if (amount <= 0) return 0;
    this.coins -= amount;
    this.village.give[id] = have + amount;
    this.sound('coin');
    if (this.village.give[id] >= v.cost) this.buildVillage(id);
    return amount;
  }
  buildVillage(id) {
    const v = VILLAGE.find((x) => x.id === id);
    this.village.built[id] = true;
    const block = { auction: B.AUCTION, station: B.STATION, mill: B.MILL }[id];
    const pb = this.actorBody().pos;
    const pos = placeNear(this.world, block, [pb, this.spawn]);
    if (pos) { this.village.pos[id] = pos; this.fx.sparkle(pos[0] + 0.5, pos[1] + 1, pos[2] + 0.5, 20); }
    this.toast(`${j(v.name, '이/가')} 다 지어졌어요! ${pos ? '출하 상자 옆에 생겼어요.' : '게시판 → 마을에서 열 수 있어요.'}`, 'gold', 5);
    this.sound('quest');
    this.questEvent('build', id);
    const tips = {
      auction: ['경매장', '매일 아침 6시에 동물이 올라오고, 정해진 시각에 마감해요. 마감 때 가장 높은 값을 부른 사람이 가져가요. 다른 사람이 더 부르면 맡긴 돈은 돌려받아요. <b>의뢰</b>를 맡기면 원하는 동물을 구해 오고, <b>출품</b>으로 내 동물을 팔 수도 있어요.'],
      station: ['구름 정류장', '코인을 내고 고향섬 둘레에 <b>새 섬</b>을 띄울 수 있어요. 꽃섬·호수섬·숲속섬에는 귀한 유전자를 가진 야생 동물이 살아요.'],
      mill: ['방앗간', '방앗간을 탭하면 <b>사료</b>(모든 동물이 먹고 여물통에도 넣어요)와 <b>케이크</b>(새끼는 바로 자라고, 어른은 바로 다시 번식)를 만들 수 있어요.'],
    }[id];
    this.tip('built_' + id, tips[0], tips[1]);
  }
  // 마을 건물 창 열기 (건물을 탭하거나 마을 탭에서)
  openBuilding(id) {
    if (!this.village.built[id]) return;
    if (this.mode === 'client') { this.ui.open(id); return; } // 경매는 방장 폰이 흘린다
    if (id === 'auction') { this.updateAuction(0, true); this.openFor('auction'); }
    else if (id === 'station') this.openFor('station');
    else if (id === 'mill') this.openFor('mill');
  }

  // ───── 경매장 ─────
  updateAuction(dt, force) {
    if (!this.village.built.auction) return;
    this.auctionT -= dt;
    if (this.auctionT > 0 && !force) return;
    this.auctionT = 0.5;
    const evs = this.auction.update(this.time, this.boardDay(), this.r);
    for (const e of evs) this.auctionEvent(e);
    if (evs.length) this.ui.netRefresh();
  }
  // 경매 소식은 그 일과 관계있는 사람에게 (돈도 그 사람에게)
  auctionEvent(e) {
    const l = e.lot;
    if (e.type === 'lineup') { if (this.tips.built_auction) this.toast(`경매장에 새 동물 ${this.auction.open().filter((x) => x.src !== 'mine').length}마리가 올라왔어요.`, 'good'); return; }
    const who = (pid) => this.playerById(pid) || this.me;
    if (e.type === 'outbid') this.withActor(who(e.pid), () => this.outbid(l, e.refund, e.who, e.price));
    else if (e.type === 'won') {
      this.withActor(who(l.pid), () => {
        const a = this.receiveAnimal({ species: l.species, genes: l.genes, name: l.name });
        this.toast(`경매: ${lotWhat(l, '을/를')} ${l.price}코인에 낙찰받았어요! 경매장 앞에 와 있어요.`, 'gold', 5);
        this.sound('birth');
        if (l.mystery && carriers(a.species, a.genes).length) this.toast(`${j(a.name, '은/는')} 숨은 유전자를 가지고 있었어요! (${hiddenText(a).replace('숨은 유전자: ', '')})`, 'gold', 5);
        this.questEvent('auction_won');
      });
      // 같이 불렀던 다른 사람들에게도
      for (const pid of l.bidPids || []) if (pid !== l.pid) this.withActor(who(pid), () => this.toast(`경매: ${lotWhat(l, '은/는')} ${who(l.pid).name}에게 ${l.price}코인에 낙찰됐어요.`));
    } else if (e.type === 'lost') {
      for (const pid of l.bidPids && l.bidPids.length ? l.bidPids : [null]) this.withActor(who(pid), () => this.toast(`경매: ${lotWhat(l, '은/는')} ${l.leader}에게 ${l.price}코인에 낙찰됐어요.`));
    } else if (e.type === 'sold') {
      this.withActor(who(l.seller), () => {
        this.coins += e.coins;
        this.toast(`경매: ${this.mode === 'single' ? '내' : '내가 올린'} ${lotWhat(l, '이가/가')} ${l.leader}에게 ${l.price}코인에 팔렸어요! 수수료를 떼고 ${e.coins}코인을 받았어요.`, 'gold', 5);
        this.sound('coin');
      });
    } else if (e.type === 'unsold') {
      if (l.src !== 'mine') return;
      const o = { ...l.animal }; delete o.id; delete o.pos;
      this.withActor(who(l.seller), () => {
        this.receiveAnimal(o);
        this.toast(`경매: 아무도 ${lotWhat(l, '을/를')} 사지 않아서 경매장 앞으로 돌아왔어요.`);
      });
    }
  }
  // 1등을 빼앗겼다 (this.actor가 빼앗긴 사람). 맡긴 돈을 돌려받고, 자동 입찰이면 한 호가 더 부른다
  outbid(l, refund, by, price) {
    this.coins += refund;
    const me = this.actor || this.me;
    const m = minBid(l);
    if (l.auto && l.autoPid === me.id && l.auto >= m && l.state === 'open') {
      const r = this.auction.bid(l, m, this.time, this.coins, this.r, me.id);
      if (r.ok) { this.coins -= r.cost; if (r.prev) this.settlePrev(l, r.prev); return; }
    }
    if (l.auto && l.autoPid === me.id) { this.toast(`경매: ${j(by, '이/가')} ${lotWhat(l, '에게')} ${price}코인을 불러서 자동 입찰(${l.auto}코인까지)이 멈췄어요. 맡긴 돈은 돌려받았어요.`, '', 5); l.auto = 0; l.autoPid = null; }
    else this.toast(`경매: ${j(by, '이/가')} ${lotWhat(l, '에게')} ${price}코인을 불렀어요. 맡긴 ${refund}코인을 돌려받았어요.`, '', 4.5);
    this.sound('deny');
  }
  // 우리 목장의 다른 사람이 더 불렀다: 먼저 1등이던 사람에게 돈을 돌려준다
  settlePrev(l, prev) {
    const by = this.actor || this.me;
    const P = this.playerById(prev.pid) || this.me;
    if (P === by) { by.coins += prev.refund; return; }
    this.withActor(P, () => this.outbid(l, prev.refund, by.name, l.price));
  }
  // 경매장(없으면 출하 상자) 앞에 동물을 데려다 놓는다
  receiveAnimal(o) {
    const at = this.village.pos.auction && this.world.get(...this.village.pos.auction) === B.AUCTION ? this.village.pos.auction : this.spawn.map(Math.floor);
    const pos = this.spotNear(at, BODY[o.species] ? BODY[o.species].cells : 1);
    const a = this.animals.create({ tamed: true, affection: 100, hunger: 100, age: 1, home: 'home', follow: false, ...o, pos, yaw: this.r() * 6.28 });
    escape(a.body, this.world);
    this.addDex(a);
    this.fx.hearts(a, 6);
    return a;
  }
  spotNear([x0, y0, z0], h = 1) {
    const w = this.world;
    for (let d = 1; d <= 6; d++) for (let dx = -d; dx <= d; dx++) for (let dz = -d; dz <= d; dz++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== d) continue;
      for (const dy of [0, 1, -1, 2, -2]) {
        const x = x0 + dx, y = y0 + dy, z = z0 + dz;
        if (!w.solidAt(x, y - 1, z) || w.get(x, y - 1, z) === B.FENCE) continue;
        let free = true;
        for (let k = 0; k < Math.max(2, h); k++) if (w.solidAt(x, y + k, z)) free = false;
        if (free && w.get(x, y, z) !== B.WATER) return [x + 0.5, y, z + 0.5];
      }
    }
    return this.spawn.slice();
  }
  // 목장 자리: 길들인 동물 + 낙찰받을 동물
  ranchFull() {
    const pending = this.auction.open().filter((l) => l.leader === 'me').length; // 우리 목장 누구든
    return this.animals.tamedCount() + pending >= ANIMAL.MAX;
  }
  bidLot(lot, amount) {
    if (!lot) return { ok: false, msg: '이미 끝난 경매예요.' };
    const me = this.actor || this.me;
    if (!(lot.leader === 'me' && lot.pid !== me.id) && this.ranchFull()) return { ok: false, msg: `목장이 가득 찼어요 (최대 ${ANIMAL.MAX}마리). 동물을 팔아 자리를 만들어 주세요.` };
    const res = this.auction.bid(lot, amount, this.time, this.coins, this.r, me.id);
    if (res.ok) {
      this.coins -= res.cost;
      if (lot.autoPid && lot.autoPid !== me.id && !res.prev) { lot.auto = 0; lot.autoPid = null; }
      this.sound('coin');
      this.tip('bid', '값을 불렀어요', '돈은 경매장에 맡겨 둬요. 다른 사람이 더 부르면 <b>돌려받고</b>, 마감 때까지 내가 가장 높으면 동물을 가져와요. 마감 직전에 누가 부르면 마감이 조금 늘어나요.');
      if (res.prev) this.settlePrev(lot, res.prev);
    } else this.sound('deny');
    return { ok: res.ok, msg: res.msg, cost: res.cost };
  }
  // 자동 입찰: 이 값까지는 다른 사람이 부를 때마다 한 호가씩 더 부른다. 1등이 아니면 바로 부른다
  setAuto(lot, max) {
    const me = this.actor || this.me;
    if (!lot || lot.state !== 'open') return { ok: false, msg: '이미 마감된 경매예요.' };
    max = Math.max(0, Math.round(+max || 0));
    const lead = lot.leader === 'me' && lot.pid === me.id;
    const m = minBid(lot);
    if (max < m && !lead) return { ok: false, msg: `${m}코인 이상으로 정해 주세요.` };
    const old = [lot.auto, lot.autoPid];
    lot.auto = max; lot.autoPid = me.id;
    if (!lead) {
      const r = this.bidLot(lot, m);
      if (!r.ok) { [lot.auto, lot.autoPid] = old; return r; }
      // 다른 사람의 자동 입찰이 맞받아 불렀으면 내 것은 이미 멈췄다
    }
    return { ok: true };
  }
  requestAnimal(spec) {
    const q = requestQuote(spec);
    if (this.coins < q.fee) return { ok: false, msg: `의뢰비 ${q.fee}코인이 모자라요.` };
    const res = this.auction.request(spec, this.boardDay());
    if (res.ok) { this.coins -= res.fee; this.sound('coin'); }
    return res;
  }
  listAnimal(a, min) {
    if (!a.tamed || a.age < 1 || !this.animals.list.includes(a)) return { ok: false, msg: '다 자란 내 동물만 올릴 수 있어요.' };
    const res = this.auction.list(this.animals.one(a), min, this.time, this.r, (this.actor || this.me).id);
    if (!res.ok) return res;
    if (this.track === a.id) this.track = null;
    this.animals.remove(a);
    this.sound('coin');
    return res;
  }

  // ───── 구름 정류장: 새 섬 띄우기 ─────
  buyIsland(kind) {
    const n = this.extraIslands.length;
    const price = ISLAND_SHOP.PRICES[n];
    if (price === undefined || !ISLAND_SHOP.KINDS[kind]) return false;
    if (this.coins < price) { this.toast(`${price}코인이 모자라요.`); return false; }
    const [cx, cz] = ISLAND_SHOP.SLOTS[n];
    const e = { id: 'isle' + n, kind, cx, cz, top: 29 + (n % 3) };
    this.coins -= price;
    this.extraIslands.push(e);
    setExtraIslands(this.extraIslands); setExtraWild(this.extraIslands);
    const is = raiseIsland(this.world, e);
    escape(this.player.body, this.world);
    for (const a of this.animals.list) escape(a.body, this.world);
    if (WILD[e.id]) for (let i = 0; i < WILD[e.id].count; i++) this.animals.spawnWild(e.id);
    this.ui.buildCompass();
    const dir = compassDir(cx - 64, cz - 64);
    this.toast(`${dir}쪽에 ${j(is.name, '이/가')} 떠올랐어요! 다리를 놓아 건너가 보세요.`, 'gold', 6);
    this.sound('quest');
    this.questEvent('island');
    return true;
  }

  // 띄운 섬 넓히기 (구름 정류장)
  expandIsland(id) {
    const e = this.extraIslands.find((x) => x.id === id);
    if (!e) return false;
    const lv = e.lv | 0, step = ISLAND_SHOP.EXPAND[lv];
    if (!step) { this.toast('이 섬은 더 넓힐 수 없어요.'); return false; }
    if (this.coins < step.price) { this.toast(`${step.price.toLocaleString()}코인이 모자라요.`); this.sound('deny'); return false; }
    this.coins -= step.price;
    e.lv = lv + 1; e.r = step.r;
    setExtraIslands(this.extraIslands);
    const n = expandIsland(this.world, e);
    escape(this.player.body, this.world);
    for (const a of this.animals.list) escape(a.body, this.world);
    this.ui.buildCompass();
    const is = ISLANDS.find((i) => i.id === e.id);
    this.toast(`${j(is ? is.name : '섬', '이/가')} 넓어졌어요! 땅이 ${n}칸 늘었어요.`, 'gold', 6);
    this.fx.sparkle(e.cx + 0.5, e.top + 2, e.cz + 0.5, 30);
    this.sound('quest');
    return true;
  }

  // ───── 가방 늘리기 ─────
  buyBag() {
    const price = BAG.PRICES[this.bagLevel];
    if (price === undefined || this.coins < price) return false;
    this.coins -= price;
    this.bagLevel++;
    this.inv.grow(SLOTS + BAG.STEP * this.bagLevel);
    this.sound('coin');
    this.toast(`가방이 ${this.inv.size}칸으로 늘었어요!`, 'good');
    return true;
  }

  // 사과나무에서 가끔 사과가 떨어진다
  dropApples(dt) {
    this.appleT -= dt;
    if (this.appleT > 0) return;
    this.appleT = 35 + this.r() * 25;
    const fruit = this.world.fruit;
    if (!fruit.size || this.drops.filter((d) => d.id === 'apple').length >= 10) return;
    const arr = [...fruit];
    for (let k = 0; k < 2; k++) {
      const [x, y, z] = this.world.xyz(arr[(this.r() * arr.length) | 0]);
      if (this.world.get(x, y - 1, z) === B.AIR) this.spawnDrop('apple', [x + 0.5, y - 0.2, z + 0.5]);
    }
  }

  // ───── 동물 찾기 (나침반에 표시) ─────
  findAnimal(a) {
    this.track = a.id;
    this.ui.toast(`나침반에 ${j(a.name, '이가/가')} 있는 곳을 표시했어요.`, 'good');
    this.tip('find', '동물 찾기', '나침반의 <b>♥ 표시</b>를 따라가세요. 가까이 가면 표시가 사라져요. 다른 동물을 찾거나 같은 버튼을 다시 누르면 바뀌어요.');
  }
  updateTrack(dt) {
    if (!this.track) { this.ui.trackMark(null); return; }
    const a = this.animals.list.find((x) => x.id === this.track);
    if (!a) { this.track = null; this.ui.trackMark(null); return; }
    const p = this.player.body.pos;
    const dx = a.pos[0] - p[0], dz = a.pos[2] - p[2], d = Math.hypot(dx, dz);
    if (d < 2.5 && Math.abs(a.pos[1] - p[1]) < 3) {
      this.track = null; this.ui.trackMark(null);
      this.ui.toast(`${j(a.name, '을/를')} 찾았어요!`, 'love');
      (this.fxRaw || this.fx).hearts(a, 4); // 찾는 것은 나 혼자 하는 일
      return;
    }
    const ang = (Math.atan2(dx, -dz) * 180) / Math.PI;
    this.ui.trackMark({ ang: (ang + 360) % 360, dist: Math.round(d), name: a.name });
    this.trackFx -= dt;
    if (this.trackFx <= 0) { this.trackFx = 0.7; (this.fxRaw || this.fx).sparkle(a.pos[0], a.pos[1] + a.body.h + 0.4, a.pos[2], 2); }
  }

  // ───── 처음 하는 사람을 위한 안내 (한 번씩만) ─────
  // 같이하기: 참가자에게는 그 사람의 폰이 기억하는 안내만, 방장 세계의 tips는 방장 것
  tip(key, title, html) {
    const a = this.actor;
    if (this.mode === 'host' && this.net && a !== this.me) { this.net.event(a, { k: 'tip', key, title, html }); if (a) return false; }
    const book = this.mode === 'client' ? this.mpTips : this.tips;
    if (book[key]) return false;
    book[key] = 1;
    if (this.mode === 'client') writeJSON(MP_TIPS_KEY, book);
    this.ui.tip(title, html);
    return true;
  }
  watchTips() {
    this.tipT = (this.tipT || 0) - 1;
    if (this.tipT > 0) return;
    this.tipT = 20; // 몇 프레임에 한 번만 살핀다
    if (this.isNight()) this.tip('night', '밤이 됐어요', '밤에는 동물이 쉬어요. <b>침대</b>(판자 3 + 양털 3)를 만들어 탭하면 아침까지 잘 수 있어요. 자는 동안에도 작물은 자라요.');
    const a = this.targetAnimal;
    if (a && !a.tamed) this.tip('wild', '야생 동물', `야생 ${j(SPECIES[a.species].name, '은/는')} 좋아하는 먹이로 길들여요. 먹이를 들고 있으면 따라오고, 여러 번 주면 마음을 열어요.`);
    if (a && carriers(a.species, a.genes).length) this.tip('hidden', '숨은 유전자', '겉으로 안 보이는 <b>숨은 유전자</b>가 보여요. 황금·무지개·별빛 같은 <b>돌연변이 색은 그 색 글씨</b>로, 점박이 같은 흔한 것은 회색으로 보여요. 같은 숨은 유전자를 가진 두 마리를 짝지으면 4마리 중 1마리꼴로 그 모습이 나와요.');
    if (this.targetBlock && this.targetBlock.id === B.BOARD) this.tip('board', '게시판', '마을 사람들의 <b>주문</b>을 들어주면 코인을 받아요. 사흘마다 주제가 바뀌는 <b>품평회</b>에서 1등을 하면 큰 상을 받아요. 탭해서 열어 보세요.');
  }

  // 침대가 남아 있고 그 위가 비어 있으면 침대 위, 아니면 고향섬
  spawnPoint() {
    const b = this.bed, w = this.world;
    if (b && w.get(b[0], b[1], b[2]) === B.BED && !w.solidAt(b[0], b[1] + 1, b[2]) && !w.solidAt(b[0], b[1] + 2, b[2])) {
      return { pos: [b[0] + 0.5, b[1] + BLOCKS[B.BED].height + 0.01, b[2] + 0.5], bed: true };
    }
    return { pos: this.spawn.slice(), bed: false };
  }

  respawn() {
    const p = this.player;
    const sp = this.spawnPoint();
    p.body.pos = sp.pos;
    p.body.vel = [0, 0, 0];
    for (const a of this.animals.list) if (a.follow) a.path = [];
    this.ui.toast(sp.bed ? '구름 아래로 떨어졌어요! 침대에서 다시 시작합니다.' : '구름 아래로 떨어졌어요! 고향섬에서 다시 시작합니다.');
    this.tip('fall', '떨어지지 않으려면', '<b>웅크리기</b>(휴대폰: 웅크리기 버튼, PC: Shift)를 하면 가장자리에서 떨어지지 않아요. 웅크린 채 발밑에 블록을 놓으며 다리를 이어 가세요.');
    this.sound('deny');
  }

  checkIsland() {
    const b = this.player.body;
    if (!b.onGround) return;
    const is = islandAt(b.pos[0], b.pos[2]);
    const id = is ? is.id : null;
    if (id === this.island) return;
    this.island = id;
    if (!is || is.kind === 'step') return;
    this.ui.banner(is.name, ISLAND_SUB[is.id] || '');
    if (!this.stats['visit_' + is.id]) this.visitIsland(is.id);
  }
  visitIsland(id) {
    if (!ISLANDS.some((is) => is.id === id)) return;
    this.stats['visit_' + id] = 1;
    this.questEvent('visit', id);
  }

  animalSounds(dt) {
    this.soundT -= dt;
    if (this.soundT > 0) return;
    this.soundT = 6 + Math.random() * 8;
    const p = this.player.body.pos;
    const near = this.animals.list.filter((a) => Math.hypot(a.pos[0] - p[0], a.pos[2] - p[2]) < 14);
    if (near.length) this.audio.play(near[(Math.random() * near.length) | 0].species);
  }

  // ───── 조준과 행동 ─────
  aim(dt) {
    const p = this.player, input = this.input;
    const eye = p.eye(), dir = p.lookDir();
    const hit = raycast(this.world, eye, dir, PLAYER.REACH);
    let ani = null, ad = hit ? hit.t : PLAYER.REACH;
    for (const a of this.animals.list) {
      const t = rayBox(eye, dir, a.pos[0] - a.body.hw, a.pos[1], a.pos[2] - a.body.hw, a.pos[0] + a.body.hw, a.pos[1] + a.body.h, a.pos[2] + a.body.hw);
      if (t !== null && t < ad) { ad = t; ani = a; }
    }
    this.targetAnimal = ani;
    this.targetBlock = ani ? null : hit;

    if (this.targetBlock) {
      const h = this.targetBlock;
      const held = this.inv.held, area = held && ITEMS[held.id].area;
      const g = area && this.machineGround(h);
      this.selBox.visible = true;
      const mat = this.selBox.material;
      if (g) { // 농기계: 일할 넓이를 노란 네모로 보여 준다
        const n = area * 2 + 1;
        this.selBox.position.set(g[0] + 0.5, g[1] + 0.5, g[2] + 0.5);
        this.selBox.scale.set(n, 1.02, n);
        mat.color.setHex(0xffe14a); mat.opacity = 0.95; mat.depthTest = false;
      } else {
        this.selBox.position.set(h.x + 0.5, h.y + 0.5, h.z + 0.5);
        this.selBox.scale.set(1, 1, 1);
        mat.color.setHex(0x000000); mat.opacity = 0.55; mat.depthTest = true;
      }
    } else this.selBox.visible = false;

    // 정보 카드
    this.infoT = (this.infoT || 0) - dt;
    if (this.infoT <= 0) { this.infoT = 0.15; this.ui.target(this.targetInfo()); }

    // 캐기
    if (input.breaking && this.targetBlock) {
      const h = this.targetBlock;
      const key = `${h.x},${h.y},${h.z}`;
      if (key !== this.breakKey) { this.breakKey = key; this.breakT = 0; }
      const hard = BLOCKS[h.id].hard;
      if (hard >= 999) { this.ui.progress(0); }
      else {
        this.breakT += dt;
        this.swingT = (this.swingT || 0) - dt;
        if (this.swingT <= 0) { this.swingT = 0.25; this.swing(); this.sound('dig'); }
        if (this.breakT >= hard) { this.doBreak(h.x, h.y, h.z); this.breakT = 0; this.breakKey = ''; }
        this.ui.progress(Math.min(1, this.breakT / Math.max(0.05, hard)));
      }
    } else { this.breakT = 0; this.breakKey = ''; this.ui.progress(0); }

    // 쓰기
    let use = input.takeUse();
    if (input.useHeld) { this.useRepeat -= dt; if (this.useRepeat <= 0 && !use) { use = true; } }
    if (use) { this.useRepeat = 0.28; this.doUse(); }
  }

  targetInfo() {
    const a = this.targetAnimal;
    if (a) {
      const sp = SPECIES[a.species];
      const ph = a.ph;
      const rare = ph.rare ? ` <span class="rare r${ph.rare}">${RARE_NAME[ph.rare]}</span>` : '';
      const name = (a.tamed ? `${esc(a.name)} <span class="wild">· ${esc(ph.label)}${a.age < 1 ? ' (새끼)' : ''}</span>` : `<span class="wild">야생</span> ${esc(ph.label)}`) + rare;
      const traits = Object.keys(TRAITS).map((k) => `${TRAITS[k]}${starHTML(a.genes[k])}`).join(' ');
      const hid = hiddenHTML(a);
      let bars = '';
      if (a.tamed) bars = `<div class="bars"><span>배 <span class="bar"><i style="width:${a.hunger}%;background:#e8a23c"></i></span></span>${a.age < 1 ? `<span>성장 <span class="bar"><i style="width:${a.age * 100}%;background:#7cc95a"></i></span></span>` : prodBar(this.animals, a)}</div>`;
      else bars = `<div class="bars"><span>마음 <span class="bar"><i style="width:${Math.min(100, a.affection)}%;background:#ff8fb3"></i></span></span></div>`;
      let status = '';
      if (a.love > 0) status = '♥ 짝을 찾는 중';
      else if (a.tamed && a.age >= 1 && a.cooldown > 0) status = `다시 번식까지 ${Math.ceil(a.cooldown)}초`;
      const act = this.actionHint(a);
      return `<div class="tn">${name}</div><div>${traits}</div><div class="dim">${geneHTML(a)}</div>${hid ? `<div>${hid}</div>` : ''}${bars}${status ? `<div style="color:#ff8fb3">${status}</div>` : ''}${act ? `<div class="act">${act}</div>` : ''}`;
    }
    const h = this.targetBlock;
    const mh = this.inv.held && ITEMS[this.inv.held.id];
    const mg = h && mh && mh.area && this.machineGround(h);
    if (mg) {
      const g = mg, n = mh.area * 2 + 1;
      const { ripe, grass, dry, empty, seed } = machinePlan(this.world, this.inv, g[0], g[1], g[2], mh.area);
      const jobs = [ripe && `거둘 작물 ${ripe}`, grass && `갈 땅 ${grass}`, dry && `마른 밭 ${dry}`, empty && `빈 밭 ${empty}`].filter(Boolean).join(' · ') || '할 일이 없어요';
      return `<div class="tn">${mh.name} ${n}×${n}</div><div class="dim">${jobs}</div><div class="dim">심을 씨앗: ${seed ? `${ITEMS[seed].name} ×${this.inv.count(seed)}` : '없음 (가방에 씨앗을 넣어 두세요)'}</div><div class="act">탭: 거두기 · 갈기 · 물 주기 · 씨 뿌리기</div>`;
    }
    if (h) {
      if (h.id === B.CROP) {
        const c = this.world.crop(h.x, h.y, h.z);
        if (!c) return null;
        const nm = { wheat: '밀', carrot: '당근', clover: '클로버' }[c.kind];
        const below = this.world.get(h.x, h.y - 1, h.z);
        const st = c.stage >= 3 ? '다 자랐어요! 탭해서 거두기' : below === B.FARM_WET ? `자라는 중 (${c.stage + 1}/4)` : below === B.FARM ? `물이 필요해요 (${c.stage + 1}/4)` : '야생';
        return `<div class="tn">${nm}</div><div class="dim">${st}</div>`;
      }
      if (h.id === B.SHIPBOX) return '<div class="tn">출하 상자</div><div class="dim">탭해서 물건과 동물을 팔고, 물건을 사요</div>';
      if (h.id === B.BOARD) {
        const open = this.board.orders.filter((o) => !o.done).length;
        const c = this.board.contests[0];
        return `<div class="tn">게시판</div><div class="dim">주문 ${open}개 · 품평회: ${c ? (c.entered ? '나갔어요' : SPECIES[c.species].name) : '-'} · 마을 · 탭해서 보기</div>`;
      }
      if (isStore(h.id)) {
        const c = this.world.chest(h.x, h.y, h.z);
        const n = c ? c.slots.filter(Boolean).length : 0;
        const what = { [B.FEEDER]: ' · 둘레 여물통을 채워요', [B.COLLECTOR]: ' · 떨어진 생산물을 모아요', [B.HARVESTER]: ' · 둘레 9×9칸 작물을 거두고 다시 심어요' }[h.id] || '';
        return `<div class="tn">${BLOCKS[h.id].name}</div><div class="dim">${n}/${c ? c.slots.length : 27}칸${what} · 탭해서 열기</div>`;
      }
      if (isDoor(h.id)) return `<div class="tn">문</div><div class="dim">${h.id === B.DOOR_OPEN ? '열려 있어요' : '닫혀 있어요'} · 탭해서 ${h.id === B.DOOR_OPEN ? '닫기' : '열기'}</div>`;
      if (h.id === B.SPRINKLER) return '<div class="tn">스프링클러</div><div class="dim">둘레 5×5칸의 밭을 늘 젖게 해요</div>';
      if (h.id === B.NURSERY) {
        const n = this.animals.list.filter((a) => a.tamed && a.age < 1 && Math.hypot(a.pos[0] - h.x - 0.5, a.pos[2] - h.z - 0.5) <= FACILITY.NURSERY_R && Math.abs(a.pos[1] - h.y) <= 4).length;
        return `<div class="tn">육아방</div><div class="dim">둘레 ${FACILITY.NURSERY_R}칸 안의 새끼가 두 배 빨리 자라요 · 지금 새끼 ${n}마리</div>`;
      }
      if (h.id === B.AUCTION) {
        const open = this.auction.open().filter((l) => l.src !== 'mine').length;
        const lead = this.auction.open().filter((l) => l.leader === 'me').length;
        return `<div class="tn">경매장</div><div class="dim">경매 중 ${open}마리${lead ? ` · 내가 1등 ${lead}건` : ''} · 탭해서 열기</div>`;
      }
      if (h.id === B.STATION) return `<div class="tn">구름 정류장</div><div class="dim">띄운 섬 ${this.extraIslands.length}/${ISLAND_SHOP.SLOTS.length} · 탭해서 열기</div>`;
      if (h.id === B.MILL) return '<div class="tn">방앗간</div><div class="dim">사료와 케이크를 만들어요 · 탭해서 열기</div>';
      if (h.id === B.APPLE_LEAVES) return '<div class="tn">사과나무 잎</div><div class="dim">길게 눌러 캐면 사과가 잘 나와요</div>';
      if (h.id === B.FARM) return '<div class="tn">밭</div><div class="dim">말라 있어요 · 물뿌리개로 물을 주세요</div>';
      if (h.id === B.FARM_WET) return '<div class="tn">젖은 밭</div><div class="dim">씨앗이 자랄 수 있어요</div>';
      if (h.id === B.TROUGH) {
        const t = this.world.trough(h.x, h.y, h.z) || {};
        const list = Object.keys(t).filter((k) => t[k] > 0).map((k) => `${ITEMS[k].name} ${t[k]}`).join(', ');
        return `<div class="tn">여물통</div><div class="dim">${list ? esc(list) : '비어 있어요'} · 먹이를 들고 탭하면 넣어요</div>`;
      }
      if (h.id === B.BED) {
        const mine = this.bed && this.bed[0] === h.x && this.bed[1] === h.y && this.bed[2] === h.z;
        return `<div class="tn">침대</div><div class="dim">${this.isNight() ? '탭해서 아침까지 자기' : '밤에 잘 수 있어요'}${mine ? ' · 다시 시작하는 곳' : ''}</div>`;
      }
    }
    return null;
  }

  actionHint(a) {
    const held = this.inv.held ? this.inv.held.id : null;
    const sp = SPECIES[a.species];
    if (held && this.animals.likes(a, held)) {
      if (!a.tamed) return held === sp.tame ? '탭: 먹이 주기 (길들이기)' : `길들이려면 ${j(ITEMS[sp.tame].name, '이/가')} 필요해요`;
      if (held === 'clover4' && a.age >= 1) return '탭: 네잎클로버 먹이기 (새끼에게 돌연변이가 잘 생겨요)';
      if (held === 'cake') return a.age < 1 ? '탭: 케이크 먹이기 (바로 다 자람)' : '탭: 케이크 먹이기 (바로 번식할 수 있음)';
      return a.age < 1 ? '탭: 먹이 주기 (빨리 자람)' : '탭: 먹이 주기 (번식)';
    }
    if (held === 'shears' && a.species === 'sheep') return '탭: 털 깎기';
    if (held === 'bucket' && a.species === 'cow') return '탭: 젖 짜기';
    if (held === 'nametag') return a.tamed ? '탭: 이름 짓기' : '길들인 동물에게만 이름을 지어 줄 수 있어요';
    if (!a.tamed) return `${j(ITEMS[sp.tame].name, '을/를')} 들면 따라와요`;
    return `탭: ${a.follow ? '기다리게 하기' : '따라오게 하기'} · 먹이: ${sp.likes.map((k) => ITEMS[k].name).join('/')}${this.village.built.mill ? '/사료' : ''}`;
  }

  // 쓰기 버튼: 참가자는 방장 폰에 부탁한다
  doUse() {
    const t = { animal: this.targetAnimal, block: this.targetBlock, sneak: this.input.sneak };
    if (this.mode === 'client') this.net.use(t);
    else this.use(t);
  }
  doBreak(x, y, z) {
    if (this.mode === 'client') this.net.breakAt(x, y, z);
    else this.breakBlock(x, y, z);
  }

  // t: { animal, block: 레이캐스트 결과 { x, y, z, id, prev }, sneak }
  use(t) {
    if (!t) t = { animal: this.targetAnimal, block: this.targetBlock, sneak: this.input.sneak };
    const held = this.inv.held;
    const hid = held ? held.id : null;
    const it = hid ? ITEMS[hid] : null;
    const a = t.animal;
    if (a) {
      let res = null;
      if (hid === 'nametag') {
        if (!a.tamed) { this.toast('길들인 동물에게만 이름을 지어 줄 수 있어요.'); this.sound('deny'); return; }
        this.openFor('name', null, { animal: a });
        return;
      }
      if (hid && (it.food || it.kind === 'seed') && this.animals.likes(a, hid)) {
        res = this.animals.feed(a, hid);
        if (res.ok) { this.inv.useHeld(); this.sound('heart'); }
      } else if (hid === 'shears') res = this.animals.shear(a);
      else if (hid === 'bucket') res = this.animals.milk(a);
      if (!res && hid && (it.food || it.kind === 'seed')) res = this.animals.feed(a, hid);
      if (!res) res = this.animals.toggleFollow(a);
      if (res) { this.toast(res.msg, res.ok ? 'love' : ''); if (!res.ok) this.sound('deny'); }
      this.swing();
      return;
    }
    const h = t.block;
    if (!h) return;
    const w = this.world;

    const placing = it && it.kind === 'block' && t.sneak; // 블록을 들고 웅크리면 그 위에 놓는다
    if (h.id === B.SHIPBOX) { this.openFor('shop'); return; }
    if (h.id === B.BOARD) { this.updateBoard(); this.openFor('board'); this.tip('board', '게시판', '마을 사람들의 <b>주문</b>을 들어주면 코인을 받아요. 사흘마다 주제가 바뀌는 <b>품평회</b>에서 1등을 하면 큰 상을 받아요. <b>마을</b> 탭에서 코인을 기부해 마을 건물을 지을 수 있어요.'); return; }
    if (h.id === B.AUCTION) { this.village.built.auction = true; this.openBuilding('auction'); return; }
    if (h.id === B.STATION) { this.village.built.station = true; this.openBuilding('station'); return; }
    if (h.id === B.MILL) { this.village.built.mill = true; this.openBuilding('mill'); return; }
    if (isStore(h.id) && !placing) { this.openFor('chest', null, { x: h.x, y: h.y, z: h.z, title: BLOCKS[h.id].name }); return; }
    if (isDoor(h.id) && !placing) { this.toggleDoor(h.x, h.y, h.z); this.swing(); return; }
    if (h.id === B.TROUGH && it && it.food && it.treat) { this.toast(`${j(it.name, '은/는')} 여물통에 넣지 않아요. 동물에게 직접 먹여 주세요.`); return; }
    if (h.id === B.TROUGH && it && it.food) {
      // 들고 있는 먹이를 한 묶음 통째로 넣는다
      const k = w.troughAdd(h.x, h.y, h.z, hid, held.n, TROUGH.MAX);
      if (k > 0) {
        this.inv.remove(hid, k);
        const total = w.troughTotal(w.trough(h.x, h.y, h.z));
        this.toast(`여물통에 ${ITEMS[hid].name} ${k}개를 넣었어요 (모두 ${total}/${TROUGH.MAX}).`, 'good');
        this.sound('plant'); this.swing();
      } else { this.toast(`여물통이 가득 찼어요 (${TROUGH.MAX}개).`); this.sound('deny'); }
      return;
    }
    if (h.id === B.BED && !(it && it.kind === 'block')) { this.useBed(h.x, h.y, h.z); return; }
    const mg = it && it.area && this.machineGround(h);
    if (mg) { this.machineWork(mg[0], mg[1], mg[2], it.area, it.name); this.swing(); return; }
    if (h.id === B.CROP) {
      const c = w.crop(h.x, h.y, h.z);
      if (c && c.stage >= 3) { this.harvest(h.x, h.y, h.z); this.swing(); return; }
    }

    // 작물이나 풀을 가리키면 그 아래 땅에 쓴다
    let gx = h.x, gy = h.y, gz = h.z, gid = h.id;
    if (BLOCKS[h.id].shape === 'cross') { gy = h.y - 1; gid = w.get(gx, gy, gz); }

    if (hid === 'hoe') {
      if ((gid === B.GRASS || gid === B.DIRT) && isReplaceable(w.get(gx, gy + 1, gz))) {
        if (w.get(gx, gy + 1, gz) !== B.AIR) w.set(gx, gy + 1, gz, B.AIR);
        w.set(gx, gy, gz, B.FARM);
        this.sound('till'); this.swing();
        this.fx.burst(gx, gy + 0.6, gz, 0x7a5434, 6);
        this.questEvent('till');
      } else if (gid === B.FARM || gid === B.FARM_WET) this.toast('이미 밭이에요. 씨앗을 심어 보세요.');
      return;
    }
    if (hid === 'can') {
      let n = 0;
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (w.water(gx + dx, gy, gz + dz, this.time)) { n++; this.fx.water(gx + dx + 0.5, gy, gz + dz + 0.5); }
      if (n) { this.sound('water'); this.swing(); this.questEvent('water', null, n); }
      return;
    }
    if (it && it.kind === 'seed') {
      if ((gid === B.FARM || gid === B.FARM_WET) && w.get(gx, gy + 1, gz) === B.AIR) {
        w.plant(gx, gy + 1, gz, it.crop);
        this.inv.useHeld();
        this.sound('plant'); this.swing();
        this.questEvent('plant');
        return;
      }
      if (gid === B.GRASS || gid === B.DIRT) { this.toast('먼저 괭이로 땅을 갈아 밭을 만드세요.'); return; }
    }
    if (it && it.kind === 'block' && h.prev) {
      const [x, y, z] = h.prev;
      if (!w.inside(x, y, z) || !isReplaceable(w.get(x, y, z))) return;
      if (this.blocked(x, y, z)) return;
      if (it.block === B.DOOR) {
        // 문: 아래 칸과 위 칸을 함께 차지한다
        if (!w.solidAt(x, y - 1, z) || isDoor(w.get(x, y - 1, z))) { this.toast('문은 단단한 땅 위에 놓아요.'); this.sound('deny'); return; }
        if (!w.inside(x, y + 1, z) || !isReplaceable(w.get(x, y + 1, z)) || this.blocked(x, y + 1, z)) { this.toast('문을 놓으려면 두 칸 높이가 비어 있어야 해요.'); this.sound('deny'); return; }
        w.set(x, y + 1, z, B.DOOR);
        this.tip('door', '문', '문을 탭하면 열리고 닫혀요. 닫힌 문은 동물이 지나가지 못해요. 문을 놓은 채로 블록을 붙이려면 웅크리고 탭하세요.');
      }
      w.set(x, y, z, it.block);
      // 여유 안에서 살짝 스친 몸은 바깥으로 밀어 낸다 (끼임 방지)
      if (!this.actor || this.actor.local) unstick(this.player.body, w);
      for (const a of this.animals.list) unstick(a.body, w);
      this.inv.useHeld();
      this.sound('place'); this.swing();
      if (it.block === B.FENCE) this.questEvent('fence');
      this.questEvent('place', hid);
      if (it.block === B.CHEST) this.tip('chest', '상자', '상자를 탭하면 열려요. 칸을 누르면 그 묶음이 가방과 상자 사이를 옮겨 가요.');
      if ([B.SPRINKLER, B.FEEDER, B.NURSERY, B.COLLECTOR, B.HARVESTER].includes(it.block)) {
        this.questEvent('facility', hid);
        if (it.block === B.SPRINKLER && w.sprinkle(this.time)) { this.fx.water(x + 0.5, y - 0.5, z + 0.5); this.sound('water'); }
        const tips = {
          [B.SPRINKLER]: ['스프링클러', '둘레 5×5칸(가운데에서 2칸씩)의 밭이 늘 젖어 있어요. 밭과 같은 높이나 한 칸 위에 놓으세요. 물뿌리개는 이제 쉬어도 돼요.'],
          [B.FEEDER]: ['자동 급식기', '탭해서 먹이를 넣어 두면 둘레 8칸 안의 여물통이 비어 갈 때마다 알아서 채워 줘요.'],
          [B.NURSERY]: ['육아방', '둘레 8칸 안에 있는 새끼가 두 배 빨리 자라요. 새끼들이 모이는 우리 가운데에 놓아 보세요.'],
          [B.COLLECTOR]: ['생산물 수거함', '둘레 7칸 안 바닥에 떨어진 달걀·송로버섯·네잎클로버를 알아서 주워 모아요. 탭해서 꺼내세요.'],
          [B.HARVESTER]: ['자동 수확기', '둘레 9×9칸(가운데에서 4칸씩, 높이 2칸 아래~1칸 위)의 다 자란 작물을 알아서 거두어 안에 모아요. 거둔 씨앗으로 그 자리에 다시 심어요. <b>스프링클러</b>와 함께 두면 저절로 돌아가는 밭이 돼요. 탭해서 꺼내세요.'],
        }[it.block];
        this.tip('fac_' + it.block, tips[0], tips[1]);
      }
      // 받침이 사라진 풀·작물 정리
      return;
    }
  }

  // ───── 같이하기에서도 쓰는 작은 행동들 (참가자 폰은 방장 폰에 부탁한다) ─────
  swapSlots(a, b) {
    const n = this.inv.slots.length;
    if (!(a >= 0 && b >= 0 && a < n && b < n) || a === b) return false;
    this.inv.swap(a, b);
    return true;
  }
  // 상자 칸 하나를 반대쪽으로. from: 'chest' | 'bag'
  chestMove(pos, from, i) {
    const chest = Array.isArray(pos) && this.world.chest(pos[0], pos[1], pos[2]);
    if (!chest) return false;
    const [src, dst] = from === 'chest' ? [chest, this.inv] : [this.inv, chest];
    const it = src.slots[i];
    if (!it) return false;
    const left = dst.add(it.id, it.n);
    if (left === it.n) { this.toast('넣을 자리가 없어요.'); return false; }
    if (left === 0) src.slots[i] = null; else it.n = left;
    this.world.touch(pos[0], pos[1], pos[2]);
    this.sound('click');
    return true;
  }
  // 한꺼번에: 'in' 가방(단축바 빼고) → 상자, 'out' 상자 → 가방
  chestAll(pos, dir) {
    const chest = Array.isArray(pos) && this.world.chest(pos[0], pos[1], pos[2]);
    if (!chest) return false;
    const [src, dst, from] = dir === 'in' ? [this.inv, chest, HOTBAR] : [chest, this.inv, 0];
    for (let i = from; i < src.slots.length; i++) { const it = src.slots[i]; if (!it) continue; const left = dst.add(it.id, it.n); if (left === 0) src.slots[i] = null; else it.n = left; }
    this.world.touch(pos[0], pos[1], pos[2]);
    this.sound('click');
    return true;
  }
  toggleFollowAnimal(a) {
    if (!a || !this.animals.list.includes(a)) return null;
    return this.animals.toggleFollow(a);
  }

  // ───── 문 ─────
  doorBottom(x, y, z) { return isDoor(this.world.get(x, y - 1, z)) ? y - 1 : y; }
  toggleDoor(x, y, z) {
    const w = this.world;
    const y0 = this.doorBottom(x, y, z);
    const open = w.get(x, y0, z) === B.DOOR_OPEN;
    if (open && (this.blocked(x, y0, z) || this.blocked(x, y0 + 1, z))) { this.toast('문 사이에 누가 있어요.'); this.sound('deny'); return; }
    const id = open ? B.DOOR : B.DOOR_OPEN;
    w.set(x, y0, z, id);
    if (isDoor(w.get(x, y0 + 1, z))) w.set(x, y0 + 1, z, id);
    this.sound('place');
  }

  // ───── 침대와 잠 ─────
  tod() { return (this.time / TIME.DAY) % 1; }
  isNight() { const t = this.tod(); return t >= 0.79 || t < 0.23; } // 저녁 7시 ~ 새벽 5시 반

  useBed(x, y, z) {
    const first = !(this.bed && this.bed[0] === x && this.bed[1] === y && this.bed[2] === z);
    this.bed = [x, y, z];
    if (!this.isNight()) {
      this.toast(first ? '여기를 다시 시작하는 곳으로 정했어요. 잠은 밤(저녁 7시 이후)에만 잘 수 있어요.' : '아직 졸리지 않아요. 밤(저녁 7시 이후)에 와 주세요.', first ? 'good' : '');
      return;
    }
    if (this.mode === 'host') this.lieDown(this.actor || this.me);
    else this.sleep();
  }

  // 혼자 하기: 바로 아침까지
  sleep() {
    if (this.sleeping) return;
    this.showSleep(false);
    this.sound('heart');
    setTimeout(() => {
      this.passNight();
      this.wakeUp(`${Math.floor(this.time / TIME.DAY) + 1}일차 아침`);
      this.save();
    }, 1000);
  }
  // 다음 날 아침 6시까지 흐른 시간만큼 세계를 앞으로
  passNight() {
    const day = Math.floor(this.time / TIME.DAY) + (this.tod() >= 0.5 ? 1 : 0);
    const wake = day * TIME.DAY + 0.25 * TIME.DAY;
    const skip = Math.max(0, wake - this.time);
    for (let t = 0; t < skip; t += 5) { const dt = Math.min(5, skip - t); this.time += dt; this.world.tick(dt, this.time); }
    this.time = wake;
    this.animals.fastForward(skip);
    if (this.weather.rain) this.world.rain(this.time);
    this.updateAuction(0, true);
  }
  // 잠 화면. wait: 같이하기에서 다른 사람을 기다리는 중 (n명 잠듦 / all명)
  showSleep(wait, n, all) {
    const el = document.getElementById('sleep');
    if (!this.sleeping) {
      this.sleeping = true;
      this.input.breaking = false;
      if (document.pointerLockElement) document.exitPointerLock();
      el.hidden = false;
      el.querySelector('b').textContent = '';
      requestAnimationFrame(() => el.classList.add('on'));
    }
    const w = el.querySelector('.sleep-wait');
    w.hidden = !wait;
    if (wait) w.querySelector('span').textContent = `모두 잠들면 아침이 와요 (${n}/${all}명)`;
    clearTimeout(this.sleepHide);
  }
  // 모두 잠들었다: 기다리는 글을 지우고 아침을 기다린다
  sleepDark() {
    if (!this.sleeping) this.showSleep(false);
    document.querySelector('#sleep .sleep-wait').hidden = true;
  }
  wakeUp(text) {
    const el = document.getElementById('sleep');
    if (!this.sleeping) return;
    el.querySelector('.sleep-wait').hidden = true;
    el.querySelector('b').textContent = text || '';
    clearTimeout(this.sleepHide);
    this.sleepHide = setTimeout(() => this.hideSleep(), text ? 1200 : 0);
  }
  hideSleep() {
    const el = document.getElementById('sleep');
    el.classList.remove('on');
    clearTimeout(this.sleepHide);
    this.sleepHide = setTimeout(() => { el.hidden = true; el.querySelector('b').textContent = ''; this.sleeping = false; this.updatePlayHint(); }, 900);
  }
  // 잠 화면의 '일어나기'
  leaveBed() {
    if (this.mode === 'host') this.getUp();
    else if (this.mode === 'client') { this.getUp(); this.hideSleep(); }
  }

  // ───── 같이하기의 잠: 들어와 있는 사람이 모두 누워야 밤이 지나간다 ─────
  lieDown(P) {
    if (P.asleep) return;
    P.asleep = true;
    this.sound('heart');
    this.sleepCount = -1; // 바로 다시 센다
    this.updateSleepers();
  }
  getUp() {
    const P = this.actor || this.me;
    if (!P.asleep || this.passingNight) return false;
    P.asleep = false;
    if (P === this.me) this.hideSleep();
    this.updateSleepers();
    return true;
  }
  // 누운 사람들에게 몇 명이 잠들었는지 알린다
  updateSleepers() {
    const on = [...this.players.values()].filter((P) => P.online);
    const n = on.filter((P) => P.asleep).length;
    const sig = n * 100 + on.length;
    if (sig === this.sleepCount) return;
    this.sleepCount = sig;
    for (const P of on) {
      if (!P.asleep) continue;
      if (P === this.me) this.showSleep(true, n, on.length);
      else this.net.event(P, { k: 'sleepwait', n, all: on.length });
    }
  }
  // 방장이 매 프레임 살핀다
  checkSleepers() {
    if (this.passingNight) return;
    const on = [...this.players.values()].filter((P) => P.online);
    const asleep = on.filter((P) => P.asleep);
    if (!asleep.length) { this.sleepCount = 0; return; }
    if (!this.isNight()) {
      // 기다리다 아침이 왔다
      for (const P of asleep) { P.asleep = false; if (P === this.me) this.wakeUp('아침이에요'); else this.net.event(P, { k: 'wake', text: '아침이에요' }); }
      this.sleepCount = 0;
      return;
    }
    if (asleep.length < on.length) { this.updateSleepers(); return; }
    // 모두 잠들었다
    this.passingNight = true;
    this.showSleep(false); this.sleepDark();
    this.net.event(null, { k: 'sleep' });
    setTimeout(() => {
      this.passNight();
      const text = `${Math.floor(this.time / TIME.DAY) + 1}일차 아침`;
      for (const P of this.players.values()) P.asleep = false;
      this.sleepCount = 0;
      this.net.sync(true); // 바뀐 세계를 먼저 보내고
      this.net.event(null, { k: 'wake', text });
      this.wakeUp(text);
      this.passingNight = false;
      this.save();
    }, 1000);
  }

  // 이름표로 이름 바꾸기 (ui의 이름 창이 부른다)
  rename(a, name) {
    name = String(name || '').replace(/[<>&"]/g, '').trim().slice(0, 10);
    if (!name) return false;
    if (!this.inv.remove('nametag', 1)) { this.toast('이름표가 없어요.'); return false; }
    const old = a.name;
    a.name = name;
    a.named = true; // 이름표를 단 동물은 '모두 선택'에서 빠진다
    this.fx.hearts(a, 4);
    this.sound('heart');
    this.toast(`${j(old, '이가/가')} ${j(name, '이라는/라는')} 새 이름을 얻었어요.`, 'love');
    return true;
  }

  // 몸과 놓을 칸이 겹치는가. 0.01칸 이하로 스치는 것은 겹침으로 치지 않는다
  // (바닥에 선 몸은 계산 오차로 아주 조금 파묻혀 있을 수 있다)
  blocked(x, y, z) {
    const E = 0.01;
    const overlap = (px, py, pz, hw, hh) => px + hw > x + E && px - hw < x + 1 - E && pz + hw > z + E && pz - hw < z + 1 - E && py + hh > y + E && py < y + 1 - E;
    const b = this.player.body;
    if (overlap(b.pos[0], b.pos[1], b.pos[2], b.hw, b.h)) return true;
    if (this.mode === 'host') for (const P of this.players.values()) if (!P.local && P.online && P.body && overlap(P.body.pos[0], P.body.pos[1], P.body.pos[2], PLAYER.WIDTH / 2, PLAYER.HEIGHT)) return true;
    for (const a of this.animals.list) if (overlap(a.pos[0], a.pos[1], a.pos[2], a.body.hw, a.body.h)) return true;
    return false;
  }

  breakBlock(x, y, z) {
    const w = this.world;
    const id = w.get(x, y, z);
    const bd = BLOCKS[id];
    if (id === B.CROP) { this.harvest(x, y, z); return; }
    if (bd.shape === 'cross') {
      w.set(x, y, z, B.AIR);
      const is = islandAt(x, z);
      if (id === B.FLOWER && this.r() < 0.6) this.give('seed_clover', 1);
      if (id === B.TALLGRASS) {
        if (is && is.id === 'meadow' ? this.r() < 0.18 : false) this.give('seed_clover', 1);
        else if (this.r() < 0.15) this.give('seed_wheat', 1);
      }
      this.fx.burst(x, y, z, 0x5aa040, 5);
      this.sound('dig');
      return;
    }
    if (isDoor(id)) {
      // 문은 두 칸을 함께 치운다
      const y0 = this.doorBottom(x, y, z);
      for (const yy of [y0 + 1, y0]) if (isDoor(w.get(x, yy, z))) w.set(x, yy, z, B.AIR);
      this.give('door', 1);
      this.fx.burst(x, y, z, 0xa07440, 10);
      this.sound('break');
      return;
    }
    if (isStore(id)) {
      // 상자·급식기·수거함에 든 물건은 돌려받는다
      const c = w.chest(x, y, z);
      if (c) for (const sl of c.slots) if (sl) this.give(sl.id, sl.n);
    }
    if (id === B.LEAVES || id === B.APPLE_LEAVES) {
      if (this.r() < (id === B.APPLE_LEAVES ? 0.45 : 0.05)) this.give('apple', 1);
    }
    if (id === B.TROUGH) {
      // 여물통에 든 먹이는 돌려받는다
      const t = w.trough(x, y, z);
      if (t) for (const k in t) if (t[k] > 0) this.give(k, t[k]);
    }
    if (id === B.BED && this.bed && this.bed[0] === x && this.bed[1] === y && this.bed[2] === z) {
      this.bed = null;
      this.toast('침대를 치웠어요. 이제 떨어지면 고향섬에서 다시 시작해요.');
    }
    // 위에 있던 작물·풀은 같이 떨어진다
    const above = w.get(x, y + 1, z);
    if (above === B.CROP) this.harvest(x, y + 1, z);
    else if (BLOCKS[above].shape === 'cross') w.set(x, y + 1, z, B.AIR);
    else if (isDoor(above)) { w.set(x, y + 1, z, B.AIR); if (isDoor(w.get(x, y + 2, z))) w.set(x, y + 2, z, B.AIR); this.give('door', 1); }
    w.set(x, y, z, B.AIR);
    if (bd.drop) this.give(bd.drop, 1);
    this.fx.burst(x, y, z, BURST[id] || 0x888888, 10);
    this.sound('break');
  }

  harvest(x, y, z) {
    const w = this.world;
    const c = w.crop(x, y, z);
    if (!c) return;
    w.set(x, y, z, B.AIR);
    const r = this.r;
    if (c.stage < 3) {
      this.give(SEED_OF[c.kind], 1);
    } else {
      for (const [id, n] of cropYield(c.kind, r)) this.give(id, n);
      this.questEvent('harvest', c.kind);
      this.fx.sparkle(x + 0.5, y + 0.3, z + 0.5, 4);
    }
    this.fx.burst(x, y, z, c.kind === 'carrot' ? 0xec8028 : c.kind === 'wheat' ? 0xe0bc50 : 0x6ab050, 6);
    this.sound('pickup');
  }

  // 자동 수확기가 거둔 자리에 반짝이 (가까울 때만)
  autoHarvestFx() {
    const list = this.world.harvested;
    if (!list || !list.length) return;
    const p = this.player.body.pos;
    let k = 0;
    for (const [x, y, z, kind] of list) {
      if (k >= 12 || Math.hypot(x - p[0], z - p[2]) > 24) continue;
      this.fx.burst(x, y, z, kind === 'carrot' ? 0xec8028 : kind === 'wheat' ? 0xe0bc50 : 0x6ab050, 3);
      k++;
    }
    list.length = 0;
  }

  // ───── 농기계 ─────
  // 농기계로 가리킨 땅 칸 (작물·풀이면 그 아래). 풀밭·흙·밭이 아니면 null
  machineGround(h) {
    if (!h) return null;
    const gy = BLOCKS[h.id].shape === 'cross' ? h.y - 1 : h.y;
    return MACHINE_GROUND.has(this.world.get(h.x, gy, h.z)) ? [h.x, gy, h.z] : null;
  }
  machineWork(gx, gy, gz, R, name) {
    const res = machineWork(this.world, this.inv, gx, gy, gz, R, this.time, this.r, (id, n) => this.give(id, n));
    const { reaped, tilled, wet, sown } = res;
    const col = { carrot: 0xec8028, wheat: 0xe0bc50 };
    reaped.forEach(([x, y, z, kind], i) => { this.questEvent('harvest', kind); if (i < 10) this.fx.burst(x, y, z, col[kind] || 0x6ab050, 4); });
    tilled.forEach(([x, y, z], i) => { this.questEvent('till'); if (i < 10) this.fx.burst(x, y + 0.6, z, 0x7a5434, 3); });
    if (wet) { this.questEvent('water', null, wet); this.fx.water(gx + 0.5, gy, gz + 0.5); }
    for (let i = 0; i < sown; i++) this.questEvent('plant');
    const parts = [reaped.length && `거두기 ${reaped.length}`, tilled.length && `갈기 ${tilled.length}`, wet && `물 ${wet}`, sown && `심기 ${sown}`].filter(Boolean);
    if (!parts.length) { this.toast(`${j(name, '이/가')} 할 일이 없어요. 풀밭이나 밭을 가리켜 보세요.`); this.sound('deny'); return false; }
    this.toast(`${name}: ${parts.join(' · ')}`, 'good');
    this.sound(reaped.length ? 'pickup' : sown ? 'plant' : tilled.length ? 'till' : 'water');
    if (res.bare && !machineSeed(this.inv)) this.tip('machine-seed', '씨앗이 없어요', '농기계는 가방에서 처음 나오는 <b>씨앗</b>(밀 씨앗·당근·클로버 씨앗)을 빈 밭에 심어요. 거둔 자리에는 같은 작물을 다시 심어요.');
    this.ui.netRefresh();
    return true;
  }

  give(id, n = 1) {
    const left = this.inv.add(id, n);
    if (left > 0) {
      const ab = this.actorBody();
      this.spawnDrop(id, [ab.pos[0], ab.pos[1] + PLAYER.EYE - 0.8, ab.pos[2]], left);
      this.toast('가방이 가득 찼어요.');
      this.tip('full', '가방이 가득 찼어요', '<b>상자</b>(판자 8개, 가방 → 만들기)를 만들어 놓으면 물건을 27칸 더 넣어 둘 수 있어요.');
    }
    this.ui.netRefresh();
  }

  // ───── 바닥에 떨어진 물건 ─────
  dropSprite(id) {
    if (!ITEMS[id]) return null;
    let mat = this.dropMats.get(id);
    if (!mat) {
      const t = new THREE.CanvasTexture(itemIcon(id));
      t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
      mat = new THREE.SpriteMaterial({ map: t, alphaTest: 0.3 });
      this.dropMats.set(id, mat);
    }
    const s = new THREE.Sprite(mat);
    s.scale.setScalar(0.42);
    this.scene.add(s);
    return s;
  }
  spawnDrop(id, pos, n = 1) {
    for (let i = 0; i < n; i++) {
      const s = this.dropSprite(id);
      if (!s) return;
      this.drops.push({ nid: (this.dropNid = (this.dropNid || 0) + 1), id, pos: pos.slice(), vy: 2, sprite: s, age: 0 });
    }
    if (ITEMS[id] && ITEMS[id].variant) this.fx.sparkle(pos[0], pos[1], pos[2], 8);
  }
  updateDrops(dt) {
    const near = this.simPlayers().map((q) => [q.pos, this.playerById(q.id) || this.me]);
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.age += dt;
      d.vy -= 18 * dt;
      const ny = d.pos[1] + d.vy * dt;
      if (this.world.solidAt(Math.floor(d.pos[0]), Math.floor(ny - 0.2), Math.floor(d.pos[2]))) { d.vy = 0; d.pos[1] = Math.floor(ny - 0.2) + 1.2; }
      else d.pos[1] = ny;
      d.sprite.position.set(d.pos[0], d.pos[1] + Math.sin(d.age * 3) * 0.06, d.pos[2]);
      if (d.pos[1] < PLAYER.VOID_Y) { this.scene.remove(d.sprite); this.drops.splice(i, 1); continue; }
      const who = d.age > 0.5 && near.find(([pp, P]) => P.inv && Math.hypot(d.pos[0] - pp[0], d.pos[1] - (pp[1] + 0.6), d.pos[2] - pp[2]) < 1.7);
      if (who) {
        if (who[1].inv.add(d.id, 1) === 0) {
          this.scene.remove(d.sprite); this.drops.splice(i, 1);
          this.withActor(who[1], () => {
            this.sound('pickup');
            if (ITEMS[d.id] && ITEMS[d.id].variant) this.toast(`${j(ITEMS[d.id].name, '을/를')} 주웠어요!`, 'gold');
          });
          continue;
        }
      }
      // 생산물 수거함: 근처 바닥의 물건을 모은다 (가득 차면 그대로 둔다)
      const cs = this.world.collectors;
      if (cs.size && d.vy === 0 && d.age > (d.retry || 0.8)) {
        const at = this.world.nearest(cs, d.pos[0], d.pos[1], d.pos[2], FACILITY.COLLECTOR_R, 3);
        if (at) {
          const inv = this.world.chest(...at);
          if (inv && inv.add(d.id, 1) === 0) {
            this.scene.remove(d.sprite); this.drops.splice(i, 1);
            this.world.touch(...at);
            this.fx.sparkle(at[0] + 0.5, at[1] + 1.1, at[2] + 0.5, 1);
            continue;
          }
          d.retry = d.age + 4; // 가득 찼으면 조금 뒤에 다시 본다
        }
      }
    }
  }

  // ───── 경제 ─────
  sell(id, n) {
    n = Math.floor(n);
    if (!(n > 0) || !PRICES[id] || !this.inv.remove(id, n)) return;
    this.coins += PRICES[id] * n;
    this.sound('coin');
    this.questEvent('sell');
  }
  // 동물 팔기 (출하 상자)
  sellAnimals(list) {
    let total = 0, n = 0;
    for (const a of list) {
      if (!a.tamed || !this.animals.list.includes(a)) continue;
      total += this.animals.price(a);
      this.animals.remove(a);
      n++;
    }
    if (!n) return;
    this.coins += total;
    this.sound('coin');
    this.toast(`동물 ${n}마리를 ${total}코인에 팔았어요.`, 'good');
    this.questEvent('sell');
  }

  buy(e) { return this.buyMany(e, 1) > 0; }
  // 상점: k묶음을 한꺼번에 (가진 돈·가방 빈자리만큼만). 산 묶음 수
  buyMany(e, k = 1) {
    k = Math.max(1, Math.min(999, k | 0));
    const can = buyable(e, k, this.coins, this.inv);
    if (can <= 0) {
      this.toast(this.coins < e.price ? `${e.price.toLocaleString()}코인이 모자라요.` : '가방에 빈자리가 없어요.');
      this.sound('deny');
      return 0;
    }
    this.inv.add(e.id, e.n * can);
    this.coins -= e.price * can;
    this.sound('coin');
    const it = ITEMS[e.id];
    if (k > 1) this.toast(`${it.name} ${e.n * can}개를 ${(e.price * can).toLocaleString()}코인에 샀어요.${can < k ? ' (돈·가방 자리만큼만 샀어요)' : ''}`, 'good');
    if (it.area) this.tip('machine', it.name, `${j(it.name, '을/를')} 들고 풀밭이나 밭을 탭하면 ${it.area * 2 + 1}×${it.area * 2 + 1}칸을 한 번에 <b>거두고 · 갈고 · 물 주고 · 씨를 뿌려요</b>. 빈 밭에는 가방에서 처음 나오는 씨앗을 심고, 거둔 자리에는 같은 작물을 다시 심어요. 가리킨 곳 둘레에 일할 넓이가 네모로 보여요.`);
    this.ui.netRefresh();
    return can;
  }
  // 재료 수. 'wool'은 아무 색 양털
  countNeed(k) { return k === 'wool' ? WOOLS.reduce((s, w) => s + this.inv.count(w), 0) : this.inv.count(k); }
  removeNeed(k, n) {
    if (k !== 'wool') return this.inv.remove(k, n);
    for (const w of WOOLS) { const m = Math.min(n, this.inv.count(w)); if (m) { this.inv.remove(w, m); n -= m; } }
    return n === 0;
  }
  craft(r) {
    for (const [k, n] of Object.entries(r.need)) if (this.countNeed(k) < n) return;
    for (const [k, n] of Object.entries(r.need)) this.removeNeed(k, n);
    this.give(r.out, r.n);
    this.sound('place');
  }

  // ───── 이벤트 · 목표 · 도감 ─────
  event(type, d) {
    if (type === 'tame') {
      this.sound('tame');
      this.addDex(d);
      this.questEvent('tame', d);
    } else if (type === 'birth') {
      const { baby, mutated, parents } = d;
      this.sound('birth');
      const isNew = this.addDex(baby);
      this.toast(`${j(parents[0].name, '과/와')} ${parents[1].name} 사이에서 「${baby.name}」(${j(baby.ph.label, '이/가')}) 태어났어요!${isNew ? ' 도감에 새로 올랐어요.' : ''}`, 'love', 5);
      if (mutated) this.toast('돌연변이가 일어났어요! 유전자를 살펴보세요.', 'gold', 5);
      if (baby.ph.mutant) {
        this.toast(`${['', '', '희귀한', '아주 희귀한', '전설의', '신화 속'][baby.ph.crare] || '희귀한'} ${j(baby.ph.label, '이/가')} 태어났어요!`, 'gold', 6);
        this.fx.sparkle(baby.pos[0], baby.pos[1], baby.pos[2], 14 + baby.ph.crare * 4);
        this.questEvent('mutant');
        if (baby.ph.crare >= 4) this.questEvent('legend');
      }
      this.questEvent('birth', baby);
      this.tip('baby', '새끼가 태어났어요', '새끼는 부모에게서 색·무늬 유전자를 하나씩 물려받아요. 크기·생산량·온순함은 부모의 평균 근처로 나와요. 먹인 먹이에 따라 새끼가 달라져요: <b>클로버</b> 돌연변이, <b>당근</b> 크기, <b>밀</b> 생산량.');
    } else if (type === 'feed') this.questEvent('feed', d);
    else if (type === 'shear') this.questEvent('shear', d);
    else if (type === 'milk') this.questEvent('milk', d);
    else if (type === 'grown') this.toast(`${j(d.name, '이가/가')} 다 자랐어요.`, 'good');
  }

  addDex(a, silent) {
    const key = phenotype(a.species, a.genes).key;
    const list = this.dex[a.species] || (this.dex[a.species] = []);
    if (list.includes(key)) return false;
    list.push(key);
    if (!silent) this.questEvent('dex', null, this.dexCount());
    return true;
  }
  dexCount() { return Object.values(this.dex).reduce((s, l) => s + l.length, 0); }

  questEvent(type, data, value) {
    if (!this.quests) return;
    const done = this.quests.event(type, data, value);
    if (done) {
      const rw = done.reward || {};
      // 목표는 모두 함께. 코인은 해낸 사람이 (세계에서 저절로 이룬 것이면 들어와 있는 모두가) 받는다
      if (rw.coins) {
        if (this.actor) this.coins += rw.coins;
        else for (const P of this.players.values()) if (P.online) P.coins += rw.coins;
      }
      for (const [k, n] of Object.entries(rw.items || {})) {
        if (this.actor) this.inv.add(k, n);
        else for (const P of this.players.values()) if (P.online && P.inv) P.inv.add(k, n);
      }
      const items = Object.entries(rw.items || {}).map(([k, n]) => `${ITEMS[k].name} ${n}`).join(', ');
      const who = this.mode !== 'single' && this.actor ? `${this.actor.name}: ` : '';
      this.withActor(null, () => {
        this.toast(`${who}목표 달성! 보상: ${rw.coins ? rw.coins + '코인' : ''}${items ? ' · ' + items : ''}`, 'good', 4.5);
        this.sound('quest');
      });
      // 다음 목표가 수를 세는 것이면 바로 반영
      const nq = this.quests.cur;
      if (nq && nq.count && nq.ev === 'dex') this.quests.event('dex', null, this.dexCount());
      this.ui.quest(this.quests.cur, this.quests.prog, true);
    } else this.ui.quest(this.quests.cur, this.quests.prog);
  }
}

// ───── 도움 함수 ─────
// 예: "황금 양 몽글이를"
function lotWhat(l, p) { return `${l.mystery ? SPECIES[l.species].name : phenotype(l.species, l.genes).label} ${p.includes('/') ? j(l.name, p) : l.name + p}`; }
const WOOLS = ['wool_w', 'wool_k', 'wool_b', 'wool_g', 'wool_r']; // 만들기에 쓸 때 싼 것부터
const BURST = {
  [B.GRASS]: 0x6aa84a, [B.DIRT]: 0x86603f, [B.STONE]: 0x8a8c92, [B.SAND]: 0xdccc96, [B.LOG]: 0x6a4e30, [B.LEAVES]: 0x4a9a3a, [B.PLANKS]: 0xb08a54, [B.FARM]: 0x6a4a32, [B.FARM_WET]: 0x4a3222, [B.FENCE]: 0xc29a62, [B.BRICK]: 0x8c8e94,
  [B.GLASS]: 0xcfe8f0, [B.SLAB_STONE]: 0x8a8c92, [B.SLAB_PLANKS]: 0xb08a54, [B.LANTERN]: 0xffd070, [B.POT]: 0xb0603a, [B.SPRINKLER]: 0x9aa0a8,
  [B.WOOL_W]: 0xeeebe2, [B.WOOL_K]: 0x343238, [B.WOOL_B]: 0x8a5a36, [B.WOOL_P]: 0xf3a9c4, [B.WOOL_X]: 0x2a3070,
  [B.HARVESTER]: 0x5c9654,
};
for (const m of MUTANTS) if (m.k !== 'X') BURST[B['WOOL_' + m.k]] = m.cols ? m.cols[1] : m.hex;

function prodBar(animals, a) {
  const lab = PRODUCE[a.species].label;
  let pct = animals.prodPct(a);
  if (a.species === 'sheep' && a.wool) pct = 1;
  if (a.species === 'cow' && a.ready) pct = 1;
  return `<span>${lab} <span class="bar"><i style="width:${pct * 100}%;background:#6cb8f0"></i></span></span>`;
}

function cdist(id, p) {
  const [cx, cy, cz] = chunkXYZ(id);
  return Math.hypot(cx * CHUNK + 8 - p[0], cy * CHUNK + 8 - p[1], cz * CHUNK + 8 - p[2]);
}

// 고향섬에서 본 방위 (북은 -z)
function compassDir(dx, dz) {
  const names = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'];
  const ang = (Math.atan2(dx, -dz) * 180) / Math.PI;
  return names[Math.round(((ang + 360) % 360) / 45) % 8];
}

function readJSON(k) { try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : null; } catch { return null; } }
function writeJSON(k, o) { try { localStorage.setItem(k, JSON.stringify(o)); } catch { /* 무시 */ } }

// 복셀 DDA 광선
export function raycast(world, o, d, max) {
  let x = Math.floor(o[0]), y = Math.floor(o[1]), z = Math.floor(o[2]);
  const sx = Math.sign(d[0]), sy = Math.sign(d[1]), sz = Math.sign(d[2]);
  const tdx = sx ? Math.abs(1 / d[0]) : Infinity, tdy = sy ? Math.abs(1 / d[1]) : Infinity, tdz = sz ? Math.abs(1 / d[2]) : Infinity;
  let tx = sx ? ((sx > 0 ? x + 1 - o[0] : o[0] - x) * tdx) : Infinity;
  let ty = sy ? ((sy > 0 ? y + 1 - o[1] : o[1] - y) * tdy) : Infinity;
  let tz = sz ? ((sz > 0 ? z + 1 - o[2] : o[2] - z) * tdz) : Infinity;
  let prev = null, t = 0;
  while (t <= max) {
    const id = world.get(x, y, z);
    if (id !== B.AIR && id !== B.WATER) return { x, y, z, id, prev, t };
    prev = [x, y, z];
    if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; }
    else if (ty < tz) { y += sy; t = ty; ty += tdy; }
    else { z += sz; t = tz; tz += tdz; }
  }
  return null;
}

function rayBox(o, d, x0, y0, z0, x1, y1, z1) {
  let tmin = 0, tmax = Infinity;
  const lo = [x0, y0, z0], hi = [x1, y1, z1];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo[i] || o[i] > hi[i]) return null; continue; }
    let t1 = (lo[i] - o[i]) / d[i], t2 = (hi[i] - o[i]) / d[i];
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  return tmin;
}
