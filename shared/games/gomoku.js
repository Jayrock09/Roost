// Gomoku (five in a row) on a 15x15 board: engine + shaded SVG renderer.
// Board string: 225 chars row-major. '0' empty, '1' black (side 0, moves first), '2' white. Five or more in a row wins.

const N = 15, STEP = 40, OFF = 40;               // 15 lines, 40 units apart, inside a 640x640 viewBox
const pt = (k) => OFF + k * STEP;
const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];

function winLine(b, idx) {
  const me = b[idx];
  if (me === '0') return null;
  const r = Math.floor(idx / N), c = idx % N;
  for (const [dc, dr] of DIRS) {
    const line = [idx];
    for (const s of [1, -1]) {
      let rr = r + dr * s, cc = c + dc * s;
      while (rr >= 0 && rr < N && cc >= 0 && cc < N && b[rr * N + cc] === me) { line.push(rr * N + cc); rr += dr * s; cc += dc * s; }
    }
    if (line.length >= 5) return line;
  }
  return null;
}

export const gomoku = {
  id: 'gomoku',
  name: 'Gomoku',
  tagline: 'Five in a row wins.',
  sides: [
    { name: 'Black', color: '#9aa6d0' },
    { name: 'White', color: '#f4efe2' },
  ],
  viewBox: [640, 640],

  init: () => ({ b: '0'.repeat(N * N), lm: null }),
  winLine: (st) => (st.d.lm == null ? null : winLine(st.d.b, st.d.lm)),

  /** A move is the intersection index 0..224. */
  apply(st, idx) {
    if (st.w !== undefined || !Number.isInteger(idx) || idx < 0 || idx >= N * N || st.d.b[idx] !== '0') return null;
    const arr = st.d.b.split('');
    arr[idx] = String(st.t + 1);
    const b = arr.join('');
    const win = winLine(b, idx);
    const full = !b.includes('0');
    return { next: { ...st, t: 1 - st.t, n: st.n + 1, w: win ? st.t : full ? 2 : undefined, d: { b, lm: idx } } };
  },

  status(st) {
    if (st.w === 2) return { text: 'Draw game', kind: 'draw', sub: 'The board is full.' };
    if (st.w !== undefined) return { text: `${gomoku.sides[st.w].name} wins!`, kind: 'win', side: st.w, sub: 'Five in a row.' };
    return { text: `${gomoku.sides[st.t].name}'s turn`, kind: 'turn', side: st.t, sub: st.n === 0 ? 'Place the first stone.' : `Move ${st.n + 1}` };
  },

  /** opts: { interactive, ghost: intersection index to preview }. */
  render(st, opts = {}) {
    const b = st.d.b, lm = st.d.lm;
    const win = st.w !== undefined && st.w !== 2 ? new Set(gomoku.winLine(st) || []) : null;
    let grid = '', stones = '', hits = '';
    for (let k = 0; k < N; k++) {
      grid += `<line x1="${pt(0)}" y1="${pt(k)}" x2="${pt(N - 1)}" y2="${pt(k)}" stroke="#4a2f14" stroke-opacity=".75" stroke-width="1.6"/>` +
        `<line x1="${pt(k)}" y1="${pt(0)}" x2="${pt(k)}" y2="${pt(N - 1)}" stroke="#4a2f14" stroke-opacity=".75" stroke-width="1.6"/>`;
    }
    for (const [r, c] of [[3, 3], [3, 11], [11, 3], [11, 11], [7, 7]]) grid += `<circle cx="${pt(c)}" cy="${pt(r)}" r="4.5" fill="#3c2410"/>`;
    for (let i = 0; i < N * N; i++) {
      const r = Math.floor(i / N), c = i % N, v = b[i];
      if (v !== '0') stones += stone(pt(c), pt(r), v, i, win && win.has(i), i === lm);
      else if (opts.interactive) hits += `<rect class="hit" data-sq="${i}" x="${pt(c) - STEP / 2}" y="${pt(r) - STEP / 2}" width="${STEP}" height="${STEP}" fill="#fff" fill-opacity="0" style="cursor:pointer"/>`;
    }
    let ghost = '';
    if (opts.ghost != null && b[opts.ghost] === '0') {
      const r = Math.floor(opts.ghost / N), c = opts.ghost % N;
      ghost = `<g opacity=".72">${stone(pt(c), pt(r), String(st.t + 1), 'g', false, false)}</g><circle cx="${pt(c)}" cy="${pt(r)}" r="21" fill="none" stroke="#ff5c7a" stroke-width="2.5" stroke-dasharray="4 4"/>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" class="board gomoku">
<defs>
  <linearGradient id="gm-wood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e8b86b"/><stop offset=".55" stop-color="#d49c4c"/><stop offset="1" stop-color="#b9822f"/></linearGradient>
  <pattern id="gm-grain" width="160" height="14" patternUnits="userSpaceOnUse"><rect width="160" height="14" fill="none"/><path d="M0 4Q40 1 80 4T160 4M0 10Q40 13 80 10T160 10" stroke="#8a5a1f" stroke-opacity=".16" stroke-width="1.4" fill="none"/></pattern>
  <radialGradient id="gm-blk" cx=".34" cy=".3" r=".85"><stop offset="0" stop-color="#6d7388"/><stop offset=".3" stop-color="#262935"/><stop offset="1" stop-color="#030409"/></radialGradient>
  <radialGradient id="gm-wht" cx=".34" cy=".3" r=".85"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#eee7d4"/><stop offset="1" stop-color="#b3a785"/></radialGradient>
  <radialGradient id="gm-spec" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  <filter id="gm-soft" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="2.2"/></filter>
  <filter id="gm-glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="4"/></filter>
</defs>
<rect x="8" y="14" width="624" height="624" rx="22" fill="#000" fill-opacity=".35" filter="url(#gm-soft)"/>
<rect x="4" y="4" width="632" height="632" rx="20" fill="url(#gm-wood)"/>
<rect x="4" y="4" width="632" height="632" rx="20" fill="url(#gm-grain)"/>
<rect x="5.5" y="5.5" width="629" height="629" rx="19" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="1.5"/>
<rect x="${pt(0) - 6}" y="${pt(0) - 6}" width="${(N - 1) * STEP + 12}" height="${(N - 1) * STEP + 12}" fill="none" stroke="#4a2f14" stroke-opacity=".45" stroke-width="2"/>
${grid}
${stones}
${ghost}
${hits}
</svg>`;
  },
};

function stone(x, y, v, id, isWin, isLast) {
  const g = v === '1' ? 'gm-blk' : 'gm-wht';
  return `<g id="gm-s${id}" transform="translate(${x} ${y})">
  <ellipse cx="2.5" cy="4" rx="18" ry="17" fill="#000" fill-opacity=".4" filter="url(#gm-soft)"/>
  ${isWin ? '<circle r="21" fill="#ff5c7a" filter="url(#gm-glow)"/>' : ''}
  <circle r="18.5" fill="url(#${g})"/>
  <circle r="18.5" fill="none" stroke="${v === '1' ? '#000' : '#8c805f'}" stroke-opacity=".6" stroke-width="1.4"/>
  <ellipse cx="-6" cy="-8" rx="8" ry="4.6" transform="rotate(-35 -6 -8)" fill="url(#gm-spec)" opacity="${v === '1' ? '.5' : '.8'}"/>
  ${isLast ? `<circle r="4.5" fill="${v === '1' ? '#ff9db0' : '#e0344f'}"/>` : ''}
</g>`;
}

export const GM_GEOM = { N, STEP, OFF, pt };
