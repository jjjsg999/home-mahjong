import test from 'node:test';
import assert from 'node:assert/strict';
import { score, payment, complete, kindOf, PAY, CAPS } from '../../public/js/rules.js';
import { newMatch, act, advance, nextHand, view, options, left, deal } from '../../src/table.js';
import { standIn } from '../../src/standin.js';

// '123m 55p 777z' -> kinds. m characters, p dots, s bamboo, z 1-4 winds 5 red 6 green 7 white
const K = t => t.split(' ').filter(Boolean).flatMap(g => { const b = { m: 0, p: 9, s: 18, z: 27 }[g.at(-1)]; return [...g.slice(0, -1)].map(d => b + +d - 1); });
const M = (type, t) => ({ type, k: Math.min(...K(t)) });
const H = (hand, win, more = {}) => score({ hand: K(hand), win: K(win)[0], melds: [], self: false, seat: 1, round: 0, flowers: [34], useFlowers: true, ...more }); // South seat, East round, flower 1: no flower faan
const named = r => Object.fromEntries(r.lines);

test('a half flush with green dragons and the own flower: 5 faan', () => {
  const r = H('234p 55z 666z', '4p', { melds: [M('chow', '567p'), M('chow', '567p')], seat: 3, flowers: [37] });
  assert.equal(r.faan, 5); assert.deepEqual(named(r), { set32: 1, mixed: 3, flower: 1 });
});
const cases = [
  ['all chows, concealed, self-draw', H('123m 456p 789s 234s 55m', '4s', { self: true }), 3],
  ['all chows off a discard, concealed', H('123m 456p 789s 234s 55m', '4s'), 2],
  ['chicken with one exposed set', H('123m 456p 444s 55m', '4s', { melds: [M('chow', '789s')] }), 0],
  ['no flowers adds one', H('123m 456p 444s 55m', '4s', { melds: [M('chow', '789s')], flowers: [] }), 1],
  ['playing without flowers never gives the no-flower faan', H('123m 456p 444s 55m', '4s', { melds: [M('chow', '789s')], flowers: [], useFlowers: false }), 0],
  ['all pongs', H('222m 44p 777s', '4p', { melds: [M('pong', '555m'), M('pong', '888p')] }), 3],
  ['half flush', H('123m 456m 789m 22z', '2z', { melds: [M('pong', '333z')] }), 3],
  ['full flush', H('123m 456m 789m 22m', '2m', { melds: [M('pong', '555m')] }), 7],
  ['all pongs and full flush reach the cap', H('222m 44m 777m', '4m', { melds: [M('pong', '555m'), M('pong', '888m')] }), 10],
  ['little three dragons includes its two sets', H('555z 77z 123m 456p', '6p', { melds: [M('pong', '666z')] }), 5],
  ['big three dragons', H('555z 777z 123m 44p', '4p', { melds: [M('pong', '666z')] }), 8],
  ['little four winds with a half flush', H('111z 222z 44z 123m', '3m', { melds: [M('pong', '333z')] }), 9],
  ['big four winds', H('111z 222z 444z 55m', '5m', { melds: [M('pong', '333z')] }), 10],
  ['seat wind and round wind', H('111z 222z 123m 44p', '4p', { melds: [M('chow', '456s')] }), 2],
  ['East seat in the East round counts twice', H('111z 123m 44p 456p', '4p', { melds: [M('chow', '456s')], seat: 0, flowers: [35] }), 2],
  ['mixed ends', H('111m 999p 22z', '2z', { melds: [M('pong', '111s'), M('pong', '333z')] }), 4],
  ['pure ends', H('111m 999p 99s', '9s', { melds: [M('pong', '111s'), M('pong', '111p')] }), 10],
  ['all honours', H('111z 333z 55z', '5z', { melds: [M('pong', '222z'), M('pong', '777z')] }), 10],
  ['thirteen orphans', H('19m 19p 19s 1234567z 1m', '9p'), 10],
  ['nine gates', H('1112345678999m 5m', '5m'), 10],
  ['four concealed pongs by self-draw', H('222m 444p 666s 888s 33z', '8s', { self: true }), 10],
  ['the same off a discard that completes a pong is only all pongs, concealed', H('222m 444p 666s 888s 33z', '8s'), 4],
  ['four kongs', H('22m', '2m', { melds: [M('kong', '333m'), M('ckong', '444p'), M('kong', '777s'), M('kong', '333z')] }), 10],
  ['a concealed kong keeps the hand concealed', H('123m 456p 789s 55m', '5m', { melds: [M('ckong', '333z')] }), 1],
  ['self-draw after a kong', H('123m 456p 789s 55m', '5m', { melds: [M('kong', '333z')], self: true, afterKong: true }), 2],
  ['robbing a kong', H('123m 456p 789s 55m', '5m', { melds: [M('pong', '333z')], rob: true }), 1],
  ['last tile', H('123m 456p 789s 55m', '5m', { melds: [M('pong', '333z')], self: true, last: true }), 2],
  ['own flower and own season', H('123m 456p 789s 55m', '5m', { melds: [M('pong', '333z')], flowers: [35, 39] }), 2],
  ['a whole set of flowers', H('123m 456p 789s 55m', '5m', { melds: [M('pong', '333z')], flowers: [34, 35, 36, 37] }), 2],
  ['the better split wins: 111222333 as pongs', H('111222333m 99m', '9m', { melds: [M('pong', '555m')] }), 10],
];
for (const [name, r, want] of cases) test(name, () => assert.equal(r.faan, want, JSON.stringify(r)));
test('not a winning hand', () => { assert.equal(H('123m 456p 789s 23s 556m', '6m'), null); assert.equal(complete(K('112233m 445566p 77s'), 0), true); assert.equal(complete(K('1122m 3344p 5566s 77z'), 0), false); });
test('the family payment table, every row', () => {
  const rows = { 3: [16, 8], 4: [24, 12], 5: [32, 16], 6: [48, 24], 7: [64, 32], 8: [96, 48], 9: [128, 64], 10: [192, 96], 11: [256, 128], 12: [384, 192], 13: [512, 256] };
  assert.deepEqual(PAY, rows); assert.deepEqual(CAPS, [3, 10, 13]);
  for (const [n, [out, own]] of Object.entries(rows)) {
    assert.deepEqual(payment({ faan: +n, winner: 1, self: false, from: 3 }), [0, out, 0, -out]);
    assert.deepEqual(payment({ faan: +n, winner: 1, self: true, from: null }), [-own, 3 * own, -own, -own]);
    assert.deepEqual(payment({ faan: +n, winner: 1, self: true, from: null, liable: 0 }), [-3 * own, 3 * own, 0, 0]);
    assert.deepEqual(payment({ faan: +n, winner: 1, self: false, from: 2, liable: 0 }), [-out, out, 0, 0]);
  }
});
test('caps: limit hands always pay the cap, other hands add up to it, and the full count is kept', () => {
  const S = (hand, win, melds, cap, more = {}) => score({ hand: K(hand), win: K(win)[0], melds, self: false, seat: 1, round: 0, flowers: [34], useFlowers: true, ...more }, cap);
  for (const cap of [3, 10, 13]) {
    for (const r of [S('19m 19p 19s 1234567z 1m', '9p', [], cap), S('111z 222z 444z 55m', '5m', [M('pong', '333z')], cap), S('111z 333z 55z', '5z', [M('pong', '222z'), M('pong', '777z')], cap), S('1112345678999m 5m', '5m', [], cap)]) { assert.equal(r.limit, true); assert.equal(r.faan, cap); }
    const low = S('222m 44p 777s', '4p', [M('pong', '555m'), M('pong', '888p')], cap); assert.equal(low.faan, 3); assert.equal(low.raw, 3);
    const mid = S('123m 456m 789m 22m', '2m', [M('pong', '555m')], cap); assert.equal(mid.raw, 7); assert.equal(mid.faan, Math.min(7, cap));
  }
  const big = S('555z 777z 111p 44p', '4p', [M('pong', '666z')], 13); assert.equal(big.raw, 14); assert.equal(big.faan, 13); assert.equal(big.limit, false); // 8 + 3 + 3
  assert.equal(S('555z 777z 111p 44p', '4p', [M('pong', '666z')], 10).faan, 10);
});

// ---- 包牌, played out on a real table ----
const ids = (pool, kinds) => kinds.map(k => pool.splice(pool.findIndex(id => kindOf(id) === k), 1)[0]);
// seat 1 has `sets` laid down and `hand` in hand; seat `by` then throws `kind`, and seat 1 answers with `a`
function setUp({ sets, hand, throws, set = {}, liable = [] }) {
  const s = newMatch({ flowers: false, ...set }, 3, 0), pool = Array.from({ length: 136 }, (_, i) => i);
  s.melds = [[], sets.map(([type, k]) => ({ type, tiles: ids(pool, type === 'chow' ? K(k) : K(k)), from: 0 })), [], []]; s.hands = [[], ids(pool, K(hand)), [], []];
  const need = throws.map(k => ids(pool, K(k))[0]); s.need = need; const junk = pool.filter(id => kindOf(id) >= 27 || kindOf(id) % 9 % 4 === 0);
  for (const p of [0, 2, 3]) while (s.hands[p].length < 13) { const id = junk.pop(); s.hands[p].push(id); pool.splice(pool.indexOf(id), 1); }
  s.wall = pool; s.head = 0; s.tail = pool.length; s.flowers = [[], [], [], []]; s.thrown = []; s.throws = 9; s.claimed = true; s.liable = [[], liable, [], []]; return s;
}
const feed = (s, by, a) => { const id = s.need.shift(); s.phase = 'turn'; s.turn = by; s.hands[by].push(id); s.drawn = id; s.justClaimed = false; assert.ok(act(s, by, { t: 'throw', id })); for (let p = 0; p < 4; p++) if (p !== 1 && options(s, p)) act(s, p, { t: 'pass' }); if (a) assert.ok(act(s, 1, a), JSON.stringify(s.claim?.offers)); };
const selfDraw = s => { const id = s.need.shift(); s.phase = 'turn'; s.turn = 1; s.hands[1].push(id); s.drawn = id; s.justClaimed = false; s.afterKong = false; assert.ok(act(s, 1, { t: 'win' }), JSON.stringify(options(s, 1))); };
test('包牌: feeding the third dragon set pays for a self-draw', () => {
  const s = setUp({ sets: [['pong', '555z'], ['pong', '666z']], hand: '77z 23m 99s 1z', throws: ['7z', '4m'] });
  feed(s, 0, { t: 'pong' }); act(s, 1, { t: 'throw', id: s.hands[1].find(id => kindOf(id) === 27) }); selfDraw(s);
  assert.equal(s.result.raw, 9); assert.equal(s.result.liable, 0); assert.deepEqual(s.result.pay, [-192, 192, 0, 0]); assert.equal(s.result.why, 'dragons3');
});
test('包牌 is only about a self-draw: whoever throws the winning tile pays, and the feeder pays nothing', () => {
  const s = setUp({ sets: [['pong', '555z'], ['pong', '666z']], hand: '77z 23m 99s 1z', throws: ['7z', '4m'] });
  feed(s, 0, { t: 'pong' }); act(s, 1, { t: 'throw', id: s.hands[1].find(id => kindOf(id) === 27) }); feed(s, 2, { t: 'win' });
  assert.equal(s.result.from, 2); assert.equal(s.result.liable, null); assert.equal(s.result.why, null); assert.deepEqual(s.result.pay, [0, 96, -96, 0]);
});
test('the hand from the family playtest of 26 December 2026: 7 faan with four sets laid down, won on a throw. The thrower pays 64, not whoever fed the fourth set', () => {
  const s = setUp({ sets: [['pong', '555s'], ['pong', '333s'], ['pong', '222s']], hand: '11z 9s 4z', throws: ['1z', '9s'] }); s.round = 0; s.dealer = 0;
  feed(s, 3, { t: 'pong' }); act(s, 1, { t: 'throw', id: s.hands[1].find(id => kindOf(id) === 30) }); feed(s, 2, { t: 'win' }); assert.equal(s.result.raw, 7); assert.equal(s.result.liable, null); assert.deepEqual(s.result.pay, [0, 64, -64, 0]);
  const d = setUp({ sets: [['pong', '555s'], ['pong', '333s'], ['pong', '222s']], hand: '11z 9s 4z', throws: ['1z', '9s'] }); feed(d, 3, { t: 'pong' }); act(d, 1, { t: 'throw', id: d.hands[1].find(id => kindOf(id) === 30) }); selfDraw(d); assert.equal(d.result.liable, 3); assert.equal(d.result.raw, 8); assert.deepEqual(d.result.pay, [0, 144, 0, -144], 'the same hand by self-draw: the feeder pays for all three');
});
test('the feeder throws the winning tile too: an ordinary win off a throw', () => {
  const s = setUp({ sets: [['pong', '222m'], ['pong', '555p'], ['pong', '888s']], hand: '33p 9m 1z', throws: ['3p', '9m'] }); feed(s, 3, { t: 'pong' }); act(s, 1, { t: 'throw', id: s.hands[1].find(id => kindOf(id) === 27) }); feed(s, 3, { t: 'win' }); assert.equal(s.result.liable, null); assert.deepEqual(s.result.pay, [0, 16, 0, -16]);
});
test('十二張落地: feeding the fourth set pays, whatever hand wins', () => {
  const s = setUp({ sets: [['pong', '222m'], ['pong', '555p'], ['pong', '888s']], hand: '33p 9m 1z', throws: ['3p', '9m'] });
  feed(s, 3, { t: 'pong' }); act(s, 1, { t: 'throw', id: s.hands[1].find(id => kindOf(id) === 27) }); selfDraw(s);
  assert.equal(s.result.why, 'twelve'); assert.equal(s.result.raw, 4); assert.deepEqual(s.result.pay, [0, 36, 0, -36]);
});
test('十二張落地 by a chow, and with a concealed kong among the four', () => {
  const s = setUp({ sets: [['chow', '123m'], ['chow', '456m'], ['ckong', '9999m']], hand: '78m 5m 1z', throws: ['6m', '5m'] });
  feed(s, 0, { t: 'chow', pair: [6, 7] }); act(s, 1, { t: 'throw', id: s.hands[1].find(id => kindOf(id) === 27) }); selfDraw(s);
  assert.equal(s.result.why, 'twelve'); assert.equal(s.result.liable, 0); assert.equal(s.result.raw, 8); assert.deepEqual(s.result.pay, [-144, 144, 0, 0]);
});
test('two feeders: only the last one pays', () => {
  const s = setUp({ sets: [['pong', '555z'], ['pong', '666z'], ['pong', '777z']], hand: '33p 9m 1z', throws: ['3p', '9m'], liable: [{ seat: 0, why: 'dragons3' }] });
  feed(s, 3, { t: 'pong' }); act(s, 1, { t: 'throw', id: s.hands[1].find(id => kindOf(id) === 27) }); selfDraw(s);
  assert.equal(s.result.liable, 3); assert.equal(s.result.why, 'twelve'); assert.equal(s.result.faan, 10); assert.deepEqual(s.result.pay, [0, 288, 0, -288]);
});
test('包牌 switched off: the normal payment applies', () => {
  const s = setUp({ sets: [['pong', '222m'], ['pong', '555p'], ['pong', '888s']], hand: '33p 9m 1z', throws: ['3p', '9m'], set: { bao: false } });
  feed(s, 3, { t: 'pong' }); act(s, 1, { t: 'throw', id: s.hands[1].find(id => kindOf(id) === 27) }); selfDraw(s);
  assert.equal(s.result.liable, null); assert.deepEqual(s.result.pay, [-12, 36, -12, -12]);
});

function check(s) {
  const seen = [...s.wall.slice(s.head, s.tail), ...s.hands.flat(), ...s.melds.flat().flatMap(m => m.tiles), ...s.flowers.flat(), ...s.thrown.map(t => t.id)];
  if (s.result && !s.result.draw) seen.push(s.result.id);
  assert.equal(new Set(seen).size, seen.length, 'a tile is in two places'); assert.equal(seen.length, s.set.flowers ? 144 : 136, 'a tile is missing');
  assert.equal(s.scores.reduce((a, b) => a + b, 0), 8000, 'points appear or vanish');
  if (s.phase !== 'over' && s.phase !== 'end') for (let p = 0; p < 4; p++) assert.equal(s.hands[p].length + 3 * s.melds[p].length, 13 + (s.phase === 'turn' && s.turn === p ? 1 : 0), 'hand size');
  if (s.phase !== 'over' && s.phase !== 'end') for (let p = 0; p < 4; p++) { // nothing secret in what a phone is sent
    const v = view(s, p), text = JSON.stringify(v); assert.ok(!('wall' in v) && !text.includes('"wall"'));
    for (let q = 0; q < 4; q++) if (q !== p) assert.equal(v.seats[q].hand, null);
    if (s.turn !== p) assert.equal(v.drawn, null);
  }
}
for (const [name, set] of [['cap 10 with flowers', { flowers: true }], ['cap 13 without flowers', { cap: 13 }], ['cap 3 with flowers', { cap: 3, flowers: true }]]) test('simulated matches: ' + name, () => {
  const t = { hands: 0, draws: 0, self: 0, rob: 0, bao: 0, kinds: {} };
  for (let seed = 1; seed <= 250; seed++) {
    const s = newMatch(set, seed * 7919, seed % 4); let guard = 0;
    while (s.phase !== 'end') {
      assert.ok(++guard < 20000);
      if (s.phase === 'over') { t.hands++; const r = s.result; if (r.draw) { t.draws++; assert.equal(left(s), 0); } else { assert.ok(r.faan >= 3 && r.faan <= s.set.cap && r.raw >= 3); if (r.self) t.self++; if (r.rob) t.rob++; if (r.liable !== null) t.bao++; for (const l of r.lines) t.kinds[l[0]] = (t.kinds[l[0]] || 0) + 1; } check(s); const j = JSON.stringify(s); assert.deepEqual(JSON.parse(j), s, 'can be saved'); nextHand(s); continue; }
      if (guard % 5 === 0) check(s);
      if (s.phase === 'beat') { advance(s); continue; }
      let moved = false; for (let p = 0; p < 4 && !moved; p++) { const q = (p + guard) % 4, a = standIn(view(s, q)); if (a) { assert.ok(act(s, q, a), JSON.stringify(a)); moved = true; } }
      assert.ok(moved, 'stuck in ' + s.phase);
    }
  }
  console.log(name, JSON.stringify(t));
});
test('nonsense and out-of-turn messages change nothing', () => {
  const s = newMatch({}, 5, 0), before = JSON.stringify(s);
  for (const a of [null, {}, { t: 'throw', id: 999 }, { t: 'throw', id: s.hands[1][0] }, { t: 'win' }, { t: 'pong' }, { t: 'chow' }, { t: 'kong', k: 3 }]) for (let p = 0; p < 4; p++) if (!(p === 0 && a?.t === 'throw' && s.hands[0].includes(a.id))) act(s, p, a);
  assert.equal(JSON.stringify(s), before);
});
