// One table for four people: dealing, turns, claims, kongs, wins, draws, dealer and round. The state is plain JSON, so a server can
// save it after every move. Only view(s, seat) may ever leave the server: it hides the wall and everyone else's tiles.
import { kindOf, isFlower, score, payment, countOf, MIN } from '../public/js/rules.js';

export const DEFAULTS = { cap: 10, flowers: false, rounds: 1, bao: true, start: 2000 };
const next = i => (i + 1) % 4;
const rnd = s => { let t = s.rng = s.rng + 0x6D2B79F5 | 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const seatWind = (s, i) => (i - s.dealer + 4) % 4;
const byKind = (a, b) => kindOf(a) - kindOf(b) || a - b;
const say = (s, t, seat, more = {}) => { s.ev.push({ n: ++s.evN, t, seat, ...more }); if (s.ev.length > 24) s.ev.shift(); };

export function newMatch(settings = {}, seed = 1, dealer = 0) {
  const set = { ...DEFAULTS, ...settings };
  const s = { set, rng: seed | 0, scores: [0, 0, 0, 0].map(() => set.start), dealer, first: dealer, round: 0, hand: 0, again: 0, ev: [], evN: 0, q: 0 }; // q goes up whenever the table asks something new
  deal(s); return s;
}
export function deal(s, wall = null) {
  if (!wall) { wall = Array.from({ length: s.set.flowers ? 144 : 136 }, (_, i) => i); for (let i = wall.length - 1; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); [wall[i], wall[j]] = [wall[j], wall[i]]; } }
  Object.assign(s, { wall, head: 0, tail: wall.length, hands: [[], [], [], []], melds: [[], [], [], []], flowers: [[], [], [], []], thrown: [], throws: 0, claimed: false,
    phase: 'turn', turn: s.dealer, drawn: null, afterKong: false, justClaimed: false, claim: null, liable: [[], [], [], []], result: null });
  s.hand++; say(s, 'deal', s.dealer);
  for (let r = 0; r < 13; r++) for (let i = 0; i < 4; i++) s.hands[(s.dealer + i) % 4].push(s.wall[s.head++]);
  for (let i = 0; i < 4; i++) { const p = (s.dealer + i) % 4; s.hands[p] = s.hands[p].map(id => settle(s, p, id)); s.hands[p].sort(byKind); }
  draw(s, s.dealer);
}
// A flower is laid out and replaced from the back of the wall.
function settle(s, p, id) { while (id !== null && isFlower(kindOf(id))) { s.flowers[p].push(id); say(s, 'flower', p, { id }); id = s.tail > s.head ? s.wall[--s.tail] : null; } return id; }
function draw(s, p, back = false) {
  s.q++; s.turn = p; s.justClaimed = false; s.claim = null; s.afterKong = back;
  let id = s.head < s.tail ? (back ? s.wall[--s.tail] : s.wall[s.head++]) : null;
  if (id !== null) id = settle(s, p, id);
  if (id === null) return finish(s, null);
  s.hands[p].push(id); s.drawn = id; s.phase = 'turn'; say(s, 'draw', p);
}
export const left = s => s.tail - s.head;

const meldKind = m => ({ type: m.type, k: Math.min(...m.tiles.map(kindOf)) });
export function worth(s, p, winId, { self, rob = false }) {
  const hand = s.hands[p].map(kindOf); if (!self) hand.push(kindOf(winId));
  const quiet = !s.claimed && s.melds.every(m => !m.length);
  return score({ hand, win: kindOf(winId), melds: s.melds[p].map(meldKind), self, rob, seat: seatWind(s, p), round: s.round, flowers: s.flowers[p].map(kindOf), useFlowers: s.set.flowers,
    last: !left(s) && !rob, afterKong: self && s.afterKong, heaven: self && quiet && !s.throws && p === s.dealer, earth: !self && !rob && quiet && s.throws === 1 && p !== s.dealer }, s.set.cap);
}
const enough = (s, w) => !!w && (w.limit || w.raw >= MIN);

// What a player may do now. Null if nothing is being asked of them.
export function options(s, p) {
  if (s.phase === 'turn' && s.turn === p) {
    const o = { throw: true, win: false, kongs: [], short: null }; if (s.justClaimed) return o;
    const w = worth(s, p, s.drawn, { self: true }); o.win = enough(s, w); if (w && !o.win) o.short = w.raw;
    if (left(s)) {
      const c = countOf(s.hands[p].map(kindOf));
      c.forEach((n, k) => { if (n === 4) o.kongs.push({ k, type: 'ckong' }); });
      for (const m of s.melds[p]) if (m.type === 'pong' && c[kindOf(m.tiles[0])]) o.kongs.push({ k: kindOf(m.tiles[0]), type: 'add' });
    }
    return o;
  }
  if (s.phase === 'claim' && s.claim.offers[p] && !s.claim.replies[p]) return s.claim.offers[p];
  return null;
}
function offersFor(s, id, from) {
  const k = kindOf(id), offers = {};
  for (let p = next(from); p !== from; p = next(p)) {
    const c = countOf(s.hands[p].map(kindOf)), w = worth(s, p, id, { self: false }), o = { win: enough(s, w), short: w && !enough(s, w) ? w.raw : null, pong: c[k] >= 2, kong: c[k] === 3 && left(s) > 0, chow: [] };
    if (p === next(from) && k < 27) for (const [a, b] of [[-2, -1], [-1, 1], [1, 2]]) if (Math.floor((k + a) / 9) === Math.floor(k / 9) && Math.floor((k + b) / 9) === Math.floor(k / 9) && k + a >= 0 && c[k + a] && c[k + b]) o.chow.push([k + a, k + b]);
    if (o.win || o.pong || o.kong || o.chow.length) offers[p] = o;
  }
  return offers;
}
const dist = (s, p) => (p - s.claim.from + 4) % 4;
const rank = (s, p, t) => t === 'win' ? 300 - dist(s, p) : t === 'pong' || t === 'kong' ? 200 : t === 'chow' ? 100 : 0;
const hope = (s, p) => { const o = s.claim.offers[p]; return rank(s, p, o.win ? 'win' : o.pong ? 'pong' : 'chow'); };

export function act(s, p, a) {
  const o = options(s, p); if (!o || !a) return false;
  if (s.phase === 'turn') {
    if (a.t === 'throw') {
      const i = s.hands[p].indexOf(a.id); if (i < 0) return false;
      s.hands[p].splice(i, 1); s.hands[p].sort(byKind); s.drawn = null; s.afterKong = false; s.thrown.push({ id: a.id, by: p }); s.throws++; s.q++; say(s, 'throw', p, { id: a.id });
      const offers = offersFor(s, a.id, p);
      s.claim = { id: a.id, from: p, kind: 'throw', offers, replies: {} }; s.phase = Object.keys(offers).length ? 'claim' : 'beat';
      return true;
    }
    if (a.t === 'win' && o.win) { finish(s, { winner: p, self: true, from: null, id: s.drawn }); return true; }
    if (a.t === 'kong') {
      const g = o.kongs.find(x => x.k === a.k); if (!g) return false;
      const mine = s.hands[p].filter(id => kindOf(id) === g.k); s.hands[p] = s.hands[p].filter(id => kindOf(id) !== g.k).sort(byKind); s.drawn = null;
      if (g.type === 'ckong') s.melds[p].push({ type: 'ckong', tiles: mine, from: p });
      else { const m = s.melds[p].find(x => x.type === 'pong' && kindOf(x.tiles[0]) === g.k); m.type = 'kong'; m.added = true; m.tiles.push(mine[0]); }
      say(s, 'kong', p, { k: g.k });
      // An added kong can be robbed. A concealed one only by thirteen orphans.
      const id = mine[0], offers = {};
      for (let q = next(p); q !== p; q = next(q)) { const w = worth(s, q, id, { self: false, rob: true }); if (enough(s, w) && (g.type === 'add' || w.lines[0][0] === 'orphans')) offers[q] = { win: true, rob: true, chow: [] }; }
      if (Object.keys(offers).length) { s.claim = { id, from: p, kind: 'kong', offers, replies: {} }; s.phase = 'claim'; s.q++; } else draw(s, p, true);
      return true;
    }
    return false;
  }
  if (a.t === 'chow' && !o.chow.some(x => x[0] === a.pair?.[0] && x[1] === a.pair?.[1])) return false;
  if (!(a.t === 'pass' || a.t === 'chow' || ((a.t === 'win' || a.t === 'pong' || a.t === 'kong') && o[a.t]))) return false;
  s.claim.replies[p] = a; resolve(s); return true;
}
// Settle a claim as soon as no one still thinking could beat the best answer.
function resolve(s) {
  const c = s.claim, seats = Object.keys(c.offers).map(Number), open = seats.filter(p => !c.replies[p]);
  let best = null; for (const p of seats) if (c.replies[p] && c.replies[p].t !== 'pass') { const r = rank(s, p, c.replies[p].t); if (!best || r > best.r) best = { p, r, a: c.replies[p] }; }
  if (open.some(p => !best || hope(s, p) > best.r)) return;
  if (!best) { if (c.kind === 'kong') draw(s, c.from, true); else s.phase = 'beat'; return; }
  const { p, a } = best;
  if (a.t === 'win') {
    if (c.kind === 'kong') { const m = s.melds[c.from].find(x => x.tiles.includes(c.id)); if (m.added) { m.type = 'pong'; m.added = false; m.tiles = m.tiles.filter(x => x !== c.id); } else { s.melds[c.from] = s.melds[c.from].filter(x => x !== m); s.hands[c.from].push(...m.tiles.filter(x => x !== c.id)); } }
    else s.thrown.pop();
    return finish(s, { winner: p, self: false, rob: c.kind === 'kong', from: c.from, id: c.id });
  }
  const k = kindOf(c.id), take = want => want.map(w => { const i = s.hands[p].findIndex(id => kindOf(id) === w); return s.hands[p].splice(i, 1)[0]; });
  const used = take(a.t === 'chow' ? a.pair : a.t === 'pong' ? [k, k] : [k, k, k]);
  s.thrown.pop(); s.claimed = true;
  s.melds[p].push({ type: a.t, tiles: [...used, c.id].sort(byKind), from: c.from, id: c.id }); say(s, a.t, p, { k, from: c.from });
  owe(s, p, c.from, k, a.t);
  if (a.t === 'kong') return draw(s, p, true);
  s.turn = p; s.phase = 'turn'; s.drawn = null; s.justClaimed = true; s.claim = null; s.q++;
}
// 包牌. Feeding any of these makes the feeder liable: the third dragon set, the fourth wind set, the fourth kong, or a fourth set laid
// down (十二張落地), which counts whatever hand wins. They pay for everyone if the winner then draws the winning tile (自摸), and nothing extra
// if someone throws it. If two people are liable, only the last one to feed pays.
function owe(s, p, from, k, type) {
  if (!s.set.bao) return;
  const kinds = s.melds[p].filter(m => m.type !== 'chow').map(m => kindOf(m.tiles[0])), n = r => kinds.filter(r).length, add = why => s.liable[p].push({ seat: from, why });
  if (type !== 'chow' && k >= 31 && n(x => x >= 31) === 3) add('dragons3');
  if (type !== 'chow' && k >= 27 && k <= 30 && n(x => x >= 27 && x <= 30) === 4) add('winds4');
  if (type === 'kong' && s.melds[p].filter(m => m.type === 'kong' || m.type === 'ckong').length === 4) add('kongs4');
  if (s.melds[p].length === 4) add('twelve');
}
// After a throw that nobody took. The caller waits a moment first, so the table can see the tile.
export function advance(s) { if (s.phase === 'beat') draw(s, next(s.claim.from)); }

function finish(s, r) {
  if (!r) { s.phase = 'over'; s.q++; s.claim = null; s.result = { draw: true, pay: [0, 0, 0, 0] }; say(s, 'empty', s.dealer); return; }
  const w = worth(s, r.winner, r.id, { self: r.self, rob: r.rob });
  // 包牌 is only about a self-draw. If someone threw the winning tile, that person pays as always (set.baoThrow: hands from before 26 December 2026, replayed as they were played)
  const owed = !r.self && !s.set.baoThrow ? [] : s.liable[r.winner].filter(o => o.why === 'twelve' || w.lines.some(l => l[0] === o.why)), last = owed.at(-1), liable = last ? last.seat : null;
  const pay = payment({ faan: w.faan, winner: r.winner, self: r.self, from: r.from, liable });
  s.result = { ...r, ...w, pay, liable, why: last ? owed.find(o => o.seat === last.seat).why : null }; s.scores = s.scores.map((n, i) => n + pay[i]);
  if (r.self) s.hands[r.winner] = s.hands[r.winner].filter(id => id !== r.id);
  s.hands[r.winner].sort(byKind); s.phase = 'over'; s.q++; s.claim = null; say(s, r.self ? 'self' : 'win', r.winner, { from: r.from });
}
// The dealer stays after winning or after a drawn hand. Otherwise the deal moves on, and after all four the round wind changes.
export function nextHand(s) {
  if (s.phase !== 'over') return;
  if (s.result.draw || s.result.winner === s.dealer) s.again++;
  else { s.again = 0; s.dealer = next(s.dealer); if (s.dealer === s.first) { s.round++; if (s.round >= s.set.rounds) { s.phase = 'end'; return; } } }
  deal(s);
}

// The only thing a phone is ever sent.
export function view(s, me) {
  const over = s.phase === 'over' || s.phase === 'end';
  return {
    me, q: s.q, first: s.first, start: s.set.start, phase: s.phase, turn: s.turn, dealer: s.dealer, round: s.round, hand: s.hand, again: s.again, left: left(s), scores: s.scores, thrown: s.thrown, ev: s.ev,
    fresh: s.phase === 'claim' || s.phase === 'beat' ? (s.claim.kind === 'throw' ? s.claim.id : null) : null,
    ask: options(s, me), waiting: s.phase === 'claim' && Object.keys(s.claim.offers).some(p => !s.claim.replies[p]), drawn: s.turn === me ? s.drawn : null, claimed: s.phase === 'claim' ? { id: s.claim.id, from: s.claim.from, kind: s.claim.kind } : null,
    seats: [0, 1, 2, 3].map(p => ({ wind: seatWind(s, p), count: s.hands[p].length, hand: p === me || over ? s.hands[p] : null, melds: s.melds[p], flowers: s.flowers[p], liable: s.liable[p].at(-1)?.seat ?? null })),
    result: s.result,
  };
}
