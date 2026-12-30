import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { Room, GRACE, VERSION } from '../../src/room.js';
import { Family } from '../../src/family.js';
import { replay, beginHand, note, endHand, RECORD } from '../../src/record.js';
import { newMatch, act, advance, nextHand, options, view } from '../../src/table.js';
import { PAY } from '../../public/js/rules.js';
import { standIn } from '../../src/standin.js';

// Cloudflare's sql.exec, made from Node's SQLite
const store = () => { const db = new DatabaseSync(':memory:'), one = q => Object.values(db.prepare(q).get())[0]; return { get databaseSize() { return one('PRAGMA page_count') * one('PRAGMA page_size'); }, exec(q, ...a) { const s = db.prepare(q), rows = /^\s*SELECT/i.test(q) ? s.all(...a) : (s.run(...a), []); return { toArray: () => rows.map(r => ({ ...r })) }; } }; };
const FAM = 'testfamily01', NAMES = ['芳姨', '阿傑', '波叔', '玲姐'];
class World {
  constructor(seed = 1) { this.now = 5000; this.seed = seed; this.got = {}; this.sent = []; this.room = new Room({ code: 'TEST', now: this.now, random: () => (this.seed = this.seed * 16807 % 2147483647) / 2147483647, send: (c, m) => { this.sent.push(JSON.stringify(m)); if (m.k === 'room') this.got[c] = m; else this.last = { c, ...m }; } }); }
  say(c, m) { this.room.message(c, JSON.stringify(m), this.now); }
  join(c, i, more = {}) { this.say(c, { k: 'join', v: VERSION, token: `token-${c}${c}${c}${c}`, name: NAMES[i], family: FAM, member: i + 1, coach: true, ...more }); }
  pass(ms) { const end = this.now + ms; for (;;) { const at = this.room.wakeAt; if (at === null || at > end) break; this.now = Math.max(this.now, at); this.room.tick(this.now); } this.now = end; }
  four(set = {}) { [...'abcd'].forEach((c, i) => this.join(c, i, i ? {} : { create: 'new' })); this.say('a', { k: 'set', set }); this.say('a', { k: 'start' }); }
  hand() { for (let g = 0; g < 5000 && this.room.playing && this.room.d.table.phase !== 'over'; g++) { let moved = false; for (const c of Object.keys(this.got)) { const v = this.got[c].v, a = v?.ask && standIn(v); if (a) { this.now += 1300; this.say(c, { k: 'act', q: v.q, a }); moved = true; } } this.pass(moved ? 50 : 700); } }
  match() { while (this.room.d.phase === 'play') { this.hand(); for (const c of Object.keys(this.got)) this.say(c, { k: 'ready' }); } }
}
const same = (rec, set) => { const t = replay(rec, set); assert.deepEqual(t.scores, rec.after); if (rec.result.draw) return assert.ok(t.result.draw); assert.equal(t.result.winner, rec.result.winner); assert.equal(t.result.id, rec.result.id); assert.deepEqual(t.result.lines, rec.result.lines); assert.deepEqual(t.result.pay, rec.result.pay); assert.deepEqual(t.hands[t.result.winner], rec.result.hand); };

test('every hand of whole matches is recorded and replays to the same result', () => {
  let hands = 0, bytes = 0, passes = 0;
  for (const [seed, set] of [[3, {}], [4, { flowers: true, cap: 13 }], [5, { cap: 3 }], [6, { rounds: 4 }], [7, { bao: false, flowers: true }]]) {
    const w = new World(seed), f = new Family(store()); f.create(NAMES); w.four(set); w.match(); const out = w.room.d.out; assert.ok(f.keep(JSON.parse(JSON.stringify(out)))); f.keep(out.slice(0, 5)); // sent twice: no harm
    const [m] = f.matches(), full = f.match(m.id); assert.equal(f.matches().length, 1); assert.equal(m.counts, true); assert.equal(m.hands, w.room.d.table.hand); assert.deepEqual(m.scores, w.room.d.table.scores); assert.deepEqual(m.seats.map(s => s.m), [1, 2, 3, 4]);
    full.list.forEach((b, i) => { const r = b.full; assert.deepEqual(b.result, r.result); assert.deepEqual(b.after, r.after); assert.equal(r.n, i + 1); same(r, m.rules); hands++; bytes += JSON.stringify(r).length; passes += r.log.filter(e => e[1] === 'x').length; assert.ok(r.log.every(e => e[3] !== null && e[3] >= 0)); if (i) assert.deepEqual(r.before, full.list[i - 1].after); });
  }
  assert.ok(passes > 50, 'claims not taken are kept'); console.log('hands', hands, 'average bytes', Math.round(bytes / hands));
});
test('a replay can show what one player could see at each decision', () => {
  const w = new World(8); w.four(); w.hand(); const r = w.room.d.out.find(e => e.k === 'hand').full, set = w.room.d.table.set; let n = 0;
  replay(r, set, (t, e) => { if (!e) return; const v = view(t, e[0]); assert.ok(v.ask, 'they were being asked'); assert.ok(options(t, e[0])); for (let q = 0; q < 4; q++) if (q !== e[0]) assert.equal(v.seats[q].hand, null); n++; }); assert.equal(n, r.log.length);
});
test('nothing of the record or the family key ever reaches a phone', () => { const w = new World(9); w.four(); w.hand(); const all = w.sent.join(''); assert.ok(!all.includes(FAM) && !all.includes('"wall"') && !all.includes('"log"') && !all.includes('token-')); assert.equal(w.got.a.rec, true); });
test('a table without a family is not recorded', () => { const w = new World(10); [...'abcd'].forEach((c, i) => w.join(c, i, { family: undefined, member: undefined, ...(i ? {} : { create: 'new' }) })); w.say('a', { k: 'start' }); w.hand(); assert.equal(w.room.d.out.length, 0); assert.equal(w.got.a.rec, false); });
test('solo play is kept but does not count; a match the host ended early counts without places', () => {
  const f = new Family(store()); f.create(NAMES);
  const w = new World(11); w.join('a', 0, { create: 'new' }); w.say('a', { k: 'start' }); w.match(); f.keep(w.room.d.out); let [m] = f.matches(); assert.equal(m.finished, true); assert.equal(m.people, 1); assert.equal(m.counts, false); f.match(m.id).list.forEach(b => same(b.full, m.rules));
  const x = new World(12); x.now = 9e6; x.four(); x.hand(); for (const c of 'abcd') x.say(c, { k: 'ready' }); x.pass(3000); x.say('a', { k: 'end' }); f.keep(x.room.d.out); [m] = f.matches(); assert.equal(m.finished, false); assert.equal(m.counts, true); assert.equal(m.saved, null); assert.ok(m.results.every(p => p.place === null)); assert.equal(m.hands, 2); assert.equal(f.match(m.id).list[1].result, null);
});
test('time spent waiting for a dropped phone is not counted as thinking', () => {
  const w = new World(13); w.four(); const c = 'abcd'[w.room.d.table.turn], other = 'abcd'[(w.room.d.table.turn + 1) % 4]; w.now += 2000; w.room.close(other, w.now); w.pass(GRACE + 10); w.pass(600000); w.join(other, 'abcd'.indexOf(other)); w.now += 1000; const v = w.got[c].v; w.say(c, { k: 'act', q: v.q, a: standIn(v) }); const ds = w.room.d.hand.log[0][3]; assert.ok(ds > 25 && ds < 80, String(ds));
});
test('names: one seat each, and a new phone gets its owner\'s seat back', () => {
  const w = new World(14); w.join('a', 0, { create: 'new' }); w.join('b', 1); w.join('x', 1); assert.deepEqual([w.last.c, w.last.k, w.last.name], ['x', 'dup', '阿傑']); w.join('c', 2); w.join('d', 3); w.say('a', { k: 'start' }); w.room.close('b', w.now); w.pass(GRACE + 10); assert.equal(w.room.paused, true); w.join('n', 1); assert.equal(w.got.n.me, 1); assert.equal(w.room.paused, false);
  const y = new World(15); y.join('a', 0, { create: 'new' }); y.join('g', 1, { member: undefined, name: '客人' }); assert.equal(y.room.d.seats[1].m, null, 'guests may still type a name');
});
test('a family: made once, names cleaned, wrong key finds nothing, a typed name still finds its member', () => {
  const f = new Family(store()); assert.equal(f.names(), null); assert.equal(f.keep([{ k: 'end' }]), false); assert.equal(f.create([]), false); assert.equal(f.create([' 甲 ', '甲', '乙\u0000', '']), true); assert.deepEqual(f.names().map(n => n.name), ['甲', '乙']); assert.equal(f.create(['丙']), false);
  f.keep([{ k: 'start', match: { id: 'x1', at: 1, set: {}, seats: [{ m: null, name: '乙', bot: 0 }, { m: 99, name: '客', bot: 0 }, { m: null, name: '', bot: 1 }, { m: null, name: '', bot: 2 }] } }]); assert.deepEqual(f.matches()[0].seats.map(s => s.m), [2, null, null, null]);
});
test('a game that was already running when recording arrived carries on, unrecorded', () => { const w = new World(16); w.four(); const old = JSON.parse(JSON.stringify(w.room.data())); for (const k of ['family', 'match', 'hand', 'out', 'asked', 'stopped']) delete old[k]; w.room = new Room({ data: old, now: w.now, random: Math.random, send: (c, m) => { if (m.k === 'room') w.got[c] = m; } }); [...'abcd'].forEach((c, i) => w.join(c, i, { family: undefined, member: undefined })); w.hand(); assert.equal(w.room.d.table.phase, 'over'); assert.equal(w.room.d.out.length, 0); });
test('two tiers: by default only results are kept; one person turning coaching on keeps the moves, but only their own thinking time', () => {
  const off = { coach: false }, w = new World(17); [...'abcd'].forEach((c, i) => w.join(c, i, { ...off, ...(i ? {} : { create: 'new' }) })); w.say('a', { k: 'start' });
  assert.equal(w.room.d.hand.wall, undefined); assert.equal(w.room.d.hand.log, undefined, 'not even collected'); w.hand(); const [, h1] = w.room.d.out; assert.equal(h1.full, null); assert.ok(h1.basic.result && h1.basic.after && !JSON.stringify(h1).includes('wall'));
  w.say('b', { k: 'coach', on: true }); assert.equal(w.got.a.seats[1].coach, true); assert.equal(w.got.a.seats[0].coach, false); for (const c of 'abcd') w.say(c, { k: 'ready' }); w.hand(); const h2 = w.room.d.out.at(-1); same(h2.full, w.room.d.table.set); assert.deepEqual(h2.full.coach, [1]);
  assert.ok(h2.full.log.every(e => e[0] === 1 ? e[3] !== null : e[3] === null)); w.say('b', { k: 'coach', on: false }); for (const c of 'abcd') w.say(c, { k: 'ready' }); w.hand(); assert.equal(w.room.d.out.filter(e => e.k === 'hand').at(-1).full, null);
});
test('every phone is told whether this hand is being recorded, and by whom: a change counts from the next hand', () => {
  const w = new World(19), off = { coach: false }; [...'abcd'].forEach((c, i) => w.join(c, i, { ...off, ...(i ? {} : { create: 'new' }) })); assert.equal(w.got.a.live, null); assert.ok(w.got.a.seats.every(s => s.m)); w.say('a', { k: 'start' }); assert.equal(w.got.d.live, null);
  w.say('b', { k: 'coach', on: true }); assert.equal(w.got.d.live, null); assert.equal(w.got.d.seats[1].coach, true); w.hand(); for (const c of 'abcd') w.say(c, { k: 'ready' }); assert.deepEqual(w.got.d.live, [1]);
  w.say('b', { k: 'coach', on: false }); assert.deepEqual(w.got.d.live, [1], 'this hand is still being recorded'); w.hand(); assert.ok(w.room.d.out.at(-1).full); for (const c of 'abcd') w.say(c, { k: 'ready' }); assert.equal(w.got.d.live, null); w.hand(); assert.equal(w.room.d.out.at(-1).full, null);
});
test('the coaching setting belongs to the person, and guests have none', () => { const f = new Family(store()); assert.equal(f.setCoach(1, true), null); f.create(NAMES); assert.ok(f.names().every(n => n.coach === false)); assert.deepEqual(f.setCoach(2, true).map(n => n.coach), [false, true, false, false]); const w = new World(18); w.join('g', 0, { create: 'new', member: undefined }); w.say('g', { k: 'coach', on: true }); assert.ok(!w.room.d.seats[0].coach); });
test('moving to another device in the middle of a hand', () => { const w = new World(19); w.four(); w.pass(50); const hand = [...w.room.d.table.hands[1]]; w.join('t', 1); assert.equal(w.last.k, 'dup'); assert.equal(w.last.move, true); w.join('t', 1, { move: true }); assert.equal(w.got.t.me, 1); assert.deepEqual(w.got.t.v.seats[1].hand, hand); assert.equal(w.room.paused, false); assert.equal(w.last.k, 'moved'); assert.equal(w.last.c, 'b'); });
test("names from J Games Library: added with the same numbers, never renamed or removed, and matches still point to them", () => {
  const f = new Family(store()); assert.equal(f.sync([]), false); assert.equal(f.exists, false); assert.equal(f.sync([{ id: 1, name: '芳姨' }, { id: 2, name: '阿傑' }]), true); assert.deepEqual(f.names().map(m => [m.id, m.name]), [[1, '芳姨'], [2, '阿傑']]);
  f.setCoach(2, true); f.sync([{ id: 1, name: '改名' }, { id: 2, name: '阿傑' }, { id: 3, name: ' 波叔\u202e ' }, { id: 0, name: 'x' }, { id: 4, name: '' }, null]); assert.deepEqual(f.names().map(m => [m.id, m.name, m.coach]), [[1, '芳姨', false], [2, '阿傑', true], [3, '波叔', false]]);
  const g = new Family(store()); g.create(NAMES); assert.equal(g.sync([...g.names(), { id: 5, name: '表哥' }]), true); assert.equal(g.names().at(-1).id, 5); assert.equal(g.names().length, 5);
});
test('a library that has gone wrong cannot spoil the family list', () => {
  const f = new Family(store()); f.create(NAMES); f.setCoach(2, true); const before = f.names();
  for (const junk of [null, 5, 'x', {}, [null, 1, 'x', {}], [{ id: '7', name: 'x' }, { id: 1.5, name: 'x' }, { id: 7 }, { id: -1, name: 'x' }], before.map(m => ({ id: m.id, name: 'wrong' })), before.map((m, i) => ({ id: before.at(-1 - i).id, name: m.name })), before.map(m => ({ id: m.id + 100, name: m.name }))]) f.sync(junk);
  assert.deepEqual(f.names(), before); for (let k = 0; k < 20; k++) f.sync(Array.from({ length: 500 }, (_, i) => ({ id: 5 + k * 40 + i, name: `n${k}-${i}` })));
  assert.equal(f.names().length, 40); assert.deepEqual(f.names().slice(0, 4), before);
});
test('who took part, their points and places are kept with the match, for people who came and went too', () => {
  const f = new Family(store()); f.create(NAMES); const w = new World(16); w.join('a', 0, { create: 'new' }); w.join('b', 1); w.say('a', { k: 'start' }); w.hand(); for (const c of 'ab') w.say(c, { k: 'ready' }); w.say('b', { k: 'leave' }); w.join('c', 2, { sit: 2 }); w.match(); f.keep(w.room.d.out); f.keep(w.room.d.out);
  const [m] = f.matches(), pts = w.room.results(true); assert.equal(m.people, 3); assert.equal(m.counts, true); assert.deepEqual(m.results.map(p => [p.m, p.pts, p.stayed, p.place]), pts.map(p => [p.m, p.pts, p.stayed, p.place])); assert.deepEqual(m.results.map(p => p.name), NAMES.slice(0, 3)); assert.equal(m.results[1].stayed, false); assert.equal(m.results[1].place, null, 'one hand is not half the match'); assert.deepEqual(m.results.filter(p => p.place).map(p => p.place).sort(), [1, 2]);
  const l = f.match(m.id).list; assert.deepEqual(l[0].who, [0, 1, -1, -1]); assert.deepEqual(l.at(-1).who, [0, -1, 2, -1]); assert.ok(l.every(h => h.cpu[3] > 0 || h.result));
});
test('matches from before computers could fill in still show how everyone did', () => {
  const f = new Family(store()); f.create(NAMES); f.sql.exec('DROP TABLE result'); f.sql.exec('INSERT INTO match (id, at, ended, finished, people, seats, rules, scores) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', 'old1', 1, 2, 1, 4, JSON.stringify(NAMES.map((name, i) => ({ m: i + 1, name, bot: 0 }))), JSON.stringify({ start: 2000 }), JSON.stringify([2100, 1900, 2100, 1900]));
  const [m] = f.matches(); assert.equal(m.counts, true); assert.deepEqual(m.results.map(p => [p.m, p.pts, p.place]), [[1, 100, 1], [2, -100, 3], [3, 100, 1], [4, -100, 3]]);
});
test('hands from before the 包牌 correction replay with the payments they had then; new ones follow the rule of today', () => {
  let found = null; for (let seed = 1; seed < 400 && !found; seed++) { const t = newMatch({ cap: 10, flowers: false, bao: true, rounds: 1, clock: 0, baoThrow: true }, seed * 7919, seed % 4); let rec = beginHand(t, 0, [0]); for (let g = 0; g < 20000 && t.phase !== 'end' && !found; g++) { if (t.phase === 'beat') { advance(t); continue; } if (t.phase === 'over') { endHand(rec, t, 0); if (t.result.liable != null && !t.result.self) { found = { rec: JSON.parse(JSON.stringify(rec)), set: { ...t.set } }; break; } nextHand(t); if (t.phase !== 'end') rec = beginHand(t, 0, [0]); continue; } for (let i = 0; i < 4; i++) if (options(t, i)) { const a = standIn(view(t, i)); act(t, i, a); note(rec, i, a, null, 0); break; } } }
  assert.ok(found, 'a hand won on a throw with 包牌'); const { rec, set } = found; delete set.baoThrow; assert.deepEqual(replay({ ...rec, v: 1 }, set).result.pay, rec.result.pay, 'as it was played'); const now = replay({ ...rec, v: 2 }, set).result; assert.equal(now.liable, null); assert.equal(now.pay[now.from], -PAY[now.faan][0]); assert.equal(now.pay.filter(n => n).length, 2); assert.equal(RECORD, 2);
});
