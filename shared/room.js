// Pure room logic (no Cloudflare APIs), so it can be unit-tested in Node and reused by the Durable Object.
//
// A room is one permanent link (/r/<code>) shared by two players (and any number of spectators):
//   { code, game, v, created, players:[{id,name,score}], st, last }
// Seat = index in `players` = the side the player controls in `st`.

import { GAMES, createGame, canAct, view } from './core.js';

export const IDLE_MS = 14 * 24 * 3600 * 1000;           // rooms are deleted after two weeks without a move
const NAME_MAX = 20;

export const cleanId = (s) => (typeof s === 'string' && /^[a-z0-9]{3,16}$/i.test(s) ? s : null);
export const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f<>&"]/g, '').trim().slice(0, NAME_MAX) || 'Player';

export function newRoom(code, gameId, now = Date.now()) {
  if (!GAMES[gameId]) return null;
  return { code, game: gameId, v: 0, created: now, players: [], st: createGame(gameId, [null, null]), last: null };
}

export const seatOf = (room, id) => {
  const i = room.players.findIndex((p) => p.id === id);
  return i < 0 ? null : i;
};

const syncIds = (room) => { room.st = { ...room.st, i: [room.players[0]?.id ?? null, room.players[1]?.id ?? null] }; };

/** Seat a newcomer (first two people become players, everyone else watches) or refresh a known player's name. */
export function join(room, id, name) {
  id = cleanId(id);
  if (!id) return { err: 'Bad player id' };
  let seat = seatOf(room, id);
  if (seat == null && room.players.length < 2) {
    room.players.push({ id, name: cleanName(name), score: 0 });
    seat = room.players.length - 1;
    syncIds(room);
    room.v++;
  } else if (seat != null && name != null) {
    const nm = cleanName(name);
    if (room.players[seat].name !== nm) { room.players[seat].name = nm; room.v++; }
  }
  return { seat, id };
}

export function move(room, id, mv, n) {
  const seat = seatOf(room, id);
  if (seat == null) return { err: 'You are watching this game.' };
  const st = room.st, game = GAMES[room.game];
  if (st.w !== undefined) return { err: 'This game is over.' };
  if (n !== undefined && n !== st.n) return { err: 'That move was based on an old position.' };
  if (!canAct(st, seat)) return { err: "It isn't your turn." };
  let res = null;
  try { res = game.apply(st, mv, seat); } catch { res = null; }
  if (!res || !res.next) return { err: 'That move is not allowed.' };
  room.st = { ...res.next, i: st.i };
  room.last = game.secretMove?.(st, mv) ? null : { mv, seat, n: st.n };
  if (room.st.w === 0 || room.st.w === 1) room.players[room.st.w].score++;
  room.v++;
  return { ok: true };
}

/** Start a fresh game in the same room. The two players swap who goes first. */
export function rematch(room, id) {
  const seat = seatOf(room, id);
  if (seat == null) return { err: 'Only players can start a rematch.' };
  if (room.st.w === undefined) return { err: 'The game is still going.' };
  if (room.players.length === 2) room.players.reverse();
  room.st = createGame(room.game, [null, null]);
  syncIds(room);
  room.last = null;
  room.v++;
  return { ok: true };
}

export function resign(room, id) {
  const seat = seatOf(room, id);
  if (seat == null || room.players.length < 2) return { err: "You can't resign right now." };
  if (room.st.w !== undefined) return { err: 'This game is over.' };
  room.st = { ...room.st, w: 1 - seat, r: 'resign' };
  room.players[1 - seat].score++;
  room.last = null;
  room.v++;
  return { ok: true };
}

/** What one connection is allowed to see. `online` is [bool, bool] for the two seats. */
export function viewFor(room, id, online = [false, false]) {
  const seat = id ? seatOf(room, id) : null;
  return {
    v: room.v, code: room.code, game: room.game, you: seat,
    players: room.players.map((p, i) => ({ name: p.name, score: p.score, online: !!online[i] })),
    st: view(room.st, seat),
    last: room.last,
  };
}

/** Small public summary used for link-preview text (never includes hidden game data). */
export function summary(room) {
  const game = GAMES[room.game];
  const [a, b] = room.players;
  const over = room.st.w !== undefined;
  const winner = over && room.st.w !== 2 ? room.players[room.st.w]?.name : null;
  return {
    game: room.game, name: game.name, a: a?.name || null, b: b?.name || null,
    n: room.st.n, over, winner, draw: room.st.w === 2,
  };
}
