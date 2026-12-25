// Replays everything a server recorded and checks each hand against its stored result.
import { readFileSync } from 'node:fs'; import assert from 'node:assert/strict'; import { replay } from '../../src/record.js';
const d = JSON.parse(readFileSync(process.argv[2], 'utf8')); let n = 0, full = 0, moves = 0;
for (const m of d.matches) { assert.equal(m.hands, m.list.length); m.list.forEach((b, i) => { assert.equal(b.n, i + 1); n++; const r = b.full; if (!r) return; const t = replay(r, m.rules); assert.deepEqual(t.scores, r.after); if (r.result && !r.result.draw) assert.deepEqual([t.result.winner, t.result.raw, t.result.pay], [b.result.winner, b.result.raw, b.result.pay]); full++; moves += r.log.length; }); if (m.finished) assert.deepEqual(m.list.at(-1).after, m.scores); }
console.log(d.matches.length, 'match,', n, 'hands,', full, 'with coaching detail,', moves, 'decisions, all replay; counts:', d.matches.map(m => m.counts), 'members:', d.matches[0].seats.map(s => s.m));
