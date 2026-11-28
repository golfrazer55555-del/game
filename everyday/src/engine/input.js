// 입력: PC는 마우스 위치(절대) + 버튼/키, 휴대폰은 화면을 끌어서 조준(상대 이동) + 화면 버튼
import * as THREE from 'three';
import { clamp } from './util.js';

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.aim = new THREE.Vector2(0, 0);        // -1..1 정규화 좌표
    this.aimDelta = new THREE.Vector2();        // 이번 프레임 이동량
    this.mode = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
    this.actions = new Map();                   // id → 상태
    this.keys = new Set();
    this.wheel = 0;
    this.enabled = false;                       // 플레이 중에만 true
    this.touchPointer = null;
    this.touchLast = null;
    this.onKey = null;                          // 전역 단축키 콜백
    this.onModeChange = null;
    this.layer = document.getElementById('touch');
    this.reticle = document.getElementById('reticle');
    this.reticleVisible = false;
    this.sensitivity = 1.7;

    addEventListener('pointermove', (e) => this._move(e), { passive: false });
    canvas.addEventListener('pointerdown', (e) => this._down(e));
    addEventListener('pointerup', (e) => this._up(e));
    addEventListener('pointercancel', (e) => this._up(e));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('wheel', (e) => { if (this.enabled) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    addEventListener('keydown', (e) => this._key(e, true));
    addEventListener('keyup', (e) => this._key(e, false));
    addEventListener('blur', () => this.releaseAll());
  }

  get isTouch() { return this.mode === 'touch'; }

  _setMode(m) {
    if (m === this.mode) return;
    this.mode = m;
    document.body.classList.toggle('touch', m === 'touch');
    this._buildButtons();
    if (this.onModeChange) this.onModeChange(m);
  }

  _move(e) {
    if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
      if (this.mode !== 'mouse' && e.pointerType === 'mouse' && (e.movementX || e.movementY)) this._setMode('mouse');
      if (this.mode !== 'mouse') return;
      const r = this.canvas.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 2 - 1, y = -((e.clientY - r.top) / r.height) * 2 + 1;
      this.aimDelta.x += x - this.aim.x; this.aimDelta.y += y - this.aim.y;
      this.aim.set(clamp(x, -1, 1), clamp(y, -1, 1));
    } else if (e.pointerType === 'touch' && e.pointerId === this.touchPointer) {
      e.preventDefault();
      const s = this.sensitivity / (Math.min(innerWidth, innerHeight) * 0.5);
      const dx = (e.clientX - this.touchLast.x) * s, dy = -(e.clientY - this.touchLast.y) * s;
      this.touchLast = { x: e.clientX, y: e.clientY };
      const ar = innerHeight / innerWidth;
      const nx = clamp(this.aim.x + dx * ar, -1, 1), ny = clamp(this.aim.y + dy, -1, 1);
      this.aimDelta.x += nx - this.aim.x; this.aimDelta.y += ny - this.aim.y;
      this.aim.set(nx, ny);
    }
  }

  _down(e) {
    if (e.pointerType === 'touch') {
      this._setMode('touch');
      if (this.touchPointer === null) { this.touchPointer = e.pointerId; this.touchLast = { x: e.clientX, y: e.clientY }; }
      return;
    }
    this._setMode('mouse');
    if (!this.enabled) return;
    for (const a of this.actions.values()) if (a.mouse === e.button) this._set(a, true);
  }

  _up(e) {
    if (e.pointerType === 'touch') { if (e.pointerId === this.touchPointer) this.touchPointer = null; return; }
    for (const a of this.actions.values()) if (a.mouse === e.button) this._set(a, false);
  }

  _key(e, down) {
    if (e.repeat) return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (down) this.keys.add(e.code); else this.keys.delete(e.code);
    if (down && this.onKey && this.onKey(e.code, e)) { e.preventDefault(); return; }
    if (!this.enabled) return;
    let used = false;
    for (const a of this.actions.values()) if (a.keys.includes(e.code)) { this._set(a, down); used = true; }
    if (used || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  }

  _set(a, down) {
    if (down && !a.down) { a.pressed = true; a.downAt = performance.now(); }
    if (!down && a.down) a.released = true;
    a.down = down;
    if (a.el) a.el.classList.toggle('on', down);
  }

  /** 스테이지마다 조작을 정한다. defs: [{id, label, keys, mouse, cls}] */
  bind(defs = []) {
    this.releaseAll();
    this.actions.clear();
    for (const d of defs) this.actions.set(d.id, { ...d, keys: d.keys || [], mouse: d.mouse ?? -1, down: false, pressed: false, released: false, el: null });
    this._buildButtons();
  }

  _buildButtons() {
    this.layer.innerHTML = '';
    if (this.mode !== 'touch') return;
    for (const a of this.actions.values()) {
      if (a.touch === false) continue;
      const b = document.createElement('button');
      b.className = 'tbtn ' + (a.cls || '');
      b.innerHTML = `<span>${a.label}</span>`;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); b.setPointerCapture(e.pointerId); if (this.enabled) this._set(a, true); });
      const up = (e) => { e.preventDefault(); this._set(a, false); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
      a.el = b;
      this.layer.appendChild(b);
    }
  }

  down(id) { const a = this.actions.get(id); return !!(a && a.down && this.enabled); }
  pressed(id) { const a = this.actions.get(id); return !!(a && a.pressed && this.enabled); }
  released(id) { const a = this.actions.get(id); return !!(a && a.released); }
  key(code) { return this.enabled && this.keys.has(code); }

  releaseAll() {
    for (const a of this.actions.values()) this._set(a, false);
    this.keys.clear();
  }

  resetAim(x = 0, y = 0) { this.aim.set(x, y); this.aimDelta.set(0, 0); }

  showReticle(v) { this.reticleVisible = v; }

  endFrame() {
    for (const a of this.actions.values()) { a.pressed = false; a.released = false; }
    this.aimDelta.set(0, 0);
    this.wheel = 0;
    const show = this.reticleVisible && this.enabled && this.mode === 'touch';
    this.reticle.style.display = show ? 'block' : 'none';
    if (show) {
      this.reticle.style.transform = `translate(${((this.aim.x + 1) / 2) * innerWidth}px, ${((1 - this.aim.y) / 2) * innerHeight}px)`;
    }
  }
}
