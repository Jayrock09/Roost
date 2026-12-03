import { Resvg } from '@resvg/resvg-js';
import fs from 'node:fs';
import { GAMES, createGame } from '../shared/core.js';
import { previewSVG, homePreviewSVG } from '../shared/preview.js';
import { c4 } from '../shared/games/c4.js';
import { checkers } from '../shared/games/checkers.js';
import { pool } from '../shared/games/pool.js';

const png = (svg, name) => {
  const t = Date.now();
  const out = new Resvg(svg, { fitTo: { mode: 'width', value: 1200 }, font: { fontFiles: ['public/fonts/DejaVuSans-Bold.ttf'], loadSystemFonts: false, defaultFontFamily: 'DejaVu Sans' } }).render().asPng();
  fs.writeFileSync(`test/out/${name}.png`, out);
  console.log(name, out.length, 'bytes', Date.now() - t, 'ms');
};

// deterministic pseudo-random
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// connect 4 mid-game then a win
let s = createGame('c4', 'A');
for (const col of [3, 3, 4, 2, 4, 4, 5, 2, 2, 5, 1, 3]) s = c4.move(s, col) || s;
png(previewSVG(s), 'c4-mid');
let w = createGame('c4', 'A');
for (const col of [0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3]) w = c4.move(w, col);
png(previewSVG(w), 'c4-win');

// checkers: play ~24 random plies
let k = createGame('checkers', 'A');
for (let i = 0; i < 24; i++) { const m = checkers.legalMoves(k); if (!m.length) break; k = checkers.move(k, m[Math.floor(rnd() * m.length)].path); }
png(previewSVG(k), 'checkers-mid');

// pool: break, then a couple of shots
let p = createGame('pool', 'A');
let r = pool.shoot(p, { a: 0, pw: 1 }); p = r.next; console.log('break pocketed', r.result.pocketed, 'frames', r.result.frames.length, 'turn', p.t, p.d.nt);
png(previewSVG(p), 'pool-break');
for (let i = 0; i < 4; i++) { r = pool.shoot(p, { a: (rnd() - 0.5) * 2.5, pw: 0.3 + rnd() * 0.5 }, p.d.bih ? [250, 250] : undefined); p = r.next; }
console.log('after shots sg', p.d.sg, 'pk', p.d.pk, 'bih', p.d.bih, pool.status(p));
png(previewSVG(p), 'pool-mid');
png(homePreviewSVG(), 'home');
