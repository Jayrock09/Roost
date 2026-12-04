// 1200x630 link-preview cards, rasterized once at build time (build.js) to public/og/<game>.png.
// Rooms share one permanent link, so previews are per game, not per position.
import { GAME_LIST, createGame, esc } from './core.js';
import { logo } from './brand.js';

const FAM = `font-family="DejaVu Sans, Arial, sans-serif"`;
const FONT = `${FAM} font-weight="700"`;

const inner = (svg) => svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
function nested(game, st, x, y, w, h) {
  const [vw, vh] = game.viewBox;
  return `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${vw} ${vh}" preserveAspectRatio="xMidYMid meet">${inner(game.render(st))}</svg>`;
}
function wrap(text, max) {
  const lines = [];
  let cur = '';
  for (const w of String(text).split(/\s+/)) {
    if ((cur + ' ' + w).trim().length > max && cur) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur);
  return lines;
}
const bg = (glow) => `<defs>
<linearGradient id="pv-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0c1226"/><stop offset="1" stop-color="#1b2146"/></linearGradient>
<radialGradient id="pv-glow" cx=".28" cy=".5" r=".6"><stop offset="0" stop-color="${glow}" stop-opacity=".30"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>
<linearGradient id="pv-pill" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7c9cff"/><stop offset="1" stop-color="#6a63f5"/></linearGradient>
</defs>
<rect width="1200" height="630" fill="url(#pv-bg)"/><rect width="1200" height="630" fill="url(#pv-glow)"/>`;

export function gameCardSVG(game) {
  const st = createGame(game.id, ['a', 'b']);
  const tag = wrap(game.tagline, 22).slice(0, 3);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
${bg(game.sides[0].color)}
${nested(game, st, 24, 20, 740, 590)}
<g transform="translate(800 52)">${logo(44, 'pvl')}<text x="58" y="31" font-size="26" fill="#fff" ${FONT}>Roost</text></g>
<text x="800" y="170" font-size="17" letter-spacing="2.5" fill="#7f89b8" ${FONT}>PLAY WITH A FRIEND</text>
<text x="800" y="238" font-size="${game.name.length > 11 ? 46 : 56}" fill="#fff" ${FONT}>${esc(game.name)}</text>
${tag.map((l, i) => `<text x="800" y="${288 + i * 32}" font-size="23" fill="#a4aed6" ${FAM} font-weight="400">${esc(l)}</text>`).join('')}
<g transform="translate(800 500)">
  <rect width="320" height="62" rx="31" fill="url(#pv-pill)"/>
  <text x="160" y="40" text-anchor="middle" font-size="23" fill="#fff" ${FONT}>Tap to join the game</text>
</g>
</svg>`;
}

export function homePreviewSVG() {
  const pick = GAME_LIST.slice(0, 3);
  const cards = pick.map((g, i) => nested(g, createGame(g.id, ['x', 'y']), 40 + i * 385, 235, 370, 360)).join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
${bg('#7c9cff')}
<g transform="translate(48 40)">${logo(60, 'hpl')}<text x="78" y="43" font-size="40" fill="#fff" ${FONT}>Roost</text></g>
<text x="48" y="170" font-size="27" fill="#c9d1f5" ${FAM} font-weight="400">Play games with friends in any chat.</text>
<text x="48" y="206" font-size="20" fill="#8590c0" ${FAM} font-weight="400">Chess · Connect 4 · Checkers · Reversi · 8-Ball Pool · Gomoku · Dots &amp; Boxes</text>
${cards}
</svg>`;
}
