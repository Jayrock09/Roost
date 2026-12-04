// Reversi interaction: tap a highlighted square; the new disc pops in and flipped discs turn over one by one.
import { reversi as game, RV_GEOM as G } from '../shared/games/reversi.js';
import { sfx } from './audio.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function reversiController({ host, onMove, hint }) {
  let state, interactive = false, busy = false, gen = 0;

  function paint() {
    host.innerHTML = game.render(state, { interactive });
    if (!interactive) return;
    host.querySelector('svg').addEventListener('click', (e) => {
      const t = e.target.closest?.('[data-sq]');
      if (!t || busy) return;
      tap(Number(t.getAttribute('data-sq')));
    });
  }

  // prev board -> new disc pops in, flipped discs turn over in sequence
  async function animate(prev, next) {
    host.innerHTML = game.render(prev, { interactive: false });
    const svg = host.querySelector('svg');
    const tmp = document.createElement('div');
    tmp.innerHTML = game.render(next, { interactive: false });
    const nsvg = tmp.querySelector('svg');
    const idx = next.d.lm, xy = (i) => [G.cx(i & 7), G.cx(i >> 3)];
    const fresh = nsvg.querySelector('#rv-d' + idx);
    if (!fresh || !svg.animate) return;
    const [px, py] = xy(idx);
    svg.appendChild(fresh);
    sfx.land();
    fresh.animate([
      { transform: `translate(${px}px, ${py}px) scale(1.7)`, opacity: 0 },
      { transform: `translate(${px}px, ${py}px) scale(1)`, opacity: 1 },
    ], { duration: 220, easing: 'cubic-bezier(.2,.7,.3,1)' });
    await sleep(160);
    await Promise.all((next.d.fl || []).map(async (i, k) => {
      await sleep(k * 90);
      const old = svg.querySelector('#rv-d' + i), neu = nsvg.querySelector('#rv-d' + i);
      if (!old || !neu) return;
      const [x, y] = xy(i);
      const T = (sx) => `translate(${x}px, ${y}px) scale(${sx}, 1)`;
      sfx.slide();
      await old.animate([{ transform: T(1) }, { transform: T(0.04) }], { duration: 140, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {});
      old.replaceWith(neu);
      await neu.animate([{ transform: T(0.04) }, { transform: T(1) }], { duration: 160, easing: 'ease-out' }).finished.catch(() => {});
    }));
    if (next.w !== undefined && next.w !== 2) sfx.win();
  }

  async function tap(sq) {
    const r = game.apply(state, sq);
    if (!r) { sfx.slide(); hint?.('Play on a highlighted square: it has to flip at least one disc.'); return; }
    busy = true;
    const prev = state;
    await animate(prev, r.next);
    busy = false;
    state = r.next;
    onMove(r.next, prev, sq);
  }

  return {
    set(st, opts = {}) { gen++; state = st; interactive = !!opts.interactive; busy = false; paint(); },
    async replay(prev, sq, next, opts = {}) {
      const g = ++gen;
      state = prev; interactive = false; busy = true;
      await animate(prev, next);
      if (g !== gen) return;
      state = next; interactive = !!opts.interactive; busy = false; paint();
    },
    destroy() { host.innerHTML = ''; },
  };
}
