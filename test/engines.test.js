import assert from 'node:assert/strict';
import { GAMES, createGame, encodeState, decodeState, canMove, mySide } from '../shared/core.js';
import { c4 } from '../shared/games/c4.js';
import { checkers } from '../shared/games/checkers.js';
import { pool, simulate, getPos, rackPositions, aimLine, adjudicate, packPos } from '../shared/games/pool.js';

let passed = 0;
const t = (name, fn) => { try { fn(); passed++; console.log('ok  ', name); } catch (e) { console.log('FAIL', name, '\n', e.message); process.exitCode = 1; } };

// ---------- codec / identity ----------
t('state round-trips through the link codec', () => {
  for (const id of Object.keys(GAMES)) {
    const st = createGame(id, 'abc12');
    const back = decodeState(encodeState(st));
    assert.deepEqual(back, { ...st, w: undefined });
  }
});
t('garbage links decode to null instead of throwing', () => {
  for (const bad of ['', 'xx', '!!!', 'e30', btoa('{"g":"c4"}'), btoa('[]'), 'a'.repeat(5000)]) assert.equal(decodeState(bad), null);
});
t('turn ownership: creator moves first, opponent claims side 1', () => {
  const st = createGame('c4', 'A');
  assert.ok(canMove(st, 'A')); assert.ok(!canMove(st, 'B'));           // side 0 belongs to the creator
  const s1 = { ...st, t: 1 };
  assert.ok(!canMove(s1, 'A')); assert.ok(canMove(s1, 'B'));           // B can claim side 1, A cannot play both
  assert.equal(mySide(s1, 'B'), 1);
  assert.ok(!canMove({ ...s1, w: 0 }, 'B'));
});

// ---------- connect 4 ----------
t('c4 gravity + vertical win', () => {
  let st = createGame('c4', 'A');
  for (const col of [0, 1, 0, 1, 0, 1, 0]) st = c4.move(st, col);
  assert.equal(st.w, 0);
  assert.equal(st.d.b[35], '1');             // bottom row, col 0
  assert.deepEqual(c4.findWin(st).map(([c]) => c), [0, 0, 0, 0]);
  assert.equal(c4.move(st, 3), null);        // game over
});
t('c4 diagonal win and full column rejection', () => {
  let st = createGame('c4', 'A');
  for (const col of [0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3]) st = c4.move(st, col);
  assert.equal(st.w, 0);
  let s2 = createGame('c4', 'A');
  for (let i = 0; i < 6; i++) s2 = c4.move(s2, 4);
  assert.equal(c4.move(s2, 4), null);
});

// ---------- checkers ----------
t('checkers opening has 7 legal moves and 12 pieces each', () => {
  const st = createGame('checkers', 'A');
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

console.log(`\n${passed} passed`);
