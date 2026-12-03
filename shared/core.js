// Core helpers shared by the server (preview images, meta tags) and the browser client.
// Game state lives entirely inside the link: base64url(JSON). No database needed.

import { c4 } from './games/c4.js';
import { checkers } from './games/checkers.js';
import { pool } from './games/pool.js';

export const GAMES = { c4, checkers, pool };
export const GAME_LIST = [c4, checkers, pool];

// ---------- codec ----------
const toB64Url = (s) =>
  btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64Url = (s) => {
  const p = s.replace(/-/g, '+').replace(/_/g, '/');
  return atob(p + '==='.slice((p.length + 3) % 4));
};

export function encodeState(st) {
  const o = { g: st.g, i: st.i, t: st.t, n: st.n, d: st.d };
  if (st.w !== undefined) o.w = st.w;
  return toB64Url(JSON.stringify(o));
}

/** Returns a validated state or null. Never throws. */
export function decodeState(code) {
  try {
    if (typeof code !== 'string' || code.length > 4000) return null;
    const o = JSON.parse(fromB64Url(code));
    const game = GAMES[o.g];
    if (!game) return null;
    if (!Array.isArray(o.i) || o.i.length !== 2) return null;
    const ids = o.i.map((v) => (v == null ? null : String(v).slice(0, 16)));
    if (o.t !== 0 && o.t !== 1) return null;
    if (!Number.isInteger(o.n) || o.n < 0 || o.n > 100000) return null;
    if (o.w !== undefined && ![0, 1, 2].includes(o.w)) return null;
    if (!o.d || typeof o.d !== 'object' || !game.valid(o.d)) return null;
    return { g: o.g, i: ids, t: o.t, n: o.n, w: o.w, d: o.d };
  } catch {
    return null;
  }
}

// ---------- players / turns ----------
export function newId() {
  const a = new Uint8Array(5);
  (globalThis.crypto || {}).getRandomValues?.(a);
  let s = '';
  for (const b of a) s += (b % 36).toString(36);
  return s || Math.random().toString(36).slice(2, 7);
}

export function createGame(gameId, creatorId) {
  const g = GAMES[gameId];
  return { g: gameId, i: [creatorId, null], t: 0, n: 0, w: undefined, d: g.init() };
}

/** A viewer may move if it's their side's turn, or the side is unclaimed and they aren't the other player. */
export function canMove(st, me) {
  if (st.w !== undefined) return false;
  const mine = st.i[st.t];
  if (mine != null) return mine === me;
  return st.i[1 - st.t] !== me;
}

/** Which side this viewer plays (0/1). Spectators see side 0's view. */
export function mySide(st, me) {
  if (st.i[0] === me) return 0;
  if (st.i[1] === me) return 1;
  return canMove(st, me) ? st.t : 0;
}

/** Stamp the mover's identity onto the side that just played. */
export function claim(st, side, me) {
  const i = st.i.slice();
  if (i[side] == null) i[side] = me;
  return { ...st, i };
}

export function status(st) {
  return GAMES[st.g].status(st);
}

export { esc, shade } from './core-util.js';
