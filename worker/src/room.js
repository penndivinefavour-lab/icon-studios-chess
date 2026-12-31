// ICON CHESS — SQLite-Backed Durable Object Room (WebSocket Hibernation API)
// Authoritative game state, server-validated legal moves via byte-identical engine.js,
// synchronized clocks with alarm-based timeout enforcement, reconnection tokens,
// FIDE Art. 6.9 / 9.2 / 9.3 / 9.6 arbiter, draw offers, resignations, and rematches.

import { IconChessEngine } from './.generated/engine-esm.js';
import { WHITE, BLACK, opp, evaluatePositionState, resolveTimeout } from './fide-arbiter.js';

function randomToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function cleanName(name, fallback) {
  const s = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 20);
  return s || fallback;
}

function parseTimeControl(val) {
  if (!val || val === '0') return { baseMs: 0, incMs: 0 };
  const [b, i] = String(val).split('+').map(Number);
  if (!Number.isFinite(b) || b <= 0) return { baseMs: 0, incMs: 0 };
  return { baseMs: Math.round(b * 1000), incMs: Math.max(0, Math.round((i || 0) * 1000)) };
}

export class ChessRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS room_state (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT NOT NULL)');
    this._state = null;
  }

  _load() {
    if (this._state) return this._state;
    const rows = this.sql.exec('SELECT json FROM room_state WHERE id = 1').toArray();
    if (rows.length === 0) return null;
    this._state = JSON.parse(rows[0].json);
    return this._state;
  }

  _save(st) {
    this._state = st;
    this.sql.exec(
      'INSERT INTO room_state (id, json) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json',
      JSON.stringify(st)
    );
  }

  _rebuildEngine(st) {
    const eng = new IconChessEngine();
    for (const uci of st.uciMoves) {
      eng.moveUCI(uci);
    }
    return eng;
  }

  _effectiveClocks(st, now = Date.now()) {
    let w = st.clocks.w;
    let b = st.clocks.b;
    if (st.phase === 'active' && st.baseMs > 0 && st.uciMoves.length > 0 && st.turnStartedAt) {
      const elapsed = Math.max(0, now - st.turnStartedAt);
      if (st.turn === WHITE) w = Math.max(0, w - elapsed);
      else b = Math.max(0, b - elapsed);
    }
    return { w, b, baseMs: st.baseMs, incMs: st.incMs, serverTs: now };
  }

  async _scheduleTimeoutAlarm(st) {
    if (st.phase !== 'active' || st.baseMs <= 0 || st.uciMoves.length === 0 || !st.turnStartedAt) {
      await this.ctx.storage.deleteAlarm();
      return;
    }
    const rem = st.turn === WHITE ? st.clocks.w : st.clocks.b;
    const fireAt = st.turnStartedAt + Math.max(200, rem + 80);
    await this.ctx.storage.setAlarm(fireAt);
  }

  async _checkTimeout(st, now = Date.now()) {
    if (st.phase !== 'active' || st.baseMs <= 0 || st.uciMoves.length === 0 || !st.turnStartedAt) return false;
    const clocks = this._effectiveClocks(st, now);
    const flagged = clocks.w <= 0 ? WHITE : clocks.b <= 0 ? BLACK : null;
    if (!flagged) return false;
    const eng = this._rebuildEngine(st);
    const outcome = resolveTimeout(eng.board, flagged);
    st.clocks.w = clocks.w;
    st.clocks.b = clocks.b;
    st.turnStartedAt = null;
    st.phase = 'over';
    st.endStatus = outcome;
    st.drawOffer = null;
    this._save(st);
    await this.ctx.storage.deleteAlarm();
    this._broadcast({ type: 'game_over', endStatus: outcome, clocks: this._effectiveClocks(st, now) });
    return true;
  }

  _seatByToken(st, token) {
    if (!token) return null;
    if (st.seats.w && st.seats.w.token === token) return WHITE;
    if (st.seats.b && st.seats.b.token === token) return BLACK;
    return null;
  }

  _isConnected(seat) {
    return this.ctx.getWebSockets(seat).length > 0;
  }

  _snapshotFor(st, yourColor, now = Date.now()) {
    const eng = this._rebuildEngine(st);
    const arb = st.phase === 'over' ? { claimableDraw: null, inCheck: false } : evaluatePositionState(eng);
    return {
      type: 'snapshot',
      roomCode: st.roomCode,
      phase: st.phase,
      gameNumber: st.gameNumber,
      yourColor,
      turn: eng.turn,
      fen: eng.toFEN(),
      moves: eng.history.map((h) => h.san),
      uciMoves: st.uciMoves,
      seq: st.seq,
      players: {
        w: st.seats.w ? { name: st.seats.w.name, connected: this._isConnected(WHITE) } : null,
        b: st.seats.b ? { name: st.seats.b.name, connected: this._isConnected(BLACK) } : null,
      },
      clocks: this._effectiveClocks(st, now),
      drawOffer: st.drawOffer,
      claimableDraw: arb.claimableDraw,
      inCheck: !!arb.inCheck,
      endStatus: st.endStatus,
      rematchVotes: st.rematchVotes,
    };
  }

  _broadcast(payload) {
    const raw = JSON.stringify(payload);
    for (const ws of this.ctx.getWebSockets()) {
      try { ws.send(raw); } catch (_) {}
    }
  }

  _broadcastSnapshots(st) {
    const now = Date.now();
    for (const seat of [WHITE, BLACK]) {
      const msg = JSON.stringify(this._snapshotFor(st, seat, now));
      for (const ws of this.ctx.getWebSockets(seat)) {
        try { ws.send(msg); } catch (_) {}
      }
    }
  }

  async alarm() {
    const st = this._load();
    if (!st) return;
    await this._checkTimeout(st);
  }

  async fetch(request) {
    const url = new URL(request.url);
    const p = url.pathname;

    // WebSocket Upgrade
    if (p.endsWith('/ws')) {
      const st = this._load();
      if (!st) return new Response(JSON.stringify({ error: 'ROOM_NOT_FOUND' }), { status: 404 });
      const token = url.searchParams.get('token');
      const seat = this._seatByToken(st, token);
      if (!seat) return new Response(JSON.stringify({ error: 'UNAUTHORIZED' }), { status: 403 });

      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.ctx.acceptWebSocket(server, [seat]);

      await this._checkTimeout(st);
      server.send(JSON.stringify(this._snapshotFor(st, seat)));
      this._broadcast({
        type: 'opponent_status',
        color: seat,
        connected: true,
        name: st.seats[seat].name,
      });
      return new Response(null, { status: 101, webSocket: client });
    }

    if (p === '/create' && request.method === 'POST') {
      if (this._load()) return new Response(JSON.stringify({ error: 'EXISTS' }), { status: 409 });
      const body = await request.json();
      const tc = parseTimeControl(body.timeControl);
      let creatorColor = body.colorPref === 'b' ? BLACK : body.colorPref === 'w' ? WHITE : (crypto.getRandomValues(new Uint8Array(1))[0] % 2 === 0 ? WHITE : BLACK);
      const token = randomToken();
      const st = {
        roomCode: body.roomCode,
        phase: 'waiting',
        gameNumber: 1,
        baseMs: tc.baseMs,
        incMs: tc.incMs,
        timeControl: body.timeControl || '300+3',
        clocks: { w: tc.baseMs, b: tc.baseMs },
        turn: WHITE,
        turnStartedAt: null,
        uciMoves: [],
        seq: 0,
        drawOffer: null,
        endStatus: null,
        rematchVotes: [],
        seats: {
          w: creatorColor === WHITE ? { name: cleanName(body.displayName, 'White'), token } : null,
          b: creatorColor === BLACK ? { name: cleanName(body.displayName, 'Black'), token } : null,
        },
      };
      this._save(st);
      return new Response(JSON.stringify({
        roomCode: st.roomCode,
        color: creatorColor,
        seatToken: token,
        timeControl: st.timeControl,
      }), { status: 201, headers: { 'Content-Type': 'application/json' } });
    }

    if (p === '/join' && request.method === 'POST') {
      const st = this._load();
      if (!st) return new Response(JSON.stringify({ error: 'ROOM_NOT_FOUND' }), { status: 404 });
      const body = await request.json();
      const openSeat = !st.seats.w ? WHITE : !st.seats.b ? BLACK : null;
      if (!openSeat) return new Response(JSON.stringify({ error: 'ROOM_FULL' }), { status: 409 });
      const token = randomToken();
      st.seats[openSeat] = { name: cleanName(body.displayName, openSeat === WHITE ? 'White' : 'Black'), token };
      st.phase = 'active';
      this._save(st);
      this._broadcastSnapshots(st);
      return new Response(JSON.stringify({
        roomCode: st.roomCode,
        color: openSeat,
        seatToken: token,
        timeControl: st.timeControl,
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }

    if (p === '/info') {
      const st = this._load();
      if (!st) return new Response(JSON.stringify({ error: 'ROOM_NOT_FOUND' }), { status: 404 });
      return new Response(JSON.stringify({
        roomCode: st.roomCode,
        phase: st.phase,
        timeControl: st.timeControl,
        seatsFilled: (st.seats.w ? 1 : 0) + (st.seats.b ? 1 : 0),
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }

    return new Response(JSON.stringify({ error: 'NOT_FOUND' }), { status: 404 });
  }

  async webSocketMessage(ws, raw) {
    const st = this._load();
    if (!st) return;
    const tags = this.ctx.getTags(ws);
    const seat = tags[0];
    if (seat !== WHITE && seat !== BLACK) return;

    let msg;
    try { msg = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw)); } catch (_) { return; }

    if (msg.type === 'ping') {
      ws.send(JSON.stringify({ type: 'pong', clientTs: msg.clientTs || 0, serverTs: Date.now() }));
      return;
    }

    if (msg.type === 'reconnect' || msg.type === 'hello') {
      await this._checkTimeout(st);
      ws.send(JSON.stringify(this._snapshotFor(st, seat)));
      return;
    }

    if (await this._checkTimeout(st)) return;

    if (msg.type === 'move') {
      if (st.phase !== 'active') {
        ws.send(JSON.stringify({ type: 'error', code: 'GAME_NOT_ACTIVE' }));
        return;
      }
      if (typeof msg.seq === 'number' && msg.seq <= st.seq) {
        ws.send(JSON.stringify({ type: 'error', code: 'DUPLICATE_SEQ', seq: st.seq }));
        return;
      }
      if (st.turn !== seat) {
        ws.send(JSON.stringify({ type: 'error', code: 'WRONG_TURN' }));
        return;
      }

      const now = Date.now();
      const clocks = this._effectiveClocks(st, now);
      const eng = this._rebuildEngine(st);
      const promo = ['q', 'r', 'b', 'n'].includes(msg.promotion) ? msg.promotion : 'q';
      const uci = `${msg.from}${msg.to}${msg.promotion ? promo : ''}`;
      const rec = eng.moveUCI(uci);
      if (!rec) {
        ws.send(JSON.stringify({ type: 'error', code: 'ILLEGAL_MOVE' }));
        return;
      }

      // Deduct elapsed (only after first move) & add increment
      if (st.baseMs > 0) {
        st.clocks.w = clocks.w;
        st.clocks.b = clocks.b;
        if (st.uciMoves.length > 0 && st.incMs > 0) {
          st.clocks[seat] += st.incMs;
        }
        st.turnStartedAt = now;
      }

      st.uciMoves.push(rec.move.promotion ? `${msg.from}${msg.to}${rec.move.promotion}` : `${msg.from}${msg.to}`);
      st.turn = eng.turn;
      st.seq += 1;
      st.drawOffer = null;

      const arb = evaluatePositionState(eng);
      if (arb.over) {
        st.phase = 'over';
        st.endStatus = { over: true, type: arb.type, winner: arb.winner, reason: arb.reason };
        st.turnStartedAt = null;
      }

      this._save(st);
      await this._scheduleTimeoutAlarm(st);

      this._broadcast({
        type: 'move_applied',
        seq: st.seq,
        by: seat,
        uci: st.uciMoves[st.uciMoves.length - 1],
        san: rec.san,
        fen: eng.toFEN(),
        turn: eng.turn,
        inCheck: !!arb.inCheck,
        claimableDraw: arb.claimableDraw,
        clocks: this._effectiveClocks(st, now),
        endStatus: st.endStatus,
      });
      return;
    }

    if (msg.type === 'draw_offer' && st.phase === 'active') {
      st.drawOffer = seat;
      this._save(st);
      this._broadcast({ type: 'draw_offered', by: seat });
      return;
    }

    if (msg.type === 'draw_response' && st.phase === 'active' && st.drawOffer && st.drawOffer !== seat) {
      if (msg.accept) {
        st.phase = 'over';
        st.drawOffer = null;
        st.turnStartedAt = null;
        st.endStatus = { over: true, type: 'draw', winner: null, reason: 'Draw by mutual agreement' };
        this._save(st);
        await this.ctx.storage.deleteAlarm();
        this._broadcast({ type: 'game_over', endStatus: st.endStatus, clocks: this._effectiveClocks(st) });
      } else {
        st.drawOffer = null;
        this._save(st);
        this._broadcast({ type: 'draw_declined', by: seat });
      }
      return;
    }

    if (msg.type === 'claim_draw' && st.phase === 'active' && st.turn === seat) {
      const eng = this._rebuildEngine(st);
      const arb = evaluatePositionState(eng);
      if (!arb.claimableDraw) {
        ws.send(JSON.stringify({ type: 'error', code: 'NOT_CLAIMABLE' }));
        return;
      }
      st.phase = 'over';
      st.drawOffer = null;
      st.turnStartedAt = null;
      st.endStatus = {
        over: true,
        type: 'draw',
        winner: null,
        reason: arb.claimableDraw === 'threefold'
          ? 'Draw claimed by threefold repetition (FIDE Art. 9.2)'
          : 'Draw claimed by 50-move rule (FIDE Art. 9.3)',
      };
      this._save(st);
      await this.ctx.storage.deleteAlarm();
      this._broadcast({ type: 'game_over', endStatus: st.endStatus, clocks: this._effectiveClocks(st) });
      return;
    }

    if (msg.type === 'resign' && st.phase === 'active') {
      st.phase = 'over';
      st.drawOffer = null;
      st.turnStartedAt = null;
      st.endStatus = {
        over: true,
        type: 'resign',
        winner: opp(seat),
        reason: `${opp(seat) === WHITE ? 'White' : 'Black'} wins by resignation`,
      };
      this._save(st);
      await this.ctx.storage.deleteAlarm();
      this._broadcast({ type: 'game_over', endStatus: st.endStatus, clocks: this._effectiveClocks(st) });
      return;
    }

    if (msg.type === 'rematch_request' && st.phase === 'over') {
      if (!st.rematchVotes.includes(seat)) st.rematchVotes.push(seat);
      if (st.rematchVotes.includes(WHITE) && st.rematchVotes.includes(BLACK)) {
        // Swap colors cleanly for the rematch
        const oldW = st.seats.w;
        const oldB = st.seats.b;
        st.seats.w = oldB;
        st.seats.b = oldW;
        st.gameNumber += 1;
        st.phase = 'active';
        st.clocks = { w: st.baseMs, b: st.baseMs };
        st.turn = WHITE;
        st.turnStartedAt = null;
        st.uciMoves = [];
        st.seq = 0;
        st.drawOffer = null;
        st.endStatus = null;
        st.rematchVotes = [];
        this._save(st);
        await this.ctx.storage.deleteAlarm();
        // Close old sockets gracefully so clients reconnect with their new seat tag?
        // Better: broadcast rematch_started telling clients to reconnect WS with same token!
        this._broadcast({ type: 'rematch_started', gameNumber: st.gameNumber });
        // Close sockets so both clients immediately reconnect with refreshed seat tags
        for (const oldWs of this.ctx.getWebSockets()) {
          try { oldWs.close(1000, 'REMATCH'); } catch (_) {}
        }
      } else {
        this._save(st);
        this._broadcast({ type: 'rematch_status', votes: st.rematchVotes });
      }
    }
  }

  async webSocketClose(ws) {
    const st = this._load();
    if (!st) return;
    const seat = this.ctx.getTags(ws)[0];
    if (seat !== WHITE && seat !== BLACK) return;
    // Slight check: only announce offline if no other socket holds this seat
    const remaining = this.ctx.getWebSockets(seat).filter((s) => s !== ws);
    if (remaining.length === 0) {
      this._broadcast({
        type: 'opponent_status',
        color: seat,
        connected: false,
        name: st.seats[seat]?.name || (seat === WHITE ? 'White' : 'Black'),
      });
    }
  }

  async webSocketError(ws) {
    await this.webSocketClose(ws);
  }
}
