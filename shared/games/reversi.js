// Reversi (Othello): engine + shaded SVG renderer.
// Board string: 64 chars row-major from the top-left. '0' empty, '1' black (side 0, moves first), '2' white (side 1).
// If a player has no legal move they pass automatically; the game ends when neither can move.

const SZ = 73, OFF = 28;                       // square size / frame width inside the 640x640 viewBox
const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const cx = (c) => OFF + c * SZ + SZ / 2;

function flipsFor(b, idx, me) {
  if (b[idx] !== '0') return [];
  const opp = me === '1' ? '2' : '1';
  const r = idx >> 3, c = idx & 7, out = [];
  for (const [dr, dc] of DIRS) {
    let rr = r + dr, cc = c + dc;
    const line = [];
    while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === opp) { line.push(rr * 8 + cc); rr += dr; cc += dc; }
    if (line.length && rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === me) out.push(...line);
  }
  return out;
}
function legalList(b, me) {
  const out = [];
  for (let i = 0; i < 64; i++) if (b[i] === '0' && flipsFor(b, i, me).length) out.push(i);
  return out;
}
function count(b) {
  let k = [0, 0];
  for (const ch of b) if (ch === '1') k[0]++; else if (ch === '2') k[1]++;
  return k;
}

export const reversi = {
  id: 'reversi',
  name: 'Reversi',
  tagline: 'Outflank, flip, own the board.',
  sides: [
    { name: 'Black', color: '#9aa6d0' },
    { name: 'White', color: '#f4efe2' },
  ],
  viewBox: [640, 640],

  init() {
    const b = Array(64).fill('0');
    b[27] = '2'; b[36] = '2'; b[28] = '1'; b[35] = '1';
    return { b: b.join(''), lm: null, fl: [], ps: 0 };
  },

  legalMoves: (st) => (st.w === undefined ? legalList(st.d.b, String(st.t + 1)) : []),
  flipsFor: (st, idx) => flipsFor(st.d.b, idx, String(st.t + 1)),
  count: (st) => count(st.d.b),

  /** A move is the square index 0..63. */
  apply(st, idx) {
    if (st.w !== undefined || !Number.isInteger(idx) || idx < 0 || idx > 63) return null;
    const me = String(st.t + 1), opp = String(2 - st.t);
    const fl = flipsFor(st.d.b, idx, me);
    if (!fl.length) return null;
    const b = st.d.b.split('');
    b[idx] = me;
    for (const f of fl) b[f] = me;
    const bs = b.join('');
    let t = 1 - st.t, ps = 0, w;
    if (!legalList(bs, opp).length) {
      if (legalList(bs, me).length) { t = st.t; ps = 1; }
      else { const [k0, k1] = count(bs); w = k0 > k1 ? 0 : k1 > k0 ? 1 : 2; }
    }
    return { next: { ...st, t, n: st.n + 1, w, d: { b: bs, lm: idx, fl, ps } } };
  },

  status(st) {
    const [k0, k1] = count(st.d.b);
    const tally = `Black ${k0} · White ${k1}`;
    if (st.w === 2) return { text: 'Draw game', kind: 'draw', sub: tally };
    if (st.w !== undefined) return { text: `${reversi.sides[st.w].name} wins!`, kind: 'win', side: st.w, sub: tally };
    const sub = st.d.ps ? `${reversi.sides[1 - st.t].name} had no move and passed. ${tally}` : tally;
    return { text: `${reversi.sides[st.t].name}'s turn`, kind: 'turn', side: st.t, sub };
  },

  /** opts: { interactive }. Discs are <g id="rv-d{idx}"> so the client can animate flips. */
  render(st, opts = {}) {
    const b = st.d.b, lm = st.d.lm;
    const hints = opts.interactive && st.w === undefined ? legalList(b, String(st.t + 1)) : [];
    let cells = '', discs = '', marks = '', hits = '';
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const i = r * 8 + c, x = OFF + c * SZ, y = OFF + r * SZ;
      cells += `<rect x="${x}" y="${y}" width="${SZ}" height="${SZ}" fill="url(#rv-${(r + c) % 2 ? 'a' : 'b'})"/>`;
      const v = b[i];
      if (v !== '0') discs += disc(cx(c), cx(r), v, i);
      if (hints.includes(i)) marks += `<circle cx="${cx(c)}" cy="${cx(r)}" r="9" fill="#fff" fill-opacity=".55"/><circle cx="${cx(c)}" cy="${cx(r)}" r="9" fill="none" stroke="#0a3a22" stroke-opacity=".5" stroke-width="2"/>`;
      if (opts.interactive) hits += `<rect class="hit" data-sq="${i}" x="${x}" y="${y}" width="${SZ}" height="${SZ}" fill="#fff" fill-opacity="0" style="cursor:pointer"/>`;
    }
    if (lm != null) marks += `<circle cx="${cx(lm & 7)}" cy="${cx(lm >> 3)}" r="6" fill="#ff5c7a" stroke="#fff" stroke-width="2"/>`;
    let lines = '';
    for (let k = 0; k <= 8; k++) {
      lines += `<line x1="${OFF + k * SZ}" y1="${OFF}" x2="${OFF + k * SZ}" y2="${OFF + 8 * SZ}" stroke="#04281a" stroke-opacity=".55" stroke-width="2"/>` +
        `<line x1="${OFF}" y1="${OFF + k * SZ}" x2="${OFF + 8 * SZ}" y2="${OFF + k * SZ}" stroke="#04281a" stroke-opacity=".55" stroke-width="2"/>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" class="board reversi">
<defs>
  <linearGradient id="rv-frame" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b2a1e"/><stop offset=".5" stop-color="#2a1d14"/><stop offset="1" stop-color="#1b120b"/></linearGradient>
  <linearGradient id="rv-a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1f9a5f"/><stop offset="1" stop-color="#157a49"/></linearGradient>
  <linearGradient id="rv-b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1a8c55"/><stop offset="1" stop-color="#11713f"/></linearGradient>
  <radialGradient id="rv-blk" cx=".34" cy=".3" r=".85"><stop offset="0" stop-color="#6d7388"/><stop offset=".3" stop-color="#2a2d3a"/><stop offset="1" stop-color="#05060b"/></radialGradient>
  <radialGradient id="rv-wht" cx=".34" cy=".3" r=".85"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#f1ead8"/><stop offset="1" stop-color="#b9ad8e"/></radialGradient>
  <radialGradient id="rv-spec" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  <filter id="rv-soft" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="3.2"/></filter>
</defs>
<rect x="6" y="10" width="628" height="628" rx="26" fill="#000" fill-opacity=".35" filter="url(#rv-soft)"/>
<rect x="4" y="4" width="632" height="632" rx="24" fill="url(#rv-frame)"/>
<rect x="5.5" y="5.5" width="629" height="629" rx="23" fill="none" stroke="#ffffff" stroke-opacity=".14" stroke-width="1.5"/>
${cells}
${lines}
<rect x="${OFF}" y="${OFF}" width="${8 * SZ}" height="${8 * SZ}" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="3"/>
${discs}
${marks}
${hits}
</svg>`;
  },
};

function disc(x, y, v, i) {
  const g = v === '1' ? 'rv-blk' : 'rv-wht';
  const edge = v === '1' ? '#000' : '#8c805f';
  return `<g id="rv-d${i}" data-v="${v}" transform="translate(${x} ${y})">
  <ellipse cx="3" cy="5" rx="30" ry="28" fill="#000" fill-opacity=".38" filter="url(#rv-soft)"/>
  <circle r="30" fill="url(#${g})"/>
  <circle r="30" fill="none" stroke="${edge}" stroke-opacity=".7" stroke-width="2"/>
  <circle r="22" fill="none" stroke="${v === '1' ? '#fff' : '#fff'}" stroke-opacity="${v === '1' ? '.08' : '.55'}" stroke-width="1.5"/>
  <ellipse cx="-10" cy="-14" rx="13" ry="7.5" transform="rotate(-35 -10 -14)" fill="url(#rv-spec)" opacity="${v === '1' ? '.55' : '.85'}"/>
</g>`;
}

export const RV_GEOM = { SZ, OFF, cx };
