// Cloudflare Worker: static files + live game rooms.
//   POST /api/rooms          create a room -> { code }
//   GET  /ws/:code           WebSocket into that room's Durable Object
//   GET  /r/:code            the page people open from a shared link (with link-preview tags)
//   GET  /img/card/:game.png static preview card
import { GAMES } from '../shared/core.js';
import { homeHtml, roomHtml } from '../shared/app.js';

export { Room } from './room-do.js';

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';        // no 0/O/1/I/L: easy to read aloud
const makeCode = () => {
  const a = new Uint8Array(6);
  crypto.getRandomValues(a);
  return [...a].map((v) => ALPHABET[v % ALPHABET.length]).join('');
};
const CODE_RE = /^[A-Z0-9]{6}$/;

const text = (body, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const html = (body, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' } });
const roomStub = (env, code) => env.ROOMS.get(env.ROOMS.idFromName(code));

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const base = (env.PUBLIC_URL || url.origin).replace(/\/$/, '');
    const path = url.pathname;
    let m;

    if (path === '/api/rooms') {
      if (request.method !== 'POST') return text('Method not allowed', 405);
      const origin = request.headers.get('origin');
      if (origin && new URL(origin).host !== url.host) return text('Forbidden', 403);
      let body;
      try { body = await request.json(); } catch { return text('Bad request', 400); }
      if (!body || !GAMES[body.game]) return text('Unknown game', 400);
      for (let tries = 0; tries < 5; tries++) {
        const code = makeCode();
        try {
          const res = await roomStub(env, code).fetch('https://room/init', { method: 'POST', body: JSON.stringify({ code, game: body.game }) });
          if (res.status === 201) return json({ code });
        } catch (e) {
          // Free-plan daily limits make Durable Object calls fail instead of billing.
          return json({ error: 'busy' }, 503);
        }
      }
      return json({ error: 'busy' }, 503);
    }

    if ((m = /^\/ws\/([A-Za-z0-9]{6})$/.exec(path))) {
      if (request.headers.get('Upgrade') !== 'websocket') return text('Expected WebSocket', 426);
      const origin = request.headers.get('origin');
      if (origin && new URL(origin).host !== url.host) return text('Forbidden', 403);
      return roomStub(env, m[1].toUpperCase()).fetch(request);
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') return text('Method not allowed', 405);

    if ((m = /^\/r\/([A-Za-z0-9]{6})\/?$/.exec(path))) {
      const code = m[1].toUpperCase();
      let res;
      try { res = await roomStub(env, code).fetch('https://room/status'); } catch { res = null; }
      if (res && res.ok) return html(roomHtml(base, code, await res.json()));
      return html(homeHtml(base), 404);                      // unknown or expired room: the app shows a friendly message
    }

    if ((m = /^\/img\/card\/([a-z0-9]+)\.png$/.exec(path))) {
      if (!GAMES[m[1]]) return text('Not found', 404);
      const r = await env.ASSETS.fetch(new Request(`${url.origin}/og/${m[1]}.png`));
      return new Response(r.body, { status: r.status, headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' } });
    }
    if (path === '/img/home.png') {
      const r = await env.ASSETS.fetch(new Request(`${url.origin}/og-home.png`));
      return new Response(r.body, { status: r.status, headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' } });
    }

    if (path === '/healthz') return json({ ok: true });
    if (path === '/' || /^\/(local|new)\/[a-z0-9]+\/?$/.test(path)) return html(homeHtml(base));

    const asset = await env.ASSETS.fetch(request);
    if (asset.status !== 404) return asset;
    return html(homeHtml(base), 404);
  },
};
