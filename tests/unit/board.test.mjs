// 雀王榜: the rules as the guide on the page tells them, on a season of sample matches and on small made-up cases.
import test from 'node:test'; import assert from 'node:assert/strict';
import { season } from '../season.mjs'; import { standings, changes, since, keyOf } from '../../public/js/board.js'; import { T } from '../../public/js/text.js'; import { Room, VERSION } from '../../src/room.js'; import { standIn } from '../../src/standin.js'; import { view, options } from '../../src/table.js';
const board = (names, ...ms) => ({ names: names.map((name, i) => ({ id: i + 1, name })), matches: ms.map((m, i) => ({ id: 'm' + i, at: i, counts: true, hands: 8, ...m })) });
const r = (m, pts, place, name = 'x' + m) => ({ m, name, pts, place }), say = l => l.map(p => `${p.rank} ${p.name} ${p.g.join('/')} ${p.pts}`);
const f = season(), b = f.board();
test('the season: 1st places lead, then 2nd, then 3rd, and the 雀王 need not be the 大贏家', () => {
  const s = standings(b); assert.deepEqual(say(s.family), ['1 芳姨 5/3/4/1 528', '2 波叔 3/6/1/1 784', '3 阿何 3/1/6/0 -52', '4 阿傑 3/1/0/8 -1000']); assert.deepEqual([s.king.name, s.rich.name], ['芳姨', '波叔']);
  const m = standings(b, { by: 'money' }); assert.deepEqual(m.family.map(p => p.name), ['波叔', '芳姨', '阿何', '阿傑']); assert.deepEqual([m.king.name, m.rich.name], ['芳姨', '波叔'], 'sorting changes the list, not the titles');
});
test('people who are not on the list are ranked apart, and never take a title', () => {
  const s = standings(b); assert.deepEqual(say(s.guests), ['1 阿珍 0/1/1/0 -24', '2 肥仔 0/0/1/0 -60']);
  const g = standings(board(['甲', '乙'], { results: [r(null, 900, 1, '客'), r(1, -300, 2), r(2, -600, 3)] })); assert.deepEqual([g.king.name, g.rich.name, g.family[0].g], ['甲', '甲', [0, 1, 0, 0]], 'they do keep their place in the match, so the others move down');
});
test('only matches that count, and only from the chosen time on', () => {
  const m = b.matches; assert.equal(m.filter(x => !x.counts).length, 1); assert.equal(standings(b).family.reduce((n, p) => n + p.m, 0), 46);
  const feb = standings(b, { since: Date.UTC(2027, 0, 31, 16) }); assert.deepEqual(say(feb.family), ['1 波叔 2/2/0/0 688', '2 阿何 2/1/1/0 104', '3 芳姨 1/1/3/0 -56', '4 阿傑 0/0/0/5 -664']); assert.deepEqual(standings(b, { since: 9e15 }), { family: [], guests: [], king: null, rich: null });
  const at = new Date(2027, 1, 14, 9); assert.equal(since('year', at), new Date(2027, 0, 1).getTime()); assert.equal(since('month', at), new Date(2027, 1, 1).getTime()); assert.equal(since('all', at), 0);
});
test('level on everything shares a rank; points still count without a place', () => {
  const s = standings(board(['甲', '乙', '丙'], { results: [r(1, 50, 1), r(2, 50, 1), r(3, -100, 3)] }, { results: [r(1, 8, 1), r(2, 8, 1), r(3, 40, null)] })); assert.deepEqual(s.family.map(p => [p.name, p.rank, p.pts, p.m]), [['甲', 1, 58, 2], ['乙', 1, 58, 2], ['丙', 3, -60, 2]]);
});
test('a person keeps one line under a new name, and a name follows the list', () => { const x = board(['新名'], { results: [r(1, 5, 1, '舊名'), r(null, -5, 2, '客')] }, { results: [r(1, 5, 1, '新名'), r(null, -5, 2, '客')] }), s = standings(x); assert.deepEqual([s.family.length, s.family[0].name, s.family[0].m, s.guests.length], [1, '新名', 2, 1]); assert.equal(keyOf(r(null, 0, 1, '客')), 'n客'); });
test('what one match changed', () => {
  const x = changes(b, 'season000012'); assert.deepEqual(x.rows.map(p => [p.name, p.up]), [['芳姨', 0], ['波叔', 2], ['阿何', 0], ['阿傑', -2]]); assert.deepEqual([x.first, x.newKing, x.newRich, x.rich.name], [false, false, true, '波叔']);
  const y = changes(board(['甲', '乙'], { results: [r(1, 5, 1), r(2, -5, 2)] }), 'm0'); assert.deepEqual([y.first, y.king.name, y.rows.map(p => p.up)], [true, '甲', [null, null]]);
});
test('how people play: only hands they played themselves', () => {
  const p = f.people().people; assert.deepEqual([p.m1.hands, p.m1.wins, p.m1.self, p.m1.threw, p.m1.best.result.faan], [84, 25, 7, 11, 10]); assert.ok(p['n阿珍'].hands === 16); const all = b.matches.filter(m => m.counts).reduce((n, m) => n + m.hands * m.results.length, 0); assert.equal(Object.values(p).reduce((n, x) => n + x.hands, 0), all);
  const some = season(); const e = some.game('season000012'); assert.equal(e.list.length, 7); some.sql.exec('UPDATE hand SET basic = ? WHERE match = ? AND n = ?', JSON.stringify({ ...e.list[0], cpu: [0, 0, 1, 0] }), 'season000012', e.list[0].n); assert.equal(some.people().people.m1.hands, 83, 'a computer helped in that one');
});
test('a match page holds what everyone saw, and no coaching detail', () => { const g = f.game('season000007'), s = JSON.stringify(g); assert.ok(g.counts && g.results.length === 2 && g.list.every(h => h.who.length === 4 && !('full' in h))); for (const k of ['"wall"', '"log"', '"rules"']) assert.ok(!s.includes(k)); assert.equal(f.game('nothing'), null); });
test('both languages say the same things, and the guide has the same parts', () => { const z = T.zh.b, e = T.en.b; assert.deepEqual(Object.keys(z), Object.keys(e)); for (const k in z) assert.equal(typeof z[k], typeof e[k], k); assert.equal(z.guide.length, 7); assert.deepEqual(z.guide.map(g => g.length), e.guide.map(g => g.length)); assert.equal(T.zh.king, '冠軍'); });
test('the table remembers how each hand of the match ended, for the menu, and forgets it at the next match', () => {
  const got = []; let seed = 7; const room = new Room({ send: (c, m) => got.push(m), code: 'KONG', random: () => (seed = seed * 16807 % 2147483647) / 2147483647, now: 0 }); let now = 1000; const say = (c, m) => { room.message(c, JSON.stringify(m), now += 200); };
  say('a', { k: 'join', v: VERSION, token: 'tokentoken-a', name: '芳姨', create: 'new' }); say('b', { k: 'join', v: VERSION, token: 'tokentoken-b', name: '阿傑' }); say('a', { k: 'start' }); const seat = c => room.conns.get(c).seat;
  const play = () => { for (let i = 0; i < 4000 && room.playing && room.d.table.phase !== 'over'; i++) { const t = room.d.table; let did = false; for (const c of 'ab') { const s = seat(c); if (options(t, s)) { say(c, { k: 'act', q: t.q, a: standIn(view(t, s)) }); did = true; } } if (!did && room.wakeAt !== null) room.tick(now = Math.max(now + 1, room.wakeAt)); } };
  play(); say('a', { k: 'hands' }); let l = got.at(-1); assert.equal(l.k, 'hands'); assert.equal(l.list.length, 1); assert.deepEqual(l.list[0].who.filter(Boolean).sort(), ['芳姨', '阿傑'].sort()); assert.equal(l.list[0].bot.filter(Boolean).length, 2); assert.equal(l.list[0].n, 1); const res = room.d.table.result; assert.ok(l.list[0].result.draw ? res.draw : l.list[0].result.winner === res.winner);
  say('a', { k: 'ready' }); say('b', { k: 'ready' }); play(); say('b', { k: 'hands' }); assert.equal(got.at(-1).list.length, 2); assert.equal(room.d.last, null); say('a', { k: 'end' }); say('a', { k: 'again' }); say('a', { k: 'start' }); say('a', { k: 'hands' }); assert.equal(got.at(-1).list.length, 0);
});
