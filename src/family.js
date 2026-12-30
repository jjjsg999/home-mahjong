// One family's private list of names and every match its members have played. It lives in a Durable Object of its own, found only by the
// family's long random key. `sql` is Cloudflare's SQL storage; the tests hand in the same thing made from Node's SQLite.
import { sound, mine, JUDGE } from '../public/js/judge.js';
import { SAVED_DAYS } from '../public/js/group.js';
export const SAVED = SAVED_DAYS * 86_400_000, LENT = 60_000; // how long a match can be continued, and how long a table has to say that it has it
export const KEY = /^[a-z0-9]{12}$/, LIMIT = 5e9; // what Cloudflare's free plan stores for the whole account
const NAMES_MAX = 12, SYNC_MAX = 40, clean = t => [...String(t ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').trim()].slice(0, 12).join('');
export class Family {
  constructor(sql) { this.sql = sql; }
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
  match(id) { const m = this.all(this.select + ' WHERE id = ?', String(id))[0]; return m ? { ...this.shape(m), list: this.all('SELECT basic, full FROM hand WHERE match = ? ORDER BY n', m.id).map(h => ({ ...JSON.parse(h.basic), full: h.full && JSON.parse(h.full) })) } : null; }
  // ---- 雀王榜 ----
  // Every match in short; the page works out the rankings (public/js/board.js).
  board() { return { names: this.names().map(({ id, name }) => ({ id, name })), matches: this.matches().map(({ id, at, finished, counts, on, saved, hands, results }) => ({ id, at, finished, counts, on, saved, hands, results: results.map(({ m, name, pts, place }) => ({ m, name, pts, place })) })) }; }
  // One match, hand by hand, as it was shown at the table. The coaching detail stays out: it holds everyone's tiles.
  game(id) { const m = this.match(id); if (!m) return null; const { list, rules, scores, ...rest } = m; return { ...rest, moves: list.filter(h => h.full && h.result).length, list: list.map(({ full, ...h }) => h) }; }
  // How each person plays, over the matches that count. A hand is theirs only if no computer made any of its decisions for them.
  people() {
    const all = {}; for (const m of this.matches()) { if (!m.counts) continue; const seated = m.seats.map((s, i) => s.bot ? -1 : m.seats.slice(0, i).filter(x => !x.bot).length), key = n => { const r = m.results.find(r => r.n === n); return r && (r.m ? 'm' + r.m : 'n' + r.name); };
      for (const row of this.all('SELECT basic FROM hand WHERE match = ? ORDER BY n', m.id)) { const h = JSON.parse(row.basic), r = h.result; if (!r) continue; // stopped in the middle
        for (let i = 0; i < 4; i++) { const k = (h.who ?? seated)[i] >= 0 && !h.cpu?.[i] && key((h.who ?? seated)[i]); if (!k) continue; const p = all[k] ??= { hands: 0, wins: 0, self: 0, threw: 0, faan: 0, best: null }; p.hands++;
          if (r.winner === i) { p.wins++; p.faan += r.faan; if (r.self) p.self++; if (!p.best || r.faan > p.best.result.faan || (r.faan === p.best.result.faan && r.raw >= p.best.result.raw)) p.best = { match: m.id, at: m.at, n: h.n, result: r }; } else if (r.from === i) p.threw++; } } }
    for (const p of Object.values(all)) if (p.best) { const { from, winner, pay, liable, why, ...r } = p.best.result; p.best.result = r; } return { people: all };
  }
  // ---- 留局 ----
  // One line for each match that stopped before its end. n: which stop it was (a match can be put away more than once; room.js counts them).
  // back: that save has been continued. data: the whole table, hidden tiles included. It leaves this place only through lend(), to a table, never to a phone.
  stops() { this.sql.exec('CREATE TABLE IF NOT EXISTS stopped (match TEXT PRIMARY KEY, n INTEGER NOT NULL, at INTEGER NOT NULL, back INTEGER NOT NULL DEFAULT 0, lent INTEGER, info TEXT, data TEXT)'); }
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
  review(id) { const m = this.match(id); return m && { ...m, reviews: this.judged(m) }; }
  // Only for a match and a person that are in the record, and only for someone whose own switch was on. Everything in it is checked first.
  keepReview(id, n, data) { const m = this.match(id), r = m?.ended && sound(data, m, n); if (!r) return null; if (!this.judged(m)[n]) this.sql.exec('INSERT OR REPLACE INTO review (match, n, v, data) VALUES (?, ?, ?, ?)', m.id, n, JUDGE, JSON.stringify(r)); return { review: this.judged(m)[n] }; }
  // 習慣: the latest matches in which this person was recorded, with the reviews there are, and how many hands of theirs were recorded in all.
  habits(member, most = 12) {
    if (!Number.isInteger(+member)) return null;
    this.reviews(); const l = [], part = {}; let hands = 0; for (const r of this.all('SELECT match, n, m, pts, place FROM result WHERE m = ? AND EXISTS (SELECT 1 FROM match WHERE id = result.match AND ended IS NOT NULL)', +member)) (part[r.match] ??= []).push(r);
    for (const h of this.all("SELECT match, json_extract(basic, '$.who') AS who, json_extract(full, '$.coach') AS coach FROM hand WHERE full IS NOT NULL AND json_extract(basic, '$.result') IS NOT NULL")) for (const p of part[h.match] ?? []) if (h.who && JSON.parse(h.coach).includes(JSON.parse(h.who).indexOf(p.n))) { p.hands = (p.hands || 0) + 1; hands++; }
    for (const [id, ps] of Object.entries(part)) for (const p of ps) if (p.hands) l.push({ id, at: this.all('SELECT at FROM match WHERE id = ?', id)[0].at, n: p.n, pts: p.pts, place: p.place, hands: p.hands });
    return { hands, matches: l.sort((a, b) => b.at - a.at).slice(0, most).map(x => ({ ...x, review: this.judged(this.match(x.id))[x.n] ?? null })) };
  }
  // How much room the record takes. bytes is the whole database as Cloudflare counts it; full is the coaching part of the text in it.
  size() { const s = this.all('SELECT (SELECT COUNT(*) FROM match) AS matches, COUNT(*) AS hands, COUNT(full) AS coached, COALESCE(SUM(LENGTH(full)), 0) AS full FROM hand')[0]; return { bytes: this.sql.databaseSize, limit: LIMIT, ...s }; }
  everything() { return { names: this.names(), matches: this.matches().map(m => this.match(m.id)) }; }
}
