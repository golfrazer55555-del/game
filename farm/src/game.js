// 게임 본체: 렌더링, 상호작용, 저장
import * as THREE from 'three';
import { WORLD, TIME, PLAYER, PRICES, ANIMAL, TROUGH, WEATHER, BOARD, BAG, VILLAGE, ISLAND_SHOP, CONTEST_TIERS, FACILITY } from './config.js';
import { B, BLOCKS, isReplaceable, isStore, isDoor, setIce } from './blocks.js';
import { ITEMS, Inventory, SLOTS, HOTBAR, starterInventory, buyable, moveItems } from './items.js';
import { World, chunkXYZ, CX, CY, CZ, cropYield, SEED_OF, CROP_NAME, CROP_COL } from './world.js';
import { generate, ISLANDS, islandAt, addIslands, WORLD_VERSION, ISLAND_SUB, setExtraIslands, placeNear } from './terrain.js';
import { meshChunk, decorFacing } from './mesher.js';
import { unstick, escape, collides, moveBody } from './physics.js';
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
import { MUTANT } from './mutants.js';
import { migrateSave } from './migrate.js';
import { WEAR, PALETTE } from './wear.js';
import { THEMES as FASHION_THEMES, FASHION } from './fashion.js';
// 옮길 수 있는 마을 건물 (블록 ↔ 아이템). need: 지어야 생기는 건물
const VILLAGE_ITEMS = [{ b: B.SHIPBOX, item: 'shipbox' }, { b: B.BOARD, item: 'board' }, { b: B.AUCTION, item: 'auction_hall', need: 'auction' },
  // 0.26 마을 가게
  { b: B.FLORIST, item: 'florist_shop', need: 'florist' }, { b: B.CAFE, item: 'cafe_shop', need: 'cafe' }, { b: B.TAILOR, item: 'tailor_shop', need: 'tailor' },
  { b: B.EXPO, item: 'expo_hall', need: 'expo' }, { b: B.LIGHTHOUSE, item: 'lighthouse', need: 'lighthouse' }, { b: B.PLAZA, item: 'plaza', need: 'plaza' }];
const VILLAGE_BLOCK = Object.fromEntries(VILLAGE_ITEMS.filter((v) => v.need).map((v) => [v.need, v.b]));
const SHOP_BLOCKS = { [B.FLORIST]: 'florist', [B.CAFE]: 'cafe', [B.TAILOR]: 'tailor', [B.LIGHTHOUSE]: 'lighthouse', [B.PLAZA]: 'plaza' };
import { UI, starHTML, geneText, hiddenText, geneHTML, hiddenHTML, lookHTML, esc } from './ui.js';
import { rng, j } from './util.js';
import { RARE_NAME, MUTANTS, CLOVER4, mutOdds, cloverChance } from './genetics.js';
import { loadCandidates, writeSave, clearSave, rememberLoaded, savePicture, exportBackup, parseBackup, listBackups, readBackup } from './storage.js';
import { ALBUM_MAX, FRAME, composePhoto, photoFileName, albumAll, albumPut, albumDel, albumCount } from './album.js';
import { lan } from './net/lan.js';
import { NetHost, cleanName } from './net/host.js';
import { cleanChat } from './net/rpc.js';
import { NetClient } from './net/client.js';
import { Avatars } from './avatars.js';
import { machineWork, machineSeed, TASK, TASK_ALL, MACHINE_SEEDS, cleanTasks, cleanSeed } from './machines.js';
import { RangeView, RANGE } from './range.js';
import { newAwards, AWARD_DECOR } from './awards.js';
import { DeliveryView, nearSky, skyText, SKY } from './delivery.js';
import { devSetup, devAction, DEV_PASSWORD } from './devtools.js';
import { VEHICLE, VEHICLES, FLY, vehicleIndex } from './vehicles.js';
// 목장 최대 동물 수로 고를 수 있는 값 (0 = 제한 없음)
export const RANCH_MAX_OPTS = [200, 400, 0];
// 농기계 갈래가 열리는 코인
const UNLOCK_MACHINE_COINS = 3000;
const UNLOCK_MSG = {
  wear: '👗 상점 → 사기에 「꾸미기」가 생겼어요! 동물에게 옷을 입혀 보세요.',
  pet: '🐕 상점 → 사기에 「개」가 생겼어요! 목장개가 동물을 몰아 줘요.',
  machine: '🚜 상점 → 사기에 「농기계」가 생겼어요! 넓은 밭을 한 번에 돌봐요.',
};
import { EMOTE, EMOTES, EMOTE_KEYS } from './emotes.js';
import { Dogs, BREEDS, BREED_OF, DOG, DOG_NAMES, MODE_NAME, fetchRoll } from './dogs.js';
import { DecorView, decorModel, facingToward } from './decor.js';
import { IsleView, buildIsle, label as isleLabel } from './isle.js';
import { dateOf, todayEpoch, calStartFor, SEASONS, EVENTS, SEASON_ITEMS, dateText, gameDur, activeEvent } from './season.js';
import { paintSeason } from './atlas.js';
import { FISH_BY, FISHING, ANY_FISH, fishRoll, biteWait, BUFFS, addBuffs, tickBuffs } from './fishing.js';
import { FishView } from './fishview.js';
import { upgradeRefund } from './upgrades.js';
import { Trader, TRADER, traderVisit, traderLeft } from './trader.js';
import { ShipView } from './ship.js';
import { addToLine, cleanLines } from './lineage.js';
import { ExpoView, buildExpoIsle, expoScore, expoRank, penPrice, newExpo, cleanExpo } from './expo.js';
import { ANIMAL_FX, BLOODLINE, EXPO, VILLAGE_BY } from './config.js';
import { DECOR_STATE } from './decor.js';

const SET_KEY = 'cloudisle.settings.v1';
export const DRIVE_ZOOM = [0.4, 2.2]; // 농기계 시야 배수 범위
// 3인칭·2인칭 사진기: 뒤로 BACK, 오른쪽 SIDE, 위로 UP / 앞에서 FRONT (칸)
const VIEW = { BACK: 3.3, SIDE: 0.6, UP: 0.35, FRONT: 2.6 };
// 기념사진: 사진기 거리, 셋·둘·하나 세는 시간, 표현을 시작하고 찍기까지
const PHOTO = { DIST: 3.0, COUNT: 1.8, POSE: 0.9 };
const VIEW_NAME = ['1인칭', '3인칭 (뒤에서)', '2인칭 (앞에서 나를 봐요)'];
const PROFILE_KEY = 'cloudisle.profile.v1'; // 같이하기에서 쓰는 이 기기의 이름표 (id, 별명)
const MP_TIPS_KEY = 'cloudisle.mptips.v1';   // 같이하기 참가자로 본 안내
const { CHUNK } = WORLD;

export class Game {
  constructor() {
    this.canvas = document.getElementById('view');
    this.settings = Object.assign({ sens: 1, autoJump: true, sound: true, hq: true, mTasks: TASK_ALL, mSeed: '', view: 0, sfxVol: 0.7, musicVol: 0.45, ambVol: 0.5, pFrame: 'band', pStamp: false }, readJSON(SET_KEY));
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
    this.selfAv = new Avatars(this.scene); // 농기계를 탈 때·3인칭·2인칭에서 보는 내 모습
    this.camMode = [0, 1, 2].includes(this.settings.view) ? this.settings.view : 0; // 시점: 0 1인칭 · 1 3인칭(뒤) · 2 2인칭(앞)
    this.viewDist = 1;
    this.applyViewClass();
    this.dogs = new Dogs(this.scene);
    this.decor = new DecorView(this.scene);
    this.isleView = new IsleView(this.scene); // 0.20 경매장 섬 울타리 안 동물
    this.expoView = new ExpoView(this.scene); // 0.26 전시장 섬
    this.shipView = new ShipView(this.scene); // 0.27 무역상의 배
    this.trader = new Trader(); // 0.26 해외 무역상 (참가자는 방장 것을 받는다)
    this.fishView = new FishView(this.scene);
    this.ui = new UI(this);
    this.input = new Input(this.canvas, this.ui.el);
    this.input.onKey = (code) => this.onKey(code);
    this.input.onLockChange = (locked) => this.onLock(locked);

    const sel = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)), new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55 }));
    sel.visible = false;
    this.scene.add(sel);
    sel.renderOrder = 10;
    this.selBox = sel;
    this.range = new RangeView(this.scene, () => this.world);
    this.skyView = new DeliveryView(this.scene);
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
    // 안드로이드 뒤로 가기: 위에 떠 있는 것부터 하나씩 닫는다 (Esc와 같게). 첫 화면에서 열린 창이 없으면 앱을 끈다
    window.__onBack = () => {
      const ui = this.ui;
      if (this.playing) {
        if (ui.chatOpen) { ui.closeChat(); return true; }
        if (this.photoMode) { if (this.photoMode.shot) this.photoEnd(); return true; } // 찍는 중에는 기다린다
        if (ui.emoteOpen && !ui.isOpen) { ui.emotePick(false); return true; }
        if (this.placing && !ui.isOpen) { this.cancelPlace(); return true; }
      }
      if (ui.isOpen) { ui.close(); return true; }
      if (ui.tipOn) { ui.tipQ = []; ui.nextTip(); return true; }
      if (this.playing) { ui.open('menu'); return true; }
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
    const st = this.settings;
    this.audio.setVolume({ sfx: +st.sfxVol, music: +st.musicVol, amb: +st.ambVol }, !st.sound);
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
  actorYaw() { const a = this.actor; return a && !a.local && a.body ? +a.body.yaw || 0 : this.player.yaw; }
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
      limit: () => this.ranchMax(),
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
    this.placing = null;
    if (this.range) this.range.hide();
    if (this.scene) this.hideGhost();
    if (this.drive) { this.drive = null; document.body.classList.remove('driving'); this.ui.driveBar(null); this.input.sneakHold = false; this.input.touchSneak = false; }
    this.emoteView = null; document.body.classList.remove('emoting');
    if (this.photoMode) { this.photoMode = null; document.body.classList.remove('photo'); this.ui.photoCount(''); this.ui.photoShow(null); }
    if (this.selfAv) this.selfAv.clear();
    this.endFish();
    this.me.buffs = {};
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
    this.curSeason = null; this.calT = 0; // 0.20: 계절 그림은 다음 calTick에 맞춘다
    if (this.ui) this.ui.buildCompass(); // 띄운 섬이 나침반에 나오게
  }

  fresh() {
    this.dogs.clear();
    this.extraIslands = [];
    setExtraIslands([]); setExtraWild([]);
    this.world = new World();
    const info = generate(this.world, 20261204);
    this.spawn = info.spawn;
    faceVillage(this.world, this.spawn);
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
    this.village = { give: {}, built: {}, pos: {}, expo: newExpo(), lines: {} };
    this.cal0 = todayEpoch(); // 0.20: 새 목장은 실제 오늘 날짜에서 시작
    this.auction = new Auction();
    this.trader = new Trader();
    this.bagLevel = 0;
    this.news03 = false;
    this.unlockReady = false; this.unlockNew = {};
    this.setupCommon();
    this.animals.populate();
    for (const a of this.animals.list) if (a.tamed) this.addDex(a, true);
    this.world.markAllDirty();
    if (this.chunks) for (const id of this.chunks.keys()) this.world.dirty.add(id);
  }

  load(s) {
    if (!s || s.v !== 1) throw new Error('버전이 다릅니다');
    migrateSave(s);
    this.extraIslands = Array.isArray(s.extraIslands) ? s.extraIslands.filter((e) => e && ISLAND_SHOP.KINDS[e.kind]) : [];
    setExtraIslands(this.extraIslands); setExtraWild(this.extraIslands);
    const w = new World();
    w.load(s.world);
    this.world = w;
    if (this.chunks) for (const id of this.chunks.keys()) w.dirty.add(id); // 전 세계의 그림도 지운다
    this.spawn = s.spawn;
    this.makeMe(s.coins, s.bed);
    this.loadPlayers(s.players);
    this.time = s.time;
    this.cal0 = Number.isInteger(s.cal0) ? s.cal0 : calStartFor(s.time); // 0.20 달력 (예전 저장: 지금 날 = 실제 오늘)
    this.bagLevel = Math.min(BAG.PRICES.length, s.bagLevel | 0);
    this.inv = Inventory.from(s.inv, SLOTS + BAG.STEP * this.bagLevel);
    // 0.21: 없어진 물건(감자·토마토·딸기·호박과 그 요리, 사료·케이크)은 판 값으로 돌려준다
    this.removedRefund = (this.inv.refund || 0) + (w.refund || 0);
    this.coins += this.removedRefund;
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
    this.unlockReady = false; this.unlockNew = {};
    this.news03 = !s.village; // 0.2까지의 저장 파일: 새로 생긴 것을 한 번 알려 준다
    const v = s.village || {};
    this.village = { give: v.give || {}, built: v.built || {}, pos: v.pos || {}, expo: cleanExpo(v.expo), lines: v.lines || {} };
    this.trader = Trader.from(s.trader);
    this.upRefund = upgradeRefund(v.up); // 0.26: 없앤 목장 발전에 쓴 코인을 돌려준다
    this.coins += this.upRefund;
    this.stationGone = removeStation(w, this.village);
    if (this.stationGone) this.coins += this.stationGone;
    this.millGone = removeMill(w, this.village);
    if (this.millGone) this.coins += this.millGone;
    this.inv.remove('mill_house', this.inv.count('mill_house'));
    this.auction = Auction.from(s.auction);
    // 0.3 저장 파일: 경매에서 부른 사람·올린 사람은 이 기기 주인
    for (const l of this.auction.lots) {
      if (l.leader === 'me' && !l.pid) l.pid = this.me.id;
      if (l.src === 'mine' && !l.seller) l.seller = this.me.id;
      if (l.auto && !l.autoPid) l.autoPid = this.me.id;
    }
    this.setupCommon();
    this.animals.load(s.animals);
    this.dogs.load(s.dogs);
    // 예전 세계: 새 섬과 게시판을 더하고 그 섬의 야생 동물을 풀어 놓는다
    if (this.worldVer < WORLD_VERSION) {
      const added = addIslands(w, this.worldVer, undefined, [this.player.body.pos, this.spawn, ...(this.bed ? [[this.bed[0], this.bed[1] + 1, this.bed[2]]] : [])].filter(Boolean));
      for (const id of added) if (WILD[id]) for (let i = 0; i < WILD[id].count; i++) this.animals.spawnWild(id);
      this.worldVer = WORLD_VERSION;
      this.migrated = added.filter((id) => ISLAND_SUB[id]);
    }
    for (const d of s.drops || []) if (ITEMS[d.id]) this.spawnDrop(d.id, d.pos);
    this.ensureVillage();
    this.ensureIsle();
    this.ensureExpo();
    this.village.lines = cleanLines(this.village.lines, [...this.animals.list, ...this.village.expo.pens.map((p) => p.a).filter(Boolean)]);
    faceVillage(w, this.spawn); // 0.20: 방향이 없는 상점·게시판은 고향 쪽을 보게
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
        village: this.village, auction: this.auction.toJSON(), bagLevel: this.bagLevel, extraIslands: this.extraIslands, cal0: this.cal0,
        drops: this.drops.map((d) => ({ id: d.id, pos: d.pos.map((v) => +v.toFixed(2)) })),
        dogs: this.dogs.toJSON(), trader: this.trader.toJSON(),
      };
  }
  save() {
    if (this.mode === 'client') return; // 같이하기 세계는 방장 폰에만 저장된다
    if (this.importing) return; // 백업을 불러오는 중: 지금 세계로 덮어쓰지 않는다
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
  // ───── 목장 백업 (0.18): 파일로 내보내고, 파일에서 불러온다 ─────
  async exportBackup() {
    if (this.mode === 'client') return { ok: false, msg: '같이하기 세계는 방장 폰에서 백업해요.' };
    this.save();
    const s = this.saveObject();
    if (this.mode === 'host') s.players = this.savePlayers();
    try { const r = await exportBackup(s, this.slot); return { ok: true, msg: `백업 파일을 만들었어요: ${r.where} › ${r.name}`, name: r.name }; }
    catch (e) { console.warn(e); return { ok: false, msg: '백업 파일을 만들지 못했어요. 저장 공간이나 권한을 확인해 주세요.' }; }
  }
  listBackups() { return listBackups(); }
  readBackupFile(name) { return readBackup(name); }
  parseBackup(text) { return parseBackup(text); }
  // 백업으로 지금 칸을 바꾼다. 혼자 하기에서만 (같이하기 방이 열려 있으면 친구 세계가 엉킨다)
  async importBackup(obj) {
    if (this.mode !== 'single') return { ok: false, msg: '혼자 하기에서만 불러올 수 있어요. 방을 닫고 혼자 하기에서 불러 주세요.' };
    if (!obj || obj.v !== 1 || !obj.world) return { ok: false, msg: '구름섬 목장 백업 파일이 아니에요.' };
    this.importing = true;
    try {
      const o = { ...obj, savedAt: Date.now() }; // 가장 최근 저장본이 되게
      await writeSave(o, this.slot);
      rememberLoaded(o, this.slot);
    } catch (e) { this.importing = false; console.warn(e); return { ok: false, msg: '불러오지 못했어요: ' + e.message }; }
    setTimeout(() => location.reload(), 900); // 새로 켜면 처음 화면에서 '이어하기'로 백업한 목장이 열린다
    return { ok: true, msg: '백업을 불러왔어요. 게임을 다시 켜요…' };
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
      this.players.set(id, { id, name: String(p.name || '농부').slice(0, 10), coins: (p.coins | 0) + (inv.refund | 0), bed: Array.isArray(p.bed) ? p.bed : null, color: p.color | 0, inv, bagLevel, online: false, local: false,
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
    this.decor.clear(); this.isleView.clear(); this.expoView.clear(); this.shipView.clear();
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
    this.decor.clear(); this.isleView.clear(); this.expoView.clear(); this.shipView.clear();
      this.chunks.clear();
      this.fresh();
      this.buildAllChunks();
      this.hasSave = false;
      this.start();
    };
    document.getElementById('t-help').onclick = () => { this.audio.unlock(); this.ui.open('help'); };
    document.getElementById('t-dev').onclick = () => { this.audio.unlock(); this.ui.open('devlogin'); };
  }
  toTitle() {
    if (this.mode !== 'single') { this.leaveGame(); return; }
    this.save(); if (document.pointerLockElement) document.exitPointerLock();
    if (this.dev) { this.leaveDev(); return; }
    this.showTitle();
  }

  // ───── 개발자 월드 (시작 화면 오른쪽 아래, 비밀번호) ─────
  // 혼자 하기 세계와 따로 저장된다. 나가면 혼자 하기 세계를 다시 불러온다
  async startDev(pw) {
    if (pw !== DEV_PASSWORD) return false;
    if (this.playing || this.devLoading) return true;
    this.devLoading = true;
    try {
      this.ui.close();
      this.mode = 'single';
      this.dev = true;
      const had = await this.loadSlot('dev');
      if (!had) {
        // 마을을 지을 때 뜨는 알림은 건너뛴다
        const toast = this.toast, tip = this.tip;
        this.toast = () => {}; this.tip = () => false;
        try { devSetup(this); } finally { this.toast = toast; this.tip = tip; }
      }
      this.rebuildChunks();
      this.start();
    } finally { this.devLoading = false; }
    return true;
  }
  // 개발자 세계를 처음 상태로 (저장된 개발 세계를 지우고 새로 만든다)
  async resetDev() {
    if (!this.dev || this.devLoading) return false;
    this.devLoading = true;
    try {
      this.playing = false;
      this.ui.close();
      if (this.photoMode) this.photoEnd(true);
      if (this.drive) this.drive = null;
      this.timeScale = 1;
      await clearSave('dev');
      rememberLoaded(null, 'dev');
      this.slot = 'dev';
      this.fresh();
      const toast = this.toast, tip = this.tip;
      this.toast = () => {}; this.tip = () => false;
      try { devSetup(this); } finally { this.toast = toast; this.tip = tip; }
      this.rebuildChunks();
      this.start();
      this.save();
      this.ui.toast('개발자 세계를 처음 상태로 되돌렸어요', 'good');
    } finally { this.devLoading = false; }
    return true;
  }
  async leaveDev() {
    this.playing = false;
    this.ui.close();
    this.dev = false;
    this.timeScale = 1;
    this.hasSave = await this.loadSlot('single');
    this.rebuildChunks();
    this.showTitle();
  }
  devDo(act, arg) {
    if (!this.dev) return;
    const msg = devAction(this, act, arg);
    if (msg) this.toast(msg, 'good');
    this.sound('click');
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
    return [...this.players.values()].map((P) => ({ id: P.id, name: P.name, coins: P.coins | 0, color: P.color | 0, online: !!P.online, asleep: !!P.asleep, host: P.id === this.hostId, bed: P.bed, buffs: roundBuffs(P.buffs) }));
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
    this.ui.banner(this.dev ? '개발자 월드' : this.mode === 'single' ? '구름섬 목장' : '같이하기', `${dateText(this.date(), true)} · ${Math.floor(this.time / TIME.DAY) + 1}일차`);
    document.getElementById('dev-chip').hidden = !this.dev;
    this.ui.players();
    setTimeout(() => {
      this.tip('welcome', '구름섬 목장에 온 걸 환영해요!', (this.input.touch ? '왼쪽 아래를 끌어 걷고, 오른쪽을 끌어 둘러봐요. 짧게 탭하면 쓰고, 길게 누르면 캐요.' : 'WASD로 걷고 마우스로 둘러봐요. 오른쪽 클릭으로 쓰고, 왼쪽 클릭을 누르고 있으면 캐요.') + ' 왼쪽 위 <b>목표</b>를 하나씩 따라가면 목장 일을 배울 수 있어요.');
      if (this.news03) this.tip('news03', '새로운 것이 생겼어요!', '상점에 <b>건축</b>(유리·문·랜턴…)과 <b>시설</b>(스프링클러·자동 급식기·육아방·수거함·가방 늘리기) 탭이 생겼어요. 게시판의 <b>마을</b> 탭에서 코인을 기부하면 <b>경매장</b>·<b>방앗간</b>을 지을 수 있어요. 품평회는 <b>지역·전국</b> 등급이 열렸어요.');
      const mpText = '<b>동물·밭·상자는 함께</b> 쓰고 <b>가방과 코인은 사람마다 따로</b>예요. 물건은 상자에 넣어 나눠 가져요. 밤에는 <b>모두 잠들어야</b> 아침이 와요. <b>채팅</b> 단추(PC: Enter)로 이야기해요.';
      if (this.mode === 'host') this.tip('mp_host2', '방을 열었어요', `같은 Wi-Fi에 있는 친구가 <b>같이하기 → 방 찾기</b>에서 들어올 수 있어요. ${mpText} 이 세계는 이 폰에만 저장돼요.`);
      if (this.mode === 'client') this.tip('mp_join2', '같이하기', `${mpText} 세계는 방장 폰에 저장돼요.`);
      if (this.stationGone != null) { this.tip('nostation', '구름 정류장이 없어졌어요', `이제 섬은 <b>흙</b>을 놓아 스스로 넓혀요. 섬 가장자리 옆면에 흙을 붙여 놓으면 땅이 넓어지고, 풀 옆의 흙은 시간이 지나면 풀이 돼요. 흙은 <b>상점 → 건축</b>에서 사요. 전에 띄운 섬은 그대로 있어요.${this.stationGone ? ` 정류장에 기부한 <b>${this.stationGone.toLocaleString()}코인</b>을 돌려드렸어요.` : ''}`); this.stationGone = null; }
      if (this.removedRefund) { this.tip('removed21', '작물이 계절 작물로 바뀌었어요', `감자·토마토·딸기·호박과 그 요리, 사료·케이크가 없어졌어요. 가방·상자·여물통에 있던 것은 <b>${this.removedRefund.toLocaleString()}코인</b>으로 돌려드렸어요. 이제 상점에서 <b>계절 작물</b> 씨앗을 팔아요.`); this.removedRefund = 0; }
      if (this.upRefund) { this.tip('noupgrade26', '목장 발전이 없어졌어요', `목장 발전은 키우고 교배하는 재미를 흐려서 없앴어요. 쓴 <b>${this.upRefund.toLocaleString()}코인</b>을 돌려드렸어요.`); this.upRefund = 0; }
      if (this.millGone != null) { this.tip('nomill', '방앗간이 없어졌어요', `방앗간은 0.20에서 없어졌어요.${this.millGone ? ` 방앗간에 기부한 <b>${this.millGone.toLocaleString()}코인</b>을 돌려드렸어요.` : ''}`); this.millGone = null; }
      if (this.migrated && this.migrated.length) this.tip('newisle', '새 섬이 생겼어요!', `<b>과수원섬</b>(북동쪽, 돼지), <b>연못섬</b>(남쪽, 오리), <b>언덕섬</b>(서쪽, 토끼)이 떠올랐어요. 상점 옆에는 주문과 품평회가 열리는 <b>게시판</b>이 생겼어요.`);
    }, 800);
    this.save();
    try { if (this.input.touch && document.documentElement.requestFullscreen && !window.Capacitor) document.documentElement.requestFullscreen().catch(() => {}); } catch { /* 무시 */ }
  }

  onSheet(open) {
    if (open) this.cancelPlace();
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
    if (this.photoMode) { if (code === 'Escape' && this.photoMode.shot) this.photoEnd(); return true; }
    if (this.ui.emoteOpen && !this.ui.isOpen) {
      const k = EMOTE_KEYS.indexOf(code);
      if (k >= 0) { if (this.ui.photoPick) this.photo(EMOTES[k].id); else this.emote(EMOTES[k].id); return true; }
      if (code === 'KeyP') { this.ui.setPhotoPick(!this.ui.photoPick); return true; }
      if (code === 'KeyN' && this.ui.photoPick) { this.photo(null); return true; }
      if (code === 'Escape' || code === 'KeyV') { this.ui.emotePick(false); return true; }
    }
    if (code === 'KeyV' && !this.ui.isOpen) { this.ui.emotePick(true); return true; }
    if (code === 'KeyC' && !this.ui.isOpen) { this.cycleView(); return true; }
    if (this.drive && !this.ui.isOpen && code === 'KeyF') { this.toggleWork(); return true; }
    // 운전 중 숫자: 1~4 할 일 켜고 끄기 · 5 심을 씨앗 (단축바를 바꾸면 내리게 되므로 대신 쓴다)
    if (this.drive && !this.ui.isOpen) {
      const dm = /^Digit([1-5])$/.exec(code);
      if (dm) { if (dm[1] === '5') this.cycleDriveSeed(); else this.toggleDriveTask([TASK.HARVEST, TASK.TILL, TASK.WATER, TASK.PLANT][+dm[1] - 1]); return true; }
    }
    if (this.placing && !this.ui.isOpen) {
      if (code === 'Enter' || code === 'NumpadEnter' || code === 'KeyF') { this.confirmPlace(); return true; }
      if (code === 'KeyQ' && this.placing.kind) { this.rotatePlace(); return true; }
      if (code === 'Escape') { this.cancelPlace(); return true; }
    }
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
    for (const id of this.chunks.keys()) this.world.dirty.add(id); // 비게 된 청크도 지운다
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
    this.decor.setChunk(id, m.decor);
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
      if (free) { this.simStep(dt * (this.timeScale || 1)); this.step(dt); }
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

    this.dogs.animate(dt, this.sky.daylight);
    this.decor.near = this.drive ? null : this.player.body.pos;
    this.decor.update(dt, this.sky.daylight);
    this.isleView.update(dt, this.village && this.village.pos && this.village.pos.isle, this.auction, this.player && this.player.body.pos, this.sky.daylight, this.time);
    this.expoView.update(dt, this.village && this.village.pos && this.village.pos.expoIsle, this.village && this.village.expo, this.player && this.player.body.pos, this.sky.daylight);
    DECOR_STATE.festive = this.festive();
    this.shipView.update(dt, !!(this.trader && this.trader.here(this.boardDay()) && this.trader.stock.length), this.world);
    if (this.playing && this.board) { this.skyView.sync(this.board.sky || []); this.skyView.update(dt, this.player.yaw); } else if (this.skyView.items.size) this.skyView.clear();
    if (this.ghost && this.ghost.o.anim) this.ghost.o.anim(this.decor.t, dt);
    this.flushChunks(this.playing ? 3 : 8);
    const eye = this.camera.position;
    this.sky.update((this.time / TIME.DAY) % 1, eye, dt, this.rainAmt || 0);
    this.audio.update(dt, { day: this.sky.daylight, rain: this.rainAmt || 0, playing: this.playing && !this.sleeping });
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
      for (const P of this.players.values()) tickBuffs(P.buffs, dt);
      this.worldTickT += dt;
      if (this.worldTickT >= 0.5) { this.world.tick(this.worldTickT, this.time); this.worldTickT = 0; this.autoHarvestFx(); }
      this.animals.update(dt);
      this.dogs.update(dt, this.dogCtx());
      this.updateDrops(dt);
      this.updateWeather(dt);
      this.updateBoard();
      this.updateAuction(dt);
      this.updateTrader();
      this.dropApples(dt);
      if (this.mode === 'host') this.checkSleepers();
      this.saveT -= dt;
      if (this.saveT <= 0) { this.saveT = 30; this.save(); }
    } finally { this.actor = this.me; }
  }
  // 참가자: 세계는 방장 폰이 흘리고, 여기서는 받은 것을 그린다
  clientSim(dt) {
    this.time += dt;
    tickBuffs(this.me.buffs, dt);
    this.animals.remoteUpdate(dt);
    this.dogs.remoteUpdate(dt);
    if (this.net) this.net.drawDrops(dt);
    this.rainAmt += ((this.weather.rain ? 1 : 0) - this.rainAmt) * Math.min(1, dt * 0.4);
    this.ui.weather(this.weather.rain);
  }

  // 내 몸 움직이기, 둘러보기, 조준 (창이 닫혀 있을 때)
  step(dt) {
    const input = this.input, p = this.player;
    input.poll();
    const look = input.takeLook();
    const wh = input.takeWheel(), pinch = input.takePinch();
    if (this.photoMode) { this.photoStep(dt); return; }
    // 0.22: 농기계를 타면 휠·두 손가락으로 시야 확대·축소
    if (this.drive && (wh || pinch)) this.zoomDrive(wh * 0.12 - pinch * 0.004);
    else if (wh) this.selectSlot((this.inv.sel + wh + 9) % 9);
    if (this.drive && this.driveStep(dt, look)) { this.stepRest(dt); return; }
    p.yaw -= look.dx;
    p.pitch = Math.max(-1.55, Math.min(1.55, p.pitch - look.dy));
    p.speedMul = this.myBuffs().speed > 0 ? BUFFS.speed.mul : 1;
    p.update(dt, input, this.world);
    // 블록 속에 끼어 움직일 수 없으면 잠깐 뒤 가까운 빈 곳으로 꺼낸다
    const pb = p.body;
    if (collides(this.world, pb.pos[0], pb.pos[1], pb.pos[2], pb.hw, pb.h, pb.tallFence)) {
      this.stuckT = (this.stuckT || 0) + dt;
      if (this.stuckT > 0.3) { escape(pb, this.world); this.stuckT = 0; }
    } else this.stuckT = 0;

    if (p.body.pos[1] < PLAYER.VOID_Y) this.respawn();
    this.gateCheck(pb);

    const e = p.eye();
    if (this.camMode && !this.emoteView) this.viewCam(dt, e);
    else {
      this.camera.position.set(e[0], e[1], e[2]);
      this.camera.rotation.set(p.pitch, p.yaw, 0);
    }
    // 달리면 시야가 조금 넓어진다
    const fov = this.baseFov + (p.running && Math.hypot(pb.vel[0], pb.vel[2]) > PLAYER.WALK * 0.9 ? 8 : 0);
    if (Math.abs(fov - this.camera.fov) > 0.05) { this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 8); this.camera.updateProjectionMatrix(); }
    if (this.emoteView) this.emoteCam(dt, look);
    this.stepRest(dt);
  }

  // ───── 목장개 ─────
  dogCtx() {
    const c = this._dogCtx || (this._dogCtx = {
      r: () => this.r(),
      owner: (id) => {
        const P = this.players.get(id);
        if (!P || !P.online || P.asleep) return null;
        const pos = P.local ? this.player.body.pos : P.body && P.body.pos;
        return pos ? { pos } : null;
      },
      herd: (pos, R) => this.herdAnimals(pos, R),
      fetch: (d) => this.dogFetch(d),
      sound: (name, pos) => this.soundAt(name, pos),
    });
    c.world = this.world; c.spawn = this.spawn;
    return c;
  }
  // 둘레의 길들인 동물을 pos 쪽으로 모은다 (2초 동안, 개가 계속 다시 부른다)
  herdAnimals(pos, R) {
    for (const a of this.animals.list) {
      if (!a.tamed || a.follow) continue;
      if (Math.hypot(a.pos[0] - pos[0], a.pos[2] - pos[2]) > R || Math.abs(a.pos[1] - pos[1]) > 8) continue;
      a.herdTo = pos.slice(); a.herdT = 2;
    }
  }
  dogFetch(d) {
    const P = this.players.get(d.owner);
    if (!P) return;
    const [id, n] = fetchRoll(this.r);
    this.spawnDrop(id, [d.pos[0], d.pos[1] + 0.5, d.pos[2]], n);
    this.withActor(P, () => {
      this.toast(`${j(d.name, '이가/가')} ${n > 1 ? `${ITEMS[id].name} ${n}개를` : j(ITEMS[id].name, '을/를')} 물어 왔어요!`, 'good');
      this.sound('bark');
    });
  }
  // 가까이 있는 사람에게만 들리는 소리
  soundAt(name, pos) {
    for (const P of this.players.values()) {
      if (!P.online) continue;
      const pp = P.local ? this.player.body.pos : P.body && P.body.pos;
      if (!pp || Math.hypot(pp[0] - pos[0], pp[2] - pos[2]) > 18) continue;
      if (P.local) this.audio.play(name);
      else if (this.net) this.net.event(P, { k: 'sound', name });
    }
  }
  // 개 아이템을 들고 땅을 탭하면 그 자리에 개가 나온다
  releaseDog(item, h) {
    const breed = BREED_OF[item], who = this.actor || this.me;
    if (!breed || !h.prev) return;
    if (this.dogs.ownedBy(who.id).length >= DOG.MAX) { this.toast(`개는 한 사람이 ${DOG.MAX}마리까지 데리고 있을 수 있어요.`); this.sound('deny'); return; }
    // 풀·꽃·작물을 가리키면 그 자리에 (위가 아니라)
    const [x, y, z] = BLOCKS[h.id].shape === 'cross' ? [h.x, h.y, h.z] : h.prev;
    if (collides(this.world, x + 0.5, y + 0.01, z + 0.5, 0.25, 0.7, true) || !this.world.solidAt(x, y - 1, z)) { this.toast('개가 설 수 있는 땅을 탭해 주세요.'); this.sound('deny'); return; }
    this.inv.remove(item, 1);
    const used = new Set(this.dogs.list.map((d) => d.name));
    const names = DOG_NAMES.filter((n) => !used.has(n));
    const name = names.length ? names[Math.floor(this.r() * names.length)] : BREEDS[breed].n;
    const ab = this.actorBody();
    const d = this.dogs.add({ breed, name, owner: who.id, pos: [x + 0.5, y + 0.01, z + 0.5], yaw: Math.atan2(x + 0.5 - ab.pos[0], z + 0.5 - ab.pos[2]) });
    d.happyT = 3;
    this.fx.sparkle(x + 0.5, y + 0.5, z + 0.5, 10);
    this.sound('bark');
    this.toast(`${BREEDS[breed].n} ${j(name, '이가/가')} 왔어요!`, 'love');
    this.tip('dog', '목장개', `개를 <b>탭</b>하면 쓰다듬고 일을 시킬 수 있어요. <b>따라오기</b> · <b>기다리기</b> · <b>동물 몰기</b>(둘레의 길들인 동물을 내 쪽으로 모아요)를 고를 수 있어요. 따라다니다 가끔 씨앗·사과 같은 것을 <b>물어 와요</b>. 보더콜리는 더 넓게 몰아요.`);
  }
  // 개에게 시키기 (참가자는 RPC). cmd: pet · follow · stay · herd · bag · name:이름
  dogCmd(id, cmd) {
    const d = this.dogs.byId(id), who = this.actor || this.me;
    if (!d) return { ok: false, msg: '개가 보이지 않아요.' };
    const b = this.actorBody();
    if (Math.hypot(b.pos[0] - d.pos[0], b.pos[2] - d.pos[2]) > 12) return { ok: false, msg: '개가 너무 멀리 있어요.' };
    if (cmd === 'pet') {
      this.dogs.command(d, 'pet');
      this.fx.hearts({ pos: d.pos, body: { h: 0.6 } }, 3);
      this.sound('bark');
      return { ok: true };
    }
    if (d.owner !== who.id) { const P = this.players.get(d.owner); return { ok: false, msg: `${P ? P.name : '다른 사람'}의 개라서 쓰다듬기만 할 수 있어요.` }; }
    if (cmd === 'bag') {
      const item = BREEDS[d.breed].item;
      if (this.inv.room(item) < 1) return { ok: false, msg: '가방이 가득 찼어요.' };
      this.dogs.remove(d);
      this.inv.add(item, 1);
      this.sound('pickup');
      return { ok: true, msg: `${j(d.name, '을/를')} 가방에 넣었어요. 다시 땅을 탭하면 나와요.` };
    }
    if (cmd.startsWith('name:')) {
      const n = cleanName(cmd.slice(5));
      if (!n) return { ok: false, msg: '이름을 적어 주세요.' };
      d.name = n;
      return { ok: true };
    }
    if (!MODE_NAME[cmd]) return { ok: false };
    this.dogs.command(d, cmd);
    if (cmd === 'herd') { this.sound('bark'); return { ok: true, msg: `${j(d.name, '이가/가')} 둘레 ${BREEDS[d.breed].herd}칸의 길들인 동물을 몰아와요!` }; }
    return { ok: true };
  }

  // ───── 감정 표현 ─────
  emote(e) {
    if (!EMOTE[e] || !this.playing) return;
    const now = performance.now();
    if (this.emoteAt && now - this.emoteAt < 600) return;
    this.emoteAt = now;
    this.ui.emotePick(false);
    if (this.mode === 'client') this.net.emote(e);
    else if (this.mode === 'host' && this.net) this.net.emoteOut(this.me, e);
    if (this.mode !== 'client') this.emoteReact(this.player.body.pos, e);
    // 내 모습: 운전 중이면 뒤에서 보는 모습에, 아니면 잠깐 앞에서 보여 준다
    const b = this.player.body, p = this.player;
    if (!this.drive) { this.emoteView = { t: EMOTE[e].time, e }; this.camDist = 3.2; document.body.classList.add('emoting'); }
    const a = this.selfAv.set('me', this.myName, this.me.color | 0, b.pos, p.yaw, 0, false, this.drive ? vehicleIndex(this.drive.id) : 0);
    a.tag.visible = false; a.live = 0; a.root.visible = true;
    this.selfAv.emote('me', e);
    this.sound('click');
  }
  // ───── 기념사진: 앞에서 나를 보는 사진기 + 감정 표현. 화면 글자 없이 찍어 저장한다 ─────
  photo(e = null) {
    if (!this.playing || this.photoMode) return;
    if (this.drive) { this.toast('농기계에서 내린 뒤 찍어요'); return; }
    this.ui.emotePick(false);
    if (this.emoteView) this.endEmoteView();
    this.cancelPlace();
    this.photoMode = { t: 0, e: EMOTE[e] ? e : null, posed: false, shot: false, url: null };
    document.body.classList.add('photo');
    this.sound('click');
  }
  photoStep(dt) {
    const m = this.photoMode, p = this.player, b = p.body;
    m.t += dt;
    const tgt = [b.pos[0], b.pos[1] + 1.15, b.pos[2]];
    const [fx, fz] = p.forward();
    const dir = [fx * 0.95, 0.31, fz * 0.95];
    const far = this.camRoom(tgt, dir, PHOTO.DIST);
    this.camera.position.set(tgt[0] + dir[0] * far, tgt[1] + dir[1] * far, tgt[2] + dir[2] * far);
    this.camera.lookAt(tgt[0], tgt[1] - 0.05, tgt[2]);
    if (!m.posed && m.t >= PHOTO.COUNT) {
      m.posed = true;
      if (m.e) { this.emoteAt = 0; this.emote(m.e); this.emoteView = null; document.body.classList.remove('emoting'); }
    }
    const a = this.selfAv.set('me', this.myName, this.me.color | 0, b.pos, p.yaw, 0, false, 0, this.inv.held ? this.inv.held.id : '');
    a.pos = b.pos.slice(); a.target = b.pos.slice(); a.yaw = a.tyaw = p.yaw; a.tag.visible = false; a.live = 0; a.root.visible = true;
    this.selfAv.update(dt, this.sky.daylight);
    this.ui.photoCount(m.posed ? '' : String(Math.max(1, Math.ceil((PHOTO.COUNT - m.t) / (PHOTO.COUNT / 3)))));
    if (m.posed && !m.shot && m.t >= PHOTO.COUNT + (m.e ? PHOTO.POSE : 0.15)) {
      m.shot = true;
      const raw = this.photoShot();
      this.sound('shutter');
      if (document.pointerLockElement) document.exitPointerLock();
      this.photoTaken(raw);
    }
  }
  // 지금 화면을 그대로 (테두리 없이) 캔버스로
  photoShot() {
    this.renderer.render(this.scene, this.camera);
    const src = this.renderer.domElement;
    const c = document.createElement('canvas');
    c.width = src.width; c.height = src.height;
    c.getContext('2d').drawImage(src, 0, 0);
    return c;
  }
  // 찍은 사진: 테두리를 입혀 보여 주고, 사진첩에 넣는다
  async photoTaken(raw) {
    const m = this.photoMode;
    m.raw = raw;
    m.meta = { who: this.myName, day: Math.floor(this.time / TIME.DAY) + 1, date: Date.now() };
    this.photoCompose();
    m.albumMsg = '';
    try {
      if (await albumCount() >= ALBUM_MAX) m.albumMsg = `사진첩이 가득 찼어요(${ALBUM_MAX}장). 도감 › 사진첩에서 몇 장 지우면 다시 모여요.`;
      else {
        const rec = { id: m.meta.date, ...m.meta, frame: m.frame, stamp: m.stamp, raw: raw.toDataURL('image/jpeg', 0.9), thumb: composePhoto(raw, this.photoOpts(), 200 / raw.height).toDataURL('image/jpeg', 0.8) };
        await albumPut(rec);
        if (this.photoMode === m) m.albumId = rec.id;
        m.albumMsg = '사진첩에 넣었어요 (도감 › 사진첩)';
      }
    } catch (err) { m.albumMsg = '사진첩에 넣지 못했어요'; }
    if (this.photoMode === m) this.ui.photoShow(m.url);
  }
  photoOpts() { const m = this.photoMode; return { frame: m.frame, stamp: m.stamp, ...m.meta }; }
  photoCompose() {
    const m = this.photoMode;
    m.frame = FRAME[this.settings.pFrame] ? this.settings.pFrame : 'band';
    m.stamp = !!this.settings.pStamp;
    m.url = composePhoto(m.raw, this.photoOpts()).toDataURL('image/png');
  }
  // 사진 보기 창에서 테두리·날짜 도장 바꾸기 (사진첩의 것도 함께 바뀐다)
  photoStyle(frame, stamp) {
    const m = this.photoMode;
    if (!m || !m.raw) return;
    if (frame != null && FRAME[frame]) this.settings.pFrame = frame;
    if (stamp != null) this.settings.pStamp = !!stamp;
    this.applySettings();
    this.photoCompose();
    if (m.albumId) albumAll().then((l) => { const r = l.find((x) => x.id === m.albumId); if (r) { r.frame = m.frame; r.stamp = m.stamp; r.thumb = composePhoto(m.raw, this.photoOpts(), 200 / m.raw.height).toDataURL('image/jpeg', 0.8); return albumPut(r); } return null; }).catch(() => {});
    this.ui.photoShow(m.url);
  }
  async photoSave() {
    const m = this.photoMode;
    if (!m || !m.url) return null;
    try { const where = await savePicture(photoFileName(m.meta.date), m.url); return { ok: true, msg: `저장했어요: ${where}` }; }
    catch (err) { return { ok: false, msg: '저장하지 못했어요. 저장 공간이나 권한을 확인해 주세요.' }; }
  }
  // 다시 찍기: 방금 넣은 사진은 사진첩에서 뺀다
  photoAgain() {
    const m = this.photoMode;
    if (!m) return;
    if (m.albumId) albumDel(m.albumId).catch(() => {});
    this.photoEnd(true);
    this.photo(m.e);
  }
  photoEnd(again) {
    if (!this.photoMode) return;
    this.photoMode = null;
    document.body.classList.remove('photo');
    this.ui.photoCount('');
    this.ui.photoShow(null);
    if (!this.camMode && !this.drive && !this.emoteView) this.selfAv.clear();
    if (!this.input.touch && !again) this.input.requestLock();
  }
  // 둘레의 길들인 동물이 반긴다
  emoteReact(pos, e) {
    if (!['wave', 'clap', 'heart', 'dance', 'cheer', 'bow'].includes(e)) return;
    let n = 0;
    for (const a of this.animals.list) {
      if (!a.tamed || n >= 8) continue;
      if (Math.hypot(a.pos[0] - pos[0], a.pos[2] - pos[2]) > 7 || Math.abs(a.pos[1] - pos[1]) > 3) continue;
      this.fx.hearts(a, e === 'heart' ? 3 : 1); n++;
    }
  }
  // 감정 표현을 하는 동안 앞에서 나를 본다. 움직이면 바로 1인칭으로
  emoteCam(dt, look) {
    const v = this.emoteView, p = this.player, b = p.body, inp = this.input;
    v.t -= dt;
    if (v.t <= 0 || Math.hypot(inp.move.x, inp.move.y) > 0.1 || inp.jump || Math.abs(look.dx) + Math.abs(look.dy) > 0.002) { this.endEmoteView(); return; }
    const tgt = [b.pos[0], b.pos[1] + 1.25, b.pos[2]];
    const [fx, fz] = p.forward();
    const dir = [fx * 0.94, 0.33, fz * 0.94];
    const far = this.camRoom(tgt, dir, 3.2);
    this.camDist += (far - this.camDist) * Math.min(1, dt * (far < this.camDist ? 20 : 4));
    this.camera.position.set(tgt[0] + dir[0] * this.camDist, tgt[1] + dir[1] * this.camDist, tgt[2] + dir[2] * this.camDist);
    this.camera.lookAt(tgt[0], tgt[1] - 0.1, tgt[2]);
    const a = this.selfAv.map.get('me');
    if (a) { a.pos = b.pos.slice(); a.target = b.pos.slice(); a.yaw = a.tyaw = p.yaw; a.crouch = p.sneak; }
    this.selfAv.update(dt, this.sky.daylight);
  }
  endEmoteView() {
    this.emoteView = null;
    document.body.classList.remove('emoting');
    if (!this.drive) this.selfAv.clear();
  }
  // ───── 시점: 1인칭 · 3인칭(뒤에서, 오른쪽 어깨 너머) · 2인칭(앞에서 나를 본다) ─────
  cycleView() {
    this.camMode = (this.camMode + 1) % 3;
    this.settings.view = this.camMode; this.applySettings();
    this.viewDist = 1;
    this.applyViewClass();
    if (!this.camMode && !this.drive && !this.emoteView) this.selfAv.clear();
    this.toast(`시점: ${VIEW_NAME[this.camMode]}${this.drive ? ' (내리면 바뀌어요)' : ''}`);
    this.sound('click');
  }
  applyViewClass() {
    document.body.classList.toggle('view3', this.camMode === 1);
    document.body.classList.toggle('view2', this.camMode === 2);
  }
  viewCam(dt, e) {
    const p = this.player, b = p.body, dir = p.lookDir(), front = this.camMode === 2;
    const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw); // 오른쪽
    const v = front ? [dir[0] * VIEW.FRONT, dir[1] * VIEW.FRONT + 0.2, dir[2] * VIEW.FRONT]
      : [-dir[0] * VIEW.BACK + rx * VIEW.SIDE, -dir[1] * VIEW.BACK + VIEW.UP, -dir[2] * VIEW.BACK + rz * VIEW.SIDE];
    const len = Math.hypot(v[0], v[1], v[2]), n = [v[0] / len, v[1] / len, v[2] / len];
    const room = this.camRoom(e, n, len);
    this.viewDist += (room - this.viewDist) * Math.min(1, dt * (room < this.viewDist ? 20 : 4));
    const d = Math.min(this.viewDist, room);
    this.camera.position.set(e[0] + n[0] * d, e[1] + n[1] * d, e[2] + n[2] * d);
    if (front) this.camera.lookAt(e[0], e[1] - 0.15, e[2]);
    else this.camera.rotation.set(p.pitch, p.yaw, 0);
    // 내 모습 (사진기가 너무 가까우면 감춘다)
    const a = this.selfAv.set('me', this.myName, this.me.color | 0, b.pos, p.yaw, p.pitch, p.sneak, 0, this.inv.held ? this.inv.held.id : '');
    a.pos = b.pos.slice(); a.yaw = p.yaw; a.tag.visible = false; a.live = Math.hypot(b.vel[0], b.vel[2]);
    a.root.visible = d > 1.1;
    this.selfAv.update(dt, this.sky.daylight);
  }
  // 조준하는 줄: 1인칭·2인칭은 눈에서, 3인칭은 화면 가운데(십자선)를 지나는 사진기의 시선 (몸 뒤쪽은 건너뛴다)
  aimRay() {
    const p = this.player, eye = p.eye(), dir = p.lookDir();
    if (this.camMode !== 1 || this.drive || this.emoteView) return [eye, dir];
    const c = this.camera.position;
    const t0 = Math.max(0, (eye[0] - c.x) * dir[0] + (eye[1] - c.y) * dir[1] + (eye[2] - c.z) * dir[2]);
    return [[c.x + dir[0] * t0, c.y + dir[1] * t0, c.z + dir[2] * t0], dir];
  }
  // 사진기를 tgt에서 dir 쪽으로 max까지 물릴 수 있는 거리 (블록에 막히면 당긴다)
  camRoom(tgt, dir, max) {
    for (let t = 0.5; t <= max; t += 0.25) {
      if (this.world.solidAt(Math.floor(tgt[0] + dir[0] * t), Math.floor(tgt[1] + dir[1] * t), Math.floor(tgt[2] + dir[2] * t))) return Math.max(0.9, t - 0.4);
    }
    return max;
  }
  stepRest(dt) {
    const p = this.player;
    this.fx.update(dt);
    this.aim(dt);
    this.fishUpdate(dt);
    this.holeTick();
    this.aucSignTick(dt);
    this.checkIsland();
    this.animalSounds(dt);
    this.updateTrack(dt);
    this.calTick(dt);
    this.watchTips();

    this.ui.hotbar();
    this.ui.clock(this.time);
    this.ui.coins(this.coins);
    this.ui.buffs(this.myBuffs());
    this.ui.compass(p.yaw);
  }

  // ───── 0.20: 달력·계절·행사 ─────
  date() { return dateOf(this.cal0, this.time); }
  morningText() { const d = this.date(); return `${dateText(d)} 아침${d.event ? ` · ${d.event.icon} ${d.event.n}` : ''}`; }
  season() { return this.date().season; }
  calTick(dt) {
    this.calT -= dt;
    if (this.calT > 0) return;
    this.calT = 1;
    const d = this.date();
    if (d.season !== this.curSeason) {
      const first = this.curSeason == null;
      this.curSeason = d.season;
      this.applySeason(d.season);
      const S = SEASONS[d.season];
      if (!first) { this.toast(`${S.icon} ${j(S.n, '이/가')} 왔어요! ${S.desc} 상점에 ${S.n} 작물 씨앗과 한정 물건이 나왔어요. 철 지난 작물은 지붕 아래(온실)에서만 자라요.`, 'gold', 7); this.sound('quest'); }
    }
    this.world.cropMul = SEASONS[d.season].crop;
    this.world.season = d.season;
    if (this.mode !== 'client') this.giveEventGifts(d);
  }
  applySeason(season) {
    paintSeason(season);
    // 0.22: 겨울에는 물이 언다 — 위를 걸을 수 있고, 낚싯대로 구멍을 뚫어 얼음낚시를 한다
    if (setIce(season === 'winter')) {
      this.world.markAllDirty();
      if (season === 'winter') this.liftOffIce();
      else this.clearHoles();
    }
    if (this.matWater) this.matWater.opacity = season === 'winter' ? 0.94 : 0.72;
    if (this.matSolid && this.matSolid.map) this.matSolid.map.needsUpdate = true;
    if (this.rain) this.rain.setSnow(season === 'winter');
    document.body.dataset.season = season;
  }
  // 행사 날: 접속한 모든 사람에게 선물 한 번 (해마다)
  giveEventGifts(d) {
    const e = d.event;
    if (!e) return;
    const key = `${e.id}-${d.y}`;
    const got = (this.stats.events = this.stats.events || {});
    const list = got[key] || (got[key] = []);
    const what = [e.gift.coins ? `${e.gift.coins.toLocaleString()}코인` : '', ...Object.entries(e.gift.items || {}).map(([id, n]) => `${ITEMS[id].name}${n > 1 ? ` ${n}개` : ''}`)].filter(Boolean).join(' · ');
    const targets = this.mode === 'single' ? [this.me] : [...this.players.values()].filter((P) => P.online && P.inv);
    let any = false;
    for (const P of targets) {
      const id = P.id || 'me';
      if (list.includes(id)) continue;
      list.push(id); any = true;
      if (this.mode === 'single') { this.coins += e.gift.coins || 0; for (const [k, n] of Object.entries(e.gift.items || {})) this.give(k, n); }
      else { P.coins += e.gift.coins || 0; for (const [k, n] of Object.entries(e.gift.items || {})) P.inv.add(k, n); }
      this.withActor(this.mode === 'single' ? null : P, () => { this.toast(`${e.icon} 오늘은 ${e.n}! 상점 주인 하나: "${e.text}" 선물: ${what}`, 'gold', 8); this.sound('quest'); });
    }
    if (any && this.ui.netRefresh) this.ui.netRefresh();
    return any;
  }

  // ───── 날씨 ─────
  updateWeather(dt) {
    const w = this.weather;
    w.t -= dt;
    if (w.t <= 0) {
      const span = (a) => a[0] + this.r() * (a[1] - a[0]);
      if (w.rain) { w.rain = false; w.t = span(WEATHER.CLEAR); }
      else if (this.r() < WEATHER.RAIN_CHANCE) { w.rain = true; w.t = span(WEATHER.RAIN); if (this.curSeason === 'winter') this.tip('snow', '눈이 와요', '눈이 오면 하늘이 뚫린 밭은 비 올 때처럼 <b>저절로 젖어요</b>. 겨울에는 지붕·온실 아래 밭이 더 빨리 자라요.'); else this.tip('rain', '비가 와요', '비가 오면 하늘이 뚫린 밭은 <b>저절로 젖어요</b>. 물뿌리개를 쉬게 해도 돼요.'); }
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
    const ae = activeEvent(this.cal0, this.time);
    return { tamed, adults, colors, best, dex: this.dex, season: this.season(), event: ae && ae.ev, eventKey: ae && ae.key, eventDay: ae ? this.boardDay() - ae.ago : null };
  }
  updateBoard() {
    const day = this.boardDay();
    const period = Math.floor(day / BOARD.CONTEST_DAYS);
    const ae = activeEvent(this.cal0, this.time);
    const evWait = ae && !this.board.evDone.includes(ae.key);
    if (!evWait && day === this.board.day && this.board.sky.length && this.board.contests.every((c) => c && c.period === period)) return;
    const hadOrders = this.board.day >= 0;
    if (this.board.update(day, this.boardInfo(), this.r) && hadOrders && this.tips.board) this.toast('게시판에 새 주문이 걸렸어요.', 'good');
    const back = this.ensureVillage();
    if (back.length) this.toast(`잃어버린 ${back.map((id) => ITEMS[id].name).join('·')}을(를) 마을 사람들이 상점 옆에 다시 놓아 줬어요.`, 'good', 5);
    if (this.board.evNew) {
      const e = this.board.evNew;
      this.board.evNew = null;
      this.toast(`${e.icon} ${e.n} 기념 주문과 대회가 게시판에 열렸어요! (사흘 동안)`, 'gold', 6);
      this.sound('quest');
    }
    if (this.board.fashionNew) {
      this.board.fashionNew = false;
      const T = FASHION_THEMES[this.board.fashion.theme];
      this.toast(`👗 꾸미기 대회가 열렸어요! 주제: 「${T.name}」 · 게시판 → 대회 (${FASHION.DAYS}일 동안)`, 'gold', 6);
      this.sound('quest');
    }
  }
  deliverItem(o) {
    if (o.done || o.type !== 'item' || !this.inv.remove(o.item, o.n)) return false;
    this.finishOrder(o);
    return true;
  }
  deliverAnimal(o, a) {
    if (o.done || !fits(o, a) || !this.animals.list.includes(a)) return false;
    if (this.track === a.id) this.track = null;
    this.stripWear(a);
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
  // 하늘 배달 (0.18): 고리 가까이에서 (방장은 늦게 온 자리도 조금 봐준다)
  deliverSky(o) {
    if (!o || o.done || !this.board.sky.includes(o)) return false;
    const p = this.actorBody().pos;
    if (Math.hypot(o.pos[0] - p[0], o.pos[1] - p[1], o.pos[2] - p[2]) > SKY.R + 4) return false;
    if (!this.inv.remove(o.item, o.n)) return false;
    o.done = true;
    this.board.skyDone = (this.board.skyDone | 0) + 1;
    this.coins += o.reward;
    for (const [k, n] of Object.entries(o.extra || {})) this.give(k, n);
    const extra = Object.entries(o.extra || {}).map(([k, n]) => ` + ${ITEMS[k].name} ${n}개`).join('');
    this.toast(`☁ ${o.who}: 하늘 배달 고마워요! (${skyText(o)}) 보상 ${o.reward.toLocaleString()}코인${extra}`, 'gold', 5);
    this.fx.sparkle(o.pos[0], o.pos[1], o.pos[2], 24);
    this.sound('quest');
    this.questEvent('order');
    this.ui.netRefresh();
    return true;
  }
  // 운전 중 (내 폰): 고리에 들어가면 건넨다
  async checkSky(pos) {
    if (!this.board || !this.board.sky) return;
    this.skyWait = Math.max(0, (this.skyWait || 0) - 1);
    for (const o of this.board.sky) {
      if (o.done || !nearSky(o, pos)) continue;
      if (this.skyBusy) return;
      if (this.inv.count(o.item) < o.n) {
        if (!this.skyWait) { this.skyWait = 180; this.toast(`☁ ${o.place}: ${ITEMS[o.item].name} ${o.n}개가 있어야 해요 (가진 것 ${this.inv.count(o.item)}개).`); }
        return;
      }
      this.skyBusy = true;
      try { await this.deliverSky(o); } finally { this.skyBusy = false; }
      return;
    }
  }
  // 기념일 대회 나가기 (0.21): 참가비 없음, 아무 종이나
  enterEvent(a) {
    if (!a || !this.animals.list.includes(a)) return null;
    const res = this.board.enterEvent(a);
    if (!res) return null;
    this.coins += res.reward.coins;
    for (const [k, n] of Object.entries(res.reward.items)) this.give(k, n);
    if (res.place <= 3) this.fx.sparkle(a.pos[0], a.pos[1] + a.body.h, a.pos[2], 14);
    this.sound(res.place === 1 ? 'birth' : 'quest');
    this.questEvent('contest');
    if (res.place === 1) this.tip('evtrophy', '기념 트로피', '기념일 대회에서 1등을 하면 <b>🏆 기념 트로피</b> 장식을 받아요. 가방에서 꺼내 목장에 놓아 자랑해요. 지난 기록은 <b>게시판 → 대회</b> 맨 아래 <b>기념 대회 기록</b>에서 볼 수 있어요.');
    return res;
  }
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

  // ───── 차츰 열리는 것 (0.16) ─────
  // 처음부터 다 보이면 복잡하니, 때가 되면 상점 → 사기의 갈래와 게시판 → 대회의 꾸미기 대회가 나타난다.
  // 한 번 열리면 닫히지 않는다 (혼자·방장: 저장 파일, 참가자: 이 폰에 따로)
  unlockStore() {
    if (this.mode === 'client') { if (!this.unlockC) { try { this.unlockC = JSON.parse(localStorage.getItem('cloud-isle-unlock-c') || '{}'); } catch { this.unlockC = {}; } } return this.unlockC; }
    return this.stats.unlock || (this.stats.unlock = {});
  }
  unlocked(k) { return !!this.dev || !!this.unlockStore()[k]; }
  checkUnlocks() {
    if (!this.playing || !this.inv) return;
    const u = this.unlockStore();
    if (!this.unlockNew) this.unlockNew = {};
    const tamed = this.animals.list.filter((a) => a.tamed);
    const has = (ids) => ids.some((id) => this.inv.count(id) > 0);
    const cond = {
      wear: tamed.length >= 3 || tamed.some((a) => a.wear) || has(Object.keys(WEAR)),
      pet: tamed.length >= 5 || this.dogs.list.length > 0,
      machine: this.coins >= UNLOCK_MACHINE_COINS || has(VEHICLES),
      fashion: !!this.board.fashion || this.board.fashionLevel > 0,
    };
    let changed = false;
    for (const [k, ok] of Object.entries(cond)) {
      if (u[k] || !ok) continue;
      u[k] = 1; changed = true;
      // 불러올 때 이미 조건이 되는 것은 조용히 연다
      if (this.unlockReady && UNLOCK_MSG[k]) { this.unlockNew[k] = 1; this.toast(UNLOCK_MSG[k], 'gold', 5); this.sound('quest'); }
    }
    if (changed && this.mode === 'client') localStorage.setItem('cloud-isle-unlock-c', JSON.stringify(u));
    this.unlockReady = true;
  }

  // ───── 도감·대회 보상 (0.18) ─────
  // 다 모으면 한 번만: 코인·네잎클로버·특별 장식. 같이하기에서는 들어와 있는 모두가 받는다 (목표 보상처럼)
  awardState() { return { dex: this.dex, fishLog: this.stats.fishLog, fashionWins: this.board.fashionWins }; }
  checkAwards() {
    if (!this.playing || !this.inv || this.mode === 'client') return [];
    const got = this.stats.awards || (this.stats.awards = {});
    const list = newAwards(this.awardState(), got);
    for (const aw of list) {
      got[aw.key] = 1;
      const rw = aw.reward;
      const targets = this.mode === 'single' ? [null] : [...this.players.values()].filter((P) => P.online && P.inv);
      for (const P of targets) {
        if (!P) { this.coins += rw.coins || 0; for (const [k, n] of Object.entries(rw.items || {})) this.give(k, n); }
        else { P.coins += rw.coins || 0; for (const [k, n] of Object.entries(rw.items || {})) P.inv.add(k, n); }
      }
      const items = Object.entries(rw.items || {}).map(([k, n]) => `${ITEMS[k].name}${n > 1 ? ' ' + n : ''}`).join(', ');
      this.withActor(null, () => {
        this.toast(`🏆 ${aw.name}! 보상: ${rw.coins ? rw.coins.toLocaleString() + '코인' : ''}${items ? ' · ' + items : ''}`, 'gold', 6);
        this.sound('quest');
      });
    }
    if (list.length) this.ui.netRefresh();
    return list;
  }

  // 꾸미기 대회 나가기 (참가비 없음, 한 번만)
  enterFashion(a) {
    if (!a || !this.animals.list.includes(a)) return null;
    const res = this.board.enterFashion(a, this.boardDay());
    if (!res) return null;
    this.coins += res.reward.coins;
    for (const [k, n] of Object.entries(res.reward.items)) this.give(k, n);
    if (res.place <= 3) this.fx.sparkle(a.pos[0], a.pos[1] + a.body.h, a.pos[2], 14);
    this.sound(res.place === 1 ? 'birth' : 'quest');
    this.questEvent('contest');
    return res;
  }

  // 마을 건물을 잃어버리지 않게: 세계·가방·상자·떨어진 물건 어디에도 없으면 상점 옆(없으면 처음 자리)에 다시 놓는다
  ensureVillage() {
    if (this.mode === 'client') return [];
    const w = this.world, have = new Set();
    const want = new Set(VILLAGE_ITEMS.map((v) => v.b));
    for (let i = 0; i < w.blocks.length; i++) { const b = w.blocks[i]; if (want.has(b)) have.add(b); }
    const invs = [this.inv, ...[...this.players.values()].map((P) => P.inv), ...w.chests.values()].filter(Boolean);
    const held = (item) => invs.some((inv) => inv.count(item) > 0) || this.drops.some((d) => d.id === item);
    const back = [];
    for (const v of VILLAGE_ITEMS) {
      if (v.need && !this.village.built[v.need]) continue;
      if (have.has(v.b) || held(v.item)) continue;
      let pos = null;
      if (v.b === B.SHIPBOX) {
        const s = this.spawn.map(Math.floor);
        for (let d = 2; d < 8 && !pos; d++) for (const [dx, dz] of [[d, 0], [0, -d], [-d, 0], [0, d]]) {
          const x = s[0] + dx, z = s[2] + dz, y = w.topY(x, z) + 1;
          if (y > 1 && w.inside(x, y, z) && w.get(x, y, z) === B.AIR) { w.set(x, y, z, B.SHIPBOX); pos = [x, y, z]; break; }
        }
      } else pos = placeNear(w, v.b, [this.spawn]);
      if (pos) { back.push(v.item); if (v.need) this.village.pos[v.need] = pos; }
    }
    return back;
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
    const block = VILLAGE_BLOCK[id];
    const pb = this.actorBody().pos;
    const pos = placeNear(this.world, block, [pb, this.spawn]);
    if (pos) { this.village.pos[id] = pos; this.fx.sparkle(pos[0] + 0.5, pos[1] + 1, pos[2] + 0.5, 20); }
    if (id === 'auction') this.ensureIsle();
    if (id === 'expo') this.ensureExpo();
    if (!pos) this.give(VILLAGE_ITEMS.find((x) => x.b === block).item, 1); // 놓을 자리가 없으면 가방으로
    this.toast(`${j(v.name, '이/가')} 다 지어졌어요! ${pos ? '상점 옆에 생겼어요. 캐서 옮길 수도 있어요.' : '가방에 넣어 드렸어요. 원하는 곳에 놓으세요.'}`, 'gold', 5);
    this.sound('quest');
    this.questEvent('build', id);
    const tips = {
      auction: ['경매장', '매일 아침 6시에 동물이 올라오고, 정해진 시각에 마감해요. 마감 때 가장 높은 값을 부른 사람이 가져가요. 다른 사람이 더 부르면 맡긴 돈은 돌려받아요. <b>의뢰</b>를 맡기면 원하는 동물을 구해 오고, <b>출품</b>으로 내 동물을 팔 수도 있어요.'],
      florist: ['💐 꽃집', '꽃집을 탭하면 <b>튤립 화단 · 해바라기 · 꽃수레</b>를 살 수 있어요. 목장을 꽃으로 꾸며 보세요.'],
      cafe: ['☕ 카페', '카페를 탭하면 마을 사람들이 <b>귀한 동물 소문</b>을 들려줘요. 숨은 유전자를 가진 야생 동물이나 경매 동물 이야기도 있어요. 소문은 매일 아침 바뀌어요.'],
      tailor: ['🧵 옷 가게', '옷 가게를 탭하면 <b>새 동물 옷</b>을 살 수 있어요. 계절마다 <b>신상</b>이 하나씩 들어와요.'],
      expo: ['🏛 동물 전시장', '전시장 문을 걸어서 지나가면 <b>전시장 섬</b>으로 가요. 안내대(큐레이터 소라)에서 내 동물을 울타리에 전시하고, 울타리를 꾸며요. 구경 온 마을 사람들이 감탄하고, <b>전시 점수</b>가 오르면 칭호와 장식을 받아요.'],
      lighthouse: ['🗼 등대', '밤이면 등대 불빛이 바다를 비춰요. 이제 <b>해외 무역상</b>이 올 때 <b>귀한 색 동물</b>을 한 마리 더 데려와요.'],
      plaza: ['🎪 축제 광장', '마을 사람들이 모이는 광장이 생겼어요. <b>기념일과 주말 밤</b>에는 광장 위로 <b>불꽃놀이</b>가 열려요.'],
    }[id];
    if (tips) this.tip('built_' + id, tips[0], tips[1]);
  }
  // 마을 건물 창 열기 (건물을 탭하거나 마을 탭에서)
  openBuilding(id, data) {
    if (!this.village.built[id]) return;
    if (id === 'expo') { this.goExpo(); return; }
    if (this.mode === 'client') { this.ui.open(id, null, data); return; } // 경매는 방장 폰이 흘린다
    if (id === 'auction') { this.updateAuction(0, true); this.withActor(this.me, () => this.openFor('auction', null, data)); }
    else this.ui.open(id, null, data);
  }
  // 0.20: 경매장 섬 만들기 (방장·혼자 하기). 경매장을 지었으면 한 번
  ensureIsle() {
    if (this.mode === 'client' || !this.village.built.auction) return null;
    const had = this.village.pos.isle;
    this.village.pos.isle = buildIsle(this.world, had);
    return this.village.pos.isle;
  }
  // 경매장 섬으로 순간이동 / 집(경매장 앞)으로
  teleport(pos, yaw, text) {
    if (this.drive) this.dismount();
    const b = this.player.body;
    this.fx.sparkle(b.pos[0], b.pos[1] + 1, b.pos[2], 14);
    b.pos = pos.slice(); b.vel = [0, 0, 0];
    this.player.yaw = yaw; this.player.pitch = -0.15;
    escape(b, this.world);
    this.fx.sparkle(pos[0], pos[1] + 1, pos[2], 20);
    this.sound('quest');
    const fl = document.getElementById('flash');
    if (fl) { fl.classList.remove('on'); void fl.offsetWidth; fl.classList.add('on'); }
    if (text) this.toast(text, 'good', 4);
  }
  // 0.22: 문은 걸어서 지나가야 한다. 몸이 닿은 칸에 경매장 문·구름 문이 있으면 넘어가고,
  // 그 문 칸을 벗어날 때까지는 다시 넘어가지 않는다 (같이하기 손님도 자기 폰에서)
  gateCheck(b) {
    if (this.drive || this.sleeping) return;
    const w = this.world, y0 = Math.floor(b.pos[1] + 0.05), y1 = Math.floor(b.pos[1] + Math.min(1.2, b.h * 0.7));
    let hit = null;
    for (let x = Math.floor(b.pos[0] - b.hw * 0.6); x <= Math.floor(b.pos[0] + b.hw * 0.6) && !hit; x++)
      for (let z = Math.floor(b.pos[2] - b.hw * 0.6); z <= Math.floor(b.pos[2] + b.hw * 0.6) && !hit; z++)
        for (let y = y0; y <= y1; y++) { const id = w.get(x, y, z); if (id === B.AUCTION || id === B.CLOUD_GATE || id === B.EXPO) { hit = { id, x, y, z }; break; } }
    if (!hit) { this.gateLock = false; return; }
    if (this.gateLock) return;
    this.gateLock = true;
    if (hit.id === B.AUCTION) this.goIsle(); else if (hit.id === B.EXPO) this.goExpo(); else this.goHome();
  }
  // 전시: 내 동물을 울타리로 (목장을 떠나 전시장에서 지낸다. 옷은 입은 채로)
  expoPut(i, a) {
    const ex = this.village.expo;
    if (!this.village.built.expo || !ex || !ex.pens[i]) return { ok: false, msg: '그 울타리는 아직 없어요.' };
    if (ex.pens[i].a) return { ok: false, msg: '이미 다른 동물이 있는 울타리예요.' };
    if (!a || !a.tamed || a.age < 1 || !this.animals.list.includes(a)) return { ok: false, msg: '다 자란 내 동물만 전시할 수 있어요.' };
    if (a.riding || a.follow) a.follow = false;
    ex.pens[i].a = this.animals.one(a);
    if (this.track === a.id) this.track = null;
    this.animals.remove(a);
    this.sound('coin');
    this.expoCheck();
    return { ok: true };
  }
  // 전시한 동물을 목장으로 데려오기
  expoTake(i) {
    const ex = this.village.expo, p = ex && ex.pens[i];
    if (!p || !p.a) return { ok: false, msg: '빈 울타리예요.' };
    if (this.animals.tamedCount() >= this.ranchMax()) return { ok: false, msg: `목장이 가득 찼어요 (최대 ${this.ranchMax()}마리).` };
    const o = p.a;
    p.a = null;
    const { pos, ...rest } = o;
    if (this.animals.list.some((x) => x.id === rest.id)) delete rest.id; // 가계도가 같은 동물로 알아보게
    const a = this.receiveAnimal({ ...rest, follow: false });
    this.toast(`${j(a.name, '이/가')} 목장으로 돌아왔어요. 경매장(상점) 앞에 있어요.`, 'good');
    return { ok: true };
  }
  expoBuyPen() {
    const ex = this.village.expo;
    if (!this.village.built.expo || !ex) return { ok: false, msg: '전시장이 없어요.' };
    if (ex.pens.length >= EXPO.MAX) return { ok: false, msg: '울타리를 더 늘릴 수 없어요.' };
    const price = penPrice(ex.pens.length);
    if (this.coins < price) return { ok: false, msg: `${price.toLocaleString()}코인이 모자라요.` };
    this.coins -= price;
    ex.pens.push({ a: null, deco: {} });
    this.ensureExpo();
    this.sound('coin');
    return { ok: true };
  }
  expoBuyDeco(i, k) {
    const ex = this.village.expo, p = ex && ex.pens[i], d = EXPO.DECO[k];
    if (!p || !d) return { ok: false, msg: '살 수 없어요.' };
    if (p.deco[k]) return { ok: false, msg: '이미 있어요.' };
    if (this.coins < d.price) return { ok: false, msg: `${d.price.toLocaleString()}코인이 모자라요.` };
    this.coins -= d.price;
    p.deco[k] = 1;
    this.sound('coin');
    this.expoCheck();
    return { ok: true };
  }
  // 전시 점수가 새 등급에 오르면 칭호와 보상 (등급마다 한 번)
  expoCheck() {
    const ex = this.village.expo;
    const sc = expoScore(ex), rk = expoRank(sc.total);
    while ((ex.best | 0) < rk) {
      ex.best = (ex.best | 0) + 1;
      const R = EXPO.RANKS[ex.best];
      const got = Object.entries(R.reward || {}).map(([id, n]) => { this.give(id, n); return `${ITEMS[id].name}${n > 1 ? ` ${n}개` : ''}`; });
      this.toast(`🏛 전시장이 '${R.title}'이(가) 되었어요!${got.length ? ` 선물: ${got.join(', ')}` : ''}`, 'gold', 6);
      this.sound('quest');
    }
  }
  // 0.26 해외 무역상
  updateTrader() {
    const day = this.boardDay();
    if (this.traderDay === day) return;
    this.traderDay = day;
    if (this.trader.update(day, this.r, !!this.village.built.lighthouse)) {
      this.toast(`🚢 ${TRADER.NAME}의 배가 고향섬 옆에 왔어요! 배를 탭하거나 상점 → 무역상에서 바다 건너 동물을 볼 수 있어요. (이틀 머물러요)`, 'gold', 6);
      this.tip('trader', '해외 무역상', '이레마다 이틀, 바다 건너에서 <b>알파카·염소·거위·공작</b>을 데려와요. 이 섬에는 없는 동물이라 아주 비싸지만, 새 품종 도감·새 색·새 생산물이 생겨요. 종마다 <b>한 쌍</b>씩 오니 짝지어 새끼를 볼 수 있어요.');
      this.ui.netRefresh();
    }
  }
  buyExotic(id) {
    if (!this.trader.here(this.boardDay())) return { ok: false, msg: '무역상이 떠났어요.' };
    const s = this.trader.stock.find((x) => x.id === id);
    if (!s || s.sold) return { ok: false, msg: '이미 팔린 동물이에요.' };
    if (this.coins < s.price) return { ok: false, msg: `${s.price.toLocaleString()}코인이 모자라요.` };
    if (this.ranchFull()) return { ok: false, msg: `목장이 가득 찼어요 (최대 ${this.ranchMax()}마리).` };
    this.trader.take(id);
    this.coins -= s.price;
    const a = this.receiveAnimal({ species: s.species, genes: s.genes, name: s.name });
    this.sound('birth');
    this.toast(`🚢 ${j(a.name, '이/가')} 바다를 건너 우리 목장에 왔어요! 경매장(상점) 앞에 있어요.`, 'gold', 5);
    this.ui.netRefresh();
    return { ok: true };
  }
  // 0.26 특수 효과 (한 마리에 하나. 바꾸면 새로 산다)
  setAnimalFx(a, fx) {
    if (!a || !a.tamed || !this.animals.list.includes(a)) return { ok: false, msg: '내 동물에게만 쓸 수 있어요.' };
    if (!fx) { a.fx = undefined; this.animals.rebuild(a); return { ok: true }; }
    const f = ANIMAL_FX[fx];
    if (!f) return { ok: false, msg: '없는 효과예요.' };
    if (a.fx === fx) return { ok: false, msg: '이미 그 효과가 있어요.' };
    if (this.coins < f.price) return { ok: false, msg: `${f.price.toLocaleString()}코인이 모자라요.` };
    this.coins -= f.price;
    a.fx = fx;
    this.animals.rebuild(a);
    this.fx.sparkle(a.body.pos[0], a.body.pos[1] + 1, a.body.pos[2], 16);
    this.sound('quest');
    return { ok: true };
  }
  // 0.26 명가 혈통 등록: 이름은 세계에 하나. 새끼에게 이어진다
  registerLine(a, name) {
    name = cleanChat(name).replace(/\s+/g, ' ');
    const n = Array.from(name).length;
    if (!a || !a.tamed || a.age < 1 || !this.animals.list.includes(a)) return { ok: false, msg: '다 자란 내 동물만 등록할 수 있어요.' };
    if (a.line) return { ok: false, msg: `이미 ${a.line} 혈통이에요.` };
    if (n < BLOODLINE.MIN || n > BLOODLINE.MAX) return { ok: false, msg: `혈통 이름은 ${BLOODLINE.MIN}~${BLOODLINE.MAX}글자로 지어 주세요.` };
    const lines = this.village.lines || (this.village.lines = {});
    if (lines[name]) return { ok: false, msg: '이미 있는 혈통 이름이에요.' };
    if (this.coins < BLOODLINE.PRICE) return { ok: false, msg: `${BLOODLINE.PRICE.toLocaleString()}코인이 모자라요.` };
    this.coins -= BLOODLINE.PRICE;
    lines[name] = { species: a.species, founder: a.name, day: this.boardDay(), tree: [] };
    a.line = name;
    a.gen = 1;
    addToLine(lines, a, this.boardDay());
    this.fx.hearts(a, 8);
    this.sound('quest');
    this.toast(`📜 ${a.name}의 혈통이 '${name}' 가문으로 등록되었어요! 새끼와 손주에게 이어져요.`, 'gold', 6);
    return { ok: true };
  }
  // 축제 광장 불꽃놀이: 기념일이나 주말 (광장이 있을 때)
  festive() {
    if (!this.village || !this.village.built || !this.village.built.plaza) return false;
    const w = this.date().w;
    return !!activeEvent(this.cal0, this.time) || w === 0 || w === 6;
  }
  // 0.26 동물 전시장 섬 (방장·혼자 하기). 전시장을 지었으면 한 번, 울타리가 늘면 더 세운다
  ensureExpo() {
    if (this.mode === 'client' || !this.village.built.expo) return null;
    if (!this.village.expo) this.village.expo = newExpo();
    this.village.pos.expoIsle = buildExpoIsle(this.world, this.village.pos.expoIsle, this.village.expo.pens.length);
    return this.village.pos.expoIsle;
  }
  goExpo() {
    if (!this.village.built.expo) { this.toast('동물 전시장은 아직 없어요. 게시판 → 마을에서 지어요.'); return; }
    const isle = this.village.pos.expoIsle || this.ensureExpo();
    if (!isle) { this.toast('전시장 섬을 준비하는 중이에요. 잠시 뒤에 다시 지나가 주세요.'); return; }
    this.gateLock = true;
    this.lastGate = 'expo';
    this.teleport(isle.arrive, 0, '🏛 동물 전시장에 왔어요! 안내대(큐레이터 소라)를 탭해 동물을 전시해요. 집으로는 뒤의 구름 문을 걸어서 지나가요.');
    this.tip('expo', '동물 전시장', '가운데 <b>안내대</b>를 탭하면 내 동물을 울타리에 <b>전시</b>하고, 울타리를 <b>꾸밀</b> 수 있어요. 전시한 동물은 목장을 떠나 이곳에서 지내요(언제든 데려올 수 있어요). 귀한 동물·여러 종류·예쁜 꾸밈일수록 <b>전시 점수</b>가 오르고, 구경 온 마을 사람이 늘어요.');
  }
  goIsle() {
    if (!this.village.built.auction) { this.toast('경매장은 아직 문을 열지 않았어요. 게시판 → 마을에서 지어요.'); return; }
    const isle = this.village.pos.isle || this.ensureIsle();
    if (!isle) { this.toast('경매장 섬을 준비하는 중이에요. 잠시 뒤에 다시 지나가 주세요.'); return; }
    this.gateLock = true;
    this.lastGate = 'auction';
    this.teleport(isle.arrive, 0, '🎩 경매장 섬에 왔어요! 울타리 안 동물을 탭하면 값을 부를 수 있어요. 집으로는 뒤의 구름 문을 걸어서 지나가요.');
    this.tip('isle', '경매장 섬', '오늘 경매에 나온 동물이 <b>울타리</b> 안에 있어요. 머리 위에 이름과 <b>지금 값</b>이 떠 있고, 동물을 탭하면 그 동물의 경매가 열려요. 가운데 <b>경매대</b>(경매사 두리)를 탭하면 의뢰·출품도 할 수 있어요. 뒤쪽 <b>구름 문</b>을 걸어서 지나가면 집으로 돌아가요.');
  }
  // 집의 경매장 문 앞 (문이 바라보는 쪽, 막혀 있으면 뒤쪽). 문이 없으면 처음 자리
  homeArrive() {
    // 0.26: 전시장에서 돌아오면 전시장 문 앞으로
    const ex = this.lastGate === 'expo' && this.village.pos.expo && this.world.get(...this.village.pos.expo) === B.EXPO;
    const a = ex ? this.village.pos.expo : this.village.pos.auction, w = this.world;
    if (!(a && w.get(...a) === (ex ? B.EXPO : B.AUCTION))) return { pos: this.spawn.slice(), yaw: Math.PI };
    const r = decorFacing(w, a[0], a[1], a[2], ex ? 'expogate' : 'aucgate'), th = (r * Math.PI) / 2;
    const fx = -Math.sin(th), fz = -Math.cos(th);
    for (const s of [1, -1]) {
      const pos = [a[0] + 0.5 + fx * 1.8 * s, a[1], a[2] + 0.5 + fz * 1.8 * s];
      const cx = Math.floor(pos[0]), cz = Math.floor(pos[2]);
      if (!BLOCKS[w.get(cx, a[1], cz)].solid && !BLOCKS[w.get(cx, a[1] + 1, cz)].solid) return { pos, yaw: s > 0 ? th : th + Math.PI };
    }
    return { pos: [a[0] + 0.5, a[1] + 1, a[2] + 0.5], yaw: th };
  }
  goHome() {
    const { pos, yaw } = this.homeArrive();
    this.gateLock = true;
    this.teleport(pos, yaw, '구름 문을 지나 집으로 돌아왔어요.');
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
  // 경매장(없으면 상점) 앞에 동물을 데려다 놓는다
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
  // 목장 최대 동물 수 (0.17): 세계마다 저장 (stats.ranchMax). 같이하기에서는 방장 세계의 값을 따른다
  ranchMax() { const v = this.stats && this.stats.ranchMax; return RANCH_MAX_OPTS.includes(v) ? (v || Infinity) : ANIMAL.MAX; }
  setRanchMax(v) {
    if (this.mode === 'client' || !RANCH_MAX_OPTS.includes(v)) return false;
    if (v === ANIMAL.MAX) delete this.stats.ranchMax; else this.stats.ranchMax = v;
    return true;
  }
  // 목장 자리: 길들인 동물 + 낙찰받을 동물
  ranchFull() {
    const pending = this.auction.open().filter((l) => l.leader === 'me').length; // 우리 목장 누구든
    return this.animals.tamedCount() + pending >= this.ranchMax();
  }
  bidLot(lot, amount) {
    if (!lot) return { ok: false, msg: '이미 끝난 경매예요.' };
    const me = this.actor || this.me;
    if (!(lot.leader === 'me' && lot.pid !== me.id) && this.ranchFull()) return { ok: false, msg: `목장이 가득 찼어요 (최대 ${this.ranchMax()}마리). 동물을 팔아 자리를 만들어 주세요.` };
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
    this.stripWear(a);
    const res = this.auction.list(this.animals.one(a), min, this.time, this.r, (this.actor || this.me).id);
    if (!res.ok) return res;
    if (this.track === a.id) this.track = null;
    this.animals.remove(a);
    this.sound('coin');
    return res;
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
    if (!this.track) {
      // 구름 농사선을 탔으면 가장 가까운 하늘 배달 고리를 가리킨다
      const p = this.player.body.pos;
      const sky = this.drive && VEHICLE[this.drive.id].fly && this.board && (this.board.sky || []).filter((o) => !o.done);
      if (sky && sky.length) {
        const o = sky.reduce((a, b) => (Math.hypot(a.pos[0] - p[0], a.pos[2] - p[2]) <= Math.hypot(b.pos[0] - p[0], b.pos[2] - p[2]) ? a : b));
        const dx = o.pos[0] - p[0], dz = o.pos[2] - p[2], dy = Math.round(o.pos[1] - p[1]);
        this.ui.trackMark({ ang: ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360, dist: Math.round(Math.hypot(dx, dz)), name: `${o.place}${Math.abs(dy) > 3 ? (dy > 0 ? ` ↑${dy}` : ` ↓${-dy}`) : ''}`, icon: '☁' });
      } else this.ui.trackMark(null);
      return;
    }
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
    if (!near.length) return;
    const a = near[(Math.random() * near.length) | 0];
    this.audio.play(a.species, 1 - 0.7 * Math.hypot(a.pos[0] - p[0], a.pos[2] - p[2]) / 14);
  }

  // ───── 조준과 행동 ─────
  aim(dt) {
    if (this.drive) { this.driveAim(dt); return; }
    const p = this.player, input = this.input;
    const [eye, dir] = this.aimRay();
    // 3인칭은 십자선 줄이 눈보다 조금 위·옆을 지나서 땅에 조금 멀리 닿는다: 그만큼 더 닿게
    const reach = PLAYER.REACH + (this.camMode === 1 && !this.emoteView ? 1 : 0);
    const hit = raycast(this.world, eye, dir, reach);
    // 풀·꽃 너머의 동물도 고를 수 있게 (풀은 동물을 가리지 않는다)
    let ani = null, ad = hit && BLOCKS[hit.id].shape !== 'cross' ? hit.t : reach;
    for (const a of this.animals.list) {
      const t = rayBox(eye, dir, a.pos[0] - a.body.hw, a.pos[1], a.pos[2] - a.body.hw, a.pos[0] + a.body.hw, a.pos[1] + a.body.h, a.pos[2] + a.body.hw);
      if (t !== null && t < ad) { ad = t; ani = a; }
    }
    let dog = null;
    for (const d of this.dogs.list) {
      const t = rayBox(eye, dir, d.pos[0] - 0.32, d.pos[1], d.pos[2] - 0.32, d.pos[0] + 0.32, d.pos[1] + 0.8, d.pos[2] + 0.32);
      if (t !== null && t < ad) { ad = t; dog = d; ani = null; }
    }
    // 0.20: 경매장 섬 울타리 안 동물 (보여 주기용 모형)
    const lh = !ani && !dog && this.isleView.items.size ? this.isleView.hit(eye, dir, rayBox, hit ? hit.t : reach) : null;
    this.targetLot = lh ? lh.id : null;
    const sh = !ani && !dog && !lh ? this.shipView.hit(eye, dir, rayBox, hit ? hit.t : reach) : null;
    this.targetShip = !!sh;
    this.targetDog = dog;
    this.targetAnimal = ani;
    this.targetBlock = ani || dog || lh || sh ? null : hit;

    if (this.targetBlock) {
      const h = this.targetBlock;
      this.selBox.visible = true;
      const k = BLOCKS[h.id].decor; // 0.23: 모양 블록은 보이는 모습 전체를 둘러 그린다
      const bb = k ? decorBox(k, decorFacing(this.world, h.x, h.y, h.z, k)) : [-0.5, 0, -0.5, 0.5, 1, 0.5];
      this.selBox.position.set(h.x + 0.5 + (bb[0] + bb[3]) / 2, h.y + (bb[1] + bb[4]) / 2, h.z + 0.5 + (bb[2] + bb[5]) / 2);
      this.selBox.scale.set(bb[3] - bb[0], bb[4] - bb[1], bb[5] - bb[2]);
    } else this.selBox.visible = false;

    this.updateRange();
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
    const f = this.fishing;
    if (f) return f.state === 'bite' ? '<div class="tn bite">지금 탭!</div><div class="dim">찌가 잠겼어요</div>' : `<div class="tn">낚시 중</div><div class="dim">${f.state === 'reel' ? '끌어올리는 중…' : '찌가 잠기면 탭 · 그냥 탭하면 줄 거두기'}</div>`;
    const held = this.inv.held;
    if (held && held.id === 'fishing_rod' && !this.targetDog && !(this.targetBlock && this.opensOnTap(this.targetBlock)) && this.waterAhead()) {
      if (!BLOCKS[B.WATER].solid) return '<div class="tn">물</div><div class="act">탭: 찌 던지기</div>';
      const w = this.waterAhead(), top = this.iceTop([w.x, w.y, w.z]);
      return `<div class="tn">얼음 🧊</div><div class="act">${this.hasHole(top) ? '탭: 구멍으로 찌 내리기' : '탭: 얼음 구멍 뚫기'}</div>`;
    }
    if (held && ITEMS[held.id].kind === 'dish' && !this.targetAnimal && !this.targetDog && !(this.targetBlock && this.opensOnTap(this.targetBlock))) {
      const it = ITEMS[held.id];
      return `<div class="tn">${it.name}</div><div class="${it.buff ? 'act' : 'dim'}">${it.buff ? '탭: 먹기 · ' + Object.keys(it.buff).map((k) => BUFFS[k].name).join(' · ') : '상점에서 팔면 비싸게 팔려요'}</div>`;
    }
    if (this.targetShip) {
      const left = this.trader.stock.filter((x) => !x.sold).length;
      return `<div class="tn">🚢 ${TRADER.NAME}의 배</div><div class="dim">바다 건너 온 동물 ${left}마리 · ${traderLeft(this.boardDay()) > 1 ? '내일까지' : '오늘까지'} 머물러요</div><div class="act">탭: 동물 보기</div>`;
    }
    if (this.targetLot != null) {
      const l = this.auction.lots.find((x) => x.id === this.targetLot);
      if (l) {
        const ph = phenotype(l.species, l.genes);
        const rare = ph.rare ? ` <span class="rare r${ph.rare}">${RARE_NAME[ph.rare]}</span>` : '';
        const who = l.leader === 'me' ? (l.pid === this.me.id || !l.pid ? '<b style="color:#8fe07a">내가 1등</b>' : '우리 목장 1등') : l.leader ? esc(l.leader) + ' 1등' : '아직 아무도 안 불렀어요';
        return `<div class="tn">${esc(l.name)} <span class="wild">· ${lookHTML({ species: l.species, ph, genes: l.genes })}</span>${rare}${l.special ? ' <span class="rare r3">특별</span>' : ''}</div><div class="dim">지금 ${l.price.toLocaleString()}코인 · ${who}</div><div class="act">탭: 값 부르기</div>`;
      }
    }
    const dg = this.targetDog;
    if (dg) {
      const P = this.players.get(dg.owner), mine = dg.owner === this.me.id;
      return `<div class="tn">${esc(dg.name)}</div><div class="dim">${BREEDS[dg.breed].n} · ${mine ? '내 개' : `${esc(P ? P.name : '누군가')}의 개`} · ${MODE_NAME[dg.mode]}</div><div class="act">탭: ${mine ? '쓰다듬기 · 시키기' : '쓰다듬기'}</div>`;
    }
    const a = this.targetAnimal;
    if (a) {
      const sp = SPECIES[a.species];
      const ph = a.ph;
      const rare = ph.rare ? ` <span class="rare r${ph.rare}">${RARE_NAME[ph.rare]}</span>` : '';
      const name = (a.tamed ? `${esc(a.name)} <span class="wild">· ${lookHTML(a)}${a.age < 1 ? ' (새끼)' : ''}</span>` : `<span class="wild">야생</span> ${lookHTML(a)}`) + rare;
      const traits = Object.keys(TRAITS).map((k) => `${TRAITS[k]}${starHTML(a.genes[k])}`).join(' ');
      const hid = hiddenHTML(a);
      let bars = '';
      if (a.tamed) bars = `<div class="bars"><span>배 <span class="bar"><i style="width:${a.hunger}%;background:#e8a23c"></i></span></span>${a.age < 1 ? `<span>성장 <span class="bar"><i style="width:${a.age * 100}%;background:#7cc95a"></i></span></span>` : prodBar(this.animals, a)}</div>`;
      else bars = `<div class="bars"><span>마음 <span class="bar"><i style="width:${Math.min(100, a.affection)}%;background:#ff8fb3"></i></span></span></div>`;
      let status = '';
      if (a.love > 0) status = '♥ 짝을 찾는 중';
      else if (a.tamed && a.age >= 1 && a.cooldown > 0) status = `다시 번식까지 ${gameDur(a.cooldown)}`;
      else if (a.tamed && a.age < 1) status = `<span style="color:#8fe07a">다 자라기까지 ${gameDur(((1 - a.age) * ANIMAL.GROW_TIME) / Math.max(1, a.nurMul || 1))}</span>`;
      const act = this.actionHint(a);
      const luck = a.lucky ? `<div style="color:#ffe066">✨ ${a.lucky > 1 ? '은하수 별가루: 다음 새끼는 반드시 돌연변이' : '행운의 별가루: 다음 새끼에게 돌연변이가 잘'}</div>` : '';
      return `<div class="tn">${name}</div><div>${traits}</div><div class="dim">${geneHTML(a)}</div>${hid ? `<div>${hid}</div>` : ''}${bars}${luck}${status ? `<div style="color:#ff8fb3">${status}</div>` : ''}${act ? `<div class="act">${act}</div>` : ''}`;
    }
    const h = this.targetBlock;
    const mh = this.inv.held && ITEMS[this.inv.held.id];
    if (mh && VEHICLE[this.inv.held.id] && !(h && this.opensOnTap(h))) {
      const n = mh.area * 2 + 1, pick = cleanSeed(this.settings.mSeed), seed = machineSeed(this.inv, null, pick);
      const what = seed ? `${ITEMS[seed].name} ×${this.inv.count(seed)}` : pick ? `${ITEMS[pick].name} 없음` : '없음 (가방에 씨앗을 넣어 두세요)';
      return `<div class="tn">${mh.name} ${n}×${n}</div><div class="dim">심을 씨앗: ${pick ? '' : '자동 · '}${what}</div><div class="act">탭: 타고 운전하기</div>`;
    }
    if (h) {
      if (BLOCKS[h.id].decor && !this.opensOnTap(h)) return `<div class="tn">${BLOCKS[h.id].name}</div><div class="dim">방향은 놓을 때 골라요 (캐서 다시 놓기)</div>`;
      if (h.id === B.CROP) {
        const c = this.world.crop(h.x, h.y, h.z);
        if (!c) return null;
        const nm = CROP_NAME[c.kind] || '작물';
        const below = this.world.get(h.x, h.y - 1, h.z);
        const st = c.stage >= 3 ? '다 자랐어요! 탭해서 거두기' : below === B.FARM_WET ? `자라는 중 (${c.stage + 1}/4)` : below === B.FARM ? `물이 필요해요 (${c.stage + 1}/4)` : '야생';
        return `<div class="tn">${nm}</div><div class="dim">${st}</div>`;
      }
      if (h.id === B.SHIPBOX) return '<div class="tn">상점 · 주인 하나</div><div class="dim">탭해서 인사하고, 물건과 동물을 팔고 사요</div>';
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
      if (h.id === B.WATER) { const top = this.iceTop([h.x, h.y, h.z]); return `<div class="tn">얼음 🧊</div><div class="dim">${this.hasHole(top) ? '얼음 구멍 · 낚싯대로 탭하면 찌를 내려요' : '겨울 연못이 꽁꽁 얼었어요. 낚싯대로 탭하면 구멍을 뚫어요'}</div>`; }
      if (h.id === B.SPRINKLER) return '<div class="tn">스프링클러</div><div class="dim">둘레 5×5칸의 밭을 늘 젖게 해요</div>';
      if (h.id === B.NURSERY) {
        const n = this.animals.list.filter((a) => a.tamed && a.age < 1 && Math.hypot(a.pos[0] - h.x - 0.5, a.pos[2] - h.z - 0.5) <= FACILITY.NURSERY_R && Math.abs(a.pos[1] - h.y) <= 4).length;
        return `<div class="tn">육아방</div><div class="dim">둘레 ${FACILITY.NURSERY_R}칸 안의 새끼가 두 배 빨리 자라요 · 지금 새끼 ${n}마리</div>`;
      }
      if (h.id === B.AUCTION) {
        const open = this.auction.open().filter((l) => l.src !== 'mine').length;
        const lead = this.auction.open().filter((l) => l.leader === 'me').length;
        return `<div class="tn">경매장 문</div><div class="dim">경매 중 ${open}마리${lead ? ` · 내가 1등 ${lead}건` : ''}</div><div class="act">걸어서 지나가면 경매장 섬으로</div>`;
      }
      if (h.id === B.AUCTION_DESK) return '<div class="tn">경매대 · 경매사 두리</div><div class="act">탭: 경매·의뢰·출품</div>';
      if (SHOP_BLOCKS[h.id]) { const v = VILLAGE_BY[SHOP_BLOCKS[h.id]]; return `<div class="tn">${v.icon} ${v.name}</div><div class="dim">${v.desc}</div><div class="act">탭해서 열기</div>`; }
      if (h.id === B.EXPO) return '<div class="tn">🏛️ 동물 전시장 문</div><div class="act">걸어서 지나가면 전시장 섬으로</div>';
      if (h.id === B.EXPO_DESK) { const sc = expoScore(this.village.expo); return `<div class="tn">전시장 안내대 · 큐레이터 소라</div><div class="dim">${EXPO.RANKS[expoRank(sc.total)].title} · ${sc.total}점</div><div class="act">탭: 우리 고르기·꾸미기</div>`; }
      if (h.id === B.CLOUD_GATE) return '<div class="tn">구름 문</div><div class="act">걸어서 지나가면 집으로</div>';
      if (h.id === B.KITCHEN) return '<div class="tn">조리대</div><div class="dim">탭해서 요리하기</div>';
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
    if (held && WEAR[held]) {
      if (!a.tamed) return '길들인 동물에게만 입힐 수 있어요';
      const old = a.wear && a.wear[WEAR[held].slot];
      return old === held ? `이미 ${j(ITEMS[held].name, '을/를')} 하고 있어요` : `탭: ${ITEMS[held].name} 입히기${old ? ` (${j(ITEMS[old].name, '은/는')} 가방으로)` : ''}`;
    }
    if (held && this.animals.likes(a, held)) {
      if (!a.tamed) return held === sp.tame ? '탭: 먹이 주기 (길들이기)' : `길들이려면 ${j(ITEMS[sp.tame].name, '이/가')} 필요해요`;
      if (held && CLOVER4[held] && a.age >= 1) {
        const o = mutOdds(a.species, false, CLOVER4[held].odds), legend = Math.round((o.X || 0) + (o.I || 0));
        return `탭: ${ITEMS[held].name} 먹이기 (새끼 돌연변이 ${Math.round(cloverChance(held, 1) * 100)}% · 별빛 이상 ${legend}%)`;
      }
      return a.age < 1 ? '탭: 먹이 주기 (빨리 자람)' : '탭: 먹이 주기 (번식)';
    }
    if (held === 'shears' && PRODUCE[a.species].how === 'shear') return '탭: 털 깎기';
    if (held === 'bucket' && PRODUCE[a.species].how === 'milk') return '탭: 젖 짜기';
    if (held === 'nametag') return a.tamed ? '탭: 이름 짓기' : '길들인 동물에게만 이름을 지어 줄 수 있어요';
    if (held && ITEMS[held] && ITEMS[held].kind === 'dust') return a.tamed && a.age >= 1 ? ((a.lucky | 0) >= ITEMS[held].luck ? '이미 별가루가 묻어 있어요' : `탭: ${ITEMS[held].name} 뿌리기`) : '다 자란 내 동물에게만 뿌릴 수 있어요';
    if (!a.tamed) return `${j(ITEMS[sp.tame].name, '을/를')} 들면 따라와요`;
    return `탭: ${a.follow ? '기다리게 하기' : '따라오게 하기'} · 먹이: ${sp.likes.map((k) => ITEMS[k].name).join('/')}/사료`;
  }

  // 쓰기 버튼: 참가자는 방장 폰에 부탁한다
  doUse() {
    const t = { animal: this.targetAnimal, block: this.targetBlock, sneak: this.input.sneak };
    const held = this.inv.held;
    const free = !t.animal && !this.targetDog && !(t.block && this.opensOnTap(t.block)); // 아무것도 열지 않는 탭
    // 낚싯대: 물 위의 오리 너머로도 던진다
    if (held && held.id === 'fishing_rod' && (this.fishing || free || (t.animal && this.waterAhead()))) { this.fishTap(); return; }
    if (this.targetDog) { this.ui.open('dog', null, { id: this.targetDog.id }); return; }
    // 0.20: 경매장 섬 — 순간이동·경매대·울타리 안 동물은 이 폰에서 바로
    if (this.targetShip && !t.animal) { this.ui.open('shop', 'trader'); return; }
    if (this.targetLot != null && !t.animal) { this.openBuilding('auction', { focus: this.targetLot }); return; }
    if (!t.animal && t.block && !t.sneak) {
      if (t.block.id === B.AUCTION) { this.toast('🎩 경매장 문은 걸어서 지나가면 경매장 섬으로 가요.'); return; }
      if (t.block.id === B.CLOUD_GATE) { this.toast('☁️ 구름 문을 걸어서 지나가면 집으로 돌아가요.'); return; }
      if (t.block.id === B.AUCTION_DESK) { this.openBuilding('auction'); return; }
      if (t.block.id === B.EXPO) { this.toast('🏛️ 전시장 문을 걸어서 지나가면 전시장 섬으로 가요.'); return; }
      if (t.block.id === B.EXPO_DESK) { this.ui.open('expo'); return; }
      if (SHOP_BLOCKS[t.block.id]) { this.openBuilding(SHOP_BLOCKS[t.block.id]); return; }
    }
    if (!t.animal && t.block && this.turnsOnTap(t.block)) { this.turnDecor([t.block.x, t.block.y, t.block.z]); return; }
    if (held && ITEMS[held.id].kind === 'dish' && free) { this.eat(this.inv.sel); return; }
    if (held && VEHICLE[held.id] && !t.animal && !(t.block && this.opensOnTap(t.block))) { this.mount(held.id); return; }
    if (this.previewPlace(t)) return;
    this.dispatchUse(t);
  }
  dispatchUse(t) {
    if (this.mode === 'client') this.net.use(t);
    else this.use(t);
  }

  // ───── 범위가 있는 시설·장식: 놓기 전에 범위나 모습을 보여 주고, 확인하면 놓는다 ─────
  // 처음 탭: 미리 보기 · 같은 곳을 다시 탭하거나 '여기에 놓기': 놓기. 미리 보기를 했으면 true
  // 장식은 반투명한 모습으로 보여 주고 '돌리기'(Q)로 방향을 고른다
  previewPlace(t) {
    const held = this.inv.held, it = held && ITEMS[held.id];
    const h = t.block;
    const kind = it && it.kind === 'block' ? BLOCKS[it.block].decor || null : null;
    if (!it || it.kind !== 'block' || !(RANGE[it.block] || kind) || t.animal || !h || !h.prev) { this.cancelPlace(); return false; }
    // 상점·게시판·상자·문 같은 것을 누르면 그대로 연다
    const opens = ([B.SHIPBOX, B.BOARD].includes(h.id) && !t.sneak) || (h.id === B.KITCHEN && !t.sneak) || ((isStore(h.id) || isDoor(h.id) || h.id === B.BED) && !t.sneak);
    if (opens) return false;
    const [x, y, z] = h.prev;
    const p = this.placing;
    if (p && p.x === x && p.y === y && p.z === z && p.hid === held.id) { this.confirmPlace(); return true; }
    const w = this.world;
    const bad = !w.inside(x, y, z) || !isReplaceable(w.get(x, y, z)) || this.blocked(x, y, z);
    // 장식: 처음에는 나를 바라보게. 다른 자리로 옮겨 볼 때는 고른 방향 그대로
    const rot = kind ? (p && p.hid === held.id && p.kind ? p.rot : facingToward(kind, this.player.yaw)) : 0;
    this.placing = { t, x, y, z, hid: held.id, block: it.block, sel: this.inv.sel, bad, kind, rot };
    const info = RANGE[it.block];
    if (info) this.range.show(info, x, y, z, true, bad); else this.range.hide();
    if (kind) this.showGhost(it.block, rot, x, y, z, bad); else this.hideGhost();
    this.ui.placeBar(bad ? '여기에는 놓을 수 없어요' : info ? `${it.name}: ${info.text}` : `${it.name}: 방향을 골라 놓아요`, !bad, this.input.touch, !!kind);
    this.sound('click');
    return true;
  }
  // 장식 미리 보기를 90도 돌린다
  rotatePlace() {
    const p = this.placing;
    if (!p || !p.kind) return;
    p.rot = (p.rot + 1) % 4;
    this.showGhost(p.block, p.rot, p.x, p.y, p.z, p.bad);
    this.sound('click');
  }
  confirmPlace() {
    const p = this.placing;
    this.cancelPlace();
    if (!p || p.bad) return;
    const held = this.inv.held;
    if (!held || held.id !== p.hid || this.inv.sel !== p.sel) return;
    this.dispatchUse(p.kind ? { ...p.t, f: p.rot } : p.t);
  }
  cancelPlace() {
    if (!this.placing) return;
    this.placing = null;
    this.range.hide();
    this.hideGhost();
    this.ui.placeBar(null);
  }
  // 반투명한 장식 모습 (놓을 수 없는 자리면 붉게). 블록 받침도 함께
  showGhost(block, rot, x, y, z, bad) {
    const bd = BLOCKS[block], kind = bd.decor;
    const key = `${kind},${rot},${bad ? 1 : 0}`;
    if (!this.ghost || this.ghost.key !== key) {
      this.hideGhost();
      const o = decorModel(kind, rot);
      if (!o) return;
      const base = new THREE.MeshBasicMaterial({ color: 0xc8c4bc });
      for (const [x0, y0, z0, x1, y1, z1] of bd.boxes || []) {
        const m = new THREE.Mesh(new THREE.BoxGeometry((x1 - x0) / 16, (y1 - y0) / 16, (z1 - z0) / 16), base);
        m.position.set((x0 + x1) / 32 - 0.5, (y0 + y1) / 32, (z0 + z1) / 32 - 0.5);
        o.root.add(m);
      }
      const mats = [], old = new Set();
      o.root.traverse((m) => {
        if (!m.isMesh) return;
        const src = m.material;
        old.add(src);
        const mt = new THREE.MeshBasicMaterial({ color: bad ? 0xff6050 : src.color ? src.color.getHex() : 0xffffff, vertexColors: !bad && !!src.vertexColors, transparent: true, opacity: 0.55, depthWrite: false });
        m.material = mt; m.renderOrder = 3;
        mats.push(mt);
      });
      for (const mt of old) if (!mt.vertexColors) mt.dispose(); // 동물 모형이 함께 쓰는 재질은 남긴다
      this.ghost = { key, o, mats };
      this.scene.add(o.root);
    }
    this.ghost.o.root.position.set(x + 0.5, y, z + 0.5);
  }
  hideGhost() {
    const g = this.ghost;
    if (!g) return;
    this.ghost = null;
    this.scene.remove(g.o.root);
    g.o.root.traverse((c) => { if (c.geometry) c.geometry.dispose(); });
    for (const m of g.mats) m.dispose();
  }
  // 놓인 장식을 90도 돌린다 (방장·혼자. 참가자는 방장에게 부탁한다)
  turnDecor(pos) {
    const [x, y, z] = pos, w = this.world, bd = BLOCKS[w.get(x, y, z)];
    if (!bd.decor) return false;
    const ab = this.actorBody();
    if (Math.hypot(ab.pos[0] - x - 0.5, ab.pos[1] - y, ab.pos[2] - z - 0.5) > PLAYER.REACH + 3) return false;
    w.setFacing(x, y, z, decorFacing(w, x, y, z, bd.decor) + 1);
    this.sound('click'); this.swing();
    return true;
  }
  // 매 프레임: 미리 보기를 지키거나, 놓은 시설을 보고 있으면 그 범위를 보여 준다
  updateRange() {
    const p = this.placing;
    if (p) {
      const held = this.inv.held, pos = this.player.body.pos;
      if (!held || held.id !== p.hid || this.inv.sel !== p.sel || Math.hypot(pos[0] - p.x - 0.5, pos[2] - p.z - 0.5) > 10) this.cancelPlace();
      return;
    }
    const h = this.targetBlock;
    if (h && RANGE[h.id]) this.range.show(RANGE[h.id], h.x, h.y, h.z, false, false);
    else if (!this.drive) this.range.hide();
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
      if (it && it.kind === 'wear') { this.dress(a, hid); this.swing(); return; }
      if (it && it.kind === 'dust') { this.sprinkle(a, hid); this.swing(); return; }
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
    if (h.id === B.SHIPBOX && !placing) { this.openFor('shop'); return; }
    if (h.id === B.BOARD && !placing) { this.updateBoard(); this.openFor('board'); this.tip('board', '게시판', '마을 사람들의 <b>주문</b>을 들어주면 코인을 받아요. 사흘마다 주제가 바뀌는 <b>품평회</b>에서 1등을 하면 큰 상을 받아요. <b>마을</b> 탭에서 코인을 기부해 마을 건물을 지을 수 있어요.'); return; }
    if (h.id === B.KITCHEN && !placing) { this.openFor('kitchen'); this.tip('kitchen', '조리대', '물고기·달걀·우유·당근 같은 재료로 요리를 해요. <b>요리를 들고 탭하면 먹어요</b>: 낚시 기운·빠른 걸음 같은 기운이 잠깐 생겨요. 먹지 않고 팔면 재료보다 훨씬 비싸게 팔려요.'); return; }
    if (isStore(h.id) && !placing) { this.openFor('chest', null, { x: h.x, y: h.y, z: h.z, title: BLOCKS[h.id].name }); return; }
    if (isDoor(h.id) && !placing) { this.toggleDoor(h.x, h.y, h.z); this.swing(); return; }
    if (it && it.kind === 'dog') { this.releaseDog(hid, h); return; }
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
      // 장식: 고른 방향으로 (고르지 않았으면 놓는 사람을 바라보게)
      const kind = BLOCKS[it.block].decor;
      if (kind) w.setFacing(x, y, z, Number.isInteger(t.f) ? t.f : facingToward(kind, this.actorYaw()));
      // 여유 안에서 살짝 스친 몸은 바깥으로 밀어 낸다 (끼임 방지)
      if (!this.actor || this.actor.local) unstick(this.player.body, w);
      for (const a of this.animals.list) unstick(a.body, w);
      this.inv.useHeld();
      this.sound('place'); this.swing();
      if (it.block === B.FENCE) this.questEvent('fence');
      const vb = VILLAGE_ITEMS.find((v) => v.b === it.block && v.need);
      if (vb) this.village.pos[vb.need] = [x, y, z];
      if (VILLAGE_ITEMS.some((v) => v.b === it.block)) this.tip('move_village', '마을 건물 옮기기', '상점 · 게시판 · 경매장 · 마을 가게는 길게 눌러 캐면 가방에 들어오고, 원하는 곳에 놓아 옮길 수 있어요. 옆에 블록을 붙이려면 웅크리고 탭하세요.');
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
  // 같이하기: 같이 있는 사람에게 가방 칸 i의 물건 n개 주기 (받는 가방에 들어가는 만큼만)
  giftItem(pid, i, n) {
    const from = this.actor || this.me, P = this.playerById(pid);
    if (!P || P === from || !P.online || !P.inv) return { ok: false, msg: '지금 같이 있는 사람에게만 줄 수 있어요.' };
    const s = this.inv.slots[i];
    if (!s || !(n >= 1)) return { ok: false, msg: '줄 물건을 골라 주세요.' };
    const id = s.id, want = Math.min(Math.floor(n), s.n);
    const k = moveItems(this.inv, P.inv, i, want);
    if (!k) { this.sound('deny'); return { ok: false, msg: `${P.name}님의 가방이 꽉 찼어요.` }; }
    this.giftNote(from, P, `${ITEMS[id].name} ${k}개`);
    return { ok: true, msg: `${P.name}님에게 ${ITEMS[id].name} ${k}개를 줬어요.${k < want ? ` (가방이 차서 ${want - k}개는 남겼어요)` : ''}` };
  }
  giftCoins(pid, n) {
    const from = this.actor || this.me, P = this.playerById(pid);
    if (!P || P === from || !P.online) return { ok: false, msg: '지금 같이 있는 사람에게만 줄 수 있어요.' };
    n = Math.floor(n);
    if (!(n >= 1)) return { ok: false, msg: '줄 코인을 골라 주세요.' };
    if (this.coins < n) { this.sound('deny'); return { ok: false, msg: '코인이 모자라요.' }; }
    this.coins -= n;
    P.coins = (P.coins | 0) + n;
    this.giftNote(from, P, `${n.toLocaleString()}코인`);
    return { ok: true, msg: `${P.name}님에게 ${n.toLocaleString()}코인을 줬어요.` };
  }
  giftNote(from, P, what) {
    this.sound('gift');
    this.withActor(P, () => { this.toast(`🎁 ${from.name}님이 ${j(what, '을/를')} 줬어요!`, 'gold', 4); this.sound('gift'); });
  }
  swapSlots(a, b) {
    const n = this.inv.slots.length;
    if (!(a >= 0 && b >= 0 && a < n && b < n) || a === b) return false;
    this.inv.moveTo(a, b);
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
  // ───── 동물 옷 (0.13) ─────
  // 든 옷을 입힌다. 그 자리에 입던 것은 가방으로 돌아온다
  dress(a, id) {
    const w = WEAR[id];
    if (!w || !a || !this.animals.list.includes(a)) return false;
    if (!a.tamed) { this.toast('길들인 동물에게만 입힐 수 있어요.'); this.sound('deny'); return false; }
    const inv = this.inv;
    if (!inv.held || inv.held.id !== id) return false;
    const old = a.wear && a.wear[w.slot];
    if (old === id) { this.toast(`이미 ${j(ITEMS[id].name, '을/를')} 하고 있어요.`); return false; }
    inv.useHeld();
    if (old && inv.add(old, 1) > 0) this.spawnDrop(old, [a.pos[0], a.pos[1] + 0.5, a.pos[2]]);
    a.wear = { ...(a.wear || {}), [w.slot]: id };
    if (a.dye) { delete a.dye[w.slot]; if (!Object.keys(a.dye).length) a.dye = undefined; }
    this.animals.rebuild(a);
    this.toast(`${a.name || '동물'}에게 ${j(ITEMS[id].name, '을/를')} 입혔어요!`, 'love');
    this.sound('heart');
    this.questEvent('dress');
    return true;
  }
  // 0.24: 별가루 뿌리기 — 그 동물이 다음에 낳는 새끼에게 돌연변이가 잘 (은하수 별가루는 반드시)
  sprinkle(a, id) {
    const it = ITEMS[id];
    if (!it || it.kind !== 'dust' || !a || !this.animals.list.includes(a)) return false;
    if (!a.tamed || a.age < 1) { this.toast('다 자란 내 동물에게만 뿌릴 수 있어요.'); this.sound('deny'); return false; }
    if ((a.lucky | 0) >= it.luck) { this.toast(`${a.name || '이 동물'}에게는 이미 별가루가 묻어 있어요. 새끼를 낳으면 사라져요.`); this.sound('deny'); return false; }
    if (!this.inv.held || this.inv.held.id !== id) return false;
    this.inv.useHeld();
    a.lucky = it.luck;
    this.fx.sparkle(a.pos[0], a.pos[1] + a.body.h, a.pos[2], it.luck > 1 ? 30 : 16);
    this.toast(`✨ ${j(a.name || '동물', '이가/가')} 반짝반짝! 다음에 낳는 새끼는 ${it.luck > 1 ? '반드시 돌연변이로 태어나요' : '돌연변이가 아주 잘 생겨요'}.`, 'gold', 5);
    this.sound('quest');
    this.ui.netRefresh();
    return true;
  }
  // 벗기기: slot이 없으면 모두
  undress(a, slot) {
    if (!a || !this.animals.list.includes(a) || !a.wear) return false;
    const slots = slot && a.wear[slot] ? [slot] : Object.keys(a.wear);
    for (const s of slots) {
      const id = a.wear[s];
      delete a.wear[s];
      if (a.dye) delete a.dye[s];
      if (id && this.inv.add(id, 1) > 0) this.spawnDrop(id, [a.pos[0], a.pos[1] + 0.5, a.pos[2]]);
    }
    if (!Object.keys(a.wear).length) a.wear = undefined;
    if (a.dye && !Object.keys(a.dye).length) a.dye = undefined;
    this.animals.rebuild(a);
    this.sound('click');
    return true;
  }
  // 입은 것 물들이기 (공짜). c: 물감 번호, -1이면 본디 색으로
  dyeWear(a, slot, c) {
    if (!a || !this.animals.list.includes(a) || !a.wear || !a.wear[slot]) return false;
    const w = WEAR[a.wear[slot]];
    if (!w.dye) return false;
    c = c | 0;
    const dye = { ...(a.dye || {}) };
    if (c >= 0 && c < PALETTE.length) dye[slot] = c; else delete dye[slot];
    a.dye = Object.keys(dye).length ? dye : undefined;
    this.animals.rebuild(a);
    this.sound('click');
    return true;
  }
  // 팔거나 내보내는 동물의 옷은 가방으로 돌려받는다
  stripWear(a) { if (a && a.wear) this.undress(a); }
  // 0.23: 따라오는 동물 모두 기다리기 (참가자는 RPC: 자기를 따라오는 동물만)
  stayAll() {
    const who = this.mode === 'single' ? null : (this.actor || this.me).id;
    const n = this.animals.stayAll(who);
    if (n) { this.sound('click'); this.ui.netRefresh(); }
    return { ok: true, n };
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
      this.wakeUp(this.morningText());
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
    // 0.20: 자는 동안 흐른 시간만큼 먹은 기운도 줄어든다 (깨어 있을 때와 같은 게임 시간으로)
    for (const P of this.players.values()) tickBuffs(P.buffs, skip);
    if (this.me && this.me.buffs && !this.players.has(this.me.id)) tickBuffs(this.me.buffs, skip);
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
      const text = this.morningText();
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
    if (a.line) addToLine(this.village.lines, a, this.boardDay());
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
    this.fx.burst(x, y, z, CROP_COL[c.kind] || 0x6ab050, 6);
    this.sound(c.stage < 3 ? 'pickup' : 'harvest');
  }

  // 자동 수확기가 거둔 자리에 반짝이 (가까울 때만)
  autoHarvestFx() {
    const list = this.world.harvested;
    if (!list || !list.length) return;
    const p = this.player.body.pos;
    let k = 0;
    for (const [x, y, z, kind] of list) {
      if (k >= 12 || Math.hypot(x - p[0], z - p[2]) > 24) continue;
      this.fx.burst(x, y, z, CROP_COL[kind] || 0x6ab050, 3);
      k++;
    }
    list.length = 0;
  }

  // ───── 농기계 ─────
  // 타고 가며 한 칸 옮길 때마다 부른다. 알림 대신 센 것을 돌려준다 { reaped, tilled, wet, sown }
  machineWork(gx, gy, gz, R, opts = {}) {
    const res = machineWork(this.world, this.inv, gx, gy, gz, R, this.time, this.r, (id, n) => this.give(id, n), opts);
    const { reaped, tilled, wet, sown } = res;
    reaped.forEach(([x, y, z, kind], i) => { this.questEvent('harvest', kind); if (i < 6) this.fx.burst(x, y, z, CROP_COL[kind] || 0x6ab050, 3); });
    tilled.forEach(([x, y, z], i) => { this.questEvent('till'); if (i < 6) this.fx.burst(x, y + 0.6, z, 0x7a5434, 2); });
    if (wet) this.questEvent('water', null, wet);
    for (let i = 0; i < sown; i++) this.questEvent('plant');
    const n = { reaped: reaped.length, tilled: tilled.length, wet, sown };
    if (n.reaped + n.tilled + n.sown) {
      // 소리는 사람마다 0.3초에 한 번까지
      const a = this.actor || this.me, now = performance.now();
      if (!a.mSnd || now - a.mSnd > 300) { a.mSnd = now; this.sound(n.reaped ? 'harvest' : n.sown ? 'plant' : 'till'); }
    }
    const pick = cleanSeed(opts.seed);
    if (res.bare && pick && !this.inv.count(pick)) this.tip('machine-pick', '고른 씨앗이 떨어졌어요', `농기계가 심을 <b>${ITEMS[pick].name}</b>이(가) 가방에 없어요. 더 사 오거나, 운전 막대의 씨앗 단추로 다른 씨앗이나 <b>자동</b>을 고르세요.`);
    else if (res.bare && !pick && !machineSeed(this.inv)) this.tip('machine-seed', '씨앗이 없어요', '농기계는 가방에서 처음 나오는 <b>씨앗</b>(밀 씨앗·당근·클로버 씨앗)을 빈 밭에 심어요. 거둔 자리에는 같은 작물을 다시 심어요. 운전 막대의 씨앗 단추로 심을 씨앗을 고를 수도 있어요.');
    if (n.reaped || n.sown) this.ui.netRefresh();
    return n;
  }
  // 방장·혼자: 타고 있는 농기계로 발밑 둘레 일하기 (참가자는 RPC로 부른다)
  driveWork(pos, tasks = TASK_ALL, seed = '') {
    const held = this.inv.held, it = held && ITEMS[held.id];
    if (!it || !it.area || !VEHICLE[held.id] || !Array.isArray(pos)) return null;
    const [gx, gy, gz] = pos, b = this.actorBody();
    if (Math.hypot(b.pos[0] - gx - 0.5, b.pos[2] - gz - 0.5) > 3 || Math.abs(b.pos[1] - gy) > 7) return null;
    const a = this.actor || this.me, now = performance.now();
    if (a.driveAt && now - a.driveAt < 80) return null; // 너무 잦은 요청
    a.driveAt = now;
    return this.machineWork(gx, gy, gz, it.area, { tasks: cleanTasks(tasks), seed: cleanSeed(seed) });
  }

  // ───── 농기계 타기 (3인칭) ─────
  // 탭하면 여는 블록 (농기계를 들고 있어도 타지 않고 연다)
  opensOnTap(h) {
    return [B.SHIPBOX, B.BOARD, B.AUCTION, B.AUCTION_DESK, B.EXPO_DESK, B.EXPO, B.CLOUD_GATE, B.TROUGH, B.BED, B.KITCHEN].includes(h.id) || !!SHOP_BLOCKS[h.id] || isStore(h.id) || isDoor(h.id) || this.turnsOnTap(h);
  }
  // 0.22: 놓인 장식은 탭으로 돌지 않는다 — 방향은 놓을 때만 고른다
  turnsOnTap() { return false; }
  mount(id) {
    const v = VEHICLE[id], b = this.player.body;
    this.cancelPlace();
    if (this.emoteView) this.endEmoteView();
    this.player.fly = false;
    this.player.sneak = false;
    this.drive = { id, area: ITEMS[id].area, work: false, speed: 0, cell: '', workT: 0, sel: this.inv.sel, sk: this.input.sneak, lift: 0, n: { reaped: 0, tilled: 0, sown: 0, wet: 0 },
      tasks: cleanTasks(this.settings.mTasks), seed: cleanSeed(this.settings.mSeed) };
    this.input.sneakHold = !!v.fly; // 나는 농기계: 웅크리기 단추를 누르고 있는 동안 내려간다
    b.hw = v.hw;
    if (collides(this.world, b.pos[0], b.pos[1], b.pos[2], b.hw, b.h, b.tallFence)) escape(b, this.world);
    this.camPitch = -0.55; this.camDist = v.cam;
    this.selBox.visible = false;
    this.ui.target(null);
    document.body.classList.add('driving');
    this.ui.driveBar(this.drive);
    this.sound('click');
    this.tip('drive', `${ITEMS[id].name} 운전`, (this.input.touch ? '왼쪽 아래를 끌어 앞뒤로 가고 좌우로 돌아요. 오른쪽을 끌면 방향을 틀고 위아래로 둘러봐요.' : 'W·S로 앞뒤, A·D 또는 마우스로 방향을 바꿔요.') + ` 지나가는 자리 둘레 <b>${ITEMS[id].area * 2 + 1}×${ITEMS[id].area * 2 + 1}칸</b>을 거두고 · 갈고 · 물 주고 · 씨를 뿌려요. ${this.input.touch ? '위 막대에서 <b>할 일</b>(여러 개)과 <b>심을 씨앗</b>을 고르고, <b>일하기</b> 단추로 켜고 끄고, <b>내리기</b>로 내려요.' : '<b>1~4</b>로 할 일(거두기·갈기·물주기·심기, 여러 개)을 켜고 끄고 <b>5</b>로 심을 씨앗을 골라요. <b>F</b>나 오른쪽 클릭으로 일하기를 켜고 끄고, <b>Shift</b>로 내려요.'}${VEHICLE[id].fly ? (this.input.touch ? ' 구름 농사선은 하늘에 떠 있어요. <b>▲</b>를 누르고 있으면 올라가고 <b>▼ 내려가기</b>를 누르고 있으면 내려가요. 땅에 닿으면 그 단추가 <b>내리기</b>가 돼요.' : ' 구름 농사선은 하늘에 떠 있어요. <b>스페이스</b>로 올라가고 <b>Shift</b>를 누르고 있으면 내려가요. 땅에 닿은 뒤 Shift를 한 번 더 누르면 내려요.') : ''}`);
  }
  dismount() {
    const d = this.drive;
    if (!d) return;
    this.drive = null;
    const b = this.player.body;
    b.hw = PLAYER.WIDTH / 2;
    if (collides(this.world, b.pos[0], b.pos[1], b.pos[2], b.hw, b.h, b.tallFence)) escape(b, this.world);
    this.selfAv.clear();
    this.range.hide();
    document.body.classList.remove('driving');
    this.ui.driveBar(null);
    const inp = this.input;
    inp.sneakToggle = false; inp.sneakHold = false; inp.touchSneak = false;
    if (this.ui.el.sneakBtn) this.ui.el.sneakBtn.classList.remove('on');
    this.player.pitch = -0.35;
  }
  toggleWork() {
    const d = this.drive;
    if (!d) return;
    d.work = !d.work; d.cell = '';
    this.ui.driveBar(d);
    this.sound('click');
  }
  // 할 일 하나 켜고 끄기 (여러 개를 함께 고를 수 있다). 고른 것은 다음에 탈 때도 그대로
  toggleDriveTask(bit) {
    const d = this.drive;
    if (!d) return;
    d.tasks = cleanTasks(d.tasks ^ bit); d.cell = '';
    this.settings.mTasks = d.tasks; this.applySettings();
    this.ui.driveBar(d);
    this.sound('click');
  }
  // 심을 씨앗: 자동 → 밀 씨앗 → 당근 → 클로버 씨앗 → 자동
  cycleDriveSeed() {
    const d = this.drive;
    if (!d) return;
    const list = ['', ...MACHINE_SEEDS];
    d.seed = list[(list.indexOf(d.seed) + 1) % list.length]; d.cell = '';
    this.settings.mSeed = d.seed; this.applySettings();
    this.ui.driveBar(d);
    this.sound('click');
  }
  // 운전 한 프레임. false면 내렸다 (보통 걷기로 이어 간다)
  // 0.22 농기계 시야: 1이 기본, 작을수록 가깝게(확대), 클수록 멀리(축소)
  driveZoom() { const z = +this.settings.driveZoom; return z >= DRIVE_ZOOM[0] && z <= DRIVE_ZOOM[1] ? z : 1; }
  zoomDrive(d) {
    const z = Math.max(DRIVE_ZOOM[0], Math.min(DRIVE_ZOOM[1], this.driveZoom() * (1 + d)));
    if (Math.abs(z - this.driveZoom()) < 1e-4) return;
    this.settings.driveZoom = +z.toFixed(3);
    localStorage.setItem(SET_KEY, JSON.stringify(this.settings));
  }
  driveStep(dt, look) {
    const d = this.drive, p = this.player, b = p.body, input = this.input, v = VEHICLE[d.id], w = this.world;
    const held = this.inv.held;
    if (!held || held.id !== d.id || this.inv.sel !== d.sel) { this.dismount(); return false; }
    // 내리기: 웅크리기(Shift·내리기 단추)를 새로 누르면. 나는 농기계는 땅에 닿아 있을 때만 (하늘에서는 내려가기)
    if (input.sneak && !d.sk && (!v.fly || b.onGround)) { this.dismount(); return false; }
    d.sk = input.sneak;
    if (v.fly) this.ui.sneakLabel(b.onGround ? '내리기' : '▼ 내려가기');
    // 앞뒤(뒤로는 절반 속도)와 방향
    const mx = input.move.x, my = input.move.y;
    const want = my > 0.05 ? my * v.speed : my < -0.05 ? my * v.speed * 0.5 : 0;
    d.speed += (want - d.speed) * Math.min(1, dt * (Math.abs(want) > Math.abs(d.speed) ? 2.5 : 5));
    if (Math.abs(d.speed) < 0.02 && !want) d.speed = 0;
    p.yaw -= mx * v.turn * dt * (d.speed < -0.1 ? -1 : 1) + look.dx;
    this.camPitch = Math.max(-1.25, Math.min(-0.08, this.camPitch - look.dy));
    p.pitch = 0;
    const [fx, fz] = p.forward();
    b.vel[0] = fx * d.speed; b.vel[2] = fz * d.speed;
    if (v.fly) {
      // 떠 있기: 점프(▲)로 오르고 웅크리기(Shift·▼)로 내려간다. 아무것도 안 누르면 그 높이에 머문다
      d.lift = Math.max(0, (d.lift || 0) - dt);
      const want = input.jump || d.lift > 0 ? FLY.UP : input.sneak && !b.onGround ? -FLY.DOWN : 0;
      b.vel[1] += (want - b.vel[1]) * Math.min(1, dt * 8);
    } else { b.vel[1] -= PLAYER.GRAVITY * dt; if (b.vel[1] < -50) b.vel[1] = -50; }
    const ox = b.pos[0], oz = b.pos[2], wasGround = b.onGround;
    moveBody(b, dt, w, false);
    // 땅 위 농기계는 낭떠러지(4칸 넘게 아래가 비었으면)로 가지 않는다
    if (!v.fly && wasGround && this.groundBelow(b.pos, 4) === null) { b.pos[0] = ox; b.pos[2] = oz; d.speed = 0; }
    // 한 칸 턱은 올라간다
    if (wasGround && b.hitWall && Math.abs(d.speed) > 0.3) {
      const s = Math.sign(d.speed), ax = b.pos[0] + fx * s * (b.hw + 0.2), az = b.pos[2] + fz * s * (b.hw + 0.2);
      if (collides(w, ax, b.pos[1], az, b.hw * 0.9, 0.9, false) && !collides(w, ax, b.pos[1] + 1.05, az, b.hw * 0.9, b.h, false)) {
        if (v.fly) d.lift = 0.3; else b.vel[1] = PLAYER.JUMP;
      }
    }
    if (v.fly) this.checkSky(b.pos);
    if (b.pos[1] < PLAYER.VOID_Y) { this.dismount(); this.respawn(); return false; }
    // 뒤에서 보는 사진기 (블록에 가리면 당겨 온다)
    const tgt = [b.pos[0], b.pos[1] + 1.7, b.pos[2]];
    const cp = Math.cos(this.camPitch);
    const back = [Math.sin(p.yaw) * cp, -Math.sin(this.camPitch), Math.cos(p.yaw) * cp];
    const far = Math.max(1.2, this.camRoom(tgt, back, v.cam * this.driveZoom()));
    this.camDist += (far - this.camDist) * Math.min(1, dt * (far < this.camDist ? 20 : 3));
    this.camera.position.set(tgt[0] + back[0] * this.camDist, tgt[1] + back[1] * this.camDist, tgt[2] + back[2] * this.camDist);
    this.camera.rotation.set(this.camPitch, p.yaw, 0);
    // 0.20: 농기계는 시야를 더 넓게 (화각 +14°)
    const dfov = this.baseFov + 14;
    if (Math.abs(dfov - this.camera.fov) > 0.05) { this.camera.fov += (dfov - this.camera.fov) * Math.min(1, dt * 6); this.camera.updateProjectionMatrix(); }
    // 내 모습
    const a = this.selfAv.set('me', this.myName, this.me.color | 0, b.pos, p.yaw, 0, false, vehicleIndex(d.id));
    a.pos = b.pos.slice(); a.yaw = p.yaw; a.tag.visible = false; a.vspeed = d.speed; a.working = d.work; a.live = 0; a.root.visible = true;
    this.selfAv.update(dt, this.sky.daylight);
    return true;
  }
  // (x,z) 기둥에서 발밑부터 아래로 max칸 안의 단단한 블록 높이 (없으면 null)
  groundBelow(pos, max) {
    const x = Math.floor(pos[0]), z = Math.floor(pos[2]), y0 = Math.floor(pos[1] + 0.01) - 1;
    for (let y = y0; y >= y0 - max; y--) if (this.world.solidAt(x, y, z)) return y;
    return null;
  }
  // 운전 중: 가리키기 대신 발밑 일할 넓이와 일하기
  driveAim(dt) {
    const d = this.drive, input = this.input;
    this.targetAnimal = null; this.targetBlock = null; this.targetDog = null; this.selBox.visible = false;
    input.breaking = false;
    this.ui.progress(0);
    // 휴대폰은 둘러보다 잘못 탭하기 쉬워서 일하기 단추로만 켜고 끈다
    if (input.takeUse() && !input.touch) this.toggleWork();
    const b = this.player.body;
    const fly = VEHICLE[d.id].fly;
    const gy = this.groundBelow(b.pos, fly ? FLY.WORK : 2);
    // 나는 농기계가 너무 높으면 일하지 못한다고 알려 준다
    const high = !!fly && gy === null && d.work && d.tasks > 0;
    if (high !== !!d.high) { d.high = high; this.ui.driveBar(d); }
    if (gy === null) { this.range.hide(); return; }
    const gx = Math.floor(b.pos[0]), gz = Math.floor(b.pos[2]);
    this.range.showSquare(d.area, gx, gy + 1, gz, d.work && d.tasks > 0);
    if (!d.work || !d.tasks) return;
    const key = `${gx},${gy},${gz}`;
    d.workT -= dt;
    if (key === d.cell && d.workT > 0) return;
    d.cell = key; d.workT = 1;
    const add = (n) => {
      if (!n || !this.drive) return;
      for (const k in d.n) d.n[k] += n[k] | 0;
      if (n.reaped + n.tilled + n.sown) this.ui.driveBar(d);
    };
    const r = this.driveWork([gx, gy, gz], d.tasks, d.seed);
    if (r && typeof r.then === 'function') r.then(add, () => {}); else add(r);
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
      if (d.pos[1] < PLAYER.VOID_Y) {
        // 다시 구할 수 없는 것(대회 상품·마을 건물)은 처음 자리로 돌아온다
        if ((WEAR[d.id] && WEAR[d.id].unique) || AWARD_DECOR.includes(d.id) || VILLAGE_ITEMS.some((v) => v.item === d.id)) {
          const [sx, sy, sz] = this.spawn;
          d.pos = [Math.floor(sx) + 0.5, Math.max(sy, this.world.topY(Math.floor(sx), Math.floor(sz)) + 1) + 1.5, Math.floor(sz) + 0.5];
          d.vy = 0; d.age = 0;
          continue;
        }
        this.scene.remove(d.sprite); this.drops.splice(i, 1); continue;
      }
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
  // 동물 팔기 (상점)
  sellAnimals(list) {
    let total = 0, n = 0;
    for (const a of list) {
      if (!a.tamed || !this.animals.list.includes(a)) continue;
      total += this.animals.price(a);
      this.stripWear(a);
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
    k = Math.max(1, Math.min(ITEMS[e.id].stack >= 16 ? 999 : 1, k | 0)); // 농기계·큰 시설은 하나씩
    if (e.need && !this.village.built[e.need]) { this.toast(`${VILLAGE_BY[e.need].name}이 있어야 살 수 있어요.`); this.sound('deny'); return 0; }
    const ss = ITEMS[e.id].season;
    if (ss && ss !== this.season()) { this.toast(`${SEASONS[ss].n}에만 파는 물건이에요.`); this.sound('deny'); return 0; }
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
    if (it.area) this.tip('machine2', it.name, `${j(it.name, '을/를')} 단축바에 두고 들고서 탭하면 <b>올라타서 운전</b>해요. 지나가는 자리 둘레 ${it.area * 2 + 1}×${it.area * 2 + 1}칸을 <b>거두고 · 갈고 · 물 주고 · 씨를 뿌려요</b>. 빈 밭에는 가방에서 처음 나오는 씨앗을 심고, 거둔 자리에는 같은 작물을 다시 심어요.`);
    this.ui.netRefresh();
    return can;
  }
  // 재료 수. 'wool'은 아무 색 양털
  // 'wool'은 아무 색 양털, 'fish'는 아무 물고기 (싼 것부터 쓴다)
  countNeed(k) { const any = ANY_OF[k]; return any ? any.reduce((s, w) => s + this.inv.count(w), 0) : this.inv.count(k); }
  removeNeed(k, n) {
    const any = ANY_OF[k];
    if (!any) return this.inv.remove(k, n);
    for (const w of any) { const m = Math.min(n, this.inv.count(w)); if (m) { this.inv.remove(w, m); n -= m; } }
    return n === 0;
  }
  craft(r) {
    if (r.season && r.season !== this.season()) { this.toast('지금 계절에는 바꿀 수 없어요.'); return; }
    if (r.req === 'kitchen' && !this.nearBlock(B.KITCHEN, this.actorBody().pos, 6)) { this.toast('조리대 곁에서 요리할 수 있어요.'); this.sound('deny'); return; }
    for (const [k, n] of Object.entries(r.need)) if (this.countNeed(k) < n) return;
    for (const [k, n] of Object.entries(r.need)) this.removeNeed(k, n);
    this.give(r.out, r.n);
    if (r.req === 'kitchen') {
      this.sound('sizzle');
      this.stats.cook = (this.stats.cook | 0) + 1;
      this.toast(`${j(ITEMS[r.out].name, '을/를')} 만들었어요!`, 'good');
    } else if (r.req === 'medal') { this.sound('quest'); this.toast(`🏅 메달로 ${j(ITEMS[r.out].name, '을/를')} 받았어요!`, 'gold'); } else this.sound('place');
    return true;
  }
  // 둘레 R칸 안에 그 블록이 있는가
  nearBlock(id, pos, R) {
    const x0 = Math.floor(pos[0]), y0 = Math.floor(pos[1]), z0 = Math.floor(pos[2]);
    for (let y = y0 - 3; y <= y0 + 3; y++) for (let x = x0 - R; x <= x0 + R; x++) for (let z = z0 - R; z <= z0 + R; z++) if (this.world.get(x, y, z) === id) return true;
    return false;
  }

  // ───── 낚시 (찌는 내 폰에서만 그리고, 낚을 때만 방장 폰에 묻는다) ─────
  myBuffs() { return (this.me && this.me.buffs) || {}; }
  waterAhead() { const [e, d] = this.aimRay(); return waterRay(this.world, e, d, FISHING.RANGE); }
  rodTip() {
    const p = this.player, e = p.eye(), d = p.lookDir();
    const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw); // 오른쪽
    return [e[0] + d[0] * 0.8 + rx * 0.45, e[1] + d[1] * 0.8 + 0.25, e[2] + d[2] * 0.8 + rz * 0.45];
  }
  fishTap() {
    const f = this.fishing;
    if (f) {
      if (f.state === 'bite') this.reelIn(f);
      else if (f.state !== 'reel') { this.endFish(); this.audio.play('click'); }
      return;
    }
    let w = this.waterAhead();
    if (!w) { this.ui.toast(BLOCKS[B.WATER].solid ? '얼음을 바라보고 탭하면 구멍을 뚫어요.' : '물을 바라보고 탭하면 찌를 던져요.'); this.audio.play('deny'); return; }
    if (BLOCKS[B.WATER].solid) {
      const top = this.iceTop([w.x, w.y, w.z]);
      w = { x: top[0], y: top[1], z: top[2] };
      if (!this.hasHole(top)) {
        this.drillHole(top);
        this.audio.play('dig'); this.ui.swing();
        this.ui.toast('🧊 얼음에 구멍을 뚫었어요! 한 번 더 탭하면 구멍으로 찌를 내려요.');
        this.tip('icefish', '얼음낚시', '겨울에는 연못이 꽁꽁 얼어 위를 걸을 수 있어요. 낚싯대를 들고 얼음을 탭하면 <b>구멍</b>을 뚫고, 한 번 더 탭하면 구멍으로 찌를 내려요. 얼음 구멍으로는 <b>빙어</b>·<b>얼음 송어</b>가 더 잘 물고, 얼음낚시로만 낚이는 <b>산천어</b>도 있어요. 구멍은 하루가 지나면 다시 얼어요.');
        return;
      }
    }
    this.fishing = { pos: [w.x, w.y, w.z], from: this.rodTip(), to: [w.x + 0.5, w.y + (BLOCKS[B.WATER].solid ? 0.95 : 0.86), w.z + 0.5], fly: 0, state: 'fly', t: biteWait(Math.random(), this.myBuffs().fish > 0), sel: this.inv.sel };
    this.audio.play('cast'); this.ui.swing();
    this.tip('fishing', '낚시', '찌가 물에 뜨면 기다려요. 찌가 쑥 잠기며 <b>「!」</b>가 뜨면 얼른 탭! 늦으면 놓쳐요. 그냥 탭하면 줄을 거둬요. <b>밤</b>과 <b>비 오는 날</b>에만 낚이는 물고기도 있어요. 낚은 물고기는 팔거나 <b>조리대</b>에서 요리해요.');
  }
  fishUpdate(dt) {
    const f = this.fishing;
    if (!f) return;
    const held = this.inv.held, pos = this.player.body.pos;
    if (!held || held.id !== 'fishing_rod' || this.inv.sel !== f.sel || this.drive || this.sleeping || this.world.get(f.pos[0], f.pos[1], f.pos[2]) !== B.WATER
      || Math.hypot(pos[0] - f.to[0], pos[2] - f.to[2]) > FISHING.RANGE + 4) { this.endFish(); return; }
    if (f.state === 'fly') {
      f.fly += dt / 0.5;
      if (f.fly >= 1) { f.fly = 1; f.state = 'wait'; this.audio.play('splash'); this.fx.water(f.to[0], f.pos[1] + 0.4, f.to[2]); }
    } else if (f.state === 'wait') {
      f.t -= dt;
      if (f.t <= 0) { f.state = 'bite'; f.t = FISHING.BITE; this.audio.play('bite'); if (navigator.vibrate) try { navigator.vibrate(60); } catch { /* 무시 */ } }
    } else if (f.state === 'bite') {
      f.t -= dt;
      if (f.t <= 0) { this.ui.toast('놓쳤어요… 다시 기다려 봐요.'); f.state = 'wait'; f.t = biteWait(Math.random(), this.myBuffs().fish > 0); }
    } else if (f.state === 'reel') {
      f.t -= dt;
      if (f.t <= -9) this.endFish();
    }
    if (this.fishing) this.fishView.update(f, this.rodTip(), performance.now() / 1000);
  }
  async reelIn(f) {
    f.state = 'reel'; f.t = 0;
    this.ui.swing();
    const r = await this.catchFish(f.pos, f.sel);
    if (this.fishing === f) this.endFish();
    if (!r || !r.ok) { this.ui.toast('놓쳤어요…'); }
  }
  endFish() { this.fishing = null; if (this.fishView) this.fishView.hide(); }
  // 물이 얼 때 물속에 있던 동물·강아지는 얼음 위로
  liftOffIce() {
    const w = this.world;
    for (const a of [...this.animals.list, ...this.dogs.list]) {
      const pos = a.pos || (a.body && a.body.pos);
      if (!pos) continue;
      const x = Math.floor(pos[0]), z = Math.floor(pos[2]);
      let y = Math.floor(pos[1] + 0.05);
      if (w.get(x, y, z) !== B.WATER) continue;
      while (w.get(x, y + 1, z) === B.WATER) y++;
      pos[1] = y + 1.01;
      if (a.body && a.body.vel) a.body.vel = [0, 0, 0];
    }
  }
  // ───── 0.23: 경매장 문 위 작은 간판 — 경매 중인 동물 수와 다음 마감까지 남은 시간 ─────
  aucSignTick(dt) {
    this.aucSignT = (this.aucSignT || 0) - dt;
    if (this.aucSignT > 0) return;
    this.aucSignT = 1;
    const a = this.village.pos.auction, ok = this.village.built.auction && a && this.world.get(...a) === B.AUCTION;
    let lines = null;
    if (ok) {
      const open = this.auction.open().filter((l) => l.src !== 'mine'), mine = this.auction.open().filter((l) => l.src === 'mine');
      const next = Math.min(...this.auction.open().map((l) => l.end));
      const h = ((next - this.time) / TIME.DAY) * 24;
      lines = open.length || mine.length
        ? [`🎩 경매장 · 경매 중 ${open.length}마리`, !isFinite(h) ? '' : h < 1 ? '⏰ 곧 마감!' : `⏰ 다음 마감까지 약 ${Math.round(h)}시간`].filter(Boolean)
        : ['🎩 경매장', '새 경매는 아침 6시에 열려요'];
    }
    const key = lines ? lines.join('|') + a.join(',') : '';
    if (key === this.aucSignKey) return;
    this.aucSignKey = key;
    if (this.aucSign) { this.scene.remove(this.aucSign); this.aucSign.material.map.dispose(); this.aucSign.material.dispose(); this.aucSign = null; }
    if (!lines) return;
    const s = isleLabel(lines);
    s.position.set(a[0] + 0.5, a[1] + 3.35, a[2] + 0.5);
    s.scale.multiplyScalar(1.15);
    this.scene.add(s);
    this.aucSign = s;
  }
  // ───── 0.22 얼음낚시: 얼음 구멍 (내 폰에서만 그린다. 하루가 지나면 다시 언다) ─────
  iceTop(c) { let [x, y, z] = c; while (this.world.get(x, y + 1, z) === B.WATER) y++; return [x, y, z]; }
  holeKey(c) { return c.join(','); }
  hasHole(c) { const t = this.iceHoles && this.iceHoles.get(this.holeKey(c)); return t != null && t > this.time; }
  drillHole(c) {
    if (!this.iceHoles) this.iceHoles = new Map();
    this.iceHoles.set(this.holeKey(c), this.time + FISHING.HOLE_DAYS * TIME.DAY);
    if (!this.holeGroup) { this.holeGroup = new THREE.Group(); this.scene.add(this.holeGroup); }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.34, 16), new THREE.MeshBasicMaterial({ color: 0x1a3a66 }));
    const rim = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.42, 16), new THREE.MeshBasicMaterial({ color: 0xf4faff }));
    for (const m of [disc, rim]) { m.rotation.x = -Math.PI / 2; m.position.set(c[0] + 0.5, c[1] + 1.006, c[2] + 0.5); m.userData.key = this.holeKey(c); this.holeGroup.add(m); }
    this.fx.burst(c[0] + 0.5, c[1] + 1.05, c[2] + 0.5, 0xe8f4ff, 12);
  }
  clearHoles() {
    if (this.iceHoles) this.iceHoles.clear();
    if (this.holeGroup) for (const m of [...this.holeGroup.children]) { this.holeGroup.remove(m); m.geometry.dispose(); }
  }
  holeTick() {
    if (!this.iceHoles || !this.iceHoles.size) return;
    for (const [k, t] of this.iceHoles) if (t <= this.time) {
      this.iceHoles.delete(k);
      for (const m of [...this.holeGroup.children]) if (m.userData.key === k) { this.holeGroup.remove(m); m.geometry.dispose(); }
    }
  }
  // 방장: 낚기 (참가자는 RPC). 낚싯대를 들고 물 가까이에 있는지 살핀다
  catchFish(pos, sel) {
    const P = this.actor || this.me;
    if (Number.isInteger(sel) && sel >= 0 && sel < HOTBAR) P.inv.sel = sel;
    if (this.heldOf(P) !== 'fishing_rod' || !Array.isArray(pos)) return { ok: false };
    const [x, y, z] = pos;
    if (this.world.get(x, y, z) !== B.WATER) return { ok: false };
    const b = this.actorBody().pos;
    if (Math.hypot(x + 0.5 - b[0], z + 0.5 - b[2]) > FISHING.RANGE + 5 || Math.abs(y - b[1]) > 14) return { ok: false };
    if (P.fishAt != null && this.time >= P.fishAt && this.time - P.fishAt < FISHING.MIN_GAP) return { ok: false };
    P.fishAt = this.time;
    const f = fishRoll(this.r(), { night: this.isNight(), rain: !!this.weather.rain, buff: !!(P.buffs && P.buffs.fish > 0), season: this.season(), ice: !!BLOCKS[B.WATER].solid });
    this.give(f.id, 1);
    const log = this.stats.fishLog || (this.stats.fishLog = {});
    const first = !log[f.id];
    log[f.id] = (log[f.id] | 0) + 1;
    this.stats.fish = (this.stats.fish | 0) + 1;
    this.fx.water(x + 0.5, y + 0.4, z + 0.5);
    if (f.junk) { this.sound('splash'); this.toast(`${j(f.name, '이/가')} 걸려 올라왔어요… 물고기가 아니에요.`); }
    else {
      this.sound('fish');
      if (f.rare) this.fx.sparkle(x + 0.5, y + 1, z + 0.5, 16);
      this.toast(`${j(f.name, '을/를')} 낚았어요!${first ? ' 처음 낚은 물고기예요.' : ''}`, f.rare ? 'gold' : 'good', f.rare ? 5 : undefined);
    }
    this.ui.netRefresh();
    return { ok: true, id: f.id };
  }
  // 요리 먹기 (참가자는 RPC): 기운이 생긴다
  eat(sel) {
    const P = this.actor || this.me;
    if (Number.isInteger(sel) && sel >= 0 && sel < HOTBAR) P.inv.sel = sel;
    const held = this.inv.held, it = held && ITEMS[held.id];
    if (!it || it.kind !== 'dish') return { ok: false };
    if (!it.buff) { this.toast(`${j(it.name, '은/는')} 먹어도 기운이 생기지 않아요. 상점에서 팔면 비싸게 팔려요.`); this.sound('deny'); return { ok: false }; }
    this.inv.useHeld();
    P.buffs = addBuffs(P.buffs, it.buff);
    this.sound('heart'); this.swing();
    const list = Object.entries(it.buff).map(([k, s]) => `${BUFFS[k].name} ${gameDur(s)}`).join(' · ');
    this.toast(`${j(it.name, '을/를')} 먹었어요. 냠냠! ${list}`, 'good');
    this.ui.netRefresh();
    return { ok: true };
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
      if (baby.line) addToLine(this.village.lines, baby, this.boardDay()); // 0.27 가계도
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
const ANY_OF = { wool: WOOLS, fish: ANY_FISH };
// 기운 남은 시간을 초 단위로 (같이하기로 보낼 때 1초에 한 번만 바뀌게)
function roundBuffs(b) {
  const o = {};
  if (b) for (const k in b) if (b[k] > 0) o[k] = Math.ceil(b[k]);
  return o;
}
// 눈에서 바라보는 쪽으로 가다가 처음 만나는 물 (그 앞에 단단한 블록이 있으면 없음)
export function waterRay(world, o, d, max) {
  const n = Math.ceil(max / 0.1);
  for (let i = 1; i <= n; i++) {
    const x = Math.floor(o[0] + d[0] * i * 0.1), y = Math.floor(o[1] + d[1] * i * 0.1), z = Math.floor(o[2] + d[2] * i * 0.1);
    const id = world.get(x, y, z);
    if (id === B.WATER) return { x, y, z };
    if (id !== B.AIR && BLOCKS[id].shape !== 'cross') return null;
  }
  return null;
}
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
  if (PRODUCE[a.species].how === 'shear' && a.wool) pct = 1;
  if (PRODUCE[a.species].how === 'milk' && a.ready) pct = 1;
  return `<span>${lab} <span class="bar"><i style="width:${pct * 100}%;background:#6cb8f0"></i></span></span>`;
}

function cdist(id, p) {
  const [cx, cy, cz] = chunkXYZ(id);
  return Math.hypot(cx * CHUNK + 8 - p[0], cy * CHUNK + 8 - p[1], cz * CHUNK + 8 - p[2]);
}

// 0.11: 구름 정류장을 없앤다. 지어진 건물 블록을 치우고, 기부한 코인을 돌려준다(돌려줄 코인 수, 없었으면 null)
// 0.20: 상점·게시판이 모양 블록이 되면서 앞뒤가 생겼다. 방향을 정한 적이 없는 것은 spawn 쪽을 보게
export function faceVillage(world, spawn) {
  const b = world.blocks;
  for (let i = 0; i < b.length; i++) {
    if (b[i] !== B.SHIPBOX && b[i] !== B.BOARD) continue;
    const [x, y, z] = world.xyz(i);
    if (world.facingAt(x, y, z) !== null) continue;
    const dx = x + 0.5 - spawn[0], dz = z + 0.5 - spawn[2];
    const yaw = Math.atan2(-dx, -dz); // spawn에 선 사람이 블록을 보는 쪽
    world.setFacing(x, y, z, facingToward(BLOCKS[b[i]].decor, yaw));
  }
}
// 0.20: 방앗간을 없앤다 (사료·케이크는 가방 → 만들기). 기부한 코인은 돌려준다
export function removeMill(world, village) {
  const built = !!village.built.mill, gave = village.give.mill | 0;
  if (!built && !gave) return null;
  if (built) { const b = world.blocks; for (let i = 0; i < b.length; i++) if (b[i] === B.MILL) { const [x, y, z] = world.xyz(i); world.set(x, y, z, B.AIR); } }
  delete village.built.mill; delete village.give.mill; delete village.pos.mill;
  return gave;
}
export function removeStation(world, village) {
  const built = !!village.built.station, gave = village.give.station | 0;
  if (!built && !gave) return null;
  const p = village.pos.station;
  if (Array.isArray(p) && world.get(p[0], p[1], p[2]) === B.STATION) world.set(p[0], p[1], p[2], B.AIR);
  delete village.built.station; delete village.give.station; delete village.pos.station;
  return gave;
}

function readJSON(k) { try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : null; } catch { return null; } }
function writeJSON(k, o) { try { localStorage.setItem(k, JSON.stringify(o)); } catch { /* 무시 */ } }

// 0.23: 장식 모양이 차지하는 상자 (칸 가운데·바닥 기준, 칸 자신도 포함). 모양·방향마다 한 번 재어 둔다
const DECOR_BOX = new Map();
export function decorBox(kind, rot = 0) {
  const key = kind + ':' + (rot & 3);
  let bb = DECOR_BOX.get(key);
  if (!bb) {
    const m = decorModel(kind, rot & 3);
    m.root.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(m.root), s = 0.04; // 가장자리는 조금 안쪽으로
    bb = [Math.min(-0.5, b.min.x + s), 0, Math.min(-0.5, b.min.z + s), Math.max(0.5, b.max.x - s), Math.min(4, Math.max(1, b.max.y - s)), Math.max(0.5, b.max.z - s)];
    DECOR_BOX.set(key, bb);
  }
  return bb;
}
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
    if (id !== B.AIR && (id !== B.WATER || BLOCKS[B.WATER].solid)) return { x, y, z, id, prev, t }; // 겨울 얼음은 눌린다
    // 0.23: 모양 블록(상점·풍차·나무·동상·문…)은 보이는 모습 전체가 눌린다: 빈 칸을 지날 때 둘레 모양의 상자와 맞춰 본다
    const tNext = Math.min(tx, ty, tz);
    let best = null;
    for (let dy = 0; dy <= 3; dy++) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      if (!dy && !dx && !dz) continue;
      const bx = x + dx, by = y - dy, bz = z + dz, bid = world.get(bx, by, bz), k = BLOCKS[bid] && BLOCKS[bid].decor;
      if (!k) continue;
      const bb = decorBox(k, decorFacing(world, bx, by, bz, k));
      const th = rayBox(o, d, bx + 0.5 + bb[0], by + bb[1], bz + 0.5 + bb[2], bx + 0.5 + bb[3], by + bb[4], bz + 0.5 + bb[5]);
      if (th !== null && th > 1e-3 && th <= tNext && th <= max && (!best || th < best.t)) best = { x: bx, y: by, z: bz, id: bid, prev: prev || [x, y, z], t: th };
    }
    if (best) return best;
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
