// Connect 4: engine + shaded SVG renderer.
// Board string: 42 chars, row-major from the TOP row. '0' empty, '1' red, '2' yellow.

const COLS = 7, ROWS = 6;
const CELL = 88, GX = 24, GY = 96;               // grid origin inside the 664x664 viewBox
const cx = (c) => GX + CELL / 2 + c * CELL;
const cy = (r) => GY + CELL / 2 + r * CELL;

export const c4 = {
  id: 'c4',
  name: 'Connect 4',
  tagline: 'Drop discs, line up four.',
  sides: [
    { name: 'Red', color: '#ff4d63' },
    { name: 'Yellow', color: '#ffc42e' },
  ],
  viewBox: [664, 664],

  init: () => ({ b: '0'.repeat(COLS * ROWS), lm: null }),
  valid: (d) => typeof d.b === 'string' && /^[012]{42}$/.test(d.b) &&
    (d.lm === null || (Array.isArray(d.lm) && d.lm.length === 2)),

  /** Drop a disc in `col`. Returns the next state or null if illegal. */
  move(st, col) {
    if (st.w !== undefined || !Number.isInteger(col) || col < 0 || col >= COLS) return null;
    let row = -1;
    for (let r = ROWS - 1; r >= 0; r--) if (st.d.b[r * COLS + col] === '0') { row = r; break; }
    if (row < 0) return null;
    const arr = st.d.b.split('');
    arr[row * COLS + col] = String(st.t + 1);
    const b = arr.join('');
    const win = findWin(b);
    const full = !b.includes('0');
    return {
      ...st,
      t: 1 - st.t,
      n: st.n + 1,
      w: win ? st.t : full ? 2 : undefined,
      d: { b, lm: [col, row] },
    };
  },

  /** Room-server entry point: a move is just the column number. */
  apply(st, col) {
    const next = c4.move(st, col);
    return next ? { next } : null;
  },

  /** Row a disc would land in for `col`, or -1. */
  landingRow(st, col) {
    for (let r = ROWS - 1; r >= 0; r--) if (st.d.b[r * COLS + col] === '0') return r;
    return -1;
  },

  findWin: (st) => findWin(st.d.b),

  status(st) {
    if (st.w === 2) return { text: 'Draw game', kind: 'draw', sub: 'The board is full.' };
    if (st.w !== undefined) return { text: `${c4.sides[st.w].name} wins!`, kind: 'win', side: st.w, sub: 'Four in a row.' };
    return {
      text: `${c4.sides[st.t].name}'s turn`, kind: 'turn', side: st.t,
      sub: st.n === 0 ? 'New game. Drop the first disc.' : `Move ${st.n + 1}`,
    };
  },

  render(st, opts = {}) {
    const b = st.d.b;
    const win = st.w !== undefined && st.w !== 2 ? findWin(b) : null;
    const winSet = new Set((win || []).map(([c, r]) => r * COLS + c));
    const lm = st.d.lm;

    // plate with 42 punched holes (even-odd)
    const plateX = 16, plateY = 88, plateW = 632, plateH = 544, rx = 34;
    let plate = `M${plateX + rx} ${plateY}H${plateX + plateW - rx}A${rx} ${rx} 0 0 1 ${plateX + plateW} ${plateY + rx}` +
      `V${plateY + plateH - rx}A${rx} ${rx} 0 0 1 ${plateX + plateW - rx} ${plateY + plateH}` +
      `H${plateX + rx}A${rx} ${rx} 0 0 1 ${plateX} ${plateY + plateH - rx}V${plateY + rx}A${rx} ${rx} 0 0 1 ${plateX + rx} ${plateY}Z`;
    let holes = '', rims = '', discs = '', hoverZones = '';
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const x = cx(c), y = cy(r), v = b[r * COLS + c];
      plate += `M${x - 39} ${y}a39 39 0 1 0 78 0a39 39 0 1 0 -78 0Z`;
      rims += `<circle cx="${x}" cy="${y}" r="39.5" fill="none" stroke="url(#c4-rim)" stroke-width="3.5"/>` +
        `<circle cx="${x}" cy="${y}" r="45" fill="none" stroke="#ffffff" stroke-opacity=".07" stroke-width="2"/>` +
        `<circle cx="${x}" cy="${y}" r="39" fill="url(#c4-hole-shadow)"/>`;
      if (v !== '0') discs += disc(x, y, v === '1' ? 'r' : 'y', r * COLS + c, winSet.has(r * COLS + c), lm && lm[0] === c && lm[1] === r);
    }
    if (opts.interactive) {
      for (let c = 0; c < COLS; c++)
        hoverZones += `<rect class="hit" data-col="${c}" x="${GX + c * CELL}" y="0" width="${CELL}" height="${GY + ROWS * CELL}" fill="#fff" fill-opacity="0" style="cursor:pointer"/>`;
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${this.viewBox[0]} ${this.viewBox[1]}" class="board c4">
<defs>
  <linearGradient id="c4-plate" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#4b86ff"/><stop offset=".45" stop-color="#2358e6"/><stop offset="1" stop-color="#14349c"/>
  </linearGradient>
  <linearGradient id="c4-sheen" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".5" stop-color="#fff" stop-opacity=".03"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
  </linearGradient>
  <linearGradient id="c4-rim" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#0a1a5e"/><stop offset=".5" stop-color="#1c43c4"/><stop offset="1" stop-color="#7aa5ff"/>
  </linearGradient>
  <linearGradient id="c4-back" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#0e1a4f"/><stop offset="1" stop-color="#060b2a"/>
  </linearGradient>
  <radialGradient id="c4-hole-shadow" cx=".5" cy=".12" r=".95">
    <stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".5"/>
  </radialGradient>
  <radialGradient id="c4-red" cx=".34" cy=".3" r=".85">
    <stop offset="0" stop-color="#ff9aa6"/><stop offset=".35" stop-color="#ff4d63"/><stop offset=".8" stop-color="#c41233"/><stop offset="1" stop-color="#8a0b25"/>
  </radialGradient>
  <radialGradient id="c4-yel" cx=".34" cy=".3" r=".85">
    <stop offset="0" stop-color="#fff2a8"/><stop offset=".35" stop-color="#ffc42e"/><stop offset=".8" stop-color="#e08a00"/><stop offset="1" stop-color="#a65e00"/>
  </radialGradient>
  <radialGradient id="c4-spec" cx=".5" cy=".5" r=".5">
    <stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
  </radialGradient>
  <filter id="c4-blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6"/></filter>
  <filter id="c4-glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="5"/></filter>
  <clipPath id="c4-plate-clip"><path d="${plate}" clip-rule="evenodd"/></clipPath>
</defs>
<!-- floor shadow + feet -->
<ellipse cx="332" cy="648" rx="290" ry="14" fill="#000" fill-opacity=".45" filter="url(#c4-blur)"/>
<rect x="64" y="618" width="58" height="40" rx="10" fill="url(#c4-plate)"/>
<rect x="542" y="618" width="58" height="40" rx="10" fill="url(#c4-plate)"/>
<rect x="64" y="618" width="58" height="40" rx="10" fill="#000" fill-opacity=".22"/>
<rect x="542" y="618" width="58" height="40" rx="10" fill="#000" fill-opacity=".22"/>
<!-- dark back panel visible through the holes -->
<rect x="${GX - 6}" y="${GY - 6}" width="${COLS * CELL + 12}" height="${ROWS * CELL + 12}" rx="14" fill="url(#c4-back)"/>
<!-- discs sit behind the plate -->
${discs}
<!-- plate -->
<path d="${plate}" fill-rule="evenodd" fill="url(#c4-plate)"/>
<g clip-path="url(#c4-plate-clip)">
  <path d="${plate}" fill-rule="evenodd" fill="url(#c4-sheen)"/>
  <rect x="${plateX}" y="${plateY}" width="${plateW}" height="5" fill="#fff" fill-opacity=".28"/>
  <rect x="${plateX}" y="${plateY + plateH - 8}" width="${plateW}" height="8" fill="#000" fill-opacity=".25"/>
</g>
<rect x="${plateX + .75}" y="${plateY + .75}" width="${plateW - 1.5}" height="${plateH - 1.5}" rx="${rx}" fill="none" stroke="#9cc0ff" stroke-opacity=".35" stroke-width="1.5"/>
${rims}
${win ? winRings(win) : ''}
${hoverZones}
<g id="c4-ghost"></g>
</svg>`;
  },
};

function disc(x, y, kind, idx, isWin, isLast) {
  const g = kind === 'r' ? 'c4-red' : 'c4-yel';
  const dark = kind === 'r' ? '#7d0a21' : '#9a5a00';
  const light = kind === 'r' ? '#ffb3bc' : '#fff4b8';
  return `<g id="c4-d${idx}" data-idx="${idx}" transform="translate(${x} ${y})">
  <circle r="37" fill="url(#${g})"/>
  <circle r="37" fill="none" stroke="${dark}" stroke-opacity=".55" stroke-width="2"/>
  <circle r="27" fill="none" stroke="${dark}" stroke-opacity=".5" stroke-width="3"/>
  <circle r="24.5" fill="none" stroke="${light}" stroke-opacity=".55" stroke-width="1.5"/>
  <circle r="23" fill="${dark}" fill-opacity=".10"/>
  <ellipse cx="-12" cy="-16" rx="15" ry="9" transform="rotate(-35 -12 -16)" fill="url(#c4-spec)"/>
  ${isLast ? `<circle r="5" fill="#fff" fill-opacity=".9"/>` : ''}
</g>`;
}

function winRings(cells) {
  let s = '';
  for (const [c, r] of cells) {
    s += `<circle cx="${cx(c)}" cy="${cy(r)}" r="40" fill="none" stroke="#fff" stroke-width="7" stroke-opacity=".85" filter="url(#c4-glow)"/>` +
      `<circle cx="${cx(c)}" cy="${cy(r)}" r="40" fill="none" stroke="#fff" stroke-width="4"/>`;
  }
  return s;
}

function findWin(b) {
  const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const v = b[r * COLS + c];
    if (v === '0') continue;
    for (const [dc, dr] of dirs) {
      const cells = [[c, r]];
      for (let k = 1; k < 4; k++) {
        const cc = c + dc * k, rr = r + dr * k;
        if (cc < 0 || cc >= COLS || rr < 0 || rr >= ROWS || b[rr * COLS + cc] !== v) break;
        cells.push([cc, rr]);
      }
      if (cells.length === 4) return cells;
    }
  }
  return null;
}

export const C4_GEOM = { COLS, ROWS, CELL, GX, GY, cx, cy };
