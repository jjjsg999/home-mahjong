// The pages of 雀王榜: the rankings, one person, one match hand by hand, the matches that were never finished, and this match so far (from the
// ☰ menu). They are drawn upright on the front pages and sideways at the table, from the same pieces. The sums are in board.js.
import { standings, changes, since, keyOf } from './board.js';
import { F } from './text.js';
import { makeReview } from './review.js';
import { seated } from './judge.js';
// c: what app.js lends: t(), lang(), esc, tile, pts, key() (the group's key), draw(), wide() (two columns?), store
export function makePages(c) {
  const { esc, tile, pts } = c, b = () => c.t().b, zh = () => c.lang() === 'zh';
  const s = { board: null, people: null, saves: null, saver: 0, games: {}, bad: false, trail: [], period: 'all', by: 'place', all: false, guide: false, hands: null, scrolls: {} };
  let king = null; try { king = JSON.parse(c.store.get('king', 'null')); } catch {}

  // ---------- fetching ----------
  const api = async path => { const r = await fetch('/api/family/' + path, { headers: { 'X-Family': c.key() }, cache: 'no-store' }); if (!r.ok) throw r.status; return r.json(); };
  let asked = ''; const ownOnly = () => { if (c.key() !== asked) { asked = c.key(); s.board = s.people = s.saves = null; s.games = {}; s.bad = false; rv.clear(); } }; // never another group's results
  async function load() {
    const key = c.key(); ownOnly(); if (!key) return;
    try { const d = await api('board'); if (key !== c.key()) return; s.board = d; s.bad = false; const k = standings(d).king; king = k && { of: key, name: k.name }; c.store.set('king', JSON.stringify(king)); } catch { if (!s.board) s.bad = true; } c.draw();
  }
  const more = async (path, put) => { const key = c.key(); try { const d = await api(path); if (key !== c.key()) return; put(d); s.bad = false; } catch { s.bad = true; } c.draw(); };
  // 留局: the matches this person can continue.
  async function loadSaves() { const key = c.key(), me = c.me(); ownOnly(); if (s.saver !== me) { s.saver = me; s.saves = null; } if (!key || !me) return; try { const d = await api('saves/' + me); if (key !== c.key() || me !== c.me()) return; s.saves = d.list; c.draw(); } catch {} }
  const kept = () => { ownOnly(); return s.saver === c.me() && s.saves || []; };
  // The match that has just ended reaches the record a moment later than it reaches the phones.
  async function settle(id, finished = true) { for (let i = 0; i < 10; i++) { await load(); if (s.board?.matches.some(m => m.id === id && m.results.length && !m.on && (m.finished || !finished))) return; await new Promise(r => setTimeout(r, 700)); } }

  // ---------- small pieces ----------
  const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + pts(Math.abs(n)), money = n => `<span class="${n > 0 ? 'plus' : n < 0 ? 'minus' : ''}">${signed(n)}</span>`;
  const mark = (id, h) => `<svg class="mark" viewBox="0 0 48 ${h}" aria-hidden="true"><use href="#${id}" width="48" height="${h}"/></svg>`, crown = () => mark('crown', 33), ingot = () => mark('ingot', 30);
  const coin = place => place ? `<b class="coin c${place}">${b().coins[place - 1]}</b>` : '<b class="coin c4">–</b>';
  // A name on a big tile: down the tile if it is short and Chinese, across it otherwise.
  const big = (name, label, mk, cls = '') => { const l = [...name], han = x => /[\u3400-\u9fff]/.test(x), down = l.length < 5 && l.every(han), room = l.every(han) ? l.length > 9 ? 4.9 : l.length > 6 ? 3.6 : 3 : Math.max(...name.split(/\s+/).map(w => [...w].reduce((n, x) => n + (han(x) ? 1 : .64), 0))); return `<div class="nt ${cls}">${mk}<span class="${down ? `down n${l.length}` : 'across'}" ${down ? '' : `style="font-size:max(11.5px,var(--h)*${Math.max(.088, Math.min(.2, .67 / room)).toFixed(3)})"`}>${esc(name)}</span>${label ? `<em>${label}</em>` : ''}</div>`; };
  const nameOf = r => (r.m && s.board?.names.find(n => n.id === r.m)?.name) || r.name;
  const day = at => { const d = new Date(at), h = d.getHours(), old = d.getFullYear() !== new Date().getFullYear(); return zh() ? `${old ? d.getFullYear() + '年' : ''}${d.getMonth() + 1}月${d.getDate()}日 星期${'日一二三四五六'[d.getDay()]}` : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(old ? { year: 'numeric' } : {}) }); };
  const hour = at => { const d = new Date(at), h = d.getHours(), m = String(d.getMinutes()).padStart(2, '0'); return zh() ? `${h < 6 ? '凌晨' : h < 12 ? '早上' : h < 18 ? '下午' : '晚上'} ${h % 12 || 12}:${m}` : `${h % 12 || 12}:${m} ${h < 12 ? 'am' : 'pm'}`; };
  const byPlace = l => [...l].sort((x, y) => (x.place || 9) - (y.place || 9) || y.pts - x.pts), short = at => { const d = new Date(at); return zh() ? `${d.getMonth() + 1}月${d.getDate()}日` : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); };
  const lines = r => r.lines.map(([k, n]) => `<span>${F[k][zh() ? 1 : 0]}${n ? ' ' + n : ''}</span>`).join(zh() ? '、' : ', ');
  const strip = r => `<div class="strip" aria-hidden="true">${r.melds.map(m => `<span class="grp" style="flex-grow:${m.tiles.length}">${m.tiles.map(id => tile(id)).join('')}</span>`).join('')}<span class="grp" style="flex-grow:${r.hand.length || 1}">${r.hand.map(id => tile(id)).join('')}</span><span class="grp won" style="flex-grow:1">${tile(r.id)}</span></div>`;
  const bar = title => `<div class="bar3"><button data-b="back">${b().back}</button><h1>${title}</h1><span></span></div>`;
  // Upright: one long page. Sideways: the heading stays on the left and the rest scrolls on the right.
  const page = (id, head, body, cls = '') => { const w = c.wide(); return `<div class="bd ${w ? 'wide' : 'tall'} ${cls}" ${w ? '' : `data-scroll="${id}"`}><header class="hero"><div class="in">${head}</div></header><div class="sheet" ${w ? `data-scroll="${id}"` : ''}><div class="in">${body}</div></div></div>`; };
  const wait = () => s.bad ? `<div class="wt"><p>${b().failed}</p><button class="line2" data-b="retry">${b().retry}</button></div>` : `<div class="wt"><p>${b().loading}</p></div>`;
  const seg = (opts, on, k) => `<div class="tabs" role="group">${opts.map(([v, l]) => `<button data-b="${k}:${v}" aria-pressed="${v === on}">${l}</button>`).join('')}</div>`;

  // whoIn(match)(hand)(seat): the name of whoever sat there in that hand, or which computer.
  const whoIn = g => h => i => { const w = seated(g, h), n = w[i], r = n >= 0 && g.results.find(r => r.n === n); return r ? nameOf(r) : n >= 0 && g.seats[i].name ? g.seats[i].name : c.t().bots[h.bot?.[i] || w.slice(0, i + 1).filter(x => x < 0).length || 1]; };
  const rv = makeReview({ c, s, api, signed, money, coin, day, hour, byPlace, lines, strip, bar, page, wait, seg, nameOf, whoIn, zh, name: id => s.board?.names.find(n => n.id === id)?.name ?? '' });

  // ---------- the rankings ----------
  function board() {
    if (!s.board) return page('board', bar(b().title), wait()); const counted = s.board.matches.filter(m => m.counts), cut = s.board.matches.filter(m => !m.counts && m.results.length);
    const cutLink = cut.length ? `<button class="line2" data-b="cut">${b().seeCut(cut.length)}</button>` : '';
    if (!counted.length) return `<div class="bd vac ${c.wide() ? 'wide' : 'tall'}" data-scroll="board"><div class="in">${bar(b().title)}<div class="throne"><div>${big('？', '', crown(), 'back')}</div><div class="words"><h2>${b().vacant}</h2><p>${b().vacantNote}</p><p class="dim">${b().vacantRule}</p><button class="line2 how" data-b="guide" aria-expanded="${s.guide}">${b().how}</button>${cutLink}</div></div>${s.guide ? `<div class="paper">${guide()}</div>` : ''}</div></div>`;
    const from = since(s.period), st = standings(s.board, { by: s.by, since: from }), l = counted.filter(m => m.at >= from), show = s.all ? l : l.slice(0, 3);
    const row = p => `<tr><td class="rk">${p.rank}</td><th scope="row"><button data-b="person:${esc(p.key)}"><span class="nm2${[...p.name].length > 4 ? ' long' : [...p.name].length > 3 ? ' mid' : ''}">${esc(p.name)}</span>${p.key === st.king?.key ? crown() : ''}${p.key === st.rich?.key ? ingot() : ''}</button></th>${[0, 1, 2].map(i => `<td class="g">${p.g[i]}</td>`).join('')}<td class="n">${p.m}</td><td class="p">${money(p.pts)}</td></tr>`;
    const head = `<thead><tr><th></th><th scope="col">${b().name}</th>${[1, 2, 3].map(i => `<th scope="col">${coin(i)}</th>`).join('')}<th scope="col">${b().games}</th><th scope="col">${b().points}</th></tr></thead>`;
    return page('board', `${bar(b().title)}${seg([['all', b().all], ['year', b().year], ['month', b().month]], s.period, 'period')}${st.king ? `<div class="two2"><div>${big(st.king.name, b().king, crown(), 'first')}<p>${b().tally(st.king.g)}</p></div><div>${big(st.rich.name, b().rich, ingot(), 'second')}<p>${signed(st.rich.pts)}</p></div></div>` : `<p class="none1">${l.length ? b().noKing : b().noneYet}</p>`}`,
      `${st.family.length ? `${seg([['place', b().byPlace], ['money', b().byMoney]], s.by, 'by')}<table class="rank by-${s.by}">${head}<tbody>${st.family.map(row).join('')}</tbody></table>` : ''}<p class="rule">${s.by === 'place' ? b().rulePlace : b().ruleMoney}</p>
      <div class="howto"><button class="how" data-b="guide" aria-expanded="${s.guide}"><span>${b().how}</span><i></i></button>${s.guide ? guide() : ''}</div>
      ${st.guests.length ? `<section class="guests"><h2>${b().guests}<small>${b().guestsNote}</small></h2><table class="rank by-${s.by}"><tbody>${st.guests.map(row).join('')}</tbody></table></section>` : ''}
      ${s.board.space?.tell ? `<p class="box spc">${c.t().room.tell(s.board.space.used)}</p>` : ''}${l.length ? `<section class="ms"><h2>${b().recent}</h2>${show.map(card).join('')}${show.length < l.length ? `<button class="line2" data-b="all">${b().seeAll(l.length)}</button>` : ''}</section>` : ''}${cutLink}<section class="dlx">${c.sheet.button('line2')}<p class="rule">${c.t().x.what}</p></section>`);
  }
  // A match that was not finished says so: put away, being played again now, or stopped for good.
  const tag = m => m.finished || !m.results.length ? '' : `<em class="tg ${m.saved ? 'sv' : ''}">${m.on ? b().tagOn : m.saved ? b().tagSaved : b().tagCut}</em>`;
  const guide = () => `<div class="guide">${b().guide.map(([h, p, eg]) => `<h3>${h}</h3><p>${p}</p>${eg ? `<p class="eg">${eg}</p>` : ''}`).join('')}</div>`;
  const card = m => `<button class="mc" data-b="game:${m.id}"><span class="when"><span>${day(m.at)} ${hour(m.at)}</span><span>${tag(m)}${b().hands(m.hands)}</span></span><span class="who4">${byPlace(m.results).map(r => `<span><b class="pl">${r.place ? b().coins[r.place - 1] : '–'}</b><span class="nm">${esc(nameOf(r))}</span>${money(r.pts)}</span>`).join('')}</span></button>`;
  const cut = () => page('cut', bar(b().cutTitle), s.board ? `<p class="rule">${b().cutNote}</p><section class="ms">${s.board.matches.filter(m => !m.counts && m.results.length).map(card).join('')}</section>` : wait());

  // ---------- one person ----------
  function person(key) {
    if (!s.board) return page('p' + key, bar(b().person), wait());
    const st = standings(s.board), p = [...st.family, ...st.guests].find(x => x.key === key); if (!p) return page('p' + key, bar(b().person), `<p class="rule">${b().noneYet}</p>`);
    const mine = s.board.matches.filter(m => m.counts).map(m => [m, m.results.find(r => keyOf(r) === key)]).filter(x => x[1]).sort((x, y) => x[0].at - y[0].at), last = mine.slice(-20), hi = Math.max(40, ...last.map(x => x[1].pts)), lo = Math.max(40, ...last.map(x => -x[1].pts));
    const h = s.people?.[key], pc = (x, y) => y ? Math.round(x / y * 100) + '%' : '–', guest = !st.family.includes(p), top = mine.reduce((x, y) => y[1].pts > x[1].pts ? y : x), low = mine.reduce((x, y) => y[1].pts < x[1].pts ? y : x);
    const title = guest ? b().guest : [key === st.king?.key ? b().king : b().rank(p.rank), key === st.rich?.key ? b().rich : ''].filter(Boolean).join(zh() ? '・' : ', ');
    return page('p' + key, `${bar(b().person)}<div class="pme">${big(p.name, '', '', 'small')}<div><h2>${title}</h2><p>${b().played(p.m)}</p><p>${b().points} <strong>${signed(p.pts)}</strong></p></div></div><div class="medals">${p.g.map((n, i) => `<div>${coin(i + 1)}<strong>${n}</strong></div>`).join('')}</div>`,
      `<section><h2>${b().each}</h2><div class="bars" style="--up:${hi};--down:${lo}">${last.map(([m, r]) => `<button data-b="game:${m.id}" aria-label="${esc(`${day(m.at)} ${signed(r.pts)}`)}"><i class="u"><u style="height:${r.pts > 0 ? Math.max(2, r.pts / hi * 100) : 0}%"></u></i><i class="dn"><u style="height:${r.pts < 0 ? Math.max(2, -r.pts / lo * 100) : 0}%"></u></i><b>${r.place ? b().coins[r.place - 1] : '–'}</b></button>`).join('')}</div><p class="rule">${mine.length > last.length ? b().last20 + ' ' : ''}${mine.length > 1 ? b().range(signed(top[1].pts), short(top[0].at), signed(low[1].pts), short(low[0].at)) : ''}</p></section>
      <section><h2>${b().stats}</h2>${!s.people ? wait() : !h ? `<p class="rule">${b().noStats}</p>` : `<div class="quad">${[[b().won, pc(h.wins, h.hands), b().of(h.hands, h.wins)], [b().threw, pc(h.threw, h.hands), b().of(h.hands, h.threw)], [b().self, pc(h.self, h.wins), b().ofWins(h.wins, h.self)], [b().avg, h.wins ? (h.faan / h.wins).toFixed(1) : '–', b().perWin]].map(([l, v, n]) => `<div><b>${l}</b><strong>${v}</strong><small>${n}</small></div>`).join('')}</div><p class="rule">${b().ownOnly}</p>`}</section>
      ${h?.best ? `<section><h2 class="spread">${b().best}<strong>${b().faan(h.best.result.raw ?? h.best.result.faan)}</strong></h2><button class="bestb" data-b="game:${h.best.match}">${strip(h.best.result)}<span class="ln">${lines(h.best.result)}</span><small>${day(h.best.at)}</small></button></section>` : ''}${key[0] === 'm' && !guest ? `<button class="line2" data-b="habits:${key.slice(1)}">${+key.slice(1) === c.me() ? c.t().r.habits : c.t().r.habitsOf(esc(p.name))}</button>` : ''}`);
  }

  // ---------- one match, and this match so far ----------
  // who(i): the name of whoever was in seat i.
  const hand = (h, who) => { const r = h.result, head = `<div class="top"><span>${b().handNo(h.round, h.n)}</span><span>${b().dealer(esc(who(h.dealer)), h.again)}</span></div>`; if (!r) return `<li>${head}<strong>${b().stopped}</strong></li>`; if (r.draw) return `<li>${head}<strong>${c.t().drawn}</strong></li>`;
    return `<li>${head}<div class="what"><strong>${r.self ? b().selfWin(esc(who(r.winner))) : b().threwWin(esc(who(r.winner)), esc(who(r.from)))}</strong><b>${b().faan(r.raw ?? r.faan)}</b></div>${strip(r)}<div class="ln">${lines(r)}${r.liable !== null && r.liable !== undefined ? `<span class="bao1">${b().bao(esc(who(r.liable)))}</span>` : ''}</div><div class="pays1">${r.pay.map((v, i) => [who(i), v]).filter(x => x[1]).sort((x, y) => y[1] - x[1]).map(([n, v]) => `<span>${esc(n)} ${money(v)}</span>`).join('')}</div></li>`; };
  const seats = l => `<ol class="res4">${l.map(([mk, n, v, cls]) => `<li class="${cls || ''}">${mk}<strong>${esc(n)}</strong>${money(v)}</li>`).join('')}</ol>`;
  function game(id) {
    const g = s.games[id]; if (!g) return page('g' + id, bar(b().game), wait(), 'green');
    const left = -g.results.reduce((n, r) => n + r.pts, 0), cpu = g.results.length < 4 || left !== 0;
    const who = whoIn(g);
    return page('g' + id, `${bar(day(g.at))}<p class="sub">${hour(g.at)}${zh() ? '，' : ', '}${b().hands(g.list.length)}${g.finished && g.counts ? '' : `<br>${g.on ? b().onNow : g.finished || g.results.length < 2 ? b().alone : !g.counts ? b().notDone : g.saved ? b().savedDone : b().partDone}`}</p>${seats([...byPlace(g.results).map(r => [coin(r.place), nameOf(r), r.pts, r.place === 1 ? 'top1' : '']), ...(cpu ? [['<b class="coin c4">…</b>', c.t().computers, left, 'cpu1']] : [])])}${g.moves ? `<button class="go" data-b="review:${id}.">${c.t().r.title}</button>` : ''}`, `<h2>${b().byHand}</h2><ol class="hands">${g.list.map(h => hand(h, who(h))).join('')}</ol>`, 'green');
  }
  // rows: [mark, name, points] for each seat, from the table itself
  const now = (rows, title) => page('now', `<div class="bar3 one"><h1>${b().now}</h1></div><p class="sub">${title}</p>${seats(rows)}<button class="go" data-a="close">${b().backTable}</button>`, s.hands?.length ? `<ol class="hands">${[...s.hands].reverse().map(h => hand(h, i => h.bot[i] ? c.t().bots[h.bot[i]] : h.who[i] || c.t().winds[i])).join('')}</ol>` : `<p class="rule">${s.hands ? b().noHands : b().loading}</p>`, 'green');

  // ---------- 留局 ----------
  function saves() {
    const l = kept(), left = u => Math.max(1, Math.ceil((u - Date.now()) / 864e5)), can = c.canContinue();
    return page('saves', `${bar(b().savesTitle)}<p class="nte">${b().savesNote}</p>`, !l.length ? (s.saves ? `<p class="rule">${b().savesNone}</p>` : wait()) : `${can ? '' : `<p class="rule">${b().hostPicks}</p>`}${l.map(m => `<article class="kp"><p class="when"><span>${day(m.at)} ${hour(m.at)}</span><b>${b().daysLeft(left(m.until))}</b></p><h2>${b().soFarNo(m.round, m.no, m.hands)}</h2>
      <p class="who4">${[...m.who].sort((x, y) => y.pts - x.pts).map(p => `<span><span class="nm">${esc((p.m && s.board?.names.find(n => n.id === p.m)?.name) || p.name)}</span>${p.pts ? money(p.pts) : '<span>0</span>'}</span>`).join('')}${m.bots ? `<span><span class="nm">${b().withBots(m.bots)}</span></span>` : ''}</p><button class="go" data-b="cont:${m.id}" ${can ? '' : 'disabled'}>${b().cont}</button></article>`).join('')}<p class="rule">${b().savesWho}</p>`, 'sv1');
  }

  // ---------- after a match ----------
  function after(last) { ownOnly(); const a = rv.card(last), z = standing(last, !!a); return a || z ? `<div class="sd2 ${a && z ? 'both' : ''}">${a}${z}</div>` : ''; }
  function standing(last, slim) {
    if (!last || !s.board || !s.board.matches.some(m => m.id === last.id && m.counts)) return ''; const x = changes(s.board, last.id); if (!x.rows.length) return '';
    const played = new Set(s.board.matches.find(m => m.id === last.id).results.map(keyOf)), rows = (x.rows.length > 5 ? x.rows.filter(p => p.rank === 1 || played.has(p.key)) : x.rows).slice(0, 5), news = !x.king ? b().noKing : x.first ? b().firstKing(esc(x.king.name)) : x.newKing ? b().newKing(esc(x.king.name)) : x.newRich ? b().newRich(esc(x.rich.name), signed(x.rich.pts)) : b().sameKing(esc(x.king.name));
    // Beside the card of 賽後檢討 there is room for the rank and what changed, not for the medals.
    if (slim) return `<section class="bd after slim"><div class="spread"><h2>${b().title}</h2><button data-b="open">${b().seeBoard} ›</button></div><ol class="four4">${rows.slice(0, 4).map(p => `<li><b>${p.rank}</b><strong>${esc(p.name)}</strong>${p.key === x.king?.key ? `<small class="k">${b().king}</small>` : p.up > 0 ? `<small class="up">▲ ${b().up(p.up)}</small>` : p.up < 0 ? `<small class="dn">▼ ${b().down(-p.up)}</small>` : `<small>${p.up === null && !x.first ? b().fresh : b().same}</small>`}</li>`).join('')}</ol>${x.first || x.newKing || x.newRich ? `<p class="news">${news}</p>` : ''}</section>`;
    return `<section class="bd after"><div class="spread"><h2>${b().title}</h2><button data-b="open">${b().seeBoard} ›</button></div><table class="rank by-place"><thead><tr><th></th><th></th>${[1, 2, 3].map(i => `<th scope="col">${coin(i)}</th>`).join('')}</tr></thead><tbody>${rows.map(p => `<tr><td class="rk">${p.rank}</td><th scope="row"><span class="nmw"><span class="nm">${esc(p.name)}</span>${p.key === x.king?.key ? crown() : ''}${p.up > 0 ? `<i class="mv up">▲ ${b().up(p.up)}</i>` : p.up < 0 ? `<i class="mv dn">▼ ${b().down(-p.up)}</i>` : p.up === null && !x.first ? `<i class="mv up">${b().fresh}</i>` : ''}</span></th>${[0, 1, 2].map(i => `<td class="g">${p.g[i]}</td>`).join('')}</tr>`).join('')}</tbody></table><p class="news">${news}</p></section>`;
  }

  // ---------- moving between pages ----------
  const view = () => { ownOnly(); const at = s.trail.at(-1) || ['board']; return at[0] === 'person' ? person(at[1]) : at[0] === 'game' ? game(at[1]) : at[0] === 'cut' ? cut() : at[0] === 'saves' ? saves() : rv.view[at[0]] ? rv.view[at[0]](at[1]) : board(); };
  const get = ([k, id]) => { if (k === 'person' && !s.people) more('people', d => { s.people = d.people; }); if (k === 'game' && !s.games[id]) more('game/' + id, d => { s.games[id] = d; }); if (k === 'saves') loadSaves(); rv.get(); };
  let names = false; const letters = () => { if (names) return; names = true; const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/fonts/names.css'; document.head.append(l); }; // for the names on the big tiles
  const fresh = p => { const id = { person: 'p', game: 'g', review: 'rv', moment: 'mv', habits: 'hb', board: 'board', cut: 'cut', saves: 'saves' }[p[0]] + (p[1] ?? ''); for (const x in s.scrolls) if (x === id || (p[0] === 'review' && x.startsWith('rv'))) delete s.scrolls[x]; };
  return { s, load, settle, loadSaves, kept, view, now, after, letters, finish: rv.finish, slide: rv.slide, get depth() { return s.trail.length; }, king: () => king?.of === c.key() ? king.name : null, get ready() { ownOnly(); return !!s.board; },
    push(p) { s.trail.push(p); fresh(p); get(p); },
    to(n) { s.trail.length = Math.min(n, s.trail.length); },
    open() { s.trail = []; s.scrolls = {}; s.people = null; s.all = false; s.games = {}; rv.stale(); letters(); this.push(['board']); load(); },
    // Straight to one page, with nothing before it: the card after a match.
    start(p) { s.trail = []; s.people = null; letters(); this.push(p); load(); },
    // What a button on these pages does. Returns the page to go to, if it leads to another one.
    press(b0) { const i = b0.indexOf(':'), k = i < 0 ? b0 : b0.slice(0, i), v = i < 0 ? '' : b0.slice(i + 1); if (['person', 'game', 'cut', 'review', 'moment', 'replay', 'habits'].includes(k)) return [k, v]; if (rv.press(k, v)) return null; if (k === 'period') { s.period = v; s.all = false; } if (k === 'by') s.by = v; if (k === 'all') s.all = true; if (k === 'guide') s.guide = !s.guide; if (k === 'sheet') c.sheet.get(); if (k === 'retry') { s.bad = false; load(); const at = s.trail.at(-1); if (at) get(at); } return null; },
  };
}
