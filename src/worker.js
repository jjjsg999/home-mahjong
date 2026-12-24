// The Cloudflare wrapper: one Durable Object for each table code. It keeps the connections, saves the room after every change and sleeps
// between messages. Everything about the game itself is in room.js and table.js.
import { DurableObject } from 'cloudflare:workers';
import { Room } from './room.js';

const CODE = /^\/ws\/([A-Z]{4})$/;
const CHECK = 10_000, SILENT = 22_000;                             // look for phones that vanished without saying so
const KEEP_LOBBY = 60 * 60_000, KEEP_GAME = 24 * 60 * 60_000;      // how long an empty table is kept

const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

export class TableRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.pace = env.TEST_PACE ? +env.TEST_PACE : 1; this.out = []; // TEST_PACE is set only by the tests
    this.lines = new Map(); this.timer = null;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); // answered without waking the room
    ctx.blockConcurrencyWhile(async () => {
      const now = Date.now(); this.room = new Room({ send: (cid, m) => this.out.push([cid, JSON.stringify(m)]), data: (await ctx.storage.get('room')) || null, now, pace: this.pace, random });
      for (const ws of ctx.getWebSockets()) { const a = ws.deserializeAttachment(); if (!a) continue; this.lines.set(a.cid, ws); if (a.seat !== null && this.room.d.seats[a.seat]?.id === a.id) { this.room.conns.set(a.cid, { seat: a.seat, tokens: 10, at: now }); if (!a.away) this.room.back(a.seat, now); } }
      this.room.plan(now);
    });
  }
  async fetch(req) {
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    this.room.d.code ||= new URL(req.url).pathname.slice(-4);
    const { 0: client, 1: server } = new WebSocketPair(), cid = crypto.randomUUID();
    this.ctx.acceptWebSocket(server); server.serializeAttachment({ cid, seat: null, id: null, at: Date.now() }); this.lines.set(cid, server);
    return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(ws, raw) { const a = ws.deserializeAttachment(); if (!a) return; this.room.message(a.cid, raw, Date.now()); await this.settle(); }
  async webSocketClose(ws) { await this.lost(ws); }
  async webSocketError(ws) { await this.lost(ws); }
  async lost(ws) { const a = ws.deserializeAttachment(); if (!a || !this.lines.delete(a.cid)) return; this.room.close(a.cid, Date.now()); try { ws.close(1000); } catch {} await this.settle(); }
  // Save first, then send, so no phone ever sees a move that could be forgotten.
  async settle() {
    const r = this.room, out = this.out; this.out = [];
    if (r.dirty) { r.dirty = false; if (r.empty) await this.ctx.storage.delete('room'); else await this.ctx.storage.put('room', r.data()); }
    for (const [cid, ws] of this.lines) { const c = r.conns.get(cid), a = ws.deserializeAttachment(), seat = c?.seat ?? null, id = seat === null ? null : r.d.seats[seat]?.id ?? null, away = seat !== null && !r.d.seats[seat]?.here; if (a && (a.seat !== seat || a.id !== id || !!a.away !== away)) ws.serializeAttachment({ ...a, seat, id, away }); }
    for (const [cid, text] of out) { try { this.lines.get(cid)?.send(text); } catch {} }
    this.wake(); if (await this.ctx.storage.getAlarm() === null && !r.empty) await this.ctx.storage.setAlarm(Date.now() + CHECK);
  }
  wake() {
    clearTimeout(this.timer); this.timer = null; const at = this.room.wakeAt; if (at === null) return;
    this.timer = setTimeout(async () => { this.timer = null; this.room.tick(Math.max(at, Date.now())); await this.settle(); }, Math.max(0, at - Date.now()) + 2);
  }
  async alarm() {
    const now = Date.now(), r = this.room;
    for (const [cid, ws] of [...this.lines]) { const a = ws.deserializeAttachment(), heard = Math.max(a?.at ?? 0, r.conns.get(cid)?.at ?? 0, this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0); if (now - heard > SILENT) await this.lost(ws); }
    r.tick(now); await this.settle();
    if (this.lines.size) { await this.ctx.storage.delete('since'); await this.ctx.storage.setAlarm(now + (r.playing ? CHECK : 3 * CHECK)); return; }
    const since = (await this.ctx.storage.get('since')) ?? now, keep = r.playing ? KEEP_GAME : KEEP_LOBBY;
    if (r.empty || now - since >= keep) { await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); this.room = new Room({ send: (cid, m) => this.out.push([cid, JSON.stringify(m)]), now, pace: this.pace, random }); return; }
    await this.ctx.storage.put('since', since); await this.ctx.storage.setAlarm(since + keep);
  }
}

export default {
  fetch(req, env) {
    const url = new URL(req.url), m = url.pathname.match(CODE);
    if (!m) return new Response('Not found', { status: 404 });
    const from = req.headers.get('Origin'); if (from && new URL(from).host !== url.host) return new Response('Not allowed', { status: 403 });
    return env.TABLES.get(env.TABLES.idFromName(m[1])).fetch(req);
  },
};
