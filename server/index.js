// Node server (self-hosting alternative to the Cloudflare Worker). Same routes, same shared handler.
import express from 'express';
import { Resvg } from '@resvg/resvg-js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle, homeShellFor } from '../shared/app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUB = path.join(__dirname, '..', 'public');
const FONT_FILE = path.join(PUB, 'fonts', 'DejaVuSans-Bold.ttf');
const PORT = Number(process.env.PORT) || 3000;

const app = express();
app.set('trust proxy', true);
app.disable('x-powered-by');

const cache = new Map();
function renderPng(svg, key) {
  if (cache.has(key)) { const v = cache.get(key); cache.delete(key); cache.set(key, v); return v; }
  const png = new Resvg(svg, {
    fitTo: { mode: 'width', value: 1200 },
    font: { fontFiles: [FONT_FILE], loadSystemFonts: false, defaultFontFamily: 'DejaVu Sans' },
  }).render().asPng();
  cache.set(key, png);
  if (cache.size > 500) cache.delete(cache.keys().next().value);
  return png;
}

const baseUrl = (req) => (process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');

app.use(async (req, res, next) => {
  const r = await handle({ path: req.path, search: req.url.split('?')[1] || '', base: baseUrl(req), renderPng });
  if (!r) return next();
  if (r.redirect) return res.redirect(r.redirect);
  res.status(r.status).set('Cache-Control', r.cache).type(r.type).send(r.body instanceof Uint8Array ? Buffer.from(r.body) : r.body);
});
app.use(express.static(PUB, { maxAge: '1h' }));
app.use((req, res) => res.status(404).type('html').send(homeShellFor(baseUrl(req))));

app.listen(PORT, () => console.log(`Roost listening on :${PORT}${process.env.PUBLIC_URL ? ` (public url ${process.env.PUBLIC_URL})` : ''}`));
