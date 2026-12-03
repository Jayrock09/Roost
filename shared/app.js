// Platform-neutral request handler used by BOTH the Node server and the Cloudflare Worker.
// It only uses web-standard APIs (no Buffer, no fs), so it runs anywhere.
//
//   handle({ path, search, base, renderPng }) -> { status, type, cache, body } | null
//   `renderPng(svg, key)` is supplied by the host (resvg-js on Node, resvg-wasm on Workers) and may be async.
//   Returns null for paths it doesn't own (static files); the host decides what to do with those.

import { GAMES, decodeState, encodeState, status, esc } from './core.js';
import { previewSVG, homePreviewSVG } from './preview.js';

const ACCENT = (hex) => parseInt(hex.replace('#', ''), 16);
const sentence = (...parts) => parts.filter(Boolean).map((x) => (/[.!?]$/.test(x) ? x : x + '.')).join(' ');
const byteLength = (s) => new TextEncoder().encode(s).length;

export function shell({ title, description, image, url, themeColor, extraHead = '', oembed, imageType = 'image/png' }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="${themeColor}">
<meta property="og:site_name" content="Roost">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:image:secure_url" content="${esc(image)}">
<meta property="og:image:type" content="${imageType}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(title)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(image)}">
${oembed ? `<link rel="alternate" type="application/json+oembed" href="${esc(oembed)}" title="${esc(title)}">` : ''}
${extraHead}
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icon.png">
<link rel="stylesheet" href="/style.css">
</head>
<body>
<div id="app"><noscript>Roost needs JavaScript to play. The board image above is the current position.</noscript></div>
<script type="module" src="/client.js"></script>
</body>
</html>`;
}

/** Discord "component embed": board image + status + a Play button. Payload must stay under 3000 bytes. */
function discordEmbed({ game, st, s, imgUrl, playUrl }) {
  const payload = {
    component: {
      type: 17,
      accent_color: ACCENT(s.side != null ? game.sides[s.side].color : '#6c8cff'),
      components: [
        { type: 10, content: `# ${game.name}\n**${s.text}**\n${s.sub || ''}`.slice(0, 400) },
        { type: 12, items: [{ media: { url: imgUrl }, description: `${game.name}: ${s.text}`.slice(0, 200) }] },
        { type: 1, components: [{ type: 2, style: 5, url: playUrl, label: st.w !== undefined ? 'View game' : 'Play your move' }] },
      ],
    },
  };
  const json = JSON.stringify(payload).replace(/</g, '\\u003c');
  if (byteLength(json) > 2900) return '';
  return `<script id="discord:component-embed" type="application/json">${json}</script>`;
}

const html = (body, status = 200, cache = 'no-cache') => ({ status, type: 'text/html; charset=utf-8', cache, body });
const png = (body, cache) => ({ status: 200, type: 'image/png', cache, body });

export async function handle({ path, search = '', base, renderPng, clientPreviews = false }) {
  const upMeta = clientPreviews ? '<meta name="roost-previews" content="/api/preview">\n' : '';
  const homeShell = (status = 200) => html(shell({
    extraHead: upMeta,
    title: 'Roost: mini games that live in a link',
    description: 'Connect 4, Checkers and 8-Ball Pool. Send a move as a link and your friend taps to play their turn.',
    image: `${base}/img/home.png`, url: base, themeColor: '#6c8cff',
  }), status);

  let m;
  if ((m = /^\/g\/([^/]+)\/([^/]+)\/?$/.exec(path))) {
    const st = decodeState(m[2]);
    if (!st || st.g !== m[1]) return html(shell({
      title: 'Game not found · Roost', description: 'This game link is invalid or was cut off when it was pasted.',
      image: `${base}/img/home.png`, url: base, themeColor: '#6c8cff',
    }), 404);
    const game = GAMES[st.g], s = status(st);
    const code = encodeState(st);
    const ext = clientPreviews ? 'jpg' : 'png';
    const playUrl = `${base}/g/${st.g}/${code}`, imgUrl = `${base}/img/${st.g}/${code}.${ext}`;
    const over = st.w !== undefined;
    return html(shell({
      title: `${game.name}: ${s.text}`,
      description: sentence(s.sub, over ? 'Tap to see the final board.' : 'Tap to play your move.'),
      image: imgUrl, imageType: clientPreviews ? 'image/jpeg' : 'image/png', url: playUrl, themeColor: s.side != null ? game.sides[s.side].color : '#6c8cff',
      oembed: `${base}/oembed?url=${encodeURIComponent(playUrl)}`,
      extraHead: upMeta + discordEmbed({ game, st, s, imgUrl, playUrl }),
    }), 200, 'public, max-age=300');
  }

  if (path === '/img/home.png') return png(await renderPng(homePreviewSVG(), 'home'), 'public, max-age=86400');

  if ((m = /^\/img\/([^/]+)\/(.+)\.png$/.exec(path))) {
    const st = decodeState(m[2]);
    if (!st || st.g !== m[1]) return { status: 404, type: 'text/plain', cache: 'no-cache', body: 'Not found' };
    return png(await renderPng(previewSVG(st), `${st.g}:${m[2]}`), 'public, max-age=31536000, immutable');
  }

  if (path === '/oembed') {
    try {
      const u = new URL(new URLSearchParams(search).get('url') || '');
      const mm = /^\/g\/([^/]+)\/([^/?#]+)/.exec(u.pathname);
      const st = mm && decodeState(mm[2]);
      if (!st) return { status: 404, type: 'application/json', cache: 'no-cache', body: '{"error":"not found"}' };
      const game = GAMES[st.g], s = status(st);
      const img = `${base}/img/${st.g}/${mm[2]}.${clientPreviews ? 'jpg' : 'png'}`;
      return { status: 200, type: 'application/json', cache: 'public, max-age=300', body: JSON.stringify({
        version: '1.0', type: 'photo', title: `${game.name}: ${s.text}`, provider_name: 'Roost', provider_url: base,
        author_name: game.name, url: img, width: 1200, height: 630, thumbnail_url: img, thumbnail_width: 1200, thumbnail_height: 630,
      }) };
    } catch { return { status: 400, type: 'application/json', cache: 'no-cache', body: '{"error":"bad url"}' }; }
  }

  if (path === '/healthz') return { status: 200, type: 'application/json', cache: 'no-cache', body: '{"ok":true}' };
  if (path === '/') return homeShell();
  if ((m = /^\/new\/([^/]+)\/?$/.exec(path))) return GAMES[m[1]] ? homeShell() : { status: 302, redirect: '/' };
  return null;
}

export { homeShellFor };
function homeShellFor(base) {
  return shell({
    title: 'Roost: mini games that live in a link',
    description: 'Connect 4, Checkers and 8-Ball Pool. Send a move as a link and your friend taps to play their turn.',
    image: `${base}/img/home.png`, url: base, themeColor: '#6c8cff',
  });
}
