'use strict';
/* =========================================================================
 * 두부멘탈 — levels.js
 * 스테이지 데이터. MapBuilder로 그린다.
 *   #  벽/바닥        =  한쪽 발판(아래에서 뚫고 올라감)   ^ v < >  가시
 *   x  가짜 벽        ?  숨은 블록(닿으면 생김)           f  가짜 가시
 *   I  얼음           B/b 스펀지(튕김)                    *  고추(대시 충전)
 *   U/D 중력 위/아래  ~ 무너지는 블록  C 체크포인트  G 골  P 시작
 * 좌표는 전부 타일 단위(1칸 = 16px).
 * check: tools/check.mjs 가 자동 탐색할 때 쓰는 설정
 * ========================================================================= */
(function () {
  const { MapBuilder, TS, VW, VH } = globalThis.DUBU_WORLD;

  const walls = (m) => { m.fill(0, 0, 0, m.h - 1, '#'); m.fill(m.w - 1, 0, m.w - 1, m.h - 1, '#'); };
  const at = (x) => ({ x, y: 0, w: 1, h: 99 });   // 세로 줄 트리거

  /* ---------------- 1-1 친절한 튜토리얼 ---------------- */
  const tut = {
    id: 'tut', num: '1-1', name: '친절한 튜토리얼', sub: '진짜 친절함. 믿으세요.',
    theme: 'kitchen', music: 'kitchen',
    intro: '튜토리얼입니다. 걱정 마세요. 이 게임은 아주아주 친절합니다.',
    clear: '튜토리얼 통과. 축하해요. 이제 진짜 시작이에요.',
    build() {
      const m = new MapBuilder(84, 17);
      walls(m);
      m.fill(1, 14, 12, 16, '#');
      m.put(3, 13, 'P');
      m.ent('sign', { x: 5, y: 13, text: '←→ 이동 · Z 점프 (꾹 누르면 더 높이)', mtext: '◀▶ 이동 · 점프 버튼 (꾹 누르면 더 높이)' });
      m.fill(8, 12, 10, 13, '#');
      m.fill(16, 14, 23, 16, '#');
      m.ent('sign', { x: 17, y: 13, text: 'X 대시! 방향키랑 같이 누르면 그쪽으로 슝 (공중에서 1번)', mtext: '대시 버튼! 방향이랑 같이 누르면 그쪽으로 슝 (공중 1번)' });
      m.fill(30, 14, 82, 16, '#');
      m.ent('sign', { x: 32, y: 13, text: '이 구간에는 함정이 없습니다 ^^ 진짜임' });
      m.ent('collapse', { x: 35, y: 14, tw: 5, th: 2, spikes: true, trig: [35, 4, 1, 10], delay: 0.1, say: '함정 없다고 한 건 표지판이에요. 저 아니에요.' });
      m.ent('sign', { x: 43, y: 13, text: '★ 골인 지점 ★' });
      m.ent('runpot', { x: 47, y: 13, near: 4, speed: 150, path: [[50, 13], [52, 9.6], [54.5, 9.6], [56, 13], [79, 13]], say: '앗, 찌개가 도망간다! 잡아!' });
      m.fill(52, 11, 53, 13, '#');
      m.fill(56, 0, 67, 2, '#');
      m.ent('dropper', { x: 58, y: 3, trig: [57, 61] });
      m.ent('dropper', { x: 63, y: 3, trig: [60, 66] });
      m.put(72, 13, '^');
      m.put(72, 11, '?');
      m.ent('sign', { x: 76, y: 13, text: '튜토리얼 끝. 다음부턴 안 친절함' });
      return m;
    },
    triggers: [
      { x: 56, y: 0, w: 1, h: 17, fn(L) { L.say('천장에 매달린 맷돌은 그냥 인테리어예요. 아마도.'); } },
    ],
  };

  /* ---------------- 1-2 가시는 정직하다 ---------------- */
  const spike = {
    id: 'spike', num: '1-2', name: '가시는 정직하다', sub: '표지판은 아니고.',
    theme: 'kitchen', music: 'kitchen',
    intro: '가시는 거짓말을 안 합니다. 표지판은… 글쎄요.',
    clear: '가시와 친해지셨군요. 가시도 당신을 좋아한대요.',
    build() {
      const m = new MapBuilder(96, 17);
      walls(m);
      m.fill(1, 14, 63, 16, '#');
      m.put(2, 13, 'P');
      m.fill(7, 13, 8, 13, '^');
      m.fill(12, 13, 14, 13, '^');
      m.fill(18, 12, 19, 13, '#');
      m.fill(20, 13, 23, 13, '^');
      m.ent('sign', { x: 26, y: 13, text: '이 가시는 가짜입니다' });
      m.fill(28, 13, 29, 13, '^');
      m.ent('sign', { x: 33, y: 13, text: '이 가시는 진짜입니다' });
      m.fill(35, 0, 43, 12, '#');
      m.fill(37, 13, 41, 13, 'f');
      for (let x = 47; x <= 51; x++) m.ent('popspike', { x, y: 13, n: 1, dist: 0.5, delay: 0.26, hold: 0.7 });
      m.put(55, 13, 'C');
      m.ent('sign', { x: 57, y: 13, text: '벽에 붙은 채로 점프 = 벽점프. 양쪽 벽을 왔다갔다!' });
      m.fill(59, 0, 60, 11, '#');
      m.fill(64, 4, 65, 16, '#');
      m.put(61, 7, '>'); m.put(63, 9, '<');
      m.fill(66, 4, 80, 5, '#');
      m.fill(70, 3, 71, 3, '^');
      m.put(70, 1, '?'); m.put(71, 1, '?');
      m.fill(81, 6, 82, 16, '#'); m.fill(83, 8, 84, 16, '#'); m.fill(85, 10, 86, 16, '#'); m.fill(87, 12, 88, 16, '#');
      m.fill(89, 14, 94, 16, '#');
      m.put(92, 13, 'G');
      return m;
    },
    triggers: [
      { x: 45, y: 0, w: 1, h: 17, fn(L) { if (!L.persist.flags.popHint) { L.persist.flags.popHint = 1; L.say('멈추지 마세요. 진심 어린 조언입니다.'); } } },
    ],
  };

  /* ---------------- 1-3 낙법 교실 ---------------- */
  const fall = {
    id: 'fall', num: '1-3', name: '낙법 교실', sub: '두부는 9칸에서 으깨집니다',
    theme: 'kitchen', music: 'kitchen',
    intro: '낙법 교실입니다. 두부는 연약해요. 마음도요.',
    clear: '낙법 수료. 이제 높은 데서 떨어져도… 아니 그래도 으깨져요.',
    build() {
      const m = new MapBuilder(32, 60);
      walls(m);
      // A: 걸어서 내려가기
      m.fill(1, 5, 9, 6, '#');
      m.put(2, 4, 'P');
      m.ent('sign', { x: 4, y: 4, text: '두부는 9칸 넘게 떨어지면 으깨집니다. 과학입니다.' });
      m.ent('sign', { x: 7, y: 4, text: '걸어서 내려가면 7칸. 점프하고 내려가면? 계산해 보세요' });
      m.fill(10, 12, 16, 13, '#');
      m.fill(1, 14, 15, 46, '#');
      // B: 벽 미끄럼 굴뚝
      m.fill(16, 14, 16, 31, '#');
      m.fill(23, 12, 24, 27, '#');
      m.fill(25, 0, 30, 27, '#');
      m.fill(17, 30, 24, 31, '#');
      m.ent('sign', { x: 14, y: 11, text: '벽 쪽을 꾹 누른 채 미끄러지면 낙하 거리 초기화!' });
      // C: 가시 굴뚝 (대시로 낙법)
      m.fill(16, 32, 24, 44, '#');
      m.fill(25, 47, 30, 48, '#');
      m.fill(25, 33, 25, 43, '>');
      m.fill(30, 31, 30, 46, '<');
      m.ent('sign', { x: 22, y: 29, text: '가시 벽엔 못 매달려요. 얼굴이 하얘지면 공중에서 대시!' });
      // D: 스펀지 징검다리
      m.fill(18, 47, 24, 48, '#');
      m.ent('sign', { x: 20, y: 46, text: '주방 스펀지는 푹신해서 아무리 높아도 OK' });
      m.fill(1, 57, 30, 59, '#');
      m.fill(3, 56, 24, 56, '^');
      m.fill(14, 56, 15, 56, 'B'); m.fill(9, 56, 10, 56, 'B'); m.fill(4, 56, 5, 56, 'B');
      m.fill(1, 50, 2, 56, '#');
      m.put(1, 49, 'G');
      return m;
    },
  };

  /* ---------------- 2-1 좌우반전의 날 ---------------- */
  const invert = {
    id: 'invert', num: '2-1', name: '좌우반전의 날', sub: '축하합니다! 당첨되셨습니다!',
    theme: 'kitchen', music: 'kitchen2',
    intro: '오늘은 아주 평범한 날입니다. 평범하게 가세요.',
    clear: '이벤트가 모두 종료되었습니다. 참여해 주셔서 감사합니다.',
    build() {
      const m = new MapBuilder(100, 17);
      walls(m);
      m.fill(1, 14, 98, 16, '#');
      m.put(2, 13, 'P');
      m.ent('sign', { x: 5, y: 13, text: '오늘은 아주 평범한 날입니다' });
      m.fill(15, 13, 16, 13, '^');
      m.fill(20, 13, 22, 13, '^');
      m.fill(26, 12, 27, 13, '#');
      m.fill(30, 14, 32, 16, '.');
      m.fill(42, 13, 44, 13, '^');
      m.fill(46, 11, 47, 13, '#');
      m.fill(53, 14, 56, 16, '.');
      m.fill(60, 12, 61, 13, '#');
      m.fill(62, 14, 67, 16, '.');
      m.put(70, 13, 'C');
      m.fill(76, 13, 77, 13, '^');
      m.fill(80, 14, 82, 16, '.');
      m.fill(85, 12, 86, 13, '#'); m.fill(87, 13, 89, 13, '^');
      m.put(92, 13, '^');
      m.put(97, 13, 'G');
      return m;
    },
    triggers: [
      Object.assign(at(10), { fn(L) { L.invert = true; L.banner('축하합니다!!', '좌우 반전 이벤트에 당첨되셨습니다!', 'gold'); L.emit('sfx', { name: 'fanfare' }); L.emit('status', {}); } }),
      Object.assign(at(36), { fn(L) { L.invert = false; L.banner('이벤트 종료!', '수고하셨습니다', 'mint'); L.emit('status', {}); } }),
      Object.assign(at(39), { fn(L) { L.invert = true; L.banner('…는 훼이크 ^^', '이벤트 연장 결정!', 'pink'); L.emit('sfx', { name: 'fanfare' }); L.emit('status', {}); } }),
      Object.assign(at(50), { fn(L) { L.invert = false; L.swap = true; L.banner('점프 ↔ 대시 체인지!', 'Z는 대시, X는 점프 (모바일은 버튼끼리)', 'blue'); L.emit('sfx', { name: 'fanfare' }); L.emit('status', {}); } }),
      Object.assign(at(73), { fn(L) { L.swap = false; L.mirror = true; L.banner('거울 모드 ON', '화면만 뒤집혔어요. 조작은 그대로예요 (정말로)', 'purple'); L.emit('sfx', { name: 'fanfare' }); L.emit('status', {}); } }),
      Object.assign(at(95), { fn(L) { L.mirror = false; L.banner('정상화 완료 ^^', '이제 평범하게 골인하세요', 'mint'); L.emit('status', {}); } }),
    ],
  };

  /* ---------------- 2-2 중력은 옵션 ---------------- */
  const grav = {
    id: 'grav', num: '2-2', name: '중력은 옵션', sub: '뉴턴 선생님 죄송합니다',
    theme: 'kitchen', music: 'kitchen2',
    intro: '화살표 기둥을 지나면 중력이 바뀝니다. 위로 떨어져도 으깨지니 조심하세요.',
    clear: '중력 정상화. 뉴턴 선생님이 안도하십니다.',
    build() {
      const m = new MapBuilder(112, 17);
      walls(m);
      m.fill(1, 0, 110, 4, '#');
      m.fill(1, 14, 110, 16, '#');
      m.put(2, 13, 'P');
      m.ent('sign', { x: 5, y: 13, text: '화살표 기둥 = 중력 반전. 천장이 바닥이 됩니다' });
      // 1) 천장 걷기
      m.fill(9, 5, 9, 13, 'U');
      m.fill(12, 14, 20, 16, '.');
      m.fill(15, 5, 16, 5, 'v');
      m.fill(23, 5, 23, 13, 'D');
      // 2) 바닥 가시 → 반쪽 기둥 (점프해서 닿기)
      m.fill(26, 13, 27, 13, '^');
      m.ent('sign', { x: 29, y: 13, text: '반쪽짜리 기둥은 점프해야 닿아요' });
      m.fill(32, 5, 32, 9, 'U');
      m.fill(34, 14, 46, 16, '.');
      m.fill(38, 0, 40, 4, '.');
      m.fill(48, 8, 48, 13, 'D');
      m.put(52, 13, 'C');
      // 3) 지그재그
      m.fill(55, 5, 55, 13, 'U');
      m.fill(58, 5, 60, 5, 'v');
      m.fill(62, 5, 62, 13, 'D');
      m.fill(63, 13, 66, 13, '^');
      m.fill(57, 13, 61, 13, '^');
      m.fill(68, 5, 68, 13, 'U');
      m.fill(71, 5, 74, 5, 'v');
      m.fill(70, 13, 76, 13, '^');
      m.fill(76, 5, 76, 13, 'D');
      // 4) 공중 반전: 구덩이 위에서 기둥을 지나 천장으로
      m.fill(81, 14, 91, 16, '.');
      m.fill(84, 5, 84, 13, 'U');
      m.fill(87, 5, 88, 5, 'v');
      m.fill(93, 5, 93, 13, 'D');
      m.ent('sign', { x: 79, y: 13, text: '이번 기둥은 구덩이 위에 있어요. 행운을 빕니다' });
      m.fill(98, 13, 99, 13, '^');
      m.put(107, 13, 'G');
      return m;
    },
  };

  /* ---------------- 2-3 로딩 중... ---------------- */
  // 로딩 퍼센트 곡선: [시간, 퍼센트]
  const LOAD_CURVE = [[0, 0], [3, 35], [6, 35], [8, 62], [9.6, 62], [10.4, 18], [13, 18], [21, 99]];
  function loadAt(t) {
    for (let i = 1; i < LOAD_CURVE.length; i++) {
      const a = LOAD_CURVE[i - 1], b = LOAD_CURVE[i];
      if (t <= b[0]) return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]);
    }
    return 99;
  }
  const load = {
    id: 'load', num: '2-3', name: '로딩 중...', sub: '99%에서 멈추는 건 국룰',
    theme: 'loading', music: 'loading',
    intro: '로딩 중입니다. 잠시만 기다려 주세요. 기다리다 죽어도 책임은 안 집니다.',
    clear: '로딩 완료! 근데 다음 스테이지도 로딩이 필요합니다. 농담이에요.',
    build() {
      const m = new MapBuilder(60, 17);
      walls(m);
      m.fill(1, 14, 6, 16, '#'); m.put(2, 13, 'P');
      m.fill(52, 14, 58, 16, '#');
      m.ent('bar', { x: 7, y: 14, tw: 45 });
      m.ent('spinner', { x: 18, y: 11, r: 30, n: 6, gapN: 2, speed: 2.2 });
      m.ent('spinner', { x: 30, y: 11, r: 30, n: 6, gapN: 2, speed: -2.6, phase: 1 });
      m.ent('spinner', { x: 42, y: 11, r: 30, n: 6, gapN: 2, speed: 3.0, phase: 2 });
      m.ent('tipplat', { x: 8, y: 11, tw: 7, text: '팁: 이 문장은 발판입니다' });
      m.ent('tipplat', { x: 19, y: 8, tw: 9, text: '팁: 가시를 밟으면 아픕니다', spikes: [6, 8] });
      m.ent('tipplat', { x: 32, y: 10, tw: 7, text: '팁: 이 팁은 곧 사라집니다', on: 2.4, off: 1.4 });
      m.ent('tipplat', { x: 42, y: 8, tw: 8, text: '팁: 로딩이 길면 모니터를 쓰다듬으세요', on: 2.2, off: 1.6, offset: 1.0 });
      m.ent('f5key', { x: 54, y: 13 });
      m.ent('goal', { x: 57, y: 13, locked: true });
      return m;
    },
    init(L) { L.loadPct = 0; L.barWarn = false; L.flags.f5 = false; },
    update(L, dt) {
      if (L.flags.f5) { L.loadPct = Math.min(100, L.loadPct + dt * 60); return; }
      const before = L.loadPct;
      L.loadPct = loadAt(L.time);
      L.barWarn = L.time > 8.6 && L.time < 10.4;
      if (before > 60 && L.loadPct < before - 0.5 && !L.flags.rev) { L.flags.rev = 1; L.banner('로딩 역주행!', '서버가 기분이 안 좋대요', 'red'); }
      if (L.loadPct >= 99 && !L.flags.stuck) { L.flags.stuck = 1; L.say('99%. 여기서 영원히 멈추는 게 국룰이죠. 오른쪽 끝에 뭔가 있는 것 같은데요?'); }
    },
    onF5(L) {
      L.banner('새로고침!', '로딩 100% 완료', 'mint');
      for (const e of L.ents) if (e.type === 'goal') e.locked = false;
    },
    check: { setup(L) { L.loadPct = 99; L.def = Object.assign({}, L.def, { update: null }); } },
  };

  /* ---------------- 3-1 응답 없음 ---------------- */
  const popup = {
    id: 'popup', num: '3-1', name: '응답 없음', sub: '두부.exe가 응답하지 않습니다',
    theme: 'desktop', music: 'desktop',
    intro: '두부OS에 오신 걸 환영합니다. 현재 모든 프로그램이 응답하지 않습니다.',
    clear: '모든 창을 닫았습니다. 컴퓨터를 끄셔도 좋습니다. 아니 끄지 마세요.',
    seed: 77,
    build() {
      const m = new MapBuilder(30, 36);
      walls(m);
      m.fill(1, 34, 28, 35, '#');
      m.put(3, 33, 'P');
      const ledges = [[31, 2, 8], [28, 11, 17], [25, 20, 26], [22, 11, 17], [19, 2, 8], [16, 11, 17], [13, 20, 26], [10, 11, 17], [7, 20, 26]];
      for (const [y, a, b] of ledges) m.fill(a, y, b, y, '=');
      m.fill(8, 4, 18, 4, '#');
      m.put(9, 3, 'G');
      m.ent('sign', { x: 6, y: 33, text: '팝업 창은 무겁습니다. 위를 보세요' });
      m.ent('popspawner', {
        delay: 1.0, life: 7, stopAbove: 7,
        seq: [[2, 6, 1.3], [12, 7, 1.2], [20, 7, 1.25, 1], [9, 6, 1.35], [3, 5, 1.1], [17, 8, 1.3], [11, 6, 1.2, 1], [21, 6, 1.15], [6, 7, 1.4], [14, 6, 1.05]],
      });
      m.ent('cursor', { x: 26, y: 20, active: false });
      return m;
    },
    triggers: [
      { x: 1, y: 0, w: 28, h: 21, fn(L) { const c = L.ents.find(e => e.type === 'cursor'); if (c) { c.active = true; c.cx = 26 * TS; c.cy = L.player.y - 80; } L.say('마우스 커서가 두부를 노립니다. 클릭당하면 휴지통행.', { prio: 2 }); } },
    ],
  };

  /* ---------------- 3-2 어둠의 냉장고 ---------------- */
  const fridge = {
    id: 'fridge', num: '3-2', name: '어둠의 냉장고', sub: '문 닫으면 불 꺼지는 거 맞아?',
    theme: 'fridge', music: 'fridge',
    intro: '냉장고 안입니다. 문이 가끔 열려요. 그때 잘 보세요.',
    clear: '냉장고 탈출. 다음엔 냉동실로 모실게요.',
    build() {
      const m = new MapBuilder(112, 17);
      walls(m);
      m.fill(1, 0, 110, 1, '#');
      m.fill(1, 14, 110, 16, '#');
      m.put(2, 13, 'P');
      m.ent('sign', { x: 4, y: 13, text: '얼음은 미끄럽습니다. 미리미리 멈추세요' });
      m.fill(6, 14, 14, 14, 'I');
      m.fill(15, 13, 16, 13, '^');
      // 선반
      m.fill(18, 13, 31, 13, '^');
      m.fill(18, 11, 22, 11, '=');
      m.fill(25, 8, 30, 8, '=');
      m.ent('icicle', { x: 20, y: 2 }); m.ent('icicle', { x: 27, y: 2 });
      m.fill(32, 9, 34, 13, '#');
      // 얼음 + 구덩이
      m.fill(35, 14, 52, 14, 'I');
      m.fill(38, 14, 40, 16, '.'); m.fill(45, 14, 47, 16, '.');
      // 고드름 복도
      m.fill(54, 2, 66, 9, '#');
      for (let x = 55; x <= 65; x += 2) m.ent('icicle', { x, y: 10, reach: 10 });
      m.put(68, 13, 'C');
      // 고추 대시 체인
      m.fill(71, 13, 90, 13, '^');
      m.put(75, 10, '*'); m.put(80, 10, '*'); m.put(85, 10, '*');
      m.ent('sign', { x: 69, y: 13, text: '고추 먹으면 대시 충전! (맵다)' });
      // 얼음 계단
      m.fill(93, 12, 95, 13, 'I'); m.fill(98, 10, 100, 13, 'I'); m.fill(103, 8, 105, 13, 'I');
      m.fill(96, 13, 97, 13, '^'); m.fill(101, 13, 102, 13, '^');
      m.put(108, 13, 'G');
      return m;
    },
    init(L) { L.dark = 1; },
    update(L) {
      // 3.6초마다 문이 0.55초 열린다
      const t = (L.time + 2.2) % 3.6;
      const open = t < 0.55;
      if (open && !L.flags.open) L.emit('sfx', { name: 'fridge' });
      L.flags.open = open;
      L.dark = open ? 0.08 : 1;
    },
  };

  /* ---------------- 3-3 그냥 어려움 ---------------- */
  const hard = {
    id: 'hard', num: '3-3', name: '그냥 어려움', sub: '기믹 없음. 그냥 어려움.',
    theme: 'night', music: 'hard',
    intro: '이번 스테이지는 기믹이 없습니다. 그냥 어렵습니다. 그게 기믹입니다.',
    clear: '이걸 깼어요? 진짜로? 영상 찍어 두셨어야 했는데.',
    seed: 9,
    build() {
      const m = new MapBuilder(124, 17);
      walls(m);
      m.fill(1, 14, 122, 16, '#');
      m.put(2, 13, 'P');
      // A: 가스불 4개
      for (let i = 0; i < 4; i++) m.ent('burner', { x: 13 + i * 4, y: 14, len: 3, on: 0.9, off: 1.3, offset: i * 0.5 });
      m.ent('sign', { x: 9, y: 13, text: '불은 뜨겁습니다' });
      // B: 도마 + 톱니
      m.fill(28, 14, 41, 16, '.');
      m.ent('mover', { path: [[29, 12], [36, 12]], tw: 3, speed: 55, pause: 0.25 });
      m.ent('saw', { orbit: [35, 7.5, 36, 2.4], r: 9 });
      m.ent('mover', { path: [[39, 13], [39, 9]], tw: 3, speed: 45, pause: 0.3 });
      m.put(44, 13, 'C');
      // C: 벽점프 굴뚝 + 톱니
      m.fill(47, 2, 47, 11, '#');
      m.fill(51, 5, 52, 16, '#');
      m.put(48, 8, '>');
      m.fill(53, 5, 62, 6, '#');
      m.fill(56, 4, 57, 4, '^');
      m.ent('saw', { path: [[59.5, 2.5], [59.5, 4.2]], speed: 40, r: 8 });
      m.fill(63, 5, 64, 11, '#');
      m.fill(64, 12, 64, 12, '<');
      // D: 고추 체인
      m.fill(67, 13, 88, 13, '^');
      m.put(71, 10, '*'); m.put(75, 9, '*'); m.put(79, 9, '*'); m.put(83, 9, '*'); m.put(87, 10, '*');
      m.put(91, 13, 'C');
      // E: 무너지는 다리
      m.fill(94, 14, 110, 16, '.');
      for (const x of [95, 96, 97, 100, 101, 104, 105, 106]) m.put(x, 12, '~');
      m.ent('saw', { path: [[98.5, 8], [98.5, 12.5]], speed: 70, r: 8 });
      m.ent('saw', { path: [[102.5, 12.5], [102.5, 8]], speed: 70, r: 8 });
      m.fill(109, 10, 110, 13, '#');
      m.ent('burner', { x: 113, y: 14, len: 3, on: 0.7, off: 1.0 });
      m.ent('burner', { x: 116, y: 14, len: 3, on: 0.7, off: 1.0, offset: 0.5 });
      m.put(120, 13, 'G');
      return m;
    },
    check: {
      // 움직이는 발판은 자동 탐색에서 양 끝 위치에 고정된 발판으로 바꿔 본다
      static: [[29, 12, 3], [36, 12, 3], [39, 9, 3], [39, 13, 3]],
    },
  };

  /* ---------------- 4-1 젓가락 대마왕 ---------------- */
  const boss = {
    id: 'boss', num: '4-1', name: '젓가락 대마왕', sub: '쇠젓가락 두 짝, 미혼',
    theme: 'stove', music: 'boss',
    intro: '보스입니다. 젓가락이 바닥에 꽂혀 있을 때, 빛나는 약점에 대시로 박치기하세요.',
    clear: '젓가락 대마왕 격파! 오늘부터 숟가락으로 드세요.',
    build() {
      const m = new MapBuilder(30, 17);
      walls(m);
      m.fill(1, 14, 28, 16, '#');
      m.fill(3, 10, 7, 10, '='); m.fill(22, 10, 26, 10, '=');
      m.put(14, 13, 'P');
      m.ent('boss', { x: 0, y: 0 });
      return m;
    },
    init(L) { L.forceCam = { x: 0, y: 0 }; },
    skipCheck: '보스는 움직임 패턴이라 자동 탐색 대상이 아님 (tools/check.mjs의 보스 시뮬레이션으로 따로 확인)',
  };

  /* ---------------- 4-2 엔딩 크레딧 ---------------- */
  const CREDITS = [
    ['기획', '두부'],
    ['프로그래밍', '두부 (손 없음)'],
    ['레벨 디자인', '악의'],
    ['가시 배치', '가시 본인', true],
    ['음악', '뽕짝 합성기 3000'],
    ['내레이션', 'K-두부봇'],
    ['팝업 연기', '팝업 창 일동'],
    ['특별 출연', '쇠젓가락 (부러짐)'],
    ['고증', '할머니 손맛'],
    ['품질 관리', '안 함', true],
    ['멘탈 관리', '실패'],
    ['테스트 플레이', '자동 탐색 로봇'],
    ['특별히 감사', '고생한 당신의 키보드'],
    ['그리고', '{deaths}번 으깨진 당신'],
    ['만든 이', 'Claude'],
  ];
  const CRED_X = [3, 10, 16, 9, 3, 11, 17, 10, 4, 12, 16, 9, 3, 10, 15];
  const credits = {
    id: 'credits', num: '4-2', name: '엔딩 크레딧', sub: '끝난 줄 알았지?',
    theme: 'credits', music: 'ending',
    intro: '축하합니다! 엔딩입니다! …근데 크레딧이 올라가네요? 떨어지지 마세요.',
    clear: '',
    build() {
      const H = 62;
      const m = new MapBuilder(30, H);
      walls(m);
      m.fill(1, H - 3, 28, H - 1, '#');
      m.put(14, H - 4, 'P');
      let y = H - 6;
      CREDITS.forEach((c, i) => {
        const text = c[0] + ' · ' + c[1];
        let tw = Math.max(5, Math.ceil(text.length * 0.55) + 1);
        if (c[2]) tw += 4;
        const x = Math.min(CRED_X[i % CRED_X.length], 28 - tw);
        m.ent('textplat', { x, y, tw, text, role: c[0], who: c[1], spikes: c[2] ? [tw - 3, tw - 1] : null });
        if (i === 7) m.put(x + 1, y - 1, 'C');
        y -= 3;
      });
      m.fill(8, y, 21, y, '#');
      m.ent('goal', { x: 14, y: y - 1, final: true });
      return m;
    },
    init(L) {
      L.camY = L.h * TS - VH;
      if (L.persist.cp >= 0) L.camY = Math.max(0, Math.min(L.camY, L.player.y - VH * 0.55));
      L.forceCam = { x: 0, y: L.camY };
      L.scrollT = 0;
    },
    update(L, dt) {
      if (L.staticOnly) return;
      L.scrollT += dt;
      const sp = L.scrollT < 2.5 ? 0 : 22;
      L.camY = Math.max(0, L.camY - sp * dt);
      L.forceCam = { x: 0, y: L.camY };
      const p = L.player;
      if (!p.dead && !L.won && p.y > L.camY + VH + 6) L.kill('credits');
    },
  };

  globalThis.DUBU_LEVELS = [tut, spike, fall, invert, grav, load, popup, fridge, hard, boss, credits];
  globalThis.DUBU_CREDITS = CREDITS;
})();
