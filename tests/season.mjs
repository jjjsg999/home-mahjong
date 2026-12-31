// A season of matches for the tests of 雀王榜, played by the game's own computers under made-up names and kept as a table would keep them.
// It has what matters: a 雀王 and a 大贏家 who differ, ties broken by 2nd and by 3rd places, guests, computers, and a match never finished.
import { DatabaseSync } from 'node:sqlite'; import { newMatch, act, advance, nextHand, view, options } from '../src/table.js'; import { standIn } from '../src/standin.js'; import { beginHand, endHand, tiers } from '../src/record.js'; import { Family } from '../src/family.js';
export const PEOPLE = ['芳姨', '阿傑', '波叔', '阿何', '阿珍', '肥仔'];
const SEED = 59, at = (y, m, d, h, mi) => Date.UTC(y, m - 1, d, h - 8, mi), PLAN = [[at(2026, 12, 30, 20, 45), [0, 1, 2, 3]], [at(2027, 1, 1, 15, 10), [1, 3, 0, 2]], [at(2027, 1, 1, 17, 5), [2, 0, 3, 1]], [at(2027, 1, 9, 21, 0), [0, 1, -1, 3]], [at(2027, 1, 16, 20, 30), [3, 2, 1, 0]], [at(2027, 1, 17, 14, 20), [0, 4, 1, 2]], [at(2027, 1, 23, 20, 50), [1, 0, 2, 3]], [at(2027, 1, 30, 21, 15), [0, -1, 2, -1]], [at(2027, 2, 6, 15, 30), [2, 3, 0, 1]], [at(2027, 2, 6, 17, 20), [3, 0, 1, 2]], [at(2027, 2, 7, 16, 0), [4, 5, 0, 1]], [at(2027, 2, 7, 18, 10), [0, 1, 3, 2]], [at(2027, 2, 13, 20, 40), [1, 2, 0, 3]]];
export const store = () => { const db = new DatabaseSync(':memory:'), one = q => Object.values(db.prepare(q).get())[0]; return { get databaseSize() { return (one('PRAGMA page_count') - one('PRAGMA freelist_count')) * one('PRAGMA page_size'); }, exec(q, ...a) { const s = db.prepare(q), rows = /^\s*SELECT/i.test(q) ? s.all(...a) : (s.run(...a), []); return { toArray: () => rows.map(r => ({ ...r })) }; } }; };
export function entries() {
  const out = []; PLAN.forEach(([start, who], i) => {
    const id = 'season' + String(i).padStart(6, '0'), set = { cap: 10, flowers: false, bao: true, rounds: 1, clock: 0 }, t = newMatch(set, SEED * 1009 + i * 77, i % 4), people = who.map((p, seat) => ({ p, seat })).filter(x => x.p >= 0); let now = start, h = beginHand(t, now), n = 0;
    out.push({ k: 'start', match: { id, at: start, set: t.set, seats: who.map(p => ({ m: p >= 0 && p < 4 ? p + 1 : null, name: PEOPLE[p] ?? '', bot: p < 0 ? 1 : 0 })) } });
    while (t.phase !== 'end') {
      if (t.phase === 'beat') { advance(t); continue; }
      if (t.phase === 'over') { now += 210000; n++; out.push({ k: 'hand', match: id, basic: { ...tiers(endHand(h, t, now))[0], who: who.map((_, s) => people.findIndex(x => x.seat === s)), cpu: who.map(p => p < 0 ? 9 : 0), bot: who.map((p, s) => p < 0 ? who.slice(0, s + 1).filter(x => x < 0).length : 0) }, full: null }); nextHand(t); if (t.phase !== 'end') h = beginHand(t, now); continue; }
      for (let s = 0; s < 4; s++) if (options(t, s)) { act(t, s, standIn(view(t, s), { level: who[s] === 0 || who[s] === 2 ? 'strong' : 'easy', set: t.set })); break; }
    }
    const pts = people.map(x => t.scores[x.seat] - 2000); out.push({ k: 'end', match: id, at: now, finished: true, scores: [...t.scores], people: people.map((x, k) => ({ n: k, m: x.p < 4 ? x.p + 1 : null, name: PEOPLE[x.p], pts: pts[k], played: n, stayed: true, place: 1 + pts.filter(v => v > pts[k]).length })) });
  });
  const id = 'cut000000001'; out.push({ k: 'start', match: { id, at: at(2027, 2, 14, 20, 0), set: { cap: 10, start: 2000 }, seats: [0, 1, 2, 3].map(p => ({ m: p + 1, name: PEOPLE[p], bot: 0 })) } }, { k: 'end', match: id, at: at(2027, 2, 14, 21, 0), finished: false, scores: [2000, 2024, 1976, 2000], people: [0, 24, -24, 0].map((v, n) => ({ n, m: n + 1, name: PEOPLE[n], pts: v, played: 1, stayed: true, place: null })) });
  return out;
}
export function season(skip = () => false) { const f = new Family(store()); f.create(PEOPLE.slice(0, 4)); f.keep(entries().filter(e => !skip(e))); return f; }
// node tests/season.mjs: what the server would answer, for the browser tests
if (process.argv[1]?.endsWith('season.mjs')) { const f = season(), b = f.board(), none = season(e => (e.match.id ?? e.match) !== 'cut000000001').board(); process.stdout.write(JSON.stringify({ names: { names: f.names() }, board: b, none, people: f.people(), games: Object.fromEntries(b.matches.map(m => [m.id, f.game(m.id)])) })); }
