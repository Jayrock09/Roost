// Chess interaction: tap a piece to see its legal moves, tap a target to move. Pieces slide; captures fade out.
import { chess as game, CHESS_GEOM as G } from '../shared/games/chess.js';
import { sfx } from './audio.js';

export function chessController({ host, onMove, hint }) {
  let state, interactive = false, flip = false, busy = false, selected = null, moves = [], promo = null, gen = 0;

  const center = (i) => {
    let r = i >> 3, c = i & 7;
    if (flip) { r = 7 - r; c = 7 - c; }
    return [G.OFF + c * G.SZ + G.SZ / 2, G.OFF + r * G.SZ + G.SZ / 2];
  };
  const mine = (sq) => { const ch = state.d.b[sq]; return ch !== '.' && (ch === ch.toUpperCase()) === (state.t === 0); };

  function paint() {
    const dests = selected == null ? [] : [...new Map(moves.filter((m) => m.f === selected).map((m) => [m.t, { t: m.t, cap: state.d.b[m.t] !== '.' || !!m.ep }])).values()];
    host.innerHTML = game.render(state, { flip, interactive, selected, dests, promo: promo && { sq: promo.t, side: state.t } });
    if (!interactive) return;
    host.querySelector('svg').addEventListener('click', (e) => {
      if (busy) return;
      const pr = e.target.closest?.('[data-promo]');
      if (pr && promo) { const p = pr.getAttribute('data-promo'); const { f, t } = promo; promo = null; return play({ f, t, p }); }
      if (promo) { promo = null; selected = null; return paint(); }
      const t = e.target.closest?.('[data-sq]');
      if (t) tap(Number(t.getAttribute('data-sq')));
    });
  }

  function tap(sq) {
    if (selected != null) {
      const ms = moves.filter((m) => m.f === selected && m.t === sq);
      if (ms.length) {
        if (ms[0].p) { promo = { f: selected, t: sq }; paint(); return; }
        return play({ f: selected, t: sq });
      }
    }
    if (mine(sq) && moves.some((m) => m.f === sq)) { selected = sq; sfx.slide(); paint(); return; }
    if (mine(sq)) hint?.('That piece has no legal moves right now.');
    selected = null; paint();
  }

  async function slide(prev, mv, next) {
    host.innerHTML = game.render(prev, { flip, interactive: false });
    const svg = host.querySelector('svg');
    const el = svg.querySelector('#ch-p' + mv.f);
    const f = mv.f, t = mv.t;
    if (!el?.animate) return;
    svg.appendChild(el);
    const victim = prev.d.b[t] !== '.' ? t : (prev.d.b[f].toLowerCase() === 'p' && (f & 7) !== (t & 7)) ? (f >> 3) * 8 + (t & 7) : -1;
    const [x0, y0] = center(f), [x1, y1] = center(t);
    // castling: the rook hops over the king
    let rook = null;
    if (prev.d.b[f].toLowerCase() === 'k' && Math.abs(t - f) === 2) {
      const from = t > f ? f + 3 : f - 4, to = t > f ? f + 1 : f - 1;
      const rel = svg.querySelector('#ch-p' + from);
      if (rel) { const [a, b] = center(from), [c, d] = center(to); rook = rel.animate([{ transform: `translate(${a}px, ${b}px)` }, { transform: `translate(${c}px, ${d}px)` }], { duration: 260, easing: 'ease-in-out', fill: 'forwards' }); }
    }
    sfx.slide();
    const anim = el.animate([
      { transform: `translate(${x0}px, ${y0}px) scale(1)` },
      { transform: `translate(${(x0 + x1) / 2}px, ${(y0 + y1) / 2 - 6}px) scale(1.08)`, offset: 0.55 },
      { transform: `translate(${x1}px, ${y1}px) scale(1)` },
    ], { duration: 260, easing: 'ease-in-out', fill: 'forwards' });
    if (victim >= 0) svg.querySelector('#ch-p' + victim)?.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 160, delay: 140, fill: 'forwards' });
    await anim.finished.catch(() => {});
    if (rook) await rook.finished.catch(() => {});
    sfx.land();
    if (victim >= 0) sfx.clack(0.6);
    if (next.w !== undefined && next.w !== 2) sfx.win();
  }

  async function play(mv) {
    const r = game.apply(state, mv);
    if (!r) return;
    busy = true;
    const prev = state;
    selected = null;
    await slide(prev, mv, r.next);
    busy = false;
    state = r.next; moves = [];
    onMove(r.next, prev, mv);
  }

  function setState(st, opts) {
    state = st; interactive = !!opts.interactive; flip = !!opts.flip; busy = false; selected = null; promo = null;
    moves = interactive ? game.legalMoves(st) : [];
  }

  return {
    set(st, opts = {}) { gen++; setState(st, opts); paint(); },
    async replay(prev, mv, next, opts = {}) {
      const g = ++gen;
      flip = !!opts.flip; state = prev; interactive = false; busy = true; selected = null; promo = null; moves = [];
      await slide(prev, mv, next);
      if (g !== gen) return;
      setState(next, opts); paint();
    },
    destroy() { host.innerHTML = ''; },
  };
}
