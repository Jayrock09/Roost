// Core helpers shared by the Worker (rooms) and the browser client.
//
// Every game exposes the same small interface:
//   id, name, tagline, sides[{name,color}], viewBox
//   init()                      -> fresh game data `d`
//   apply(st, mv, seat)         -> { next, ... } | null      (pure; the room server runs this, so cheating is impossible)
//   status(st)                  -> { text, sub, side, kind }
//   render(st, opts)            -> SVG string
//   canAct?(st, seat)           -> default: it's `seat`'s turn and the game isn't over
//   view?(st, seat)             -> what a given seat is allowed to see (hidden-information games)
//
// A game state is { g, i:[idSide0, idSide1], t: side to move, n: moves played, w: undefined|0|1|2 (2 = draw), d: game data }.

import { c4 } from './games/c4.js';
import { checkers } from './games/checkers.js';
import { pool } from './games/pool.js';
import { reversi } from './games/reversi.js';
import { gomoku } from './games/gomoku.js';
import { chess } from './games/chess.js';
import { dots } from './games/dots.js';

export const GAME_LIST = [c4, chess, checkers, reversi, pool, gomoku, dots];
export const GAMES = Object.fromEntries(GAME_LIST.map((g) => [g.id, g]));

export function newId() {
  const a = new Uint8Array(6);
  (globalThis.crypto || {}).getRandomValues?.(a);
  let s = '';
  for (const b of a) s += (b % 36).toString(36);
  return s.length === 6 ? s : Math.random().toString(36).slice(2, 8);
}

export function createGame(gameId, ids = [null, null]) {
  return { g: gameId, i: ids, t: 0, n: 0, w: undefined, d: GAMES[gameId].init() };
}

export function canAct(st, seat) {
  if (seat !== 0 && seat !== 1) return false;
  const game = GAMES[st.g];
  if (game.canAct) return game.canAct(st, seat);
  return st.w === undefined && st.t === seat;
}

export function view(st, seat) {
  const game = GAMES[st.g];
  return game.view ? game.view(st, seat) : st;
}

export function status(st) {
  const s = GAMES[st.g].status(st);
  if (st.r === 'resign' && st.w !== undefined && st.w !== 2) return { ...s, sub: 'The other player resigned.' };
  return s;
}

export { esc, shade } from './core-util.js';
