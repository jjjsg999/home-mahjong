// Matches with their reviews, for the pages of 賽後檢討: what the server would send. Made with the real judge, and kept in the temporary folder
// because that takes a minute or two. Names are invented. node tests/reviewed.mjs > out.json
import { createHash } from 'node:crypto'; import { readFileSync, writeFileSync, existsSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { sample } from '../tools/review/sample.mjs'; import { review, run, JUDGE } from '../public/js/judge.js';
const root = new URL('..', import.meta.url), key = createHash('sha1').update(['public/js/judge.js', 'public/js/standin.js', 'public/js/table.js', 'public/js/record.js', 'public/js/rules.js', 'tools/review/sample.mjs', 'tests/reviewed.mjs'].map(f => readFileSync(new URL(f, root))).join('')).digest('hex').slice(0, 12), file = join(tmpdir(), `reviewed-${key}.json`);
if (!existsSync(file)) {
  const names = [1, 2, 3, 4].map(id => ({ id, name: ['芳姨', '阿傑', '波叔', '阿何'][id - 1] })), out = { board: { names, matches: [] }, names: { names: names.map(n => ({ ...n, coach: n.id < 4 })) }, review: {}, game: {}, habits: {}, people: { people: {} } };
  // The first is the match of the mock-up, with 阿何 not recorded. The others give 芳姨 enough hands for her habits.
  for (const [i, seed] of [395, 401, 402, 403, 404, 405, 406, 407, 408].entries()) {
    const m = sample(seed, undefined, { coach: i ? [0] : [0, 1, 2], id: 'match' + String(seed).padStart(7, '0') }); m.at = Date.UTC(2027, 0, 2 - i * 3, 12); m.reviews = {}; for (const n of i ? [0] : [0, 1, 2]) m.reviews[n] = run(review(m, n)); out.review[m.id] = m;
    const { list, rules, scores, reviews, ...rest } = m; out.game[m.id] = { ...rest, moves: list.length, list: list.map(({ full, ...h }) => h) }; out.board.matches.push({ id: m.id, at: m.at, finished: true, counts: true, hands: list.length, results: m.results.map(({ m, name, pts, place }) => ({ m, name, pts, place })) });
  }
  const mine = Object.values(out.review).map(m => ({ id: m.id, at: m.at, n: 0, pts: m.results[0].pts, place: m.results[0].place, hands: m.list.length, review: m.reviews[0] })); out.habits[1] = { hands: mine.reduce((n, m) => n + m.hands, 0), matches: mine }; out.habits[2] = { hands: mine[0].hands, matches: [{ ...mine[0], n: 1, review: out.review[mine[0].id].reviews[1] }] }; out.habits[4] = { hands: 0, matches: [] };
  // One with nobody recorded, and one of a person alone with computers.
  const none = sample(420, undefined, { coach: [], id: 'none00000001' }); none.reviews = {}; for (const h of none.list) h.full = null; out.review[none.id] = none;
  // A long one: four rounds, with 阿傑 recorded.
  const long = sample(430, [.4, .3, .6, .5], { set: { rounds: 4 }, coach: [1], id: 'long00000001' }); long.reviews = { 1: run(review(long, 1)) }; out.review[long.id] = long;
  writeFileSync(file, JSON.stringify(out));
}
process.stdout.write(readFileSync(file));
