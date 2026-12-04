// Gomoku interaction: tap an intersection to preview the stone, tap it again to place it (the board is dense on phones).
import { gomoku as game, GM_GEOM as G } from '../shared/games/gomoku.js';
import { sfx } from './audio.js';

export function gomokuController({ host, onMove, hint }) {
  let state, interactive = false, busy = false, ghost = null, gen = 0;

  function paint() {
    host.innerHTML = game.render(state, { interactive, ghost });
    if (!interactive) return;
    host.querySelector('svg').addEventListener('click', (e) => {
      const t = e.target.closest?.('[data-sq]');
      if (!t || busy) return;
      tap(Number(t.getAttribute('data-sq')));
    });
  }

  function pop(idx) {
    const el = host.querySelector('#gm-s' + idx);
    if (!el?.animate) return;
    const x = G.pt(idx % G.N), y = G.pt(Math.floor(idx / G.N));
    sfx.land();
    el.animate([
      { transform: `translate(${x}px, ${y}px) scale(1.8)`, opacity: 0 },
      { transform: `translate(${x}px, ${y}px) scale(1)`, opacity: 1 },
    ], { duration: 240, easing: 'cubic-bezier(.2,.7,.3,1)' });
  }

  function tap(sq) {
    if (ghost !== sq) { ghost = sq; sfx.slide(); paint(); hint?.('Tap the same spot again to place your stone.'); return; }
    const r = game.apply(state, sq);
    if (!r) return;
    const prev = state;
    ghost = null; state = r.next;
    host.innerHTML = game.render(state, { interactive: false });
    pop(sq);
    if (state.w !== undefined && state.w !== 2) sfx.win();
    onMove(state, prev, sq);
  }

  return {
    set(st, opts = {}) { gen++; state = st; interactive = !!opts.interactive; busy = false; ghost = null; paint(); },
    async replay(prev, sq, next, opts = {}) {
      gen++;
      state = next; interactive = !!opts.interactive; ghost = null; paint();
      pop(sq);
      if (next.w !== undefined && next.w !== 2) sfx.win();
    },
    destroy() { host.innerHTML = ''; },
  };
}
