// 記帳簿: what a game with real tiles is worth, and what one written down looks like. No page or server code here: both use this file, and so do the tests.
// The payment table and the caps are the game's own (../js/rules.js), so there is only one of each.
//
// A game:  { id, t, at, ended, gone, rate (cents for one point), cap, fine (the 番 of a 詐糊), ppl: [{ m, name } x 4], list: [entries] }
// An entry: { id, at, t, x (struck out), k, ... }, seats are 0 to 3:
//   win    w: who won, from: who threw it (null: 自摸), f: 番, by: who pays for all three after a 自摸 (包牌) or null, pat: the patterns, if they were ticked
//   multi  from: who threw it, wins: [[who, 番], ...] two or three of them (一炮多響)
//   fine   w: who called a false win (詐糊)
//   draw   nobody won (和局): no money moves, but it is a hand that was played
// t is when a thing was last changed. That is all merge() needs to bring two copies of the same game together.
import { PAY, CAPS, MIN, payment } from '../js/rules.js';
export { PAY, CAPS, MIN };
export const MOST = 1000, BIG = 250_000; // entries in a game, characters in a saved one
const SEATS = [0, 1, 2, 3];

// ---------- the sums, in points ----------
export const price = (f, cap) => PAY[Math.max(MIN, Math.min(f, cap))]; // [出, 自]
export function points(e, g) {
  if (e.k === 'win') return payment({ faan: Math.max(MIN, Math.min(e.f, g.cap)), winner: e.w, self: e.from === null, from: e.from, liable: e.from === null ? e.by : null });
  const d = [0, 0, 0, 0];
  if (e.k === 'multi') for (const [w, f] of e.wins) { const p = price(f, g.cap)[0]; d[w] += p; d[e.from] -= p; } // the thrower pays each winner in full
  else if (e.k === 'fine') { const p = price(g.fine, g.cap)[1]; for (const i of SEATS) d[i] = i === e.w ? -3 * p : p; }
  return d;
}
export const order = g => g.list.filter(e => !e.x).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
export const totals = g => order(g).reduce((s, e) => { const d = points(e, g); return s.map((n, i) => n + d[i]); }, [0, 0, 0, 0]);
// Who hands what to whom at the end, in as few payments as possible. Two people who cancel out exactly are matched first.
export function settle(pts) {
  const left = [...pts], out = [], pay = (a, b, n) => { left[a] += n; left[b] -= n; out.push([a, b, n]); };
  for (const a of SEATS) if (left[a] < 0) { const b = SEATS.find(b => left[b] === -left[a]); if (b !== undefined) pay(a, b, left[b]); }
  for (;;) { const a = SEATS.reduce((x, i) => left[i] < left[x] ? i : x, 0), b = SEATS.reduce((x, i) => left[i] > left[x] ? i : x, 0); if (left[a] >= 0) return out; pay(a, b, Math.min(-left[a], left[b])); }
}
// What the front page needs of a game.
export const stamp = g => `${g.list.reduce((n, e) => Math.max(n, e.t), g.t)}-${g.list.length}`;
export const sum = g => ({ id: g.id, v: stamp(g), at: g.at, ended: g.ended, gone: g.gone, rate: g.rate, ppl: g.ppl, n: order(g).length, pts: totals(g) });
export const who = p => p.m ? 'm' + p.m : 'n' + p.name;
// Everybody's money over the games that were settled, in cents, the most first. sums: as sum() makes them. names: the group's list, for a name that has changed.
export function running(sums, names = []) {
  const all = new Map(); for (const g of sums) if (g.ended && !g.gone) g.ppl.forEach((p, i) => { const k = who(p), x = all.get(k) ?? { key: k, name: names.find(n => n.id === p.m)?.name ?? p.name, cents: 0, games: 0 }; x.cents += g.pts[i] * g.rate; x.games++; all.set(k, x); });
  return [...all.values()].sort((a, b) => b.cents - a.cents || b.games - a.games);
}

// ---------- two copies of one game ----------
// One device keeps the book, but it may be the phone today and the iPad tomorrow, and either may have been offline. Of everything, the later change counts.
const later = (a, b) => !a ? b : !b ? a : a.t !== b.t ? (a.t > b.t ? a : b) : JSON.stringify(a) > JSON.stringify(b) ? a : b;
export function merge(a, b) {
  if (!a || !b) return a ?? b; const { list: la, ...ha } = a, { list: lb, ...hb } = b, by = new Map(); for (const e of [...la, ...lb]) by.set(e.id, later(by.get(e.id), e));
  return { ...later(ha, hb), list: [...by.values()].sort((x, y) => x.at - y.at || (x.id < y.id ? -1 : 1)) };
}

// ---------- what may be kept ----------
const int = (n, a, b) => Number.isInteger(n) && n >= a && n <= b, seat = n => int(n, 0, 3), time = n => int(n, 1, 9e15), ID = /^[a-z0-9]{8,20}$/, faan = f => int(f, MIN, 60);
export const tidy = t => [...String(t ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').trim()].slice(0, 12).join('');
function entry(e) {
  if (!e || !ID.test(e.id) || !time(e.at) || !time(e.t)) return null; const base = { id: e.id, at: e.at, t: e.t, ...(e.x ? { x: 1 } : {}), k: e.k };
  if (e.k === 'win') { if (!seat(e.w) || !(e.from === null || (seat(e.from) && e.from !== e.w)) || !faan(e.f)) return null; const by = e.from === null && seat(e.by) && e.by !== e.w ? e.by : null, pat = (Array.isArray(e.pat) ? e.pat : []).filter(p => typeof p === 'string' && /^[a-zA-Z0-9]{3,10}$/.test(p)).slice(0, 14); return { ...base, w: e.w, from: e.from, f: e.f, by, ...(pat.length ? { pat } : {}) }; }
  if (e.k === 'multi') { const l = Array.isArray(e.wins) ? e.wins : []; return seat(e.from) && int(l.length, 2, 3) && l.every(x => Array.isArray(x) && seat(x[0]) && x[0] !== e.from && faan(x[1])) && new Set(l.map(x => x[0])).size === l.length ? { ...base, from: e.from, wins: l.map(([w, f]) => [w, f]) } : null; }
  return e.k === 'draw' ? base : e.k === 'fine' && seat(e.w) ? { ...base, w: e.w } : null;
}
// A game as it may be saved, or null. Nothing that is not known here gets through.
export function clean(g) {
  if (!g || !ID.test(g.id) || !time(g.t) || !time(g.at) || !(g.ended === null || time(g.ended)) || !int(g.rate, 1, 1_000_000) || !CAPS.includes(g.cap) || !int(g.fine, MIN, 13) || !Array.isArray(g.ppl) || g.ppl.length !== 4 || !Array.isArray(g.list) || g.list.length > MOST) return null;
  const ppl = g.ppl.map(p => ({ m: int(p?.m, 1, 999) ? p.m : 0, name: tidy(p?.name) })), list = g.list.map(entry); if (ppl.some(p => !p.name) || new Set(ppl.map(who)).size < 4 || list.some(e => !e) || new Set(list.map(e => e.id)).size < list.length) return null;
  return { id: g.id, t: g.t, at: g.at, ended: g.ended, gone: g.gone === true, rate: g.rate, cap: g.cap, fine: Math.min(g.fine, g.cap), ppl, list };
}
