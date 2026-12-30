import test from 'node:test';
import assert from 'node:assert/strict';
import { Room, GRACE, VERSION, NUDGE_EVERY, SEAT_KEPT, SEAT_LENT, RELEASE } from '../../src/room.js';
import { GROUP, roomOf } from '../../public/js/group.js';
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
  hand(max = 4000) { for (let g = 0; g < max; g++) { const t = this.room.d.table; if (!this.room.playing || t.phase === 'over' || this.room.paused) return; let moved = false; for (const p of Object.values(this.phones)) { const v = p.room?.v, a = v && v.ask && !p.room.seats[p.room.me]?.rest && this.room.seatOf(p.cid) !== null && standIn(v); if (a) { this.say(p.cid, { k: 'act', q: v.q, a }); moved = true; } } this.pass(moved ? 50 : 700); } throw new Error('the hand never ended'); }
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
test('a new table starts with the agreed settings: no flowers, cap 10, 包牌 on, one round, no clock, easy computers', () => { const w = new World(); w.join('a', 'token-aaaa', { create: 'new' }); assert.deepEqual(w.phones.a.room.set, { cap: 10, flowers: false, bao: true, rounds: 1, clock: 0, level: 'easy' }); });
test('the lobby: swapping seats, host only settings, removing someone', () => {
  const w = new World(); w.join('a', 'token-aaaa', { create: 'new' }); w.join('b', 'token-bbbb');
  w.say('b', { k: 'sit', seat: 3 }); assert.equal(w.phones.b.room.me, 3); w.say('b', { k: 'sit', seat: 0 }); assert.equal(w.phones.b.room.me, 0); assert.equal(w.phones.a.room.me, 3); assert.equal(w.phones.a.room.host, 3);
  w.say('b', { k: 'set', set: { cap: 13 } }); assert.equal(w.room.d.set.cap, 10); w.say('a', { k: 'set', set: { cap: 13, flowers: true, rounds: 4, clock: 20, bao: false, level: 'strong' } }); assert.deepEqual(w.room.d.set, { cap: 13, flowers: true, bao: false, rounds: 4, clock: 20, level: 'strong' });
  w.say('a', { k: 'set', set: { cap: 99, rounds: 'x', clock: -1, level: 'expert' } }); assert.equal(w.room.d.set.cap, 13); assert.equal(w.room.d.set.level, 'strong');
  w.say('b', { k: 'start' }); assert.equal(w.room.d.phase, 'lobby', 'only the host starts'); w.say('b', { k: 'away' }); w.say('a', { k: 'start' }); assert.equal(w.room.d.phase, 'lobby', 'not while someone is away'); w.say('b', { k: 'back' }); w.join('c', 'token-cccc');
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
test('one person with three stand-ins can finish a match', () => { const w = new World(29); w.join('a', 'token-aaaa', { create: 'new' }); w.say('a', { k: 'start' }); for (let g = 0; g < 60 && w.room.d.phase === 'play'; g++) { w.hand(); w.say('a', { k: 'ready' }); } assert.equal(w.room.d.phase, 'end'); });
test('old, repeated and nonsense messages change nothing', () => {
  const w = new World(30); w.four(); const s = JSON.stringify(w.room.d.table), v = w.phones['abcd'[w.room.d.table.turn]].room.v;
  for (const raw of ['', 'x', '[]', 'null', '7', '{"k":"act"}', `{"k":"act","q":${v.q},"a":{"t":"throw","id":"0"}}`, `{"k":"act","q":${v.q - 1},"a":{"t":"throw","id":${v.drawn}}}`, `{"k":"act","q":${v.q},"a":{"t":"chow","pair":{"0":1}}}`, '{"k":"sit","seat":2}', '{"k":"start"}', '{"k":"__proto__"}', 'y'.repeat(5000)]) for (const c of 'abcd') w.room.message(c, raw, w.now += 200);
  assert.equal(JSON.stringify(w.room.d.table), s);
  const t = w.room.conns.get('a'); for (let i = 0; i < 500; i++) w.say('a', { k: 'nudge' }); assert.ok(t.tokens < 1, 'floods are dropped');
});
test('two windows of one phone: the second becomes a new person', () => { const w = new World(31); w.join('a', 'token-aaaa', { create: 'new' }); assert.ok(last(w.join('a2', 'token-aaaa', { fresh: true }), 'token')); w.join('a3', 'token-aaaa'); assert.ok(last(w.phones.a, 'moved'), 'but a reload simply moves'); });

// ---- a group's own table ----
const OURS = 'abcdefghij12'; class Ours extends World { make(data) { super.make(data); this.room.d.code = GROUP; } say(cid, m) { this.room.message(cid, JSON.stringify(m), this.now, m.family === OURS); } /* the server checks the key against the table's address */ come(cid, member, more = {}) { return this.join(cid, `token-${cid.repeat(4)}`, { create: true, family: OURS, member, ...more }); } }
test("a group's own table: the first person in opens it, the rest join, in any order and with no code", () => {
  const w = new Ours(40); w.come('c', 3); assert.equal(w.phones.c.room.host, w.phones.c.room.me); w.come('a', 1); w.come('d', 4); w.come('b', 2);
  assert.equal(w.phones.b.room.seats.filter(p => p?.here).length, 4); assert.equal(w.phones.b.room.code, GROUP); assert.equal(w.phones.b.room.rec, true); assert.ok(!JSON.stringify(w.phones.b.log).includes(OURS), 'the key is never sent back');
  assert.deepEqual(w.room.peek(w.now).people.map(p => p.m).sort(), [1, 2, 3, 4]); w.say('c', { k: 'start' }); assert.equal(w.room.d.phase, 'play'); assert.equal(w.room.peek(w.now).phase, 'play');
  assert.deepEqual(last(w.come('e', 5), 'full').lost, []);
});
test("a group's own table: nobody gets in without the group's key", () => { const w = new Ours(41); assert.ok(last(w.join('x', 'token-xxxx', { create: true }), 'none')); assert.ok(last(w.join('y', 'token-yyyy', { create: 'new' }), 'none')); assert.equal(w.room.empty, true); });
test("a group's own table: coming back finds the same seat, on the same phone or another", () => {
  const w = new Ours(42); w.come('a', 1); w.come('b', 2); w.room.close('b', w.now); w.pass(5000); assert.equal(w.come('b', 2).room.me, 1); w.room.close('b', w.now); w.pass(5000);
  assert.equal(w.join('z', 'token-zzzz', { create: true, family: OURS, member: 2 }).room.me, 1); assert.equal(w.room.d.seats.filter(Boolean).length, 2);
});
test("a group's own table: old scores and empty seats clear themselves, but never under someone who is there", () => {
  const w = new Ours(43); w.come('a', 1); w.come('b', 2); w.come('c', 3); w.come('d', 4); w.say('a', { k: 'start' }); w.say('a', { k: 'end' }); assert.equal(w.room.d.phase, 'end');
  assert.ok(last(w.come('e', 5), 'full'), 'the others are still reading the scores'); for (const c of ['a', 'b', 'c', 'd']) w.room.close(c, w.now);
  w.come('e', 5); assert.equal(w.phones.e.room.phase, 'lobby'); assert.equal(w.phones.e.room.seats.filter(Boolean).length, 1);
  w.come('a', 1); w.room.close('a', w.now); w.pass(SEAT_KEPT - 1000); w.come('b', 2); assert.equal(w.phones.b.room.seats.filter(Boolean).length, 3, 'kept for a while'); w.pass(2000); w.come('c', 3); assert.equal(w.phones.c.room.seats.filter(Boolean).length, 3, 'a has gone, c is in');
  w.come('d', 4); w.room.close('b', w.now); w.pass(SEAT_LENT - 1000); assert.ok(last(w.come('f', 6), 'full')); w.pass(2000); assert.equal(w.come('f', 6).room.seats.filter(p => p?.here).length, 4, 'someone who is really there gets the empty seat');
  w.say('d', { k: 'away' }); w.pass(SEAT_KEPT * 2); assert.ok(last(w.come('g', 7), 'full')); w.say('d', { k: 'back' }); assert.equal(w.phones.d.room.seats[w.phones.d.room.me].here, true, 'a phone that is only hidden keeps its seat');
});
test("a match between people at a group's own table is kept for them until an hour has passed", () => { const w = new Ours(44); for (const [c, m] of [['a', 1], ['b', 2], ['c', 3], ['d', 4]]) w.come(c, m); w.say('a', { k: 'start' }); const hand = JSON.stringify(w.phones.b.room.v.seats[w.phones.b.room.me].hand); for (const c of ['a', 'b', 'c', 'd']) w.room.close(c, w.now); w.pass(RELEASE - 1000); w.come('b', 2); assert.equal(JSON.stringify(w.phones.b.room.v.seats[w.phones.b.room.me].hand), hand); });
test("the address of a group's table is steady and does not give the key away", async () => { const a = await roomOf(OURS); assert.match(a, /^[0-9a-f]{24}$/); assert.equal(a, await roomOf(OURS)); assert.notEqual(a, await roomOf('abcdefghij13')); assert.ok(!a.includes(OURS)); });

// ---- letting a table go ----
const quitters = (w, l) => { for (const c of l) w.room.close(c, w.now); };
test('everyone offline for an hour: the table is let go, in the middle of a hand, between hands, in the waiting room and on the final scores', () => {
  for (const stage of ['hand', 'between', 'lobby', 'end']) {
    const w = new World(50); w.four(); if (stage === 'between') w.hand(); if (stage === 'end') w.say('a', { k: 'end' }); if (stage === 'lobby') { w.say('a', { k: 'end' }); w.say('a', { k: 'again' }); }
    quitters(w, 'abc'); w.pass(RELEASE * 3); w.room.tick(w.now); assert.equal(w.room.empty, false, `${stage}: one phone still here keeps the table`);
    w.room.close('d', w.now); assert.equal(w.room.releaseAt, w.now + RELEASE, 'counted from the last one to go'); w.pass(RELEASE - 1); w.room.tick(w.now); assert.equal(w.room.empty, false, `${stage}: not before the hour`);
    w.now += 1; w.room.tick(w.now); assert.equal(w.room.empty, true, stage); assert.equal(w.room.d.phase, 'lobby'); assert.equal(w.room.d.table, null); assert.equal(w.room.releaseAt, null);
    assert.ok(last(w.join('a2', 'token-aaaa', { create: true, late: true }), 'none'), 'a phone waking up later goes to the front page'); assert.equal(w.room.empty, true);
    assert.equal(w.join('z', 'token-zzzz', { create: true }).room.phase, 'lobby', 'and the code can be used again');
  }
});
test('one person back within the hour starts it afresh', () => { const w = new World(51); w.four(); quitters(w, 'abcd'); w.pass(RELEASE - 5000); w.join('b2', 'token-bbbb'); assert.equal(w.phones.b2.room.phase, 'play'); w.room.close('b2', w.now); w.pass(RELEASE - 5000); w.room.tick(w.now); assert.equal(w.room.playing, true); w.pass(5000); w.room.tick(w.now); assert.equal(w.room.empty, true); });
test('the hour goes on counting while the server sleeps or restarts, and a restart alone sends nobody home', () => {
  const w = new World(52); w.four(); quitters(w, 'abcd'); w.pass(GRACE + 10); for (let i = 0; i < 5; i++) { w.now += RELEASE / 6; w.make(JSON.parse(JSON.stringify(w.room.data()))); } w.room.tick(w.now); assert.equal(w.room.playing, true); w.now += RELEASE / 6; w.make(JSON.parse(JSON.stringify(w.room.data()))); w.room.tick(w.now); assert.equal(w.room.empty, true);
  const v = new World(53); v.four(); v.now += RELEASE * 5; v.make(JSON.parse(JSON.stringify(v.room.data()))); v.room.tick(v.now); assert.equal(v.room.playing, true, 'they were here until the restart'); assert.equal(v.join('a', 'token-aaaa').room.phase, 'play');
});
test('leaving and coming back are both saved', () => { const w = new World(54); w.join('a', 'token-aaaa', { create: 'new' }); w.room.dirty = false; w.room.close('a', w.now); assert.equal(w.room.dirty, true); w.room.dirty = false; w.join('a', 'token-aaaa'); assert.equal(w.room.dirty, true); assert.equal(w.room.d.seats[0].gone, null); });
test('a phone that is only hidden, with its line still open, is told when the table has gone', () => { const w = new World(55); w.join('a', 'token-aaaa', { create: 'new' }); w.say('a', { k: 'away' }); w.pass(RELEASE); w.say('a', { k: 'back' }); assert.ok(last(w.phones.a, 'none')); assert.equal(w.room.empty, true); });
test('a match that was let go is recorded as unfinished with its finished hands, and put away with the one that was cut short', () => {
  const w = new Ours(56); for (const [c, m] of [['a', 1], ['b', 2], ['c', 3], ['d', 4]]) w.come(c, m); w.say('a', { k: 'start' }); w.hand(); for (const c of 'abcd') w.say(c, { k: 'ready' }); quitters(w, 'abcd'); w.pass(RELEASE); w.room.tick(w.now);
  assert.deepEqual(w.room.d.out.map(e => e.k), ['start', 'hand', 'end', 'save']); assert.ok(w.room.d.out[1].basic.result); assert.equal(w.room.d.out[2].finished, false); assert.equal(w.room.d.out[3].data.table.hand, 2); assert.ok(w.room.d.out.every(e => e.f === OURS)); assert.equal(w.room.d.match, null);
});
test("a friend with the pass from the QR code: in for this sitting only, never as one of the group, and never with its key", () => {
  const w = new Ours(61), guest = (cid, pass, more = {}) => w.join(cid, `token-${cid.repeat(4)}`, { pass, ...more }); assert.ok(last(guest('x', 'aaaaaaaa', { create: true }), 'none'), 'nobody has opened the table');
  w.come('a', 1); const pass = w.phones.a.room.pass; assert.match(pass, /^[a-z0-9]{8}$/); for (const bad of [undefined, null, '', 'aaaaaaaa', 7]) assert.ok(last(guest('x', bad, { create: true }), 'none'));
  guest('g', pass, { member: 2, family: 'zzzzzzzzzz99' }); assert.equal(w.phones.g.room.me, 1); assert.equal(w.room.d.seats[1].m, null, 'a number they claim counts for nothing'); assert.equal(w.room.d.family, OURS); assert.ok(!JSON.stringify(w.phones.g.log).includes(OURS));
  w.come('b', 2); assert.equal(w.phones.b.room.seats.filter(Boolean).length, 3); w.room.close('g', w.now); w.pass(5000); assert.equal(guest('g', undefined).room.me, 1, 'back in their own seat');
  for (const c of 'gab') w.say(c, { k: 'leave' }); assert.equal(w.room.empty, true); assert.ok(last(guest('g', pass, { create: true }), 'none'), 'the next sitting has another pass'); w.come('a', 1); assert.notEqual(w.phones.a.room.pass, pass); assert.ok(last(guest('g', pass), 'none')); assert.equal(w.join('q', 'token-qqqq', { create: true, family: 'zzzzzzzzzz99', member: 1 }).room, null, 'another family is no family here');
});
test('tables with a code have no pass, and need none', () => { const w = new World(62); w.join('a', 'token-aaaa', { create: 'new' }); assert.ok(!('pass' in w.phones.a.room)); });
test('J Games Library sees an empty table as soon as the hour is up, and looking changes nothing', () => {
  const w = new Ours(63), EMPTY = { phase: 'lobby', people: [], seated: [] }; assert.deepEqual(w.room.peek(w.now), EMPTY); for (const [c, m] of [['a', 1], ['b', 2], ['c', 3], ['d', 4]]) w.come(c, m); w.say('a', { k: 'start' }); quitters(w, 'abcd');
  w.pass(RELEASE - 1); assert.deepEqual(w.room.peek(w.now), { phase: 'play', people: [], seated: [1, 2, 3, 4] }, 'until then their seats are kept'); const before = JSON.stringify(w.room.data()); w.now += 1; assert.deepEqual(w.room.peek(w.now), EMPTY, 'before anything has cleared it'); assert.equal(JSON.stringify(w.room.data()), before);
  w.room.tick(w.now); assert.deepEqual(w.room.peek(w.now), EMPTY); assert.equal(w.come('b', 2).room.phase, 'lobby'); assert.deepEqual(w.room.peek(w.now), { phase: 'lobby', people: [{ m: 2, name: 'B' }], seated: [2] });
});

// ---- computers that fill in for people ----
const solo = (seed, n = 1, set = {}) => { const w = new World(seed); w.join('a', 'token-aaaa', { create: 'new' }); for (const c of 'bcd'.slice(0, n - 1)) w.join(c, `token-${c.repeat(4)}`); w.say('a', { k: 'set', set }); w.say('a', { k: 'start' }); return w; };
const rests = w => w.room.d.seats.map(p => p.rest ?? null), bots = w => w.room.d.seats.filter(p => p?.bot).length, res = (w, name) => w.room.results(true).find(e => e.name === name);
const whole = w => { for (let g = 0; g < 80 && w.room.d.phase === 'play'; g++) { w.hand(); for (const c of Object.keys(w.phones)) if (w.room.seatOf(c) !== null) w.say(c, { k: 'ready' }); } };
test('a match starts with one, two or three people; computers take the empty seats, at either level, and are gone when it is over', () => {
  for (const [seed, n, level] of [[70, 1, 'easy'], [71, 2, 'strong'], [72, 3, 'easy']]) { const w = solo(seed, n, { level }); assert.equal(w.room.playing, true); assert.equal(bots(w), 4 - n); assert.equal(new Set(w.room.d.seats.filter(p => p.bot).map(p => p.bot)).size, 4 - n, 'each has its own name'); whole(w); assert.equal(w.room.d.phase, 'end'); assert.equal(w.phones.a.room.results.length, n); w.say('a', { k: 'again' }); assert.equal(w.room.d.seats.filter(Boolean).length, n); assert.equal(bots(w), 0); }
});
test('someone who joins takes a computer\'s seat at once, with its tiles, in the middle of a hand', () => {
  const w = solo(73, 3); w.pass(3000); const i = w.room.d.seats.findIndex(p => p.bot), tiles = JSON.stringify(w.room.d.table.hands[i]), d = w.join('d', 'token-dddd'); assert.equal(d.room.me, i); assert.equal(JSON.stringify(d.room.v.seats[i].hand), tiles); assert.equal(bots(w), 0); assert.ok(last(w.join('e', 'token-eeee'), 'full'), 'four people: full'); assert.deepEqual(last(w.phones.e, 'full').lost, []);
});
test('with more than one computer, the newcomer is asked which seat, and then sits there', () => {
  const w = solo(74); const p = last(w.join('b', 'token-bbbb'), 'pick'); assert.deepEqual(p.free.map(f => f.seat), [1, 2, 3]); assert.deepEqual(p.free.map(f => f.score), [2000, 2000, 2000]); assert.equal(p.lost.length, 0); assert.ok(!JSON.stringify(p).includes('hand')); assert.equal(bots(w), 3);
  assert.equal(w.join('b', 'token-bbbb', { sit: 2 }).room.me, 2); assert.equal(bots(w), 2); assert.ok(last(w.join('c', 'token-cccc', { sit: 2 }), 'pick'), 'taken in the meantime: asked again'); assert.ok(last(w.join('c', 'token-cccc', { sit: 'x' }), 'pick')); assert.equal(w.join('c', 'token-cccc', { sit: 3 }).room.me, 3);
});
test('the newcomer decides at once if the computer was about to', () => { for (let seed = 75; seed < 95; seed++) { const w = solo(seed); for (let g = 0; g < 200 && !(w.room.d.table.phase === 'turn' && w.room.d.seats[w.room.d.table.turn].bot); g++) try { w.hand(1); } catch {} const t = w.room.d.table; if (t.phase !== 'turn' || !w.room.d.seats[t.turn].bot) continue; const i = t.turn, q = t.q; w.join('b', 'token-bbbb', { sit: i }); w.pass(60000); assert.equal(t.q, q, 'no computer moves for them'); assert.ok(w.phones.b.room.v.ask.throw); w.say('b', { k: 'act', q, a: { t: 'throw', id: t.drawn } }); assert.ok(t.q > q); return; } assert.fail('never a computer\'s turn'); });
test('leaving in the middle of a match: a computer carries on, the points stay where they were, and the table does not stop', () => {
  const w = solo(76, 2); for (let g = 0; g < 20 && w.room.d.table.scores[1] === 2000; g++) { w.hand(); for (const c of 'ab') w.say(c, { k: 'ready' }); } const had = w.room.d.table.scores[1] - 2000; assert.notEqual(had, 0); const tiles = JSON.stringify(w.room.d.table.hands[1]);
  w.say('b', { k: 'leave' }); assert.ok(w.room.d.seats[1].bot); assert.equal(w.room.paused, false); assert.equal(JSON.stringify(w.room.d.table.hands[1]), tiles); whole(w); assert.equal(w.room.d.phase, 'end'); assert.equal(res(w, 'B').pts, had); assert.equal(res(w, 'B').stayed, false); assert.equal(res(w, 'A').pts, w.room.d.table.scores[0] - 2000);
});
test('the host leaves: the next person is host. Coming back after leaving: the old seat again if a computer has it, otherwise a choice', () => {
  const w = solo(77, 2); w.say('a', { k: 'leave' }); assert.equal(w.phones.b.room.host, 1); assert.equal(w.join('a', 'token-aaaa').room.me, 0, 'straight back'); assert.equal(w.phones.b.room.host, 1, 'but no longer host'); w.say('a', { k: 'leave' }); w.join('c', 'token-cccc', { sit: 0 }); assert.deepEqual(last(w.join('a', 'token-aaaa'), 'pick').free.map(f => f.seat), [2, 3]);
});
test('the last person leaves for good: the match ends, and computers never play among themselves', () => { const w = solo(78, 2); w.say('b', { k: 'leave' }); w.say('a', { k: 'leave' }); assert.equal(w.room.empty, true); assert.equal(w.room.d.phase, 'lobby'); assert.ok(w.room.d.seats.every(p => !p)); });
test('a break: a computer plays, the person can only watch until they say they are back, and gets the tiles as they are', () => {
  const w = solo(79, 2, { level: 'strong' }); w.say('b', { k: 'rest' }); assert.equal(w.phones.a.room.seats[1].rest, 'self'); let n = 0; for (let g = 0; g < 400 && w.room.d.phase === 'play' && w.room.d.table.hand < 3; g++) { try { w.hand(3); } catch {} w.say('a', { k: 'ready' }); const v = w.phones.b.room.v; if (v.ask) { n++; const q = w.room.d.table.q; w.say('b', { k: 'act', q, a: standIn(v) }); assert.equal(w.room.d.table.q, q, 'their taps do nothing'); } }
  assert.ok(n > 0); assert.ok(w.room.d.table.hand >= 3, 'the table went on, also between hands'); w.say('b', { k: 'away' }); w.pass(GRACE + 10); assert.equal(w.room.paused, false, 'locking the phone on a break stops nobody'); w.say('b', { k: 'back' }); assert.equal(rests(w)[1], 'self', 'looking at the table is not coming back'); w.say('b', { k: 'rest', on: false }); assert.equal(rests(w)[1], null); assert.equal(w.phones.b.room.me, 1); w.pass(60000); const t = w.room.d.table; if (t.phase !== 'over') { const waits = t.phase === 'turn' ? [t.turn] : Object.keys(t.claim.offers).map(Number); assert.ok(waits.some(p => p < 2), 'now the table waits for people'); }
});
test('when every person is on a break the table waits for them, in the middle of a hand and between hands', () => {
  const w = solo(80); w.say('a', { k: 'rest' }); assert.equal(w.room.paused, true); const s = JSON.stringify(w.room.d.table); w.pass(600000); assert.equal(JSON.stringify(w.room.d.table), s); w.say('a', { k: 'rest', on: false }); assert.equal(w.room.paused, false); w.hand(); assert.equal(w.room.d.table.phase, 'over');
  w.say('a', { k: 'rest' }); w.pass(60000); assert.equal(w.room.d.table.phase, 'over'); assert.equal(w.room.d.table.hand, 1); w.say('a', { k: 'rest', on: false }); assert.equal(w.room.d.table.hand, 1, 'they still see the result'); w.say('a', { k: 'ready' }); assert.equal(w.room.d.table.hand, 2);
});
test('a dropped phone: the table waits until the host lets a computer play, and the seat is theirs again the moment they are back', () => {
  const w = solo(81, 3); w.room.close('c', w.now); w.pass(GRACE + 10); assert.equal(w.room.paused, true); w.pass(600000); assert.equal(w.room.paused, true, 'by itself it waits'); w.say('b', { k: 'cover', seat: 2 }); assert.equal(w.room.paused, true, 'only the host decides'); w.say('a', { k: 'cover', seat: 1 }); assert.equal(rests(w)[1], null, 'nobody is replaced who is here'); w.say('a', { k: 'cover', seat: 2 }); assert.equal(w.room.paused, false); assert.equal(rests(w)[2], 'host'); w.pass(5000);
  assert.equal(w.join('c2', 'token-cccc').room.me, 2); assert.equal(rests(w)[2], null); w.room.close('a', w.now); w.pass(GRACE + 10); assert.equal(w.phones.b.room.host, 1, 'the host dropped: the next person decides'); w.say('b', { k: 'cover', seat: 0 }); assert.equal(w.room.paused, false); assert.equal(w.join('a', 'token-aaaa').room.host, 0); assert.equal(rests(w)[0], null);
});
test('dropping between hands: the host can cover then too, and the next hand starts', () => { const w = solo(82, 2); w.hand(); w.say('a', { k: 'ready' }); w.room.close('b', w.now); w.pass(GRACE + 10); assert.equal(w.room.d.table.hand, 1); w.say('a', { k: 'cover', seat: 1 }); assert.equal(w.room.d.table.hand, 2); });
test('a friend whose phone dropped can say which seat was theirs, next to the computers\' seats', () => { const w = solo(83, 2); w.room.close('b', w.now); w.pass(GRACE + 10); const p = last(w.join('x', 'token-xxxx'), 'pick'); assert.deepEqual(p.lost, [{ seat: 1, name: 'B' }]); assert.deepEqual(p.free.map(f => f.seat), [2, 3]); assert.equal(w.join('x', 'token-xxxx', { take: 1 }).room.me, 1); assert.equal(w.room.d.people.length, 2); assert.equal(res(w, 'B').seat, 1); });
test('joining late starts from zero, and places go only to those who played half the hands; whoever left comes last', () => {
  const w = solo(84), d = w.room.d, set = l => { d.hands = 8; d.people = l.map(([name, won, played, stayed], i) => ({ m: null, name, token: name, won, played, seat: stayed ? i : null, last: i, base: d.table.scores[i], left: !stayed })); return w.room.results(true).map(e => [e.name, e.pts, e.place]); };
  assert.deepEqual(set([['A', 40, 8, true], ['B', 90, 5, false], ['C', -10, 4, true], ['D', 200, 3, true]]), [['A', 40, 1], ['B', 90, 3], ['C', -10, 2], ['D', 200, null]]); assert.deepEqual(set([['A', 40, 8, true], ['B', 40, 8, true], ['C', -80, 8, true]]).map(e => e[2]), [1, 1, 3], 'equal points share a place'); assert.deepEqual(set([['A', 40, 8, true], ['B', 90, 1, true]]).map(e => e[2]), [null, null], 'nobody is first of one'); assert.ok(w.room.results(false).every(e => e.place === null), 'an unfinished match has no places');
  const x = solo(85); for (let g = 0; g < 30 && x.room.d.table.scores[1] === 2000; g++) { x.hand(); x.say('a', { k: 'ready' }); } const before = x.room.d.table.scores[1]; assert.notEqual(before, 2000); x.join('b', 'token-bbbb', { sit: 1 }); assert.equal(res(x, 'B').pts, 0); whole(x); assert.equal(res(x, 'B').pts, x.room.d.table.scores[1] - before);
});
test('whole matches while people come, go, rest, drop and return: nothing sticks, and a separate ledger agrees on everyone\'s points', () => {
  let matches = 0, moves = {}; for (let seed = 900; seed < 924; seed++) {
    const w = new World(seed), R = w.room, ledger = {}, names = 'abcdef', rnd = n => Math.floor(w.rnd() * n), seat = c => R.seatOf(c); let hand = 0; w.join('a', 'token-aaaa', { create: 'new' }); w.say('a', { k: 'set', set: { level: seed % 2 ? 'strong' : 'easy', clock: seed % 5 ? 0 : 20 } }); w.say('a', { k: 'start' });
    const holder = i => { const p = R.d.seats[i]; return p && !p.bot ? p.token.at(-1) : null; }, did = k => { moves[k] = (moves[k] || 0) + 1; }; let idle = 0;
    for (let g = 0; g < 6000 && R.d.phase === 'play'; g++) {
      const c = names[rnd(6)], i = seat(c), k = rnd(60), here = i !== null, inside = R.d.seats.findIndex(p => p?.token === `token-${c.repeat(4)}`), q0 = R.d.table.q;
      if (!here && inside < 0 && k < 4) { const free = R.d.seats.map((p, j) => p?.bot ? j : -1).filter(j => j >= 0); w.join(c, `token-${c.repeat(4)}`, free.length ? { sit: free[rnd(free.length)] } : {}); did(free.length ? 'joins' : 'told it is full'); }
      else if (!here && inside >= 0 && k < 12) { w.join(c, `token-${c.repeat(4)}`); did('returns'); }
      else if (here && k === 0 && R.d.seats.filter(p => p && !p.bot).length > 1) { w.say(c, { k: 'leave' }); did('leaves'); } else if (here && k === 1) { w.say(c, { k: 'rest' }); did('rests'); } else if (here && k < 6 && R.d.seats[i].rest) { w.say(c, { k: 'rest', on: false }); did('ends the break'); }
      else if (here && k === 7) { R.close(c, w.now); w.pass(GRACE + 5); did('drops'); } else if (here && k < 11) { const l = R.d.seats.findIndex(p => p.lost && !p.rest); if (l >= 0) { w.say(c, { k: 'cover', seat: l }); did('covers'); } }
      if (R.d.phase !== 'play') break; for (const x of names) { const s = seat(x), v = w.phones[x]?.room?.v; if (s !== null && v?.ask && !R.d.seats[s].rest && !R.paused) w.say(x, { k: 'act', q: v.q, a: standIn(v) }); } w.pass(400);
      const t = R.d.table; if (t.phase === 'over' && t.hand !== hand) { hand = t.hand; for (let j = 0; j < 4; j++) { const h = holder(j) ?? 'cpu'; ledger[h] = (ledger[h] || 0) + t.result.pay[j]; } for (const e of R.results(true)) assert.equal(e.pts, ledger[e.name.toLowerCase()] || 0, `seed ${seed}, hand ${hand}, ${e.name}`); assert.equal(t.scores.reduce((a, b) => a + b, 0), 8000); }
      if (t.phase === 'over') for (const x of names) if (seat(x) !== null) w.say(x, { k: 'ready' }); idle = t.q === q0 ? idle + 1 : 0; assert.ok(idle < 1500, `seed ${seed} stuck: ${JSON.stringify(R.d.seats)}`);
    }
    matches += R.d.phase === 'end' ? 1 : 0;
  }
  assert.ok(matches > 15, `${matches} finished`); for (const k of ['joins', 'told it is full', 'returns', 'leaves', 'rests', 'ends the break', 'drops', 'covers']) assert.ok(moves[k] > 10, k);
});
test('the computers\' decisions are marked in the record, and a hand still replays', () => { const w = new Ours(98); w.come('a', 1, { coach: true }); w.come('b', 2); w.say('a', { k: 'start' }); w.pass(100); w.say('b', { k: 'rest' }); w.hand(); const h = w.room.d.out.find(e => e.k === 'hand'); assert.deepEqual(h.basic.who, [0, 1, -1, -1]); assert.ok(h.basic.cpu[1] > 0 && h.basic.cpu[2] > 0 && h.basic.cpu[0] === 0); assert.ok(h.full.log.every(e => (e[4] === 2) === (e[0] !== 0))); assert.ok(h.full.log.every(e => e[0] === 0 || e[3] === null), 'no thinking time for anyone else'); });
test('a server restart keeps breaks, covers, computers and points as they were', () => {
  const w = solo(99, 3); w.say('b', { k: 'rest' }); w.room.close('c', w.now); w.pass(GRACE + 10); w.say('a', { k: 'cover', seat: 2 }); w.pass(9000); const was = JSON.stringify([rests(w), w.room.d.seats.map(p => p.bot), w.room.results(true)]);
  w.make(JSON.parse(JSON.stringify(w.room.data()))); w.join('a', 'token-aaaa'); w.join('b', 'token-bbbb'); assert.equal(JSON.stringify([rests(w), w.room.d.seats.map(p => p.bot), w.room.results(true)]), was); assert.equal(w.room.paused, false); w.join('c', 'token-cccc'); assert.deepEqual(rests(w), [null, 'self', null, null]);
});
test('a match begun before this version goes on, and its people keep their points', () => { const w = new World(100); w.four(); w.hand(); for (const c of 'abcd') w.say(c, { k: 'ready' }); const d = JSON.parse(JSON.stringify(w.room.data())); for (const k of ['people', 'hands', 'did']) delete d[k]; delete d.set.level; w.make(d); for (const c of 'abcd') w.join(c, `token-${c.repeat(4)}`); assert.equal(w.room.d.people.length, 4); whole(w); assert.equal(w.room.d.phase, 'end'); assert.deepEqual(w.room.results(true).map(e => e.pts), w.room.d.table.scores.map(n => n - 2000)); assert.ok(w.room.results(true).every(e => e.place)); });
