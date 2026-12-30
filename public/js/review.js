// The pages of 賽後檢討: one person, the whole table, one move, the replay and 習慣. They use the pieces of pages.js, open only with the group's
// key, and never during a match. The judging is in judge.js; whichever phone does it first hands it in for the whole group.
import { review as judge, mine, seated, wins, copy } from './judge.js';
import { replay } from './record.js';
import { F } from './text.js';
import { kindOf } from './rules.js';

export const OPENS = 50; // recorded hands before 習慣 opens
const SYM = { bril: '!!', good: '✓', bad: '?', blun: '??' }, FAM = { broke: 'waits', missed: 'waits', wide: 'waits', dear: 'waits', danger: 'danger', dragons: 'aim', suit: 'aim', pair: 'shape', alone: 'shape', chance: 'other', dearer: 'other' };
// Accuracy: how many of the throws were good or brilliant.
export const accuracy = r => r.throws ? Math.round((r.good + r.bril) / r.throws * 100) : null;
const sum = l => l.reduce((a, b) => a + (b ?? 0), 0), wrong = x => x.lab !== 'bril', cost = l => -sum(l.map(x => x.d));
// One or two things to take away, the most useful first: [key, ...what it needs]. m: the match, n: the person, r: their review.
export function lessons(m, n, r) {
  const out = [], by = {}; for (const x of r.moments.filter(wrong)) (by[x.why.y] ??= []).push(x);
  for (const l of Object.values(by).sort((a, b) => cost(b) - cost(a)).slice(0, 2)) out.push(['wrong', l]);
  const pay = x => { const h = m.list.find(h => h.n === x.h); return h.result.pay?.[seated(m, h).indexOf(n)] ?? 0; }, best = r.moments.filter(x => !wrong(x)).sort((a, b) => b.d - a.d), lost = best.find(x => pay(x) < 0), won = best.find(x => pay(x) > 0) ?? best[0], luck = sum(r.luck), mine1 = m.results.find(x => x.n === n)?.pts ?? 0;
  if (won) out.push([pay(won) < 0 ? 'fineLoss' : 'keepIt', won]); if (lost && lost !== won) out.push(['fineLoss', lost]); if (!r.bad && !r.blun) out.push(['clean']); if (r.out?.[1]) out.push(['fineOut', r.out[0]]); if (luck <= -40 && mine1 < 0 && accuracy(r) >= 85 && !r.blun) out.push(['unlucky', luck]); if (luck >= 60 && mine1 > 0) out.push(['luckyToo', luck]);
  return out.slice(0, 2);
}
// What someone does again and again, from the reviews of their latest matches. fam: the kind of mistake that makes up most of them, if any.
export function habit(l) {
  const w = l.flatMap(r => r.moments.filter(wrong)), by = {}; for (const x of w) (by[FAM[x.why.y] ?? 'other'] ??= []).push(x); const [fam, f] = Object.entries(by).sort((a, b) => b[1].length - a[1].length || cost(b[1]) - cost(a[1]))[0] ?? [null, []], clear = w.length >= 3 && f.length >= 2 && f.length * 2 >= w.length;
  const add = k => { const o = {}; for (const r of l) for (const [q, v] of Object.entries(r[k])) o[q] = (o[q] || 0) + v; return o; };
  return { n: w.length, cost: cost(w), fam: clear ? fam : null, k: clear ? f.length : 0, part: clear ? cost(f) : 0, me: add('me'), others: add('others') };
}

export function makeReview(k) {
  const { c, s, api, signed, money, coin, day, hour, byPlace, lines, strip, bar, page, wait, seg, nameOf, whoIn, name } = k, { esc, tile, pts } = c, r = () => c.t().r, tn = x => c.t().tile(x);
  s.rev = {}; s.hab = {};
  const face = (kind, cls = '', style = '') => tile(kind * 4, cls, `role="img" aria-label="${esc(tn(kind))}"${style ? ` style="${style}"` : ''}`), badge = (lab, cls = '') => `<b class="lb ${lab} ${cls}" aria-hidden="true">${SYM[lab]}</b>`;
  const at = () => s.trail.at(-1) || [], who = (m, n) => { const p = m.results.find(x => x.n === n); return p ? nameOf(p) : ''; }, rev = (m, n) => m.reviews[n], recorded = (m, n) => mine(m, n).length;
  const me = m => { const id = c.me(); return id > 0 ? m.results.find(x => x.m === id && recorded(m, x.n))?.n ?? m.results.find(x => x.m === id)?.n : undefined; }, first = m => me(m) ?? 'all';

  // ---------- working a review out ----------
  // One at a time, in a worker; on a browser that has none, in small slices on the page.
  const jobs = [], done = {}; let busy = null, worker = null, plain = false; const keyOf = (id, n) => `${id}.${n}`, share = (id, n) => done[keyOf(id, n)] ?? 0;
  const show = j => { for (const e of document.querySelectorAll(`[data-job="${j.key}"] i`)) e.style.width = Math.max(3, done[j.key] * 100) + '%'; };
  function want(id, n) { const m = s.rev[id], key = keyOf(id, n); if (!m || m.on || rev(m, n) || !recorded(m, n) || busy?.key === key || jobs.some(j => j.key === key) || done[key] === 'bad') return; jobs.push({ key, id, n, of: c.key() }); next(); }
  function next() {
    if (busy || !jobs.length) return; const j = busy = jobs.shift(), m = s.rev[j.id]; if (!m || j.of !== c.key()) { busy = null; return next(); } done[j.key] = 0; const { reviews, ...bare } = m;
    const end = x => { if (busy !== j) return; busy = null; if (x) keep(j, x); else { done[j.key] = 'bad'; c.draw(); } next(); }, tell = p => { done[j.key] = p.done / p.of; show(j); };
    if (!plain) try { worker ??= new Worker('/js/judge-worker.js', { type: 'module' }); worker.onmessage = ({ data }) => data.review !== undefined ? end(data.review) : data.bad ? end(null) : busy === j && tell(data); worker.onerror = () => { worker = null; plain = true; if (busy === j) { jobs.unshift(j); busy = null; next(); } }; worker.postMessage({ m: bare, n: j.n }); return; } catch { plain = true; worker = null; }
    const it = judge(bare, j.n), step = () => { try { const t0 = performance.now(); let x; do { x = it.next(); if (x.done) return end(x.value); tell(x.value); } while (performance.now() - t0 < 12); setTimeout(step, 8); } catch { end(null); } }; step();
  }
  // The server keeps the first review it is given, so that everybody reads the same one.
  async function keep(j, x) {
    const put = v => { const m = s.rev[j.id]; if (m) m.reviews[j.n] = v; for (const h of Object.values(s.hab)) for (const y of h.matches) if (y.id === j.id && y.n === j.n) y.review = v; }; put(x); c.draw(); if (j.of !== c.key()) return;
    try { const a = await fetch('/api/family/review/' + j.id, { method: 'POST', headers: { 'X-Family': j.of }, body: JSON.stringify({ n: j.n, review: x }) }); if (a.ok && j.of === c.key()) { const v = (await a.json()).review; if (JSON.stringify(v) !== JSON.stringify(x)) { put(v); c.draw(); } } } catch {} // worked out again next time
  }
  const asking = {}; // need: the people whose reviews are wanted. If one is missing here, another phone may have handed it in since.
  async function load(id, need = () => []) {
    const key = c.key(), had = s.rev[id]; if (had && need(had).every(n => rev(had, n) || !recorded(had, n))) return had; asking[id] ??= api('review/' + id).finally(() => { delete asking[id]; });
    try { const m = await asking[id]; if (key !== c.key()) return null; if (!s.rev[id]) return s.rev[id] = m; s.rev[id].reviews = { ...m.reviews, ...s.rev[id].reviews }; return s.rev[id]; } catch (e) { if (had && key === c.key()) return had; throw e; }
  }
  // What the open page needs: the match, and the reviews that nobody has worked out yet.
  async function get() {
    const [kind, v = ''] = at(); try {
      if (kind === 'habits') { if (!s.hab[v]) { const key = c.key(), d = await api('habits/' + v); if (key !== c.key()) return; s.hab[v] = d; s.bad = false; c.draw(); } if (s.hab[v].hands >= OPENS) for (const x of s.hab[v].matches) if (!x.review) { await load(x.id); if (rev(s.rev[x.id], x.n)) x.review = rev(s.rev[x.id], x.n); else want(x.id, x.n); } return c.draw(); }
      if (!['review', 'moment', 'replay'].includes(kind)) return; const [id, n0] = v.split('.'), need = m => { const n = n0 === '' ? first(m) : n0; return n === 'all' || kind === 'replay' ? m.results.map(x => x.n) : [+n]; }, m = await load(id, need); if (!m) return; s.bad = false; need(m).forEach(n => want(id, n));
    } catch { s.bad = true; } c.draw();
  }
  // Right after a match: the record is a moment behind the phones, and this phone starts with its own person's review.
  async function finish(id) { const key = c.key(); s.hab = {}; delete s.games[id]; for (const x in tapes) if (x.startsWith(id)) delete tapes[x]; for (let i = 0; i < 10 && key === c.key(); i++) { try { const m = await api('review/' + id); if (key !== c.key()) return; if (m.ended && m.results.length) { s.rev[id] = m; const n = me(m); if (n !== undefined) want(id, n); return c.draw(); } } catch {} await new Promise(z => setTimeout(z, 700)); } }

  // ---------- small pieces ----------
  const progress = (id, n) => `<div class="jb" data-job="${keyOf(id, n)}" role="progressbar" aria-label="${r().working}"><i style="width:${Math.max(3, share(id, n) * 100)}%"></i></div>`, sec = (h, body, cls = '') => `<section class="${cls}"><h2>${h}</h2>${body}</section>`;
  const handOf = (m, x) => m.list.find(h => h.n === x.h), name1 = l => (F[l[0]] ?? [])[k.zh() ? 1 : 0] ?? '';
  // How the hand went for this person, in full and in short.
  function after(m, x, n) {
    const h = handOf(m, x), q = h.result, seat = seated(m, h).indexOf(n), good = !wrong(x), e = r().end, f = r().brief, w = whoIn(m)(h); if (q.draw) return [e.drawn, f.drawn]; const p = Math.abs(q.pay[seat]), a = pts(p);
    if (q.winner === seat) return good ? [e.won(q.self, a), f.won(q.self, a)] : [e.luckyWin(q.self, a), f.luckyWin(q.self)]; const l = q.from === seat && !q.self ? e.out(esc(w(q.winner)), a) : e.lost(esc(w(q.winner)), q.self, p ? a : 0); return good && p ? [l + (k.zh() ? '' : ' ') + e.unlucky, f.unlucky(a)] : [l, f.lost(p ? a : 0)];
  }
  const about = (m, x, n) => { const h = handOf(m, x), good = !wrong(x), w = whoIn(m)(h); return { good, tag: r().tag(x.why, good), why: r().why(x.why, { took: tn(x.took), alt: tn(x.alt), left: x.left, who: i => esc(w(i)), win: x.win, d: x.d }, good) }; };
  const bigCard = (id, m, n, x) => { const a = about(m, x, n), [, short] = after(m, x, n); return `<button class="mv1" data-b="moment:${id}.${n}.${rev(m, n).moments.indexOf(x)}"><span class="hd">${badge(x.lab)}<strong class="kl ${x.lab}">${r().lab[x.lab]}</strong><strong class="${x.lab} pnt">${signed(x.d)}</strong></span><span class="md"><span class="pr"><span>${face(x.took)}<small>${r().threw}</small></span><span class="${a.good ? 'dim' : 'alt'}">${face(x.alt)}<small>${a.good ? r().not : r().should}</small></span></span><span class="tx"><small>${r().at(x.h, x.turn)}</small><strong>${a.tag}</strong><small>${r().odds(...x.win)}</small></span></span><span class="ft"><span>${short}</span><b>${r().look} ›</b></span></button>`; };
  const row = (id, m, n, x) => `<button class="mv2" data-b="moment:${id}.${n}.${rev(m, n).moments.indexOf(x)}">${face(x.took)}<span><span class="l1"><strong>${esc(who(m, n))}</strong><em class="${x.lab}">${r().lab[x.lab]}</em></span><small>${about(m, x, n).tag}</small></span><strong class="pnt ${x.lab}">${signed(x.d)}</strong></button>`;
  const winCard = (m, h, place) => { const q = h.result, w = whoIn(m)(h), how = q.self ? r().self : r().by(esc(w(q.from))); return `<div class="wn">${place ? `<div class="wh">${coin(place)}<strong>${esc(w(q.winner))}</strong><b class="fn">${c.t().b.faan(q.raw ?? q.faan)}</b><strong class="pnt plus">${signed(q.pay[q.winner])}</strong></div>${strip(q)}<span class="ln">${r().handNo(h.n)}${k.zh() ? '，' : ', '}${how}${k.zh() ? '。' : '. '}${lines(q)}${q.raw > q.faan ? r().capped(q.faan) : ''}</span>` : `<div class="wh"><span class="ln">${r().handNo(h.n)}${k.zh() ? '　' : ', '}${how}</span><strong class="pnt plus">${signed(q.pay[q.winner])}</strong></div><b class="fn">${c.t().b.faan(q.raw ?? q.faan)}</b>${strip(q)}<span class="ln">${lines(q)}</span>`}</div>`; };
  const won = m => m.list.filter(h => h.result && !h.result.draw).sort((a, b) => b.result.pay[b.result.winner] - a.result.pay[a.result.winner] || b.result.raw - a.result.raw);
  // Everyone's points after each hand, with this person's line on top.
  function trend(m, n, l) {
    const all = m.results.map(p => { let v = 0; return [p, [0, ...m.list.filter(h => h.result).map(h => { const i = seated(m, h).indexOf(p.n); return v += i >= 0 && h.result.pay ? h.result.pay[i] : 0; })]]; }), played = m.list.filter(h => h.result), len = played.length; if (!len) return ''; const top = Math.max(20, ...all.flatMap(x => x[1])), low = Math.min(-20, ...all.flatMap(x => x[1])), Y = v => (top - v) / (top - low) * 100, X = i => i / len * 100;
    const line = (x, cls) => `<polyline class="${cls}" points="${x.map((v, i) => `${(X(i) * 3).toFixed(1)},${(Y(v) * 2).toFixed(1)}`).join(' ')}"/>`, own = all.find(x => x[0].n === n), ends = all.map(([p, x]) => ({ p, y: Y(x[len]) })).sort((a, b) => a.y - b.y); ends.forEach((e, i) => { if (i) e.y = Math.max(e.y, ends[i - 1].y + 9.5); }); const spill = Math.max(0, ends.at(-1).y - 103); if (spill) for (let i = ends.length - 1, y = 103; i >= 0; i--, y -= 9.5) ends[i].y = Math.min(ends[i].y, y);
    const seen = new Set(), marks = l.filter(x => !seen.has(x.h) && seen.add(x.h)).map(x => { const i = played.findIndex(h => h.n === x.h) + 1; return `<span class="mk" style="left:${X(i)}%;top:${Y(own[1][i])}%">${badge(x.lab)}</span>`; }).join(''), gap = Math.ceil(len / 8), ticks = played.map((h, i) => i % gap ? '' : `<span style="left:${X(i + 1)}%">${i ? h.n : r().handNo(h.n)}</span>`).join('');
    const o = byPlace(m.results), w = o[0], p = own[0], text = !p.place || !w.place ? '' : p === w ? o[1] && o[1].pts === p.pts ? r().level(esc(nameOf(p))) : o[1] ? r().lead(esc(nameOf(p)), pts(p.pts - o[1].pts)) : '' : p.pts === w.pts ? r().level(esc(nameOf(p))) : r().behind(esc(nameOf(w)), pts(w.pts - p.pts));
    return sec(r().trend, `<div class="ch"><svg viewBox="0 0 300 200" preserveAspectRatio="none" role="img" aria-label="${r().trendAria}"><path d="M0 ${(Y(0) * 2).toFixed(1)}H300"/>${all.filter(x => x !== own).map(x => line(x[1], '')).join('')}${line(own[1], 'me')}</svg>${marks}${ends.map(e => `<span class="nm3 ${e.p === own[0] ? 'me' : ''}" style="top:${e.y.toFixed(1)}%">${esc(nameOf(e.p))}</span>`).join('')}</div><div class="tk">${ticks}</div>${text ? `<p>${text}</p>` : ''}`);
  }
  function luck(m, q) {
    const l = q.luck, hi = Math.max(20, ...l.map(x => x ?? 0)), lo = Math.max(20, ...l.map(x => -(x ?? 0))), all = sum(l), few = l.length < 9, say = v => v !== null && (few || v === Math.max(...l.map(x => x ?? -1e9)) || v === Math.min(...l.map(x => x ?? 1e9)));
    return `<section><h2 class="spread">${r().luck}<strong class="${all < 0 ? 'minus' : 'plus'}">${signed(all) || 0}</strong></h2><div class="lk" style="--up:${hi + 30};--dn:${lo + 30}">${l.map(v => `<div><div class="uw"><span>${v !== null && v >= 0 && say(v) ? signed(v) || 0 : ''}</span><i style="height:${v > 0 ? v / (hi + 30) * 100 : 0}%"></i></div><div class="dw"><i style="height:${v < 0 ? -v / (lo + 30) * 100 : 0}%"></i><span>${v === null ? '–' : v < 0 && say(v) ? signed(v) : ''}</span></div></div>`).join('')}</div>${q.lucky ? `<div class="box">${face(q.lucky[1])}<span><strong>${r().lucky(q.lucky[0], q.lucky[1], q.lucky[2])}</strong><small>${r().luckNote}</small></span></div>` : ''}</section>`;
  }
  function stats(m, n, q) {
    const f = r().st, own = m.list.map(h => [h, seated(m, h).indexOf(n)]).filter(x => x[1] >= 0 && x[0].result), w = own.filter(([h, i]) => h.result.winner === i), all = m.list.filter(h => h.result && !h.result.draw), av = l => (sum(l.map(h => h.result.faan)) / l.length).toFixed(1), selfN = w.filter(x => x[0].result.self).length, outs = own.filter(([h, i]) => h.result.from === i && !h.result.self).length, net = sum(q.moments.map(x => x.d));
    const l = [[f.ready, r().handsOf(q.me.ready, q.me.seen), q.me.ready ? r().readyAt(Math.round(q.me.at / q.me.ready)) : r().neverReady], [f.wins, r().nHands(w.length), w.length ? w.length === selfN ? r().selfAll : r().selfN(selfN) : r().inAll(own.length)], [f.faan, w.length ? r().faan(av(w.map(x => x[0]))) : '–', all.length ? r().tableFaan(av(all)) : ''], [f.threw, r().times(outs), r().tableTimes(all.filter(h => !h.result.self).length)], q.think && q.think[2] >= 30 ? [f.think, r().secs(Math.round(q.think[2] / 10)), r().handNo(q.think[0])] : [f.claims, r().times(q.claims), r().inAll(q.hands)], [f.net, signed(net) || 0, r().netNote]];
    return sec(r().stats, `<div class="quad">${l.map(([a, v, x]) => `<div><b>${a}</b><strong>${v}</strong><small>${x}</small></div>`).join('')}</div>`);
  }
  const lesson = (m, n, [kind, x]) => { const z = r(); if (kind === 'wrong') { const y = x[0].why.y; return [z.lesson[y], z.lessonOf([...new Set(x.map(q => q.h))], x.length, cost(x), z.tag(x[0].why, false))]; } if (kind === 'keepIt' || kind === 'fineLoss') return z[kind](x.h, z.tag(x.why, true), x.d); if (kind === 'clean') { const q = rev(m, n); return z.clean(q.throws, q.good + q.bril); } return z[kind](kind === 'fineOut' ? x : signed(x)); };

  // ---------- one person, and the whole table ----------
  const moves = m => m.list.filter(h => h.full && h.result).length;
  function head(id, m, n) {
    const l = byPlace(m.results); return `${bar(r().title)}<p class="sub">${day(m.at)} ${hour(m.at)}${k.zh() ? '，' : ', '}${c.t().b.hands(m.list.length)}</p>${seg([['one', r().one], ['all', r().table]], n === 'all' ? 'all' : 'one', 'who')}${n === 'all' ? '' : `<div class="pp" role="group">${l.map(p => `<button data-b="who:${p.n}" aria-pressed="${p.n === n}" class="${recorded(m, p.n) ? '' : 'off'}"><strong>${esc(nameOf(p))}</strong><small>${recorded(m, p.n) ? signed(p.pts) || 0 : r().off}</small></button>`).join('')}</div>`}`;
  }
  function person(id, m, n) {
    const q = rev(m, n), own = me(m) === n, l = won(m).filter(h => seated(m, h)[h.result.winner] === n), rec = moves(m), again = rec ? `<button class="go" data-b="replay:${id}.${m.list.find(h => h.full && h.result).n}.0.${n}">${r().replay(rec)}</button>` : '', p = m.results.find(x => x.n === n), hab = p.m ? `<button class="line2" data-b="habits:${p.m}">${own ? r().habits : r().habitsOf(esc(nameOf(p)))}</button>` : '';
    const best = `<section><h2>${r().bestWin}</h2>${l[0] ? winCard(m, l[0]) : `<p class="box">${r().noWin}</p>`}</section>`;
    if (!recorded(m, n)) return `<section><h2>${own ? r().noneMe(esc(nameOf(p))) : r().none(esc(nameOf(p)))}</h2><p class="rule">${own ? r().offMe : p.m ? r().offOther(esc(nameOf(p))) : r().offGuest}</p>${own && c.rec() ? `<div class="box col">${c.rec()}<small>${c.recOn() ? r().offOn : r().offAsk}</small></div>` : ''}</section>${l[0] ? best : ''}${trend(m, n, [])}<div class="bts">${rec ? `<button class="go" data-b="who:all">${r().seeTable}</button>${again.replace('"go"', '"line2"')}` : `<p class="rule">${r().nobody}</p>`}</div>`;
    if (!q) return `<section><h2>${r().working}</h2>${share(id, n) === 'bad' ? `<p class="rule">${c.t().b.failed}</p>` : `${progress(id, n)}<p class="rule">${r().workNote}</p>`}</section>${l[0] ? best : ''}${trend(m, n, [])}<div class="bts">${again}</div>`;
    const good = q.moments.filter(x => !wrong(x)).sort((a, b) => b.d - a.d), bad = q.moments.filter(wrong).sort((a, b) => a.d - b.d), un = q.throws - q.good - q.bril - q.bad - q.blun, some = (l, none) => l.length ? l.map(x => bigCard(id, m, n, x)).join('') : `<p class="box">${none}</p>`;
    return `${sec(r().lessons, `<ol class="ls">${lessons(m, n, q).map((x, i) => { const [a, b] = lesson(m, n, x); return `<li><b>${i + 1}</b><div><strong>${a}</strong><span>${b}</span></div></li>`; }).join('')}</ol>`)}
      <section><div class="ac"><strong>${accuracy(q) ?? '–'}%</strong><div><h2>${r().acc}</h2><span>${r().accOf(q.throws, q.good + q.bril)}</span></div></div><div class="cn">${['bril', 'good', 'bad', 'blun'].map(x => `<div>${badge(x)}<strong>${q[x]}</strong><span class="kl ${x}">${r().lab[x]}</span></div>`).join('')}</div><p class="rule">${r().unk(un)}${q.hands < m.list.filter(h => h.result).length ? ' ' + r().partly(q.hands, m.list.filter(h => h.result).length) : ''}</p></section>
      ${sec(r().best, some(good, r().noBest))}${sec(r().worst, some(bad, r().noWorst))}${l[0] ? best : ''}${trend(m, n, q.moments)}${luck(m, q)}${stats(m, n, q)}<div class="bts">${again}${hab}<p class="rule">${r().onlyThrows}</p></div>`;
  }
  function table(id, m) {
    if (!moves(m)) return `<p class="rule">${r().nobody}</p>${top3(m)}`;
    const ppl = byPlace(m.results), has = ppl.filter(p => rev(m, p.n)), todo = ppl.filter(p => !rev(m, p.n) && recorded(m, p.n) && share(id, p.n) !== 'bad'), off = ppl.filter(p => !recorded(m, p.n)), every = has.flatMap(p => rev(m, p.n).moments.map(x => [p.n, x])), lead = (f, l = has) => l.length ? l.reduce((a, b) => f(b) > f(a) ? b : a) : null, zh = k.zh();
    const good = every.filter(x => !wrong(x[1])).sort((a, b) => b[1].d - a[1].d).slice(0, 3), bad = every.filter(x => wrong(x[1])).sort((a, b) => a[1].d - b[1].d).slice(0, 3), w = s.wins?.of === id ? s.wins.l : (s.wins = { of: id, l: wins(m) }).l, W = (h, i) => esc(whoIn(m)(h)(i)), z = r().mostOf, f = [], put = (a, b, d) => f.push([a, b, d]);
    const sharp = lead(p => (rev(m, p.n).good + rev(m, p.n).bril) / (rev(m, p.n).throws || 1)), lucky = lead(p => sum(rev(m, p.n).luck)), quick = m.list.map((h, i) => [h, w[i]]).filter(x => x[1]).sort((a, b) => a[1].turn - b[1].turn)[0], dear = m.list.filter(h => h.result && !h.result.draw && !h.result.self).sort((a, b) => a.result.pay[a.result.from] - b.result.pay[b.result.from])[0], last = m.list.find((h, i) => w[i]?.last && h.result.self), big = won(m)[0], slow = lead(p => rev(m, p.n).think?.[2] ?? 0);
    if (sharp && has.length > 1) put(z.acc, esc(nameOf(sharp)), r().accIs(accuracy(rev(m, sharp.n)))); if (lucky && has.length > 1) put(z.luck, esc(nameOf(lucky)), r().luckIs(signed(sum(rev(m, lucky.n).luck)) || 0)); if (quick) put(z.fast, W(quick[0], quick[0].result.winner), r().fastIs(quick[0].n, quick[1].turn)); if (dear) put(z.dear, W(dear, dear.result.from), r().dearIs(kindOf(dear.result.id), pts(-dear.result.pay[dear.result.from]))); if (last) put(z.last, W(last, last.result.winner), r().lastIs(kindOf(last.result.id))); if (big) put(z.big, W(big, big.result.winner), r().bigIs(name1(big.result.lines[0] ?? []), pts(big.result.pay[big.result.winner]))); if (slow && rev(m, slow.n).think?.[2] >= 100) put(z.think, esc(nameOf(slow)), r().thinkIs(r().secs(Math.round(rev(m, slow.n).think[2] / 10)), rev(m, slow.n).think[0])); if (f.length % 2) f.pop();
    const no = `<td class="no">${r().noData}</td>`, line = (a, g) => `<tr><th scope="row">${a}</th>${ppl.map(p => rev(m, p.n) ? `<td>${g(rev(m, p.n))}</td>` : recorded(m, p.n) ? '<td>…</td>' : no).join('')}</tr>`, q = r().rows;
    return `${todo.length ? `<section><h2>${r().working}</h2>${progress(id, busy?.id === id ? busy.n : todo[0].n)}<p class="rule">${r().stillWorking(todo.length)}</p></section>` : ''}${top3(m)}
      ${sec(r().best, good.length ? `<div class="rwl">${good.map(([n, x]) => row(id, m, n, x)).join('')}</div>` : `<p class="box">${r().noBest}</p>`)}${sec(r().worst, bad.length ? `<div class="rwl">${bad.map(([n, x]) => row(id, m, n, x)).join('')}</div>` : `<p class="box">${r().noWorst}</p>`)}
      ${f.length ? sec(r().most, `<div class="quad mo">${f.map(([a, b, d]) => `<div><small>${a}</small><b>${b}</b><small>${d}</small></div>`).join('')}</div>`) : ''}
      ${sec(r().compare, `<div class="tb"><table class="cp"><thead><tr><th></th>${ppl.map(p => `<th scope="col">${esc(nameOf(p))}</th>`).join('')}</tr></thead><tbody><tr><th scope="row">${q.pts}</th>${ppl.map(p => `<td>${signed(p.pts) || 0}</td>`).join('')}</tr>${line(q.acc, x => accuracy(x) + '%')}${line(q.bril, x => x.bril)}${line(q.wrong, x => x.bad + x.blun)}${line(q.luck, x => signed(sum(x.luck)) || 0)}${line(q.ready, x => `${x.me.ready}/${x.me.seen}`)}</tbody></table></div>${off.length ? `<p class="rule">${r().offWho(off.map(p => esc(nameOf(p))).join(c.t().and))}</p>` : ''}`)}
      <div class="bts"><button class="go" data-b="replay:${id}.${m.list.find(h => h.full && h.result).n}.0.${me(m) ?? ''}">${r().replay(moves(m))}</button><p class="rule">${r().onlyThrows}</p></div>`;
  }
  const top3 = m => { const l = won(m).slice(0, 3); return sec(l.length > 1 ? r().bestWins : r().bestWin, l.length ? l.map((h, i) => winCard(m, h, i + 1)).join('') : `<p class="box">${r().noWins}</p>`, 'w3'); };
  // A match that is being continued right now is not looked into.
  function review(v) { const [id, n0] = v.split('.'), m = s.rev[id]; if (!m || m.on) return page('rv' + v, bar(r().title), m ? `<p class="box">${r().onNow}</p>` : wait(), 'rv'); const n = n0 === '' ? first(m) : n0 === 'all' ? 'all' : +n0; return page(`rv${id}.${n}`, head(id, m, n), n === 'all' ? table(id, m) : person(id, m, n), 'rv'); }

  // ---------- one move ----------
  const tapes = {}; // the steps of a recorded hand, with the table before each: [{e: the entry, or null at the end, s: its number in the record, t}]. Passes are left out.
  const tape = (m, h) => tapes[m.id + '.' + h.n] ??= (() => { const l = []; let i = 0; const e0 = replay(h.full, m.rules, (t, e) => { if (e && e[1] !== 'x') l.push({ e, s: i, t: copy(t) }); i++; }); l.push({ e: null, s: i, t: copy(e0) }); return l; })();
  const setsOf = (l, cls = '') => l.map(g => `<span class="grp ${cls}">${g.tiles.map(id => tile(id, '', `role="img" aria-label="${esc(tn(kindOf(id)))}"`)).join('')}</span>`).join('');
  function moment(v) {
    const [id, n1, i1] = v.split('.'), m = s.rev[id], n = +n1, q = m && rev(m, n), i = +i1, x = q?.moments[i]; if (!x) return page('mv' + v, bar(r().title), wait(), 'green rv');
    const h = handOf(m, x), w = whoIn(m)(h), seat = seated(m, h).indexOf(n), st = tape(m, h).find(z => z.s === x.s), t = st.t, a = about(m, x, n), nm = esc(who(m, n)), drew = t.drawn !== null && !t.justClaimed ? t.drawn : null, hand = [...t.hands[seat]].filter(z => z !== drew).sort((p, z) => p - z), tookId = st.e[2], altId = a.good ? null : t.hands[seat].find(z => kindOf(z) === x.alt), len = q.moments.length;
    const one = z => `<span class="h1 ${z === tookId ? a.good ? 'gd' : 'no' : z === altId ? 'ok' : ''}">${tile(z, '', `role="img" aria-label="${esc(tn(kindOf(z)))}"`)}${z === tookId ? `<small>${r().threw}</small>` : z === altId ? `<small>${r().should}</small>` : ''}</span>`;
    const way = (kind, cap, win, avg, wt, cls) => `<div class="wy ${cls}"><div class="wt1">${face(kind)}<strong>${cap}</strong></div><div><span>${r().chance}</span><strong class="bg">${win}%</strong><span class="br"><i style="width:${Math.max(2, win)}%"></i></span></div><div><span>${r().avg}</span> <strong>${r().pts(signed(avg) || 0)}</strong>${wt.length ? wt.slice(0, 4).map(z => `<span class="q">${r().waitK(tn(z[0]), z[1])}</span>`).join('') + (wt.length > 4 ? `<span class="q">${r().waitMore(wt.length - 4)}</span>` : '') : `<span class="q">${r().noWait}</span>`}</div></div>`;
    return page('mv' + v, `${bar(r().at(x.h, x.turn))}<div class="tt">${badge(x.lab, 'xl')}<div><h2>${r().lab[x.lab]}</h2><span>${nm}${k.zh() ? '，' : ': '}${a.good ? r().gain(x.d) : r().lose(-x.d)}</span></div></div>
      <div class="sc"><div class="spread"><span>${r().scene}</span><span>${r().wall(x.left)}</span></div>${[1, 2, 3].map(d => (seat + d) % 4).map(p => `<div class="ot"><span>${esc(w(p))}</span><div>${t.melds[p].length ? setsOf(t.melds[p]) : `<small>${r().noSets}</small>`}</div></div>`).join('')}<div class="my"><div class="ot"><span>${r().tilesOf(nm)}</span><div>${setsOf(t.melds[seat])}</div></div><div class="hd1 ${hand.length < 8 ? 'few' : ''}">${hand.map(one).join('')}${drew !== null ? one(drew).replace('class="h1', 'class="h1 new') : ''}</div></div></div>`,
      `<section><h2>${r().two}</h2><div class="ways">${way(x.took, r().threwK(tn(x.took)), x.win[0], x.avg[0], x.w1, x.lab)}${way(x.alt, a.good ? r().ifK(tn(x.alt)) : r().shouldK(tn(x.alt)), x.win[1], x.avg[1], x.w2, a.good ? 'none' : 'good')}</div></section>${sec(r().whyT, `<p>${a.why}</p>`)}${sec(r().endT, `<p>${after(m, x, n)[0]}</p>`)}
      <div class="bts">${len > 1 ? `<div class="two3"><button class="line2" data-b="mv:${(i + len - 1) % len}">‹ ${r().prev}</button><button class="line2" data-b="mv:${(i + 1) % len}">${r().next} ›</button></div>` : ''}<button class="go" data-b="replay:${id}.${x.h}.${x.s}.${n}">${r().from}</button><p class="rule">${r().how(nm)}</p></div>`, 'green rv mvp');
  }

  // ---------- 重溫 ----------
  // One hand, step by step, with all four hands open. The person it was opened for sits at the bottom.
  const parts = v => { const [id, h, st, n] = v.split('.'); return { id, h: +h, s: +st, n: n === '' || n === undefined ? null : +n }; }, keyMoves = m => m.results.flatMap(p => (rev(m, p.n)?.moments ?? []).map(x => ({ ...x, n: p.n }))).sort((a, b) => a.h - b.h || a.s - b.s);
  function scene(v) {
    const { id, h: hn, s: sn, n } = parts(v), m = s.rev[id], h = m.list.find(x => x.n === hn), l = tape(m, h), i = Math.max(0, l.findIndex(x => x.s >= sn)), { e, t } = l[i], w = whoIn(m)(h), seat0 = Math.max(0, n === null ? 0 : seated(m, h).indexOf(n)), key = keyMoves(m), here = key.filter(x => x.h === hn), x = e && here.find(z => z.s === l[i].s), q = h.result, [p, a, what] = e ?? [q.winner ?? null, '', null];
    const turn = e ? l.slice(0, i + 1).filter(z => z.e?.[1] === 't' && z.e[0] === p).length : 0, drew = t.phase === 'turn' && t.drawn !== null && !t.justClaimed ? t.drawn : null, ring = (z, by) => a === 't' && z === what ? x ? wrong(x) ? 'r-no' : 'r-gd' : 'r-now' : x && wrong(x) && by === p && kindOf(z) === x.alt && z === t.hands[p].find(y => kindOf(y) === x.alt) ? 'r-ok' : a === 'w' && z === drew ? 'r-now' : '';
    const T1 = (z, cls = '') => tile(z, cls, `role="img" aria-label="${esc(tn(kindOf(z)))}"`), hand = j => { const own = j === p && drew !== null && e, r0 = [...t.hands[j]].filter(z => !own || z !== drew).filter(z => e || q.draw || j !== q.winner || z !== q.id).sort((y, z) => y - z), end = !e && !q.draw && j === q.winner; return r0.map(z => T1(z, ring(z, j))).join('') + (own && t.hands[j].includes(drew) ? T1(drew, 'new ' + ring(drew, j)) : '') + (end ? T1(q.id, 'new r-now') : ''); }, river = j => t.thrown.filter(z => z.by === j).map(z => T1(z.id)).join('');
    const cap = !e ? q.draw ? r().play.drawn : r().play.over(esc(w(q.winner)), q.self, q.faan) : `${a === 't' ? r().play.turn(turn) : ''}${esc(w(p))}${a === 't' ? r().play.t(tn(kindOf(what))) : a === 'w' ? t.phase === 'turn' ? r().play.ws : r().play.w : r().play[a]}`;
    return { m, h, l, i, here, key, cap: `${x ? badge(x.lab) : ''}<strong>${cap}</strong>${x ? `<span>${r().lab[x.lab]} ${signed(x.d)}${wrong(x) ? `${k.zh() ? '，' : ', '}${r().play.should(tn(x.alt))}` : ''}</span>` : ''}`, left: r().play.wall(t.tail - t.head),
      seats: [0, 1, 2, 3].map(d => { const j = (seat0 + d) % 4; return `<div class="ply"><div class="rv4 q${d} ${j === p ? 'on' : ''}"><span>${esc(w(j))}</span><div>${river(j)}</div></div><div class="st z${d} ${j === p ? 'on' : ''}"><span class="nm4">${esc(w(j))}</span>${t.melds[j].length ? `<div class="ml">${setsOf(t.melds[j])}</div>` : ''}<div class="hn">${hand(j)}</div></div></div>`; }).join('') };
  }
  // Which hand: a button for each, or, in a long match, one step at a time.
  const stepper = (rec, hn) => { const i = rec.findIndex(h => h.n === hn), one = (h, a) => `<button data-b="hand:${h?.n}" aria-label="${h ? r().handNo(h.n) : ''}" ${h ? '' : 'disabled'}>${a}</button>`; return `${one(rec[i - 1], '‹')}<b>${r().handNo(hn)}</b>${one(rec[i + 1], '›')}`; };
  function play(v) {
    const { id, h: hn } = parts(v), m = s.rev[id]; if (!m) return page('rp' + id, bar(r().title), wait(), 'green rv'); const z = scene(v), max = z.l.length - 1, rec = m.list.filter(h => h.full && h.result);
    return `<div class="bd rv rp ${c.wide() ? 'wide1' : 'tall1'}"><div class="tp"><button class="bk" data-b="back">${c.t().b.back}</button><div class="hs" role="group" aria-label="${r().play.hands}">${rec.length > 5 ? stepper(rec, hn) : rec.map(h => `<button data-b="hand:${h.n}" aria-pressed="${h.n === hn}" aria-label="${r().handNo(h.n)}">${h.n}</button>`).join('')}</div><div class="cap" aria-live="polite">${z.cap}</div><span class="lf">${z.left}</span></div><div class="fld">${z.seats}</div>
      <div class="ct"><button class="bk1" data-b="step:${z.i - 1}" aria-label="${r().play.back}" ${z.i ? '' : 'disabled'}>‹</button><div class="sl"><input type="range" data-play min="0" max="${max}" value="${z.i}" aria-label="${r().play.step}">${z.here.map(x => `<button data-b="step:${z.l.findIndex(y => y.s === x.s)}" aria-label="${r().lab[x.lab]}, ${r().at(x.h, x.turn)}" style="left:calc(var(--th)/2 + (100% - var(--th))*${(z.l.findIndex(y => y.s === x.s) / max).toFixed(4)})">${badge(x.lab)}</button>`).join('')}</div><button class="nx" data-b="step:${z.i + 1}" aria-label="${r().play.on}" ${z.i < max ? '' : 'disabled'}>›</button><button class="ky" data-b="key" ${z.key.length ? '' : 'disabled'}>${z.key.length ? r().play.key : r().play.noKey}</button></div></div>`;
  }
  const go = (h, st) => { const x = parts(at()[1]); at()[1] = `${x.id}.${h ?? x.h}.${st}.${x.n ?? ''}`; }, stepAt = i => { const x = parts(at()[1]), m = s.rev[x.id], l = tape(m, m.list.find(h => h.n === x.h)); go(null, l[Math.max(0, Math.min(l.length - 1, i))].s); };
  // While a finger drags the slider only the table is drawn again, never the slider itself.
  function slide(i) { stepAt(i); const z = scene(at()[1]), el = document.querySelector('.rp'); if (!el) return; el.querySelector('.fld').innerHTML = z.seats; el.querySelector('.cap').innerHTML = z.cap; el.querySelector('.lf').textContent = z.left; }

  // Fingers and the mouse are followed here, not by the browser: its own slider does not work on a page that is drawn sideways.
  let held = null; const follow = e => { const i = document.querySelector('.rp [data-play]'); if (!i) return; const b = i.getBoundingClientRect(), side = b.height > b.width, long = side ? b.height : b.width, th = 18, f = ((side ? e.clientY - b.top : e.clientX - b.left) - th / 2) / (long - th), v = Math.round(Math.max(0, Math.min(1, f)) * i.max); if (+i.value !== v) { i.value = v; slide(v); } };
  if (typeof document !== 'undefined') { document.addEventListener('pointerdown', e => { if (!e.isPrimary || e.button || e.target.closest?.('button') || !e.target.closest?.('.sl')) return; held = e.pointerId; follow(e); }); document.addEventListener('pointermove', e => { if (e.pointerId === held) follow(e); }); for (const x of ['pointerup', 'pointercancel']) document.addEventListener(x, e => { if (e.pointerId === held) { held = null; c.draw(); } }); }

  // ---------- 習慣 ----------
  function habits(v) {
    const d = s.hab[v], own = +v === c.me(), nm = name(+v), title = own ? r().hab.mine : r().hab.of(esc(nm)), z = r().hab; if (!d) return page('hb' + v, bar(title), wait(), 'rv'); const l = [...d.matches].reverse(), ok = l.filter(x => x.review), far = () => `<section class="ms"><h2>${z.far}</h2>${d.matches.map(x => `<button class="mc row1" data-b="review:${x.id}.${x.n}"><span>${coin(x.place)}<strong>${day(x.at)}</strong></span><span><small>${c.t().b.hands(x.hands)}</small>${money(x.pts)}</span></button>`).join('')}</section>`;
    if (d.hands < OPENS) return page('hb' + v, `${bar(title)}<div class="lock"><div class="jb"><i style="width:${Math.max(2, d.hands / OPENS * 100)}%"></i></div><p>${d.hands ? z.locked(d.hands, OPENS) : z.nothing}</p></div>`, d.matches.length ? far() : `<p class="rule">${z.nothing}</p>`, 'rv');
    const head = `${bar(title)}<p class="sub">${z.sub(l.length, sum(l.map(x => x.hands)))}</p>`, todo = l.length - ok.length; if (!ok.length) return page('hb' + v, head, `<section><h2>${r().working}</h2>${busy ? progress(busy.id, busy.n) : ''}<p class="rule">${z.waiting(todo)}</p></section>${far()}`, 'rv');
    const h = habit(ok.map(x => x.review)), up = x => sum(x.review?.moments.filter(y => !wrong(y)).map(y => y.d) ?? []), dn = x => x.review ? cost(x.review.moments.filter(wrong)) : 0, hi = Math.max(10, ...l.map(up)), lo = Math.max(10, ...l.map(dn)), pc = (a, b) => b ? Math.round(a / b * 100) + '%' : '–', dv = (a, b, f = x => x) => b ? f((a / b).toFixed(1)) : '–', M = h.me, O = h.others, q = z.rows;
    const rows = [[q.win, pc(M.wins, M.hands), pc(O.wins, O.hands)], [q.ready, pc(M.ready, M.seen), pc(O.ready, O.seen)], [q.won, pc(M.won, M.ready), pc(O.won, O.ready)], [q.threw, pc(M.threw, M.hands), pc(O.threw, O.hands)], [q.at, dv(M.at, M.ready, z.turns), dv(O.at, O.ready, z.turns)], [q.faan, dv(M.faan, M.wins, r().faan), dv(O.faan, O.wins, r().faan)]];
    return page('hb' + v, head, `${todo ? `<section>${busy ? progress(busy.id, busy.n) : ''}<p class="rule">${z.waiting(todo)}</p></section>` : ''}
      <section><h2>${h.fam ? z.same(h.n, h.k) : z.noSame(h.n)}</h2>${h.n ? `<div class="dots" aria-hidden="true">${Array.from({ length: Math.min(h.n, 24) }, (_, i) => `<b class="${i < h.k ? 'hit' : ''}">?</b>`).join('')}</div>` : ''}<p>${h.fam ? `<strong>${z.fam[h.fam][0]}</strong>${z.cost(h.cost, h.part, h.k)}` : z.noSameNote(h.n)}</p>${h.fam ? `<div class="box col try"><strong>${z.tryT}</strong><span>${z.fam[h.fam][1]}</span></div>` : ''}</section>
      <section><h2>${z.each}</h2><div class="lk hb1" style="--up:${hi * 1.25};--dn:${lo * 1.25}">${l.map(x => `<button data-b="review:${x.id}.${x.n}" aria-label="${esc(`${day(x.at)} ${signed(up(x)) || 0} ${signed(-dn(x)) || 0}`)}"><div class="uw"><span>${up(x) || ''}</span><i style="height:${up(x) / hi / 1.25 * 100}%"></i></div><div class="dw"><i style="height:${dn(x) / lo / 1.25 * 100}%"></i><span>${dn(x) || ''}</span></div></button>`).join('')}</div><p class="key"><span class="a">${z.up}</span><span class="b">${z.down}</span></p><p class="rule">${z.latest}</p></section>
      ${sec(z.vs, `<div class="tb"><table class="cp two5"><thead><tr><th></th><th scope="col">${esc(nm)}</th><th scope="col">${z.others}</th></tr></thead><tbody>${rows.map(([a, b, e]) => `<tr><th scope="row">${a}</th><td>${b}</td><td>${e}</td></tr>`).join('')}</tbody></table></div><p class="rule">${z.note}</p>`)}`, 'rv');
  }

  // ---------- after a match ----------
  function card(last) {
    const m = last && s.rev[last.id]; if (!m || !moves(m)) return ''; const n = me(m), q = n !== undefined && rev(m, n), going = n !== undefined && !q && recorded(m, n) && share(m.id, n) !== 'bad', open = `<span class="t1"><strong>${r().title}</strong><strong class="op">${r().card.open} ›</strong></span>`, to = n !== undefined && recorded(m, n) ? n : 'all';
    if (q) return `<section class="bd rvw"><button class="rvc" data-b="card:${m.id}.${to}">${open}<span class="nt1">${r().card.note(lesson(m, n, lessons(m, n, q)[0])[0])}</span><span class="cs">${['bril', 'bad', 'blun'].filter(x => q[x]).map(x => `<span>${badge(x)}${r().lab[x]} ${q[x]}</span>`).join('')}<span>${r().acc} ${accuracy(q)}%</span></span></button></section>`;
    return `<section class="bd rvw"><button class="rvc" data-b="card:${m.id}.${to}">${open}${going ? `<span class="nt1">${r().card.working}</span>${progress(m.id, n)}` : `<span class="nt1">${r().card.others(m.results.filter(p => recorded(m, p.n)).map(p => esc(nameOf(p))).join(c.t().and))}</span>`}</button></section>`;
  }

  return { get, finish, card, slide, clear() { s.rev = {}; s.hab = {}; for (const x in tapes) delete tapes[x]; jobs.length = 0; },
    stale() { s.hab = {}; for (const [id, m] of Object.entries(s.rev)) if (!m.finished) delete s.rev[id]; }, // an unfinished match may have gone on since
    view: { review, moment, replay: play, habits },
    // Buttons that change the open page without leading to another one. True if it was one of these.
    press(b, v) {
      if (b === 'who') { const [id] = at()[1].split('.'), m = s.rev[id]; at()[1] = `${id}.${v === 'one' ? me(m) ?? m.results.find(x => recorded(m, x.n))?.n ?? m.results[0].n : v}`; get(); return true; }
      if (b === 'mv') { const [id, n] = at()[1].split('.'); at()[1] = `${id}.${n}.${v}`; delete s.scrolls['mv' + at()[1]]; return true; }
      if (b === 'hand') { go(+v, 0); return true; } if (b === 'step') { stepAt(+v); return true; }
      if (b === 'key') { const x = parts(at()[1]), l = keyMoves(s.rev[x.id]), y = l.find(z => z.h > x.h || (z.h === x.h && z.s > x.s)) ?? l[0]; if (y) go(y.h, y.s); return true; } return false; } };
}
