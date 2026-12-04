// Checkers interaction: tap a piece, tap a highlighted square, pieces slide (and chain-jump) into place.
import { checkers as game, CK_GEOM as G } from '../shared/games/checkers.js';
import { sfx } from './audio.js';

export function checkersController({ host, onMove, hint }) {
  let state, interactive = false, flip = false, busy = false, selected = null, moves = [], gen = 0;

  const center = (i) => {
    let r = i >> 3, c = i & 7;
    if (flip) { r = 7 - r; c = 7 - c; }
    return [G.OFF + c * G.SZ + G.SZ / 2, G.OFF + r * G.SZ + G.SZ / 2];
  };
  const movable = () => [...new Set(moves.map((m) => m.path[0]))];

  function paint() {
    const dests = selected == null ? [] : moves.filter((m) => m.path[0] === selected).map((m) => m.path[m.path.length - 1]);
    host.innerHTML = game.render(state, { flip, interactive, selected, dests, movable: interactive && selected == null ? movable() : [] });
    if (!interactive) return;
    host.querySelector('svg').addEventListener('click', (e) => {
      const t = e.target.closest?.('[data-sq]');
      if (!t || busy) return;
      tap(Number(t.getAttribute('data-sq')));
    });
  }

  function tap(sq) {
    if (selected != null) {
      const ms = moves.filter((m) => m.path[0] === selected && m.path[m.path.length - 1] === sq);
      if (ms.length) return play(ms[0]);
    }
    if (movable().includes(sq)) { selected = sq; sfx.slide(); paint(); return; }
    const mine = state.d.b[sq] !== '.' && ((state.d.b[sq] === 'a' || state.d.b[sq] === 'A') === (state.t === 0));
    if (mine && moves.some((m) => m.caps.length)) hint?.('You have a capture available, so you must jump.');
    selected = null; paint();
  }

  async function slide(m) {
    host.innerHTML = game.render(state, { flip, interactive: false });   // clean board, no markers
    const svg = host.querySelector('svg');
    const el = svg.querySelector(`#ck-p${m.path[0]}`);
    if (!el?.animate) return;
    svg.appendChild(el);                                               // lift above the other pieces
    const pts = m.path.map(center);
    let from = pts[0];
    for (let i = 1; i < pts.length; i++) {
      const to = pts[i];
      const a = el.animate([
        { transform: `translate(${from[0]}px, ${from[1]}px) scale(1)` },
        { transform: `translate(${(from[0] + to[0]) / 2}px, ${(from[1] + to[1]) / 2 - 8}px) scale(1.12)`, offset: 0.5 },
        { transform: `translate(${to[0]}px, ${to[1]}px) scale(1)` },
      ], { duration: m.caps.length ? 280 : 240, easing: 'ease-in-out', fill: 'forwards' });
      if (m.caps.length) {
        const cap = svg.querySelector(`#ck-p${m.caps[i - 1]}`);
        cap?.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 220, delay: 140, fill: 'forwards' });
        setTimeout(() => sfx.jump(i), 200);
      } else sfx.slide();
      await a.finished.catch(() => {});
      from = to;
    }
    sfx.land();
  }

  async function play(m) {
    const next = game.move(state, m.path);
    if (!next) return;
    busy = true;
    const prev = state;
    selected = null;
    await slide(m);
    busy = false;
    state = next;
    moves = [];
    if (next.w !== undefined && next.w !== 2) sfx.win();
    onMove(next, prev, m.path);
  }

  return {
    set(st, opts = {}) {
      gen++;
      state = st; interactive = !!opts.interactive; flip = !!opts.flip; busy = false; selected = null;
      moves = interactive ? game.legalMoves(st) : [];
      paint();
    },
    async replay(prev, path, next, opts = {}) {
      const g = ++gen;
      flip = !!opts.flip; state = prev; interactive = false; busy = true; selected = null; moves = [];
      const m = game.legalMoves(prev).find((x) => x.path.length === path.length && x.path.every((v, i) => v === path[i]));
      if (m) await slide(m);
      if (g !== gen) return;
      if (next.w !== undefined && next.w !== 2) sfx.win();
      state = next; interactive = !!opts.interactive; busy = false;
      moves = interactive ? game.legalMoves(next) : [];
      paint();
    },
    destroy() { host.innerHTML = ''; },
  };
}
