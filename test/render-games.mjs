// Renders each game's board to test/out/<id>.png so the art can be eyeballed.
import fs from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { GAME_LIST, createGame } from '../shared/core.js';
const only = process.argv[2];
for (const g of GAME_LIST) {
  if (only && g.id !== only) continue;
  let st = createGame(g.id, ['a', 'b']);
  if (process.argv[3] === 'mid') {
    const seq = { c4: [3,3,4,2,4,4,5], checkers: [[41,32],[18,27],[32,25]], reversi: [19,18,17], gomoku: [112,113,127,98,142,83,157], dots: [{k:'h',i:0},{k:'v',i:0},{k:'h',i:5},{k:'v',i:1}],
      chess: [{f:52,t:36},{f:12,t:28},{f:62,t:45},{f:1,t:18},{f:61,t:34},{f:5,t:26}] }[g.id] || [];
    for (const mv of seq) { const r = g.apply(st, mv, st.t); if (!r) { console.log('bad move', g.id, JSON.stringify(mv)); break; } st = r.next; }
  }
  const svg = g.render(st, { interactive: false });
  fs.writeFileSync(`test/out/${g.id}.svg`, svg);
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: 720 }, font: { fontFiles: ['public/fonts/DejaVuSans-Bold.ttf'], loadSystemFonts: false, defaultFontFamily: 'DejaVu Sans' } }).render().asPng();
  fs.writeFileSync(`test/out/${g.id}.png`, png);
  console.log(g.id, 'ok', png.length);
}
