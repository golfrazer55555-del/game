// 화면 위 글자·게이지·카드 (DOM)
import { clamp } from './util.js';

const $ = (id) => document.getElementById(id);

export class UI {
  constructor() {
    this.el = {
      hud: $('hud'), clock: $('hud-clock'), title: $('hud-title'), timer: $('hud-timer'), meters: $('hud-meters'),
      hint: $('hud-hint'), caption: $('caption'), pops: $('pops'), stamp: $('stamp'), screen: $('screen'),
      lidT: document.querySelector('#lids .top'), lidB: document.querySelector('#lids .bot'), canvas: $('c'), fade: $('fade'),
      dark: $('dark'),
    };
    this.meterEls = new Map();
    this.capTimer = 0;
    this.keyHandlers = [];
    this.lastLid = -1; this.lastBlur = -1;
  }

  showHud(v) { this.el.hud.hidden = !v; }

  header(clock, title) { this.el.clock.textContent = clock; this.el.title.textContent = title; }

  timer(t) { this.el.timer.textContent = t.toFixed(1); }

  /** defs: [{id, label, kind:'bar'|'text', band:[a,b], color, icon}] */
  setMeters(defs) {
    this.el.meters.innerHTML = '';
    this.meterEls.clear();
    for (const d of defs) {
      const row = document.createElement('div');
      row.className = 'meter ' + (d.kind || 'bar');
      row.innerHTML = `<div class="m-label">${d.label}</div>` + (d.kind === 'text'
        ? `<div class="m-text"></div>`
        : `<div class="m-bar"><div class="m-band"></div><div class="m-fill"></div><div class="m-mark"></div></div>`);
      if (d.kind !== 'text') {
        const fill = row.querySelector('.m-fill');
        fill.style.background = d.color || '#ffb648';
        const band = row.querySelector('.m-band');
        if (d.band) { band.style.left = d.band[0] * 100 + '%'; band.style.width = (d.band[1] - d.band[0]) * 100 + '%'; } else band.remove();
        if (d.mark == null) row.querySelector('.m-mark').remove(); else row.querySelector('.m-mark').style.left = d.mark * 100 + '%';
      }
      this.el.meters.appendChild(row);
      this.meterEls.set(d.id, { row, fill: row.querySelector('.m-fill'), text: row.querySelector('.m-text'), def: d, last: null });
    }
  }

  meter(id, value, opts = {}) {
    const m = this.meterEls.get(id);
    if (!m) return;
    if (m.text) {
      if (m.last !== value) { m.text.textContent = value; m.last = value; }
    } else {
      const v = clamp(value, 0, 1);
      if (m.last === null || Math.abs(m.last - v) > 0.002) { m.fill.style.width = v * 100 + '%'; m.last = v; }
    }
    if (opts.warn !== undefined) m.row.classList.toggle('warn', !!opts.warn);
    if (opts.good !== undefined) m.row.classList.toggle('good', !!opts.good);
    if (opts.color) m.fill.style.background = opts.color;
  }

  hint(html) { this.el.hint.innerHTML = html || ''; this.el.hint.style.display = html ? '' : 'none'; }

  /** 속마음 자막 */
  caption(text, dur = 2.4) {
    const c = this.el.caption;
    c.textContent = text;
    c.classList.remove('show'); void c.offsetWidth; c.classList.add('show');
    this.capTimer = dur;
  }

  clearCaption() { this.el.caption.classList.remove('show'); this.capTimer = 0; }

  tick(dt) {
    if (this.capTimer > 0) { this.capTimer -= dt; if (this.capTimer <= 0) this.el.caption.classList.remove('show'); }
  }

  /** 만화 효과 글자 (화면 픽셀 좌표) */
  pop(text, x, y, { color = '#fff', size = 30, rot = null, dur = 1.0, cls = '' } = {}) {
    const p = document.createElement('div');
    p.className = 'pop ' + cls;
    p.textContent = text;
    const r = rot ?? (Math.random() * 24 - 12);
    p.style.cssText = `left:${x}px;top:${y}px;color:${color};font-size:${size}px;--r:${r}deg;animation-duration:${dur}s`;
    this.el.pops.appendChild(p);
    setTimeout(() => p.remove(), dur * 1000 + 50);
  }

  stamp(text, kind = 'fail') {
    const s = this.el.stamp;
    s.className = ''; s.textContent = text; void s.offsetWidth;
    s.className = 'show ' + kind;
  }
  clearStamp() { this.el.stamp.className = ''; }

  /** 눈꺼풀 (0 = 뜸, 1 = 감음) */
  lids(a, blur = 0) {
    a = clamp(a, 0, 1);
    if (Math.abs(a - this.lastLid) > 0.003) {
      const h = a * 52;
      this.el.lidT.style.transform = `translateY(${-100 + h * 1.0}%)`;
      this.el.lidB.style.transform = `translateY(${100 - h * 1.0}%)`;
      this.lastLid = a;
    }
    if (Math.abs(blur - this.lastBlur) > 0.05) {
      this.el.canvas.style.filter = blur > 0.05 ? `blur(${blur.toFixed(1)}px)` : '';
      this.lastBlur = blur;
    }
  }

  fade(a) { this.el.fade.style.opacity = clamp(a, 0, 1); }

  /** 모달 카드. buttons: [{label, cls, key, onClick}] */
  card(html, buttons = [], cls = '') {
    const s = this.el.screen;
    s.innerHTML = '';
    s.className = 'show';
    const card = document.createElement('div');
    card.className = 'card ' + cls;
    card.innerHTML = html;
    if (buttons.length) {
      const row = document.createElement('div');
      row.className = 'btn-row';
      for (const b of buttons) {
        const el = document.createElement('button');
        el.className = 'btn ' + (b.cls || '');
        el.innerHTML = b.label + (b.key ? `<kbd>${b.keyLabel || b.key}</kbd>` : '');
        el.addEventListener('click', (e) => { e.stopPropagation(); b.onClick(); });
        row.appendChild(el);
      }
      card.appendChild(row);
    }
    s.appendChild(card);
    this.keyHandlers = buttons.filter((b) => b.key);
    return card;
  }

  closeCard() { this.el.screen.className = ''; this.el.screen.innerHTML = ''; this.keyHandlers = []; }

  /** 카드에 걸린 단축키 처리 */
  handleKey(code) {
    for (const b of this.keyHandlers) {
      const keys = Array.isArray(b.code) ? b.code : [b.code || ('Key' + b.key)];
      if (keys.includes(code)) { b.onClick(); return true; }
    }
    return false;
  }
}
