// One family's private list of names and every match its members have played. It lives in a Durable Object of its own, found only by the
// family's long random key. `sql` is Cloudflare's SQL storage; the tests hand in the same thing made from Node's SQLite.
import { sound, mine, JUDGE } from '../public/js/judge.js';
import { SAVED_DAYS } from '../public/js/group.js';
export const SAVED = SAVED_DAYS * 86_400_000, LENT = 60_000; // how long a match can be continued, and how long a table has to say that it has it
export const KEY = /^[a-z0-9]{12}$/, LIMIT = 1e9; // what one group's record may hold on Cloudflare's free plan
export const HIGH = .8, LOW = .7, STEP = 40; // docs/SPACE.md: from HIGH of LIMIT on, moves are cleared until LOW, at most STEP matches at a time. The app says so from LOW on.
const DIGEST = 1, SPAN = 30 * 86_400_000, DAY = 86_400_000; // raise DIGEST when line() changes: the short list is then made again
const NAMES_MAX = 12, SYNC_MAX = 40, clean = t => [...String(t ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').trim()].slice(0, 12).join('');
// The best hand of all: the most faan, then the most before the cap.
const better = (r, best) => !best || r.faan > best.faan || (r.faan === best.faan && r.raw >= best.raw);
export class Family {
  constructor(sql, limit = LIMIT) { this.sql = sql; this.limit = limit; } // limit: in bytes; the variable RECORD_LIMIT of the Worker changes it, for a bigger plan or a test
  all(q, ...a) { return this.sql.exec(q, ...a).toArray(); }
  get exists() { return this.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'member'").length > 0; }
  create(names) {
    const list = [...new Set((Array.isArray(names) ? names : []).map(clean).filter(Boolean))].slice(0, NAMES_MAX); if (!list.length || this.exists) return false;
    this.tables(); for (const n of list) this.sql.exec('INSERT INTO member (name) VALUES (?)', n); return true;
  }
  // One line for each person in a match: what they won or lost while the seat was theirs, how many hands they played, and their place.
  // A table of its own, so that the version before it can still read everything else.
  results() { this.sql.exec('CREATE TABLE IF NOT EXISTS result (match TEXT NOT NULL, n INTEGER NOT NULL, m INTEGER, name TEXT NOT NULL, pts INTEGER NOT NULL, played INTEGER NOT NULL, stayed INTEGER NOT NULL, place INTEGER, PRIMARY KEY (match, n))'); }
  tables() {
    this.results();
    this.sql.exec('CREATE TABLE member (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, coach INTEGER NOT NULL DEFAULT 0)');
    this.sql.exec('CREATE TABLE match (id TEXT PRIMARY KEY, at INTEGER NOT NULL, ended INTEGER, finished INTEGER NOT NULL DEFAULT 0, people INTEGER NOT NULL, seats TEXT NOT NULL, rules TEXT NOT NULL, scores TEXT)');
    this.sql.exec('CREATE TABLE hand (match TEXT NOT NULL, n INTEGER NOT NULL, at INTEGER NOT NULL, basic TEXT NOT NULL, full TEXT, PRIMARY KEY (match, n))');
  }
  // The group's names as J Games Library has them. New ones are added; nobody is renamed or removed, because matches point to them.
  // Whatever the library sends, the list stops at SYNC_MAX people for good: a fault there must not spoil this game.
  sync(members) {
    const list = (Array.isArray(members) ? members : []).filter(m => Number.isInteger(m?.id) && m.id > 0 && m.id < 1000 && clean(m.name)).slice(0, SYNC_MAX); if (!list.length) return false;
    if (!this.exists) this.tables(); let room = SYNC_MAX - this.names().length; const had = new Set(this.names().map(m => m.id));
    for (const m of list) if (room > 0 && !had.has(m.id)) { this.sql.exec('INSERT OR IGNORE INTO member (id, name) VALUES (?, ?)', m.id, clean(m.name)); room--; } return true;
  }
  names() { return this.exists ? this.all('SELECT id, name, coach FROM member ORDER BY id').map(m => ({ ...m, coach: !!m.coach })) : null; }
  // A person's own settings, kept with their name so that they follow them to another device.
  setCoach(id, on) { if (!this.exists) return null; this.sql.exec('UPDATE member SET coach = ? WHERE id = ?', on ? 1 : 0, id); return this.names(); }
  // Entries from a table, in order. Sending one twice changes nothing, so the table can safely try again.
  keep(entries) {
    if (!this.exists) return false; this.results(); this.stops(); const members = this.names(), known = p => members.find(x => x.id === p.m)?.id ?? members.find(x => x.name === p.name)?.id ?? null;
    for (const e of entries) {
      if (e.k === 'end' && e.part && !this.stop(e)) continue;
      if (e.k === 'save') this.sql.exec('UPDATE stopped SET info = ?, data = ? WHERE match = ? AND n = ? AND back = 0', JSON.stringify(e.info), JSON.stringify(e.data), e.match, e.n);
      if (e.k === 'resumed') { this.sql.exec('UPDATE stopped SET back = 1, info = NULL, data = NULL WHERE match = ? AND n = ?', e.match, e.n); this.sql.exec('UPDATE match SET ended = NULL WHERE id = ? AND finished = 0', e.match); }
      if (e.k === 'start') { const m = e.match, seats = m.seats.map(s => ({ ...s, m: s.bot ? null : known(s) })); this.sql.exec('INSERT OR IGNORE INTO match (id, at, people, seats, rules) VALUES (?, ?, ?, ?, ?)', m.id, m.at, seats.filter(s => !s.bot).length, JSON.stringify(seats), JSON.stringify(m.set)); }
      if (e.k === 'hand') this.sql.exec('INSERT OR REPLACE INTO hand (match, n, at, basic, full) VALUES (?, ?, ?, ?, ?)', e.match, e.basic.n, e.basic.at, JSON.stringify(e.basic), e.full && JSON.stringify(e.full));
      if (e.k === 'end') this.sql.exec('UPDATE match SET ended = ?, finished = ?, scores = ? WHERE id = ?', e.at, e.finished ? 1 : 0, JSON.stringify(e.scores), e.match);
      if (e.k === 'end' && e.people) { for (const p of e.people) this.sql.exec('INSERT OR REPLACE INTO result (match, n, m, name, pts, played, stayed, place) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', e.match, p.n, known(p), p.name, p.pts, p.played, p.stayed ? 1 : 0, p.place); this.sql.exec('UPDATE match SET people = MAX(people, ?) WHERE id = ?', e.people.length, e.match); }
    }
    return true;
  }
  // How each person did. For matches from before computers could fill in, it is worked out from the final scores.
  who(m) {
    const l = this.all('SELECT n, m, name, pts, played, stayed, place FROM result WHERE match = ? ORDER BY n', m.id); if (l.length || !m.scores) return l.map(p => ({ ...p, stayed: !!p.stayed }));
    const s = JSON.parse(m.scores), start = JSON.parse(m.rules).start ?? 2000, r = JSON.parse(m.seats).map((p, i) => ({ ...p, pts: s[i] - start })).filter(p => !p.bot); return r.map((p, n) => ({ n, m: p.m, name: p.name, pts: p.pts, played: m.hands, stayed: true, place: m.finished && r.length > 1 ? 1 + r.filter(o => o.pts > p.pts).length : null }));
  }
  // on: it is being played right now. saved: until when it can still be continued.
  shape(m) { this.results(); return { id: m.id, at: m.at, ended: m.ended, finished: !!m.finished, people: m.people, counts: m.people > 1 && (!!m.finished || (!!m.part && m.done > 0)), on: m.ended === null, saved: !m.finished && m.kept && m.kept + SAVED > Date.now() ? m.kept + SAVED : null, results: this.who(m), hands: m.hands, seats: JSON.parse(m.seats), rules: JSON.parse(m.rules), scores: m.scores && JSON.parse(m.scores) }; }
  // counts: a match with two or more real people that was finished, or that stopped after at least one whole hand. Only these go towards 雀王榜:
  // everyone's points, and the places if it was finished. part: it stopped since unfinished matches count (the end of 2026); the ones before do not.
  get select() { this.stops(); return `SELECT match.*, (SELECT COUNT(*) FROM hand WHERE hand.match = match.id) AS hands, (SELECT COUNT(*) FROM hand WHERE hand.match = match.id AND json_extract(basic, '$.result') IS NOT NULL) AS done,
    (SELECT COUNT(*) FROM stopped WHERE stopped.match = match.id) AS part, (SELECT at FROM stopped WHERE stopped.match = match.id AND data IS NOT NULL) AS kept FROM match`; }
  matches() { return this.all(this.select + ' ORDER BY at DESC').map(m => this.shape(m)); }
  match(id) { const m = this.all(this.select + ' WHERE id = ?', String(id))[0]; return m ? { ...this.shape(m), list: this.hands(m.id) } : null; }
  // was: the moves of this hand were kept once, for these seats, and cleared since to make room.
  hands(id) { const was = this.was(id); return this.all('SELECT basic, full FROM hand WHERE match = ? ORDER BY n', id).map(h => { const x = JSON.parse(h.basic); return { ...x, full: h.full && JSON.parse(h.full), ...(!h.full && was[x.n] ? { was: was[x.n] } : {}) }; }); }
  // ---- the short list ----
  // Everything that 雀王榜, 習慣 and the storage page need from a match, in one line. The lines of 30 days share one row, so that opening a page reads
  // a few rows however long the history is (Cloudflare counts every row that is read). Triggers in the database note which matches have changed,
  // and only those lines are made again. That works for changes made by the version before this one too, which knows nothing of the list.
  extras() {
    if (this.extra) return; this.results(); this.stops(); this.reviews();
    for (const q of ['note (k TEXT PRIMARY KEY, v TEXT NOT NULL)', 'digest (k INTEGER PRIMARY KEY, data TEXT NOT NULL)', 'stale (match TEXT PRIMARY KEY) WITHOUT ROWID', 'used (match TEXT PRIMARY KEY, at INTEGER NOT NULL) WITHOUT ROWID', 'cleared (match TEXT PRIMARY KEY, at INTEGER NOT NULL, coach TEXT NOT NULL)']) this.sql.exec('CREATE TABLE IF NOT EXISTS ' + q);
    for (const [t, id] of [['match', 'id'], ['hand', 'match'], ['result', 'match'], ['stopped', 'match']]) for (const on of ['INSERT', 'UPDATE']) this.sql.exec(`CREATE TRIGGER IF NOT EXISTS stale_${t}_${on.toLowerCase()} AFTER ${on} ON ${t} BEGIN INSERT OR IGNORE INTO stale (match) VALUES (NEW.${id}); END`);
    if (this.note('digest') !== String(DIGEST)) { this.sql.exec('DELETE FROM digest'); this.sql.exec('INSERT OR IGNORE INTO stale (match) SELECT id FROM match'); this.note('digest', DIGEST); } this.extra = true;
  }
  note(k, v) { if (v === undefined) return this.all('SELECT v FROM note WHERE k = ?', k)[0]?.v; this.sql.exec('INSERT OR REPLACE INTO note (k, v) VALUES (?, ?)', k, String(v)); }
  // Every match in short, the latest first.
  short() {
    this.extras(); const todo = this.all('SELECT match FROM stale').map(r => r.match);
    if (todo.length) { const by = new Map(); for (const id of todo) { const l = this.line(id), k = l && Math.floor(l.at / SPAN); if (l) by.set(k, [...(by.get(k) ?? []), l]); }
      for (const [k, l] of by) { const old = this.all('SELECT data FROM digest WHERE k = ?', k)[0]; this.sql.exec('INSERT OR REPLACE INTO digest (k, data) VALUES (?, ?)', k, JSON.stringify({ ...(old && JSON.parse(old.data)), ...Object.fromEntries(l.map(x => [x.id, x])) })); } this.sql.exec('DELETE FROM stale'); }
    return this.all('SELECT data FROM digest ORDER BY k DESC').flatMap(r => Object.values(JSON.parse(r.data))).sort((a, b) => b.at - a.at);
  }
  // rec: for each person, how many of their hands have (or had) their moves kept. moves, bytes: what is kept now. play: how each person played.
  line(id) {
    const row = this.all(this.select + ' WHERE id = ?', id)[0]; if (!row) return null; const m = this.shape(row), was = this.was(id), out = { id, at: m.at, ended: m.ended, finished: m.finished, counts: m.counts, kept: row.kept, hands: m.hands, results: m.results.map(({ n, m, name, pts, played, place }) => ({ n, m, name, pts, played, place })), moves: 0, bytes: 0, gone: Object.keys(was).length, rec: {}, play: {} };
    const seated = m.seats.map((s, i) => s.bot ? -1 : m.seats.slice(0, i).filter(x => !x.bot).length), key = n => { const r = m.results.find(r => r.n === n); return r && (r.m ? 'm' + r.m : 'n' + r.name); };
    for (const x of this.all("SELECT basic, LENGTH(full) AS bytes, json_extract(full, '$.coach') AS coach FROM hand WHERE match = ? ORDER BY n", id)) {
      const h = JSON.parse(x.basic), r = h.result, coach = x.coach ? JSON.parse(x.coach) : was[h.n]; if (x.bytes) { out.moves++; out.bytes += x.bytes; } if (!r) continue; // stopped in the middle
      if (h.who) for (const i of coach ?? []) if (h.who[i] >= 0) out.rec[h.who[i]] = (out.rec[h.who[i]] || 0) + 1;
      // How each person plays. A hand is theirs only if no computer made any of its decisions for them.
      for (let i = 0; i < 4; i++) { const k = (h.who ?? seated)[i] >= 0 && !h.cpu?.[i] && key((h.who ?? seated)[i]); if (!k) continue; const p = out.play[k] ??= { hands: 0, wins: 0, self: 0, threw: 0, faan: 0, best: null }; p.hands++;
        if (r.winner === i) { p.wins++; p.faan += r.faan; if (r.self) p.self++; if (better(r, p.best)) p.best = { n: h.n, faan: r.faan, raw: r.raw }; } else if (r.from === i) p.threw++; } }
    return out;
  }
  until(l) { return !l.finished && l.kept && l.kept + SAVED > Date.now() ? l.kept + SAVED : null; }
  // ---- 雀王榜 ----
  // Every match in short; the page works out the rankings (public/js/board.js). space: how much of the room is used, and whether that is worth a word.
  board() { const matches = this.short().map(l => ({ id: l.id, at: l.at, finished: l.finished, counts: l.counts, on: l.ended === null, saved: this.until(l), hands: l.hands, results: l.results.map(({ m, name, pts, place }) => ({ m, name, pts, place })) })), used = this.sql.databaseSize / this.limit; return { names: this.names().map(({ id, name }) => ({ id, name })), matches, space: { used: Math.round(used * 100), tell: used >= LOW } }; }
  // One match, hand by hand, as it was shown at the table. The coaching detail stays out: it holds everyone's tiles.
  game(id) { const m = this.match(id); if (!m) return null; this.touch(id); const { list, rules, scores, ...rest } = m; return { ...rest, moves: list.filter(h => (h.full || h.was) && h.result).length, list: list.map(({ full, was, ...h }) => h) }; }
  // How each person plays, over the matches that count.
  people() {
    const all = {}; for (const l of this.short()) if (l.counts) for (const [k, x] of Object.entries(l.play)) { const p = all[k] ??= { hands: 0, wins: 0, self: 0, threw: 0, faan: 0, best: null }; for (const y of ['hands', 'wins', 'self', 'threw', 'faan']) p[y] += x[y]; if (x.best && better(x.best, p.best)) p.best = { match: l.id, at: l.at, ...x.best }; }
    for (const p of Object.values(all)) if (p.best) { const { match, at, n } = p.best, { from, winner, pay, liable, why, ...result } = JSON.parse(this.all('SELECT basic FROM hand WHERE match = ? AND n = ?', match, n)[0].basic).result; p.best = { match, at, n, result }; } return { people: all };
  }
  // ---- the spreadsheet (public/js/sheet.js) ----
  // Without a number: which months there are. With one: its matches and how every hand ended, as the match pages show it. No moves, and no tiles.
  sheet(k) {
    if (k === undefined) { this.short(); return { spans: this.all('SELECT k FROM digest ORDER BY k').map(r => r.k) }; } this.extras(); const d = this.all('SELECT data FROM digest WHERE k = ?', +k)[0]; if (!d) return null;
    return { matches: Object.values(JSON.parse(d.data)).filter(l => l.results.length).sort((a, b) => a.at - b.at).map(l => { const m = this.all('SELECT seats, rules FROM match WHERE id = ?', l.id)[0]; return { id: l.id, at: l.at, ended: l.ended, finished: l.finished, counts: l.counts, on: l.ended === null, saved: this.until(l), cap: JSON.parse(m.rules).cap ?? null, seats: JSON.parse(m.seats), results: l.results,
      list: this.all('SELECT basic FROM hand WHERE match = ? ORDER BY n', l.id).map(r => { const { n, at, round, dealer, again, who, cpu, bot, result } = JSON.parse(r.basic); return { n, at, round, dealer, again, who, bot, result: result && !result.draw ? { winner: result.winner, self: result.self, from: result.from, raw: result.raw, faan: result.faan, lines: result.lines, pay: result.pay, liable: result.liable } : result }; }) }; }) };
  }
  // ---- 留局 ----
  // One line for each match that stopped before its end. n: which stop it was (a match can be put away more than once; room.js counts them).
  // back: that save has been continued. data: the whole table, hidden tiles included. It leaves this place only through lend(), to a table, never to a phone.
  stops() { this.sql.exec('CREATE TABLE IF NOT EXISTS stopped (match TEXT PRIMARY KEY, n INTEGER NOT NULL, at INTEGER NOT NULL, back INTEGER NOT NULL DEFAULT 0, lent INTEGER, info TEXT, data TEXT)'); this.sql.exec('CREATE INDEX IF NOT EXISTS stopped_kept ON stopped (at) WHERE data IS NOT NULL'); }
  // False if this stop is old news: the table may tell the same thing twice, even after the match has gone on somewhere else.
  stop(e) { const had = this.all('SELECT n, back FROM stopped WHERE match = ?', e.match)[0]; if (had && (had.n > e.part || (had.n === e.part && had.back))) return false; if (!had || had.n < e.part) this.sql.exec('INSERT OR REPLACE INTO stopped (match, n, at) VALUES (?, ?, ?)', e.match, e.part, e.at); return true; }
  // What this person can continue. Ten days after it was put away, a match is only a line in the record.
  saves(member, now = Date.now()) {
    if (!Number.isInteger(+member)) return null; this.stops(); this.sql.exec('UPDATE stopped SET info = NULL, data = NULL WHERE data IS NOT NULL AND at <= ?', now - SAVED);
    return { list: this.all('SELECT match, at, info FROM stopped WHERE data IS NOT NULL AND (lent IS NULL OR lent < ?) ORDER BY at DESC', now - LENT).map(r => ({ id: r.match, at: r.at, until: r.at + SAVED, ...JSON.parse(r.info) })).filter(r => r.who.some(p => p.m === +member)) };
  }
  // Hands the table over to be continued, to one table only. It stays here until that table says that it has it ('resumed'); if it never does, it can be lent again.
  lend(id, member, now = Date.now()) { if (!this.exists || !this.saves(member, now).list.some(r => r.id === id)) return null; this.sql.exec('UPDATE stopped SET lent = ? WHERE match = ?', now, id); return this.all('SELECT data FROM stopped WHERE match = ?', id)[0].data; }
  giveBack(id) { this.stops(); this.sql.exec('UPDATE stopped SET lent = NULL WHERE match = ?', id); }
  // ---- 賽後檢討 ----
  // Phones do the judging (public/js/judge.js) and hand in what they found, so that it is worked out once for the whole group. A table of its
  // own again. n is the person's number in the match. The first review of each version stays.
  reviews() { this.sql.exec('CREATE TABLE IF NOT EXISTS review (match TEXT NOT NULL, n INTEGER NOT NULL, v INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (match, n))'); }
  // A match that was continued has more hands than its first review knew, so that one no longer fits and is worked out again.
  judged(m) { this.reviews(); return Object.fromEntries(this.all('SELECT n, data FROM review WHERE match = ? AND v = ?', m.id, JUDGE).map(r => [r.n, JSON.parse(r.data)]).filter(([n, r]) => r.luck.length === m.list.length && r.hands === mine(m, n).length)); }
  // One match with every move of the hands that were recorded, and the reviews there are so far.
  review(id) { const m = this.match(id); if (m) this.touch(id); return m && { ...m, reviews: this.judged(m) }; }
  // Only for a match and a person that are in the record, and only for someone whose own switch was on. Everything in it is checked first.
  keepReview(id, n, data) { const m = this.match(id), r = m?.ended && sound(data, m, n); if (!r) return null; if (!this.judged(m)[n]) this.sql.exec('INSERT OR REPLACE INTO review (match, n, v, data) VALUES (?, ?, ?, ?)', m.id, n, JUDGE, JSON.stringify(r)); return { review: this.judged(m)[n] }; }
  // 習慣: the latest matches in which this person was recorded, with the reviews there are, and how many hands of theirs were recorded in all.
  habits(member, most = 12) {
    if (!Number.isInteger(+member)) return null;
    const l = []; let hands = 0; for (const x of this.short()) if (x.ended !== null) for (const p of x.results) if (p.m === +member && x.rec[p.n]) { hands += x.rec[p.n]; l.push([x, { id: x.id, at: x.at, n: p.n, pts: p.pts, place: p.place, hands: x.rec[p.n] }]); }
    const matches = []; for (const [x, y] of l) { if (matches.length === most) break; const review = this.judged(this.match(x.id))[y.n] ?? null; if (review || !x.gone) matches.push({ ...y, review }); } return { hands, matches }; // cleared before anybody had its review: there is nothing left to work out
  }
  // ---- room (docs/SPACE.md) ----
  was(id) { this.sql.exec('CREATE TABLE IF NOT EXISTS cleared (match TEXT PRIMARY KEY, at INTEGER NOT NULL, coach TEXT NOT NULL)'); const r = this.all('SELECT coach FROM cleared WHERE match = ?', id)[0]; return r ? JSON.parse(r.coach) : {}; }
  // Somebody opened this match. Once a day is enough to know which ones are used.
  touch(id, now = Date.now()) { this.extras(); if (now - (this.all('SELECT at FROM used WHERE match = ?', id)[0]?.at ?? 0) > DAY) this.sql.exec('INSERT OR REPLACE INTO used (match, at) VALUES (?, ?)', id, now); }
  // Clears the moves of the matches that nobody has opened for the longest time, once the record is nearly full. Results, 雀王榜 and finished reviews are
  // never cleared, nor anything of a match that is being played, that can still be continued, or that ended or was opened within a day. force: there was no room left at all. Returns how many were cleared.
  // What is cleared cannot be brought back, so if it does not make room (which would be a fault), it stops for good and leaves the rest alone.
  tidy(force = false, limit = this.limit) {
    if (!this.exists) return 0; this.extras(); const size = () => this.sql.databaseSize, at = this.note('tidy'), busy = at === 'on'; if (at === 'stuck') return 0;
    if (!force && size() < (busy ? LOW : HIGH) * limit) { if (busy) this.note('tidy', 'off'); return 0; } if (!busy && !force) this.note('tidy', 'on');
    const seen = new Map(this.all('SELECT match, at FROM used').map(r => [r.match, r.at])), last = l => Math.max(l.ended, seen.get(l.id) ?? 0), all = this.short(), before = size(); let n = 0, bytes = 0;
    for (const x of all.filter(l => l.moves && l.ended !== null && !this.until(l) && Date.now() - last(l) > DAY).sort((a, b) => last(a) - last(b) || a.at - b.at).slice(0, STEP)) {
      if (!force && size() < LOW * limit) break; this.clear(x.id); n++; bytes += x.bytes; if (n >= 8 && before - size() < bytes / 4) { this.note('tidy', 'stuck'); break; } } return n;
  }
  clear(id, now = Date.now()) {
    const l = this.all("SELECT n, json_extract(full, '$.coach') AS coach FROM hand WHERE match = ? AND full IS NOT NULL", id); if (!l.length) return; const was = this.was(id); for (const h of l) was[h.n] = JSON.parse(h.coach ?? '[]');
    // Written again as new rows: rows that only become shorter stay where they are, and leave their pages half empty.
    this.sql.exec('INSERT OR REPLACE INTO hand (match, n, at, basic, full) SELECT match, n, at, basic, NULL FROM hand WHERE match = ?', id); this.sql.exec('INSERT OR REPLACE INTO cleared (match, at, coach) VALUES (?, ?, ?)', id, now, JSON.stringify(was));
  }
  // How much room the record takes. bytes is the whole database as Cloudflare counts it; full is the coaching part of the text in it.
  size() { const l = this.short(), sum = f => l.reduce((n, x) => n + f(x), 0); return { bytes: this.sql.databaseSize, limit: this.limit, matches: l.length, hands: sum(x => x.hands), coached: sum(x => x.moves), full: sum(x => x.bytes), cleared: l.filter(x => x.gone).length, tell: this.sql.databaseSize / this.limit >= LOW }; }
  everything() { return { names: this.names(), matches: this.matches().map(m => this.match(m.id)) }; }
}
