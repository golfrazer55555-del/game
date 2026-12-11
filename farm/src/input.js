// 입력: 키보드·마우스(포인터 잠금) + 터치(가상 조이스틱, 화면 끌기, 탭/길게 누르기)
export class Input {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.move = { x: 0, y: 0 };
    this.look = { dx: 0, dy: 0 };
    this.jump = false;
    this.sneak = false;
    this.breaking = false;
    this.useQueued = false;
    this.useHeld = false;
    this.wheel = 0;
    this.pinch = 0; // 두 손가락 벌린 거리(px, 벌리면 +)
    this.keys = new Set();
    this.locked = false;
    this.touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    this.sens = 1;
    this.enabled = false;
    this.onKey = null; // (code) => bool : 처리했으면 true
    this.sneakToggle = false;
    this.sneakHold = false; // 휴대폰: 웅크리기 단추를 켜고 끄는 대신 누르고 있는 동안만 (나는 농기계에서 내려가기)
    this.touchSneak = false;
    this.touchJump = false;
    // 달리기: PC는 W 두 번 빠르게(누르고 있는 동안) 또는 R로 켜고 끄기, 휴대폰은 달리기 단추
    this.run = false;
    this.runToggle = false;
    this.runHold = false;
    this.lastW = 0;
    this.bind(ui);
  }

  bind(ui) {
    const c = this.canvas;
    addEventListener('keydown', (e) => {
      // 글자 입력 칸에서는 게임 단축키를 쓰지 않는다 (Esc만 창 닫기)
      const tag = e.target && e.target.tagName;
      if ((tag === 'INPUT' || tag === 'TEXTAREA') && e.code !== 'Escape') return;
      if (e.repeat && !['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) return;
      if (this.onKey && this.onKey(e.code, e)) { e.preventDefault(); return; }
      if (!this.enabled) return;
      if (e.code === 'KeyW' && !e.repeat) { const now = performance.now(); if (now - this.lastW < 300) this.runHold = true; this.lastW = now; }
      if (e.code === 'KeyR' && !e.repeat) this.setRun(!this.runToggle);
      this.keys.add(e.code);
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); if (e.code === 'KeyW') this.runHold = false; });
    addEventListener('blur', () => { this.keys.clear(); this.breaking = false; this.useHeld = false; this.runHold = false; });

    c.addEventListener('mousedown', (e) => {
      if (this.touch && e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents) return;
      if (!this.enabled) return;
      if (!this.locked) { this.requestLock(); return; }
      if (e.button === 0) this.breaking = true;
      if (e.button === 2) { this.useQueued = true; this.useHeld = true; }
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.breaking = false; if (e.button === 2) this.useHeld = false; });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.look.dx += e.movementX * 0.0024 * this.sens;
      this.look.dy += e.movementY * 0.0024 * this.sens;
    });
    addEventListener('wheel', (e) => { if (this.locked) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === c;
      // 창을 닫자마자 다른 창을 열면 늦게 걸린 잠금이 창의 단추를 가로챈다: 입력을 안 받는 동안 걸리면 바로 푼다
      if (this.locked && !this.enabled) { document.exitPointerLock(); return; }
      if (!this.locked) { this.breaking = false; this.useHeld = false; this.keys.clear(); }
      if (this.onLockChange) this.onLockChange(this.locked);
    });

    // ── 터치 ──
    const stick = ui.stick, knob = ui.knob;
    let stickId = null, sx = 0, sy = 0;
    const looks = new Map(); // id → { x, y, t, moved, hold }
    const R = 56;
    c.addEventListener('touchstart', (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      this.touch = true;
      for (const t of e.changedTouches) {
        if (stickId === null && t.clientX < innerWidth * 0.38 && t.clientY > innerHeight * 0.35) {
          stickId = t.identifier; sx = t.clientX; sy = t.clientY;
          stick.style.left = sx + 'px'; stick.style.top = sy + 'px'; stick.hidden = false;
          knob.style.transform = 'translate(-50%, -50%)';
        } else {
          const o = { x: t.clientX, y: t.clientY, t: performance.now(), moved: 0, hold: null };
          o.hold = setTimeout(() => { if (o.moved < 14) { o.breaking = true; this.breaking = true; } }, 330);
          looks.set(t.identifier, o);
        }
      }
    }, { passive: false });
    // 0.22: 두 손가락 벌리기·오므리기 (농기계 시야 확대·축소)
    const spread = () => { const v = [...looks.values()]; return v.length >= 2 ? Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y) : 0; };
    c.addEventListener('touchmove', (e) => {
      e.preventDefault();
      const two = looks.size >= 2, d0 = two ? spread() : 0;
      for (const t of e.changedTouches) {
        if (t.identifier === stickId) {
          let dx = t.clientX - sx, dy = t.clientY - sy;
          const l = Math.hypot(dx, dy);
          if (l > R) { dx *= R / l; dy *= R / l; }
          this.move.x = dx / R; this.move.y = -dy / R;
          knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
        } else if (looks.has(t.identifier)) {
          const o = looks.get(t.identifier);
          const dx = t.clientX - o.x, dy = t.clientY - o.y;
          o.moved += Math.abs(dx) + Math.abs(dy);
          o.x = t.clientX; o.y = t.clientY;
          if (two) continue; // 두 손가락은 둘러보기 대신 확대·축소
          this.look.dx += dx * 0.0062 * this.sens;
          this.look.dy += dy * 0.0062 * this.sens;
        }
      }
      if (two) this.pinch += spread() - d0;
    }, { passive: false });
    const end = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === stickId) { stickId = null; this.move.x = 0; this.move.y = 0; stick.hidden = true; }
        else if (looks.has(t.identifier)) {
          const o = looks.get(t.identifier);
          clearTimeout(o.hold);
          if (o.breaking) this.breaking = [...looks.values()].some((v) => v !== o && v.breaking);
          else if (o.moved < 14 && performance.now() - o.t < 330) this.useQueued = true;
          looks.delete(t.identifier);
        }
      }
    };
    c.addEventListener('touchend', end);
    c.addEventListener('touchcancel', end);

    const hold = (el, on, off) => {
      el.addEventListener('touchstart', (e) => { e.preventDefault(); on(); }, { passive: false });
      el.addEventListener('touchend', (e) => { e.preventDefault(); off(); });
      el.addEventListener('mousedown', (e) => { e.preventDefault(); on(); });
      el.addEventListener('mouseup', off);
      el.addEventListener('mouseleave', off);
    };
    hold(ui.jumpBtn, () => { this.touchJump = true; }, () => { this.touchJump = false; });
    const tapSneak = () => { this.sneakToggle = !this.sneakToggle; ui.sneakBtn.classList.toggle('on', this.sneakToggle); };
    const holdSneak = (on) => { this.touchSneak = on; ui.sneakBtn.classList.toggle('on', on); };
    ui.sneakBtn.addEventListener('touchstart', (e) => { e.preventDefault(); if (this.sneakHold) holdSneak(true); else tapSneak(); }, { passive: false });
    ui.sneakBtn.addEventListener('touchend', (e) => { e.preventDefault(); if (this.touchSneak) holdSneak(false); });
    ui.sneakBtn.addEventListener('touchcancel', () => { if (this.touchSneak) holdSneak(false); });
    ui.sneakBtn.addEventListener('mousedown', () => { if (this.sneakHold) holdSneak(true); });
    ui.sneakBtn.addEventListener('mouseup', () => { if (this.touchSneak) holdSneak(false); });
    ui.sneakBtn.addEventListener('mouseleave', () => { if (this.touchSneak) holdSneak(false); });
    ui.sneakBtn.addEventListener('click', () => { if (!this.sneakHold) tapSneak(); });
    this.runBtn = ui.runBtn;
    ui.runBtn.addEventListener('touchstart', (e) => { e.preventDefault(); this.setRun(!this.runToggle); }, { passive: false });
    ui.runBtn.addEventListener('click', () => this.setRun(!this.runToggle));
  }
  setRun(on) { this.runToggle = !!on; if (this.runBtn) this.runBtn.classList.toggle('on', this.runToggle); }

  requestLock() {
    if (this.touch) return;
    try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch { /* 무시 */ }
  }

  // 한 프레임 입력 정리
  poll() {
    const k = this.keys;
    if (!this.touch || k.size) {
      let x = 0, y = 0;
      if (k.has('KeyW') || k.has('ArrowUp')) y += 1;
      if (k.has('KeyS') || k.has('ArrowDown')) y -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
      if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
      if (k.size || !this.touch) { this.move.x = x; this.move.y = y; }
    }
    this.jump = k.has('Space') || this.touchJump;
    this.sneak = k.has('ShiftLeft') || k.has('ShiftRight') || this.sneakToggle || this.touchSneak;
    this.run = (this.runHold || this.runToggle) && !this.sneak;
  }

  takeLook() { const l = { dx: this.look.dx, dy: this.look.dy }; this.look.dx = 0; this.look.dy = 0; return l; }
  takeUse() { const u = this.useQueued; this.useQueued = false; return u; }
  takeWheel() { const w = this.wheel; this.wheel = 0; return w; }
  takePinch() { const v = this.pinch; this.pinch = 0; return v; }
}
