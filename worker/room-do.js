// One Durable Object per room (free-plan friendly: SQLite-backed, WebSocket Hibernation).
// It holds the authoritative game, validates every move with the same engine the browser uses,
// and pushes the new position to everyone in the room instantly.
import { DurableObject } from 'cloudflare:workers';
import { newRoom, join, move, rematch, resign, viewFor, summary, cleanId, cleanName, IDLE_MS } from '../shared/room.js';

const send = (ws, obj) => { try { ws.send(JSON.stringify(obj)); } catch { /* socket already closing */ } };

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.room = null;
    ctx.blockConcurrencyWhile(async () => { this.room = (await ctx.storage.get('room')) ?? null; });
    // Keep-alive pings are answered by the runtime without waking (or billing) this object.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/init' && request.method === 'POST') {
      if (this.room) return new Response('exists', { status: 409 });
      const { code, game } = await request.json();
      const room = newRoom(code, game);
      if (!room) return new Response('bad game', { status: 400 });
      this.room = room;
      await this.save();
      return new Response('created', { status: 201 });
    }
    if (url.pathname === '/status') {
      if (!this.room) return new Response('none', { status: 404 });
      return Response.json(summary(this.room));
    }
    if (request.headers.get('Upgrade') === 'websocket') {
      if (!this.room) return new Response('No such game', { status: 404 });
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1]);
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    return new Response('Not found', { status: 404 });
  }

  async save() {
    await this.ctx.storage.put('room', this.room);
    await this.ctx.storage.setAlarm(Date.now() + IDLE_MS);
  }

  online() {
    const ids = new Set();
    for (const ws of this.ctx.getWebSockets()) { const a = ws.deserializeAttachment(); if (a?.id) ids.add(a.id); }
    return this.room.players.map((p) => ids.has(p.id));
  }

  broadcast(except = null) {
    if (!this.room) return;
    const online = this.online();
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === except) continue;
      send(ws, { t: 'room', room: viewFor(this.room, ws.deserializeAttachment()?.id, online) });
    }
  }

  async webSocketMessage(ws, raw) {
    if (!this.room || typeof raw !== 'string' || raw.length > 4000) return;
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const att = ws.deserializeAttachment() || {};

    if (m.t === 'join') {
      const r = join(this.room, m.id, m.name);
      if (r.err) return send(ws, { t: 'err', msg: r.err });
      ws.serializeAttachment({ id: r.id });
      await this.save();
      return this.broadcast();
    }
    if (!att.id) return;

    let r;
    if (m.t === 'move') r = move(this.room, att.id, m.mv, m.n);
    else if (m.t === 'rematch') r = rematch(this.room, att.id);
    else if (m.t === 'resign') r = resign(this.room, att.id);
    else if (m.t === 'rename') {
      const seat = this.room.players.findIndex((p) => p.id === att.id);
      if (seat >= 0) { this.room.players[seat].name = cleanName(m.name); this.room.v++; r = { ok: true }; }
    }
    if (!r) return;
    if (r.err) {
      send(ws, { t: 'err', msg: r.err });
      return send(ws, { t: 'room', room: viewFor(this.room, att.id, this.online()) });   // resync the sender
    }
    await this.save();
    this.broadcast();
  }

  async webSocketClose(ws, code, reason) {
    try { ws.close(code, reason); } catch { /* already closed */ }
    this.broadcast(ws);
  }
  async webSocketError(ws) { this.broadcast(ws); }

  // Idle rooms clean themselves up (keeps free storage tiny).
  async alarm() {
    if (this.ctx.getWebSockets().length) return this.ctx.storage.setAlarm(Date.now() + IDLE_MS);
    await this.ctx.storage.deleteAll();
    this.room = null;
  }
}
