// The Cloudflare wrapper: one Durable Object for each table code. It keeps the connections, saves the room after every change and sleeps
// between messages. Everything about the game itself is in room.js and table.js.
import { DurableObject, WorkerEntrypoint } from 'cloudflare:workers';
import { Room } from './room.js';
import { Family, KEY } from './family.js';
import { Ledger } from './ledger.js';
import { BIG } from '../public/ledger/book.js';
import { GROUP, roomOf } from '../public/js/group.js';

const CODE = /^\/ws\/(?:([A-Z]{4})|g\/([0-9a-f]{24}))$/; // a table by its letters, or a group's own table
const CHECK = 10_000, SILENT = 22_000;                             // look for phones that vanished without saying so

const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

export class TableRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.out = [];
    this.lines = new Map(); this.timer = null;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); // answered without waking the room
    ctx.blockConcurrencyWhile(async () => {
      const now = Date.now(), data = (await ctx.storage.get('room')) || null, who = d => JSON.stringify(d.seats.map(p => p && [p.here, p.gone, p.lost])), saved = data && who(data); this.room = this.fresh(now, data);
      for (const ws of ctx.getWebSockets()) { const a = ws.deserializeAttachment(); if (!a) continue; this.lines.set(a.cid, ws); this.room.d.code ||= a.code ?? ''; this.room.d.room ||= a.room ?? ''; if (a.seat !== null && this.room.d.seats[a.seat]?.id === a.id) { this.room.conns.set(a.cid, { seat: a.seat, tokens: 10, at: now }); if (!a.away) this.room.back(a.seat, now); } }
      this.room.plan(now); this.room.dirty = !!data && who(this.room.d) !== saved; // save again only if someone has come or gone
    });
  }
  // TEST_PACE and TEST_KEEP are set only by the tests
  fresh(now, data = null, at = {}) { const e = this.env, r = new Room({ send: (cid, m) => this.out.push([cid, JSON.stringify(m)]), data, now, pace: e.TEST_PACE ? +e.TEST_PACE : 1, ...(e.TEST_KEEP ? { keep: +e.TEST_KEEP } : {}), random }); Object.assign(r.d, at); return r; }
  async fetch(req) {
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    const [, letters, own] = new URL(req.url).pathname.match(CODE), code = own ? GROUP : letters, room = own ?? ''; this.room.d.code ||= code; this.room.d.room ||= room;
    const { 0: client, 1: server } = new WebSocketPair(), cid = crypto.randomUUID();
    this.ctx.acceptWebSocket(server); server.serializeAttachment({ cid, seat: null, id: null, at: Date.now(), code, room }); this.lines.set(cid, server);
    return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(ws, raw) { const a = ws.deserializeAttachment(); if (!a) return; const proven = this.room.d.code === GROUP && await this.belongs(raw); this.room.message(a.cid, raw, Date.now(), proven); if (this.room.wanted) await this.reopen(); await this.settle(); }
  // A match that was put away comes back from the record. If the table has moved on meanwhile, it goes straight back.
  async reopen() {
    const r = this.room, w = r.wanted; r.wanted = null; const book = this.family(r.d.family); let s = null; try { s = await book.lend(w.id, w.m); } catch (e) { console.log('not lent:', e?.message); }
    if (s && !r.restore(JSON.parse(s), Date.now())) { s = null; await book.giveBack(w.id); } if (!s) r.send(w.cid, { k: 'noSave' });
  }
  // A group's own table is found by a hash of the group's key, so the key can be checked against the table's own address.
  async belongs(raw) {
    if (typeof raw !== 'string' || raw.length > 600 || !raw.includes('"join"')) return false; let key; try { key = JSON.parse(raw).family; } catch { return false; }
    if (typeof key !== 'string' || !KEY.test(key)) return false; if (key !== this.ourKey && await roomOf(key) === this.room.d.room) this.ourKey = key; return key === this.ourKey;
  }
  async webSocketClose(ws) { await this.lost(ws); }
  async webSocketError(ws) { await this.lost(ws); }
  async lost(ws) { const a = ws.deserializeAttachment(); if (!a || !this.lines.delete(a.cid)) return; this.room.close(a.cid, Date.now()); try { ws.close(1000); } catch {} await this.settle(); }
  // Save first, then send, so no phone ever sees a move that could be forgotten.
  async settle() {
    const r = this.room, out = this.out; this.out = [];
    if (r.dirty) { r.dirty = false; if (r.empty && !r.d.out.length) await this.ctx.storage.delete('room'); else await this.ctx.storage.put('room', r.data()); }
    for (const [cid, ws] of this.lines) { const c = r.conns.get(cid), a = ws.deserializeAttachment(), seat = c?.seat ?? null, id = seat === null ? null : r.d.seats[seat]?.id ?? null, away = seat !== null && !r.d.seats[seat]?.here; if (a && (a.seat !== seat || a.id !== id || !!a.away !== away)) ws.serializeAttachment({ ...a, seat, id, away }); }
    for (const [cid, text] of out) { try { this.lines.get(cid)?.send(text); } catch {} }
    this.wake(); this.deliver(); if (await this.ctx.storage.getAlarm() === null && (!r.empty || r.d.out.length)) await this.ctx.storage.setAlarm(Date.now() + CHECK);
  }
  wake() {
    clearTimeout(this.timer); this.timer = null; const at = this.room.wakeAt; if (at === null) return;
    this.timer = setTimeout(async () => { this.timer = null; this.room.tick(Math.max(at, Date.now())); await this.settle(); }, Math.max(0, at - Date.now()) + 2);
  }
  // Hand finished hands to the family's record. If that fails they stay saved here, and the next move or alarm tries again.
  deliver() { return this.busy ??= this.handOver().finally(() => { this.busy = null; }); }
  async handOver() {
    const d = this.room.d;
    try { while (d.out.length) { const f = d.out[0].f, batch = []; for (const e of d.out) { if (e.f !== f || batch.length === 10) break; batch.push(e); } await this.family(f).keep(batch); d.out.splice(0, batch.length); await this.ctx.storage.put('room', this.room.data()); } } catch (e) { console.log('record not delivered yet:', e?.message); }
  }
  family(key) { return this.env.TABLES.get(this.env.TABLES.idFromName('family:' + key)); }
  // The same kind of object, under the name family:<key>, keeps one family's names and matches. It never holds a table.
  get book() { return this.pages ??= new Family(this.ctx.storage.sql, Number(this.env.RECORD_LIMIT) || undefined); }
  // Room is made after a match, a little at a time. If there is none left at all, some is made at once and the table hands over again later.
  keep(entries) { const b = this.book; try { const ok = b.keep(entries); if (ok && entries.some(e => e.k === 'end')) b.tidy(); return ok; } catch (e) { if (/full/i.test(e?.message)) b.tidy(true); throw e; } }
  createFamily(names) { return this.book.create(names); }
  setCoach(id, on) { return this.book.setCoach(id, on); }
  sync(members) { return this.book.sync(members); }
  lend(id, member) { return this.book.lend(id, member); }
  giveBack(id) { return this.book.giveBack(id); }
  keepReview(id, n, data) { return this.book.exists ? this.book.keepReview(id, n, data) : null; }
  peek() { return this.room.peek(Date.now()); }
  read(what, id) { const b = this.book; return b.exists ? what === 'names' ? { names: b.names() } : what === 'matches' ? { matches: b.matches() } : what === 'match' ? b.match(id) : what === 'board' ? b.board() : what === 'people' ? b.people() : what === 'game' ? b.game(id) : what === 'review' ? b.review(id) : what === 'habits' ? b.habits(id) : what === 'saves' ? b.saves(id) : what === 'sheet' ? b.sheet(id) : what === 'size' ? b.size() : b.everything() : null; }

  // And under the name ledger:<key> it keeps the group's 記帳簿. That one never holds a table either.
  get money() { return this.sheets ??= new Ledger(this.ctx.storage.sql); }
  ledgerList() { return { games: this.money.list(), tables: this.money.tables() }; }
  ledgerTable(t) { return this.money.putTable(t); }
  ledgerGet(id) { return this.money.get(id); }
  ledgerPut(game) { return this.money.put(game); }

  async alarm() {
    if (this.book.exists) return; // a family's record is never cleared away
    const now = Date.now(), r = this.room;
    for (const [cid, ws] of [...this.lines]) { const a = ws.deserializeAttachment(), heard = Math.max(a?.at ?? 0, r.conns.get(cid)?.at ?? 0, this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0); if (now - heard > SILENT) await this.lost(ws); }
    r.tick(now); await this.settle();
    // tick lets the table go once everyone has been offline for an hour. Until then, look again when that hour is up, or soon if a line is still open.
    const over = r.releaseAt ?? now + 3 * CHECK; if (this.lines.size) { await this.ctx.storage.setAlarm(Math.min(over, now + (r.playing ? CHECK : 3 * CHECK))); return; }
    if (r.d.out.length) { await this.deliver(); if (r.d.out.length) { await this.ctx.storage.setAlarm(now + 3 * CHECK); return; } }
    if (!r.empty) { await this.ctx.storage.setAlarm(over); return; }
    await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); this.room = this.fresh(now, null, { code: r.d.code, room: r.d.room });
  }
}

// The family list. The key travels in a header, not in the address, so it stays out of logs and history.
async function family(req, env, what, id) {
  const say = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } }), at = key => env.TABLES.get(env.TABLES.idFromName('family:' + key));
  if (req.method === 'POST' && !what) {
    const text = await req.text(); let names = null; try { names = text.length < 1000 && JSON.parse(text).names; } catch {}
    const key = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => (b % 36).toString(36)).join('');
    return Array.isArray(names) && await at(key).createFamily(names) ? say({ key }) : say({ error: 'names' }, 400);
  }
  const key = req.headers.get('X-Family') || ''; if (!what || !KEY.test(key)) return say({ error: 'key' }, 404);
  if (req.method === 'POST' && what === 'coach') { const text = await req.text(); let b = null; try { b = text.length < 200 && JSON.parse(text); } catch {} const names = b && Number.isInteger(b.member) ? await at(key).setCoach(b.member, b.on === true) : null; return names ? say({ names }) : say({ error: 'none' }, 404); }
  if (req.method === 'POST' && what === 'review' && id) { const text = await req.text(); let b = null; try { b = text.length < 40000 && JSON.parse(text); } catch {} const kept = b && Number.isInteger(b.n) ? await at(key).keepReview(id, b.n, b.review) : null; return kept ? say(kept) : say({ error: 'review' }, 400); }
  if (req.method !== 'GET' || what === 'coach') return say({ error: 'method' }, 405);
  const found = await at(key).read(what, id); return found ? say(found) : say({ error: 'none' }, 404);
}

// 記帳簿 (public/ledger/). Only for a group that is known here; its names are read, never changed.
async function ledger(req, env, table, id) {
  const say = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } }), key = req.headers.get('X-Family') || '', names = KEY.test(key) && (await object(env, 'family:' + key).read('names'))?.names; if (!names) return say({ error: 'key' }, 404); const book = object(env, 'ledger:' + key);
  if (req.method === 'GET' && !table) { if (!id) return say({ names: names.map(({ id, name }) => ({ id, name })), ...await book.ledgerList() }); const g = await book.ledgerGet(id); return g ? say(g) : say({ error: 'none' }, 404); }
  if (req.method !== 'PUT' || !id) return say({ error: 'method' }, 405);
  const text = await req.text(); let g = null; try { g = text.length <= BIG && JSON.parse(text); } catch {} const now = g && g.id === id ? await (table ? book.ledgerTable(g) : book.ledgerPut(g)) : null; return now ? say(now) : say({ error: 'game' }, 400);
}

const object = (env, name) => env.TABLES.get(env.TABLES.idFromName(name));
// What J Games Library may ask, over a private line inside Cloudflare. It has no public address. Every method here can be called from
// there, so there are only these three: two that look, and one that can add a name. Helpers stay outside the class.
export class Library extends WorkerEntrypoint {
  async names(key) { return KEY.test(key) ? (await object(this.env, 'family:' + key).read('names'))?.names ?? null : null; }
  async sync(key, members) { return KEY.test(key) && object(this.env, 'family:' + key).sync(members); } // keeps the names here the same as the library's
  async table(key) { return KEY.test(key) ? object(this.env, 'group:' + await roomOf(key)).peek() : null; } // who is at the group's table now
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), m = url.pathname.match(CODE), api = url.pathname.match(/^\/api\/family(?:\/(names|matches|match|board|people|game|review|habits|saves|size|sheet|coach|everything)(?:\/([a-z0-9]{1,20}))?)?$/);
    const money = url.pathname.match(/^\/api\/ledger(?:(\/table)?\/([a-z0-9]{8,20}))?$/);
    if (!m && !api && !money) return new Response('Not found', { status: 404 });
    const from = req.headers.get('Origin'); if (from && new URL(from).host !== url.host) return new Response('Not allowed', { status: 403 });
    if (money) return ledger(req, env, money[1], money[2]);
    if (api) return family(req, env, api[1], api[2]);
    return env.TABLES.get(env.TABLES.idFromName(m[1] || 'group:' + m[2])).fetch(req);
  },
};
