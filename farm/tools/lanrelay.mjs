// 개발용 같이하기 중계 (브라우저 시험용).
// 앱에서는 방장 폰이 직접 서버가 되지만(LanPlugin), 브라우저는 서버를 열 수 없어서
// 개발 서버가 앱 플러그인과 똑같이 흉내 낸다. 배포본(앱)에는 들어가지 않는다.
//
// 이벤트(서버 → 브라우저, SSE): hostJoin {peer, addr} · hostMsg {peer, data} · hostLeave {peer}
//                              clientMsg {data} · clientClose {reason}
const sessions = new Map();   // sid → { res, room?, client? }
const rooms = new Map();      // roomId → { sid, name, info, peers: Map(peer → sid), nextPeer }
let nextRoom = 1;

function emit(sid, ev) {
  const s = sessions.get(sid);
  if (s && s.res) s.res.write(`data: ${JSON.stringify(ev)}\n\n`);
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  });
}

function closeRoom(id, reason = 'host-stop') {
  const room = rooms.get(id);
  if (!room) return;
  rooms.delete(id);
  for (const [, csid] of room.peers) {
    const c = sessions.get(csid);
    if (c) c.client = null;
    emit(csid, { ev: 'clientClose', reason });
  }
}

function leaveRoom(sid, notify = true) {
  const s = sessions.get(sid);
  if (!s || !s.client) return;
  const room = rooms.get(s.client.room);
  s.client = null;
  if (!room) return;
  for (const [peer, csid] of room.peers) if (csid === sid) { room.peers.delete(peer); if (notify) emit(room.sid, { ev: 'hostLeave', peer }); }
}

function json(res, code, o) { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' }).end(JSON.stringify(o)); }

// 처리했으면 true
export async function lanRelay(req, res, url, lanAddr) {
  if (!url.pathname.startsWith('/lan/')) return false;
  const what = url.pathname.slice(5);
  const sid = url.searchParams.get('sid') || '';
  if (what === 'ping') { json(res, 200, { relay: true }); return true; }
  if (what === 'sse') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write(': hi\n\n');
    const old = sessions.get(sid);
    sessions.set(sid, { res, room: old && old.room, client: old && old.client });
    const ka = setInterval(() => res.write(': ka\n\n'), 15000);
    req.on('close', () => {
      clearInterval(ka);
      const s = sessions.get(sid);
      if (!s || s.res !== res) return;
      if (s.room) closeRoom(s.room, 'lost');
      leaveRoom(sid);
      sessions.delete(sid);
    });
    return true;
  }
  if (what === 'rooms') {
    json(res, 200, [...rooms].map(([id, r]) => ({ name: r.name, host: 'relay', port: id, players: r.peers.size, info: r.info })));
    return true;
  }
  const s = sessions.get(sid);
  if (!s) { json(res, 404, { error: '연결이 끊겼어요' }); return true; }
  const body = req.method === 'POST' ? await readBody(req) : '';
  if (what === 'host') {
    const o = JSON.parse(body || '{}');
    if (s.room) closeRoom(s.room);
    const id = nextRoom++;
    rooms.set(id, { sid, name: o.name || '', info: o.info || '', peers: new Map(), nextPeer: 1 });
    s.room = id;
    json(res, 200, { port: id, addresses: lanAddr ? [lanAddr] : [] });
    return true;
  }
  if (what === 'info') {
    const o = JSON.parse(body || '{}');
    const r = rooms.get(s.room);
    if (r) { if (o.name != null) r.name = o.name; if (o.info != null) r.info = o.info; }
    json(res, 200, {});
    return true;
  }
  if (what === 'stophost') { if (s.room) closeRoom(s.room); s.room = null; json(res, 200, {}); return true; }
  if (what === 'connect') {
    const o = JSON.parse(body || '{}');
    const r = rooms.get(+o.port);
    if (!r) { json(res, 404, { error: '방이 없어요' }); return true; }
    leaveRoom(sid);
    const peer = r.nextPeer++;
    r.peers.set(peer, sid);
    s.client = { room: +o.port, peer };
    emit(r.sid, { ev: 'hostJoin', peer, addr: req.socket.remoteAddress || '' });
    json(res, 200, {});
    return true;
  }
  if (what === 'disconnect') { leaveRoom(sid); json(res, 200, {}); return true; }
  // 메시지는 순서를 지키려고 브라우저가 묶어서 차례로 보낸다 (body: 메시지 배열)
  if (what === 'send') {
    const list = JSON.parse(body || '[]');
    if (s.client) {
      const r = rooms.get(s.client.room);
      if (r) for (const data of list) emit(r.sid, { ev: 'hostMsg', peer: s.client.peer, data });
    }
    json(res, 200, {});
    return true;
  }
  if (what === 'hostsend') {
    const list = JSON.parse(body || '[]');
    const r = rooms.get(s.room);
    if (r) {
      for (const m of list) {
        if (m.peer) { const csid = r.peers.get(m.peer); if (csid) emit(csid, { ev: 'clientMsg', data: m.data }); }
        else for (const [peer, csid] of r.peers) if (peer !== m.except) emit(csid, { ev: 'clientMsg', data: m.data });
      }
    }
    json(res, 200, {});
    return true;
  }
  if (what === 'kick') {
    const r = rooms.get(s.room);
    const peer = +url.searchParams.get('peer');
    const csid = r && r.peers.get(peer);
    if (csid) { r.peers.delete(peer); const c = sessions.get(csid); if (c) c.client = null; emit(csid, { ev: 'clientClose', reason: 'kick' }); emit(sid, { ev: 'hostLeave', peer }); }
    json(res, 200, {});
    return true;
  }
  json(res, 404, { error: 'unknown' });
  return true;
}
