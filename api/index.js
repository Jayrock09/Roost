// Vercel serverless function. vercel.json rewrites every dynamic route here with ?path=<original path>.
// Same shared handler as the Node server; resvg-js (native) renders the board previews.
import { Resvg } from '@resvg/resvg-js';
import path from 'node:path';
import fs from 'node:fs';
import { handle, homeShellFor } from '../shared/app.js';

const FONT = path.join(process.cwd(), 'public', 'fonts', 'DejaVuSans-Bold.ttf');
const fontOk = fs.existsSync(FONT);
const cache = new Map();   // per warm instance; the CDN caches the PNGs across instances

function renderPng(svg, key) {
  if (cache.has(key)) return cache.get(key);
  const png = new Resvg(svg, {
    fitTo: { mode: 'width', value: 1200 },
    font: { fontFiles: fontOk ? [FONT] : [], loadSystemFonts: !fontOk, defaultFontFamily: 'DejaVu Sans' },
  }).render().asPng();
  cache.set(key, png);
  if (cache.size > 100) cache.delete(cache.keys().next().value);
  return png;
}

export default async function (req, res) {
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const proto = req.headers['x-forwarded-proto'] || 'https';
  const base = (process.env.PUBLIC_URL || `${proto}://${host}`).replace(/\/$/, '');
  const u = new URL(req.url, base);
  const p = u.searchParams.get('path') || '/';
  u.searchParams.delete('path');
  const r = await handle({ path: p.startsWith('/') ? p : '/' + p, search: u.searchParams.toString(), base, renderPng });
  if (!r) { res.statusCode = 404; res.setHeader('content-type', 'text/html; charset=utf-8'); return res.end(homeShellFor(base)); }
  if (r.redirect) { res.statusCode = 302; res.setHeader('location', r.redirect); return res.end(); }
  res.statusCode = r.status;
  res.setHeader('content-type', r.type);
  // Vercel's CDN keys off s-maxage, so mirror max-age into it for the immutable preview images
  res.setHeader('cache-control', r.cache.replace(/max-age=(\d+)/, 'max-age=$1, s-maxage=$1'));
  res.end(r.body instanceof Uint8Array ? Buffer.from(r.body) : r.body);
}
