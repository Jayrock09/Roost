# Roost

Turn-based mini-games that live in a link. Make a move, tap Send, paste the link in any chat. It unfurls into the live board (Discord, Slack, iMessage, WhatsApp, ...) and your friend taps it to play their turn. No accounts and no database for game state: the whole position is inside the URL.

Games: **Connect 4**, **Checkers**, **8-Ball Pool** (real physics, shaded 2D art).

## Deploy for free: GitHub + Cloudflare Workers

Everything below fits Cloudflare's free plan. Nothing here needs a card or a paid plan.

1. **Put the project on GitHub.** Create a new repository and push this folder (or use "Add file > Upload files" in the GitHub web UI). `node_modules` is ignored.
2. **Connect it to Cloudflare.** In the Cloudflare dashboard go to Workers & Pages, create a new Worker, and choose "Import a repository" (Workers Builds). Pick your repo and use:
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
   - The Worker name must stay `roost`, matching `wrangler.jsonc`. (Menu names in the dashboard change now and then; look for the Git/repository import option.)
3. **KV storage.** `wrangler.jsonc` points at a free Workers KV namespace called `roost-previews`. If you deploy to a different Cloudflare account, create a KV namespace with that name (dashboard: Storage & Databases, KV) and replace the `id` in `wrangler.jsonc`.
4. **Open it.** Your site is at `https://roost.<your-subdomain>.workers.dev`. Check `/healthz`. From then on, every push to GitHub redeploys it.

Optional: add a custom domain in Cloudflare and set `PUBLIC_URL` in `wrangler.jsonc` to it.

### How previews work on the free plan

Cloudflare's free Workers plan allows about 10 ms of CPU per request, and drawing a board image takes 100-500 ms. So the server never draws images. When you make a move, **your browser draws the preview card** (the same SVG renderer as the game) and uploads it as a small JPEG to KV. The Worker just serves it back. If no image was uploaded for a position, the link still works and shows a generic Roost card.

Free-plan limits to know (from Cloudflare's docs): 100,000 Worker requests per day, 1,000 KV writes per day (one per move sent), 1 GB KV storage. Previews expire after 14 days. Anyone can upload a preview for a valid position, but uploads are write-once and PNG/JPEG-checked, so the first one (yours, made before you share the link) wins. Someone spamming valid positions could use up the daily write limit; that only affects new previews.

## What people see when you paste a link

| Where | What |
| --- | --- |
| Discord | Component embed (board, status, "Play your move" button), with standard link-preview tags as fallback |
| Slack | Large image unfurl of the exact board |
| iMessage, WhatsApp, Telegram, Messenger, X | The board as the rich link preview |
| On tap | The full interactive game in the browser |

These platforms won't play an iframe inside the message (Discord plays only direct video files, Slack only allowlisted providers), so a tap-to-open card is what works everywhere. The Discord component embed follows Discord's docs but hasn't been tested in a real server yet.

## Turns without accounts

Each browser gets a random id. The creator is side 1. Whoever opens the link next claims side 2. A player who just moved can't move again from the same link. In a group chat, anyone can take the open seat.

Because state lives in the link, two people could branch from the same old link. A linear history would need a small game store.

## Run locally

```bash
npm install
npm run dev          # Node server on http://localhost:3000 (draws previews server-side)
npm run dev:worker   # the Cloudflare Worker locally via wrangler (browser-drawn previews)
npm test             # engine and rules tests
```

Other hosts: `server/index.js` is a plain Node server (any Node 20+ host) and `api/index.js` + `vercel.json` deploy to Vercel. Both draw previews on the server, so they don't need the browser upload.

`npm run build -- --standalone` writes `dist/roost-standalone.html`, a single offline pass-and-play file.

## Layout

```
shared/    engines, SVG renderers, link codec, request handler (used everywhere)
  games/   c4.js, checkers.js, pool.js
worker/    Cloudflare Worker (free plan): pages, KV preview storage
server/    Node server alternative     api/  Vercel alternative
client/    UI, input, animation, sound, browser-side preview drawing
test/      rule tests, preview renderer, Playwright smoke tests
```

## Adding a game

Export an object with `id, name, tagline, sides, viewBox, init, valid, status, render` (see `shared/games/c4.js`), register it in `shared/core.js`, and write a small controller in `client/`.

## Next steps

- Discord Activity (Embedded App SDK) for real in-voice-channel play, reusing the same engines and renderers.
- More games: chess, Gomoku, Battleship, Dots and Boxes, mini golf, darts.
- Pool: spin, called pockets, replay of the opponent's last shot.

## Licenses

DejaVu Sans Bold (`public/fonts/`, plus a subset embedded in `client/fontdata.js`) is used under the DejaVu/Bitstream Vera license, which allows redistribution.
