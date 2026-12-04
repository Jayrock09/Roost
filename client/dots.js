// Dots & Boxes interaction: tap an open edge to draw it; claimed boxes pop in.
import { dots as game, DB_GEOM as G } from '../shared/games/dots.js';
import { sfx } from './audio.js';

export function dotsController({ host, onMove }) {
  let state, interactive = false, gen = 0;

  function paint() {
    host.innerHTML = game.render(state, { interactive });
    if (!interactive) return;
    host.querySelector('svg').addEventListener('click', (e) => {
      const t = e.target.closest?.('[data-k]');
      if (t) tap({ k: t.getAttribute('data-k'), i: Number(t.getAttribute('data-i')) });
    });
  }

  function flash(prev, next, mv) {
    const line = host.querySelector(`#db-${mv.k}${mv.i}`);
    line?.animate?.([{ strokeWidth: 22, opacity: 0.4 }, { strokeWidth: 12, opacity: 1 }], { duration: 200, easing: 'ease-out' });
    let got = 0;
    for (let i = 0; i < 25; i++) if (prev.d.o[i] === '0' && next.d.o[i] !== '0') {
      got++;
      const el = host.querySelector('#db-b' + i), r = Math.floor(i / G.B), c = i % G.B;
      const cx = G.px(c) + G.GAP / 2, cy = G.px(r) + G.GAP / 2;
      el?.animate?.([{ transform: `translate(${cx}px, ${cy}px) scale(.3) translate(${-cx}px, ${-cy}px)`, opacity: 0 }, { transform: `translate(${cx}px, ${cy}px) scale(1) translate(${-cx}px, ${-cy}px)`, opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.2,.8,.3,1.3)' });
    }
    if (got) sfx.win(); else sfx.land();
    if (next.w !== undefined) setTimeout(sfx.win, 250);
  }

  function tap(mv) {
    const r = game.apply(state, mv);
    if (!r) return;
    const prev = state;
    state = r.next;
    host.innerHTML = game.render(state, { interactive: false });
    flash(prev, state, mv);
    onMove(state, prev, mv);
  }

  return {
    set(st, opts = {}) { gen++; state = st; interactive = !!opts.interactive; paint(); },
    async replay(prev, mv, next, opts = {}) {
      gen++;
      state = next; interactive = !!opts.interactive; paint();
      flash(prev, next, mv);
    },
    destroy() { host.innerHTML = ''; },
  };
}
