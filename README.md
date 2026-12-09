# PartyPlay

**One screen. Every phone. Everyone plays.**

A browser-based multiplayer arcade: one computer/TV shows the game, and up to 4 players join by scanning a QR code — their phones become game controllers. No app download.

## What works today

| Area | Status |
|---|---|
| Website: Home, Arcade library (search/filter/sort), Game details, Join, Leaderboards + achievements, Settings, 404 | ✅ |
| Rooms: 4-digit codes (`PP-1234`), QR invites, public/private, player limits, host kick, connection indicators, disconnect notices, reconnection (players & host), host-only start, room expiry & cleanup | ✅ tested |
| Phone controller: per-game layouts, multitouch, thumb-slide between buttons, analog sticks, vibration, left-handed mode, button size, wake lock, fullscreen | ✅ |
| Security: server-side input validation (only the game's own control ids), rate limiting, host tokens, player tokens, score clamping, name sanitising | ✅ tested |
| **Games (9, all playable)** | Pixel Run (platform race) · Battle Blocks (arena brawl) · Mini Racers (split-screen racing) · Space Survival (co-op shooter) · Arena Fighters (1v1 fighter) · Color Clash (reaction party) · Head Ball (big-head soccer) · Frost Feast (co-op ice maze) · Ember & Tide (2-player co-op puzzle platformer) |
| Audio / VFX | Procedural chiptune music per game, synthesized SFX on a compressed bus, shared particle/spark/shockwave/hit-stop/flash toolkit (`client/src/games/fx.ts`) | ✅ |

## Run it

```bash
npm install
npm run dev        # server :3001 + Vite :5173 (with hot reload)
```

Open `http://<your-computer-LAN-IP>:5173` on the big screen (not `localhost` — phones can't reach that). Phones must be on the same Wi-Fi. Alternatively set **Settings → Join link address**.

Production (single port):

```bash
npm run build && npm start     # serves site + sockets on :3001
```

### GitHub Codespaces

Open the repo in a Codespace — it installs, builds and starts automatically on port 3001 and makes the port public, so phones anywhere can scan the QR code.

## Tests

```bash
npm test   # real socket.io clients: create/join/full room/input relay/validation/kick/reconnect/results/leaderboard
```

## Architecture

```
shared/catalog.ts        Game catalog + controller layouts + wire types (used by server AND client)
server/src/rooms.ts      Room manager (codes, slots, tokens, expiry), rate limiter
server/src/index.ts      Express REST + Socket.IO events
server/src/store.ts      Leaderboard store (JSON file; swap for Postgres/Supabase)
client/src/games/        Game framework (types.ts), lazy registry, one folder per game (Phaser 3)
client/src/pages/Host    Room setup → QR lobby → game stage → results
client/src/pages/Controller  Phone controller
```

* The **host browser runs the game** and is authoritative. Phones only send button/stick events; the server validates and relays them. No full-state streaming.
* **Adding a game:** add an entry to `shared/catalog.ts` (players, screen mode, controller layout), create `client/src/games/<id>/index.ts` implementing `GameModule`, and register it in `games/registry.ts`. The room system never changes.

To rename the brand, change `BRAND` in `shared/catalog.ts` (plus `<title>` in `client/index.html`).
