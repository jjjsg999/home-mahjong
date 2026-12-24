// Hong Kong 13-tile mahjong: tiles, winning shapes, faan and points. No browser or server code, so Node can test it.
// Kinds: 0-8 characters, 9-17 dots, 18-26 bamboo, 27-30 East South West North, 31 red, 32 green, 33 white,
// 34-37 flowers 1-4, 38-41 seasons 1-4. Tile ids are 0-143, so each of the four copies has its own id.
export const kindOf = id => id < 136 ? id >> 2 : id - 102;
export const isFlower = k => k >= 34, isHonour = k => k >= 27 && k < 34, isEnd = k => k < 27 && (k % 9 === 0 || k % 9 === 8);
export const suitOf = k => k < 27 ? Math.floor(k / 9) : 3;
const ORPHANS = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
export const countOf = kinds => { const c = new Array(34).fill(0); for (const k of kinds) c[k]++; return c; };

// Every way to split the counts into `sets` sets and one pair. A set is {t:'chow'|'pong', k}, k being its lowest tile.
export function splits(c, sets) {
  const out = [], now = [];
  const walk = (from, left) => {
    let k = from; while (k < 34 && !c[k]) k++;
    if (k === 34) { if (!left) out.push(now.slice()); return; }
    if (!left) return;
    if (c[k] >= 3) { c[k] -= 3; now.push({ t: 'pong', k }); walk(k, left - 1); now.pop(); c[k] += 3; }
    if (k < 27 && k % 9 < 7 && c[k + 1] && c[k + 2]) {
      c[k]--; c[k + 1]--; c[k + 2]--; now.push({ t: 'chow', k }); walk(k, left - 1); now.pop(); c[k]++; c[k + 1]++; c[k + 2]++;
    }
  };
  const all = [];
  for (let p = 0; p < 34; p++) if (c[p] >= 2) { c[p] -= 2; out.length = 0; walk(0, sets); for (const s of out) all.push({ pair: p, sets: s }); c[p] += 2; }
  return all;
}
export const thirteen = c => ORPHANS.every(k => c[k]) && ORPHANS.reduce((n, k) => n + c[k], 0) === 14;
export const complete = (kinds, melds) => { const c = countOf(kinds); return (!melds && thirteen(c)) || splits(c, 4 - melds).length > 0; };

// h: {hand: kinds in the hand with the winning tile, win: its kind, melds: [{type, k}], self, seat, round (winds 0-3), flowers: kinds,
//     useFlowers, last, afterKong, rob, heaven, earth}. Returns null if it is no winning shape, otherwise
// {raw: the full count, faan: what it pays (never above the cap), limit: a limit hand (爆棚牌), which always pays the cap, lines: [[name, faan]]}.
export function score(h, cap = 10) {
  const c = countOf(h.hand), concealed = h.melds.every(m => m.type === 'ckong'); let best = null;
  const offer = r => { if (!best || (r.limit && !best.limit) || (r.limit === best.limit && r.raw > best.raw)) best = r; };
  if (!h.melds.length && thirteen(c)) offer({ limit: true, raw: 0, lines: [['orphans', 0]] });
  for (const s of splits(c, 4 - h.melds.length)) offer(count(h, s, c, concealed));
  if (!best) return null;
  return best.limit ? { limit: true, raw: cap, faan: cap, lines: best.lines } : { ...best, faan: Math.min(best.raw, cap) };
}
function count(h, s, c, concealed) {
  const sets = [...s.sets.map(x => ({ ...x, own: true })), ...h.melds.map(m => ({ t: m.type === 'chow' ? 'chow' : 'pong', k: m.k, kong: m.type !== 'chow' && m.type !== 'pong', own: m.type === 'ckong' }))];
  const pongs = sets.filter(x => x.t === 'pong'), has = k => pongs.some(x => x.k === k);
  const all = [s.pair, ...sets.flatMap(x => x.t === 'chow' ? [x.k, x.k + 1, x.k + 2] : [x.k])];
  const suits = new Set(all.filter(k => k < 27).map(suitOf)), honours = all.some(isHonour);
  const winds = [27, 28, 29, 30].filter(has).length, dragons = [31, 32, 33].filter(has).length, allPongs = pongs.length === 4;
  // limit hands stand alone
  const limit = [];
  if (h.heaven) limit.push('heaven'); if (h.earth) limit.push('earth');
  if (sets.filter(x => x.kong).length === 4) limit.push('kongs4');
  if (winds === 4) limit.push('winds4');
  if (!suits.size) limit.push('honours');
  if (allPongs && all.every(isEnd)) limit.push('ends');
  if (!h.melds.length && suits.size === 1 && !honours) { const b = [...suits][0] * 9; if ([3, 1, 1, 1, 1, 1, 1, 1, 3].every((n, i) => c[b + i] >= n)) limit.push('gates'); }
  if (allPongs && sets.every(x => x.own) && (h.self || h.win === s.pair)) limit.push('hidden4');
  if (limit.length) return { limit: true, raw: 0, lines: limit.map(n => [n, 0]) };
  const l = [];
  if (dragons === 3) l.push(['dragons3', 8]);
  else if (dragons === 2 && s.pair >= 31) l.push(['dragons2', 5]);
  else for (const k of [31, 32, 33]) if (has(k)) l.push(['set' + k, 1]);
  if (winds === 3 && s.pair >= 27 && s.pair <= 30) l.push(['winds3', 6]);
  else { if (has(27 + h.seat)) l.push(['seat', 1]); if (has(27 + h.round)) l.push(['round', 1]); }
  if (allPongs) l.push(all.every(k => isEnd(k) || isHonour(k)) ? ['mixedEnds', 4] : ['pongs', 3]);
  if (!pongs.length) l.push(['chows', 1]);
  if (suits.size === 1) l.push(honours ? ['mixed', 3] : ['pure', 7]);
  if (concealed) l.push(['concealed', 1]);
  if (h.self) l.push(['self', 1]);
  if (h.afterKong) l.push(['afterKong', 1]);
  if (h.rob) l.push(['rob', 1]);
  if (h.last) l.push([h.self ? 'lastDraw' : 'lastThrow', 1]);
  if (h.useFlowers) {
    if (!h.flowers.length) l.push(['noFlower', 1]);
    for (const b of [34, 38]) {
      if ([0, 1, 2, 3].every(i => h.flowers.includes(b + i))) l.push(['flowerSet', 2]);
      else if (h.flowers.includes(b + h.seat)) l.push(['flower', 1]);
    }
  }
  return { limit: false, raw: l.reduce((n, x) => n + x[1], 0), lines: l };
}

// The family's own payment table: [出, 自]. 出: the thrower alone pays this. 自: each of the three others pays this.
export const MIN = 3, CAPS = [3, 10, 13];
export const PAY = { 3: [16, 8], 4: [24, 12], 5: [32, 16], 6: [48, 24], 7: [64, 32], 8: [96, 48], 9: [128, 64], 10: [192, 96], 11: [256, 128], 12: [384, 192], 13: [512, 256] };
export function payment({ faan, winner, self, from, liable = null }) {
  const [thrown, drawn] = PAY[faan], d = [0, 0, 0, 0];
  if (liable !== null && liable !== winner) d[liable] = -(self ? 3 * drawn : thrown); // 包牌: one person pays everything
  else if (self) { for (let i = 0; i < 4; i++) if (i !== winner) d[i] = -drawn; } else d[from] = -thrown;
  d[winner] = -d.reduce((a, b) => a + b, 0);
  return d;
}
