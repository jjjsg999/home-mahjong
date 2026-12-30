// One table's room: who sits where, the host's rules, the match, drops and returns, computers that fill in for people, the nudge and the turn clock.
// No Cloudflare code here, so Node can test it. The caller passes the time in (milliseconds), sends what send(cid, msg) hands over,
// saves data() after every change, and calls tick(now) once the time reaches wakeAt.
import { newMatch, act, advance, nextHand, view, options, seatWind } from './table.js';
import { standIn, LEVELS } from './standin.js';
import { beginHand, note, endHand, outcome, tiers } from './record.js';
import { KEY } from './family.js';
import { CAPS } from '../public/js/rules.js';
import { GROUP } from '../public/js/group.js';

export const VERSION = 9;
export const BEAT = 620;                 // how long a thrown tile lies there before the next player draws
export const GRACE = 4000;               // a phone may vanish this long (a reload, a lift) before the table stops for it
export const RATE = 8, BURST = 25;       // messages a second allowed from one phone
export const NUDGE_EVERY = 2500;
export const LINES_MAX = 12;             // open connections to one room
export const SEAT_KEPT = 10 * 60_000, SEAT_LENT = 30_000; // at a group's own table, before a match: how long an absent person's seat is kept, and how long if the table is full of people
export const RELEASE = 60 * 60_000;       // everyone offline this long: they have all gone home, and the table is let go. The match itself is put away for later (see 留局)
export const FINAL = 1e6;                 // the number of a stop that is for good, above any save
const CLOCKS = [0, 20], ROUNDS = [1, 4], NAME_MAX = 12;
const SETTINGS = { cap: 10, flowers: false, bao: true, rounds: 1, clock: 0, level: 'easy' }; // level: how well the computers play
const clean = t => [...String(t ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').trim()].slice(0, NAME_MAX).join('');

export class Room {
  constructor({ send, data = null, code = '', random = Math.random, now = 0, pace = 1, keep = RELEASE }) { // pace and keep: tests run the waits faster
    this.pace = pace; this.keep = keep; this.send = send; this.random = random; this.conns = new Map(); // cid -> {seat, tokens, at}
    this.d = data || { code, seats: [null, null, null, null], set: { ...SETTINGS }, host: null, phase: 'lobby', table: null, ready: [], nextId: 1, bot: 0 };
    // family: whose record this table's matches go to. match and hand: what is being recorded. out: entries still to be delivered there.
    this.d.family ??= null; this.d.match ??= null; this.d.hand ??= null; this.d.out ??= []; this.d.asked ??= { q: -1, at: null };
    // at a group's own table. room: its address. pass: lets a friend in by the QR code for as long as this sitting lasts, without the group's key.
    this.d.room ??= ''; this.d.pass ??= null; this.d.set.level ??= 'easy';
    // everyone who has played in this match, in the order they came, and who made the decisions of this hand (see "whose points" below)
    this.d.people ??= []; this.d.hands ??= 0; this.d.did ??= null;
    // log: how each hand of this match ended, for the ☰ menu. last: the match that has just ended, so that phones can see what it did to 雀王榜.
    this.d.log ??= []; this.d.last ??= null;
    if (this.d.table && !this.d.people.length) { const t = this.d.table; this.d.hands = t.phase === 'over' || t.phase === 'end' ? t.hand : t.hand - 1; this.d.seats.forEach((p, i) => { if (p && !p.bot) this.d.people.push({ m: p.m ?? null, name: p.name, token: p.token, won: 0, played: this.d.hands, seat: i, last: i, base: t.set.start, left: false }); }); } // a match begun on the version before this
    this.beatAt = null; this.botAt = null; this.clockAt = null; this.clockQ = -1; this.nudgedAt = 0; this.dirty = false;
    // after a restart every phone has to connect again, so nobody is here yet. Whoever was already gone has been gone since then
    for (const p of this.d.seats) if (p) { p.gone = p.bot ? null : !p.here && p.gone ? p.gone : now; p.here = !!p.bot; }
    this.plan(now);
  }
  data() { return this.d; }
  get empty() { return !this.d.seats.some(p => p && !p.bot); }
  get playing() { return this.d.phase === 'play'; }
  // The table stops for someone who dropped, unless a computer is covering for them, and when no person is left to play: computers never play
  // among themselves. It stops only while a hand is on; between hands everyone waits for "ready" anyway.
  get alone() { return !this.d.seats.some(p => p && !p.bot && !p.rest && !p.lost); }
  get paused() { return this.playing && this.d.table.phase !== 'over' && (this.d.seats.some(p => p.lost && !p.rest) || this.alone); }
  auto(i) { const p = this.d.seats[i]; return !!(p.bot || p.rest); } // a computer plays this seat now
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
    if (m.k === 'hands') return this.send(cid, { k: 'hands', list: d.log });
    if (m.k === 'leave') return this.leave(cid, i, now);
    if (m.k === 'rest' && this.playing) return this.rest(i, m.on !== false ? 'self' : null, now);
    if (m.k === 'act') { if (!this.playing || this.paused || p.rest || !d.table || m.q !== d.table.q || !m.a || typeof m.a !== 'object') return this.tellOne(cid, now); return this.play(i, m.a, now) ? this.changed(now) : this.tellOne(cid, now); }
    if (m.k === 'coach') { if (p.m) { p.coach = !!m.on; this.changed(now); } return; }
    if (m.k === 'nudge') return this.nudge(i, now);
    if (m.k === 'ready') { if (p.rest) return; if (this.playing && d.table.phase === 'over' && !d.ready.includes(i)) { d.ready.push(i); this.maybeNext(now); } return; }
    if (m.k === 'name') { p.name = clean(m.name) || p.name; return this.changed(now); }
    const host = i === this.hostSeat;
    if (m.k === 'cover' && host && this.playing) { const q = m.seat; if ([0, 1, 2, 3].includes(q) && !d.seats[q].bot && d.seats[q].lost && !d.seats[q].rest) this.rest(q, 'host', now); return; }
    if (m.k === 'save' && host && this.storable) return this.clear(now, 'saved');
    if (m.k === 'end' && host && this.playing) { d.table.phase = 'end'; d.phase = 'end'; d.done = false; this.record(now, false); return this.changed(now); }
    if (m.k === 'again' && d.phase === 'end') { d.phase = 'lobby'; d.table = null; d.ready = []; for (let q = 0; q < 4; q++) if (d.seats[q]?.bot) d.seats[q] = null; else if (d.seats[q]?.lost) this.remove(q); else if (d.seats[q]) d.seats[q].rest = null; return this.changed(now); }
    if (d.phase !== 'lobby') return;
    if (m.k === 'sit') { const j = m.seat; if ([0, 1, 2, 3].includes(j) && j !== i) { const a = this.cidOf(i), b = this.cidOf(j); [d.seats[i], d.seats[j]] = [d.seats[j], d.seats[i]]; if (a) this.conns.get(a).seat = j; if (b) this.conns.get(b).seat = i; this.changed(now); } return; }
    if (!host) return;
    if (m.k === 'set') { const s = m.set || {}, n = d.set; if (CAPS.includes(s.cap)) n.cap = s.cap; if (typeof s.flowers === 'boolean') n.flowers = s.flowers; if (typeof s.bao === 'boolean') n.bao = s.bao; if (ROUNDS.includes(s.rounds)) n.rounds = s.rounds; if (CLOCKS.includes(s.clock)) n.clock = s.clock; if (LEVELS.includes(s.level)) n.level = s.level; return this.changed(now); }
    if (m.k === 'resume') { if (p.m && d.family && typeof m.id === 'string' && /^[a-z0-9]{12}$/.test(m.id)) this.wanted = { id: m.id, m: p.m, cid }; return; } // the caller fetches it from the record and hands it to restore()
    if (m.k === 'kick') { const q = m.seat; if ([0, 1, 2, 3].includes(q) && q !== i && d.seats[q]) { const k = this.cidOf(q); if (k) { this.conns.get(k).seat = null; this.send(k, { k: 'kicked' }); } this.remove(q); this.changed(now); } return; }
    if (m.k === 'start' && d.seats.every(q => !q || q.here)) { for (let q = 0; q < 4; q++) if (!d.seats[q]) this.computer(q); d.phase = 'play'; d.ready = []; d.people = []; d.hands = 0; d.did = null; d.log = []; d.last = null; d.table = newMatch(d.set, Math.floor(this.random() * 2 ** 31), Math.floor(this.random() * 4));
      for (let q = 0; q < 4; q++) if (!d.seats[q].bot) this.enter(q);
      d.hand = null; d.match = d.family ? { id: Array.from({ length: 12 }, () => Math.floor(this.random() * 36).toString(36)).join(''), at: now, set: d.table.set, seats: d.seats.map(q => ({ m: q.m ?? null, name: q.name, bot: q.bot })) } : null; if (d.match) this.post({ k: 'start', match: d.match }); this.changed(now); }
  }

  join(cid, c, m, now, proven) {
    const d = this.d, own = d.code === GROUP, name = clean(m.name), token = typeof m.token === 'string' && /^[\w-]{8,64}$/.test(m.token) ? m.token : null;
    if (m.v !== VERSION) return this.send(cid, { k: 'old' });
    if (!token || c.seat !== null) return;
    const fam = typeof m.family === 'string' && KEY.test(m.family) && (!own || proven) ? m.family : null; if (fam && !d.family && d.phase === 'lobby' && (this.empty ? m.create : m.create !== 'new')) d.family = fam;
    if (own) { // the group's people always, and a friend with this sitting's pass while the table is open
      const pass = () => d.pass && m.pass === d.pass; if (!fam && !pass() && !d.seats.some(p => p && p.token === token)) return this.send(cid, { k: 'none' });
      this.tidy(now); if (!fam && this.empty) return this.send(cid, { k: 'none' });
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
      if (Number.isInteger(m.take) && d.seats[m.take] && !d.seats[m.take].bot && !d.seats[m.take].here && d.seats[m.take].lost) { i = m.take; d.seats[i].token = token; const e = d.people.find(e => e.seat === i); if (e) e.token = token; } // a friend's new phone takes over the seat they dropped from
      else if (d.code === GROUP && d.phase === 'lobby' && d.seats.every(Boolean) && (this.tidy(now, SEAT_LENT), d.seats.every(Boolean))) return this.send(cid, { k: 'full', lost: [] });
      else if (d.phase === 'lobby' && (i = d.seats.findIndex(p => !p)) >= 0) d.seats[i] = { id: d.nextId++, token, name, m: member, bot: 0, here: true, gone: null, lost: false };
      else { // a match is on: a computer gives up its seat at once. Someone who left gets their own back if a computer still has it
        if (m.resume && m.resume !== d.match?.id) return this.send(cid, { k: 'busy' }); // they came to continue another match, not to join this one
        const free = [0, 1, 2, 3].filter(q => d.seats[q]?.bot), lost = d.seats.map((p, q) => p && !p.bot && !p.here && p.lost && !(member && p.m) ? { seat: q, name: p.name } : null).filter(Boolean), old = d.people.find(e => e.left && (member ? e.m === member : e.token === token))?.last;
        if (!free.length) return this.send(cid, { k: 'full', lost }); i = free.includes(old) ? old : free.includes(m.sit) ? m.sit : free.length === 1 && !lost.length ? free[0] : -1;
        if (i < 0) return this.send(cid, { k: 'pick', lost, free: free.map(q => ({ seat: q, bot: d.seats[q].bot, wind: seatWind(d.table, q), score: d.table.scores[q] })) });
        d.seats[i] = { id: d.nextId++, token, name, m: member, bot: 0, here: true, gone: null, lost: false }; if (this.playing) { this.take(i, now); c.sat = true; }
      }
    }
    const old = this.cidOf(i); if (old && old !== cid) { this.conns.get(old).seat = null; this.send(old, { k: 'moved' }); }
    c.seat = i; const p = d.seats[i]; if (name) p.name = name; if (d.phase === 'lobby' && fam === d.family) p.m = member; if (p.m) p.coach = !!m.coach; if (d.host === null || !d.seats.some(q => q && q.id === d.host)) d.host = p.id;
    this.back(i, now); this.changed(now);
  }
  // A group's own table is always the same one, so what people left behind has to clear itself: an old final score, and seats held by nobody.
  tidy(now, kept = SEAT_KEPT) {
    const d = this.d, away = i => d.seats[i] && !d.seats[i].bot && !d.seats[i].here && this.cidOf(i) === null;
    if (d.phase === 'end' && d.seats.every((p, i) => !p || p.bot || away(i))) { d.phase = 'lobby'; d.table = null; d.ready = []; for (let i = 0; i < 4; i++) if (d.seats[i]?.bot) d.seats[i] = null; for (let i = 0; i < 4; i++) if (d.seats[i]) this.remove(i); }
    if (d.phase === 'lobby') for (let i = 0; i < 4; i++) if (away(i) && now - d.seats[i].gone >= kept) this.remove(i);
  }
  // When the last person went offline, plus an hour. Null while anyone is here, or if nobody sits here.
  get releaseAt() { const l = this.d.seats.filter(p => p && !p.bot); return l.length && l.every(p => !p.here) ? Math.max(...l.map(p => p.gone)) + this.keep : null; }
  // Everyone gets up. A match that was on is put away for later; at a table without a group it is simply over.
  clear(now, why = 'none') {
    const d = this.d; if (this.playing && !this.store(now)) { d.table.phase = 'end'; this.record(now, false); } d.phase = 'lobby'; d.table = null; d.ready = []; d.match = d.hand = null; d.stopped = null; this.clockLeft = null;
    for (const [cid, c] of this.conns) if (c.seat !== null) { c.seat = null; this.send(cid, { k: why }); }
    for (let i = 0; i < 4; i++) if (d.seats[i] && !d.seats[i].bot) this.remove(i); this.dirty = true; this.plan(now);
  }
  // ---- 留局 ----
  // A match is worth keeping once a tile has been thrown, if someone on the group's list played in it: only they can open it again.
  get storable() { const d = this.d; return this.playing && !!d.match && (d.hands > 0 || d.table.throws > 0) && d.people.some(e => e.m); }
  // The whole match goes to the group's record just as it stands, all the hidden tiles included, so it may only ever come back through restore().
  // The record is told first how things stand: the finished hands and the points count from now on. If only "ready" was missing after the last hand, the match is finished.
  store(now) {
    if (!this.storable) return false; const d = this.d, t = d.table, copy = x => JSON.parse(JSON.stringify(x));
    if (t.phase === 'over') { const next = copy(t); nextHand(next); if (next.phase === 'end') { d.table = next; d.done = true; this.record(now, true); return true; } }
    const n = d.match.saves = (d.match.saves || 0) + 1, id = d.match.id, l = this.results(false); this.post({ k: 'end', match: id, at: now, finished: false, part: n, scores: [...t.scores], hands: d.hands, people: l.map(({ seat, ...e }) => e) });
    this.post({ k: 'save', match: id, n, at: now, info: { round: t.round, no: (t.dealer - t.first + 4) % 4 + 1, hands: d.hands, begun: d.match.at, bots: d.seats.filter(p => p.bot).length, who: l.map(({ m, name, pts }) => ({ m, name, pts })) },
      data: copy({ seats: d.seats, set: d.set, host: d.host, nextId: d.nextId, table: t, match: d.match, hand: d.hand, people: d.people, hands: d.hands, did: d.did, log: d.log }) }); return true;
  }
  // It comes back to this table, which must still be in the waiting room. Whoever is here and was in it gets their old seat and tiles, the
  // others' seats wait for them, and someone who was not in it joins as anyone does in the middle of a match.
  restore(s, now) {
    const d = this.d; if (d.phase !== 'lobby' || !d.family) return false; const here = d.seats.map((p, i) => p && { p, cid: this.cidOf(i) }).filter(x => x?.cid), rest = [];
    for (const c of this.conns.values()) c.seat = null; Object.assign(d, { ...s, nextId: Math.max(s.nextId, d.nextId), phase: 'play', ready: [], last: null, seats: s.seats.map(p => p.bot ? p : { ...p, here: false, gone: now, lost: true, rest: null, due: true }) }); // due: not back yet, rather than dropped
    for (const { p, cid } of here) { const i = d.seats.findIndex(q => !q.bot && !q.here && (q.m && p.m ? q.m === p.m : q.token === p.token)); if (i < 0) { rest.push(cid); continue; } Object.assign(d.seats[i], { token: p.token, name: p.name, coach: !!p.coach, here: p.here, lost: !p.here, due: !p.here, gone: p.here ? null : now }); this.conns.get(cid).seat = i; const e = d.people.find(e => e.seat === i); if (e) e.token = p.token; }
    d.asked = { q: d.table.q, at: now }; d.stopped = this.paused ? now : null; this.clockLeft = null; this.beatAt = this.botAt = this.clockAt = null; this.clockQ = -1;
    this.post({ k: 'resumed', match: d.match.id, n: d.match.saves }); for (const cid of rest) this.send(cid, { k: 'token' }); this.changed(now); return true;
  }
  // Whatever changes who is playing may stop the table or start it again, and between hands it may be the last one everybody waited for.
  shift(now, f) {
    const was = this.paused; f(); const is = this.paused; if (!was && is) { this.d.stopped = now; this.clockLeft = this.clockAt === null ? null : Math.max(3000, this.clockAt - now); } else if (was && !is) this.resume(now);
  }
  // Back on the line. A computer the host put in gives the seat back by itself; one they asked for themselves waits until they say so.
  back(i, now) { const p = this.d.seats[i]; if (!p.here || p.lost) this.dirty = true; this.shift(now, () => { p.here = true; p.gone = null; p.lost = p.due = false; if (p.rest === 'host') { p.rest = null; this.botAt = null; } }); if (this.playing && this.d.table.phase === 'over' && this.d.ready.length === 4) this.maybeNext(now); }
  // The phone vanished. for sure: they chose to leave, so nobody needs to wait to find out.
  gone(i, now, sure) { const p = this.d.seats[i]; if (!p || p.bot) return; if (p.here) this.dirty = true; p.here = false; p.gone ??= now; if (sure) this.lose(i, now); this.plan(now); this.tell(now); }
  lose(i, now) { this.dirty = true; this.shift(now, () => { this.d.seats[i].lost = true; }); }
  resume(now) { if (this.d.stopped && this.d.asked.at !== null) this.d.asked.at += now - this.d.stopped; this.d.stopped = null; this.beatAt = this.botAt = null; if (this.clockLeft != null) { this.clockAt = now + this.clockLeft; this.clockQ = this.d.table.q; } this.clockLeft = null; this.plan(now); }
  close(cid, now) { const i = this.seatOf(cid); this.conns.delete(cid); if (i !== null && this.d.seats[i]) this.gone(i, now, false); }
  // Leaving for good. In the middle of a match a computer carries on in their place, and the points from then on are the computer's.
  leave(cid, i, now) {
    const d = this.d; this.conns.get(cid).seat = null; if (d.phase === 'lobby') { this.remove(i); return this.changed(now); } if (!this.playing) return this.gone(i, now, true);
    if (d.seats.filter(p => !p.bot).length === 1) return this.clear(now); // the last person: the match is put away
    this.exit(i); const id = d.seats[i].id; this.shift(now, () => this.computer(i)); if (d.host === id) d.host = this.eldest(); this.settle(now);
  }
  // A break: a computer plays until they are back. by: 'self', or 'host' for someone who dropped. The points stay theirs.
  rest(i, by, now) { const p = this.d.seats[i]; if ((p.rest ?? null) === by) return; this.shift(now, () => { p.rest = by; }); this.botAt = null; if (!by) { this.d.ready = this.d.ready.filter(q => q !== i); this.fresh(now); } this.settle(now); }
  // Someone sits down in a computer's seat in the middle of a match, with its tiles.
  take(i, now) { this.enter(i); if (this.d.did) this.d.did.own[i] = 0; this.botAt = null; this.fresh(now); }
  // The question on the table is now for somebody else, who gets the full time for it.
  fresh(now) { if (this.d.asked.q === this.d.table?.q) this.d.asked.at = now; this.clockAt = null; this.clockQ = -1; }
  settle(now) { if (this.playing && this.d.table.phase === 'over') this.maybeNext(now); else this.changed(now); }
  computer(i) { const d = this.d, used = d.seats.map(p => p?.bot), bot = [1, 2, 3].find(b => !used.includes(b)) ?? 1; d.seats[i] = { id: d.nextId++, token: null, name: '', bot, here: true, gone: null, lost: false }; }
  eldest() { return this.d.seats.filter(q => q && !q.bot).sort((a, b) => a.id - b.id)[0]?.id ?? null; }
  remove(i) { const p = this.d.seats[i], d = this.d; d.seats[i] = null; if (p && p.id === d.host) d.host = this.eldest(); if (this.empty) { d.seats = [null, null, null, null]; d.host = null; d.set = { ...SETTINGS }; d.family = null; d.pass = null; } }

  // Whoever the table is waiting for. A claim is private, so only those being asked are told.
  nudge(from, now) {
    const t = this.d.table; if (!this.playing || this.paused || now - this.nudgedAt < NUDGE_EVERY) return;
    const to = t.phase === 'turn' ? [t.turn] : t.phase === 'claim' ? Object.keys(t.claim.offers).map(Number)  .filter(p => !t.claim.replies[p]) : []; for (let j = to.length; j--;) if (this.auto(to[j])) to.splice(j, 1); if (!to.length || to.includes(from)) return; this.nudgedAt = now;
    for (let i = 0; i < 4; i++) { const cid = this.cidOf(i); if (cid && (t.phase === 'turn' || to.includes(i) || i === from)) this.send(cid, { k: 'nudge', from, to: t.phase === 'turn' || to.includes(i) ? (to.includes(i) ? i : to[0]) : null }); }
  }
  // between hands, computers are ready at once, also for the person whose seat they are looking after
  nod() { const d = this.d; for (let i = 0; i < 4; i++) if (this.auto(i) && !d.ready.includes(i)) d.ready.push(i); }
  maybeNext(now) {
    const d = this.d; this.nod();
    if (d.ready.length === 4 && !this.alone) { d.ready = []; nextHand(d.table); if (d.table.phase === 'end') { d.phase = 'end'; d.done = true; this.record(now, true); } }
    this.changed(now);
  }

  // ---- the record ----
  // how: 0 the person decided, 1 the clock did, 2 a computer did
  play(i, a, now, how = 0) {
    const d = this.d, h = d.table.hand; if (!act(d.table, i, a)) return false; if (d.hand) note(d.hand, i, a, d.asked.at === null || how === 2 || !d.seats[i].coach ? null : now - d.asked.at, how);
    if (d.did?.hand !== h) d.did = { hand: h, own: [0, 0, 0, 0], cpu: [0, 0, 0, 0] }; d.did[how === 2 ? 'cpu' : 'own'][i]++; return true;
  }
  post(e) { const d = this.d; d.out.push({ f: d.family, ...e }); if (d.out.length > 200) d.out.shift(); }
  // ---- whose points ----
  // people: {m, name, token, seat (null once they have left), last (the seat they had), base (the seat's score when they sat down), won (before that), played, left}.
  // What is won or lost while the seat is theirs is theirs, breaks included. Someone who joins late starts from nothing.
  enter(i) {
    const d = this.d, p = d.seats[i]; let e = d.people.find(e => e.left && (p.m ? e.m === p.m : e.token === p.token)); if (!e) d.people.push(e = { m: p.m ?? null, name: p.name, token: p.token, won: 0, played: 0 });
    Object.assign(e, { seat: i, last: i, base: d.table.scores[i], left: false, name: p.name });
  }
  exit(i) { const d = this.d, e = d.people.find(e => e.seat === i); if (e) { e.won += d.table.scores[i] - e.base; e.seat = null; e.left = true; } }
  // A hand counts as played by the person in the seat if they made at least as many of its decisions as a computer did.
  tally() { const d = this.d, t = d.table, own = d.did?.hand === t.hand ? d.did : { own: [0, 0, 0, 0], cpu: [0, 0, 0, 0] }; d.hands = t.hand; for (const e of d.people) if (e.seat !== null && own.own[e.seat] >= own.cpu[e.seat] && (own.own[e.seat] || !d.seats[e.seat].rest)) e.played++; }
  // How the people did: points, and places among those who played at least half of the hands. Whoever left for good comes after everyone who stayed.
  results(finished) {
    const d = this.d, l = d.people.map((e, n) => ({ n, m: e.m, name: e.name, pts: e.won + (e.seat === null ? 0 : d.table.scores[e.seat] - e.base), played: e.played, stayed: e.seat !== null, seat: e.seat, place: null })), q = finished ? l.filter(e => d.hands && e.played * 2 >= d.hands) : [];
    if (q.length > 1) for (const e of q) e.place = 1 + q.filter(o => o.stayed !== e.stayed ? o.stayed : o.pts > e.pts).length; return l;
  }
  // Start a record when a hand is dealt, and hand it over as soon as it ends. over: null while playing, then whether the match was finished.
  record(now, over = null) {
    const d = this.d, t = d.table, coach = () => d.seats.map((p, i) => p?.coach ? i : -1).filter(i => i >= 0); if (!d.match || !t) return;
    if (d.hand && (t.phase === 'over' || over !== null)) { const [basic, full] = tiers(Object.assign(endHand(d.hand, t, now), { who: [0, 1, 2, 3].map(i => d.people.findIndex(e => e.seat === i)), cpu: d.did?.hand === t.hand ? [...d.did.cpu] : [0, 0, 0, 0], bot: d.seats.map(p => p.bot) })); this.post({ k: 'hand', match: d.match.id, basic, full }); d.hand = null; }
    else if (!d.hand && t.phase === 'turn' && !t.throws && over === null) d.hand = beginHand(t, now, coach());
    if (over !== null) { this.post({ k: 'end', match: d.match.id, at: now, finished: over, ...(over ? {} : { part: FINAL }), scores: [...t.scores], hands: d.hands, people: this.results(over).map(({ seat, ...e }) => e) }); d.last = { id: d.match.id, finished: over, counts: d.people.length > 1 && (over || d.hands > 0) }; d.match = null; }
  }

  // Kept for the ☰ menu. The longest match, four rounds, is far shorter than the limit.
  jot() { const d = this.d, t = d.table; if (t.phase !== 'over' || d.log.at(-1)?.n === t.hand || d.log.length >= 80) return; d.log.push({ n: t.hand, round: t.round, dealer: t.dealer, again: t.again, who: d.seats.map(p => p.name), bot: d.seats.map(p => p.bot), result: outcome(t) }); }

  // ---- time ----
  plan(now) {
    const d = this.d, t = d.table; if (!this.playing || this.paused) { this.beatAt = this.botAt = this.clockAt = null; return; }
    this.beatAt = t.phase === 'beat' ? this.beatAt ?? now + BEAT * this.pace : null;
    this.botAt = this.nextBot() !== null ? this.botAt ?? now + (450 + this.random() * 500) * this.pace : null;
    const asks = t.phase === 'turn' || t.phase === 'claim'; if (!d.set.clock || !asks) { this.clockAt = null; return; }
    if (this.clockQ !== t.q || this.clockAt === null) { this.clockQ = t.q; this.clockAt = now + d.set.clock * 1000; }
  }
  nextBot() { for (let i = 0; i < 4; i++) if (this.auto(i) && options(this.d.table, i)) return i; return null; }
  get wakeAt() { const l = [this.beatAt, this.botAt, this.clockAt, ...this.d.seats.map(p => p && this.playing && !p.here && !p.lost && p.gone !== null ? p.gone + GRACE : null)].filter(x => x !== null); return l.length ? Math.min(...l) : null; }
  tick(now) {
    const over = this.releaseAt; if (over !== null && now >= over) return this.clear(now);
    const d = this.d; if (!this.playing) return;
    let hit = false;
    for (let i = 0; i < 4; i++) { const p = d.seats[i]; if (!p.here && !p.lost && p.gone !== null && now >= p.gone + GRACE) { this.lose(i, now); hit = true; } }
    if (!this.paused) {
      if (this.beatAt !== null && now >= this.beatAt) { this.beatAt = null; advance(d.table); hit = true; }
      else if (this.botAt !== null && now >= this.botAt) { this.botAt = null; const i = this.nextBot(); if (i !== null) { this.play(i, standIn(view(d.table, i), { level: d.set.level, set: d.table.set }), now, 2); hit = true; } }
      else if (this.clockAt !== null && now >= this.clockAt) { // out of time: throw the tile just drawn, or pass
        const t = d.table; this.clockAt = null; hit = true;
        if (t.phase === 'turn') this.play(t.turn, { t: 'throw', id: t.drawn ?? t.hands[t.turn].at(-1) }, now, 1);
        else if (t.phase === 'claim') for (const p of Object.keys(t.claim.offers).map(Number)) if (t.phase === 'claim' && options(t, p)) this.play(p, { t: 'pass' }, now, 1);
      }
    }
    if (hit) this.changed(now);
  }
  changed(now) {
    this.dirty = true; const t = this.d.table; if (t && t.q !== this.d.asked.q) this.d.asked = { q: t.q, at: now }; if (this.playing && t.phase === 'over') { if (this.d.hands !== t.hand) this.tally(); this.jot(); this.nod(); } if (this.playing) this.record(now);
    this.plan(now); this.tell(now);
  }

  // ---- what each phone is sent ----
  tell(now) { for (const cid of this.conns.keys()) this.tellOne(cid, now); }
  tellOne(cid, now) {
    const me = this.seatOf(cid); if (me === null) return; const d = this.d, t = d.table;
    this.send(cid, { k: 'room', code: d.code, me, host: this.hostSeat, phase: d.phase, set: d.set, ready: d.ready, paused: this.paused, rec: !!d.family, ...(this.storable ? { keep: true } : {}), live: d.hand?.log ? d.hand.coach : null, ...(d.code === GROUP ? { pass: d.pass } : {}), seats: d.seats.map(p => p && { name: p.name, bot: p.bot, here: p.here, lost: p.lost, ...(p.due ? { due: true } : {}), rest: p.rest ?? null, coach: !!p.coach, m: !!p.m }),
      clock: this.clockAt === null ? null : { left: Math.max(0, this.clockAt - now), of: d.set.clock * 1000 }, v: t ? view(t, me) : null, ...(this.conns.get(cid).sat ? { sat: true } : {}), ...(d.phase === 'end' ? { last: d.last, results: this.results(this.d.done).map(({ m, ...e }) => e) } : {}) }); this.conns.get(cid).sat = false; // sat: they have just taken over a computer's seat
  }
}
