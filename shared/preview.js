// Builds the 1200x630 link-preview card (an SVG that the server rasterizes to PNG).
// It nests the real game renderer, so the card always shows the true board position.
import { GAMES, GAME_LIST, createGame, status, esc } from './core.js';
import { logo } from './brand.js';

const FAM = `font-family="DejaVu Sans, Arial, sans-serif"`;
const FONT = `${FAM} font-weight="700"`;

function inner(svg) {
  return svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
}
function nested(game, st, x, y, w, h) {
  const [vw, vh] = game.viewBox;
  return `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${vw} ${vh}" preserveAspectRatio="xMidYMid meet">${inner(game.render(st))}</svg>`;
}
function wrap(text, max) {
  const words = String(text).split(/\s+/), lines = [];
  let cur = '';
  for (const w of words) {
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

export function previewSVG(st) {
  const game = GAMES[st.g];
  const s = status(st);
  const accent = s.side != null ? game.sides[s.side].color : '#8e98c4';
  const over = st.w !== undefined;
  const head = wrap(s.text, 13);
  const sub = wrap(s.sub || '', 24).slice(0, 3);
  let y = 300;
  let titleSvg = '';
  head.forEach((line, i) => { titleSvg += `<text x="800" y="${y + i * 50}" font-size="44" fill="#fff" ${FONT}>${esc(line)}</text>`; });
  y += head.length * 50 + 6;
  let subSvg = '';
  sub.forEach((line, i) => { subSvg += `<text x="800" y="${y + i * 30}" font-size="22" fill="#a4aed6" ${FAM} font-weight="400">${esc(line)}</text>`; });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
${bg(accent)}
${nested(game, st, 24, 20, 740, 590)}
<g transform="translate(800 52)">${logo(44, 'pvl')}<text x="58" y="31" font-size="26" fill="#fff" ${FONT}>Roost</text></g>
<text x="800" y="150" font-size="17" letter-spacing="2.5" fill="#7f89b8" ${FONT}>${esc(game.name.toUpperCase())}</text>
<circle cx="812" cy="${210}" r="12" fill="${accent}"/><circle cx="812" cy="210" r="12" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2"/>
<text x="838" y="217" font-size="19" fill="#c9d1f5" ${FAM} font-weight="400">${over ? 'Game over' : 'Up next'}</text>
${titleSvg}
${subSvg}
<g transform="translate(800 540)">
  <rect width="${over ? 250 : 292}" height="56" rx="28" fill="url(#pv-pill)"/>
  <text x="${over ? 125 : 146}" y="36" text-anchor="middle" font-size="22" fill="#fff" ${FONT}>${over ? 'View result' : 'Tap to play your move'}</text>
</g>
</svg>`;
}

export function homePreviewSVG() {
  const cards = GAME_LIST.map((g, i) => nested(g, createGame(g.id, 'x'), 40 + i * 385, 215, 370, 360)).join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
${bg('#7c9cff')}
<g transform="translate(48 40)">${logo(60, 'hpl')}<text x="78" y="43" font-size="40" fill="#fff" ${FONT}>Roost</text></g>
<text x="48" y="170" font-size="26" fill="#c9d1f5" ${FAM} font-weight="400">Mini games that live in a link. Paste one in any chat.</text>
${cards}
</svg>`;
}
