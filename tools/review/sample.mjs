// Matches to try the judge on: four computers of mixed skill, written down as the record keeps them. Each decision is the strong computer's
// with the chance given for that seat, otherwise the easy one's. Used by the tests and by study.mjs.
import { newMatch, act, advance, options, view, nextHand } from '../../public/js/table.js'; import { beginHand, note, endHand, tiers } from '../../public/js/record.js'; import { standIn } from '../../public/js/standin.js';
export const WHO = ['芳姨', '阿傑', '波叔', '阿何'];
export function sample(seed, skill = [.72, .45, .6, .35], { set = {}, coach = [0, 1, 2, 3], cpu = null, id = 'sample' + String(seed).padStart(6, '0') } = {}) {
  let s = (seed * 7919) % 2147483646 + 1; const r = () => (s = s * 16807 % 2147483647) / 2147483647, t = newMatch(set, seed), list = []; let rec = beginHand(t, 0, coach);
  const end = () => { const [basic, full] = tiers(endHand(rec, t, 1)); list.push({ ...basic, who: [0, 1, 2, 3], cpu: [0, 0, 0, 0], bot: [0, 0, 0, 0], full }); };
  for (let g = 0; g < 90000; g++) { if (t.phase === 'beat') { advance(t); continue; } if (t.phase === 'over') { end(); nextHand(t); if (t.phase !== 'turn') break; rec = beginHand(t, 0, coach); continue; } for (let p = 0; p < 4; p++) if (options(t, p)) { const a = standIn(view(t, p), { level: r() < skill[p] ? 'strong' : 'easy', set: t.set }), how = cpu?.(list.length, p) ? 2 : 0; if (act(t, p, a)) note(rec, p, a, 1000 + Math.floor(r() * 9000), how); } }
  const order = [...t.scores].sort((a, b) => b - a); return JSON.parse(JSON.stringify({ id, at: Date.UTC(2027, 0, 2, 12), ended: 1, finished: true, people: 4, counts: true, rules: t.set, scores: t.scores, seats: WHO.map((name, i) => ({ m: i + 1, name, bot: 0 })), results: WHO.map((name, n) => ({ n, m: n + 1, name, pts: t.scores[n] - t.set.start, played: list.length, stayed: true, place: 1 + order.indexOf(t.scores[n]) })), list }));
}
