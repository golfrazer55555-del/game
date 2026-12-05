// 화면 표시: HUD, 단축바, 창(가방·상점·도감·메뉴·도움말)
import { ITEMS, HOTBAR, SLOTS } from './items.js';
import { itemIcon } from './atlas.js';
import { PRICES, SHOP, RECIPES, TIME, ANIMAL } from './config.js';
import { SPECIES, TRAITS, allPhenotypes, stars, carriers, LOCI } from './genetics.js';
import { ISLANDS } from './terrain.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function starHTML(v) {
  const n = stars(v);
  return `<span class="stars">${'★'.repeat(n)}<span class="off">${'★'.repeat(5 - n)}</span></span>`;
}

function iconCanvas(id) {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  if (id) c.getContext('2d').drawImage(itemIcon(id), 0, 0);
  return c;
}

export function geneText(a) {
  const sp = SPECIES[a.species];
  const g = a.genes;
  const col = g.color.map((k) => sp.loci.color[k].n).join('/');
  const pat = g.pattern.map((k) => sp.loci.pattern[k].n || '민무늬').join('/');
  return `색 ${col} · 무늬 ${pat}`;
}

export function hiddenText(a) {
  const sp = SPECIES[a.species];
  const hid = carriers(a.species, a.genes).map((s) => { const [l, k] = s.split(':'); return sp.loci[l][k].n || '민무늬'; });
  return hid.length ? `숨은 유전자: ${hid.join(', ')}` : '';
}

export class UI {
  constructor(game) {
    this.g = game;
    this.el = {
      hud: $('hud'), clock: $('clock'), coins: $('coins'), quest: $('quest'), cross: $('cross'), target: $('target'), toasts: $('toasts'),
      banner: $('banner'), hotbar: $('hotbar'), hotName: $('hotbar-name'), held: $('held'), compass: $('compass-strip'),
      layer: $('sheet-layer'), title: $('sheet-title'), tabs: $('sheet-tabs'), body: $('sheet-body'), playHint: $('play-hint'),
      touch: $('touch-ui'), stick: $('stick'), knob: $('knob'), jumpBtn: $('b-jump'), sneakBtn: $('b-sneak'),
    };
    this.slots = [];
    for (let i = 0; i < HOTBAR; i++) {
      const b = document.createElement('button');
      b.className = 'slot';
      b.appendChild(iconCanvas(null));
      const n = document.createElement('span'); n.className = 'n'; b.appendChild(n);
      b.addEventListener('click', () => { this.g.selectSlot(i); });
      b.addEventListener('touchstart', (e) => { e.preventDefault(); this.g.selectSlot(i); }, { passive: false });
      this.el.hotbar.appendChild(b);
      this.slots.push(b);
    }
    this.heldCanvas = iconCanvas(null);
    this.el.held.appendChild(this.heldCanvas);
    this.hotSig = '';
    this.sheet = null;
    $('sheet-close').addEventListener('click', () => this.close());
    this.el.layer.addEventListener('click', (e) => { if (e.target === this.el.layer) this.close(); });
    $('b-bag').addEventListener('click', () => this.open('bag'));
    $('b-dex').addEventListener('click', () => this.open('dex'));
    $('b-menu').addEventListener('click', () => this.open('menu'));
    this.buildCompass();
    this.nameT = 0;
  }

  // ───── HUD ─────
  hotbar() {
    const inv = this.g.inv;
    const sig = inv.sel + '|' + inv.slots.slice(0, HOTBAR).map((s) => (s ? s.id + s.n : '-')).join(',');
    if (sig === this.hotSig) return;
    const prevSel = this.hotSig.split('|')[0];
    this.hotSig = sig;
    for (let i = 0; i < HOTBAR; i++) {
      const s = inv.slots[i], b = this.slots[i];
      const cv = b.firstChild, ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, 32, 32);
      if (s) ctx.drawImage(itemIcon(s.id), 0, 0);
      b.lastChild.textContent = s && s.n > 1 ? s.n : '';
      b.classList.toggle('sel', i === inv.sel);
    }
    const h = inv.held;
    const hc = this.heldCanvas.getContext('2d');
    hc.clearRect(0, 0, 32, 32);
    if (h) hc.drawImage(itemIcon(h.id), 0, 0);
    if (String(inv.sel) !== prevSel) {
      this.el.hotName.textContent = h ? ITEMS[h.id].name : '맨손';
      this.el.hotName.style.opacity = 1;
      this.nameT = 1.6;
    }
  }
  tick(dt) {
    if (this.nameT > 0) { this.nameT -= dt; if (this.nameT <= 0) this.el.hotName.style.opacity = 0; }
  }
  swing() {
    const h = this.el.held;
    h.classList.add('swing');
    clearTimeout(this.swingT);
    this.swingT = setTimeout(() => h.classList.remove('swing'), 110);
  }

  clock(time) {
    const day = Math.floor(time / TIME.DAY) + 1;
    const tod = (time / TIME.DAY) % 1;
    const mins = Math.floor(tod * 24 * 60);
    const hh = String(Math.floor(mins / 60)).padStart(2, '0'), mm = String(Math.floor(mins % 60 / 10) * 10).padStart(2, '0');
    const txt = `${day}일차 ${hh}:${mm}`;
    if (this.el.clock.textContent !== txt) this.el.clock.textContent = txt;
  }
  coins(n) {
    const t = String(n);
    if (this.el.coins.lastChild.textContent !== t) this.el.coins.lastChild.textContent = t;
  }
  quest(q, prog, flash) {
    const el = this.el.quest;
    if (!q) { el.querySelector('.qt').textContent = '모든 목표를 이뤘어요!'; el.querySelector('.qh').textContent = '자유롭게 목장을 꾸며 보세요.'; el.querySelector('.qbar i').style.width = '100%'; return; }
    el.querySelector('.qt').textContent = `목표: ${q.text} (${Math.min(prog, q.need)}/${q.need})`;
    el.querySelector('.qh').textContent = q.hint || '';
    el.querySelector('.qbar i').style.width = `${Math.min(100, (prog / q.need) * 100)}%`;
    if (flash) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
  }

  toast(msg, cls = '', time = 3.4) {
    const d = document.createElement('div');
    d.className = 'toast ' + cls;
    d.textContent = msg;
    this.el.toasts.appendChild(d);
    while (this.el.toasts.children.length > 4) this.el.toasts.firstChild.remove();
    setTimeout(() => d.remove(), time * 1000);
  }
  banner(title, sub = '') {
    const b = this.el.banner;
    b.innerHTML = `${esc(title)}${sub ? `<small>${esc(sub)}</small>` : ''}`;
    b.classList.add('show');
    clearTimeout(this.bannerT);
    this.bannerT = setTimeout(() => b.classList.remove('show'), 2200);
  }

  progress(p) {
    const c = this.el.cross;
    if (p > 0) { c.classList.add('prog'); c.style.setProperty('--p', Math.round(p * 100)); }
    else c.classList.remove('prog');
  }

  target(html) {
    const t = this.el.target;
    if (!html) { if (!t.hidden) t.hidden = true; return; }
    if (t.innerHTML !== html) t.innerHTML = html;
    t.hidden = false;
  }

  buildCompass() {
    const marks = [['북', 0, true], ['북동', 45], ['동', 90, true], ['남동', 135], ['남', 180, true], ['남서', 225], ['서', 270, true], ['북서', 315]];
    const items = [];
    for (const is of ISLANDS) {
      if (is.id === 'home' || is.id === 'step') continue;
      const ang = (Math.atan2(is.cx - 64, -(is.cz - 64)) * 180) / Math.PI;
      items.push([is.name, (ang + 360) % 360, false, true]);
    }
    let html = '';
    for (let rep = -1; rep <= 1; rep++) {
      for (const [n, a, big, isle] of [...marks, ...items]) html += `<span class="${big ? 'big' : ''}${isle ? ' isle' : ''}" style="left:${(a + rep * 360) * 2}px">${n}</span>`;
    }
    this.el.compass.innerHTML = html;
  }
  compass(yaw) {
    // 화면 정면 방위(도). yaw=0 → -z(북)
    let deg = ((-yaw * 180) / Math.PI) % 360;
    if (deg < 0) deg += 360;
    this.el.compass.style.transform = `translateX(${100 - deg * 2}px)`;
  }

  // ───── 창 ─────
  get isOpen() { return !!this.sheet; }
  open(kind, tab, data) {
    this.g.audio.play('click');
    const defs = {
      bag: { title: '가방', tabs: [['items', '물건'], ['craft', '만들기']] },
      shop: { title: '출하 상자', tabs: [['sell', '팔기'], ['animals', '동물 팔기'], ['buy', '사기']] },
      dex: { title: '도감', tabs: [['dex', '품종 도감'], ['mine', '내 동물']] },
      menu: { title: '메뉴', tabs: [['menu', '설정'], ['help', '도움말']] },
      help: { title: '도움말', tabs: [['help', '도움말']] },
      name: { title: '이름표', tabs: [['name', '이름 짓기']] },
    };
    const d = defs[kind];
    this.sheet = { kind, tab: tab || d.tabs[0][0], pick: -1, data };
    this.el.title.textContent = d.title;
    this.el.tabs.innerHTML = '';
    for (const [id, label] of d.tabs) {
      const b = document.createElement('button');
      b.textContent = label;
      b.addEventListener('click', () => { this.sheet.tab = id; this.render(); });
      b.dataset.tab = id;
      this.el.tabs.appendChild(b);
    }
    this.el.tabs.hidden = d.tabs.length < 2;
    this.el.layer.hidden = false;
    this.g.onSheet(true);
    this.render();
  }
  close() {
    if (!this.sheet) return;
    this.sheet = null;
    this.el.layer.hidden = true;
    this.g.onSheet(false);
  }
  refresh() { if (this.sheet) this.render(); }

  render() {
    const s = this.sheet;
    for (const b of this.el.tabs.children) b.classList.toggle('on', b.dataset.tab === s.tab);
    const body = this.el.body;
    body.innerHTML = '';
    const fn = { name: this.renderName, items: this.renderItems, craft: this.renderCraft, sell: this.renderSell, animals: this.renderAnimals, buy: this.renderBuy, dex: this.renderDex, mine: this.renderMine, menu: this.renderMenu, help: this.renderHelp }[s.tab];
    fn.call(this, body);
  }

  renderItems(body) {
    const inv = this.g.inv, s = this.sheet;
    const wrap = document.createElement('div');
    wrap.className = 'cols';
    const left = document.createElement('div');
    left.innerHTML = '<div class="dim">칸을 누르면 고르고, 다른 칸을 누르면 서로 바뀝니다. 맨 윗줄이 단축바예요.</div>';
    const grid = document.createElement('div');
    grid.className = 'grid';
    grid.style.marginTop = '6px';
    for (let i = 0; i < SLOTS; i++) {
      const it = inv.slots[i];
      const b = document.createElement('button');
      b.className = 'slot' + (i === s.pick ? ' pick' : '') + (i === inv.sel ? ' sel' : '');
      if (i === HOTBAR) b.style.marginTop = '0';
      b.appendChild(iconCanvas(it && it.id));
      const n = document.createElement('span'); n.className = 'n'; n.textContent = it && it.n > 1 ? it.n : ''; b.appendChild(n);
      b.addEventListener('click', () => {
        if (s.pick < 0) { s.pick = i; if (i < HOTBAR) inv.sel = i; }
        else { if (s.pick !== i) inv.swap(s.pick, i); s.pick = -1; }
        this.render();
      });
      grid.appendChild(b);
      if (i === HOTBAR - 1) { const sep = document.createElement('div'); sep.style.gridColumn = '1 / -1'; sep.style.height = '4px'; grid.appendChild(sep); }
    }
    left.appendChild(grid);
    const right = document.createElement('div');
    right.className = 'list';
    const p = s.pick >= 0 ? inv.slots[s.pick] : inv.held;
    if (p) {
      const it = ITEMS[p.id];
      const price = PRICES[p.id];
      right.innerHTML = `<div class="row"><span class="grow"><b>${esc(it.name)}</b> × ${p.n}<br><span class="dim">${esc(it.desc || describe(p.id))}</span>${price ? `<br><span class="coin"></span>${price}코인에 팔려요` : ''}</span></div>`;
      right.querySelector('.row').prepend(iconCanvas(p.id));
    } else right.innerHTML = '<div class="dim">빈 칸</div>';
    wrap.append(left, right);
    body.appendChild(wrap);
  }

  renderCraft(body) {
    const list = document.createElement('div');
    list.className = 'list two';
    for (const r of RECIPES) {
      const ok = Object.entries(r.need).every(([k, n]) => this.g.countNeed(k) >= n);
      const row = document.createElement('div');
      row.className = 'row';
      row.appendChild(iconCanvas(r.out));
      const need = Object.entries(r.need).map(([k, n]) => `${k === 'wool' ? '양털(아무 색)' : ITEMS[k].name} ${n}개 (가진 것 ${this.g.countNeed(k)})`).join(', ');
      row.insertAdjacentHTML('beforeend', `<span class="grow"><b>${ITEMS[r.out].name} ${r.n}개</b><br><span class="dim">${need}</span></span>`);
      const b = document.createElement('button');
      b.className = 'px-btn small green'; b.textContent = '만들기'; b.disabled = !ok;
      b.addEventListener('click', () => { this.g.craft(r); this.render(); });
      row.appendChild(b);
      list.appendChild(row);
    }
    body.appendChild(list);
  }

  renderSell(body) {
    const inv = this.g.inv;
    const ids = Object.keys(PRICES).filter((k) => inv.count(k) > 0);
    const list = document.createElement('div');
    list.className = 'list two';
    if (!ids.length) list.innerHTML = '<div class="dim wide">팔 물건이 없어요. 달걀·우유·양털·작물을 팔 수 있어요. 희귀한 색일수록 비싸요!</div>';
    else {
      const total = ids.reduce((s, k) => s + inv.count(k) * PRICES[k], 0);
      const all = document.createElement('button');
      all.className = 'px-btn primary wide'; all.innerHTML = `전부 팔기 (<span class="coin"></span>${total})`;
      all.addEventListener('click', () => { for (const k of ids) this.g.sell(k, inv.count(k)); this.render(); });
      list.appendChild(all);
    }
    for (const k of ids) {
      const n = inv.count(k);
      const row = document.createElement('div');
      row.className = 'row';
      row.appendChild(iconCanvas(k));
      row.insertAdjacentHTML('beforeend', `<span class="grow"><b>${ITEMS[k].name}</b> × ${n}<br><span class="dim">하나에 ${PRICES[k]}코인</span></span>`);
      const one = document.createElement('button');
      one.className = 'px-btn small'; one.textContent = '1개';
      one.addEventListener('click', () => { this.g.sell(k, 1); this.render(); });
      const b = document.createElement('button');
      b.className = 'px-btn small green'; b.innerHTML = `모두 <span class="coin"></span>${n * PRICES[k]}`;
      b.addEventListener('click', () => { this.g.sell(k, n); this.render(); });
      row.append(one, b);
      list.appendChild(row);
    }
    body.appendChild(list);
  }

  // 동물 팔기: 종류 거르기, 정렬, 여러 마리 골라 한 번에 팔기
  renderAnimals(body) {
    const g = this.g, an = g.animals, s = this.sheet;
    if (!s.sel) { s.sel = new Set(); s.af = 'all'; s.as = 'low'; }
    const mine = an.list.filter((a) => a.tamed);
    for (const id of [...s.sel]) if (!mine.some((a) => a.id === id)) s.sel.delete(id);
    const shown = mine.filter((a) => s.af === 'all' || a.species === s.af);
    const sorts = {
      low: (a, b) => an.score(a) - an.score(b) || an.price(a) - an.price(b),
      high: (a, b) => an.score(b) - an.score(a) || an.price(b) - an.price(a),
      price: (a, b) => an.price(b) - an.price(a),
      kind: (a, b) => a.species.localeCompare(b.species) || an.score(a) - an.score(b),
    };
    shown.sort(sorts[s.as]);

    const top = document.createElement('div');
    top.className = 'sticky';
    const cnt = (sp) => mine.filter((a) => sp === 'all' || a.species === sp).length;
    const fbtn = (sp, label) => `<button class="px-btn small${s.af === sp ? ' primary' : ''}" data-f="${sp}">${label} ${cnt(sp)}</button>`;
    top.innerHTML = `
      <div class="toolbar">${fbtn('all', '전체')}${fbtn('chicken', '닭')}${fbtn('sheep', '양')}${fbtn('cow', '소')}
        <select id="a-sort" class="px-select">
          <option value="low"${s.as === 'low' ? ' selected' : ''}>점수 낮은 순</option>
          <option value="high"${s.as === 'high' ? ' selected' : ''}>점수 높은 순</option>
          <option value="price"${s.as === 'price' ? ' selected' : ''}>비싼 순</option>
          <option value="kind"${s.as === 'kind' ? ' selected' : ''}>종류별</option>
        </select>
        <span class="dim push">목장 ${mine.length}/${ANIMAL.MAX}</span></div>
      <div class="toolbar"><button class="px-btn small" id="a-all">모두 선택</button><button class="px-btn small" id="a-none">해제</button>
        <b id="a-sum" class="push"></b><button class="px-btn small primary" id="a-sell">팔기</button></div>`;
    body.appendChild(top);

    const list = document.createElement('div');
    list.className = 'list two';
    list.innerHTML = shown.length ? `<div class="dim wide">'모두 선택'은 지금 보이는 동물 중 이름표를 단 동물과 희귀 동물을 빼고 골라요.</div>` : '<div class="dim wide">길들인 동물이 없어요.</div>';
    const sumEl = top.querySelector('#a-sum'), sellBtn = top.querySelector('#a-sell');
    const summary = () => {
      const sel = mine.filter((a) => s.sel.has(a.id));
      const total = sel.reduce((t, a) => t + an.price(a), 0);
      sumEl.innerHTML = `선택 ${sel.length}마리 · <span class="coin"></span>${total}`;
      sellBtn.disabled = !sel.length;
    };
    for (const a of shown) {
      const row = document.createElement('div');
      row.className = 'row pick-row' + (s.sel.has(a.id) ? ' on' : '');
      const t = Object.keys(TRAITS).map((k) => `${TRAITS[k].slice(0, 2)}${starHTML(a.genes[k])}`).join(' ');
      const tags = [a.age < 1 ? '새끼' : '', a.named ? '이름표' : '', a.ph.mutant ? '희귀' : '', a.follow ? '따라오는 중' : ''].filter(Boolean).join(' · ');
      row.innerHTML = `<span class="ck"></span><span class="grow"><b>${esc(a.name)}</b> · ${esc(a.ph.label)}${tags ? ` <span class="gl">(${tags})</span>` : ''}<br><span style="font-size:11px">${t}</span></span><span class="money"><span class="coin"></span>${an.price(a)}</span>`;
      row.addEventListener('click', () => {
        if (s.sel.has(a.id)) s.sel.delete(a.id); else s.sel.add(a.id);
        row.classList.toggle('on', s.sel.has(a.id));
        summary();
      });
      list.appendChild(row);
    }
    body.appendChild(list);
    summary();

    top.querySelectorAll('[data-f]').forEach((b) => b.addEventListener('click', () => { s.af = b.dataset.f; this.render(); }));
    top.querySelector('#a-sort').addEventListener('change', (e) => { s.as = e.target.value; this.render(); });
    top.querySelector('#a-all').addEventListener('click', () => { for (const a of shown) if (!a.named && !a.ph.mutant) s.sel.add(a.id); this.render(); });
    top.querySelector('#a-none').addEventListener('click', () => { s.sel.clear(); this.render(); });
    sellBtn.addEventListener('click', () => {
      const sel = mine.filter((a) => s.sel.has(a.id));
      if (!sel.length) return;
      const total = sel.reduce((t, a) => t + an.price(a), 0);
      const special = sel.filter((a) => a.named || a.ph.mutant).length;
      if (!confirm(`${sel.length}마리를 ${total}코인에 팔까요?${special ? `\n이름표·희귀 동물 ${special}마리가 들어 있어요.` : ''}\n판 동물은 되돌릴 수 없어요.`)) return;
      g.sellAnimals(sel);
      s.sel.clear();
      this.render();
    });
  }

  renderBuy(body) {
    const list = document.createElement('div');
    list.className = 'list two';
    list.innerHTML = `<div class="dim wide">가진 돈: <span class="coin"></span>${this.g.coins}</div>`;
    for (const e of SHOP) {
      const row = document.createElement('div');
      row.className = 'row';
      row.appendChild(iconCanvas(e.id));
      row.insertAdjacentHTML('beforeend', `<span class="grow"><b>${ITEMS[e.id].name} ${e.n}개</b><br><span class="dim">${esc(describe(e.id))}</span></span>`);
      const b = document.createElement('button');
      b.className = 'px-btn small primary'; b.innerHTML = `<span class="coin"></span>${e.price}`;
      b.disabled = this.g.coins < e.price;
      b.addEventListener('click', () => { this.g.buy(e); this.render(); });
      row.appendChild(b);
      list.appendChild(row);
    }
    body.appendChild(list);
  }

  renderDex(body) {
    const dex = this.g.dex;
    let total = 0, have = 0;
    for (const sp in SPECIES) {
      const all = allPhenotypes(sp);
      const got = dex[sp] || [];
      total += all.length; have += all.filter((p) => got.includes(p.key)).length;
      const h = document.createElement('h3');
      h.style.margin = '8px 0 4px';
      h.textContent = `${SPECIES[sp].name} (${all.filter((p) => got.includes(p.key)).length}/${all.length})`;
      body.appendChild(h);
      const grid = document.createElement('div');
      grid.className = 'dex-grid';
      for (const p of all) {
        const known = got.includes(p.key);
        const d = document.createElement('div');
        d.className = 'dex' + (known ? '' : ' no') + (p.mutant ? ' mut' : '');
        const sw = p.key[0] === 'R' ? 'linear-gradient(90deg,#f05454,#faa63c,#f6e04e,#5cc86e,#5a96f0,#aa6ee6)' : '#' + p.hex.toString(16).padStart(6, '0');
        d.innerHTML = `<i style="background:${known ? sw : '#555'}"></i><span>${known ? esc(p.label) : '???'}${p.mutant ? ' <span class="stars">★</span>' : ''}</span>`;
        grid.appendChild(d);
      }
      body.appendChild(grid);
    }
    body.insertAdjacentHTML('afterbegin', `<div class="dim">길들이거나 태어난 동물의 겉모습이 기록돼요. 모은 수: <b>${have}/${total}</b>. ★는 돌연변이로만 생기는 희귀 품종.</div>`);
  }

  renderMine(body) {
    const mine = this.g.animals.list.filter((a) => a.tamed);
    if (!mine.length) { body.innerHTML = '<div class="dim">아직 길들인 동물이 없어요.</div>'; return; }
    const list = document.createElement('div');
    list.className = 'list';
    list.innerHTML = `<div class="dim">목장 ${mine.length}/${ANIMAL.MAX}마리 · 유전자는 부모에게서 하나씩 물려받아요. 숨은 유전자끼리 만나면 겉으로 드러납니다. 필요 없는 동물은 출하 상자의 '동물 팔기'에서 팔 수 있어요.</div>`;
    for (const a of mine) {
      const row = document.createElement('div');
      row.className = 'row';
      const t = Object.keys(TRAITS).map((k) => `${TRAITS[k]} ${starHTML(a.genes[k])}`).join(' ');
      const hid = hiddenText(a);
      row.innerHTML = `<span class="grow"><b>${esc(a.name)}</b> · ${esc(a.ph.label)}${a.age < 1 ? ' (새끼)' : ''}<br>${t}<br><span class="dim">${esc(geneText(a))}${hid ? ' · ' + esc(hid) : ''}</span></span>`;
      const b = document.createElement('button');
      b.className = 'px-btn small'; b.textContent = a.follow ? '따라오는 중' : '기다리는 중';
      b.addEventListener('click', () => { this.g.animals.toggleFollow(a); this.render(); });
      row.appendChild(b);
      list.appendChild(row);
    }
    body.appendChild(list);
  }

  renderName(body) {
    const a = this.sheet.data && this.sheet.data.animal;
    if (!a) { this.close(); return; }
    body.innerHTML = `<div class="dim">${esc(a.ph.label)} 「${esc(a.name)}」에게 새 이름을 지어 주세요. (최대 10글자, 이름표 1개를 써요)</div>
      <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
        <input class="name-input" id="n-input" maxlength="10" value="${esc(a.name)}" autocomplete="off" enterkeyhint="done">
        <button class="px-btn primary" id="n-ok">이름 짓기</button>
      </div>`;
    const input = body.querySelector('#n-input');
    const ok = () => { if (this.g.rename(a, input.value)) this.close(); };
    body.querySelector('#n-ok').addEventListener('click', ok);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ok(); } });
    setTimeout(() => { input.focus(); input.select(); }, 50);
  }

  renderMenu(body) {
    const g = this.g;
    body.innerHTML = `
      <div class="setting"><span>시선 감도</span><input type="range" id="s-sens" min="0.3" max="2.5" step="0.1" value="${g.settings.sens}"><span id="s-sens-v">${g.settings.sens.toFixed(1)}</span></div>
      <div class="setting"><label><input type="checkbox" id="s-auto" ${g.settings.autoJump ? 'checked' : ''}> 자동 점프 (턱에 막히면 저절로 올라가기)</label></div>
      <div class="setting"><label><input type="checkbox" id="s-sound" ${g.settings.sound ? 'checked' : ''}> 소리</label></div>
      <div class="setting"><label><input type="checkbox" id="s-hq" ${g.settings.hq ? 'checked' : ''}> 선명한 화면 (느린 휴대폰에서는 끄세요)</label></div>
      <div class="menu-col" style="margin-top:12px">
        <button class="px-btn primary" id="m-resume">계속하기</button>
        <button class="px-btn" id="m-save">지금 저장하기</button>
        <button class="px-btn" id="m-title">처음 화면으로</button>
      </div>
      <div class="dim" style="margin-top:8px">게임은 30초마다, 그리고 앱을 내릴 때 저절로 저장돼요.</div>`;
    body.querySelector('#s-sens').addEventListener('input', (e) => { g.settings.sens = +e.target.value; body.querySelector('#s-sens-v').textContent = g.settings.sens.toFixed(1); g.applySettings(); });
    body.querySelector('#s-auto').addEventListener('change', (e) => { g.settings.autoJump = e.target.checked; g.applySettings(); });
    body.querySelector('#s-sound').addEventListener('change', (e) => { g.settings.sound = e.target.checked; g.applySettings(); });
    body.querySelector('#s-hq').addEventListener('change', (e) => { g.settings.hq = e.target.checked; g.applySettings(); });
    body.querySelector('#m-resume').addEventListener('click', () => this.close());
    body.querySelector('#m-save').addEventListener('click', () => { g.save(); this.toast('저장했어요.', 'good'); });
    body.querySelector('#m-title').addEventListener('click', () => { this.close(); g.toTitle(); });
  }

  renderHelp(body) {
    body.innerHTML = `<div class="help">
      <h3>조작</h3>
      <table>
        <tr><td><b>휴대폰</b></td><td>왼쪽 아래 끌기: 이동 · 오른쪽 끌기: 둘러보기<br>짧게 탭: 쓰기/놓기/먹이 주기 · 길게 누르기: 블록 캐기<br>▲: 점프 · 웅크리기: 가장자리에서 안 떨어짐</td></tr>
        <tr><td><b>PC</b></td><td>WASD: 이동 · 마우스: 둘러보기 · 스페이스: 점프 · Shift: 웅크리기<br>왼쪽 클릭(누르고 있기): 캐기 · 오른쪽 클릭: 쓰기/놓기<br>1~9, 휠: 단축바 · E: 가방 · G: 도감 · Esc: 메뉴</td></tr>
      </table>
      <h3>농사</h3>
      괭이로 풀밭을 갈고 → 씨앗을 심고 → 물뿌리개로 물을 줍니다. <b>젖은 밭에서만</b> 자라고, 하루가 지나면 말라요.<br>
      다 자란 작물(밀은 노랗게, 당근은 주황 뿌리, 클로버는 꽃)을 탭하면 거둡니다.
      <h3>동물</h3>
      야생 동물은 좋아하는 먹이로 길들여요: <b>닭 → 밀 씨앗 · 양 → 클로버 · 소 → 당근</b>.<br>
      먹이를 들고 있으면 동물이 따라와요. 길들인 동물을 맨손으로 탭하면 따라오기/기다리기가 바뀝니다.<br>
      다 큰 동물 두 마리를 배부르게 하면 ♥가 뜨고, 가까이 있으면 새끼가 태어나요.
      <h3>여물통 · 침대 · 이름표</h3>
      <b>여물통</b>(판자 5개로 만들기): 먹이를 들고 탭하면 한 묶음을 통째로 넣어요. 근처(12칸)의 길들인 동물이 배고프면 알아서 와서 먹어요. 여물통으로는 번식하지 않으니, 새끼를 원하면 직접 먹이를 주세요.<br>
      <b>침대</b>(판자 3 + 아무 색 양털 3): 밤(저녁 7시 이후)에 탭하면 아침까지 자요. 자는 동안에도 작물은 자라고 동물은 여물통에서 먹어요. 마지막으로 쓴 침대가 다시 시작하는 곳이 돼요.<br>
      <b>이름표</b>(상점): 길들인 동물에게 쓰면 원하는 이름을 지어 줄 수 있어요.<br>
      <b>동물 팔기</b>: 출하 상자의 '동물 팔기'에서 여러 마리를 골라 한 번에 팔 수 있어요. 값은 크기·생산량·온순함과 희귀한 색에 따라 달라요. 목장에는 길들인 동물을 ${ANIMAL.MAX}마리까지 키울 수 있어요.
      <h3>유전과 품종 개량</h3>
      동물마다 <b>색·무늬 유전자 두 개</b>와 <b>크기·생산량·온순함</b> 수치가 있어요. 새끼는 부모에게서 하나씩 물려받아요.<br>
      겉으로 안 보이는 <b>숨은 유전자</b>도 있어요. 숨은 황금 유전자를 가진 두 마리를 짝지으면 4마리 중 1마리꼴로 황금 동물이 태어나요.<br>
      먹이에 따라 새끼가 달라져요: <b>클로버</b> → 돌연변이가 잘 생김 · <b>당근</b> → 몸집이 커짐 · <b>밀</b> → 생산량이 늘어남.<br>
      생산량이 높을수록 알·우유·털이 많이, 자주 나와요. 희귀 색 생산물은 아주 비싸게 팔려요.
      <h3>섬</h3>
      고향섬 둘레에 <b>초원섬(동쪽, 양)</b>, <b>숲섬(북쪽, 소·야생 당근)</b>, <b>바위섬(남서쪽, 닭)</b>이 떠 있어요. 블록으로 다리를 놓아 건너가세요.<br>
      떨어져도 고향섬에서 다시 시작해요. 가진 물건은 그대로예요.
    </div>`;
  }
}

function describe(id) {
  const it = ITEMS[id];
  if (it.desc) return it.desc;
  if (it.kind === 'block') return '놓을 수 있는 블록';
  if (it.kind === 'seed') return '밭에 심을 수 있어요' + (it.food ? ' · 먹이로도 써요' : '');
  if (it.kind === 'food') return '동물 먹이';
  return '출하 상자에서 팔 수 있어요';
}
export { esc, LOCI };
