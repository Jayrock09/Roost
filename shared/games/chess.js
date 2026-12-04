// Chess: full rules (castling, en passant, promotion, check/checkmate, stalemate, 50-move, repetition,
// insufficient material) + shaded SVG renderer with hand-drawn piece art.
//
// Board string: 64 chars, index = row*8 + col, row 0 is rank 8 (top), col 0 is file a. '.' empty,
// uppercase = White (side 0, moves first), lowercase = Black (side 1).
// d = { b, c: castling rights ('KQkq' subset), ep: en-passant target square or -1, hm: halfmove clock,
//       lm: [from,to] | null, h: [position hashes since the last irreversible move], ck: side to move is in check, r: end reason }

const START = 'rnbqkbnr' + 'pppppppp' + '.'.repeat(32) + 'PPPPPPPP' + 'RNBQKBNR';
const SZ = 73, OFF = 28;

const isWhite = (ch) => ch !== '.' && ch === ch.toUpperCase();
const sideOf = (ch) => (ch === '.' ? -1 : isWhite(ch) ? 0 : 1);
const inB = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
const KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KG = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const DG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const OR = [[-1, 0], [1, 0], [0, -1], [0, 1]];

/** Is square `sq` attacked by side `by`? */
function attacked(b, sq, by) {
  const r = sq >> 3, c = sq & 7;
  const pr = by === 0 ? r + 1 : r - 1, pawn = by === 0 ? 'P' : 'p';
  for (const dc of [-1, 1]) if (inB(pr, c + dc) && b[pr * 8 + c + dc] === pawn) return true;
  const kn = by === 0 ? 'N' : 'n', kg = by === 0 ? 'K' : 'k';
  for (const [dr, dc] of KN) if (inB(r + dr, c + dc) && b[(r + dr) * 8 + c + dc] === kn) return true;
  for (const [dr, dc] of KG) if (inB(r + dr, c + dc) && b[(r + dr) * 8 + c + dc] === kg) return true;
  const q = by === 0 ? 'Q' : 'q', rk = by === 0 ? 'R' : 'r', bs = by === 0 ? 'B' : 'b';
  for (const [dr, dc] of OR) {
    let rr = r + dr, cc = c + dc;
    while (inB(rr, cc)) { const ch = b[rr * 8 + cc]; if (ch !== '.') { if (ch === q || ch === rk) return true; break; } rr += dr; cc += dc; }
  }
  for (const [dr, dc] of DG) {
    let rr = r + dr, cc = c + dc;
    while (inB(rr, cc)) { const ch = b[rr * 8 + cc]; if (ch !== '.') { if (ch === q || ch === bs) return true; break; } rr += dr; cc += dc; }
  }
  return false;
}

const kingSq = (b, side) => b.indexOf(side === 0 ? 'K' : 'k');
const inCheck = (b, side) => { const k = kingSq(b, side); return k >= 0 && attacked(b, k, 1 - side); };

function pseudo(d, side) {
  const b = d.b, out = [];
  for (let sq = 0; sq < 64; sq++) {
    const ch = b[sq];
    if (sideOf(ch) !== side) continue;
    const type = ch.toLowerCase(), r = sq >> 3, c = sq & 7;
    if (type === 'p') {
      const dir = side === 0 ? -1 : 1, start = side === 0 ? 6 : 1, last = side === 0 ? 0 : 7;
      const add = (t) => { if ((t >> 3) === last) for (const p of 'qrbn') out.push({ f: sq, t, p }); else out.push({ f: sq, t }); };
      if (inB(r + dir, c) && b[(r + dir) * 8 + c] === '.') {
        add((r + dir) * 8 + c);
        if (r === start && b[(r + 2 * dir) * 8 + c] === '.') out.push({ f: sq, t: (r + 2 * dir) * 8 + c });
      }
      for (const dc of [-1, 1]) {
        if (!inB(r + dir, c + dc)) continue;
        const t = (r + dir) * 8 + c + dc;
        if (b[t] !== '.' && sideOf(b[t]) === 1 - side) add(t);
        else if (t === d.ep) out.push({ f: sq, t, ep: true });
      }
    } else if (type === 'n' || type === 'k') {
      for (const [dr, dc] of type === 'n' ? KN : KG) {
        if (!inB(r + dr, c + dc)) continue;
        const t = (r + dr) * 8 + c + dc;
        if (sideOf(b[t]) !== side) out.push({ f: sq, t });
      }
      if (type === 'k') {
        const home = side === 0 ? 60 : 4;
        if (sq === home && !attacked(b, home, 1 - side)) {
          const K = side === 0 ? 'K' : 'k', Q = side === 0 ? 'Q' : 'q', rook = side === 0 ? 'R' : 'r';
          if (d.c.includes(K) && b[home + 1] === '.' && b[home + 2] === '.' && b[home + 3] === rook && !attacked(b, home + 1, 1 - side)) out.push({ f: sq, t: home + 2, castle: 'K' });
          if (d.c.includes(Q) && b[home - 1] === '.' && b[home - 2] === '.' && b[home - 3] === '.' && b[home - 4] === rook && !attacked(b, home - 1, 1 - side)) out.push({ f: sq, t: home - 2, castle: 'Q' });
        }
      }
    } else {
      const dirs = type === 'b' ? DG : type === 'r' ? OR : KG;
      for (const [dr, dc] of dirs) {
        let rr = r + dr, cc = c + dc;
        while (inB(rr, cc)) {
          const t = rr * 8 + cc, s = sideOf(b[t]);
          if (s === side) break;
          out.push({ f: sq, t });
          if (s === 1 - side) break;
          rr += dr; cc += dc;
        }
      }
    }
  }
  return out;
}

function boardAfter(b, side, m) {
  const a = b.split('');
  const piece = a[m.f];
  a[m.f] = '.';
  if (m.ep) a[(m.f >> 3) * 8 + (m.t & 7)] = '.';
  if (m.castle) {
    const home = side === 0 ? 60 : 4, rook = side === 0 ? 'R' : 'r';
    if (m.castle === 'K') { a[home + 3] = '.'; a[home + 1] = rook; } else { a[home - 4] = '.'; a[home - 1] = rook; }
  }
  a[m.t] = m.p ? (side === 0 ? m.p.toUpperCase() : m.p) : piece;
  return a.join('');
}

function legal(d, side) {
  return pseudo(d, side).filter((m) => !inCheck(boardAfter(d.b, side, m), side));
}

function hashOf(b, side, c, ep) {
  let h = 2166136261;
  const s = b + side + c + ep;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16);
}

function insufficient(b) {
  const rest = [];
  for (const ch of b) if (ch !== '.' && ch.toLowerCase() !== 'k') rest.push(ch.toLowerCase());
  if (!rest.length) return true;
  if (rest.length === 1 && (rest[0] === 'b' || rest[0] === 'n')) return true;
  return false;
}

const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

export const chess = {
  id: 'chess',
  name: 'Chess',
  tagline: 'The classic. Full rules, no shortcuts.',
  sides: [
    { name: 'White', color: '#f4efe2' },
    { name: 'Black', color: '#8f9ac2' },
  ],
  viewBox: [640, 640],

  init: () => ({ b: START, c: 'KQkq', ep: -1, hm: 0, lm: null, h: [hashOf(START, 0, 'KQkq', -1)], ck: false, r: '' }),

  /** Legal moves for the side to move: [{ f, t, p?, castle?, ep? }]. */
  legalMoves: (st) => (st.w === undefined ? legal(st.d, st.t) : []),
  inCheck: (st) => inCheck(st.d.b, st.t),

  /** A move is { f, t, p? } with squares 0..63 and p one of 'q','r','b','n' (defaults to queen). */
  apply(st, mv) {
    if (st.w !== undefined || !mv || !Number.isInteger(mv.f) || !Number.isInteger(mv.t)) return null;
    const promo = mv.p == null ? 'q' : String(mv.p);
    const m = legal(st.d, st.t).find((x) => x.f === mv.f && x.t === mv.t && (!x.p || x.p === promo));
    if (!m) return null;
    const side = st.t, d = st.d, piece = d.b[m.f];
    const capture = d.b[m.t] !== '.' || m.ep;
    const b = boardAfter(d.b, side, m);
    let c = d.c;
    const strip = (chars) => { for (const x of chars) c = c.replace(x, ''); };
    if (piece === 'K') strip('KQ'); else if (piece === 'k') strip('kq');
    for (const sq of [m.f, m.t]) { if (sq === 63) strip('K'); else if (sq === 56) strip('Q'); else if (sq === 7) strip('k'); else if (sq === 0) strip('q'); }
    let ep = -1;
    if (piece.toLowerCase() === 'p' && Math.abs(m.t - m.f) === 16) {
      const enemy = side === 0 ? 'p' : 'P', row = m.t >> 3, col = m.t & 7;
      if ((col > 0 && b[row * 8 + col - 1] === enemy) || (col < 7 && b[row * 8 + col + 1] === enemy)) ep = (m.f + m.t) / 2;
    }
    const irreversible = piece.toLowerCase() === 'p' || capture || c !== d.c;
    const hm = irreversible ? 0 : d.hm + 1;
    const nextSide = 1 - side;
    const key = hashOf(b, nextSide, c, ep);
    const h = irreversible ? [key] : [...d.h, key].slice(-110);
    const nd = { b, c, ep, hm, lm: [m.f, m.t], h, ck: inCheck(b, nextSide), r: '' };
    const next = { ...st, t: nextSide, n: st.n + 1, d: nd };
    if (!legal(nd, nextSide).length) {
      if (nd.ck) { next.w = side; nd.r = 'checkmate'; } else { next.w = 2; nd.r = 'stalemate'; }
    } else if (insufficient(b)) { next.w = 2; nd.r = 'insufficient'; }
    else if (hm >= 100) { next.w = 2; nd.r = 'fifty'; }
    else if (h.filter((x) => x === key).length >= 3) { next.w = 2; nd.r = 'repetition'; }
    return { next };
  },

  status(st) {
    if (st.w === 2) {
      const why = { stalemate: 'Stalemate: no legal moves.', insufficient: 'Neither side can checkmate.', fifty: 'Fifty moves without a capture or pawn move.', repetition: 'Same position three times.' }[st.d.r] || 'Draw.';
      return { text: 'Draw game', kind: 'draw', sub: why };
    }
    if (st.w !== undefined) return { text: `${chess.sides[st.w].name} wins!`, kind: 'win', side: st.w, sub: st.d.r === 'checkmate' ? 'Checkmate.' : '' };
    return {
      text: `${chess.sides[st.t].name}'s turn`, kind: 'turn', side: st.t,
      sub: st.d.ck ? 'Check!' : st.n === 0 ? 'New game.' : `Move ${Math.floor(st.n / 2) + 1}`,
    };
  },

  /** opts: { flip, interactive, selected, dests: [{t, cap}], promo: { sq, side } | null } */
  render(st, opts = {}) {
    const flip = !!opts.flip, b = st.d.b, lm = st.d.lm;
    const pos = (i) => {
      let r = i >> 3, c = i & 7;
      if (flip) { r = 7 - r; c = 7 - c; }
      return [OFF + c * SZ + SZ / 2, OFF + r * SZ + SZ / 2, OFF + c * SZ, OFF + r * SZ];
    };
    let sq = '', marks = '', pieces = '', hits = '', labels = '';
    const checkSq = st.d.ck && st.w === undefined ? kingSq(b, st.t) : st.w !== undefined && st.d.r === 'checkmate' ? kingSq(b, 1 - st.w) : -1;
    for (let i = 0; i < 64; i++) {
      const [x, y, x0, y0] = pos(i);
      const dark = ((i >> 3) + (i & 7)) % 2 === 1;
      sq += `<rect x="${x0}" y="${y0}" width="${SZ}" height="${SZ}" fill="url(#ch-${dark ? 'dk' : 'lt'})"/>`;
      if (lm && (lm[0] === i || lm[1] === i)) marks += `<rect x="${x0}" y="${y0}" width="${SZ}" height="${SZ}" fill="#ffd84a" fill-opacity=".38"/>`;
      if (i === checkSq) marks += `<circle cx="${x}" cy="${y}" r="${SZ * 0.62}" fill="url(#ch-chk)"/>`;
      if (opts.selected === i) marks += `<rect x="${x0 + 2}" y="${y0 + 2}" width="${SZ - 4}" height="${SZ - 4}" fill="#4cc3ff" fill-opacity=".38" stroke="#4cc3ff" stroke-width="3"/>`;
      if (b[i] !== '.') pieces += `<g id="ch-p${i}" transform="translate(${x} ${y})"><ellipse cx="2" cy="26" rx="24" ry="7" fill="#000" fill-opacity=".3" filter="url(#ch-soft)"/><g transform="scale(.84) translate(-50 -54)"><use href="#ch-${isWhite(b[i]) ? 'w' : 'b'}${b[i].toUpperCase()}"/></g></g>`;
      if (opts.interactive) hits += `<rect class="hit" data-sq="${i}" x="${x0}" y="${y0}" width="${SZ}" height="${SZ}" fill="#fff" fill-opacity="0" style="cursor:pointer"/>`;
    }
    for (const dst of opts.dests || []) {
      const [x, y, x0, y0] = pos(dst.t);
      marks += dst.cap
        ? `<path d="M${x0} ${y0 + 20}V${y0}H${x0 + 20}M${x0 + SZ - 20} ${y0}H${x0 + SZ}V${y0 + 20}M${x0 + SZ} ${y0 + SZ - 20}V${y0 + SZ}H${x0 + SZ - 20}M${x0 + 20} ${y0 + SZ}H${x0}V${y0 + SZ - 20}" fill="none" stroke="#ff5c7a" stroke-width="6" stroke-opacity=".9"/>`
        : `<circle cx="${x}" cy="${y}" r="11" fill="#1d2a52" fill-opacity=".5"/><circle cx="${x}" cy="${y}" r="11" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2"/>`;
    }
    for (let k = 0; k < 8; k++) {
      const f = flip ? 7 - k : k, rk = flip ? k : 7 - k;
      labels += `<text x="${OFF + k * SZ + SZ / 2}" y="${OFF + 8 * SZ + 19}" text-anchor="middle" font-size="15" font-weight="700" fill="#c8b9a0" fill-opacity=".85" font-family="Inter, DejaVu Sans, Arial, sans-serif">${'abcdefgh'[f]}</text>` +
        `<text x="14" y="${OFF + k * SZ + SZ / 2 + 5}" text-anchor="middle" font-size="15" font-weight="700" fill="#c8b9a0" fill-opacity=".85" font-family="Inter, DejaVu Sans, Arial, sans-serif">${rk + 1}</text>`;
    }
    let promo = '';
    if (opts.promo) {
      const side = opts.promo.side;
      promo = `<rect x="0" y="0" width="640" height="640" rx="24" fill="#050816" fill-opacity=".62"/>
<rect x="110" y="236" width="420" height="168" rx="26" fill="#1a2250" stroke="#4a58a8" stroke-width="2"/>
<text x="320" y="270" text-anchor="middle" font-size="19" font-weight="800" fill="#eef1ff" font-family="Inter, DejaVu Sans, Arial, sans-serif">Promote to</text>` +
        ['q', 'r', 'b', 'n'].map((p, k) => `<g class="hit" data-promo="${p}" style="cursor:pointer" transform="translate(${158 + k * 108} 322)"><rect x="-44" y="-46" width="88" height="92" rx="16" fill="#ffffff" fill-opacity=".08" stroke="#fff" stroke-opacity=".25"/><g transform="scale(.72) translate(-50 -52)"><use href="#ch-${side === 0 ? 'w' : 'b'}${p.toUpperCase()}"/></g></g>`).join('');
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" class="board chess">
<defs>
  <linearGradient id="ch-frame" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a3326"/><stop offset=".5" stop-color="#33231a"/><stop offset="1" stop-color="#21160f"/></linearGradient>
  <linearGradient id="ch-lt" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1ecdc"/><stop offset="1" stop-color="#dcd5be"/></linearGradient>
  <linearGradient id="ch-dk" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7b9bbd"/><stop offset="1" stop-color="#5f7f9f"/></linearGradient>
  <radialGradient id="ch-chk" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ff2d55" stop-opacity=".95"/><stop offset=".6" stop-color="#ff2d55" stop-opacity=".35"/><stop offset="1" stop-color="#ff2d55" stop-opacity="0"/></radialGradient>
  <linearGradient id="ch-gw" gradientUnits="userSpaceOnUse" x1="18" y1="0" x2="82" y2="0"><stop offset="0" stop-color="#fffdf6"/><stop offset=".5" stop-color="#f1e6c8"/><stop offset="1" stop-color="#cdb98a"/></linearGradient>
  <linearGradient id="ch-gb" gradientUnits="userSpaceOnUse" x1="18" y1="0" x2="82" y2="0"><stop offset="0" stop-color="#58607d"/><stop offset=".5" stop-color="#2a2f45"/><stop offset="1" stop-color="#0e1120"/></linearGradient>
  <linearGradient id="ch-sheen" gradientUnits="userSpaceOnUse" x1="18" y1="0" x2="82" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".0"/><stop offset=".22" stop-color="#fff" stop-opacity=".5"/><stop offset=".42" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></linearGradient>
  <filter id="ch-soft" x="-40%" y="-80%" width="180%" height="260%"><feGaussianBlur stdDeviation="3"/></filter>
${pieceDefs()}
</defs>
<rect x="6" y="10" width="628" height="628" rx="26" fill="#000" fill-opacity=".35" filter="url(#ch-soft)"/>
<rect x="4" y="4" width="632" height="632" rx="24" fill="url(#ch-frame)"/>
<rect x="5.5" y="5.5" width="629" height="629" rx="23" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="1.5"/>
${labels}
${sq}
<rect x="${OFF}" y="${OFF}" width="${8 * SZ}" height="${8 * SZ}" fill="none" stroke="#000" stroke-opacity=".55" stroke-width="3"/>
${marks}
${pieces}
${hits}
${promo}
</svg>`;
  },
};

// ---- piece art: 100x100 boxes, drawn from simple shapes and shaded like turned wood/ivory ----
const BASE = '<path d="M20 90 Q20 82 27 80 H73 Q80 82 80 90 Z"/>';
const ART = {
  P: ['<circle cx="50" cy="29" r="12.5"/>', '<path d="M38 46 Q50 38 62 46 L60 52 Q50 48 40 52 Z"/>', '<path d="M41 52 Q44 66 33 80 H67 Q56 66 59 52 Z"/>', BASE],
  R: ['<path d="M29 13 H40 V22 H45 V13 H55 V22 H60 V13 H71 V35 Q71 39 67 40 H33 Q29 39 29 35 Z"/>', '<path d="M36 40 H64 L62 49 H38 Z"/>', '<path d="M37 49 H63 L68 78 H32 Z"/>', BASE],
  B: ['<circle cx="50" cy="13" r="5.5"/>', '<path d="M50 19 C64 27 70 40 63 52 C61 56 59 58 59 60 H41 C41 58 39 56 37 52 C30 40 36 27 50 19 Z"/>', '<path d="M34 60 H66 L68 67 H32 Z"/>', '<path d="M39 67 H61 Q59 74 69 80 H31 Q41 74 39 67 Z"/>', BASE],
  N: ['<path d="M25 81 C25 63 31 52 42 44 C35 45 29 48 23 54 C21 50 23 45 27 40 L37 26 C39 20 42 18 44 13 L49 19 C59 17 71 28 73 45 C75 59 69 69 73 81 Z"/>', BASE],
  Q: ['<circle cx="21" cy="27" r="5.5"/>', '<circle cx="36" cy="16" r="5.5"/>', '<circle cx="50" cy="11" r="5.5"/>', '<circle cx="64" cy="16" r="5.5"/>', '<circle cx="79" cy="27" r="5.5"/>',
    '<path d="M22 32 L33 58 L40 35 L50 58 L60 35 L67 58 L78 32 L73 68 H27 Z"/>', '<path d="M29 66 H71 L73 73 H27 Z"/>', '<path d="M33 73 H67 Q65 78 72 81 H28 Q35 78 33 73 Z"/>', BASE],
  K: ['<path d="M46 5 H54 V12 H61 V19 H54 V27 H46 V19 H39 V12 H46 Z"/>', '<path d="M31 40 C31 30 41 27 50 27 C59 27 69 30 69 40 C69 48 64 53 62 59 H38 C36 53 31 48 31 40 Z"/>', '<path d="M30 59 H70 L72 67 H28 Z"/>', '<path d="M34 67 H66 Q64 75 73 81 H27 Q36 75 34 67 Z"/>', BASE],
};
const DETAIL = {
  B: '<path d="M50 29 L57 41" fill="none" stroke-width="3"/>',
  N: '<circle cx="46" cy="29" r="2.8" fill="#10131f" stroke="none"/><path d="M50 21 C61 25 67 36 67 49" fill="none" stroke-width="2.2"/><path d="M26 54 Q31 51 36 52" fill="none" stroke-width="2"/>',
  K: '<path d="M38 52 H62" fill="none" stroke-width="2"/>',
  Q: '<path d="M36 58 H64" fill="none" stroke-width="2"/>',
  R: '<path d="M33 40 H67" fill="none" stroke-width="2"/>',
  P: '',
};
let defsCache = null;
function pieceDefs() {
  if (defsCache) return defsCache;
  let s = '';
  for (const [type, parts] of Object.entries(ART)) {
    const shapes = parts.join('');
    for (const [col, grad, stroke, detail] of [['w', 'ch-gw', '#5b4220', '#7a5d2c'], ['b', 'ch-gb', '#02030a', '#9aa3c7']]) {
      s += `<g id="ch-${col}${type}"><g fill="url(#${grad})" stroke="${stroke}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">${shapes}</g>` +
        `<g fill="url(#ch-sheen)" stroke="none">${shapes}</g>` +
        `<g stroke="${detail}" stroke-opacity="${col === 'w' ? '.75' : '.5'}" stroke-linecap="round">${DETAIL[type]}</g></g>\n`;
    }
  }
  defsCache = s;
  return s;
}

export const CHESS_GEOM = { SZ, OFF, NAMES };
