// 雀王榜: the rankings, worked out from the matches that count (two or more real people). A match that was not finished brings points, but no places. No page or server code here, so
// Node can test it. The rules are written out for the players in the guide on the page (t().guide in text.js): change both together.
// A person is their number on the group's list, or, for someone who is not on it, the name they typed.
export const keyOf = r => r.m ? 'm' + r.m : 'n' + r.name;
// Olympic style decides the 雀王: most 1st places, then 2nd, then 3rd, then points. The most points alone decides the 大贏家.
export const ORDER = { place: (a, b) => b.g[0] - a.g[0] || b.g[1] - a.g[1] || b.g[2] - a.g[2] || b.pts - a.pts, money: (a, b) => b.pts - a.pts };
const ranked = (l, by) => { const s = [...l].sort((a, b) => ORDER[by](a, b) || a.first - b.first); s.forEach((r, i) => { r.rank = i && !ORDER[by](s[i - 1], r) ? s[i - 1].rank : i + 1; }); return s; };
// since: only matches begun at or after this time. without: leave one match out, to see how things stood before it.
// family: the people on the group's list, who compete. guests: everyone else, ranked apart.
export function standings(board, { by = 'place', since = 0, without = '' } = {}) {
  const names = new Map(board.names.map(n => ['m' + n.id, n.name])), all = new Map();
  for (const m of [...board.matches].sort((a, b) => a.at - b.at)) { if (!m.counts || m.at < since || m.id === without) continue;
    for (const r of m.results) { const k = keyOf(r); if (!all.has(k)) all.set(k, { key: k, name: names.get(k) ?? r.name, g: [0, 0, 0, 0], m: 0, pts: 0, first: all.size }); const p = all.get(k); p.m++; p.pts += r.pts; if (r.place) p.g[r.place - 1]++; } }
  const list = [...all.values()], on = list.filter(p => names.has(p.key)), off = list.filter(p => !names.has(p.key)), top = k => { const s = ranked(on.map(p => ({ ...p })), k); return s[0] ?? null; };
  return { family: ranked(on, by), guests: ranked(off, by), king: [top('place')].find(p => p?.g.some(Boolean)) ?? null, rich: top('money') }; // nobody is 雀王 before a match has been finished
}
// What one match changed: everyone's rank now and how far they moved, and whether a title changed hands.
export function changes(board, id) {
  const was = standings(board, { without: id }), now = standings(board), old = new Map(was.family.map(p => [p.key, p.rank]));
  return { first: !was.king && !!now.king, rows: now.family.map(p => ({ ...p, up: old.has(p.key) ? old.get(p.key) - p.rank : null })), king: now.king, rich: now.rich, newKing: !!now.king && now.king.key !== was.king?.key, newRich: !!now.rich && now.rich.key !== was.rich?.key };
}
// The start of this year and of this month, by the clock of the phone that is looking.
export const since = (what, now = new Date()) => what === 'year' ? new Date(now.getFullYear(), 0, 1).getTime() : what === 'month' ? new Date(now.getFullYear(), now.getMonth(), 1).getTime() : 0;
