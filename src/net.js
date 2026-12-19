// 🏝️ 같이하기 — 서버 없이 공개 WSS MQTT 중계로 방을 만든다.
//  · EMQX · HiveMQ 두 중계에 동시에 붙어 어느 쪽에 모여도 만난다.
//  · 같은 메시지가 두 번 도착하므로 (보낸이, 순번)으로 걸러 낸다.
//  · Node 테스트에서는 MemoryHub 를 transportFactory 로 넣어 루프백한다.

export const BROKERS = [
  { id: 'emqx', name: 'EMQX', url: 'wss://broker.emqx.io:8084/mqtt' },
  { id: 'hivemq', name: 'HiveMQ', url: 'wss://broker.hivemq.com:8884/mqtt' },
];

const TOPIC_PREFIX = 'fis2/';
const JOIN_WAIT_MS = 15000;
const JOIN_RETRY_MS = 1300;
const STATE_MS = 140;
const PEER_TIMEOUT_MS = 14000;
const MAX_PLAYERS = 8;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PUBLIC_ROOM = 'PUBLIC';

export function makePid() {
  let s = '';
  for (let i = 0; i < 8; i++) s += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  return s;
}
export function makeRoomCode() {
  let s = '';
  for (let i = 0; i < 4; i++) s += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  return s;
}
export function normalizeRoomCode(raw) {
  if (!raw) return '';
  let out = '';
  for (const ch of String(raw).toUpperCase()) if (CODE_ALPHABET.indexOf(ch) >= 0) out += ch;
  return out.slice(0, 6);
}
export function isValidRoomCode(code) {
  if (!code || code.length < 3 || code.length > 6) return false;
  for (const ch of code) if (CODE_ALPHABET.indexOf(ch) < 0) return false;
  return true;
}
export function inviteLink(code) {
  try { return `${location.origin}${location.pathname}?room=${encodeURIComponent(code)}`; } catch (e) { return code; }
}
const encodeMsg = (t, p) => JSON.stringify({ t, p: p === undefined ? null : p });
function decodeMsg(raw) {
  if (typeof raw !== 'string' || !raw || raw.length > 60000) return null;
  try {
    const o = JSON.parse(raw);
    if (!o || typeof o.t !== 'string') return null;
    return { t: o.t, p: o.p === undefined ? null : o.p, f: o.f, s: o.s };
  } catch (e) { return null; }
}

/* ─────────────────────────── MQTT (WSS) ─────────────────────────── */
function utf8Bytes(s) {
  const out = [];
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}
const mqttString = (s) => { const b = utf8Bytes(s); return [(b.length >> 8) & 255, b.length & 255].concat(b); };
function mqttLength(n) {
  const out = [];
  do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 0x80; out.push(d); } while (n > 0);
  return out;
}
const bytesOf = (arr) => new Uint8Array(arr);

export class RelayClient {
  constructor(url) {
    this.url = url; this.ws = null; this.buf = new Uint8Array(0); this.pid = 1;
    this.connected = false; this.onPublish = null; this.onClose = null; this._pingTimer = null;
  }
  connect(clientId, timeoutMs) {
    const self = this;
    return new Promise((resolve, reject) => {
      if (typeof WebSocket === 'undefined') { reject(new Error('이 브라우저는 WebSocket을 지원하지 않습니다')); return; }
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try { self.close(); } catch (e) { /* noop */ }
        reject(new Error('중계 서버 응답 없음'));
      }, timeoutMs || 9000);
      let ws;
      try { ws = new WebSocket(self.url, ['mqtt']); } catch (e) { clearTimeout(timer); reject(e); return; }
      self.ws = ws;
      ws.binaryType = 'arraybuffer';
      ws.onopen = () => {
        const body = mqttString('MQTT').concat([0x04, 0x02, 0x00, 0x3c]).concat(mqttString(clientId));
        ws.send(bytesOf([0x10].concat(mqttLength(body.length)).concat(body)));
      };
      ws.onerror = () => { if (settled) return; settled = true; clearTimeout(timer); reject(new Error('중계 서버 접속 실패')); };
      ws.onclose = () => {
        self.connected = false;
        if (self._pingTimer) { clearInterval(self._pingTimer); self._pingTimer = null; }
        if (!settled) { settled = true; clearTimeout(timer); reject(new Error('중계 서버가 연결을 닫았습니다')); return; }
        if (self.onClose) self.onClose();
      };
      ws.onmessage = (ev) => {
        let chunk;
        try { chunk = new Uint8Array(ev.data); } catch (e) { return; }
        const all = new Uint8Array(self.buf.length + chunk.length);
        all.set(self.buf); all.set(chunk, self.buf.length); self.buf = all;
        self.parse((type, payload) => {
          if (type === 2 && !settled) {
            settled = true; clearTimeout(timer);
            if (payload && payload.length >= 2 && payload[1] !== 0) { reject(new Error('중계 서버가 접속을 거부했습니다')); return; }
            self.connected = true;
            self.startPing();
            resolve(true);
          } else if (type === 3 && self.onPublish) {
            const m = self.decodePublish(payload);
            if (m) self.onPublish(m.topic, m.body);
          }
        });
      };
    });
  }
  parse(onPacket) {
    const b = this.buf; let i = 0;
    while (i < b.length) {
      const start = i;
      const type = b[i] >> 4; i++;
      let mult = 1, len = 0, d;
      do {
        if (i >= b.length) { this.buf = b.slice(start); return; }
        d = b[i++]; len += (d & 127) * mult; mult *= 128;
      } while (d & 128);
      if (i + len > b.length) { this.buf = b.slice(start); return; }
      const payload = b.slice(i, i + len); i += len;
      onPacket(type, payload);
    }
    this.buf = b.slice(i);
  }
  decodePublish(payload) {
    if (payload.length < 2) return null;
    const tl = (payload[0] << 8) | payload[1];
    if (2 + tl > payload.length) return null;
    let topic = '';
    for (let i = 0; i < tl; i++) topic += String.fromCharCode(payload[2 + i]);
    const bodyBytes = payload.subarray ? payload.subarray(2 + tl) : payload.slice(2 + tl);
    let body = '';
    if (typeof TextDecoder !== 'undefined') body = new TextDecoder('utf-8').decode(bodyBytes);
    else for (let j = 0; j < bodyBytes.length; j++) body += String.fromCharCode(bodyBytes[j]);
    return { topic, body };
  }
  startPing() {
    if (this._pingTimer) clearInterval(this._pingTimer);
    this._pingTimer = setInterval(() => { if (this.ws && this.ws.readyState === 1) this.ws.send(bytesOf([0xc0, 0x00])); }, 25000);
  }
  subscribe(topic) {
    if (!this.ws || this.ws.readyState !== 1) return;
    const id = this.pid++;
    const body = [(id >> 8) & 255, id & 255].concat(mqttString(topic)).concat([0x00]);
    this.ws.send(bytesOf([0x82].concat(mqttLength(body.length)).concat(body)));
  }
  publish(topic, text) {
    if (!this.ws || this.ws.readyState !== 1) return false;
    const body = mqttString(topic).concat(utf8Bytes(text));
    this.ws.send(bytesOf([0x30].concat(mqttLength(body.length)).concat(body)));
    return true;
  }
  close() {
    if (this._pingTimer) { clearInterval(this._pingTimer); this._pingTimer = null; }
    this.connected = false;
    if (this.ws) { try { this.ws.close(); } catch (e) { /* noop */ } this.ws = null; }
  }
}

/* ───────────────────── 테스트용 메모리 중계 ───────────────────── */
export class MemoryHub {
  constructor() { this.topics = new Map(); this.delay = 1; }
  create() { return new MemoryClient(this); }
  deliver(topic, text) {
    const set = this.topics.get(topic);
    if (!set) return;
    for (const c of [...set]) {
      if (!c.connected) continue;
      const copy = String(text);
      if (this.delay > 0) setTimeout(() => { if (c.connected) c._receive(topic, copy); }, this.delay);
      else c._receive(topic, copy);
    }
  }
}
export class MemoryClient {
  constructor(hub) { this.hub = hub; this.connected = false; this.topics = new Set(); this.onPublish = null; this.onClose = null; }
  async connect() { this.connected = true; return true; }
  subscribe(topic) {
    this.topics.add(topic);
    if (!this.hub.topics.has(topic)) this.hub.topics.set(topic, new Set());
    this.hub.topics.get(topic).add(this);
  }
  publish(topic, text) {
    if (!this.connected) return false;
    this.hub.deliver(topic, text);
    return true;
  }
  _receive(topic, text) { if (this.onPublish) this.onPublish(topic, text); }
  close() {
    this.connected = false;
    for (const t of this.topics) { const set = this.hub.topics.get(t); if (set) set.delete(this); }
    this.topics.clear();
    if (this.onClose) this.onClose();
  }
}

/* ─────────────────────────── 방(Net) ─────────────────────────── */
export class Net {
  constructor(opts = {}) {
    this.role = null;
    this.active = false;
    this.public = false;
    this.roomCode = '';
    this.pid = opts.pid || makePid();
    this.nick = '낚시꾼';
    this.hostPid = '';
    this.transports = [];
    this.peers = new Map();
    this.onStatus = opts.onStatus || (() => {});
    this.onPeers = opts.onPeers || (() => {});
    this.onJoined = opts.onJoined || (() => {});
    this.onError = opts.onError || (() => {});
    this.onOpEvent = opts.onOpEvent || (() => {});   // 운영자 이벤트 즉시 알림 (op-event)
    this.transportFactory = opts.transportFactory || ((url) => new RelayClient(url));
    this.local = null;
    this._seq = 0;
    this._seen = new Map();
    this._lastSend = 0;
    this._lastConnectTry = 0;
    this._welcome = null;
    this._joinRetry = null;
    this.error = null;
    this.stats = { sent: 0, recv: 0 };
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) return;
        if (!this._welcome) return;
        this._sendJoin();
      });
    }
  }

  get isHost() { return this.role === 'host'; }
  get isGuest() { return this.role === 'guest'; }
  get connected() { return this.transports.some((t) => t.connected); }
  get size() { return this.peers.size + (this.active ? 1 : 0); }
  _topic() { return TOPIC_PREFIX + this.roomCode + '/all'; }

  async _connectAll() {
    this.onStatus('같이하기 서버에 접속하는 중…');
    for (const t of this.transports) { try { t.close(); } catch (e) { /* noop */ } }
    this.transports = [];
    const attempts = BROKERS.map(async (b) => {
      const c = this.transportFactory(b.url);
      try {
        await c.connect('fs' + makePid() + Math.random().toString(36).slice(2, 6), 9000);
        return c;
      } catch (e) {
        try { c.close(); } catch (err) { /* noop */ }
        return null;
      }
    });
    const ok = (await Promise.all(attempts)).filter(Boolean);
    if (!ok.length) throw new Error('같이하기 서버에 접속하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    this.transports = ok;
    return ok;
  }

  _subscribeAll() {
    const topic = this._topic();
    for (const t of this.transports) {
      t.subscribe(topic);
      t.onPublish = (tp, body) => { if (tp === topic) this._dispatch(body); };
    }
  }

  async host(nick) {
    this.role = 'host';
    this.nick = (nick || '낚시꾼').slice(0, 10);
    this.roomCode = makeRoomCode();
    this.hostPid = this.pid;
    await this._connectAll();
    this._subscribeAll();
    this.active = true;
    this._emitPeers();
    return this.roomCode;
  }

  // 공용 광장 — 방 코드 없이 누구나 같은 섬에 모인다
  async joinPublic(nick) {
    this.role = 'guest';
    this.public = true;
    this.nick = (nick || '낚시꾼').slice(0, 10);
    this.roomCode = PUBLIC_ROOM;
    this.hostPid = '';
    this.onStatus('공용 광장에 접속하는 중…');
    await this._connectAll();
    this._subscribeAll();
    this.active = true;
    this._sendJoin();
    this._joinRetry = setInterval(() => { if (this.active) this._sendJoin(); }, 8000);
    this.onStatus('공용 광장에 들어왔어요 · 같은 곳에 있는 사람이 보입니다');
    this._emitPeers();
    return { roomCode: this.roomCode, players: [] };
  }

  async join(code, nick) {
    this.role = 'guest';
    this.nick = (nick || '낚시꾼').slice(0, 10);
    this.roomCode = normalizeRoomCode(code);
    if (!isValidRoomCode(this.roomCode)) throw new Error('방 코드를 확인해 주세요 (영문·숫자 4자리).');
    this.onStatus('방을 찾는 중…');
    await this._connectAll();
    this._subscribeAll();
    const welcome = new Promise((resolve, reject) => {
      this._welcome = { resolve, reject };
      setTimeout(() => {
        if (!this._welcome) return;
        this._welcome = null;
        this._clearJoinRetry();
        reject(new Error('방을 찾지 못했습니다. 방 코드와 방장이 같이하기를 켰는지 확인해 주세요.'));
      }, JOIN_WAIT_MS);
    });
    this._sendJoin();
    this._joinRetry = setInterval(() => { if (this._welcome) this._sendJoin(); }, JOIN_RETRY_MS);
    const data = await welcome;
    this._clearJoinRetry();
    this.active = true;
    this.hostPid = data.hostPid || '';
    return data;
  }

  _sendJoin() { this.send({ t: 'join', p: { pid: this.pid, nick: this.nick, opEv: this.local ? (this.local.opEv || null) : null } }); }
  _clearJoinRetry() { if (this._joinRetry) { clearInterval(this._joinRetry); this._joinRetry = null; } }

  _stamp(text) {
    this._seq += 1;
    return text.slice(0, -1) + ',"f":"' + this.pid + '","s":' + this._seq + '}';
  }
  _seenAlready(key) {
    const now = Date.now();
    const at = this._seen.get(key);
    if (at && now - at < 4000) return true;
    this._seen.set(key, now);
    if (this._seen.size > 400) for (const [k, t] of this._seen) if (now - t > 4000) this._seen.delete(k);
    return false;
  }

  send(msg) {
    if (!this.roomCode) return false;
    const text = this._stamp(encodeMsg(msg.t, msg.p));
    let sent = false;
    for (const t of this.transports) if (t.publish(this._topic(), text)) sent = true;
    if (sent) this.stats.sent++;
    return sent;
  }

  setLocal(state) { this.local = state; }

  tick(dt = 0) {
    if (!this.active) return;
    if (!this.connected) {
      const now = Date.now();
      if (now - this._lastConnectTry > 5000) {
        this._lastConnectTry = now;
        this._reconnect();
      }
      return;
    }
    const now = Date.now();
    if (this.local && now - this._lastSend > STATE_MS) {
      this._lastSend = now;
      this.send({ t: 'state', p: { pid: this.pid, nick: this.nick, ...this.local } });
    }
    let changed = false;
    for (const [pid, peer] of this.peers) {
      if (now - peer.lastAt > PEER_TIMEOUT_MS) { this.peers.delete(pid); changed = true; }
    }
    if (changed) this._emitPeers();
  }

  _reconnect() {
    const role = this.role;
    this.onStatus('연결이 끊겨 다시 연결하는 중…');
    this.transports = [];
    this._connectAll().then(() => {
      this._subscribeAll();
      if (role === 'guest') this._sendJoin();
      this.onStatus('다시 연결되었습니다');
    }).catch(() => this.onStatus('연결이 끊겼습니다 · 잠시 후 다시 시도합니다'));
  }

  _dispatch(raw) {
    const msg = decodeMsg(raw);
    if (!msg) return;
    if (msg.f !== undefined && msg.f === this.pid) return;
    if (msg.f !== undefined && msg.s !== undefined && this._seenAlready(msg.f + ':' + msg.s)) return;
    this.stats.recv++;
    const p = msg.p || {};

    if (msg.t === 'join') {
      if (!this.isHost || !p.pid || p.pid === this.pid) return;
      const isNew = !this.peers.has(p.pid);
      if (isNew && this.peers.size + 1 >= MAX_PLAYERS) {
        this.send({ t: 'full', p: { target: p.pid } });
        return;
      }
      if (isNew) {
        this.peers.set(p.pid, { pid: p.pid, nick: p.nick || '낚시꾼', state: null, lastAt: Date.now() });
        this._emitPeers();
      }
      this.send({
        t: 'welcome',
        p: {
          target: p.pid, hostPid: this.hostPid, roomCode: this.roomCode,
          players: [{ pid: this.pid, nick: this.nick, host: true }, ...[...this.peers.values()].filter((x) => x.pid !== p.pid).map((x) => ({ pid: x.pid, nick: x.nick }))],
          opEv: this.local ? (this.local.opEv || null) : null,   // 진행 중인 운영자 이벤트도 함께 안내
        },
      });
      // 새로 들어온 사람이 바로 상태(이벤트 포함)를 받을 수 있게 다음 tick에 상태를 즉시 보낸다
      this._lastSend = 0;
      return;
    }
    if (msg.t === 'welcome') {
      if (p.target && p.target !== this.pid) return;
      if (this._welcome) {
        const w = this._welcome;
        this._welcome = null;
        this._clearJoinRetry();
        w.resolve(p);
      }
      return;
    }
    if (msg.t === 'full') {
      if (p.target && p.target !== this.pid) return;
      this.error = '방이 가득 찼습니다.';
      if (this._welcome) {
        const w = this._welcome;
        this._welcome = null;
        this._clearJoinRetry();
        w.reject(new Error('방이 가득 찼습니다 (최대 8명).'));
      }
      return;
    }
    if (msg.t === 'state') {
      if (!p.pid || p.pid === this.pid) return;
      const old = this.peers.get(p.pid);
      this.peers.set(p.pid, {
        pid: p.pid, nick: p.nick || (old && old.nick) || '낚시꾼',
        state: p, lastAt: Date.now(),
      });
      // 처음 보는 상대에게는 내 상태(진행 중 이벤트 포함)도 바로 알려 준다
      if (!old) this._lastSend = 0;
      this._emitPeers();
      return;
    }
    if (msg.t === 'op-event') {
      // 운영자가 켜거나 끈 이벤트를 즉시 알린다 (지속 상태는 state.opEv 로도 계속 동기화된다)
      if (!p.pid || p.pid === this.pid) return;
      try { this.onOpEvent(p); } catch (e) { /* noop */ }
      return;
    }
    if (msg.t === 'bye') {
      if (p.pid && this.peers.delete(p.pid)) this._emitPeers();
    }
  }

  _emitPeers() {
    try { this.onPeers([...this.peers.values()].filter((p) => p.pid !== this.pid)); } catch (e) { /* noop */ }
  }

  stop(reason) {
    if (this.active) {
      try { this.send({ t: 'bye', p: { pid: this.pid, reason: reason || '' } }); } catch (e) { /* noop */ }
    }
    this.active = false;
    this._clearJoinRetry();
    this.peers.clear();
    if (this._welcome) {
      const w = this._welcome;
      this._welcome = null;
      try { w.reject(new Error('방 연결이 끊어졌습니다.')); } catch (e) { /* noop */ }
    }
    for (const t of this.transports) { try { t.close(); } catch (e) { /* noop */ } }
    this.transports = [];
    this.role = null;
    this.roomCode = '';
    this._emitPeers();
  }
}
