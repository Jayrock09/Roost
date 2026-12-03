// Cloudflare Worker (free plan friendly). Every request here does only light CPU work:
//   - game-link pages: tiny HTML with embed meta tags
//   - preview images: read from Workers KV (the PLAYER'S browser draws and uploads them, see client/preview-upload.js)
//   - everything else: static files from ./public
import { handle } from '../shared/app.js';
import { decodeState } from '../shared/core.js';

const TTL = 60 * 60 * 24 * 14;          // previews expire after 14 days (keeps KV well under the 1 GB free cap)
const MAX_BYTES = 450_000;
const JPEG_MAGIC = [0xff, 0xd8, 0xff];

async function keyFor(game, code) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${game}/${code}`));
  return 'p:' + [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const text = (body, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const base = (env.PUBLIC_URL || url.origin).replace(/\/$/, '');
    let m;

    // ---- upload a preview card (write-once per position) ----
    if ((m = /^\/api\/preview\/([^/]+)\/([^/]+)$/.exec(url.pathname))) {
      if (request.method !== 'PUT') return text('Method not allowed', 405);
      const origin = request.headers.get('origin');
      if (origin && new URL(origin).host !== url.host) return text('Forbidden', 403);
      const st = decodeState(m[2]);
      if (!st || st.g !== m[1]) return text('Bad game link', 400);
      if (Number(request.headers.get('content-length') || 0) > MAX_BYTES) return text('Too large', 413);
      const buf = await request.arrayBuffer();
      if (buf.byteLength < 100 || buf.byteLength > MAX_BYTES) return text('Bad size', 413);
      const head = new Uint8Array(buf, 0, 3);
      if (!JPEG_MAGIC.every((v, i) => head[i] === v)) return text('JPEG only', 415);
      const key = await keyFor(m[1], m[2]);
      if (await env.PREVIEWS.get(key, { type: 'stream' })) return text('exists', 200);   // first upload wins
      await env.PREVIEWS.put(key, buf, { expirationTtl: TTL });
      return text('stored', 201);
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') return text('Method not allowed', 405);

    // ---- preview image: stored card, or a generic one if nobody uploaded it ----
    if (url.pathname === '/img/home.png') return env.ASSETS.fetch(new Request(`${url.origin}/og-home.png`));
    if ((m = /^\/img\/([^/]+)\/(.+)\.(?:jpg|png)$/.exec(url.pathname))) {
      const st = decodeState(m[2]);
      if (!st || st.g !== m[1]) return text('Not found', 404);
      const hit = await env.PREVIEWS.get(await keyFor(m[1], m[2]), { type: 'arrayBuffer', cacheTtl: 3600 });
      if (hit) return new Response(hit, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=31536000, immutable' } });
      const fb = await env.ASSETS.fetch(new Request(`${url.origin}/og-home.png`));
      return new Response(fb.body, { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=60' } });
    }

    const r = await handle({ path: url.pathname, search: url.search.slice(1), base, clientPreviews: true, renderPng: () => { throw new Error('unreachable'); } });
    if (r) {
      if (r.redirect) return Response.redirect(`${url.origin}${r.redirect}`, 302);
      return new Response(r.body, { status: r.status, headers: { 'content-type': r.type, 'cache-control': r.cache } });
    }
    const asset = await env.ASSETS.fetch(request);
    if (asset.status !== 404) return asset;
    const home = await handle({ path: '/', base, clientPreviews: true, renderPng: () => null });
    return new Response(home.body, { status: 404, headers: { 'content-type': home.type } });
  },
};
