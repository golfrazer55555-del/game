// 같이하기 연결 통로
// - 앱: 안드로이드 LanPlugin (방장 폰이 직접 작은 서버가 된다. 외부 서버 없음)
// - 브라우저: 개발 서버의 시험용 중계(tools/lanrelay.mjs). 배포한 웹에는 없다.
// 메시지는 객체로 주고받는다 (안에서 JSON 글자로 바꾼다).
import { Capacitor, registerPlugin } from '@capacitor/core';

const isNative = () => { try { return Capacitor.isNativePlatform(); } catch { return false; } };
let plugin = null;
const Lan = () => plugin || (plugin = registerPlugin('Lan'));

// 이벤트를 받을 곳 (방장 하나, 방 찾기 하나, 참가 하나)
const on = { hostJoin: null, hostMsg: null, hostLeave: null, found: null, clientMsg: null, clientClose: null };
const fire = (ev, e) => { const h = on[ev]; if (h) { try { h(e); } catch (err) { console.error(err); } } };
const parse = (s) => { try { return JSON.parse(s); } catch { return null; } };

// ───── 앱 ─────
let nativeListening = null;
function nativeListen() {
  if (!nativeListening) nativeListening = Promise.all(Object.keys(on).map((ev) => Lan().addListener(ev, (e) => fire(ev, e))));
  return nativeListening;
}

// ───── 브라우저 중계 ─────
let sid = null, sse = null;
function relayListen() {
  if (sse) return Promise.resolve();
  sid = Math.random().toString(36).slice(2) + Date.now().toString(36);
  sse = new EventSource(`/lan/sse?sid=${sid}`);
  sse.onmessage = (m) => { const e = parse(m.data); if (e) fire(e.ev, e); };
  return new Promise((resolve) => { sse.onopen = () => resolve(); setTimeout(resolve, 2000); });
}
async function post(path, body) {
  const r = await fetch(`/lan/${path}${path.includes('?') ? '&' : '?'}sid=${sid}`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body || {}) });
  const o = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(o.error || `HTTP ${r.status}`);
  return o;
}
// 순서가 섞이지 않게 한 번에 하나씩, 쌓인 것은 묶어서 보낸다
function queue(path) {
  let q = [], busy = false;
  const flush = async () => {
    if (busy || !q.length) return;
    busy = true;
    const batch = q; q = [];
    try { await post(path, JSON.stringify(batch)); } catch { /* 끊긴 뒤 */ }
    busy = false;
    flush();
  };
  return (m) => { q.push(m); flush(); };
}
const relayHostSend = queue('hostsend');
const relayClientSend = queue('send');

let findTimer = null;

export const lan = {
  mode: null, // 'app' | 'relay' | null(같이하기를 쓸 수 없음)

  async detect() {
    if (this.mode !== null) return this.mode;
    if (isNative()) return (this.mode = 'app');
    try {
      const r = await fetch('/lan/ping', { cache: 'no-store' });
      const o = r.ok ? await r.json() : null;
      this.mode = o && o.relay ? 'relay' : '';
    } catch { this.mode = ''; }
    return this.mode;
  },

  // 안드로이드 17부터 필요한 '근처 기기' 권한. 허락하면 true
  async permission() {
    if (this.mode !== 'app') return true;
    try { const r = await Lan().ensurePermission(); return !!(r && r.granted); } catch { return false; }
  },

  async addresses() {
    if (this.mode === 'app') { try { return (await Lan().localAddresses()).addresses || []; } catch { return []; } }
    return [];
  },

  // ───── 방장 ─────
  // h: { join(peer, addr), msg(peer, obj), leave(peer) }
  async host(name, info, h) {
    on.hostJoin = (e) => h.join(e.peer, e.addr);
    on.hostMsg = (e) => { const o = parse(e.data); if (o) h.msg(e.peer, o); };
    on.hostLeave = (e) => h.leave(e.peer);
    if (this.mode === 'app') { await nativeListen(); return Lan().startHost({ name, info }); }
    await relayListen();
    return post('host', { name, info });
  },
  setInfo(name, info) {
    if (this.mode === 'app') Lan().setHostInfo({ name, info }).catch(() => {});
    else if (sid) post('info', { name, info }).catch(() => {});
  },
  send(peer, obj) { this.sendText(peer, JSON.stringify(obj)); },
  sendText(peer, data) {
    if (this.mode === 'app') Lan().hostSend({ peer, data }).catch(() => {});
    else relayHostSend({ peer, data });
  },
  // except: 이 참가자에게는 보내지 않는다 (0이면 모두)
  broadcast(obj, except = 0) {
    const data = JSON.stringify(obj);
    if (this.mode === 'app') Lan().hostBroadcast({ data, except }).catch(() => {});
    else relayHostSend({ except, data });
  },
  kick(peer) {
    if (this.mode === 'app') Lan().kick({ peer }).catch(() => {});
    else post(`kick?peer=${peer}`).catch(() => {});
  },
  async stopHost() {
    on.hostJoin = on.hostMsg = on.hostLeave = null;
    if (this.mode === 'app') await Lan().stopHost().catch(() => {});
    else if (sid) await post('stophost').catch(() => {});
  },

  // ───── 방 찾기 ─────
  // found({ name, host, port, players, info }) 가 방송을 받을 때마다 불린다
  async find(found) {
    on.found = found;
    if (this.mode === 'app') { await nativeListen(); await Lan().startDiscovery(); return; }
    clearInterval(findTimer);
    const poll = async () => {
      try { for (const r of await (await fetch('/lan/rooms', { cache: 'no-store' })).json()) fire('found', r); } catch { /* 다음에 */ }
    };
    poll();
    findTimer = setInterval(poll, 1000);
  },
  async stopFind() {
    on.found = null;
    clearInterval(findTimer); findTimer = null;
    if (this.mode === 'app') await Lan().stopDiscovery().catch(() => {});
  },

  // ───── 참가 ─────
  // h: { msg(obj), close(reason) }
  async join(host, port, h) {
    on.clientMsg = (e) => { const o = parse(e.data); if (o) h.msg(o); };
    on.clientClose = (e) => h.close(e.reason || 'lost');
    if (this.mode === 'app') { await nativeListen(); await Lan().connect({ host, port }); return; }
    await relayListen();
    await post('connect', { port });
  },
  csend(obj) {
    const data = JSON.stringify(obj);
    if (this.mode === 'app') Lan().clientSend({ data }).catch(() => {});
    else relayClientSend(data);
  },
  async leave() {
    on.clientMsg = on.clientClose = null;
    if (this.mode === 'app') await Lan().disconnect().catch(() => {});
    else if (sid) await post('disconnect').catch(() => {});
  },
};
