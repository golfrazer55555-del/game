// 모든 스테이지의 공통 뼈대
import * as THREE from 'three';
import { fitFov, disposeScene } from './util.js';

const _v = new THREE.Vector3();

export class Stage {
  constructor(game) {
    this.game = game;
    this.input = game.input;
    this.audio = game.audio;
    this.ui = game.ui;
    this.scene = new THREE.Scene();
    this.scene.environment = game.envMap;
    this.scene.environmentIntensity = 0.5;
    this.baseFov = 45;
    this.camera = new THREE.PerspectiveCamera(this.baseFov, innerWidth / innerHeight, 0.03, 80);
    this.time = 0;          // 플레이 시간 (시작 후)
    this.clock = 0;         // 스테이지가 만들어진 뒤 전체 시간
    this.playing = false;
    this.over = false;
    this.result = null;
    this.loops = [];
    this.timers = [];
  }

  /** 스테이지 시계 기준으로 나중에 실행 (일시정지·슬로모션을 따른다) */
  after(delay, fn) { this.timers.push({ at: this.clock + delay, fn }); }

  /** 한 프레임: 예약 작업 → update */
  step(dt) {
    this.clock += dt;
    if (this.playing && !this.over) this.time += dt;
    if (this.timers.length) {
      const due = this.timers.filter((x) => x.at <= this.clock);
      if (due.length) { this.timers = this.timers.filter((x) => x.at > this.clock); due.forEach((x) => x.fn()); }
    }
    this.update(dt);
  }

  get meta() { return this.constructor.meta; }

  /** 오브젝트 만들기 (생성 직후 한 번) */
  build() {}
  /** 시작 버튼을 누른 순간 */
  begin() { this.playing = true; }
  /** 매 프레임. dt 는 초 */
  update() {}

  resize(aspect) { this.camera.aspect = aspect; fitFov(this.camera, this.baseFov); }

  dispose() {
    for (const l of this.loops) l.stop();
    disposeScene(this.scene);
  }

  loop(kind) { const l = this.audio.loop(kind); this.loops.push(l); return l; }

  win(result = {}) {
    if (this.over) return;
    this.over = true;
    this.game.onWin(this, result);
  }

  fail(reason, extra = {}) {
    if (this.over) return;
    this.over = true;
    this.game.onFail(this, reason, extra);
  }

  /** 3D 위치에 만화 글자 띄우기 */
  pop(pos, text, opts) {
    _v.copy(pos).project(this.camera);
    if (_v.z > 1) return;
    this.ui.pop(text, ((_v.x + 1) / 2) * innerWidth, ((1 - _v.y) / 2) * innerHeight, opts);
  }

  say(text, dur) { this.ui.caption(text, dur); }

  shake(a) { this.game.shake(a); }

  /** 화면 좌표(px) 로 */
  toScreen(pos, out = { x: 0, y: 0 }) {
    _v.copy(pos).project(this.camera);
    out.x = ((_v.x + 1) / 2) * innerWidth; out.y = ((1 - _v.y) / 2) * innerHeight;
    return out;
  }
}
