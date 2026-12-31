# ICON CHESS — Stage 1 Online Multiplayer Worker

Free-tier **Cloudflare Workers + SQLite Durable Objects (WebSocket Hibernation API)**.
**No credit card required.**

## Reusing Byte-Identical `engine.js`
- `worker/engine.js` is a **byte-identical** copy of the original protected engine (`SHA-256: fc2d7b0328c10b6b1f455ec853e8c76f60afc89cd61af64a4ce18a4d7b813107`).
- `scripts/wrap-engine.mjs` verifies that exact hash and emits `src/.generated/engine-esm.js` with zero `eval` / `new Function` and zero edits to `engine.js`.

## Free-Tier Limits (Cloudflare Workers Free Plan)
- **Requests:** 100,000 / day (incoming WebSocket messages counted 20:1; outgoing messages free)
- **Duration:** 13,000 GB-s / day (Hibernation API avoids idle compute burn)
- **Storage:** 5 GB SQLite per account (1 single JSON row per room)
- **On limit exceeded:** fails until `00:00 UTC` — never charges your card.

## Deploy (Requires Your Explicit Approval + Free Cloudflare Account)
```bash
cd worker
node scripts/wrap-engine.mjs
npx wrangler login
npx wrangler deploy
```
Then paste the deployed Worker URL (e.g. `https://icon-chess-online.<your-subdomain>.workers.dev`) into **Settings → Online Server URL** (or the Online Lobby server box) inside the app.

Set `ALLOWED_ORIGINS` in `wrangler.toml` to your production web origin before opening it publicly.

## Security & Scope (Stage 1)
- Private 2-player rooms only (`POST /api/rooms`, `POST /api/rooms/:code/join`, `GET /api/rooms/:code/ws?token=...`).
- Random 48-hex-char per-seat reconnect tokens prevent unauthorized 3rd players from taking over a seat (`403 UNAUTHORIZED` / `409 ROOM_FULL`).
- Authoritative clocks + Durable Object Alarms enforce **FIDE Art. 6.9** timeout mating-material checks.
- **FIDE Art. 9.2 / 9.3** threefold repetition & 50-move rule are **claimable**; **Art. 9.6** fivefold repetition & 75-move rule are **automatic** (checkmate takes precedence).
