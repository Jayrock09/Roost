# Roost

Play games with friends in any chat. Pick a game, send **one link**, and play live. No app, no account.

Games: Chess, Connect 4, Checkers, Reversi, 8-Ball Pool, Gomoku, Dots & Boxes. Every game has shaded 2D art, sound effects, animated moves and a phone-first layout. Pass & play on one device works too.

## How it works

- **One link per game.** "Play a friend" creates a room at `/r/ABC123`. Both players keep using that same link for the whole game. Moves appear on the other screen instantly over a WebSocket.
- **Anyone can join.** The first two people to open the link become the players; everyone after that watches live.
- **The server is the referee.** Each room is a Cloudflare Durable Object that runs the same game engine as the browser and rejects illegal moves, so nobody can cheat or skip a turn.
- **Link previews.** Pasting the link into Discord, Slack, iMessage and similar apps shows a game card plus a line like "Sparrow 94 invited you to play Chess".
- **Identity.** A random id and a bird name are stored in each browser (tap your name to change it). There are no accounts. If someone clears their browser data, they come back as a spectator.
- **Rooms live for two weeks** after the last move, then delete themselves.

Two tabs in the **same browser** count as the same player. To test alone, use a private window or a second device.

## Free hosting (Cloudflare Workers + GitHub, no credit card)

1. Push this repo to GitHub.
2. Cloudflare dashboard → **Workers & Pages → Create → Import a repository** → pick the repo.
3. Build command `npm run build`, deploy command `npx wrangler deploy`, Worker name `roost`.
4. Open the Worker's **Settings → Domains & Routes** and make sure the `workers.dev` URL is enabled.

Every push to `main` redeploys. The first deploy creates the `Room` Durable Object (SQLite-backed, which is the kind available on the free plan) from `wrangler.jsonc`.

### Free-plan limits

- Durable Objects on the Free plan: 100,000 requests per day, with WebSocket messages counted at a 20:1 ratio. A normal game uses a few dozen. If a daily limit is exceeded, operations **fail instead of billing** and reset at 00:00 UTC.
- Workers: 100,000 requests per day.
- Anyone can create rooms, so a bot could burn the daily quota. That only makes new games fail until the reset; it can't cost money.

## Local development

```bash
npm install
npm run dev        # builds, then runs the Worker + Durable Object locally on http://localhost:8787
npm test           # engine, chess perft and room tests
node build.js --standalone   # also writes dist/roost-standalone.html (offline pass & play only)
```

Browser tests (Playwright, needs `npm run dev` running): `python3 test/rooms.py`. Board art snapshots: `node test/render-games.mjs`.

## Layout

```
shared/         game engines + SVG renderers (run in the browser AND in the Durable Object)
  core.js         game registry and the common game interface
  room.js         pure room logic: seating, turns, rematch, resign (unit-tested)
  games/          c4, chess, checkers, reversi, pool, gomoku, dots
worker/         index.js (routes, static files) and room-do.js (the Durable Object)
client/         router, room screen, one controller per game, sounds, CSS
build.js        bundles the client and renders link-preview cards to public/og/
```

## Adding a game

Add `shared/games/<id>.js` exporting `{ id, name, tagline, sides, viewBox, init, apply, status, render }` (see `core.js` for the contract), a controller in `client/<id>.js` with `set` / `replay`, and register both in `shared/core.js` and `client/main.js`.

## Ideas for next

Battleship (needs hidden state; the engine contract already has `view(st, seat)` for it), a Discord Activity wrapper, move history/undo requests, spin and replays for pool.

## Licenses

Code: MIT. Bundled DejaVu Sans Bold (used only to render link-preview cards at build time) is under the Bitstream Vera / DejaVu license.
