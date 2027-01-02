// 記帳簿: the page. One phone or iPad keeps the book for a game with real tiles. Everything is written on the device first and then, when there is a
// connection, into the group's own ledger on the server. It shares the group's names with the game and nothing else.
import { points, totals, order, settle, merge, sum, running, stamp, price, tidy, who, faanOf, mills, MOST } from './book.js';
import { base, between, cleanTab, tabOf, val, label, amount, curve, KEYS, MINS, NUMS, OWN, PRESETS, TOP } from './tables.js';
import { W } from './words.js';
import { bowl } from './dice.js';
import { offered, tick, count, isLimit, fit } from './faan.js';

const $ = s => document.querySelector(s), SEATS = [0, 1, 2, 3], esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), ls = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const id = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => (b % 36).toString(36)).join(''), STOPS = [10, 12.5, 25, 50, 100, 200, 500, 1000], STOP = ['0.1', '1/8', '1/4', '1/2', '1', '2', '5', '10']; // the slider stops here, in cents for one point; anything in between is typed
// ---------- which group ----------
// #g.<key> or #f.<key>, as the game and the library write them. Without one: the group this device used last, here or in the game.
const inLink = location.hash.match(/^#[gf]\.([a-z0-9]{12})(?:\.\d{1,3})?$/)?.[1], key = inLink || ls.get('hjl-key') || ls.get('hjw-family') || ''; if (key) ls.set('hjl-key', key);
let lang = ls.get('hjl-lang') || ls.get('hjw-lang') || 'zh'; if (!W[lang]) lang = 'zh'; const w = () => W[lang];

// ---------- what is kept on the device ----------
// names: of the group. sums: every game in short, from the server. games: whole ones. tabs: the group's own 番數表. dirty, late: the games and tables that
// the server does not have yet. last: the settings used last.
const BOX = 'hjl-' + (key || 'alone'), D = { names: [], sums: [], games: {}, tabs: {}, dirty: {}, late: {}, last: null }; try { Object.assign(D, JSON.parse(ls.get(BOX) || '{}')); } catch {}
if (key && !D.names.length) try { if (ls.get('hjw-family') === key) D.names = JSON.parse(ls.get('hjw-names') || '[]').map(({ id, name }) => ({ id, name })); } catch {}
function keep() { const l = Object.values(D.games).sort((a, b) => b.at - a.at); for (const g of l.slice(12)) if (key && g.ended && !D.dirty[g.id]) delete D.games[g.id]; ls.set(BOX, JSON.stringify(D)); } // old games are on the server; without a group they all stay here
const nameOf = p => (p.m && D.names.find(n => n.id === p.m)?.name) || p.name;
const all = () => { const m = new Map(D.sums.map(s => [s.id, s])); for (const g of Object.values(D.games)) if (D.dirty[g.id] || !m.has(g.id) || !key) m.set(g.id, sum(g)); return [...m.values()].filter(s => !s.gone).sort((a, b) => b.at - a.at); };
// Changes a game and everything that follows from it.
function change(g, f) { const now = Math.max(Date.now(), g.t + 1); f(now); D.games[g.id] = g; D.dirty[g.id] = 1; keep(); later(); }
const clock = g => Math.max(Date.now(), ...g.list.map(e => e.t + 1)); // later than everything in it, even if the clock of this device is behind

// ---------- the server ----------
let state = key ? 'saving' : 'alone', busy = null, timer = 0; const api = (path, o = {}) => fetch('/api/ledger' + path, { ...o, headers: { 'X-Family': key }, cache: 'no-store', signal: AbortSignal.timeout?.(12000) });
function later() { if (!key || state === 'lost') return; state = 'saving'; clearTimeout(timer); timer = setTimeout(sync, 1200); }
function sync() { return busy ??= talk().finally(() => { busy = null; }); }
async function talk() {
  if (!key) return; const was = state; try {
    const r = await api(''); if (r.status === 404) { state = 'lost'; return draw(); } if (!r.ok) throw r.status; const { names, games, tables = [] } = await r.json(); D.names = names; D.sums = games;
    D.tabs = { ...Object.fromEntries(tables.map(t => [t.id, t])), ...Object.fromEntries(Object.keys(D.late).filter(i => D.tabs[i]).map(i => [i, D.tabs[i]])) };
    for (const i of Object.keys(D.late)) { const t = D.tabs[i], p = t && await api('/table/' + i, { method: 'PUT', body: JSON.stringify(t) }); if (p && !p.ok && p.status !== 400) throw p.status; if (p?.ok && D.tabs[i] === t) D.tabs[i] = await p.json(); delete D.late[i]; if (D.tabs[i]?.gone) delete D.tabs[i]; }
    for (const i of Object.keys(D.dirty)) { const g = D.games[i]; if (!g) { delete D.dirty[i]; continue; } const sent = stamp(g), p = await api('/' + i, { method: 'PUT', body: JSON.stringify(g) }); if (p.status === 400) { delete D.dirty[i]; continue; } if (!p.ok) throw p.status; take(await p.json(), sent); }
    for (const g of Object.values(D.games)) { const s = D.sums.find(s => s.id === g.id); if (D.dirty[g.id]) continue; if (!s) delete D.games[g.id]; else if (s.v !== stamp(g) && (view.id === g.id || !g.ended)) await fetchOne(g.id); }
    state = Object.keys(D.dirty).length ? 'saving' : 'saved'; if (state === 'saving') later();
  } catch { state = 'waiting'; } keep(); if (state !== 'waiting' && view.p === 'game' && missing(view.id)) { leave(); say(w().gone); return draw(true); } if (!typing()) (was !== state || view.p === 'home' || view.p === 'game') && draw();
}
// What the server answered, together with anything written down in the meantime.
function take(g, sent) { const mine = D.games[g.id]; if (mine && stamp(mine) === sent) delete D.dirty[g.id]; D.games[g.id] = merge(mine, g); const s = sum(D.games[g.id]), at = D.sums.findIndex(x => x.id === g.id); if (at >= 0) D.sums.splice(at, 1); if (!s.gone) D.sums.push(s); else if (!D.dirty[g.id]) delete D.games[g.id]; }
async function fetchOne(i) { const r = await api('/' + i); if (r.ok) take(await r.json()); return D.games[i]; }
addEventListener('online', sync); document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });

// ---------- getting about ----------
// view: { p: 'home' | 'setup' | 'table' | 'game', id }. pen: what is being written down. Both are in the history, so the back button of the phone works as expected.
let view = { p: 'home' }, pen = null, set = null, ed = null, sure = '', fresh = '', stamped = ''; const typing = () => ['INPUT', 'SELECT'].includes(document.activeElement?.tagName);
// After a reload, back to the page that was open.
{ const v = history.state?.view; if (v?.p === 'game' && D.games[v.id] && !D.games[v.id].gone) view = v; } history.replaceState({ view }, '');
function go(v, p = null) { say(''); view = v; pen = p; sure = ''; history.pushState({ view, pen: p && { k: p.k } }, ''); draw(true); }
// The dice lie over whatever is open. The back button of the phone takes them away and leaves the rest as it was.
let undice = null; const noDice = () => { undice?.(); undice = null; $('#page').inert = false; };
addEventListener('popstate', e => { if (undice) return noDice(); if (e.state?.dice) return history.back(); view = e.state?.view ?? { p: 'home' }; const on = e.state?.pen; pen = on && pen?.help ? { ...pen, help: false } : null; if (on && !pen) return history.back(); if (view.p !== 'table') ed = null; if ((view.p === 'setup' && !set) || (view.p === 'table' && !ed) || (view.p === 'game' && missing(view.id))) leave(); sure = ''; draw(true); });
const back = () => history.back(), missing = i => D.games[i] ? D.games[i].gone : !D.sums.some(s => s.id === i && !s.gone), leave = () => { view = { p: 'home' }; pen = null; history.replaceState({ view }, ''); }; // a game that was deleted, here or on another device
const G = () => D.games[view.id];
let sayTimer = 0; function say(text, undo = null) { const s = $('#say'); s.innerHTML = text ? `<span>${esc(text)}</span>${undo ? `<button data-a="undo">${w().undo}</button>` : ''}` : ''; say.undo = undo; clearTimeout(sayTimer); if (text) sayTimer = setTimeout(say, 7000, ''); }

// ---------- money ----------
const cash = m => { const c = Math.round(m); return (c / 1000).toLocaleString('en', { minimumFractionDigits: c % 1000 ? c % 10 ? 3 : 2 : 0, maximumFractionDigits: 3 }); }, money = m => '$' + cash(m), signed = (m, sign = '') => Math.round(m) ? `${m > 0 ? '+' : '−'}${sign}${cash(Math.abs(m))}` : '0', tone = m => Math.round(m) > 0 ? 'up' : Math.round(m) < 0 ? 'down' : 'nil'; // m: tenths of a cent, as mills() gives

// ---------- the front page: the cover of the book ----------
const DIE = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M8.5 8.5h0M15.5 8.5h0M12 12h0M8.5 15.5h0M15.5 15.5h0"/></svg>`;
const STITCH = `<svg class="bind" viewBox="0 0 34 400" preserveAspectRatio="none" aria-hidden="true"><path d="M12 0V400M12 34H34M12 138H34M12 262H34M12 366H34" vector-effect="non-scaling-stroke"/></svg>`;
function home() {
  const l = all(), on = l.filter(s => !s.ended), past = l.filter(s => s.ended), tot = running(past, D.names), names = s => s.ppl.map((p, i) => `<span><b>${esc(nameOf(p))}</b><i class="${tone(s.pts[i])}">${signed(mills(s.pts[i], s.rate))}</i></span>`).join(''), day = s => w().date(new Date(s.at));
  return `<div class="home"><header class="cover">${STITCH}<div class="slip" aria-hidden="true"><span>記帳簿</span></div><div class="front"><h1 class="${lang}">${w().title}</h1><p>${w().tag}</p><div class="two"><button class="main" data-a="new">${w().open}</button><button class="toss" data-a="dice">${DIE}${w().dice}</button></div></div></header>
    <main class="leaf">${state === 'lost' ? `<p class="note bad">${w().lost}</p>` : ''}
    ${on.length ? `<section><h2>${w().going}</h2>${on.map(s => `<button class="game on" data-a="open" data-v="${s.id}"><span class="day">${day(s)}<em>${w().hands(s.n)}</em><strong>${w().goOn}</strong></span><span class="four">${names(s)}</span></button>`).join('')}</section>` : ''}
    ${tot.length ? `<section><h2>${w().total}<small>${w().totalNote(past.length)}</small></h2><table class="run"><tbody>${tot.map(p => `<tr><th scope="row">${esc(p.name)}</th><td class="games">${w().games(p.games)}</td><td class="${tone(p.mills)}">${signed(p.mills, '$')}</td></tr>`).join('')}</tbody></table></section>` : ''}
    ${past.length ? `<section><h2>${w().past}</h2>${past.slice(0, home.all ? past.length : 8).map(s => `<button class="game" data-a="open" data-v="${s.id}"><span class="day">${day(s)}<em>${w().hands(s.n)}</em></span><span class="four">${names(s)}</span></button>`).join('')}${past.length > 8 && !home.all ? `<button class="line" data-a="all">${w().games(past.length)}</button>` : ''}</section>` : ''}
    ${l.length ? '' : `<p class="note">${w().none}</p>`}
    <footer>${{ alone: `<p>${w().alone}</p>`, waiting: `<p>${w().waiting}</p>`, saved: `<p>${w().saved}</p>` }[state] ?? ''}<button class="line" data-a="lang">${w().other}</button></footer></main></div>`;
}

// ---------- a new game, or the settings of one ----------
const tabName = t => w().presets[t.id] ?? (t.id === 'this' ? w().tabThis : t.name), copy = x => JSON.parse(JSON.stringify(x));
// The tables to choose from: the three that come with the page, the group's own, and one that was changed for this game only.
const choices = () => [...PRESETS.map(base), ...Object.values(D.tabs).filter(t => !t.gone).sort((a, b) => a.name.localeCompare(b.name, 'zh-HK')), ...(set.once ? [set.once] : [])];
function begin(g = null) {
  const last = D.last ?? {}, known = p => p.m ? D.names.some(n => n.id === p.m) : true, before = (last.ppl ?? []).filter(known), four = D.names.length === 4 ? D.names.map(n => ({ m: n.id, name: n.name })) : [];
  let tab = copy(g ? tabOf(g) : last.tab ?? (last.cap ? tabOf({ cap: last.cap, fine: last.fine ?? last.cap }) : base('ours'))); if (!g && last.tab && D.tabs[tab.id]) tab = between(D.tabs[tab.id], D.tabs[tab.id].min, tab.cap); // the newest of a saved one, with the cap of last time
  set = { id: g?.id ?? null, ppl: g ? [...g.ppl] : before.length === 4 ? [...before] : four, guests: g ? [] : before.filter(p => !p.m), rate: g ? g.rate : last.rate ?? 50, tab, once: tab.id === 'this' ? tab : null }; go({ p: 'setup', id: g?.id ?? null });
}
const where = r => { const i = STOPS.findIndex(v => r <= v); return i < 0 ? 700 : !i || STOPS[i] === r ? i * 100 : Math.round(100 * (i - 1 + Math.log(r / STOPS[i - 1]) / Math.log(STOPS[i] / STOPS[i - 1]))); }, pills = (l, now, a, t) => l.map(v => `<button data-a="${a}" data-v="${v}" aria-pressed="${v === now}">${t(v)}</button>`).join('');
function setup() {
  const s = set, x = w(), pool = [...D.names.map(n => ({ m: n.id, name: n.name })), ...s.guests], at = p => s.ppl.findIndex(q => who(q) === who(p));
  return `<div class="setup"><header class="strip"><button class="back" data-a="back">${x.back}</button><h1>${s.id ? x.edit : x.setup}</h1></header><main class="leaf">
    ${s.id ? `<p class="note">${x.editNote}</p>` : `<section><h2>${x.players}<small>${x.pick(4 - s.ppl.length)}</small></h2><div class="pills names">${pool.map(p => `<button data-a="seat" data-v="${esc(who(p))}" aria-pressed="${at(p) >= 0}" ${at(p) < 0 && s.ppl.length === 4 ? 'disabled' : ''}>${esc(p.name)}</button>`).join('')}</div>
    <form class="guest" data-f="guest"><input name="guest" maxlength="12" autocomplete="off" enterkeyhint="done" placeholder="${x.guest}" aria-label="${x.guest}"><button>${x.add}</button></form></section>`}
    <section><h2>${x.rate}</h2><div class="slide"><input type="range" name="slide" min="0" max="700" step="1" value="${where(s.rate)}" aria-label="${x.rate}" aria-valuetext="${money(mills(1, s.rate))}"><div class="stops">${STOPS.map((v, i) => `<button data-a="stop" data-v="${i}" style="--i:${i}" aria-pressed="${v === s.rate}" aria-label="${money(v * 10)}">${STOP[i].includes('/') ? `<span>${STOP[i]}</span>` : STOP[i]}</button>`).join('')}</div></div>
    <label class="own"><span>${x.own}</span><span>$</span><input name="rate" inputmode="decimal" autocomplete="off" enterkeyhint="done" value="${s.rate ? s.rate / 100 : ''}"></label><p class="eg x1">${eg()}</p></section>
    <section><h2>${x.sheet}</h2><div class="pills tabs">${choices().map(t => `<button data-a="tab" data-v="${t.id}" aria-pressed="${t.id === s.tab.id}">${esc(tabName(t))}</button>`).join('')}</div><p class="eg x2">${about2(s.tab)}</p><button class="line2 tune" data-a="tune">${x.tune}</button></section>
    <section><h2>${x.cap}</h2><div class="pills">${pills([...new Set([3, 8, 10, 13, s.tab.cap])].filter(n => n >= s.tab.min).sort((a, b) => a - b), s.tab.cap, 'cap', x.capOf)}</div></section>
    <div class="do"><button class="main" data-a="start" ${s.ppl.length === 4 && s.rate > 0 ? '' : 'disabled'}>${s.id ? x.keep : x.start}</button></div></main></div>`;
}
const cost = (n, rate = set.rate) => money(mills(n, rate)), fineText = (t, rate) => w().fineOf(w().faan(t.fine.f), cost(price(t.fine.f, t)[t.fine.out ? 0 : 1], rate), t.fine.out);
const eg = () => { const t = set.tab, lo = Math.max(t.min, Math.min(3, t.cap)); return set.rate > 0 ? w().example(w().faan(lo), cost(price(lo, t)[0]), w().faan(t.cap), cost(price(t.cap, t)[1])) : w().noRate; };
const about2 = t => `${w().tabIs(w().faan(t.min), t.split)}${set.rate > 0 ? fineText(t) : ''}`;
// After the rate has changed: everything that shows it, without drawing the page again under somebody's finger.
function rated(from) { const r = $('[name=slide]'), i = $('[name=rate]'); if (from !== 'slide' || set.rate) r.value = where(set.rate || 10); if (from !== 'rate') i.value = set.rate / 100; r.setAttribute('aria-valuetext', cost(1)); for (const b of document.querySelectorAll('[data-a=stop]')) b.setAttribute('aria-pressed', STOPS[b.dataset.v] === set.rate); $('.x1').textContent = eg(); $('.x2').textContent = about2(set.tab); $('[data-a=start]').disabled = !(set.rate && set.ppl.length === 4); }
const typed = v => { const t = v.replace(',', '.').trim(), f = t.match(/^(\d+)\s*\/\s*(\d+)$/), n = Math.round((f ? f[1] / f[2] : parseFloat(t)) * 1000) / 10; return n >= .1 && n <= 1_000_000 ? n : 0; }; // dollars, or a fraction like 1/8

// ---------- changing a 番數表 ----------
function table() {
  const e = ed, x = w(), worth = (k, v) => `<select name="k.${k}" aria-label="${esc(label(e, k, lang))}">${[null, ...NUMS.slice(1), 'L'].map(n => `<option value="${n ?? ''}" ${n === v ? 'selected' : ''}>${n === null ? x.off : n === 'L' ? x.limitHand : x.faan(n)}</option>`).join('')}</select>`;
  return `<div class="setup tuning"><header class="strip"><button class="back" data-a="back">${x.back}</button><h1>${x.tune2}</h1></header><main class="leaf">
    <section><h2>${x.min}</h2><div class="pills few">${pills(MINS.filter(n => n <= e.cap), e.min, 'emin', x.faan)}</div></section>
    <section><h2>${x.cap}</h2><div class="pills few">${pills(NUMS.slice(Math.max(1, e.min)), e.cap, 'ecap', n => n)}</div></section>
    <section><h2>${x.thrown}</h2><div class="pills">${[false, true].map(v => `<button data-a="split" data-v="${v ? 1 : 0}" aria-pressed="${e.split === v}">${v ? x.halfPay : x.fullPay}</button>`).join('')}</div><p class="eg">${e.split ? x.halfNote : x.fullNote}</p></section>
    <section><h2>${x.pays}</h2><p class="eg">${x.paysNote(cost(1))}</p><div class="fill"><span>${x.fill}</span>${PRESETS.map(c => `<button data-a="curve" data-v="${c}">${x.presets[c]}</button>`).join('')}</div>
    <table class="pays edit"><thead><tr>${x.chartPay.map(t => `<th scope="col">${t}</th>`).join('')}</tr></thead><tbody>${NUMS.slice(e.min, e.cap + 1).map(f => `<tr><th scope="row">${f || x.faan(0)}</th>${[0, 1].map(i => `<td><input name="p.${f}.${i}" inputmode="decimal" autocomplete="off" value="${e.pay[f][i] ?? ''}" aria-label="${x.faan(f)} ${x.chartPay[i + 1]}"></td>`).join('')}</tr>`).join('')}</tbody></table></section>
    <section><h2>${x.fine}</h2><div class="pills">${[false, true].map(v => `<button data-a="fout" data-v="${v ? 1 : 0}" aria-pressed="${e.fine.out === v}">${v ? x.fineOut : x.fineSelf}</button>`).join('')}</div><div class="pills few">${pills(NUMS.slice(Math.max(e.min, 0), e.cap + 1), e.fine.f, 'ffaan', n => n)}</div><p class="eg x3">${fineText(e)}</p></section>
    <section><h2>${x.worth}</h2><p class="eg">${x.worthNote}</p><div class="pts">${KEYS.map(k => `<label class="${e.pats[k] === null ? 'no' : ''}"><span>${label(e, k, lang)}</span>${worth(k, e.pats[k])}</label>`).join('')}${e.own.map(o => `<label class="mine"><span>${esc(o.name)}<button type="button" data-a="ownDel" data-v="${o.k}">${x.drop}</button></span>${worth(o.k, o.v)}</label>`).join('')}</div>
    ${e.own.length < OWN ? `<form class="guest" data-f="own"><input name="own" maxlength="12" autocomplete="off" enterkeyhint="done" placeholder="${x.ownName}" aria-label="${x.ownName}"><button>${x.add}</button></form>` : ''}</section>
    <section><h2>${x.saveAs}</h2><div class="guest"><input name="name" maxlength="12" autocomplete="off" enterkeyhint="done" value="${esc(e.name)}" placeholder="${x.tabName}" aria-label="${x.tabName}"></div><p class="eg">${D.tabs[e.id] ? x.saveOld : x.saveNew}</p>${D.tabs[e.id] ? `<button class="strike left" data-a="tabDel">${sure === 'tab' ? x.strikeSure : x.tabDel}</button>` : ''}</section>
    <div class="do"><button class="line2" data-a="once">${x.once}</button><button class="main" data-a="saveTab">${x.saveTab}</button></div></main></div>`;
}
// What was typed, if all of it can be used. Otherwise the first thing that is wrong gets the attention.
function checked() { const i = NUMS.slice(ed.min, ed.cap + 1).flatMap(f => [0, 1].map(j => [f, j])).find(([f, j]) => ed.pay[f][j] === null); if (i) { const b = $(`[name="p.${i[0]}.${i[1]}"]`); b.focus(); say(w().badPay); return false; } ed.pay = ed.pay.map((p, f) => p.map((n, j) => n ?? curve('ours')[f][j])); return true; }
function useTab(t) { set.tab = t; set.once = t.id === 'this' ? t : set.once; ed = null; back(); }

// ---------- the page of the ledger ----------
const patNames = (pat, t) => [...new Set(pat)].map(k => esc(label(t, k, lang))).filter(Boolean);
// What a line says about itself, without the amounts.
function about(e, g) {
  const n = i => esc(nameOf(g.ppl[i])), x = w(); if (e.k === 'draw') return x.drawn; if (e.k === 'fine') return x.fineRow(n(e.w)); if (e.k === 'multi') return `${x.by(n(e.from))}<i>${x.multiOf(e.wins.length)}</i><i>${e.wins.map(v => x.faan(v[1])).join(lang === 'zh' ? '、' : ', ')}</i>`;
  const t = tabOf(g), pat = (e.pat ?? []).filter(k => k !== 'self'), names = patNames(pat, t); return `${e.from === null ? x.self : x.by(n(e.from))}<i>${isLimit(pat, t) ? x.limitHand : x.faan(faanOf(e, t))}</i>${e.by !== null ? `<i>${x.pays(n(e.by))}</i>` : ''}${names.length ? `<i class="pat">${names.join(lang === 'zh' ? '、' : ', ')}</i>` : ''}`;
}
function game() {
  const g = G(), x = w(); if (!g) return `<div class="book"><header class="strip"><button class="back" data-a="back">${x.back}</button></header><main class="leaf"><p class="note">${state === 'waiting' ? x.waiting : '…'}</p></main></div>`;
  const l = order(g), pts = totals(g), d = new Date(g.at);
  return `<div class="book ${pen ? 'writing' : ''} ${g.ended ? 'closed' : ''}"><header class="strip"><button class="back" data-a="back">${x.back}</button><h1>${x.date(d)}<small>${x.per(cost(1, g.rate))}　${esc(tabName(tabOf(g)))}　${x.capIs(tabOf(g).cap)}</small></h1><button class="more" data-a="dice" aria-label="${x.dice}">${DIE}</button><button class="more" data-a="menu" aria-label="${x.menu}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button></header>
    <div class="heads"><span></span>${SEATS.map(i => `<div class="head"><b>${esc(nameOf(g.ppl[i]))}</b><strong class="${tone(pts[i])} ${size(mills(pts[i], g.rate))}">${signed(mills(pts[i], g.rate))}</strong></div>`).join('')}</div>
    <main class="lines">${l.length ? l.map((e, n) => [e, n + 1]).reverse().map(([e, n]) => { const p = points(e, g); return `<button class="ln ${e.id === fresh ? 'fresh' : ''} ${pen?.id === e.id ? 'now' : ''}" data-a="edit" data-v="${e.id}" ${g.ended ? 'disabled' : ''} aria-label="${esc(x.entry(n))}"><span class="no">${n}</span>${SEATS.map(i => `<span class="${tone(p[i])} ${size(mills(p[i], g.rate))}">${p[i] ? signed(mills(p[i], g.rate)) : ''}</span>`).join('')}<em>${about(e, g)}</em></button>`; }).join('') : `<p class="note">${x.empty}</p>`}</main>
    ${pen ? '<button class="veil" data-a="back" tabindex="-1" aria-hidden="true"></button>' : ''}<aside class="pen ${pen ? 'open ' + pen.k : ''}">${g.ended && !['menu', 'chart'].includes(pen?.k) ? closing(g, pts, true) : !pen ? ask(g, l) : pen.help ? sheet(g) : { win: winPen, multi: multiPen, fine: finePen, draw: drawPen, chart, end: () => closing(g, pts, false), menu: menuPen }[pen.k](g)}</aside></div>`;
}
const size = c => { const n = signed(c).length; return n > 8 ? 'xs' : n > 6 ? 's' : ''; };
const four = (g, a, now, not = -1, cls = '') => SEATS.filter(i => i !== not).map(i => `<button class="${cls}" data-a="${a}" data-v="${i}" aria-pressed="${now === i}">${esc(nameOf(g.ppl[i]))}</button>`).join('');
const ask = (g, l) => `<div class="top"><h2>${w().whoWon}</h2><button class="table" data-a="chart">${w().help}</button></div><div class="who">${SEATS.map(i => `<button data-a="won" data-v="${i}">${esc(nameOf(g.ppl[i]))}</button>`).join('')}</div><div class="rest"><button data-a="multi">${w().multi}</button><button data-a="fineNew">${w().fineBtn}</button><button data-a="drawNew">${w().drawn}</button><button class="endB" data-a="end" ${l.length ? '' : 'disabled'}>${w().end}</button></div>`;
// How the finished entry would read: four amounts, or nothing yet.
function foot(g, e) { const p = e && points(e, g), x = w(); return `<div class="foot"><div class="sumup" aria-live="polite">${SEATS.map(i => `<span><b>${esc(nameOf(g.ppl[i]))}</b><strong class="${p ? tone(p[i]) + ' ' + size(mills(p[i], g.rate)) : 'nil'}">${p ? signed(mills(p[i], g.rate)) : ''}</strong></span>`).join('')}</div><div class="do">${pen.id ? `<button class="strike" data-a="strike">${sure === 'strike' ? x.strikeSure : x.strike}</button>` : ''}<button class="main" data-a="put" ${e ? '' : 'disabled'}>${pen.id ? x.change : x.put}</button></div></div>`; }
const top = (t, sub = '') => `<div class="top"><h2>${t}${sub}</h2><button class="x" data-a="back">${w().cancel}</button></div>`;
const faans = (g, a, now, col, extra = '') => { const t = tabOf(g); return NUMS.slice(t.min, t.cap + 1).map(f => `<button data-a="${a}" data-v="${f}${extra}" aria-pressed="${now !== null && now !== undefined && Math.max(t.min, Math.min(now, t.cap)) === f}" aria-label="${f === t.cap ? w().orMore(w().faan(f)) : w().faan(f)}"><b class="${f ? '' : 'zero'}">${f || w().faan(0)}${f === t.cap && f < TOP ? '<sup>+</sup>' : ''}</b>${col === null ? '' : `<small>${cost(price(f, t)[col], g.rate)}</small>`}</button>`).join(''); }, wide = g => { const n = tabOf(g).cap - tabOf(g).min + 1; return n < 4 ? 'c3' : n < 9 ? 'c4' : 'c6'; };
const none = f => f === undefined || f === null, winEntry = () => pen.from === undefined || none(pen.f) ? null : { k: 'win', w: pen.w, from: pen.from, f: pen.f, by: pen.from === null ? pen.by ?? null : null, ...(pen.pat?.length ? { pat: pen.pat } : {}) };
function winPen(g) {
  const x = w(), self = pen.from === null, pat = (pen.pat ?? []).filter(k => k !== 'self');
  return `${top(x.wins(esc(nameOf(g.ppl[pen.w]))))}<h3>${x.how}</h3><div class="pills how"><button class="self" data-a="from" data-v="-1" aria-pressed="${self}">${x.self}</button>${four(g, 'from', pen.from, pen.w)}</div>
    <h3>${x.faanQ}<button class="table" data-a="help" ${pen.from === undefined ? 'disabled' : ''}>${x.help}</button></h3><div class="faan ${wide(g)}">${faans(g, 'f', pen.f, pen.from === undefined ? null : self ? 1 : 0)}</div>${pat.length ? `<p class="eg">${patNames(pat, tabOf(g)).join(lang === 'zh' ? '、' : ', ')}</p>` : ''}${!self && pen.from !== undefined && tabOf(g).split ? `<p class="eg">${x.halfNote}</p>` : ''}
    ${self ? `<h3>${x.liable}</h3><div class="pills by"><button data-a="by" data-v="-1" aria-pressed="${(pen.by ?? null) === null}">${x.nobody}</button>${four(g, 'by', pen.by, pen.w)}</div>` : ''}${foot(g, winEntry())}`;
}
const multiEntry = () => { const l = SEATS.filter(i => i !== pen.from && !none(pen.wins[i])); return pen.from === undefined || l.length < 2 ? null : { k: 'multi', from: pen.from, wins: l.map(i => [i, pen.wins[i]]) }; };
const multiPen = g => `${top(w().multi)}<h3>${w().threw}</h3><div class="pills how">${four(g, 'mfrom', pen.from)}</div>${pen.from === undefined ? '' : `<h3>${w().multiQ}</h3>${SEATS.filter(i => i !== pen.from).map(i => `<div class="each"><b>${esc(nameOf(g.ppl[i]))}</b><div class="faan small ${wide(g)}">${faans(g, 'mf', pen.wins[i] ?? null, null, '.' + i)}</div></div>`).join('')}<p class="eg">${w().multiNote}</p>`}${foot(g, multiEntry())}`;
const fineEntry = () => pen.w === undefined ? null : { k: 'fine', w: pen.w };
const finePen = g => `${top(w().fineBtn)}<h3>${w().fineQ}</h3><div class="pills how">${four(g, 'fw', pen.w)}</div><p class="eg">${fineText(tabOf(g), g.rate)}</p>${foot(g, fineEntry())}`;
const drawPen = () => `${top(w().drawn)}<p class="eg">${w().drawnNote}</p><div class="do"><button class="strike" data-a="strike">${sure === 'strike' ? w().strikeSure : w().strike}</button></div>`;
// The 番數表 to read: what each number of 番 pays in this game, and what every pattern counts.
function chart(g) {
  const x = w(), t = tabOf(g), by = new Map(); for (const k of [...KEYS, ...t.own.map(o => o.k)]) { const v = val(t, k); if (v !== null) by.set(v, [...(by.get(v) ?? []), esc(label(t, k, lang))]); }
  return `<div class="top"><h2>${x.sheet}<small>${esc(tabName(t))}</small></h2><button class="x" data-a="back">${x.close}</button></div><p class="eg">${x.tabIs(x.faan(t.min), t.split)}${fineText(t, g.rate)}</p><table class="pays"><thead><tr>${x.chartPay.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${NUMS.slice(t.min, t.cap + 1).map(f => `<tr><th scope="row">${f || x.faan(0)}${f === t.cap && f < TOP ? '<sup>+</sup>' : ''}</th>${[0, 1].map(i => `<td>${cost(price(f, t)[i], g.rate)}</td>`).join('')}</tr>`).join('')}</tbody></table>
    <dl class="pats">${[...by].sort((a, b) => (a[0] === 'L' ? 99 : a[0]) - (b[0] === 'L' ? 99 : b[0])).map(([n, l]) => `<div><dt>${n === 'L' ? x.limits : x.faan(n)}</dt><dd>${l.map(h => `<span>${h}</span>`).join('')}</dd></div>`).join('')}</dl>`;
}
const SEAL = () => `<svg class="seal ${stamped === view.id ? 'press' : ''} ${lang}" viewBox="0 0 120 120" role="img" aria-label="${w().seal}"><rect x="5" y="5" width="110" height="110" rx="9"/><rect class="in" x="13" y="13" width="94" height="94" rx="4"/>${lang === 'zh' ? '<text x="60" y="53">結</text><text x="60" y="98">清</text>' : `<text x="60" y="73">${w().seal}</text>`}</svg>`;
function closing(g, pts, done) {
  const x = w(), l = settle(pts), n = i => `<b>${esc(nameOf(g.ppl[i]))}</b>`; return `${done ? `<div class="top"><h2>${x.settle}</h2></div>` : top(x.settle)}<div class="pay ${done ? 'done' : ''}"><div>${l.length ? `<p class="eg">${x.fewest}</p><ul>${l.map(([a, b, p]) => `<li>${x.pay(n(a), n(b), `<strong>${cost(p, g.rate)}</strong>`)}</li>`).join('')}</ul>` : `<p class="eg">${x.even}</p>`}</div>${done ? SEAL() : ''}</div><div class="do">${done ? `<button class="line2" data-a="reopen">${x.goOn2}</button>` : `<button class="main" data-a="finish">${x.finish}</button>`}</div>`;
}
const menuPen = () => `<div class="top"><h2>${w().menuOf}</h2><button class="x" data-a="back">${w().close}</button></div><div class="menu"><button data-a="chart">${w().help}</button>${G().ended ? '' : `<button data-a="settings">${w().edit}</button>`}<button data-a="lang">${w().other}</button><button class="strike" data-a="del">${sure === 'del' ? w().delSure : w().del}</button></div>`;
// The 番數表, to tick.
function sheet(g) {
  const x = w(), t = tabOf(g), self = pen.from === null, p = pen.ticks, n = count(p, t), lim = isLimit(p, t), o = offered(self, t), item = k => { const c = p.filter(y => y === k).length, v = val(t, k); return `<button data-a="tick" data-v="${k}" aria-pressed="${c > 0}" ${k === 'self' ? 'disabled' : ''}><span>${esc(label(t, k, lang))}${c > 1 ? ' ×2' : ''}</span>${v === 'L' ? '' : `<small>${v * Math.max(1, c)}</small>`}</button>`; }, part = (l, h = '') => l.length ? `${h ? `<h3>${h}</h3>` : ''}<div>${l.map(item).join('')}</div>` : '';
  return `<div class="top"><h2>${x.sheet}</h2><button class="x" data-a="back">${x.back}</button></div><p class="eg">${x.sheetNote}</p><div class="ticks">${part(o.shape)}${part(o.honours)}${part(o.how)}${part(o.own, x.ownPats)}${part(o.flowers, x.flowers)}${part(o.limits, x.limits)}</div><div class="do stick">${p.filter(k => k !== 'self').length ? `<button class="line2" data-a="untick">${x.clear}</button>` : ''}<button class="main" data-a="use" ${lim || n >= t.min ? '' : 'disabled'}>${lim ? x.useLimit : n >= t.min ? x.use(x.faan(n)) : x.few(x.faan(n), x.faan(t.min))}</button></div>`;
}

// ---------- drawing ----------
function draw(moved = false) {
  document.documentElement.lang = lang === 'zh' ? 'zh-HK' : 'en'; document.title = w().title; const old = $('.pen'), y = old?.scrollTop ?? 0, f = document.activeElement?.closest?.('[data-a]'), at = f && [f.dataset.a, f.dataset.v], py = $('.lines')?.scrollTop ?? 0;
  $('#page').innerHTML = { home, setup, table, game }[view.p](); document.body.dataset.p = view.p; if (moved && view.p !== 'game') scrollTo(0, 0); const p = $('.pen'); if (p && !moved) p.scrollTop = y; const l = $('.lines'); if (l && !moved) l.scrollTop = py;
  if (at) $(`[data-a="${at[0]}"]${at[1] === undefined ? '' : `[data-v="${CSS.escape(at[1])}"]`}`)?.focus({ preventScroll: true }); fresh = stamped = '';
}

// ---------- what the buttons do ----------
const write = (e, text) => { const g = G(); if (!pen?.id && g.list.length >= MOST) return say(w().full); const now = clock(g), old = pen?.id && g.list.find(x => x.id === pen.id), put = { ...e, id: old?.id ?? id(10), at: old?.at ?? now, t: now }; change(g, () => { g.list = [...g.list.filter(x => x.id !== put.id), put]; }); fresh = put.id; const open = pen; pen = null; if (open) back(); else draw(); say(text, { game: g.id, id: put.id, was: old ?? null }); };
const ACTS = {
  new() { begin(); }, back, dice() { if (undice) return; say(''); history.pushState({ view, pen: pen && { k: pen.k }, dice: 1 }, ''); undice = bowl(w(), back); $('#page').inert = true; }, lang() { lang = lang === 'zh' ? 'en' : 'zh'; ls.set('hjl-lang', lang); draw(); }, all() { home.all = true; draw(); },
  async open(v) { go({ p: 'game', id: v }); const s = D.sums.find(s => s.id === v), g = D.games[v]; if (key && !D.dirty[v] && (!g || (s && s.v !== stamp(g)))) { try { await fetchOne(v); keep(); } catch { if (!g) state = 'waiting'; } if (view.id === v) draw(); } },
  // the settings
  seat(v) { const i = set.ppl.findIndex(p => who(p) === v); if (i >= 0) set.ppl.splice(i, 1); else if (set.ppl.length < 4) { const n = D.names.find(n => 'm' + n.id === v); set.ppl.push(n ? { m: n.id, name: n.name } : set.guests.find(p => who(p) === v)); } draw(); },
  stop(v) { set.rate = STOPS[v]; rated(); }, cap(v) { const own = set.tab; set.tab = between(own, own.min, +v); if (own.id === 'this') set.once = set.tab; draw(); }, tab(v) { set.tab = copy(choices().find(t => t.id === v)); draw(); }, tune() { const t = copy(set.tab); ed = { ...t, name: PRESETS.includes(t.id) ? '' : t.name }; go({ p: 'table' }); },
  start() {
    const { rate } = set, tab = copy(set.tab), { cap } = tab, fine = tab.fine.f; D.last = { ppl: set.ppl, rate, tab }; if (set.id) { const g = D.games[set.id]; change(g, now => { Object.assign(g, { rate, cap, fine, tab, t: now }); }); set = null; return back(); }
    const now = Date.now(), g = { id: id(14), t: now, at: now, ended: null, gone: false, rate, cap, fine, tab, ppl: set.ppl.map(({ m, name }) => ({ m: m || 0, name })), list: [] }; change(g, () => {}); set = null; view = { p: 'game', id: g.id }; history.replaceState({ view }, ''); draw(true);
  },
  // changing a 番數表
  emin(v) { ed = between(ed, +v, ed.cap); draw(); }, ecap(v) { ed = between(ed, ed.min, +v); draw(); }, split(v) { ed.split = v === '1'; draw(); }, curve(v) { ed.pay = curve(v); draw(); }, fout(v) { ed.fine.out = v === '1'; draw(); }, ffaan(v) { ed.fine.f = +v; draw(); }, ownDel(v) { ed.own = ed.own.filter(o => o.k !== v); draw(); },
  once() { if (checked()) useTab({ ...ed, id: 'this', name: '' }); },
  saveTab() { const n = $('[name=name]'); ed.name = tidy(ed.name); if (!ed.name) { n.focus(); return say(w().needName); } if (!checked()) return; const old = D.tabs[ed.id], t = cleanTab({ ...ed, id: old ? ed.id : id(10), t: Math.max(Date.now(), (old?.t ?? 0) + 1) }); if (!t) return say(w().badPay); D.tabs[t.id] = t; D.late[t.id] = 1; keep(); later(); useTab(copy(t)); say(w().tabSaved(t.name)); },
  tabDel() { if (sure !== 'tab') { sure = 'tab'; return draw(); } const t = D.tabs[ed.id]; D.tabs[t.id] = { ...t, gone: true, t: Math.max(Date.now(), t.t + 1) }; D.late[t.id] = 1; if (!key) { delete D.tabs[t.id]; delete D.late[t.id]; } keep(); later(); useTab(base('ours')); say(w().tabGone); },
  // writing a hand down
  won(v) { go(view, { k: 'win', w: +v }); }, multi() { go(view, { k: 'multi', wins: {} }); }, fineNew() { go(view, { k: 'fine' }); }, drawNew() { write({ k: 'draw' }, w().done); }, chart() { if (pen) { pen = { k: 'chart' }; draw(true); } else go(view, { k: 'chart' }); }, end() { go(view, { k: 'end' }); }, menu() { if (pen?.k === 'menu') return back(); pen ? (pen = { k: 'menu' }, draw(true)) : go(view, { k: 'menu' }); },
  edit(v) { const e = G().list.find(x => x.id === v), p = e.k === 'multi' ? { k: 'multi', id: v, from: e.from, wins: Object.fromEntries(e.wins) } : { ...e }; if (pen) { pen = p; sure = ''; draw(true); } else go(view, p); },
  from(v) { pen.from = v === '-1' ? null : +v; if (pen.from !== null) pen.by = null; if (pen.pat?.length) { const t = tabOf(G()); pen.pat = fit(pen.pat, pen.from === null, t); if (!pen.pat.filter(k => k !== 'self').length) pen.pat = []; else if (!isLimit(pen.pat, t)) { const n = count(pen.pat, t); pen.f = n >= t.min ? n : null; } } draw(); },
  f(v) { pen.f = +v; pen.pat = []; draw(); }, by(v) { pen.by = v === '-1' ? null : +v; draw(); }, mfrom(v) { pen.from = +v; delete pen.wins[v]; draw(); }, mf(v) { const [f, i] = v.split('.').map(Number); if (pen.wins[i] === f) delete pen.wins[i]; else pen.wins[i] = f; draw(); }, fw(v) { pen.w = +v; draw(); },
  put() { const e = { win: winEntry, multi: multiEntry, fine: fineEntry }[pen.k](); if (e) write(e, w().done); },
  strike() { if (sure !== 'strike') { sure = 'strike'; return draw(); } const g = G(), old = g.list.find(x => x.id === pen.id), now = clock(g); change(g, () => { g.list = g.list.map(x => x.id === old.id ? { ...x, x: 1, t: now } : x); }); pen = null; say(w().struck, { game: g.id, id: old.id, was: old }); back(); },
  undo() { const u = say.undo, g = u && D.games[u.game]; say(''); if (!g || g.ended) return; const now = clock(g); change(g, () => { g.list = g.list.map(x => x.id !== u.id ? x : u.was ? { ...u.was, t: now } : { ...x, x: 1, t: now }); }); draw(); },
  help() { const p = { ...pen, help: true, ticks: fit(pen.pat ?? [], pen.from === null, tabOf(G())) }; pen = p; history.pushState({ view, pen: { k: 'win' } }, ''); draw(true); }, tick(v) { pen.ticks = tick(pen.ticks, v, pen.from === null, tabOf(G())); draw(); }, untick() { pen.ticks = fit([], pen.from === null, tabOf(G())); draw(); },
  use() { const p = pen.ticks, t = tabOf(G()); pen.f = isLimit(p, t) ? TOP : count(p, t); pen.pat = p; back(); },
  // the end
  finish() { const g = G(), now = clock(g); change(g, t => { g.ended = now; g.t = t; }); say(''); stamped = g.id; pen = null; back(); }, reopen() { const g = G(); change(g, t => { g.ended = null; g.t = t; }); draw(); }, settings() { const g = G(); pen = null; history.replaceState({ view }, ''); begin(g); },
  del() { if (sure !== 'del') { sure = 'del'; return draw(); } const g = G(); change(g, t => { g.gone = true; g.t = t; }); if (!key) { delete D.games[g.id]; delete D.dirty[g.id]; keep(); } pen = null; say(w().gone); back(); },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) ACTS[b.dataset.a]?.(b.dataset.v); });
document.addEventListener('submit', e => {
  e.preventDefault(); const box = e.target.querySelector('input'), name = tidy(box.value); if (!name) return; document.activeElement.blur();
  if (e.target.dataset.f === 'own') { ed.own.push({ k: 'own' + id(5), name, v: 1 }); return draw(); }
  const in_ = D.names.find(n => n.name === name), p = in_ ? { m: in_.id, name } : { m: 0, name }; if (!in_ && !set.guests.some(g => g.name === name)) set.guests.push(p); if (set.ppl.length < 4 && !set.ppl.some(q => who(q) === who(p))) set.ppl.push(p); draw();
});
document.addEventListener('input', e => {
  const { name, value } = e.target; if (name === 'slide') { set.rate = STOPS[Math.round(value / 100)]; rated('slide'); } else if (name === 'rate') { set.rate = typed(value); rated('rate'); } else if (name === 'name') ed.name = value;
  else if (name?.startsWith('k.')) { const k = name.slice(2), v = value === '' ? null : value === 'L' ? 'L' : +value, o = ed.own.find(o => o.k === k); if (o) o.v = v; else ed.pats[k] = v; e.target.closest('label').classList.toggle('no', v === null); }
  // 自摸 follows 出銃 at half, as long as it has not been given an amount of its own
  else if (name?.startsWith('p.')) { const [, f, i] = name.split('.').map(Number), n = value.trim() === '' ? null : amount(Number(value.replace(',', '.'))), p = ed.pay[f], halved = x => x === null ? null : Math.round(x * 50) / 100; if (!i && p[1] === halved(p[0])) { p[1] = halved(n); $(`[name="p.${f}.1"]`).value = p[1] ?? ''; } p[i] = n; e.target.classList.toggle('bad', n === null); if (ed.pay[ed.fine.f][ed.fine.out ? 0 : 1] !== null) $('.x3').textContent = fineText(ed); }
});
document.addEventListener('keydown', e => { if (e.target.name === 'slide') { const to = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, Home: -9, End: 9 }[e.key]; if (!to) return; e.preventDefault(); const at = where(set.rate || 10) / 100, i = to > 0 ? Math.floor(at) + to : Math.ceil(at) + to; set.rate = STOPS[Math.max(0, Math.min(STOPS.length - 1, i))]; rated(); } else if (e.key === 'Enter' && ['rate', 'name'].includes(e.target.name)) e.target.blur(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && (pen || undice)) back(); });

draw(); sync(); if ('serviceWorker' in navigator) navigator.serviceWorker.register('/ledger/sw.js', { scope: '/ledger/' }).catch(() => {});
if (new URLSearchParams(location.search).has('test')) window.__l = { D, get view() { return view; }, get pen() { return pen; }, get state() { return state; }, sync };
