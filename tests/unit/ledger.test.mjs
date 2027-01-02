// 記帳簿 (docs/LEDGER.md): the sums, two copies of one game, and what the server keeps.
import test from 'node:test'; import assert from 'node:assert/strict';
import { points, totals, settle, merge, clean, sum, running, order, price, stamp, PAY, MOST } from '../../public/ledger/book.js'; import { Ledger } from '../../src/ledger.js'; import { Family } from '../../src/family.js'; import { payment } from '../../public/js/rules.js'; import { store } from '../season.mjs';
import { tick, count, isLimit, fit, offered, F, LIMITS, FLOWERS } from '../../public/ledger/faan.js'; import { W } from '../../public/ledger/words.js'; import { score } from '../../public/js/rules.js';
const PPL = ['芳姨', '阿傑', '波叔', '阿何'].map((name, i) => ({ m: i + 1, name })); let n = 0; const e = x => ({ id: 'entry' + String(++n).padStart(4, '0'), at: 1000 + n, t: 1000 + n, ...x }), game = (list = [], x = {}) => ({ id: 'game00000001', t: 1000, at: 1000, ended: null, gone: false, rate: 50, cap: 10, fine: 10, ppl: PPL, list, ...x }), win = (w, from, f, by = null) => e({ k: 'win', w, from, f, by }), json = x => JSON.parse(JSON.stringify(x));
const nil = d => assert.equal(d.reduce((a, b) => a + b, 0), 0);

test('出銃, 自摸 and 包牌 pay as in the game itself', () => {
  const g = game(); assert.deepEqual(points(win(0, 1, 3), g), [16, -16, 0, 0]); assert.deepEqual(points(win(2, null, 6), g), [-24, -24, 72, -24]); assert.deepEqual(points(win(0, null, 10, 3), g), [288, 0, 0, -288]);
  for (const cap of [3, 10, 13]) for (let f = 3; f <= 16; f++) for (const from of [null, 1]) for (const by of [null, 2]) { const d = points(win(0, from, f, by), game([], { cap })); nil(d); assert.deepEqual(d, payment({ faan: Math.min(f, cap), winner: 0, self: from === null, from, liable: from === null ? by : null })); }
  assert.deepEqual(points(win(0, 1, 9, 2), g), [128, -128, 0, 0], '包牌 never touches a thrown win');
});
test('一炮多響: the thrower pays every winner in full, each by their own 番', () => {
  const g = game(); assert.deepEqual(points(e({ k: 'multi', from: 3, wins: [[0, 3], [1, 7]] }), g), [16, 64, 0, -80]); assert.deepEqual(points(e({ k: 'multi', from: 0, wins: [[1, 3], [2, 4], [3, 13]] }), g), [-232, 16, 24, 192]);
});
test('詐糊 pays the three others the agreed 自摸 price', () => { assert.deepEqual(points(e({ k: 'fine', w: 1 }), game()), [96, -288, 96, 96]); assert.deepEqual(points(e({ k: 'fine', w: 1 }), game([], { fine: 3 })), [8, -24, 8, 8]); assert.deepEqual(points(e({ k: 'fine', w: 0 }), game([], { fine: 13, cap: 3 })), [-24, 8, 8, 8]); });
test('the totals leave out what was struck out', () => { const a = win(0, 1, 3), b = { ...win(1, null, 5), x: 1 }, g = game([a, b, win(2, 0, 4)]); assert.deepEqual(totals(g), [-8, -16, 24, 0]); assert.equal(order(g).length, 2); assert.equal(sum(g).n, 2); });
test('埋單: everybody ends at nothing, in at most three payments, and two if two pairs cancel out', () => {
  let seed = 5; const rnd = k => (seed = seed * 16807 % 2147483647) % k; for (let i = 0; i < 4000; i++) { const g = game(Array.from({ length: 1 + rnd(30) }, () => { const w = rnd(4), o = (w + 1 + rnd(3)) % 4; return rnd(5) ? win(w, rnd(2) ? o : null, 3 + rnd(8), rnd(6) ? null : o) : rnd(2) ? e({ k: 'fine', w }) : e({ k: 'multi', from: w, wins: [[(w + 1) % 4, 3 + rnd(8)], [(w + 2) % 4, 3 + rnd(8)]] }); })), pts = totals(g), l = settle(pts); nil(pts); assert.ok(l.length <= 3); const left = [...pts]; for (const [a, b, n] of l) { assert.ok(n > 0 && a !== b); left[a] += n; left[b] -= n; } assert.deepEqual(left, [0, 0, 0, 0]); }
  assert.deepEqual(settle([0, 0, 0, 0]), []); assert.equal(settle([50, -50, 30, -30]).length, 2); assert.equal(settle([50, -30, -50, 30]).length, 2); assert.equal(settle([-60, 20, 20, 20]).length, 3);
});
test('money is exact: whole cents, whatever the rate', () => { for (const rate of [1, 10, 25, 50, 100, 333]) { const l = running([sum({ ...game([win(0, 1, 3), win(1, null, 7)]), rate, ended: 5 })]); assert.ok(l.every(p => Number.isInteger(p.cents))); nil(l.map(p => p.cents)); } });
test('the running total counts settled games only, by person, under the name of today', () => {
  const g = game([win(0, 1, 3)], { ended: 9 }), h = { ...game([win(1, 0, 4)], { ended: 9, rate: 100 }), id: 'game00000002', ppl: [PPL[1], PPL[0], { m: 0, name: '表哥' }, PPL[3]] }, on = { ...game([win(0, 1, 13)]), id: 'game00000003' }, gone = { ...g, id: 'game00000004', gone: true };
  const l = running([g, h, on, gone].map(sum), [{ id: 1, name: '芳芳' }]); assert.deepEqual(l.map(p => [p.key, p.name, p.cents, p.games]), [['m1', '芳芳', 800 + 2400, 2], ['m4', '阿何', 0, 2], ['m3', '波叔', 0, 1], ['n表哥', '表哥', 0, 1], ['m2', '阿傑', -800 - 2400, 2]]);
});
test('two copies of a game come together the same way, whichever comes first, and nothing is lost', () => {
  const a = win(0, 1, 3), b = win(1, 2, 4), c = win(2, 3, 5), base = game([a]), phone = { ...json(base), list: [a, b, { ...a, f: 9, t: 9000 }].slice(1) }, pad = { ...json(base), t: 5000, ended: 5000, list: [{ ...a, x: 1, t: 8000 }, c] };
  const m = merge(phone, pad); assert.deepEqual(m, merge(pad, phone)); assert.deepEqual(merge(m, pad), m); assert.deepEqual(merge(m, m), m); assert.equal(m.ended, 5000); assert.deepEqual(m.list.map(x => x.id), [a.id, b.id, c.id]); assert.equal(m.list[0].f, 9); assert.ok(!m.list[0].x, 'the later change counts'); assert.equal(merge(null, m), m);
  const same = merge({ ...phone, list: [{ ...a, f: 4 }] }, { ...phone, list: [{ ...a, f: 5 }] }); assert.deepEqual(same, merge({ ...phone, list: [{ ...a, f: 5 }] }, { ...phone, list: [{ ...a, f: 4 }] }));
});
test('only a real game is kept', () => {
  const ok = game([win(0, 1, 3), { ...win(0, null, 13, 2), pat: ['pure', 'self', '<b>', 5] }, e({ k: 'multi', from: 0, wins: [[1, 3], [2, 4]] }), e({ k: 'fine', w: 3 })]), c = clean(json({ ...ok, evil: 1 })); assert.ok(c && !('evil' in c)); assert.deepEqual(c.list[1].pat, ['pure', 'self']); assert.deepEqual(clean(json(c)), c);
  const bad = [null, {}, { ...ok, id: 'x' }, { ...ok, rate: 0 }, { ...ok, rate: .5 }, { ...ok, cap: 8 }, { ...ok, ppl: PPL.slice(1) }, { ...ok, ppl: [PPL[0], PPL[0], PPL[2], PPL[3]] }, { ...ok, ppl: [{ name: ' ' }, ...PPL.slice(1)] }, { ...ok, at: 'now' }, { ...ok, list: [win(0, 0, 3)] }, { ...ok, list: [win(0, 1, 2)] }, { ...ok, list: [win(4, 1, 3)] }, { ...ok, list: [e({ k: 'multi', from: 0, wins: [[1, 3]] })] }, { ...ok, list: [e({ k: 'multi', from: 0, wins: [[1, 3], [1, 4]] })] }, { ...ok, list: [e({ k: 'multi', from: 0, wins: [[0, 3], [1, 4]] })] }, { ...ok, list: [e({ k: 'gift', w: 1 })] }, { ...ok, list: [ok.list[0], ok.list[0]] }, { ...ok, list: Array.from({ length: MOST + 1 }, () => win(0, 1, 3)) }];
  bad.forEach((g, i) => assert.equal(clean(g), null, 'number ' + i)); assert.equal(clean({ ...ok, fine: 13, cap: 3 }).fine, 3); assert.equal(clean({ ...ok, ppl: [{ m: 1, name: '  芳\u202e姨 ' }, ...PPL.slice(1)] }).ppl[0].name, '芳姨');
});
test('the server keeps games, brings copies together, and a deleted one stays away', () => {
  const l = new Ledger(store()); assert.deepEqual(l.list(), []); assert.equal(l.get('game00000001'), null); const a = win(0, 1, 3), b = win(1, null, 6), g = game([a]); assert.deepEqual(l.put(json(g)), clean(g)); assert.deepEqual(l.put(json({ ...g, list: [b] })).list.map(x => x.id), [a.id, b.id]); assert.deepEqual(l.list()[0].pts, [16 - 24, -16 + 72, -24, -24]); assert.equal(l.list()[0].v, stamp(l.get(g.id)));
  l.put({ ...game([], { at: 5000 }), id: 'game00000002' }); assert.deepEqual(l.list().map(x => x.id), ['game00000002', 'game00000001']); l.put({ ...json(g), gone: true, t: 7000 }); assert.equal(l.list().length, 1); l.put(json(g)); assert.equal(l.list().length, 1, 'an old copy does not bring it back'); assert.ok(l.get(g.id).gone); assert.equal(l.put({ id: 'nonsense' }), null);
});
test('it shares nothing with the group’s record', () => { const sql = store(), f = new Family(sql); f.create(['甲', '乙']); const l = new Ledger(store()); l.put(game([win(0, 1, 3)])); assert.equal(f.board().matches.length, 0); assert.equal(price(99, 13), PAY[13]); });

test('the 番數表 to tick says what the game itself says, for every winning hand it can make', () => {
  let seed = 11; const rnd = k => (seed = seed * 48271 % 2147483647) % k, seen = new Set(), sum2 = {}; let n = 0;
  for (let i = 0; i < 60000; i++) {
    const suit = rnd(3) * 9, one = rnd(3), sets = [], melds = [], used = Array(34).fill(0), take = l => l.every(k => ++used[k] <= 4); const any = () => one === 0 ? suit + rnd(9) : one === 1 ? (rnd(2) ? 27 + rnd(7) : suit + rnd(9)) : rnd(3) ? 27 + rnd(7) : rnd(27), runs = rnd(3);
    for (let s = 0; s < 4; s++) { let k = any(), l; if (runs && k < 27 && (runs === 2 || rnd(2))) { k = Math.floor(k / 9) * 9 + rnd(7); l = [k, k + 1, k + 2]; } else l = [k, k, k]; sets.push(l); } const p = any(), pair = [p, p]; if (![...sets, pair].map(take).every(Boolean)) continue;
    const hand = [...pair]; for (const l of sets) if (rnd(2)) melds.push({ type: l[0] === l[1] ? 'pong' : 'chow', k: l[0] }); else hand.push(...l); const self = !rnd(2), r = score({ hand, win: hand[rnd(hand.length)], melds, self, seat: rnd(4), round: rnd(4), flowers: [34, 35, 36, 37, 38, 39, 40, 41].filter(() => !rnd(4)), useFlowers: !rnd(3), last: !rnd(9), afterKong: self && !rnd(9), rob: !self && !rnd(9) }, 13); if (!r) continue;
    const want = r.lines.map(x => x[0]); if (want.includes('rob') && want.includes('lastThrow')) continue; if (r.limit) { assert.ok(isLimit(tick(fit([], self), want[0], self))); continue; }
    n++; let pat = fit([], self); const l = want.filter(k => k !== 'self'); for (let j = l.length - 1; j > 0; j--) { const m = rnd(j + 1); [l[j], l[m]] = [l[m], l[j]]; } for (const k of l) { const can = [...Object.values(offered(self)).flat(), ...FLOWERS]; assert.ok(can.includes(k), k); pat = tick(pat, k, self); } assert.deepEqual([...pat].sort(), [...want].sort(), want.join(' ')); assert.equal(count(pat), r.raw); want.forEach(k => seen.add(k));
  }
  assert.ok(n > 5000, String(n)); for (const k of ['chows', 'pongs', 'mixed', 'pure', 'mixedEnds', 'dragons2', 'dragons3', 'winds3', 'seat', 'round', 'set31', 'flower', 'flowerSet', 'noFlower', 'concealed', 'self']) assert.ok(seen.has(k), k);
});
test('ticking: what cannot go together takes each other’s place', () => {
  const t = (l, self = false) => l.reduce((p, k) => tick(p, k, self), fit([], self)); assert.deepEqual(t(['mixed', 'pure']), ['pure']); assert.deepEqual(t(['set31', 'set32', 'set33']), ['dragons3']); assert.deepEqual(t(['pure', 'orphans']), ['orphans']); assert.deepEqual(t(['orphans', 'pure']), ['pure']); assert.deepEqual(t(['chows', 'pongs'], true), ['self', 'pongs']); assert.deepEqual(t(['flower', 'flower']), ['flower', 'flower']); assert.deepEqual(t(['flower', 'flower', 'flower']), []); assert.deepEqual(t(['pure', 'pure']), []);
  assert.deepEqual(fit(['pure', 'rob'], true), ['self', 'pure']); assert.deepEqual(fit(['self', 'afterKong', 'pure'], false), ['pure']); const every = [...Object.values(offered(true)).flat(), ...Object.values(offered(false)).flat(), ...FLOWERS, ...LIMITS]; assert.deepEqual([...new Set(every)].sort(), Object.keys(F).sort(), 'nothing of the 番數表 is missing');
});
test('both languages have the same words', () => assert.deepEqual(Object.keys(W.zh).sort(), Object.keys(W.en).sort()));
