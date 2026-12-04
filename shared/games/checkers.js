// Checkers (American / English draughts): engine + shaded SVG renderer.
// Board string: 64 chars row-major from the TOP-left. '.' empty.
// Side 0 (Red): 'a' man, 'A' king, starts at the bottom, moves up.
// Side 1 (White): 'b' man, 'B' king, starts at the top, moves down.
// Captures are mandatory, multi-jumps are enforced, a man that reaches the far row is crowned and stops.

const SZ = 70, OFF = 40;      // square size / frame width inside the 640x640 viewBox

const sideOf = (ch) => (ch === '.' ? -1 : ch === 'a' || ch === 'A' ? 0 : 1);
const isKing = (ch) => ch === 'A' || ch === 'B';
const dirsFor = (side, king) =>
  king ? [[-1, -1], [-1, 1], [1, -1], [1, 1]] : side === 0 ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]];

function jumpChains(board, from, side) {
  const out = [];
  const startKing = isKing(board[from]);
  (function rec(b, pos, king, path, caps) {
    let any = false;
    for (const [dr, dc] of dirsFor(side, king)) {
      const r = pos >> 3, c = pos & 7;
      const r2 = r + 2 * dr, c2 = c + 2 * dc;
      if (r2 < 0 || r2 > 7 || c2 < 0 || c2 > 7) continue;
      const mid = (r + dr) * 8 + (c + dc), land = r2 * 8 + c2;
      if (b[mid] !== '.' && sideOf(b[mid]) === 1 - side && b[land] === '.') {
        any = true;
        const nb = b.slice();
        nb[mid] = '.'; nb[pos] = '.';
        const crowned = !king && (side === 0 ? r2 === 0 : r2 === 7);
        nb[land] = king || crowned ? (side === 0 ? 'A' : 'B') : (side === 0 ? 'a' : 'b');
        if (crowned) out.push({ path: [...path, land], caps: [...caps, mid] });
        else rec(nb, land, king, [...path, land], [...caps, mid]);
      }
    }
    if (!any && path.length > 1) out.push({ path, caps });
  })(board, from, startKing, [from], []);
  return out;
}

function legalMoves(st) {
  const b = st.d.b.split('');
  const side = st.t;
  const jumps = [], steps = [];
  for (let i = 0; i < 64; i++) {
    if (sideOf(b[i]) !== side) continue;
    jumps.push(...jumpChains(b, i, side));
    if (jumps.length) continue;            // once any capture exists, steps are irrelevant
    for (const [dr, dc] of dirsFor(side, isKing(b[i]))) {
      const r = (i >> 3) + dr, c = (i & 7) + dc;
      if (r < 0 || r > 7 || c < 0 || c > 7) continue;
      if (b[r * 8 + c] === '.') steps.push({ path: [i, r * 8 + c], caps: [] });
    }
  }
  // a capture found by a later piece must discard steps collected from earlier pieces
  return jumps.length ? jumps : steps;
}

export const checkers = {
  id: 'checkers',
  name: 'Checkers',
  tagline: 'Jump, crown, outlast.',
  sides: [
    { name: 'Red', color: '#e5384b' },
    { name: 'White', color: '#f0e6cf' },
  ],
  viewBox: [640, 640],

  init() {
    let b = '';
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const dark = (r + c) % 2 === 1;
      b += !dark ? '.' : r < 3 ? 'b' : r > 4 ? 'a' : '.';
    }
    return { b, lm: null, q: 0 };
  },
  valid: (d) => typeof d.b === 'string' && /^[.abAB]{64}$/.test(d.b) &&
    (d.lm === null || (Array.isArray(d.lm) && d.lm.length === 2)) && Number.isInteger(d.q),

  legalMoves,

  /** Play a move given as its full square path, e.g. [41, 32] or [18, 36, 52]. Returns next state or null. */
  move(st, path) {
    if (st.w !== undefined) return null;
    const m = legalMoves(st).find((x) => x.path.length === path.length && x.path.every((v, i) => v === path[i]));
    if (!m) return null;
    const b = st.d.b.split('');
    const from = m.path[0], to = m.path[m.path.length - 1];
    let ch = b[from];
    b[from] = '.';
    for (const c of m.caps) b[c] = '.';
    const row = to >> 3;
    if (!isKing(ch) && (st.t === 0 ? row === 0 : row === 7)) ch = st.t === 0 ? 'A' : 'B';
    b[to] = ch;
    const nextState = {
      ...st, t: 1 - st.t, n: st.n + 1,
      d: { b: b.join(''), lm: [from, to], q: m.caps.length || !isKing(st.d.b[from]) ? 0 : st.d.q + 1 },
    };
    if (legalMoves(nextState).length === 0) nextState.w = st.t;
    else if (nextState.d.q >= 80) nextState.w = 2;
    return nextState;
  },

  /** Room-server entry point: a move is the square path (array of ints). */
  apply(st, path) {
    if (!Array.isArray(path) || path.length < 2 || path.length > 13 || !path.every(Number.isInteger)) return null;
    const next = checkers.move(st, path);
    return next ? { next } : null;
  },

  status(st) {
    if (st.w === 2) return { text: 'Draw game', kind: 'draw', sub: 'Too many quiet moves.' };
    if (st.w !== undefined) return { text: `${checkers.sides[st.w].name} wins!`, kind: 'win', side: st.w, sub: 'No moves left for the opponent.' };
    const mustJump = legalMoves(st).some((m) => m.caps.length);
    return {
      text: `${checkers.sides[st.t].name}'s turn`, kind: 'turn', side: st.t,
      sub: mustJump ? 'A capture is available, so you must jump.' : st.n === 0 ? 'New game.' : `Move ${st.n + 1}`,
    };
  },

  counts(st) {
    const c = [0, 0];
    for (const ch of st.d.b) if (ch !== '.') c[sideOf(ch)]++;
    return c;
  },

  /**
   * opts: { flip, interactive, selected (square), dests ([squares]), movable ([squares]) }
   * flip=true rotates the board 180 degrees so side 1 sees their pieces at the bottom.
   */
  render(st, opts = {}) {
    const flip = !!opts.flip;
    const pos = (i) => {
      let r = i >> 3, c = i & 7;
      if (flip) { r = 7 - r; c = 7 - c; }
      return [OFF + c * SZ + SZ / 2, OFF + r * SZ + SZ / 2];
    };
    const b = st.d.b;
    let squares = '', marks = '', pieces = '', hits = '';
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const dark = (r + c) % 2 === 1;
      // draw position of logical square (r,c)
      const dr = flip ? 7 - r : r, dc = flip ? 7 - c : c;
      const x = OFF + dc * SZ, y = OFF + dr * SZ;
      squares += `<rect x="${x}" y="${y}" width="${SZ}" height="${SZ}" fill="url(#ck-${dark ? 'dark' : 'light'})"/>`;
      if (opts.interactive && dark) hits += `<rect class="hit" data-sq="${r * 8 + c}" x="${x}" y="${y}" width="${SZ}" height="${SZ}" fill="#fff" fill-opacity="0"/>`;
    }
    const lm = st.d.lm;
    if (lm) for (const sq of lm) {
      const [px, py] = pos(sq);
      marks += `<rect x="${px - SZ / 2}" y="${py - SZ / 2}" width="${SZ}" height="${SZ}" fill="#ffd35c" fill-opacity=".30"/>` +
        `<rect x="${px - SZ / 2 + 1.5}" y="${py - SZ / 2 + 1.5}" width="${SZ - 3}" height="${SZ - 3}" fill="none" stroke="#ffe08a" stroke-opacity=".55" stroke-width="2"/>`;
    }
    if (opts.selected != null) {
      const [px, py] = pos(opts.selected);
      marks += `<rect x="${px - SZ / 2}" y="${py - SZ / 2}" width="${SZ}" height="${SZ}" fill="#ffe08a" fill-opacity=".16"/>` +
        `<rect x="${px - SZ / 2 + 2}" y="${py - SZ / 2 + 2}" width="${SZ - 4}" height="${SZ - 4}" fill="none" stroke="#9be0ff" stroke-width="3.5" filter="url(#ck-glow)"/>` +
        `<rect x="${px - SZ / 2 + 2}" y="${py - SZ / 2 + 2}" width="${SZ - 4}" height="${SZ - 4}" fill="none" stroke="#d8f4ff" stroke-width="2"/>`;
    }
    for (const sq of opts.dests || []) {
      const [px, py] = pos(sq);
      marks += `<circle cx="${px}" cy="${py}" r="14" fill="#7dd3fc" fill-opacity=".9" filter="url(#ck-glow)"/>` +
        `<circle cx="${px}" cy="${py}" r="11" fill="#e0f7ff"/>`;
    }
    // draw order top-to-bottom so lower shadows land on top of upper pieces naturally
    const order = [];
    for (let i = 0; i < 64; i++) if (b[i] !== '.') order.push(i);
    order.sort((a, c) => pos(a)[1] - pos(c)[1]);
    for (const i of order) {
      const [px, py] = pos(i);
      const glow = (opts.movable || []).includes(i);
      pieces += piece(px, py, b[i], i, glow);
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${this.viewBox[0]} ${this.viewBox[1]}" class="board checkers">
<defs>
  <linearGradient id="ck-frame" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#8a5a34"/><stop offset=".5" stop-color="#5b3519"/><stop offset="1" stop-color="#3e2310"/>
  </linearGradient>
  <linearGradient id="ck-light" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#f3dcae"/><stop offset="1" stop-color="#dcba80"/>
  </linearGradient>
  <linearGradient id="ck-dark" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#7d4a2a"/><stop offset="1" stop-color="#5a3219"/>
  </linearGradient>
  <pattern id="ck-grain" width="80" height="14" patternUnits="userSpaceOnUse">
    <rect width="80" height="14" fill="none"/>
    <path d="M0 3 Q20 1 40 3 T80 3" stroke="#000" stroke-opacity=".06" stroke-width="1" fill="none"/>
    <path d="M0 9 Q25 11 50 8 T80 9" stroke="#fff" stroke-opacity=".05" stroke-width="1" fill="none"/>
    <path d="M0 12.5 Q30 13.5 55 12 T80 12.5" stroke="#000" stroke-opacity=".05" stroke-width=".8" fill="none"/>
  </pattern>
  <radialGradient id="ck-red-top" cx=".35" cy=".3" r=".9">
    <stop offset="0" stop-color="#ff8e98"/><stop offset=".45" stop-color="#e5384b"/><stop offset="1" stop-color="#8f1325"/>
  </radialGradient>
  <radialGradient id="ck-wht-top" cx=".35" cy=".3" r=".9">
    <stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#efe3c8"/><stop offset="1" stop-color="#b9a679"/>
  </radialGradient>
  <linearGradient id="ck-red-side" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b21d30"/><stop offset="1" stop-color="#5e0a17"/></linearGradient>
  <linearGradient id="ck-wht-side" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cdbb8e"/><stop offset="1" stop-color="#8c7a50"/></linearGradient>
  <linearGradient id="ck-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0a0"/><stop offset=".5" stop-color="#ffc83a"/><stop offset="1" stop-color="#c78612"/></linearGradient>
  <radialGradient id="ck-spec" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  <filter id="ck-blur" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="3.2"/></filter>
  <filter id="ck-glow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="4"/></filter>
  <filter id="ck-shadow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="9"/></filter>
</defs>
<rect x="10" y="22" width="620" height="612" rx="30" fill="#000" fill-opacity=".45" filter="url(#ck-shadow)"/>
<rect x="4" y="4" width="632" height="632" rx="28" fill="url(#ck-frame)"/>
<rect x="4" y="4" width="632" height="632" rx="28" fill="url(#ck-grain)"/>
<rect x="5.5" y="5.5" width="629" height="629" rx="27" fill="none" stroke="#e6b98a" stroke-opacity=".35" stroke-width="2"/>
<rect x="${OFF - 5}" y="${OFF - 5}" width="${SZ * 8 + 10}" height="${SZ * 8 + 10}" rx="6" fill="#2a1608"/>
${squares}
<rect x="${OFF}" y="${OFF}" width="${SZ * 8}" height="${SZ * 8}" fill="url(#ck-grain)"/>
<rect x="${OFF}" y="${OFF}" width="${SZ * 8}" height="${SZ * 8}" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="2"/>
<rect x="${OFF}" y="${OFF}" width="${SZ * 8}" height="10" fill="#000" fill-opacity=".18"/>
${marks}
${pieces}
${hits}
</svg>`;
  },
};

function piece(x, y, ch, idx, glow) {
  const red = sideOf(ch) === 0;
  const top = red ? 'ck-red-top' : 'ck-wht-top';
  const side = red ? 'ck-red-side' : 'ck-wht-side';
  const edge = red ? '#4d0713' : '#6f5f3a';
  const groove = red ? '#7a0f20' : '#9a8860';
  const king = isKing(ch);
  return `<g id="ck-p${idx}" data-sq="${idx}" transform="translate(${x} ${y})">
  <ellipse cx="3" cy="9" rx="29" ry="25" fill="#000" fill-opacity=".5" filter="url(#ck-blur)"/>
  ${glow ? `<circle r="33" fill="none" stroke="#7dd3fc" stroke-width="4" stroke-opacity=".9" filter="url(#ck-glow)"/>` : ''}
  <circle cy="4" r="30" fill="url(#${side})"/>
  <circle r="30" fill="url(#${top})"/>
  <circle r="30" fill="none" stroke="${edge}" stroke-opacity=".7" stroke-width="1.5"/>
  <circle r="23.5" fill="none" stroke="${groove}" stroke-opacity=".65" stroke-width="2.5"/>
  <circle r="21.5" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="1"/>
  <circle r="16" fill="none" stroke="${groove}" stroke-opacity=".35" stroke-width="1.5"/>
  ${king ? crown() : ''}
  <ellipse cx="-11" cy="-15" rx="13" ry="7" transform="rotate(-38 -11 -15)" fill="url(#ck-spec)"/>
</g>`;
}

function crown() {
  return `<g transform="translate(0 1.5)">
  <path d="M-13 8 L-15 -8 L-7 -1.5 L0 -11 L7 -1.5 L15 -8 L13 8 Z" fill="url(#ck-gold)" stroke="#8a5a08" stroke-width="1.4" stroke-linejoin="round"/>
  <rect x="-13" y="5" width="26" height="4.5" rx="1.5" fill="#d89a1c" stroke="#8a5a08" stroke-width="1"/>
  <circle cx="-15" cy="-8.5" r="2.2" fill="#fff6c0" stroke="#8a5a08" stroke-width=".8"/>
  <circle cx="0" cy="-11.5" r="2.4" fill="#fff6c0" stroke="#8a5a08" stroke-width=".8"/>
  <circle cx="15" cy="-8.5" r="2.2" fill="#fff6c0" stroke="#8a5a08" stroke-width=".8"/>
</g>`;
}

export const CK_GEOM = { SZ, OFF };
