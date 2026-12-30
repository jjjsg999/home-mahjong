import test from 'node:test'; import assert from 'node:assert/strict';
import { review, run, sound, copy, weigh, waits, drawLuck, playOn, wins, mine, plain, JUDGE, LIMITS, WHYS } from '../../public/js/judge.js';
import { lessons, habit, accuracy } from '../../public/js/review.js';
import { replay } from '../../public/js/record.js'; import { view } from '../../public/js/table.js'; import { kindOf } from '../../public/js/rules.js'; import { T, SAY } from '../../public/js/text.js';
import { sample } from '../../tools/review/sample.mjs'; import { Family } from '../../src/family.js'; import { store } from '../season.mjs';

const M = sample(401), R = run(review(M, 0)), json = x => JSON.parse(JSON.stringify(x)); // a match with a 妙着 and a 失着 by the person in seat 0
const at = (m, h, s, f) => { let i = -1; const x = m.list.find(z => z.n === h); replay(x.full, m.rules, (t, e) => { if (++i === s) f(t, e, x); }); };

test('a review adds up, is the same every time, and passes the server', () => {
  assert.ok(R.moments.length >= 2); assert.ok(R.good + R.bril + R.bad + R.blun <= R.throws); assert.equal(R.bril, R.moments.filter(x => x.lab === 'bril').length); assert.equal(R.bad + R.blun, R.moments.filter(x => x.lab !== 'bril').length);
  for (const x of R.moments) { assert.equal(x.avg[0] - x.avg[1], x.d); assert.ok(WHYS.includes(x.why.y)); assert.ok(x.lab === 'bril' ? x.d >= LIMITS.bril : x.d <= -LIMITS.bad); at(M, x.h, x.s, (t, e) => { assert.equal(e[0], 0); assert.equal(kindOf(e[2]), x.took); assert.ok(t.hands[0].some(id => kindOf(id) === x.alt)); }); }
  assert.deepEqual(run(review(json(M), 0)), R); assert.deepEqual(sound(json(R), M, 0), json(R));
});
test('only people whose own switch was on, and only hands that ended', () => {
  const m = json(M); for (const h of m.list) h.full.coach = [2]; assert.equal(run(review(m, 0)), null); assert.equal(sound(json(R), m, 0), null); m.list[0].full.coach = [0, 2]; assert.equal(mine(m, 0).length, 1); m.list[0].result = null; assert.equal(mine(m, 0).length, 0);
  for (const h of m.list) h.full = null; assert.equal(run(review(m, 2)), null); assert.deepEqual(wins(m), m.list.map(() => null));
});
test('what the computer or the clock decided is not judged', () => { const m = json(M); let n = 0; for (const h of m.list) for (const e of h.full.log) if (e[0] === 0 && e[1] === 't') { e[4] = 2; n++; } const r = run(review(m, 0)); assert.ok(n > 50); assert.equal(r.throws, 0); assert.equal(r.moments.length, 0); assert.equal(accuracy(r), null); });
test('the first matches in the record, which do not say who sat where', () => { const m = json(M); for (const h of m.list) { delete h.who; delete h.cpu; } assert.deepEqual(run(review(m, 0)), R); });
test('a throw is judged only by what that person could see', () => {
  const x = R.moments[0]; at(M, x.h, x.s, (t, e) => {
    const id = t.hands[0].find(z => kindOf(z) === x.alt), few = { easy: 40, strong: 8, all: true }, one = run(playOn(copy(t), 0, e[2], id, 1, 'seed', few)), s = copy(t), pool = [...s.hands[1], ...s.hands[2], ...s.hands[3], ...s.wall.slice(s.head, s.tail)].reverse(); // the hidden tiles, all somewhere else
    for (const p of [1, 2, 3]) s.hands[p] = pool.splice(0, s.hands[p].length); for (let j = s.head; j < s.tail; j++) s.wall[j] = pool.shift();
    assert.deepEqual(run(playOn(s, 0, e[2], id, 1, 'seed', few)), one); assert.deepEqual(weigh(view(s, 0), M.rules), weigh(view(t, 0), M.rules));
  });
});
test('playing on starts from a true copy and leaves the hand as it was', () => { at(M, 2, 20, t => { assert.deepEqual({ ...copy(t), ev: 0, claim: 0 }, { ...structuredClone(t), ev: 0, claim: 0 }); }); const x = R.moments[0]; at(M, x.h, x.s, (t, e) => { const was = structuredClone(t); run(playOn(t, 0, e[2], t.hands[0].find(z => kindOf(z) === x.alt), 1, 's', { easy: 5, strong: 2, all: true })); assert.deepEqual(t, was); }); });
test('摸牌運 is fair: over every tile that could have come it is nothing', () => {
  let seen = 0; for (const [h, s] of [[1, 30], [2, 41], [3, 50], [4, 25], [5, 60]]) at(M, h, s, (t, e) => { if (t.phase !== 'turn' || t.drawn === null || t.justClaimed) return; seen++; const p = e[0], all = [t.drawn, ...t.wall.slice(t.head, t.tail)]; let sum = 0, big = 0;
    for (const id of all) { const z = copy(t); if (id !== t.drawn) { z.hands[p] = z.hands[p].map(y => y === t.drawn ? id : y); z.wall[z.wall.indexOf(id, z.head)] = t.drawn; z.drawn = id; } const d = drawLuck(z, p, M.rules); sum += d; big = Math.max(big, Math.abs(d)); } assert.ok(big > .01); assert.ok(Math.abs(sum / all.length) < 1e-6, `${sum}`); }); assert.ok(seen >= 2);
});
test('waiting tiles, with how many are left and what they are worth', () => {
  let t; at(M, 1, 0, x => { t = copy(x); }); const id = (k, i = 0) => k * 4 + i; t.melds = [[], [], [], []]; t.thrown = [{ id: id(4, 3), by: 1 }]; t.hands[0] = [0, 0, 0, 1, 2, 3, 3, 5, 6, 7, 8, 8, 8].map((k, i, l) => id(k, l.slice(0, i).filter(z => z === k).length)); // 一萬×3 二三 四四 六七八 九萬×3
  const w = waits(t, 0); assert.ok(w.length > 1); assert.ok(w.every(x => x[0] < 9 && x[2] >= 7)); assert.deepEqual(w.find(x => x[0] === 3)?.slice(0, 2), [3, 2]); assert.equal(waits(t, 0, [0, 40, 80, 120, 124, 128, 4, 44, 84, 8, 48, 88, 12]).length, 0);
});
test('danger that everybody could see', () => { let t; at(M, 1, 0, x => { t = copy(x); }); const s = k => ({ type: 'pong', tiles: [k * 4, k * 4 + 1, k * 4 + 2] }); t.melds = [[], [s(1), s(3), s(6)], [], []]; t.hands[0] = [7 * 4, 12 * 4, 31 * 4]; const v = view(t, 0); assert.deepEqual(plain(v, M.rules, 7), { p: 1, n: 3, suit: 0 }); assert.equal(plain(v, M.rules, 12), null); t.melds[1] = [s(32), s(33)]; assert.equal(plain(view(t, 0), M.rules, 31).suit, 3); assert.equal(plain(view(t, 0), { ...M.rules, bao: false }, 31), null); });
test('the server takes only what a review can hold', () => {
  const no = f => { const r = json(R); f(r); assert.equal(sound(r, M, 0), null, String(f)); };
  no(r => { r.v = JUDGE + 1; }); no(r => { r.throws = 1.5; }); no(r => { r.good = r.throws + 1; }); no(r => { r.moments[0].lab = '<b>'; }); no(r => { r.moments[0].took = 34; }); no(r => { r.moments[0].h = 99; }); no(r => { r.moments[0].s++; }); no(r => { r.moments[0].why.y = 'x'; }); no(r => { r.moments[0].why.w = ['<img>']; }); no(r => { r.luck = [1]; }); no(r => { delete r.me; }); no(r => { r.moments = Array(99).fill(r.moments[0]); }); no(r => { r.lucky = ['a', 1, 1]; });
  assert.equal(sound(null, M, 0), null); assert.equal(sound('x', M, 0), null); assert.equal(sound(json(R), M, 7), null); const more = json(R); more.extra = '<script>'; more.moments[0].name = 'x'; assert.deepEqual(sound(more, M, 0), json(R)); // anything else is dropped
});
test('the record keeps the first review for everybody, and counts the hands for 習慣', () => {
  const f = new Family(store()); f.create(['甲', '乙', '丙', '丁']); f.keep([{ k: 'start', match: { id: M.id, at: M.at, set: M.rules, seats: M.seats } }, ...M.list.map(({ full, ...basic }) => ({ k: 'hand', match: M.id, basic, full: { ...full, coach: [0, 2] } }))]);
  assert.equal(f.keepReview(M.id, 0, json(R)), null); f.keep([{ k: 'end', match: M.id, at: 9, finished: true, scores: M.scores, people: M.results }]); // not before the match has ended
  const kept = f.keepReview(M.id, 0, json(R)); assert.deepEqual(kept.review.moments, json(R).moments); const other = json(R); other.claims++; assert.deepEqual(f.keepReview(M.id, 0, other).review, kept.review); assert.equal(f.keepReview(M.id, 1, json(R)), null); assert.equal(f.keepReview('nothere', 0, json(R)), null);
  const m = f.review(M.id); assert.deepEqual(Object.keys(m.reviews), ['0']); assert.equal(m.list.length, M.list.length); assert.ok(m.list[0].full.wall); assert.equal(f.game(M.id).moves, M.list.length); assert.equal(f.game(M.id).list[0].full, undefined); assert.equal(f.review('nothere'), null);
  const h = f.habits(1); assert.equal(h.hands, M.list.length); assert.equal(h.matches[0].hands, M.list.length); assert.deepEqual(h.matches[0].review, kept.review); assert.equal(f.habits(3).matches[0].review, null); assert.deepEqual(f.habits(2), { hands: 0, matches: [] });
  f.sql.exec('UPDATE review SET v = 0'); assert.deepEqual(f.review(M.id).reviews, {}); assert.ok(f.keepReview(M.id, 0, other)); assert.equal(f.review(M.id).reviews[0].claims, other.claims); // judged by an older version: worked out again
});
test('every lesson, tag and reason can be said in both languages', () => {
  const say = [], bad = /undefined|NaN|null|\[object|function/; for (const lang of ['zh', 'en']) { const r = T[lang].r, tile = T[lang].tile; for (const y of WHYS) for (const good of [true, false]) for (const extra of [{ suit: 0 }, { suit: 3 }, { drew: true, c: 2 }, { c: 3, w: [1, 2, 3, 4, 5] }]) { if (good ? ['broke', 'missed'].includes(y) : y === 'keep') continue; if (extra.suit === 3 && y !== 'danger') continue; const why = { y, w: [3, 31], n: 4, f: 8, n2: 1, f2: 3, p: 2, c: 2, suit: 1, drew: false, ...extra }; say.push(r.tag(why, good), r.why(why, { took: tile(1), alt: tile(32), left: 9, who: () => '甲', win: [40, 70], d: -9 }, good), good ? 'fine' : r.lesson[y]); }
    for (const x of [r.lessonOf([1, 4], 2, 9, r.tag({ y: 'missed' }, false)), r.lessonOf([4], 1, 9, 'x'), ...r.keepIt(1, 'x', 2), ...r.fineLoss(1, 'x', 2), ...r.clean(9, 8), ...r.fineOut(3), ...r.unlucky('−9'), ...r.luckyToo('+9'), r.end.won(true, 9), r.end.luckyWin(false, 9), r.end.lost('甲', true, 0), r.end.out('甲', 3)]) say.push(x); }
  for (const x of say) { assert.equal(typeof x, 'string'); assert.doesNotMatch(x, bad); assert.ok(x.length > 1); }
});
test('the lessons are the most useful ones first, and a habit needs to be clear', () => {
  const x = (y, d, h = 1) => ({ h, s: 0, lab: d > 0 ? 'bril' : d < -8 ? 'blun' : 'bad', d, why: { y } }), base = { ...json(R), bad: 0, blun: 0, bril: 0, out: null, luck: [0] }, L = (moments, more = {}) => lessons(M, 0, { ...base, moments, bad: moments.filter(z => z.d < 0).length, ...more }).map(z => z[0] === 'wrong' ? z[1][0].why.y : z[0]);
  assert.deepEqual(L([x('missed', -4), x('broke', -20), x('broke', -9, 2), x('pair', -3)]), ['broke', 'missed']); assert.deepEqual(L([]), ['clean']); assert.equal(L([x('pair', -4), x('keep', 9)])[0], 'pair'); assert.equal(L([x('keep', 9)]).at(-1), 'clean');
  const q = l => ({ ...json(R), moments: l }); assert.equal(habit([q([x('broke', -9), x('missed', -5)]), q([x('wide', -4), x('pair', -4)])]).fam, 'waits'); assert.equal(habit([q([x('broke', -9), x('pair', -5), x('danger', -5)])]).fam, null); assert.equal(habit([q([])]).n, 0); assert.equal(habit([q([]), q([])]).me.hands, R.me.hands * 2);
});
test('the winner’s turns and the last tile there was', () => { const w = wins(M); assert.equal(w.length, M.list.length); M.list.forEach((h, i) => { if (h.result.draw) assert.equal(w[i], null); else assert.ok(w[i].turn >= 1 && typeof w[i].last === 'boolean'); }); assert.equal(SAY(0), '一萬'); });
