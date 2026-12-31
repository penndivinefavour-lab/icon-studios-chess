/* ============================================================
   ICON CHESS — Online Multiplayer Client (Dual Transport)
   1. Direct P2P (WebRTC via PeerJS) — DEFAULT, zero backend needed,
      works out of the box on GitHub Pages & any static host.
   2. Optional Cloudflare Worker WebSocket — used automatically
      when a custom Server URL is configured in the Online lobby.
   Uses separate storage keys — NEVER touches icon_studios_chess_v2.
   ============================================================ */
(function (global) {
  'use strict';

  const SESSION_KEY = 'icon_studios_chess_online_session';
  const URL_KEY = 'icon_studios_chess_online_url';
  const PEER_PREFIX = 'icon-chess-';
  const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const ICE_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];

  function normalizeServerUrl(raw) {
    const s = String(raw || '').trim().replace(/\/+$/, '');
    if (!s) return '';
    if (/^https?:\/\//i.test(s)) return s;
    return `https://${s}`;
  }

  function toWsUrl(httpUrl, roomCode, token) {
    const base = httpUrl.replace(/^http/i, 'ws');
    return `${base}/api/rooms/${encodeURIComponent(roomCode)}/ws?token=${encodeURIComponent(token)}`;
  }

  function formatRoomCode(code) {
    const c = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    return c.length === 6 ? `${c.slice(0, 3)}-${c.slice(3)}` : c;
  }

  function rawRoomCode(code) {
    return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  }

  function generateRoomCode() {
    let out = '';
    const arr = typeof crypto !== 'undefined' && crypto.getRandomValues
      ? crypto.getRandomValues(new Uint8Array(6))
      : null;
    for (let i = 0; i < 6; i++) {
      const idx = arr ? arr[i] % ROOM_ALPHABET.length : Math.floor(Math.random() * ROOM_ALPHABET.length);
      out += ROOM_ALPHABET[idx];
    }
    return out;
  }

  function parseTimeControl(tc) {
    const raw = String(tc || '0').trim();
    if (!raw || raw === '0') return { baseMs: 0, incMs: 0 };
    const [b, inc] = raw.split('+');
    const baseSec = Math.max(0, parseInt(b, 10) || 0);
    const incSec = Math.max(0, parseInt(inc, 10) || 0);
    return { baseMs: baseSec * 1000, incMs: incSec * 1000 };
  }

  function opp(color) {
    return color === 'w' ? 'b' : 'w';
  }

  function hasMatingMaterial(board, color) {
    const mine = [];
    const oppPieces = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p || p.type === 'k') continue;
        const entry = { type: p.type, sqColor: (r + c) % 2 };
        if (p.color === color) mine.push(entry);
        else oppPieces.push(entry);
      }
    }
    if (mine.length === 0) return false;
    if (mine.some((p) => p.type === 'q' || p.type === 'r' || p.type === 'p')) return true;
    if (mine.length >= 2) {
      const allSameColorBishops = mine.every((p) => p.type === 'b' && p.sqColor === mine[0].sqColor);
      if (!allSameColorBishops) return true;
      return oppPieces.some(
        (p) => p.type === 'p' || p.type === 'n' || p.type === 'r' || p.type === 'q' ||
          (p.type === 'b' && p.sqColor !== mine[0].sqColor)
      );
    }
    if (mine[0].type === 'n') return oppPieces.some((p) => p.type !== 'k');
    if (mine[0].type === 'b') {
      return oppPieces.some((p) => p.type === 'n' || p.type === 'p' || (p.type === 'b' && p.sqColor !== mine[0].sqColor));
    }
    return false;
  }

  function evaluatePosition(engine) {
    const legal = engine.getLegalMoves(engine.turn);
    const check = engine.inCheck(engine.turn);
    if (legal.length === 0) {
      if (check) {
        const w = opp(engine.turn);
        return {
          over: true,
          type: 'checkmate',
          winner: w,
          reason: `Checkmate! ${w === 'w' ? 'White' : 'Black'} wins`,
          claimableDraw: null,
        };
      }
      return {
        over: true,
        type: 'stalemate',
        winner: null,
        reason: 'Draw by stalemate',
        claimableDraw: null,
      };
    }
    if (engine.isInsufficientMaterial()) {
      return {
        over: true,
        type: 'draw',
        winner: null,
        reason: 'Draw by insufficient material',
        claimableDraw: null,
      };
    }
    const key = engine.positionKey();
    const reps = engine.positionCounts.get(key) || 0;
    if (reps >= 5) {
      return {
        over: true,
        type: 'draw',
        winner: null,
        reason: 'Draw by fivefold repetition (FIDE Art. 9.6.1)',
        claimableDraw: null,
      };
    }
    if (engine.halfMove >= 150) {
      return {
        over: true,
        type: 'draw',
        winner: null,
        reason: 'Draw by 75-move rule (FIDE Art. 9.6.2)',
        claimableDraw: null,
      };
    }
    let claimableDraw = null;
    if (reps >= 3) claimableDraw = 'threefold';
    else if (engine.halfMove >= 100) claimableDraw = 'fifty';
    return { over: false, inCheck: check, turn: engine.turn, claimableDraw };
  }

  function resolveTimeout(board, flaggedColor) {
    const winner = opp(flaggedColor);
    if (!hasMatingMaterial(board, winner)) {
      return {
        over: true,
        type: 'draw',
        winner: null,
        reason: 'Draw on time — insufficient mating material (FIDE Art. 6.9)',
      };
    }
    return {
      over: true,
      type: 'timeout',
      winner,
      reason: `${winner === 'w' ? 'White' : 'Black'} wins on time`,
    };
  }

  class OnlineClient {
    constructor() {
      this.ws = null;
      this.peer = null;
      this.conn = null;
      this.p2pRoom = null; // host-authoritative state when hosting P2P
      this.p2pRole = null; // 'host' | 'guest' | null
      this.p2pClockTimer = null;

      this.session = this._loadSession();
      this.serverUrl = this._loadUrl();
      this.seq = 0;
      this.serverOffsetMs = 0;
      this.onEvent = null;
      this.intentionalClose = false;
      this.retryMs = 1000;
      this.retryTimer = null;
      this.pingTimer = null;
      this.connState = 'idle'; // 'idle' | 'connecting' | 'connected' | 'reconnecting'

      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible' && this.session && !this.intentionalClose) {
            if (this.getTransport() === 'ws' && (!this.ws || this.ws.readyState > 1)) {
              this._openSocket();
            }
          }
        });
      }
    }

    getTransport() {
      return this.serverUrl ? 'ws' : 'p2p';
    }

    _loadSession() {
      try {
        const raw = localStorage.getItem(SESSION_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (_) {
        return null;
      }
    }

    _saveSession(s) {
      this.session = s;
      try {
        if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
        else localStorage.removeItem(SESSION_KEY);
      } catch (_) {}
    }

    _loadUrl() {
      try {
        return normalizeServerUrl(localStorage.getItem(URL_KEY) || '');
      } catch (_) {
        return '';
      }
    }

    getServerUrl() {
      return this.serverUrl;
    }

    setServerUrl(url) {
      this.serverUrl = normalizeServerUrl(url);
      try {
        if (this.serverUrl) localStorage.setItem(URL_KEY, this.serverUrl);
        else localStorage.removeItem(URL_KEY);
      } catch (_) {}
      return this.serverUrl;
    }

    getSession() {
      return this.session;
    }

    clearSession() {
      this.disconnect();
      this._saveSession(null);
      this.seq = 0;
    }

    buildInviteUrl(code) {
      const clean = rawRoomCode(code);
      const u = new URL(global.location.href);
      u.searchParams.set('room', clean);
      u.hash = '';
      return u.toString();
    }

    _emit(type, payload = {}) {
      if (this.onEvent) this.onEvent({ type, ...payload });
    }

    async _post(path, body) {
      if (!this.serverUrl) {
        const err = new Error('NO_SERVER_URL');
        err.code = 'NO_SERVER_URL';
        throw err;
      }
      const res = await fetch(`${this.serverUrl}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(data.error || `HTTP_${res.status}`);
        err.code = data.error || `HTTP_${res.status}`;
        throw err;
      }
      return data;
    }

    // ---------- CREATE / JOIN ----------
    async createRoom({ displayName, colorPref, timeControl }) {
      const cleanName = String(displayName || 'Player').trim().slice(0, 20) || 'Player';
      if (this.getTransport() === 'ws') {
        const data = await this._post('/api/rooms', { displayName: cleanName, colorPref, timeControl });
        this._saveSession({
          transport: 'ws',
          roomCode: data.roomCode,
          color: data.color,
          seatToken: data.seatToken,
          timeControl: data.timeControl,
          displayName: cleanName,
          serverUrl: this.serverUrl,
        });
        this.seq = 0;
        return data;
      }
      return this._createP2PRoom({ displayName: cleanName, colorPref: colorPref || 'w', timeControl: timeControl || '300+3' });
    }

    async joinRoom({ roomCode, displayName }) {
      const clean = rawRoomCode(roomCode);
      if (clean.length !== 6) {
        const err = new Error('INVALID_CODE');
        err.code = 'INVALID_CODE';
        throw err;
      }
      const cleanName = String(displayName || 'Player').trim().slice(0, 20) || 'Player';
      if (this.getTransport() === 'ws') {
        const data = await this._post(`/api/rooms/${clean}/join`, { displayName: cleanName });
        this._saveSession({
          transport: 'ws',
          roomCode: data.roomCode,
          color: data.color,
          seatToken: data.seatToken,
          timeControl: data.timeControl,
          displayName: cleanName,
          serverUrl: this.serverUrl,
        });
        this.seq = 0;
        return data;
      }
      return this._joinP2PRoom({ roomCode: clean, displayName: cleanName });
    }

    connect(onEvent) {
      this.onEvent = onEvent || this.onEvent;
      this.intentionalClose = false;
      this.retryMs = 1000;
      if (this.session && this.session.transport === 'p2p') {
        if (this.p2pRole === 'host' && this.p2pRoom) {
          this.connState = 'connected';
          this._emit('conn', { state: 'connected' });
          this._emit('snapshot', this._hostSnapshotFor(this.p2pRoom.hostColor));
        } else if (this.p2pRole === 'guest' && this.conn && this.conn.open) {
          this.connState = 'connected';
          this._emit('conn', { state: 'connected' });
          if (this.p2pPendingSnapshot) {
            const snap = this.p2pPendingSnapshot;
            this.p2pPendingSnapshot = null;
            this._emit('snapshot', snap);
          }
        }
        return;
      }
      this._openSocket();
    }

    // ---------- P2P (WebRTC via PeerJS) ----------
    _ensurePeerJS() {
      if (typeof global.Peer !== 'function') {
        const err = new Error('PEERJS_MISSING');
        err.code = 'PEERJS_MISSING';
        throw err;
      }
    }

    _makePeer(id) {
      return new global.Peer(id, {
        debug: 0,
        config: { iceServers: ICE_SERVERS },
      });
    }

    _createP2PRoom({ displayName, colorPref, timeControl }) {
      this._ensurePeerJS();
      this.disconnect();
      this.intentionalClose = false;

      const hostColor = colorPref === 'b' ? 'b' : colorPref === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : 'w';
      const guestColor = opp(hostColor);
      const tc = parseTimeControl(timeControl);

      const attempt = (triesLeft) => new Promise((resolve, reject) => {
        const roomCode = generateRoomCode();
        const peer = this._makePeer(PEER_PREFIX + roomCode);
        let settled = false;

        const fail = (err) => {
          if (settled) return;
          settled = true;
          try { peer.destroy(); } catch (_) {}
          reject(err);
        };

        const timer = setTimeout(() => {
          const err = new Error('SIGNALING_TIMEOUT');
          err.code = 'SIGNALING_TIMEOUT';
          fail(err);
        }, 12000);

        peer.on('open', () => {
          if (settled) return;
          clearTimeout(timer);
          settled = true;

          const roomEngine = new global.IconChessEngine();
          this.peer = peer;
          this.p2pRole = 'host';
          this.seq = 0;
          this.p2pRoom = {
            roomCode,
            timeControl,
            hostColor,
            guestColor,
            players: {
              [hostColor]: { name: displayName, connected: true },
              [guestColor]: { name: 'Opponent', connected: false },
            },
            phase: 'waiting', // 'waiting' | 'playing' | 'over'
            engine: roomEngine,
            uciMoves: [],
            clocks: {
              baseMs: tc.baseMs,
              incMs: tc.incMs,
              w: tc.baseMs,
              b: tc.baseMs,
              lastTs: null,
            },
            endStatus: null,
            drawOffer: null,
            claimableDraw: null,
            rematchVotes: new Set(),
            gameNumber: 1,
          };

          this._saveSession({
            transport: 'p2p',
            role: 'host',
            roomCode,
            color: hostColor,
            timeControl,
            displayName,
          });

          peer.on('connection', (conn) => this._handleHostIncomingConn(conn));
          peer.on('disconnected', () => {
            if (!this.intentionalClose && this.peer === peer && !peer.destroyed) {
              this.connState = 'reconnecting';
              this._emit('conn', { state: 'reconnecting' });
              try { peer.reconnect(); } catch (_) {}
            }
          });
          peer.on('error', () => {
            if (!this.intentionalClose) {
              this.connState = 'reconnecting';
              this._emit('conn', { state: 'reconnecting' });
            }
          });

          this.connState = 'connected';
          resolve({ roomCode, color: hostColor, timeControl });
        });

        peer.on('error', (err) => {
          clearTimeout(timer);
          if (!settled) {
            if (err && err.type === 'unavailable-id' && triesLeft > 1) {
              try { peer.destroy(); } catch (_) {}
              attempt(triesLeft - 1).then(resolve, reject);
              return;
            }
            const e = new Error(err?.message || err?.type || 'SIGNALING_ERROR');
            e.code = err?.type || 'SIGNALING_ERROR';
            fail(e);
          }
        });
      });

      return attempt(3);
    }

    _joinP2PRoom({ roomCode, displayName }) {
      this._ensurePeerJS();
      this.disconnect();
      this.intentionalClose = false;
      this.p2pPendingSnapshot = null;

      return new Promise((resolve, reject) => {
        const peer = this._makePeer();
        let settled = false;
        let conn = null;

        const fail = (code, message) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          try { if (conn) conn.close(); } catch (_) {}
          try { peer.destroy(); } catch (_) {}
          const e = new Error(message || code);
          e.code = code;
          reject(e);
        };

        const timer = setTimeout(() => fail('ROOM_NOT_FOUND', 'Room did not respond'), 12000);

        peer.on('open', () => {
          conn = peer.connect(PEER_PREFIX + roomCode, { reliable: true });
          this.peer = peer;
          this.conn = conn;
          this.p2pRole = 'guest';

          conn.on('open', () => {
            conn.send({ type: 'join', displayName });
          });

          conn.on('data', (msg) => {
            if (!msg || typeof msg !== 'object') return;
            if (!settled) {
              if (msg.type === 'snapshot') {
                settled = true;
                clearTimeout(timer);
                this.seq = msg.seq || 0;
                this.connState = 'connected';
                this._saveSession({
                  transport: 'p2p',
                  role: 'guest',
                  roomCode: msg.roomCode,
                  color: msg.yourColor,
                  timeControl: msg.timeControl || '0',
                  displayName,
                });
                this.p2pPendingSnapshot = msg;
                this._startGuestPing();
                resolve({ roomCode: msg.roomCode, color: msg.yourColor, timeControl: msg.timeControl });
                return;
              }
              if (msg.type === 'error') {
                fail(msg.code || 'JOIN_FAILED', msg.code || 'JOIN_FAILED');
                return;
              }
            }
            this._handleGuestMessage(msg);
          });

          conn.on('close', () => {
            if (!settled) {
              fail('ROOM_NOT_FOUND', 'Connection closed before joining');
              return;
            }
            this._clearPing();
            if (!this.intentionalClose) {
              this.connState = 'offline';
              this._emit('conn', { state: 'offline' });
              this._emit('opponent_status', {
                color: this.session ? opp(this.session.color) : 'w',
                name: 'Opponent',
                connected: false,
              });
            }
          });

          conn.on('error', () => {
            if (!settled) fail('CONNECTION_ERROR', 'Could not connect to host');
          });
        });

        peer.on('error', (err) => {
          if (!settled) {
            if (err && err.type === 'peer-unavailable') {
              fail('ROOM_NOT_FOUND', 'Room not found');
            } else {
              fail(err?.type || 'SIGNALING_ERROR', err?.message || 'Signaling error');
            }
          }
        });
      });
    }

    _startGuestPing() {
      this._clearPing();
      this.pingTimer = setInterval(() => {
        if (this.conn && this.conn.open) {
          this.conn.send({ type: 'ping', clientTs: Date.now() });
        }
      }, 15000);
    }

    _handleGuestMessage(msg) {
      if (msg.type === 'pong' && typeof msg.serverTs === 'number') {
        const rtt = Math.max(0, Date.now() - (msg.clientTs || Date.now()));
        this.serverOffsetMs = msg.serverTs + rtt / 2 - Date.now();
        return;
      }
      if (msg.clocks && typeof msg.clocks.serverTs === 'number') {
        this.serverOffsetMs = msg.clocks.serverTs - Date.now();
      }
      if (typeof msg.seq === 'number') this.seq = msg.seq;
      if (msg.type === 'snapshot' && msg.yourColor && this.session) {
        this.session.color = msg.yourColor;
        this._saveSession(this.session);
      }
      this._emit(msg.type, msg);
    }

    _handleHostIncomingConn(conn) {
      const room = this.p2pRoom;
      if (!room) {
        try { conn.close(); } catch (_) {}
        return;
      }
      // Reject a 3rd player if a guest is already connected
      if (this.conn && this.conn.open && this.conn !== conn) {
        conn.on('open', () => {
          try { conn.send({ type: 'error', code: 'ROOM_FULL' }); } catch (_) {}
          setTimeout(() => { try { conn.close(); } catch (_) {} }, 100);
        });
        return;
      }

      this.conn = conn;
      conn.on('data', (msg) => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'ping') {
          conn.send({ type: 'pong', clientTs: msg.clientTs, serverTs: Date.now() });
          return;
        }
        if (msg.type === 'join') {
          const guestName = String(msg.displayName || 'Guest').trim().slice(0, 20) || 'Guest';
          room.players[room.guestColor] = { name: guestName, connected: true };
          if (room.phase === 'waiting') {
            room.phase = 'playing';
            if (room.clocks.baseMs > 0) room.clocks.lastTs = Date.now();
            this._startHostClockCheck();
          }
          conn.send(this._hostSnapshotFor(room.guestColor));
          this._emit('snapshot', this._hostSnapshotFor(room.hostColor));
          this._emit('opponent_status', { color: room.guestColor, name: guestName, connected: true });
          return;
        }
        this._handleHostAction(room.guestColor, msg);
      });

      conn.on('close', () => {
        if (this.conn !== conn) return;
        this.conn = null;
        if (!this.p2pRoom || this.intentionalClose) return;
        room.players[room.guestColor].connected = false;
        this._emit('opponent_status', {
          color: room.guestColor,
          name: room.players[room.guestColor].name,
          connected: false,
        });
      });
    }

    _hostClocksPayload() {
      const room = this.p2pRoom;
      const now = Date.now();
      let w = room.clocks.w;
      let b = room.clocks.b;
      if (room.phase === 'playing' && room.clocks.baseMs > 0 && room.clocks.lastTs) {
        const elapsed = Math.max(0, now - room.clocks.lastTs);
        if (room.engine.turn === 'w') w = Math.max(0, w - elapsed);
        else b = Math.max(0, b - elapsed);
      }
      return { baseMs: room.clocks.baseMs, incMs: room.clocks.incMs, w, b, serverTs: now };
    }

    _hostSnapshotFor(color) {
      const room = this.p2pRoom;
      return {
        type: 'snapshot',
        roomCode: room.roomCode,
        timeControl: room.timeControl,
        yourColor: color,
        phase: room.phase,
        players: {
          w: { ...room.players.w },
          b: { ...room.players.b },
        },
        uciMoves: [...room.uciMoves],
        seq: room.uciMoves.length,
        clocks: this._hostClocksPayload(),
        drawOffer: room.drawOffer,
        claimableDraw: room.claimableDraw,
        endStatus: room.endStatus,
        gameNumber: room.gameNumber,
      };
    }

    _broadcastHost(msg) {
      if (msg.clocks) {
        // Keep host seq aligned
      }
      if (typeof msg.seq === 'number') this.seq = msg.seq;
      if (this.conn && this.conn.open) {
        try { this.conn.send(msg); } catch (_) {}
      }
      this._emit(msg.type, msg);
    }

    _stopHostClockCheck() {
      if (this.p2pClockTimer) {
        clearInterval(this.p2pClockTimer);
        this.p2pClockTimer = null;
      }
    }

    _startHostClockCheck() {
      this._stopHostClockCheck();
      const room = this.p2pRoom;
      if (!room || room.clocks.baseMs <= 0) return;
      this.p2pClockTimer = setInterval(() => {
        if (!this.p2pRoom || this.p2pRoom.phase !== 'playing') {
          this._stopHostClockCheck();
          return;
        }
        const cp = this._hostClocksPayload();
        const turn = this.p2pRoom.engine.turn;
        const remaining = turn === 'w' ? cp.w : cp.b;
        if (remaining <= 0) {
          this.p2pRoom.clocks.w = cp.w;
          this.p2pRoom.clocks.b = cp.b;
          this.p2pRoom.clocks.lastTs = null;
          this.p2pRoom.phase = 'over';
          this.p2pRoom.endStatus = resolveTimeout(this.p2pRoom.engine.board, turn);
          this._stopHostClockCheck();
          this._broadcastHost({
            type: 'game_over',
            endStatus: this.p2pRoom.endStatus,
            clocks: cp,
          });
        }
      }, 250);
    }

    _sendErrorTo(color, code) {
      const room = this.p2pRoom;
      const payload = { type: 'error', code };
      if (color === room.hostColor) this._emit('error', payload);
      else if (this.conn && this.conn.open) {
        try { this.conn.send(payload); } catch (_) {}
      }
    }

    _handleHostAction(color, msg) {
      const room = this.p2pRoom;
      if (!room) return;

      if (msg.type === 'move') {
        if (room.phase !== 'playing') { this._sendErrorTo(color, 'GAME_NOT_ACTIVE'); return; }
        if (room.engine.turn !== color) { this._sendErrorTo(color, 'NOT_YOUR_TURN'); return; }
        const expectedSeq = room.uciMoves.length + 1;
        if (typeof msg.seq === 'number' && msg.seq !== expectedSeq) {
          this._sendErrorTo(color, 'DUPLICATE_SEQ');
          return;
        }

        // Deduct elapsed time first
        const now = Date.now();
        if (room.clocks.baseMs > 0 && room.clocks.lastTs) {
          const elapsed = Math.max(0, now - room.clocks.lastTs);
          room.clocks[color] = Math.max(0, room.clocks[color] - elapsed);
          if (room.clocks[color] <= 0) {
            room.phase = 'over';
            room.clocks.lastTs = null;
            room.endStatus = resolveTimeout(room.engine.board, color);
            this._stopHostClockCheck();
            this._broadcastHost({ type: 'game_over', endStatus: room.endStatus, clocks: this._hostClocksPayload() });
            return;
          }
        }

        const uci = `${msg.from}${msg.to}${msg.promotion || ''}`;
        const rec = room.engine.moveUCI(uci);
        if (!rec) { this._sendErrorTo(color, 'ILLEGAL_MOVE'); return; }

        if (room.clocks.baseMs > 0) {
          room.clocks[color] += room.clocks.incMs;
          room.clocks.lastTs = now;
        }
        room.uciMoves.push(uci);
        room.drawOffer = null;

        const evalState = evaluatePosition(room.engine);
        room.claimableDraw = evalState.claimableDraw;
        if (evalState.over) {
          room.phase = 'over';
          room.clocks.lastTs = null;
          room.endStatus = evalState;
          this._stopHostClockCheck();
        }

        this._broadcastHost({
          type: 'move_applied',
          seq: room.uciMoves.length,
          uci,
          clocks: this._hostClocksPayload(),
          claimableDraw: room.claimableDraw,
          endStatus: evalState.over ? evalState : null,
        });
        return;
      }

      if (msg.type === 'draw_offer') {
        if (room.phase !== 'playing') return;
        room.drawOffer = color;
        this._broadcastHost({ type: 'draw_offered', by: color });
        return;
      }

      if (msg.type === 'draw_response') {
        if (room.phase !== 'playing' || !room.drawOffer || room.drawOffer === color) return;
        if (msg.accept) {
          room.phase = 'over';
          room.drawOffer = null;
          room.clocks.lastTs = null;
          room.endStatus = { over: true, type: 'draw', winner: null, reason: 'Draw by mutual agreement' };
          this._stopHostClockCheck();
          this._broadcastHost({ type: 'game_over', endStatus: room.endStatus, clocks: this._hostClocksPayload() });
        } else {
          room.drawOffer = null;
          this._broadcastHost({ type: 'draw_declined' });
        }
        return;
      }

      if (msg.type === 'claim_draw') {
        if (room.phase !== 'playing' || room.engine.turn !== color || !room.claimableDraw) return;
        const why = room.claimableDraw === 'threefold'
          ? 'Draw claimed — threefold repetition (FIDE Art. 9.2)'
          : 'Draw claimed — 50-move rule (FIDE Art. 9.3)';
        room.phase = 'over';
        room.drawOffer = null;
        room.claimableDraw = null;
        room.clocks.lastTs = null;
        room.endStatus = { over: true, type: 'draw', winner: null, reason: why };
        this._stopHostClockCheck();
        this._broadcastHost({ type: 'game_over', endStatus: room.endStatus, clocks: this._hostClocksPayload() });
        return;
      }

      if (msg.type === 'resign') {
        if (room.phase !== 'playing') return;
        const winner = opp(color);
        room.phase = 'over';
        room.drawOffer = null;
        room.clocks.lastTs = null;
        room.endStatus = {
          over: true,
          type: 'resign',
          winner,
          reason: `${color === 'w' ? 'White' : 'Black'} resigned — ${winner === 'w' ? 'White' : 'Black'} wins`,
        };
        this._stopHostClockCheck();
        this._broadcastHost({ type: 'game_over', endStatus: room.endStatus, clocks: this._hostClocksPayload() });
        return;
      }

      if (msg.type === 'rematch_request') {
        if (room.phase !== 'over') return;
        room.rematchVotes.add(color);
        if (room.rematchVotes.size >= 2) {
          // Swap colors for rematch
          const oldHost = room.hostColor;
          const oldGuest = room.guestColor;
          const hostName = room.players[oldHost].name;
          const guestName = room.players[oldGuest].name;
          room.hostColor = oldGuest;
          room.guestColor = oldHost;
          room.players = {
            [room.hostColor]: { name: hostName, connected: true },
            [room.guestColor]: { name: guestName, connected: !!(this.conn && this.conn.open) },
          };
          room.engine.reset();
          room.uciMoves = [];
          room.drawOffer = null;
          room.claimableDraw = null;
          room.endStatus = null;
          room.rematchVotes.clear();
          room.gameNumber += 1;
          room.phase = 'playing';
          room.clocks.w = room.clocks.baseMs;
          room.clocks.b = room.clocks.baseMs;
          room.clocks.lastTs = room.clocks.baseMs > 0 ? Date.now() : null;
          this.seq = 0;
          if (this.session) {
            this.session.color = room.hostColor;
            this._saveSession(this.session);
          }
          this._startHostClockCheck();

          this._broadcastHost({ type: 'rematch_started', gameNumber: room.gameNumber });
          if (this.conn && this.conn.open) {
            try { this.conn.send(this._hostSnapshotFor(room.guestColor)); } catch (_) {}
          }
          this._emit('snapshot', this._hostSnapshotFor(room.hostColor));
        } else {
          this._broadcastHost({ type: 'rematch_status', votes: Array.from(room.rematchVotes) });
        }
        return;
      }

      if (msg.type === 'reconnect') {
        if (color === room.guestColor && this.conn && this.conn.open) {
          try { this.conn.send(this._hostSnapshotFor(room.guestColor)); } catch (_) {}
        } else {
          this._emit('snapshot', this._hostSnapshotFor(room.hostColor));
        }
      }
    }

    // ---------- WEBSOCKET (Optional Cloudflare Worker) ----------
    _openSocket() {
      if (!this.session || !this.session.seatToken || !this.session.roomCode) return;
      const base = this.session.serverUrl || this.serverUrl;
      if (!base) return;
      this._clearTimers();
      if (this.ws) {
        try { this.ws.close(); } catch (_) {}
        this.ws = null;
      }

      this.connState = this.connState === 'idle' ? 'connecting' : 'reconnecting';
      this._emit('conn', { state: this.connState });

      const url = toWsUrl(base, this.session.roomCode, this.session.seatToken);
      let ws;
      try {
        ws = new WebSocket(url);
      } catch (_) {
        this._scheduleReconnect();
        return;
      }
      this.ws = ws;

      ws.onopen = () => {
        if (this.ws !== ws) return;
        this.connState = 'connected';
        this.retryMs = 1000;
        this._emit('conn', { state: 'connected' });
        this._send({ type: 'reconnect' });
        this.pingTimer = setInterval(() => {
          this._send({ type: 'ping', clientTs: Date.now() });
        }, 25000);
      };

      ws.onmessage = (ev) => {
        if (this.ws !== ws) return;
        let msg;
        try { msg = JSON.parse(ev.data); } catch (_) { return; }
        if (msg.type === 'pong' && typeof msg.serverTs === 'number') {
          const rtt = Math.max(0, Date.now() - (msg.clientTs || Date.now()));
          this.serverOffsetMs = msg.serverTs + rtt / 2 - Date.now();
          return;
        }
        if (msg.clocks && typeof msg.clocks.serverTs === 'number') {
          this.serverOffsetMs = msg.clocks.serverTs - Date.now();
        }
        if (typeof msg.seq === 'number') this.seq = msg.seq;
        if (msg.type === 'snapshot' && msg.yourColor && this.session) {
          this.session.color = msg.yourColor;
          this._saveSession(this.session);
        }
        if (msg.type === 'rematch_started') {
          this.seq = 0;
          this._emit('rematch_started', msg);
          setTimeout(() => { if (!this.intentionalClose) this._openSocket(); }, 250);
          return;
        }
        this._emit(msg.type, msg);
      };

      ws.onclose = () => {
        if (this.ws !== ws) return;
        this.ws = null;
        this._clearPing();
        if (!this.intentionalClose) {
          this._scheduleReconnect();
        } else {
          this.connState = 'idle';
          this._emit('conn', { state: 'idle' });
        }
      };

      ws.onerror = () => {};
    }

    _scheduleReconnect() {
      this.connState = 'reconnecting';
      this._emit('conn', { state: 'reconnecting' });
      clearTimeout(this.retryTimer);
      const delay = this.retryMs;
      this.retryMs = Math.min(8000, this.retryMs * 2);
      this.retryTimer = setTimeout(() => {
        if (!this.intentionalClose) this._openSocket();
      }, delay);
    }

    _clearPing() {
      if (this.pingTimer) { clearInterval(this.pingTimer); this.pingTimer = null; }
    }

    _clearTimers() {
      this._clearPing();
      this._stopHostClockCheck();
      if (this.retryTimer) { clearTimeout(this.retryTimer); this.retryTimer = null; }
    }

    disconnect() {
      this.intentionalClose = true;
      this._clearTimers();
      if (this.ws) {
        try { this.ws.close(1000, 'CLIENT_CLOSE'); } catch (_) {}
        this.ws = null;
      }
      if (this.conn) {
        try { this.conn.close(); } catch (_) {}
        this.conn = null;
      }
      if (this.peer) {
        try { this.peer.destroy(); } catch (_) {}
        this.peer = null;
      }
      this.p2pRoom = null;
      this.p2pRole = null;
      this.p2pPendingSnapshot = null;
      this.connState = 'idle';
    }

    _send(payload) {
      if (this.p2pRole === 'host' && this.p2pRoom) {
        this._handleHostAction(this.p2pRoom.hostColor, payload);
        return true;
      }
      if (this.p2pRole === 'guest' && this.conn && this.conn.open) {
        this.conn.send(payload);
        return true;
      }
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify(payload));
        return true;
      }
      return false;
    }

    sendMove(from, to, promotion) {
      return this._send({
        type: 'move',
        seq: this.seq + 1,
        from,
        to,
        promotion: promotion || undefined,
      });
    }

    offerDraw() { return this._send({ type: 'draw_offer' }); }
    respondDraw(accept) { return this._send({ type: 'draw_response', accept: !!accept }); }
    claimDraw() { return this._send({ type: 'claim_draw' }); }
    resign() { return this._send({ type: 'resign' }); }
    requestRematch() { return this._send({ type: 'rematch_request' }); }
  }

  global.IconOnline = new OnlineClient();
  global.IconOnlineFormat = { formatRoomCode, rawRoomCode };
})(window);
