// HTML shell + link-preview text. Pure functions, no platform APIs.
import { esc } from './core-util.js';

export function shell({ title, description, image, url, themeColor = '#6c8cff' }) {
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
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(title)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(image)}">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icon.png">
<link rel="stylesheet" href="/style.css">
</head>
<body>
<div id="app"><noscript>Roost needs JavaScript to play.</noscript></div>
<script type="module" src="/client.js"></script>
</body>
</html>`;
}

export const HOME_TITLE = 'Roost: play games with friends in any chat';
export const HOME_DESC = 'Chess, Connect 4, Checkers, Reversi, 8-Ball Pool and more. Start a game, send one link, and play live. No app, no account.';

export function homeHtml(base) {
  return shell({ title: HOME_TITLE, description: HOME_DESC, image: `${base}/img/home.png`, url: base });
}

/** Link-preview text for a room, from the public summary (never from hidden game data). */
export function roomHtml(base, code, s) {
  const url = `${base}/r/${code}`;
  let title, description;
  if (s.over) {
    title = s.draw ? `${s.name}: it ended in a draw` : `${s.name}: ${s.winner || 'Someone'} won`;
    description = 'Tap to see the result or play again.';
  } else if (!s.b) {
    title = `${s.a || 'A friend'} invited you to play ${s.name}`;
    description = 'Tap to join. No download or account needed.';
  } else {
    title = `${s.name}: ${s.a} vs ${s.b}`;
    description = s.n ? `Move ${s.n + 1}. Tap to play or watch live.` : 'Tap to play or watch live.';
  }
  return shell({ title, description, image: `${base}/img/card/${s.game}.png`, url });
}
