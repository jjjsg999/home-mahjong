// What is kept of a hand, in two tiers.
// Basic, always: how it ended, who paid, and the winning tiles. Nothing here was not already on the results screen.
// Coaching, only if someone at the table has turned it on: the wall as it was dealt and every decision after it, so the hand can be played
// again move by move. It holds everyone's tiles, so it is only ever stored or shown after the hand is over.
import { deal, act, advance } from './table.js';
export const RECORD = 2; // raise this if the format changes, or if a change to the rules means old hands would no longer replay
// 1: 包牌 also counted when someone threw the winning tile. 2: only on a self-draw.
const CODE = { throw: 't', win: 'w', kong: 'k', pong: 'p', chow: 'c', pass: 'x' }, WORD = Object.fromEntries(Object.entries(CODE).map(([w, c]) => [c, w]));

// coach: the seats that have coaching on. With none, no wall and no moves are collected at all.
export const beginHand = (t, now, coach = []) => ({ v: RECORD, n: t.hand, at: now, dealer: t.dealer, first: t.first, round: t.round, again: t.again, before: [...t.scores], ...(coach.length ? { coach, wall: [...t.wall], log: [] } : {}), result: null });
// One decision: [seat, what, which tile or kind, tenths of a second taken, 1 if the clock decided or 2 if a computer did].
// The time is null if unknown, and for anyone who has not turned coaching on.
// Passing is kept too, because a claim not taken is a decision.
export function note(rec, seat, a, ms, how) { if (!rec.log) return; if (!rec.coach.includes(seat)) ms = null; const e = [seat, CODE[a.t], a.t === 'throw' ? a.id : a.t === 'kong' ? a.k ?? null : a.t === 'chow' ? [...a.pair] : null, ms === null ? null : Math.max(0, Math.round(ms / 100))]; if (how) e.push(+how); rec.log.push(e); }
// The room adds two things to every hand: who, for each seat the number of the person in it (their place in the match's results, -1 for a
// computer), and cpu, how many of the seat's decisions a computer made.
// How a hand ended, as everyone saw it on the results screen.
export function outcome(t) {
  const r = t.result; return r && (r.draw ? { draw: true } : { winner: r.winner, self: r.self, rob: !!r.rob, from: r.from, id: r.id, raw: r.raw, faan: r.faan, limit: r.limit, lines: r.lines, pay: r.pay, liable: r.liable, why: r.why,
    hand: t.hands[r.winner], melds: t.melds[r.winner].map(m => ({ type: m.type, tiles: m.tiles })), flowers: t.flowers[r.winner] }); // the winning tiles, to show without a replay
}
export function endHand(rec, t, now) { rec.ms = now - rec.at; rec.after = [...t.scores]; rec.result = outcome(t); return rec; }
// The two tiers, apart: [basic, coaching or null].
export const tiers = rec => { const { v, first, before, wall, log, coach, ...basic } = rec; return [basic, log ? rec : null]; };
// Plays a recorded hand again. see(table, entry) is called before each decision, and once at the end with null.
export function replay(rec, set, see = () => {}) {
  if ((rec.v ?? 1) < 2) set = { ...set, baoThrow: true };
  const t = { set, rng: 0, scores: [...rec.before], dealer: rec.dealer, first: rec.first, round: rec.round, hand: rec.n - 1, again: rec.again, ev: [], evN: 0, q: 0 }; deal(t, [...rec.wall]);
  for (const e of rec.log) { while (t.phase === 'beat') advance(t); see(t, e); const [seat, c, x] = e, a = { t: WORD[c] }; if (c === 't') a.id = x; if (c === 'k' && x !== null) a.k = x; if (c === 'c') a.pair = x; if (!act(t, seat, a)) throw new Error(`hand ${rec.n} does not replay at ${JSON.stringify(e)}`); }
  while (t.phase === 'beat') advance(t); see(t, null); return t;
}
