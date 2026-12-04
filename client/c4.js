// Connect 4 interaction: hover ghost disc, tap a column, animated drop with a little bounce.
import { c4 as game, C4_GEOM as G } from '../shared/games/c4.js';
import { sfx } from './audio.js';

export function c4Controller({ host, onMove }) {
  let state, interactive = false, busy = false, gen = 0;

  function paint() {
    host.innerHTML = game.render(state, { interactive });
    if (!interactive) return;
    const svg = host.querySelector('svg');
    const ghost = svg.querySelector('#c4-ghost');
    const showGhost = (col) => {
      const full = game.landingRow(state, col) < 0;
      const side = state.t === 0 ? 'red' : 'yel';
      ghost.innerHTML = full ? '' :
        `<g transform="translate(${G.cx(col)} 46)" opacity=".85"><circle r="35" fill="url(#c4-${side})"/><ellipse cx="-11" cy="-14" rx="13" ry="8" transform="rotate(-35 -11 -14)" fill="url(#c4-spec)"/></g>`;
    };
    svg.addEventListener('pointermove', (e) => { const c = colAt(svg, e); if (c >= 0 && !busy) showGhost(c); });
    svg.addEventListener('pointerleave', () => { ghost.innerHTML = ''; });
    svg.addEventListener('click', (e) => {
      if (busy) return;
      const c = colAt(svg, e);
      if (c >= 0) play(c);
    });
  }

  function colAt(svg, e) {
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    const c = Math.floor((p.x - G.GX) / G.CELL);
    return c >= 0 && c < G.COLS ? c : -1;
  }

  // Draws the finished position and animates just the new disc falling in from above the board.
  async function drop(next, col) {
    const [, row] = next.d.lm;
    host.innerHTML = game.render({ ...next, d: { ...next.d } }, { interactive: false });
    const el = host.querySelector(`#c4-d${row * G.COLS + col}`);
    const x = G.cx(col), y = G.cy(row), from = y + 90;
    sfx.drop();
    if (el?.animate) {
      const T = (dy) => `translate(${x}px, ${y + dy}px)`;
      const anim = el.animate([
        { transform: T(-from), offset: 0, easing: 'cubic-bezier(.5,0,.9,.55)' },
        { transform: T(0), offset: 0.60, easing: 'cubic-bezier(.2,.6,.4,1)' },
        { transform: T(-16), offset: 0.76, easing: 'cubic-bezier(.5,0,.9,.55)' },
        { transform: T(0), offset: 0.88, easing: 'ease-out' },
        { transform: T(-4), offset: 0.95, easing: 'ease-in' },
        { transform: T(0), offset: 1 },
      ], { duration: 340 + row * 55 });
      setTimeout(sfx.land, anim.effect.getTiming().duration * 0.6);
      await anim.finished.catch(() => {});
    }
    if (next.w !== undefined && next.w !== 2) sfx.win();
  }

  async function play(col) {
    const next = game.move(state, col);
    if (!next) { sfx.slide(); return; }
    busy = true;
    const prev = state;
    await drop(next, col);
    busy = false;
    state = next;
    onMove(next, prev, col);
  }

  return {
    set(st, opts = {}) { gen++; state = st; interactive = !!opts.interactive; busy = false; paint(); },
    /** Show someone else's move arriving: animate it, then settle on the authoritative position. */
    async replay(prev, col, next, opts = {}) {
      const g = ++gen;
      state = prev; interactive = false; busy = true;
      const done = game.move(prev, col);
      if (done) await drop(next, col);
      if (g !== gen) return;
      state = next; interactive = !!opts.interactive; busy = false; paint();
    },
    destroy() { host.innerHTML = ''; },
  };
}
