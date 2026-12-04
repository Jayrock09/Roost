// Dots and Boxes (5x5 boxes): engine + shaded SVG renderer.
// Draw a line between two neighbouring dots. Close the fourth side of a box to claim it and go again.
// h: 30 chars, horizontal edges, 6 rows x 5 cols (index r*5+c). v: 30 chars, vertical edges, 5 rows x 6 cols (index r*6+c).
// Each char is '0' (undrawn) or '1'/'2' (drawn by side 0 / side 1). o: 25 chars, box owners.

const B = 5, GAP = 104, OFF = 60;
const px = (k) => OFF + k * GAP;

const boxEdges = (r, c) => ({ t: r * B + c, b: (r + 1) * B + c, l: r * (B + 1) + c, rt: r * (B + 1) + c + 1 });
const complete = (h, v, r, c) => { const e = boxEdges(r, c); return h[e.t] !== '0' && h[e.b] !== '0' && v[e.l] !== '0' && v[e.rt] !== '0'; };

export const dots = {
  id: 'dots',
  name: 'Dots & Boxes',
  tagline: 'Close boxes, chain them, outscore.',
  sides: [
    { name: 'Blue', color: '#4cc3ff' },
    { name: 'Coral', color: '#ff7a59' },
  ],
  viewBox: [640, 640],

  init: () => ({ h: '0'.repeat(30), v: '0'.repeat(30), o: '0'.repeat(25), lm: null }),
  scores(st) {
    let a = 0, b = 0;
    for (const ch of st.d.o) if (ch === '1') a++; else if (ch === '2') b++;
    return [a, b];
  },

  /** A move is { k: 'h' | 'v', i: edge index 0..29 }. */
  apply(st, mv) {
    if (st.w !== undefined || !mv || (mv.k !== 'h' && mv.k !== 'v') || !Number.isInteger(mv.i) || mv.i < 0 || mv.i > 29) return null;
    const mark = String(st.t + 1);
    const h = st.d.h.split(''), v = st.d.v.split(''), o = st.d.o.split('');
    const arr = mv.k === 'h' ? h : v;
    if (arr[mv.i] !== '0') return null;
    arr[mv.i] = mark;
    let claimed = 0;
    for (let r = 0; r < B; r++) for (let c = 0; c < B; c++) {
      if (o[r * B + c] === '0' && complete(h, v, r, c)) { o[r * B + c] = mark; claimed++; }
    }
    const os = o.join('');
    const next = { ...st, t: claimed ? st.t : 1 - st.t, n: st.n + 1, d: { h: h.join(''), v: v.join(''), o: os, lm: [mv.k, mv.i] } };
    if (!os.includes('0')) { const [a, b] = dots.scores(next); next.w = a > b ? 0 : 1; }
    return { next };
  },

  status(st) {
    const [a, b] = dots.scores(st);
    const tally = `Blue ${a} · Coral ${b}`;
    if (st.w !== undefined) return { text: `${dots.sides[st.w].name} wins!`, kind: 'win', side: st.w, sub: tally };
    return { text: `${dots.sides[st.t].name}'s turn`, kind: 'turn', side: st.t, sub: st.n === 0 ? 'Draw the first line.' : `${tally} · Closing a box gives you another turn.` };
  },

  render(st, opts = {}) {
    const { h, v, o, lm } = st.d;
    const col = ['url(#db-blue)', 'url(#db-coral)'];
    let boxes = '', lines = '', tracks = '', dotsSvg = '', hits = '';
    for (let r = 0; r < B; r++) for (let c = 0; c < B; c++) {
      const own = o[r * B + c];
      if (own !== '0') {
        const k = Number(own) - 1;
        boxes += `<g id="db-b${r * B + c}"><rect x="${px(c) + 9}" y="${px(r) + 9}" width="${GAP - 18}" height="${GAP - 18}" rx="14" fill="${col[k]}" fill-opacity=".34"/>` +
          `<rect x="${px(c) + 9}" y="${px(r) + 9}" width="${GAP - 18}" height="${GAP - 18}" rx="14" fill="none" stroke="${dots.sides[k].color}" stroke-opacity=".6" stroke-width="2"/>` +
          `<circle cx="${px(c) + GAP / 2}" cy="${px(r) + GAP / 2}" r="14" fill="${dots.sides[k].color}" fill-opacity=".9"/><circle cx="${px(c) + GAP / 2 - 4}" cy="${px(r) + GAP / 2 - 5}" r="5" fill="#fff" fill-opacity=".6"/></g>`;
      }
    }
    const edge = (k, i, x1, y1, x2, y2) => {
      const arr = k === 'h' ? h : v, val = arr[i];
      const last = lm && lm[0] === k && lm[1] === i;
      if (val === '0') {
        tracks += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#ffffff" stroke-opacity=".08" stroke-width="12" stroke-linecap="round"/>`;
        if (opts.interactive) {
          const hot = opts.ghost && opts.ghost.k === k && opts.ghost.i === i;
          if (hot) lines += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${dots.sides[st.t].color}" stroke-opacity=".6" stroke-width="12" stroke-linecap="round" stroke-dasharray="2 14"/>`;
          hits += `<line class="hit" data-k="${k}" data-i="${i}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#fff" stroke-opacity="0" stroke-width="${GAP * 0.62}" stroke-linecap="butt" style="cursor:pointer"/>`;
        }
      } else {
        const s = Number(val) - 1;
        lines += `<line x1="${x1}" y1="${y1 + 3}" x2="${x2}" y2="${y2 + 3}" stroke="#000" stroke-opacity=".35" stroke-width="14" stroke-linecap="round" filter="url(#db-soft)"/>` +
          `<line id="db-${k}${i}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${dots.sides[s].color}" stroke-width="12" stroke-linecap="round"/>` +
          `<line x1="${x1}" y1="${y1 - 2.5}" x2="${x2}" y2="${y2 - 2.5}" stroke="#fff" stroke-opacity=".38" stroke-width="3" stroke-linecap="round" transform="translate(${k === 'h' ? 0 : -2.5} 0)"/>` +
          (last ? `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-opacity=".9" stroke-dasharray="1 9"/>` : '');
      }
    };
    for (let r = 0; r <= B; r++) for (let c = 0; c < B; c++) edge('h', r * B + c, px(c), px(r), px(c + 1), px(r));
    for (let r = 0; r < B; r++) for (let c = 0; c <= B; c++) edge('v', r * (B + 1) + c, px(c), px(r), px(c), px(r + 1));
    for (let r = 0; r <= B; r++) for (let c = 0; c <= B; c++) {
      dotsSvg += `<circle cx="${px(c)}" cy="${px(r) + 2.5}" r="11" fill="#000" fill-opacity=".4"/><circle cx="${px(c)}" cy="${px(r)}" r="11" fill="url(#db-dot)"/><circle cx="${px(c) - 3}" cy="${px(r) - 3.5}" r="3.6" fill="#fff" fill-opacity=".75"/>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" class="board dots">
<defs>
  <linearGradient id="db-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#232b5e"/><stop offset="1" stop-color="#141a3d"/></linearGradient>
  <linearGradient id="db-blue" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7fd8ff"/><stop offset="1" stop-color="#2a8fd6"/></linearGradient>
  <linearGradient id="db-coral" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffa58e"/><stop offset="1" stop-color="#e5502f"/></linearGradient>
  <radialGradient id="db-dot" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#cfd6f7"/><stop offset="1" stop-color="#8c97d6"/></radialGradient>
  <filter id="db-soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.4"/></filter>
</defs>
<rect x="8" y="12" width="624" height="624" rx="30" fill="#000" fill-opacity=".35" filter="url(#db-soft)"/>
<rect x="4" y="4" width="632" height="632" rx="28" fill="url(#db-bg)"/>
<rect x="5.5" y="5.5" width="629" height="629" rx="27" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="1.5"/>
${boxes}
${tracks}
${lines}
${dotsSvg}
${hits}
</svg>`;
  },
};

export const DB_GEOM = { B, GAP, OFF, px };
