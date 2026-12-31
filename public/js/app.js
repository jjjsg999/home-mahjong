import { kindOf, PAY, CAPS } from './rules.js';
import { put } from './tiles.js';
import { T, F, SAY } from './text.js';
import { Net, VERSION } from './net.js';
import { GROUP, roomOf } from './group.js';
import { sound, clack, breakShot, chime, speak, wake, hasVoice } from './sound.js';
import qrcode from './qr.js';
import { makePages } from './pages.js';

const $ = id => document.getElementById(id), esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const WIND = '東南西北', COL = ['#e4503c', '#f2ab2e', '#58b1ec', '#b98af0'], LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const store = { get(k, d = '') { try { return localStorage.getItem('hjw-' + k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('hjw-' + k, v); } catch {} } };
let lang = store.get('lang', 'zh') === 'en' ? 'en' : 'zh', name = store.get('name');
let net = null, online = true, R = null;          // the line, whether it is up, and the last thing the room said
// A link may carry a table (#KONG), a family (#f.key) or both (#KONG.key). #g.key is that group's own table, and #g.key.2 goes straight in as person 2:
// J Games Library sends people here that way. #j.room.pass is what that table's QR code holds: it lets a friend in for this sitting, without the key. The phone remembers its family and which name is its own.
const LIBRARY = 'https://j-games-library.jjjsg999.workers.dev/';
const readLink = () => { const g = location.hash.match(/^#g\.([a-z0-9]{12})(?:\.(\d{1,3}))?$/); if (g) return { table: GROUP, family: g[1], member: +g[2] || 0 }; const j = location.hash.match(/^#j\.([0-9a-f]{24})\.([a-z0-9]{8})$/); if (j) return { table: GROUP, family: '', visit: { room: j[1], pass: j[2] } }; const m = location.hash.match(/^#(?:([A-Za-z]{4})|f)(?:\.([a-z0-9]{12}))?$/); return { table: m?.[1]?.toUpperCase() || '', family: m?.[2] || '' }; };
let fam = { key: store.get('family'), names: [] }, me0 = +store.get('member', 0) || 0; try { fam.names = JSON.parse(store.get('names', '[]')); } catch {}
const member = () => fam.names.find(n => n.id === me0), known = () => fam.names.length > 0, guest = () => !known() || me0 < 0, myName = () => guest() ? name.trim() : member()?.name || '';
function useFamily(key) { if (!key || key === fam.key) return; fam = { key, names: [] }; me0 = 0; store.set('family', key); store.set('names', '[]'); store.set('member', 0); }
async function loadFamily() {
  const key = fam.key; if (!key) return; try {
    const r = await fetch('/api/family/names', { headers: { 'X-Family': key }, cache: 'no-store' }); if (key !== fam.key) return;
    if (r.status === 404) { fam = { key: '', names: [] }; store.set('family', ''); store.set('names', '[]'); if (invite === GROUP) { invite = ''; busy = false; said = { k: 'noGroup' }; } } else if (r.ok) { fam.names = (await r.json()).names; store.set('names', JSON.stringify(fam.names)); if (me0 > 0 && !member()) me0 = 0; if (!R && panel !== 'board') { B.load(); B.loadSaves(); } const s = R?.seats[R.me]; if (s && member() && s.coach !== member().coach) net?.send({ k: 'coach', on: member().coach }); }
  } catch { return; } if (!R) draw(); }
const first0 = readLink(); let visit = first0.visit || null; // visit: at a group's table as a friend
// Someone of the group who scans its QR code is not a visitor: this phone knows the key that table was made from.
async function atHome() { const v = visit; if (v && fam.key && await roomOf(fam.key) === v.room && visit === v) { visit = null; if (!R) draw(); } }
let invite = first0.table, said = null, busy = false; useFamily(first0.family); if (first0.member) { me0 = first0.member; store.set('member', me0); }
let pick = null, choose = null, sent = -1, panel = null, results = -1, slow = false, asked = { q: -1, at: 0 }, seenEv = null, sure = '', offAt = 0, lobbyKey = '';
const t = () => T[lang], pts = n => n.toLocaleString('en');
const who = p => { const s = R.seats[p]; return !s ? t().empty : s.bot ? t().bots[s.bot] : s.name || (p === R.me ? t().you : t().winds[p]); }, whoYou = p => p === R.me && lang === 'en' ? 'You' : who(p);
const rel = p => (p - R.me + 4) % 4, isHost = () => R.host === R.me, resting = () => R.phase === 'play' && !!R.seats[R.me].rest;
put(document);
const B = makePages({ t, sheet: { button: cls => sheetButton(cls, 'data-b'), get: () => getSheet() }, lang: () => lang, esc, tile: (...a) => tile(...a), pts, key: () => fam.key, draw: () => draw(), store, me: () => guest() ? 0 : me0, rec: () => guest() || !member() || visit ? '' : toggle('coach', t().coach, member().coach), recOn: () => !!member()?.coach, canContinue: () => !R || (R.phase === 'lobby' && isHost()), wide: () => screen() === 'table' || innerWidth >= 900 || (innerWidth > innerHeight && innerWidth >= 600) });

/* ---------- fitting the table to the screen ---------- */
let L = {}; const COLS = 19, ROWS = 6, SPOTS = [];
for (let r = 0; r < 3; r++) { const x0 = r, x1 = COLS - 1 - r, y0 = r, y1 = ROWS - 1 - r; for (let x = x0; x <= x1; x++) SPOTS.push([x, y1]); for (let y = y1 - 1; y >= y0; y--) SPOTS.push([x1, y]); for (let x = x1 - 1; x >= x0; x--) SPOTS.push([x, y0]); for (let y = y0 + 1; y < y1; y++) SPOTS.push([x0, y]); }
function fit() {
  const vw = innerWidth, vh = innerHeight, turned = matchMedia('(pointer:coarse)').matches && vh > vw;
  let W = turned ? vh : vw, H = turned ? vw : vh; W = Math.min(W, H * 2.35); H = Math.min(H, W / 1.5);
  const u = H / 390, hw = Math.min((W - 22 * u) / 14.95, 50 * u), top = 54 * u, bottom = H - hw * 1.36 - 44 * u, side = 104 * u;
  const dw = Math.min((W - 2 * side) / (COLS * 1.04), (bottom - top) / (ROWS * 1.43)), rw = COLS * dw * 1.04, rh = ROWS * dw * 1.43, x = (W - rw) / 2, y = top + (bottom - top - rh) / 2;
  L = { W, H, u, hw, dw, turned, side: x - 10 * u, tall: bottom - top, tw: Math.min(27 * u, (W - 300 * u) / 15) };
  const st = $('stage').style; Object.entries({ W, H, hw, dw, rx: x, ry: y, rw, rh, sw: x - 10 * u, st: top, sb: H - bottom }).forEach(([k, v]) => st.setProperty('--' + k, v.toFixed(2) + 'px')); st.setProperty('--u', u.toFixed(4));
  document.body.classList.toggle('turned', turned);
}
addEventListener('resize', () => { fit(); cache.clear(); draw(); });

/* ---------- drawing the table ---------- */
const cache = new Map(), html = (id, h) => { if (cache.get(id) !== h) { cache.set(id, h); $(id).innerHTML = h; } };
const face = k => `<svg viewBox="0 0 60 80" aria-hidden="true"><use href="#k${k}"/></svg>`, edge = p => `style="--e:${COL[p]}"`;
const tile = (id, cls = '', more = '') => `<i class="t ${cls}" ${more}>${face(kindOf(id))}</i>`;
const meld = (m, p) => { const c = edge(p), b = `<i class="t back" ${c}></i>`; return m.type === 'ckong' ? `<span class="meld four">${b}${tile(m.tiles[0], '', c)}${tile(m.tiles[1], '', c)}${b}</span>`
  : m.type === 'kong' ? `<span class="meld">${tile(m.tiles[0], '', c)}<span class="pile">${tile(m.tiles[1], '', c)}${tile(m.tiles[3], 'up', c)}</span>${tile(m.tiles[2], '', c)}</span>` : `<span class="meld">${m.tiles.map(id => tile(id, '', c)).join('')}</span>`; };
const flowers = (v, p) => `<div class="fl">${v.seats[p].flowers.map(id => tile(id, '', edge(p))).join('')}</div>`;
function person(v, p) {
  const on = v.phase === 'turn' && v.turn === p, owes = v.seats.some(x => x.liable === p);
  return `<div class="who ${on ? 'on' : ''}" style="--c:${COL[p]}"><b class="wind">${WIND[v.seats[p].wind]}</b><span class="nm">${esc(who(p))}</span><span class="pt">${pts(v.scores[p])}</span>${p === v.dealer ? '<span class="tag deal">莊</span>' : ''}${owes ? '<span class="tag bao">包</span>' : ''}${R.phase === 'play' && R.seats[p].rest ? `<span class="tag cpu">${R.seats[p].rest === 'host' ? t().coverTag : t().restTag}</span>` : ''}${on && p !== R.me && slow && !R.seats[p].bot && !R.seats[p].rest ? `<button class="nudge" data-a="nudge">${t().nudge}</button>` : ''}</div>`;
}
const screen = () => !R ? 'home' : R.phase === 'lobby' ? 'lobby' : 'table';
// ---------- the tile that was just thrown ----------
// It first lies in front of whoever threw it, in their colour and with their name, and only then goes to the line round the edge, where a
// tile's place says nothing about who threw it. It stays while someone is deciding, and otherwise for HOLD or until the next one is thrown.
const HOLD = 1400; let cast = null, castTimer = 0;
function lay(v) {
  const n = v.thrown.at(-1); if (v.fresh !== null && n?.id === v.fresh) { if (cast?.id !== n.id || cast.by !== n.by || cast.hand !== v.hand) cast = { id: n.id, by: n.by, hand: v.hand, at: Date.now() }; return; }
  if (!cast) return; const left = cast.at + HOLD - Date.now();
  if (v.phase === 'over' ? v.result.from !== cast.by || v.result.self : n?.id !== cast.id || cast.hand !== v.hand || left <= 0) cast = null; // when someone wins on it, it stays until the result is shown
  else if (v.phase !== 'over') { clearTimeout(castTimer); castTimer = setTimeout(() => { if (R?.v) draw(); }, left + 10); }
}
// Where something is on the table, whichever way round the phone is held.
const spot = e => { let x = e.offsetWidth / 2, y = e.offsetHeight / 2; for (let n = e; n && n.id !== 'stage'; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; } return { x, y, w: e.offsetWidth }; };
// From in front of the player to its place in the line.
function glide(id, a) { const e = document.querySelector(`#ring [data-id="${id}"]`); if (!a || !e?.animate || matchMedia('(prefers-reduced-motion:reduce)').matches) return; const b = spot(e); e.style.zIndex = 5; e.animate([{ transform: `translate(${a.x - b.x}px,${a.y - b.y}px) scale(${a.w / b.w})` }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.3,.1,.2,1)' }).onfinish = () => { e.style.zIndex = ''; }; }
const short = n => [...n].length > 8 ? [...n].slice(0, 7).join('') + '…' : n;
function draw() {
  document.documentElement.lang = lang === 'zh' ? 'zh-HK' : 'en'; document.title = lang === 'zh' ? '何家雀王大賽' : 'Family Mahjong Championship';
  const sc = screen(); if (document.body.dataset.screen !== sc) { document.body.dataset.screen = sc; scrollTo(0, 0); }
  const down = sc === 'lobby' && !online && Date.now() - offAt > 900; $('net').hidden = !down; $('net').textContent = down ? t().re : '';
  $('home').hidden = sc !== 'home'; $('front').hidden = sc !== 'lobby'; stayAwake(sc === 'table');
  if (sc === 'home') return home(); if (sc === 'lobby') return lobby(); over();
  const v = R.v, me = R.me, o = R.paused || sent === v.q || resting() ? null : v.ask, at = d => (me + d) % 4;
  for (const [id, p] of [['right', at(1)], ['top', at(2)], ['left', at(3)]]) {
    const ms = v.seats[p].melds, wide = ms.some(m => m.type === 'ckong') ? 4.05 : 3.1, mw = id === 'top' ? L.tw : Math.min(27 * L.u, (L.side - 4 * L.u) / wide, (L.tall - 100 * L.u) / (1.6 * Math.max(3, ms.length)));
    html(id, person(v, p) + flowers(v, p) + `<div class="melds" style="--mw:${mw.toFixed(1)}px">${ms.map(m => meld(m, p)).join('')}</div>`);
  }
  html('mine', person(v, me) + flowers(v, me));
  const was = cast, from = was && document.querySelector('#cast .t') && spot(document.querySelector('#cast .t')); lay(v);
  html('ring', v.thrown.filter(d => d.id !== cast?.id).map((d, i, l) => { const [x, y] = SPOTS[i] || SPOTS.at(-1); return tile(d.id, i === l.length - 1 && !cast ? 'last' : '', `data-id="${d.id}" style="--x:${x};--y:${y};--e:${COL[d.by]}"`); }).join(''));
  html('cast', cast ? `<div class="cast f${rel(cast.by)}"><div style="--c:${COL[cast.by]}">${cast.by === me ? '' : `<b>${esc(who(cast.by))}</b>`}${tile(cast.id, '', edge(cast.by))}</div></div>` : '');
  if (was && was.id !== cast?.id) glide(was.id, from);
  html('mid', `<div class="rose">${[2, 1, 3, 0].map(d => `<b class="w${d} ${v.phase === 'turn' && v.turn === at(d) ? 'on' : ''}" style="--c:${COL[at(d)]}">${WIND[v.seats[at(d)].wind]}</b>`).join('')}</div><div class="count"><b>${v.left}</b> ${t().tiles}</div><div class="rnd">${t().roundOf(t().winds[v.round], (v.dealer - v.first + 4) % 4 + 1)}</div>`);
  const mine = v.seats[me].hand || [], fresh = v.phase === 'turn' ? v.drawn : null, hand = mine.filter(id => id !== fresh), want = v.claimed && o ? (o.pong || o.kong ? [kindOf(v.claimed.id)] : (o.chow || []).flat()) : [];
  const one = (id, extra = '') => `<button class="slot ${extra} ${pick === id ? 'picked' : ''} ${want.includes(kindOf(id)) ? 'want' : ''}" data-tile="${id}" aria-label="${esc(t().tile(kindOf(id)))}">${tile(id, 'stand', edge(me))}</button>`;
  html('hand', `<div class="melds">${v.seats[me].melds.map(m => meld(m, me)).join('')}</div><div class="own">${hand.map(id => one(id)).join('')}${fresh !== null ? one(fresh, 'new') : ''}</div>`);
  acts(v, o); clock(v); sheet(v);
}
const btn = (a, c, label) => `<button class="act ${a}" data-a="${a}"><b>${c}</b>${lang === 'en' ? `<small>${label}</small>` : ''}</button>`;
function acts(v, o) {
  let h = '', hint = '', strong = false; if (!o) choose = null;
  if (resting()) { html('acts', `<button class="go imback" data-a="iAmBack">${t().iAmBack}</button>`); html('hint', R.paused ? t().allRest : t().resting); $('hint').classList.add('strong'); return; }
  if (choose) h = choose.map((c, i) => `<button class="opt" data-opt="${i}">${c.tiles.map(k => `<i class="t">${face(k)}</i>`).join('')}</button>`).join('') + btn('undo', '返', t().undo);
  else if (o) {
    if (o.win) h += btn('win', o.throw ? '自摸' : '糊', t().win);
    if (o.kongs?.length || o.kong) h += btn('kong', '槓', t().kong);
    if (o.pong) h += btn('pong', '碰', t().pong);
    if (o.chow?.length) h += btn('chow', '上', t().chow);
    if (!o.throw) h += btn('pass', '過', t().pass);
    strong = o.short != null; hint = esc(strong ? t().short(o.short) : o.throw ? t().yourTurn : t()[v.claimed.kind === 'kong' ? 'robs' : 'threw'](short(who(v.claimed.from)), t().tile(kindOf(v.claimed.id))));
  } else if (v.waiting) hint = `${t().someone}${slow ? ` <button class="nudge" data-a="nudge">${t().nudge}</button>` : ''}`;
  if (o && !o.throw) h = `<span class="take" style="--c:${COL[v.claimed.from]}"><b>${esc(who(v.claimed.from))}</b>${tile(v.claimed.id, '', edge(v.claimed.from))}</span>` + h;
  html('acts', h); html('hint', hint && `<span>${hint}</span>`); $('hint').classList.toggle('strong', strong);
  const s = $('hint').firstElementChild, a = $('acts'); if (s) s.style.visibility = h && s.offsetLeft + s.offsetWidth > a.offsetLeft - 4 ? 'hidden' : ''; // never half behind the buttons, which carry the name as well
}
let clockAt = 0, clockOf = 0;
function clock(v) { const on = R.clock && !R.paused && (v.phase === 'turn' || v.phase === 'claim'); $('clock').hidden = !on; $('clock').classList.toggle('me', !!v.ask); }
setInterval(() => { // the clock bar, and offering a nudge once someone has been slow for a while
  if (screen() !== 'table') return; if (!$('clock').hidden) { const n = Math.max(0, clockAt - Date.now()); $('clock').style.setProperty('--p', n / clockOf * 100 + '%'); $('clock').classList.toggle('low', n < 6000); }
  const now = !R.paused && Date.now() - asked.at > 8000 && (R.v.phase === 'turn' || R.v.phase === 'claim'); if (now !== slow) { slow = now; draw(); }
}, 200);

/* ---------- sheets over the table ---------- */
const stamp = (txt, c) => `<span class="stamp ${c}">${txt}</span>`;
function sheet(v) {
  const off = !online && Date.now() - offAt > 900, lost = R.paused ? R.seats.map((p, i) => p.lost && !p.rest ? i : -1).filter(i => i >= 0) : [];
  const kind = off ? 'off' : panel || (R.phase === 'end' ? 'end' : lost.length ? 'lost' : v.phase === 'over' && results === v.q ? 'result' : null), el = $('sheet');
  el.hidden = !kind; if (!kind) { cache.delete('sheet'); el.innerHTML = ''; el.dataset.kind = ''; return; } el.dataset.kind = kind;
  keep(el, () => html('sheet', { off: () => `<div class="lost" style="--c:#f6c453"><b class="wind">…</b><h2>${t().re}</h2><p>${t().reNote}</p><button data-a="quit">${t().leave}</button></div>`,
    lost: () => `<div class="lost" style="--c:${COL[lost[0]]}"><b class="wind">…</b><h2>${(lost.every(p => R.seats[p].due) ? t().due : t().lost)(esc(lost.map(who).join(t().and)))}</h2><p>${lost.every(p => R.seats[p].due) ? t().dueNote : t().lostNote}<br>${isHost() ? t().coverNote : t().askHost}</p>${isHost() ? lost.map(p => `<button class="go" data-cover="${p}">${t().cover(esc(who(p)))}</button>`).join('') : ''}<div class="two">${resting() ? `<button data-a="iAmBack">${t().iAmBack}</button>` : isHost() ? `<button data-a="endGame">${sure === 'end' ? t().endSure : t().endGame}</button>` : ''}<button data-a="menu">${t().menu}</button></div></div>`,
    result: () => result(v), end: () => final(v), menu, pay, list, board: B.view, now: () => soFar(v) }[kind]()));
}
// A page that scrolls stays where it was when it is drawn again, and when someone comes back to it.
function keep(el, f) { const a = el.querySelector('[data-scroll]'); if (a) B.s.scrolls[a.dataset.scroll] = a.scrollTop; f(); const b = el.querySelector('[data-scroll]'); if (b && b !== a) b.scrollTop = B.s.scrolls[b.dataset.scroll] || 0; }
// ☰ 本場戰況: how each hand of this match went, at any table.
const soFar = v => B.now([0, 1, 2, 3].sort((a, b) => v.scores[b] - v.scores[a]).map(p => [`<b class="wind" style="--c:${COL[p]}">${WIND[v.seats[p].wind]}</b>`, who(p), v.scores[p] - v.start]), t().b.soFar(lang === 'zh' ? WIND[v.round] : t().winds[v.round], v.phase === 'over' ? v.hand : v.hand - 1));
// Between hands: who has pressed 準備好 and who is still looking at the hand. A computer's seat never keeps anyone waiting.
const looking = p => !R.ready.includes(p) && !R.seats[p].bot && !R.seats[p].rest;
const state = p => R.seats[p].lost && !R.seats[p].rest ? `<span class="off">${t().dropped}</span>` : R.seats[p].rest ? `<span class="see">${R.seats[p].rest === 'host' ? t().coverTag : t().restTag}</span>` : looking(p) ? `<span class="see wait">${t().looking}</span>` : `<span class="see ok">✓ ${t().ready}</span>`;
function result(v) {
  const r = v.result, rows = [0, 1, 2, 3].map(i => ((r.draw ? v.dealer : r.winner) + i) % 4), done = !looking(R.me), late = [0, 1, 2, 3].filter(looking);
  return `<div class="res"><div class="rows">${rows.map(p => { const q = v.seats[p], d = r.pay[p], win = p === r.winner; return `<div class="row ${win ? 'winner' : ''}"><div class="line" style="--c:${COL[p]}"><b class="wind">${WIND[q.wind]}</b><span class="nm">${esc(who(p))}</span>${r.liable === p ? stamp('包牌', 'b') : p === r.from ? stamp('出銃', '') : ''}${flowers(v, p)}<span class="end"><span class="pt">${pts(v.scores[p])}</span><span class="d ${d > 0 ? 'plus' : d < 0 ? 'minus' : ''}">${d ? (d > 0 ? '+' : '−') + Math.abs(d) : ''}</span>${state(p)}</span></div>
    <div class="tiles">${q.melds.map(m => meld(m, p)).join('')}<span class="meld">${(q.hand || []).map(id => tile(id, '', edge(p))).join('')}</span>${win ? tile(r.id, 'winning', edge(r.self ? p : r.from)) : ''}</div></div>`; }).join('')}</div>
    <div class="score"><h2>${r.draw ? t().drawn : (r.self ? t().wonSelf : t().won)(esc(whoYou(r.winner)))}</h2>${r.draw ? `<p>${t().drawnNote}</p>` : `<ul>${r.lines.map(l => `<li><span>${F[l[0]][lang === 'zh' ? 1 : 0]}${lang === 'en' ? ` <em>${F[l[0]][1]}</em>` : ''}</span><b>${r.limit ? (lang === 'zh' ? '爆棚' : t().limit) : l[1]}</b></li>`).join('')}</ul><div class="sum"><span>${t().total}${r.raw > r.faan ? `<small>${t().capAt(r.faan)}</small>` : ''}</span><b>${r.raw}</b> ${t().faan}</div><p>${paid(r)}</p>`}
    <div class="foot2">${isHost() ? [0, 1, 2, 3].filter(p => R.seats[p].lost && !R.seats[p].rest).map(p => `<button data-cover="${p}">${t().cover(esc(short(who(p))))}</button>`).join('') : ''}${resting() ? `<button class="go" data-a="iAmBack">${t().iAmBack}</button>` : `<button class="go" data-a="ready" ${done ? 'disabled' : ''}>${done ? t().waitFor(esc(late.map(p => short(who(p))).join(t().and))) : late.length === 1 ? t().onlyYou : t().ready}</button>`}</div></div></div>`;
}
function paid(r) {
  const x = pts(Math.max(...r.pay)); if (r.liable !== null) return t().payBao(esc(whoYou(r.liable)), t().whys[r.why], x);
  return r.self ? t().payAll(pts(-Math.min(...r.pay))) : (r.rob ? t().payRob : t().pays)(esc(whoYou(r.from)), x);
}
// Final scores. With computers in it, or people who came and went, only the people are listed: their own points, and their places.
function final(v) {
  const l = R.results || [], side = ours() ? B.after(R.last) : '', note = R.last && ours() && !(R.last.counts && R.last.finished !== false) ? `<p class="nc">${R.last.counts ? t().b.partCounted : t().b.notCounted}</p>` : '', wrap = h => side ? `<div class="endw">${h}${side}</div>` : h, simple = l.length < 2 || (l.length === 4 && l.every(p => p.stayed) && (l.every(p => p.place) || l.every(p => !p.place))); if (!simple) return wrap(people(l, note));
  const order = [0, 1, 2, 3].sort((a, b) => v.scores[b] - v.scores[a]), top = v.scores[order[0]];
  return wrap(`<div class="fin"><h2>${t().end}</h2>${note}<ol>${order.map(p => { const d = v.scores[p] - v.start, king = v.scores[p] === top && d > 0; return `<li style="--c:${COL[p]}" class="${king ? 'king' : ''}"><b class="wind">${order.findIndex(q => v.scores[q] === v.scores[p]) + 1}</b><span class="nm"><span class="fname">${esc(who(p))}</span>${king ? `<svg viewBox="0 0 48 33" aria-hidden="true"><use href="#crown" width="48" height="33"/></svg><em>${t().king}</em>` : ''}</span><span class="pt">${pts(v.scores[p])}</span><span class="d ${d < 0 ? 'minus' : d ? 'plus' : ''}">${d < 0 ? '−' : d ? '+' : ''}${pts(Math.abs(d))}</span></li>`; }).join('')}</ol><div class="two"><button class="go" data-a="again">${t().again}</button><button data-a="quit">${t().leave}</button></div></div>`);
}
const people = (l, note = '') => `<div class="fin"><h2>${t().end}</h2>${note}<ol>${[...l].sort((a, b) => (a.place || 9) - (b.place || 9) || b.pts - a.pts).map(p => { const c = p.seat === null ? '#b9c7bf' : COL[p.seat], note = p.place ? (p.stayed ? '' : t().gone1) : l.some(q => q.place) ? (p.stayed ? '' : t().gone1 + t().and) + t().half : t().cut;
  return `<li style="--c:${c}" class="${p.place === 1 ? 'king' : ''}"><b class="wind">${p.place || '–'}</b><span class="nm"><span class="fname">${esc(p.name)}</span>${p.place === 1 ? `<svg viewBox="0 0 48 33" aria-hidden="true"><use href="#crown" width="48" height="33"/></svg><em>${t().king}</em>` : ''}</span><span class="note">${note}</span><span class="d ${p.pts < 0 ? 'minus' : p.pts ? 'plus' : ''}">${p.pts < 0 ? '−' : p.pts ? '+' : ''}${pts(Math.abs(p.pts))}</span></li>`; }).join('')}${cpu(-l.reduce((n, p) => n + p.pts, 0))}</ol><div class="two"><button class="go" data-a="again">${t().again}</button><button data-a="quit">${t().leave}</button></div></div>`;
const cpu = n => `<li class="cpu"><span></span><span>${t().computers}</span><span></span><span class="d">${n < 0 ? '−' : n ? '+' : ''}${pts(Math.abs(n))}</span></li>`; // what the computers won or lost between them
const lastOne = () => !!R.keep && R.seats.filter(s => s && !s.bot).length === 1; // when they go, the match is put away
const toggle = (a, l, on) => `<button class="sw" data-a="${a}" role="switch" aria-checked="${on}"><span>${l}</span><i></i></button>`;
// 記錄每一步. Anyone on the group's name list has the switch, here and in the waiting room; everybody at the table sees whether it is on, because it
// keeps the tiles of all four. It counts from the next hand, so the menu says what is true of this one.
const canRec = () => !!R?.rec && !visit && !guest() && !!member() && !!R.seats[R.me]?.m;
const recorders = l => esc(l.map(i => short(who(i))).join(t().and)), wantRec = () => R.seats.map((s, i) => s?.coach ? i : -1).filter(i => i >= 0);
const recLine = () => { const on = wantRec(); return R.live ? on.length ? t().recNow(recorders(R.live.some(i => on.includes(i)) ? R.live.filter(i => on.includes(i)) : on)) : t().recStop : on.length ? t().recNext(recorders(on)) : canRec() ? t().recOff : ''; };
const recMenu = () => { const l = R.rec && R.phase === 'play' ? recLine() : ''; return !l ? '' : `${canRec() ? toggle('coach', t().coach, member().coach) : ''}<p class="${R.live ? 'live' : ''}">${coachErr ? t().coachErr : l}</p>`; };
const menu = () => `<div class="menu"><div><h2>${t().menu}</h2>${toggle('tileSound', t().sounds, sound.tiles)}${toggle('calls', t().calls, sound.calls)}<p>${sound.calls && !hasVoice() ? t().noVoice : t().callNote}</p>${recMenu()}</div><div>${R.phase === 'play' ? `<button data-a="soFar">${t().b.now}</button>` : ''}<div class="two"><button data-a="pay">${t().list}</button><button data-a="lang">${t().other}</button></div>${R.phase === 'play' ? `<button data-a="${resting() ? 'iAmBack' : 'rest'}">${resting() ? t().iAmBack : t().rest}</button>` : ''}${isHost() && R.phase === 'play' ? `<div class="two">${R.keep ? `<button data-a="saveGame">${sure === 'save' ? t().saveSure : t().save}</button>` : ''}<button data-a="endGame">${sure === 'end' ? t().endSure : t().endGame}</button></div>` : ''}<button data-a="leave">${R.phase === 'play' ? sure === 'leave' ? t().leaveGameSure : lastOne() ? t().leaveKeep : t().leaveGame : sure === 'leave' ? t().leaveSure : t().leave}</button><button class="go" data-a="close">${t().close}</button></div></div>`;
// 番數表: what each number of faan pays. Faan above this table's cap are shown dimmed, because they pay the cap.
const payTable = () => { const cap = R ? R.set.cap : 13; return `<table class="pays"><thead><tr><th>${t().faan}</th><th>${t().colOut}</th><th>${t().colSelf}</th></tr></thead><tbody>${Object.keys(PAY).map(n => `<tr class="${+n > cap ? 'above' : +n === cap ? 'cap' : ''}"><th>${n}</th><td>${PAY[n][0]}</td><td>${PAY[n][1]}</td></tr>`).join('')}</tbody></table>`; };
const payNotes = front => `<p>${t().off1}</p><p>${t().off2}</p>${front ? '' : `<p>${t().others3}</p>`}${R && R.set.cap < 13 ? `<p class="capped">${t().capped(R.set.cap)}</p>` : ''}`;
// At the table, from the 番 button in the corner or the menu.
const pay = () => `<div class="pay">${payTable()}<div><h2>${t().list}</h2>${payNotes()}<button data-a="list">${t().hands}</button><button class="go" data-a="close">${t().close}</button></div></div>`;
// Every hand that scores. In the waiting room there is no corner button, so the payments come first here.
function list() {
  const nm = k => `${F[k][lang === 'zh' ? 1 : 0]}${lang === 'en' ? ` <em>${F[k][1]}</em>` : ''}`, front = screen() !== 'table';
  return `<div class="list"><header><h2>${front ? t().list : t().hands}</h2>${front ? '' : `<button data-a="pay">${t().list}</button>`}<button class="go" data-a="close">${t().close}</button></header><div class="body">${front ? `<div class="pay">${payTable()}<div>${payNotes(true)}</div></div><h3>${t().hands}</h3>` : ''}<p>${t().others}</p><ul>${Object.keys(F).filter(k => F[k][2]).map(k => `<li><span>${nm(k)}</span><b>${F[k][2]}</b></li>`).join('')}</ul><h3>${t().limitHead}</h3><ul>${Object.keys(F).filter(k => !F[k][2]).map(k => `<li><span>${nm(k)}</span></li>`).join('')}</ul>${!R || R.set.bao ? `<h3>${t().baoHead}</h3><p>${t().baoRule}</p>` : ''}</div></div>`;
}

/* ---------- before the table ---------- */
function home() {
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = t()[e.dataset.t];
  $('name').placeholder = $('name').ariaLabel = t().name; $('code').placeholder = $('code').ariaLabel = t().codeIn; if (document.activeElement !== $('name')) $('name').value = name;
  const code = invite === GROUP ? '' : invite, ours = !code && !visit && !!fam.key && (known() || invite === GROUP); // a phone that knows its group is offered the group's own table first
  $('invite').hidden = !code && !visit; $('invite').textContent = visit ? t().invitedHere : code ? t().invited(code) : ''; $('openB').className = invite || ours ? '' : 'go'; $('openB').textContent = ours ? t().openOther : t().open; $('joinLink').hidden = !invite && !ours; $('joinLink').textContent = visit ? t().join : ours ? t().joinOurs : code ? t().joinCode(code) : ''; $('typed').hidden = !!invite;
  $('library').hidden = !fam.key; $('library').href = LIBRARY + (fam.key ? '#g.' + fam.key : '');
  const top = $('king'), crown = `<svg viewBox="0 0 48 33" aria-hidden="true"><use href="#crown" width="48" height="33"/></svg>`, h0 = known() && !visit && !code ? `${crown}<span>${B.king() ? `${t().b.king}<b>${esc(B.king())}</b>` : B.ready ? t().b.vacant : t().b.title}</span><em>${lang === 'zh' && (B.king() || B.ready) ? t().b.title + ' ' : ''}›</em>` : ''; top.hidden = !h0; if (top.dataset.h !== h0) { top.dataset.h = h0; top.innerHTML = h0; }
  const kept = guest() || visit || code ? 0 : B.kept().length; $('kept').hidden = !kept; $('kept').textContent = kept ? t().kept(kept) + ' ›' : '';
  const pickName = known(); $('who').hidden = !pickName; $('name').hidden = pickName && !guest();
  if (pickName) { const h = `<p>${t().whoAreYou}</p><div>${fam.names.map(n => `<button data-member="${n.id}" aria-pressed="${n.id === me0}">${esc(n.name)}</button>`).join('')}<button class="other" data-member="-1" aria-pressed="${me0 < 0}">${t().someoneElse}</button></div>`; if ($('who').innerHTML !== h) $('who').innerHTML = h; }
  $('home').classList.toggle('picking', !busy && said?.k === 'pick'); $('home').classList.toggle('busy', busy); const el = $('said'); el.innerHTML = busy ? `${t().connecting} <button data-a="cancel">${t().cancel}</button>` : !said ? '' : said.k === 'pick' ? `${t().pickSeat}<span class="seats free">${said.free.map(f => `<button class="go" data-seat="${f.seat}"><b class="wind" style="--c:${COL[f.seat]}">${WIND[f.wind]}</b><span>${t().bots[f.bot]}<small>${pts(f.score)}</small></span></button>`).join('')}</span>${said.lost.length ? `${t().orLost}<span class="seats">${said.lost.map(s => `<button data-take="${s.seat}">${esc(t().takeSeat(s.name || t().winds[s.seat]))}</button>`).join('')}</span>` : ''}<button data-a="cancel">${t().cancel}</button>` : said.lost ? `${t().fullTake}<span class="seats">${said.lost.map(s => `<button data-take="${s.seat}">${esc(t().takeSeat(s.name || t().winds[s.seat]))}</button>`).join('')}</span>` : said.k === 'old' ? `${t().old} <button data-a="reload">${t().reload}</button>` : esc(typeof t()[said.k] === 'function' ? t()[said.k](said.name ?? said.code) : t()[said.k]) + (said.move ? `<br><button data-a="moveHere">${t().moveHere}</button>` : '');
  over();
}
// Personal settings, opened from the home page or the waiting room. Coaching goes with the person's name, the rest with this device.
let size = null; const room = n => n >= 1e9 ? `${n / 1e9} GB` : n < 1e6 ? `${Math.max(1, Math.round(n / 1000)).toLocaleString('en')} KB` : `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB`;
async function loadSize() { size = null; if (!fam.key) return; try { const r = await fetch('/api/family/size', { headers: { 'X-Family': fam.key }, cache: 'no-store' }); if (r.ok) { size = await r.json(); if (panel === 'settings') draw(); } } catch {} }
// The results as a spreadsheet. A phone hands it to its own sharing sheet (Files, Excel, WhatsApp), which must follow a tap closely: if making the
// file took too long for that, the button turns into one that hands it over.
let dl = null; const sheetButton = (cls, at) => `<button class="${cls}" ${at}="sheet" ${dl === 'busy' ? 'disabled' : ''}>${dl === 'busy' ? t().x.busy : dl === 'bad' ? t().x.bad : dl ? t().x.give : t().x.get}</button>`;
async function getSheet() {
  if (dl === 'busy' || !fam.key) return; const key = fam.key; if (dl?.key === key) return giveSheet(); dl = 'busy'; draw();
  try { const X = await import('./sheet.js'), api = async p => { const r = await fetch('/api/family/' + p, { headers: { 'X-Family': key }, cache: 'no-store' }); if (!r.ok) throw r.status; return r.json(); }, d = new Date(), two = n => String(n).padStart(2, '0'); const blob = await X.xlsx(X.tables(await X.collect(api), lang)); dl = { key, file: new File([blob], `${t().x.file} ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.xlsx`, { type: blob.type }) }; } catch { dl = 'bad'; }
  if (dl.key) await giveSheet(); draw();
}
async function giveSheet() {
  const { file } = dl; if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer:coarse)').matches) try { await navigator.share({ files: [file] }); dl = null; return draw(); } catch (e) { if (e?.name === 'AbortError') dl = null; if (e?.name === 'AbortError' || e?.name === 'NotAllowedError') return draw(); }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); dl = null; draw();
}
async function setCoach(on) {
  const m = member(); if (!m) return; answered(); m.coach = on; draw(); try { const r = await fetch('/api/family/coach', { method: 'POST', headers: { 'X-Family': fam.key }, body: JSON.stringify({ member: m.id, on }) }); if (!r.ok) throw 0; fam.names = (await r.json()).names; store.set('names', JSON.stringify(fam.names)); net?.send({ k: 'coach', on }); } catch { m.coach = !on; coachErr = true; } draw(); }
let coachErr = false;
// Each person is asked once, in the waiting room, on each device they use. Turning the switch either way counts as an answer.
const askKey = () => `${fam.key}.${me0}`, asks = () => { try { const l = JSON.parse(store.get('asked') || '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };
const answered = () => { const k = askKey(), l = asks(); if (!l.includes(k)) store.set('asked', JSON.stringify([...l, k].slice(-60))); };
// The record, in the waiting room: what is kept, the switch, and who has it on.
function recBox() {
  if (!R.rec) return ''; const on = wantRec(), who1 = on.length ? `<p>${t().coachOn(recorders(on))}</p>` : '';
  if (canRec() && !member().coach && !asks().includes(askKey())) return `<div class="rec ask"><strong>${t().askRec}</strong><p>${t().askNote}</p><div class="two"><button class="yes" data-a="recYes">${t().askYes}</button><button data-a="recNo">${t().askNo}</button></div>${who1}</div>`;
  return `<div class="rec"><p>${t().recorded}</p>${canRec() ? `${toggle('coach', t().coach, member().coach)}${on.length ? '' : `<p>${t().recLobby}</p>`}` : ''}${coachErr ? `<p><b>${t().coachErr}</b></p>` : ''}${who1}</div>`;
}
function settings() {
  const m = guest() ? null : member(), full = size ? size.bytes / size.limit * 100 : 0;
  return `<div class="list set"><header><h2>${t().settings}${m ? `<em>${esc(m.name)}</em>` : ''}</h2><button class="go" data-a="close">${t().close}</button></header><div class="body">
    <h3>${t().recHead}</h3>${known() ? `<div class="tier"><strong>${t().basic}</strong><b>${t().always}</b><p>${t().basicNote}</p></div><div class="tier">${m ? toggle('coach', t().coach, m.coach) : `<strong>${t().coach}</strong>`}<p>${m ? t().coachNote : t().coachWho}${coachErr ? `<br><b>${t().coachErr}</b>` : ''}</p></div>` : `<p>${t().noFamily}</p>`}
    ${known() ? `<h3>${t().storage}</h3>${size ? `<div class="bar"><i style="width:${Math.max(.6, full)}%"></i></div><p><strong>${room(size.bytes)}</strong> / ${room(size.limit)}${lang === 'zh' ? '，' : ', '}${t().sizeOf(size.matches, size.hands)}${size.full ? `<br>${t().coachPart(room(size.full), size.coached)}` : ''}${size.cleared ? `<br>${t().room.gone(size.cleared)}` : ''}</p><p>${size.tell ? `<b>${t().room.tell(Math.round(full))}</b>` : t().room.auto}</p>` : `<p>…</p>`}${sheetButton('plain', 'data-a')}<p>${t().x.what}</p>` : ''}
    <h3>${t().device}</h3>${toggle('tileSound', t().sounds, sound.tiles)}${toggle('calls', t().calls, sound.calls)}<p>${t().callNote}</p><button class="plain" data-a="lang">${t().other}</button></div></div>`;
}
function over() { const el = $('over'), h = panel === 'settings' && screen() !== 'table' ? settings() : panel === 'list' && screen() === 'lobby' ? list() : panel === 'board' && screen() !== 'table' ? B.view() : ''; el.hidden = !h; if (el.dataset.h !== h && panel === 'board') { el.dataset.h = h; keep(el, () => { el.innerHTML = h; }); } else if (el.dataset.h !== h) { el.dataset.h = h; const y = el.querySelector('.body')?.scrollTop || 0; el.innerHTML = h; if (y && h) el.querySelector('.body').scrollTop = y; } }
const initial = n => { const c = [...n]; return /[\u3400-\u9fff]/.test(c.at(-1)) ? c.at(-1) : (c[0] || '?').toUpperCase(); }; // 阿何 and 阿傑 differ in the last character
const qrs = {}; function qr(link) { if (!qrs[link]) { const q = qrcode(0, 'M'); q.addData(link); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`; qrs[link] = `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" role="img" aria-label="QR"><path d="${d}" fill="#17321f" shape-rendering="crispEdges"/></svg>`; } return qrs[link]; }
// here: this phone's own address bar, so that a reload comes back. link: what is shown and shared, which never holds the group's key.
const guestLink = () => `#j.${net.path.slice(2)}.${R.pass}`, here = () => R.code !== GROUP ? '#' + R.code : visit ? guestLink() : '#g.' + fam.key + (me0 > 0 ? '.' + me0 : ''), link = () => `${location.origin}/${R.code === GROUP ? guestLink() : '#' + R.code}`;
function lobby() {
  const host = isHost(), n = R.seats.filter(Boolean).length, gone = R.seats.findIndex(p => p && !p.here), dis = host ? '' : 'disabled';
  const seg = (k, l, opts) => `<div class="seg"><span>${l}</span><div role="group" aria-label="${l}">${opts.map(([val, txt]) => `<button data-set="${k}" data-val="${val}" aria-pressed="${R.set[k] === val}" ${dis}>${txt}</button>`).join('')}</div></div>`;
  const seat = d => { const p = (R.me + d) % 4, s = R.seats[p], pos = ['', t().right, t().across, t().left][d]; return `<div class="seat s${d}"><button data-sit="${p}" class="${s ? '' : 'gone'} ${s && !s.here ? 'dim' : ''}" style="--c:${COL[p]}" ${d ? '' : 'disabled'}><b class="wind">${s ? esc(initial(who(p))) : '？'}</b><span><strong>${esc(who(p))}</strong><small>${s && !s.here ? t().away : p === R.host && s ? t().host : pos}</small></span></button>${host && s && d ? `<button class="x" data-kick="${p}" aria-label="${esc(t().remove(who(p)))}">×</button>` : ''}</div>`; };
  const h = `<div class="lob"><section class="inv"><button class="back" data-a="quit">${t().back}</button><button class="lang" data-a="lang">${t().other}</button><h1>${n < 4 ? ['', '一缺三', '二缺二', '三缺一'][n] : '四腳齊'}</h1>${ours() && !guest() && B.kept().length ? `<button class="kept" data-a="saves">${t().kept(B.kept().length)} ›</button>` : ''}${keptNote ? `<p class="kept1">${t()[keptNote]}</p>` : ''}<div class="qr">${qr(link())}</div>${R.code === GROUP ? `<p>${t().scanOurs}</p>${visit ? '' : `<p class="ours">${t().oursNote}</p>`}` : `<p>${t().scan}</p><div class="code" aria-label="${t().code} ${R.code}">${[...R.code].map(c => `<b>${c}</b>`).join('')}</div>`}<button class="share" data-a="share">${t().share}</button></section>
    <section class="tab"><h2>${t().seats}</h2><div class="round">${seat(2)}${seat(3)}<div class="mat">${'<i class="t"></i>'.replace('></i>', `>${face(18)}</i>`)}</div>${seat(1)}${seat(0)}</div><p class="sm">${t().seatHint}</p>${recBox()}
    <button class="go big" data-a="start" ${host && gone < 0 ? '' : 'disabled'}>${gone >= 0 ? t().waitBack(esc(who(gone))) : !host ? t().waitHost : n < 4 ? t().startWith(4 - n) : t().start}</button>${n < 4 ? `<p class="sm">${t().filled}</p>` : ''}
    <h2>${t().rules}${host ? '' : `<small>${t().hostSets}</small>`}</h2>${seg('cap', t().cap, CAPS.map(c => [c, `${c} ${t().faan}`]))}${seg('flowers', t().flowers, [[true, t().yes], [false, t().no]])}${seg('bao', t().bao, [[true, t().on], [false, t().off]])}${seg('rounds', t().length, [[1, t().r1], [4, t().r4]])}${seg('clock', t().clock, [[0, t().c0], [20, t().c20]])}${seg('level', t().level, [['easy', t().easy], ['strong', t().strong]])}
    <div class="foot"><p class="sm">${t().min3}</p>${ours() ? `<button class="link" data-a="board">${t().b.title}</button>` : ''}<button class="link" data-a="settings">${t().settings}</button><button class="link" data-a="list">${t().list}</button></div>${toggle('calls', t().callsHere, sound.calls)}<p class="sm">${t().callNote}</p></section></div>`;
  if (h !== lobbyKey) { lobbyKey = h; $('front').innerHTML = h; } over();
}

/* ---------- the line to the room ---------- */
// cont: a match that was put away, to be continued as soon as this phone sits at the group's table.
function connect(code, { create = false, take = null, sit = null, move = false, cont = '' } = {}) {
  if (!myName()) { said = { k: guest() ? 'needName' : 'needWho' }; draw(); if (guest()) $('name').focus(); return; }
  net?.close(); busy = true; said = null; online = true; R = null; keptNote = ''; toOpen = cont; seenEv = null; lobbyKey = ''; draw();
  const at = code === GROUP ? visit : null; net = new Net(code, { create: create && !at, take, sit, move, cont, visit: at, who: () => ({ name: myName(), ...(fam.key && !at ? { family: fam.key, ...(guest() ? {} : { member: me0, coach: !!member()?.coach }) } : {}) }) }, { message: heard, line(ok) { if (ok === online) return; online = ok; offAt = Date.now(); if (!ok) setTimeout(() => R && draw(), 950); if (R) draw(); } });
}
let toOpen = '', keptNote = '';
const joinOurs = () => connect(GROUP, { create: true });
function openTable() { connect(Array.from(crypto.getRandomValues(new Uint8Array(4)), b => LETTERS[b % LETTERS.length]).join(''), { create: 'new' }); }
function home0(why) { net?.close(); net = null; R = cast = null; busy = false; panel = null; pick = choose = null; sent = -1; said = why || null; lobbyKey = ''; cache.clear(); draw(); if (known() && !guest()) for (const ms of [0, 1500]) setTimeout(() => { if (!R) B.loadSaves(); }, ms); } // a match that has just been put away takes a moment to reach the record
const forget = () => { store.set('last', ''); invite = ''; visit = null; history.replaceState(null, '', location.pathname + location.search); };
function heard(m) {
  if (m.k === 'nudge') return nudged(m);
  if (m.k === 'hands') { B.s.hands = m.list; if (panel === 'now') draw(); return; }
  if (m.k === 'none') { const code = net.code; if (net.joined || net.resume) { const k = R?.keep && !visit && !guest() ? 'goneKept' : 'gone'; forget(); return home0({ k }); } if (visit) { forget(); return home0({ k: 'visitGone' }); } if (code === GROUP) return home0({ k: 'noFamily' }); return home0({ k: 'none', code }); }
  if (m.k === 'saved') { const k = visit || guest() ? 'gone' : 'savedNow'; forget(); return home0({ k }); }
  if (m.k === 'busy') return home0({ k: 'busy' });
  if (m.k === 'noSave') { keptNote = 'noSave'; B.loadSaves(); return draw(); }
  if (m.k === 'taken') return openTable();
  if (m.k === 'pick') { invite = invite || net.code; return home0({ ...m, code: net.code }); }
  if (m.k === 'full') { invite = invite || net.code; return home0(m.lost.length ? { k: 'full', lost: m.lost, code: net.code } : { k: 'full' }); }
  if (m.k === 'dup') { invite = invite || (net.create === 'new' ? '' : net.code); return home0({ ...m, code: net.code }); }
  if (m.k === 'kicked' || m.k === 'moved') { if (m.k === 'kicked') forget(); return home0(m); }
  if (m.k === 'old') { let tried = false; try { tried = sessionStorage.getItem('hjw-old') === String(VERSION); sessionStorage.setItem('hjw-old', VERSION); } catch {} if (!tried) return location.reload(); return home0({ k: 'old' }); }
  if (m.k !== 'room') return;
  const first = !R, was = R; R = m; busy = false; invite = '';
  if (first) { store.set('last', m.code + (visit ? visit.pass : '')); history.replaceState(null, '', here()); if (!sound.chosen) sound.calls = isHost(); fit(); }
  if (m.phase === 'lobby') { panel = ['list', 'settings', 'board'].includes(panel) ? panel : null; seenEv = null; results = -1; if (first || was.phase !== 'lobby') B.loadSaves(); if (toOpen) { if (m.host === m.me) net.send({ k: 'resume', id: toOpen }); else keptNote = 'onlyHost'; toOpen = ''; } if (!first && was.phase === 'lobby' && m.seats.filter(Boolean).length > was.seats.filter(Boolean).length) clack(.7); return draw(); }
  if (m.sat) setTimeout(() => R && pop('shout sat', R.me, t().sat, 4200), 500); if (m.phase === 'play' && was?.phase === 'play') moved(was.seats, m.seats);
  if (m.phase === 'end' && m.last && ours() && endOf !== m.last.id) { endOf = m.last.id; if (panel === 'now') panel = null; if (m.last.counts) { B.letters(); B.settle(endOf, m.last.finished !== false); } B.finish(endOf); } if (panel === 'now' && was?.v && (was.v.hand !== m.v.hand || was.v.phase !== 'over' && m.v.phase === 'over')) net.send({ k: 'hands' });
  const v = m.v; if (was && was.phase === 'lobby') { panel = null; cache.clear(); fit(); if (L.turned) { $('turn').hidden = false; setTimeout(() => { $('turn').hidden = true; }, 2200); } }
  if (v.q !== asked.q) { asked = { q: v.q, at: Date.now() }; slow = false; choose = null; if (sent !== v.q) sent = -1; } else if (sent === v.q && v.ask) sent = -1;
  if (pick !== null && !(v.seats[m.me].hand || []).includes(pick)) pick = null;
  if (m.clock) { clockAt = Date.now() + m.clock.left; clockOf = m.clock.of; }
  if (v.phase === 'over' && results !== v.q) { const q = v.q, show = () => { if (R?.v?.q !== q || results === q) return; results = q; if (!R.v.result.draw) chime(R.v.result.winner === R.me); draw(); }; if (!was?.v || was.v.phase === 'over') results = q; else setTimeout(show, 1600); }
  news(v, first || (was && was.phase === 'lobby' && v.hand > 1)); draw();
}
// Tell the table when someone sits down, leaves, takes a break or comes back.
function moved(a, b) { for (let p = 0; p < 4; p++) { const x = a[p], y = b[p], txt = p === R.me || !x || !y ? '' : x.bot && !y.bot ? t().cameIn(y.name) : !x.bot && y.bot ? t().wentOut(x.name) : !y.bot && !x.rest && y.rest ? `${y.name}: ${y.rest === 'host' ? t().coverTag : t().restTag}` : x.rest && !y.rest && !y.bot ? t().cameBack(y.name) : ''; if (txt) pop('shout', p, txt, 2200); } }
const CALL = { pong: ['碰', '碰'], kong: ['槓', '槓'], chow: ['上', '上'], win: ['糊', '食糊'], self: ['自摸', '自摸'] };
function news(v, quiet) { // sounds and calls for whatever has happened since last time
  const end = v.ev.at(-1)?.n ?? 0; if (seenEv === null) seenEv = quiet ? end : 0; if (end < seenEv) seenEv = 0;
  for (const e of v.ev) { if (e.n <= seenEv) continue; seenEv = e.n;
    if (e.t === 'deal') breakShot(); else if (e.t === 'throw') { if (e.seat !== R.me) clack(); speak(SAY(kindOf(e.id))); } else if (e.t === 'draw') { if (e.seat === R.me) clack(.4, .05); }
    else if (CALL[e.t]) { clack(1); speak(CALL[e.t][1], true); burst(e.seat, CALL[e.t][0], e.t); } }
}
const pop = (cls, p, txt, ms) => { const b = document.createElement('div'); b.className = `${cls} b${rel(p)}`; b.style.setProperty('--c', COL[p]); b.textContent = txt; $('stage').append(b); setTimeout(() => b.remove(), ms); };
const burst = (p, txt, kind) => pop(`burst ${kind}`, p, txt, kind === 'win' || kind === 'self' ? 1700 : 1000);
function nudged(m) {
  if (m.to === null || (m.from === R.me && m.to !== R.me)) return pop('shout', R.me, t().nudged, 1600);
  if (m.to !== R.me) return; pop('shout', m.from, t().hurry, 2200); speak('快啲啦', true); clack(1); clack(1, .16); try { navigator.vibrate?.([70, 40, 70]); } catch {} $('stage').classList.add('shake'); setTimeout(() => $('stage').classList.remove('shake'), 700);
}
function mine(a) { const v = R?.v; if (!v || R.paused || resting() || sent === v.q || !v.ask || !online) return; if (net.send({ k: 'act', q: v.q, a })) { sent = v.q; choose = null; pick = null; const q = v.q; setTimeout(() => { if (sent === q && R?.v?.q === q) { sent = -1; draw(); } }, 2500); draw(); } }
let lock = null; async function stayAwake(on) { try { if (on && !lock && navigator.wakeLock && !document.hidden) { lock = 'asking'; lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } else if (!on && lock?.release) { const l = lock; lock = null; await l.release(); } } catch { lock = null; } }
document.addEventListener('visibilitychange', () => { if (!document.hidden) { wake(); if (screen() === 'table') stayAwake(true); } });

/* ---------- 雀王榜 ---------- */
// Only for a phone that holds the group's key, at the group's own tables: the key is what opens the record.
const ours = () => !!fam.key && known() && !visit && (!R || R.rec); let endOf = '';
// Its pages are steps in the browser's history, so the phone's own "back" goes back one page instead of out of the game.
const visitNo = Math.random().toString(36).slice(2), mark = () => history.pushState({ bd: B.depth, no: visitNo }, '');
addEventListener('popstate', e => { if (panel !== 'board') return; B.to(e.state?.no === visitNo ? e.state.bd : 0); if (!B.depth) panel = null; draw(); });

/* ---------- pressing things ---------- */
const twice = (k, f) => () => { if (sure === k) { sure = ''; f(); } else { sure = k; draw(); setTimeout(() => { if (sure === k) { sure = ''; if (R) draw(); } }, 4000); } };
function quit() { const k = R && lastOne() && !visit && !guest() ? { k: 'savedNow' } : null; net?.send({ k: 'leave' }); net?.close(); forget(); home0(k); }
// Continue a match that was put away: from the waiting room by its host, or from the front page at the group's own table.
function carryOn(id) { if (R) { if (R.phase === 'lobby' && isHost()) { panel = null; keptNote = ''; net.send({ k: 'resume', id }); draw(); } return; } panel = null; connect(GROUP, { create: true, cont: id }); }
const DO = {
  open: openTable, cancel: () => home0(), reload: () => location.reload(), quit, leave: twice('leave', quit), lang() { lang = lang === 'zh' ? 'en' : 'zh'; store.set('lang', lang); cache.clear(); lobbyKey = ''; draw(); },
  settings() { panel = 'settings'; coachErr = false; draw(); loadSize(); loadFamily(); }, coach() { coachErr = false; setCoach(!member().coach); }, sheet() { getSheet(); }, recYes() { coachErr = false; setCoach(true); }, recNo() { answered(); draw(); }, moveHere() { connect(said.code, { move: true }); },
  joinLink() { connect(invite || GROUP, { create: true }); }, join() { const c = $('code').value.trim().toUpperCase(); if (!/^[A-Z]{4}$/.test(c)) { said = { k: 'needCode' }; draw(); return $('code').focus(); } connect(c); },
  start() { net.send({ k: 'start' }); }, rest() { net.send({ k: 'rest' }); panel = null; pick = null; draw(); }, iAmBack() { net.send({ k: 'rest', on: false }); panel = null; draw(); },
  async share() { const b = document.querySelector('.share'); try { if (navigator.share && matchMedia('(pointer:coarse)').matches) return await navigator.share({ title: document.title, text: t().shareText, url: link() }); await navigator.clipboard.writeText(link()); } catch (e) { if (e?.name === 'AbortError') return; b.textContent = link(); return; } b.textContent = t().copied; setTimeout(() => { if (b.isConnected) b.textContent = t().share; }, 1800); },
  pass() { mine({ t: 'pass' }); }, win() { mine({ t: 'win' }); }, pong() { mine({ t: 'pong' }); }, undo() { choose = null; draw(); },
  chow() { const o = R.v.ask, k = kindOf(R.v.claimed.id); if (o.chow.length === 1) return mine({ t: 'chow', pair: o.chow[0] }); choose = o.chow.map(p => ({ a: { t: 'chow', pair: p }, tiles: [...p, k].sort((a, b) => a - b) })); draw(); },
  kong() { const o = R.v.ask; if (!o.throw) return mine({ t: 'kong' }); if (o.kongs.length === 1) return mine({ t: 'kong', k: o.kongs[0].k }); choose = o.kongs.map(g => ({ a: { t: 'kong', k: g.k }, tiles: [g.k] })); draw(); },
  nudge() { net.send({ k: 'nudge' }); asked.at = Date.now(); slow = false; draw(); }, ready() { net.send({ k: 'ready' }); }, again() { net.send({ k: 'again' }); },
  board() { B.open(); panel = 'board'; mark(); draw(); }, saves() { B.start(['saves']); panel = 'board'; mark(); draw(); }, saveGame: twice('save', () => { net.send({ k: 'save' }); panel = null; }), soFar() { B.s.hands = null; panel = 'now'; net?.send({ k: 'hands' }); draw(); },
  menu() { panel = 'menu'; draw(); }, list() { panel = 'list'; draw(); }, pay() { panel = 'pay'; draw(); }, close() { panel = null; sure = ''; draw(); }, endGame: twice('end', () => { net.send({ k: 'end' }); panel = null; }),
  tileSound() { sound.tiles = !sound.tiles; clack(); draw(); }, calls() { sound.calls = !sound.calls; speak('碰', true); draw(); },
};
document.addEventListener('click', e => {
  wake(); const b = e.target.closest('button'), d = b?.dataset; if (!b || b.disabled) return;
  if (d.tile) { const id = +d.tile, o = !R.paused && sent !== R.v.q && R.v.ask; if (pick === id && o?.throw) { clack(); return mine({ t: 'throw', id }); } pick = pick === id ? null : id; clack(.25); return draw(); }
  if (d.b) { if (d.b === 'back') return history.back(); if (d.b === 'open') return DO.board(); if (d.b.startsWith('cont:')) return carryOn(d.b.slice(5)); if (d.b.startsWith('card:')) { B.start(['review', d.b.slice(5)]); panel = 'board'; mark(); return draw(); } const p = B.press(d.b); if (p) { B.push(p); mark(); } return draw(); }
  if (d.opt) return mine(choose[+d.opt].a);
  if (d.set) return net.send({ k: 'set', set: { ...R.set, [d.set]: d.val === 'true' ? true : d.val === 'false' ? false : isNaN(d.val) ? d.val : +d.val } });
  if (d.sit) return net.send({ k: 'sit', seat: +d.sit }); if (d.kick) return net.send({ k: 'kick', seat: +d.kick });
  if (d.member) { me0 = +d.member; store.set('member', me0); if (['needWho', 'needName', 'dup'].includes(said?.k)) said = null; draw(); B.loadSaves(); if (me0 < 0) $('name').focus(); else if (invite === GROUP) joinOurs(); return; } // on the group's link, tapping your name is enough
  if (d.take) return connect(said.code, { take: +d.take }); if (d.seat) return connect(said.code, { sit: +d.seat, create: said.code === GROUP }); if (d.cover) return net.send({ k: 'cover', seat: +d.cover });
  DO[d.a]?.();
});
document.addEventListener('input', e => { if (e.target.dataset?.play !== undefined) B.slide(+e.target.value); }); document.addEventListener('change', e => { if (e.target.dataset?.play !== undefined) draw(); });
$('name').addEventListener('input', e => { name = [...e.target.value].slice(0, 12).join(''); store.set('name', name); if (said?.k === 'needName') { said = null; draw(); } });
$('name').addEventListener('keydown', e => { if (e.key === 'Enter') { e.target.blur(); $('joinLink').hidden ? DO.open() : DO.joinLink(); } });
$('code').addEventListener('input', e => { const p = e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); if (p !== e.target.value) e.target.value = p; });
$('code').addEventListener('keydown', e => { if (e.key === 'Enter') { e.target.blur(); DO.join(); } });
addEventListener('hashchange', () => { const l = readLink(); if (l.family && l.family !== fam.key) { useFamily(l.family); loadFamily(); } if (l.member) { me0 = l.member; store.set('member', me0); } if (l.table && l.table !== R?.code) { invite = l.table; visit = l.visit || null; home0(); atHome(); if (l.member) goIn(); } else if (!R) draw(); });

fit(); draw(); window.__up = true; try { sessionStorage.removeItem('hjw-retry'); } catch {}
// Straight to the group's own table, as soon as the name behind the number is known.
async function goIn() { if (!member()) { busy = true; draw(); await loadFamily(); if (R || net) return; busy = false; } if (invite !== GROUP) return; if (myName()) joinOurs(); else draw(); }
if (first0.member) goIn(); if (!first0.member || member()) loadFamily(); if (/^#f\./.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
if (invite && invite !== GROUP && invite === store.get('last') && myName()) { connect(invite); net.resume = true; } // a reload goes straight back to the table
if (visit) atHome().then(() => { if (visit && store.get('last') === GROUP + visit.pass && myName() && !net) { connect(GROUP); net.resume = true; } }); // and so does a visitor's
if (/[?&]test=1/.test(location.search)) window.__t = { get R() { return R; }, get L() { return L; }, get net() { return net; }, get panel() { return panel; }, act: mine, heard, get fam() { return fam; } };
