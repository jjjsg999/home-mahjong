import test from 'node:test';
import assert from 'node:assert/strict';
import { Room, GRACE, VERSION, NUDGE_EVERY } from '../../src/room.js';
import { standIn } from '../../src/standin.js';

// A room with a clock we move by hand, and phones that keep the last message of each kind.
class World {
  constructor(seed = 1) { this.now = 1000; this.seed = seed; this.phones = {}; this.make(null); }
  rnd = () => (this.seed = this.seed * 16807 % 2147483647) / 2147483647;
  make(data) { this.room = new Room({ data, code: 'TEST', now: this.now, random: this.rnd, send: (cid, m) => { const p = this.phones[cid]; if (p) { p.log.push(JSON.parse(JSON.stringify(m))); if (m.k === 'room') p.room = p.log.at(-1); } } }); }
  phone(cid) { return this.phones[cid] = { cid, log: [], room: null }; }
  say(cid, m) { this.room.message(cid, JSON.stringify(m), this.now); }
  join(cid, token, more = {}) { this.phone(cid); this.say(cid, { k: 'join', v: VERSION, token, name: cid.toUpperCase(), ...more }); return this.phones[cid]; }
  pass(ms) { const end = this.now + ms; for (let g = 0; g < 1e5; g++) { const at = this.room.wakeAt; if (at === null || at > end) break; this.now = Math.max(this.now, at); this.room.tick(this.now); } this.now = end; }
  four(set = {}) { this.join('a', 'token-aaaa', { create: 'new' }); this.join('b', 'token-bbbb'); this.join('c', 'token-cccc'); this.join('d', 'token-dddd'); this.say('a', { k: 'set', set }); this.say('a', { k: 'start' }); }
  // every phone plays like the simple stand-in until the hand is over
  hand(max = 4000) { for (let g = 0; g < max; g++) { const t = this.room.d.table; if (!this.room.playing || t.phase === 'over' || this.room.paused) return; let moved = false; for (const p of Object.values(this.phones)) { const v = p.room?.v, a = v && v.ask && this.room.seatOf(p.cid) !== null && standIn(v); if (a) { this.say(p.cid, { k: 'act', q: v.q, a }); moved = true; } } this.pass(moved ? 50 : 700); } throw new Error('the hand never ended'); }
}
const last = (p, k) => p.log.filter(m => m.k === k).at(-1);

test('joining: a new table, a wrong code, a full table, a taken code', () => {
  const w = new World(); assert.equal(last(w.join('x', 'token-xxxx'), 'none').k, 'none');
  w.join('a', 'token-aaaa', { create: 'new' }); assert.equal(w.phones.a.room.me, 0); assert.equal(w.phones.a.room.host, 0);
  assert.ok(last(w.join('y', 'token-yyyy', { create: 'new' }), 'taken'));
  w.join('b', 'token-bbbb'); w.join('c', 'token-cccc'); w.join('d', 'token-dddd'); assert.equal(w.phones.d.room.seats.filter(Boolean).length, 4);
  assert.deepEqual(last(w.join('e', 'token-eeee'), 'full').lost, []);
  assert.ok(last(w.join('f', 'token-ffff', { v: 0 }), 'old'));
  assert.ok(!JSON.stringify(w.phones.b.log).includes('token-'), 'tokens stay on the server');
});
test('a new table starts with the agreed settings: no flowers, cap 10, 包牌 on, one round, no clock', () => { const w = new World(); w.join('a', 'token-aaaa', { create: 'new' }); assert.deepEqual(w.phones.a.room.set, { cap: 10, flowers: false, bao: true, rounds: 1, clock: 0 }); });
test('the lobby: swapping seats, host only settings, removing someone, stand-ins give way to people', () => {
  const w = new World(); w.join('a', 'token-aaaa', { create: 'new' }); w.join('b', 'token-bbbb');
  w.say('b', { k: 'sit', seat: 3 }); assert.equal(w.phones.b.room.me, 3); w.say('b', { k: 'sit', seat: 0 }); assert.equal(w.phones.b.room.me, 0); assert.equal(w.phones.a.room.me, 3); assert.equal(w.phones.a.room.host, 3);
  w.say('b', { k: 'set', set: { cap: 13 } }); assert.equal(w.room.d.set.cap, 10); w.say('a', { k: 'set', set: { cap: 13, flowers: true, rounds: 4, clock: 20, bao: false } }); assert.deepEqual(w.room.d.set, { cap: 13, flowers: true, bao: false, rounds: 4, clock: 20 });
  w.say('a', { k: 'set', set: { cap: 99, rounds: 'x', clock: -1 } }); assert.equal(w.room.d.set.cap, 13);
  w.say('a', { k: 'start' }); assert.equal(w.room.d.phase, 'lobby', 'needs four');
  w.say('a', { k: 'fill', on: true }); assert.equal(w.phones.a.room.seats.filter(p => p.bot).length, 2); w.join('c', 'token-cccc'); assert.equal(w.phones.a.room.seats.filter(p => p.bot).length, 1);
  w.say('a', { k: 'kick', seat: 0 }); assert.ok(last(w.phones.b, 'kicked')); assert.equal(w.room.d.seats[0], null);
  w.say('a', { k: 'leave' }); assert.equal(w.phones.c.room.host, w.phones.c.room.me, 'the next person becomes host');
});
test('names are cleaned and shortened', () => { const w = new World(); w.join('a', 'token-aaaa', { create: 'new', name: '  \u202e何家\u0000樂樂樂樂樂樂樂樂樂樂樂樂  ' }); assert.equal(w.room.d.seats[0].name, '何家樂樂樂樂樂樂樂樂樂樂'); });
test('four phones play whole matches; every phone agrees and sees only its own tiles', () => {
  for (const [seed, set] of [[11, {}], [12, { cap: 13, flowers: true }], [13, { cap: 3 }]]) {
    const w = new World(seed); w.four(set); let hands = 0;
    while (w.room.d.phase === 'play') {
      w.hand(); hands++; const t = w.room.d.table; assert.equal(t.scores.reduce((a, b) => a + b, 0), 8000);
      for (const p of Object.values(w.phones)) { assert.deepEqual(p.room.v.scores, t.scores); assert.equal(p.room.v.phase, 'over'); }
      for (const c of 'abcd') w.say(c, { k: 'ready' });
    }
    assert.equal(w.room.d.phase, 'end'); assert.ok(hands >= 4);
    for (const p of Object.values(w.phones)) for (const m of p.log) if (m.v && m.v.phase !== 'over' && m.v.phase !== 'end') for (let q = 0; q < 4; q++) if (q !== m.me) assert.equal(m.v.seats[q].hand, null);
    w.say('c', { k: 'again' }); assert.equal(w.phones.d.room.phase, 'lobby'); assert.equal(w.phones.d.room.v, null);
  }
});
test('a phone that drops: a short gap goes unnoticed, a longer one stops the table until it returns to the same tiles', () => {
  const w = new World(21); w.four(); w.pass(100); const before = [...w.room.d.table.hands[1]];
  w.room.close('b', w.now); w.pass(GRACE - 500); assert.equal(w.room.paused, false); w.join('b2', 'token-bbbb'); w.pass(5000); assert.equal(w.room.paused, false);
  w.room.close('b2', w.now); w.pass(GRACE + 10); assert.equal(w.room.paused, true); assert.equal(w.phones.a.room.paused, true); assert.equal(w.phones.a.room.seats[1].lost, true);
  const s = JSON.stringify(w.room.d.table); for (const c of 'acd') { const v = w.phones[c].room.v; if (v.ask) w.say(c, { k: 'act', q: v.q, a: standIn(v) }); } w.pass(60 * 60000); assert.equal(JSON.stringify(w.room.d.table), s, 'nothing moves while the table waits');
  const b = w.join('b3', 'token-bbbb'); assert.equal(w.room.paused, false); assert.equal(b.room.me, 1); assert.deepEqual([...b.room.v.seats[1].hand].sort(), before.sort()); delete w.phones.b; delete w.phones.b2; w.hand(); assert.equal(w.room.d.table.phase, 'over');
});
test('switching to another app stops the table, coming back resumes it', () => { const w = new World(22); w.four(); w.say('c', { k: 'away' }); w.pass(GRACE + 10); assert.equal(w.room.paused, true); w.say('c', { k: 'back' }); assert.equal(w.room.paused, false); assert.equal(w.phones.a.room.seats[2].here, true); });
test('a friend with a new phone can take the seat they dropped from, but not a seat in use', () => {
  const w = new World(23); w.four(); assert.deepEqual(last(w.join('n', 'token-nnnn', { take: 1 }), 'full').lost, []);
  w.room.close('b', w.now); w.pass(GRACE + 10); assert.deepEqual(last(w.join('n2', 'token-nnnn'), 'full').lost, [{ seat: 1, name: 'B' }]);
  w.say('n2', { k: 'join', v: VERSION, token: 'token-nnnn', name: 'B', take: 1 }); assert.equal(w.phones.n2.room.me, 1); assert.equal(w.room.paused, false);
});
test('the host may end the game, and someone else can if the host has dropped', () => {
  const w = new World(24); w.four(); w.say('b', { k: 'end' }); assert.equal(w.room.d.phase, 'play'); w.room.close('a', w.now); w.pass(GRACE + 10); assert.equal(w.phones.b.room.host, 1); w.say('b', { k: 'end' }); assert.equal(w.phones.c.room.phase, 'end');
});
test('a server restart loses nothing', () => {
  const w = new World(25); w.four(); for (let i = 0; i < 40; i++) { for (const c of 'abcd') { const v = w.phones[c].room.v; if (v.ask) { w.say(c, { k: 'act', q: v.q, a: standIn(v) }); break; } } w.pass(700); }
  const s = JSON.stringify(w.room.d.table); w.make(JSON.parse(JSON.stringify(w.room.data()))); w.pass(500); for (const c of 'abcd') w.join(c, `token-${c}${c}${c}${c}`); assert.equal(w.room.paused, false); assert.equal(JSON.stringify(w.room.d.table), s); w.hand(); assert.equal(w.room.d.table.phase, 'over');
});
test('the 20 second clock throws for a player who does nothing, and stops while the table waits', () => {
  const w = new World(26); w.four({ clock: 20 }); const t = w.room.d.table, q = t.q, who = t.turn, drawn = t.drawn; assert.equal(w.phones.a.room.clock.of, 20000); w.pass(19900); assert.equal(t.q, q); w.pass(200); assert.equal(t.thrown[0]?.id ?? t.claim.id, drawn); assert.ok(who >= 0);
  w.pass(1500); const c = 'abcd'.split('').find(x => x !== 'abcd'[w.room.d.table.turn]); w.room.close(c, w.now); w.pass(GRACE + 10); assert.equal(w.room.paused, true); const n = w.room.d.table.q; w.pass(300000); assert.equal(w.room.d.table.q, n); w.join(c, `token-${c}${c}${c}${c}`); assert.ok(w.room.clockAt > w.now);
  for (let g = 0; g < 500 && w.room.d.table.phase !== 'over'; g++) w.pass(20000); assert.equal(w.room.d.table.phase, 'over', 'a table of sleepers still finishes');
});
test('no clock: the table waits for ever', () => { const w = new World(27); w.four(); const q = w.room.d.table.q; w.pass(3600000); assert.equal(w.room.d.table.q, q); });
test('nudging: reaches the slow player, not too often, and never says who is thinking about a claim', () => {
  const w = new World(28); w.four(); w.pass(10); const t = w.room.d.table, slow = 'abcd'[t.turn], other = 'abcd'[(t.turn + 1) % 4]; w.now += 10000; w.say(slow, { k: 'nudge' }); assert.equal(last(w.phones[slow], 'nudge'), undefined); w.say(other, { k: 'nudge' }); assert.equal(last(w.phones[slow], 'nudge').to, t.turn);
  const n = w.phones[slow].log.length; w.say(other, { k: 'nudge' }); assert.equal(w.phones[slow].log.length, n); w.now += NUDGE_EVERY + 1;
  for (let g = 0; g < 400; g++) { if (t.phase === 'claim') break; for (const c of 'abcd') { const v = w.phones[c].room.v; if (v.ask) w.say(c, { k: 'act', q: v.q, a: standIn(v) }); if (t.phase === 'claim') break; } w.pass(700); if (w.room.d.table.phase === 'over') for (const c of 'abcd') w.say(c, { k: 'ready' }); }
  if (t.phase === 'claim') { const asked = Object.keys(t.claim.offers).map(Number), free = [0, 1, 2, 3].filter(p => !asked.includes(p)); w.now += 5000; for (const p of Object.values(w.phones)) p.log.length = 0; w.say('abcd'[free[0]], { k: 'nudge' }); assert.equal(last(w.phones['abcd'[asked[0]]], 'nudge').to, asked[0]); assert.equal(last(w.phones['abcd'[free[0]]], 'nudge').to, null); if (free[1] !== undefined) assert.equal(last(w.phones['abcd'[free[1]]], 'nudge'), undefined); }
});
test('one person with three stand-ins can finish a match', () => { const w = new World(29); w.join('a', 'token-aaaa', { create: 'new' }); w.say('a', { k: 'fill', on: true }); w.say('a', { k: 'start' }); for (let g = 0; g < 60 && w.room.d.phase === 'play'; g++) { w.hand(); w.say('a', { k: 'ready' }); } assert.equal(w.room.d.phase, 'end'); });
test('old, repeated and nonsense messages change nothing', () => {
  const w = new World(30); w.four(); const s = JSON.stringify(w.room.d.table), v = w.phones['abcd'[w.room.d.table.turn]].room.v;
  for (const raw of ['', 'x', '[]', 'null', '7', '{"k":"act"}', `{"k":"act","q":${v.q},"a":{"t":"throw","id":"0"}}`, `{"k":"act","q":${v.q - 1},"a":{"t":"throw","id":${v.drawn}}}`, `{"k":"act","q":${v.q},"a":{"t":"chow","pair":{"0":1}}}`, '{"k":"sit","seat":2}', '{"k":"start"}', '{"k":"__proto__"}', 'y'.repeat(5000)]) for (const c of 'abcd') w.room.message(c, raw, w.now += 200);
  assert.equal(JSON.stringify(w.room.d.table), s);
  const t = w.room.conns.get('a'); for (let i = 0; i < 500; i++) w.say('a', { k: 'nudge' }); assert.ok(t.tokens < 1, 'floods are dropped');
});
test('two windows of one phone: the second becomes a new person', () => { const w = new World(31); w.join('a', 'token-aaaa', { create: 'new' }); assert.ok(last(w.join('a2', 'token-aaaa', { fresh: true }), 'token')); w.join('a3', 'token-aaaa'); assert.ok(last(w.phones.a, 'moved'), 'but a reload simply moves'); });
