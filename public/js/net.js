// The line to the table: joining, staying connected, and coming back to the same seat after a drop.
import { GROUP, roomOf } from './group.js';
export const VERSION = 9;
const HOUR = 60 * 60_000; // the server lets a table go when everyone has been away this long (RELEASE in src/room.js)
const box = (s, k, v) => { try { if (v === undefined) return s().getItem(k); s().setItem(k, v); } catch { return null; } }, ses = () => sessionStorage, loc = () => localStorage;
const make = () => { const a = crypto.getRandomValues(new Uint8Array(18)); return btoa(String.fromCharCode(...a)).replace(/[+/]/g, '-'); };
let mem = null; // for a phone that refuses storage
function token() { const s = box(ses, 'hjw-token') || mem; if (s) return { token: s, fresh: false }; const l = box(loc, 'hjw-token'); if (l) return { token: l, fresh: true }; const n = make(); box(loc, 'hjw-token', n); box(ses, 'hjw-token', n); mem = n; return { token: n, fresh: false }; }
export class Net {
  // on = {message(m), line(ok)}. create: 'new' for a new table, true to reopen a shared link, false for a code someone typed.
  // take: the seat a friend's old phone dropped from. sit: the computer's seat they picked, in a match that is already on.
  // visit: {room, pass}, from the QR code of a group's own table: a friend goes in with that, and never has the group's key.
  constructor(code, { create = false, take = null, sit = null, move = false, visit = null, cont = '', who }, on) { Object.assign(this, { code, create, take, sit, move, visit, cont, who, on, joined: false, closed: false, tries: 0, up: Date.now(), hour: HOUR }); this.open(); this.seen = () => this.visible(); document.addEventListener('visibilitychange', this.seen); addEventListener('pageshow', this.seen); addEventListener('online', this.seen); }
  async open() {
    if (this.closed) return; if (this.code === GROUP && !this.path) { this.path = 'g/' + (this.visit ? this.visit.room : await roomOf(this.who().family)); if (this.closed) return; }
    clearTimeout(this.retry); clearInterval(this.beat); let ws; const old = this.ws; this.ws = null; try { old?.close(); } catch {}
    try { ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/${this.path || this.code}`); } catch { return this.again(); }
    this.ws = ws; this.heard = Date.now();
    ws.onopen = () => { if (ws !== this.ws) return; this.heard = Date.now(); this.join(); this.beat = setInterval(() => this.check(), 5000); };
    ws.onmessage = e => { if (ws !== this.ws) return; this.heard = this.up = Date.now(); if (e.data === 'pong') return; let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.k === 'token') { const n = make(); mem = n; box(ses, 'hjw-token', n); return this.join(); }
      if (m.k === 'room') { if (!this.joined) { this.joined = true; const t = token(); mem = t.token; box(ses, 'hjw-token', t.token); this.create = true; this.take = this.sit = null; this.move = false; this.cont = ''; } this.tries = 0; this.on.line(true); }
      this.on.message(m); };
    ws.onclose = () => { if (ws === this.ws) this.again(); };
    setTimeout(() => { if (ws === this.ws && ws.readyState === 0) { try { ws.close(); } catch {} this.again(); } }, 8000);
  }
  join() { this.send({ k: 'join', v: VERSION, ...token(), ...this.who(), create: this.create, ...(this.take === null ? {} : { take: this.take }), ...(this.sit === null ? {} : { sit: this.sit }), ...(this.move ? { move: true } : {}), ...(this.cont ? { resume: this.cont } : {}), ...(this.visit ? { pass: this.visit.pass } : {}), ...(this.joined && Date.now() - this.up > this.hour ? { late: true } : {}) }); }
  check(limit = 14000) { if (Date.now() - this.heard > limit) return this.open(); try { this.ws?.send('ping'); } catch {} }
  again() { if (this.closed) return; this.ws = null; clearInterval(this.beat); this.on.line(false); clearTimeout(this.retry); this.retry = setTimeout(() => this.open(), Math.min(5000, 400 * 1.7 ** this.tries++)); }
  // Leaving the app on a phone stops its page, so say so at once. On a computer another window is not "away".
  visible() {
    const phone = matchMedia('(pointer:coarse)').matches;
    if (document.hidden) { if (phone) this.send({ k: 'away' }); return; }
    if (!this.ws || this.ws.readyState > 1) { this.tries = 0; return this.open(); }
    if (this.ws.readyState === 1) { this.send({ k: 'back' }); const at = Date.now(), ws = this.ws; try { ws.send('ping'); } catch {} setTimeout(() => { if (ws === this.ws && this.heard < at) this.open(); }, 2500); }
  }
  send(m) { if (this.ws?.readyState === 1) { this.ws.send(JSON.stringify(m)); return true; } return false; }
  close(leave = false) { if (leave) this.send({ k: 'leave' }); this.closed = true; clearTimeout(this.retry); clearInterval(this.beat); document.removeEventListener('visibilitychange', this.seen); removeEventListener('pageshow', this.seen); removeEventListener('online', this.seen); const ws = this.ws; this.ws = null; setTimeout(() => { try { ws?.close(); } catch {} }, 50); }
}
