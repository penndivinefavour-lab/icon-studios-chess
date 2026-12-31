// ICON CHESS — Cloudflare Worker Router (Stage 1 Private 2-Player Online Rooms)
import { ChessRoom } from './room.js';

export { ChessRoom };

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeRoomCode() {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < 6; i++) out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return out;
}

function normalizeCode(raw) {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '*';
  const allowed = (env.ALLOWED_ORIGINS || '*').split(',').map((s) => s.trim());
  const match = allowed.includes('*') ? '*' : (allowed.includes(origin) ? origin : allowed[0]);
  return {
    'Access-Control-Allow-Origin': match,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  };
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/health' || path === '/') {
      return json({ ok: true, service: 'icon-chess-online', stage: 1 }, 200, cors);
    }

    // Create private room
    if (path === '/api/rooms' && request.method === 'POST') {
      let body = {};
      try { body = await request.json(); } catch (_) {}
      const roomCode = makeRoomCode();
      const id = env.CHESS_ROOMS.idFromName(roomCode);
      const stub = env.CHESS_ROOMS.get(id);
      const res = await stub.fetch('https://room/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, roomCode }),
      });
      const data = await res.json();
      return json(data, res.status, cors);
    }

    // Match /api/rooms/:code[/join|/ws]
    const m = path.match(/^\/api\/rooms\/([A-Za-z0-9-]+)(?:\/(join|ws))?$/);
    if (m) {
      const code = normalizeCode(m[1]);
      if (code.length !== 6) return json({ error: 'INVALID_CODE' }, 400, cors);
      const action = m[2] || 'info';
      const id = env.CHESS_ROOMS.idFromName(code);
      const stub = env.CHESS_ROOMS.get(id);

      if (action === 'ws') {
        const upgrade = request.headers.get('Upgrade');
        if (!upgrade || upgrade.toLowerCase() !== 'websocket') {
          return json({ error: 'UPGRADE_REQUIRED' }, 426, cors);
        }
        return stub.fetch(request);
      }

      if (action === 'join' && request.method === 'POST') {
        let body = {};
        try { body = await request.json(); } catch (_) {}
        const res = await stub.fetch('https://room/join', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const data = await res.json();
        return json(data, res.status, cors);
      }

      if (action === 'info' && request.method === 'GET') {
        const res = await stub.fetch('https://room/info');
        const data = await res.json();
        return json(data, res.status, cors);
      }
    }

    return json({ error: 'NOT_FOUND' }, 404, cors);
  },
};
