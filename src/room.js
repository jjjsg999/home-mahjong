// One table's room: who sits where, the host's rules, the match, drops and returns, the nudge and the turn clock.
// No Cloudflare code here, so Node can test it. The caller passes the time in (milliseconds), sends what send(cid, msg) hands over,
// saves data() after every change, and calls tick(now) once the time reaches wakeAt.
import { newMatch, act, advance, nextHand, view, options } from './table.js';
import { standIn } from './standin.js';
import { beginHand, note, endHand, tiers } from './record.js';
import { KEY } from './family.js';
import { CAPS } from '../public/js/rules.js';
import { GROUP } from '../public/js/group.js';

export const VERSION = 3;
export const BEAT = 620;                 // how long a thrown tile lies there before the next player draws
export const GRACE = 4000;               // a phone may vanish this long (a reload, a lift) before the table stops for it
export const RATE = 8, BURST = 25;       // messages a second allowed from one phone
export const NUDGE_EVERY = 2500;
export const LINES_MAX = 12;             // open connections to one room
export const SEAT_KEPT = 10 * 60_000, SEAT_LENT = 30_000; // at a group's own table, before a match: how long an absent person's seat is kept, and how long if the table is full
export const RELEASE = 60 * 60_000;       // everyone offline this long: they have all gone home, and the table is let go
const CLOCKS = [0, 20], ROUNDS = [1, 4], NAME_MAX = 12;
const SETTINGS = { cap: 10, flowers: false, bao: true, rounds: 1, clock: 0 };
const clean = t => [...String(t ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').trim()].slice(0, NAME_MAX).join('');

export class Room {
  constructor({ send, data = null, code = '', random = Math.random, now = 0, pace = 1, keep = RELEASE }) { // pace and keep: tests run the waits faster
    this.pace = pace; this.keep = keep; this.send = send; this.random = random; this.conns = new Map(); // cid -> {seat, tokens, at}
    this.d = data || { code, seats: [null, null, null, null], set: { ...SETTINGS }, host: null, phase: 'lobby', table: null, ready: [], nextId: 1, bot: 0 };
    // family: whose record this table's matches go to. match and hand: what is being recorded. out: entries still to be delivered there.
    this.d.family ??= null; this.d.match ??= null; this.d.hand ??= null; this.d.out ??= []; this.d.asked ??= { q: -1, at: null };
    // at a group's own table. room: its address. pass: lets a friend in by the QR code for as long as this sitting lasts, without the group's key.
    this.d.room ??= ''; this.d.pass ??= null;
    this.beatAt = null; this.botAt = null; this.clockAt = null; this.clockQ = -1; this.nudgedAt = 0; this.dirty = false;
    // after a restart every phone has to connect again, so nobody is here yet. Whoever was already gone has been gone since then
    for (const p of this.d.seats) if (p) { p.gone = p.bot ? null : !p.here && p.gone ? p.gone : now; p.here = !!p.bot; }
    this.plan(now);
  }
  data() { return this.d; }
  get empty() { return !this.d.seats.some(p => p && !p.bot); }
  get playing() { return this.d.phase === 'play'; }
  // the table stops only while a hand is on; between hands everyone waits for "ready" anyway
  get paused() { return this.playing && this.d.table.phase !== 'over' && this.d.seats.some(p => p.lost); }
  // For J Games Library: who is at the table right now. It only looks. A table whose hour is up is already empty, even if it has not been cleared yet.
  peek(now) { const over = this.releaseAt; return over !== null && now >= over ? { phase: 'lobby', people: [], seated: [] } : { phase: this.d.phase, people: this.d.seats.filter(p => p && !p.bot && p.here).map(p => ({ m: p.m ?? null, name: p.name })), seated: this.d.seats.filter(p => p && !p.bot && p.m).map(p => p.m) }; }
  seatOf(cid) { const c = this.conns.get(cid); return c ? c.seat : null; }
  cidOf(i) { for (const [cid, c] of this.conns) if (c.seat === i) return cid; return null; }
  // the host, or the first person present if the host has dropped
  get hostSeat() { const s = this.d.seats, h = s.findIndex(p => p && p.id === this.d.host); if (h >= 0 && (s[h].here || !s[h].lost)) return h; const o = s.map((p, i) => [p, i]).filter(([p]) => p && !p.bot && p.here).sort((a, b) => a[0].id - b[0].id)[0]; return o ? o[1] : h; }

  // proven: at a group's own table, that the key this phone sent really is the group's
  message(cid, raw, now, proven = false) {
    if (typeof raw !== 'string' || raw.length > 600) return;
    let c = this.conns.get(cid); if (!c) { if (this.conns.size >= LINES_MAX) return this.send(cid, { k: 'full', lost: [] }); this.conns.set(cid, c = { seat: null, tokens: BURST, at: now }); }
    c.tokens = Math.min(BURST, c.tokens + Math.max(0, now - c.at) / 1000 * RATE); c.at = now; if (c.tokens < 1) return; c.tokens--;
    let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object') return;
    this.tick(now);
    if (m.k === 'join') return this.join(cid, c, m, now, proven);
    const i = c.seat; if (i === null) return; const p = this.d.seats[i], d = this.d; if (!p) return;
    if (m.k === 'away') return this.gone(i, now, false);
    if (!p.here) this.back(i, now);
    if (m.k === 'back') return this.tell(now);
    if (m.k === 'leave') return this.leave(cid, i, now);
    if (m.k === 'act') { if (!this.playing || this.paused || !d.table || m.q !== d.table.q || !m.a || typeof m.a !== 'object') return this.tellOne(cid, now); return this.play(i, m.a, now) ? this.changed(now) : this.tellOne(cid, now); }
    if (m.k === 'coach') { if (p.m) { p.coach = !!m.on; this.changed(now); } return; }
    if (m.k === 'nudge') return this.nudge(i, now);
    if (m.k === 'ready') { if (this.playing && d.table.phase === 'over' && !d.ready.includes(i)) { d.ready.push(i); this.maybeNext(now); } return; }
    if (m.k === 'name') { p.name = clean(m.name) || p.name; return this.changed(now); }
    const host = i === this.hostSeat;
    if (m.k === 'end' && host && this.playing) { d.table.phase = 'end'; d.phase = 'end'; this.record(now, false); return this.changed(now); }
    if (m.k === 'again' && d.phase === 'end') { d.phase = 'lobby'; d.table = null; d.ready = []; for (let q = 0; q < 4; q++) if (d.seats[q]?.lost) this.remove(q); return this.changed(now); }
    if (d.phase !== 'lobby') return;
    if (m.k === 'sit') { const j = m.seat; if ([0, 1, 2, 3].includes(j) && j !== i) { const a = this.cidOf(i), b = this.cidOf(j); [d.seats[i], d.seats[j]] = [d.seats[j], d.seats[i]]; if (a) this.conns.get(a).seat = j; if (b) this.conns.get(b).seat = i; this.changed(now); } return; }
    if (!host) return;
    if (m.k === 'set') { const s = m.set || {}, n = d.set; if (CAPS.includes(s.cap)) n.cap = s.cap; if (typeof s.flowers === 'boolean') n.flowers = s.flowers; if (typeof s.bao === 'boolean') n.bao = s.bao; if (ROUNDS.includes(s.rounds)) n.rounds = s.rounds; if (CLOCKS.includes(s.clock)) n.clock = s.clock; return this.changed(now); }
    if (m.k === 'fill') { for (let q = 0; q < 4; q++) if (m.on && !d.seats[q]) d.seats[q] = { id: d.nextId++, token: null, name: '', bot: ++d.bot % 3 + 1, here: true, gone: null, lost: false }; else if (!m.on && d.seats[q]?.bot) d.seats[q] = null; return this.changed(now); }
    if (m.k === 'kick') { const q = m.seat; if ([0, 1, 2, 3].includes(q) && q !== i && d.seats[q]) { const k = this.cidOf(q); if (k) { this.conns.get(k).seat = null; this.send(k, { k: 'kicked' }); } this.remove(q); this.changed(now); } return; }
    if (m.k === 'start' && d.seats.every(q => q && q.here)) { d.phase = 'play'; d.ready = []; d.table = newMatch(d.set, Math.floor(this.random() * 2 ** 31), Math.floor(this.random() * 4));
      d.hand = null; d.match = d.family ? { id: Array.from({ length: 12 }, () => Math.floor(this.random() * 36).toString(36)).join(''), at: now, set: d.table.set, seats: d.seats.map(q => ({ m: q.m ?? null, name: q.name, bot: q.bot })) } : null; if (d.match) this.post({ k: 'start', match: d.match }); this.changed(now); }
  }

  join(cid, c, m, now, proven) {
    const d = this.d, own = d.code === GROUP, name = clean(m.name), token = typeof m.token === 'string' && /^[\w-]{8,64}$/.test(m.token) ? m.token : null;
    if (m.v !== VERSION) return this.send(cid, { k: 'old' });
    if (!token || c.seat !== null) return;
    const fam = typeof m.family === 'string' && KEY.test(m.family) && (!own || proven) ? m.family : null; if (fam && !d.family && d.phase === 'lobby' && (this.empty ? m.create : m.create !== 'new')) d.family = fam;
    if (own) { // the group's people always, and a friend with this sitting's pass while the table is open
      const pass = () => d.pass && m.pass === d.pass; if (!fam && !pass() && !d.seats.some(p => p && p.token === token)) return this.send(cid, { k: 'none' });
      this.tidy(now, SEAT_KEPT, p => p.token === token || (fam && p.m && p.m === m.member)); if (!fam && this.empty) return this.send(cid, { k: 'none' });
      if (fam) { if (this.empty && m.create) d.family = fam; if (!this.empty || m.create) d.pass ??= Array.from({ length: 8 }, () => Math.floor(this.random() * 36).toString(36)).join(''); }
    }
    const member = fam && fam === d.family && Number.isInteger(m.member) && m.member > 0 && m.member < 1000 ? m.member : null;
    let i = d.seats.findIndex(p => p && p.token === token);
    // someone from the family list: if that name dropped, this is them on another phone; if that name is here, one of the two tapped the wrong name
    const same = member === null ? -1 : d.seats.findIndex(p => p && p.m === member);
    if (same >= 0 && same !== i) { if (i >= 0 || (d.seats[same].here && !m.move)) return this.send(cid, { k: 'dup', name: d.seats[same].name, move: i < 0 }); i = same; // move: they said it is them, on another device
      d.seats[i].token = token; }
    if (i >= 0 && m.fresh && this.cidOf(i) && d.seats[i].here) return this.send(cid, { k: 'token' }); // another window of the same phone is already sitting here
    if (i < 0) {
      if (m.late) return this.send(cid, { k: 'none' }); // away for more than an hour, and the seat has gone: home, not into whatever is here now
      if (this.empty && !m.create) return this.send(cid, { k: 'none' });
      if (!this.empty && m.create === 'new') return this.send(cid, { k: 'taken' });
      if (Number.isInteger(m.take) && d.seats[m.take] && !d.seats[m.take].bot && !d.seats[m.take].here && d.seats[m.take].lost) { i = m.take; d.seats[i].token = token; } // a friend's new phone takes over the seat they dropped from
      else if (d.code === GROUP && d.phase === 'lobby' && d.seats.every(p => p && !p.bot) && (this.tidy(now, SEAT_LENT), d.seats.every(Boolean))) return this.send(cid, { k: 'full', lost: [] });
      else if (d.phase === 'lobby' && (i = [0, 1, 2, 3].find(q => !d.seats[q]) ?? d.seats.findIndex(p => p.bot)) >= 0) d.seats[i] = { id: d.nextId++, token, name, m: member, bot: 0, here: true, gone: null, lost: false };
      else return this.send(cid, { k: 'full', lost: d.seats.map((p, q) => p && !p.bot && !p.here && p.lost ? { seat: q, name: p.name } : null).filter(Boolean) });
    }
    const old = this.cidOf(i); if (old && old !== cid) { this.conns.get(old).seat = null; this.send(old, { k: 'moved' }); }
    c.seat = i; const p = d.seats[i]; if (name) p.name = name; if (d.phase === 'lobby' && fam === d.family) p.m = member; if (p.m) p.coach = !!m.coach; if (d.host === null || !d.seats.some(q => q && q.id === d.host)) d.host = p.id;
    this.back(i, now); this.changed(now);
  }
  // A group's own table is always the same one, so what people left behind has to clear itself: an old final score, and seats held by nobody.
  // A match with only one real person in it gives way too, once that person has left it. mine(p): whoever is coming in now is p.
  tidy(now, kept = SEAT_KEPT, mine = () => false) {
    const d = this.d, away = i => d.seats[i] && !d.seats[i].bot && !d.seats[i].here && this.cidOf(i) === null;
    const real = [0, 1, 2, 3].filter(i => d.seats[i] && !d.seats[i].bot), one = d.seats[real[0]];
    if (this.playing && real.length === 1 && away(real[0]) && !mine(one) && (one.quit || now - one.gone >= SEAT_LENT)) this.clear(now);
    if (d.phase === 'end' && d.seats.every((p, i) => !p || p.bot || away(i))) { d.phase = 'lobby'; d.table = null; d.ready = []; for (let i = 0; i < 4; i++) if (d.seats[i] && !d.seats[i].bot) this.remove(i); }
    if (d.phase === 'lobby') for (let i = 0; i < 4; i++) if (away(i) && now - d.seats[i].gone >= kept) this.remove(i);
  }
  // When the last person went offline, plus an hour. Null while anyone is here, or if nobody sits here.
  get releaseAt() { const l = this.d.seats.filter(p => p && !p.bot); return l.length && l.every(p => !p.here) ? Math.max(...l.map(p => p.gone)) + this.keep : null; }
  // Everyone gets up. A match that was on is recorded as unfinished; its finished hands are already in the record.
  clear(now) {
    const d = this.d; if (this.playing) { d.table.phase = 'end'; this.record(now, false); } d.phase = 'lobby'; d.table = null; d.ready = []; d.stopped = null; this.clockLeft = null;
    for (const [cid, c] of this.conns) if (c.seat !== null) { c.seat = null; this.send(cid, { k: 'none' }); }
    for (let i = 0; i < 4; i++) if (d.seats[i] && !d.seats[i].bot) this.remove(i); this.dirty = true; this.plan(now);
  }
  back(i, now) { const p = this.d.seats[i], was = this.paused; if (!p.here || p.lost) this.dirty = true; p.here = true; p.gone = null; p.quit = false; if (p.lost) p.lost = false; if (was && !this.paused) this.resume(now); }
  // The phone vanished. for sure: they chose to leave, so nobody needs to wait to find out.
  gone(i, now, sure) { const p = this.d.seats[i]; if (!p || p.bot) return; if (p.here) this.dirty = true; p.here = false; p.gone ??= now; if (sure) { p.quit = true; this.lose(i, now); } this.plan(now); this.tell(now); }
  lose(i, now) { const p = this.d.seats[i], was = this.paused; p.lost = true; this.dirty = true; if (!was && this.paused) this.d.stopped = now; if (!was && this.paused) this.clockLeft = this.clockAt === null ? null : Math.max(3000, this.clockAt - now); }
  resume(now) { if (this.d.stopped && this.d.asked.at !== null) this.d.asked.at += now - this.d.stopped; this.d.stopped = null; this.beatAt = this.botAt = null; if (this.clockLeft != null) { this.clockAt = now + this.clockLeft; this.clockQ = this.d.table.q; } this.clockLeft = null; this.plan(now); }
  close(cid, now) { const i = this.seatOf(cid); this.conns.delete(cid); if (i !== null && this.d.seats[i]) this.gone(i, now, false); }
  leave(cid, i, now) { this.conns.get(cid).seat = null; if (this.d.phase === 'lobby') { this.remove(i); this.changed(now); } else this.gone(i, now, true); }
  remove(i) { const p = this.d.seats[i], d = this.d; d.seats[i] = null; if (p && p.id === d.host) d.host = d.seats.filter(q => q && !q.bot).sort((a, b) => a.id - b.id)[0]?.id ?? null; if (this.empty) { d.seats = [null, null, null, null]; d.host = null; d.set = { ...SETTINGS }; d.family = null; d.pass = null; } }

  // Whoever the table is waiting for. A claim is private, so only those being asked are told.
  nudge(from, now) {
    const t = this.d.table; if (!this.playing || this.paused || now - this.nudgedAt < NUDGE_EVERY) return;
    const to = t.phase === 'turn' ? [t.turn] : t.phase === 'claim' ? Object.keys(t.claim.offers).map(Number).filter(p => !t.claim.replies[p]) : []; if (!to.length || to.includes(from)) return; this.nudgedAt = now;
    for (let i = 0; i < 4; i++) { const cid = this.cidOf(i); if (cid && (t.phase === 'turn' || to.includes(i) || i === from)) this.send(cid, { k: 'nudge', from, to: t.phase === 'turn' || to.includes(i) ? (to.includes(i) ? i : to[0]) : null }); }
  }
  maybeNext(now) {
    const d = this.d; for (let i = 0; i < 4; i++) if (d.seats[i].bot && !d.ready.includes(i)) d.ready.push(i);
    if (d.ready.length === 4) { d.ready = []; nextHand(d.table); if (d.table.phase === 'end') { d.phase = 'end'; this.record(now, true); } }
    this.changed(now);
  }

  // ---- the record ----
  play(i, a, now, byClock = false) { const d = this.d; if (!act(d.table, i, a)) return false; if (d.hand) note(d.hand, i, a, d.asked.at === null ? null : now - d.asked.at, byClock); return true; }
  post(e) { const d = this.d; d.out.push({ f: d.family, ...e }); if (d.out.length > 200) d.out.shift(); }
  // Start a record when a hand is dealt, and hand it over as soon as it ends. over: null while playing, then whether the match was finished.
  record(now, over = null) {
    const d = this.d, t = d.table, coach = () => d.seats.map((p, i) => p?.coach ? i : -1).filter(i => i >= 0); if (!d.match || !t) return;
    if (d.hand && (t.phase === 'over' || over !== null)) { const [basic, full] = tiers(endHand(d.hand, t, now)); this.post({ k: 'hand', match: d.match.id, basic, full }); d.hand = null; }
    else if (!d.hand && t.phase === 'turn' && !t.throws && over === null) d.hand = beginHand(t, now, coach());
    if (over !== null) { this.post({ k: 'end', match: d.match.id, at: now, finished: over, scores: [...t.scores] }); d.match = null; }
  }

  // ---- time ----
  plan(now) {
    const d = this.d, t = d.table; if (!this.playing || this.paused) { this.beatAt = this.botAt = this.clockAt = null; return; }
    this.beatAt = t.phase === 'beat' ? this.beatAt ?? now + BEAT * this.pace : null;
    this.botAt = this.nextBot() !== null ? this.botAt ?? now + (450 + this.random() * 500) * this.pace : null;
    const asks = t.phase === 'turn' || t.phase === 'claim'; if (!d.set.clock || !asks) { this.clockAt = null; return; }
    if (this.clockQ !== t.q || this.clockAt === null) { this.clockQ = t.q; this.clockAt = now + d.set.clock * 1000; }
  }
  nextBot() { const d = this.d; for (let i = 0; i < 4; i++) if (d.seats[i].bot && options(d.table, i)) return i; return null; }
  get wakeAt() { const l = [this.beatAt, this.botAt, this.clockAt, ...this.d.seats.map(p => p && this.playing && !p.here && !p.lost && p.gone !== null ? p.gone + GRACE : null)].filter(x => x !== null); return l.length ? Math.min(...l) : null; }
  tick(now) {
    const over = this.releaseAt; if (over !== null && now >= over) return this.clear(now);
    const d = this.d; if (!this.playing) return;
    let hit = false;
    for (let i = 0; i < 4; i++) { const p = d.seats[i]; if (!p.here && !p.lost && p.gone !== null && now >= p.gone + GRACE) { this.lose(i, now); hit = true; } }
    if (!this.paused) {
      if (this.beatAt !== null && now >= this.beatAt) { this.beatAt = null; advance(d.table); hit = true; }
      else if (this.botAt !== null && now >= this.botAt) { this.botAt = null; const i = this.nextBot(); if (i !== null) { this.play(i, standIn(view(d.table, i)), now); hit = true; } }
      else if (this.clockAt !== null && now >= this.clockAt) { // out of time: throw the tile just drawn, or pass
        const t = d.table; this.clockAt = null; hit = true;
        if (t.phase === 'turn') this.play(t.turn, { t: 'throw', id: t.drawn ?? t.hands[t.turn].at(-1) }, now, true);
        else if (t.phase === 'claim') for (const p of Object.keys(t.claim.offers).map(Number)) if (t.phase === 'claim' && options(t, p)) this.play(p, { t: 'pass' }, now, true);
      }
    }
    if (hit) this.changed(now);
  }
  changed(now) {
    this.dirty = true; const t = this.d.table; if (t && t.q !== this.d.asked.q) this.d.asked = { q: t.q, at: now }; if (this.playing) this.record(now);
    if (this.playing && t.phase === 'over' && !this.d.ready.length && this.d.seats.some(p => p.bot)) this.d.ready = [0, 1, 2, 3].filter(i => this.d.seats[i].bot);
    this.plan(now); this.tell(now);
  }

  // ---- what each phone is sent ----
  tell(now) { for (const cid of this.conns.keys()) this.tellOne(cid, now); }
  tellOne(cid, now) {
    const me = this.seatOf(cid); if (me === null) return; const d = this.d, t = d.table;
    this.send(cid, { k: 'room', code: d.code, me, host: this.hostSeat, phase: d.phase, set: d.set, ready: d.ready, paused: this.paused, rec: !!d.family, ...(d.code === GROUP ? { pass: d.pass } : {}), seats: d.seats.map(p => p && { name: p.name, bot: p.bot, here: p.here, lost: p.lost, coach: !!p.coach }),
      clock: this.clockAt === null ? null : { left: Math.max(0, this.clockAt - now), of: d.set.clock * 1000 }, v: t ? view(t, me) : null });
  }
}
