// How far the judge can be trusted: every label it gives over many sample matches, checked by playing on far more often with other dealings.
// node tools/review/study.mjs [first seed] [last seed]
import { sample } from './sample.mjs'; import { review, run, playOn } from '../../public/js/judge.js'; import { replay } from '../../public/js/record.js'; import { kindOf } from '../../public/js/rules.js';
const [from, to] = process.argv.slice(2).map(Number), out = [], people = []; let worst = 0, all = 0, n = 0;
for (let s = from; s <= to; s++) { const m = sample(s); for (const p of [0, 3]) { const t0 = performance.now(), r = run(review(m, p)), ms = performance.now() - t0; worst = Math.max(worst, ms); all += ms; n++; people.push([p, r.throws, r.good + r.bril, r.bril, r.bad, r.blun, r.luck.reduce((a, b) => a + (b ?? 0), 0), m.results[p].pts, r.moments.map(x => x.why.y)]);
  for (const x of r.moments) { const h = m.list.find(z => z.n === x.h); let i = -1; replay(h.full, m.rules, (t, e) => { i++; if (i !== x.s) return; const id = k => t.hands[p].find(z => kindOf(z) === k), v = run(playOn({ ...structuredClone(t) }, p, e[2], id(x.alt), x.lab === 'bril' ? 1 : -1, 'check' + s + '.' + x.h + '.' + x.s, { easy: 1500, strong: 300, all: true })); out.push([x.lab, x.d, +v.d.toFixed(1), +v.se.toFixed(1), x.why.y, +v.easy.d.toFixed(1), +v.strong.d.toFixed(1)]); }); } }
if (s % 5 === 0 || s === to) console.error(s); }
console.log(JSON.stringify({ out, people, worst: Math.round(worst), mean: Math.round(all / n) }));
