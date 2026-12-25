// The two computer players: only legal moves, only what a phone would see, and the strong one really is stronger.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newMatch, act, advance, nextHand, view, options } from '../../src/table.js';
import { standIn, LEVELS } from '../../src/standin.js';
import { kindOf } from '../../public/js/rules.js';
function play(seed, levels, set = {}, look = null) { // one match; returns points won by each seat, hands, and how the hands ended
  const t = newMatch({ cap: 10, flowers: false, bao: true, rounds: 1, clock: 0, ...set }, seed, seed % 4), r = { won: [0, 0, 0, 0], hands: 0, draws: 0, alone: 0 };
  for (let g = 0; g < 1e5 && t.phase !== 'end'; g++) {
    if (t.phase === 'beat') { advance(t); continue; } if (t.phase === 'over') { r.hands++; if (t.result.draw) r.draws++; else if (t.result.liable !== null) r.alone++; nextHand(t); continue; }
    for (let i = 0; i < 4; i++) if (options(t, i)) { const v = JSON.parse(JSON.stringify(view(t, i))), m = standIn(v, { level: levels[i], set: t.set }); look?.(v, i); assert.ok(m && act(t, i, m), `${levels[i]}: ${JSON.stringify(m)}`); break; }
  }
  assert.equal(t.phase, 'end'); r.won = t.scores.map(n => n - 2000); return r;
}
test('both levels finish matches with legal moves under every rule setting', () => { for (const cap of [3, 10, 13]) for (const flowers of [false, true]) for (const bao of [true, false]) play(cap * 7 + flowers * 3 + bao, ['easy', 'strong', 'easy', 'strong'], { cap, flowers, bao }); });
test('a computer is never shown anyone else\'s tiles', () => { play(5, ['strong', 'strong', 'easy', 'easy'], {}, (v, i) => v.seats.forEach((s, p) => assert.equal(s.hand === null, p !== i))); });
test('the strong level beats the easy one: over 60 matches it wins points on average, from every seat', () => { let sum = 0; for (let s = 0; s < 60; s++) { const l = ['easy', 'easy', 'easy', 'easy']; l[s % 4] = 'strong'; sum += play(1000 + s * 7919, l).won[s % 4]; } assert.ok(sum / 60 > 25, `${(sum / 60).toFixed(1)} points a match`); });
test('the easy level still avoids paying alone, and most hands are won by someone', () => { let h = 0, d = 0, a = 0; for (let s = 0; s < 80; s++) { const r = play(5000 + s * 7919, ['easy', 'easy', 'easy', 'easy']); h += r.hands; d += r.draws; a += r.alone; } assert.ok(d / h < .42, `${d} of ${h} drawn`); assert.ok(a / (h - d) < .18, `${a} of ${h - d} wins paid by one person`); });
test('a winning tile is always taken', () => { for (const level of LEVELS) assert.deepEqual(standIn({ ask: { win: true } }, { level }), { t: 'win' }); assert.equal(standIn({ ask: null }), null); assert.ok(kindOf(0) === 0); });
