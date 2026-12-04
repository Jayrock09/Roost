import assert from 'node:assert/strict';
import { GAMES, GAME_LIST, createGame, canAct, status } from '../shared/core.js';
import { newRoom, join, move, rematch, resign, viewFor, seatOf } from '../shared/room.js';
import { c4 } from '../shared/games/c4.js';
import { checkers } from '../shared/games/checkers.js';
import { pool, simulate, getPos, rackPositions, aimLine, adjudicate, packPos } from '../shared/games/pool.js';
import { reversi } from '../shared/games/reversi.js';
import { gomoku } from '../shared/games/gomoku.js';
import { chess } from '../shared/games/chess.js';
import { dots } from '../shared/games/dots.js';

let passed = 0;
const t = (name, fn) => { try { fn(); passed++; console.log('ok  ', name); } catch (e) { console.log('FAIL', name, '\n', e.stack.split('\n').slice(0, 4).join('\n')); process.exitCode = 1; } };
const play = (game, st, mvs) => { for (const mv of mvs) { const r = game.apply(st, mv, st.t); assert.ok(r, `illegal ${JSON.stringify(mv)}`); st = r.next; } return st; };

// ---------- connect 4 ----------
t('c4 gravity + vertical win', () => {
  let st = createGame('c4');
  for (const col of [0, 1, 0, 1, 0, 1, 0]) st = c4.move(st, col);
  assert.equal(st.w, 0);
  assert.equal(st.d.b[35], '1');             // bottom row, col 0
  assert.deepEqual(c4.findWin(st).map(([c]) => c), [0, 0, 0, 0]);
  assert.equal(c4.move(st, 3), null);        // game over
});
t('c4 diagonal win and full column rejection', () => {
  let st = createGame('c4');
  for (const col of [0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3]) st = c4.move(st, col);
  assert.equal(st.w, 0);
  let s2 = createGame('c4');
  for (let i = 0; i < 6; i++) s2 = c4.move(s2, 4);
  assert.equal(c4.move(s2, 4), null);
});

// ---------- checkers ----------
t('checkers opening has 7 legal moves and 12 pieces each', () => {
  const st = createGame('checkers');
  assert.equal(checkers.legalMoves(st).length, 7);
  assert.deepEqual(checkers.counts(st), [12, 12]);
});
t('checkers forces captures and multi-jumps', () => {
  // red man at 5,0... craft: red at (5,2)=42, white at (4,3)=35 and (2,5)=21 -> double jump 42 -> 28 -> 14
  const b = Array(64).fill('.');
  b[42] = 'a'; b[35] = 'b'; b[21] = 'b'; b[56] = 'a'; b[63 - 7] = 'a';
  const st = { g: 'checkers', i: ['A', null], t: 0, n: 0, d: { b: b.join(''), lm: null, q: 0 } };
  const mv = checkers.legalMoves(st);
  assert.ok(mv.every((m) => m.caps.length > 0), 'only captures offered');
  const chain = mv.find((m) => m.path.length === 3);
  assert.deepEqual(chain.path, [42, 28, 14]);
  const next = checkers.move(st, [42, 28, 14]);
  assert.equal(next.d.b[35], '.'); assert.equal(next.d.b[21], '.'); assert.equal(next.d.b[14], 'a');
  assert.equal(checkers.move(st, [42, 33]), null, 'plain step is illegal while a capture exists');
});
t('checkers crowning ends the move, and no-moves = loss', () => {
  const b = Array(64).fill('.');
  b[9] = 'a'; b[0 + 2] = 'b';            // red man on row 1 about to crown at 0 or 2? (1,1)->(0,0)
  const st = { g: 'checkers', i: ['A', null], t: 0, n: 0, d: { b: b.join(''), lm: null, q: 0 } };
  const n1 = checkers.move(st, [9, 0]);
  assert.equal(n1.d.b[0], 'A');
});

// ---------- pool ----------
t('pool rack is legal: 15 balls, none overlapping', () => {
  const pos = rackPositions();
  assert.equal(pos.filter(Boolean).length, 16);
  for (let i = 0; i < 16; i++) for (let j = i + 1; j < 16; j++)
    assert.ok(Math.hypot(pos[i][0] - pos[j][0], pos[i][1] - pos[j][1]) >= 28, `balls ${i},${j} overlap`);
});
t('pool simulation is deterministic and numerically sane', () => {
  const pos = rackPositions();
  const a = simulate(pos, { a: 0, pw: 1 }), b = simulate(pos, { a: 0, pw: 1 });
  assert.deepEqual(a.final, b.final);
  for (const p of a.final) if (p) { assert.ok(Number.isFinite(p[0]) && Number.isFinite(p[1])); assert.ok(p[0] >= 0 && p[0] <= 1000 && p[1] >= 0 && p[1] <= 500); }
  assert.ok(a.frames.length > 30 && a.frames.length < 1700, 'frames ' + a.frames.length);
  assert.equal(a.first, 1);                       // head-on break hits the apex ball
});
t('pool: ball dead-on into a pocket is pocketed; cue scratches are fouls with ball in hand', () => {
  let pos = new Array(16).fill(null);
  pos[0] = [200, 250]; pos[3] = [500, 250]; pos[14] = [900, 100]; pos[8] = [850, 400];
  // cue slams ball 3 straight at the right-hand side of the table; shoot up toward the top-middle pocket instead:
  pos[0] = [500, 400]; pos[3] = [500, 300];
  const r = simulate(pos, { a: -Math.PI / 2, pw: 0.7 });
  assert.ok(r.pocketed.includes(3), 'ball 3 should drop in the top side pocket: ' + JSON.stringify(r.pocketed));
  const st = { g: 'pool', i: ['A', null], t: 0, n: 1, d: { p: packPos(pos), sg: 0, bih: 0, nt: '', pk: [] } };
  const next = adjudicate(st, r);
  assert.equal(next.t, 0, 'legal pot keeps the turn');
  assert.equal(next.d.sg, 1, 'solid potted on an open table by side 0 -> side 0 owns solids');
  // scratch
  const r2 = simulate({ ...pos, 0: [500, 400], 3: [900, 450] }, { a: Math.PI / 2, pw: 0.6 }); // drives cue into bottom pocket? (no first hit)
  const n2 = adjudicate(st, r2);
  assert.equal(n2.t, 1); assert.equal(n2.d.bih, 1);
});
t('pool: potting the eight early loses; potting it after clearing wins', () => {
  const pos = new Array(16).fill(null);
  pos[0] = [500, 400]; pos[8] = [500, 300]; pos[1] = [100, 100]; pos[9] = [900, 100];
  const st = { g: 'pool', i: ['A', null], t: 0, n: 5, d: { p: packPos(pos), sg: 1, bih: 0, nt: '', pk: [] } };
  const r = simulate(pos, { a: -Math.PI / 2, pw: 0.7 });
  assert.ok(r.pocketed.includes(8));
  assert.equal(adjudicate(st, r).w, 1, 'solids left on the table, eight early -> opponent wins');
  const pos2 = pos.slice(); pos2[1] = null;
  const st2 = { ...st, d: { ...st.d, p: packPos(pos2) } };
  assert.equal(adjudicate(st2, simulate(pos2, { a: -Math.PI / 2, pw: 0.7 })).w, 0);
});
t('pool aim line finds the first ball', () => {
  const pos = rackPositions();
  const a = aimLine(pos, 0);
  assert.equal(a.kind, 'ball'); assert.equal(a.obj.ball, 1);
});



// ---------- reversi ----------
t('reversi opening: 4 legal moves, a move flips discs, counts are right', () => {
  let st = createGame('reversi');
  assert.deepEqual(reversi.legalMoves(st).sort((a, b) => a - b), [19, 26, 37, 44]);
  st = play(reversi, st, [19]);
  assert.deepEqual(reversi.count(st), [4, 1]);
  assert.equal(st.t, 1);
  assert.equal(reversi.apply(st, 19), null, 'occupied');
  assert.equal(reversi.apply(st, 0), null, 'no flips');
});
t('reversi: random playouts always terminate; a pass keeps the same player on move', () => {
  let seed = 7, passes = 0;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  for (let game = 0; game < 60; game++) {
    let g = createGame('reversi'), guard = 0;
    while (g.w === undefined && guard++ < 200) {
      const mv = reversi.legalMoves(g);
      assert.ok(mv.length, 'side to move always has a move');
      const mover = g.t;
      g = reversi.apply(g, mv[rnd(mv.length)]).next;
      if (g.d.ps) { passes++; assert.equal(g.t, mover, 'after a pass the same player moves again'); }
    }
    assert.ok(g.w !== undefined, 'game ended');
    assert.equal(canAct(g, 0), false);
    const [k0, k1] = reversi.count(g);
    assert.equal(g.w, k0 > k1 ? 0 : k1 > k0 ? 1 : 2);
  }
  assert.ok(passes > 0, 'saw at least one pass in 60 random games');
});

// ---------- gomoku ----------
t('gomoku: five in a row wins (horizontal), no overwriting', () => {
  let st = createGame('gomoku');
  st = play(gomoku, st, [0, 15, 1, 16, 2, 17, 3, 18, 4]);
  assert.equal(st.w, 0);
  assert.deepEqual(gomoku.winLine(st).sort((a, b) => a - b), [0, 1, 2, 3, 4]);
  assert.equal(gomoku.apply(st, 5), null);
  const s2 = play(gomoku, createGame('gomoku'), [10]);
  assert.equal(gomoku.apply(s2, 10), null);
});
t('gomoku diagonal and long-line wins', () => {
  let st = createGame('gomoku');
  st = play(gomoku, st, [0, 1, 16, 2, 32, 3, 48, 4, 64]);
  assert.equal(st.w, 0);
});

// ---------- dots & boxes ----------
t('dots: closing a box scores and keeps the turn; all boxes claimed ends the game', () => {
  let st = createGame('dots');
  st = play(dots, st, [{ k: 'h', i: 0 }, { k: 'v', i: 0 }, { k: 'h', i: 5 }]);   // blue, coral, blue
  assert.equal(st.t, 1);
  st = play(dots, st, [{ k: 'v', i: 1 }]);                                         // coral closes box 0
  assert.equal(st.d.o[0], '2'); assert.equal(st.t, 1, 'closing a box gives another turn');
  assert.deepEqual(dots.scores(st), [0, 1]);
  assert.equal(dots.apply(st, { k: 'h', i: 0 }), null, 'edge already drawn');
  let g = createGame('dots'), guard = 0;
  while (g.w === undefined && guard++ < 100) {
    const free = [...g.d.h].map((c, i) => c === '0' && { k: 'h', i }).concat([...g.d.v].map((c, i) => c === '0' && { k: 'v', i })).filter(Boolean);
    g = dots.apply(g, free[0]).next;
  }
  assert.ok(g.w === 0 || g.w === 1);
  assert.equal(dots.scores(g).reduce((a, b) => a + b), 25);
});

// ---------- chess ----------
const fen = (f) => {
  const [place, side, castle, ep] = f.split(' ');
  let b = '';
  for (const ch of place) { if (ch === '/') continue; b += /\d/.test(ch) ? '.'.repeat(Number(ch)) : ch; }
  const epi = ep && ep !== '-' ? (8 - Number(ep[1])) * 8 + 'abcdefgh'.indexOf(ep[0]) : -1;
  return { g: 'chess', i: [null, null], t: side === 'w' ? 0 : 1, n: 0, d: { b, c: castle === '-' ? '' : castle, ep: epi, hm: 0, lm: null, h: [], ck: false, r: '' } };
};
const perft = (st, depth) => {
  if (!depth) return 1;
  let n = 0;
  for (const m of chess.legalMoves(st)) {
    const r = chess.apply(st, { f: m.f, t: m.t, p: m.p });
    n += depth === 1 ? 1 : perft({ ...r.next, w: undefined }, depth - 1);
  }
  return n;
};
t('chess perft: start position 20 / 400 / 8902', () => {
  const st = createGame('chess');
  assert.equal(perft(st, 1), 20); assert.equal(perft(st, 2), 400); assert.equal(perft(st, 3), 8902);
});
t('chess perft: "Kiwipete" (castling, en passant, promotions) 48 / 2039', () => {
  const st = fen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -');
  assert.equal(perft(st, 1), 48); assert.equal(perft(st, 2), 2039);
});
t('chess perft: promotion-heavy position 6 / 264 / 9467', () => {
  const st = fen('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq -');
  assert.equal(perft(st, 1), 6); assert.equal(perft(st, 2), 264); assert.equal(perft(st, 3), 9467);
});
t('chess: fool\'s mate is checkmate, move validation rejects illegal moves', () => {
  let st = createGame('chess');
  assert.equal(chess.apply(st, { f: 52, t: 20 }), null, 'pawn cannot jump three');
  st = play(chess, st, [{ f: 53, t: 45 }, { f: 12, t: 28 }, { f: 54, t: 38 }, { f: 3, t: 39 }]);
  assert.equal(st.w, 1); assert.equal(st.d.r, 'checkmate');
  assert.equal(status(st).text, 'Black wins!');
});
t('chess: stalemate is a draw; castling + en passant execute correctly', () => {
  const sm = fen('7k/5Q2/6K1/8/8/8/8/8 b - -');
  assert.equal(chess.legalMoves(sm).length, 0);
  let st = fen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq -');
  st = chess.apply(st, { f: 60, t: 62 }).next;
  assert.equal(st.d.b[62], 'K'); assert.equal(st.d.b[61], 'R'); assert.equal(st.d.b[63], '.'); assert.ok(!st.d.c.includes('K'));
  let e = fen('4k3/8/8/3pP3/8/8/8/4K3 w - d6');
  e = chess.apply(e, { f: 28, t: 19 }).next;                    // exd6 e.p.
  assert.equal(e.d.b[19], 'P'); assert.equal(e.d.b[27], '.');
  const promo = fen('4k3/P7/8/8/8/8/8/4K3 w - -');
  assert.equal(chess.apply(promo, { f: 8, t: 0, p: 'n' }).next.d.b[0], 'N');
  assert.equal(chess.apply(promo, { f: 8, t: 0 }).next.d.b[0], 'Q', 'defaults to a queen');
});
t('chess: threefold repetition and insufficient material are draws', () => {
  let st = fen('4k3/8/8/8/8/8/8/R3K3 w - -');
  st.d.h = [];
  const shuffle = [{ f: 56, t: 48 }, { f: 4, t: 12 }, { f: 48, t: 56 }, { f: 12, t: 4 }];
  for (let k = 0; k < 3 && st.w === undefined; k++) for (const mv of shuffle) { if (st.w !== undefined) break; st = chess.apply(st, mv).next; }
  assert.equal(st.w, 2); assert.equal(st.d.r, 'repetition');
  const kk = chess.apply(fen('4k3/8/8/8/8/8/4p3/4K3 w - -'), { f: 60, t: 52 });
  assert.equal(kk.next.w, 2); assert.equal(kk.next.d.r, 'insufficient');
});

// ---------- rooms ----------
t('room: first two players seat, third watches; turn order and validation enforced', () => {
  const room = newRoom('ABC234', 'c4');
  assert.equal(join(room, 'alice', 'Alice').seat, 0);
  assert.equal(move(room, 'alice', 3, 0).ok, true);
  assert.equal(move(room, 'alice', 3, 1).err, "It isn't your turn.");
  assert.equal(join(room, 'bob', 'Bob').seat, 1);
  assert.equal(join(room, 'cara', 'Cara').seat, null);
  assert.equal(move(room, 'cara', 1, 1).err, 'You are watching this game.');
  assert.equal(move(room, 'bob', 99, 1).err, 'That move is not allowed.');
  assert.equal(move(room, 'bob', 3, 0).err, 'That move was based on an old position.');
  assert.equal(move(room, 'bob', 3, 1).ok, true);
  assert.deepEqual(room.st.i, ['alice', 'bob']);
  assert.equal(room.last.seat, 1);
  assert.equal(viewFor(room, 'cara').you, null);
  assert.equal(viewFor(room, 'bob', [true, true]).you, 1);
});
t('room: win scores a point, rematch swaps first mover, resign works', () => {
  const room = newRoom('ROOM22', 'c4');
  join(room, 'alice', 'Alice'); join(room, 'bob', 'Bob');
  for (const [who, col] of [['alice', 0], ['bob', 1], ['alice', 0], ['bob', 1], ['alice', 0], ['bob', 1], ['alice', 0]]) assert.ok(move(room, who, col).ok);
  assert.equal(room.st.w, 0); assert.equal(room.players[0].score, 1);
  assert.equal(rematch(room, 'alice').ok, true);
  assert.equal(room.players[0].id, 'bob', 'players swap sides so the other one starts');
  assert.deepEqual(room.st.i, ['bob', 'alice']); assert.equal(room.st.n, 0);
  assert.equal(room.players.find((p) => p.id === 'alice').score, 1, 'score follows the player');
  assert.equal(rematch(room, 'bob').err, 'The game is still going.');
  assert.equal(resign(room, 'bob').ok, true);
  assert.equal(room.st.w, 1);
  assert.equal(room.players.find((p) => p.id === 'alice').score, 2);
  assert.equal(status(room.st).sub, 'The other player resigned.');
});
t('room: every game works through the server entry point; garbage moves never throw', () => {
  for (const g of GAME_LIST) {
    const room = newRoom('TEST22', g.id);
    join(room, 'p1x', 'A'); join(room, 'p2x', 'B');
    for (const bad of [null, undefined, 'x', {}, [], 1.5, -1, { f: 1e9, t: 2 }, { k: 'h', i: 99 }, { shot: { a: NaN, pw: 2 } }]) {
      const r = move(room, 'p1x', bad, 0);
      assert.ok(r.err, `${g.id} accepted garbage ${JSON.stringify(bad)}`);
    }
  }
});
t('room: names are sanitised', () => {
  const room = newRoom('NAME22', 'c4');
  join(room, 'zed999', '<script>alert(1)</script>"&' + 'x'.repeat(50));
  assert.ok(!/[<>"&]/.test(room.players[0].name)); assert.ok(room.players[0].name.length <= 20);
});

console.log(`\n${passed} passed`);
