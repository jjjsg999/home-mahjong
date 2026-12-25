// One family's private list of names and every match its members have played. It lives in a Durable Object of its own, found only by the
// family's long random key. `sql` is Cloudflare's SQL storage; the tests hand in the same thing made from Node's SQLite.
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
    if (!this.exists) return false; this.results(); const members = this.names(), known = p => members.find(x => x.id === p.m)?.id ?? members.find(x => x.name === p.name)?.id ?? null;
    for (const e of entries) {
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
  shape(m) { this.results(); return { id: m.id, at: m.at, ended: m.ended, finished: !!m.finished, people: m.people, counts: m.people > 1 && !!m.finished, results: this.who(m), hands: m.hands, seats: JSON.parse(m.seats), rules: JSON.parse(m.rules), scores: m.scores && JSON.parse(m.scores) }; }
  // counts: a finished match with two or more real people. Only these go towards 雀王榜: everyone's points, and the places where there are any.
  matches() { return this.all('SELECT match.*, (SELECT COUNT(*) FROM hand WHERE hand.match = match.id) AS hands FROM match ORDER BY at DESC').map(m => this.shape(m)); }
  match(id) { const m = this.all('SELECT match.*, (SELECT COUNT(*) FROM hand WHERE hand.match = match.id) AS hands FROM match WHERE id = ?', String(id))[0]; return m ? { ...this.shape(m), list: this.all('SELECT basic, full FROM hand WHERE match = ? ORDER BY n', m.id).map(h => ({ ...JSON.parse(h.basic), full: h.full && JSON.parse(h.full) })) } : null; }
  // How much room the record takes. bytes is the whole database as Cloudflare counts it; full is the coaching part of the text in it.
  size() { const s = this.all('SELECT (SELECT COUNT(*) FROM match) AS matches, COUNT(*) AS hands, COUNT(full) AS coached, COALESCE(SUM(LENGTH(full)), 0) AS full FROM hand')[0]; return { bytes: this.sql.databaseSize, limit: LIMIT, ...s }; }
  everything() { return { names: this.names(), matches: this.matches().map(m => this.match(m.id)) }; }
}
