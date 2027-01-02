// 記帳簿 (docs/LEDGER.md): the sums, two copies of one game, and what the server keeps.
import test from 'node:test'; import assert from 'node:assert/strict';
import { points, totals, settle, merge, clean, sum, running, order, price, stamp, mills, tabOf, MOST } from '../../public/ledger/book.js'; import { base, between, cleanTab, curve, PATS, KEYS, PRESETS, CURVES, NUMS, val } from '../../public/ledger/tables.js'; import { PAY } from '../../public/js/rules.js'; import { F } from '../../public/js/text.js'; import { Ledger } from '../../src/ledger.js'; import { Family } from '../../src/family.js'; import { payment } from '../../public/js/rules.js'; import { store } from '../season.mjs';
import { tick, count, isLimit, fit, offered } from '../../public/ledger/faan.js'; import { W } from '../../public/ledger/words.js'; import { score } from '../../public/js/rules.js';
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
test('money is exact, whatever the rate, down to a tenth of a cent', () => { for (const rate of [.1, 1, 10, 12.5, 25, 50, 100, 333]) { const l = running([sum({ ...game([win(0, 1, 3), win(1, null, 7)]), rate, ended: 5 })]); assert.ok(l.every(p => Number.isInteger(p.mills))); nil(l.map(p => p.mills)); } });
test('the running total counts settled games only, by person, under the name of today', () => {
  const g = game([win(0, 1, 3)], { ended: 9 }), h = { ...game([win(1, 0, 4)], { ended: 9, rate: 100 }), id: 'game00000002', ppl: [PPL[1], PPL[0], { m: 0, name: '表哥' }, PPL[3]] }, on = { ...game([win(0, 1, 13)]), id: 'game00000003' }, gone = { ...g, id: 'game00000004', gone: true };
  const l = running([g, h, on, gone].map(sum), [{ id: 1, name: '芳芳' }]); assert.deepEqual(l.map(p => [p.key, p.name, p.mills, p.games]), [['m1', '芳芳', 8000 + 24000, 2], ['m4', '阿何', 0, 2], ['m3', '波叔', 0, 1], ['n表哥', '表哥', 0, 1], ['m2', '阿傑', -8000 - 24000, 2]]);
});
test('two copies of a game come together the same way, whichever comes first, and nothing is lost', () => {
  const a = win(0, 1, 3), b = win(1, 2, 4), c = win(2, 3, 5), base = game([a]), phone = { ...json(base), list: [a, b, { ...a, f: 9, t: 9000 }].slice(1) }, pad = { ...json(base), t: 5000, ended: 5000, list: [{ ...a, x: 1, t: 8000 }, c] };
  const m = merge(phone, pad); assert.deepEqual(m, merge(pad, phone)); assert.deepEqual(merge(m, pad), m); assert.deepEqual(merge(m, m), m); assert.equal(m.ended, 5000); assert.deepEqual(m.list.map(x => x.id), [a.id, b.id, c.id]); assert.equal(m.list[0].f, 9); assert.ok(!m.list[0].x, 'the later change counts'); assert.equal(merge(null, m), m);
  const same = merge({ ...phone, list: [{ ...a, f: 4 }] }, { ...phone, list: [{ ...a, f: 5 }] }); assert.deepEqual(same, merge({ ...phone, list: [{ ...a, f: 5 }] }, { ...phone, list: [{ ...a, f: 4 }] }));
});
test('only a real game is kept', () => {
  const ok = game([win(0, 1, 3), { ...win(0, null, 13, 2), pat: ['pure', 'self', '<b>', 5] }, e({ k: 'multi', from: 0, wins: [[1, 3], [2, 4]] }), e({ k: 'fine', w: 3 })]), c = clean(json({ ...ok, evil: 1 })); assert.ok(c && !('evil' in c)); assert.deepEqual(c.list[1].pat, ['pure', 'self']); assert.deepEqual(clean(json(c)), c);
  const bad = [null, {}, { ...ok, id: 'x' }, { ...ok, rate: 0 }, { ...ok, rate: .55 }, { ...ok, rate: '50' }, { ...ok, cap: 2 }, { ...ok, cap: 14 }, { ...ok, tab: {} }, { ...ok, tab: { ...base('ours'), cap: 14 } }, { ...ok, ppl: PPL.slice(1) }, { ...ok, ppl: [PPL[0], PPL[0], PPL[2], PPL[3]] }, { ...ok, ppl: [{ name: ' ' }, ...PPL.slice(1)] }, { ...ok, at: 'now' }, { ...ok, list: [win(0, 0, 3)] }, { ...ok, list: [win(0, 1, -1)] }, { ...ok, list: [win(0, 1, 3.5)] }, { ...ok, list: [win(4, 1, 3)] }, { ...ok, list: [e({ k: 'multi', from: 0, wins: [[1, 3]] })] }, { ...ok, list: [e({ k: 'multi', from: 0, wins: [[1, 3], [1, 4]] })] }, { ...ok, list: [e({ k: 'multi', from: 0, wins: [[0, 3], [1, 4]] })] }, { ...ok, list: [e({ k: 'gift', w: 1 })] }, { ...ok, list: [ok.list[0], ok.list[0]] }, { ...ok, list: Array.from({ length: MOST + 1 }, () => win(0, 1, 3)) }];
  bad.forEach((g, i) => assert.equal(clean(g), null, 'number ' + i)); assert.equal(clean({ ...ok, fine: 13, cap: 3 }).fine, 3); assert.equal(clean({ ...ok, ppl: [{ m: 1, name: '  芳\u202e姨 ' }, ...PPL.slice(1)] }).ppl[0].name, '芳姨');
});
test('the server keeps games, brings copies together, and a deleted one stays away', () => {
  const l = new Ledger(store()); assert.deepEqual(l.list(), []); assert.equal(l.get('game00000001'), null); const a = win(0, 1, 3), b = win(1, null, 6), g = game([a]); assert.deepEqual(l.put(json(g)), clean(g)); assert.deepEqual(l.put(json({ ...g, list: [b] })).list.map(x => x.id), [a.id, b.id]); assert.deepEqual(l.list()[0].pts, [16 - 24, -16 + 72, -24, -24]); assert.equal(l.list()[0].v, stamp(l.get(g.id)));
  l.put({ ...game([], { at: 5000 }), id: 'game00000002' }); assert.deepEqual(l.list().map(x => x.id), ['game00000002', 'game00000001']); l.put({ ...json(g), gone: true, t: 7000 }); assert.equal(l.list().length, 1); l.put(json(g)); assert.equal(l.list().length, 1, 'an old copy does not bring it back'); assert.ok(l.get(g.id).gone); assert.equal(l.put({ id: 'nonsense' }), null);
});
test('it shares nothing with the group’s record', () => { const sql = store(), f = new Family(sql); f.create(['甲', '乙']); const l = new Ledger(store()); l.put(game([win(0, 1, 3)])); assert.equal(f.board().matches.length, 0); assert.deepEqual(price(99, { ...base('ours'), cap: 13 }), PAY[13]); });

test('the 番數表 to tick says what the game itself says, for every winning hand it can make', () => {
  let seed = 11; const rnd = k => (seed = seed * 48271 % 2147483647) % k, seen = new Set(), sum2 = {}; let n = 0;
  for (let i = 0; i < 60000; i++) {
    const suit = rnd(3) * 9, one = rnd(3), sets = [], melds = [], used = Array(34).fill(0), take = l => l.every(k => ++used[k] <= 4); const any = () => one === 0 ? suit + rnd(9) : one === 1 ? (rnd(2) ? 27 + rnd(7) : suit + rnd(9)) : rnd(3) ? 27 + rnd(7) : rnd(27), runs = rnd(3);
    for (let s = 0; s < 4; s++) { let k = any(), l; if (runs && k < 27 && (runs === 2 || rnd(2))) { k = Math.floor(k / 9) * 9 + rnd(7); l = [k, k + 1, k + 2]; } else l = [k, k, k]; sets.push(l); } const p = any(), pair = [p, p]; if (![...sets, pair].map(take).every(Boolean)) continue;
    const hand = [...pair]; for (const l of sets) if (rnd(2)) melds.push({ type: l[0] === l[1] ? 'pong' : 'chow', k: l[0] }); else hand.push(...l); const self = !rnd(2), r = score({ hand, win: hand[rnd(hand.length)], melds, self, seat: rnd(4), round: rnd(4), flowers: [34, 35, 36, 37, 38, 39, 40, 41].filter(() => !rnd(4)), useFlowers: !rnd(3), last: !rnd(9), afterKong: self && !rnd(9), rob: !self && !rnd(9) }, 13); if (!r) continue;
    const want = r.lines.map(x => x[0]); if (want.includes('rob') && want.includes('lastThrow')) continue; if (r.limit) { assert.ok(isLimit(tick(fit([], self), want[0], self))); continue; }
    n++; let pat = fit([], self); const l = want.filter(k => k !== 'self'); for (let j = l.length - 1; j > 0; j--) { const m = rnd(j + 1); [l[j], l[m]] = [l[m], l[j]]; } for (const k of l) { const can = Object.values(offered(self)).flat(); assert.ok(can.includes(k), k); pat = tick(pat, k, self); } assert.deepEqual([...pat].sort(), [...want].sort(), want.join(' ')); assert.equal(count(pat), r.raw); want.forEach(k => seen.add(k));
  }
  assert.ok(n > 5000, String(n)); for (const k of ['chows', 'pongs', 'mixed', 'pure', 'mixedEnds', 'dragons2', 'dragons3', 'winds3', 'seat', 'round', 'set31', 'flower', 'flowerSet', 'noFlower', 'concealed', 'self']) assert.ok(seen.has(k), k);
});
test('ticking: what cannot go together takes each other’s place', () => {
  const t = (l, self = false) => l.reduce((p, k) => tick(p, k, self), fit([], self)); assert.deepEqual(t(['mixed', 'pure']), ['pure']); assert.deepEqual(t(['set31', 'set32', 'set33']), ['dragons3']); assert.deepEqual(t(['pure', 'orphans']), ['orphans']); assert.deepEqual(t(['orphans', 'pure']), ['pure']); assert.deepEqual(t(['chows', 'pongs'], true), ['self', 'pongs']); assert.deepEqual(t(['flower', 'flower']), ['flower', 'flower']); assert.deepEqual(t(['flower', 'flower', 'flower']), []); assert.deepEqual(t(['pure', 'pure']), []);
  assert.deepEqual(fit(['pure', 'rob'], true), ['self', 'pure']); assert.deepEqual(fit(['self', 'afterKong', 'pure'], false), ['pure']); const every = [...Object.values(offered(true)).flat(), ...Object.values(offered(false)).flat()]; assert.deepEqual([...new Set(every)].sort(), Object.keys(F).sort(), 'nothing of the 番數表 is missing');
});
test('both languages have the same words', () => assert.deepEqual(Object.keys(W.zh).sort(), Object.keys(W.en).sort()));

// ---------- a 番數表 of one's own ----------
const game2 = (list, tab, x = {}) => game(list, { tab: { ...base('ours'), ...tab }, ...x });
test('the three tables: ours is the game’s, 半辣上 and 辣辣上 climb as they should, and the patterns are the game’s', () => {
  const ours = curve('ours'), half = curve('half'), full = curve('full'); for (let f = 3; f <= 13; f++) assert.deepEqual(ours[f], PAY[f]); for (const c of [ours, half, full]) for (let f = 0; f <= 13; f++) { assert.equal(c[f][1], c[f][0] / 2); if (f) assert.ok(c[f][0] > c[f - 1][0]); }
  assert.deepEqual(half.slice(3).map(p => p[0]), [16, 32, 48, 64, 96, 128, 192, 256, 384, 512, 768]); assert.deepEqual(full.slice(0, 11).map(p => p[0]), [2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048]); assert.deepEqual(ours.slice(0, 3).map(p => p[0]), [2, 4, 8]);
  for (const k in F) assert.equal(PATS[k], F[k][2] || 'L', k); assert.deepEqual(KEYS.filter(k => !(k in F)).map(k => PATS[k]), [null, null, null]); for (const id of PRESETS) assert.ok(cleanTab(base(id)));
});
test('a game from before there was a choice pays exactly what it did', () => { const g = game([], { cap: 13, fine: 7 }), t = tabOf(g); assert.equal(t.cap, 13); assert.equal(t.fine.f, 7); assert.equal(t.min, 3); assert.deepEqual(clean(json(g)), { ...g, rate: 50 }); assert.ok(!('tab' in clean(json(g)))); });
test('an eighth of a dollar', () => { const g = game2([win(0, 1, 3), win(1, null, 4)], {}, { rate: 12.5 }), c = clean(json(g)); assert.equal(c.rate, 12.5); assert.equal(mills(16, 12.5), 2000); assert.equal(mills(1, 12.5), 125); assert.deepEqual(totals(c).map(n => mills(n, c.rate)), [2000 - 1500, -2000 + 4500, -1500, -1500]); });
test('半銃: half from the thrower, a quarter from each of the others; nothing else changes', () => {
  const t = { split: true }; assert.deepEqual(points(win(0, 1, 3), game2([], t)), [16, -8, -4, -4]); assert.deepEqual(points(win(2, null, 3), game2([], t)), [-8, -8, 24, -8]); assert.deepEqual(points(win(2, null, 3, 0), game2([], t)), [-24, 0, 24, 0]); assert.deepEqual(points(e({ k: 'multi', from: 3, wins: [[0, 3], [1, 7]] }), game2([], t)), [16, 64, 0, -80]);
  const odd = curve('ours'); odd[3] = [.5, .25]; const d = points(win(0, 1, 3), game2([], { split: true, pay: odd })); nil(d.map(n => Math.round(n * 100))); assert.equal(d[0], .5);
});
test('start, cap and 詐糊 of a table', () => {
  assert.deepEqual(points(win(0, 1, 0), game2([], { min: 0 })), [2, -2, 0, 0], '雞糊'); assert.deepEqual(points(win(0, 1, 10), game2([], { cap: 8, fine: { f: 8, out: false } })), [96, -96, 0, 0]); assert.deepEqual(points(e({ k: 'fine', w: 0 }), game2([], { fine: { f: 10, out: true } })), [-576, 192, 192, 192]);
  const t = base('ours'); assert.deepEqual([between(t, 3, 13).fine.f, between(t, 3, 8).fine.f, between({ ...t, fine: { f: 4, out: false } }, 5, 10).fine.f, between({ ...t, fine: { f: 4, out: false } }, 3, 13).fine.f], [13, 8, 5, 4]); assert.equal(between(t, 5, 3).min, 3); for (const m of [0, 3, 5]) for (const c of [1, 3, 8, 13]) assert.ok(cleanTab(between(t, m, c)), m + ' ' + c);
});
test('patterns count what the table says, in ticks and in games already written down', () => {
  const t = { ...base('ours'), pats: { ...PATS, pure: 8, pairs7: 4, concealed: null, hidden4: 8, dragons3: 'L' }, own: [{ k: 'ownabc', name: '十八學士', v: 2 }, { k: 'ownxyz', name: '大滿貫', v: 'L' }] }, go = (l, self = false) => l.reduce((p, k) => tick(p, k, self, t), fit([], self, t));
  assert.ok(cleanTab(t)); assert.equal(count(go(['pure', 'pairs7', 'ownabc'], true), t), 8 + 4 + 2 + 1); assert.deepEqual(go(['pongs', 'pairs7']), ['pairs7']); assert.deepEqual(go(['pongs', 'hidden4', 'mixed']), ['hidden4', 'mixed']); assert.ok(isLimit(go(['pure', 'ownxyz']), t)); assert.deepEqual(go(['mixed', 'set31', 'set32', 'set33']), ['dragons3']);
  const o = offered(true, t); assert.ok(!o.how.includes('concealed') && o.shape.includes('hidden4') && !o.limits.includes('hidden4') && o.limits.includes('dragons3') && o.own.includes('ownabc') && o.limits.includes('ownxyz')); const noSelf = { ...t, pats: { ...t.pats, self: null } }; assert.deepEqual(fit([], true, noSelf), []);
  const hand = { ...win(0, null, 8), pat: ['self', 'pure'] }; assert.deepEqual(points(hand, game([hand])), [144, -48, -48, -48]); assert.deepEqual(points(hand, game([hand], { tab: t })), [192, -64, -64, -64], 'one more 番 in the new table'); assert.deepEqual(points({ ...hand, pat: ['self', 'nothing'] }, game([], { tab: t })), [144, -48, -48, -48], 'a pattern that is not known: as it was written down'); assert.deepEqual(points({ ...hand, pat: ['ownxyz'] }, game([], { tab: t })), [288, -96, -96, -96]);
  for (const v of Object.values(t.pats)) assert.ok(v === null || v === 'L' || Number.isInteger(v)); assert.equal(val(t, 'nothing'), undefined);
});
test('only a real table is kept', () => {
  const ok = base('ours'), c = cleanTab(json({ ...ok, evil: 1, pats: { ...ok.pats, bad: 3 } })); assert.ok(c && !('evil' in c) && !('bad' in c.pats)); assert.deepEqual(cleanTab(json(c)), c); const pay = (f, v) => ok.pay.map((p, i) => i === f ? v : p);
  [null, {}, { ...ok, id: 'x' }, { ...ok, min: 6 }, { ...ok, min: 4, cap: 3 }, { ...ok, cap: 0, min: 0 }, { ...ok, pay: ok.pay.slice(1) }, { ...ok, pay: pay(3, [16]) }, { ...ok, pay: pay(3, [-1, 1]) }, { ...ok, pay: pay(3, ['16', 8]) }, { ...ok, pay: pay(3, [1 / 3, 1]) }, { ...ok, fine: { f: 2 } }, { ...ok, pats: { pure: 14 } }, { ...ok, pats: { pure: 'X' } }, { ...ok, own: [{ k: 'pure', name: 'x', v: 1 }] }, { ...ok, own: [{ k: 'ownabc', name: ' ', v: 1 }] }, { ...ok, own: Array.from({ length: 9 }, (_, i) => ({ k: 'ownab' + i, name: 'x', v: 1 })) }].forEach((t, i) => assert.equal(cleanTab(t), null, 'number ' + i));
});
test('the server keeps the tables of the group: the later one counts, and a deleted one stays away', () => {
  const l = new Ledger(store()), t = { ...base('half'), id: 'table00001', name: '我們家', t: 10 }; assert.deepEqual(l.tables(), []); assert.deepEqual(l.putTable(json(t)), cleanTab(t)); assert.equal(l.putTable({ ...json(t), name: '舊', t: 9 }).name, '我們家'); assert.equal(l.putTable({ ...json(t), name: '新', t: 11 }).name, '新'); assert.equal(l.tables().length, 1); l.putTable({ ...json(t), gone: true, t: 12 }); assert.deepEqual(l.tables(), []); l.putTable({ ...json(t), t: 11 }); assert.deepEqual(l.tables(), []); assert.equal(l.putTable(base('ours')), null, 'the ones that come with the page are not saved'); assert.equal(l.putTable({ ...t, name: '' }), null);
  const g = { ...json(game([win(0, 1, 3)])), rate: 12.5, tab: json(t) }; assert.deepEqual(l.put(g).tab, cleanTab(t)); assert.deepEqual(l.list()[0].pts, [16, -16, 0, 0]);
});

test('the dice are fair: every side and every total as often as it should be', async () => {
  const { roll, one, DICE } = await import('../../public/ledger/dice.js'), N = 60000, side = Array(7).fill(0), total = Array(19).fill(0); for (let i = 0; i < N; i++) { const l = roll(); assert.equal(l.length, DICE); assert.ok(l.every(n => Number.isInteger(n) && n >= 1 && n <= 6)); l.forEach(n => side[n]++); total[l[0] + l[1] + l[2]]++; }
  for (let n = 1; n <= 6; n++) assert.ok(Math.abs(side[n] / (3 * N) - 1 / 6) < .006, `${n}: ${side[n]}`); const ways = Array(19).fill(0); for (let a = 1; a < 7; a++) for (let b = 1; b < 7; b++) for (let c = 1; c < 7; c++) ways[a + b + c]++; for (let t = 3; t <= 18; t++) assert.ok(Math.abs(total[t] / N - ways[t] / 216) < .009, `total ${t}`);
  let k = 0; const fed = [255, 252, 253, 7, 1, 1, 1, 1]; assert.equal(one(() => (k++, fed)), 2, 'numbers that would favour a side are thrown away'); assert.equal(k, 1);
});
