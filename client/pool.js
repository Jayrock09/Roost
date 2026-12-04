// 8-Ball interaction.
//   - Drag anywhere on the table to aim; pull back from the cue ball like a slingshot to set power; release to shoot.
//   - With ball-in-hand, drag the cue ball itself to place it, then aim.
// The physics is deterministic and shared with the rules code, so the shot you see is the shot that gets sent.
import { pool as game, POOL_GEOM as G, getPos, validCuePos, aimLine } from '../shared/games/pool.js';
import { sfx, unlock } from './audio.js';

const MAX_PULL = 300;      // table units of pull for 100% power

export function poolController({ host, onMove, hint }) {
  let state, interactive = false, busy = false, portrait = false, gen = 0;
  let svg, hit, balls = [], shadows = [], aimG;
  let pos = [], placed = null;                    // placed: ball-in-hand position chosen by the shooter
  let drag = null;                                // { mode: 'aim' | 'place' }

  const isPortrait = () => window.innerWidth < 700 && window.innerHeight > window.innerWidth * 1.05;

  function paint() {
    portrait = isPortrait();
    host.classList.toggle('portrait', portrait);
    host.innerHTML = game.render(state, { interactive, portrait });
    svg = host.querySelector('svg');
    aimG = svg.querySelector('#pl-aim');
    hit = svg.querySelector('.hit');
    balls = []; shadows = [];
    for (let i = 0; i < 16; i++) { balls[i] = svg.querySelector('#pl-b' + i); shadows[i] = svg.querySelector('#pl-s' + i); }
    pos = getPos(state.d);
    if (placed) setBall(0, placed[0], placed[1]);
    if (interactive) wire();
  }

  function toTable(e) {
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(hit.getScreenCTM().inverse());
    return [p.x, p.y];
  }

  function setBall(i, x, y, visible = true) {
    const t = `translate(${x} ${y})`;
    balls[i].setAttribute('transform', t); shadows[i].setAttribute('transform', t);
    balls[i].setAttribute('opacity', visible ? 1 : 0); shadows[i].setAttribute('opacity', visible ? 1 : 0);
  }

  function wire() {
    hit.addEventListener('pointerdown', (e) => {
      if (busy) return;
      unlock();
      const [x, y] = toTable(e);
      const cue = placed || pos[0];
      hit.setPointerCapture?.(e.pointerId);
      if (state.d.bih && Math.hypot(x - cue[0], y - cue[1]) < G.R * 2.6) drag = { mode: 'place' };
      else drag = { mode: 'aim' };
      move(e);
      e.preventDefault();
    });
    hit.addEventListener('pointermove', (e) => { if (drag) move(e); });
    hit.addEventListener('pointerup', (e) => end(e, false));
    hit.addEventListener('pointercancel', (e) => end(e, true));
  }

  function aimFrom(x, y) {
    const cue = placed || pos[0];
    const vx = cue[0] - x, vy = cue[1] - y;
    const pull = Math.hypot(vx, vy);
    return { a: Math.atan2(vy, vx), pw: Math.max(0, Math.min(1, (pull - 18) / MAX_PULL)), pull };
  }

  function move(e) {
    const [x, y] = toTable(e);
    if (drag.mode === 'place') {
      const test = pos.slice(); test[0] = null;
      let nx = Math.min(G.W - G.R, Math.max(G.R, x)), ny = Math.min(G.H - G.R, Math.max(G.R, y));
      if (validCuePos(test, nx, ny)) { placed = [nx, ny]; setBall(0, nx, ny); }
      drawAim(null);
      return;
    }
    drag.aim = aimFrom(x, y);
    drawAim(drag.aim);
  }

  function end(e, cancel) {
    if (!drag) return;
    const d = drag; drag = null;
    try { hit.releasePointerCapture?.(e.pointerId); } catch {}
    if (d.mode === 'place') return;
    drawAim(null);
    if (cancel || !d.aim) return;
    if (d.aim.pw < 0.03) { if (d.aim.pull > 24) hint?.('Pull back further to build power.'); return; }
    fire(d.aim);
  }

  // ---- drawing the aim helper + cue stick ----
  function drawAim(a) {
    if (!aimG) return;
    if (!a) { aimG.innerHTML = ''; return; }
    const cue = placed || pos[0];
    const cur = pos.slice(); cur[0] = cue;
    const ray = aimLine(cur, a.a);
    const dx = Math.cos(a.a), dy = Math.sin(a.a);
    let s = '';
    // guide line + ghost ball
    s += `<line x1="${cue[0] + dx * (G.R + 3)}" y1="${cue[1] + dy * (G.R + 3)}" x2="${ray.x}" y2="${ray.y}" stroke="#fff" stroke-opacity=".7" stroke-width="2.6" stroke-dasharray="1 9" stroke-linecap="round"/>`;
    s += `<circle cx="${ray.x}" cy="${ray.y}" r="${G.R}" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="2.2"/>`;
    if (ray.obj) {
      const o = ray.obj;
      s += `<line x1="${ray.x + o.dx * 2 * G.R}" y1="${ray.y + o.dy * 2 * G.R}" x2="${ray.x + o.dx * (2 * G.R + 90)}" y2="${ray.y + o.dy * (2 * G.R + 90)}" stroke="#ffd35c" stroke-opacity=".9" stroke-width="3" stroke-linecap="round"/>`;
      // cue ball deflection runs along the tangent
      const dot = dx * o.dx + dy * o.dy;
      let tx = dx - dot * o.dx, ty = dy - dot * o.dy; const tl = Math.hypot(tx, ty);
      if (tl > 0.05) { tx /= tl; ty /= tl; s += `<line x1="${ray.x}" y1="${ray.y}" x2="${ray.x + tx * 55 * tl}" y2="${ray.y + ty * 55 * tl}" stroke="#fff" stroke-opacity=".5" stroke-width="2.4" stroke-linecap="round"/>`; }
    }
    // cue stick, pulled back by power
    const back = G.R + 10 + a.pw * 120;
    const deg = (a.a * 180) / Math.PI;
    s += `<g transform="translate(${cue[0]} ${cue[1]}) rotate(${deg})">
      <defs><linearGradient id="pl-cuegrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2a1a10"/><stop offset=".62" stop-color="#4a2c16"/><stop offset=".63" stop-color="#d9b074"/><stop offset="1" stop-color="#f1d9a6"/></linearGradient></defs>
      <polygon points="${-back},-3 ${-back - 560},-6.8 ${-back - 560},6.8 ${-back},3" fill="url(#pl-cuegrad)" stroke="#000" stroke-opacity=".35" stroke-width="1"/>
      <rect x="${-back - 11}" y="-3.2" width="11" height="6.4" rx="2" fill="#f4f4ef"/><rect x="${-back - 4.5}" y="-3.2" width="4.5" height="6.4" rx="1.5" fill="#4aa3ff"/>
      <line x1="${-back - 16}" y1="-1.3" x2="${-back - 540}" y2="-3.4" stroke="#fff" stroke-opacity=".35" stroke-width="1.4"/>
    </g>`;
    // power meter
    s += `<g transform="translate(${G.W - 190} ${G.H - 26})"><rect width="170" height="12" rx="6" fill="#000" fill-opacity=".45"/>
      <rect width="${Math.max(6, 170 * a.pw)}" height="12" rx="6" fill="${a.pw > 0.8 ? '#ff6b6b' : a.pw > 0.5 ? '#ffd35c' : '#7dff9c'}"/></g>`;
    aimG.innerHTML = s;
  }

  // ---- shooting ----
  async function fire(aim) {
    busy = true;
    const shotCue = placed || undefined;
    const res = game.shoot(state, { a: aim.a, pw: aim.pw }, state.d.bih && shotCue ? shotCue : undefined);
    if (!res) { busy = false; hint?.('That cue ball position is not allowed.'); return; }
    const { result, next } = res;
    const prev = state;
    const mv = { shot: { a: aim.a, pw: aim.pw } };
    if (state.d.bih && shotCue) mv.cue = shotCue;
    sfx.clack(0.4 + aim.pw * 0.6);
    await playFrames(result);
    state = next; placed = null;
    if (next.w !== undefined) sfx.win();
    busy = false;
    onMove(next, prev, mv);
  }

  function playFrames(result) {
    return new Promise((resolve) => {
      const frames = result.frames, events = result.events;
      const out = new Array(16).fill(false);
      let ei = 0, t0 = performance.now();
      function tick(now) {
        const f = Math.max(0, Math.min(frames.length - 1, Math.floor((now - t0) / (1000 / 60))));
        const fr = frames[f];
        for (let i = 0; i < 16; i++) {
          const x = fr[i * 2], y = fr[i * 2 + 1];
          if (x < -500) { if (!out[i]) { out[i] = true; balls[i].setAttribute('opacity', 0); shadows[i].setAttribute('opacity', 0); } }
          else if (balls[i]) setBall(i, x, y);
        }
        while (ei < events.length && events[ei].f <= f) {
          const ev = events[ei++];
          if (ev.k === 'hit') sfx.clack(ev.v); else if (ev.k === 'rail') sfx.rail(ev.v); else sfx.pocket();
        }
        if (f >= frames.length - 1) return resolve();
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
  }

  let resizeTimer;
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (state && !busy && !drag && isPortrait() !== portrait) paint(); }, 150);
  };
  window.addEventListener('resize', onResize);

  return {
    set(st, opts = {}) { gen++; state = st; interactive = !!opts.interactive; busy = false; drag = null; placed = null; paint(); },
    async replay(prev, mv, next, opts = {}) {
      const g = ++gen;
      state = prev; interactive = false; busy = true; drag = null; placed = null; paint();
      const res = game.shoot(prev, mv.shot, mv.cue);
      if (res) {
        if (mv.cue) setBall(0, mv.cue[0], mv.cue[1]);
        sfx.clack(0.4 + mv.shot.pw * 0.6);
        await playFrames(res.result);
      }
      if (g !== gen) return;
      if (next.w !== undefined) sfx.win();
      state = next; interactive = !!opts.interactive; busy = false; paint();
    },
    destroy() { window.removeEventListener('resize', onResize); host.innerHTML = ''; host.classList.remove('portrait'); },
    isWide: true,
  };
}
