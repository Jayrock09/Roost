// 8-Ball Pool: deterministic physics + simplified-but-faithful rules + shaded SVG renderer.
//
// Coordinates: the cloth is W x H "table units" with the origin at its top-left.
// Ball 0 = cue ball, 1-7 solids, 8 = eight ball, 9-15 stripes.
// State data `d`:
//   p   : flat int array of 32 numbers, positions in TENTHS of a unit, -1 = pocketed
//   sg  : 0 table open, 1 = side 0 has solids / side 1 stripes, 2 = side 0 has stripes / side 1 solids
//   bih : 1 if the shooter has ball-in-hand (after a foul)
//   nt  : short note code about the previous shot (shown in the status line)
//   pk  : balls pocketed on the previous shot (for the preview/status)


export const W = 1000, H = 500, R = 14;
const DT = 1 / 240;
const DECEL = 520;          // units / s^2 (rolling friction)
const STOP = 7;             // speed below which a ball stops
const E_BALL = 0.96, E_RAIL = 0.78;
const MAX_STEPS = 240 * 28;
const POCKETS = [[0, 0], [W / 2, 0], [W, 0], [0, H], [W / 2, H], [W, H]];
const POCKET_R = [40, 34, 40, 40, 34, 40];

export const BALL_COLORS = {
  1: '#f6c915', 2: '#1f55d6', 3: '#d92b2b', 4: '#6d2fb0', 5: '#f2701a', 6: '#13854c', 7: '#8a1f2e', 8: '#17171c',
};
const baseColor = (n) => BALL_COLORS[n > 8 ? n - 8 : n];
export const typeOf = (i) => (i === 0 ? 'c' : i === 8 ? 'e' : i < 8 ? 's' : 't');

// ---------- state <-> positions ----------
export function getPos(d) {
  const out = [];
  for (let i = 0; i < 16; i++) {
    const x = d.p[i * 2], y = d.p[i * 2 + 1];
    out.push(x < 0 ? null : [x / 10, y / 10]);
  }
  return out;
}
export function packPos(pos) {
  const p = [];
  for (let i = 0; i < 16; i++) {
    if (!pos[i]) p.push(-1, -1);
    else p.push(Math.round(pos[i][0] * 10), Math.round(pos[i][1] * 10));
  }
  return p;
}

const RACK = [[1], [9, 2], [10, 8, 3], [11, 4, 12, 5], [6, 13, 7, 14, 15]];
export function rackPositions() {
  const pos = new Array(16).fill(null);
  pos[0] = [250, H / 2];
  const dx = Math.sqrt(3) * R + 0.4, dy = 2 * R + 0.4, x0 = 700;
  RACK.forEach((row, k) => row.forEach((ball, j) => {
    pos[ball] = [x0 + k * dx, H / 2 + (j - k / 2) * dy];
  }));
  return pos;
}

// ---------- physics ----------
/**
 * Simulate one shot. `pos` is an array of 16 [x,y]|null. `shot` = { a: radians, pw: 0..1 }.
 * Returns { frames, final, first, railAfter, pocketed, events }. Fully deterministic.
 * frames: array of Float32Array(32) sampled at 60 fps; pocketed balls are -1000.
 */
export function simulate(pos, shot) {
  const n = 16;
  const x = new Float64Array(n), y = new Float64Array(n), vx = new Float64Array(n), vy = new Float64Array(n);
  const alive = new Array(n).fill(false);
  for (let i = 0; i < n; i++) if (pos[i]) { x[i] = pos[i][0]; y[i] = pos[i][1]; alive[i] = true; }
  const pw = Math.max(0, Math.min(1, shot.pw));
  const v0 = 120 + 2350 * pw;
  vx[0] = Math.cos(shot.a) * v0; vy[0] = Math.sin(shot.a) * v0;

  const frames = [], events = [], pocketed = [];
  let first = null, railAfter = false;
  const snap = () => {
    const f = new Float32Array(32);
    for (let i = 0; i < n; i++) { f[i * 2] = alive[i] ? x[i] : -1000; f[i * 2 + 1] = alive[i] ? y[i] : -1000; }
    frames.push(f);
  };
  snap();

  for (let step = 1; step <= MAX_STEPS; step++) {
    let moving = false;
    for (let i = 0; i < n; i++) {
      if (!alive[i]) continue;
      const sp = Math.hypot(vx[i], vy[i]);
      if (sp > 0) {
        const ns = sp - DECEL * DT;
        if (ns < STOP) { vx[i] = 0; vy[i] = 0; }
        else { const k = ns / sp; vx[i] *= k; vy[i] *= k; moving = true; }
      }
      x[i] += vx[i] * DT; y[i] += vy[i] * DT;
    }

    // pockets first, then cushions
    for (let i = 0; i < n; i++) {
      if (!alive[i]) continue;
      for (let p = 0; p < 6; p++) {
        const dx = x[i] - POCKETS[p][0], dy = y[i] - POCKETS[p][1];
        if (dx * dx + dy * dy < POCKET_R[p] * POCKET_R[p]) {
          alive[i] = false; vx[i] = vy[i] = 0; pocketed.push(i);
          events.push({ f: frames.length, k: 'pocket', v: 1 });
          break;
        }
      }
      if (!alive[i]) continue;
      let hit = 0;
      if (x[i] < R) { x[i] = R; if (vx[i] < 0) { hit = Math.abs(vx[i]); vx[i] = -vx[i] * E_RAIL; vy[i] *= 0.985; } }
      else if (x[i] > W - R) { x[i] = W - R; if (vx[i] > 0) { hit = Math.abs(vx[i]); vx[i] = -vx[i] * E_RAIL; vy[i] *= 0.985; } }
      if (y[i] < R) { y[i] = R; if (vy[i] < 0) { hit = Math.max(hit, Math.abs(vy[i])); vy[i] = -vy[i] * E_RAIL; vx[i] *= 0.985; } }
      else if (y[i] > H - R) { y[i] = H - R; if (vy[i] > 0) { hit = Math.max(hit, Math.abs(vy[i])); vy[i] = -vy[i] * E_RAIL; vx[i] *= 0.985; } }
      if (hit > 0) {
        if (first !== null) railAfter = true;
        events.push({ f: frames.length, k: 'rail', v: Math.min(1, hit / 1400) });
      }
    }

    // ball-ball (two passes keeps stacked contacts stable)
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) {
        if (!alive[i]) continue;
        for (let j = i + 1; j < n; j++) {
          if (!alive[j]) continue;
          const dx = x[j] - x[i], dy = y[j] - y[i];
          const d2 = dx * dx + dy * dy;
          if (d2 >= 4 * R * R) continue;
          const d = Math.sqrt(d2) || 1e-6;
          const nx = dx / d, ny = dy / d, ov = (2 * R - d) / 2;
          x[i] -= nx * ov; y[i] -= ny * ov; x[j] += nx * ov; y[j] += ny * ov;
          const rvn = (vx[j] - vx[i]) * nx + (vy[j] - vy[i]) * ny;
          if (rvn < 0) {
            const jn = (-(1 + E_BALL) * rvn) / 2;
            vx[i] -= jn * nx; vy[i] -= jn * ny; vx[j] += jn * nx; vy[j] += jn * ny;
            if (first === null && (i === 0 || j === 0)) first = i === 0 ? j : i;
            if (pass === 0) events.push({ f: frames.length, k: 'hit', v: Math.min(1, -rvn / 1500) });
          }
        }
      }
    }

    if (step % 4 === 0) snap();
    if (!moving) break;
  }
  snap();
  const last = frames[frames.length - 1];
  const final = [];
  for (let i = 0; i < n; i++) final.push(alive[i] ? [last[i * 2], last[i * 2 + 1]] : null);
  // round-trip through the tenths grid so the sender and receiver see identical positions
  const snapped = final.map((p) => (p ? [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10] : null));
  return { frames, final: snapped, first, railAfter, pocketed, events };
}

/** Is the cue ball allowed to sit at (cx, cy)? */
export function validCuePos(pos, cx, cy) {
  if (cx < R || cx > W - R || cy < R || cy > H - R) return false;
  for (let p = 0; p < 6; p++) {
    if (Math.hypot(cx - POCKETS[p][0], cy - POCKETS[p][1]) < POCKET_R[p] + R) return false;
  }
  for (let i = 1; i < 16; i++) if (pos[i] && Math.hypot(pos[i][0] - cx, pos[i][1] - cy) < 2 * R + 1) return false;
  return true;
}

/** Cast a ray from the cue ball to preview where it will first touch something. */
export function aimLine(pos, a) {
  const [sx, sy] = pos[0];
  const dx = Math.cos(a), dy = Math.sin(a);
  let best = { t: Infinity, kind: 'rail', ball: null };
  // rails (ball center must stay within [R, W-R] x [R, H-R])
  if (dx > 1e-9) best = pick(best, (W - R - sx) / dx, 'rail');
  if (dx < -1e-9) best = pick(best, (R - sx) / dx, 'rail');
  if (dy > 1e-9) best = pick(best, (H - R - sy) / dy, 'rail');
  if (dy < -1e-9) best = pick(best, (R - sy) / dy, 'rail');
  for (let i = 1; i < 16; i++) {
    if (!pos[i]) continue;
    const ox = pos[i][0] - sx, oy = pos[i][1] - sy;
    const proj = ox * dx + oy * dy;
    if (proj <= 0) continue;
    const perp2 = ox * ox + oy * oy - proj * proj;
    if (perp2 > 4 * R * R) continue;
    const t = proj - Math.sqrt(4 * R * R - perp2);
    if (t > 0 && t < best.t) best = { t, kind: 'ball', ball: i };
  }
  const hx = sx + dx * best.t, hy = sy + dy * best.t;
  let obj = null;
  if (best.kind === 'ball') {
    const [bx, by] = pos[best.ball];
    const nx = bx - hx, ny = by - hy, l = Math.hypot(nx, ny) || 1;
    obj = { ball: best.ball, dx: nx / l, dy: ny / l };
  }
  return { x: hx, y: hy, kind: best.kind, obj };
  function pick(cur, t, kind) { return t > 0 && t < cur.t ? { t, kind, ball: null } : cur; }
}

// ---------- rules ----------
export const groupOf = (side, sg) => (sg === 0 ? null : (sg === 1) === (side === 0) ? 's' : 't');
const remaining = (pos, type) => pos.reduce((n, p, i) => n + (p && typeOf(i) === type ? 1 : 0), 0);

const NOTES = {
  scratch: 'Scratch! Ball in hand.',
  nohit: 'Missed everything. Ball in hand.',
  wrong: 'Wrong ball first. Ball in hand.',
  norail: 'No rail after contact. Ball in hand.',
  eight: '',
};

/** Turn a finished simulation into the next game state (no physics here, just the rulebook). */
export function adjudicate(st, result) {
  const side = st.t, pos0 = getPos(st.d);
  const isBreak = st.n === 0;
  const potted = result.pocketed.filter((i) => i !== 0);
  const cueIn = result.pocketed.includes(0);
  let sg = st.d.sg;
  const group = groupOf(side, sg);
  let note = '', foul = false;

  const fh = result.first;
  if (fh === null) { foul = true; note = 'nohit'; }
  else if (sg === 0) { if (fh === 8) { foul = true; note = 'wrong'; } }
  else if (remaining(pos0, group) > 0) { if (typeOf(fh) !== group) { foul = true; note = 'wrong'; } }
  else if (fh !== 8) { foul = true; note = 'wrong'; }
  if (cueIn) { foul = true; note = 'scratch'; }
  if (!foul && potted.length === 0 && !result.railAfter) { foul = true; note = 'norail'; }

  const pos = result.final.slice();
  let winner;
  if (potted.includes(8)) {
    if (isBreak) {
      pos[8] = [700, H / 2];                // spot the eight again, game goes on
      potted.splice(potted.indexOf(8), 1);
    } else {
      const legal = sg !== 0 && remaining(pos0, group) === 0 && !foul;
      winner = legal ? side : 1 - side;
    }
  }

  // open table: first legally potted object ball decides the groups (never on the break)
  if (!isBreak && sg === 0 && !foul && winner === undefined) {
    const first = potted.find((i) => i !== 8);
    if (first !== undefined) sg = (typeOf(first) === 's') === (side === 0) ? 1 : 2;
  }
  const g2 = groupOf(side, sg);
  const keep = !foul && winner === undefined &&
    potted.some((i) => (g2 ? typeOf(i) === g2 : i !== 8));

  if (foul && cueIn) pos[0] = [250, H / 2];
  const next = {
    ...st,
    t: keep ? side : 1 - side,
    n: st.n + 1,
    w: winner,
    d: { p: packPos(pos), sg, bih: foul ? 1 : 0, nt: winner !== undefined ? (winner === side ? '' : 'eight') : foul ? note : '', pk: potted.slice(0, 7) },
  };
  return next;
}

// ---------- game definition ----------
export const pool = {
  id: 'pool',
  name: '8-Ball Pool',
  tagline: 'Aim, pull back, break the rack.',
  sides: [
    { name: 'Player 1', color: '#ff6b81' },
    { name: 'Player 2', color: '#4cc3ff' },
  ],
  viewBox: [1112, 720],

  init: () => ({ p: packPos(rackPositions()), sg: 0, bih: 0, nt: '', pk: [] }),
  valid(d) {
    return Array.isArray(d.p) && d.p.length === 32 && d.p.every((v) => Number.isInteger(v) && v >= -1 && v <= 10000) &&
      [0, 1, 2].includes(d.sg) && (d.bih === 0 || d.bih === 1) && typeof d.nt === 'string' && d.nt.length < 20 &&
      Array.isArray(d.pk) && d.pk.length <= 15 && d.pk.every((v) => Number.isInteger(v) && v >= 1 && v <= 15);
  },

  simulate, adjudicate, getPos, validCuePos, aimLine,

  /** Play a shot: returns { result, next } or null. `cue` optionally repositions the cue ball (ball in hand). */
  shoot(st, shot, cue) {
    if (st.w !== undefined) return null;
    const pos = getPos(st.d);
    if (cue) {
      if (!st.d.bih || !validCuePos(pos, cue[0], cue[1])) return null;
      pos[0] = [Math.round(cue[0] * 10) / 10, Math.round(cue[1] * 10) / 10];
    }
    if (!pos[0]) return null;
    const result = simulate(pos, shot);
    return { result, next: adjudicate({ ...st, d: { ...st.d, p: packPos(pos) } }, result) };
  },

  /** Room-server entry point: mv = { shot: { a, pw }, cue?: [x, y] }. The server re-simulates the shot itself. */
  apply(st, mv) {
    const ok = (v) => typeof v === 'number' && Number.isFinite(v);
    if (!mv || !mv.shot || !ok(mv.shot.a) || !ok(mv.shot.pw) || mv.shot.pw < 0 || mv.shot.pw > 1) return null;
    if (mv.cue != null && !(Array.isArray(mv.cue) && mv.cue.length === 2 && mv.cue.every(ok))) return null;
    const res = pool.shoot(st, { a: mv.shot.a, pw: mv.shot.pw }, mv.cue || undefined);
    return res ? { next: res.next } : null;
  },

  status(st) {
    const s = pool.sides;
    if (st.w !== undefined) {
      const lost8 = st.d.nt === 'eight';
      return { text: `${s[st.w].name} wins!`, kind: 'win', side: st.w, sub: lost8 ? 'The other player sank the eight ball too early.' : 'Sank the eight ball.' };
    }
    const g = groupOf(st.t, st.d.sg);
    const label = g === 's' ? 'Solids' : g === 't' ? 'Stripes' : 'Open table';
    const note = NOTES[st.d.nt] || '';
    const sub = st.n === 0 ? 'Break the rack.' : note ? `${note} ${label}.` : `${label}${st.d.bih ? ' · ball in hand' : ''}`;
    return { text: `${s[st.t].name}'s turn`, kind: 'turn', side: st.t, sub };
  },

  /**
   * render options: { interactive }. Balls are separate <g id="pl-b{n}"> nodes so a client can animate them.
   */
  render(st, opts = {}) {
    const pos = getPos(st.d);
    const OFFX = 56, OFFY = 56;
    let shadows = '', balls = '';
    for (let i = 0; i < 16; i++) {
      const p = pos[i];
      const tr = p ? `translate(${p[0]} ${p[1]})` : 'translate(-500 -500)';
      shadows += `<g id="pl-s${i}" transform="${tr}"${p ? '' : ' opacity="0"'}><ellipse cx="3.2" cy="5" rx="${R + 0.5}" ry="${R - 1}" fill="#000" fill-opacity=".42" filter="url(#pl-soft)"/></g>`;
      balls += ball(i, tr, !!p);
    }

    // diamond sights
    let dia = '';
    for (const px of [125, 250, 375, 625, 750, 875]) dia += diamond(px, -37) + diamond(px, H + 37);
    for (const py of [125, 250, 375]) dia += diamond(-37, py) + diamond(W + 37, py);

    // pockets (drawn a little outside the cloth)
    const pk = [[-8, -8, 38], [W / 2, -14, 33], [W + 8, -8, 38], [-8, H + 8, 38], [W / 2, H + 14, 33], [W + 8, H + 8, 38]]
      .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r + 5}" fill="#120a05"/><circle cx="${x}" cy="${y}" r="${r}" fill="url(#pl-pocket)"/>` +
        `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#000" stroke-opacity=".6" stroke-width="3"/>`).join('');

    const out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${this.viewBox[0]} ${this.viewBox[1]}" class="board pool">
<defs>
  <linearGradient id="pl-wood" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#9a5a2c"/><stop offset=".5" stop-color="#6c3a1a"/><stop offset="1" stop-color="#43220d"/>
  </linearGradient>
  <pattern id="pl-grain" width="120" height="22" patternUnits="userSpaceOnUse">
    <path d="M0 5 Q30 2 60 5 T120 5" stroke="#000" stroke-opacity=".10" stroke-width="1.2" fill="none"/>
    <path d="M0 13 Q40 16 80 12 T120 13" stroke="#fff" stroke-opacity=".06" stroke-width="1" fill="none"/>
    <path d="M0 19 Q35 21 70 18 T120 19" stroke="#000" stroke-opacity=".08" stroke-width="1" fill="none"/>
  </pattern>
  <radialGradient id="pl-felt" cx=".5" cy=".46" r=".75">
    <stop offset="0" stop-color="#27ad5f"/><stop offset=".55" stop-color="#16884a"/><stop offset="1" stop-color="#0c5a30"/>
  </radialGradient>
  <linearGradient id="pl-cushion" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#0e6a39"/><stop offset="1" stop-color="#0a4a28"/>
  </linearGradient>
  <radialGradient id="pl-pocket" cx=".5" cy=".5" r=".5">
    <stop offset="0" stop-color="#000"/><stop offset=".7" stop-color="#0a0605"/><stop offset="1" stop-color="#2a1a10"/>
  </radialGradient>
  <radialGradient id="pl-sphere" cx=".36" cy=".32" r=".85">
    <stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".22" stop-color="#fff" stop-opacity=".12"/>
    <stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/>
  </radialGradient>
  <radialGradient id="pl-spec" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  <linearGradient id="pl-pearl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffdf2"/><stop offset="1" stop-color="#c9b88d"/></linearGradient>
  <radialGradient id="pl-light" cx=".5" cy=".4" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  <filter id="pl-soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.6"/></filter>
  <filter id="pl-big" x="-10%" y="-10%" width="120%" height="140%"><feGaussianBlur stdDeviation="14"/></filter>
  <clipPath id="pl-ballclip"><circle r="${R}"/></clipPath>
</defs>
<rect x="14" y="24" width="1084" height="596" rx="52" fill="#000" fill-opacity=".5" filter="url(#pl-big)"/>
<rect x="0" y="0" width="1112" height="612" rx="50" fill="url(#pl-wood)"/>
<rect x="0" y="0" width="1112" height="612" rx="50" fill="url(#pl-grain)"/>
<rect x="2" y="2" width="1108" height="608" rx="48" fill="none" stroke="#f0b27a" stroke-opacity=".35" stroke-width="2.5"/>
<rect x="26" y="26" width="1060" height="560" rx="22" fill="#000" fill-opacity=".35"/>
<rect x="30" y="30" width="1052" height="552" rx="20" fill="url(#pl-cushion)"/>
<g transform="translate(${OFFX} ${OFFY})">
  <rect x="0" y="0" width="${W}" height="${H}" fill="url(#pl-felt)"/>
  <rect x="0" y="0" width="${W}" height="${H}" fill="url(#pl-light)"/>
  <rect x="0" y="0" width="${W}" height="${H}" fill="none" stroke="#000" stroke-opacity=".28" stroke-width="3"/>
  <rect x="0" y="0" width="${W}" height="9" fill="#000" fill-opacity=".16"/>
  <line x1="250" y1="8" x2="250" y2="${H - 8}" stroke="#fff" stroke-opacity=".13" stroke-width="2"/>
  <circle cx="250" cy="${H / 2}" r="3.4" fill="#fff" fill-opacity=".22"/>
  <circle cx="700" cy="${H / 2}" r="3.4" fill="#fff" fill-opacity=".22"/>
  ${pk}
  ${dia}
  <g id="pl-shadows">${shadows}</g>
  <g id="pl-balls">${balls}</g>
  <g id="pl-aim"></g>
  ${opts.interactive ? `<rect class="hit" x="-30" y="-30" width="${W + 60}" height="${H + 60}" fill="#fff" fill-opacity="0" style="cursor:crosshair;touch-action:none"/>` : ''}
</g>
${tray(st, pos)}
</svg>`;
    if (!opts.portrait) return out;
    // phones held upright: rotate the whole table a quarter turn so it fills the screen height
    return out.replace('viewBox="0 0 1112 720"', 'viewBox="0 0 720 1112"')
      .replace('</defs>', '</defs><g transform="translate(720 0) rotate(90)">')
      .replace(/<\/svg>$/, '</g></svg>');
  },
};

function diamond(x, y) {
  return `<g transform="translate(${x} ${y}) rotate(45)"><rect x="-5.5" y="-5.5" width="11" height="11" rx="1.5" fill="url(#pl-pearl)" stroke="#6b5a35" stroke-width="1"/></g>`;
}

function ball(i, tr, visible) {
  const n = i;
  const col = i === 0 ? '#f4f1e6' : baseColor(n);
  const striped = n > 8;
  const rot = ((i * 47) % 360);
  let art;
  if (i === 0) {
    art = `<circle r="${R}" fill="#f6f3ea"/>`;
  } else if (striped) {
    art = `<circle r="${R}" fill="#f6f3ea"/>
  <g clip-path="url(#pl-ballclip)"><rect x="${-R}" y="${-R * 0.56}" width="${R * 2}" height="${R * 1.12}" fill="${col}"/>
  <rect x="${-R}" y="${-R * 0.56}" width="${R * 2}" height="2" fill="#000" fill-opacity=".14"/></g>
  <circle r="6.6" fill="#faf8f0"/><text y="3.7" text-anchor="middle" font-family="Ball, DejaVu Sans, Arial, sans-serif" font-weight="700" font-size="9.6" fill="#15151a">${n}</text>`;
  } else {
    art = `<circle r="${R}" fill="${col}"/>
  <circle r="6.6" fill="#faf8f0"/><text y="3.7" text-anchor="middle" font-family="Ball, DejaVu Sans, Arial, sans-serif" font-weight="700" font-size="9.6" fill="#15151a">${n}</text>`;
  }
  return `<g id="pl-b${i}" transform="${tr}"${visible ? '' : ' opacity="0"'}>
  <g transform="rotate(${i === 0 ? 0 : rot})">${art}</g>
  <circle r="${R}" fill="url(#pl-sphere)"/>
  <ellipse cx="-4.6" cy="-5.4" rx="4.4" ry="2.9" transform="rotate(-38 -4.6 -5.4)" fill="url(#pl-spec)"/>
</g>`;
}

/** Bottom strip: which solids / stripes are still on the table, and who owns which group. */
function tray(st, pos) {
  const y = 636, cs = pool.sides;
  const sg = st.d.sg;
  const owner = (type) => (sg === 0 ? null : groupOf(0, sg) === type ? 0 : 1);
  const row = (balls, x0, type) => {
    const o = owner(type);
    const chip = o === null ? '#ffffff' : cs[o].color;
    let s = `<rect x="${x0 - 14}" y="${y - 6}" width="${balls.length * 40 + 20}" height="52" rx="26" fill="#0b1020" fill-opacity=".7" stroke="${chip}" stroke-opacity="${o === null ? 0.18 : 0.9}" stroke-width="2"/>`;
    balls.forEach((b, k) => {
      const alive = !!pos[b];
      s += `<g transform="translate(${x0 + 14 + k * 40} ${y + 20}) scale(1.05)" opacity="${alive ? 1 : 0.16}">` +
        ball(b, 'translate(0 0)', true).replace(/id="pl-b\d+"/, '') + `</g>`;
    });
    return s;
  };
  const eightAlive = !!pos[8];
  return `<g id="pl-tray">
${row([1, 2, 3, 4, 5, 6, 7], 70, 's')}
<g transform="translate(556 ${y + 20}) scale(1.05)" opacity="${eightAlive ? 1 : 0.16}">${ball(8, 'translate(0 0)', true).replace(/id="pl-b\d+"/, '')}</g>
${row([9, 10, 11, 12, 13, 14, 15], 770, 't')}
</g>`;
}

export const POOL_GEOM = { W, H, R, OFFX: 56, OFFY: 56, POCKETS };
