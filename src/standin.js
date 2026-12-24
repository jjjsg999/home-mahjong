// A very simple stand-in for an empty seat, so one person can try the table. It is not meant to play well, and it sees only what a phone in
// its seat would be sent.
import { kindOf, countOf, suitOf } from '../public/js/rules.js';
export function standIn(v) {
  const o = v.ask; if (!o) return null;
  if (o.win) return { t: 'win' };
  const me = v.seats[v.me], kinds = me.hand.map(kindOf), c = countOf(kinds), n = [0, 0, 0, 0];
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
  let pick = null, low = 1e9;
  for (const id of me.hand) {
    const k = kindOf(id), s = suitOf(k), at = d => k < 27 && Math.floor((k + d) / 9) === s && k + d >= 0 ? c[k + d] : 0;
    const use = (c[k] - 1) * 5 + (at(1) + at(-1)) * 3 + (at(2) + at(-2)) * 1.5 + (s === aim ? 9 : s === 3 ? (good(k) ? 3 : 1) + (c[k] > 1 ? 4 : 0) : 0) + (id % 7) / 100;
    if (use < low) { low = use; pick = id; }
  }
  return { t: 'throw', id: pick };
}
