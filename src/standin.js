// The computer players. They fill empty seats, and play for people who have left or are resting. A computer sees only what a phone in its
// seat would be sent: v is that view. Two levels, chosen by the host:
//   easy    collects one suit and good honours, and avoids feeding a set that would make it pay alone (包牌). A beginner can beat it.
//   strong  weighs every way its hand could still reach 3 faan, how likely each is with the tiles still unseen, and what it pays, against
//           the risk that a throw is wanted by someone who looks close to winning.
import { kindOf, countOf, suitOf, PAY } from '../public/js/rules.js';
export const LEVELS = ['easy', 'strong'];
export const standIn = (v, { level = 'easy', set = {} } = {}) => !v.ask ? null : v.ask.win ? { t: 'win' } : level === 'strong' ? strong(v, set) : easy(v, set);

export const meldKind = m => Math.min(...m.tiles.map(kindOf)), next = i => (i + 1) % 4;
// How many of each kind this seat cannot see: not in its hand, not thrown, not laid down.
function unseen(v) { const u = new Array(34).fill(4), see = id => { const k = kindOf(id); if (k < 34) u[k]--; }; v.seats[v.me].hand.forEach(see); v.thrown.forEach(t => see(t.id)); for (const s of v.seats) for (const m of s.melds) m.tiles.forEach(see); return u; }
// Could throwing k let p lay down a set that makes the thrower pay for the whole win? u: unseen copies.
function feeds(v, p, k, u) {
  const l = v.seats[p].melds, sets = l.filter(m => m.type !== 'chow').map(meldKind), n = f => sets.filter(f).length, pong = u[k] >= 2;
  const chow = p === next(v.me) && k < 27 && [[-2, -1], [-1, 1], [1, 2]].some(([a, b]) => [a, b].every(d => k + d >= 0 && Math.floor((k + d) / 9) === Math.floor(k / 9) && u[k + d] > 0));
  return { fourth: l.length === 3 && (pong || chow), dragons: pong && k >= 31 && n(x => x >= 31) === 2, winds: pong && k >= 27 && k < 31 && n(x => x >= 27 && x < 31) === 3 };
}
const others = v => [1, 2, 3].map(d => (v.me + d) % 4);

/* ---------- easy ---------- */
function easy(v, set) {
  const o = v.ask, me = v.seats[v.me], kinds = me.hand.map(kindOf), c = countOf(kinds), n = [0, 0, 0, 0];
  for (const k of kinds) n[suitOf(k)]++;
  for (const m of me.melds) { const s = suitOf(kindOf(m.tiles[0])); if (s < 3) n[s] += 9; }
  const aim = n.indexOf(Math.max(...n.slice(0, 3))), good = k => k >= 31 || k === 27 + me.wind || k === 27 + v.round;
  if (!o.throw) {
    const k = kindOf(v.claimed.id);
    if ((o.pong || o.kong) && (good(k) || suitOf(k) === aim)) return { t: o.kong ? 'kong' : 'pong' };
    if (o.chow?.length && suitOf(k) === aim && n[aim] >= 7) return { t: 'chow', pair: o.chow[0] };
    return { t: 'pass' };
  }
  if (o.kongs.length) return { t: 'kong', k: o.kongs[0].k };
  const u = unseen(v), shown = others(v).map(p => [p, new Set(v.seats[p].melds.map(meldKind).filter(x => x < 27).map(suitOf))]);
  // a tile of a suit they have shown, or an honour, that could be their fourth set
  const risky = set.bao === false ? () => false : k => shown.some(([p, suits]) => { const f = feeds(v, p, k, u); return f.dragons || f.winds || (f.fourth && (k >= 27 || !suits.size || suits.has(suitOf(k)))); });
  let pick = null, low = 1e9;
  for (const id of me.hand) {
    const k = kindOf(id), s = suitOf(k), at = d => k < 27 && Math.floor((k + d) / 9) === s && k + d >= 0 ? c[k + d] : 0;
    const use = (c[k] - 1) * 5 + (at(1) + at(-1)) * 3 + (at(2) + at(-2)) * 1.5 + (s === aim ? 9 : s === 3 ? (good(k) ? 3 : 1) + (c[k] > 1 ? 4 : 0) : 0) + (risky(k) ? T.easy : 0) + (id % 7) / 100;
    if (use < low) { low = use; pick = id; }
  }
  return { t: 'throw', id: pick };
}

/* ---------- strong: what a hand is worth ---------- */
// Every finished hand that could still be reached is counted, each by how likely its missing tiles are to come. That is done suit by suit:
// a table holds the weight of all ways to take `a` sets and `b` pairs from a suit, at (a * 2 + b) * 4 + flag (1: has a run, 2: has a triplet).
// Plain arrays throughout, because this runs for every tile that could be thrown.
export const T = { draw: .5, out: .22, k: 1.5, self: .45, keep: .85, risk: 1, bao: 1, claim: .9, easy: 5 }; // tuned by playing thousands of hands
const CUT = 1e-7, ST = 360; let A = new Float64Array(ST), B = new Float64Array(ST);
function suitTable(c, u, at, n, w) { // walk the nine kinds. State: runs begun one and two kinds ago (0-2 each), sets and pairs so far, flag
  A.fill(0); A[0] = 1; const { tile, trio } = w;
  for (let i = 0; i < 9; i++) {
    const h = c[at + i], un = u[at + i], runs = i < 7 ? 2 : 0, rw = i < 7 ? (c[at + i] && c[at + i + 1] && c[at + i + 2] ? 1 : w.run) : 1; B.fill(0);
    for (let s = 0; s < ST; s++) { const g0 = A[s]; if (g0 === 0) continue; const f = s & 3, b = s >> 2 & 1, a = (s >> 3) % 5, xy = (s / 40) | 0, y = xy % 3, x = (xy / 3) | 0; let g1 = g0;
      for (let z = 0; z <= runs && a + z <= n; z++, g1 *= rw) for (let p = 0; p < 2 && a + z + p <= n; p++) for (let q = 0; q + b < 2; q++) {
        const miss = x + y + z + 3 * p + 2 * q - h; if (miss + h > 4 || miss > un) break; let g = g1; if (miss > 0) g *= tile[miss * 5 + un]; if (p && h < 3) g *= trio; if (g < CUT) continue;
        B[(z * 3 + x) * 40 + (a + z + p) * 8 + (b + q) * 4 + (f | (z ? 1 : 0) | (p ? 2 : 0))] += g; } }
    const t = A; A = B; B = t;
  }
  const at0 = [], wt = []; for (let k = 0; k < 40; k++) { let g = 0; for (let j = k; j < ST; j += 40) g += A[j]; if (g > CUT) { at0.push(k); wt.push(g); } } return { at: at0, wt };
}
// Honours: the same, but with the faan they bring, at (a * 2 + b) * 16 + faan. had: dragon sets already laid down.
const H = new Float64Array(160);
function honourTable(c, u, n, w, val, had) {
  H.fill(0); const { tile, trio } = w;
  const walk = (i, a, b, faan, dr, pairDr, g) => {
    if (i === 7) { const d = dr + had, f = d >= 3 ? faan + 5 : d === 2 && pairDr ? faan + 3 : faan; H[(a * 2 + b) * 16 + (f > 15 ? 15 : f)] += g; return; }
    const h = c[27 + i], un = u[27 + i], m3 = 3 - h, m2 = 2 - h; walk(i + 1, a, b, faan, dr, pairDr, g);
    if (a < n && m3 <= un) { const x = m3 > 0 ? g * tile[m3 * 5 + un] * trio : g; if (x > 1e-5) walk(i + 1, a + 1, b, faan + val[i], i > 3 ? dr + 1 : dr, pairDr, x); }
    if (!b && m2 <= un) { const x = m2 > 0 ? g * tile[m2 * 5 + un] : g; if (x > 1e-5) walk(i + 1, a, 1, faan, dr, pairDr || i > 3, x); }
  }; walk(0, 0, 0, 0, 0, false, 1); const at = [], wt = []; for (let k = 0; k < 160; k++) if (H[k] > 0) { at.push(k); wt.push(H[k]); } return { at, wt };
}
// Chances for the tiles still missing, from how many draws are left. tile[missing * 5 + unseen]; trio and run: how much easier the last tile of a set is, because it can be claimed.
function chances(v, u) {
  const all = u.reduce((a, b) => a + b, 0) || 1, p = Math.max(.004, Math.min(.9, v.left / 4 / all * T.draw)), out = (1 - p) * T.out * Math.min(1, v.left / 60 + .15), tile = new Float64Array(25);
  for (let m = 1; m < 5; m++) for (let n = 0; n < 5; n++) tile[m * 5 + n] = (m === 1 ? n : m === 2 ? n * (n - 1) / 2 : m === 3 ? n * (n - 1) * (n - 2) / 6 : n === 4 ? 1 : 0) * p ** m;
  return { tile, trio: 1 + out / p, run: 1 + out / p / 3, p };
}
const pay = (f, cap) => PAY[Math.max(3, Math.min(f, cap, 13))][0], ENDS = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
const X = [new Float64Array(320), new Float64Array(320)]; // (sets, pair, flag, which suits), while the three suits are put together
export class Mind {
  constructor(v, set) {
    this.v = v; this.cap = set.cap ?? 10; this.u = unseen(v); this.w = chances(v, this.u); this.memo = new Map(); const me = v.seats[v.me], f = me.flowers.map(kindOf); this.val = [0, 1, 2, 3].map(i => (i === me.wind ? 1 : 0) + (i === v.round ? 1 : 0)).concat(1, 1, 1);
    this.fl = !set.flowers ? 0 : !f.length ? 1 : [34, 38].reduce((n, b) => n + ([0, 1, 2, 3].every(i => f.includes(b + i)) ? 2 : f.includes(b + me.wind) ? 1 : 0), 0);
  }
  part(c, s, n, had) { let k = (s * 5 + n) * 4 + had; for (let i = 0; i < (s < 3 ? 9 : 7); i++) k = k * 5 + c[s * 9 + i]; let t = this.memo.get(k); if (!t) this.memo.set(k, t = s < 3 ? suitTable(c, this.u, s * 9, n, this.w) : honourTable(c, this.u, n, this.w, this.val, had)); return t; }
  // What a finished hand of so many faan brings: by someone's throw or an own draw, still concealed or not. Under 3 faan it is nothing.
  price(faan, limit, open) {
    const cap = this.cap, val = q => limit ? pay(cap, cap) : faan + q < 3 ? 0 : pay(faan + q, cap), s = T.self, one = q => (1 - s) * val(q) + s * 1.5 * val(q + 1); return open ? one(0) : (1 - T.keep) * one(0) + T.keep * one(1);
  }
  // What the hand c (counts, without the tile about to be thrown) is worth together with these melds: the points it can expect to win.
  worth(c, melds) {
    const n = 4 - melds.length, open = melds.some(m => m.type !== 'ckong'); let had = 0, base = this.fl, fl0 = 0, used = 0, hon = false;
    for (const m of melds) { fl0 |= m.type === 'chow' ? 1 : 2; if (m.k < 27) used |= 1 << Math.floor(m.k / 9); else { hon = true; base += this.val[m.k - 27]; if (m.k > 30) had++; } }
    let now = X[0], more = X[1]; now.fill(0); now[used] = 1;
    for (let s = 0; s < 3; s++) { const t = this.part(c, s, n, 0); more.fill(0); for (let k = 0; k < 320; k++) { const g = now[k]; if (g === 0) continue; const ab = k >> 5, a = ab >> 1, b = ab & 1;
      for (let j = 0; j < t.at.length; j++) { const q = t.at[j], qa = q >> 3; if (a + qa > n || b && q & 4) continue; const x = g * t.wt[j]; if (x > CUT) more[k + (q >> 2 << 5) | (q & 3) << 3 | (q >> 2 ? 1 << s : 0)] += x; } } const h = now; now = more; more = h; }
    const hs = this.part(c, 3, n, Math.min(3, had)); let sum = 0, points = 0;
    for (let k = 0; k < 320; k++) { const g = now[k]; if (g === 0) continue; const ab = k >> 5, m = k & 7, suits = (m & 1) + (m >> 1 & 1) + (m >> 2 & 1);
      for (let j = 0; j < hs.at.length; j++) { const q = hs.at[j], hab = q >> 4; if (ab + hab !== n * 2 + 1 || ab & hab & 1) continue; const f = k >> 3 & 3 | fl0 | (hab > 1 ? 2 : 0); let faan = base + (q & 15);
        if (suits === 1) faan += hon || hab ? 3 : 7; if (f === 2) faan += 3; else if (f === 1) faan += 1; const id = (faan * 2 + (suits ? 0 : 1)) * 2 + (open ? 1 : 0); let pr = this.memo.get(-1 - id); if (pr === undefined) this.memo.set(-1 - id, pr = this.price(faan, !suits, open));
        if (pr) { const x = g * hs.wt[j]; sum += x; points += x * pr; } } }
    if (!melds.length) { let g = ENDS.some(k => c[k] > 1) ? 1 : this.w.p * 32; for (const k of ENDS) if (!c[k]) g *= this.w.tile[5 + this.u[k]]; if (g > CUT) { sum += g; points += g * pay(this.cap, this.cap); } }
    return sum ? points / (sum + T.k) : 0;
  }
}
/* ---------- strong: what a throw may cost ---------- */
// How often a throw completes the hand of someone with 0-4 sets laid down, early to late in the hand, and how much more or less likely each kind
// of tile is. Counted from 90,000 throws in simulated matches.
const READY = [[0, .0002, .0005, .002], [.0001, .0004, .002, .005], [.0004, .001, .005, .007], [.005, .009, .014, .015], [.035, .035, .035, .035]];
export function danger(v, set, u, k) {
  const late = Math.max(0, Math.min(3, Math.floor((1 - v.left / 84) * 4))), cap = set.cap ?? 10, honour = k >= 27; let cost = 0;
  for (const p of others(v)) {
    const q = v.seats[p], l = q.melds, kinds = l.map(meldKind), suits = new Set(kinds.filter(x => x < 27).map(suitOf)), theirs = v.thrown.filter(t => t.by === p).map(t => kindOf(t.id));
    const flush = suits.size <= 1 && l.length >= 2 ? [...suits][0] ?? 3 : -1; let r = READY[Math.min(4, l.length)][late];
    if (honour) r *= [0, .4, 1, 1.6, 1][u[k]] * (flush >= 0 ? 1 : 2); else if (!u[k]) r *= .7;
    if (!honour && flush >= 0) r *= flush === 3 || suitOf(k) === flush ? 2.7 : .02; if (theirs.includes(k)) r *= .15; else if (!honour && theirs.filter(x => suitOf(x) === suitOf(k)).length > 3) r *= .5;
    // what it would pay: the faan their sets already show, and rarely less than four
    const some = pay(Math.max(4, kinds.filter((x, i) => l[i].type !== 'chow' && (x >= 31 || x === 27 + q.wind || x === 27 + v.round)).length + (flush >= 0 ? 3 : 0) + (l.length > 1 && l.every(m => m.type !== 'chow') ? 2 : 0) + 1), cap);
    cost += r * some * T.risk;
    if (set.bao !== false) { const w = feeds(v, p, k, u); if (w.fourth) cost += T.bao * (!honour && flush >= 0 && flush < 3 && suitOf(k) !== flush ? .005 : theirs.includes(k) ? .02 : .08) * .2 * some; if (w.dragons || w.winds) cost += T.bao * .035 * pay(8, cap); } // 包牌 costs only if they then draw the winning tile themselves
  }
  return cost;
}
function strong(v, set) {
  const o = v.ask, me = v.seats[v.me], mind = new Mind(v, set), c = countOf(me.hand.map(kindOf)), melds = me.melds.map(m => ({ type: m.type, k: meldKind(m) })), risk = new Map();
  const cost = k => { if (!risk.has(k)) risk.set(k, danger(v, set, mind.u, k)); return risk.get(k); };
  const best = (h, l) => { let top = null; for (let k = 0; k < 34; k++) { if (!h[k]) continue; h[k]--; const e = mind.worth(h, l) - cost(k); h[k]++; if (!top || e > top.e) top = { e, k }; } return top; };
  if (o.throw) {
    let top = best(c, melds);
    for (const g of o.kongs) { const h = [...c], l = melds.map(m => ({ ...m })); if (g.type === 'ckong') { h[g.k] = 0; l.push({ type: 'ckong', k: g.k }); } else { h[g.k]--; l.find(m => m.k === g.k && m.type === 'pong').type = 'kong'; } const e = mind.worth(h, l) * 1.12; if (e >= top.e) return { t: 'kong', k: g.k }; }
    return { t: 'throw', id: me.hand.find(id => kindOf(id) === top.k) };
  }
  const k = kindOf(v.claimed.id), stay = mind.worth(c, melds) - Math.min(...me.hand.map(id => cost(kindOf(id)))); let top = { e: stay * T.claim + .02, a: { t: 'pass' } };
  const offer = (take, m, a, bonus = 1) => { const h = [...c]; for (const x of take) h[x]--; const b = m.type === 'kong' ? { e: mind.worth(h, [...melds, m]) * 1.1 } : best(h, [...melds, m]); if (b && b.e * bonus > top.e) top = { e: b.e * bonus, a }; };
  if (o.pong) offer([k, k], { type: 'pong', k }, { t: 'pong' }); if (o.kong) offer([k, k, k], { type: 'kong', k }, { t: 'kong' }); for (const pair of o.chow || []) offer(pair, { type: 'chow', k: Math.min(k, ...pair) }, { t: 'chow', pair });
  return top.a;
}
