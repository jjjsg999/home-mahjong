// 賽後檢討: goes through a recorded match and says how well one person threw, apart from how it ended. The rules are in docs/REVIEW.md.
// It runs on a phone, after the match, in the background (judge-worker.js), and in Node for the tests. No page and no server code here.
//
// A throw is judged only by what that person could see. First the strong computer's sums give every possible throw a value: the points the
// hand can expect to win, less what the throw risks. Then the few throws that look clearly good or bad are played on: the hidden tiles are
// dealt again many times, and each time the hand is finished both ways, by easy and by strong computers. Only what holds up gets a label.
// The dealing is seeded with the match, the hand and the step, so every phone comes to the same answer.
import { act, advance, options, view, worth as winWorth } from './table.js';
import { replay } from './record.js';
import { standIn, Mind, danger, feeds, meldKind } from './standin.js';
import { kindOf, countOf, suitOf, PAY, MIN } from './rules.js';

export const JUDGE = 1; // raise this when a change would judge differently: finished reviews are then worked out again
export const LIMITS = { good: 1, bad: 2, blun: 8, bril: 3, sum: 2, lead: 1.5, off: 3 }; // points. sum, lead and off: what the first sums must show before a throw is played on at all
const EASY = 400, STRONG = 120, BLOCK = 40, MOST = 24, most = hands => Math.min(MOST, 8 + hands); // how often a throw is played on, and how many throws of one match at most

const rng = text => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619); let s = h >>> 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, s | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
export const copy = t => ({ ...t, scores: [...t.scores], hands: t.hands.map(h => [...h]), melds: t.melds.map(l => l.map(m => ({ ...m, tiles: [...m.tiles] }))), flowers: t.flowers.map(f => [...f]), thrown: [...t.thrown], liable: t.liable.map(l => [...l]), wall: [...t.wall], claim: null, ev: [] });
const enough = w => !!w && (w.limit || w.raw >= MIN);

// Every kind this person could throw, best first: {k, own: what the hand is worth without it, risk: what throwing it may cost, e: the two together}.
export function weigh(v, set) {
  const mind = new Mind(v, set), me = v.seats[v.me], c = countOf(me.hand.map(kindOf)), melds = me.melds.map(m => ({ type: m.type, k: meldKind(m) })), l = [];
  for (let k = 0; k < 34; k++) if (c[k]) { c[k]--; const own = mind.worth(c, melds), risk = danger(v, set, mind.u, k); c[k]++; l.push({ k, own, risk, e: own - risk }); }
  return l.sort((a, b) => b.e - a.e);
}
// The tiles a hand is waiting for, after a throw: [[kind, how many are still unseen, faan]]. A win only by an own draw counts too.
export function waits(t, seat, hand = t.hands[seat], thrown = t.thrown) {
  const u = new Array(34).fill(4), see = id => { const k = kindOf(id); if (k < 34) u[k]--; }; hand.forEach(see); thrown.forEach(x => see(x.id)); for (const l of t.melds) for (const m of l) m.tiles.forEach(see);
  const l = [], s = { ...t, hands: t.hands.map((h, i) => i === seat ? hand : h) }, own = { ...t };
  for (let k = 0; k < 34; k++) { if (u[k] <= 0) continue; const id = k * 4, a = winWorth(s, seat, id, { self: false }); if (enough(a)) { l.push([k, u[k], a.faan]); continue; } if (!a) continue; own.hands = s.hands.map((h, i) => i === seat ? [...hand, id] : h); const b = winWorth(own, seat, id, { self: true }); if (enough(b)) l.push([k, u[k], b.faan]); }
  return l;
}
const many = l => l.reduce((n, w) => n + w[1], 0), top = l => l.reduce((n, w) => Math.max(n, w[2]), 0);

// The luck of one draw: what the hand is worth with the tile that came, against the average over every tile that was still in the wall and could
// have come. (Over all the tiles this seat could not see it would not be fair: the others hold on to good tiles, so everybody would seem unlucky.)
export function drawLuck(t, seat, set) {
  if (t.phase !== 'turn' || t.turn !== seat || t.drawn === null || t.justClaimed) return null;
  const hand = t.hands[seat].filter(id => id !== t.drawn), before = { ...t, hands: t.hands.map((h, i) => i === seat ? hand : h) }, v = view(before, seat), mind = new Mind(v, set), melds = t.melds[seat].map(m => ({ type: m.type, k: meldKind(m) })), c = countOf(hand.map(kindOf)), risk = new Map(), drew = kindOf(t.drawn), free = new Set(hand);
  const could = new Array(34).fill(0); for (const id of [t.drawn, ...t.wall.slice(t.head, t.tail)]) if (kindOf(id) < 34) could[kindOf(id)]++;
  const cost = k => { if (!risk.has(k)) risk.set(k, danger(v, set, mind.u, k)); return risk.get(k); }; let sum = 0, n = 0, got = 0;
  for (let k = 0; k < 34; k++) {
    if (!could[k]) continue; const id = [0, 1, 2, 3].map(i => k * 4 + i).find(i => !free.has(i)), w = winWorth({ ...before, hands: before.hands.map((h, i) => i === seat ? [...hand, id] : h) }, seat, id, { self: true }); let e;
    if (enough(w)) e = 3 * PAY[Math.min(13, w.faan)][1]; else { e = -1e9; c[k]++; for (let j = 0; j < 34; j++) if (c[j]) { c[j]--; e = Math.max(e, mind.worth(c, melds) - cost(j)); c[j]++; } c[k]--; }
    sum += e * could[k]; n += could[k]; if (k === drew) got = e;
  }
  return n ? got - sum / n : null;
}

// Deal again what this seat could not see, then finish the hand after each of the two throws. The same dealing is used for both. The tiles are
// put in order first, so where they really were cannot make any difference.
function pair(t0, seat, a, b, level, r) {
  const t = copy(t0), slots = []; for (let p = 0; p < 4; p++) if (p !== seat) t.hands[p].forEach((_, j) => slots.push([t.hands[p], j])); for (let j = t.head; j < t.tail; j++) slots.push([t.wall, j]);
  const ids = slots.map(([l, j]) => l[j]).sort((x, y) => x - y); for (let j = ids.length - 1; j > 0; j--) { const z = Math.floor(r() * (j + 1)); [ids[j], ids[z]] = [ids[z], ids[j]]; } slots.forEach(([l, j], i) => { l[j] = ids[i]; });
  return [a, b].map(id => {
    const s = copy(t), had = s.scores[seat]; if (!act(s, seat, { t: 'throw', id })) throw new Error('that tile cannot be thrown');
    for (let g = 0; g < 2000 && s.phase !== 'over'; g++) { if (s.phase === 'beat') { advance(s); continue; } for (let p = 0; p < 4; p++) if (options(s, p)) act(s, p, standIn(view(s, p), { level, set: s.set })); }
    return [s.scores[seat] - had, s.result?.winner === seat ? 1 : 0];
  });
}
// want: 1 if the first throw should come out better, -1 if worse. Yields between blocks, and stops as soon as the answer is clear.
export function* playOn(t, seat, a, b, want, seed, { easy = EASY, strong = STRONG, all = false } = {}) {
  const out = {};
  for (const [level, most] of [['easy', easy], ['strong', strong]]) {
    const r = rng(seed + level); let n = 0, d1 = 0, d2 = 0, A = 0, B = 0, wa = 0, wb = 0;
    while (n < most) {
      for (let i = 0; i < BLOCK && n < most; i++) { const [x, y] = pair(t, seat, a, b, level, r), d = x[0] - y[0]; n++; d1 += d; d2 += d * d; A += x[0]; B += y[0]; wa += x[1]; wb += y[1]; }
      yield; const m = d1 / n * want, se = Math.sqrt(Math.max(1e-9, d2 / n - (d1 / n) ** 2) / n); if (!all && n >= 80 && (m > 5 * se || (level === 'easy' && m < se * (n >= 200 ? 1 : 0)))) break; // clear enough either way
    }
    const m = d1 / n, se = Math.sqrt(Math.max(1e-9, d2 / n - m * m) / n); out[level] = { n, d: m, se, a: A / n, b: B / n, wa: wa / n, wb: wb / n };
    if (!all && level === 'easy' && m * want < 2.5 * se) return { holds: false, ...out };
  }
  const e = out.easy, s = out.strong, half = (x, y) => (x + y) / 2, d = half(e.d, s.d), se = Math.hypot(e.se, s.se) / 2;
  return { holds: e.d * want > 2.5 * e.se && s.d * want > s.se && d * want > 2.5 * se, d, se, avg: [half(e.a, s.a), half(e.b, s.b)], win: [half(e.wa, s.wa), half(e.wb, s.wb)], ...out };
}

// ---------- why ----------
const honour = k => k >= 27, main = (hand, melds) => { const n = [0, 0, 0, 0]; hand.forEach(k => n[suitOf(k)]++); melds.forEach(m => { n[suitOf(m.k)] += 3; }); const s = n.slice(0, 3).indexOf(Math.max(...n.slice(0, 3))); return { s, n: n[s] }; };
// Danger that everybody could see: someone with three sets laid down in one suit and this tile of that suit, or a tile that could make the thrower pay alone.
export function plain(v, set, k) {
  const u = new Array(34).fill(4); v.seats[v.me].hand.forEach(id => u[kindOf(id)]--); v.thrown.forEach(x => u[kindOf(x.id)]--); for (const s of v.seats) for (const m of s.melds) m.tiles.forEach(id => u[kindOf(id)]--);
  for (const p of [1, 2, 3].map(d => (v.me + d) % 4)) { const l = v.seats[p].melds, suits = new Set(l.map(meldKind).filter(x => x < 27).map(suitOf)); if (l.length >= 3 && suits.size === 1 && !honour(k) && suits.has(suitOf(k))) return { p, n: l.length, suit: [...suits][0] }; if (set.bao !== false) { const f = feeds(v, p, k, u); if (f.dragons || f.winds) return { p, n: l.length, suit: 3 }; } }
  return null;
}
// The reason, as a key and what it needs; the words for it are in text.js. good: took was the better one.
export const WHYS = ['broke', 'missed', 'keep', 'wide', 'dear', 'danger', 'dragons', 'suit', 'pair', 'alone', 'chance', 'dearer'];
function reason(t, v, set, took, alt, good, w0, w1, w2) {
  const hand = v.seats[v.me].hand.map(kindOf), c = countOf(hand), melds = v.seats[v.me].melds.map(m => ({ type: m.type, k: meldKind(m) })), better = good ? took : alt, worse = good ? alt : took, wb = good ? w1 : w2, ww = good ? w2 : w1, drew = t.justClaimed || t.drawn === null ? null : kindOf(t.drawn);
  const wide = l => ({ w: l.map(x => x[0]), n: many(l), f: top(l) });
  if (many(wb) && !many(ww)) return !good && many(w0) ? { y: 'broke', ...wide(wb), drew: drew === better } : { y: good ? 'keep' : 'missed', ...wide(wb) };
  if (many(ww) && many(wb) > many(ww)) return { y: 'wide', ...wide(wb), n2: many(ww) };
  if (many(ww) && many(wb) && top(wb) > top(ww)) return { y: 'dear', ...wide(wb), f2: top(ww) };
  const d = plain(v, set, worse.k); if (d && worse.risk - better.risk > Math.max(1, better.own - worse.own)) return { y: 'danger', ...d };
  const dragons = [31, 32, 33].filter(k => c[k] >= 2 || melds.some(m => m.k === k)); if (dragons.length >= 2 && dragons.includes(worse.k) && !dragons.includes(better.k)) return { y: 'dragons', w: dragons };
  const m = main(hand, melds), off = k => honour(k) ? c[k] < 2 : suitOf(k) !== m.s; if (m.n >= 8 && !honour(better.k) && off(better.k) && !off(worse.k)) return { y: 'suit', suit: m.s };
  const near = k => k < 27 && [-2, -1, 1, 2].some(z => k + z >= 0 && k + z < 27 && suitOf(k + z) === suitOf(k) && c[k + z]), alone = k => c[k] === 1 && !near(k);
  if (c[worse.k] >= 2 && c[better.k] < 2) return { y: 'pair', c: c[worse.k] }; if (alone(better.k) && !alone(worse.k)) return { y: 'alone' }; return null;
}

// ---------- a whole match, for one person ----------
// m: the match as the record gives it, with the moves. n: the number of the person in it. Yields {done, of}: how far it is. Returns null if
// nothing of theirs was recorded while their own switch was on.
// who had each seat in a hand, by their number in the match; -1 is a computer. The first matches in the record do not say, but in those nobody changed seats.
export const seated = (m, h) => h.who ?? m.seats.map((x, i) => x.bot ? -1 : m.seats.slice(0, i).filter(y => !y.bot).length);
// The hands that were recorded for this person. h.was: the moves have been cleared since to make room (docs/SPACE.md); a finished review stays, but nothing can be worked out any more.
export const mine = (m, n) => m.list.map((h, i) => ({ h, i, seat: seated(m, h).indexOf(n) })).filter(x => x.seat >= 0 && x.h.result && (x.h.full?.coach ?? x.h.was)?.includes(x.seat));
export const gone = m => m.list.some(h => h.was);
const tally = () => ({ hands: 0, wins: 0, self: 0, faan: 0, threw: 0, seen: 0, ready: 0, at: 0, won: 0 }); // seen: hands with their moves. ready: of those, how many came to wait for a tile, at: the turns that took, won: and then won
const ended = (p, r, seat) => { p.hands++; if (r.winner === seat) { p.wins++; p.faan += r.faan; if (r.self) p.self++; } else if (r.from === seat) p.threw++; };
export function* review(m, n) {
  const l = mine(m, n); if (!l.length || gone(m)) return null;
  const out = { v: JUDGE, hands: l.length, throws: 0, good: 0, bril: 0, bad: 0, blun: 0, moments: [], luck: m.list.map(() => null), lucky: null, claims: 0, think: null, out: null, me: tally(), others: tally() }, look = [];
  for (const [at, { h, i, seat }] of l.entries()) {
    const steps = []; let step = 0; replay(h.full, m.rules, (t, e) => { if (e) steps.push([copyFor(t), e, step]); step++; });
    const who = seated(m, h), own = p => who[p] >= 0 && !h.cpu?.[p], since = [0, 0, 0, 0], turns = [0, 0, 0, 0], count = p => p === seat || h.full.coach.includes(p); let turn = 0, luck = 0, last = [], lastThrow = null;
    for (const [t, e, s] of steps) {
      const [p, c, x, ms, how] = e; if (c === 't') turns[p]++;
      if (p !== seat) { if (c === 't' && !since[p] && count(p) && own(p) && waits(t, p, t.hands[p].filter(id => id !== x), [...t.thrown, { id: x, by: p }]).length) since[p] = turns[p]; continue; }
      turn = turns[p]; if ('pck'.includes(c)) out.claims++;
      if (t.phase === 'turn' && !how) { const d = drawLuck(t, seat, m.rules); if (d !== null) { luck += d; if (!out.lucky || d > out.lucky[2]) out.lucky = [h.n, kindOf(t.drawn), d]; } }
      if (ms !== null && !how && (!out.think || ms > out.think[2])) out.think = [h.n, s, ms];
      if (c !== 't') continue; const w1 = waits(t, seat, t.hands[seat].filter(id => id !== x), [...t.thrown, { id: x, by: seat }]), w0 = last; last = w1; if (!since[seat] && w1.length) since[seat] = turn;
      if (how) continue; out.throws++; const v = view(t, seat), w = weigh(v, m.rules), took = w.find(y => y.k === kindOf(x)), gap = w[0].e - took.e; lastThrow = { gap }; if (gap < LIMITS.good) out.good++;
      let alt = null, good = false; if (gap > LIMITS.sum) alt = w[0]; else if (gap === 0 && w[1] && w[0].e - w[1].e > LIMITS.lead) { const easy = standIn(v, { level: 'easy', set: m.rules }), z = easy?.t === 'throw' && w.find(y => y.k === kindOf(easy.id)); if (z && z.k !== took.k && w[0].e - z.e > LIMITS.off) { alt = z; good = true; } }
      if (alt) look.push({ t, seat, x, h, s, turn, took, alt, good, w0, w1, v });
    }
    for (let p = 0; p < 4; p++) if (own(p)) { const q = p === seat ? out.me : out.others; ended(q, h.result, p); if (count(p)) { q.seen++; if (since[p]) { q.ready++; q.at += since[p]; if (h.result.winner === p) q.won++; } } }
    out.luck[i] = Math.round(luck); if (h.result.from === seat && !h.result.self && lastThrow) out.out = [h.n, lastThrow.gap < LIMITS.good ? 1 : 0]; yield { done: (at + 1) * .2, of: l.length };
  }
  // The clearest ones first, so that a long match does not take for ever.
  const size = q => Math.abs(q.took.e - q.alt.e); look.sort((a, b) => size(b) - size(a)); look.length = Math.min(look.length, most(l.length));
  for (const [i, q] of look.entries()) {
    const { t, seat, x, h, s, turn, took, alt, good, w0, w1, v } = q, id = t.hands[seat].find(z => kindOf(z) === alt.k), base = l.length * .2, part = l.length * .8 / look.length, it = playOn(t, seat, x, id, good ? 1 : -1, `${m.id}.${h.n}.${s}`); let r, k = 0;
    while (!(r = it.next()).done) yield { done: base + part * (i + Math.min(.95, ++k / 13)), of: l.length }; const p = r.value; if (!p.holds) continue; const d = Math.abs(p.d); if (d < (good ? LIMITS.bril : LIMITS.bad)) continue;
    const w2 = waits(t, seat, t.hands[seat].filter(z => z !== id), [...t.thrown, { id, by: seat }]), y = reason(t, v, m.rules, took, alt, good, w0, w1, w2) || { y: (p.win[0] > p.win[1]) === good && Math.abs(p.win[0] - p.win[1]) >= .04 ? 'chance' : 'dearer' };
    if (!good && y.y !== 'danger' && took.risk - alt.risk > alt.own - took.own && !plain(v, m.rules, took.k)) continue; // a danger nobody could have seen is not held against them
    const lab = good ? 'bril' : d > LIMITS.blun ? 'blun' : 'bad', gain = Math.round(p.d), avg = Math.round(p.avg[0]); out[lab]++; if (good) out.good--;
    out.moments.push({ h: h.n, s, turn, left: t.tail - t.head, lab, took: took.k, alt: alt.k, d: gain, avg: [avg, avg - gain], win: p.win.map(z => Math.round(z * 100)), w1, w2, why: y });
  }
  out.moments.sort((a, b) => a.h - b.h || a.s - b.s); if (out.lucky) out.lucky[2] = Math.round(out.lucky[2]); yield { done: l.length, of: l.length }; return out;
}
// A review comes from a phone, so the server takes nothing on trust: only what a review can hold, about hands that are in the record.
// Returns a clean copy, or null.
export function sound(r, m, n) {
  if (!r || typeof r !== 'object' || r.v !== JUDGE || !Number.isInteger(n)) return null; const l = mine(m, n); if (r.hands !== l.length || !l.length || gone(m)) return null; let ok = true;
  const int = (x, lo = 0, hi = 9999) => { if (Number.isInteger(x) && x >= lo && x <= hi) return x; ok = false; return 0; }, list = (x, most) => { if (Array.isArray(x) && x.length <= most) return x; ok = false; return []; }, kind = x => int(x, 0, 33), hand = x => { const h = l.find(z => z.h.n === x); if (!h) ok = false; return h ? x : 0; }, pts = x => int(x, -9999, 9999), wait = x => list(x, 13).map(w => [kind(w?.[0]), int(w?.[1], 1, 4), int(w?.[2], 0, 13)]), counts = x => Object.fromEntries(Object.keys(tally()).map(k => [k, int(x?.[k])]));
  const why = y => { const o = { y: WHYS.includes(y?.y) ? y.y : (ok = false, '') }; for (const k of ['n', 'f', 'n2', 'f2', 'c']) if (y?.[k] !== undefined) o[k] = int(y[k], 0, 136); if (y?.w !== undefined) o.w = list(y.w, 13).map(kind); for (const k of ['p', 'suit']) if (y?.[k] !== undefined) o[k] = int(y[k], 0, 3); if (y?.drew !== undefined) o.drew = !!y.drew; return o; };
  const out = { v: JUDGE, hands: l.length, throws: int(r.throws), good: int(r.good), bril: int(r.bril), bad: int(r.bad), blun: int(r.blun), moments: list(r.moments, MOST).map(x => ({ h: hand(x?.h), s: int(x?.s, 0, (l.find(z => z.h.n === x?.h)?.h.full.log.length ?? 0) - 1), turn: int(x?.turn, 1, 99), left: int(x?.left, 0, 144), lab: ['bril', 'bad', 'blun'].includes(x?.lab) ? x.lab : (ok = false, 'bad'), took: kind(x?.took), alt: kind(x?.alt), d: pts(x?.d), avg: list(x?.avg, 2).map(pts), win: list(x?.win, 2).map(z => int(z, 0, 100)), w1: wait(x?.w1), w2: wait(x?.w2), why: why(x?.why) })),
    luck: list(r.luck, m.list.length).map(x => x === null ? null : pts(x)), lucky: r.lucky === null ? null : [hand(r.lucky?.[0]), kind(r.lucky?.[1]), pts(r.lucky?.[2])], claims: int(r.claims), think: r.think === null ? null : [hand(r.think?.[0]), int(r.think?.[1]), int(r.think?.[2], 0, 1e7)], out: r.out === null ? null : [hand(r.out?.[0]), int(r.out?.[1], 0, 1)], me: counts(r.me), others: counts(r.others) };
  for (const x of out.moments) { const e = l.find(z => z.h.n === x.h), g = e?.h.full.log[x.s]; if (!g || g[0] !== e.seat || g[1] !== 't' || kindOf(g[2]) !== x.took || x.avg.length !== 2 || x.win.length !== 2) ok = false; }
  return ok && out.luck.length === m.list.length && out.good + out.bril + out.bad + out.blun <= out.throws ? out : null;
}
// Every hand of a recorded match, for the whole table: how many turns the winner had, and whether the winning tile was the last one anybody could have drawn.
export function wins(m) { return m.list.map(h => { if (!h.full || !h.result || h.result.draw) return null; const turns = [0, 0, 0, 0]; let end; for (const e of h.full.log) if (e[1] === 't') turns[e[0]]++; end = replay(h.full, m.rules); const w = h.result.winner, u = waits(end, w, h.result.hand, end.thrown.filter(x => x.id !== h.result.id)).find(x => x[0] === kindOf(h.result.id)); return { turn: turns[w] + 1, last: u ? u[1] === 1 : false }; }); }
// replay() goes on changing the table, so what is judged later needs a copy of its own.
const copyFor = t => ({ ...copy(t), claim: t.claim });
// Without stopping, for the tests.
export const run = it => { let r; while (!(r = it.next()).done); return r.value; };
