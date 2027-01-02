// 記帳簿: the page. One phone or iPad keeps the book for a game with real tiles. Everything is written on the device first and then, when there is a
// connection, into the group's own ledger on the server. It shares the group's names with the game and nothing else.
import { points, totals, order, settle, merge, sum, running, stamp, price, tidy, who, PAY, CAPS, MIN, MOST } from './book.js';
import { W } from './words.js';
import { F, LIMITS, FLOWERS, offered, tick, count, isLimit, fit } from './faan.js';

const $ = s => document.querySelector(s), SEATS = [0, 1, 2, 3], esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), ls = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const id = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => (b % 36).toString(36)).join(''), RATES = [10, 25, 50, 100, 200];
// ---------- which group ----------
// #g.<key> or #f.<key>, as the game and the library write them. Without one: the group this device used last, here or in the game.
const inLink = location.hash.match(/^#[gf]\.([a-z0-9]{12})(?:\.\d{1,3})?$/)?.[1], key = inLink || ls.get('hjl-key') || ls.get('hjw-family') || ''; if (key) ls.set('hjl-key', key);
let lang = ls.get('hjl-lang') || ls.get('hjw-lang') || 'zh'; if (!W[lang]) lang = 'zh'; const w = () => W[lang];

// ---------- what is kept on the device ----------
// names: of the group. sums: every game in short, from the server. games: whole ones. dirty: the ones the server does not have yet. last: the settings used last.
const BOX = 'hjl-' + (key || 'alone'), D = { names: [], sums: [], games: {}, dirty: {}, last: null }; try { Object.assign(D, JSON.parse(ls.get(BOX) || '{}')); } catch {}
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
    const r = await api(''); if (r.status === 404) { state = 'lost'; return draw(); } if (!r.ok) throw r.status; const { names, games } = await r.json(); D.names = names; D.sums = games;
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
// view: { p: 'home' | 'setup' | 'game', id }. pen: what is being written down. Both are in the history, so the back button of the phone works as expected.
let view = { p: 'home' }, pen = null, set = null, sure = '', fresh = '', stamped = ''; const typing = () => document.activeElement?.tagName === 'INPUT';
// After a reload, back to the page that was open.
{ const v = history.state?.view; if (v?.p === 'game' && D.games[v.id] && !D.games[v.id].gone) view = v; } history.replaceState({ view }, '');
function go(v, p = null) { say(''); view = v; pen = p; sure = ''; history.pushState({ view, pen: p && { k: p.k } }, ''); draw(true); }
addEventListener('popstate', e => { view = e.state?.view ?? { p: 'home' }; const on = e.state?.pen; pen = on && pen?.help ? { ...pen, help: false } : null; if (on && !pen) return history.back(); if ((view.p === 'setup' && !set) || (view.p === 'game' && missing(view.id))) leave(); sure = ''; draw(true); });
const back = () => history.back(), missing = i => D.games[i] ? D.games[i].gone : !D.sums.some(s => s.id === i && !s.gone), leave = () => { view = { p: 'home' }; pen = null; history.replaceState({ view }, ''); }; // a game that was deleted, here or on another device
const G = () => D.games[view.id];
let sayTimer = 0; function say(text, undo = null) { const s = $('#say'); s.innerHTML = text ? `<span>${esc(text)}</span>${undo ? `<button data-a="undo">${w().undo}</button>` : ''}` : ''; say.undo = undo; clearTimeout(sayTimer); if (text) sayTimer = setTimeout(say, 7000, ''); }

// ---------- money ----------
const cash = c => `${(c / 100).toLocaleString('en', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })}`, money = c => '$' + cash(c), signed = (c, sign = '') => c ? `${c > 0 ? '+' : '−'}${sign}${cash(Math.abs(c))}` : '0', tone = c => c > 0 ? 'up' : c < 0 ? 'down' : 'nil';

// ---------- the front page: the cover of the book ----------
const STITCH = `<svg class="bind" viewBox="0 0 34 400" preserveAspectRatio="none" aria-hidden="true"><path d="M12 0V400M12 34H34M12 138H34M12 262H34M12 366H34" vector-effect="non-scaling-stroke"/></svg>`;
function home() {
  const l = all(), on = l.filter(s => !s.ended), past = l.filter(s => s.ended), tot = running(past, D.names), names = s => s.ppl.map((p, i) => `<span><b>${esc(nameOf(p))}</b><i class="${tone(s.pts[i])}">${signed(s.pts[i] * s.rate)}</i></span>`).join(''), day = s => w().date(new Date(s.at));
  return `<div class="home"><header class="cover">${STITCH}<div class="slip" aria-hidden="true"><span>記帳簿</span></div><div class="front"><h1 class="${lang}">${w().title}</h1><p>${w().tag}</p><button class="main" data-a="new">${w().open}</button></div></header>
    <main class="leaf">${state === 'lost' ? `<p class="note bad">${w().lost}</p>` : ''}
    ${on.length ? `<section><h2>${w().going}</h2>${on.map(s => `<button class="game on" data-a="open" data-v="${s.id}"><span class="day">${day(s)}<em>${w().hands(s.n)}</em><strong>${w().goOn}</strong></span><span class="four">${names(s)}</span></button>`).join('')}</section>` : ''}
    ${tot.length ? `<section><h2>${w().total}<small>${w().totalNote(past.length)}</small></h2><table class="run"><tbody>${tot.map(p => `<tr><th scope="row">${esc(p.name)}</th><td class="games">${w().games(p.games)}</td><td class="${tone(p.cents)}">${signed(p.cents, '$')}</td></tr>`).join('')}</tbody></table></section>` : ''}
    ${past.length ? `<section><h2>${w().past}</h2>${past.slice(0, home.all ? past.length : 8).map(s => `<button class="game" data-a="open" data-v="${s.id}"><span class="day">${day(s)}<em>${w().hands(s.n)}</em></span><span class="four">${names(s)}</span></button>`).join('')}${past.length > 8 && !home.all ? `<button class="line" data-a="all">${w().games(past.length)}</button>` : ''}</section>` : ''}
    ${l.length ? '' : `<p class="note">${w().none}</p>`}
    <footer>${{ alone: `<p>${w().alone}</p>`, waiting: `<p>${w().waiting}</p>`, saved: `<p>${w().saved}</p>` }[state] ?? ''}<button class="line" data-a="lang">${w().other}</button></footer></main></div>`;
}

// ---------- a new game, or the settings of one ----------
function begin(g = null) {
  const last = D.last ?? {}, known = p => p.m ? D.names.some(n => n.id === p.m) : true, before = (last.ppl ?? []).filter(known), four = D.names.length === 4 ? D.names.map(n => ({ m: n.id, name: n.name })) : [];
  set = g ? { id: g.id, ppl: [...g.ppl], guests: [], rate: g.rate, cap: g.cap, fine: g.fine, own: !RATES.includes(g.rate) } : { ppl: before.length === 4 ? [...before] : four, guests: before.filter(p => !p.m), rate: last.rate ?? 50, cap: last.cap ?? 10, fine: last.fine ?? last.cap ?? 10, own: !!last.rate && !RATES.includes(last.rate) }; go({ p: 'setup', id: g?.id ?? null });
}
function setup() {
  const s = set, x = w(), pool = [...D.names.map(n => ({ m: n.id, name: n.name })), ...s.guests], at = p => s.ppl.findIndex(q => who(q) === who(p)), f = Math.min(s.fine, s.cap), ok = s.ppl.length === 4 && s.rate > 0, pills = (l, now, a, t) => l.map(v => `<button data-a="${a}" data-v="${v}" aria-pressed="${v === now}">${t(v)}</button>`).join('');
  return `<div class="setup"><header class="strip"><button class="back" data-a="back">${x.back}</button><h1>${s.id ? x.edit : x.setup}</h1></header><main class="leaf">
    ${s.id ? `<p class="note">${x.editNote}</p>` : `<section><h2>${x.players}<small>${x.pick(4 - s.ppl.length)}</small></h2><div class="pills names">${pool.map(p => `<button data-a="seat" data-v="${esc(who(p))}" aria-pressed="${at(p) >= 0}" ${at(p) < 0 && s.ppl.length === 4 ? 'disabled' : ''}>${esc(p.name)}</button>`).join('')}</div>
    <form class="guest" data-f="guest"><input name="guest" maxlength="12" autocomplete="off" enterkeyhint="done" placeholder="${x.guest}" aria-label="${x.guest}"><button>${x.add}</button></form></section>`}
    <section><h2>${x.rate}</h2><div class="pills">${pills(RATES, s.own ? 0 : s.rate, 'rate', money)}<button data-a="own" aria-pressed="${s.own}">${x.own}</button>${s.own ? `<label class="own"><span>$</span><input name="rate" inputmode="decimal" autocomplete="off" aria-label="${x.rate}" value="${s.rate ? s.rate / 100 : ''}"></label>` : ''}</div><p class="eg">${eg()}</p></section>
    <section><h2>${x.cap}</h2><div class="pills">${pills(CAPS, s.cap, 'cap', x.capOf)}</div></section>
    <section><h2>${x.fine}</h2><div class="pills few">${pills(SEATS.concat(4, 5, 6, 7, 8, 9, 10).map(i => i + MIN).filter(n => n <= s.cap), f, 'fine', n => n)}</div><p class="eg fn">${fn()}</p></section>
    <div class="do"><button class="main" data-a="start" ${ok ? '' : 'disabled'}>${s.id ? x.keep : x.start}</button></div></main></div>`;
}
const eg = () => set.rate > 0 ? w().example(money(price(3, 13)[0] * set.rate), Math.min(10, set.cap), money(price(10, set.cap)[1] * set.rate)) : '', fn = () => { const f = Math.min(set.fine, set.cap); return set.rate > 0 ? w().fineOf(f, money(price(f, set.cap)[1] * set.rate)) : ''; };

// ---------- the page of the ledger ----------
// What a line says about itself, without the amounts.
function about(e, g) {
  const n = i => esc(nameOf(g.ppl[i])), x = w(); if (e.k === 'draw') return x.drawn; if (e.k === 'fine') return x.fineRow(n(e.w)); if (e.k === 'multi') return `${x.by(n(e.from))}<i>${x.multiOf(e.wins.length)}</i><i>${e.wins.map(v => x.faan(v[1])).join(lang === 'zh' ? '、' : ', ')}</i>`;
  const pat = (e.pat ?? []).filter(k => F[k] && k !== 'self'), names = [...new Set(pat)].map(k => F[k][lang === 'zh' ? 1 : 0]); return `${e.from === null ? x.self : x.by(n(e.from))}<i>${isLimit(pat) ? x.limitHand : x.faan(e.f)}</i>${e.by !== null ? `<i>${x.pays(n(e.by))}</i>` : ''}${names.length ? `<i class="pat">${names.join(lang === 'zh' ? '、' : ', ')}</i>` : ''}`;
}
function game() {
  const g = G(), x = w(); if (!g) return `<div class="book"><header class="strip"><button class="back" data-a="back">${x.back}</button></header><main class="leaf"><p class="note">${state === 'waiting' ? x.waiting : '…'}</p></main></div>`;
  const l = order(g), pts = totals(g), d = new Date(g.at);
  return `<div class="book ${pen ? 'writing' : ''} ${g.ended ? 'closed' : ''}"><header class="strip"><button class="back" data-a="back">${x.back}</button><h1>${x.date(d)}<small>${x.per(money(g.rate))}　${x.capIs(g.cap)}</small></h1><button class="more" data-a="menu" aria-label="${x.menu}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button></header>
    <div class="heads"><span></span>${SEATS.map(i => `<div class="head"><b>${esc(nameOf(g.ppl[i]))}</b><strong class="${tone(pts[i])} ${size(pts[i] * g.rate)}">${signed(pts[i] * g.rate)}</strong></div>`).join('')}</div>
    <main class="lines">${l.length ? l.map((e, n) => [e, n + 1]).reverse().map(([e, n]) => { const p = points(e, g); return `<button class="ln ${e.id === fresh ? 'fresh' : ''} ${pen?.id === e.id ? 'now' : ''}" data-a="edit" data-v="${e.id}" ${g.ended ? 'disabled' : ''} aria-label="${esc(x.entry(n))}"><span class="no">${n}</span>${SEATS.map(i => `<span class="${tone(p[i])} ${size(p[i] * g.rate)}">${p[i] ? signed(p[i] * g.rate) : ''}</span>`).join('')}<em>${about(e, g)}</em></button>`; }).join('') : `<p class="note">${x.empty}</p>`}</main>
    ${pen ? '<button class="veil" data-a="back" tabindex="-1" aria-hidden="true"></button>' : ''}<aside class="pen ${pen ? 'open ' + pen.k : ''}">${g.ended && !['menu', 'chart'].includes(pen?.k) ? closing(g, pts, true) : !pen ? ask(g, l) : pen.help ? sheet(g) : { win: winPen, multi: multiPen, fine: finePen, draw: drawPen, chart, end: () => closing(g, pts, false), menu: menuPen }[pen.k](g)}</aside></div>`;
}
const size = c => { const n = signed(c).length; return n > 8 ? 'xs' : n > 6 ? 's' : ''; };
const four = (g, a, now, not = -1, cls = '') => SEATS.filter(i => i !== not).map(i => `<button class="${cls}" data-a="${a}" data-v="${i}" aria-pressed="${now === i}">${esc(nameOf(g.ppl[i]))}</button>`).join('');
const ask = (g, l) => `<div class="top"><h2>${w().whoWon}</h2><button class="table" data-a="chart">${w().help}</button></div><div class="who">${SEATS.map(i => `<button data-a="won" data-v="${i}">${esc(nameOf(g.ppl[i]))}</button>`).join('')}</div><div class="rest"><button data-a="multi">${w().multi}</button><button data-a="fineNew">${w().fineBtn}</button><button data-a="drawNew">${w().drawn}</button><button class="endB" data-a="end" ${l.length ? '' : 'disabled'}>${w().end}</button></div>`;
// How the finished entry would read: four amounts, or nothing yet.
function foot(g, e) { const p = e && points(e, g), x = w(); return `<div class="foot"><div class="sumup" aria-live="polite">${SEATS.map(i => `<span><b>${esc(nameOf(g.ppl[i]))}</b><strong class="${p ? tone(p[i]) + ' ' + size(p[i] * g.rate) : 'nil'}">${p ? signed(p[i] * g.rate) : ''}</strong></span>`).join('')}</div><div class="do">${pen.id ? `<button class="strike" data-a="strike">${sure === 'strike' ? x.strikeSure : x.strike}</button>` : ''}<button class="main" data-a="put" ${e ? '' : 'disabled'}>${pen.id ? x.change : x.put}</button></div></div>`; }
const top = (t, sub = '') => `<div class="top"><h2>${t}${sub}</h2><button class="x" data-a="back">${w().cancel}</button></div>`;
const faans = (g, a, now, col, extra = '') => SEATS.concat(4, 5, 6, 7, 8, 9, 10).map(i => i + MIN).filter(f => f <= g.cap).map(f => `<button data-a="${a}" data-v="${f}${extra}" aria-pressed="${now !== null && now !== undefined && Math.min(now, g.cap) === f}" aria-label="${f === g.cap ? w().orMore(f) : w().faan(f)}"><b>${f}${f === g.cap && f < 13 ? '<sup>+</sup>' : ''}</b>${col === null ? '' : `<small>${money(price(f, g.cap)[col] * g.rate)}</small>`}</button>`).join('');
const winEntry = () => pen.from === undefined || !pen.f ? null : { k: 'win', w: pen.w, from: pen.from, f: pen.f, by: pen.from === null ? pen.by ?? null : null, ...(pen.pat?.length ? { pat: pen.pat } : {}) };
function winPen(g) {
  const x = w(), self = pen.from === null, pat = (pen.pat ?? []).filter(k => k !== 'self');
  return `${top(x.wins(esc(nameOf(g.ppl[pen.w]))))}<h3>${x.how}</h3><div class="pills how"><button class="self" data-a="from" data-v="-1" aria-pressed="${self}">${x.self}</button>${four(g, 'from', pen.from, pen.w)}</div>
    <h3>${x.faanQ}<button class="table" data-a="help" ${pen.from === undefined ? 'disabled' : ''}>${x.help}</button></h3><div class="faan n${g.cap}">${faans(g, 'f', pen.f, pen.from === undefined ? null : self ? 1 : 0)}</div>${pat.length ? `<p class="eg">${[...new Set(pat)].map(k => F[k][lang === 'zh' ? 1 : 0]).join(lang === 'zh' ? '、' : ', ')}</p>` : ''}
    ${self ? `<h3>${x.liable}</h3><div class="pills by"><button data-a="by" data-v="-1" aria-pressed="${(pen.by ?? null) === null}">${x.nobody}</button>${four(g, 'by', pen.by, pen.w)}</div>` : ''}${foot(g, winEntry())}`;
}
const multiEntry = () => { const l = SEATS.filter(i => i !== pen.from && pen.wins[i]); return pen.from === undefined || l.length < 2 ? null : { k: 'multi', from: pen.from, wins: l.map(i => [i, pen.wins[i]]) }; };
const multiPen = g => `${top(w().multi)}<h3>${w().threw}</h3><div class="pills how">${four(g, 'mfrom', pen.from)}</div>${pen.from === undefined ? '' : `<h3>${w().multiQ}</h3>${SEATS.filter(i => i !== pen.from).map(i => `<div class="each"><b>${esc(nameOf(g.ppl[i]))}</b><div class="faan small n${g.cap}">${faans(g, 'mf', pen.wins[i] ?? null, null, '.' + i)}</div></div>`).join('')}<p class="eg">${w().multiNote}</p>`}${foot(g, multiEntry())}`;
const fineEntry = () => pen.w === undefined ? null : { k: 'fine', w: pen.w };
const finePen = g => `${top(w().fineBtn)}<h3>${w().fineQ}</h3><div class="pills how">${four(g, 'fw', pen.w)}</div><p class="eg">${w().fineOf(Math.min(g.fine, g.cap), money(price(g.fine, g.cap)[1] * g.rate))}</p>${foot(g, fineEntry())}`;
const drawPen = () => `${top(w().drawn)}<p class="eg">${w().drawnNote}</p><div class="do"><button class="strike" data-a="strike">${sure === 'strike' ? w().strikeSure : w().strike}</button></div>`;
// The 番數表 to read: what each number of 番 pays in this game, and what every pattern counts.
function chart(g) {
  const x = w(), zh = lang === 'zh', by = new Map(); for (const k of Object.keys(F)) by.set(F[k][2], [...(by.get(F[k][2]) ?? []), F[k][zh ? 1 : 0]]); const nums = Object.keys(PAY).map(Number).filter(f => f <= g.cap);
  return `<div class="top"><h2>${x.sheet}</h2><button class="x" data-a="back">${x.close}</button></div><table class="pays"><thead><tr>${x.chartPay.map(t => `<th scope="col">${t}</th>`).join('')}</tr></thead><tbody>${nums.map(f => `<tr><th scope="row">${f}${f === g.cap && f < 13 ? '<sup>+</sup>' : ''}</th>${[0, 1].map(i => `<td>${money(price(f, g.cap)[i] * g.rate)}</td>`).join('')}</tr>`).join('')}</tbody></table>
    <dl class="pats">${[...by].sort((a, b) => (a[0] || 99) - (b[0] || 99)).map(([n, l]) => `<div><dt>${n ? x.faan(n) : x.limits}</dt><dd>${l.map(t => `<span>${t}</span>`).join('')}</dd></div>`).join('')}</dl>`;
}
const SEAL = () => `<svg class="seal ${stamped === view.id ? 'press' : ''} ${lang}" viewBox="0 0 120 120" role="img" aria-label="${w().seal}"><rect x="5" y="5" width="110" height="110" rx="9"/><rect class="in" x="13" y="13" width="94" height="94" rx="4"/>${lang === 'zh' ? '<text x="60" y="53">結</text><text x="60" y="98">清</text>' : `<text x="60" y="73">${w().seal}</text>`}</svg>`;
function closing(g, pts, done) {
  const x = w(), l = settle(pts), n = i => `<b>${esc(nameOf(g.ppl[i]))}</b>`; return `${done ? `<div class="top"><h2>${x.settle}</h2></div>` : top(x.settle)}<div class="pay ${done ? 'done' : ''}"><div>${l.length ? `<p class="eg">${x.fewest}</p><ul>${l.map(([a, b, p]) => `<li>${x.pay(n(a), n(b), `<strong>${money(p * g.rate)}</strong>`)}</li>`).join('')}</ul>` : `<p class="eg">${x.even}</p>`}</div>${done ? SEAL() : ''}</div><div class="do">${done ? `<button class="line2" data-a="reopen">${x.again}</button>` : `<button class="main" data-a="finish">${x.finish}</button>`}</div>`;
}
const menuPen = () => `<div class="top"><h2>${w().menuOf}</h2><button class="x" data-a="back">${w().close}</button></div><div class="menu"><button data-a="chart">${w().help}</button>${G().ended ? '' : `<button data-a="settings">${w().edit}</button>`}<button data-a="lang">${w().other}</button><button class="strike" data-a="del">${sure === 'del' ? w().delSure : w().del}</button></div>`;
// The 番數表, to tick.
function sheet(g) {
  const x = w(), self = pen.from === null, p = pen.ticks, zh = lang === 'zh', n = count(p), lim = isLimit(p), o = offered(self), item = k => { const c = p.filter(y => y === k).length, fixed = k === 'self'; return `<button data-a="tick" data-v="${k}" aria-pressed="${c > 0}" ${fixed ? 'disabled' : ''}><span>${F[k][zh ? 1 : 0]}${c > 1 ? ' ×2' : ''}</span>${F[k][2] ? `<small>${F[k][2] * Math.max(1, c)}</small>` : ''}</button>`; };
  return `<div class="top"><h2>${x.sheet}</h2><button class="x" data-a="back">${x.back}</button></div><p class="eg">${x.sheetNote}</p><div class="ticks">${Object.values(o).map(l => `<div>${l.map(item).join('')}</div>`).join('')}<h3>${x.flowers}</h3><div>${FLOWERS.map(item).join('')}</div><h3>${x.limits}</h3><div>${LIMITS.map(item).join('')}</div></div><div class="do stick">${p.filter(k => k !== 'self').length ? `<button class="line2" data-a="untick">${x.clear}</button>` : ''}<button class="main" data-a="use" ${lim || n >= MIN ? '' : 'disabled'}>${lim ? x.useLimit : n >= MIN ? x.use(n) : x.few(n)}</button></div>`;
}

// ---------- drawing ----------
function draw(moved = false) {
  document.documentElement.lang = lang === 'zh' ? 'zh-HK' : 'en'; document.title = w().title; const old = $('.pen'), y = old?.scrollTop ?? 0, f = document.activeElement?.closest?.('[data-a]'), at = f && [f.dataset.a, f.dataset.v], py = $('.lines')?.scrollTop ?? 0;
  $('#page').innerHTML = { home, setup, game }[view.p](); document.body.dataset.p = view.p; if (moved && view.p !== 'game') scrollTo(0, 0); const p = $('.pen'); if (p && !moved) p.scrollTop = y; const l = $('.lines'); if (l && !moved) l.scrollTop = py;
  if (at) $(`[data-a="${at[0]}"]${at[1] === undefined ? '' : `[data-v="${CSS.escape(at[1])}"]`}`)?.focus({ preventScroll: true }); fresh = stamped = '';
}

// ---------- what the buttons do ----------
const write = (e, text) => { const g = G(); if (!pen?.id && g.list.length >= MOST) return say(w().full); const now = clock(g), old = pen?.id && g.list.find(x => x.id === pen.id), put = { ...e, id: old?.id ?? id(10), at: old?.at ?? now, t: now }; change(g, () => { g.list = [...g.list.filter(x => x.id !== put.id), put]; }); fresh = put.id; const open = pen; pen = null; if (open) back(); else draw(); say(text, { game: g.id, id: put.id, was: old ?? null }); };
const ACTS = {
  new() { begin(); }, back, lang() { lang = lang === 'zh' ? 'en' : 'zh'; ls.set('hjl-lang', lang); draw(); }, all() { home.all = true; draw(); },
  async open(v) { go({ p: 'game', id: v }); const s = D.sums.find(s => s.id === v), g = D.games[v]; if (key && !D.dirty[v] && (!g || (s && s.v !== stamp(g)))) { try { await fetchOne(v); keep(); } catch { if (!g) state = 'waiting'; } if (view.id === v) draw(); } },
  // the settings
  seat(v) { const i = set.ppl.findIndex(p => who(p) === v); if (i >= 0) set.ppl.splice(i, 1); else if (set.ppl.length < 4) { const n = D.names.find(n => 'm' + n.id === v); set.ppl.push(n ? { m: n.id, name: n.name } : set.guests.find(p => who(p) === v)); } draw(); },
  rate(v) { set.rate = +v; set.own = false; draw(); }, own() { set.own = true; draw(); $('[name=rate]')?.select(); }, cap(v) { if (set.fine === set.cap || set.fine > +v) set.fine = +v; set.cap = +v; draw(); }, fine(v) { set.fine = +v; draw(); },
  start() {
    const { rate, cap } = set, fine = Math.min(set.fine, cap); D.last = { ppl: set.ppl, rate, cap, fine }; if (set.id) { const g = D.games[set.id]; change(g, now => { Object.assign(g, { rate, cap, fine, t: now }); }); set = null; return back(); }
    const now = Date.now(), g = { id: id(14), t: now, at: now, ended: null, gone: false, rate, cap, fine, ppl: set.ppl.map(({ m, name }) => ({ m: m || 0, name })), list: [] }; change(g, () => {}); set = null; view = { p: 'game', id: g.id }; history.replaceState({ view }, ''); draw(true);
  },
  // writing a hand down
  won(v) { go(view, { k: 'win', w: +v }); }, multi() { go(view, { k: 'multi', wins: {} }); }, fineNew() { go(view, { k: 'fine' }); }, drawNew() { write({ k: 'draw' }, w().done); }, chart() { if (pen) { pen = { k: 'chart' }; draw(true); } else go(view, { k: 'chart' }); }, end() { go(view, { k: 'end' }); }, menu() { if (pen?.k === 'menu') return back(); pen ? (pen = { k: 'menu' }, draw(true)) : go(view, { k: 'menu' }); },
  edit(v) { const e = G().list.find(x => x.id === v), p = e.k === 'multi' ? { k: 'multi', id: v, from: e.from, wins: Object.fromEntries(e.wins) } : { ...e }; if (pen) { pen = p; sure = ''; draw(true); } else go(view, p); },
  from(v) { pen.from = v === '-1' ? null : +v; if (pen.from !== null) pen.by = null; if (pen.pat?.length) { pen.pat = fit(pen.pat, pen.from === null); if (!pen.pat.filter(k => k !== 'self').length) pen.pat = []; else if (!isLimit(pen.pat)) { const n = count(pen.pat); pen.f = n >= MIN ? n : null; } } draw(); },
  f(v) { pen.f = +v; pen.pat = []; draw(); }, by(v) { pen.by = v === '-1' ? null : +v; draw(); }, mfrom(v) { pen.from = +v; delete pen.wins[v]; draw(); }, mf(v) { const [f, i] = v.split('.').map(Number); if (pen.wins[i] === f) delete pen.wins[i]; else pen.wins[i] = f; draw(); }, fw(v) { pen.w = +v; draw(); },
  put() { const e = { win: winEntry, multi: multiEntry, fine: fineEntry }[pen.k](); if (e) write(e, w().done); },
  strike() { if (sure !== 'strike') { sure = 'strike'; return draw(); } const g = G(), old = g.list.find(x => x.id === pen.id), now = clock(g); change(g, () => { g.list = g.list.map(x => x.id === old.id ? { ...x, x: 1, t: now } : x); }); pen = null; say(w().struck, { game: g.id, id: old.id, was: old }); back(); },
  undo() { const u = say.undo, g = u && D.games[u.game]; say(''); if (!g || g.ended) return; const now = clock(g); change(g, () => { g.list = g.list.map(x => x.id !== u.id ? x : u.was ? { ...u.was, t: now } : { ...x, x: 1, t: now }); }); draw(); },
  help() { const p = { ...pen, help: true, ticks: fit(pen.pat ?? [], pen.from === null) }; pen = p; history.pushState({ view, pen: { k: 'win' } }, ''); draw(true); }, tick(v) { pen.ticks = tick(pen.ticks, v, pen.from === null); draw(); }, untick() { pen.ticks = fit([], pen.from === null); draw(); },
  use() { const p = pen.ticks; pen.f = isLimit(p) ? 13 : count(p); pen.pat = p; back(); },
  // the end
  finish() { const g = G(), now = clock(g); change(g, t => { g.ended = now; g.t = t; }); say(''); stamped = g.id; pen = null; back(); }, reopen() { const g = G(); change(g, t => { g.ended = null; g.t = t; }); draw(); }, settings() { const g = G(); pen = null; history.replaceState({ view }, ''); begin(g); },
  del() { if (sure !== 'del') { sure = 'del'; return draw(); } const g = G(); change(g, t => { g.gone = true; g.t = t; }); if (!key) { delete D.games[g.id]; delete D.dirty[g.id]; keep(); } pen = null; say(w().gone); back(); },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) ACTS[b.dataset.a]?.(b.dataset.v); });
document.addEventListener('submit', e => { e.preventDefault(); if (e.target.dataset.f !== 'guest') return; const name = tidy(e.target.guest.value); if (!name) return; const in_ = D.names.find(n => n.name === name), p = in_ ? { m: in_.id, name } : { m: 0, name }; if (!in_ && !set.guests.some(g => g.name === name)) set.guests.push(p); if (set.ppl.length < 4 && !set.ppl.some(q => who(q) === who(p))) set.ppl.push(p); document.activeElement.blur(); draw(); });
document.addEventListener('input', e => { if (e.target.name !== 'rate') return; const n = Math.round(parseFloat(e.target.value.replace(',', '.')) * 100); set.rate = n >= 1 && n <= 1_000_000 ? n : 0; $('.eg').textContent = eg(); $('.fn').textContent = fn(); $('[data-a=start]').disabled = !(set.rate && set.ppl.length === 4); });
addEventListener('keydown', e => { if (e.key === 'Escape' && pen) back(); });

draw(); sync(); if ('serviceWorker' in navigator) navigator.serviceWorker.register('/ledger/sw.js', { scope: '/ledger/' }).catch(() => {});
if (new URLSearchParams(location.search).has('test')) window.__l = { D, get view() { return view; }, get pen() { return pen; }, get state() { return state; }, sync };
