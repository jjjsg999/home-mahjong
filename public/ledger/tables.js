// A 番數表 as the 記帳簿 uses it: what each number of 番 pays, where it starts and stops, who pays for a thrown win, what each pattern counts, and what a
// 詐糊 costs. Three come with the page; a group can change copies of them and save those. A game keeps its own copy, so changing a saved one never
// changes an old game. The family's table and the patterns are the main game's (../js/), which knows nothing of the others. No page code here.
//
// { id, name, t, min, cap, pay: [[出, 自 from each], ...] for 0 to 13 番, split (半銃), fine: { f, out }, pats: { pattern: 番, 'L' (爆棚) or null }, own: [{ k, name, v }] }
import { PAY } from '../js/rules.js';
import { F } from '../js/text.js';
export const TOP = 13, NUMS = [...Array(TOP + 1).keys()], MINS = [0, 1, 2, 3, 4, 5], OWN = 8;
const EXTRA = { pairs7: ['Seven pairs', '七對子'], flowers7: ['Seven flowers', '花糊'], flowers8: ['All eight flowers', '大花糊'] }; // not in the game, so not counted unless a group says so
const NAMES = { ...F, ...EXTRA }; export const KEYS = Object.keys(NAMES);
export const PATS = Object.fromEntries(KEYS.map(k => [k, F[k] ? F[k][2] || 'L' : null]));
// 半辣上: doubles up to 4 番, then every two 番. The family's own climbs the same way but starts that one 番 sooner. 辣辣上: doubles every 番.
const slow = f => f <= 4 ? 2 ** f : f % 2 ? 24 * 2 ** ((f - 5) / 2) : 16 * 2 ** ((f - 4) / 2);
export const CURVES = { ours: f => PAY[f]?.[0] ?? slow(f + 1), half: f => 2 * slow(f), full: f => 2 ** (f + 1) }, PRESETS = Object.keys(CURVES);
export const curve = id => NUMS.map(f => [CURVES[id](f), CURVES[id](f) / 2]);
export const base = id => ({ id, name: '', t: 1, min: 3, cap: 10, pay: curve(id), split: false, fine: { f: 10, out: false }, pats: { ...PATS }, own: [] });
const OURS = base('ours');
// The table of a game. The first games were written down before there was a choice: theirs is the family's.
export const tabOf = g => g.tab ?? { ...OURS, cap: g.cap, fine: { f: g.fine, out: false } };

export const val = (tab, k) => k in tab.pats ? tab.pats[k] : tab.own.find(o => o.k === k)?.v;
export const label = (tab, k, lang) => NAMES[k]?.[lang === 'zh' ? 1 : 0] ?? tab.own.find(o => o.k === k)?.name ?? '';
export const count = (pat, tab = OURS) => pat.reduce((n, k) => n + (Number(val(tab, k)) || 0), 0), isLimit = (pat, tab = OURS) => pat.some(k => val(tab, k) === 'L');
// A new cap or start, with everything else still in order.
export function between(tab, min, cap) { min = Math.min(min, cap); const f = tab.fine.f === tab.cap || tab.fine.f > cap ? cap : Math.max(min, tab.fine.f); return { ...tab, min, cap, fine: { ...tab.fine, f } }; }

// ---------- what may be kept ----------
const int = (n, a, b) => Number.isInteger(n) && n >= a && n <= b, worth = v => v === null || v === 'L' || int(v, 0, TOP);
export const tidy = t => [...String(t ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').trim()].slice(0, 12).join('');
export const amount = n => typeof n === 'number' && n >= 0 && n <= 1e6 && Math.abs(Math.round(n * 100) - n * 100) < 1e-6 ? Math.round(n * 100) / 100 : null; // points, to the hundredth
export function cleanTab(t) {
  if (!t || !/^[a-z0-9]{4,20}$/.test(t.id) || !int(t.t, 1, 9e15) || !int(t.min, 0, 5) || !int(t.cap, Math.max(1, t.min), TOP) || !Array.isArray(t.pay) || t.pay.length !== TOP + 1 || !int(t.fine?.f, t.min, t.cap) || !t.pats || typeof t.pats !== 'object') return null;
  const pay = t.pay.map(p => Array.isArray(p) ? [amount(p[0]), amount(p[1])] : [null, null]), pats = Object.fromEntries(KEYS.map(k => [k, t.pats[k] === undefined ? PATS[k] : t.pats[k]])), own = (Array.isArray(t.own) ? t.own : []).map(o => ({ k: o?.k, name: tidy(o?.name), v: o?.v }));
  if (pay.some(p => p.includes(null)) || Object.values(pats).some(v => !worth(v)) || own.length > OWN || own.some(o => typeof o.k !== 'string' || !/^own[a-z0-9]{3,6}$/.test(o.k) || !o.name || !worth(o.v)) || new Set(own.map(o => o.k)).size < own.length) return null;
  return { id: t.id, name: tidy(t.name), t: t.t, ...(t.gone ? { gone: true } : {}), min: t.min, cap: t.cap, pay, split: t.split === true, fine: { f: t.fine.f, out: t.fine.out === true }, pats, own };
}
