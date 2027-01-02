// The 番數表 as a list to tick. The values are the game's own (../js/text.js). What cannot go together takes each other's place.
import { F } from '../js/text.js';
export { F };
const DRAGONS = ['set31', 'set32', 'set33'], HONOURS = [...DRAGONS, 'seat', 'round', 'dragons2', 'dragons3', 'winds3'];
export const LIMITS = Object.keys(F).filter(k => !F[k][2]), FLOWERS = ['noFlower', 'flower', 'flowerSet'], TWICE = ['flower', 'flowerSet'];
export const PARTS = { shape: ['chows', 'pongs', 'mixedEnds', 'mixed', 'pure'], honours: [...DRAGONS, 'dragons2', 'dragons3', 'seat', 'round', 'winds3'], how: ['concealed', 'self', 'afterKong', 'lastDraw', 'rob', 'lastThrow'] };
const PAIRS = [['chows', ['pongs', 'mixedEnds', ...HONOURS]], ['pongs', ['mixedEnds']], ['mixed', ['pure']], ['pure', ['mixedEnds', ...HONOURS]], ['dragons3', ['dragons2', ...DRAGONS]], ['dragons2', DRAGONS], ['winds3', ['seat', 'round']], ['rob', ['self', 'afterKong', 'lastDraw', 'lastThrow']], ['lastThrow', ['self', 'afterKong', 'lastDraw']], ['noFlower', TWICE]];
const apart = (a, b) => PAIRS.some(([x, l]) => (x === a && l.includes(b)) || (x === b && l.includes(a)));
export const offered = self => ({ ...PARTS, how: PARTS.how.filter(k => self ? !['rob', 'lastThrow'].includes(k) : ['concealed', 'rob', 'lastThrow'].includes(k)) });
// Ticks or unticks one. A flower can count twice, so its second tap adds another.
export function tick(pat, k, self) {
  const had = pat.filter(x => x === k).length; let l = pat.filter(x => x !== k); if (had && !(TWICE.includes(k) && had < 2)) return l;
  if (LIMITS.includes(k)) return [k]; l = l.filter(x => !LIMITS.includes(x) && !apart(x, k)); l.push(...Array(had + 1).fill(k)); if (DRAGONS.every(d => l.includes(d))) l = [...l.filter(x => !DRAGONS.includes(x)), 'dragons3'];
  return self && !l.includes('self') ? ['self', ...l] : l;
}
export const count = pat => pat.reduce((n, k) => n + (F[k]?.[2] ?? 0), 0), isLimit = pat => pat.some(k => LIMITS.includes(k));
// Same ticks after changing between 自摸 and 出銃.
export const fit = (pat, self) => { const ok = new Set([...Object.values(offered(self)).flat(), ...FLOWERS, ...LIMITS]); const l = pat.filter(k => ok.has(k) && k !== 'self'); return self && !isLimit(l) ? ['self', ...l] : l; };
