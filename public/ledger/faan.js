// The 番數表 as a list to tick. What each pattern counts comes from the game's table (tables.js). What cannot go together takes each other's place.
import { KEYS, base, val, count, isLimit } from './tables.js';
export { count, isLimit };
const OURS = base('ours'), DRAGONS = ['set31', 'set32', 'set33'], HONOURS = [...DRAGONS, 'seat', 'round', 'dragons2', 'dragons3', 'winds3'], FLOWERS = ['noFlower', 'flower', 'flowerSet', 'flowers7', 'flowers8'], TWICE = ['flower', 'flowerSet'], SETS = ['chows', 'pongs', 'mixedEnds', ...HONOURS];
const PARTS = { shape: ['chows', 'pongs', 'mixedEnds', 'mixed', 'pure', 'pairs7'], honours: [...DRAGONS, 'dragons2', 'dragons3', 'seat', 'round', 'winds3'], how: ['concealed', 'self', 'afterKong', 'lastDraw', 'rob', 'lastThrow'] }, KNOWN = [...Object.values(PARTS).flat(), ...FLOWERS];
// The last ones matter only in a table where such a hand has a number of 番 of its own instead of 爆棚.
const PAIRS = [['chows', ['pongs', 'mixedEnds', ...HONOURS]], ['pongs', ['mixedEnds']], ['mixed', ['pure']], ['pure', ['mixedEnds', ...HONOURS]], ['dragons3', ['dragons2', ...DRAGONS]], ['dragons2', DRAGONS], ['winds3', ['seat', 'round']], ['rob', ['self', 'afterKong', 'lastDraw', 'lastThrow']], ['lastThrow', ['self', 'afterKong', 'lastDraw']], ['noFlower', TWICE],
  ['pairs7', SETS], ['flowers7', ['noFlower', ...TWICE]], ['flowers8', ['flowers7', 'noFlower', ...TWICE]], ['hidden4', ['chows', 'pongs', 'concealed', 'pairs7']], ['kongs4', ['chows', 'pongs', 'pairs7', 'hidden4']], ['winds4', ['chows', 'pongs', 'pure', 'pairs7', ...HONOURS]], ['honours', ['chows', 'pongs', 'mixed', 'pure', 'mixedEnds']], ['ends', [...SETS, 'mixed', 'pure', 'pairs7']], ['gates', [...SETS, 'mixed', 'pure', 'concealed', 'pairs7', 'hidden4']], ['orphans', [...SETS, 'mixed', 'pure', 'concealed', 'pairs7', 'honours', 'ends', 'gates', 'hidden4', 'kongs4', 'winds4']], ['heaven', ['earth']]];
const apart = (a, b) => PAIRS.some(([x, l]) => (x === a && l.includes(b)) || (x === b && l.includes(a)));
// Everything that this table counts, in groups. limits: what is 爆棚 there. own: the group's own patterns.
export function offered(self, tab = OURS) {
  const on = k => val(tab, k) !== null && val(tab, k) !== undefined, plain = l => l.filter(k => on(k) && val(tab, k) !== 'L'), all = [...KEYS, ...tab.own.map(o => o.k)];
  return { shape: plain([...PARTS.shape, ...KEYS.filter(k => !KNOWN.includes(k))]), honours: plain(PARTS.honours), how: plain(PARTS.how).filter(k => self ? !['rob', 'lastThrow'].includes(k) : ['concealed', 'rob', 'lastThrow'].includes(k)), flowers: plain(FLOWERS), own: plain(tab.own.map(o => o.k)), limits: all.filter(k => val(tab, k) === 'L') };
}
// Ticks or unticks one. A flower can count twice, so its second tap adds another.
export function tick(pat, k, self, tab = OURS) {
  const lim = x => val(tab, x) === 'L', had = pat.filter(x => x === k).length; let l = pat.filter(x => x !== k); if (had && !(TWICE.includes(k) && had < 2)) return l;
  if (lim(k)) return [k]; l = l.filter(x => !lim(x) && !apart(x, k)); l.push(...Array(had + 1).fill(k)); if (DRAGONS.every(d => l.includes(d)) && val(tab, 'dragons3') !== null) { l = l.filter(x => !DRAGONS.includes(x)); if (lim('dragons3')) return ['dragons3']; l.push('dragons3'); }
  return self && !l.includes('self') && offered(true, tab).how.includes('self') ? ['self', ...l] : l;
}
// The same ticks after changing between 自摸 and 出銃.
export const fit = (pat, self, tab = OURS) => { const o = offered(self, tab), ok = new Set(Object.values(o).flat()), l = pat.filter(k => ok.has(k) && k !== 'self'); return o.how.includes('self') && !isLimit(l, tab) ? ['self', ...l] : l; };
