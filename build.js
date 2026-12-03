// Bundles the browser client (and shared game code) into public/client.js, and copies the CSS.
// Run with `--standalone` to also emit dist/roost-standalone.html: a single offline file (pass & play only).
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { logo } from './shared/brand.js';

fs.mkdirSync('public', { recursive: true });
fs.copyFileSync('client/style.css', 'public/style.css');
fs.writeFileSync('public/icon.svg', logo(256, 'ic'));
{
  // generic card used for the site itself and as a fallback when a position has no uploaded preview
  const { homePreviewSVG } = await import('./shared/preview.js');
  const { Resvg: R } = await import('@resvg/resvg-js');
  fs.writeFileSync('public/og-home.png', new R(homePreviewSVG(), { fitTo: { mode: 'width', value: 1200 },
    font: { fontFiles: ['public/fonts/DejaVuSans-Bold.ttf'], loadSystemFonts: false, defaultFontFamily: 'DejaVu Sans' } }).render().asPng());
}
const { Resvg } = await import('@resvg/resvg-js');
fs.writeFileSync('public/icon.png', new Resvg(logo(180, 'ic'), { fitTo: { mode: 'width', value: 180 } }).render().asPng());

await build({
  entryPoints: ['client/main.js'], bundle: true, format: 'esm', minify: true,
  outfile: 'public/client.js', define: { __STANDALONE__: 'false' }, target: 'es2020', logLevel: 'info',
});

if (process.argv.includes('--standalone')) {
  fs.mkdirSync('dist', { recursive: true });
  const out = await build({
    entryPoints: ['client/main.js'], bundle: true, format: 'iife', minify: true, write: false,
    define: { __STANDALONE__: 'true' }, target: 'es2020', logLevel: 'silent',
  });
  const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const css = fs.readFileSync('client/style.css', 'utf8');
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Roost</title><style>${css}</style></head><body><div id="app"></div><script>${js}</script></body></html>`;
  fs.writeFileSync(path.join('dist', 'roost-standalone.html'), html);
  console.log('standalone ->', 'dist/roost-standalone.html', (html.length / 1024).toFixed(0) + ' KB');
}
